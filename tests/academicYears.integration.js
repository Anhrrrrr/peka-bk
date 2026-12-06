// Run only against the local demo emulator:
// FIRESTORE_EMULATOR_HOST=127.0.0.1:8089 node --test tests/academicYears.integration.js
import test, { beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { doc as webDoc, runTransaction as webTransaction, updateDoc, setDoc, deleteDoc, writeBatch, serverTimestamp, increment } from 'firebase/firestore';
import { nextRosterSettings } from '../src/lib/studentRoster.js';
import { buildStudentEditPayload } from '../src/lib/studentEdit.js';
import { academicYearDatabase } from '../src/lib/academicYearDatabase.js';
import { handleAcademicYear } from '../src/lib/academicYearEngine.js';
const require = createRequire(new URL('../functions/package.json', import.meta.url));
const { initializeApp, deleteApp } = require('firebase-admin/app');
const { getFirestore } = require('firebase-admin/firestore');
assert.equal(process.env.FIRESTORE_EMULATOR_HOST, '127.0.0.1:8089', 'Integration tests require the isolated local emulator; never production.');
const projectId = 'demo-peka';
const endpoint = 'http://127.0.0.1:8089';
const app = initializeApp({ projectId }, 'peka-integration');
const db = getFirestore(app);
const environment = await initializeTestEnvironment({
  projectId,
  firestore: { host: '127.0.0.1', port: 8089, rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8') },
});
const web = environment.authenticatedContext('bk').firestore();
const callAs = (uid, data) => handleAcademicYear({ auth: uid ? { uid } : null, data }, academicYearDatabase(uid === 'bk' ? web : environment.authenticatedContext(uid).firestore()));
const call = data => callAs('bk', data);
const read = async path => (await db.doc(path).get()).data();
const prepare = () => call({ action: 'prepare', sourceYear: '2026/2027' });
const activate = async () => call({ action: 'activate', targetYear: '2027/2028', revision: (await read('academic_years/2027')).revision });
const pupils = {
  a: { nama: 'Siswa Uji A', nisn: '10001', kelas: 'X-A', status: 'aktif', poinPelanggaran: 35, ditandai: true },
  b: { nama: 'Siswa Uji B', nisn: '10002', kelas: 'XI TKJ 1', status: 'aktif', poinPelanggaran: 20 },
  c: { nama: 'Siswa Uji C', nisn: '10003', kelas: 'XII-A', status: 'aktif', poinPelanggaran: 80 },
};
beforeEach(async () => {
  const response = await fetch(`${endpoint}/emulator/v1/projects/${projectId}/databases/(default)/documents`, { method: 'DELETE' });
  assert.equal(response.ok, true);
  const batch = db.batch();
  batch.set(db.doc('users/bk'), { nama: 'Guru BK Uji', role: 'guru_bk', aktif: true });
  batch.set(db.doc('users/wali'), { nama: 'Wali Uji', role: 'wali_kelas', kelasAmpu: 'X-A', aktif: true });
  batch.set(db.doc('users/nonaktif'), { role: 'guru_bk', aktif: false });
  Object.entries(pupils).forEach(([id, data]) => batch.set(db.doc(`students/${id}`), data));
  await batch.commit();
});
after(async () => { await environment.cleanup(); await deleteApp(app); });

function token(uid) {
  const now = Math.floor(Date.now() / 1000);
  const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
  return `${encode({ alg: 'none', typ: 'JWT' })}.${encode({ sub: uid, user_id: uid, aud: projectId, iss: `https://securetoken.google.com/${projectId}`, iat: now, exp: now + 3600, auth_time: now, firebase: { sign_in_provider: 'custom' } })}.`;
}
async function rest(uid, path, patch) {
  const fields = patch && Object.fromEntries(Object.entries(patch).map(([key, value]) => [key, typeof value === 'number' ? { integerValue: String(value) } : { stringValue: value }]));
  const mask = patch ? '?' + Object.keys(patch).map(key => `updateMask.fieldPaths=${encodeURIComponent(key)}`).join('&') : '';
  const response = await fetch(`${endpoint}/v1/projects/${projectId}/databases/(default)/documents/${path}${mask}`, {
    method: patch ? 'PATCH' : 'GET',
    headers: { ...(uid ? { Authorization: `Bearer ${token(uid)}` } : {}), 'Content-Type': 'application/json' },
    ...(patch ? { body: JSON.stringify({ fields }) } : {}),
  });
  return { status: response.status, data: await response.json() };
}

test('real transaction prepares without promotions, then activates all pupils and preserves points', async () => {
  await prepare();
  assert.equal((await read('students/a')).kelas, 'X-A');
  assert.equal((await read('students/c')).status, 'aktif');
  assert.equal((await read('school_settings/academic_year')).activeYear, '2026/2027');
  const result = await activate();
  assert.deepEqual(result.summary, { naik: 2, tinggal: 0, lulus: 1, pindah: 0, keluar: 0, baru: 0 });
  assert.equal((await read('students/a')).kelas, 'XI-A');
  assert.equal((await read('students/a')).poinPelanggaran, 35);
  assert.equal((await read('students/c')).status, 'lulus');
  assert.equal((await read('students/c')).poinPelanggaran, 80);
  assert.equal((await read('academic_years/2026')).status, 'arsip');
  assert.equal((await activate()).alreadyActivated, true);
});

test('real transaction rejects stale roster and activates admissions only after a saved review', async () => {
  await prepare();
  const added = await call({ action: 'admit', target: 'persiapan', student: { nama: 'Siswa Baru Uji', kelas: 'X-B', nisn: '20001', jenisKelamin: 'P' } });
  assert.equal((await read(`students/${added.id}`)).status, 'pendaftaran');
  await assert.rejects(activate(), e => e.code === 'failed-precondition');
  assert.equal((await read('students/a')).kelas, 'X-A');
  const draft = await read('academic_years/2027');
  draft.decisions.b = { kelasAsal: 'XI TKJ 1', hasil: 'tinggal', kelasTujuan: 'XI TKJ 2' };
  await call({ action: 'save', targetYear: '2027/2028', revision: draft.revision, decisions: draft.decisions });
  const result = await activate();
  assert.equal(result.summary.baru, 1);
  assert.equal((await read('students/b')).kelas, 'XI TKJ 2');
  assert.equal((await read('students/b')).poinPelanggaran, 20);
  assert.equal((await read(`students/${added.id}`)).status, 'aktif');
});

test('two simultaneous activations commit one promotion and one idempotent response', async () => {
  await prepare();
  const results = await Promise.all([activate(), activate()]);
  assert.equal(results.filter(r => r.alreadyActivated).length, 1);
  assert.equal((await read('students/a')).kelas, 'XI-A');
  assert.equal((await read('students/a')).poinPelanggaran, 35);
});

test('invalid decisions abort the entire real transaction', async () => {
  await prepare();
  const draft = await read('academic_years/2027');
  draft.decisions.b = { kelasAsal: 'XI TKJ 1', hasil: 'tinggal', kelasTujuan: 'XII TKJ 1' };
  await call({ action: 'save', targetYear: '2027/2028', revision: draft.revision, decisions: draft.decisions });
  await assert.rejects(activate());
  for (const [id, original] of Object.entries(pupils)) {
    const current = await read(`students/${id}`);
    assert.equal(current.kelas, original.kelas);
    assert.equal(current.status, original.status);
    assert.equal(current.poinPelanggaran, original.poinPelanggaran);
  }
});

test('free-plan authorization denies wali, inactive BK, and signed-out callers', async () => {
  for (const uid of ['wali', 'nonaktif']) {
    await assert.rejects(callAs(uid, { action: 'prepare', sourceYear: '2026/2027' }), e => e.code === 'permission-denied');
  }
  await assert.rejects(handleAcademicYear({ data: { action: 'prepare' } }, academicYearDatabase(web)), e => e.code === 'unauthenticated');
  assert.equal(await read('school_settings/academic_year'), undefined);
});

test('Firestore rules isolate year administration and preserve lifecycle fields', async () => {
  await prepare();
  assert.equal((await rest('bk', 'school_settings/academic_year')).status, 200);
  assert.equal((await rest('wali', 'school_settings/academic_year')).status, 200);
  assert.equal((await rest(null, 'school_settings/academic_year')).status, 403);
  assert.equal((await rest('bk', 'academic_years/2027', { status: 'aktif' })).status, 403);
  assert.equal((await rest('bk', 'school_settings/academic_year', { activeYear: '2027/2028' })).status, 403);
  assert.equal((await rest('bk', 'students/a', { status: 'lulus' })).status, 403);
  assert.equal((await rest('bk', 'students/a', { tahunAjaran: '2027/2028' })).status, 403);
  assert.equal((await rest('bk', 'students/a', { poinPelanggaran: 40 })).status, 200);
  assert.equal((await rest('wali', 'students/a', { poinPelanggaran: 0 })).status, 403);
  assert.equal((await rest('wali', 'students/a')).status, 200);
  assert.equal((await rest('wali', 'students/b')).status, 403);
});

test('year preparation handles a school-sized roster in one real transaction', async () => {
  const batch = db.batch();
  for (let i = 0; i < 600; i++) batch.set(db.collection('students').doc(`scale-${i}`), { nama: `Uji ${i}`, kelas: 'X RPL 1', status: 'aktif', poinPelanggaran: i % 30 });
  await batch.commit();
  await prepare();
  const result = await activate();
  assert.equal(result.summary.naik, 602);
  assert.equal((await read('students/scale-599')).kelas, 'XI RPL 1');
  assert.equal((await read('students/scale-599')).poinPelanggaran, 29);
});

test('roster writes cannot bypass the shared version; a versioned import and delete succeed', async () => {
  await prepare();
  await assert.rejects(updateDoc(webDoc(web, 'students/a'), { nama: 'Ubah tanpa versi' }), e => e.code === 'permission-denied');
  await assert.rejects(setDoc(webDoc(web, 'students/new-import'), { nama: 'Baru tanpa versi', kelas: 'X-B', status: 'aktif', tahunAjaran: '2026/2027' }), e => e.code === 'permission-denied');
  await assert.rejects(deleteDoc(webDoc(web, 'students/a')), e => e.code === 'permission-denied');
  const imported = writeBatch(web);
  imported.set(webDoc(web, 'students/new-import'), { nama: 'Impor Uji', kelas: 'X-B', status: 'aktif', tahunAjaran: '2026/2027', poinPelanggaran: 0 });
  imported.update(webDoc(web, 'school_settings/academic_year'), { rosterVersion: increment(1) });
  await imported.commit();
  await assert.rejects(activate(), e => e.code === 'failed-precondition');
  await webTransaction(web, async transaction => {
    const ref = webDoc(web, 'school_settings/academic_year');
    const settings = await transaction.get(ref);
    transaction.delete(webDoc(web, 'students/new-import'));
    transaction.set(ref, nextRosterSettings(settings.data()));
  });
  assert.equal(await read('students/new-import'), undefined);
});

test('wali identity correction bumps roster without gaining year-administration access', async () => {
  await prepare();
  const wali = environment.authenticatedContext('wali').firestore();
  await webTransaction(wali, async transaction => {
    const studentRef = webDoc(wali, 'students/a');
    const settingsRef = webDoc(wali, 'school_settings/academic_year');
    const [student, settings] = await Promise.all([transaction.get(studentRef), transaction.get(settingsRef)]);
    transaction.update(studentRef, {
      ...buildStudentEditPayload({ ...student.data(), nama: 'Nama Siswa Dikoreksi' }),
      dataKontakDiperbaruiOleh: 'wali', dataKontakDiperbaruiPada: serverTimestamp(),
    });
    transaction.set(settingsRef, nextRosterSettings(settings.data()));
  });
  assert.equal((await read('students/a')).nama, 'Nama Siswa Dikoreksi');
  assert.equal((await read('students/a')).poinPelanggaran, 35);
  await assert.rejects(activate(), e => e.code === 'failed-precondition');
  await assert.rejects(updateDoc(webDoc(wali, 'school_settings/academic_year'), { activeYear: '2027/2028' }), e => e.code === 'permission-denied');
});
