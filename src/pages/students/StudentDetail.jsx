import { isActiveStudent } from "../../lib/studentStatus";
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { collection, deleteDoc, doc, getDoc, onSnapshot, query, where } from "firebase/firestore";
import { ArrowLeft, CalendarHeart, CheckCircle2, ClipboardCheck, FileCheck2, FilePlus2, GraduationCap, Save, ShieldAlert, Trash2, UserRound } from "lucide-react";
import { db } from "../../lib/firebase";
import { updateStudentContact } from "../../lib/students";
import { buildStudentEditPayload, hasStudentEditConflict, newStudentEditState, reconcileStudentEdit, sameStudentEditVersion, validateStudentEdit } from "../../lib/studentEdit";
import { deleteCase } from "../../lib/cases";
import { deleteCounselingSession } from "../../lib/counseling";
import { useAuth } from "../../contexts/auth-context";
import { analyzeAssessment } from "../../lib/assessmentAnalysis";
import { isValidResponse } from "../../lib/responseValidation";
import { decodeAnswers } from "../../lib/answerCodec";
import { Badge, Button, Card, EmptyState, Input, PageHeader, Select, Spinner } from "../../components/ui/ui";
import { StudentLatenessHistory } from "../../components/ui/StudentLatenessHistory";

function formatDate(value) {
  if (!value) return "—";
  const date = value.toDate ? value.toDate() : new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "long", year: "numeric" }).format(date);
}

function timestampValue(value) {
  if (!value) return 0;
  if (typeof value.toMillis === "function") return value.toMillis();
  return new Date(`${value}T00:00:00`).getTime() || 0;
}

export function StudentDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { isGuruBK, profile } = useAuth();
  const [student, setStudent] = useState(null);
  const [cases, setCases] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [assessments, setAssessments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [studentEdit, setStudentEdit] = useState(() => newStudentEditState(null));
  const studentForm = studentEdit.draft;
  const formConflict = hasStudentEditConflict(studentEdit);
  const [savingStudent, setSavingStudent] = useState(false);
  const [formMessage, setFormMessage] = useState(null);
  const [deletingItemId, setDeletingItemId] = useState("");

  useEffect(() => onSnapshot(
    doc(db, "students", id),
    (snapshot) => {
      const data = snapshot.exists() ? { id: snapshot.id, ...snapshot.data() } : null;
      setStudent(data);
      setStudentEdit((current) => reconcileStudentEdit(current, data));
      setLoading(false);
    },
    (loadError) => {
      console.error("Gagal memuat profil siswa:", loadError);
      setError("Profil siswa gagal dimuat atau tidak dapat diakses.");
      setLoading(false);
    }
  ), [id]);

  useEffect(() => {
    if (!isGuruBK) return undefined;
    const unsubscribeCases = onSnapshot(
      query(collection(db, "cases"), where("studentId", "==", id)),
      (snapshot) => setCases(snapshot.docs.map((item) => ({ id: item.id, ...item.data() }))),
      (caseError) => console.error("Gagal memuat riwayat kasus:", caseError)
    );
    const unsubscribeSessions = onSnapshot(
      query(collection(db, "counseling_sessions"), where("studentId", "==", id)),
      (snapshot) => setSessions(snapshot.docs.map((item) => ({ id: item.id, ...item.data() }))),
      (sessionError) => console.error("Gagal memuat riwayat konseling:", sessionError)
    );
    const unsubscribeAssessments = student?.nisn ? onSnapshot(
      collection(db, "assessment_rooms"),
      async (snapshot) => {
        const results = await Promise.all(snapshot.docs.map(async (roomDocument) => {
          const responseSnapshot = await getDoc(doc(db, "assessment_rooms", roomDocument.id, "responses", student.nisn));
          if (!responseSnapshot.exists()) return null;
          const room = roomDocument.data();
          const data = responseSnapshot.data();
          data.jawaban = decodeAnswers(room.questions, data.jawaban, room.answerConfig?.type);
          const participant = room.participants?.find((p) => p.nisn === data.nisn);
          if (!participant || participant.nama?.trim().toLowerCase() !== data.namaSiswa?.trim().toLowerCase() || participant.kelas?.trim().toLowerCase() !== data.kelas?.trim().toLowerCase() || !isValidResponse(room.questions, data.jawaban, room.answerConfig?.type)) return null;
          const isSociometry = room.answerConfig?.type === "peer_nomination";
          return {
            id: responseSnapshot.id,
            roomId: roomDocument.id,
            judul: room.judul ?? "Asesmen BK",
            answerType: room.answerConfig?.type ?? "yes_no",
            dibuatPadaRoom: room.dibuatPada,
            ...data,
            analysis: isSociometry ? null : analyzeAssessment(room.questions ?? [], data.jawaban ?? [], room.answerConfig?.type ?? "yes_no"),
          };
        }));
        setAssessments(results.filter(Boolean).sort((a, b) => timestampValue(b.dibuatPada || b.dibuatPadaRoom) - timestampValue(a.dibuatPada || a.dibuatPadaRoom)));
      },
      (assessmentError) => console.error("Gagal memuat riwayat asesmen:", assessmentError)
    ) : () => {};
    return () => { unsubscribeCases(); unsubscribeSessions(); unsubscribeAssessments(); };
  }, [id, isGuruBK, student?.nisn]);

  const sortedCases = useMemo(() => [...cases].sort((a, b) => timestampValue(b.tanggal || b.dibuatPada) - timestampValue(a.tanggal || a.dibuatPada)), [cases]);
  const sortedSessions = useMemo(() => [...sessions].sort((a, b) => timestampValue(b.tanggal || b.dibuatPada) - timestampValue(a.tanggal || a.dibuatPada)), [sessions]);

  function editStudentField(field, value) {
    setStudentEdit((current) => ({ ...current, draft: { ...current.draft, [field]: value } }));
    setFormMessage(null);
  }

  function reloadStudentForm() {
    if (!window.confirm("Muat data terbaru? Perubahan yang belum disimpan akan hilang.")) return;
    setStudentEdit((current) => newStudentEditState(current.latest));
    setFormMessage(null);
  }

  async function saveStudentData(event) {
    event.preventDefault();
    if (!studentEdit.baseline || formConflict) {
      setFormMessage({ type: "error", text: "Data siswa berubah saat formulir terbuka. Muat data terbaru sebelum menyimpan." });
      return;
    }
    const payload = buildStudentEditPayload(studentForm);
    if (!payload.nama) {
      setFormMessage({ type: "error", text: "Nama siswa tidak boleh kosong." });
      return;
    }
    const errors = validateStudentEdit(payload);
    if (errors.length > 0) {
      setFormMessage({ type: "error", text: errors.join(" ") });
      return;
    }
    setSavingStudent(true); setFormMessage(null);
    try {
      // updateStudentContact menambahkan jejak audit (dataKontakDiperbaruiPada/Oleh)
      // yang diwajibkan firestore.rules, sehingga Wali Kelas pun dapat menyimpan.
      const baseline = studentEdit.baseline;
      await updateStudentContact(student.id, payload, baseline, baseline);
      setStudentEdit((current) => {
        const savedSnapshot = { ...baseline, ...payload };
        if (!sameStudentEditVersion(current.latest, baseline) && !sameStudentEditVersion(current.latest, savedSnapshot)) return current;
        return newStudentEditState({ ...current.latest, ...payload });
      });
      setFormMessage({ type: "success", text: "Data siswa dan kontak berhasil diperbarui." });
    } catch (saveError) {
      console.error("Gagal memperbarui data siswa:", saveError);
      if (saveError.code === "stale-student-edit") {
        if (saveError.latestStudent) setStudentEdit((current) => reconcileStudentEdit(current, saveError.latestStudent));
        setFormMessage({ type: "error", text: "Data siswa berubah sebelum penyimpanan selesai. Muat data terbaru untuk melanjutkan." });
      } else {
        setFormMessage({ type: "error", text: "Data siswa gagal diperbarui. Periksa hak akses atau koneksi." });
      }
    } finally { setSavingStudent(false); }
  }

  async function handleDeleteAssessment(item) {
    if (!window.confirm(`Hapus hasil asesmen "${item.judul}" untuk siswa ini?`)) return;
    setDeletingItemId(item.id);
    try {
      await deleteDoc(doc(db, "assessment_rooms", item.roomId, "responses", item.id));
    } catch (err) {
      console.error("Gagal menghapus hasil asesmen:", err);
      alert("Gagal menghapus hasil asesmen.");
    } finally { setDeletingItemId(""); }
  }

  async function handleDeleteCase(caseItem) {
    if (!window.confirm(`Hapus catatan kasus "${caseItem.kategori}"? Poin pelanggaran (+${caseItem.poin}) akan dikurangi dari siswa.`)) return;
    setDeletingItemId(caseItem.id);
    try {
      await deleteCase(caseItem);
    } catch (err) {
      console.error("Gagal menghapus catatan kasus:", err);
      alert("Gagal menghapus catatan kasus.");
    } finally { setDeletingItemId(""); }
  }

  async function handleDeleteSession(sessionId) {
    if (!window.confirm("Hapus sesi konseling ini?")) return;
    setDeletingItemId(sessionId);
    try {
      await deleteCounselingSession(sessionId);
    } catch (err) {
      console.error("Gagal menghapus sesi konseling:", err);
      alert("Gagal menghapus sesi konseling.");
    } finally { setDeletingItemId(""); }
  }

  if (loading) return <div className="flex justify-center py-20"><Spinner /></div>;
  if (error || !student) return <EmptyState icon={UserRound} title="Profil siswa tidak ditemukan" description={error || "Data siswa mungkin telah dihapus."} action={<Button onClick={() => navigate("/siswa")}><ArrowLeft size={16} /> Kembali</Button>} />;

  return <div>
    <PageHeader eyebrow="Data Siswa" title={student.nama} description={`${student.kelas || "Tanpa kelas"} · ${student.nisn || "Tanpa NISN"}`} actions={<><Button variant="ghost" onClick={() => navigate("/siswa")}><ArrowLeft size={16} /> Kembali</Button>{isGuruBK && isActiveStudent(student) && <><Button as={Link} to={`/konseling/sesi/baru?student=${student.id}`} variant="outline"><CalendarHeart size={16} /> Catat Konseling</Button><Button as={Link} to={`/kasus/baru?student=${student.id}`} variant="accent"><FilePlus2 size={16} /> Catat Kasus</Button></>}</>} />

    {isGuruBK && <div className="mb-5 flex flex-wrap gap-2"><Button as={Link} to={`/surat/baru?student=${student.id}`} variant="accent"><FilePlus2 size={16} /> Buat Surat</Button><Button as={Link} to={`/surat?student=${student.id}`} variant="outline">Riwayat Surat</Button></div>}
    <div className="mb-6 grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-5">
      <Card className="p-3 sm:p-4"><div className="flex flex-col items-start gap-1 sm:flex-row sm:items-center sm:gap-3"><div className="hidden h-10 w-10 items-center justify-center sm:flex rounded-xl bg-navy-950 text-cream-100"><UserRound size={18} /></div><div><p className="break-all font-semibold text-ink-900">{student.nisn || "—"}</p><p className="text-xs text-ink-500">NISN / nomor induk</p></div></div></Card>
      <Card className="p-3 sm:p-4"><div className="flex flex-col items-start gap-1 sm:flex-row sm:items-center sm:gap-3"><div className="hidden h-10 w-10 items-center justify-center sm:flex rounded-xl bg-navy-50 text-navy-700"><GraduationCap size={18} /></div><div><p className="font-semibold text-ink-900">{student.kelas || "—"}</p><p className="text-xs text-ink-500">Kelas siswa</p></div></div></Card>
      <Card className="p-3 sm:p-4"><div className="flex flex-col items-start gap-1 sm:flex-row sm:items-center sm:gap-3"><div className="hidden h-10 w-10 items-center justify-center sm:flex rounded-xl bg-red-100 text-red-600"><ShieldAlert size={18} /></div><div><p className="font-display text-xl font-bold text-ink-900">{student.poinPelanggaran ?? 0}</p><p className="text-xs text-ink-500">Poin pelanggaran</p></div></div></Card>
      <Card className="p-3 sm:p-4"><div className="flex flex-col items-start gap-1 sm:flex-row sm:items-center sm:gap-3"><div className="hidden h-10 w-10 items-center justify-center sm:flex rounded-xl bg-amber-100 text-amber-700"><CalendarHeart size={18} /></div><div><p className="font-display text-xl font-bold text-ink-900">{isGuruBK ? sessions.length : "—"}</p><p className="text-xs text-ink-500">Sesi konseling</p></div></div></Card>
      <Card className="col-span-2 p-3 sm:p-4 lg:col-span-1"><div className="flex flex-col items-start gap-1 sm:flex-row sm:items-center sm:gap-3"><div className="hidden h-10 w-10 items-center justify-center sm:flex rounded-xl bg-green-100 text-green-600"><ClipboardCheck size={18} /></div><div><p className="font-display text-xl font-bold text-ink-900">{isGuruBK ? assessments.length : "—"}</p><p className="text-xs text-ink-500">Hasil asesmen</p></div></div></Card>
    </div>

    <Card className="mb-5 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-bold">Riwayat Kelas & Tahun Ajaran</h2><Badge tone={isActiveStudent(student) ? 'green' : 'neutral'}>{isActiveStudent(student) ? 'Aktif' : student.status === 'lulus' ? `Alumni · Lulus ${student.tahunLulus || ''}` : student.status}</Badge></div>
      <p className="mt-2 text-xs text-ink-500">Poin pelanggaran terakumulasi hingga lulus dan tetap tersimpan dalam arsip alumni.</p>
      {Object.entries(student.riwayatKelas || {}).length ? <div className="mt-3 space-y-2">{Object.entries(student.riwayatKelas).sort(([a], [b]) => a.localeCompare(b)).map(([year, record]) => <div key={year} className="flex justify-between gap-3 border-t border-ink-100 pt-2 text-sm"><span>{year} · {year === student.tahunAjaran && isActiveStudent(student) ? student.kelas : record.kelas}</span><span>{({ berjalan: 'Berjalan', naik: 'Naik kelas', tinggal: 'Tinggal kelas', lulus: 'Lulus', pindah: 'Pindah', keluar: 'Keluar', pendaftaran: 'Persiapan' })[record.hasil] || record.hasil}</span></div>)}</div> : <p className="mt-3 text-sm text-ink-500">Riwayat akan tercatat saat pergantian tahun ajaran pertama.</p>}
    </Card>

    <StudentLatenessHistory key={`${student.id}-${student.kelas}-${isGuruBK}`} student={student} isGuruBK={isGuruBK} />

    <Card className="mb-5 overflow-hidden border-t-4 border-t-amber-500">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink-100 px-5 py-4"><div className="flex items-center gap-3"><div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-700"><UserRound size={18} /></div><div><h2 className="font-display font-bold text-ink-900">Edit Data Identitas & Kontak Siswa</h2><p className="text-xs text-ink-500">Dapat diperbarui oleh Guru BK atau wali kelas untuk mengoreksi data.</p>{student.dataKontakDiperbaruiPada && <p className="mt-1 text-xs text-ink-500">Terakhir diperbarui {formatDate(student.dataKontakDiperbaruiPada)}{student.dataKontakDiperbaruiOleh ? ` oleh ${student.dataKontakDiperbaruiOleh === profile?.id ? (profile?.nama || "Anda") : "pengguna lain"}` : ""}.</p>}</div></div><Badge tone={student.nama && student.kelas && student.nisn ? "green" : "amber"}>{student.nama && student.kelas && student.nisn ? "Identitas lengkap" : "Perlu dilengkapi"}</Badge></div>
      <form onSubmit={saveStudentData} className="p-5">
        <fieldset disabled={savingStudent} className="grid gap-4 md:grid-cols-2">
          <Input label="Nama lengkap siswa" value={studentForm.nama} onChange={(e) => editStudentField("nama", e.target.value)} required />
          <Input label="NISN / Nomor Induk" value={studentForm.nisn} onChange={(e) => editStudentField("nisn", e.target.value)} />
          <Input label="Kelas" disabled={!isActiveStudent(student) && student.status !== "pendaftaran"} value={studentForm.kelas} onChange={(e) => editStudentField("kelas", e.target.value)} required />
          <Select label="Jenis Kelamin" value={studentForm.jenisKelamin} onChange={(e) => editStudentField("jenisKelamin", e.target.value)}>
            <option value="">— Pilih —</option>
            <option value="L">Laki-laki (L)</option>
            <option value="P">Perempuan (P)</option>
          </Select>
          <Input label="Nomor telepon siswa" type="tel" inputMode="tel" maxLength="20" value={studentForm.nomorTeleponSiswa} onChange={(e) => editStudentField("nomorTeleponSiswa", e.target.value)} placeholder="Contoh: 081234567890" hint="Kosongkan jika siswa belum memiliki telepon." />
          <Input label="Nama orang tua / wali" maxLength="150" value={studentForm.namaOrangTua} onChange={(e) => editStudentField("namaOrangTua", e.target.value)} placeholder="Nama lengkap orang tua atau wali" />
          <Select label="Hubungan dengan siswa" value={studentForm.hubunganOrangTua} onChange={(e) => editStudentField("hubunganOrangTua", e.target.value)}>
            <option>Orang tua</option><option>Ayah</option><option>Ibu</option><option>Wali</option><option>Saudara</option>
          </Select>
          <Input label="Nomor telepon orang tua / wali" type="tel" inputMode="tel" maxLength="20" value={studentForm.nomorTeleponOrangTua} onChange={(e) => editStudentField("nomorTeleponOrangTua", e.target.value)} placeholder="Contoh: 081234567890" />
        </fieldset>
        {formConflict && <div role="alert" className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-ink-700"><p className="font-semibold text-amber-700">Data siswa berubah saat formulir ini dibuka.</p><p className="mt-1">Isian Anda tetap tersimpan di halaman ini, tetapi tidak dapat disimpan sampai data terbaru dimuat. Memuat ulang data akan mengganti isian yang belum disimpan.</p><Button type="button" variant="outline" size="sm" className="mt-3" onClick={reloadStudentForm} disabled={savingStudent}>Muat data terbaru</Button></div>}
        {formMessage && <div role="alert" className={`mt-4 flex items-center gap-2 rounded-xl px-3 py-2 text-sm ${formMessage.type === "success" ? "bg-green-50 text-green-700" : "bg-red-50 text-red-700"}`}>{formMessage.type === "success" && <CheckCircle2 size={16} />}<span>{formMessage.text}</span></div>}
        <div className="mt-4 flex justify-end"><Button type="submit" variant="accent" disabled={savingStudent || formConflict}>{savingStudent ? <Spinner className="h-4 w-4" /> : <Save size={16} />} Simpan perubahan data</Button></div>
      </form>
    </Card>

    {!isGuruBK ? (
      <Card>
        <EmptyState
          icon={ShieldAlert}
          title="Riwayat bersifat rahasia"
          description="Detail kasus dan konseling hanya dapat diakses oleh Guru BK. Wali kelas tetap dapat melihat ringkasan poin siswa."
        />
      </Card>
    ) : (
      <>
        <Card className="mb-5 overflow-hidden">
          <div className="flex items-center justify-between border-b border-ink-100 px-5 py-4">
            <div>
              <h2 className="font-display font-bold text-ink-900">Riwayat Asesmen</h2>
              <p className="text-xs text-ink-500">Hasil AKPD dan sosiometri yang terhubung langsung ke siswa.</p>
            </div>
            <Badge tone="green">{assessments.length} hasil</Badge>
          </div>
          {assessments.length === 0 ? (
            <EmptyState
              icon={ClipboardCheck}
              title="Belum ada hasil asesmen"
              description="Hasil akan tampil setelah siswa mengirim respons dari room asesmen."
            />
          ) : (
            <div className="grid gap-3 p-5 md:grid-cols-2 xl:grid-cols-3">
              {assessments.map((item) => (
                <div
                  key={`${item.roomId}-${item.id}`}
                  className="flex flex-col justify-between rounded-xl border border-ink-100 p-4 hover:border-navy-200 hover:bg-navy-50/50"
                >
                  <Link to={`/asesmen/hasil/${item.roomId}`} className="flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-ink-900">{item.judul}</p>
                        <p className="mt-1 text-[10px] text-ink-500">{formatDate(item.dibuatPada || item.dibuatPadaRoom)}</p>
                      </div>
                      {item.answerType === "peer_nomination" ? (
                        <Badge tone="navy">Sosiometri</Badge>
                      ) : (
                        <Badge tone={item.analysis?.needsAttention ? "red" : item.analysis?.level === "sedang" ? "amber" : "green"}>
                          {item.analysis?.totalPercent ?? 0}%
                        </Badge>
                      )}
                    </div>
                    {item.answerType === "peer_nomination" ? (
                      <p className="mt-3 text-xs leading-relaxed text-ink-500">
                        Respons tercatat. Buka hasil kelas untuk melihat posisi siswa pada tabulasi dan sosiogram.
                      </p>
                    ) : (
                      <div>
                        <p className="mt-2 text-xs capitalize text-ink-500">Kategori {item.analysis?.level ?? "belum dianalisis"}</p>
                        <div className="mt-3 flex flex-wrap gap-1">
                          {item.analysis?.domainScores?.map((domain) => (
                            <span key={domain.domain} className="rounded-md bg-ink-100 px-2 py-1 text-[10px]">
                              {domain.label} {domain.percent}%
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </Link>
                  <div className="mt-3 flex items-center justify-end border-t border-ink-100 pt-2">
                    <button
                      type="button"
                      onClick={() => handleDeleteAssessment(item)}
                      disabled={deletingItemId === item.id}
                      className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-ink-400 hover:bg-red-50 hover:text-red-600"
                    >
                      {deletingItemId === item.id ? <Spinner className="h-3 w-3" /> : <Trash2 size={14} />} Hapus respons
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
        <div className="grid gap-5 xl:grid-cols-[1.15fr_0.85fr]">
          <Card className="overflow-hidden">
            <div className="flex items-center justify-between border-b border-ink-100 px-5 py-4">
              <div>
                <h2 className="font-display font-bold text-ink-900">Riwayat Kasus</h2>
                <p className="text-xs text-ink-500">Semua catatan kasus yang terhubung ke siswa ini.</p>
              </div>
              <Badge tone={sortedCases.length ? "red" : "neutral"}>{sortedCases.length} catatan</Badge>
            </div>
            {sortedCases.length === 0 ? (
              <EmptyState
                icon={ShieldAlert}
                title="Belum ada catatan kasus"
                description="Siswa ini belum memiliki kasus pelanggaran yang tercatat."
                action={
                  <Button as={Link} to={`/kasus/baru?student=${student.id}`} variant="outline">
                    <FilePlus2 size={16} /> Catat Kasus
                  </Button>
                }
              />
            ) : (
              <div className="divide-y divide-ink-100">
                {sortedCases.map((item) => (
                  <div key={item.id} className="p-5">
                    <div className="mb-2 flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="font-semibold text-ink-900">{item.kategori}</p>
                        <p className="text-xs text-ink-500">
                          {formatDate(item.tanggal)}
                          {item.lokasi ? ` · ${item.lokasi}` : ""}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {item.telahMenulisSuratPernyataan && (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-green-100 px-2.5 py-1 text-xs font-semibold text-green-700">
                            <FileCheck2 size={14} /> Surat pernyataan
                          </span>
                        )}
                        <Badge tone="red">+{item.poin} poin</Badge>
                        <button
                          type="button"
                          onClick={() => handleDeleteCase(item)}
                          disabled={deletingItemId === item.id}
                          aria-label="Hapus kasus"
                          className="rounded-lg p-1.5 text-ink-400 hover:bg-red-50 hover:text-red-600"
                        >
                          {deletingItemId === item.id ? <Spinner className="h-4 w-4" /> : <Trash2 size={16} />}
                        </button>
                      </div>
                    </div>
                    {item.kronologi && <p className="text-sm leading-relaxed text-ink-700">{item.kronologi}</p>}
                    {item.tindakLanjut && (
                      <div className="mt-3 rounded-lg bg-navy-50 px-3 py-2 text-xs text-navy-800">
                        <span className="font-bold">Tindak lanjut:</span> {item.tindakLanjut}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>
          <Card className="overflow-hidden">
            <div className="flex items-center justify-between border-b border-ink-100 px-5 py-4">
              <div>
                <h2 className="font-display font-bold text-ink-900">Riwayat Konseling</h2>
                <p className="text-xs text-ink-500">Sesi konseling menggunakan relasi siswa yang sama.</p>
              </div>
              <Badge tone="amber">{sortedSessions.length} sesi</Badge>
            </div>
            {sortedSessions.length === 0 ? (
              <EmptyState
                icon={CalendarHeart}
                title="Belum ada sesi konseling"
                description="Saat modul konseling digunakan, sesi siswa akan tampil otomatis di sini."
              />
            ) : (
              <div className="divide-y divide-ink-100">
                {sortedSessions.map((item) => (
                  <div key={item.id} className="p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-semibold text-ink-900">{item.jenisLayanan || "Sesi konseling"}</p>
                        <p className="text-xs text-ink-500">
                          {formatDate(item.tanggal || item.dibuatPada)}
                          {item.waktu ? ` · ${item.waktu} WITA` : ""}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge tone="navy">{item.status || "Tercatat"}</Badge>
                        <button
                          type="button"
                          onClick={() => handleDeleteSession(item.id)}
                          disabled={deletingItemId === item.id}
                          aria-label="Hapus konseling"
                          className="rounded-lg p-1.5 text-ink-400 hover:bg-red-50 hover:text-red-600"
                        >
                          {deletingItemId === item.id ? <Spinner className="h-4 w-4" /> : <Trash2 size={16} />}
                        </button>
                      </div>
                    </div>
                    {item.topik && <p className="mt-2 text-sm font-semibold text-ink-800">{item.topik}</p>}
                    {item.catatanDetail && (
                      <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-ink-700">{item.catatanDetail}</p>
                    )}
                    {item.rencanaTindakLanjut && (
                      <div className="mt-3 rounded-lg bg-navy-50 px-3 py-2 text-xs text-navy-800">
                        <span className="font-bold">Rencana tindak lanjut:</span> {item.rencanaTindakLanjut}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </>
    )}
  </div>;
}
