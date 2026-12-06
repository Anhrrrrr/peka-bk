import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { collection, onSnapshot, orderBy, query } from "firebase/firestore";
import { AlertCircle, Clock3, FileCheck2, FilePlus2, Search, ShieldAlert, Trash2, Users } from "lucide-react";
import { db } from "../../lib/firebase";
import { deleteCase } from "../../lib/cases";
import { Badge, Button, Card, EmptyState, PageHeader, Select, Spinner } from "../../components/ui/ui";

function formatDate(value) {
  if (!value) return "—";
  const date = value.toDate ? value.toDate() : new Date(`${value}T00:00:00`);
  return new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric" }).format(date);
}

export function CaseDashboard() {
  const [cases, setCases] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [kelas, setKelas] = useState("Semua");
  const [deletingId, setDeletingId] = useState("");

  useEffect(() => {
    const unsubscribe = onSnapshot(
      query(collection(db, "cases"), orderBy("dibuatPada", "desc")),
      (snapshot) => {
        setCases(snapshot.docs.map((item) => ({ id: item.id, ...item.data() })));
        setLoading(false);
      },
      (snapshotError) => {
        console.error("Gagal memuat kasus:", snapshotError);
        setError("Data kasus gagal dimuat. Periksa koneksi atau hak akses akun.");
        setLoading(false);
      }
    );
    return unsubscribe;
  }, []);

  const classOptions = useMemo(() => ["Semua", ...new Set(cases.map((item) => item.kelas).filter(Boolean))].sort((a, b) => a === "Semua" ? -1 : a.localeCompare(b, "id")), [cases]);
  const filtered = useMemo(() => cases.filter((item) => {
    const keyword = search.toLowerCase();
    return (kelas === "Semua" || item.kelas === kelas) &&
      (!keyword || item.namaSiswa?.toLowerCase().includes(keyword) || item.nisn?.includes(keyword) || item.kategori?.toLowerCase().includes(keyword));
  }), [cases, kelas, search]);
  const totalPoints = cases.reduce((sum, item) => sum + Number(item.poin ?? 0), 0);
  const studentCount = new Set(cases.map((item) => item.studentId)).size;

  async function handleDelete(item) {
    if (!window.confirm(`Hapus kasus ${item.namaSiswa} (${item.kategori})?\n\nPoin siswa akan dikurangi ${item.poin} secara otomatis.`)) return;
    setDeletingId(item.id);
    setError("");
    try {
      await deleteCase(item);
    } catch (deleteError) {
      console.error("Gagal menghapus kasus:", deleteError);
      setError("Kasus gagal dihapus. Silakan periksa koneksi lalu coba lagi.");
    } finally {
      setDeletingId("");
    }
  }

  return (
    <div>
      <PageHeader eyebrow="Layanan Responsif" title="Kasus & Pelanggaran" description="Catat kejadian, pantau akumulasi poin, dan dokumentasikan tindak lanjut siswa." actions={<><Button as={Link} to="/keterlambatan" variant="outline"><Clock3 size={16} /> Catat Terlambat</Button><Button as={Link} to="/kasus/baru" variant="accent"><FilePlus2 size={16} /> Catat Kasus</Button></>} />
      <div className="mb-5 grid grid-cols-3 gap-2 sm:gap-3">
        <Card className="p-3 sm:p-4"><div className="flex flex-col items-start gap-1 sm:flex-row sm:items-center sm:gap-3"><div className="hidden h-10 w-10 items-center justify-center sm:flex rounded-xl bg-navy-950 text-cream-100"><ShieldAlert size={18} /></div><div><p className="font-display text-2xl font-bold text-ink-900">{cases.length}</p><p className="text-xs text-ink-500">Kasus tercatat</p></div></div></Card>
        <Card className="p-3 sm:p-4"><div className="flex flex-col items-start gap-1 sm:flex-row sm:items-center sm:gap-3"><div className="hidden h-10 w-10 items-center justify-center sm:flex rounded-xl bg-amber-100 text-amber-700"><Users size={18} /></div><div><p className="font-display text-2xl font-bold text-ink-900">{studentCount}</p><p className="text-xs text-ink-500">Siswa terkait</p></div></div></Card>
        <Card className="p-3 sm:p-4"><div className="flex flex-col items-start gap-1 sm:flex-row sm:items-center sm:gap-3"><div className="hidden h-10 w-10 items-center justify-center sm:flex rounded-xl bg-red-100 text-red-600"><AlertCircle size={18} /></div><div><p className="font-display text-2xl font-bold text-ink-900">{totalPoints}</p><p className="text-xs text-ink-500">Total poin kasus</p></div></div></Card>
      </div>
      <div className="mb-4 flex flex-wrap items-center gap-3 rounded-2xl border border-ink-100 bg-white/70 p-2.5">
        <div className="relative min-w-[220px] flex-1"><Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-300" /><input aria-label="Cari kasus berdasarkan siswa, NISN, atau kategori" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Cari siswa, NISN, atau kategori..." className="min-h-11 w-full rounded-xl border-0 bg-transparent py-2.5 pl-10 pr-3.5 text-sm outline-none focus:bg-white focus:ring-2 focus:ring-navy-100" /></div>
        <div className="w-full sm:w-auto"><Select aria-label="Filter kelas kasus" value={kelas} onChange={(event) => setKelas(event.target.value)} className="min-h-11 w-full sm:w-44">{classOptions.map((item) => <option key={item}>{item}</option>)}</Select></div>
      </div>
      {error && <div role="alert" className="mb-4 flex gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"><AlertCircle size={17} className="shrink-0" />{error}</div>}
      <Card className="overflow-hidden border-t-4 border-t-navy-950">
        {loading ? <div className="flex justify-center py-16"><Spinner /></div> : filtered.length === 0 ? <EmptyState icon={ShieldAlert} title="Belum ada kasus tercatat" description="Catat kasus pertama untuk mulai memantau penanganan dan akumulasi poin siswa." action={<Button as={Link} to="/kasus/baru" variant="accent"><FilePlus2 size={16} /> Catat Kasus</Button>} /> :
          <><MobileCaseRows items={filtered} deletingId={deletingId} onDelete={handleDelete} /><div className="hidden overflow-x-auto lg:block"><table className="w-full min-w-[950px] text-sm"><thead><tr className="border-b border-ink-100 bg-cream-100/60 text-left text-ink-500"><th className="px-5 py-3.5 text-[11px] font-bold uppercase tracking-wider">Tanggal</th><th className="px-5 py-3.5 text-[11px] font-bold uppercase tracking-wider">Siswa</th><th className="px-5 py-3.5 text-[11px] font-bold uppercase tracking-wider">Kategori</th><th className="px-5 py-3.5 text-[11px] font-bold uppercase tracking-wider">Poin</th><th className="px-5 py-3.5 text-[11px] font-bold uppercase tracking-wider">Tindak lanjut</th><th className="px-5 py-3.5 text-[11px] font-bold uppercase tracking-wider">Surat pernyataan</th><th className="px-5 py-3.5 text-right text-[11px] font-bold uppercase tracking-wider">Aksi</th></tr></thead><tbody>{filtered.map((item) => <tr key={item.id} className="border-b border-ink-100 last:border-0 hover:bg-amber-50/40"><td className="whitespace-nowrap px-5 py-3 text-ink-500">{formatDate(item.tanggal)}</td><td className="px-5 py-3"><Link to={`/siswa/${item.studentId}`} className="font-semibold text-ink-900 hover:text-navy-700">{item.namaSiswa}</Link><p className="text-xs text-ink-500">{item.kelas} · {item.nisn || "Tanpa NISN"}</p></td><td className="px-5 py-3 text-ink-700">{item.kategori}</td><td className="px-5 py-3"><Badge tone="red">+{item.poin}</Badge></td><td className="max-w-[260px] px-5 py-3 text-ink-600">{item.tindakLanjut || "Belum dicatat"}</td><td className="px-5 py-3">{item.telahMenulisSuratPernyataan ? <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-green-100 px-2.5 py-1 text-xs font-semibold text-green-700"><FileCheck2 size={14} /> Sudah menulis</span> : <span className="text-xs text-ink-400">Belum dicatat</span>}</td><td className="px-5 py-3 text-right"><button type="button" onClick={() => handleDelete(item)} disabled={Boolean(deletingId)} aria-label={`Hapus kasus ${item.namaSiswa}`} className="rounded-lg p-2 text-ink-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-40">{deletingId === item.id ? <Spinner className="h-4 w-4" /> : <Trash2 size={17} />}</button></td></tr>)}</tbody></table></div></>}
      </Card>
    </div>
  );
}

function MobileCaseRows({ items, deletingId, onDelete }) {
  return <div className="divide-y divide-ink-100 lg:hidden">
    {items.map((item) => <article key={item.id} className="px-4 py-3">
      <div className="flex items-start justify-between gap-3">
        <Link to={`/siswa/${item.studentId}`} className="flex min-h-11 min-w-0 flex-1 items-center font-semibold text-ink-900">{item.namaSiswa}</Link>
        <Badge tone="red">+{item.poin} poin</Badge>
      </div>
      <p className="text-xs leading-5 text-ink-500">{formatDate(item.tanggal)} · {item.kelas} · {item.nisn || "Tanpa NISN"}</p>
      <p className="mt-2 text-sm font-medium text-ink-700">{item.kategori}</p>
      <p className="mt-1 text-xs leading-5 text-ink-600">Tindak lanjut: {item.tindakLanjut || "Belum dicatat"}</p>
      <div className="mt-2 flex items-center justify-between gap-3 border-t border-ink-100 pt-1">
        <span className="text-xs text-ink-500">Surat pernyataan: {item.telahMenulisSuratPernyataan ? "Sudah menulis" : "Belum dicatat"}</span>
        <button type="button" onClick={() => onDelete(item)} disabled={Boolean(deletingId)} className="inline-flex min-h-11 shrink-0 items-center gap-1.5 text-sm font-semibold text-red-600 disabled:opacity-40" aria-label={`Hapus kasus ${item.namaSiswa}`}>
          {deletingId === item.id ? <Spinner className="h-4 w-4" /> : <Trash2 size={16} />} Hapus
        </button>
      </div>
    </article>)}
  </div>;
}
