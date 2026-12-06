/**
 * Satu-satunya tempat menyusun payload penyuntingan identitas & kontak siswa.
 *
 * Aturan Firestore membatasi field yang boleh diubah dan mewajibkan dua field
 * jejak audit. Menaruh daftar field di sini membuat aturan dan kode dapat diuji
 * bersama (lihat tests/studentEdit.test.js), karena sebelumnya payload tanpa
 * field audit membuat setiap penyimpanan oleh Wali Kelas ditolak.
 */
export const STUDENT_EDIT_FIELDS = [
  "nama",
  "nisn",
  "kelas",
  "jenisKelamin",
  "nomorTeleponSiswa",
  "namaOrangTua",
  "hubunganOrangTua",
  "nomorTeleponOrangTua",
];

export const HUBUNGAN_ORANGTUA = ["Orang tua", "Ayah", "Ibu", "Wali", "Saudara"];
export const JENIS_KELAMIN = ["", "L", "P"];

/** Bersihkan nomor telepon dari spasi/tanda baca agar lolos validasi aturan. */
export function normalizePhone(value = "") {
  return value.replace(/[\s()-]/g, "");
}

/** Ambil nilai form sebagai teks aman (form lama/lengkap sebagian bisa kosong). */
function teks(value) {
  return typeof value === "string" ? value.trim() : "";
}

/** Susun payload edit identitas. Tidak menyentuh field di luar STUDENT_EDIT_FIELDS. */
export function buildStudentEditPayload(form = {}) {
  return {
    nama: teks(form.nama),
    nisn: teks(form.nisn),
    kelas: teks(form.kelas),
    jenisKelamin: JENIS_KELAMIN.includes(form.jenisKelamin) ? form.jenisKelamin : "",
    nomorTeleponSiswa: normalizePhone(teks(form.nomorTeleponSiswa)),
    namaOrangTua: teks(form.namaOrangTua),
    hubunganOrangTua: HUBUNGAN_ORANGTUA.includes(form.hubunganOrangTua) ? form.hubunganOrangTua : "Orang tua",
    nomorTeleponOrangTua: normalizePhone(teks(form.nomorTeleponOrangTua)),
  };
}

/** Nilai yang ditampilkan di form; dokumen Firestore bisa belum memiliki semua field. */
export function studentEditFormFromData(data = {}) {
  return {
    nama: data?.nama || "",
    nisn: data?.nisn || "",
    kelas: data?.kelas || "",
    jenisKelamin: data?.jenisKelamin || "",
    nomorTeleponSiswa: data?.nomorTeleponSiswa || "",
    namaOrangTua: data?.namaOrangTua || "",
    hubunganOrangTua: data?.hubunganOrangTua || "Orang tua",
    nomorTeleponOrangTua: data?.nomorTeleponOrangTua || "",
  };
}

/** Bandingkan hanya field yang benar-benar akan ditulis, setelah normalisasi form. */
export function sameStudentEditableData(left, right) {
  const a = buildStudentEditPayload(left);
  const b = buildStudentEditPayload(right);
  return STUDENT_EDIT_FIELDS.every((field) => a[field] === b[field]);
}

/** Perubahan penempatan/status juga membuat draf lama tidak aman untuk disimpan. */
export function sameStudentEditVersion(left, right) {
  return sameStudentEditableData(left, right) &&
    (left?.tahunAjaran || "") === (right?.tahunAjaran || "") &&
    (left?.status || "") === (right?.status || "");
}

export function newStudentEditState(snapshot) {
  return {
    baseline: snapshot,
    latest: snapshot,
    draft: studentEditFormFromData(snapshot),
  };
}

/** Simpan draf saat ada perubahan jarak jauh; sinkronkan otomatis saat form bersih. */
export function reconcileStudentEdit(state, snapshot) {
  if (!snapshot || state?.baseline?.id !== snapshot.id) return newStudentEditState(snapshot);
  if (sameStudentEditVersion(state.latest, snapshot)) return state;
  if (sameStudentEditableData(state.draft, state.baseline)) return newStudentEditState(snapshot);
  return { ...state, latest: snapshot };
}

export function hasStudentEditConflict(state) {
  return Boolean(state?.baseline && state?.latest && !sameStudentEditVersion(state.baseline, state.latest));
}

/**
 * Validasi sisi klien yang meniru syarat firestore.rules, supaya kesalahan
 * dilaporkan sebagai pesan yang jelas, bukan penolakan hak akses yang membingungkan.
 */
export function validateStudentEdit(payload) {
  const errors = [];
  if (payload.nama.length < 2) errors.push("Nama siswa minimal 2 karakter.");
  if (payload.nama.length > 150) errors.push("Nama siswa maksimal 150 karakter.");
  if (payload.nisn.length > 20) errors.push("NISN maksimal 20 karakter.");
  if (payload.kelas.length > 50) errors.push("Kelas maksimal 50 karakter.");
  if (payload.namaOrangTua.length > 150) errors.push("Nama orang tua maksimal 150 karakter.");
  const phonePattern = /^\+?[0-9]{8,15}$/;
  if (payload.nomorTeleponSiswa && !phonePattern.test(payload.nomorTeleponSiswa)) errors.push("Nomor telepon siswa harus 8–15 digit.");
  if (payload.nomorTeleponOrangTua && !phonePattern.test(payload.nomorTeleponOrangTua)) errors.push("Nomor telepon orang tua harus 8–15 digit.");
  return errors;
}
