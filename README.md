# SnapKos

Aplikasi pencatatan dan analisis pengeluaran dengan React, Firebase, Express, dan Gemini.

## Persyaratan

- Node.js 22 atau lebih baru
- Project Firebase dengan Authentication (Google) dan Cloud Firestore aktif
- `GEMINI_API_KEY` disimpan sebagai environment secret di server (jangan pernah memasukkannya ke frontend atau Git)

## Menjalankan secara lokal

1. Salin `.env.example` menjadi `.env`.
2. Isi `GEMINI_API_KEY` di `.env` dengan secret milik server.
3. Pastikan `firebase-applet-config.json` menunjuk ke Firebase project yang benar. File ini berisi konfigurasi client Firebase, bukan tempat menyimpan secret server.
4. Jalankan `npm install`.
5. Jalankan `npm run dev`.

## Pemeriksaan sebelum rilis

```bash
npm test
npm run lint
npm run build
NODE_ENV=production PORT=3000 npm start
```

Pengujian Firestore Rules sungguhan dijalankan pada CI melalui Firebase Emulator. Untuk menjalankannya secara lokal:

```bash
npm install --no-save --package-lock=false --legacy-peer-deps @firebase/rules-unit-testing@5.0.0
npx firebase-tools@14.22.0 emulators:exec --only firestore --project demo-snapkos "npx tsx --test firestore.rules.emulator.test.ts"
```

Pengujian emulator mencakup isolasi antar-akun, penolakan akses tanpa autentikasi, validasi data pemasukan/pengeluaran/tagihan/chat, dan pembatasan perubahan kepemilikan. Gunakan project ID `demo-snapkos` untuk pengujian lokal agar tidak menyentuh database produksi.

Jangan masukkan nilai secret ke command yang disimpan di shell history; gunakan secret manager atau environment lokal yang aman.

## Deployment dengan Docker / Cloud Run

Proyek menyediakan `Dockerfile` untuk membangun frontend dan server Express dalam satu container. Atur `GEMINI_API_KEY` sebagai secret/environment variable pada layanan hosting, bukan di image atau repository. Set `FIREBASE_PROJECT_ID` bila project ID server berbeda dari konfigurasi Firebase client.

Sebelum membuka layanan untuk publik:

1. Aktifkan Google sign-in di Firebase Authentication.
2. Tambahkan domain produksi ke Firebase Authentication > Authorized domains.
3. Pastikan Firestore Rules yang benar sudah dipublikasikan pada project Firebase yang digunakan.
4. Konfigurasikan secret `GEMINI_API_KEY` di layanan hosting.
5. Uji pendaftaran/login, simpan data, analisis struk, chat AI, dan isolasi data antar-akun pada domain produksi.
6. Jalankan pengujian Firestore Rules menggunakan Firebase Emulator.
7. Pasang billing alert dan batas penggunaan API pada Google Cloud / Gemini.

## Catatan batas rate limiter

Server menerapkan batas 8 permintaan analisis dan 20 permintaan chat per 60 detik per UID terautentikasi. Jika `UPSTASH_REDIS_REST_URL` dan `UPSTASH_REDIS_REST_TOKEN` tersedia, penghitung memakai Redis bersama dengan operasi atomik sehingga konsisten antar-instance. UID di-hash sebelum digunakan sebagai bagian key Redis.

Pada mode development lokal tanpa konfigurasi Redis, server memakai penghitung memori yang dibatasi maksimal 10.000 UID aktif per limiter. **Pada production, endpoint AI menolak permintaan dengan HTTP 503 jika shared Redis belum dikonfigurasi atau tidak tersedia**; server tidak diam-diam turun ke rate limiter lokal.

Atur kedua variabel Upstash sebagai secret/environment variable pada layanan hosting. Jangan masukkan token ke repository, image, log, atau frontend. Parser JSON membatasi payload umum hingga 128 KB; hanya endpoint analisis struk yang menerima hingga 9 MB untuk menampung gambar yang dibatasi maksimal 6 MB.

Rate limiter UID tidak menggantikan perlindungan jaringan/IP. Sebelum rilis publik, aktifkan pembatasan ingress/WAF di hosting, pemantauan penggunaan, serta batas biaya dan kuota di penyedia AI.
