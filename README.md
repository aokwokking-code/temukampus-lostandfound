# TemuKampus — Sistem Informasi Lost & Found Kampus

Aplikasi web responsif (Desktop, Tablet, dan Mobile) untuk pencatatan, pencarian, verifikasi klaim, dan pengelolaan barang hilang/temuan di lingkungan kampus.

## Struktur Folder
- `backend/` — Server Express REST API (`server.js`) dan konfigurasi database SQLite (`db.js`)
- `frontend/` — Antarmuka web responsif (`index.html`, `styles.css`, `app.js`)
- `uploads/` — Penyimpanan foto barang yang diunggah pengguna
- `data/` — Database SQLite lokal (diabaikan di Git)

## Fitur Utama
- **Skenario A (Barang Ditemukan — `Ditemukan`)**: Pencatatan barang temuan oleh THL/warga kampus lengkap dengan lokasi temuan, posisi pengamanan, nomor WA, dan foto opsional.
- **Skenario B (Laporan Kehilangan — `Hilang`)**: Mahasiswa dapat melaporkan kehilangan barang beserta ciri-ciri spesifik, perkiraan lokasi, dan nomor WA aktif.
- **Pencarian & Filter Lengkap**: Filter berdasarkan kata kunci, jenis (`Ditemukan`/`Hilang`), kategori barang, dan status (`Aktif`/`Diklaim`).
- **Autentikasi Sederhana (`Mahasiswa` & `THL/Admin`)**:
  - **Petugas THL / Admin**: `thl1` / `thl123`
  - **Mahasiswa**: `5025211001` / `mhs123` (atau `5025211042` / `mhs123`)
- **Validasi Aturan Bisnis Backend**:
  - **Koreksi & Pembatalan (`PUT` & `DELETE`)**: Hanya diizinkan selama status laporan masih `Aktif`.
  - **Wajib Identitas & WA Pengambil (`400 Bad Request`)**: Mengubah status menjadi `Diklaim` wajib mengisi `nama_pengambil` (Nama & NRP) dan `no_wa_pengambil`.
  - **Penguncian Riwayat (`400 Bad Request`)**: Laporan berstatus `Diklaim` otomatis terkunci (`PUT` dan `DELETE` ditolak).
  - **Safety Net THL**: Nomor WhatsApp pengambil pada laporan `Diklaim` hanya dapat dilihat oleh akun yang login sebagai **THL/Admin**.

## Cara Menjalankan di Localhost
1. Pastikan **Node.js** (v22/v24+) sudah terpasang.
2. Instal dependensi:
   ```bash
   npm install
   ```
3. Jalankan server:
   ```bash
   npm start
   ```
4. Buka browser dan akses `http://localhost:3000`.
