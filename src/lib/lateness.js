import { assertCurrentStudent } from "./studentStatus";
import { collection, deleteDoc, doc, getDocs, query, where, runTransaction, serverTimestamp } from "firebase/firestore";
import { auth, db } from "./firebase";

const latenessRef = collection(db, "lateness_records");

export async function createLatenessRecord({ student, tanggal, waktu, keterangan, recorder }) {
  if (!student?.id) throw new Error("Pilih siswa terlebih dahulu.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(waktu)) throw new Error("Tanggal atau waktu tidak valid.");
  const existing = await getDocs(query(latenessRef, where("studentId", "==", student.id), where("kelas", "==", student.kelas), where("tanggal", "==", tanggal)));
  if (!existing.empty) throw new Error("Siswa sudah tercatat terlambat pada tanggal ini.");
  const ref = doc(latenessRef, `${student.id}_${tanggal}`);
  await runTransaction(db, async (transaction) => {
    const [snapshot, studentSnapshot] = await Promise.all([transaction.get(ref), transaction.get(doc(db, 'students', student.id))]);
    if (!studentSnapshot.exists()) throw new Error('Siswa tidak ditemukan.');
    assertCurrentStudent(studentSnapshot.data(), student);
    if (snapshot.exists()) throw new Error("Siswa sudah tercatat terlambat pada tanggal ini.");
    transaction.set(ref, {
    studentId: student.id,
    namaSiswa: student.nama,
    nisn: student.nisn || "",
    kelas: student.kelas || "",
    tahunAjaran: student.tahunAjaran || "",
    tanggal,
    waktu,
    keterangan: keterangan.trim(),
    dicatatOleh: auth.currentUser?.uid || "",
    namaPencatat: recorder?.nama || "",
    dibuatPada: serverTimestamp(),
    });
  });
  return ref;
}

export async function deleteLatenessRecord(id) {
  return deleteDoc(doc(db, "lateness_records", id));
}
