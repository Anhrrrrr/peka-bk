import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { collection, doc, onSnapshot, orderBy, query } from "firebase/firestore";
import { db } from "../../lib/firebase";
import { closeAssessmentRoom, deleteAssessmentRoom } from "../../lib/assessments";
import { aggregateAssessment } from "../../lib/assessmentAnalysis";
import { isValidResponse } from "../../lib/responseValidation";
import { decodeAnswers } from "../../lib/answerCodec";
import { analyzeSociometry } from "../../lib/sociometryAnalysis";
import { Badge, Button, Card, EmptyState, PageHeader, Spinner } from "../../components/ui/ui";
import { Sociogram } from "../../components/assessments/Sociogram";
import { AlertTriangle, ArrowLeft, BarChart3, CheckCircle2, ClipboardCopy, Download, FileText, Radio, Users, RotateCcw, Trash2 } from "lucide-react";

function objectsToSheetData(rows) {
  if (!rows.length) return [["Belum ada data"]];
  const headers = [...new Set(rows.flatMap((row) => Object.keys(row)))];
  return [
    headers.map((value) => ({ value, fontWeight: "bold", backgroundColor: "#E8EDF5" })),
    ...rows.map((row) => headers.map((header) => row[header] ?? "")),
  ];
}

export function AssessmentRoom({ viewMode = "execution" }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const [room, setRoom] = useState(null);
  const [responses, setResponses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [closing, setClosing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState("");
  const isResults = viewMode === "results";

  useEffect(() => {
    const unsubscribeRoom = onSnapshot(doc(db, "assessment_rooms", id), (snapshot) => {
      setRoom(snapshot.exists() ? { id: snapshot.id, ...snapshot.data() } : null);
      setLoading(false);
    });
    const unsubscribeResponses = onSnapshot(
      query(collection(db, "assessment_rooms", id, "responses"), orderBy("dibuatPada", "desc")),
      (snapshot) => setResponses(snapshot.docs.map((item) => ({ id: item.id, ...item.data() })))
    );
    return () => { unsubscribeRoom(); unsubscribeResponses(); };
  }, [id]);

  async function handleClose() {
    setClosing(true);
    try { await closeAssessmentRoom(id); } finally { setClosing(false); }
  }

  async function handleDelete() {
    setDeleting(true);
    try {
      await deleteAssessmentRoom(id);
      navigate(isResults ? "/asesmen/hasil" : "/asesmen");
    } catch (err) {
      console.error("Gagal menghapus room:", err);
      setError("Room gagal dihapus. Pastikan Anda memiliki hak akses Guru BK.");
    } finally {
      setDeleting(false);
      setConfirmDelete(false);
    }
  }

  const verifiedResponses = useMemo(() => responses.map((response) => {
    const participant = room?.participants?.find((item) => item.nisn === response.nisn);
    const nameMatches = participant?.nama?.trim().toLowerCase() === response.namaSiswa?.trim().toLowerCase();
    const classMatches = participant?.kelas?.trim().toLowerCase() === response.kelas?.trim().toLowerCase();
    return { ...response, jawaban: decodeAnswers(room?.questions, response.jawaban, room?.answerConfig?.type), linkedStudentId: participant?.studentId ?? "", identityStatus: participant && nameMatches && classMatches ? "cocok" : participant ? "periksa" : "tidak_ditemukan" };
  }), [room, responses]);
  const acceptedResponses = useMemo(() => verifiedResponses.filter((r) => r.identityStatus === "cocok" && isValidResponse(room?.questions, r.jawaban, room?.answerConfig?.type)), [room, verifiedResponses]);
  const report = useMemo(() => aggregateAssessment(room?.questions ?? [], acceptedResponses, room?.answerConfig?.type ?? "yes_no"), [room, acceptedResponses]);
  const isSociometry = room?.answerConfig?.type === "peer_nomination";
  const sociometry = useMemo(() => analyzeSociometry(room?.questions ?? [], acceptedResponses, room?.participants ?? []), [room, acceptedResponses]);

  async function exportExcel() {
    const { default: writeExcelFile } = await import("write-excel-file/browser");
    const rows = isSociometry ? sociometry.ranking.map((item, index) => ({ Peringkat: index + 1, Nama: item.nama, "NIS/NISN": item.nisn || "", Kelas: item.kelas, "Pilihan positif": item.positiveChoices, Penolakan: item.negativeChoices, "Jumlah disebut": item.totalChoices, "Pemilih unik": item.uniqueChoosers, Interpretasi: item.category })) : report.individual.map((item) => ({ Nama: item.namaSiswa, "NIS/NISN": item.nisn || "", Kelas: item.kelas, "Skor kebutuhan (%)": item.analysis.totalPercent, Kategori: item.analysis.level, Perhatian: item.analysis.needsAttention ? "Ya" : "Tidak", ...Object.fromEntries(item.analysis.domainScores.map((domain) => [domain.label, `${domain.percent}%`])) }));
    const summaryRows = isSociometry
      ? sociometry.questionTabulations.flatMap((question, questionIndex) => question.rows.map((item) => ({ Butir: questionIndex + 1, Pertanyaan: question.text, Jenis: question.sentiment === "positive" ? "Positif" : "Negatif", Nama: item.nama, "NIS/NISN": item.nisn || "", Kelas: item.kelas, Frekuensi: item.count, "Pemilih unik": item.uniqueChoosers })))
      : report.domainAverages.map((item) => ({ Bidang: item.label, "Rata-rata kebutuhan (%)": item.percent }));

    // Sheet matriks jawaban: baris = siswa, kolom = butir, nilai ya=1, tidak=0
    const answerMatrixRows = acceptedResponses.map((response) => {
      const row = {
        Nama: response.namaSiswa,
        "NIS/NISN": response.nisn || "",
        Kelas: response.kelas,
      };
      (room.questions ?? []).forEach((question, index) => {
        const decoded = response.jawaban ?? [];
        const answer = Array.isArray(decoded) ? decoded.find((item) => item.questionId === question.id) : null;
        let value = 0;
        if (answer) {
          if (isSociometry) {
            const values = Array.isArray(answer.values) ? answer.values.filter(Boolean) : [];
            value = values.length > 0 ? 1 : 0;
          } else if (room.answerConfig?.type === "scale_5") {
            value = Number(answer.value) || 0;
          } else {
            value = answer.value === "ya" ? 1 : 0;
          }
        }
        row[`Butir ${index + 1}`] = value;
      });
      return row;
    });

    const sheets = [
      { data: objectsToSheetData(rows), sheet: "Hasil Individu", stickyRowsCount: 1 },
      { data: objectsToSheetData(summaryRows), sheet: isSociometry ? "Tabulasi per Butir" : "Rekap Bidang", stickyRowsCount: 1 },
      { data: objectsToSheetData(answerMatrixRows), sheet: "Matriks Jawaban", stickyRowsCount: 1 },
    ];
    await writeExcelFile(sheets).toFile(`Laporan_${room.judul.replace(/[^a-z0-9]+/gi, "_")}.xlsx`);
  }

  function exportPdf() {
    const escape = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" })[char]);
    const reportWindow = window.open("", "_blank");
    if (!reportWindow) return;
    reportWindow.document.write(`<html><head><title>${escape(room.judul)}</title><style>body{font-family:Arial,sans-serif;color:#1a2333;margin:32px}h1{color:#0b1e3d}small{color:#5b6b82}table{width:100%;border-collapse:collapse;margin-top:20px;font-size:12px}th,td{border:1px solid #d9dfe8;padding:8px;text-align:left}th{background:#0b1e3d;color:white}.high{color:#c4453f;font-weight:bold}@media print{body{margin:12mm}}</style></head><body><h1>${escape(room.judul)}</h1><small>${escape(room.targetLabels?.join(", ") || room.kelas)} · ${responses.length}/${room.jumlahPeserta ?? 0} respons</small><h2>Rekap bidang</h2><table><tr><th>Bidang</th><th>Rata-rata kebutuhan</th></tr>${report.domainAverages.map((item) => `<tr><td>${escape(item.label)}</td><td>${item.percent}%</td></tr>`).join("")}</table><h2>Hasil individu</h2><table><tr><th>Nama</th><th>Kelas</th><th>Skor</th><th>Kategori</th></tr>${report.individual.map((item) => `<tr><td>${escape(item.namaSiswa)}</td><td>${escape(item.kelas)}</td><td>${item.analysis.totalPercent}%</td><td class="${item.analysis.needsAttention ? "high" : ""}">${escape(item.analysis.level)}</td></tr>`).join("")}</table><script>window.onload=()=>window.print()</script></body></html>`);
    reportWindow.document.close();
  }

  if (loading) return <div className="flex justify-center py-24"><Spinner /></div>;
  if (!room) return <EmptyState icon={Radio} title="Room tidak ditemukan" description="Room mungkin sudah dihapus." action={<Button onClick={() => navigate(isResults ? "/asesmen/hasil" : "/asesmen")}>Kembali</Button>} />;

  return (
    <div>
      <button onClick={() => navigate(isResults ? "/asesmen/hasil" : "/asesmen")} className="mb-4 inline-flex items-center gap-2 text-sm font-semibold text-ink-500 hover:text-navy-800"><ArrowLeft size={16} /> {isResults ? "Semua data hasil" : "Semua pelaksanaan"}</button>
      <PageHeader eyebrow={isResults ? "Data & Hasil Asesmen" : "Monitoring Pelaksanaan"} title={room.judul} description={`${room.targetLabels?.join(", ") || room.kelas} · ${room.jumlahPeserta ?? 0} siswa · ${room.questions?.length ?? 0} pertanyaan · ${isSociometry ? "Nominasi teman" : room.answerConfig?.type === "scale_5" ? "Skala 1–5" : "Ya / Tidak"}`} actions={isResults ? <><Button onClick={exportExcel} variant="outline"><Download size={15} /> Excel</Button>{!isSociometry && <Button onClick={exportPdf} variant="outline"><FileText size={15} /> PDF</Button>}<Button as={Link} to={`/asesmen/baru?from=${room.id}`} variant="outline"><RotateCcw size={15} /> Gunakan Lagi</Button>{room.status === "terbuka" && <Button as={Link} to={`/asesmen/room/${room.id}`} variant="accent"><Radio size={15} /> Monitoring</Button>}<Button variant="danger" onClick={() => setConfirmDelete(true)} disabled={deleting}><Trash2 size={15} /> Hapus</Button></> : <><Button as={Link} to={`/asesmen/hasil/${room.id}`} variant="outline"><BarChart3 size={15} /> Buka Hasil</Button>{room.status === "terbuka" ? <Button variant="danger" onClick={handleClose} disabled={closing}>{closing ? "Menutup..." : "Tutup Room"}</Button> : <Badge tone="neutral">Room ditutup</Badge>}<Button variant="danger" onClick={() => setConfirmDelete(true)} disabled={deleting}><Trash2 size={15} /> Hapus</Button></>} />

      {responses.length > acceptedResponses.length && <p role="alert" className="mb-5 rounded-xl bg-amber-50 p-4 text-sm text-amber-800">{responses.length - acceptedResponses.length} respons tidak diolah karena identitas atau jawaban tidak valid. Periksa pada monitoring room.</p>}
      {isResults && isSociometry && responses.length > 0 && <><Card className="mb-5 p-5"><Sociogram analysis={sociometry} /></Card><div className="mb-5 grid gap-5 lg:grid-cols-[1.15fr_0.85fr]"><Card className="overflow-hidden"><div className="border-b border-ink-100 px-5 py-4"><h2 className="font-display font-bold">Rekap posisi sosial</h2><p className="mt-1 text-xs text-ink-500">Skor pilihan dan penolakan dihitung terpisah dengan bobot yang sama.</p></div><div className="divide-y divide-ink-100">{sociometry.ranking.map((item, index) => <Link key={item.studentId} to={`/siswa/${item.studentId}`} className="flex items-center gap-3 px-5 py-3 hover:bg-navy-50"><span className="w-7 font-mono text-xs text-ink-400">{index + 1}</span><span className="flex-1 text-sm font-semibold">{item.nama}<small className="ml-2 font-normal text-ink-500">{item.kelas}</small><small className="mt-0.5 block font-normal text-ink-500">{item.category}</small></span><div className="flex gap-1"><Badge tone="green">+{item.positiveChoices}</Badge><Badge tone={item.negativeChoices ? "red" : "neutral"}>−{item.negativeChoices}</Badge></div></Link>)}</div></Card><Card className="p-5"><h2 className="font-display font-bold">Perlu verifikasi Guru BK</h2><p className="mt-1 text-xs leading-relaxed text-ink-500">Indikator ini bukan diagnosis dan tidak boleh menjadi label siswa. Konfirmasi melalui observasi dan konseling sebelum tindak lanjut.</p><div className="mt-5 grid grid-cols-2 gap-3"><div className="rounded-xl bg-red-100 p-3"><p className="font-display text-2xl font-bold text-red-700">{sociometry.attention.length}</p><p className="text-xs text-red-700">hanya menerima penolakan</p></div><div className="rounded-xl bg-amber-100 p-3"><p className="font-display text-2xl font-bold text-amber-700">{sociometry.isolated.length}</p><p className="text-xs text-amber-700">belum terlihat</p></div></div><div className="mt-4 border-t border-ink-100 pt-4 text-xs text-ink-500">{sociometry.reciprocalPairs.length} hubungan timbal balik · {sociometry.matched} pilihan cocok · {sociometry.unmatched} perlu diperiksa</div></Card></div></>}
      <div className={isSociometry ? "hidden" : ""}>
      {isResults && responses.length > 0 && <div className="mb-5 grid gap-5 lg:grid-cols-[1.15fr_0.85fr]"><Card className="p-5"><div className="mb-5 flex items-center gap-2"><BarChart3 size={18} className="text-navy-700" /><h2 className="font-display font-bold">Rekap kebutuhan per bidang</h2></div><div className="space-y-4">{report.domainAverages.map((item) => <div key={item.domain}><div className="mb-1.5 flex justify-between text-sm"><span className="font-medium">{item.label}</span><strong>{item.percent}%</strong></div><div className="h-3 overflow-hidden rounded-full bg-ink-100"><div className={`h-full rounded-full ${item.percent >= 60 ? "bg-red-600" : item.percent >= 35 ? "bg-amber-500" : "bg-green-600"}`} style={{ width: `${item.percent}%` }} /></div></div>)}</div><p className="mt-5 text-xs text-ink-500">Persentase menunjukkan proporsi kebutuhan yang teridentifikasi. Tinggi ≥60%, sedang 35–59%, rendah &lt;35%.</p></Card><Card className="overflow-hidden"><div className="border-b border-ink-100 px-5 py-4"><div className="flex items-center gap-2"><AlertTriangle size={18} className="text-red-600" /><h2 className="font-display font-bold">Memerlukan perhatian</h2></div><p className="mt-1 text-xs text-ink-500">Siswa dengan skor kebutuhan tinggi.</p></div>{report.attention.length === 0 ? <div className="p-5 text-sm text-ink-500">Belum ada siswa pada kategori tinggi.</div> : <div className="divide-y divide-ink-100">{report.attention.slice(0, 8).map((item) => item.linkedStudentId ? <Link key={item.id} to={`/siswa/${item.linkedStudentId}`} className="flex items-center justify-between px-5 py-3 hover:bg-red-100/40"><div><p className="text-sm font-semibold">{item.namaSiswa}</p><p className="text-xs text-ink-500">{item.kelas}</p></div><Badge tone="red">{item.analysis.totalPercent}%</Badge></Link> : <div key={item.id} className="flex items-center justify-between px-5 py-3"><div><p className="text-sm font-semibold">{item.namaSiswa}</p><p className="text-xs text-red-600">Identitas perlu diverifikasi</p></div><Badge tone="red">{item.analysis.totalPercent}%</Badge></div>)}</div>}</Card></div>}
      </div>

      {isResults && responses.length === 0 && <Card className="mb-5"><EmptyState icon={BarChart3} title="Belum ada data untuk diolah" description="Hasil dan grafik akan tersedia setelah minimal satu siswa mengirim respons." /></Card>}

      <div className={`grid gap-5 ${isResults ? "" : "lg:grid-cols-[0.8fr_1.2fr]"}`}>
        {!isResults && <div className="space-y-5">
          <Card className="overflow-hidden bg-navy-950 p-6 text-cream-100 border-0">
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-amber-400">Kode masuk siswa</p>
            <div className="mt-3 flex min-w-0 items-center justify-between gap-2"><p className="min-w-0 font-mono text-3xl font-bold tracking-[0.08em] sm:text-4xl sm:tracking-[0.18em]">{room.kodeRoom}</p><button onClick={() => navigator.clipboard.writeText(room.kodeRoom)} className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-xl bg-white/10 hover:bg-white/15" aria-label="Salin kode room"><ClipboardCopy size={19} /></button></div>
            <p className="mt-4 text-xs text-cream-100/55">Siswa membuka halaman masuk room lalu mengetik kode ini.</p>
          </Card>
          <Card className="p-5"><div className="flex items-center gap-3"><div className="flex h-11 w-11 items-center justify-center rounded-xl bg-green-100 text-green-600"><Users size={20} /></div><div><p className="font-display text-3xl font-bold">{responses.length}</p><p className="text-xs text-ink-500">Respons terkumpul</p></div></div></Card>
          <Button as={Link} to="/room" target="_blank" variant="outline" className="w-full">Buka halaman siswa</Button>
        </div>}

        <Card className="overflow-hidden border-t-4 border-t-amber-500">
          <div className="border-b border-ink-100 px-5 py-4"><h2 className="font-display font-semibold">{isResults ? "Hasil individu" : "Respons masuk"}</h2><p className="text-xs text-ink-500 mt-1">{isResults ? "Buka profil siswa untuk melihat hubungan hasil asesmen dengan riwayat layanan." : "Daftar diperbarui otomatis."}</p></div>
          {responses.length === 0 ? <EmptyState icon={Radio} title="Menunggu siswa" description="Respons baru akan muncul di sini secara real-time." /> : <div className="divide-y divide-ink-100">{(isResults ? report.individual : verifiedResponses.map((r) => ({ ...r, analysis: aggregateAssessment(room.questions, [r], room.answerConfig?.type).individual[0].analysis }))).map((response) => <ResponseRow key={response.id} response={response} isSociometry={isSociometry} />)}</div>}
        </Card>
      </div>

      {error && <p role="alert" className="mb-5 rounded-xl bg-red-100 px-4 py-3 text-sm text-red-600">{error}</p>}

      {confirmDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/60 p-4" role="dialog" aria-modal="true" aria-label="Konfirmasi hapus room">
          <Card className="w-full max-w-md border-t-4 border-t-red-600 p-6">
            <div className="flex items-start gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-red-100 text-red-600"><Trash2 size={22} /></div>
              <div>
                <h2 className="font-display text-lg font-bold text-ink-900">Hapus pelaksanaan ini?</h2>
                <p className="mt-2 text-sm leading-relaxed text-ink-500">
                  Room <strong>{room.judul}</strong> beserta seluruh {responses.length} respons siswa akan dihapus permanen.
                  Data tidak dapat dikembalikan. Pertimbangkan mengunduh Excel terlebih dahulu.
                </p>
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-3">
              <Button variant="outline" onClick={() => setConfirmDelete(false)} disabled={deleting}>Batal</Button>
              <Button variant="danger" onClick={handleDelete} disabled={deleting}>{deleting ? "Menghapus..." : "Ya, hapus permanen"}</Button>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}

function ResponseRow({ response, isSociometry = false }) {
  const content = <><div className="flex h-10 w-10 items-center justify-center rounded-xl bg-navy-50 font-display text-xs font-bold text-navy-700">{response.namaSiswa?.slice(0, 2).toUpperCase()}</div><div className="min-w-0 flex-1"><p className="font-semibold text-sm text-ink-900">{response.namaSiswa}</p><p className="text-xs text-ink-500">{response.nisn || "—"} · {response.kelas}</p><Badge className="mt-1" tone={response.identityStatus === "cocok" ? "green" : response.identityStatus === "periksa" ? "amber" : "red"}>{response.identityStatus === "cocok" ? "Identitas cocok" : response.identityStatus === "periksa" ? "Periksa nama/kelas" : "NIS tidak ditemukan"}</Badge></div>{isSociometry ? <Badge tone="navy">{response.jawaban?.length || 0} butir</Badge> : <Badge tone={response.analysis.needsAttention ? "red" : response.analysis.level === "sedang" ? "amber" : "green"}><CheckCircle2 size={12} className="mr-1" /> {response.analysis.totalPercent}% · {response.analysis.level}</Badge>}</>;
  return response.linkedStudentId ? <Link to={`/siswa/${response.linkedStudentId}`} className="flex items-center gap-4 px-5 py-4 hover:bg-navy-50/50">{content}</Link> : <div className="flex items-center gap-4 px-5 py-4">{content}</div>;
}
