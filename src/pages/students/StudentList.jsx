import { isActiveStudent } from "../../lib/studentStatus";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { collection, onSnapshot, orderBy, query, where } from "firebase/firestore";
import { db } from "../../lib/firebase";
import { deleteStudent } from "../../lib/students";
import { useAuth } from "../../contexts/auth-context";
import { PageHeader, Button, Card, Badge, Select, EmptyState, Spinner } from "../../components/ui/ui";
import { AlertCircle, Search, UserPlus, Upload, Users, School, HeartPulse, Trash2 } from "lucide-react";

export function StudentList() {
  const { isGuruBK, profile } = useAuth();
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [statusFilter, setStatusFilter] = useState("aktif");
  const [search, setSearch] = useState("");
  const [kelasFilter, setKelasFilter] = useState("Semua");
  const [deletingId, setDeletingId] = useState("");
  const [deleteError, setDeleteError] = useState("");

  useEffect(() => {
    if (!isGuruBK && !profile?.kelasAmpu) {
      setStudents([]);
      setLoading(false);
      setLoadError("Akun Wali Kelas belum memiliki kelas ampu.");
      return undefined;
    }

    setLoading(true);
    setLoadError("");
    const studentsQuery = isGuruBK
      ? query(collection(db, "students"), orderBy("nama", "asc"))
      : query(collection(db, "students"), where("kelas", "==", profile.kelasAmpu));

    const unsub = onSnapshot(
      studentsQuery,
      (snap) => {
        const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        rows.sort((a, b) => (a.nama ?? "").localeCompare(b.nama ?? "", "id"));
        setStudents(rows);
        setLoading(false);
      },
      (err) => {
        console.error("Gagal memuat data siswa:", err);
        setLoadError("Data siswa gagal dimuat. Periksa koneksi atau hak akses akun.");
        setLoading(false);
      }
    );
    return unsub;
  }, [isGuruBK, profile?.kelasAmpu]);

  const kelasList = useMemo(() => {
    const set = new Set(students.filter(s => statusFilter === "aktif" ? isActiveStudent(s) : s.status === statusFilter).map((s) => s.kelas).filter(Boolean));
    return ["Semua", ...Array.from(set).sort()];
  }, [students, statusFilter]);

  const filtered = useMemo(() => {
    return students.filter((s) => {
      if (!isGuruBK && !isActiveStudent(s)) return false;
      if (statusFilter === 'aktif' ? !isActiveStudent(s) : (s.status !== statusFilter)) return false;
      // Wali kelas hanya lihat siswa di kelasnya sendiri
      if (!isGuruBK && profile?.kelasAmpu && s.kelas !== profile.kelasAmpu) return false;
      const matchKelas = kelasFilter === "Semua" || s.kelas === kelasFilter;
      const matchSearch =
        !search ||
        s.nama?.toLowerCase().includes(search.toLowerCase()) ||
        s.nisn?.includes(search);
      return matchKelas && matchSearch;
    });
  }, [students, search, kelasFilter, isGuruBK, profile, statusFilter]);

  const flaggedCount = students.filter((student) => isActiveStudent(student) && student.ditandai).length;

  async function handleDelete(student) {
    if (!isGuruBK || deletingId) return;

    const confirmed = window.confirm(
      `Hapus ${student.nama} dari data siswa?\n\nTindakan ini tidak dapat dibatalkan. Riwayat kasus, asesmen, atau konseling yang sudah tersimpan tidak ikut dihapus.`
    );
    if (!confirmed) return;

    setDeletingId(student.id);
    setDeleteError("");
    try {
      await deleteStudent(student.id);
    } catch (error) {
      console.error("Gagal menghapus data siswa:", error);
      setDeleteError(`Data ${student.nama} gagal dihapus. Periksa koneksi atau hak akses akun.`);
    } finally {
      setDeletingId("");
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="Data Siswa"
        title={isGuruBK ? "Semua Siswa" : `Siswa Kelas ${profile?.kelasAmpu ?? "-"}`}
        description={
          isGuruBK
            ? "Kelola data induk siswa — sumber data untuk asesmen, kasus, dan konseling."
            : "Ringkasan siswa di kelas yang kamu ampu. Detail kasus dikelola oleh Guru BK."
        }
        actions={
          isGuruBK && (
            <>
              <Button as={Link} to="/siswa/import" variant="outline">
                <Upload size={16} /> Import
              </Button>
              <Button as={Link} to="/siswa/tambah" variant="accent">
                <UserPlus size={16} /> Tambah Siswa
              </Button>
            </>
          )
        }
      />

      <div className="mb-5 grid grid-cols-3 gap-2 sm:gap-3">
        <Card className="relative overflow-hidden p-3 sm:p-4">
          <div className="absolute right-0 top-0 h-20 w-20 translate-x-6 -translate-y-6 rounded-full bg-navy-50" />
          <div className="relative flex flex-col items-start gap-1 sm:flex-row sm:items-center sm:gap-3">
            <div className="hidden h-10 w-10 items-center justify-center rounded-xl bg-navy-950 text-cream-100 sm:flex"><Users size={18} /></div>
            <div><p className="text-2xl font-display font-bold text-ink-900">{students.filter(isActiveStudent).length}</p><p className="text-xs text-ink-500">Siswa aktif</p></div>
          </div>
        </Card>
        <Card className="p-3 sm:p-4">
          <div className="flex flex-col items-start gap-1 sm:flex-row sm:items-center sm:gap-3">
            <div className="hidden h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-700 sm:flex"><School size={18} /></div>
            <div><p className="text-2xl font-display font-bold text-ink-900">{kelasList.length - 1}</p><p className="text-xs text-ink-500">Rombel terhubung</p></div>
          </div>
        </Card>
        <Card className="p-3 sm:p-4">
          <div className="flex flex-col items-start gap-1 sm:flex-row sm:items-center sm:gap-3">
            <div className="hidden h-10 w-10 items-center justify-center rounded-xl bg-red-100 text-red-600 sm:flex"><HeartPulse size={18} /></div>
            <div><p className="text-2xl font-display font-bold text-ink-900">{flaggedCount}</p><p className="text-xs text-ink-500">Perlu perhatian</p></div>
          </div>
        </Card>
      </div>

      {isGuruBK && <div className="mb-4"><Select label="Status siswa" value={statusFilter} onChange={e => { setStatusFilter(e.target.value); setKelasFilter('Semua'); }}><option value="aktif">Siswa aktif</option><option value="lulus">Alumni</option><option value="pendaftaran">Pendaftaran tahun persiapan</option><option value="pindah">Pindah sekolah</option><option value="keluar">Keluar</option></Select></div>}
      <div className="flex flex-wrap items-center gap-3 mb-4 rounded-2xl border border-ink-100 bg-white/70 p-2.5 shadow-[0_4px_18px_rgba(20,51,94,0.04)] backdrop-blur-sm">
        <div className="relative flex-1 min-w-[200px]">
          <Search
            size={16}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-300"
          />
          <input
            aria-label="Cari siswa berdasarkan nama atau NISN"
            placeholder="Cari nama atau NISN..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="min-h-11 w-full rounded-xl border-0 pl-10 pr-3.5 py-2.5 text-sm bg-transparent outline-none focus:bg-white focus:ring-2 focus:ring-navy-100"
          />
        </div>
        <div className="w-full sm:w-auto">
          <Select
            aria-label="Filter kelas siswa"
            value={kelasFilter}
            onChange={(e) => setKelasFilter(e.target.value)}
            className="min-h-11 w-full sm:w-40"
          >
            {kelasList.map((k) => (
              <option key={k} value={k}>
                {k}
              </option>
            ))}
          </Select>
        </div>
      </div>

      {deleteError && (
        <div role="alert" className="mb-4 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertCircle size={17} className="mt-0.5 shrink-0" />
          <span>{deleteError}</span>
        </div>
      )}

      <Card className="overflow-hidden border-t-4 border-t-navy-950">
        {loading ? (
          <div className="flex justify-center py-16">
            <Spinner />
          </div>
        ) : loadError ? (
          <EmptyState
            icon={Users}
            title="Data siswa tidak dapat dimuat"
            description={loadError}
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={Users}
            title="Belum ada data siswa"
            description={
              isGuruBK
                ? "Import daftar siswa dari Excel/CSV, atau tambahkan satu per satu."
                : "Belum ada siswa yang tercatat di kelas ini."
            }
            action={
              isGuruBK && (
                <Button as={Link} to="/siswa/import" variant="accent">
                  <Upload size={16} /> Import Data Siswa
                </Button>
              )
            }
          />
        ) : (
          <>
          <div className="divide-y divide-ink-100 lg:hidden">
            {filtered.map((s) => (
              <article key={s.id} className="px-4 py-3">
                <div className="flex items-start justify-between gap-3">
                  <Link to={`/siswa/${s.id}`} className="flex min-h-11 min-w-0 flex-1 items-center font-semibold text-ink-900 hover:text-navy-700">{s.nama}</Link>
                  {isGuruBK && <Badge tone={s.poinPelanggaran > 0 ? "red" : "neutral"}>{s.poinPelanggaran ?? 0} poin</Badge>}
                </div>
                <p className="text-xs leading-5 text-ink-500">{s.kelas || "Tanpa kelas"} · {s.nisn || "Tanpa NISN"} · {s.jenisKelamin || "JK belum diisi"}</p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  {!isActiveStudent(s) ? <Badge tone="neutral">{({ lulus: "Alumni", pendaftaran: "Persiapan", pindah: "Pindah", keluar: "Keluar" })[s.status] || s.status}</Badge> : s.ditandai ? <Badge tone="red">Perlu perhatian</Badge> : <Badge tone="green">Aktif</Badge>}
                  <Link to={`/siswa/${s.id}`} className="inline-flex min-h-11 items-center text-xs font-semibold text-navy-700 underline underline-offset-2">Kontak {s.nomorTeleponSiswa && s.nomorTeleponOrangTua ? "lengkap" : "perlu dilengkapi"}</Link>
                </div>
                {isGuruBK && <div className="mt-1 flex items-center gap-4 border-t border-ink-100 pt-1">
                  <Link to={`/surat/baru?student=${s.id}`} className="inline-flex min-h-11 items-center text-sm font-semibold text-navy-700">Buat surat</Link>
                  <button type="button" onClick={() => handleDelete(s)} disabled={Boolean(deletingId)} className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-red-600 disabled:opacity-40" aria-label={`Hapus ${s.nama}`}>
                    {deletingId === s.id ? <Spinner className="h-4 w-4" /> : <Trash2 size={16} />} Hapus
                  </button>
                </div>}
              </article>
            ))}
          </div>
          <div className="hidden overflow-x-auto lg:block">
          <table className="w-full min-w-[680px] text-sm">
            <thead>
              <tr className="border-b border-ink-100 bg-cream-100/60 text-left text-ink-500">
                <th className="text-[11px] uppercase tracking-wider font-bold px-5 py-3.5">Siswa</th>
                <th className="text-[11px] uppercase tracking-wider font-bold px-5 py-3.5">NISN</th>
                <th className="text-[11px] uppercase tracking-wider font-bold px-5 py-3.5">Kelas</th>
                <th className="text-[11px] uppercase tracking-wider font-bold px-5 py-3.5">JK</th>
                {isGuruBK && <th className="text-[11px] uppercase tracking-wider font-bold px-5 py-3.5">Poin</th>}
                <th className="text-[11px] uppercase tracking-wider font-bold px-5 py-3.5">Status</th>
                <th className="text-[11px] uppercase tracking-wider font-bold px-5 py-3.5">Data kontak</th>
                {isGuruBK && <th className="text-right text-[11px] uppercase tracking-wider font-bold px-5 py-3.5">Aksi</th>}
              </tr>
            </thead>
            <tbody>
              {filtered.map((s) => (
                <tr key={s.id} className="group border-b border-ink-100 last:border-0 hover:bg-amber-50/45 transition-colors">
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-navy-50 font-display text-xs font-bold text-navy-700 group-hover:bg-amber-100 group-hover:text-amber-700 transition-colors">
                      {(s.nama ?? "?").slice(0, 2).toUpperCase()}
                    </div>
                    <Link
                      to={`/siswa/${s.id}`}
                      className="font-medium text-ink-900 hover:text-navy-700"
                    >
                      {s.nama}
                    </Link>
                    </div>
                  </td>
                  <td className="px-5 py-3 font-mono text-xs text-ink-500">{s.nisn || "—"}</td>
                  <td className="px-5 py-3 text-ink-700">{s.kelas}</td>
                  <td className="px-5 py-3 text-ink-700">{s.jenisKelamin || "—"}</td>
                  {isGuruBK && (
                    <td className="px-5 py-3">
                      <Badge tone={s.poinPelanggaran > 0 ? "red" : "neutral"}>
                        {s.poinPelanggaran ?? 0}
                      </Badge>
                    </td>
                  )}
                  <td className="px-5 py-3">
                    {!isActiveStudent(s) ? <Badge tone="neutral">{({ lulus: "Alumni", pendaftaran: "Persiapan", pindah: "Pindah", keluar: "Keluar" })[s.status] || s.status}</Badge> : s.ditandai ? (
                      <Badge tone="red">Perlu Perhatian</Badge>
                    ) : (
                      <Badge tone="green">Aktif</Badge>
                    )}
                  </td>
                  <td className="px-5 py-3"><Link to={`/siswa/${s.id}`} aria-label={`Lengkapi data kontak ${s.nama}`}><Badge tone={s.nomorTeleponSiswa && s.nomorTeleponOrangTua ? "green" : "amber"}>{s.nomorTeleponSiswa && s.nomorTeleponOrangTua ? "Lengkap" : "Lengkapi"}</Badge></Link></td>
                  {isGuruBK && (
                    <td className="px-5 py-3 text-right">
                      <Link to={`/surat/baru?student=${s.id}`} className="mr-2 inline-block whitespace-nowrap rounded-lg px-2 py-1.5 text-xs font-semibold text-navy-700 hover:bg-navy-50" aria-label={`Buat surat untuk ${s.nama}`}>Buat Surat</Link>
                      <button
                        type="button"
                        onClick={() => handleDelete(s)}
                        disabled={Boolean(deletingId)}
                        className="inline-flex items-center justify-center rounded-lg p-2 text-ink-400 transition-colors hover:bg-red-50 hover:text-red-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 disabled:cursor-not-allowed disabled:opacity-40"
                        aria-label={`Hapus ${s.nama}`}
                        title={`Hapus ${s.nama}`}
                      >
                        {deletingId === s.id ? <Spinner className="h-4 w-4" /> : <Trash2 size={17} />}
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          </div>
          </>
        )}
      </Card>
    </div>
  );
}
