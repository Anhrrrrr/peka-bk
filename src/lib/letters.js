import { collection, doc, serverTimestamp, setDoc } from "firebase/firestore";
import { auth, db } from "./firebase";
import { validateLetter } from "./letterTemplates";

// Satu salinan immutable: tidak menyentuh data induk atau catatan layanan siswa.
export async function saveLetterCopy({ id, studentId, type, form }) {
  const errors = validateLetter(type, form);
  if (errors.length) throw new Error(errors[0]);
  const ref = id ? doc(db, "student_letters", id) : doc(collection(db, "student_letters"));
  await setDoc(ref, {
    studentId, type, form, namaSiswa: form.namaSiswa, kelas: form.kelas,
    templateVersion: 1, dibuatOleh: auth.currentUser.uid, dibuatPada: serverTimestamp(),
  });
  return ref.id;
}
