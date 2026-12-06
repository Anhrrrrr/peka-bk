/**
 * Helper tanggal lokal (WITA, UTC+8).
 *
 * PENTING: jangan memakai `new Date().toISOString().slice(0, 10)` untuk tanggal
 * yang disimpan sebagai data. `toISOString()` selalu UTC, sedangkan sekolah
 * berjalan di WITA (UTC+8). Antara pukul 00:00–07:59 WITA nilainya masih
 * tanggal kemarin, sehingga laporan pagi tercatat sehari lebih awal dan tidak
 * ditemukan oleh query `where("tanggal", "==", localDate())`.
 */

/** Kembalikan YYYY-MM-DD berdasarkan tanggal LOKAL perangkat (bukan UTC). */
export function localDate(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

/** Kembalikan HH:MM berdasarkan waktu LOKAL perangkat. */
export function localTime(date = new Date()) {
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}
