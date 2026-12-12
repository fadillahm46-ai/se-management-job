// ========================================================================
// MONITORING CLEAN AIR CLEANER CONTROLLER & LOGIKA OTOMATIS
// KHUSUS: Hanya menampilkan unit PC/Excavator PPA & Dozer PPA (sesuai foto 3 & 4):
// 1. Dozer PPA (Foto 3): PPA_D85ESS-2, PPA_D155A-6
// 2. PC/Excavator PPA (Foto 4): PPA_PC 1250-8R, PPA_PC 1250SP-11R, PPA_PC 2000-8,
//    PPA_PC200-8M0, PPA_PC210-10M0, PPA_PC300SE-8M0, PPA_PC500LC-10R,
//    PPA_PC850-8R1, PPA_PC3400-11M0
// Unit Drilling (D245S/D245X), Grader (GD), SRT, RMC/FMC/ROM TIDAK masuk monitoring.
// ========================================================================
const ALLOWED_AC_TYPE_KEYS = new Set([
  'D85ESS-2',
  'D155A-6',
  'PC1250-8R',
  'PC1250SP-11R',
  'PC2000-8',
  'PC200-8M0',
  'PC210-10M0',
  'PC300SE-8M0',
  'PC500LC-10R',
  'PC850-8R1',
  'PC3400-11M0'
]);

function normalizeAirCleanerTypeKey(typeStr) {
  return String(typeStr || '')
    .toUpperCase()
    .replace(/^(PPA_|RMC_)/i, '')
    .replace(/[^A-Z0-9-]/g, '');
}

// Tipe unit berkode RMC / FMC / ROM, Drilling (D245), Grader (GD), dan SRT TIDAK masuk Monitoring Air Cleaner
function isExcludedAirCleanerType(typeStr) {
  const t = String(typeStr || '').toUpperCase().trim();
  if (!t) return false;
  if (/(^|[^A-Z0-9])(RMC|FMC|ROM|SRT|GD)([^A-Z0-9]|$)/.test(t)) return true;
  if (/^(RMC|FMC|ROM|SRT|GD|D245)/.test(t.replace(/^(PPA_)/i, ''))) return true;
  return /^(RMC|FMC|ROM)/.test(t);
}
window.isExcludedAirCleanerType = isExcludedAirCleanerType;

function isAllowedAirCleanerType(typeStr) {
  if (!typeStr) return false;
  if (isExcludedAirCleanerType(typeStr)) return false;
  const cleanKey = normalizeAirCleanerTypeKey(typeStr);
  return ALLOWED_AC_TYPE_KEYS.has(cleanKey);
}

function resolveAirCleanerUnitType(noLambung, unitOrType) {
  const nl = String(noLambung || '').toUpperCase().trim();
  let rawType = '';
  if (typeof unitOrType === 'string') {
    rawType = unitOrType.trim();
  } else if (unitOrType && typeof unitOrType === 'object') {
    rawType = String(unitOrType.type || unitOrType.typeUnit || unitOrType.type_unit || unitOrType.tipe || unitOrType.type_model || '').trim();
  }
  const genericSet = new Set(['', 'UNIT', 'EXCAVATOR', 'BULLDOZER', 'HAUL TRUCK', 'HEAVY EQUIPMENT', '-', 'UNDEFINED', 'NULL']);
  // Prioritaskan tipe unit aktual dari Master Units agar data DB/cache yang generic/usang tidak lolos filter
  if (nl && Array.isArray(state.masterUnits) && state.masterUnits.length > 0) {
    const mu = state.masterUnits.find(u => u && String(u.noLambung || u.lambung || u.no_lambung || '').trim().toUpperCase() === nl);
    if (mu) {
      const mType = String(mu.typeUnit || mu.tipe || mu.type || mu.type_model || '').trim();
      if (mType && !genericSet.has(mType.toUpperCase())) {
        return mType;
      }
    }
  }
  if (!genericSet.has(rawType.toUpperCase())) {
    return rawType;
  }
  if (nl && typeof getUnitTypeFromMaster === 'function') {
    const prefixResolved = getUnitTypeFromMaster(nl, '__UNKNOWN_AC_TYPE__');
    if (prefixResolved && prefixResolved !== '__UNKNOWN_AC_TYPE__') {
      return prefixResolved;
    }
  }
  return '';
}

function isEligibleAirCleanerUnit(noLambung, unitOrType) {
  const nl = String(noLambung || '').toUpperCase().trim();
  if (!nl) return false;
  const objCtx = (unitOrType && typeof unitOrType === 'object') ? unitOrType : undefined;
  if (typeof isUnitFromRomCluster === 'function' && isUnitFromRomCluster(nl, objCtx)) return false;
  const resolvedType = resolveAirCleanerUnitType(nl, unitOrType);
  return isAllowedAirCleanerType(resolvedType);
}
window.resolveAirCleanerUnitType = resolveAirCleanerUnitType;
window.isEligibleAirCleanerUnit = isEligibleAirCleanerUnit;
window.isAllowedAirCleanerType = isAllowedAirCleanerType;
window.normalizeAirCleanerTypeKey = normalizeAirCleanerTypeKey;

// Kategori tab aktif Monitoring Air Cleaner: 'non_coal' (6x), 'coal' (3x), atau 'replace'
state.airCleanerCategoryTab = state.airCleanerCategoryTab || 'non_coal';
state.airCleanerReplacements = state.airCleanerReplacements || [];
state.acReplacePage = state.acReplacePage || 1;
state.acReplacePageSize = state.acReplacePageSize || 100;

/**
 * Generator No ID Baku Replace Air Cleaner Sesuai Permintaan Pengguna:
 * Format: LT-CAC-{DDMMYYYY}-{SHIFT}-{NO_LAMBUNG}-{HHMM}
 * Contoh: LT-CAC-29102026-1-E2016-1115
 */
function generateReplaceAirCleanerNoId(noLambung, tanggal, jam, shift) {
  const cleanLambung = String(noLambung || 'UNIT').trim().toUpperCase();
  let ddmmyyyy = '';
  if (tanggal && tanggal.includes('-')) {
    const parts = tanggal.split('-');
    if (parts.length === 3) ddmmyyyy = `${parts[2]}${parts[1]}${parts[0]}`;
  }
  if (!ddmmyyyy) {
    const now = new Date();
    ddmmyyyy = `${String(now.getDate()).padStart(2, '0')}${String(now.getMonth() + 1).padStart(2, '0')}${now.getFullYear()}`;
  }

  let hhmm = '';
  if (jam && jam.includes(':')) {
    const jparts = jam.split(':');
    hhmm = `${String(jparts[0]).padStart(2, '0')}${String(jparts[1]).padStart(2, '0')}`;
  } else if (jam && /^\d{3,4}$/.test(jam)) {
    hhmm = String(jam).padStart(4, '0');
  } else {
    const now = new Date();
    hhmm = `${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}`;
  }

  let shiftVal = shift || state.currentShift || 1;
  if (!shift && hhmm) {
    const h = parseInt(hhmm.substring(0, 2), 10);
    shiftVal = (h >= 6 && h < 18) ? 1 : 2;
  }

  return `LT-CAC-${ddmmyyyy}-${shiftVal}-${cleanLambung}-${hhmm}`;
}
window.generateReplaceAirCleanerNoId = generateReplaceAirCleanerNoId;

function getReplaceRecordNoId(item) {
  if (!item) return '-';
  if (item.job_id) return item.job_id;
  if (item.no_id) return item.no_id;
  return generateReplaceAirCleanerNoId(item.no_lambung, item.tanggal, item.jam, item.shift);
}
window.getReplaceRecordNoId = getReplaceRecordNoId;

function updateAirCleanerTabButtons() {
  const currentTab = state.airCleanerCategoryTab || 'non_coal';
  const btnTabNonCoal = document.getElementById('btn-ac-sub-noncoal');
  const btnTabCoal = document.getElementById('btn-ac-sub-coal');
  const btnTabReplace = document.getElementById('btn-ac-sub-replace');
  const badgeNonCoal = document.getElementById('badge-ac-count-noncoal');
  const badgeCoal = document.getElementById('badge-ac-count-coal');
  const badgeReplace = document.getElementById('badge-ac-count-replace');

  const activeClass = 'px-3.5 py-1.5 rounded-xl text-xs font-bold transition bg-brand-200 text-brand-800 shadow-2xs cursor-pointer flex items-center gap-2 outline-none focus:outline-none';
  const inactiveClass = 'px-3.5 py-1.5 rounded-xl text-xs font-bold transition bg-slate-100 text-slate-600 hover:bg-slate-200 cursor-pointer flex items-center gap-2 outline-none focus:outline-none';

  const activeBadgeClass = 'px-2 py-0.5 rounded-full text-[10px] font-black bg-white/70 text-brand-900 font-mono';
  const inactiveBadgeClass = 'px-2 py-0.5 rounded-full text-[10px] font-black bg-slate-200 text-slate-700 font-mono';

  if (btnTabNonCoal) btnTabNonCoal.className = (currentTab === 'non_coal') ? activeClass : inactiveClass;
  if (btnTabCoal) btnTabCoal.className = (currentTab === 'coal') ? activeClass : inactiveClass;
  if (btnTabReplace) btnTabReplace.className = (currentTab === 'replace') ? activeClass : inactiveClass;

  if (badgeNonCoal) badgeNonCoal.className = (currentTab === 'non_coal') ? activeBadgeClass : inactiveBadgeClass;
  if (badgeCoal) badgeCoal.className = (currentTab === 'coal') ? activeBadgeClass : inactiveBadgeClass;
  if (badgeReplace) badgeReplace.className = (currentTab === 'replace') ? activeBadgeClass : inactiveBadgeClass;

  const totalReplace = Array.isArray(state.airCleanerReplacements) ? state.airCleanerReplacements.length : 0;
  if (badgeReplace) badgeReplace.textContent = `${totalReplace} Log`;
}
window.updateAirCleanerTabButtons = updateAirCleanerTabButtons;

function setAirCleanerCategoryTab(category) {
  if (category === 'replace') {
    state.airCleanerCategoryTab = 'replace';
  } else if (category === 'coal') {
    state.airCleanerCategoryTab = 'coal';
  } else {
    state.airCleanerCategoryTab = 'non_coal';
  }

  const cycleContainer = document.getElementById('ac-cycle-table-container');
  const replaceContainer = document.getElementById('ac-replace-table-container');
  const cycleLegend = document.getElementById('ac-cycle-legend');
  const btnResetAc = document.getElementById('btn-reset-aircleaner');

  const tabAcRoot = document.getElementById('tab-air-cleaner-monitor');
  if (state.airCleanerCategoryTab === 'replace') {
    const mainEl = document.querySelector('main');
    if (mainEl) mainEl.scrollTop = 0;
    if (tabAcRoot) tabAcRoot.classList.add('ac-replace-flush-mode');
    if (cycleContainer) cycleContainer.classList.add('hidden');
    if (replaceContainer) replaceContainer.classList.remove('hidden');
    if (cycleLegend) cycleLegend.classList.add('hidden');
    if (btnResetAc) btnResetAc.classList.add('hidden');
    renderAirCleanerReplacementsTable();
    if (typeof syncAcReplaceTableHeight === 'function') {
      requestAnimationFrame(syncAcReplaceTableHeight);
    }
  } else {
    if (tabAcRoot) tabAcRoot.classList.remove('ac-replace-flush-mode');
    if (cycleContainer) cycleContainer.classList.remove('hidden');
    if (replaceContainer) replaceContainer.classList.add('hidden');
    if (cycleLegend) cycleLegend.classList.remove('hidden');
    if (btnResetAc && state.currentUser?.role === 'admin') btnResetAc.classList.remove('hidden');
    renderAirCleanerMonitorTable();
  }
  updateAirCleanerTabButtons();
}
window.setAirCleanerCategoryTab = setAirCleanerCategoryTab;

/**
 * Render Tabel Riwayat Pergantian (Replace) Air Cleaner oleh Tim Track
 */
function renderAirCleanerReplacementsTable() {
  const tbody = document.getElementById('ac-replace-tbody');
  if (!tbody) return;

  // LAZY LOADING ON-DEMAND UNTUK RIWAYAT PENGGANTIAN AIR CLEANER
  if ((!Array.isArray(state.airCleanerReplacements) || state.airCleanerReplacements.length === 0) && state.supabaseClient && !window._hasLoadedAirCleanerReplacements) {
    showTableLazyLoading(tbody, 'Memuat riwayat penggantian filter...', 'teal', 8);
  }

  updateAirCleanerTabButtons();
  updateAirCleanerTypeOptions();

  const searchVal = (document.getElementById('search-aircleaner-input')?.value || '').toLowerCase().trim();
  const selectedType = (typeof getEffectiveFilterValue === 'function')
    ? getEffectiveFilterValue('aircleaner', 'filter-aircleaner-type', 'ALL')
    : (document.getElementById('filter-aircleaner-type')?.value || 'ALL');
  const selectedCluster = (typeof getEffectiveFilterValue === 'function')
    ? getEffectiveFilterValue('aircleaner', 'filter-aircleaner-cluster', 'ALL')
    : (document.getElementById('filter-aircleaner-cluster')?.value || 'ALL');
  const rawList = Array.isArray(state.airCleanerReplacements) ? state.airCleanerReplacements : [];

  // Kecualikan unit dari Kluster ROM Area secara mutlak
  let list = rawList.filter(m => !isUnitFromRomCluster(m.no_lambung || m.noLambung, m));

  // Filter berdasarkan kluster yang dipilih di dropdown (3 Kluster tanpa ROM Area)
  if (selectedCluster !== 'ALL') {
    list = list.filter(m => getAirCleanerUnitCluster(m.no_lambung || m.noLambung, m) === selectedCluster);
  }

  // Filter berdasarkan tipe unit yang dipilih di dropdown
  if (selectedType !== 'ALL') {
    const selKey = normalizeAirCleanerTypeKey(selectedType);
    list = list.filter(m => {
      const mType = (m.type_model || m.type || (typeof getUnitTypeFromMaster === 'function' ? getUnitTypeFromMaster(m.no_lambung, 'Unit') : '')).trim();
      return (mType === selectedType) || (normalizeAirCleanerTypeKey(mType) === selKey);
    });
  }

  // Filter berdasarkan teks pencarian
  if (searchVal) {
    list = list.filter(m => {
      const noId = getReplaceRecordNoId(m).toLowerCase();
      const nl = String(m.no_lambung || '').toLowerCase();
      const tm = String(m.type_model || '').toLowerCase();
      const pic = String(m.pic || '').toLowerCase();
      const nrp = String(m.pic_nrp || '').toLowerCase();
      const ket = String(m.keterangan || '').toLowerCase();
      return nl.includes(searchVal) || tm.includes(searchVal) || pic.includes(searchVal) || nrp.includes(searchVal) || ket.includes(searchVal) || noId.includes(searchVal);
    });
  }

  // Urutkan riwayat: Paling baru di paling atas
  list.sort((a, b) => {
    const dateA = String(a.tanggal || '') + ' ' + String(a.jam || '');
    const dateB = String(b.tanggal || '') + ' ' + String(b.jam || '');
    if (dateB !== dateA) return dateB.localeCompare(dateA);
    return String(b.created_at || '').localeCompare(String(a.created_at || ''));
  });

  tbody.innerHTML = '';
  const footerCountEl = document.getElementById('ac-replace-footer-count');
  const pageSizeSelectEl = document.getElementById('ac-replace-page-size');
  const rawPageSize = state.acReplacePageSize || 100;
  if (pageSizeSelectEl && String(pageSizeSelectEl.value) !== String(rawPageSize)) {
    pageSizeSelectEl.value = String(rawPageSize);
  }

  if (list.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="7" class="py-12 text-center text-slate-400 italic text-[11.5px] bg-slate-50/50">
          <div class="flex flex-col items-center justify-center gap-2">
            <div class="w-10 h-10 rounded-2xl bg-teal-50 text-teal-600 flex items-center justify-center border border-teal-100">
              <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"></path></svg>
            </div>
            <span class="font-bold text-slate-600">Belum ada riwayat pergantian Air Cleaner dari Tim Track.</span>
            <span class="text-[10px] text-slate-400 max-w-sm">Setiap pergantian filter yang diinput melalui tombol Replace akan otomatis tercatat di sini dan tersinkronkan ke Supabase, Google Drive, &amp; Spreadsheet.</span>
          </div>
        </td>
      </tr>
    `;
    if (footerCountEl) footerCountEl.textContent = 'Menampilkan 0 riwayat';
    renderAcReplacePagination(0, 1);
    if (typeof syncAcReplaceTableHeight === 'function') {
      requestAnimationFrame(syncAcReplaceTableHeight);
    }
    return;
  }

  // Pagination: Default 100 / halaman (Rekomendasi) agar ringan & tidak memuat semua foto sekaligus
  const isAll = String(rawPageSize).toUpperCase() === 'ALL';
  const pageSize = isAll ? list.length : (parseInt(rawPageSize, 10) || 100);
  const totalPages = Math.max(1, Math.ceil(list.length / pageSize));
  let currentPage = parseInt(state.acReplacePage, 10) || 1;
  if (currentPage > totalPages) currentPage = totalPages;
  if (currentPage < 1) currentPage = 1;
  state.acReplacePage = currentPage;

  const startIndex = (currentPage - 1) * pageSize;
  const endIndex = Math.min(startIndex + pageSize, list.length);
  const pagedList = isAll ? list : list.slice(startIndex, endIndex);

  const isAdmin = (state.currentUser?.role === 'admin');
  const frag = document.createDocumentFragment();

  pagedList.forEach((item, idx) => {
    const noId = getReplaceRecordNoId(item);
    const isCoal = isAirCleanerUnitCoal(item.no_lambung, item.type_model);

    // Format tanggal tampilan: DD/MM/YYYY
    let displayDate = item.tanggal || '-';
    if (displayDate.includes('-')) {
      const parts = displayDate.split('-');
      if (parts.length === 3) displayDate = `${parts[2]}/${parts[1]}/${parts[0]}`;
    }

    const jamVal = item.jam || '08:00';
    let hourPart = parseInt(jamVal.split(':')[0], 10);
    let shiftVal = item.shift || ((hourPart >= 6 && hourPart < 18) ? 1 : 2);

    const photoUrl = item.evidence_url || item.evidenceUrl || '';
    const hasPhoto = Boolean(photoUrl && photoUrl.trim() !== '');

    const tr = document.createElement('tr');
    tr.className = 'hover:bg-teal-50/30 transition align-middle font-medium text-xs border-b border-slate-100';

    tr.innerHTML = `
      <!-- KOLOM 0: NO ID (BAKU DENGAN SUFFIX HHMM) -->
      <td class="hidden md:table-cell py-2.5 px-3 text-left align-middle border-r border-slate-100 whitespace-nowrap">
        <span class="font-mono font-bold text-slate-800 text-[11px]">${noId}</span>
      </td>

      <!-- KOLOM 1: WAKTU PELAKSANAAN TRACK -->
      <td class="py-2.5 px-2 md:px-2.5 text-left align-middle text-slate-700 border-r border-slate-100 whitespace-nowrap">
        <div class="font-black text-slate-900 text-[10px] md:text-[10.5px] leading-tight">${displayDate}</div>
        <div class="text-slate-500 text-[9px] md:text-[10px] font-semibold mt-0.5 flex flex-wrap items-center gap-1 leading-tight">
          <span>${jamVal} WITA</span>
          <span class="px-1.5 py-0.2 rounded-md bg-slate-100 text-slate-700 font-bold text-[8.5px] md:text-[9px] border border-slate-200">Shift ${shiftVal}</span>
        </div>
      </td>

      <!-- KOLOM 2: NO & TYPE UNIT (KLIK NO LAMBUNG UNTUK DETAIL LENGKAP) -->
      <td class="py-2.5 px-2 md:px-3 text-left align-middle border-r border-slate-100">
        <button type="button" onclick="openReplaceRecordDetail('${item.id || noId}')" class="text-left group cursor-pointer focus:outline-none w-full" title="Klik untuk melihat detail lengkap unit & pergantian">
          <div class="flex items-baseline flex-wrap gap-x-1.5">
            <span class="text-xs md:text-sm font-black font-mono text-teal-800 underline decoration-dotted underline-offset-2 group-hover:text-teal-600 transition">${item.no_lambung}</span>
            <span class="text-[9px] md:text-[10px] text-slate-500 font-medium truncate max-w-[100px] md:max-w-[140px]">(${item.type_model || 'Unit'})</span>
          </div>
          <div class="mt-0.5 flex items-center gap-1 flex-wrap">
            <span class="inline-block px-1.5 py-0.2 rounded text-[8px] md:text-[8.5px] font-bold ${isCoal ? 'bg-amber-100 text-amber-800 border border-amber-200' : 'bg-teal-100 text-teal-800 border border-teal-200'}">
              ${isCoal ? 'COAL (3x)' : 'NON COAL (6x)'}
            </span>
            <span class="inline-block md:hidden text-[8px] font-bold text-teal-700 bg-teal-50 px-1 py-0.2 rounded border border-teal-200/80">
              Detail &rsaquo;
            </span>
          </div>
        </button>
      </td>

      <!-- KOLOM 3: TEKNISI / PIC (TIM TRACK) -->
      <td class="hidden md:table-cell py-2.5 px-3 text-left align-middle text-slate-700 border-r border-slate-100">
        <div class="font-bold text-slate-900 text-[11px] flex items-center gap-1.5 leading-tight">
          <span class="w-2 h-2 rounded-full bg-teal-500 inline-block shrink-0"></span>
          <span class="truncate max-w-[130px]">${item.pic || 'Tim Track'}</span>
        </div>
        <div class="text-slate-500 text-[10px] font-medium mt-0.5 leading-tight">NRP: ${item.pic_nrp || '-'}</div>
        <span class="inline-block mt-0.5 px-1.5 py-0.2 rounded bg-indigo-50 text-indigo-700 text-[9px] font-bold border border-indigo-200/60">TIM TRACK</span>
      </td>

      <!-- KOLOM 4: KETERANGAN -->
      <td class="py-2.5 px-2 md:px-3 text-left align-middle text-slate-700 md:border-r border-slate-100 break-words">
        <div class="text-[11px] leading-relaxed text-slate-800 font-normal">
          ${item.keterangan || '-'}
        </div>
      </td>

      <!-- KOLOM 5: EVIDEN FOTO -->
      <td class="hidden md:table-cell py-2.5 px-2 text-center align-middle border-r border-slate-100 whitespace-nowrap">
        ${hasPhoto ? `
          <div class="inline-flex flex-col items-center gap-1">
            <button type="button" onclick="openPhotoPreview('${photoUrl}', 'Evidence Replace ${item.no_lambung} (${noId})')"
              class="group relative w-11 h-11 rounded-xl overflow-hidden border border-teal-300 bg-slate-900 shadow-2xs hover:shadow-md transition cursor-pointer"
              title="Klik untuk melihat foto eviden resolusi penuh">
              <img src="${photoUrl}" alt="Eviden" class="w-full h-full object-cover group-hover:scale-110 transition duration-200"
                loading="lazy" onerror="this.onerror=null;this.parentElement.innerHTML='<span class=\\'text-[9px] text-white flex items-center justify-center h-full\\'>Foto</span>'">
              <div class="pointer-events-none select-none absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity duration-150">
                <svg class="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0zM10 7v3m0 0v3m0-3h3m-3 0H7"></path></svg>
              </div>
            </button>
            <a href="${photoUrl}" target="_blank" rel="noopener noreferrer" class="text-[9.5px] font-bold text-teal-700 hover:text-teal-900 flex items-center gap-0.5 justify-center" title="Buka berkas di Google Drive">
              <span>Drive</span>
              <svg class="w-2.5 h-2.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"></path></svg>
            </a>
          </div>
        ` : `
          <span class="text-slate-400 text-[10px] italic">Tidak ada foto</span>
        `}
      </td>

      <!-- KOLOM 6: STATUS & AKSI -->
      <td class="hidden md:table-cell py-2.5 px-2.5 text-center align-middle whitespace-nowrap">
        <div class="flex flex-col items-center gap-1.5">
          <span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-teal-100 text-teal-800 border border-teal-200 shadow-2xs">
            <svg class="w-3 h-3 text-teal-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M5 13l4 4L19 7"></path></svg>
            <span>Telah Diganti</span>
          </span>
          ${isAdmin ? `
            <button type="button" onclick="deleteAirCleanerReplacement('${item.id || ''}', '${item.no_lambung}', '${noId}')"
              class="text-[10px] text-rose-600 hover:text-rose-800 font-bold hover:underline transition cursor-pointer flex items-center gap-0.5"
              title="Hapus riwayat pergantian ini (Khusus Admin)">
              <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg>
              <span>Hapus</span>
            </button>
          ` : ''}
        </div>
      </td>
    `;

    frag.appendChild(tr);
  });
  tbody.appendChild(frag);

  if (footerCountEl) {
    footerCountEl.textContent = `Menampilkan ${(startIndex + 1).toLocaleString('id-ID')} - ${endIndex.toLocaleString('id-ID')} dari ${list.length.toLocaleString('id-ID')} riwayat`;
  }
  renderAcReplacePagination(totalPages, currentPage);
  if (typeof syncAcReplaceTableHeight === 'function') {
    requestAnimationFrame(syncAcReplaceTableHeight);
  }
}
window.renderAirCleanerReplacementsTable = renderAirCleanerReplacementsTable;

/**
 * Menyesuaikan tinggi kartu tabel Replace Air Cleaner agar footer pagination
 * menempel pas di garis bawah layar (desktop) / di atas mobile bottom nav (HP)
 * tanpa meninggalkan ruang kosong di bawah.
 */
function syncAcReplaceTableHeight() {
  const tabAcRoot = document.getElementById('tab-air-cleaner-monitor');
  const card = document.getElementById('ac-replace-table-container');
  const isReplaceActive = (state.activeTab === 'air-cleaner-monitor' && state.airCleanerCategoryTab === 'replace');
  if (tabAcRoot) {
    tabAcRoot.classList.toggle('ac-replace-flush-mode', isReplaceActive);
  }
  if (!card || !isReplaceActive || card.classList.contains('hidden')) return;

  const mainEl = document.querySelector('main');
  const mainScrollTop = mainEl ? mainEl.scrollTop : 0;
  const cardRect = card.getBoundingClientRect();
  if (cardRect.width === 0 && cardRect.height === 0) return;

  const naturalCardTop = cardRect.top + mainScrollTop;
  if (window.innerWidth >= 768) {
    const available = Math.floor(window.innerHeight - naturalCardTop);
    card.style.height = `${Math.max(300, available)}px`;
  } else {
    const nav = document.getElementById('mobile-bottom-nav');
    const navRect = nav ? nav.getBoundingClientRect() : null;
    const bottomLimit = (navRect && navRect.height > 0 && navRect.top > 120)
      ? navRect.top
      : (window.innerHeight - 76);
    const available = Math.floor(bottomLimit - naturalCardTop - 6);
    card.style.height = `${Math.max(290, available)}px`;
  }
}
window.syncAcReplaceTableHeight = syncAcReplaceTableHeight;

if (typeof window !== 'undefined' && !window._acReplaceResizeBound) {
  window._acReplaceResizeBound = true;
  window.addEventListener('resize', () => {
    if (state.activeTab === 'air-cleaner-monitor' && state.airCleanerCategoryTab === 'replace') {
      requestAnimationFrame(syncAcReplaceTableHeight);
    }
  });
}

function changeAcReplacePageSize(newSize) {
  state.acReplacePageSize = (String(newSize).toUpperCase() === 'ALL') ? 'ALL' : (parseInt(newSize, 10) || 100);
  state.acReplacePage = 1;
  renderAirCleanerReplacementsTable();
}
window.changeAcReplacePageSize = changeAcReplacePageSize;

function goToAcReplacePage(pageNum) {
  state.acReplacePage = parseInt(pageNum, 10) || 1;
  renderAirCleanerReplacementsTable();
  const scrollWrap = document.getElementById('ac-replace-scroll-wrap');
  if (scrollWrap) scrollWrap.scrollTop = 0;
}
window.goToAcReplacePage = goToAcReplacePage;

function renderAcReplacePagination(totalPages, currentPage) {
  const paginationContainer = document.getElementById('ac-replace-pagination-controls');
  if (!paginationContainer) return;

  if (totalPages <= 1) {
    paginationContainer.innerHTML = '';
    return;
  }

  let html = '';
  const prevDisabled = currentPage <= 1;
  html += `<button type="button" onclick="goToAcReplacePage(${currentPage - 1})" ${prevDisabled ? 'disabled' : ''} class="px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-semibold ${prevDisabled ? 'opacity-40 cursor-not-allowed bg-slate-50 text-slate-400' : 'bg-white text-slate-700 hover:bg-slate-100 cursor-pointer'}">Prev</button>`;

  let startP = Math.max(1, currentPage - 2);
  let endP = Math.min(totalPages, startP + 4);
  if (endP - startP < 4) {
    startP = Math.max(1, endP - 4);
  }

  if (startP > 1) {
    html += `<button type="button" onclick="goToAcReplacePage(1)" class="w-7 h-7 rounded-lg border border-slate-200 text-xs font-semibold bg-white text-slate-700 hover:bg-slate-100 cursor-pointer">1</button>`;
    if (startP > 2) html += `<span class="px-1 text-slate-400">...</span>`;
  }

  for (let p = startP; p <= endP; p++) {
    const isActive = p === currentPage;
    html += `<button type="button" onclick="goToAcReplacePage(${p})" class="w-7 h-7 rounded-lg text-xs font-bold ${isActive ? 'bg-brand-600 text-white shadow-2xs' : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 cursor-pointer'}">${p}</button>`;
  }

  if (endP < totalPages) {
    if (endP < totalPages - 1) html += `<span class="px-1 text-slate-400">...</span>`;
    html += `<button type="button" onclick="goToAcReplacePage(${totalPages})" class="w-7 h-7 rounded-lg border border-slate-200 text-xs font-semibold bg-white text-slate-700 hover:bg-slate-100 cursor-pointer">${totalPages}</button>`;
  }

  const nextDisabled = currentPage >= totalPages;
  html += `<button type="button" onclick="goToAcReplacePage(${currentPage + 1})" ${nextDisabled ? 'disabled' : ''} class="px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-semibold ${nextDisabled ? 'opacity-40 cursor-not-allowed bg-slate-50 text-slate-400' : 'bg-white text-slate-700 hover:bg-slate-100 cursor-pointer'}">Next</button>`;

  paginationContainer.innerHTML = html;
}
window.renderAcReplacePagination = renderAcReplacePagination;

/**
 * Buka Modal Detail Riwayat Replace Air Cleaner (Saat No Lambung Unit diklik)
 */
let currentReplaceRecordDetailItem = null;

function openReplaceRecordDetail(itemOrId) {
  let item = null;
  if (typeof itemOrId === 'object' && itemOrId !== null) {
    item = itemOrId;
  } else {
    const targetStr = String(itemOrId || '').trim();
    item = (state.airCleanerReplacements || []).find(r =>
      String(r.id || '') === targetStr ||
      getReplaceRecordNoId(r) === targetStr ||
      String(r.no_lambung || '').toUpperCase() === targetStr.toUpperCase()
    );
  }
  if (!item) {
    if (typeof showToast === 'function') showToast('Detail riwayat pergantian tidak ditemukan.', 'warning');
    return;
  }
  currentReplaceRecordDetailItem = item;

  const noId = getReplaceRecordNoId(item);
  const isCoal = isAirCleanerUnitCoal(item.no_lambung, item.type_model);

  let displayDate = item.tanggal || '-';
  if (displayDate.includes('-')) {
    const parts = displayDate.split('-');
    if (parts.length === 3) displayDate = `${parts[2]}/${parts[1]}/${parts[0]}`;
  }

  const jamVal = item.jam || '08:00';
  let hourPart = parseInt(jamVal.split(':')[0], 10);
  let shiftVal = item.shift || ((hourPart >= 6 && hourPart < 18) ? 1 : 2);
  const photoUrl = item.evidence_url || item.evidenceUrl || '';
  const hasPhoto = Boolean(photoUrl && photoUrl.trim() !== '');

  const noIdEl = document.getElementById('repdetail-no-id');
  if (noIdEl) noIdEl.textContent = '#' + noId;

  const subtitleEl = document.getElementById('repdetail-subtitle');
  if (subtitleEl) subtitleEl.textContent = `Replace Air Cleaner • Shift ${shiftVal}`;

  const unitEl = document.getElementById('repdetail-unit');
  if (unitEl) unitEl.textContent = item.no_lambung || 'UNIT';

  const typeEl = document.getElementById('repdetail-type');
  if (typeEl) typeEl.textContent = item.type_model || 'Unit';

  const tglWaktuEl = document.getElementById('repdetail-tanggal-waktu');
  if (tglWaktuEl) tglWaktuEl.textContent = `${displayDate} \u2022 ${jamVal} WITA`;

  const statusBadge = document.getElementById('repdetail-status-badge');
  if (statusBadge) {
    statusBadge.textContent = 'Telah Diganti';
    statusBadge.className = 'px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-600 text-white shadow-2xs whitespace-nowrap';
  }

  const picEl = document.getElementById('repdetail-pic');
  if (picEl) picEl.textContent = item.pic || 'Tim Track Lapangan';

  const nrpEl = document.getElementById('repdetail-nrp');
  if (nrpEl) nrpEl.textContent = item.pic_nrp || '-';

  const jamRealEl = document.getElementById('repdetail-jam-realisasi');
  if (jamRealEl) jamRealEl.textContent = `${jamVal} WITA`;

  const tglRealEl = document.getElementById('repdetail-tgl');
  if (tglRealEl) tglRealEl.textContent = displayDate || '-';

  const ketEl = document.getElementById('repdetail-keterangan');
  if (ketEl) ketEl.textContent = item.keterangan || 'Nihil / Tidak ada keterangan';

  const driveLink = document.getElementById('repdetail-drive-link');
  const photoWrapper = document.getElementById('repdetail-photo-wrapper');
  const photoImg = document.getElementById('repdetail-photo-img');
  const noPhotoMsg = document.getElementById('repdetail-no-photo-msg');

  if (hasPhoto) {
    if (driveLink) { driveLink.href = photoUrl; driveLink.classList.remove('hidden'); }
    if (photoWrapper) {
      photoWrapper.classList.remove('hidden');
      photoWrapper.onclick = () => openPhotoPreview(photoUrl, `Evidence Replace ${item.no_lambung} (${noId})`);
    }
    if (photoImg) photoImg.src = photoUrl;
    if (noPhotoMsg) noPhotoMsg.classList.add('hidden');
  } else {
    if (driveLink) driveLink.classList.add('hidden');
    if (photoWrapper) photoWrapper.classList.add('hidden');
    if (noPhotoMsg) noPhotoMsg.classList.remove('hidden');
  }

  const delBtn = document.getElementById('repdetail-delete-btn');
  const isAdmin = (state.currentUser?.role === 'admin');
  if (delBtn) {
    if (isAdmin) {
      delBtn.classList.remove('hidden');
      delBtn.onclick = () => {
        toggleModal('modal-replace-detail', false);
        deleteAirCleanerReplacement(item.id || '', item.no_lambung, noId);
      };
    } else {
      delBtn.classList.add('hidden');
    }
  }

  toggleModal('modal-replace-detail', true);
}
window.openReplaceRecordDetail = openReplaceRecordDetail;

function copyReplaceRecordReport() {
  const item = currentReplaceRecordDetailItem;
  if (!item) {
    if (typeof showToast === 'function') showToast('Tidak ada data yang dapat disalin.', 'warning');
    return;
  }
  const noId = getReplaceRecordNoId(item);
  let displayDate = item.tanggal || '-';
  if (displayDate.includes('-')) {
    const parts = displayDate.split('-');
    if (parts.length === 3) displayDate = `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  const jamVal = item.jam || '08:00';
  let hourPart = parseInt(jamVal.split(':')[0], 10);
  let shiftVal = item.shift || ((hourPart >= 6 && hourPart < 18) ? 1 : 2);
  const isCoal = isAirCleanerUnitCoal(item.no_lambung, item.type_model);
  const photoUrl = item.evidence_url || item.evidenceUrl || '';

  const text = [
    `*RIWAYAT REPLACE AIR CLEANER*`,
    `No ID: #${noId}`,
    `Unit: ${item.no_lambung || '-'} (${item.type_model || '-'})`,
    `Waktu: ${displayDate} • ${jamVal} WITA (Shift ${shiftVal})`,
    `Penugasan: TIM TRACK`,
    `Teknisi: ${item.pic || 'Tim Track Lapangan'} (NRP: ${item.pic_nrp || '-'})`,
    `Keterangan: ${item.keterangan || '-'}`,
    photoUrl ? `Link Eviden: ${photoUrl}` : ''
  ].filter(Boolean).join('\n');

  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(() => {
      if (typeof showToast === 'function') showToast('Detail riwayat replace berhasil disalin!', 'success');
    }).catch(() => {
      if (typeof fallbackCopyText === 'function') fallbackCopyText(text);
    });
  } else {
    if (typeof fallbackCopyText === 'function') fallbackCopyText(text);
  }
}
window.copyReplaceRecordReport = copyReplaceRecordReport;

/**
 * Hapus Riwayat Pergantian Air Cleaner (Khusus Administrator)
 */
async function deleteAirCleanerReplacement(id, noLambung, noId) {
  if (state.currentUser?.role !== 'admin') {
    if (typeof showToast === 'function') showToast('Fitur hapus riwayat hanya dapat diakses oleh Administrator.', 'warning');
    return;
  }

  if (!confirm(`Apakah Anda yakin ingin menghapus catatan pergantian Air Cleaner unit ${noLambung} (${noId})?`)) {
    return;
  }

  const cleanNoLambung = String(noLambung || '').trim().toUpperCase();

  // Hapus dari state lokal
  state.airCleanerReplacements = (state.airCleanerReplacements || []).filter(item => {
    if (id && item.id && item.id === id) return false;
    const curNoId = getReplaceRecordNoId(item);
    if (curNoId && curNoId === noId) return false;
    return true;
  });

  try {
    safeStorage.setItem('SE_AC_REPLACEMENTS', JSON.stringify(state.airCleanerReplacements));
  } catch (e) { }

  // Hapus dari Supabase jika online
  if (state.supabaseClient) {
    try {
      if (id) {
        await state.supabaseClient.from('air_cleaner_replacements').delete().eq('id', id);
      } else {
        await state.supabaseClient.from('air_cleaner_replacements').delete().eq('no_lambung', noLambung);
      }
    } catch (supaErr) {
      console.warn('[Supabase delete replacement error]', supaErr);
    }
  }

  // SINKRONISASI / ROLLBACK STATUS MONITORING AIR CLEANER:
  // Ambil riwayat ganti yang tersisa untuk unit ini
  const remainingForUnit = (state.airCleanerReplacements || []).filter(item => {
    const u = String(item.no_lambung || item.noLambung || '').trim().toUpperCase();
    return u === cleanNoLambung;
  });

  remainingForUnit.sort((a, b) => {
    const tsA = a.created_at ? new Date(a.created_at).getTime() : new Date((a.tanggal || '') + 'T' + (a.jam || '00:00') + ':00').getTime();
    const tsB = b.created_at ? new Date(b.created_at).getTime() : new Date((b.tanggal || '') + 'T' + (b.jam || '00:00') + ':00').getTime();
    return tsB - tsA;
  });

  const monItem = (state.airCleanerMonitor || []).find(m => String(m.noLambung || '').trim().toUpperCase() === cleanNoLambung);

  if (remainingForUnit.length > 0) {
    // Ada history sebelumnya: kembalikan ke history terakhir yang sah sebelumnya
    const prevRep = remainingForUnit[0];
    const prevDate = prevRep.tanggal || (prevRep.created_at ? prevRep.created_at.slice(0, 10) : '');
    const prevEvidence = prevRep.evidence_url || prevRep.evidenceUrl || '';
    const prevPic = prevRep.pic || '';
    const prevNotes = prevRep.keterangan || '';

    if (monItem) {
      monItem.lastReplacedAt = prevRep.created_at || (prevDate ? prevDate + 'T00:00:00.000Z' : null);
      monItem.lastEvidenceUrl = prevEvidence;
      monItem.evidence_url = prevEvidence;
      monItem.lastReplacedBy = prevPic;
      monItem.replaceNotes = prevNotes;
    }

    if (state.supabaseClient) {
      try {
        await state.supabaseClient.from('air_cleaner_monitoring').update({
          last_replaced_at: prevRep.created_at || (prevDate ? prevDate + 'T00:00:00.000Z' : null),
          evidence_url: prevEvidence || null,
          last_replaced_by: prevPic || null,
          replace_notes: prevNotes || null,
          updated_at: new Date().toISOString()
        }).eq('no_lambung', cleanNoLambung);
      } catch (supaUpErr) {
        console.warn('[Supabase rollback replace error]', supaUpErr);
      }
    }
  } else {
    // Tidak ada history ganti sebelumnya: HILANGKAN keterangan terakhir ganti dan foto eviden
    if (monItem) {
      monItem.lastReplacedAt = null;
      monItem.lastEvidenceUrl = null;
      monItem.evidence_url = null;
      monItem.lastReplacedBy = null;
      monItem.replaceNotes = null;
      monItem.lastReplaceNotes = null;
    }

    if (state.supabaseClient) {
      try {
        await state.supabaseClient.from('air_cleaner_monitoring').update({
          last_replaced_at: null,
          evidence_url: null,
          last_replaced_by: null,
          replace_notes: null,
          updated_at: new Date().toISOString()
        }).eq('no_lambung', cleanNoLambung);
      } catch (supaResetErr) {
        console.warn('[Supabase clean replace error]', supaResetErr);
      }
    }
  }

  try {
    safeStorage.setItem('SE_AIR_CLEANER', JSON.stringify(state.airCleanerMonitor));
  } catch (e) { }

  updateAirCleanerTabButtons();
  renderAirCleanerReplacementsTable();
  if (typeof renderAirCleanerMonitorTable === 'function') {
    renderAirCleanerMonitorTable();
  }
  if (typeof showToast === 'function') {
    showToast(`Catatan pergantian unit ${noLambung} berhasil dihapus & data monitoring telah disinkronkan.`, 'info');
  }
}
window.deleteAirCleanerReplacement = deleteAirCleanerReplacement;

/**
 * Memastikan apakah unit merupakan Excavator (Exca / PC) untuk aturan Air Cleaner COAL (3x).
 * ATURAN PENGGUNA:
 * - Rekap Air Cleaner COAL (3x) HANYA KHUSUS unit Excavator (Exca).
 * - Unit Dozer (D85 / D85ESS-2, D15 / D155 / D155A-6, DZ, Bulldozer) dan unit non-Exca lainnya
 *   DITOLAK masuk kategori COAL dan masuk ke rekapan NON COAL (6x).
 */
function isAirCleanerExcavatorUnit(noLambung, type) {
  const clean = String(noLambung || '').trim().toUpperCase();
  const compactNo = clean.replace(/[\s\-_]/g, '');
  const resolvedType = (typeof resolveAirCleanerUnitType === 'function')
    ? String(resolveAirCleanerUnitType(clean, type) || '').trim().toUpperCase()
    : '';
  const argType = (typeof type === 'string') ? type.trim().toUpperCase() : '';
  const combinedType = `${resolvedType} ${argType}`.trim();
  const cleanTypeKey = (typeof normalizeAirCleanerTypeKey === 'function')
    ? normalizeAirCleanerTypeKey(resolvedType || argType)
    : '';

  // 1. Tolak mutlak unit Dozer (D85, D15 / D155, DZ, Bulldozer, dll.) dari tipe maupun nomor lambung
  if (/(DOZER|BULLDOZER|\bD\s*85|\bD\s*155|\bD\s*15(?!\d)|\bD\s*375|\bD\s*475|\bDZ\d*)/i.test(combinedType)) {
    return false;
  }
  if (/^(D85|D155|D15|D375|D475|DZ)/i.test(cleanTypeKey)) {
    return false;
  }
  if (/^(D85|D15|DZ|D8\d|D1\d)/i.test(compactNo)) {
    return false;
  }

  // 2. Whitelist positif Excavator (PC / EX / Exca)
  if (/(PC\s*\d+|EX\s*\d+|EXCAVATOR|EXCA|\bCAT\s*3\d{2}\b|\bSY\s*\d+\b|\bZX\s*\d+\b|\bEC\s*\d+\b|\bSH\s*\d+\b|\bSK\s*\d+\b)/i.test(combinedType)) {
    return true;
  }
  if (/^(PC\d|EX\d)/i.test(cleanTypeKey)) {
    return true;
  }

  // 3. Fallback dari prefix nomor lambung HANYA jika tipe unit spesifik belum tersedia
  if (!combinedType || ['UNIT', '-', 'UNDEFINED', 'NULL'].includes(combinedType)) {
    if (/^(E\d|EX\d|PC\d)/i.test(compactNo)) {
      return true;
    }
  }

  return false;
}
window.isAirCleanerExcavatorUnit = isAirCleanerExcavatorUnit;

function isAirCleanerUnitCoal(noLambung, type) {
  if (!noLambung) return false;
  const clean = String(noLambung).trim().toUpperCase();

  // 0. Unit dari Kluster ROM Area TIDAK BOLEH masuk sebagai unit Coal Air Cleaner
  if (typeof isUnitFromRomCluster === 'function' && isUnitFromRomCluster(clean)) {
    return false;
  }

  // 0b. Rekap Air Cleaner COAL (3x) HANYA KHUSUS unit Excavator (Exca).
  // Unit Dozer D85 / D15 (D155) dan non-Exca lainnya ditolak dari COAL -> masuk NON COAL (6x).
  if (!isAirCleanerExcavatorUnit(clean, type)) {
    return false;
  }

  // 1. Cek dari masterUnits
  const u = (state.masterUnits || []).find(m => (m.lambung || m.no_lambung || m.noLambung || '').trim().toUpperCase() === clean);
  if (u) {
    const k = String(u.kategori || '').toLowerCase().trim();
    if (k === 'coal') return true;
    if (k === 'rom' || k === 'non_coal' || k === 'non-coal' || k === 'ob') return false;
  }

  // 2. Cek dari airCleanerMonitor item
  const acItem = (state.airCleanerMonitor || []).find(m => String(m.noLambung || '').trim().toUpperCase() === clean);
  if (acItem) {
    if (acItem.kategori === 'coal' || acItem.isCoal === true) return true;
    if (acItem.kategori === 'rom' || acItem.kategori === 'non_coal' || acItem.kategori === 'non-coal' || acItem.isCoal === false) return false;
  }

  // 3. Fallback ke isUnitCoal umum jika tersedia
  if (typeof isUnitCoal === 'function') {
    return isUnitCoal(clean);
  }
  return false;
}
window.isAirCleanerUnitCoal = isAirCleanerUnitCoal;

/**
 * Menghitung skor urgensi pergantian air cleaner.
 * Aturan Baru Pengguna:
 * - NON COAL: Siklus maksimal 6x semprot, semprot ke-6 langsung replace (semua unit termasuk D85/D15 & Exca Non-Coal).
 * - COAL: Siklus maksimal 3x semprot, semprot ke-3 langsung replace (KHUSUS unit Excavator/Exca).
 */
function getAirCleanerUrgencyScore(item) {
  if (!item) return 0;
  const count = Array.isArray(item.cleans) ? item.cleans.length : 0;
  const isCoal = isAirCleanerUnitCoal(item.noLambung, item.type);
  const maxCleans = isCoal ? 3 : 6;

  if (count >= maxCleans) {
    return 600 + count;
  }
  if (isCoal) {
    if (count === 2) return 500;
    if (count === 1) return 100;
  } else {
    if (count === 5) return 500;
    if (count === 4) return 400;
    if (count === 3) return 300;
    if (count === 2) return 200;
    if (count === 1) return 100;
  }
  return 0;
}
window.getAirCleanerUrgencyScore = getAirCleanerUrgencyScore;

/**
 * Mengambil informasi status Air Cleaner unit secara lengkap dan akurat:
 * - Terakhir kali diganti (replace)
 * - Frekuensi cleaning berjalan (berapa kali cleaning sejak ganti terakhir)
 * - Sisa kuota cleaning (COAL: 3x, NON COAL: 6x)
 */
function getAirCleanerUnitStatusInfo(noLambung) {
  if (!noLambung) return null;
  const clean = String(noLambung).trim().toUpperCase();
  if (!clean) return null;

  // 1. Tipe Unit & Kategori Coal / Non-Coal
  const unitType = (typeof getUnitTypeFromMaster === 'function')
    ? getUnitTypeFromMaster(clean, '')
    : '';
  const isCoal = (typeof isAirCleanerUnitCoal === 'function')
    ? isAirCleanerUnitCoal(clean, unitType)
    : false;
  const maxCleans = isCoal ? 3 : 6;
  const categoryLabel = isCoal ? 'COAL (Maks. 3x Cleaning)' : 'NON-COAL (Maks. 6x Cleaning)';

  // 2. Cari pergantian (replace) terakhir di state.airCleanerReplacements
  const rawReps = Array.isArray(state.airCleanerReplacements) ? state.airCleanerReplacements : [];
  const reps = rawReps.filter(r => {
    const rLambung = String(r.no_lambung || r.noLambung || '').trim().toUpperCase();
    return rLambung === clean;
  });

  reps.sort((a, b) => {
    const dateA = String(a.tanggal || (a.created_at ? a.created_at.slice(0, 10) : '')) + ' ' + String(a.jam || '');
    const dateB = String(b.tanggal || (b.created_at ? b.created_at.slice(0, 10) : '')) + ' ' + String(b.jam || '');
    if (dateB !== dateA) return dateB.localeCompare(dateA);
    return String(b.created_at || '').localeCompare(String(a.created_at || ''));
  });

  const latestRep = reps[0] || null;

  // 3. Cari data di state.airCleanerMonitor
  const acItem = (Array.isArray(state.airCleanerMonitor) ? state.airCleanerMonitor : []).find(m =>
    String(m.noLambung || '').trim().toUpperCase() === clean
  );

  // 4. Susun teks dan tanggal replace terakhir
  let lastReplacedDisplay = '-';
  let repDateForFilter = null; // format YYYY-MM-DD
  if (latestRep) {
    const rawDate = latestRep.tanggal || (latestRep.created_at ? latestRep.created_at.slice(0, 10) : '');
    const dispDate = (typeof formatDisplayDate === 'function') ? formatDisplayDate(rawDate) : rawDate;
    const jamStr = latestRep.jam ? ` ${latestRep.jam}` : '';
    const picStr = (latestRep.pic || latestRep.pic_nrp) ? ` • Oleh: ${latestRep.pic || latestRep.pic_nrp}` : '';
    lastReplacedDisplay = `${dispDate}${jamStr}${picStr}`;
    repDateForFilter = rawDate.includes('/') ? rawDate.split('/').reverse().join('-') : rawDate;
  } else {
    lastReplacedDisplay = '-';
    repDateForFilter = null;
    if (acItem) {
      acItem.lastReplacedAt = null;
      acItem.lastEvidenceUrl = null;
      acItem.evidence_url = null;
      acItem.lastReplacedBy = null;
      acItem.replaceNotes = null;
    }
  }

  // 5. Hitung jumlah semprotan / cleaning sejak penggantian terakhir
  let cleansList = (acItem && Array.isArray(acItem.cleans)) ? [...acItem.cleans] : [];

  // Fallback jika acItem belum terbentuk di memori atau cleans kosong: hitung langsung dari antrean job riwayat
  if (cleansList.length === 0) {
    const allJobs = [
      ...(state.lubetruckState?.jobs || []),
      ...(state.unscheduledLtJobs || []),
      ...(Array.isArray(state.jobHistory) ? state.jobHistory : [])
    ];
    const seenDates = new Set();
    allJobs.forEach(j => {
      const jl = String(j.noLambung || j.no_lambung || '').trim().toUpperCase();
      if (jl !== clean) return;
      const jCat = String(j.cat || '').toLowerCase();
      const jTypeJob = String(j.typeJob || j.job_type || '').toUpperCase();
      const jId = String(j.id || j.job_id || '').toUpperCase();
      const isAc = (jCat === 'aircleaner' || jCat === 'air_cleaner' || jCat === 'cac' || jId.includes('-CAC-') || jTypeJob === 'CAC');
      if (!isAc) return;

      const s = String(j.status_final || j.status || '').toLowerCase();
      if (!['ach', 'achieved', 'done', 'service'].includes(s)) return;

      const dStr = String(j.tanggal || j.tanggal_rencana || j.tanggalRealisasi || j.tanggal_eksekusi || '').slice(0, 10);
      if (!dStr) return;

      const isoDate = dStr.includes('/') ? dStr.split('/').reverse().join('-') : dStr;
      if (repDateForFilter && isoDate <= repDateForFilter) return;

      if (!seenDates.has(isoDate)) {
        seenDates.add(isoDate);
        cleansList.push(dStr);
      }
    });
  }

  const cleansCount = cleansList.length;

  // 6. Evaluasi sisa kuota cleaning dan status urgensi
  const sisaQuota = Math.max(0, maxCleans - cleansCount);
  let quotaStatus = 'safe'; // 'safe', 'warning', 'danger'
  let quotaStatusText = `Sisa ${sisaQuota}x Kuota Cleaning`;

  if (cleansCount >= maxCleans) {
    quotaStatus = 'danger';
    quotaStatusText = `Kuota Habis (0x Tersisa) • WAJIB GANTI FILTER BARU!`;
  } else if (cleansCount === maxCleans - 1) {
    quotaStatus = 'warning';
    quotaStatusText = `Peringatan: Sisa 1x Kuota Cleaning Lagi!`;
  }

  return {
    noLambung: clean,
    unitType,
    isCoal,
    categoryLabel,
    maxCleans,
    cleansCount,
    cleansList,
    lastReplacedDisplay,
    latestRep,
    sisaQuota,
    quotaStatus,
    quotaStatusText
  };
}
window.getAirCleanerUnitStatusInfo = getAirCleanerUnitStatusInfo;

/**
 * Render komponen visual keterangan status Air Cleaner untuk modal (Simpel & Polosan)
 */
function renderAirCleanerUnitInfoCardHtml(info) {
  if (!info) return '';

  let tglGantiStr = '-';
  if (info.latestRep) {
    const rawDate = info.latestRep.tanggal || (info.latestRep.created_at ? info.latestRep.created_at.slice(0, 10) : '');
    tglGantiStr = (typeof formatDisplayDate === 'function') ? formatDisplayDate(rawDate) : (rawDate || '-');
  }
  const cleansCount = (info.cleansCount !== undefined) ? info.cleansCount : 0;

  return `
    <div class="py-1 px-0.5 text-xs text-slate-700 font-medium select-none leading-relaxed">
      <div>tanggal ganti : <strong class="font-mono text-slate-900">${escapeHtml(tglGantiStr)}</strong></div>
      <div>cleaning : <strong class="font-mono text-slate-900">${cleansCount}x</strong></div>
    </div>
  `;
}
window.renderAirCleanerUnitInfoCardHtml = renderAirCleanerUnitInfoCardHtml;

/**
 * Menampilkan status Air Cleaner pada Modal Tambah Unit ke Jadwal (Foto 1)
 */
function renderAddJobAirCleanerInfo(specifiedLambung) {
  const container = document.getElementById('add-job-aircleaner-info-container');
  if (!container) return;

  const catVal = (document.getElementById('add-job-cat')?.value || '').toLowerCase();
  const isAirCleanerCat = (catVal === 'aircleaner' || catVal === 'air_cleaner' || catVal === 'cac');

  if (!isAirCleanerCat) {
    container.classList.add('hidden');
    container.innerHTML = '';
    return;
  }

  container.classList.remove('hidden');

  // Auto pre-fetch riwayat penggantian & monitor dari cloud jika belum termuat
  if (typeof loadAirCleanerReplacementsFromSupabase === 'function' && (!Array.isArray(state.airCleanerReplacements) || state.airCleanerReplacements.length === 0)) {
    loadAirCleanerReplacementsFromSupabase(false).then(() => {
      if (document.getElementById('modal-add-job') && !document.getElementById('modal-add-job').classList.contains('hidden')) {
        renderAddJobAirCleanerInfo();
      }
    });
  }
  if (typeof loadAirCleanerFromSupabase === 'function' && (!Array.isArray(state.airCleanerMonitor) || state.airCleanerMonitor.length === 0)) {
    loadAirCleanerFromSupabase(false).then(() => {
      if (document.getElementById('modal-add-job') && !document.getElementById('modal-add-job').classList.contains('hidden')) {
        renderAddJobAirCleanerInfo();
      }
    });
  }

  const lambung = specifiedLambung !== undefined ? specifiedLambung : (document.getElementById('add-job-no-unit')?.value || '');
  if (!lambung || !lambung.trim()) {
    container.innerHTML = `
      <div class="p-3 rounded-2xl bg-teal-50/80 border border-teal-200 text-teal-950 shadow-2xs flex items-center space-x-2.5">
        <span class="text-base">💨</span>
        <div class="text-[11px] leading-relaxed">
          <strong class="text-teal-900 font-bold block">Status Jadwal Air Cleaner</strong>
          <span class="text-teal-800">Silakan pilih unit pada form di bawah untuk melihat tanggal terakhir kali filter diganti (replace) dan sisa kuota cleaning-nya.</span>
        </div>
      </div>
    `;
    return;
  }

  const info = getAirCleanerUnitStatusInfo(lambung);
  container.innerHTML = renderAirCleanerUnitInfoCardHtml(info);
}
window.renderAddJobAirCleanerInfo = renderAddJobAirCleanerInfo;

/**
 * Menampilkan status Air Cleaner pada Modal Form Penyelesaian ACH (Foto 2)
 */
function renderAchAirCleanerInfo(job) {
  const container = document.getElementById('ach-aircleaner-info-container');
  if (!container) return;

  if (!job) {
    container.classList.add('hidden');
    container.innerHTML = '';
    return;
  }

  const jCat = String(job.cat || '').toLowerCase();
  const jTypeJob = String(job.typeJob || job.job_type || '').toUpperCase();
  const jId = String(job.id || job.job_id || '').toUpperCase();
  const jReq = String(job.requestedJob || '').toLowerCase();
  const isAirCleaner = (
    jCat === 'aircleaner' ||
    jCat === 'air_cleaner' ||
    jCat === 'cac' ||
    jId.includes('-CAC-') ||
    jId.startsWith('LT-CAC') ||
    jTypeJob === 'CAC' ||
    jReq.includes('air cleaner')
  );

  if (!isAirCleaner) {
    container.classList.add('hidden');
    container.innerHTML = '';
    return;
  }

  container.classList.remove('hidden');

  // Auto pre-fetch riwayat penggantian & monitor dari cloud jika belum termuat
  if (typeof loadAirCleanerReplacementsFromSupabase === 'function' && (!Array.isArray(state.airCleanerReplacements) || state.airCleanerReplacements.length === 0)) {
    loadAirCleanerReplacementsFromSupabase(false).then(() => {
      if (document.getElementById('modal-ach-form') && !document.getElementById('modal-ach-form').classList.contains('hidden')) {
        const curJob = (typeof findJobById === 'function') ? findJobById(state.currentActionJobId) : null;
        if (curJob) renderAchAirCleanerInfo(curJob);
      }
    });
  }
  if (typeof loadAirCleanerFromSupabase === 'function' && (!Array.isArray(state.airCleanerMonitor) || state.airCleanerMonitor.length === 0)) {
    loadAirCleanerFromSupabase(false).then(() => {
      if (document.getElementById('modal-ach-form') && !document.getElementById('modal-ach-form').classList.contains('hidden')) {
        const curJob = (typeof findJobById === 'function') ? findJobById(state.currentActionJobId) : null;
        if (curJob) renderAchAirCleanerInfo(curJob);
      }
    });
  }

  const lambung = job.noLambung || job.no_lambung || job.unit || '';
  const info = getAirCleanerUnitStatusInfo(lambung);
  container.innerHTML = renderAirCleanerUnitInfoCardHtml(info);
}
window.renderAchAirCleanerInfo = renderAchAirCleanerInfo;

function updateAirCleanerRecord(noLambung, type, actionType, code, actionDateStr, options = {}) {
  if (!noLambung) return;
  const skipCloudSync = Boolean(options && options.skipCloudSync);
  // ATURAN BAKU: Hanya unit PC/Exca PPA & Dozer PPA non-ROM yang boleh masuk Monitoring Clean Air Cleaner
  const resolvedType = resolveAirCleanerUnitType(noLambung, type);
  if (!isEligibleAirCleanerUnit(noLambung, resolvedType)) return;

  // Pulihkan cache airCleanerMonitor bila belum termuat di RAM agar siklus lama tidak tertimpa 1 entri
  if (!Array.isArray(state.airCleanerMonitor) || state.airCleanerMonitor.length === 0) {
    try {
      const cachedAc = safeStorage.getItem('SE_AIR_CLEANER');
      if (cachedAc) {
        const parsedAc = JSON.parse(cachedAc);
        if (Array.isArray(parsedAc) && parsedAc.length > 0) {
          state.airCleanerMonitor = parsedAc;
        }
      }
    } catch (e) { }
  }
  const hadMonitorLoaded = Array.isArray(state.airCleanerMonitor) && state.airCleanerMonitor.length > 0;

  const targetDate = actionDateStr || getEffectiveTodayString();
  const parts = targetDate.split('-');
  const formattedDate = (parts.length === 3) ? `${parts[2]}/${parts[1]}/${parts[0]}` : targetDate;

  let item = state.airCleanerMonitor.find(m => m.noLambung.toUpperCase() === noLambung.toUpperCase());
  const existedInMonitor = Boolean(item);
  if (!item) {
    item = {
      noLambung: noLambung.toUpperCase(),
      type: resolvedType || getUnitTypeFromMaster(noLambung, 'Unit'),
      cleans: [],
      serviceCode: '',
      status: 'Baik'
    };
    state.airCleanerMonitor.push(item);
  }

  const isCoal = isAirCleanerUnitCoal(noLambung, item.type);

  // Format entri semprotan dengan tanggal dan label PS/SERVICE yang baku (cegah catatan panjang MP bocor ke entry)
  let labelCode = '';
  if (code && code !== 'clean') {
    const cStr = String(code).trim();
    const psMatch = cStr.match(/PS\s*(\d+)/i);
    if (psMatch) {
      labelCode = 'PS' + psMatch[1];
    } else if (actionType === 'service' || cStr.toLowerCase().includes('service')) {
      labelCode = 'SERVICE';
    } else if (actionType === 'bd' || cStr.toUpperCase() === 'BD' || cStr.toLowerCase().includes('breakdown')) {
      labelCode = 'BD';
    } else if (cStr.length <= 15 && !cStr.includes('\n') && !cStr.startsWith('-')) {
      labelCode = cStr;
    } else if (actionType === 'service') {
      labelCode = 'SERVICE';
    }
  } else if (actionType === 'service') {
    labelCode = 'SERVICE';
  }
  const entry = labelCode ? `${formattedDate} (${labelCode})` : formattedDate;

  // Deduplikasi per tanggal: jika sudah ada entri di tanggal yang sama, perbarui hanya jika entri baru bukan SERVICE (ACHIEVED menang)
  const existingSameDateIdx = item.cleans.findIndex(c => String(c || '').startsWith(formattedDate));
  if (existingSameDateIdx !== -1) {
    if (!labelCode) {
      item.cleans[existingSameDateIdx] = entry;
    }
  } else {
    // Cegah double-count jika hari ini SERVICE dan tepat 1 hari sebelumnya juga SERVICE (sesi service lintas hari/shift)
    const isCurrentSvc = Boolean(labelCode && (labelCode === 'SERVICE' || labelCode.startsWith('PS')));
    let mergedWithAdjacentSvc = false;
    if (isCurrentSvc && item.cleans.length > 0) {
      const curDateObj = extractCleanDateOnly(entry);
      for (let idx = 0; idx < item.cleans.length; idx++) {
        const prevStr = String(item.cleans[idx] || '');
        const isPrevSvc = prevStr.toUpperCase().includes('SERVICE') || prevStr.toUpperCase().includes('PS');
        const prevDateObj = extractCleanDateOnly(prevStr);
        if (isPrevSvc && curDateObj && prevDateObj) {
          const diffD = Math.abs(Math.round((curDateObj.getTime() - prevDateObj.getTime()) / 86400000));
          if (diffD === 1) {
            mergedWithAdjacentSvc = true;
            break;
          }
        }
      }
    }
    if (!mergedWithAdjacentSvc) {
      item.cleans.push(entry);
    }
  }

  // Pastikan selalu urut kronologis dan tanpa duplikat tanggal
  const uniqueByDate = new Map();
  item.cleans.forEach(c => {
    const dMatch = String(c || '').match(/^(\d{2}\/\d{2}\/\d{4})/);
    const dKey = dMatch ? dMatch[1] : String(c || '');
    if (!uniqueByDate.has(dKey) || !String(c).includes('(')) {
      uniqueByDate.set(dKey, c);
    }
  });
  item.cleans = Array.from(uniqueByDate.values()).sort((a, b) => {
    const dA = extractCleanDateOnly(a);
    const dB = extractCleanDateOnly(b);
    return (dA ? dA.getTime() : 0) - (dB ? dB.getTime() : 0);
  });

  if (labelCode) {
    item.serviceCode = labelCode;
  }

  // Evaluasi status otomatis berdasarkan kategori:
  const count = item.cleans.length;
  if (isCoal) {
    // UNIT COAL (Batas 3x semprot):
    if (count <= 1) {
      item.status = 'Baik';
    } else if (count === 2) {
      item.status = 'Peringatan';
    } else if (count >= 3) {
      item.status = 'Di Ganti';
    }
  } else {
    // UNIT NON COAL (Batas 6x semprot):
    if (count <= 4) {
      item.status = 'Baik';
    } else if (count === 5) {
      item.status = 'Peringatan';
    } else if (count >= 6) {
      item.status = 'Di Ganti';
    }
  }

  try {
    const slim = state.airCleanerMonitor.map(m => { const c = { ...m }; delete c.cleanRecords; return c; });
    safeStorage.setItem('SE_AIR_CLEANER', JSON.stringify(slim));
  } catch (e) { }

  if (typeof markTabsDirty === 'function') markTabsDirty('air-cleaner-monitor');
  if (state.activeTab === 'air-cleaner-monitor') {
    renderAirCleanerMonitorTable();
  }

  // Sinkronkan ke Supabase hanya bila berasal dari aksi lokal (bukan echo event realtime)
  // dan daftar monitoring sudah dimuat utuh di perangkat ini
  if (!skipCloudSync && (hadMonitorLoaded || existedInMonitor) && typeof syncAirCleanerToSupabase === 'function' && item) {
    syncAirCleanerToSupabase(item);
  }
}

function resetAirCleanerWeeklyCycle() {
  // Validasi Otorisasi: Fitur reset siklus HANYA untuk role Admin (Aturan Pengguna)
  if (state.currentUser?.role !== 'admin') {
    if (typeof showToast === 'function') {
      showToast('Fitur Reset Siklus Air Cleaner hanya dapat diakses oleh Administrator.', 'warning');
    }
    return;
  }

  if (!confirm('Apakah Anda yakin ingin me-reset siklus mingguan Air Cleaner? (Unit yang telah mencapai batas pergantian: Non Coal 6x / Coal 3x akan kembali ke siklus 0)')) {
    return;
  }

  state.airCleanerMonitor.forEach(item => {
    const isCoal = isAirCleanerUnitCoal(item.noLambung, item.type);
    const maxCleans = isCoal ? 3 : 6;
    if (item.cleans.length >= maxCleans || item.status === 'Di Ganti') {
      item.cleans = [];
      item.status = 'Baik';
      item.serviceCode = '';
    }
  });
  renderAirCleanerMonitorTable();
  showToast('Siklus clean air cleaner berhasil di-reset oleh Admin!', 'info');
}

function resetUnitAirCleanerCycle(noLambung) {
  if (state.currentUser?.role !== 'admin') {
    if (typeof showToast === 'function') {
      showToast('Fitur Reset Siklus Air Cleaner hanya dapat diakses oleh Administrator.', 'warning');
    }
    return;
  }

  if (!noLambung) return;

  const item = (state.airCleanerMonitor || []).find(m => String(m.noLambung || '').trim().toUpperCase() === String(noLambung).trim().toUpperCase());
  if (!item) return;

  const cleanCount = Array.isArray(item.cleans) ? item.cleans.length : 0;
  if (cleanCount === 0 && item.status === 'Baik') {
    if (typeof showToast === 'function') {
      showToast(`Siklus Air Cleaner unit ${noLambung} sudah berada di siklus 0 (awal).`, 'info');
    }
    return;
  }

  if (!confirm(`Apakah Anda yakin ingin me-reset siklus Air Cleaner unit ${noLambung} ke 0 (mulai dari awal)?`)) {
    return;
  }

  item.cleans = [];
  item.status = 'Baik';
  item.serviceCode = '';

  try {
    safeStorage.setItem('SE_AIR_CLEANER', JSON.stringify(state.airCleanerMonitor));
  } catch (e) { }

  if (typeof syncAirCleanerToSupabase === 'function') {
    syncAirCleanerToSupabase(item);
  }

  if (typeof markTabsDirty === 'function') markTabsDirty('air-cleaner-monitor');
  renderAirCleanerMonitorTable();
  if (typeof showToast === 'function') {
    showToast(`Siklus Air Cleaner unit ${noLambung} berhasil di-reset ke 0!`, 'success');
  }
}
window.resetUnitAirCleanerCycle = resetUnitAirCleanerCycle;

// ========================================================================
// MODAL & LOGIKA REPLACE AIR CLEANER DENGAN UPLOAD EVIDENCE (DISEMUA AKSES)
// ========================================================================
let currentReplaceAcPhotoBase64 = '';

function openReplaceAirCleanerModal(noLambung) {
  // Fitur Replace Air Cleaner hanya dapat diakses oleh Admin dan Tim Track (bukan oilman atau basecontrol)
  const canAccess = (state.currentUser?.role === 'admin' || state.currentUser?.role === 'track');
  if (!canAccess) {
    if (typeof showToast === 'function') {
      showToast('Fitur Replace Air Cleaner hanya dapat diakses oleh Administrator dan Tim Track.', 'warning');
    }
    return;
  }

  if (!noLambung) return;
  const item = (state.airCleanerMonitor || []).find(m => String(m.noLambung || '').trim().toUpperCase() === String(noLambung).trim().toUpperCase());
  if (!item) {
    if (typeof showToast === 'function') showToast(`Data Air Cleaner unit ${noLambung} tidak ditemukan!`, 'error');
    return;
  }

  const unitValEl = document.getElementById('replace-ac-unit-val');
  const typeValEl = document.getElementById('replace-ac-type-val');
  const subtitleEl = document.getElementById('replace-ac-subtitle');
  const badgeEl = document.getElementById('replace-ac-unit-badge');
  const prevCleansEl = document.getElementById('replace-ac-prev-cleans');
  const statusEl = document.getElementById('replace-ac-status-badge');

  if (unitValEl) unitValEl.value = item.noLambung;
  if (typeValEl) typeValEl.value = item.type || 'Unit';
  const isCoal = isAirCleanerUnitCoal(item.noLambung, item.type);
  const maxCleans = isCoal ? 3 : 6;
  const catLabel = isCoal ? 'COAL (Batas 3x)' : 'NON COAL (Batas 6x)';

  if (subtitleEl) subtitleEl.textContent = `No Lambung: ${item.noLambung} (${item.type || 'Unit'}) • ${catLabel}`;
  if (badgeEl) badgeEl.textContent = `${item.noLambung} - ${item.type || 'Unit'} [${catLabel}]`;

  const cleanCount = Array.isArray(item.cleans) ? item.cleans.length : 0;
  if (prevCleansEl) prevCleansEl.textContent = `${cleanCount}x Semprotan Clean (Batas: ${maxCleans}x Semprot)`;

  if (statusEl) {
    statusEl.textContent = item.status || 'Baik';
    statusEl.className = 'font-bold text-xs ' + (item.status === 'Di Ganti' ? 'text-rose-600' : (item.status === 'Peringatan' ? 'text-amber-600' : 'text-emerald-700'));
  }

  const dateInp = document.getElementById('replace-ac-date');
  if (dateInp) dateInp.value = (typeof getEffectiveTodayString === 'function') ? getEffectiveTodayString() : new Date().toISOString().split('T')[0];

  const timeInp = document.getElementById('replace-ac-time');
  if (timeInp) {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    timeInp.value = `${hh}:${mm}`;
  }

  const picInp = document.getElementById('replace-ac-pic');
  const nrpInp = document.getElementById('replace-ac-nrp');
  if (picInp) picInp.value = state.currentUser?.nama || (state.currentUser?.role === 'track' ? 'Tim Track' : 'Admin Operasional');
  if (nrpInp) nrpInp.value = state.currentUser?.nrp || 'track';

  const notesInp = document.getElementById('replace-ac-notes');
  if (notesInp) notesInp.value = '';

  clearReplaceAcPhoto();
  toggleModal('modal-replace-aircleaner', true);
}
window.openReplaceAirCleanerModal = openReplaceAirCleanerModal;

async function handleReplaceAcPhotoSelect(event) {
  const file = event?.target?.files?.[0];
  if (!file) return;

  try {
    if (typeof showToast === 'function') showToast('Memproses dan mengompres foto evidence...', 'info');
    const base64 = await compressImageFile(file, 1024, 0.70);
    currentReplaceAcPhotoBase64 = base64;

    const previewImg = document.getElementById('replace-ac-preview-img');
    const previewBox = document.getElementById('replace-ac-preview-container');
    const uploadBox = document.getElementById('replace-ac-upload-box');
    if (previewImg && previewBox && uploadBox) {
      previewImg.src = base64;
      previewBox.classList.remove('hidden');
      uploadBox.classList.add('hidden');
    }
  } catch (err) {
    console.error('[Replace AC Photo Select Error]', err);
    if (typeof showToast === 'function') showToast('Gagal memproses gambar: ' + err.message, 'error');
  }
}
window.handleReplaceAcPhotoSelect = handleReplaceAcPhotoSelect;

function clearReplaceAcPhoto() {
  currentReplaceAcPhotoBase64 = '';
  const fileInp = document.getElementById('replace-ac-photo-file');
  if (fileInp) fileInp.value = '';
  const camInp = document.getElementById('replace-ac-photo-camera');
  if (camInp) camInp.value = '';
  const galInp = document.getElementById('replace-ac-photo-gallery');
  if (galInp) galInp.value = '';
  const previewBox = document.getElementById('replace-ac-preview-container');
  const uploadBox = document.getElementById('replace-ac-upload-box');
  const previewImg = document.getElementById('replace-ac-preview-img');
  if (previewBox) previewBox.classList.add('hidden');
  if (uploadBox) uploadBox.classList.remove('hidden');
  if (previewImg) previewImg.src = '';
}
window.clearReplaceAcPhoto = clearReplaceAcPhoto;

async function submitReplaceAirCleaner(event) {
  if (event) {
    try {
      event.preventDefault();
      event.stopPropagation();
    } catch (e) { }
  }

  // Validasi hak akses: hanya Admin dan Tim Track
  const canAccess = (state.currentUser?.role === 'admin' || state.currentUser?.role === 'track');
  if (!canAccess) {
    if (typeof showToast === 'function') {
      showToast('Fitur Replace Air Cleaner hanya dapat diakses oleh Administrator dan Tim Track.', 'warning');
    }
    return;
  }

  const noLambung = (document.getElementById('replace-ac-unit-val')?.value || '').trim().toUpperCase();
  const typeUnit = document.getElementById('replace-ac-type-val')?.value || 'Unit';
  const tanggal = document.getElementById('replace-ac-date')?.value || ((typeof getEffectiveTodayString === 'function') ? getEffectiveTodayString() : new Date().toISOString().split('T')[0]);
  const jam = document.getElementById('replace-ac-time')?.value || '08:00';
  const pic = (document.getElementById('replace-ac-pic')?.value || '').trim() || (state.currentUser?.nama || 'Tim Track');
  const picNrp = (document.getElementById('replace-ac-nrp')?.value || '').trim() || (state.currentUser?.nrp || 'track');
  const notes = (document.getElementById('replace-ac-notes')?.value || '').trim();

  if (!notes) {
    if (typeof showToast === 'function') showToast('Keterangan alasan kenapa diganti wajib diisi!', 'warning');
    const notesEl = document.getElementById('replace-ac-notes');
    if (notesEl) notesEl.focus();
    return;
  }

  if (!currentReplaceAcPhotoBase64) {
    if (typeof showToast === 'function') showToast('Foto evidence pergantian air cleaner wajib diunggah (1 foto)!', 'warning');
    return;
  }

  const submitBtn = document.getElementById('btn-submit-replace-ac');
  const submitText = document.getElementById('btn-submit-replace-ac-text');
  if (submitBtn) submitBtn.disabled = true;
  if (submitText) submitText.textContent = 'Mengunggah Foto ke Drive...';

  // 1. Bentuk No ID Baku Replace Air Cleaner dengan suffix HHMM dari input Tim Track
  const replaceNoId = generateReplaceAirCleanerNoId(noLambung, tanggal, jam, state.currentShift);

  let driveUrl = '';
  try {
    if (typeof showToast === 'function') showToast('Mengunggah foto evidence ke Google Drive...', 'info');
    driveUrl = await uploadBase64PhotoToDrive(
      currentReplaceAcPhotoBase64,
      noLambung,
      'AIR_CLEANER_REPLACE',
      0,
      replaceNoId,
      {
        armada: 'TIM TRACK',
        opt: pic,
        mp1: picNrp,
        mp2: notes,
        shift: state.currentShift || 1
      }
    );
    console.log('[Drive Upload Replace AC OK]', replaceNoId, driveUrl);
  } catch (driveErr) {
    console.warn('[Drive Upload Replace AC Error]', driveErr);
    driveUrl = currentReplaceAcPhotoBase64;
    if (typeof showToast === 'function') showToast('Peringatan: Gagal kirim ke Drive, foto disimpan lokal di sistem.', 'warning');
  }

  // 2. Buat entri riwayat pergantian baru
  const newReplacementRecord = {
    no_lambung: noLambung,
    type_model: typeUnit,
    tanggal: tanggal,
    jam: jam,
    pic: pic,
    pic_nrp: picNrp,
    keterangan: notes,
    evidence_url: (typeof driveUrl === 'string' && driveUrl.startsWith('data:image/')) ? '' : driveUrl,
    created_at: new Date().toISOString()
  };

  // 3. Simpan ke Supabase Cloud: tabel air_cleaner_replacements & air_cleaner_monitoring
  if (state.supabaseClient) {
    try {
      const { data: insData, error: insErr } = await state.supabaseClient
        .from('air_cleaner_replacements')
        .insert([newReplacementRecord])
        .select('id');

      if (!insErr && Array.isArray(insData) && insData.length > 0) {
        newReplacementRecord.id = insData[0].id;
      }

      const existingMonForRep = (state.airCleanerMonitor || []).find(m => String(m.noLambung || '').trim().toUpperCase() === noLambung);
      const preservedExclForRep = Array.isArray(existingMonForRep?.excludedKeys) ? existingMonForRep.excludedKeys : [];
      const encodedRepCleans = (typeof encodeAcCleansForDb === 'function')
        ? encodeAcCleansForDb([], preservedExclForRep)
        : [];

      const { error: acUpsertErr } = await state.supabaseClient.from('air_cleaner_monitoring').upsert({
        id: 'AC-' + noLambung,
        no_lambung: noLambung,
        type_model: typeUnit,
        cleans: encodedRepCleans,
        service_code: '',
        status: 'Baik',
        last_cleaned_date: tanggal,
        evidence_url: (typeof driveUrl === 'string' && driveUrl.startsWith('data:image/')) ? '' : driveUrl,
        last_replaced_at: new Date().toISOString(),
        last_replaced_by: pic,
        replace_notes: notes,
        updated_at: new Date().toISOString()
      }, { onConflict: 'no_lambung' });
      if (acUpsertErr) {
        console.warn('[Supabase Replace AC Upsert Error]', acUpsertErr);
      }

      console.log('[Supabase Replace AC Synced OK]', noLambung, replaceNoId);
    } catch (supaErr) {
      console.warn('[Supabase Replace AC Error]', supaErr);
    }
  }

  // 4. Update data lokal state.airCleanerReplacements
  if (!Array.isArray(state.airCleanerReplacements)) state.airCleanerReplacements = [];
  state.airCleanerReplacements.unshift(newReplacementRecord);
  try {
    safeStorage.setItem('SE_AC_REPLACEMENTS', JSON.stringify(state.airCleanerReplacements));
  } catch (e) { }

  // 5. Reset siklus unit di state.airCleanerMonitor
  const item = (state.airCleanerMonitor || []).find(m => String(m.noLambung || '').trim().toUpperCase() === noLambung);
  if (item) {
    item.cleans = [];
    item.status = 'Baik';
    item.serviceCode = '';
    item.lastReplacedAt = new Date().toISOString();
    item.lastReplacedBy = pic;
    item.lastEvidenceUrl = driveUrl;
    item.lastReplaceNotes = notes;
  }

  try {
    safeStorage.setItem('SE_AIR_CLEANER', JSON.stringify(state.airCleanerMonitor));
  } catch (e) { }

  if (submitBtn) submitBtn.disabled = false;
  if (submitText) submitText.textContent = 'Simpan & Upload Evidence';

  toggleModal('modal-replace-aircleaner', false);
  updateAirCleanerTabButtons();

  if (state.airCleanerCategoryTab === 'replace') {
    renderAirCleanerReplacementsTable();
  } else {
    renderAirCleanerMonitorTable();
  }

  if (typeof showToast === 'function') {
    showToast('Sukses! Evidence pergantian Air Cleaner unit ' + noLambung + ' (' + replaceNoId + ') tersimpan & siklus kembali ke 0.', 'success');
  }
}
window.submitReplaceAirCleaner = submitReplaceAirCleaner;

function updateAirCleanerTypeOptions() {
  const select = document.getElementById('filter-aircleaner-type');
  if (!select) return;

  const isCoalTab = (state.airCleanerCategoryTab === 'coal');
  const currentVal = select.value || 'ALL';
  const types = new Set();

  // HANYA masukkan tipe unit PC/Exca PPA & Dozer PPA yang eligible dan BUKAN dari Kluster ROM Area
  // Khusus tab COAL (3x): HANYA tampilkan tipe unit Excavator (tolak Dozer D85 / D15)
  (state.airCleanerMonitor || []).forEach(m => {
    if (!isEligibleAirCleanerUnit(m.noLambung, m)) return;
    const t = resolveAirCleanerUnitType(m.noLambung, m);
    if (!t || !isAllowedAirCleanerType(t)) return;
    if (isCoalTab && !isAirCleanerExcavatorUnit(m.noLambung, t)) return;
    types.add(t);
  });

  if (Array.isArray(state.masterUnits)) {
    state.masterUnits.forEach(u => {
      const nl = String(u.noLambung || u.lambung || u.no_lambung || '').trim();
      if (!isEligibleAirCleanerUnit(nl, u)) return;
      const t = (u.typeUnit || u.tipe || u.type || u.type_model || '').trim();
      if (!t || !isAllowedAirCleanerType(t)) return;
      if (isCoalTab && !isAirCleanerExcavatorUnit(nl, t)) return;
      types.add(t);
    });
  }

  const sortedTypes = Array.from(types).sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));
  const existingOpts = Array.from(select.options).map(o => o.value).join('|');
  const nextOpts = ['ALL', ...sortedTypes].join('|');
  const nextVal = (currentVal === 'ALL' || sortedTypes.includes(currentVal)) ? currentVal : 'ALL';

  if (existingOpts !== nextOpts) {
    let optionsHtml = '<option value="ALL">All Type Unit</option>';
    sortedTypes.forEach(t => {
      optionsHtml += `<option value="${t}" ${t === nextVal ? 'selected' : ''}>${t}</option>`;
    });
    select.innerHTML = optionsHtml;
  }
  if (select.value !== nextVal) {
    select.value = nextVal;
  }
  // Jika tipe filter sebelumnya (misal D85/D155) tidak valid di tab COAL, ikut sinkronkan snapshot filter aktif
  if (nextVal !== currentVal && window._appliedFilterSnapshots?.aircleaner && !(typeof isFilterGroupPending === 'function' && isFilterGroupPending('aircleaner'))) {
    window._appliedFilterSnapshots.aircleaner['filter-aircleaner-type'] = nextVal;
  }
}
window.updateAirCleanerTypeOptions = updateAirCleanerTypeOptions;

function showAirCleanerActionDetail(noLambung, cleanIdx) {
  // 1. Variabel utama di inisialisasi di baris paling pertama (Anti-TDZ / Anti-ReferenceError)
  var cleanTargetLambung = String(noLambung || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  cleanIdx = Number(cleanIdx);

  // Cari data monitoring unit dari cache lokal
  let item = (state.airCleanerMonitor || []).find(m => {
    const mNo = String(m.noLambung || m.no_lambung || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    return mNo === cleanTargetLambung;
  });

  if (!item) {
    // Fallback jika belum terdaftar di state
    item = {
      noLambung: noLambung,
      type: (typeof getUnitTypeFromMaster === 'function' ? getUnitTypeFromMaster(noLambung, 'Unit') : 'Unit'),
      cleans: []
    };
  }

  const rawClean = (item.cleans && item.cleans[cleanIdx]) ? item.cleans[cleanIdx] : '';
  let actionDate = '';
  let oilmanNotes = '';
  let oilmanName = '';
  let extractedCode = '';
  let rawCleanStr = '';

  if (typeof rawClean === 'object' && rawClean !== null) {
    actionDate = rawClean.date || rawClean.tanggal || '';
    oilmanNotes = rawClean.notes || rawClean.keterangan || '';
    oilmanName = rawClean.mp || '';
    extractedCode = rawClean.code || rawClean.serviceCode || '';
  } else {
    rawCleanStr = String(rawClean || '').split('#PHOTOS#')[0].trim();
    // 1. Ekstrak HANYA tanggal murni dari bagian depan (format DD/MM/YYYY atau YYYY-MM-DD)
    const dateMatch = rawCleanStr.match(/^(\d{1,4}[\/\-]\d{1,2}[\/\-]\d{1,4})/);
    if (dateMatch) {
      actionDate = dateMatch[1].trim();
    } else {
      actionDate = rawCleanStr.replace(/\s*\(.*?\)/g, '').trim();
    }

    // 2. Ekstrak teks/kode di dalam kurung jika ada (misal: SERVICE, PS1000, atau catatan rincian service MP)
    const bracketMatch = rawCleanStr.match(/\((.*?)\)/);
    if (bracketMatch) {
      extractedCode = bracketMatch[1].trim();
    }

    // Sanitasi in-memory: Jika entri di cleans memuat teks catatan MP yang panjang, rapikan kembali di memori
    if (extractedCode && (extractedCode.length > 15 || extractedCode.startsWith('-') || extractedCode.toLowerCase().includes('flushing'))) {
      item.cleans[cleanIdx] = actionDate + ' (SERVICE)';
      try {
        safeStorage.setItem('SE_AIR_CLEANER', JSON.stringify(state.airCleanerMonitor));
      } catch (e) { }
    }
  }

  // Normalisasi format tanggal seragam (YYYY-MM-DD) agar pencarian akurat
  const normalizeDateToStandard = (dStr) => {
    if (!dStr) return '';
    dStr = String(dStr).trim().split('T')[0];
    if (dStr.includes('/')) {
      const p = dStr.split('/');
      if (p.length === 3) {
        const y = (p[2].length === 2) ? ('20' + p[2]) : p[2];
        const m = p[1].padStart(2, '0');
        const d = p[0].padStart(2, '0');
        return `${y}-${m}-${d}`;
      }
    }
    if (dStr.includes('-')) {
      const p = dStr.split('-');
      if (p.length === 3) {
        if (p[0].length === 4) {
          return `${p[0]}-${p[1].padStart(2, '0')}-${p[2].padStart(2, '0')}`;
        }
        const y = (p[2].length === 2) ? ('20' + p[2]) : p[2];
        return `${y}-${p[1].padStart(2, '0')}-${p[0].padStart(2, '0')}`;
      }
    }
    return dStr;
  };

  const stdActionDate = normalizeDateToStandard(actionDate);

  // Ekstraksi tanggal jadwal/pekerjaan dari suatu job (Single Source of Truth: tanggal_rencana / tanggal)
  const getJobDates = (j) => {
    if (!j) return [];
    const setDates = new Set();
    const addD = (val) => {
      if (!val) return;
      const s = String(val).trim();
      const std = normalizeDateToStandard(s);
      if (std) setDates.add(std);
      const m = s.match(/(\d{1,4}[\/\-]\d{1,2}[\/\-]\d{1,4})/g);
      if (m) {
        m.forEach(matchStr => {
          const stdM = normalizeDateToStandard(matchStr);
          if (stdM) setDates.add(stdM);
        });
      }
    };
    addD(j.tanggal_rencana);
    addD(j.tanggal);
    addD(j.tanggal_eksekusi);
    addD(j.tanggalRealisasi);
    addD(j.realisasi);
    if (j.id) {
      const mId = String(j.id).match(/(\d{2})(\d{2})(\d{4})/);
      if (mId) {
        setDates.add(`${mId[3]}-${mId[2]}-${mId[1]}`);
      }
    }
    return Array.from(setDates);
  };

  // Ekstraksi nomor lambung dari suatu job
  const getJobLambung = (j) => {
    if (!j) return '';
    let raw = String(j.noLambung || j.no_lambung || j.lambung || j.unit || j.noUnit || j.unitNo || '').trim();
    if (!raw && j.id) {
      const parts = String(j.id).split('-');
      for (const p of parts) {
        if (/^[A-Z]+\d+/i.test(p)) { raw = p; break; }
      }
    }
    return raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
  };

  // Cari dari daftar pekerjaan aktual untuk mendapatkan keterangan dan bukti foto
  // PRIORITAS UTAMA: cleanRecords[cleanIdx] -> airCleanerJobCache (job_history_lt) -> jobHistory -> lubetruckState.jobs
  const cachedUnitJobs = (state.airCleanerJobCache && typeof state.airCleanerJobCache.get === 'function')
    ? (state.airCleanerJobCache.get(cleanTargetLambung) || [])
    : [];
  const preResolvedRecord = (item && Array.isArray(item.cleanRecords) && item.cleanRecords[cleanIdx])
    ? item.cleanRecords[cleanIdx]
    : null;

  const rawAllJobs = [
    ...(preResolvedRecord && preResolvedRecord.job ? [preResolvedRecord.job] : []),
    ...(preResolvedRecord && Array.isArray(preResolvedRecord.allJobs) ? preResolvedRecord.allJobs : []),
    ...cachedUnitJobs,
    ...(Array.isArray(state.jobHistory) ? state.jobHistory : []),
    ...(state.lubetruckState?.jobs || []),
    ...(state.unscheduledLtJobs || []),
    ...(state.orderRequests || []),
    ...(window.globalDataCache?.jobs ? Array.from(window.globalDataCache.jobs.values()) : [])
  ];

  const allJobs = rawAllJobs.filter(j => {
    if (!j) return false;
    const targetId = String(j.id || j.job_id || '');
    // Tolak mutlak Water Truck (WT)
    if (targetId.startsWith('WT') || j.targetType === 'WT' || j.serviceType === 'watertruck' || ['coal', 'rom', 'non_coal'].includes(j.cat)) return false;
    // Tolak mutlak Greasing & Top Up Oil
    if (targetId.includes('-GRS-') || targetId.includes('-TUO-') || ['small', 'big', 'topup', 'top_up', 'digger'].includes(j.cat)) return false;

    const s = String(j.status || j.status_final || '').toLowerCase();
    if (s === 'parkir' || s === 'bd' || s === 'breakdown' || s === 'non_ach') return false;

    const isJobReq = (typeof isJobAnOrderRequest === 'function') ? isJobAnOrderRequest(j) : (targetId.includes('REQ') || j.cat === 'unscheduled');
    const isAcSch = (j.cat === 'aircleaner' || j.cat === 'air_cleaner' || j.cat === 'cac' || targetId.includes('-CAC-') || String(j.typeJob || j.job_type || '').toUpperCase() === 'CAC');

    // 1. SCH Air Cleaner (Sumber Utama)
    if (isAcSch && !isJobReq) return true;

    // 2. Request Service LT (di-backup Lubetruck)
    if (isJobReq) {
      const reqStr = String(j.requestedJob || '').toLowerCase();
      const descStr = String(j.deskripsi || '').toLowerCase();
      const ketStr = String(j.keterangan || '').toLowerCase();
      const cond = String(j.kondisi || j.keadaan_unit || j.unitCondition || '').toLowerCase();
      const isService = (s === 'service' || cond.includes('service') || reqStr.includes('service') || descStr.includes('service') || ketStr.includes('service'));
      const isAcReq = (reqStr.includes('air cleaner') || descStr.includes('air cleaner') || ketStr.includes('air cleaner') || ketStr.includes('cliner') || ketStr.includes('semprot'));
      if (isService || isAcReq) return true;
    }

    return false;
  });

  // Cari job yang cocok berdasarkan nomor lambung dan tanggal
  const matchedJobs = allJobs.filter(j => {
    if (!j) return false;
    const jLambung = getJobLambung(j);
    if (jLambung !== cleanTargetLambung) return false;
    const jDates = getJobDates(j);
    if (stdActionDate && jDates.includes(stdActionDate)) return true;
    if (actionDate && jDates.some(d => d.includes(actionDate))) return true;
    return false;
  });

  // Urutkan matchedJobs: prioritaskan yang sudah selesai (punya status_final), punya foto eviden, dan kategori Air Cleaner
  const sortedMatched = [...matchedJobs].sort((a, b) => {
    const isHistA = a.status_final ? 1 : 0;
    const isHistB = b.status_final ? 1 : 0;
    const fA = Array.isArray(a.fotos) ? a.fotos.filter(Boolean).length : 0;
    const fB = Array.isArray(b.fotos) ? b.fotos.filter(Boolean).length : 0;
    if (fA !== fB) return fB - fA;
    if (isHistA !== isHistB) return isHistB - isHistA;
    const isAcA = (a.cat === 'aircleaner' || a.cat === 'air_cleaner' || String(a.id || '').includes('-CAC-')) ? 2 : 1;
    const isAcB = (b.cat === 'aircleaner' || b.cat === 'air_cleaner' || String(b.id || '').includes('-CAC-')) ? 2 : 1;
    return isAcB - isAcA;
  });

  const chronoJobs = [...sortedMatched];

  // Hitung kemunculan ke berapa tanggal ini di riwayat cleans hingga index saat ini
  let occIndex = 0;
  for (let i = 0; i < cleanIdx; i++) {
    const cRaw = String(item.cleans[i] || '').split('#PHOTOS#')[0].trim();
    const cDateMatch = cRaw.match(/^(\d{1,4}[\/\-]\d{1,2}[\/\-]\d{1,4})/);
    const cPrev = cDateMatch ? cDateMatch[1] : cRaw.replace(/\s*\(.*?\)/g, '').trim();
    const cCur = String(actionDate || '').trim();
    if (cPrev === cCur) occIndex++;
  }

  const rawCleanUpper = String(rawCleanStr || rawClean || '').toUpperCase();
  const codeUpper = String(extractedCode || '').toUpperCase();
  const isRawService = rawCleanUpper.includes('SERVICE') ||
    rawCleanUpper.includes('PS') ||
    codeUpper.includes('SERVICE') ||
    codeUpper.includes('PS');

  let targetJob = (preResolvedRecord && preResolvedRecord.job) ? preResolvedRecord.job : null;
  if (!targetJob) {
    if (isRawService) {
      // Entri mengindikasikan service: prioritaskan job berstatus/kondisi service dari SCH Air Cleaner maupun Job Request Service LT
      targetJob = sortedMatched.find(j => {
        const s = String(j.status || j.status_final || '').toLowerCase();
        const cond = String(j.kondisi || j.keadaan_unit || j.unitCondition || '').toLowerCase();
        const reqStr = String(j.requestedJob || '').toLowerCase();
        const descStr = String(j.deskripsi || '').toLowerCase();
        const ketStr = String(j.keterangan || '').toLowerCase();
        return (s === 'service' || cond.includes('service') || reqStr.includes('service') || descStr.includes('service') || ketStr.includes('service'));
      }) || sortedMatched[0] || null;
    } else {
      // Entri semprot biasa: prioritaskan SCH Air Cleaner non-service (yang sudah terurut prioritas job_history_lt & foto)
      targetJob = sortedMatched.find(j => {
        const s = String(j.status || j.status_final || '').toLowerCase();
        const cond = String(j.kondisi || j.keadaan_unit || j.unitCondition || '').toLowerCase();
        const isAcCat = (j.cat === 'aircleaner' || j.cat === 'air_cleaner' || j.cat === 'cac' || String(j.id || '').includes('-CAC-'));
        return isAcCat && s !== 'service' && !cond.includes('service');
      }) || sortedMatched[0] || null;
    }
  }

  // Fallback ke urutan kronologis atau prioritas umum jika tidak ketemu spesifik
  if (!targetJob) {
    targetJob = chronoJobs[occIndex] || sortedMatched[0] || null;
  }

  // Evaluasi final apakah tindakan ini adalah status SERVICE
  const isServiceEntry = isRawService ||
    codeUpper.includes('SERVICE') ||
    codeUpper.includes('PS') ||
    (targetJob && (
      String(targetJob.status || targetJob.status_final || '').toLowerCase() === 'service' ||
      String(targetJob.kondisi || targetJob.keadaan_unit || '').toLowerCase().includes('service')
    ));

  const jobsToSearch = targetJob ? [targetJob, ...sortedMatched.filter(j => j !== targetJob)] : sortedMatched;
  let foundPhotos = [];

  if (isServiceEntry) {
    // ATURAN PENGGUNA: Ketika oilman mengisi air cleaner dan unit tersebut service, tidak ada di formnya memasukan foto.
    // DILARANG KERAS mengambil atau menampilkan foto (termasuk dari job greasing / washing)!
    foundPhotos = [];
    try {
      safeStorage.removeItem('SE_AC_CLEAN_PHOTOS_' + noLambung + '_' + cleanIdx);
    } catch (e) { }
  } else {
    // HANYA untuk pengerjaan normal Air Cleaner yang bukan SERVICE:
    if (jobsToSearch.length > 0) {
      // 1. Ekstrak keterangan oilman yang bersih
      for (const j of jobsToSearch) {
        const rawKet = (j.serviceNotes && j.serviceNotes !== '-')
          ? j.serviceNotes
          : ((j.keterangan && j.keterangan !== '-') ? j.keterangan : (j.deskripsi || ''));
        if (rawKet && !rawKet.startsWith('PHOTOS_ATTACHED') && !rawKet.startsWith('PHOTOS:')) {
          const cleanKet = rawKet
            .replace(/^\[(SERVICE|BREAKDOWN|PARKIR|NON_ACH|ACH)\]:\s*/i, '')
            .replace(/\bPS\s*1000\b/gi, '')
            .replace(/\s*\(?PS\s*\d*\)?/gi, '')
            .trim();
          if (cleanKet && cleanKet !== '-') {
            oilmanNotes = cleanKet;
            break;
          }
        }
      }

      // 2. Ekstrak nama personil yang bertugas
      for (const j of jobsToSearch) {
        const mps = [j.mp1, j.mp2].filter(m => m && m !== '-' && m !== '');
        if (mps.length > 0) {
          oilmanName = mps.join(' & ');
          break;
        } else if (j.nama_opt && j.nama_opt !== '-') {
          oilmanName = j.nama_opt;
          break;
        } else if (j.opt && j.opt !== '-') {
          oilmanName = j.opt;
          break;
        } else if (j.opt_name && j.opt_name !== '-') {
          oilmanName = j.opt_name;
          break;
        }
      }

      // 3. Kumpulkan bukti foto pengerjaan HANYA dari job SCH Air Cleaner yang sah
      for (const j of jobsToSearch) {
        const jId = String(j.id || j.job_id || '');
        const isAc = (j.cat === 'aircleaner' || j.cat === 'air_cleaner' || j.cat === 'cac' || jId.includes('-CAC-'));
        if (!isAc) continue; // Jangan pernah ambil foto dari job greasing / washing!

        if (Array.isArray(j.fotos) && j.fotos.length > 0) {
          const valid = j.fotos.filter(p => p && typeof p === 'string' && p.trim() !== '');
          if (valid.length > 0) foundPhotos.push(...valid);
        }
        if (j.snapshot_data?.fotos && Array.isArray(j.snapshot_data.fotos) && j.snapshot_data.fotos.length > 0) {
          const valid = j.snapshot_data.fotos.filter(p => p && typeof p === 'string' && p.trim() !== '');
          if (valid.length > 0) foundPhotos.push(...valid);
        }
        if (jId) {
          try {
            const sf = safeStorage.getItem('SE_JOB_FOTOS_' + jId);
            if (sf) {
              const parsed = JSON.parse(sf);
              if (Array.isArray(parsed) && parsed.length > 0) {
                const valid = parsed.filter(p => p && typeof p === 'string' && p.trim() !== '');
                if (valid.length > 0) foundPhotos.push(...valid);
              }
            }
          } catch (e) { }
        }
      }
    }

    // 4. Kumpulkan juga dari entri clean itu sendiri jika ada payload #PHOTOS# atau objek
    if (typeof rawClean === 'string' && rawClean.includes('#PHOTOS#')) {
      try {
        const p = JSON.parse(rawClean.split('#PHOTOS#')[1]);
        if (Array.isArray(p)) foundPhotos.push(...p);
      } catch (e) { }
    } else if (typeof rawClean === 'object' && rawClean !== null) {
      if (Array.isArray(rawClean.fotos)) foundPhotos.push(...rawClean.fotos);
      if (Array.isArray(rawClean.photos)) foundPhotos.push(...rawClean.photos);
    }

    // 5. Kumpulkan dari cache lokal khusus Clean Air Cleaner
    try {
      const savedAc = safeStorage.getItem('SE_AC_CLEAN_PHOTOS_' + noLambung + '_' + cleanIdx);
      if (savedAc) {
        const p = JSON.parse(savedAc);
        if (Array.isArray(p)) foundPhotos.push(...p);
      }
    } catch (e) { }

    // Bersihkan dan deduplikasi foto
    foundPhotos = Array.from(new Set(foundPhotos.filter(p => p && typeof p === 'string' && p.trim() !== '')));
  }

  // Ekstrak keterangan oilman dan personil jika isServiceEntry
  if (isServiceEntry && jobsToSearch.length > 0) {
    for (const j of jobsToSearch) {
      const rawKet = (j.serviceNotes && j.serviceNotes !== '-')
        ? j.serviceNotes
        : ((j.keterangan && j.keterangan !== '-') ? j.keterangan : (j.deskripsi || ''));
      if (rawKet && !rawKet.startsWith('PHOTOS_ATTACHED') && !rawKet.startsWith('PHOTOS:')) {
        const cleanKet = rawKet
          .replace(/^\[(SERVICE|BREAKDOWN|PARKIR|NON_ACH|ACH)\]:\s*/i, '')
          .replace(/\bPS\s*1000\b/gi, '')
          .replace(/\s*\(?PS\s*\d*\)?/gi, '')
          .trim();
        if (cleanKet && cleanKet !== '-') {
          oilmanNotes = cleanKet;
          break;
        }
      }
    }
    for (const j of jobsToSearch) {
      const mps = [j.mp1, j.mp2].filter(m => m && m !== '-' && m !== '');
      if (mps.length > 0) {
        oilmanName = mps.join(' & ');
        break;
      } else if (j.nama_opt && j.nama_opt !== '-') {
        oilmanName = j.nama_opt;
        break;
      } else if (j.opt && j.opt !== '-') {
        oilmanName = j.opt;
        break;
      } else if (j.opt_name && j.opt_name !== '-') {
        oilmanName = j.opt_name;
        break;
      }
    }
  }

  // 3. Fallback jika oilmanNotes belum didapatkan dari job: ambil dari extractedCode di dalam kurung jika merupakan catatan MP!
  if ((!oilmanNotes || oilmanNotes === '-' || oilmanNotes.startsWith('PHOTOS')) && extractedCode) {
    const cClean = extractedCode.replace(/^\[(SERVICE|BREAKDOWN|PARKIR)\]:\s*/i, '').trim();
    if (cClean !== 'SERVICE' && cClean !== 'BD' && cClean !== 'clean' && !cClean.match(/^PS\s*\d+$/i)) {
      oilmanNotes = cClean;
    }
  }

  if (!oilmanNotes || oilmanNotes === '-' || oilmanNotes.startsWith('PHOTOS_ATTACHED') || oilmanNotes.startsWith('PHOTOS:')) {
    oilmanNotes = 'Nihil / Lancar sesuai SOP';
  }

  // Isi ke modal-ac-detail (Format Identik dengan Modal Detail Menu Riwayat)
  const titleEl = document.getElementById('ac-detail-title');
  const subtitleEl = document.getElementById('ac-detail-subtitle');
  const categoryEl = document.getElementById('ac-detail-category');
  const statusBadgeEl = document.getElementById('ac-detail-status-badge');
  const dateEl = document.getElementById('ac-detail-date');
  const lokasiEl = document.getElementById('ac-detail-lokasi');
  const armadaEl = document.getElementById('ac-detail-armada');
  const optEl = document.getElementById('ac-detail-opt');
  const oilmanEl = document.getElementById('ac-detail-oilman');
  const realTglEl = document.getElementById('ac-detail-real-tgl');
  const realJamEl = document.getElementById('ac-detail-real-jam');
  const realDurasiEl = document.getElementById('ac-detail-real-durasi');
  const hmRowEl = document.getElementById('ac-detail-hm-row');
  const hmEl = document.getElementById('ac-detail-hm');
  const notesEl = document.getElementById('ac-detail-notes');
  const jobTagEl = document.getElementById('ac-detail-job-tag');

  // 1. Header ID Unik Pekerjaan
  let initialJobId = (preResolvedRecord && preResolvedRecord.jobId) ? preResolvedRecord.jobId : (targetJob ? (targetJob.id || targetJob.job_id || targetJob.no_id || targetJob.noId || '') : '');
  if (!initialJobId && targetJob) {
    initialJobId = (typeof getJobNoId === 'function') ? getJobNoId(targetJob) : '';
  }
  if (initialJobId && (initialJobId.includes('-GRS-') || initialJobId.includes('-TUO-') || initialJobId.startsWith('WT'))) {
    initialJobId = initialJobId.replace('-GRS-', '-CAC-').replace('-TUO-', '-CAC-');
  }
  if (jobTagEl) {
    if (initialJobId && initialJobId !== '-') {
      jobTagEl.textContent = '#' + initialJobId;
      jobTagEl.classList.remove('hidden');
    } else {
      const dParts = (stdActionDate || '').replace(/-/g, '');
      const ddmmyyyy = dParts.length === 8 ? `${dParts.slice(6, 8)}${dParts.slice(4, 6)}${dParts.slice(0, 4)}` : '';
      const fallbackTag = (ddmmyyyy && cleanTargetLambung)
        ? `LT-CAC-${ddmmyyyy}-1-${cleanTargetLambung}`
        : `${cleanTargetLambung}-CLEAN-${cleanIdx + 1}`;
      jobTagEl.textContent = '#' + fallbackTag;
      jobTagEl.classList.remove('hidden');
    }
  }

  // 2. Subtitle Kategori & Urutan Semprot Ke-N
  const shiftNum = targetJob ? (targetJob.shift || targetJob.shift_rencana || '1') : '1';
  const isCoal = (typeof isAirCleanerUnitCoal === 'function') ? isAirCleanerUnitCoal(noLambung, item.type) : false;
  const limitCleans = isCoal ? 3 : 6;
  const currentCleanNum = Number(cleanIdx) + 1;
  const isJobReq = targetJob && ((typeof isJobAnOrderRequest === 'function' && isJobAnOrderRequest(targetJob)) || String(targetJob.id || '').includes('-REQ-') || targetJob.cat === 'unscheduled');
  const catLabel = isJobReq ? `Job Request (${isServiceEntry ? 'Service' : 'Air Cleaner'})` : 'Clean Air Cleaner';

  if (categoryEl) {
    if (currentCleanNum > limitCleans) {
      const over = currentCleanNum - limitCleans;
      categoryEl.innerHTML = `${catLabel} &bull; Shift ${shiftNum} &bull; <span class="font-bold text-slate-700">Ke ${currentCleanNum}</span> <span class="ml-1 px-1.5 py-0.2 rounded-full bg-rose-600 text-white text-[9.5px] font-mono font-bold">+${over} Melebihi Batas</span>`;
    } else {
      categoryEl.innerHTML = `${catLabel} &bull; Shift ${shiftNum} &bull; <span class="font-semibold text-slate-700">Ke ${currentCleanNum}</span>`;
    }
  }

  // 3. Informasi Unit & Status Badge (Persis Menu Riwayat)
  if (titleEl) titleEl.textContent = noLambung || 'UNIT';
  const resolvedModel = item.unitModel || item.model || item.type || (targetJob && (targetJob.typeUnit || targetJob.type_unit)) || (typeof getUnitTypeFromMaster === 'function' ? getUnitTypeFromMaster(noLambung, 'Unit') : 'Unit');
  if (subtitleEl) subtitleEl.textContent = resolvedModel;

  if (statusBadgeEl) {
    if (isServiceEntry) {
      statusBadgeEl.innerHTML = '<span class="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-blue-100 text-blue-800 border border-blue-300">SERVICE</span>';
    } else {
      statusBadgeEl.innerHTML = '<span class="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-slate-100 text-slate-700 border border-slate-300">ACHIEVED</span>';
    }
  }

  // 4. Cek Peringatan Interval Semprot (<= 1 hari dari semprotan sebelumnya)
  const intervalInfo = (typeof getAirCleanerCleanInterval === 'function')
    ? getAirCleanerCleanInterval(item, Number(cleanIdx))
    : { isShortInterval: false, diffDays: null };
  const intervalContainer = document.getElementById('ac-detail-interval-container');
  const intervalBadge = document.getElementById('ac-detail-interval-badge');
  if (intervalContainer && intervalBadge) {
    if (intervalInfo.isShortInterval) {
      const diffD = intervalInfo.diffDays;
      const desc = (diffD === 0) ? 'Hari yang Sama (0 Hari)' : '1 Hari Saja';
      intervalBadge.textContent = `Peringatan: ${desc} dari Ke-${cleanIdx}`;
      intervalContainer.classList.remove('hidden');
    } else {
      intervalContainer.classList.add('hidden');
    }
  }

  // 5. Helper pengisi baris 2 kolom dari objek job / row
  const applyJobDetailsToModal = (jobObj) => {
    // Tanggal & Waktu
    let waktuPlan = '08:00 s/d 09:00';
    for (const j of (jobObj ? [jobObj, ...jobsToSearch] : jobsToSearch)) {
      const w = j.waktu || j.waktu_rencana;
      if (w && w !== '-') { waktuPlan = w; break; }
    }
    if (dateEl) {
      dateEl.textContent = `${actionDate || '-'} \u2022 ${waktuPlan}`;
    }

    // Lokasi & Cluster
    let locVal = '';
    let clusVal = '';
    for (const j of (jobObj ? [jobObj, ...jobsToSearch] : jobsToSearch)) {
      if (!locVal && j.lokasi && j.lokasi !== '-') locVal = j.lokasi;
      if (!clusVal && j.cluster && j.cluster !== '-') clusVal = j.cluster;
    }
    if ((!locVal || !clusVal) && Array.isArray(state.masterUnits)) {
      const mUnit = state.masterUnits.find(u => String(u.noLambung || u.lambung || '').trim().toUpperCase() === cleanTargetLambung);
      if (mUnit) {
        if (!locVal) locVal = mUnit.lokasi || mUnit.location || '-';
        if (!clusVal) clusVal = mUnit.cluster || 'Selatan';
      }
    }
    const cleanCluster = String(clusVal || 'Selatan').replace(/^KGU\s+/i, '').trim() || 'Selatan';
    if (lokasiEl) {
      lokasiEl.textContent = `${locVal || '-'} (${cleanCluster})`;
    }

    // Penugasan Armada
    let armVal = '-';
    for (const j of (jobObj ? [jobObj, ...jobsToSearch] : jobsToSearch)) {
      const arm = (typeof resolveJobArmada === 'function') ? resolveJobArmada(j) : (j.armada || j.armada_unit || j.ltUnit || j.wtUnit);
      if (arm && arm !== '-' && arm !== '') {
        armVal = String(arm).replace(/\s*\(.*?\)/g, '').trim().toUpperCase();
        break;
      }
    }
    if ((!armVal || armVal === '-') && item) {
      armVal = item.armada || item.truck || item.ltUnit || '-';
    }
    if (armadaEl) armadaEl.textContent = armVal || '-';

    // Operator Pelaksana & Manpower (MP)
    let optVal = '-';
    let mp1Val = '';
    let mp2Val = '';
    for (const j of (jobObj ? [jobObj, ...jobsToSearch] : jobsToSearch)) {
      const candOpt = j.opt || j.opt_name || j.nama_opt || j.operator || '';
      if (candOpt && candOpt !== '-' && (typeof isDummyPersonnelName !== 'function' || !isDummyPersonnelName(candOpt))) {
        optVal = candOpt;
        break;
      }
    }
    for (const j of (jobObj ? [jobObj, ...jobsToSearch] : jobsToSearch)) {
      if (j.mp1 && j.mp1 !== '-') mp1Val = j.mp1;
      if (j.mp2 && j.mp2 !== '-') mp2Val = j.mp2;
      if (mp1Val || mp2Val) break;
    }
    if ((optVal === '-' || (!mp1Val && !mp2Val)) && armVal && armVal !== '-' && typeof getPersonnelForArmada === 'function') {
      const cFallback = getPersonnelForArmada(armVal, cleanCluster, shiftNum, stdActionDate || actionDate);
      if (cFallback) {
        if (optVal === '-' && cFallback.opt && cFallback.opt !== '-') optVal = cFallback.opt;
        if (!mp1Val && cFallback.mp1 && cFallback.mp1 !== '-') mp1Val = cFallback.mp1;
        if (!mp2Val && cFallback.mp2 && cFallback.mp2 !== '-') mp2Val = cFallback.mp2;
      }
    }
    if (optEl) optEl.textContent = optVal || '-';

    const mpList = [mp1Val, mp2Val].filter(m => m && m !== '-' && m.trim() !== '');
    const mpDisplay = mpList.length > 0 ? mpList.join(', ') : (oilmanName ? oilmanName.replace(/\s*&\s*/g, ', ') : '-');
    if (oilmanEl) oilmanEl.textContent = mpDisplay || '-';

    // Realisasi Jam & Durasi
    let jStart = '';
    let jEnd = '';
    let jDur = '';
    let jExecDate = '';
    for (const j of (jobObj ? [jobObj, ...jobsToSearch] : jobsToSearch)) {
      if (!jStart && (j.jamStart || j.jam_start)) jStart = j.jamStart || j.jam_start;
      if (!jEnd && (j.jamEnd || j.jam_end)) jEnd = j.jamEnd || j.jam_end;
      if (!jDur && j.durasi) jDur = j.durasi;
      if (!jExecDate && (j.tanggalRealisasi || j.tanggal_eksekusi || j.tanggal || j.tanggal_rencana)) {
        jExecDate = j.tanggalRealisasi || j.tanggal_eksekusi || j.tanggal || j.tanggal_rencana;
      }
    }
    let execDateDisplay = actionDate || '';
    if (jExecDate) {
      const parts = String(jExecDate).split('T')[0].split('-');
      execDateDisplay = (parts.length === 3) ? `${parts[2]}/${parts[1]}/${parts[0]}` : jExecDate;
    }
    if (realTglEl) {
      realTglEl.textContent = execDateDisplay || '';
    }
    if (realJamEl) {
      if (jStart && jEnd && jStart !== '-' && jEnd !== '-') {
        realJamEl.textContent = `${jStart} s/d ${jEnd}`;
      } else if (jStart && jStart !== '-') {
        realJamEl.textContent = `${jStart} s/d -`;
      } else {
        realJamEl.textContent = '- s/d -';
      }
    }
    if (realDurasiEl) {
      let durHtml = '';
      if (jStart && jEnd && jStart !== '-' && jEnd !== '-' && typeof calculateDuration === 'function') {
        durHtml = calculateDuration(jStart, jEnd, jDur);
      } else if (jDur && typeof formatDurationBadge === 'function') {
        durHtml = formatDurationBadge(jDur);
      }
      realDurasiEl.innerHTML = (durHtml && durHtml !== '-') ? durHtml : '';
    }

    // Hour Meter (HM) jika ada
    let hmS = null;
    let hmE = null;
    for (const j of (jobObj ? [jobObj, ...jobsToSearch] : jobsToSearch)) {
      if (hmS === null && (j.hmStart ?? j.hm_start ?? j.hmStop ?? j.hm_stop)) hmS = j.hmStart ?? j.hm_start ?? j.hmStop ?? j.hm_stop;
      if (hmE === null && (j.hmEnd ?? j.hm_end ?? j.hmReady ?? j.hm_ready)) hmE = j.hmEnd ?? j.hm_end ?? j.hmReady ?? j.hm_ready;
    }
    const hasValidHm = (hmS !== null && hmS !== undefined && hmS !== '' && hmS !== '-') || (hmE !== null && hmE !== undefined && hmE !== '' && hmE !== '-');
    if (hmRowEl && hmEl) {
      if (hasValidHm) {
        hmRowEl.classList.remove('hidden');
        hmEl.textContent = `${hmS || '-'} s/d ${hmE || '-'}`;
      } else {
        hmRowEl.classList.add('hidden');
      }
    }

    // Catatan / Kendala
    if (notesEl) {
      const formattedKet = (typeof formatKendalaText === 'function') ? formatKendalaText(oilmanNotes) : oilmanNotes;
      notesEl.textContent = formattedKet || 'Nihil / Lancar sesuai SOP';
    }
  };

  applyJobDetailsToModal(targetJob);

  // Simpan konteks aksi untuk fitur delete & salin job (termasuk metadata Opsi B: isJobReq, mergedJobIds, mergedIsoDates)
  const matchedRec = Array.isArray(item.cleanRecords) ? item.cleanRecords[cleanIdx] : null;
  const effIdForCheck = String(initialJobId || targetJob?.id || matchedRec?.jobId || '').toUpperCase();
  const effCatForCheck = String(targetJob?.cat || matchedRec?.job?.cat || '').toLowerCase().trim();
  const isReqEntry = effIdForCheck.includes('-REQ-') || effCatForCheck === 'unscheduled' || (!effIdForCheck.includes('-CAC-') && Boolean(isServiceEntry));
  window.__currentAcDetailTarget = {
    noLambung: item.noLambung || noLambung,
    cleanIdx: Number(cleanIdx),
    actionDate: actionDate || '',
    stdActionDate: stdActionDate || '',
    rawClean: rawClean || '',
    jobId: initialJobId || '',
    job: targetJob || null,
    isService: isServiceEntry,
    isJobReq: isReqEntry,
    mergedJobIds: Array.isArray(matchedRec?.mergedJobIds) ? [...matchedRec.mergedJobIds] : (initialJobId ? [String(initialJobId)] : []),
    mergedIsoDates: Array.isArray(matchedRec?.mergedIsoDates) ? [...matchedRec.mergedIsoDates] : (stdActionDate ? [String(stdActionDate)] : [])
  };

  // Simpan & render foto evidence ke UI modal
  window.__currentAcDetailPhotos = foundPhotos;
  const isInitialPhotosEmpty = (foundPhotos.length === 0);
  renderAirCleanerDetailPhotosUI(foundPhotos, noLambung, cleanIdx, isInitialPhotosEmpty && Boolean(state.supabaseClient) && !isServiceEntry, isServiceEntry);

  // Jika di memori data atau foto masih belum lengkap (mis. data >14 hari & AC cache lokal), tarik 1-unit on-demand dari Supabase
  const needsAcRemoteDetail = !targetJob || (!isServiceEntry && isInitialPhotosEmpty);
  if (state.supabaseClient && needsAcRemoteDetail) {
    const fetchSupaPhotos = async () => {
      try {
        const AC_HIST_SELECT = 'id,no_lambung,type_unit,cat,job_type,tanggal_rencana,shift_rencana,waktu_rencana,cluster,lokasi,armada_unit,opt_name,mp1,mp2,tanggal_eksekusi,jam_start,jam_end,durasi,hm_start,hm_end,hm_stop,hm_ready,status_final,keterangan,fotos,created_at';
        let q = state.supabaseClient
          .from('job_history_lt')
          .select(AC_HIST_SELECT)
          .ilike('no_lambung', `%${cleanTargetLambung}%`)
          .or('cat.eq.aircleaner,cat.eq.cac,cat.eq.air_cleaner,cat.eq.unscheduled,id.ilike.%CAC%,id.ilike.%REQ%');

        if (stdActionDate) {
          q = q.or(`tanggal_eksekusi.eq.${stdActionDate},tanggal_rencana.eq.${stdActionDate}`);
        }

        let res = await q.order('created_at', { ascending: false }).limit(25);

        if ((!res.data || res.data.length === 0) && stdActionDate) {
          res = await state.supabaseClient
            .from('job_history_lt')
            .select(AC_HIST_SELECT)
            .ilike('no_lambung', `%${cleanTargetLambung}%`)
            .or('cat.eq.aircleaner,cat.eq.cac,cat.eq.air_cleaner,cat.eq.unscheduled,id.ilike.%CAC%,id.ilike.%REQ%')
            .order('created_at', { ascending: false })
            .limit(50);
        }

        // Simpan ke cache RAM airCleanerJobCache agar klik tanggal lain pada unit ini instan
        if (Array.isArray(res.data) && res.data.length > 0 && cleanTargetLambung) {
          if (!state.airCleanerJobCache) state.airCleanerJobCache = new Map();
          const existingArr = state.airCleanerJobCache.get(cleanTargetLambung) || [];
          const byId = new Map(existingArr.map(r => [String(r.id || r.job_id || ''), r]));
          res.data.forEach(r => {
            const rid = String(r.id || r.job_id || '');
            if (rid) byId.set(rid, r);
          });
          state.airCleanerJobCache.set(cleanTargetLambung, Array.from(byId.values()));
        }

        const activeCtx = window.__currentAcDetailTarget;
        if (!activeCtx || String(activeCtx.noLambung || '') !== String(item.noLambung || noLambung) || Number(activeCtx.cleanIdx) !== Number(cleanIdx)) {
          return;
        }

        let matchedHistoryRow = null;
        if (Array.isArray(res.data) && res.data.length > 0) {
          for (const row of res.data) {
            const rowId = String(row.id || '');
            if (rowId.includes('-GRS-') || rowId.includes('-TUO-') || rowId.startsWith('WT') || ['small', 'big', 'topup', 'top_up', 'coal', 'rom', 'non_coal'].includes(row.cat)) {
              continue;
            }

            const rDates = [
              normalizeDateToStandard(row.tanggal_eksekusi),
              normalizeDateToStandard(row.tanggal_rencana),
              normalizeDateToStandard(row.tanggal)
            ].filter(Boolean);

            const isDateMatched = (stdActionDate && rDates.includes(stdActionDate)) ||
              (actionDate && rDates.some(d => d.includes(actionDate))) ||
              (rDates.length > 0 && res.data.length === 1);

            if (isDateMatched) {
              matchedHistoryRow = row;
              if (row.id && jobTagEl && (rowId.includes('-CAC-') || rowId.includes('-REQ-') || row.cat === 'aircleaner')) {
                jobTagEl.textContent = '#' + row.id;
                jobTagEl.classList.remove('hidden');
                if (window.__currentAcDetailTarget) {
                  window.__currentAcDetailTarget.jobId = row.id;
                  window.__currentAcDetailTarget.job = row;
                  window.__currentAcDetailTarget.isJobReq = rowId.includes('-REQ-') || String(row.cat || '').toLowerCase().trim() === 'unscheduled';
                  if (!Array.isArray(window.__currentAcDetailTarget.mergedJobIds)) window.__currentAcDetailTarget.mergedJobIds = [];
                  if (!window.__currentAcDetailTarget.mergedJobIds.includes(String(row.id))) {
                    window.__currentAcDetailTarget.mergedJobIds.push(String(row.id));
                  }
                }
              }
              if (row.keterangan && row.keterangan !== '-') {
                const cleanKet = String(row.keterangan || '')
                  .replace(/^\[(SERVICE|BREAKDOWN|PARKIR|NON_ACH|ACH)\]:\s*/i, '')
                  .replace(/\bPS\s*1000\b/gi, '')
                  .replace(/\s*\(?PS\s*\d*\)?/gi, '')
                  .trim();
                if (cleanKet && cleanKet !== '-') {
                  oilmanNotes = cleanKet;
                }
              }
              applyJobDetailsToModal(row);

              if (!isServiceEntry) {
                const snapPhotos = Array.isArray(row.fotos) ? row.fotos : [];
                const valid = snapPhotos.filter(p => p && typeof p === 'string' && p.trim() !== '');
                if (valid.length > 0) {
                  const combined = Array.from(new Set([...(window.__currentAcDetailPhotos || []), ...valid]));
                  window.__currentAcDetailPhotos = combined;
                  renderAirCleanerDetailPhotosUI(combined, noLambung, cleanIdx, false, false);
                  if (row.id) {
                    try {
                      safeStorage.setItem('SE_JOB_FOTOS_' + row.id, JSON.stringify(valid));
                      const cleanBase = String(row.id).replace(/-\d{4}$/, '');
                      if (cleanBase !== row.id) safeStorage.setItem('SE_JOB_FOTOS_' + cleanBase, JSON.stringify(valid));
                    } catch (e) { }
                    if (Array.isArray(state.jobHistory)) {
                      state.jobHistory.forEach(h => {
                        const hId = String(h.id || h.job_id || '');
                        if (hId === String(row.id) || hId.startsWith(row.id.replace(/-\d{4}$/, ''))) {
                          h.fotos = valid;
                        }
                      });
                    }
                  }
                  try { safeStorage.setItem('SE_AC_CLEAN_PHOTOS_' + noLambung + '_' + cleanIdx, JSON.stringify(combined)); } catch (e) { }
                  break;
                }
              } else {
                break;
              }
            }
          }
        }

        if (!isServiceEntry && (!matchedHistoryRow || !Array.isArray(window.__currentAcDetailPhotos) || window.__currentAcDetailPhotos.length === 0)) {
          renderAirCleanerDetailPhotosUI(window.__currentAcDetailPhotos || [], noLambung, cleanIdx, false, false);
        }
      } catch (supaErr) {
        console.warn('[Supabase Air Cleaner Photo Fetch Warn]', supaErr);
        if (!isServiceEntry) {
          renderAirCleanerDetailPhotosUI(window.__currentAcDetailPhotos || [], noLambung, cleanIdx, false, false);
        }
      }
    };
    fetchSupaPhotos();
  }

  // Tampilkan tombol Hapus HANYA untuk role Admin (Aturan Pengguna)
  const btnDelete = document.getElementById('btn-delete-ac-entry');
  if (btnDelete) {
    if (state.currentUser?.role === 'admin') {
      btnDelete.classList.remove('hidden');
    } else {
      btnDelete.classList.add('hidden');
    }
  }

  toggleModal('modal-ac-detail', true);
}
window.showAirCleanerActionDetail = showAirCleanerActionDetail;

function copyAirCleanerDetailReport() {
  const target = window.__currentAcDetailTarget || {};
  const jobId = target.jobId;
  if (jobId && typeof findJobById === 'function' && findJobById(jobId)) {
    state.currentDetailJobId = jobId;
    if (typeof copyJobDetailReport === 'function') {
      copyJobDetailReport();
      return;
    }
  }
  const kodeUnit = document.getElementById('ac-detail-title')?.textContent?.trim() || target.noLambung || '-';
  const deskripsi = target.isService ? 'Service / Maintenance' : 'Clean Air Cleaner';
  const hmVal = document.getElementById('ac-detail-hm-row')?.classList.contains('hidden')
    ? '-'
    : (document.getElementById('ac-detail-hm')?.textContent?.trim() || '-');
  const jamVal = document.getElementById('ac-detail-real-jam')?.textContent?.trim() || '-';
  const statusStr = target.isService ? 'SERVICE' : 'ACH';
  const armada = document.getElementById('ac-detail-armada')?.textContent?.trim() || '-';
  const operator = document.getElementById('ac-detail-opt')?.textContent?.trim() || '-';
  const mpRaw = document.getElementById('ac-detail-oilman')?.textContent?.trim() || '-';
  const teamMps = mpRaw.replace(/,\s*/g, ' & ');
  const keterangan = document.getElementById('ac-detail-notes')?.textContent?.trim() || '-';

  const textToCopy = `*PELAPORAN JOB*\nKode Unit : ${kodeUnit}\nDeskripsi : ${deskripsi}\nHm Start & Finish : ${hmVal}\nJam Start & Finish : ${jamVal}\nStatus : ${statusStr}\nArmada : ${armada}\nOperator : ${operator}\nMp 1 & 2 : ${teamMps}\nKeterangan : ${keterangan}`;
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(textToCopy).then(() => {
      if (typeof showToast === 'function') showToast('Format laporan berhasil disalin ke clipboard!', 'success');
    }).catch(() => {
      if (typeof fallbackCopyText === 'function') fallbackCopyText(textToCopy);
    });
  } else if (typeof fallbackCopyText === 'function') {
    fallbackCopyText(textToCopy);
  }
}
window.copyAirCleanerDetailReport = copyAirCleanerDetailReport;

function renderAirCleanerDetailPhotosUI(photos, noLambung, cleanIdx, isLoading = false, isService = false) {
  const photoContainer = document.getElementById('ac-detail-photo-container');
  const photoGrid = document.getElementById('ac-detail-photos');
  const photoCount = document.getElementById('ac-detail-photo-count');
  const photoEmpty = document.getElementById('ac-detail-photo-empty');
  if (!photoContainer || !photoGrid) return;

  const isAdmin = (state.currentUser?.role === 'admin');

  // 1. KONDISI KHUSUS UNIT SERVICE: Sesuai tampilan menu Riwayat, sembunyikan bagian foto eviden untuk status SERVICE
  if (isService) {
    photoContainer.classList.add('hidden');
    photoGrid.innerHTML = '';
    photoGrid.classList.add('hidden');
    if (photoEmpty) photoEmpty.classList.add('hidden');
    return;
  }

  photoContainer.classList.remove('hidden');

  // 2. TAMPILAN SHIMMER SKELETON LAZY LOADING JIKA SEDANG MENGHUBUNGKAN FOTO SUPABASE
  if (isLoading) {
    if (photoCount) photoCount.classList.add('hidden');
    if (photoEmpty) photoEmpty.classList.add('hidden');
    photoGrid.classList.remove('hidden');
    photoGrid.innerHTML = `
      <div class="col-span-full py-1 grid grid-cols-2 gap-2 animate-pulse select-none">
        <div class="h-28 sm:h-32 rounded-xl bg-slate-200"></div>
        <div class="h-28 sm:h-32 rounded-xl bg-slate-200"></div>
      </div>
    `;
    return;
  }

  // 3. TAMPILAN FOTO EVIDEN AIR CLEANER (IDENTIK DENGAN DETAIL MENU RIWAYAT)
  if (Array.isArray(photos) && photos.length > 0) {
    if (photoCount) photoCount.classList.add('hidden');
    if (photoEmpty) photoEmpty.classList.add('hidden');
    photoGrid.classList.remove('hidden');
    photoGrid.innerHTML = photos.map((src, i) => {
      const label = `Foto ${i + 1}`;
      const directImgSrc = (typeof formatDriveImageUrl === 'function') ? formatDriveImageUrl(src) : src;
      const deleteBtnHtml = isAdmin ? `
        <button type="button" onclick="event.stopPropagation(); deleteAirCleanerDetailPhoto(${i})"
          class="absolute top-1.5 right-1.5 p-1 rounded-md bg-black/60 hover:bg-rose-600 text-white/90 hover:text-white transition shadow-sm cursor-pointer z-10"
          title="Hapus foto ini (Hanya Admin)">
          <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
          </svg>
        </button>
      ` : '';

      return `
        <div class="group relative rounded-xl overflow-hidden border border-slate-200 bg-slate-100 shadow-xs hover:shadow-md transition duration-150 select-none transform-gpu">
          <div onclick="if(typeof openPhotoPreview==='function'){openPhotoPreview(window.__currentAcDetailPhotos, 'Foto Clean Air Cleaner - ${noLambung}', ${i}, '')}"
            class="h-28 sm:h-32 w-full overflow-hidden bg-slate-100 flex items-center justify-center cursor-pointer relative">
            <div class="absolute inset-0 bg-slate-200 animate-pulse"></div>
            <img src="${directImgSrc}" alt="${label}" class="w-full h-full object-cover group-hover:scale-105 transition-all duration-300 opacity-0" loading="lazy" onload="this.classList.remove('opacity-0'); this.previousElementSibling?.remove();" onerror="this.onerror=null;this.parentElement.innerHTML='<div class=\\'text-slate-400 text-xs p-3 text-center\\'>Gagal memuat foto</div>';">
          </div>
          <div onclick="if(typeof openPhotoPreview==='function'){openPhotoPreview(window.__currentAcDetailPhotos, 'Foto Clean Air Cleaner - ${noLambung}', ${i}, '')}"
            class="pointer-events-none select-none absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 flex flex-col items-center justify-center transition-opacity duration-150 p-1.5 text-center">
            <svg class="w-5 h-5 text-white mb-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0zM10 7v3m0 0v3m0-3h3m-3 0H7"></path>
            </svg>
            <span class="text-[9px] text-white font-bold leading-tight">Klik Perbesar Foto</span>
          </div>
          ${deleteBtnHtml}
          <div class="absolute bottom-0 inset-x-0 bg-slate-950/80 backdrop-blur-xs py-0.5 px-2 flex items-center justify-between pointer-events-none">
            <span class="text-[9px] font-bold text-white truncate">${label}</span>
            <span class="text-[8px] font-medium text-emerald-400">Lihat Full</span>
          </div>
        </div>
      `;
    }).join('');
  } else {
    // 4. EMPTY STATE NON-SERVICE (TIDAK ADA FOTO)
    if (photoCount) photoCount.classList.add('hidden');
    photoGrid.innerHTML = '';
    photoGrid.classList.add('hidden');
    if (photoEmpty) {
      photoEmpty.classList.remove('hidden');
      photoEmpty.innerHTML = `<div class="text-[11.5px] font-medium text-slate-400 py-1">Belum ada foto eviden pengerjaan</div>`;
    }
  }
}
window.renderAirCleanerDetailPhotosUI = renderAirCleanerDetailPhotosUI;

function triggerAirCleanerPhotoInput() {
  const inp = document.getElementById('ac-detail-photo-file-input');
  if (inp) {
    inp.value = '';
    inp.click();
  }
}
window.triggerAirCleanerPhotoInput = triggerAirCleanerPhotoInput;

async function handleAirCleanerDetailPhotoUpload(event) {
  const files = Array.from(event?.target?.files || []);
  if (files.length === 0) return;
  if (!window.__currentAcDetailTarget) return;

  const { noLambung, cleanIdx, actionDate } = window.__currentAcDetailTarget;
  if (typeof showToast === 'function') {
    showToast(`Memproses ${files.length} foto eviden...`, 'info');
  }

  try {
    const compressedList = [];
    for (const file of files) {
      const b64 = await compressImageFile(file, 1024, 0.70);
      if (b64) compressedList.push(b64);
    }

    if (compressedList.length === 0) return;

    window.__currentAcDetailPhotos = window.__currentAcDetailPhotos || [];
    window.__currentAcDetailPhotos.push(...compressedList);

    // Simpan ke item airCleanerMonitor
    const item = (state.airCleanerMonitor || []).find(m => String(m.noLambung || '').trim().toUpperCase() === String(noLambung || '').trim().toUpperCase());
    if (item && Array.isArray(item.cleans) && cleanIdx >= 0 && cleanIdx < item.cleans.length) {
      const oldEntry = String(item.cleans[cleanIdx] || '');
      const dateOnly = oldEntry.split('#PHOTOS#')[0] || actionDate || (typeof getEffectiveTodayString === 'function' ? getEffectiveTodayString() : '2026-10-23');
      item.cleans[cleanIdx] = `${dateOnly}#PHOTOS#${JSON.stringify(window.__currentAcDetailPhotos)}`;
      safeStorage.setItem('SE_AC_CLEAN_PHOTOS_' + noLambung + '_' + cleanIdx, JSON.stringify(window.__currentAcDetailPhotos));
      safeStorage.setItem('SE_AIR_CLEANER', JSON.stringify(state.airCleanerMonitor));

      if (typeof syncAirCleanerToSupabase === 'function') {
        syncAirCleanerToSupabase(item);
      }
    } else {
      safeStorage.setItem('SE_AC_CLEAN_PHOTOS_' + noLambung + '_' + cleanIdx, JSON.stringify(window.__currentAcDetailPhotos));
    }

    renderAirCleanerDetailPhotosUI(window.__currentAcDetailPhotos, noLambung, cleanIdx);

    if (typeof showToast === 'function') {
      showToast(`Berhasil menambahkan ${compressedList.length} foto eviden Air Cleaner!`, 'success');
    }
  } catch (err) {
    console.error('[handleAirCleanerDetailPhotoUpload Error]', err);
    if (typeof showToast === 'function') {
      showToast('Gagal memproses foto: ' + err.message, 'error');
    }
  }
}
window.handleAirCleanerDetailPhotoUpload = handleAirCleanerDetailPhotoUpload;

function deleteAirCleanerDetailPhoto(photoIndex) {
  if (state.currentUser?.role !== 'admin') {
    if (typeof showToast === 'function') {
      showToast('Fitur hapus foto eviden hanya dapat diakses oleh Administrator.', 'warning');
    }
    return;
  }
  if (!window.__currentAcDetailPhotos || photoIndex < 0 || photoIndex >= window.__currentAcDetailPhotos.length) return;
  if (!confirm('Hapus foto eviden ini?')) return;

  window.__currentAcDetailPhotos.splice(photoIndex, 1);
  const { noLambung, cleanIdx, actionDate } = window.__currentAcDetailTarget || {};

  if (noLambung !== undefined && cleanIdx !== undefined) {
    const item = (state.airCleanerMonitor || []).find(m => String(m.noLambung || '').trim().toUpperCase() === String(noLambung || '').trim().toUpperCase());
    if (item && Array.isArray(item.cleans) && cleanIdx >= 0 && cleanIdx < item.cleans.length) {
      const oldEntry = String(item.cleans[cleanIdx] || '');
      const dateOnly = oldEntry.split('#PHOTOS#')[0] || actionDate || (typeof getEffectiveTodayString === 'function' ? getEffectiveTodayString() : '2026-10-23');
      if (window.__currentAcDetailPhotos.length > 0) {
        item.cleans[cleanIdx] = `${dateOnly}#PHOTOS#${JSON.stringify(window.__currentAcDetailPhotos)}`;
      } else {
        item.cleans[cleanIdx] = dateOnly;
      }
      safeStorage.setItem('SE_AC_CLEAN_PHOTOS_' + noLambung + '_' + cleanIdx, JSON.stringify(window.__currentAcDetailPhotos));
      safeStorage.setItem('SE_AIR_CLEANER', JSON.stringify(state.airCleanerMonitor));

      if (typeof syncAirCleanerToSupabase === 'function') {
        syncAirCleanerToSupabase(item);
      }
    }
    renderAirCleanerDetailPhotosUI(window.__currentAcDetailPhotos, noLambung, cleanIdx);
    if (typeof showToast === 'function') {
      showToast('Foto eviden berhasil dihapus.', 'info');
    }
  }
}
window.deleteAirCleanerDetailPhoto = deleteAirCleanerDetailPhoto;

async function deleteAirCleanerActionEntry() {
  // 1. Validasi Otorisasi: Fitur Hapus HANYA untuk role Admin
  if (state.currentUser?.role !== 'admin') {
    if (typeof showToast === 'function') {
      showToast('Fitur hapus riwayat Air Cleaner hanya dapat diakses oleh Administrator.', 'warning');
    }
    return;
  }

  if (!window.__currentAcDetailTarget) {
    if (typeof showToast === 'function') {
      showToast('Data rincian Air Cleaner tidak ditemukan.', 'warning');
    }
    return;
  }

  const { noLambung, cleanIdx, actionDate, stdActionDate, jobId, job, isJobReq, mergedJobIds, mergedIsoDates } = window.__currentAcDetailTarget;
  const item = (state.airCleanerMonitor || []).find(m => String(m.noLambung || '').trim().toUpperCase() === String(noLambung || '').trim().toUpperCase());
  if (!item || !Array.isArray(item.cleans) || cleanIdx < 0 || cleanIdx >= item.cleans.length) {
    if (typeof showToast === 'function') {
      showToast('Catatan riwayat Air Cleaner tidak valid atau sudah dihapus.', 'warning');
    }
    return;
  }

  const cleanUnitUpper = String(noLambung || '').trim().toUpperCase();
  const targetIsoDates = new Set();
  if (stdActionDate) targetIsoDates.add(String(stdActionDate).split('T')[0].trim());
  if (Array.isArray(mergedIsoDates)) {
    mergedIsoDates.forEach(d => { if (d) targetIsoDates.add(String(d).split('T')[0].trim()); });
  }
  if (targetIsoDates.size === 0 && actionDate && /^\d{1,2}\/\d{1,2}\/\d{4}$/.test(actionDate)) {
    const p = actionDate.split('/');
    targetIsoDates.add(`${p[2]}-${p[1].padStart(2, '0')}-${p[0].padStart(2, '0')}`);
  }

  // Kumpulkan seluruh job terkait bulatan ini (termasuk multi-job di hari sama / sesi SERVICE berurutan)
  const isCacJobMeta = (idStr, catStr) => {
    const idU = String(idStr || '').toUpperCase();
    const cL = String(catStr || '').toLowerCase().trim();
    if (idU.includes('-REQ-') || cL === 'unscheduled') return false;
    return idU.includes('-CAC-') || cL === 'aircleaner' || cL === 'air_cleaner' || cL === 'cac';
  };

  const cacJobIds = new Set();
  const reqJobIds = new Set();
  const classifyIdAndCat = (idVal, catVal) => {
    const sId = String(idVal || '').trim();
    if (!sId) return;
    if (isCacJobMeta(sId, catVal)) cacJobIds.add(sId);
    else reqJobIds.add(sId);
  };

  if (jobId) classifyIdAndCat(jobId, job?.cat);
  if (Array.isArray(mergedJobIds)) {
    mergedJobIds.forEach(mid => {
      const cachedRef = (state.airCleanerJobCache?.get(cleanUnitUpper) || []).find(x => String(x.id || x.job_id || '') === String(mid))
        || (state.jobHistory || []).find(x => String(x.id || x.job_id || '') === String(mid));
      classifyIdAndCat(mid, cachedRef?.cat);
    });
  }

  // Lengkapi dari airCleanerJobCache & state.jobHistory pada tanggal yang persis sama untuk unit ini
  const relatedPools = [
    ...(state.airCleanerJobCache?.get(cleanUnitUpper) || []),
    ...(Array.isArray(state.jobHistory) ? state.jobHistory.filter(h => String(h?.no_lambung || '').trim().toUpperCase() === cleanUnitUpper) : [])
  ];
  relatedPools.forEach(r => {
    if (!r) return;
    const rId = String(r.id || r.job_id || '').trim();
    if (!rId || rId.startsWith('WT') || rId.includes('-GRS-') || rId.includes('-TUO-')) return;
    const rDates = [
      String(r.tanggal_rencana || '').split('T')[0].trim(),
      String(r.tanggal_eksekusi || '').split('T')[0].trim(),
      String(r.tanggal || '').split('T')[0].trim()
    ].filter(Boolean);
    const matchesDate = rDates.some(d => targetIsoDates.has(d));
    if (!matchesDate) return;
    const rCat = String(r.cat || '').toLowerCase().trim();
    if (isCacJobMeta(rId, rCat)) {
      cacJobIds.add(rId);
    } else if (rId.includes('-REQ-') || rCat === 'unscheduled') {
      const sf = String(r.status_final || r.status || '').toUpperCase();
      const txt = `${r.keterangan || ''} ${r.deskripsi || ''} ${r.requestedJob || ''}`.toLowerCase();
      if (sf === 'SERVICE' || txt.includes('air cleaner') || txt.includes('service')) {
        reqJobIds.add(rId);
      }
    }
  });

  const isPureReqOrNonCac = (cacJobIds.size === 0) && (Boolean(isJobReq) || reqJobIds.size > 0 || !String(jobId || '').toUpperCase().includes('-CAC-'));
  const cleanLabel = `Ke ${cleanIdx + 1}` + (actionDate ? ` (${actionDate})` : '');
  const confirmMsg = isPureReqOrNonCac
    ? `Apakah Anda yakin ingin menghapus catatan penyemprotan ${cleanLabel} untuk unit ${noLambung} dari Monitoring Air Cleaner?\n\nData Job Request ini akan TETAP TERSIMPAN aman di menu Riwayat Selesai (hanya dikeluarkan dari hitungan Monitoring Air Cleaner), dan catatan berikutnya akan bergeser maju.`
    : `Apakah Anda yakin ingin menghapus catatan penyemprotan ${cleanLabel} untuk unit ${noLambung}?\n\nRiwayat jadwal Air Cleaner (-CAC-) ini akan dihapus permanen, dan catatan berikutnya akan otomatis bergeser maju mengisi urutan tanpa meninggalkan kolom kosong.`;
  if (!confirm(confirmMsg)) {
    return;
  }

  // Simpan snapshot rollback jika sinkronisasi ke Supabase gagal
  const prevCleans = Array.isArray(item.cleans) ? [...item.cleans] : [];
  const prevCleanRecords = Array.isArray(item.cleanRecords) ? [...item.cleanRecords] : null;
  const prevExcludedKeys = Array.isArray(item.excludedKeys) ? [...item.excludedKeys] : [];
  const prevStatus = item.status;
  const prevServiceCode = item.serviceCode;
  const prevCacheList = (state.airCleanerJobCache && state.airCleanerJobCache.has(cleanUnitUpper))
    ? [...(state.airCleanerJobCache.get(cleanUnitUpper) || [])]
    : null;

  // 2. Hapus entri dari array cleans & cleanRecords pada indeks ini
  // Dengan splice, entri berikutnya otomatis bergeser maju mengisi kekosongan sehingga berjajar rapi
  item.cleans.splice(cleanIdx, 1);
  if (Array.isArray(item.cleanRecords) && cleanIdx < item.cleanRecords.length) {
    item.cleanRecords.splice(cleanIdx, 1);
  }

  // 2b. OPSI A (Cara 2):
  // - Untuk -CAC- (Schedule Air Cleaner murni): hapus permanen dari job_history_lt & jobs_lt Supabase + memori lokal
  // - Untuk -REQ- (Job Request Service / Air Cleaner): PERTAHANKAN di job_history_lt & Riwayat Selesai,
  //   tetapi simpan penanda pengecualian (excludedKeys) ke kolom JSONB `cleans` pada tabel air_cleaner_monitoring Supabase
  //   (bebas dari batas VARCHAR(100) kolom `lokasi`) agar tidak muncul kembali saat refresh/sync!
  if (state.airCleanerJobCache && state.airCleanerJobCache.has(cleanUnitUpper)) {
    const cachedList = state.airCleanerJobCache.get(cleanUnitUpper) || [];
    state.airCleanerJobCache.set(cleanUnitUpper, cachedList.filter(j => {
      const jId = String(j.id || j.job_id || '');
      if (cacJobIds.has(jId) || reqJobIds.has(jId)) return false;
      if (jobId && jId === String(jobId)) return false;
      const jDates = [String(j.tanggal_rencana || '').split('T')[0], String(j.tanggal_eksekusi || '').split('T')[0]];
      if (jDates.some(d => d && targetIsoDates.has(d))) return false;
      return true;
    }));
  }

  let cacDeleteFailedErr = null;
  if (cacJobIds.size > 0) {
    const cacDeleteIds = new Set();
    cacJobIds.forEach(cid => {
      cacDeleteIds.add(cid);
      const base = (typeof stripHistoryTimeSuffix === 'function') ? stripHistoryTimeSuffix(cid) : cid.replace(/-([01]\d|2[0-3])[0-5]\d$/, '');
      if (base) cacDeleteIds.add(base);
    });
    const delIdArr = Array.from(cacDeleteIds);
    if (state.supabaseClient && delIdArr.length > 0) {
      try {
        const [resHistDel, resActiveDel] = await Promise.all([
          state.supabaseClient.from('job_history_lt').delete().in('id', delIdArr),
          state.supabaseClient.from('jobs_lt').delete().in('id', delIdArr)
        ]);
        if (resHistDel?.error) cacDeleteFailedErr = resHistDel.error;
        else if (resActiveDel?.error) cacDeleteFailedErr = resActiveDel.error;
      } catch (eDelJob) {
        cacDeleteFailedErr = eDelJob;
      }
    }
    if (!cacDeleteFailedErr) {
      if (Array.isArray(state.jobHistory)) {
        state.jobHistory = state.jobHistory.filter(h => !delIdArr.includes(String(h.id || '')) && !delIdArr.includes(String(h.job_id || '')));
        if (typeof safeSaveJobHistoryToStorage === 'function') safeSaveJobHistoryToStorage();
      }
      if (Array.isArray(state.lubetruckState?.jobs)) {
        state.lubetruckState.jobs = state.lubetruckState.jobs.filter(j => !delIdArr.includes(String(j.id || '')) && !delIdArr.includes(String(j.job_id || '')));
      }
      if (window.globalDataCache?.jobs) {
        delIdArr.forEach(did => window.globalDataCache.jobs.delete(did));
      }
    }
  }

  if (cacDeleteFailedErr) {
    item.cleans = prevCleans;
    if (prevCleanRecords) item.cleanRecords = prevCleanRecords;
    item.excludedKeys = prevExcludedKeys;
    item.status = prevStatus;
    item.serviceCode = prevServiceCode;
    if (prevCacheList && state.airCleanerJobCache) state.airCleanerJobCache.set(cleanUnitUpper, prevCacheList);
    if (typeof showToast === 'function') {
      showToast(`Gagal menghapus riwayat di Supabase: ${cacDeleteFailedErr.message || cacDeleteFailedErr}`, 'error');
    }
    return;
  }

  if (isPureReqOrNonCac || reqJobIds.size > 0) {
    const nextExcl = new Set(Array.isArray(item.excludedKeys) ? item.excludedKeys : []);
    reqJobIds.forEach(rid => {
      nextExcl.add('ID:' + rid);
      const base = (typeof stripHistoryTimeSuffix === 'function') ? stripHistoryTimeSuffix(rid) : rid.replace(/-([01]\d|2[0-3])[0-5]\d$/, '');
      if (base && base !== rid) nextExcl.add('ID:' + base);
    });
    targetIsoDates.forEach(isoD => {
      if (isoD) nextExcl.add('REQ_DATE:' + isoD);
    });
    item.excludedKeys = Array.from(nextExcl);
  }

  // 3. Evaluasi ulang status unit sesuai jumlah cleans terbaru:
  const isCoal = isAirCleanerUnitCoal(noLambung, item.type);
  const count = item.cleans.length;
  if (isCoal) {
    // UNIT COAL (Maks 3x):
    if (count <= 1) {
      item.status = 'Baik';
    } else if (count === 2) {
      item.status = 'Peringatan';
    } else if (count >= 3) {
      item.status = 'Di Ganti';
    }
  } else {
    // UNIT NON COAL (Maks 6x):
    if (count <= 4) {
      item.status = 'Baik';
    } else if (count === 5) {
      item.status = 'Peringatan';
    } else if (count >= 6) {
      item.status = 'Di Ganti';
    }
  }

  const stillHasService = item.cleans.some(c => /\(SERVICE|\(PS\s*\d+/i.test(String(c || '')));
  if (count === 0 || !stillHasService) {
    item.serviceCode = '';
  }

  // 4. Sinkronkan ke Supabase Cloud tabel air_cleaner_monitoring (termasuk excludedKeys di kolom JSONB cleans)
  if (state.supabaseClient && typeof syncAirCleanerToSupabase === 'function') {
    const syncRes = await syncAirCleanerToSupabase(item, { preserveRemoteExcluded: true });
    if (!syncRes || syncRes.ok === false) {
      // Rollback state lokal agar UI jujur mencerminkan kondisi Supabase
      item.cleans = prevCleans;
      if (prevCleanRecords) item.cleanRecords = prevCleanRecords;
      item.excludedKeys = prevExcludedKeys;
      item.status = prevStatus;
      item.serviceCode = prevServiceCode;
      if (prevCacheList && state.airCleanerJobCache) state.airCleanerJobCache.set(cleanUnitUpper, prevCacheList);
      if (typeof renderAirCleanerMonitorTable === 'function') {
        renderAirCleanerMonitorTable();
      }
      const errDetail = syncRes?.error?.message || 'Gagal sinkronisasi ke database Supabase.';
      if (typeof showToast === 'function') {
        showToast(`Gagal menyimpan penghapusan ke Supabase: ${errDetail}`, 'error');
      }
      return;
    }
  }

  // 5. Simpan perubahan ke safeStorage (tanpa objek job besar di cleanRecords) & reset fingerprint agar sync akurat
  try {
    const slimMonitor = (state.airCleanerMonitor || []).map(m => {
      const copy = { ...m };
      delete copy.cleanRecords;
      return copy;
    });
    safeStorage.setItem('SE_AIR_CLEANER', JSON.stringify(slimMonitor));
    safeStorage.removeItem('SE_AIR_CLEANER_FP');
  } catch (e) { }

  // 6. Re-render tabel monitoring air cleaner & tutup modal
  if (typeof renderAirCleanerMonitorTable === 'function') {
    renderAirCleanerMonitorTable();
  }
  toggleModal('modal-ac-detail', false);

  if (typeof showToast === 'function') {
    const msg = isPureReqOrNonCac
      ? `Catatan ${cleanLabel} unit ${noLambung} dikeluarkan dari Monitoring Air Cleaner (Riwayat Job Request tetap aman tersimpan)!`
      : `Catatan penyemprotan ${cleanLabel} unit ${noLambung} berhasil dihapus permanen & urutan telah disesuaikan!`;
    showToast(msg, 'success');
  }
}
window.deleteAirCleanerActionEntry = deleteAirCleanerActionEntry;

function extractCleanDateOnly(cleanVal) {
  if (!cleanVal) return null;
  let str = '';
  if (typeof cleanVal === 'object' && cleanVal !== null) {
    str = cleanVal.date || cleanVal.tanggal || '';
  } else {
    str = String(cleanVal);
  }
  str = str.split('#PHOTOS#')[0];
  str = str.replace(/\s*\(?PS\s*\d*\)?/gi, '').replace(/\s*\(?SERVICE\)?/gi, '').replace(/\s*\(?BD\)?/gi, '').trim();

  if (str.includes('/')) {
    const p = str.split('/');
    if (p.length === 3) {
      const y = parseInt((p[2].length === 2) ? ('20' + p[2]) : p[2], 10);
      const m = parseInt(p[1], 10) - 1;
      const d = parseInt(p[0], 10);
      return new Date(y, m, d);
    }
  } else if (str.includes('-')) {
    const p = str.split('-');
    if (p.length === 3) {
      if (p[0].length === 4) {
        return new Date(parseInt(p[0], 10), parseInt(p[1], 10) - 1, parseInt(p[2], 10));
      } else {
        const y = parseInt((p[2].length === 2) ? ('20' + p[2]) : p[2], 10);
        const m = parseInt(p[1], 10) - 1;
        const d = parseInt(p[0], 10);
        return new Date(y, m, d);
      }
    }
  }
  return null;
}
window.extractCleanDateOnly = extractCleanDateOnly;

function getAirCleanerCleanInterval(item, colIdx) {
  if (!item || !Array.isArray(item.cleans) || colIdx <= 0 || colIdx >= item.cleans.length) {
    return { isShortInterval: false, diffDays: null };
  }
  const currDate = extractCleanDateOnly(item.cleans[colIdx]);
  const prevDate = extractCleanDateOnly(item.cleans[colIdx - 1]);
  if (!currDate || !prevDate) {
    return { isShortInterval: false, diffDays: null };
  }
  const diffTime = currDate.getTime() - prevDate.getTime();
  const diffDays = Math.round(diffTime / (1000 * 60 * 60 * 24));
  // Interval <= 1 hari: 0 hari (hari yang sama) atau 1 hari (hari berikutnya)
  const absDiff = Math.abs(diffDays);
  const isShortInterval = (absDiff <= 1);
  return { isShortInterval, diffDays: absDiff };
}
window.getAirCleanerCleanInterval = getAirCleanerCleanInterval;

function renderCleanCell(item, colIdx, maxCleans) {
  const cVal = (item.cleans && item.cleans[colIdx]) ? item.cleans[colIdx] : null;
  if (!cVal || cVal === '-' || (typeof cVal === 'string' && cVal.trim() === '')) {
    return `<span class="text-slate-300 font-bold">-</span>`;
  }

  const isCoal = (typeof isAirCleanerUnitCoal === 'function') ? isAirCleanerUnitCoal(item.noLambung, item.type) : false;
  const limitCleans = maxCleans || (isCoal ? 3 : 6);
  const isLastCol = (colIdx === limitCleans - 1);
  const totalCleans = Array.isArray(item.cleans) ? item.cleans.length : 0;
  const overCount = (isLastCol && totalCleans > limitCleans) ? (totalCleans - limitCleans) : 0;

  // Deteksi interval semprotan: jika colIdx > 0 dan selisih hari <= 1 hari dari semprotan sebelumnya
  const { isShortInterval, diffDays } = getAirCleanerCleanInterval(item, colIdx);

  // Warna centang: KUNING AMBER jika interval <= 1 hari, HIJAU jika normal
  const bgClass = isShortInterval
    ? 'bg-amber-500 hover:bg-amber-400 text-white ring-2 ring-amber-300/80 shadow-2xs'
    : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-2xs';

  let titleText = `Ke ${colIdx + 1} - Klik untuk melihat detail pengerjaan`;
  if (isShortInterval) {
    const intervalDesc = (diffDays === 0) ? 'di hari yang sama (0 hari)' : 'interval 1 hari';
    titleText = `Ke ${colIdx + 1} - Peringatan Jangka Pendek: Disemprot ${intervalDesc} dari semprotan ke-${colIdx}! Klik untuk detail`;
  } else if (diffDays !== null) {
    titleText = `Ke ${colIdx + 1} - Disemprot interval ${diffDays} hari dari semprotan ke-${colIdx} - Klik untuk detail`;
  }

  const innerContent = `<svg class="w-3.5 h-3.5 sm:w-4 sm:h-4 stroke-[3]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"></path></svg>`;

  const mainBtn = `
    <button type="button" onclick="showAirCleanerActionDetail('${item.noLambung}', ${colIdx})"
      class="inline-flex items-center justify-center w-6 h-6 sm:w-7 sm:h-7 rounded-full ${bgClass} hover:scale-110 active:scale-95 transition-all cursor-pointer font-black text-xs font-mono shrink-0"
      title="${titleText}">
      ${innerContent}
    </button>
  `;

  if (overCount > 0) {
    const overTitle = `Melebihi batas semprot (+${overCount} kali)! Belum ada pergantian (replace) dari mekanik. Total sudah disemprot ${totalCleans} kali. Klik untuk melihat detail semprotan ke-${totalCleans}.`;
    return `
      <div class="inline-flex items-center justify-center gap-1">
        ${mainBtn}
        <button type="button" onclick="showAirCleanerActionDetail('${item.noLambung}', ${totalCleans - 1})"
          class="inline-flex items-center justify-center px-1.5 py-0.5 rounded-full bg-rose-600 hover:bg-rose-500 text-white font-mono font-black text-[10px] sm:text-[10.5px] shadow-xs hover:scale-110 active:scale-95 transition-all cursor-pointer border border-rose-300 ring-1 ring-rose-400/40 animate-pulse whitespace-nowrap"
          title="${overTitle}">
          +${overCount}
        </button>
      </div>
    `;
  }

  return mainBtn;
}
window.renderCleanCell = renderCleanCell;

function handleAirCleanerSearchInput() {
  state.acReplacePage = 1;
  if (state.airCleanerCategoryTab === 'replace') {
    if (typeof renderAirCleanerReplacementsTable === 'function') {
      renderAirCleanerReplacementsTable();
    }
  } else {
    if (typeof renderAirCleanerMonitorTable === 'function') {
      renderAirCleanerMonitorTable();
    }
  }
}
window.handleAirCleanerSearchInput = handleAirCleanerSearchInput;

function renderAirCleanerMonitorTable() {
  // Jika saat ini subtab yang aktif adalah 'replace', alihkan proses filter dan render ke tabel replace
  if (state.airCleanerCategoryTab === 'replace') {
    if (typeof renderAirCleanerReplacementsTable === 'function') {
      renderAirCleanerReplacementsTable();
    }
    return;
  }

  const tbody = document.getElementById('aircleaner-monitor-tbody');
  if (!tbody) return;

  // LAZY LOADING ON-DEMAND UNTUK MONITORING AIR CLEANER
  if ((!Array.isArray(state.airCleanerMonitor) || state.airCleanerMonitor.length === 0) && state.supabaseClient) {
    showTableLazyLoading(tbody, 'Memuat data monitoring filter Air Cleaner dari Supabase...', 'teal');
    if (!state._acLoading || (Date.now() - state._acLoading > 5000)) {
      state._acLoading = Date.now();
      Promise.allSettled([
        typeof loadAirCleanerFromSupabase === 'function' ? loadAirCleanerFromSupabase(false) : Promise.resolve(),
        typeof loadAirCleanerReplacementsFromSupabase === 'function' ? loadAirCleanerReplacementsFromSupabase(false) : Promise.resolve()
      ]).then(() => {
        state._acLoading = null;
        window._hasLoadedAirCleaner = true;
        if (state.activeTab === 'air-cleaner-monitor') renderAirCleanerMonitorTable();
      }).catch(() => {
        state._acLoading = null;
      });
    }
    return;
  }

  // Kontrol visibilitas tombol & Kolom Aksi Replace: Hanya untuk Admin dan Tim Track (dihilangkan untuk oilman & basecontrol)
  const canReplace = (state.currentUser?.role === 'admin' || state.currentUser?.role === 'track');
  const isAdmin = (state.currentUser?.role === 'admin');

  const btnResetAc = document.getElementById('btn-reset-aircleaner');
  if (btnResetAc) {
    btnResetAc.classList.add('hidden');
  }

  const thAction = document.getElementById('th-aircleaner-action');
  if (thAction) {
    if (canReplace) thAction.classList.remove('hidden');
    else thAction.classList.add('hidden');
  }

  // Update opsi tipe unit
  updateAirCleanerTypeOptions();

  const selectedCluster = (typeof getEffectiveFilterValue === 'function')
    ? getEffectiveFilterValue('aircleaner', 'filter-aircleaner-cluster', 'ALL')
    : (document.getElementById('filter-aircleaner-cluster')?.value || 'ALL');
  const selectedType = (typeof getEffectiveFilterValue === 'function')
    ? getEffectiveFilterValue('aircleaner', 'filter-aircleaner-type', 'ALL')
    : (document.getElementById('filter-aircleaner-type')?.value || 'ALL');
  const searchVal = (document.getElementById('search-aircleaner-input')?.value || '').toLowerCase().trim();
  let rawList = state.airCleanerMonitor || [];

  // SINKRONISASI OTOMATIS: Unit yang sudah di-replace oleh Tim Track / Admin otomatis ter-reset siklusnya
  const lastRepMap = new Map();
  (state.airCleanerReplacements || []).forEach(rep => {
    const u = String(rep.no_lambung || rep.noLambung || '').trim().toUpperCase();
    if (!u) return;
    const d = String(rep.tanggal || (rep.created_at ? rep.created_at.slice(0, 10) : '')).trim();
    const j = String(rep.jam || '00:00').trim();
    const ts = rep.created_at ? new Date(rep.created_at).getTime() : new Date((d || '') + 'T' + (j || '00:00') + ':00').getTime();
    if (!lastRepMap.has(u) || ts > lastRepMap.get(u).timestamp) {
      lastRepMap.set(u, { dateStr: d, jamStr: j, timestamp: ts, rep: rep });
    }
  });

  rawList.forEach(item => {
    if (Array.isArray(item.cleans) && typeof isAcExcludedMarker === 'function' && item.cleans.some(c => isAcExcludedMarker(c))) {
      const extracted = (typeof extractAcExcludedKeys === 'function') ? extractAcExcludedKeys(item.cleans) : [];
      if (extracted.length > 0) {
        item.excludedKeys = Array.from(new Set([...(Array.isArray(item.excludedKeys) ? item.excludedKeys : []), ...extracted]));
      }
      item.cleans = (typeof stripAcExcludedFromCleans === 'function') ? stripAcExcludedFromCleans(item.cleans) : item.cleans;
    }
    const u = String(item.noLambung || '').trim().toUpperCase();
    if (lastRepMap.has(u)) {
      const repInfo = lastRepMap.get(u);
      item.lastEvidenceUrl = repInfo.rep.evidence_url || repInfo.rep.evidenceUrl || item.lastEvidenceUrl || '';
      item.lastReplacedAt = repInfo.dateStr;
      item.lastReplacedBy = repInfo.rep.pic || '';

      // Filter cleans: Hanya pertahankan semprotan yang terjadi SETELAH tanggal pergantian
      if (Array.isArray(item.cleans) && item.cleans.length > 0) {
        item.cleans = item.cleans.filter(c => {
          const cDateMatch = String(c).match(/(\d{2})\/(\d{2})\/(\d{4})/);
          if (!cDateMatch) return false;
          const cleanDateIso = cDateMatch[3] + '-' + cDateMatch[2] + '-' + cDateMatch[1];
          return cleanDateIso > repInfo.dateStr;
        });
      }

      // Jika semprotan sebelum pergantian sudah dibersihkan, siklus kembali ke 0 & status Baik
      if (!Array.isArray(item.cleans) || item.cleans.length === 0) {
        item.cleans = [];
        item.status = 'Baik';
        item.serviceCode = '';
      }
    } else if (window._hasLoadedAcReplacements) {
      // UNIT TIDAK MEMILIKI CATATAN REPLACE AKTIF DI state.airCleanerReplacements (hanya bersihkan bila data replacement sudah termuat):
      // Bersihkan sisa field replace agar tidak menimbulkan tampilan "Terakhir Ganti" palsu!
      item.lastEvidenceUrl = null;
      item.evidence_url = null;
      item.lastReplacedAt = null;
      item.lastReplacedBy = null;
      item.lastReplaceNotes = null;
      item.replaceNotes = null;
    }

    // Normalisasi status dinamis berdasarkan kategori aktual (Coal khusus Exca 3x vs Non-Coal 6x)
    const itemIsCoal = isAirCleanerUnitCoal(item.noLambung, item.type);
    const itemCleanLen = Array.isArray(item.cleans) ? item.cleans.length : 0;
    if (itemIsCoal) {
      item.status = (itemCleanLen >= 3) ? 'Di Ganti' : (itemCleanLen === 2 ? 'Peringatan' : 'Baik');
    } else {
      item.status = (itemCleanLen >= 6) ? 'Di Ganti' : (itemCleanLen === 5 ? 'Peringatan' : 'Baik');
    }
  });

  // Filter KHUSUS: HANYA tampilkan unit PC/Exca PPA & Dozer PPA yang eligible & BUKAN dari Kluster ROM Area
  let allowedBaseList = rawList.filter(m => isEligibleAirCleanerUnit(m.noLambung, m));

  // Terapkan filter kluster (3 Kluster: Selatan, Tengah, Utara tanpa ROM Area) sebelum menghitung badge & tabel
  if (selectedCluster !== 'ALL') {
    allowedBaseList = allowedBaseList.filter(m => getAirCleanerUnitCluster(m.noLambung, m) === selectedCluster);
  }

  // Hitung total unit NON COAL dan COAL untuk update badge counter di tab sub-menu
  const totalNonCoal = allowedBaseList.filter(m => !isAirCleanerUnitCoal(m.noLambung, m.type)).length;
  const totalCoal = allowedBaseList.filter(m => isAirCleanerUnitCoal(m.noLambung, m.type)).length;

  const badgeNonCoal = document.getElementById('badge-ac-count-noncoal');
  const badgeCoal = document.getElementById('badge-ac-count-coal');
  if (badgeNonCoal) badgeNonCoal.textContent = `${totalNonCoal} Unit`;
  if (badgeCoal) badgeCoal.textContent = `${totalCoal} Unit`;

  // Deteksi Sub-Menu Tab yang aktif: 'coal' (3x) atau 'non_coal' (6x)
  const currentTab = state.airCleanerCategoryTab || 'non_coal';
  const isTabCoal = (currentTab === 'coal');

  // Update visual tombol sub-menu tab & keterangan aturan
  const btnTabNonCoal = document.getElementById('btn-ac-sub-noncoal');
  const btnTabCoal = document.getElementById('btn-ac-sub-coal');
  const ruleDescEl = document.getElementById('ac-tab-rule-desc');
  const tableTheadEl = document.getElementById('ac-table-thead');

  if (btnTabNonCoal && btnTabCoal) {
    if (isTabCoal) {
      btnTabNonCoal.className = 'px-3.5 py-1.5 rounded-xl text-xs font-bold transition bg-slate-100 text-slate-600 hover:bg-slate-200 cursor-pointer flex items-center gap-2 outline-none focus:outline-none';
      btnTabCoal.className = 'px-3.5 py-1.5 rounded-xl text-xs font-bold transition bg-brand-200 text-brand-800 shadow-2xs cursor-pointer flex items-center gap-2 outline-none focus:outline-none';
    } else {
      btnTabNonCoal.className = 'px-3.5 py-1.5 rounded-xl text-xs font-bold transition bg-brand-200 text-brand-800 shadow-2xs cursor-pointer flex items-center gap-2 outline-none focus:outline-none';
      btnTabCoal.className = 'px-3.5 py-1.5 rounded-xl text-xs font-bold transition bg-slate-100 text-slate-600 hover:bg-slate-200 cursor-pointer flex items-center gap-2 outline-none focus:outline-none';
    }
  }

  if (badgeNonCoal && badgeCoal) {
    if (isTabCoal) {
      badgeNonCoal.className = 'px-2 py-0.5 rounded-full text-[10px] font-black bg-slate-200 text-slate-700 font-mono';
      badgeCoal.className = 'px-2 py-0.5 rounded-full text-[10px] font-black bg-white/70 text-brand-900 font-mono';
    } else {
      badgeNonCoal.className = 'px-2 py-0.5 rounded-full text-[10px] font-black bg-white/70 text-brand-900 font-mono';
      badgeCoal.className = 'px-2 py-0.5 rounded-full text-[10px] font-black bg-slate-200 text-slate-700 font-mono';
    }
  }

  if (ruleDescEl) {
    ruleDescEl.innerHTML = '';
    ruleDescEl.className = 'hidden';
  }

  // Atur visibilitas kolom KE 4, KE 5, KE 6 di header tabel
  const thKe4 = document.getElementById('th-ac-ke4');
  const thKe5 = document.getElementById('th-ac-ke5');
  const thKe6 = document.getElementById('th-ac-ke6');

  if (isTabCoal) {
    if (thKe4) thKe4.classList.add('hidden');
    if (thKe5) thKe5.classList.add('hidden');
    if (thKe6) thKe6.classList.add('hidden');
    if (tableTheadEl) {
      tableTheadEl.className = 'bg-gradient-to-r from-amber-700 to-amber-900 text-white uppercase text-[10.5px] md:text-[11px] tracking-wider font-extrabold transition-colors duration-300';
    }
  } else {
    if (thKe4) thKe4.classList.remove('hidden');
    if (thKe5) thKe5.classList.remove('hidden');
    if (thKe6) thKe6.classList.remove('hidden');
    if (tableTheadEl) {
      tableTheadEl.className = 'bg-gradient-to-r from-emerald-700 to-teal-800 text-white uppercase text-[10.5px] md:text-[11px] tracking-wider font-extrabold transition-colors duration-300';
    }
  }

  // Filter daftar unit sesuai Tab Menu Aktif (NON COAL vs COAL)
  let list = allowedBaseList.filter(m => {
    const isCoal = isAirCleanerUnitCoal(m.noLambung, m.type);
    return isTabCoal ? isCoal : !isCoal;
  });

  // Filter berdasarkan tipe unit yang dipilih di dropdown
  if (selectedType !== 'ALL') {
    const selKey = normalizeAirCleanerTypeKey(selectedType);
    list = list.filter(m => {
      const mType = (m.type || (typeof getUnitTypeFromMaster === 'function' ? getUnitTypeFromMaster(m.noLambung, 'Unit') : '')).trim();
      return (mType === selectedType) || (normalizeAirCleanerTypeKey(mType) === selKey);
    });
  }

  if (searchVal) {
    list = list.filter(m =>
      (m.noLambung && m.noLambung.toLowerCase().includes(searchVal)) ||
      (m.type && m.type.toLowerCase().includes(searchVal))
    );
  }

  // PENGURUTAN PRIORITAS:
  // Yang paling atas adalah yang PALING MENDEKATI pergantian air cleanernya
  list.sort((a, b) => {
    const scoreA = getAirCleanerUrgencyScore(a);
    const scoreB = getAirCleanerUrgencyScore(b);
    if (scoreB !== scoreA) {
      return scoreB - scoreA;
    }
    return (a.noLambung || '').localeCompare(b.noLambung || '', undefined, { numeric: true });
  });

  tbody.innerHTML = '';
  const totalColSpan = isTabCoal ? (canReplace ? 7 : 6) : (canReplace ? 10 : 9);
  if (list.length === 0) {
    const emptyTabLabel = isTabCoal ? 'unit COAL (3x Semprot)' : 'unit NON COAL (6x Semprot)';
    tbody.innerHTML = `<tr><td colspan="${totalColSpan}" class="py-8 text-center text-slate-400 italic text-[11.5px]">Tidak ada data monitoring untuk ${emptyTabLabel}</td></tr>`;
    return;
  }

  // PROGRESSIVE CHUNK RENDERING:
  // Render 35 baris pertama seketika, dan sisa baris di-append bertahap via requestAnimationFrame
  const CHUNK_SIZE = 35;

  const buildItemRow = (item, idx) => {
    if (item.serviceCode && item.serviceCode.toLowerCase().includes('1000')) {
      item.serviceCode = '';
    }
    if (Array.isArray(item.cleans)) {
      item.cleans = item.cleans.map(c => {
        if (typeof c === 'string') {
          return c.replace(/\s*\(?PS\s*1000\)?/gi, '').trim();
        }
        return c;
      });
    }

    const cleanCount = Array.isArray(item.cleans) ? item.cleans.length : 0;
    const u = String(item.noLambung || '').trim().toUpperCase();
    let lastDateDisplay = '';
    const hasValidReplace = Boolean(typeof lastRepMap !== 'undefined' && lastRepMap && lastRepMap.has(u));
    const repInfo = hasValidReplace ? lastRepMap.get(u) : null;
    const repObj = repInfo ? repInfo.rep : null;
    const evPhotoUrl = repObj ? (repObj.evidence_url || repObj.evidenceUrl || '') : '';
    const rawLastDate = repInfo ? (repInfo.dateStr || '') : '';
    if (rawLastDate) {
      const datePart = String(rawLastDate).split('T')[0];
      if (datePart.includes('-')) {
        const dp = datePart.split('-');
        if (dp.length === 3) lastDateDisplay = `${dp[2]}/${dp[1]}/${dp[0]}`;
        else lastDateDisplay = datePart;
      } else {
        lastDateDisplay = datePart;
      }
    }
    let statusBadge = '';

    if (isTabCoal) {
      // Aturan Evaluasi Unit COAL (Maks 3x, khusus Excavator):
      if (cleanCount >= 3) {
        item.status = 'Di Ganti';
        statusBadge = '<span class="inline-block px-1.5 py-0.2 rounded-full text-[8.5px] font-bold bg-rose-100 text-rose-800 border border-rose-300 animate-pulse whitespace-nowrap" title="Masa pergantian unit COAL tercapai (3x semprot)! Filter wajib segera diganti baru.">Masa Pergantian</span>';
      } else if (cleanCount === 2) {
        item.status = 'Peringatan';
        statusBadge = '<span class="inline-block px-1.5 py-0.2 rounded-full text-[8.5px] font-bold bg-amber-100 text-amber-900 border border-amber-300 whitespace-nowrap" title="Mendekati masa pergantian COAL (sudah 2x semprot, 1x lagi replace).">Peringatan</span>';
      } else if (cleanCount === 1) {
        item.status = 'Baik';
        statusBadge = '<span class="inline-block px-1.5 py-0.2 rounded-full text-[8.5px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 whitespace-nowrap">Baik</span>';
      } else {
        item.status = 'Baik';
        statusBadge = '<span class="inline-block px-1.5 py-0.2 rounded-full text-[8.5px] font-bold bg-slate-100 text-slate-700 border border-slate-300 whitespace-nowrap">Baik</span>';
      }
    } else {
      // Aturan Evaluasi Unit NON COAL (Maks 6x):
      // Evaluasi status dinamis berdasarkan cleanCount aktual (Anti-False-Peringatan untuk unit < 5 semprot)
      if (cleanCount >= 6) {
        item.status = 'Di Ganti';
        statusBadge = '<span class="inline-block px-1.5 py-0.2 rounded-full text-[8.5px] font-bold bg-rose-100 text-rose-800 border border-rose-300 animate-pulse whitespace-nowrap" title="Masa pergantian unit NON COAL tercapai (6x semprot)! Filter wajib segera diganti baru.">Masa Pergantian</span>';
      } else if (cleanCount === 5) {
        item.status = 'Peringatan';
        statusBadge = '<span class="inline-block px-1.5 py-0.2 rounded-full text-[8.5px] font-bold bg-amber-100 text-amber-900 border border-amber-300 whitespace-nowrap" title="Mendekati masa pergantian (sudah 5x semprot).">Peringatan</span>';
      } else if (cleanCount >= 1 && cleanCount <= 4) {
        item.status = 'Baik';
        statusBadge = '<span class="inline-block px-1.5 py-0.2 rounded-full text-[8.5px] font-bold bg-teal-100 text-teal-800 border border-teal-300 whitespace-nowrap">Baik</span>';
      } else {
        item.status = 'Baik';
        statusBadge = '<span class="inline-block px-1.5 py-0.2 rounded-full text-[8.5px] font-bold bg-slate-100 text-slate-700 border border-slate-300 whitespace-nowrap">Baik</span>';
      }
    }

    const tr = document.createElement('tr');
    tr.className = 'hover:bg-slate-50 transition align-middle font-medium text-xs';

    // Sel-sel pengerjaan semprotan
    let cleansCellsHtml = '';
    if (isTabCoal) {
      // Tab COAL: Hanya 3 kolom semprotan (KE 1, KE 2, KE 3)
      cleansCellsHtml = `
        <td class="py-2.5 px-2 text-center border-r border-slate-100 ${item.cleans && item.cleans[0] ? 'bg-amber-50/40' : ''}">${renderCleanCell(item, 0, 3)}</td>
        <td class="py-2.5 px-2 text-center border-r border-slate-100 ${item.cleans && item.cleans[1] ? 'bg-amber-50/40' : ''}">${renderCleanCell(item, 1, 3)}</td>
        <td class="py-2.5 px-2 text-center border-r border-slate-100 ${item.cleans && item.cleans[2] ? 'bg-rose-50/40' : ''}">${renderCleanCell(item, 2, 3)}</td>
      `;
    } else {
      // Tab NON COAL: 6 kolom semprotan (KE 1 s/d KE 6)
      cleansCellsHtml = `
        <td class="py-2.5 px-2 text-center border-r border-slate-100 ${item.cleans && item.cleans[0] ? 'bg-teal-50/40' : ''}">${renderCleanCell(item, 0, 6)}</td>
        <td class="py-2.5 px-2 text-center border-r border-slate-100 ${item.cleans && item.cleans[1] ? 'bg-teal-50/40' : ''}">${renderCleanCell(item, 1, 6)}</td>
        <td class="py-2.5 px-2 text-center border-r border-slate-100 ${item.cleans && item.cleans[2] ? 'bg-teal-50/40' : ''}">${renderCleanCell(item, 2, 6)}</td>
        <td class="py-2.5 px-2 text-center border-r border-slate-100 ${item.cleans && item.cleans[3] ? 'bg-teal-50/40' : ''}">${renderCleanCell(item, 3, 6)}</td>
        <td class="py-2.5 px-2 text-center border-r border-slate-100 ${item.cleans && item.cleans[4] ? 'bg-amber-50/40' : ''}">${renderCleanCell(item, 4, 6)}</td>
        <td class="py-2.5 px-2 text-center border-r border-slate-100 ${item.cleans && item.cleans[5] ? 'bg-rose-50/40' : ''}">${renderCleanCell(item, 5, 6)}</td>
      `;
    }

    tr.innerHTML = `
      <td class="py-2.5 px-3 text-center text-slate-400 font-mono text-[11px] border-r border-slate-100 font-bold">${idx + 1}</td>
      <td class="py-2.5 px-3 md:px-4 border-r border-slate-100">
        <div class="flex items-baseline flex-wrap gap-x-2 gap-y-0.5">
          <span class="text-sm sm:text-base md:text-lg font-black font-mono text-slate-950 tracking-tight">${item.noLambung}</span>
          <span class="text-[9.5px] sm:text-[10px] text-slate-400 font-normal tracking-tight">(${item.type})</span>
        </div>
      </td>
      ${cleansCellsHtml}
      <td class="py-2.5 px-2 md:px-3 text-center ${canReplace ? 'border-r border-slate-100' : ''}">
        <div class="flex flex-col items-center gap-1">
          ${statusBadge}
          ${(hasValidReplace && (evPhotoUrl || rawLastDate)) ? `
          <button type="button" ${evPhotoUrl ? `onclick="openPhotoPreview('${evPhotoUrl}', 'Evidence Replace ${item.noLambung} (${lastDateDisplay || ''})')"` : `onclick="showToast('Unit ${item.noLambung}: Terakhir ganti tanggal ${lastDateDisplay || '-'}', 'info')"`}
            class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-teal-50 hover:bg-teal-100 text-teal-800 text-[9.5px] md:text-[10px] font-bold border border-teal-200 transition cursor-pointer shadow-2xs whitespace-nowrap"
            title="Terakhir Ganti: ${lastDateDisplay || '-'}${evPhotoUrl ? ' (Klik untuk lihat foto evidence)' : ''}">
            <svg class="w-3 h-3 text-teal-600 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"></path>
            </svg>
            <span>${lastDateDisplay || 'Terakhir Ganti'}</span>
          </button>` : ''}
        </div>
      </td>
      ${canReplace ? `
      <td class="py-2.5 px-1 sm:px-2 text-center">
        <button type="button" onclick="openReplaceAirCleanerModal('${item.noLambung}')"
          class="inline-flex items-center justify-center space-x-1 p-1.5 sm:px-2.5 sm:py-1 rounded-lg sm:rounded-xl bg-teal-50 hover:bg-teal-100 text-teal-800 hover:text-teal-900 border border-teal-200/90 active:scale-95 shadow-2xs cursor-pointer text-[11px] font-bold transition-all"
          title="Replace komponen air cleaner unit ${item.noLambung} (Upload Evidence Pergantian)">
          <svg class="w-3.5 h-3.5 text-teal-600 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"></path>
          </svg>
          <span class="hidden md:inline">Replace</span>
        </button>
      </td>` : ''}
    `;
    return tr;
  };

  const renderAirCleanerChunk = (startIndex) => {
    const endIndex = Math.min(startIndex + CHUNK_SIZE, list.length);
    const fragment = document.createDocumentFragment();
    for (let i = startIndex; i < endIndex; i++) {
      const rowEl = buildItemRow(list[i], i);
      if (rowEl) fragment.appendChild(rowEl);
    }
    tbody.appendChild(fragment);
    if (endIndex < list.length) {
      if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(() => renderAirCleanerChunk(endIndex));
      } else {
        setTimeout(() => renderAirCleanerChunk(endIndex), 16);
      }
    }
  };

  renderAirCleanerChunk(0);
}

function renderDatabaseRosterTable() {
  const tbody = document.getElementById('db-roster-tbody');
  const thSelect = document.getElementById('th-roster-select');
  const selectAllCheckbox = document.getElementById('roster-select-all');
  if (!tbody) return;

  const isRosterTabActive = (state.activeTab === 'master-data' && state.masterActiveSection === 'roster');
  if (isRosterTabActive && (!state.masterRoster || state.masterRoster.length === 0) && state.supabaseClient && !_rosterLoadPromise) {
    tbody.innerHTML = (typeof generateTableSkeletonTrRows === 'function') ? generateTableSkeletonTrRows(8) : '';
    const countLabel = document.getElementById('db-roster-count-label');
    if (countLabel) countLabel.innerHTML = '';
    loadRosterFromSupabase('__ACTIVE_MONTH__', false);
    return;
  }

  const typeFilter = (typeof getEffectiveFilterValue === 'function')
    ? getEffectiveFilterValue('master-roster', 'db-roster-filter-type', 'ALL')
    : (document.getElementById('db-roster-filter-type')?.value || 'ALL');
  const search = (document.getElementById('db-roster-search')?.value || '').toLowerCase().trim();

  let list = state.masterRoster || [];
  if (typeFilter !== 'ALL') {
    list = list.filter(r => r.jenis === typeFilter);
  }
  if (search) {
    list = list.filter(r => (r.nama || '').toLowerCase().includes(search) || (r.nrp || r.nik || '').toLowerCase().includes(search) || (r.unit || '').toLowerCase().includes(search) || (r.unitEfektif || '').toLowerCase().includes(search) || (r.kodeShift || '').toLowerCase().includes(search));
  }

  if (thSelect) {
    if (state.isRosterSelectMode) thSelect.classList.remove('hidden');
    else thSelect.classList.add('hidden');
  }

  // Pastikan inisialisasi state pagination
  if (!state.rosterPagination) {
    state.rosterPagination = { page: 1, pageSize: 50 };
  }

  const totalItems = list.length;
  const pageSizeSelect = document.getElementById('db-roster-page-size');
  let pageSizeVal = state.rosterPagination.pageSize;
  if (pageSizeSelect && pageSizeSelect.value) {
    pageSizeVal = pageSizeSelect.value === 'ALL' ? 'ALL' : (parseInt(pageSizeSelect.value) || 50);
    state.rosterPagination.pageSize = pageSizeVal;
  }

  let pageSize = pageSizeVal === 'ALL' ? totalItems : (parseInt(pageSizeVal) || 50);
  if (pageSize <= 0) pageSize = 50;

  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  if (state.rosterPagination.page > totalPages) {
    state.rosterPagination.page = totalPages;
  }
  if (state.rosterPagination.page < 1) {
    state.rosterPagination.page = 1;
  }
  const currentPage = state.rosterPagination.page;

  const startIndex = (currentPage - 1) * pageSize;
  const endIndex = Math.min(startIndex + pageSize, totalItems);
  const pageList = pageSizeVal === 'ALL' ? list : list.slice(startIndex, endIndex);

  tbody.innerHTML = '';
  if (totalItems === 0) {
    tbody.innerHTML = `<tr><td colspan="${state.isRosterSelectMode ? 11 : 10}" class="py-12 text-center text-slate-400 italic"><div class="flex flex-col items-center justify-center space-y-2"><svg class="w-8 h-8 text-slate-300" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"></path></svg><span>Tidak ada data roster aktif yang sesuai kriteria</span></div></td></tr>`;
    const countLabel = document.getElementById('db-roster-count-label');
    if (countLabel) countLabel.innerHTML = `Total data tersimpan: <strong class="text-slate-800">${(state.masterRoster || []).length}</strong> data`;
    const footerCount = document.getElementById('db-roster-footer-count');
    if (footerCount) footerCount.textContent = 'Menampilkan 0 data';
    renderRosterPagination(1, 1);
    return;
  }

  let allChecked = true;
  pageList.forEach((r, idx) => {
    const rowNumber = startIndex + idx + 1;
    const rowId = r.id || `${r.nik || r.nrp}_${r.tanggal}_${r.shift}_${startIndex + idx}`;
    const isChecked = state.selectedRosterIds.has(rowId);
    if (!isChecked) allChecked = false;

    // Aturan Kode Shift sesuai PRD (Foto 1)
    const isSpare = Boolean(r.isSpare);
    const kode = String(r.kodeShift || '').trim().toUpperCase();
    const isOff = ['OOFF', 'OFF', 'CCUTI', 'CUTI'].includes(kode);
    const isTraining = ['INDR', 'INDK', 'TR', 'HR'].includes(kode);

    // UKURAN NO LAMBUNG UNIT BATANGAN: Dibuat tegas, rapi, dan proporsional
    const unitBatanganDisplay = (r.unit && r.unit !== '-') ?
      `<span class="inline-block font-mono font-black text-xs md:text-sm text-slate-900 bg-slate-100/90 px-2.5 py-0.5 rounded-lg border border-slate-200/90 shadow-2xs tracking-wider">${r.unit}</span>` :
      `<span class="font-mono text-xs text-slate-400 font-semibold">-</span>`;

    // UKURAN NO LAMBUNG UNIT EFEKTIF: Dibuat tegas, rapi, dan proporsional
    let unitEfektifBadge = `<span class="inline-block font-mono font-black text-xs md:text-sm text-blue-950 bg-blue-50/80 px-2.5 py-0.5 rounded-lg border border-blue-200/80 shadow-2xs tracking-wider">${r.unitEfektif || r.unit || '-'}</span>`;
    if (isSpare) {
      unitEfektifBadge = `<span class="inline-flex items-center gap-1.5 font-mono font-black text-xs md:text-sm text-emerald-950 bg-emerald-100/90 px-2.5 py-0.5 rounded-lg border border-emerald-300 shadow-2xs tracking-wider">${r.unitEfektif || r.unit} <span class="font-sans font-extrabold text-[10px] bg-emerald-600 text-white px-1.5 py-0.2 rounded shadow-2xs">SPARE</span></span>`;
    } else if (isOff) {
      unitEfektifBadge = `<span class="inline-flex items-center px-2.5 py-0.5 rounded-lg text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200">Off / Cuti</span>`;
    } else if (isTraining) {
      unitEfektifBadge = `<span class="inline-flex items-center px-2.5 py-0.5 rounded-lg text-xs font-bold bg-blue-50 text-blue-800 border border-blue-200">Induksi/Training</span>`;
    }

    let kodeShiftBadge = `<span class="font-mono font-bold text-slate-700 text-xs">${kode}</span>`;
    if (kode === 'DWS') {
      kodeShiftBadge = `<span class="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-extrabold bg-blue-50 text-blue-700 border border-blue-200">DWS (Siang)</span>`;
    } else if (kode === 'NWS') {
      kodeShiftBadge = `<span class="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-extrabold bg-purple-50 text-purple-700 border border-purple-200">NWS (Malam)</span>`;
    } else if (isSpare) {
      kodeShiftBadge = `<span class="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-extrabold bg-emerald-50 text-emerald-800 border border-emerald-200">${kode} (Spare)</span>`;
    } else if (isOff) {
      kodeShiftBadge = `<span class="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-extrabold bg-rose-50 text-rose-700 border border-rose-200">${kode} (Libur)</span>`;
    } else if (isTraining) {
      kodeShiftBadge = `<span class="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-extrabold bg-blue-50 text-blue-800 border border-blue-200">${kode} (Induksi)</span>`;
    }

    const tr = document.createElement('tr');
    tr.className = `hover:bg-slate-50 transition font-medium text-xs ${isChecked ? 'bg-amber-50/60' : ''}`;
    tr.innerHTML = `
      ${state.isRosterSelectMode ? `
        <td class="py-2.5 px-3 text-center">
          <input 
            type="checkbox" 
            value="${rowId}" 
            ${isChecked ? 'checked' : ''} 
            onchange="toggleSelectRosterRow('${rowId}', this.checked)" 
            class="w-4 h-4 rounded text-brand-600 focus:ring-brand-500 cursor-pointer"
          >
        </td>
      ` : ''}
      <td class="py-2.5 px-4 text-center font-mono text-[11px] text-slate-400 font-semibold">${rowNumber}</td>
      <td class="py-2.5 px-4 font-bold"><span class="px-2 py-0.5 rounded text-[11px] font-bold ${r.jenis === 'OPT' ? 'bg-amber-100 text-amber-800' : (r.jenis === 'OM' ? 'bg-emerald-100 text-emerald-800' : 'bg-cyan-100 text-cyan-800')}">${r.jenis}</span></td>
      <td class="py-2.5 px-4 font-mono text-[11px] font-bold text-slate-900">${r.nrp || r.nik}</td>
      <td class="py-2.5 px-4 text-slate-900 font-bold text-xs">${r.nama}</td>
      <td class="py-2.5 px-4">${unitBatanganDisplay}</td>
      <td class="py-2.5 px-4">${unitEfektifBadge}</td>
      <td class="py-2.5 px-4 font-mono text-[11px] text-slate-600">${r.tanggal}</td>
      <td class="py-2.5 px-4 font-semibold ${r.shift === 2 ? 'text-purple-700' : 'text-blue-700'}">Shift ${r.shift}</td>
      <td class="py-2.5 px-4">${kodeShiftBadge}</td>
      <td class="py-2.5 px-3 text-center whitespace-nowrap">
        <button 
          type="button" 
          onclick="openEditRosterModal('${rowId}')" 
          class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 hover:text-amber-900 border border-amber-300/80 text-xs font-bold transition shadow-2xs hover:scale-105 active:scale-95 cursor-pointer"
          title="Edit & Sesuaikan Penugasan Roster"
        >
          <svg class="w-3.5 h-3.5 text-amber-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z"/>
          </svg>
          <span>Edit</span>
        </button>
      </td>
    `;
    tbody.appendChild(tr);
  });

  if (selectAllCheckbox) {
    selectAllCheckbox.checked = (pageList.length > 0 && allChecked);
  }
  updateRosterBulkActionBar();

  const countLabel = document.getElementById('db-roster-count-label');
  if (countLabel) {
    countLabel.innerHTML = `Menampilkan <strong class="text-emerald-700 font-bold">${totalItems} data</strong> dari total <strong>${(state.masterRoster || []).length} data personil</strong>`;
  }
  const footerCount = document.getElementById('db-roster-footer-count');
  if (footerCount) {
    if (pageSizeVal === 'ALL') {
      footerCount.innerHTML = `Menampilkan seluruh <strong class="text-slate-800">${totalItems} data</strong> yang tersimpan di sistem`;
    } else {
      footerCount.innerHTML = `Menampilkan data <strong class="text-slate-800">${startIndex + 1} - ${endIndex}</strong> dari total <strong class="text-slate-800">${totalItems}</strong> (Halaman ${currentPage} dari ${totalPages})`;
    }
  }

  // Render tombol navigasi halaman 1, 2, dst
  renderRosterPagination(totalPages, currentPage);
}

// Navigasi nomor halaman (1, 2, dst)
function renderRosterPagination(totalPages, currentPage) {
  const container = document.getElementById('db-roster-pagination-controls');
  if (!container) return;

  if (totalPages <= 1) {
    container.innerHTML = '';
    return;
  }

  let html = '';

  // Tombol Sebelumnya (<)
  const isPrevDisabled = (currentPage <= 1);
  html += `
    <button 
      type="button" 
      onclick="${!isPrevDisabled ? `goToRosterPage(${currentPage - 1})` : ''}"
      ${isPrevDisabled ? 'disabled' : ''}
      class="px-2.5 py-1.5 rounded-lg border text-xs font-bold transition flex items-center space-x-1 ${isPrevDisabled
      ? 'bg-slate-100/60 text-slate-300 border-slate-200/50 cursor-not-allowed'
      : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-200 shadow-2xs cursor-pointer'
    }"
      title="Halaman Sebelumnya"
    >
      <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M15 19l-7-7 7-7"/>
      </svg>
      <span class="hidden sm:inline">Sebelumnya</span>
    </button>
  `;

  // Pembentukan nomor halaman pintar (1, 2, 3, ...)
  const delta = 2;
  const pages = [];

  for (let i = 1; i <= totalPages; i++) {
    if (
      i === 1 ||
      i === totalPages ||
      (i >= currentPage - delta && i <= currentPage + delta)
    ) {
      pages.push(i);
    } else if (
      pages[pages.length - 1] !== '...' &&
      (i < currentPage - delta || i > currentPage + delta)
    ) {
      pages.push('...');
    }
  }

  pages.forEach(p => {
    if (p === '...') {
      html += `<span class="px-2 py-1 text-slate-400 text-xs font-bold select-none">...</span>`;
    } else if (p === currentPage) {
      html += `
        <button 
          type="button" 
          class="px-3 py-1.5 rounded-lg bg-brand-600 text-white font-black text-xs shadow-xs cursor-default"
          title="Halaman ${p} (Aktif)"
        >
          ${p}
        </button>
      `;
    } else {
      html += `
        <button 
          type="button" 
          onclick="goToRosterPage(${p})"
          class="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs border border-slate-200 shadow-2xs transition cursor-pointer hover:border-brand-300"
          title="Menuju ke Halaman ${p}"
        >
          ${p}
        </button>
      `;
    }
  });

  // Tombol Selanjutnya (>)
  const isNextDisabled = (currentPage >= totalPages);
  html += `
    <button 
      type="button" 
      onclick="${!isNextDisabled ? `goToRosterPage(${currentPage + 1})` : ''}"
      ${isNextDisabled ? 'disabled' : ''}
      class="px-2.5 py-1.5 rounded-lg border text-xs font-bold transition flex items-center space-x-1 ${isNextDisabled
      ? 'bg-slate-100/60 text-slate-300 border-slate-200/50 cursor-not-allowed'
      : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-200 shadow-2xs cursor-pointer'
    }"
      title="Halaman Selanjutnya"
    >
      <span class="hidden sm:inline">Selanjutnya</span>
      <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M9 5l7 7-7 7"/>
      </svg>
    </button>
  `;

  container.innerHTML = html;
}

function goToRosterPage(page) {
  if (!state.rosterPagination) {
    state.rosterPagination = { page: 1, pageSize: 50 };
  }
  state.rosterPagination.page = parseInt(page) || 1;
  renderDatabaseRosterTable();

  // Scroll halus ke awal tabel saat berpindah halaman
  const tableWrapper = document.getElementById('db-roster-tbody')?.closest('.overflow-y-auto');
  if (tableWrapper) {
    tableWrapper.scrollTo({ top: 0, behavior: 'smooth' });
  }
}

function changeRosterPageSize(newSize) {
  if (!state.rosterPagination) {
    state.rosterPagination = { page: 1, pageSize: 50 };
  }
  state.rosterPagination.pageSize = newSize === 'ALL' ? 'ALL' : (parseInt(newSize) || 50);
  state.rosterPagination.page = 1; // Kembali ke halaman pertama saat batas diubah
  renderDatabaseRosterTable();
}

function handleRosterSearchChange() {
  if (state.rosterPagination) state.rosterPagination.page = 1;
  renderDatabaseRosterTable();
}

function handleRosterFilterChange() {
  if (state.rosterPagination) state.rosterPagination.page = 1;
  renderDatabaseRosterTable();
}

function toggleRosterSelectMode() {
  state.isRosterSelectMode = !state.isRosterSelectMode;
  const btnText = document.getElementById('btn-toggle-select-roster-text');
  const btn = document.getElementById('btn-toggle-select-roster');
  const bar = document.getElementById('roster-bulk-actions-bar');

  if (state.isRosterSelectMode) {
    if (btnText) btnText.textContent = 'Keluar Mode Pilih';
    if (btn) btn.className = 'px-3.5 py-2 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-900 font-bold text-xs flex items-center space-x-1.5 transition cursor-pointer shadow-2xs border border-amber-300';
    if (bar) bar.classList.remove('hidden');
  } else {
    if (btnText) btnText.textContent = 'Akses Edit / Pilih Masal';
    if (btn) btn.className = 'px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs flex items-center space-x-1.5 transition cursor-pointer shadow-2xs';
    if (bar) bar.classList.add('hidden');
    state.selectedRosterIds.clear();
  }
  renderDatabaseRosterTable();
}

function cancelRosterSelectMode() {
  state.isRosterSelectMode = false;
  state.selectedRosterIds.clear();
  const btnText = document.getElementById('btn-toggle-select-roster-text');
  const btn = document.getElementById('btn-toggle-select-roster');
  const bar = document.getElementById('roster-bulk-actions-bar');
  if (btnText) btnText.textContent = 'Akses Edit / Pilih Masal';
  if (btn) btn.className = 'px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs flex items-center space-x-1.5 transition cursor-pointer shadow-2xs';
  if (bar) bar.classList.add('hidden');
  renderDatabaseRosterTable();
}

function toggleSelectRosterRow(rowId, checked) {
  if (checked) state.selectedRosterIds.add(rowId);
  else state.selectedRosterIds.delete(rowId);
  updateRosterBulkActionBar();
}

function toggleSelectAllRoster(checked) {
  const typeFilter = (typeof getEffectiveFilterValue === 'function')
    ? getEffectiveFilterValue('master-roster', 'db-roster-filter-type', 'ALL')
    : (document.getElementById('db-roster-filter-type')?.value || 'ALL');
  const search = (document.getElementById('db-roster-search')?.value || '').toLowerCase().trim();

  let list = state.masterRoster || [];
  if (typeFilter !== 'ALL') list = list.filter(r => r.jenis === typeFilter);
  if (search) list = list.filter(r => (r.nama || '').toLowerCase().includes(search) || (r.nrp || r.nik || '').toLowerCase().includes(search) || (r.unit || '').toLowerCase().includes(search) || (r.unitEfektif || '').toLowerCase().includes(search) || (r.kodeShift || '').toLowerCase().includes(search));

  const currentPage = state.rosterPagination?.page || 1;
  const pageSizeVal = state.rosterPagination?.pageSize || 50;
  const pageSize = pageSizeVal === 'ALL' ? list.length : (parseInt(pageSizeVal) || 50);
  const startIndex = (currentPage - 1) * pageSize;
  const endIndex = Math.min(startIndex + pageSize, list.length);
  const pageList = pageSizeVal === 'ALL' ? list : list.slice(startIndex, endIndex);

  // Memilih item di halaman aktif saat ini
  pageList.forEach((r, idx) => {
    const rowId = r.id || `${r.nik || r.nrp}_${r.tanggal}_${r.shift}_${startIndex + idx}`;
    if (checked) state.selectedRosterIds.add(rowId);
    else state.selectedRosterIds.delete(rowId);
  });
  renderDatabaseRosterTable();
}

function updateRosterBulkActionBar() {
  const countEl = document.getElementById('roster-selected-count');
  if (countEl) countEl.textContent = `${state.selectedRosterIds.size} Data Terpilih`;
}

function promptBulkDeleteRoster() {
  if (state.selectedRosterIds.size === 0) {
    showToast('Pilih setidaknya satu data roster untuk dihapus!', 'warning');
    return;
  }
  const descEl = document.getElementById('bulk-roster-delete-desc');
  if (descEl) {
    descEl.textContent = `Apakah Anda yakin ingin menghapus ${state.selectedRosterIds.size} baris data penugasan roster yang dipilih dari database? Tindakan ini tidak dapat dibatalkan.`;
  }
  toggleModal('modal-confirm-bulk-delete-roster', true);
}

async function executeBulkDeleteRoster() {
  const deleteCount = state.selectedRosterIds.size;
  if (deleteCount === 0) return;

  const selectedRows = state.masterRoster.filter((r, idx) => {
    const rowId = r.id || `${r.nik || r.nrp}_${r.tanggal}_${r.shift}_${idx}`;
    return state.selectedRosterIds.has(rowId);
  });

  if (state.supabaseClient && selectedRows.length > 0) {
    showToast(`Menghapus ${deleteCount} data dari Supabase...`, 'info');
    try {
      const idsToDelete = selectedRows.map(r => r.id).filter(Boolean);
      if (idsToDelete.length > 0) {
        const BATCH_SIZE = 100;
        for (let i = 0; i < idsToDelete.length; i += BATCH_SIZE) {
          const chunk = idsToDelete.slice(i, i + BATCH_SIZE);
          await state.supabaseClient.from('master_roster').delete().in('id', chunk);
        }
      }
    } catch (e) {
      console.warn('[Supabase Delete Error]', e);
    }
  }

  state.selectedRosterIds.clear();
  toggleModal('modal-confirm-bulk-delete-roster', false);
  await loadRosterFromSupabase(null, true);
  showToast(`Berhasil menghapus ${deleteCount} data roster dari database!`, 'success');
}

// ==============================================================================
// FITUR EDIT & PENYESUAIAN DATA ROSTER KETIKA TERDAPAT KETIDAKSESUAIAN
// ==============================================================================
function openEditRosterModal(rowId) {
  if (!rowId) return;
  const list = state.masterRoster || [];
  const item = list.find((r, idx) => (String(r.id) === String(rowId)) || (`${r.nik || r.nrp}_${r.tanggal}_${r.shift}_${idx}` === String(rowId)));
  if (!item) {
    showToast('Data penugasan roster tidak ditemukan di sistem', 'warning');
    return;
  }

  // Set input tersembunyi
  const idInput = document.getElementById('edit-roster-id');
  const nrpInput = document.getElementById('edit-roster-nrp');
  const namaInput = document.getElementById('edit-roster-nama');
  const jenisInput = document.getElementById('edit-roster-jenis');
  const periodeInput = document.getElementById('edit-roster-periode');

  if (idInput) idInput.value = item.id || rowId;
  const nrpVal = item.nrp || item.nik || '';
  if (nrpInput) nrpInput.value = nrpVal;
  if (namaInput) namaInput.value = item.nama || '';
  if (jenisInput) jenisInput.value = item.jenis || 'OPT';
  if (periodeInput) periodeInput.value = item.periode || (item.tanggal ? item.tanggal.substring(0, 7) : '');

  // Tampilkan info personil di box atas
  const avatarEl = document.getElementById('edit-roster-avatar');
  const jenisBadge = document.getElementById('edit-roster-badge-jenis');
  const namaDisplay = document.getElementById('edit-roster-nama-display');
  const nrpDisplay = document.getElementById('edit-roster-nrp-display');
  const periodeDisplay = document.getElementById('edit-roster-periode-display');

  if (avatarEl) {
    const words = (item.nama || 'OP').trim().split(/\s+/);
    const initials = words.length > 1 ? (words[0][0] + words[1][0]) : (words[0] ? words[0].substring(0, 2) : 'OP');
    avatarEl.textContent = initials.toUpperCase();
  }
  if (jenisBadge) {
    jenisBadge.textContent = item.jenis || 'OPT';
    jenisBadge.className = `px-2 py-0.5 rounded text-[10px] font-black ${item.jenis === 'OPT' ? 'bg-amber-100 text-amber-800' :
      (item.jenis === 'OM' ? 'bg-emerald-100 text-emerald-800' : 'bg-cyan-100 text-cyan-800')
      }`;
  }
  if (namaDisplay) namaDisplay.textContent = item.nama || '-';
  if (nrpDisplay) nrpDisplay.textContent = nrpVal || '-';
  if (periodeDisplay) periodeDisplay.textContent = item.periode || (item.tanggal ? item.tanggal.substring(0, 7) : '-');

  // Set form input
  const tglInput = document.getElementById('edit-roster-tanggal');
  const shiftInput = document.getElementById('edit-roster-shift');
  const kodeInput = document.getElementById('edit-roster-kode-shift');
  const unitInput = document.getElementById('edit-roster-unit');
  const efektifInput = document.getElementById('edit-roster-unit-efektif');
  const ketInput = document.getElementById('edit-roster-keterangan');

  if (tglInput) tglInput.value = item.tanggal || '';
  if (shiftInput) shiftInput.value = String(item.shift || 1);
  if (kodeInput) kodeInput.value = item.kodeShift || 'DWS';
  if (unitInput) unitInput.value = (item.unit && item.unit !== '-') ? item.unit : '';
  if (efektifInput) efektifInput.value = (item.unitEfektif && item.unitEfektif !== '-') ? item.unitEfektif : (item.unit || '');
  if (ketInput) ketInput.value = item.keterangan || '';

  // Hitung & tampilkan petunjuk kode shift secara otomatis
  handleEditRosterKodeChange(kodeInput ? kodeInput.value : '');

  toggleModal('modal-edit-roster', true);
}

function handleEditRosterKodeChange(rawCode) {
  const code = String(rawCode || '').trim().toUpperCase();
  const shiftSelect = document.getElementById('edit-roster-shift');
  const efektifInput = document.getElementById('edit-roster-unit-efektif');
  const unitInput = document.getElementById('edit-roster-unit');
  const hintEl = document.getElementById('edit-roster-efektif-hint');

  // Deteksi otomatis Shift berdasarkan kode (D = Siang / Shift 1, N = Malam / Shift 2)
  if (code.startsWith('D') && shiftSelect) {
    shiftSelect.value = '1';
  } else if (code.startsWith('N') && shiftSelect) {
    shiftSelect.value = '2';
  }

  // Deteksi otomatis status spare (cth: D520 -> WT2520, D515 -> LT2515, D20 -> LT2620, D620 -> WT2620)
  const matchSpare = code.match(/^[DN](\d{2,5})$/i);
  if (matchSpare) {
    const spareUnit = resolveArmadaFromShiftCode(code, unitInput?.value, document.getElementById('edit-roster-jenis')?.value);
    if (efektifInput) efektifInput.value = spareUnit;
    if (hintEl) hintEl.innerHTML = `<span class="font-extrabold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded">Spare Terdeteksi: ${spareUnit}</span>`;
  } else if (['OOFF', 'OFF', 'CCUTI', 'CUTI'].includes(code)) {
    if (hintEl) hintEl.innerHTML = `<span class="font-bold text-rose-700 bg-rose-50 px-2 py-0.5 rounded">Status: Off Kerja / Libur / Cuti</span>`;
  } else if (['INDR', 'INDK', 'TR', 'HR'].includes(code)) {
    if (hintEl) hintEl.innerHTML = `<span class="font-bold text-cyan-800 bg-cyan-50 px-2 py-0.5 rounded">Status: Induksi / Training</span>`;
  } else if (['DWS', 'NWS'].includes(code)) {
    if (unitInput && efektifInput && unitInput.value) {
      efektifInput.value = unitInput.value;
    }
    if (hintEl) hintEl.textContent = 'Membawa unit batangan reguler';
  } else {
    if (hintEl) hintEl.textContent = 'Unit riil yang dibawa pada tanggal/shift ini';
  }
}

function setQuickEditKode(kode) {
  const kodeInput = document.getElementById('edit-roster-kode-shift');
  if (kodeInput) {
    kodeInput.value = kode;
    handleEditRosterKodeChange(kode);
  }
}

async function handleSaveEditRoster(event) {
  if (event) event.preventDefault();

  const idInput = document.getElementById('edit-roster-id');
  const nrpInput = document.getElementById('edit-roster-nrp');
  const namaInput = document.getElementById('edit-roster-nama');
  const jenisInput = document.getElementById('edit-roster-jenis');
  const periodeInput = document.getElementById('edit-roster-periode');
  const tglInput = document.getElementById('edit-roster-tanggal');
  const shiftInput = document.getElementById('edit-roster-shift');
  const kodeInput = document.getElementById('edit-roster-kode-shift');
  const unitInput = document.getElementById('edit-roster-unit');
  const efektifInput = document.getElementById('edit-roster-unit-efektif');
  const ketInput = document.getElementById('edit-roster-keterangan');
  const submitBtn = document.getElementById('btn-save-edit-roster');

  const rowId = idInput?.value;
  const nrp = (nrpInput?.value || '').trim();
  const nama = (namaInput?.value || '').trim();
  const jenis = jenisInput?.value || 'OPT';
  const tanggal = tglInput?.value;
  const shift = parseInt(shiftInput?.value) || 1;
  const kodeShift = (kodeInput?.value || 'DWS').trim().toUpperCase();
  const unit = (unitInput?.value || '-').trim().toUpperCase();
  let unitEfektif = (efektifInput?.value || unit).trim().toUpperCase();
  const keterangan = (ketInput?.value || '').trim();
  const periode = periodeInput?.value || (tanggal ? tanggal.substring(0, 7) : '2026-10');

  if (!tanggal) {
    showToast('Silakan tentukan tanggal penugasan', 'warning');
    return;
  }

  // Deteksi status spare sesuai aturan PRD & Master Armada
  const matchSpare = kodeShift.match(/^[DN](\d{2,5})$/i);
  const isOff = ['OOFF', 'OFF', 'CCUTI', 'CUTI'].includes(kodeShift);
  const isTraining = ['INDR', 'INDK', 'TR', 'HR'].includes(kodeShift);
  if (matchSpare && (!unitEfektif || unitEfektif === unit || unitEfektif === 'LT2520')) {
    unitEfektif = resolveArmadaFromShiftCode(kodeShift, unit, jenis);
  } else if (unitEfektif === 'LT2520') {
    unitEfektif = 'WT2520';
  }
  const isSpare = Boolean(matchSpare || (unitEfektif && unitEfektif !== unit && !isOff && !isTraining));

  // 1. Update state di memori browser
  const list = state.masterRoster || [];
  const itemIndex = list.findIndex((r, idx) => (r.id === rowId) || (`${r.nik || r.nrp}_${r.tanggal}_${r.shift}_${idx}` === rowId));

  const updatedItem = {
    ...(itemIndex !== -1 ? list[itemIndex] : {}),
    id: rowId || `ROSTER_${periode}_${nrp}_${tanggal}`,
    nrp: nrp,
    nik: nrp,
    nama: nama,
    jenis: jenis,
    unit: unit,
    unitEfektif: unitEfektif,
    periode: periode,
    tanggal: tanggal,
    shift: shift,
    kodeShift: kodeShift,
    isSpare: isSpare,
    keterangan: keterangan
  };

  if (itemIndex !== -1) {
    state.masterRoster[itemIndex] = updatedItem;
  } else {
    state.masterRoster.unshift(updatedItem);
  }

  // 2. Simpan perubahan ke Supabase
  if (state.supabaseClient) {
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.innerHTML = '<svg class="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"></path></svg><span>Menyimpan ke Database...</span>';
    }

    try {
      const dbPayload = {
        id: updatedItem.id,
        nrp: updatedItem.nrp,
        nik: updatedItem.nik,
        nama: updatedItem.nama,
        jenis: updatedItem.jenis,
        unit: updatedItem.unit,
        unit_efektif: updatedItem.unitEfektif,
        periode: updatedItem.periode,
        tanggal: updatedItem.tanggal,
        shift: updatedItem.shift,
        kode_shift: updatedItem.kodeShift,
        is_spare: updatedItem.isSpare,
        keterangan: updatedItem.keterangan || null
      };

      let { error } = await state.supabaseClient
        .from('master_roster')
        .upsert(dbPayload, { onConflict: 'id' });

      if (error && (error.message?.includes('ON CONFLICT') || error.code === '42P10')) {
        const retryRes = await state.supabaseClient
          .from('master_roster')
          .upsert(dbPayload, { onConflict: 'nrp,tanggal' });
        error = retryRes.error;
      }

      if (error) {
        console.warn('[Supabase Update Roster Error]', error);
        showToast('Catatan: Gagal sinkron ke database cloud (' + error.message + '). Data diperbarui di sesi aktif.', 'warning');
      } else {
        showToast(`Penugasan roster untuk ${nama} (${tanggal}) berhasil diperbarui!`, 'success');
      }
    } catch (saveErr) {
      console.warn('[Supabase Update Roster Exception]', saveErr);
      showToast('Data berhasil diperbarui di sesi memori lokal.', 'info');
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.innerHTML = '<svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"></path></svg><span>Simpan Perubahan Roster</span>';
      }
    }
  } else {
    showToast(`Penugasan roster untuk ${nama} (${tanggal}) berhasil diperbarui!`, 'success');
  }

  toggleModal('modal-edit-roster', false);
  renderDatabaseRosterTable();
}

// Registrasi ke window object
window.openEditRosterModal = openEditRosterModal;
window.handleEditRosterKodeChange = handleEditRosterKodeChange;
window.setQuickEditKode = setQuickEditKode;
window.handleSaveEditRoster = handleSaveEditRoster;
window.renderRosterPagination = renderRosterPagination;
window.goToRosterPage = goToRosterPage;
window.changeRosterPageSize = changeRosterPageSize;
window.handleRosterSearchChange = handleRosterSearchChange;
window.handleRosterFilterChange = handleRosterFilterChange;


// ==============================================================================
// DATA MASTER ARMADA (LUBETRUCK & WATER TRUCK) & PENUGASAN CLUSTER
// ==============================================================================
let armadaIdToDelete = null;

function renderMasterArmadaTable() {
  const tbody = document.getElementById('master-armada-tbody');
  const thSelect = document.getElementById('th-armada-select');
  const selectAllCheckbox = document.getElementById('armada-select-all');
  if (!tbody) return;

  const typeFilter = (typeof getEffectiveFilterValue === 'function')
    ? getEffectiveFilterValue('master-armada', 'filter-armada-type', 'ALL')
    : (document.getElementById('filter-armada-type')?.value || 'ALL');
  const clusterFilter = (typeof getEffectiveFilterValue === 'function')
    ? getEffectiveFilterValue('master-armada', 'filter-armada-cluster', 'ALL')
    : (document.getElementById('filter-armada-cluster')?.value || 'ALL');
  const search = (document.getElementById('search-armada-input')?.value || '').toLowerCase().trim();

  let list = state.masterArmada || [];
  if (typeFilter !== 'ALL') {
    list = list.filter(a => (a.typeUnit || a.tipe || '').toLowerCase() === typeFilter.toLowerCase());
  }
  if (clusterFilter !== 'ALL') {
    list = list.filter(a => isClusterMatchFilter(a.cluster, clusterFilter));
  }
  if (search) {
    list = list.filter(a =>
      (a.unit && a.unit.toLowerCase().includes(search)) ||
      (a.typeUnit && a.typeUnit.toLowerCase().includes(search)) ||
      (a.cluster && a.cluster.toLowerCase().includes(search))
    );
  }

  if (thSelect) {
    if (state.isArmadaSelectMode) thSelect.classList.remove('hidden');
    else thSelect.classList.add('hidden');
  }

  tbody.innerHTML = '';
  if (list.length === 0) {
    tbody.innerHTML = `<tr><td colspan="${state.isArmadaSelectMode ? 7 : 6}" class="py-8 text-center text-slate-400 italic font-medium">Tidak ada data armada yang sesuai filter</td></tr>`;
    return;
  }

  let allChecked = true;
  list.forEach((a, idx) => {
    const isChecked = state.selectedArmadaIds.has(a.id);
    if (!isChecked) allChecked = false;

    const isLt = (a.typeUnit === 'Lubetruck');
    const tr = document.createElement('tr');
    tr.className = `hover:bg-slate-50 transition font-medium ${isChecked ? 'bg-amber-50/60' : ''}`;
    tr.innerHTML = `
      ${state.isArmadaSelectMode ? `
        <td class="py-2.5 px-3 text-center">
          <input 
            type="checkbox" 
            value="${a.id}" 
            ${isChecked ? 'checked' : ''} 
            onchange="toggleSelectArmadaRow('${a.id}', this.checked)" 
            class="w-4 h-4 rounded text-brand-600 focus:ring-brand-500 cursor-pointer"
          >
        </td>
      ` : ''}
      <td class="py-3 px-4 text-center font-mono text-[11px] text-slate-400">${idx + 1}</td>
      <td class="py-3 px-4 font-mono font-bold text-slate-900 text-sm">
        <span class="px-2 py-0.5 rounded-lg ${isLt ? 'bg-emerald-100 text-emerald-950 font-black' : 'bg-cyan-100 text-cyan-950 font-black'}">
          ${a.unit}
        </span>
      </td>
      <td class="py-3 px-4 font-bold text-slate-700">
        <span class="inline-flex items-center space-x-1.5">
          <span>${isLt ? '🛢️' : '💧'}</span>
          <span>${a.typeUnit || 'Lubetruck'}</span>
        </span>
      </td>
      <td class="py-3 px-4 font-semibold text-slate-800">
        <span class="inline-block px-2.5 py-1 rounded-full text-xs font-bold ${getClusterBadgeClass(a.cluster)}">
          KGU ${a.cluster}
        </span>
      </td>
      <td class="py-3 px-4 text-center">
        <span class="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-extrabold ${a.status === 'Aktif' ? 'bg-emerald-100 text-emerald-800 border border-emerald-200' : (a.status === 'Standby' ? 'bg-amber-100 text-amber-800 border border-amber-200' : 'bg-rose-100 text-rose-800 border border-rose-200')}">
          ${a.status || 'Aktif'}
        </span>
      </td>
      <td class="py-3 px-4 text-center">
        <div class="flex items-center justify-center space-x-1.5">
          <button type="button" onclick="openEditArmadaModal('${a.id}')"
            class="p-1.5 rounded-lg text-slate-400 hover:text-emerald-700 hover:bg-emerald-50 transition cursor-pointer" title="Edit Armada">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"></path>
            </svg>
          </button>
          <button type="button" onclick="promptDeleteMasterArmada('${a.id}')"
            class="p-1.5 rounded-lg text-slate-400 hover:text-rose-700 hover:bg-rose-50 transition cursor-pointer" title="Hapus Armada">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path>
            </svg>
          </button>
        </div>
      </td>
    `;
    tbody.appendChild(tr);
  });

  if (selectAllCheckbox) {
    selectAllCheckbox.checked = (list.length > 0 && allChecked);
  }
}

function getClusterBadgeClass(clusterName) {
  const c = (clusterName || '').toLowerCase();
  if (c.includes('selatan')) return 'bg-emerald-50 text-emerald-800 border border-emerald-200';
  if (c.includes('tengah')) return 'bg-blue-50 text-blue-800 border border-blue-200';
  if (c.includes('utara')) return 'bg-purple-50 text-purple-800 border border-purple-200';
  if (c.includes('rom')) return 'bg-amber-50 text-amber-800 border border-amber-200';
  return 'bg-slate-100 text-slate-700 border border-slate-200';
}

function openAddArmadaModal(defaultCluster = 'Selatan', defaultType = 'Lubetruck') {
  const modal = document.getElementById('modal-armada-form');
  if (!modal) return;
  document.getElementById('armada-form-id').value = '';
  document.getElementById('armada-modal-title').textContent = 'Tambah Armada Baru';
  document.getElementById('armada-form-unit').value = '';
  document.getElementById('armada-form-type').value = defaultType;

  const clusterSelect = document.getElementById('armada-form-cluster');
  if (clusterSelect) {
    const cleanClust = defaultCluster ? defaultCluster.replace(/^KGU\s+/i, '').trim() : 'Selatan';
    clusterSelect.value = cleanClust;
    if (!clusterSelect.value) clusterSelect.value = 'Selatan';
  }

  document.getElementById('armada-form-status').value = 'Aktif';
  toggleModal('modal-armada-form', true);
}

function openEditArmadaModal(id) {
  const a = (state.masterArmada || []).find(item => String(item.id) === String(id));
  if (!a) return;
  document.getElementById('armada-form-id').value = a.id;
  document.getElementById('armada-modal-title').textContent = 'Edit Data Armada';
  document.getElementById('armada-form-unit').value = a.unit;
  document.getElementById('armada-form-type').value = a.typeUnit || 'Lubetruck';
  const cleanArmCluster = String(a.cluster || 'Selatan').replace(/^KGU\s+/i, '').trim() || 'Selatan';
  document.getElementById('armada-form-cluster').value = cleanArmCluster;
  document.getElementById('armada-form-status').value = a.status || 'Aktif';
  toggleModal('modal-armada-form', true);
}

async function handleSaveArmada(e) {
  if (e && e.preventDefault) e.preventDefault();
  if (state.currentUser?.role !== "admin") {
    showToast("Akses ditolak: Hanya Admin yang dapat mengelola Master Data Armada!", "error");
    return;
  }

  const id = document.getElementById("armada-form-id")?.value;
  const unit = document.getElementById("armada-form-unit")?.value?.trim().toUpperCase();
  const typeUnit = document.getElementById("armada-form-type")?.value || "Lubetruck";
  const clusterRaw = document.getElementById("armada-form-cluster")?.value || "Selatan";
  const cluster = clusterRaw.replace(/^KGU\s+/i, "").trim();
  const status = document.getElementById("armada-form-status")?.value || "Aktif";

  if (!unit) {
    showToast("Nomor lambung / unit armada wajib diisi!", "warning");
    return;
  }

  if (!state.masterArmada) state.masterArmada = [];

  let targetId = id;
  let isNew = false;
  if (id) {
    const existing = state.masterArmada.find(item => String(item.id) === String(id));
    if (existing) {
      existing.unit = unit;
      existing.typeUnit = typeUnit;
      existing.cluster = cluster;
      existing.status = status;
      showToast(`Armada ${unit} berhasil diperbarui ke KGU ${cluster}!`, "success");
    }
  } else {
    const duplicate = state.masterArmada.some(item => item.unit.toUpperCase() === unit);
    if (duplicate) {
      showToast(`Armada ${unit} sudah terdaftar di Data Master! Gunakan tombol Edit jika ingin mengubah kluster.`, "warning");
      return;
    }

    targetId = "ARM-" + Date.now();
    isNew = true;
    const newArmada = {
      id: targetId,
      unit,
      typeUnit,
      cluster,
      status
    };
    state.masterArmada.push(newArmada);
    showToast(`Armada ${unit} (${typeUnit}) berhasil ditambahkan ke KGU ${cluster}!`, "success");
  }

  // 1. Simpan ke local storage
  safeStorage.setItem("SE_MASTER_ARMADA", JSON.stringify(state.masterArmada));

  // 2. Simpan langsung ke Supabase tabel master_armada (mencegah kembali ke kluster lama saat refresh)
  let cloudSynced = false;
  if (state.supabaseClient) {
    const supaPayload = {
      id: targetId || ("ARM-" + unit),
      unit: unit,
      type_unit: typeUnit,
      cluster: cluster,
      status: status,
      updated_at: new Date().toISOString()
    };
    try {
      const res = await state.supabaseClient
        .from("master_armada")
        .upsert(supaPayload, { onConflict: "unit" });
      if (!res.error) {
        cloudSynced = true;
        console.log("[Supabase Save Armada OK via onConflict unit]", unit, cluster);
      } else {
        console.warn("[Supabase Save Armada onConflict unit warning]", res.error);
        const resId = await state.supabaseClient
          .from("master_armada")
          .upsert(supaPayload, { onConflict: "id" });
        if (!resId.error) {
          cloudSynced = true;
          console.log("[Supabase Save Armada OK via onConflict id]", unit, cluster);
        } else {
          console.error("[Supabase Save Armada Error]", res.error, resId.error);
          showToast(`Tersimpan di lokal, namun sinkron cloud armada gagal: ${res.error.message || ""}`, "warning");
        }
      }
    } catch (supaErr) {
      console.error("[Supabase Save Armada Exception]", supaErr);
      showToast("Tersimpan di lokal (Gagal koneksi cloud)", "warning");
    }
  }

  // 3. Sinkronkan penugasan kluster dinamis dan tabel armada_clusters di cloud
  await syncClusterAssignedFromMasterArmada();
  saveDatabaseSync();

  // 4. Tutup modal & render tabel
  toggleModal("modal-armada-form", false);
  renderMasterArmadaTable();

  // 5. Refresh tabel jadwal jika aktif
  if (typeof renderLtScheduleTable === "function") renderLtScheduleTable();
  if (typeof renderWtScheduleTable === "function") renderWtScheduleTable();
  if (typeof renderManpowerDashboard === "function") renderManpowerDashboard();
  // 6. Sinkronisasi realtime master_armada sudah ditangani langsung oleh listener postgres_changes (tanpa JOB_SIGNAL yang memicu HTTP 406)
}
async function syncClusterAssignedFromMasterArmada(skipSupabaseUpsert = true) {
  if (!state.masterArmada || !Array.isArray(state.masterArmada)) return;
  const baseClusters = ['Selatan', 'Tengah', 'Utara', 'ROM', 'Workshop', 'Outpit Selatan', 'Outpit Tengah', 'Outpit Utara'];
  const allClusters = [...baseClusters];
  state.masterArmada.forEach(a => {
    const c = (a.cluster || '').trim();
    if (c && !allClusters.some(x => x.toLowerCase() === c.toLowerCase())) {
      allClusters.push(c);
    }
  });

  if (!state.clusterLtAssigned) state.clusterLtAssigned = {};
  if (!state.clusterWtAssigned) state.clusterWtAssigned = {};

  const upsertPayload = [];

  allClusters.forEach(c => {
    const cleanC = c.replace(/^KGU\s+/i, '').trim().toLowerCase();

    const parentC = getParentCluster(c).toLowerCase();

    // Lubetruck Aktif murni dari Master Data (mencakup sub-cluster maupun cluster utama)
    const ltUnits = state.masterArmada
      .filter(a => {
        const isLt = (a.typeUnit === 'Lubetruck' || a.tipe === 'Lubetruck' || (a.unit && a.unit.toUpperCase().startsWith('LT')));
        if (!isLt) return false;
        const isActive = (a.status === 'Aktif' || !a.status || a.status === 'Operasional') && (a.statusAktif !== false);
        if (!isActive) return false;

        const aClean = (a.cluster || '').replace(/^KGU\s+/i, '').trim().toLowerCase();
        const aParent = getParentCluster(a.cluster).toLowerCase();
        return (aClean === cleanC) || (aParent === cleanC) || (aParent === parentC);
      })
      .map(a => a.unit)
      .sort();
    state.clusterLtAssigned[c] = ltUnits.join(', ');

    // Water Truck Aktif murni dari Master Data (mencakup sub-cluster maupun cluster utama)
    const wtUnits = state.masterArmada
      .filter(a => {
        const isWt = (a.typeUnit === 'Water Truck' || a.tipe === 'Water Truck' || (a.unit && a.unit.toUpperCase().startsWith('WT')));
        if (!isWt) return false;
        const isActive = (a.status === 'Aktif' || !a.status || a.status === 'Operasional') && (a.statusAktif !== false);
        if (!isActive) return false;

        const aClean = (a.cluster || '').replace(/^KGU\s+/i, '').trim().toLowerCase();
        const aParent = getParentCluster(a.cluster).toLowerCase();
        return (aClean === cleanC) || (aParent === cleanC) || (aParent === parentC);
      })
      .map(a => a.unit)
      .sort();
    state.clusterWtAssigned[c] = wtUnits.join(', ');

    upsertPayload.push({
      cluster_name: c,
      armada_type: 'LT',
      assigned_units: state.clusterLtAssigned[c] || '',
      updated_at: new Date().toISOString()
    });
    upsertPayload.push({
      cluster_name: c,
      armada_type: 'WT',
      assigned_units: state.clusterWtAssigned[c] || '',
      updated_at: new Date().toISOString()
    });
  });

  safeStorage.setItem('SE_CLUSTER_LT', JSON.stringify(state.clusterLtAssigned));
  safeStorage.setItem('SE_CLUSTER_WT', JSON.stringify(state.clusterWtAssigned));

  // Sinkronisasi otomatis ke Supabase armada_clusters jika online
  if (!skipSupabaseUpsert && state.supabaseClient && upsertPayload.length > 0) {
    try {
      await state.supabaseClient.from('armada_clusters').upsert(upsertPayload, { onConflict: 'cluster_name,armada_type' });
      console.log('[Supabase Sync] armada_clusters sukses disinkronkan dari master_armada!');
    } catch (err) {
      console.error('[Supabase Sync] Gagal upsert armada_clusters:', err);
    }
  }

  // Re-render UI jadwal jika sedang aktif
  if (typeof renderLtScheduleTable === 'function' && (state.activeTab === 'lt-schedule' || state.activeTab === 'schedule-lt')) renderLtScheduleTable();
  if (typeof renderWtScheduleTable === 'function' && (state.activeTab === 'wt-schedule' || state.activeTab === 'schedule-wt')) renderWtScheduleTable();
  if (typeof renderManpowerDashboard === 'function' && state.activeTab === 'dashboard') renderManpowerDashboard();
}

function promptDeleteMasterArmada(id) {
  armadaIdToDelete = id;
  const a = (state.masterArmada || []).find(item => String(item.id) === String(id));
  if (!a) return;

  if (confirm(`Apakah Anda yakin ingin menghapus armada ${a.unit} (${a.typeUnit}) dari Data Master?`)) {
    executeDeleteMasterArmada();
  }
}

async function executeDeleteMasterArmada() {
  if (!armadaIdToDelete) return;
  const a = (state.masterArmada || []).find(item => String(item.id) === String(armadaIdToDelete));
  const unitName = a ? a.unit : 'Armada';
  const targetId = armadaIdToDelete;
  const targetUnit = a ? a.unit : null;

  state.masterArmada = (state.masterArmada || []).filter(item => String(item.id) !== String(targetId));
  state.selectedArmadaIds.delete(targetId);
  armadaIdToDelete = null;

  safeStorage.setItem('SE_MASTER_ARMADA', JSON.stringify(state.masterArmada));
  syncClusterAssignedFromMasterArmada();
  saveDatabaseSync();

  // Hapus permanen dari Supabase master_armada
  if (state.supabaseClient) {
    try {
      if (targetId) {
        await state.supabaseClient.from('master_armada').delete().eq('id', targetId);
      }
      if (targetUnit) {
        await state.supabaseClient.from('master_armada').delete().eq('unit', targetUnit);
      }
      console.log('[Supabase Delete Armada OK]', targetId, targetUnit);
    } catch (supaErr) {
      console.error('[Supabase Delete Armada Error]', supaErr);
    }
  }

  showToast(`Armada ${unitName} berhasil dihapus dari sistem & database cloud!`, 'info');
  renderMasterArmadaTable();
}

function toggleArmadaSelectMode() {
  state.isArmadaSelectMode = !state.isArmadaSelectMode;
  const btn = document.getElementById('btn-toggle-select-armada');
  const text = document.getElementById('btn-toggle-select-armada-text');
  const bar = document.getElementById('armada-bulk-actions-bar');

  if (state.isArmadaSelectMode) {
    if (btn) btn.className = 'px-3.5 py-2 rounded-xl bg-amber-100 text-amber-900 border border-amber-300 font-bold text-xs flex items-center space-x-1.5 transition cursor-pointer shadow-2xs';
    if (text) text.textContent = 'Keluar Mode Pilih';
    if (bar) bar.classList.remove('hidden');
  } else {
    if (btn) btn.className = 'px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs flex items-center space-x-1.5 transition cursor-pointer shadow-2xs';
    if (text) text.textContent = 'Akses Edit / Pilih Masal';
    if (bar) bar.classList.add('hidden');
    state.selectedArmadaIds.clear();
  }
  updateArmadaSelectedCount();
  renderMasterArmadaTable();
}

function toggleSelectArmadaRow(id, isChecked) {
  if (isChecked) state.selectedArmadaIds.add(id);
  else state.selectedArmadaIds.delete(id);
  updateArmadaSelectedCount();
  renderMasterArmadaTable();
}

function toggleSelectAllArmada(isChecked) {
  const typeFilter = (typeof getEffectiveFilterValue === 'function')
    ? getEffectiveFilterValue('master-armada', 'filter-armada-type', 'ALL')
    : (document.getElementById('filter-armada-type')?.value || 'ALL');
  const clusterFilter = (typeof getEffectiveFilterValue === 'function')
    ? getEffectiveFilterValue('master-armada', 'filter-armada-cluster', 'ALL')
    : (document.getElementById('filter-armada-cluster')?.value || 'ALL');
  const search = (document.getElementById('search-armada-input')?.value || '').toLowerCase().trim();

  let list = state.masterArmada || [];
  if (typeFilter !== 'ALL') list = list.filter(a => (a.typeUnit || a.tipe || '').toLowerCase() === typeFilter.toLowerCase());
  if (clusterFilter !== 'ALL') list = list.filter(a => isClusterMatchFilter(a.cluster, clusterFilter));
  if (search) list = list.filter(a => (a.unit && a.unit.toLowerCase().includes(search)) || (a.cluster && a.cluster.toLowerCase().includes(search)));

  if (isChecked) {
    list.forEach(a => state.selectedArmadaIds.add(a.id));
  } else {
    list.forEach(a => state.selectedArmadaIds.delete(a.id));
  }
  updateArmadaSelectedCount();
  renderMasterArmadaTable();
}

function updateArmadaSelectedCount() {
  const countEl = document.getElementById('armada-selected-count');
  if (countEl) countEl.textContent = `${state.selectedArmadaIds.size} Armada Terpilih`;
}

function promptBulkDeleteArmada() {
  if (state.selectedArmadaIds.size === 0) {
    showToast('Pilih minimal 1 armada untuk dihapus!', 'warning');
    return;
  }
  if (confirm(`Apakah Anda yakin ingin menghapus ${state.selectedArmadaIds.size} armada terpilih secara permanen?`)) {
    executeBulkDeleteArmada();
  }
}

async function executeBulkDeleteArmada() {
  const selectedIds = Array.from(state.selectedArmadaIds);
  const targets = (state.masterArmada || []).filter(a => selectedIds.includes(a.id));
  const idsToDelete = targets.map(a => a.id).filter(Boolean);
  const unitsToDelete = targets.map(a => a.unit).filter(Boolean);
  const total = targets.length || selectedIds.length;

  state.masterArmada = (state.masterArmada || []).filter(a => !state.selectedArmadaIds.has(a.id));
  state.selectedArmadaIds.clear();

  safeStorage.setItem('SE_MASTER_ARMADA', JSON.stringify(state.masterArmada));
  syncClusterAssignedFromMasterArmada();
  saveDatabaseSync();

  // Hapus permanen dari Supabase master_armada
  if (state.supabaseClient) {
    try {
      const chunkSize = 100;
      if (idsToDelete.length > 0) {
        for (let i = 0; i < idsToDelete.length; i += chunkSize) {
          const chunk = idsToDelete.slice(i, i + chunkSize);
          await state.supabaseClient.from('master_armada').delete().in('id', chunk);
        }
      }
      if (unitsToDelete.length > 0) {
        for (let i = 0; i < unitsToDelete.length; i += chunkSize) {
          const chunk = unitsToDelete.slice(i, i + chunkSize);
          await state.supabaseClient.from('master_armada').delete().in('unit', chunk);
        }
      }
      console.log('[Supabase Bulk Delete Armada OK]', total, 'unit');
    } catch (supaErr) {
      console.error('[Supabase Bulk Delete Armada Error]', supaErr);
    }
  }

  showToast(`Berhasil menghapus ${total} data armada dari sistem & cloud!`, 'success');
  cancelArmadaSelectMode();
  renderMasterArmadaTable();
}

function cancelArmadaSelectMode() {
  state.isArmadaSelectMode = false;
  state.selectedArmadaIds.clear();
  const btn = document.getElementById('btn-toggle-select-armada');
  const text = document.getElementById('btn-toggle-select-armada-text');
  const bar = document.getElementById('armada-bulk-actions-bar');
  if (btn) btn.className = 'px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs flex items-center space-x-1.5 transition cursor-pointer shadow-2xs';
  if (text) text.textContent = 'Akses Edit / Pilih Masal';
  if (bar) bar.classList.add('hidden');
  updateArmadaSelectedCount();
  renderMasterArmadaTable();
}

function openImportArmadaModal() {
  toggleModal('modal-import-armada', true);
}

function downloadMasterArmadaTemplate() {
  showToast('Membuat template Excel Master Armada...', 'info');
  const headers = ['NO', 'UNIT', 'TYPE UNIT', 'CLUSTER', 'STATUS OPERASIONAL'];
  const sampleData = [
    ['1', 'LT2510', 'Lubetruck', 'Utara', 'Aktif'],
    ['2', 'LT2514', 'Lubetruck', 'Tengah', 'Aktif'],
    ['3', 'LT2535', 'Lubetruck', 'Selatan', 'Aktif'],
    ['4', 'WT101', 'Water Truck', 'Selatan', 'Aktif'],
    ['5', 'WT102', 'Water Truck', 'Tengah', 'Aktif']
  ];

  let excelBlob = null;
  if (typeof XLSX !== 'undefined') {
    try {
      const ws = XLSX.utils.aoa_to_sheet([headers, ...sampleData]);
      ws['!cols'] = [{ wch: 6 }, { wch: 14 }, { wch: 18 }, { wch: 16 }, { wch: 22 }];
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'MASTER_ARMADA');
      const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
      excelBlob = new Blob([wbout], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    } catch (err) {
      console.warn('[Armada Template] SheetJS build error:', err);
    }
  }

  const csvContent = [headers, ...sampleData].map(row => row.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
  triggerUniversalDownload({
    fileName: 'TEMPLATE_DATA_MASTER_ARMADA.xlsx',
    staticPath: './TEMPLATE_DATA_MASTER_ARMADA.xlsx',
    blobData: excelBlob,
    csvContent: csvContent
  });
  showToast('Template Excel Data Master Armada berhasil diunduh!', 'success');
}

function handleArmadaImportFile(e) {
  const files = e.target.files;
  if (files && files.length > 0) {
    processArmadaFile(files[0]);
  }
}

function processArmadaFile(file) {
  if (typeof XLSX === 'undefined') {
    showToast('Library SheetJS belum siap!', 'error');
    return;
  }
  const label = document.getElementById('armada-import-file-label');
  if (label) label.textContent = `File: ${file.name} (${(file.size / 1024).toFixed(1)} KB)`;

  const reader = new FileReader();
  reader.onload = async function (e) {
    try {
      const data = e.target.result;
      const workbook = XLSX.read(data, { type: 'binary' });
      const firstSheet = workbook.SheetNames[0];
      const rawRows = XLSX.utils.sheet_to_json(workbook.Sheets[firstSheet], { header: 1, defval: '' });

      if (!rawRows || rawRows.length < 2) {
        showToast('Format Excel tidak sesuai atau data kosong!', 'warning');
        return;
      }

      let headerRowIdx = -1, colUnit = -1, colType = -1, colCluster = -1, colStatus = -1;
      for (let r = 0; r < Math.min(rawRows.length, 5); r++) {
        const rowUpper = rawRows[r].map(c => String(c).trim().toUpperCase());
        const uIdx = rowUpper.findIndex(c => c.includes('UNIT') || c.includes('LAMBUNG'));
        if (uIdx !== -1) {
          headerRowIdx = r;
          colUnit = uIdx;
          colType = rowUpper.findIndex(c => c.includes('TYPE') || c.includes('TIPE') || c.includes('JENIS'));
          colCluster = rowUpper.findIndex(c => c.includes('CLUSTER') || c.includes('AREA') || c.includes('KGU'));
          colStatus = rowUpper.findIndex(c => c.includes('STATUS'));
          break;
        }
      }

      if (headerRowIdx === -1) {
        headerRowIdx = 0;
        colUnit = 1; colType = 2; colCluster = 3; colStatus = 4;
      }

      let importedCount = 0;
      for (let r = headerRowIdx + 1; r < rawRows.length; r++) {
        const row = rawRows[r];
        if (!row || row.length === 0) continue;
        const unit = String(row[colUnit] || '').trim().toUpperCase();
        if (!unit) continue;

        let typeUnit = (colType !== -1 && row[colType]) ? String(row[colType]).trim() : '';
        if (unit.startsWith('WT') || typeUnit.toLowerCase().includes('water')) typeUnit = 'Water Truck';
        else typeUnit = 'Lubetruck';

        let cluster = (colCluster !== -1 && row[colCluster]) ? String(row[colCluster]).trim() : 'Selatan';
        cluster = cluster.replace(/^KGU\s+/i, '').trim();

        let status = (colStatus !== -1 && row[colStatus]) ? String(row[colStatus]).trim() : 'Aktif';

        const existingIdx = state.masterArmada.findIndex(item => item.unit.toUpperCase() === unit);
        if (existingIdx !== -1) {
          state.masterArmada[existingIdx].typeUnit = typeUnit;
          state.masterArmada[existingIdx].cluster = cluster;
          state.masterArmada[existingIdx].status = status;
        } else {
          state.masterArmada.push({
            id: 'ARM-' + Date.now() + '-' + r,
            unit,
            typeUnit,
            cluster,
            status
          });
        }
        importedCount++;
      }

      safeStorage.setItem('SE_MASTER_ARMADA', JSON.stringify(state.masterArmada));
      syncClusterAssignedFromMasterArmada();
      if (state.supabaseClient && state.masterArmada.length > 0) {
        try {
          const supaArmadaPayload = state.masterArmada.map(a => ({
            id: a.id || ("ARM-" + a.unit),
            unit: a.unit,
            type_unit: a.typeUnit || (a.unit.startsWith("WT") ? "Water Truck" : "Lubetruck"),
            cluster: (a.cluster || "Selatan").replace(/^KGU\s+/i, "").trim(),
            status: a.status || "Aktif",
            updated_at: new Date().toISOString()
          }));
          await state.supabaseClient.from("master_armada").upsert(supaArmadaPayload, { onConflict: "unit" });
          console.log("[Supabase Sync] Import armada berhasil disinkronkan ke master_armada cloud.");
        } catch (supaErr) {
          console.warn("[Supabase Sync Import Armada Warning]", supaErr);
        }
      }
      saveDatabaseSync();

      toggleModal('modal-import-armada', false);
      renderMasterArmadaTable();
      showToast(`Berhasil mengimpor ${importedCount} data armada!`, 'success');
    } catch (err) {
      console.error('[Import Armada Error]', err);
      showToast('Gagal memproses file: ' + err.message, 'error');
    }
  };
  reader.readAsBinaryString(file);
}

// Modal Kelola Armada langsung dari Header Cluster di Jadwal
function openClusterArmadaModal(clusterName, targetType = 'LT') {
  const modal = document.getElementById('modal-cluster-armada-detail');
  if (!modal) return;

  const isWt = (targetType === 'WT');
  const titleEl = document.getElementById('cluster-armada-detail-title');
  const subEl = document.getElementById('cluster-armada-detail-subtitle');
  const chipsCont = document.getElementById('cluster-armada-chips-container');
  const btnAdd = document.getElementById('btn-cluster-armada-add-new');

  const isRom = (clusterName || '').toUpperCase() === 'ROM';
  const clusterDisplay = isRom ? 'ROM Area' : `KGU ${clusterName}`;
  if (titleEl) titleEl.textContent = `Armada Bertugas di ${clusterDisplay}`;
  if (subEl) subEl.textContent = `${clusterDisplay} • ${isWt ? 'Water Truck (WT)' : 'Lubetruck (LT)'}`;

  if (btnAdd) {
    btnAdd.onclick = () => {
      toggleModal('modal-cluster-armada-detail', false);
      openAddArmadaModal(clusterName, isWt ? 'Water Truck' : 'Lubetruck');
    };
  }

  if (chipsCont) {
    chipsCont.innerHTML = '';
    const clusterClean = (clusterName || '').replace(/^KGU\s+/i, '').trim().toLowerCase();
    const parentCluster = getParentCluster(clusterName).toLowerCase();
    const armadas = (state.masterArmada || []).filter(a => {
      const aClean = (a.cluster || '').replace(/^KGU\s+/i, '').trim().toLowerCase();
      const aParent = getParentCluster(a.cluster).toLowerCase();
      const matchCluster = (aClean === clusterClean) || (aParent === parentCluster) || (aClean === parentCluster);
      const matchType = isWt
        ? ((a.typeUnit || '').toLowerCase().includes('water') || a.unit.startsWith('WT'))
        : ((a.typeUnit || '').toLowerCase().includes('lube') || a.unit.startsWith('LT'));
      return matchCluster && matchType;
    });

    if (armadas.length === 0) {
      chipsCont.innerHTML = `<span class="text-xs text-slate-400 italic">Belum ada armada ${isWt ? 'WT' : 'LT'} terdaftar di ${clusterDisplay}.</span>`;
    } else {
      armadas.forEach(a => {
        const chip = document.createElement('div');
        chip.className = `px-3 py-1.5 rounded-xl font-mono text-xs font-black flex items-center space-x-2 border shadow-2xs ${isWt ? 'bg-cyan-50 border-cyan-300 text-cyan-950' : 'bg-emerald-50 border-emerald-300 text-emerald-950'}`;
        chip.innerHTML = `
          <span>${isWt ? '💧' : '🛢️'} ${a.unit}</span>
          <span class="text-[9px] font-sans px-1.5 py-0.5 rounded-full font-bold ${a.status === 'Aktif' ? 'bg-emerald-200 text-emerald-900' : 'bg-rose-200 text-rose-900'}">${a.status || 'Aktif'}</span>
          <button type="button" onclick="toggleModal('modal-cluster-armada-detail', false); openEditArmadaModal('${a.id}')" class="text-slate-400 hover:text-slate-700 ml-1 cursor-pointer" title="Edit">
            <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z"></path></svg>
          </button>
        `;
        chipsCont.appendChild(chip);
      });
    }
  }

  toggleModal('modal-cluster-armada-detail', true);
}

function goToMasterArmadaFromCluster() {
  toggleModal('modal-cluster-armada-detail', false);
  navigateTab('master-data');
  switchMasterSection('armada');
}

function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
window.escapeHtml = escapeHtml;

function renderMasterUnitsTable() {
  const tbody = document.getElementById('master-units-tbody');
  const thSelect = document.getElementById('th-units-select');
  const countBadge = document.getElementById('units-count-badge');
  const footerCount = document.getElementById('master-units-footer-count');
  if (!tbody) return;

  const typeFilter = (typeof getEffectiveFilterValue === 'function')
    ? getEffectiveFilterValue('master-units', 'filter-unit-type', 'ALL')
    : (document.getElementById('filter-unit-type')?.value || 'ALL');
  const clusterFilter = (typeof getEffectiveFilterValue === 'function')
    ? getEffectiveFilterValue('master-units', 'filter-unit-cluster', 'ALL')
    : (document.getElementById('filter-unit-cluster')?.value || 'ALL');
  const kategoriFilter = (typeof getEffectiveFilterValue === 'function')
    ? getEffectiveFilterValue('master-units', 'filter-unit-kategori', 'ALL')
    : (document.getElementById('filter-unit-kategori')?.value || 'ALL');
  const search = (document.getElementById('search-unit-input')?.value || '').toLowerCase().trim();

  let list = Array.isArray(state.masterUnits) ? state.masterUnits : [];
  const totalAll = list.length;

  // Sinkronkan opsi Tipe Unit secara dinamis dari isi data table unit
  const typeSelect = document.getElementById('filter-unit-type');
  if (typeSelect) {
    const curVal = typeSelect.value || 'ALL';
    const rawList = Array.isArray(state.masterUnits) ? state.masterUnits : [];
    const uniqueTypes = [...new Set(rawList.map(u => (u.type || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));

    const currentOptions = Array.from(typeSelect.options).map(o => o.value);
    const expectedOptions = ['ALL', ...uniqueTypes];
    const isMatch = currentOptions.length === expectedOptions.length && currentOptions.every((val, idx) => val.toUpperCase() === expectedOptions[idx].toUpperCase());

    if (!isMatch) {
      typeSelect.innerHTML = '<option value="ALL">All Tipe Unit</option>';
      uniqueTypes.forEach(t => {
        const opt = document.createElement('option');
        opt.value = t;
        opt.textContent = t;
        typeSelect.appendChild(opt);
      });
      if (uniqueTypes.some(t => t.toUpperCase() === curVal.toUpperCase())) {
        typeSelect.value = curVal;
      } else {
        typeSelect.value = 'ALL';
      }
    }
  }

  // Filter Data
  if (typeFilter !== 'ALL') {
    list = list.filter(u => (u.type || '').toUpperCase() === typeFilter.toUpperCase());
  }
  if (clusterFilter !== 'ALL') {
    list = list.filter(u => typeof isClusterMatchFilter === 'function' ? isClusterMatchFilter(u.cluster, clusterFilter) : (u.cluster || '').toUpperCase() === clusterFilter.toUpperCase());
  }
  if (kategoriFilter !== 'ALL') {
    list = list.filter(u => (u.kategori || '').toLowerCase() === kategoriFilter.toLowerCase());
  }
  if (search) {
    list = list.filter(u =>
      (u.lambung || '').toLowerCase().includes(search) ||
      (u.type || '').toLowerCase().includes(search) ||
      (u.lokasi && u.lokasi.toLowerCase().includes(search)) ||
      (u.cluster && u.cluster.toLowerCase().includes(search))
    );
  }

  const totalFiltered = list.length;

  // Update badges
  if (countBadge) {
    if (totalAll === 0) {
      countBadge.textContent = '0 Unit';
    } else if (totalFiltered === totalAll) {
      countBadge.textContent = `Total: ${totalAll.toLocaleString('id-ID')} Unit`;
    } else {
      countBadge.textContent = `${totalFiltered.toLocaleString('id-ID')} / ${totalAll.toLocaleString('id-ID')} Unit`;
    }
  }

  if (thSelect) {
    if (state.isUnitsSelectMode) thSelect.classList.remove('hidden');
    else thSelect.classList.add('hidden');
  }

  tbody.innerHTML = '';
  if (list.length === 0) {
    tbody.innerHTML = `<tr><td colspan="${state.isUnitsSelectMode ? 9 : 8}" class="py-8 text-center text-slate-400 italic text-[11px]">Tidak ada data unit yang cocok dengan filter atau database belum termuat.</td></tr>`;
    if (footerCount) footerCount.textContent = `Menampilkan 0 dari ${totalAll.toLocaleString('id-ID')} unit`;
    renderMasterUnitsPagination(0, 1);
    return;
  }

  // Pagination Calculation
  const pageSize = state.masterUnitsPageSize === 'ALL' ? list.length : (parseInt(state.masterUnitsPageSize, 10) || 50);
  const totalPages = Math.ceil(list.length / pageSize) || 1;
  if (state.masterUnitsPage > totalPages) state.masterUnitsPage = totalPages;
  if (state.masterUnitsPage < 1) state.masterUnitsPage = 1;

  const startIndex = (state.masterUnitsPage - 1) * pageSize;
  const endIndex = Math.min(startIndex + pageSize, list.length);
  const pagedList = list.slice(startIndex, endIndex);

  if (footerCount) {
    footerCount.textContent = `Menampilkan ${(startIndex + 1).toLocaleString('id-ID')} - ${endIndex.toLocaleString('id-ID')} dari ${totalFiltered.toLocaleString('id-ID')} unit (Total Keseluruhan: ${totalAll.toLocaleString('id-ID')})`;
  }

  const fragment = document.createDocumentFragment();
  let allChecked = true;

  pagedList.forEach((u, pageIdx) => {
    const globalIdx = startIndex + pageIdx;
    const isChecked = state.selectedUnitIds && state.selectedUnitIds.has && state.selectedUnitIds.has(u.id);
    if (!isChecked) allChecked = false;

    const tr = document.createElement('tr');
    tr.className = `hover:bg-slate-50/80 transition align-middle font-medium text-[11px] ${isChecked ? 'bg-amber-50/60' : ''}`;

    const tdCheck = state.isUnitsSelectMode ? `
      <td class="py-2.5 px-3 text-center">
        <input 
          type="checkbox" 
          value="${escapeHtml(u.id)}" 
          ${isChecked ? 'checked' : ''} 
          onchange="toggleSelectUnitRow('${escapeHtml(u.id)}', this.checked)" 
          class="w-4 h-4 rounded text-brand-600 focus:ring-brand-500 cursor-pointer"
        >
      </td>
    ` : '';

    const isCoal = (u.kategori || '').toLowerCase() === 'coal';
    const katBadge = `<span class="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold ${isCoal ? 'bg-amber-100 text-amber-900 border border-amber-200' : 'bg-slate-100 text-slate-700 border border-slate-200'}">${isCoal ? 'COAL' : 'NON-COAL'}</span>`;

    const statusBadge = `<span class="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold ${u.statusAktif ? 'bg-emerald-100 text-emerald-800 border border-emerald-200' : 'bg-rose-100 text-rose-800 border border-rose-200'}">&bull; ${u.statusAktif ? 'Aktif' : 'Non-Aktif'}</span>`;

    const clusterTxt = typeof formatClusterLabel === 'function' ? formatClusterLabel(u.cluster) : (u.cluster || '-');

    tr.innerHTML = `
      ${tdCheck}
      <td class="py-2 px-3 text-center text-slate-400 font-mono text-[8.5px] md:text-[9.5px] font-medium">${globalIdx + 1}</td>
      <td class="py-2 px-3 font-medium text-slate-800 text-[8.5px] md:text-[9.5px] truncate">${escapeHtml(u.type || '-')}</td>
      <td class="py-2 px-3 font-medium text-slate-900 text-[8.5px] md:text-[9.5px] font-mono truncate">${escapeHtml(u.lambung || '-')}</td>
      <td class="py-2 px-3 text-center">${katBadge}</td>
      <td class="py-2 px-3 text-slate-700 font-medium text-[8.5px] md:text-[9.5px] truncate">${escapeHtml(clusterTxt)}</td>
      <td class="py-2 px-3 text-slate-700 font-mono font-medium text-[8.5px] md:text-[9.5px] truncate">${escapeHtml(u.lokasi || '-')}</td>
      <td class="py-2.5 px-3 text-center">${statusBadge}</td>
      <td class="py-2.5 px-3 text-center space-x-1.5">
        <button type="button" onclick="openEditUnitModal('${escapeHtml(u.id)}')" class="p-1 rounded-lg text-slate-500 hover:text-brand-800 hover:bg-slate-100 transition inline-flex items-center justify-center cursor-pointer" title="Edit Unit">
          <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z"></path></svg>
        </button>
        <button type="button" onclick="promptDeleteMasterUnit('${escapeHtml(u.id)}')" class="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition inline-flex items-center justify-center cursor-pointer" title="Hapus Unit">
          <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg>
        </button>
      </td>
    `;
    fragment.appendChild(tr);
  });

  tbody.appendChild(fragment);

  const selectAllCheckbox = document.getElementById('units-select-all');
  if (selectAllCheckbox) {
    selectAllCheckbox.checked = (list.length > 0 && allChecked);
  }

  renderMasterUnitsPagination(totalPages, state.masterUnitsPage);
}

function changeMasterUnitsPageSize(newSize) {
  state.masterUnitsPageSize = newSize;
  state.masterUnitsPage = 1;
  renderMasterUnitsTable();
}

function goToMasterUnitsPage(pageNum) {
  state.masterUnitsPage = pageNum;
  renderMasterUnitsTable();
}

function renderMasterUnitsPagination(totalPages, currentPage) {
  const container = document.getElementById('master-units-pagination-controls');
  if (!container) return;

  if (totalPages <= 1) {
    container.innerHTML = '';
    return;
  }

  let html = '';
  // Prev button
  const prevDisabled = currentPage <= 1;
  html += `<button type="button" onclick="goToMasterUnitsPage(${currentPage - 1})" ${prevDisabled ? 'disabled' : ''} class="px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-semibold ${prevDisabled ? 'opacity-40 cursor-not-allowed bg-slate-50 text-slate-400' : 'bg-white text-slate-700 hover:bg-slate-100 cursor-pointer'}">Prev</button>`;

  // Page numbers (max 5 around current)
  let startP = Math.max(1, currentPage - 2);
  let endP = Math.min(totalPages, startP + 4);
  if (endP - startP < 4) {
    startP = Math.max(1, endP - 4);
  }

  if (startP > 1) {
    html += `<button type="button" onclick="goToMasterUnitsPage(1)" class="w-7 h-7 rounded-lg border border-slate-200 text-xs font-semibold bg-white text-slate-700 hover:bg-slate-100 cursor-pointer">1</button>`;
    if (startP > 2) html += `<span class="px-1 text-slate-400">...</span>`;
  }

  for (let p = startP; p <= endP; p++) {
    const isActive = p === currentPage;
    html += `<button type="button" onclick="goToMasterUnitsPage(${p})" class="w-7 h-7 rounded-lg text-xs font-bold ${isActive ? 'bg-brand-600 text-white shadow-2xs' : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 cursor-pointer'}">${p}</button>`;
  }

  if (endP < totalPages) {
    if (endP < totalPages - 1) html += `<span class="px-1 text-slate-400">...</span>`;
    html += `<button type="button" onclick="goToMasterUnitsPage(${totalPages})" class="w-7 h-7 rounded-lg border border-slate-200 text-xs font-semibold bg-white text-slate-700 hover:bg-slate-100 cursor-pointer">${totalPages}</button>`;
  }

  // Next button
  const nextDisabled = currentPage >= totalPages;
  html += `<button type="button" onclick="goToMasterUnitsPage(${currentPage + 1})" ${nextDisabled ? 'disabled' : ''} class="px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-semibold ${nextDisabled ? 'opacity-40 cursor-not-allowed bg-slate-50 text-slate-400' : 'bg-white text-slate-700 hover:bg-slate-100 cursor-pointer'}">Next</button>`;

  container.innerHTML = html;
}
function toggleUnitsSelectMode() {
  state.isUnitsSelectMode = !state.isUnitsSelectMode;
  const btnText = document.getElementById('btn-toggle-select-units-text');
  const btn = document.getElementById('btn-toggle-select-units');
  const bar = document.getElementById('units-bulk-actions-bar');

  if (state.isUnitsSelectMode) {
    if (btnText) btnText.textContent = 'Keluar Mode Pilih';
    if (btn) btn.className = 'px-3.5 py-2 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-900 font-bold text-xs flex items-center space-x-1.5 transition cursor-pointer shadow-2xs border border-amber-300';
    if (bar) bar.classList.remove('hidden');
  } else {
    if (btnText) btnText.textContent = 'Akses Edit / Pilih Masal';
    if (btn) btn.className = 'px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs flex items-center space-x-1.5 transition cursor-pointer shadow-2xs';
    if (bar) bar.classList.add('hidden');
    state.selectedUnitIds.clear();
  }
  renderMasterUnitsTable();
}

function cancelUnitsSelectMode() {
  state.isUnitsSelectMode = false;
  state.selectedUnitIds.clear();
  const btnText = document.getElementById('btn-toggle-select-units-text');
  const btn = document.getElementById('btn-toggle-select-units');
  const bar = document.getElementById('units-bulk-actions-bar');
  if (btnText) btnText.textContent = 'Akses Edit / Pilih Masal';
  if (btn) btn.className = 'px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs flex items-center space-x-1.5 transition cursor-pointer shadow-2xs';
  if (bar) bar.classList.add('hidden');
  renderMasterUnitsTable();
}

function toggleSelectUnitRow(unitId, checked) {
  if (checked) state.selectedUnitIds.add(unitId);
  else state.selectedUnitIds.delete(unitId);
  updateUnitsBulkActionBar();
}

function toggleSelectAllUnits(checked) {
  const typeFilter = (typeof getEffectiveFilterValue === 'function')
    ? getEffectiveFilterValue('master-units', 'filter-unit-type', 'ALL')
    : (document.getElementById('filter-unit-type')?.value || 'ALL');
  const clusterFilter = (typeof getEffectiveFilterValue === 'function')
    ? getEffectiveFilterValue('master-units', 'filter-unit-cluster', 'ALL')
    : (document.getElementById('filter-unit-cluster')?.value || 'ALL');
  const kategoriFilter = (typeof getEffectiveFilterValue === 'function')
    ? getEffectiveFilterValue('master-units', 'filter-unit-kategori', 'ALL')
    : (document.getElementById('filter-unit-kategori')?.value || 'ALL');
  const search = (document.getElementById('search-unit-input')?.value || '').toLowerCase().trim();

  let list = state.masterUnits;
  if (typeFilter !== 'ALL') list = list.filter(u => u.type.toUpperCase() === typeFilter.toUpperCase());
  if (clusterFilter !== 'ALL') list = list.filter(u => isClusterMatchFilter(u.cluster, clusterFilter));
  if (kategoriFilter !== 'ALL') list = list.filter(u => u.kategori === kategoriFilter);
  if (search) list = list.filter(u => u.lambung.toLowerCase().includes(search) || u.type.toLowerCase().includes(search));

  list.forEach(u => {
    if (checked) state.selectedUnitIds.add(u.id);
    else state.selectedUnitIds.delete(u.id);
  });
  renderMasterUnitsTable();
}

function updateUnitsBulkActionBar() {
  const countEl = document.getElementById('units-selected-count');
  if (countEl) countEl.textContent = `${state.selectedUnitIds.size} Unit Terpilih`;
}

function promptBulkDeleteUnits() {
  if (state.selectedUnitIds.size === 0) {
    showToast('Pilih setidaknya satu unit untuk dihapus!', 'warning');
    return;
  }
  const descEl = document.getElementById('bulk-units-delete-desc');
  if (descEl) {
    descEl.textContent = `Apakah Anda yakin ingin menghapus ${state.selectedUnitIds.size} unit yang dipilih dari database populasi unit?`;
  }
  toggleModal('modal-confirm-bulk-delete-units', true);
}

async function executeBulkDeleteUnits() {
  const selected = Array.from(state.selectedUnitIds || []).map(String);
  if (selected.length === 0) {
    showToast('Pilih setidaknya satu unit untuk dihapus!', 'warning');
    return;
  }

  const deleteCount = selected.length;
  const targets = (state.masterUnits || []).filter(u => selected.includes(String(u.id)) || (u.lambung && selected.includes(String(u.lambung).toUpperCase())));
  const idsToDelete = targets.map(u => u.id).filter(Boolean);
  const lambungsToDelete = targets.map(u => u.lambung).filter(Boolean);

  state.masterUnits = (state.masterUnits || []).filter(u => !selected.includes(String(u.id)) && (!u.lambung || !lambungsToDelete.includes(u.lambung)));
  safeStorage.setItem('SE_MASTER_UNITS', JSON.stringify(state.masterUnits));
  state.selectedUnitIds.clear();

  if (state.supabaseClient) {
    try {
      const chunkSize = 100;
      if (idsToDelete.length > 0) {
        for (let i = 0; i < idsToDelete.length; i += chunkSize) {
          const chunk = idsToDelete.slice(i, i + chunkSize);
          await state.supabaseClient.from('master_units').delete().in('id', chunk);
        }
      }
      if (lambungsToDelete.length > 0) {
        for (let i = 0; i < lambungsToDelete.length; i += chunkSize) {
          const chunk = lambungsToDelete.slice(i, i + chunkSize);
          await state.supabaseClient.from('master_units').delete().in('no_lambung', chunk);
        }
      }
      console.log('[Supabase Bulk Delete Master Units OK]', deleteCount, 'unit');
    } catch (supaErr) {
      console.error('[Bulk Delete Master Units Supabase Error]', supaErr);
    }
  }

  toggleModal('modal-confirm-bulk-delete-units', false);
  showToast(`Berhasil menghapus ${deleteCount} unit secara masal dari populasi!`, 'success');

  if (typeof cancelUnitsSelectMode === 'function') cancelUnitsSelectMode();
  renderMasterUnitsTable();
  if (typeof notifyDataChanged === 'function') notifyDataChanged();
}

function openImportUnitsModal() {
  state.parsedUnitsImportData = [];
  const previewBox = document.getElementById('units-import-preview-box');
  const fileLabel = document.getElementById('units-import-file-label');
  const saveBtn = document.getElementById('btn-save-imported-units');
  const fileInput = document.getElementById('input-units-import-file');

  if (previewBox) previewBox.classList.add('hidden');
  if (fileLabel) fileLabel.textContent = 'Mendukung format .xlsx, .xls, atau .csv (Maksimal 10MB)';
  if (saveBtn) saveBtn.disabled = true;
  if (fileInput) fileInput.value = '';

  toggleModal('modal-import-units', true);
}

async function saveImportedUnits() {
  const list = state.parsedUnitsImportData;
  if (!list || list.length === 0) return;

  const saveBtn = document.getElementById('btn-save-imported-units');
  if (saveBtn) {
    saveBtn.disabled = true;
    saveBtn.innerHTML = '<svg class="inline-block w-3.5 h-3.5 animate-spin mr-1" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"></path></svg> Menyimpan & Menyinkronkan...';
  }

  if (!state.masterUnits) state.masterUnits = [];
  let newCount = 0;
  let updateCount = 0;

  list.forEach(item => {
    const existingIdx = state.masterUnits.findIndex(u => (u.lambung || '').toUpperCase() === item.lambung.toUpperCase());
    if (existingIdx !== -1) {
      state.masterUnits[existingIdx].type = item.type;
      state.masterUnits[existingIdx].kategori = item.kategori;
      state.masterUnits[existingIdx].cluster = item.cluster;
      if (item.lokasi && item.lokasi !== '-') state.masterUnits[existingIdx].lokasi = item.lokasi;
      state.masterUnits[existingIdx].statusAktif = item.statusAktif;
      updateCount++;
    } else {
      state.masterUnits.push({
        id: 'UNIT-' + item.lambung,
        type: item.type,
        lambung: item.lambung,
        kategori: item.kategori,
        cluster: item.cluster,
        lokasi: item.lokasi || 'Pit Area',
        statusAktif: item.statusAktif
      });
      newCount++;
    }
  });

  safeStorage.setItem('SE_MASTER_UNITS', JSON.stringify(state.masterUnits));

  // SINKRONISASI KE SUPABASE (Tabel public.master_units)
  if (state.supabaseClient) {
    try {
      showToast(`Menyinkronkan ${list.length} unit ke Cloud Supabase...`, 'info');
      const supaRows = list.map(item => {
        const existing = state.masterUnits.find(u => (u.lambung || '').toUpperCase() === item.lambung.toUpperCase());
        const row = {
          no_lambung: item.lambung,
          type_model: item.type || 'PC210-10M0',
          kategori: item.kategori || 'coal',
          cluster: item.cluster || 'Selatan',
          lokasi: item.lokasi || existing?.lokasi || 'Pit Area',
          status: item.statusAktif ? 'Operasi' : 'Breakdown',
          status_aktif: item.statusAktif !== false,
          updated_at: new Date().toISOString()
        };
        if (existing?.id && !String(existing.id).startsWith('U-') && !String(existing.id).startsWith('UNIT-')) {
          row.id = existing.id;
        }
        return row;
      });

      const CHUNK = 50;
      let supaSuccessCount = 0;
      for (let i = 0; i < supaRows.length; i += CHUNK) {
        const chunk = supaRows.slice(i, i + CHUNK);
        const { data, error } = await state.supabaseClient
          .from('master_units')
          .upsert(chunk, { onConflict: 'no_lambung' })
          .select('id, no_lambung');
        if (error) {
          console.warn('[Supabase Units Upsert Error]', error);
        } else {
          supaSuccessCount += chunk.length;
          if (Array.isArray(data)) {
            data.forEach(d => {
              const u = state.masterUnits.find(m => (m.lambung || '').toUpperCase() === (d.no_lambung || '').toUpperCase());
              if (u && d.id) u.id = d.id;
            });
            safeStorage.setItem('SE_MASTER_UNITS', JSON.stringify(state.masterUnits));
          }
        }
      }
      console.log(`[Supabase Units Sync Success] ${supaSuccessCount}/${supaRows.length} unit berhasil tersimpan ke tabel master_units.`);
    } catch (supaErr) {
      console.warn('[Supabase Units Sync Exception]', supaErr);
    }
  }

  toggleModal('modal-import-units', false);
  if (typeof populateOrderUnitsDatalist === 'function') populateOrderUnitsDatalist();
  showToast(`Sukses! ${newCount} unit baru & ${updateCount} unit terupdate tersimpan di sistem & Cloud Supabase!`, 'success');
  if (saveBtn) {
    saveBtn.disabled = false;
    saveBtn.innerHTML = 'Simpan Data Unit Terpilih';
  }
  if (typeof notifyDataChanged === 'function') notifyDataChanged();
  if (typeof renderMasterUnitsTable === 'function') renderMasterUnitsTable();
}
window.saveImportedUnits = saveImportedUnits;

// Fungsi Mengambil Seluruh Data Master Populasi Unit dari Cloud Supabase
const MASTER_DATA_TTL_MS = 24 * 60 * 60 * 1000; // Cache TTL 24 Jam untuk Master Data (Hemat Kuota Log Supabase)
async function loadUnitsFromSupabase(force = false, showToastAlert = false) {
  if (!state.supabaseClient) {
    if (showToastAlert) showToast('Koneksi Supabase belum siap!', 'warning');
    return false;
  }
  // 1. Pulihkan dari cache lokal jika memori belum terisi
  if (!Array.isArray(state.masterUnits) || state.masterUnits.length === 0) {
    const cachedRaw = safeStorage.getItem('SE_MASTER_UNITS');
    if (cachedRaw) {
      try {
        const parsed = JSON.parse(cachedRaw);
        if (Array.isArray(parsed)) {
          state.masterUnits = parsed;
        }
      } catch (e) { }
    }
  }

  // In-memory session guard (60 dtk jika sudah diverifikasi pada boot ini) + 1-row Fingerprint Check saat boot/refresh
  const MASTER_UNITS_CACHE_VER = 'v4_cluster_sync';
  const hasValidUnitsCache = (
    safeStorage.getItem('SE_MASTER_UNITS_VER') === MASTER_UNITS_CACHE_VER &&
    Array.isArray(state.masterUnits) &&
    state.masterUnits.length > 0
  );
  if (!force && window._unitsVerifiedThisBoot && Array.isArray(state.masterUnits) && state.masterUnits.length > 0 && (Date.now() - (window._unitsLastVerifiedAt || 0) < 60000)) {
    state._unitsLoadedFromSupabase = true;
    console.log('[Supabase Session OK] Master Units terverifikasi pada boot ini (0 request):', state.masterUnits.length, 'unit');
    return true;
  }

  // Cek Fingerprint Server saat boot/refresh (0.2 KB, 1 indexed row) agar update dari perangkat/tab lain langsung terdeteksi
  let pendingUnitsFp = null;
  if (!force && typeof checkSupabaseTableFingerprint === 'function') {
    const fp = await checkSupabaseTableFingerprint('SE_MASTER_UNITS_FP', [{ table: 'master_units', tsCol: 'updated_at' }]);
    if (fp.ok) pendingUnitsFp = fp.signature;
    if (hasValidUnitsCache && fp.ok && fp.match) {
      window._unitsVerifiedThisBoot = true;
      window._unitsLastVerifiedAt = Date.now();
      state._unitsLoadedFromSupabase = true;
      try { safeStorage.setItem('SE_MASTER_UNITS_TS', String(Date.now())); } catch (eTs) { }
      if (typeof alignJobsWithMasterUnits === 'function') {
        const alignedNow = alignJobsWithMasterUnits();
        if (alignedNow > 0 && typeof refreshActiveTable === 'function') refreshActiveTable();
      }
      console.log('[Supabase Fingerprint OK] Master Units identik dengan server:', state.masterUnits.length, 'unit');
      return true;
    }
    if (!fp.ok && Array.isArray(state.masterUnits) && state.masterUnits.length > 0) {
      console.warn('[Supabase Fingerprint Skip] Gagal verifikasi master_units (offline), cache lokal dipertahankan tanpa menimpa cloud.');
      return false;
    }
  }

  const badge = document.getElementById('units-count-badge');
  if (badge) badge.textContent = 'Menghubungkan Supabase...';

  try {
    const CHUNK_SIZE = 1000;
    let allUnits = [];
    let currentOffset = 0;
    let keepFetching = true;
    let iteration = 0;

    while (keepFetching && iteration < 50) {
      iteration++;
      const { data, error } = await state.supabaseClient
        .from('master_units')
        .select(SUPABASE_UNIT_COLS)
        .order('no_lambung', { ascending: true })
        .range(currentOffset, currentOffset + CHUNK_SIZE - 1);

      if (error) {
        console.warn('[loadUnitsFromSupabase Error]', error);
        break;
      }

      if (Array.isArray(data) && data.length > 0) {
        allUnits = allUnits.concat(data);
        if (data.length < CHUNK_SIZE) {
          keepFetching = false;
        } else {
          currentOffset += data.length;
        }
      } else {
        keepFetching = false;
      }
    }

    if (allUnits.length > 0) {
      // Format dan sinkronkan ke local state
      const formatted = allUnits.map(u => ({
        id: u.id,
        lambung: u.no_lambung || u.lambung,
        type: u.type_model || u.type,
        kategori: (u.kategori || 'coal').toLowerCase(),
        cluster: u.cluster || 'Selatan',
        lokasi: u.lokasi || 'Pit Area',
        statusAktif: (u.status_aktif !== false && u.status !== 'Breakdown'),
        updatedAt: u.updated_at || u.updatedAt || ''
      }));

      // Urutkan alfabetis berdasarkan no_lambung
      formatted.sort((a, b) => (a.lambung || '').localeCompare(b.lambung || '', undefined, { numeric: true, sensitivity: 'base' }));

      state.masterUnits = formatted;
      state._unitsLoadedFromSupabase = true;
      window._unitsVerifiedThisBoot = true;
      window._unitsLastVerifiedAt = Date.now();
      const unitsSavedOk = (typeof safeSaveMasterUnitsToStorage === 'function')
        ? safeSaveMasterUnitsToStorage({ updateTs: true })
        : safeStorage.setItem('SE_MASTER_UNITS', JSON.stringify(state.masterUnits));
      if (!unitsSavedOk || typeof safeSaveMasterUnitsToStorage !== 'function') {
        if (unitsSavedOk) {
          safeStorage.setItem('SE_MASTER_UNITS_TS', String(Date.now()));
          safeStorage.setItem('SE_MASTER_UNITS_VER', MASTER_UNITS_CACHE_VER);
        }
      }
      if (unitsSavedOk && pendingUnitsFp) {
        saveSupabaseFingerprint('SE_MASTER_UNITS_FP', pendingUnitsFp);
      } else if (!unitsSavedOk || (force && !pendingUnitsFp)) {
        safeStorage.removeItem('SE_MASTER_UNITS_FP');
      }

      if (typeof alignJobsWithMasterUnits === 'function') {
        const alignedNow = alignJobsWithMasterUnits();
        if (alignedNow > 0 && typeof refreshActiveTable === 'function') {
          refreshActiveTable();
        }
      }

      if (state.masterActiveSection === 'units' && typeof renderMasterUnitsTable === 'function') {
        renderMasterUnitsTable();
      }
      if (typeof populateOrderUnitsDatalist === 'function') {
        populateOrderUnitsDatalist();
      }
      if (typeof renderAddJobUnitOptions === 'function') {
        const curSearch = (document.getElementById('add-job-unit-search')?.value || '').toLowerCase().trim();
        renderAddJobUnitOptions(curSearch);
      }
      if (state.activeTab === 'dashboard' && typeof renderDashboardAchievementChart === 'function') {
        renderDashboardAchievementChart(state.dashboardSelectedCategory || 'ALL');
      }

      console.log(`[Supabase Units OK] Sukses memuat ${formatted.length} unit populasi lapangan.`);
      if (showToastAlert) {
        showToast('Sinkron berhasil', 'success');
      }
      return true;
    } else {
      // DATABASE SUPABASE KOSONG (0 unit) - Bersihkan cache lokal seketika!
      state.masterUnits = [];
      state._unitsLoadedFromSupabase = true;
      safeStorage.setItem('SE_MASTER_UNITS', '[]');
      safeStorage.setItem('SE_MASTER_UNITS_TS', String(Date.now()));

      if (state.masterActiveSection === 'units' && typeof renderMasterUnitsTable === 'function') {
        renderMasterUnitsTable();
      }
      if (typeof populateOrderUnitsDatalist === 'function') {
        populateOrderUnitsDatalist();
      }
      const badgeEl = document.getElementById('units-count-badge');
      if (badgeEl) badgeEl.textContent = 'Total: 0 Unit';

      console.warn('[loadUnitsFromSupabase] Tidak ada record unit di Supabase (Tabel Kosong). Cache lokal dikosongkan.');
      return true;
    }
  } catch (err) {
    console.error('[loadUnitsFromSupabase Exception]', err);
    if (showToastAlert) showToast('Gagal memuat unit: ' + err.message, 'error');
    return false;
  }
}

// Fungsi Sinkronisasi Menyeluruh Populasi Unit ke Cloud Supabase (Murni Pull-Only: Supabase -> Web)
async function syncMasterUnitsToSupabase(showToastAlert = true) {
  if (!state.supabaseClient) {
    if (showToastAlert) showToast('Koneksi Supabase belum siap!', 'warning');
    return;
  }

  const btn = document.getElementById('btn-sync-units-cloud');
  const icon = document.getElementById('icon-sync-units-cloud');
  const label = document.getElementById('label-sync-units-cloud');

  if (btn) {
    btn.disabled = true;
    btn.classList.add('opacity-75', 'cursor-not-allowed');
  }
  if (icon) icon.classList.add('animate-spin');
  if (label) label.textContent = 'Menyinkronkan...';

  if (showToastAlert) showToast('Mengambil data unit dari Cloud Supabase...', 'info');

  try {
    // 1. Ambil data terbaru dari Supabase (Pull-Only, One-Way: Supabase -> Web)
    const ok = await loadUnitsFromSupabase(true, false);

    renderMasterUnitsTable();
    if (typeof populateOrderUnitsDatalist === 'function') populateOrderUnitsDatalist();

    if (showToastAlert) {
      const count = Array.isArray(state.masterUnits) ? state.masterUnits.length : 0;
      showToast(`Sinkron berhasil: ${count} unit dari Cloud.`, 'success');
    }
  } catch (err) {
    console.error('[syncMasterUnitsToSupabase Exception]', err);
    if (showToastAlert) showToast('Gagal sinkronisasi unit: ' + err.message, 'error');
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.classList.remove('opacity-75', 'cursor-not-allowed');
    }
    if (icon) icon.classList.remove('animate-spin');
    if (label) label.textContent = 'Sinkron Cloud';
  }
}

window.loadUnitsFromSupabase = loadUnitsFromSupabase;
window.syncMasterUnitsToSupabase = syncMasterUnitsToSupabase;
window.changeMasterUnitsPageSize = changeMasterUnitsPageSize;
window.goToMasterUnitsPage = goToMasterUnitsPage;
window.renderMasterUnitsPagination = renderMasterUnitsPagination;
function openCategoryAchDetail(categoryKey) {
  const modal = document.getElementById('modal-category-ach-detail');
  if (!modal) return;

  const titleEl = document.getElementById('cat-detail-modal-title');
  const subEl = document.getElementById('cat-detail-modal-subtitle');
  const targetBadge = document.getElementById('cat-detail-modal-target-badge');
  const statTotal = document.getElementById('cat-detail-stat-total');
  const statAch = document.getElementById('cat-detail-stat-ach');
  const statAchPct = document.getElementById('cat-detail-stat-ach-pct');
  const statNonach = document.getElementById('cat-detail-stat-nonach');
  const statPending = document.getElementById('cat-detail-stat-pending');
  const tbody = document.getElementById('cat-detail-modal-tbody');
  const jumpBtn = document.getElementById('cat-detail-modal-jump-btn');

  const currentDefWeek = (typeof getMiningWeekRange === 'function') ? getMiningWeekRange(new Date()) : { startDate: '2026-10-11', endDate: '2026-10-17' };
  const startDate = document.getElementById('dash-filter-start')?.value || currentDefWeek.startDate;
  const endDate = document.getElementById('dash-filter-end')?.value || currentDefWeek.endDate;
  const clusterFilter = document.getElementById('dash-filter-cluster')?.value || 'ALL';
  const shiftFilter = document.getElementById('dash-filter-shift')?.value || 'ALL';

  const filterPredicate = (j) => {
    const d = j.tanggal || getEffectiveTodayString();
    if (d < startDate || d > endDate) return false;
    if (shiftFilter !== 'ALL' && String(j.shift) !== String(shiftFilter)) return false;
    if (clusterFilter !== 'ALL') {
      if (!isClusterMatchFilter(j.cluster, clusterFilter)) return false;
    }
    return true;
  };

  const allLt = (state.lubetruckState?.jobs || []).filter(filterPredicate);
  const allWt = (state.watertruckState?.jobs || []).filter(filterPredicate);
  const allUnschLt = (state.unscheduledLtJobs || []).filter(filterPredicate);
  const allUnschWt = (state.unscheduledWtJobs || []).filter(filterPredicate);

  let targetJobs = [];
  let catName = 'All Kategori';

  if (categoryKey === 'greasing' || categoryKey === 'small') {
    targetJobs = allLt.filter(j => j.cat === 'small' || j.cat === 'digger');
    catName = 'Small Track & Big Digger';
  } else if (categoryKey === 'digger') {
    targetJobs = allLt.filter(j => j.cat === 'digger');
    catName = 'Big Digger';
  } else if (categoryKey === 'coal') {
    targetJobs = allWt.filter(j => j.cat === 'coal');
    catName = 'Washing Coal';
  } else if (categoryKey === 'rom') {
    targetJobs = allWt.filter(j => j.cat === 'rom');
    catName = 'Washing ROM';
  } else if (categoryKey === 'aircleaner') {
    targetJobs = allLt.filter(j => j.cat === 'aircleaner');
    catName = 'Clean Air Cleaner';
  } else if (categoryKey === 'topup') {
    targetJobs = allLt.filter(j => j.cat === 'topup');
    catName = 'Top Up Oil';
  } else if (categoryKey === 'unscheduled') {
    targetJobs = [...allUnschLt, ...allUnschWt];
    catName = 'Unscheduled Job';
  } else {
    targetJobs = [...allLt, ...allWt];
  }

  const total = targetJobs.length;
  const ach = targetJobs.filter(j => window.isAchLikeStatus(j)).length;
  const nonAch = targetJobs.filter(j => j.status === 'non_ach' || j.status === 'cancel').length;
  const pending = targetJobs.filter(j => j.status === 'pending' || j.isPending).length;
  const achRate = total > 0 ? ((ach / total) * 100).toFixed(1) : '0.0';

  if (titleEl) titleEl.textContent = `Pencapaian Jadwal: ${catName}`;
  if (subEl) subEl.textContent = `Evaluasi target KPI 95% untuk ${total} job pada kategori ${catName}`;
  if (statTotal) statTotal.textContent = `${total} Job`;
  if (statAch) statAch.textContent = `${ach} Job`;
  if (statAchPct) statAchPct.textContent = `(${achRate}%)`;
  if (statNonach) statNonach.textContent = `${nonAch} Job`;
  if (statPending) statPending.textContent = `${pending} Job`;

  if (targetBadge) {
    if (parseFloat(achRate) >= 95) {
      targetBadge.textContent = 'KPI Tercapai (=95%)';
      targetBadge.className = 'px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300';
    } else {
      targetBadge.textContent = `Capaian: ${achRate}% (Target: 95%)`;
      targetBadge.className = 'px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300';
    }
  }

  if (jumpBtn) {
    jumpBtn.onclick = () => jumpToCategorySchedule(categoryKey);
  }

  if (tbody) {
    tbody.innerHTML = '';
    if (targetJobs.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" class="py-6 text-center text-slate-400 italic text-[11px]">Tidak ada unit yang terdaftar pada kategori ini.</td></tr>`;
    } else {
      targetJobs.forEach(job => {
        const unitType = getUnitTypeFromMaster(job.noLambung, job.typeUnit || 'Unit');
        const tr = document.createElement('tr');
        tr.className = 'hover:bg-slate-50 transition align-top';
        tr.innerHTML = `
          <td class="py-2 px-2.5 font-mono text-[10px] text-slate-700">${job.waktu || '07:00'}</td>
          <td class="py-2 px-2.5">
            <button type="button" onclick="openJobDetailModal('${job.id}')" class="font-black text-slate-900 font-mono hover:text-emerald-700 text-left cursor-pointer text-xs md:text-sm leading-snug">
              ${job.noLambung}
            </button>
            <span class="text-[8px] font-bold text-slate-400 block uppercase tracking-tight mt-0.5">${unitType}</span>
          </td>
          <td class="py-2 px-2.5">
            <span class="font-bold text-slate-800 text-[10px] block">${formatClusterLabel(job.cluster)}</span>
            <span class="text-[9px] text-slate-500 font-semibold uppercase">${job.lokasi || '-'}</span>
          </td>
          <td class="py-2.5 px-2.5 text-center font-mono font-bold text-emerald-800 text-[11px]">${getJobArmadaName(job)}</td>
          <td class="py-2.5 px-2.5 text-[10px]">
            <div class="text-slate-700 truncate font-semibold">${job.opt && job.opt !== '-' ? job.opt : (job.mp1 || '-')}</div>
          </td>
          <td class="py-2.5 px-2.5 text-center">
            ${getJobStatusBadge(job)}
          </td>
        `;
        tbody.appendChild(tr);
      });
    }
  }

  toggleModal('modal-category-ach-detail', true);
}

function jumpToCategorySchedule(categoryKey) {
  toggleModal('modal-category-ach-detail', false);
  if (categoryKey === 'unscheduled') {
    navigateTab('lt-unschedule');
  } else if (categoryKey === 'coal') {
    navigateTab('wt-schedule');
    switchWtCategory('coal');
  } else if (categoryKey === 'rom') {
    navigateTab('wt-schedule');
    switchWtCategory('rom');
  } else if (categoryKey === 'non_coal') {
    navigateTab('wt-schedule');
    switchWtCategory('non_coal');
  } else if (categoryKey === 'digger') {
    navigateTab('lt-schedule');
    switchLtCategory('digger');
  } else if (categoryKey === 'aircleaner') {
    navigateTab('lt-schedule');
    switchLtCategory('aircleaner');
  } else if (categoryKey === 'topup') {
    navigateTab('lt-schedule');
    switchLtCategory('topup');
  } else {
    navigateTab('lt-schedule');
    switchLtCategory('small');
  }
}


