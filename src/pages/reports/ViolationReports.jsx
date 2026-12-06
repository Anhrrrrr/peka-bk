import { isActiveStudent } from "../../lib/studentStatus";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { AlertCircle, ArrowRight, CheckCircle2, ClipboardList, Send, ShieldAlert } from "lucide-react";
import { db } from "../../lib/firebase";
import { createViolationReport } from "../../lib/violationReports";
import { localDate } from "../../lib/dates";
import { useAuth } from "../../contexts/auth-context";
import { Badge, Button, Card, EmptyState, Input, PageHeader, Select, Spinner } from "../../components/ui/ui";

const categories = ["Kehadiran", "Kedisiplinan", "Seragam dan kerapian", "Sikap dan perilaku", "Akademik", "Perundungan", "Pelanggaran tata tertib", "Lainnya"];
/**
 * Harus berupa fungsi, bukan objek: nilai yang dievaluasi di level modul akan
 * membeku pada tanggal saat file pertama kali dimuat, sehingga tanggal pada form
 * bisa tertinggal bila tab dibiarkan terbuka dari hari sebelumnya.
 */
function emptyForm() {
  return { studentId: "", kategori: categories[0], tanggal: localDate(), lokasi: "", kronologi: "", tindakanAwal: "" };
}

function formatDate(value) {
  if (!value) return "—";
  const date = value.toDate ? value.toDate() : new Date(`${value}T00:00:00`);
  return new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric" }).format(date);
}

export function ViolationReports() {
  const { isGuruBK, profile, firebaseUser } = useAuth();
  const [reports, setReports] = useState([]);
  const [students, setStudents] = useState([]);
  const [form, setForm] = useState(() => emptyForm());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null);

  useEffect(() => {
    const reportsQuery = isGuruBK
      ? query(collection(db, "violation_reports"))
      : query(collection(db, "violation_reports"), where("dilaporkanOleh", "==", firebaseUser.uid));
    const unsubReports = onSnapshot(reportsQuery, (snapshot) => {
      const rows = snapshot.docs.map((item) => ({ id: item.id, ...item.data() }));
      rows.sort((a, b) => (b.dibuatPada?.toMillis?.() || 0) - (a.dibuatPada?.toMillis?.() || 0));
      setReports(rows); setLoading(false);
    }, (error) => { console.error("Gagal memuat laporan:", error); setMessage({ type: "error", text: "Laporan gagal dimuat." }); setLoading(false); });

    let unsubStudents = () => {};
    if (!isGuruBK && profile?.kelasAmpu) {
      unsubStudents = onSnapshot(query(collection(db, "students"), where("kelas", "==", profile.kelasAmpu)), (snapshot) => {
        setStudents(snapshot.docs.map((item) => ({ id: item.id, ...item.data() })).filter(isActiveStudent).sort((a, b) => (a.nama || "").localeCompare(b.nama || "", "id")));
      });
    }
    return () => { unsubReports(); unsubStudents(); };
  }, [isGuruBK, profile?.kelasAmpu, firebaseUser.uid]);

  const pending = useMemo(() => reports.filter((item) => item.status === "dikirim"), [reports]);

  async function submit(event) {
    event.preventDefault(); setMessage(null);
    const student = students.find((item) => item.id === form.studentId);
    if (!student || !form.tanggal || form.kronologi.trim().length < 10) {
      setMessage({ type: "error", text: "Pilih siswa dan tuliskan kronologi objektif minimal 10 karakter." }); return;
    }
    setSaving(true);
    try {
      await createViolationReport({ student, ...form, reporter: profile });
      setForm(emptyForm());
      setMessage({ type: "success", text: "Laporan berhasil dikirim kepada Guru BK. Poin siswa belum berubah." });
    } catch (error) {
      console.error("Gagal mengirim laporan:", error);
      setMessage({ type: "error", text: "Laporan gagal dikirim. Periksa koneksi dan coba lagi." });
    } finally { setSaving(false); }
  }

  if (isGuruBK) return <GuruReportList reports={reports} pending={pending} loading={loading} message={message} />;

  return <div>
    <PageHeader eyebrow="Koordinasi Wali Kelas" title="Laporkan Pelanggaran" description={`Kirim laporan awal siswa kelas ${profile?.kelasAmpu || "-"} untuk diverifikasi dan ditindaklanjuti Guru BK.`} />
    {message && <Notice message={message} />}
    <div className="grid gap-5 xl:grid-cols-[1fr_0.8fr]">
      <Card className="p-5 sm:p-6"><div className="mb-5 flex items-center gap-3"><div className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-100 text-red-600"><ShieldAlert size={18} /></div><div><h2 className="font-display font-bold text-ink-900">Informasi kejadian</h2><p className="text-xs text-ink-500">Tuliskan fakta yang dilihat atau dapat diverifikasi.</p></div></div>
        <form onSubmit={submit} className="space-y-4">
          <Select label="Siswa" value={form.studentId} onChange={(e) => setForm({ ...form, studentId: e.target.value })}><option value="">Pilih siswa kelas {profile?.kelasAmpu}</option>{students.map((item) => <option key={item.id} value={item.id}>{item.nama} · {item.nisn || "Tanpa NISN"}</option>)}</Select>
          <div className="grid gap-4 sm:grid-cols-2"><Select label="Kategori laporan" value={form.kategori} onChange={(e) => setForm({ ...form, kategori: e.target.value })}>{categories.map((item) => <option key={item}>{item}</option>)}</Select><Input label="Tanggal kejadian" type="date" value={form.tanggal} onChange={(e) => setForm({ ...form, tanggal: e.target.value })} /></div>
          <Input label="Lokasi" value={form.lokasi} onChange={(e) => setForm({ ...form, lokasi: e.target.value })} placeholder="Contoh: Ruang kelas" />
          <label className="block"><span className="mb-1.5 block text-sm font-medium text-ink-700">Kronologi objektif</span><textarea rows="5" maxLength="1500" value={form.kronologi} onChange={(e) => setForm({ ...form, kronologi: e.target.value })} placeholder="Jelaskan apa yang terjadi, waktu, dan pihak yang mengetahui..." className="w-full rounded-xl border border-ink-200 px-3.5 py-2.5 text-sm outline-none focus:border-navy-600 focus:ring-2 focus:ring-navy-100" /></label>
          <label className="block"><span className="mb-1.5 block text-sm font-medium text-ink-700">Tindakan awal (opsional)</span><textarea rows="3" maxLength="750" value={form.tindakanAwal} onChange={(e) => setForm({ ...form, tindakanAwal: e.target.value })} placeholder="Contoh: Menenangkan siswa dan menghubungi Guru BK..." className="w-full rounded-xl border border-ink-200 px-3.5 py-2.5 text-sm outline-none focus:border-navy-600 focus:ring-2 focus:ring-navy-100" /></label>
          <Button type="submit" variant="accent" className="w-full" disabled={saving}>{saving ? <Spinner className="h-4 w-4" /> : <Send size={16} />} Kirim kepada Guru BK</Button>
        </form>
      </Card>
      <Card className="overflow-hidden"><div className="border-b border-ink-100 px-5 py-4"><h2 className="font-display font-bold text-ink-900">Riwayat laporan saya</h2><p className="text-xs text-ink-500">Pantau status verifikasi Guru BK.</p></div><ReportRows reports={reports} loading={loading} own /></Card>
    </div>
  </div>;
}

function GuruReportList({ reports, pending, loading, message }) {
  return <div><PageHeader eyebrow="Kasus & Pelanggaran" title="Laporan Wali Kelas" description="Verifikasi laporan awal sebelum menjadikannya kasus dan menambahkan poin siswa." actions={<Button as={Link} to="/kasus" variant="outline">Kasus tercatat <ArrowRight size={16} /></Button>} />
    {message && <Notice message={message} />}
    <div className="mb-5 grid gap-3 sm:grid-cols-3"><Metric value={reports.length} label="Semua laporan" tone="navy" /><Metric value={pending.length} label="Menunggu verifikasi" tone="amber" /><Metric value={reports.filter((item) => item.status === "diproses").length} label="Sudah diproses" tone="green" /></div>
    <Card className="overflow-hidden"><ReportRows reports={reports} loading={loading} /></Card>
  </div>;
}

function ReportRows({ reports, loading, own = false }) {
  if (loading) return <div className="flex justify-center py-16"><Spinner /></div>;
  if (!reports.length) return <EmptyState icon={ClipboardList} title="Belum ada laporan" description={own ? "Laporan yang dikirim akan tampil di sini." : "Laporan dari wali kelas akan tampil di sini."} />;
  return <div className="divide-y divide-ink-100">{reports.map((item) => <div key={item.id} className="p-5"><div className="flex flex-wrap items-start justify-between gap-3"><div><div className="flex flex-wrap items-center gap-2"><p className="font-semibold text-ink-900">{item.namaSiswa}</p><Badge tone={item.status === "diproses" ? "green" : "amber"}>{item.status === "diproses" ? "Sudah diproses" : "Menunggu Guru BK"}</Badge></div><p className="mt-1 text-xs text-ink-500">{item.kelas} · {item.kategori} · {formatDate(item.tanggal)}{!own && item.namaPelapor ? ` · Dilaporkan ${item.namaPelapor}` : ""}</p></div>{!own && item.status === "dikirim" && <Button as={Link} to={`/kasus/baru?report=${item.id}`} size="sm" variant="accent" className="min-h-11 w-full sm:w-auto">Tinjau & proses <ArrowRight size={15} /></Button>}</div><p className="mt-3 text-sm leading-relaxed text-ink-700">{item.kronologi}</p>{item.tindakanAwal && <p className="mt-2 rounded-lg bg-navy-50 px-3 py-2 text-xs text-navy-800"><b>Tindakan awal:</b> {item.tindakanAwal}</p>}</div>)}</div>;
}

function Metric({ value, label, tone }) { const colors = { navy: "bg-navy-950 text-white", amber: "bg-amber-100 text-amber-700", green: "bg-green-100 text-green-600" }; return <Card className="p-4"><div className="flex items-center gap-3"><div className={`flex h-10 min-w-10 items-center justify-center rounded-xl font-display font-bold ${colors[tone]}`}>{value}</div><p className="text-sm text-ink-600">{label}</p></div></Card>; }
function Notice({ message }) { return <div role="alert" className={`mb-5 flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm ${message.type === "success" ? "border-green-200 bg-green-50 text-green-700" : "border-red-200 bg-red-50 text-red-700"}`}>{message.type === "success" ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}<span>{message.text}</span></div>; }
