# SnapKos — Catatan Keamanan dan Status Verifikasi

Dokumen ini membedakan perlindungan yang terlihat di source code dari hal-hal yang belum diuji pada infrastruktur Firebase/hosting aktif. Jangan menganggap daftar kontrol di bawah sebagai sertifikasi keamanan atau bukti bahwa layanan sudah siap dibuka untuk publik.

## Kontrol yang terlihat pada source code

| Area | Implementasi yang ditemukan | Batas verifikasi |
|---|---|---|
| Autentikasi endpoint AI | `server.ts` memeriksa Firebase ID token, memverifikasi tanda tangan RS256 memakai sertifikat publik Google, dan memeriksa klaim project, masa berlaku, serta email terverifikasi. | Belum ada pengujian integrasi terhadap Firebase Authentication aktif. |
| Isolasi data | Data aplikasi menggunakan jalur Firestore per pengguna di bawah `/users/{uid}/...`; `firestore.rules` memuat aturan kepemilikan dan default-deny. | File rules di repository tidak membuktikan rules sudah dipublikasikan ke project Firebase yang digunakan. |
| Validasi upload | Endpoint analisis membatasi tipe gambar ke JPEG/PNG/WebP, ukuran gambar hasil decode, dan panjang catatan. | Belum diuji dengan rangkaian upload adversarial pada server yang berjalan. |
| Respons server | Server memasang beberapa security headers dan mengembalikan pesan error yang lebih umum untuk kegagalan API. | Header dan konfigurasi reverse proxy produksi masih perlu diperiksa setelah deployment. |
| Google Calendar | Access token Calendar disimpan di memori aplikasi; URL tautan event divalidasi sebagai HTTPS sebelum dipakai. | Alur OAuth dan revocation belum diuji end-to-end di domain produksi. |
| Pembatasan AI | Ada rate limit per UID per proses: 8 analisis dan 20 chat per 60 detik. | Memori lokal tidak dibagi antar-instance dan ter-reset saat restart; belum menggantikan shared rate limiter atau kontrol biaya provider. |

## Status pengujian

- `src/utils/expenseMath.test.ts` berisi unit test fungsi keuangan dan helper.
- `firestore.rules.test.ts` berisi pemeriksaan teks rules dan model evaluasi sederhana yang ditulis di TypeScript. File ini **bukan** Firebase Emulator Rules Unit Testing dan tidak mengeksekusi rules engine Firestore.
- Belum ada bukti pada dokumen ini bahwa build produksi, type-check, audit dependensi terbaru, pengujian Firebase live, atau pengujian end-to-end telah berhasil dijalankan.
- Tidak ada klaim bahwa Firestore Rules sudah di-deploy atau bahwa hasil audit dependensi adalah nol kerentanan.

## Pekerjaan wajib sebelum rilis publik

1. Jalankan `npm test`, `npm run lint`, dan `npm run build` di lingkungan Node yang memiliki seluruh dependensi terpasang; simpan hasil CI.
2. Tambahkan pengujian Firestore Rules menggunakan Firebase Emulator untuk akses lintas pengguna, validasi dokumen, dan operasi baca/tulis yang benar.
3. Tinjau validasi nested fields untuk item analisis dan tips di Firestore Rules, termasuk batas ukuran dan nilai.
4. Tambahkan rate limiter terdistribusi/shared store, perlindungan lapisan IP, monitoring, serta quota dan billing alert Gemini.
5. Uji login, penyimpanan, edit, hapus, analisis struk, chat, dan Calendar di domain produksi.
6. Pastikan secret server hanya disimpan di secret manager. Jangan commit file `.env` atau menempelkan nilai secret ke issue, chat, atau log.
7. Tinjau konfigurasi Firebase API key restrictions, Authentication authorized domains, Firestore Rules deployment, backup/retention, dan prosedur respons insiden.

## Prinsip

Jangan menyatakan SnapKos "aman sepenuhnya" atau "siap produksi" hanya berdasarkan pembacaan source code. Status harus dinaikkan setelah hasil pengujian dan konfigurasi layanan aktif dapat diverifikasi.
