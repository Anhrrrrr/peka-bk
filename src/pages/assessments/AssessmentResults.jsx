import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { collection, getCountFromServer, onSnapshot, orderBy, query } from "firebase/firestore";
import { ArrowRight, BarChart3, ClipboardCheck, Search, Users } from "lucide-react";
import { db } from "../../lib/firebase";
import { Badge, Button, Card, EmptyState, PageHeader, Select, Spinner } from "../../components/ui/ui";

function formatDate(value) {
  if (!value) return "—";
  const date = value.toDate ? value.toDate() : new Date(value);
  return new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric" }).format(date);
}

export function AssessmentResults() {
  const [rooms, setRooms] = useState([]);
  const [counts, setCounts] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [kelas, setKelas] = useState("Semua");
  const [status, setStatus] = useState("Semua");

  useEffect(() => onSnapshot(
    query(collection(db, "assessment_rooms"), orderBy("dibuatPada", "desc")),
    async (snapshot) => {
      const rows = snapshot.docs.map((item) => ({ id: item.id, ...item.data() }));
      setRooms(rows); setLoading(false);
      const entries = await Promise.all(rows.map(async (room) => {
        try {
          const result = await getCountFromServer(collection(db, "assessment_rooms", room.id, "responses"));
          return [room.id, result.data().count];
        } catch { return [room.id, null]; }
      }));
      setCounts(Object.fromEntries(entries));
    },
    (snapshotError) => { console.error("Gagal memuat hasil asesmen:", snapshotError); setError("Data hasil asesmen gagal dimuat."); setLoading(false); }
  ), []);

  const classes = useMemo(() => ["Semua", ...new Set(rooms.flatMap((room) => room.targetLabels || [room.kelas]).filter(Boolean))], [rooms]);
  const filtered = useMemo(() => rooms.filter((room) => {
    const keyword = search.trim().toLowerCase();
    const labels = room.targetLabels || [room.kelas];
    return (!keyword || room.judul?.toLowerCase().includes(keyword) || labels.join(" ").toLowerCase().includes(keyword))
      && (kelas === "Semua" || labels.includes(kelas))
      && (status === "Semua" || room.status === status);
  }), [rooms, search, kelas, status]);
  const totalResponses = Object.values(counts).reduce((sum, value) => sum + Number(value || 0), 0);
  const completedRooms = rooms.filter((room) => Number(counts[room.id] || 0) > 0).length;

  return <div>
    <PageHeader eyebrow="Data Asesmen" title="Data & Hasil Asesmen" description="Telusuri riwayat pelaksanaan, buka analisis individu dan kelas, lalu ekspor laporan." actions={<Button as={Link} to="/asesmen" variant="outline">Pelaksanaan room <ArrowRight size={16} /></Button>} />
    <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
      <Metric icon={ClipboardCheck} value={rooms.length} label="Pelaksanaan tersimpan" tone="navy" />
      <Metric icon={Users} value={totalResponses} label="Total respons" tone="amber" />
      <Metric icon={BarChart3} value={completedRooms} label="Memiliki hasil" tone="green" />
    </div>
    <div className="mb-4 grid gap-2 rounded-2xl border border-ink-100 bg-white/70 p-2.5 sm:flex sm:flex-wrap sm:items-center sm:gap-3">
      <div className="relative min-w-0 sm:min-w-[220px] sm:flex-1"><Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-300" /><input aria-label="Cari judul atau kelas asesmen" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari judul atau kelas..." className="min-h-11 w-full rounded-xl border-0 bg-transparent py-2.5 pl-10 pr-3.5 text-sm outline-none focus:bg-white focus:ring-2 focus:ring-navy-100" /></div>
      <div className="grid grid-cols-2 gap-2 sm:contents"><div className="min-w-0 sm:contents"><Select aria-label="Filter kelas asesmen" value={kelas} onChange={(e) => setKelas(e.target.value)} className="min-h-11 w-full sm:w-44">{classes.map((item) => <option key={item}>{item}</option>)}</Select></div>
      <div className="min-w-0 sm:contents"><Select aria-label="Filter status room" value={status} onChange={(e) => setStatus(e.target.value)} className="min-h-11 w-full sm:w-40"><option>Semua</option><option value="terbuka">Terbuka</option><option value="ditutup">Ditutup</option></Select></div></div>
    </div>
    <Card className="overflow-hidden border-t-4 border-t-navy-950">
      {loading ? <div className="flex justify-center py-20"><Spinner /></div> : error ? <EmptyState icon={BarChart3} title="Hasil belum dapat dimuat" description={error} /> : filtered.length === 0 ? <EmptyState icon={BarChart3} title="Data hasil tidak ditemukan" description="Ubah filter atau mulai pelaksanaan asesmen baru." /> : <div className="divide-y divide-ink-100">{filtered.map((room) => {
        const responseCount = counts[room.id];
        return <div key={room.id} className="group flex flex-wrap items-center gap-3 px-4 py-4 hover:bg-navy-50/40 sm:gap-4 sm:px-5"><div className="hidden h-11 w-11 items-center justify-center rounded-xl bg-navy-50 text-navy-700 sm:flex"><BarChart3 size={20} /></div><div className="min-w-0 w-full sm:flex-1"><div className="flex flex-wrap items-center gap-2"><h2 className="font-display font-semibold text-ink-900">{room.judul}</h2><Badge tone={room.status === "terbuka" ? "green" : "neutral"}>{room.status}</Badge></div><p className="mt-1 text-xs text-ink-500">{room.targetLabels?.join(", ") || room.kelas} · {formatDate(room.dibuatPada)} · {room.questions?.length || 0} pernyataan</p></div><div className="min-w-0 flex-1 text-left sm:min-w-24 sm:text-right"><p className="font-display text-xl font-bold text-ink-900">{responseCount ?? "—"}<span className="text-sm font-normal text-ink-400">/{room.jumlahPeserta || 0}</span></p><p className="text-xs text-ink-500">respons</p></div><Button as={Link} to={`/asesmen/hasil/${room.id}`} size="sm" variant={responseCount ? "accent" : "outline"} className="min-h-11">Lihat hasil <ArrowRight size={15} /></Button></div>;
      })}</div>}
    </Card>
  </div>;
}

function Metric({ icon: Icon, value, label, tone }) {
  const colors = { navy: "bg-navy-950 text-white", amber: "bg-amber-100 text-amber-700", green: "bg-green-100 text-green-600" };
  return <Card className={`p-3 sm:p-4 ${tone === "green" ? "col-span-2 sm:col-span-1" : ""}`}><div className="flex items-center gap-3"><div className={`hidden h-10 w-10 items-center justify-center rounded-xl sm:flex ${colors[tone]}`}><Icon size={18} /></div><div><p className="font-display text-2xl font-bold text-ink-900">{value}</p><p className="text-xs text-ink-500">{label}</p></div></div></Card>;
}
