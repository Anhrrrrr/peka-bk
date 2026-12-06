import test, { mock } from 'node:test';
import assert from 'node:assert/strict';

if (typeof mock.module !== 'function') {
  throw new Error('Run npm test with --experimental-test-module-mocks.');
} else {
  const records = new Map();
  let nextCase = 0;
  const deleted = Symbol('deleteField');
  const db = {};
  const auth = { currentUser: { uid: 'guru-bk' } };
  const path = (...parts) => parts.map((part) => typeof part === 'string' ? part : part.path).filter(Boolean).join('/');
  const ref = (value) => ({ path: value, id: value.split('/').at(-1) });
  const collection = (_db, name) => ref(name);
  const doc = (...parts) => ref(parts.length === 1 ? `${parts[0].path}/case-${++nextCase}` : path(...parts));
  const snapshot = (reference) => {
    const value = records.get(reference.path);
    return { exists: () => value !== undefined, data: () => structuredClone(value) };
  };
  async function runTransaction(_db, work) {
    const writes = [];
    const tx = {
      get: async (reference) => snapshot(reference),
      set: (reference, data) => writes.push(['set', reference.path, data]),
      update: (reference, data) => writes.push(['update', reference.path, data]),
      delete: (reference) => writes.push(['delete', reference.path]),
    };
    const result = await work(tx);
    for (const [kind, key, data] of writes) {
      if (kind === 'delete') { records.delete(key); continue; }
      const value = kind === 'set' ? {} : { ...records.get(key) };
      for (const [field, item] of Object.entries(data)) {
        if (item === deleted) delete value[field];
        else value[field] = item;
      }
      records.set(key, value);
    }
    return result;
  }

  mock.module('firebase/firestore', { exports: {
    collection, doc, runTransaction,
    deleteField: () => deleted,
    serverTimestamp: () => 'server-time',
  } });
  mock.module(new URL('../src/lib/firebase.js', import.meta.url), { exports: { db, auth } });
  const { createCase, deleteCase } = await import('../src/lib/cases.js');

  const student = { id: 's1', nama: 'Siswa A', nisn: '12345', kelas: 'X-A', tahunAjaran: '2026/2027' };
  const input = { student, kategori: 'Kedisiplinan', poin: 5, tanggal: '2026-11-17', lokasi: 'Sekolah', kronologi: 'Kejadian', tindakLanjut: '' };
  const seed = () => {
    records.clear();
    records.set('students/s1', { ...student, status: 'aktif', poinPelanggaran: 0, ditandai: false });
    records.set('students/s2', { nama: 'Siswa B', kelas: 'X-A', poinPelanggaran: 9, ditandai: true });
    records.set('violation_reports/r1', { studentId: 's1', status: 'dikirim' });
  };

  test('laporan hanya menjadi satu kasus dan poin tidak ditambah dua kali', async () => {
    seed();
    const id = await createCase({ ...input, reportId: 'r1' });
    assert.equal(records.get('students/s1').poinPelanggaran, 5);
    assert.equal(records.get('violation_reports/r1').caseId, id);
    await assert.rejects(createCase({ ...input, reportId: 'r1' }), /sudah diproses/);
    assert.equal(records.get('students/s1').poinPelanggaran, 5);
    assert.equal([...records.keys()].filter((key) => key.startsWith('cases/')).length, 1);
  });

  test('laporan untuk siswa lain ditolak tanpa mengubah poin atau status', async () => {
    seed();
    records.get('violation_reports/r1').studentId = 's2';
    await assert.rejects(createCase({ ...input, reportId: 'r1' }), /tidak sesuai/);
    assert.equal(records.get('students/s1').poinPelanggaran, 0);
    assert.equal(records.get('violation_reports/r1').status, 'dikirim');
  });

  test('hapus kasus mengurangi poin dan membuka lagi laporan yang masih terhubung', async () => {
    seed();
    const id = await createCase({ ...input, reportId: 'r1' });
    await deleteCase({ id, studentId: 's2' });
    assert.equal(records.get('students/s1').poinPelanggaran, 0);
    assert.equal(records.get('students/s2').poinPelanggaran, 9);
    assert.deepEqual(records.get('violation_reports/r1'), { studentId: 's1', status: 'dikirim' });
    await deleteCase({ id, studentId: 's1' });
    assert.equal(records.get('students/s1').poinPelanggaran, 0);
  });

  test('hapus kasus lama tidak mengubah laporan yang sudah menunjuk kasus lain', async () => {
    seed();
    const id = await createCase({ ...input, reportId: 'r1' });
    records.get('violation_reports/r1').caseId = 'case-baru';
    await deleteCase({ id, studentId: 's1' });
    assert.equal(records.get('violation_reports/r1').caseId, 'case-baru');
    assert.equal(records.get('violation_reports/r1').status, 'diproses');
  });
}
