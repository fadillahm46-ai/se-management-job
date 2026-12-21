/* =====================================================================
 * KONFIGURASI ENVIRONMENT (Membaca window.PANTAU_SE_CONFIG dari index.html)
 * ===================================================================== */
const _PANTAU_ENV = (typeof window !== 'undefined' && window.PANTAU_SE_CONFIG) ? window.PANTAU_SE_CONFIG : {};
const APP_CONFIG = {
    SUPABASE_URL: _PANTAU_ENV.SUPABASE_URL || 'https://your-project-id.supabase.co',
    SUPABASE_ANON_KEY: _PANTAU_ENV.SUPABASE_ANON_KEY || 'YOUR_SUPABASE_ANON_KEY',
    GAS_UPLOAD_URL: _PANTAU_ENV.GAS_UPLOAD_URL || 'https://script.google.com/macros/s/YOUR_DEPLOYED_GAS_ID/exec',
    GAS_API_TOKEN: _PANTAU_ENV.GAS_API_TOKEN || ''
};

// Muat modul P2H Siaga & Form SE secara otomatis tanpa mengubah index.html
if (typeof document !== 'undefined' && !document.querySelector('script[data-pantau-p2h="1"]')) {
    const p2hScript = document.createElement('script');
    p2hScript.src = 'js/app-p2h.js?v=326';
    p2hScript.defer = true;
    p2hScript.setAttribute('data-pantau-p2h', '1');
    document.head.appendChild(p2hScript);
}
if (typeof document !== 'undefined' && !document.querySelector('script[data-pantau-form-se="1"]')) {
    const formSeScript = document.createElement('script');
    formSeScript.src = 'js/app-form-se.js?v=327';
    formSeScript.async = false;
    formSeScript.defer = true;
    formSeScript.setAttribute('data-pantau-form-se', '1');
    document.head.appendChild(formSeScript);
}

if (typeof document !== 'undefined' && !document.querySelector('script[data-pantau-form-se-types="1"]')) {
    const formSeTypesScript = document.createElement('script');
    formSeTypesScript.src = 'js/app-form-se-types.js?v=326';
    formSeTypesScript.async = false;
    formSeTypesScript.defer = true;
    formSeTypesScript.setAttribute('data-pantau-form-se-types', '1');
    document.head.appendChild(formSeTypesScript);
}

/* =====================================================================
 * FLOATING KEBAB MENU GLOBAL (TITIK 3 BERDIRI UNTUK AKSI KARTU & TABEL)
 * ===================================================================== */
let _pantauKebabTriggerEl = null;
let _pantauKebabListenersBound = false;

function closePantauKebabMenu() {
    if (typeof document === 'undefined') return;
    const menuEl = document.getElementById('pantau-floating-kebab-menu');
    if (menuEl) menuEl.remove();
    _pantauKebabTriggerEl = null;
}
window.closePantauKebabMenu = closePantauKebabMenu;

function togglePantauKebabMenu(triggerEl, event, items = []) {
    if (event) {
        if (typeof event.stopPropagation === 'function') event.stopPropagation();
        if (typeof event.preventDefault === 'function') event.preventDefault();
    }
    if (typeof document === 'undefined' || !triggerEl) return;

    const existing = document.getElementById('pantau-floating-kebab-menu');
    const isSameTrigger = existing && _pantauKebabTriggerEl === triggerEl;

    if (typeof closeAllBerandaPostMenus === 'function') closeAllBerandaPostMenus();
    if (typeof closeAllFormSeDetailAdminMenus === 'function') closeAllFormSeDetailAdminMenus();
    closePantauKebabMenu();
    if (isSameTrigger) return;

    const validItems = (Array.isArray(items) ? items : []).filter(Boolean);
    if (!validItems.length) return;

    const isDark = document.documentElement.getAttribute('data-pantau-theme') === 'obsidian-glass';
    const menuEl = document.createElement('div');
    menuEl.id = 'pantau-floating-kebab-menu';
    menuEl.setAttribute('role', 'menu');
    menuEl.style.cssText = [
        'position:fixed',
        'z-index:9999',
        'min-width:176px',
        'max-width:240px',
        'border-radius:12px',
        'padding:4px 0',
        isDark
            ? 'background:rgba(28,28,34,0.98);border:1px solid rgba(255,255,255,0.14);box-shadow:0 16px 36px rgba(0,0,0,0.48);color:#F4F4F5;'
            : 'background:#FFFFFF;border:1px solid #E5E7EB;box-shadow:0 14px 32px rgba(15,23,42,0.14);color:#374151;'
    ].join(';');
    menuEl.addEventListener('click', (e) => e.stopPropagation());

    validItems.forEach((item) => {
        if (item.dividerBefore) {
            const div = document.createElement('div');
            div.style.cssText = isDark
                ? 'margin:4px 0;border-top:1px solid rgba(255,255,255,0.08);'
                : 'margin:4px 0;border-top:1px solid #F3F4F6;';
            menuEl.appendChild(div);
        }
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.setAttribute('role', 'menuitem');
        const dangerColor = isDark ? '#F87171' : '#DC2626';
        const textColor = item.danger ? dangerColor : (isDark ? '#E4E4E7' : '#374151');
        const hoverBg = item.danger
            ? (isDark ? 'rgba(239,68,68,0.16)' : '#FEF2F2')
            : (isDark ? 'rgba(255,255,255,0.08)' : '#F9FAFB');
        btn.style.cssText = [
            'width:100%',
            'padding:8px 14px',
            'text-align:left',
            'font-size:12px',
            'font-weight:600',
            'display:flex',
            'align-items:center',
            'gap:10px',
            'background:transparent',
            'border:none',
            'cursor:pointer',
            'transition:background-color 120ms ease',
            `color:${textColor}`
        ].join(';');
        btn.addEventListener('mouseenter', () => { btn.style.background = hoverBg; });
        btn.addEventListener('mouseleave', () => { btn.style.background = 'transparent'; });

        if (item.icon) {
            const ic = document.createElement('i');
            ic.className = `fa-solid ${item.icon}`;
            ic.style.cssText = `font-size:11px;width:14px;text-align:center;flex-shrink:0;color:${item.danger ? dangerColor : (item.iconColor || (isDark ? '#2DD4BF' : '#0D9488'))};`;
            btn.appendChild(ic);
        }
        const lbl = document.createElement('span');
        lbl.textContent = String(item.label || '');
        lbl.style.cssText = 'flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;';
        btn.appendChild(lbl);

        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            closePantauKebabMenu();
            if (typeof item.onClick === 'function') item.onClick();
        });
        menuEl.appendChild(btn);
    });

    menuEl.style.visibility = 'hidden';
    document.body.appendChild(menuEl);
    _pantauKebabTriggerEl = triggerEl;

    const rect = triggerEl.getBoundingClientRect();
    const mRect = menuEl.getBoundingClientRect();
    const vw = window.innerWidth || document.documentElement.clientWidth || 360;
    const vh = window.innerHeight || document.documentElement.clientHeight || 640;

    let left = rect.right - mRect.width;
    if (left < 8) left = Math.max(8, rect.left);
    if (left + mRect.width > vw - 8) left = Math.max(8, vw - mRect.width - 8);

    const spaceBelow = vh - rect.bottom;
    let top = (spaceBelow >= mRect.height + 10 || spaceBelow >= rect.top)
        ? (rect.bottom + 4)
        : (rect.top - mRect.height - 4);
    if (top + mRect.height > vh - 8) top = Math.max(8, vh - mRect.height - 8);
    if (top < 8) top = 8;

    menuEl.style.left = `${Math.round(left)}px`;
    menuEl.style.top = `${Math.round(top)}px`;
    menuEl.style.visibility = 'visible';

    if (!_pantauKebabListenersBound) {
        _pantauKebabListenersBound = true;
        document.addEventListener('click', (e) => {
            const cur = document.getElementById('pantau-floating-kebab-menu');
            if (!cur) return;
            if (cur.contains(e.target)) return;
            if (_pantauKebabTriggerEl && _pantauKebabTriggerEl.contains(e.target)) return;
            closePantauKebabMenu();
        });
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') closePantauKebabMenu();
        });
        window.addEventListener('resize', closePantauKebabMenu);
        window.addEventListener('scroll', closePantauKebabMenu, true);
    }
}
window.togglePantauKebabMenu = togglePantauKebabMenu;

/* =====================================================================
 * STATE APLIKASI GLOBAL
 * ===================================================================== */
let manpowerState = [];
let pendingExcelManpower = [];
let pendingAtrUpload = [];
let pendingAbsensiUpload = [];
let pendingHmUaUpload = [];
let manpowerSortState = { column: null, direction: 'none' }; // 'desc' (1x) -> 'asc' (2x) -> 'none' (3x reset)
let komisioningSortState = { column: null, direction: 'none' };
let hmUnitSortState = { column: null, direction: 'none' };
let uaUnitSortState = { column: null, direction: 'none' };
let uaWeeklySortState = { column: null, direction: 'none' };
let uaMtdSortState = { column: null, direction: 'none' };
let rentalSortState = { column: null, direction: 'none' };
let craneSortState = { column: null, direction: 'none' };
let atrSortState = { column: null, direction: 'none' };
let atrWeeklySortState = { column: null, direction: 'none' };
let atrMonthlySortState = { column: null, direction: 'none' };
let absensiSortState = { column: null, direction: 'none' };
let absensiMonthlySortState = { column: null, direction: 'none' };
let rosterSortState = { column: null, direction: 'none' };
let inputKpiSortState = { column: null, direction: 'none' };
let dashKpiSortState = { column: null, direction: 'none' };
const genericTableSortState = {}; // { [tableId]: { colIndex: number|null, direction: 'desc'|'asc'|'none' } }
const absensiRecordsState = {};   // { [`${mpId}::${YYYY-MM-DD}`]: { mpId, date, code, shift, cekin, status, note } }
const atrWeeklyState = {};        // { [`${mpId}::${year}-${monthIndex}-${W1..W5}`]: { atr, nc, s, i, a, periode } }
const atrMonthlyState = {};       // { [`${mpId}::${year}-${monthIndex}`]: { atr, nc, s, i, a } }
let punishmentHistoryState = [];  // [{ id, mpId, nrp, nama, year, monthIdx, tanggal, kategori:'ATR'|'NON_ATR', tingkat:'CC'|'ST'|'SP1'|'SP2'|'SP3'|'PHK', noSurat, keterangan }]
let punishmentHistorySeeded = false;
let pendingPunishmentUpload = [];
const hmUaRecordsState = {};      // { [`${unitCode}::${YYYY-MM-DD}::${shift}`]: { unit, date, shift, nrp, hm_start, hm_stop, hm_diff, hm_aktual } }
const uaWeeklyUploadState = {};   // { [`${unitCode}::${weekKey}`]: { total, count } }
const uaMtdUploadState = {};      // { [`${unitCode}::${year}-${monthIdx}`]: { total, days, shifts } }
let performaHistorySeeded = false;
let hmUaHistorySeeded = false;
let bigCraneChartInstance = null;
let bookingLineChartInstance = null;
let activeLineChartMode = 'kpi';
let currentSection = 'informasi';
let currentSubSection = '';
let pendingConfirmDeleteAction = null;

/* =====================================================================
 * STATE PUSAT INFORMASI & PROFIL AKUN AKTIF
 * ===================================================================== */
const USER_ACCESS_PROFILES = {
    admin: { key: 'admin', type: 'admin', avatar: 'AD', nama: 'Admin SE', jabatan: 'Admin', roleLabel: 'Admin Support Equipment' }
};
let activeUserProfileKey = 'admin';
const infoCommentCooldowns = {};      // { [`${infoId}::${profileKey}`]: lastTimestampMs }
const expandedInfoCommentIds = new Set();
let activeInfoChatId = null;
let infoCooldownTickerId = null;

let informasiState = [];

/* =====================================================================
 * DATA AWAL PRODUKSI (DIISI DARI SUPABASE / INPUT PENGGUNA)
 * ===================================================================== */
const INITIAL_MANPOWER_MOCK = [];

// Daftar pilihan Hari OFF (Siklus 14 hari: 6 hari DWS Siang + 7 hari NWS Malam + 1 hari OFF = 13 hari kerja, 1 hari OFF)
// Fase 1 = minggu ke-1 (awal bulan), Fase 2 = minggu ke-2 (pertengahan)
const ROSTER_OFF_DAY_OPTIONS = [
    { value: 'Senin 1', label: 'Senin (Awal Bulan)', short: 'Senin', dow: 1, phase: 1 },
    { value: 'Senin 2', label: 'Senin (Pertengahan)', short: 'Senin', dow: 1, phase: 2 },
    { value: 'Selasa 1', label: 'Selasa (Awal Bulan)', short: 'Selasa', dow: 2, phase: 1 },
    { value: 'Selasa 2', label: 'Selasa (Pertengahan)', short: 'Selasa', dow: 2, phase: 2 },
    { value: 'Rabu 1', label: 'Rabu (Awal Bulan)', short: 'Rabu', dow: 3, phase: 1 },
    { value: 'Rabu 2', label: 'Rabu (Pertengahan)', short: 'Rabu', dow: 3, phase: 2 },
    { value: 'Kamis 1', label: 'Kamis (Awal Bulan)', short: 'Kamis', dow: 4, phase: 1 },
    { value: 'Kamis 2', label: 'Kamis (Pertengahan)', short: 'Kamis', dow: 4, phase: 2 },
    { value: 'Jumat 1', label: 'Jumat (Awal Bulan)', short: 'Jumat', dow: 5, phase: 1 },
    { value: 'Jumat 2', label: 'Jumat (Pertengahan)', short: 'Jumat', dow: 5, phase: 2 },
    { value: 'Sabtu 1', label: 'Sabtu (Awal Bulan)', short: 'Sabtu', dow: 6, phase: 1 },
    { value: 'Sabtu 2', label: 'Sabtu (Pertengahan)', short: 'Sabtu', dow: 6, phase: 2 },
    { value: 'Minggu 1', label: 'Minggu (Awal Bulan)', short: 'Minggu', dow: 0, phase: 1 },
    { value: 'Minggu 2', label: 'Minggu (Pertengahan)', short: 'Minggu', dow: 0, phase: 2 }
];

function formatRosterOffDayShort(offDayStr) {
    const parsed = parseRosterOffDay(offDayStr);
    if (!parsed) return '-';
    return parsed.short || String(parsed.value || '').replace(/\s*[12]\s*$/, '').trim() || '-';
}

function formatRosterOffDayLabel(offDayStr) {
    const parsed = parseRosterOffDay(offDayStr);
    if (!parsed) return '-';
    return parsed.label || formatRosterOffDayShort(offDayStr);
}

function parseRosterOffDay(rawStr) {
    const clean = String(rawStr || '').trim().toLowerCase().replace(/['’`]/g, '').replace(/\s+/g, ' ');
    if (!clean || clean === '-') return null;
    const dayAliases = [
        { dow: 1, name: 'Senin', keys: ['senin', 'sen', 'mon', 'monday'] },
        { dow: 2, name: 'Selasa', keys: ['selasa', 'sel', 'tue', 'tuesday'] },
        { dow: 3, name: 'Rabu', keys: ['rabu', 'rab', 'wed', 'wednesday'] },
        { dow: 4, name: 'Kamis', keys: ['kamis', 'kam', 'thu', 'thursday'] },
        { dow: 5, name: 'Jumat', keys: ['jumat', 'jum', 'fri', 'friday'] },
        { dow: 6, name: 'Sabtu', keys: ['sabtu', 'sab', 'sat', 'saturday'] },
        { dow: 0, name: 'Minggu', keys: ['minggu', 'min', 'ahad', 'sun', 'sunday'] }
    ];
    const matchedDay = dayAliases.find(d => d.keys.some(k => clean.startsWith(k)));
    if (!matchedDay) return null;
    const phase = /2/.test(clean) ? 2 : 1;
    const value = `${matchedDay.name} ${phase}`;
    return ROSTER_OFF_DAY_OPTIONS.find(o => o.value === value) || { value, label: value, dow: matchedDay.dow, phase };
}

function isManualSpecialRosterCode(rawCode) {
    const c = String(rawCode || '').trim().toUpperCase();
    if (!c || c === '-') return false;
    if (c.startsWith('CCUTI') || c.startsWith('CUTI') || c.startsWith('INDK') || c.startsWith('INDUKSI') || c.startsWith('MCU') || c.startsWith('TR')) {
        return true;
    }
    if (typeof resolveRosterCodeRule === 'function') {
        const arti = resolveRosterCodeRule(c)?.artiSistem || '';
        return ['CUTI', 'INDUKSI', 'MCU', 'TRAINING', 'SAKIT', 'IZIN'].includes(arti);
    }
    return false;
}

/**
 * Membuat jadwal roster 1 bulan otomatis dari Hari OFF (mis. "Senin 1" / "Senin 2"):
 * - Siklus 14 hari: OFF -> 6 hari DWS (Siang) -> 7 hari NWS (Malam) -> OFF (total 13 hari kerja, 1 hari OFF).
 * - Fase 1 = hari OFF jatuh pada kemunculan ke-1 di awal bulan (tgl 1–7) lalu tiap +14 hari.
 * - Fase 2 = hari OFF jatuh pada kemunculan ke-2 di pertengahan (tgl 8–14) lalu tiap +14 hari.
 * - Kode manual khusus (CCUTI/CUTI, INDK, MCU, TR, Sakit, Izin) tetap dipertahankan bila preserveSpecialFrom diberikan.
 */
function generateMonthlyRosterFromOffDay(year, monthIdx, offDayStr, manualOverrides = {}, preserveSpecialFrom = null) {
    const parsed = parseRosterOffDay(offDayStr);
    const daysInMonth = new Date(year, monthIdx + 1, 0).getDate();
    const out = {};
    if (!parsed) return out;

    const firstOfMonthDow = new Date(year, monthIdx, 1).getDay();
    const firstDowDay = 1 + ((parsed.dow - firstOfMonthDow + 7) % 7); // Tanggal kemunculan pertama (1..7)
    const anchorOffDay = parsed.phase === 2 ? firstDowDay + 7 : firstDowDay;

    for (let d = 1; d <= daysInMonth; d++) {
        const cyclePos = ((d - anchorOffDay) % 14 + 14) % 14;
        let autoCode;
        if (cyclePos === 0) autoCode = 'OFF';
        else if (cyclePos <= 6) autoCode = 'DWS';
        else autoCode = 'NWS';

        if (manualOverrides && manualOverrides[d]) {
            out[d] = manualOverrides[d];
        } else if (preserveSpecialFrom && isManualSpecialRosterCode(preserveSpecialFrom[d])) {
            out[d] = String(preserveSpecialFrom[d]).trim().toUpperCase();
        } else {
            out[d] = autoCode;
        }
    }
    return out;
}

function detectOffDayFromSchedule(year, monthIdx, monthSched, daysInMonth) {
    if (!monthSched) return '-';
    const dayNames = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
    for (let d = 1; d <= daysInMonth; d++) {
        const code = String(monthSched[d] || '').trim().toUpperCase();
        if (/^O+FF/.test(code)) {
            const dow = new Date(year, monthIdx, d).getDay();
            const firstOfMonthDow = new Date(year, monthIdx, 1).getDay();
            const firstDowDay = 1 + ((dow - firstOfMonthDow + 7) % 7);
            const phase = ((d - firstDowDay) % 14 === 0) ? 1 : 2;
            return `${dayNames[dow]} ${phase}`;
        }
    }
    return '-';
}

// Helper pembentuk jadwal roster bulanan awal (Nov 2026 = '2026-10', pola 6 DWS + 7 NWS + OFF)
function buildInitialMonthlyRosterSchedule(offDayStr, overrides = {}) {
    return { '2026-10': generateMonthlyRosterFromOffDay(2026, 10, offDayStr, overrides) };
}

// Roster aktif bulanan (kosong saat awal produksi — diisi dari Supabase / input & upload Excel)
let rosterState = [];

function getRosterRowMonthKeys(row) {
    const sbm = row && typeof row.scheduleByMonth === 'object' && row.scheduleByMonth !== null
        ? row.scheduleByMonth
        : null;
    if (!sbm) return [];
    return Object.keys(sbm).filter(k => /^\d{4}-\d{1,2}$/.test(k) && sbm[k] && typeof sbm[k] === 'object');
}

function isRosterRowInMonth(row, ymKey) {
    if (!row || !ymKey) return false;
    const keys = getRosterRowMonthKeys(row);
    // Fallback untuk baris legacy yang sama sekali belum punya key bulan agar tetap terlihat & bisa dikelola/dihapus
    if (keys.length === 0) return true;
    return Object.prototype.hasOwnProperty.call(row.scheduleByMonth, ymKey) &&
        row.scheduleByMonth[ymKey] &&
        typeof row.scheduleByMonth[ymKey] === 'object';
}

function getLatestRosterMonthForRow(row) {
    const keys = getRosterRowMonthKeys(row);
    if (!keys.length) return null;
    keys.sort((a, b) => {
        const [ya, ma] = a.split('-').map(Number);
        const [yb, mb] = b.split('-').map(Number);
        return (yb - ya) || (mb - ma);
    });
    const [year, monthIdx] = keys[0].split('-').map(Number);
    return { year, monthIdx, ymKey: keys[0] };
}

function deleteRosterRowsForMonth(rowIds, ymKey) {
    const idSet = new Set(Array.from(rowIds || []).map(v => Number(v)));
    if (!idSet.size || !ymKey) {
        return { deletedCount: 0, keptInOtherMonthsCount: 0, permanentlyRemovedCount: 0, updatedRows: [], removedNrps: [] };
    }

    const updatedRows = [];
    const removedNrps = [];
    const archivedRosterSnapshots = [];
    const nextRoster = [];
    let deletedCount = 0;
    let keptInOtherMonthsCount = 0;
    let permanentlyRemovedCount = 0;

    rosterState.forEach(r => {
        if (!idSet.has(Number(r.id))) {
            nextRoster.push(r);
            return;
        }
        const hadMonth = isRosterRowInMonth(r, ymKey);
        if (hadMonth) {
            archivedRosterSnapshots.push({
                ...r,
                scheduleByMonth: r.scheduleByMonth?.[ymKey] ? { [ymKey]: { ...r.scheduleByMonth[ymKey] } } : {},
                unitByMonth: r.unitByMonth?.[ymKey] ? { [ymKey]: { ...r.unitByMonth[ymKey] } } : {}
            });
        }
        if (r.scheduleByMonth && Object.prototype.hasOwnProperty.call(r.scheduleByMonth, ymKey)) {
            delete r.scheduleByMonth[ymKey];
        }
        if (r.unitByMonth && Object.prototype.hasOwnProperty.call(r.unitByMonth, ymKey)) {
            delete r.unitByMonth[ymKey];
        }
        if (hadMonth) deletedCount++;

        const remainingKeys = getRosterRowMonthKeys(r);
        if (remainingKeys.length > 0) {
            // Masih punya roster di bulan lain (mis. Desember) -> tetap simpan, hanya update schedule_by_month di Supabase
            nextRoster.push(r);
            updatedRows.push(r);
            keptInOtherMonthsCount++;
        } else {
            // Sudah tidak punya roster di bulan mana pun -> hapus baris personil dari rosterState & Supabase
            const cleanNrp = String(r.nrp || '').trim();
            if (cleanNrp && cleanNrp !== '-') removedNrps.push(cleanNrp);
            permanentlyRemovedCount++;
        }
    });

    if (archivedRosterSnapshots.length > 0 && typeof pushItemsToRecycleBin === 'function') {
        pushItemsToRecycleBin('roster', archivedRosterSnapshots, { ymKey });
    }

    rosterState = nextRoster;

    if (updatedRows.length > 0 && typeof pushRosterRowsToSupabase === 'function') {
        pushRosterRowsToSupabase(updatedRows).catch(() => { });
    }
    if (removedNrps.length > 0 && typeof deleteRosterRowsFromSupabase === 'function') {
        deleteRosterRowsFromSupabase(removedNrps).catch(() => { });
    }
    if (typeof schedulePersistLocalCache === 'function') {
        schedulePersistLocalCache();
    }

    return { deletedCount, keptInOtherMonthsCount, permanentlyRemovedCount, updatedRows, removedNrps };
}

let _rosterOutLookupCache = { ref: null, len: -1, builtAt: 0, nrpSet: null, nameSet: null };

function invalidateRosterOutLookupCache() {
    _rosterOutLookupCache.ref = null;
    _rosterOutLookupCache.len = -1;
    _rosterOutLookupCache.builtAt = 0;
}

function isValidPersonNrpKey(rawNrp) {
    const clean = String(rawNrp || '').trim().toLowerCase();
    return Boolean(clean && clean !== '-');
}

function getRosterOutLookupSets() {
    if (!Array.isArray(rosterState) || rosterState.length === 0) return null;
    const now = Date.now();
    if (
        _rosterOutLookupCache.ref === rosterState &&
        _rosterOutLookupCache.len === rosterState.length &&
        _rosterOutLookupCache.nrpSet &&
        (now - _rosterOutLookupCache.builtAt) < 250
    ) {
        return _rosterOutLookupCache;
    }
    const nrpSet = new Set();
    const nameSet = new Set();
    const noNrpNameSet = new Set();
    for (let i = 0; i < rosterState.length; i++) {
        const r = rosterState[i];
        if (!r) continue;
        const rNrp = String(r.nrp || '').trim().toLowerCase();
        const hasNrp = isValidPersonNrpKey(rNrp);
        const rawNama = typeof stripLegacyTiaSuffix === 'function' ? stripLegacyTiaSuffix(r.nama) : String(r.nama || '');
        const rNama = rawNama.trim().toLowerCase();
        if (hasNrp) nrpSet.add(rNrp);
        if (rNama) {
            nameSet.add(rNama);
            if (!hasNrp) noNrpNameSet.add(rNama);
        }
    }
    _rosterOutLookupCache = { ref: rosterState, len: rosterState.length, builtAt: now, nrpSet, nameSet, noNrpNameSet };
    return _rosterOutLookupCache;
}

function isPersonOutOfRoster(mp) {
    if (!mp) return false;
    const sets = getRosterOutLookupSets();
    if (!sets) return false;
    const nrp = String(mp.nrp || '').trim().toLowerCase();
    const rawNama = typeof stripLegacyTiaSuffix === 'function' ? stripLegacyTiaSuffix(mp.nama) : String(mp.nama || '');
    const nama = rawNama.trim().toLowerCase();
    if (isValidPersonNrpKey(nrp)) {
        if (sets.nrpSet.has(nrp)) return false;
        if (nama && sets.noNrpNameSet && sets.noNrpNameSet.has(nama)) return false;
        return true;
    }
    if (nama && sets.nameSet.has(nama)) return false;
    return true;
}

function getManpowerRosterReconcileData() {
    const mpList = Array.isArray(manpowerState) ? manpowerState : [];
    const rbList = Array.isArray(rosterState) ? rosterState : [];
    if (rbList.length === 0) {
        return { unregistered: [], outList: [] };
    }

    const mpNrpSet = new Set();
    const mpAllNameSet = new Set();
    const mpNoNrpNameSet = new Set();
    for (let i = 0; i < mpList.length; i++) {
        const m = mpList[i];
        if (!m) continue;
        const nrp = String(m.nrp || '').trim().toLowerCase();
        const hasNrp = isValidPersonNrpKey(nrp);
        const rawNama = typeof stripLegacyTiaSuffix === 'function' ? stripLegacyTiaSuffix(m.nama) : String(m.nama || '');
        const nama = rawNama.trim().toLowerCase();
        if (hasNrp) mpNrpSet.add(nrp);
        if (nama) {
            mpAllNameSet.add(nama);
            if (!hasNrp) mpNoNrpNameSet.add(nama);
        }
    }

    const outList = mpList.filter(mp => isPersonOutOfRoster(mp));

    const seenUnreg = new Set();
    const unregistered = [];
    for (let i = 0; i < rbList.length; i++) {
        const r = rbList[i];
        if (!r) continue;
        const nrp = String(r.nrp || '').trim().toLowerCase();
        const hasNrp = isValidPersonNrpKey(nrp);
        const rawNama = typeof stripLegacyTiaSuffix === 'function' ? stripLegacyTiaSuffix(r.nama) : String(r.nama || '');
        const nama = rawNama.trim().toLowerCase();
        if (hasNrp) {
            if (mpNrpSet.has(nrp)) continue;
            if (nama && mpNoNrpNameSet.has(nama)) continue;
        } else {
            if (nama && mpAllNameSet.has(nama)) continue;
        }
        const dedupeKey = hasNrp ? `nrp:${nrp}` : (nama ? `name:${nama}` : String(r.id || i));
        if (seenUnreg.has(dedupeKey)) continue;
        seenUnreg.add(dedupeKey);
        unregistered.push(r);
    }

    return { unregistered, outList };
}

function matchesManpowerSearchQuery(mp, rawQuery, extraText = '') {
    const cleanQuery = String(rawQuery || '').trim().toLowerCase();
    if (!cleanQuery) return true;
    if (!mp) return false;

    const tokens = cleanQuery.split(/\s+/).filter(Boolean);
    const hasOutToken = tokens.some(t => /^\(?out\)?$/.test(t));
    if (hasOutToken) {
        if (!isPersonOutOfRoster(mp)) return false;
        const restTokens = tokens.filter(t => !/^\(?out\)?$/.test(t));
        if (restTokens.length === 0) return true;
        const hay = `${mp.nrp || ''} ${mp.nama || ''} ${mp.jabatan || ''} ${mp.perusahaan || ''} ${mp.domisili || ''} ${mp.kontak || ''} ${mp.email || ''} ${extraText || ''}`.toLowerCase();
        return restTokens.every(t => hay.includes(t));
    }

    const hay = `${mp.nrp || ''} ${mp.nama || ''} ${mp.jabatan || ''} ${mp.perusahaan || ''} ${mp.domisili || ''} ${mp.kontak || ''} ${mp.email || ''} ${extraText || ''}`.toLowerCase();
    if (hay.includes(cleanQuery)) return true;
    if (tokens.length > 1) {
        return tokens.every(t => hay.includes(t));
    }
    return false;
}

function scheduleDebouncedSearch(key, callback, inputOrDelay, delayMs = 140) {
    if (typeof window === 'undefined') {
        if (typeof callback === 'function') callback();
        return;
    }
    if (!window._pantauSearchDebounceTimers) window._pantauSearchDebounceTimers = {};
    const timers = window._pantauSearchDebounceTimers;
    if (timers[key]) {
        clearTimeout(timers[key]);
        delete timers[key];
    }
    let wait = typeof inputOrDelay === 'number' ? inputOrDelay : delayMs;
    if (inputOrDelay && typeof inputOrDelay === 'object' && 'value' in inputOrDelay) {
        if (!String(inputOrDelay.value || '').trim()) {
            wait = 16;
        }
    }
    timers[key] = setTimeout(() => {
        delete timers[key];
        if (typeof callback === 'function') callback();
    }, wait);
}

let komisioningState = [];

let masterJabatanState = [
    { id: 1, nama: 'Section' },
    { id: 2, nama: 'Group Leader' },
    { id: 3, nama: 'Admin' },
    { id: 4, nama: 'Operator Crane' },
    { id: 5, nama: 'Operator Telehandler' },
    { id: 6, nama: 'Operator Forklift' },
    { id: 7, nama: 'Operator Exca & Dozer' },
    { id: 8, nama: 'Operator LT & WT' },
    { id: 9, nama: 'Driver Elf' },
    { id: 10, nama: 'Rigger & Helper Lowboy' },
    { id: 11, nama: 'Oilman' },
    { id: 12, nama: 'Washingman' }
];

function normalizeMasterJabatanName(rawNama) {
    const clean = String(rawNama || '').trim();
    if (!clean) return '';
    if (clean.toLowerCase().replace(/[\s_-]+/g, ' ') === 'driver truck') return 'Driver Elf';
    return clean;
}

function normalizeMasterJabatanList(rows) {
    if (!Array.isArray(rows)) return [];
    const byKey = new Map();
    rows.forEach((item, idx) => {
        const rawName = String(typeof item === 'object' ? item?.nama : item || '').trim();
        const nama = normalizeMasterJabatanName(rawName);
        if (!nama) return;
        const key = nama.toLowerCase();
        const idNum = (typeof item === 'object' && item?.id != null && !isNaN(Number(item.id)))
            ? Number(item.id)
            : (idx + 1);
        const isExact = rawName.toLowerCase() === key;
        const prev = byKey.get(key);
        if (!prev || (!prev.isExact && isExact)) {
            byKey.set(key, { item: { id: idNum, nama }, isExact });
        }
    });
    return Array.from(byKey.values()).map(v => v.item);
}

function normalizeJabatanCanonicalKey(rawJabatan) {
    const clean = String(rawJabatan || '').trim().toLowerCase()
        .replace(/[&/+,._-]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    if (!clean) return '';
    if (/\bsection\b|\bsec\s*head\b/.test(clean)) return 'section';
    if (/\bgroup\s*leader\b|\bgl\b/.test(clean)) return 'group_leader';
    if (/\badmin/.test(clean)) return 'admin';
    if (/\bcrane\b/.test(clean)) return 'operator_crane';
    if (/\btelehandler\b/.test(clean)) return 'operator_telehandler';
    if (/\bforklift\b/.test(clean)) return 'operator_forklift';
    if (/\bexca|\bexcavator|\bdozer|\bpc\s*\d|\bdz\s*\d|\bd\d{2,3}\b/.test(clean)) return 'operator_exca_dozer';
    if (/\bltwt\b|\blt\s*wt\b|\blt\b|\bwt\b|lube\s*truck|water\s*truck/.test(clean)) return 'operator_lt_wt';
    if ((/\bdriver\b|\btruck\b|\belf\b/.test(clean)) && !/\bcrane\b/.test(clean)) return 'driver_elf';
    if (/\brigger\b|\blowboy\b|\bhelper\b/.test(clean)) return 'rigger_helper_lowboy';
    if (/\boil\s*man\b|\boilman\b/.test(clean)) return 'oilman';
    if (/\bwash\s*man\b|\bwashing\s*man\b|\bwashman\b|\bwashingman\b/.test(clean)) return 'washingman';
    return clean;
}

function matchesMasterJabatan(actualJabatan, filterJabatan) {
    const fRaw = String(filterJabatan || '').trim();
    if (!fRaw || fRaw.toLowerCase() === 'all') return true;
    const aRaw = String(actualJabatan || '').trim();
    if (!aRaw) return false;
    const aNorm = aRaw.toLowerCase().replace(/[&/+,._-]+/g, ' ').replace(/\s+/g, ' ').trim();
    const fNorm = fRaw.toLowerCase().replace(/[&/+,._-]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (aNorm === fNorm) return true;
    const aCat = normalizeJabatanCanonicalKey(aRaw);
    const fCat = normalizeJabatanCanonicalKey(fRaw);
    if (aCat && fCat && aCat === fCat) return true;
    if (fNorm.length >= 4 && aNorm.includes(fNorm)) return true;
    return false;
}

let masterPerusahaanState = [
    { id: 1, kode: 'PPA', keterangan: 'PT Putra Perkasa Abadi' },
    { id: 2, kode: 'BJM', keterangan: 'PT BJM Support' },
    { id: 3, kode: 'SRJ', keterangan: 'PT SRJ' }
];

let masterKodeRosterState = [
    { id: 1, kode: 'D', artiSistem: 'SHIFT_1', keterangan: 'SIANG / SHIFT 1 (Kode awalan D, mis. DWS, D520)' },
    { id: 2, kode: 'DWS', artiSistem: 'SHIFT_1', keterangan: 'SHIFT 1 (Day Work Shift)' },
    { id: 3, kode: 'N', artiSistem: 'SHIFT_2', keterangan: 'MALAM / SHIFT 2 (Kode awalan N, mis. NWS, N520)' },
    { id: 4, kode: 'NWS', artiSistem: 'SHIFT_2', keterangan: 'SHIFT 2 (Night Work Shift)' },
    { id: 5, kode: 'OFF', artiSistem: 'LIBUR', keterangan: 'LIBUR' },
    { id: 6, kode: 'CCUTI', artiSistem: 'CUTI', keterangan: 'CUTI' },
    { id: 7, kode: 'CUTI', artiSistem: 'CUTI', keterangan: 'CUTI' },
    { id: 8, kode: 'INDK', artiSistem: 'INDUKSI', keterangan: 'INDUKSI' },
    { id: 9, kode: 'MCU', artiSistem: 'MCU', keterangan: 'MCU (Medical Check Up)' },
    { id: 10, kode: 'TR', artiSistem: 'TRAINING', keterangan: 'TRAINING' },
    { id: 11, kode: 'DMC', artiSistem: 'MCU', keterangan: 'MCU Shift 1 / Siang' },
    { id: 12, kode: 'NMC', artiSistem: 'MCU', keterangan: 'MCU Shift 2 / Malam' }
];

// Master Kode SPI Harian per Tanggal (diisi di Master Data → Kode SPI atau disinkronkan dari Supabase)
let masterKodeSpiState = [];

function normalizeMasterSpiDateIso(rawDate) {
    const clean = String(rawDate || '').trim();
    const m = clean.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return '';
    const y = parseInt(m[1], 10);
    const mo = parseInt(m[2], 10);
    const d = parseInt(m[3], 10);
    if (y < 2020 || y > 2099 || mo < 1 || mo > 12 || d < 1 || d > 31) return '';
    return `${m[1]}-${m[2]}-${m[3]}`;
}

function makeMasterSpiDailyId(tanggalIso, fallbackId = 0) {
    const cleanIso = normalizeMasterSpiDateIso(tanggalIso);
    if (cleanIso) return Number(cleanIso.replace(/-/g, ''));
    return Number(fallbackId) || Date.now();
}

function stripSpiDailyMetadata(rawKet) {
    return String(rawKet || '')
        .replace(/\s*\[SPI_DAILY:\{[\s\S]*\}\]\s*$/i, '')
        .trim();
}

function unpackSupabaseMasterKodeSpiRows(cloudRows = []) {
    const out = [];
    const seenDates = new Set();
    (Array.isArray(cloudRows) ? cloudRows : []).forEach((r) => {
        if (!r) return;
        const rawKet = String(r.keterangan || '');
        const dailyMatch = rawKet.match(/\[SPI_DAILY:(\{[\s\S]*\})\]\s*$/i);
        if (dailyMatch) {
            try {
                const dailyMap = JSON.parse(dailyMatch[1]);
                if (dailyMap && typeof dailyMap === 'object' && !Array.isArray(dailyMap)) {
                    Object.keys(dailyMap).sort().forEach((isoKey) => {
                        const cleanIso = normalizeMasterSpiDateIso(isoKey);
                        const entry = dailyMap[isoKey];
                        if (!cleanIso || !entry || seenDates.has(cleanIso)) return;
                        seenDates.add(cleanIso);
                        const dtObj = new Date(cleanIso + 'T00:00:00');
                        out.push({
                            id: makeMasterSpiDailyId(cleanIso),
                            tanggal: cleanIso,
                            tahun: dtObj.getFullYear(),
                            bulan: dtObj.getMonth(),
                            kodePengawas: String(entry.p ?? entry.kodePengawas ?? '').trim().toUpperCase(),
                            kodeOperator: String(entry.o ?? entry.kodeOperator ?? '').trim().toUpperCase(),
                            keterangan: stripSpiDailyMetadata(entry.k ?? entry.keterangan ?? '')
                        });
                    });
                    return;
                }
            } catch (_) { /* fallback ke baris bulanan standar */ }
        }
        const directIso = normalizeMasterSpiDateIso(r.tanggal || '');
        const tahun = directIso ? Number(directIso.slice(0, 4)) : Number(r.tahun);
        const bulan = directIso ? (Number(directIso.slice(5, 7)) - 1) : Number(r.bulan);
        out.push({
            id: directIso ? makeMasterSpiDailyId(directIso, r.id) : Number(r.id),
            tanggal: directIso,
            tahun,
            bulan,
            kodePengawas: String(r.kodePengawas ?? r.kode_pengawas ?? '').trim().toUpperCase(),
            kodeOperator: String(r.kodeOperator ?? r.kode_operator ?? '').trim().toUpperCase(),
            keterangan: stripSpiDailyMetadata(rawKet)
        });
    });
    return out;
}

// Master Tanggal Merah Lemburan Perusahaan per Tanggal (YYYY-MM-DD, diisi di Master Data -> Tgl Merah)
const MASTER_TGL_MERAH_STORAGE_KEY = 'pantau_se_master_tgl_merah_v1';
let masterTglMerahState = [];

function normalizeMasterTglMerahDateIso(rawDate) {
    const clean = String(rawDate || '').trim();
    const m = clean.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return '';
    const y = parseInt(m[1], 10);
    const mo = parseInt(m[2], 10);
    const d = parseInt(m[3], 10);
    if (y < 2000 || y > 2099 || mo < 1 || mo > 12 || d < 1 || d > 31) return '';
    const check = new Date(Date.UTC(y, mo - 1, d));
    if (check.getUTCFullYear() !== y || check.getUTCMonth() !== (mo - 1) || check.getUTCDate() !== d) return '';
    return `${m[1]}-${m[2]}-${m[3]}`;
}

function makeMasterTglMerahId(tanggalIso, fallbackId = 0) {
    const cleanIso = normalizeMasterTglMerahDateIso(tanggalIso);
    if (cleanIso) return Number(cleanIso.replace(/-/g, ''));
    return Number(fallbackId) || Date.now();
}

function normalizeMasterTglMerahList(rows) {
    if (!Array.isArray(rows)) return [];
    const byIso = new Map();
    rows.forEach((item, idx) => {
        const rawDate = typeof item === 'object' ? (item?.tanggal || item?.date || '') : item;
        const iso = normalizeMasterTglMerahDateIso(rawDate);
        if (!iso) return;
        const idNum = (typeof item === 'object' && item?.id != null && !isNaN(Number(item.id)))
            ? Number(item.id)
            : makeMasterTglMerahId(iso, idx + 1);
        if (!byIso.has(iso)) {
            byIso.set(iso, { id: idNum, tanggal: iso });
        }
    });
    return Array.from(byIso.values()).sort((a, b) => a.tanggal.localeCompare(b.tanggal));
}

function saveMasterTglMerahLocal() {
    try {
        const normalized = normalizeMasterTglMerahList(masterTglMerahState);
        localStorage.setItem(MASTER_TGL_MERAH_STORAGE_KEY, JSON.stringify(normalized));
    } catch (_) { /* abaikan bila storage penuh */ }
}

function hydrateMasterTglMerahLocal() {
    try {
        const raw = localStorage.getItem(MASTER_TGL_MERAH_STORAGE_KEY);
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
            masterTglMerahState = normalizeMasterTglMerahList(parsed);
        }
    } catch (_) { /* abaikan */ }
}
hydrateMasterTglMerahLocal();

function isMasterTglMerahDate(dateIso) {
    const clean = normalizeMasterTglMerahDateIso(dateIso);
    if (!clean || !Array.isArray(masterTglMerahState) || !masterTglMerahState.length) return false;
    return masterTglMerahState.some(item => normalizeMasterTglMerahDateIso(item?.tanggal) === clean);
}

let rentalBibState = [];

let bigCraneTimeframeState = [];

const kpiPengawasStore = {}; // { [`${mpId}::${weekKey}`]: { sap, closing_rate, sqi, atr_individu, atr_anak_asuh, status, updatedAt } }

/* =====================================================================
 * 0. ATURAN WARNA DOKUMEN & PEMETAAN DOKUMEN WAJIB PER JABATAN
 * ===================================================================== */
const DOC_RULES = {
    PERMIT_BIB: { label: 'Permit BIB', warn: 60, crit: 15 },
    PERMIT_TIA: { label: 'Permit TIA', warn: 60, crit: 15 },
    LOTOTO: { label: 'LOTOTO', warn: 60, crit: 15 },
    MCU: { label: 'MCU', warn: 30, crit: 10 },
    KETINGGIAN: { label: 'Sert. Ketinggian', warn: 30, crit: 10 },
    KOMISIONING_BIB: { label: 'Komisioning BIB', warn: 30, crit: 10 },
    KOMISIONING_TIA: { label: 'Komisioning TIA', warn: 30, crit: 10 },
    KOMISIONING_TMA: { label: 'Komisioning TMA', warn: 30, crit: 10 },
    SIMPOL: { label: 'SIMPOL (SIM B2 Umum)', warn: 90, crit: 30 },
    SIO: { label: 'SIO', warn: 90, crit: 30 }
};

const ALL_DOC_KEYS = ['PERMIT_BIB', 'PERMIT_TIA', 'MCU', 'LOTOTO', 'SIMPOL', 'SIO', 'KETINGGIAN'];

/**
 * Mengembalikan daftar kode dokumen wajib berdasarkan kategori jabatan/role.
 */
function getAllowedDocsForRole(jabatan) {
    const role = String(jabatan || '').trim().toLowerCase()
        .replace(/[&/+,._-]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    if (!role) return [];
    // Admin & Section: cukup menampilkan Exp Permit (Permit BIB) dan MCU
    if (/\badmin\b/.test(role) || role.includes('admin')) {
        return ['PERMIT_BIB', 'MCU'];
    }
    if (/\bsection\b|\bsec\s*head\b/.test(role)) {
        return ['PERMIT_BIB', 'MCU'];
    }
    // Group Leader (GL): Permit BIB, Permit TIA, MCU, LOTOTO, dan SIO
    if (/\bgroup\s*leader\b|\bgl\b|\bpengawas\b/.test(role)) {
        return ['PERMIT_BIB', 'PERMIT_TIA', 'MCU', 'LOTOTO', 'SIO'];
    }
    // Operator Crane (serta Exca/Dozer/Lifting): Permit BIB, Permit TIA, SIMPOL, MCU, dan SIO
    if (/\bcrane\b|\bexca|\bexcavator|\bdozer|\blifting\b|\b(pc|dz)\s*\d+/i.test(role)) {
        return ['PERMIT_BIB', 'PERMIT_TIA', 'SIMPOL', 'MCU', 'SIO'];
    }
    // Operator Telehandler & Operator Forklift: Permit BIB, SIMPOL, MCU, dan SIO (tanpa TIA)
    if (/\btelehandler\b|\bforklift\b/.test(role)) {
        return ['PERMIT_BIB', 'SIMPOL', 'MCU', 'SIO'];
    }
    // Operator LTWT & Driver Elf/Truck: Permit BIB, Permit TIA, SIMPOL, dan MCU
    if (/\b(lt\s*wt|ltwt|lt|wt)\b|lube\s*truck|water\s*truck|\bdriver\b|\belf\b|\btruck\b/.test(role)) {
        return ['PERMIT_BIB', 'PERMIT_TIA', 'SIMPOL', 'MCU'];
    }
    // Rigger: Permit BIB, Permit TIA, MCU, LOTOTO, SIO, dan Sertifikat Ketinggian
    if (/\brigger\b/.test(role)) {
        return ['PERMIT_BIB', 'PERMIT_TIA', 'MCU', 'LOTOTO', 'SIO', 'KETINGGIAN'];
    }
    // Oilman, Washingman, dan Helper Lowboy: Permit BIB, Permit TIA, MCU, dan LOTOTO
    if (/\boil\s*man\b|\boilman\b|\bwash(?:ing)?\s*man\b|\bhelper\b|\blowboy\b/.test(role)) {
        return ['PERMIT_BIB', 'PERMIT_TIA', 'MCU', 'LOTOTO'];
    }
    return ['PERMIT_BIB', 'MCU'];
}

const LEGACY_TIA_SUFFIX_REGEX = /\s*\(\s*TIA(?:\s+ELF)?\s*\)/gi;

function stripLegacyTiaSuffix(rawNama) {
    return String(rawNama || '')
        .replace(LEGACY_TIA_SUFFIX_REGEX, '')
        .replace(/\s{2,}/g, ' ')
        .trim();
}

function isDriverElfRole(jabatan) {
    return normalizeJabatanCanonicalKey(jabatan) === 'driver_elf';
}

function isOperatorLtWtRole(jabatan) {
    return normalizeJabatanCanonicalKey(jabatan) === 'operator_lt_wt';
}

function supportsTiaTypeSelection(jabatan) {
    return isOperatorLtWtRole(jabatan) || isDriverElfRole(jabatan);
}

function normalizeTiaJenisValue(rawVal) {
    const clean = String(rawVal || '').trim().toUpperCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ');
    if (clean === 'TIA ELF') return 'TIA ELF';
    if (clean === 'TIA') return 'TIA';
    return '';
}

function getDefaultTiaJenisForRole(jabatan) {
    return isDriverElfRole(jabatan) ? 'TIA ELF' : 'TIA';
}

function isActivePermitTiaDate(dateStr) {
    if (!String(dateStr || '').trim()) return false;
    if (typeof evaluateDocumentStatus !== 'function') return true;
    const st = evaluateDocumentStatus('PERMIT_TIA', dateStr);
    return Boolean(st && st.level !== 'none' && st.level !== 'mati');
}

function getManpowerTiaBadgeType(mp, fallbackJabatan = '') {
    if (!mp || !mp.docs || !isActivePermitTiaDate(mp.docs.PERMIT_TIA)) return '';
    const explicit = normalizeTiaJenisValue(mp.docs.PERMIT_TIA_JENIS || mp.docs.tia_jenis || '');
    if (explicit) return explicit;
    if (isDriverElfRole(fallbackJabatan) || isDriverElfRole(mp.jabatan)) return 'TIA ELF';
    return 'TIA';
}

function handleMpTiaJenisUserChange(selEl) {
    if (!selEl) return;
    selEl.dataset.userPicked = '1';
}

/**
 * Menampilkan / menyembunyikan input Masa Berlaku Dokumen pada modal Manpower sesuai jabatan terpilih.
 */
function updateDocumentFieldsByRole() {
    const roleVal = document.getElementById('mp-jabatan')?.value || '';
    const isEditMode = Boolean((document.getElementById('mp-edit-id')?.value || '').trim());
    const showAll = Boolean(document.getElementById('mp-docs-show-all')?.checked);
    const docsSection = document.getElementById('mp-docs-section');
    const tiaJenisWrap = document.getElementById('mp-tia-jenis-wrap');
    const tiaJenisEl = document.getElementById('mp-tia-jenis');
    const tiaDateEl = document.getElementById('mp-exp-permit-tia');

    const syncTiaTypeControl = () => {
        if (!tiaJenisWrap || !tiaJenisEl) return;
        const canSelectTiaType = supportsTiaTypeSelection(roleVal);
        if (canSelectTiaType) {
            tiaJenisWrap.classList.remove('hidden');
            const prevRole = tiaJenisEl.dataset.lastRole || '';
            const prevTiaDate = Boolean(String(tiaDateEl?.value || '').trim()) || tiaJenisEl.dataset.hadActiveTia === '1';
            const keepElfOnSkillUp = isEditMode && prevTiaDate && isDriverElfRole(prevRole) && isOperatorLtWtRole(roleVal) && tiaJenisEl.value === 'TIA ELF';
            if (keepElfOnSkillUp) {
                tiaJenisEl.dataset.userPicked = '1';
            } else if (tiaJenisEl.dataset.userPicked !== '1') {
                tiaJenisEl.value = getDefaultTiaJenisForRole(roleVal);
            }
            tiaJenisEl.dataset.lastRole = roleVal;
        } else {
            tiaJenisWrap.classList.add('hidden');
            tiaJenisEl.dataset.lastRole = roleVal;
        }
    };

    if (!docsSection) return;

    if (!roleVal && !isEditMode && !showAll) {
        docsSection.classList.add('hidden');
        syncTiaTypeControl();
        return;
    }

    const allowed = roleVal ? getAllowedDocsForRole(roleVal) : ['PERMIT_BIB', 'PERMIT_TIA', 'MCU'];
    docsSection.classList.remove('hidden');
    docsSection.querySelectorAll('[data-doc-field]').forEach(el => {
        const key = el.getAttribute('data-doc-field');
        const hasFilledVal = Array.from(el.querySelectorAll('input')).some(inp => String(inp.value || '').trim() !== '');
        if (showAll || allowed.includes(key) || hasFilledVal) {
            el.classList.remove('hidden');
        } else {
            el.classList.add('hidden');
        }
    });
    syncTiaTypeControl();
}
const MCU_VALIDITY_MONTHS = 9;

/**
 * Menghitung tanggal jatuh tempo / MCU Ulang dari tanggal Awal MCU (+9 bulan).
 */
function calculateMcuExpiryFromAwal(awalDateStr, months = MCU_VALIDITY_MONTHS) {
    const clean = String(awalDateStr || '').trim();
    const m = clean.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return '';
    const y = parseInt(m[1], 10);
    const mo = parseInt(m[2], 10) - 1;
    const d = parseInt(m[3], 10);
    const totalMonths = mo + months;
    const targetYear = y + Math.floor(totalMonths / 12);
    const targetMonth = ((totalMonths % 12) + 12) % 12;
    const maxDay = new Date(targetYear, targetMonth + 1, 0).getDate();
    const clampedDay = Math.min(d, maxDay);
    return `${targetYear}-${String(targetMonth + 1).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
}

/**
 * Mengambil tanggal efektif MCU Ulang (= Exp MCU, masa berlaku 9 bulan dari Awal MCU).
 * Jika data lama masih menyimpan tepat +12 bulan dari Awal MCU atau kosong, otomatis disesuaikan ke +9 bulan.
 */
function getEffectiveMcuDate(mp) {
    if (!mp) return '';
    const awal = String(mp.mcu_awal || '').trim();
    const rawExplicit = (mp.mcu_ulang && String(mp.mcu_ulang).trim())
        ? String(mp.mcu_ulang).trim()
        : String(mp.docs?.MCU || '').trim();
    if (awal) {
        const expected9 = calculateMcuExpiryFromAwal(awal, MCU_VALIDITY_MONTHS);
        const legacy12 = calculateMcuExpiryFromAwal(awal, 12);
        if (!rawExplicit || rawExplicit === legacy12) {
            return expected9;
        }
    }
    return rawExplicit;
}

/**
 * Menghitung selisih hari antara tanggal target (YYYY-MM-DD) dan hari ini.
 */
function getDiffDaysFromToday(dateStr) {
    if (!dateStr) return null;
    const target = new Date(dateStr + 'T00:00:00');
    if (isNaN(target.getTime())) return null;
    const today = new Date(getTodayISO() + 'T00:00:00');
    return Math.round((target - today) / (1000 * 60 * 60 * 24));
}

/**
 * Mengevaluasi status & kelas warna dokumen berdasarkan aturan batas hari kategori dokumen.
 */
function evaluateDocumentStatus(docKey, dateStr) {
    if (!dateStr) {
        return { level: 'none', diffDays: null, subText: 'Tidak wajib', subColor: 'text-gray-400', dateColor: 'text-gray-400' };
    }
    const rule = DOC_RULES[docKey] || { warn: 30, crit: 10 };
    const diff = getDiffDaysFromToday(dateStr);
    if (diff === null) {
        return { level: 'none', diffDays: null, subText: '-', subColor: 'text-gray-400', dateColor: 'text-gray-400' };
    }
    if (diff < 0) {
        return { level: 'mati', diffDays: diff, subText: `Lewat ${Math.abs(diff)} hr`, subColor: 'text-gray-900 font-semibold', dateColor: 'text-gray-900' };
    }
    if (diff <= rule.crit) {
        return { level: 'kritis', diffDays: diff, subText: `Sisa ${diff} hr`, subColor: 'text-red-600', dateColor: 'text-gray-800' };
    }
    if (diff <= rule.warn) {
        return { level: 'warning', diffDays: diff, subText: `Sisa ${diff} hr`, subColor: 'text-amber-500', dateColor: 'text-gray-800' };
    }
    return { level: 'aman', diffDays: diff, subText: `Sisa ${diff} hr`, subColor: 'text-emerald-600', dateColor: 'text-gray-800' };
}

/* =====================================================================
 * 1. NAVIGASI SPA & EXPANDABLE SIDEBAR DROPDOWN
 * ===================================================================== */
const PAGE_META = {
    'informasi': { title: 'Beranda', subtitle: 'Pengumuman safety alert, operasional, dan administrasi Support Equipment' },
    'form-se': { title: 'Form SE', subtitle: 'Form pengambilan barang & konfirmasi penerimaan manpower Support Equipment' },
    'dashboard:kpi-se': { title: 'Dashboard › KPI SE', subtitle: 'Ringkasan performa operasional & utilitas Unit Support Equipment' },
    'dashboard:kpi-pengawas': { title: 'Dashboard › KPI Pengawas', subtitle: 'Rekap capaian SAP, Closing Rate, SQI, & ATR Group Leader (sinkron realtime)' },
    'dashboard:dokumen-analisis': { title: 'Dashboard › Dokumen Analisis', subtitle: 'Early warning masa berlaku dokumen legalitas manpower & komisioning' },
    'manpower': { title: 'Data Manpower › Dokumen Manpower', subtitle: 'Database personil, legalitas dokumen, dan pemetaan wajib per jabatan' },
    'manpower:dokumen': { title: 'Data Manpower › Dokumen Manpower', subtitle: 'Database personil, legalitas dokumen, dan pemetaan wajib per jabatan' },
    'manpower:pengajuan-permit': { title: 'Data Manpower › Pengajuan Permit', subtitle: 'Pantauan status pengajuan Permit BIB & Permit TIA serta bukti upload karyawan' },
    'performa:atr': { title: 'Performa Manpower › Data ATR', subtitle: 'Monitoring Attendance Ratio (Weekly & Monthly) serta upload data mentah web perusahaan' },
    'performa:absensi': { title: 'Performa Manpower › Data Absensi Harian', subtitle: 'Monitoring cekin harian, rekap bulanan, dan validasi status absensi' },
    'performa:input-kpi-pengawas': { title: 'Performa Manpower › Input KPI Pengawas', subtitle: 'Update berkala MTD harian hingga closing per week (Minggu–Sabtu)' },
    'utilitas:hm': { title: 'Utilitas & Operasi Unit › HM & UA', subtitle: 'Monitoring HM Daily, UA Unit, UA Weekly, UA MTD, dan upload data mentah operasi unit' },
    'utilitas:rental': { title: 'Utilitas & Operasi Unit › Rental BIB', subtitle: 'Pencatatan utilisasi & jadwal sewa unit lifting area BIB' },
    'utilitas:crane': { title: 'Utilitas & Operasi Unit › Time Frame Big Crane', subtitle: 'Monitoring status operasi, standby, dan maintenance Big Crane' },
    'utilitas:komisioning': { title: 'Utilitas & Operasi Unit › Data Komisioning Unit', subtitle: 'Monitoring masa berlaku komisioning BIB, TIA, dan TMA unit SE' },
    'utilitas:p2h': { title: 'Utilitas & Operasi Unit › Approval P2H Siaga', subtitle: 'Pantau, pratinjau PDF, dan approval pemeriksaan P2H harian operator' },
    'operasional': { title: 'Operasional SE › Lubetruck / Watertruck', subtitle: 'Data operasional gabungan multi-sheet Lubetruck & Watertruck' },
    'operasional:lt-wt': { title: 'Operasional SE › Lubetruck / Watertruck', subtitle: 'Data operasional gabungan multi-sheet Lubetruck & Watertruck' },
    'operasional:lifting': { title: 'Operasional SE › Lifting', subtitle: 'Data WO & realisasi pekerjaan operasional Lifting SE' },
    'roster': { title: 'Roster SE › Roster ALL', subtitle: 'Jadwal shift kerja bulanan per jabatan, edit manual Master Data, & upload Excel' },
    'roster:roster-all': { title: 'Roster SE › Roster ALL', subtitle: 'Jadwal shift bulanan seluruh personil SE (edit inline, Hari OFF, & layar informasi settingan)' },
    'roster:roster-personal': { title: 'Roster SE › Roster Personal', subtitle: 'Kalender bulanan per personil (View Only · jadwal & settingan unit otomatis dari Roster ALL)' },
    'roster:roster-daily': { title: 'Roster SE › Roster Daily', subtitle: 'Format laporan update crew harian siap salin & kirim ke grup (tersinkron Kode SPI Master Data)' },
    'roster:all': { title: 'Roster SE › Roster ALL (Semua Jabatan)', subtitle: 'Jadwal shift bulanan seluruh personil SE (edit inline & sinkron Master Data)' },
    'roster:gl': { title: 'Roster SE › GL (Group Leader)', subtitle: 'Jadwal shift bulanan Group Leader Support Equipment' },
    'roster:admin': { title: 'Roster SE › Admin', subtitle: 'Jadwal shift bulanan Admin Support Equipment' },
    'roster:operator-crane': { title: 'Roster SE › Operator Crane', subtitle: 'Jadwal shift bulanan Operator Crane' },
    'roster:operator-telehandler': { title: 'Roster SE › Operator Telehandler', subtitle: 'Jadwal shift bulanan Operator Telehandler' },
    'roster:operator-forklift': { title: 'Roster SE › Operator Forklift', subtitle: 'Jadwal shift bulanan Operator Forklift' },
    'roster:operator-lt-wt': { title: 'Roster SE › Operator LT & WT', subtitle: 'Jadwal shift bulanan Operator Lube Truck & Water Truck' },
    'roster:operator-exca-dozer': { title: 'Roster SE › Operator Exca & Dozer', subtitle: 'Jadwal shift bulanan Operator Excavator & Dozer' },
    'roster:driver-elf': { title: 'Roster SE › Driver Elf', subtitle: 'Jadwal shift bulanan Driver Elf' },
    'roster:rigger-lowboy': { title: 'Roster SE › Rigger & Helper Lowboy', subtitle: 'Jadwal shift bulanan Rigger & Helper Lowboy' },
    'roster:oilman': { title: 'Roster SE › Oilman', subtitle: 'Jadwal shift bulanan Oilman' },
    'roster:washingman': { title: 'Roster SE › Washingman', subtitle: 'Jadwal shift bulanan Washingman' },
    'master:manpower': { title: 'Master Data › Nama Manpower', subtitle: 'Atur master personil terhubung ke seluruh tabel, filter, & dropdown aplikasi' },
    'master:jabatan': { title: 'Master Data › Jabatan', subtitle: 'Atur daftar jabatan/role yang terhubung ke filter & pemetaan dokumen wajib' },
    'master:perusahaan': { title: 'Master Data › Perusahaan', subtitle: 'Atur daftar perusahaan mitra/kontraktor terhubung ke data manpower' },
    'master:unit': { title: 'Master Data › Unit, HM Charge & Rental Rate', subtitle: 'Atur nama unit, type unit, standar HM charge, & harga rental per unit' },
    'master:kode-roster': { title: 'Master Data › Kode Roster', subtitle: 'Atur kode roster & keterangan sistem (DWS, NWS, OFF, CCUTI, dll.)' },
    'master:kode-spi': { title: 'Master Data › Kode SPI', subtitle: 'Atur Kode SPI Pengawas & Operator tiap bulan (terhubung otomatis ke Roster Daily)' },
    'master:tgl-merah': { title: 'Master Data › Tanggal Merah', subtitle: 'Atur tanggal merah lemburan perusahaan per tahun (otomatis menghitung indeks 25 di Roster Personal)' },
    'master:link-dokumen': { title: 'Master Data › Link Tautan Dokumen', subtitle: 'Atur link tautan pengajuan Permit BIB & Permit TIA serta pantau bukti pengajuan karyawan' },
    'recycle': { title: 'Tong Sampah', subtitle: 'Data terhapus dari Data Manpower, Roster, & modul lain (otomatis terhapus setelah 15 hari)' },
    'searching': { title: 'Cari', subtitle: 'Cari menu, sub-menu, tautan cepat, dan data lintas modul' },
    'profil': { title: 'Profil', subtitle: 'Informasi akun pengguna dan akses menu lainnya' }
};

const SIDEBAR_DROPDOWN_KEYS = ['dashboard', 'manpower', 'performa', 'utilitas', 'operasional', 'roster'];
let activeRosterViewMode = 'roster-personal'; // 'roster-personal' | 'roster-all' | 'roster-daily'

/* =====================================================================
 * 1B. NATIVE MOBILE BACK-GESTURE & BROWSER HISTORY STACK (SPA)
 *     - Mode HP di Halaman Utama (Beranda): 2x gesek/ketuk kembali untuk keluar
 *       dengan pesan kecil "Ketuk lagi untuk keluar" sesuai tema (tidak mundur
 *       ke menu-menu sebelumnya).
 *     - Saat berada di menu selain Beranda, gesek kembali tetap mundur normal
 *       hingga kembali ke Beranda.
 * ===================================================================== */
let _pantauHistoryInitialized = false;
let _pantauHistoryPushSupported = false;
let _pantauHistoryDepth = 0;
let _pantauHandlingPopState = false;
let _pantauRewindingToHome = false;
let _pantauExitConfirmTimer = null;
let _pantauExitConfirmUntil = 0;
let _pantauNavFallbackStack = [{ section: 'informasi', subSection: '', chatId: null }];

function isPantauOnHomeRoot() {
    return currentSection === 'informasi' && (typeof activeInfoChatId === 'undefined' || activeInfoChatId === null);
}

function isPantauMobileBackMode() {
    return typeof window !== 'undefined' && window.innerWidth < 1024;
}

function showPantauExitHintToast(text = 'Ketuk lagi untuk keluar') {
    if (typeof document === 'undefined') return;
    let el = document.getElementById('pantau-exit-hint-toast');
    if (!el) {
        el = document.createElement('div');
        el.id = 'pantau-exit-hint-toast';
        el.className = 'pantau-exit-hint-toast';
        el.setAttribute('role', 'status');
        el.setAttribute('aria-live', 'polite');
        document.body.appendChild(el);
    }
    el.textContent = text;
    // Paksa reflow agar transisi muncul selalu mulus
    void el.offsetWidth;
    el.classList.add('is-visible');
}

function hidePantauExitHintToast() {
    if (typeof document === 'undefined') return;
    const el = document.getElementById('pantau-exit-hint-toast');
    if (el) el.classList.remove('is-visible');
}

function cancelPantauExitConfirmAndRearm(shouldRearmHomeGuard = false) {
    if (_pantauExitConfirmTimer) {
        clearTimeout(_pantauExitConfirmTimer);
        _pantauExitConfirmTimer = null;
    }
    _pantauExitConfirmUntil = 0;
    hidePantauExitHintToast();
    if (shouldRearmHomeGuard && _pantauHistoryPushSupported && isPantauMobileBackMode() && isPantauOnHomeRoot() && _pantauHistoryDepth === 0) {
        const homeGuard = { pantauNav: true, depth: 1, isHomeRoot: true, section: 'informasi', subSection: '', chatId: null };
        try {
            window.history.pushState(homeGuard, '');
            _pantauHistoryDepth = 1;
        } catch (_) { /* abaikan */ }
    }
}

function armPantauDoubleBackExit() {
    if (_pantauExitConfirmTimer) clearTimeout(_pantauExitConfirmTimer);
    _pantauExitConfirmUntil = Date.now() + 2200;
    showPantauExitHintToast('Ketuk lagi untuk keluar');
    _pantauExitConfirmTimer = setTimeout(() => {
        _pantauExitConfirmTimer = null;
        _pantauExitConfirmUntil = 0;
        hidePantauExitHintToast();
        // Jika pengguna batal keluar dalam 2.2 detik dan masih di Halaman Utama, pasang lagi guard depth 1
        if (_pantauHistoryPushSupported && isPantauMobileBackMode() && isPantauOnHomeRoot() && _pantauHistoryDepth === 0) {
            const homeGuard = { pantauNav: true, depth: 1, isHomeRoot: true, section: 'informasi', subSection: '', chatId: null };
            try {
                window.history.pushState(homeGuard, '');
                _pantauHistoryDepth = 1;
            } catch (_) { /* abaikan */ }
        }
    }, 2200);
}

function initPantauSpaHistory() {
    if (_pantauHistoryInitialized || typeof window === 'undefined') return;
    _pantauHistoryInitialized = true;

    const exitSentinel = { pantauNav: true, depth: 0, exitSentinel: true, section: 'informasi', subSection: '', chatId: null };
    const homeGuard = { pantauNav: true, depth: 1, isHomeRoot: true, section: 'informasi', subSection: '', chatId: null };
    try {
        window.history.replaceState(exitSentinel, '');
        if (isPantauMobileBackMode()) {
            window.history.pushState(homeGuard, '');
            _pantauHistoryDepth = 1;
        } else {
            _pantauHistoryDepth = 0;
        }
        _pantauHistoryPushSupported = true;
    } catch (_) {
        _pantauHistoryPushSupported = false;
        _pantauHistoryDepth = 0;
    }
    _pantauNavFallbackStack = [{ section: 'informasi', subSection: '', chatId: null }];

    window.addEventListener('popstate', (event) => {
        // Tutup drawer/modal ringan yang mungkin sedang terbuka saat back gesture
        if (typeof closeMobileSubmenuDrawer === 'function') closeMobileSubmenuDrawer();
        if (typeof closeMobileFilterDrawer === 'function') closeMobileFilterDrawer(true);
        if (typeof closePantauThemeModal === 'function') closePantauThemeModal();

        const st = event.state;

        // Jika popstate berasal dari rewind internal kembali ke Halaman Utama, jangan tampilkan toast keluar
        if (_pantauRewindingToHome) {
            _pantauRewindingToHome = false;
            const rewDepth = (st && st.pantauNav && Number.isFinite(Number(st.depth))) ? Math.max(0, Number(st.depth)) : (isPantauMobileBackMode() ? 1 : 0);
            _pantauHistoryDepth = rewDepth;
            return;
        }

        // Mode HP saat sedang di Halaman Utama (Beranda): jangan mundur ke menu lama; langsung aktifkan 2x gesek untuk keluar
        if (isPantauMobileBackMode() && isPantauOnHomeRoot()) {
            const stDepth = (st && st.pantauNav && Number.isFinite(Number(st.depth))) ? Math.max(0, Number(st.depth)) : 0;
            _pantauHistoryDepth = stDepth;
            if (stDepth > 0 && _pantauHistoryPushSupported) {
                // Pastikan posisi history langsung ke dasar (depth 0 / exitSentinel) agar gesekan ke-2 langsung keluar app
                _pantauRewindingToHome = true;
                try { window.history.go(-stDepth); } catch (_) { _pantauRewindingToHome = false; }
                _pantauHistoryDepth = 0;
            }
            armPantauDoubleBackExit();
            return;
        }

        const targetSec = (st && st.pantauNav && st.section) ? st.section : 'informasi';
        const targetChat = (st && st.pantauNav && st.chatId !== null && st.chatId !== undefined) ? Number(st.chatId) : null;
        const targetSub = targetChat !== null
            ? String(targetChat)
            : ((st && st.pantauNav && st.subSection) ? st.subSection : null);
        const nextDepth = (st && st.pantauNav && Number.isFinite(Number(st.depth))) ? Math.max(0, Number(st.depth)) : 0;

        _pantauHistoryDepth = nextDepth;
        if (_pantauNavFallbackStack.length > nextDepth + 1) {
            _pantauNavFallbackStack.length = nextDepth + 1;
        }

        // Jika UI sudah persis berada di halaman target, lewati render ulang
        const curChat = (currentSection === 'informasi' && activeInfoChatId !== null) ? Number(activeInfoChatId) : null;
        const sameSec = currentSection === targetSec;
        const sameSub = targetSec === 'informasi'
            ? (curChat === targetChat)
            : (targetSec === 'form-se'
                ? ((currentSubSection || '') === (targetSub || ''))
                : (currentSubSection === (targetSub || currentSubSection)));
        if (sameSec && sameSub) return;

        _pantauHandlingPopState = true;
        try {
            navigateTo(targetSec, targetSub, { fromPopState: true });
        } finally {
            _pantauHandlingPopState = false;
        }

        // Jika hasil popstate mendarat di Halaman Utama pada mode HP di depth 0, pasang guard depth 1 agar gesek berikut 2x keluar
        if (isPantauMobileBackMode() && isPantauOnHomeRoot() && _pantauHistoryDepth === 0 && _pantauHistoryPushSupported) {
            try {
                window.history.pushState(homeGuard, '');
                _pantauHistoryDepth = 1;
            } catch (_) { /* abaikan */ }
        }
    });
}

function handleMobileAppBack() {
    if (_pantauHistoryPushSupported && _pantauHistoryDepth > 0) {
        try {
            window.history.back();
            return;
        } catch (_) { /* fallback ke stack memori */ }
    }
    if (_pantauNavFallbackStack.length > 1) {
        _pantauNavFallbackStack.pop();
        const prev = _pantauNavFallbackStack[_pantauNavFallbackStack.length - 1];
        _pantauHistoryDepth = Math.max(0, _pantauNavFallbackStack.length - 1);
        if (prev) {
            navigateTo(prev.section || 'informasi', prev.chatId !== null ? String(prev.chatId) : (prev.subSection || null), { fromPopState: true });
            return;
        }
    }
    const overflowSections = ['manpower', 'performa', 'utilitas', 'operasional', 'master'];
    const role = typeof getNormalizedAccessRole === 'function' ? getNormalizedAccessRole() : 'admin';
    if (currentSection === 'form-se') {
        if (role === 'admin' && currentSubSection) {
            navigateTo('form-se', null, { skipHistory: true });
            return;
        }
        if (window.innerWidth < 1024 && role === 'admin') {
            navigateTo('profil', null, { skipHistory: true });
            return;
        }
        navigateTo('informasi', null, { skipHistory: true });
        return;
    }
    if (window.innerWidth < 1024 && currentSection === 'roster' && currentSubSection && currentSubSection !== 'roster-personal') {
        navigateTo('roster', 'roster-personal', { skipHistory: true });
        return;
    }
    if (window.innerWidth < 1024 && role !== 'karyawan' && overflowSections.includes(currentSection)) {
        navigateTo('profil', null, { skipHistory: true });
        return;
    }
    navigateTo('informasi', null, { skipHistory: true });
}

if (typeof window !== 'undefined') {
    initPantauSpaHistory();
}

function setSidebarDropdown(menuKey, isOpen) {
    if (menuKey === 'dashboard' && typeof getNormalizedAccessRole === 'function' && getNormalizedAccessRole() === 'karyawan') {
        isOpen = false;
    }
    const submenu = document.getElementById(`${menuKey}-submenu`);
    const chevron = document.getElementById(`${menuKey}-chevron`);
    if (submenu) {
        const curOpen = submenu.dataset.ddOpen !== undefined
            ? submenu.dataset.ddOpen === '1'
            : !submenu.classList.contains('hidden');
        if (curOpen === Boolean(isOpen) && submenu.dataset.ddOpen !== undefined) return;
        submenu.dataset.ddOpen = isOpen ? '1' : '0';
        if (isOpen) {
            if (submenu.classList.contains('hidden')) submenu.classList.remove('hidden');
            submenu.style.display = '';
        } else {
            submenu.style.display = 'none';
        }
    }
    if (chevron) {
        // Gunakan inline transform (bukan classList rotate-90) agar tidak memicu MutationObserver cdn.tailwindcss.com
        if (chevron.classList.contains('rotate-90')) chevron.classList.remove('rotate-90');
        chevron.style.transform = isOpen ? 'rotate(90deg)' : '';
    }
}

function setFastSpaSectionVisibility(sec, show) {
    if (!sec) return;
    const targetState = show ? '0' : '1';
    if (sec.dataset.panelHidden === targetState) return;
    sec.dataset.panelHidden = targetState;
    if (show) {
        if (sec.classList.contains('hidden')) sec.classList.remove('hidden');
        if (!sec.classList.contains('flex')) sec.classList.add('flex');
        sec.style.display = 'flex';
    } else {
        sec.style.display = 'none';
    }
}

function setFastFlexVisibility(el, show) {
    if (!el) return;
    const targetState = show ? '0' : '1';
    if (el.dataset.panelHidden === targetState) return;
    el.dataset.panelHidden = targetState;
    if (show) {
        if (el.classList.contains('hidden')) el.classList.remove('hidden');
        if (!el.classList.contains('flex')) el.classList.add('flex');
        el.style.display = 'flex';
    } else {
        el.style.display = 'none';
    }
}

function isFastPanelVisible(el) {
    if (!el) return false;
    if (el.dataset.panelHidden !== undefined) return el.dataset.panelHidden === '0';
    return !el.classList.contains('hidden') && el.style.display !== 'none';
}

function toggleSidebarDropdown(menuKey) {
    const submenu = document.getElementById(`${menuKey}-submenu`);
    if (!submenu) return;
    const isCurrentlyOpen = submenu.dataset.ddOpen !== undefined
        ? submenu.dataset.ddOpen === '1'
        : !submenu.classList.contains('hidden');
    const willOpen = !isCurrentlyOpen;
    SIDEBAR_DROPDOWN_KEYS.forEach(key => {
        setSidebarDropdown(key, key === menuKey ? willOpen : false);
    });
}

let _pantauNavRenderToken = 0;
window._pantauDataRev = 1;
const _pantauRenderedViewMap = new Map();

function invalidatePantauRenderCache() {
    window._pantauDataRev = (window._pantauDataRev || 1) + 1;
    _pantauRenderedViewMap.clear();
}
window.invalidatePantauRenderCache = invalidatePantauRenderCache;

function isCachedViewDomReady(section, subSection) {
    if (section === 'informasi') {
        if (activeInfoChatId !== null) return false;
        const feed = document.getElementById('informasi-feed-list');
        return Boolean(feed && feed.children.length > 0);
    }
    if (section === 'dashboard') {
        if (subSection === 'kpi-se') {
            const tab = (typeof activeKpiSeTab !== 'undefined' && activeKpiSeTab) ? activeKpiSeTab : 'lifting';
            const p = document.getElementById(`kpi-se-panel-${tab}`);
            return Boolean(p && p.children.length > 0);
        }
        if (subSection === 'kpi-pengawas') return Boolean(document.getElementById('dashboard-kpi-pengawas-tbody')?.children.length);
        if (subSection === 'dokumen-analisis') {
            const host = document.getElementById('sub-dokumen-analisis');
            return Boolean(host && (host.querySelector('.doc-board-col') || document.getElementById('dokumen-warning-list')?.children.length));
        }
        return false;
    }
    if (section === 'manpower') {
        if (subSection === 'pengajuan-permit') return Boolean(document.getElementById('manpower-pengajuan-permit-host')?.children.length);
        return Boolean(document.getElementById('manpower-table-body')?.children.length);
    }
    if (section === 'performa') {
        if (subSection === 'input-kpi-pengawas') return Boolean(document.getElementById('input-kpi-pengawas-tbody')?.children.length);
        if (subSection === 'absensi') {
            const subV = (typeof activeAbsensiSubView !== 'undefined') ? activeAbsensiSubView : 'monitoring';
            const id = subV === 'monthly' ? 'absensi-monthly-tbody' : 'performa-absensi-tbody';
            return Boolean(document.getElementById(id)?.children.length);
        }
        const atrV = (typeof activeAtrSubView !== 'undefined') ? activeAtrSubView : 'monitoring';
        const atrMap = { monitoring: 'performa-atr-tbody', weekly: 'atr-weekly-tbody', monthly: 'atr-monthly-tbody', punishment: 'punishment-history-tbody' };
        return Boolean(document.getElementById(atrMap[atrV] || 'performa-atr-tbody')?.children.length);
    }
    if (section === 'utilitas') {
        if (subSection === 'hm') {
            const hmMap = { hm: 'hm-unit-tbody', ua: 'ua-unit-tbody', 'ua-weekly': 'ua-weekly-tbody', 'ua-mtd': 'ua-mtd-tbody' };
            return Boolean(document.getElementById(hmMap[activeHmUaSubView] || 'hm-unit-tbody')?.children.length);
        }
        if (subSection === 'rental') return Boolean(document.getElementById('rental-bib-tbody')?.children.length);
        if (subSection === 'crane') return Boolean(document.getElementById('crane-timeframe-tbody')?.children.length);
        if (subSection === 'komisioning') return Boolean(document.getElementById('komisioning-table-body')?.children.length);
        return false;
    }
    if (section === 'operasional') {
        const id = subSection === 'lifting' ? 'ops-lifting-tbody' : 'ops-ltwt-tbody';
        return Boolean(document.getElementById(id)?.children.length);
    }
    if (section === 'roster') {
        if (activeRosterViewMode === 'roster-all') {
            const tbody = document.getElementById('roster-table-body');
            return Boolean(tbody && tbody.children.length > 0 && tbody.dataset.renderedSubMenu === activeRosterSubMenu);
        }
        if (activeRosterViewMode === 'roster-daily') return Boolean(document.getElementById('roster-daily-preview')?.textContent.length);
        return false; // roster-personal ringan (<2ms) & punya logika reset Admin
    }
    if (section === 'master') {
        if (subSection === 'link-dokumen') return Boolean(document.getElementById('master-doc-links-host')?.children.length);
        const tabEl = document.getElementById(`master-tab-${subSection}`);
        return Boolean(tabEl?.querySelector('tbody')?.children.length);
    }
    if (section === 'searching') {
        const qVal = String(document.getElementById('global-search-input')?.value || '').trim();
        return !qVal && Boolean(document.getElementById('global-search-results')?.children.length);
    }
    if (section === 'form-se') {
        return false; // Form SE ringan & status pengambilan harus selalu terbaru
    }
    if (section === 'profil') {
        return Boolean(document.getElementById('profil-content-host')?.children.length);
    }
    return false;
}

function navigateTo(section, subSection = null, opts = {}) {
    initPantauSpaHistory();

    if (typeof resolveAllowedNavigationTarget === 'function') {
        const resolved = resolveAllowedNavigationTarget(section, subSection);
        if (resolved.redirected && resolved.reason && typeof showToast === 'function') {
            showToast(resolved.reason, 'info');
        }
        section = resolved.section;
        subSection = resolved.subSection || null;
    }
    if (section === 'roster' && typeof normalizeRosterSubMenuKey === 'function' && subSection && !['roster-all', 'roster-personal', 'roster-daily'].includes(subSection)) {
        subSection = normalizeRosterSubMenuKey(subSection);
    }

    const prevSection = currentSection;
    const prevSubSection = currentSubSection;
    const prevChatId = (prevSection === 'informasi' && activeInfoChatId !== null) ? Number(activeInfoChatId) : null;

    const isMobileGlOrSection = (typeof window !== 'undefined' && window.innerWidth < 1024)
        && (typeof getNormalizedAccessRole === 'function')
        && ['gl', 'section'].includes(getNormalizedAccessRole());
    const defaultSubs = { dashboard: isMobileGlOrSection ? 'kpi-pengawas' : 'kpi-se', manpower: 'dokumen', performa: 'atr', utilitas: 'hm', operasional: 'lt-wt', roster: 'roster-personal', master: 'manpower' };
    const nextChatId = (section === 'informasi' && subSection && !isNaN(Number(subSection))) ? Number(subSection) : null;
    const nextSubSection = section === 'informasi'
        ? (nextChatId !== null ? String(nextChatId) : '')
        : (subSection || defaultSubs[section] || '');

    const isChanged = (section !== prevSection) || (nextSubSection !== prevSubSection) || (nextChatId !== prevChatId);

    // Jika pengguna sudah berada di Beranda dan mengetuk tombol Beranda (Home) lagi -> gulir mulus ke atas postingan terbaru
    if (section === 'informasi' && nextChatId === null && !isChanged && !opts.fromPopState) {
        try {
            window.scrollTo({ top: 0, behavior: 'smooth' });
            const scrollTargets = [
                document.querySelector('#app-main-shell > main'),
                document.getElementById('section-informasi'),
                document.getElementById('informasi-feed-view'),
                document.getElementById('informasi-list-container')
            ];
            scrollTargets.forEach((el) => {
                if (el && el.scrollTop > 0) {
                    if (typeof el.scrollTo === 'function') el.scrollTo({ top: 0, behavior: 'smooth' });
                    else el.scrollTop = 0;
                }
            });
            if (typeof syncMobileDockScrollState === 'function') {
                setTimeout(() => syncMobileDockScrollState(), 250);
            }
        } catch (_) { /* abaikan */ }
        return;
    }

    // Kelola stack Browser History:
    // - Saat kembali ke Halaman Utama (Beranda) pada mode HP: reset ke depth 1 (homeGuard) agar
    //   geser-kembali langsung menampilkan "Ketuk lagi untuk keluar" (2x gesek keluar app) tanpa memutar menu lama.
    if (!opts.fromPopState && !_pantauHandlingPopState && !opts.skipHistory) {
        if (isChanged) {
            cancelPantauExitConfirmAndRearm(false);
            const isGoingToRootHome = (section === 'informasi' && nextChatId === null);
            const targetHomeDepth = isPantauMobileBackMode() ? 1 : 0;
            if (isGoingToRootHome) {
                const rewindSteps = _pantauHistoryDepth - targetHomeDepth;
                _pantauHistoryDepth = targetHomeDepth;
                _pantauNavFallbackStack = [{ section: 'informasi', subSection: '', chatId: null }];
                if (_pantauHistoryPushSupported) {
                    if (rewindSteps > 0) {
                        _pantauRewindingToHome = true;
                        try { window.history.go(-rewindSteps); } catch (_) { _pantauRewindingToHome = false; }
                    } else if (rewindSteps < 0) {
                        const homeGuard = { pantauNav: true, depth: 1, isHomeRoot: true, section: 'informasi', subSection: '', chatId: null };
                        try { window.history.pushState(homeGuard, ''); } catch (_) { /* ignore */ }
                    }
                }
            } else {
                // Jika mode HP dan sempat di depth 0 (setelah toast keluar), pastikan guard home ada dulu
                if (_pantauHistoryPushSupported && isPantauMobileBackMode() && _pantauHistoryDepth === 0) {
                    const homeGuard = { pantauNav: true, depth: 1, isHomeRoot: true, section: 'informasi', subSection: '', chatId: null };
                    try {
                        window.history.pushState(homeGuard, '');
                        _pantauHistoryDepth = 1;
                    } catch (_) { /* ignore */ }
                }
                _pantauHistoryDepth += 1;
                const nextState = { pantauNav: true, depth: _pantauHistoryDepth, section, subSection: nextSubSection, chatId: nextChatId };
                _pantauNavFallbackStack.push({ section, subSection: nextSubSection, chatId: nextChatId });
                if (_pantauHistoryPushSupported) {
                    try { window.history.pushState(nextState, ''); } catch (_) { _pantauHistoryPushSupported = false; }
                }
            }
        }
    }

    currentSection = section;
    currentSubSection = nextSubSection;
    const navToken = ++_pantauNavRenderToken;

    // =========================================================================
    // FASE 1 (ZERO-REFLOW & ZERO TAILWIND-CDN SUBTREE SCAN < 2ms):
    // 1. Hitung & gerakkan Mobile Nav Pill + Sidebar DULU sebelum mengubah
    //    display section besar agar pembacaan offsetWidth bebas forced-reflow!
    // 2. Toggle section & sub-panel via style.display (bukan mutasi class berulang)
    //    agar MutationObserver cdn.tailwindcss.com tidak men-scan ribuan elemen tabel!
    // =========================================================================

    // Persiapkan state sub-menu lebih awal (tanpa menyentuh DOM besar dulu)
    let activeMpTab = currentSubSection === 'pengajuan-permit' ? 'pengajuan-permit' : 'dokumen';
    let rosterTeamInfo = null;
    if (section === 'informasi') {
        activeInfoChatId = (subSection && !isNaN(Number(subSection))) ? Number(subSection) : null;
    }
    if (section === 'form-se' && typeof setFormSeActiveIdFromNav === 'function') {
        setFormSeActiveIdFromNav(currentSubSection || null);
    }
    if (typeof syncMobileInfoAddFab === 'function') syncMobileInfoAddFab();
    if (section === 'roster') {
        rosterTeamInfo = typeof getManpowerTeamInfo === 'function' ? getManpowerTeamInfo() : null;
        const isViewSwitch = ['roster-all', 'roster-personal', 'roster-daily'].includes(currentSubSection);
        if (isViewSwitch) {
            activeRosterViewMode = currentSubSection;
            if (currentSubSection === 'roster-all' && rosterTeamInfo?.isManpower) {
                if (!Array.isArray(rosterTeamInfo.allowedRosterSubTabs) || !rosterTeamInfo.allowedRosterSubTabs.includes(activeRosterSubMenu)) {
                    activeRosterSubMenu = rosterTeamInfo.defaultRosterSubTab;
                }
            }
        } else {
            activeRosterViewMode = 'roster-all';
            activeRosterSubMenu = currentSubSection || (rosterTeamInfo?.isManpower ? rosterTeamInfo.defaultRosterSubTab : 'all');
        }

        if (rosterTeamInfo?.isManpower && Array.isArray(rosterTeamInfo.allowedRosterSubTabs)) {
            if (!rosterTeamInfo.allowedRosterSubTabs.includes(activeRosterSubMenu)) {
                activeRosterSubMenu = rosterTeamInfo.defaultRosterSubTab;
            }
        }
    }

    // 1A. Perbarui Mobile Bottom Navigation & Pill Slider DULU (layout masih bersih -> 0.05ms!)
    if (typeof updateMobileNavigationUi === 'function') {
        updateMobileNavigationUi(section, currentSubSection);
    }

    // 1B. Perbarui Judul & Subjudul Top Header via textNode.nodeValue (tanpa childList mutation!)
    const metaKey = currentSubSection ? `${section}:${currentSubSection}` : section;
    const meta = PAGE_META[metaKey] || PAGE_META[section] || { title: 'PANTAU SE', subtitle: '' };
    const titleEl = document.getElementById('header-page-title');
    const subEl = document.getElementById('header-page-subtitle');
    const nextTitle = (section === 'informasi' && activeInfoChatId !== null) ? 'Beranda › Obrolan' : meta.title;
    if (titleEl && titleEl.textContent !== nextTitle) {
        if (titleEl.childNodes.length === 1 && titleEl.firstChild.nodeType === 3) titleEl.firstChild.nodeValue = nextTitle;
        else titleEl.textContent = nextTitle;
    }
    if (subEl && subEl.textContent !== meta.subtitle) {
        if (subEl.childNodes.length === 1 && subEl.firstChild.nodeType === 3) subEl.firstChild.nodeValue = meta.subtitle;
        else subEl.textContent = meta.subtitle;
    }

    // 1C. Pastikan hanya dropdown milik section aktif yang terbuka (kecuali refresh latar belakang agar submenu yang sedang dibuka user tidak tertutup)
    if (!opts || !opts.preserveSidebarDropdowns) {
        SIDEBAR_DROPDOWN_KEYS.forEach(key => {
            setSidebarDropdown(key, key === section);
        });
    }

    // 1D. Perbarui styling aktif tombol Sidebar Utama via data-nav-active (ZERO mutasi classList -> bebas scan cdn.tailwindcss.com!)
    document.querySelectorAll('.nav-sidebar-item').forEach(btn => {
        const isActive = btn.id === `sidebar-btn-${section}`;
        if (btn.dataset.navStripped !== '1') {
            btn.dataset.navStripped = '1';
            btn.classList.remove('bg-teal-500', 'text-white', 'shadow-sm', 'shadow-teal-500/25', 'font-semibold');
            if (!btn.classList.contains('text-gray-600')) btn.classList.add('text-gray-600');
            if (!btn.classList.contains('font-medium')) btn.classList.add('font-medium');
        }
        const nextVal = isActive ? '1' : '0';
        if (btn.dataset.navActive !== nextVal) {
            btn.dataset.navActive = nextVal;
        }
    });

    // 1E. Perbarui styling aktif Submenu Sidebar via data-sub-active (ZERO mutasi classList!)
    const updateSubButtons = (selector, attr, activeKey) => {
        document.querySelectorAll(selector).forEach(btn => {
            const isAct = btn.getAttribute(attr) === activeKey;
            if (btn.dataset.subStripped !== '1') {
                btn.dataset.subStripped = '1';
                btn.classList.remove('font-semibold', 'text-teal-600', 'bg-teal-50');
                if (!btn.classList.contains('font-medium')) btn.classList.add('font-medium');
                if (!btn.classList.contains('text-gray-600')) btn.classList.add('text-gray-600');
                const dot = btn.querySelector('span > span:first-child');
                if (dot) {
                    dot.classList.remove('bg-teal-500');
                    if (!dot.classList.contains('bg-gray-300')) dot.classList.add('bg-gray-300');
                }
            }
            const nextVal = isAct ? '1' : '0';
            if (btn.dataset.subActive !== nextVal) {
                btn.dataset.subActive = nextVal;
            }
        });
    };
    updateSubButtons('.subnav-item', 'data-subnav', section === 'dashboard' ? currentSubSection : '');
    updateSubButtons('.subnav-manpower-item', 'data-subnav-manpower', section === 'manpower' ? currentSubSection : '');
    updateSubButtons('.subnav-performa-item', 'data-subnav-performa', section === 'performa' ? currentSubSection : '');
    updateSubButtons('.subnav-utilitas-item', 'data-subnav-utilitas', section === 'utilitas' ? currentSubSection : '');
    updateSubButtons('.subnav-operasional-item', 'data-subnav-operasional', section === 'operasional' ? currentSubSection : '');
    updateSubButtons('.subnav-roster-item', 'data-subnav-roster', section === 'roster' ? activeRosterViewMode : '');

    // 1F. Reset scroll SEBELUM mengubah display section besar (mencegah forced synchronous layout!)
    if (isChanged && typeof window !== 'undefined') {
        window.scrollTo(0, 0);
    }

    // Pastikan DOM Form SE sudah terinjeksi sebelum toggle visibility section
    if (section === 'form-se' && typeof ensureFormSeDom === 'function') {
        ensureFormSeDom();
    }

    // 1G. Tampilkan section & sub-panel aktif via style.display (tanpa mutasi atribut/class pada <main> atau <body>!)
    document.querySelectorAll('.spa-section').forEach(sec => {
        setFastSpaSectionVisibility(sec, sec.id === `section-${section}`);
    });

    if (section === 'dashboard') {
        document.querySelectorAll('.dash-subsection').forEach(sub => {
            setFastFlexVisibility(sub, sub.id === `sub-${currentSubSection}`);
        });
    } else if (section === 'manpower') {
        if (typeof ensureManpowerSubViewsDom === 'function') ensureManpowerSubViewsDom();
        ['dokumen', 'pengajuan-permit'].forEach(tab => {
            setFastFlexVisibility(document.getElementById(`manpower-tab-${tab}`), tab === activeMpTab);
        });
    } else if (section === 'performa') {
        ['atr', 'absensi', 'input-kpi-pengawas'].forEach(tab => {
            setFastFlexVisibility(document.getElementById(`performa-tab-${tab}`), tab === currentSubSection);
        });
    } else if (section === 'utilitas') {
        if (typeof ensureUtilitasP2hDom === 'function') ensureUtilitasP2hDom();
        ['hm', 'rental', 'crane', 'komisioning', 'p2h'].forEach(tab => {
            setFastFlexVisibility(document.getElementById(`utilitas-tab-${tab}`), tab === currentSubSection);
        });
    } else if (section === 'operasional') {
        ['lt-wt', 'lifting'].forEach(tab => {
            setFastFlexVisibility(document.getElementById(`operasional-tab-${tab}`), tab === currentSubSection);
            const mobBtn = document.getElementById(`ops-mob-tab-${tab}`);
            if (mobBtn && mobBtn.dataset.opsAct !== (tab === currentSubSection ? '1' : '0')) {
                mobBtn.dataset.opsAct = tab === currentSubSection ? '1' : '0';
                mobBtn.className = tab === currentSubSection
                    ? 'flex-1 py-1.5 px-2.5 rounded-lg text-xs font-semibold bg-white text-teal-600 shadow-sm transition-all'
                    : 'flex-1 py-1.5 px-2.5 rounded-lg text-xs font-medium text-gray-600 hover:text-gray-800 transition-all';
            }
        });
    } else if (section === 'roster') {
        ['roster-all', 'roster-personal', 'roster-daily'].forEach(mode => {
            setFastFlexVisibility(document.getElementById(`roster-view-${mode.replace('roster-', '')}`), mode === activeRosterViewMode);
        });
        if (typeof syncRosterCategoryBarForUser === 'function') {
            syncRosterCategoryBarForUser();
        } else {
            document.querySelectorAll('.roster-subtab-btn').forEach(btn => {
                const isAct = btn.getAttribute('data-roster-subtab') === activeRosterSubMenu;
                btn.className = isAct
                    ? 'roster-subtab-btn shrink-0 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white text-teal-600 shadow-sm transition-all'
                    : 'roster-subtab-btn shrink-0 px-3 py-1.5 rounded-lg text-xs font-medium text-gray-600 hover:text-gray-800 transition-all';
            });
        }

        // Persiapkan default personil Roster Personal secara sinkron (agar pemanggil seperti Search bisa langsung menimpa)
        if (activeRosterViewMode === 'roster-personal' && !opts.preservePerson) {
            if (rosterTeamInfo?.isManpower && typeof resetRosterPersonalDefaultToSelf === 'function') {
                resetRosterPersonalDefaultToSelf();
            } else if (typeof isBuiltInAdminAccount === 'function' && isBuiltInAdminAccount() && typeof resetRosterPersonalForAdminEmpty === 'function') {
                resetRosterPersonalForAdminEmpty();
            }
        }
    } else if (section === 'master') {
        if (typeof ensureMasterDocLinksTabDom === 'function') ensureMasterDocLinksTabDom();
        ['manpower', 'jabatan', 'perusahaan', 'unit', 'kode-roster', 'kode-spi', 'tgl-merah', 'link-dokumen'].forEach(tab => {
            setFastFlexVisibility(document.getElementById(`master-tab-${tab}`), tab === currentSubSection);
        });
        document.querySelectorAll('.master-subtab-btn').forEach(btn => {
            const isAct = btn.getAttribute('data-master-tab') === currentSubSection;
            if (btn.dataset.masterAct === (isAct ? '1' : '0')) return;
            btn.dataset.masterAct = isAct ? '1' : '0';
            btn.className = isAct
                ? 'master-subtab-btn px-3 py-1.5 rounded-lg text-xs font-semibold bg-white text-teal-600 shadow-sm transition-all inline-flex items-center gap-1.5'
                : 'master-subtab-btn px-3 py-1.5 rounded-lg text-xs font-medium text-gray-600 hover:text-gray-800 transition-all inline-flex items-center gap-1.5';
        });
    }

    // =========================================================================
    // FASE 2 (SMART CACHE + NON-BLOCKING):
    // - Jika halaman sudah pernah di-render pada revisi data saat ini, LEWATI
    //   seluruh rebuild DOM/grafik (0ms — perpindahan menu instan seperti aplikasi native!).
    // - Jika belum di-render / data berubah, HANYA render 1 sub-view yang aktif
    //   (tidak merender tabel-tabel tersembunyi).
    // =========================================================================
    const roleSig = typeof getNormalizedAccessRole === 'function' ? getNormalizedAccessRole() : 'admin';
    const sessionObj = typeof getPantauAuthSession === 'function' ? getPantauAuthSession() : null;
    const actorSig = String(sessionObj?.profileKey || sessionObj?.nrp || 'anon');
    const subExtra = section === 'roster'
        ? `${activeRosterViewMode}:${activeRosterSubMenu}`
        : (section === 'performa'
            ? `${currentSubSection}:${currentSubSection === 'absensi' ? (typeof activeAbsensiSubView !== 'undefined' ? activeAbsensiSubView : 'monitoring') : (typeof activeAtrSubView !== 'undefined' ? activeAtrSubView : 'monitoring')}`
            : (section === 'utilitas' && currentSubSection === 'hm'
                ? `hm:${activeHmUaSubView}`
                : (section === 'dashboard' && currentSubSection === 'kpi-se'
                    ? `kpi-se:${typeof activeKpiSeTab !== 'undefined' ? activeKpiSeTab : 'lifting'}`
                    : currentSubSection)));
    const viewCacheKey = `${section}::${subExtra}`;
    const currentViewSig = `${window._pantauDataRev || 1}|${roleSig}|${actorSig}`;

    const canSkipRender = !opts.forceRender &&
        _pantauRenderedViewMap.get(viewCacheKey) === currentViewSig &&
        isCachedViewDomReady(section, currentSubSection);

    if (canSkipRender) {
        if (typeof ensureSectionSyncedFromSupabase === 'function') {
            setTimeout(() => {
                if (navToken !== _pantauNavRenderToken) return;
                ensureSectionSyncedFromSupabase(section, currentSubSection);
            }, 60);
        }
        return;
    }

    const runSectionRender = () => {
        if (navToken !== _pantauNavRenderToken) return;

        if (section === 'informasi') {
            renderInformasiSection();
        } else if (section === 'dashboard') {
            if (currentSubSection === 'kpi-se') {
                const prevSig = typeof _lastKpiDefaultUserSig !== 'undefined' ? _lastKpiDefaultUserSig : '';
                if (typeof syncKpiSeTabsForUser === 'function') syncKpiSeTabsForUser(false);
                if (prevSig && prevSig === (typeof _lastKpiDefaultUserSig !== 'undefined' ? _lastKpiDefaultUserSig : '') && typeof renderAllKpiSeSubDashboards === 'function') {
                    renderAllKpiSeSubDashboards();
                }
            }
            if (currentSubSection === 'kpi-pengawas') renderDashboardKpiPengawas();
            if (currentSubSection === 'dokumen-analisis') renderDokumenAnalisis();
        } else if (section === 'manpower') {
            if (activeMpTab === 'pengajuan-permit') {
                if (typeof renderManpowerPengajuanPermitTab === 'function') renderManpowerPengajuanPermitTab();
            } else {
                // PENTING: skipDependentViews = true agar TIDAK diam-diam merender 8 tabel modul lain
                if (typeof renderManpowerTable === 'function') renderManpowerTable(true);
            }
        } else if (section === 'performa') {
            if (currentSubSection === 'input-kpi-pengawas') {
                renderInputKpiPengawasTable();
            } else if (currentSubSection === 'absensi') {
                const absSub = typeof activeAbsensiSubView !== 'undefined' ? activeAbsensiSubView : 'monitoring';
                if (absSub === 'monthly') renderAbsensiMonthlyTable();
                else renderPerformaManpower('absensi-monitoring');
            } else {
                const atrSub = typeof activeAtrSubView !== 'undefined' ? activeAtrSubView : 'monitoring';
                if (atrSub === 'weekly') renderAtrWeeklyTable();
                else if (atrSub === 'monthly') renderAtrMonthlyTable();
                else if (atrSub === 'punishment' && typeof renderPunishmentHistoryTable === 'function') renderPunishmentHistoryTable();
                else renderPerformaManpower('atr-monitoring');
            }
        } else if (section === 'utilitas') {
            if (currentSubSection === 'hm') {
                if (activeHmUaSubView === 'ua-weekly') renderUaWeeklyTable();
                else if (activeHmUaSubView === 'ua-mtd') renderUaMtdTable();
                else renderHmUaTables(activeHmUaSubView || 'hm');
            }
            if (currentSubSection === 'rental') renderRentalBibTable();
            if (currentSubSection === 'crane') renderBigCraneTimeframeTable();
            if (currentSubSection === 'komisioning') renderKomisioningTable();
            if (currentSubSection === 'p2h' && typeof renderUtilitasP2hTab === 'function') renderUtilitasP2hTab();
        } else if (section === 'operasional') {
            if (typeof renderOperasionalSeSection === 'function') renderOperasionalSeSection(currentSubSection);
        } else if (section === 'roster') {
            if (typeof syncRosterCategoryBarForUser === 'function') {
                syncRosterCategoryBarForUser();
            } else {
                document.querySelectorAll('.roster-subtab-btn').forEach(btn => {
                    const isAct = btn.getAttribute('data-roster-subtab') === activeRosterSubMenu;
                    btn.className = isAct
                        ? 'roster-subtab-btn shrink-0 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white text-teal-600 shadow-sm transition-all'
                        : 'roster-subtab-btn shrink-0 px-3 py-1.5 rounded-lg text-xs font-medium text-gray-600 hover:text-gray-800 transition-all';
                });
            }

            if (activeRosterViewMode === 'roster-personal') {
                if (typeof renderRosterPersonalCalendar === 'function') renderRosterPersonalCalendar();
            } else if (activeRosterViewMode === 'roster-daily') {
                if (typeof syncRosterDailyFormatsForUser === 'function') syncRosterDailyFormatsForUser(false);
                if (typeof renderRosterDailyView === 'function') renderRosterDailyView();
            } else {
                renderRosterTable();
            }
        } else if (section === 'master') {
            renderMasterDataSection(currentSubSection);
        } else if (section === 'recycle') {
            if (typeof renderRecycleBinSection === 'function') renderRecycleBinSection();
        } else if (section === 'searching') {
            if (typeof renderGlobalSearchSection === 'function') renderGlobalSearchSection();
        } else if (section === 'form-se') {
            if (typeof renderFormSeSection === 'function') renderFormSeSection();
        } else if (section === 'profil') {
            if (typeof renderProfilSection === 'function') renderProfilSection();
        }

        _pantauRenderedViewMap.set(viewCacheKey, `${window._pantauDataRev || 1}|${roleSig}|${actorSig}`);

        // Lazy-sync Supabase setelah render selesai agar tidak menghambat animasi UI
        if (typeof ensureSectionSyncedFromSupabase === 'function') {
            setTimeout(() => {
                if (navToken !== _pantauNavRenderToken) return;
                ensureSectionSyncedFromSupabase(section, currentSubSection);
            }, 30);
        }
    };

    if (opts.syncRender) {
        runSectionRender();
    } else if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(runSectionRender);
    } else {
        runSectionRender();
    }
}
/* =====================================================================
 * 2. CHART.JS (BIG CRANE DONUT & BOOKING/KPI LINE) & FILTER DASHBOARD
 * ===================================================================== */
const CHART_DATASETS = {
    kpi: {
        labels: [],
        actual: [],
        target: [],
        actualLabel: 'Aktual KPI SE (%)',
        targetLabel: 'Target Minimum (%)'
    },
    booking: {
        labels: [],
        actual: [],
        target: [],
        actualLabel: 'Realisasi Job Lifting',
        targetLabel: 'Plan Job Lifting'
    }
};

function parseLooseDateIsoForKpi(rawStr) {
    const s = String(rawStr || '').trim();
    if (!s) return null;
    const iso = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (iso) return new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
    const dmy = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
    if (dmy) return new Date(Number(dmy[3]), Number(dmy[2]) - 1, Number(dmy[1]));
    return null;
}

function isDateWithinWeekObj(dateObj, weekObj) {
    if (!dateObj || isNaN(dateObj.getTime()) || !weekObj?.startDate || !weekObj?.endDate) return false;
    const t = new Date(dateObj.getFullYear(), dateObj.getMonth(), dateObj.getDate()).getTime();
    const s = new Date(weekObj.startDate.getFullYear(), weekObj.startDate.getMonth(), weekObj.startDate.getDate()).getTime();
    const e = new Date(weekObj.endDate.getFullYear(), weekObj.endDate.getMonth(), weekObj.endDate.getDate()).getTime();
    return t >= s && t <= e;
}

function computeKpiSeWeekMetrics(weekObjOrNum) {
    const allWeeks = typeof getAvailableCalendarWeeks === 'function' ? getAvailableCalendarWeeks() : [];
    const weekObj = (weekObjOrNum && typeof weekObjOrNum === 'object')
        ? weekObjOrNum
        : (allWeeks.find(w => w.weekNum === Number(weekObjOrNum)) || null);

    if (typeof initOperasionalSeState === 'function') initOperasionalSeState();
    const ltWtList = (typeof opsLtWtState !== 'undefined' && Array.isArray(opsLtWtState))
        ? opsLtWtState
        : ((typeof window !== 'undefined' && Array.isArray(window.opsLtWtState)) ? window.opsLtWtState : []);
    const liftList = (typeof opsLiftingState !== 'undefined' && Array.isArray(opsLiftingState))
        ? opsLiftingState
        : ((typeof window !== 'undefined' && Array.isArray(window.opsLiftingState)) ? window.opsLiftingState : []);

    const weekLtWt = weekObj
        ? ltWtList.filter(r => isDateWithinWeekObj(parseLooseDateIsoForKpi(r.tglAction) || parseLooseDateIsoForKpi(r.plan) || parseLooseDateIsoForKpi(r.timestamp), weekObj))
        : [];
    const weekLift = weekObj
        ? liftList.filter(r => isDateWithinWeekObj(parseLooseDateIsoForKpi(r.tglPelaksanaan) || parseLooseDateIsoForKpi(r.timestamp), weekObj))
        : [];

    const isDone = (st) => {
        const s = String(st || '').trim().toLowerCase();
        if (!s || s.includes('non_ach') || s.includes('non ach') || s.includes('not ach')) return false;
        return s === 'ach' || s === 'achieved' || s === 'achieve' || s === 'done' || s === 'close' || s === 'closed' || s === 'selesai' || s === 'complete' || s === 'completed';
    };
    const calcPct = (arr) => arr.length ? Number(((arr.filter(r => isDone(r.status)).length / arr.length) * 100).toFixed(1)) : 0;

    const ltRows = weekLtWt.filter(r => {
        const j = String(r.jenisJob || '').toLowerCase();
        const a = String(r.armada || '').toLowerCase();
        return j.includes('lube') || j.includes('grease') || a.startsWith('lt');
    });
    const washRows = weekLtWt.filter(r => String(r.jenisJob || '').toLowerCase().includes('wash'));
    const wtRows = weekLtWt.filter(r => {
        const j = String(r.jenisJob || '').toLowerCase();
        const a = String(r.armada || '').toLowerCase();
        return (j.includes('water') || a.startsWith('wt')) && !j.includes('wash');
    });

    const lt = calcPct(ltRows);
    const wt = calcPct(wtRows);
    const wash = calcPct(washRows);

    // Hitung UA Unit Lifting pure dari hasil Upload Excel UA Weekly (uaWeeklyUploadState)
    const liftingUnits = (Array.isArray(komisioningState) ? komisioningState : []).filter(u => u.kategori_unit === 'lifting');
    let ua = 0;
    if (weekObj && liftingUnits.length) {
        const uaVals = [];
        liftingUnits.forEach(u => {
            const uKey = normalizeUnitKey(u.no_unit);
            const rate = Number(u.hm_rate) > 0 ? Number(u.hm_rate) : 10;
            const wkRec = uaWeeklyUploadState[`${uKey}::${weekObj.key}`];
            if (wkRec && Number(wkRec.total) > 0) {
                const denom = Math.max(1, Number(wkRec.count || 1)) * rate;
                uaVals.push(Math.min(100, (Number(wkRec.total) / denom) * 100));
            }
        });
        if (uaVals.length) {
            ua = Number((uaVals.reduce((a, b) => a + b, 0) / uaVals.length).toFixed(1));
        }
    }

    const activeMetrics = [lt, wt, wash, ua].filter(v => v > 0);
    const avgKpi = activeMetrics.length
        ? Number((activeMetrics.reduce((a, b) => a + b, 0) / activeMetrics.length).toFixed(1))
        : 0;

    const planJobs = weekLift.length;
    const doneJobs = weekLift.filter(r => isDone(r.status)).length;
    const totalOpsJobs = weekLtWt.length + weekLift.length;

    const weekRentals = weekObj
        ? (Array.isArray(rentalBibState) ? rentalBibState : []).filter(r => isDateWithinWeekObj(parseLooseDateIsoForKpi(r.tanggal), weekObj))
        : [];
    const bibRequests = weekRentals.length + weekLift.length;

    // Donut Big Crane dari data aktual bigCraneTimeframeState pada bulan/tahun week terpilih
    let opCount = 0;
    let sbCount = 0;
    let mtCount = 0;
    if (weekObj && Array.isArray(bigCraneTimeframeState)) {
        const targetYear = weekObj.year;
        const targetMonths = Array.isArray(weekObj.months) ? weekObj.months : [weekObj.startDate.getMonth()];
        bigCraneTimeframeState.forEach(item => {
            if (Number(item.year) !== Number(targetYear) || !targetMonths.includes(Number(item.month))) return;
            Object.values(item.aktual || {}).forEach(code => {
                const c = String(code || '').toUpperCase();
                if (c === 'A') opCount++;
                else if (c === 'R') sbCount++;
                else if (c === 'C') mtCount++;
            });
            Object.values(item.planning || {}).forEach(code => {
                const c = String(code || '').toUpperCase();
                if (c === 'P') sbCount++;
            });
        });
    }

    const todayIso = getTodayISO();
    const operatingUnitsToday = new Set();
    Object.values(hmUaRecordsState).forEach(rec => {
        if (rec.date === todayIso) operatingUnitsToday.add(normalizeUnitKey(rec.unit));
    });
    const standbyUnits = Math.max(0, (Array.isArray(komisioningState) ? komisioningState.length : 0) - operatingUnitsToday.size);

    return {
        lt, wt, wash, ua, avgKpi,
        jobs: totalOpsJobs,
        liftPlan: planJobs,
        liftDone: doneJobs,
        bibRequests,
        standbyUnits,
        donut: [opCount, sbCount, mtCount]
    };
}

/* =====================================================================
 * MOBILE GLOSSY THEME-COLOR, SPLASH INTRO, STAGGER & COUNT-UP ENGINE
 * ===================================================================== */
let _pantauSplashActive = false;
let _pantauSplashPlayed = false;

function syncMobileThemeColor(mode = 'app') {
    const themeColorMap = {
        'warm-linen': '#F2EEE7',
        'emerald-glass': '#F3F9F7',
        'porcelain-obsidian': '#F4F4F5',
        'cloud-ice': '#E8EEF7',
        'obsidian-glass': '#1E1D20',
        'soft-pastel': '#F5F5F7'
    };
    let activeTheme = document.documentElement.getAttribute('data-pantau-theme') || '';
    if (!themeColorMap[activeTheme]) {
        try {
            activeTheme = localStorage.getItem('pantau_se_theme_v1') || 'porcelain-obsidian';
        } catch (_) {
            activeTheme = 'porcelain-obsidian';
        }
    }
    const color = (typeof getActivePantauThemeMeta === 'function' && getActivePantauThemeMeta()?.themeColor)
        || themeColorMap[activeTheme]
        || '#F4F4F5';

    document.documentElement.style.backgroundColor = color;

    let meta = document.getElementById('pantau-theme-color-meta') || document.querySelector('meta[name="theme-color"]');
    if (!meta && document.head) {
        meta = document.createElement('meta');
        meta.name = 'theme-color';
        meta.id = 'pantau-theme-color-meta';
        document.head.appendChild(meta);
    }
    if (meta && meta.getAttribute('content') !== color) {
        meta.setAttribute('content', color);
    }
    const msMeta = document.querySelector('meta[name="msapplication-navbutton-color"]');
    if (msMeta && msMeta.getAttribute('content') !== color) {
        msMeta.setAttribute('content', color);
    }
}

function syncChartJsColorsForTheme(isDark = false) {
    if (typeof Chart === 'undefined' || !Chart.defaults) return;
    const textColor = isDark ? '#D4D3DC' : '#52525B';
    const gridColor = isDark ? 'rgba(255, 255, 255, 0.09)' : 'rgba(15, 23, 42, 0.06)';
    Chart.defaults.color = textColor;
    Chart.defaults.borderColor = gridColor;
    try {
        const instances = Chart.instances ? Object.values(Chart.instances) : [];
        instances.forEach((ch) => {
            if (!ch || !ch.options) return;
            if (ch.options.scales) {
                Object.values(ch.options.scales).forEach((sc) => {
                    if (!sc) return;
                    if (sc.ticks) sc.ticks.color = textColor;
                    if (sc.grid && sc.grid.display !== false) sc.grid.color = gridColor;
                });
            }
            if (ch.options.plugins?.legend?.labels) {
                ch.options.plugins.legend.labels.color = textColor;
            }
            if (typeof ch.update === 'function') ch.update('none');
        });
    } catch (_) { /* abaikan bila grafik belum siap */ }
}

function animateNumericElement(el, targetValue, options = {}) {
    if (!el) return;
    const {
        decimals = 0,
        suffix = '',
        prefix = '',
        duration = 960,
        forceFromOne = false
    } = options;

    const target = Number(targetValue);
    if (!Number.isFinite(target)) return;

    const prevTarget = el.dataset.pantauNumTarget !== undefined ? Number(el.dataset.pantauNumTarget) : null;
    el.dataset.pantauNumTarget = String(target);
    el.dataset.pantauNumDecimals = String(decimals);
    el.dataset.pantauNumSuffix = suffix;
    el.dataset.pantauNumPrefix = prefix;

    const formatVal = (v) => `${prefix}${decimals > 0 ? v.toFixed(decimals) : Math.round(v)}${suffix}`;

    if (el._pantauAnimRaf) {
        cancelAnimationFrame(el._pantauAnimRaf);
        el._pantauAnimRaf = null;
    }

    const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (target <= 0 || reducedMotion || _pantauSplashActive) {
        el.textContent = formatVal(target);
        return;
    }

    // Jika nilainya tidak berubah & tidak dipaksa replay, langsung tampilkan agar tidak berkedip
    if (!forceFromOne && prevTarget !== null && Math.abs(prevTarget - target) < 0.001) {
        el.textContent = formatVal(target);
        return;
    }

    // Mulai menghitung dari 1 menuju angka asli (atau dari 0.1 bila angka asli < 1)
    const startVal = target >= 1 ? 1 : 0.1;
    if (Math.abs(target - startVal) < 0.001) {
        el.textContent = formatVal(target);
        return;
    }

    const startTime = performance.now();
    const tick = (now) => {
        const elapsed = now - startTime;
        const progress = Math.min(1, elapsed / duration);
        const eased = progress === 1 ? 1 : 1 - Math.pow(2, -10 * progress);
        const current = startVal + (target - startVal) * eased;
        el.textContent = formatVal(progress >= 1 ? target : current);
        if (progress < 1) {
            el._pantauAnimRaf = requestAnimationFrame(tick);
        } else {
            el._pantauAnimRaf = null;
        }
    };
    el.textContent = formatVal(startVal);
    el._pantauAnimRaf = requestAnimationFrame(tick);
}

function replayDashboardCountUp() {
    const pctIds = ['kpi-lt-val', 'kpi-wt-val', 'kpi-wash-val', 'kpi-ua-val'];
    pctIds.forEach((id, idx) => {
        const el = document.getElementById(id);
        if (!el) return;
        const raw = el.dataset.pantauNumTarget !== undefined
            ? Number(el.dataset.pantauNumTarget)
            : parseFloat(String(el.textContent || '0').replace(/[^0-9.\-]/g, ''));
        if (Number.isFinite(raw) && raw > 0) {
            setTimeout(() => {
                animateNumericElement(el, raw, { decimals: 1, suffix: '%', duration: 980, forceFromOne: true });
            }, 90 + idx * 70);
        }
    });

    const intIds = ['overview-job-count', 'overview-bib-count', 'overview-standby-count', 'overview-warning-count'];
    intIds.forEach((id, idx) => {
        const el = document.getElementById(id);
        if (!el) return;
        const raw = el.dataset.pantauNumTarget !== undefined
            ? Number(el.dataset.pantauNumTarget)
            : parseInt(String(el.textContent || '0').replace(/[^0-9\-]/g, ''), 10);
        if (Number.isFinite(raw) && raw > 0) {
            setTimeout(() => {
                animateNumericElement(el, raw, { decimals: 0, duration: 920, forceFromOne: true });
            }, 340 + idx * 75);
        }
    });
}

function triggerDashboardEntranceAnimation() {
    const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) return;

    const cleanupTargets = [];
    const applyStagger = (nodes, cls, baseDelay, stepDelay) => {
        nodes.forEach((node, idx) => {
            if (!node) return;
            node.classList.remove('pantau-stagger-card', 'pantau-stagger-nav');
            void node.offsetWidth;
            node.style.setProperty('--pantau-delay', `${baseDelay + idx * stepDelay}ms`);
            node.classList.add(cls);
            cleanupTargets.push(node);
        });
    };

    // 1. Stagger item menu (Sidebar Desktop atau Bottom Nav Mobile)
    const isMobile = window.innerWidth < 1024;
    if (isMobile) {
        const dockBtns = Array.from(document.querySelectorAll('#mobile-bottom-nav .mob-nav-btn'));
        applyStagger(dockBtns, 'pantau-stagger-nav', 40, 55);
    } else {
        const sidebarItems = Array.from(document.querySelectorAll('#desktop-sidebar .nav-sidebar-item')).filter(
            (el) => !el.classList.contains('hidden') && el.offsetParent !== null
        );
        applyStagger(sidebarItems, 'pantau-stagger-nav', 30, 48);
    }

    // 2. Stagger kartu & grafik pada section yang sedang tampil (prioritas Dashboard KPI SE)
    const kpiSub = document.getElementById('sub-kpi-se');
    const isKpiSeVisible = isFastPanelVisible(kpiSub) && isFastPanelVisible(document.getElementById('section-dashboard'));

    if (isKpiSeVisible) {
        const filterBar = kpiSub.children[0];
        const activePanel = kpiSub.querySelector('.kpi-se-tab-panel:not(.hidden)');
        const panelCards = activePanel
            ? Array.from(activePanel.querySelectorAll('.rounded-xl, .rounded-2xl')).filter(el => el.offsetParent !== null).slice(0, 10)
            : [];
        const orderedCards = [filterBar, ...panelCards].filter(Boolean);

        applyStagger(orderedCards, 'pantau-stagger-card', 45, 58);
        if (typeof renderAllKpiSeSubDashboards === 'function') {
            setTimeout(() => renderAllKpiSeSubDashboards(), 120);
        }
    } else {
        const activeSection = document.getElementById(`section-${currentSection}`) || document.querySelector('.spa-section:not(.hidden)');
        if (activeSection) {
            const directCards = Array.from(activeSection.querySelectorAll(':scope > div:not(.hidden), :scope > div:not(.hidden) > div:not(.hidden)'))
                .filter((el) => el.offsetParent !== null)
                .slice(0, 10);
            applyStagger(directCards, 'pantau-stagger-card', 55, 68);
        }
    }

    // Bersihkan class animasi setelah selesai agar hover & sticky bekerja penuh tanpa side effect
    setTimeout(() => {
        cleanupTargets.forEach((node) => {
            node.classList.remove('pantau-stagger-card', 'pantau-stagger-nav');
            node.style.removeProperty('--pantau-delay');
        });
    }, 1650);
}

function playPantauSplashIntro(opts = {}) {
    const force = Boolean(opts.force);
    const splash = document.getElementById('pantau-splash-screen');
    const logo = document.getElementById('pantau-splash-logo');
    if (!splash || !logo) {
        triggerDashboardEntranceAnimation();
        return;
    }
    if (!force && _pantauSplashPlayed) return;
    _pantauSplashPlayed = true;

    const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) {
        splash.classList.add('is-hidden');
        _pantauSplashActive = false;
        return;
    }

    _pantauSplashActive = true;
    syncMobileThemeColor('app');

    const isStandalonePwa = document.documentElement.classList.contains('is-pwa-standalone')
        || (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches)
        || window.navigator.standalone === true;

    // Reset state agar animasi berjalan mulus
    splash.classList.remove('is-hidden', 'is-fading-out', 'is-playing', 'is-exiting');
    logo.classList.remove('is-entering', 'is-continuing', 'is-exiting');
    void logo.offsetWidth;

    // Fase 1:
    // - Mode PWA Standalone (HP): lanjutkan langsung dari logo OS splash (scale 1 -> pulse hidup) agar terasa 1 logo utuh tanpa muncul 2x
    // - Mode Browser biasa: Zoom In-Out dari kecil -> besar -> settle halus
    splash.classList.add('is-playing');
    logo.classList.add(isStandalonePwa ? 'is-continuing' : 'is-entering');

    const exitDelay = isStandalonePwa ? 700 : 940;
    const fadeDelay = isStandalonePwa ? 920 : 1160;
    const hideDelay = isStandalonePwa ? 1380 : 1620;

    // Fase 2: Keluar meluncur cepat ke kiri layar seperti ditarik + motion blur
    setTimeout(() => {
        splash.classList.add('is-exiting');
        logo.classList.remove('is-entering', 'is-continuing');
        void logo.offsetWidth;
        logo.classList.add('is-exiting');
    }, exitDelay);

    // Fase 3: Backdrop memudar & tampilkan halaman aktif (Dashboard stagger / atau Login Screen bila belum login)
    setTimeout(() => {
        _pantauSplashActive = false;
        splash.classList.add('is-fading-out');
        const authScreen = document.getElementById('pantau-auth-screen');
        const isAuthVisible = authScreen && !authScreen.classList.contains('hidden');
        if (isAuthVisible) {
            if (typeof syncMobileThemeColor === 'function') syncMobileThemeColor('auth');
            const authHero = document.getElementById('auth-hero-image');
            const authForm = document.getElementById('auth-form-col');
            [authHero, authForm].forEach((node, idx) => {
                if (!node) return;
                node.classList.remove('pantau-stagger-card');
                void node.offsetWidth;
                node.style.setProperty('--pantau-delay', `${40 + idx * 110}ms`);
                node.classList.add('pantau-stagger-card');
                setTimeout(() => {
                    node.classList.remove('pantau-stagger-card');
                    node.style.removeProperty('--pantau-delay');
                }, 900);
            });
            if (window.innerWidth >= 768) {
                setTimeout(() => document.getElementById('auth-input-username')?.focus(), 320);
            }
        } else {
            triggerDashboardEntranceAnimation();
        }
    }, fadeDelay);

    // Fase 4: Sembunyikan elemen splash sepenuhnya
    setTimeout(() => {
        splash.classList.add('is-hidden');
        splash.classList.remove('is-fading-out', 'is-playing', 'is-exiting');
        logo.classList.remove('is-entering', 'is-continuing', 'is-exiting');
    }, hideDelay);
}

function updateKpiCardTrend(valId, prevId, trendId, currVal, prevVal) {
    const valEl = document.getElementById(valId);
    if (valEl) {
        animateNumericElement(valEl, Number(currVal || 0), { decimals: 1, suffix: '%', duration: 950 });
    }
    const prevEl = document.getElementById(prevId);
    if (prevEl) prevEl.textContent = `${prevVal.toFixed(1)}%`;
    const diff = Number((currVal - prevVal).toFixed(1));
    const trendEl = document.getElementById(trendId);
    if (!trendEl) return;
    if (currVal === 0 && prevVal === 0) {
        trendEl.className = 'inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-bold bg-gray-100 text-gray-500';
        trendEl.innerHTML = '0.0%';
        return;
    }
    const isUp = diff >= 0;
    trendEl.className = `inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-bold ${isUp ? 'bg-emerald-50 text-emerald-600' : 'bg-red-50 text-red-600'}`;
    trendEl.innerHTML = `<i class="fa-solid ${isUp ? 'fa-arrow-trend-up' : 'fa-arrow-trend-down'}"></i> ${isUp ? '+' : ''}${diff.toFixed(1)}%`;
}

function syncKpiSeWeeklyDatasets(selectedWeekKey) {
    const allWeeks = typeof getAvailableCalendarWeeks === 'function' ? getAvailableCalendarWeeks() : [];
    const currInfo = typeof getCurrentCalendarWeekInfo === 'function' ? getCurrentCalendarWeekInfo() : null;
    let idx = allWeeks.findIndex(w => w.key === selectedWeekKey);
    if (idx < 0) idx = allWeeks.length >= 2 ? (allWeeks.length - 2) : (allWeeks.length - 1);
    const selectedWeek = allWeeks[idx] || currInfo || { key: '', weekNum: 1, label: 'Week 1', shortRange: '' };

    const windowWeeks = allWeeks.length
        ? allWeeks.slice(Math.max(0, idx - 7), idx + 1)
        : [];

    const labels = windowWeeks.map(w => `W${w.weekNum}`);
    const weekMetrics = windowWeeks.map(w => computeKpiSeWeekMetrics(w));
    const kpiActual = weekMetrics.map(m => m.avgKpi);
    const kpiTarget = windowWeeks.map(() => 88);
    const bookActual = weekMetrics.map(m => m.liftDone);
    const bookTarget = weekMetrics.map(m => m.liftPlan);

    CHART_DATASETS.kpi.labels = labels;
    CHART_DATASETS.kpi.actual = kpiActual;
    CHART_DATASETS.kpi.target = kpiTarget;
    CHART_DATASETS.booking.labels = labels;
    CHART_DATASETS.booking.actual = bookActual;
    CHART_DATASETS.booking.target = bookTarget;

    return { selectedWeek, currWeek: currInfo, labels, kpiActual, allWeeks, idx };
}

function initCharts() {
    if (typeof Chart === 'undefined') return;
    const weekKey = document.getElementById('filter-kpi-se-week')?.value || '';
    syncKpiSeWeeklyDatasets(weekKey);

    const donutCanvas = document.getElementById('bigCraneDonutChart');
    if (donutCanvas) {
        if (bigCraneChartInstance) bigCraneChartInstance.destroy();
        bigCraneChartInstance = new Chart(donutCanvas.getContext('2d'), {
            type: 'doughnut',
            data: {
                labels: ['Operasi (OP)', 'Standby / Plan (SB)', 'Cancel / MT'],
                datasets: [{
                    data: [0, 0, 0],
                    backgroundColor: ['#1B7361', '#D9822B', '#C94A4A'],
                    borderWidth: 0,
                    hoverOffset: 6
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                cutout: '66%',
                animation: {
                    duration: 1050,
                    easing: 'easeOutQuart',
                    animateRotate: true,
                    animateScale: true
                },
                plugins: {
                    legend: {
                        position: 'bottom',
                        labels: { color: '#3B4F4B', usePointStyle: true, boxWidth: 8, font: { family: 'Inter', size: 10 } }
                    }
                }
            }
        });
    }

    const lineCanvas = document.getElementById('bookingPerformanceLineChart');
    if (lineCanvas) {
        if (bookingLineChartInstance) bookingLineChartInstance.destroy();
        const ds = CHART_DATASETS[activeLineChartMode] || CHART_DATASETS.kpi;
        bookingLineChartInstance = new Chart(lineCanvas.getContext('2d'), {
            type: 'line',
            data: {
                labels: ds.labels,
                datasets: [
                    {
                        label: ds.actualLabel,
                        data: ds.actual,
                        borderColor: '#1B7361',
                        backgroundColor: 'rgba(27, 115, 97, 0.16)',
                        fill: true,
                        tension: 0.35,
                        borderWidth: 2.5,
                        pointRadius: 3.5,
                        pointBackgroundColor: '#155E4F'
                    },
                    {
                        label: ds.targetLabel,
                        data: ds.target,
                        borderColor: '#7A908B',
                        borderDash: [5, 5],
                        fill: false,
                        tension: 0.1,
                        borderWidth: 1.5,
                        pointRadius: 0
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                animation: {
                    duration: 1050,
                    easing: 'easeOutQuart'
                },
                interaction: { mode: 'index', intersect: false },
                plugins: {
                    legend: {
                        position: 'top',
                        align: 'end',
                        labels: { color: '#3B4F4B', usePointStyle: true, boxWidth: 8, font: { family: 'Inter', size: 10 } }
                    }
                },
                scales: {
                    y: { beginAtZero: true, grid: { color: 'rgba(15, 76, 65, 0.08)' }, ticks: { color: '#4E5E5A', font: { family: 'Inter', size: 10 } } },
                    x: { grid: { display: false }, ticks: { color: '#4E5E5A', font: { family: 'Inter', size: 10 } } }
                }
            }
        });
    }
    applyDashboardFilters(true);
}

function switchLineChartDataset(mode) {
    activeLineChartMode = mode === 'booking' ? 'booking' : 'kpi';
    const kpiTab = document.getElementById('chart-tab-kpi');
    const bookTab = document.getElementById('chart-tab-booking');
    if (kpiTab && bookTab) {
        const actCls = 'px-3 py-1.5 rounded-lg text-xs font-semibold bg-white text-teal-600 shadow-sm transition-all';
        const inactCls = 'px-3 py-1.5 rounded-lg text-xs font-medium text-gray-600 hover:text-gray-800 transition-all';
        kpiTab.className = activeLineChartMode === 'kpi' ? actCls : inactCls;
        bookTab.className = activeLineChartMode === 'booking' ? actCls : inactCls;
    }
    if (!bookingLineChartInstance) {
        initCharts();
        return;
    }
    const ds = CHART_DATASETS[activeLineChartMode];
    bookingLineChartInstance.data.labels = ds.labels;
    bookingLineChartInstance.data.datasets[0].label = ds.actualLabel;
    bookingLineChartInstance.data.datasets[0].data = ds.actual;
    bookingLineChartInstance.data.datasets[1].label = ds.targetLabel;
    bookingLineChartInstance.data.datasets[1].data = ds.target;
    bookingLineChartInstance.update();
}

function applyDashboardFilters(silent = false) {
    const weekSel = document.getElementById('filter-kpi-se-week');
    if (weekSel && weekSel.options.length === 0 && typeof populateKpiWeekFilters === 'function') {
        populateKpiWeekFilters();
    }
    const weekKey = weekSel?.value || '';
    const { selectedWeek, currWeek, labels, kpiActual, allWeeks, idx } = syncKpiSeWeeklyDatasets(weekKey);
    const prevWeekObj = (idx > 0 && allWeeks[idx - 1]) ? allWeeks[idx - 1] : null;
    const currMetrics = computeKpiSeWeekMetrics(selectedWeek);
    const prevMetrics = prevWeekObj ? computeKpiSeWeekMetrics(prevWeekObj) : { lt: 0, wt: 0, wash: 0, ua: 0 };

    updateKpiCardTrend('kpi-lt-val', 'kpi-lt-prev', 'kpi-lt-trend', currMetrics.lt, prevMetrics.lt);
    updateKpiCardTrend('kpi-wt-val', 'kpi-wt-prev', 'kpi-wt-trend', currMetrics.wt, prevMetrics.wt);
    updateKpiCardTrend('kpi-wash-val', 'kpi-wash-prev', 'kpi-wash-trend', currMetrics.wash, prevMetrics.wash);
    updateKpiCardTrend('kpi-ua-val', 'kpi-ua-prev', 'kpi-ua-trend', currMetrics.ua, prevMetrics.ua);

    const jobEl = document.getElementById('overview-job-count');
    if (jobEl) animateNumericElement(jobEl, Number(currMetrics.jobs || 0), { decimals: 0, duration: 920 });
    const bibEl = document.getElementById('overview-bib-count');
    if (bibEl) animateNumericElement(bibEl, Number(currMetrics.bibRequests || 0), { decimals: 0, duration: 920 });
    const sbEl = document.getElementById('overview-standby-count');
    if (sbEl) animateNumericElement(sbEl, Number(currMetrics.standbyUnits || 0), { decimals: 0, duration: 920 });

    const badgeEl = document.getElementById('kpi-se-live-badge');
    if (badgeEl) {
        const isCurrent = currWeek && selectedWeek.key === currWeek.key;
        badgeEl.textContent = isCurrent ? `W${selectedWeek.weekNum} • MTD` : `W${selectedWeek.weekNum}`;
    }

    const nonZeroVals = kpiActual.filter(v => v > 0);
    const avgEl = document.getElementById('kpi-insight-avg');
    const bestEl = document.getElementById('kpi-insight-best');
    if (nonZeroVals.length > 0) {
        const avg = nonZeroVals.reduce((a, b) => a + b, 0) / nonZeroVals.length;
        let bestIdx = 0;
        kpiActual.forEach((v, i) => { if (v > kpiActual[bestIdx]) bestIdx = i; });
        if (avgEl) {
            const above = avg >= 88;
            avgEl.innerHTML = `${avg.toFixed(1)}% <span class="text-[8px] font-normal ${above ? 'text-emerald-600' : 'text-red-600'}">(${above ? 'Di atas target' : 'Di bawah target'})</span>`;
        }
        if (bestEl) bestEl.textContent = `${labels[bestIdx]} (${kpiActual[bestIdx].toFixed(1)}%)`;
    } else {
        if (avgEl) avgEl.innerHTML = '0.0% <span class="text-[8px] font-normal text-gray-400">(Belum ada data)</span>';
        if (bestEl) bestEl.textContent = '-';
    }

    if (bigCraneChartInstance) {
        bigCraneChartInstance.data.datasets[0].data = currMetrics.donut;
        bigCraneChartInstance.update();
    }
    if (bookingLineChartInstance) {
        const ds = CHART_DATASETS[activeLineChartMode] || CHART_DATASETS.kpi;
        bookingLineChartInstance.data.labels = ds.labels;
        bookingLineChartInstance.data.datasets[0].label = ds.actualLabel;
        bookingLineChartInstance.data.datasets[0].data = ds.actual;
        bookingLineChartInstance.data.datasets[1].label = ds.targetLabel;
        bookingLineChartInstance.data.datasets[1].data = ds.target;
        bookingLineChartInstance.update();
    }

    if (typeof renderAllKpiSeSubDashboards === 'function') {
        renderAllKpiSeSubDashboards(true);
    }

    if (!silent) {
        showToast(`Filter Dashboard KPI SE diterapkan (${selectedWeek.label}${selectedWeek.shortRange ? ` • ${selectedWeek.shortRange}` : ''}).`, 'info');
    }
}

function onKpiSeWeekSelectChange() {
    window.__kpiSeWeekManualPick = true;
    applyDashboardFilters();
}

function resetDashboardFilters() {
    window.__kpiSeWeekManualPick = true;
    const weekSel = document.getElementById('filter-kpi-se-week');
    if (weekSel && typeof getCurrentCalendarWeekInfo === 'function') {
        const currKey = getCurrentCalendarWeekInfo().key;
        if (Array.from(weekSel.options).some(o => o.value === currKey)) {
            weekSel.value = currKey;
        }
    }
    applyDashboardFilters(false);
}

/* =====================================================================
 * 5. DATA KOMISIONING UNIT, HM & UA, RENTAL BIB, & TIME FRAME BIG CRANE
 * ===================================================================== */
function normalizeUnitKey(unitStr) {
    let key = String(unitStr || '').trim().toUpperCase().replace(/[\s\-_]+/g, '');
    // Hilangkan akhiran AMM pada kode unit dari Excel (mis. CT52503AMM -> CT52503, WA52534AMM -> WA52534)
    key = key.replace(/AMM$/i, '');
    // Alias khusus unit dari Excel ke kode unit standar web
    if (key === 'WA52534') return 'WT52534';
    return key;
}

function seedInitialHmUaData() {
    hmUaHistorySeeded = true;
}

let activeHmUaSubView = 'hm';

function getHmUaModeLabel(mode) {
    if (mode === 'ua') return 'UA Unit';
    if (mode === 'ua-weekly') return 'UA Weekly';
    if (mode === 'ua-mtd') return 'UA MTD';
    return 'HM Daily';
}

function switchHmUaSubView(view) {
    if (view === 'upload') {
        openHmUaUploadModal();
        return;
    }
    const views = ['hm', 'ua', 'ua-weekly', 'ua-mtd'];
    activeHmUaSubView = views.includes(view) ? view : 'hm';
    const activeBtn = 'px-3 py-1.5 rounded-lg text-xs font-semibold bg-white text-teal-600 shadow-sm transition-all inline-flex items-center gap-1.5';
    const inactiveBtn = 'px-3 py-1.5 rounded-lg text-xs font-medium text-gray-600 hover:text-gray-800 transition-all inline-flex items-center gap-1.5';

    views.forEach(v => {
        const panel = document.getElementById(`hmua-view-${v}`);
        const btn = document.getElementById(`btn-hmua-view-${v}`);
        if (panel) {
            if (v === activeHmUaSubView) { panel.classList.remove('hidden'); panel.classList.add('flex'); }
            else { panel.classList.add('hidden'); panel.classList.remove('flex'); }
        }
        if (btn) btn.className = v === activeHmUaSubView ? activeBtn : inactiveBtn;
    });

    const openLabel = document.getElementById('btn-hmua-open-upload-label');
    if (openLabel) openLabel.textContent = `Upload ${getHmUaModeLabel(activeHmUaSubView)}`;

    ensureHmDailyReportSidePanel();
    ensureUaReportSidePanel();
    const hmReportToggleBtn = document.getElementById('btn-toggle-hm-report');
    if (hmReportToggleBtn) {
        const showHmReport = activeHmUaSubView === 'hm';
        hmReportToggleBtn.classList.toggle('hidden', !showHmReport);
        hmReportToggleBtn.classList.toggle('inline-flex', showHmReport);
    }
    const uaReportToggleBtn = document.getElementById('btn-toggle-ua-report');
    if (uaReportToggleBtn) {
        const showUaReport = activeHmUaSubView === 'ua';
        uaReportToggleBtn.classList.toggle('hidden', !showUaReport);
        uaReportToggleBtn.classList.toggle('inline-flex', showUaReport);
    }

    if (activeHmUaSubView === 'hm') renderHmUaTables('hm');
    if (activeHmUaSubView === 'ua') renderHmUaTables('ua');
    if (activeHmUaSubView === 'ua-weekly') renderUaWeeklyTable();
    if (activeHmUaSubView === 'ua-mtd') renderUaMtdTable();
}

function openHmUaUploadModal() {
    const modeEl = document.getElementById('hmua-upload-mode');
    if (modeEl) modeEl.value = activeHmUaSubView || 'hm';

    // Sinkronkan periode target: untuk ua-weekly otomatis week - 1 (termasuk batas bulan/tahun)
    const uploadMonth = document.getElementById('hmua-upload-month');
    const uploadYear = document.getElementById('hmua-upload-year');
    let preferredWeekKey = '';
    if (activeHmUaSubView === 'ua-weekly') {
        const prevWeek = typeof getPreviousCalendarWeekInfo === 'function' ? getPreviousCalendarWeekInfo() : null;
        if (prevWeek) {
            if (uploadYear && Array.from(uploadYear.options).some(o => o.value === String(prevWeek.year))) {
                uploadYear.value = String(prevWeek.year);
            }
            if (uploadMonth) uploadMonth.value = String(prevWeek.monthIdx);
            preferredWeekKey = prevWeek.key;
        } else {
            const mVal = document.getElementById('ua-weekly-month')?.value;
            const yVal = document.getElementById('ua-weekly-year')?.value;
            if (uploadMonth && mVal && mVal !== 'all') uploadMonth.value = mVal;
            if (uploadYear && yVal) uploadYear.value = yVal;
        }
    } else if (activeHmUaSubView === 'ua-mtd') {
        const todayMtd = new Date(getTodayISO() + 'T00:00:00');
        const targetMonth = String(todayMtd.getMonth());
        const targetYear = String(todayMtd.getFullYear());
        if (uploadMonth) uploadMonth.value = targetMonth;
        if (uploadYear) {
            if (!Array.from(uploadYear.options).some(o => o.value === targetYear)) {
                const opt = document.createElement('option');
                opt.value = targetYear;
                opt.textContent = targetYear;
                uploadYear.appendChild(opt);
            }
            uploadYear.value = targetYear;
        }
    }

    resetHmUaUploadState();
    populateHmUaUploadWeekOptions(preferredWeekKey);
    toggleHmUaUploadTargetFields();
    const modal = document.getElementById('modal-hmua-upload');
    if (modal) {
        modal.classList.remove('hidden');
        modal.classList.add('flex');
    }
}

function closeHmUaUploadModal() {
    const modal = document.getElementById('modal-hmua-upload');
    if (modal) {
        modal.classList.add('hidden');
        modal.classList.remove('flex');
    }
}

function toggleHmUnitSort(column) {
    if (hmUnitSortState.column !== column) {
        hmUnitSortState = { column, direction: 'desc' };
    } else if (hmUnitSortState.direction === 'desc') {
        hmUnitSortState.direction = 'asc';
    } else {
        hmUnitSortState = { column: null, direction: 'none' };
    }
    document.querySelectorAll('[data-hm-sort-icon]').forEach(icon => {
        const col = icon.getAttribute('data-hm-sort-icon');
        icon.className = 'fa-solid text-[9px] transition-colors';
        if (hmUnitSortState.column === col && hmUnitSortState.direction === 'desc') icon.classList.add('fa-sort-down', 'text-teal-600');
        else if (hmUnitSortState.column === col && hmUnitSortState.direction === 'asc') icon.classList.add('fa-sort-up', 'text-teal-600');
        else icon.classList.add('fa-sort', 'text-gray-300');
    });
    renderHmUaTables();
}

function toggleUaUnitSort(column) {
    if (uaUnitSortState.column !== column) {
        uaUnitSortState = { column, direction: 'desc' };
    } else if (uaUnitSortState.direction === 'desc') {
        uaUnitSortState.direction = 'asc';
    } else {
        uaUnitSortState = { column: null, direction: 'none' };
    }
    document.querySelectorAll('[data-ua-sort-icon]').forEach(icon => {
        const col = icon.getAttribute('data-ua-sort-icon');
        icon.className = 'fa-solid text-[9px] transition-colors';
        if (uaUnitSortState.column === col && uaUnitSortState.direction === 'desc') icon.classList.add('fa-sort-down', 'text-teal-600');
        else if (uaUnitSortState.column === col && uaUnitSortState.direction === 'asc') icon.classList.add('fa-sort-up', 'text-teal-600');
        else icon.classList.add('fa-sort', 'text-gray-300');
    });
    renderHmUaTables();
}

function resolveHmOperatorName(nrp, explicitOperator = '') {
    const cleanOp = String(explicitOperator || '').trim();
    if (cleanOp && cleanOp !== '-') return cleanOp;
    const cleanNrp = String(nrp || '').trim();
    if (!cleanNrp || cleanNrp === '-') return '-';
    const mp = manpowerState.find(m => String(m.nrp || '').trim() === cleanNrp);
    return mp ? mp.nama : cleanNrp;
}

function buildHmRosterOperatorMap(dateIso) {
    const map = new Map();
    if (typeof rosterState === 'undefined' || !Array.isArray(rosterState) || !rosterState.length) return map;

    const m = String(dateIso || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return map;
    const year = parseInt(m[1], 10);
    const monthIdx = parseInt(m[2], 10) - 1;
    const dayNum = parseInt(m[3], 10);
    const ymKey = `${year}-${monthIdx}`;

    const isOpRole = (jab) => {
        if (typeof isOperatorOrDriverRole === 'function') return isOperatorOrDriverRole(jab);
        const j = String(jab || '').trim().toLowerCase();
        if (!j) return false;
        if (/\b(helper|rigger|oil\s*man|wash)/i.test(j)) return false;
        return /\b(operator|opt|driver)\b/i.test(j);
    };

    const grouped = new Map();
    for (let i = 0; i < rosterState.length; i++) {
        const row = rosterState[i];
        if (!row || !isOpRole(row.jabatan)) continue;

        const rawCode = String(row.scheduleByMonth?.[ymKey]?.[dayNum] || '').trim().toUpperCase();
        if (!rawCode) continue;

        let bucket = '';
        if (typeof getPersonalRosterDayShiftBucket === 'function') {
            bucket = getPersonalRosterDayShiftBucket(rawCode);
        } else if (rawCode.startsWith('D') && !rawCode.startsWith('DISP')) {
            bucket = 'SHIFT_1';
        } else if (rawCode.startsWith('N')) {
            bucket = 'SHIFT_2';
        }
        const sh = bucket === 'SHIFT_1' ? 'D' : (bucket === 'SHIFT_2' ? 'N' : '');
        if (!sh) continue;

        const assign = (typeof getRosterUnitAssignmentForDate === 'function')
            ? getRosterUnitAssignmentForDate(row, ymKey, dayNum)
            : {
                unit: String(row.unit || '').trim() || '-',
                isSpare: !row.unit || /^(-|spare|standby|cadangan)$/i.test(String(row.unit || '').trim()),
                priority: 3
            };
        if (assign.isSpare || !assign.unit || assign.unit === '-') continue;

        const cleanNameRaw = (typeof stripLegacyTiaSuffix === 'function')
            ? stripLegacyTiaSuffix(row.nama)
            : String(row.nama || '').trim();
        const cleanNama = String(cleanNameRaw || '').trim();
        const cleanNrp = String(row.nrp || '').trim();
        if (!cleanNama && (!cleanNrp || cleanNrp === '-')) continue;

        const parts = String(assign.unit).split(/[\/,&]+/).map(s => s.trim()).filter(Boolean);
        for (let p = 0; p < parts.length; p++) {
            const normHull = (typeof normalizeHullKey === 'function') ? normalizeHullKey(parts[p]) : normalizeUnitKey(parts[p]);
            const normPlain = normalizeUnitKey(parts[p]);
            const unitKeys = normHull && normPlain && normHull !== normPlain ? [normHull, normPlain] : [normHull || normPlain];

            for (let kIdx = 0; kIdx < unitKeys.length; kIdx++) {
                const uk = unitKeys[kIdx];
                if (!uk) continue;
                const mapKey = `${uk}::${sh}`;
                let arr = grouped.get(mapKey);
                if (!arr) {
                    arr = [];
                    grouped.set(mapKey, arr);
                }
                const dupIdx = arr.findIndex(x =>
                    (cleanNrp && cleanNrp !== '-' && x.nrp === cleanNrp) ||
                    (cleanNama && x.nama.toUpperCase() === cleanNama.toUpperCase())
                );
                if (dupIdx < 0) {
                    arr.push({
                        nama: cleanNama || cleanNrp,
                        nrp: cleanNrp || '-',
                        priority: Number(assign.priority || 3)
                    });
                }
            }
        }
    }

    grouped.forEach((candidates, mapKey) => {
        candidates.sort((a, b) => a.priority - b.priority);
        const names = [];
        const nrps = [];
        candidates.forEach(c => {
            if (c.nama && !names.includes(c.nama)) names.push(c.nama);
            if (c.nrp && c.nrp !== '-' && !nrps.includes(c.nrp)) nrps.push(c.nrp);
        });
        if (names.length > 0) {
            map.set(mapKey, {
                operator: names.join(' / '),
                nrp: nrps.length > 0 ? nrps.join(' / ') : '-'
            });
        }
    });

    return map;
}

function resolveHmRosterOperatorForUnitShift(rosterOpMap, unitCode, shiftCode) {
    if (!rosterOpMap || !rosterOpMap.size) return null;
    const sh = String(shiftCode || '').trim().toUpperCase();
    if (sh !== 'D' && sh !== 'N') return null;
    const hull = (typeof normalizeHullKey === 'function') ? normalizeHullKey(unitCode) : normalizeUnitKey(unitCode);
    const plain = normalizeUnitKey(unitCode);
    return rosterOpMap.get(`${hull}::${sh}`) || (plain !== hull ? rosterOpMap.get(`${plain}::${sh}`) : null) || null;
}

const PANTAU_HM_STATUS_NOTE_LS_KEY = 'pantau_se_hm_status_note_v1';

function normalizeHmStatusNote(val) {
    const s = String(val || '').trim().toUpperCase();
    if (!s) return '';
    if (s === 'BREAKDOWN' || s === 'BD') return 'BREAKDOWN';
    if (s === 'SERVICE' || s === 'SVC') return 'SERVICE';
    return '';
}

function readLocalHmStatusNoteMap() {
    try {
        const raw = localStorage.getItem(PANTAU_HM_STATUS_NOTE_LS_KEY);
        const parsed = raw ? JSON.parse(raw) : {};
        return (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) ? parsed : {};
    } catch (_) {
        return {};
    }
}

function getLocalHmStatusNote(recordKey) {
    const k = String(recordKey || '').trim();
    if (!k) return '';
    const map = readLocalHmStatusNoteMap();
    return normalizeHmStatusNote(map[k] || '');
}

function writeLocalHmStatusNoteEntry(recordKey, note) {
    const k = String(recordKey || '').trim();
    if (!k) return;
    try {
        const map = readLocalHmStatusNoteMap();
        const norm = normalizeHmStatusNote(note);
        if (norm) map[k] = norm;
        else delete map[k];
        localStorage.setItem(PANTAU_HM_STATUS_NOTE_LS_KEY, JSON.stringify(map));
    } catch (_) { /* ignore */ }
}

function computeHmDeviationInfo(hmSs6, hmAktual, statusNote = '') {
    const hasSs6 = hmSs6 !== null && hmSs6 !== undefined && hmSs6 !== '' && !isNaN(Number(hmSs6));
    const hasAktual = hmAktual !== null && hmAktual !== undefined && hmAktual !== '' && !isNaN(Number(hmAktual));
    const normNote = normalizeHmStatusNote(statusNote);

    let deviasi = null;
    let deviasiHtml = '<span class="font-mono text-gray-400">-</span>';
    if (hasSs6 && hasAktual) {
        deviasi = Number((Number(hmAktual) - Number(hmSs6)).toFixed(2));
        if (Math.abs(deviasi) < 0.005) {
            deviasi = 0;
            deviasiHtml = '<span class="font-mono text-emerald-700 font-semibold">0.00</span>';
        } else {
            const sign = deviasi > 0 ? '+' : '';
            deviasiHtml = `<span class="font-mono text-red-600 font-semibold">${sign}${deviasi.toFixed(2)}</span>`;
        }
    }

    if (normNote === 'BREAKDOWN') {
        return {
            deviasi,
            statusNote: 'BREAKDOWN',
            statusKey: 'Breakdown',
            deviasiHtml,
            statusHtml: '<span class="px-2.5 py-0.5 rounded-full bg-red-100 text-red-700 font-semibold">Breakdown</span>'
        };
    }
    if (normNote === 'SERVICE') {
        return {
            deviasi,
            statusNote: 'SERVICE',
            statusKey: 'Service',
            deviasiHtml,
            statusHtml: '<span class="px-2.5 py-0.5 rounded-full bg-sky-100 text-sky-700 font-semibold">Service</span>'
        };
    }

    if (!hasSs6 && !hasAktual) {
        return {
            deviasi: null,
            statusNote: '',
            statusKey: 'Opt tidak cekin unit dan kirim foto',
            deviasiHtml,
            statusHtml: '<span class="px-2.5 py-0.5 rounded-full bg-gray-100 text-gray-600 font-medium">Opt tidak cekin unit dan kirim foto</span>'
        };
    }
    if (!hasSs6) {
        return {
            deviasi: null,
            statusNote: '',
            statusKey: 'Opt belum Cekin unit',
            deviasiHtml,
            statusHtml: '<span class="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-700 font-semibold">Opt belum Cekin unit</span>'
        };
    }
    if (!hasAktual) {
        return {
            deviasi: null,
            statusNote: '',
            statusKey: 'Opt belum mengirim Foto HM',
            deviasiHtml,
            statusHtml: '<span class="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-700 font-semibold">Opt belum mengirim Foto HM</span>'
        };
    }

    if (deviasi === 0) {
        return {
            deviasi: 0,
            statusNote: '',
            statusKey: 'Sesuai',
            deviasiHtml,
            statusHtml: '<span class="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700 font-semibold">Sesuai</span>'
        };
    }

    const sign = deviasi > 0 ? '+' : '';
    const label = `Selisih (${sign}${deviasi.toFixed(2)} Jam)`;
    return {
        deviasi,
        statusNote: '',
        statusKey: label,
        deviasiHtml,
        statusHtml: `<span class="px-2.5 py-0.5 rounded-full bg-red-100 text-red-700 font-semibold">${label}</span>`
    };
}

const PANTAU_HM_TAMBAHAN_LS_KEY = 'pantau_se_hm_tambahan_v1';

function readLocalHmTambahanMap() {
    try {
        const raw = localStorage.getItem(PANTAU_HM_TAMBAHAN_LS_KEY);
        const parsed = raw ? JSON.parse(raw) : {};
        return (parsed && typeof parsed === 'object') ? parsed : {};
    } catch (_) {
        return {};
    }
}

function writeLocalHmTambahanMap(mapObj) {
    try {
        localStorage.setItem(PANTAU_HM_TAMBAHAN_LS_KEY, JSON.stringify(mapObj || {}));
    } catch (_) { /* abaikan */ }
}

function formatHmCompactNumber(val) {
    const n = Number(val);
    if (!Number.isFinite(n)) return '';
    return String(Number(n.toFixed(2)));
}

function getUnitHmTambahan(unitCode) {
    const uKey = normalizeUnitKey(unitCode);
    if (!uKey) return 0;
    const unitObj = Array.isArray(komisioningState)
        ? komisioningState.find(u => normalizeUnitKey(u.no_unit) === uKey)
        : null;
    if (unitObj && unitObj.hm_tambahan !== undefined && unitObj.hm_tambahan !== null && !isNaN(Number(unitObj.hm_tambahan))) {
        const val = Number(Number(unitObj.hm_tambahan).toFixed(2));
        return val > 0 ? val : 0;
    }
    const localMap = readLocalHmTambahanMap();
    const localVal = Number(localMap[uKey]);
    return (Number.isFinite(localVal) && localVal > 0) ? Number(localVal.toFixed(2)) : 0;
}

function setUnitHmTambahan(unitCode, offsetVal, options = {}) {
    const { syncCloud = true } = options;
    const uKey = normalizeUnitKey(unitCode);
    if (!uKey) return false;
    const cleanOffset = (Number.isFinite(Number(offsetVal)) && Number(offsetVal) > 0)
        ? Number(Number(offsetVal).toFixed(2))
        : 0;

    const prevOffset = getUnitHmTambahan(uKey);
    const localMap = readLocalHmTambahanMap();
    if (cleanOffset > 0) localMap[uKey] = cleanOffset;
    else delete localMap[uKey];
    writeLocalHmTambahanMap(localMap);

    let unitObj = null;
    if (Array.isArray(komisioningState)) {
        unitObj = komisioningState.find(u => normalizeUnitKey(u.no_unit) === uKey) || null;
        if (unitObj) {
            unitObj.hm_tambahan = cleanOffset;
        }
    }

    const changed = Math.abs(cleanOffset - prevOffset) > 0.0001;
    if (changed && typeof schedulePersistLocalCache === 'function') {
        schedulePersistLocalCache();
    }
    if (changed && syncCloud && unitObj && typeof pushKomisioningRowsToSupabase === 'function') {
        pushKomisioningRowsToSupabase([unitObj]);
    }
    return changed;
}

function parseHmAktualExpression(rawValue) {
    const cleaned = String(rawValue ?? '').trim().replace(/\s+/g, '').replace(/,/g, '.');
    if (!cleaned || cleaned === '-') {
        return { isEmpty: true, isIncompletePlus: false, hmAktual: null, hasPlus: false, detectedOffset: null };
    }

    if (cleaned.includes('+')) {
        const parts = cleaned.split('+');
        const lastPart = parts[parts.length - 1];
        // Jika baru berupa "16794.6+" tanpa angka meteran di belakangnya, jangan langsung simpan angka offset
        if (lastPart === '') {
            return { isEmpty: false, isIncompletePlus: true, hmAktual: null, hasPlus: true, detectedOffset: null };
        }
        const nums = parts.map(p => parseFloat(p));
        if (nums.some(n => !Number.isFinite(n))) {
            return { isEmpty: false, isIncompletePlus: false, hmAktual: null, hasPlus: true, detectedOffset: null };
        }
        const total = Number(nums.reduce((acc, n) => acc + n, 0).toFixed(2));
        // Semua bagian sebelum tanda "+" terakhir adalah HM Tambahan (offset) untuk disimpan ke unit
        const offsetSum = Number(nums.slice(0, -1).reduce((acc, n) => acc + n, 0).toFixed(2));
        return {
            isEmpty: false,
            isIncompletePlus: false,
            hmAktual: total,
            hasPlus: true,
            detectedOffset: offsetSum >= 0 ? offsetSum : null
        };
    }

    const parsed = parseFloat(cleaned);
    if (!Number.isFinite(parsed)) {
        return { isEmpty: false, isIncompletePlus: false, hmAktual: null, hasPlus: false, detectedOffset: null };
    }
    return {
        isEmpty: false,
        isIncompletePlus: false,
        hmAktual: Number(parsed.toFixed(2)),
        hasPlus: false,
        detectedOffset: null
    };
}

function renderHmAktualDisplayHtml(recordKey, unit, dateIso, shift, rowUid, hmAktual) {
    const hasVal = hmAktual !== null && hmAktual !== undefined && !isNaN(Number(hmAktual));
    const hmTambahan = getUnitHmTambahan(unit);
    const label = hasVal
        ? Number(hmAktual).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
        : '-';
    const cls = hasVal
        ? 'font-mono text-gray-800 hover:text-teal-700 hover:underline'
        : 'font-mono text-gray-400 hover:text-teal-600';
    const titleHint = hasVal
        ? (hmTambahan > 0
            ? `Klik untuk edit HM Awal Aktual (HM Tambahan unit: +${formatHmCompactNumber(hmTambahan)})`
            : 'Klik angka untuk edit HM Awal Aktual')
        : (hmTambahan > 0
            ? `Klik untuk isi HM Awal Aktual (otomatis diawali ${formatHmCompactNumber(hmTambahan)}+)`
            : 'Klik untuk isi HM Awal Aktual (bisa ketik misal 500+444 untuk simpan HM tambahan)');
    return `
                <button
                    type="button"
                    onclick="startEditHmAktualCell('${escapeJsString(recordKey)}', '${escapeJsString(unit)}', '${escapeJsString(dateIso)}', '${escapeJsString(shift)}', '${rowUid}')"
                    title="${escapeHtml(titleHint)}"
                    class="inline-flex items-center min-w-[44px] py-0.5 rounded px-1.5 -mx-1.5 hover:bg-teal-50 transition-colors cursor-pointer ${cls}"
                >${label}</button>
            `;
}

function startEditHmAktualCell(recordKey, unit, dateIso, shift, rowUid) {
    const cellEl = document.getElementById(`hm-act-cell-${rowUid}`);
    if (!cellEl) return;

    const existingVal = hmUaRecordsState[recordKey]?.hm_aktual;
    const hasExisting = existingVal !== null && existingVal !== undefined && !isNaN(Number(existingVal));
    const hmTambahan = getUnitHmTambahan(unit);

    const prevAttr = hasExisting ? Number(existingVal).toFixed(2) : '';
    let initialDisplayVal = prevAttr;
    let selectStart = 0;
    let selectEnd = 0;

    if (!hasExisting && hmTambahan > 0) {
        // Sel kosong '-' pada unit dengan HM tambahan -> otomatis isi "16794.6+" dan kursor di kanan '+'
        initialDisplayVal = `${formatHmCompactNumber(hmTambahan)}+`;
        selectStart = initialDisplayVal.length;
        selectEnd = initialDisplayVal.length;
    } else if (hasExisting && hmTambahan > 0 && Number(existingVal) >= hmTambahan) {
        // Edit sel yang sudah terisi pada unit ber-HM tambahan -> tampilkan "16794.6+6334.9" dan sorot bagian meteran
        const prefix = `${formatHmCompactNumber(hmTambahan)}+`;
        const meterPart = formatHmCompactNumber(Number(existingVal) - hmTambahan);
        initialDisplayVal = `${prefix}${meterPart}`;
        selectStart = prefix.length;
        selectEnd = initialDisplayVal.length;
    } else {
        selectStart = 0;
        selectEnd = initialDisplayVal.length;
    }

    cellEl.innerHTML = `
                <input
                    id="hm-act-input-${rowUid}"
                    type="text"
                    inputmode="decimal"
                    autocomplete="off"
                    data-prev-val="${escapeHtml(prevAttr)}"
                    data-initial-val="${escapeHtml(initialDisplayVal)}"
                    value="${escapeHtml(initialDisplayVal)}"
                    placeholder="${hmTambahan > 0 ? `${formatHmCompactNumber(hmTambahan)}+0` : '0.00 atau 500+444'}"
                    oninput="updateHmAktualManual('${escapeJsString(recordKey)}', '${escapeJsString(unit)}', '${escapeJsString(dateIso)}', '${escapeJsString(shift)}', this.value, '${rowUid}')"
                    onkeydown="handleHmAktualKeydown(event, '${escapeJsString(recordKey)}', '${escapeJsString(unit)}', '${escapeJsString(dateIso)}', '${escapeJsString(shift)}', '${rowUid}')"
                    onblur="commitHmAktualEdit('${escapeJsString(recordKey)}', '${escapeJsString(unit)}', '${escapeJsString(dateIso)}', '${escapeJsString(shift)}', '${rowUid}')"
                    class="w-36 px-2 py-0.5 rounded-lg border border-teal-400 bg-white font-mono text-[10px] text-gray-800 focus:outline-none focus:ring-2 focus:ring-teal-500"
                >
            `;
    const inputEl = document.getElementById(`hm-act-input-${rowUid}`);
    if (inputEl) {
        inputEl.focus();
        try {
            inputEl.setSelectionRange(selectStart, selectEnd);
        } catch (_) {
            inputEl.select();
        }
    }
}

function handleHmAktualKeydown(event, recordKey, unit, dateIso, shift, rowUid) {
    if (event.key === 'Enter') {
        event.preventDefault();
        event.target?.blur();
    } else if (event.key === 'Escape') {
        event.preventDefault();
        const inputEl = document.getElementById(`hm-act-input-${rowUid}`);
        const prevVal = inputEl ? inputEl.getAttribute('data-prev-val') : '';
        if (inputEl) inputEl.dataset.cancelled = '1';
        updateHmAktualManual(recordKey, unit, dateIso, shift, prevVal, rowUid);
        const cellEl = document.getElementById(`hm-act-cell-${rowUid}`);
        if (cellEl) {
            const hmAktual = hmUaRecordsState[recordKey]?.hm_aktual ?? null;
            cellEl.innerHTML = renderHmAktualDisplayHtml(recordKey, unit, dateIso, shift, rowUid, hmAktual);
        }
    }
}

function commitHmAktualEdit(recordKey, unit, dateIso, shift, rowUid) {
    const inputEl = document.getElementById(`hm-act-input-${rowUid}`);
    if (!inputEl || inputEl.dataset.cancelled === '1') return;

    const rawVal = inputEl.value;
    const prevRaw = inputEl.getAttribute('data-prev-val') || '';
    const parsedExpr = parseHmAktualExpression(rawVal);
    const currentHmTambahan = getUnitHmTambahan(unit);
    let effectiveRaw = rawVal;
    let offsetChanged = false;

    // 1. Format "offset+meter" lengkap (mis. 500+444 atau 16794.6+6334.9) -> simpan/update HM tambahan
    if (parsedExpr.hasPlus && !parsedExpr.isIncompletePlus && parsedExpr.hmAktual !== null && parsedExpr.detectedOffset !== null) {
        offsetChanged = setUnitHmTambahan(unit, parsedExpr.detectedOffset, { syncCloud: true });
        if (offsetChanged && typeof showToast === 'function') {
            const labelOff = parsedExpr.detectedOffset > 0
                ? `HM Tambahan ${formatHmCompactNumber(parsedExpr.detectedOffset)}+ untuk ${unit} tersimpan otomatis`
                : `HM Tambahan untuk ${unit} dihapus`;
            showToast(labelOff, 'success');
        }
    } else if (currentHmTambahan > 0 && !parsedExpr.hasPlus) {
        // 2. Unit punya HM tambahan, lalu user menghapus prefix "+" (kosong, 0, atau angka normal tanpa "+")
        // -> Hapus HM tambahan secara permanen agar sel ini & pengisian ke depan tetap kosongan
        if (parsedExpr.isEmpty || parsedExpr.hmAktual === 0) {
            offsetChanged = setUnitHmTambahan(unit, 0, { syncCloud: true });
            effectiveRaw = '';
            if (offsetChanged && typeof showToast === 'function') {
                showToast(`HM Tambahan untuk ${unit} dihapus.`, 'success');
            }
        } else if (parsedExpr.hmAktual !== null) {
            offsetChanged = setUnitHmTambahan(unit, 0, { syncCloud: true });
            if (offsetChanged && typeof showToast === 'function') {
                showToast(`HM Tambahan untuk ${unit} dihapus (menggunakan HM normal).`, 'success');
            }
        }
    }

    updateHmAktualManual(recordKey, unit, dateIso, shift, effectiveRaw, rowUid);

    const rec = hmUaRecordsState[recordKey];
    const nextStr = (rec && rec.hm_aktual !== null && rec.hm_aktual !== undefined) ? Number(rec.hm_aktual).toFixed(2) : '';
    if (nextStr !== prevRaw && rec) {
        if (typeof schedulePersistLocalCache === 'function') schedulePersistLocalCache();
        if (typeof pushHmUaDailyToSupabase === 'function') {
            pushHmUaDailyToSupabase([{ recordKey, ...rec }]).then((ok) => {
                if (ok === null && typeof isSupabaseConfigured === 'function' && isSupabaseConfigured() && typeof showToast === 'function') {
                    showToast('Peringatan: HM Awal Aktual gagal tersimpan ke Supabase. Periksa koneksi Anda.', 'error');
                }
            });
        }
    }

    const cellEl = document.getElementById(`hm-act-cell-${rowUid}`);
    if (cellEl) {
        const hmAktual = hmUaRecordsState[recordKey]?.hm_aktual ?? null;
        cellEl.innerHTML = renderHmAktualDisplayHtml(recordKey, unit, dateIso, shift, rowUid, hmAktual);
    }

    // Jika HM tambahan unit berubah, segarkan tooltip/display baris lain dari unit yang sama
    if (offsetChanged && typeof renderHmUaTables === 'function') {
        setTimeout(() => renderHmUaTables('hm'), 0);
    }
}

function updateHmAktualManual(recordKey, unit, dateIso, shift, rawValue, rowUid) {
    const parsedExpr = parseHmAktualExpression(rawValue);
    const hmAktual = parsedExpr.hmAktual;

    if (!hmUaRecordsState[recordKey]) {
        hmUaRecordsState[recordKey] = {
            unit,
            date: dateIso,
            shift: shift || '-',
            nrp: '-',
            operator: '',
            hm_start: null,
            hm_stop: null,
            hm_diff: null,
            hm_aktual: hmAktual
        };
    } else {
        hmUaRecordsState[recordKey].hm_aktual = hmAktual;
    }

    const rec = hmUaRecordsState[recordKey];
    const statusNote = normalizeHmStatusNote(rec.status_note || getLocalHmStatusNote(recordKey));
    const info = computeHmDeviationInfo(rec.hm_start, rec.hm_aktual, statusNote);
    const devEl = document.getElementById(`hm-dev-${rowUid}`);
    const stEl = document.getElementById(`hm-stat-${rowUid}`);
    if (devEl) devEl.innerHTML = info.deviasiHtml;
    if (stEl) stEl.innerHTML = renderHmStatusDisplayHtml(recordKey, unit, dateIso, shift, rowUid, info);
    if (typeof refreshHmDailyReportPanelLive === 'function') {
        refreshHmDailyReportPanelLive(dateIso);
    }
}

function renderHmStatusDisplayHtml(recordKey, unit, dateIso, shift, rowUid, devInfo) {
    const info = devInfo || computeHmDeviationInfo(null, null, '');
    return `
        <button
            type="button"
            onclick="startEditHmStatusCell('${escapeJsString(recordKey)}', '${escapeJsString(unit)}', '${escapeJsString(dateIso)}', '${escapeJsString(shift)}', '${rowUid}')"
            title="Klik untuk edit status (Breakdown / Service / Otomatis)"
            class="group inline-flex items-center gap-1.5 rounded-full cursor-pointer hover:opacity-85 transition-opacity focus:outline-none focus:ring-2 focus:ring-teal-500/50"
        >
            ${info.statusHtml}
            <i class="fa-solid fa-pen text-[8.5px] text-gray-400 opacity-0 group-hover:opacity-100 transition-opacity"></i>
        </button>
    `;
}

function startEditHmStatusCell(recordKey, unit, dateIso, shift, rowUid) {
    const stEl = document.getElementById(`hm-stat-${rowUid}`);
    if (!stEl) return;

    const rec = hmUaRecordsState[recordKey];
    const curNote = normalizeHmStatusNote(rec?.status_note || getLocalHmStatusNote(recordKey));

    stEl.innerHTML = `
        <select
            id="hm-stat-select-${rowUid}"
            onchange="commitHmStatusEdit('${escapeJsString(recordKey)}', '${escapeJsString(unit)}', '${escapeJsString(dateIso)}', '${escapeJsString(shift)}', '${rowUid}', this.value)"
            onblur="cancelHmStatusEdit('${escapeJsString(recordKey)}', '${escapeJsString(unit)}', '${escapeJsString(dateIso)}', '${escapeJsString(shift)}', '${rowUid}')"
            onkeydown="if (event.key === 'Escape') { event.preventDefault(); cancelHmStatusEdit('${escapeJsString(recordKey)}', '${escapeJsString(unit)}', '${escapeJsString(dateIso)}', '${escapeJsString(shift)}', '${rowUid}'); }"
            class="px-2 py-1 rounded-lg border border-teal-400 bg-white text-[10px] font-semibold text-gray-800 focus:outline-none focus:ring-2 focus:ring-teal-500"
        >
            <option value="" ${curNote === '' ? 'selected' : ''}>Otomatis (Ikuti HM)</option>
            <option value="BREAKDOWN" ${curNote === 'BREAKDOWN' ? 'selected' : ''}>Breakdown</option>
            <option value="SERVICE" ${curNote === 'SERVICE' ? 'selected' : ''}>Service</option>
        </select>
    `;
    const selEl = document.getElementById(`hm-stat-select-${rowUid}`);
    if (selEl) selEl.focus();
}

function cancelHmStatusEdit(recordKey, unit, dateIso, shift, rowUid) {
    const stEl = document.getElementById(`hm-stat-${rowUid}`);
    if (!stEl) return;
    const selEl = document.getElementById(`hm-stat-select-${rowUid}`);
    if (selEl && selEl.dataset.committed === '1') return;

    const rec = hmUaRecordsState[recordKey];
    const statusNote = normalizeHmStatusNote(rec?.status_note || getLocalHmStatusNote(recordKey));
    const devInfo = computeHmDeviationInfo(rec?.hm_start ?? null, rec?.hm_aktual ?? null, statusNote);
    stEl.innerHTML = renderHmStatusDisplayHtml(recordKey, unit, dateIso, shift, rowUid, devInfo);
}

function commitHmStatusEdit(recordKey, unit, dateIso, shift, rowUid, nextNoteRaw) {
    const selEl = document.getElementById(`hm-stat-select-${rowUid}`);
    if (selEl) selEl.dataset.committed = '1';

    const nextNote = normalizeHmStatusNote(nextNoteRaw);
    const existing = hmUaRecordsState[recordKey];
    if (existing) {
        existing.status_note = nextNote;
    } else if (nextNote) {
        hmUaRecordsState[recordKey] = {
            unit,
            date: dateIso,
            shift: shift || '-',
            nrp: '-',
            operator: '',
            hm_start: null,
            hm_stop: null,
            hm_diff: null,
            hm_aktual: null,
            status_note: nextNote
        };
    }

    writeLocalHmStatusNoteEntry(recordKey, nextNote);
    if (typeof schedulePersistLocalCache === 'function') schedulePersistLocalCache();

    const rec = hmUaRecordsState[recordKey];
    const devInfo = computeHmDeviationInfo(rec?.hm_start ?? null, rec?.hm_aktual ?? null, nextNote);
    const devEl = document.getElementById(`hm-dev-${rowUid}`);
    const stEl = document.getElementById(`hm-stat-${rowUid}`);
    if (devEl) devEl.innerHTML = devInfo.deviasiHtml;
    if (stEl) stEl.innerHTML = renderHmStatusDisplayHtml(recordKey, unit, dateIso, shift, rowUid, devInfo);

    if (typeof refreshHmDailyReportPanelLive === 'function') {
        refreshHmDailyReportPanelLive(dateIso);
    }

    if (rec && typeof pushHmUaDailyToSupabase === 'function') {
        pushHmUaDailyToSupabase([{ recordKey, ...rec }]).then((ok) => {
            if (ok === null && typeof isSupabaseConfigured === 'function' && isSupabaseConfigured() && typeof showToast === 'function') {
                showToast('Peringatan: Status gagal tersimpan ke Supabase. Periksa koneksi Anda.', 'error');
            }
        });
    }

    if (typeof showToast === 'function') {
        const shiftLbl = shift === 'D' ? 'Shift 1' : (shift === 'N' ? 'Shift 2' : (shift || '-'));
        const statusLbl = nextNote === 'BREAKDOWN' ? 'Breakdown' : (nextNote === 'SERVICE' ? 'Service' : 'Otomatis');
        showToast(`Status ${unit} (${shiftLbl}) diubah ke ${statusLbl}.`, 'success');
    }
}

function normalizeMasterUnitKategori(rawCat) {
    const clean = String(rawCat || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
    if (!clean) return '';
    if (clean === 'lt_wt' || clean === 'ltwt' || clean === 'lt_&_wt') return 'lt_wt';
    if (clean === 'driver_elf' || clean === 'elf' || (clean.includes('driver') && clean.includes('elf'))) return 'driver_elf';
    if (clean === 'lifting') return 'lifting';
    return '';
}

function getUnitCategoryGroup(noUnit, modelTipe = '', explicitCat = '') {
    const normExplicit = normalizeMasterUnitKategori(explicitCat);
    if (normExplicit) return normExplicit;
    const unitObj = komisioningState.find(u => normalizeUnitKey(u.no_unit) === normalizeUnitKey(noUnit));
    const normObjCat = normalizeMasterUnitKategori(unitObj?.kategori_unit);
    if (normObjCat) return normObjCat;
    const u = String(noUnit || '').trim().toUpperCase();
    const m = String(modelTipe || '').trim().toUpperCase();
    const isLtOrWt = /^(LT|WT)([\s\-_0-9]|$)/.test(u) || m.includes('LUBE TRUCK') || m.includes('WATER TRUCK') || /\b(LT|WT)\b/.test(m);
    if (isLtOrWt) return 'lt_wt';
    const isDriverElf = /^(ELF)([\s\-_0-9]|$)/.test(u) || /\bELF\b|MICROBUS|MANHAUL/.test(m);
    if (isDriverElf) return 'driver_elf';
    return 'lifting';
}

// Rekap UA hanya untuk unit Lifting dan LT/WT (unit ELF dikecualikan)
function isUaEligibleUnit(unit) {
    if (!unit) return false;
    const cat = getUnitCategoryGroup(unit.no_unit, unit.model_tipe, unit.kategori_unit);
    return cat === 'lifting' || cat === 'lt_wt';
}

function syncHmUaDateInputs(dateVal) {
    const resolved = dateVal || getTodayISO();
    const hmDateInput = document.getElementById('hmua-filter-date');
    const uaDateInput = document.getElementById('ua-unit-filter-date');
    if (hmDateInput && hmDateInput.value !== resolved) hmDateInput.value = resolved;
    if (uaDateInput && uaDateInput.value !== resolved) uaDateInput.value = resolved;
    renderHmUaTables();
}

/**
 * Merender tabel HM Unit dan UA Unit secara realtime mengambil daftar patokan unit dari komisioningState.
 */
function renderHmUaTables(targetScope = 'all') {
    seedInitialHmUaData();
    const shouldRenderHm = targetScope === 'all' || targetScope === 'hm';
    const shouldRenderUa = targetScope === 'all' || targetScope === 'ua';

    const dateInput = document.getElementById('hmua-filter-date');
    const uaDateInput = document.getElementById('ua-unit-filter-date');
    const activeDateIso = dateInput?.value || uaDateInput?.value || getTodayISO();
    if (dateInput && dateInput.value !== activeDateIso) {
        dateInput.value = activeDateIso;
    }
    if (uaDateInput && uaDateInput.value !== activeDateIso) {
        uaDateInput.value = activeDateIso;
    }
    const activeDateLabel = formatDateID(activeDateIso);

    const countBadge = document.getElementById('hmua-unit-count');
    const hmDateEl = document.getElementById('hm-unit-date-label');
    const uaDateEl = document.getElementById('ua-unit-date-label');
    if (countBadge) countBadge.textContent = `Total Unit: ${komisioningState.length}`;
    if (hmDateEl) hmDateEl.textContent = activeDateLabel;
    if (uaDateEl) uaDateEl.textContent = activeDateLabel;

    // Pre-group hmUaRecordsState khusus tanggal aktif dalam 1x pass O(N) (hindari scan berulang per unit)
    const dayRecordsByUnit = new Map();
    if (shouldRenderHm || shouldRenderUa) {
        const entries = Object.entries(hmUaRecordsState);
        for (let i = 0; i < entries.length; i++) {
            const [recKey, r] = entries[i];
            if (!r || r.date !== activeDateIso) continue;
            const uKey = normalizeUnitKey(r.unit);
            if (!uKey) continue;
            let arr = dayRecordsByUnit.get(uKey);
            if (!arr) {
                arr = [];
                dayRecordsByUnit.set(uKey, arr);
            }
            arr.push([recKey, r]);
        }
    }
    const hmRosterOpMap = shouldRenderHm ? buildHmRosterOperatorMap(activeDateIso) : new Map();

    // Bangun daftar baris untuk tanggal aktif berbasis patokan unit dari komisioningState
    const buildRowsForView = (searchId, shiftId, categoryId, isHmDailyMode = false) => {
        const query = (document.getElementById(searchId)?.value || '').trim().toLowerCase();
        const shiftFilter = document.getElementById(shiftId)?.value || 'all';
        const categoryFilter = document.getElementById(categoryId)?.value || 'all';
        const result = [];

        komisioningState.forEach(unit => {
            const unitCat = getUnitCategoryGroup(unit.no_unit, unit.model_tipe);
            if (isHmDailyMode && unitCat !== 'lifting' && unitCat !== 'lt_wt') {
                return;
            }
            if (categoryFilter !== 'all' && unitCat !== categoryFilter) {
                return;
            }
            const uKey = normalizeUnitKey(unit.no_unit);
            const matchingRecords = dayRecordsByUnit.get(uKey) || [];

            if (isHmDailyMode) {
                // HM Daily: selalu tampilkan Shift 1 (D) & Shift 2 (N) untuk seluruh unit Lifting & LT/WT di Master Data
                const byShift = new Map();
                matchingRecords.forEach(([recKey, rec]) => {
                    const sh = String(rec.shift || '').trim().toUpperCase();
                    if (sh === 'D' || sh === 'N') {
                        byShift.set(sh, [recKey, rec]);
                    }
                });

                ['D', 'N'].forEach(sh => {
                    const found = byShift.get(sh);
                    const rosterFallback = resolveHmRosterOperatorForUnitShift(hmRosterOpMap, unit.no_unit, sh);
                    if (found) {
                        const [recKey, rec] = found;
                        const excelOp = resolveHmOperatorName(rec.nrp, rec.operator);
                        const hasExcelOp = Boolean(excelOp && excelOp !== '-');
                        const operator = hasExcelOp
                            ? excelOp
                            : (rosterFallback ? rosterFallback.operator : '-');
                        const nrp = hasExcelOp
                            ? (rec.nrp || '-')
                            : (rosterFallback ? rosterFallback.nrp : '-');
                        const operatorSource = hasExcelOp ? 'excel' : (rosterFallback ? 'roster' : 'none');
                        const hmAktual = rec.hm_aktual ?? null;
                        const statusNote = normalizeHmStatusNote(rec.status_note || getLocalHmStatusNote(recKey));
                        const devInfo = computeHmDeviationInfo(rec.hm_start, hmAktual, statusNote);
                        result.push({
                            recordKey: recKey,
                            unit: unit.no_unit,
                            model_tipe: unit.model_tipe,
                            operator,
                            operatorSource,
                            tanggal: rec.date,
                            tanggalText: formatDateID(rec.date),
                            shift: sh,
                            nrp,
                            hm_start: rec.hm_start,
                            hm_stop: rec.hm_stop,
                            hm_diff: rec.hm_diff,
                            hm_aktual: hmAktual,
                            status_note: statusNote,
                            deviasi: devInfo.deviasi,
                            status: devInfo.statusKey,
                            devInfo
                        });
                    } else {
                        const shiftKey = `${uKey}::${activeDateIso}::${sh}`;
                        const statusNote = getLocalHmStatusNote(shiftKey);
                        const devInfo = computeHmDeviationInfo(null, null, statusNote);
                        result.push({
                            recordKey: shiftKey,
                            unit: unit.no_unit,
                            model_tipe: unit.model_tipe,
                            operator: rosterFallback ? rosterFallback.operator : '-',
                            operatorSource: rosterFallback ? 'roster' : 'none',
                            tanggal: activeDateIso,
                            tanggalText: activeDateLabel,
                            shift: sh,
                            nrp: rosterFallback ? rosterFallback.nrp : '-',
                            hm_start: null,
                            hm_stop: null,
                            hm_diff: null,
                            hm_aktual: null,
                            status_note: statusNote,
                            deviasi: null,
                            status: devInfo.statusKey,
                            devInfo
                        });
                    }
                });
                return;
            }

            if (matchingRecords.length > 0) {
                matchingRecords.forEach(([recKey, rec]) => {
                    const operator = resolveHmOperatorName(rec.nrp, rec.operator);
                    const hmAktual = rec.hm_aktual ?? null;
                    const devInfo = computeHmDeviationInfo(rec.hm_start, hmAktual);
                    result.push({
                        recordKey: recKey,
                        unit: unit.no_unit,
                        model_tipe: unit.model_tipe,
                        operator,
                        tanggal: rec.date,
                        tanggalText: formatDateID(rec.date),
                        shift: rec.shift,
                        nrp: rec.nrp || '-',
                        hm_start: rec.hm_start,
                        hm_stop: rec.hm_stop,
                        hm_diff: rec.hm_diff,
                        hm_aktual: hmAktual,
                        deviasi: devInfo.deviasi,
                        status: devInfo.statusKey,
                        devInfo
                    });
                });
            } else {
                const fallbackKey = `${uKey}::${activeDateIso}::-`;
                const devInfo = computeHmDeviationInfo(null, null);
                result.push({
                    recordKey: fallbackKey,
                    unit: unit.no_unit,
                    model_tipe: unit.model_tipe,
                    operator: '-',
                    tanggal: activeDateIso,
                    tanggalText: activeDateLabel,
                    shift: '-',
                    nrp: '-',
                    hm_start: null,
                    hm_stop: null,
                    hm_diff: null,
                    hm_aktual: null,
                    deviasi: null,
                    status: '',
                    devInfo
                });
            }
        });

        return result.filter(row => {
            if (shiftFilter !== 'all' && row.shift !== shiftFilter) return false;
            if (query) {
                const shiftText = row.shift === 'D' ? 'shift 1' : (row.shift === 'N' ? 'shift 2' : '');
                const hay = `${row.unit} ${row.model_tipe} ${row.operator} ${row.tanggalText} ${row.shift} ${shiftText} ${row.nrp} ${row.hm_start ?? ''} ${row.hm_aktual ?? ''} ${row.hm_diff ?? ''} ${row.status}`.toLowerCase();
                if (!hay.includes(query)) return false;
            }
            return true;
        });
    };

    const renderShiftBadge = (sh) => {
        if (sh === 'D') return '<span class="px-2 py-0.5 rounded-full bg-teal-100 text-teal-700">Shift 1</span>';
        if (sh === 'N') return '<span class="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700">Shift 2</span>';
        return '<span class="text-gray-400">-</span>';
    };

    // 1. Render HM Unit (Unit, Operator, Tgl, Shift, HM Awal SS6, HM Awal Aktual, Deviasi, Status)
    const hmTbody = shouldRenderHm ? document.getElementById('hm-unit-tbody') : null;
    if (hmTbody) {
        ensureHmDailyReportSidePanel();
        let hmRows = buildRowsForView('hm-unit-search', 'hm-unit-shift-filter', 'hm-unit-category-filter', true);
        if (hmUnitSortState.column && hmUnitSortState.direction !== 'none') {
            const col = hmUnitSortState.column;
            const dir = hmUnitSortState.direction === 'asc' ? 1 : -1;
            hmRows.sort((a, b) => {
                if (col === 'hm_start' || col === 'hm_aktual' || col === 'deviasi') {
                    return ((a[col] ?? -999999) - (b[col] ?? -999999)) * dir;
                }
                return String(a[col] || '').toLowerCase().localeCompare(String(b[col] || ''), 'id') * dir;
            });
        }

        if (hmRows.length === 0) {
            hmTbody.innerHTML = '<tr><td colspan="8" class="py-10 text-center text-xs text-gray-400">Tidak ada data HM Daily yang cocok.</td></tr>';
        } else {
            hmTbody.innerHTML = hmRows.map((r, idx) => {
                const rowUid = `hmr-${idx}`;
                const nrpPart = (r.nrp && r.nrp !== '-' && r.operator !== r.nrp) ? escapeHtml(r.nrp) : '';
                const sourcePart = r.operatorSource === 'roster' ? '<span class="text-teal-600 font-medium">Roster</span>' : '';
                const opSubMeta = (nrpPart || sourcePart)
                    ? `<p class="font-mono text-[9px] text-gray-400 mt-0.5 flex items-center gap-1.5">${nrpPart}${nrpPart && sourcePart ? '<span>·</span>' : ''}${sourcePart}</p>`
                    : '';
                const ss6Display = r.hm_start !== null
                    ? Number(r.hm_start).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
                    : '-';

                return `
                            <tr class="bg-white even:bg-gray-50/60 hover:bg-teal-50/30 transition-colors">
                                <td class="py-3 px-4 font-mono text-gray-800 whitespace-nowrap">${escapeHtml(r.unit)}</td>
                                <td class="py-3 px-4 whitespace-nowrap">
                                    <p class="text-gray-800">${escapeHtml(r.operator)}</p>
                                    ${opSubMeta}
                                </td>
                                <td class="py-3 px-4 text-gray-600 whitespace-nowrap">${escapeHtml(r.tanggalText)}</td>
                                <td class="py-3 px-4 whitespace-nowrap">${renderShiftBadge(r.shift)}</td>
                                <td class="py-3 px-4 font-mono ${r.hm_start !== null ? 'text-gray-800' : 'text-gray-400'} whitespace-nowrap">${ss6Display}</td>
                                <td id="hm-act-cell-${rowUid}" class="py-3 px-4 whitespace-nowrap">${renderHmAktualDisplayHtml(r.recordKey, r.unit, r.tanggal, r.shift, rowUid, r.hm_aktual)}</td>
                                <td id="hm-dev-${rowUid}" class="py-3 px-4 whitespace-nowrap">${r.devInfo.deviasiHtml}</td>
                                <td id="hm-stat-${rowUid}" class="py-3 px-4 whitespace-nowrap">${renderHmStatusDisplayHtml(r.recordKey, r.unit, r.tanggal, r.shift, rowUid, r.devInfo)}</td>
                            </tr>
                        `;
            }).join('');
        }
        renderHmDailyReportPanel(hmRows, activeDateIso);
    }

    // 2. Render UA Unit Daily (Unit, Model/Tipe, Tanggal, Shift 1, Shift 2, Target HM dari Master Data, Deviasi)
    const uaTbody = shouldRenderUa ? document.getElementById('ua-unit-tbody') : null;
    if (uaTbody) {
        ensureUaReportSidePanel();
        const uaQuery = (document.getElementById('ua-unit-search')?.value || '').trim().toLowerCase();
        const uaCatFilter = document.getElementById('ua-unit-category-filter')?.value || 'all';

        let uaRows = komisioningState
            .filter(unit => isUaEligibleUnit(unit) && (uaCatFilter === 'all' || getUnitCategoryGroup(unit.no_unit, unit.model_tipe, unit.kategori_unit) === uaCatFilter))
            .map(unit => {
                const unitTargetHm = (unit.hm_rate !== undefined && unit.hm_rate !== null && !isNaN(Number(unit.hm_rate)))
                    ? Number(unit.hm_rate)
                    : 10.0;
                const uKey = normalizeUnitKey(unit.no_unit);
                const dayRecEntries = dayRecordsByUnit.get(uKey) || [];

                let shift1Total = null;
                let shift2Total = null;
                dayRecEntries.forEach(([, rec]) => {
                    if (rec.hm_diff === null || rec.hm_diff === undefined || isNaN(Number(rec.hm_diff))) return;
                    const val = Number(rec.hm_diff);
                    if (rec.shift === 'D') shift1Total = Number(((shift1Total ?? 0) + val).toFixed(2));
                    else if (rec.shift === 'N') shift2Total = Number(((shift2Total ?? 0) + val).toFixed(2));
                });

                const hasAnyShift = shift1Total !== null || shift2Total !== null;
                const totalHm = hasAnyShift ? Number(((shift1Total ?? 0) + (shift2Total ?? 0)).toFixed(2)) : null;
                const deviasi = totalHm !== null ? Number((totalHm - unitTargetHm).toFixed(2)) : null;

                return {
                    unit: unit.no_unit,
                    model_tipe: unit.model_tipe || '-',
                    tanggal: activeDateIso,
                    tanggalText: activeDateLabel,
                    shift1: shift1Total,
                    shift2: shift2Total,
                    target_hm: unitTargetHm,
                    total_hm: totalHm,
                    deviasi
                };
            })
            .filter(row => {
                if (uaQuery) {
                    const hay = `${row.unit} ${row.model_tipe} ${row.tanggalText} ${row.shift1 ?? ''} ${row.shift2 ?? ''} ${row.deviasi ?? ''}`.toLowerCase();
                    if (!hay.includes(uaQuery)) return false;
                }
                return true;
            });

        if (uaUnitSortState.column && uaUnitSortState.direction !== 'none') {
            const col = uaUnitSortState.column;
            const dir = uaUnitSortState.direction === 'asc' ? 1 : -1;
            uaRows.sort((a, b) => {
                if (col === 'shift1' || col === 'shift2' || col === 'target_hm') {
                    return ((a[col] ?? -1) - (b[col] ?? -1)) * dir;
                }
                if (col === 'deviasi') {
                    return ((a.deviasi ?? -999999) - (b.deviasi ?? -999999)) * dir;
                }
                return String(a[col] || '').toLowerCase().localeCompare(String(b[col] || ''), 'id') * dir;
            });
        }

        if (uaRows.length === 0) {
            uaTbody.innerHTML = '<tr><td colspan="7" class="py-10 text-center text-xs text-gray-400">Tidak ada data UA Unit yang cocok.</td></tr>';
        } else {
            uaTbody.innerHTML = uaRows.map(r => {
                const s1Html = r.shift1 !== null
                    ? `<span class="font-mono font-semibold text-teal-700">${r.shift1.toFixed(2)} Jam</span>`
                    : '<span class="font-mono text-gray-400">-</span>';
                const s2Html = r.shift2 !== null
                    ? `<span class="font-mono font-semibold text-indigo-700">${r.shift2.toFixed(2)} Jam</span>`
                    : '<span class="font-mono text-gray-400">-</span>';

                let devHtml = '<span class="font-mono text-gray-400">-</span>';
                if (r.deviasi !== null) {
                    const isOnTarget = r.deviasi >= 0;
                    const sign = r.deviasi > 0 ? '+' : '';
                    const badgeCls = isOnTarget
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-red-100 text-red-700';
                    devHtml = `<span title="Total: ${r.total_hm.toFixed(2)} Jam | Target: ${r.target_hm.toFixed(2)} Jam" class="inline-flex items-center px-2.5 py-0.5 rounded-full font-mono font-semibold ${badgeCls}">${sign}${r.deviasi.toFixed(2)} Jam</span>`;
                }

                return `
                            <tr class="bg-white even:bg-gray-50/60 hover:bg-teal-50/30 transition-colors">
                                <td class="py-3 px-4 font-mono text-gray-800 whitespace-nowrap">${escapeHtml(r.unit)}</td>
                                <td class="py-3 px-4 text-gray-600 whitespace-nowrap">${escapeHtml(r.model_tipe)}</td>
                                <td class="py-3 px-4 text-gray-600 whitespace-nowrap">${escapeHtml(r.tanggalText)}</td>
                                <td class="py-3 px-4 whitespace-nowrap">${s1Html}</td>
                                <td class="py-3 px-4 whitespace-nowrap">${s2Html}</td>
                                <td class="py-3 px-4 font-mono text-gray-700 whitespace-nowrap">${r.target_hm.toFixed(2)} Jam</td>
                                <td class="py-3 px-4 whitespace-nowrap">${devHtml}</td>
                            </tr>
                        `;
            }).join('');
        }

        // Render Layar Report UA Unit Kanan (Format Harian + Weekly adaptif per tema)
        renderUaReportPanel(activeDateIso, uaCatFilter, uaQuery, dayRecordsByUnit);
    }

    if (targetScope === 'all') {
        renderUaWeeklyTable();
        renderUaMtdTable();
    }
}

/* =====================================================================
 * LAYAR KIRI REPORT HM DAILY (CEKIN UNIT & FOTO HM BELUM LENGKAP)
 * - Menampilkan unit & nama operator (Excel override / fallback Roster)
 *   yang belum cekin unit dan/atau belum mengirim foto HM
 * - Bisa digeser / toggle seperti panel Report UA Unit
 * ===================================================================== */
let hmReportPanelOpen = true;
let hmReportStatusFilter = 'all';
const hmReportSwipeState = { active: false, startX: 0, moved: false, suppressClick: false };

function ensureHmDailyReportSidePanel() {
    if (typeof document === 'undefined') return null;

    // 1. Pastikan tombol toggle Report HM tersedia di header bar HM & UA saat tab HM Daily aktif
    let toggleBtn = document.getElementById('btn-toggle-hm-report');
    if (!toggleBtn) {
        const countEl = document.getElementById('hmua-unit-count');
        const uploadBtn = document.getElementById('btn-hmua-open-upload');
        const host = countEl?.parentNode || uploadBtn?.parentNode;
        if (host) {
            const isHmActive = typeof activeHmUaSubView === 'undefined' || activeHmUaSubView === 'hm';
            toggleBtn = document.createElement('button');
            toggleBtn.type = 'button';
            toggleBtn.id = 'btn-toggle-hm-report';
            toggleBtn.setAttribute('onclick', 'toggleHmReportPanel()');
            toggleBtn.title = 'Tampilkan / Sembunyikan Layar Kanan Cekin & Foto HM';
            toggleBtn.className = `${isHmActive ? 'inline-flex' : 'hidden'} items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-semibold transition-colors`;
            toggleBtn.innerHTML = `
                <i class="fa-solid fa-clipboard-list"></i>
                <span>Belum Cekin/HM</span>
                <span id="hm-report-toggle-badge" class="px-1.5 py-0.2 rounded-full bg-amber-600 text-white text-[9.5px] font-bold">0</span>
            `;
            const uaBtn = document.getElementById('btn-toggle-ua-report');
            if (uaBtn && uaBtn.parentNode === host) host.insertBefore(toggleBtn, uaBtn);
            else host.appendChild(toggleBtn);
        }
    }

    // 2. Ubah #hmua-view-hm menjadi split container KIRI (Tabel HM Daily) + KANAN (Layar Report HM) seperti UA Unit
    const hmWrap = document.getElementById('hmua-view-hm');
    if (!hmWrap) return null;

    let drawerWrap = document.getElementById('hm-report-drawer-wrap');
    if (!drawerWrap) {
        const isHiddenNow = hmWrap.classList.contains('hidden');
        hmWrap.className = `${isHiddenNow ? 'hidden' : 'flex'} flex-1 flex-col xl:flex-row gap-3 min-h-0`;

        const leftCard = document.createElement('div');
        leftCard.id = 'hm-unit-table-card';
        leftCard.className = 'flex-1 min-w-0 flex flex-col bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden';
        while (hmWrap.firstChild) {
            leftCard.appendChild(hmWrap.firstChild);
        }
        hmWrap.appendChild(leftCard);

        drawerWrap = document.createElement('div');
        drawerWrap.id = 'hm-report-drawer-wrap';
        drawerWrap.className = 'pantau-side-report-wrap pantau-hm-report-wrap relative xl:sticky xl:top-[58px] xl:self-start shrink-0 flex flex-col xl:flex-row items-stretch max-h-[84vh] xl:max-h-[calc(100vh-110px)]';
        drawerWrap.innerHTML = `
            <button type="button" id="hm-report-slide-handle"
                onmousedown="handleHmReportSlideStart(event)"
                ontouchstart="handleHmReportSlideStart(event)"
                onclick="handleHmReportSlideClick(event)"
                title="Klik atau geser ke kanan untuk menutup / ke kiri untuk membuka Layar Report HM"
                class="pantau-side-report-handle hidden xl:flex flex-col items-center justify-center gap-1.5 self-center -mr-px z-10 w-6 py-4 rounded-l-xl bg-white hover:bg-amber-50 border border-r-0 border-gray-200 hover:border-amber-300 shadow-sm text-gray-500 hover:text-amber-700 cursor-ew-resize transition-colors shrink-0">
                <i id="hm-report-slide-icon" class="fa-solid fa-chevron-right text-[10px] transition-transform duration-300"></i>
                <span id="hm-report-handle-badge" class="hidden px-1 py-0.5 rounded-full bg-amber-600 text-white text-[8px] font-bold leading-none">0</span>
            </button>

            <div id="hm-report-panel-clip"
                class="pantau-side-report-clip w-full xl:w-[445px] 2xl:w-[480px] max-h-[84vh] xl:max-h-[calc(100vh-110px)] opacity-100 overflow-hidden flex">
                <aside id="hm-report-panel"
                    class="pantau-side-report-panel w-full xl:w-[445px] xl:min-w-[445px] 2xl:w-[480px] 2xl:min-w-[480px] shrink-0 flex flex-col bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden max-h-[84vh] xl:max-h-[calc(100vh-110px)] translate-x-0">
                    <div onmousedown="handleHmReportSlideStart(event)"
                        ontouchstart="handleHmReportSlideStart(event)"
                        class="pantau-side-report-chrome px-3.5 py-2 border-b border-gray-100 bg-gray-50/70 flex items-center justify-between gap-2 shrink-0 select-none cursor-grab active:cursor-grabbing">
                        <div class="min-w-0">
                            <h3 class="text-xs font-bold text-gray-800 flex items-center gap-1.5">
                                <i class="fa-solid fa-clipboard-list text-amber-600"></i>
                                <span class="truncate">Monitor Belum Cekin &amp; Foto HM</span>
                            </h3>
                            <p id="hm-report-meta-label" class="text-[9.5px] text-gray-500 truncate mt-0.5">
                                Daftar unit &amp; operator belum lengkap hari ini
                            </p>
                        </div>
                        <div class="flex items-center gap-1.5 shrink-0">
                            <span id="hm-report-total-badge"
                                class="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold shrink-0">0</span>
                            <button type="button" onclick="setHmReportPanelOpen(false)"
                                title="Geser tutup ke kanan"
                                class="w-6 h-6 rounded-lg bg-white hover:bg-gray-200 border border-gray-200 text-gray-500 hover:text-gray-800 flex items-center justify-center transition-colors">
                                <i class="fa-solid fa-angles-right text-[10px]"></i>
                            </button>
                        </div>
                    </div>

                    <div id="hm-report-filter-bar" class="px-3 py-2 border-b border-gray-100 flex flex-wrap items-center gap-1 shrink-0">
                        <button type="button" data-hm-rep-filter="all" onclick="setHmReportStatusFilter('all')"
                            class="hm-rep-filter-chip active">Semua (<span id="hm-rep-cnt-all">0</span>)</button>
                        <button type="button" data-hm-rep-filter="no_checkin_photo" onclick="setHmReportStatusFilter('no_checkin_photo')"
                            class="hm-rep-filter-chip">Tidak Cekin &amp; Foto (<span id="hm-rep-cnt-both">0</span>)</button>
                        <button type="button" data-hm-rep-filter="no_checkin" onclick="setHmReportStatusFilter('no_checkin')"
                            class="hm-rep-filter-chip">Belum Cekin (<span id="hm-rep-cnt-checkin">0</span>)</button>
                        <button type="button" data-hm-rep-filter="no_photo" onclick="setHmReportStatusFilter('no_photo')"
                            class="hm-rep-filter-chip">Belum Foto HM (<span id="hm-rep-cnt-photo">0</span>)</button>
                        <button type="button" data-hm-rep-filter="bd_service" onclick="setHmReportStatusFilter('bd_service')"
                            class="hm-rep-filter-chip">BD / Service (<span id="hm-rep-cnt-bdsvc">0</span>)</button>
                    </div>

                    <div class="flex-1 min-h-0 overflow-y-auto overflow-x-auto p-3">
                        <div id="hm-report-capture-card" class="hm-report-capture-card">
                            <div id="hm-report-title" class="hm-report-title">
                                MONITORING BELUM CEKIN &amp; FOTO HM
                            </div>
                            <div class="hm-report-table-wrap">
                                <table id="table-hm-report" data-manual-pagination="true" data-no-bulk-select="1" class="hm-report-table">
                                    <thead>
                                        <tr>
                                            <th class="hm-th-no">NO</th>
                                            <th class="hm-th-unit">UNIT</th>
                                            <th class="hm-th-op">OPERATOR</th>
                                            <th class="hm-th-sh">SHIFT</th>
                                            <th class="hm-th-st">STATUS</th>
                                        </tr>
                                    </thead>
                                    <tbody id="hm-report-tbody"></tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                </aside>
            </div>
        `;

        hmWrap.appendChild(drawerWrap);
        setHmReportPanelOpen(hmReportPanelOpen);
    }

    return drawerWrap;
}

function setHmReportPanelOpen(isOpen) {
    hmReportPanelOpen = Boolean(isOpen);
    const wrap = document.getElementById('hm-report-drawer-wrap');
    const icon = document.getElementById('hm-report-slide-icon');
    const handle = document.getElementById('hm-report-slide-handle');
    const handleBadge = document.getElementById('hm-report-handle-badge');
    const toggleBtn = document.getElementById('btn-toggle-hm-report');

    if (wrap) wrap.classList.toggle('is-collapsed', !hmReportPanelOpen);
    if (icon) icon.classList.toggle('rotate-180', !hmReportPanelOpen);
    if (handle) {
        handle.title = hmReportPanelOpen
            ? 'Klik atau geser ke kanan untuk menutup Layar Report HM'
            : 'Klik atau geser ke kiri untuk membuka Layar Report HM';
    }
    if (handleBadge) {
        const count = Number(handleBadge.textContent || '0') || 0;
        handleBadge.classList.toggle('hidden', hmReportPanelOpen || count <= 0);
    }
    if (toggleBtn) {
        toggleBtn.classList.toggle('ring-2', hmReportPanelOpen);
        toggleBtn.classList.toggle('ring-amber-300', hmReportPanelOpen);
    }
}

function toggleHmReportPanel() {
    ensureHmDailyReportSidePanel();
    const isNarrow = typeof window !== 'undefined' && window.innerWidth < 1280;
    const scrollToHmWrap = (el) => {
        if (!el) return;
        const scroller = el.closest('main') || document.querySelector('#app-main-shell > main') || document.querySelector('main');
        if (scroller) {
            const sRect = scroller.getBoundingClientRect();
            const eRect = el.getBoundingClientRect();
            const targetTop = Math.max(0, scroller.scrollTop + (eRect.top - sRect.top) - 10);
            scroller.scrollTo({ top: targetTop, behavior: 'smooth' });
        }
    };
    if (isNarrow && hmReportPanelOpen) {
        const wrap = document.getElementById('hm-report-drawer-wrap');
        if (wrap) {
            const rect = wrap.getBoundingClientRect();
            if (rect.top > window.innerHeight * 0.72 || rect.bottom < 0) {
                scrollToHmWrap(wrap);
                return;
            }
        }
    }
    setHmReportPanelOpen(!hmReportPanelOpen);
    if (isNarrow && hmReportPanelOpen) {
        setTimeout(() => {
            scrollToHmWrap(document.getElementById('hm-report-drawer-wrap'));
        }, 80);
    }
}

function setHmReportStatusFilter(filterKey) {
    const allowed = ['all', 'no_checkin_photo', 'no_checkin', 'no_photo', 'bd_service'];
    hmReportStatusFilter = allowed.includes(filterKey) ? filterKey : 'all';
    refreshHmDailyReportPanelLive();
}

function handleHmReportSlideStart(event) {
    if (event.target?.closest('button[onclick*="setHmReportPanelOpen"]')) return;
    const pt = event.touches ? event.touches[0] : event;
    if (!pt) return;
    hmReportSwipeState.active = true;
    hmReportSwipeState.startX = pt.clientX;
    hmReportSwipeState.moved = false;
}

function handleHmReportSlideClick(event) {
    if (hmReportSwipeState.suppressClick) {
        hmReportSwipeState.suppressClick = false;
        event.preventDefault();
        return;
    }
    toggleHmReportPanel();
}

function processHmReportSwipeMove(clientX) {
    if (!hmReportSwipeState.active) return;
    const dx = clientX - hmReportSwipeState.startX;
    if (Math.abs(dx) < 30) return;
    hmReportSwipeState.moved = true;
    hmReportSwipeState.active = false;
    hmReportSwipeState.suppressClick = true;
    setTimeout(() => { hmReportSwipeState.suppressClick = false; }, 120);
    // Panel di sisi kanan: geser kanan tutup, geser kiri buka
    if (dx > 0 && hmReportPanelOpen) setHmReportPanelOpen(false);
    else if (dx < 0 && !hmReportPanelOpen) setHmReportPanelOpen(true);
}

document.addEventListener('mousemove', (event) => {
    if (!hmReportSwipeState.active) return;
    if ((event.buttons & 1) === 0) { hmReportSwipeState.active = false; return; }
    processHmReportSwipeMove(event.clientX);
});
document.addEventListener('mouseup', () => { hmReportSwipeState.active = false; });
document.addEventListener('touchmove', (event) => {
    if (!hmReportSwipeState.active) return;
    const touch = event.touches && event.touches[0];
    if (touch) processHmReportSwipeMove(touch.clientX);
}, { passive: true });
document.addEventListener('touchend', () => { hmReportSwipeState.active = false; });

function refreshHmDailyReportPanelLive(dateIsoOverride = '') {
    if (typeof document === 'undefined' || !document.getElementById('hm-report-tbody')) return;
    const activeDateIso = dateIsoOverride
        || document.getElementById('hmua-filter-date')?.value
        || document.getElementById('ua-unit-filter-date')?.value
        || getTodayISO();
    const query = (document.getElementById('hm-unit-search')?.value || '').trim().toLowerCase();
    const shiftFilter = document.getElementById('hm-unit-shift-filter')?.value || 'all';
    const categoryFilter = document.getElementById('hm-unit-category-filter')?.value || 'all';
    const activeDateLabel = formatDateID(activeDateIso);

    const dayRecordsByUnit = new Map();
    const entries = Object.entries(hmUaRecordsState || {});
    for (let i = 0; i < entries.length; i++) {
        const [recKey, r] = entries[i];
        if (!r || r.date !== activeDateIso) continue;
        const uKey = normalizeUnitKey(r.unit);
        if (!uKey) continue;
        let arr = dayRecordsByUnit.get(uKey);
        if (!arr) { arr = []; dayRecordsByUnit.set(uKey, arr); }
        arr.push([recKey, r]);
    }
    const hmRosterOpMap = buildHmRosterOperatorMap(activeDateIso);
    const rows = [];

    komisioningState.forEach(unit => {
        const unitCat = getUnitCategoryGroup(unit.no_unit, unit.model_tipe);
        if (unitCat !== 'lifting' && unitCat !== 'lt_wt') return;
        if (categoryFilter !== 'all' && unitCat !== categoryFilter) return;

        const uKey = normalizeUnitKey(unit.no_unit);
        const matchingRecords = dayRecordsByUnit.get(uKey) || [];
        const byShift = new Map();
        matchingRecords.forEach(([recKey, rec]) => {
            const sh = String(rec.shift || '').trim().toUpperCase();
            if (sh === 'D' || sh === 'N') byShift.set(sh, [recKey, rec]);
        });

        ['D', 'N'].forEach(sh => {
            if (shiftFilter !== 'all' && sh !== shiftFilter) return;
            const found = byShift.get(sh);
            const rosterFallback = resolveHmRosterOperatorForUnitShift(hmRosterOpMap, unit.no_unit, sh);
            let rowObj;
            if (found) {
                const [recKey, rec] = found;
                const excelOp = resolveHmOperatorName(rec.nrp, rec.operator);
                const hasExcelOp = Boolean(excelOp && excelOp !== '-');
                const hmAktual = rec.hm_aktual ?? null;
                const statusNote = normalizeHmStatusNote(rec.status_note || getLocalHmStatusNote(recKey));
                const devInfo = computeHmDeviationInfo(rec.hm_start, hmAktual, statusNote);
                rowObj = {
                    recordKey: recKey,
                    unit: unit.no_unit,
                    model_tipe: unit.model_tipe,
                    operator: hasExcelOp ? excelOp : (rosterFallback ? rosterFallback.operator : '-'),
                    operatorSource: hasExcelOp ? 'excel' : (rosterFallback ? 'roster' : 'none'),
                    tanggalText: formatDateID(rec.date),
                    shift: sh,
                    nrp: hasExcelOp ? (rec.nrp || '-') : (rosterFallback ? rosterFallback.nrp : '-'),
                    hm_start: rec.hm_start,
                    hm_aktual: hmAktual,
                    status_note: statusNote,
                    status: devInfo.statusKey,
                    devInfo
                };
            } else {
                const shiftKey = `${uKey}::${activeDateIso}::${sh}`;
                const statusNote = getLocalHmStatusNote(shiftKey);
                const devInfo = computeHmDeviationInfo(null, null, statusNote);
                rowObj = {
                    recordKey: shiftKey,
                    unit: unit.no_unit,
                    model_tipe: unit.model_tipe,
                    operator: rosterFallback ? rosterFallback.operator : '-',
                    operatorSource: rosterFallback ? 'roster' : 'none',
                    tanggalText: activeDateLabel,
                    shift: sh,
                    nrp: rosterFallback ? rosterFallback.nrp : '-',
                    hm_start: null,
                    hm_aktual: null,
                    status_note: statusNote,
                    status: devInfo.statusKey,
                    devInfo
                };
            }
            if (query) {
                const shiftText = sh === 'D' ? 'shift 1' : 'shift 2';
                const hay = `${rowObj.unit} ${rowObj.model_tipe} ${rowObj.operator} ${rowObj.tanggalText} ${sh} ${shiftText} ${rowObj.nrp} ${rowObj.status}`.toLowerCase();
                if (!hay.includes(query)) return;
            }
            rows.push(rowObj);
        });
    });

    renderHmDailyReportPanel(rows, activeDateIso);
}

function renderHmDailyReportPanel(hmRows, activeDateIso) {
    ensureHmDailyReportSidePanel();
    const titleEl = document.getElementById('hm-report-title');
    const tbodyEl = document.getElementById('hm-report-tbody');
    const metaEl = document.getElementById('hm-report-meta-label');
    const totalBadge = document.getElementById('hm-report-total-badge');
    const toggleBadge = document.getElementById('hm-report-toggle-badge');
    const handleBadge = document.getElementById('hm-report-handle-badge');
    if (!tbodyEl) return;

    const dateUpper = formatUaReportDateID(activeDateIso, true);
    const dateTitle = formatUaReportDateID(activeDateIso, false);
    if (titleEl) {
        const headingText = hmReportStatusFilter === 'bd_service'
            ? 'UNIT BREAKDOWN &amp; SERVICE'
            : 'BELUM CEKIN &amp; FOTO HM UNIT';
        titleEl.innerHTML = `<span class="block leading-tight">${headingText}</span><span class="block leading-tight mt-0.5">${escapeHtml(dateUpper)}</span>`;
    }

    const catFilter = document.getElementById('hm-unit-category-filter')?.value || 'all';
    const shiftFilter = document.getElementById('hm-unit-shift-filter')?.value || 'all';
    const scopeParts = [dateTitle];
    if (catFilter === 'lt_wt') scopeParts.push('LT & WT');
    else if (catFilter === 'lifting') scopeParts.push('Lifting');
    if (shiftFilter === 'D') scopeParts.push('Shift 1');
    else if (shiftFilter === 'N') scopeParts.push('Shift 2');

    const classifyIssue = (r) => {
        const note = normalizeHmStatusNote(r.status_note || r.devInfo?.statusNote || getLocalHmStatusNote(r.recordKey));
        if (note === 'BREAKDOWN') return { kind: 'bd_service', rank: 4, label: 'Breakdown', cls: 'hm-rep-st-bd', isBdSvc: true };
        if (note === 'SERVICE') return { kind: 'bd_service', rank: 5, label: 'Service', cls: 'hm-rep-st-svc', isBdSvc: true };

        const hasSs6 = r.hm_start !== null && r.hm_start !== undefined && r.hm_start !== '' && !isNaN(Number(r.hm_start));
        const hasAktual = r.hm_aktual !== null && r.hm_aktual !== undefined && r.hm_aktual !== '' && !isNaN(Number(r.hm_aktual));
        if (!hasSs6 && !hasAktual) return { kind: 'no_checkin_photo', rank: 1, label: 'Tidak Cekin & Foto', cls: 'hm-rep-st-both', isBdSvc: false };
        if (!hasSs6 && hasAktual) return { kind: 'no_checkin', rank: 2, label: 'Belum Cekin', cls: 'hm-rep-st-checkin', isBdSvc: false };
        if (hasSs6 && !hasAktual) return { kind: 'no_photo', rank: 3, label: 'Belum Foto HM', cls: 'hm-rep-st-photo', isBdSvc: false };
        return null;
    };

    const allIssues = [];
    const allBdSvc = [];
    let cntBoth = 0;
    let cntCheckin = 0;
    let cntPhoto = 0;
    (Array.isArray(hmRows) ? hmRows : []).forEach(r => {
        const meta = classifyIssue(r);
        if (!meta) return;
        if (meta.isBdSvc) {
            allBdSvc.push({ ...r, issueMeta: meta });
            return;
        }
        if (meta.kind === 'no_checkin_photo') cntBoth++;
        else if (meta.kind === 'no_checkin') cntCheckin++;
        else if (meta.kind === 'no_photo') cntPhoto++;
        allIssues.push({ ...r, issueMeta: meta });
    });

    const sortByUnitShift = (a, b) => {
        if (a.issueMeta.rank !== b.issueMeta.rank) return a.issueMeta.rank - b.issueMeta.rank;
        const unitCmp = String(a.unit || '').localeCompare(String(b.unit || ''), 'en', { numeric: true, sensitivity: 'base' });
        if (unitCmp !== 0) return unitCmp;
        return String(a.shift || '').localeCompare(String(b.shift || ''));
    };
    allIssues.sort(sortByUnitShift);
    allBdSvc.sort(sortByUnitShift);

    const totalCount = allIssues.length;
    [totalBadge, toggleBadge, handleBadge].forEach(el => {
        if (el) el.textContent = String(totalCount);
    });
    if (handleBadge) {
        handleBadge.classList.toggle('hidden', hmReportPanelOpen || totalCount <= 0);
    }
    const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = String(v); };
    setTxt('hm-rep-cnt-all', totalCount);
    setTxt('hm-rep-cnt-both', cntBoth);
    setTxt('hm-rep-cnt-checkin', cntCheckin);
    setTxt('hm-rep-cnt-photo', cntPhoto);
    setTxt('hm-rep-cnt-bdsvc', allBdSvc.length);

    const filterBar = document.getElementById('hm-report-filter-bar');
    if (filterBar) {
        filterBar.querySelectorAll('button[data-hm-rep-filter]').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.hmRepFilter === hmReportStatusFilter);
        });
    }

    const filteredIssues = hmReportStatusFilter === 'bd_service'
        ? allBdSvc
        : (hmReportStatusFilter === 'all'
            ? allIssues
            : allIssues.filter(x => x.issueMeta.kind === hmReportStatusFilter));

    if (metaEl) {
        const unitSuffix = hmReportStatusFilter === 'bd_service' ? 'unit' : 'temuan';
        metaEl.textContent = `${scopeParts.join(' · ')} · ${filteredIssues.length} ${unitSuffix}`;
    }

    if (filteredIssues.length === 0) {
        const emptyMsg = hmReportStatusFilter === 'bd_service'
            ? 'Tidak ada unit berstatus Breakdown atau Service.'
            : (totalCount === 0 ? 'Semua unit sudah cekin dan mengirim foto HM.' : 'Tidak ada unit pada kategori filter ini.');
        tbodyEl.innerHTML = `
            <tr>
                <td colspan="5" class="hm-report-empty-cell">${emptyMsg}</td>
            </tr>
        `;
        return;
    }

    tbodyEl.innerHTML = filteredIssues.map((r, idx) => {
        const shiftLabel = r.shift === 'D' ? 'S1' : (r.shift === 'N' ? 'S2' : '-');
        const shiftCls = r.shift === 'D' ? 'hm-rep-sh-1' : (r.shift === 'N' ? 'hm-rep-sh-2' : '');
        const opText = String(r.operator || '-').trim() || '-';
        const nrpText = (r.nrp && r.nrp !== '-' && opText !== r.nrp) ? escapeHtml(r.nrp) : '';
        const srcBadge = r.operatorSource === 'roster' ? '<span class="hm-rep-op-src">Roster</span>' : '';
        const subMeta = (nrpText || srcBadge)
            ? `<div class="hm-rep-op-sub">${nrpText}${nrpText && srcBadge ? ' · ' : ''}${srcBadge}</div>`
            : '';

        return `
            <tr>
                <td class="hm-td-no">${idx + 1}</td>
                <td class="hm-td-unit">${escapeHtml(r.unit)}</td>
                <td class="hm-td-op">
                    <div class="hm-rep-op-name">${escapeHtml(opText)}</div>
                    ${subMeta}
                </td>
                <td class="hm-td-sh"><span class="hm-rep-sh-pill ${shiftCls}">${shiftLabel}</span></td>
                <td class="hm-td-st"><span class="hm-rep-st-pill ${r.issueMeta.cls}">${r.issueMeta.label}</span></td>
            </tr>
        `;
    }).join('');
}

/* =====================================================================
 * LAYAR KANAN REPORT UA UNIT (SEPERTI PANEL KANAN ROSTER)
 * - Format tabel Harian (Shift 1, Shift 2, Target, Dev) + Weekly (ACV, Target, Dev)
 * - Judul dinamis sesuai filter unit & tanggal (Lifting / LT & WT / UNIT SE)
 * - Warna & desain adaptif mengikuti 6 tema PANTAU SE
 * ===================================================================== */
let uaReportPanelOpen = true;
const uaReportSwipeState = { active: false, startX: 0, moved: false, suppressClick: false };

function formatUaReportDateID(isoDate, upperCase = false) {
    const clean = String(isoDate || '').trim();
    const m = clean.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) {
        const fallback = typeof formatDateID === 'function' ? formatDateID(clean) : clean;
        return upperCase ? String(fallback || '-').toUpperCase() : String(fallback || '-');
    }
    const day = m[3];
    const monthIdx = Math.max(0, Math.min(11, parseInt(m[2], 10) - 1));
    const year = m[1];
    const monthNames = (typeof MONTH_NAMES_ID !== 'undefined' && Array.isArray(MONTH_NAMES_ID))
        ? MONTH_NAMES_ID
        : ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
    const text = `${day} ${monthNames[monthIdx] || m[2]} ${year}`;
    return upperCase ? text.toUpperCase() : text;
}

function formatUaReportNum(val) {
    if (val === null || val === undefined || !Number.isFinite(Number(val))) return '-';
    const rounded = Number(Number(val).toFixed(2));
    return Object.is(rounded, -0) ? '0' : String(rounded);
}

function getUaReportUnitGroupMeta(noUnit, modelTipe = '') {
    const u = normalizeUnitKey(noUnit);
    const m = String(modelTipe || '').trim().toUpperCase();
    if (/^GR/.test(u)) return { rank: 7, grpClass: 'ua-grp-none', isNoTarget: true };
    if (/^LB/.test(u) || m.includes('LOWBOY')) return { rank: 8, grpClass: 'ua-grp-none', isNoTarget: true };
    if (/^MC/.test(u) || m.includes('MOBILE CRANE')) return { rank: 9, grpClass: 'ua-grp-none', isNoTarget: true };
    if (/^CT/.test(u) || m.includes('CRANE TRUCK')) return { rank: 1, grpClass: 'ua-grp-1', isNoTarget: false };
    if (/^TH/.test(u) || m.includes('TELEHANDLER')) return { rank: 2, grpClass: 'ua-grp-2', isNoTarget: false };
    if (/^FL/.test(u) || m.includes('FORKLIFT')) return { rank: 3, grpClass: 'ua-grp-3', isNoTarget: false };
    if (/^LT/.test(u) || m.includes('LUBE TRUCK')) return { rank: 4, grpClass: 'ua-grp-1', isNoTarget: false };
    if (/^WT/.test(u) || m.includes('WATER TRUCK')) return { rank: 5, grpClass: 'ua-grp-2', isNoTarget: false };
    return { rank: 6, grpClass: 'ua-grp-3', isNoTarget: false };
}

function ensureUaReportSidePanel() {
    if (typeof document === 'undefined') return null;

    // 1. Pastikan tombol toggle Report UA tersedia di bar header HM & UA (langsung terlihat 1-tap di Desktop & HP saat tab UA Unit aktif)
    let toggleBtn = document.getElementById('btn-toggle-ua-report');
    if (!toggleBtn) {
        const countEl = document.getElementById('hmua-unit-count');
        const uploadBtn = document.getElementById('btn-hmua-open-upload');
        const host = countEl?.parentNode || uploadBtn?.parentNode;
        if (host) {
            const isUaActive = typeof activeHmUaSubView !== 'undefined' && activeHmUaSubView === 'ua';
            toggleBtn = document.createElement('button');
            toggleBtn.type = 'button';
            toggleBtn.id = 'btn-toggle-ua-report';
            toggleBtn.setAttribute('onclick', 'toggleUaReportPanel()');
            toggleBtn.title = 'Tampilkan / Sembunyikan Layar Report UA Unit';
            toggleBtn.className = `${isUaActive ? 'inline-flex' : 'hidden'} items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-teal-200 bg-teal-50 hover:bg-teal-100 text-teal-800 text-xs font-semibold transition-colors`;
            toggleBtn.innerHTML = `
                <i class="fa-solid fa-table-columns"></i>
                <span>Report UA</span>
                <span id="ua-report-toggle-badge" class="px-1.5 py-0.2 rounded-full bg-teal-600 text-white text-[9.5px] font-bold">0</span>
            `;
            host.appendChild(toggleBtn);
        }
    }

    // 2. Ubah #hmua-view-ua menjadi split container kiri (tabel UA Unit) + kanan (drawer Report UA) seperti Roster
    const uaWrap = document.getElementById('hmua-view-ua');
    if (!uaWrap) return null;

    let drawerWrap = document.getElementById('ua-report-drawer-wrap');
    if (!drawerWrap) {
        const isHiddenNow = uaWrap.classList.contains('hidden');
        uaWrap.className = `${isHiddenNow ? 'hidden' : 'flex'} flex-1 flex-col xl:flex-row gap-3 min-h-0`;

        const leftCard = document.createElement('div');
        leftCard.id = 'ua-unit-table-card';
        leftCard.className = 'flex-1 min-w-0 flex flex-col bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden';
        while (uaWrap.firstChild) {
            leftCard.appendChild(uaWrap.firstChild);
        }
        uaWrap.appendChild(leftCard);

        drawerWrap = document.createElement('div');
        drawerWrap.id = 'ua-report-drawer-wrap';
        drawerWrap.className = 'pantau-side-report-wrap pantau-ua-report-wrap relative xl:sticky xl:top-[58px] xl:self-start shrink-0 flex flex-col xl:flex-row items-stretch max-h-[84vh] xl:max-h-[calc(100vh-110px)]';
        drawerWrap.innerHTML = `
            <button type="button" id="ua-report-slide-handle"
                onmousedown="handleUaReportSlideStart(event)"
                ontouchstart="handleUaReportSlideStart(event)"
                onclick="handleUaReportSlideClick(event)"
                title="Klik atau geser ke kanan untuk menutup / ke kiri untuk membuka Layar Report UA Unit"
                class="pantau-side-report-handle hidden xl:flex flex-col items-center justify-center gap-1.5 self-center -mr-px z-10 w-6 py-4 rounded-l-xl bg-white hover:bg-teal-50 border border-r-0 border-gray-200 hover:border-teal-300 shadow-sm text-gray-500 hover:text-teal-700 cursor-ew-resize transition-colors shrink-0">
                <i id="ua-report-slide-icon" class="fa-solid fa-chevron-right text-[10px] transition-transform duration-300"></i>
                <span id="ua-report-handle-badge" class="hidden px-1 py-0.5 rounded-full bg-teal-600 text-white text-[8px] font-bold leading-none">0</span>
            </button>

            <div id="ua-report-panel-clip"
                class="pantau-side-report-clip w-full xl:w-[505px] 2xl:w-[545px] max-h-[84vh] xl:max-h-[calc(100vh-110px)] opacity-100 overflow-hidden flex">
                <aside id="ua-report-panel"
                    class="pantau-side-report-panel w-full xl:w-[505px] xl:min-w-[505px] 2xl:w-[545px] 2xl:min-w-[545px] shrink-0 flex flex-col bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden max-h-[84vh] xl:max-h-[calc(100vh-110px)] translate-x-0">
                    <div onmousedown="handleUaReportSlideStart(event)"
                        ontouchstart="handleUaReportSlideStart(event)"
                        class="pantau-side-report-chrome px-3.5 py-2 border-b border-gray-100 bg-gray-50/70 flex items-center justify-between gap-2 shrink-0 select-none cursor-grab active:cursor-grabbing">
                        <div class="min-w-0">
                            <h3 class="text-xs font-bold text-gray-800 flex items-center gap-1.5">
                                <i class="fa-solid fa-chart-column text-teal-600"></i>
                                <span class="truncate">Layar Report UA Unit</span>
                            </h3>
                            <p id="ua-report-meta-label" class="text-[9.5px] text-gray-500 truncate mt-0.5">
                                Ringkasan Harian &amp; Akumulasi Week aktif
                            </p>
                        </div>
                        <div class="flex items-center gap-1.5 shrink-0">
                            <span id="ua-report-total-badge"
                                class="px-2 py-0.5 rounded-full bg-teal-100 text-teal-700 text-[10px] font-bold shrink-0">0</span>
                            <button type="button" onclick="setUaReportPanelOpen(false)"
                                title="Geser tutup ke kanan"
                                class="w-6 h-6 rounded-lg bg-white hover:bg-gray-200 border border-gray-200 text-gray-500 hover:text-gray-800 flex items-center justify-center transition-colors">
                                <i class="fa-solid fa-angles-right text-[10px]"></i>
                            </button>
                        </div>
                    </div>

                    <div class="flex-1 min-h-0 overflow-y-auto overflow-x-auto p-3">
                        <div id="ua-report-capture-card" class="ua-report-capture-card">
                            <div id="ua-report-title" class="ua-report-title">
                                REPORT UA UNIT SE -
                            </div>
                            <div class="ua-report-table-wrap">
                                <table id="table-ua-report" data-manual-pagination="true" data-no-bulk-select="1" class="ua-report-table">
                                    <thead>
                                        <tr>
                                            <th rowspan="2" class="ua-th-unit">UNIT</th>
                                            <th colspan="4" id="ua-report-date-th" class="ua-th-group">-</th>
                                            <th colspan="3" id="ua-report-week-th" class="ua-th-group">WEEK -</th>
                                        </tr>
                                        <tr>
                                            <th class="ua-th-sub">SHIFT 1</th>
                                            <th class="ua-th-sub">SHIFT 2</th>
                                            <th class="ua-th-sub">TARGET</th>
                                            <th class="ua-th-sub">DEV</th>
                                            <th class="ua-th-sub">ACV</th>
                                            <th class="ua-th-sub">TARGET</th>
                                            <th class="ua-th-sub">DEV</th>
                                        </tr>
                                    </thead>
                                    <tbody id="ua-report-tbody"></tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                </aside>
            </div>
        `;
        uaWrap.appendChild(drawerWrap);
        setUaReportPanelOpen(uaReportPanelOpen);
    }

    return drawerWrap;
}

function setUaReportPanelOpen(isOpen) {
    uaReportPanelOpen = Boolean(isOpen);
    const wrap = document.getElementById('ua-report-drawer-wrap');
    const icon = document.getElementById('ua-report-slide-icon');
    const handle = document.getElementById('ua-report-slide-handle');
    const handleBadge = document.getElementById('ua-report-handle-badge');
    const toggleBtn = document.getElementById('btn-toggle-ua-report');

    if (wrap) wrap.classList.toggle('is-collapsed', !uaReportPanelOpen);
    if (icon) icon.classList.toggle('rotate-180', !uaReportPanelOpen);
    if (handle) {
        handle.title = uaReportPanelOpen
            ? 'Klik atau geser ke kanan untuk menutup Layar Report UA Unit'
            : 'Klik atau geser ke kiri untuk membuka Layar Report UA Unit';
    }
    if (handleBadge) {
        const count = Number(handleBadge.textContent || '0') || 0;
        handleBadge.classList.toggle('hidden', uaReportPanelOpen || count <= 0);
    }
    if (toggleBtn) {
        toggleBtn.classList.toggle('ring-2', uaReportPanelOpen);
        toggleBtn.classList.toggle('ring-teal-300', uaReportPanelOpen);
    }
}

function toggleUaReportPanel() {
    ensureUaReportSidePanel();
    const isNarrow = typeof window !== 'undefined' && window.innerWidth < 1280;
    const scrollToUaWrap = (el) => {
        if (!el) return;
        const scroller = el.closest('main') || document.querySelector('#app-main-shell > main') || document.querySelector('main');
        if (scroller) {
            const sRect = scroller.getBoundingClientRect();
            const eRect = el.getBoundingClientRect();
            const targetTop = Math.max(0, scroller.scrollTop + (eRect.top - sRect.top) - 10);
            scroller.scrollTo({ top: targetTop, behavior: 'smooth' });
        }
    };
    if (isNarrow && uaReportPanelOpen) {
        const wrap = document.getElementById('ua-report-drawer-wrap');
        if (wrap) {
            const rect = wrap.getBoundingClientRect();
            if (rect.top > window.innerHeight * 0.72 || rect.bottom < 0) {
                scrollToUaWrap(wrap);
                return;
            }
        }
    }
    setUaReportPanelOpen(!uaReportPanelOpen);
    if (isNarrow && uaReportPanelOpen) {
        setTimeout(() => {
            scrollToUaWrap(document.getElementById('ua-report-drawer-wrap'));
        }, 80);
    }
}

function handleUaReportSlideStart(event) {
    if (event.target?.closest('button[onclick*="setUaReportPanelOpen"]')) return;
    const pt = event.touches ? event.touches[0] : event;
    if (!pt) return;
    uaReportSwipeState.active = true;
    uaReportSwipeState.startX = pt.clientX;
    uaReportSwipeState.moved = false;
}

function handleUaReportSlideClick(event) {
    if (uaReportSwipeState.suppressClick) {
        uaReportSwipeState.suppressClick = false;
        event.preventDefault();
        return;
    }
    toggleUaReportPanel();
}

function processUaReportSwipeMove(clientX) {
    if (!uaReportSwipeState.active) return;
    const dx = clientX - uaReportSwipeState.startX;
    if (Math.abs(dx) < 30) return;
    uaReportSwipeState.moved = true;
    uaReportSwipeState.active = false;
    uaReportSwipeState.suppressClick = true;
    setTimeout(() => { uaReportSwipeState.suppressClick = false; }, 120);
    if (dx > 0 && uaReportPanelOpen) setUaReportPanelOpen(false);
    else if (dx < 0 && !uaReportPanelOpen) setUaReportPanelOpen(true);
}

document.addEventListener('mousemove', (event) => {
    if (!uaReportSwipeState.active) return;
    if ((event.buttons & 1) === 0) { uaReportSwipeState.active = false; return; }
    processUaReportSwipeMove(event.clientX);
});
document.addEventListener('mouseup', () => { uaReportSwipeState.active = false; });
document.addEventListener('touchmove', (event) => {
    if (!uaReportSwipeState.active) return;
    const touch = event.touches && event.touches[0];
    if (touch) processUaReportSwipeMove(touch.clientX);
}, { passive: true });
document.addEventListener('touchend', () => { uaReportSwipeState.active = false; });

function renderUaReportPanel(activeDateIso, uaCatFilter, uaQuery, dayRecordsByUnit) {
    ensureUaReportSidePanel();
    const titleEl = document.getElementById('ua-report-title');
    const dateThEl = document.getElementById('ua-report-date-th');
    const weekThEl = document.getElementById('ua-report-week-th');
    const tbodyEl = document.getElementById('ua-report-tbody');
    const totalBadge = document.getElementById('ua-report-total-badge');
    const toggleBadge = document.getElementById('ua-report-toggle-badge');
    const handleBadge = document.getElementById('ua-report-handle-badge');
    const metaEl = document.getElementById('ua-report-meta-label');
    if (!tbodyEl) return;

    const dateUpper = formatUaReportDateID(activeDateIso, true);
    const dateTitle = formatUaReportDateID(activeDateIso, false);

    let unitScopeLabel = 'UNIT SE';
    if (uaCatFilter === 'lifting') unitScopeLabel = 'UNIT LIFTING';
    else if (uaCatFilter === 'lt_wt') unitScopeLabel = 'UNIT LT & WT';
    else if (uaCatFilter === 'driver_elf') unitScopeLabel = 'UNIT DRIVER ELF';

    if (titleEl) {
        titleEl.innerHTML = `<span class="block leading-tight">REPORT UA ${escapeHtml(unitScopeLabel)}</span><span class="block leading-tight mt-0.5">${escapeHtml(dateUpper)}</span>`;
    }
    if (dateThEl) {
        dateThEl.textContent = dateTitle;
    }

    // Tentukan Week (Minggu–Sabtu) untuk tanggal aktif
    const activeDt = new Date(String(activeDateIso || getTodayISO()) + 'T00:00:00');
    const activeYear = !isNaN(activeDt.getTime()) ? activeDt.getFullYear() : new Date().getFullYear();
    const allWeeks = (typeof getWeeksInYearSunSat === 'function') ? getWeeksInYearSunSat(activeYear) : [];
    const activeWeek = allWeeks.find(w => activeDt >= w.startDate && activeDt <= w.endDate) || null;
    const weekLabelUpper = activeWeek ? `WEEK ${activeWeek.weekNum}` : 'WEEK -';
    const weekDaysCount = activeWeek
        ? Math.max(1, Math.round((activeWeek.endDate.getTime() - activeWeek.startDate.getTime()) / 86400000) + 1)
        : 7;

    const toLocalIsoDate = (dtObj) => {
        if (!dtObj || isNaN(dtObj.getTime())) return '';
        const y = dtObj.getFullYear();
        const m = String(dtObj.getMonth() + 1).padStart(2, '0');
        const d = String(dtObj.getDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
    };
    const fmtShortDateId = (dtObj) => {
        if (!dtObj || isNaN(dtObj.getTime())) return '';
        const shortMonths = (typeof MONTH_SHORT_ID !== 'undefined' && Array.isArray(MONTH_SHORT_ID))
            ? MONTH_SHORT_ID
            : ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
        return `${String(dtObj.getDate()).padStart(2, '0')} ${shortMonths[dtObj.getMonth()] || ''}`;
    };

    let weekRangeDisplay = '';
    if (activeWeek) {
        const startText = fmtShortDateId(activeWeek.startDate);
        const endText = fmtShortDateId(activeWeek.endDate);
        const endYear = activeWeek.endDate.getFullYear();
        weekRangeDisplay = `(${startText} - ${endText} ${endYear})`;
    }

    if (weekThEl) {
        weekThEl.innerHTML = weekRangeDisplay
            ? `<div class="ua-week-title">${escapeHtml(weekLabelUpper)}</div><div class="ua-week-range">${escapeHtml(weekRangeDisplay)}</div>`
            : escapeHtml(weekLabelUpper);
    }

    // Agregasi penjumlahan seluruh HM Diff harian (Shift 1 + Shift 2) pada semua tanggal di rentang Week aktif
    const weeklyAcvMap = new Map();
    const hasDailyInWeek = new Set();
    if (activeWeek) {
        const startIso = toLocalIsoDate(activeWeek.startDate);
        const endIso = toLocalIsoDate(activeWeek.endDate);
        const allHmRecs = Object.values(hmUaRecordsState || {});
        for (let i = 0; i < allHmRecs.length; i++) {
            const rec = allHmRecs[i];
            if (!rec || !rec.date) continue;
            const recIso = String(rec.date).trim().slice(0, 10);
            if (!/^\d{4}-\d{2}-\d{2}$/.test(recIso)) continue;
            if (recIso < startIso || recIso > endIso) continue;

            let diffVal = null;
            if (rec.hm_diff !== null && rec.hm_diff !== undefined && rec.hm_diff !== '' && !isNaN(Number(rec.hm_diff))) {
                diffVal = Number(rec.hm_diff);
            } else if (rec.hm_stop !== null && rec.hm_stop !== undefined && rec.hm_start !== null && rec.hm_start !== undefined
                && !isNaN(Number(rec.hm_stop)) && !isNaN(Number(rec.hm_start)) && Number(rec.hm_stop) >= Number(rec.hm_start)) {
                diffVal = Number((Number(rec.hm_stop) - Number(rec.hm_start)).toFixed(2));
            }
            if (diffVal === null) continue;

            const uKey = normalizeUnitKey(rec.unit);
            if (!uKey) continue;
            hasDailyInWeek.add(uKey);
            weeklyAcvMap.set(uKey, Number(((weeklyAcvMap.get(uKey) || 0) + diffVal).toFixed(2)));
        }
        // Gunakan upload UA Weekly hanya sebagai fallback bila unit belum punya data harian di rentang Week tersebut
        const weekSuffix = `::${activeWeek.key}`;
        Object.entries(uaWeeklyUploadState || {}).forEach(([aggKey, val]) => {
            if (!val || !aggKey.endsWith(weekSuffix)) return;
            const rawUnitPart = aggKey.slice(0, aggKey.length - weekSuffix.length);
            const uKey = normalizeUnitKey(rawUnitPart);
            if (uKey && !hasDailyInWeek.has(uKey) && Number.isFinite(Number(val.total))) {
                weeklyAcvMap.set(uKey, Number(val.total));
            }
        });
    }

    const q = String(uaQuery || '').trim().toLowerCase();
    const reportRows = (Array.isArray(komisioningState) ? komisioningState : [])
        .filter(unit => isUaEligibleUnit(unit) && (uaCatFilter === 'all' || getUnitCategoryGroup(unit.no_unit, unit.model_tipe, unit.kategori_unit) === uaCatFilter))
        .filter(unit => {
            if (!q) return true;
            return `${unit.no_unit || ''} ${unit.model_tipe || ''}`.toLowerCase().includes(q);
        })
        .map(unit => {
            const uKey = normalizeUnitKey(unit.no_unit);
            const meta = getUaReportUnitGroupMeta(unit.no_unit, unit.model_tipe);
            const rawRate = (unit.hm_rate !== undefined && unit.hm_rate !== null && !isNaN(Number(unit.hm_rate)))
                ? Number(unit.hm_rate)
                : 10;
            const isNoTarget = meta.isNoTarget || !(rawRate > 0);
            const dayTarget = isNoTarget ? null : rawRate;

            const dayEntries = (dayRecordsByUnit && dayRecordsByUnit.get(uKey)) || [];
            let s1 = 0;
            let s2 = 0;
            for (let i = 0; i < dayEntries.length; i++) {
                const rec = dayEntries[i][1];
                if (!rec || rec.hm_diff === null || rec.hm_diff === undefined || isNaN(Number(rec.hm_diff))) continue;
                const val = Number(rec.hm_diff);
                if (rec.shift === 'D') s1 += val;
                else if (rec.shift === 'N') s2 += val;
            }
            s1 = Number(s1.toFixed(2));
            s2 = Number(s2.toFixed(2));
            const dayActual = Number((s1 + s2).toFixed(2));
            const dayDev = isNoTarget ? dayActual : Number((dayActual - dayTarget).toFixed(2));

            const weekAcv = Number((weeklyAcvMap.get(uKey) || 0).toFixed(2));
            const weekTarget = isNoTarget ? null : Number((dayTarget * weekDaysCount).toFixed(2));
            const weekDev = isNoTarget ? null : Number((weekAcv - weekTarget).toFixed(2));

            return {
                unit: String(unit.no_unit || uKey).trim(),
                uKey,
                rank: meta.rank,
                grpClass: meta.grpClass,
                isNoTarget,
                s1,
                s2,
                dayTarget,
                dayDev,
                weekAcv,
                weekTarget,
                weekDev
            };
        })
        .sort((a, b) => {
            if (a.rank !== b.rank) return a.rank - b.rank;
            return a.unit.localeCompare(b.unit, 'en', { numeric: true, sensitivity: 'base' });
        });

    const count = reportRows.length;
    [totalBadge, toggleBadge, handleBadge].forEach(el => {
        if (el) el.textContent = String(count);
    });
    if (handleBadge) {
        handleBadge.classList.toggle('hidden', uaReportPanelOpen || count <= 0);
    }
    if (metaEl) {
        metaEl.textContent = activeWeek
            ? `${activeWeek.fullLabel} • ${count} unit`
            : `${dateTitle} • ${count} unit`;
    }

    if (count === 0) {
        tbodyEl.innerHTML = `
            <tr>
                <td colspan="8" class="ua-report-empty-cell">Tidak ada data unit untuk ditampilkan.</td>
            </tr>
        `;
        return;
    }

    tbodyEl.innerHTML = reportRows.map(r => {
        const dayDevCls = r.isNoTarget
            ? 'ua-dev-neutral'
            : (r.dayDev < 0 ? 'ua-dev-neg' : 'ua-dev-pos');
        const weekDevCls = r.isNoTarget
            ? 'ua-dev-pos'
            : (r.weekDev < 0 ? 'ua-dev-neg' : 'ua-dev-pos');
        const dayTargetText = r.isNoTarget ? '-' : formatUaReportNum(r.dayTarget);
        const dayDevText = formatUaReportNum(r.dayDev);
        const weekTargetText = r.isNoTarget ? '-' : formatUaReportNum(r.weekTarget);
        const weekDevText = r.isNoTarget ? '-' : formatUaReportNum(r.weekDev);

        return `
            <tr>
                <td class="ua-td-unit ${r.grpClass}">${escapeHtml(r.unit)}</td>
                <td class="ua-td-num">${formatUaReportNum(r.s1)}</td>
                <td class="ua-td-num">${formatUaReportNum(r.s2)}</td>
                <td class="ua-td-num">${dayTargetText}</td>
                <td class="ua-td-num ${dayDevCls}">${dayDevText}</td>
                <td class="ua-td-num ua-td-wk-start">${formatUaReportNum(r.weekAcv)}</td>
                <td class="ua-td-num">${weekTargetText}</td>
                <td class="ua-td-num ${weekDevCls}">${weekDevText}</td>
            </tr>
        `;
    }).join('');
}

function toggleUaMtdSort(column) {
    if (uaMtdSortState.column !== column) uaMtdSortState = { column, direction: 'desc' };
    else if (uaMtdSortState.direction === 'desc') uaMtdSortState.direction = 'asc';
    else uaMtdSortState = { column: null, direction: 'none' };
    renderUaMtdTable();
}

function renderUaMtdTable() {
    seedInitialHmUaData();
    const thead = document.getElementById('ua-mtd-thead');
    const tbody = document.getElementById('ua-mtd-tbody');
    const periodEl = document.getElementById('ua-mtd-period-label');
    if (!thead || !tbody) return;

    const query = (document.getElementById('ua-mtd-search')?.value || '').trim().toLowerCase();
    const monthIdx = parseInt(document.getElementById('ua-mtd-month')?.value ?? '10', 10);
    const year = parseInt(document.getElementById('ua-mtd-year')?.value || '2026', 10);
    const categoryFilter = document.getElementById('ua-mtd-category-filter')?.value || 'all';

    const daysInMonth = new Date(year, monthIdx + 1, 0).getDate();
    const todayObj = new Date(getTodayISO() + 'T00:00:00');
    let mtdDays = daysInMonth;
    if (year === todayObj.getFullYear() && monthIdx === todayObj.getMonth()) {
        mtdDays = Math.min(daysInMonth, todayObj.getDate());
    } else if (year > todayObj.getFullYear() || (year === todayObj.getFullYear() && monthIdx > todayObj.getMonth())) {
        mtdDays = 0;
    }

    if (periodEl) {
        const mShort = MONTH_SHORT_ID[monthIdx] || '';
        periodEl.textContent = mtdDays > 0
            ? `MTD: 1–${mtdDays} ${mShort} ${year} (${mtdDays} hari)`
            : `${MONTH_NAMES_ID[monthIdx] || ''} ${year} (Belum berjalan)`;
    }

    const getIconCls = (col) => {
        if (uaMtdSortState.column === col && uaMtdSortState.direction === 'desc') return 'fa-sort-down text-teal-600';
        if (uaMtdSortState.column === col && uaMtdSortState.direction === 'asc') return 'fa-sort-up text-teal-600';
        return 'fa-sort text-gray-300';
    };
    const sortTh = (col, label, align = 'left') => `
                <th onclick="toggleUaMtdSort('${col}')" class="py-3 px-4 font-normal cursor-pointer select-none hover:bg-gray-100/80 transition-colors whitespace-nowrap ${align === 'right' ? 'text-right' : (align === 'center' ? 'text-center' : '')}">
                    <div class="flex items-center ${align === 'center' ? 'justify-center' : 'justify-between'} gap-2"><span>${label}</span><i class="fa-solid ${getIconCls(col)} text-[9px]"></i></div>
                </th>
            `;

    thead.innerHTML = `
                <tr class="bg-gray-50/80 border-b border-gray-100 text-[10px] font-normal text-gray-600">
                    ${sortTh('unit', 'Unit')}
                    ${sortTh('model_tipe', 'Model / Tipe')}
                    ${sortTh('days_ops', 'Hari Operasi', 'center')}
                    ${sortTh('actual_mtd', 'Aktual HM (MTD)')}
                    ${sortTh('target_mtd', 'Target HM (MTD)')}
                    ${sortTh('deviasi', 'Deviasi (MTD)')}
                    ${sortTh('ach_pct', 'Capaian UA (%)')}
                </tr>
            `;

    const ymKey = `${year}-${monthIdx}`;
    let maxUploadedDaysInMonth = 0;
    Object.entries(uaMtdUploadState || {}).forEach(([k, v]) => {
        if (k.endsWith(`::${ymKey}`) && v && Number(v.days) > maxUploadedDaysInMonth) {
            maxUploadedDaysInMonth = Number(v.days);
        }
    });

    let rows = komisioningState
        .filter(unit => {
            if (!isUaEligibleUnit(unit)) return false;
            if (categoryFilter !== 'all' && getUnitCategoryGroup(unit.no_unit, unit.model_tipe, unit.kategori_unit) !== categoryFilter) {
                return false;
            }
            if (!query) return true;
            return `${unit.no_unit} ${unit.model_tipe || ''}`.toLowerCase().includes(query);
        })
        .map(unit => {
            const uKey = normalizeUnitKey(unit.no_unit);
            const dailyTarget = (unit.hm_rate !== undefined && unit.hm_rate !== null && !isNaN(Number(unit.hm_rate)))
                ? Number(unit.hm_rate)
                : 10.0;

            const overrideRec = uaMtdUploadState[`${uKey}::${ymKey}`];
            let actualMtd = 0;
            let opsDays = 0;
            let shiftCount = 0;
            let hasData = false;

            if (overrideRec) {
                actualMtd = Number(overrideRec.total || 0);
                opsDays = Number(overrideRec.days || 0);
                shiftCount = Number(overrideRec.shifts || 0);
                hasData = true;
            } else {
                const uniqueDays = new Set();
                Object.values(hmUaRecordsState).forEach(rec => {
                    if (normalizeUnitKey(rec.unit) !== uKey || !rec.date) return;
                    if (rec.hm_diff === null || rec.hm_diff === undefined || isNaN(Number(rec.hm_diff))) return;
                    const d = new Date(rec.date + 'T00:00:00');
                    if (isNaN(d.getTime())) return;
                    if (d.getFullYear() !== year || d.getMonth() !== monthIdx) return;
                    if (mtdDays > 0 && d.getDate() > mtdDays) return;
                    actualMtd += Number(rec.hm_diff);
                    uniqueDays.add(d.getDate());
                    shiftCount += 1;
                    hasData = true;
                });
                opsDays = uniqueDays.size;
            }

            // Target MTD = target harian x total hari hasil upload (mis. 5 hari x 10 jam = 50 jam)
            const effectiveTargetDays = (overrideRec && opsDays > 0)
                ? opsDays
                : (maxUploadedDaysInMonth > 0 ? maxUploadedDaysInMonth : (opsDays > 0 ? opsDays : mtdDays));
            const targetMtd = Number((dailyTarget * effectiveTargetDays).toFixed(2));

            actualMtd = Number(actualMtd.toFixed(2));
            const deviasi = hasData && targetMtd > 0 ? Number((actualMtd - targetMtd).toFixed(2)) : null;
            const achPct = hasData && targetMtd > 0 ? Number(((actualMtd / targetMtd) * 100).toFixed(1)) : null;

            return {
                unit: unit.no_unit,
                model_tipe: unit.model_tipe || '-',
                daily_target: dailyTarget,
                days_ops: opsDays,
                shifts: shiftCount,
                actual_mtd: hasData ? actualMtd : null,
                target_mtd: targetMtd,
                deviasi,
                ach_pct: achPct
            };
        });

    if (uaMtdSortState.column && uaMtdSortState.direction !== 'none') {
        const col = uaMtdSortState.column;
        const dir = uaMtdSortState.direction === 'asc' ? 1 : -1;
        rows.sort((a, b) => {
            if (['days_ops', 'actual_mtd', 'target_mtd', 'deviasi', 'ach_pct'].includes(col)) {
                return ((a[col] ?? -999999) - (b[col] ?? -999999)) * dir;
            }
            return String(a[col] || '').toLowerCase().localeCompare(String(b[col] || ''), 'id') * dir;
        });
    }

    if (rows.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" class="py-10 text-center text-xs text-gray-400">Tidak ada data UA MTD yang cocok.</td></tr>';
        return;
    }

    tbody.innerHTML = rows.map(r => {
        const actualHtml = r.actual_mtd !== null
            ? `<span class="font-mono font-bold text-teal-700">${r.actual_mtd.toFixed(2)} Jam</span>`
            : '<span class="font-mono text-gray-400">-</span>';

        let devHtml = '<span class="font-mono text-gray-400">-</span>';
        if (r.deviasi !== null) {
            const isOk = r.deviasi >= 0;
            const sign = r.deviasi > 0 ? '+' : '';
            devHtml = `<span class="inline-flex items-center px-2.5 py-0.5 rounded-full font-mono font-semibold ${isOk ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}">${sign}${r.deviasi.toFixed(2)} Jam</span>`;
        }

        let achHtml = '<span class="font-mono text-gray-400">-</span>';
        if (r.ach_pct !== null) {
            const pctColor = r.ach_pct >= 100 ? 'text-emerald-700' : (r.ach_pct >= 85 ? 'text-amber-700' : 'text-red-600');
            const barColor = r.ach_pct >= 100 ? 'bg-emerald-500' : (r.ach_pct >= 85 ? 'bg-amber-500' : 'bg-red-500');
            const barW = Math.max(0, Math.min(100, r.ach_pct));
            achHtml = `
                        <div class="flex items-center gap-2 min-w-[110px]">
                            <span class="font-mono font-bold ${pctColor} w-11">${r.ach_pct.toFixed(1)}%</span>
                            <div class="flex-1 h-1.5 rounded-full bg-gray-100 overflow-hidden">
                                <div class="h-full rounded-full ${barColor}" style="width:${barW}%"></div>
                            </div>
                        </div>
                    `;
        }

        const opsLabel = r.actual_mtd !== null
            ? `<span class="font-mono font-semibold text-gray-800">${r.days_ops} hr</span><span class="text-[8.5px] text-gray-400 block">${r.shifts} shift</span>`
            : '<span class="text-gray-400">-</span>';

        return `
                    <tr class="bg-white even:bg-gray-50/60 hover:bg-teal-50/30 transition-colors">
                        <td class="py-3 px-4 font-mono font-semibold text-gray-800 whitespace-nowrap">${escapeHtml(r.unit)}</td>
                        <td class="py-3 px-4 text-gray-600 whitespace-nowrap">${escapeHtml(r.model_tipe)}</td>
                        <td class="py-3 px-4 text-center whitespace-nowrap">${opsLabel}</td>
                        <td class="py-3 px-4 whitespace-nowrap">${actualHtml}</td>
                        <td class="py-3 px-4 whitespace-nowrap">
                            <span class="font-mono text-gray-700">${r.target_mtd.toFixed(2)} Jam</span>
                            <span class="text-[8.5px] text-gray-400 block">${r.daily_target.toFixed(2)} Jam/hr</span>
                        </td>
                        <td class="py-3 px-4 whitespace-nowrap">${devHtml}</td>
                        <td class="py-3 px-4 whitespace-nowrap">${achHtml}</td>
                    </tr>
                `;
    }).join('');
}

function toggleUaWeeklySort(column) {
    if (uaWeeklySortState.column !== column) uaWeeklySortState = { column, direction: 'desc' };
    else if (uaWeeklySortState.direction === 'desc') uaWeeklySortState.direction = 'asc';
    else uaWeeklySortState = { column: null, direction: 'none' };
    renderUaWeeklyTable();
}
function renderUaWeeklyTable() {
    seedInitialHmUaData();
    const thead = document.getElementById('ua-weekly-thead');
    const tbody = document.getElementById('ua-weekly-tbody');
    if (!thead || !tbody) return;

    const query = (document.getElementById('ua-weekly-search')?.value || '').trim().toLowerCase();
    const monthFilter = document.getElementById('ua-weekly-month')?.value ?? '10';
    const year = parseInt(document.getElementById('ua-weekly-year')?.value || '2026', 10);
    const categoryFilter = document.getElementById('ua-weekly-category-filter')?.value || 'all';

    const allWeeks = getWeeksInYearSunSat(year);
    const weeks = monthFilter === 'all'
        ? allWeeks
        : allWeeks.filter(w => w.months.includes(parseInt(monthFilter, 10)));

    // Pure dari hasil Upload Excel UA Weekly (uaWeeklyUploadState), bukan dari inputan manual / HM aktual harian
    const weeklyMap = {};
    Object.entries(uaWeeklyUploadState || {}).forEach(([aggKey, val]) => {
        if (val && aggKey.includes(`::${year}-W`)) {
            const sepIdx = aggKey.indexOf('::');
            const normKey = sepIdx > 0 ? `${normalizeUnitKey(aggKey.slice(0, sepIdx))}${aggKey.slice(sepIdx)}` : aggKey;
            weeklyMap[normKey] = { total: Number(val.total || 0), count: Number(val.count || 1) };
        }
    });

    const getIconCls = (col) => {
        if (uaWeeklySortState.column === col && uaWeeklySortState.direction === 'desc') return 'fa-sort-down text-teal-600';
        if (uaWeeklySortState.column === col && uaWeeklySortState.direction === 'asc') return 'fa-sort-up text-teal-600';
        return 'fa-sort text-gray-300';
    };

    thead.innerHTML = `
                <tr class="bg-gray-50 text-[10px] font-normal text-gray-600">
                    <th onclick="toggleUaWeeklySort('unit')" class="py-3 px-3 font-normal cursor-pointer select-none hover:bg-gray-100 transition-colors whitespace-nowrap sticky left-0 bg-gray-50 z-20 w-[120px] min-w-[120px] max-w-[120px] border-b border-r border-gray-200/70">
                        <div class="flex items-center justify-between gap-2"><span>Unit</span><i class="fa-solid ${getIconCls('unit')} text-[9px]"></i></div>
                    </th>
                    <th onclick="toggleUaWeeklySort('model_tipe')" class="py-3 px-3 font-normal cursor-pointer select-none hover:bg-gray-100 transition-colors whitespace-nowrap sm:sticky sm:left-[120px] bg-gray-50 z-20 w-[190px] min-w-[190px] max-w-[190px] border-b border-r border-gray-200 shadow-[4px_0_8px_-4px_rgba(0,0,0,0.08)]">
                        <div class="flex items-center justify-between gap-2"><span>Model / Tipe</span><i class="fa-solid ${getIconCls('model_tipe')} text-[9px]"></i></div>
                    </th>
                    ${weeks.map(w => `
                        <th onclick="toggleUaWeeklySort('${w.key}')" class="py-2.5 px-3 text-center font-normal cursor-pointer select-none hover:bg-gray-100 whitespace-nowrap bg-gray-50 border-b border-gray-100">
                            <div class="flex items-center justify-center gap-1"><span>${w.label}</span><i class="fa-solid ${getIconCls(w.key)} text-[8px]"></i></div>
                            <div class="text-[8px] text-gray-400 mt-0.5">${w.shortRange}</div>
                        </th>
                    `).join('')}
                </tr>
            `;

    let rows = komisioningState.filter(unit => {
        if (!isUaEligibleUnit(unit)) return false;
        if (categoryFilter !== 'all' && getUnitCategoryGroup(unit.no_unit, unit.model_tipe, unit.kategori_unit) !== categoryFilter) {
            return false;
        }
        if (!query) return true;
        return `${unit.no_unit} ${unit.model_tipe}`.toLowerCase().includes(query);
    });

    if (uaWeeklySortState.column && uaWeeklySortState.direction !== 'none') {
        const col = uaWeeklySortState.column;
        const dir = uaWeeklySortState.direction === 'asc' ? 1 : -1;
        rows = [...rows].sort((a, b) => {
            if (col === 'unit') return String(a.no_unit || '').localeCompare(String(b.no_unit || ''), 'id') * dir;
            if (col === 'model_tipe') return String(a.model_tipe || '').localeCompare(String(b.model_tipe || ''), 'id') * dir;
            const vA = weeklyMap[`${normalizeUnitKey(a.no_unit)}::${col}`]?.total ?? -1;
            const vB = weeklyMap[`${normalizeUnitKey(b.no_unit)}::${col}`]?.total ?? -1;
            return (vA - vB) * dir;
        });
    }

    if (rows.length === 0) {
        tbody.innerHTML = `<tr><td colspan="${weeks.length + 2}" class="py-10 text-center text-xs text-gray-400">Tidak ada data UA Weekly yang cocok.</td></tr>`;
        return;
    }

    tbody.innerHTML = rows.map((unit, idx) => {
        const rowBg = idx % 2 === 1 ? 'bg-gray-50' : 'bg-white';
        const uKey = normalizeUnitKey(unit.no_unit);
        return `
                    <tr class="group ${rowBg} hover:bg-teal-50 transition-colors">
                        <td class="py-3 px-3 font-mono text-gray-800 whitespace-nowrap sticky left-0 z-10 ${rowBg} group-hover:bg-teal-50 w-[120px] min-w-[120px] max-w-[120px] border-b border-r border-gray-100 transition-colors">
                            ${escapeHtml(unit.no_unit)}
                        </td>
                        <td class="py-3 px-3 text-gray-600 whitespace-nowrap sm:sticky sm:left-[120px] z-10 ${rowBg} group-hover:bg-teal-50 w-[190px] min-w-[190px] max-w-[190px] border-b border-r border-gray-200/80 shadow-[4px_0_8px_-4px_rgba(0,0,0,0.06)] transition-colors truncate">
                            ${escapeHtml(unit.model_tipe || '-')}
                        </td>
                        ${weeks.map(w => {
            const agg = weeklyMap[`${uKey}::${w.key}`];
            if (!agg) return `<td class="py-3 px-3 text-center text-gray-300 border-b border-gray-100 whitespace-nowrap">-</td>`;
            return `
                                <td class="py-3 px-3 text-center border-b border-gray-100 whitespace-nowrap">
                                    <span class="font-mono font-semibold ${agg.total > 0 ? 'text-teal-700' : 'text-amber-600'}">${agg.total.toFixed(2)} Jam</span>
                                    <div class="text-[8px] text-gray-400 mt-0.5">${agg.count} shift</div>
                                </td>
                            `;
        }).join('')}
                    </tr>
                `;
    }).join('');
}

function getHmUaUploadMode() {
    return document.getElementById('hmua-upload-mode')?.value || 'hm';
}

function populateHmUaUploadWeekOptions(preferredWeekKey = '') {
    const monthVal = parseInt(document.getElementById('hmua-upload-month')?.value || '10', 10);
    const yearVal = parseInt(document.getElementById('hmua-upload-year')?.value || '2026', 10);
    const weekSel = document.getElementById('hmua-upload-week');
    if (!weekSel) return;

    const weeks = getWeeksInYearSunSat(yearVal).filter(w => w.months.includes(monthVal));
    const targetWeek = typeof getPreviousCalendarWeekInfo === 'function' ? getPreviousCalendarWeekInfo() : getCurrentCalendarWeekInfo();
    const prevVal = weekSel.value;

    weekSel.innerHTML = weeks.map(w => `<option value="${w.key}">${w.label} (${w.shortRange})</option>`).join('');
    if (preferredWeekKey && weeks.some(w => w.key === preferredWeekKey)) {
        weekSel.value = preferredWeekKey;
    } else if (targetWeek && weeks.some(w => w.key === targetWeek.key)) {
        weekSel.value = targetWeek.key;
    } else if (weeks.some(w => w.key === prevVal)) {
        weekSel.value = prevVal;
    } else if (weeks.length) {
        weekSel.value = weeks[weeks.length - 1].key;
    }
    renderHmUaUploadPreview();
}

function toggleHmUaUploadTargetFields() {
    const mode = getHmUaUploadMode();
    const isWeekly = mode === 'ua-weekly';
    const isMtd = mode === 'ua-mtd';
    const periodRow = document.getElementById('hmua-upload-period-row');
    if (periodRow) {
        periodRow.classList.toggle('hidden', !(isWeekly || isMtd));
        periodRow.classList.toggle('grid', isWeekly || isMtd);
        periodRow.classList.toggle('grid-cols-3', isWeekly);
        periodRow.classList.toggle('grid-cols-2', isMtd);
    }
    const weekWrap = document.getElementById('hmua-upload-week-wrap');
    if (weekWrap) weekWrap.classList.toggle('hidden', !isWeekly);
    ['hmua-upload-month-wrap', 'hmua-upload-year-wrap'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.classList.toggle('hidden', !(isWeekly || isMtd));
    });

    const titleEl = document.getElementById('hmua-upload-preview-title');
    const modalTitleEl = document.getElementById('modal-hmua-upload-title');
    const btnTextEl = document.getElementById('btn-apply-hmua-upload-text');
    const descEl = document.getElementById('hmua-upload-template-desc');
    const modeLabel = getHmUaModeLabel(mode);
    if (modalTitleEl) modalTitleEl.textContent = `Upload ${modeLabel}`;
    if (titleEl) titleEl.textContent = `Pratinjau Data ${modeLabel}`;
    if (btnTextEl) btnTextEl.textContent = `Update Data ${modeLabel}`;
    if (descEl) {
        if (mode === 'hm') {
            descEl.textContent = 'Mengambil kolom: Tanggal, Shift, Unit, Nama Karyawan, dan HM Start dari format HM 12 kolom.';
        } else if (mode === 'ua') {
            descEl.textContent = 'Mengambil kolom: Tanggal, Shift, Unit, dan HM Diff dari format HM 12 kolom yang sama.';
        } else {
            descEl.textContent = 'Mendukung format HM 12 kolom (otomatis dijumlahkan per Unit) maupun rekap Unit + HM Diff.';
        }
    }
    renderHmUaUploadPreview();
}

/**
 * Mengunduh Template Excel kosong sesuai pilihan upload (Format 12 kolom HM/UA standar).
 */
function downloadSampleRawHmUaExcel() {
    if (typeof XLSX === 'undefined') {
        showToast('Library Excel (SheetJS) belum termuat.', 'error');
        return;
    }
    const mode = getHmUaUploadMode();
    let headers;
    let cols;
    let sheetName;
    let fileName;

    const standard12Headers = [['No', 'Tanggal', 'Shift', 'NRP', 'Nama Karyawan', 'Dept', 'Unit', 'HM Start', 'HM Stop', 'HM Diff', 'Activity', 'Parking']];
    const standard12Cols = [
        { wch: 6 }, { wch: 13 }, { wch: 10 }, { wch: 14 }, { wch: 24 }, { wch: 12 },
        { wch: 14 }, { wch: 12 }, { wch: 12 }, { wch: 11 }, { wch: 20 }, { wch: 16 }
    ];

    if (mode === 'hm') {
        headers = standard12Headers;
        cols = standard12Cols;
        sheetName = 'Template HM Daily';
        fileName = 'Template_Upload_HM_Daily_PANTAU_SE.xlsx';
    } else if (mode === 'ua-weekly') {
        headers = standard12Headers;
        cols = standard12Cols;
        sheetName = 'Template UA Weekly';
        fileName = 'Template_Upload_UA_Weekly_PANTAU_SE.xlsx';
    } else if (mode === 'ua-mtd') {
        headers = standard12Headers;
        cols = standard12Cols;
        sheetName = 'Template UA MTD';
        fileName = 'Template_Upload_UA_MTD_PANTAU_SE.xlsx';
    } else {
        headers = standard12Headers;
        cols = standard12Cols;
        sheetName = 'Template UA Unit';
        fileName = 'Template_Upload_UA_Unit_PANTAU_SE.xlsx';
    }

    const ws = XLSX.utils.aoa_to_sheet(headers);
    ws['!cols'] = cols;
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, sheetName);
    XLSX.writeFile(wb, fileName);
    showToast(`Template ${sheetName} (format 12 kolom) berhasil diunduh.`, 'success');
}

function normalizeHmUaShiftCode(rawVal) {
    const rawShift = String(rawVal ?? 'D').trim().toUpperCase();
    if (!rawShift) return 'D';
    const rosterRule = typeof resolveRosterCodeRule === 'function' ? resolveRosterCodeRule(rawShift) : null;
    if (
        rosterRule?.artiSistem === 'SHIFT_2' ||
        rawShift.startsWith('N') ||
        rawShift === 'S2' ||
        rawShift === '2' ||
        /SHIFT\s*2|\b2\b|MALAM|NIGHT/.test(rawShift)
    ) {
        return 'N';
    }
    return 'D';
}

function parseHmUaNumericCell(val) {
    if (val === null || val === undefined || val === '') return null;
    if (typeof val === 'number') return isNaN(val) ? null : val;
    let s = String(val).trim().replace(/\s*(jam|hrs?|h)\s*$/i, '').replace(/\s+/g, '');
    if (!s || s === '-') return null;
    const hasComma = s.includes(',');
    const hasDot = s.includes('.');
    if (hasComma && hasDot) {
        if (s.lastIndexOf(',') > s.lastIndexOf('.')) {
            s = s.replace(/\./g, '').replace(',', '.');
        } else {
            s = s.replace(/,/g, '');
        }
    } else if (hasComma) {
        const parts = s.split(',');
        if (parts.length === 2 && parts[1].length <= 2) {
            s = `${parts[0]}.${parts[1]}`;
        } else {
            s = s.replace(/,/g, '');
        }
    }
    const n = parseFloat(s);
    return isNaN(n) ? null : n;
}

/**
 * Membaca file Excel/CSV format 12 kolom (No, Tanggal, Shift, NRP, Nama Karyawan, Dept, Unit, HM Start, HM Stop, HM Diff, Activity, Parking):
 * - Mode HM Daily: mengambil Tanggal, Shift, Unit, Nama Karyawan (+ NRP), dan HM Start
 * - Mode UA Unit / UA Weekly / UA MTD: mengambil Tanggal, Shift, Unit, dan HM Diff (dijumlahkan otomatis bila multi-aktivitas)
 */
function handleHmUaRawFileUpload(event) {
    const file = event.target?.files?.[0];
    if (!file) return;
    if (typeof XLSX === 'undefined') {
        showToast('Library Excel (SheetJS) belum termuat.', 'error');
        return;
    }

    const mode = getHmUaUploadMode();
    const fileNameEl = document.getElementById('hmua-raw-filename');
    if (fileNameEl) fileNameEl.textContent = file.name;

    const reader = new FileReader();
    reader.onload = function (e) {
        try {
            const data = new Uint8Array(e.target.result);
            const workbook = XLSX.read(data, { type: 'array' });
            const firstSheet = workbook.Sheets[workbook.SheetNames[0]];

            // Deteksi baris header otomatis (tahan terhadap baris judul di atas header)
            const aoa = XLSX.utils.sheet_to_json(firstSheet, { header: 1, defval: '' });
            let headerIdx = aoa.findIndex(r =>
                Array.isArray(r) &&
                r.some(c => /^(unit|no\s*unit|kode\s*unit|no\s*lambung)$/i.test(String(c || '').trim())) &&
                r.some(c => /^(tanggal|date|tgl|shift|hm\s*start|hm\s*awal|hm\s*diff|total\s*hm)/i.test(String(c || '').trim()))
            );
            if (headerIdx < 0) headerIdx = 0;

            const headers = (aoa[headerIdx] || []).map((c, idx) => String(c || '').trim() || `COL_${idx}`);
            const jsonRows = [];
            for (let rIdx = headerIdx + 1; rIdx < aoa.length; rIdx++) {
                const rawRow = aoa[rIdx];
                if (!Array.isArray(rawRow) || !rawRow.some(v => String(v ?? '').trim() !== '')) continue;
                const obj = {};
                headers.forEach((h, cIdx) => { obj[h] = rawRow[cIdx] ?? ''; });
                jsonRows.push(obj);
            }

            const matchedList = [];
            let ignoredCount = 0;
            const todayIso = getTodayISO();

            if (mode === 'ua-weekly' || mode === 'ua-mtd') {
                // Dukung format mentah 12 kolom (agregasi HM Diff per Unit) maupun rekap ringkas (Unit + Total HM Diff)
                const aggByUnit = new Map();
                jsonRows.forEach(row => {
                    const rawUnit = String(findRowValueByAliases(row, ['Unit', 'No Unit', 'Kode Unit', 'No Lambung']) || '').trim();
                    const unitObj = komisioningState.find(u => normalizeUnitKey(u.no_unit) === normalizeUnitKey(rawUnit));
                    if (!unitObj || !isUaEligibleUnit(unitObj)) { ignoredCount++; return; }

                    const hmStart = parseHmUaNumericCell(findRowValueByAliases(row, ['HM Start', 'HM Awal', 'Start']));
                    const hmStop = parseHmUaNumericCell(findRowValueByAliases(row, ['HM Stop', 'HM Akhir', 'Stop']));
                    let hmDiff = parseHmUaNumericCell(findRowValueByAliases(row, ['HM Diff', 'Total HM MTD', 'HM MTD', 'Total HM Diff', 'Total Jam', 'Diff', 'UA']));
                    if (hmDiff === null && hmStart !== null && hmStop !== null) {
                        hmDiff = Number((hmStop - hmStart).toFixed(2));
                    } else if (hmDiff !== null) {
                        hmDiff = Number(hmDiff.toFixed(2));
                    }

                    const explicitShiftCount = parseHmUaNumericCell(findRowValueByAliases(row, ['Jumlah Shift', 'Total Shift']));
                    const explicitDaysOps = parseHmUaNumericCell(findRowValueByAliases(row, ['Hari Operasi', 'Jumlah Hari', 'Hari']));
                    const rawDate = findRowValueByAliases(row, ['Tanggal', 'Date', 'Tgl']);
                    const dateIso = normalizeExcelDate(rawDate) || '';
                    const rawShiftVal = findRowValueByAliases(row, ['Shift', 'Code']);
                    const shiftCode = normalizeHmUaShiftCode(rawShiftVal);

                    const uKey = normalizeUnitKey(unitObj.no_unit);
                    let bucket = aggByUnit.get(uKey);
                    if (!bucket) {
                        bucket = {
                            mode,
                            unit: unitObj.no_unit,
                            model_tipe: unitObj.model_tipe || '-',
                            hm_diff: 0,
                            day_hm: 0,
                            night_hm: 0,
                            shiftKeys: new Set(),
                            dateSet: new Set(),
                            explicitShifts: 0,
                            explicitDays: 0,
                            rowCount: 0
                        };
                        aggByUnit.set(uKey, bucket);
                    }
                    const addDiff = hmDiff ?? 0;
                    bucket.hm_diff = Number((bucket.hm_diff + addDiff).toFixed(2));
                    if (shiftCode === 'N') {
                        bucket.night_hm = Number((bucket.night_hm + addDiff).toFixed(2));
                    } else {
                        bucket.day_hm = Number((bucket.day_hm + addDiff).toFixed(2));
                    }
                    bucket.rowCount++;
                    if (dateIso) {
                        bucket.dateSet.add(dateIso);
                        bucket.shiftKeys.add(`${dateIso}::${shiftCode}`);
                    } else if (rawShiftVal !== '' && rawShiftVal !== null && rawShiftVal !== undefined) {
                        bucket.shiftKeys.add(`row-${bucket.rowCount}::${shiftCode}`);
                    }
                    if (explicitShiftCount !== null && explicitShiftCount > 0) bucket.explicitShifts += Math.round(explicitShiftCount);
                    if (explicitDaysOps !== null && explicitDaysOps > 0) bucket.explicitDays += Math.round(explicitDaysOps);
                });

                aggByUnit.forEach(b => {
                    const shiftCount = b.explicitShifts > 0 ? b.explicitShifts : Math.max(1, b.shiftKeys.size || b.rowCount);
                    const daysOps = b.explicitDays > 0 ? b.explicitDays : Math.max(1, b.dateSet.size || shiftCount);
                    matchedList.push({
                        mode,
                        unit: b.unit,
                        model_tipe: b.model_tipe,
                        hm_diff: b.hm_diff,
                        day_hm: b.day_hm,
                        night_hm: b.night_hm,
                        days_ops: daysOps,
                        shift_count: shiftCount
                    });
                });
            } else {
                // Mode HM Daily ('hm') & UA Unit Daily ('ua') — gabungkan bila ada >1 baris utk (Unit, Tanggal, Shift) yang sama
                const mergedMap = new Map();
                jsonRows.forEach(row => {
                    const rawUnit = String(findRowValueByAliases(row, ['Unit', 'No Unit', 'Kode Unit', 'No Lambung']) || '').trim();
                    const unitObj = komisioningState.find(u => normalizeUnitKey(u.no_unit) === normalizeUnitKey(rawUnit));
                    if (!unitObj || (mode === 'ua' && !isUaEligibleUnit(unitObj))) { ignoredCount++; return; }

                    const dateIso = normalizeExcelDate(findRowValueByAliases(row, ['Tanggal', 'Date', 'Tgl'])) || todayIso;
                    const shift = normalizeHmUaShiftCode(findRowValueByAliases(row, ['Shift', 'Code']));
                    let nrp = String(findRowValueByAliases(row, ['NRP', 'NIK']) || '').trim();
                    const operator = String(findRowValueByAliases(row, ['Nama Karyawan', 'Nama Operator', 'Operator', 'Karyawan', 'Nama Lengkap', 'Nama', 'Name']) || '').trim();

                    // Jika NRP kosong tapi Nama Karyawan ada, coba cocokkan NRP dari Data Manpower
                    if ((!nrp || nrp === '-') && operator && Array.isArray(manpowerState)) {
                        const mpMatch = manpowerState.find(m => String(m.nama || '').trim().toLowerCase() === operator.toLowerCase());
                        if (mpMatch?.nrp) nrp = String(mpMatch.nrp).trim();
                    }

                    const hmStart = parseHmUaNumericCell(findRowValueByAliases(row, ['HM Start', 'HM Awal SS6', 'HM Awal', 'Start']));
                    const hmStop = parseHmUaNumericCell(findRowValueByAliases(row, ['HM Stop', 'HM Akhir', 'Stop']));
                    let hmDiff = parseHmUaNumericCell(findRowValueByAliases(row, ['HM Diff', 'Diff', 'Total HM Diff', 'UA']));
                    if (hmDiff === null && hmStart !== null && hmStop !== null) {
                        hmDiff = Number((hmStop - hmStart).toFixed(2));
                    } else if (hmDiff !== null) {
                        hmDiff = Number(hmDiff.toFixed(2));
                    }

                    const mergeKey = `${normalizeUnitKey(unitObj.no_unit)}::${dateIso}::${shift}`;
                    const prev = mergedMap.get(mergeKey);
                    if (!prev) {
                        mergedMap.set(mergeKey, {
                            mode,
                            unit: unitObj.no_unit,
                            dateIso,
                            shift,
                            nrp: nrp || '-',
                            operator,
                            hm_start: hmStart !== null ? Number(hmStart.toFixed(2)) : null,
                            hm_stop: hmStop !== null ? Number(hmStop.toFixed(2)) : null,
                            hm_diff: hmDiff
                        });
                    } else {
                        // Untuk multi-baris di shift yang sama:
                        // - HM Start diambil nilai paling awal (terkecil)
                        // - HM Stop diambil nilai paling akhir (terbesar)
                        // - HM Diff dijumlahkan untuk UA
                        if (prev.nrp === '-' && nrp) prev.nrp = nrp;
                        if (!prev.operator && operator) prev.operator = operator;
                        if (hmStart !== null) {
                            prev.hm_start = prev.hm_start === null
                                ? Number(hmStart.toFixed(2))
                                : Number(Math.min(prev.hm_start, hmStart).toFixed(2));
                        }
                        if (hmStop !== null) {
                            prev.hm_stop = prev.hm_stop === null
                                ? Number(hmStop.toFixed(2))
                                : Number(Math.max(prev.hm_stop, hmStop).toFixed(2));
                        }
                        if (hmDiff !== null) {
                            prev.hm_diff = prev.hm_diff === null
                                ? hmDiff
                                : Number((prev.hm_diff + hmDiff).toFixed(2));
                        }
                    }
                });
                mergedMap.forEach(item => matchedList.push(item));
            }

            pendingHmUaUpload = matchedList;

            const statsWrap = document.getElementById('hmua-upload-stats');
            if (statsWrap) { statsWrap.classList.remove('hidden'); statsWrap.classList.add('grid'); }
            const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = String(v); };
            setTxt('hmua-stat-total', jsonRows.length);
            setTxt('hmua-stat-matched', pendingHmUaUpload.length);
            setTxt('hmua-stat-ignored', ignoredCount);

            renderHmUaUploadPreview();

            if (pendingHmUaUpload.length > 0) {
                showToast(`${pendingHmUaUpload.length} data unit cocok dari ${jsonRows.length} baris mentah.`, 'info');
            } else {
                showToast('Tidak ada Unit pada file yang cocok dengan Data Komisioning Unit.', 'error');
            }
        } catch (err) {
            console.error('Gagal membaca file mentah HM & UA:', err);
            showToast('Format file HM & UA tidak dapat dibaca.', 'error');
        } finally {
            event.target.value = '';
        }
    };
    reader.readAsArrayBuffer(file);
}

function renderHmUaUploadPreview() {
    const wrapEl = document.getElementById('hmua-upload-preview-wrap');
    const metaEl = document.getElementById('hmua-upload-preview-meta');
    const thead = document.getElementById('hmua-upload-preview-thead');
    const tbody = document.getElementById('hmua-upload-preview-tbody');
    const applyBtn = document.getElementById('btn-apply-hmua-upload');
    const mode = getHmUaUploadMode();
    delete genericTableSortState['table-hmua-upload-preview'];

    if (applyBtn) applyBtn.disabled = pendingHmUaUpload.length === 0;
    if (wrapEl) wrapEl.classList.toggle('hidden', pendingHmUaUpload.length === 0);
    if (metaEl) {
        metaEl.textContent = pendingHmUaUpload.length > 0
            ? `Menampilkan ${Math.min(pendingHmUaUpload.length, 25)} dari ${pendingHmUaUpload.length} data`
            : '';
    }
    if (!tbody) return;

    const buildSortTh = (label, colIdx, type) => `
                <th onclick="toggleGenericTableSort('table-hmua-upload-preview', ${colIdx}, '${type}')" class="py-2 px-3 font-semibold cursor-pointer select-none hover:bg-gray-100/80 whitespace-nowrap">
                    <div class="flex items-center justify-between gap-1.5"><span>${label}</span><i data-gen-sort-icon="table-hmua-upload-preview:${colIdx}" class="fa-solid fa-sort text-gray-300 text-[9px]"></i></div>
                </th>
            `;

    if (thead) {
        if (mode === 'hm') {
            thead.innerHTML = `<tr class="bg-gray-50/90 border-b border-gray-200 text-[9.5px] text-gray-600 sticky top-0">${buildSortTh('Tanggal', 0, 'date')}${buildSortTh('Shift', 1, 'text')}${buildSortTh('Unit', 2, 'text')}${buildSortTh('Nama Karyawan', 3, 'text')}${buildSortTh('HM Start', 4, 'number')}</tr>`;
        } else if (mode === 'ua-weekly') {
            thead.innerHTML = `<tr class="bg-gray-50/90 border-b border-gray-200 text-[9.5px] text-gray-600 sticky top-0">${buildSortTh('Week Target', 0, 'text')}${buildSortTh('Unit', 1, 'text')}${buildSortTh('Model / Tipe', 2, 'text')}${buildSortTh('Total HM Diff (Jam)', 3, 'number')}${buildSortTh('Jumlah Shift', 4, 'number')}</tr>`;
        } else if (mode === 'ua-mtd') {
            thead.innerHTML = `<tr class="bg-gray-50/90 border-b border-gray-200 text-[9.5px] text-gray-600 sticky top-0">${buildSortTh('Bulan Target', 0, 'text')}${buildSortTh('Unit', 1, 'text')}${buildSortTh('Model / Tipe', 2, 'text')}${buildSortTh('Total HM MTD (Jam)', 3, 'number')}${buildSortTh('Hari / Shift', 4, 'number')}</tr>`;
        } else {
            thead.innerHTML = `<tr class="bg-gray-50/90 border-b border-gray-200 text-[9.5px] text-gray-600 sticky top-0">${buildSortTh('Tanggal', 0, 'date')}${buildSortTh('Shift', 1, 'text')}${buildSortTh('Unit', 2, 'text')}${buildSortTh('HM Diff', 3, 'number')}</tr>`;
        }
    }

    const colSpan = mode === 'ua' ? 4 : 5;
    if (pendingHmUaUpload.length === 0) {
        tbody.innerHTML = `<tr><td colspan="${colSpan}" class="py-8 text-center text-xs text-gray-400">Belum ada file dipilih.</td></tr>`;
        return;
    }

    const previewRows = pendingHmUaUpload.slice(0, 25);
    if (mode === 'hm') {
        tbody.innerHTML = previewRows.map(item => `
                    <tr class="bg-white even:bg-gray-50/60 hover:bg-teal-50/30 transition-colors">
                        <td class="py-2 px-3 text-gray-600 whitespace-nowrap">${formatDateID(item.dateIso)}</td>
                        <td class="py-2 px-3 whitespace-nowrap">
                            <span class="px-2 py-0.5 rounded-full text-[9px] font-semibold ${item.shift === 'N' ? 'bg-indigo-100 text-indigo-700' : 'bg-teal-100 text-teal-700'}">${item.shift === 'N' ? 'Shift 2' : 'Shift 1'}</span>
                        </td>
                        <td class="py-2 px-3 font-mono font-semibold text-gray-800 whitespace-nowrap">${escapeHtml(item.unit)}</td>
                        <td class="py-2 px-3 text-gray-700 whitespace-nowrap">${escapeHtml(resolveHmOperatorName(item.nrp, item.operator))}</td>
                        <td class="py-2 px-3 font-mono text-gray-800 font-semibold whitespace-nowrap">${item.hm_start !== null ? item.hm_start.toFixed(2) : '-'}</td>
                    </tr>
                `).join('');
    } else if (mode === 'ua-weekly' || mode === 'ua-mtd') {
        const monthVal = parseInt(document.getElementById('hmua-upload-month')?.value ?? '10', 10);
        const yearVal = parseInt(document.getElementById('hmua-upload-year')?.value || '2026', 10);
        const weekKey = document.getElementById('hmua-upload-week')?.value || '';
        const wkObj = getWeeksInYearSunSat(yearVal).find(w => w.key === weekKey);
        const targetLabel = mode === 'ua-mtd'
            ? `${MONTH_NAMES_ID[monthVal] || ''} ${yearVal}`
            : (wkObj ? wkObj.fullLabel : weekKey);

        tbody.innerHTML = previewRows.map(item => `
                    <tr class="bg-white even:bg-gray-50/60 hover:bg-teal-50/30 transition-colors">
                        <td class="py-2 px-3 text-gray-700 whitespace-nowrap">${escapeHtml(targetLabel)}</td>
                        <td class="py-2 px-3 font-mono font-semibold text-gray-800 whitespace-nowrap">${escapeHtml(item.unit)}</td>
                        <td class="py-2 px-3 text-gray-600 whitespace-nowrap">${escapeHtml(item.model_tipe || '-')}</td>
                        <td class="py-2 px-3 font-mono font-semibold text-teal-700 whitespace-nowrap">${Number(item.hm_diff || 0).toFixed(2)} Jam</td>
                        <td class="py-2 px-3 font-mono text-gray-700 whitespace-nowrap">${mode === 'ua-mtd' ? `${Number(item.days_ops || 1)} hr / ${Number(item.shift_count || 1)} shift` : `${Number(item.shift_count || 1)} shift`}</td>
                    </tr>
                `).join('');
    } else {
        tbody.innerHTML = previewRows.map(item => `
                    <tr class="bg-white even:bg-gray-50/60 hover:bg-teal-50/30 transition-colors">
                        <td class="py-2 px-3 text-gray-600 whitespace-nowrap">${formatDateID(item.dateIso)}</td>
                        <td class="py-2 px-3 whitespace-nowrap">
                            <span class="px-2 py-0.5 rounded-full text-[9px] font-semibold ${item.shift === 'N' ? 'bg-indigo-100 text-indigo-700' : 'bg-teal-100 text-teal-700'}">${item.shift === 'N' ? 'Shift 2' : 'Shift 1'}</span>
                        </td>
                        <td class="py-2 px-3 font-mono font-semibold text-gray-800 whitespace-nowrap">${escapeHtml(item.unit)}</td>
                        <td class="py-2 px-3 font-mono font-semibold text-teal-700 whitespace-nowrap">${item.hm_diff !== null ? `${item.hm_diff.toFixed(2)} Jam` : '-'}</td>
                    </tr>
                `).join('');
    }
}

function resetHmUaUploadState() {
    pendingHmUaUpload = [];
    const fileInput = document.getElementById('hmua-raw-file');
    const fileNameEl = document.getElementById('hmua-raw-filename');
    const statsWrap = document.getElementById('hmua-upload-stats');
    if (fileInput) fileInput.value = '';
    if (fileNameEl) fileNameEl.textContent = `Pilih File ${getHmUaModeLabel(getHmUaUploadMode())} (.xlsx, .xls, .csv)`;
    if (statsWrap) { statsWrap.classList.add('hidden'); statsWrap.classList.remove('grid'); }
    renderHmUaUploadPreview();
}

function formatUploadResultToast(label, { added = 0, updated = 0, skipped = 0 }, saveMode = 'overwrite') {
    const parts = [];
    if (added > 0) parts.push(`${added} baru ditambahkan`);
    if (updated > 0) parts.push(`${updated} data lama ditimpa/diperbarui`);
    if (skipped > 0) parts.push(`${skipped} data lama dipertahankan`);
    if (parts.length === 0) return `Tidak ada perubahan pada ${label}.`;
    const modeLabel = saveMode === 'append' ? 'Mode Tambah Baru' : 'Mode Timpa/Update';
    return `${label} (${modeLabel}): ${parts.join(', ')}.`;
}

async function applyPendingHmUaUpload() {
    if (!pendingHmUaUpload.length) return;
    const mode = getHmUaUploadMode();
    const saveMode = document.getElementById('hmua-upload-save-mode')?.value || 'overwrite';

    const task = async () => {
        let added = 0;
        let updated = 0;
        let skipped = 0;

        if (mode === 'ua-weekly') {
            const weekKey = document.getElementById('hmua-upload-week')?.value || getCurrentCalendarWeekInfo().key;
            const monthVal = document.getElementById('hmua-upload-month')?.value ?? '10';
            const yearVal = document.getElementById('hmua-upload-year')?.value ?? '2026';
            const yearNum = parseInt(yearVal, 10);
            const wkObj = getWeeksInYearSunSat(yearNum).find(w => w.key === weekKey);
            const rowsToSync = [];

            pendingHmUaUpload.forEach(item => {
                const uKey = normalizeUnitKey(item.unit);
                const aggKey = `${uKey}::${weekKey}`;
                const hasExisting = Boolean(uaWeeklyUploadState[aggKey]);

                if (saveMode === 'append' && hasExisting) {
                    skipped++;
                    return;
                }
                if (hasExisting) updated++;
                else added++;

                const rec = {
                    total: Number(item.hm_diff || 0),
                    count: Number(item.shift_count || 1),
                    day_hm: Number(item.day_hm || 0),
                    night_hm: Number(item.night_hm || 0)
                };
                uaWeeklyUploadState[aggKey] = rec;
                rowsToSync.push({
                    recordKey: aggKey,
                    unitKey: uKey,
                    unit: String(item.unit || uKey),
                    weekKey,
                    total: rec.total,
                    count: rec.count,
                    day_hm: rec.day_hm,
                    night_hm: rec.night_hm
                });
            });

            if (rowsToSync.length > 0 && typeof pushUaWeeklyUploadToSupabase === 'function') {
                const ok = await pushUaWeeklyUploadToSupabase(rowsToSync);
                if (ok === null && typeof isSupabaseConfigured === 'function' && isSupabaseConfigured()) {
                    alert('Peringatan: Data UA Weekly gagal tersimpan ke Supabase. Periksa koneksi internet Anda lalu coba upload ulang.');
                }
            }

            const wkMonthEl = document.getElementById('ua-weekly-month');
            const wkYearEl = document.getElementById('ua-weekly-year');
            if (wkMonthEl) wkMonthEl.value = monthVal;
            if (wkYearEl) wkYearEl.value = yearVal;

            if (typeof finishUploadProgressVisual === 'function') await finishUploadProgressVisual('Data UA Weekly tersimpan!');
            resetHmUaUploadState();
            closeHmUaUploadModal();
            window._pantauDataRev = (window._pantauDataRev || 0) + 1;
            renderUaWeeklyTable();
            if (typeof renderAllKpiSeSubDashboards === 'function') renderAllKpiSeSubDashboards(true);
            switchHmUaSubView('ua-weekly');
            showToast(formatUploadResultToast('UA Weekly', { added, updated, skipped }, saveMode), (added + updated) > 0 ? 'success' : 'info');
            return;
        }

        if (mode === 'ua-mtd') {
            const monthVal = document.getElementById('hmua-upload-month')?.value ?? '10';
            const yearVal = document.getElementById('hmua-upload-year')?.value ?? '2026';
            const ymKey = `${yearVal}-${monthVal}`;
            const rowsToSync = [];

            pendingHmUaUpload.forEach(item => {
                const uKey = normalizeUnitKey(item.unit);
                const aggKey = `${uKey}::${ymKey}`;
                const hasExisting = Boolean(uaMtdUploadState[aggKey]);
                if (saveMode === 'append' && hasExisting) { skipped++; return; }
                if (hasExisting) updated++; else added++;
                const rec = {
                    total: Number(item.hm_diff || 0),
                    days: Number(item.days_ops || item.shift_count || 1),
                    shifts: Number(item.shift_count || 1)
                };
                uaMtdUploadState[aggKey] = rec;
                rowsToSync.push({
                    recordKey: aggKey,
                    unitKey: uKey,
                    unit: String(item.unit || uKey),
                    year: parseInt(yearVal, 10),
                    monthIdx: parseInt(monthVal, 10),
                    ...rec
                });
            });

            if (rowsToSync.length > 0 && typeof pushUaMtdUploadToSupabase === 'function') {
                const ok = await pushUaMtdUploadToSupabase(rowsToSync);
                if (ok === null && typeof isSupabaseConfigured === 'function' && isSupabaseConfigured()) {
                    alert('Peringatan: Data UA MTD gagal tersimpan ke Supabase. Periksa koneksi internet Anda lalu coba upload ulang.');
                }
            }

            const mtdMonthEl = document.getElementById('ua-mtd-month');
            const mtdYearEl = document.getElementById('ua-mtd-year');
            if (mtdMonthEl) mtdMonthEl.value = monthVal;
            if (mtdYearEl) mtdYearEl.value = yearVal;

            if (typeof finishUploadProgressVisual === 'function') await finishUploadProgressVisual('Data UA MTD tersimpan!');
            resetHmUaUploadState();
            closeHmUaUploadModal();
            window._pantauDataRev = (window._pantauDataRev || 0) + 1;
            renderUaMtdTable();
            if (typeof renderAllKpiSeSubDashboards === 'function') renderAllKpiSeSubDashboards(true);
            switchHmUaSubView('ua-mtd');
            showToast(formatUploadResultToast('UA MTD', { added, updated, skipped }, saveMode), (added + updated) > 0 ? 'success' : 'info');
            return;
        }

        let latestDate = '';
        const rowsToSync = [];
        const fallbackKeysToDelete = [];
        pendingHmUaUpload.forEach(item => {
            const uKey = normalizeUnitKey(item.unit);
            const key = `${uKey}::${item.dateIso}::${item.shift}`;
            const fallbackKey = `${uKey}::${item.dateIso}::-`;
            const existing = hmUaRecordsState[key];
            const fallbackExisting = (fallbackKey !== key) ? hmUaRecordsState[fallbackKey] : null;
            const preservedHmAktual = (existing && existing.hm_aktual !== null && existing.hm_aktual !== undefined)
                ? existing.hm_aktual
                : ((fallbackExisting && fallbackExisting.hm_aktual !== null && fallbackExisting.hm_aktual !== undefined)
                    ? fallbackExisting.hm_aktual
                    : null);
            const hasExisting = mode === 'hm'
                ? Boolean(existing && existing.hm_start !== null && existing.hm_start !== undefined)
                : Boolean(existing && existing.hm_diff !== null && existing.hm_diff !== undefined);

            if (saveMode === 'append' && hasExisting) {
                skipped++;
                return;
            }
            if (hasExisting) updated++;
            else added++;

            let rec;
            const preservedStatusNote = normalizeHmStatusNote(existing?.status_note || fallbackExisting?.status_note || getLocalHmStatusNote(key) || '');
            if (mode === 'hm') {
                // HM Daily: fokus update unit, nama karyawan (+ NRP), shift, dan hm_start (SS6); JANGAN timpa hm_aktual / status_note manual!
                const effectiveNrp = (item.nrp && item.nrp !== '-')
                    ? item.nrp
                    : (existing?.nrp && existing.nrp !== '-' ? existing.nrp : (item.operator || '-'));
                rec = {
                    unit: item.unit,
                    date: item.dateIso,
                    shift: item.shift,
                    nrp: effectiveNrp,
                    operator: item.operator || existing?.operator || '',
                    hm_start: item.hm_start,
                    hm_stop: existing?.hm_stop ?? null,
                    hm_diff: existing?.hm_diff ?? null,
                    hm_aktual: preservedHmAktual,
                    status_note: preservedStatusNote
                };
            } else {
                // UA Unit: fokus update shift, unit, dan hm_diff (pertahankan nama, hm_start, hm_aktual, dan status_note manual)
                rec = {
                    unit: item.unit,
                    date: item.dateIso,
                    shift: item.shift,
                    nrp: existing?.nrp && existing.nrp !== '-' ? existing.nrp : (item.nrp !== '-' ? item.nrp : '-'),
                    operator: existing?.operator || item.operator || '',
                    hm_start: existing?.hm_start ?? null,
                    hm_stop: existing?.hm_stop ?? item.hm_stop ?? null,
                    hm_diff: item.hm_diff,
                    hm_aktual: preservedHmAktual,
                    status_note: preservedStatusNote
                };
            }
            hmUaRecordsState[key] = rec;
            if (fallbackExisting && fallbackKey !== key) {
                delete hmUaRecordsState[fallbackKey];
                fallbackKeysToDelete.push(fallbackKey);
            }
            rowsToSync.push({ recordKey: key, unitKey: uKey, ...rec });
            if (!latestDate || item.dateIso > latestDate) latestDate = item.dateIso;
        });

        if (rowsToSync.length > 0 && typeof pushHmUaDailyToSupabase === 'function') {
            const ok = await pushHmUaDailyToSupabase(rowsToSync);
            if (ok === null && typeof isSupabaseConfigured === 'function' && isSupabaseConfigured()) {
                alert('Peringatan: Data HM/UA Daily gagal tersimpan ke Supabase. Periksa koneksi internet Anda lalu coba upload ulang.');
            }
        }
        if (fallbackKeysToDelete.length > 0 && typeof deleteHmUaDailyFromSupabase === 'function') {
            await deleteHmUaDailyFromSupabase(fallbackKeysToDelete).catch(() => { });
        }

        if (latestDate) {
            const dateInput = document.getElementById('hmua-filter-date');
            const uaDateInput = document.getElementById('ua-unit-filter-date');
            if (dateInput) dateInput.value = latestDate;
            if (uaDateInput) uaDateInput.value = latestDate;
        }

        if (typeof finishUploadProgressVisual === 'function') await finishUploadProgressVisual('Data HM/UA tersimpan!');
        resetHmUaUploadState();
        closeHmUaUploadModal();
        window._pantauDataRev = (window._pantauDataRev || 0) + 1;
        renderHmUaTables();
        if (typeof renderAllKpiSeSubDashboards === 'function') renderAllKpiSeSubDashboards(true);
        switchHmUaSubView(mode === 'ua' ? 'ua' : 'hm');
        showToast(formatUploadResultToast(mode === 'ua' ? 'UA Unit' : 'HM Daily', { added, updated, skipped }, saveMode), (added + updated) > 0 ? 'success' : 'info');
    };

    if (typeof runWithUploadButtonLoading === 'function') {
        await runWithUploadButtonLoading('btn-apply-hmua-upload', task, 'Menyimpan ke Supabase...');
    } else {
        await task();
    }
}

/* ----- RENTAL BIB (13 KOLOM, TAMBAH DATA, KLIK NO UNIT UNTUK EDIT/HAPUS) ----- */
function formatRupiah(amount) {
    const num = Number(amount || 0);
    if (isNaN(num)) return 'Rp 0';
    return 'Rp ' + Math.round(num).toLocaleString('id-ID');
}

const RENTAL_LIFTING_LINKS_LS_KEY = 'pantau_se_rental_lifting_links_v1';
const RENTAL_LIFTING_DISMISSED_LS_KEY = 'pantau_se_rental_lifting_dismissed_v1';

function loadRentalLiftingMapLocal(key, fallbackVal) {
    try {
        const raw = localStorage.getItem(key);
        if (!raw) return fallbackVal;
        const parsed = JSON.parse(raw);
        return (parsed && typeof parsed === 'object') ? parsed : fallbackVal;
    } catch (_) {
        return fallbackVal;
    }
}

function saveRentalLiftingMapLocal(key, val) {
    try {
        localStorage.setItem(key, JSON.stringify(val));
    } catch (_) { /* ignore */ }
}

function getRentalLiftingLinks() {
    return loadRentalLiftingMapLocal(RENTAL_LIFTING_LINKS_LS_KEY, {});
}

function setRentalLiftingLink(liftingKey, rentalId) {
    if (!liftingKey) return;
    const links = getRentalLiftingLinks();
    if (rentalId === null || rentalId === undefined) delete links[liftingKey];
    else links[liftingKey] = Number(rentalId);
    saveRentalLiftingMapLocal(RENTAL_LIFTING_LINKS_LS_KEY, links);
}

function getRentalLiftingDismissedSet() {
    const arr = loadRentalLiftingMapLocal(RENTAL_LIFTING_DISMISSED_LS_KEY, []);
    return new Set(Array.isArray(arr) ? arr.map(String) : []);
}

function addRentalLiftingDismissed(liftingKey) {
    if (!liftingKey) return;
    const s = getRentalLiftingDismissedSet();
    s.add(String(liftingKey));
    saveRentalLiftingMapLocal(RENTAL_LIFTING_DISMISSED_LS_KEY, Array.from(s));
}

/**
 * Kriteria otomatis Operasional Lifting -> Rental BIB:
 * - Job batal (CANCEL / CANCELED / BATAL) tidak masuk rental.
 * - Perusahaan, Departemen, atau Section mengandung kata "BIB" (termasuk Borneo Indobara) -> MASUK RENTAL.
 * - Perusahaan (atau Departemen / Section) mengandung "BOSTON" -> MASUK RENTAL.
 * - Job internal PPA murni maupun non-BIB/non-BOSTON lainnya (UT, BTB, TRIATRA, SRJ, WSM, dll.) -> TIDAK masuk rental.
 */
function isLiftingRowEligibleForRentalBib(row) {
    if (!row || typeof row !== 'object') return false;
    const status = String(row.status || '').trim().toUpperCase();
    if (!status) return false;
    // Hanya job Lifting yang sudah selesai (Completed) yang masuk ke Rental BIB;
    // Pending, On Progress, dan Canceled tidak dimasukkan ke rekapan Rental.
    if (/\b(CANCEL|CANCELED|CANCELLED|BATAL|PENDING|PROGRESS|PROSES|OPEN|WAITING|MENUNGGU|ON\s*PROGRESS)\b/.test(status)) return false;
    if (!/(DONE|SELESAI|COMPLETE|COMPLETED|CLOSE|CLOSED|\bOK\b)/.test(status)) return false;

    const per = String(row.perusahaan || '').trim();
    const dept = String(row.departemen || '').trim();
    const sec = String(row.section || '').trim();

    const hasBib = (s) => /\bBIB\b/i.test(s) || /BORNEO\s*INDOBARA/i.test(s);
    const hasBoston = (s) => /\bBOSTON\b/i.test(s);

    return hasBib(per) || hasBib(dept) || hasBib(sec) || hasBoston(per) || hasBoston(dept) || hasBoston(sec);
}

function extractCleanUnitCodeForRental(unitStr) {
    const raw = String(unitStr || '').trim().toUpperCase();
    if (!raw || raw === '-') return '-';
    const beforeParen = raw.split('(')[0].trim();
    return beforeParen || raw;
}

function lookupRentalRateForUnit(unitStr) {
    const clean = extractCleanUnitCodeForRental(unitStr);
    if (!clean || clean === '-' || !Array.isArray(komisioningState)) return 0;
    const targetKey = normalizeUnitKey(clean);
    const found = komisioningState.find(u => normalizeUnitKey(u.no_unit) === targetKey);
    return found ? Math.max(0, Number(found.rental_rate) || 0) : 0;
}

function lookupHmChargeForUnit(unitStr) {
    const clean = extractCleanUnitCodeForRental(unitStr);
    if (!clean || clean === '-' || !Array.isArray(komisioningState)) return 0;
    const targetKey = normalizeUnitKey(clean);
    const found = komisioningState.find(u => normalizeUnitKey(u.no_unit) === targetKey);
    return found ? Number(Math.max(0, Number(found.hm_rate) || 0).toFixed(2)) : 0;
}

function parseClockToMinutesForRental(clockStr) {
    const m = String(clockStr || '').trim().match(/^(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?$/);
    if (!m) return null;
    const hh = parseInt(m[1], 10);
    const mm = parseInt(m[2], 10);
    if (isNaN(hh) || isNaN(mm) || hh > 23 || mm > 59) return null;
    return hh * 60 + mm;
}

function parseLiftingDurationHoursForRental(row) {
    const parseDurText = (raw) => {
        const s = String(raw ?? '').trim();
        if (!s || s === '-') return 0;
        const hmMatch = s.match(/^(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?$/);
        if (hmMatch && s.includes(':')) {
            const h = parseInt(hmMatch[1], 10) || 0;
            const m = parseInt(hmMatch[2], 10) || 0;
            const sec = parseInt(hmMatch[3] || '0', 10) || 0;
            return h + (m / 60) + (sec / 3600);
        }
        const numMatch = s.replace(',', '.').match(/(\d+(?:\.\d+)?)/);
        if (numMatch) {
            const val = parseFloat(numMatch[1]);
            if (isFinite(val) && val > 0) {
                if (/menit|mnt|min\b/i.test(s) && !/jam|hr|hour/i.test(s)) return val / 60;
                return val;
            }
        }
        return 0;
    };

    let hours = parseDurText(row.durasiAktual ?? row.durasi_aktual);
    if (hours <= 0) {
        const stMin = parseClockToMinutesForRental(row.jamStartAktual ?? row.jam_start_aktual);
        const enMin = parseClockToMinutesForRental(row.jamEndAktual ?? row.jam_end_aktual);
        if (stMin !== null && enMin !== null) {
            let diff = enMin - stMin;
            if (diff < 0) diff += 24 * 60;
            if (diff > 0 && diff <= 20 * 60) hours = diff / 60;
        }
    }
    if (hours <= 0) {
        hours = parseDurText(row.durasiRequest ?? row.durasi_request);
    }
    return Number(Math.max(0, hours).toFixed(2));
}

function normalizeLiftingShiftForRental(row) {
    const s = String(row.shift || '').trim().toUpperCase();
    if (s.includes('2') || s.includes('NWS') || s.includes('MALAM')) return 'Shift 2';
    if (s.includes('1') || s.includes('DWS') || s.includes('SIANG')) return 'Shift 1';
    const clk = parseClockToMinutesForRental(row.jamStartAktual ?? row.jam_start_aktual ?? row.jamPelaksanaan ?? row.jam_pelaksanaan);
    if (clk !== null) {
        return (clk >= 360 && clk < 1080) ? 'Shift 1' : 'Shift 2';
    }
    return 'Shift 1';
}

function formatLiftingPicDeptForRental(row) {
    const parts = [];
    const seen = new Set();
    [row.perusahaan, row.departemen, row.section].forEach(val => {
        const clean = String(val || '').trim();
        if (!clean || clean === '-') return;
        const key = clean.toUpperCase();
        if (seen.has(key)) return;
        const alreadyContained = Array.from(seen).some(prev => prev.includes(key));
        if (alreadyContained) return;
        seen.add(key);
        parts.push(clean);
    });
    const orgStr = parts.join(' / ');
    const pemohon = String(row.namaPemohon ?? row.nama_pemohon ?? '').trim();
    if (pemohon && pemohon !== '-' && orgStr) return `${orgStr} (${pemohon})`;
    return orgStr || pemohon || 'BIB';
}

function normalizeLiftingDateIsoForRental(rowOrRaw) {
    if (rowOrRaw && typeof rowOrRaw === 'object' && !(rowOrRaw instanceof Date)) {
        if (typeof getOpsLiftingRowDateIso === 'function') {
            const iso = getOpsLiftingRowDateIso(rowOrRaw);
            if (iso && /^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
        }
        return normalizeLiftingDateIsoForRental(
            rowOrRaw.tglPelaksanaan || rowOrRaw.tgl_pelaksanaan || rowOrRaw.timestamp || rowOrRaw.timestamp_raw || ''
        );
    }
    if (rowOrRaw instanceof Date && !isNaN(rowOrRaw.getTime())) {
        return `${rowOrRaw.getFullYear()}-${String(rowOrRaw.getMonth() + 1).padStart(2, '0')}-${String(rowOrRaw.getDate()).padStart(2, '0')}`;
    }
    const s = String(rowOrRaw || '').trim();
    if (!s || s === '-') return '';
    if (typeof parseOpsRowDateIsoSafe === 'function') {
        const parsed = parseOpsRowDateIsoSafe(s);
        if (parsed && /^\d{4}-\d{2}-\d{2}$/.test(parsed)) return parsed;
    }
    const isoM = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (isoM) return `${isoM[1]}-${String(isoM[2]).padStart(2, '0')}-${String(isoM[3]).padStart(2, '0')}`;
    const dmyM = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
    if (dmyM) return `${dmyM[3]}-${String(dmyM[2]).padStart(2, '0')}-${String(dmyM[1]).padStart(2, '0')}`;
    const dtObj = parseLooseDateIsoForKpi(s);
    if (dtObj instanceof Date && !isNaN(dtObj.getTime())) {
        return `${dtObj.getFullYear()}-${String(dtObj.getMonth() + 1).padStart(2, '0')}-${String(dtObj.getDate()).padStart(2, '0')}`;
    }
    return '';
}

function buildLiftingRentalKey(row) {
    const dedup = String(row.dedupKey || row.dedup_key || '').trim();
    if (dedup) return dedup;
    const rawId = String(row.id || '').trim();
    if (rawId) return rawId;
    const tgl = normalizeLiftingDateIsoForRental(row);
    const unit = normalizeUnitKey(extractCleanUnitCodeForRental(row.unit));
    const job = String(row.deskripsi || '').trim().toLowerCase().slice(0, 40);
    return `${tgl}|${unit}|${job}`;
}

function buildRentalContentSignature(rec) {
    const tgl = String(rec.tanggal || '').slice(0, 10);
    const unit = normalizeUnitKey(extractCleanUnitCodeForRental(rec.no_unit));
    const shift = String(rec.shift || 'Shift 1').trim().toUpperCase();
    const job = String(rec.job || '').trim().toLowerCase().replace(/\s+/g, ' ').slice(0, 48);
    return `${tgl}|${unit}|${shift}|${job}`;
}

function getMergedRentalBibRecords() {
    if (typeof initOperasionalSeState === 'function' && (typeof opsStateInitialized === 'undefined' || !opsStateInitialized)) {
        try { initOperasionalSeState(); } catch (_) { /* ignore */ }
    }

    const manualList = (Array.isArray(rentalBibState) ? rentalBibState : []).map(r => ({
        ...r,
        isAutoLifting: false
    }));

    const existingIds = new Set(manualList.map(r => Number(r.id)));
    const existingSigs = new Set(manualList.map(buildRentalContentSignature));
    const links = getRentalLiftingLinks();
    const linkedLiftingKeys = new Set(
        Object.entries(links)
            .filter(([, rentalId]) => existingIds.has(Number(rentalId)))
            .map(([lk]) => String(lk))
    );
    const dismissedSet = getRentalLiftingDismissedSet();

    const liftList = (typeof opsLiftingState !== 'undefined' && Array.isArray(opsLiftingState))
        ? opsLiftingState
        : (Array.isArray(window.opsLiftingState) ? window.opsLiftingState : []);

    const autoRecords = [];
    const seenAutoKeys = new Set();

    liftList.forEach(row => {
        if (!isLiftingRowEligibleForRentalBib(row)) return;
        const liftingKey = buildLiftingRentalKey(row);
        if (!liftingKey || seenAutoKeys.has(liftingKey)) return;
        if (dismissedSet.has(liftingKey) || linkedLiftingKeys.has(liftingKey)) return;

        const tanggal = normalizeLiftingDateIsoForRental(row);
        if (!tanggal) return;

        const cleanUnit = extractCleanUnitCodeForRental(row.unit);
        const shift = normalizeLiftingShiftForRental(row);
        const hmCharge = lookupHmChargeForUnit(cleanUnit);
        const rentalRate = lookupRentalRateForUnit(cleanUnit);
        const jobDesc = String(row.deskripsi || row.kategori || '-').trim() || '-';
        const operator = String(row.operator || '-').trim() || '-';
        const picDept = formatLiftingPicDeptForRental(row);

        const rec = {
            id: `lift::${liftingKey}`,
            isAutoLifting: true,
            liftingKey,
            liftingRowId: row.id,
            liftingStatus: String(row.status || '').trim(),
            tanggal,
            no_unit: cleanUnit,
            shift,
            hm_awal: 0,
            hm_akhir: 0,
            total_hm: 0,
            hm_charge: hmCharge,
            rental_rate: rentalRate,
            total: Math.round(hmCharge * rentalRate),
            job: jobDesc,
            operator,
            pic_dept: picDept
        };

        const sig = buildRentalContentSignature(rec);
        if (existingSigs.has(sig)) return;

        seenAutoKeys.add(liftingKey);
        autoRecords.push(rec);
    });

    return [...manualList, ...autoRecords].sort((a, b) => {
        const cmpDate = String(b.tanggal || '').localeCompare(String(a.tanggal || ''));
        if (cmpDate !== 0) return cmpDate;
        return String(b.id || '').localeCompare(String(a.id || ''));
    });
}

const _rentalBibSyncChain = new Map();

function pushRentalBibRowToSupabase(rec, options = {}) {
    if (!rec || typeof supabaseUpsert !== 'function' || typeof isSupabaseConfigured !== 'function' || !isSupabaseConfigured()) return Promise.resolve();
    const lockKey = String(rec._linkedLiftingKey || rec._clientKey || `${rec.tanggal || ''}|${rec.no_unit || ''}|${rec.shift || ''}|${rec.id || ''}`);
    const prevChain = _rentalBibSyncChain.get(lockKey) || Promise.resolve();
    const nextChain = prevChain.catch(() => { }).then(async () => {
        try {
            const payload = {
                tanggal: rec.tanggal,
                no_unit: rec.no_unit,
                shift: rec.shift || 'Shift 1',
                hm_awal: Number(rec.hm_awal || 0),
                hm_akhir: Number(rec.hm_akhir || 0),
                total_hm: Number(rec.total_hm || 0),
                hm_charge: Number(rec.hm_charge || 0),
                rental_rate: Math.max(0, Number(rec.rental_rate || 0)),
                total: Math.round(Number(rec.total || 0)),
                job: rec.job || '',
                operator: rec.operator || '',
                pic_dept: rec.pic_dept || '',
                updated_at: new Date().toISOString()
            };
            if (rec._persistedToCloud && Number(rec.id) > 0) {
                payload.id = Number(rec.id);
                await supabaseUpsert('rental_bib', [payload], 'id');
            } else {
                const saved = await supabaseUpsert('rental_bib', [payload], '', { returnData: true, returnCols: 'id' });
                if (Array.isArray(saved) && saved[0] && Number(saved[0].id) > 0) {
                    const oldId = String(rec.id);
                    rec.id = Number(saved[0].id);
                    rec._persistedToCloud = true;
                    if (rec._linkedLiftingKey) {
                        setRentalLiftingLink(rec._linkedLiftingKey, rec.id);
                    }
                    if (options.rowEl) {
                        updateRentalRowDomIdReferences(options.rowEl, oldId, String(rec.id));
                    } else if (oldId !== String(rec.id) && !options.skipRerender) {
                        renderRentalBibTable();
                    }
                }
            }
        } catch (err) {
            console.warn('Sinkronisasi rental_bib ke Supabase gagal:', err?.message || err);
        }
    });
    _rentalBibSyncChain.set(lockKey, nextChain);
    nextChain.finally(() => {
        if (_rentalBibSyncChain.get(lockKey) === nextChain) _rentalBibSyncChain.delete(lockKey);
    });
    return nextChain;
}

function updateRentalRowDomIdReferences(trEl, oldIdStr, newIdStr) {
    if (!trEl || !newIdStr) return;
    trEl.dataset.rentalRowId = newIdStr;
    trEl.querySelectorAll('[data-rental-edit], input[data-rental-inline]').forEach(el => {
        el.dataset.rentalId = newIdStr;
    });
    const unitBtn = trEl.querySelector('button[data-rental-unit-btn="1"]');
    if (unitBtn) {
        unitBtn.setAttribute('onclick', `openRentalDetailModal(${Number(newIdStr)})`);
    }
    const rowCb = trEl.querySelector('input.bulk-row-cb');
    if (rowCb) {
        rowCb.dataset.bulkKey = newIdStr;
    }
}

function startRentalInlineEdit(td) {
    if (!td || td.querySelector('input')) return;
    const field = td.dataset.rentalEdit;
    const rowId = td.dataset.rentalId || td.closest('tr')?.dataset.rentalRowId || '';
    const isTextField = field === 'pic_dept';
    const input = document.createElement('input');
    if (isTextField) {
        const rawText = String(td.dataset.val || '').trim();
        const displayVal = rawText === '-' ? '' : rawText;
        input.type = 'text';
        input.placeholder = 'PIC / Dept...';
        input.value = displayVal;
        input.dataset.prev = displayVal;
        input.className = 'w-[170px] px-2 py-1 rounded-xl border border-gray-300 bg-white text-[10px] text-gray-800 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500';
    } else {
        const val = parseFloat(td.dataset.val || '0') || 0;
        input.type = 'number';
        input.step = '0.01';
        input.min = '0';
        input.placeholder = '0.00';
        input.value = val > 0 ? val.toFixed(2) : '';
        input.dataset.prev = val.toFixed(2);
        input.className = 'w-[84px] px-2 py-1 rounded-xl border border-gray-300 bg-white font-mono text-[10px] text-gray-800 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500';
    }
    input.dataset.rentalInline = field;
    input.dataset.rentalId = rowId;
    input.addEventListener('keydown', (e) => handleRentalInlineKeydown(e, input));
    input.addEventListener('blur', () => finishRentalInlineEdit(input, td));
    td.textContent = '';
    td.appendChild(input);
    input.focus();
    input.select();
}

function finishRentalInlineEdit(input, td) {
    commitRentalInlineField(input);
    const trEl = td.closest('tr') || input.closest('tr');
    const field = td.dataset.rentalEdit;
    const cell = (trEl && trEl.querySelector(`[data-rental-edit="${field}"]`)) || td;
    if (cell.querySelector('input')) cell.textContent = '';
    if (field === 'pic_dept') {
        const txt = String(cell.dataset.val || '').trim();
        cell.textContent = txt || '-';
        return;
    }
    const v = parseFloat(cell.dataset.val || '0') || 0;
    cell.textContent = v > 0 ? v.toFixed(2) : '-';
}
function handleRentalInlineKeydown(event, inputEl) {
    if (event.key === 'Enter') {
        event.preventDefault();
        inputEl.blur();
    } else if (event.key === 'Escape') {
        event.preventDefault();
        inputEl.value = inputEl.dataset.prev ?? '';
        inputEl.blur();
    }
}

function commitRentalInlineField(inputEl) {
    if (!inputEl) return;
    const trEl = inputEl.closest('tr');
    const rawId = String(inputEl.dataset.rentalId || trEl?.dataset.rentalRowId || '');
    const field = String(inputEl.dataset.rentalInline || '');
    if (!rawId || !field) return;

    const isTextField = field === 'pic_dept';
    let cleanNum = 0;
    let cleanText = '';
    if (isTextField) {
        cleanText = String(inputEl.value ?? '').trim();
        const prevText = String(inputEl.dataset.prev ?? '').trim();
        if (cleanText === prevText) return;
    } else {
        const rawVal = String(inputEl.value ?? '').trim().replace(',', '.');
        const parsed = rawVal === '' ? 0 : parseFloat(rawVal);
        if (isNaN(parsed) || parsed < 0) {
            inputEl.value = inputEl.dataset.prev ?? '';
            showToast('Masukkan angka HM yang valid (>= 0).', 'error');
            return;
        }
        cleanNum = Number(parsed.toFixed(2));
        const prevNum = parseFloat(inputEl.dataset.prev || '0');
        if (Math.abs(cleanNum - (isNaN(prevNum) ? 0 : prevNum)) < 0.0001 && rawVal !== '') {
            inputEl.value = cleanNum > 0 ? cleanNum.toFixed(2) : '';
            return;
        }
    }

    let targetRec = null;
    const isAuto = rawId.startsWith('lift::');
    if (isAuto) {
        const merged = getMergedRentalBibRecords().find(item => String(item.id) === rawId);
        if (!merged) return;
        const nextId = rentalBibState.reduce((m, item) => Math.max(m, Number(item.id) || 0), 0) + 1;
        const lk = rawId.slice(6);
        targetRec = {
            id: nextId,
            _linkedLiftingKey: lk,
            tanggal: merged.tanggal,
            no_unit: merged.no_unit,
            shift: merged.shift || 'Shift 1',
            hm_awal: Number(merged.hm_awal || 0),
            hm_akhir: Number(merged.hm_akhir || 0),
            total_hm: Number(merged.total_hm || 0),
            hm_charge: Number(merged.hm_charge || 0),
            rental_rate: Math.max(0, Number(merged.rental_rate || lookupRentalRateForUnit(merged.no_unit) || 0)),
            total: Number(merged.total || 0),
            job: merged.job || '-',
            operator: merged.operator || '-',
            pic_dept: merged.pic_dept || '-'
        };
        rentalBibState.push(targetRec);
        setRentalLiftingLink(lk, nextId);
        updateRentalRowDomIdReferences(trEl, rawId, String(nextId));
    } else {
        targetRec = rentalBibState.find(item => Number(item.id) === Number(rawId));
        if (!targetRec) return;
    }

    if (field === 'pic_dept') {
        targetRec.pic_dept = cleanText || '-';
        if (trEl) {
            const picCell = trEl.querySelector('[data-rental-edit="pic_dept"]');
            if (picCell) {
                picCell.dataset.val = cleanText;
                if (!picCell.querySelector('input')) picCell.textContent = cleanText || '-';
            }
        }
        pushRentalBibRowToSupabase(targetRec, { rowEl: trEl, skipRerender: true });
        return;
    } else if (field === 'hm_awal') {
        targetRec.hm_awal = cleanNum;
    } else if (field === 'hm_akhir') {
        targetRec.hm_akhir = cleanNum;
    } else if (field === 'hm_charge') {
        targetRec.hm_charge = cleanNum;
    }

    if (field === 'hm_awal' || field === 'hm_akhir') {
        if (targetRec.hm_akhir > 0 && targetRec.hm_akhir < targetRec.hm_awal) {
            showToast('HM Akhir lebih kecil dari HM Awal (Total HM dihitung 0.00).', 'warning');
        }
        targetRec.total_hm = Number(Math.max(0, targetRec.hm_akhir - targetRec.hm_awal).toFixed(2));
        // HM Charge otomatis mengambil dari Master Data Unit bila masih kosong (tidak menimpa HM Charge Master/manual turun)
        if ((Number(targetRec.hm_charge) || 0) <= 0) {
            const masterHmCharge = lookupHmChargeForUnit(targetRec.no_unit);
            targetRec.hm_charge = masterHmCharge > 0 ? masterHmCharge : targetRec.total_hm;
        }
    }

    if (!targetRec.rental_rate) {
        const masterRate = lookupRentalRateForUnit(targetRec.no_unit);
        if (masterRate > 0) targetRec.rental_rate = masterRate;
    }
    targetRec.total = Math.round(Number(targetRec.hm_charge || 0) * Number(targetRec.rental_rate || 0));

    // Simpan nilai terbaru pada sel (teks polos) tanpa membongkar fokus sel yang sedang diedit
    if (trEl) {
        const setCellVal = (field, num) => {
            const td = trEl.querySelector(`[data-rental-edit="${field}"]`);
            if (!td) return;
            td.dataset.val = Number(num || 0).toFixed(2);
            if (!td.querySelector('input')) td.textContent = Number(num) > 0 ? Number(num).toFixed(2) : '-';
        };
        setCellVal('hm_awal', targetRec.hm_awal);
        setCellVal('hm_akhir', targetRec.hm_akhir);
        setCellVal('hm_charge', targetRec.hm_charge);
        const totalHmCell = trEl.querySelector('[data-rental-cell="total_hm"]');
        const rateCell = trEl.querySelector('[data-rental-cell="rental_rate"]');
        const totalCell = trEl.querySelector('[data-rental-cell="total"]');
        if (totalHmCell) totalHmCell.textContent = Number(targetRec.total_hm).toFixed(2);
        if (rateCell) rateCell.textContent = formatRupiah(targetRec.rental_rate);
        if (totalCell) totalCell.textContent = formatRupiah(targetRec.total);
    }

    pushRentalBibRowToSupabase(targetRec, { rowEl: trEl, skipRerender: true });
}

async function deleteRentalBibRowFromSupabase(id) {
    const numId = Number(id);
    if (!numId || isNaN(numId) || typeof supabaseDelete !== 'function' || typeof isSupabaseConfigured !== 'function' || !isSupabaseConfigured()) return;
    try {
        await supabaseDelete('rental_bib', `id=eq.${numId}`);
    } catch (err) {
        console.warn('Hapus rental_bib di Supabase gagal:', err?.message || err);
    }
}

function showAllMonthsRentalBib() {
    const mEl = document.getElementById('rental-filter-month');
    if (mEl) mEl.value = 'all';
    renderRentalBibTable();
}

function toggleRentalSort(column) {
    if (rentalSortState.column !== column) rentalSortState = { column, direction: 'desc' };
    else if (rentalSortState.direction === 'desc') rentalSortState.direction = 'asc';
    else rentalSortState = { column: null, direction: 'none' };

    document.querySelectorAll('[data-rental-sort-icon]').forEach(icon => {
        const col = icon.getAttribute('data-rental-sort-icon');
        icon.className = 'fa-solid text-[9px] transition-colors';
        if (rentalSortState.column === col && rentalSortState.direction === 'desc') icon.classList.add('fa-sort-down', 'text-teal-600');
        else if (rentalSortState.column === col && rentalSortState.direction === 'asc') icon.classList.add('fa-sort-up', 'text-teal-600');
        else icon.classList.add('fa-sort', 'text-gray-300');
    });
    renderRentalBibTable();
}

function renderRentalBibTable() {
    const tbody = document.getElementById('rental-bib-tbody');
    const badge = document.getElementById('rental-count-badge');
    if (!tbody) return;

    const query = (document.getElementById('rental-search')?.value || '').trim().toLowerCase();
    const monthVal = document.getElementById('rental-filter-month')?.value ?? 'all';
    const yearVal = document.getElementById('rental-filter-year')?.value ?? 'all';

    const allMerged = getMergedRentalBibRecords();
    let rows = allMerged.filter(item => {
        const d = new Date(item.tanggal + 'T00:00:00');
        if (monthVal !== 'all' && d.getMonth() !== parseInt(monthVal, 10)) return false;
        if (yearVal !== 'all' && d.getFullYear() !== parseInt(yearVal, 10)) return false;
        if (query) {
            const hay = `${item.tanggal} ${formatDateID(item.tanggal)} ${item.no_unit} ${item.shift} ${item.job} ${item.operator} ${item.pic_dept} ${item.isAutoLifting ? 'auto lifting' : ''}`.toLowerCase();
            if (!hay.includes(query)) return false;
        }
        return true;
    });

    if (badge) {
        const autoCount = rows.filter(r => r.isAutoLifting).length;
        badge.textContent = autoCount > 0
            ? `Total Record: ${rows.length} (${autoCount} dari Lifting)`
            : `Total Record: ${rows.length}`;
    }

    if (rentalSortState.column && rentalSortState.direction !== 'none') {
        const col = rentalSortState.column;
        const dir = rentalSortState.direction === 'asc' ? 1 : -1;
        const numericCols = ['hm_awal', 'hm_akhir', 'total_hm', 'hm_charge', 'rental_rate', 'total'];
        rows = [...rows].sort((a, b) => {
            if (numericCols.includes(col)) return ((Number(a[col]) || 0) - (Number(b[col]) || 0)) * dir;
            return String(a[col] || '').toLowerCase().localeCompare(String(b[col] || ''), 'id') * dir;
        });
    }

    if (rows.length === 0) {
        const hasOtherPeriod = !query && monthVal !== 'all' && allMerged.length > 0;
        const otherHint = hasOtherPeriod
            ? ` <span class="text-teal-700 font-semibold">Ditemukan ${allMerged.length} data Rental BIB di bulan lain.</span> <button type="button" onclick="showAllMonthsRentalBib()" class="ml-1 px-2 py-0.5 rounded-lg bg-teal-50 hover:bg-teal-100 text-teal-700 font-semibold border border-teal-200 transition-colors">Tampilkan Semua Bulan</button>`
            : '';
        tbody.innerHTML = `<tr><td colspan="13" class="py-10 text-center text-xs text-gray-400">Tidak ada data Rental BIB untuk periode/pencarian ini. Klik <strong>+ Tambah Rental</strong> untuk menambah data baru.${otherHint}</td></tr>`;
        return;
    }

    tbody.innerHTML = rows.map((r, idx) => {
        const shiftBadge = r.shift === 'Shift 2'
            ? '<span class="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700">Shift 2</span>'
            : '<span class="px-2 py-0.5 rounded-full bg-teal-100 text-teal-700">Shift 1</span>';
        const idStr = String(r.id);
        const idArg = r.isAutoLifting ? `'${escapeJsString(idStr)}'` : `${Number(r.id)}`;
        const sourceTag = r.isAutoLifting
            ? '<span class="ml-1.5 px-1.5 py-0.2 rounded bg-emerald-50 border border-emerald-200 text-emerald-700 text-[8.5px] font-semibold" title="Terekap otomatis dari Operasional Lifting (BIB / BOSTON). Ketik HM Awal & HM Akhir langsung di tabel atau klik No Unit.">Lifting</span>'
            : '';
        const hmAwalVal = Number(r.hm_awal) > 0 ? Number(r.hm_awal).toFixed(2) : '';
        const hmAkhirVal = Number(r.hm_akhir) > 0 ? Number(r.hm_akhir).toFixed(2) : '';
        const hmChargeVal = Number(r.hm_charge) > 0 ? Number(r.hm_charge).toFixed(2) : '';
        return `
                    <tr data-rental-row-id="${escapeHtml(idStr)}" class="bg-white even:bg-gray-50/60 hover:bg-teal-50/30 transition-colors">
                        <td class="py-3 px-3 text-center font-mono text-gray-500 whitespace-nowrap">${idx + 1}</td>
                        <td class="py-3 px-3 text-gray-600 whitespace-nowrap">${formatDateID(r.tanggal)}</td>
                        <td class="py-3 px-3 whitespace-nowrap">
                            <button
                                type="button"
                                data-rental-unit-btn="1"
                                onclick="openRentalDetailModal(${idArg})"
                                title="${r.isAutoLifting ? 'Data sinkron dari Operasional Lifting · klik untuk detail/tarif atau hapus' : 'Klik No Unit untuk edit atau hapus data rental'}"
                                class="font-mono font-semibold text-teal-600 hover:text-teal-800 hover:underline cursor-pointer"
                            >${escapeHtml(r.no_unit)}</button>${sourceTag}
                        </td>
                        <td class="py-3 px-3 whitespace-nowrap">${shiftBadge}</td>
                        <td data-rental-edit="hm_awal" data-rental-id="${escapeHtml(idStr)}" data-val="${Number(r.hm_awal || 0).toFixed(2)}" onclick="startRentalInlineEdit(this)" title="Klik untuk isi HM Awal" class="py-3 px-3 font-mono text-gray-700 whitespace-nowrap cursor-text">${Number(r.hm_awal || 0).toFixed(2) > 0 ? Number(Number(r.hm_awal || 0).toFixed(2)).toFixed(2) : '-'}</td>
                        <td data-rental-edit="hm_akhir" data-rental-id="${escapeHtml(idStr)}" data-val="${Number(r.hm_akhir || 0).toFixed(2)}" onclick="startRentalInlineEdit(this)" title="Klik untuk isi HM Akhir" class="py-3 px-3 font-mono text-gray-700 whitespace-nowrap cursor-text">${Number(r.hm_akhir || 0).toFixed(2) > 0 ? Number(Number(r.hm_akhir || 0).toFixed(2)).toFixed(2) : '-'}</td>
                        <td data-rental-cell="total_hm" class="py-3 px-3 font-mono font-semibold text-gray-800 whitespace-nowrap">${Number(r.total_hm).toFixed(2)}</td>
                        <td data-rental-edit="hm_charge" data-rental-id="${escapeHtml(idStr)}" data-val="${Number(r.hm_charge || 0).toFixed(2)}" onclick="startRentalInlineEdit(this)" title="Klik untuk isi HM Charge" class="py-3 px-3 font-mono font-semibold text-teal-700 whitespace-nowrap cursor-text">${Number(r.hm_charge || 0).toFixed(2) > 0 ? Number(Number(r.hm_charge || 0).toFixed(2)).toFixed(2) : '-'}</td>
                        <td data-rental-cell="rental_rate" class="py-3 px-3 font-mono text-gray-700 whitespace-nowrap">${formatRupiah(r.rental_rate)}</td>
                        <td data-rental-cell="total" class="py-3 px-3 font-mono font-bold text-gray-900 whitespace-nowrap">${formatRupiah(r.total)}</td>
                        <td class="py-3 px-3 text-gray-700 min-w-[180px]">${escapeHtml(r.job || '-')}</td>
                        <td class="py-3 px-3 text-gray-700 whitespace-nowrap">${escapeHtml(r.operator || '-')}</td>
                        <td data-rental-edit="pic_dept" data-rental-id="${escapeHtml(idStr)}" data-val="${escapeHtml(r.pic_dept && r.pic_dept !== '-' ? r.pic_dept : '')}" onclick="startRentalInlineEdit(this)" title="Klik untuk edit PIC/DEPT" class="py-3 px-3 text-gray-600 whitespace-nowrap cursor-text hover:text-teal-700">${escapeHtml(r.pic_dept || '-')}</td>
                    </tr>
                `;
    }).join('');
}

function populateRentalModalDatalists() {
    const unitList = document.getElementById('rental-unit-options');
    if (unitList) {
        unitList.innerHTML = komisioningState
            .map(u => `<option value="${escapeHtml(u.no_unit)}">${escapeHtml(u.model_tipe)} • HM Charge ${Number(u.hm_rate || 0).toFixed(2)} Jam • ${formatRupiah(u.rental_rate || 0)}/jam</option>`)
            .join('');
    }
    const opList = document.getElementById('rental-operator-options');
    if (opList) {
        opList.innerHTML = manpowerState
            .map(m => `<option value="${escapeHtml(m.nama)}">${escapeHtml(m.jabatan)}</option>`)
            .join('');
    }
}

function onRentalUnitInputChange() {
    const unitVal = (document.getElementById('rental-no-unit')?.value || '').trim();
    const chargeEl = document.getElementById('rental-hm-charge');
    const rateEl = document.getElementById('rental-rate');
    const hintEl = document.getElementById('rental-master-rate-hint');
    if (!unitVal) {
        if (hintEl) hintEl.classList.add('hidden');
        return;
    }
    const cleanVal = extractCleanUnitCodeForRental(unitVal);
    const unitObj = komisioningState.find(u => normalizeUnitKey(u.no_unit) === normalizeUnitKey(cleanVal));
    if (unitObj) {
        const masterCharge = Number(unitObj.hm_rate) || 0;
        const masterRate = Number(unitObj.rental_rate) || 0;
        if (chargeEl && masterCharge > 0 && !chargeEl.dataset.manualEdited) {
            chargeEl.value = masterCharge.toFixed(2);
            chargeEl.dataset.fromMaster = '1';
        }
        if (rateEl && masterRate > 0) {
            rateEl.value = String(masterRate);
        }
        if (hintEl && (masterCharge > 0 || masterRate > 0)) {
            const parts = [];
            if (masterCharge > 0) parts.push(`HM Charge ${masterCharge.toFixed(2)} Jam`);
            if (masterRate > 0) parts.push(`Tarif ${formatRupiah(masterRate)}/jam`);
            hintEl.textContent = `Otomatis dari Master Data (${unitObj.no_unit}): ${parts.join(' • ')}`;
            hintEl.classList.remove('hidden');
        } else if (hintEl) {
            hintEl.classList.add('hidden');
        }
        recalcRentalModalFields(false);
    } else if (hintEl) {
        hintEl.classList.add('hidden');
    }
}

function recalcRentalModalFields(syncChargeFromHm = false) {
    const hmAwal = parseFloat(document.getElementById('rental-hm-awal')?.value || '');
    const hmAkhir = parseFloat(document.getElementById('rental-hm-akhir')?.value || '');
    const totalHmEl = document.getElementById('rental-total-hm');
    const chargeEl = document.getElementById('rental-hm-charge');
    const rateEl = document.getElementById('rental-rate');
    const totalBiayaEl = document.getElementById('rental-total-biaya');

    let totalHm = 0;
    if (!isNaN(hmAwal) && !isNaN(hmAkhir)) {
        totalHm = Number(Math.max(0, hmAkhir - hmAwal).toFixed(2));
    }
    if (totalHmEl) totalHmEl.value = totalHm.toFixed(2);

    if (syncChargeFromHm && chargeEl && !chargeEl.dataset.manualEdited && !chargeEl.dataset.fromMaster) {
        const curCharge = parseFloat(chargeEl.value || '');
        if (isNaN(curCharge) || curCharge <= 0) {
            chargeEl.value = totalHm > 0 ? totalHm.toFixed(2) : '';
        }
    }

    const hmCharge = parseFloat(chargeEl?.value || '');
    const rate = parseFloat(rateEl?.value || '');
    const totalBiaya = (!isNaN(hmCharge) && !isNaN(rate)) ? Math.round(hmCharge * rate) : 0;
    if (totalBiayaEl) totalBiayaEl.value = formatRupiah(totalBiaya);
}

function openRentalModal() {
    const form = document.getElementById('form-rental-bib');
    if (form) form.reset();
    populateRentalModalDatalists();

    const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
    setVal('rental-edit-id', '');
    setVal('rental-tanggal', getTodayISO());
    setVal('rental-shift', 'Shift 1');
    setVal('rental-total-hm', '0.00');
    setVal('rental-total-biaya', 'Rp 0');

    const chargeEl = document.getElementById('rental-hm-charge');
    if (chargeEl) {
        delete chargeEl.dataset.manualEdited;
        delete chargeEl.dataset.fromMaster;
    }
    document.getElementById('rental-master-rate-hint')?.classList.add('hidden');

    const titleEl = document.getElementById('modal-rental-title');
    const subEl = document.getElementById('modal-rental-subtitle');
    const submitTxt = document.getElementById('btn-submit-rental-text');
    const delBtn = document.getElementById('btn-delete-rental');

    if (titleEl) titleEl.textContent = 'Tambah Data Rental BIB';
    if (subEl) subEl.textContent = 'Catat utilisasi sewa unit lifting area BIB';
    if (submitTxt) submitTxt.textContent = 'Simpan Data';
    if (delBtn) { delBtn.classList.add('hidden'); delBtn.classList.remove('inline-flex'); }

    const modal = document.getElementById('modal-rental-bib');
    if (modal) { modal.classList.remove('hidden'); modal.classList.add('flex'); }
}

function openRentalDetailModal(id) {
    const idStr = String(id ?? '');
    const allRecs = getMergedRentalBibRecords();
    const rec = allRecs.find(item => String(item.id) === idStr);
    if (!rec) return;
    populateRentalModalDatalists();

    const setVal = (elId, v) => { const el = document.getElementById(elId); if (el) el.value = v ?? ''; };
    setVal('rental-edit-id', String(rec.id));
    setVal('rental-tanggal', rec.tanggal);
    setVal('rental-no-unit', rec.no_unit);
    setVal('rental-shift', rec.shift || 'Shift 1');
    setVal('rental-hm-awal', Number(rec.hm_awal).toFixed(2));
    setVal('rental-hm-akhir', Number(rec.hm_akhir).toFixed(2));
    setVal('rental-hm-charge', Number(rec.hm_charge).toFixed(2));
    const rentalRateInputEl = document.getElementById('rental-rate');
    if (rentalRateInputEl) rentalRateInputEl.setAttribute('step', 'any');
    setVal('rental-rate', String(rec.rental_rate ?? 0));
    setVal('rental-job', rec.job);
    setVal('rental-operator', rec.operator);
    setVal('rental-pic-dept', rec.pic_dept);

    const chargeEl = document.getElementById('rental-hm-charge');
    if (chargeEl) {
        if (Number(rec.hm_charge) > 0) chargeEl.dataset.manualEdited = '1';
        else delete chargeEl.dataset.manualEdited;
    }

    recalcRentalModalFields(false);

    const titleEl = document.getElementById('modal-rental-title');
    const subEl = document.getElementById('modal-rental-subtitle');
    const submitTxt = document.getElementById('btn-submit-rental-text');
    const delBtn = document.getElementById('btn-delete-rental');

    if (titleEl) titleEl.textContent = rec.isAutoLifting
        ? `Detail Rental (Auto Lifting) · ${rec.no_unit}`
        : `Detail & Edit Rental BIB · ${rec.no_unit}`;
    if (subEl) subEl.textContent = rec.isAutoLifting
        ? `Sinkron Operasional Lifting • ${formatDateID(rec.tanggal)} • ${rec.shift} • ${rec.pic_dept}`
        : `${formatDateID(rec.tanggal)} • ${rec.shift} • ${rec.pic_dept}`;
    if (submitTxt) submitTxt.textContent = rec.isAutoLifting ? 'Simpan ke Rental BIB' : 'Simpan Perubahan';
    if (delBtn) { delBtn.classList.remove('hidden'); delBtn.classList.add('inline-flex'); }

    const modal = document.getElementById('modal-rental-bib');
    if (modal) { modal.classList.remove('hidden'); modal.classList.add('flex'); }
}

function closeRentalModal() {
    const modal = document.getElementById('modal-rental-bib');
    if (modal) { modal.classList.add('hidden'); modal.classList.remove('flex'); }
}

function handleRentalSubmit(event) {
    event.preventDefault();
    const getVal = (id) => (document.getElementById(id)?.value || '').trim();
    const editId = getVal('rental-edit-id');
    const tanggal = getVal('rental-tanggal');
    const noUnit = getVal('rental-no-unit').toUpperCase();
    const shift = getVal('rental-shift') || 'Shift 1';
    const hmAwal = parseFloat(getVal('rental-hm-awal'));
    const hmAkhir = parseFloat(getVal('rental-hm-akhir'));
    const hmCharge = parseFloat(getVal('rental-hm-charge'));
    const rentalRate = parseFloat(getVal('rental-rate'));
    const job = getVal('rental-job');
    const operator = getVal('rental-operator');
    const picDept = getVal('rental-pic-dept');

    if (!tanggal || !noUnit || isNaN(hmAwal) || isNaN(hmAkhir) || isNaN(hmCharge) || isNaN(rentalRate) || !job || !operator || !picDept) {
        showToast('Seluruh kolom wajib diisi dengan benar.', 'error');
        return;
    }
    if (hmAkhir < hmAwal) {
        showToast('HM Akhir tidak boleh lebih kecil dari HM Awal.', 'error');
        return;
    }

    const isFromAutoLifting = editId.startsWith('lift::');
    const totalHm = Number(Math.max(0, hmAkhir - hmAwal).toFixed(2));
    const total = Math.round(hmCharge * rentalRate);
    const payload = {
        tanggal,
        no_unit: noUnit,
        shift,
        hm_awal: Number(hmAwal.toFixed(2)),
        hm_akhir: Number(hmAkhir.toFixed(2)),
        total_hm: totalHm,
        hm_charge: Number(hmCharge.toFixed(2)),
        rental_rate: Math.max(0, Number(rentalRate || 0)),
        total,
        job,
        operator,
        pic_dept: picDept
    };

    const syncFilterAndRefresh = () => {
        const d = new Date(tanggal + 'T00:00:00');
        const mEl = document.getElementById('rental-filter-month');
        const yEl = document.getElementById('rental-filter-year');
        if (mEl && mEl.value !== 'all') mEl.value = String(d.getMonth());
        if (yEl && yEl.value !== 'all') yEl.value = String(d.getFullYear());
        renderRentalBibTable();
    };

    if (editId && !isFromAutoLifting) {
        const idx = rentalBibState.findIndex(item => Number(item.id) === Number(editId));
        if (idx !== -1) {
            rentalBibState[idx] = { ...rentalBibState[idx], ...payload };
            pushRentalBibRowToSupabase(rentalBibState[idx]);
        }
        closeRentalModal();
        syncFilterAndRefresh();
        showToast(`Data rental ${noUnit} berhasil diperbarui.`, 'success');
    } else {
        const nextId = rentalBibState.reduce((m, item) => Math.max(m, Number(item.id) || 0), 0) + 1;
        const newRec = { id: nextId, ...payload };
        if (isFromAutoLifting) {
            const lk = editId.slice(6);
            newRec._linkedLiftingKey = lk;
            setRentalLiftingLink(lk, nextId);
        }
        rentalBibState.push(newRec);
        pushRentalBibRowToSupabase(newRec);
        closeRentalModal();
        syncFilterAndRefresh();
        showToast(isFromAutoLifting
            ? `Data rental ${noUnit} dari Operasional Lifting berhasil disimpan.`
            : `Data rental ${noUnit} berhasil ditambahkan.`, 'success');
    }
}

function deleteRentalFromModal() {
    const editId = String(document.getElementById('rental-edit-id')?.value || '');
    const rec = getMergedRentalBibRecords().find(item => String(item.id) === editId);
    if (!rec) return;

    const isAuto = editId.startsWith('lift::');
    openConfirmDeleteModal({
        title: 'Konfirmasi Hapus Data Rental BIB',
        message: isAuto
            ? `Sembunyikan data sinkron Operasional Lifting unit <strong>${escapeHtml(rec.no_unit)}</strong> tanggal <strong>${formatDateID(rec.tanggal)}</strong> dari rekap Rental BIB? (Data asli di Operasional Lifting tetap utuh.)`
            : `Apakah Anda yakin ingin menghapus data rental unit <strong>${escapeHtml(rec.no_unit)}</strong> tanggal <strong>${formatDateID(rec.tanggal)}</strong> (${escapeHtml(rec.job)})?`,
        confirmText: 'Ya, Hapus Data',
        onConfirm: () => {
            if (isAuto) {
                addRentalLiftingDismissed(editId.slice(6));
            } else {
                if (typeof pushItemsToRecycleBin === 'function') pushItemsToRecycleBin('rental_bib', [rec]);
                const links = getRentalLiftingLinks();
                Object.entries(links).forEach(([lk, rid]) => {
                    if (Number(rid) === Number(editId)) {
                        setRentalLiftingLink(lk, null);
                        addRentalLiftingDismissed(lk);
                    }
                });
                rentalBibState = rentalBibState.filter(item => Number(item.id) !== Number(editId));
                deleteRentalBibRowFromSupabase(editId);
            }
            closeRentalModal();
            renderRentalBibTable();
            showToast(`Data rental ${rec.no_unit} telah dihapus.`, 'info');
        }
    });
}

/* ----- TIME FRAME BIG CRANE (TAMBAH SCHEDULE, TGL 1-30/31, STATUS & PLANNING/ACTUAL KLIK-EDIT, HAPUS VIA NO UNIT) ----- */
const CRANE_CODE_STYLE = {
    P: { label: 'P', title: 'Planning', cls: 'bg-yellow-300 text-gray-900 font-bold' },
    R: { label: 'R', title: 'Reschedule', cls: 'bg-amber-700 text-white font-bold' },
    A: { label: 'A', title: 'Action', cls: 'bg-emerald-600 text-white font-bold' },
    C: { label: 'C', title: 'Cancel', cls: 'bg-red-600 text-white font-bold' }
};

const CRANE_ROW_STATUS_ORDER = ['Schedule', 'Open', 'Planning', 'Progress', 'Done'];
const CRANE_ROW_STATUS_STYLE = {
    Schedule: 'bg-sky-100 text-sky-700 border border-sky-200',
    Open: 'bg-amber-100 text-amber-700 border border-amber-200',
    Planning: 'bg-yellow-100 text-amber-800 border border-yellow-200',
    Progress: 'bg-indigo-100 text-indigo-700 border border-indigo-200',
    Done: 'bg-emerald-100 text-emerald-700 border border-emerald-200'
};

async function pushBigCraneRowToSupabase(sched) {
    if (!sched) return;
    if (typeof schedulePersistLocalCache === 'function') schedulePersistLocalCache();
    if (typeof supabaseUpsert !== 'function' || typeof isSupabaseConfigured !== 'function' || !isSupabaseConfigured()) return;
    try {
        const payload = {
            no_unit: String(sched.no_unit || '').trim(),
            user_dept: String(sched.user || sched.user_dept || '').trim(),
            pekerjaan: String(sched.pekerjaan || '').trim(),
            lokasi: String(sched.lokasi || '').trim(),
            status: String(sched.status || 'Schedule').trim(),
            month_idx: Number(sched.month ?? sched.month_idx ?? 0),
            year: Number(sched.year || 2026),
            planning: sched.planning && typeof sched.planning === 'object' ? sched.planning : {},
            aktual: sched.aktual && typeof sched.aktual === 'object' ? sched.aktual : {},
            updated_at: new Date().toISOString()
        };
        if (sched._persistedToCloud && Number(sched.id) > 0) {
            payload.id = Number(sched.id);
            await supabaseUpsert('big_crane_timeframe', [payload], 'id', { returnData: false });
        } else {
            const saved = await supabaseUpsert('big_crane_timeframe', [payload], '', { returnData: true, returnCols: 'id' });
            if (Array.isArray(saved) && saved[0] && Number(saved[0].id) > 0) {
                sched.id = Number(saved[0].id);
                sched._persistedToCloud = true;
            }
        }
        if (typeof emitPantauRealtimeBroadcast === 'function') {
            emitPantauRealtimeBroadcast('big_crane_timeframe', 'UPSERT', { id: sched.id, no_unit: payload.no_unit });
        }
        if (typeof schedulePersistLocalCache === 'function') schedulePersistLocalCache();
    } catch (err) {
        console.warn('Sinkronisasi big_crane_timeframe ke Supabase gagal:', err?.message || err);
    }
}

async function deleteBigCraneRowsFromSupabase(ids = []) {
    if (typeof schedulePersistLocalCache === 'function') schedulePersistLocalCache();
    if (typeof supabaseDelete !== 'function' || typeof isSupabaseConfigured !== 'function' || !isSupabaseConfigured()) return;
    const numIds = Array.from(new Set((Array.isArray(ids) ? ids : [ids]).map(x => Number(x)).filter(n => Number.isFinite(n) && n > 0)));
    if (!numIds.length) return;
    try {
        for (let i = 0; i < numIds.length; i += 50) {
            const chunk = numIds.slice(i, i + 50);
            await supabaseDelete('big_crane_timeframe', `id=in.(${chunk.join(',')})`);
        }
        if (typeof emitPantauRealtimeBroadcast === 'function') {
            emitPantauRealtimeBroadcast('big_crane_timeframe', 'REFRESH', { count: numIds.length });
        }
    } catch (err) {
        console.warn('Hapus big_crane_timeframe di Supabase gagal:', err?.message || err);
    }
}
window.pushBigCraneRowToSupabase = pushBigCraneRowToSupabase;
window.deleteBigCraneRowsFromSupabase = deleteBigCraneRowsFromSupabase;

function cycleCraneRowStatus(scheduleId) {
    const sched = bigCraneTimeframeState.find(item => Number(item.id) === Number(scheduleId));
    if (!sched) return;

    const current = CRANE_ROW_STATUS_ORDER.includes(sched.status) ? sched.status : 'Schedule';
    const nextIdx = (CRANE_ROW_STATUS_ORDER.indexOf(current) + 1) % CRANE_ROW_STATUS_ORDER.length;
    sched.status = CRANE_ROW_STATUS_ORDER[nextIdx];
    renderBigCraneTimeframeTable();
    pushBigCraneRowToSupabase(sched);
}

function toggleCraneSort(column) {
    if (craneSortState.column !== column) {
        craneSortState = { column, direction: 'desc' };
    } else if (craneSortState.direction === 'desc') {
        craneSortState.direction = 'asc';
    } else {
        craneSortState = { column: null, direction: 'none' };
    }
    renderBigCraneTimeframeTable();
}

/**
 * Mengubah kode P / R / A / C pada sel tanggal secara langsung saat diklik.
 * Baris Planning berurutan: kosong -> P -> R -> C -> A -> kosong.
 * Baris Aktual berurutan: kosong -> A -> R -> C -> P -> kosong.
 */
function cycleCraneCellCode(scheduleId, rowType, dayNum) {
    const sched = bigCraneTimeframeState.find(item => Number(item.id) === Number(scheduleId));
    if (!sched) return;

    const bucket = rowType === 'aktual' ? (sched.aktual = sched.aktual || {}) : (sched.planning = sched.planning || {});
    const order = rowType === 'aktual' ? ['', 'A', 'R', 'C', 'P'] : ['', 'P', 'R', 'C', 'A'];
    const current = bucket[dayNum] || '';
    const nextCode = order[(order.indexOf(current) + 1) % order.length];

    if (nextCode) {
        bucket[dayNum] = nextCode;
    } else {
        delete bucket[dayNum];
    }
    renderBigCraneTimeframeTable();
    pushBigCraneRowToSupabase(sched);
}

function renderBigCraneTimeframeTable() {
    const thead = document.getElementById('crane-timeframe-thead');
    const tbody = document.getElementById('crane-timeframe-tbody');
    if (!thead || !tbody) return;

    const query = (document.getElementById('crane-search')?.value || '').trim().toLowerCase();
    const monthIdx = parseInt(document.getElementById('crane-filter-month')?.value ?? '10', 10);
    const year = parseInt(document.getElementById('crane-filter-year')?.value ?? '2026', 10);
    const daysInMonth = new Date(year, monthIdx + 1, 0).getDate();

    const getIconCls = (col) => {
        if (craneSortState.column === col && craneSortState.direction === 'desc') return 'fa-sort-down text-teal-600';
        if (craneSortState.column === col && craneSortState.direction === 'asc') return 'fa-sort-up text-teal-600';
        return 'fa-sort text-gray-300';
    };

    let dayHeaders = '';
    for (let d = 1; d <= daysInMonth; d++) {
        dayHeaders += `
                    <th onclick="toggleCraneSort('d${d}')" class="py-2.5 px-1.5 text-center font-normal cursor-pointer select-none hover:bg-gray-100 whitespace-nowrap bg-gray-50 border-b border-r border-gray-200/60 last:border-r-0 min-w-[34px]">
                        <div class="flex items-center justify-center gap-0.5"><span>${d}</span><i class="fa-solid ${getIconCls('d' + d)} text-[7px]"></i></div>
                    </th>
                `;
    }

    thead.innerHTML = `
                <tr class="bg-gray-50 text-[10px] font-normal text-gray-600">
                    <th onclick="toggleCraneSort('no_unit')" class="py-2.5 px-3 font-normal cursor-pointer select-none hover:bg-gray-100 transition-colors whitespace-nowrap sticky left-0 bg-gray-50 z-20 w-[86px] min-w-[86px] max-w-[86px] border-b border-r border-gray-200/80 shadow-[4px_0_8px_-4px_rgba(0,0,0,0.06)]">
                        <div class="flex items-center justify-between gap-1.5"><span>No Unit</span><i class="fa-solid ${getIconCls('no_unit')} text-[9px]"></i></div>
                    </th>
                    <th onclick="toggleCraneSort('user')" class="py-2.5 px-3 font-normal cursor-pointer select-none hover:bg-gray-100 transition-colors whitespace-nowrap bg-gray-50 border-b border-r border-gray-200/60 min-w-[130px]">
                        <div class="flex items-center justify-between gap-2"><span>User</span><i class="fa-solid ${getIconCls('user')} text-[9px]"></i></div>
                    </th>
                    <th onclick="toggleCraneSort('pekerjaan')" class="py-2.5 px-3 font-normal cursor-pointer select-none hover:bg-gray-100 transition-colors whitespace-nowrap bg-gray-50 border-b border-r border-gray-200/60 min-w-[175px]">
                        <div class="flex items-center justify-between gap-2"><span>Pekerjaan</span><i class="fa-solid ${getIconCls('pekerjaan')} text-[9px]"></i></div>
                    </th>
                    <th onclick="toggleCraneSort('lokasi')" class="py-2.5 px-3 font-normal cursor-pointer select-none hover:bg-gray-100 transition-colors whitespace-nowrap bg-gray-50 border-b border-r border-gray-200/60 min-w-[130px]">
                        <div class="flex items-center justify-between gap-2"><span>Lokasi</span><i class="fa-solid ${getIconCls('lokasi')} text-[9px]"></i></div>
                    </th>
                    <th onclick="toggleCraneSort('status')" class="py-2.5 px-2.5 text-center font-normal cursor-pointer select-none hover:bg-gray-100 transition-colors whitespace-nowrap bg-gray-50 border-b border-r border-gray-200/80 min-w-[92px]">
                        <div class="flex items-center justify-center gap-1.5"><span>Status</span><i class="fa-solid ${getIconCls('status')} text-[9px]"></i></div>
                    </th>
                    <th title="Planning / Actual" class="py-2.5 px-2.5 text-center font-normal whitespace-nowrap bg-gray-50 border-b border-r border-gray-200/80 min-w-[76px]">
                        <span>P/A</span>
                    </th>
                    ${dayHeaders}
                </tr>
            `;

    let rows = bigCraneTimeframeState.filter(item => {
        if (Number(item.month) !== monthIdx || Number(item.year) !== year) return false;
        if (query) {
            const hay = `${item.no_unit} ${item.user} ${item.pekerjaan} ${item.lokasi} ${item.status || ''}`.toLowerCase();
            if (!hay.includes(query)) return false;
        }
        return true;
    });

    if (craneSortState.column && craneSortState.direction !== 'none') {
        const col = craneSortState.column;
        const dir = craneSortState.direction === 'asc' ? 1 : -1;
        rows = [...rows].sort((a, b) => {
            if (/^d\d+$/.test(col)) {
                const dayNum = parseInt(col.slice(1), 10);
                const vA = (a.aktual?.[dayNum] || a.planning?.[dayNum] || '');
                const vB = (b.aktual?.[dayNum] || b.planning?.[dayNum] || '');
                return vA.localeCompare(vB, 'id') * dir;
            }
            return String(a[col] || '').toLowerCase().localeCompare(String(b[col] || ''), 'id') * dir;
        });
    }

    if (rows.length === 0) {
        tbody.innerHTML = `<tr><td colspan="${daysInMonth + 6}" class="py-10 text-center text-xs text-gray-400">Belum ada schedule Big Crane untuk ${MONTH_NAMES_ID[monthIdx]} ${year}. Klik <strong>+ Tambah Schedule</strong> untuk membuat jadwal baru.</td></tr>`;
        return;
    }

    const renderDayButton = (schedId, rowType, dayNum, code) => {
        const st = CRANE_CODE_STYLE[code];
        const btnCls = st
            ? `w-7 h-6 rounded ${st.cls} text-[9px] flex items-center justify-center mx-auto shadow-xs hover:opacity-85 transition-opacity cursor-pointer`
            : 'w-7 h-6 rounded text-gray-300 hover:bg-teal-50 hover:text-teal-600 text-[9px] flex items-center justify-center mx-auto transition-colors cursor-pointer';
        const tooltip = st
            ? `${rowType === 'planning' ? 'Planning' : 'Aktual'} Tgl ${dayNum}: ${st.title} (Klik untuk ubah)`
            : `${rowType === 'planning' ? 'Planning' : 'Aktual'} Tgl ${dayNum}: Kosong (Klik untuk isi kode)`;
        return `
                    <td class="py-1 px-0.5 text-center border-b ${rowType === 'aktual' ? 'border-gray-200/90' : 'border-gray-200/50'} border-r border-gray-200/55 last:border-r-0 whitespace-nowrap">
                        <button type="button" onclick="cycleCraneCellCode(${Number(schedId)}, '${rowType}', ${dayNum})" title="${tooltip}" class="${btnCls}">
                            ${st ? st.label : '·'}
                        </button>
                    </td>
                `;
    };

    tbody.innerHTML = rows.map((item, idx) => {
        const unitCode = String(item.no_unit || '').trim().toUpperCase();
        const bgBase = unitCode === 'GR501'
            ? 'bg-gray-50'
            : (unitCode === 'MC7001' ? 'bg-white' : (idx % 2 === 1 ? 'bg-gray-50' : 'bg-white'));
        let planCells = '';
        let actCells = '';
        for (let d = 1; d <= daysInMonth; d++) {
            planCells += renderDayButton(item.id, 'planning', d, item.planning?.[d] || '');
            actCells += renderDayButton(item.id, 'aktual', d, item.aktual?.[d] || '');
        }

        const rowStatus = CRANE_ROW_STATUS_ORDER.includes(item.status) ? item.status : 'Schedule';
        const statusBadgeCls = CRANE_ROW_STATUS_STYLE[rowStatus] || CRANE_ROW_STATUS_STYLE.Schedule;

        return `
                    <tr class="${bgBase} transition-colors">
                        <td rowspan="2" class="py-2.5 px-3 align-middle whitespace-nowrap sticky left-0 z-10 ${bgBase} w-[86px] min-w-[86px] max-w-[86px] border-b border-r border-gray-200/80 shadow-[4px_0_8px_-4px_rgba(0,0,0,0.06)]">
                            <button
                                type="button"
                                onclick="openCraneScheduleDetailModal(${Number(item.id)})"
                                title="Klik No Unit untuk edit detail schedule atau hapus baris"
                                class="font-mono font-semibold text-teal-600 hover:text-teal-800 hover:underline cursor-pointer"
                            >${escapeHtml(item.no_unit)}</button>
                        </td>
                        <td rowspan="2" class="py-2.5 px-3 align-middle text-gray-800 border-b border-r border-gray-200/60 whitespace-nowrap">${escapeHtml(item.user || '-')}</td>
                        <td rowspan="2" class="py-2.5 px-3 align-middle text-gray-700 border-b border-r border-gray-200/60 min-w-[175px]">${escapeHtml(item.pekerjaan || '-')}</td>
                        <td rowspan="2" class="py-2.5 px-3 align-middle text-gray-600 border-b border-r border-gray-200/60 whitespace-nowrap">${escapeHtml(item.lokasi || '-')}</td>
                        <td rowspan="2" class="py-2 px-2.5 text-center align-middle border-b border-r border-gray-200/80 whitespace-nowrap">
                            <button
                                type="button"
                                onclick="cycleCraneRowStatus(${Number(item.id)})"
                                title="Klik untuk ubah status (Schedule → Open → Planning → Progress → Done)"
                                class="inline-flex items-center justify-center px-2.5 py-0.5 rounded-full text-[9px] font-semibold cursor-pointer hover:ring-2 hover:ring-teal-300 transition-all ${statusBadgeCls}"
                            >${escapeHtml(rowStatus)}</button>
                        </td>
                        <td class="py-1.5 px-2.5 text-center border-b border-gray-200/50 border-r border-gray-200/80 whitespace-nowrap">
                            <span class="inline-block px-2 py-0.5 rounded bg-yellow-100 text-amber-800 text-[9px] font-semibold">Planning</span>
                        </td>
                        ${planCells}
                    </tr>
                    <tr class="${bgBase} transition-colors">
                        <td class="py-1.5 px-2.5 text-center border-b border-gray-200/90 border-r border-gray-200/80 whitespace-nowrap">
                            <span class="inline-block px-2 py-0.5 rounded bg-emerald-100 text-emerald-700 text-[9px] font-semibold">Actual</span>
                        </td>
                        ${actCells}
                    </tr>
                `;
    }).join('');
}

function openCraneScheduleModal() {
    const form = document.getElementById('form-crane-schedule');
    if (form) form.reset();

    const curMonth = document.getElementById('crane-filter-month')?.value ?? String(new Date().getMonth());
    const curYear = document.getElementById('crane-filter-year')?.value ?? String(new Date().getFullYear());
    const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };

    setVal('crane-edit-id', '');
    setVal('crane-no-unit', 'MC7001');
    setVal('crane-status', 'Schedule');
    setVal('crane-sched-month', curMonth);
    setVal('crane-sched-year', curYear);

    const titleEl = document.getElementById('modal-crane-title');
    const subEl = document.getElementById('modal-crane-subtitle');
    const submitTxt = document.getElementById('btn-submit-crane-text');
    const delBtn = document.getElementById('btn-delete-crane-schedule');
    const rangeWrap = document.getElementById('crane-plan-range-wrap');

    if (titleEl) titleEl.textContent = 'Tambah Schedule Big Crane';
    if (subEl) subEl.textContent = 'Buat jadwal planning unit MC7001 / GR501';
    if (submitTxt) submitTxt.textContent = 'Simpan Schedule';
    if (delBtn) { delBtn.classList.add('hidden'); delBtn.classList.remove('inline-flex'); }
    if (rangeWrap) rangeWrap.classList.remove('hidden');

    const modal = document.getElementById('modal-crane-schedule');
    if (modal) { modal.classList.remove('hidden'); modal.classList.add('flex'); }
}

function openCraneScheduleDetailModal(id) {
    const sched = bigCraneTimeframeState.find(item => Number(item.id) === Number(id));
    if (!sched) return;

    const setVal = (elId, v) => { const el = document.getElementById(elId); if (el) el.value = v ?? ''; };
    setVal('crane-edit-id', String(sched.id));
    setVal('crane-no-unit', sched.no_unit);
    setVal('crane-user-req', sched.user);
    setVal('crane-pekerjaan', sched.pekerjaan);
    setVal('crane-lokasi', sched.lokasi);
    setVal('crane-status', CRANE_ROW_STATUS_ORDER.includes(sched.status) ? sched.status : 'Schedule');
    setVal('crane-sched-month', String(sched.month));
    setVal('crane-sched-year', String(sched.year));
    setVal('crane-plan-start', '');
    setVal('crane-plan-end', '');

    const titleEl = document.getElementById('modal-crane-title');
    const subEl = document.getElementById('modal-crane-subtitle');
    const submitTxt = document.getElementById('btn-submit-crane-text');
    const delBtn = document.getElementById('btn-delete-crane-schedule');
    const rangeWrap = document.getElementById('crane-plan-range-wrap');

    if (titleEl) titleEl.textContent = `Detail & Edit Schedule · ${sched.no_unit}`;
    if (subEl) subEl.textContent = `${sched.user} • ${MONTH_NAMES_ID[sched.month]} ${sched.year}`;
    if (submitTxt) submitTxt.textContent = 'Simpan Perubahan';
    if (delBtn) { delBtn.classList.remove('hidden'); delBtn.classList.add('inline-flex'); }
    if (rangeWrap) rangeWrap.classList.add('hidden');

    const modal = document.getElementById('modal-crane-schedule');
    if (modal) { modal.classList.remove('hidden'); modal.classList.add('flex'); }
}

function closeCraneScheduleModal() {
    const modal = document.getElementById('modal-crane-schedule');
    if (modal) { modal.classList.add('hidden'); modal.classList.remove('flex'); }
}

function handleCraneScheduleSubmit(event) {
    event.preventDefault();
    const getVal = (id) => (document.getElementById(id)?.value || '').trim();
    const editId = getVal('crane-edit-id');
    const noUnit = getVal('crane-no-unit');
    const userReq = getVal('crane-user-req');
    const pekerjaan = getVal('crane-pekerjaan');
    const lokasi = getVal('crane-lokasi');
    const status = CRANE_ROW_STATUS_ORDER.includes(getVal('crane-status')) ? getVal('crane-status') : 'Schedule';
    const month = parseInt(getVal('crane-sched-month') || '10', 10);
    const year = parseInt(getVal('crane-sched-year') || '2026', 10);

    if (!noUnit || !userReq || !pekerjaan || !lokasi) {
        showToast('No Unit, User, Pekerjaan, dan Lokasi wajib diisi.', 'error');
        return;
    }

    if (editId) {
        const idx = bigCraneTimeframeState.findIndex(item => Number(item.id) === Number(editId));
        if (idx !== -1) {
            bigCraneTimeframeState[idx] = {
                ...bigCraneTimeframeState[idx],
                no_unit: noUnit,
                user: userReq,
                pekerjaan,
                lokasi,
                status,
                month,
                year
            };
            pushBigCraneRowToSupabase(bigCraneTimeframeState[idx]);
        }
        closeCraneScheduleModal();
        const mFilter = document.getElementById('crane-filter-month');
        const yFilter = document.getElementById('crane-filter-year');
        if (mFilter) mFilter.value = String(month);
        if (yFilter) yFilter.value = String(year);
        renderBigCraneTimeframeTable();
        showToast(`Schedule ${noUnit} berhasil diperbarui.`, 'success');
    } else {
        const daysInMonth = new Date(year, month + 1, 0).getDate();
        const startDay = parseInt(getVal('crane-plan-start'), 10);
        const endDay = parseInt(getVal('crane-plan-end'), 10);
        const planning = {};

        if (!isNaN(startDay) && startDay >= 1 && startDay <= daysInMonth) {
            const finalEnd = (!isNaN(endDay) && endDay >= startDay) ? Math.min(endDay, daysInMonth) : startDay;
            for (let d = startDay; d <= finalEnd; d++) {
                planning[d] = 'P';
            }
        }

        const nextId = bigCraneTimeframeState.reduce((m, item) => Math.max(m, Number(item.id) || 0), 0) + 1;
        const createdCrane = {
            id: nextId,
            no_unit: noUnit,
            user: userReq,
            pekerjaan,
            lokasi,
            status,
            month,
            year,
            planning,
            aktual: {}
        };
        bigCraneTimeframeState.push(createdCrane);
        pushBigCraneRowToSupabase(createdCrane);

        closeCraneScheduleModal();
        const mFilter = document.getElementById('crane-filter-month');
        const yFilter = document.getElementById('crane-filter-year');
        if (mFilter) mFilter.value = String(month);
        if (yFilter) yFilter.value = String(year);
        renderBigCraneTimeframeTable();
        showToast(`Schedule ${noUnit} ditambahkan. Klik sel tanggal untuk mengisi Planning / Aktual.`, 'success');
    }
}

function deleteCraneScheduleFromModal() {
    const editId = document.getElementById('crane-edit-id')?.value;
    const sched = bigCraneTimeframeState.find(item => Number(item.id) === Number(editId));
    if (!sched) return;

    openConfirmDeleteModal({
        title: 'Konfirmasi Hapus Schedule Big Crane',
        message: `Apakah Anda yakin ingin menghapus schedule unit <strong>${escapeHtml(sched.no_unit)}</strong> · ${escapeHtml(sched.pekerjaan)} (${escapeHtml(sched.user)})?`,
        confirmText: 'Ya, Hapus Schedule',
        onConfirm: () => {
            if (typeof pushItemsToRecycleBin === 'function') pushItemsToRecycleBin('crane_timeframe', [sched]);
            bigCraneTimeframeState = bigCraneTimeframeState.filter(item => Number(item.id) !== Number(editId));
            if (sched._persistedToCloud && Number(sched.id) > 0) {
                deleteBigCraneRowsFromSupabase([sched.id]);
            } else if (typeof schedulePersistLocalCache === 'function') {
                schedulePersistLocalCache();
            }
            closeCraneScheduleModal();
            renderBigCraneTimeframeTable();
            showToast(`Schedule unit ${sched.no_unit} telah dihapus.`, 'info');
        }
    });
}

/* ----- DATA KOMISIONING UNIT (SEARCH, TAMBAH, KLIK NO LAMBUNG DETAIL/EDIT/HAPUS) ----- */
function toggleKomisioningSort(column) {
    if (komisioningSortState.column !== column) {
        komisioningSortState = { column, direction: 'desc' };
    } else if (komisioningSortState.direction === 'desc') {
        komisioningSortState.direction = 'asc';
    } else {
        komisioningSortState = { column: null, direction: 'none' };
    }
    updateKomisioningSortIndicators();
    renderKomisioningTable();
}

function updateKomisioningSortIndicators() {
    document.querySelectorAll('[data-kom-sort-icon]').forEach(icon => {
        const col = icon.getAttribute('data-kom-sort-icon');
        icon.className = 'fa-solid text-[9px] transition-colors';
        if (komisioningSortState.column === col && komisioningSortState.direction === 'desc') {
            icon.classList.add('fa-sort-down', 'text-teal-600');
        } else if (komisioningSortState.column === col && komisioningSortState.direction === 'asc') {
            icon.classList.add('fa-sort-up', 'text-teal-600');
        } else {
            icon.classList.add('fa-sort', 'text-gray-300');
        }
    });
}

function isKomisioningLtwtOrLiftingUnit(unit) {
    if (!unit) return false;
    const grp = typeof getUnitCategoryGroup === 'function'
        ? getUnitCategoryGroup(unit.no_unit, unit.model_tipe, unit.kategori_unit)
        : '';
    return grp === 'lt_wt' || grp === 'lifting';
}

function renderKomisioningTable() {
    const tbody = document.getElementById('komisioning-table-body');
    if (!tbody) return;

    const query = (document.getElementById('komisioning-search')?.value || '').trim().toLowerCase();
    let rows = komisioningState.filter(u =>
        isKomisioningLtwtOrLiftingUnit(u) &&
        (!query || `${u.no_unit} ${u.model_tipe}`.toLowerCase().includes(query))
    );

    if (komisioningSortState.column && komisioningSortState.direction !== 'none') {
        const col = komisioningSortState.column;
        const dir = komisioningSortState.direction === 'asc' ? 1 : -1;
        rows = [...rows].sort((a, b) => {
            if (col.startsWith('KOMISIONING_')) {
                const dA = a[col] ? getDiffDaysFromToday(a[col]) : 999999;
                const dB = b[col] ? getDiffDaysFromToday(b[col]) : 999999;
                return (dA - dB) * dir;
            }
            return String(a[col] || '').toLowerCase().localeCompare(String(b[col] || ''), 'id') * dir;
        });
    }

    if (rows.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" class="py-10 text-center text-xs text-gray-400">Data komisioning unit tidak ditemukan.</td></tr>';
    } else {
        tbody.innerHTML = rows.map(unit => `
                    <tr class="bg-white even:bg-gray-50/60 hover:bg-teal-50/30 transition-colors">
                        <td class="py-3 px-4 whitespace-nowrap">
                            <button
                                type="button"
                                onclick="openKomisioningDetailModal(${Number(unit.id)})"
                                title="Klik No Lambung Unit untuk lihat detail, edit exp komisioning, atau hapus unit"
                                class="font-mono text-teal-600 hover:text-teal-800 hover:underline cursor-pointer"
                            >${escapeHtml(unit.no_unit)}</button>
                        </td>
                        <td class="py-3 px-4 text-gray-700 whitespace-nowrap">${escapeHtml(unit.model_tipe)}</td>
                        ${renderDocCellHtml('KOMISIONING_BIB', unit.KOMISIONING_BIB, Boolean(unit.KOMISIONING_BIB))}
                        ${renderDocCellHtml('KOMISIONING_TIA', unit.KOMISIONING_TIA, Boolean(unit.KOMISIONING_TIA))}
                        ${renderDocCellHtml('KOMISIONING_TMA', unit.KOMISIONING_TMA, Boolean(unit.KOMISIONING_TMA))}
                    </tr>
                `).join('');
    }

    // Sinkronisasi realtime ke Dokumen Analisis serta HM Unit & UA Unit
    renderDokumenAnalisis();
    renderHmUaTables();
}

let pendingExcelKomisioning = [];

function switchKomisioningModalMode(mode) {
    const formEl = document.getElementById('form-komisioning');
    const excelEl = document.getElementById('komisioning-excel-panel');
    const btnManual = document.getElementById('btn-kom-mode-manual');
    const btnExcel = document.getElementById('btn-kom-mode-excel');
    const activeCls = 'py-1.5 px-3 rounded-lg text-xs font-semibold bg-white text-teal-600 shadow-sm transition-all flex items-center justify-center gap-1.5';
    const inactiveCls = 'py-1.5 px-3 rounded-lg text-xs font-medium text-gray-600 hover:text-gray-800 transition-all flex items-center justify-center gap-1.5';

    if (mode === 'excel') {
        if (formEl) { formEl.classList.add('hidden'); formEl.classList.remove('flex'); }
        if (excelEl) { excelEl.classList.remove('hidden'); excelEl.classList.add('flex'); }
        if (btnManual) btnManual.className = inactiveCls;
        if (btnExcel) btnExcel.className = activeCls;
    } else {
        if (formEl) { formEl.classList.remove('hidden'); formEl.classList.add('flex'); }
        if (excelEl) { excelEl.classList.add('hidden'); excelEl.classList.remove('flex'); }
        if (btnManual) btnManual.className = activeCls;
        if (btnExcel) btnExcel.className = inactiveCls;
    }
}

function resetKomisioningExcelPanelState() {
    pendingExcelKomisioning = [];
    const fileEl = document.getElementById('kom-excel-file');
    const fnameEl = document.getElementById('kom-excel-filename');
    const sumEl = document.getElementById('kom-excel-summary');
    const previewEl = document.getElementById('kom-excel-preview');
    const impBtn = document.getElementById('btn-import-kom-excel');
    if (fileEl) fileEl.value = '';
    if (fnameEl) fnameEl.textContent = 'Pilih file Excel (.xlsx / .xls)';
    if (sumEl) {
        sumEl.textContent = '';
        sumEl.className = 'hidden mt-1.5 px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-semibold';
    }
    if (previewEl) {
        previewEl.innerHTML = '';
        previewEl.classList.add('hidden');
    }
    if (impBtn) impBtn.disabled = true;
}

function openKomisioningModal(initialMode = 'manual') {
    const form = document.getElementById('form-komisioning');
    if (form) form.reset();

    const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
    setVal('kom-edit-id', '');
    resetKomisioningExcelPanelState();

    const switcher = document.getElementById('kom-mode-switcher');
    const titleEl = document.getElementById('modal-komisioning-title');
    const subEl = document.getElementById('modal-komisioning-subtitle');
    const submitTxt = document.getElementById('btn-submit-komisioning-text');
    const delBtn = document.getElementById('btn-delete-komisioning');

    if (switcher) switcher.classList.remove('hidden');
    if (titleEl) titleEl.textContent = 'Tambah Unit Komisioning';
    if (subEl) subEl.textContent = 'Isi manual atau import massal dari Excel • Sinkron ke HM & UA';
    if (submitTxt) submitTxt.textContent = 'Simpan Unit';
    if (delBtn) { delBtn.classList.add('hidden'); delBtn.classList.remove('inline-flex'); }

    switchKomisioningModalMode(initialMode === 'excel' ? 'excel' : 'manual');

    const modal = document.getElementById('modal-komisioning');
    if (modal) {
        modal.classList.remove('hidden');
        modal.classList.add('flex');
    }
}

function openKomisioningDetailModal(id) {
    const unit = komisioningState.find(u => Number(u.id) === Number(id));
    if (!unit) return;

    const setVal = (elId, v) => { const el = document.getElementById(elId); if (el) el.value = v || ''; };
    setVal('kom-edit-id', String(unit.id));
    setVal('kom-no-unit', unit.no_unit);
    setVal('kom-model-tipe', unit.model_tipe);
    setVal('kom-exp-bib', unit.KOMISIONING_BIB);
    setVal('kom-exp-tia', unit.KOMISIONING_TIA);
    setVal('kom-exp-tma', unit.KOMISIONING_TMA);

    const switcher = document.getElementById('kom-mode-switcher');
    const titleEl = document.getElementById('modal-komisioning-title');
    const subEl = document.getElementById('modal-komisioning-subtitle');
    const submitTxt = document.getElementById('btn-submit-komisioning-text');
    const delBtn = document.getElementById('btn-delete-komisioning');

    if (switcher) switcher.classList.add('hidden');
    switchKomisioningModalMode('manual');

    if (titleEl) titleEl.textContent = `Detail & Edit Unit · ${unit.no_unit}`;
    if (subEl) subEl.textContent = `${unit.model_tipe} • Perubahan otomatis tersinkron ke HM & UA`;
    if (submitTxt) submitTxt.textContent = 'Simpan Perubahan';
    if (delBtn) { delBtn.classList.remove('hidden'); delBtn.classList.add('inline-flex'); }

    const modal = document.getElementById('modal-komisioning');
    if (modal) {
        modal.classList.remove('hidden');
        modal.classList.add('flex');
    }
}

function closeKomisioningModal() {
    const modal = document.getElementById('modal-komisioning');
    if (modal) {
        modal.classList.add('hidden');
        modal.classList.remove('flex');
    }
}

function handleKomisioningSubmit(event) {
    event.preventDefault();
    const getVal = (id) => (document.getElementById(id)?.value || '').trim();
    const editId = getVal('kom-edit-id');
    const noUnit = getVal('kom-no-unit').toUpperCase();
    const modelTipe = getVal('kom-model-tipe');

    if (!noUnit || !modelTipe) {
        showToast('No Lambung Unit dan Model / Tipe wajib diisi.', 'error');
        return;
    }

    const payload = {
        no_unit: noUnit,
        model_tipe: modelTipe,
        KOMISIONING_BIB: getVal('kom-exp-bib'),
        KOMISIONING_TIA: getVal('kom-exp-tia'),
        KOMISIONING_TMA: getVal('kom-exp-tma')
    };

    if (editId) {
        const idx = komisioningState.findIndex(u => Number(u.id) === Number(editId));
        if (idx !== -1) {
            const prevNoUnit = komisioningState[idx].no_unit;
            komisioningState[idx] = { ...komisioningState[idx], ...payload };
            if (typeof pushKomisioningRowsToSupabase === 'function') {
                pushKomisioningRowsToSupabase([komisioningState[idx]]);
            }
            if (prevNoUnit && normalizeUnitKey(prevNoUnit) !== normalizeUnitKey(noUnit) && typeof deleteKomisioningFromSupabase === 'function') {
                deleteKomisioningFromSupabase(prevNoUnit);
            }
        }
        closeKomisioningModal();
        syncAllMasterConnections(false);
        showToast(`Data komisioning unit ${noUnit} berhasil diperbarui.`, 'success');
    } else {
        const isDup = komisioningState.some(u => normalizeUnitKey(u.no_unit) === normalizeUnitKey(noUnit));
        if (isDup) {
            showToast(`Unit ${noUnit} sudah terdaftar di Data Komisioning Unit.`, 'error');
            return;
        }
        const nextId = komisioningState.reduce((m, u) => Math.max(m, Number(u.id) || 0), 0) + 1;
        const created = {
            id: nextId,
            kategori_unit: getUnitCategoryGroup(noUnit, modelTipe),
            hm_rate: 10.0,
            rental_rate: 0,
            media_links: {},
            ...payload
        };
        komisioningState.push(created);
        if (typeof pushKomisioningRowsToSupabase === 'function') {
            pushKomisioningRowsToSupabase([created]);
        }
        closeKomisioningModal();
        syncAllMasterConnections(false);
        showToast(`Unit ${noUnit} ditambahkan & otomatis tampil di HM Unit, UA Unit, dan Master Data.`, 'success');
    }
}

function deleteKomisioningFromModal() {
    const editId = document.getElementById('kom-edit-id')?.value;
    const unit = komisioningState.find(u => Number(u.id) === Number(editId));
    if (!unit) return;

    openConfirmDeleteModal({
        title: 'Konfirmasi Hapus Unit Komisioning',
        message: `Apakah Anda yakin ingin menghapus unit <strong>${escapeHtml(unit.no_unit)}</strong> (${escapeHtml(unit.model_tipe)})? Unit ini juga akan otomatis terhapus dari daftar <strong>HM Unit</strong>, <strong>UA Unit</strong>, dan <strong>Master Data</strong>.`,
        confirmText: 'Ya, Hapus Unit',
        onConfirm: () => {
            if (typeof pushItemsToRecycleBin === 'function') pushItemsToRecycleBin('komisioning', [unit]);
            komisioningState = komisioningState.filter(u => Number(u.id) !== Number(editId));
            if (typeof deleteKomisioningFromSupabase === 'function') {
                deleteKomisioningFromSupabase(unit.no_unit);
            }
            closeKomisioningModal();
            syncAllMasterConnections(false);
            showToast(`Unit ${unit.no_unit} dihapus dari Komisioning, HM Unit, UA Unit & Master Data.`, 'info');
        }
    });
}

function downloadKomisioningExcelTemplate() {
    if (typeof XLSX === 'undefined') {
        showToast('Library Excel (SheetJS) belum termuat.', 'error');
        return;
    }
    const headers = [[
        'No Unit', 'Model / Tipe Unit', 'Komisioning BIB', 'Komisioning TIA', 'Komisioning TMA'
    ]];
    const worksheet = XLSX.utils.aoa_to_sheet(headers);
    worksheet['!cols'] = [
        { wch: 16 }, { wch: 28 }, { wch: 18 }, { wch: 18 }, { wch: 18 }
    ];
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Template Komisioning');
    XLSX.writeFile(workbook, 'Template_Komisioning_Unit_PANTAU_SE.xlsx');
    showToast('Template Excel Data Komisioning Unit berhasil diunduh.', 'success');
}

function downloadKomisioningExcel() {
    if (typeof XLSX === 'undefined') {
        showToast('Library Excel (SheetJS) belum termuat.', 'error');
        return;
    }

    const query = (document.getElementById('komisioning-search')?.value || '').trim().toLowerCase();
    let rows = komisioningState.filter(u =>
        isKomisioningLtwtOrLiftingUnit(u) &&
        (!query || `${u.no_unit} ${u.model_tipe}`.toLowerCase().includes(query))
    );

    if (komisioningSortState.column && komisioningSortState.direction !== 'none') {
        const col = komisioningSortState.column;
        const dir = komisioningSortState.direction === 'asc' ? 1 : -1;
        rows = [...rows].sort((a, b) => {
            if (col.startsWith('KOMISIONING_')) {
                const dA = a[col] ? getDiffDaysFromToday(a[col]) : 999999;
                const dB = b[col] ? getDiffDaysFromToday(b[col]) : 999999;
                return (dA - dB) * dir;
            }
            return String(a[col] || '').toLowerCase().localeCompare(String(b[col] || ''), 'id') * dir;
        });
    }

    if (!rows.length) {
        showToast('Tidak ada Data Komisioning Unit untuk diunduh.', 'info');
        return;
    }

    const headers = [
        'No', 'No Unit', 'Model / Tipe Unit', 'Komisioning BIB', 'Komisioning TIA', 'Komisioning TMA'
    ];
    const aoa = [
        headers,
        ...rows.map((u, idx) => [
            idx + 1,
            u.no_unit || '',
            u.model_tipe || '',
            u.KOMISIONING_BIB || '',
            u.KOMISIONING_TIA || '',
            u.KOMISIONING_TMA || ''
        ])
    ];

    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = [
        { wch: 5 }, { wch: 16 }, { wch: 28 }, { wch: 18 }, { wch: 18 }, { wch: 18 }
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Komisioning Unit');
    XLSX.writeFile(wb, `Data_Komisioning_Unit_PANTAU_SE_${getTodayISO()}.xlsx`);
    showToast(`Berhasil mengunduh Data Komisioning Unit (${rows.length} unit) ke Excel.`, 'success');
}

function parseOptionalKomNumber(val) {
    if (val === null || val === undefined || val === '') return null;
    const cleaned = String(val).replace(/,/g, '.').replace(/[^0-9.\-]/g, '').trim();
    if (!cleaned) return null;
    const num = Number(cleaned);
    return Number.isFinite(num) ? num : null;
}

function handleKomisioningExcelFileChange(event) {
    const file = event.target?.files?.[0];
    if (!file) return;
    if (typeof XLSX === 'undefined') {
        showToast('Library Excel (SheetJS) belum termuat.', 'error');
        return;
    }

    const nameEl = document.getElementById('kom-excel-filename');
    const sumEl = document.getElementById('kom-excel-summary');
    const previewEl = document.getElementById('kom-excel-preview');
    const importBtn = document.getElementById('btn-import-kom-excel');
    if (nameEl) nameEl.textContent = file.name;

    const reader = new FileReader();
    reader.onload = function (e) {
        try {
            const data = new Uint8Array(e.target.result);
            const wb = XLSX.read(data, { type: 'array' });
            const ws = wb.Sheets[wb.SheetNames[0]];
            const rows = XLSX.utils.sheet_to_json(ws, { defval: '' });

            const dedupMap = new Map();
            rows.forEach(row => {
                const rawUnit = String(findRowValueByAliases(row, [
                    'No Unit', 'No Lambung / No Unit', 'No Lambung', 'No. Unit',
                    'Unit', 'Kode Unit', 'Code Unit', 'NO UNIT'
                ]) || '').trim().toUpperCase();
                if (!rawUnit || rawUnit === '-') return;

                const modelTipe = String(findRowValueByAliases(row, [
                    'Model / Tipe Unit', 'Model / Tipe', 'Model/Tipe', 'Model',
                    'Tipe Unit', 'Tipe', 'Type', 'Jenis Unit', 'MODEL / TIPE'
                ]) || '').trim();

                const bib = normalizeExcelDate(findRowValueByAliases(row, [
                    'Komisioning BIB', 'KOMISIONING BIB', 'Komisioning_BIB',
                    'Exp BIB', 'Expired BIB', 'Tgl Exp BIB', 'BIB'
                ]));
                const tia = normalizeExcelDate(findRowValueByAliases(row, [
                    'Komisioning TIA', 'KOMISIONING TIA', 'Komisioning_TIA',
                    'Exp TIA', 'Expired TIA', 'Tgl Exp TIA', 'TIA'
                ]));
                const tma = normalizeExcelDate(findRowValueByAliases(row, [
                    'Komisioning TMA', 'KOMISIONING TMA', 'Komisioning_TMA',
                    'Exp TMA', 'Expired TMA', 'Tgl Exp TMA', 'TMA'
                ]));

                const kategoriRaw = normalizeMasterUnitKategori(findRowValueByAliases(row, ['Kategori Unit', 'Kategori']) || '');
                const hmRate = parseOptionalKomNumber(findRowValueByAliases(row, ['HM Charge', 'HM Charge (Jam)', 'HM Rate', 'Target HM', 'Rate HM']));
                const rentalRate = parseOptionalKomNumber(findRowValueByAliases(row, ['Rental Rate', 'Tarif Rental']));

                const key = normalizeUnitKey(rawUnit);
                dedupMap.set(key, {
                    no_unit: key || rawUnit,
                    model_tipe: modelTipe,
                    kategori_unit: kategoriRaw || '',
                    hm_rate: (hmRate !== null && hmRate > 0) ? hmRate : null,
                    rental_rate: (rentalRate !== null && rentalRate >= 0) ? rentalRate : null,
                    KOMISIONING_BIB: bib,
                    KOMISIONING_TIA: tia,
                    KOMISIONING_TMA: tma
                });
            });

            pendingExcelKomisioning = Array.from(dedupMap.values());

            if (sumEl) {
                if (pendingExcelKomisioning.length > 0) {
                    sumEl.textContent = `${pendingExcelKomisioning.length} unit valid siap diimport`;
                    sumEl.className = 'mt-1.5 px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-semibold';
                } else {
                    sumEl.textContent = 'Tidak ada baris No Unit yang valid ditemukan';
                    sumEl.className = 'mt-1.5 px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-700 text-[10px] font-semibold';
                }
            }

            if (previewEl) {
                if (pendingExcelKomisioning.length > 0) {
                    const sample = pendingExcelKomisioning.slice(0, 5);
                    const moreCount = pendingExcelKomisioning.length - sample.length;
                    previewEl.innerHTML = `
                        <div class="px-3 py-1.5 bg-gray-50 border-b border-gray-100 flex items-center justify-between">
                            <span class="text-[10px] font-bold text-gray-700">Pratinjau Data (${pendingExcelKomisioning.length} unit)</span>
                            ${moreCount > 0 ? `<span class="text-[9px] text-gray-500">+${moreCount} unit lainnya</span>` : ''}
                        </div>
                        <div class="overflow-x-auto">
                            <table class="w-full text-left border-collapse text-[10px]">
                                <thead>
                                    <tr class="bg-gray-50/70 border-b border-gray-100 text-[9px] text-gray-500">
                                        <th class="py-1.5 px-2.5 font-semibold whitespace-nowrap">NO UNIT</th>
                                        <th class="py-1.5 px-2.5 font-semibold whitespace-nowrap">MODEL / TIPE</th>
                                        <th class="py-1.5 px-2.5 font-semibold whitespace-nowrap">BIB</th>
                                        <th class="py-1.5 px-2.5 font-semibold whitespace-nowrap">TIA</th>
                                        <th class="py-1.5 px-2.5 font-semibold whitespace-nowrap">TMA</th>
                                    </tr>
                                </thead>
                                <tbody class="divide-y divide-gray-100">
                                    ${sample.map(u => `
                                        <tr class="bg-white">
                                            <td class="py-1.5 px-2.5 font-mono font-semibold text-teal-700 whitespace-nowrap">${escapeHtml(u.no_unit)}</td>
                                            <td class="py-1.5 px-2.5 text-gray-700 whitespace-nowrap">${escapeHtml(u.model_tipe || '-')}</td>
                                            <td class="py-1.5 px-2.5 text-gray-600 whitespace-nowrap">${escapeHtml(u.KOMISIONING_BIB || '-')}</td>
                                            <td class="py-1.5 px-2.5 text-gray-600 whitespace-nowrap">${escapeHtml(u.KOMISIONING_TIA || '-')}</td>
                                            <td class="py-1.5 px-2.5 text-gray-600 whitespace-nowrap">${escapeHtml(u.KOMISIONING_TMA || '-')}</td>
                                        </tr>
                                    `).join('')}
                                </tbody>
                            </table>
                        </div>
                    `;
                    previewEl.classList.remove('hidden');
                } else {
                    previewEl.innerHTML = '';
                    previewEl.classList.add('hidden');
                }
            }

            if (importBtn) importBtn.disabled = pendingExcelKomisioning.length === 0;
        } catch (err) {
            console.error('Gagal membaca Excel Komisioning:', err);
            pendingExcelKomisioning = [];
            if (sumEl) {
                sumEl.textContent = 'File Excel gagal dibaca. Pastikan format .xlsx / .xls valid.';
                sumEl.className = 'mt-1.5 px-2.5 py-0.5 rounded-full bg-red-100 text-red-700 text-[10px] font-semibold';
            }
            if (previewEl) { previewEl.innerHTML = ''; previewEl.classList.add('hidden'); }
            if (importBtn) importBtn.disabled = true;
            showToast('File Excel Komisioning Unit gagal dibaca.', 'error');
        }
    };
    reader.readAsArrayBuffer(file);
}

async function handleKomisioningExcelImport() {
    if (!pendingExcelKomisioning.length) return;
    const saveMode = document.getElementById('kom-excel-save-mode')?.value || 'overwrite';

    const task = async () => {
        let added = 0;
        let updated = 0;
        let skipped = 0;
        const affectedUnits = [];

        pendingExcelKomisioning.forEach(item => {
            const existingIdx = komisioningState.findIndex(u => normalizeUnitKey(u.no_unit) === normalizeUnitKey(item.no_unit));
            if (existingIdx !== -1) {
                if (saveMode === 'append') {
                    skipped++;
                    return;
                }
                const prev = komisioningState[existingIdx];
                const nextModel = item.model_tipe || prev.model_tipe || '';
                const merged = {
                    ...prev,
                    no_unit: item.no_unit,
                    model_tipe: nextModel,
                    kategori_unit: item.kategori_unit || prev.kategori_unit || getUnitCategoryGroup(item.no_unit, nextModel),
                    hm_rate: item.hm_rate !== null ? item.hm_rate : Number(prev.hm_rate ?? 10.0),
                    rental_rate: item.rental_rate !== null ? item.rental_rate : Number(prev.rental_rate ?? 0),
                    KOMISIONING_BIB: item.KOMISIONING_BIB || prev.KOMISIONING_BIB || '',
                    KOMISIONING_TIA: item.KOMISIONING_TIA || prev.KOMISIONING_TIA || '',
                    KOMISIONING_TMA: item.KOMISIONING_TMA || prev.KOMISIONING_TMA || ''
                };
                komisioningState[existingIdx] = merged;
                affectedUnits.push(merged);
                updated++;
            } else {
                const nextId = komisioningState.reduce((m, u) => Math.max(m, Number(u.id) || 0), 0) + 1;
                const created = {
                    id: nextId,
                    no_unit: item.no_unit,
                    model_tipe: item.model_tipe || '-',
                    kategori_unit: item.kategori_unit || getUnitCategoryGroup(item.no_unit, item.model_tipe || ''),
                    hm_rate: item.hm_rate !== null ? item.hm_rate : 10.0,
                    rental_rate: item.rental_rate !== null ? item.rental_rate : 0,
                    KOMISIONING_BIB: item.KOMISIONING_BIB,
                    KOMISIONING_TIA: item.KOMISIONING_TIA,
                    KOMISIONING_TMA: item.KOMISIONING_TMA,
                    media_links: {}
                };
                komisioningState.push(created);
                affectedUnits.push(created);
                added++;
            }
        });

        pendingExcelKomisioning = [];
        if (affectedUnits.length && typeof pushKomisioningRowsToSupabase === 'function') {
            const ok = await pushKomisioningRowsToSupabase(affectedUnits);
            if (ok === null && typeof isSupabaseConfigured === 'function' && isSupabaseConfigured()) {
                alert('Peringatan: Data Komisioning Unit gagal tersimpan ke Supabase. Periksa koneksi internet Anda lalu coba upload ulang.');
            }
        }
        if (typeof finishUploadProgressVisual === 'function') await finishUploadProgressVisual('Data Komisioning tersimpan!');
        closeKomisioningModal();
        if (typeof syncAllMasterConnections === 'function') syncAllMasterConnections(false);
        else renderKomisioningTable();
        showToast(formatUploadResultToast('Data Komisioning Unit', { added, updated, skipped }, saveMode), (added + updated) > 0 ? 'success' : 'info');
    };

    if (typeof runWithUploadButtonLoading === 'function') {
        await runWithUploadButtonLoading('btn-import-kom-excel', task, 'Menyimpan ke Supabase...');
    } else {
        await task();
    }
}

/* ============================================================
   DESKTOP SIDEBAR MENU SEARCH (DI BAWAH LOGO PANTAUSE)
   ============================================================ */
function filterDesktopSidebarMenu(rawQuery) {
    const sidebar = document.getElementById('desktop-sidebar');
    const nav = sidebar ? sidebar.querySelector('nav.sidebar-nav-scroll') : null;
    if (!nav) return;

    const q = String(rawQuery || '').trim().toLowerCase();
    const clearBtn = document.getElementById('desktop-sidebar-search-clear');
    if (clearBtn) clearBtn.classList.toggle('hidden', q.length === 0);

    const caption = nav.querySelector('.sidebar-menu-caption');
    const emptyEl = document.getElementById('desktop-sidebar-search-empty');
    const children = Array.from(nav.children).filter(el =>
        el !== caption && el !== emptyEl && !el.matches('hr')
    );

    if (!q) {
        children.forEach(el => {
            el.removeAttribute('data-menu-search-hidden');
            el.querySelectorAll('[data-menu-search-hidden]').forEach(n => n.removeAttribute('data-menu-search-hidden'));
            el.querySelectorAll('[data-menu-search-expanded]').forEach(n => n.removeAttribute('data-menu-search-expanded'));
        });
        if (emptyEl) emptyEl.classList.add('hidden');
        return;
    }

    let visibleCount = 0;
    children.forEach(el => {
        if (el.classList.contains('hidden')) return;

        // Top-level standalone button (Beranda, Master Data, Tema, dll.)
        if (el.tagName === 'BUTTON') {
            const label = String(el.textContent || '').toLowerCase();
            const isMatch = label.includes(q);
            if (isMatch) {
                el.removeAttribute('data-menu-search-hidden');
                visibleCount++;
            } else {
                el.setAttribute('data-menu-search-hidden', '1');
            }
            return;
        }

        // Expandable sidebar group (Dashboard, Data Manpower, Performa, Utilitas, Operasional, Roster)
        const mainBtn = el.querySelector(':scope > button.nav-sidebar-item');
        const submenu = el.querySelector(':scope > [id$="-submenu"]');
        if (!mainBtn || mainBtn.classList.contains('hidden')) return;

        const parentLabel = String(mainBtn.textContent || '').toLowerCase();
        const parentMatch = parentLabel.includes(q);
        const subBtns = submenu
            ? Array.from(submenu.querySelectorAll('button')).filter(b => !b.classList.contains('hidden'))
            : [];

        let matchedSubCount = 0;
        subBtns.forEach(subBtn => {
            const subLabel = String(subBtn.textContent || '').toLowerCase();
            const subMatch = parentMatch || subLabel.includes(q);
            if (subMatch) {
                subBtn.removeAttribute('data-menu-search-hidden');
                matchedSubCount++;
            } else {
                subBtn.setAttribute('data-menu-search-hidden', '1');
            }
        });

        if (parentMatch || matchedSubCount > 0) {
            el.removeAttribute('data-menu-search-hidden');
            if (submenu && subBtns.length > 0) {
                submenu.setAttribute('data-menu-search-expanded', '1');
            }
            visibleCount++;
        } else {
            el.setAttribute('data-menu-search-hidden', '1');
            if (submenu) submenu.removeAttribute('data-menu-search-expanded');
        }
    });

    if (emptyEl) emptyEl.classList.toggle('hidden', visibleCount > 0);
}

function clearDesktopSidebarMenuSearch(focusBack = false) {
    const input = document.getElementById('desktop-sidebar-menu-search');
    if (input) {
        input.value = '';
        if (focusBack) input.focus();
    }
    filterDesktopSidebarMenu('');
}

function initDesktopSidebarMenuSearch() {
    const sidebar = document.getElementById('desktop-sidebar');
    if (!sidebar || document.getElementById('desktop-sidebar-search-wrap')) return;
    const nav = sidebar.querySelector('nav.sidebar-nav-scroll');
    if (!nav) return;

    const wrap = document.createElement('div');
    wrap.id = 'desktop-sidebar-search-wrap';
    wrap.className = 'sidebar-menu-search-wrap shrink-0 px-2.5 pt-2.5 pb-1';
    wrap.innerHTML = `
        <div class="sidebar-menu-search-box relative flex items-center">
            <i class="fa-solid fa-magnifying-glass sidebar-menu-search-icon absolute left-2.5 text-[11px] pointer-events-none"></i>
            <input id="desktop-sidebar-menu-search" type="text" autocomplete="off" spellcheck="false"
                placeholder="Cari menu..." aria-label="Cari menu sidebar"
                class="sidebar-menu-search-input w-full pl-7 pr-6 py-1.5 rounded-xl text-xs focus:outline-none transition-all">
            <button type="button" id="desktop-sidebar-search-clear" title="Hapus pencarian"
                class="hidden absolute right-1.5 w-4 h-4 rounded-full inline-flex items-center justify-center text-[10px] opacity-70 hover:opacity-100 focus:outline-none">
                <i class="fa-solid fa-xmark"></i>
            </button>
        </div>
    `;
    sidebar.insertBefore(wrap, nav);

    let emptyEl = document.getElementById('desktop-sidebar-search-empty');
    if (!emptyEl) {
        emptyEl = document.createElement('div');
        emptyEl.id = 'desktop-sidebar-search-empty';
        emptyEl.className = 'hidden px-2.5 py-4 text-center text-[11px] text-gray-400';
        emptyEl.innerHTML = '<i class="fa-solid fa-magnifying-glass block mb-1 opacity-50"></i>Menu tidak ditemukan';
        nav.appendChild(emptyEl);
    }

    const input = document.getElementById('desktop-sidebar-menu-search');
    const clearBtn = document.getElementById('desktop-sidebar-search-clear');
    if (input) {
        input.addEventListener('input', (e) => filterDesktopSidebarMenu(e.target.value));
        input.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                e.preventDefault();
                clearDesktopSidebarMenuSearch(false);
                input.blur();
            } else if (e.key === 'Enter') {
                e.preventDefault();
                const firstSub = nav.querySelector('[data-menu-search-expanded="1"] button:not(.hidden):not([data-menu-search-hidden="1"])');
                const firstMain = nav.querySelector(':scope > button.nav-sidebar-item:not(.hidden):not([data-menu-search-hidden="1"]), :scope > div:not(.hidden):not([data-menu-search-hidden="1"]) > button.nav-sidebar-item:not(.hidden)');
                const target = firstSub || firstMain;
                if (target) {
                    target.click();
                    clearDesktopSidebarMenuSearch(false);
                }
            }
        });
    }
    if (clearBtn) {
        clearBtn.addEventListener('click', () => clearDesktopSidebarMenuSearch(true));
    }

    // Otomatis bersihkan pencarian saat salah satu submenu atau tombol navigasi diklik
    nav.addEventListener('click', (e) => {
        const inp = document.getElementById('desktop-sidebar-menu-search');
        if (!inp || !inp.value.trim()) return;
        const btn = e.target.closest('button');
        if (!btn) return;
        if (btn.matches('[data-subnav], [data-subnav-manpower], [data-subnav-performa], [data-subnav-utilitas], [data-subnav-operasional], [data-subnav-roster]') || !btn.querySelector('i[id$="-chevron"]')) {
            setTimeout(() => clearDesktopSidebarMenuSearch(false), 60);
        }
    });
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initDesktopSidebarMenuSearch);
} else {
    initDesktopSidebarMenuSearch();
}

/* =====================================================================
 * GLOBAL DESKTOP CLIPBOARD IMAGE PASTE (Ctrl+V SCREENSHOT -> UPLOAD)
 * - Khusus perangkat desktop / komputer (>= 1024px & bukan perangkat HP).
 * - Di HP tetap menggunakan alur kamera / galeri seperti biasa.
 * ===================================================================== */
let _pantauDesktopPhotoPasteBound = false;

function isDesktopClipboardPasteMode() {
    if (typeof window === 'undefined') return false;
    if (typeof isMobileUploadDevice === 'function' && isMobileUploadDevice()) return false;
    return window.innerWidth >= 1024;
}

function extractClipboardImageFiles(clipboardData) {
    if (!clipboardData) return [];
    const extMap = {
        'image/png': 'png',
        'image/jpeg': 'jpg',
        'image/jpg': 'jpg',
        'image/webp': 'webp',
        'image/gif': 'gif',
        'image/bmp': 'bmp'
    };
    const now = new Date();
    const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}_${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}${String(now.getSeconds()).padStart(2, '0')}`;
    const rawImages = [];

    if (clipboardData.items && clipboardData.items.length) {
        for (let i = 0; i < clipboardData.items.length; i++) {
            const item = clipboardData.items[i];
            if (item && item.kind === 'file' && /^image\//i.test(item.type || '')) {
                const blob = item.getAsFile();
                if (blob) rawImages.push(blob);
            }
        }
    }
    if (!rawImages.length && clipboardData.files && clipboardData.files.length) {
        for (let i = 0; i < clipboardData.files.length; i++) {
            const f = clipboardData.files[i];
            if (f && /^image\//i.test(f.type || '')) rawImages.push(f);
        }
    }

    return rawImages.map((blob, idx) => {
        const mime = String(blob.type || 'image/png').toLowerCase();
        const ext = extMap[mime] || 'png';
        const fileName = `screenshot_${stamp}_${idx + 1}.${ext}`;
        try {
            return new File([blob], fileName, { type: mime });
        } catch (_) {
            return blob;
        }
    });
}

function dispatchPastedFilesToInput(inputEl, files) {
    if (!inputEl || !files || !files.length) return false;
    const filesToSend = inputEl.multiple ? files : [files[0]];
    try {
        const dt = new DataTransfer();
        filesToSend.forEach(f => dt.items.add(f));
        inputEl.files = dt.files;
    } catch (_) {
        try {
            Object.defineProperty(inputEl, 'files', { value: filesToSend, configurable: true });
        } catch (__) {
            return false;
        }
    }
    inputEl.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
}

function isElementEffectivelyVisible(el) {
    if (!el) return false;
    if (el.classList && el.classList.contains('hidden')) return false;
    const style = typeof window.getComputedStyle === 'function' ? window.getComputedStyle(el) : null;
    if (style && (style.display === 'none' || style.visibility === 'hidden')) return false;
    return true;
}

function resolveActiveDesktopPhotoUploadInput() {
    const pick = (id, label) => {
        const el = document.getElementById(id);
        return el ? { input: el, label } : null;
    };

    const modalDocReview = document.getElementById('modal-mp-doc-review');
    if (isElementEffectivelyVisible(modalDocReview) && typeof appendFilesToManpowerDocReviewModal === 'function') {
        return { customHandler: (files) => appendFilesToManpowerDocReviewModal(files, false), label: 'Review Foto Dokumen' };
    }

    const modalFseTake = document.getElementById('modal-form-se-take');
    if (isElementEffectivelyVisible(modalFseTake)) {
        return pick('form-se-eviden-gallery', 'Eviden Form SE');
    }
    const modalFseBuilder = document.getElementById('modal-form-se-builder');
    if (isElementEffectivelyVisible(modalFseBuilder)) {
        return pick('fse-b-photo-file', 'Banner Form SE');
    }
    const modalFseDynBuilder = document.getElementById('modal-form-se-dyn-builder');
    if (isElementEffectivelyVisible(modalFseDynBuilder)) {
        return pick('fse-dyn-photo-file', 'Banner Form SE');
    }
    const modalInfo = document.getElementById('modal-informasi');
    if (isElementEffectivelyVisible(modalInfo)) {
        return pick('info-photo-files', 'Lampiran Foto Informasi');
    }
    const modalPunish = document.getElementById('modal-punishment-manual');
    if (isElementEffectivelyVisible(modalPunish)) {
        return pick('punish-modal-photo-file', 'Eviden Punishment');
    }
    const modalMp = document.getElementById('modal-manpower');
    if (isElementEffectivelyVisible(modalMp)) {
        const openDocInput = modalMp.querySelector('#manpower-detail-panel .doc-photo-accordion-shell.is-open input[type="file"]');
        if (openDocInput) {
            const row = openDocInput.closest('[data-mp-detail-doc-row]');
            const docKey = row ? row.getAttribute('data-mp-detail-doc-row') : '';
            const docLabel = (typeof getManpowerDocLabel === 'function' && docKey) ? getManpowerDocLabel(docKey) : 'Dokumen Manpower';
            return { input: openDocInput, label: docLabel };
        }
        return { needOpenDoc: true };
    }

    // Tanpa modal terbuka: cek accordion dokumen atau input bukti permit yang sedang terlihat
    const anyOpenDocInput = document.querySelector('.doc-photo-accordion-shell.is-open input[type="file"]');
    if (anyOpenDocInput && anyOpenDocInput.closest('.doc-photo-accordion-shell')?.offsetParent !== null) {
        return { input: anyOpenDocInput, label: 'Foto Dokumen' };
    }
    const permitInputs = Array.from(document.querySelectorAll('input[type="file"][id*="permit"][accept*="image"]'));
    const visPermit = permitInputs.find(inp => inp.parentElement && inp.parentElement.offsetParent !== null);
    if (visPermit) {
        return { input: visPermit, label: 'Bukti Pengajuan Permit' };
    }
    return null;
}

function initDesktopClipboardPhotoPaste() {
    if (typeof document === 'undefined' || _pantauDesktopPhotoPasteBound) return;
    _pantauDesktopPhotoPasteBound = true;

    document.addEventListener('paste', (e) => {
        if (!isDesktopClipboardPasteMode()) return;
        const files = extractClipboardImageFiles(e.clipboardData);
        if (!files.length) return;

        const target = resolveActiveDesktopPhotoUploadInput();
        if (!target) return;

        if (target.needOpenDoc) {
            e.preventDefault();
            if (typeof showToast === 'function') {
                showToast('Buka salah satu dokumen (ikon mata) terlebih dahulu untuk menempel foto (Ctrl+V).', 'info');
            }
            return;
        }
        if (typeof target.customHandler === 'function') {
            e.preventDefault();
            target.customHandler(files);
            if (typeof showToast === 'function') {
                showToast(`Foto screenshot ditambahkan ke ${target.label}.`, 'success');
            }
            return;
        }
        if (target.input && target.input.disabled) return;

        e.preventDefault();
        const ok = dispatchPastedFilesToInput(target.input, files);
        if (ok && typeof showToast === 'function') {
            showToast(`Foto screenshot berhasil ditempel (Ctrl+V) ke ${target.label}.`, 'success');
        }
    });
}
window.initDesktopClipboardPhotoPaste = initDesktopClipboardPhotoPaste;
initDesktopClipboardPhotoPaste();
