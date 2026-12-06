# Panduan praktik PEKA untuk guru BK dan wali kelas

Gunakan panduan ini untuk berlatih mencatat kejadian, memeriksa laporan, dan menyusun tindak lanjut layanan Bimbingan dan Konseling (BK). Latihan cocok untuk orientasi pengguna baru dan dapat dilakukan berpasangan. Satu orang berperan sebagai wali kelas, satu lagi sebagai guru BK.

## Siapkan lingkungan latihan

Minta pengelola menyiapkan PEKA dengan proyek Firebase uji dan satu akun Guru BK uji. Akun wali kelas dibuat saat latihan. Langkah teknis tersedia di [panduan pengembang](panduan-pengembang.md). Siapkan dua profil peramban terpisah agar sesi masuk masing-masing peran dapat diuji berdampingan.

Masukkan nama, nomor identitas, dan cerita yang sepenuhnya fiktif. Untuk demonstrasi atau diskusi, tampilkan hanya data uji. Ruang asesmen versi ini memiliki risiko privasi karena daftar peserta dapat diakses di luar akun guru. Jalankan simulasi asesmen dengan peserta fiktif dan tunda penggunaan data siswa asli sampai masalah akses ditangani.

## Pembagian tugas

| Peran | Tugas dalam PEKA |
| --- | --- |
| Wali kelas | Melihat siswa aktif di kelas ampu, mencatat keterlambatan, menyampaikan laporan awal, dan memantau status laporan yang dikirim. |
| Guru BK | Mengelola data siswa dan akun wali kelas, memverifikasi laporan awal, mencatat kasus dan sesi konseling, serta mengelola asesmen dan laporan tahunan. |

Catatan lengkap kasus dan konseling tersedia untuk guru BK. Untuk koordinasi dengan wali kelas, guru BK dapat mengisi kolom **Rekomendasi untuk wali kelas** dengan arahan praktis yang relevan untuk kelas ampu.

## Latihan 15 menit untuk menindaklanjuti laporan

1. Masuk sebagai **Guru BK**. Buka **Data Siswa → Tambah Siswa**. Buat *Siswa Simulasi A* di kelas *X-A* dan *Siswa Simulasi B* di kelas *X-B*. Pilih penempatan **Tahun berjalan**. NISN dapat dikosongkan pada latihan ini.
2. Di **Akun Wali Kelas**, buat akun uji dan tetapkan kelas ampunya ke *X-A*. Di profil peramban terpisah, masuk sebagai **Wali Kelas**. Buka **Siswa Kelas Saya** dan periksa bahwa daftar hanya memuat siswa aktif *X-A*.
3. Sebagai wali kelas, buka **Laporkan Pelanggaran**. Pilih *Siswa Simulasi A*, kategori **Kedisiplinan**, dan tanggal latihan. Isi kronologi dengan pengamatan yang dapat diperiksa, misalnya “Pada pukul 09.15, siswa meninggalkan ruang kelas sebelum kegiatan selesai.” Isi **Tindakan awal** bila perlu, lalu klik **Kirim kepada Guru BK**.
4. Sebagai guru BK, buka **Laporan Wali Kelas → Tinjau & proses**. Periksa siswa, tanggal, dan kronologi. Untuk latihan ini, gunakan **0** pada **Poin pelanggaran** dan tulis tindak lanjut yang konkret, misalnya “Ajak siswa menjelaskan situasinya dan sepakati cara memberi tahu guru apabila perlu keluar kelas.” Klik **Simpan Kasus**.
5. Periksa **Kasus & Pelanggaran** sebagai guru BK dan **Riwayat laporan saya** sebagai wali kelas. Bandingkan informasi yang ditampilkan pada kedua peran.

**Hasil yang diharapkan.** Laporan tampil dengan status **Menunggu Guru BK** sebelum diverifikasi. Setelah kasus disimpan, status berubah menjadi **Sudah diproses** dan guru BK dapat melihat kasus tersebut. Total poin siswa tetap sama karena latihan menggunakan nilai nol.

## Latihan tambahan — pratinjau impor CSV

Guru BK dapat mengecek format data impor melalui pratinjau sebelum menyimpan perubahan. Gunakan proyek Firebase uji dengan data sintetis.

1. Salin blok berikut ke penyunting teks biasa. Simpan sebagai `siswa-simulasi.csv` dengan pengodean UTF-8. Pertahankan koma sebagai pemisah dan pertahankan nol di awal nomor contoh.

   ```csv
   Nama,NISN,Kelas,JK
   Siswa Impor Fiktif A,0000000001,X-A,L
   Siswa Impor Fiktif B,0000000002,X-B,P
   ```

2. Masuk sebagai **Guru BK**, lalu buka **Data Siswa → Import Data Siswa** dan pilih berkas tersebut.
3. Cocokkan pratinjau dengan CSV. Dua baris harus terbaca dengan nama, kelas, dan NISN yang sama seperti pada contoh. Pada proyek uji yang baru dan kosong, pratinjau menunjukkan **2** siswa baru dan **0** data lama diperbarui.
4. Akhiri latihan setelah memeriksa pratinjau. Klik **Pilih File Lain** untuk mengosongkan pratinjau. Tahap pratinjau membaca data yang sudah ada dan belum menulis baris impor ke database.

## Gunakan catatan untuk merencanakan dukungan

Tulis waktu, tempat, dan kejadian yang dapat diverifikasi. Sisakan ruang untuk mendengar penjelasan siswa saat menyusun tindak lanjut. Gunakan hasil rekap sebagai bahan diskusi untuk memilih dukungan kelas, misalnya menyepakati cara meminta izin atau melatih penyusunan jadwal belajar. Periksa kembali minggu berikutnya apakah tindakan yang disepakati telah dilakukan dan dukungan apa yang masih dibutuhkan.

Untuk latihan lanjutan, guru BK dapat membuka profil siswa fiktif, memilih **Catat Konseling**, lalu mengisi topik *Menata waktu belajar* dan satu langkah yang bisa dilakukan wali kelas. Misalnya, “Ajak siswa meninjau daftar tugas setiap Jumat.” Simpan cerita latihan pada **Catatan sesi rahasia** dan tempatkan arahan kelas pada kolom rekomendasi.
