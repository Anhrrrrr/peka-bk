import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { findPublicRoomByCode, submitAssessmentResponse } from "../../lib/assessments";
import { Button, Card, Input, Select, Spinner } from "../../components/ui/ui";
import { PekaWordmark } from "../../components/ui/PekaMark";
import { ArrowLeft, ArrowRight, CheckCircle2, ClipboardCheck, KeyRound } from "lucide-react";

function answerComplete(question, answer, config, ownName) {
  if (config?.type !== "peer_nomination") return Boolean(answer);
  const expected = question.nominationCount || config.nominationCount || 1;
  const values = answer?.values?.map((item) => item.trim()).filter(Boolean) || [];
  const normalized = values.map((item) => item.toLocaleLowerCase("id"));
  return values.length === expected &&
    new Set(normalized).size === expected &&
    !normalized.includes(ownName.trim().toLocaleLowerCase("id")) &&
    (!question.requireFirstReason || Boolean(answer?.reason?.trim()));
}

export function StudentAssessment() {
  const [code, setCode] = useState("");
  const [room, setRoom] = useState(null);
  const [identity, setIdentity] = useState({ studentId: "", namaSiswa: "", kelas: "", nisn: "" });
  const [answers, setAnswers] = useState({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [invalidQuestionId, setInvalidQuestionId] = useState("");
  const skipSaveRef = useRef(false);
  const hasRoster = Array.isArray(room?.participants) && room.participants.length > 0;
  const questions = room?.questions ?? [];
  const answeredCount = questions.filter((question) => answerComplete(question, answers[question.id], room?.answerConfig, identity.namaSiswa)).length;

  useEffect(() => {
    try {
      for (let index = localStorage.length - 1; index >= 0; index -= 1) {
        const key = localStorage.key(index);
        if (key?.startsWith("peka_answers_")) localStorage.removeItem(key);
      }
    } catch {
      // Penyimpanan lokal bisa diblokir oleh pengaturan browser.
    }
  }, []);

  // Muat jawaban tersimpan saat masuk room atau berganti pilihan nama.
  // Cache per room + NISN selama sesi browser agar progres tidak hilang saat reload.
  useEffect(() => {
    if (!room || !identity.nisn) return;
    skipSaveRef.current = true;
    try {
      const saved = sessionStorage.getItem(`peka_answers_${room.id}_${identity.nisn}`);
      setAnswers(saved ? JSON.parse(saved) : {});
    } catch {
      setAnswers({});
    }
  }, [room, identity.nisn]);

  // Simpan jawaban setiap berubah (debounce tidak perlu — payload kecil).
  useEffect(() => {
    if (!room || !identity.nisn) return;
    if (skipSaveRef.current) { skipSaveRef.current = false; return; }
    try {
      const key = `peka_answers_${room.id}_${identity.nisn}`;
      if (Object.keys(answers).length === 0) sessionStorage.removeItem(key);
      else sessionStorage.setItem(key, JSON.stringify(answers));
    } catch {
      /* cache opsional — abaikan kegagalan penyimpanan */
    }
  }, [room, identity.nisn, answers]);

  async function enterRoom(event) {
    event.preventDefault();
    setLoading(true);
    setError("");
    try {
      const foundRoom = await findPublicRoomByCode(code);
      if (!foundRoom) setError("Kode tidak ditemukan atau room sudah ditutup.");
      else {
        setRoom(foundRoom);
        setInvalidQuestionId("");
        setIdentity({ studentId: "", namaSiswa: "", nisn: "", kelas: foundRoom.targetMode === "class" ? foundRoom.kelas ?? "" : "" });
        setAnswers({});
      }
    } catch (err) {
      console.error(err);
      setError("Room belum dapat dibuka. Coba kembali beberapa saat lagi.");
    } finally {
      setLoading(false);
    }
  }

  async function submitResponse(event) {
    event.preventDefault();
    if (!identity.nisn.trim() || !identity.namaSiswa.trim() || !identity.kelas.trim()) {
      setError("Pilih atau isi identitasmu sebelum mengirim jawaban.");
      document.getElementById("assessment-identity")?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    const peerNomination = room.answerConfig?.type === "peer_nomination";
    const firstIncomplete = questions.find((question) => !answerComplete(question, answers[question.id], room.answerConfig, identity.namaSiswa));
    if (firstIncomplete) {
      setInvalidQuestionId(firstIncomplete.id);
      setError(peerNomination ? "Isi seluruh pilihan dengan nama yang berbeda dan lengkapi alasan pilihan pertama." : "Jawab seluruh pernyataan sebelum mengirim.");
      document.getElementById(`assessment-question-${firstIncomplete.id}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    setInvalidQuestionId("");
    setLoading(true);
    setError("");
    try {
      const jawaban = questions.map((question) => peerNomination
        ? { questionId: question.id, values: answers[question.id].values.map((item) => item.trim()), reason: answers[question.id].reason?.trim() || "" }
        : { questionId: question.id, value: answers[question.id] });
      await submitAssessmentResponse(room.id, {
        ...identity,
        jawaban,
      }, room.answerConfig?.type);
      try {
        sessionStorage.removeItem(`peka_answers_${room.id}_${identity.nisn}`);
      } catch {
        /* cache opsional — abaikan kegagalan pembersihan */
      }
      setSubmitted(true);
    } catch (err) {
      console.error(err);
      setError(err.code === "permission-denied" ? "Respons belum dapat diterima. Pastikan NIS/NISN, nama, kelas, dan nama teman sesuai peserta room. Respons juga dapat ditolak jika sudah pernah dikirim atau room ditutup." : "Respons gagal dikirim. Coba lagi.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-cream-100 px-4 py-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:py-10">
      <div className="mx-auto max-w-3xl">
        <div className="mb-5 flex items-center justify-between gap-2 sm:mb-8"><PekaWordmark /><Link to="/untuk-siswa" className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-navy-700"><ArrowLeft size={16} /> Kembali</Link></div>
        {submitted ? (
          <Card className="p-8 text-center sm:p-12 border-t-4 border-t-green-600">
            <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-green-100 text-green-600"><CheckCircle2 size={30} /></div>
            <h1 className="font-display text-2xl font-bold text-ink-900">Jawaban sudah terkirim</h1>
            <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-ink-500">Terima kasih sudah menjawab dengan jujur. Jawabanmu akan membantu Guru BK menyiapkan layanan yang lebih sesuai.</p>
            <Button as={Link} to="/untuk-siswa" variant="outline" className="mt-7">Kembali ke ruang siswa</Button>
          </Card>
        ) : !room ? (
          <Card className="mx-auto max-w-lg overflow-hidden border-t-4 border-t-amber-500">
            <div className="p-5 sm:p-9">
              <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-navy-950 text-cream-100 sm:mb-6"><KeyRound size={21} /></div>
              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-amber-700">Asesmen siswa</p>
              <h1 className="mt-2 font-display text-2xl font-bold tracking-[-0.025em] text-ink-900">Masuk ke room asesmen</h1>
              <p className="mt-2 text-sm leading-relaxed text-ink-500">Masukkan kode enam karakter yang diberikan oleh Guru BK.</p>
              <form onSubmit={enterRoom} className="mt-7 space-y-4">
                <Input id="room-code" label="Kode room" placeholder="Contoh: PEKA26" value={code} onChange={(event) => setCode(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))} maxLength={6} autoCapitalize="characters" autoComplete="off" spellCheck={false} className="font-mono text-center text-lg font-bold tracking-[0.2em] uppercase" required />
                {error && <p role="alert" className="rounded-xl bg-red-100 px-4 py-3 text-sm text-red-600">{error}</p>}
                <Button type="submit" variant="accent" size="lg" className="min-h-12 w-full" disabled={loading || code.length < 6}>{loading ? <Spinner className="border-navy-950/20 border-t-navy-950" /> : <>Masuk Room <ArrowRight size={17} /></>}</Button>
              </form>
            </div>
          </Card>
        ) : (
          <form onSubmit={submitResponse}>
            <button type="button" onClick={() => { setRoom(null); setError(""); }} className="mb-3 inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm font-semibold text-navy-700"><ArrowLeft size={16} /> Ganti kode room</button>
            <Card id="assessment-identity" className="mb-5 p-4 border-t-4 border-t-navy-950 sm:p-7">
              <div className="flex items-start gap-4"><div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-amber-700"><ClipboardCheck size={22} /></div><div><p className="text-[11px] font-bold uppercase tracking-[0.16em] text-amber-700">{room.kelas}</p><h1 className="mt-1 font-display text-xl font-bold text-ink-900">{room.judul}</h1><p className="mt-2 text-sm text-ink-500">Jawablah sesuai keadaanmu. Tidak ada jawaban benar atau salah.</p>{room.answerConfig?.type === "peer_nomination" && <p className="mt-2 rounded-xl bg-navy-50 px-3 py-2 text-xs leading-relaxed text-navy-700">Jawaban bersifat rahasia, hanya digunakan Guru BK untuk layanan, dan tidak memengaruhi nilai akademik. Jangan menuliskan namamu sendiri.</p>}</div></div>
              <div className="mt-6 space-y-4">
                {hasRoster ? (
                  <>
                    <Select
                      id="participant-select"
                      label="Pilih nama kamu"
                      value={identity.nisn}
                      onChange={(event) => {
                        const selected = room.participants?.find((p) => p.nisn === event.target.value);
                        if (selected) {
                          setIdentity({ studentId: selected.nisn, namaSiswa: selected.nama, nisn: selected.nisn, kelas: selected.kelas });
                        } else {
                          setIdentity({ studentId: "", namaSiswa: "", nisn: "", kelas: "" });
                        }
                      }}
                      required
                    >
                      <option value="">— Pilih nama kamu —</option>
                      {(room.participants ?? []).map((p) => (
                        <option key={p.nisn} value={p.nisn}>{p.nama} — {p.kelas}</option>
                      ))}
                    </Select>
                    {identity.nisn && (
                      <div className="rounded-xl bg-navy-50 px-4 py-3 text-sm text-navy-800">
                        <p><strong>Nama:</strong> {identity.namaSiswa}</p>
                        <p><strong>NIS/NISN:</strong> {identity.nisn}</p>
                        <p><strong>Kelas:</strong> {identity.kelas}</p>
                      </div>
                    )}
                    <p className="text-xs text-ink-500">Pilih namamu dari daftar. Jika namamu tidak ada, hubungi Guru BK.</p>
                  </>
                ) : (
                  <>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <Input id="nisn" label="NIS/NISN" value={identity.nisn} onChange={(event) => setIdentity((current) => ({ ...current, nisn: event.target.value.replace(/\D/g, ""), studentId: event.target.value.replace(/\D/g, "") }))} required />
                      <Input id="nama" label="Nama lengkap" value={identity.namaSiswa} onChange={(event) => setIdentity((current) => ({ ...current, namaSiswa: event.target.value }))} required />
                      <Input id="kelas" label="Kelas" value={identity.kelas} onChange={(event) => setIdentity((current) => ({ ...current, kelas: event.target.value.toUpperCase() }))} required />
                    </div>
                    <p className="text-xs text-ink-500">Room ini dibuat sebelum pembaruan sistem. Isi identitas sesuai data sekolah.</p>
                  </>
                )}
              </div>
            </Card>
            <div className="mb-4 rounded-xl border border-ink-100 bg-white px-4 py-3" aria-live="polite"><div className="flex items-center justify-between gap-3 text-sm"><span className="font-semibold text-ink-900">Kemajuan pengisian</span><span className="text-ink-500">{answeredCount} dari {questions.length}</span></div><div className="mt-2 h-2 overflow-hidden rounded-full bg-ink-100"><div className="h-full rounded-full bg-navy-700" style={{ width: `${questions.length ? answeredCount / questions.length * 100 : 0}%` }} /></div></div>
            <div className="space-y-3">
              {questions.map((question, index) => (
                <Card id={`assessment-question-${question.id}`} key={question.id} className={`p-4 sm:p-5 ${invalidQuestionId === question.id ? "border-red-600" : ""}`}>
                  <div className="flex gap-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-navy-50 font-mono text-xs font-bold text-navy-700">{index + 1}</span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-medium leading-relaxed text-ink-900">{question.text}</p>
                        {room.answerConfig?.type === "peer_nomination" && question.sentiment && (
                          <span className={`rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide ${question.sentiment === "positive" ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"}`}>
                            {question.sentiment === "positive" ? "Pilihan" : "Penolakan"}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <AnswerOptions
                    question={question}
                    config={room.answerConfig}
                    participants={room.participants}
                    ownName={identity.namaSiswa}
                    value={answers[question.id]}
                    onChange={(value) => {
                      setAnswers((current) => ({ ...current, [question.id]: value }));
                      if (invalidQuestionId === question.id) setInvalidQuestionId("");
                    }}
                  />
                  {invalidQuestionId === question.id && <p role="alert" className="mt-3 text-xs font-semibold text-red-600">Lengkapi jawaban pada pertanyaan ini.</p>}
                </Card>
              ))}
            </div>
            {error && <p role="alert" className="mt-4 rounded-xl bg-red-100 px-4 py-3 text-sm text-red-600">{error}</p>}
            <div className="mt-5"><Button type="submit" variant="accent" size="lg" className="min-h-12 w-full" disabled={loading}>{loading ? "Mengirim..." : "Kirim Jawaban"}</Button></div>
          </form>
        )}
      </div>
    </div>
  );
}

function AnswerOptions({ question, config, participants, ownName, value, onChange }) {
  const questionId = question.id;
  if (config?.type === "peer_nomination") {
    const count = question.nominationCount || config.nominationCount || 1;
    const current = value || { values: Array(count).fill(""), reason: "" };
    const roster = Array.isArray(participants)
      ? participants.filter((person) => person.nama?.trim().toLocaleLowerCase("id") !== ownName.trim().toLocaleLowerCase("id"))
      : [];
    const updatePeer = (index, name) => {
      const values = [...(current.values || Array(count).fill(""))];
      values[index] = name;
      onChange({ ...current, values });
    };
    return (
      <div className="mt-4 space-y-3">
        <div className={`grid gap-3 ${count > 1 ? "sm:grid-cols-3" : ""}`}>
          {Array.from({ length: count }, (_, index) => roster.length > 0 ? (
            <Select key={index} label={`Pilihan ${index + 1}`} value={current.values?.[index] || ""} onChange={(event) => updatePeer(index, event.target.value)}>
              <option value="">Pilih nama teman</option>
              {roster.map((person) => <option key={person.nisn} value={person.nama}>{person.nama} — {person.kelas}</option>)}
            </Select>
          ) : (
            <label key={index} className="block text-sm font-semibold text-ink-700" htmlFor={`peer-${questionId}-${index}`}>
              Pilihan {index + 1}
              <input id={`peer-${questionId}-${index}`} value={current.values?.[index] || ""} onChange={(event) => updatePeer(index, event.target.value)} placeholder="Nama lengkap teman" autoComplete="off" maxLength={150} className="mt-1.5 min-h-11 w-full rounded-xl border border-ink-200 bg-white px-3.5 py-2.5 text-base font-normal outline-none focus:border-navy-600 focus:ring-2 focus:ring-navy-100 sm:text-sm" />
            </label>
          ))}
        </div>
        {question.requireFirstReason && (
          <label className="block text-sm font-semibold text-ink-700" htmlFor={`reason-${questionId}`}>
            Alasan memilih pilihan 1
            <textarea id={`reason-${questionId}`} value={current.reason || ""} onChange={(event) => onChange({ ...current, reason: event.target.value })} rows={2} maxLength={500} placeholder="Jelaskan secara singkat dan sopan" className="mt-1.5 w-full resize-y rounded-xl border border-ink-200 bg-white px-3.5 py-2.5 text-base font-normal outline-none focus:border-navy-600 focus:ring-2 focus:ring-navy-100 sm:text-sm" />
          </label>
        )}
      </div>
    );
  }
  const isScale = config?.type === "scale_5";
  const options = isScale ? ["1", "2", "3", "4", "5"] : ["ya", "tidak"];
  return <fieldset className="mt-4">
    <legend className="sr-only">{question.text}</legend>
    <div className={`flex gap-2 ${isScale ? "justify-between sm:justify-start" : ""}`}>
      {options.map((option) => <label key={option} className={`cursor-pointer rounded-xl border text-center text-sm font-semibold transition-colors focus-within:ring-2 focus-within:ring-navy-600 focus-within:ring-offset-2 ${isScale ? "flex h-11 w-11 items-center justify-center p-0 font-mono" : "flex min-h-11 min-w-20 items-center justify-center px-4 py-2"} ${value === option ? "border-navy-950 bg-navy-950 text-cream-100" : "border-ink-200 bg-white text-ink-700 hover:bg-navy-50"}`}><input type="radio" name={questionId} value={option} checked={value === option} onChange={() => onChange(option)} className="sr-only" />{isScale ? option : option === "ya" ? "Ya" : "Tidak"}</label>)}
    </div>
    {isScale && <div className="mt-2 flex max-w-xs justify-between gap-4 text-xs leading-tight text-ink-500"><span>{config?.minLabel ?? "Sangat tidak sesuai"}</span><span className="text-right">{config?.maxLabel ?? "Sangat sesuai"}</span></div>}
  </fieldset>;
}
