import test from 'node:test';
import assert from 'node:assert/strict';
import { gradeOf, isActiveStudent, parseSchoolYear, placementError, studentTransition, suggestPlacement } from '../functions/src/academicYearModel.js';
import { assertCurrentStudent } from '../src/lib/studentStatus.js';
import { handleAcademicYear } from '../src/lib/academicYearEngine.js';

// Transaction double: stage every write and publish only after the handler succeeds.
// This verifies handler decisions and atomic failures, not Firestore rules/network semantics.
function database(initial = {}) {
  let state = new Map(Object.entries(structuredClone(initial)));
  let nextId = 0;
  const doc = path => ({ path, id: path.split("/").at(-1) });
  const collection = path => ({ path, isQuery: true, doc: id => doc(`${path}/${id || `new-${++nextId}`}`), where: (field, op, value) => ({ path, isQuery: true, field, value }) });
  return {
    doc, collection, serverTimestamp: () => 'test-server-time',
    read: path => structuredClone(state.get(path)),
    put: (path, value) => state.set(path, structuredClone(value)),
    async runTransaction(work) {
      const pending = [];
      const result = await work({
        async get(ref) {
          assert.equal(pending.length, 0, 'transaction must finish reads before writes');
          const snapshot = (path, value) => ({ id: path.split('/').at(-1), exists: value !== undefined, data: () => structuredClone(value) });
          if (!ref.isQuery) return snapshot(ref.path, state.get(ref.path));
          const docs = [...state].filter(([path, value]) => path.startsWith(ref.path + '/') && path.split('/').length === ref.path.split('/').length + 1 && (!ref.field || value[ref.field] === ref.value)).map(([path,value]) => snapshot(path, value));
          return { docs, empty: docs.length === 0 };
        },
        set: (ref, value) => pending.push(['set', ref.path, value]),
        create: (ref, value) => pending.push(['create', ref.path, value]),
        update: (ref, value) => pending.push(['update', ref.path, value]),
      });
      const copy = new Map(state);
      pending.forEach(([op, path, value]) => {
        if (op === 'update') assert.ok(copy.has(path), `missing update target ${path}`);
        if (op === 'create') assert.ok(!copy.has(path));
        copy.set(path, op === 'update' ? { ...copy.get(path), ...value } : value);
      });
      state = copy;
      return result;
    },
  };
}
const request = data => ({ auth: { uid: 'bk' }, data });
function school(extra = {}) {
  return database({
    'users/bk': { role: 'guru_bk', aktif: true },
    'students/a': { nama: 'Ani', nisn: '12345', kelas: 'X-A', status: 'aktif', poinPelanggaran: 35, ditandai: true },
    'students/b': { nama: 'Budi', kelas: 'XII TKJ 1', status: 'aktif', poinPelanggaran: 80 },
    ...extra,
  });
}
const prepare = db => handleAcademicYear(request({ action: 'prepare', sourceYear: '2025/2026' }), db);
const savedDraft = db => db.read('academic_years/2026');
const activate = db => handleAcademicYear(request({ action: 'activate', targetYear: '2026/2027', revision: savedDraft(db).revision }), db);

test('recognizes Roman/numeric levels without confusing XII with X', () => {
  for (const [name, grade] of [['X-A',10],['XI TKJ 1',11],['XII.1',12],['10 RPL',10],['12-A',12]]) assert.equal(gradeOf(name),grade);
  for (const bad of ['XIV-A','110-A','A-X','']) assert.equal(gradeOf(bad),null);
  assert.deepEqual(suggestPlacement({ kelas: 'X T.E. 1' }), { hasil: 'naik', kelasTujuan: 'XI T.E. 1' });
  assert.deepEqual(suggestPlacement({ kelas: '11-A' }), { hasil: 'naik', kelasTujuan: '12-A' });
  assert.equal(suggestPlacement({ kelas: 'XII-A' }).hasil,'lulus');
  assert.equal(suggestPlacement({ kelas: 'Belum jelas' }).hasil,'');
});
test('rejects invalid years and inconsistent promotion decisions', () => {
  assert.equal(parseSchoolYear('2026/2027'),2026);
  for (const bad of ['2026/2028','26/27','0000/0001','2026-2027']) assert.throws(() => parseSchoolYear(bad));
  assert.ok(placementError({ kelas: 'XI-A' },{ hasil: 'lulus' }));
  assert.ok(placementError({ kelas: 'XII-A' },{ hasil: 'naik', kelasTujuan: 'X-A' }));
  assert.ok(placementError({ kelas: 'X-A' },{ hasil: 'tinggal', kelasTujuan: 'XI-B' }));
  assert.equal(placementError({ kelas: 'XII-A' },{ hasil: 'tinggal', kelasTujuan: 'XII-B' }), '');
});
test('transition retains prior placements and never includes a points reset', () => {
  const student = { kelas: 'XI-A', riwayatKelas: { '2024/2025': { kelas: 'X-A', hasil: 'naik' } }, poinPelanggaran: 40 };
  const patch = studentTransition(student,{ hasil: 'tinggal', kelasTujuan: 'XI-B' },'2025/2026','2026/2027');
  assert.equal(patch.riwayatKelas['2024/2025'].kelas,'X-A');
  assert.equal(patch.riwayatKelas['2025/2026'].kelas,'XI-A');
  assert.equal(patch.riwayatKelas['2026/2027'].kelas,'XI-B');
  assert.equal(Object.hasOwn(patch,'poinPelanggaran'),false);
  assert.equal(student.kelas,'XI-A');
  assert.equal(isActiveStudent({}),true);
  for (const status of ['pendaftaran','lulus','pindah','keluar']) assert.equal(isActiveStudent({status}),false);
});
test('preparation does not change class/points; activation promotes, graduates, and preserves identity', async () => {
  const db = school(); await prepare(db);
  assert.equal(db.read('students/a').kelas,'X-A');
  assert.equal(db.read('students/b').status,'aktif');
  assert.equal(db.read('students/a').tahunAjaran,'2025/2026');
  assert.equal(db.read('students/a').riwayatKelas['2025/2026'].kelas,'X-A');
  const result = await activate(db);
  assert.equal(result.summary.naik,1); assert.equal(result.summary.lulus,1);
  assert.equal(db.read('students/a').kelas,'XI-A');
  assert.equal(db.read('students/a').poinPelanggaran,35);
  assert.equal(db.read('students/a').ditandai,true);
  assert.equal(db.read('students/b').status,'lulus');
  assert.equal(db.read('students/b').tahunLulus,'2025/2026');
  assert.equal(db.read('students/b').poinPelanggaran,80);
  assert.equal(db.read('academic_years/2025').status,'arsip');
  assert.equal(db.read('school_settings/academic_year').activeYear,'2026/2027');
  const again = await activate(db);
  assert.equal(again.alreadyActivated,true);
  assert.equal(db.read('students/a').kelas,'XI-A');
});
test('unauthorized, inactive, or signed-out accounts cannot prepare or activate', async () => {
  for (const profile of [{role:'wali_kelas'},{role:'guru_bk',aktif:false},{}]) {
    const db=school({'users/bk':profile});
    await assert.rejects(prepare(db),e=>e.code==='permission-denied');
    assert.equal(db.read('school_settings/academic_year'),undefined);
  }
  await assert.rejects(handleAcademicYear({data:{action:'prepare'}},school()),e=>e.code==='unauthenticated');
});
test('stale roster or stale draft revision rejects activation without partial student changes', async () => {
  const db=school(); await prepare(db);
  db.put('students/c',{nama:'Cici',kelas:'XI-B',status:'aktif'});
  await assert.rejects(activate(db),e=>e.message.includes('Daftar siswa berubah'));
  assert.equal(db.read('students/a').kelas,'X-A');
  assert.equal(db.read('students/b').status,'aktif');
  await handleAcademicYear(request({action:'save',targetYear:'2026/2027',revision:1,decisions:savedDraft(db).decisions}),db);
  await assert.rejects(handleAcademicYear(request({action:'activate',targetYear:'2026/2027',revision:1}),db),e=>e.message.includes('pengguna lain'));
  await activate(db);
  assert.equal(db.read('students/c').kelas,'XII-B');
});
test('invalid exceptions prevent entire activation; valid retention/exit are recorded', async () => {
  const db=school(); await prepare(db);
  const decisions=savedDraft(db).decisions;
  decisions.a={kelasAsal:'X-A',hasil:'tinggal',kelasTujuan:'XI-B'};
  await handleAcademicYear(request({action:'save',targetYear:'2026/2027',revision:1,decisions}),db);
  await assert.rejects(activate(db),e=>e.message.includes('belum memiliki keputusan'));
  assert.equal(db.read('students/b').status,'aktif');
  decisions.a.kelasTujuan='X-B'; decisions.b={kelasAsal:'XII TKJ 1',hasil:'pindah',kelasTujuan:''};
  await handleAcademicYear(request({action:'save',targetYear:'2026/2027',revision:2,decisions}),db);
  await activate(db);
  assert.equal(db.read('students/a').kelas,'X-B');
  assert.equal(db.read('students/a').riwayatKelas['2025/2026'].hasil,'tinggal');
  assert.equal(db.read('students/b').status,'pindah');
});
test('admissions stay pending until reviewed and activated; duplicate NISN is refused', async () => {
  const db=school(); await prepare(db);
  const admit=student=>handleAcademicYear(request({action:'admit',target:'persiapan',student}),db);
  await assert.rejects(admit({nama:'Ani Baru',kelas:'X-A',nisn:'12345'}),e=>e.message.includes('NISN sudah'));
  const result=await admit({nama:'Dina',kelas:'X-B',nisn:'99999',jenisKelamin:'P'});
  assert.equal(db.read(`students/${result.id}`).status,'pendaftaran');
  await assert.rejects(activate(db),e=>e.message.includes('Daftar siswa berubah'));
  await handleAcademicYear(request({action:'save',targetYear:'2026/2027',revision:1,decisions:savedDraft(db).decisions}),db);
  await activate(db);
  const newStudent=db.read(`students/${result.id}`);
  assert.equal(newStudent.status,'aktif'); assert.equal(newStudent.kelas,'X-B');
  assert.equal(newStudent.riwayatKelas['2026/2027'].hasil,'berjalan');
});
test('next rollover excludes alumni and retains cumulative points across multiple years', async () => {
  const db=school(); await prepare(db); await activate(db);
  db.put('students/a',{...db.read('students/a'),poinPelanggaran:55});
  await handleAcademicYear(request({action:'prepare'}),db);
  const draft=db.read('academic_years/2027');
  assert.equal(draft.decisions.b,undefined);
  await handleAcademicYear(request({action:'activate',targetYear:'2027/2028',revision:1}),db);
  const student=db.read('students/a');
  assert.equal(student.kelas,'XII-A'); assert.equal(student.poinPelanggaran,55);
  assert.equal(student.riwayatKelas['2025/2026'].kelas,'X-A');
  assert.equal(student.riwayatKelas['2026/2027'].kelas,'XI-A');
});

test('stale service forms cannot record against a different cohort or an alumnus', () => {
  const selected = { kelas: 'XI-A', tahunAjaran: '2025/2026', status: 'aktif' };
  assert.doesNotThrow(() => assertCurrentStudent({ ...selected, poinPelanggaran: 90 }, selected));
  assert.throws(() => assertCurrentStudent({ ...selected, status: 'lulus' }, selected), /tidak aktif/);
  assert.throws(() => assertCurrentStudent({ ...selected, tahunAjaran: '2026/2027' }, selected), /berubah/);
  assert.throws(() => assertCurrentStudent({ ...selected, kelas: 'XII-A' }, selected), /berubah/);
});
