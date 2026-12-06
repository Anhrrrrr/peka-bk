/**
 * Logika murni (tanpa Firebase) untuk membaca file impor siswa PEKA.
 * Dipisahkan agar dapat diuji langsung dengan Node memakai file Excel asli sekolah.
 */

/** Normalisasi nama untuk pencocokan: huruf kecil, tanpa tanda baca, spasi tunggal */
export function normNama(value) {
  return String(value ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .join(" ");
}

/** Normalisasi kelas untuk pencocokan: huruf kapital, spasi tunggal */
export function normKelas(value) {
  return String(value ?? "")
    .toUpperCase()
    .split(/\s+/)
    .filter(Boolean)
    .join(" ");
}

/** Ambil digit saja dari NIS/NISN */
export function digitsOnly(value) {
  return String(value ?? "").replace(/\D/g, "");
}

/** Baris yang bukan data siswa (kop surat, judul, rekap absensi) */
const BARIS_NON_SISWA = /^(NAMA|DAFTAR|PEMERINTAH|DINAS|UPT|ALAMAT|TELP|E-?MAIL|SEMESTER|HARI|TINGKAT|KELAS|JUMLAH|TOTAL|ALPHA|IZIN|SAKIT|PARAF|WALI)\b/i;

/** Ambil nama kelas dari teks kop: "TINGKAT/KELAS : X TEKNIK ELEKTRONIKA 1" */
export function kelasDariKop(text) {
  const teks = String(text ?? "");
  // Bentuk umum: "KELAS : X DPIB", "KELAS: X TKJ 1", "KELAS - X TITL 2"
  let m = teks.match(/KELAS\s*[:\-–]\s*([A-Za-z0-9.\s]+)/i);
  // Bentuk tanpa pemisah: "TINGKAT/KELAS X TPM"
  if (!m) m = teks.match(/TINGKAT\s*\/?\s*KELAS\s+([A-Za-z0-9.\s]+)/i);
  return m && m[1] ? m[1].trim() : "";
}

/** Apakah baris ini memuat penanda kelas (bukan sekadar judul kolom "Kelas") */
export function adaPenandaKelas(text) {
  return /TINGKAT\s*\/?\s*KELAS|KELAS\s*[:\-–]/i.test(String(text ?? ""));
}

/** Rapikan spasi ganda hasil penulisan manual di file sekolah */
export function rapikan(value) {
  return String(value ?? "").replace(/\s+/g, " ").trim();
}

/**
 * Bangun indeks pencocokan dari dokumen siswa yang sudah ada di Firestore.
 * Nama dipakai sebagai identitas utama karena NIS sekolah sering bergeser antar file.
 */
export function buildMatchIndex(existingDocs) {
  const byNameKelas = new Map(); // "nama|kelas" -> id
  const byNamaAll = new Map(); // "nama" -> Set(id)
  const byNis = new Map(); // "nis" -> Set(id)

  (existingDocs || []).forEach((d) => {
    if (d.nama) {
      const nk = `${normNama(d.nama)}|${normKelas(d.kelas)}`;
      if (!byNameKelas.has(nk)) byNameKelas.set(nk, d.id);
      const nn = normNama(d.nama);
      if (!byNamaAll.has(nn)) byNamaAll.set(nn, new Set());
      byNamaAll.get(nn).add(d.id);
    }
    const nis = digitsOnly(d.nisn);
    if (nis) {
      if (!byNis.has(nis)) byNis.set(nis, new Set());
      byNis.get(nis).add(d.id);
    }
  });

  return { byNameKelas, byNamaAll, byNis };
}

/** Cocokkan satu baris impor ke dokumen lama: Nama+Kelas → Nama unik → NIS unik. */
export function matchExistingId(index, s) {
  const unique = (set) => (set && set.size === 1 ? [...set][0] : null);
  return (
    index.byNameKelas.get(`${normNama(s.nama)}|${normKelas(s.kelas)}`) ||
    unique(index.byNamaAll.get(normNama(s.nama))) ||
    unique(index.byNis.get(digitsOnly(s.nisn))) ||
    null
  );
}

/** Cocokkan seluruh file sebelum impor agar satu siswa tidak ditulis dua kali. */
export function matchImportRows(students, index) {
  const firstRowById = new Map();
  const firstNewRowByNis = new Map();
  const firstNewRowByNameKelas = new Map();
  const describe = (row, position) => {
    const nisn = row.nisn ? `, NIS/NISN ${row.nisn}` : "";
    return `baris data ke-${position + 1} (${row.nama}${nisn})`;
  };
  const duplicateError = (firstRow, rowIndex, reason) => {
    const error = new Error(
      `${describe(students[firstRow], firstRow)} dan ${describe(students[rowIndex], rowIndex)} ${reason}. Hapus baris ganda dari file impor.`
    );
    error.code = "duplicate-import-row";
    return error;
  };

  return (students || []).map((student, rowIndex) => {
    const id = matchExistingId(index, student);
    if (id) {
      const firstRow = firstRowById.get(id);
      if (firstRow !== undefined) {
        throw duplicateError(firstRow, rowIndex, "merujuk siswa lama yang sama");
      }
      firstRowById.set(id, rowIndex);
    } else {
      const nisn = digitsOnly(student.nisn);
      const nameKelas = `${normNama(student.nama)}|${normKelas(student.kelas)}`;
      const firstByNis = nisn ? firstNewRowByNis.get(nisn) : undefined;
      if (firstByNis !== undefined) {
        throw duplicateError(firstByNis, rowIndex, "memakai NIS/NISN yang sama");
      }
      const firstByNameKelas = firstNewRowByNameKelas.get(nameKelas);
      if (firstByNameKelas && (!nisn || !firstByNameKelas.nisn)) {
        throw duplicateError(firstByNameKelas.rowIndex, rowIndex, "memakai nama dan kelas yang sama tanpa NIS/NISN lengkap");
      }
      if (nisn) firstNewRowByNis.set(nisn, rowIndex);
      if (!firstByNameKelas) firstNewRowByNameKelas.set(nameKelas, { rowIndex, nisn });
    }
    return id;
  });
}

/**
 * Ringkas rencana impor TANPA menulis apa pun — dipakai untuk pratinjau ke pengguna.
 * Membuktikan berapa siswa lama yang diperbarui di tempat dan berapa yang benar-benar baru.
 */
export function planImport(students, existingDocs) {
  const index = buildMatchIndex(existingDocs);
  const matches = matchImportRows(students, index);
  const dipakai = new Set(matches.filter(Boolean));
  const diperbarui = dipakai.size;
  const baru = matches.length - diperbarui;

  return {
    diperbarui,
    baru,
    total: matches.length,
    takTersentuh: Math.max(0, (existingDocs || []).length - dipakai.size),
  };
}

/** Normalisasi header kolom yang beragam (fleksibel terhadap penamaan file sekolah) */
export function normalizeRow(row) {
  const get = (...keys) => {
    for (const k of keys) {
      const found = Object.keys(row).find((rk) => rk.trim().toLowerCase() === k.toLowerCase());
      if (found && String(row[found]).trim() !== "") return rapikan(String(row[found]));
    }
    return "";
  };

  const jkRaw = get("jk", "jenis kelamin", "gender").toLowerCase();

  return {
    nisn: digitsOnly(get("nisn", "nis", "nis/nisn")),
    nama: get("nama", "nama siswa", "nama lengkap"),
    kelas: get("kelas", "rombel"),
    jenisKelamin: jkRaw.startsWith("l") ? "L" : jkRaw.startsWith("p") ? "P" : "",
  };
}

/**
 * Ubah data mentah sheet Excel menjadi daftar siswa siap impor.
 * Menerima bentuk keluaran read-excel-file: [{ sheet: "X DPIB", data: [[...], ...] }]
 * serta format ringkas [{ name, data }] maupun array baris tunggal (kompatibilitas).
 */
export function parseStudentSheets(sheets) {
  if (!Array.isArray(sheets)) return [];

  // Bentuk lama: array baris langsung (satu sheet, header di baris pertama)
  if (sheets.length > 0 && Array.isArray(sheets[0])) {
    const [headers = [], ...body] = sheets;
    return body
      .map((cells) => normalizeRow(Object.fromEntries(headers.map((h, i) => [String(h ?? "").trim(), cells[i] ?? ""]))))
      .filter((r) => r.nama);
  }

  const hasil = [];

  sheets.forEach((sheetObj) => {
    const data = sheetObj?.data ?? [];
    const sheetName = String(sheetObj?.sheet ?? sheetObj?.name ?? "").trim();
    if (!Array.isArray(data) || data.length === 0) return;

    // 1. Nama kelas dari kop surat, fallback ke nama sheet
    let kelas = "";
    for (let i = 0; i < Math.min(20, data.length); i++) {
      const teks = (data[i] || []).map((c) => String(c ?? "")).join(" ");
      // Hanya baris kop "TINGKAT/KELAS : ..." — judul kolom "Kelas" tidak dihitung
      if (adaPenandaKelas(teks)) {
        const kandidat = kelasDariKop(teks);
        if (kandidat && !/^(X{0,3})$/i.test(kandidat.trim())) {
          kelas = kandidat;
          break;
        }
      }
    }
    if (!kelas && sheetName && !/^sheet\s*\d*$/i.test(sheetName.replace(/\s+/g, ""))) {
      kelas = sheetName;
    }
    kelas = kelas.replace(/\s+/g, " ").trim();

    // 2. Cari baris header yang memuat "NAMA"
    let headerIdx = -1;
    for (let i = 0; i < Math.min(30, data.length); i++) {
      if ((data[i] || []).some((cell) => /NAMA/i.test(String(cell ?? "")))) {
        headerIdx = i;
        break;
      }
    }
    if (headerIdx === -1) return;

    const headers = data[headerIdx] || [];

    // Baris berikutnya sering memuat "URT"/"NIS" untuk kolom yang bertingkat
    const barisSub = data[headerIdx + 1] || [];
    const headersGabung = headers.map((h, i) => {
      const utama = String(h ?? "").trim();
      const sub = String(barisSub[i] ?? "").trim();
      return utama || sub;
    });

    data.slice(headerIdx + 1).forEach((cells) => {
      if (!Array.isArray(cells)) return;
      const rowObj = Object.fromEntries(headersGabung.map((h, i) => [h, cells[i] ?? ""]));
      const item = normalizeRow(rowObj);

      // Kolom nama/nis/jk bisa bergeser karena header bertingkat, pakai posisi absensi sekolah
      // (NOMOR/URT | NIS | NAMA SISWA | JK)
      if (!item.nama || item.nama.length < 3 || BARIS_NON_SISWA.test(item.nama)) return;

      if (!item.kelas && kelas) item.kelas = kelas;

      // NIS: kalau kolom NIS tidak terpetakan, ambil sel pertama yang berisi 4+ digit
      if (!item.nisn) {
        const kandidat = cells
          .map((c) => String(c ?? "").trim())
          .find((v) => /^[\d.\s-]{4,}$/.test(v) && digitsOnly(v).length >= 4);
        if (kandidat) item.nisn = kandidat;
      }

      if (!item.jenisKelamin) {
        const posisiJk = cells.map((c) => String(c ?? "").trim().toUpperCase()).find((v) => v === "L" || v === "P");
        if (posisiJk) item.jenisKelamin = posisiJk;
      }

      // Buang baris rekap di bawah daftar (tanpa NIS & bukan baris siswa biasa)
      if (!item.nisn) return;

      hasil.push(item);
    });
  });

  return hasil;
}
