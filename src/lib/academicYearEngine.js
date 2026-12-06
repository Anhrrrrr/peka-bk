import { isActiveStudent, parseSchoolYear, placementError, studentTransition, suggestPlacement } from '../../functions/src/academicYearModel.js';

class AcademicYearError extends Error {
  constructor(code, message) { super(message); this.name = 'AcademicYearError'; this.code = code; }
}
const fail = (message) => { throw new AcademicYearError('failed-precondition', message); };
const fingerprint = async students => {
  const canonical = JSON.stringify(students.map(s => [s.id, s.nama || '', s.kelas || '', s.status || 'aktif', s.tahunAjaran || '']).sort((a,b) => a[0].localeCompare(b[0])));
  const hash = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(canonical));
  return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('');
};
const yearRef = (db, label) => db.collection('academic_years').doc(String(parseSchoolYear(label)));

export async function handleAcademicYear(request, db) {
  if (!request.auth) throw new AcademicYearError('unauthenticated', 'Silakan masuk kembali.');
  const input = request.data || {};
  if (!['prepare', 'save', 'activate', 'admit'].includes(input.action)) throw new AcademicYearError('invalid-argument', 'Tindakan tidak dikenal.');
  return db.runTransaction(async tx => {
    const configRef = db.doc('school_settings/academic_year');
    const [profileSnap, configSnap] = await Promise.all([tx.get(db.doc(`users/${request.auth.uid}`)), tx.get(configRef)]);
    if (profileSnap.data()?.role !== 'guru_bk' || profileSnap.data()?.aktif === false) throw new AcademicYearError('permission-denied', 'Hanya Guru BK aktif yang dapat mengelola tahun ajaran.');
    const config = configSnap.data() || {};
    const stamp = { diperbaruiPada: db.serverTimestamp(), diperbaruiOleh: request.auth.uid };
    if (input.action === 'admit') {
      const s = input.student || {};
      const nama = String(s.nama || '').trim(), kelas = String(s.kelas || '').trim(), nisn = String(s.nisn || '').trim();
      if (nama.length < 2 || nama.length > 150 || !gradeValid(kelas) || nisn.length > 20 || !['', 'L', 'P'].includes(s.jenisKelamin || '')) throw new AcademicYearError('invalid-argument', 'Lengkapi nama, kelas bertingkat X–XII, dan identitas siswa dengan benar.');
      const target = input.target === 'persiapan' ? config.draftYear : config.activeYear;
      if (input.target === 'persiapan' && !target) fail('Belum ada tahun ajaran persiapan.');
      if (nisn) {
        const existing = await tx.get(db.collection('students').where('nisn', '==', nisn));
        if (!existing.empty) fail('NISN sudah terdaftar. Periksa data siswa aktif, persiapan, atau alumni.');
      }
      const studentRef = db.collection('students').doc();
      tx.create(studentRef, { nama, kelas, nisn, jenisKelamin: s.jenisKelamin || '', status: input.target === 'persiapan' ? 'pendaftaran' : 'aktif', tahunAjaran: target || '', riwayatKelas: target ? { [target]: { kelas, hasil: input.target === 'persiapan' ? 'pendaftaran' : 'berjalan' } } : {}, ditandai: false, poinPelanggaran: 0, dibuatPada: db.serverTimestamp(), ...stamp });
      return { id: studentRef.id };
    }
    let source = config.activeYear || String(input.sourceYear || '');
    let target;
    try { const start = parseSchoolYear(source); target = `${start + 1}/${start + 2}`; } catch (e) { throw new AcademicYearError('invalid-argument', e.message); }
    // Activation retries are idempotent even when the first response was lost.
    if (input.action === 'activate' && input.targetYear === config.activeYear) return { success: true, alreadyActivated: true };
    if (input.action !== 'prepare' && input.targetYear !== target) fail('Tahun ajaran telah berubah. Muat ulang halaman.');
    if (config.draftYear && config.draftYear !== target) fail('Ada tahun persiapan lain yang belum selesai.');
    const draftRef = yearRef(db, target);
    const [draftSnap, studentsSnap] = await Promise.all([tx.get(draftRef), tx.get(db.collection('students'))]);
    const draft = draftSnap.data();
    const all = studentsSnap.docs.map(d => ({ ...d.data(), id: d.id }));
    const students = all.filter(isActiveStudent);
    const admissions = all.filter(s => s.status === 'pendaftaran' && s.tahunAjaran === target);
    if (students.some(s => s.tahunAjaran && s.tahunAjaran !== source)) fail('Ada siswa aktif dengan tahun ajaran berbeda. Koreksi datanya sebelum melanjutkan.');
    if (draft && draft.status !== 'persiapan') fail('Tahun tujuan sudah pernah diaktifkan.');
    const initializing = !config.activeYear && input.action === 'prepare' && !draft;
    const roster = await fingerprint([...students.map(s => initializing ? { ...s, tahunAjaran: source } : s), ...admissions]);
    if (input.action === 'prepare') {
      if (draft) return { targetYear: target, existing: true };
      const decisions = Object.fromEntries(students.map(s => [s.id, { kelasAsal: s.kelas || '', ...suggestPlacement(s) }]));
      ensureSize(decisions);
      // Establish the source year for legacy pupils without changing their class,
      // status, points, or any previously recorded historical placement.
      if (initializing) for (const s of students) tx.update(db.collection('students').doc(s.id), {
        tahunAjaran: source,
        riwayatKelas: { ...(s.riwayatKelas || {}), [source]: { kelas: s.kelas || '', hasil: 'berjalan' } },
        ...stamp,
      });
      tx.set(draftRef, { label: target, sourceYear: source, status: 'persiapan', revision: 1, decisions, roster, dibuatPada: db.serverTimestamp(), ...stamp });
      if (!config.activeYear) tx.set(yearRef(db, source), { label: source, status: 'aktif', ...stamp });
      tx.set(configRef, { activeYear: source, draftYear: target, ...stamp });
      return { targetYear: target };
    }
    if (!draft) fail('Siapkan tahun ajaran terlebih dahulu.');
    if (input.revision !== draft.revision) fail('Draf telah diubah pengguna lain. Muat ulang sebelum menyimpan.');
    if (input.action === 'save') {
      const incoming = input.decisions || {};
      const decisions = Object.fromEntries(students.map(s => {
        const supplied = incoming[s.id];
        const decision = supplied?.kelasAsal === (s.kelas || '') ? { hasil: String(supplied.hasil || ''), kelasTujuan: String(supplied.kelasTujuan || '').trim() } : suggestPlacement(s);
        if (decision.kelasTujuan.length > 50 || decision.hasil.length > 20) throw new AcademicYearError('invalid-argument', 'Data keputusan terlalu panjang.');
        return [s.id, { kelasAsal: s.kelas || '', ...decision }];
      }));
      ensureSize(decisions);
      tx.update(draftRef, { decisions, roster, revision: draft.revision + 1, ...stamp });
      return { success: true };
    }
    if (roster !== draft.roster) fail('Daftar siswa berubah. Periksa dan simpan ulang draf sebelum aktivasi.');
    const errors = students.map(s => placementError(s, draft.decisions?.[s.id])).filter(Boolean);
    if (errors.length) fail(`${errors.length} siswa belum memiliki keputusan yang valid.`);
    if (admissions.some(s => !gradeValid(s.kelas))) fail('Ada siswa baru dengan kelas tujuan tidak valid.');
    // Read all data before queuing writes; commit is all-or-nothing.
    for (const s of students) tx.update(db.collection('students').doc(s.id), { ...studentTransition(s, draft.decisions[s.id], source, target), ...stamp });
    for (const s of admissions) tx.update(db.collection('students').doc(s.id), { status: 'aktif', riwayatKelas: { ...(s.riwayatKelas || {}), [target]: { kelas: s.kelas, hasil: 'berjalan' } }, ...stamp });
    const summary = { naik: 0, tinggal: 0, lulus: 0, pindah: 0, keluar: 0, baru: admissions.length };
    students.forEach(s => summary[draft.decisions[s.id].hasil]++);
    tx.update(yearRef(db, source), { status: 'arsip', ...stamp });
    tx.update(draftRef, { status: 'aktif', summary, revision: draft.revision + 1, diaktifkanPada: db.serverTimestamp(), diaktifkanOleh: request.auth.uid, ...stamp });
    tx.set(configRef, { activeYear: target, draftYear: '', ...stamp });
    return { success: true, summary };
  });
}
function gradeValid(kelas) { return /^(XII|XI|X|12|11|10)(?=$|[\s.\-/])/i.test(kelas) && kelas.length <= 50; }
function ensureSize(decisions) {
  if (new TextEncoder().encode(JSON.stringify(decisions)).length > 800000) throw new AcademicYearError('resource-exhausted', 'Jumlah data melebihi kapasitas satu draf. Hubungi pengelola PEKA.');
}
