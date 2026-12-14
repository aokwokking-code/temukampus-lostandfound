import { useCallback, useEffect, useState } from 'react';

const API_BASE = 'http://localhost:3000';
const TOKEN_KEY = 'lf_mb_its_token';

function formatWaLink(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return '#';
  const intl = digits.startsWith('0') ? `62${digits.slice(1)}` : digits;
  return `https://wa.me/${intl}`;
}

function formatDate(dateStr) {
  if (!dateStr) return '-';
  const normalized = String(dateStr).replace(' ', 'T');
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function resolvePhotoUrl(fotoUrl) {
  if (!fotoUrl) return '';
  if (fotoUrl.startsWith('http://') || fotoUrl.startsWith('https://')) return fotoUrl;
  return `${API_BASE}${fotoUrl}`;
}

export default function App() {
  const [user, setUser] = useState(null);
  const [categories, setCategories] = useState([]);
  const [reports, setReports] = useState([]);
  const [stats, setStats] = useState({
    total: 0,
    aktif: 0,
    diklaim: 0,
    ditemukan_aktif: 0,
    hilang_aktif: 0,
  });

  const [viewMode, setViewMode] = useState('grid');
  const [isMobileViewport, setIsMobileViewport] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );

  const [filters, setFilters] = useState({
    jenis_laporan: '',
    status: '',
    id_kategori: '',
    search: '',
  });
  const [searchInput, setSearchInput] = useState('');

  // Modals
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authTab, setAuthTab] = useState('login');
  const [authError, setAuthError] = useState('');

  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [reportModalError, setReportModalError] = useState('');
  const [editingReport, setEditingReport] = useState(null);
  const [removeExistingPhoto, setRemoveExistingPhoto] = useState(false);

  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [detailItem, setDetailItem] = useState(null);
  const [detailError, setDetailError] = useState('');

  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  const [mobileDraftFilters, setMobileDraftFilters] = useState({
    jenis_laporan: '',
    status: '',
    id_kategori: '',
  });

  // Auth forms
  const [loginForm, setLoginForm] = useState({ username: '', password: '' });
  const [registerForm, setRegisterForm] = useState({
    role: 'mahasiswa',
    nama: '',
    identitas: '',
    username: '',
    no_wa: '',
    password: '',
  });

  // Report form
  const [reportForm, setReportForm] = useState({
    jenis_laporan: 'Ditemukan',
    nama_barang: '',
    id_kategori: '1',
    lokasi_kejadian: '',
    no_wa_pelapor: '',
    lokasi_penyimpanan: '',
    deskripsi: '',
  });
  const [selectedPhotoFile, setSelectedPhotoFile] = useState(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState('');

  // Claim form
  const [claimForm, setClaimForm] = useState({
    nama_pengambil: '',
    nrp_pengambil: '',
    no_wa_pengambil: '',
  });

  // Toasts
  const [toasts, setToasts] = useState([]);

  const showToast = useCallback((message, type = 'info') => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const apiFetch = useCallback(async (endpoint, options = {}) => {
    const token = localStorage.getItem(TOKEN_KEY);
    const headers = new Headers(options.headers || {});
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }

    const res = await fetch(`${API_BASE}${endpoint}`, {
      credentials: 'include',
      ...options,
      headers,
    });

    let payload = {};
    try {
      payload = await res.json();
    } catch {
      payload = { success: false, message: 'Respon server tidak valid.' };
    }
    return { status: res.status, ok: res.ok, ...payload };
  }, []);

  const fetchCategories = useCallback(async () => {
    const res = await apiFetch('/kategori');
    if (res.ok && Array.isArray(res.data)) {
      setCategories(res.data);
    }
  }, [apiFetch]);

  const checkAuth = useCallback(async () => {
    const res = await apiFetch('/api/auth/me');
    setUser(res.ok ? res.user : null);
  }, [apiFetch]);

  const fetchReports = useCallback(async () => {
    const params = new URLSearchParams();
    if (filters.jenis_laporan) params.set('jenis_laporan', filters.jenis_laporan);
    if (filters.status) params.set('status', filters.status);
    if (filters.id_kategori) params.set('id_kategori', filters.id_kategori);
    if (filters.search.trim()) params.set('search', filters.search.trim());

    const query = params.toString();
    const res = await apiFetch(`/laporan${query ? `?${query}` : ''}`);
    if (!res.ok) {
      showToast(res.message || 'Gagal memuat laporan.', 'error');
      return;
    }

    setReports(res.data || []);
    setStats(
      res.stats || {
        total: 0,
        aktif: 0,
        diklaim: 0,
        ditemukan_aktif: 0,
        hilang_aktif: 0,
      }
    );
  }, [apiFetch, filters, showToast]);

  // Initial load
  useEffect(() => {
    fetchCategories();
    checkAuth();
  }, [fetchCategories, checkAuth]);

  useEffect(() => {
    fetchReports();
  }, [fetchReports]);

  // Search debounce
  useEffect(() => {
    const timer = setTimeout(() => {
      setFilters((prev) => (prev.search === searchInput ? prev : { ...prev, search: searchInput }));
    }, 220);
    return () => clearTimeout(timer);
  }, [searchInput]);

  // Responsive viewport listener & Escape key
  useEffect(() => {
    const onResize = () => setIsMobileViewport(window.innerWidth < 768);
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setAuthModalOpen(false);
        setReportModalOpen(false);
        setDetailModalOpen(false);
        setMobileFilterOpen(false);
      }
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  // Lock body scroll when any modal is open
  useEffect(() => {
    const anyOpen = authModalOpen || reportModalOpen || detailModalOpen || mobileFilterOpen;
    document.body.style.overflow = anyOpen ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [authModalOpen, reportModalOpen, detailModalOpen, mobileFilterOpen]);

  function canManageReport(item) {
    if (!user) return false;
    return user.role === 'thl' || item.user_id === null || user.id === item.user_id;
  }

  function resetAllFilters() {
    setSearchInput('');
    setFilters({ jenis_laporan: '', status: '', id_kategori: '', search: '' });
  }

  // ==================== AUTH HANDLERS ====================
  function openAuthModal(tab = 'login') {
    setAuthTab(tab);
    setAuthError('');
    setAuthModalOpen(true);
  }

  async function handleLogin(username, password) {
    setAuthError('');
    const res = await apiFetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });
    if (!res.ok) {
      const msg = res.message || 'Gagal masuk.';
      setAuthError(msg);
      showToast(msg, 'error');
      return;
    }
    if (res.token) {
      localStorage.setItem(TOKEN_KEY, res.token);
    }
    setUser(res.user);
    setAuthModalOpen(false);
    showToast(`Selamat datang, ${res.user.nama}!`, 'success');
    fetchReports();
  }

  async function handleRegister(e) {
    e.preventDefault();
    setAuthError('');
    const res = await apiFetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(registerForm),
    });
    if (!res.ok) {
      const msg = res.message || 'Registrasi gagal.';
      setAuthError(msg);
      showToast(msg, 'error');
      return;
    }
    if (res.token) {
      localStorage.setItem(TOKEN_KEY, res.token);
    }
    setUser(res.user);
    setAuthModalOpen(false);
    setRegisterForm({
      role: 'mahasiswa',
      nama: '',
      identitas: '',
      username: '',
      no_wa: '',
      password: '',
    });
    showToast(`Akun ${res.user.nama} berhasil dibuat!`, 'success');
    fetchReports();
  }

  async function handleLogout() {
    await apiFetch('/api/auth/logout', { method: 'POST' });
    localStorage.removeItem(TOKEN_KEY);
    setUser(null);
    showToast('Anda telah keluar dari akun.', 'info');
    fetchReports();
  }

  // ==================== CREATE / EDIT REPORT ====================
  function openCreateReportModal(defaultJenis = 'Ditemukan') {
    if (!user) {
      showToast('Silakan masuk terlebih dahulu untuk membuat laporan.', 'info');
      openAuthModal('login');
      return;
    }

    const defaultKategoriId = categories[0]?.id_kategori ? String(categories[0].id_kategori) : '1';
    setEditingReport(null);
    setRemoveExistingPhoto(false);
    setReportModalError('');
    setSelectedPhotoFile(null);
    setPhotoPreviewUrl('');
    setReportForm({
      jenis_laporan: defaultJenis,
      nama_barang: '',
      id_kategori: defaultKategoriId,
      lokasi_kejadian: '',
      no_wa_pelapor: user.no_wa || '',
      lokasi_penyimpanan: '',
      deskripsi: '',
    });
    setReportModalOpen(true);
  }

  function openEditReportModal(item) {
    setEditingReport(item);
    setRemoveExistingPhoto(false);
    setReportModalError('');
    setSelectedPhotoFile(null);
    setPhotoPreviewUrl(item.foto_url ? resolvePhotoUrl(item.foto_url) : '');
    setReportForm({
      jenis_laporan: item.jenis_laporan,
      nama_barang: item.nama_barang,
      id_kategori: String(item.id_kategori),
      lokasi_kejadian: item.lokasi_kejadian,
      no_wa_pelapor: item.no_wa_pelapor,
      lokasi_penyimpanan: item.lokasi_penyimpanan || '',
      deskripsi: item.deskripsi || '',
    });
    setDetailModalOpen(false);
    setReportModalOpen(true);
  }

  function handlePhotoChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setSelectedPhotoFile(file);
    setRemoveExistingPhoto(false);
    const reader = new FileReader();
    reader.onload = (ev) => {
      setPhotoPreviewUrl(String(ev.target?.result || ''));
    };
    reader.readAsDataURL(file);
  }

  function handleRemovePhoto() {
    setSelectedPhotoFile(null);
    setPhotoPreviewUrl('');
    setRemoveExistingPhoto(true);
  }

  async function handleSubmitReport(e) {
    e.preventDefault();
    setReportModalError('');

    const formData = new FormData();
    formData.append('jenis_laporan', reportForm.jenis_laporan);
    formData.append('nama_barang', reportForm.nama_barang.trim());
    formData.append('id_kategori', reportForm.id_kategori);
    formData.append('lokasi_kejadian', reportForm.lokasi_kejadian.trim());
    formData.append('no_wa_pelapor', reportForm.no_wa_pelapor.trim());
    formData.append(
      'lokasi_penyimpanan',
      reportForm.jenis_laporan === 'Ditemukan' ? reportForm.lokasi_penyimpanan.trim() : ''
    );
    formData.append('deskripsi', reportForm.deskripsi.trim());

    if (selectedPhotoFile) {
      formData.append('foto', selectedPhotoFile);
    } else if (editingReport && removeExistingPhoto) {
      formData.append('hapus_foto', 'true');
    }

    const endpoint = editingReport ? `/laporan/${editingReport.id_laporan}` : '/laporan';
    const method = editingReport ? 'PUT' : 'POST';

    const res = await apiFetch(endpoint, { method, body: formData });
    if (!res.ok) {
      const msg = `HTTP ${res.status}: ${res.message}`;
      setReportModalError(msg);
      showToast(msg, 'error');
      return;
    }

    setReportModalOpen(false);
    showToast(res.message || 'Laporan tersimpan.', 'success');
    fetchReports();
  }

  // ==================== DETAIL, CLAIM & LOCK ====================
  async function openDetailModal(idLaporan) {
    setDetailError('');
    const res = await apiFetch(`/laporan/${idLaporan}`);
    if (!res.ok) {
      showToast(res.message || 'Gagal memuat detail laporan.', 'error');
      return;
    }
    const item = res.data;
    setDetailItem(item);
    setClaimForm({
      nama_pengambil: '',
      nrp_pengambil: '',
      no_wa_pengambil:
        item.jenis_laporan === 'Hilang' && user?.role === 'mahasiswa' ? user.no_wa || '' : '',
    });
    setDetailModalOpen(true);
  }

  async function handleClaimReport(e) {
    e.preventDefault();
    if (!detailItem) return;
    setDetailError('');

    const res = await apiFetch(`/laporan/${detailItem.id_laporan}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        status: 'Diklaim',
        nama_pengambil: claimForm.nama_pengambil,
        nrp_pengambil: claimForm.nrp_pengambil,
        no_wa_pengambil: claimForm.no_wa_pengambil,
      }),
    });

    if (!res.ok) {
      const msg = `HTTP ${res.status}: ${res.message}`;
      setDetailError(msg);
      showToast(msg, 'error');
      return;
    }

    showToast(res.message || 'Status berubah menjadi Diklaim.', 'success');
    await fetchReports();
    await openDetailModal(detailItem.id_laporan);
  }

  async function handleDeleteReport(idLaporan) {
    const confirmed = window.confirm(
      'Yakin ingin menghapus laporan aktif ini? Tindakan tidak dapat dibatalkan.'
    );
    if (!confirmed) return;

    const res = await apiFetch(`/laporan/${idLaporan}`, { method: 'DELETE' });
    if (!res.ok) {
      const msg = `HTTP ${res.status}: ${res.message}`;
      setDetailError(msg);
      showToast(msg, 'error');
      return;
    }

    setDetailModalOpen(false);
    showToast('Laporan berhasil dihapus.', 'success');
    fetchReports();
  }

  async function handleTestLockRule(idLaporan) {
    const res = await apiFetch(`/laporan/${idLaporan}`, { method: 'DELETE' });
    const msg = `Hasil Uji Backend → HTTP ${res.status}: ${res.message}`;
    setDetailError(msg);
    showToast(msg, res.status === 400 ? 'error' : 'info');
  }

  // Filter summary tags
  const activeFilterTags = [];
  if (filters.jenis_laporan) activeFilterTags.push(`Jenis: ${filters.jenis_laporan}`);
  if (filters.status) activeFilterTags.push(`Status: ${filters.status}`);
  if (filters.id_kategori) {
    const matched = categories.find((c) => String(c.id_kategori) === String(filters.id_kategori));
    activeFilterTags.push(`Kategori: ${matched ? matched.nama_kategori : filters.id_kategori}`);
  }
  if (filters.search.trim()) activeFilterTags.push(`Kata kunci: "${filters.search.trim()}"`);

  const effectiveView = isMobileViewport ? 'grid' : viewMode;

  return (
    <>
      {/* Top Navigation */}
      <header className="topbar">
        <div className="topbar-inner">
          <div
            className="brand"
            role="button"
            tabIndex={0}
            onClick={resetAllFilters}
            onKeyDown={(e) => e.key === 'Enter' && resetAllFilters()}
          >
            <div className="brand-logo" aria-hidden="true">
              <svg
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <circle cx="11" cy="11" r="8" />
                <path d="m21 21-4.3-4.3" />
                <path d="M11 8v6" />
                <path d="M8 11h6" />
              </svg>
            </div>
            <div className="brand-text">
              <span className="brand-title">TemuKampus</span>
              <span className="brand-subtitle">Lost &amp; Found MB ITS</span>
            </div>
          </div>

          <div className="topbar-search desktop-only">
            <svg
              className="search-icon"
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <circle cx="11" cy="11" r="8" />
              <path d="m21 21-4.3-4.3" />
            </svg>
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Cari nama barang, lokasi di MB ITS, ciri, atau NRP..."
              aria-label="Cari laporan barang"
            />
          </div>

          <div className="topbar-actions">
            <button
              type="button"
              className="btn btn-primary desktop-only"
              onClick={() => openCreateReportModal('Ditemukan')}
            >
              <svg
                width="17"
                height="17"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
              >
                <path d="M12 5v14M5 12h14" />
              </svg>
              Buat Laporan
            </button>

            <div className="auth-area">
              {!user ? (
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => openAuthModal('login')}
                >
                  Masuk / Daftar
                </button>
              ) : (
                <>
                  <div className="user-pill">
                    <div
                      className={
                        user.role === 'thl' ? 'user-avatar role-thl' : 'user-avatar'
                      }
                    >
                      {(user.nama || 'U').trim().charAt(0).toUpperCase()}
                    </div>
                    <div className="user-meta">
                      <span className="user-name">{user.nama}</span>
                      <span className="user-role">
                        {user.role === 'thl' ? 'THL / Admin MB' : `Mhs • ${user.identitas}`}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    id="btnLogout"
                    className="btn btn-sm btn-outline"
                    onClick={handleLogout}
                  >
                    Keluar
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Main Responsive Shell */}
      <div className="app-shell">
        {/* Desktop Sidebar */}
        <aside className="sidebar desktop-only" aria-label="Filter dan Panduan">
          <div className="panel">
            <div className="panel-header">
              <h2>Filter Laporan</h2>
              <button type="button" className="btn-link" onClick={resetAllFilters}>
                Reset
              </button>
            </div>

            <div className="filter-group">
              <label className="filter-label">Jenis Laporan</label>
              <div className="segmented">
                {['', 'Ditemukan', 'Hilang'].map((val) => (
                  <button
                    key={val || 'all'}
                    type="button"
                    className={`seg-btn ${filters.jenis_laporan === val ? 'active' : ''}`}
                    onClick={() => setFilters((prev) => ({ ...prev, jenis_laporan: val }))}
                  >
                    {val || 'Semua'}
                  </button>
                ))}
              </div>
            </div>

            <div className="filter-group">
              <label className="filter-label">Status</label>
              <div className="segmented">
                {['', 'Aktif', 'Diklaim'].map((val) => (
                  <button
                    key={val || 'all'}
                    type="button"
                    className={`seg-btn ${filters.status === val ? 'active' : ''}`}
                    onClick={() => setFilters((prev) => ({ ...prev, status: val }))}
                  >
                    {val || 'Semua'}
                  </button>
                ))}
              </div>
            </div>

            <div className="filter-group">
              <label className="filter-label" htmlFor="desktopKategoriSelect">
                Kategori Barang
              </label>
              <select
                id="desktopKategoriSelect"
                className="input-select"
                value={filters.id_kategori}
                onChange={(e) =>
                  setFilters((prev) => ({ ...prev, id_kategori: e.target.value }))
                }
              >
                <option value="">Semua Kategori</option>
                {categories.map((cat) => (
                  <option key={cat.id_kategori} value={String(cat.id_kategori)}>
                    {cat.nama_kategori}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="panel info-panel">
            <h3>Alur Layanan MB ITS</h3>
            <ul className="guide-list">
              <li>
                <strong>Skenario A (Temuan):</strong> THL / warga MB ITS mencatat barang temuan &amp;
                lokasi penyimpanan. Pemilik datang verifikasi ciri &amp; mengisi Nama + NRP saat
                klaim.
              </li>
              <li>
                <strong>Skenario B (Hilang):</strong> Mahasiswa MB ITS melapor barang hilang &amp;
                nomor WA aktif agar penemu dapat menghubungi langsung.
              </li>
              <li>
                <strong>Kunci Riwayat:</strong> Laporan berstatus <em>Diklaim</em> terkunci otomatis
                dan tidak bisa diubah atau dihapus.
              </li>
            </ul>
          </div>
        </aside>

        {/* Main Content */}
        <main className="main-content">
          {/* Mobile & Tablet Search & Quick Filter Bar */}
          <section className="mobile-controls mobile-only" aria-label="Pencarian Mobile">
            <div className="mobile-search-row">
              <div className="search-box-mobile">
                <svg
                  className="search-icon"
                  width="17"
                  height="17"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <circle cx="11" cy="11" r="8" />
                  <path d="m21 21-4.3-4.3" />
                </svg>
                <input
                  type="search"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Cari barang, lokasi MB ITS, atau NRP..."
                  aria-label="Cari laporan barang"
                />
              </div>
              <button
                type="button"
                className="btn btn-outline icon-btn"
                aria-label="Buka Filter"
                onClick={() => {
                  setMobileDraftFilters({
                    jenis_laporan: filters.jenis_laporan,
                    status: filters.status,
                    id_kategori: filters.id_kategori,
                  });
                  setMobileFilterOpen(true);
                }}
              >
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
                </svg>
              </button>
            </div>

            <div className="chip-scroll">
              <button
                type="button"
                className={`chip ${!filters.jenis_laporan && !filters.status ? 'active' : ''}`}
                onClick={() => setFilters((p) => ({ ...p, jenis_laporan: '', status: '' }))}
              >
                Semua
              </button>
              <button
                type="button"
                className={`chip ${
                  filters.status === 'Aktif' && !filters.jenis_laporan ? 'active' : ''
                }`}
                onClick={() => setFilters((p) => ({ ...p, jenis_laporan: '', status: 'Aktif' }))}
              >
                Status Aktif
              </button>
              <button
                type="button"
                className={`chip ${
                  filters.jenis_laporan === 'Ditemukan' && !filters.status ? 'active' : ''
                }`}
                onClick={() =>
                  setFilters((p) => ({ ...p, jenis_laporan: 'Ditemukan', status: '' }))
                }
              >
                Ditemukan
              </button>
              <button
                type="button"
                className={`chip ${
                  filters.jenis_laporan === 'Hilang' && !filters.status ? 'active' : ''
                }`}
                onClick={() => setFilters((p) => ({ ...p, jenis_laporan: 'Hilang', status: '' }))}
              >
                Hilang
              </button>
              <button
                type="button"
                className={`chip ${
                  filters.status === 'Diklaim' && !filters.jenis_laporan ? 'active' : ''
                }`}
                onClick={() => setFilters((p) => ({ ...p, jenis_laporan: '', status: 'Diklaim' }))}
              >
                Diklaim
              </button>
            </div>
          </section>

          {/* Stats Overview */}
          <section className="stats-grid" aria-label="Ringkasan Statistik">
            <div className="stat-card">
              <span className="stat-label">Laporan Aktif</span>
              <strong className="stat-value">{stats.aktif}</strong>
              <span className="stat-hint">Menunggu pemilik/penemu</span>
            </div>
            <div className="stat-card stat-found">
              <span className="stat-label">Temuan Aktif</span>
              <strong className="stat-value">{stats.ditemukan_aktif}</strong>
              <span className="stat-hint">Diamankan di MB ITS</span>
            </div>
            <div className="stat-card stat-lost">
              <span className="stat-label">Hilang Aktif</span>
              <strong className="stat-value">{stats.hilang_aktif}</strong>
              <span className="stat-hint">Dicari mahasiswa</span>
            </div>
            <div className="stat-card stat-claimed">
              <span className="stat-label">Sudah Diklaim</span>
              <strong className="stat-value">{stats.diklaim}</strong>
              <span className="stat-hint">Riwayat terkunci</span>
            </div>
          </section>

          {/* Toolbar */}
          <section className="content-toolbar">
            <div className="toolbar-left">
              <h1 className="section-title">Daftar Laporan Barang MB ITS</h1>
              <span className="result-count">Menampilkan {reports.length} laporan</span>
            </div>

            <div className="toolbar-right">
              <div className="view-toggle desktop-only" role="group" aria-label="Mode Tampilan">
                <button
                  type="button"
                  className={`view-btn ${viewMode === 'grid' ? 'active' : ''}`}
                  onClick={() => setViewMode('grid')}
                  title="Tampilan Kartu"
                >
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                  >
                    <rect x="3" y="3" width="7" height="7" />
                    <rect x="14" y="3" width="7" height="7" />
                    <rect x="14" y="14" width="7" height="7" />
                    <rect x="3" y="14" width="7" height="7" />
                  </svg>
                  Kartu
                </button>
                <button
                  type="button"
                  className={`view-btn ${viewMode === 'table' ? 'active' : ''}`}
                  onClick={() => setViewMode('table')}
                  title="Tampilan Tabel"
                >
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                  >
                    <line x1="8" y1="6" x2="21" y2="6" />
                    <line x1="8" y1="12" x2="21" y2="12" />
                    <line x1="8" y1="18" x2="21" y2="18" />
                    <line x1="3" y1="6" x2="3.01" y2="6" />
                    <line x1="3" y1="12" x2="3.01" y2="12" />
                    <line x1="3" y1="18" x2="3.01" y2="18" />
                  </svg>
                  Tabel
                </button>
              </div>
            </div>
          </section>

          {/* Active Filters */}
          {activeFilterTags.length > 0 && (
            <div className="active-filters">
              <span>Filter aktif:</span>
              {activeFilterTags.map((tag) => (
                <span key={tag} className="filter-tag">
                  {tag}
                </span>
              ))}
              <button type="button" className="btn-link" onClick={resetAllFilters}>
                Hapus semua
              </button>
            </div>
          )}

          {/* Reports List / Grid / Table */}
          <section className="reports-grid" aria-live="polite">
            {reports.length === 0 ? (
              <div className="empty-state">
                <h3>Tidak ada laporan yang cocok</h3>
                <p>
                  Coba ubah filter kategori, status, kata kunci pencarian, atau buat laporan baru.
                </p>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => openCreateReportModal('Ditemukan')}
                >
                  + Buat Laporan Baru
                </button>
              </div>
            ) : effectiveView === 'table' ? (
              <div className="table-wrapper">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Jenis</th>
                      <th>Barang &amp; Kategori</th>
                      <th>Lokasi / Penyimpanan</th>
                      <th>Pelapor &amp; WA</th>
                      <th>Status</th>
                      <th>Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {reports.map((item) => (
                      <tr key={item.id_laporan}>
                        <td>
                          <span
                            className={`badge ${
                              item.jenis_laporan === 'Ditemukan'
                                ? 'badge-ditemukan'
                                : 'badge-hilang'
                            }`}
                          >
                            {item.jenis_laporan}
                          </span>
                        </td>
                        <td>
                          <strong>{item.nama_barang}</strong>
                          <div style={{ fontSize: '0.78rem', color: '#64748b' }}>
                            {item.nama_kategori}
                          </div>
                        </td>
                        <td>
                          <div>{item.lokasi_kejadian}</div>
                          {item.lokasi_penyimpanan && (
                            <div style={{ fontSize: '0.77rem', color: '#047857' }}>
                              Pos: {item.lokasi_penyimpanan}
                            </div>
                          )}
                        </td>
                        <td>
                          <div>{item.pelapor_nama}</div>
                          <a
                            href={formatWaLink(item.no_wa_pelapor)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn-link"
                          >
                            {item.no_wa_pelapor}
                          </a>
                        </td>
                        <td>
                          {item.status === 'Diklaim' ? (
                            <>
                              <span className="badge badge-diklaim">🔒 Diklaim</span>
                              <div
                                style={{ fontSize: '0.75rem', color: '#475569', marginTop: '4px' }}
                              >
                                {item.nama_pengambil} ({item.nrp_pengambil})
                              </div>
                            </>
                          ) : (
                            <span className="badge badge-aktif">Aktif</span>
                          )}
                        </td>
                        <td>
                          <button
                            type="button"
                            className="btn btn-sm btn-primary"
                            onClick={() => openDetailModal(item.id_laporan)}
                          >
                            Detail
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              reports.map((item) => (
                <article
                  key={item.id_laporan}
                  className={`report-card ${item.status === 'Diklaim' ? 'is-claimed' : ''}`}
                >
                  {item.foto_url && (
                    <div className="card-thumb">
                      <img
                        src={resolvePhotoUrl(item.foto_url)}
                        alt={item.nama_barang}
                        loading="lazy"
                      />
                    </div>
                  )}
                  <div className="card-body">
                    <div className="card-badges">
                      <div className="badge-group">
                        <span
                          className={`badge ${
                            item.jenis_laporan === 'Ditemukan' ? 'badge-ditemukan' : 'badge-hilang'
                          }`}
                        >
                          {item.jenis_laporan}
                        </span>
                        <span className="badge badge-kategori">{item.nama_kategori}</span>
                      </div>
                      <span
                        className={`badge ${
                          item.status === 'Diklaim' ? 'badge-diklaim' : 'badge-aktif'
                        }`}
                      >
                        {item.status === 'Diklaim' ? '🔒 Diklaim' : 'Aktif'}
                      </span>
                    </div>

                    <h3 className="card-title">{item.nama_barang}</h3>
                    {item.deskripsi && <p className="card-desc">{item.deskripsi}</p>}

                    <div className="card-meta">
                      <div className="meta-row">
                        <svg
                          width="15"
                          height="15"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                        >
                          <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                          <circle cx="12" cy="10" r="3" />
                        </svg>
                        <span>
                          <strong>
                            {item.jenis_laporan === 'Ditemukan'
                              ? 'Lokasi temuan'
                              : 'Perkiraan hilang'}
                            :
                          </strong>{' '}
                          {item.lokasi_kejadian}
                        </span>
                      </div>

                      {item.jenis_laporan === 'Ditemukan' && item.lokasi_penyimpanan && (
                        <div className="meta-row">
                          <svg
                            width="15"
                            height="15"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                          >
                            <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                            <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                          </svg>
                          <span>
                            <strong>Diamankan:</strong> {item.lokasi_penyimpanan}
                          </span>
                        </div>
                      )}

                      <div className="meta-row">
                        <svg
                          width="15"
                          height="15"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                        >
                          <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                          <circle cx="12" cy="7" r="4" />
                        </svg>
                        <span>
                          {item.pelapor_nama} • {formatDate(item.tanggal_laporan)}
                        </span>
                      </div>
                    </div>

                    {item.status === 'Diklaim' && (
                      <div className="claimed-banner">
                        <strong>Pengambil:</strong> {item.nama_pengambil} ({item.nrp_pengambil})
                      </div>
                    )}
                  </div>

                  <div className="card-footer">
                    <a
                      href={formatWaLink(item.no_wa_pelapor)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn-sm btn-outline"
                    >
                      WA: {item.no_wa_pelapor}
                    </a>
                    <button
                      type="button"
                      className="btn btn-sm btn-primary"
                      onClick={() => openDetailModal(item.id_laporan)}
                    >
                      Detail &amp; Aksi
                    </button>
                  </div>
                </article>
              ))
            )}
          </section>
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="mobile-bottom-nav mobile-only" aria-label="Navigasi Utama Mobile">
        <button
          type="button"
          className={`nav-item ${!filters.jenis_laporan ? 'active' : ''}`}
          onClick={() => setFilters((p) => ({ ...p, jenis_laporan: '' }))}
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
            <polyline points="9 22 9 12 15 12 15 22" />
          </svg>
          <span>Beranda</span>
        </button>

        <button
          type="button"
          className={`nav-item ${filters.jenis_laporan === 'Ditemukan' ? 'active' : ''}`}
          onClick={() => setFilters((p) => ({ ...p, jenis_laporan: 'Ditemukan' }))}
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
          </svg>
          <span>Temuan</span>
        </button>

        <button
          type="button"
          className="nav-item nav-fab"
          aria-label="Buat Laporan Baru"
          onClick={() => openCreateReportModal('Ditemukan')}
        >
          <span className="fab-circle">
            <svg
              width="22"
              height="22"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
            >
              <path d="M12 5v14M5 12h14" />
            </svg>
          </span>
          <span>Lapor</span>
        </button>

        <button
          type="button"
          className={`nav-item ${filters.jenis_laporan === 'Hilang' ? 'active' : ''}`}
          onClick={() => setFilters((p) => ({ ...p, jenis_laporan: 'Hilang' }))}
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.3-4.3" />
          </svg>
          <span>Hilang</span>
        </button>

        <button
          type="button"
          className="nav-item"
          onClick={() => {
            if (!user) {
              openAuthModal('login');
            } else if (window.confirm(`Masuk sebagai ${user.nama}. Ingin keluar dari akun?`)) {
              handleLogout();
            }
          }}
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          >
            <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
            <circle cx="12" cy="7" r="4" />
          </svg>
          <span>{user ? user.nama.split(' ')[0] : 'Masuk'}</span>
        </button>
      </nav>

      {/* ==================== MODAL AUTH ==================== */}
      {authModalOpen && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={(e) => e.target === e.currentTarget && setAuthModalOpen(false)}
        >
          <div className="modal modal-sm">
            <div className="modal-header">
              <h2>Masuk ke TemuKampus MB ITS</h2>
              <button
                type="button"
                className="modal-close"
                aria-label="Tutup"
                onClick={() => setAuthModalOpen(false)}
              >
                &times;
              </button>
            </div>
            <div className="modal-body">
              <div className="tabs">
                <button
                  type="button"
                  className={`tab-btn ${authTab === 'login' ? 'active' : ''}`}
                  onClick={() => {
                    setAuthTab('login');
                    setAuthError('');
                  }}
                >
                  Masuk
                </button>
                <button
                  type="button"
                  className={`tab-btn ${authTab === 'register' ? 'active' : ''}`}
                  onClick={() => {
                    setAuthTab('register');
                    setAuthError('');
                  }}
                >
                  Daftar Akun
                </button>
              </div>

              {authError && <div className="form-error-banner">{authError}</div>}

              {authTab === 'login' ? (
                <form
                  className="stack-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleLogin(loginForm.username.trim(), loginForm.password);
                  }}
                >
                  <div className="demo-box">
                    <span className="demo-title">Akun Demo Cepat (Untuk Pengujian):</span>
                    <div className="demo-buttons">
                      <button
                        type="button"
                        className="btn btn-sm btn-outline"
                        onClick={() => handleLogin('thl1', 'thl123')}
                      >
                        Petugas THL / Admin
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn-outline"
                        onClick={() => handleLogin('5031221001', 'mhs123')}
                      >
                        Mahasiswa (Naufal)
                      </button>
                    </div>
                  </div>

                  <div className="form-group">
                    <label htmlFor="loginUsername">Username / NRP</label>
                    <input
                      id="loginUsername"
                      type="text"
                      required
                      value={loginForm.username}
                      onChange={(e) =>
                        setLoginForm((p) => ({ ...p, username: e.target.value }))
                      }
                      placeholder="Contoh: thl1 atau 5031221001"
                    />
                  </div>
                  <div className="form-group">
                    <label htmlFor="loginPassword">Password</label>
                    <input
                      id="loginPassword"
                      type="password"
                      required
                      value={loginForm.password}
                      onChange={(e) =>
                        setLoginForm((p) => ({ ...p, password: e.target.value }))
                      }
                      placeholder="Masukkan password"
                    />
                  </div>
                  <button type="submit" className="btn btn-primary btn-block">
                    Masuk
                  </button>
                </form>
              ) : (
                <form className="stack-form" onSubmit={handleRegister}>
                  <div className="form-group">
                    <label htmlFor="regRole">Peran Akun</label>
                    <select
                      id="regRole"
                      className="input-select"
                      value={registerForm.role}
                      onChange={(e) =>
                        setRegisterForm((p) => ({ ...p, role: e.target.value }))
                      }
                    >
                      <option value="mahasiswa">Mahasiswa MB ITS</option>
                      <option value="thl">THL / Admin Departemen</option>
                    </select>
                  </div>
                  <div className="form-group">
                    <label htmlFor="regNama">Nama Lengkap</label>
                    <input
                      id="regNama"
                      type="text"
                      required
                      value={registerForm.nama}
                      onChange={(e) =>
                        setRegisterForm((p) => ({ ...p, nama: e.target.value }))
                      }
                      placeholder="Nama lengkap Anda"
                    />
                  </div>
                  <div className="form-row-2">
                    <div className="form-group">
                      <label htmlFor="regIdentitas">NRP / ID Petugas</label>
                      <input
                        id="regIdentitas"
                        type="text"
                        required
                        value={registerForm.identitas}
                        onChange={(e) =>
                          setRegisterForm((p) => ({ ...p, identitas: e.target.value }))
                        }
                        placeholder="5031221xxx / THL-MB-xx"
                      />
                    </div>
                    <div className="form-group">
                      <label htmlFor="regUsername">Username Login</label>
                      <input
                        id="regUsername"
                        type="text"
                        required
                        value={registerForm.username}
                        onChange={(e) =>
                          setRegisterForm((p) => ({ ...p, username: e.target.value }))
                        }
                        placeholder="NRP atau username"
                      />
                    </div>
                  </div>
                  <div className="form-row-2">
                    <div className="form-group">
                      <label htmlFor="regWa">Nomor WhatsApp</label>
                      <input
                        id="regWa"
                        type="text"
                        required
                        value={registerForm.no_wa}
                        onChange={(e) =>
                          setRegisterForm((p) => ({ ...p, no_wa: e.target.value }))
                        }
                        placeholder="0812xxxxxxxx"
                      />
                    </div>
                    <div className="form-group">
                      <label htmlFor="regPassword">Password</label>
                      <input
                        id="regPassword"
                        type="password"
                        required
                        minLength={4}
                        value={registerForm.password}
                        onChange={(e) =>
                          setRegisterForm((p) => ({ ...p, password: e.target.value }))
                        }
                        placeholder="Min. 4 karakter"
                      />
                    </div>
                  </div>
                  <button type="submit" className="btn btn-primary btn-block">
                    Daftar &amp; Masuk
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODAL BUAT / EDIT LAPORAN ==================== */}
      {reportModalOpen && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={(e) => e.target === e.currentTarget && setReportModalOpen(false)}
        >
          <div className="modal modal-md">
            <div className="modal-header">
              <h2>
                {editingReport ? `Edit Laporan #${editingReport.id_laporan}` : 'Buat Laporan Baru'}
              </h2>
              <button
                type="button"
                className="modal-close"
                aria-label="Tutup"
                onClick={() => setReportModalOpen(false)}
              >
                &times;
              </button>
            </div>
            <form className="modal-body stack-form" noValidate onSubmit={handleSubmitReport}>
              {reportModalError && <div className="form-error-banner">{reportModalError}</div>}

              <div className="form-group">
                <label>Jenis Laporan</label>
                <div className="radio-cards">
                  <label className="radio-card">
                    <input
                      type="radio"
                      name="jenis_laporan"
                      value="Ditemukan"
                      checked={reportForm.jenis_laporan === 'Ditemukan'}
                      onChange={(e) =>
                        setReportForm((p) => ({ ...p, jenis_laporan: e.target.value }))
                      }
                    />
                    <div className="radio-card-body">
                      <strong>Barang Ditemukan</strong>
                      <span>Skenario A — THL / Warga menemukan barang tertinggal</span>
                    </div>
                  </label>
                  <label className="radio-card">
                    <input
                      type="radio"
                      name="jenis_laporan"
                      value="Hilang"
                      checked={reportForm.jenis_laporan === 'Hilang'}
                      onChange={(e) =>
                        setReportForm((p) => ({ ...p, jenis_laporan: e.target.value }))
                      }
                    />
                    <div className="radio-card-body">
                      <strong>Barang Hilang</strong>
                      <span>Skenario B — Mahasiswa melapor kehilangan barang</span>
                    </div>
                  </label>
                </div>
              </div>

              <div className="form-row-2">
                <div className="form-group">
                  <label htmlFor="formNamaBarang">
                    Nama Barang <span className="req">*</span>
                  </label>
                  <input
                    id="formNamaBarang"
                    type="text"
                    value={reportForm.nama_barang}
                    onChange={(e) =>
                      setReportForm((p) => ({ ...p, nama_barang: e.target.value }))
                    }
                    placeholder="Contoh: Tumbler / Charger Laptop"
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="formKategori">
                    Kategori <span className="req">*</span>
                  </label>
                  <select
                    id="formKategori"
                    className="input-select"
                    value={reportForm.id_kategori}
                    onChange={(e) =>
                      setReportForm((p) => ({ ...p, id_kategori: e.target.value }))
                    }
                  >
                    {categories.map((cat) => (
                      <option key={cat.id_kategori} value={String(cat.id_kategori)}>
                        {cat.nama_kategori}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="form-row-2">
                <div className="form-group">
                  <label htmlFor="formLokasi">
                    {reportForm.jenis_laporan === 'Ditemukan'
                      ? 'Lokasi Temuan'
                      : 'Perkiraan Lokasi Hilang'}{' '}
                    <span className="req">*</span>
                  </label>
                  <input
                    id="formLokasi"
                    type="text"
                    value={reportForm.lokasi_kejadian}
                    onChange={(e) =>
                      setReportForm((p) => ({ ...p, lokasi_kejadian: e.target.value }))
                    }
                    placeholder={
                      reportForm.jenis_laporan === 'Ditemukan'
                        ? 'Contoh: Ruang Kelas MB-204'
                        : 'Contoh: Sekitar Kantin & Selasar MB ITS'
                    }
                  />
                </div>
                <div className="form-group">
                  <label htmlFor="formNoWa">
                    Nomor WhatsApp Aktif <span className="req">*</span>
                  </label>
                  <input
                    id="formNoWa"
                    type="text"
                    value={reportForm.no_wa_pelapor}
                    onChange={(e) =>
                      setReportForm((p) => ({ ...p, no_wa_pelapor: e.target.value }))
                    }
                    placeholder="Contoh: 081234567890"
                  />
                </div>
              </div>

              {reportForm.jenis_laporan === 'Ditemukan' && (
                <div className="form-group">
                  <label htmlFor="formPosisiDiamankan">
                    Lokasi Penyimpanan (Barang Diamankan) <span className="req">*</span>
                  </label>
                  <input
                    id="formPosisiDiamankan"
                    type="text"
                    value={reportForm.lokasi_penyimpanan}
                    onChange={(e) =>
                      setReportForm((p) => ({ ...p, lokasi_penyimpanan: e.target.value }))
                    }
                    placeholder="Contoh: Disimpan di Pos Satpam / Ruang THL MB ITS Lantai 1"
                  />
                </div>
              )}

              <div className="form-group">
                <label htmlFor="formDeskripsi">
                  Deskripsi &amp; Ciri-ciri Barang <span className="req">*</span>
                </label>
                <textarea
                  id="formDeskripsi"
                  rows={3}
                  value={reportForm.deskripsi}
                  onChange={(e) =>
                    setReportForm((p) => ({ ...p, deskripsi: e.target.value }))
                  }
                  placeholder="Jelaskan warna, merek, stiker, atau ciri spesifik lainnya..."
                />
              </div>

              <div className="form-group">
                <label htmlFor="formFoto">Foto Barang (Opsional, JPG/PNG/WEBP maks. 5MB)</label>
                <div className="upload-box">
                  <input
                    id="formFoto"
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    onChange={handlePhotoChange}
                  />
                  {photoPreviewUrl && (
                    <div className="photo-preview-wrap">
                      <img src={photoPreviewUrl} alt="Preview foto barang" />
                      <button
                        type="button"
                        className="btn btn-sm btn-danger-outline"
                        onClick={handleRemovePhoto}
                      >
                        Hapus Foto
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div className="modal-footer-inline">
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => setReportModalOpen(false)}
                >
                  Batal
                </button>
                <button type="submit" className="btn btn-primary">
                  {editingReport ? 'Simpan Perubahan' : 'Kirim Laporan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================== MODAL DETAIL & VERIFIKASI KLAIM ==================== */}
      {detailModalOpen && detailItem && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={(e) => e.target === e.currentTarget && setDetailModalOpen(false)}
        >
          <div className="modal modal-lg">
            <div className="modal-header">
              <div className="detail-header-badges">
                <span
                  className={`badge ${
                    detailItem.jenis_laporan === 'Ditemukan' ? 'badge-ditemukan' : 'badge-hilang'
                  }`}
                >
                  {detailItem.jenis_laporan === 'Ditemukan'
                    ? 'Barang Ditemukan'
                    : 'Barang Hilang'}
                </span>{' '}
                <span className="badge badge-kategori">{detailItem.nama_kategori}</span>{' '}
                <span
                  className={`badge ${
                    detailItem.status === 'Diklaim' ? 'badge-diklaim' : 'badge-aktif'
                  }`}
                >
                  {detailItem.status === 'Diklaim'
                    ? '🔒 Diklaim (Terkunci)'
                    : 'Status: Aktif'}
                </span>
              </div>
              <button
                type="button"
                className="modal-close"
                aria-label="Tutup"
                onClick={() => setDetailModalOpen(false)}
              >
                &times;
              </button>
            </div>

            <div className="modal-body">
              {detailError && <div className="form-error-banner">{detailError}</div>}

              <div className={`detail-layout ${detailItem.foto_url ? 'has-photo' : ''}`}>
                {detailItem.foto_url && (
                  <div className="detail-photo">
                    <img
                      src={resolvePhotoUrl(detailItem.foto_url)}
                      alt={detailItem.nama_barang}
                    />
                  </div>
                )}
                <div>
                  <h3 className="detail-title">{detailItem.nama_barang}</h3>
                  <p className="detail-desc">
                    {detailItem.deskripsi || 'Tidak ada deskripsi tambahan.'}
                  </p>

                  <div className="detail-info-grid">
                    <div className="info-item">
                      <span>
                        {detailItem.jenis_laporan === 'Ditemukan'
                          ? 'Lokasi Temuan'
                          : 'Perkiraan Lokasi Hilang'}
                      </span>
                      <strong>{detailItem.lokasi_kejadian}</strong>
                    </div>

                    {detailItem.jenis_laporan === 'Ditemukan' && (
                      <div className="info-item">
                        <span>Lokasi Penyimpanan</span>
                        <strong>{detailItem.lokasi_penyimpanan || '-'}</strong>
                      </div>
                    )}

                    <div className="info-item">
                      <span>Pelapor</span>
                      <strong>
                        {detailItem.pelapor_nama} ({detailItem.pelapor_identitas})
                      </strong>
                    </div>

                    <div className="info-item">
                      <span>Nomor WhatsApp Pelapor</span>
                      <strong>{detailItem.no_wa_pelapor}</strong>
                    </div>

                    <div className="info-item">
                      <span>Tanggal Laporan</span>
                      <strong>{formatDate(detailItem.tanggal_laporan)}</strong>
                    </div>
                  </div>
                </div>
              </div>

              {detailItem.status === 'Diklaim' ? (
                <div className="locked-panel">
                  <h3>🔒 Riwayat Serah Terima Terkunci</h3>
                  <p>
                    <strong>Nama Pengambil:</strong> {detailItem.nama_pengambil || '-'}
                    <br />
                    <strong>NRP Pengambil:</strong> {detailItem.nrp_pengambil || '-'}
                    <br />
                    <strong>Waktu Diklaim:</strong> {formatDate(detailItem.claimed_at)}
                  </p>

                  {user?.role === 'thl' && (
                    <div className="safety-net-box">
                      <div className="safety-net-header">
                        <div>
                          <div className="safety-net-title">
                            🛡️ Safety Net THL — Kontak Mahasiswa Pengambil
                          </div>
                          <div
                            style={{
                              fontSize: '0.86rem',
                              fontWeight: 700,
                              color: '#0f172a',
                              marginTop: '2px',
                            }}
                          >
                            No. WA Pengambil: {detailItem.no_wa_pengambil || 'Belum tercatat'}
                          </div>
                        </div>
                        {detailItem.no_wa_pengambil && (
                          <a
                            href={formatWaLink(detailItem.no_wa_pengambil)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn btn-sm btn-wa"
                          >
                            Hubungi WA Pengambil
                          </a>
                        )}
                      </div>
                      <div className="safety-net-note">
                        Khusus login THL/Admin: nomor ini disimpan sebagai jaring pengaman untuk
                        memastikan barang benar-benar kembali ke pemilik asli atau meminta
                        pertanggungjawaban bila terjadi salah klaim.
                      </div>
                    </div>
                  )}

                  <div
                    style={{
                      marginTop: '10px',
                      display: 'flex',
                      gap: '8px',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                    }}
                  >
                    <span style={{ fontSize: '0.78rem', color: '#475569' }}>
                      Sesuai aturan bisnis, laporan Diklaim tidak dapat diubah (PUT) atau dihapus
                      (DELETE).
                    </span>
                    {user && (
                      <button
                        type="button"
                        className="btn btn-sm btn-outline"
                        onClick={() => handleTestLockRule(detailItem.id_laporan)}
                      >
                        Uji Proteksi Lock (400 Bad Request)
                      </button>
                    )}
                  </div>
                </div>
              ) : canManageReport(detailItem) ? (
                <form className="claim-panel" noValidate onSubmit={handleClaimReport}>
                  <h3>
                    {detailItem.jenis_laporan === 'Ditemukan'
                      ? 'Verifikasi & Serah Terima (Klaim Barang)'
                      : 'Penyelesaian Laporan Kehilangan'}
                  </h3>
                  <p>
                    {detailItem.jenis_laporan === 'Ditemukan'
                      ? 'Setelah ciri-ciri barang cocok, wajib masukkan Nama Pengambil dan NRP Pengambil (serta No. WA Pengambil untuk safety net THL) guna mengunci riwayat.'
                      : 'Jika barang sudah ditemukan dan kembali ke pemilik, wajib cantumkan Nama Pengambil dan NRP Pengambil untuk menyelesaikan laporan.'}
                  </p>
                  <div className="form-row-2" style={{ marginBottom: '10px' }}>
                    <div className="form-group">
                      <label htmlFor="inputNamaPengambil">
                        Nama Pengambil <span className="req">*</span>
                      </label>
                      <input
                        id="inputNamaPengambil"
                        type="text"
                        value={claimForm.nama_pengambil}
                        onChange={(e) =>
                          setClaimForm((p) => ({ ...p, nama_pengambil: e.target.value }))
                        }
                        placeholder="Contoh: Raka Aditya"
                      />
                    </div>
                    <div className="form-group">
                      <label htmlFor="inputNrpPengambil">
                        NRP Pengambil <span className="req">*</span>
                      </label>
                      <input
                        id="inputNrpPengambil"
                        type="text"
                        value={claimForm.nrp_pengambil}
                        onChange={(e) =>
                          setClaimForm((p) => ({ ...p, nrp_pengambil: e.target.value }))
                        }
                        placeholder="Contoh: 5031221023"
                      />
                    </div>
                  </div>
                  <div className="form-group" style={{ marginBottom: '10px' }}>
                    <label htmlFor="inputNoWaPengambil">
                      Nomor WA Pengambil (Safety Net THL)
                    </label>
                    <input
                      id="inputNoWaPengambil"
                      type="text"
                      value={claimForm.no_wa_pengambil}
                      onChange={(e) =>
                        setClaimForm((p) => ({ ...p, no_wa_pengambil: e.target.value }))
                      }
                      placeholder="Contoh: 081345678901"
                    />
                  </div>
                  <button type="submit" className="btn btn-success btn-block">
                    Konfirmasi Diklaim
                  </button>
                </form>
              ) : (
                !user && (
                  <div className="locked-panel">
                    <h3>Ingin Mengklaim atau Mengelola Laporan Ini?</h3>
                    <p>
                      Silakan masuk sebagai Petugas THL/Admin MB ITS atau pembuat laporan untuk
                      verifikasi klaim, edit, atau hapus laporan.
                    </p>
                  </div>
                )
              )}

              <div className="detail-actions">
                <div className="detail-actions-left">
                  <a
                    href={formatWaLink(detailItem.no_wa_pelapor)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-sm btn-wa"
                  >
                    Hubungi WhatsApp ({detailItem.no_wa_pelapor})
                  </a>
                </div>
                <div className="detail-actions-right">
                  {detailItem.status !== 'Diklaim' && canManageReport(detailItem) && (
                    <>
                      <button
                        type="button"
                        className="btn btn-sm btn-outline"
                        onClick={() => openEditReportModal(detailItem)}
                      >
                        Edit Detail
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn-danger-outline"
                        onClick={() => handleDeleteReport(detailItem.id_laporan)}
                      >
                        Hapus Laporan
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    className="btn btn-sm btn-outline"
                    onClick={() => setDetailModalOpen(false)}
                  >
                    Tutup
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODAL FILTER MOBILE ==================== */}
      {mobileFilterOpen && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={(e) => e.target === e.currentTarget && setMobileFilterOpen(false)}
        >
          <div className="modal modal-sm">
            <div className="modal-header">
              <h2>Filter Laporan</h2>
              <button
                type="button"
                className="modal-close"
                aria-label="Tutup"
                onClick={() => setMobileFilterOpen(false)}
              >
                &times;
              </button>
            </div>
            <div className="modal-body stack-form">
              <div className="form-group">
                <label htmlFor="mobileJenisSelect">Jenis Laporan</label>
                <select
                  id="mobileJenisSelect"
                  className="input-select"
                  value={mobileDraftFilters.jenis_laporan}
                  onChange={(e) =>
                    setMobileDraftFilters((p) => ({ ...p, jenis_laporan: e.target.value }))
                  }
                >
                  <option value="">Semua Jenis</option>
                  <option value="Ditemukan">Barang Ditemukan</option>
                  <option value="Hilang">Barang Hilang</option>
                </select>
              </div>
              <div className="form-group">
                <label htmlFor="mobileStatusSelect">Status</label>
                <select
                  id="mobileStatusSelect"
                  className="input-select"
                  value={mobileDraftFilters.status}
                  onChange={(e) =>
                    setMobileDraftFilters((p) => ({ ...p, status: e.target.value }))
                  }
                >
                  <option value="">Semua Status</option>
                  <option value="Aktif">Aktif</option>
                  <option value="Diklaim">Diklaim (Terkunci)</option>
                </select>
              </div>
              <div className="form-group">
                <label htmlFor="mobileKategoriSelect">Kategori</label>
                <select
                  id="mobileKategoriSelect"
                  className="input-select"
                  value={mobileDraftFilters.id_kategori}
                  onChange={(e) =>
                    setMobileDraftFilters((p) => ({ ...p, id_kategori: e.target.value }))
                  }
                >
                  <option value="">Semua Kategori</option>
                  {categories.map((cat) => (
                    <option key={cat.id_kategori} value={String(cat.id_kategori)}>
                      {cat.nama_kategori}
                    </option>
                  ))}
                </select>
              </div>
              <div className="modal-footer-inline">
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => {
                    setMobileFilterOpen(false);
                    resetAllFilters();
                  }}
                >
                  Reset
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    setFilters((p) => ({
                      ...p,
                      jenis_laporan: mobileDraftFilters.jenis_laporan,
                      status: mobileDraftFilters.status,
                      id_kategori: mobileDraftFilters.id_kategori,
                    }));
                    setMobileFilterOpen(false);
                  }}
                >
                  Terapkan
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Toast Container */}
      <div className="toast-container" aria-live="polite">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`toast ${
              t.type === 'success' ? 'toast-success' : t.type === 'error' ? 'toast-error' : ''
            }`}
          >
            {t.message}
          </div>
        ))}
      </div>
    </>
  );
}
