# Panduan pengembang PEKA

Panduan ini membantu pengembang menyiapkan lingkungan uji PEKA, menelusuri kode, dan memeriksa perubahan sebelum mengirim pull request.

## Menjalankan aplikasi

Siapkan Node.js 22.12 atau lebih baru pada seri 22, atau Node.js 24, beserta npm. Siapkan juga Firebase CLI untuk memasang aturan Firestore pada proyek uji dan menjalankan emulator. [Referensi Firebase CLI](https://firebase.google.com/docs/cli)

1. Buat proyek khusus uji di Firebase Console. Aktifkan metode masuk **Email/Password** di Authentication, buat database Cloud Firestore, lalu daftarkan satu aplikasi web.
2. Dari akar repositori, pasang dependensi dan buat berkas konfigurasi lokal bila belum ada.

   ```bash
   npm ci
   [ -f .env ] || cp .env.example .env
   ```

3. Isi enam variabel dari [.env.example](../.env.example) menggunakan konfigurasi aplikasi web di **Project settings → General → Your apps**. Periksa bahwa `VITE_FIREBASE_PROJECT_ID` cocok dengan ID proyek uji.
4. Pasang aturan dan indeks Firestore ke proyek tersebut. Ganti `ID_PROYEK_UJI` dengan ID proyek uji yang sama.

   ```bash
   firebase login
   firebase deploy --project ID_PROYEK_UJI --only firestore
   ```

5. Buat akun Guru BK uji di Authentication. Salin UID dari akun tersebut. Pada Firestore, buat dokumen `users/{uid}` dengan ID persis sama dengan UID dan isi data seperti berikut. Gunakan email yang sama dengan akun uji di Authentication.

   ```json
   {
     "nama": "Guru BK Uji",
     "role": "guru_bk",
     "email": "guru@example.com",
     "aktif": true
   }
   ```

6. Jalankan aplikasi, buka alamat lokal yang dicetak Vite, lalu masuk dengan akun Guru BK uji.

   ```bash
   npm run dev
   ```

Setelah berhasil masuk, Anda bisa membuat akun uji Wali Kelas dan menetapkan kelas ampu lewat menu **Akun Wali Kelas**. Gunakan [panduan praktik BK](panduan-praktik-bk.md) untuk mencoba alur dengan profil siswa sintetis.

## Menelusuri kode

| Bagian | Peran |
| --- | --- |
| [`src/App.jsx`](../src/App.jsx) dan [`src/pages/`](../src/pages/) | Rute React dan halaman layanan, termasuk formulir publik serta halaman Guru BK dan Wali Kelas. |
| [`src/contexts/AuthContext.jsx`](../src/contexts/AuthContext.jsx) | Sesi Firebase Authentication dan profil peran dari dokumen `users/{uid}`. |
| [`src/lib/`](../src/lib/) | Integrasi Firestore, transaksi, pengolahan hasil asesmen, rekap tahunan, impor, dan ekspor. |
| [`src/data/akpdTemplates.js`](../src/data/akpdTemplates.js) | Definisi templat instrumen asesmen bawaan. |
| [`functions/src/`](../functions/src/) | Kode Cloud Functions untuk asesmen dan model tahun ajaran yang dipakai bersama klien. Setup di atas menggunakan konfigurasi Firestore tanpa menerapkan Cloud Functions. |
| [`firestore.rules`](../firestore.rules) dan [`firestore.indexes.json`](../firestore.indexes.json) | Aturan akses data dan konfigurasi indeks. Periksa keduanya saat menambah atau mengubah kueri. |
| [`public/`](../public/) dan [`firebase.json`](../firebase.json) | Aset PWA, service worker, dan konfigurasi Firebase untuk Hosting dan Firestore. |
| [`tests/`](../tests/) dan [`firebase.emulator.json`](../firebase.emulator.json) | Tes unit, tes integrasi, data contoh, dan konfigurasi emulator. |

Pemeriksaan peran pada halaman mengatur navigasi. Aturan Firestore mengendalikan operasi pada basis data. Saat mengubah alur atau menambah kueri, telusuri halaman, modul di `src/lib/`, dan aturan yang relevan. Lihat [referensi fitur](referensi-fitur.md) untuk detail konsistensi data pada pergantian tahun ajaran dan laporan tahunan.

## Memeriksa perubahan

Jalankan perintah ini dari akar repositori.

```bash
npm run lint
npm test
npm run build
```

Untuk memeriksa aturan Firestore dan transaksi, siapkan Firebase CLI dan Java 21 atau lebih baru, lalu jalankan suite integrasi melalui emulator.

```bash
firebase emulators:exec --only firestore --project demo-peka --config firebase.emulator.json "npm run test:integration"
```

Perintah tersebut memakai proyek demo `demo-peka` dan Firestore lokal di `127.0.0.1:8089`. Tes integrasi menolak berjalan jika alamat emulator berbeda. Untuk pemeriksaan manual lewat browser, `npm run dev` memakai proyek Firebase yang dikonfigurasi di `.env`. [Panduan Firestore Emulator](https://firebase.google.com/docs/emulator-suite/connect_firestore)

## Menjaga data uji dan laporan masalah

Gunakan data sintetis yang dibuat dari awal untuk pengembangan, impor, pengujian, dan tangkapan layar. Simpan konfigurasi proyek dan kredensial akun uji secara lokal. Sebelum mengirim perubahan, periksa isi diff agar `.env`, kunci akun layanan, hasil ekspor, dan data siswa tidak ikut masuk.

Alur asesmen terbuka masih perlu perbaikan privasi. Gunakan data sintetis saat mencobanya dan tunda penggunaan data asli sampai akses peserta diperketat dan penyimpanan ruang asesmen lama ditinjau. Telaah perubahan otorisasi dengan akun uji setiap peran yang terdampak.

Saat melaporkan masalah umum, sebutkan versi Node.js, perintah yang dijalankan, hasil yang diharapkan, dan hasil aktual dengan contoh sintetis. Sampaikan temuan privasi lewat saluran privat kepada pengelola proyek.
