import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useAuth } from "../../contexts/auth-context";
import { Button, Input } from "../../components/ui/ui";
import { PekaMark, PekaWordmark } from "../../components/ui/PekaMark";
import { AlertCircle } from "lucide-react";

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      await login(email, password);
      navigate("/");
    } catch {
      setError("Email atau kata sandi salah. Silakan coba lagi.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen grid lg:grid-cols-[1.08fr_0.92fr] bg-cream-100">
      {/* Sisi kiri — identitas & suasana */}
      <div className="peka-sidebar-grid hidden lg:flex flex-col justify-between bg-navy-950 text-cream-100 p-14 relative overflow-hidden">
        <div className="absolute -top-24 -right-24 w-96 h-96 rounded-full bg-navy-800/40 blur-3xl" />
        <div className="absolute bottom-0 left-0 w-full h-1/2 bg-gradient-to-t from-navy-900/60 to-transparent" />

        <div className="relative z-10">
          <div className="mt-5"><PekaWordmark tone="light" /></div>
        </div>

        <div className="relative z-10 flex flex-col items-start max-w-xl">
          <p className="mb-6 text-[11px] font-bold uppercase tracking-[0.2em] text-amber-400">Ruang aman untuk tumbuh</p>
          <div className="mb-8">
            <PekaMark size={88} tone="light" />
          </div>
          <h2 className="font-display text-4xl font-bold tracking-[-0.035em] leading-[1.15] max-w-lg">
            Setiap siswa punya cerita. PEKA membantu kita mendengarnya.
          </h2>
          <p className="text-cream-100/70 mt-4 max-w-sm text-sm leading-relaxed">
            PEKA membantu layanan Bimbingan &amp; Konseling di sekolah —
            asesmen, pencatatan kasus, dan konseling, dalam satu tempat.
          </p>
        </div>

      </div>

      {/* Sisi kanan — form login */}
      <div className="flex items-center justify-center p-4 sm:p-12 bg-cream-100">
        <div className="w-full max-w-md rounded-[20px] border border-ink-100 bg-white p-5 sm:rounded-[24px] sm:p-9">
          <div className="mb-5 flex justify-center lg:hidden">
            <div className="flex flex-col items-center gap-2"><PekaWordmark /></div>
          </div>

          <p className="mb-2 text-xs font-semibold text-[#8B5718]">Portal pendamping</p>
          <h1 className="font-display text-2xl tracking-[-0.025em] font-bold text-ink-900 mb-1.5">
            Selamat datang kembali
          </h1>
          <p className="text-sm text-ink-500 mb-8">
            Khusus untuk Guru BK dan Wali Kelas.
          </p>

          <form onSubmit={handleSubmit} className="space-y-4">
            <Input
              id="email"
              label="Email"
              type="email"
              placeholder="guru@example.com"
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
            <Input
              id="password"
              label="Kata sandi"
              type="password"
              placeholder="••••••••"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />

            {error && (
              <div role="alert" className="flex items-start gap-2 text-sm text-red-600 bg-red-100 rounded-xl px-3.5 py-3">
                <AlertCircle size={16} className="shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <Button type="submit" className="w-full" size="lg" disabled={submitting}>
              {submitting ? "Memeriksa..." : "Masuk"}
            </Button>
          </form>

          <div className="mt-8 pt-6 border-t border-ink-100 text-center">
            <p className="text-xs text-ink-500 mb-2">Siswa? Tidak perlu akun.</p>
            <div className="flex gap-2 justify-center">
              <Link
                to="/untuk-siswa"
                className="text-xs font-semibold text-navy-700 hover:text-navy-900 underline underline-offset-2"
              >
                Buka ruang siswa
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
