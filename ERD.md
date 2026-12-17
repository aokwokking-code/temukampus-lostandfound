# Entity Relationship Diagram (ERD) — MB Found (Lost & Found MB ITS)

Dokumentasi struktur basis data relasional SQLite pada aplikasi **MB Found** (`backend/database.mjs`, disimpan persisten di `backend/data/lostandfound.db`).

---

## 1. Diagram ERD

```mermaid
erDiagram
    kategori ||--o{ laporan : "mengelompokkan (id_kategori)"
    users ||--o{ laporan : "melaporkan (user_id)"
    users ||--o{ laporan : "memverifikasi_klaim (claimed_by_user_id)"
    users ||--o{ sessions : "memiliki (user_id)"

    kategori {
        INTEGER id_kategori PK
        TEXT nama_kategori UK
    }

    users {
        INTEGER id PK
        TEXT username UK
        TEXT nama
        TEXT identitas
        TEXT role
        TEXT no_wa
        TEXT password_hash
        TEXT created_at
    }

    sessions {
        TEXT token PK
        INTEGER user_id FK
        TEXT created_at
        TEXT expires_at
    }

    laporan {
        INTEGER id_laporan PK
        INTEGER id_kategori FK
        INTEGER user_id FK
        TEXT jenis_laporan
        TEXT nama_barang
        TEXT deskripsi
        TEXT lokasi_kejadian
        TEXT lokasi_penyimpanan
        TEXT no_wa_pelapor
        TEXT foto_url
        TEXT status
        TEXT nama_pengambil
        TEXT nrp_pengambil
        TEXT no_wa_pengambil
        INTEGER claimed_by_user_id FK
        TEXT claimed_at
        TEXT tanggal_laporan
        TEXT updated_at
    }
```

---

## 2. Kamus Data & Spesifikasi Entitas

### A. Tabel `kategori`
Menyimpan daftar kategori barang resmi yang dirujuk oleh tabel `laporan`.

| Kolom | Tipe Data | Key | Null | Default / Constraint | Keterangan |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `id_kategori` | `INTEGER` | **PK** | Tidak | `PRIMARY KEY` | ID kategori (`1`–`5`) |
| `nama_kategori` | `TEXT` | **UK** | Tidak | `UNIQUE` | `1: Elektronik`, `2: Aksesori`, `3: Alat Tulis`, `4: Barang Pribadi`, `5: Lainnya` |

### B. Tabel `users`
Menyimpan akun pengguna untuk membedakan peran **Mahasiswa MB ITS** dan **Petugas THL/Admin**.

| Kolom | Tipe Data | Key | Null | Default / Constraint | Keterangan |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `id` | `INTEGER` | **PK** | Tidak | `AUTOINCREMENT` | ID unik pengguna |
| `username` | `TEXT` | **UK** | Tidak | `UNIQUE` | Username / NRP / ID Petugas untuk login |
| `nama` | `TEXT` | — | Tidak | — | Nama lengkap pengguna |
| `identitas` | `TEXT` | — | Tidak | — | NRP Mahasiswa atau ID Petugas THL |
| `role` | `TEXT` | — | Tidak | `CHECK(role IN ('mahasiswa', 'thl'))` | Hak akses peran pengguna |
| `no_wa` | `TEXT` | — | Tidak | — | Nomor WhatsApp akun |
| `password_hash` | `TEXT` | — | Tidak | — | Hash `scrypt` (`salt:hash`) |
| `created_at` | `TEXT` | — | Tidak | `datetime('now', 'localtime')` | Waktu pembuatan akun |

### C. Tabel `sessions`
Menyimpan token sesi autentikasi aktif (*cookie* `HttpOnly` / *Bearer token*).

| Kolom | Tipe Data | Key | Null | Default / Constraint | Keterangan |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `token` | `TEXT` | **PK** | Tidak | `PRIMARY KEY` | Token acak 64-hex |
| `user_id` | `INTEGER` | **FK** | Tidak | `FK → users(id)`, `ON DELETE CASCADE` | Pemilik sesi login |
| `created_at` | `TEXT` | — | Tidak | `datetime('now', 'localtime')` | Waktu sesi dibuat |
| `expires_at` | `TEXT` | — | Tidak | — | Batas kedaluwarsa sesi (7 hari) |

### D. Tabel `laporan`
Tabel transaksi utama untuk laporan barang **Hilang** maupun **Ditemukan**, beserta bukti serah terima dan kunci riwayat.

| Kolom | Tipe Data | Key | Null | Default / Constraint | Keterangan |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `id_laporan` | `INTEGER` | **PK** | Tidak | `AUTOINCREMENT` | ID unik laporan |
| `id_kategori` | `INTEGER` | **FK** | Tidak | `FK → kategori(id_kategori)`, `ON DELETE RESTRICT` | Kategori barang |
| `user_id` | `INTEGER` | **FK** | Ya | `DEFAULT NULL`, `FK → users(id)`, `ON DELETE SET NULL` | Akun pelapor (jika login) |
| `jenis_laporan` | `TEXT` | — | Tidak | `CHECK(jenis_laporan IN ('Hilang', 'Ditemukan'))` | Jenis laporan (`Hilang` / `Ditemukan`) |
| `nama_barang` | `TEXT` | — | Tidak | — | Nama barang yang dilaporkan |
| `deskripsi` | `TEXT` | — | Tidak | — | Ciri-ciri spesifik barang |
| `lokasi_kejadian` | `TEXT` | — | Tidak | — | Lokasi temuan / perkiraan lokasi hilang |
| `lokasi_penyimpanan` | `TEXT` | — | Tidak | `DEFAULT ''` | Pos/ruang pengamanan (wajib jika `Ditemukan`) |
| `no_wa_pelapor` | `TEXT` | — | Tidak | — | Nomor WhatsApp pelapor |
| `foto_url` | `TEXT` | — | Ya | `DEFAULT NULL` | Path foto di `/uploads/...` (opsional) |
| `status` | `TEXT` | — | Tidak | `DEFAULT 'Aktif'`, `CHECK(status IN ('Aktif', 'Diklaim'))` | Status laporan (`Diklaim` = terkunci) |
| `nama_pengambil` | `TEXT` | — | Ya | `DEFAULT NULL` | Nama pengambil (wajib saat `Diklaim`) |
| `nrp_pengambil` | `TEXT` | — | Ya | `DEFAULT NULL` | NRP pengambil (wajib saat `Diklaim`) |
| `no_wa_pengambil` | `TEXT` | — | Ya | `DEFAULT NULL` | WA pengambil (*Safety Net*, hanya tampil untuk role `thl`) |
| `claimed_by_user_id` | `INTEGER` | **FK** | Ya | `DEFAULT NULL`, `FK → users(id)`, `ON DELETE SET NULL` | Akun yang memverifikasi klaim |
| `claimed_at` | `TEXT` | — | Ya | `DEFAULT NULL` | Waktu serah terima/`Diklaim` |
| `tanggal_laporan` | `TEXT` | — | Tidak | `datetime('now', 'localtime')` | Waktu laporan dibuat |
| `updated_at` | `TEXT` | — | Tidak | `datetime('now', 'localtime')` | Waktu pembaruan terakhir |

---

## 3. Ringkasan Kardinalitas & Integritas Relasi (`PRAGMA foreign_keys = ON`)

| Relasi | Kardinalitas | Aturan `ON DELETE` | Penjelasan Bisnis |
| :--- | :--- | :--- | :--- |
| `kategori` → `laporan` | **1 : N** | `RESTRICT` | Satu kategori dipakai banyak laporan; kategori tidak bisa dihapus jika masih dirujuk laporan. |
| `users` → `laporan` (`user_id`) | **1 : N** | `SET NULL` | Satu user dapat membuat banyak laporan; laporan tetap tersimpan jika akun dihapus. |
| `users` → `laporan` (`claimed_by_user_id`) | **1 : N** | `SET NULL` | Mencatat petugas THL/user yang memverifikasi klaim laporan. |
| `users` → `sessions` | **1 : N** | `CASCADE` | Satu akun bisa memiliki beberapa sesi aktif; sesi otomatis terhapus jika user dihapus. |
