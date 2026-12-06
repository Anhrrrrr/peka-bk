import { useEffect, useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { doc, getDoc } from "firebase/firestore";
import { ArrowLeft, FileText, Printer, Save } from "lucide-react";
import { db } from "../../lib/firebase";
import { useAuth } from "../../contexts/auth-context";
import { LETTER_TYPES, buildLetterHtml, initialLetterForm, validateLetter } from "../../lib/letterTemplates";
import { saveLetterCopy } from "../../lib/letters";
import { Badge, Button, Card, EmptyState, Input, PageHeader, Select, Spinner } from "../../components/ui/ui";

export function LetterCreate() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const studentId = params.get("student");
  const { profile } = useAuth();
  const [student, setStudent] = useState(null);
  const [type, setType] = useState("panggilan");
  const [form, setForm] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [savedId, setSavedId] = useState("");
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true); setLoadError(""); setSavedId(""); setChecked(false);
    async function load() {
      try {
        if (id) {
          const snapshot = await getDoc(doc(db, "student_letters", id));
          if (!snapshot.exists()) throw new Error("Arsip surat tidak ditemukan.");
          const letter = snapshot.data();
          if (letter.templateVersion !== 1 || !LETTER_TYPES.some((item) => item.id === letter.type)) throw new Error("Versi template surat tidak didukung.");
          if (cancelled) return;
          setStudent({ id: letter.studentId }); setForm(letter.form); setType(letter.type); setSavedId(id);
        } else {
          if (!studentId) throw new Error("Pilih siswa melalui menu Data Siswa → Buat Surat.");
          const snapshot = await getDoc(doc(db, "students", studentId));
          if (!snapshot.exists()) throw new Error("Data siswa tidak ditemukan.");
          if (cancelled) return;
          const data = { ...snapshot.data(), id: snapshot.id };
          setStudent(data); setType("panggilan"); setForm(initialLetterForm(data, profile));
        }
      } catch (err) { if (!cancelled) setLoadError(err.message || "Data surat gagal dimuat."); }
      finally { if (!cancelled) setLoading(false); }
    }
    load();
    return () => { cancelled = true; };
  }, [id, studentId, profile]);

  const readOnly = Boolean(savedId);
  const html = useMemo(() => form ? buildLetterHtml(type, form, !readOnly) : "", [type, form, readOnly]);
  const update = (key) => (event) => { setForm((current) => ({ ...current, [key]: event.target.value })); setChecked(false); setError(""); };
  const input = (key, label, options = {}) => <Input key={key} label={label} value={form[key] || ""} onChange={update(key)} maxLength={150} disabled={readOnly} {...options} />;
  const textArea = (key, label, hint) => <label className="block"><span className="mb-1.5 block text-sm font-medium text-ink-700">{label}</span><textarea value={form[key] || ""} onChange={update(key)} disabled={readOnly} rows={4} maxLength={1500} className="w-full rounded-xl border border-ink-200 bg-white p-3 text-sm disabled:bg-ink-100" />{hint && <span className="mt-1 block text-xs text-ink-500">{hint}</span>}</label>;

  async function save() {
    const errors = validateLetter(type, form);
    if (errors.length) { setError(errors.join(" ")); return; }
    if (!checked) { setError("Periksa pratinjau dan centang konfirmasi terlebih dahulu."); return; }
    setSaving(true); setError("");
    try {
      const copyId = await saveLetterCopy({ studentId: student.id, type, form });
      setSavedId(copyId);
    } catch (err) { console.error("Gagal menyimpan surat:", err); setError("Arsip surat belum tersimpan. Periksa koneksi dan hak akses, kemudian coba lagi."); }
    finally { setSaving(false); }
  }

  function printLetter() {
    if (!savedId) return;
    const popup = window.open("", "_blank");
    if (!popup) { setError("Izinkan pop-up untuk mencetak atau menyimpan PDF."); return; }
    popup.opener = null;
    popup.document.open();
    popup.document.write(buildLetterHtml(type, form, false));
    popup.document.close();
    const ready = [...popup.document.images].map((img) => img.complete ? Promise.resolve() : new Promise((resolve) => { img.onload = resolve; img.onerror = resolve; }));
    Promise.all(ready).then(() => popup.document.fonts.ready).then(() => { if (!popup.closed) { popup.focus(); popup.print(); } }).catch(() => setError("Jendela cetak gagal dibuka. Coba kembali."));
  }

  if (loading) return <div className="flex justify-center py-20"><Spinner /></div>;
  if (loadError || !form) return <Card><EmptyState icon={FileText} title="Surat belum dapat dibuat" description={loadError} action={<Button as={Link} to="/siswa">Kembali ke siswa</Button>} /></Card>;

  return <div>
    <PageHeader eyebrow="Persuratan" title={readOnly ? "Salinan Surat Tersimpan" : "Buat Surat Siswa"} description={`${form.namaSiswa} · ${form.kelas} · ${form.nisn || "NIS/NISN belum diisi"}`} actions={<Button as={Link} to={id ? "/surat" : `/siswa/${student.id}`} variant="outline"><ArrowLeft size={16} /> Kembali</Button>} />
    <div className="mb-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">Surat menggunakan format dari dokumen sekolah. Penandatangan, NIP, nomor, dan keputusan harus diverifikasi. Surat ini tidak mengubah status siswa dan tidak memuat tanda tangan digital.</div>
    <div className="grid gap-5 xl:grid-cols-[minmax(320px,0.8fr)_minmax(0,1.2fr)]">
      <Card id="form-surat" className="p-5">
        <div className="space-y-4">
          <Select label="Jenis surat" value={type} disabled={readOnly} onChange={(e) => { setType(e.target.value); setChecked(false); setError(""); }}>{LETTER_TYPES.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</Select>
          <p className="text-xs text-ink-500">{LETTER_TYPES.find((item) => item.id === type)?.description}</p>
          <div className="rounded-xl bg-navy-50 p-3"><p className="text-xs font-semibold text-navy-800">Identitas otomatis dari data siswa</p><p className="mt-1 text-xs text-ink-500">Perubahan di formulir hanya berlaku pada salinan surat ini, bukan data induk.</p></div>
          {input("namaSiswa", "Nama siswa")}
          <div className="grid gap-3 sm:grid-cols-2">{input("nisn", "NIS / NISN")}{input("kelas", "Kelas / jurusan")}</div>
          {input("tanggalSurat", "Tanggal surat", { type: "date" })}
          {["panggilan", "pengembalian"].includes(type) && input("nomorSurat", "Nomor surat", { hint: "Isi nomor resmi dari administrasi sekolah; tidak dinomori otomatis." })}
          {["panggilan", "pengunduran"].includes(type) && input("namaOrangTua", "Nama orang tua / wali", { hint: "Terisi dari profil jika tersedia. Jika belum ada, lengkapi di sini." })}
          {type === "panggilan" && <>
            <Select label="Panggilan ke" value={form.tahap} disabled={readOnly} onChange={update("tahap")}><option>I</option><option>II</option><option>III</option></Select>
            <div className="grid gap-3 sm:grid-cols-2">{input("tanggalPertemuan", "Tanggal pertemuan", { type: "date" })}{input("waktu", "Waktu (WITA)", { type: "time" })}</div>
            {input("tempat", "Tempat")}{input("namaGuru", "Guru BK / guru konsultasi")}{input("nipGuru", "NIP Guru BK (jika ada)")}{input("namaKepala", "Nama kepala sekolah")}{input("nipKepala", "NIP kepala sekolah (jika ada)")}
          </>}
          {type === "wajib_lapor" && input("jumlahBaris", "Jumlah baris pemantauan", { type: "number", min: 1, max: 20, hint: "Maksimal 20 baris per lembar. Tanggal, jam, paraf, dan keterangan diisi saat pemantauan." })}
          {type === "pengunduran" && <>{input("pekerjaanOrangTua", "Pekerjaan orang tua / wali")}{input("alamatOrangTua", "Alamat orang tua / wali", { maxLength: 300 })}{textArea("alasan", "Alasan permohonan pengunduran diri", "Isi berdasarkan permohonan orang tua, bukan asumsi sistem.")}</>}
          {type === "pengembalian" && <>{input("tanggalRapat", "Tanggal rapat dewan guru", { type: "date" })}{textArea("pelanggaran", "Fakta pelanggaran yang telah diverifikasi", "Tidak disalin otomatis dari poin siswa.")}{textArea("keputusan", "Keputusan resmi sekolah", "Tuliskan keputusan yang telah disahkan pihak berwenang, termasuk tanggal berlakunya.")}{input("namaWakasek", "Nama Wakasek Kesiswaan")}{input("nipWakasek", "NIP Wakasek (jika ada)")}</>}
          <a href="#pratinjau-surat" className="inline-flex min-h-11 items-center text-sm font-semibold text-navy-700 underline underline-offset-2 xl:hidden">Lihat pratinjau surat</a>
          {!readOnly && <label className="flex items-start gap-3 rounded-xl bg-cream-100 p-3 text-sm"><input className="mt-1" type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} /><span>Saya telah memeriksa identitas, isi, tanggal, dan penandatangan. Untuk surat pengunduran/pengembalian, dokumen ini berdasarkan permohonan atau keputusan yang sah.</span></label>}
          {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
          {readOnly ? <><div role="status"><Badge tone="green">Salinan telah diarsipkan</Badge></div><Button onClick={printLetter} className="w-full" variant="accent"><Printer size={16} /> Cetak / Simpan PDF</Button><Button as={Link} to={`/surat/${savedId}`} variant="outline" className="w-full">Tautan arsip surat</Button></> : <Button onClick={save} disabled={saving || !checked} className="w-full" variant="accent">{saving ? <Spinner /> : <Save size={16} />} Simpan salinan surat</Button>}
          <p className="text-xs leading-relaxed text-ink-500">Cetak melalui dialog browser, pilih printer atau “Save as PDF”. Gunakan kertas {type === "panggilan" ? "Legal (sesuai contoh)" : "A4"}, skala 100%, dan matikan header/footer browser. Dokumen Word asli tidak diubah.</p>
        </div>
      </Card>
      <Card id="pratinjau-surat" className="min-w-0 overflow-hidden self-start xl:sticky xl:top-5"><div className="border-b border-ink-100 p-4"><h2 className="font-display font-semibold">Pratinjau surat</h2><p className="text-xs text-ink-500">{readOnly ? "Salinan data saat surat dibuat." : "Pratinjau berubah saat formulir dilengkapi. Geser untuk melihat seluruh halaman."}</p><a href="#form-surat" className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold text-navy-700 underline underline-offset-2 xl:hidden">Kembali ke formulir</a></div><iframe title="Pratinjau surat siswa" sandbox="" srcDoc={html} className="h-[65vh] min-h-[420px] w-full border-0 xl:h-[850px]" /></Card>
    </div>

  </div>;
}
