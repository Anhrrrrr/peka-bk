import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { collection, onSnapshot } from "firebase/firestore";
import { CalendarHeart, Clock3, Inbox, Search, UserRoundCheck } from "lucide-react";
import { db } from "../../lib/firebase";
import { Badge, Button, Card, EmptyState, PageHeader, Select, Spinner } from "../../components/ui/ui";

const timeValue = (value) => value?.toMillis?.() ?? 0;
const formatDate = (value) => value ? new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric" }).format(value.toDate ? value.toDate() : new Date(`${value}T00:00:00`)) : "—";
const statusTone = { diajukan: "amber", diverifikasi: "navy", dijadwalkan: "navy", selesai: "green", ditolak: "red" };

export function CounselingDashboard() {
  const [requests, setRequests] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("Semua");
  useEffect(() => {
    const onError = (err) => { console.error("Data konseling gagal dimuat:", err); setError("Data konseling gagal dimuat. Muat ulang untuk mencoba kembali."); setLoading(false); };
    const stopRequests = onSnapshot(collection(db, "counseling_requests"), (snapshot) => { setRequests(snapshot.docs.map((item) => ({ id: item.id, ...item.data() }))); setLoading(false); }, onError);
    const stopSessions = onSnapshot(collection(db, "counseling_sessions"), (snapshot) => setSessions(snapshot.docs.map((item) => ({ id: item.id, ...item.data() }))), onError);
    return () => { stopRequests(); stopSessions(); };
  }, []);
  const filtered = useMemo(() => requests.filter((item) => (status === "Semua" || item.status === status) && (!search || item.nama?.toLowerCase().includes(search.toLowerCase()) || item.nisn?.includes(search) || item.kelas?.toLowerCase().includes(search.toLowerCase()))).sort((a, b) => timeValue(b.dibuatPada) - timeValue(a.dibuatPada)), [requests, search, status]);
  const openCount = requests.filter((item) => ["diajukan", "diverifikasi"].includes(item.status)).length;
  const scheduledCount = requests.filter((item) => item.status === "dijadwalkan").length;
  return <div><PageHeader eyebrow="Layanan Konseling" title="Konseling Siswa" description="Kelola pengajuan, jadwalkan pertemuan, dan hubungkan catatan sesi ke profil siswa." actions={<Button as={Link} to="/konseling/sesi/baru" variant="accent"><CalendarHeart size={16} /> Catat Sesi</Button>} />
    {error && <p role="alert" className="mb-4 rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</p>}
    <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-3"><Card className="p-4"><div className="flex items-center gap-3"><div className="hidden h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-700 sm:flex"><Inbox size={18} /></div><div><p className="font-display text-2xl font-bold">{openCount}</p><p className="text-xs text-ink-500">Perlu ditinjau</p></div></div></Card><Card className="p-4"><div className="flex items-center gap-3"><div className="hidden h-10 w-10 items-center justify-center rounded-xl bg-navy-50 text-navy-700 sm:flex"><Clock3 size={18} /></div><div><p className="font-display text-2xl font-bold">{scheduledCount}</p><p className="text-xs text-ink-500">Sudah dijadwalkan</p></div></div></Card><Card className="col-span-2 p-4 sm:col-span-1"><div className="flex items-center gap-3"><div className="hidden h-10 w-10 items-center justify-center rounded-xl bg-green-100 text-green-600 sm:flex"><UserRoundCheck size={18} /></div><div><p className="font-display text-2xl font-bold">{sessions.length}</p><p className="text-xs text-ink-500">Total sesi</p></div></div></Card></div>
    <div className="mb-4 grid gap-2 rounded-2xl border border-ink-100 bg-white/70 p-2.5 sm:flex sm:flex-wrap sm:gap-3"><div className="relative min-w-0 sm:min-w-[180px] sm:flex-1"><Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-300" /><input aria-label="Cari pengajuan berdasarkan nama, NISN, atau kelas" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Cari nama, NISN, atau kelas..." className="w-full rounded-xl border-0 bg-transparent py-2.5 pl-10 pr-3 text-sm outline-none" /></div><Select aria-label="Filter status pengajuan" value={status} onChange={(event) => setStatus(event.target.value)} className="min-h-11 w-full sm:w-40"><option>Semua</option><option value="diajukan">Diajukan</option><option value="diverifikasi">Diverifikasi</option><option value="dijadwalkan">Dijadwalkan</option><option value="selesai">Selesai</option><option value="ditolak">Ditolak</option></Select></div>
    <Card className="overflow-hidden border-t-4 border-t-navy-950">{loading ? <div className="flex justify-center py-16"><Spinner /></div> : filtered.length === 0 ? <EmptyState icon={Inbox} title="Belum ada pengajuan" description="Pengajuan siswa dari portal publik akan muncul di kotak masuk ini." /> : <div className="divide-y divide-ink-100">{filtered.map((item) => <article key={item.id} className="grid gap-4 p-5 lg:grid-cols-[1fr_0.8fr_auto] lg:items-center"><div><div className="flex flex-wrap items-center gap-2"><h2 className="font-semibold text-ink-900">{item.nama}</h2><Badge tone={statusTone[item.status] ?? "neutral"}>{item.status}</Badge>{item.prioritasSiswa !== "normal" && <Badge tone="red">{item.prioritasSiswa}</Badge>}</div><p className="mt-1 text-xs text-ink-500">{item.kelas} · {item.nisn} · diajukan {formatDate(item.dibuatPada)}</p><p className="mt-2 text-sm text-ink-700"><span className="font-semibold">{item.topik}:</span> {item.ceritaSingkat || "Memilih membicarakan langsung saat sesi."}</p></div><div className="text-xs leading-6 text-ink-500"><p><strong className="text-ink-700">Kontak aman:</strong> {item.caraDihubungi}</p><p><strong className="text-ink-700">Waktu:</strong> {item.waktuPilihan || "Fleksibel"}</p></div><Button as={Link} to={`/konseling/sesi/baru?request=${item.id}`} variant={item.status === "selesai" ? "outline" : "primary"} size="sm" className="min-h-11">{item.status === "selesai" ? "Lihat / tambah sesi" : "Proses pengajuan"}</Button></article>)}</div>}</Card>
  </div>;
}
