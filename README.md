# PEKA — Pelayanan Konseling Aktif

PEKA adalah aplikasi web berbahasa Indonesia untuk mendukung layanan Bimbingan dan Konseling (BK) di sekolah. Guru BK dan wali kelas dapat mengelola alur layanan mulai dari pengajuan siswa, pencatatan tindak lanjut, hingga penyusunan laporan tahunan. Tujuannya membantu petugas melihat riwayat layanan dan menyiapkan laporan tanpa menyusun ulang catatan dari berbagai berkas.

*PEKA is an Indonesian-language web application for school counseling workflows, student needs assessments, and annual reporting.*

## Siapa yang dapat menggunakan PEKA?

| Audiens | Penggunaan |
| --- | --- |
| Guru BK | Mengelola data siswa, asesmen, pengajuan konseling, kasus, persuratan, dan laporan tahunan. |
| Wali kelas | Mencatat keterlambatan dan mengirim laporan pelanggaran untuk kelas yang diampu. |
| Siswa | Membuka Ruang Siswa untuk mengajukan konseling atau mengikuti asesmen yang disiapkan Guru BK. |
| Pengembang dan fasilitator pelatihan | Mempelajari alur BK digital, menjalankan simulasi dengan data sintetis, dan menguji aplikasi. |

## Fitur

- **Data siswa dan tahun ajaran.** Impor Excel atau CSV, penempatan kelas, perubahan status, dan riwayat tahun ajaran.
- **Asesmen.** Angket Kebutuhan Peserta Didik (AKPD), sosiometri, dan instrumen kustom dengan pengisian melalui room berkode.
- **Konseling dan tindak lanjut.** Pengajuan jadwal, pencatatan sesi, catatan kasus, laporan pelanggaran, dan keterlambatan.
- **Dokumen layanan.** Templat surat dengan ruang tanda tangan manual serta laporan tahunan dengan ekspor PDF dan Excel.

## Mulai menggunakan repositori

| Tujuan | Panduan |
| --- | --- |
| Mempraktikkan alur Guru BK dan wali kelas dengan contoh rekaan | [Panduan praktik BK](docs/panduan-praktik-bk.md) |
| Menjalankan aplikasi, menyiapkan proyek Firebase uji, dan menjalankan tes | [Panduan pengembang](docs/panduan-pengembang.md) |
| Memahami pergantian tahun ajaran, perhitungan rekap, dan arsip | [Referensi fitur](docs/referensi-fitur.md) |

## Struktur repositori

PEKA menggunakan React, Vite, Firebase Authentication, dan Cloud Firestore. Antarmuka dibagi menurut alur pengguna, sedangkan logika pengolahan data dan validasi disimpan terpisah.

| Lokasi | Isi |
| --- | --- |
| [`src/pages/`](src/pages/) | Halaman Guru BK, wali kelas, dan Ruang Siswa. |
| [`src/components/`](src/components/) dan [`src/contexts/`](src/contexts/) | Komponen antarmuka, tata letak, dan konteks autentikasi. |
| [`src/lib/`](src/lib/) dan [`src/data/`](src/data/) | Akses Firebase, logika fitur, pengolahan laporan, dan templat asesmen. |
| [`firestore.rules`](firestore.rules) dan [`firebase.emulator.json`](firebase.emulator.json) | Aturan akses Firestore dan konfigurasi emulator tes. |
| [`functions/`](functions/) | Sumber Cloud Functions yang tersimpan terpisah dari aplikasi web. |
| [`public/`](public/) | Aset statis, manifest, dan service worker. |
| [`tests/`](tests/) dan [`docs/`](docs/) | Tes unit, tes integrasi, dan dokumentasi. |

## Privasi dan status rilis

**Gunakan proyek Firebase uji dan data sintetis.** Alur asesmen terbuka masih memiliki keterbatasan privasi pada daftar peserta. Penggunaan dengan data siswa asli perlu menunggu perbaikan akses dan peninjauan data room lama. Saat melaporkan masalah, sertakan contoh sintetis. Hapus identitas dari log, ekspor, dan tangkapan layar.

Repositori ini tersedia untuk dibaca publik. Lisensi penggunaan ulang belum ditetapkan.
