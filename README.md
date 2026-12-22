# KOMSI TEATER LIBRARY

Digital Theatre Archive and Learning Platform for UKM Komunitas Seni UIN KHAS Jember.

## Fitur
- Katalog publik arsip naskah dan referensi teater.
- Pencarian berdasarkan judul, penulis, sinopsis, bahasa, dan kategori.
- Detail arsip berisi sinopsis, metadata, dan akses dokumen PDF.
- Dashboard admin untuk menambah, mengubah, menghapus, menerbitkan, dan menyembunyikan arsip.
- Manajemen kategori dan ringkasan statistik kunjungan.
- Upload dokumen PDF serta cover gambar ke Supabase Storage.
- Login admin menggunakan Supabase Auth dan perlindungan Row Level Security.

## Teknologi
React 19, Vite 6, Supabase Auth, PostgreSQL, Supabase Storage, dan GitHub Actions.

## Menjalankan lokal
1. Gunakan Node.js 20+.
2. Jalankan `npm install`.
3. Salin `.env.example` menjadi `.env`.
4. Isi `VITE_SUPABASE_URL` dan `VITE_SUPABASE_PUBLISHABLE_KEY` dari project Supabase KOMSI Teater.
5. Jalankan `npm run dev`; untuk pemeriksaan build jalankan `npm run build`.

## Konfigurasi Supabase
Project terpisah: `eamfpxmetxckgmbkxwqy` (Komsi Teater Library).
Tabel: `theatre_categories`, `theatre_scripts`, `theatre_view_events`, dan `profiles`.
Storage bucket: `theatre-archive`.

Jangan pernah memasukkan `service_role` key ke frontend atau GitHub repository.

## Admin
Buat akun di Supabase Dashboard → Authentication → Users. Tetapkan trusted `app_metadata.role=admin` melalui Admin API tepercaya. Jangan gunakan `user_metadata` untuk hak akses. Lihat `docs/ADMIN_SETUP.md`.

## Deploy GitHub Pages
1. Buka Settings → Pages pada repository ini.
2. Pilih **GitHub Actions** sebagai Build and deployment source.
3. Tambahkan Actions repository secrets:
   - `VITE_SUPABASE_URL` = `https://eamfpxmetxckgmbkxwqy.supabase.co`
   - `VITE_SUPABASE_PUBLISHABLE_KEY` = Publishable Key dari project Supabase Teater.
4. Push ke branch `main` atau jalankan workflow secara manual.

URL setelah deploy berhasil: https://webukmkomsiuinkhasjember.github.io/komsi-teater-library/


Deployment check: GitHub Pages is configured to deploy from GitHub Actions.
