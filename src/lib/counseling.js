import { assertCurrentStudent } from "./studentStatus";
import { addDoc, collection, doc, serverTimestamp, runTransaction, writeBatch } from "firebase/firestore";
import { auth, db } from "./firebase";

export function submitCounselingRequest(data) {
  return addDoc(collection(db, "counseling_requests"), {
    nama: data.nama.trim(),
    nisn: data.nisn.replace(/\D/g, ""),
    kelas: data.kelas.trim(),
    topik: data.topik,
    ceritaSingkat: data.ceritaSingkat.trim(),
    caraDihubungi: data.caraDihubungi.trim(),
    waktuPilihan: data.waktuPilihan.trim(),
    prioritasSiswa: data.prioritasSiswa,
    persetujuanPrivasi: true,
    status: "diajukan",
    studentId: "",
    dibuatPada: serverTimestamp(),
  });
}

export async function createCounselingSession({ student, requestId, caraDihubungi = "", tanggal, waktu, jenisLayanan, topik, catatan, rencanaTindakLanjut, status, rekomendasiWaliKelas = "" }) {
  const sessionRef = doc(collection(db, "counseling_sessions"));
  await runTransaction(db, async batch => {
  const snapshot = await batch.get(doc(db, 'students', student.id));
  if (!snapshot.exists()) throw new Error('Siswa tidak ditemukan.');
  assertCurrentStudent(snapshot.data(), student);
  batch.set(sessionRef, {
    studentId: student.id,
    namaSiswa: student.nama,
    nisn: student.nisn ?? "",
    kelas: student.kelas ?? "",
    tahunAjaran: student.tahunAjaran || "",
    requestId: requestId ?? "",
    tanggal,
    waktu,
    jenisLayanan,
    topik: topik.trim(),
    catatanDetail: catatan.trim(),
    rencanaTindakLanjut: rencanaTindakLanjut.trim(),
    status,
    dibuatOleh: auth.currentUser?.uid ?? "",
    dibuatPada: serverTimestamp(),
  });
  if (requestId) {
    batch.update(doc(db, "counseling_requests", requestId), {
      studentId: student.id,
      status: status === "selesai" ? "selesai" : "dijadwalkan",
      diperbaruiPada: serverTimestamp(),
    });
  }
  if (rekomendasiWaliKelas.trim()) {
    batch.set(doc(db, "counseling_session_summaries", sessionRef.id), {
      studentId: student.id, namaSiswa: student.nama, kelas: student.kelas, tahunAjaran: student.tahunAjaran || "",
      rekomendasiWaliKelas: rekomendasiWaliKelas.trim(), status: "aktif",
      dibuatPada: serverTimestamp(), dibuatOleh: auth.currentUser?.uid || "",
    });
  }
  const phoneToSave = caraDihubungi?.trim();
  if (student?.id && phoneToSave) {
    batch.update(doc(db, "students", student.id), {
      nomorTeleponSiswa: phoneToSave,
      dataKontakDiperbaruiPada: serverTimestamp(),
      dataKontakDiperbaruiOleh: auth.currentUser?.uid || "Pengajuan Konseling",
    });
  }
  });
  return sessionRef.id;
}

export async function deleteCounselingSession(id) {
  const batch = writeBatch(db);
  batch.delete(doc(db, "counseling_sessions", id));
  batch.delete(doc(db, "counseling_session_summaries", id));
  return batch.commit();
}
