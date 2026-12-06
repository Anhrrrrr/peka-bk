import { isActiveStudent } from "../../lib/studentStatus";
import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { collection, doc, getDoc, onSnapshot, orderBy, query } from "firebase/firestore";
import { ArrowLeft, Check, Search, ShieldAlert } from "lucide-react";
import { db } from "../../lib/firebase";
import { createCase } from "../../lib/cases";
import { localDate } from "../../lib/dates";
import { Button, Card, Input, PageHeader, Select, Spinner } from "../../components/ui/ui";

const categories = ["Kehadiran", "Kedisiplinan", "Seragam dan kerapian", "Sikap dan perilaku", "Akademik", "Perundungan", "Pelanggaran tata tertib", "Lainnya"];

export function CaseCreate() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [students, setStudents] = useState([]);
  const [studentQuery, setStudentQuery] = useState("");
  const [student, setStudent] = useState(null);
  const [form, setForm] = useState({ kategori: categories[0], poin: "5", tanggal: localDate(), lokasi: "", kronologi: "", tindakLanjut: "", telahMenulisSuratPernyataan: false });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [sourceReport, setSourceReport] = useState(null);

  useEffect(() => {
    const unsubscribe = onSnapshot(
      query(collection(db, "students"), orderBy("nama", "asc")),
      (snapshot) => {
        const rows = snapshot.docs.map((item) => ({ id: item.id, ...item.data() })).filter(isActiveStudent);
        setStudents(rows);
        const requestedStudent = searchParams.get("student");
        if (requestedStudent) {
          const selected = rows.find((item) => item.id === requestedStudent);
          if (selected) { setStudent(selected); setStudentQuery(selected.nama); }
        }
        const reportId = searchParams.get("report");
        if (reportId) {
          getDoc(doc(db, "violation_reports", reportId)).then((reportSnapshot) => {
            if (!reportSnapshot.exists()) return;
            const report = { id: reportSnapshot.id, ...reportSnapshot.data() };
            const selected = rows.find((item) => item.id === report.studentId);
            if (selected) { setStudent(selected); setStudentQuery(selected.nama); }
            setSourceReport(report);
            setForm((current) => ({ ...current, kategori: report.kategori || current.kategori, tanggal: report.tanggal || current.tanggal, lokasi: report.lokasi || "", kronologi: report.kronologi || "", tindakLanjut: report.tindakanAwal || "" }));
          }).catch((reportError) => { console.error("Gagal memuat laporan:", reportError); setError("Laporan wali kelas gagal dimuat."); });
        }
      },
      (studentError) => {
        console.error("Gagal memuat daftar siswa:", studentError);
        setError("Daftar siswa gagal dimuat. Periksa koneksi atau hak akses akun.");
      }
    );
    return unsubscribe;
  }, [searchParams]);
  const matches = useMemo(() => {
    const keyword = studentQuery.trim().toLowerCase();
    if (!keyword || student) return [];
    return students.filter((item) => item.nama?.toLowerCase().includes(keyword) || item.nisn?.includes(keyword) || item.kelas?.toLowerCase().includes(keyword)).slice(0, 8);
  }, [studentQuery, student, students]);
  const update = (key) => (event) => setForm((current) => ({ ...current, [key]: event.target.value }));

  async function handleSubmit(event) {
    event.preventDefault();
    if (!student) return setError("Pilih siswa yang terkait dengan kasus.");
    if (!form.kategori.trim() || !form.tanggal || Number(form.poin) < 0) return setError("Kategori, tanggal, dan poin harus diisi dengan benar.");
    setSaving(true); setError("");
    try {
      await createCase({ student, ...form, reportId: sourceReport?.id });
      navigate("/kasus");
    } catch (saveError) {
      console.error("Gagal menyimpan kasus:", saveError);
      setError(/^(Laporan wali kelas|Siswa pada laporan)/.test(saveError?.message || "")
        ? saveError.message
        : "Kasus gagal disimpan. Periksa koneksi atau hak akses akun.");
    } finally { setSaving(false); }
  }

  return <div><PageHeader eyebrow="Kasus & Pelanggaran" title={sourceReport ? "Verifikasi Laporan Wali Kelas" : "Catat Kasus Baru"} description={sourceReport ? `Tinjau laporan dari ${sourceReport.namaPelapor || "wali kelas"}, tentukan poin, lalu simpan sebagai kasus.` : "Dokumentasikan kejadian secara objektif dan tentukan tindak lanjut yang diperlukan."} actions={<Button variant="ghost" onClick={() => navigate(sourceReport ? "/laporan-pelanggaran" : "/kasus")}><ArrowLeft size={16} /> Kembali</Button>} />
    <form onSubmit={handleSubmit} className="grid gap-5 lg:grid-cols-[1.25fr_0.75fr]">
      <Card className="p-5 sm:p-6"><div className="mb-5 flex items-center gap-3"><div className="flex h-10 w-10 items-center justify-center rounded-xl bg-navy-950 text-cream-100"><ShieldAlert size={18} /></div><div><h2 className="font-display font-bold text-ink-900">Informasi kejadian</h2><p className="text-xs text-ink-500">Gunakan fakta yang dapat diverifikasi.</p></div></div>
        <div className="space-y-4">{sourceReport && <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800"><b>Laporan awal:</b> data di bawah telah diisi dari laporan wali kelas. Periksa kembali sebelum menyimpan; poin belum pernah ditambahkan.</div>}<div className="relative"><label className="mb-1.5 block text-sm font-medium text-ink-700">Siswa</label>{student ? <div className="flex items-center justify-between rounded-xl border border-green-200 bg-green-50 px-4 py-3"><div><p className="font-semibold text-ink-900">{student.nama}</p><p className="text-xs text-ink-500">{student.kelas} · {student.nisn || "Tanpa NISN"}</p></div>{!sourceReport && <button type="button" className="min-h-11 px-2 text-sm font-semibold text-navy-700" onClick={() => { setStudent(null); setStudentQuery(""); }}>Ganti</button>}</div> : <><div className="relative"><Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-300" /><input aria-label="Cari siswa berdasarkan nama, NISN, atau kelas" value={studentQuery} onChange={(event) => setStudentQuery(event.target.value)} placeholder="Ketik nama, NISN, atau kelas..." className="min-h-11 w-full rounded-xl border border-ink-200 py-2.5 pl-10 pr-3.5 text-sm outline-none focus:border-navy-600 focus:ring-2 focus:ring-navy-100" /></div>{matches.length > 0 && <div className="absolute z-10 mt-1 max-h-72 w-full overflow-auto rounded-xl border border-ink-100 bg-white p-1.5 shadow-xl">{matches.map((item) => <button key={item.id} type="button" onClick={() => { setStudent(item); setStudentQuery(item.nama); }} className="flex min-h-11 w-full items-center justify-between rounded-lg px-3 py-2.5 text-left hover:bg-navy-50"><span className="font-medium text-ink-900">{item.nama}</span><span className="text-xs text-ink-500">{item.kelas}</span></button>)}</div>}</>}</div>
          <div className="grid gap-4 sm:grid-cols-2"><Select label="Kategori" value={form.kategori} onChange={update("kategori")}>{categories.map((item) => <option key={item}>{item}</option>)}</Select><Input label="Tanggal kejadian" type="date" value={form.tanggal} onChange={update("tanggal")} required /></div>
          <div className="grid gap-4 sm:grid-cols-2"><Input label="Poin pelanggaran" type="number" min="0" max="1000" value={form.poin} onChange={update("poin")} required /><Input label="Lokasi" placeholder="Contoh: Ruang kelas" value={form.lokasi} onChange={update("lokasi")} /></div>
          <label className="block"><span className="mb-1.5 block text-sm font-medium text-ink-700">Kronologi</span><textarea value={form.kronologi} onChange={update("kronologi")} rows="5" placeholder="Tuliskan kejadian secara singkat dan objektif..." className="w-full rounded-xl border border-ink-200 px-3.5 py-2.5 text-sm outline-none focus:border-navy-600 focus:ring-2 focus:ring-navy-100" /></label>
          <label className="block"><span className="mb-1.5 block text-sm font-medium text-ink-700">Tindak lanjut awal</span><textarea value={form.tindakLanjut} onChange={update("tindakLanjut")} rows="3" placeholder="Contoh: Pemanggilan siswa dan komunikasi dengan wali kelas..." className="w-full rounded-xl border border-ink-200 px-3.5 py-2.5 text-sm outline-none focus:border-navy-600 focus:ring-2 focus:ring-navy-100" /></label>
          <label className="flex items-start gap-3 rounded-xl border border-ink-100 bg-cream-100/70 p-4 text-sm text-ink-700"><input type="checkbox" checked={form.telahMenulisSuratPernyataan} onChange={(event) => setForm((current) => ({ ...current, telahMenulisSuratPernyataan: event.target.checked }))} className="mt-0.5 h-4 w-4 accent-navy-900" /><span><strong className="block text-ink-900">Telah menulis surat pernyataan</strong><span className="mt-0.5 block text-xs leading-relaxed text-ink-500">Opsional. Centang jika surat pernyataan siswa sudah dibuat atau diterima.</span></span></label></div></Card>
      <div><Card className="p-5 lg:sticky lg:top-6"><h2 className="font-display font-bold text-ink-900">Ringkasan</h2><div className="my-4 space-y-3 text-sm"><div className="flex justify-between gap-3"><span className="text-ink-500">Siswa</span><span className="text-right font-medium text-ink-900">{student?.nama || "Belum dipilih"}</span></div><div className="flex justify-between"><span className="text-ink-500">Kategori</span><span className="font-medium text-ink-900">{form.kategori}</span></div><div className="flex justify-between"><span className="text-ink-500">Poin</span><span className="font-bold text-red-600">+{Number(form.poin || 0)}</span></div></div>{error && <p role="alert" className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}<Button type="submit" variant="accent" className="w-full" disabled={saving}>{saving ? <><Spinner className="h-4 w-4" /> Menyimpan...</> : <><Check size={16} /> Simpan Kasus</>}</Button><p className="mt-3 text-xs leading-relaxed text-ink-500">Poin akan langsung ditambahkan ke profil siswa setelah kasus disimpan.</p></Card></div>
    </form></div>;
}
