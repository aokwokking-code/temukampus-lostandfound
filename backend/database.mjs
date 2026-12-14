import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const dataDir = path.join(__dirname, 'data');
fs.mkdirSync(dataDir, { recursive: true });

// Menentukan lokasi penyimpanan database SQLite.
const dbPath = path.join(dataDir, 'lostandfound.db');

// Membuka koneksi database untuk penyimpanan data persisten.
const db = new DatabaseSync(dbPath);

// Aktifkan WAL mode dan foreign keys untuk konsistensi relasi & persistensi
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
`);

// Cek jika ada skema lama tanpa tabel kategori atau kolom id_laporan, lakukan reset skema bersih sesuai MB ITS
const hasKategoriTable = db
  .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='kategori'")
  .get();
const laporanColsExisting = db.prepare('PRAGMA table_info(laporan)').all().map((c) => c.name);
if (!hasKategoriTable || (laporanColsExisting.length > 0 && !laporanColsExisting.includes('id_laporan'))) {
  db.exec(`
    DROP TABLE IF EXISTS laporan;
    DROP TABLE IF EXISTS kategori;
  `);
}

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE,
    nama TEXT NOT NULL,
    identitas TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('mahasiswa', 'thl')),
    no_wa TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    expires_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS kategori (
    id_kategori INTEGER PRIMARY KEY,
    nama_kategori TEXT NOT NULL UNIQUE
  );

  CREATE TABLE IF NOT EXISTS laporan (
    id_laporan INTEGER PRIMARY KEY AUTOINCREMENT,
    id_kategori INTEGER NOT NULL,
    user_id INTEGER DEFAULT NULL,
    jenis_laporan TEXT NOT NULL CHECK(jenis_laporan IN ('Hilang', 'Ditemukan')),
    nama_barang TEXT NOT NULL,
    deskripsi TEXT NOT NULL,
    lokasi_kejadian TEXT NOT NULL,
    lokasi_penyimpanan TEXT NOT NULL DEFAULT '',
    no_wa_pelapor TEXT NOT NULL,
    foto_url TEXT DEFAULT NULL,
    status TEXT NOT NULL DEFAULT 'Aktif' CHECK(status IN ('Aktif', 'Diklaim')),
    nama_pengambil TEXT DEFAULT NULL,
    nrp_pengambil TEXT DEFAULT NULL,
    no_wa_pengambil TEXT DEFAULT NULL,
    claimed_by_user_id INTEGER DEFAULT NULL,
    claimed_at TEXT DEFAULT NULL,
    tanggal_laporan TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    FOREIGN KEY (id_kategori) REFERENCES kategori(id_kategori) ON DELETE RESTRICT,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
    FOREIGN KEY (claimed_by_user_id) REFERENCES users(id) ON DELETE SET NULL
  );
`);

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password, storedHash) {
  const [salt, key] = String(storedHash).split(':');
  if (!salt || !key) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(key, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

function seedKategori() {
  const categories = [
    [1, 'Elektronik'],
    [2, 'Aksesori'],
    [3, 'Alat Tulis'],
    [4, 'Barang Pribadi'],
    [5, 'Lainnya'],
  ];
  const stmt = db.prepare(`
    INSERT OR IGNORE INTO kategori (id_kategori, nama_kategori)
    VALUES (?, ?)
  `);
  for (const [id, nama] of categories) {
    stmt.run(id, nama);
  }
}

function seedUsersAndLaporan() {
  const userCount = db.prepare('SELECT COUNT(*) AS count FROM users').get().count;
  let thlId;
  let mhs1Id;
  let mhs2Id;

  if (userCount === 0) {
    const insertUser = db.prepare(`
      INSERT INTO users (username, nama, identitas, role, no_wa, password_hash)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    thlId = insertUser.run(
      'thl1',
      'Budi Santoso (Petugas THL MB)',
      'THL-MB-001',
      'thl',
      '081234567890',
      hashPassword('thl123')
    ).lastInsertRowid;

    mhs1Id = insertUser.run(
      '5031221001',
      'Naufal Pratama',
      '5031221001',
      'mahasiswa',
      '085678901234',
      hashPassword('mhs123')
    ).lastInsertRowid;

    mhs2Id = insertUser.run(
      '5031221042',
      'Aisyah Rahma',
      '5031221042',
      'mahasiswa',
      '082198765432',
      hashPassword('mhs123')
    ).lastInsertRowid;
  } else {
    thlId = db.prepare("SELECT id FROM users WHERE role = 'thl' ORDER BY id LIMIT 1").get()?.id ?? null;
    mhs1Id = db.prepare("SELECT id FROM users WHERE role = 'mahasiswa' ORDER BY id LIMIT 1").get()?.id ?? null;
    mhs2Id = db.prepare("SELECT id FROM users WHERE role = 'mahasiswa' ORDER BY id DESC LIMIT 1").get()?.id ?? mhs1Id;
  }

  const laporanCount = db.prepare('SELECT COUNT(*) AS count FROM laporan').get().count;
  if (laporanCount > 0) return;

  const insertLaporan = db.prepare(`
    INSERT INTO laporan (
      id_kategori, user_id, jenis_laporan, nama_barang, deskripsi,
      lokasi_kejadian, lokasi_penyimpanan, no_wa_pelapor, foto_url,
      status, nama_pengambil, nrp_pengambil, no_wa_pengambil,
      claimed_by_user_id, claimed_at, tanggal_laporan, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  // Sample 1: Ditemukan (Aktif) - Barang Pribadi (4)
  insertLaporan.run(
    4,
    thlId,
    'Ditemukan',
    'Tumbler Corkcicle Hitam Matte 475ml',
    'Tumbler warna hitam matte, terdapat stiker kecil logo Manajemen Bisnis ITS di bagian bawah.',
    'Ruang Kelas MB-204',
    'Disimpan di Pos Satpam / Ruang THL MB ITS Lantai 1',
    '081234567890',
    null,
    'Aktif',
    null,
    null,
    null,
    null,
    null,
    '2026-12-14 08:30:00',
    '2026-12-14 08:30:00'
  );

  // Sample 2: Ditemukan (Aktif) - Elektronik (1)
  insertLaporan.run(
    1,
    thlId,
    'Ditemukan',
    'Charger Laptop Type-C Lenovo 65W',
    'Adaptor warna hitam lengkap dengan kabel power, tertinggal di stopkontak meja barisan tengah.',
    'Lab Simulasi Bisnis MB Lantai 3',
    'Diamankan di Meja Admin THL MB ITS Lantai 1',
    '081234567890',
    null,
    'Aktif',
    null,
    null,
    null,
    null,
    null,
    '2026-12-14 09:15:00',
    '2026-12-14 09:15:00'
  );

  // Sample 3: Hilang (Aktif) - Barang Pribadi (4)
  insertLaporan.run(
    4,
    mhs2Id,
    'Hilang',
    'KTM & Dompet Kartu Kulit Coklat',
    'Berisi KTM MB ITS a.n. Aisyah Rahma, KTP, dan 1 kartu e-money biru. Ada gantungan pita krem.',
    'Selasar & Kantin Gedung MB ITS',
    '',
    '082198765432',
    null,
    'Aktif',
    null,
    null,
    null,
    null,
    null,
    '2026-12-14 10:05:00',
    '2026-12-14 10:05:00'
  );

  // Sample 4: Hilang (Aktif) - Aksesori (2)
  insertLaporan.run(
    2,
    mhs1Id,
    'Hilang',
    'Kunci Motor Honda Vario + Gantungan Akrilik MB',
    'Kunci motor dengan remote hitam dan gantungan akrilik bertuliskan "MB ITS".',
    'Parkiran Motor Timur Gedung MB ITS',
    '',
    '085678901234',
    null,
    'Aktif',
    null,
    null,
    null,
    null,
    null,
    '2026-12-13 16:40:00',
    '2026-12-13 16:40:00'
  );

  // Sample 5: Hilang (Aktif) - Alat Tulis (3)
  insertLaporan.run(
    3,
    mhs1Id,
    'Hilang',
    'Kalkulator Finansial & Tempat Pensil Abu-Abu',
    'Berisi kalkulator Casio fx-991EX, 2 pulpen hitam, dan stabilo kuning tertinggal setelah ujian.',
    'Ruang Kuliah MB-102',
    '',
    '085678901234',
    null,
    'Aktif',
    null,
    null,
    null,
    null,
    null,
    '2026-12-13 14:10:00',
    '2026-12-13 14:10:00'
  );

  // Sample 6: Diklaim (Locked history) - Elektronik (1)
  insertLaporan.run(
    1,
    thlId,
    'Ditemukan',
    'Earphone TWS Anker Soundcore R50i Putih',
    'Charging case warna putih dengan silikon pelindung biru muda.',
    'Auditorium Departemen MB ITS Lantai 1',
    'Disimpan di Pos THL MB ITS Lantai 1',
    '081234567890',
    null,
    'Diklaim',
    'Dimas Wijaya',
    '5031221088',
    '081345678901',
    thlId,
    '2026-12-13 15:20:00',
    '2026-12-13 11:00:00',
    '2026-12-13 15:20:00'
  );
}

seedKategori();
seedUsersAndLaporan();

export { db };
