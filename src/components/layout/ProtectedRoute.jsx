import { Navigate } from "react-router-dom";
import { useAuth } from "../../contexts/auth-context";
import { Spinner } from "../ui/ui";

export function ProtectedRoute({ children, requireRole }) {
  const { firebaseUser, role, loading, logout } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-cream-100">
        <Spinner />
      </div>
    );
  }

  if (!firebaseUser) return <Navigate to="/login" replace />;

  if (!role) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-cream-100 p-6">
        <div className="max-w-md rounded-[14px] border border-red-100 bg-white p-6 text-center">
          <h1 className="font-display text-lg font-bold text-ink-900">Profil akun belum tersedia</h1>
          <p className="mt-2 text-sm text-ink-500">
            Akun Firebase ini belum memiliki profil dan role yang valid di Firestore.
            Hubungi Guru BK atau administrator.
          </p>
          <button
            type="button"
            onClick={logout}
            className="mt-5 rounded-xl bg-navy-900 px-4 py-2.5 text-sm font-semibold text-cream-100"
          >
            Kembali ke halaman masuk
          </button>
        </div>
      </div>
    );
  }

  if (requireRole && role !== requireRole) {
    return <Navigate to="/" replace />;
  }

  return children;
}
