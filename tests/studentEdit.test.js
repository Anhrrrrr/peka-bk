import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { STUDENT_EDIT_FIELDS, buildStudentEditPayload, hasStudentEditConflict, newStudentEditState, normalizePhone, reconcileStudentEdit, sameStudentEditVersion, validateStudentEdit } from "../src/lib/studentEdit.js";

/** Ambil daftar field yang diizinkan aturan pada blok `match /students/{studentId}`. */
function fieldsDariRules() {
  const rules = readFileSync(new URL("../firestore.rules", import.meta.url), "utf8");
  const blok = rules.slice(rules.indexOf("match /students/{studentId}"));
  const daftar = blok.slice(blok.indexOf("hasOnly(["), blok.indexOf("])"));
  return daftar.replace("hasOnly([", "").split(",").map((s) => s.trim().replace(/^'|'$/g, "")).filter(Boolean);
}

test("payload edit siswa hanya memakai field yang diizinkan firestore.rules", () => {
  const diizinkan = fieldsDariRules();
  // Field audit ditambahkan oleh updateStudentContact(), bukan oleh payload form.
  const bolehDariForm = diizinkan.filter((f) => !f.startsWith("dataKontakDiperbarui"));
  assert.deepEqual([...STUDENT_EDIT_FIELDS].sort(), [...bolehDariForm].sort(),
    "Daftar field di studentEdit.js dan firestore.rules harus sama agar tidak ada penolakan hak akses yang tak terduga.");
});

test("buildStudentEditPayload merapikan isi form", () => {
  const payload = buildStudentEditPayload({
    nama: "  ZAKY IBRAHIM AKIL  ", nisn: " 26.253.034 ", kelas: " X T.E. 1 ",
    jenisKelamin: "L", nomorTeleponSiswa: "0812-3456-7890", namaOrangTua: "  ORTU  ",
    hubunganOrangTua: "Ayah", nomorTeleponOrangTua: "",
  });
  assert.equal(payload.nama, "ZAKY IBRAHIM AKIL");
  assert.equal(payload.nisn, "26.253.034");
  assert.equal(payload.kelas, "X T.E. 1");
  assert.equal(payload.nomorTeleponSiswa, "081234567890");
  assert.equal(payload.namaOrangTua, "ORTU");
  assert.equal(payload.hubunganOrangTua, "Ayah");
  assert.deepEqual(Object.keys(payload).sort(), [...STUDENT_EDIT_FIELDS].sort());
});

test("nilai di luar daftar resmi diganti nilai aman agar aturan tidak menolak", () => {
  const payload = buildStudentEditPayload({ nama: "A B", nisn: "", kelas: "", jenisKelamin: "X", hubunganOrangTua: "Tetangga" });
  assert.equal(payload.jenisKelamin, "");
  assert.equal(payload.hubunganOrangTua, "Orang tua");
});

test("validateStudentEdit menolak nomor telepon yang tidak wajar", () => {
  const payload = buildStudentEditPayload({ nama: "A B", nisn: "", kelas: "", jenisKelamin: "", nomorTeleponSiswa: "123", namaOrangTua: "", hubunganOrangTua: "Orang tua", nomorTeleponOrangTua: "" });
  const errors = validateStudentEdit(payload);
  assert.equal(errors.length, 1);
  assert.match(errors[0], /8–15 digit/);
});

test("validateStudentEdit meloloskan data yang benar", () => {
  const payload = buildStudentEditPayload({ nama: "SISWA UJI", nisn: "90001123", kelas: "XI RPL", jenisKelamin: "L", nomorTeleponSiswa: "081234567890", namaOrangTua: "ORANG TUA", hubunganOrangTua: "Orang tua", nomorTeleponOrangTua: "+6281234567890" });
  assert.deepEqual(validateStudentEdit(payload), []);
});

test("normalizePhone menerima format dengan spasi dan tanda hubung", () => {
  assert.equal(normalizePhone("+62 812-3456 7890"), "+6281234567890");
});

test("draf edit siswa bertahan ketika kontak berubah dari akun lain", () => {
  const original = { id: "s1", nama: "Alya", nisn: "12345678", kelas: "XI RPL", status: "aktif", tahunAjaran: "2026/2027", nomorTeleponSiswa: "081234567890", poinPelanggaran: 0 };
  const initial = newStudentEditState(original);
  const editing = { ...initial, draft: { ...initial.draft, nama: "Alya Putri" } };

  const unrelatedUpdate = reconcileStudentEdit(editing, { ...original, poinPelanggaran: 5 });
  assert.equal(unrelatedUpdate.draft.nama, "Alya Putri");
  assert.equal(hasStudentEditConflict(unrelatedUpdate), false);

  const remoteUpdate = reconcileStudentEdit(unrelatedUpdate, { ...original, nomorTeleponSiswa: "081299999999" });
  assert.equal(remoteUpdate.draft.nama, "Alya Putri");
  assert.equal(hasStudentEditConflict(remoteUpdate), true);

  const reloaded = newStudentEditState(remoteUpdate.latest);
  assert.equal(reloaded.draft.nomorTeleponSiswa, "081299999999");
  assert.equal(hasStudentEditConflict(reloaded), false);
});

test("form bersih mengikuti perubahan baru, tetapi perubahan status menandai draf lama", () => {
  const original = { id: "s1", nama: "Alya", kelas: "XI RPL", status: "aktif", tahunAjaran: "2026/2027" };
  const updated = reconcileStudentEdit(newStudentEditState(original), { ...original, nama: "Alya Putri" });
  assert.equal(updated.draft.nama, "Alya Putri");
  assert.equal(hasStudentEditConflict(updated), false);

  const editing = { ...updated, draft: { ...updated.draft, nama: "Alya P." } };
  const archived = reconcileStudentEdit(editing, { ...updated.latest, status: "lulus" });
  assert.equal(archived.draft.nama, "Alya P.");
  assert.equal(hasStudentEditConflict(archived), true);
  assert.equal(sameStudentEditVersion(archived.baseline, archived.latest), false);
});
