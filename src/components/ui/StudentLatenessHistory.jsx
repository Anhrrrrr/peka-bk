import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { Clock3, FileText, Trash2 } from "lucide-react";
import { db } from "../../lib/firebase";
import { deleteLatenessRecord } from "../../lib/lateness";
import { Badge, Button, Card, EmptyState, Spinner } from "./ui";

export function StudentLatenessHistory({ student, isGuruBK }) {
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [deletingId, setDeletingId] = useState("");

  async function handleDelete(item) {
    if (!window.confirm(`Hapus catatan keterlambatan tanggal ${item.tanggal}?`)) return;
    setDeletingId(item.id);
    try {
      await deleteLatenessRecord(item.id);
    } catch (err) {
      console.error("Gagal menghapus catatan keterlambatan:", err);
      alert("Gagal menghapus catatan keterlambatan.");
    } finally {
      setDeletingId("");
    }
  }

  useEffect(() => {
    const filters = [where("studentId", "==", student.id)];
    // Wali kelas needs an explicit class constraint for Firestore authorization.
    if (!isGuruBK) filters.push(where("kelas", "==", student.kelas));
    return onSnapshot(query(collection(db, "lateness_records"), ...filters), (snapshot) => {
      setRecords(snapshot.docs.map((item) => ({ ...item.data(), id: item.id })).sort((a, b) =>
        `${b.tanggal || ""} ${b.waktu || ""}`.localeCompare(`${a.tanggal || ""} ${a.waktu || ""}`)));
      setError("");
      setLoading(false);
    }, (err) => {
      console.error("Gagal memuat riwayat keterlambatan siswa:", err);
      setError("Riwayat keterlambatan gagal dimuat. Muat ulang halaman untuk mencoba kembali.");
      setLoading(false);
    });
  }, [student.id, student.kelas, isGuruBK]);

  return <Card className="mb-5 overflow-hidden">
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink-100 px-5 py-4">
      <div><h2 className="font-display font-bold text-ink-900">Riwayat Keterlambatan</h2><p className="text-xs text-ink-500">Akumulasi seluruh catatan keterlambatan siswa, terbaru di atas.</p></div>
      {!loading && !error && <Badge tone={records.length >= 3 ? "red" : "neutral"}>{records.length} kali terlambat</Badge>}
    </div>
    {loading ? <div className="flex justify-center p-8"><Spinner /></div> : error ? <p role="alert" className="p-5 text-sm text-red-600">{error}</p> : <>
      {records.length >= 3 && <div className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-200 bg-amber-50 p-5"><p className="text-sm font-semibold text-amber-800">Perlu pemanggilan orang tua: sudah terlambat {records.length} kali.</p>{isGuruBK && <Button as={Link} to={`/surat/baru?student=${student.id}`} size="sm" variant="outline"><FileText size={16} /> Buat surat panggilan</Button>}</div>}
      {records.length === 0 ? <EmptyState icon={Clock3} title="Belum ada catatan keterlambatan" description="Catatan dari menu Catat Keterlambatan akan muncul otomatis di sini." /> : <ul className="max-h-[480px] divide-y divide-ink-100 overflow-y-auto">{records.map((item) => {
        const date = new Date(`${item.tanggal}T00:00:00`);
        const label = Number.isNaN(date.getTime()) ? "Tanggal tidak tersedia" : new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "long", year: "numeric" }).format(date);
        return (
          <li key={item.id} className="flex items-center justify-between px-5 py-4">
            <div>
              <p className="text-sm font-semibold text-ink-900">
                {label}
                {item.waktu ? ` · ${item.waktu} WITA` : ""}
              </p>
              {item.keterangan && (
                <p className="mt-1 whitespace-pre-wrap break-words text-sm text-ink-700">
                  {item.keterangan}
                </p>
              )}
              <p className="mt-1 text-xs text-ink-500">
                {item.kelas}
                {item.namaPencatat ? ` · Dicatat oleh ${item.namaPencatat}` : ""}
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleDelete(item)}
              disabled={Boolean(deletingId)}
              aria-label="Hapus keterlambatan"
              className="rounded-lg p-2 text-ink-400 hover:bg-red-50 hover:text-red-600"
            >
              {deletingId === item.id ? <Spinner className="h-4 w-4" /> : <Trash2 size={16} />}
            </button>
          </li>
        );
      })}</ul>}
    </>}
  </Card>;
}
