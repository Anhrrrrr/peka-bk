import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { collection, doc, onSnapshot } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { manageAcademicYear, isActiveStudent, OUTCOME_LABELS, parseSchoolYear, placementError, suggestPlacement } from '../../lib/academicYears';
import { Badge, Button, Card, Input, PageHeader, Select, Spinner } from '../../components/ui/ui';

export function AcademicYears() {
  const [config, setConfig] = useState(null);
  const [years, setYears] = useState(null);
  const [students, setStudents] = useState(null);
  const [sourceYear, setSourceYear] = useState('');
  const [decisions, setDecisions] = useState({});
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [search, setSearch] = useState('');
  const [onlyExceptions, setOnlyExceptions] = useState(false);
  const [review, setReview] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [loadedRevision, setLoadedRevision] = useState(null);

  useEffect(() => {
    const failed = e => setError(`Data tahun ajaran gagal dimuat: ${e.message}`);
    const subscriptions = [
      onSnapshot(doc(db, 'school_settings', 'academic_year'), s => setConfig(s.data() || {}), failed),
      onSnapshot(collection(db, 'academic_years'), s => setYears(s.docs.map(d => ({ id: d.id, ...d.data() }))), failed),
      onSnapshot(collection(db, 'students'), s => setStudents(s.docs.map(d => ({ ...d.data(), id: d.id }))), failed),
    ];
    return () => subscriptions.forEach(stop => stop());
  }, []);
  const draft = years?.find(y => y.label === config?.draftYear && y.status === 'persiapan');
  // Preserve local edits when a second administrator changes the saved draft.
  useEffect(() => {
    if (!dirty) {
      setDecisions(draft?.decisions || {});
      setLoadedRevision(draft?.revision ?? null);
    }
  }, [draft, dirty]);
  const active = useMemo(() => (students || []).filter(isActiveStudent), [students]);
  const admissions = (students || []).filter(s => s.status === 'pendaftaran' && s.tahunAjaran === draft?.label);
  const effective = Object.fromEntries(active.map(s => [s.id, decisions[s.id]?.kelasAsal === (s.kelas || '') ? decisions[s.id] : { kelasAsal: s.kelas || '', ...suggestPlacement(s) }]));
  const invalid = active.filter(s => placementError(s, effective[s.id]));
  const counts = { naik: 0, tinggal: 0, lulus: 0, pindah: 0, keluar: 0 };
  active.forEach(s => { if (effective[s.id]?.hasil in counts) counts[effective[s.id].hasil]++; });
  const classCounts = {};
  active.forEach(s => { const d = effective[s.id]; if (['naik', 'tinggal'].includes(d.hasil) && d.kelasTujuan) classCounts[d.kelasTujuan] = (classCounts[d.kelasTujuan] || 0) + 1; });
  admissions.forEach(s => { classCounts[s.kelas] = (classCounts[s.kelas] || 0) + 1; });
  const filtered = active.filter(s => `${s.nama} ${s.kelas} ${s.nisn || ''}`.toLowerCase().includes(search.toLowerCase()) && (!onlyExceptions || !['naik', 'lulus'].includes(effective[s.id]?.hasil) || placementError(s, effective[s.id])));
  const stale = draft && loadedRevision !== draft.revision;

  const promotionClasses = [...new Set(active.filter(s => suggestPlacement(s).hasil === 'naik').map(s => s.kelas))].sort((a, b) => a.localeCompare(b, 'id', { numeric: true }));
  function editClass(sourceClass, destination) {
    const next = { ...effective };
    active.forEach(s => {
      if (s.kelas === sourceClass && next[s.id].hasil === 'naik') next[s.id] = { ...next[s.id], kelasTujuan: destination };
    });
    setDecisions(next); setDirty(true); setReview(false); setConfirmed(false);
  }

  async function run(action) {
    setBusy(true); setError(''); setMessage('');
    try {
      if (action === 'prepare' && !config.activeYear) parseSchoolYear(sourceYear);
      await manageAcademicYear({ action, sourceYear, targetYear: draft?.label, revision: loadedRevision, ...(action === 'save' ? { decisions: effective } : {}) });
      setDirty(false); setReview(false); setConfirmed(false);
      setMessage(action === 'activate' ? 'Tahun ajaran berhasil diaktifkan. Poin kumulatif dan riwayat siswa tetap tersimpan.' : action === 'save' ? 'Draf berhasil disimpan. Periksa ringkasan sebelum aktivasi.' : 'Tahun persiapan berhasil dibuat.');
    } catch (e) { setError(e.message || 'Proses gagal. Coba kembali.'); }
    finally { setBusy(false); }
  }
  function edit(s, patch) {
    setDecisions(current => ({ ...current, [s.id]: { ...effective[s.id], ...patch } }));
    setDirty(true); setReview(false); setConfirmed(false);
  }

  return <div className="space-y-5">
    <PageHeader eyebrow="Pengaturan" title="Pergantian Tahun Ajaran" description="Siapkan kenaikan rombel, periksa pengecualian, lalu aktifkan tahun ajaran berikutnya. Poin pelanggaran tetap terakumulasi hingga lulus." />
    {error && <Card role="alert" className="border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</Card>}
    {message && <Card role="status" className="border-green-200 bg-green-50 p-4 text-sm text-green-800">{message}</Card>}
    {config === null || years === null || students === null ? <Spinner /> : <>
      <Card className="p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-sm text-ink-500">Tahun ajaran aktif</p><p className="text-xl font-bold">{config.activeYear || 'Belum ditetapkan'}</p></div>{draft && <Badge tone="amber">Persiapan {draft.label}</Badge>}</div>
        {!draft && <><p className="text-sm text-ink-600">{config.activeYear ? 'Rombel X dan XI akan diusulkan naik satu tingkat; kelas XII diusulkan lulus.' : 'Tetapkan tahun ajaran yang sedang berjalan sebagai dasar data lama. Contoh: 2026/2027. Kelas siswa belum berubah saat membuat draf.'}</p>{!config.activeYear && <Input label="Tahun ajaran yang sedang berjalan" placeholder="2026/2027" value={sourceYear} onChange={e => setSourceYear(e.target.value)} disabled={busy} />}<Button className="w-full sm:w-auto" disabled={busy} onClick={() => run('prepare')}>{busy ? 'Menyiapkan…' : 'Siapkan Tahun Ajaran Berikutnya'}</Button></>}
      </Card>
      {draft && <>
        <Card className="p-5 space-y-3">
          <h2 className="font-bold">1. Periksa hasil akhir & kelas tujuan</h2>
          <p className="text-sm text-ink-600">{draft.sourceYear} → {draft.label}. Siswa dengan nama kelas yang tidak dikenali perlu dikoreksi di Data Siswa. Akun wali kelas tetap mengikuti kelas ampu yang tercatat; periksa penugasannya setelah aktivasi.</p>
          <div className="flex flex-wrap gap-2">{Object.entries(counts).map(([key, value]) => <Badge key={key} tone="navy">{OUTCOME_LABELS[key]}: {value}</Badge>)}<Badge tone="green">Siswa baru: {admissions.length}</Badge><Badge tone={invalid.length ? 'red' : 'green'}>Belum valid: {invalid.length}</Badge></div>
          <details className="rounded-xl border border-ink-100 p-3"><summary className="cursor-pointer text-sm font-semibold text-navy-700">Sesuaikan pemetaan rombel (opsional)</summary><p className="my-3 text-xs text-ink-500">Perubahan di sini berlaku untuk siswa yang naik dari rombel tersebut. Keputusan tinggal kelas, lulus, pindah, dan keluar tetap mengikuti pengaturan masing-masing siswa.</p><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{promotionClasses.map(sourceClass => {
            const destinations = [...new Set(active.filter(s => s.kelas === sourceClass && effective[s.id].hasil === 'naik').map(s => effective[s.id].kelasTujuan))];
            return <Input key={sourceClass} label={`${sourceClass} →`} placeholder="Kelas tujuan" maxLength={50} value={destinations.length === 1 ? destinations[0] : ''} disabled={busy || destinations.length === 0} onChange={e => editClass(sourceClass, e.target.value)} hint={destinations.length > 1 ? 'Tujuan beragam. Isi untuk menyamakan rombel.' : undefined} />;
          })}</div></details>
          <div className="grid gap-3 sm:flex sm:flex-wrap sm:items-center"><Input label="Cari nama, NISN, atau kelas" value={search} onChange={e => setSearch(e.target.value)} /><label className="text-sm flex items-center gap-2"><input type="checkbox" checked={onlyExceptions} onChange={e => setOnlyExceptions(e.target.checked)} /> Hanya pengecualian / belum valid</label></div>
          <div className="max-h-[32rem] space-y-3 overflow-y-auto sm:hidden">{filtered.map(s => {
            const d = effective[s.id];
            const problem = placementError(s, d);
            return <article key={s.id} className="rounded-xl border border-ink-100 bg-white p-4">
              <Link to={`/siswa/${s.id}`} className="break-words font-semibold text-navy-700">{s.nama}</Link>
              <p className="mt-1 text-sm text-ink-500">{s.kelas || 'Tanpa kelas'}{s.nisn ? ` · ${s.nisn}` : ''}</p>
              {problem && <p className="mt-2 text-sm text-red-600">{problem}</p>}
              <div className="mt-4 grid gap-3">
                <Select label="Hasil akhir" aria-label={`Hasil akhir ${s.nama}`} value={d.hasil} disabled={busy} onChange={e => edit(s, { hasil: e.target.value, kelasTujuan: e.target.value === 'tinggal' ? s.kelas : e.target.value === 'naik' ? suggestPlacement(s).kelasTujuan : '' })}><option value="">Pilih hasil</option>{Object.entries(OUTCOME_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</Select>
                {['naik', 'tinggal'].includes(d.hasil) && <Input label="Kelas tujuan" aria-label={`Kelas tujuan ${s.nama}`} value={d.kelasTujuan} maxLength={50} disabled={busy} onChange={e => edit(s, { kelasTujuan: e.target.value })} />}
              </div>
            </article>;
          })}{filtered.length === 0 && <p className="p-4 text-sm text-ink-500">Tidak ada siswa yang sesuai.</p>}</div>
          <div className="hidden max-h-[32rem] overflow-auto sm:block"><table className="w-full min-w-[680px] text-sm"><thead className="sticky top-0 bg-white text-left"><tr><th className="p-3">Siswa</th><th className="p-3">Kelas asal</th><th className="p-3">Hasil akhir</th><th className="p-3">Kelas tujuan</th></tr></thead><tbody>{filtered.map(s => { const d = effective[s.id]; const problem = placementError(s, d); return <tr key={s.id} className="border-t border-ink-100"><td className="p-3"><Link to={`/siswa/${s.id}`} className="font-semibold text-navy-700">{s.nama}</Link>{problem && <p className="mt-1 text-xs text-red-600">{problem}</p>}</td><td className="p-3">{s.kelas || '—'}</td><td className="p-3"><Select aria-label={`Hasil akhir ${s.nama}`} value={d.hasil} disabled={busy} onChange={e => edit(s, { hasil: e.target.value, kelasTujuan: e.target.value === 'tinggal' ? s.kelas : e.target.value === 'naik' ? suggestPlacement(s).kelasTujuan : '' })}><option value="">Pilih hasil</option>{Object.entries(OUTCOME_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</Select></td><td className="p-3">{['naik', 'tinggal'].includes(d.hasil) ? <Input aria-label={`Kelas tujuan ${s.nama}`} value={d.kelasTujuan} maxLength={50} disabled={busy} onChange={e => edit(s, { kelasTujuan: e.target.value })} /> : '—'}</td></tr>; })}</tbody></table>{filtered.length === 0 && <p className="p-4 text-sm text-ink-500">Tidak ada siswa yang sesuai.</p>}</div>
          {stale && <p role="alert" className="text-sm text-red-600">Draf telah diubah pengguna lain. Salin perubahan yang diperlukan, lalu muat ulang halaman.</p>}
          <div className="grid gap-2 sm:flex sm:flex-wrap"><Button disabled={busy || stale} onClick={() => run('save')}>{busy ? 'Memproses…' : 'Simpan / Perbarui Draf'}</Button><Button variant="outline" as={Link} to="/siswa/tambah?target=persiapan">Daftarkan Siswa Baru</Button><Button variant="accent" disabled={busy || dirty || stale || invalid.length > 0} onClick={() => { setReview(true); setConfirmed(false); }}>Tinjau Aktivasi</Button></div>
          {dirty && <p className="text-sm text-amber-700">Ada perubahan yang belum disimpan.</p>}
        </Card>
        {admissions.length > 0 && <Card className="p-5"><h2 className="font-bold mb-2">Siswa baru menunggu aktivasi</h2><div className="max-h-48 overflow-auto space-y-2">{admissions.map(s => <p key={s.id} className="text-sm"><Link className="text-navy-700" to={`/siswa/${s.id}`}>{s.nama}</Link> · {s.kelas}</p>)}</div></Card>}
        {review && <Card className="p-5 space-y-4 border-amber-300">
          <h2 className="font-bold">2. Tinjau & aktifkan {draft.label}</h2>
          <p className="text-sm">{active.length} siswa lama dan {admissions.length} siswa baru akan diproses. Tahun {draft.sourceYear} menjadi arsip; siswa lulus menjadi alumni. Total poin tetap tersimpan.</p>
          <div className="flex flex-wrap gap-2">{Object.entries(classCounts).sort(([a], [b]) => a.localeCompare(b, 'id', { numeric: true })).map(([kelas, count]) => <Badge key={kelas}>{kelas}: {count} siswa</Badge>)}</div>
          <p className="text-sm text-ink-600">Pastikan keputusan akhir dan pembagian kelas sudah benar. Jika daftar siswa berubah sejak draf disimpan, aktivasi akan ditolak dan draf perlu diperbarui.</p>
          <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={confirmed} disabled={busy} onChange={e => setConfirmed(e.target.checked)} /> Saya sudah memeriksa ringkasan dan menyetujui aktivasi tahun ajaran ini.</label>
          <Button variant="accent" className="w-full sm:w-auto" disabled={!confirmed || busy || dirty || stale || invalid.length > 0} onClick={() => run('activate')}>{busy ? 'Mengaktifkan…' : `Aktifkan ${draft.label}`}</Button>
        </Card>}
      </>}
      <Card className="p-5"><h2 className="font-bold mb-3">Riwayat tahun ajaran</h2>{years.length === 0 ? <p className="text-sm text-ink-500">Belum ada tahun ajaran.</p> : <div className="space-y-3">{[...years].sort((a,b) => b.id.localeCompare(a.id)).map(y => <div key={y.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-ink-100 pb-3"><div><p className="font-semibold">{y.label}</p>{y.summary && <p className="text-xs text-ink-500">{Object.entries(y.summary).map(([key,value]) => `${key === 'baru' ? 'Siswa baru' : OUTCOME_LABELS[key]}: ${value}`).join(' · ')}</p>}{y.status !== 'persiapan' && y.decisions && <details className="mt-2 text-sm"><summary className="cursor-pointer text-navy-700">Lihat hasil pergantian dari {y.sourceYear}</summary><div className="mt-2 max-h-64 overflow-auto space-y-2">{Object.entries(y.decisions).map(([id, decision]) => <p key={id}><Link className="font-medium text-navy-700" to={`/siswa/${id}`}>{students.find(s => s.id === id)?.nama || id}</Link> · {decision.kelasAsal} → {['naik', 'tinggal'].includes(decision.hasil) ? decision.kelasTujuan : OUTCOME_LABELS[decision.hasil]}</p>)}</div></details>}</div><Badge tone={y.status === 'aktif' ? 'green' : y.status === 'persiapan' ? 'amber' : 'neutral'}>{y.status}</Badge></div>)}</div>}</Card>
    </>}
  </div>;
}
