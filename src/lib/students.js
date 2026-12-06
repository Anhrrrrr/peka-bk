import { nextRosterSettings, changesStudentRoster } from "./studentRoster";
import { manageAcademicYear, gradeOf } from "./academicYears";
import { isActiveStudent } from "./studentStatus";
import { sameStudentEditVersion } from "./studentEdit";
import Papa from "papaparse";
import {
  collection,
  doc,
  getDocs,
  getDoc,
  runTransaction,
  serverTimestamp,
  increment,
  writeBatch,
} from "firebase/firestore";
import { auth, db } from "./firebase";
import {
  buildMatchIndex,
  matchImportRows,
  normalizeRow,
  parseStudentSheets,
} from "./studentImportParse";

const studentsRef = collection(db, "students");

/** Parse file CSV atau Excel menjadi array siswa siap-import. Tidak menulis ke Firestore. */
export function parseStudentFile(file) {
  return new Promise((resolve, reject) => {
    const ext = file.name.split(".").pop().toLowerCase();

    if (ext === "csv") {
      Papa.parse(file, {
        header: true,
        skipEmptyLines: true,
        complete: (results) => {
          resolve(results.data.map(normalizeRow).filter((r) => r.nama));
        },
        error: reject,
      });
    } else if (ext === "xlsx") {
      import("read-excel-file/browser")
        .then(({ default: readXlsxFile }) => readXlsxFile(file))
        .then((sheets) => resolve(parseStudentSheets(sheets)))
        .catch(reject);
    } else {
      reject(new Error("Format file tidak didukung."));
    }
  });
}

/**
 * Import massal ke Firestore dengan mode Update / Smart Sync (aman riwayat).
 * `onProgress({ selesai, total })` dipanggil tiap batch agar UI bisa menampilkan kemajuan.
 * Dokumen lama diperbarui di tempat lewat batch.update (ID tetap → riwayat tetap terhubung).
 */
export async function bulkImportStudents(students, existingDocs = null, onProgress = null) {
  const rows = (students || []).filter((s) => s && s.nama && String(s.nama).trim());
  if (rows.length === 0) return { diperbarui: 0, baru: 0, total: 0 };

  // 1. Ambil semua siswa yang sudah ada di Firestore (kalau belum disuplai pemanggil)
  let lama = existingDocs;
  if (!lama) {
    const snapshot = await getDocs(studentsRef);
    lama = snapshot.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() }));
  }

  const settingsRef = doc(db, 'school_settings', 'academic_year');
  const settings = (await getDoc(settingsRef)).data() || {};
  // Alumni and admissions must never be matched as current pupils by name.
  const archivedNisn = new Set(lama.filter(s => !isActiveStudent(s)).map(s => s.nisn).filter(Boolean));
  if (rows.some(s => s.nisn && archivedNisn.has(s.nisn))) throw new Error('Ada NISN yang sudah terdaftar sebagai alumni, siswa keluar, atau siswa persiapan. Periksa data siswa sebelum mengimpor.');
  lama = lama.filter(isActiveStudent);
  const index = buildMatchIndex(lama);
  // Validasi seluruh file sebelum commit pertama, termasuk duplikat lintas batch.
  const matches = matchImportRows(rows, index);
  const byId = new Map(lama.map(student => [student.id, student]));
  // Once years are managed, promotions must use the reviewed rollover flow.
  if (settings.activeYear && rows.some((row, rowIndex) => {
    const existing = byId.get(matches[rowIndex]);
    return existing && existing.kelas !== row.kelas;
  })) throw new Error('Ada perubahan kelas pada siswa lama. Gunakan Pergantian Tahun Ajaran untuk kenaikan kelas, atau koreksi kelas melalui profil siswa.');

  const chunks = [];
  for (let i = 0; i < rows.length; i += 400) {
    chunks.push(rows.slice(i, i + 400));
  }

  let diperbarui = 0;
  let baru = 0;
  let selesai = 0;

  for (const chunk of chunks) {
    const currentSettings = (await getDoc(settingsRef)).data() || {};
    if ((currentSettings.activeYear || '') !== (settings.activeYear || '')) throw new Error('Tahun ajaran berubah saat impor. Muat ulang daftar siswa sebelum melanjutkan.');
    const batch = writeBatch(db);
    batch.set(settingsRef, { activeYear: '', draftYear: '', ...currentSettings, rosterVersion: increment(1) });

    chunk.forEach((s, chunkIndex) => {
      // Prioritas: Nama+Kelas → Nama saja (kelas berubah) → NIS → siswa baru
      const existingId = matches[selesai + chunkIndex];

      if (existingId) {
        // UPDATE SISWA LAMA: ID dipertahankan → seluruh riwayat tetap terhubung
        batch.update(doc(db, "students", existingId), {
          nisn: s.nisn ?? "",
          kelas: s.kelas ?? "",
          jenisKelamin: s.jenisKelamin ?? "",
          ...(settings.activeYear ? { tahunAjaran: settings.activeYear } : {}),
          diperbaruiPada: serverTimestamp(),
        });
        diperbarui++;
      } else {
        // SISWA BARU
        const ref = doc(studentsRef);
        batch.set(ref, {
          ...s,
          status: "aktif",
          tahunAjaran: settings.activeYear || "",
          riwayatKelas: settings.activeYear ? { [settings.activeYear]: { kelas: s.kelas, hasil: "berjalan" } } : {},
          ditandai: false,
          poinPelanggaran: 0,
          dibuatPada: serverTimestamp(),
        });
        baru++;
      }
    });

    await batch.commit();
    selesai += chunk.length;
    if (onProgress) onProgress({ selesai, total: rows.length });
  }

  return { diperbarui, baru, total: rows.length };
}

/** Ambil semua dokumen siswa yang sudah ada — untuk pratinjau impor & pencocokan. */
export async function getExistingStudents() {
  const snapshot = await getDocs(studentsRef);
  return snapshot.docs.map((docSnap) => ({ id: docSnap.id, ...docSnap.data() })).filter(isActiveStudent);
}

export async function addStudentManual(student, target = 'aktif') {
  return manageAcademicYear({ action: 'admit', student, target });
}

/**
 * Perbarui identitas & kontak siswa.
 *
 * Wajib memakai fungsi ini (bukan updateDoc langsung): firestore.rules
 * mewajibkan field jejak audit `dataKontakDiperbaruiPada`/`Oleh` pada setiap
 * penyuntingan oleh Wali Kelas, dan hanya di sini field itu ditulis.
 */
export async function updateStudentContact(id, data, expectedPlacement, expectedEditableSnapshot) {
  const ref = doc(db, 'students', id);
  return runTransaction(db, async transaction => {
    const settingsRef = doc(db, 'school_settings', 'academic_year');
    const [snapshot, settingsSnapshot] = await Promise.all([transaction.get(ref), transaction.get(settingsRef)]);
    if (!snapshot.exists()) throw new Error('Siswa tidak ditemukan.');
    const current = snapshot.data();
    if (expectedEditableSnapshot && !sameStudentEditVersion(current, expectedEditableSnapshot)) {
      const error = new Error('Data identitas atau kontak siswa telah berubah. Muat data terbaru sebelum menyimpan.');
      error.code = 'stale-student-edit';
      error.latestStudent = { id, ...current };
      throw error;
    }
    if (expectedPlacement && (current.kelas !== expectedPlacement.kelas || (current.tahunAjaran || '') !== (expectedPlacement.tahunAjaran || ''))) {
      throw new Error('Penempatan siswa telah berubah. Muat ulang profil sebelum menyimpan.');
    }
    if (current.tahunAjaran && current.status !== 'pendaftaran' && data.kelas !== current.kelas) {
      if (!isActiveStudent(current) || gradeOf(data.kelas) !== gradeOf(current.kelas)) throw new Error('Gunakan Pergantian Tahun Ajaran untuk mengubah tingkat kelas. Kelas arsip tidak dapat diubah.');
    }
    if (changesStudentRoster(current, data)) transaction.set(settingsRef, nextRosterSettings(settingsSnapshot.data()));
    transaction.update(ref, {
      ...data,
      dataKontakDiperbaruiPada: serverTimestamp(),
      dataKontakDiperbaruiOleh: auth.currentUser?.uid || '',
    });
  });
}

export async function deleteStudent(id) {
  const ref = doc(db, 'students', id);
  const settingsRef = doc(db, 'school_settings', 'academic_year');
  return runTransaction(db, async transaction => {
    const [student, settings] = await Promise.all([transaction.get(ref), transaction.get(settingsRef)]);
    if (!student.exists()) return;
    transaction.delete(ref);
    transaction.set(settingsRef, nextRosterSettings(settings.data()));
  });
}
