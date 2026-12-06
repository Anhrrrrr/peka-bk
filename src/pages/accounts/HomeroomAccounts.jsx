import { isActiveStudent } from "../../lib/studentStatus";
import { useEffect, useMemo, useState } from "react";
import { collection, onSnapshot, orderBy, query } from "firebase/firestore";
import { AlertCircle, CheckCircle2, KeyRound, School, UserCog, UserPlus } from "lucide-react";
import { db } from "../../lib/firebase";
import { createHomeroomAccount, setHomeroomAccountActive, setHomeroomClass } from "../../lib/homeroomAccounts";
import { Badge, Button, Card, EmptyState, Input, PageHeader, Select, Spinner } from "../../components/ui/ui";

const initialForm = { nama: "", email: "", password: "", kelasAmpu: "" };

function authErrorMessage(error) {
  const messages = {
    "auth/email-already-in-use": "Email sudah digunakan oleh akun lain.",
    "auth/invalid-email": "Format email tidak valid.",
    "auth/weak-password": "Password terlalu lemah. Gunakan minimal 6 karakter.",
    "auth/operation-not-allowed": "Pendaftaran email/password belum diaktifkan di Firebase Authentication.",
  };
  return messages[error?.code] || error?.message || "Akun gagal dibuat.";
}

export function HomeroomAccounts() {
  const [accounts, setAccounts] = useState([]);
  const [students, setStudents] = useState([]);
  const [form, setForm] = useState(initialForm);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [updatingId, setUpdatingId] = useState("");
  const [message, setMessage] = useState(null);

  useEffect(() => {
    const unsubUsers = onSnapshot(
      query(collection(db, "users"), orderBy("nama", "asc")),
      (snapshot) => {
        setAccounts(snapshot.docs.map((item) => ({ id: item.id, ...item.data() })).filter((item) => item.role === "wali_kelas"));
        setLoading(false);
      },
      (error) => {
        console.error("Gagal memuat akun wali kelas:", error);
        setMessage({ tone: "error", text: "Daftar akun gagal dimuat." });
        setLoading(false);
      }
    );
    const unsubStudents = onSnapshot(collection(db, "students"), (snapshot) => {
      setStudents(snapshot.docs.map((item) => item.data()).filter(isActiveStudent));
    });
    return () => { unsubUsers(); unsubStudents(); };
  }, []);

  const classes = useMemo(
    () => Array.from(new Set(students.map((item) => item.kelas).filter(Boolean))).sort((a, b) => a.localeCompare(b, "id", { numeric: true })),
    [students]
  );
  const studentCounts = useMemo(() => students.reduce((result, item) => {
    result[item.kelas] = (result[item.kelas] || 0) + 1;
    return result;
  }, {}), [students]);

  async function handleSubmit(event) {
    event.preventDefault();
    setMessage(null);
    if (!form.nama.trim() || !form.email.trim() || !form.kelasAmpu || form.password.length < 6) {
      setMessage({ tone: "error", text: "Lengkapi nama, email, kelas, dan password minimal 6 karakter." });
      return;
    }
    setSaving(true);
    try {
      await createHomeroomAccount(form);
      setForm(initialForm);
      setMessage({ tone: "success", text: "Akun wali kelas berhasil dibuat dan langsung terhubung ke kelas." });
    } catch (error) {
      console.error("Gagal membuat akun wali kelas:", error);
      setMessage({ tone: "error", text: authErrorMessage(error) });
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(account) {
    setUpdatingId(account.id);
    setMessage(null);
    try {
      await setHomeroomAccountActive(account.id, account.aktif === false);
    } catch (error) {
      console.error("Gagal mengubah status akun:", error);
      setMessage({ tone: "error", text: "Status akun gagal diperbarui." });
    } finally {
      setUpdatingId("");
    }
  }

  async function changeClass(account, kelasAmpu) {
    setUpdatingId(account.id);
    setMessage(null);
    try {
      await setHomeroomClass(account.id, kelasAmpu);
      setMessage({ tone: 'success', text: `Kelas ampu ${account.nama} diperbarui menjadi ${kelasAmpu}.` });
    } catch (error) {
      setMessage({ tone: 'error', text: error.message || 'Kelas ampu gagal diperbarui.' });
    } finally { setUpdatingId(''); }
  }

  return <div>
    <PageHeader eyebrow="Administrasi" title="Akun Wali Kelas" description="Buat akun dan tentukan satu kelas ampu. Wali kelas hanya mendapat ringkasan yang relevan untuk tindak lanjut." />

    {message && <div role="alert" className={`mb-5 flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm ${message.tone === "success" ? "border-green-200 bg-green-50 text-green-700" : "border-red-200 bg-red-50 text-red-700"}`}>
      {message.tone === "success" ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
      <span>{message.text}</span>
    </div>}

    <div className="grid gap-5 xl:grid-cols-[0.82fr_1.18fr]">
      <Card className="p-5">
        <div className="mb-5 flex items-center gap-3"><div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-700"><UserPlus size={19} /></div><div><h2 className="font-display font-bold text-ink-900">Buat akun baru</h2><p className="text-xs text-ink-500">Email dan password dipakai pada halaman login PEKA.</p></div></div>
        <form className="space-y-4" onSubmit={handleSubmit}>
          <Input label="Nama lengkap wali kelas" value={form.nama} onChange={(e) => setForm({ ...form, nama: e.target.value })} placeholder="Contoh: Nurhayati, S.Pd." />
          <Input label="Alamat email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="wali.kelas@sekolah.sch.id" />
          <Select label="Kelas yang diampu" value={form.kelasAmpu} onChange={(e) => setForm({ ...form, kelasAmpu: e.target.value })}>
            <option value="">Pilih kelas</option>{classes.map((item) => <option key={item} value={item}>{item} · {studentCounts[item]} siswa</option>)}
          </Select>
          <Input label="Password sementara" type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} hint="Minimal 6 karakter. Sampaikan secara pribadi kepada wali kelas." />
          <Button type="submit" variant="accent" className="w-full" disabled={saving}>{saving ? <Spinner className="h-4 w-4" /> : <KeyRound size={16} />} Buat dan hubungkan akun</Button>
        </form>
      </Card>

      <Card className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-ink-100 px-5 py-4"><div><h2 className="font-display font-bold text-ink-900">Daftar wali kelas</h2><p className="text-xs text-ink-500">Akses dibatasi otomatis berdasarkan kelas ampu.</p></div><Badge tone="navy">{accounts.length} akun</Badge></div>
        {loading ? <div className="flex justify-center py-16"><Spinner /></div> : accounts.length === 0 ? <EmptyState icon={UserCog} title="Belum ada akun wali kelas" description="Gunakan formulir untuk membuat akun wali kelas pertama." /> : <div className="divide-y divide-ink-100">{accounts.map((account) => <div key={account.id} className="flex flex-col items-stretch gap-4 p-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:p-5"><div className="flex min-w-0 items-center gap-3"><div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-navy-50 font-display text-sm font-bold text-navy-700">{(account.nama || "W").slice(0, 2).toUpperCase()}</div><div className="min-w-0"><p className="truncate font-semibold text-ink-900">{account.nama}</p><p className="truncate text-xs text-ink-500">{account.email || "Email tidak tersimpan"}</p><div className="mt-2 flex items-center gap-2"><Badge tone="navy"><School size={12} className="mr-1" /> {account.kelasAmpu || "Belum diatur"}</Badge><Badge tone={account.aktif === false ? "neutral" : "green"}>{account.aktif === false ? "Nonaktif" : "Aktif"}</Badge></div></div></div><div className="grid gap-2 sm:flex sm:flex-wrap sm:items-center"><Select aria-label={`Kelas ampu ${account.nama}`} value={account.kelasAmpu || ''} disabled={Boolean(updatingId)} className="min-h-11 w-full sm:w-auto" onChange={event => changeClass(account, event.target.value)}><option value="" disabled>Pilih kelas ampu</option>{[...new Set([account.kelasAmpu, ...classes].filter(Boolean))].map(kelas => <option key={kelas} value={kelas}>{kelas}</option>)}</Select><Button size="sm" variant="outline" className="min-h-11 w-full sm:w-auto" disabled={updatingId === account.id} onClick={() => toggleActive(account)}>{updatingId === account.id ? <Spinner className="h-4 w-4" /> : null}{account.aktif === false ? "Aktifkan" : "Nonaktifkan"}</Button></div></div>)}</div>}
      </Card>
    </div>

    <Card className="mt-5 border-l-4 border-l-navy-900 p-5"><div className="flex gap-3"><UserCog className="shrink-0 text-navy-700" size={20} /><div><h3 className="font-semibold text-ink-900">Batas akses wali kelas</h3><p className="mt-1 text-sm leading-relaxed text-ink-500">Wali kelas dapat melihat siswa kelasnya, indikator perhatian, poin ringkas, dan rekomendasi tindak lanjut. Isi jawaban asesmen, kronologi kasus, cerita pengajuan, serta catatan sesi konseling tetap hanya dapat dilihat Guru BK.</p></div></div></Card>
  </div>;
}
