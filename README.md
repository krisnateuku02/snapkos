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

Catatan: pemeriksaan `firestore.rules.test.ts` saat ini merupakan pengujian model/teks lokal, bukan pengujian terhadap Firestore Rules melalui Firebase Emulator. Jalankan pengujian emulator sebelum menganggap aturan akses sudah tervalidasi.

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

Server saat ini menerapkan pembatasan per akun dalam satu proses server: maksimal 8 permintaan analisis dan 20 permintaan chat per 60 detik untuk setiap UID yang sudah terautentikasi. Penghitung disimpan di memori proses, sehingga akan ter-reset saat proses restart dan tidak dibagikan antar-instance.

Pembatasan ini membantu mengurangi penyalahgunaan pada satu instance, tetapi belum cukup sebagai kontrol biaya untuk layanan publik berskala multi-instance. Sebelum rilis publik, tambahkan shared store (misalnya Redis), batas berbasis IP untuk lapisan awal, pemantauan penggunaan, dan batas biaya/quota di penyedia AI.
