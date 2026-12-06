import { isActiveStudent } from "../../lib/studentStatus";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { collection, query, where, onSnapshot } from "firebase/firestore";
import { db } from "../../lib/firebase";
import { useAuth } from "../../contexts/auth-context";
import { localDate } from "../../lib/dates";
import { Card, Badge, PageHeader, EmptyState, Button } from "../../components/ui/ui";
import { CalendarHeart, ShieldAlert, Radio, ArrowRight, Users, School, ClipboardCheck, FileWarning, Clock3 } from "lucide-react";

export function Dashboard() {
  const { profile, isGuruBK } = useAuth();
  const [sessionsToday, setSessionsToday] = useState([]);
  const [flaggedStudents, setFlaggedStudents] = useState([]);
  const [activeRooms, setActiveRooms] = useState([]);
  const [pendingReports, setPendingReports] = useState([]);
  const [lateToday, setLateToday] = useState([]);

  useEffect(() => {
    if (!isGuruBK) {
      return;
    }
    const unsubSessions = onSnapshot(
      query(
        collection(db, "counseling_sessions"),
        where("tanggal", "==", localDate())
      ),
      (snap) => setSessionsToday(snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => String(a.waktu || "").localeCompare(String(b.waktu || "")))),
      (err) => console.error("Gagal memuat jadwal:", err)
    );

    const unsubFlagged = onSnapshot(
      query(collection(db, "students"), where("ditandai", "==", true)),
      (snap) => setFlaggedStudents(snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter(isActiveStudent).slice(0, 8)),
      (err) => console.error("Gagal memuat siswa ditandai:", err)
    );

    const unsubRooms = onSnapshot(
      query(collection(db, "assessment_rooms"), where("status", "==", "terbuka")),
      (snap) => setActiveRooms(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      (err) => console.error("Gagal memuat room aktif:", err)
    );

    const unsubReports = onSnapshot(
      query(collection(db, "violation_reports"), where("status", "==", "dikirim")),
      (snap) => {
        const reports = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        reports.sort((a, b) => (b.dibuatPada?.toMillis?.() || 0) - (a.dibuatPada?.toMillis?.() || 0));
        setPendingReports(reports);
      },
      (err) => console.error("Gagal memuat laporan wali kelas:", err)
    );

    const unsubLate = onSnapshot(
      query(collection(db, "lateness_records"), where("tanggal", "==", localDate())),
      (snap) => {
        const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        rows.sort((a, b) => String(b.waktu || "").localeCompare(String(a.waktu || "")));
        setLateToday(rows);
      },
      (err) => console.error("Gagal memuat keterlambatan hari ini:", err)
    );

    return () => {
      unsubSessions();
      unsubFlagged();
      unsubRooms();
      unsubReports();
      unsubLate();
    };
  }, [isGuruBK]);

  return (
    <div>
      <PageHeader
        eyebrow="Dashboard"
        title={`Halo, ${profile?.nama?.split(" ")[0] ?? ""}`}
        description={
          isGuruBK
            ? "Ringkasan aktivitas BK hari ini."
            : `Ringkasan siswa di kelas ${profile?.kelasAmpu ?? "-"}.`
        }
      />

      {!isGuruBK ? (
        <WaliKelasDashboard />
      ) : (
        <div>
          {pendingReports.length > 0 && (
            <Card className="mb-5 overflow-hidden border-l-4 border-l-amber-500 bg-amber-50/70">
              <div className="flex flex-wrap items-center justify-between gap-4 p-5">
                <div className="flex min-w-0 items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-100 text-amber-700"><FileWarning size={19} /></div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2"><h2 className="font-display font-bold text-ink-900">Laporan wali kelas menunggu tindak lanjut</h2><Badge tone="amber">{pendingReports.length} laporan</Badge></div>
                    <p className="mt-1 text-sm text-ink-600">Terbaru: <strong>{pendingReports[0].namaSiswa}</strong> · {pendingReports[0].kelas} · {pendingReports[0].kategori}{pendingReports[0].namaPelapor ? ` · oleh ${pendingReports[0].namaPelapor}` : ""}</p>
                  </div>
                </div>
                <Button as={Link} to="/laporan-pelanggaran" variant="accent">Periksa laporan <ArrowRight size={16} /></Button>
              </div>
            </Card>
          )}
          <div className="grid gap-5 md:grid-cols-2">
          {/* Jadwal konseling hari ini */}
          <Card className="p-5 md:col-span-2">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-navy-50 text-navy-700 flex items-center justify-center">
                  <CalendarHeart size={18} />
                </div>
                <h3 className="font-display font-semibold text-ink-900">
                  Jadwal Konseling Hari Ini
                </h3>
              </div>
              <Badge tone="navy">{sessionsToday.length} sesi</Badge>
            </div>

            {sessionsToday.length === 0 ? (
              <EmptyState
                icon={CalendarHeart}
                title="Belum ada sesi hari ini"
                description="Jadwal konseling yang dibuat untuk hari ini akan muncul di sini."
              />
            ) : (
              <ul className="divide-y divide-ink-100">
                {sessionsToday.map((s) => (
                  <li key={s.id} className="py-3 flex items-center justify-between">
                    <div>
                      <p className="text-sm font-semibold text-ink-900">{s.namaSiswa}</p>
                      <p className="text-xs text-ink-500">
                        {s.kelas} · {s.waktu || "—"}
                      </p>
                    </div>
                    <Badge tone="amber">{s.status ?? "Terjadwal"}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {/* Keterlambatan hari ini */}
          <Card className="p-5">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center">
                  <Clock3 size={18} />
                </div>
                <h3 className="font-display font-semibold text-ink-900">Keterlambatan Hari Ini</h3>
              </div>
              <Badge tone={lateToday.length >= 3 ? "red" : lateToday.length > 0 ? "amber" : "green"}>{lateToday.length} siswa</Badge>
            </div>
            {lateToday.length === 0 ? (
              <p className="text-sm text-ink-500 py-6 text-center">
                Tidak ada keterlambatan hari ini.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {lateToday.slice(0, 6).map((item) => (
                  <li key={item.id}>
                    <Link
                      to={`/siswa/${item.studentId}`}
                      className="flex items-center justify-between px-3 py-2 rounded-lg hover:bg-ink-100 transition-colors"
                    >
                      <div>
                        <span className="text-sm font-medium text-ink-900">{item.namaSiswa}</span>
                        <span className="ml-2 text-xs text-ink-500">{item.kelas}</span>
                      </div>
                      <span className="font-mono text-xs text-amber-700 font-semibold">{item.waktu}</span>
                    </Link>
                  </li>
                ))}
                {lateToday.length > 6 && (
                  <li>
                    <Link to="/keterlambatan" className="block px-3 py-2 text-center text-xs font-semibold text-navy-700 hover:underline">
                      +{lateToday.length - 6} lainnya · lihat semua
                    </Link>
                  </li>
                )}
              </ul>
            )}
          </Card>

          {/* Siswa perlu perhatian */}
          <Card className="p-5">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-red-100 text-red-600 flex items-center justify-center">
                  <ShieldAlert size={18} />
                </div>
                <h3 className="font-display font-semibold text-ink-900">Perlu Perhatian</h3>
              </div>
            </div>
            {flaggedStudents.length === 0 ? (
              <p className="text-sm text-ink-500 py-6 text-center">
                Belum ada siswa yang ditandai.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {flaggedStudents.map((s) => (
                  <li key={s.id}>
                    <Link
                      to={`/siswa/${s.id}`}
                      className="flex items-center justify-between px-3 py-2 rounded-lg hover:bg-ink-100 transition-colors"
                    >
                      <span className="text-sm font-medium text-ink-900">{s.nama}</span>
                      <span className="text-xs text-ink-500">{s.kelas}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {/* Room asesmen aktif */}
          <Card className="p-5">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center">
                  <Radio size={18} />
                </div>
                <h3 className="font-display font-semibold text-ink-900">Room Asesmen Aktif</h3>
              </div>
            </div>
            {activeRooms.length === 0 ? (
              <p className="text-sm text-ink-500 py-6 text-center">
                Tidak ada room yang sedang berjalan.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {activeRooms.map((r) => (
                  <li key={r.id}>
                    <Link
                      to={`/asesmen/room/${r.id}`}
                      className="flex items-center justify-between px-3 py-2 rounded-lg hover:bg-ink-100 transition-colors"
                    >
                      <span className="text-sm font-medium text-ink-900">{r.kelas}</span>
                      <span className="font-mono text-xs text-navy-700 font-semibold">
                        {r.kodeRoom}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          </div>
        </div>
      )}
    </div>
  );
}

function WaliKelasDashboard() {
  const { profile } = useAuth();
  const [students, setStudents] = useState([]);
  const [summaries, setSummaries] = useState([]);
  const [lateToday, setLateToday] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    if (!profile?.kelasAmpu) {
      setLoading(false);
      return undefined;
    }
    setLoading(true);
    const unsubStudents = onSnapshot(
      query(collection(db, "students"), where("kelas", "==", profile.kelasAmpu)),
      (snapshot) => {
        setStudents(snapshot.docs.map((item) => ({ id: item.id, ...item.data() })).filter(isActiveStudent).sort((a, b) => (a.nama || "").localeCompare(b.nama || "", "id")));
        setLoading(false);
      },
      (error) => {
        console.error("Gagal memuat dashboard wali kelas:", error);
        setLoadError("Ringkasan kelas gagal dimuat. Periksa koneksi dan kelas ampu akun.");
        setLoading(false);
      }
    );
    const unsubSummaries = onSnapshot(
      query(collection(db, "counseling_session_summaries"), where("kelas", "==", profile.kelasAmpu)),
      (snapshot) => setSummaries(snapshot.docs.map((item) => ({ id: item.id, ...item.data() }))),
      (error) => console.error("Gagal memuat ringkasan tindak lanjut:", error)
    );
    const unsubLate = onSnapshot(
      query(collection(db, "lateness_records"), where("kelas", "==", profile.kelasAmpu), where("tanggal", "==", localDate())),
      (snapshot) => {
        const rows = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
        rows.sort((a, b) => String(b.waktu || "").localeCompare(String(a.waktu || "")));
        setLateToday(rows);
      },
      (error) => console.error("Gagal memuat keterlambatan hari ini:", error)
    );
    return () => { unsubStudents(); unsubSummaries(); unsubLate(); };
  }, [profile?.kelasAmpu]);

  if (!profile?.kelasAmpu) return <Card><EmptyState icon={School} title="Kelas ampu belum ditentukan" description="Minta Guru BK menghubungkan akun ini dengan satu kelas melalui menu Akun Wali Kelas." /></Card>;
  if (loading) return <Card className="flex justify-center py-20"><div className="h-6 w-6 animate-spin rounded-full border-2 border-ink-200 border-t-navy-700" /></Card>;
  if (loadError) return <Card><EmptyState icon={ShieldAlert} title="Data belum dapat ditampilkan" description={loadError} /></Card>;

  const flagged = students.filter((item) => item.ditandai || Number(item.poinPelanggaran || 0) > 0);
  const openFollowUps = summaries.filter((item) => !["selesai", "ditutup"].includes(String(item.status || "").toLowerCase()));

  return <div className="space-y-5">
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      <MetricCard icon={Users} tone="navy" value={students.length} label="Siswa dalam kelas" />
      <MetricCard icon={ShieldAlert} tone="red" value={flagged.length} label="Perlu perhatian" />
      <MetricCard icon={Clock3} tone="amber" value={lateToday.length} label="Terlambat hari ini" />
      <MetricCard icon={ClipboardCheck} tone="green" value={openFollowUps.length} label="Tindak lanjut aktif" />
    </div>

    <div className="grid gap-5 xl:grid-cols-[1.15fr_0.85fr]">
      <Card className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-ink-100 px-5 py-4"><div><h2 className="font-display font-bold text-ink-900">Keterlambatan hari ini</h2><p className="text-xs text-ink-500">Siswa kelas {profile.kelasAmpu} yang tercatat terlambat.</p></div><Badge tone={lateToday.length >= 3 ? "red" : lateToday.length > 0 ? "amber" : "green"}>{lateToday.length} siswa</Badge></div>
        {lateToday.length === 0 ? <EmptyState icon={Clock3} title="Tidak ada keterlambatan" description="Siswa kelas Anda yang terlambat hari ini akan tampil di sini." /> : <div className="divide-y divide-ink-100">{lateToday.map((item) => <Link key={item.id} to={`/siswa/${item.studentId}`} className="flex items-center justify-between gap-3 px-5 py-4 transition-colors hover:bg-amber-50/50"><div><p className="font-semibold text-ink-900">{item.namaSiswa}</p><p className="mt-0.5 text-xs text-ink-500">Tiba pukul {item.waktu}{item.keterangan ? ` · ${item.keterangan}` : ""}</p></div><Badge tone="amber">{item.waktu}</Badge></Link>)}</div>}
        {lateToday.length > 0 && <div className="border-t border-ink-100 p-4"><Button as={Link} to="/keterlambatan" variant="outline" size="sm" className="w-full">Kelola keterlambatan <ArrowRight size={15} /></Button></div>}
      </Card>

      <Card className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-ink-100 px-5 py-4"><div><h2 className="font-display font-bold text-ink-900">Siswa perlu perhatian</h2><p className="text-xs text-ink-500">Indikator ringkas untuk menentukan langkah pemantauan.</p></div><Badge tone={flagged.length ? "red" : "green"}>{flagged.length} siswa</Badge></div>
        {flagged.length === 0 ? <EmptyState icon={ShieldAlert} title="Belum ada indikator perhatian" description="Saat Guru BK menandai siswa atau ada poin tercatat, siswa akan muncul di sini." /> : <div className="divide-y divide-ink-100">{flagged.slice(0, 10).map((student) => <Link key={student.id} to={`/siswa/${student.id}`} className="flex items-center justify-between gap-3 px-5 py-4 transition-colors hover:bg-amber-50/50"><div><p className="font-semibold text-ink-900">{student.nama}</p><p className="mt-0.5 text-xs text-ink-500">Pantau kondisi dan koordinasikan tindak lanjut dengan Guru BK.</p></div><div className="flex shrink-0 items-center gap-2"><Badge tone="red">{student.poinPelanggaran || 0} poin</Badge><ArrowRight size={16} className="text-ink-300" /></div></Link>)}</div>}
      </Card>

      <Card className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-ink-100 px-5 py-4"><div><h2 className="font-display font-bold text-ink-900">Tindak lanjut dari Guru BK</h2><p className="text-xs text-ink-500">Hanya rekomendasi yang aman dibagikan.</p></div><Badge tone="amber">{openFollowUps.length} aktif</Badge></div>
        {openFollowUps.length === 0 ? <EmptyState icon={CalendarHeart} title="Belum ada tugas tindak lanjut" description="Rekomendasi Guru BK untuk wali kelas akan tampil di bagian ini tanpa membuka isi konseling." /> : <div className="divide-y divide-ink-100">{openFollowUps.slice(0, 8).map((item) => <div key={item.id} className="p-5"><div className="flex items-start justify-between gap-3"><div><p className="font-semibold text-ink-900">{item.namaSiswa || "Siswa"}</p><p className="mt-1 text-sm leading-relaxed text-ink-600">{item.rekomendasiWaliKelas || item.tindakLanjut || "Koordinasikan pemantauan dengan Guru BK."}</p></div><Badge tone="navy">{item.status || "Aktif"}</Badge></div>{item.batasWaktu && <p className="mt-2 text-xs text-ink-500">Batas tindak lanjut: {item.batasWaktu}</p>}</div>)}</div>}
      </Card>
    </div>

    <Card className="flex flex-wrap items-center justify-between gap-4 border-l-4 border-l-navy-900 p-5"><div><h3 className="font-semibold text-ink-900">Daftar lengkap kelas {profile.kelasAmpu}</h3><p className="mt-1 text-sm text-ink-500">Buka profil ringkas siswa tanpa menampilkan catatan rahasia BK.</p></div><Button as={Link} to="/siswa" variant="accent">Lihat semua siswa <ArrowRight size={16} /></Button></Card>
  </div>;
}

function MetricCard({ icon: Icon, tone, value, label }) {
  const styles = { navy: "bg-navy-950 text-cream-100", red: "bg-red-100 text-red-600", amber: "bg-amber-100 text-amber-700", green: "bg-green-100 text-green-600" };
  return <Card className="p-3 sm:p-4"><div className="flex items-center gap-3"><div className={`hidden h-10 w-10 items-center justify-center rounded-xl sm:flex ${styles[tone]}`}><Icon size={18} /></div><div><p className="font-display text-2xl font-bold text-ink-900">{value}</p><p className="text-xs text-ink-500">{label}</p></div></div></Card>;
}
