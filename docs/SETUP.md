# Setup KOMSI TEATER LIBRARY

1. Gunakan Node.js 20+.
2. Jalankan `npm install`.
3. Salin `.env.example` menjadi `.env` dan isi URL serta Publishable Key project Supabase Teater.
4. Jalankan `npm run dev`; uji produksi dengan `npm run build`.
5. GitHub Pages: Settings → Pages → GitHub Actions.
6. Tambahkan Actions repository secrets `VITE_SUPABASE_URL` dan `VITE_SUPABASE_PUBLISHABLE_KEY`.

URL GitHub Pages: https://webukmkomsiuinkhasjember.github.io/komsi-teater-library/

## Admin
Buat user di Supabase Authentication → Users, lalu tetapkan trusted `app_metadata.role=admin` melalui Admin API tepercaya. Jangan pernah memasukkan service-role key ke frontend.
