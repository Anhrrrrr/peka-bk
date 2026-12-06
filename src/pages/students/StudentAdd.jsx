import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { PageHeader, Button, Card, Input, Select } from "../../components/ui/ui";
import { addStudentManual } from "../../lib/students";
import { doc, onSnapshot } from "firebase/firestore";
import { db } from "../../lib/firebase";

export function StudentAdd() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [target, setTarget] = useState(params.get('target') === 'persiapan' ? 'persiapan' : 'aktif');
  const [settings, setSettings] = useState(null);
  useEffect(() => onSnapshot(doc(db, 'school_settings', 'academic_year'), snap => setSettings(snap.data() || {}), err => setError(err.message)), []);
  const [form, setForm] = useState({ nama: "", nisn: "", kelas: "", jenisKelamin: "" });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  function update(field, value) {
    setForm((f) => ({ ...f, [field]: value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    if (!form.nama || !form.kelas) {
      setError("Nama dan kelas wajib diisi.");
      return;
    }
    setSaving(true);
    try {
      await addStudentManual(form, target);
      navigate(target === "persiapan" ? "/pengaturan/tahun-ajaran" : "/siswa");
    } catch (err) {
      console.error(err);
      setError(err.message || "Gagal menyimpan. Coba lagi.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="max-w-lg">
      <PageHeader eyebrow="Data Siswa" title="Tambah Siswa Manual" />

      <Card className="p-4 sm:p-6">
        <form onSubmit={handleSubmit} className="space-y-4">
          <Select label="Tahun penempatan" value={target} onChange={e => setTarget(e.target.value)} disabled={saving || !settings}>
            <option value="aktif">Tahun berjalan {settings?.activeYear || ''}</option>
            {settings?.draftYear && <option value="persiapan">Persiapan {settings.draftYear}</option>}
          </Select>
          {target === 'persiapan' && <p className="text-sm text-ink-500">Siswa mulai aktif saat tahun persiapan diaktifkan. Isi kelas tujuan siswa baru.</p>}
          <Input
            id="nama"
            label="Nama lengkap"
            value={form.nama}
            onChange={(e) => update("nama", e.target.value)}
            required
          />
          <Input
            id="nisn"
            label="NISN"
            value={form.nisn}
            onChange={(e) => update("nisn", e.target.value)}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              id="kelas"
              label="Kelas"
              placeholder="mis. X TKJ 1"
              value={form.kelas}
              onChange={(e) => update("kelas", e.target.value)}
              required
            />
            <Select
              id="jk"
              label="Jenis kelamin"
              value={form.jenisKelamin}
              onChange={(e) => update("jenisKelamin", e.target.value)}
            >
              <option value="">Pilih</option>
              <option value="L">Laki-laki</option>
              <option value="P">Perempuan</option>
            </Select>
          </div>

          {error && <p role="alert" className="text-sm text-red-600">{error}</p>}

          <div className="flex flex-col gap-3 pt-2 sm:flex-row">
            <Button type="submit" variant="accent" className="min-h-11 w-full sm:w-auto" disabled={saving || !settings || (target === "persiapan" && !settings?.draftYear)}>
              {saving ? "Menyimpan..." : "Simpan Siswa"}
            </Button>
            <Button type="button" variant="outline" className="min-h-11 w-full sm:w-auto" onClick={() => navigate("/siswa")}>
              Batal
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
