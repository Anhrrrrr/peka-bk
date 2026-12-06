import { deleteApp, initializeApp } from "firebase/app";
import { createUserWithEmailAndPassword, deleteUser, getAuth, signOut } from "firebase/auth";
import { collection, doc, serverTimestamp, setDoc, updateDoc } from "firebase/firestore";
import { db, firebaseConfig } from "./firebase";

export async function createHomeroomAccount({ nama, email, password, kelasAmpu }) {
  const secondaryApp = initializeApp(firebaseConfig, `wali-kelas-${Date.now()}`);
  const secondaryAuth = getAuth(secondaryApp);

  try {
    const credential = await createUserWithEmailAndPassword(
      secondaryAuth,
      email.trim().toLowerCase(),
      password
    );

    try {
      await setDoc(doc(collection(db, "users"), credential.user.uid), {
        nama: nama.trim(),
        email: email.trim().toLowerCase(),
        role: "wali_kelas",
        kelasAmpu,
        aktif: true,
        dibuatPada: serverTimestamp(),
      });
    } catch (error) {
      try {
        await deleteUser(credential.user);
      } catch (rollbackError) {
        console.error("Gagal membatalkan akun Authentication tanpa profil:", rollbackError);
      }
      error.message = `Akun Authentication berhasil dibuat, tetapi profil gagal disimpan: ${error.message}`;
      throw error;
    }

    await signOut(secondaryAuth);
    return credential.user.uid;
  } finally {
    await deleteApp(secondaryApp);
  }
}

export function setHomeroomAccountActive(userId, aktif) {
  return updateDoc(doc(db, "users", userId), {
    aktif,
    diperbaruiPada: serverTimestamp(),
  });
}

export function setHomeroomClass(userId, kelasAmpu) {
  return updateDoc(doc(db, 'users', userId), {
    kelasAmpu,
    diperbaruiPada: serverTimestamp(),
  });
}
