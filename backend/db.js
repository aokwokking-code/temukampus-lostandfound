const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');

const dataDir = path.join(__dirname, '..', 'data');
fs.mkdirSync(dataDir, { recursive: true });

const dbPath = path.join(dataDir, 'lostandfound.db');
const db = new DatabaseSync(dbPath);

// Enable WAL and foreign keys for reliability
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
`);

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

  CREATE TABLE IF NOT EXISTS laporan (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    jenis TEXT NOT NULL CHECK(jenis IN ('Ditemukan', 'Hilang')),
    nama_barang TEXT NOT NULL,
    kategori TEXT NOT NULL,
    deskripsi TEXT NOT NULL DEFAULT '',
    lokasi TEXT NOT NULL,
    posisi_diamankan TEXT NOT NULL DEFAULT '',
    no_wa TEXT NOT NULL,
    foto_url TEXT DEFAULT NULL,
    status TEXT NOT NULL DEFAULT 'Aktif' CHECK(status IN ('Aktif', 'Diklaim')),
    nama_pengambil TEXT DEFAULT NULL,
    no_wa_pengambil TEXT DEFAULT NULL,
    claimed_by_user_id INTEGER DEFAULT NULL,
    claimed_at TEXT DEFAULT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (claimed_by_user_id) REFERENCES users(id) ON DELETE SET NULL
  );
`);

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password, storedHash) {
  const [salt, key] = String(storedHash).split(':');
  if (!salt || !key) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(key, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

function seedDatabase() {
  const userCount = db.prepare('SELECT COUNT(*) AS count FROM users').get().count;
  if (userCount > 0) return;

  const insertUser = db.prepare(`
    INSERT INTO users (username, nama, identitas, role, no_wa, password_hash)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const thlId = insertUser.run(
    'thl1',
    'Budi Santoso (Petugas THL)',
    'THL-001',
    'thl',
    '081234567890',
    hashPassword('thl123')
  ).lastInsertRowid;

  const mhs1Id = insertUser.run(
    '5025211001',
    'Naufal Pratama',
    '5025211001',
    'mahasiswa',
    '085678901234',
    hashPassword('mhs123')
  ).lastInsertRowid;

  const mhs2Id = insertUser.run(
    '5025211042',
    'Aisyah Rahma',
    '5025211042',
    'mahasiswa',
    '082198765432',
    hashPassword('mhs123')
  ).lastInsertRowid;

  const insertLaporan = db.prepare(`
    INSERT INTO laporan (
      user_id, jenis, nama_barang, kategori, deskripsi,
      lokasi, posisi_diamankan, no_wa, foto_url,
      status, nama_pengambil, claimed_by_user_id, claimed_at, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  // Sample Ditemukan (Aktif) - Skenario A
  insertLaporan.run(
    thlId,
    'Ditemukan',
    'Tumbler Corkcicle Hitam Matte 475ml',
    'Perlengkapan Minum/Makan',
    'Tumbler warna hitam matte, ada stiker kecil logo himpunan di bagian bawah.',
    'Ruang Kelas IF-204',
    'Disimpan di Pos Satpam / Ruang THL Lantai 1',
    '081234567890',
    null,
    'Aktif',
    null,
    null,
    null,
    '2026-12-14 08:30:00',
    '2026-12-14 08:30:00'
  );

  // Sample Ditemukan (Aktif) - Skenario A
  insertLaporan.run(
    thlId,
    'Ditemukan',
    'Charger Laptop Type-C Lenovo 65W',
    'Elektronik',
    'Adaptor warna hitam lengkap dengan kabel power, tertinggal di stopkontak meja barisan tengah.',
    'Lab Pemrograman Lantai 3',
    'Diamankan di Meja Admin THL Lantai 1',
    '081234567890',
    null,
    'Aktif',
    null,
    null,
    null,
    '2026-12-14 09:15:00',
    '2026-12-14 09:15:00'
  );

  // Sample Hilang (Aktif) - Skenario B
  insertLaporan.run(
    mhs2Id,
    'Hilang',
    'KTM & Dompet Kartu Kulit Coklat',
    'Kartu & Dokumen',
    'Berisi KTM a.n. Aisyah Rahma, KTP, dan 1 kartu e-money biru. Ciri khas ada gantungan pita krem.',
    'Sekitar Kantin Pusat / Parkiran Motor Barat',
    '',
    '082198765432',
    null,
    'Aktif',
    null,
    null,
    null,
    '2026-12-14 10:05:00',
    '2026-12-14 10:05:00'
  );

  // Sample Hilang (Aktif) - Skenario B
  insertLaporan.run(
    mhs1Id,
    'Hilang',
    'Kunci Motor Honda Vario + Gantungan Akrilik',
    'Kunci',
    'Kunci motor dengan remote hitam dan gantungan akrilik bertuliskan "Informatika".',
    'Ruang Baca Perpustakaan Lantai 2',
    '',
    '085678901234',
    null,
    'Aktif',
    null,
    null,
    null,
    '2026-12-13 16:40:00',
    '2026-12-13 16:40:00'
  );

  // Sample Diklaim (Locked history) - Skenario A selesai
  insertLaporan.run(
    thlId,
    'Ditemukan',
    'Earphone TWS Anker Soundcore R50i Putih',
    'Elektronik',
    'Charging case warna putih dengan silikon pelindung biru muda.',
    'Auditorium Lantai 1',
    'Disimpan di Pos THL Lantai 1',
    '081234567890',
    null,
    'Diklaim',
    'Dimas Wijaya - 5025211088',
    thlId,
    '2026-12-13 15:20:00',
    '2026-12-13 11:00:00',
    '2026-12-13 15:20:00'
  );
  db.prepare(`UPDATE laporan SET no_wa_pengambil = '081345678901' WHERE nama_pengambil = 'Dimas Wijaya - 5025211088'`).run();
}

seedDatabase();

// Safe schema migration for existing database files
const laporanCols = db.prepare('PRAGMA table_info(laporan)').all().map((c) => c.name);
if (!laporanCols.includes('no_wa_pengambil')) {
  db.exec('ALTER TABLE laporan ADD COLUMN no_wa_pengambil TEXT DEFAULT NULL');
}
// Ensure seeded Diklaim demo record has sample claimer WhatsApp for THL safety-net demo
db.prepare(`
  UPDATE laporan
  SET no_wa_pengambil = '081345678901'
  WHERE status = 'Diklaim' AND nama_pengambil = 'Dimas Wijaya - 5025211088' AND (no_wa_pengambil IS NULL OR no_wa_pengambil = '')
`).run();

module.exports = {
  db,
  hashPassword,
  verifyPassword,
};
