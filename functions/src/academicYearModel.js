// Pure domain rules shared by the callable, UI, and tests.
export const OUTCOME_LABELS = { naik: 'Naik kelas', tinggal: 'Tinggal kelas', lulus: 'Lulus', pindah: 'Pindah sekolah', keluar: 'Keluar' };
export function isActiveStudent(student) {
  return !student.status || student.status === 'aktif';
}
export function parseSchoolYear(label) {
  const match = /^(\d{4})\/(\d{4})$/.exec(String(label));
  if (!match || Number(match[1]) < 1900 || Number(match[1]) > 9997 || Number(match[2]) !== Number(match[1]) + 1) throw new Error('Tahun ajaran harus berformat 2026/2027 dengan tahun berurutan.');
  return Number(match[1]);
}
export function gradeOf(kelas) {
  const match = /^(XII|XI|X|12|11|10)(?=$|[\s.\-/])/i.exec(String(kelas).trim());
  return match ? ({ X: 10, XI: 11, XII: 12 }[match[1].toUpperCase()] || Number(match[1])) : null;
}
export function suggestPlacement(student) {
  const kelas = String(student.kelas || '').trim();
  const grade = gradeOf(kelas);
  if (grade === 12) return { hasil: 'lulus', kelasTujuan: '' };
  if (!grade) return { hasil: '', kelasTujuan: '' };
  const numeric = /^\d/.test(kelas);
  return { hasil: 'naik', kelasTujuan: kelas.replace(/^(XI|X|11|10)(?=$|[\s.\-/])/i, numeric ? String(grade + 1) : grade === 10 ? 'XI' : 'XII') };
}
export function placementError(student, decision) {
  if (!decision || !Object.hasOwn(OUTCOME_LABELS, decision.hasil)) return 'Pilih hasil akhir.';
  const grade = gradeOf(student.kelas);
  if (decision.hasil === 'lulus' && grade !== 12) return 'Kelulusan hanya untuk kelas XII.';
  if (['naik', 'tinggal'].includes(decision.hasil)) {
    const destination = String(decision.kelasTujuan || '').trim();
    if (!destination || destination.length > 50) return 'Isi kelas tujuan (maksimal 50 karakter).';
    if (!grade) return 'Tingkat kelas asal harus diawali X, XI, XII, 10, 11, atau 12.';
    if (gradeOf(destination) !== (decision.hasil === 'naik' ? grade + 1 : grade)) return 'Tingkat kelas tujuan tidak sesuai hasil akhir.';
    if (decision.hasil === 'naik' && grade === 12) return 'Kelas XII tidak dapat dinaikkan ke tingkat berikutnya.';
  }
  return '';
}
export function studentTransition(student, decision, sourceYear, targetYear) {
  const error = placementError(student, decision);
  if (error) throw new Error(error);
  const active = ['naik', 'tinggal'].includes(decision.hasil);
  const history = { ...(student.riwayatKelas || {}) };
  // Retain the original placement even after a correction to current identity.
  history[sourceYear] = { ...(history[sourceYear] || {}), kelas: student.kelas || '', hasil: decision.hasil, tahunTujuan: targetYear };
  if (active) history[targetYear] = { kelas: decision.kelasTujuan.trim(), hasil: 'berjalan' };
  return {
    status: active ? 'aktif' : decision.hasil,
    kelas: active ? decision.kelasTujuan.trim() : student.kelas || '',
    tahunAjaran: active ? targetYear : sourceYear,
    riwayatKelas: history,
    ...(decision.hasil === 'lulus' ? { tahunLulus: sourceYear } : {}),
  };
}
