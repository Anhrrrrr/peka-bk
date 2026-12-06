import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { PageHeader, Button, Card, Badge } from "../../components/ui/ui";
import { parseStudentFile, bulkImportStudents, getExistingStudents } from "../../lib/students";
import { planImport } from "../../lib/studentImportParse";
import { UploadCloud, FileSpreadsheet, AlertTriangle, Check } from "lucide-react";

export function StudentImport() {
  const navigate = useNavigate();
  const [rows, setRows] = useState([]);
  const [fileName, setFileName] = useState("");
  const [error, setError] = useState("");
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState(null);
  const [hasil, setHasil] = useState(null);
  const [rencana, setRencana] = useState(null);
  const [memuatRencana, setMemuatRencana] = useState(false);
  const [barisGanda, setBarisGanda] = useState(false);

  async function handleFile(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError("");
    setHasil(null);
    setRencana(null);
    setBarisGanda(false);
    setRows([]);
    setFileName(file.name);
    try {
      const parsed = await parseStudentFile(file);
      if (parsed.length === 0) {
        setError(
          "Tidak ada baris data yang terbaca. Pastikan file berisi daftar siswa (kolom Nama, NIS/NISN, dan JK)."
        );
        setRows([]);
        return;
      }
      setRows(parsed);

      // Pratinjau dampak ke data lama (tidak menulis apa pun ke database)
      setMemuatRencana(true);
      try {
        const lama = await getExistingStudents();
        setRencana(planImport(parsed, lama));
      } catch (previewErr) {
        console.warn("Pratinjau impor dilewati:", previewErr);
        setRencana(null);
        if (previewErr?.code === "duplicate-import-row") {
          setBarisGanda(true);
          setError(previewErr.message);
        } else {
          setError("Pratinjau dampak belum dapat dimuat. Impor masih dapat dicoba setelah koneksi dan hak akses diperiksa.");
        }
      } finally {
        setMemuatRencana(false);
      }
    } catch (err) {
      console.error(err);
      setError("Gagal membaca file. Pastikan formatnya .csv atau .xlsx modern.");
    }
  }

  async function handleImport() {
    if (barisGanda || memuatRencana) return;
    setImporting(true);
    setError("");
    setHasil(null);
    setProgress({ selesai: 0, total: rows.length });
    try {
      const ringkasan = await bulkImportStudents(rows, null, ({ selesai, total }) =>
        setProgress({ selesai, total })
      );
      setHasil(ringkasan);
      setImporting(false);
      // Beri kesempatan pengguna melihat ringkasan sebelum pindah halaman.
      setTimeout(() => navigate("/siswa"), 1800);
    } catch (err) {
      console.error("Impor siswa gagal:", err);
      setImporting(false);
      const kode = err?.code || "";
      const pesan =
        kode === "duplicate-import-row"
          ? err.message
          : kode === "permission-denied"
          ? "Akses ditolak database. Pastikan Bapak masuk sebagai Guru BK, lalu ulangi."
          : kode === "unavailable" || kode === "failed-precondition"
            ? "Koneksi ke database terputus. Periksa jaringan lalu coba lagi."
            : `Gagal menyimpan ke database: ${err?.message || err}`;
      setError(pesan);
      if (kode === "duplicate-import-row") setBarisGanda(true);
    }
  }

  const incomplete = rows.filter((r) => !r.nisn || !r.kelas || !r.jenisKelamin).length;
  const persen = progress && progress.total ? Math.round((progress.selesai / progress.total) * 100) : 0;

  return (
    <div>
      <PageHeader
        eyebrow="Data Siswa"
        title="Import Data Siswa"
        description="Unggah file Excel (.xlsx) atau CSV. Mendukung format Daftar Hadir sekolah (banyak kelas dalam satu file) maupun template sederhana berkolom Nama, NISN, Kelas, JK."
      />

      {rows.length === 0 ? (
        <Card className="p-10">
          <label
            htmlFor="file-upload"
            className="flex flex-col items-center justify-center text-center border-2 border-dashed border-ink-200 rounded-xl py-14 cursor-pointer hover:border-navy-400 hover:bg-navy-50/50 transition-colors"
          >
            <UploadCloud size={28} className="text-navy-600 mb-3" />
            <p className="font-medium text-ink-900 mb-1">Klik untuk pilih file</p>
            <p className="text-xs text-ink-500">Format .xlsx atau .csv</p>
            <input
              id="file-upload"
              type="file"
              accept=".csv,.xlsx"
              className="hidden"
              onChange={handleFile}
            />
          </label>
          {error && (
            <p role="alert" className="text-sm text-red-600 mt-4 flex items-center gap-2 justify-center">
              <AlertTriangle size={15} /> {error}
            </p>
          )}
        </Card>
      ) : (
        <div className="space-y-4">
          <Card className="p-5 flex items-center justify-between flex-wrap gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-green-100 text-green-600 flex items-center justify-center">
                <FileSpreadsheet size={18} />
              </div>
              <div>
                <p className="font-medium text-ink-900 text-sm">{fileName}</p>
                <p className="text-xs text-ink-500">{rows.length} baris siswa terbaca</p>
              </div>
            </div>
            {incomplete > 0 && (
              <Badge tone="amber">
                <AlertTriangle size={12} className="mr-1" /> {incomplete} baris data tidak lengkap
              </Badge>
            )}
          </Card>

          {memuatRencana && (
            <Card className="p-4">
              <p className="text-sm text-ink-600">Memeriksa data siswa yang sudah ada di database…</p>
            </Card>
          )}

          {rencana && (
            <Card className="p-5">
              <p className="font-medium text-ink-900 text-sm mb-1">Dampak ke data dan riwayat lama</p>
              <p className="text-xs text-ink-500 mb-3">
                Data siswa lama diperbarui di tempat — ID tidak berubah, sehingga riwayat
                keterlambatan, kasus, konseling, dan asesmen tetap terhubung.
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-lg bg-navy-50 px-3 py-2">
                  <p className="text-lg font-semibold text-navy-800">{rencana.diperbarui}</p>
                  <p className="text-xs text-ink-600">Data lama diperbarui di tempat</p>
                </div>
                <div className="rounded-lg bg-green-50 px-3 py-2">
                  <p className="text-lg font-semibold text-green-700">{rencana.baru}</p>
                  <p className="text-xs text-ink-600">Siswa baru ditambahkan</p>
                </div>
                <div className="rounded-lg bg-ink-100 px-3 py-2">
                  <p className="text-lg font-semibold text-ink-800">{rencana.takTersentuh}</p>
                  <p className="text-xs text-ink-600">Tidak tersentuh file ini</p>
                </div>
                <div className="rounded-lg bg-ink-100 px-3 py-2">
                  <p className="text-lg font-semibold text-ink-800">{rencana.total}</p>
                  <p className="text-xs text-ink-600">Total baris file ini</p>
                </div>
              </div>
              {rencana.takTersentuh > 0 && (
                <p className="text-xs text-amber-700 mt-3">
                  Catatan: {rencana.takTersentuh} siswa di database tidak ada di file ini dan akan
                  dibiarkan apa adanya (tidak dihapus).
                </p>
              )}
            </Card>
          )}

          <Card className="overflow-hidden max-h-96 overflow-y-auto">
            <div className="divide-y divide-ink-100 sm:hidden">
              {rows.map((r, i) => <div key={i} className="px-4 py-3">
                <p className="text-sm font-semibold text-ink-900">{i + 1}. {r.nama}</p>
                <p className="mt-1 font-mono text-xs text-ink-500">NISN: {r.nisn || "Belum diisi"}</p>
                <p className="text-xs text-ink-600">{r.kelas || "Kelas belum diisi"} · JK: {r.jenisKelamin || "belum diisi"}</p>
              </div>)}
            </div>
            <table className="hidden w-full text-sm sm:table">
              <thead className="sticky top-0 bg-white">
                <tr className="border-b border-ink-100 text-left text-ink-500">
                  <th className="font-medium px-5 py-3">Nama</th>
                  <th className="font-medium px-5 py-3">NISN</th>
                  <th className="font-medium px-5 py-3">Kelas</th>
                  <th className="font-medium px-5 py-3">JK</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i} className="border-b border-ink-100 last:border-0">
                    <td className="px-5 py-2.5 text-ink-900">{r.nama}</td>
                    <td className="px-5 py-2.5 font-mono text-xs text-ink-500">
                      {r.nisn || <span className="text-amber-600">kosong</span>}
                    </td>
                    <td className="px-5 py-2.5">
                      {r.kelas || <span className="text-amber-600">kosong</span>}
                    </td>
                    <td className="px-5 py-2.5">
                      {r.jenisKelamin || <span className="text-amber-600">kosong</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>

          {importing && (
            <Card className="p-5">
              <div className="flex items-center justify-between mb-2">
                <p className="text-sm font-medium text-ink-900">
                  Menyimpan ke database… {progress ? `${progress.selesai} / ${progress.total}` : ""}
                </p>
                <p className="text-sm text-ink-600">{persen}%</p>
              </div>
              <div className="h-2 w-full rounded-full bg-ink-100 overflow-hidden">
                <div
                  className="h-full bg-navy-600 transition-all duration-300"
                  style={{ width: `${persen}%` }}
                />
              </div>
              <p className="text-xs text-ink-500 mt-2">
                Jangan tutup atau muat ulang halaman ini sampai proses selesai.
              </p>
            </Card>
          )}

          {hasil && (
            <Card className="p-5 border border-green-200 bg-green-50/50">
              <p className="font-medium text-green-800 text-sm flex items-center gap-2">
                <Check size={16} /> Impor selesai
              </p>
              <p className="text-xs text-ink-700 mt-1">
                {hasil.diperbarui} data siswa lama diperbarui di tempat (riwayat tetap terhubung),{" "}
                {hasil.baru} siswa baru ditambahkan. Mengalihkan ke Daftar Siswa…
              </p>
            </Card>
          )}

          {error && (
            <p role="alert" className="text-sm text-red-600 flex items-center gap-2">
              <AlertTriangle size={15} /> {error}
            </p>
          )}

          <div className="flex flex-col gap-3 sm:flex-row">
            <Button
              variant="outline"
              className="min-h-11 w-full sm:w-auto"
              disabled={importing}
              onClick={() => {
                setRows([]);
                setFileName("");
                setRencana(null);
                setHasil(null);
                setError("");
                setBarisGanda(false);
              }}
            >
              Pilih File Lain
            </Button>
            <Button variant="accent" className="min-h-11 w-full sm:w-auto" onClick={handleImport} disabled={importing || !!hasil || barisGanda || memuatRencana}>
              <Check size={16} />
              {importing
                ? `Menyimpan… ${persen}%`
                : `Impor ${rows.length} Siswa`}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
