/* =====================================================================
 * PANTAU SE · MODUL TONG SAMPAH / RECYCLE BIN (RETENSI MAKS. 15 HARI)
 * - Menyimpan snapshot data yang dihapus dari Data Manpower, Roster SE,
 *   Komisioning Unit, Rental BIB, Big Crane, Punishment, Informasi Beranda,
 *   Form SE, P2H Siaga, Operasional SE, & Master Data.
 * - Mendukung Searching, Filter Kategori, Pulihkan (Restore), & Hapus Permanen
 *   (seluruh aksi melalui modal konfirmasi wajib).
 * - Otomatis menghapus permanen data yang telah berada > 15 hari di bak sampah.
 * ===================================================================== */

const RECYCLE_BIN_STORAGE_KEY = 'pantau_se_recycle_bin_v1';
const RECYCLE_BIN_RETENTION_DAYS = 15;
const RECYCLE_BIN_RETENTION_MS = RECYCLE_BIN_RETENTION_DAYS * 24 * 60 * 60 * 1000;
const RECYCLE_BIN_PULL_COOLDOWN_MS = 2 * 60 * 1000;
const RECYCLE_BIN_MAX_ITEMS = 500;

let recycleBinState = [];
let _recycleBinLoaded = false;
let _recycleBinLastPullAt = 0;
let _recycleBinPullPromise = null;
let _recycleBinPurgeInFlight = false;
let _recycleBinTableMissingWarned = false;

const RECYCLE_SOURCE_META = {
    manpower: { label: 'Data Manpower', icon: 'fa-id-card-clip', badgeCls: 'bg-teal-50 text-teal-700 border-teal-200' },
    roster: { label: 'Roster SE', icon: 'fa-calendar-days', badgeCls: 'bg-sky-50 text-sky-700 border-sky-200' },
    komisioning: { label: 'Komisioning Unit', icon: 'fa-truck-monster', badgeCls: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
    rental_bib: { label: 'Rental BIB', icon: 'fa-file-invoice-dollar', badgeCls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
    crane_timeframe: { label: 'Time Frame Big Crane', icon: 'fa-tower-observation', badgeCls: 'bg-amber-50 text-amber-700 border-amber-200' },
    punishment: { label: 'Punishment', icon: 'fa-gavel', badgeCls: 'bg-rose-50 text-rose-700 border-rose-200' },
    informasi: { label: 'Informasi Beranda', icon: 'fa-bullhorn', badgeCls: 'bg-purple-50 text-purple-700 border-purple-200' },
    form_se: { label: 'Form SE', icon: 'fa-file-signature', badgeCls: 'bg-cyan-50 text-cyan-700 border-cyan-200' },
    p2h: { label: 'P2H Siaga', icon: 'fa-clipboard-check', badgeCls: 'bg-lime-50 text-lime-700 border-lime-200' },
    ops_ltwt: { label: 'Operasional LT/WT', icon: 'fa-oil-can', badgeCls: 'bg-orange-50 text-orange-700 border-orange-200' },
    ops_lifting: { label: 'Operasional Lifting', icon: 'fa-dolly', badgeCls: 'bg-violet-50 text-violet-700 border-violet-200' },
    master_jabatan: { label: 'Master Jabatan', icon: 'fa-briefcase', badgeCls: 'bg-gray-100 text-gray-700 border-gray-200' },
    master_perusahaan: { label: 'Master Perusahaan', icon: 'fa-building', badgeCls: 'bg-gray-100 text-gray-700 border-gray-200' },
    master_kode_roster: { label: 'Master Kode Roster', icon: 'fa-calendar-check', badgeCls: 'bg-gray-100 text-gray-700 border-gray-200' },
    master_kode_spi: { label: 'Master Kode SPI', icon: 'fa-shield', badgeCls: 'bg-gray-100 text-gray-700 border-gray-200' },
    master_tgl_merah: { label: 'Master Tgl Merah', icon: 'fa-calendar-xmark', badgeCls: 'bg-gray-100 text-gray-700 border-gray-200' }
};

function getRecycleSourceMeta(sourceType) {
    return RECYCLE_SOURCE_META[sourceType] || {
        label: String(sourceType || 'Data'),
        icon: 'fa-box-archive',
        badgeCls: 'bg-gray-100 text-gray-700 border-gray-200'
    };
}

function getRecycleActorName() {
    try {
        const prof = typeof getActiveUserProfile === 'function' ? getActiveUserProfile() : null;
        if (prof?.nama) return String(prof.nama).trim();
        if (prof?.label) return String(prof.label).trim();
    } catch (_) { /* abaikan */ }
    return 'Admin SE';
}

function cloneRecycleValue(val) {
    try {
        return JSON.parse(JSON.stringify(val ?? {}));
    } catch (_) {
        return {};
    }
}

function normalizeRecycleDbRow(r) {
    if (!r || typeof r !== 'object') return null;
    const id = String(r.id || '').trim();
    if (!id) return null;
    const sourceType = String(r.source_type ?? r.sourceType ?? '').trim();
    const meta = getRecycleSourceMeta(sourceType);
    let payloadObj = r.payload;
    if (typeof payloadObj === 'string') {
        try { payloadObj = JSON.parse(payloadObj); } catch (_) { payloadObj = {}; }
    }
    const deletedAtStr = String(r.deleted_at ?? r.deletedAt ?? new Date().toISOString());
    const deletedMs = Date.parse(deletedAtStr);
    const fallbackExp = new Date((isNaN(deletedMs) ? Date.now() : deletedMs) + RECYCLE_BIN_RETENTION_MS).toISOString();
    const expiresAtStr = String(r.expires_at ?? r.expiresAt ?? fallbackExp);

    return {
        id,
        source_type: sourceType,
        source_label: String(r.source_label ?? r.sourceLabel ?? meta.label).trim(),
        item_key: String(r.item_key ?? r.itemKey ?? '').trim(),
        title: String(r.title || '-').trim(),
        subtitle: String(r.subtitle || '').trim(),
        search_text: String(r.search_text ?? r.searchText ?? '').trim().toLowerCase(),
        payload: (payloadObj && typeof payloadObj === 'object') ? payloadObj : {},
        deleted_by: String(r.deleted_by ?? r.deletedBy ?? 'Admin SE').trim(),
        deleted_at: deletedAtStr,
        expires_at: expiresAtStr
    };
}

function ensureRecycleBinLoaded() {
    if (_recycleBinLoaded) return;
    _recycleBinLoaded = true;
    try {
        const raw = localStorage.getItem(RECYCLE_BIN_STORAGE_KEY);
        if (raw) {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) {
                recycleBinState = parsed.map(normalizeRecycleDbRow).filter(Boolean);
            }
        }
    } catch (_) {
        recycleBinState = [];
    }
    purgeExpiredRecycleBinItems({ syncCloud: false, rerender: false });
}

function saveRecycleBinLocal() {
    try {
        const trimmed = recycleBinState.slice(0, RECYCLE_BIN_MAX_ITEMS);
        recycleBinState = trimmed;
        localStorage.setItem(RECYCLE_BIN_STORAGE_KEY, JSON.stringify(trimmed));
    } catch (_) { /* kuota penuh, abaikan */ }
}

function isRecycleItemExpired(item, nowMs = Date.now()) {
    if (!item) return true;
    const expMs = Date.parse(item.expires_at || '');
    if (!isNaN(expMs)) return nowMs >= expMs;
    const delMs = Date.parse(item.deleted_at || '');
    if (!isNaN(delMs)) return nowMs >= (delMs + RECYCLE_BIN_RETENTION_MS);
    return false;
}

function getRecycleRemainingDaysText(item) {
    const expMs = Date.parse(item?.expires_at || '');
    if (isNaN(expMs)) return `${RECYCLE_BIN_RETENTION_DAYS} hr lagi`;
    const diffMs = expMs - Date.now();
    if (diffMs <= 0) return 'Segera terhapus';
    const daysLeft = Math.ceil(diffMs / (24 * 60 * 60 * 1000));
    if (daysLeft <= 1) {
        const hoursLeft = Math.max(1, Math.ceil(diffMs / (60 * 60 * 1000)));
        return `${hoursLeft} jam lagi`;
    }
    return `${daysLeft} hr lagi`;
}

function formatRecycleDateTimeWita(isoStr) {
    const ms = Date.parse(isoStr || '');
    if (isNaN(ms)) return '-';
    const d = new Date(ms + 8 * 3600 * 1000);
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
    const dd = String(d.getUTCDate()).padStart(2, '0');
    const mm = months[d.getUTCMonth()] || '';
    const yy = d.getUTCFullYear();
    const hh = String(d.getUTCHours()).padStart(2, '0');
    const mi = String(d.getUTCMinutes()).padStart(2, '0');
    return `${dd} ${mm} ${yy}, ${hh}:${mi} WITA`;
}

function updateRecycleBinSidebarBadge() {
    if (typeof document === 'undefined') return;
    ensureRecycleBinLoaded();
    const badge = document.getElementById('sidebar-recycle-badge');
    if (!badge) return;
    const count = recycleBinState.length;
    badge.textContent = count > 99 ? '99+' : String(count);
    badge.classList.toggle('hidden', count === 0);
}
window.updateRecycleBinSidebarBadge = updateRecycleBinSidebarBadge;

function describeRecycleRecord(sourceType, item, extraMeta = {}) {
    switch (sourceType) {
        case 'manpower':
            return {
                item_key: String(item.nrp || item.id || ''),
                title: String(item.nama || '-'),
                subtitle: `${item.nrp || '-'} · ${item.jabatan || '-'}${item.perusahaan ? ' · ' + item.perusahaan : ''}`
            };
        case 'roster': {
            const ym = String(extraMeta.ymKey || '');
            let ymLabel = ym;
            if (/^\d{4}-\d{1,2}$/.test(ym)) {
                const [y, m] = ym.split('-').map(Number);
                const mNames = typeof MONTH_NAMES_ID !== 'undefined' ? MONTH_NAMES_ID : ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
                ymLabel = `${mNames[m] || m} ${y}`;
            }
            return {
                item_key: `${item.nrp || item.id || ''}${ym ? '::' + ym : ''}`,
                title: String(item.nama || '-'),
                subtitle: `${item.nrp || '-'} · ${item.jabatan || '-'}${ymLabel ? ' · Roster ' + ymLabel : ''}`
            };
        }
        case 'komisioning':
            return {
                item_key: String(item.no_unit || item.id || ''),
                title: String(item.no_unit || '-'),
                subtitle: `${item.model_tipe || '-'}${item.kategori_unit ? ' · ' + item.kategori_unit : ''}`
            };
        case 'rental_bib':
            return {
                item_key: String(item.id || ''),
                title: `${item.no_unit || '-'} (${item.tanggal || '-'})`,
                subtitle: `${item.job || '-'}${item.perusahaan ? ' · ' + item.perusahaan : ''}`
            };
        case 'crane_timeframe':
            return {
                item_key: String(item.id || ''),
                title: String(item.no_unit || '-'),
                subtitle: `${item.pekerjaan || '-'}${item.user ? ' · ' + item.user : ''}`
            };
        case 'punishment':
            return {
                item_key: String(item.id || ''),
                title: `${item.nama || '-'} (${item.tingkat || '-'})`,
                subtitle: `${item.nrp || '-'} · ${item.kategori === 'NON_ATR' ? 'Non-ATR' : 'ATR'} · ${item.monthIdx !== undefined ? Number(item.monthIdx) + 1 : '-'}/${item.year || '-'}`
            };
        case 'informasi':
            return {
                item_key: String(item.id || ''),
                title: String(item.judul || '-'),
                subtitle: `${item.kategori || 'UMUM'} · ${item.author_name || item.author || 'Admin SE'}`
            };
        case 'form_se': {
            const fObj = item.form || item;
            const iCnt = Array.isArray(item.items) ? item.items.length : 0;
            const rCnt = Array.isArray(item.responses) ? item.responses.length : 0;
            return {
                item_key: String(fObj.id || ''),
                title: String(fObj.judul || '-'),
                subtitle: `Tipe: ${fObj.form_type || 'pengambilan'} · ${iCnt} penerima${rCnt ? ` · ${rCnt} jawaban` : ''}`
            };
        }
        case 'p2h':
            return {
                item_key: String(item.id || ''),
                title: `${item.unitCode || '-'} · ${item.operatorNama || '-'}`,
                subtitle: `${item.operatorNrp || '-'} · ${item.tanggal || '-'} · Shift ${Number(item.shift) === 2 ? 'II' : 'I'}`
            };
        case 'ops_ltwt':
            return {
                item_key: String(item.id || ''),
                title: `${item.no_unit || item.unit || '-'} · ${item.tanggal || '-'}`,
                subtitle: `${item.operator || item.nama || '-'} · ${item.keterangan || item.aktivitas || '-'}`
            };
        case 'ops_lifting':
            return {
                item_key: String(item.id || ''),
                title: `${item.no_wo || item.wo || item.unit || '-'} · ${item.tanggal || '-'}`,
                subtitle: `${item.deskripsi || item.pekerjaan || '-'} · ${item.user || item.departemen || '-'}`
            };
        case 'master_jabatan':
            return { item_key: String(item.nama || item.id || ''), title: String(item.nama || '-'), subtitle: 'Master Jabatan' };
        case 'master_perusahaan':
            return { item_key: String(item.kode || item.id || ''), title: String(item.kode || '-'), subtitle: String(item.keterangan || 'Master Perusahaan') };
        case 'master_kode_roster':
            return { item_key: String(item.kode || item.id || ''), title: String(item.kode || '-'), subtitle: `${item.artiSistem || '-'} · ${item.keterangan || ''}` };
        case 'master_kode_spi':
            return { item_key: String(item.id || ''), title: `SPI ${item.tanggal || ''}`.trim(), subtitle: `Pengawas: ${item.kodePengawas || '-'} · Operator: ${item.kodeOperator || '-'}` };
        case 'master_tgl_merah':
            return { item_key: String(item.tanggal || item.id || ''), title: String(item.tanggal || '-'), subtitle: String(item.keterangan || 'Tanggal Merah') };
        default:
            return {
                item_key: String(item?.id || ''),
                title: String(item?.nama || item?.judul || item?.no_unit || item?.kode || '-'),
                subtitle: getRecycleSourceMeta(sourceType).label
            };
    }
}

function purgeExpiredRecycleBinItems({ syncCloud = true, rerender = true } = {}) {
    const nowMs = Date.now();
    const expired = [];
    const alive = [];
    recycleBinState.forEach(item => {
        if (isRecycleItemExpired(item, nowMs)) expired.push(item);
        else alive.push(item);
    });

    if (!expired.length) return 0;

    recycleBinState = alive;
    saveRecycleBinLocal();
    updateRecycleBinSidebarBadge();

    if (syncCloud && !_recycleBinPurgeInFlight && typeof isSupabaseConfigured === 'function' && isSupabaseConfigured() && typeof supabaseDelete === 'function') {
        const nowIso = new Date(nowMs).toISOString();
        _recycleBinPurgeInFlight = true;
        supabaseDelete('recycle_bin', `expires_at=lte.${encodeURIComponent(nowIso)}`)
            .catch(() => { /* abaikan bila tabel belum dibuat */ })
            .finally(() => { _recycleBinPurgeInFlight = false; });
    }

    if (rerender && typeof currentSection !== 'undefined' && currentSection === 'recycle') {
        renderRecycleBinRowsOnly();
    }
    return expired.length;
}
window.purgeExpiredRecycleBinItems = purgeExpiredRecycleBinItems;

function pushItemsToRecycleBin(sourceType, rawItems, extraMeta = {}) {
    ensureRecycleBinLoaded();
    const list = (Array.isArray(rawItems) ? rawItems : [rawItems]).filter(Boolean);
    if (!list.length) return [];

    const metaInfo = getRecycleSourceMeta(sourceType);
    const deletedBy = getRecycleActorName();
    const nowMs = Date.now();
    const deletedAt = new Date(nowMs).toISOString();
    const expiresAt = new Date(nowMs + RECYCLE_BIN_RETENTION_MS).toISOString();

    const rows = list.map((raw, idx) => {
        const desc = describeRecycleRecord(sourceType, raw, extraMeta);
        const searchRaw = `${metaInfo.label} ${desc.title} ${desc.subtitle} ${desc.item_key} ${deletedBy}`;
        return {
            id: `rb_${sourceType}_${nowMs}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
            source_type: sourceType,
            source_label: metaInfo.label,
            item_key: desc.item_key,
            title: desc.title,
            subtitle: desc.subtitle,
            search_text: searchRaw.toLowerCase(),
            payload: {
                data: cloneRecycleValue(raw),
                meta: cloneRecycleValue(extraMeta)
            },
            deleted_by: deletedBy,
            deleted_at: deletedAt,
            expires_at: expiresAt
        };
    });

    recycleBinState = [...rows, ...recycleBinState].slice(0, RECYCLE_BIN_MAX_ITEMS);
    saveRecycleBinLocal();
    updateRecycleBinSidebarBadge();

    if (typeof isSupabaseConfigured === 'function' && isSupabaseConfigured() && typeof supabaseUpsert === 'function') {
        supabaseUpsert('recycle_bin', rows, 'id', { returnData: false, keepalive: true }).catch((err) => {
            if (!_recycleBinTableMissingWarned) {
                _recycleBinTableMissingWarned = true;
                console.warn('Sinkron recycle_bin ke Supabase gagal (jalankan supabase/setup_recycle_bin.sql):', err);
            }
        });
    }

    if (typeof currentSection !== 'undefined' && currentSection === 'recycle') {
        renderRecycleBinRowsOnly();
    }
    return rows;
}
window.pushItemsToRecycleBin = pushItemsToRecycleBin;

async function pullRecycleBinFromSupabase(silent = true, force = false) {
    ensureRecycleBinLoaded();
    if (typeof isSupabaseConfigured !== 'function' || !isSupabaseConfigured() || typeof supabaseSelect !== 'function') return;
    if (typeof getNormalizedAccessRole === 'function' && getNormalizedAccessRole() !== 'admin') return;
    if (_recycleBinPullPromise && !force) return _recycleBinPullPromise;

    const now = Date.now();
    if (silent && !force && _recycleBinLastPullAt > 0 && (now - _recycleBinLastPullAt) < RECYCLE_BIN_PULL_COOLDOWN_MS) {
        return;
    }

    const job = (async () => {
        try {
            const rows = await supabaseSelect('recycle_bin', `select=*&order=deleted_at.desc&limit=${RECYCLE_BIN_MAX_ITEMS}`);
            _recycleBinLastPullAt = Date.now();
            if (Array.isArray(rows)) {
                const mapById = new Map();
                rows.map(normalizeRecycleDbRow).filter(Boolean).forEach(r => mapById.set(r.id, r));
                recycleBinState = Array.from(mapById.values())
                    .sort((a, b) => (Date.parse(b.deleted_at) || 0) - (Date.parse(a.deleted_at) || 0));
                purgeExpiredRecycleBinItems({ syncCloud: true, rerender: false });
                saveRecycleBinLocal();
                updateRecycleBinSidebarBadge();
                if (typeof currentSection !== 'undefined' && currentSection === 'recycle') {
                    renderRecycleBinRowsOnly();
                }
            }
        } catch (err) {
            if (!silent) console.warn('Gagal mengambil data recycle_bin dari Supabase:', err);
        }
    })();

    _recycleBinPullPromise = job;
    try {
        await job;
    } finally {
        if (_recycleBinPullPromise === job) _recycleBinPullPromise = null;
    }
}
window.pullRecycleBinFromSupabase = pullRecycleBinFromSupabase;

async function deleteRecycleBinRowsCloud(ids) {
    const cleanIds = (Array.isArray(ids) ? ids : [ids]).map(v => String(v || '').trim()).filter(Boolean);
    if (!cleanIds.length) return;
    if (typeof isSupabaseConfigured !== 'function' || !isSupabaseConfigured() || typeof supabaseDelete !== 'function') return;
    try {
        if (cleanIds.length === 1) {
            await supabaseDelete('recycle_bin', `id=eq.${encodeURIComponent(cleanIds[0])}`);
        } else {
            const inExpr = cleanIds.map(id => `"${id.replace(/"/g, '')}"`).join(',');
            await supabaseDelete('recycle_bin', `id=in.(${inExpr})`);
        }
    } catch (err) {
        console.warn('Hapus recycle_bin di Supabase gagal:', err);
    }
}

function restoreSingleRecyclePayload(item) {
    const type = item.source_type;
    const rawData = item.payload?.data || {};
    const extraMeta = item.payload?.meta || {};

    switch (type) {
        case 'manpower': {
            const nrpKey = String(rawData.nrp || '').trim().toLowerCase();
            if (nrpKey && manpowerState.some(m => String(m.nrp || '').trim().toLowerCase() === nrpKey)) {
                return { ok: false, msg: `NRP ${rawData.nrp} sudah ada di Data Manpower.` };
            }
            const restored = { ...cloneRecycleValue(rawData), id: Number(rawData.id) || Date.now() };
            manpowerState.push(restored);
            if (typeof pushManpowerRowsToSupabase === 'function') pushManpowerRowsToSupabase([restored]);
            if (typeof syncAllMasterConnections === 'function') syncAllMasterConnections(false);
            return { ok: true };
        }
        case 'roster': {
            const ymKey = String(extraMeta.ymKey || '').trim();
            const nrpKey = String(rawData.nrp || '').trim().toLowerCase();
            const existingIdx = nrpKey ? rosterState.findIndex(r => String(r.nrp || '').trim().toLowerCase() === nrpKey) : -1;
            let targetRow;
            if (existingIdx >= 0) {
                targetRow = rosterState[existingIdx];
                if (!targetRow.scheduleByMonth) targetRow.scheduleByMonth = {};
                if (!targetRow.unitByMonth) targetRow.unitByMonth = {};
                if (ymKey && rawData.scheduleByMonth?.[ymKey]) {
                    targetRow.scheduleByMonth[ymKey] = cloneRecycleValue(rawData.scheduleByMonth[ymKey]);
                } else if (rawData.scheduleByMonth) {
                    Object.assign(targetRow.scheduleByMonth, cloneRecycleValue(rawData.scheduleByMonth));
                }
                if (ymKey && rawData.unitByMonth?.[ymKey]) {
                    targetRow.unitByMonth[ymKey] = cloneRecycleValue(rawData.unitByMonth[ymKey]);
                } else if (rawData.unitByMonth) {
                    Object.assign(targetRow.unitByMonth, cloneRecycleValue(rawData.unitByMonth));
                }
            } else {
                targetRow = { ...cloneRecycleValue(rawData), id: Number(rawData.id) || Date.now() };
                rosterState.push(targetRow);
            }
            if (typeof pushRosterRowsToSupabase === 'function') pushRosterRowsToSupabase([targetRow]);
            if (typeof renderRosterTable === 'function') renderRosterTable();
            if (typeof renderRosterPersonalCalendar === 'function') renderRosterPersonalCalendar();
            if (typeof renderRosterDailyView === 'function') renderRosterDailyView();
            return { ok: true };
        }
        case 'komisioning': {
            const unitKey = String(rawData.no_unit || '').trim().toLowerCase();
            if (unitKey && komisioningState.some(u => String(u.no_unit || '').trim().toLowerCase() === unitKey)) {
                return { ok: false, msg: `Unit ${rawData.no_unit} sudah ada di Data Komisioning.` };
            }
            const restored = { ...cloneRecycleValue(rawData), id: Number(rawData.id) || Date.now() };
            komisioningState.push(restored);
            if (typeof pushKomisioningRowsToSupabase === 'function') pushKomisioningRowsToSupabase([restored]);
            if (typeof syncAllMasterConnections === 'function') syncAllMasterConnections(false);
            return { ok: true };
        }
        case 'rental_bib': {
            const restored = { ...cloneRecycleValue(rawData), id: Number(rawData.id) || Date.now() };
            if (!rentalBibState.some(r => Number(r.id) === Number(restored.id))) {
                rentalBibState.unshift(restored);
            }
            if (typeof pushRentalBibRowToSupabase === 'function') pushRentalBibRowToSupabase(restored);
            if (typeof renderRentalBibTable === 'function') renderRentalBibTable();
            return { ok: true };
        }
        case 'crane_timeframe': {
            const restored = { ...cloneRecycleValue(rawData), id: Number(rawData.id) || Date.now() };
            if (!bigCraneTimeframeState.some(c => Number(c.id) === Number(restored.id))) {
                bigCraneTimeframeState.unshift(restored);
            }
            if (typeof pushBigCraneRowsToSupabase === 'function') pushBigCraneRowsToSupabase([restored]);
            if (typeof renderBigCraneTimeframeTable === 'function') renderBigCraneTimeframeTable();
            return { ok: true };
        }
        case 'punishment': {
            const restored = { ...cloneRecycleValue(rawData), id: Number(rawData.id) || Date.now() };
            if (!punishmentHistoryState.some(p => Number(p.id) === Number(restored.id))) {
                punishmentHistoryState.unshift(restored);
            }
            if (typeof pushPunishmentRecordToSupabase === 'function') pushPunishmentRecordToSupabase(restored);
            if (typeof renderPunishmentHistoryTable === 'function') renderPunishmentHistoryTable();
            if (typeof renderAtrMonthlyTable === 'function') renderAtrMonthlyTable();
            return { ok: true };
        }
        case 'informasi': {
            const restored = { ...cloneRecycleValue(rawData), id: Number(rawData.id) || Date.now() };
            if (!informasiState.some(i => Number(i.id) === Number(restored.id))) {
                informasiState.unshift(restored);
            }
            if (typeof persistBerandaCacheNow === 'function') persistBerandaCacheNow();
            if (typeof pushInformasiPostToSupabase === 'function') pushInformasiPostToSupabase(restored);
            if (typeof renderInformasiSection === 'function') renderInformasiSection();
            return { ok: true };
        }
        case 'form_se': {
            const fObj = rawData.form || rawData;
            const itemsArr = Array.isArray(rawData.items) ? rawData.items : [];
            const respArr = Array.isArray(rawData.responses) ? rawData.responses : [];
            if (typeof formSeState !== 'undefined' && Array.isArray(formSeState) && fObj?.id) {
                if (!formSeState.some(f => String(f.id) === String(fObj.id))) {
                    formSeState.unshift(cloneRecycleValue(fObj));
                }
                if (typeof formSeItemsState !== 'undefined' && Array.isArray(formSeItemsState)) {
                    const exist = new Set(formSeItemsState.map(x => String(x.id)));
                    itemsArr.forEach(it => { if (it?.id && !exist.has(String(it.id))) formSeItemsState.push(cloneRecycleValue(it)); });
                }
                if (typeof formSeResponsesState !== 'undefined' && Array.isArray(formSeResponsesState)) {
                    const existR = new Set(formSeResponsesState.map(x => String(x.id)));
                    respArr.forEach(rp => { if (rp?.id && !existR.has(String(rp.id))) formSeResponsesState.push(cloneRecycleValue(rp)); });
                }
                if (typeof saveFormSeCacheLocal === 'function') saveFormSeCacheLocal();
                if (typeof refreshAllFormSeViews === 'function') refreshAllFormSeViews();
                if (typeof pushFormSeHeaderAndItemsToSupabase === 'function') {
                    pushFormSeHeaderAndItemsToSupabase(fObj, itemsArr, []);
                }
                return { ok: true };
            }
            return { ok: false, msg: 'Modul Form SE belum dimuat.' };
        }
        case 'p2h': {
            if (typeof ensureP2hRecordsLoaded === 'function') ensureP2hRecordsLoaded();
            if (typeof p2hRecordsState !== 'undefined' && Array.isArray(p2hRecordsState)) {
                const restored = cloneRecycleValue(rawData);
                if (!p2hRecordsState.some(p => String(p.id) === String(restored.id))) {
                    p2hRecordsState.unshift(restored);
                }
                if (typeof saveP2hRecordsLocal === 'function') saveP2hRecordsLocal();
                if (typeof pushP2hRecordToSupabase === 'function') pushP2hRecordToSupabase(restored);
                if (typeof renderUtilitasP2hTab === 'function') renderUtilitasP2hTab();
                return { ok: true };
            }
            return { ok: false, msg: 'Modul P2H Siaga belum dimuat.' };
        }
        case 'ops_ltwt': {
            const restored = { ...cloneRecycleValue(rawData) };
            if (!opsLtWtState.some(x => String(x.id) === String(restored.id))) opsLtWtState.unshift(restored);
            if (typeof persistOpsLtWtState === 'function') persistOpsLtWtState();
            if (typeof pushOpsLtWtRowsToSupabase === 'function') pushOpsLtWtRowsToSupabase([restored]);
            if (typeof renderOpsLtWtTable === 'function') renderOpsLtWtTable();
            return { ok: true };
        }
        case 'ops_lifting': {
            const restored = { ...cloneRecycleValue(rawData) };
            if (!opsLiftingState.some(x => String(x.id) === String(restored.id))) opsLiftingState.unshift(restored);
            if (typeof persistOpsLiftingState === 'function') persistOpsLiftingState();
            if (typeof pushOpsLiftingRowsToSupabase === 'function') pushOpsLiftingRowsToSupabase([restored]);
            if (typeof renderOpsLiftingTable === 'function') renderOpsLiftingTable();
            return { ok: true };
        }
        case 'master_jabatan': {
            const namaKey = String(rawData.nama || '').trim().toLowerCase();
            if (namaKey && masterJabatanState.some(j => String(j.nama || '').trim().toLowerCase() === namaKey)) {
                return { ok: false, msg: `Jabatan "${rawData.nama}" sudah ada.` };
            }
            masterJabatanState.push(cloneRecycleValue(rawData));
            if (typeof pushMasterJabatanToSupabase === 'function') pushMasterJabatanToSupabase([rawData]);
            if (typeof syncAllMasterConnections === 'function') syncAllMasterConnections(false);
            return { ok: true };
        }
        case 'master_perusahaan': {
            const kodeKey = String(rawData.kode || '').trim().toLowerCase();
            if (kodeKey && masterPerusahaanState.some(p => String(p.kode || '').trim().toLowerCase() === kodeKey)) {
                return { ok: false, msg: `Perusahaan "${rawData.kode}" sudah ada.` };
            }
            masterPerusahaanState.push(cloneRecycleValue(rawData));
            if (typeof pushMasterPerusahaanToSupabase === 'function') pushMasterPerusahaanToSupabase([rawData]);
            if (typeof syncAllMasterConnections === 'function') syncAllMasterConnections(false);
            return { ok: true };
        }
        case 'master_kode_roster': {
            const kodeKey = String(rawData.kode || '').trim().toLowerCase();
            if (kodeKey && masterKodeRosterState.some(k => String(k.kode || '').trim().toLowerCase() === kodeKey)) {
                return { ok: false, msg: `Kode Roster "${rawData.kode}" sudah ada.` };
            }
            masterKodeRosterState.push(cloneRecycleValue(rawData));
            if (typeof pushMasterKodeRosterToSupabase === 'function') pushMasterKodeRosterToSupabase([rawData]);
            if (typeof syncAllMasterConnections === 'function') syncAllMasterConnections(false);
            return { ok: true };
        }
        case 'master_kode_spi': {
            masterKodeSpiState.push(cloneRecycleValue(rawData));
            if (typeof pushMasterKodeSpiToSupabase === 'function') pushMasterKodeSpiToSupabase([rawData]);
            if (typeof syncAllMasterConnections === 'function') syncAllMasterConnections(false);
            return { ok: true };
        }
        case 'master_tgl_merah': {
            if (!Array.isArray(masterTglMerahState)) masterTglMerahState = [];
            const tglKey = String(rawData.tanggal || '').trim();
            if (tglKey && masterTglMerahState.some(x => String(x.tanggal || '').trim() === tglKey)) {
                return { ok: false, msg: `Tanggal merah ${tglKey} sudah ada.` };
            }
            masterTglMerahState.push(cloneRecycleValue(rawData));
            if (typeof saveMasterTglMerahLocal === 'function') saveMasterTglMerahLocal();
            if (typeof pushMasterTglMerahToSupabase === 'function') pushMasterTglMerahToSupabase([rawData]);
            if (typeof syncAllMasterConnections === 'function') syncAllMasterConnections(false);
            return { ok: true };
        }
        default:
            return { ok: false, msg: 'Tipe data ini belum didukung untuk pemulihan otomatis.' };
    }
}

function restoreRecycleBinItem(recycleId) {
    ensureRecycleBinLoaded();
    const item = recycleBinState.find(x => x.id === String(recycleId));
    if (!item) return;
    openConfirmDeleteModal({
        title: 'Pulihkan Data?',
        message: `Kembalikan <strong>${escapeHtml(item.title)}</strong> ke <strong>${escapeHtml(item.source_label)}</strong>?`,
        confirmText: 'Ya, Pulihkan',
        onConfirm: async () => {
            const res = restoreSingleRecyclePayload(item);
            if (!res.ok) {
                if (typeof showToast === 'function') showToast(res.msg || 'Gagal memulihkan data.', 'warning');
                return;
            }
            recycleBinState = recycleBinState.filter(x => x.id !== item.id);
            saveRecycleBinLocal();
            updateRecycleBinSidebarBadge();
            renderRecycleBinRowsOnly();
            await deleteRecycleBinRowsCloud([item.id]);
            if (typeof showToast === 'function') {
                showToast(`"${item.title}" berhasil dipulihkan ke ${item.source_label}.`, 'success');
            }
        }
    });
}
window.restoreRecycleBinItem = restoreRecycleBinItem;

function confirmPermanentDeleteRecycleItem(recycleId) {
    ensureRecycleBinLoaded();
    const item = recycleBinState.find(x => x.id === String(recycleId));
    if (!item) return;
    openConfirmDeleteModal({
        title: 'Hapus Permanen?',
        message: `Data <strong>${escapeHtml(item.title)}</strong> (${escapeHtml(item.source_label)}) akan dihapus permanen dan tidak dapat dipulihkan kembali.`,
        confirmText: 'Hapus Permanen',
        onConfirm: async () => {
            if (item.source_type === 'informasi' && typeof getInformasiPhotos === 'function' && typeof deleteMediaBatchFromGas === 'function') {
                const photos = getInformasiPhotos(item.payload?.data || {});
                if (photos.length) deleteMediaBatchFromGas(photos).catch(() => { });
            }
            recycleBinState = recycleBinState.filter(x => x.id !== item.id);
            saveRecycleBinLocal();
            updateRecycleBinSidebarBadge();
            renderRecycleBinRowsOnly();
            await deleteRecycleBinRowsCloud([item.id]);
            if (typeof showToast === 'function') showToast(`"${item.title}" dihapus permanen.`, 'info');
        }
    });
}
window.confirmPermanentDeleteRecycleItem = confirmPermanentDeleteRecycleItem;

function confirmEmptyRecycleBin() {
    ensureRecycleBinLoaded();
    if (!recycleBinState.length) return;
    const total = recycleBinState.length;
    openConfirmDeleteModal({
        title: 'Kosongkan Tong Sampah?',
        message: `Seluruh <strong>${total} data</strong> di Tong Sampah akan dihapus permanen dan tidak dapat dipulihkan kembali.`,
        confirmText: 'Ya, Kosongkan',
        onConfirm: async () => {
            const ids = recycleBinState.map(x => x.id);
            recycleBinState.forEach(item => {
                if (item.source_type === 'informasi' && typeof getInformasiPhotos === 'function' && typeof deleteMediaBatchFromGas === 'function') {
                    const photos = getInformasiPhotos(item.payload?.data || {});
                    if (photos.length) deleteMediaBatchFromGas(photos).catch(() => { });
                }
            });
            recycleBinState = [];
            saveRecycleBinLocal();
            updateRecycleBinSidebarBadge();
            renderRecycleBinRowsOnly();
            await deleteRecycleBinRowsCloud(ids);
            if (typeof showToast === 'function') showToast('Tong Sampah berhasil dikosongkan.', 'success');
        }
    });
}
window.confirmEmptyRecycleBin = confirmEmptyRecycleBin;

function renderRecycleBinRowsOnly() {
    const tbody = document.getElementById('recycle-bin-tbody');
    const mobileHost = document.getElementById('recycle-bin-mobile-list');
    const emptyBtn = document.getElementById('btn-recycle-empty-all');
    const countEl = document.getElementById('recycle-bin-count-info');
    if (!tbody || !mobileHost) return;

    ensureRecycleBinLoaded();
    purgeExpiredRecycleBinItems({ syncCloud: true, rerender: false });

    const q = (document.getElementById('recycle-bin-search')?.value || '').trim().toLowerCase();
    const srcFilter = document.getElementById('recycle-bin-source-filter')?.value || 'ALL';

    const filtered = recycleBinState.filter(item => {
        if (srcFilter !== 'ALL' && item.source_type !== srcFilter) return false;
        if (!q) return true;
        const hay = `${item.search_text || ''} ${item.title} ${item.subtitle} ${item.source_label} ${item.deleted_by}`.toLowerCase();
        return hay.includes(q);
    });

    if (emptyBtn) emptyBtn.classList.toggle('hidden', recycleBinState.length === 0);
    if (countEl) {
        countEl.textContent = `${filtered.length} dari ${recycleBinState.length} data`;
    }

    if (!filtered.length) {
        const msg = q || srcFilter !== 'ALL'
            ? 'Tidak ada data di Tong Sampah yang cocok dengan pencarian/filter.'
            : 'Tong Sampah masih kosong. Data yang dihapus akan tampil di sini selama 15 hari.';
        tbody.innerHTML = `<tr><td colspan="5" class="py-12 text-center text-xs text-gray-400">${msg}</td></tr>`;
        mobileHost.innerHTML = `<div class="py-12 px-4 text-center text-xs text-gray-400">${msg}</div>`;
        return;
    }

    tbody.innerHTML = filtered.map(item => {
        const meta = getRecycleSourceMeta(item.source_type);
        const idSafe = escapeJsString(item.id);
        const remText = getRecycleRemainingDaysText(item);
        const expMs = Date.parse(item.expires_at || '');
        const daysLeft = isNaN(expMs) ? 15 : Math.ceil((expMs - Date.now()) / (24 * 60 * 60 * 1000));
        const remCls = daysLeft <= 3 ? 'text-red-600 font-bold' : (daysLeft <= 7 ? 'text-amber-600 font-semibold' : 'text-gray-600 font-medium');
        return `
            <tr class="hover:bg-gray-50/70 transition-colors">
                <td class="px-4 py-2.5">
                    <p class="text-xs font-bold text-gray-900">${escapeHtml(item.title)}</p>
                    <p class="text-[10.5px] text-gray-500 mt-0.5">${escapeHtml(item.subtitle || '-')}</p>
                </td>
                <td class="px-3 py-2.5 whitespace-nowrap">
                    <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold border ${meta.badgeCls}">
                        <i class="fa-solid ${meta.icon} text-[9px]"></i>
                        <span>${escapeHtml(item.source_label)}</span>
                    </span>
                </td>
                <td class="px-3 py-2.5 whitespace-nowrap">
                    <p class="text-[11px] font-semibold text-gray-700">${escapeHtml(item.deleted_by || 'Admin SE')}</p>
                    <p class="text-[10px] font-mono text-gray-400">${escapeHtml(formatRecycleDateTimeWita(item.deleted_at))}</p>
                </td>
                <td class="px-3 py-2.5 whitespace-nowrap">
                    <span class="text-[11px] font-mono ${remCls}">${escapeHtml(remText)}</span>
                </td>
                <td class="px-4 py-2.5 text-right whitespace-nowrap">
                    <div class="inline-flex items-center gap-1.5">
                        <button type="button" onclick="restoreRecycleBinItem('${idSafe}')"
                            class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-[10.5px] font-semibold transition-colors cursor-pointer">
                            <i class="fa-solid fa-rotate-left text-[9.5px]"></i>
                            <span>Pulihkan</span>
                        </button>
                        <button type="button" onclick="confirmPermanentDeleteRecycleItem('${idSafe}')" title="Hapus Permanen"
                            class="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-red-200 bg-red-50 hover:bg-red-600 text-red-600 hover:text-white transition-colors cursor-pointer">
                            <i class="fa-solid fa-trash-can text-[10.5px]"></i>
                        </button>
                    </div>
                </td>
            </tr>
        `;
    }).join('');

    mobileHost.innerHTML = filtered.map(item => {
        const meta = getRecycleSourceMeta(item.source_type);
        const idSafe = escapeJsString(item.id);
        const remText = getRecycleRemainingDaysText(item);
        return `
            <div class="p-3.5 space-y-2 border-b border-gray-100 last:border-b-0">
                <div class="flex items-start justify-between gap-2">
                    <div class="min-w-0">
                        <p class="text-xs font-bold text-gray-900 truncate">${escapeHtml(item.title)}</p>
                        <p class="text-[10.5px] text-gray-500 mt-0.5">${escapeHtml(item.subtitle || '-')}</p>
                    </div>
                    <span class="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-bold border ${meta.badgeCls}">${escapeHtml(item.source_label)}</span>
                </div>
                <div class="flex items-center justify-between gap-2 text-[10px] text-gray-400">
                    <span>${escapeHtml(item.deleted_by || 'Admin SE')} · ${escapeHtml(formatRecycleDateTimeWita(item.deleted_at))}</span>
                    <span class="font-mono font-semibold text-gray-600">${escapeHtml(remText)}</span>
                </div>
                <div class="flex items-center justify-end gap-1.5 pt-1">
                    <button type="button" onclick="restoreRecycleBinItem('${idSafe}')"
                        class="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-[10.5px] font-semibold cursor-pointer">
                        <i class="fa-solid fa-rotate-left text-[9.5px]"></i>
                        <span>Pulihkan</span>
                    </button>
                    <button type="button" onclick="confirmPermanentDeleteRecycleItem('${idSafe}')"
                        class="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-red-200 bg-red-50 text-red-600 text-[10.5px] font-semibold cursor-pointer">
                        <i class="fa-solid fa-trash-can text-[9.5px]"></i>
                        <span>Hapus</span>
                    </button>
                </div>
            </div>
        `;
    }).join('');
}
window.renderRecycleBinRowsOnly = renderRecycleBinRowsOnly;

function renderRecycleBinSection() {
    ensureRecycleBinLoaded();
    purgeExpiredRecycleBinItems({ syncCloud: true, rerender: false });
    pullRecycleBinFromSupabase(true);

    const host = document.getElementById('recycle-bin-host');
    if (!host) return;

    if (!document.getElementById('recycle-bin-tbody')) {
        const filterOpts = Object.entries(RECYCLE_SOURCE_META)
            .map(([k, v]) => `<option value="${escapeHtml(k)}">${escapeHtml(v.label)}</option>`)
            .join('');

        host.innerHTML = `
            <div class="bg-white rounded-2xl border border-gray-200 shadow-2xs p-3.5 flex flex-wrap items-center justify-between gap-2.5">
                <div class="flex flex-wrap items-center gap-2 flex-1 min-w-[220px]">
                    <div class="relative w-full sm:w-64">
                        <i class="fa-solid fa-magnifying-glass absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-xs"></i>
                        <input type="text" id="recycle-bin-search" oninput="renderRecycleBinRowsOnly()" autocomplete="off"
                            placeholder="Cari nama, NRP, unit, sumber..."
                            class="w-full pl-8 pr-3 py-2 rounded-xl border border-gray-200 bg-gray-50 focus:bg-white text-xs text-gray-800 focus:outline-none focus:ring-2 focus:ring-teal-500">
                    </div>
                    <select id="recycle-bin-source-filter" onchange="renderRecycleBinRowsOnly()"
                        class="px-3 py-2 rounded-xl border border-gray-200 bg-gray-50 focus:bg-white text-xs font-medium text-gray-700 focus:outline-none focus:ring-2 focus:ring-teal-500">
                        <option value="ALL">Semua Sumber</option>
                        ${filterOpts}
                    </select>
                </div>

                <div class="flex flex-wrap items-center gap-2">
                    <span class="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 text-[10.5px] font-semibold">
                        <i class="fa-regular fa-clock text-[10px]"></i>
                        <span>Auto-hapus permanen &gt; ${RECYCLE_BIN_RETENTION_DAYS} hari</span>
                    </span>
                    <span id="recycle-bin-count-info" class="text-[11px] font-mono font-semibold text-gray-500 px-1">0 dari 0 data</span>
                    <button type="button" id="btn-recycle-empty-all" onclick="confirmEmptyRecycleBin()"
                        class="hidden inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold shadow-2xs transition-colors cursor-pointer">
                        <i class="fa-solid fa-trash-can text-[10.5px]"></i>
                        <span>Kosongkan</span>
                    </button>
                </div>
            </div>

            <div class="bg-white rounded-2xl border border-gray-200 shadow-2xs overflow-hidden">
                <div id="recycle-bin-mobile-list" class="md:hidden"></div>
                <div class="hidden md:block overflow-x-auto">
                    <table data-no-bulk-select="1" class="w-full text-left border-collapse">
                        <thead>
                            <tr class="bg-gray-50 border-b border-gray-200 text-[10.5px] font-bold uppercase tracking-wider text-gray-500">
                                <th class="px-4 py-2.5">Data Terhapus</th>
                                <th class="px-3 py-2.5">Sumber</th>
                                <th class="px-3 py-2.5">Dihapus Oleh &amp; Waktu</th>
                                <th class="px-3 py-2.5">Sisa Waktu</th>
                                <th class="px-4 py-2.5 text-right">Aksi</th>
                            </tr>
                        </thead>
                        <tbody id="recycle-bin-tbody" class="divide-y divide-gray-100"></tbody>
                    </table>
                </div>
            </div>
        `;
    }

    renderRecycleBinRowsOnly();
}
window.renderRecycleBinSection = renderRecycleBinSection;

if (typeof document !== 'undefined') {
    const bootRecycle = () => {
        ensureRecycleBinLoaded();
        purgeExpiredRecycleBinItems({ syncCloud: true, rerender: false });
        updateRecycleBinSidebarBadge();
        const role = typeof getNormalizedAccessRole === 'function' ? getNormalizedAccessRole() : '';
        if (role === 'admin') {
            setTimeout(() => pullRecycleBinFromSupabase(true), 2000);
        }
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bootRecycle);
    else bootRecycle();
}
