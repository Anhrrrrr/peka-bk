import { parseSchoolYear } from '../../functions/src/academicYearModel.js';
import { decodeAnswers } from './answerCodec.js';
import { isValidResponse } from './responseValidation.js';
import { analyzeAssessment } from './assessmentAnalysis.js';

export const NARRATIVE_FIELDS = {
  permasalahan: 'Permasalahan utama', layanan: 'Layanan dan penanganan',
  hasil: 'Hasil yang dicapai', kendala: 'Kendala dan kebutuhan dukungan', rencana: 'Rencana tindak lanjut tahun berikutnya',
};
export const REPORT_GROUPS = { cases: 'Pelanggaran', lateness: 'Keterlambatan', sessions: 'Konseling', requests: 'Pengajuan konseling', reports: 'Laporan wali kelas', letters: 'Persuratan' };
const done = status => ['selesai', 'ditutup', 'ditolak', 'dibatalkan'].includes(String(status || '').toLowerCase());
const label = value => String(value || 'Belum diisi').trim();
const keyOf = s => s.studentId ? `id:${s.studentId}` : s.nisn ? `nisn:${s.nisn}` : s.namaSiswa ? `nama:${s.namaSiswa.toLowerCase().trim()}|${s.kelas || ''}` : '';
const unique = (rows, identity = keyOf) => new Set(rows.map(identity).filter(Boolean)).size;
export function witaDate(value = new Date()) {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) return validDate(value) ? value : '';
  const date = value?.toDate ? value.toDate() : typeof value?.seconds === 'number' ? new Date(value.seconds * 1000) : new Date(value);
  if (!Number.isFinite(date.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Makassar', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(date);
  return ['year', 'month', 'day'].map(type => parts.find(p => p.type === type).value).join('-');
}
function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y,m,d] = value.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}
export function defaultReportForm(year, author = '') {
  const start = parseSchoolYear(year);
  return { year, start: `${start}-07-01`, end: `${start + 1}-06-30`, school: 'Sekolah Contoh', author, authorNip: '', principal: '', principalNip: '', place: 'Makassar', issueDate: witaDate(), ...Object.fromEntries(Object.keys(NARRATIVE_FIELDS).map(key => [key, ''])) };
}
export function validateReportForm(form, publish = false) {
  const errors = [];
  try { parseSchoolYear(form.year); } catch (e) { errors.push(e.message); }
  if (!validDate(form.start || '') || !validDate(form.end || '') || form.start > form.end) errors.push('Isi periode tanggal yang valid dan berurutan.');
  if (validDate(form.start || '') && validDate(form.end || '') && (new Date(`${form.end}T00:00:00Z`) - new Date(`${form.start}T00:00:00Z`)) / 86400000 > 550) errors.push('Periode satu laporan maksimal 550 hari.');
  for (const key of ['school', 'author', 'authorNip', 'principal', 'principalNip', 'place']) if (String(form[key] || '').length > 150) errors.push('Identitas laporan maksimal 150 karakter per kolom.');
  for (const key of ['authorNip','principalNip']) if (String(form[key] || '').length > 30) errors.push('NIP maksimal 30 karakter.');
  for (const key of Object.keys(NARRATIVE_FIELDS)) if (String(form[key] || '').length > 5000) errors.push(`${NARRATIVE_FIELDS[key]} maksimal 5.000 karakter.`);
  if (publish) {
    if (!form.school?.trim() || !form.author?.trim() || !form.principal?.trim() || !form.place?.trim()) errors.push('Lengkapi sekolah, penyusun, kepala sekolah, dan tempat penerbitan.');
    if (!validDate(form.issueDate || '') || form.issueDate > witaDate()) errors.push('Tanggal penerbitan harus valid dan tidak melewati hari ini.');
    if (Object.keys(NARRATIVE_FIELDS).some(key => !form[key]?.trim())) errors.push('Lengkapi seluruh bagian evaluasi dan rencana tindak lanjut.');
  }
  return errors;
}
export function reportRecordDate(row, kind) {
  const explicit = kind === 'letters' ? row.form?.tanggalSurat : row.tanggal;
  return explicit ? witaDate(explicit) : row.dibuatPada ? witaDate(row.dibuatPada) : '';
}
export function includeReportRecord(row, kind, form) {
  const date = reportRecordDate(row, kind);
  // Event date takes priority over current enrollment tags, including legacy data.
  return date ? date >= form.start && date <= form.end : row.tahunAjaran === form.year;
}
export function groupRows(rows, field, identity = keyOf) {
  const buckets = new Map();
  rows.forEach(row => {
    const name = label(typeof field === 'function' ? field(row) : row[field]);
    const group = buckets.get(name) || { label: name, count: 0, students: new Set(), points: 0 };
    group.count++; const key = identity(row); if (key) group.students.add(key);
    group.points += Number.isFinite(Number(row.poin)) ? Number(row.poin) : 0;
    buckets.set(name, group);
  });
  return [...buckets.values()].map(b => ({ label: b.label, count: b.count, students: b.students.size, points: b.points })).sort((a,b) => b.count - a.count || a.label.localeCompare(b.label, 'id'));
}

export function buildAnnualReport(source, form, generatedAt = new Date()) {
  const errors = validateReportForm(form);
  if (errors.length) throw new Error(errors[0]);
  const byId = new Set((source.students || []).map(s => s.id));
  const nisnIds = new Map();
  (source.students || []).forEach(s => { if (s.nisn) nisnIds.set(s.nisn, nisnIds.has(s.nisn) ? null : s.id); });
  const identity = row => {
    if (row.studentId && byId.has(row.studentId)) return `id:${row.studentId}`;
    const matched = nisnIds.get(row.nisn || row.studentId);
    return matched ? `id:${matched}` : keyOf(row);
  };
  const warnings = [];
  const filtered = {};
  const annex = [];
  for (const [kind, title] of Object.entries(REPORT_GROUPS)) {
    const rows = source[kind] || [];
    const seen = new Set();
    filtered[kind] = rows.filter(row => {
      if (row.id && seen.has(row.id)) return false;
      if (row.id) seen.add(row.id);
      return includeReportRecord(row, kind, form);
    });
    const undated = filtered[kind].filter(row => !reportRecordDate(row, kind)).length;
    const conflicts = filtered[kind].filter(row => row.tahunAjaran && row.tahunAjaran !== form.year).length;
    const unknown = rows.filter(row => !reportRecordDate(row, kind) && !row.tahunAjaran).length;
    if (undated) warnings.push(`${title}: ${undated} catatan tanpa tanggal dimasukkan berdasarkan label tahun ajaran.`);
    if (conflicts) warnings.push(`${title}: ${conflicts} label tahun berbeda; rekap mengikuti tanggal kejadian.`);
    if (unknown) warnings.push(`${title}: ${unknown} catatan tanpa tanggal dan tahun tidak dapat ditempatkan pada periode mana pun.`);
    filtered[kind].forEach(row => annex.push({ kind: title, date: reportRecordDate(row, kind), studentId: row.studentId || '', name: row.namaSiswa || row.nama || '', kelas: row.kelas || row.form?.kelas || '', category: kind === 'sessions' ? row.jenisLayanan || '' : kind === 'letters' ? row.type || '' : row.kategori || '', status: row.status || '', points: kind === 'cases' && Number.isFinite(Number(row.poin)) ? Number(row.poin) : 0 }));
  }
  const convertedReportIds = new Set((source.cases || []).map(r => r.sumberLaporanId).filter(Boolean));
  const linkedReports = filtered.reports.filter(r => r.status === 'diproses' || r.caseId || convertedReportIds.has(r.id));
  const lateDays = new Set();
  filtered.lateness = filtered.lateness.filter(row => {
    const key = `${identity(row)}|${reportRecordDate(row, 'lateness')}`;
    if (!identity(row) || !reportRecordDate(row, 'lateness')) return true;
    if (lateDays.has(key)) return false;
    lateDays.add(key); return true;
  });
  // Rebuild lateness appendix after deduplication of legacy daily records.
  for (let i = annex.length - 1; i >= 0; i--) if (annex[i].kind === REPORT_GROUPS.lateness) annex.splice(i,1);
  filtered.lateness.forEach(row => annex.push({ kind: REPORT_GROUPS.lateness, date: reportRecordDate(row,'lateness'), studentId: row.studentId || '', name: row.namaSiswa || '', kelas: row.kelas || '', category: '', status: 'tercatat', points: 0 }));
  const roster = new Map();
  let inferred = 0;
  const currentYear = source.activeYear || (() => { const day = witaDate(generatedAt); const y = Number(day.slice(0,4)) - (day.slice(5,7) < '07' ? 1 : 0); return `${y}/${y+1}`; })();
  (source.students || []).forEach(s => {
    if (s.status === 'pendaftaran') return;
    const history = s.riwayatKelas?.[form.year];
    const known = Boolean(history || s.tahunAjaran === form.year);
    const legacy = !s.tahunAjaran && !Object.keys(s.riwayatKelas || {}).length && form.year === currentYear && (!s.status || s.status === 'aktif');
    if (!known && !legacy) return;
    if (legacy) inferred++;
    roster.set(`id:${s.id}`, { name: s.nama || '', kelas: history?.kelas || s.kelas || '', source: legacy ? 'Data aktif belum bertahun' : 'Riwayat/penempatan tahun' });
  });
  Object.values(filtered).flat().forEach(row => {
    const key = identity(row);
    if (key && !roster.has(key)) roster.set(key, { name: row.namaSiswa || row.nama || '', kelas: row.kelas || '', source: 'Identitas pada catatan kegiatan' });
  });
  if (inferred) warnings.push(`${inferred} siswa belum memiliki riwayat tahun; jumlah siswa memakai data aktif saat rekap. Jumlah ini bukan rekonstruksi siswa pada awal tahun.`);
  const assessments = [];
  let rejected = 0;
  for (const room of source.assessments || []) {
    if (!includeReportRecord(room, 'assessments', form)) continue;
    const type = room.answerConfig?.type || 'yes_no';
    const valid = [];
    const seenResponses = new Set();
    for (const response of room.responses || []) {
      const answers = decodeAnswers(room.questions, response.jawaban, type);
      const nisn = String(response.nisn || response.studentId || '');
      const participant = (room.participants || []).find(p => p.nisn === nisn || p.studentId === response.studentId);
      const lookup = room.participantLookup?.[nisn] || participant;
      const peerInvalid = type === 'peer_nomination' && answers.some(a => (a.values || []).some(value => value.trim().toLowerCase() === String(response.namaSiswa).trim().toLowerCase() || !(room.participantNames || (room.participants || []).map(p => p.nama.toLowerCase())).includes(value.trim().toLowerCase())));
      if (peerInvalid || !lookup || label(lookup.nama).toLowerCase() !== label(response.namaSiswa).toLowerCase() || label(lookup.kelas).toLowerCase() !== label(response.kelas).toLowerCase() || !isValidResponse(room.questions, answers, type) || seenResponses.has(nisn)) { rejected++; continue; }
      if (response.dibuatPada && !includeReportRecord(response, 'responses', form)) continue;
      seenResponses.add(nisn); valid.push(answers);
      const studentKey = identity({ studentId: participant?.studentId || '', nisn, namaSiswa: response.namaSiswa, kelas: response.kelas });
      if (!roster.has(studentKey)) roster.set(studentKey, { name: response.namaSiswa || '', kelas: response.kelas || '', source: 'Identitas pada catatan kegiatan' });
      annex.push({ kind: 'Respons asesmen', date: reportRecordDate(response,'responses'), studentId: participant?.studentId || '', name: response.namaSiswa || '', kelas: response.kelas || '', category: room.judul || '', status: 'respons valid', points: 0 });
    }
    const analyses = type === 'peer_nomination' ? [] : valid.map(answers => analyzeAssessment(room.questions, answers, type));
    const domains = {};
    analyses.forEach(a => a.domainScores.forEach(d => { domains[d.label] ||= []; domains[d.label].push(d.percent); }));
    assessments.push({ title: room.judul || 'Asesmen', instrument: type === 'peer_nomination' ? 'Sosiometri' : type === 'scale_5' ? 'Skala 1–5' : 'Ya/Tidak', kelas: room.targetLabels?.join(', ') || room.kelas || '', date: reportRecordDate(room,'assessments'), participants: Number(room.jumlahPeserta || room.participants?.length || 0), responses: valid.length, status: room.status || '', domains: Object.entries(domains).map(([name, values]) => ({ name, percent: Math.round(values.reduce((a,b) => a+b,0) / values.length) })) });
  }
  if (rejected) warnings.push(`${rejected} respons asesmen tidak valid atau tidak cocok dengan peserta dan tidak dihitung.`);
  const monthMap = new Map();
  const [startY,startM] = form.start.split('-').map(Number), [endY,endM] = form.end.split('-').map(Number);
  for (let y = startY, m = startM; y < endY || (y === endY && m <= endM); m === 12 ? (y++,m=1) : m++) monthMap.set(`${y}-${String(m).padStart(2,'0')}`, { month: `${y}-${String(m).padStart(2,'0')}`, cases: 0, lateness: 0, sessions: 0, requests: 0, reports: 0, letters: 0, assessments: 0 });
  Object.entries(filtered).forEach(([kind, rows]) => rows.forEach(row => { const month = monthMap.get(reportRecordDate(row,kind).slice(0,7)); if (month) month[kind]++; }));
  assessments.forEach(row => { const month = monthMap.get(row.date.slice(0,7)); if (month) month.assessments++; });
  const repeated = groupRows(filtered.lateness, row => identity(row),identity).filter(row => row.count > 1).length;
  const totalPoints = filtered.cases.reduce((sum,r) => sum + (Number.isFinite(Number(r.poin)) ? Number(r.poin) : 0), 0);
  const evidenceOnly = [...roster.values()].filter(s => s.source === 'Identitas pada catatan kegiatan').length;
  if (evidenceOnly) warnings.push(`${evidenceOnly} identitas siswa hanya ditemukan pada catatan kegiatan, bukan penempatan tahun. Jumlah siswa merupakan jumlah yang dapat diidentifikasi.`);
  const summary = { students: roster.size, classes: new Set([...roster.values()].map(s => s.kelas).filter(Boolean)).size, cases: filtered.cases.length, caseStudents: unique(filtered.cases,identity), annualPoints: totalPoints, lateness: filtered.lateness.length, lateStudents: unique(filtered.lateness,identity), repeatedLateStudents: repeated, sessions: filtered.sessions.length, counselingStudents: unique(filtered.sessions,identity), completedSessions: filtered.sessions.filter(r => String(r.status).toLowerCase() === 'selesai').length, scheduledSessions: filtered.sessions.filter(r => !done(r.status)).length, requests: filtered.requests.length, assessments: assessments.length, participants: assessments.reduce((n,r) => n+r.participants,0), responses: assessments.reduce((n,r) => n+r.responses,0), letters: filtered.letters.length, reports: filtered.reports.length, processedReports: linkedReports.length, pendingReports: filtered.reports.length - linkedReports.length, openCases: filtered.cases.filter(r => !done(r.status)).length };
  // Never serialize raw notes, chronology, counseling topics, answers, contacts,
  // or individual assessment outcomes into either public report or appendix.
  const main = { schemaVersion: 1, year: form.year, start: form.start, end: form.end, generatedAt: new Date(generatedAt).getTime(), inProgress: form.end >= witaDate(generatedAt), summary, monthly: [...monthMap.values()], breakdowns: { caseCategory: groupRows(filtered.cases,'kategori',identity), caseClass: groupRows(filtered.cases,'kelas',identity), latenessClass: groupRows(filtered.lateness,'kelas',identity), sessionType: groupRows(filtered.sessions,'jenisLayanan',identity), sessionStatus: groupRows(filtered.sessions,'status',identity), requestStatus: groupRows(filtered.requests,'status',identity), letterType: groupRows(filtered.letters,'type',identity), reportCategory: groupRows(filtered.reports,'kategori',identity) }, assessments, warnings, methodology: ['Tanggal kejadian/layanan menjadi dasar periode; bila tidak ada tanggal, label tahun ajaran digunakan.', 'Asesmen dikelompokkan menurut tanggal pembuatan room; hasil hanya dari respons valid dalam periode. Peserta dan respons adalah jumlah per pelaksanaan, bukan siswa unik.', 'Kelas kegiatan menggunakan kelas yang tersimpan saat pencatatan. Riwayat kelas digunakan untuk jumlah siswa; data historis yang belum lengkap diberi catatan.', 'Laporan wali kelas dan kasus dihitung sebagai dua tahap alur kerja, tidak dijumlahkan menjadi total kejadian pelanggaran.', 'Poin tahunan berasal dari kasus pada periode ini. Poin kumulatif siswa tidak direset dan tidak dipakai sebagai poin tahunan.', 'Data yang dihapus sebelum rekap tidak dapat direkonstruksi. Rekap mencerminkan data yang tersedia saat dimuat.'] };
  return { main, annex: annex.sort((a,b) => a.date.localeCompare(b.date) || a.kind.localeCompare(b.kind)) };
}
export const SUMMARY_LABELS = { students: 'Siswa teridentifikasi', classes: 'Rombel teridentifikasi', cases: 'Kejadian pelanggaran', caseStudents: 'Siswa terkait pelanggaran', annualPoints: 'Poin pelanggaran tahun ini', lateness: 'Kejadian keterlambatan', lateStudents: 'Siswa tercatat terlambat', repeatedLateStudents: 'Siswa terlambat lebih dari sekali', sessions: 'Sesi konseling tercatat', counselingStudents: 'Siswa dilayani konseling', completedSessions: 'Sesi konseling selesai', scheduledSessions: 'Sesi konseling belum selesai', requests: 'Pengajuan konseling', assessments: 'Pelaksanaan asesmen', participants: 'Peserta per pelaksanaan', responses: 'Respons asesmen valid', letters: 'Surat diterbitkan', reports: 'Laporan wali kelas diterima', processedReports: 'Laporan wali kelas diproses/terhubung', pendingReports: 'Laporan wali kelas menunggu', openCases: 'Kasus belum ditutup' };
export const BREAKDOWN_LABELS = { caseCategory: 'Pelanggaran menurut kategori', caseClass: 'Pelanggaran menurut kelas saat kejadian', latenessClass: 'Keterlambatan menurut kelas', sessionType: 'Konseling menurut jenis layanan', sessionStatus: 'Konseling menurut status', requestStatus: 'Pengajuan konseling menurut status', letterType: 'Persuratan menurut jenis', reportCategory: 'Laporan wali kelas menurut kategori' };
