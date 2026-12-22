# Setup Admin KOMSI TEATER LIBRARY

1. Buka project Supabase **Komsi Teater Library**.
2. Pilih Authentication → Users → Add user, lalu buat akun email/password untuk admin.
3. Hak admin dibaca dari JWT `app_metadata.role=admin`. Tetapkan metadata tersebut melalui jalur tepercaya (Supabase Admin API atau Edge Function yang hanya dapat dijalankan pemilik project).
4. Jangan menaruh service-role key di source code, browser, atau GitHub Actions secrets yang dipakai frontend.
5. Login melalui tombol Admin pada website.

RLS tetap menjadi lapisan otorisasi database. Akun yang tidak memiliki `app_metadata.role=admin` hanya dapat membaca arsip yang sudah diterbitkan dan tidak dapat mengelola kategori, naskah, atau statistik admin.
