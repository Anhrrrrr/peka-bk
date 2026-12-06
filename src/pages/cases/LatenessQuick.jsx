import { isActiveStudent } from "../../lib/studentStatus";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { AlertCircle, CheckCircle2, Clock3, Download, FileText, Search, Trash2, UserRoundCheck } from "lucide-react";
import { db } from "../../lib/firebase";
import { createLatenessRecord, deleteLatenessRecord } from "../../lib/lateness";
import { localDate, localTime } from "../../lib/dates";
import { useAuth } from "../../contexts/auth-context";
import { Badge, Button, Card, EmptyState, Input, PageHeader, Spinner } from "../../components/ui/ui";

function formatDate(value) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric" }).format(new Date(`${value}T00:00:00`));
}

function startOfDay(d = new Date()) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

function startOfWeek(d = new Date()) {
  const x = startOfDay(d);
  // Senin sebagai awal minggu (getDay: 0=Min, 1=Sen)
  const diff = (x.getDay() + 6) % 7;
  x.setDate(x.getDate() - diff);
  return x;
}

function startOfMonth(d = new Date()) {
  const x = startOfDay(d);
  x.setDate(1);
  return x;
}

/** Kembalikan YYYY-MM-DD untuk tanggal lokal. */
function ymd(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

const TIME_FILTERS = [
  { id: "all", label: "Semua" },
  { id: "today", label: "Hari ini" },
  { id: "week", label: "Minggu ini" },
  { id: "month", label: "Bulan ini" },
];

function withinTimeFilter(tanggal, filterId) {
  if (!tanggal) return false;
  const d = new Date(`${tanggal}T00:00:00`);
  switch (filterId) {
    case "today": return ymd(d) === ymd(new Date());
    case "week": return d >= startOfWeek();
    case "month": return d >= startOfMonth();
    default: return true;
  }
}

function objectsToSheetData(rows) {
  if (!rows.length) return [["Belum ada data"]];
  const headers = [...new Set(rows.flatMap((row) => Object.keys(row)))];
  return [
    headers.map((value) => ({ value, fontWeight: "bold", backgroundColor: "#E8EDF5" })),
    ...rows.map((row) => headers.map((header) => row[header] ?? "")),
  ];
}

export function LatenessQuick() {
  const { profile, isGuruBK } = useAuth();
  const [students, setStudents] = useState([]);
  const [records, setRecords] = useState([]);
  const [selectedId, setSelectedId] = useState("");
  const [search, setSearch] = useState("");
  const [tanggal, setTanggal] = useState(() => localDate());
  const [waktu, setWaktu] = useState(() => localTime());
  const [keterangan, setKeterangan] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState("");
  const [notice, setNotice] = useState(null);
  // Filter riwayat: periode waktu dan kelas
  const [timeFilter, setTimeFilter] = useState("all");
  const [kelasFilter, setKelasFilter] = useState("all");

  useEffect(() => {
    const studentsQuery = isGuruBK
      ? query(collection(db, "students"))
      : query(collection(db, "students"), where("kelas", "==", profile?.kelasAmpu || "__tanpa_kelas__"));
    const recordsQuery = isGuruBK
      ? query(collection(db, "lateness_records"))
      : query(collection(db, "lateness_records"), where("kelas", "==", profile?.kelasAmpu || "__tanpa_kelas__"));

    const unsubscribeStudents = onSnapshot(studentsQuery, (snapshot) => {
      setStudents(snapshot.docs.map((item) => ({ id: item.id, ...item.data() })).filter(isActiveStudent).sort((a, b) => (a.nama || "").localeCompare(b.nama || "", "id")));
    }, (error) => {
      console.error("Gagal memuat siswa untuk keterlambatan:", error);
      setNotice({ type: "error", text: "Data siswa gagal dimuat." });
    });
    const unsubscribeRecords = onSnapshot(recordsQuery, (snapshot) => {
      const rows = snapshot.docs.map((item) => ({ id: item.id, ...item.data() }));
      rows.sort((a, b) => `${b.tanggal || ""} ${b.waktu || ""}`.localeCompare(`${a.tanggal || ""} ${a.waktu || ""}`));
      setRecords(rows);
      setLoading(false);
    }, (error) => {
      console.error("Gagal memuat keterlambatan:", error);
      setNotice({ type: "error", text: "Riwayat keterlambatan gagal dimuat." });
      setLoading(false);
    });
    return () => { unsubscribeStudents(); unsubscribeRecords(); };
  }, [isGuruBK, profile?.kelasAmpu]);

  const counts = useMemo(() => records.reduce((result, item) => {
    result[item.studentId] = (result[item.studentId] || 0) + 1;
    return result;
  }, {}), [records]);
  const selected = students.find((item) => item.id === selectedId);
  const matches = useMemo(() => {
    const keyword = search.trim().toLowerCase();
    if (!keyword || selectedId) return [];
    return students.filter((item) => `${item.nama || ""} ${item.nisn || ""} ${item.kelas || ""}`.toLowerCase().includes(keyword)).slice(0, 8);
  }, [students, search, selectedId]);
  const needsCalling = useMemo(() => students
    .filter((item) => (counts[item.id] || 0) >= 3)
    .sort((a, b) => (counts[b.id] || 0) - (counts[a.id] || 0)), [students, counts]);

  // Daftar kelas unik (hanya relevan untuk Guru BK yang melihat semua kelas)
  const kelasOptions = useMemo(() => {
    const set = new Set(students.map((s) => s.kelas).filter(Boolean));
    return Array.from(set).sort((a, b) => a.localeCompare(b, "id"));
  }, [students]);

  // Riwayat terfilter berdasarkan waktu dan kelas
  const filteredRecords = useMemo(() => {
    return records.filter((r) => {
      if (timeFilter !== "all" && !withinTimeFilter(r.tanggal, timeFilter)) return false;
      if (kelasFilter !== "all" && r.kelas !== kelasFilter) return false;
      return true;
    });
  }, [records, timeFilter, kelasFilter]);

  async function exportLatenessExcel() {
    if (filteredRecords.length === 0) return;
    const { default: writeExcelFile } = await import("write-excel-file/browser");
    const rows = filteredRecords.map((item) => ({
      "Nama": item.namaSiswa || "",
      "NIS/NISN": item.nisn || "",
      "Kelas": item.kelas || "",
      "Tanggal": item.tanggal || "",
      "Waktu": item.waktu || "",
      "Keterangan": item.keterangan || "",
      "Dicatat oleh": item.namaPencatat || "",
    }));
    const sheets = [{ data: objectsToSheetData(rows), sheet: "Riwayat Keterlambatan", stickyRowsCount: 1 }];
    const timeLabel = TIME_FILTERS.find((t) => t.id === timeFilter)?.label || "Semua";
    const kelasLabel = kelasFilter === "all" ? "Semua Kelas" : kelasFilter;
    const fileLabel = `Keterlambatan_${timeLabel}_${kelasLabel}`.replace(/[^a-z0-9]+/gi, "_");
    await writeExcelFile(sheets).toFile(`${fileLabel}.xlsx`);
  }

  async function exportLatenessSummaryExcel() {
    if (filteredRecords.length === 0) return;
    const { default: writeExcelFile } = await import("write-excel-file/browser");
    const grouped = new Map();
    filteredRecords.forEach((item) => {
      const key = item.studentId || `${item.namaSiswa || ""}|${item.nisn || ""}|${item.kelas || ""}`;
      const current = grouped.get(key) || {
        nama: item.namaSiswa || "",
        nisn: item.nisn || "",
        kelas: item.kelas || "",
        kejadian: [],
      };
      current.kejadian.push(`${formatDate(item.tanggal)}${item.waktu ? ` (${item.waktu})` : ""}`);
      grouped.set(key, current);
    });
    const rows = Array.from(grouped.values())
      .sort((a, b) => a.nama.localeCompare(b.nama, "id"))
      .map((item) => ({
        "Nama": item.nama,
        "NIS/NISN": item.nisn,
        "Kelas": item.kelas,
        "Jumlah Keterlambatan": item.kejadian.length,
        "Tanggal & Waktu Keterlambatan": item.kejadian.join("\n"),
      }));
    const sheets = [{ data: objectsToSheetData(rows), sheet: "Rekap Keterlambatan", stickyRowsCount: 1 }];
    const timeLabel = TIME_FILTERS.find((t) => t.id === timeFilter)?.label || "Semua";
    const kelasLabel = kelasFilter === "all" ? "Semua Kelas" : kelasFilter;
    const fileLabel = `Rekap_Keterlambatan_${timeLabel}_${kelasLabel}`.replace(/[^a-z0-9]+/gi, "_");
    await writeExcelFile(sheets).toFile(`${fileLabel}.xlsx`);
  }

  async function submit(event) {
    event.preventDefault();
    setNotice(null);
    if (!selected) return setNotice({ type: "error", text: "Pilih siswa yang terlambat." });
    if (!tanggal || !waktu) return setNotice({ type: "error", text: "Tanggal dan waktu wajib diisi." });
    setSaving(true);
    try {
      await createLatenessRecord({ student: selected, tanggal, waktu, keterangan, recorder: profile });
      const nextCount = (counts[selected.id] || 0) + 1;
      setNotice({
        type: "success",
        text: nextCount >= 3
          ? `${selected.nama} telah tercatat terlambat ${nextCount} kali dan perlu pemanggilan orang tua.`
          : `${selected.nama} berhasil dicatat terlambat (${nextCount} dari 3 kali).`,
      });
      setSelectedId(""); setSearch(""); setKeterangan(""); setWaktu(localTime());
    } catch (error) {
      console.error("Gagal mencatat keterlambatan:", error);
      setNotice({ type: "error", text: error.message === "Siswa sudah tercatat terlambat pada tanggal ini." ? error.message : "Keterlambatan gagal disimpan. Periksa koneksi dan hak akses akun." });
    } finally { setSaving(false); }
  }

  async function removeRecord(item) {
    if (!window.confirm(`Hapus catatan keterlambatan ${item.namaSiswa} pada ${formatDate(item.tanggal)}?`)) return;
    setDeletingId(item.id);
    try { await deleteLatenessRecord(item.id); }
    catch (error) { console.error("Gagal menghapus keterlambatan:", error); setNotice({ type: "error", text: "Catatan gagal dihapus." }); }
    finally { setDeletingId(""); }
  }

  return <div>
    <PageHeader eyebrow="Akses Cepat" title="Catat Keterlambatan" description="Pilih siswa, catat waktu kedatangan, dan sistem akan menandai siswa yang telah terlambat 3 kali." actions={<Button as={Link} to="/kasus" variant="outline">Kasus & pelanggaran</Button>} />
    {notice && <div role="alert" className={`mb-5 flex gap-2.5 rounded-xl border px-4 py-3 text-sm ${notice.type === "success" ? "border-green-200 bg-green-50 text-green-700" : "border-red-200 bg-red-50 text-red-700"}`}>{notice.type === "success" ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}<span>{notice.text}</span></div>}
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
      <div className="space-y-5">
        <Card className="p-5 sm:p-6">
          <form onSubmit={submit} className="space-y-4">
            <div className="relative">
              <label className="mb-1.5 block text-sm font-medium text-ink-700">Siswa yang terlambat</label>
              {selected ? <div className="flex items-center justify-between rounded-xl border border-navy-200 bg-navy-50 px-4 py-3"><div><p className="font-semibold text-ink-900">{selected.nama}</p><p className="text-xs text-ink-500">{selected.kelas} · {selected.nisn || "Tanpa NISN"} · {counts[selected.id] || 0} kali terlambat</p></div><button type="button" onClick={() => { setSelectedId(""); setSearch(""); }} className="min-h-11 px-2 text-sm font-bold text-navy-700">Ganti</button></div> : <><Search size={17} className="absolute bottom-3 left-3.5 text-ink-300" /><input aria-label="Cari siswa berdasarkan nama atau NISN" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Ketik nama atau NISN..." className="min-h-11 w-full rounded-xl border border-ink-200 py-2.5 pl-10 pr-3.5 text-sm outline-none focus:border-navy-600 focus:ring-2 focus:ring-navy-100" />{matches.length > 0 && <div className="absolute z-20 mt-1 w-full overflow-hidden rounded-xl border border-ink-100 bg-white p-1 shadow-xl">{matches.map((item) => <button type="button" key={item.id} onClick={() => { setSelectedId(item.id); setSearch(item.nama); }} className="flex min-h-11 w-full items-center justify-between rounded-lg px-3 py-2.5 text-left hover:bg-navy-50"><span><b className="text-sm text-ink-900">{item.nama}</b><small className="ml-2 text-ink-500">{item.kelas}</small></span><Badge tone={(counts[item.id] || 0) >= 3 ? "red" : "neutral"}>{counts[item.id] || 0} kali</Badge></button>)}</div>}</>}
            </div>
            <div className="grid gap-4 sm:grid-cols-2"><Input label="Tanggal" type="date" value={tanggal} onChange={(event) => setTanggal(event.target.value)} required /><Input label="Waktu tiba" type="time" value={waktu} onChange={(event) => setWaktu(event.target.value)} required /></div>
            <Input label="Keterangan (opsional)" value={keterangan} onChange={(event) => setKeterangan(event.target.value)} maxLength="500" placeholder="Contoh: Kendala kendaraan" />
            <Button type="submit" variant="accent" className="w-full sm:w-auto" disabled={saving}>{saving ? <Spinner className="h-4 w-4" /> : <Clock3 size={17} />} Simpan keterlambatan</Button>
          </form>
        </Card>
        <Card className="overflow-hidden"><div className="border-b border-ink-100 px-5 py-4"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-display font-bold text-ink-900">Riwayat keterlambatan</h2><p className="text-xs text-ink-500">{filteredRecords.length} catatan{filteredRecords.length !== records.length ? ` dari total ${records.length}` : ""}</p></div></div><div className="flex flex-wrap items-center gap-2"><div className="flex max-w-full overflow-x-auto rounded-xl border border-ink-200 bg-white p-0.5">{TIME_FILTERS.map((f) => <button key={f.id} type="button" onClick={() => setTimeFilter(f.id)} className={`min-h-11 shrink-0 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors ${timeFilter === f.id ? "bg-navy-900 text-cream-100" : "text-ink-600 hover:bg-navy-50"}`}>{f.label}</button>)}</div>{isGuruBK && kelasOptions.length > 0 && <select aria-label="Filter kelas riwayat keterlambatan" value={kelasFilter} onChange={(e) => setKelasFilter(e.target.value)} className="min-h-11 rounded-xl border border-ink-200 bg-white px-3 py-1.5 text-xs font-semibold text-ink-700 outline-none focus:border-navy-600 focus:ring-2 focus:ring-navy-100"><option value="all">Semua Kelas</option>{kelasOptions.map((k) => <option key={k} value={k}>{k}</option>)}</select>}{filteredRecords.length > 0 && <><Button onClick={exportLatenessExcel} variant="outline" size="sm" className="min-h-11"><Download size={14} /> Excel</Button><Button onClick={exportLatenessSummaryExcel} variant="accent" size="sm" className="min-h-11"><FileText size={14} /> Rekap Excel</Button></>}</div></div>{loading ? <div className="flex justify-center py-14"><Spinner /></div> : filteredRecords.length === 0 ? <EmptyState icon={Clock3} title="Tidak ada catatan" description={records.length === 0 ? "Catatan baru akan muncul di sini." : "Tidak ada catatan untuk filter ini."} /> : <><MobileLatenessRows records={filteredRecords} isGuruBK={isGuruBK} deletingId={deletingId} onDelete={removeRecord} /><div className="hidden max-h-[600px] overflow-auto lg:block"><table className="w-full text-sm"><thead className="sticky top-0 z-10 bg-ink-50/95 backdrop-blur"><tr className="text-left text-xs font-semibold uppercase tracking-wide text-ink-500">{["No", "Nama", "Kelas", "Tanggal", "Waktu", "Keterangan", "Dicatat oleh", ""].map((h, i) => <th key={i} className="px-4 py-3">{h}</th>)}</tr></thead><tbody className="divide-y divide-ink-100">{filteredRecords.map((item, index) => <tr key={item.id} className="hover:bg-navy-50/40"><td className="px-4 py-3 text-ink-400">{index + 1}</td><td className="px-4 py-3"><Link to={`/siswa/${item.studentId}`} className="font-semibold text-ink-900 hover:text-navy-700">{item.namaSiswa}</Link></td><td className="px-4 py-3 text-ink-600">{item.kelas}</td><td className="px-4 py-3 text-ink-600">{formatDate(item.tanggal)}</td><td className="px-4 py-3 text-ink-600">{item.waktu}</td><td className="px-4 py-3 text-ink-600">{item.keterangan || "—"}</td><td className="px-4 py-3 text-xs text-ink-500">{item.namaPencatat || "—"}</td><td className="px-4 py-3 text-right">{isGuruBK && <button type="button" onClick={() => removeRecord(item)} disabled={Boolean(deletingId)} aria-label={`Hapus keterlambatan ${item.namaSiswa}`} className="rounded-lg p-2 text-ink-400 hover:bg-red-50 hover:text-red-600">{deletingId === item.id ? <Spinner className="h-4 w-4" /> : <Trash2 size={16} />}</button>}</td></tr>)}</tbody></table></div></>}</Card>
      </div>
      <Card className="h-fit overflow-hidden border-t-4 border-t-red-500"><div className="border-b border-ink-100 p-5"><div className="flex items-center gap-3"><div className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-100 text-red-600"><UserRoundCheck size={19} /></div><div><h2 className="font-display font-bold text-ink-900">Pemanggilan orang tua</h2><p className="text-xs text-ink-500">Ambang batas: 3 kali terlambat</p></div></div></div>{needsCalling.length === 0 ? <EmptyState icon={CheckCircle2} title="Belum ada pemanggilan" description="Siswa akan muncul otomatis setelah 3 kali terlambat." /> : <div className="divide-y divide-ink-100">{needsCalling.map((item) => <div key={item.id} className="p-4"><div className="flex items-start justify-between gap-2"><div><Link to={`/siswa/${item.id}`} className="text-sm font-semibold text-ink-900 hover:text-navy-700">{item.nama}</Link><p className="text-xs text-ink-500">{item.kelas}</p></div><Badge tone="red">{counts[item.id]} kali</Badge></div>{isGuruBK && <Button as={Link} to={`/surat/baru?student=${item.id}`} size="sm" variant="outline" className="mt-3 w-full"><FileText size={15} /> Buat surat panggilan</Button>}</div>)}</div>}</Card>
    </div>
  </div>;
}

function MobileLatenessRows({ records, isGuruBK, deletingId, onDelete }) {
  return <div className="max-h-[600px] divide-y divide-ink-100 overflow-y-auto lg:hidden">
    {records.map((item) => <article key={item.id} className="px-4 py-3">
      <div className="flex items-start justify-between gap-3">
        <Link to={`/siswa/${item.studentId}`} className="flex min-h-11 min-w-0 flex-1 items-center font-semibold text-ink-900">{item.namaSiswa}</Link>
        <span className="shrink-0 pt-3 text-sm font-semibold text-navy-800">{item.waktu}</span>
      </div>
      <p className="text-xs leading-5 text-ink-500">{item.kelas} · {formatDate(item.tanggal)}</p>
      <p className="mt-2 text-sm leading-5 text-ink-700">{item.keterangan || "Tanpa keterangan"}</p>
      <div className="mt-1 flex items-center justify-between gap-3">
        <span className="text-xs text-ink-500">Dicatat oleh {item.namaPencatat || "—"}</span>
        {isGuruBK && <button type="button" onClick={() => onDelete(item)} disabled={Boolean(deletingId)} className="inline-flex min-h-11 shrink-0 items-center gap-1.5 text-sm font-semibold text-red-600 disabled:opacity-40" aria-label={`Hapus keterlambatan ${item.namaSiswa}`}>
          {deletingId === item.id ? <Spinner className="h-4 w-4" /> : <Trash2 size={16} />} Hapus
        </button>}
      </div>
    </article>)}
  </div>;
}
