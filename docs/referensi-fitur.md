# Referensi fitur PEKA

Halaman ini menjelaskan cara PEKA menyimpan penempatan siswa dan menyusun laporan tahunan. Gunakan proyek uji dengan data sintetis untuk mengikuti contoh. Lihat [panduan pengembang](panduan-pengembang.md) untuk penyiapan lingkungan.

## Pergantian Tahun Ajaran

Guru BK membuka menu **Tahun Ajaran**, menetapkan tahun berjalan saat penggunaan
pertama, lalu memilih **Siapkan Tahun Ajaran Berikutnya**. Tahun harus berurutan,
misalnya `2025/2026` ke `2026/2027`. Persiapan pertama mengaitkan siswa aktif lama
ke tahun asal tanpa mengubah kelas maupun poin mereka.

- Nama rombel tetap: `X-A → XI-A → XII-A`; bentuk `X TKJ 1` dan `10-A` juga dikenali.
- Per siswa tersedia hasil naik, tinggal kelas, lulus (khusus XII), pindah, dan keluar.
  Tinggal kelas harus ditempatkan di tingkat yang sama. Nama kelas yang tidak
  dikenali harus dikoreksi sebelum siswa dapat dinaikkan.
- Draf tersimpan di server dan dapat dilanjutkan kemudian. Simpan/perbarui draf
  setelah ada perubahan daftar siswa, termasuk pendaftaran siswa baru.
- **Daftarkan Siswa Baru** membuka tambah manual dengan tujuan tahun persiapan.
  Siswa berstatus `pendaftaran` sampai tahun tersebut diaktifkan. Import Excel/CSV
  tetap untuk tahun berjalan; setelah tahun dikelola, kenaikan kelas siswa lama
  dilakukan lewat menu Tahun Ajaran, bukan dengan menimpa kelas melalui import.
- Aktivasi membutuhkan tinjauan dan konfirmasi. Transaksi memeriksa ulang hak Guru BK,
  versi draf, daftar siswa, dan kelas tujuan sebelum melakukan satu transaksi.
  Jika transaksi gagal, tidak ada sebagian siswa yang telanjur dipindahkan.
  Permintaan aktivasi ulang untuk tahun yang sama tidak menaikkan siswa dua kali.
- ID siswa, poin kumulatif, tanda perhatian, dan semua dokumen layanan tetap
  tersimpan. Riwayat kelas berada di `students.riwayatKelas`, dipetakan dengan label
  tahun ajaran. Catatan layanan baru menyimpan tahun ajaran dan kelas saat dicatat;
  catatan lama tidak diberi perkiraan tahun secara retroaktif.
- Alumni serta siswa pindah/keluar tetap dapat dicari melalui filter status Data
  Siswa. Profil menampilkan riwayat kelas; menu Tahun Ajaran menampilkan ringkasan
  aktivasi dan hasil penempatan. Tahun lama menjadi arsip.
- Penugasan guru tidak ikut dinaikkan otomatis. Periksa dan ubah **kelas ampu** di
  menu Akun Wali Kelas setelah aktivasi.

### Penyimpanan dan transaksi

Fitur berjalan menggunakan Firestore dan Hosting pada paket Spark. Tidak memakai
Cloud Functions, Cloud Build, Artifact Registry, atau akun penagihan.

Proses dijalankan melalui transaksi Web SDK Firestore. Sebelum transaksi, aplikasi
memuat daftar siswa; di dalam transaksi setiap dokumen dibaca ulang. Semua
penambahan, penghapusan, dan perubahan identitas/kelas siswa wajib menaikkan
`school_settings/academic_year.rosterVersion` secara atomik. Aturan Firestore
menolak perubahan daftar siswa yang melewati penguncian versi ini. Karena itu
siswa yang baru ditambahkan saat aktivasi tidak dapat terlewat diam-diam.

Hanya Guru BK aktif dapat menyiapkan dan mengaktifkan tahun ajaran. Wali Kelas
boleh membaca label tahun dan menaikkan versi daftar saat mengoreksi identitas
siswanya, tetapi tidak boleh mengubah tahun ajaran aktif/persiapan. Perubahan
status siswa dan tahun ajarannya diperiksa terhadap pergantian tahun dalam
transaksi yang sama. Arsip tahun ajaran tidak dapat diubah.

Klien lama yang masih menyimpan perubahan identitas tanpa versi daftar akan
ditolak rules; muat ulang halaman PEKA untuk memakai versi terbaru. Jangan
mengubah keanggotaan siswa langsung melalui Admin SDK tanpa memperbarui versi
daftar dalam transaksi yang sama.

Data draf dibatasi 800 KB sebelum disimpan agar aman terhadap batas ukuran
dokumen. Aktivasi yang melampaui batas transaksi Firestore gagal secara atomik,
tanpa melakukan pemindahan sebagian. Pembacaan dan penulisan tetap menggunakan
kuota Firestore yang tersedia pada project; tidak ada layanan berbayar baru yang
diaktifkan oleh fitur ini.

Tes unit menggunakan transaction double. Tes integrasi menjalankan transaksi
Web SDK dengan autentikasi Guru BK/Wali Kelas terhadap rules Firestore Emulator,
termasuk aktivasi bersamaan, perlindungan versi daftar, koreksi oleh wali,
pembatasan akses, serta pergantian dengan 603 siswa. Data simulasi menggunakan
project `demo-peka`; data siswa produksi tidak dipakai atau diubah.

Jalankan tes integrasi dengan Firebase CLI dan Java Runtime 21:

```bash
firebase emulators:exec --only firestore --project demo-peka --config firebase.emulator.json "npm run test:integration"
```

Tes integrasi menolak berjalan tanpa alamat emulator lokal `127.0.0.1:8089`. Konfigurasi
emulator terpisah dari deploy. Mengunggah fitur tidak menjalankan persiapan maupun
aktivasi tahun ajaran; keduanya tetap tindakan manual Guru BK.


## Laporan Tahunan Layanan BK

Menu **Laporan Tahunan BK** khusus Guru BK merangkum pelanggaran,
keterlambatan, konseling, pengajuan konseling, laporan wali kelas, persuratan,
dan pelaksanaan/hasil asesmen. Pilih label tahun ajaran lalu sesuaikan periode
(default 1 Juli–30 Juni). Data dimuat saat tombol **Muat / Perbarui Rekap** ditekan;
tidak ada listener seluruh catatan yang terus berjalan.

Tanggal kejadian atau layanan menentukan periode. Surat mengikuti tanggal surat,
asesmen mengikuti tanggal pembuatan room, dan respons harus valid serta cocok
dengan peserta. Label tahun digunakan hanya bila catatan tidak bertanggal. Catatan
tanpa tanggal maupun label tahun tidak ditebak; ketidaklengkapan dan konflik label
ditampilkan pada catatan kualitas data. Kelas kegiatan memakai snapshot pada
catatan, sedangkan jumlah siswa memakai riwayat penempatan dan identitas yang
dapat ditemukan. Data aktif tanpa tahun tidak diproyeksikan menjadi siswa tahun
lama. Poin tahunan dihitung dari kasus dalam periode, bukan total poin kumulatif.

Laporan wali kelas yang menjadi kasus tetap dihitung sebagai laporan masuk dan
kasus pada metrik masing-masing; keduanya tidak dijumlahkan menjadi satu total
kejadian. Catatan keterlambatan ganda untuk siswa dan tanggal yang sama dihitung
sekali. Skor asesmen berbeda instrumen tidak digabungkan; sosiometri hanya memuat
partisipasi tanpa relasi individu.

Guru BK dapat menyimpan draf identitas dan evaluasi, lalu mengekspor PDF/Excel
atau menerbitkan arsip. Evaluasi, identitas penyusun/kepala sekolah, dan persetujuan
peninjauan harus diisi sebelum penerbitan. Rekap yang dimuat lebih dari 30 menit
harus diperbarui sebelum diterbitkan. Periode belum selesai diberi penanda rekap
sementara, termasuk pada arsipnya.

Laporan utama hanya berisi agregat. Lampiran identitas merupakan file terpisah
yang diaktifkan secara eksplisit. Baik laporan utama maupun lampiran tidak
mengambil kronologi, cerita pengajuan, catatan rahasia konseling, kontak, alasan
surat, maupun jawaban asesmen. Unduhan dibuat di browser; tersedia tautan
**Simpan File** jika unduhan otomatis dibatasi browser. PDF menyediakan ruang
pengesahan tanpa memasang tanda tangan elektronik otomatis.

Penyimpanan menggunakan Firestore paket gratis:

- `annual_report_drafts/{yearStart}`: draf dengan revisi untuk mencegah penimpaan.
- `annual_report_sequences/{yearStart}`: nomor versi terbit secara atomik.
- `annual_bk_reports/{id}`: identitas/evaluasi dan snapshot agregat yang immutable.
- `annual_bk_reports/{id}/appendix/{chunk}`: lampiran ringkas, maksimum 200 baris
  per bagian, ditulis bersama dokumen utama dalam satu transaksi.

Rules membatasi seluruh koleksi laporan untuk Guru BK aktif. Nomor versi,
dokumen utama, dan lampiran diterbitkan atomik; arsip dan lampiran tidak dapat
diubah atau dihapus oleh klien. Koreksi dibuat sebagai versi berikutnya. Snapshot
menyatakan data yang tersedia saat dimuat; pencatatan yang sudah dihapus sebelum
rekap tidak direkonstruksi. Ukuran snapshot/lampiran dibatasi sebelum disimpan;
kelebihan kapasitas menghasilkan pesan tanpa menyimpan sebagian arsip.

Tes model dan privasi berada di `tests/annualReport.test.js`. Tes integrasi
memastikan arsip lama tetap sama ketika sumber berubah, pembatasan akses,
konflik draf, penerbitan bersamaan, dan kelengkapan bagian lampiran. Jalankan
`npm test` dan `npm run test:integration` melalui emulator demo seperti petunjuk di
atas. Contoh PDF/Excel untuk pemeriksaan visual menggunakan data simulasi, bukan
data siswa produksi.
