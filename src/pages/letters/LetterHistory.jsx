import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { FileText, Plus } from "lucide-react";
import { db } from "../../lib/firebase";
import { LETTER_TYPES } from "../../lib/letterTemplates";
import { Button, Card, EmptyState, Input, PageHeader, Spinner } from "../../components/ui/ui";

export function LetterHistory() {
  const [params] = useSearchParams();
  const studentId = params.get("student");
  const [rows, setRows] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  useEffect(() => {
    setLoading(true); setError("");
    const source = collection(db, "student_letters");
    return onSnapshot(studentId ? query(source, where("studentId", "==", studentId)) : source, (snapshot) => {
      setRows(snapshot.docs.map((item) => ({ ...item.data(), id: item.id })).sort((a, b) => (b.dibuatPada?.toMillis?.() || 0) - (a.dibuatPada?.toMillis?.() || 0)));
      setLoading(false);
    }, (loadError) => { console.error("Gagal memuat arsip surat:", loadError); setError("Arsip surat gagal dimuat. Periksa koneksi atau hak akses."); setLoading(false); });
  }, [studentId]);
  const filtered = rows.filter((row) => `${row.namaSiswa} ${row.kelas} ${row.form?.nomorSurat || ""}`.toLowerCase().includes(search.toLowerCase()));
  return <div><PageHeader eyebrow="Administrasi BK" title={studentId ? "Riwayat Surat Siswa" : "Persuratan"} description="Salinan surat tersimpan terhubung ke siswa, tanpa mengubah status atau catatan layanan." actions={<Button as={Link} to={studentId ? `/surat/baru?student=${studentId}` : "/siswa"} variant="accent"><Plus size={16} /> {studentId ? "Buat surat" : "Pilih siswa untuk buat surat"}</Button>} />
    <div className="mb-4"><Input aria-label="Cari arsip surat" placeholder="Cari nama, kelas, atau nomor surat..." value={search} onChange={(e) => setSearch(e.target.value)} /></div>
    <Card className="overflow-hidden">{loading ? <div className="flex justify-center p-16"><Spinner /></div> : error ? <p role="alert" className="p-6 text-red-700">{error}</p> : filtered.length === 0 ? <EmptyState icon={FileText} title="Belum ada arsip surat" description="Pilih Buat Surat pada data siswa, lalu simpan salinannya." /> : <div className="divide-y divide-ink-100">{filtered.map((row) => <div key={row.id} className="flex flex-wrap items-center justify-between gap-3 p-5"><div><p className="font-semibold">{LETTER_TYPES.find((item) => item.id === row.type)?.label || "Surat siswa"}</p><Link className="text-sm text-navy-700" to={`/siswa/${row.studentId}`}>{row.namaSiswa} · {row.kelas}</Link><p className="mt-1 text-xs text-ink-500">{row.form?.nomorSurat || "Tanpa nomor"} · {row.form?.tanggalSurat || "—"}</p></div><Button as={Link} to={`/surat/${row.id}`} variant="outline" size="sm">Buka / cetak</Button></div>)}</div>}</Card>
  </div>;
}
