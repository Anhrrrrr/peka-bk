import test from 'node:test';
import assert from 'node:assert/strict';
import { LETTER_TYPES, initialLetterForm, validateLetter, buildLetterHtml } from '../src/lib/letterTemplates.js';

test('autofill copies student identity without mutating student', () => {
  const student = Object.freeze({ nama: 'SISWA UJI', nisn: '0012345678', kelas: 'X UJI', namaOrangTua: 'ORTU UJI' });
  const form = initialLetterForm(student, { nama: 'GURU UJI' });
  assert.equal(form.nisn, '0012345678');
  assert.equal(form.namaOrangTua, 'ORTU UJI');
  assert.equal(form.namaGuru, 'GURU UJI');
  assert.equal(form.keputusan, '');
});

test('all templates escape user text and contain no executable script', () => {
  for (const { id } of LETTER_TYPES) {
    const html = buildLetterHtml(id, initialLetterForm({ nama: '<script>alert(1)</script>', nisn: '001', kelas: 'X' }));
    assert.ok(html.includes('&lt;script&gt;'));
    assert.ok(!html.includes('<script>'));
  }
});

test('mandatory fields, real dates and attendance row bounds are validated', () => {
  const form = initialLetterForm({ nama: 'UJI', nisn: '001', kelas: 'X' });
  assert.deepEqual(validateLetter('wajib_lapor', form), []);
  assert.ok(validateLetter('panggilan', form).length > 0);
  assert.ok(validateLetter('pengembalian', form).length > 0);
  assert.ok(validateLetter('wajib_lapor', { ...form, tanggalSurat: '2026-02-30' }).length > 0);
  assert.ok(validateLetter('wajib_lapor', { ...form, jumlahBaris: '21' }).length > 0);
  assert.equal((buildLetterHtml('wajib_lapor', form).match(/<tr>/g) || []).length, 21);
});
