const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const express = require('express');
const multer = require('multer');
const { db, hashPassword, verifyPassword } = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;

const uploadsDir = path.join(__dirname, '..', 'uploads');
const frontendDir = path.join(__dirname, '..', 'frontend');
fs.mkdirSync(uploadsDir, { recursive: true });

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use('/uploads', express.static(uploadsDir));
app.use(express.static(frontendDir));

// Configure multer for optional photo uploads
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadsDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase() || '.jpg';
    const safeExt = ['.jpg', '.jpeg', '.png', '.webp', '.gif'].includes(ext) ? ext : '.jpg';
    cb(null, `barang-${Date.now()}-${crypto.randomBytes(4).toString('hex')}${safeExt}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
    if (allowed.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Format foto harus berupa JPG, PNG, WEBP, atau GIF (maks. 5MB).'));
    }
  },
});

function parseCookies(cookieHeader) {
  const cookies = {};
  if (!cookieHeader) return cookies;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = decodeURIComponent(part.slice(idx + 1).trim());
    cookies[key] = val;
  }
  return cookies;
}

function getSessionToken(req) {
  const auth = req.headers.authorization;
  if (auth && auth.startsWith('Bearer ')) {
    return auth.slice(7).trim();
  }
  const cookies = parseCookies(req.headers.cookie);
  return cookies.lf_session || null;
}

function getUserFromRequest(req) {
  const token = getSessionToken(req);
  if (!token) return null;

  const session = db.prepare(`
    SELECT s.token, s.expires_at, u.id, u.username, u.nama, u.identitas, u.role, u.no_wa
    FROM sessions s
    JOIN users u ON u.id = s.user_id
    WHERE s.token = ?
  `).get(token);

  if (!session) return null;
  if (new Date(session.expires_at).getTime() < Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    return null;
  }

  return {
    id: session.id,
    username: session.username,
    nama: session.nama,
    identitas: session.identitas,
    role: session.role,
    no_wa: session.no_wa,
  };
}

function requireAuth(req, res, next) {
  const user = getUserFromRequest(req);
  if (!user) {
    return res.status(401).json({
      success: false,
      message: 'Silakan login terlebih dahulu sebagai Mahasiswa atau THL/Admin.',
    });
  }
  req.user = user;
  next();
}

function createSession(userId, res) {
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  db.prepare('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)').run(
    token,
    userId,
    expiresAt
  );

  res.setHeader(
    'Set-Cookie',
    `lf_session=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${7 * 24 * 60 * 60}`
  );
  return token;
}

function removeUploadedFile(fotoUrl) {
  if (!fotoUrl || !fotoUrl.startsWith('/uploads/')) return;
  const filePath = path.join(__dirname, '..', fotoUrl.replace(/^\/+/, ''));
  if (fs.existsSync(filePath)) {
    fs.unlink(filePath, () => {});
  }
}

function normalizePhone(raw) {
  return String(raw || '').trim();
}

function getReportWithUser(id) {
  return db.prepare(`
    SELECT
      l.*,
      u.nama AS pelapor_nama,
      u.identitas AS pelapor_identitas,
      u.role AS pelapor_role
    FROM laporan l
    JOIN users u ON u.id = l.user_id
    WHERE l.id = ?
  `).get(id);
}

function sanitizeReportForViewer(row, viewerUser) {
  if (!row) return null;
  if (viewerUser && viewerUser.role === 'thl') {
    return row;
  }
  const { no_wa_pengambil, ...safeRow } = row;
  return safeRow;
}

// ==================== AUTH ROUTES ====================

app.get('/api/auth/me', (req, res) => {
  const user = getUserFromRequest(req);
  res.json({ success: true, user });
});

app.post('/api/auth/login', (req, res) => {
  const username = String(req.body.username || '').trim();
  const password = String(req.body.password || '');

  if (!username || !password) {
    return res.status(400).json({
      success: false,
      message: 'Username/NRP dan password wajib diisi.',
    });
  }

  const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
  if (!user || !verifyPassword(password, user.password_hash)) {
    return res.status(401).json({
      success: false,
      message: 'Username/NRP atau password salah.',
    });
  }

  const token = createSession(user.id, res);
  return res.json({
    success: true,
    token,
    user: {
      id: user.id,
      username: user.username,
      nama: user.nama,
      identitas: user.identitas,
      role: user.role,
      no_wa: user.no_wa,
    },
  });
});

app.post('/api/auth/register', (req, res) => {
  const username = String(req.body.username || '').trim();
  const nama = String(req.body.nama || '').trim();
  const identitas = String(req.body.identitas || username).trim();
  const role = req.body.role === 'thl' ? 'thl' : 'mahasiswa';
  const noWa = normalizePhone(req.body.no_wa);
  const password = String(req.body.password || '');

  if (!username || !nama || !identitas || !noWa || password.length < 4) {
    return res.status(400).json({
      success: false,
      message: 'Lengkapi Username, Nama, NRP/ID, Nomor WA, dan Password (minimal 4 karakter).',
    });
  }

  const existing = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
  if (existing) {
    return res.status(400).json({
      success: false,
      message: 'Username / NRP tersebut sudah terdaftar.',
    });
  }

  const result = db.prepare(`
    INSERT INTO users (username, nama, identitas, role, no_wa, password_hash)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(username, nama, identitas, role, noWa, hashPassword(password));

  const newUser = db
    .prepare('SELECT id, username, nama, identitas, role, no_wa FROM users WHERE id = ?')
    .get(result.lastInsertRowid);

  const token = createSession(newUser.id, res);
  return res.status(201).json({
    success: true,
    token,
    user: newUser,
  });
});

app.post('/api/auth/logout', (req, res) => {
  const token = getSessionToken(req);
  if (token) {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
  }
  res.setHeader('Set-Cookie', 'lf_session=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0');
  res.json({ success: true, message: 'Berhasil logout.' });
});

// ==================== LAPORAN ROUTES (SESUAI ALUR PDF) ====================

// GET /laporan - Filter berdasarkan kategori, status, jenis, atau kata kunci pencarian
app.get('/laporan', (req, res) => {
  const viewer = getUserFromRequest(req);
  const { jenis, kategori, status, search } = req.query;

  const conditions = [];
  const params = [];

  if (jenis && ['Ditemukan', 'Hilang'].includes(jenis)) {
    conditions.push('l.jenis = ?');
    params.push(jenis);
  }

  if (kategori && kategori !== 'Semua') {
    conditions.push('l.kategori = ?');
    params.push(kategori);
  }

  if (status && ['Aktif', 'Diklaim'].includes(status)) {
    conditions.push('l.status = ?');
    params.push(status);
  }

  if (search && String(search).trim() !== '') {
    const q = `%${String(search).trim()}%`;
    conditions.push(
      '(l.nama_barang LIKE ? OR l.deskripsi LIKE ? OR l.lokasi LIKE ? OR l.posisi_diamankan LIKE ? OR u.nama LIKE ? OR COALESCE(l.nama_pengambil, "") LIKE ?)'
    );
    params.push(q, q, q, q, q, q);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const rows = db
    .prepare(
      `
      SELECT
        l.*,
        u.nama AS pelapor_nama,
        u.identitas AS pelapor_identitas,
        u.role AS pelapor_role
      FROM laporan l
      JOIN users u ON u.id = l.user_id
      ${whereClause}
      ORDER BY
        CASE WHEN l.status = 'Aktif' THEN 0 ELSE 1 END,
        l.created_at DESC,
        l.id DESC
    `
    )
    .all(...params);

  const stats = db
    .prepare(
      `
      SELECT
        COUNT(*) AS total,
        SUM(CASE WHEN status = 'Aktif' THEN 1 ELSE 0 END) AS aktif,
        SUM(CASE WHEN status = 'Diklaim' THEN 1 ELSE 0 END) AS diklaim,
        SUM(CASE WHEN jenis = 'Ditemukan' AND status = 'Aktif' THEN 1 ELSE 0 END) AS ditemukan_aktif,
        SUM(CASE WHEN jenis = 'Hilang' AND status = 'Aktif' THEN 1 ELSE 0 END) AS hilang_aktif
      FROM laporan
    `
    )
    .get();

  res.json({
    success: true,
    total: rows.length,
    stats: {
      total: stats.total || 0,
      aktif: stats.aktif || 0,
      diklaim: stats.diklaim || 0,
      ditemukan_aktif: stats.ditemukan_aktif || 0,
      hilang_aktif: stats.hilang_aktif || 0,
    },
    data: rows.map((row) => sanitizeReportForViewer(row, viewer)),
  });
});

// GET /laporan/:id
app.get('/laporan/:id', (req, res) => {
  const viewer = getUserFromRequest(req);
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ success: false, message: 'ID laporan tidak valid.' });
  }

  const row = getReportWithUser(id);
  if (!row) {
    return res.status(404).json({ success: false, message: 'Laporan tidak ditemukan.' });
  }

  res.json({ success: true, data: sanitizeReportForViewer(row, viewer) });
});

// POST /laporan - Pencatatan Penemuan (Skenario A) & Pembuatan Laporan Hilang (Skenario B)
app.post('/laporan', requireAuth, (req, res, next) => {
  upload.single('foto')(req, res, (err) => {
    if (err) {
      return res.status(400).json({ success: false, message: err.message });
    }
    next();
  });
}, (req, res) => {
  const jenis = String(req.body.jenis || '').trim();
  const namaBarang = String(req.body.nama_barang || '').trim();
  const kategori = String(req.body.kategori || '').trim();
  const deskripsi = String(req.body.deskripsi || '').trim();
  const lokasi = String(req.body.lokasi || '').trim();
  const posisiDiamankan = String(req.body.posisi_diamankan || '').trim();
  const noWa = normalizePhone(req.body.no_wa || req.user.no_wa);
  const fotoUrl = req.file ? `/uploads/${req.file.filename}` : null;

  if (!['Ditemukan', 'Hilang'].includes(jenis)) {
    if (req.file) removeUploadedFile(fotoUrl);
    return res.status(400).json({
      success: false,
      message: 'Jenis laporan harus bernilai "Ditemukan" atau "Hilang".',
    });
  }

  if (!namaBarang || !kategori || !lokasi || !noWa) {
    if (req.file) removeUploadedFile(fotoUrl);
    return res.status(400).json({
      success: false,
      message: 'Nama barang, kategori, lokasi, dan nomor WA wajib diisi.',
    });
  }

  if (jenis === 'Ditemukan' && !posisiDiamankan) {
    if (req.file) removeUploadedFile(fotoUrl);
    return res.status(400).json({
      success: false,
      message: 'Untuk laporan Ditemukan, posisi barang diamankan wajib dicantumkan (misal: Pos Satpam / Ruang THL Lantai 1).',
    });
  }

  if (jenis === 'Hilang' && !deskripsi) {
    if (req.file) removeUploadedFile(fotoUrl);
    return res.status(400).json({
      success: false,
      message: 'Untuk laporan Hilang, deskripsi ciri-ciri barang wajib diisi.',
    });
  }

  const result = db
    .prepare(
      `
      INSERT INTO laporan (
        user_id, jenis, nama_barang, kategori, deskripsi,
        lokasi, posisi_diamankan, no_wa, foto_url, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Aktif')
    `
    )
    .run(
      req.user.id,
      jenis,
      namaBarang,
      kategori,
      deskripsi,
      lokasi,
      posisiDiamankan,
      noWa,
      fotoUrl
    );

  const created = getReportWithUser(result.lastInsertRowid);
  return res.status(201).json({
    success: true,
    message: `Laporan ${jenis} berhasil dibuat.`,
    data: created,
  });
});

// PUT /laporan/:id - Koreksi detail (saat Aktif) ATAU Verifikasi & Klaim (ubah ke Diklaim)
app.put('/laporan/:id', requireAuth, (req, res, next) => {
  upload.single('foto')(req, res, (err) => {
    if (err) {
      return res.status(400).json({ success: false, message: err.message });
    }
    next();
  });
}, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    if (req.file) removeUploadedFile(`/uploads/${req.file.filename}`);
    return res.status(400).json({ success: false, message: 'ID laporan tidak valid.' });
  }

  const existing = db.prepare('SELECT * FROM laporan WHERE id = ?').get(id);
  if (!existing) {
    if (req.file) removeUploadedFile(`/uploads/${req.file.filename}`);
    return res.status(404).json({ success: false, message: 'Laporan tidak ditemukan.' });
  }

  // ATURAN BISNIS 2: Penguncian Riwayat (400 Bad Request)
  if (existing.status === 'Diklaim') {
    if (req.file) removeUploadedFile(`/uploads/${req.file.filename}`);
    return res.status(400).json({
      success: false,
      code: 'REPORT_LOCKED',
      message: 'Penguncian Riwayat (400): Laporan yang sudah berstatus Diklaim terkunci dan tidak dapat diubah lagi.',
    });
  }

  // Cek hak akses: Petugas THL/Admin atau pemilik laporan
  if (req.user.role !== 'thl' && existing.user_id !== req.user.id) {
    if (req.file) removeUploadedFile(`/uploads/${req.file.filename}`);
    return res.status(403).json({
      success: false,
      message: 'Akses ditolak: Hanya pembuat laporan atau petugas THL/Admin yang dapat mengubah laporan ini.',
    });
  }

  const requestedStatus = req.body.status !== undefined ? String(req.body.status).trim() : existing.status;
  if (!['Aktif', 'Diklaim'].includes(requestedStatus)) {
    if (req.file) removeUploadedFile(`/uploads/${req.file.filename}`);
    return res.status(400).json({
      success: false,
      message: 'Status hanya boleh bernilai "Aktif" atau "Diklaim".',
    });
  }

  // ATURAN BISNIS 3: Wajib Identitas Pengambil & Nomor WA Pengambil saat status berubah ke Diklaim
  const namaPengambil =
    req.body.nama_pengambil !== undefined
      ? String(req.body.nama_pengambil).trim()
      : String(existing.nama_pengambil || '').trim();

  const noWaPengambil =
    req.body.no_wa_pengambil !== undefined
      ? normalizePhone(req.body.no_wa_pengambil)
      : normalizePhone(existing.no_wa_pengambil);

  if (requestedStatus === 'Diklaim' && !namaPengambil) {
    if (req.file) removeUploadedFile(`/uploads/${req.file.filename}`);
    return res.status(400).json({
      success: false,
      code: 'MISSING_CLAIMER_IDENTITY',
      message: 'Validasi Gagal (400): Kolom nama_pengambil (Nama & NRP Pengambil) wajib diisi untuk mengubah status menjadi Diklaim.',
    });
  }

  if (requestedStatus === 'Diklaim' && !noWaPengambil) {
    if (req.file) removeUploadedFile(`/uploads/${req.file.filename}`);
    return res.status(400).json({
      success: false,
      code: 'MISSING_CLAIMER_WA',
      message: 'Validasi Gagal (400): Kolom no_wa_pengambil (Nomor WA Pengambil) wajib diisi sebagai safety net serah terima.',
    });
  }

  // Update detail fields (jika dikirim dalam request)
  const jenis = req.body.jenis !== undefined ? String(req.body.jenis).trim() : existing.jenis;
  const namaBarang = req.body.nama_barang !== undefined ? String(req.body.nama_barang).trim() : existing.nama_barang;
  const kategori = req.body.kategori !== undefined ? String(req.body.kategori).trim() : existing.kategori;
  const deskripsi = req.body.deskripsi !== undefined ? String(req.body.deskripsi).trim() : existing.deskripsi;
  const lokasi = req.body.lokasi !== undefined ? String(req.body.lokasi).trim() : existing.lokasi;
  const posisiDiamankan =
    req.body.posisi_diamankan !== undefined ? String(req.body.posisi_diamankan).trim() : existing.posisi_diamankan;
  const noWa = req.body.no_wa !== undefined ? normalizePhone(req.body.no_wa) : existing.no_wa;

  if (!['Ditemukan', 'Hilang'].includes(jenis) || !namaBarang || !kategori || !lokasi || !noWa) {
    if (req.file) removeUploadedFile(`/uploads/${req.file.filename}`);
    return res.status(400).json({
      success: false,
      message: 'Field jenis, nama_barang, kategori, lokasi, dan no_wa tidak boleh kosong.',
    });
  }

  let fotoUrl = existing.foto_url;
  if (req.file) {
    removeUploadedFile(existing.foto_url);
    fotoUrl = `/uploads/${req.file.filename}`;
  } else if (req.body.hapus_foto === 'true' || req.body.hapus_foto === true) {
    removeUploadedFile(existing.foto_url);
    fotoUrl = null;
  }

  const isClaiming = requestedStatus === 'Diklaim';

  db.prepare(
    `
    UPDATE laporan
    SET
      jenis = ?,
      nama_barang = ?,
      kategori = ?,
      deskripsi = ?,
      lokasi = ?,
      posisi_diamankan = ?,
      no_wa = ?,
      foto_url = ?,
      status = ?,
      nama_pengambil = ?,
      no_wa_pengambil = ?,
      claimed_by_user_id = CASE WHEN ? = 'Diklaim' THEN ? ELSE claimed_by_user_id END,
      claimed_at = CASE WHEN ? = 'Diklaim' THEN datetime('now', 'localtime') ELSE claimed_at END,
      updated_at = datetime('now', 'localtime')
    WHERE id = ?
  `
  ).run(
    jenis,
    namaBarang,
    kategori,
    deskripsi,
    lokasi,
    posisiDiamankan,
    noWa,
    fotoUrl,
    requestedStatus,
    isClaiming ? namaPengambil : null,
    isClaiming ? noWaPengambil : null,
    requestedStatus,
    req.user.id,
    requestedStatus,
    id
  );

  const updated = getReportWithUser(id);
  return res.json({
    success: true,
    message: isClaiming
      ? 'Barang berhasil diverifikasi & diklaim. Riwayat laporan kini terkunci.'
      : 'Detail laporan berhasil diperbarui.',
    data: sanitizeReportForViewer(updated, req.user),
  });
});

// DELETE /laporan/:id - Pembatalan laporan (hanya saat status Aktif)
app.delete('/laporan/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ success: false, message: 'ID laporan tidak valid.' });
  }

  const existing = db.prepare('SELECT * FROM laporan WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ success: false, message: 'Laporan tidak ditemukan.' });
  }

  // ATURAN BISNIS 2: Penguncian Riwayat (400 Bad Request)
  if (existing.status === 'Diklaim') {
    return res.status(400).json({
      success: false,
      code: 'REPORT_LOCKED',
      message: 'Penguncian Riwayat (400): Laporan yang sudah berstatus Diklaim terkunci dan tidak dapat dihapus.',
    });
  }

  if (req.user.role !== 'thl' && existing.user_id !== req.user.id) {
    return res.status(403).json({
      success: false,
      message: 'Akses ditolak: Hanya pembuat laporan atau petugas THL/Admin yang dapat menghapus laporan ini.',
    });
  }

  removeUploadedFile(existing.foto_url);
  db.prepare('DELETE FROM laporan WHERE id = ?').run(id);

  return res.json({
    success: true,
    message: 'Laporan berhasil dihapus.',
  });
});

// Fallback ke index.html untuk route halaman non-API
app.get('/', (_req, res) => {
  res.sendFile(path.join(frontendDir, 'index.html'));
});

app.listen(PORT, () => {
  console.log(`Server Lost & Found Kampus berjalan di http://localhost:${PORT}`);
});
