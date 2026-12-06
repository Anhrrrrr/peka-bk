import { isActiveStudent } from "../../lib/studentStatus";
import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { collection, onSnapshot } from "firebase/firestore";
import { createAssessmentRoom, getAssessmentRoom } from "../../lib/assessments";
import { db } from "../../lib/firebase";
import { BUILT_IN_ASSESSMENT_TEMPLATES } from "../../data/akpdTemplates";
import { Button, Card, Input, PageHeader, Select, Spinner } from "../../components/ui/ui";
import { Plus, Trash2, Sparkles, History, SlidersHorizontal, AlertTriangle } from "lucide-react";

const starterQuestions = [
  { text: "Saya kesulitan mengatur waktu belajar dan kegiatan sehari-hari.", domain: "umum", sentiment: "negative" },
  { text: "Saya merasa cemas saat menghadapi tugas atau ujian.", domain: "umum", sentiment: "negative" },
  { text: "Saya membutuhkan bantuan dalam menentukan rencana setelah lulus.", domain: "umum", sentiment: "negative" },
];

export function AssessmentCreate() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const sourceRoomId = searchParams.get("from");
  const [judul, setJudul] = useState("Asesmen Kebutuhan Peserta Didik");
  const [kelas, setKelas] = useState("");
  const [students, setStudents] = useState([]);
  const [classOptions, setClassOptions] = useState([]);
  const [targetMode, setTargetMode] = useState("class");
  const [selectedClasses, setSelectedClasses] = useState([]);
  const [selectedStudentIds, setSelectedStudentIds] = useState([]);
  const [templateId, setTemplateId] = useState("custom");
  const [questions, setQuestions] = useState(starterQuestions);
  const [answerType, setAnswerType] = useState("yes_no");
  const [minLabel, setMinLabel] = useState("Sangat tidak sesuai");
  const [maxLabel, setMaxLabel] = useState("Sangat sesuai");
  const [loadingSource, setLoadingSource] = useState(Boolean(sourceRoomId));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => onSnapshot(collection(db, "students"), (snapshot) => {
    const rows = snapshot.docs.map((item) => ({ id: item.id, ...item.data() })).filter(isActiveStudent);
    setStudents(rows);
    setClassOptions([...new Set(rows.map((item) => item.kelas).filter(Boolean))].sort((a, b) => a.localeCompare(b, "id")));
  }), []);

  useEffect(() => {
    if (!sourceRoomId) return;
    getAssessmentRoom(sourceRoomId)
      .then((source) => {
        if (!source) {
          setError("Riwayat asesmen tidak ditemukan.");
          return;
        }
        setJudul(source.judul ?? "Asesmen Kebutuhan Peserta Didik");
        if (source.targetMode === "multi_class") {
          setTargetMode("multi_class");
          setSelectedClasses(source.targetLabels || []);
        } else if (source.targetMode === "individual") {
          setTargetMode("individual");
          setSelectedStudentIds(source.participants?.map((p) => p.studentId).filter(Boolean) || []);
        } else {
          setTargetMode("class");
          setKelas(source.kelas ?? "");
        }
        setQuestions(source.questions?.map((question) => ({ ...question, domain: question.domain || "umum", sentiment: question.sentiment || "negative" })) ?? starterQuestions);
        setTemplateId(source.templateId ?? "custom");
        setAnswerType(source.answerConfig?.type ?? "yes_no");
        setMinLabel(source.answerConfig?.minLabel ?? "Sangat tidak sesuai");
        setMaxLabel(source.answerConfig?.maxLabel ?? "Sangat sesuai");
      })
      .catch((err) => {
        console.error(err);
        setError("Riwayat asesmen gagal dimuat.");
      })
      .finally(() => setLoadingSource(false));
  }, [sourceRoomId]);

  const chosenParticipants = useMemo(() => {
    return students.filter((student) =>
      targetMode === "individual"
        ? selectedStudentIds.includes(student.id)
        : targetMode === "multi_class"
        ? selectedClasses.includes(student.kelas)
        : student.kelas === kelas
    );
  }, [students, targetMode, selectedStudentIds, selectedClasses, kelas]);

  const invalidParticipants = useMemo(() => {
    return chosenParticipants.filter((s) => {
      const cleanNisn = String(s.nisn ?? "").trim().replace(/\D/g, "");
      return !cleanNisn || !/^\d{4,20}$/.test(cleanNisn) || !s.nama?.trim() || !s.kelas?.trim();
    });
  }, [chosenParticipants]);

  const duplicateNisns = useMemo(() => {
    const counts = new Map();
    chosenParticipants.forEach((s) => {
      const cleanNisn = String(s.nisn ?? "").trim().replace(/\D/g, "");
      if (cleanNisn) counts.set(cleanNisn, (counts.get(cleanNisn) || 0) + 1);
    });
    return [...counts.entries()].filter(([, count]) => count > 1).map(([nisn]) => nisn);
  }, [chosenParticipants]);

  function updateQuestion(index, key, value) {
    setQuestions((items) => items.map((item, itemIndex) => itemIndex === index ? { ...item, [key]: value } : item));
  }

  function applyTemplate(value) {
    setTemplateId(value);
    const template = BUILT_IN_ASSESSMENT_TEMPLATES.find((item) => item.id === value);
    if (!template) return;
    setJudul(template.name);
    setQuestions(template.questions.map((question) => ({ ...question })));
    setAnswerType(template.answerConfig.type);
    setMinLabel(template.answerConfig.minLabel ?? "Sangat tidak sesuai");
    setMaxLabel(template.answerConfig.maxLabel ?? "Sangat sesuai");
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const cleanQuestions = questions.map((item) => ({ ...item, text: item.text.trim() })).filter((item) => item.text);
    const targetLabels = targetMode === "individual" ? chosenParticipants.map((item) => item.nama) : targetMode === "multi_class" ? selectedClasses : [kelas];
    if (!judul.trim() || cleanQuestions.length === 0 || chosenParticipants.length === 0) {
      setError("Judul, sasaran peserta, dan minimal satu pertanyaan wajib diisi.");
      return;
    }
    if (invalidParticipants.length > 0) {
      const sample = invalidParticipants.slice(0, 3).map((s) => s.nama).join(", ");
      setError(`Tidak dapat membuat room: terdapat ${invalidParticipants.length} siswa dengan NIS/NISN belum lengkap atau tidak valid (misal: ${sample}). Lengkapi data di menu Siswa terlebih dahulu.`);
      return;
    }
    if (duplicateNisns.length > 0) {
      setError(`Tidak dapat membuat room: ditemukan NIS/NISN ganda (${duplicateNisns.join(", ")}). Pastikan seluruh peserta memiliki NIS/NISN unik.`);
      return;
    }
    setSaving(true);
    setError("");
    try {
      const room = await createAssessmentRoom({
        judul,
        kelas: targetMode === "class" ? kelas : targetMode === "multi_class" ? `${selectedClasses.length} kelas` : `${chosenParticipants.length} siswa`,
        targetMode,
        targetLabels,
        templateId,
        participants: chosenParticipants.map((student) => ({
          studentId: student.id,
          nama: student.nama,
          nisn: student.nisn ?? "",
          kelas: student.kelas,
        })),
        questions: cleanQuestions,
        answerConfig: {
          type: answerType,
          ...(answerType === "scale_5" ? { minLabel: minLabel.trim(), maxLabel: maxLabel.trim() } : {}),
          ...(answerType === "peer_nomination" ? {
            nominationCount: Math.max(...cleanQuestions.map((item) => item.nominationCount || 1)),
            requireFirstReason: cleanQuestions.some((item) => item.requireFirstReason),
          } : {}),
        },
      });
      navigate(`/asesmen/room/${room.id}`);
    } catch (err) {
      console.error(err);
      if (err.code === "permission-denied") {
        setError("Izin ditolak oleh Firestore Rules. Pastikan Anda masuk dengan akun Guru BK yang aktif.");
      } else {
        setError(err.message || "Room gagal dibuat. Periksa koneksi internet dan Firestore Rules.");
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="max-w-4xl">
      <PageHeader eyebrow="Asesmen BK" title={sourceRoomId ? "Gunakan kembali asesmen" : "Buat room baru"} description="Pilih AKPD, sosiometri, atau susun instrumen sesuai kebutuhan layanan." />
      {loadingSource ? <Card className="flex items-center justify-center gap-3 p-10"><Spinner /><span className="text-sm text-ink-500">Memuat riwayat asesmen...</span></Card> :
      <form onSubmit={handleSubmit} className="space-y-5">
        {sourceRoomId && <div className="flex items-center gap-3 rounded-2xl border border-amber-100 bg-amber-50 px-4 py-3 text-sm text-amber-700"><History size={17} /><span>Pertanyaan dan format jawaban disalin dari riwayat. Anda tetap dapat mengubahnya sebelum membuka room baru.</span></div>}
        <Card className="p-6 border-t-4 border-t-navy-950">
          <div className="mb-5 flex items-center gap-3"><div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-700"><Sparkles size={18} /></div><div><h2 className="font-display font-semibold">Identitas asesmen</h2><p className="text-xs text-ink-500">Informasi ini terlihat oleh siswa.</p></div></div>
          <div className="grid gap-4 md:grid-cols-2">
            <Input id="judul" label="Judul asesmen" value={judul} onChange={(event) => setJudul(event.target.value)} required />
            <Select id="template" label="Pilihan instrumen" value={templateId} onChange={(event) => applyTemplate(event.target.value)}><option value="custom">Instrumen kustom</option>{BUILT_IN_ASSESSMENT_TEMPLATES.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</Select>
          </div>
        </Card>

        <Card className="p-6">
          <h2 className="font-display font-semibold">Sasaran asesmen</h2><p className="mt-1 text-xs text-ink-500">Pilih satu kelas, beberapa kelas, atau siswa tertentu.</p>
          <div className="mt-4 grid gap-2 sm:grid-cols-3">{[["class","Per kelas"],["multi_class","Lintas kelas"],["individual","Per siswa"]].map(([value,label]) => <button key={value} type="button" onClick={() => setTargetMode(value)} className={`rounded-xl border px-4 py-3 text-sm font-semibold ${targetMode === value ? "border-navy-950 bg-navy-950 text-cream-100" : "border-ink-200 bg-white text-ink-700"}`}>{label}</button>)}</div>
          {targetMode === "class" && <div className="mt-4"><Select label="Kelas sasaran" value={kelas} onChange={(event) => setKelas(event.target.value)} required><option value="">Pilih kelas</option>{classOptions.map((item) => <option key={item}>{item}</option>)}</Select></div>}
          {targetMode === "multi_class" && <div className="mt-4 grid max-h-56 gap-2 overflow-auto rounded-xl border border-ink-100 p-3 sm:grid-cols-2">{classOptions.map((item) => <label key={item} className="flex items-center gap-2 rounded-lg px-2 py-2 text-sm hover:bg-navy-50"><input type="checkbox" checked={selectedClasses.includes(item)} onChange={(event) => setSelectedClasses((current) => event.target.checked ? [...current, item] : current.filter((value) => value !== item))} />{item}</label>)}</div>}
          {targetMode === "individual" && <div className="mt-4 max-h-64 overflow-auto rounded-xl border border-ink-100"><div className="grid gap-1 p-2">{students.map((student) => <label key={student.id} className="flex items-center justify-between rounded-lg px-3 py-2 text-sm hover:bg-navy-50"><span><strong>{student.nama}</strong><small className="ml-2 text-ink-500">{student.kelas}</small></span><input type="checkbox" checked={selectedStudentIds.includes(student.id)} onChange={(event) => setSelectedStudentIds((current) => event.target.checked ? [...current, student.id] : current.filter((value) => value !== student.id))} /></label>)}</div></div>}
          <p className="mt-3 text-xs font-semibold text-navy-700">{chosenParticipants.length} peserta dipilih</p>
          {invalidParticipants.length > 0 && (
            <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-800">
              <div className="flex items-center gap-1.5 font-semibold text-amber-900">
                <AlertTriangle size={15} />
                <span>{invalidParticipants.length} peserta belum memiliki NIS/NISN valid</span>
              </div>
              <p className="mt-1 text-amber-700">
                Room asesmen memerlukan NIS/NISN unik agar siswa dapat mengirim respon. Contoh yang belum lengkap: {invalidParticipants.slice(0, 3).map((s) => s.nama).join(", ")}{invalidParticipants.length > 3 ? "..." : ""}. Lengkapi data di menu Siswa terlebih dahulu.
              </p>
            </div>
          )}
          {duplicateNisns.length > 0 && (
            <div className="mt-3 rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-800">
              <div className="flex items-center gap-1.5 font-semibold text-red-900">
                <AlertTriangle size={15} />
                <span>Ditemukan NIS/NISN ganda ({duplicateNisns.join(", ")})</span>
              </div>
              <p className="mt-1 text-red-700">
                Setiap peserta harus memiliki NIS/NISN yang unik agar jawaban tidak tertukar.
              </p>
            </div>
          )}
        </Card>

        <Card className="p-6">
          <div className="mb-5 flex items-center gap-3"><div className="flex h-10 w-10 items-center justify-center rounded-xl bg-navy-50 text-navy-700"><SlidersHorizontal size={18} /></div><div><h2 className="font-display font-semibold">Format jawaban</h2><p className="text-xs text-ink-500">Satu format berlaku untuk seluruh pernyataan di room ini.</p></div></div>
          <Select id="answer-type" label="Tipe jawaban" value={answerType} onChange={(event) => setAnswerType(event.target.value)}>
            <option value="yes_no">Ya / Tidak</option>
            <option value="scale_5">Skala 1–5</option>
            <option value="peer_nomination">Nominasi teman (sosiometri)</option>
          </Select>
          {answerType === "scale_5" && <div className="mt-4 grid gap-4 sm:grid-cols-2"><Input id="min-label" label="Arti nilai 1" value={minLabel} onChange={(event) => setMinLabel(event.target.value)} required /><Input id="max-label" label="Arti nilai 5" value={maxLabel} onChange={(event) => setMaxLabel(event.target.value)} required /></div>}
          <div className="mt-4 rounded-2xl bg-cream-100 p-4"><p className="text-[11px] font-bold uppercase tracking-wider text-ink-500">Pratinjau</p>{answerType === "yes_no" ? <div className="mt-3 flex gap-2"><span className="rounded-xl bg-navy-950 px-5 py-2 text-sm font-semibold text-cream-100">Ya</span><span className="rounded-xl border border-ink-200 bg-white px-5 py-2 text-sm font-semibold">Tidak</span></div> : answerType === "scale_5" ? <div className="mt-3"><div className="flex gap-2">{[1,2,3,4,5].map((value) => <span key={value} className="flex h-9 w-9 items-center justify-center rounded-xl border border-ink-200 bg-white font-mono text-sm font-bold">{value}</span>)}</div><div className="mt-2 flex max-w-xs justify-between text-[10px] leading-tight text-ink-500"><span>{minLabel}</span><span>{maxLabel}</span></div></div> : <div className="mt-3"><div className="grid gap-2 sm:grid-cols-3">{Array.from({ length: Math.max(...questions.map((item) => item.nominationCount || 1)) }, (_, index) => <div key={index} className="rounded-xl border border-ink-200 bg-white px-3 py-2.5 text-sm text-ink-400">Pilihan {index + 1}</div>)}</div>{questions.some((item) => item.requireFirstReason) && <div className="mt-2 rounded-xl border border-ink-200 bg-white px-3 py-2.5 text-sm text-ink-400">Alasan memilih pilihan 1</div>}<p className="mt-2 text-xs text-ink-500">Daftar siswa tidak dipublikasikan. Nama dicocokkan saat Guru BK membuka hasil.</p></div>}</div>
        </Card>

        <Card className="p-6">
          <div className="flex items-center justify-between gap-4 mb-5"><div><h2 className="font-display font-semibold">Daftar pernyataan</h2><p className="text-xs text-ink-500 mt-1">Gunakan bahasa sederhana dan tidak menghakimi.</p></div><span className="font-mono text-xs text-ink-500">{questions.length} item</span></div>
          <div className="space-y-3">
            {questions.map((question, index) => (
              <div key={index} className="flex items-start gap-3 rounded-2xl border border-ink-100 bg-cream-100/45 p-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-navy-950 font-mono text-xs font-bold text-cream-100">{index + 1}</span>
                <div className="min-w-0 flex-1"><textarea aria-label={`Pernyataan ${index + 1}`} value={question.text} onChange={(event) => updateQuestion(index, "text", event.target.value)} rows={2} className="min-h-16 w-full resize-y rounded-xl border border-ink-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-navy-600 focus:ring-2 focus:ring-navy-100" /><div className="mt-2 flex flex-wrap gap-2"><select aria-label={`Bidang pertanyaan ${index + 1}`} value={question.domain} onChange={(event) => updateQuestion(index, "domain", event.target.value)} className="min-h-11 max-w-full rounded-lg border border-ink-200 bg-white px-2 py-2 text-sm"><option value="pribadi">Pribadi</option><option value="sosial">Sosial</option><option value="belajar">Belajar</option><option value="karier">Karier</option><option value="kerja_kelompok">Kerja kelompok</option><option value="dukungan">Dukungan teman</option><option value="kegiatan">Kegiatan kelas</option><option value="umum">Umum</option></select><select aria-label={`Arah pertanyaan ${index + 1}`} value={question.sentiment || "negative"} onChange={(event) => updateQuestion(index, "sentiment", event.target.value)} className={`min-h-11 rounded-lg border px-2 py-2 text-sm font-semibold ${question.sentiment === "positive" ? "border-green-200 bg-green-50 text-green-700" : "border-red-200 bg-red-50 text-red-700"}`}><option value="positive">Positif</option><option value="negative">Negatif</option></select></div></div>
                <button type="button" onClick={() => setQuestions((items) => items.filter((_, itemIndex) => itemIndex !== index))} disabled={questions.length === 1} className="flex min-h-11 min-w-11 items-center justify-center text-ink-500 hover:text-red-600 disabled:opacity-30" aria-label={`Hapus pertanyaan ${index + 1}`}><Trash2 size={17} /></button>
              </div>
            ))}
          </div>
          <Button type="button" variant="outline" className="mt-4" onClick={() => setQuestions((items) => [...items, { text: "", domain: "umum", sentiment: "negative" }])}><Plus size={16} /> Tambah Pernyataan</Button>
        </Card>

        {error && <p className="rounded-xl bg-red-100 px-4 py-3 text-sm text-red-600">{error}</p>}
        <div className="flex gap-3"><Button type="submit" variant="accent" disabled={saving}>{saving ? "Membuat room..." : "Buat & Buka Room"}</Button><Button type="button" variant="outline" onClick={() => navigate("/asesmen")}>Batal</Button></div>
      </form>
      }
    </div>
  );
}
