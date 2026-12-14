import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import multer from 'multer';
import { db, hashPassword, verifyPassword } from './database.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;

const uploadsDir = path.join(__dirname, '..', 'uploads');
fs.mkdirSync(uploadsDir, { recursive: true });

app.use(
  cors({
    origin: ['http://localhost:5173', 'http://127.0.0.1:5173', 'http://localhost:3000'],
    credentials: true,
  })
);
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use('/uploads', express.static(uploadsDir));

// Multer untuk upload foto opsional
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

  const session = db
    .prepare(
      `
      SELECT s.token, s.expires_at, u.id, u.username, u.nama, u.identitas, u.role, u.no_wa
      FROM sessions s
      JOIN users u ON u.id = s.user_id
      WHERE s.token = ?
    `
    )
    .get(token);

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

function isValidKategori(idKategori) {
  if (!Number.isInteger(idKategori) || idKategori <= 0) return false;
  const row = db.prepare('SELECT id_kategori FROM kategori WHERE id_kategori = ?').get(idKategori);
  return Boolean(row);
}

function getReportWithDetails(idLaporan) {
  return db
    .prepare(
      `
      SELECT
        l.*,
        k.nama_kategori,
        COALESCE(u.nama, 'Warga / Pelapor MB ITS') AS pelapor_nama,
        COALESCE(u.identitas, '-') AS pelapor_identitas,
        COALESCE(u.role, 'mahasiswa') AS pelapor_role
      FROM laporan l
      JOIN kategori k ON k.id_kategori = l.id_kategori
      LEFT JOIN users u ON u.id = l.user_id
      WHERE l.id_laporan = ?
    `
    )
    .get(idLaporan);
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

  const result = db
    .prepare(
      `
      INSERT INTO users (username, nama, identitas, role, no_wa, password_hash)
      VALUES (?, ?, ?, ?, ?, ?)
    `
    )
    .run(username, nama, identitas, role, noWa, hashPassword(password));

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

// ==================== KATEGORI ROUTE ====================

app.get('/kategori', (_req, res) => {
  const rows = db.prepare('SELECT id_kategori, nama_kategori FROM kategori ORDER BY id_kategori ASC').all();
  res.json({ success: true, data: rows });
});

// ==================== LAPORAN CRUD ROUTES ====================

// GET /laporan
app.get('/laporan', (req, res) => {
  const viewer = getUserFromRequest(req);
  const jenisLaporan = req.query.jenis_laporan || req.query.jenis || '';
  const idKategori = req.query.id_kategori ? Number(req.query.id_kategori) : null;
  const status = req.query.status || '';
  const search = req.query.search || '';

  const conditions = [];
  const params = [];

  if (jenisLaporan && ['Ditemukan', 'Hilang'].includes(jenisLaporan)) {
    conditions.push('l.jenis_laporan = ?');
    params.push(jenisLaporan);
  }

  if (idKategori && Number.isInteger(idKategori) && idKategori > 0) {
    conditions.push('l.id_kategori = ?');
    params.push(idKategori);
  }

  if (status && ['Aktif', 'Diklaim'].includes(status)) {
    conditions.push('l.status = ?');
    params.push(status);
  }

  if (String(search).trim() !== '') {
    const q = `%${String(search).trim()}%`;
    conditions.push(
      '(l.nama_barang LIKE ? OR l.deskripsi LIKE ? OR l.lokasi_kejadian LIKE ? OR l.lokasi_penyimpanan LIKE ? OR k.nama_kategori LIKE ? OR COALESCE(u.nama, "") LIKE ? OR COALESCE(l.nama_pengambil, "") LIKE ? OR COALESCE(l.nrp_pengambil, "") LIKE ?)'
    );
    params.push(q, q, q, q, q, q, q, q);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const rows = db
    .prepare(
      `
      SELECT
        l.*,
        k.nama_kategori,
        COALESCE(u.nama, 'Warga / Pelapor MB ITS') AS pelapor_nama,
        COALESCE(u.identitas, '-') AS pelapor_identitas,
        COALESCE(u.role, 'mahasiswa') AS pelapor_role
      FROM laporan l
      JOIN kategori k ON k.id_kategori = l.id_kategori
      LEFT JOIN users u ON u.id = l.user_id
      ${whereClause}
      ORDER BY
        CASE WHEN l.status = 'Aktif' THEN 0 ELSE 1 END,
        l.tanggal_laporan DESC,
        l.id_laporan DESC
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
        SUM(CASE WHEN jenis_laporan = 'Ditemukan' AND status = 'Aktif' THEN 1 ELSE 0 END) AS ditemukan_aktif,
        SUM(CASE WHEN jenis_laporan = 'Hilang' AND status = 'Aktif' THEN 1 ELSE 0 END) AS hilang_aktif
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

  const row = getReportWithDetails(id);
  if (!row) {
    return res.status(404).json({ success: false, message: 'Laporan tidak ditemukan.' });
  }

  res.json({ success: true, data: sanitizeReportForViewer(row, viewer) });
});

// POST /laporan
app.post(
  '/laporan',
  (req, res, next) => {
    upload.single('foto')(req, res, (err) => {
      if (err) {
        return res.status(400).json({ success: false, message: err.message });
      }
      next();
    });
  },
  (req, res) => {
    const reqUser = getUserFromRequest(req);
    const jenisLaporan = String(req.body.jenis_laporan || '').trim();
    const idKategori = Number(req.body.id_kategori);
    const namaBarang = String(req.body.nama_barang || '').trim();
    const deskripsi = String(req.body.deskripsi || '').trim();
    const lokasiKejadian = String(req.body.lokasi_kejadian || '').trim();
    const lokasiPenyimpanan = String(req.body.lokasi_penyimpanan || '').trim();
    const noWaPelapor = normalizePhone(req.body.no_wa_pelapor || reqUser?.no_wa || '');
    const fotoUrl = req.file ? `/uploads/${req.file.filename}` : null;

    if (!['Hilang', 'Ditemukan'].includes(jenisLaporan)) {
      if (req.file) removeUploadedFile(fotoUrl);
      return res.status(400).json({
        success: false,
        message: 'Validasi Gagal (400): jenis_laporan harus bernilai "Hilang" atau "Ditemukan".',
      });
    }

    if (!isValidKategori(idKategori)) {
      if (req.file) removeUploadedFile(fotoUrl);
      return res.status(400).json({
        success: false,
        message: 'Validasi Gagal (400): id_kategori tidak valid atau tidak ditemukan di tabel kategori.',
      });
    }

    if (!namaBarang || !deskripsi || !lokasiKejadian || !noWaPelapor) {
      if (req.file) removeUploadedFile(fotoUrl);
      return res.status(400).json({
        success: false,
        message: 'Validasi Gagal (400): nama_barang, deskripsi, lokasi_kejadian, dan no_wa_pelapor wajib diisi.',
      });
    }

    if (jenisLaporan === 'Ditemukan' && !lokasiPenyimpanan) {
      if (req.file) removeUploadedFile(fotoUrl);
      return res.status(400).json({
        success: false,
        message: 'Validasi Gagal (400): Untuk laporan Ditemukan, lokasi_penyimpanan wajib diisi (misal: Pos Satpam / Ruang THL MB ITS Lantai 1).',
      });
    }

    const result = db
      .prepare(
        `
        INSERT INTO laporan (
          id_kategori, user_id, jenis_laporan, nama_barang, deskripsi,
          lokasi_kejadian, lokasi_penyimpanan, no_wa_pelapor, foto_url, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Aktif')
      `
      )
      .run(
        idKategori,
        reqUser?.id ?? null,
        jenisLaporan,
        namaBarang,
        deskripsi,
        lokasiKejadian,
        jenisLaporan === 'Ditemukan' ? lokasiPenyimpanan : '',
        noWaPelapor,
        fotoUrl
      );

    const created = getReportWithDetails(result.lastInsertRowid);
    return res.status(201).json({
      success: true,
      message: `Laporan ${jenisLaporan} berhasil dibuat dengan status Aktif.`,
      data: sanitizeReportForViewer(created, reqUser),
    });
  }
);

// PUT /laporan/:id
app.put(
  '/laporan/:id',
  (req, res, next) => {
    upload.single('foto')(req, res, (err) => {
      if (err) {
        return res.status(400).json({ success: false, message: err.message });
      }
      next();
    });
  },
  (req, res) => {
    const reqUser = getUserFromRequest(req);
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      if (req.file) removeUploadedFile(`/uploads/${req.file.filename}`);
      return res.status(400).json({ success: false, message: 'ID laporan tidak valid.' });
    }

    const existing = db.prepare('SELECT * FROM laporan WHERE id_laporan = ?').get(id);
    if (!existing) {
      if (req.file) removeUploadedFile(`/uploads/${req.file.filename}`);
      return res.status(404).json({ success: false, message: 'Laporan tidak ditemukan.' });
    }

    // ATURAN BISNIS: Penguncian Riwayat (HTTP 400)
    if (existing.status === 'Diklaim') {
      if (req.file) removeUploadedFile(`/uploads/${req.file.filename}`);
      return res.status(400).json({
        success: false,
        code: 'REPORT_LOCKED',
        message: 'Penguncian Riwayat (400): Laporan yang sudah berstatus Diklaim terkunci dan tidak dapat diubah lagi.',
      });
    }

    if (reqUser && reqUser.role !== 'thl' && existing.user_id !== null && existing.user_id !== reqUser.id) {
      if (req.file) removeUploadedFile(`/uploads/${req.file.filename}`);
      return res.status(403).json({
        success: false,
        message: 'Akses ditolak: Hanya pembuat laporan atau petugas THL/Admin MB ITS yang dapat mengubah laporan ini.',
      });
    }

    const requestedStatus = req.body.status !== undefined ? String(req.body.status).trim() : existing.status;
    if (!['Aktif', 'Diklaim'].includes(requestedStatus)) {
      if (req.file) removeUploadedFile(`/uploads/${req.file.filename}`);
      return res.status(400).json({
        success: false,
        message: 'Validasi Gagal (400): status hanya boleh bernilai "Aktif" atau "Diklaim".',
      });
    }

    const namaPengambil =
      req.body.nama_pengambil !== undefined
        ? String(req.body.nama_pengambil).trim()
        : String(existing.nama_pengambil || '').trim();
    const nrpPengambil =
      req.body.nrp_pengambil !== undefined
        ? String(req.body.nrp_pengambil).trim()
        : String(existing.nrp_pengambil || '').trim();
    const noWaPengambil =
      req.body.no_wa_pengambil !== undefined
        ? normalizePhone(req.body.no_wa_pengambil)
        : normalizePhone(existing.no_wa_pengambil);

    // ATURAN BISNIS: Wajib nama_pengambil & nrp_pengambil saat klaim (HTTP 400)
    if (requestedStatus === 'Diklaim' && (!namaPengambil || !nrpPengambil)) {
      if (req.file) removeUploadedFile(`/uploads/${req.file.filename}`);
      return res.status(400).json({
        success: false,
        code: 'MISSING_CLAIMER_IDENTITY',
        message: 'Validasi Gagal (400): nama_pengambil dan nrp_pengambil wajib diisi untuk mengubah status menjadi Diklaim.',
      });
    }

    const jenisLaporan =
      req.body.jenis_laporan !== undefined ? String(req.body.jenis_laporan).trim() : existing.jenis_laporan;
    const idKategori =
      req.body.id_kategori !== undefined ? Number(req.body.id_kategori) : existing.id_kategori;
    const namaBarang =
      req.body.nama_barang !== undefined ? String(req.body.nama_barang).trim() : existing.nama_barang;
    const deskripsi =
      req.body.deskripsi !== undefined ? String(req.body.deskripsi).trim() : existing.deskripsi;
    const lokasiKejadian =
      req.body.lokasi_kejadian !== undefined ? String(req.body.lokasi_kejadian).trim() : existing.lokasi_kejadian;
    const lokasiPenyimpanan =
      req.body.lokasi_penyimpanan !== undefined
        ? String(req.body.lokasi_penyimpanan).trim()
        : existing.lokasi_penyimpanan;
    const noWaPelapor =
      req.body.no_wa_pelapor !== undefined ? normalizePhone(req.body.no_wa_pelapor) : existing.no_wa_pelapor;

    if (!['Hilang', 'Ditemukan'].includes(jenisLaporan)) {
      if (req.file) removeUploadedFile(`/uploads/${req.file.filename}`);
      return res.status(400).json({
        success: false,
        message: 'Validasi Gagal (400): jenis_laporan harus bernilai "Hilang" atau "Ditemukan".',
      });
    }

    if (!isValidKategori(idKategori)) {
      if (req.file) removeUploadedFile(`/uploads/${req.file.filename}`);
      return res.status(400).json({
        success: false,
        message: 'Validasi Gagal (400): id_kategori tidak valid.',
      });
    }

    if (!namaBarang || !deskripsi || !lokasiKejadian || !noWaPelapor) {
      if (req.file) removeUploadedFile(`/uploads/${req.file.filename}`);
      return res.status(400).json({
        success: false,
        message: 'Validasi Gagal (400): nama_barang, deskripsi, lokasi_kejadian, dan no_wa_pelapor tidak boleh kosong.',
      });
    }

    if (jenisLaporan === 'Ditemukan' && !lokasiPenyimpanan) {
      if (req.file) removeUploadedFile(`/uploads/${req.file.filename}`);
      return res.status(400).json({
        success: false,
        message: 'Validasi Gagal (400): Untuk laporan Ditemukan, lokasi_penyimpanan tidak boleh kosong.',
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
        id_kategori = ?,
        jenis_laporan = ?,
        nama_barang = ?,
        deskripsi = ?,
        lokasi_kejadian = ?,
        lokasi_penyimpanan = ?,
        no_wa_pelapor = ?,
        foto_url = ?,
        status = ?,
        nama_pengambil = ?,
        nrp_pengambil = ?,
        no_wa_pengambil = ?,
        claimed_by_user_id = CASE WHEN ? = 'Diklaim' THEN ? ELSE claimed_by_user_id END,
        claimed_at = CASE WHEN ? = 'Diklaim' THEN datetime('now', 'localtime') ELSE claimed_at END,
        updated_at = datetime('now', 'localtime')
      WHERE id_laporan = ?
    `
    ).run(
      idKategori,
      jenisLaporan,
      namaBarang,
      deskripsi,
      lokasiKejadian,
      jenisLaporan === 'Ditemukan' ? lokasiPenyimpanan : '',
      noWaPelapor,
      fotoUrl,
      requestedStatus,
      isClaiming ? namaPengambil : null,
      isClaiming ? nrpPengambil : null,
      isClaiming ? noWaPengambil || null : null,
      requestedStatus,
      reqUser?.id ?? null,
      requestedStatus,
      id
    );

    const updated = getReportWithDetails(id);
    return res.json({
      success: true,
      message: isClaiming
        ? 'Barang berhasil diverifikasi & diklaim. Riwayat laporan kini terkunci.'
        : 'Detail laporan berhasil diperbarui.',
      data: sanitizeReportForViewer(updated, reqUser),
    });
  }
);

// DELETE /laporan/:id
app.delete('/laporan/:id', (req, res) => {
  const reqUser = getUserFromRequest(req);
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ success: false, message: 'ID laporan tidak valid.' });
  }

  const existing = db.prepare('SELECT * FROM laporan WHERE id_laporan = ?').get(id);
  if (!existing) {
    return res.status(404).json({ success: false, message: 'Laporan tidak ditemukan.' });
  }

  // ATURAN BISNIS: Penguncian Riwayat (HTTP 400)
  if (existing.status === 'Diklaim') {
    return res.status(400).json({
      success: false,
      code: 'REPORT_LOCKED',
      message: 'Penguncian Riwayat (400): Laporan yang sudah berstatus Diklaim terkunci dan tidak dapat dihapus.',
    });
  }

  if (reqUser && reqUser.role !== 'thl' && existing.user_id !== null && existing.user_id !== reqUser.id) {
    return res.status(403).json({
      success: false,
      message: 'Akses ditolak: Hanya pembuat laporan atau petugas THL/Admin MB ITS yang dapat menghapus laporan ini.',
    });
  }

  removeUploadedFile(existing.foto_url);
  db.prepare('DELETE FROM laporan WHERE id_laporan = ?').run(id);

  return res.json({
    success: true,
    message: 'Laporan berhasil dihapus.',
  });
});

app.listen(PORT, () => {
  console.log(`Backend Lost & Found MB ITS berjalan di http://localhost:${PORT}`);
});
