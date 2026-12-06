import { assertCurrentStudent } from "./studentStatus.js";
import {
  collection,
  deleteField,
  doc,
  runTransaction,
  serverTimestamp,
} from "firebase/firestore";
import { auth, db } from "./firebase.js";

export async function createCase({ student, kategori, poin, tanggal, lokasi, kronologi, tindakLanjut, telahMenulisSuratPernyataan = false, reportId }) {
  const caseRef = doc(collection(db, "cases"));
  const studentRef = doc(db, "students", student.id);
  const reportRef = reportId ? doc(db, "violation_reports", reportId) : null;
  const numericPoints = Number(poin);

  await runTransaction(db, async (transaction) => {
    const [studentSnapshot, reportSnapshot] = await Promise.all([
      transaction.get(studentRef),
      reportRef ? transaction.get(reportRef) : Promise.resolve(null),
    ]);
    if (!studentSnapshot.exists()) throw new Error("Siswa tidak ditemukan.");

    const current = studentSnapshot.data();
    assertCurrentStudent(current, student);
    if (reportRef) {
      if (!reportSnapshot.exists()) throw new Error("Laporan wali kelas tidak ditemukan.");
      const report = reportSnapshot.data();
      if (report.status !== "dikirim") throw new Error("Laporan wali kelas sudah diproses. Muat ulang daftar laporan.");
      if (report.studentId !== student.id) throw new Error("Siswa pada laporan tidak sesuai dengan kasus.");
    }
    const currentPoints = Number(current.poinPelanggaran ?? 0);
    transaction.set(caseRef, {
      studentId: student.id,
      namaSiswa: student.nama,
      nisn: student.nisn ?? "",
      kelas: current.kelas,
      tahunAjaran: current.tahunAjaran || "",
      kategori: kategori.trim(),
      poin: numericPoints,
      tanggal,
      lokasi: lokasi.trim(),
      kronologi: kronologi.trim(),
      tindakLanjut: tindakLanjut.trim(),
      telahMenulisSuratPernyataan: Boolean(telahMenulisSuratPernyataan),
      status: "tercatat",
      dibuatOleh: auth.currentUser?.uid ?? "",
      dibuatPada: serverTimestamp(),
      sumberLaporanId: reportId || "",
    });
    transaction.update(studentRef, {
      poinPelanggaran: currentPoints + numericPoints,
      ditandai: currentPoints + numericPoints > 0,
    });
    if (reportId) {
      transaction.update(reportRef, {
        status: "diproses",
        caseId: caseRef.id,
        diprosesOleh: auth.currentUser?.uid ?? "",
        diprosesPada: serverTimestamp(),
      });
    }
  });

  return caseRef.id;
}

export async function deleteCase(caseItem) {
  const caseRef = doc(db, "cases", caseItem.id);

  await runTransaction(db, async (transaction) => {
    const caseSnapshot = await transaction.get(caseRef);
    if (!caseSnapshot.exists()) return;
    const storedCase = caseSnapshot.data();
    const studentRef = doc(db, "students", storedCase.studentId);
    const reportRef = storedCase.sumberLaporanId ? doc(db, "violation_reports", storedCase.sumberLaporanId) : null;
    const [studentSnapshot, reportSnapshot] = await Promise.all([
      transaction.get(studentRef),
      reportRef ? transaction.get(reportRef) : Promise.resolve(null),
    ]);

    transaction.delete(caseRef);
    if (studentSnapshot.exists()) {
      const storedPoints = Number(storedCase.poin ?? 0);
      const currentPoints = Number(studentSnapshot.data().poinPelanggaran ?? 0);
      const nextPoints = Math.max(0, currentPoints - storedPoints);
      transaction.update(studentRef, {
        poinPelanggaran: nextPoints,
        ditandai: nextPoints > 0,
      });
    }
    if (reportSnapshot?.exists() && reportSnapshot.data().caseId === caseRef.id && reportSnapshot.data().status === "diproses") {
      transaction.update(reportRef, {
        status: "dikirim",
        caseId: deleteField(),
        diprosesOleh: deleteField(),
        diprosesPada: deleteField(),
      });
    }
  });
}
