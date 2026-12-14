const state = {
  user: null,
  reports: [],
  viewMode: 'grid',
  filters: {
    jenis: '',
    status: '',
    kategori: 'Semua',
    search: '',
  },
  removeExistingPhoto: false,
  editingReport: null,
};

// ==================== DOM ELEMENTS ====================
const authArea = document.getElementById('authArea');
const reportsContainer = document.getElementById('reportsContainer');
const resultCount = document.getElementById('resultCount');
const activeFilterSummary = document.getElementById('activeFilterSummary');

const statAktif = document.getElementById('statAktif');
const statDitemukan = document.getElementById('statDitemukan');
const statHilang = document.getElementById('statHilang');
const statDiklaim = document.getElementById('statDiklaim');

const desktopSearchInput = document.getElementById('desktopSearchInput');
const mobileSearchInput = document.getElementById('mobileSearchInput');
const desktopKategoriSelect = document.getElementById('desktopKategoriSelect');

const authModal = document.getElementById('authModal');
const reportFormModal = document.getElementById('reportFormModal');
const detailModal = document.getElementById('detailModal');
const mobileFilterModal = document.getElementById('mobileFilterModal');

const loginForm = document.getElementById('loginForm');
const registerForm = document.getElementById('registerForm');
const reportForm = document.getElementById('reportForm');

const formReportId = document.getElementById('formReportId');
const formNamaBarang = document.getElementById('formNamaBarang');
const formKategori = document.getElementById('formKategori');
const formLokasi = document.getElementById('formLokasi');
const formNoWa = document.getElementById('formNoWa');
const formPosisiDiamankan = document.getElementById('formPosisiDiamankan');
const formDeskripsi = document.getElementById('formDeskripsi');
const formFoto = document.getElementById('formFoto');
const photoPreviewWrap = document.getElementById('photoPreviewWrap');
const photoPreviewImg = document.getElementById('photoPreviewImg');
const groupPosisiDiamankan = document.getElementById('groupPosisiDiamankan');
const labelFormLokasi = document.getElementById('labelFormLokasi');
const labelFormDeskripsi = document.getElementById('labelFormDeskripsi');

// ==================== HELPERS ====================
function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatWaLink(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return '#';
  const intl = digits.startsWith('0') ? `62${digits.slice(1)}` : digits;
  return `https://wa.me/${intl}`;
}

function formatDate(dateStr) {
  if (!dateStr) return '-';
  const normalized = dateStr.replace(' ', 'T');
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

function showToast(message, type = 'info') {
  const container = document.getElementById('toastContainer');
  const toast = document.createElement('div');
  toast.className = `toast ${type === 'success' ? 'toast-success' : type === 'error' ? 'toast-error' : ''}`;
  toast.textContent = message;
  container.appendChild(toast);
  setTimeout(() => {
    toast.remove();
  }, 4200);
}

function openModal(el) {
  el.classList.remove('hidden');
  document.body.style.overflow = 'hidden';
}

function closeModal(el) {
  el.classList.add('hidden');
  const anyOpen = document.querySelectorAll('.modal-backdrop:not(.hidden)').length > 0;
  if (!anyOpen) {
    document.body.style.overflow = '';
  }
}

function canManageReport(item) {
  if (!state.user) return false;
  return state.user.role === 'thl' || state.user.id === item.user_id;
}

async function apiFetch(url, options = {}) {
  const res = await fetch(url, {
    credentials: 'same-origin',
    ...options,
  });
  let payload = {};
  try {
    payload = await res.json();
  } catch {
    payload = { success: false, message: 'Respon server tidak valid.' };
  }
  return { status: res.status, ok: res.ok, ...payload };
}

// ==================== AUTH ====================
async function checkAuth() {
  const res = await apiFetch('/api/auth/me');
  state.user = res.ok ? res.user : null;
  renderAuthArea();
}

function renderAuthArea() {
  const mobileAccountLabel = document.getElementById('mobileAccountLabel');
  if (!state.user) {
    authArea.innerHTML = `
      <button type="button" class="btn btn-outline" id="btnOpenLogin">Masuk / Daftar</button>
    `;
    document.getElementById('btnOpenLogin').addEventListener('click', () => openAuthModal('login'));
    if (mobileAccountLabel) mobileAccountLabel.textContent = 'Masuk';
    return;
  }

  const initial = (state.user.nama || 'U').trim().charAt(0).toUpperCase();
  const roleLabel = state.user.role === 'thl' ? 'THL / Admin' : `Mhs • ${state.user.identitas}`;
  const avatarClass = state.user.role === 'thl' ? 'user-avatar role-thl' : 'user-avatar';

  authArea.innerHTML = `
    <div class="user-pill">
      <div class="${avatarClass}">${escapeHtml(initial)}</div>
      <div class="user-meta">
        <span class="user-name">${escapeHtml(state.user.nama)}</span>
        <span class="user-role">${escapeHtml(roleLabel)}</span>
      </div>
    </div>
    <button type="button" class="btn btn-sm btn-outline" id="btnLogout">Keluar</button>
  `;
  document.getElementById('btnLogout').addEventListener('click', handleLogout);

  if (mobileAccountLabel) {
    const firstName = state.user.nama.split(' ')[0];
    mobileAccountLabel.textContent = firstName;
  }
}

function openAuthModal(tab = 'login') {
  switchAuthTab(tab);
  openModal(authModal);
}

function switchAuthTab(tab) {
  document.querySelectorAll('[data-auth-tab]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.authTab === tab);
  });
  loginForm.classList.toggle('hidden', tab !== 'login');
  registerForm.classList.toggle('hidden', tab !== 'register');
}

async function handleLogin(username, password) {
  const res = await apiFetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  if (!res.ok) {
    showToast(res.message || 'Gagal masuk.', 'error');
    return;
  }
  state.user = res.user;
  renderAuthArea();
  closeModal(authModal);
  showToast(`Selamat datang, ${res.user.nama}!`, 'success');
  await fetchReports();
}

async function handleLogout() {
  await apiFetch('/api/auth/logout', { method: 'POST' });
  state.user = null;
  renderAuthArea();
  showToast('Anda telah keluar dari akun.', 'info');
  await fetchReports();
}

// ==================== REPORTS FETCH & RENDER ====================
async function fetchReports() {
  const params = new URLSearchParams();
  if (state.filters.jenis) params.set('jenis', state.filters.jenis);
  if (state.filters.status) params.set('status', state.filters.status);
  if (state.filters.kategori && state.filters.kategori !== 'Semua') {
    params.set('kategori', state.filters.kategori);
  }
  if (state.filters.search.trim()) {
    params.set('search', state.filters.search.trim());
  }

  const query = params.toString();
  const res = await apiFetch(`/laporan${query ? `?${query}` : ''}`);
  if (!res.ok) {
    showToast(res.message || 'Gagal memuat laporan.', 'error');
    return;
  }

  state.reports = res.data || [];
  const s = res.stats || {};
  statAktif.textContent = s.aktif ?? 0;
  statDitemukan.textContent = s.ditemukan_aktif ?? 0;
  statHilang.textContent = s.hilang_aktif ?? 0;
  statDiklaim.textContent = s.diklaim ?? 0;

  resultCount.textContent = `Menampilkan ${state.reports.length} laporan`;
  syncFilterControls();
  renderFilterSummary();
  renderReports();
}

function syncFilterControls() {
  // Desktop segmented buttons
  document.querySelectorAll('#desktopJenisFilter .seg-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.jenis === state.filters.jenis);
  });
  document.querySelectorAll('#desktopStatusFilter .seg-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.status === state.filters.status);
  });
  desktopKategoriSelect.value = state.filters.kategori;

  // Sync search inputs
  if (desktopSearchInput.value !== state.filters.search) {
    desktopSearchInput.value = state.filters.search;
  }
  if (mobileSearchInput.value !== state.filters.search) {
    mobileSearchInput.value = state.filters.search;
  }

  // Mobile quick chips
  document.querySelectorAll('#mobileQuickChips .chip').forEach((chip) => {
    const type = chip.dataset.filterType;
    const val = chip.dataset.value;
    let isActive = false;
    if (type === 'all') {
      isActive = !state.filters.jenis && !state.filters.status;
    } else if (type === 'jenis') {
      isActive = state.filters.jenis === val && !state.filters.status;
    } else if (type === 'status') {
      isActive = state.filters.status === val && !state.filters.jenis;
    }
    chip.classList.toggle('active', isActive);
  });

  // Mobile bottom nav
  document.querySelectorAll('.mobile-bottom-nav .nav-item[data-nav]').forEach((item) => {
    const nav = item.dataset.nav;
    const active =
      (nav === 'all' && !state.filters.jenis) ||
      (nav === state.filters.jenis);
    item.classList.toggle('active', active);
  });
}

function renderFilterSummary() {
  const tags = [];
  if (state.filters.jenis) tags.push(`Jenis: ${state.filters.jenis}`);
  if (state.filters.status) tags.push(`Status: ${state.filters.status}`);
  if (state.filters.kategori && state.filters.kategori !== 'Semua') {
    tags.push(`Kategori: ${state.filters.kategori}`);
  }
  if (state.filters.search.trim()) {
    tags.push(`Kata kunci: "${state.filters.search.trim()}"`);
  }

  if (tags.length === 0) {
    activeFilterSummary.classList.add('hidden');
    activeFilterSummary.innerHTML = '';
    return;
  }

  activeFilterSummary.classList.remove('hidden');
  activeFilterSummary.innerHTML = `
    <span>Filter aktif:</span>
    ${tags.map((t) => `<span class="filter-tag">${escapeHtml(t)}</span>`).join('')}
    <button type="button" class="btn-link" id="btnClearTags">Hapus semua</button>
  `;
  document.getElementById('btnClearTags').addEventListener('click', resetAllFilters);
}

function resetAllFilters() {
  state.filters = { jenis: '', status: '', kategori: 'Semua', search: '' };
  fetchReports();
}

function renderReports() {
  const isMobileViewport = window.innerWidth < 768;
  const effectiveView = isMobileViewport ? 'grid' : state.viewMode;

  if (state.reports.length === 0) {
    reportsContainer.className = 'reports-grid';
    reportsContainer.innerHTML = `
      <div class="empty-state">
        <h3>Tidak ada laporan yang cocok</h3>
        <p>Coba ubah filter kategori, status, kata kunci pencarian, atau buat laporan baru.</p>
        <button type="button" class="btn btn-primary" id="btnEmptyCreate">+ Buat Laporan Baru</button>
      </div>
    `;
    document.getElementById('btnEmptyCreate').addEventListener('click', () => openCreateReportModal());
    return;
  }

  if (effectiveView === 'table') {
    renderTableView();
  } else {
    renderGridView();
  }
}

function renderGridView() {
  reportsContainer.className = 'reports-grid';
  reportsContainer.innerHTML = state.reports
    .map((item) => {
      const jenisBadge =
        item.jenis === 'Ditemukan'
          ? '<span class="badge badge-ditemukan">Ditemukan</span>'
          : '<span class="badge badge-hilang">Hilang</span>';
      const statusBadge =
        item.status === 'Diklaim'
          ? '<span class="badge badge-diklaim">🔒 Diklaim</span>'
          : '<span class="badge badge-aktif">Aktif</span>';

      const thumbHtml = item.foto_url
        ? `<div class="card-thumb"><img src="${escapeHtml(item.foto_url)}" alt="${escapeHtml(item.nama_barang)}" loading="lazy" /></div>`
        : '';

      const lokasiLabel = item.jenis === 'Ditemukan' ? 'Lokasi temuan' : 'Perkiraan hilang';
      const posisiHtml =
        item.jenis === 'Ditemukan' && item.posisi_diamankan
          ? `<div class="meta-row">
               <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                 <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
                 <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
               </svg>
               <span><strong>Diamankan:</strong> ${escapeHtml(item.posisi_diamankan)}</span>
             </div>`
          : '';

      const claimedHtml =
        item.status === 'Diklaim'
          ? `<div class="claimed-banner">
               <strong>Pengambil:</strong> ${escapeHtml(item.nama_pengambil || '-')}
             </div>`
          : '';

      return `
        <article class="report-card ${item.status === 'Diklaim' ? 'is-claimed' : ''}">
          ${thumbHtml}
          <div class="card-body">
            <div class="card-badges">
              <div class="badge-group">
                ${jenisBadge}
                <span class="badge badge-kategori">${escapeHtml(item.kategori)}</span>
              </div>
              ${statusBadge}
            </div>

            <h3 class="card-title">${escapeHtml(item.nama_barang)}</h3>
            ${item.deskripsi ? `<p class="card-desc">${escapeHtml(item.deskripsi)}</p>` : ''}

            <div class="card-meta">
              <div class="meta-row">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path>
                  <circle cx="12" cy="10" r="3"></circle>
                </svg>
                <span><strong>${lokasiLabel}:</strong> ${escapeHtml(item.lokasi)}</span>
              </div>
              ${posisiHtml}
              <div class="meta-row">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
                  <circle cx="12" cy="7" r="4"></circle>
                </svg>
                <span>${escapeHtml(item.pelapor_nama)} • ${escapeHtml(formatDate(item.created_at))}</span>
              </div>
            </div>

            ${claimedHtml}
          </div>

          <div class="card-footer">
            <a
              href="${formatWaLink(item.no_wa)}"
              target="_blank"
              rel="noopener noreferrer"
              class="btn btn-sm btn-outline"
              title="Hubungi via WhatsApp: ${escapeHtml(item.no_wa)}"
            >
              WA: ${escapeHtml(item.no_wa)}
            </a>
            <button type="button" class="btn btn-sm btn-primary" data-detail-id="${item.id}">
              Detail &amp; Aksi
            </button>
          </div>
        </article>
      `;
    })
    .join('');

  reportsContainer.querySelectorAll('[data-detail-id]').forEach((btn) => {
    btn.addEventListener('click', () => openDetailModal(Number(btn.dataset.detailId)));
  });
}

function renderTableView() {
  reportsContainer.className = 'reports-grid';
  reportsContainer.innerHTML = `
    <div class="table-wrapper">
      <table class="data-table">
        <thead>
          <tr>
            <th>Jenis</th>
            <th>Barang &amp; Kategori</th>
            <th>Lokasi / Posisi Diamankan</th>
            <th>Pelapor &amp; WA</th>
            <th>Status</th>
            <th>Aksi</th>
          </tr>
        </thead>
        <tbody>
          ${state.reports
            .map((item) => {
              const jenisBadge =
                item.jenis === 'Ditemukan'
                  ? '<span class="badge badge-ditemukan">Ditemukan</span>'
                  : '<span class="badge badge-hilang">Hilang</span>';
              const statusBadge =
                item.status === 'Diklaim'
                  ? `<span class="badge badge-diklaim">🔒 Diklaim</span><div style="font-size:0.75rem;color:#475569;margin-top:4px;">${escapeHtml(item.nama_pengambil || '')}</div>`
                  : '<span class="badge badge-aktif">Aktif</span>';

              return `
                <tr>
                  <td>${jenisBadge}</td>
                  <td>
                    <strong>${escapeHtml(item.nama_barang)}</strong>
                    <div style="font-size:0.78rem;color:#64748b;">${escapeHtml(item.kategori)}</div>
                  </td>
                  <td>
                    <div>${escapeHtml(item.lokasi)}</div>
                    ${
                      item.posisi_diamankan
                        ? `<div style="font-size:0.77rem;color:#047857;">Pos: ${escapeHtml(item.posisi_diamankan)}</div>`
                        : ''
                    }
                  </td>
                  <td>
                    <div>${escapeHtml(item.pelapor_nama)}</div>
                    <a href="${formatWaLink(item.no_wa)}" target="_blank" rel="noopener noreferrer" class="btn-link">
                      ${escapeHtml(item.no_wa)}
                    </a>
                  </td>
                  <td>${statusBadge}</td>
                  <td>
                    <button type="button" class="btn btn-sm btn-primary" data-detail-id="${item.id}">
                      Detail
                    </button>
                  </td>
                </tr>
              `;
            })
            .join('')}
        </tbody>
      </table>
    </div>
  `;

  reportsContainer.querySelectorAll('[data-detail-id]').forEach((btn) => {
    btn.addEventListener('click', () => openDetailModal(Number(btn.dataset.detailId)));
  });
}

// ==================== CREATE / EDIT REPORT MODAL ====================
function updateReportFormFieldsByJenis(jenis) {
  const isFound = jenis === 'Ditemukan';
  groupPosisiDiamankan.classList.toggle('hidden', !isFound);
  formPosisiDiamankan.required = isFound;

  labelFormLokasi.innerHTML = isFound
    ? 'Lokasi Temuan <span class="req">*</span>'
    : 'Perkiraan Lokasi Hilang <span class="req">*</span>';

  formLokasi.placeholder = isFound
    ? 'Contoh: Ruang Kelas IF-204'
    : 'Contoh: Sekitar Kantin Pusat / Perpustakaan';

  labelFormDeskripsi.innerHTML = isFound
    ? 'Deskripsi &amp; Ciri-ciri Barang'
    : 'Deskripsi Ciri-ciri Barang <span class="req">*</span>';

  formDeskripsi.required = !isFound;
}

function openCreateReportModal(defaultJenis = 'Ditemukan') {
  if (!state.user) {
    showToast('Silakan masuk terlebih dahulu untuk membuat laporan.', 'info');
    openAuthModal('login');
    return;
  }

  state.editingReport = null;
  state.removeExistingPhoto = false;
  document.getElementById('reportFormTitle').textContent = 'Buat Laporan Baru';
  document.getElementById('btnSubmitReport').textContent = 'Kirim Laporan';
  reportForm.reset();
  formReportId.value = '';
  formNoWa.value = state.user.no_wa || '';

  const radio = reportForm.querySelector(`input[name="jenis"][value="${defaultJenis}"]`);
  if (radio) radio.checked = true;
  updateReportFormFieldsByJenis(defaultJenis);

  photoPreviewWrap.classList.add('hidden');
  photoPreviewImg.src = '';
  openModal(reportFormModal);
}

function openEditReportModal(item) {
  state.editingReport = item;
  state.removeExistingPhoto = false;
  document.getElementById('reportFormTitle').textContent = `Edit Laporan #${item.id}`;
  document.getElementById('btnSubmitReport').textContent = 'Simpan Perubahan';

  formReportId.value = item.id;
  const radio = reportForm.querySelector(`input[name="jenis"][value="${item.jenis}"]`);
  if (radio) radio.checked = true;
  updateReportFormFieldsByJenis(item.jenis);

  formNamaBarang.value = item.nama_barang;
  formKategori.value = item.kategori;
  formLokasi.value = item.lokasi;
  formNoWa.value = item.no_wa;
  formPosisiDiamankan.value = item.posisi_diamankan || '';
  formDeskripsi.value = item.deskripsi || '';
  formFoto.value = '';

  if (item.foto_url) {
    photoPreviewImg.src = item.foto_url;
    photoPreviewWrap.classList.remove('hidden');
  } else {
    photoPreviewWrap.classList.add('hidden');
    photoPreviewImg.src = '';
  }

  closeModal(detailModal);
  openModal(reportFormModal);
}

// ==================== DETAIL, CLAIM & LOCK MODAL ====================
async function openDetailModal(id) {
  const res = await apiFetch(`/laporan/${id}`);
  if (!res.ok) {
    showToast(res.message || 'Gagal memuat detail laporan.', 'error');
    return;
  }

  const item = res.data;
  const isLocked = item.status === 'Diklaim';
  const editable = canManageReport(item);

  const jenisBadge =
    item.jenis === 'Ditemukan'
      ? '<span class="badge badge-ditemukan">Barang Ditemukan</span>'
      : '<span class="badge badge-hilang">Barang Hilang</span>';
  const statusBadge = isLocked
    ? '<span class="badge badge-diklaim">🔒 Diklaim (Terkunci)</span>'
    : '<span class="badge badge-aktif">Status: Aktif</span>';

  document.getElementById('detailBadges').innerHTML = `
    ${jenisBadge}
    <span class="badge badge-kategori">${escapeHtml(item.kategori)}</span>
    ${statusBadge}
  `;

  const photoHtml = item.foto_url
    ? `<div class="detail-photo"><img src="${escapeHtml(item.foto_url)}" alt="${escapeHtml(item.nama_barang)}" /></div>`
    : '';

  const posisiBox =
    item.jenis === 'Ditemukan'
      ? `<div class="info-item">
           <span>Posisi Barang Diamankan</span>
           <strong>${escapeHtml(item.posisi_diamankan || '-')}</strong>
         </div>`
      : '';

  let workflowSection = '';
  if (isLocked) {
    const isThl = state.user && state.user.role === 'thl';
    const claimerWa = item.no_wa_pengambil;
    const thlSafetyNetHtml = isThl
      ? `
        <div class="safety-net-box">
          <div class="safety-net-header">
            <div>
              <div class="safety-net-title">🛡️ Safety Net THL — Kontak Mahasiswa Pengambil</div>
              <div style="font-size:0.86rem;font-weight:700;color:#0f172a;margin-top:2px;">
                No. WA Pengambil: ${escapeHtml(claimerWa || 'Belum tercatat')}
              </div>
            </div>
            ${
              claimerWa
                ? `<a
                     href="${formatWaLink(claimerWa)}"
                     target="_blank"
                     rel="noopener noreferrer"
                     class="btn btn-sm btn-wa"
                   >
                     Hubungi WA Pengambil
                   </a>`
                : ''
            }
          </div>
          <div class="safety-net-note">
            Khusus login THL/Admin: nomor ini disimpan sebagai jaring pengaman untuk memastikan barang benar-benar kembali ke pemilik asli atau meminta pertanggungjawaban bila terjadi salah klaim.
          </div>
        </div>
      `
      : '';

    workflowSection = `
      <div class="locked-panel">
        <h3>🔒 Riwayat Serah Terima Terkunci</h3>
        <p>
          <strong>Nama &amp; NRP Pengambil:</strong> ${escapeHtml(item.nama_pengambil || '-')}<br />
          <strong>Waktu Diklaim:</strong> ${escapeHtml(formatDate(item.claimed_at))}
        </p>
        ${thlSafetyNetHtml}
        <div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
          <span style="font-size:0.78rem;color:#475569;">
            Sesuai aturan bisnis, laporan Diklaim tidak dapat diubah (PUT) atau dihapus (DELETE).
          </span>
          ${
            state.user
              ? `<button type="button" class="btn btn-sm btn-outline" id="btnTestLockRule">
                   Uji Proteksi Lock (400 Bad Request)
                 </button>`
              : ''
          }
        </div>
      </div>
    `;
  } else if (editable) {
    const claimHeading =
      item.jenis === 'Ditemukan'
        ? 'Verifikasi &amp; Serah Terima (Klaim Barang)'
        : 'Penyelesaian Laporan Kehilangan';
    const claimHint =
      item.jenis === 'Ditemukan'
        ? 'Setelah ciri-ciri barang cocok, masukkan Nama, NRP, dan Nomor WA Pengambil (sebagai safety net THL) untuk mengunci riwayat.'
        : 'Jika barang sudah ditemukan dan kembali ke pemilik, cantumkan Nama, NRP, serta Nomor WA Pengambil untuk menyelesaikan laporan.';
    const defaultWaPengambil =
      item.jenis === 'Hilang' && state.user && state.user.role === 'mahasiswa'
        ? state.user.no_wa || ''
        : '';

    workflowSection = `
      <div class="claim-panel">
        <h3>${claimHeading}</h3>
        <p>${claimHint}</p>
        <div class="form-row-2" style="margin-bottom:10px;">
          <div class="form-group">
            <label for="inputNamaPengambil">Nama &amp; NRP Pengambil <span class="req">*</span></label>
            <input
              type="text"
              id="inputNamaPengambil"
              placeholder="Contoh: Raka Aditya - 5025211023"
            />
          </div>
          <div class="form-group">
            <label for="inputNoWaPengambil">Nomor WA Pengambil <span class="req">*</span></label>
            <input
              type="text"
              id="inputNoWaPengambil"
              value="${escapeHtml(defaultWaPengambil)}"
              placeholder="Contoh: 081345678901"
            />
          </div>
        </div>
        <button type="button" class="btn btn-success btn-block" id="btnConfirmClaim">
          Konfirmasi Diklaim
        </button>
      </div>
    `;
  } else if (!state.user) {
    workflowSection = `
      <div class="locked-panel">
        <h3>Ingin Mengklaim atau Mengelola Laporan Ini?</h3>
        <p>Silakan masuk sebagai Petugas THL/Admin atau pembuat laporan untuk verifikasi klaim, edit, atau hapus laporan.</p>
      </div>
    `;
  }

  const actionButtons =
    !isLocked && editable
      ? `
        <button type="button" class="btn btn-sm btn-outline" id="btnEditItem">Edit Detail</button>
        <button type="button" class="btn btn-sm btn-danger-outline" id="btnDeleteItem">Hapus Laporan</button>
      `
      : '';

  document.getElementById('detailBody').innerHTML = `
    <div class="detail-layout ${item.foto_url ? 'has-photo' : ''}">
      ${photoHtml}
      <div>
        <h3 class="detail-title" id="detailTitle">${escapeHtml(item.nama_barang)}</h3>
        <p class="detail-desc">${escapeHtml(item.deskripsi || 'Tidak ada deskripsi tambahan.')}</p>

        <div class="detail-info-grid">
          <div class="info-item">
            <span>${item.jenis === 'Ditemukan' ? 'Lokasi Temuan' : 'Perkiraan Lokasi Hilang'}</span>
            <strong>${escapeHtml(item.lokasi)}</strong>
          </div>
          ${posisiBox}
          <div class="info-item">
            <span>Pelapor</span>
            <strong>${escapeHtml(item.pelapor_nama)} (${escapeHtml(item.pelapor_identitas)})</strong>
          </div>
          <div class="info-item">
            <span>Nomor WhatsApp</span>
            <strong>${escapeHtml(item.no_wa)}</strong>
          </div>
          <div class="info-item">
            <span>Waktu Lapor</span>
            <strong>${escapeHtml(formatDate(item.created_at))}</strong>
          </div>
        </div>
      </div>
    </div>

    ${workflowSection}

    <div class="detail-actions">
      <div class="detail-actions-left">
        <a
          href="${formatWaLink(item.no_wa)}"
          target="_blank"
          rel="noopener noreferrer"
          class="btn btn-sm btn-wa"
        >
          Hubungi WhatsApp (${escapeHtml(item.no_wa)})
        </a>
      </div>
      <div class="detail-actions-right">
        ${actionButtons}
        <button type="button" class="btn btn-sm btn-outline" id="btnCloseDetail">Tutup</button>
      </div>
    </div>
  `;

  document.getElementById('btnCloseDetail').addEventListener('click', () => closeModal(detailModal));

  const btnEdit = document.getElementById('btnEditItem');
  if (btnEdit) {
    btnEdit.addEventListener('click', () => openEditReportModal(item));
  }

  const btnDelete = document.getElementById('btnDeleteItem');
  if (btnDelete) {
    btnDelete.addEventListener('click', () => handleDeleteReport(item.id));
  }

  const btnConfirmClaim = document.getElementById('btnConfirmClaim');
  if (btnConfirmClaim) {
    btnConfirmClaim.addEventListener('click', () => handleClaimReport(item.id));
  }

  const btnTestLockRule = document.getElementById('btnTestLockRule');
  if (btnTestLockRule) {
    btnTestLockRule.addEventListener('click', () => testLockedRule(item.id));
  }

  openModal(detailModal);
}

async function handleClaimReport(id) {
  const namaPengambil = document.getElementById('inputNamaPengambil').value;
  const noWaPengambil = document.getElementById('inputNoWaPengambil').value;
  // Sengaja langsung kirim ke backend agar aturan "Wajib Identitas & WA Pengambil (400)" juga teruji di server
  const res = await apiFetch(`/laporan/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      status: 'Diklaim',
      nama_pengambil: namaPengambil,
      no_wa_pengambil: noWaPengambil,
    }),
  });

  if (!res.ok) {
    showToast(`HTTP ${res.status}: ${res.message}`, 'error');
    return;
  }

  showToast(res.message || 'Status berubah menjadi Diklaim.', 'success');
  await fetchReports();
  await openDetailModal(id);
}

async function handleDeleteReport(id) {
  const confirmed = window.confirm('Yakin ingin menghapus laporan aktif ini? Tindakan tidak dapat dibatalkan.');
  if (!confirmed) return;

  const res = await apiFetch(`/laporan/${id}`, { method: 'DELETE' });
  if (!res.ok) {
    showToast(`HTTP ${res.status}: ${res.message}`, 'error');
    return;
  }

  closeModal(detailModal);
  showToast('Laporan berhasil dihapus.', 'success');
  await fetchReports();
}

async function testLockedRule(id) {
  const res = await apiFetch(`/laporan/${id}`, { method: 'DELETE' });
  showToast(`Hasil Uji Backend → HTTP ${res.status}: ${res.message}`, res.status === 400 ? 'error' : 'info');
}

// ==================== EVENT LISTENERS ====================
function bindEvents() {
  // Brand reset
  document.getElementById('brandHome').addEventListener('click', resetAllFilters);

  // Close modals via [data-close-modal], backdrop click, or Escape key
  document.addEventListener('click', (e) => {
    const closeBtn = e.target.closest('[data-close-modal]');
    if (closeBtn) {
      const targetModal = document.getElementById(closeBtn.dataset.closeModal);
      if (targetModal) closeModal(targetModal);
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      document.querySelectorAll('.modal-backdrop:not(.hidden)').forEach((m) => closeModal(m));
    }
  });

  document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) closeModal(backdrop);
    });
  });

  // Auth tabs & demo quick login
  document.querySelectorAll('[data-auth-tab]').forEach((btn) => {
    btn.addEventListener('click', () => switchAuthTab(btn.dataset.authTab));
  });

  document.getElementById('btnDemoTHL').addEventListener('click', () => {
    handleLogin('thl1', 'thl123');
  });

  document.getElementById('btnDemoMhs').addEventListener('click', () => {
    handleLogin('5025211001', 'mhs123');
  });

  loginForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const u = document.getElementById('loginUsername').value.trim();
    const p = document.getElementById('loginPassword').value;
    handleLogin(u, p);
  });

  registerForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = {
      role: document.getElementById('regRole').value,
      nama: document.getElementById('regNama').value.trim(),
      identitas: document.getElementById('regIdentitas').value.trim(),
      username: document.getElementById('regUsername').value.trim(),
      no_wa: document.getElementById('regWa').value.trim(),
      password: document.getElementById('regPassword').value,
    };

    const res = await apiFetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      showToast(res.message || 'Registrasi gagal.', 'error');
      return;
    }

    state.user = res.user;
    renderAuthArea();
    closeModal(authModal);
    registerForm.reset();
    showToast(`Akun ${res.user.nama} berhasil dibuat!`, 'success');
    await fetchReports();
  });

  // Create report triggers
  document.getElementById('btnNewReportTop').addEventListener('click', () => openCreateReportModal('Ditemukan'));
  document.getElementById('btnNewReportMobile').addEventListener('click', () => openCreateReportModal('Ditemukan'));

  // Mobile account bottom nav button
  document.getElementById('btnAccountMobile').addEventListener('click', () => {
    if (!state.user) {
      openAuthModal('login');
    } else if (window.confirm(`Masuk sebagai ${state.user.nama}. Ingin keluar dari akun?`)) {
      handleLogout();
    }
  });

  // Report jenis toggle inside form
  reportForm.querySelectorAll('input[name="jenis"]').forEach((radio) => {
    radio.addEventListener('change', (e) => updateReportFormFieldsByJenis(e.target.value));
  });

  // Photo upload preview
  formFoto.addEventListener('change', () => {
    const file = formFoto.files[0];
    if (!file) return;
    state.removeExistingPhoto = false;
    const reader = new FileReader();
    reader.onload = (ev) => {
      photoPreviewImg.src = ev.target.result;
      photoPreviewWrap.classList.remove('hidden');
    };
    reader.readAsDataURL(file);
  });

  document.getElementById('btnRemovePhoto').addEventListener('click', () => {
    formFoto.value = '';
    photoPreviewImg.src = '';
    photoPreviewWrap.classList.add('hidden');
    state.removeExistingPhoto = true;
  });

  // Submit Create / Edit report
  reportForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = formReportId.value;
    const jenis = reportForm.querySelector('input[name="jenis"]:checked').value;

    const formData = new FormData();
    formData.append('jenis', jenis);
    formData.append('nama_barang', formNamaBarang.value.trim());
    formData.append('kategori', formKategori.value);
    formData.append('lokasi', formLokasi.value.trim());
    formData.append('no_wa', formNoWa.value.trim());
    formData.append('posisi_diamankan', jenis === 'Ditemukan' ? formPosisiDiamankan.value.trim() : '');
    formData.append('deskripsi', formDeskripsi.value.trim());
    if (formFoto.files[0]) {
      formData.append('foto', formFoto.files[0]);
    } else if (id && state.removeExistingPhoto) {
      formData.append('hapus_foto', 'true');
    }

    const url = id ? `/laporan/${id}` : '/laporan';
    const method = id ? 'PUT' : 'POST';

    const res = await apiFetch(url, { method, body: formData });
    if (!res.ok) {
      showToast(`HTTP ${res.status}: ${res.message}`, 'error');
      return;
    }

    closeModal(reportFormModal);
    showToast(res.message || 'Laporan tersimpan.', 'success');
    await fetchReports();
  });

  // Desktop filters
  document.querySelectorAll('#desktopJenisFilter .seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.filters.jenis = btn.dataset.jenis;
      fetchReports();
    });
  });

  document.querySelectorAll('#desktopStatusFilter .seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.filters.status = btn.dataset.status;
      fetchReports();
    });
  });

  desktopKategoriSelect.addEventListener('change', (e) => {
    state.filters.kategori = e.target.value;
    fetchReports();
  });

  document.getElementById('btnResetFiltersDesktop').addEventListener('click', resetAllFilters);

  // Search debounce
  let searchTimer = null;
  function handleSearchInput(val) {
    state.filters.search = val;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(fetchReports, 220);
  }
  desktopSearchInput.addEventListener('input', (e) => handleSearchInput(e.target.value));
  mobileSearchInput.addEventListener('input', (e) => handleSearchInput(e.target.value));

  // Mobile quick chips
  document.querySelectorAll('#mobileQuickChips .chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      const type = chip.dataset.filterType;
      const val = chip.dataset.value || '';
      if (type === 'all') {
        state.filters.jenis = '';
        state.filters.status = '';
      } else if (type === 'jenis') {
        state.filters.jenis = val;
        state.filters.status = '';
      } else if (type === 'status') {
        state.filters.status = val;
        state.filters.jenis = '';
      }
      fetchReports();
    });
  });

  // Mobile bottom nav filters
  document.querySelectorAll('.mobile-bottom-nav .nav-item[data-nav]').forEach((item) => {
    item.addEventListener('click', () => {
      const nav = item.dataset.nav;
      state.filters.jenis = nav === 'all' ? '' : nav;
      fetchReports();
    });
  });

  // Mobile filter modal
  document.getElementById('btnOpenMobileFilter').addEventListener('click', () => {
    document.getElementById('mobileJenisSelect').value = state.filters.jenis;
    document.getElementById('mobileStatusSelect').value = state.filters.status;
    document.getElementById('mobileKategoriSelect').value = state.filters.kategori;
    openModal(mobileFilterModal);
  });

  document.getElementById('btnApplyMobileFilter').addEventListener('click', () => {
    state.filters.jenis = document.getElementById('mobileJenisSelect').value;
    state.filters.status = document.getElementById('mobileStatusSelect').value;
    state.filters.kategori = document.getElementById('mobileKategoriSelect').value;
    closeModal(mobileFilterModal);
    fetchReports();
  });

  document.getElementById('btnResetMobileFilter').addEventListener('click', () => {
    closeModal(mobileFilterModal);
    resetAllFilters();
  });

  // Desktop Grid/Table view switcher
  document.getElementById('btnViewGrid').addEventListener('click', () => {
    state.viewMode = 'grid';
    document.getElementById('btnViewGrid').classList.add('active');
    document.getElementById('btnViewTable').classList.remove('active');
    renderReports();
  });

  document.getElementById('btnViewTable').addEventListener('click', () => {
    state.viewMode = 'table';
    document.getElementById('btnViewTable').classList.add('active');
    document.getElementById('btnViewGrid').classList.remove('active');
    renderReports();
  });

  // Re-render layout automatically when resizing between desktop and mobile
  window.addEventListener('resize', () => {
    renderReports();
  });
}

// ==================== INIT ====================
(async function init() {
  bindEvents();
  await checkAuth();
  await fetchReports();
})();
