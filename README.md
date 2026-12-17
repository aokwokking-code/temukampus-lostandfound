# MB Found — Sistem Informasi Lost & Found (Departemen Manajemen Bisnis ITS)

Aplikasi web 3-lapis responsif (Desktop, Tablet, dan Mobile) untuk pencatatan, pencarian, verifikasi klaim, dan pengelolaan barang hilang/temuan di lingkungan **Departemen Manajemen Bisnis (MB) ITS**.

## Arsitektur & Struktur Folder
- `backend/` — Server Express REST API (`server.mjs`, port `3000`) dan basis data SQLite bawaan Node.js (`database.mjs`) dengan tabel `kategori` & `laporan` (+ `users` & `sessions`).
- `frontend/` — Antarmuka React + Vite (`index.html`, `public/` untuk aset logo MB ITS, `src/App.jsx`, `src/App.css`, port `5173`) yang berkomunikasi dengan backend melalui `fetch()`.
- `uploads/` — Penyimpanan foto barang yang diunggah pengguna.

## Fitur & Validasi Aturan Bisnis
- **Skenario A (Barang Ditemukan — `Ditemukan`)**: Pencatatan barang temuan lengkap dengan `id_kategori`, `lokasi_kejadian`, `lokasi_penyimpanan`, `no_wa_pelapor`, dan foto opsional.
- **Skenario B (Laporan Kehilangan — `Hilang`)**: Mahasiswa melapor kehilangan barang lengkap dengan ciri-ciri spesifik, perkiraan lokasi, dan nomor WA aktif (*Khusus Akun Mahasiswa*).
- **Validasi Backend (HTTP 400)**:
  - `POST /laporan`: Menolak `jenis_laporan` selain `'Hilang'` / `'Ditemukan'`, `id_kategori` tidak valid, field wajib kosong, atau `'Ditemukan'` tanpa `lokasi_penyimpanan`.
  - `PUT /laporan/:id`: Menolak perubahan jika status sudah `'Diklaim'`, dan menolak perubahan ke `'Diklaim'` jika `nama_pengambil` atau `nrp_pengambil` kosong.
  - `DELETE /laporan/:id`: Menolak penghapusan jika status sudah `'Diklaim'`.
- **Akun Demo & Safety Net THL**:
  - **Petugas THL / Admin MB**: `thl1` / `thl123` (dapat melihat `no_wa_pengambil` pada laporan `Diklaim` sebagai jaring pengaman).
  - **Mahasiswa MB ITS**: `5031221001` / `mhs123` (atau `5031221042` / `mhs123`).

## Cara Menjalankan di Localhost
1. **Jalankan Backend (Port 3000)**:
   ```bash
   cd backend
   npm install
   npm start
   ```
2. **Jalankan Frontend React + Vite (Port 5173)** di terminal terpisah:
   ```bash
   cd frontend
   npm install
   npm run dev
   ```
3. Buka **`http://localhost:5173`** di browser.
