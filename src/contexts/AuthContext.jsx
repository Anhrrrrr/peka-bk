import { useEffect, useState } from "react";
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
} from "firebase/auth";
import { doc, onSnapshot } from "firebase/firestore";
import { auth, db } from "../lib/firebase";
import { AuthContext } from "./auth-context";

export function AuthProvider({ children }) {
  const [firebaseUser, setFirebaseUser] = useState(null);
  const [profile, setProfile] = useState(null); // dokumen dari koleksi users/{uid}
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let profileRequest = 0;
    let unsubscribeProfile = () => {};
    const unsubscribeAuth = onAuthStateChanged(auth, (user) => {
      const currentRequest = ++profileRequest;
      unsubscribeProfile();
      setFirebaseUser(user);
      setProfile(null);
      setLoading(Boolean(user));
      if (!user) return;

      unsubscribeProfile = onSnapshot(doc(db, "users", user.uid), (snap) => {
        if (currentRequest !== profileRequest) return;
        const data = snap.exists() ? snap.data() : null;
        const validRole = (data?.role === "guru_bk" || data?.role === "wali_kelas") && data?.aktif !== false;
        setProfile(validRole ? { id: snap.id, ...data } : null);
        setLoading(false);
      }, (err) => {
        if (currentRequest !== profileRequest) return;
        console.error("Gagal memuat profil user:", err);
        setProfile(null);
        setLoading(false);
      });
    });
    return () => {
      ++profileRequest;
      unsubscribeProfile();
      unsubscribeAuth();
    };
  }, []);

  const login = (email, password) =>
    signInWithEmailAndPassword(auth, email, password);

  const logout = () => signOut(auth);

  const value = {
    firebaseUser,
    profile, // { role: "guru_bk" | "wali_kelas", nama, kelasAmpu?, ... }
    role: profile?.role ?? null,
    loading,
    login,
    logout,
    isGuruBK: profile?.role === "guru_bk",
    isWaliKelas: profile?.role === "wali_kelas",
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
