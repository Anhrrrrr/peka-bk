import { isActiveStudent } from '../../functions/src/academicYearModel.js';
export { isActiveStudent };

export function assertCurrentStudent(current, selected) {
  if (!isActiveStudent(current)) throw new Error('Siswa sudah tidak aktif. Muat ulang daftar siswa.');
  if (current.kelas !== selected.kelas || (current.tahunAjaran || '') !== (selected.tahunAjaran || '')) {
    throw new Error('Penempatan siswa sudah berubah. Muat ulang halaman sebelum mencatat layanan.');
  }
}
