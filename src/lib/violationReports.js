import { addDoc, collection, serverTimestamp } from "firebase/firestore";
import { auth, db } from "./firebase";

export function createViolationReport({ student, kategori, tanggal, lokasi, kronologi, tindakanAwal, reporter }) {
  return addDoc(collection(db, "violation_reports"), {
    studentId: student.id,
    namaSiswa: student.nama,
    nisn: student.nisn || "",
    kelas: student.kelas,
    tahunAjaran: student.tahunAjaran || "",
    kategori: kategori.trim(),
    tanggal,
    lokasi: lokasi.trim(),
    kronologi: kronologi.trim(),
    tindakanAwal: tindakanAwal.trim(),
    status: "dikirim",
    dilaporkanOleh: auth.currentUser?.uid || "",
    namaPelapor: reporter?.nama || "Wali Kelas",
    dibuatPada: serverTimestamp(),
  });
}
