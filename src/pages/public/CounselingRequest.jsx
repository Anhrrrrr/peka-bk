import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, CheckCircle2, LockKeyhole, Send } from "lucide-react";
import { submitCounselingRequest } from "../../lib/counseling";
import { Button, Input, Select, Spinner } from "../../components/ui/ui";
import { PekaWordmark } from "../../components/ui/PekaMark";

const initial = {
  nama: "", nisn: "", kelas: "", topik: "Pribadi", ceritaSingkat: "",
  caraDihubungi: "", waktuPilihan: "", prioritasSiswa: "normal",
};

export default function CounselingRequest() {
  const [form, setForm] = useState(initial);
  const [agreed, setAgreed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState("");
  const update = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }));

  async function submit(event) {
    event.preventDefault();
    if (form.nama.trim().length < 2 || form.kelas.trim().length < 2) {
      setError("Isi nama lengkap dan kelas dengan benar.");
      return;
    }
    if (!/^\d{5,20}$/.test(form.nisn)) {
      setError("NIS/NISN harus berisi 5–20 digit angka.");
      return;
    }
    if (form.caraDihubungi.trim().length < 2) {
      setError("Nomor HP / WhatsApp wajib diisi.");
      return;
    }
    if (!agreed) {
      setError("Baca dan setujui komitmen privasi sebelum mengirim.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await submitCounselingRequest(form);
      setSuccess(true);
      window.scrollTo(0, 0);
    } catch (requestError) {
      console.error("Pengajuan gagal:", requestError);
      setError("Pengajuan belum berhasil dikirim. Periksa koneksi lalu coba kembali.");
    } finally {
      setSaving(false);
    }
  }

  if (success) return (
    <main className="flex min-h-screen items-center justify-center bg-cream-100 p-4 sm:p-5">
      <div className="w-full max-w-lg rounded-2xl border border-green-100 bg-white p-6 text-center sm:p-8">
        <CheckCircle2 size={48} className="mx-auto text-green-600" />
        <h1 className="mt-5 font-display text-2xl font-bold">Pengajuan sudah diterima</h1>
        <p className="mt-3 text-sm leading-7 text-ink-500">Guru BK akan memverifikasi data dan menghubungimu melalui nomor HP / WhatsApp yang kamu tuliskan. Jika situasimu mendesak, temui orang dewasa tepercaya secara langsung.</p>
        <Button as={Link} to="/untuk-siswa" className="mt-6 min-h-11 w-full sm:w-auto">Kembali ke ruang siswa</Button>
      </div>
    </main>
  );

  return (
    <div className="min-h-screen bg-cream-100">
      <header className="border-b border-ink-100 bg-white/75">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-2 px-4 py-2 sm:px-5 sm:py-4">
          <PekaWordmark />
          <Link to="/untuk-siswa" className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-navy-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy-700">
            <ArrowLeft size={16} /> Kembali
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-7 sm:px-5 sm:py-10">
        <p className="text-xs font-semibold text-[#8B5718]">Ruang siswa</p>
        <h1 className="mt-2 font-display text-2xl font-bold tracking-tight sm:text-3xl">Ajukan konseling</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-ink-500">Cukup ceritakan garis besarnya. Kamu bisa menyampaikan detailnya langsung kepada Guru BK.</p>

        <form onSubmit={submit} className="mt-5 space-y-6 rounded-2xl border border-ink-100 bg-white p-4 sm:mt-7 sm:p-8">
          <fieldset className="space-y-4">
            <legend className="mb-3 font-display text-base font-bold text-ink-900">Tentang kamu</legend>
            <div className="grid gap-4 sm:grid-cols-2">
              <Input label="Nama lengkap" value={form.nama} onChange={update("nama")} maxLength={150} autoComplete="name" required />
              <Input label="NIS/NISN" inputMode="numeric" value={form.nisn} onChange={(event) => setForm((current) => ({ ...current, nisn: event.target.value.replace(/\D/g, "") }))} maxLength={20} hint="Minimal 5 digit" required />
              <Input label="Kelas" placeholder="Contoh: XI TKJ 1" value={form.kelas} onChange={update("kelas")} maxLength={50} required />
            </div>
          </fieldset>

          <fieldset className="space-y-4 border-t border-ink-100 pt-5">
            <legend className="font-display text-base font-bold text-ink-900">Yang ingin dibahas</legend>
            <Select label="Topik umum" value={form.topik} onChange={update("topik")}>
              <option>Pribadi</option><option>Sosial/pertemanan</option><option>Belajar</option>
              <option>Keluarga</option><option>Karier</option><option>Perundungan</option><option>Lainnya</option>
            </Select>
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-ink-700">Cerita singkat (opsional)</span>
              <textarea rows="3" maxLength={1000} value={form.ceritaSingkat} onChange={update("ceritaSingkat")} placeholder="Tulis gambaran umum yang membuatmu ingin berbicara..." className="w-full rounded-xl border border-ink-200 px-3.5 py-2.5 text-base outline-none focus:border-navy-600 focus:ring-2 focus:ring-navy-100 sm:text-sm" />
            </label>
          </fieldset>

          <fieldset className="space-y-4 border-t border-ink-100 pt-5">
            <legend className="font-display text-base font-bold text-ink-900">Cara menghubungimu</legend>
            <div className="grid gap-4 sm:grid-cols-2">
              <Input label="Nomor HP / WhatsApp" type="tel" inputMode="tel" placeholder="Contoh: 081234567890" value={form.caraDihubungi} onChange={update("caraDihubungi")} maxLength={250} autoComplete="tel" required />
              <Input label="Pilihan waktu (opsional)" placeholder="Contoh: waktu istirahat" value={form.waktuPilihan} onChange={update("waktuPilihan")} maxLength={150} />
            </div>
            <Select label="Seberapa segera kamu membutuhkan bantuan?" value={form.prioritasSiswa} onChange={update("prioritasSiswa")}>
              <option value="normal">Tidak mendesak</option>
              <option value="segera">Perlu segera</option>
              <option value="darurat">Saya merasa tidak aman</option>
            </Select>
            {form.prioritasSiswa === "darurat" && <p className="rounded-xl border border-red-200 bg-red-100/60 px-4 py-3 text-sm leading-6 text-red-700">Jangan menunggu balasan formulir. Segera temui Guru BK, guru piket, orang tua, atau orang dewasa tepercaya di dekatmu.</p>}
          </fieldset>

          <label className="flex cursor-pointer items-start gap-3 rounded-xl bg-navy-50 p-4 text-sm leading-6 text-navy-900">
            <input type="checkbox" checked={agreed} onChange={(event) => setAgreed(event.target.checked)} className="mt-1 h-5 w-5 shrink-0 accent-navy-900" />
            <span><strong className="flex items-center gap-1"><LockKeyhole size={14} /> Komitmen privasi</strong>Saya memahami data ini digunakan untuk layanan BK. Kerahasiaan dapat dibatasi jika terdapat risiko serius terhadap keselamatan.</span>
          </label>
          {error && <p role="alert" className="rounded-xl bg-red-100 px-4 py-3 text-sm text-red-700">{error}</p>}
          <Button type="submit" variant="accent" size="lg" className="min-h-12 w-full" disabled={saving}>
            {saving ? <><Spinner className="h-4 w-4" /> Mengirim...</> : <><Send size={16} /> Kirim pengajuan</>}
          </Button>
        </form>
      </main>
    </div>
  );
}
