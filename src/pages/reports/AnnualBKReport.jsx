import { useEffect, useMemo, useState } from 'react';
import { collection, getDocsFromServer } from 'firebase/firestore';
import { FileBarChart, FileDown, RefreshCw, Save, Archive, LockKeyhole } from 'lucide-react';
import { auth, db } from '../../lib/firebase';
import { useAuth } from '../../contexts/auth-context';
import { annualReportRepository } from '../../lib/annualReportStore';
import { defaultReportForm, witaDate, NARRATIVE_FIELDS, SUMMARY_LABELS, BREAKDOWN_LABELS, REPORT_GROUPS, validateReportForm } from '../../lib/annualReportModel';
import { exportAnnualPdf, exportAnnualExcel } from '../../lib/annualReportExport';
import { Badge, Button, Card, Input, PageHeader, Spinner } from '../../components/ui/ui';

function startingYear() {
  const date = witaDate(); const start = Number(date.slice(0,4)) - (date.slice(5,7) < '07' ? 1 : 0);
  return `${start}/${start+1}`;
}
function DataTable({ headers, rows }) {
  if (rows.length === 0) return <p className="px-4 py-5 text-sm text-ink-500">Belum ada data pada periode ini.</p>;
  return <>
    <div className="divide-y divide-ink-100 sm:hidden">
      {rows.map((row, i) => <dl key={i} className="grid grid-cols-2 gap-x-4 gap-y-3 px-4 py-4">
        {row.map((cell, j) => <div key={j} className={j === 0 ? "col-span-2" : "min-w-0"}>
          <dt className="text-xs text-ink-500">{headers[j]}</dt>
          <dd className="mt-0.5 break-words text-sm font-medium text-ink-900">{cell}</dd>
        </div>)}
      </dl>)}
    </div>
    <div className="hidden overflow-x-auto sm:block"><table className="w-full text-sm"><thead><tr className="bg-cream-100/70 text-left text-ink-500">{headers.map((h,i) => <th key={i} className="px-4 py-3 text-xs font-bold">{h}</th>)}</tr></thead><tbody>{rows.map((row,i) => <tr key={i} className="border-t border-ink-100">{row.map((cell,j) => <td key={j} className="px-4 py-2.5 align-top">{cell}</td>)}</tr>)}</tbody></table></div>
  </>;
}

export function AnnualBKReport() {
  const { profile } = useAuth();
  const repository = useMemo(() => annualReportRepository(db, () => auth.currentUser?.uid), []);
  const [year, setYear] = useState(startingYear);
  const [yearInput, setYearInput] = useState(startingYear);
  const [knownYears, setKnownYears] = useState([]);
  const [form, setForm] = useState(() => defaultReportForm(startingYear(), profile?.nama || ''));
  const [revision, setRevision] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [preview, setPreview] = useState(null);
  const [archives, setArchives] = useState([]);
  const [selectedArchive, setSelectedArchive] = useState(null);
  const [privateEnabled, setPrivateEnabled] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [download, setDownload] = useState(null);
  useEffect(() => () => { if (download) URL.revokeObjectURL(download.url); }, [download]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  useEffect(() => {
    getDocsFromServer(collection(db,'academic_years')).then(snap => setKnownYears(snap.docs.map(d => d.data().label).filter(Boolean))).catch(() => {});
  }, []);
  useEffect(() => {
    let cancelled = false;
    setLoading(true); setError(''); setPreview(null); setSelectedArchive(null); setConfirmed(false); setPrivateEnabled(false);
    Promise.all([repository.loadDraft(year),repository.list(year)]).then(([draft,rows]) => {
      if (cancelled) return;
      setForm({ ...defaultReportForm(year,profile?.nama || ''), ...draft?.form });
      setRevision(draft?.revision || 0); setArchives(rows); setDirty(false);
    }).catch(e => { if (!cancelled) setError(`Laporan gagal dimuat: ${e.message}`); }).finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [year,repository,profile?.nama]);
  const display = selectedArchive || preview;
  const main = display?.main;
  const displayForm = selectedArchive?.archive.form || form;
  const disabled = loading || Boolean(busy);
  function edit(key,value) {
    setDownload(null);
    setForm(current => ({ ...current,[key]:value })); setDirty(true); setConfirmed(false);
    if (['start','end'].includes(key)) setPreview(null);
  }
  function selectYear() {
    let fresh;
    try { fresh = defaultReportForm(yearInput,profile?.nama || ''); } catch (e) { setError(e.message); return; }
    if (yearInput === year) return;
    if (dirty && !window.confirm('Draf belum disimpan. Ganti tahun dan tinggalkan perubahan ini?')) return;
    setDownload(null); setForm(fresh); setYear(yearInput); setNotice('');
  }
  async function act(action) {
    setError(''); setNotice(''); setBusy(action); setDownload(null);
    if (action === 'generate') { setPreview(null); setSelectedArchive(null); setConfirmed(false); }
    try {
      if (action === 'save') { setRevision(await repository.saveDraft(form,revision)); setDirty(false); setNotice('Draf evaluasi dan identitas laporan sudah disimpan.'); }
      if (action === 'generate') { setPreview(await repository.generate(form)); setSelectedArchive(null); setConfirmed(false); setPrivateEnabled(false); setNotice('Rekap dimuat dari data server. Periksa periode dan catatan data sebelum menerbitkan.'); }
      if (action === 'publish') {
        const result = await repository.publish(form,preview);
        setArchives(await repository.list(year)); setSelectedArchive(await repository.loadArchive(result.id)); setConfirmed(false); setPrivateEnabled(false);
        setNotice(`Laporan versi ${result.version} diterbitkan. Salinan ini tetap sama meskipun data sumber berubah.`);
      }
    } catch (e) { setError(e.message || 'Proses laporan gagal.'); }
    finally { setBusy(''); }
  }
  async function openArchive(id) {
    setDownload(null); setBusy('archive'); setError(''); setConfirmed(false); setPrivateEnabled(false);
    try { setSelectedArchive(await repository.loadArchive(id)); } catch (e) { setError(e.message); }
    finally { setBusy(''); }
  }
  async function exportFile(format,annex = false) {
    if (!display || (annex && !privateEnabled)) return;
    setBusy('export'); setError('');
    try {
      const report = annex && selectedArchive ? await repository.loadArchive(selectedArchive.archive.id,true) : display;
      const options = { archive:report.archive, annex, rows:report.annex };
      const file = await (format === 'pdf' ? exportAnnualPdf : exportAnnualExcel)(report.main,displayForm,options);
      const url = URL.createObjectURL(file.blob);
      setDownload({ url, name:file.name });
      const anchor = document.createElement('a');
      anchor.href = url; anchor.download = file.name;
      document.body.appendChild(anchor); anchor.click(); anchor.remove();
    } catch (e) { setError(`Ekspor gagal: ${e.message}`); }
    finally { setBusy(''); }
  }
  const formErrors = validateReportForm(form,true);
  return <div className="space-y-5">
    <PageHeader eyebrow="Laporan BK" title="Laporan Tahunan Layanan BK" description="Rekap pencatatan per tahun ajaran, lengkapi evaluasi, lalu simpan laporan terbit sebagai arsip." />
    <Card className="p-5"><div className="flex flex-wrap items-end gap-3"><Input label="Tahun ajaran" list="report-years" placeholder="2026/2027" value={yearInput} onChange={e => setYearInput(e.target.value)} disabled={disabled} /><datalist id="report-years">{[...new Set([startingYear(),...knownYears])].map(value => <option key={value} value={value} />)}</datalist><Button variant="outline" onClick={selectYear} disabled={disabled}>Buka Tahun</Button><Badge tone="navy">{year}</Badge></div></Card>
    {error && <Card role="alert" className="border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</Card>}
    {notice && <Card role="status" className="border-green-200 bg-green-50 p-4 text-sm text-green-800">{notice}</Card>}
    {loading ? <Spinner /> : <>
      {selectedArchive && <Card className="flex flex-wrap items-center justify-between gap-3 border-amber-200 bg-amber-50 p-4"><div><p className="font-semibold">Arsip terbit versi {selectedArchive.archive.version}</p><p className="text-sm text-ink-600">Identitas, evaluasi, angka, dan lampiran mengikuti salinan saat diterbitkan.</p></div><Button variant="outline" disabled={disabled} onClick={() => { setSelectedArchive(null); setPrivateEnabled(false); setDownload(null); }}>Kembali ke Draf</Button></Card>}
      <Card className="p-5 space-y-4">
        <h2 className="font-display text-lg font-bold">1. Identitas & periode laporan</h2>
        <p className="text-xs text-ink-500">Periode awal 1 Juli–30 Juni dapat disesuaikan kalender sekolah. Rekap tahun berjalan diberi penanda sementara.</p>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{[['school','Nama sekolah'],['author','Guru BK penyusun'],['authorNip','NIP penyusun (opsional)'],['principal','Nama kepala sekolah'],['principalNip','NIP kepala sekolah (opsional)'],['place','Tempat penerbitan']].map(([key,caption]) => <Input key={key} label={caption} maxLength={key.includes('Nip') ? 30 : 150} value={displayForm[key]} disabled={disabled || Boolean(selectedArchive)} onChange={e => edit(key,e.target.value)} />)}<Input label="Periode mulai" type="date" value={displayForm.start} disabled={disabled || Boolean(selectedArchive)} onChange={e => edit('start',e.target.value)} /><Input label="Periode akhir" type="date" value={displayForm.end} disabled={disabled || Boolean(selectedArchive)} onChange={e => edit('end',e.target.value)} /><Input label="Tanggal penerbitan" type="date" value={displayForm.issueDate} max={witaDate()} disabled={disabled || Boolean(selectedArchive)} onChange={e => edit('issueDate',e.target.value)} /></div>
        {!selectedArchive && <div className="flex flex-wrap items-center gap-3"><Button disabled={disabled} onClick={() => act('generate')}><RefreshCw size={16} />{busy === 'generate' ? 'Memuat data…' : 'Muat / Perbarui Rekap'}</Button><Button variant="outline" disabled={disabled} onClick={() => act('save')}><Save size={16} /> Simpan Draf</Button>{dirty && <span className="text-xs text-amber-700">Draf belum disimpan.</span>}</div>}
      </Card>
      {main && <>
        <div className="flex flex-wrap items-center gap-2"><Badge tone={main.inProgress ? 'amber' : 'green'}>{main.inProgress ? 'Rekap sementara' : 'Periode selesai'}</Badge><span className="text-xs text-ink-500">Data dimuat {new Intl.DateTimeFormat('id-ID',{timeZone:'Asia/Makassar',dateStyle:'medium',timeStyle:'short'}).format(new Date(main.generatedAt))} WITA</span></div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{['students','cases','annualPoints','lateness','sessions','assessments','letters','reports'].map(key => <Card key={key} className="p-3 sm:p-4"><p className="font-display text-2xl font-bold text-navy-950">{main.summary[key]}</p><p className="text-xs text-ink-500">{SUMMARY_LABELS[key]}</p></Card>)}</div>
        <Card className="overflow-hidden"><div className="p-5"><h2 className="font-bold">2. Ringkasan & perkembangan bulanan</h2><p className="mt-1 text-xs text-ink-500">Jumlah kejadian dan siswa terkait ditampilkan terpisah. Poin di atas hanya berasal dari kasus pada periode ini.</p></div><DataTable headers={['Indikator','Jumlah']} rows={Object.entries(SUMMARY_LABELS).map(([key,caption]) => [caption,main.summary[key]])} /><DataTable headers={['Bulan',...Object.values(REPORT_GROUPS),'Asesmen']} rows={main.monthly.map(m => [m.month,...Object.keys(REPORT_GROUPS).map(key => m[key]),m.assessments])} /></Card>
        <div className="grid items-start gap-4 lg:grid-cols-2">{Object.entries(main.breakdowns).map(([key,rows]) => <Card key={key} className="overflow-hidden"><h3 className="p-5 font-bold">{BREAKDOWN_LABELS[key]}</h3><DataTable headers={key.startsWith('case') ? ['Kelompok','Kejadian','Siswa','Poin tahun'] : ['Kelompok','Catatan','Siswa']} rows={rows.map(r => key.startsWith('case') ? [r.label,r.count,r.students,r.points] : [r.label,r.count,r.students])} /></Card>)}</div>
        <Card className="overflow-hidden"><div className="p-5"><h2 className="font-bold">3. Pelaksanaan & hasil asesmen</h2><p className="text-xs text-ink-500 mt-1">Peserta dihitung per pelaksanaan; hasil instrumen yang berbeda tidak digabungkan menjadi satu skor.</p></div><DataTable headers={['Pelaksanaan','Sasaran / tanggal','Respons valid','Hasil agregat']} rows={main.assessments.map(r => [<div key="title"><strong>{r.title}</strong><p className="text-xs text-ink-500">{r.instrument} · {r.status}</p></div>,`${r.kelas} · ${r.date || 'Tanpa tanggal'}`,`${r.responses}/${r.participants}`,r.domains.length ? r.domains.map(d => `${d.name}: ${d.percent}%`).join('; ') : 'Partisipasi sosiometri; relasi individu tidak disertakan'])} /></Card>
        <Card className="p-5"><details open={main.warnings.length > 0}><summary className="cursor-pointer font-bold">Catatan kualitas data & metode ({main.warnings.length} catatan)</summary><div className="mt-3 space-y-2 text-sm">{main.warnings.map((note,i) => <p className="rounded-lg bg-amber-50 p-3 text-amber-800" key={i}>{note}</p>)}{main.methodology.map((note,i) => <p key={`m-${i}`} className="text-ink-500">{note}</p>)}</div></details></Card>
      </>}
      <Card className="p-5 space-y-4"><h2 className="font-display text-lg font-bold">4. Evaluasi & rencana tindak lanjut</h2><p className="text-sm text-ink-500">Isi analisis Guru BK berdasarkan rekap. Hindari memasukkan identitas atau cerita konseling rahasia ke laporan utama.</p>{Object.entries(NARRATIVE_FIELDS).map(([key,caption]) => <label key={key} className="block"><span className="mb-1.5 block text-sm font-semibold">{caption}</span><textarea rows={4} maxLength={5000} value={displayForm[key]} disabled={disabled || Boolean(selectedArchive)} onChange={e => edit(key,e.target.value)} className="w-full rounded-xl border border-ink-200 px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-navy-100 disabled:bg-cream-100" /></label>)}{!selectedArchive && <Button variant="outline" disabled={disabled} onClick={() => act('save')}><Save size={16} /> Simpan Draf Evaluasi</Button>}</Card>
      {main && <Card className="p-5 space-y-4"><h2 className="font-bold">5. Ekspor & penerbitan</h2><div className="flex flex-wrap gap-2"><Button variant="outline" disabled={disabled} onClick={() => exportFile('pdf')}><FileDown size={16} /> Unduh PDF Utama</Button><Button variant="outline" disabled={disabled} onClick={() => exportFile('xlsx')}><FileDown size={16} /> Unduh Excel Utama</Button></div>{download && <div role="status" className="flex flex-wrap items-center gap-3 rounded-xl bg-navy-50 p-3 text-sm"><span>File siap: {download.name}</span><Button as="a" href={download.url} download={download.name} variant="outline" size="sm">Simpan File</Button></div>}<p className="text-xs text-ink-500">Ekspor draf ditandai DRAF. Tanda tangan disediakan sebagai ruang pengesahan, tanpa memasang tanda tangan elektronik otomatis.</p>
        <div className="rounded-xl border border-ink-100 p-4"><label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={privateEnabled} disabled={disabled} onChange={e => { setPrivateEnabled(e.target.checked); if (!e.target.checked) setDownload(null); }} /><span><LockKeyhole size={15} className="mr-1 inline" />Tampilkan pilihan lampiran identitas terbatas untuk Guru BK. Lampiran terpisah dari laporan utama dan tidak memuat catatan rahasia.</span></label>{privateEnabled && <div className="mt-3 flex flex-wrap gap-2"><Button size="sm" variant="outline" disabled={disabled} onClick={() => exportFile('pdf',true)}>PDF Lampiran Terbatas</Button><Button size="sm" variant="outline" disabled={disabled} onClick={() => exportFile('xlsx',true)}>Excel Lampiran Terbatas</Button></div>}</div>
        {!selectedArchive && <><p className="text-sm text-ink-600">Penerbitan menyimpan salinan angka, evaluasi, identitas laporan, dan lampiran saat ini. Koreksi berikutnya diterbitkan sebagai versi baru.</p>{formErrors.length > 0 && <p className="text-sm text-amber-700">Sebelum terbit: {formErrors.join(' ')}</p>}<label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={confirmed} disabled={disabled} onChange={e => setConfirmed(e.target.checked)} />Saya sudah memeriksa rekap, catatan kualitas data, dan evaluasi. {main.inProgress ? 'Saya memahami laporan ini merupakan rekap sementara.' : 'Saya menyetujui penerbitan salinan laporan ini.'}</label><Button variant="accent" disabled={disabled || !confirmed || formErrors.length > 0} onClick={() => act('publish')}><Archive size={16} />{busy === 'publish' ? 'Menerbitkan…' : 'Terbitkan & Arsipkan Laporan'}</Button></>}
      </Card>}
      <Card className="p-5"><h2 className="mb-3 flex items-center gap-2 font-bold"><FileBarChart size={18} /> Arsip laporan {year}</h2>{archives.length ? <div className="divide-y divide-ink-100">{archives.map(a => <div className="flex flex-wrap items-center justify-between gap-3 py-3" key={a.id}><div><p className="font-semibold">Versi {a.version} · {a.form.author}</p><p className="text-xs text-ink-500">{a.snapshot.start} s.d. {a.snapshot.end} · {a.snapshot.inProgress ? 'Rekap sementara' : 'Periode selesai'} · Terbit {a.publishedAt ? witaDate(a.publishedAt) : '—'}</p></div><Button size="sm" variant="outline" disabled={disabled} onClick={() => openArchive(a.id)}>Buka Salinan</Button></div>)}</div> : <p className="text-sm text-ink-500">Belum ada laporan terbit. Rekap dan draf tetap dapat disiapkan selama tahun berjalan.</p>}</Card>
    </>}
  </div>;
}
