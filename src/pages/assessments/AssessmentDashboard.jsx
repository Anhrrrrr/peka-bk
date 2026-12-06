import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { collection, onSnapshot, orderBy, query } from "firebase/firestore";
import { db } from "../../lib/firebase";
import { Badge, Button, Card, EmptyState, PageHeader, Spinner } from "../../components/ui/ui";
import { ClipboardCheck, Plus, Radio, Users, ArrowRight, RotateCcw, History } from "lucide-react";

export function AssessmentDashboard() {
  const [rooms, setRooms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const unsubscribe = onSnapshot(
      query(collection(db, "assessment_rooms"), orderBy("dibuatPada", "desc")),
      (snapshot) => {
        setRooms(snapshot.docs.map((room) => ({ id: room.id, ...room.data() })));
        setLoading(false);
      },
      (err) => {
        console.error("Gagal memuat room AKPD:", err);
        setError("Room AKPD belum dapat dimuat. Pastikan Firestore Rules sudah diterapkan.");
        setLoading(false);
      }
    );
    return unsubscribe;
  }, []);

  const activeCount = useMemo(() => rooms.filter((room) => room.status === "terbuka").length, [rooms]);
  const activeRooms = rooms.filter((room) => room.status === "terbuka");
  const historyRooms = rooms.filter((room) => room.status !== "terbuka");

  return (
    <div>
      <PageHeader
        eyebrow="Asesmen AKPD"
        title="Pelaksanaan Asesmen"
        description="Buat room, bagikan kode, pantau pelaksanaan, dan gunakan kembali instrumen sebelumnya."
        actions={<><Button as={Link} to="/asesmen/hasil" variant="outline"><ClipboardCheck size={16} /> Data & Hasil</Button><Button as={Link} to="/asesmen/baru" variant="accent"><Plus size={16} /> Buat Room</Button></>}
      />

      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Metric icon={ClipboardCheck} label="Total room" value={rooms.length} tone="navy" />
        <Metric icon={Radio} label="Sedang terbuka" value={activeCount} tone="amber" />
        <Metric icon={Users} label="Room selesai" value={rooms.length - activeCount} tone="green" />
      </div>

      <Card className="overflow-hidden border-t-4 border-t-navy-950 mb-5">
        <div className="flex items-center justify-between border-b border-ink-100 px-5 py-4"><div><h2 className="font-display font-semibold">Room aktif</h2><p className="mt-1 text-xs text-ink-500">Room yang sedang menerima jawaban siswa.</p></div><Badge tone="green">{activeRooms.length} aktif</Badge></div>
        {loading ? (
          <div className="flex justify-center py-20"><Spinner /></div>
        ) : error ? (
          <EmptyState icon={ClipboardCheck} title="Room belum dapat dimuat" description={error} />
        ) : activeRooms.length === 0 ? (
          <EmptyState
            icon={ClipboardCheck}
            title="Tidak ada room yang terbuka"
            description="Buat room baru atau gunakan kembali instrumen dari riwayat."
            action={<Button as={Link} to="/asesmen/baru" variant="accent"><Plus size={16} /> Buat Room</Button>}
          />
        ) : (
          <div className="divide-y divide-ink-100">
            {activeRooms.map((room) => <RoomRow key={room.id} room={room} />)}
          </div>
        )}
      </Card>

      <Card className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-ink-100 px-5 py-4"><div className="flex items-center gap-3"><div className="flex h-9 w-9 items-center justify-center rounded-xl bg-ink-100 text-ink-500"><History size={17} /></div><div><h2 className="font-display font-semibold">Pelaksanaan terdahulu</h2><p className="mt-0.5 text-xs text-ink-500">Gunakan kembali instrumen. Analisis lengkap tersedia di menu Data & Hasil.</p></div></div><Badge tone="neutral">{historyRooms.length} riwayat</Badge></div>
        {historyRooms.length === 0 ? <EmptyState icon={History} title="Belum ada riwayat" description="Room yang sudah ditutup akan tersimpan di sini." /> : <div className="divide-y divide-ink-100">{historyRooms.map((room) => <RoomRow key={room.id} room={room} reusable />)}</div>}
      </Card>
    </div>
  );
}

function RoomRow({ room, reusable = false }) {
  const answerLabel = room.answerConfig?.type === "scale_5" ? "Skala 1–5" : "Ya / Tidak";
  return <div className="group flex flex-wrap items-center gap-3 px-4 py-4 transition-colors hover:bg-amber-50/50 sm:gap-4 sm:px-5">
    <div className="hidden h-11 w-11 items-center justify-center rounded-xl bg-navy-50 text-navy-700 sm:flex"><ClipboardCheck size={20} /></div>
    <Link to={`/asesmen/room/${room.id}`} className="min-w-0 w-full sm:flex-1">
      <div className="flex flex-wrap items-center gap-2"><h3 className="font-display font-semibold text-ink-900">{room.judul}</h3><Badge tone={room.status === "terbuka" ? "green" : "neutral"}>{room.status}</Badge></div>
      <p className="mt-1 text-xs text-ink-500">{room.kelas} · {room.questions?.length ?? 0} pertanyaan · {answerLabel}</p>
    </Link>
    {reusable ? <div className="flex w-full gap-2 sm:w-auto"><Button as={Link} to={`/asesmen/hasil/${room.id}`} variant="outline" size="sm" className="min-h-11 flex-1 sm:flex-none">Lihat Hasil</Button><Button as={Link} to={`/asesmen/baru?from=${room.id}`} variant="outline" size="sm" className="min-h-11 flex-1 sm:flex-none"><RotateCcw size={14} /> Gunakan Lagi</Button></div> : <div className="rounded-xl bg-ink-100 px-3 py-2 font-mono text-sm font-bold tracking-[0.15em] text-navy-800">{room.kodeRoom}</div>}
    {!reusable && <Link to={`/asesmen/room/${room.id}`} aria-label={`Buka ${room.judul}`} className="ml-auto flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-ink-100 sm:ml-0 sm:min-h-0 sm:min-w-0 sm:border-0"><ArrowRight size={17} className="text-ink-500 transition-all group-hover:translate-x-1 group-hover:text-navy-700" /></Link>}
  </div>;
}

function Metric({ icon: Icon, label, value, tone }) {
  const tones = { navy: "bg-navy-950 text-cream-100", amber: "bg-amber-100 text-amber-700", green: "bg-green-100 text-green-600" };
  return <Card className={`p-3 sm:p-4 ${tone === "green" ? "col-span-2 sm:col-span-1" : ""}`}><div className="flex items-center gap-3"><div className={`hidden h-10 w-10 items-center justify-center rounded-xl sm:flex ${tones[tone]}`}><Icon size={18} /></div><div><p className="font-display text-2xl font-bold">{value}</p><p className="text-xs text-ink-500">{label}</p></div></div></Card>;
}
