/* =====================================================================
 * 7. ROSTER SE & SORTIR TABEL GENERIK 3-KLIK
 * ===================================================================== */
let activeRosterSubMenu = 'all';

const ROSTER_SUBMENU_CONFIG = {
    'all': {
        label: 'Semua Jabatan',
        roleWord: 'operator',
        defaultJabatan: 'Operator Crane',
        usesUnit: true,
        match: () => true,
        unitMatch: () => true
    },
    'gl': {
        label: 'GL',
        roleWord: 'GL',
        defaultJabatan: 'Group Leader',
        usesUnit: false,
        match: (j) => j.includes('group leader') || /\bgl\b/.test(j) || j.includes('pengawas') || j.includes('section') || /\bsec\.?\s*head\b/.test(j),
        unitMatch: () => false
    },
    'admin': {
        label: 'Admin',
        roleWord: 'Admin',
        defaultJabatan: 'Admin',
        usesUnit: false,
        match: (j) => j.includes('admin'),
        unitMatch: () => false
    },
    'operator-crane': {
        label: 'Operator Crane',
        roleWord: 'Operator Crane',
        defaultJabatan: 'Operator Crane',
        usesUnit: true,
        match: (j) => j.includes('crane'),
        unitMatch: (u) => {
            const txt = `${u.no_unit || ''} ${u.model_tipe || ''}`.toLowerCase();
            return /\bcrane\b|tadano|kobelco|grove|kato|liebherr|sany|xcmg/.test(txt) || /^cr[\s\-0-9]/i.test(String(u.no_unit || '').trim());
        }
    },
    'operator-telehandler': {
        label: 'Operator Telehandler',
        roleWord: 'Operator Telehandler',
        defaultJabatan: 'Operator Telehandler',
        usesUnit: true,
        match: (j) => j.includes('telehandler'),
        unitMatch: (u) => {
            const txt = `${u.no_unit || ''} ${u.model_tipe || ''}`.toLowerCase();
            return /telehandler|jcb|manitou|merlo/.test(txt) || /^th[\s\-0-9]/i.test(String(u.no_unit || '').trim());
        }
    },
    'operator-forklift': {
        label: 'Operator Forklift',
        roleWord: 'Operator Forklift',
        defaultJabatan: 'Operator Forklift',
        usesUnit: true,
        match: (j) => j.includes('forklift'),
        unitMatch: (u) => {
            const txt = `${u.no_unit || ''} ${u.model_tipe || ''}`.toLowerCase();
            return /forklift/.test(txt) || /^(fl|fkl)[\s\-0-9]/i.test(String(u.no_unit || '').trim());
        }
    },
    'operator-lt-wt': {
        label: 'Operator LT & WT',
        roleWord: 'Operator LT & WT',
        defaultJabatan: 'Operator LT & WT',
        usesUnit: true,
        match: (j) => /\bltwt\b|\blt\s*wt\b|\blt\b|\bwt\b|lube\s*truck|water\s*truck|lt\s*&\s*wt|lt\/wt/.test(j),
        unitMatch: (u) => {
            const txt = `${u.no_unit || ''} ${u.model_tipe || ''}`.toLowerCase();
            return u.kategori_unit === 'lt_wt' || /lube|water/.test(txt) || /^(lt|wt)[\s\-0-9]/i.test(String(u.no_unit || '').trim());
        }
    },
    'operator-exca-dozer': {
        label: 'Operator Exca & Dozer',
        roleWord: 'Operator Exca & Dozer',
        defaultJabatan: 'Operator Exca & Dozer',
        usesUnit: true,
        match: (j) => j.includes('exca') || j.includes('dozer'),
        unitMatch: (u) => {
            const txt = `${u.no_unit || ''} ${u.model_tipe || ''}`.toLowerCase();
            return /\b(exca|excavator|dozer|bulldozer)\b|\bpc\s?\d+/.test(txt) || /^(ex|dz|pc)[\s\-0-9]/i.test(String(u.no_unit || '').trim());
        }
    },
    'driver-elf': {
        label: 'Driver Elf',
        roleWord: 'Driver Elf',
        defaultJabatan: 'Driver Elf',
        usesUnit: true,
        match: (j) => (j.includes('driver') || /\belf\b/.test(j)) && !/\bcrane\b|\bltwt\b|\blt\s*wt\b|\blt\b|\bwt\b|lube\s*truck|water\s*truck/.test(j),
        unitMatch: (u) => {
            const cat = (typeof getUnitCategoryGroup === 'function')
                ? getUnitCategoryGroup(u.no_unit, u.model_tipe, u.kategori_unit)
                : String(u.kategori_unit || '').toLowerCase();
            const txt = `${u.no_unit || ''} ${u.model_tipe || ''}`.toLowerCase();
            return cat === 'driver_elf' || /\belf\b|manhaul|microbus|dump\s*truck|flatbed|hiab|prime\s*mover|trailer/.test(txt) || /^(elf|dt|ft|tr|tt|tf|ts|th02)[\s\-0-9]?/i.test(String(u.no_unit || '').trim());
        }
    },
    'rigger-lowboy': {
        label: 'Rigger & Helper Lowboy',
        roleWord: 'Rigger & Helper Lowboy',
        defaultJabatan: 'Rigger & Helper Lowboy',
        usesUnit: true,
        match: (j) => j.includes('rigger') || j.includes('lowboy') || j.includes('helper'),
        unitMatch: (u) => {
            const txt = `${u.no_unit || ''} ${u.model_tipe || ''}`.toLowerCase();
            return /\bcrane\b|lowboy|tadano|kobelco|grove|kato/.test(txt) || /^(cr|lb)[\s\-0-9]/i.test(String(u.no_unit || '').trim());
        }
    },
    'oilman': {
        label: 'Oilman',
        roleWord: 'Oilman',
        defaultJabatan: 'Oilman',
        usesUnit: true,
        match: (j) => /\boil\s*man\b/.test(j) || j.includes('oilman'),
        unitMatch: (u) => {
            const txt = `${u.no_unit || ''} ${u.model_tipe || ''}`.toLowerCase();
            return /lube/.test(txt) || /^lt[\s\-0-9]/i.test(String(u.no_unit || '').trim());
        }
    },
    'washingman': {
        label: 'Washingman',
        roleWord: 'Washingman',
        defaultJabatan: 'Washingman',
        usesUnit: true,
        match: (j) => /\bwash(?:ing)?\s*man\b/.test(j) || j.includes('washing') || j.includes('washman'),
        unitMatch: (u) => {
            const txt = `${u.no_unit || ''} ${u.model_tipe || ''}`.toLowerCase();
            return /water|wash/.test(txt) || /^wt[\s\-0-9]/i.test(String(u.no_unit || '').trim());
        }
    }
};

const DAYS_SHORT_ID = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

/* =====================================================================
 * 7A. SISTEM PIC PER ROSTER & KUNCI HAK AKSES EDIT (ADMIN / GL PIC / PASSWORD PIC)
 * ===================================================================== */
const ROSTER_PIC_STORAGE_KEY = 'pantau_se_roster_pic_v1';
let rosterPicConfigState = {};          // { [subMenuKey]: { nrp, nama } }
let rosterPicConfigLoaded = false;
const rosterPicUnlockedGrants = new Map(); // scopeKey -> { picNrp, picNama, unlockedAt }
let pendingRosterPicUnlock = null;      // { scopeKey, pic, onAuthorized }

function normalizeRosterSubMenuKey(subMenuKey) {
    const clean = String(subMenuKey || '').trim().toLowerCase();
    if (!clean) return 'all';
    if (clean === 'driver-truck') return 'driver-elf';
    return clean;
}

function getRosterPicSubMenuKeys() {
    return Object.keys(ROSTER_SUBMENU_CONFIG).filter(k => k !== 'all');
}

function getRosterPicGlCandidates() {
    const list = (typeof manpowerState !== 'undefined' && Array.isArray(manpowerState)) ? manpowerState : [];
    return list
        .filter(mp => {
            const role = String(mp?.jabatan || '').trim().toLowerCase();
            return role === 'group leader' || role.includes('group leader') || role === 'gl' || role.startsWith('gl ') || role.includes('pengawas') || role.includes('section');
        })
        .sort((a, b) => String(a.nama || '').localeCompare(String(b.nama || ''), 'id'));
}

function getRosterSubMenuKeyForJabatan(jabatan) {
    const keys = getRosterPicSubMenuKeys();
    for (let i = 0; i < keys.length; i++) {
        if (matchesRosterSubMenu(jabatan, keys[i])) return keys[i];
    }
    return 'all';
}

function saveRosterPicConfigToLocal() {
    try {
        localStorage.setItem(ROSTER_PIC_STORAGE_KEY, JSON.stringify(rosterPicConfigState || {}));
    } catch (_) { /* abaikan bila storage penuh */ }
}

function ensureRosterPicConfigLoaded() {
    if (rosterPicConfigLoaded) return;
    rosterPicConfigLoaded = true;
    try {
        const raw = localStorage.getItem(ROSTER_PIC_STORAGE_KEY);
        if (raw) {
            const parsed = JSON.parse(raw);
            if (parsed && typeof parsed === 'object') {
                if (parsed['driver-truck'] && !parsed['driver-elf']) {
                    parsed['driver-elf'] = parsed['driver-truck'];
                }
                delete parsed['driver-truck'];
                rosterPicConfigState = parsed;
            }
        }
    } catch (_) { /* abaikan */ }
}

function hydrateRosterPicFromSupabase(rows) {
    if (!Array.isArray(rows)) return;
    const cfgRows = [];
    const picRows = [];
    rows.forEach(r => {
        const rawKey = String(r?.submenu_key || '').trim();
        if (rawKey.startsWith('__cfg_')) cfgRows.push(r);
        else picRows.push(r);
    });
    if (cfgRows.length && typeof hydrateDocumentLinkAndPermitRecords === 'function') {
        hydrateDocumentLinkAndPermitRecords(cfgRows);
    }
    if (!picRows.length && cfgRows.length) return;

    const next = {};
    picRows.forEach(r => {
        const rawKey = String(r.submenu_key || '').trim();
        const key = normalizeRosterSubMenuKey(rawKey);
        if (!key || key === 'all') return;
        const nrp = String(r.pic_nrp || '').trim();
        const nama = String(r.pic_nama || '').trim();
        if (nrp || nama) {
            if (!next[key] || rawKey === key) {
                next[key] = { nrp, nama };
            }
        }
    });
    rosterPicConfigState = next;
    rosterPicConfigLoaded = true;
    saveRosterPicConfigToLocal();
}

function getRosterPicSupabasePayload() {
    ensureRosterPicConfigLoaded();
    const actor = getCurrentRosterActor();
    const updatedBy = actor.nama || 'Admin SE';
    return getRosterPicSubMenuKeys().map(key => {
        const rec = rosterPicConfigState[key];
        return {
            submenu_key: key,
            pic_nrp: rec?.nrp || '',
            pic_nama: rec?.nama || '',
            updated_by: updatedBy
        };
    });
}

function getCurrentRosterActor() {
    const activeProf = (typeof getActiveUserProfile === 'function') ? getActiveUserProfile() : null;
    const authSess = (typeof getPantauAuthSession === 'function') ? getPantauAuthSession() : null;
    const isRealAdmin = Boolean(authSess && String(authSess.type || '').toLowerCase() === 'admin');
    const src = (isRealAdmin && activeProf) ? activeProf : (authSess || activeProf || { type: 'karyawan', nrp: '', nama: '' });
    const roleType = String(src.type || 'karyawan').toLowerCase();
    return {
        type: roleType,
        nrp: String(src.nrp || '').trim(),
        nama: String(src.nama || '').trim(),
        jabatan: String(src.jabatan || '').trim(),
        isAdmin: roleType === 'admin'
    };
}

function getRosterPicForScope(scopeKey) {
    ensureRosterPicConfigLoaded();
    const normScope = normalizeRosterSubMenuKey(scopeKey);
    const rec = rosterPicConfigState[normScope];
    if (!rec || (!rec.nrp && !rec.nama)) return null;
    const nrpClean = String(rec.nrp || '').trim();
    const mpList = (typeof manpowerState !== 'undefined' && Array.isArray(manpowerState)) ? manpowerState : [];
    const matchedMp = nrpClean
        ? mpList.find(m => String(m.nrp || '').trim().toLowerCase() === nrpClean.toLowerCase())
        : mpList.find(m => String(m.nama || '').trim().toLowerCase() === String(rec.nama || '').trim().toLowerCase());
    return {
        nrp: matchedMp ? String(matchedMp.nrp || '').trim() : nrpClean,
        nama: matchedMp ? String(matchedMp.nama || '').trim() : String(rec.nama || '').trim(),
        mp: matchedMp || null
    };
}

function clearRosterPicUnlockedGrants() {
    rosterPicUnlockedGrants.clear();
    pendingRosterPicUnlock = null;
}

function hasRosterEditAccess(scopeKey = activeRosterSubMenu) {
    const normScope = normalizeRosterSubMenuKey(scopeKey);
    const actor = getCurrentRosterActor();
    if (actor.type === 'karyawan') {
        return { allowed: false, reason: 'view_only', scopeKey: normScope, pic: null, actor };
    }
    const pic = getRosterPicForScope(normScope);
    if (actor.isAdmin) {
        return { allowed: true, reason: 'admin', scopeKey: normScope, pic, actor };
    }
    if (!pic || !pic.nrp) {
        return { allowed: false, reason: 'no_pic', scopeKey: normScope, pic: null, actor };
    }
    if (actor.nrp && actor.nrp.toLowerCase() === pic.nrp.toLowerCase()) {
        return { allowed: true, reason: 'pic_owner', scopeKey: normScope, pic, actor };
    }
    const grant = rosterPicUnlockedGrants.get(normScope);
    if (grant && String(grant.picNrp || '').toLowerCase() === pic.nrp.toLowerCase()) {
        return { allowed: true, reason: 'pic_password', scopeKey: normScope, pic, actor };
    }
    return { allowed: false, reason: 'locked', scopeKey: normScope, pic, actor };
}

function hasRosterRowEditAccess(row) {
    const actor = getCurrentRosterActor();
    if (actor.type === 'karyawan') {
        return { allowed: false, reason: 'view_only', scopeKey: activeRosterSubMenu, pic: null, actor };
    }
    if (actor.isAdmin) {
        const sc = activeRosterSubMenu !== 'all' ? activeRosterSubMenu : getRosterSubMenuKeyForJabatan(row?.jabatan);
        return { allowed: true, reason: 'admin', scopeKey: sc, pic: getRosterPicForScope(sc), actor };
    }
    const targetScope = activeRosterSubMenu !== 'all'
        ? activeRosterSubMenu
        : getRosterSubMenuKeyForJabatan(row?.jabatan);
    return hasRosterEditAccess(targetScope);
}

function requireRosterEditAccess(scopeKey = activeRosterSubMenu, row = null, onAuthorized = null) {
    const check = row ? hasRosterRowEditAccess(row) : hasRosterEditAccess(scopeKey);
    if (check.allowed) {
        return true;
    }
    if (check.reason === 'view_only') {
        return false;
    }
    if (check.reason === 'no_pic') {
        if (check.scopeKey === 'all') {
            showToast('Pada tab Semua, hanya Admin yang memiliki akses penuh. Buka tab kategori roster masing-masing untuk edit sesuai PIC.', 'info');
        } else {
            const subLabel = ROSTER_SUBMENU_CONFIG[check.scopeKey]?.label || check.scopeKey;
            showToast(`PIC Roster ${subLabel} belum ditentukan. Hubungi Admin untuk mengatur PIC terlebih dahulu.`, 'error');
        }
        return false;
    }
    openRosterPicPasswordModal(check.scopeKey, check.pic, onAuthorized);
    return false;
}

function verifyRosterBulkDeleteAccess(rowIdSet, onAuthorized = null) {
    if (!rowIdSet || !rowIdSet.size) return true;
    const actor = getCurrentRosterActor();
    if (actor.isAdmin) return true;
    const targetRows = rosterState.filter(r => rowIdSet.has(Number(r.id)));
    for (let i = 0; i < targetRows.length; i++) {
        const check = hasRosterRowEditAccess(targetRows[i]);
        if (!check.allowed) {
            requireRosterEditAccess(check.scopeKey, targetRows[i], onAuthorized);
            return false;
        }
    }
    return true;
}

function handleLockedRosterCellClick(event, rowId) {
    const row = rosterState.find(r => Number(r.id) === Number(rowId));
    if (!row) return;
    const check = hasRosterRowEditAccess(row);
    if (check.allowed) return;
    if (event) event.preventDefault();
    requireRosterEditAccess(check.scopeKey, row);
}

function lockRosterPicAccess(scopeKey = activeRosterSubMenu) {
    rosterPicUnlockedGrants.delete(scopeKey);
    if (typeof closeRosterPicPasswordModal === 'function') closeRosterPicPasswordModal();
    renderRosterTable();
    const subLabel = ROSTER_SUBMENU_CONFIG[scopeKey]?.label || 'Roster';
    showToast(`Izin edit sementara untuk Roster ${subLabel} dikunci kembali.`, 'info');
}

function openRosterPicPasswordModal(scopeKey = activeRosterSubMenu, picOverride = null, onAuthorized = null) {
    if (getCurrentRosterActor().type === 'karyawan') return;
    const pic = picOverride || getRosterPicForScope(scopeKey);
    const subLabel = ROSTER_SUBMENU_CONFIG[scopeKey]?.label || scopeKey;
    if (!pic || !pic.nrp) {
        showToast(`PIC Roster ${subLabel} belum ditentukan. Hubungi Admin.`, 'error');
        return;
    }

    pendingRosterPicUnlock = { scopeKey, pic, onAuthorized };

    const scopeEl = document.getElementById('roster-pic-pwd-scope');
    const nameEl = document.getElementById('roster-pic-pwd-pic-name');
    const errBox = document.getElementById('roster-pic-pwd-error');
    const errTxt = document.getElementById('roster-pic-pwd-error-text');
    const inp = document.getElementById('roster-pic-pwd-input');
    const eye = document.getElementById('roster-pic-pwd-eye');

    if (scopeEl) scopeEl.textContent = `Roster ${subLabel}`;
    if (nameEl) nameEl.textContent = `PIC : ${pic.nama} (NRP ${pic.nrp})`;
    if (errBox) errBox.classList.add('hidden');
    if (errTxt) errTxt.textContent = '';
    if (inp) {
        inp.value = '';
        inp.type = 'text';
        inp.classList.add('pantau-masked-input');
    }
    if (eye) eye.className = 'fa-regular fa-eye text-xs';

    const modal = document.getElementById('modal-roster-pic-password');
    if (modal) {
        modal.classList.remove('hidden');
        modal.classList.add('flex');
        setTimeout(() => inp?.focus(), 40);
    }
}

function closeRosterPicPasswordModal() {
    pendingRosterPicUnlock = null;
    const inp = document.getElementById('roster-pic-pwd-input');
    if (inp) {
        inp.value = '';
        inp.type = 'text';
        inp.classList.add('pantau-masked-input');
    }
    const modal = document.getElementById('modal-roster-pic-password');
    if (modal) {
        modal.classList.add('hidden');
        modal.classList.remove('flex');
    }
}

function toggleRosterPicPwdVisibility() {
    const inp = document.getElementById('roster-pic-pwd-input');
    const eye = document.getElementById('roster-pic-pwd-eye');
    if (!inp) return;
    inp.type = 'text';
    const isHidden = inp.classList.contains('pantau-masked-input');
    inp.classList.toggle('pantau-masked-input', !isHidden);
    if (eye) eye.className = isHidden ? 'fa-regular fa-eye-slash text-xs text-teal-600' : 'fa-regular fa-eye text-xs';
}

async function resolveExpectedPasswordForNrp(targetNrp) {
    const cleanNrp = String(targetNrp || '').trim();
    if (!cleanNrp) return '';
    const nrpLower = cleanNrp.toLowerCase();

    // 1. Cek data terbaru dari Supabase bila dikonfigurasi (agar reset password terbaru selalu terbaca)
    if (typeof isSupabaseConfigured === 'function' && isSupabaseConfigured() && typeof supabaseSelect === 'function') {
        try {
            const remote = await supabaseSelect('manpower', `select=nrp,password&nrp=eq.${encodeURIComponent(cleanNrp)}&limit=1`);
            if (Array.isArray(remote) && remote.length > 0) {
                const remotePwd = String(remote[0].password || '').trim();
                if (remotePwd) return remotePwd;
            }
        } catch (_) { /* fallback ke lokal */ }
    }

    // 2. Cek override lokal dari fitur Lupa Password
    if (typeof readPasswordOverrides === 'function') {
        const overrides = readPasswordOverrides();
        if (overrides && overrides[nrpLower]) return String(overrides[nrpLower]).trim();
    }

    // 3. Cek dari pool manpower lokal
    const pool = (typeof getManpowerCandidatePool === 'function')
        ? getManpowerCandidatePool()
        : ((typeof manpowerState !== 'undefined' && Array.isArray(manpowerState)) ? manpowerState : []);
    const matched = pool.find(m => String(m.nrp || '').trim().toLowerCase() === nrpLower);
    return String(matched?.password || '').trim() || cleanNrp;
}

async function handleRosterPicPasswordSubmit(event) {
    event.preventDefault();
    if (!pendingRosterPicUnlock) {
        closeRosterPicPasswordModal();
        return;
    }

    const { scopeKey, pic, onAuthorized } = pendingRosterPicUnlock;
    const inputPwd = String(document.getElementById('roster-pic-pwd-input')?.value || '').trim();
    const errBox = document.getElementById('roster-pic-pwd-error');
    const errTxt = document.getElementById('roster-pic-pwd-error-text');
    const btn = document.getElementById('btn-roster-pic-pwd-submit');
    const lbl = document.getElementById('btn-roster-pic-pwd-label');

    const showErr = (msg) => {
        if (errTxt) errTxt.textContent = msg;
        if (errBox) errBox.classList.remove('hidden');
    };

    if (!inputPwd) {
        showErr('Harap masukkan password akun PIC terlebih dahulu.');
        return;
    }

    if (btn) btn.disabled = true;
    if (lbl) lbl.textContent = 'Memeriksa...';

    try {
        const expectedPwd = await resolveExpectedPasswordForNrp(pic.nrp);
        if (!expectedPwd || inputPwd !== expectedPwd) {
            showErr(`Password PIC (${pic.nama}) tidak sesuai. Silakan konfirmasi izin ke PIC terkait.`);
            const inp = document.getElementById('roster-pic-pwd-input');
            if (inp) { inp.select(); inp.focus(); }
            return;
        }

        rosterPicUnlockedGrants.set(scopeKey, {
            picNrp: pic.nrp,
            picNama: pic.nama,
            unlockedAt: Date.now()
        });

        const cb = onAuthorized;
        closeRosterPicPasswordModal();
        renderRosterTable();

        const subLabel = ROSTER_SUBMENU_CONFIG[scopeKey]?.label || scopeKey;
        showToast(`Izin edit disetujui oleh PIC ${pic.nama}. Roster ${subLabel} kini dapat diedit.`, 'success');
        if (typeof cb === 'function') {
            setTimeout(() => cb(), 30);
        }
    } finally {
        if (btn) btn.disabled = false;
        if (lbl) lbl.textContent = 'Buka Edit';
    }
}

function openRosterPicManageModal() {
    const actor = getCurrentRosterActor();
    if (!actor.isAdmin) {
        showToast('Hanya Admin yang dapat mengatur PIC masing-masing Roster.', 'error');
        return;
    }
    ensureRosterPicConfigLoaded();
    const listEl = document.getElementById('roster-pic-manage-list');
    if (!listEl) return;

    const gls = getRosterPicGlCandidates();
    const keys = getRosterPicSubMenuKeys();

    listEl.innerHTML = keys.map(key => {
        const cfg = ROSTER_SUBMENU_CONFIG[key];
        const currentPic = getRosterPicForScope(key);
        const currentNrp = currentPic?.nrp || '';
        const isCurrentTab = key === activeRosterSubMenu;
        const optsHtml = ['<option value="">Belum Ditentukan</option>'].concat(
            gls.map(gl => {
                const sel = String(gl.nrp).trim().toLowerCase() === currentNrp.toLowerCase() ? 'selected' : '';
                return `<option value="${escapeHtml(gl.nrp)}" ${sel}>${escapeHtml(gl.nama)} (${escapeHtml(gl.nrp)})</option>`;
            })
        ).join('');

        return `
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2.5 rounded-xl border ${isCurrentTab ? 'bg-teal-50/70 border-teal-300' : 'bg-gray-50/70 border-gray-200/80'}">
                <div class="min-w-0">
                    <p class="text-xs font-bold ${isCurrentTab ? 'text-teal-800' : 'text-gray-800'} flex items-center gap-1.5">
                        <span>${escapeHtml(cfg.label)}</span>
                        ${isCurrentTab ? '<span class="px-1.5 py-0.2 rounded-full bg-teal-600 text-white text-[8px] font-bold">Aktif</span>' : ''}
                    </p>
                </div>
                <select data-pic-submenu="${escapeHtml(key)}"
                    class="sm:w-56 px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white text-[11px] font-medium text-gray-800 focus:outline-none focus:ring-2 focus:ring-teal-500">
                    ${optsHtml}
                </select>
            </div>
        `;
    }).join('');

    const modal = document.getElementById('modal-roster-pic-manage');
    if (modal) {
        modal.classList.remove('hidden');
        modal.classList.add('flex');
    }
}

function closeRosterPicManageModal() {
    const modal = document.getElementById('modal-roster-pic-manage');
    if (modal) {
        modal.classList.add('hidden');
        modal.classList.remove('flex');
    }
}

async function handleSaveRosterPicManage(event) {
    event.preventDefault();
    const actor = getCurrentRosterActor();
    if (!actor.isAdmin) {
        showToast('Hanya Admin yang dapat menyimpan pengaturan PIC Roster.', 'error');
        return;
    }

    const gls = getRosterPicGlCandidates();
    const selects = document.querySelectorAll('#roster-pic-manage-list select[data-pic-submenu]');
    selects.forEach(sel => {
        const key = sel.getAttribute('data-pic-submenu');
        if (!key) return;
        const selectedNrp = String(sel.value || '').trim();
        const prevNrp = String(rosterPicConfigState[key]?.nrp || '').trim();
        if (!selectedNrp) {
            delete rosterPicConfigState[key];
            rosterPicUnlockedGrants.delete(key);
        } else {
            const gl = gls.find(g => String(g.nrp || '').trim().toLowerCase() === selectedNrp.toLowerCase());
            rosterPicConfigState[key] = {
                nrp: gl ? String(gl.nrp).trim() : selectedNrp,
                nama: gl ? String(gl.nama).trim() : selectedNrp
            };
            if (prevNrp.toLowerCase() !== selectedNrp.toLowerCase()) {
                rosterPicUnlockedGrants.delete(key);
            }
        }
    });

    rosterPicConfigLoaded = true;
    saveRosterPicConfigToLocal();
    if (typeof pushRosterPicToSupabase === 'function') {
        pushRosterPicToSupabase();
    }

    closeRosterPicManageModal();
    renderRosterTable();
    showToast('Pengaturan PIC masing-masing Roster berhasil disimpan.', 'success');
}

function buildRosterChangeLogBadgeHtml() {
    return `
        <button type="button" id="btn-roster-change-log" onclick="openRosterChangeLogModal()"
            title="Lihat riwayat perubahan terakhir pada Roster beserta nama pengubahnya"
            class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-indigo-50 border border-gray-200 hover:border-indigo-300 text-indigo-700 text-[9.5px] font-semibold transition-colors cursor-pointer">
            <i class="fa-solid fa-clock-rotate-left text-[9px]"></i>
            <span>Log</span>
        </button>
    `;
}

function renderRosterPicBar() {
    const wrap = document.getElementById('roster-legend-wrap');
    if (!wrap) return;
    ensureRosterPicConfigLoaded();

    const actor = getCurrentRosterActor();
    const isViewOnlyUser = actor.type === 'karyawan';
    const isAllTab = activeRosterSubMenu === 'all';
    const logBtnHtml = buildRosterChangeLogBadgeHtml();

    if (isViewOnlyUser) {
        const pic = getRosterPicForScope(activeRosterSubMenu);
        const picBadgeHtml = pic ? `
            <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-gray-200 text-gray-800 shadow-2xs">
                <i class="fa-solid fa-user-tie text-teal-600 text-[10px]"></i>
                <span class="text-gray-500 font-semibold">PIC :</span>
                <span class="font-bold text-gray-900">${escapeHtml(pic.nama)}</span>
            </span>
        ` : '';
        wrap.innerHTML = `
            ${picBadgeHtml}
            <span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 border border-slate-200 text-slate-600 text-[9px] font-bold">
                <i class="fa-regular fa-eye text-[9px]"></i>
                <span>Mode Lihat Saja (View Only)</span>
            </span>
            ${logBtnHtml}
        `;
        return;
    }

    if (isAllTab) {
        const ownedTabs = !actor.isAdmin && actor.nrp
            ? getRosterPicSubMenuKeys().filter(k => {
                const p = getRosterPicForScope(k);
                return p && p.nrp.toLowerCase() === actor.nrp.toLowerCase();
            }).map(k => ROSTER_SUBMENU_CONFIG[k]?.label || k)
            : [];

        const picLabelHtml = `
            <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-gray-200 text-gray-800 shadow-2xs">
                <i class="fa-solid fa-user-tie text-teal-600 text-[10px]"></i>
                <span class="text-gray-500 font-semibold">PIC :</span>
                <span class="font-bold text-gray-900">Sesuai Masing-Masing Roster</span>
            </span>
        `;

        let statusHtml = '';
        if (actor.isAdmin) {
            statusHtml = `
                <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-teal-50 border border-teal-200 text-teal-700 text-[9px] font-bold">
                    <i class="fa-solid fa-shield-halved text-[8.5px]"></i>
                    <span>Full Akses Admin</span>
                </span>
                <button type="button" onclick="openRosterPicManageModal()"
                    class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-teal-50 border border-gray-200 hover:border-teal-300 text-teal-700 text-[9.5px] font-semibold transition-colors cursor-pointer">
                    <i class="fa-solid fa-sliders text-[9px]"></i>
                    <span>Atur PIC</span>
                </button>
            `;
        } else if (ownedTabs.length > 0) {
            statusHtml = `
                <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[9px] font-bold" title="Anda dapat langsung mengedit baris pada: ${escapeHtml(ownedTabs.join(', '))}">
                    <i class="fa-solid fa-lock-open text-[8.5px]"></i>
                    <span>PIC: ${escapeHtml(ownedTabs.slice(0, 2).join(', '))}${ownedTabs.length > 2 ? ` +${ownedTabs.length - 2}` : ''}</span>
                </span>
            `;
        } else {
            statusHtml = `
                <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[9px] font-bold">
                    <i class="fa-solid fa-lock text-[8.5px]"></i>
                    <span>Edit Perlu Izin PIC</span>
                </span>
            `;
        }

        wrap.innerHTML = `${picLabelHtml}${statusHtml}${logBtnHtml}`;
        return;
    }

    const access = hasRosterEditAccess(activeRosterSubMenu);
    const pic = access.pic;
    const picDisplayName = pic ? pic.nama : 'Belum Ditentukan';

    const picBadgeHtml = `
        <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-gray-200 text-gray-800 shadow-2xs">
            <i class="fa-solid fa-user-tie text-teal-600 text-[10px]"></i>
            <span class="text-gray-500 font-semibold">PIC :</span>
            <span class="font-bold ${pic ? 'text-gray-900' : 'text-gray-400 italic'}">${escapeHtml(picDisplayName)}</span>
        </span>
    `;

    let rightHtml = '';
    if (actor.isAdmin) {
        rightHtml = `
            <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-teal-50 border border-teal-200 text-teal-700 text-[9px] font-bold">
                <i class="fa-solid fa-shield-halved text-[8.5px]"></i>
                <span>Full Akses Admin</span>
            </span>
            <button type="button" onclick="openRosterPicManageModal()"
                class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-teal-50 border border-gray-200 hover:border-teal-300 text-teal-700 text-[9.5px] font-semibold transition-colors cursor-pointer">
                <i class="fa-solid fa-pen-to-square text-[9px]"></i>
                <span>Atur PIC</span>
            </button>
        `;
    } else if (access.reason === 'pic_owner') {
        rightHtml = `
            <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[9px] font-bold">
                <i class="fa-solid fa-lock-open text-[8.5px]"></i>
                <span>Akses Edit PIC Aktif</span>
            </span>
        `;
    } else if (access.reason === 'pic_password') {
        rightHtml = `
            <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sky-50 border border-sky-200 text-sky-700 text-[9px] font-bold">
                <i class="fa-solid fa-key text-[8.5px]"></i>
                <span>Izin PIC Aktif</span>
            </span>
            <button type="button" onclick="lockRosterPicAccess('${escapeJsString(activeRosterSubMenu)}')"
                class="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white hover:bg-red-50 border border-gray-200 hover:border-red-200 text-gray-600 hover:text-red-600 text-[9px] font-semibold transition-colors cursor-pointer">
                <i class="fa-solid fa-lock text-[8.5px]"></i>
                <span>Kunci</span>
            </button>
        `;
    } else if (pic) {
        rightHtml = `
            <button type="button" onclick="openRosterPicPasswordModal('${escapeJsString(activeRosterSubMenu)}')"
                class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white hover:bg-teal-50 border border-gray-200 hover:border-teal-300 text-teal-700 text-[9.5px] font-semibold transition-colors cursor-pointer">
                <i class="fa-solid fa-pen text-[8.5px]"></i>
                <span>Edit</span>
            </button>
        `;
    } else {
        rightHtml = `
            <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-gray-100 border border-gray-200 text-gray-500 text-[9px] font-semibold">
                <i class="fa-solid fa-lock text-[8.5px]"></i>
                <span>Terkunci · Hubungi Admin</span>
            </span>
        `;
    }

    wrap.innerHTML = `${picBadgeHtml}${rightHtml}${logBtnHtml}`;
}

function syncRosterCategoryBarForUser() {
    const teamInfo = (typeof getManpowerTeamInfo === 'function') ? getManpowerTeamInfo() : null;
    const isScoped = Boolean(teamInfo?.isManpower && Array.isArray(teamInfo.allowedRosterSubTabs));
    if (isScoped && !teamInfo.allowedRosterSubTabs.includes(activeRosterSubMenu)) {
        activeRosterSubMenu = teamInfo.defaultRosterSubTab;
    }

    document.querySelectorAll('.roster-subtab-btn[data-roster-subtab]').forEach(btn => {
        const key = btn.getAttribute('data-roster-subtab');
        const visible = !isScoped || teamInfo.allowedRosterSubTabs.includes(key);
        btn.classList.toggle('hidden', !visible);
        const isAct = key === activeRosterSubMenu;
        btn.className = `${visible ? '' : 'hidden '}roster-subtab-btn shrink-0 px-3 py-1.5 rounded-lg text-xs ${isAct ? 'font-semibold bg-white text-teal-600 shadow-sm' : 'font-medium text-gray-600 hover:text-gray-800'} transition-all`;
    });
}

function syncRosterEditToolbarState() {
    const actor = getCurrentRosterActor();
    const isViewOnlyUser = actor.type === 'karyawan';
    const scopeAccess = hasRosterEditAccess(activeRosterSubMenu);
    const canEditActiveScope = !isViewOnlyUser && scopeAccess.allowed;
    const addIcon = document.getElementById('btn-roster-add-person-icon');
    const upIcon = document.getElementById('btn-roster-upload-icon');
    const addBtn = document.getElementById('btn-roster-add-person');
    const upBtn = document.getElementById('btn-roster-upload');
    const blockBtn = document.getElementById('btn-roster-block-mode');
    const undoBtn = document.getElementById('btn-roster-undo');
    const selStatus = document.getElementById('roster-selection-status');
    const infoToggleBtn = document.getElementById('btn-toggle-roster-info');
    const infoDrawerWrap = document.getElementById('roster-info-drawer-wrap');

    if (addBtn) addBtn.classList.toggle('hidden', isViewOnlyUser);
    if (upBtn) upBtn.classList.toggle('hidden', isViewOnlyUser);
    if (infoToggleBtn) infoToggleBtn.classList.toggle('hidden', isViewOnlyUser);
    if (infoDrawerWrap) infoDrawerWrap.classList.toggle('hidden', isViewOnlyUser);

    if (isViewOnlyUser) {
        if (blockBtn) blockBtn.classList.add('hidden');
        if (undoBtn) undoBtn.classList.add('hidden');
        if (selStatus) selStatus.classList.add('hidden');
        if (typeof rosterTouchBlockMode !== 'undefined' && rosterTouchBlockMode) {
            rosterTouchBlockMode = false;
            document.getElementById('table-roster')?.classList.remove('roster-touch-block-mode');
        }
        return;
    }

    if (addIcon) addIcon.className = canEditActiveScope ? 'fa-solid fa-user-plus' : 'fa-solid fa-lock text-[9px]';
    if (upIcon) upIcon.className = canEditActiveScope ? 'fa-solid fa-file-excel' : 'fa-solid fa-lock text-[9px]';
    if (addBtn) addBtn.title = canEditActiveScope ? 'Tambah personil ke roster' : 'Perlu akses PIC / Password PIC untuk menambah personil';
    if (upBtn) upBtn.title = canEditActiveScope ? 'Upload file Excel roster' : 'Perlu akses PIC / Password PIC untuk upload roster';
    if (blockBtn) {
        blockBtn.classList.add('hidden');
    }
}

function matchesRosterSubMenu(jabatan, subMenuKey) {
    const normKey = normalizeRosterSubMenuKey(subMenuKey);
    const cfg = ROSTER_SUBMENU_CONFIG[normKey] || ROSTER_SUBMENU_CONFIG.all;
    if (normKey === 'all') return true;
    return cfg.match(String(jabatan || '').trim().toLowerCase());
}

const OILMAN_REQUIRED_AREA_UNITS = [
    { no_unit: 'W1', model_tipe: 'Oil Storage / Workshop Wheel 1', minMp: 2, isArea: true },
    { no_unit: 'W2', model_tipe: 'Oil Storage / Workshop Wheel 2', minMp: 2, isArea: true },
    { no_unit: 'HL', model_tipe: 'Workshop Hauling', minMp: 2, isArea: true },
    { no_unit: 'PU', model_tipe: 'Pitstop KGU Utara', minMp: 2, isArea: true },
    { no_unit: 'HU', model_tipe: 'Pitstop Hauling KGU Utara', minMp: 1, isArea: true },
    { no_unit: 'PT', model_tipe: 'Pitstop KGU Tengah', minMp: 2, isArea: true },
    { no_unit: 'PR', model_tipe: 'Pitstop Track KGU Tengah', minMp: 1, isArea: true },
    { no_unit: 'PS', model_tipe: 'Pitstop KGU Selatan', minMp: 1, isArea: true },
    { no_unit: 'SP', model_tipe: 'WS Support Temp', minMp: 1, isArea: true },
    { no_unit: 'TA', model_tipe: 'WS Track Assembly', minMp: 2, isArea: true }
];

function getScopedUnitsForRosterSubMenu(subMenuKey, scopedRoster) {
    const normKey = normalizeRosterSubMenuKey(subMenuKey);
    const cfg = ROSTER_SUBMENU_CONFIG[normKey] || ROSTER_SUBMENU_CONFIG.all;
    if (normKey === 'all') return komisioningState;
    if (!cfg.usesUnit) return [];

    const assignedKeys = new Set(
        (scopedRoster || [])
            .map(r => normalizeUnitKey(r.unit))
            .filter(k => k && k !== '-')
    );

    const matched = komisioningState.filter(u => {
        const uKey = normalizeUnitKey(u.no_unit);
        return assignedKeys.has(uKey) || (typeof cfg.unitMatch === 'function' && cfg.unitMatch(u));
    });

    if (normKey === 'oilman') {
        const existingKeys = new Set(matched.map(u => normalizeUnitKey(u.no_unit)));
        const withAreas = [...matched];
        OILMAN_REQUIRED_AREA_UNITS.forEach(area => {
            const aKey = normalizeUnitKey(area.no_unit);
            if (!existingKeys.has(aKey)) {
                existingKeys.add(aKey);
                withAreas.push(area);
            }
        });
        return withAreas;
    }

    return matched;
}

function getRosterActiveMonthYear() {
    const monthIdx = parseInt(document.getElementById('roster-filter-month')?.value ?? '10', 10);
    const year = parseInt(document.getElementById('roster-filter-year')?.value || '2026', 10);
    const daysInMonth = new Date(year, monthIdx + 1, 0).getDate();
    return { monthIdx, year, ymKey: `${year}-${monthIdx}`, daysInMonth };
}

function countRosterOffDays(scheduleMap, daysInMonth) {
    if (!scheduleMap) return 0;
    let count = 0;
    for (let d = 1; d <= daysInMonth; d++) {
        const raw = String(scheduleMap[d] || '').trim().toUpperCase();
        if (!raw) continue;
        const rule = resolveRosterCodeRule(raw);
        if (rule?.artiSistem === 'LIBUR' || /^O+FF/.test(raw)) count++;
    }
    return count;
}

/**
 * Palet warna pekat Roster (dipakai seragam di Web & Download Excel .xlsx):
 * - DWS / Shift 1 (Awalan D): Putih (#FFFFFF) teks hitam pekat
 * - NWS / Shift 2 (Awalan N): Hijau pekat (#006740) teks putih
 * - OFF / OOFF (Libur)      : Merah pekat (#FF0000) teks putih
 * - CCUTI / CUTI            : Biru pekat (#00B0F0) teks hitam pekat
 * - INDK (Induksi)          : Kuning-Amber pekat (#FFC000) teks hitam pekat
 * - MCU                     : Ungu pekat (#7030A0) teks putih
 * - TR (Training)           : Kuning pekat (#FFFF00) teks hitam pekat
 * - SAKIT / IZIN            : Oranye pekat (#ED7D31) teks putih
 */
const ROSTER_SHIFT2_HEX = '006740';

function getRosterCodePalette(rawCode) {
    const code = String(rawCode || '').trim().toUpperCase();
    if (!code || code === '-') {
        return {
            cellCls: 'bg-white text-gray-300',
            fillHex: 'FFFFFF',
            fontHex: '9CA3AF',
            bold: false,
            tooltip: 'Klik untuk isi kode roster'
        };
    }
    const rule = resolveRosterCodeRule(code);
    const arti = rule?.artiSistem || '';
    const tooltip = rule ? `${code} · ${rule.keterangan}` : code;

    if (arti === 'LIBUR' || /^O+FF/.test(code)) {
        return { cellCls: 'bg-[#FF0000] text-white font-bold', fillHex: 'FF0000', fontHex: 'FFFFFF', bold: true, tooltip };
    }
    if (arti === 'CUTI' || code.startsWith('CCUTI') || code.startsWith('CUTI')) {
        return { cellCls: 'bg-[#00B0F0] text-gray-950 font-bold', fillHex: '00B0F0', fontHex: '000000', bold: true, tooltip };
    }
    if (arti === 'INDUKSI' || code.startsWith('INDK') || code.startsWith('INDUKSI')) {
        return { cellCls: 'bg-[#FFC000] text-gray-950 font-bold', fillHex: 'FFC000', fontHex: '000000', bold: true, tooltip };
    }
    if (arti === 'MCU' || code.startsWith('MCU') || /^[DN]MC(?:U)?(?:\d*)?$/.test(code)) {
        return { cellCls: 'bg-[#7030A0] text-white font-bold', fillHex: '7030A0', fontHex: 'FFFFFF', bold: true, tooltip };
    }
    if (arti === 'TRAINING' || code.startsWith('TR')) {
        return { cellCls: 'bg-[#FFFF00] text-gray-950 font-bold', fillHex: 'FFFF00', fontHex: '000000', bold: true, tooltip };
    }
    if (arti === 'SHIFT_2' || code.startsWith('N') || code === 'S2') {
        return { cellCls: 'bg-[#006740] text-white font-bold', fillHex: ROSTER_SHIFT2_HEX, fontHex: 'FFFFFF', bold: true, tooltip };
    }
    if (arti === 'SHIFT_1' || code.startsWith('D') || code === 'S1') {
        return { cellCls: 'bg-white text-gray-900 font-bold', fillHex: 'FFFFFF', fontHex: '000000', bold: true, tooltip };
    }
    if (arti === 'SAKIT' || arti === 'IZIN') {
        return { cellCls: 'bg-[#ED7D31] text-white font-bold', fillHex: 'ED7D31', fontHex: 'FFFFFF', bold: true, tooltip };
    }
    return { cellCls: 'bg-gray-200 text-gray-900 font-semibold', fillHex: 'E5E7EB', fontHex: '111827', bold: true, tooltip };
}

function getRosterCodeCellStyle(rawCode) {
    const p = getRosterCodePalette(rawCode);
    return { cellCls: p.cellCls, tooltip: p.tooltip };
}

function getRosterCodeShiftNumber(rawCode) {
    const code = String(rawCode || '').trim().toUpperCase();
    if (!code || code === '-') return 0;
    const rule = resolveRosterCodeRule(code);
    const arti = rule?.artiSistem || '';
    if (
        arti === 'LIBUR' || /^O+FF/.test(code) ||
        arti === 'CUTI' || code.startsWith('CCUTI') || code.startsWith('CUTI') ||
        arti === 'INDUKSI' || code.startsWith('INDK') || code.startsWith('INDUKSI') ||
        arti === 'MCU' || code.startsWith('MCU') || /^[DN]MC(?:U)?(?:\d*)?$/.test(code) ||
        arti === 'TRAINING' || code.startsWith('TR') ||
        arti === 'SAKIT' || arti === 'IZIN'
    ) {
        return 0;
    }
    if (arti === 'SHIFT_2' || code.startsWith('N') || code === 'S2') return 2;
    if (arti === 'SHIFT_1' || code.startsWith('D') || code === 'S1') return 1;
    return 0;
}

function getActiveScopeRosterRows() {
    const { ymKey } = getRosterActiveMonthYear();
    const teamInfo = (typeof getManpowerTeamInfo === 'function') ? getManpowerTeamInfo() : null;
    const effectiveSubMenu = (teamInfo?.isManpower && Array.isArray(teamInfo.allowedRosterSubTabs) && !teamInfo.allowedRosterSubTabs.includes(activeRosterSubMenu))
        ? teamInfo.defaultRosterSubTab
        : activeRosterSubMenu;
    return rosterState.filter(r => {
        if (typeof isRosterRowInMonth === 'function' && !isRosterRowInMonth(r, ymKey)) return false;
        if (!matchesRosterSubMenu(r.jabatan, effectiveSubMenu)) return false;
        return true;
    });
}

function getFilteredRosterRows() {
    const query = (document.getElementById('roster-search')?.value || '').trim().toLowerCase();
    const scopedRows = getActiveScopeRosterRows();
    if (!query) return scopedRows;
    return scopedRows.filter(r => {
        const linkedMp = typeof findManpowerForRosterRow === 'function' ? findManpowerForRosterRow(r) : null;
        const domisiliTxt = linkedMp?.domisili || r.domisili || '';
        return `${r.nrp} ${r.nama} ${r.jabatan} ${r.unit} ${r.lokasi || ''} ${domisiliTxt}`.toLowerCase().includes(query);
    });
}

function ensureRosterDayFilterSelect(daysInMonth, monthIdx, year) {
    const yearSel = document.getElementById('roster-filter-year');
    if (!yearSel || !yearSel.parentNode) return null;
    let daySel = document.getElementById('roster-filter-day');
    if (!daySel) {
        daySel = document.createElement('select');
        daySel.id = 'roster-filter-day';
        daySel.title = 'Filter kolom tanggal tertentu di Roster ALL';
        daySel.className = 'rounded-lg border border-gray-200 bg-gray-50 px-2.5 py-1.5 text-[10px] font-medium text-gray-700 focus:outline-none focus:ring-2 focus:ring-teal-500';
        daySel.addEventListener('change', () => renderRosterTable());
        yearSel.insertAdjacentElement('afterend', daySel);
    }
    const sig = `${year}-${monthIdx}-${daysInMonth}`;
    if (daySel.dataset.optionsSig !== sig) {
        const prevVal = daySel.value || 'all';
        const dayNames = (typeof DAYS_SHORT_ID !== 'undefined' && Array.isArray(DAYS_SHORT_ID))
            ? DAYS_SHORT_ID
            : ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
        let html = '<option value="all">Semua Tgl</option>';
        for (let d = 1; d <= daysInMonth; d++) {
            const dow = new Date(year, monthIdx, d).getDay();
            html += `<option value="${d}">Tgl ${d} (${dayNames[dow] || ''})</option>`;
        }
        daySel.innerHTML = html;
        daySel.dataset.optionsSig = sig;
        const prevNum = parseInt(prevVal, 10);
        if (prevVal !== 'all' && Number.isInteger(prevNum) && prevNum >= 1 && prevNum <= daysInMonth) {
            daySel.value = String(prevNum);
        } else {
            daySel.value = 'all';
        }
    }
    return daySel;
}

function getRosterVisibleDays(daysInMonth) {
    const daySel = document.getElementById('roster-filter-day');
    const raw = daySel ? String(daySel.value || 'all') : 'all';
    if (raw !== 'all') {
        const num = parseInt(raw, 10);
        if (Number.isInteger(num) && num >= 1 && num <= daysInMonth) {
            return [num];
        }
    }
    return Array.from({ length: daysInMonth }, (_, i) => i + 1);
}

let _lastRosterFooterCompareData = null;

// Kebutuhan standar Oilman per 1 shift pada masing-masing LS (Lube Station / Oil Storage) untuk Compare Footer
const ROSTER_COMPARE_OILMAN_LS_QUOTA = {
    'W1': 2,
    'W2': 2,
    'TA': 2,
    'PU': 2,
    'PT': 2,
    'PS': 2,
    'HL': 2,
    'PR': 1,
    'HU': 1,
    'SP': 1
};

function isKnownStaticBayQuota(uKey, role) {
    if (role === 'oilman') {
        if (typeof DEFAULT_OIL_STORAGE_BAYS !== 'undefined' && Array.isArray(DEFAULT_OIL_STORAGE_BAYS)) {
            if (DEFAULT_OIL_STORAGE_BAYS.some(b => canonicalizeRosterUnitKey(b.code, 'oilman') === uKey)) return true;
        }
        return Object.prototype.hasOwnProperty.call(ROSTER_UNIT_QUOTA_FALLBACK.oilman, uKey);
    }
    if (role === 'washingman') {
        if (typeof DEFAULT_WASHPAD_BAYS !== 'undefined' && Array.isArray(DEFAULT_WASHPAD_BAYS)) {
            if (DEFAULT_WASHPAD_BAYS.some(b => canonicalizeRosterUnitKey(b.code, 'washingman') === uKey)) return true;
        }
        return Object.prototype.hasOwnProperty.call(ROSTER_UNIT_QUOTA_FALLBACK.washingman, uKey);
    }
    return false;
}

function computeSingleRosterScopeRequirement(scopeKey, scopeRows, allMonthRows = []) {
    const normKey = normalizeRosterSubMenuKey(scopeKey);
    const cfg = ROSTER_SUBMENU_CONFIG[normKey];
    if (!cfg || !cfg.usesUnit) {
        return {
            scopeKey: normKey,
            label: cfg?.label || normKey,
            hasUnits: false,
            unitCount: 0,
            ltCount: 0,
            wtCount: 0,
            lsCount: 0,
            wpCount: 0,
            needS1: 0,
            needS2: 0,
            needDaily: 0,
            items: []
        };
    }

    const quotaRole = normKey === 'oilman'
        ? 'oilman'
        : (normKey === 'washingman'
            ? 'washingman'
            : (normKey === 'rigger-lowboy' ? 'rigger' : 'operator'));

    const haulingWtKeys = (normKey === 'washingman' && typeof getHaulingWtUnitKeysForRosterAlert === 'function')
        ? getHaulingWtUnitKeysForRosterAlert(allMonthRows)
        : new Set();

    const itemMap = new Map();
    (Array.isArray(scopeRows) ? scopeRows : []).forEach(r => {
        const rawUnit = String(r?.unit || '').trim();
        if (!rawUnit || rawUnit === '-' || (typeof isRosterSpareUnit === 'function' && isRosterSpareUnit(rawUnit))) return;
        const uKey = canonicalizeRosterUnitKey(rawUnit, quotaRole);
        if (!uKey) return;

        if (!itemMap.has(uKey)) {
            let kind = 'unit';
            let subType = 'UNIT';
            if (normKey === 'oilman') {
                if (/^LT\d+/i.test(uKey)) {
                    kind = 'unit';
                    subType = 'LT';
                } else {
                    kind = 'ls';
                    subType = 'LS';
                }
            } else if (normKey === 'washingman') {
                if (/^WT\d+/i.test(uKey)) {
                    kind = 'unit';
                    subType = 'WT';
                } else {
                    kind = 'wp';
                    subType = 'WP';
                }
            } else if (normKey === 'operator-lt-wt') {
                if (/^LT\d+/i.test(uKey)) subType = 'LT';
                else if (/^WT\d+/i.test(uKey)) subType = 'WT';
            }

            const cleanLok = String(r?.lokasi || '').trim();
            itemMap.set(uKey, {
                uKey,
                code: rawUnit.toUpperCase(),
                lokasi: (cleanLok && cleanLok !== '-') ? cleanLok : '',
                kind,
                subType,
                assignedRows: 0,
                qS1: 0,
                qS2: 0,
                qDaily: 0,
                scopeKey: normKey,
                scopeLabel: cfg.label
            });
        }
        const entry = itemMap.get(uKey);
        entry.assignedRows++;
        if (!entry.lokasi) {
            const cleanLok = String(r?.lokasi || '').trim();
            if (cleanLok && cleanLok !== '-') entry.lokasi = cleanLok;
        }
    });

    // Fallback bila kolom UNIT di baris roster kategori ini belum diisi sama sekali
    if (itemMap.size === 0 && typeof getScopedUnitsForRosterSubMenu === 'function') {
        const fallbackUnits = getScopedUnitsForRosterSubMenu(normKey, scopeRows);
        (fallbackUnits || []).forEach(u => {
            const rawUnit = String(u?.no_unit || '').trim();
            if (!rawUnit || rawUnit === '-') return;
            const uKey = canonicalizeRosterUnitKey(rawUnit, quotaRole);
            if (!uKey || itemMap.has(uKey)) return;
            const isArea = Boolean(u?.isArea);
            let kind = 'unit';
            let subType = 'UNIT';
            if (normKey === 'oilman') {
                kind = (isArea || !/^LT\d+/i.test(uKey)) ? 'ls' : 'unit';
                subType = kind === 'ls' ? 'LS' : 'LT';
            } else if (normKey === 'washingman') {
                kind = (isArea || !/^WT\d+/i.test(uKey)) ? 'wp' : 'unit';
                subType = kind === 'wp' ? 'WP' : 'WT';
            } else if (normKey === 'operator-lt-wt') {
                if (/^LT\d+/i.test(uKey)) subType = 'LT';
                else if (/^WT\d+/i.test(uKey)) subType = 'WT';
            }
            itemMap.set(uKey, {
                uKey,
                code: rawUnit.toUpperCase(),
                lokasi: String(u?.model_tipe || '').trim(),
                kind,
                subType,
                assignedRows: 0,
                qS1: 0,
                qS2: 0,
                qDaily: 0,
                scopeKey: normKey,
                scopeLabel: cfg.label
            });
        });
    }

    let unitCount = 0;
    let ltCount = 0;
    let wtCount = 0;
    let lsCount = 0;
    let wpCount = 0;
    let needS1 = 0;
    let needS2 = 0;

    const items = Array.from(itemMap.values());
    items.forEach(it => {
        let qBase = 1;
        if (quotaRole === 'operator') {
            qBase = 1;
        } else if (quotaRole === 'oilman') {
            if (it.kind === 'ls') {
                if (Object.prototype.hasOwnProperty.call(ROSTER_COMPARE_OILMAN_LS_QUOTA, it.uKey)) {
                    qBase = ROSTER_COMPARE_OILMAN_LS_QUOTA[it.uKey];
                } else if (it.assignedRows > 0) {
                    qBase = Math.max(1, Math.round(it.assignedRows / 2));
                } else {
                    qBase = typeof getRosterUnitShiftQuota === 'function' ? getRosterUnitShiftQuota(it.uKey, 'oilman') : 2;
                }
            } else {
                qBase = typeof getRosterUnitShiftQuota === 'function' ? getRosterUnitShiftQuota(it.uKey, 'oilman') : 2;
            }
        } else if (quotaRole === 'washingman') {
            if (it.kind === 'wp' && !isKnownStaticBayQuota(it.uKey, 'washingman') && it.assignedRows > 0) {
                qBase = Math.max(1, Math.round(it.assignedRows / 2));
            } else {
                qBase = typeof getRosterUnitShiftQuota === 'function' ? getRosterUnitShiftQuota(it.uKey, 'washingman') : 2;
            }
        } else if (quotaRole === 'rigger') {
            qBase = typeof getRosterUnitShiftQuota === 'function' ? getRosterUnitShiftQuota(it.uKey, 'rigger') : 1;
        }

        const skipShift2 = normKey === 'operator-exca-dozer'
            || (typeof ROSTER_ALERT_SHIFT1_ONLY_UNITS !== 'undefined' && ROSTER_ALERT_SHIFT1_ONLY_UNITS.has(it.uKey))
            || (normKey === 'washingman' && haulingWtKeys.has(it.uKey))
            || (normKey === 'rigger-lowboy' && typeof isHelperLowboyUnitForRosterAlert === 'function' && isHelperLowboyUnitForRosterAlert(null, it.uKey, allMonthRows));

        it.qS1 = Math.max(0, Number(qBase) || 0);
        it.qS2 = skipShift2 ? 0 : it.qS1;
        it.qDaily = it.qS1 + it.qS2;

        if (it.kind === 'ls') lsCount++;
        else if (it.kind === 'wp') wpCount++;
        else {
            unitCount++;
            if (it.subType === 'LT') ltCount++;
            else if (it.subType === 'WT') wtCount++;
        }

        needS1 += it.qS1;
        needS2 += it.qS2;
    });

    items.sort((a, b) => {
        const order = { unit: 0, ls: 1, wp: 2 };
        if (order[a.kind] !== order[b.kind]) return order[a.kind] - order[b.kind];
        return a.code.localeCompare(b.code, 'id', { numeric: true });
    });

    return {
        scopeKey: normKey,
        label: cfg.label,
        hasUnits: items.length > 0,
        unitCount,
        ltCount,
        wtCount,
        lsCount,
        wpCount,
        needS1,
        needS2,
        needDaily: needS1 + needS2,
        items
    };
}

function buildRosterScopeSummaryLabel(req) {
    if (!req || !req.hasUnits) return '';
    const k = req.scopeKey;
    if (k === 'oilman') {
        const parts = [];
        if (req.ltCount > 0) parts.push(`${req.ltCount} LT`);
        if (req.lsCount > 0) parts.push(`${req.lsCount} LS`);
        return parts.join(' + ') || `${req.unitCount} Unit`;
    }
    if (k === 'washingman') {
        const parts = [];
        if (req.wtCount > 0) parts.push(`${req.wtCount} WT`);
        if (req.wpCount > 0) parts.push(`${req.wpCount} WP`);
        return parts.join(' + ') || `${req.unitCount} Unit`;
    }
    if (k === 'operator-lt-wt') {
        const parts = [];
        if (req.ltCount > 0) parts.push(`${req.ltCount} LT`);
        if (req.wtCount > 0) parts.push(`${req.wtCount} WT`);
        if (parts.length === 2) return `${parts.join(' + ')} (${req.unitCount} Unit)`;
        return parts[0] || `${req.unitCount} Unit`;
    }
    if (k === 'operator-forklift') return `${req.unitCount} Unit FL`;
    if (k === 'operator-telehandler') return `${req.unitCount} Unit TH`;
    if (k === 'operator-crane') return `${req.unitCount} Unit Crane`;
    if (k === 'operator-exca-dozer') return `${req.unitCount} Unit Exca/Dozer`;
    if (k === 'driver-elf') return `${req.unitCount} Unit Driver`;
    if (k === 'rigger-lowboy') return `${req.unitCount} Unit Lifting`;
    if (k === 'all') {
        const parts = [];
        if (req.unitCount > 0) parts.push(`${req.unitCount} Unit`);
        if (req.lsCount > 0) parts.push(`${req.lsCount} LS`);
        if (req.wpCount > 0) parts.push(`${req.wpCount} WP`);
        return parts.join(' + ');
    }
    return `${req.unitCount} Unit`;
}

function computeRosterActiveRequirementSummary(rows, ymKey) {
    const scopeKey = normalizeRosterSubMenuKey(activeRosterSubMenu);
    const allMonthRows = (typeof rosterState !== 'undefined' && Array.isArray(rosterState))
        ? rosterState.filter(r => (typeof isRosterRowInMonth === 'function' ? isRosterRowInMonth(r, ymKey) : true))
        : rows;

    if (scopeKey !== 'all') {
        const single = computeSingleRosterScopeRequirement(scopeKey, rows, allMonthRows);
        single.summaryLabel = buildRosterScopeSummaryLabel(single);
        single.breakdown = [single];
        return single;
    }

    const opScopes = [
        'operator-lt-wt',
        'oilman',
        'washingman',
        'operator-crane',
        'operator-telehandler',
        'operator-forklift',
        'operator-exca-dozer',
        'driver-elf',
        'rigger-lowboy'
    ];
    const uniqueUnits = new Set();
    const uniqueLt = new Set();
    const uniqueWt = new Set();
    const uniqueLs = new Set();
    const uniqueWp = new Set();
    const breakdown = [];
    let needS1 = 0;
    let needS2 = 0;

    opScopes.forEach(sk => {
        const subRows = rows.filter(r => matchesRosterSubMenu(r.jabatan, sk));
        if (!subRows.length) return;
        const subReq = computeSingleRosterScopeRequirement(sk, subRows, allMonthRows);
        if (!subReq.hasUnits) return;
        subReq.summaryLabel = buildRosterScopeSummaryLabel(subReq);
        breakdown.push(subReq);
        needS1 += subReq.needS1;
        needS2 += subReq.needS2;
        subReq.items.forEach(it => {
            if (it.kind === 'ls') uniqueLs.add(it.uKey);
            else if (it.kind === 'wp') uniqueWp.add(it.uKey);
            else {
                uniqueUnits.add(it.uKey);
                if (/^LT\d+/i.test(it.uKey)) uniqueLt.add(it.uKey);
                else if (/^WT\d+/i.test(it.uKey)) uniqueWt.add(it.uKey);
            }
        });
    });

    const combined = {
        scopeKey: 'all',
        label: 'Semua Jabatan Operasional',
        hasUnits: breakdown.length > 0,
        unitCount: uniqueUnits.size,
        ltCount: uniqueLt.size,
        wtCount: uniqueWt.size,
        lsCount: uniqueLs.size,
        wpCount: uniqueWp.size,
        needS1,
        needS2,
        needDaily: needS1 + needS2,
        items: breakdown.flatMap(b => b.items),
        breakdown
    };
    combined.summaryLabel = buildRosterScopeSummaryLabel(combined);
    return combined;
}

function closeRosterUnitCompareModal() {
    const el = document.getElementById('modal-roster-unit-compare');
    if (el) {
        if (el._escHandler) document.removeEventListener('keydown', el._escHandler);
        el.remove();
    }
}
window.closeRosterUnitCompareModal = closeRosterUnitCompareModal;

function openRosterUnitCompareModal() {
    const data = _lastRosterFooterCompareData;
    if (!data || !data.req || !data.req.hasUnits) return;
    closeRosterUnitCompareModal();

    const { req, periodLabel, shortS1Days, shortS2Days, shortDailyDays } = data;
    const isDark = document.documentElement.getAttribute('data-pantau-theme') === 'obsidian-glass';
    const cardBg = isDark
        ? 'linear-gradient(155deg, rgba(32, 32, 36, 0.98) 0%, rgba(22, 22, 26, 0.99) 100%)'
        : '#FFFFFF';
    const cardBorder = isDark ? 'rgba(255, 255, 255, 0.14)' : '#E2E8F0';
    const titleColor = isDark ? '#F5F5F7' : '#0F172A';
    const subColor = isDark ? '#A1A1AA' : '#64748B';
    const statBg = isDark ? 'rgba(255, 255, 255, 0.05)' : '#F8FAFC';
    const rowBorder = isDark ? 'rgba(255, 255, 255, 0.08)' : '#E2E8F0';
    const thBg = isDark ? 'rgba(255, 255, 255, 0.06)' : '#F1F5F9';
    const closeBg = isDark ? 'rgba(255, 255, 255, 0.08)' : '#F1F5F9';
    const closeColor = isDark ? '#E4E4E7' : '#475569';

    const isAllMode = req.scopeKey === 'all';
    const areaTotal = req.lsCount + req.wpCount;
    const areaTitle = req.lsCount > 0 && req.wpCount > 0
        ? 'LS & Washpad'
        : (req.wpCount > 0 ? 'Total Washpad' : 'Total LS');

    let tableBodyHtml = '';
    if (isAllMode) {
        tableBodyHtml = (req.breakdown || []).map(b => `
            <tr style="border-bottom:1px solid ${rowBorder};">
                <td class="py-2 px-3 font-semibold text-[11.5px]" style="color:${titleColor};">${escapeHtml(b.label)}</td>
                <td class="py-2 px-2.5 text-[11px] font-mono" style="color:${subColor};">${escapeHtml(b.summaryLabel)}</td>
                <td class="py-2 px-2 text-center font-mono font-bold text-[11.5px]" style="color:${titleColor};">${b.needS1}</td>
                <td class="py-2 px-2 text-center font-mono font-bold text-[11.5px]" style="color:${titleColor};">${b.needS2}</td>
                <td class="py-2 px-2.5 text-center font-mono font-extrabold text-[11.5px]" style="color:${isDark ? '#38BDF8' : '#0284C7'};">${b.needDaily}</td>
            </tr>
        `).join('');
    } else {
        tableBodyHtml = (req.items || []).map(it => {
            const typeTag = it.kind === 'ls'
                ? 'LS'
                : (it.kind === 'wp' ? 'WP' : (it.subType || 'UNIT'));
            const tagBg = it.kind === 'ls'
                ? (isDark ? 'rgba(245, 158, 11, 0.18)' : '#FEF3C7')
                : (it.kind === 'wp'
                    ? (isDark ? 'rgba(14, 165, 233, 0.18)' : '#E0F2FE')
                    : (isDark ? 'rgba(16, 185, 129, 0.18)' : '#D1FAE5'));
            const tagColor = it.kind === 'ls'
                ? (isDark ? '#FBBF24' : '#B45309')
                : (it.kind === 'wp'
                    ? (isDark ? '#38BDF8' : '#0369A1')
                    : (isDark ? '#34D399' : '#047857'));
            return `
                <tr style="border-bottom:1px solid ${rowBorder};">
                    <td class="py-2 px-3">
                        <div class="flex items-center gap-1.5">
                            <span class="px-1.5 py-0.5 rounded text-[9px] font-bold font-mono" style="background:${tagBg};color:${tagColor};">${escapeHtml(typeTag)}</span>
                            <span class="font-mono font-bold text-[11.5px]" style="color:${titleColor};">${escapeHtml(it.code)}</span>
                        </div>
                        ${it.lokasi ? `<p class="text-[10px] mt-0.5 truncate max-w-[210px]" style="color:${subColor};">${escapeHtml(it.lokasi)}</p>` : ''}
                    </td>
                    <td class="py-2 px-2 text-center font-mono text-[11px]" style="color:${subColor};">${it.assignedRows}</td>
                    <td class="py-2 px-2 text-center font-mono font-bold text-[11.5px]" style="color:${titleColor};">${it.qS1}</td>
                    <td class="py-2 px-2 text-center font-mono font-bold text-[11.5px]" style="color:${it.qS2 === 0 ? subColor : titleColor};">${it.qS2}</td>
                    <td class="py-2 px-2.5 text-center font-mono font-extrabold text-[11.5px]" style="color:${isDark ? '#38BDF8' : '#0284C7'};">${it.qDaily}</td>
                </tr>
            `;
        }).join('');
    }

    const overlay = document.createElement('div');
    overlay.id = 'modal-roster-unit-compare';
    overlay.className = 'fixed inset-0 z-[9999] flex items-center justify-center p-4';
    overlay.style.background = isDark ? 'rgba(8, 9, 12, 0.74)' : 'rgba(15, 23, 42, 0.45)';
    overlay.style.backdropFilter = 'blur(8px)';
    overlay.style.webkitBackdropFilter = 'blur(8px)';

    overlay.innerHTML = `
        <div role="dialog" aria-modal="true" class="w-full max-w-[560px] max-h-[84vh] flex flex-col rounded-2xl shadow-2xl overflow-hidden" style="background:${cardBg};border:1px solid ${cardBorder};">
            <div class="px-4 py-3.5 flex items-start justify-between gap-3 shrink-0" style="border-bottom:1px solid ${cardBorder};">
                <div class="min-w-0">
                    <h3 class="text-[14px] font-extrabold leading-snug" style="color:${titleColor};">Rincian Compare Unit &amp; LS · ${escapeHtml(req.label)}</h3>
                    <p class="text-[11px] mt-0.5" style="color:${subColor};">${escapeHtml(periodLabel)} • ${escapeHtml(req.summaryLabel)}</p>
                </div>
                <button type="button" onclick="closeRosterUnitCompareModal()" class="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 cursor-pointer" style="background:${closeBg};color:${closeColor};">
                    <i class="fa-solid fa-xmark text-xs"></i>
                </button>
            </div>
            <div class="p-4 space-y-3 overflow-y-auto flex-1">
                <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <div class="rounded-xl p-2.5" style="background:${statBg};border:1px solid ${rowBorder};">
                        <p class="text-[9.5px] font-bold uppercase tracking-wide" style="color:${subColor};">Total Unit</p>
                        <p class="text-[16px] font-extrabold font-mono mt-0.5" style="color:${titleColor};">${req.unitCount}</p>
                    </div>
                    <div class="rounded-xl p-2.5" style="background:${statBg};border:1px solid ${rowBorder};">
                        <p class="text-[9.5px] font-bold uppercase tracking-wide" style="color:${subColor};">${escapeHtml(areaTitle)}</p>
                        <p class="text-[16px] font-extrabold font-mono mt-0.5" style="color:${titleColor};">${areaTotal}</p>
                    </div>
                    <div class="rounded-xl p-2.5" style="background:${statBg};border:1px solid ${rowBorder};">
                        <p class="text-[9.5px] font-bold uppercase tracking-wide" style="color:${subColor};">Per Shift (S1 / S2)</p>
                        <p class="text-[15px] font-extrabold font-mono mt-0.5" style="color:${titleColor};">${req.needS1 === req.needS2 ? req.needS1 : `${req.needS1} / ${req.needS2}`}</p>
                    </div>
                    <div class="rounded-xl p-2.5" style="background:${statBg};border:1px solid ${rowBorder};">
                        <p class="text-[9.5px] font-bold uppercase tracking-wide" style="color:${subColor};">Total / Hari</p>
                        <p class="text-[16px] font-extrabold font-mono mt-0.5" style="color:${isDark ? '#38BDF8' : '#0284C7'};">${req.needDaily} <span class="text-[10px] font-semibold">org</span></p>
                    </div>
                </div>
                <div class="rounded-xl px-3 py-2 text-[10.5px] flex flex-wrap items-center gap-x-4 gap-y-1" style="background:${statBg};border:1px solid ${rowBorder};color:${subColor};">
                    <span>Tgl Kurang S1: <strong style="color:${shortS1Days > 0 ? '#EF4444' : '#10B981'};">${shortS1Days} tgl</strong></span>
                    <span>Tgl Kurang S2: <strong style="color:${shortS2Days > 0 ? '#EF4444' : '#10B981'};">${shortS2Days} tgl</strong></span>
                    <span>Tgl Kurang Harian: <strong style="color:${shortDailyDays > 0 ? '#EF4444' : '#10B981'};">${shortDailyDays} tgl</strong></span>
                </div>
                <div class="rounded-xl overflow-hidden" style="border:1px solid ${rowBorder};">
                    <table class="w-full text-left border-collapse">
                        <thead>
                            <tr style="background:${thBg};border-bottom:1px solid ${rowBorder};">
                                <th class="py-2 px-3 text-[10px] font-bold uppercase tracking-wide" style="color:${subColor};">${isAllMode ? 'Kategori Roster' : 'Unit / LS'}</th>
                                <th class="py-2 px-2 text-${isAllMode ? 'left' : 'center'} text-[10px] font-bold uppercase tracking-wide" style="color:${subColor};">${isAllMode ? 'Total Unit &amp; LS' : 'Roster'}</th>
                                <th class="py-2 px-2 text-center text-[10px] font-bold uppercase tracking-wide" style="color:${subColor};">S1</th>
                                <th class="py-2 px-2 text-center text-[10px] font-bold uppercase tracking-wide" style="color:${subColor};">S2</th>
                                <th class="py-2 px-2.5 text-center text-[10px] font-bold uppercase tracking-wide" style="color:${subColor};">Per Hari</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${tableBodyHtml}
                            <tr style="background:${thBg};">
                                <td colspan="2" class="py-2 px-3 font-extrabold text-[11px] uppercase" style="color:${titleColor};">Total Kebutuhan MP</td>
                                <td class="py-2 px-2 text-center font-mono font-extrabold text-[11.5px]" style="color:${titleColor};">${req.needS1}</td>
                                <td class="py-2 px-2 text-center font-mono font-extrabold text-[11.5px]" style="color:${titleColor};">${req.needS2}</td>
                                <td class="py-2 px-2.5 text-center font-mono font-extrabold text-[12px]" style="color:${isDark ? '#38BDF8' : '#0284C7'};">${req.needDaily}</td>
                            </tr>
                        </tbody>
                    </table>
                </div>
                <p class="text-[10px] leading-relaxed" style="color:${subColor};">
                    ${isAllMode
            ? 'Kebutuhan per shift menggabungkan Operator/Driver dan MP pendamping (mis. 1 LT = 1 Operator + 2 Oilman, 1 WT = 1 Operator + 2 Washingman) beserta seluruh LS Oilman dan Washpad. GL dan Admin tidak dihitung dalam kebutuhan unit.'
            : 'Selisih negatif (merah) pada footer tabel menandakan jumlah personil masuk pada tanggal tersebut kurang dari total kebutuhan unit/LS.'}
                </p>
            </div>
        </div>
    `;

    const onKeyDown = (e) => {
        if (e.key === 'Escape') closeRosterUnitCompareModal();
    };
    overlay._escHandler = onKeyDown;
    overlay.addEventListener('click', (e) => {
        if (e.target === overlay) closeRosterUnitCompareModal();
    });
    document.addEventListener('keydown', onKeyDown);
    document.body.appendChild(overlay);
}
window.openRosterUnitCompareModal = openRosterUnitCompareModal;

function renderRosterShiftSummaryFooter(displayRows = null) {
    const tfoot = document.getElementById('roster-table-foot');
    if (!tfoot) return;

    const rows = Array.isArray(displayRows) ? displayRows : getFilteredRosterRows();
    if (!rows.length) {
        tfoot.innerHTML = '';
        _lastRosterFooterCompareData = null;
        return;
    }

    const { monthIdx, year, ymKey, daysInMonth } = getRosterActiveMonthYear();
    const monthName = (typeof MONTH_NAMES_ID !== 'undefined' && MONTH_NAMES_ID[monthIdx]) ? MONTH_NAMES_ID[monthIdx] : '';
    const periodLabel = `${monthName ? monthName + ' ' : ''}${year}`;
    const days = getRosterVisibleDays(daysInMonth);

    const shift1Counts = new Array(daysInMonth + 1).fill(0);
    const shift2Counts = new Array(daysInMonth + 1).fill(0);

    rows.forEach(r => {
        const sched = r.scheduleByMonth?.[ymKey] || {};
        for (let d = 1; d <= daysInMonth; d++) {
            const shiftNum = getRosterCodeShiftNumber(sched[d]);
            if (shiftNum === 1) shift1Counts[d]++;
            else if (shiftNum === 2) shift2Counts[d]++;
        }
    });

    const req = computeRosterActiveRequirementSummary(rows, ymKey);
    const hasCompare = Boolean(req.hasUnits && (req.needS1 > 0 || req.needS2 > 0));

    let shortS1Days = 0;
    let shortS2Days = 0;
    let shortDailyDays = 0;
    if (hasCompare) {
        days.forEach(d => {
            if (req.needS1 > 0 && shift1Counts[d] < req.needS1) shortS1Days++;
            if (req.needS2 > 0 && shift2Counts[d] < req.needS2) shortS2Days++;
            if (req.needDaily > 0 && (shift1Counts[d] + shift2Counts[d]) < req.needDaily) shortDailyDays++;
        });
    }

    _lastRosterFooterCompareData = {
        req,
        periodLabel,
        shortS1Days,
        shortS2Days,
        shortDailyDays
    };

    const formatDiffText = (diff) => (diff > 0 ? `+${diff}` : String(diff));

    const shift1Cells = days.map(d => {
        const cnt = shift1Counts[d];
        const diff = hasCompare && req.needS1 > 0 ? (cnt - req.needS1) : null;
        const isShort = diff !== null && diff < 0;
        const diffCls = isShort
            ? 'text-red-600 font-bold'
            : (diff === 0 ? 'text-emerald-600 font-semibold' : 'text-sky-600 font-semibold');
        const cellBgCls = isShort ? 'roster-compare-short-s1 bg-red-50/85' : 'bg-white';
        const titleTxt = hasCompare
            ? `Tgl ${d} ${periodLabel} • Shift 1 (Siang): ${cnt} org vs Kebutuhan ${req.needS1} org (${formatDiffText(cnt - req.needS1)} org)`
            : `Tgl ${d} ${periodLabel} • Shift 1 (Siang): ${cnt} orang`;
        return `<td title="${escapeHtml(titleTxt)}" class="py-1.5 px-1 text-center font-mono text-[10px] leading-tight whitespace-nowrap ${cellBgCls} ${cnt > 0 ? 'font-bold text-gray-800' : 'font-normal text-gray-300'}"><div>${cnt}</div>${diff !== null ? `<div class="text-[8px] leading-none mt-0.5 ${diffCls}">${escapeHtml(formatDiffText(diff))}</div>` : ''}</td>`;
    }).join('');

    const shift2Cells = days.map(d => {
        const cnt = shift2Counts[d];
        const diff = hasCompare && req.needS2 > 0 ? (cnt - req.needS2) : null;
        const isShort = diff !== null && diff < 0;
        const diffCls = isShort
            ? 'text-amber-300 font-extrabold'
            : (diff === 0 ? 'text-emerald-200 font-semibold' : 'text-white/80 font-semibold');
        const cellBgCls = isShort ? 'roster-compare-short-s2 bg-[#991B1B]' : 'bg-[#006740]';
        const titleTxt = hasCompare && req.needS2 > 0
            ? `Tgl ${d} ${periodLabel} • Shift 2 (Malam): ${cnt} org vs Kebutuhan ${req.needS2} org (${formatDiffText(cnt - req.needS2)} org)`
            : (hasCompare && req.needS2 === 0
                ? `Tgl ${d} ${periodLabel} • Shift 2 (Malam): ${cnt} orang (Tidak ada jadwal malam)`
                : `Tgl ${d} ${periodLabel} • Shift 2 (Malam): ${cnt} orang`);
        return `<td title="${escapeHtml(titleTxt)}" class="py-1.5 px-1 text-center font-mono text-[10px] leading-tight whitespace-nowrap ${cellBgCls} ${cnt > 0 ? 'font-bold text-white' : 'font-normal text-white/45'}"><div>${cnt}</div>${diff !== null ? `<div class="text-[8px] leading-none mt-0.5 ${diffCls}">${escapeHtml(formatDiffText(diff))}</div>` : ''}</td>`;
    }).join('');

    const totalDailyCells = days.map(d => {
        const cnt = shift1Counts[d] + shift2Counts[d];
        const diff = hasCompare && req.needDaily > 0 ? (cnt - req.needDaily) : null;
        const isShort = diff !== null && diff < 0;
        const diffCls = isShort
            ? 'text-red-600 font-bold'
            : (diff === 0 ? 'text-emerald-600 font-semibold' : 'text-sky-600 font-semibold');
        const cellBgCls = isShort ? 'roster-compare-short-daily bg-red-50/90' : 'bg-slate-50';
        const titleTxt = hasCompare
            ? `Tgl ${d} ${periodLabel} • Total Harian (S1+S2): ${cnt} org vs Kebutuhan ${req.needDaily} org/hari (${formatDiffText(cnt - req.needDaily)} org)`
            : `Tgl ${d} ${periodLabel} • Total Harian (S1+S2): ${cnt} orang`;
        return `<td title="${escapeHtml(titleTxt)}" class="py-1.5 px-1 text-center font-mono text-[10px] leading-tight whitespace-nowrap ${cellBgCls} ${cnt > 0 ? 'font-bold text-slate-900' : 'font-normal text-slate-300'}"><div>${cnt}</div>${diff !== null ? `<div class="text-[8px] leading-none mt-0.5 ${diffCls}">${escapeHtml(formatDiffText(diff))}</div>` : ''}</td>`;
    }).join('');

    const isCompactMobKaryawan = (typeof getCurrentRosterActor === 'function' && getCurrentRosterActor().type === 'karyawan')
        && (typeof window !== 'undefined' && window.innerWidth < 1024);

    const s1ShortBadge = hasCompare
        ? (shortS1Days > 0
            ? `<span class="inline-flex items-center px-1.5 py-0.5 rounded bg-red-100 text-red-700 text-[8.5px] font-bold">${shortS1Days} tgl kurang</span>`
            : `<span class="inline-flex items-center px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 text-[8.5px] font-semibold">Terpenuhi</span>`)
        : '';
    const s2ShortBadge = hasCompare
        ? (req.needS2 === 0
            ? `<span class="inline-flex items-center px-1.5 py-0.5 rounded bg-white/15 text-white/85 text-[8.5px] font-medium">Tidak ada Shift 2</span>`
            : (shortS2Days > 0
                ? `<span class="inline-flex items-center px-1.5 py-0.5 rounded bg-red-900/75 text-amber-200 text-[8.5px] font-bold">${shortS2Days} tgl kurang</span>`
                : `<span class="inline-flex items-center px-1.5 py-0.5 rounded bg-white/15 text-emerald-100 text-[8.5px] font-semibold">Terpenuhi</span>`))
        : '';
    const dailyShortBadge = hasCompare
        ? (shortDailyDays > 0
            ? `<span class="inline-flex items-center px-1.5 py-0.5 rounded bg-red-100 text-red-700 text-[8.5px] font-bold">${shortDailyDays} tgl kurang</span>`
            : `<span class="inline-flex items-center px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 text-[8.5px] font-semibold">Terpenuhi</span>`)
        : '';
    const unitInfoPillHtml = hasCompare
        ? `<button type="button" onclick="openRosterUnitCompareModal()" title="Klik untuk melihat rincian Unit, LS &amp; kebutuhan MP" class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-sky-100/90 hover:bg-sky-200/80 text-sky-800 text-[8.5px] font-bold transition-colors cursor-pointer"><span>${escapeHtml(req.summaryLabel)}</span><i class="fa-solid fa-circle-info text-[8.5px] text-sky-600"></i></button>`
        : '';

    tfoot.innerHTML = isCompactMobKaryawan ? `
        <tr class="roster-summary-s1 bg-white">
            <td colspan="2" class="py-1.5 px-3 bg-white whitespace-nowrap">
                <div class="flex items-center gap-2">
                    <span class="w-2 h-2 rounded-full bg-white border border-gray-500 shrink-0"></span>
                    <span class="font-bold tracking-wide text-gray-900 text-[10px]">SHIFT 1</span>
                    <span class="text-[8.5px] font-medium text-gray-500">Siang (DWS)</span>
                </div>
            </td>
            <td colspan="2" class="py-1.5 px-2 bg-white whitespace-nowrap">${s1ShortBadge}</td>
            ${shift1Cells}
        </tr>
        <tr class="roster-summary-s2 bg-[#006740] text-white">
            <td colspan="2" class="py-1.5 px-3 bg-[#006740] whitespace-nowrap">
                <div class="flex items-center gap-2">
                    <span class="w-2 h-2 rounded-full bg-white shrink-0"></span>
                    <span class="font-bold tracking-wide text-white text-[10px]">SHIFT 2</span>
                    <span class="text-[8.5px] font-medium text-white/85">Malam (NWS)</span>
                </div>
            </td>
            <td colspan="2" class="py-1.5 px-2 bg-[#006740] whitespace-nowrap">${s2ShortBadge}</td>
            ${shift2Cells}
        </tr>
        <tr class="roster-summary-total bg-slate-50">
            <td colspan="2" class="py-1.5 px-3 bg-slate-50 whitespace-nowrap">
                <div class="flex items-center gap-2">
                    <span class="w-2 h-2 rounded-full bg-slate-600 shrink-0"></span>
                    <span class="font-bold tracking-wide text-slate-900 text-[10px]">TOTAL HARI</span>
                    <span class="text-[8.5px] font-medium text-slate-500">S1 + S2</span>
                </div>
            </td>
            <td colspan="2" class="py-1.5 px-2 bg-slate-50 whitespace-nowrap">
                <div class="flex items-center gap-1.5">${unitInfoPillHtml}${dailyShortBadge}</div>
            </td>
            ${totalDailyCells}
        </tr>
    ` : `
        <tr class="roster-summary-s1 bg-white">
            <td colspan="2" data-bulk-merge-col="1" class="py-1.5 px-3 sticky left-0 z-20 bg-white border-r-0 shadow-[4px_0_8px_-4px_rgba(0,0,0,0.06)] sm:shadow-none whitespace-nowrap">
                <div class="flex items-center gap-2">
                    <span class="w-2 h-2 rounded-full bg-white border border-gray-500 shrink-0"></span>
                    <span class="font-bold tracking-wide text-gray-900 text-[10px]">SHIFT 1</span>
                </div>
            </td>
            <td class="py-1.5 px-2.5 sm:sticky sm:left-[188px] z-20 bg-white sm:shadow-[4px_0_8px_-4px_rgba(0,0,0,0.06)] text-right whitespace-nowrap">
                <span class="text-[8.5px] font-medium text-gray-500">Siang (DWS)</span>
            </td>
            <td colspan="4" class="py-1.5 px-2.5 bg-white whitespace-nowrap">
                ${hasCompare ? `<div onclick="openRosterUnitCompareModal()" title="Klik untuk melihat rincian Unit &amp; LS" class="inline-flex items-center gap-2 text-[9px] text-gray-600 cursor-pointer"><span>Target: <strong class="font-mono text-gray-800">${req.needS1}</strong> org</span>${s1ShortBadge}</div>` : ''}
            </td>
            ${shift1Cells}
        </tr>
        <tr class="roster-summary-s2 bg-[#006740] text-white">
            <td colspan="2" data-bulk-merge-col="1" class="py-1.5 px-3 sticky left-0 z-20 bg-[#006740] border-r-0 shadow-[4px_0_8px_-4px_rgba(0,0,0,0.06)] sm:shadow-none whitespace-nowrap">
                <div class="flex items-center gap-2">
                    <span class="w-2 h-2 rounded-full bg-white shrink-0"></span>
                    <span class="font-bold tracking-wide text-white text-[10px]">SHIFT 2</span>
                </div>
            </td>
            <td class="py-1.5 px-2.5 sm:sticky sm:left-[188px] z-20 bg-[#006740] sm:shadow-[4px_0_8px_-4px_rgba(0,0,0,0.06)] text-right whitespace-nowrap">
                <span class="text-[8.5px] font-medium text-white/85">Malam (NWS)</span>
            </td>
            <td colspan="4" class="py-1.5 px-2.5 bg-[#006740] whitespace-nowrap">
                ${hasCompare ? `<div onclick="openRosterUnitCompareModal()" title="Klik untuk melihat rincian Unit &amp; LS" class="inline-flex items-center gap-2 text-[9px] text-white/90 cursor-pointer">${req.needS2 > 0 ? `<span>Target: <strong class="font-mono text-white">${req.needS2}</strong> org</span>` : ''}${s2ShortBadge}</div>` : ''}
            </td>
            ${shift2Cells}
        </tr>
        <tr class="roster-summary-total bg-slate-50">
            <td colspan="2" data-bulk-merge-col="1" class="py-1.5 px-3 sticky left-0 z-20 bg-slate-50 border-r-0 shadow-[4px_0_8px_-4px_rgba(0,0,0,0.06)] sm:shadow-none whitespace-nowrap">
                <div class="flex items-center gap-2">
                    <span class="w-2 h-2 rounded-full bg-slate-600 shrink-0"></span>
                    <span class="font-bold tracking-wide text-slate-900 text-[10px]">TOTAL HARI</span>
                </div>
            </td>
            <td class="py-1.5 px-2.5 sm:sticky sm:left-[188px] z-20 bg-slate-50 sm:shadow-[4px_0_8px_-4px_rgba(0,0,0,0.06)] text-right whitespace-nowrap">
                <span class="text-[8.5px] font-medium text-slate-500">Siang + Malam</span>
            </td>
            <td colspan="4" class="py-1.5 px-2.5 bg-slate-50 whitespace-nowrap">
                ${hasCompare ? `<div class="flex items-center gap-2 text-[9px] text-slate-600">${unitInfoPillHtml}<span>Target: <strong class="font-mono text-slate-900">${req.needDaily}</strong> org/hari</span>${dailyShortBadge}</div>` : ''}
            </td>
            ${totalDailyCells}
        </tr>
    `;

    const tableEl = document.getElementById('table-roster');
    if (tableEl && typeof decorateTableFooterWithBulkSelect === 'function') {
        decorateTableFooterWithBulkSelect(tableEl);
    }
}

function toggleRosterSort(column) {
    if (rosterSortState.column !== column) rosterSortState = { column, direction: 'desc' };
    else if (rosterSortState.direction === 'desc') rosterSortState.direction = 'asc';
    else rosterSortState = { column: null, direction: 'none' };
    renderRosterTable();
}

let rosterTablePage = 1;
let rosterTablePageSize = (typeof TABLE_PAGE_SIZE !== 'undefined') ? TABLE_PAGE_SIZE : 50;
let rosterTableLastSig = '';
const PANTAU_ROSTER_CUSTOM_ORDER_LS_KEY = 'pantau_se_roster_custom_order_v1';
let _rosterCustomOrderBootApplied = false;
let _rosterRowReorderDrag = null;

function getRosterRowOrderKey(row) {
    const nrp = String(row?.nrp || '').trim().toUpperCase();
    if (nrp && nrp !== '-') return nrp;
    return row?.id !== undefined && row?.id !== null ? `ID:${row.id}` : '';
}

function readRosterCustomOrderLocal() {
    try {
        const raw = localStorage.getItem(PANTAU_ROSTER_CUSTOM_ORDER_LS_KEY);
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? parsed.map(x => String(x || '').trim()).filter(Boolean) : [];
    } catch (_) {
        return [];
    }
}

function saveRosterCustomOrderLocal(list = rosterState) {
    if (!Array.isArray(list)) return;
    const seen = new Set();
    const keys = [];
    list.forEach((row) => {
        const k = getRosterRowOrderKey(row);
        if (k && !seen.has(k)) {
            seen.add(k);
            keys.push(k);
        }
    });
    try {
        localStorage.setItem(PANTAU_ROSTER_CUSTOM_ORDER_LS_KEY, JSON.stringify(keys));
    } catch (_) { /* ignore quota */ }
}

function applySavedRosterCustomOrder(list) {
    if (!Array.isArray(list) || list.length <= 1) return list;
    const saved = readRosterCustomOrderLocal();
    if (!saved.length) return list;
    const rankMap = new Map();
    saved.forEach((k, idx) => {
        if (!rankMap.has(k)) rankMap.set(k, idx);
    });
    let matched = false;
    for (let i = 0; i < list.length; i++) {
        if (rankMap.has(getRosterRowOrderKey(list[i]))) {
            matched = true;
            break;
        }
    }
    if (!matched) return list;

    const indexed = list.map((row, origIdx) => {
        const key = getRosterRowOrderKey(row);
        const rank = rankMap.has(key) ? rankMap.get(key) : (1000000 + origIdx);
        return { row, rank, origIdx };
    });
    indexed.sort((a, b) => (a.rank - b.rank) || (a.origIdx - b.origIdx));
    for (let i = 0; i < indexed.length; i++) {
        list[i] = indexed[i].row;
    }
    return list;
}

function syncRosterTbodyRowMetaAfterReorder() {
    const tbody = document.getElementById('roster-table-body');
    if (!tbody) return;
    const trs = Array.from(tbody.querySelectorAll('tr[data-roster-row-id]'));
    const totalRows = Array.isArray(window.rosterFilteredIds) ? window.rosterFilteredIds.length : trs.length;
    const effSize = typeof resolveEffectivePageSize === 'function'
        ? resolveEffectivePageSize(rosterTablePageSize, totalRows)
        : (rosterTablePageSize === 'all' ? Math.max(1, totalRows) : (parseInt(rosterTablePageSize, 10) || 50));
    const startIdx = (Math.max(1, rosterTablePage) - 1) * effSize;

    trs.forEach((tr, idx) => {
        const displayNo = startIdx + idx + 1;
        const isAlt = idx % 2 === 1;
        tr.classList.toggle('bg-gray-50', isAlt);
        tr.classList.toggle('bg-white', !isAlt);

        const stickyTds = tr.querySelectorAll('td.sticky, td[class*="sm:sticky"]');
        stickyTds.forEach((td) => {
            td.classList.toggle('bg-gray-50', isAlt);
            td.classList.toggle('bg-white', !isAlt);
        });

        const selectBtn = tr.querySelector('.roster-row-select-btn');
        if (selectBtn) {
            selectBtn.dataset.rowSelect = String(idx);
            selectBtn.textContent = String(displayNo);
        }

        tr.querySelectorAll('input.roster-grid-input[data-row-idx]').forEach((inp) => {
            inp.dataset.rowIdx = String(idx);
        });
    });
}

function commitRosterRowDragMove(sourceId, targetId, dropPos, sourceTr, targetTr) {
    if (!sourceId || !targetId || Number(sourceId) === Number(targetId)) return false;

    // Jika sedang aktif sort kolom, kunci urutan tampilan saat ini ke rosterState lalu reset sort agar drag manual berlaku
    let hadActiveSort = false;
    if (rosterSortState && rosterSortState.column && rosterSortState.direction !== 'none') {
        hadActiveSort = true;
        const tbody = document.getElementById('roster-table-body');
        if (tbody) {
            const visibleIds = Array.from(tbody.querySelectorAll('tr[data-roster-row-id]'))
                .map(tr => Number(tr.dataset.rosterRowId))
                .filter(Boolean);
            const visSet = new Set(visibleIds);
            const visRowMap = new Map(rosterState.filter(r => visSet.has(Number(r.id))).map(r => [Number(r.id), r]));
            const orderedVisRows = visibleIds.map(id => visRowMap.get(id)).filter(Boolean);
            let vi = 0;
            rosterState = rosterState.map(r => (visSet.has(Number(r.id)) && vi < orderedVisRows.length) ? orderedVisRows[vi++] : r);
        }
        rosterSortState = { column: null, direction: 'none' };
        const thead = document.getElementById('roster-table-head');
        if (thead) {
            thead.querySelectorAll('i.fa-sort-up, i.fa-sort-down').forEach((ic) => {
                ic.classList.remove('fa-sort-up', 'fa-sort-down', 'text-teal-600');
                ic.classList.add('fa-sort', 'text-gray-300');
            });
        }
    }

    const fromIdx = rosterState.findIndex(r => Number(r.id) === Number(sourceId));
    if (fromIdx < 0) return false;
    const [moved] = rosterState.splice(fromIdx, 1);
    const targetIdx = rosterState.findIndex(r => Number(r.id) === Number(targetId));
    if (targetIdx < 0) {
        rosterState.splice(fromIdx, 0, moved);
        return false;
    }
    const insertAt = dropPos === 'after' ? targetIdx + 1 : targetIdx;
    rosterState.splice(insertAt, 0, moved);

    saveRosterCustomOrderLocal(rosterState);
    if (typeof schedulePersistLocalCache === 'function') schedulePersistLocalCache();

    const tbody = document.getElementById('roster-table-body');
    if (tbody && sourceTr && targetTr && sourceTr.parentElement === tbody && targetTr.parentElement === tbody) {
        const refNode = dropPos === 'after' ? targetTr.nextSibling : targetTr;
        if (refNode !== sourceTr) {
            tbody.insertBefore(sourceTr, refNode);
        }
        window.rosterFilteredIds = getFilteredRosterRows().map(r => String(r.id));
        syncRosterTbodyRowMetaAfterReorder();
        clearRosterGridSelection(false);

        sourceTr.classList.remove('roster-row-just-moved');
        void sourceTr.offsetWidth;
        sourceTr.classList.add('roster-row-just-moved');
        setTimeout(() => sourceTr.classList.remove('roster-row-just-moved'), 560);
    } else if (hadActiveSort || !tbody) {
        renderRosterTable();
    }

    requestAnimationFrame(() => {
        if (typeof renderRosterInfoPanel === 'function') renderRosterInfoPanel();
        const dailySec = document.getElementById('roster-view-daily');
        if (dailySec && !dailySec.classList.contains('hidden') && typeof renderRosterDailyView === 'function') {
            renderRosterDailyView();
        }
    });
    return true;
}

function handleRosterRowReorderPointerDown(event, rowId) {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (typeof getCurrentRosterActor === 'function' && getCurrentRosterActor().type === 'karyawan') return;

    event.stopPropagation();
    event.preventDefault();

    if (typeof activeRosterGridInputEl !== 'undefined' && activeRosterGridInputEl && document.body.contains(activeRosterGridInputEl)) {
        if (typeof commitRosterGridInput === 'function') commitRosterGridInput(activeRosterGridInputEl, false);
    }

    const handleBtn = event.currentTarget;
    const sourceTr = handleBtn?.closest('tr[data-roster-row-id]');
    const tbody = document.getElementById('roster-table-body');
    if (!sourceTr || !tbody) return;

    const scrollWrap = tbody.closest('.overflow-auto, .overflow-x-auto');
    const rowData = rosterState.find(r => Number(r.id) === Number(rowId));
    const cleanName = typeof stripLegacyTiaSuffix === 'function'
        ? stripLegacyTiaSuffix(rowData?.nama || '')
        : String(rowData?.nama || '').trim();
    const rowNoTxt = sourceTr.querySelector('.roster-row-select-btn')?.textContent?.trim() || '';

    const state = {
        sourceId: Number(rowId),
        sourceTr,
        tbody,
        scrollWrap,
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        lastX: event.clientX,
        lastY: event.clientY,
        dragging: false,
        ghostEl: null,
        dropTargetTr: null,
        dropPos: 'before',
        rafId: null
    };

    const clearDropIndicators = () => {
        tbody.querySelectorAll('tr.roster-drop-before, tr.roster-drop-after').forEach((tr) => {
            tr.classList.remove('roster-drop-before', 'roster-drop-after');
        });
    };

    const startDragging = () => {
        state.dragging = true;
        document.body.classList.add('roster-row-reordering');
        sourceTr.classList.add('roster-row-is-dragging');

        const ghost = document.createElement('div');
        ghost.className = 'roster-row-drag-ghost';
        const unitLabel = rowData?.unit && rowData.unit !== '-' ? ` • ${escapeHtml(rowData.unit)}` : '';
        ghost.innerHTML = `
            <i class="fa-solid fa-grip-vertical opacity-60"></i>
            ${rowNoTxt ? `<span class="font-mono opacity-70">#${escapeHtml(rowNoTxt)}</span>` : ''}
            <span class="truncate max-w-[190px]">${escapeHtml(cleanName || rowData?.nrp || 'Baris Roster')}</span>
            <span class="text-[9.5px] font-mono opacity-65">${escapeHtml(rowData?.nrp || '')}${unitLabel}</span>
        `;
        ghost.style.transform = `translate3d(${state.lastX + 14}px, ${state.lastY - 18}px, 0)`;
        document.body.appendChild(ghost);
        state.ghostEl = ghost;
        try { if (navigator.vibrate) navigator.vibrate(12); } catch (_) { /* ignore */ }
    };

    const updateDropTarget = () => {
        const rows = Array.from(tbody.querySelectorAll('tr[data-roster-row-id]'));
        if (!rows.length) return;
        let targetTr = null;
        let pos = 'before';
        const y = state.lastY;

        const firstRect = rows[0].getBoundingClientRect();
        const lastRect = rows[rows.length - 1].getBoundingClientRect();
        if (y <= firstRect.top) {
            targetTr = rows[0];
            pos = 'before';
        } else if (y >= lastRect.bottom) {
            targetTr = rows[rows.length - 1];
            pos = 'after';
        } else {
            let bestDist = Infinity;
            for (let i = 0; i < rows.length; i++) {
                const r = rows[i].getBoundingClientRect();
                if (y >= r.top && y <= r.bottom) {
                    targetTr = rows[i];
                    pos = y < (r.top + r.height / 2) ? 'before' : 'after';
                    break;
                }
                const mid = r.top + r.height / 2;
                const d = Math.abs(y - mid);
                if (d < bestDist) {
                    bestDist = d;
                    targetTr = rows[i];
                    pos = y < mid ? 'before' : 'after';
                }
            }
        }

        if (targetTr === sourceTr) {
            if (state.dropTargetTr) clearDropIndicators();
            state.dropTargetTr = null;
            return;
        }
        if (targetTr !== state.dropTargetTr || pos !== state.dropPos) {
            clearDropIndicators();
            state.dropTargetTr = targetTr;
            state.dropPos = pos;
            if (targetTr) {
                targetTr.classList.add(pos === 'before' ? 'roster-drop-before' : 'roster-drop-after');
            }
        }
    };

    const tickDrag = () => {
        state.rafId = null;
        if (!state.dragging || !state.ghostEl) return;
        const maxX = Math.max(20, (window.innerWidth || 1000) - 240);
        const gx = Math.min(maxX, Math.max(8, state.lastX + 14));
        const gy = Math.max(8, state.lastY - 18);
        state.ghostEl.style.transform = `translate3d(${gx}px, ${gy}px, 0)`;

        // Auto-scroll vertikal pada kontainer tabel atau window bila mendekati tepi
        let scrolled = false;
        if (scrollWrap && scrollWrap.scrollHeight > scrollWrap.clientHeight + 4) {
            const wr = scrollWrap.getBoundingClientRect();
            if (state.lastY < wr.top + 56) {
                scrollWrap.scrollTop -= 10;
                scrolled = true;
            } else if (state.lastY > wr.bottom - 56) {
                scrollWrap.scrollTop += 10;
                scrolled = true;
            }
        } else {
            const vh = window.innerHeight || 800;
            if (state.lastY < 64) {
                window.scrollBy(0, -10);
                scrolled = true;
            } else if (state.lastY > vh - 64) {
                window.scrollBy(0, 10);
                scrolled = true;
            }
        }

        updateDropTarget();
        if (scrolled) {
            state.rafId = requestAnimationFrame(tickDrag);
        }
    };

    const onMove = (ev) => {
        if (ev.pointerId !== state.pointerId) return;
        state.lastX = ev.clientX;
        state.lastY = ev.clientY;
        if (!state.dragging) {
            if (Math.abs(ev.clientY - state.startY) < 4 && Math.abs(ev.clientX - state.startX) < 6) return;
            startDragging();
        }
        ev.preventDefault();
        if (!state.rafId) {
            state.rafId = requestAnimationFrame(tickDrag);
        }
    };

    const onEnd = (ev) => {
        if (ev && ev.pointerId !== undefined && ev.pointerId !== state.pointerId) return;
        window.removeEventListener('pointermove', onMove, { capture: true });
        window.removeEventListener('pointerup', onEnd, { capture: true });
        window.removeEventListener('pointercancel', onEnd, { capture: true });

        if (state.rafId) {
            cancelAnimationFrame(state.rafId);
            state.rafId = null;
        }
        const targetTr = state.dropTargetTr;
        const dropPos = state.dropPos;
        const wasDragging = state.dragging;

        clearDropIndicators();
        sourceTr.classList.remove('roster-row-is-dragging');
        document.body.classList.remove('roster-row-reordering');
        if (state.ghostEl) {
            state.ghostEl.remove();
            state.ghostEl = null;
        }
        if (_rosterRowReorderDrag === state) _rosterRowReorderDrag = null;

        if (wasDragging && targetTr && targetTr !== sourceTr) {
            const targetId = Number(targetTr.dataset.rosterRowId);
            commitRosterRowDragMove(state.sourceId, targetId, dropPos, sourceTr, targetTr);
        }
    };

    _rosterRowReorderDrag = state;
    window.addEventListener('pointermove', onMove, { capture: true, passive: false });
    window.addEventListener('pointerup', onEnd, { capture: true });
    window.addEventListener('pointercancel', onEnd, { capture: true });
}

function findRosterAutoGenSourceMonth(targetYear, targetMonthIdx, subMenuKey) {
    if (!Array.isArray(rosterState) || rosterState.length === 0) return null;
    const targetYmKey = `${targetYear}-${targetMonthIdx}`;
    const maxLookbackMonths = 6;
    for (let step = 1; step <= maxLookbackMonths; step++) {
        const d = new Date(targetYear, targetMonthIdx - step, 1);
        const prevYear = d.getFullYear();
        const prevMonthIdx = d.getMonth();
        const prevYmKey = `${prevYear}-${prevMonthIdx}`;
        const sourceRows = rosterState.filter(r => {
            if (!r) return false;
            if (typeof isRosterRowInMonth === 'function') {
                if (!isRosterRowInMonth(r, prevYmKey)) return false;
                if (isRosterRowInMonth(r, targetYmKey)) return false;
            } else {
                const prevSched = r.scheduleByMonth?.[prevYmKey];
                if (!prevSched || typeof prevSched !== 'object' || Object.keys(prevSched).length === 0) return false;
                const tgtSched = r.scheduleByMonth?.[targetYmKey];
                if (tgtSched && typeof tgtSched === 'object' && Object.keys(tgtSched).length > 0) return false;
            }
            if (!matchesRosterSubMenu(r.jabatan, subMenuKey)) return false;
            if (typeof hasRosterRowEditAccess === 'function' && !hasRosterRowEditAccess(r).allowed) return false;
            return true;
        });
        if (sourceRows.length > 0) {
            return { prevYear, prevMonthIdx, prevYmKey, sourceRows };
        }
    }
    return null;
}

function buildContinuedStandardMonthSchedule(row, prevYear, prevMonthIdx, prevYmKey, targetYear, targetMonthIdx) {
    const MS_PER_DAY = 86400000;
    const prevSched = row?.scheduleByMonth?.[prevYmKey] || {};
    const prevDaysInMonth = new Date(prevYear, prevMonthIdx + 1, 0).getDate();
    const targetDaysInMonth = new Date(targetYear, targetMonthIdx + 1, 0).getDate();
    let anchorUtcMs = null;

    // Prioritas 1: Cari tanggal OFF terakhir di bulan sumber
    for (let d = prevDaysInMonth; d >= 1; d--) {
        const code = String(prevSched[d] || '').trim().toUpperCase();
        if (!code || code === '-') continue;
        const rule = typeof resolveRosterCodeRule === 'function' ? resolveRosterCodeRule(code) : null;
        if ((rule && rule.artiSistem === 'LIBUR') || /^O+FF/.test(code)) {
            anchorUtcMs = Date.UTC(prevYear, prevMonthIdx, d);
            break;
        }
    }

    // Prioritas 2: Jika tidak ada OFF (misal sedang cuti saat OFF), cari transisi Shift 1 -> Shift 2 (cyclePos = 7)
    if (anchorUtcMs === null) {
        for (let d = prevDaysInMonth; d >= 2; d--) {
            const curShift = getRosterCodeShiftNumber(prevSched[d]);
            const prevShift = getRosterCodeShiftNumber(prevSched[d - 1]);
            if (prevShift === 1 && curShift === 2) {
                anchorUtcMs = Date.UTC(prevYear, prevMonthIdx, d) - 7 * MS_PER_DAY;
                break;
            }
        }
    }

    // Prioritas 3: Gunakan hari OFF (offDay) yang tersimpan pada baris, dijangkarkan di bulan sumber
    if (anchorUtcMs === null && typeof parseRosterOffDay === 'function') {
        const parsed = parseRosterOffDay(row?.offDay);
        if (parsed) {
            const firstOfMonthDow = new Date(prevYear, prevMonthIdx, 1).getDay();
            const firstDowDay = 1 + ((parsed.dow - firstOfMonthDow + 7) % 7);
            const anchorOffDay = parsed.phase === 2 ? firstDowDay + 7 : firstDowDay;
            anchorUtcMs = Date.UTC(prevYear, prevMonthIdx, anchorOffDay);
        }
    }

    // Prioritas 4: Fallback berdasarkan hari kerja terakhir yang terdeteksi di bulan sumber
    if (anchorUtcMs === null) {
        for (let d = prevDaysInMonth; d >= 1; d--) {
            const sh = getRosterCodeShiftNumber(prevSched[d]);
            if (sh === 1) {
                anchorUtcMs = Date.UTC(prevYear, prevMonthIdx, d) - 6 * MS_PER_DAY;
                break;
            }
            if (sh === 2) {
                anchorUtcMs = Date.UTC(prevYear, prevMonthIdx, d) - 13 * MS_PER_DAY;
                break;
            }
        }
    }

    if (anchorUtcMs === null) {
        return generateMonthlyRosterFromOffDay(targetYear, targetMonthIdx, 'Minggu 1');
    }

    const out = {};
    for (let d = 1; d <= targetDaysInMonth; d++) {
        const diffDays = Math.round((Date.UTC(targetYear, targetMonthIdx, d) - anchorUtcMs) / MS_PER_DAY);
        const cyclePos = ((diffDays % 14) + 14) % 14;
        if (cyclePos === 0) out[d] = 'OFF';
        else if (cyclePos <= 6) out[d] = 'DWS';
        else out[d] = 'NWS';
    }
    return out;
}

async function promptAutoGenerateRosterForActiveMonth() {
    const actor = getCurrentRosterActor();
    if (actor.type === 'karyawan') {
        showToast('Akses terbatas: hanya Admin, GL, atau PIC Roster yang dapat membuat roster otomatis.', 'warning');
        return;
    }

    const { monthIdx, year, ymKey, daysInMonth } = getRosterActiveMonthYear();
    const subLabel = ROSTER_SUBMENU_CONFIG[activeRosterSubMenu]?.label || 'Semua';
    const targetPeriodLabel = `${MONTH_NAMES_ID[monthIdx] || ''} ${year}`.trim();
    const sourceInfo = findRosterAutoGenSourceMonth(year, monthIdx, activeRosterSubMenu);

    if (!sourceInfo || !sourceInfo.sourceRows.length) {
        showToast(`Tidak ditemukan data roster bulan sebelumnya sebagai acuan untuk ${targetPeriodLabel}.`, 'warning');
        return;
    }

    const prevPeriodLabel = `${MONTH_NAMES_ID[sourceInfo.prevMonthIdx] || ''} ${sourceInfo.prevYear}`.trim();
    const count = sourceInfo.sourceRows.length;
    const executeAutoGen = async () => {
        const touchedRows = [];
        sourceInfo.sourceRows.forEach(row => {
            if (!hasRosterRowEditAccess(row).allowed) return;
            if (!row.scheduleByMonth || typeof row.scheduleByMonth !== 'object') {
                row.scheduleByMonth = {};
            }
            const newSched = buildContinuedStandardMonthSchedule(
                row,
                sourceInfo.prevYear,
                sourceInfo.prevMonthIdx,
                sourceInfo.prevYmKey,
                year,
                monthIdx
            );
            row.scheduleByMonth[ymKey] = newSched;
            if (typeof detectOffDayFromSchedule === 'function') {
                const detectedOff = detectOffDayFromSchedule(year, monthIdx, newSched, daysInMonth);
                if (detectedOff && detectedOff !== '-') {
                    row.offDay = detectedOff;
                }
            }
            touchedRows.push(row);
        });

        if (!touchedRows.length) {
            showToast('Tidak ada baris dengan hak edit pada sub-menu ini.', 'warning');
            return;
        }
        if (typeof schedulePersistLocalCache === 'function') {
            schedulePersistLocalCache();
        }
        renderRosterTable();

        if (typeof pushRosterRowsToSupabase === 'function' && touchedRows.length > 0) {
            try {
                await pushRosterRowsToSupabase(touchedRows);
            } catch (err) {
                console.warn('Auto-generate roster sync error:', err);
            }
        }
        showToast(`Roster ${targetPeriodLabel} (${touchedRows.length} personil) berhasil dibuat otomatis.`, 'success');
    };

    const msgHtml = `Buat Roster otomatis untuk <strong>${escapeHtml(targetPeriodLabel)}</strong> (${escapeHtml(subLabel)})?<br><br>` +
        `&bull; Acuan siklus: <strong>${count} personil</strong> dari ${escapeHtml(prevPeriodLabel)}<br>` +
        `&bull; Pola standar: 6 hari DWS + 7 hari NWS + OFF (cuti dan kode khusus dapat diedit manual setelahnya)`;
    if (typeof openConfirmDeleteModal === 'function') {
        openConfirmDeleteModal({
            title: 'Buat Roster Otomatis?',
            message: msgHtml,
            confirmText: 'Ya, Buat Roster',
            confirmIcon: 'fa-wand-magic-sparkles',
            danger: false,
            onConfirm: executeAutoGen
        });
    } else if (window.confirm(`Buat Roster otomatis untuk ${targetPeriodLabel} (${subLabel}) bagi ${count} personil dari ${prevPeriodLabel}?`)) {
        await executeAutoGen();
    }
}
window.promptAutoGenerateRosterForActiveMonth = promptAutoGenerateRosterForActiveMonth;

function renderRosterTable() {
    const thead = document.getElementById('roster-table-head');
    const tbody = document.getElementById('roster-table-body');
    const tableEl = document.getElementById('table-roster');
    if (!thead || !tbody) return;
    if (tableEl) tableEl.dataset.manualPagination = 'true';

    const { monthIdx, year, ymKey, daysInMonth } = getRosterActiveMonthYear();
    ensureRosterDayFilterSelect(daysInMonth, monthIdx, year);
    const days = getRosterVisibleDays(daysInMonth);

    renderRosterLegend();

    const nrpDatalist = document.getElementById('roster-nrp-datalist');
    if (nrpDatalist) {
        const seenNrps = new Set();
        const nrpEntries = [];
        (Array.isArray(manpowerState) ? manpowerState : []).forEach(mp => {
            const nrp = String(mp?.nrp || '').trim();
            if (!nrp || nrp === '-') return;
            const key = nrp.toLowerCase();
            if (seenNrps.has(key)) return;
            seenNrps.add(key);
            const clean = typeof stripLegacyTiaSuffix === 'function' ? stripLegacyTiaSuffix(mp?.nama) : String(mp?.nama || '').trim();
            nrpEntries.push({
                nrp,
                nama: clean || '-',
                jabatan: String(mp?.jabatan || '').trim()
            });
        });
        nrpEntries.sort((a, b) => a.nrp.localeCompare(b.nrp, 'id', { numeric: true }));
        nrpDatalist.innerHTML = nrpEntries.map(p => {
            const meta = [p.nama, p.jabatan].filter(Boolean).join(' · ');
            return `<option value="${escapeHtml(p.nrp)}">${escapeHtml(meta)}</option>`;
        }).join('');
    }

    const namaDatalist = document.getElementById('roster-nama-datalist');
    if (namaDatalist) {
        const seenNames = new Set();
        const nameEntries = [];
        const addPersonOption = (rawNama, rawNrp, rawJab) => {
            const clean = typeof stripLegacyTiaSuffix === 'function' ? stripLegacyTiaSuffix(rawNama) : String(rawNama || '').trim();
            if (!clean || clean === '-') return;
            const key = clean.toLowerCase();
            if (seenNames.has(key)) return;
            seenNames.add(key);
            nameEntries.push({
                nama: clean,
                nrp: String(rawNrp || '').trim(),
                jabatan: String(rawJab || '').trim()
            });
        };
        const scopedRows = getActiveScopeRosterRows();
        scopedRows.forEach(r => {
            const linkedMp = typeof findManpowerForRosterRow === 'function' ? findManpowerForRosterRow(r) : null;
            addPersonOption(r?.nama, r?.nrp, linkedMp?.jabatan || r?.jabatan);
        });
        nameEntries.sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
        namaDatalist.innerHTML = nameEntries.map(p => {
            const meta = [p.nrp, p.jabatan].filter(Boolean).join(' · ');
            return `<option value="${escapeHtml(p.nama)}">${escapeHtml(meta)}</option>`;
        }).join('');
    }

    const lokasiDatalist = document.getElementById('roster-lokasi-datalist');
    if (lokasiDatalist) {
        const uniqLokasi = Array.from(new Set(
            rosterState.map(r => String(r.lokasi || '').trim()).filter(v => v && v !== '-')
        )).sort((a, b) => a.localeCompare(b, 'id'));
        lokasiDatalist.innerHTML = uniqLokasi.map(v => `<option value="${escapeHtml(v)}"></option>`).join('');
    }

    const getIconCls = (col) => {
        if (rosterSortState.column === col && rosterSortState.direction === 'desc') return 'fa-sort-down text-teal-600';
        if (rosterSortState.column === col && rosterSortState.direction === 'asc') return 'fa-sort-up text-teal-600';
        return 'fa-sort text-gray-300';
    };

    const isViewOnlyUser = getCurrentRosterActor().type === 'karyawan';
    if (tableEl) tableEl.dataset.rosterViewOnly = isViewOnlyUser ? '1' : '0';
    syncRosterCategoryBarForUser();

    thead.innerHTML = `
                <tr class="bg-gray-50 text-[10px] font-semibold text-gray-600">
                    <th rowspan="2" data-roster-col="no" class="py-2 px-2 text-center sticky left-0 z-20 bg-gray-50 w-[44px] min-w-[44px] max-w-[44px] whitespace-nowrap">NO</th>
                    <th rowspan="2" data-roster-col="nrp" onclick="toggleRosterSort('nrp')" class="py-2 px-2.5 cursor-pointer select-none hover:bg-gray-100 sticky left-[44px] z-20 bg-gray-50 w-[144px] min-w-[144px] max-w-[144px] whitespace-nowrap">
                        <div class="flex items-center justify-between gap-1"><span>NRP</span><i class="fa-solid ${getIconCls('nrp')} text-[8px]"></i></div>
                    </th>
                    <th rowspan="2" data-roster-col="nama" onclick="toggleRosterSort('nama')" class="py-2 px-2.5 cursor-pointer select-none hover:bg-gray-100 sm:sticky sm:left-[188px] z-20 bg-gray-50 w-[196px] min-w-[196px] max-w-[196px] shadow-[4px_0_8px_-4px_rgba(0,0,0,0.08)] whitespace-nowrap">
                        <div class="flex items-center justify-between gap-1"><span>NAMA</span><i class="fa-solid ${getIconCls('nama')} text-[8px]"></i></div>
                    </th>
                    <th rowspan="2" data-roster-col="jabatan" onclick="toggleRosterSort('jabatan')" class="py-2 px-2.5 cursor-pointer select-none hover:bg-gray-100 bg-gray-50 min-w-[130px] whitespace-nowrap">
                        <div class="flex items-center justify-between gap-1"><span>JABATAN</span><i class="fa-solid ${getIconCls('jabatan')} text-[8px]"></i></div>
                    </th>
                    <th rowspan="2" onclick="toggleRosterSort('unit')" class="py-2 px-2.5 cursor-pointer select-none hover:bg-gray-100 bg-gray-50 min-w-[92px] whitespace-nowrap">
                        <div class="flex items-center justify-between gap-1"><span>UNIT</span><i class="fa-solid ${getIconCls('unit')} text-[8px]"></i></div>
                    </th>
                    <th rowspan="2" onclick="toggleRosterSort('lokasi')" class="py-2 px-2.5 cursor-pointer select-none hover:bg-gray-100 bg-gray-50 min-w-[116px] whitespace-nowrap">
                        <div class="flex items-center justify-between gap-1"><span>LOKASI</span><i class="fa-solid ${getIconCls('lokasi')} text-[8px]"></i></div>
                    </th>
                    <th rowspan="2" onclick="toggleRosterSort('off')" class="roster-th-off py-2 px-2 text-center cursor-pointer select-none hover:bg-red-100 bg-red-50 text-red-700 min-w-[78px] whitespace-nowrap">
                        <div class="flex items-center justify-center gap-1"><span>OFF</span><i class="fa-solid ${getIconCls('off')} text-[8px]"></i></div>
                    </th>
                    ${days.map(d => {
        const dow = new Date(year, monthIdx, d).getDay();
        const isWknd = dow === 0 || dow === 6;
        const thAttrs = isViewOnlyUser
            ? `class="roster-col-select-th ${isWknd ? 'roster-th-wknd bg-red-50 text-red-700' : 'bg-gray-50 text-gray-700'} py-1.5 px-1 text-center font-mono min-w-[48px] whitespace-nowrap"`
            : `onmousedown="handleRosterColHeaderMouseDown(event, ${d})" ontouchstart="handleRosterColHeaderTouchStart(event, ${d})" title="Klik atau seret (kursor/jari) untuk blok kolom tgl ${d} (Ctrl/Shift untuk gabung)" class="roster-col-select-th ${isWknd ? 'roster-th-wknd bg-red-50 text-red-700' : 'bg-gray-50 text-gray-700'} py-1.5 px-1 text-center font-mono cursor-pointer hover:bg-sky-100 transition-colors min-w-[48px] whitespace-nowrap"`;
        return `<th data-col-day="${d}" ${thAttrs}>${d}</th>`;
    }).join('')}
                </tr>
                <tr class="text-[8.5px] font-medium">
                    ${days.map(d => {
        const dow = new Date(year, monthIdx, d).getDay();
        const isWknd = dow === 0 || dow === 6;
        const thAttrs = isViewOnlyUser
            ? `class="roster-col-select-th ${isWknd ? 'roster-th-wknd bg-red-50 text-red-600' : 'bg-gray-50 text-gray-500'} py-1 px-1 text-center whitespace-nowrap"`
            : `onmousedown="handleRosterColHeaderMouseDown(event, ${d})" ontouchstart="handleRosterColHeaderTouchStart(event, ${d})" title="Klik atau seret (kursor/jari) untuk blok kolom tgl ${d}" class="roster-col-select-th ${isWknd ? 'roster-th-wknd bg-red-50 text-red-600' : 'bg-gray-50 text-gray-500'} py-1 px-1 text-center cursor-pointer hover:bg-sky-100 transition-colors whitespace-nowrap"`;
        return `<th data-col-day="${d}" ${thAttrs}>${DAYS_SHORT_ID[dow]}</th>`;
    }).join('')}
                </tr>
            `;

    if (!_rosterCustomOrderBootApplied && Array.isArray(rosterState) && rosterState.length > 1) {
        _rosterCustomOrderBootApplied = true;
        applySavedRosterCustomOrder(rosterState);
    }

    let rows = getFilteredRosterRows();

    if (rosterSortState.column && rosterSortState.direction !== 'none') {
        const col = rosterSortState.column;
        const dir = rosterSortState.direction === 'asc' ? 1 : -1;
        rows = [...rows].sort((a, b) => {
            if (col === 'off') {
                const idxA = ROSTER_OFF_DAY_OPTIONS.findIndex(o => o.value === (a.offDay || ''));
                const idxB = ROSTER_OFF_DAY_OPTIONS.findIndex(o => o.value === (b.offDay || ''));
                const vA = idxA >= 0 ? idxA : 999;
                const vB = idxB >= 0 ? idxB : 999;
                return (vA - vB) * dir;
            }
            return String(a[col] || '').toLowerCase().localeCompare(String(b[col] || '').toLowerCase(), 'id') * dir;
        });
    }

    window.rosterFilteredIds = rows.map(r => String(r.id));

    if (rows.length === 0) {
        rosterTablePage = 1;
        const subLabel = ROSTER_SUBMENU_CONFIG[activeRosterSubMenu]?.label || 'kategori ini';
        const periodLabel = `${MONTH_NAMES_ID[monthIdx] || ''} ${year}`.trim();
        const emptySearchQuery = (document.getElementById('roster-search')?.value || '').trim();
        const autoGenSource = (!isViewOnlyUser && !emptySearchQuery)
            ? findRosterAutoGenSourceMonth(year, monthIdx, activeRosterSubMenu)
            : null;
        const prevPeriodLabel = autoGenSource
            ? `${MONTH_NAMES_ID[autoGenSource.prevMonthIdx] || ''} ${autoGenSource.prevYear}`.trim()
            : '';

        if (autoGenSource && autoGenSource.sourceRows.length > 0) {
            tbody.innerHTML = `
                <tr>
                    <td colspan="${days.length + 7}" class="py-10 px-4 text-left align-middle">
                        <div class="sticky left-4 sm:left-8 w-[min(calc(100vw-3rem),540px)] flex flex-col items-center justify-center text-center gap-3 py-5 px-6 rounded-2xl border border-dashed border-teal-300 bg-teal-50/40">
                            <div class="w-10 h-10 rounded-xl bg-teal-600/10 text-teal-700 flex items-center justify-center text-base">
                                <i class="fa-solid fa-calendar-plus"></i>
                            </div>
                            <div class="space-y-1">
                                <p class="text-xs font-semibold text-gray-700">
                                    Roster <strong>${escapeHtml(subLabel)}</strong> bulan <strong>${escapeHtml(periodLabel)}</strong> masih kosong.
                                </p>
                                <p class="text-[11px] text-gray-500">
                                    Lanjutkan siklus kerja standar (<strong>6 DWS + 7 NWS + OFF</strong>) dari <strong>${escapeHtml(prevPeriodLabel)}</strong> (${autoGenSource.sourceRows.length} personil). Cuti &amp; kode lain dapat diedit manual.
                                </p>
                            </div>
                            <button type="button" onclick="promptAutoGenerateRosterForActiveMonth()"
                                class="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 active:scale-[0.98] text-white text-xs font-semibold shadow-sm transition-all cursor-pointer">
                                <i class="fa-solid fa-wand-magic-sparkles text-[11px]"></i>
                                <span>Buat Roster Otomatis ${escapeHtml(periodLabel)}</span>
                            </button>
                            <p class="text-[10px] text-gray-400">
                                Atau gunakan tombol <strong>Tambah Personil</strong> / <strong>Upload Roster</strong> di atas.
                            </p>
                        </div>
                    </td>
                </tr>`;
        } else {
            tbody.innerHTML = `
                <tr>
                    <td colspan="${days.length + 7}" class="py-10 px-4 text-left align-middle">
                        <div class="sticky left-4 sm:left-8 w-[min(calc(100vw-3rem),540px)] text-center text-xs text-gray-400">
                            Belum ada personil pada Roster <strong>${escapeHtml(subLabel)}</strong> untuk bulan <strong>${escapeHtml(periodLabel)}</strong>.${isViewOnlyUser ? '' : ' Klik <strong>Tambah Personil</strong> atau <strong>Upload Roster</strong>.'}
                        </div>
                    </td>
                </tr>`;
        }
        renderRosterShiftSummaryFooter([]);
        if (tableEl && typeof renderSharedPaginationBar === 'function') {
            renderSharedPaginationBar(tableEl, 0, 1, rosterTablePageSize, () => { });
        }
        syncRosterEditToolbarState();
        tbody.dataset.renderedSubMenu = activeRosterSubMenu;
        if (!isViewOnlyUser) renderRosterInfoPanel();
        return;
    }

    const searchQuery = (document.getElementById('roster-search')?.value || '').trim().toLowerCase();
    const daySig = days.length === 1 ? `d${days[0]}` : 'all';
    const pageSig = `${ymKey}|${daySig}|${activeRosterSubMenu}|${searchQuery}|${rosterSortState.column || ''}|${rosterSortState.direction || ''}|${rows.length}`;
    if (pageSig !== rosterTableLastSig) {
        rosterTablePage = 1;
        rosterTableLastSig = pageSig;
    }
    const effSize = typeof resolveEffectivePageSize === 'function'
        ? resolveEffectivePageSize(rosterTablePageSize, rows.length)
        : (rosterTablePageSize === 'all' ? Math.max(1, rows.length) : (parseInt(rosterTablePageSize, 10) || 50));
    const totalPages = Math.max(1, Math.ceil(rows.length / effSize));
    if (rosterTablePage > totalPages) rosterTablePage = totalPages;
    if (rosterTablePage < 1) rosterTablePage = 1;
    const startIdx = (rosterTablePage - 1) * effSize;
    const pageRows = rows.slice(startIdx, startIdx + effSize);

    tbody.innerHTML = pageRows.map((r, idx) => {
        const displayNo = startIdx + idx + 1;
        const rowBg = idx % 2 === 1 ? 'bg-gray-50' : 'bg-white';
        const sched = r.scheduleByMonth?.[ymKey] || {};
        const offRaw = r.offDay || detectOffDayFromSchedule(year, monthIdx, sched, daysInMonth) || '-';
        const offDisplay = typeof formatRosterOffDayShort === 'function' ? formatRosterOffDayShort(offRaw) : offRaw;
        const offTitle = typeof formatRosterOffDayLabel === 'function' ? formatRosterOffDayLabel(offRaw) : offRaw;
        const rowAccess = hasRosterRowEditAccess(r);
        const canEditRow = rowAccess.allowed;
        const lockedHint = isViewOnlyUser
            ? 'Mode lihat saja (View Only)'
            : (rowAccess.pic
                ? `Terkunci · hanya PIC (${rowAccess.pic.nama}) atau Admin. Klik untuk masukkan Password PIC.`
                : 'Terkunci · PIC roster belum ditentukan. Hubungi Admin.');

        const cleanNama = typeof stripLegacyTiaSuffix === 'function' ? stripLegacyTiaSuffix(r.nama) : String(r.nama || '').trim();
        const noCellHtml = isViewOnlyUser
            ? `<span class="font-mono text-gray-500 px-1">${displayNo}</span>`
            : `<div class="inline-flex items-center justify-center gap-0.5 w-full"><button type="button" data-roster-drag-handle="1" data-roster-row-id="${Number(r.id)}" onpointerdown="handleRosterRowReorderPointerDown(event, ${Number(r.id)})" title="Tahan &amp; seret naik/turun untuk memindahkan urutan ${escapeHtml(cleanNama)}" aria-label="Geser urutan ${escapeHtml(cleanNama)}" class="roster-row-drag-handle inline-flex items-center justify-center w-3.5 h-5 rounded text-gray-400 hover:text-teal-600 hover:bg-gray-100/80 cursor-grab active:cursor-grabbing touch-none shrink-0"><i class="fa-solid fa-grip-vertical text-[8.5px] pointer-events-none"></i></button><button type="button" data-row-select="${idx}" onmousedown="handleRosterRowHeaderMouseDown(event, Number(this.dataset.rowSelect))" ontouchstart="handleRosterRowHeaderTouchStart(event, Number(this.dataset.rowSelect))" title="Klik atau seret (kursor/jari) untuk blok baris milik ${escapeHtml(r.nama)} (Ctrl/Shift untuk gabung)" class="roster-row-select-btn font-mono text-gray-500 hover:text-sky-700 hover:font-bold cursor-pointer px-0.5">${displayNo}</button></div>`;

        const linkedMp = typeof findManpowerForRosterRow === 'function'
            ? findManpowerForRosterRow(r)
            : (Array.isArray(manpowerState) ? manpowerState.find(m => String(m.nrp || '').trim() === String(r.nrp || '').trim()) : null);
        const syncedJabatan = String(linkedMp?.jabatan || '').trim();
        if (syncedJabatan && syncedJabatan !== String(r.jabatan || '').trim()) {
            r.jabatan = syncedJabatan;
        }
        const resolvedJabatan = syncedJabatan || String(r.jabatan || '-').trim() || '-';
        const domisiliVal = String(linkedMp?.domisili || r.domisili || '').trim();
        const domisiliBadgeHtml = (domisiliVal && domisiliVal !== '-')
            ? `<span class="domisili-badge-gray inline-flex items-center px-1.5 py-0.5 rounded bg-gray-500 text-white text-[8.5px] font-bold tracking-wide uppercase shrink-0 leading-none" title="Domisili: ${escapeHtml(domisiliVal)}">${escapeHtml(domisiliVal)}</span>`
            : '';

        const readonlyAttr = canEditRow ? '' : (isViewOnlyUser ? 'readonly tabindex="-1"' : 'readonly');
        const lockedClickAttr = (!canEditRow && !isViewOnlyUser) ? `onclick="handleLockedRosterCellClick(event, ${Number(r.id)})"` : '';
        const lockedCursorCls = isViewOnlyUser ? 'cursor-default' : 'cursor-not-allowed select-none';

        // Kolom NRP dapat diedit untuk menyesuaikan dengan Data Manpower (+ autocomplete datalist)
        const nrpCellHtml = isViewOnlyUser
            ? `<div class="flex items-center gap-1.5 max-w-full min-w-0 select-none"><span class="font-mono text-teal-700 text-left truncate min-w-0">${escapeHtml(r.nrp || '-')}</span>${domisiliBadgeHtml}</div>`
            : `<div class="flex items-center gap-1 max-w-full min-w-0 h-full ${domisiliBadgeHtml ? 'pr-1.5' : ''}">
                    <input
                        type="text"
                        id="roster-nrp-input-${r.id}"
                        list="roster-nrp-datalist"
                        data-row-id="${Number(r.id)}"
                        data-prev="${escapeHtml(r.nrp || '')}"
                        value="${escapeHtml(r.nrp || '')}"
                        autocomplete="off"
                        autocorrect="off"
                        autocapitalize="off"
                        spellcheck="false"
                        data-lpignore="true"
                        data-1p-ignore="true"
                        data-form-type="other"
                        ${readonlyAttr}
                        title="${escapeHtml(canEditRow ? 'Klik & ketik NRP sesuai Data Manpower (Enter/Tab untuk simpan)' : lockedHint)}"
                        ${canEditRow ? 'onmousedown="event.stopPropagation()" onfocus="handleRosterNrpDirectFocus(this)"' : lockedClickAttr}
                        oninput="handleRosterNrpDirectInput(this)"
                        onkeydown="handleRosterNrpDirectKeydown(event, this)"
                        onblur="commitRosterNrpDirectInput(this)"
                        class="roster-grid-input flex-1 min-w-0 h-full min-h-[28px] px-2.5 py-1.5 font-mono text-[10px] bg-transparent text-teal-700 border-0 focus:outline-none ${canEditRow ? 'focus:bg-white focus:text-gray-900 focus:ring-2 focus:ring-inset focus:ring-teal-500 cursor-text select-text' : lockedCursorCls}"
                    >${domisiliBadgeHtml}
               </div>`;

        const tiaType = typeof getManpowerTiaBadgeType === 'function' ? getManpowerTiaBadgeType(linkedMp, resolvedJabatan) : '';
        const tiaBadgeHtml = tiaType
            ? `<span class="tia-badge-blue inline-flex items-center px-1.5 py-0.5 rounded bg-blue-600 text-white text-[8.5px] font-bold tracking-wide uppercase shrink-0 leading-none">${escapeHtml(tiaType)}</span>`
            : '';

        const namaCellHtml = isViewOnlyUser
            ? `<div class="flex items-center gap-1.5 max-w-full min-w-0 px-2.5 py-2"><p class="text-gray-800 font-medium truncate min-w-0">${escapeHtml(cleanNama)}</p>${tiaBadgeHtml}</div>`
            : `<div class="flex items-center gap-1 max-w-full min-w-0 h-full ${tiaBadgeHtml ? 'pr-1.5' : ''}">
                    <input
                        type="text"
                        id="roster-nama-input-${r.id}"
                        list="roster-nama-datalist"
                        data-row-id="${Number(r.id)}"
                        data-prev="${escapeHtml(cleanNama)}"
                        data-prev-nrp="${escapeHtml(r.nrp || '')}"
                        value="${escapeHtml(cleanNama)}"
                        autocomplete="off"
                        autocorrect="off"
                        autocapitalize="off"
                        spellcheck="false"
                        data-lpignore="true"
                        data-1p-ignore="true"
                        data-form-type="other"
                        ${readonlyAttr}
                        title="${escapeHtml(canEditRow ? 'Klik & ketik nama dari Data Manpower · otomatis tukar (swap) jika nama sudah ada di roster tanpa mengubah jadwal' : lockedHint)}"
                        ${canEditRow ? 'onmousedown="event.stopPropagation()" onfocus="handleRosterNamaDirectFocus(this)"' : lockedClickAttr}
                        oninput="handleRosterNamaDirectInput(this)"
                        onkeydown="handleRosterNamaDirectKeydown(event, this)"
                        onblur="commitRosterNamaDirectInput(this)"
                        class="roster-grid-input flex-1 min-w-0 h-full min-h-[28px] px-2.5 py-1.5 text-[10px] font-medium bg-transparent text-gray-800 border-0 focus:outline-none ${canEditRow ? 'focus:bg-white focus:text-gray-900 focus:ring-2 focus:ring-inset focus:ring-teal-500 cursor-text select-text' : lockedCursorCls}"
                    >${tiaBadgeHtml}
               </div>`;

        // Kolom JABATAN terkunci: otomatis menyesuaikan Master Data Manpower
        const jabatanCellHtml = `<span title="Jabatan terkunci · otomatis menyesuaikan Data Manpower" class="text-left text-[10px] text-gray-700 truncate max-w-full block select-none">${escapeHtml(resolvedJabatan)}</span>`;

        const offCellHtml = isViewOnlyUser
            ? `<span class="text-[10px] font-semibold ${offDisplay !== '-' ? 'text-red-700' : 'text-gray-400'}">${escapeHtml(offDisplay)}</span>`
            : `<button type="button" onclick="openRosterOffInlineEdit(${Number(r.id)})" title="${escapeHtml(canEditRow ? `${offTitle} · Klik untuk ubah Hari OFF (Awal Bulan / Pertengahan). Otomatis membentuk 6 hari DWS + 7 hari NWS + OFF.` : lockedHint)}" class="text-[10px] font-semibold ${offDisplay !== '-' ? 'text-red-700' : 'text-gray-400'} ${canEditRow ? 'hover:text-teal-700 hover:underline cursor-pointer' : 'cursor-not-allowed'} focus:outline-none">${escapeHtml(offDisplay)}</button>`;

        return `
                    <tr data-roster-row-id="${Number(r.id)}" data-roster-nrp="${escapeHtml(r.nrp || '')}" class="group ${rowBg} hover:bg-teal-50/40 transition-colors">
                        <td data-roster-col="no" class="py-2 px-0.5 text-center sticky left-0 z-10 ${rowBg} group-hover:bg-teal-50 w-[44px] min-w-[44px] max-w-[44px] whitespace-nowrap">
                            ${noCellHtml}
                        </td>
                        <td data-roster-col="nrp" id="roster-nrp-cell-${r.id}" class="${isViewOnlyUser ? 'py-2 px-2.5' : 'p-0'} sticky left-[44px] z-10 ${rowBg} group-hover:bg-teal-50 w-[144px] min-w-[144px] max-w-[144px] whitespace-nowrap">
                            ${nrpCellHtml}
                        </td>
                        <td data-roster-col="nama" id="roster-nama-cell-${r.id}" class="p-0 sm:sticky sm:left-[188px] z-10 ${rowBg} group-hover:bg-teal-50 w-[196px] min-w-[196px] max-w-[196px] shadow-[4px_0_8px_-4px_rgba(0,0,0,0.06)] whitespace-nowrap">
                            ${namaCellHtml}
                        </td>
                        <td data-roster-col="jabatan" id="roster-jabatan-cell-${r.id}" class="py-2 px-2.5 whitespace-nowrap max-w-[170px]">
                            ${jabatanCellHtml}
                        </td>
                        <td id="roster-unit-cell-${r.id}" class="p-0 whitespace-nowrap">
                            <input
                                type="text"
                                id="roster-unit-input-${r.id}"
                                list="roster-unit-datalist"
                                data-row-id="${Number(r.id)}"
                                data-prev="${escapeHtml(r.unit || '-')}"
                                value="${escapeHtml(r.unit || '-')}"
                                autocomplete="off"
                                spellcheck="false"
                                ${readonlyAttr}
                                title="${escapeHtml(canEditRow ? "Ketik langsung No Unit sesuai Master Data Unit (atau '-' untuk tanpa unit)" : lockedHint)}"
                                ${canEditRow ? 'onmousedown="event.stopPropagation()" onfocus="this.select()"' : lockedClickAttr}
                                oninput="handleRosterUnitDirectInput(this)"
                                onkeydown="handleRosterUnitDirectKeydown(event, this)"
                                onblur="commitRosterUnitDirectInput(this)"
                                class="roster-grid-input w-full min-w-[88px] h-full min-h-[28px] px-2.5 py-1.5 font-mono text-[10px] uppercase bg-transparent text-gray-700 border-0 focus:outline-none ${canEditRow ? 'focus:bg-white focus:text-gray-900 focus:ring-2 focus:ring-inset focus:ring-teal-500 cursor-text select-text' : lockedCursorCls}"
                            >
                        </td>
                        <td id="roster-lokasi-cell-${r.id}" class="p-0 whitespace-nowrap">
                            <input
                                type="text"
                                id="roster-lokasi-input-${r.id}"
                                list="roster-lokasi-datalist"
                                data-row-id="${Number(r.id)}"
                                data-prev="${escapeHtml(r.lokasi || '-')}"
                                value="${escapeHtml(r.lokasi || '-')}"
                                autocomplete="off"
                                spellcheck="false"
                                ${readonlyAttr}
                                title="${escapeHtml(canEditRow ? "Ketik langsung Lokasi penempatan (Enter/Panah Bawah ke baris berikutnya)" : lockedHint)}"
                                ${canEditRow ? 'onmousedown="event.stopPropagation()" onfocus="this.select()"' : lockedClickAttr}
                                onkeydown="handleRosterLokasiDirectKeydown(event, this)"
                                onblur="commitRosterLokasiDirectInput(this)"
                                class="roster-grid-input w-full min-w-[112px] h-full min-h-[28px] px-2.5 py-1.5 text-[10px] bg-transparent text-gray-700 border-0 focus:outline-none ${canEditRow ? 'focus:bg-white focus:text-gray-900 focus:ring-2 focus:ring-inset focus:ring-teal-500 cursor-text select-text' : lockedCursorCls}"
                            >
                        </td>
                        <td id="roster-off-cell-${r.id}" class="py-2 px-2 text-center whitespace-nowrap ${offDisplay !== '-' ? 'bg-red-50/70' : ''}">
                            ${offCellHtml}
                        </td>
                        ${days.map(d => {
            const code = String(sched[d] || '').trim().toUpperCase();
            const st = getRosterCodeCellStyle(code);
            const assign = typeof getRosterUnitAssignmentForDate === 'function' ? getRosterUnitAssignmentForDate(r, ymKey, d) : null;
            const hasCustomUnit = Boolean(assign ? assign.isCustom : (typeof hasCustomRosterUnitForDate === 'function' && hasCustomRosterUnitForDate(r, ymKey, d)));
            const unitOnDay = assign ? assign.unit : (hasCustomUnit ? getRosterUnitForDate(r, ymKey, d) : '');
            const customLabel = assign?.source === 'code'
                ? `Settingan Khusus Kode ${code} → Unit ${unitOnDay}`
                : `Settingan Unit Tgl ${d}: ${unitOnDay}`;
            const baseCellTitle = hasCustomUnit ? `${st.tooltip} • ${customLabel}` : st.tooltip;
            const cellTitle = (canEditRow || isViewOnlyUser) ? baseCellTitle : `${baseCellTitle} · ${lockedHint}`;
            return `
                                <td id="roster-day-cell-${r.id}-${d}" class="p-0 text-center whitespace-nowrap relative ${st.cellCls}">
                                    <input
                                        type="text"
                                        id="roster-day-input-${r.id}-${d}"
                                        data-row-id="${Number(r.id)}"
                                        data-row-idx="${idx}"
                                        data-ym-key="${ymKey}"
                                        data-day="${d}"
                                        data-prev="${escapeHtml(code)}"
                                        value="${escapeHtml(code)}"
                                        placeholder="-"
                                        autocomplete="off"
                                        spellcheck="false"
                                        ${readonlyAttr}
                                        title="${escapeHtml(cellTitle)}"
                                        ${canEditRow ? '' : lockedClickAttr}
                                        onmousedown="handleRosterGridMouseDown(event, this)"
                                        onmouseenter="handleRosterGridMouseEnter(event, this)"
                                        ondblclick="handleRosterGridDblClick(this)"
                                        ontouchstart="handleRosterGridTouchStart(event, this)"
                                        onfocus="handleRosterGridFocus(this)"
                                        oninput="handleRosterGridInput(this)"
                                        onkeydown="handleRosterGridKeydown(event, this)"
                                        onblur="handleRosterGridBlur(this)"
                                        oncopy="handleRosterGridCopy(event, this)"
                                        oncut="handleRosterGridCut(event, this)"
                                        onpaste="handleRosterGridPaste(event, this)"
                                        class="roster-grid-input w-full h-full min-h-[28px] px-0.5 py-1.5 text-center font-mono text-[9.5px] uppercase bg-transparent text-inherit placeholder:text-gray-300 border-0 focus:outline-none ${canEditRow ? 'cursor-cell' : lockedCursorCls}"
                                    >${hasCustomUnit ? `<span data-custom-unit-dot="1" class="pointer-events-none absolute top-0.5 right-0.5 w-1.5 h-1.5 rounded-full bg-indigo-500" title="${escapeHtml(customLabel)}"></span>` : ''}
                                </td>
                            `;
        }).join('')}
                    </tr>
                `;
    }).join('');

    renderRosterShiftSummaryFooter(rows);
    if (tableEl && typeof renderSharedPaginationBar === 'function') {
        renderSharedPaginationBar(tableEl, rows.length, rosterTablePage, rosterTablePageSize, (nextPage) => {
            rosterTablePage = nextPage;
            renderRosterTable();
            if (typeof syncBulkCheckboxesState === 'function') syncBulkCheckboxesState(tableEl);
            if (typeof scrollTableContainerTop === 'function') scrollTableContainerTop(tableEl);
        }, (nextSize) => {
            rosterTablePageSize = nextSize;
            rosterTablePage = 1;
            renderRosterTable();
            if (typeof syncBulkCheckboxesState === 'function') syncBulkCheckboxesState(tableEl);
            if (typeof scrollTableContainerTop === 'function') scrollTableContainerTop(tableEl);
        });
    }
    syncRosterEditToolbarState();
    tbody.dataset.renderedSubMenu = activeRosterSubMenu;
    rosterCopiedCells.clear();
    clearRosterGridSelection(false);
    updateRosterUndoButton();
    syncRosterStickyHeaderHeight();
    // Tunda kalkulasi berat panel info (double settingan 385x31 sel) ke idle setelah tabel tergambar
    if (typeof _rosterInfoIdleTimer !== 'undefined' && _rosterInfoIdleTimer) clearTimeout(_rosterInfoIdleTimer);
    window._rosterInfoIdleTimer = setTimeout(() => {
        renderRosterInfoPanel();
        if (typeof updateManpowerSyncBadges === 'function') updateManpowerSyncBadges();
    }, 35);
}

function syncRosterStickyHeaderHeight() {
    const tableEl = document.getElementById('table-roster');
    const dayTh = tableEl?.querySelector('thead#roster-table-head tr:first-child th[data-col-day]');
    if (!tableEl || !dayTh) return;
    requestAnimationFrame(() => {
        const h = dayTh.getBoundingClientRect().height;
        if (h > 0) {
            tableEl.style.setProperty('--roster-thead-r1-h', `${Math.floor(h)}px`);
        }
    });
}

/* ----- LAYAR INFORMASI SETTINGAN ROSTER (UNIT KOSONG, DOUBLE SETTING, BELUM SETTING) ----- */
const dismissedRosterAlertKeys = new Set();
let lastVisibleRosterAlertKeys = [];

function isOperatorOrDriverRole(jabatan) {
    const role = String(jabatan || '').trim().toLowerCase();
    return role.includes('operator') || role.includes('driver');
}

function isSectionHeadRole(jabatan) {
    const role = String(jabatan || '').trim().toLowerCase();
    if (!role) return false;
    return role === 'section' || role.includes('section') || /\bsec\.?\s*head\b/.test(role);
}

function isUnitBasedRole(jabatan) {
    return !matchesRosterSubMenu(jabatan, 'gl') && !matchesRosterSubMenu(jabatan, 'admin') && !isSectionHeadRole(jabatan);
}

function getRosterConflictRoleGroup(jabatan) {
    if (isOperatorOrDriverRole(jabatan)) return { key: 'operator', label: 'Operator' };
    if (matchesRosterSubMenu(jabatan, 'rigger-lowboy')) return { key: 'rigger', label: 'Rigger & Helper Lowboy' };
    if (matchesRosterSubMenu(jabatan, 'oilman')) return { key: 'oilman', label: 'Oilman' };
    if (matchesRosterSubMenu(jabatan, 'washingman')) return { key: 'washingman', label: 'Washingman' };
    return null;
}

const ROSTER_ALERT_UNIT_ALIASES = {
    'LT2506': 'LT52506',
    'LT2507': 'LT52507',
    'WA52534': 'WT52534',
    'WT2654': 'WT52654',
    'CT25508': 'CT52508'
};

// Unit parkir pada Shift 2 (hanya beroperasi Shift 1, sehingga tidak ada keterangan Unit Kosong Shift 2)
const ROSTER_ALERT_SHIFT1_ONLY_UNITS = new Set(['GR501', 'MC7001']);

/**
 * Mendeteksi unit Lowboy (Helper Lowboy hanya ada di Shift 1 / siang, tidak ada manpower malam Shift 2)
 * sehingga keterangan Unit Kosong Shift 2 tidak dimunculkan di Layar Informasi Settingan Rigger & Helper Lowboy.
 */
function isHelperLowboyUnitForRosterAlert(unitObj, uKey, monthRoster = []) {
    const cleanKey = String(uKey || '').trim().toUpperCase();
    if (/^LB\d*/i.test(cleanKey)) return true;
    const txt = `${unitObj?.no_unit || ''} ${unitObj?.model_tipe || ''}`.toLowerCase();
    if (txt.includes('lowboy')) return true;
    return (Array.isArray(monthRoster) ? monthRoster : []).some(r => {
        const role = String(r?.jabatan || '').trim().toLowerCase();
        if (!role.includes('lowboy') && !role.includes('helper')) return false;
        return canonicalizeRosterUnitKey(r?.unit, 'rigger-lowboy') === cleanKey;
    });
}

/**
 * Mendeteksi unit Water Truck (WT) yang disetting di area HAULING (mis. WS HAULING / BACKUP HAULING) secara dinamis.
 * Bila unit WT2638 suatu saat diganti dengan unit WT lain di area HAULING, unit penggantinya otomatis terbaca
 * sehingga Washingman Shift 2 pada unit WT Hauling tidak dimunculkan di Layar Informasi Settingan.
 */
function getHaulingWtUnitKeysForRosterAlert(monthRoster = []) {
    const haulingKeys = new Set();
    const nonHaulingExplicitKeys = new Set();
    const isHaulingAreaText = (txt) => /\bHAULING\b/i.test(String(txt || ''));

    // 1. Baca langsung dari kolom UNIT & LOKASI pada Roster bulan aktif
    (Array.isArray(monthRoster) ? monthRoster : []).forEach(r => {
        const uKey = canonicalizeRosterUnitKey(r?.unit, 'washingman');
        if (!/^WT\d+/i.test(uKey)) return;
        const lok = String(r?.lokasi || '').trim();
        if (!lok || lok === '-') return;
        if (isHaulingAreaText(lok)) {
            haulingKeys.add(uKey);
        } else {
            nonHaulingExplicitKeys.add(uKey);
        }
    });

    // 2. Baca dari template default kustom Roster Daily LT & WT bila user pernah mengganti unit WT di baris HAULING
    let foundInCustomDaily = false;
    if (typeof rosterDailyState !== 'undefined' && rosterDailyState?.customDefaults?.ltwt) {
        const lines = String(rosterDailyState.customDefaults.ltwt).split(/\r?\n/);
        lines.forEach(line => {
            const m = line.match(/^\s*(?:▪️|▪|•|-\s+)\s*[*_]*(WT[A-Za-z0-9._-]*)[*_]*(.*)$/i);
            if (!m) return;
            const uKey = canonicalizeRosterUnitKey(m[1], 'washingman');
            if (!/^WT\d+/i.test(uKey)) return;
            if (isHaulingAreaText(m[2])) {
                foundInCustomDaily = true;
                if (!nonHaulingExplicitKeys.has(uKey)) {
                    haulingKeys.add(uKey);
                }
            }
        });
    }

    // 3. Cek metadata lokasi/keterangan di komisioningState bila ada
    if (typeof komisioningState !== 'undefined' && Array.isArray(komisioningState)) {
        komisioningState.forEach(u => {
            const uKey = canonicalizeRosterUnitKey(u?.no_unit, 'washingman');
            if (!/^WT\d+/i.test(uKey)) return;
            if (isHaulingAreaText(`${u?.lokasi || ''} ${u?.area || ''} ${u?.keterangan || ''}`) && !nonHaulingExplicitKeys.has(uKey)) {
                haulingKeys.add(uKey);
            }
        });
    }

    // 4. Fallback ke konfigurasi bawaan DEFAULT_LTWT_ZONES (mis. WT2638 {BACKUP HAULING})
    //    hanya jika belum ditemukan unit WT Hauling dari sumber dinamis di atas dan unit tsb belum dipindah ke lokasi lain
    if (haulingKeys.size === 0 && !foundInCustomDaily) {
        if (typeof DEFAULT_LTWT_ZONES !== 'undefined' && Array.isArray(DEFAULT_LTWT_ZONES)) {
            DEFAULT_LTWT_ZONES.forEach(zone => {
                (zone.units || []).forEach(u => {
                    if (u.type !== 'WT') return;
                    if (!isHaulingAreaText(u.task)) return;
                    const uKey = canonicalizeRosterUnitKey(u.code, 'washingman');
                    if (uKey && !nonHaulingExplicitKeys.has(uKey)) {
                        haulingKeys.add(uKey);
                    }
                });
            });
        } else if (!nonHaulingExplicitKeys.has('WT2638')) {
            haulingKeys.add('WT2638');
        }
    }

    return haulingKeys;
}

// Kuota maksimal MP per 1 shift sesuai Settingan Roster Daily (fallback jika array di app-roster-views.js belum dimuat)
const ROSTER_UNIT_QUOTA_FALLBACK = {
    oilman: {
        'LT2515': 2, 'LT2510': 2, 'LT2525': 2, 'LT2541': 2, 'LT2514': 2, 'LT2518': 2, 'LT52506': 2,
        'LT2622': 2, 'LT2535': 2, 'LT2530': 2, 'LT2536': 2, 'LT52507': 2,
        'LT52605': 1, 'LT2540': 1, 'LT52604': 1, 'LT2612': 1, 'LT2615': 1,
        'W1': 4, 'W2': 4, 'HL': 2, 'PU': 3, 'HU': 2, 'PT': 3, 'PR': 2, 'PS': 2, 'SP': 2, 'TA': 2
    },
    washingman: {
        'WT2640': 2, 'WT52534': 2, 'WT2645': 2, 'WT2520': 2, 'WT2623': 2, 'WT2636': 2, 'WT2620': 2, 'WT2638': 2, 'WT2644': 2,
        'WT52654': 1,
        'HS': 4, 'PU': 2, 'PT': 2, 'PS': 2, 'WB': 3, 'TF': 2
    },
    rigger: {
        'MC7001': 2, 'GR501': 2, 'LB5801': 1,
        'CT52503': 1, 'CT52505': 1, 'CT52508': 1, 'CT2514': 1, 'CT2515': 1
    }
};

function normalizeRosterQuotaRole(roleGroupKey) {
    const k = String(roleGroupKey || '').trim().toLowerCase();
    if (k === 'oilman') return 'oilman';
    if (k === 'washingman') return 'washingman';
    if (k === 'rigger' || k === 'rigger-lowboy') return 'rigger';
    return 'operator';
}

function canonicalizeRosterUnitKey(unitStr, roleGroupKey = '') {
    const rawUpper = String(unitStr || '').trim().toUpperCase();
    if (!rawUpper || rawUpper === '-') return '';

    // Tangani penulisan gabungan seperti "LT52605 & SP" -> ambil no lambung unit utama
    const primaryToken = rawUpper.includes('&') && /^(LT|WT|CT|MC|GR|LB)\d+/i.test(rawUpper)
        ? rawUpper.split('&')[0].trim()
        : rawUpper;

    const clean = primaryToken.replace(/[\s\-_\.]+/g, '');
    const aliasMap = (typeof ROSTER_UNIT_HULL_ALIASES === 'object' && ROSTER_UNIT_HULL_ALIASES)
        ? ROSTER_UNIT_HULL_ALIASES
        : ROSTER_ALERT_UNIT_ALIASES;
    if (aliasMap[clean]) return aliasMap[clean];

    // Samakan penulisan nama panjang area Pitstop / Workshop ke kode area baku
    const role = normalizeRosterQuotaRole(roleGroupKey);
    if (role === 'washingman' || role === 'oilman') {
        if (/^(WHS|HAULING&?SUPP|WORKSHOPHAULING&?SUPP|WASHPADHAULING)/.test(clean)) return 'HS';
        if (/^(WSBARU|WORKSHOPBARU|WASHPADWORKSHOPBARU)/.test(clean)) return 'WB';
        if (/^(PITSTOP(?:KGU)?UTARA|WASHPADPITSTOPUTARA)$/.test(clean)) return 'PU';
        if (/^(PITSTOP(?:KGU)?TENGAH|WASHPADPITSTOPTENGAH)$/.test(clean)) return 'PT';
        if (/^(PITSTOP(?:KGU)?SELATAN|WASHPADPITSTOPSELATAN)$/.test(clean)) return 'PS';
        if (/^(PITSTOPHAULING(?:KGU)?UTARA)$/.test(clean)) return 'HU';
        if (/^(PITSTOPTRACK(?:KGU)?TENGAH)$/.test(clean)) return 'PR';
        if (/^(?:WORKSHOP|WS)?WHEEL0?1/.test(clean)) return 'W1';
        if (/^(?:WORKSHOP|WS)?WHEEL0?2/.test(clean)) return 'W2';
        if (role === 'washingman' && /^(TRACK|WORKSHOPTRACK|WASHPADTRACK)/.test(clean)) return 'TF';
        if (role === 'oilman' && /^(WORKSHOPHAULING|WSHAULING)$/.test(clean)) return 'HL';
        if (role === 'oilman' && /^(?:WS)?SUPPORTTEMP/.test(clean)) return 'SP';
        if (role === 'oilman' && /^(?:WS)?TRACKASSEMBL/.test(clean)) return 'TA';
    }

    return clean;
}

/**
 * Menentukan kuota maksimal manpower per 1 shift pada sebuah unit/area sesuai Settingan Roster Daily:
 * - Operator & Driver : 1 orang / shift
 * - Oilman            : sesuai slot OM pada LT (standar 2, khusus WS Support/Hauling/FMC 1) & Oil Storage (2–4)
 * - Washingman        : sesuai slot WM pada WT (standar 2, khusus FMC 1) & Washpad (2–4)
 * - Rigger & Lowboy   : sesuai slot RIG pada Lifting (Big Crane MC7001/GR501 = 2, Crane Truck/Lowboy = 1, Telehandler/Forklift = 0)
 * Double Settingan hanya terbaca jika jumlah personil pada shift tersebut MELEBIHI kuota ini.
 */
function getRosterUnitShiftQuota(unitKey, roleGroupKey) {
    const role = normalizeRosterQuotaRole(roleGroupKey);
    if (role === 'operator') return 1;

    const uKey = canonicalizeRosterUnitKey(unitKey, role);
    if (!uKey) return 1;

    if (role === 'oilman') {
        if (typeof DEFAULT_LTWT_ZONES !== 'undefined' && Array.isArray(DEFAULT_LTWT_ZONES)) {
            for (const zone of DEFAULT_LTWT_ZONES) {
                for (const u of (zone.units || [])) {
                    if (u.type === 'LT' && canonicalizeRosterUnitKey(u.code, 'oilman') === uKey) {
                        return Math.max(1, Number(u.slots) || 1);
                    }
                }
            }
        }
        if (typeof DEFAULT_OIL_STORAGE_BAYS !== 'undefined' && Array.isArray(DEFAULT_OIL_STORAGE_BAYS)) {
            for (const bay of DEFAULT_OIL_STORAGE_BAYS) {
                if (canonicalizeRosterUnitKey(bay.code, 'oilman') === uKey) {
                    return Math.max(1, Number(bay.slots) || 1);
                }
            }
        }
        if (Object.prototype.hasOwnProperty.call(ROSTER_UNIT_QUOTA_FALLBACK.oilman, uKey)) {
            return ROSTER_UNIT_QUOTA_FALLBACK.oilman[uKey];
        }
        if (/^LT52605/.test(uKey)) return 1;
        if (/^LT\d+/.test(uKey)) return 2;
        return 1;
    }

    if (role === 'washingman') {
        if (typeof DEFAULT_LTWT_ZONES !== 'undefined' && Array.isArray(DEFAULT_LTWT_ZONES)) {
            for (const zone of DEFAULT_LTWT_ZONES) {
                for (const u of (zone.units || [])) {
                    if (u.type === 'WT' && canonicalizeRosterUnitKey(u.code, 'washingman') === uKey) {
                        return Math.max(1, Number(u.slots) || 1);
                    }
                }
            }
        }
        if (typeof DEFAULT_WASHPAD_BAYS !== 'undefined' && Array.isArray(DEFAULT_WASHPAD_BAYS)) {
            for (const bay of DEFAULT_WASHPAD_BAYS) {
                if (canonicalizeRosterUnitKey(bay.code, 'washingman') === uKey) {
                    return Math.max(1, Number(bay.slots) || 1);
                }
            }
        }
        if (Object.prototype.hasOwnProperty.call(ROSTER_UNIT_QUOTA_FALLBACK.washingman, uKey)) {
            return ROSTER_UNIT_QUOTA_FALLBACK.washingman[uKey];
        }
        if (/^WT\d+/.test(uKey)) return 2;
        return 1;
    }

    if (role === 'rigger') {
        if (typeof DEFAULT_LIFTING_GROUPS !== 'undefined' && Array.isArray(DEFAULT_LIFTING_GROUPS)) {
            for (const grp of DEFAULT_LIFTING_GROUPS) {
                for (const u of (grp.units || [])) {
                    if (canonicalizeRosterUnitKey(u.code, 'rigger') === uKey) {
                        return Math.max(0, Number(u.rigSlots ?? 1));
                    }
                }
            }
        }
        if (Object.prototype.hasOwnProperty.call(ROSTER_UNIT_QUOTA_FALLBACK.rigger, uKey)) {
            return ROSTER_UNIT_QUOTA_FALLBACK.rigger[uKey];
        }
        if (/^(MC|GR)\d+/.test(uKey)) return 2;
        if (/^(THD|FL)\d*/.test(uKey)) return 0;
        return 1;
    }

    return 1;
}

let rosterInfoPanelOpen = true;
const rosterInfoSwipeState = { active: false, startX: 0, moved: false, suppressClick: false };

function setRosterInfoPanelOpen(isOpen) {
    rosterInfoPanelOpen = Boolean(isOpen);
    const wrap = document.getElementById('roster-info-drawer-wrap');
    const icon = document.getElementById('roster-info-slide-icon');
    const handle = document.getElementById('roster-info-slide-handle');
    const handleBadge = document.getElementById('roster-info-handle-badge');
    const toggleBtn = document.getElementById('btn-toggle-roster-info');

    if (wrap) {
        wrap.classList.toggle('is-collapsed', !rosterInfoPanelOpen);
    }
    if (icon) {
        icon.classList.toggle('rotate-180', !rosterInfoPanelOpen);
    }
    if (handle) {
        handle.title = rosterInfoPanelOpen
            ? 'Klik atau geser ke kanan untuk menutup Layar Informasi Settingan'
            : 'Klik atau geser ke kiri untuk membuka Layar Informasi Settingan';
        handle.classList.toggle('bg-amber-50', !rosterInfoPanelOpen);
        handle.classList.toggle('border-amber-300', !rosterInfoPanelOpen);
        handle.classList.toggle('text-amber-700', !rosterInfoPanelOpen);
    }
    if (handleBadge) {
        const count = Number(handleBadge.textContent || '0') || 0;
        handleBadge.classList.toggle('hidden', rosterInfoPanelOpen || count <= 0);
    }
    if (toggleBtn) {
        toggleBtn.classList.toggle('ring-2', rosterInfoPanelOpen);
        toggleBtn.classList.toggle('ring-amber-300', rosterInfoPanelOpen);
    }
}

function toggleRosterInfoPanel() {
    setRosterInfoPanelOpen(!rosterInfoPanelOpen);
}

function handleRosterInfoSlideStart(event) {
    if (event.target?.closest('button[onclick*="setRosterInfoPanelOpen"]')) return;
    const pt = event.touches ? event.touches[0] : event;
    if (!pt) return;
    rosterInfoSwipeState.active = true;
    rosterInfoSwipeState.startX = pt.clientX;
    rosterInfoSwipeState.moved = false;
}

function handleRosterInfoSlideClick(event) {
    if (rosterInfoSwipeState.suppressClick) {
        rosterInfoSwipeState.suppressClick = false;
        event.preventDefault();
        return;
    }
    toggleRosterInfoPanel();
}

function processRosterInfoSwipeMove(clientX) {
    if (!rosterInfoSwipeState.active) return;
    const dx = clientX - rosterInfoSwipeState.startX;
    if (Math.abs(dx) < 30) return;

    rosterInfoSwipeState.moved = true;
    rosterInfoSwipeState.active = false;
    rosterInfoSwipeState.suppressClick = true;
    setTimeout(() => { rosterInfoSwipeState.suppressClick = false; }, 120);

    if (dx > 0 && rosterInfoPanelOpen) {
        // Geser ke kanan -> tutup panel
        setRosterInfoPanelOpen(false);
    } else if (dx < 0 && !rosterInfoPanelOpen) {
        // Geser ke kiri -> buka panel
        setRosterInfoPanelOpen(true);
    }
}

document.addEventListener('mousemove', (event) => {
    if (!rosterInfoSwipeState.active) return;
    if ((event.buttons & 1) === 0) { rosterInfoSwipeState.active = false; return; }
    processRosterInfoSwipeMove(event.clientX);
});

document.addEventListener('mouseup', () => {
    rosterInfoSwipeState.active = false;
});

document.addEventListener('touchmove', (event) => {
    if (!rosterInfoSwipeState.active) return;
    const touch = event.touches && event.touches[0];
    if (touch) processRosterInfoSwipeMove(touch.clientX);
}, { passive: true });

document.addEventListener('touchend', () => {
    rosterInfoSwipeState.active = false;
});

function setRosterAlertTypeFilter(typeKey) {
    const sel = document.getElementById('roster-alert-type-filter');
    if (!sel) return;
    sel.value = sel.value === typeKey ? 'all' : typeKey;
    renderRosterInfoPanel();
}

function setRosterAlertToday() {
    const { daysInMonth } = getRosterActiveMonthYear();
    const sel = document.getElementById('roster-alert-day-filter');
    if (!sel) return;
    const todayNum = new Date().getDate();
    sel.value = String(Math.min(todayNum, daysInMonth));
    renderRosterInfoPanel();
}

function dismissRosterAlert(alertKey) {
    if (!alertKey) return;
    const performDismiss = () => {
        dismissedRosterAlertKeys.add(alertKey);
        renderRosterInfoPanel();
    };
    if (typeof openConfirmDeleteModal === 'function') {
        openConfirmDeleteModal({
            title: 'Hilangkan Keterangan Settingan?',
            message: 'Keterangan settingan ini akan dihilangkan dari daftar informasi roster. Lanjutkan?',
            confirmText: 'Ya, Hilangkan',
            confirmIcon: 'fa-eye-slash',
            onConfirm: performDismiss
        });
    } else if (window.confirm('Hilangkan keterangan settingan ini dari daftar informasi roster?')) {
        performDismiss();
    }
}

function dismissVisibleRosterAlerts() {
    if (!lastVisibleRosterAlertKeys.length) return;
    const keysToDismiss = lastVisibleRosterAlertKeys.slice();
    const count = keysToDismiss.length;
    const performDismissAll = () => {
        keysToDismiss.forEach(k => dismissedRosterAlertKeys.add(k));
        renderRosterInfoPanel();
        showToast(`${count} keterangan settingan dihapus dari layar informasi.`, 'info');
    };
    if (typeof openConfirmDeleteModal === 'function') {
        openConfirmDeleteModal({
            title: 'Hilangkan Semua Keterangan?',
            message: `Apakah Anda yakin ingin menghilangkan <strong>${count} keterangan settingan</strong> dari layar informasi roster?`,
            confirmText: 'Ya, Hilangkan',
            confirmIcon: 'fa-eye-slash',
            onConfirm: performDismissAll
        });
    } else if (window.confirm(`Hilangkan ${count} keterangan settingan dari layar informasi roster?`)) {
        performDismissAll();
    }
}

function restoreDismissedRosterAlerts() {
    const { ymKey } = getRosterActiveMonthYear();
    const scopeKey = ROSTER_SUBMENU_CONFIG[activeRosterSubMenu] ? activeRosterSubMenu : 'all';
    const prefix = `${ymKey}::${scopeKey}::`;
    let restored = 0;
    Array.from(dismissedRosterAlertKeys).forEach(k => {
        if (k.startsWith(prefix)) {
            dismissedRosterAlertKeys.delete(k);
            restored++;
        }
    });
    renderRosterInfoPanel();
    if (restored > 0) showToast(`${restored} keterangan yang dihapus ditampilkan kembali.`, 'success');
}

function syncRosterAlertFilterOptions(year, monthIdx, daysInMonth, scopedUnits = komisioningState, cfg = ROSTER_SUBMENU_CONFIG.all) {
    const daySel = document.getElementById('roster-alert-day-filter');
    if (daySel) {
        const prevDay = daySel.value || 'all';
        const dayOpts = Array.from({ length: daysInMonth }, (_, i) => {
            const d = i + 1;
            const dow = DAYS_SHORT_ID[new Date(year, monthIdx, d).getDay()];
            return `<option value="${d}">Tgl ${d} (${dow})</option>`;
        }).join('');
        daySel.innerHTML = `<option value="all">Semua Tgl (1–${daysInMonth})</option>${dayOpts}`;
        if (prevDay && Array.from(daySel.options).some(o => o.value === prevDay)) {
            daySel.value = prevDay;
        }
    }

    const unitSel = document.getElementById('roster-alert-unit-filter');
    if (unitSel) {
        const prevUnit = unitSel.value || 'all';
        const unitsArr = Array.isArray(scopedUnits) ? scopedUnits : [];
        if (cfg && cfg.usesUnit === false) {
            unitSel.innerHTML = `<option value="all">Non-Unit (${escapeHtml(cfg.label)})</option>`;
            unitSel.value = 'all';
            unitSel.disabled = true;
        } else {
            unitSel.disabled = false;
            const unitOpts = unitsArr
                .map(u => `<option value="${escapeHtml(u.no_unit)}">${escapeHtml(u.no_unit)}</option>`)
                .join('');
            const allLabel = unitsArr.length ? `Semua Unit (${unitsArr.length})` : 'Semua Unit';
            unitSel.innerHTML = `<option value="all">${allLabel}</option>${unitOpts}`;
            if (prevUnit && Array.from(unitSel.options).some(o => o.value === prevUnit)) {
                unitSel.value = prevUnit;
            } else {
                unitSel.value = 'all';
            }
        }
    }
}

function computeRosterSettingAlerts(year, monthIdx, ymKey, daysInMonth, subMenuKey = activeRosterSubMenu) {
    const alerts = [];
    const monthShort = MONTH_SHORT_ID[monthIdx] || '';
    const scopeKey = ROSTER_SUBMENU_CONFIG[subMenuKey] ? subMenuKey : 'all';
    const cfg = ROSTER_SUBMENU_CONFIG[scopeKey];
    const isAll = scopeKey === 'all';
    const roleWord = cfg.roleWord || cfg.label;

    const scopedManpower = isAll
        ? manpowerState
        : manpowerState.filter(mp => matchesRosterSubMenu(mp.jabatan, scopeKey));
    const monthRoster = rosterState.filter(r =>
        typeof isRosterRowInMonth === 'function' ? isRosterRowInMonth(r, ymKey) : true
    );
    const scopedRoster = isAll
        ? monthRoster
        : monthRoster.filter(r => matchesRosterSubMenu(r.jabatan, scopeKey));
    const scopedUnits = getScopedUnitsForRosterSubMenu(scopeKey, scopedRoster);

    // Jika tabel roster pada bar menu & bulan aktif masih kosong (belum ada personil atau belum ada kode jadwal sama sekali),
    // maka layar informasi settingan ikut kosong hingga roster diisi atau diupload.
    const hasAnyScheduleForMonth = scopedRoster.some(r => {
        const sched = r.scheduleByMonth?.[ymKey];
        if (!sched) return false;
        for (let d = 1; d <= daysInMonth; d++) {
            const code = String(sched[d] || '').trim();
            if (code && code !== '-') return true;
        }
        return false;
    });

    if (scopedRoster.length === 0 || !hasAnyScheduleForMonth) {
        return {
            alerts: [],
            scopedUnits: scopedRoster.length === 0 ? [] : scopedUnits,
            cfg,
            isRosterEmpty: true
        };
    }

    // 1. Cek personil pada kategori aktif di Master Manpower yang belum masuk daftar Roster bulan aktif
    scopedManpower.forEach(mp => {
        const inRoster = monthRoster.some(r =>
            String(r.nrp).trim().toLowerCase() === String(mp.nrp).trim().toLowerCase() ||
            String(r.nama).trim().toLowerCase() === String(mp.nama).trim().toLowerCase()
        );
        if (!inRoster) {
            alerts.push({
                key: `${ymKey}::${scopeKey}::belum_roster::${mp.nrp}`,
                type: 'belum_setting',
                day: 0,
                dayLabel: `1–${daysInMonth} ${monthShort}`,
                unit: '-',
                shift: 'Semua',
                title: `${mp.nama}`,
                desc: `NRP ${mp.nrp} (${mp.jabatan}) terdaftar di Master Data namun belum masuk daftar Roster bulan ini.`
            });
        }
    });

    // Unit WT yang disetting di area HAULING (Washingman Shift 2 memang tidak ada -> tidak ditampilkan di Layar Informasi)
    const haulingWtKeysForWashman = scopeKey === 'washingman'
        ? getHaulingWtUnitKeysForRosterAlert(monthRoster)
        : new Set();

    // 2. Analisis harian dari Tgl 1 s/d akhir bulan sesuai bar menu aktif
    for (let d = 1; d <= daysInMonth; d++) {
        const dow = DAYS_SHORT_ID[new Date(year, monthIdx, d).getDay()];
        const dayLabel = `Tgl ${String(d).padStart(2, '0')} ${monthShort} (${dow})`;

        const unitCoverageByShift = {};   // { [unitKey]: { unitNo, 'Shift 1': [], 'Shift 2': [] } }
        const unitConflictByGroup = {};   // { [unitKey::groupKey]: { unitNo, groupKey, groupLabel, 'Shift 1': [], 'Shift 2': [] } }
        const nrpRowsOnDay = {};          // { [nrpKey]: row[] }

        scopedRoster.forEach(r => {
            const nrpKey = String(r.nrp || '').trim().toLowerCase();
            if (nrpKey && nrpKey !== '-') {
                if (!nrpRowsOnDay[nrpKey]) nrpRowsOnDay[nrpKey] = [];
                nrpRowsOnDay[nrpKey].push(r);
            }

            const rawCode = String(r.scheduleByMonth?.[ymKey]?.[d] || '').trim().toUpperCase();
            if (!rawCode || rawCode === '-') {
                alerts.push({
                    key: `${ymKey}::${scopeKey}::belum_jadwal::${d}::${r.id}`,
                    type: 'belum_setting',
                    day: d,
                    dayLabel,
                    unit: r.unit || '-',
                    shift: 'Semua',
                    title: `${r.nama}`,
                    desc: `${r.jabatan} (${r.nrp}) belum memiliki kode shift pada ${dayLabel}.`
                });
                return;
            }

            const rule = resolveRosterCodeRule(rawCode);
            const arti = rule?.artiSistem || '';
            const shiftName = arti === 'SHIFT_1' ? 'Shift 1' : (arti === 'SHIFT_2' ? 'Shift 2' : '');
            if (!shiftName) return;

            const needsUnit = isAll ? isUnitBasedRole(r.jabatan) : Boolean(cfg.usesUnit);
            if (!needsUnit) return;

            const effectiveUnit = (typeof getRosterUnitForDate === 'function')
                ? getRosterUnitForDate(r, ymKey, d)
                : (r.unit || '-');
            const cleanUnit = String(effectiveUnit || '').trim();
            const isSpare = typeof isRosterSpareUnit === 'function' ? isRosterSpareUnit(cleanUnit) : (!cleanUnit || cleanUnit === '-');
            if (isSpare) {
                const rawBaseUnit = String(r.unit || '').trim().toUpperCase();
                // MP dengan unit eksplisit SPARE/CADANGAN/STANDBY tidak dianggap error 'belum isi unit'
                // (jika di tanggal tsb tidak ada kode khusus, otomatis masuk daftar STANDBY di Roster Daily)
                if (!rawBaseUnit || rawBaseUnit === '-') {
                    alerts.push({
                        key: `${ymKey}::${scopeKey}::belum_unit::${d}::${r.id}`,
                        type: 'belum_setting',
                        day: d,
                        dayLabel,
                        unit: '-',
                        shift: shiftName,
                        title: `${r.nama}`,
                        desc: `${r.jabatan} masuk ${shiftName} (${rawCode}), tetapi kolom UNIT masih kosong (-). Isi Unit Batangan atau SPARE.`
                    });
                }
                return;
            }

            const conflictGrp = isAll
                ? getRosterConflictRoleGroup(r.jabatan)
                : { key: scopeKey, label: roleWord };
            const uKey = canonicalizeRosterUnitKey(cleanUnit, conflictGrp?.key || scopeKey);
            if (!uKey) return;

            const countsForUnitCoverage = isAll ? isOperatorOrDriverRole(r.jabatan) : true;
            if (countsForUnitCoverage) {
                if (!unitCoverageByShift[uKey]) {
                    unitCoverageByShift[uKey] = { unitNo: cleanUnit, 'Shift 1': [], 'Shift 2': [] };
                }
                unitCoverageByShift[uKey][shiftName].push(r);
            }

            // Operator Exca & Dozer tidak memakai no lambung spesifik unit (mis. PC200/D85), sehingga tidak perlu alert Double Settingan
            const skipDoubleSettingForRole = scopeKey === 'operator-exca-dozer'
                || matchesRosterSubMenu(r.jabatan, 'operator-exca-dozer');
            if (conflictGrp && !skipDoubleSettingForRole) {
                const cKey = `${uKey}::${conflictGrp.key}`;
                if (!unitConflictByGroup[cKey]) {
                    unitConflictByGroup[cKey] = {
                        uKey,
                        unitNo: cleanUnit,
                        groupKey: conflictGrp.key,
                        groupLabel: conflictGrp.label,
                        'Shift 1': [],
                        'Shift 2': []
                    };
                }
                unitConflictByGroup[cKey][shiftName].push(r);
            }
        });

        // Cek 2A: Unit / Area Kosong atau Kurang Manpower sesuai kategori menu bar aktif
        if (isAll || cfg.usesUnit) {
            scopedUnits.forEach(u => {
                const uKey = canonicalizeRosterUnitKey(u.no_unit, scopeKey);
                const skipShift2 = scopeKey === 'operator-exca-dozer'
                    || (isAll && ROSTER_SUBMENU_CONFIG['operator-exca-dozer']?.unitMatch?.(u))
                    || ROSTER_ALERT_SHIFT1_ONLY_UNITS.has(uKey)
                    || (scopeKey === 'washingman' && haulingWtKeysForWashman.has(uKey))
                    || (scopeKey === 'rigger-lowboy' && isHelperLowboyUnitForRosterAlert(u, uKey, monthRoster));
                const minRequired = (scopeKey === 'oilman' && Number(u.minMp) > 1) ? Number(u.minMp) : 1;
                const s1List = unitCoverageByShift[uKey]?.['Shift 1'] || [];
                const s2List = unitCoverageByShift[uKey]?.['Shift 2'] || [];
                const countS1 = s1List.length;
                const countS2 = s2List.length;
                const hasS1 = countS1 >= minRequired;
                const hasS2 = skipShift2 ? true : (countS2 >= minRequired);
                const entityNoun = u.isArea ? 'area' : 'unit';
                const reqSuffix = minRequired >= 2 ? ` (wajib ${minRequired} MP/shift)` : '';

                if (!hasS1 && !hasS2) {
                    const isPartial = minRequired >= 2 && (countS1 > 0 || countS2 > 0);
                    const desc = isPartial
                        ? `Manpower ${roleWord} di ${entityNoun} ${u.no_unit} (${u.model_tipe}) kurang dari wajib ${minRequired} orang · Shift 1: ${countS1}/${minRequired} MP, Shift 2: ${countS2}/${minRequired} MP.`
                        : `Tidak ada ${roleWord} di ${entityNoun} ${u.no_unit} (${u.model_tipe}) pada Shift 1 & Shift 2${reqSuffix}.`;
                    alerts.push({
                        key: `${ymKey}::${scopeKey}::unit_kosong::${d}::ALL::${uKey}`,
                        type: 'unit_kosong',
                        isPartial,
                        quotaCount: minRequired >= 2 ? Math.min(countS1, countS2) : undefined,
                        quotaMax: minRequired >= 2 ? minRequired : undefined,
                        subInfo: isPartial ? `S1: ${countS1}/${minRequired} MP • S2: ${countS2}/${minRequired} MP (wajib ${minRequired} MP/shift)` : '',
                        day: d,
                        dayLabel,
                        unit: u.no_unit,
                        shift: 'Shift 1 & 2',
                        title: `${u.no_unit}`,
                        desc
                    });
                } else if (!hasS1) {
                    const isPartial = minRequired >= 2 && countS1 > 0;
                    const namesS1 = s1List.map(o => o.nama).join(', ');
                    const desc = isPartial
                        ? `Kurang ${roleWord} di ${entityNoun} ${u.no_unit} (${u.model_tipe}) pada Shift 1 (Siang): baru ${countS1}/${minRequired} MP (${namesS1}) · wajib ${minRequired} orang.`
                        : `Belum ada ${roleWord} aktif di ${entityNoun} ${u.no_unit} (${u.model_tipe}) pada Shift 1 (Siang)${minRequired >= 2 ? ` (wajib ${minRequired} MP)` : ''}.`;
                    alerts.push({
                        key: `${ymKey}::${scopeKey}::unit_kosong::${d}::S1::${uKey}`,
                        type: 'unit_kosong',
                        isPartial,
                        quotaCount: minRequired >= 2 ? countS1 : undefined,
                        quotaMax: minRequired >= 2 ? minRequired : undefined,
                        subInfo: isPartial ? `Terisi: ${namesS1} (kurang ${minRequired - countS1} MP)` : '',
                        day: d,
                        dayLabel,
                        unit: u.no_unit,
                        shift: 'Shift 1',
                        title: `${u.no_unit}`,
                        desc
                    });
                } else if (!hasS2) {
                    const isPartial = minRequired >= 2 && countS2 > 0;
                    const namesS2 = s2List.map(o => o.nama).join(', ');
                    const desc = isPartial
                        ? `Kurang ${roleWord} di ${entityNoun} ${u.no_unit} (${u.model_tipe}) pada Shift 2 (Malam): baru ${countS2}/${minRequired} MP (${namesS2}) · wajib ${minRequired} orang.`
                        : `Belum ada ${roleWord} aktif di ${entityNoun} ${u.no_unit} (${u.model_tipe}) pada Shift 2 (Malam)${minRequired >= 2 ? ` (wajib ${minRequired} MP)` : ''}.`;
                    alerts.push({
                        key: `${ymKey}::${scopeKey}::unit_kosong::${d}::S2::${uKey}`,
                        type: 'unit_kosong',
                        isPartial,
                        quotaCount: minRequired >= 2 ? countS2 : undefined,
                        quotaMax: minRequired >= 2 ? minRequired : undefined,
                        subInfo: isPartial ? `Terisi: ${namesS2} (kurang ${minRequired - countS2} MP)` : '',
                        day: d,
                        dayLabel,
                        unit: u.no_unit,
                        shift: 'Shift 2',
                        title: `${u.no_unit}`,
                        desc
                    });
                }
            });

            // Cek 2B: Double Settingan (terbaca hanya jika jumlah MP pada unit & shift tsb MELEBIHI kuota)
            Object.values(unitConflictByGroup).forEach(info => {
                const maxQuota = getRosterUnitShiftQuota(info.uKey, info.groupKey);
                ['Shift 1', 'Shift 2'].forEach(shiftName => {
                    const ops = info[shiftName];
                    if (ops.length > maxQuota) {
                        alerts.push({
                            key: `${ymKey}::${scopeKey}::double_unit::${d}::${info.groupKey}::${shiftName}::${info.uKey}`,
                            type: 'double_setting',
                            day: d,
                            dayLabel,
                            unit: info.unitNo,
                            shift: shiftName,
                            quotaCount: ops.length,
                            quotaMax: maxQuota,
                            title: `${info.unitNo}`,
                            desc: `Melebihi kuota ${info.groupLabel} (${ops.length}/${maxQuota} MP) pada ${shiftName}: ${ops.map(o => `${o.nama} (${o.jabatan})`).join(', ')}.`
                        });
                    }
                });
            });
        }

        // Cek 2C: Personil yang sama tercatat ganda di roster pada kategori aktif
        Object.entries(nrpRowsOnDay).forEach(([nrpKey, dupRows]) => {
            if (dupRows.length >= 2) {
                alerts.push({
                    key: `${ymKey}::${scopeKey}::double_nrp::${d}::${nrpKey}`,
                    type: 'double_setting',
                    day: d,
                    dayLabel,
                    unit: dupRows.map(x => x.unit || '-').join('/'),
                    shift: 'Shift 1 & 2',
                    title: `${dupRows[0].nama}`,
                    desc: `NRP ${dupRows[0].nrp} muncul ganda di ${dupRows.length} baris roster pada ${dayLabel}.`
                });
            }
        });
    }

    return { alerts, scopedUnits, cfg, isRosterEmpty: false };
}

function renderRosterInfoPanel() {
    const listEl = document.getElementById('roster-info-alert-list');
    if (!listEl) return;

    const { monthIdx, year, ymKey, daysInMonth } = getRosterActiveMonthYear();
    const scopeKey = ROSTER_SUBMENU_CONFIG[activeRosterSubMenu] ? activeRosterSubMenu : 'all';
    const { alerts: allAlerts, scopedUnits, cfg, isRosterEmpty } = computeRosterSettingAlerts(year, monthIdx, ymKey, daysInMonth, scopeKey);

    syncRosterAlertFilterOptions(year, monthIdx, daysInMonth, scopedUnits, cfg);

    const periodLabelEl = document.getElementById('roster-info-period-label');
    if (periodLabelEl) {
        periodLabelEl.textContent = `${cfg.label} • Tgl 1–${daysInMonth} ${MONTH_NAMES_ID[monthIdx]} ${year}`;
    }

    const activeAlerts = allAlerts.filter(a => !dismissedRosterAlertKeys.has(a.key));
    const dismissedCountForMonth = allAlerts.length - activeAlerts.length;

    const countKosong = activeAlerts.filter(a => a.type === 'unit_kosong').length;
    const countDouble = activeAlerts.filter(a => a.type === 'double_setting').length;
    const countBelum = activeAlerts.filter(a => a.type === 'belum_setting').length;

    const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = String(v); };
    setTxt('roster-alert-count-kosong', countKosong);
    setTxt('roster-alert-count-double', countDouble);
    setTxt('roster-alert-count-belum', countBelum);
    setTxt('roster-info-total-badge', activeAlerts.length);
    setTxt('roster-info-toggle-badge', activeAlerts.length);
    setTxt('roster-info-handle-badge', activeAlerts.length);
    const handleBadgeEl = document.getElementById('roster-info-handle-badge');
    if (handleBadgeEl) {
        handleBadgeEl.classList.toggle('hidden', rosterInfoPanelOpen || activeAlerts.length <= 0);
    }
    setTxt('roster-dismissed-count', dismissedCountForMonth);

    const restoreBtn = document.getElementById('btn-restore-roster-alerts');
    if (restoreBtn) restoreBtn.classList.toggle('hidden', dismissedCountForMonth === 0);

    const typeFilter = document.getElementById('roster-alert-type-filter')?.value || 'all';
    const dayFilter = document.getElementById('roster-alert-day-filter')?.value || 'all';
    const unitFilter = document.getElementById('roster-alert-unit-filter')?.value || 'all';
    const shiftFilter = document.getElementById('roster-alert-shift-filter')?.value || 'all';

    const filtered = activeAlerts.filter(a => {
        if (typeFilter !== 'all' && a.type !== typeFilter) return false;
        if (dayFilter !== 'all' && a.day !== 0 && String(a.day) !== String(dayFilter)) return false;
        if (unitFilter !== 'all' && canonicalizeRosterUnitKey(a.unit, scopeKey) !== canonicalizeRosterUnitKey(unitFilter, scopeKey)) return false;
        if (shiftFilter !== 'all') {
            if (a.shift !== shiftFilter && a.shift !== 'Shift 1 & 2' && a.shift !== 'Semua') return false;
        }
        return true;
    });

    lastVisibleRosterAlertKeys = filtered.map(a => a.key);

    const dismissAllBtn = document.getElementById('btn-dismiss-visible-alerts');
    if (dismissAllBtn) dismissAllBtn.disabled = filtered.length === 0;

    const showingEl = document.getElementById('roster-info-showing-label');
    if (showingEl) {
        showingEl.textContent = isRosterEmpty
            ? '0 keterangan (Roster kosong)'
            : `Menampilkan ${filtered.length} dari ${activeAlerts.length} keterangan`;
    }

    if (isRosterEmpty) {
        listEl.innerHTML = `
                    <div class="py-10 px-4 text-center space-y-2">
                        <div class="w-9 h-9 rounded-full bg-gray-100 text-gray-400 flex items-center justify-center mx-auto">
                            <i class="fa-solid fa-calendar-xmark"></i>
                        </div>
                        <p class="text-xs font-bold text-gray-600">Roster ${escapeHtml(cfg.label)} Kosong</p>
                    </div>
                `;
        return;
    }

    if (!filtered.length) {
        listEl.innerHTML = `
                    <div class="py-10 px-4 text-center space-y-2">
                        <div class="w-9 h-9 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
                            <i class="fa-solid fa-circle-check"></i>
                        </div>
                        <p class="text-xs font-bold text-gray-700">Settingan ${escapeHtml(cfg.label)} Aman</p>
                    </div>
                `;
        return;
    }

    const ALERT_STYLE = {
        unit_kosong: {
            card: 'bg-red-50 border-red-200 border-l-red-500',
            badge: 'bg-red-200/80 text-red-800',
            title: 'text-red-950',
            sub: 'text-red-800/80',
            label: 'Unit Kosong'
        },
        double_setting: {
            card: 'bg-amber-50 border-amber-200 border-l-amber-500',
            badge: 'bg-amber-200/80 text-amber-900',
            title: 'text-amber-950',
            sub: 'text-amber-900/80',
            label: 'Double Settingan'
        },
        belum_setting: {
            card: 'bg-blue-50 border-blue-200 border-l-blue-500',
            badge: 'bg-blue-200/80 text-blue-800',
            title: 'text-blue-950',
            sub: 'text-blue-800/80',
            label: 'Belum Settingan'
        }
    };

    const MAX_RENDER = 120;
    const visibleSlice = filtered.slice(0, MAX_RENDER);

    listEl.innerHTML = visibleSlice.map(a => {
        const st = ALERT_STYLE[a.type] || ALERT_STYLE.unit_kosong;
        const badgeLabel = (a.type === 'unit_kosong' && a.isPartial) ? 'Kurang MP' : st.label;
        const quotaBadge = Number.isFinite(a.quotaCount) && Number.isFinite(a.quotaMax)
            ? (a.type === 'double_setting'
                ? `<span class="px-1.5 py-0.5 rounded bg-amber-100 border border-amber-300/70 text-amber-900 font-mono text-[8.5px] font-bold">${a.quotaCount}/${a.quotaMax} MP</span>`
                : `<span class="px-1.5 py-0.5 rounded bg-red-100 border border-red-300/70 text-red-900 font-mono text-[8.5px] font-bold">${a.quotaCount}/${a.quotaMax} MP</span>`)
            : '';
        const compactSub = a.type === 'double_setting' && a.desc
            ? `<p class="text-[9.5px] ${st.sub} truncate">${escapeHtml(String(a.desc).replace(/^(?:Bentrok|Melebihi kuota[^:]*)\s*(?:pada [^:]+)?:\s*/i, ''))}</p>`
            : (a.subInfo
                ? `<p class="text-[9.5px] ${st.sub} truncate">${escapeHtml(a.subInfo)}</p>`
                : '');
        return `
                    <div title="${escapeHtml(a.desc || '')}" class="p-2 rounded-xl border border-l-4 ${st.card} shadow-xs space-y-1">
                        <div class="flex items-start justify-between gap-1.5">
                            <div class="flex flex-wrap items-center gap-1 min-w-0">
                                <span class="px-1.5 py-0.5 rounded text-[8.5px] font-bold ${st.badge}">${badgeLabel}</span>
                                <span class="px-1.5 py-0.5 rounded bg-white/80 border border-black/5 text-gray-600 font-mono text-[8.5px]">${escapeHtml(a.dayLabel)}</span>
                                <span class="px-1.5 py-0.5 rounded bg-white/85 border border-teal-200/60 text-teal-700 text-[8.5px] font-semibold">${escapeHtml(a.shift)}</span>
                                ${quotaBadge}
                            </div>
                            <button
                                type="button"
                                onclick="dismissRosterAlert('${escapeJsString(a.key)}')"
                                title="Hapus"
                                class="w-5 h-5 rounded-lg text-gray-500 hover:bg-white/80 hover:text-red-600 flex items-center justify-center shrink-0 transition-colors"
                            >
                                <i class="fa-solid fa-xmark text-[10px]"></i>
                            </button>
                        </div>
                        <p class="text-[11px] font-bold ${st.title} leading-snug">${escapeHtml(a.title)}</p>
                        ${compactSub}
                    </div>
                `;
    }).join('') + (filtered.length > MAX_RENDER ? `
                <div class="p-1.5 rounded-lg bg-amber-50 border border-amber-200 text-center text-[9px] text-amber-800">
                    Menampilkan ${MAX_RENDER} dari ${filtered.length}
                </div>
            ` : '');
}

function openRosterPersonInlineEdit(rowId) {
    const row = rosterState.find(r => Number(r.id) === Number(rowId));
    const cell = document.getElementById(`roster-nama-cell-${rowId}`);
    if (!row || !cell) return;
    if (!requireRosterEditAccess(null, row, () => openRosterPersonInlineEdit(rowId))) return;

    const opts = manpowerState.map(mp => {
        const selected = String(mp.nrp) === String(row.nrp) ? 'selected' : '';
        return `<option value="${Number(mp.id)}" ${selected}>${escapeHtml(mp.nama)} (${escapeHtml(mp.nrp)})</option>`;
    }).join('');

    cell.innerHTML = `
                <select
                    id="roster-person-select-${rowId}"
                    onchange="commitRosterPersonEdit(${Number(rowId)}, this.value)"
                    onblur="renderRosterTable()"
                    class="w-full px-1.5 py-1 rounded-lg border border-teal-400 bg-white text-[10px] text-gray-800 focus:outline-none focus:ring-2 focus:ring-teal-500"
                >${opts}</select>
            `;
    document.getElementById(`roster-person-select-${rowId}`)?.focus();
}

function commitRosterPersonEdit(rowId, mpId) {
    const row = rosterState.find(r => Number(r.id) === Number(rowId));
    const mp = manpowerState.find(m => Number(m.id) === Number(mpId));
    if (!row || !mp) { renderRosterTable(); return; }
    if (!hasRosterRowEditAccess(row).allowed) { renderRosterTable(); return; }
    const cleanNama = typeof stripLegacyTiaSuffix === 'function' ? stripLegacyTiaSuffix(mp.nama) : mp.nama;
    row.nrp = mp.nrp;
    row.nama = cleanNama;
    row.jabatan = mp.jabatan;
    if (typeof pushRosterRowsToSupabase === 'function') pushRosterRowsToSupabase([row]);
    renderRosterTable();
    renderManpowerTable();
    showToast(`Baris roster diubah ke ${cleanNama} (${mp.nrp}).`, 'success');
}

function openRosterJabatanInlineEdit(rowId) {
    const row = rosterState.find(r => Number(r.id) === Number(rowId));
    const cell = document.getElementById(`roster-jabatan-cell-${rowId}`);
    if (!row || !cell) return;
    if (!requireRosterEditAccess(null, row, () => openRosterJabatanInlineEdit(rowId))) return;

    const currentJab = String(row.jabatan || '').trim();
    const jabatanList = Array.isArray(masterJabatanState)
        ? masterJabatanState.map(j => String(j?.nama || j || '').trim()).filter(Boolean)
        : [];
    if (currentJab && !jabatanList.some(j => j.toLowerCase() === currentJab.toLowerCase())) {
        jabatanList.unshift(currentJab);
    }
    const opts = ['<option value="">-</option>'].concat(
        jabatanList.map(j => {
            const selected = j.toLowerCase() === currentJab.toLowerCase() ? 'selected' : '';
            return `<option value="${escapeHtml(j)}" ${selected}>${escapeHtml(j)}</option>`;
        })
    ).join('');

    cell.innerHTML = `
                <select
                    id="roster-jabatan-select-${rowId}"
                    onchange="commitRosterJabatanEdit(${Number(rowId)}, this.value)"
                    onblur="renderRosterTable()"
                    class="w-40 px-1.5 py-1 rounded-lg border border-teal-400 bg-white text-[10px] text-gray-800 focus:outline-none focus:ring-2 focus:ring-teal-500"
                >${opts}</select>
            `;
    document.getElementById(`roster-jabatan-select-${rowId}`)?.focus();
}

function commitRosterJabatanEdit(rowId, jabatanVal) {
    const row = rosterState.find(r => Number(r.id) === Number(rowId));
    if (row && !hasRosterRowEditAccess(row).allowed) { renderRosterTable(); return; }
    if (row) {
        const oldJabatan = String(row.jabatan || '').trim();
        const newJabatan = String(jabatanVal || '').trim();
        row.jabatan = newJabatan;
        if (typeof isDriverElfRole === 'function' && isDriverElfRole(oldJabatan) && !isDriverElfRole(newJabatan)) {
            const linkedMp = typeof findManpowerForRosterRow === 'function'
                ? findManpowerForRosterRow(row)
                : (Array.isArray(manpowerState) ? manpowerState.find(m => String(m.nrp || '').trim() === String(row.nrp || '').trim()) : null);
            if (linkedMp && typeof isActivePermitTiaDate === 'function' && isActivePermitTiaDate(linkedMp.docs?.PERMIT_TIA)) {
                const currentExplicit = typeof normalizeTiaJenisValue === 'function'
                    ? normalizeTiaJenisValue(linkedMp.docs?.PERMIT_TIA_JENIS || linkedMp.docs?.tia_jenis || '')
                    : '';
                if (!currentExplicit) {
                    linkedMp.docs = { ...(linkedMp.docs || {}), PERMIT_TIA_JENIS: 'TIA ELF' };
                    if (typeof pushManpowerRowsToSupabase === 'function') pushManpowerRowsToSupabase([linkedMp]);
                }
            }
        }
        if (typeof pushRosterRowsToSupabase === 'function') pushRosterRowsToSupabase([row]);
    }
    renderRosterTable();
}

function openRosterUnitInlineEdit(rowId) {
    const row = rosterState.find(r => Number(r.id) === Number(rowId));
    const cell = document.getElementById(`roster-unit-cell-${rowId}`);
    if (!row || !cell) return;
    if (!requireRosterEditAccess(null, row, () => openRosterUnitInlineEdit(rowId))) return;

    const opts = ['<option value="-">-</option>', '<option value="SPARE">SPARE (MP Cadangan)</option>'].concat(
        komisioningState.map(u => {
            const selected = normalizeUnitKey(u.no_unit) === normalizeUnitKey(row.unit) ? 'selected' : '';
            return `<option value="${escapeHtml(u.no_unit)}" ${selected}>${escapeHtml(u.no_unit)} (${escapeHtml(u.model_tipe)})</option>`;
        })
    ).join('');

    cell.innerHTML = `
                <select
                    id="roster-unit-select-${rowId}"
                    onchange="commitRosterUnitEdit(${Number(rowId)}, this.value)"
                    onblur="renderRosterTable()"
                    class="w-28 px-1.5 py-1 rounded-lg border border-teal-400 bg-white text-[10px] font-mono text-gray-800 focus:outline-none focus:ring-2 focus:ring-teal-500"
                >${opts}</select>
            `;
    document.getElementById(`roster-unit-select-${rowId}`)?.focus();
}

function commitRosterUnitEdit(rowId, unitVal) {
    const row = rosterState.find(r => Number(r.id) === Number(rowId));
    if (row && !hasRosterRowEditAccess(row).allowed) { renderRosterTable(); return; }
    if (row) {
        row.unit = unitVal || '-';
        if (typeof pushRosterRowsToSupabase === 'function') pushRosterRowsToSupabase([row]);
    }
    renderRosterTable();
}

function openRosterOffInlineEdit(rowId) {
    const row = rosterState.find(r => Number(r.id) === Number(rowId));
    const cell = document.getElementById(`roster-off-cell-${rowId}`);
    if (!row || !cell) return;
    if (!requireRosterEditAccess(null, row, () => openRosterOffInlineEdit(rowId))) return;

    const currentOff = row.offDay || '-';
    const opts = ['<option value="-">- (Manual)</option>'].concat(
        ROSTER_OFF_DAY_OPTIONS.map(o => {
            const selected = o.value === currentOff ? 'selected' : '';
            return `<option value="${escapeHtml(o.value)}" ${selected}>${escapeHtml(o.label)}</option>`;
        })
    ).join('');

    cell.innerHTML = `
                <select
                    id="roster-off-select-${rowId}"
                    onchange="commitRosterOffEdit(${Number(rowId)}, this.value)"
                    onblur="renderRosterTable()"
                    class="w-32 px-1.5 py-1 rounded-lg border border-red-400 bg-white text-[10px] font-semibold text-gray-800 focus:outline-none focus:ring-2 focus:ring-teal-500"
                >${opts}</select>
            `;
    document.getElementById(`roster-off-select-${rowId}`)?.focus();
}

function commitRosterOffEdit(rowId, offVal) {
    const row = rosterState.find(r => Number(r.id) === Number(rowId));
    if (!row) { renderRosterTable(); return; }
    if (!hasRosterRowEditAccess(row).allowed) { renderRosterTable(); return; }

    const { monthIdx, year, ymKey } = getRosterActiveMonthYear();
    const prevOff = String(row.offDay || '-').trim() || '-';
    const parsed = parseRosterOffDay(offVal);
    if (!parsed) {
        if (prevOff === '-') { renderRosterTable(); return; }
        const applyManualOff = () => {
            row.offDay = '-';
            if (typeof pushRosterRowsToSupabase === 'function') pushRosterRowsToSupabase([row]);
            if (prevOff !== '-' && typeof recordRosterChangeLog === 'function') {
                recordRosterChangeLog({
                    actionType: 'off',
                    targetNrp: row.nrp,
                    targetNama: row.nama,
                    summary: `Ubah OFF · ${row.nama}: ${prevOff} -> Manual (-)`,
                    details: { field: 'off', before: prevOff, after: '-' }
                });
            }
            renderRosterTable();
            showToast(`Hari OFF ${row.nama} diatur ke mode manual.`, 'info');
        };
        if (typeof openConfirmDeleteModal === 'function') {
            openConfirmDeleteModal({
                title: 'Atur Hari OFF Manual?',
                message: `Hari OFF untuk <strong>${escapeHtml(row.nama || '-')}</strong> akan diubah ke mode manual (-) tanpa generate ulang.`,
                confirmText: 'Ya, Terapkan',
                confirmIcon: 'fa-check',
                danger: false,
                onConfirm: applyManualOff,
                onCancel: () => renderRosterTable()
            });
        } else {
            applyManualOff();
        }
        return;
    }

    if (prevOff === parsed.value) { renderRosterTable(); return; }
    const offLabel = typeof formatRosterOffDayLabel === 'function' ? formatRosterOffDayLabel(parsed.value) : parsed.value;
    const applyAutoOff = () => {
        row.offDay = parsed.value;
        if (!row.scheduleByMonth) row.scheduleByMonth = {};
        const existingMonthSched = row.scheduleByMonth[ymKey] || null;
        row.scheduleByMonth[ymKey] = generateMonthlyRosterFromOffDay(year, monthIdx, parsed.value, {}, existingMonthSched);
        if (typeof pushRosterRowsToSupabase === 'function') pushRosterRowsToSupabase([row]);

        if (prevOff !== parsed.value && typeof recordRosterChangeLog === 'function') {
            recordRosterChangeLog({
                actionType: 'off',
                targetNrp: row.nrp,
                targetNama: row.nama,
                summary: `Ubah OFF · ${row.nama}: ${prevOff} -> ${offLabel}`,
                details: { field: 'off', before: prevOff, after: parsed.value }
            });
        }

        renderRosterTable();
        showToast(`OFF ${row.nama} diubah ke ${offLabel} · jadwal ${MONTH_NAMES_ID[monthIdx]} ${year} otomatis dibuat (6 DWS + 7 NWS + OFF).`, 'success');
    };

    if (typeof openConfirmDeleteModal === 'function') {
        openConfirmDeleteModal({
            title: 'Ubah Hari OFF & Generate Jadwal?',
            message: `Hari OFF <strong>${escapeHtml(row.nama || '-')}</strong> akan diubah menjadi <strong>${escapeHtml(offLabel)}</strong> dan jadwal ${escapeHtml(MONTH_NAMES_ID[monthIdx] || '')} ${year} pada baris ini akan di-generate ulang.`,
            confirmText: 'Ya, Ubah OFF',
            confirmIcon: 'fa-calendar-check',
            danger: false,
            onConfirm: applyAutoOff,
            onCancel: () => renderRosterTable()
        });
    } else if (window.confirm(`Ubah OFF ${row.nama} ke ${offLabel} dan generate ulang jadwal bulan ini?`)) {
        applyAutoOff();
    } else {
        renderRosterTable();
    }
}

let activeRosterGridInputEl = null;
let rosterEditingInputEl = null;
const rosterGridSelection = new Set(); // key: "${rowIdx}:${dayNum}"
const rosterCopiedCells = new Set();   // key: "${rowIdx}:${dayNum}" untuk border putus-putus Copy ala Excel
const rosterFillPreviewCells = new Set();
let rosterFillSourceBounds = null;     // { rMin, rMax, dMin, dMax }
let rosterFillTargetBounds = null;     // { rMin, rMax, dMin, dMax }
let rosterGridAnchor = null;           // { rowIdx, day }
let rosterGridCursor = null;           // { rowIdx, day }
let isRosterGridDragging = false;
let rosterGridDragBase = new Set();
let rosterTouchBlockMode = false;      // Dipertahankan untuk kompatibilitas, blok kursor sekarang selalu aktif ala Excel
let rosterInternalClipboard = '';
let rosterTouchHoldTimer = null;
let rosterTouchPending = null;         // { inputEl, pos, startX, startY }
let rosterAutoScrollTimer = null;
let rosterLastPointerPos = { x: 0, y: 0 };
const rosterDragState = {
    active: false,
    viaTouch: false,
    mode: null,       // 'cell' | 'col' | 'row' | 'fill'
    moved: false,
    startX: 0,
    startY: 0,
    anchorDay: null,
    anchorRow: null
};
const rosterUndoStack = [];            // Array<Array<{ rowId, ymKey, dayNum, before, after }>>
const rosterRedoStack = [];            // Array<Array<{ rowId, ymKey, dayNum, before, after }>>
const ROSTER_UNDO_MAX = 40;

function cancelRosterTouchHoldTimer() {
    if (rosterTouchHoldTimer) {
        clearTimeout(rosterTouchHoldTimer);
        rosterTouchHoldTimer = null;
    }
    rosterTouchPending = null;
}

function stopRosterAutoScrollLoop() {
    if (rosterAutoScrollTimer) {
        clearInterval(rosterAutoScrollTimer);
        rosterAutoScrollTimer = null;
    }
}

function enterRosterCellTextEditMode(inputEl, clearExisting = false) {
    if (!inputEl || inputEl.readOnly) return;
    if (rosterEditingInputEl && rosterEditingInputEl !== inputEl) {
        rosterEditingInputEl.classList.remove('roster-cell-editing');
    }
    rosterEditingInputEl = inputEl;
    inputEl.classList.add('roster-cell-editing');
    inputEl.focus({ preventScroll: true });
    if (clearExisting) {
        inputEl.select();
    } else {
        const len = String(inputEl.value || '').length;
        try { inputEl.setSelectionRange(len, len); } catch (_) { }
    }
}

function exitRosterCellTextEditMode() {
    if (rosterEditingInputEl) {
        rosterEditingInputEl.classList.remove('roster-cell-editing');
        rosterEditingInputEl = null;
    }
}

function setRosterDraggingVisual(isDragging, mode = null) {
    const tbl = document.getElementById('table-roster');
    if (!tbl) return;
    tbl.classList.toggle('roster-grid-dragging', Boolean(isDragging) && mode !== 'fill');
    tbl.classList.toggle('roster-grid-filling', Boolean(isDragging) && mode === 'fill');
}

function toggleRosterTouchBlockMode() {
    // Mode Blok sudah digantikan dengan blok kursor langsung ala Excel/Spreadsheet
    rosterTouchBlockMode = false;
    const btn = document.getElementById('btn-roster-block-mode');
    if (btn) btn.classList.add('hidden');
}

function autoScrollRosterContainer(clientX, clientY) {
    const scroller = document.getElementById('roster-table-scroll-wrap') || document.getElementById('table-roster')?.parentElement;
    if (!scroller) return false;
    const rect = scroller.getBoundingClientRect();
    const edgeX = 48;
    const edgeY = 44;
    let scrolled = false;
    if (clientX > rect.right - edgeX) {
        const speed = Math.min(28, Math.max(8, Math.round((clientX - (rect.right - edgeX)) * 0.45)));
        scroller.scrollLeft += speed;
        scrolled = true;
    } else if (clientX < rect.left + edgeX) {
        const speed = Math.min(28, Math.max(8, Math.round(((rect.left + edgeX) - clientX) * 0.45)));
        scroller.scrollLeft -= speed;
        scrolled = true;
    }
    if (typeof clientY === 'number') {
        if (clientY > rect.bottom - edgeY) {
            const speed = Math.min(24, Math.max(8, Math.round((clientY - (rect.bottom - edgeY)) * 0.45)));
            scroller.scrollTop += speed;
            scrolled = true;
        } else if (clientY < rect.top + edgeY + 56) {
            const speed = Math.min(24, Math.max(8, Math.round(((rect.top + edgeY + 56) - clientY) * 0.45)));
            scroller.scrollTop -= speed;
            scrolled = true;
        }
    }
    return scrolled;
}

function ensureRosterAutoScrollLoop() {
    if (rosterAutoScrollTimer) return;
    rosterAutoScrollTimer = setInterval(() => {
        if (!rosterDragState.active) {
            stopRosterAutoScrollLoop();
            return;
        }
        const didScroll = autoScrollRosterContainer(rosterLastPointerPos.x, rosterLastPointerPos.y);
        if (didScroll) {
            applyRosterDragPoint(rosterLastPointerPos.x, rosterLastPointerPos.y);
        }
    }, 32);
}

function getRosterMaxRowAndDay() {
    const inputs = getAllVisibleRosterDayInputs();
    if (!inputs.length) return { maxRow: -1, maxDay: 0 };
    let maxRow = 0;
    let maxDay = 0;
    inputs.forEach(inp => {
        const r = Number(inp.dataset.rowIdx);
        const d = Number(inp.dataset.day);
        if (r > maxRow) maxRow = r;
        if (d > maxDay) maxDay = d;
    });
    return { maxRow, maxDay };
}

function selectRosterColumnRange(dayA, dayB, mergeBaseSet = null) {
    const { maxRow } = getRosterMaxRowAndDay();
    if (maxRow < 0) return;
    const dMin = Math.min(Number(dayA), Number(dayB));
    const dMax = Math.max(Number(dayA), Number(dayB));
    rosterGridAnchor = { rowIdx: 0, day: Number(dayA) };
    rosterGridCursor = { rowIdx: maxRow, day: Number(dayB) };
    setRosterSelectionRect({ rowIdx: 0, day: dMin }, { rowIdx: maxRow, day: dMax }, mergeBaseSet);
}

function selectRosterRowRange(rowA, rowB, mergeBaseSet = null) {
    const { maxDay } = getRosterMaxRowAndDay();
    if (maxDay <= 0) return;
    const rMin = Math.min(Number(rowA), Number(rowB));
    const rMax = Math.max(Number(rowA), Number(rowB));
    rosterGridAnchor = { rowIdx: Number(rowA), day: 1 };
    rosterGridCursor = { rowIdx: Number(rowB), day: maxDay };
    setRosterSelectionRect({ rowIdx: rMin, day: 1 }, { rowIdx: rMax, day: maxDay }, mergeBaseSet);
}

function computeRosterFillPreview(targetRow, targetDay) {
    rosterFillPreviewCells.clear();
    rosterFillTargetBounds = null;
    if (!rosterFillSourceBounds) return;
    const { rMin, rMax, dMin, dMax } = rosterFillSourceBounds;

    // Tentukan arah dominan (vertikal vs horizontal) persis Excel
    const distDown = targetRow > rMax ? targetRow - rMax : 0;
    const distUp = targetRow < rMin ? rMin - targetRow : 0;
    const distRight = targetDay > dMax ? targetDay - dMax : 0;
    const distLeft = targetDay < dMin ? dMin - targetDay : 0;
    const vDist = Math.max(distDown, distUp);
    const hDist = Math.max(distRight, distLeft);

    if (vDist === 0 && hDist === 0) {
        refreshRosterSelectionStyles();
        return;
    }

    let tRMin = rMin, tRMax = rMax, tDMin = dMin, tDMax = dMax;
    if (vDist >= hDist) {
        if (distDown >= distUp) {
            tRMin = rMax + 1;
            tRMax = targetRow;
        } else {
            tRMin = targetRow;
            tRMax = rMin - 1;
        }
    } else {
        if (distRight >= distLeft) {
            tDMin = dMax + 1;
            tDMax = targetDay;
        } else {
            tDMin = targetDay;
            tDMax = dMin - 1;
        }
    }

    rosterFillTargetBounds = { rMin: tRMin, rMax: tRMax, dMin: tDMin, dMax: tDMax };
    for (let r = tRMin; r <= tRMax; r++) {
        for (let d = tDMin; d <= tDMax; d++) {
            if (getRosterGridInputByPos(r, d)) {
                rosterFillPreviewCells.add(rosterCellKey(r, d));
            }
        }
    }
    refreshRosterSelectionStyles();
}

function commitRosterFillHandleDrag() {
    if (!rosterFillSourceBounds || !rosterFillTargetBounds || rosterFillPreviewCells.size === 0) {
        rosterFillPreviewCells.clear();
        rosterFillSourceBounds = null;
        rosterFillTargetBounds = null;
        refreshRosterSelectionStyles();
        return;
    }

    const src = rosterFillSourceBounds;
    const dst = rosterFillTargetBounds;
    const srcRows = src.rMax - src.rMin + 1;
    const srcCols = src.dMax - src.dMin + 1;
    const srcMatrix = [];
    for (let r = src.rMin; r <= src.rMax; r++) {
        const line = [];
        for (let d = src.dMin; d <= src.dMax; d++) {
            const inp = getRosterGridInputByPos(r, d);
            line.push(inp ? String(inp.value || '').trim().toUpperCase() : '');
        }
        srcMatrix.push(line);
    }

    const specs = [];
    for (let r = dst.rMin; r <= dst.rMax; r++) {
        for (let d = dst.dMin; d <= dst.dMax; d++) {
            const targetInp = getRosterGridInputByPos(r, d);
            if (!targetInp || targetInp.readOnly) continue;
            // Modulo positif agar drag ke atas / kiri juga memola dengan rapi
            const rOff = (((r - src.rMin) % srcRows) + srcRows) % srcRows;
            const dOff = (((d - src.dMin) % srcCols) + srcCols) % srcCols;
            const val = srcMatrix[rOff][dOff];
            const check = validateMasterRosterCode(val);
            if (!check.valid) continue;
            specs.push({
                inputEl: targetInp,
                rowId: Number(targetInp.dataset.rowId),
                ymKey: targetInp.dataset.ymKey,
                dayNum: Number(targetInp.dataset.day),
                newVal: check.normalized
            });
        }
    }

    const finalRMin = Math.min(src.rMin, dst.rMin);
    const finalRMax = Math.max(src.rMax, dst.rMax);
    const finalDMin = Math.min(src.dMin, dst.dMin);
    const finalDMax = Math.max(src.dMax, dst.dMax);

    rosterFillPreviewCells.clear();
    rosterFillSourceBounds = null;
    rosterFillTargetBounds = null;

    if (specs.length > 0) {
        applyRosterBatchChanges(specs, true);
        rosterGridAnchor = { rowIdx: finalRMin, day: finalDMin };
        rosterGridCursor = { rowIdx: finalRMax, day: finalDMax };
        setRosterSelectionRect(rosterGridAnchor, rosterGridCursor);
        const firstEl = getRosterGridInputByPos(finalRMin, finalDMin);
        if (firstEl) {
            activeRosterGridInputEl = firstEl;
            firstEl.focus({ preventScroll: true });
            firstEl.select();
        }
        showToast(`Auto-Fill: ${specs.length} sel berhasil diisi.`, 'success');
    } else {
        refreshRosterSelectionStyles();
    }
}

function handleRosterFillHandleMouseDown(event) {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();

    const selectedItems = getSelectedRosterInputsOrdered();
    if (!selectedItems.length && activeRosterGridInputEl) {
        selectedItems.push({
            rowIdx: Number(activeRosterGridInputEl.dataset.rowIdx),
            day: Number(activeRosterGridInputEl.dataset.day),
            inputEl: activeRosterGridInputEl
        });
    }
    if (!selectedItems.length) return;

    if (activeRosterGridInputEl && document.body.contains(activeRosterGridInputEl)) {
        commitRosterGridInput(activeRosterGridInputEl, false);
    }
    exitRosterCellTextEditMode();

    rosterFillSourceBounds = {
        rMin: Math.min(...selectedItems.map(it => it.rowIdx)),
        rMax: Math.max(...selectedItems.map(it => it.rowIdx)),
        dMin: Math.min(...selectedItems.map(it => it.day)),
        dMax: Math.max(...selectedItems.map(it => it.day))
    };
    rosterFillTargetBounds = null;
    rosterFillPreviewCells.clear();

    isRosterGridDragging = true;
    rosterDragState.active = true;
    rosterDragState.viaTouch = false;
    rosterDragState.mode = 'fill';
    rosterDragState.moved = true;
    rosterDragState.startX = event.clientX;
    rosterDragState.startY = event.clientY;
    rosterLastPointerPos = { x: event.clientX, y: event.clientY };
    setRosterDraggingVisual(true, 'fill');
    ensureRosterAutoScrollLoop();
}

function applyRosterDragPoint(clientX, clientY) {
    const el = document.elementFromPoint(clientX, clientY);
    if (!el) return;
    const base = rosterGridDragBase.size ? rosterGridDragBase : null;

    if (rosterDragState.mode === 'fill') {
        const targetInput = el.matches?.('input.roster-grid-input[data-day]')
            ? el
            : el.closest('td')?.querySelector('input.roster-grid-input[data-day]');
        if (targetInput) {
            computeRosterFillPreview(Number(targetInput.dataset.rowIdx), Number(targetInput.dataset.day));
        }
        return;
    }

    if (rosterDragState.mode === 'col') {
        const th = el.closest('th[data-col-day]');
        const tdInput = el.closest('td')?.querySelector('input.roster-grid-input[data-day]');
        const targetDay = th ? Number(th.dataset.colDay) : (tdInput ? Number(tdInput.dataset.day) : null);
        if (targetDay && rosterDragState.anchorDay) {
            selectRosterColumnRange(rosterDragState.anchorDay, targetDay, base);
        }
        return;
    }

    if (rosterDragState.mode === 'row') {
        const rowBtn = el.closest('[data-row-select]');
        const trInput = el.closest('tr')?.querySelector('input.roster-grid-input[data-row-idx]');
        const targetRow = rowBtn ? Number(rowBtn.dataset.rowSelect) : (trInput ? Number(trInput.dataset.rowIdx) : null);
        if (targetRow !== null && !isNaN(targetRow) && rosterDragState.anchorRow !== null) {
            selectRosterRowRange(rosterDragState.anchorRow, targetRow, base);
        }
        return;
    }

    if (rosterDragState.mode === 'cell') {
        const targetInput = el.matches?.('input.roster-grid-input[data-day]')
            ? el
            : el.closest('td')?.querySelector('input.roster-grid-input[data-day]');
        if (targetInput && rosterGridAnchor) {
            const pos = { rowIdx: Number(targetInput.dataset.rowIdx), day: Number(targetInput.dataset.day) };
            rosterGridCursor = pos;
            setRosterSelectionRect(rosterGridAnchor, pos, base);
        }
    }
}

function finishRosterDrag() {
    cancelRosterTouchHoldTimer();
    stopRosterAutoScrollLoop();
    const wasActive = rosterDragState.active || isRosterGridDragging;
    const prevMode = rosterDragState.mode;
    const wasMoved = rosterDragState.moved;
    isRosterGridDragging = false;
    rosterDragState.active = false;
    rosterDragState.viaTouch = false;
    rosterDragState.mode = null;
    rosterDragState.moved = false;
    setRosterDraggingVisual(false);

    if (wasActive && prevMode === 'fill') {
        commitRosterFillHandleDrag();
        return;
    }

    if (wasActive && rosterGridSelection.size > 0) {
        const ordered = getSelectedRosterInputsOrdered();
        const anchorEl = rosterGridAnchor ? getRosterGridInputByPos(rosterGridAnchor.rowIdx, rosterGridAnchor.day) : null;
        const focusEl = (anchorEl && rosterGridSelection.has(rosterCellKey(rosterGridAnchor.rowIdx, rosterGridAnchor.day)))
            ? anchorEl
            : ordered[0]?.inputEl;
        if (focusEl) {
            activeRosterGridInputEl = focusEl;
            const shouldImmediateEdit = Boolean(!wasMoved && prevMode === 'cell' && rosterGridSelection.size === 1 && !focusEl.readOnly);
            if (shouldImmediateEdit) {
                enterRosterCellTextEditMode(focusEl, true);
            } else if (!rosterEditingInputEl) {
                focusEl.focus({ preventScroll: true });
                if (wasMoved || rosterGridSelection.size >= 1) {
                    try { focusEl.select(); } catch (_) { }
                }
            }
        }
    }
}

document.addEventListener('mousemove', (event) => {
    if (!rosterDragState.active || rosterDragState.viaTouch) return;
    rosterLastPointerPos = { x: event.clientX, y: event.clientY };
    if ((event.buttons & 1) === 0) {
        finishRosterDrag();
        return;
    }
    const dist = Math.hypot(event.clientX - rosterDragState.startX, event.clientY - rosterDragState.startY);
    if (!rosterDragState.moved && dist < 3) return;

    if (!rosterDragState.moved) {
        rosterDragState.moved = true;
        exitRosterCellTextEditMode();
        setRosterDraggingVisual(true, rosterDragState.mode);
        ensureRosterAutoScrollLoop();
        if (window.getSelection) {
            try { window.getSelection().removeAllRanges(); } catch (_) { }
        }
    }

    autoScrollRosterContainer(event.clientX, event.clientY);
    applyRosterDragPoint(event.clientX, event.clientY);
});

document.addEventListener('mouseup', () => {
    finishRosterDrag();
});

document.addEventListener('touchmove', (event) => {
    const touch = event.touches && event.touches[0];
    if (!touch) return;
    rosterLastPointerPos = { x: touch.clientX, y: touch.clientY };

    // Jika sedang menunggu long-press 250ms pada sel dan jari bergeser -> batalkan hold agar scroll tabel tetap lancar
    if (rosterTouchPending && !rosterDragState.active) {
        const dist = Math.hypot(touch.clientX - rosterTouchPending.startX, touch.clientY - rosterTouchPending.startY);
        if (dist > 10) cancelRosterTouchHoldTimer();
        return;
    }

    if (!rosterDragState.active || !rosterDragState.viaTouch) return;
    event.preventDefault();
    rosterDragState.moved = true;
    setRosterDraggingVisual(true, rosterDragState.mode);
    autoScrollRosterContainer(touch.clientX, touch.clientY);
    applyRosterDragPoint(touch.clientX, touch.clientY);
}, { passive: false });

document.addEventListener('touchend', () => {
    finishRosterDrag();
});

document.addEventListener('touchcancel', () => {
    finishRosterDrag();
});

function rosterCellKey(rowIdx, dayNum) {
    return `${Number(rowIdx)}:${Number(dayNum)}`;
}

function parseRosterCellKey(key) {
    const [rStr, dStr] = String(key).split(':');
    return { rowIdx: Number(rStr), day: Number(dStr) };
}

function getRosterGridInputByPos(rowIdx, dayNum) {
    return document.querySelector(`#roster-table-body input.roster-grid-input[data-row-idx="${Number(rowIdx)}"][data-day="${Number(dayNum)}"]`);
}

function getAllVisibleRosterDayInputs() {
    return Array.from(document.querySelectorAll('#roster-table-body input.roster-grid-input[data-day]'));
}

function updateRosterUndoButton() {
    const btn = document.getElementById('btn-roster-undo');
    if (!btn) return;
    btn.classList.toggle('hidden', rosterUndoStack.length === 0);
    btn.title = rosterUndoStack.length > 0
        ? `Batalkan perubahan terakhir (Ctrl+Z) · ${rosterUndoStack.length} riwayat siap dikembalikan`
        : 'Batalkan perubahan terakhir (Ctrl+Z)';
}

function refreshRosterSelectionStyles() {
    const allInputs = getAllVisibleRosterDayInputs();
    const anchorKey = rosterGridAnchor ? rosterCellKey(rosterGridAnchor.rowIdx, rosterGridAnchor.day) : '';
    const hasSelection = rosterGridSelection.size > 0;
    const isMulti = rosterGridSelection.size > 1;

    // Cari sudut kanan-bawah untuk menempel Fill Handle (hanya bila user punya akses edit)
    let handleTargetKey = '';
    if (hasSelection) {
        let maxR = -1;
        let maxD = -1;
        rosterGridSelection.forEach(k => {
            const { rowIdx, day } = parseRosterCellKey(k);
            if (rowIdx > maxR || (rowIdx === maxR && day > maxD)) {
                maxR = rowIdx;
                maxD = day;
            }
        });
        if (maxR >= 0 && maxD >= 0) {
            const handleInp = getRosterGridInputByPos(maxR, maxD);
            if (handleInp && !handleInp.readOnly) {
                handleTargetKey = rosterCellKey(maxR, maxD);
            }
        }
    }

    allInputs.forEach(inp => {
        const td = inp.closest('td');
        if (!td) return;
        const r = Number(inp.dataset.rowIdx);
        const d = Number(inp.dataset.day);
        const key = rosterCellKey(r, d);

        const inSel = hasSelection && rosterGridSelection.has(key);
        const isActive = hasSelection && key === anchorKey;
        const inCopy = rosterCopiedCells.has(key);
        const inFillPreview = rosterFillPreviewCells.has(key);

        td.classList.toggle('roster-cell-selected', isMulti && inSel);
        td.classList.toggle('roster-cell-active', isActive);
        td.classList.toggle('roster-cell-single', isActive && !isMulti);
        td.classList.toggle('roster-cell-anchor', isMulti && isActive);

        // Outline luar persegi panjang persis Microsoft Excel / Google Sheets
        const showEdge = isMulti && inSel;
        td.classList.toggle('roster-sel-top', showEdge && !rosterGridSelection.has(rosterCellKey(r - 1, d)));
        td.classList.toggle('roster-sel-bottom', showEdge && !rosterGridSelection.has(rosterCellKey(r + 1, d)));
        td.classList.toggle('roster-sel-left', showEdge && !rosterGridSelection.has(rosterCellKey(r, d - 1)));
        td.classList.toggle('roster-sel-right', showEdge && !rosterGridSelection.has(rosterCellKey(r, d + 1)));

        // Outline putus-putus untuk area sumber yang baru di-Copy (Ctrl+C)
        td.classList.toggle('roster-cell-copied', inCopy);
        td.classList.toggle('roster-copy-top', inCopy && !rosterCopiedCells.has(rosterCellKey(r - 1, d)));
        td.classList.toggle('roster-copy-bottom', inCopy && !rosterCopiedCells.has(rosterCellKey(r + 1, d)));
        td.classList.toggle('roster-copy-left', inCopy && !rosterCopiedCells.has(rosterCellKey(r, d - 1)));
        td.classList.toggle('roster-copy-right', inCopy && !rosterCopiedCells.has(rosterCellKey(r, d + 1)));

        // Preview Fill Handle
        td.classList.toggle('roster-cell-fill-preview', inFillPreview);

        // Fill Handle di pojok kanan-bawah seleksi
        const existingHandle = td.querySelector('.roster-fill-handle');
        if (key === handleTargetKey && !rosterEditingInputEl) {
            if (!existingHandle) {
                const h = document.createElement('span');
                h.className = 'roster-fill-handle';
                h.dataset.fillHandle = '1';
                h.title = 'Tarik untuk isi otomatis (Auto-Fill seperti Excel)';
                h.addEventListener('mousedown', handleRosterFillHandleMouseDown);
                td.appendChild(h);
            }
        } else if (existingHandle) {
            existingHandle.remove();
        }
    });

    const statusEl = document.getElementById('roster-selection-status');
    const labelEl = document.getElementById('roster-selection-count-label');
    if (statusEl && labelEl) {
        if (rosterGridSelection.size > 1) {
            statusEl.classList.remove('hidden');
            labelEl.textContent = `${rosterGridSelection.size} sel terblok`;
        } else {
            statusEl.classList.add('hidden');
        }
    }
}

function clearRosterGridSelection(keepAnchor = false) {
    rosterGridSelection.clear();
    rosterFillPreviewCells.clear();
    if (keepAnchor && rosterGridAnchor) {
        rosterGridSelection.add(rosterCellKey(rosterGridAnchor.rowIdx, rosterGridAnchor.day));
        rosterGridCursor = { ...rosterGridAnchor };
    } else {
        rosterGridAnchor = null;
        rosterGridCursor = null;
        exitRosterCellTextEditMode();
    }
    refreshRosterSelectionStyles();
}

function setRosterSelectionRect(fromPos, toPos, mergeBaseSet = null) {
    rosterGridSelection.clear();
    if (mergeBaseSet) {
        mergeBaseSet.forEach(k => rosterGridSelection.add(k));
    }
    const rMin = Math.min(fromPos.rowIdx, toPos.rowIdx);
    const rMax = Math.max(fromPos.rowIdx, toPos.rowIdx);
    const dMin = Math.min(fromPos.day, toPos.day);
    const dMax = Math.max(fromPos.day, toPos.day);

    for (let r = rMin; r <= rMax; r++) {
        for (let d = dMin; d <= dMax; d++) {
            if (getRosterGridInputByPos(r, d)) {
                rosterGridSelection.add(rosterCellKey(r, d));
            }
        }
    }
    refreshRosterSelectionStyles();
}

function getSelectedRosterInputsOrdered() {
    const items = [];
    rosterGridSelection.forEach(k => {
        const { rowIdx, day } = parseRosterCellKey(k);
        const inp = getRosterGridInputByPos(rowIdx, day);
        if (inp) items.push({ rowIdx, day, inputEl: inp });
    });
    items.sort((a, b) => (a.rowIdx - b.rowIdx) || (a.day - b.day));
    return items;
}

function selectRosterColumn(dayNum, event) {
    const colInputs = Array.from(document.querySelectorAll(`#roster-table-body input.roster-grid-input[data-day="${Number(dayNum)}"]`));
    if (!colInputs.length) return;
    const isCtrl = Boolean(event?.ctrlKey || event?.metaKey);
    const isShift = Boolean(event?.shiftKey);

    if (isShift && rosterGridAnchor) {
        selectRosterColumnRange(rosterGridAnchor.day, Number(dayNum), null);
    } else {
        const base = isCtrl ? new Set(rosterGridSelection) : null;
        selectRosterColumnRange(Number(dayNum), Number(dayNum), base);
    }

    activeRosterGridInputEl = colInputs[0];
    colInputs[0].focus({ preventScroll: true });
    try { colInputs[0].select(); } catch (_) { }
}

function handleRosterColHeaderMouseDown(event, dayNum) {
    if (event.button !== 0) return;
    event.preventDefault();
    const isCtrl = Boolean(event.ctrlKey || event.metaKey);
    const isShift = Boolean(event.shiftKey);

    if (activeRosterGridInputEl && document.body.contains(activeRosterGridInputEl)) {
        commitRosterGridInput(activeRosterGridInputEl, false);
    }
    exitRosterCellTextEditMode();

    // Klik & seret langsung di header tanggal untuk memblok 1 atau beberapa kolom sekaligus (ala Excel)
    if (isShift && rosterGridAnchor) {
        selectRosterColumnRange(rosterGridAnchor.day, Number(dayNum), null);
    } else {
        rosterGridDragBase = isCtrl ? new Set(rosterGridSelection) : new Set();
        selectRosterColumnRange(Number(dayNum), Number(dayNum), rosterGridDragBase.size ? rosterGridDragBase : null);
    }
    isRosterGridDragging = true;
    rosterDragState.active = true;
    rosterDragState.viaTouch = false;
    rosterDragState.mode = 'col';
    rosterDragState.moved = false;
    rosterDragState.startX = event.clientX;
    rosterDragState.startY = event.clientY;
    rosterDragState.anchorDay = Number(dayNum);
    rosterDragState.anchorRow = null;
    rosterLastPointerPos = { x: event.clientX, y: event.clientY };

    const firstCell = getRosterGridInputByPos(0, dayNum);
    if (firstCell) {
        activeRosterGridInputEl = firstCell;
        firstCell.focus({ preventScroll: true });
        try { firstCell.select(); } catch (_) { }
    }
}

function handleRosterColHeaderTouchStart(event, dayNum) {
    const touch = event.touches && event.touches[0];
    if (!touch) return;
    event.preventDefault();
    if (activeRosterGridInputEl && document.body.contains(activeRosterGridInputEl)) {
        commitRosterGridInput(activeRosterGridInputEl, false);
    }
    exitRosterCellTextEditMode();
    rosterGridDragBase = new Set();
    selectRosterColumnRange(Number(dayNum), Number(dayNum), null);
    isRosterGridDragging = true;
    rosterDragState.active = true;
    rosterDragState.viaTouch = true;
    rosterDragState.mode = 'col';
    rosterDragState.moved = false;
    rosterDragState.startX = touch.clientX;
    rosterDragState.startY = touch.clientY;
    rosterDragState.anchorDay = Number(dayNum);
    rosterDragState.anchorRow = null;
    setRosterDraggingVisual(true, 'col');
    const firstCell = getRosterGridInputByPos(0, dayNum);
    if (firstCell) activeRosterGridInputEl = firstCell;
}

function selectRosterRow(rowIdx, event) {
    const rowInputs = Array.from(document.querySelectorAll(`#roster-table-body input.roster-grid-input[data-row-idx="${Number(rowIdx)}"][data-day]`));
    if (!rowInputs.length) return;
    const isCtrl = Boolean(event?.ctrlKey || event?.metaKey);
    const isShift = Boolean(event?.shiftKey);

    if (isShift && rosterGridAnchor) {
        selectRosterRowRange(rosterGridAnchor.rowIdx, Number(rowIdx), null);
    } else {
        const base = isCtrl ? new Set(rosterGridSelection) : null;
        selectRosterRowRange(Number(rowIdx), Number(rowIdx), base);
    }

    activeRosterGridInputEl = rowInputs[0];
    rowInputs[0].focus({ preventScroll: true });
    try { rowInputs[0].select(); } catch (_) { }
}

function handleRosterRowHeaderMouseDown(event, rowIdx) {
    if (event.button !== 0) return;
    event.preventDefault();
    if (activeRosterGridInputEl && document.body.contains(activeRosterGridInputEl)) {
        commitRosterGridInput(activeRosterGridInputEl, false);
    }
    exitRosterCellTextEditMode();
    const isCtrl = Boolean(event.ctrlKey || event.metaKey);
    const isShift = Boolean(event.shiftKey);
    if (isShift && rosterGridAnchor) {
        selectRosterRowRange(rosterGridAnchor.rowIdx, Number(rowIdx), null);
    } else {
        rosterGridDragBase = isCtrl ? new Set(rosterGridSelection) : new Set();
        selectRosterRowRange(Number(rowIdx), Number(rowIdx), rosterGridDragBase.size ? rosterGridDragBase : null);
    }
    isRosterGridDragging = true;
    rosterDragState.active = true;
    rosterDragState.viaTouch = false;
    rosterDragState.mode = 'row';
    rosterDragState.moved = false;
    rosterDragState.startX = event.clientX;
    rosterDragState.startY = event.clientY;
    rosterDragState.anchorDay = null;
    rosterDragState.anchorRow = Number(rowIdx);
    rosterLastPointerPos = { x: event.clientX, y: event.clientY };

    const firstCell = getRosterGridInputByPos(rowIdx, 1);
    if (firstCell) {
        activeRosterGridInputEl = firstCell;
        firstCell.focus({ preventScroll: true });
        try { firstCell.select(); } catch (_) { }
    }
}

function handleRosterRowHeaderTouchStart(event, rowIdx) {
    const touch = event.touches && event.touches[0];
    if (!touch) return;
    event.preventDefault();
    if (activeRosterGridInputEl && document.body.contains(activeRosterGridInputEl)) {
        commitRosterGridInput(activeRosterGridInputEl, false);
    }
    exitRosterCellTextEditMode();
    rosterGridDragBase = new Set();
    selectRosterRowRange(Number(rowIdx), Number(rowIdx), null);
    isRosterGridDragging = true;
    rosterDragState.active = true;
    rosterDragState.viaTouch = true;
    rosterDragState.mode = 'row';
    rosterDragState.moved = false;
    rosterDragState.startX = touch.clientX;
    rosterDragState.startY = touch.clientY;
    rosterDragState.anchorDay = null;
    rosterDragState.anchorRow = Number(rowIdx);
    setRosterDraggingVisual(true, 'row');
    const firstCell = getRosterGridInputByPos(rowIdx, 1);
    if (firstCell) activeRosterGridInputEl = firstCell;
}

function handleRosterGridDblClick(inputEl) {
    if (!inputEl || inputEl.readOnly) return;
    const pos = { rowIdx: Number(inputEl.dataset.rowIdx), day: Number(inputEl.dataset.day) };
    rosterGridSelection.clear();
    rosterGridSelection.add(rosterCellKey(pos.rowIdx, pos.day));
    rosterGridAnchor = pos;
    rosterGridCursor = pos;
    activeRosterGridInputEl = inputEl;
    enterRosterCellTextEditMode(inputEl, false);
    refreshRosterSelectionStyles();
}

function handleRosterGridMouseDown(event, inputEl) {
    if (event.button !== 0 || inputEl?.readOnly) return;

    // Jika sel ini sudah dalam mode edit teks (hasil double-click / F2), biarkan kursor teks bekerja normal
    if (rosterEditingInputEl === inputEl) {
        return;
    }

    const pos = { rowIdx: Number(inputEl.dataset.rowIdx), day: Number(inputEl.dataset.day) };
    const key = rosterCellKey(pos.rowIdx, pos.day);
    const isCtrl = Boolean(event.ctrlKey || event.metaKey);
    const isShift = Boolean(event.shiftKey);

    // Simpan sel sebelumnya terlebih dahulu bila sedang diedit
    if (activeRosterGridInputEl && activeRosterGridInputEl !== inputEl && document.body.contains(activeRosterGridInputEl)) {
        commitRosterGridInput(activeRosterGridInputEl, false);
    }
    exitRosterCellTextEditMode();

    // Cegah text-selection drag bawaan input agar seret kursor langsung memblok sel seperti Excel/Spreadsheet
    event.preventDefault();

    if (isShift && rosterGridAnchor) {
        rosterGridCursor = pos;
        setRosterSelectionRect(rosterGridAnchor, pos);
        activeRosterGridInputEl = inputEl;
        inputEl.focus({ preventScroll: true });
        try { inputEl.select(); } catch (_) { }
        return;
    }

    if (isCtrl) {
        if (rosterGridSelection.has(key) && rosterGridSelection.size > 1) {
            rosterGridSelection.delete(key);
        } else {
            rosterGridSelection.add(key);
        }
        rosterGridAnchor = pos;
        rosterGridCursor = pos;
        rosterGridDragBase = new Set(rosterGridSelection);
        isRosterGridDragging = true;
        rosterDragState.active = true;
        rosterDragState.viaTouch = false;
        rosterDragState.mode = 'cell';
        rosterDragState.moved = false;
        rosterDragState.startX = event.clientX;
        rosterDragState.startY = event.clientY;
        rosterLastPointerPos = { x: event.clientX, y: event.clientY };
        activeRosterGridInputEl = inputEl;
        refreshRosterSelectionStyles();
        inputEl.focus({ preventScroll: true });
        try { inputEl.select(); } catch (_) { }
        return;
    }

    // Mode Excel / Spreadsheet langsung: klik 1x memilih & fokus sel; tahan + seret langsung memblok area sel
    rosterGridSelection.clear();
    rosterGridSelection.add(key);
    rosterGridAnchor = pos;
    rosterGridCursor = pos;
    rosterGridDragBase = new Set();
    isRosterGridDragging = true;
    rosterDragState.active = true;
    rosterDragState.viaTouch = false;
    rosterDragState.mode = 'cell';
    rosterDragState.moved = false;
    rosterDragState.startX = event.clientX;
    rosterDragState.startY = event.clientY;
    rosterLastPointerPos = { x: event.clientX, y: event.clientY };
    activeRosterGridInputEl = inputEl;
    refreshRosterSelectionStyles();
    inputEl.focus({ preventScroll: true });
    try { inputEl.select(); } catch (_) { }
}

function handleRosterGridMouseEnter(event, inputEl) {
    if (!isRosterGridDragging || !rosterDragState.active) return;
    if ((event.buttons & 1) === 0) {
        finishRosterDrag();
        return;
    }
    const pos = { rowIdx: Number(inputEl.dataset.rowIdx), day: Number(inputEl.dataset.day) };
    if (rosterDragState.mode === 'fill') {
        computeRosterFillPreview(pos.rowIdx, pos.day);
        return;
    }
    if (rosterDragState.mode !== 'cell' || !rosterGridAnchor) return;
    if (pos.rowIdx !== rosterGridAnchor.rowIdx || pos.day !== rosterGridAnchor.day) {
        rosterDragState.moved = true;
        exitRosterCellTextEditMode();
        setRosterDraggingVisual(true, 'cell');
        if (window.getSelection) {
            try { window.getSelection().removeAllRanges(); } catch (_) { }
        }
    }
    rosterGridCursor = pos;
    setRosterSelectionRect(rosterGridAnchor, pos, rosterGridDragBase.size ? rosterGridDragBase : null);
}

function handleRosterGridTouchStart(event, inputEl) {
    if (inputEl?.readOnly) return;
    const touch = event.touches && event.touches[0];
    if (!touch) return;
    const pos = { rowIdx: Number(inputEl.dataset.rowIdx), day: Number(inputEl.dataset.day) };
    const key = rosterCellKey(pos.rowIdx, pos.day);

    if (activeRosterGridInputEl && activeRosterGridInputEl !== inputEl && document.body.contains(activeRosterGridInputEl)) {
        commitRosterGridInput(activeRosterGridInputEl, false);
    }

    const startCellTouchDrag = () => {
        exitRosterCellTextEditMode();
        rosterGridSelection.clear();
        rosterGridSelection.add(key);
        rosterGridAnchor = pos;
        rosterGridCursor = pos;
        rosterGridDragBase = new Set();
        isRosterGridDragging = true;
        rosterDragState.active = true;
        rosterDragState.viaTouch = true;
        rosterDragState.mode = 'cell';
        rosterDragState.moved = true;
        rosterDragState.startX = touch.clientX;
        rosterDragState.startY = touch.clientY;
        activeRosterGridInputEl = inputEl;
        setRosterDraggingVisual(true, 'cell');
        refreshRosterSelectionStyles();
        if (document.activeElement && document.activeElement.classList?.contains('roster-grid-input')) {
            document.activeElement.blur();
        }
        if (navigator.vibrate && navigator.userActivation?.hasBeenActive) {
            try { navigator.vibrate(15); } catch (_) { }
        }
    };

    // Pada perangkat sentuh: tahan singkat 250ms lalu geser jari untuk memblok sel (tanpa mengganggu scroll biasa)
    cancelRosterTouchHoldTimer();
    rosterTouchPending = { inputEl, pos, startX: touch.clientX, startY: touch.clientY };
    rosterTouchHoldTimer = setTimeout(() => {
        if (!rosterTouchPending) return;
        rosterTouchPending = null;
        rosterTouchHoldTimer = null;
        startCellTouchDrag();
    }, 250);
}

function applyRosterBatchChanges(changeSpecs, recordUndo = true) {
    const undoBatch = [];
    let blockedRow = null;
    changeSpecs.forEach(spec => {
        const row = rosterState.find(r => Number(r.id) === Number(spec.rowId));
        if (!row) return;
        if (!hasRosterRowEditAccess(row).allowed) {
            if (!blockedRow) blockedRow = row;
            return;
        }
        if (!row.scheduleByMonth) row.scheduleByMonth = {};
        if (!row.scheduleByMonth[spec.ymKey]) row.scheduleByMonth[spec.ymKey] = {};

        const before = String(row.scheduleByMonth[spec.ymKey][spec.dayNum] || '').trim().toUpperCase();
        const after = String(spec.newVal || '').trim().toUpperCase();

        if (before !== after) {
            undoBatch.push({ rowId: row.id, ymKey: spec.ymKey, dayNum: spec.dayNum, before, after });
            if (!after) delete row.scheduleByMonth[spec.ymKey][spec.dayNum];
            else row.scheduleByMonth[spec.ymKey][spec.dayNum] = after;
        }

        const inp = spec.inputEl || document.getElementById(`roster-day-input-${row.id}-${spec.dayNum}`);
        updateRosterDayCellVisual(inp?.closest('td'), inp, row, spec.ymKey, spec.dayNum, after);
    });

    if (blockedRow && undoBatch.length === 0) {
        requireRosterEditAccess(null, blockedRow);
        return 0;
    }

    if (recordUndo && undoBatch.length > 0) {
        rosterUndoStack.push({ kind: 'cells', changes: undoBatch });
        if (rosterUndoStack.length > ROSTER_UNDO_MAX) rosterUndoStack.shift();
        rosterRedoStack.length = 0;
        updateRosterUndoButton();
    }

    if (undoBatch.length > 0 && typeof pushRosterRowsToSupabase === 'function') {
        const touchedIds = new Set(undoBatch.map(u => Number(u.rowId)));
        const touchedRows = rosterState.filter(r => touchedIds.has(Number(r.id)));
        if (touchedRows.length) pushRosterRowsToSupabase(touchedRows);
    }

    if (recordUndo && undoBatch.length > 0 && typeof recordRosterChangeLog === 'function') {
        const first = undoBatch[0];
        const firstRow = rosterState.find(r => Number(r.id) === Number(first.rowId));
        const firstNama = String(firstRow?.nama || first.rowId || '-');
        const samples = undoBatch.slice(0, 6).map(u => {
            const rw = rosterState.find(r => Number(r.id) === Number(u.rowId));
            const nm = String(rw?.nama || u.rowId);
            return `${nm} Tgl ${u.dayNum}: ${u.before || '-'} -> ${u.after || '-'}`;
        });
        const summary = undoBatch.length === 1
            ? `Ubah Jadwal · ${firstNama} Tgl ${first.dayNum}: ${first.before || '-'} -> ${first.after || '-'}`
            : `Ubah ${undoBatch.length} Sel Jadwal (${firstNama}${undoBatch.length > 1 ? ', ...' : ''})`;
        recordRosterChangeLog({
            actionType: 'cells',
            targetNrp: firstRow?.nrp || '',
            targetNama: undoBatch.length === 1 ? firstNama : `${undoBatch.length} sel roster`,
            summary,
            details: { count: undoBatch.length, samples }
        });
    }

    refreshRosterSelectionStyles();
    renderRosterShiftSummaryFooter();
    renderRosterInfoPanel();
    if (typeof renderRosterPersonalCalendar === 'function') renderRosterPersonalCalendar();
    if (typeof renderRosterDailyView === 'function') renderRosterDailyView();
    return undoBatch.length;
}

function normalizeRosterUndoEntry(entry) {
    if (!entry) return null;
    if (Array.isArray(entry)) return { kind: 'cells', changes: entry };
    if (entry.kind) return entry;
    return null;
}

function syncRosterInputDomValue(inputId, val) {
    const el = document.getElementById(inputId);
    if (!el) return;
    el.value = val;
    el.dataset.prev = val;
    el.classList.remove('!bg-red-50', '!text-red-700', '!ring-red-500');
}

function applyRosterUndoRedoAction(rawEntry, direction = 'undo') {
    const entry = normalizeRosterUndoEntry(rawEntry);
    if (!entry) return false;
    const isUndo = direction === 'undo';
    const prefix = isUndo ? 'Undo' : 'Redo';

    if (entry.kind === 'cells') {
        const changes = Array.isArray(entry.changes) ? entry.changes : [];
        if (!changes.length) return false;
        const specs = changes.map(ch => ({
            rowId: ch.rowId,
            ymKey: ch.ymKey,
            dayNum: ch.dayNum,
            newVal: isUndo ? ch.before : ch.after
        }));
        applyRosterBatchChanges(specs, false);
        if (typeof recordRosterChangeLog === 'function') {
            recordRosterChangeLog({
                actionType: isUndo ? 'undo' : 'redo',
                targetNrp: '',
                targetNama: `${changes.length} sel jadwal`,
                summary: `${prefix} Jadwal · ${changes.length} sel dikembalikan`,
                details: { kind: 'cells', count: changes.length }
            });
        }
        showToast(
            isUndo
                ? `Undo: ${changes.length} sel jadwal dikembalikan ke kode sebelumnya.`
                : `Redo: ${changes.length} sel jadwal diterapkan kembali.`,
            'info'
        );
        return true;
    }

    if (entry.kind === 'field') {
        const row = rosterState.find(r => Number(r.id) === Number(entry.rowId));
        if (!row) return false;
        if (!hasRosterRowEditAccess(row).allowed) {
            showToast(`Tidak memiliki izin ${prefix} untuk ${row.nama || '-'}.`, 'warning');
            return false;
        }
        const nextVal = isUndo ? entry.before : entry.after;
        if (entry.field === 'unit') {
            row.unit = nextVal;
            syncRosterInputDomValue(`roster-unit-input-${row.id}`, nextVal);
            renderRosterShiftSummaryFooter();
            renderRosterInfoPanel();
        } else if (entry.field === 'lokasi') {
            row.lokasi = nextVal;
            syncRosterInputDomValue(`roster-lokasi-input-${row.id}`, nextVal);
        }
        if (typeof pushRosterRowsToSupabase === 'function') pushRosterRowsToSupabase([row]);
        if (typeof renderRosterPersonalCalendar === 'function') renderRosterPersonalCalendar();
        if (typeof renderRosterDailyView === 'function') renderRosterDailyView();
        const fieldLabel = entry.field === 'unit' ? 'Unit' : 'Lokasi';
        if (typeof recordRosterChangeLog === 'function') {
            recordRosterChangeLog({
                actionType: isUndo ? 'undo' : 'redo',
                targetNrp: row.nrp || entry.nrp || '',
                targetNama: row.nama || entry.nama || '',
                summary: `${prefix} ${fieldLabel} · ${row.nama || '-'}: ${isUndo ? entry.after : entry.before} -> ${nextVal}`,
                details: { kind: 'field', field: entry.field, before: entry.before, after: entry.after }
            });
        }
        showToast(`${prefix} ${fieldLabel} ${row.nama || '-'}: kembali ke "${nextVal}".`, 'info');
        return true;
    }

    if (entry.kind === 'swap_person') {
        const rowA = rosterState.find(r => Number(r.id) === Number(entry.rowAId));
        const rowB = rosterState.find(r => Number(r.id) === Number(entry.rowBId));
        if (!rowA || !rowB) return false;
        if (!hasRosterRowEditAccess(rowA).allowed || !hasRosterRowEditAccess(rowB).allowed) {
            showToast(`Tidak memiliki izin ${prefix} tukar nama antar baris ini.`, 'warning');
            return false;
        }
        const activeYm = entry.ymKey || getRosterActiveMonthYear().ymKey;
        const targetForA = isUndo ? entry.beforeA : entry.beforeB;
        const targetForB = isUndo ? entry.beforeB : entry.beforeA;
        rowA.nrp = targetForA.nrp;
        rowA.nama = targetForA.nama;
        rowA.jabatan = targetForA.jabatan;
        if (targetForA.domisili !== undefined) rowA.domisili = targetForA.domisili;
        rowB.nrp = targetForB.nrp;
        rowB.nama = targetForB.nama;
        rowB.jabatan = targetForB.jabatan;
        if (targetForB.domisili !== undefined) rowB.domisili = targetForB.domisili;

        // Pertahankan jadwal & unit bulan-bulan selain activeYm tetap melekat pada masing-masing NRP
        if (!rowA.scheduleByMonth) rowA.scheduleByMonth = {};
        if (!rowB.scheduleByMonth) rowB.scheduleByMonth = {};
        const otherMonthsSched = new Set([
            ...Object.keys(rowA.scheduleByMonth),
            ...Object.keys(rowB.scheduleByMonth)
        ]);
        otherMonthsSched.forEach(mk => {
            if (mk === activeYm) return;
            const tmpA = rowA.scheduleByMonth[mk];
            const tmpB = rowB.scheduleByMonth[mk];
            if (tmpB !== undefined) rowA.scheduleByMonth[mk] = tmpB; else delete rowA.scheduleByMonth[mk];
            if (tmpA !== undefined) rowB.scheduleByMonth[mk] = tmpA; else delete rowB.scheduleByMonth[mk];
        });
        if (!rowA.unitByMonth) rowA.unitByMonth = {};
        if (!rowB.unitByMonth) rowB.unitByMonth = {};
        const otherMonthsUnit = new Set([
            ...Object.keys(rowA.unitByMonth),
            ...Object.keys(rowB.unitByMonth)
        ]);
        otherMonthsUnit.forEach(mk => {
            if (mk === activeYm) return;
            const tmpA = rowA.unitByMonth[mk];
            const tmpB = rowB.unitByMonth[mk];
            if (tmpB !== undefined) rowA.unitByMonth[mk] = tmpB; else delete rowA.unitByMonth[mk];
            if (tmpA !== undefined) rowB.unitByMonth[mk] = tmpA; else delete rowB.unitByMonth[mk];
        });

        saveRosterCustomOrderLocal(rosterState);
        if (typeof pushRosterRowsToSupabase === 'function') pushRosterRowsToSupabase([rowA, rowB]);
        renderRosterTable();
        if (typeof renderRosterPersonalCalendar === 'function') renderRosterPersonalCalendar();
        if (typeof renderRosterDailyView === 'function') renderRosterDailyView();
        if (typeof renderManpowerTable === 'function') renderManpowerTable();
        if (typeof recordRosterChangeLog === 'function') {
            recordRosterChangeLog({
                actionType: isUndo ? 'undo' : 'redo',
                targetNrp: `${rowA.nrp},${rowB.nrp}`,
                targetNama: `${rowA.nama} <-> ${rowB.nama}`,
                summary: `${prefix} Tukar Nama · ${rowA.nama} <-> ${rowB.nama}`,
                details: { kind: 'swap_person', a: entry.beforeA, b: entry.beforeB }
            });
        }
        showToast(`${prefix} tukar nama: ${rowA.nama} <-> ${rowB.nama} (roster tetap dipertahankan).`, 'info');
        return true;
    }

    if (entry.kind === 'replace_person') {
        const row = rosterState.find(r => Number(r.id) === Number(entry.rowId));
        if (!row) return false;
        if (!hasRosterRowEditAccess(row).allowed) {
            showToast(`Tidak memiliki izin ${prefix} untuk ${row.nama || '-'}.`, 'warning');
            return false;
        }
        const applyTarget = isUndo ? entry.before : entry.after;
        const removedNrp = isUndo ? entry.after?.nrp : entry.before?.nrp;
        row.nrp = applyTarget.nrp;
        row.nama = applyTarget.nama;
        row.jabatan = applyTarget.jabatan;
        if (applyTarget.domisili !== undefined) row.domisili = applyTarget.domisili;

        saveRosterCustomOrderLocal(rosterState);
        if (typeof pushRosterRowsToSupabase === 'function') pushRosterRowsToSupabase([row]);
        if (removedNrp && removedNrp !== applyTarget.nrp && typeof deleteRosterRowsFromSupabase === 'function') {
            deleteRosterRowsFromSupabase([removedNrp]);
        }
        renderRosterTable();
        if (typeof renderRosterPersonalCalendar === 'function') renderRosterPersonalCalendar();
        if (typeof renderRosterDailyView === 'function') renderRosterDailyView();
        if (typeof renderManpowerTable === 'function') renderManpowerTable();
        if (typeof recordRosterChangeLog === 'function') {
            recordRosterChangeLog({
                actionType: isUndo ? 'undo' : 'redo',
                targetNrp: row.nrp,
                targetNama: row.nama,
                summary: `${prefix} Ganti Nama · ${isUndo ? entry.after?.nama : entry.before?.nama} -> ${applyTarget.nama}`,
                details: { kind: 'replace_person', before: entry.before, after: entry.after }
            });
        }
        showToast(`${prefix} ganti nama: kembali ke ${applyTarget.nama} (${applyTarget.nrp}).`, 'info');
        return true;
    }

    if (entry.kind === 'edit_nrp') {
        const row = rosterState.find(r => Number(r.id) === Number(entry.rowId));
        if (!row) return false;
        if (!hasRosterRowEditAccess(row).allowed) {
            showToast(`Tidak memiliki izin ${prefix} NRP untuk ${row.nama || '-'}.`, 'warning');
            return false;
        }
        const applyTarget = isUndo ? entry.before : entry.after;
        const removedNrp = isUndo ? entry.after?.nrp : entry.before?.nrp;
        const targetNrpLower = String(applyTarget?.nrp || '').trim().toLowerCase();
        const conflictRow = targetNrpLower
            ? rosterState.find(r => Number(r.id) !== Number(row.id) && String(r?.nrp || '').trim().toLowerCase() === targetNrpLower)
            : null;
        if (conflictRow) {
            showToast(`Tidak bisa ${prefix}: NRP ${applyTarget.nrp} sedang dipakai oleh ${conflictRow.nama}.`, 'error');
            return false;
        }

        row.nrp = applyTarget.nrp;
        if (applyTarget.jabatan !== undefined) row.jabatan = applyTarget.jabatan;
        if (applyTarget.domisili !== undefined) row.domisili = applyTarget.domisili;

        saveRosterCustomOrderLocal(rosterState);
        if (typeof pushRosterRowsToSupabase === 'function') {
            pushRosterRowsToSupabase([row]).then((ok) => {
                if (ok !== null && removedNrp && removedNrp !== '-' && removedNrp.toLowerCase() !== targetNrpLower && typeof deleteRosterRowsFromSupabase === 'function') {
                    deleteRosterRowsFromSupabase([removedNrp]);
                }
            });
        }
        renderRosterTable();
        if (typeof renderRosterPersonalCalendar === 'function') renderRosterPersonalCalendar();
        if (typeof renderRosterDailyView === 'function') renderRosterDailyView();
        if (typeof renderManpowerTable === 'function') renderManpowerTable();
        if (typeof recordRosterChangeLog === 'function') {
            recordRosterChangeLog({
                actionType: isUndo ? 'undo' : 'redo',
                targetNrp: row.nrp,
                targetNama: row.nama,
                summary: `${prefix} Ubah NRP · ${row.nama || '-'}: ${removedNrp || '-'} -> ${row.nrp}`,
                details: { kind: 'edit_nrp', before: entry.before, after: entry.after }
            });
        }
        showToast(`${prefix} ubah NRP ${row.nama || '-'}: kembali ke ${row.nrp}.`, 'info');
        return true;
    }

    return false;
}

function undoRosterGridChange() {
    if (!rosterUndoStack.length) {
        showToast('Tidak ada perubahan untuk dibatalkan.', 'info');
        return false;
    }
    const lastEntry = rosterUndoStack.pop();
    const ok = applyRosterUndoRedoAction(lastEntry, 'undo');
    if (ok) {
        rosterRedoStack.push(lastEntry);
        if (rosterRedoStack.length > ROSTER_UNDO_MAX) rosterRedoStack.shift();
    } else {
        rosterUndoStack.push(lastEntry);
    }
    updateRosterUndoButton();
    return ok;
}

function redoRosterGridChange() {
    if (!rosterRedoStack.length) {
        showToast('Tidak ada perubahan untuk diulang (Redo).', 'info');
        return false;
    }
    const nextEntry = rosterRedoStack.pop();
    const ok = applyRosterUndoRedoAction(nextEntry, 'redo');
    if (ok) {
        rosterUndoStack.push(nextEntry);
        if (rosterUndoStack.length > ROSTER_UNDO_MAX) rosterUndoStack.shift();
    } else {
        rosterRedoStack.push(nextEntry);
    }
    updateRosterUndoButton();
    return ok;
}

function getValidMasterRosterCodesList() {
    return masterKodeRosterState
        .map(item => String(item.kode || '').trim().toUpperCase())
        .filter(Boolean);
}

/**
 * Validasi ketat kode roster terhadap Master Data > Kode Roster:
 * - Kosong / '-' diizinkan (menghapus isi sel)
 * - Harus cocok persis dengan kode di Master Data Kode Roster
 * - Variasi angka pada awalan 1 huruf D / N (mis. D520, N520) diizinkan HANYA bila kode D / N ada di Master Data
 * - Selain itu DITOLAK.
 */
function validateMasterRosterCode(rawCode) {
    const clean = String(rawCode || '').trim().toUpperCase();
    if (!clean || clean === '-') {
        return { valid: true, normalized: '', rule: null };
    }

    const exact = masterKodeRosterState.find(
        item => String(item.kode || '').trim().toUpperCase() === clean
    );
    if (exact) {
        return { valid: true, normalized: clean, rule: exact };
    }

    const codes = getValidMasterRosterCodesList();
    if (codes.includes('D') && /^D\d+$/.test(clean)) {
        return { valid: true, normalized: clean, rule: resolveRosterCodeRule(clean) };
    }
    if (codes.includes('N') && /^N\d+$/.test(clean)) {
        return { valid: true, normalized: clean, rule: resolveRosterCodeRule(clean) };
    }

    return { valid: false, normalized: clean, rule: null };
}

function isValidMasterRosterPrefix(rawCode) {
    const clean = String(rawCode || '').trim().toUpperCase();
    if (!clean || clean === '-') return true;
    const codes = getValidMasterRosterCodesList();
    if (codes.some(k => k.startsWith(clean))) return true;
    if (codes.includes('D') && /^D\d+$/.test(clean)) return true;
    if (codes.includes('N') && /^N\d+$/.test(clean)) return true;
    return false;
}

function isRosterSpareUnit(rawUnit) {
    const clean = String(rawUnit || '').trim().toUpperCase();
    if (!clean || clean === '-') return true;
    return /^(SPARE|CADANGAN|STANDBY|STB|BACKUP|NON[\s\-]?UNIT)$/.test(clean);
}

function getKnownRosterBayCodes() {
    const set = new Set();
    if (typeof DEFAULT_OIL_STORAGE_BAYS !== 'undefined' && Array.isArray(DEFAULT_OIL_STORAGE_BAYS)) {
        DEFAULT_OIL_STORAGE_BAYS.forEach(b => { if (b?.code) set.add(String(b.code).trim().toUpperCase()); });
    }
    if (typeof DEFAULT_WASHPAD_BAYS !== 'undefined' && Array.isArray(DEFAULT_WASHPAD_BAYS)) {
        DEFAULT_WASHPAD_BAYS.forEach(b => { if (b?.code) set.add(String(b.code).trim().toUpperCase()); });
    }
    return set;
}

function validateMasterUnitCode(rawUnit) {
    const clean = String(rawUnit || '').trim().toUpperCase();
    if (!clean || clean === '-') {
        return { valid: true, canonical: '-' };
    }
    if (/^(SPARE|CADANGAN|STANDBY|STB|BACKUP)$/.test(clean)) {
        return { valid: true, canonical: 'SPARE' };
    }
    const bayCodes = getKnownRosterBayCodes();
    if (bayCodes.has(clean)) {
        return { valid: true, canonical: clean };
    }
    const targetKey = normalizeUnitKey(clean);
    const matched = komisioningState.find(u => normalizeUnitKey(u.no_unit) === targetKey);
    if (matched) {
        return { valid: true, canonical: matched.no_unit };
    }
    return { valid: false, canonical: clean };
}

function flashRosterCellRejected(cellEl) {
    if (!cellEl) return;
    cellEl.classList.remove('roster-cell-rejected');
    void cellEl.offsetWidth; // trigger reflow agar animasi selalu berjalan
    cellEl.classList.add('roster-cell-rejected');
    setTimeout(() => cellEl.classList.remove('roster-cell-rejected'), 550);
}

function findRosterTargetPersonByInput(rawText) {
    const cleanInput = typeof stripLegacyTiaSuffix === 'function'
        ? stripLegacyTiaSuffix(rawText)
        : String(rawText || '').trim();
    const q = cleanInput.toLowerCase();
    if (!q || q === '-') return null;

    const normalizeName = (val) => (typeof stripLegacyTiaSuffix === 'function'
        ? stripLegacyTiaSuffix(val)
        : String(val || '').trim());

    const scopedRows = getActiveScopeRosterRows();
    const existingRow = scopedRows.find(r => String(r?.nrp || '').trim().toLowerCase() === q)
        || scopedRows.find(r => normalizeName(r?.nama).toLowerCase() === q)
        || null;
    if (!existingRow) return null;

    const linkedMp = typeof findManpowerForRosterRow === 'function'
        ? findManpowerForRosterRow(existingRow)
        : null;
    return {
        nrp: String(existingRow.nrp || '').trim(),
        nama: normalizeName(existingRow.nama),
        jabatan: String(linkedMp?.jabatan || existingRow.jabatan || '-').trim() || '-',
        domisili: String(linkedMp?.domisili || existingRow.domisili || '').trim(),
        mp: linkedMp,
        existingRow
    };
}

function handleRosterNrpDirectFocus(inputEl) {
    if (!inputEl || inputEl.readOnly) return;
    if (!inputEl.dataset.prev) inputEl.dataset.prev = String(inputEl.value || '').trim();
    try { inputEl.select(); } catch (_) { }
}

function handleRosterNrpDirectInput(inputEl) {
    if (!inputEl) return;
    const raw = String(inputEl.value || '').trim().toLowerCase();
    if (!raw || raw === '-') {
        inputEl.classList.remove('!bg-amber-50', '!text-amber-800', '!ring-amber-400');
        return;
    }
    const list = Array.isArray(manpowerState) ? manpowerState : [];
    const hasMatch = list.some(m => String(m?.nrp || '').trim().toLowerCase().startsWith(raw));
    inputEl.classList.toggle('!bg-amber-50', !hasMatch);
    inputEl.classList.toggle('!text-amber-800', !hasMatch);
}

function handleRosterNrpDirectKeydown(event, inputEl) {
    event.stopPropagation();
    const isCtrl = Boolean(event.ctrlKey || event.metaKey);
    const lowerKey = String(event.key || '').toLowerCase();
    const prevClean = String(inputEl.dataset.prev || '').trim();
    const curClean = String(inputEl.value || '').trim();

    if (isCtrl && (lowerKey === 'y' || (lowerKey === 'z' && event.shiftKey)) && curClean === prevClean) {
        event.preventDefault();
        redoRosterGridChange();
        return;
    }
    if (isCtrl && lowerKey === 'z' && curClean === prevClean) {
        event.preventDefault();
        undoRosterGridChange();
        return;
    }

    const moveVertical = (delta) => {
        const curRowId = String(inputEl.dataset.rowId || '');
        const allInputs = Array.from(document.querySelectorAll('#roster-table-body input[id^="roster-nrp-input-"]'));
        const curIdx = allInputs.findIndex(el => el === inputEl || (curRowId && String(el.dataset.rowId || '') === curRowId));
        if (curIdx >= 0 && allInputs[curIdx + delta]) {
            const nextEl = allInputs[curIdx + delta];
            nextEl.focus();
            nextEl.select();
            return true;
        }
        return false;
    };

    if (event.key === 'Enter' || event.key === 'ArrowDown') {
        event.preventDefault();
        if (commitRosterNrpDirectInput(inputEl)) {
            if (!moveVertical(1)) inputEl.blur();
        }
    } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        if (commitRosterNrpDirectInput(inputEl)) {
            moveVertical(-1);
        }
    } else if (event.key === 'Tab') {
        if (!commitRosterNrpDirectInput(inputEl)) {
            event.preventDefault();
            return;
        }
        if (!event.shiftKey) {
            const rowId = Number(inputEl.dataset.rowId);
            const namaEl = document.getElementById(`roster-nama-input-${rowId}`);
            if (namaEl && !namaEl.readOnly) {
                event.preventDefault();
                namaEl.focus();
                namaEl.select();
            }
        }
    } else if (event.key === 'Escape') {
        event.preventDefault();
        inputEl.value = inputEl.dataset.prev || '';
        inputEl.classList.remove('!bg-amber-50', '!text-amber-800', '!ring-amber-400');
        inputEl.blur();
    }
}

function commitRosterNrpDirectInput(inputEl) {
    if (!inputEl || inputEl.readOnly) return false;
    if (inputEl.dataset.committing === '1') return false;
    inputEl.classList.remove('!bg-amber-50', '!text-amber-800', '!ring-amber-400');

    const rowId = Number(inputEl.dataset.rowId);
    const row = rosterState.find(r => Number(r.id) === rowId);
    if (!row) return false;

    const prevNrp = String(row.nrp || inputEl.dataset.prev || '').trim();
    const nextNrp = String(inputEl.value || '').trim();

    if (!hasRosterRowEditAccess(row).allowed) {
        inputEl.value = prevNrp;
        return false;
    }

    if (!nextNrp || nextNrp === '-') {
        inputEl.value = prevNrp;
        flashRosterCellRejected(inputEl.closest('td'));
        showToast('NRP tidak boleh kosong.', 'warning');
        return false;
    }

    if (nextNrp === prevNrp) {
        inputEl.value = prevNrp;
        return true;
    }

    const nextLower = nextNrp.toLowerCase();
    const dupRow = rosterState.find(r => Number(r.id) !== Number(row.id) && String(r?.nrp || '').trim().toLowerCase() === nextLower);
    if (dupRow) {
        inputEl.value = prevNrp;
        flashRosterCellRejected(inputEl.closest('td'));
        showToast(`NRP "${nextNrp}" sudah digunakan oleh ${dupRow.nama || '-'} di Roster.`, 'error');
        return false;
    }

    inputEl.dataset.committing = '1';
    try {
        const matchedMp = (Array.isArray(manpowerState) ? manpowerState : [])
            .find(m => String(m?.nrp || '').trim().toLowerCase() === nextLower) || null;
        const finalNrp = matchedMp ? String(matchedMp.nrp || nextNrp).trim() : nextNrp;
        const cleanNama = typeof stripLegacyTiaSuffix === 'function' ? stripLegacyTiaSuffix(row.nama) : String(row.nama || '').trim();

        const before = {
            nrp: prevNrp,
            jabatan: String(row.jabatan || '-').trim() || '-',
            domisili: String(row.domisili || '').trim()
        };

        row.nrp = finalNrp;
        if (matchedMp) {
            if (matchedMp.jabatan) row.jabatan = String(matchedMp.jabatan).trim();
            if (matchedMp.domisili !== undefined) row.domisili = String(matchedMp.domisili || '').trim();
            if (!cleanNama || cleanNama === '-') {
                row.nama = typeof stripLegacyTiaSuffix === 'function' ? stripLegacyTiaSuffix(matchedMp.nama) : String(matchedMp.nama || '').trim();
            }
        }

        const after = {
            nrp: row.nrp,
            jabatan: String(row.jabatan || '-').trim() || '-',
            domisili: String(row.domisili || '').trim()
        };

        rosterUndoStack.push({
            kind: 'edit_nrp',
            rowId: row.id,
            nama: cleanNama || row.nama || '-',
            before,
            after
        });
        if (rosterUndoStack.length > ROSTER_UNDO_MAX) rosterUndoStack.shift();
        rosterRedoStack.length = 0;
        updateRosterUndoButton();

        saveRosterCustomOrderLocal(rosterState);
        if (typeof pushRosterRowsToSupabase === 'function') {
            pushRosterRowsToSupabase([row]).then((ok) => {
                if (ok !== null && prevNrp && prevNrp !== '-' && prevNrp.toLowerCase() !== finalNrp.toLowerCase() && typeof deleteRosterRowsFromSupabase === 'function') {
                    deleteRosterRowsFromSupabase([prevNrp]);
                }
            });
        }
        if (typeof recordRosterChangeLog === 'function') {
            recordRosterChangeLog({
                actionType: 'nrp',
                targetNrp: finalNrp,
                targetNama: cleanNama || row.nama || '-',
                summary: `Ubah NRP · ${cleanNama || row.nama || '-'}: ${prevNrp || '-'} -> ${finalNrp}`,
                details: {
                    kind: 'edit_nrp',
                    before,
                    after,
                    matchedManpower: matchedMp ? (matchedMp.nama || '') : ''
                }
            });
        }

        renderRosterTable();
        if (typeof renderRosterPersonalCalendar === 'function') renderRosterPersonalCalendar();
        if (typeof renderRosterDailyView === 'function') renderRosterDailyView();
        if (typeof renderManpowerTable === 'function') renderManpowerTable();

        if (matchedMp) {
            showToast(`NRP ${cleanNama || row.nama} diubah ke ${finalNrp} (tersinkron dengan Data Manpower: ${matchedMp.nama}). Tekan Ctrl+Z untuk mengembalikan.`, 'success');
        } else {
            showToast(`NRP ${cleanNama || row.nama} diubah ke ${finalNrp} (belum terdaftar di Data Manpower).`, 'warning');
        }
        return true;
    } finally {
        if (inputEl && document.body.contains(inputEl)) {
            delete inputEl.dataset.committing;
        }
    }
}

function handleRosterNamaDirectFocus(inputEl) {
    if (!inputEl || inputEl.readOnly) return;
    if (!inputEl.dataset.prev) inputEl.dataset.prev = String(inputEl.value || '').trim();
    try { inputEl.select(); } catch (_) { }
}

function handleRosterNamaDirectInput(inputEl) {
    if (!inputEl) return;
    const raw = String(inputEl.value || '').trim().toLowerCase();
    if (!raw || raw === '-') {
        inputEl.classList.remove('!bg-red-50', '!text-red-700', '!ring-red-500');
        return;
    }
    const cleanName = (v) => (typeof stripLegacyTiaSuffix === 'function' ? stripLegacyTiaSuffix(v) : String(v || '').trim()).toLowerCase();
    const scopedRows = getActiveScopeRosterRows();
    const isOk = scopedRows.some(r =>
        cleanName(r?.nama).includes(raw) || String(r?.nrp || '').trim().toLowerCase().startsWith(raw)
    );
    inputEl.classList.toggle('!bg-red-50', !isOk);
    inputEl.classList.toggle('!text-red-700', !isOk);
    inputEl.classList.toggle('!ring-red-500', !isOk);
}

function handleRosterNamaDirectKeydown(event, inputEl) {
    event.stopPropagation();
    const isCtrl = Boolean(event.ctrlKey || event.metaKey);
    const lowerKey = String(event.key || '').toLowerCase();
    const prevClean = String(inputEl.dataset.prev || '').trim();
    const curClean = String(inputEl.value || '').trim();

    if (isCtrl && (lowerKey === 'y' || (lowerKey === 'z' && event.shiftKey)) && curClean === prevClean) {
        event.preventDefault();
        redoRosterGridChange();
        return;
    }
    if (isCtrl && lowerKey === 'z' && curClean === prevClean) {
        event.preventDefault();
        undoRosterGridChange();
        return;
    }

    const moveVertical = (delta) => {
        const curRowId = String(inputEl.dataset.rowId || '');
        const allInputs = Array.from(document.querySelectorAll('#roster-table-body input[id^="roster-nama-input-"]'));
        const curIdx = allInputs.findIndex(el => el === inputEl || (curRowId && String(el.dataset.rowId || '') === curRowId));
        if (curIdx >= 0 && allInputs[curIdx + delta]) {
            const nextEl = allInputs[curIdx + delta];
            nextEl.focus();
            nextEl.select();
            return true;
        }
        return false;
    };

    if (event.key === 'Enter' || event.key === 'ArrowDown') {
        event.preventDefault();
        if (commitRosterNamaDirectInput(inputEl)) {
            if (!moveVertical(1)) inputEl.blur();
        }
    } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        if (commitRosterNamaDirectInput(inputEl)) {
            moveVertical(-1);
        }
    } else if (event.key === 'Tab') {
        if (!commitRosterNamaDirectInput(inputEl)) {
            event.preventDefault();
            return;
        }
        const rowId = Number(inputEl.dataset.rowId);
        if (event.shiftKey) {
            const nrpEl = document.getElementById(`roster-nrp-input-${rowId}`);
            if (nrpEl && !nrpEl.readOnly) {
                event.preventDefault();
                nrpEl.focus();
                nrpEl.select();
            }
        } else {
            const unitEl = document.getElementById(`roster-unit-input-${rowId}`);
            if (unitEl && !unitEl.readOnly) {
                event.preventDefault();
                unitEl.focus();
                unitEl.select();
            }
        }
    } else if (event.key === 'Escape') {
        event.preventDefault();
        inputEl.value = inputEl.dataset.prev || '';
        inputEl.classList.remove('!bg-red-50', '!text-red-700', '!ring-red-500');
        inputEl.blur();
    }
}

function commitRosterNamaDirectInput(inputEl) {
    if (!inputEl || inputEl.readOnly) return false;
    if (inputEl.dataset.committing === '1') return false;
    inputEl.classList.remove('!bg-red-50', '!text-red-700', '!ring-red-500');

    const rowId = Number(inputEl.dataset.rowId);
    const prevVal = String(inputEl.dataset.prev || '').trim();
    const rawVal = typeof stripLegacyTiaSuffix === 'function'
        ? stripLegacyTiaSuffix(inputEl.value)
        : String(inputEl.value || '').trim();
    const rowA = rosterState.find(r => Number(r.id) === rowId);
    if (!rowA) return false;

    if (!hasRosterRowEditAccess(rowA).allowed) {
        inputEl.value = prevVal;
        return false;
    }

    if (!rawVal || rawVal.toLowerCase() === prevVal.toLowerCase()) {
        inputEl.value = prevVal;
        return true;
    }

    const target = findRosterTargetPersonByInput(rawVal);
    if (!target) {
        inputEl.value = prevVal;
        flashRosterCellRejected(inputEl.closest('td'));
        const subLabel = ROSTER_SUBMENU_CONFIG[activeRosterSubMenu]?.label || 'Roster ini';
        showToast(`Nama "${rawVal}" tidak ada di daftar ${subLabel}. Gunakan "Tambah Personil" untuk menambah karyawan baru.`, 'error');
        return false;
    }

    const cleanNamaA = typeof stripLegacyTiaSuffix === 'function' ? stripLegacyTiaSuffix(rowA.nama) : String(rowA.nama || '').trim();
    const mpA = typeof findManpowerForRosterRow === 'function' ? findManpowerForRosterRow(rowA) : null;
    const beforeA = {
        nrp: String(rowA.nrp || '').trim(),
        nama: cleanNamaA,
        jabatan: String(mpA?.jabatan || rowA.jabatan || '-').trim() || '-',
        domisili: String(mpA?.domisili || rowA.domisili || '').trim()
    };

    inputEl.dataset.committing = '1';
    try {
        // Kasus 1: Target nama sudah ada di tabel Roster -> konfirmasi lalu SWAP / tukar nama pada bulan aktif saja
        if (target.existingRow && Number(target.existingRow.id) !== Number(rowA.id)) {
            const rowB = target.existingRow;
            if (!hasRosterRowEditAccess(rowB).allowed) {
                inputEl.value = prevVal;
                flashRosterCellRejected(inputEl.closest('td'));
                showToast(`Tidak memiliki izin mengedit baris milik ${target.nama} (${target.nrp}).`, 'warning');
                return false;
            }

            const cleanNamaB = typeof stripLegacyTiaSuffix === 'function' ? stripLegacyTiaSuffix(rowB.nama) : String(rowB.nama || '').trim();
            const mpB = target.mp || (typeof findManpowerForRosterRow === 'function' ? findManpowerForRosterRow(rowB) : null);
            const beforeB = {
                nrp: String(rowB.nrp || '').trim(),
                nama: cleanNamaB,
                jabatan: String(mpB?.jabatan || rowB.jabatan || '-').trim() || '-',
                domisili: String(mpB?.domisili || rowB.domisili || '').trim()
            };
            const { ymKey } = getRosterActiveMonthYear();

            const executeSwap = () => {
                rowA.nrp = beforeB.nrp;
                rowA.nama = beforeB.nama;
                rowA.jabatan = beforeB.jabatan;
                rowA.domisili = beforeB.domisili;

                rowB.nrp = beforeA.nrp;
                rowB.nama = beforeA.nama;
                rowB.jabatan = beforeA.jabatan;
                rowB.domisili = beforeA.domisili;

                // Pertahankan jadwal & unit bulan lain selain bulan aktif tetap melekat pada masing-masing NRP
                if (!rowA.scheduleByMonth) rowA.scheduleByMonth = {};
                if (!rowB.scheduleByMonth) rowB.scheduleByMonth = {};
                const allSchedMonths = new Set([
                    ...Object.keys(rowA.scheduleByMonth),
                    ...Object.keys(rowB.scheduleByMonth)
                ]);
                allSchedMonths.forEach(mk => {
                    if (mk === ymKey) return;
                    const tmpA = rowA.scheduleByMonth[mk];
                    const tmpB = rowB.scheduleByMonth[mk];
                    if (tmpB !== undefined) rowA.scheduleByMonth[mk] = tmpB; else delete rowA.scheduleByMonth[mk];
                    if (tmpA !== undefined) rowB.scheduleByMonth[mk] = tmpA; else delete rowB.scheduleByMonth[mk];
                });
                if (!rowA.unitByMonth) rowA.unitByMonth = {};
                if (!rowB.unitByMonth) rowB.unitByMonth = {};
                const allUnitMonths = new Set([
                    ...Object.keys(rowA.unitByMonth),
                    ...Object.keys(rowB.unitByMonth)
                ]);
                allUnitMonths.forEach(mk => {
                    if (mk === ymKey) return;
                    const tmpA = rowA.unitByMonth[mk];
                    const tmpB = rowB.unitByMonth[mk];
                    if (tmpB !== undefined) rowA.unitByMonth[mk] = tmpB; else delete rowA.unitByMonth[mk];
                    if (tmpA !== undefined) rowB.unitByMonth[mk] = tmpA; else delete rowB.unitByMonth[mk];
                });

                rosterUndoStack.push({
                    kind: 'swap_person',
                    ymKey,
                    rowAId: rowA.id,
                    rowBId: rowB.id,
                    beforeA,
                    beforeB
                });
                if (rosterUndoStack.length > ROSTER_UNDO_MAX) rosterUndoStack.shift();
                rosterRedoStack.length = 0;
                updateRosterUndoButton();

                saveRosterCustomOrderLocal(rosterState);
                if (typeof pushRosterRowsToSupabase === 'function') pushRosterRowsToSupabase([rowA, rowB]);
                if (typeof recordRosterChangeLog === 'function') {
                    recordRosterChangeLog({
                        actionType: 'swap_person',
                        targetNrp: `${beforeA.nrp},${beforeB.nrp}`,
                        targetNama: `${beforeA.nama} <-> ${beforeB.nama}`,
                        summary: `Tukar Nama · ${beforeA.nama} (${beforeA.nrp}) <-> ${beforeB.nama} (${beforeB.nrp})`,
                        details: {
                            kind: 'swap_person',
                            ymKey,
                            rowAUnit: rowA.unit || '-',
                            rowBUnit: rowB.unit || '-',
                            beforeA,
                            beforeB
                        }
                    });
                }

                renderRosterTable();
                if (typeof renderRosterPersonalCalendar === 'function') renderRosterPersonalCalendar();
                if (typeof renderRosterDailyView === 'function') renderRosterDailyView();
                if (typeof renderManpowerTable === 'function') renderManpowerTable();
                showToast(`Tukar nama: ${beforeA.nama} <-> ${beforeB.nama} (roster tetap dipertahankan). Tekan Ctrl+Z untuk mengembalikan.`, 'success');
            };

            if (typeof openConfirmDeleteModal === 'function') {
                openConfirmDeleteModal({
                    title: 'Tukar Posisi Personil?',
                    message: `Tukar posisi/jadwal bulan aktif antara <strong>${escapeHtml(beforeA.nama)}</strong> (${escapeHtml(beforeA.nrp)}) dan <strong>${escapeHtml(beforeB.nama)}</strong> (${escapeHtml(beforeB.nrp)})?<br><span class="text-xs text-gray-500">Jadwal bulan sebelumnya milik masing-masing personil tetap aman.</span>`,
                    confirmText: 'Ya, Tukar Nama',
                    confirmIcon: 'fa-right-left',
                    danger: false,
                    onConfirm: executeSwap,
                    onCancel: () => { inputEl.value = prevVal; }
                });
            } else if (window.confirm(`Tukar nama ${beforeA.nama} <-> ${beforeB.nama}?`)) {
                executeSwap();
            } else {
                inputEl.value = prevVal;
            }
            return true;
        }

        // Kasus 2: Target nama dari Master Data Manpower belum ada di Roster -> konfirmasi ganti identitas baris, jadwal tetap dipertahankan
        if (String(target.nrp || '').trim() === beforeA.nrp && target.nama.toLowerCase() === beforeA.nama.toLowerCase()) {
            inputEl.value = beforeA.nama;
            return true;
        }

        const after = {
            nrp: target.nrp,
            nama: target.nama,
            jabatan: target.jabatan,
            domisili: target.domisili
        };
        const executeReplace = () => {
            rowA.nrp = after.nrp;
            rowA.nama = after.nama;
            rowA.jabatan = after.jabatan;
            rowA.domisili = after.domisili;

            rosterUndoStack.push({
                kind: 'replace_person',
                rowId: rowA.id,
                before: beforeA,
                after
            });
            if (rosterUndoStack.length > ROSTER_UNDO_MAX) rosterUndoStack.shift();
            rosterRedoStack.length = 0;
            updateRosterUndoButton();

            saveRosterCustomOrderLocal(rosterState);
            if (typeof pushRosterRowsToSupabase === 'function') pushRosterRowsToSupabase([rowA]);
            if (beforeA.nrp && beforeA.nrp !== after.nrp && typeof deleteRosterRowsFromSupabase === 'function') {
                deleteRosterRowsFromSupabase([beforeA.nrp]);
            }
            if (typeof recordRosterChangeLog === 'function') {
                recordRosterChangeLog({
                    actionType: 'replace_person',
                    targetNrp: after.nrp,
                    targetNama: after.nama,
                    summary: `Ganti Nama · ${beforeA.nama} (${beforeA.nrp}) -> ${after.nama} (${after.nrp})`,
                    details: { kind: 'replace_person', before: beforeA, after }
                });
            }

            renderRosterTable();
            if (typeof renderRosterPersonalCalendar === 'function') renderRosterPersonalCalendar();
            if (typeof renderRosterDailyView === 'function') renderRosterDailyView();
            if (typeof renderManpowerTable === 'function') renderManpowerTable();
            showToast(`Nama baris diubah ke ${after.nama} (${after.nrp}). Tekan Ctrl+Z untuk mengembalikan.`, 'success');
        };

        if (typeof openConfirmDeleteModal === 'function') {
            openConfirmDeleteModal({
                title: 'Ganti Personil Baris Roster?',
                message: `Ganti personil baris dari <strong>${escapeHtml(beforeA.nama)}</strong> (${escapeHtml(beforeA.nrp)}) ke <strong>${escapeHtml(after.nama)}</strong> (${escapeHtml(after.nrp)})?`,
                confirmText: 'Ya, Ganti Nama',
                confirmIcon: 'fa-user-pen',
                danger: false,
                onConfirm: executeReplace,
                onCancel: () => { inputEl.value = prevVal; }
            });
        } else if (window.confirm(`Ganti personil baris dari ${beforeA.nama} ke ${after.nama}?`)) {
            executeReplace();
        } else {
            inputEl.value = prevVal;
        }
        return true;
    } finally {
        if (inputEl && document.body.contains(inputEl)) {
            delete inputEl.dataset.committing;
        }
    }
}

function handleRosterUnitDirectInput(inputEl) {
    if (!inputEl) return;
    const val = String(inputEl.value || '').trim().toUpperCase();
    if (!val || val === '-' || 'SPARE'.startsWith(val) || 'CADANGAN'.startsWith(val) || 'STANDBY'.startsWith(val)) {
        inputEl.classList.remove('!bg-red-50', '!text-red-700', '!ring-red-500');
        return;
    }
    const bayCodes = getKnownRosterBayCodes();
    if (Array.from(bayCodes).some(b => b.startsWith(val))) {
        inputEl.classList.remove('!bg-red-50', '!text-red-700', '!ring-red-500');
        return;
    }
    const norm = normalizeUnitKey(val);
    const isPrefixOk = komisioningState.some(u =>
        normalizeUnitKey(u.no_unit).startsWith(norm) || String(u.no_unit || '').toUpperCase().startsWith(val)
    );
    inputEl.classList.toggle('!bg-red-50', !isPrefixOk);
    inputEl.classList.toggle('!text-red-700', !isPrefixOk);
    inputEl.classList.toggle('!ring-red-500', !isPrefixOk);
}

function handleRosterUnitDirectKeydown(event, inputEl) {
    event.stopPropagation();
    const isCtrl = Boolean(event.ctrlKey || event.metaKey);
    const lowerKey = String(event.key || '').toLowerCase();
    const prevClean = String(inputEl.dataset.prev || '-').trim().toUpperCase();
    const curClean = String(inputEl.value || '').trim().toUpperCase();

    if (isCtrl && (lowerKey === 'y' || (lowerKey === 'z' && event.shiftKey)) && curClean === prevClean) {
        event.preventDefault();
        redoRosterGridChange();
        return;
    }
    if (isCtrl && lowerKey === 'z' && curClean === prevClean) {
        event.preventDefault();
        undoRosterGridChange();
        return;
    }

    const moveVertical = (delta) => {
        const allUnitInputs = Array.from(document.querySelectorAll('#roster-table-body input[id^="roster-unit-input-"]'));
        const curIdx = allUnitInputs.indexOf(inputEl);
        if (curIdx >= 0 && allUnitInputs[curIdx + delta]) {
            const nextEl = allUnitInputs[curIdx + delta];
            nextEl.focus();
            nextEl.select();
            return true;
        }
        return false;
    };

    if (event.key === 'Enter' || event.key === 'ArrowDown') {
        event.preventDefault();
        if (commitRosterUnitDirectInput(inputEl)) {
            if (!moveVertical(1)) inputEl.blur();
        }
    } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        if (commitRosterUnitDirectInput(inputEl)) {
            moveVertical(-1);
        }
    } else if (event.key === 'Tab') {
        if (!commitRosterUnitDirectInput(inputEl)) {
            event.preventDefault();
            return;
        }
        const rowId = Number(inputEl.dataset.rowId);
        const targetId = event.shiftKey ? `roster-nama-input-${rowId}` : `roster-lokasi-input-${rowId}`;
        const nextEl = document.getElementById(targetId);
        if (nextEl && !nextEl.readOnly) {
            event.preventDefault();
            nextEl.focus();
            nextEl.select();
        }
    } else if (event.key === 'Escape') {
        event.preventDefault();
        inputEl.value = inputEl.dataset.prev || '-';
        inputEl.classList.remove('!bg-red-50', '!text-red-700', '!ring-red-500');
        inputEl.blur();
    }
}

function handleRosterLokasiDirectKeydown(event, inputEl) {
    event.stopPropagation();
    const isCtrl = Boolean(event.ctrlKey || event.metaKey);
    const lowerKey = String(event.key || '').toLowerCase();
    const prevClean = String(inputEl.dataset.prev || '-').trim();
    const curClean = String(inputEl.value || '').trim();

    if (isCtrl && (lowerKey === 'y' || (lowerKey === 'z' && event.shiftKey)) && curClean === prevClean) {
        event.preventDefault();
        redoRosterGridChange();
        return;
    }
    if (isCtrl && lowerKey === 'z' && curClean === prevClean) {
        event.preventDefault();
        undoRosterGridChange();
        return;
    }

    const moveVertical = (delta) => {
        const allLokasiInputs = Array.from(document.querySelectorAll('#roster-table-body input[id^="roster-lokasi-input-"]'));
        const curIdx = allLokasiInputs.indexOf(inputEl);
        if (curIdx >= 0 && allLokasiInputs[curIdx + delta]) {
            const nextEl = allLokasiInputs[curIdx + delta];
            nextEl.focus();
            nextEl.select();
            return true;
        }
        return false;
    };

    if (event.key === 'Enter' || event.key === 'ArrowDown') {
        event.preventDefault();
        if (commitRosterLokasiDirectInput(inputEl)) {
            if (!moveVertical(1)) inputEl.blur();
        }
    } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        if (commitRosterLokasiDirectInput(inputEl)) {
            moveVertical(-1);
        }
    } else if (event.key === 'Tab') {
        if (!commitRosterLokasiDirectInput(inputEl)) {
            event.preventDefault();
            return;
        }
        const rowId = Number(inputEl.dataset.rowId);
        const nextEl = event.shiftKey
            ? document.getElementById(`roster-unit-input-${rowId}`)
            : document.querySelector(`#roster-table-body input.roster-grid-input[data-row-id="${rowId}"][data-day]`);
        if (nextEl && !nextEl.readOnly) {
            event.preventDefault();
            enterRosterCellTextEditMode(nextEl, true);
        }
    } else if (event.key === 'Escape') {
        event.preventDefault();
        inputEl.value = inputEl.dataset.prev || '-';
        inputEl.blur();
    }
}

function commitRosterLokasiDirectInput(inputEl) {
    if (!inputEl) return false;
    const rowId = Number(inputEl.dataset.rowId);
    const prevVal = String(inputEl.dataset.prev || '-').trim() || '-';
    const nextVal = String(inputEl.value || '').trim() || '-';
    const row = rosterState.find(r => Number(r.id) === rowId);
    if (!row) return false;
    if (!hasRosterRowEditAccess(row).allowed) {
        inputEl.value = prevVal;
        return false;
    }

    const oldLokasi = String(row.lokasi || '-').trim() || '-';
    inputEl.value = nextVal;
    inputEl.dataset.prev = nextVal;
    if (oldLokasi !== nextVal) {
        row.lokasi = nextVal;
        rosterUndoStack.push({
            kind: 'field',
            field: 'lokasi',
            rowId: row.id,
            nrp: row.nrp,
            nama: row.nama,
            before: oldLokasi,
            after: nextVal
        });
        if (rosterUndoStack.length > ROSTER_UNDO_MAX) rosterUndoStack.shift();
        rosterRedoStack.length = 0;
        updateRosterUndoButton();

        if (typeof pushRosterRowsToSupabase === 'function') pushRosterRowsToSupabase([row]);
        if (typeof recordRosterChangeLog === 'function') {
            recordRosterChangeLog({
                actionType: 'lokasi',
                targetNrp: row.nrp,
                targetNama: row.nama,
                summary: `Ubah Lokasi · ${row.nama}: ${oldLokasi} -> ${nextVal}`,
                details: { field: 'lokasi', before: oldLokasi, after: nextVal }
            });
        }
        if (typeof renderRosterPersonalCalendar === 'function') renderRosterPersonalCalendar();
        if (typeof renderRosterDailyView === 'function') renderRosterDailyView();
    }
    return true;
}

function commitRosterUnitDirectInput(inputEl) {
    if (!inputEl) return false;
    inputEl.classList.remove('!bg-red-50', '!text-red-700', '!ring-red-500');
    const rowId = Number(inputEl.dataset.rowId);
    const prevVal = String(inputEl.dataset.prev || '-').trim() || '-';
    const rawVal = String(inputEl.value || '').trim();
    const row = rosterState.find(r => Number(r.id) === rowId);
    if (!row) return false;
    if (!hasRosterRowEditAccess(row).allowed) {
        inputEl.value = prevVal;
        return false;
    }

    const check = validateMasterUnitCode(rawVal);
    if (!check.valid) {
        inputEl.value = prevVal;
        flashRosterCellRejected(inputEl.closest('td'));
        const validUnits = komisioningState.map(u => u.no_unit).join(', ');
        showToast(`Unit "${rawVal.toUpperCase()}" ditolak · tidak ada di Master Data Unit (${validUnits || '-'}).`, 'error');
        return false;
    }

    const oldUnit = String(row.unit || '-').trim() || '-';
    inputEl.value = check.canonical;
    inputEl.dataset.prev = check.canonical;
    if (normalizeUnitKey(oldUnit) !== normalizeUnitKey(check.canonical)) {
        row.unit = check.canonical;
        rosterUndoStack.push({
            kind: 'field',
            field: 'unit',
            rowId: row.id,
            nrp: row.nrp,
            nama: row.nama,
            before: oldUnit,
            after: check.canonical
        });
        if (rosterUndoStack.length > ROSTER_UNDO_MAX) rosterUndoStack.shift();
        rosterRedoStack.length = 0;
        updateRosterUndoButton();

        if (typeof pushRosterRowsToSupabase === 'function') pushRosterRowsToSupabase([row]);
        if (typeof recordRosterChangeLog === 'function') {
            recordRosterChangeLog({
                actionType: 'unit',
                targetNrp: row.nrp,
                targetNama: row.nama,
                summary: `Ubah Unit · ${row.nama}: ${oldUnit} -> ${check.canonical}`,
                details: { field: 'unit', before: oldUnit, after: check.canonical }
            });
        }
        renderRosterShiftSummaryFooter();
        renderRosterInfoPanel();
        if (typeof renderRosterPersonalCalendar === 'function') renderRosterPersonalCalendar();
        if (typeof renderRosterDailyView === 'function') renderRosterDailyView();
    }
    return true;
}

function handleRosterGridFocus(inputEl) {
    if (!inputEl || inputEl.readOnly) return;
    activeRosterGridInputEl = inputEl;
    const pos = { rowIdx: Number(inputEl.dataset.rowIdx), day: Number(inputEl.dataset.day) };
    const key = rosterCellKey(pos.rowIdx, pos.day);
    if (!rosterGridSelection.has(key)) {
        rosterGridSelection.clear();
        rosterGridSelection.add(key);
        rosterGridAnchor = pos;
        rosterGridCursor = pos;
        refreshRosterSelectionStyles();
    }
    if (rosterEditingInputEl !== inputEl) {
        try { inputEl.select(); } catch (_) { }
    }
}

function handleRosterGridInput(inputEl) {
    if (!inputEl) return;
    const val = String(inputEl.value || '').trim().toUpperCase();
    const isPrefixOk = isValidMasterRosterPrefix(val);
    inputEl.classList.toggle('!bg-red-50', !isPrefixOk);
    inputEl.classList.toggle('!text-red-700', !isPrefixOk);
    inputEl.classList.toggle('!ring-red-500', !isPrefixOk);
}

function updateRosterDayCellVisual(tdEl, inputEl, row, ymKey, dayNum, code) {
    const st = getRosterCodeCellStyle(code);
    const assign = typeof getRosterUnitAssignmentForDate === 'function' ? getRosterUnitAssignmentForDate(row, ymKey, dayNum) : null;
    const hasCustomUnit = Boolean(assign ? assign.isCustom : (typeof hasCustomRosterUnitForDate === 'function' && hasCustomRosterUnitForDate(row, ymKey, dayNum)));
    const unitOnDay = assign ? assign.unit : (hasCustomUnit ? getRosterUnitForDate(row, ymKey, dayNum) : '');
    const customLabel = assign?.source === 'code'
        ? `Settingan Khusus Kode ${code} → Unit ${unitOnDay}`
        : `Settingan Unit Tgl ${dayNum}: ${unitOnDay}`;
    const cellTitle = hasCustomUnit ? `${st.tooltip} • ${customLabel}` : st.tooltip;

    if (tdEl) {
        const keepClasses = [
            'roster-cell-selected', 'roster-cell-anchor', 'roster-cell-active', 'roster-cell-single',
            'roster-sel-top', 'roster-sel-bottom', 'roster-sel-left', 'roster-sel-right',
            'roster-cell-copied', 'roster-copy-top', 'roster-copy-bottom', 'roster-copy-left', 'roster-copy-right',
            'roster-cell-fill-preview'
        ].filter(c => tdEl.classList.contains(c));
        tdEl.className = `p-0 text-center whitespace-nowrap relative ${st.cellCls}${keepClasses.length ? ' ' + keepClasses.join(' ') : ''}`;
        let dot = tdEl.querySelector('[data-custom-unit-dot="1"]');
        if (hasCustomUnit) {
            if (!dot) {
                dot = document.createElement('span');
                dot.dataset.customUnitDot = '1';
                dot.className = 'pointer-events-none absolute top-0.5 right-0.5 w-1.5 h-1.5 rounded-full bg-indigo-500';
                tdEl.appendChild(dot);
            }
            dot.title = customLabel;
        } else if (dot) {
            dot.remove();
        }
    }
    if (inputEl) {
        inputEl.value = code;
        inputEl.dataset.prev = code;
        inputEl.title = cellTitle;
        inputEl.classList.remove('!bg-red-50', '!text-red-700', '!ring-red-500');
    }
}

function commitRosterGridInput(inputEl, keepFocusOnError = false) {
    if (!inputEl) return { ok: false };
    const rowId = Number(inputEl.dataset.rowId);
    const ymKey = inputEl.dataset.ymKey;
    const dayNum = Number(inputEl.dataset.day);
    const prevVal = String(inputEl.dataset.prev || '').trim().toUpperCase();
    const rawVal = String(inputEl.value || '').trim().toUpperCase();

    inputEl.classList.remove('!bg-red-50', '!text-red-700', '!ring-red-500');

    // Tidak ada perubahan -> tidak perlu proses ulang
    if (rawVal === prevVal) {
        inputEl.value = prevVal;
        return { ok: true, changed: false };
    }

    const row = rosterState.find(r => Number(r.id) === rowId);
    if (!row) return { ok: false };

    const check = validateMasterRosterCode(rawVal);
    if (!check.valid) {
        inputEl.value = prevVal;
        flashRosterCellRejected(inputEl.closest('td'));
        const validList = getValidMasterRosterCodesList().join(', ');
        showToast(`Kode "${rawVal}" ditolak · tidak terdaftar di Master Data Kode Roster (${validList}).`, 'error');
        if (keepFocusOnError) {
            setTimeout(() => { inputEl.focus(); inputEl.select(); }, 0);
        }
        return { ok: false, rejected: true };
    }

    applyRosterBatchChanges([{
        inputEl,
        rowId,
        ymKey,
        dayNum,
        newVal: check.normalized
    }], true);
    return { ok: true, changed: true, value: check.normalized };
}

function moveRosterGridFocus(currRowIdx, currDay, dRow, dDay, extendSelection = false) {
    const nextRow = currRowIdx + dRow;
    const nextDay = currDay + dDay;
    const target = getRosterGridInputByPos(nextRow, nextDay);
    if (!target) return false;

    exitRosterCellTextEditMode();

    if (extendSelection) {
        if (!rosterGridAnchor) rosterGridAnchor = { rowIdx: currRowIdx, day: currDay };
        rosterGridCursor = { rowIdx: nextRow, day: nextDay };
        setRosterSelectionRect(rosterGridAnchor, rosterGridCursor);
        target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        target.focus({ preventScroll: true });
        try { target.select(); } catch (_) { }
        return true;
    }

    rosterGridSelection.clear();
    rosterGridSelection.add(rosterCellKey(nextRow, nextDay));
    rosterGridAnchor = { rowIdx: nextRow, day: nextDay };
    rosterGridCursor = { rowIdx: nextRow, day: nextDay };
    refreshRosterSelectionStyles();
    target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    target.focus({ preventScroll: true });
    try { target.select(); } catch (_) { }
    return true;
}

function fillSelectedRosterCellsWithCode(rawCode, sourceInputEl = null) {
    const check = validateMasterRosterCode(rawCode);
    const selectedItems = getSelectedRosterInputsOrdered();
    if (!selectedItems.length && sourceInputEl) {
        selectedItems.push({
            rowIdx: Number(sourceInputEl.dataset.rowIdx),
            day: Number(sourceInputEl.dataset.day),
            inputEl: sourceInputEl
        });
    }
    if (!selectedItems.length) return { ok: false };

    if (!check.valid) {
        selectedItems.forEach(it => {
            it.inputEl.value = it.inputEl.dataset.prev || '';
            flashRosterCellRejected(it.inputEl.closest('td'));
        });
        const validList = getValidMasterRosterCodesList().join(', ');
        showToast(`Kode "${String(rawCode || '').trim().toUpperCase()}" ditolak · tidak terdaftar di Master Data Kode Roster (${validList}).`, 'error');
        return { ok: false, rejected: true };
    }

    const specs = selectedItems.map(it => ({
        inputEl: it.inputEl,
        rowId: Number(it.inputEl.dataset.rowId),
        ymKey: it.inputEl.dataset.ymKey,
        dayNum: Number(it.inputEl.dataset.day),
        newVal: check.normalized
    }));
    const changedCount = applyRosterBatchChanges(specs, true);
    showToast(`${selectedItems.length} sel terblok diisi kode "${check.normalized || '-'}" (${changedCount} berubah).`, 'success');
    return { ok: true, count: selectedItems.length, value: check.normalized };
}

function fillRosterSelectionDown() {
    const selectedItems = getSelectedRosterInputsOrdered();
    if (!selectedItems.length) return false;
    const selRows = Array.from(new Set(selectedItems.map(it => it.rowIdx))).sort((a, b) => a - b);
    const selDays = Array.from(new Set(selectedItems.map(it => it.day))).sort((a, b) => a - b);
    const specs = [];

    if (selRows.length === 1) {
        // 1 baris terpilih: salin dari baris tepat di atasnya (ala Excel Ctrl+D)
        const targetRow = selRows[0];
        if (targetRow <= 0) return false;
        selDays.forEach(d => {
            const srcInp = getRosterGridInputByPos(targetRow - 1, d);
            const dstInp = getRosterGridInputByPos(targetRow, d);
            if (!srcInp || !dstInp || dstInp.readOnly) return;
            const check = validateMasterRosterCode(srcInp.value);
            if (!check.valid) return;
            specs.push({
                inputEl: dstInp,
                rowId: Number(dstInp.dataset.rowId),
                ymKey: dstInp.dataset.ymKey,
                dayNum: d,
                newVal: check.normalized
            });
        });
    } else {
        // Banyak baris terpilih: salin baris paling atas ke seluruh baris di bawahnya
        const topRow = selRows[0];
        selDays.forEach(d => {
            const srcInp = getRosterGridInputByPos(topRow, d);
            if (!srcInp) return;
            const check = validateMasterRosterCode(srcInp.value);
            if (!check.valid) return;
            for (let i = 1; i < selRows.length; i++) {
                const dstInp = getRosterGridInputByPos(selRows[i], d);
                if (!dstInp || dstInp.readOnly) continue;
                specs.push({
                    inputEl: dstInp,
                    rowId: Number(dstInp.dataset.rowId),
                    ymKey: dstInp.dataset.ymKey,
                    dayNum: d,
                    newVal: check.normalized
                });
            }
        });
    }

    if (specs.length > 0) {
        applyRosterBatchChanges(specs, true);
        showToast(`Fill Down (Ctrl+D): ${specs.length} sel berhasil disalin ke bawah.`, 'success');
        return true;
    }
    return false;
}

function fillRosterSelectionRight() {
    const selectedItems = getSelectedRosterInputsOrdered();
    if (!selectedItems.length) return false;
    const selRows = Array.from(new Set(selectedItems.map(it => it.rowIdx))).sort((a, b) => a - b);
    const selDays = Array.from(new Set(selectedItems.map(it => it.day))).sort((a, b) => a - b);
    const specs = [];

    if (selDays.length === 1) {
        // 1 kolom terpilih: salin dari kolom tepat di kirinya (ala Excel Ctrl+R)
        const targetDay = selDays[0];
        if (targetDay <= 1) return false;
        selRows.forEach(r => {
            const srcInp = getRosterGridInputByPos(r, targetDay - 1);
            const dstInp = getRosterGridInputByPos(r, targetDay);
            if (!srcInp || !dstInp || dstInp.readOnly) return;
            const check = validateMasterRosterCode(srcInp.value);
            if (!check.valid) return;
            specs.push({
                inputEl: dstInp,
                rowId: Number(dstInp.dataset.rowId),
                ymKey: dstInp.dataset.ymKey,
                dayNum: targetDay,
                newVal: check.normalized
            });
        });
    } else {
        // Banyak kolom terpilih: salin kolom paling kiri ke seluruh kolom di kanannya
        const leftDay = selDays[0];
        selRows.forEach(r => {
            const srcInp = getRosterGridInputByPos(r, leftDay);
            if (!srcInp) return;
            const check = validateMasterRosterCode(srcInp.value);
            if (!check.valid) return;
            for (let i = 1; i < selDays.length; i++) {
                const dstInp = getRosterGridInputByPos(r, selDays[i]);
                if (!dstInp || dstInp.readOnly) continue;
                specs.push({
                    inputEl: dstInp,
                    rowId: Number(dstInp.dataset.rowId),
                    ymKey: dstInp.dataset.ymKey,
                    dayNum: selDays[i],
                    newVal: check.normalized
                });
            }
        });
    }

    if (specs.length > 0) {
        applyRosterBatchChanges(specs, true);
        showToast(`Fill Right (Ctrl+R): ${specs.length} sel berhasil disalin ke kanan.`, 'success');
        return true;
    }
    return false;
}

function handleRosterGridKeydown(event, inputEl) {
    if (inputEl?.readOnly) {
        const navKeys = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab', 'Escape', 'Shift', 'Control', 'Alt', 'Meta'];
        if (!navKeys.includes(event.key)) {
            event.preventDefault();
            const rowId = Number(inputEl.dataset.rowId);
            const row = rosterState.find(r => Number(r.id) === rowId);
            if (row) requireRosterEditAccess(null, row);
        }
        return;
    }
    const rowIdx = Number(inputEl.dataset.rowIdx);
    const dayNum = Number(inputEl.dataset.day);
    const isCtrl = Boolean(event.ctrlKey || event.metaKey);
    const lowerKey = String(event.key || '').toLowerCase();
    const isEditingText = rosterEditingInputEl === inputEl;

    // Ctrl + Shift + Z atau Ctrl + Y -> Redo massal / tunggal (ala Excel)
    if (isCtrl && (lowerKey === 'y' || (lowerKey === 'z' && event.shiftKey))) {
        event.preventDefault();
        exitRosterCellTextEditMode();
        redoRosterGridChange();
        return;
    }

    // Ctrl + Z -> Undo massal / tunggal
    if (isCtrl && lowerKey === 'z') {
        event.preventDefault();
        exitRosterCellTextEditMode();
        undoRosterGridChange();
        return;
    }

    // Ctrl + D -> Fill Down (ala Excel)
    if (isCtrl && lowerKey === 'd') {
        event.preventDefault();
        exitRosterCellTextEditMode();
        commitRosterGridInput(inputEl, false);
        fillRosterSelectionDown();
        return;
    }

    // Ctrl + R -> Fill Right (ala Excel)
    if (isCtrl && lowerKey === 'r') {
        event.preventDefault();
        exitRosterCellTextEditMode();
        commitRosterGridInput(inputEl, false);
        fillRosterSelectionRight();
        return;
    }

    // Ctrl + A -> Blok seluruh sel tanggal terlihat
    if (isCtrl && lowerKey === 'a' && !isEditingText) {
        event.preventDefault();
        const allInputs = getAllVisibleRosterDayInputs();
        rosterGridSelection.clear();
        allInputs.forEach(inp => rosterGridSelection.add(rosterCellKey(inp.dataset.rowIdx, inp.dataset.day)));
        if (allInputs.length) {
            rosterGridAnchor = { rowIdx: Number(allInputs[0].dataset.rowIdx), day: Number(allInputs[0].dataset.day) };
            const last = allInputs[allInputs.length - 1];
            rosterGridCursor = { rowIdx: Number(last.dataset.rowIdx), day: Number(last.dataset.day) };
        }
        refreshRosterSelectionStyles();
        showToast(`${rosterGridSelection.size} sel tanggal diblok (Ctrl+C / Ctrl+V / Del / Esc).`, 'info');
        return;
    }

    // F2 -> Masuk mode edit teks di dalam sel (ala Excel)
    if (event.key === 'F2') {
        event.preventDefault();
        enterRosterCellTextEditMode(inputEl, false);
        refreshRosterSelectionStyles();
        return;
    }

    // Ctrl + Enter -> Isi seluruh sel terblok dengan kode yang sedang diketik (ala Excel)
    if (isCtrl && event.key === 'Enter' && rosterGridSelection.size > 1) {
        event.preventDefault();
        exitRosterCellTextEditMode();
        fillSelectedRosterCellsWithCode(inputEl.value, inputEl);
        return;
    }

    // Delete / Backspace -> kosongkan seluruh sel terblok, atau kosongkan sel tunggal saat tidak sedang edit teks
    if (event.key === 'Delete' || event.key === 'Backspace') {
        if (rosterGridSelection.size > 1) {
            event.preventDefault();
            exitRosterCellTextEditMode();
            clearSelectedRosterCellsBtn();
            return;
        }
        if (!isEditingText) {
            event.preventDefault();
            applyRosterBatchChanges([{
                inputEl,
                rowId: Number(inputEl.dataset.rowId),
                ymKey: inputEl.dataset.ymKey,
                dayNum,
                newVal: ''
            }], true);
            inputEl.focus({ preventScroll: true });
            try { inputEl.select(); } catch (_) { }
            return;
        }
    }

    if (event.key === 'Escape') {
        event.preventDefault();
        inputEl.value = inputEl.dataset.prev || '';
        inputEl.classList.remove('!bg-red-50', '!text-red-700', '!ring-red-500');
        exitRosterCellTextEditMode();
        rosterCopiedCells.clear();
        if (rosterGridSelection.size > 1) {
            rosterGridAnchor = { rowIdx, day: dayNum };
            clearRosterGridSelection(true);
        } else {
            refreshRosterSelectionStyles();
        }
        try { inputEl.select(); } catch (_) { }
        return;
    }

    if (event.key === 'Enter') {
        event.preventDefault();
        exitRosterCellTextEditMode();
        const res = commitRosterGridInput(inputEl, true);
        if (res.ok) {
            const moved = moveRosterGridFocus(rowIdx, dayNum, event.shiftKey ? -1 : 1, 0, false);
            if (!moved) {
                try { inputEl.select(); } catch (_) { }
            }
        }
        return;
    }

    if (event.key === 'Tab') {
        exitRosterCellTextEditMode();
        const res = commitRosterGridInput(inputEl, true);
        if (!res.ok) {
            event.preventDefault();
            return;
        }
        const moved = moveRosterGridFocus(rowIdx, dayNum, 0, event.shiftKey ? -1 : 1, false);
        if (moved) event.preventDefault();
        return;
    }

    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        const res = commitRosterGridInput(inputEl, true);
        if (res.ok) {
            const base = event.shiftKey && rosterGridCursor ? rosterGridCursor : { rowIdx, day: dayNum };
            moveRosterGridFocus(base.rowIdx, base.day, event.key === 'ArrowDown' ? 1 : -1, 0, Boolean(event.shiftKey));
        }
        return;
    }

    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
        if (event.shiftKey) {
            event.preventDefault();
            const res = commitRosterGridInput(inputEl, true);
            if (res.ok) {
                const base = rosterGridCursor || { rowIdx, day: dayNum };
                moveRosterGridFocus(base.rowIdx, base.day, 0, event.key === 'ArrowRight' ? 1 : -1, true);
            }
            return;
        }
        if (!isEditingText || rosterGridSelection.size > 1) {
            event.preventDefault();
            const res = commitRosterGridInput(inputEl, true);
            if (res.ok) moveRosterGridFocus(rowIdx, dayNum, 0, event.key === 'ArrowRight' ? 1 : -1, false);
            return;
        }
        const valLen = (inputEl.value || '').length;
        const atEdge = event.key === 'ArrowRight'
            ? (inputEl.selectionStart === valLen && inputEl.selectionEnd === valLen)
            : (inputEl.selectionStart === 0 && inputEl.selectionEnd === 0);
        if (atEdge) {
            event.preventDefault();
            const res = commitRosterGridInput(inputEl, true);
            if (res.ok) moveRosterGridFocus(rowIdx, dayNum, 0, event.key === 'ArrowRight' ? 1 : -1, false);
        }
        return;
    }

    // Ketik langsung karakter cetak saat berada di mode navigasi sel -> langsung timpa nilai sel seperti Excel
    if (!isCtrl && !event.altKey && event.key && event.key.length === 1 && !isEditingText) {
        enterRosterCellTextEditMode(inputEl, true);
    }
}

function handleRosterGridBlur(inputEl) {
    if (rosterEditingInputEl === inputEl) {
        exitRosterCellTextEditMode();
    }
    commitRosterGridInput(inputEl, false);
}

function buildSelectedRosterTsv(fallbackInputEl = null) {
    const selectedItems = getSelectedRosterInputsOrdered();
    if (!selectedItems.length && fallbackInputEl) {
        selectedItems.push({
            rowIdx: Number(fallbackInputEl.dataset.rowIdx),
            day: Number(fallbackInputEl.dataset.day),
            inputEl: fallbackInputEl
        });
    }
    if (!selectedItems.length) return { count: 0, text: '', items: [] };

    const rMin = Math.min(...selectedItems.map(it => it.rowIdx));
    const rMax = Math.max(...selectedItems.map(it => it.rowIdx));
    const dMin = Math.min(...selectedItems.map(it => it.day));
    const dMax = Math.max(...selectedItems.map(it => it.day));
    const mapByKey = new Map(selectedItems.map(it => [rosterCellKey(it.rowIdx, it.day), String(it.inputEl.value || '').trim().toUpperCase()]));

    const tsvLines = [];
    for (let r = rMin; r <= rMax; r++) {
        const rowCols = [];
        for (let d = dMin; d <= dMax; d++) {
            const k = rosterCellKey(r, d);
            rowCols.push(mapByKey.has(k) ? mapByKey.get(k) : '');
        }
        tsvLines.push(rowCols.join('\t'));
    }
    return { count: selectedItems.length, text: tsvLines.join('\n'), items: selectedItems };
}

function markRosterCopiedCells(items) {
    rosterCopiedCells.clear();
    (items || []).forEach(it => {
        rosterCopiedCells.add(rosterCellKey(it.rowIdx, it.day));
    });
    refreshRosterSelectionStyles();
}

function handleRosterGridCopy(event, inputEl) {
    // Jika sedang edit teks di dalam sel dan sebagian teks diseleksi, biarkan browser menyalin teks tersebut
    if (rosterEditingInputEl === inputEl && inputEl) {
        const selLen = Math.abs((inputEl.selectionEnd || 0) - (inputEl.selectionStart || 0));
        if (selLen > 0 && selLen < String(inputEl.value || '').length) return;
    }
    const { count, text, items } = buildSelectedRosterTsv(inputEl);
    if (!count) return;
    rosterInternalClipboard = text;
    markRosterCopiedCells(items);

    if (event && event.clipboardData) {
        event.preventDefault();
        event.clipboardData.setData('text/plain', text);
    } else if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        navigator.clipboard.writeText(text).catch(() => { });
    }

    if (count > 1) {
        showToast(`${count} sel disalin · blok area tujuan lalu tekan Ctrl+V.`, 'info');
    }
}

function handleRosterGridCut(event, inputEl) {
    if (inputEl?.readOnly) {
        event.preventDefault();
        const row = rosterState.find(r => Number(r.id) === Number(inputEl.dataset.rowId));
        if (row) requireRosterEditAccess(null, row);
        return;
    }
    if (rosterEditingInputEl === inputEl && inputEl) {
        const selLen = Math.abs((inputEl.selectionEnd || 0) - (inputEl.selectionStart || 0));
        if (selLen > 0 && selLen < String(inputEl.value || '').length) return;
    }
    const { count, text, items } = buildSelectedRosterTsv(inputEl);
    if (!count) return;
    rosterInternalClipboard = text;
    rosterCopiedCells.clear();

    if (event && event.clipboardData) {
        event.preventDefault();
        event.clipboardData.setData('text/plain', text);
    } else if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        navigator.clipboard.writeText(text).catch(() => { });
    }

    const specs = items
        .filter(it => !it.inputEl.readOnly)
        .map(it => ({
            inputEl: it.inputEl,
            rowId: Number(it.inputEl.dataset.rowId),
            ymKey: it.inputEl.dataset.ymKey,
            dayNum: Number(it.inputEl.dataset.day),
            newVal: ''
        }));
    if (specs.length > 0) {
        applyRosterBatchChanges(specs, true);
        showToast(`${specs.length} sel dipotong (Cut) · blok tujuan lalu tekan Ctrl+V.`, 'info');
    }
}

function copySelectedRosterCellsBtn() {
    const { count, text, items } = buildSelectedRosterTsv(activeRosterGridInputEl);
    if (!count) {
        showToast('Blok sel terlebih dahulu untuk menyalin.', 'info');
        return;
    }
    rosterInternalClipboard = text;
    markRosterCopiedCells(items);
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        navigator.clipboard.writeText(text).catch(() => { });
    }
    showToast(`${count} sel terblok disalin · blok tujuan lalu tekan Tempel / Ctrl+V.`, 'success');
}

function clearSelectedRosterCellsBtn() {
    const selectedItems = getSelectedRosterInputsOrdered();
    if (!selectedItems.length) return;
    const specs = selectedItems
        .filter(it => !it.inputEl.readOnly)
        .map(it => ({
            inputEl: it.inputEl,
            rowId: Number(it.inputEl.dataset.rowId),
            ymKey: it.inputEl.dataset.ymKey,
            dayNum: Number(it.inputEl.dataset.day),
            newVal: ''
        }));
    if (!specs.length) return;
    const performClear = () => {
        applyRosterBatchChanges(specs, true);
        showToast(`${specs.length} sel terblok dikosongkan. Tekan Undo / Ctrl+Z untuk membatalkan.`, 'info');
    };
    if (typeof openConfirmDeleteModal === 'function') {
        openConfirmDeleteModal({
            title: 'Kosongkan Sel Roster?',
            message: `Apakah Anda yakin ingin mengosongkan <strong>${specs.length} sel</strong> roster yang sedang dipilih?`,
            confirmText: 'Ya, Kosongkan',
            confirmIcon: 'fa-eraser',
            onConfirm: performClear
        });
    } else if (window.confirm(`Kosongkan ${specs.length} sel roster yang sedang dipilih?`)) {
        performClear();
    }
}

function pasteToSelectedRosterCellsBtn() {
    const targetInput = activeRosterGridInputEl || getSelectedRosterInputsOrdered()[0]?.inputEl;
    if (!targetInput) {
        showToast('Blok sel tujuan terlebih dahulu sebelum menempel.', 'info');
        return;
    }
    const applyFallback = () => {
        if (rosterInternalClipboard) {
            processRosterGridPasteText(rosterInternalClipboard, targetInput);
        } else {
            showToast('Clipboard kosong. Tekan Salin (Ctrl+C) terlebih dahulu atau tekan Ctrl+V langsung.', 'info');
        }
    };
    if (navigator.clipboard && typeof navigator.clipboard.readText === 'function') {
        navigator.clipboard.readText()
            .then(txt => {
                if (txt && txt.trim()) processRosterGridPasteText(txt, targetInput);
                else applyFallback();
            })
            .catch(applyFallback);
    } else {
        applyFallback();
    }
}

function handleRosterGridPaste(event, startInputEl) {
    if (startInputEl?.readOnly) {
        event.preventDefault();
        const row = rosterState.find(r => Number(r.id) === Number(startInputEl.dataset.rowId));
        if (row) requireRosterEditAccess(null, row);
        return;
    }
    const pasted = event.clipboardData?.getData('text') || rosterInternalClipboard || '';
    if (!pasted) return;
    event.preventDefault();
    exitRosterCellTextEditMode();
    processRosterGridPasteText(pasted, startInputEl);
}

/**
 * Mesin Paste 2D Cerdas ala Excel / Google Sheets:
 * - Copy 1 sel -> blok banyak sel/kolom/baris -> semua sel terisi sama.
 * - Copy 1 baris (1 x C) -> blok beberapa baris atau beberapa kolom -> di-paste / di-tile ke seluruh baris & kolom terblok.
 * - Copy 1 kolom (R x 1) -> blok beberapa kolom (atau blok header tanggal / kotak R x K) -> seluruh kolom terblok langsung sama.
 * - Copy blok 2D (R x C) -> tempel 1:1 dari sel awal, atau tile 2D bila area yang diblok lebih besar dari ukuran sumber.
 */
function processRosterGridPasteText(pasted, startInputEl) {
    if (!pasted || !startInputEl) return;

    const cleaned = String(pasted).replace(/\r\n/g, '\n').replace(/\r/g, '\n').replace(/\n$/, '');
    const rowsText = cleaned.split('\n');
    const matrix = rowsText.map(line => line.split('\t'));
    const clipRows = matrix.length;
    const clipCols = Math.max(1, ...matrix.map(r => r.length));
    const isSingleValue = clipRows === 1 && clipCols === 1;

    const selectedItems = getSelectedRosterInputsOrdered();

    // KASUS 1: Paste 1 nilai ke 1 atau BANYAK sel yang sedang diblok
    if (isSingleValue) {
        const rawVal = matrix[0][0];
        if (selectedItems.length > 1) {
            fillSelectedRosterCellsWithCode(rawVal, startInputEl);
            return;
        }
        const check = validateMasterRosterCode(rawVal);
        if (!check.valid) {
            startInputEl.value = startInputEl.dataset.prev || '';
            flashRosterCellRejected(startInputEl.closest('td'));
            const validList = getValidMasterRosterCodesList().join(', ');
            showToast(`Paste ditolak: kode "${String(rawVal || '').trim().toUpperCase()}" tidak terdaftar di Master Data Kode Roster (${validList}).`, 'error');
            return;
        }
        applyRosterBatchChanges([{
            inputEl: startInputEl,
            rowId: Number(startInputEl.dataset.rowId),
            ymKey: startInputEl.dataset.ymKey,
            dayNum: Number(startInputEl.dataset.day),
            newVal: check.normalized
        }], true);
        return;
    }

    // KASUS 2: Paste multi-sel (1 baris, 1 kolom, atau blok 2D) ala Excel / Google Sheets
    const selRows = selectedItems.length > 0
        ? Array.from(new Set(selectedItems.map(it => it.rowIdx))).sort((a, b) => a - b)
        : [Number(startInputEl.dataset.rowIdx)];
    const selDays = selectedItems.length > 0
        ? Array.from(new Set(selectedItems.map(it => it.day))).sort((a, b) => a - b)
        : [Number(startInputEl.dataset.day)];

    const originRowIdx = selRows[0];
    const originDay = selDays[0];
    const hasMultiSelection = selectedItems.length > 1;

    const targetCells = []; // Array<{ rowIdx, day, rawVal }>

    if (!hasMultiSelection) {
        // Hanya 1 sel tujuan -> tempel penuh clipRows x clipCols mulai dari sel aktif
        for (let rOff = 0; rOff < clipRows; rOff++) {
            const line = matrix[rOff] || [];
            for (let cOff = 0; cOff < clipCols; cOff++) {
                targetCells.push({
                    rowIdx: originRowIdx + rOff,
                    day: originDay + cOff,
                    rawVal: line[cOff] !== undefined ? line[cOff] : ''
                });
            }
        }
    } else if (clipRows === 1 && clipCols > 1) {
        // Copy 1 baris (1 x C):
        if (selDays.length === 1) {
            // User memblok beberapa baris pada 1 kolom awal -> tempel penuh C kolom ke setiap baris terblok
            selRows.forEach(r => {
                for (let cOff = 0; cOff < clipCols; cOff++) {
                    targetCells.push({
                        rowIdx: r,
                        day: originDay + cOff,
                        rawVal: matrix[0][cOff] !== undefined ? matrix[0][cOff] : ''
                    });
                }
            });
        } else {
            // User memblok beberapa kolom (1 baris atau banyak baris) -> isi / tile seluruh kolom & baris terblok
            selRows.forEach(r => {
                selDays.forEach((d, cIdx) => {
                    const val = matrix[0][cIdx % clipCols];
                    targetCells.push({ rowIdx: r, day: d, rawVal: val !== undefined ? val : '' });
                });
            });
        }
    } else if (clipRows > 1 && clipCols === 1) {
        // Copy 1 kolom (R x 1):
        if (selRows.length === 1) {
            // User memblok beberapa kolom pada 1 baris awal -> tempel penuh R baris ke setiap kolom terblok
            selDays.forEach(d => {
                for (let rOff = 0; rOff < clipRows; rOff++) {
                    targetCells.push({
                        rowIdx: originRowIdx + rOff,
                        day: d,
                        rawVal: matrix[rOff]?.[0] !== undefined ? matrix[rOff][0] : ''
                    });
                }
            });
        } else {
            // User memblok banyak baris x banyak kolom (mis. blok beberapa kolom header) -> seluruh kolom langsung sama
            selRows.forEach((r, rIdx) => {
                const val = matrix[rIdx % clipRows]?.[0];
                selDays.forEach(d => {
                    targetCells.push({ rowIdx: r, day: d, rawVal: val !== undefined ? val : '' });
                });
            });
        }
    } else {
        // Copy blok 2D (R x C):
        if (selRows.length >= clipRows && selDays.length >= clipCols) {
            // Area blok >= clipboard -> tile 2D ke seluruh area terblok (ala Google Sheets / Excel)
            selRows.forEach((r, rIdx) => {
                const srcRow = matrix[rIdx % clipRows] || [];
                selDays.forEach((d, cIdx) => {
                    const val = srcRow[cIdx % clipCols];
                    targetCells.push({ rowIdx: r, day: d, rawVal: val !== undefined ? val : '' });
                });
            });
        } else {
            // Area blok lebih kecil -> tempel penuh clipRows x clipCols dari sudut kiri atas
            for (let rOff = 0; rOff < clipRows; rOff++) {
                const line = matrix[rOff] || [];
                for (let cOff = 0; cOff < clipCols; cOff++) {
                    targetCells.push({
                        rowIdx: originRowIdx + rOff,
                        day: originDay + cOff,
                        rawVal: line[cOff] !== undefined ? line[cOff] : ''
                    });
                }
            }
        }
    }

    const validSpecs = [];
    const rejectedCodes = [];
    const pastedPositions = [];

    targetCells.forEach(tc => {
        const targetInput = getRosterGridInputByPos(tc.rowIdx, tc.day);
        if (!targetInput) return;
        pastedPositions.push({ rowIdx: tc.rowIdx, day: tc.day });
        if (targetInput.readOnly) return;
        const check = validateMasterRosterCode(tc.rawVal);
        if (!check.valid) {
            rejectedCodes.push(String(tc.rawVal || '').trim().toUpperCase());
            flashRosterCellRejected(targetInput.closest('td'));
            return;
        }
        validSpecs.push({
            inputEl: targetInput,
            rowId: Number(targetInput.dataset.rowId),
            ymKey: targetInput.dataset.ymKey,
            dayNum: Number(targetInput.dataset.day),
            newVal: check.normalized
        });
    });

    if (validSpecs.length > 0) {
        applyRosterBatchChanges(validSpecs, true);
        // Bingkai seluruh area hasil paste persis Excel / Google Sheets
        if (pastedPositions.length > 0) {
            const pRMin = Math.min(...pastedPositions.map(p => p.rowIdx));
            const pRMax = Math.max(...pastedPositions.map(p => p.rowIdx));
            const pDMin = Math.min(...pastedPositions.map(p => p.day));
            const pDMax = Math.max(...pastedPositions.map(p => p.day));
            rosterGridAnchor = { rowIdx: pRMin, day: pDMin };
            rosterGridCursor = { rowIdx: pRMax, day: pDMax };
            setRosterSelectionRect(rosterGridAnchor, rosterGridCursor);
            const focusEl = getRosterGridInputByPos(pRMin, pDMin);
            if (focusEl) {
                activeRosterGridInputEl = focusEl;
                focusEl.focus({ preventScroll: true });
                try { focusEl.select(); } catch (_) { }
            }
        }
    }

    if (rejectedCodes.length > 0) {
        const uniqRej = Array.from(new Set(rejectedCodes)).slice(0, 5).join(', ');
        showToast(`Paste selesai: ${validSpecs.length} sel disimpan, ${rejectedCodes.length} kode ditolak (${uniqRej}) karena tidak ada di Master Data.`, 'error');
    } else if (validSpecs.length > 0) {
        showToast(`${validSpecs.length} sel jadwal berhasil ditempel sesuai Master Data Kode Roster.`, 'success');
    }
}

// =========================================================================
// DOCUMENT-LEVEL SPREADSHEET SHORTCUTS & OUTSIDE CLICK HANDLER
// Memastikan Ctrl+C, Ctrl+X, Ctrl+V, Ctrl+Z, Ctrl+Y, Ctrl+D, Ctrl+R, Delete
// selalu bekerja pada blok sel Roster meskipun fokus sempat bergeser keluar input
// =========================================================================
function isRosterGridShortcutContext() {
    if (rosterGridSelection.size === 0) return false;
    const rosterView = document.getElementById('view-roster');
    if (!rosterView || rosterView.classList.contains('hidden')) return false;
    const ae = document.activeElement;
    if (ae && ae.matches && ae.matches('input.roster-grid-input[data-day]')) return false; // sudah ditangani handler input
    if (ae && ae.closest && ae.closest('input, textarea, select, [contenteditable="true"]')) return false;
    return true;
}

document.addEventListener('copy', (event) => {
    if (!isRosterGridShortcutContext()) return;
    handleRosterGridCopy(event, activeRosterGridInputEl || getSelectedRosterInputsOrdered()[0]?.inputEl);
});

document.addEventListener('cut', (event) => {
    if (!isRosterGridShortcutContext()) return;
    handleRosterGridCut(event, activeRosterGridInputEl || getSelectedRosterInputsOrdered()[0]?.inputEl);
});

document.addEventListener('paste', (event) => {
    if (!isRosterGridShortcutContext()) return;
    const targetInput = activeRosterGridInputEl || getSelectedRosterInputsOrdered()[0]?.inputEl;
    if (targetInput) handleRosterGridPaste(event, targetInput);
});

document.addEventListener('keydown', (event) => {
    const isCtrl = Boolean(event.ctrlKey || event.metaKey);
    const lowerKey = String(event.key || '').toLowerCase();

    // Izinkan Ctrl+Z / Ctrl+Y di view Roster ALL meskipun tidak ada sel tanggal yang terblok (mis. setelah tukar NAMA, edit UNIT/LOKASI)
    if (!isRosterGridShortcutContext()) {
        if (!isCtrl || (lowerKey !== 'z' && lowerKey !== 'y')) return;
        const rosterView = document.getElementById('view-roster');
        const rosterAllView = document.getElementById('roster-view-all');
        if (!rosterView || rosterView.classList.contains('hidden') || !rosterAllView || rosterAllView.classList.contains('hidden')) return;
        if (document.querySelector('div[id^="modal-"]:not(.hidden)')) return;
        const ae = document.activeElement;
        if (ae && ae.closest && ae.closest('input, textarea, select, [contenteditable="true"]')) return;
        if (lowerKey === 'y' || (lowerKey === 'z' && event.shiftKey)) {
            if (rosterRedoStack.length > 0) {
                event.preventDefault();
                redoRosterGridChange();
            }
        } else if (rosterUndoStack.length > 0) {
            event.preventDefault();
            undoRosterGridChange();
        }
        return;
    }

    if (isCtrl && (lowerKey === 'y' || (lowerKey === 'z' && event.shiftKey))) {
        event.preventDefault();
        redoRosterGridChange();
        return;
    }
    if (isCtrl && lowerKey === 'z') {
        event.preventDefault();
        undoRosterGridChange();
        return;
    }
    if (isCtrl && lowerKey === 'd') {
        event.preventDefault();
        fillRosterSelectionDown();
        return;
    }
    if (isCtrl && lowerKey === 'r') {
        event.preventDefault();
        fillRosterSelectionRight();
        return;
    }
    if (event.key === 'Delete' || event.key === 'Backspace') {
        event.preventDefault();
        clearSelectedRosterCellsBtn();
        return;
    }
    if (event.key === 'Escape') {
        event.preventDefault();
        rosterCopiedCells.clear();
        clearRosterGridSelection(false);
    }
});

document.addEventListener('mousedown', (event) => {
    if (rosterGridSelection.size === 0 && rosterCopiedCells.size === 0) return;
    const t = event.target;
    if (!t || typeof t.closest !== 'function') return;
    if (t.closest('#table-roster, #roster-selection-status, #btn-roster-undo, #roster-legend-wrap')) return;
    rosterCopiedCells.clear();
    clearRosterGridSelection(false);
});

function applyQuickMasterCodeToActiveCell(code) {
    if (rosterGridSelection.size > 1) {
        fillSelectedRosterCellsWithCode(code, activeRosterGridInputEl);
        return;
    }
    if (!activeRosterGridInputEl || !document.body.contains(activeRosterGridInputEl)) {
        showToast('Klik atau blok sel tanggal di tabel Roster terlebih dahulu, lalu ketik/paste atau pilih kode.', 'info');
        return;
    }
    const target = activeRosterGridInputEl;
    target.value = String(code || '').toUpperCase();
    const res = commitRosterGridInput(target, true);
    if (res.ok) {
        const moved = moveRosterGridFocus(Number(target.dataset.rowIdx), Number(target.dataset.day), 0, 1, false);
        if (!moved) target.select();
    }
}

function openRosterDayCellEdit(rowId, ymKey, dayNum) {
    const input = document.getElementById(`roster-day-input-${rowId}-${dayNum}`);
    if (input) { input.focus(); input.select(); }
}

function handleRosterDayKeydown(event, rowId, ymKey, dayNum) {
    const input = document.getElementById(`roster-day-input-${rowId}-${dayNum}`);
    if (input) handleRosterGridKeydown(event, input);
}

function commitRosterDayEdit(rowId, ymKey, dayNum) {
    const input = document.getElementById(`roster-day-input-${rowId}-${dayNum}`);
    if (input) commitRosterGridInput(input, false);
}

function openAddRosterRowModal() {
    if (!requireRosterEditAccess(activeRosterSubMenu, null, () => openAddRosterRowModal())) return;
    const mpSel = document.getElementById('roster-add-mp');
    const unitSel = document.getElementById('roster-add-unit');
    if (mpSel) {
        const preferred = manpowerState.filter(mp => matchesRosterSubMenu(mp.jabatan, activeRosterSubMenu));
        const others = manpowerState.filter(mp => !matchesRosterSubMenu(mp.jabatan, activeRosterSubMenu));
        const ordered = [...preferred, ...others];
        mpSel.innerHTML = ordered.map(mp =>
            `<option value="${Number(mp.id)}">${escapeHtml(mp.nama)} (${escapeHtml(mp.nrp)}) · ${escapeHtml(mp.jabatan)}</option>`
        ).join('');
    }
    if (unitSel) {
        unitSel.innerHTML = [
            '<option value="-">- (Tanpa Unit)</option>',
            '<option value="SPARE">SPARE · MP Cadangan / Standby</option>'
        ].concat(
            komisioningState.map(u => `<option value="${escapeHtml(u.no_unit)}">${escapeHtml(u.no_unit)} · ${escapeHtml(u.model_tipe)}</option>`)
        ).join('');
    }
    const lokasiEl = document.getElementById('roster-add-lokasi');
    if (lokasiEl) lokasiEl.value = '';
    const offEl = document.getElementById('roster-add-off-day');
    if (offEl) offEl.value = 'Senin 1';

    const modal = document.getElementById('modal-roster-add-row');
    if (modal) { modal.classList.remove('hidden'); modal.classList.add('flex'); }
}

function closeAddRosterRowModal() {
    const modal = document.getElementById('modal-roster-add-row');
    if (modal) { modal.classList.add('hidden'); modal.classList.remove('flex'); }
}

function handleAddRosterRowSubmit(event) {
    event.preventDefault();
    const mpId = Number(document.getElementById('roster-add-mp')?.value);
    const unitVal = document.getElementById('roster-add-unit')?.value || '-';
    const lokasiVal = String(document.getElementById('roster-add-lokasi')?.value || '').trim() || '-';
    const offDayVal = document.getElementById('roster-add-off-day')?.value || 'Senin 1';
    const mp = manpowerState.find(m => Number(m.id) === mpId);
    if (!mp) return;
    const targetScope = activeRosterSubMenu !== 'all' ? activeRosterSubMenu : getRosterSubMenuKeyForJabatan(mp.jabatan);
    if (!hasRosterEditAccess(targetScope).allowed) {
        closeAddRosterRowModal();
        requireRosterEditAccess(targetScope);
        return;
    }

    const { monthIdx, year, ymKey } = getRosterActiveMonthYear();
    const parsedOff = parseRosterOffDay(offDayVal);
    const normalizedOff = parsedOff ? parsedOff.value : 'Senin 1';
    const monthSched = generateMonthlyRosterFromOffDay(year, monthIdx, normalizedOff);

    const existing = rosterState.find(r => String(r.nrp) === String(mp.nrp));
    const offLabel = typeof formatRosterOffDayLabel === 'function' ? formatRosterOffDayLabel(normalizedOff) : normalizedOff;
    if (existing) {
        existing.unit = unitVal;
        existing.lokasi = lokasiVal !== '-' ? lokasiVal : (existing.lokasi || '-');
        existing.jabatan = mp.jabatan;
        existing.offDay = normalizedOff;
        if (!existing.scheduleByMonth) existing.scheduleByMonth = {};
        existing.scheduleByMonth[ymKey] = monthSched;
        showToast(`Jadwal ${MONTH_NAMES_ID[monthIdx]} ${year} untuk ${mp.nama} diperbarui (OFF: ${offLabel}, 6 DWS + 7 NWS).`, 'success');
    } else {
        const nextId = rosterState.reduce((m, r) => Math.max(m, Number(r.id) || 0), 0) + 1;
        rosterState.push({
            id: nextId,
            nrp: mp.nrp,
            nama: typeof stripLegacyTiaSuffix === 'function' ? stripLegacyTiaSuffix(mp.nama) : mp.nama,
            jabatan: mp.jabatan,
            unit: unitVal,
            lokasi: lokasiVal,
            offDay: normalizedOff,
            scheduleByMonth: { [ymKey]: monthSched }
        });
        showToast(`${mp.nama} (${mp.nrp}) ditambahkan ke Roster SE (OFF: ${offLabel}, otomatis 6 DWS + 7 NWS).`, 'success');
    }

    if (typeof pushRosterRowsToSupabase === 'function') {
        const savedRow = rosterState.find(r => String(r.nrp) === String(mp.nrp));
        if (savedRow) pushRosterRowsToSupabase([savedRow]);
    }

    closeAddRosterRowModal();
    renderRosterTable();
    if (typeof renderRosterPersonalCalendar === 'function') renderRosterPersonalCalendar();
    if (typeof renderRosterDailyView === 'function') renderRosterDailyView();
    renderManpowerTable();
}

function removePersonFromRosterById(rowId) {
    const person = rosterState.find(r => Number(r.id) === Number(rowId));
    if (!person) return;
    const { monthIdx, year, ymKey } = getRosterActiveMonthYear();
    const periodLabel = `${MONTH_NAMES_ID[monthIdx] || ''} ${year}`.trim();
    const otherMonthsCount = (typeof getRosterRowMonthKeys === 'function')
        ? getRosterRowMonthKeys(person).filter(k => k !== ymKey).length
        : 0;
    const extraNote = otherMonthsCount > 0
        ? ` Data roster bulan lainnya (${otherMonthsCount} bulan) <strong>tetap aman</strong> dan tidak ikut terhapus.`
        : ' Karena belum ada jadwal di bulan lain, nama yang bersangkutan akan ditandai <strong class="text-red-600">(out)</strong> di Data Manpower.';

    openConfirmDeleteModal({
        title: `Hapus dari Roster ${periodLabel}`,
        message: `Apakah Anda yakin ingin menghapus <strong>${escapeHtml(person.nama)}</strong> (NRP: ${escapeHtml(person.nrp)}) dari Roster bulan <strong>${escapeHtml(periodLabel)}</strong>?${extraNote}`,
        confirmText: 'Ya, Hapus Bulan Ini',
        onConfirm: () => {
            if (typeof deleteRosterRowsForMonth === 'function') {
                deleteRosterRowsForMonth([rowId], ymKey);
            } else {
                rosterState = rosterState.filter(r => Number(r.id) !== Number(rowId));
            }
            renderRosterTable();
            renderManpowerTable();
            if (typeof renderRosterPersonalCalendar === 'function') renderRosterPersonalCalendar();
            if (typeof renderRosterDailyView === 'function') renderRosterDailyView();
            showToast(`${person.nama} dihapus dari Roster ${periodLabel}.`, 'info');
        }
    });
}

function downloadRosterExcelTemplate() {
    if (typeof XLSX === 'undefined') {
        showToast('Library Excel (SheetJS) belum termuat.', 'error');
        return;
    }
    const { monthIdx, year, daysInMonth } = getRosterActiveMonthYear();
    const subLabel = ROSTER_SUBMENU_CONFIG[activeRosterSubMenu]?.label || 'Semua';
    const row1 = ['NO', 'NRP', 'NAMA', 'JABATAN', 'UNIT', 'LOKASI', 'OFF'];
    const row2 = ['', '', '', '', '', '', ''];
    for (let d = 1; d <= daysInMonth; d++) {
        row1.push(d);
        row2.push(DAYS_SHORT_ID[new Date(year, monthIdx, d).getDay()]);
    }

    const ws = XLSX.utils.aoa_to_sheet([row1, row2]);
    ws['!cols'] = [
        { wch: 5 }, { wch: 12 }, { wch: 24 }, { wch: 20 }, { wch: 12 }, { wch: 16 }, { wch: 11 },
        ...Array.from({ length: daysInMonth }, () => ({ wch: 7 }))
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Template Roster');
    const safeSub = subLabel.replace(/[^a-zA-Z0-9]+/g, '_');
    XLSX.writeFile(wb, `Template_Roster_${safeSub}_${MONTH_NAMES_ID[monthIdx]}_${year}.xlsx`);
    showToast(`Template Roster (${MONTH_NAMES_ID[monthIdx]} ${year}, ${daysInMonth} hari) berhasil diunduh.`, 'success');
}

function downloadRosterAllExcel() {
    if (typeof XLSX === 'undefined') {
        showToast('Library Excel (SheetJS) belum termuat.', 'error');
        return;
    }

    const { monthIdx, year, ymKey, daysInMonth } = getRosterActiveMonthYear();
    const subLabel = ROSTER_SUBMENU_CONFIG[activeRosterSubMenu]?.label || 'Semua';

    if (!_rosterCustomOrderBootApplied && Array.isArray(rosterState) && rosterState.length > 1) {
        _rosterCustomOrderBootApplied = true;
        applySavedRosterCustomOrder(rosterState);
    }

    let rows = getFilteredRosterRows();
    if (rosterSortState.column && rosterSortState.direction !== 'none') {
        const col = rosterSortState.column;
        const dir = rosterSortState.direction === 'asc' ? 1 : -1;
        rows = [...rows].sort((a, b) => {
            if (col === 'off') {
                const idxA = ROSTER_OFF_DAY_OPTIONS.findIndex(o => o.value === (a.offDay || ''));
                const idxB = ROSTER_OFF_DAY_OPTIONS.findIndex(o => o.value === (b.offDay || ''));
                const vA = idxA >= 0 ? idxA : 999;
                const vB = idxB >= 0 ? idxB : 999;
                return (vA - vB) * dir;
            }
            return String(a[col] || '').toLowerCase().localeCompare(String(b[col] || ''), 'id') * dir;
        });
    }

    if (!rows.length) {
        showToast(`Belum ada data Roster ${subLabel} untuk diunduh.`, 'info');
        return;
    }

    const row1 = ['NO', 'NRP', 'NAMA', 'JABATAN', 'UNIT', 'LOKASI', 'OFF'];
    const row2 = ['', '', '', '', '', '', ''];
    for (let d = 1; d <= daysInMonth; d++) {
        row1.push(d);
        row2.push(DAYS_SHORT_ID[new Date(year, monthIdx, d).getDay()]);
    }

    const shift1Counts = new Array(daysInMonth + 1).fill(0);
    const shift2Counts = new Array(daysInMonth + 1).fill(0);

    const dataRows = rows.map((r, idx) => {
        const sched = r.scheduleByMonth?.[ymKey] || {};
        const offRaw = r.offDay || detectOffDayFromSchedule(year, monthIdx, sched, daysInMonth) || '-';
        const offDisplay = typeof formatRosterOffDayShort === 'function' ? formatRosterOffDayShort(offRaw) : offRaw;
        const cleanExportNama = typeof stripLegacyTiaSuffix === 'function' ? stripLegacyTiaSuffix(r.nama) : String(r.nama || '');
        const line = [
            idx + 1,
            String(r.nrp || ''),
            cleanExportNama.toUpperCase(),
            String(r.jabatan || '-'),
            String(r.unit || '-').toUpperCase(),
            String(r.lokasi || '-'),
            String(offDisplay || '-').toUpperCase()
        ];
        for (let d = 1; d <= daysInMonth; d++) {
            const code = String(sched[d] || '').trim().toUpperCase();
            line.push(code);
            const shiftNum = getRosterCodeShiftNumber(code);
            if (shiftNum === 1) shift1Counts[d]++;
            else if (shiftNum === 2) shift2Counts[d]++;
        }
        return line;
    });

    const summaryShift1 = ['SHIFT 1', '', '', 'Siang (DWS)', '', '', ''];
    const summaryShift2 = ['SHIFT 2', '', '', 'Malam (NWS)', '', '', ''];
    for (let d = 1; d <= daysInMonth; d++) {
        summaryShift1.push(shift1Counts[d]);
        summaryShift2.push(shift2Counts[d]);
    }

    const aoa = [row1, row2, ...dataRows, summaryShift1, summaryShift2];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    const totalCols = 7 + daysInMonth;
    const totalRows = aoa.length;
    const s1RowIdx = 2 + dataRows.length;
    const s2RowIdx = s1RowIdx + 1;

    const thinBorder = {
        top: { style: 'thin', color: { rgb: '000000' } },
        bottom: { style: 'thin', color: { rgb: '000000' } },
        left: { style: 'thin', color: { rgb: '000000' } },
        right: { style: 'thin', color: { rgb: '000000' } }
    };
    const footerTopBorder = {
        top: { style: 'medium', color: { rgb: '000000' } },
        bottom: { style: 'thin', color: { rgb: '000000' } },
        left: { style: 'thin', color: { rgb: '000000' } },
        right: { style: 'thin', color: { rgb: '000000' } }
    };

    const ensureCellStyle = (rIdx, cIdx, styleObj) => {
        const ref = XLSX.utils.encode_cell({ r: rIdx, c: cIdx });
        if (!ws[ref]) ws[ref] = { t: 's', v: '' };
        ws[ref].s = styleObj;
    };

    // 1. Styling Header (Baris 0 & 1)
    for (let c = 0; c < totalCols; c++) {
        const isDayCol = c >= 7;
        const dNum = c - 6;
        const dow = isDayCol ? new Date(year, monthIdx, dNum).getDay() : -1;
        const isWeekend = dow === 0 || dow === 6;
        const hdrFill = isWeekend ? 'FEE2E2' : 'E5E7EB';
        const hdrFont = isWeekend ? 'B91C1C' : '111827';
        const hdrStyle = {
            font: { name: 'Calibri', sz: 10, bold: true, color: { rgb: hdrFont } },
            fill: { patternType: 'solid', fgColor: { rgb: hdrFill } },
            alignment: { horizontal: 'center', vertical: 'center', wrapText: false },
            border: thinBorder
        };
        ensureCellStyle(0, c, hdrStyle);
        ensureCellStyle(1, c, hdrStyle);
    }

    // 2. Styling Baris Data Personil (pekat & border tipis hitam seperti referensi Excel)
    for (let i = 0; i < dataRows.length; i++) {
        const rIdx = 2 + i;
        for (let c = 0; c < totalCols; c++) {
            if (c < 7) {
                const isLeft = (c === 2 || c === 3 || c === 5);
                ensureCellStyle(rIdx, c, {
                    font: { name: 'Calibri', sz: 10, bold: true, color: { rgb: '000000' } },
                    fill: { patternType: 'solid', fgColor: { rgb: 'FFFFFF' } },
                    alignment: { horizontal: isLeft ? 'left' : 'center', vertical: 'center' },
                    border: thinBorder
                });
            } else {
                const code = String(dataRows[i][c] || '').trim().toUpperCase();
                const pal = getRosterCodePalette(code);
                ensureCellStyle(rIdx, c, {
                    font: { name: 'Calibri', sz: 10, bold: pal.bold, color: { rgb: pal.fontHex } },
                    fill: { patternType: 'solid', fgColor: { rgb: pal.fillHex } },
                    alignment: { horizontal: 'center', vertical: 'center' },
                    border: thinBorder
                });
            }
        }
    }

    // 3. Styling Footer Ringkasan SHIFT 1 (Putih) & SHIFT 2 (Hijau Foto 1 #006740)
    for (let c = 0; c < totalCols; c++) {
        ensureCellStyle(s1RowIdx, c, {
            font: { name: 'Calibri', sz: 10, bold: true, color: { rgb: '000000' } },
            fill: { patternType: 'solid', fgColor: { rgb: 'FFFFFF' } },
            alignment: { horizontal: c === 0 ? 'left' : 'center', vertical: 'center' },
            border: footerTopBorder
        });
        ensureCellStyle(s2RowIdx, c, {
            font: { name: 'Calibri', sz: 10, bold: true, color: { rgb: 'FFFFFF' } },
            fill: { patternType: 'solid', fgColor: { rgb: ROSTER_SHIFT2_HEX } },
            alignment: { horizontal: c === 0 ? 'left' : 'center', vertical: 'center' },
            border: thinBorder
        });
    }

    // Merge vertikal kolom A-G di header & merge label SHIFT 1 / SHIFT 2 di footer
    ws['!merges'] = [
        { s: { r: 0, c: 0 }, e: { r: 1, c: 0 } },
        { s: { r: 0, c: 1 }, e: { r: 1, c: 1 } },
        { s: { r: 0, c: 2 }, e: { r: 1, c: 2 } },
        { s: { r: 0, c: 3 }, e: { r: 1, c: 3 } },
        { s: { r: 0, c: 4 }, e: { r: 1, c: 4 } },
        { s: { r: 0, c: 5 }, e: { r: 1, c: 5 } },
        { s: { r: 0, c: 6 }, e: { r: 1, c: 6 } },
        { s: { r: s1RowIdx, c: 0 }, e: { r: s1RowIdx, c: 2 } },
        { s: { r: s1RowIdx, c: 3 }, e: { r: s1RowIdx, c: 6 } },
        { s: { r: s2RowIdx, c: 0 }, e: { r: s2RowIdx, c: 2 } },
        { s: { r: s2RowIdx, c: 3 }, e: { r: s2RowIdx, c: 6 } }
    ];

    ws['!cols'] = [
        { wch: 5 }, { wch: 12 }, { wch: 24 }, { wch: 20 }, { wch: 11 }, { wch: 16 }, { wch: 10 },
        ...Array.from({ length: daysInMonth }, () => ({ wch: 6.5 }))
    ];
    ws['!rows'] = Array.from({ length: totalRows }, (_, idx) => ({ hpt: idx < 2 ? 20 : 19 }));

    const wb = XLSX.utils.book_new();
    const safeSheetName = `Roster ${MONTH_NAMES_ID[monthIdx]} ${year}`.slice(0, 31);
    XLSX.utils.book_append_sheet(wb, ws, safeSheetName);
    const safeSub = subLabel.replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_+|_+$/g, '');
    XLSX.writeFile(wb, `Roster_ALL_${safeSub}_${MONTH_NAMES_ID[monthIdx]}_${year}.xlsx`);
    showToast(`Berhasil mengunduh Roster ${subLabel} berwarna (${rows.length} personil • ${MONTH_NAMES_ID[monthIdx]} ${year}).`, 'success');
}

let pendingRosterExcelUpload = null;

function resetRosterUploadModalState() {
    pendingRosterExcelUpload = null;
    const fileInput = document.getElementById('roster-excel-file');
    const nameEl = document.getElementById('roster-excel-filename');
    const summaryEl = document.getElementById('roster-excel-summary');
    const wrapEl = document.getElementById('roster-upload-review-wrap');
    const statsEl = document.getElementById('roster-upload-stats');
    const warnEl = document.getElementById('roster-upload-warnings');
    const prevEl = document.getElementById('roster-upload-preview');
    const metaEl = document.getElementById('roster-upload-preview-meta');
    const hintEl = document.getElementById('roster-upload-footer-hint');
    const btn = document.getElementById('btn-apply-roster-upload');
    const modeSel = document.getElementById('roster-upload-save-mode');
    if (fileInput) fileInput.value = '';
    if (nameEl) nameEl.textContent = 'Pilih file Excel (.xlsx, .xls, .csv)';
    if (summaryEl) { summaryEl.classList.add('hidden'); summaryEl.textContent = ''; }
    if (wrapEl) wrapEl.classList.add('hidden');
    if (statsEl) statsEl.innerHTML = '';
    if (warnEl) { warnEl.classList.add('hidden'); warnEl.innerHTML = ''; }
    if (prevEl) prevEl.innerHTML = '';
    if (metaEl) metaEl.textContent = '';
    if (hintEl) hintEl.textContent = 'Belum ada file dipilih.';
    if (btn) btn.disabled = true;
    if (modeSel) modeSel.value = 'overwrite';
}

function renderRosterUploadPreview() {
    const staged = pendingRosterExcelUpload;
    const wrapEl = document.getElementById('roster-upload-review-wrap');
    const statsEl = document.getElementById('roster-upload-stats');
    const warnEl = document.getElementById('roster-upload-warnings');
    const prevEl = document.getElementById('roster-upload-preview');
    const metaEl = document.getElementById('roster-upload-preview-meta');
    const hintEl = document.getElementById('roster-upload-footer-hint');
    const btn = document.getElementById('btn-apply-roster-upload');
    if (!staged || !Array.isArray(staged.parsedRows) || !staged.parsedRows.length) {
        if (wrapEl) wrapEl.classList.add('hidden');
        if (btn) btn.disabled = true;
        return;
    }

    const saveMode = document.getElementById('roster-upload-save-mode')?.value || 'overwrite';
    const rows = staged.parsedRows;
    const activeYmKey = staged.ymKey;
    const inActiveMonthRows = rosterState.filter(r =>
        typeof isRosterRowInMonth === 'function' ? isRosterRowInMonth(r, activeYmKey) : true
    );
    let estNew = 0;
    let estUpdate = 0;
    let estSkip = 0;
    let estRemove = 0;

    if (saveMode === 'replace_all') {
        estNew = rows.length;
        estRemove = inActiveMonthRows.length;
    } else {
        rows.forEach(item => {
            const existing = rosterState.find(r =>
                (item.nrp !== '-' && String(r.nrp).trim().toLowerCase() === item.nrp.toLowerCase()) ||
                (item.nama !== '-' && String(r.nama).trim().toLowerCase() === item.nama.toLowerCase())
            );
            const existsInThisMonth = existing
                ? (typeof isRosterRowInMonth === 'function' ? isRosterRowInMonth(existing, activeYmKey) : true)
                : false;
            if (existsInThisMonth) {
                if (saveMode === 'append') estSkip++;
                else estUpdate++;
            } else {
                estNew++;
            }
        });
    }

    // Deteksi kode roster di Excel yang belum terdaftar di Master Kode Roster
    const unknownCodes = new Set();
    rows.forEach(item => {
        Object.values(item.monthSched || {}).forEach(code => {
            const c = String(code || '').trim().toUpperCase();
            if (!c || c === '-') return;
            if (typeof validateMasterRosterCode === 'function' && !validateMasterRosterCode(c).valid) {
                unknownCodes.add(c);
            }
        });
    });

    if (wrapEl) wrapEl.classList.remove('hidden');
    const summaryEl = document.getElementById('roster-excel-summary');
    if (summaryEl) {
        const periodTxt = `${MONTH_NAMES_ID[staged.monthIdx] || ''} ${staged.year}`.trim();
        summaryEl.textContent = `${rows.length} personil terbaca • ${periodTxt} (${staged.dayColCount} kolom tgl)`;
        summaryEl.classList.remove('hidden');
    }
    if (statsEl) {
        const periodTxt = `${MONTH_NAMES_ID[staged.monthIdx] || ''} ${staged.year}`;
        const fourthCard = saveMode === 'replace_all'
            ? `<div class="p-2.5 rounded-xl bg-red-50 border border-red-200 text-center"><p class="text-xs font-extrabold font-mono text-red-700">${estRemove}</p><p class="text-[9px] font-semibold text-red-600 mt-0.5">Data Bulan Ini Diganti</p></div>`
            : (saveMode === 'append'
                ? `<div class="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-center"><p class="text-xs font-extrabold font-mono text-amber-700">${estSkip}</p><p class="text-[9px] font-semibold text-amber-700 mt-0.5">Dilewati (Sudah Ada)</p></div>`
                : `<div class="p-2.5 rounded-xl bg-sky-50 border border-sky-200 text-center"><p class="text-xs font-extrabold font-mono text-sky-700">${estUpdate}</p><p class="text-[9px] font-semibold text-sky-700 mt-0.5">Diperbarui</p></div>`);
        statsEl.innerHTML = `
            <div class="p-2.5 rounded-xl bg-teal-50 border border-teal-200 text-center">
                <p class="text-xs font-extrabold font-mono text-teal-700">${rows.length}</p>
                <p class="text-[9px] font-semibold text-teal-700 mt-0.5">Total Personil</p>
            </div>
            <div class="p-2.5 rounded-xl bg-gray-50 border border-gray-200 text-center">
                <p class="text-[11px] font-extrabold text-gray-800 truncate">${escapeHtml(periodTxt)}</p>
                <p class="text-[9px] font-semibold text-gray-500 mt-0.5">${staged.dayColCount} Kolom Tgl</p>
            </div>
            <div class="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-center">
                <p class="text-xs font-extrabold font-mono text-emerald-700">${estNew}</p>
                <p class="text-[9px] font-semibold text-emerald-700 mt-0.5">${saveMode === 'replace_all' ? 'Masuk Bulan Ini' : 'Personil Baru'}</p>
            </div>
            ${fourthCard}
        `;
    }

    if (warnEl) {
        if (unknownCodes.size > 0) {
            const listTxt = Array.from(unknownCodes).slice(0, 10).join(', ');
            warnEl.innerHTML = `<i class="fa-solid fa-triangle-exclamation mr-1 text-amber-600"></i><strong>Info Kode Khusus:</strong> Ditemukan ${unknownCodes.size} kode belum terdaftar di Master Data Kode Roster (<strong>${escapeHtml(listTxt)}${unknownCodes.size > 10 ? ', ...' : ''}</strong>). Data tetap bisa diimport, lalu daftarkan kode tsb di <em>Master Data → Kode Roster</em> agar prioritas unitnya terbaca di Roster Daily.`;
            warnEl.classList.remove('hidden');
        } else {
            warnEl.classList.add('hidden');
            warnEl.innerHTML = '';
        }
    }

    if (metaEl) {
        metaEl.textContent = `Menampilkan ${Math.min(rows.length, 15)} dari ${rows.length} personil`;
    }

    if (prevEl) {
        const sample = rows.slice(0, 15);
        prevEl.innerHTML = `
            <table class="w-full text-left border-collapse text-[10px] min-w-[560px]">
                <thead class="bg-gray-50 border-b border-gray-200 text-[9px] font-bold uppercase text-gray-600 sticky top-0">
                    <tr>
                        <th class="py-1.5 px-2 text-center w-8">No</th>
                        <th class="py-1.5 px-2">NRP</th>
                        <th class="py-1.5 px-2">Nama</th>
                        <th class="py-1.5 px-2">Jabatan</th>
                        <th class="py-1.5 px-2">Unit</th>
                        <th class="py-1.5 px-2">Lokasi</th>
                        <th class="py-1.5 px-2 text-center">OFF</th>
                        <th class="py-1.5 px-2 text-center">Jadwal</th>
                    </tr>
                </thead>
                <tbody class="divide-y divide-gray-100">
                    ${sample.map((item, idx) => {
            const filledDays = Object.keys(item.monthSched || {}).length;
            const offDisp = typeof formatRosterOffDayShort === 'function' ? formatRosterOffDayShort(item.offDay || '-') : (item.offDay || '-');
            return `
                            <tr class="hover:bg-teal-50/30">
                                <td class="py-1.5 px-2 text-center font-mono text-gray-400">${idx + 1}</td>
                                <td class="py-1.5 px-2 font-mono text-teal-700 whitespace-nowrap">${escapeHtml(item.nrp)}</td>
                                <td class="py-1.5 px-2 font-semibold text-gray-800 whitespace-nowrap">${escapeHtml(item.nama)}</td>
                                <td class="py-1.5 px-2 text-gray-600 whitespace-nowrap">${escapeHtml(item.jabatan || '-')}</td>
                                <td class="py-1.5 px-2 font-mono text-gray-700 whitespace-nowrap">${escapeHtml(item.unit || '-')}</td>
                                <td class="py-1.5 px-2 text-gray-600 whitespace-nowrap">${escapeHtml(item.lokasi || '-')}</td>
                                <td class="py-1.5 px-2 text-center font-semibold text-red-600 whitespace-nowrap">${escapeHtml(offDisp)}</td>
                                <td class="py-1.5 px-2 text-center font-mono text-gray-600 whitespace-nowrap">${filledDays}/${staged.daysInMonth} hr</td>
                            </tr>
                        `;
        }).join('')}
                </tbody>
            </table>
            ${rows.length > 15 ? `<p class="px-3 py-1.5 bg-gray-50 border-t border-gray-100 text-[9.5px] text-gray-500 text-center">+ ${rows.length - 15} personil lainnya siap diimport...</p>` : ''}
        `;
    }

    if (hintEl) {
        const periodTxt = `${MONTH_NAMES_ID[staged.monthIdx] || ''} ${staged.year}`.trim();
        hintEl.textContent = saveMode === 'replace_all'
            ? `Mengganti data bulan ${periodTxt} dengan ${rows.length} personil (data bulan lain tetap aman).`
            : `Siap mengimport ${rows.length} personil ke bulan ${periodTxt} (bulan lain tetap aman).`;
    }
    if (btn) btn.disabled = false;
}

function handleRosterExcelUpload(event) {
    const file = event.target?.files?.[0];
    if (!file) return;
    if (!hasRosterEditAccess(activeRosterSubMenu).allowed) {
        event.target.value = '';
        closeRosterUploadModal();
        requireRosterEditAccess(activeRosterSubMenu);
        return;
    }
    if (typeof XLSX === 'undefined') {
        showToast('Library Excel (SheetJS) belum termuat.', 'error');
        return;
    }

    const nameEl = document.getElementById('roster-excel-filename');
    if (nameEl) nameEl.textContent = file.name;

    const { monthIdx, year, ymKey, daysInMonth } = getRosterActiveMonthYear();
    const defaultJabatan = ROSTER_SUBMENU_CONFIG[activeRosterSubMenu]?.defaultJabatan || 'Operator Crane';

    const reader = new FileReader();
    reader.onload = function (e) {
        try {
            const data = new Uint8Array(e.target.result);
            const wb = XLSX.read(data, { type: 'array' });
            const ws = wb.Sheets[wb.SheetNames[0]];
            const aoa = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });

            let headerRowIdx = aoa.findIndex(r =>
                Array.isArray(r) && r.some(c => /^(nrp|nik|nama|name)$/i.test(String(c || '').trim()))
            );
            if (headerRowIdx === -1) headerRowIdx = 0;

            const headerRow = (aoa[headerRowIdx] || []).map(c => String(c || '').trim());
            const findCol = (aliases) => headerRow.findIndex(h =>
                aliases.some(a => h.toLowerCase() === a.toLowerCase())
            );

            const nrpCol = findCol(['NRP', 'NIK']);
            const namaCol = findCol(['NAMA', 'NAMA MANPOWER', 'NAME']);
            const jabatanCol = findCol(['JABATAN', 'ROLE', 'POSITION', 'POSISI']);
            const unitCol = findCol(['UNIT', 'NO UNIT']);
            const lokasiCol = findCol(['LOKASI', 'LOCATION', 'AREA', 'CLUSTER', 'PIT', 'SITE', 'PENEMPATAN']);
            const offCol = findCol(['OFF', 'HARI OFF', 'OFF DAY']);

            const dayCols = {};
            headerRow.forEach((h, idx) => {
                const m = h.match(/^(\d{1,2})$/);
                if (m) {
                    const dNum = parseInt(m[1], 10);
                    if (dNum >= 1 && dNum <= 31) dayCols[dNum] = idx;
                }
            });

            const parsedRows = [];
            for (let rIdx = headerRowIdx + 1; rIdx < aoa.length; rIdx++) {
                const row = aoa[rIdx];
                if (!Array.isArray(row)) continue;
                const nrp = nrpCol >= 0 ? String(row[nrpCol] || '').trim() : '';
                const rawNama = namaCol >= 0 ? String(row[namaCol] || '').trim() : '';
                const nama = typeof stripLegacyTiaSuffix === 'function' ? stripLegacyTiaSuffix(rawNama) : rawNama;

                if (!nrp && !nama) continue;
                if (/^shift\s*[12]$/i.test(nama) || /^shift\s*[12]$/i.test(nrp)) continue;

                const matchedMp = manpowerState.find(m =>
                    (nrp && String(m.nrp).trim().toLowerCase() === nrp.toLowerCase()) ||
                    (nama && (typeof stripLegacyTiaSuffix === 'function' ? stripLegacyTiaSuffix(m.nama) : String(m.nama).trim()).toLowerCase() === nama.toLowerCase())
                );

                let monthSched = {};
                Object.entries(dayCols).forEach(([dKey, cIdx]) => {
                    const val = String(row[cIdx] || '').trim().toUpperCase();
                    if (val && val !== '-') monthSched[Number(dKey)] = val;
                });

                const rawOff = offCol >= 0 ? String(row[offCol] || '').trim() : '';
                const parsedOff = parseRosterOffDay(rawOff);
                let offDay = parsedOff ? parsedOff.value : '';

                // Bila kolom tanggal di Excel kosong namun kolom OFF (mis. Senin 1 / Senin 2) diisi,
                // otomatis buatkan jadwal 6 DWS + 7 NWS + OFF untuk bulan aktif.
                if (Object.keys(monthSched).length === 0 && offDay) {
                    monthSched = generateMonthlyRosterFromOffDay(year, monthIdx, offDay);
                } else if (!offDay) {
                    offDay = detectOffDayFromSchedule(year, monthIdx, monthSched, daysInMonth);
                }

                const excelJabatan = jabatanCol >= 0 ? String(row[jabatanCol] || '').trim() : '';
                const excelLokasi = lokasiCol >= 0 ? String(row[lokasiCol] || '').trim() : '';

                const cleanExcelNama = typeof stripLegacyTiaSuffix === 'function'
                    ? stripLegacyTiaSuffix(nama || matchedMp?.nama || '-') || '-'
                    : (nama || matchedMp?.nama || '-');
                parsedRows.push({
                    nrp: nrp || matchedMp?.nrp || '-',
                    nama: cleanExcelNama,
                    jabatan: (excelJabatan && excelJabatan !== '-' ? excelJabatan : '') || matchedMp?.jabatan || defaultJabatan,
                    unit: unitCol >= 0 ? (String(row[unitCol] || '').trim().toUpperCase() || '-') : '-',
                    lokasi: (excelLokasi && excelLokasi !== '-') ? excelLokasi : '-',
                    offDay: offDay || '-',
                    monthSched
                });
            }

            if (!parsedRows.length) {
                resetRosterUploadModalState();
                const hintEl = document.getElementById('roster-upload-footer-hint');
                if (hintEl) hintEl.textContent = 'File kosong atau header NRP / NAMA tidak ditemukan.';
                showToast('File Roster kosong atau header NRP/NAMA tidak ditemukan.', 'error');
                return;
            }

            pendingRosterExcelUpload = {
                fileName: file.name,
                monthIdx,
                year,
                ymKey,
                daysInMonth,
                dayColCount: Object.keys(dayCols).length,
                parsedRows
            };
            renderRosterUploadPreview();
        } catch (err) {
            console.error('Gagal membaca Excel Roster:', err);
            resetRosterUploadModalState();
            showToast('File Excel Roster tidak dapat dibaca.', 'error');
        } finally {
            event.target.value = '';
        }
    };
    reader.readAsArrayBuffer(file);
}

async function applyPendingRosterExcelUpload() {
    const staged = pendingRosterExcelUpload;
    if (!staged || !Array.isArray(staged.parsedRows) || !staged.parsedRows.length) return;
    if (!hasRosterEditAccess(activeRosterSubMenu).allowed) {
        closeRosterUploadModal();
        requireRosterEditAccess(activeRosterSubMenu);
        return;
    }

    const saveMode = document.getElementById('roster-upload-save-mode')?.value || 'overwrite';
    const { ymKey, daysInMonth, parsedRows } = staged;

    const task = async () => {
        let added = 0;
        let updated = 0;
        let skipped = 0;
        let nextId = rosterState.reduce((m, r) => Math.max(m, Number(r.id) || 0), 0) + 1;
        const touchedSet = new Set();
        let removedNrps = [];

        const isSameRosterUploadPerson = (r, item) => {
            const rNrp = String(r.nrp || '').trim().toLowerCase();
            const iNrp = String(item.nrp || '').trim().toLowerCase();
            const rHasNrp = Boolean(rNrp && rNrp !== '-');
            const iHasNrp = Boolean(iNrp && iNrp !== '-');
            if (rHasNrp && iHasNrp) return rNrp === iNrp;
            const rNama = (typeof stripLegacyTiaSuffix === 'function' ? stripLegacyTiaSuffix(r.nama) : String(r.nama || '')).trim().toLowerCase();
            const iNama = String(item.nama || '').trim().toLowerCase();
            return Boolean(iNama && iNama !== '-' && rNama && rNama === iNama);
        };

        if (saveMode === 'replace_all') {
            // Hapus hanya jadwal pada bulan aktif (ymKey) & hanya untuk baris di sub-menu aktif yang dapat diedit
            rosterState.forEach(r => {
                if (typeof isRowInActiveRosterSubMenu === 'function' && !isRowInActiveRosterSubMenu(r, activeRosterSubMenu)) return;
                if (typeof hasRosterRowEditAccess === 'function' && !hasRosterRowEditAccess(r).allowed) return;
                const wasInMonth = typeof isRosterRowInMonth === 'function' ? isRosterRowInMonth(r, ymKey) : true;
                if (wasInMonth) {
                    updated++;
                    touchedSet.add(r);
                }
                if (r.scheduleByMonth && Object.prototype.hasOwnProperty.call(r.scheduleByMonth, ymKey)) {
                    delete r.scheduleByMonth[ymKey];
                }
                if (r.unitByMonth && Object.prototype.hasOwnProperty.call(r.unitByMonth, ymKey)) {
                    delete r.unitByMonth[ymKey];
                }
            });

            parsedRows.forEach(item => {
                const existing = rosterState.find(r => isSameRosterUploadPerson(r, item));
                if (existing) {
                    existing.nama = item.nama;
                    existing.jabatan = item.jabatan;
                    if (item.unit && item.unit !== '-') existing.unit = item.unit;
                    if (item.lokasi && item.lokasi !== '-') existing.lokasi = item.lokasi;
                    if (item.offDay && item.offDay !== '-') existing.offDay = item.offDay;
                    if (!existing.scheduleByMonth) existing.scheduleByMonth = {};
                    existing.scheduleByMonth[ymKey] = item.monthSched;
                    touchedSet.add(existing);
                } else {
                    const newRow = {
                        id: nextId++,
                        nrp: item.nrp,
                        nama: item.nama,
                        jabatan: item.jabatan,
                        unit: item.unit,
                        lokasi: item.lokasi || '-',
                        offDay: item.offDay,
                        scheduleByMonth: { [ymKey]: item.monthSched }
                    };
                    rosterState.push(newRow);
                    touchedSet.add(newRow);
                }
                added++;
            });

            // Pangkas baris yang sudah tidak memiliki jadwal di bulan mana pun
            const keptRoster = [];
            const orphanNrps = [];
            rosterState.forEach(r => {
                const remKeys = typeof getRosterRowMonthKeys === 'function'
                    ? getRosterRowMonthKeys(r)
                    : Object.keys(r.scheduleByMonth || {});
                if (remKeys.length > 0) {
                    keptRoster.push(r);
                } else {
                    touchedSet.delete(r);
                    const cleanNrp = String(r.nrp || '').trim();
                    if (cleanNrp && cleanNrp !== '-') orphanNrps.push(cleanNrp);
                }
            });
            rosterState = keptRoster;
            const survivingNrpSet = new Set(rosterState.map(r => String(r.nrp || '').trim().toLowerCase()));
            removedNrps = orphanNrps.filter(n => !survivingNrpSet.has(n.toLowerCase()));
        } else {
            parsedRows.forEach(item => {
                const existing = rosterState.find(r => isSameRosterUploadPerson(r, item));
                const existsInThisMonth = existing
                    ? (typeof isRosterRowInMonth === 'function' ? isRosterRowInMonth(existing, ymKey) : true)
                    : false;
                if (existing) {
                    if (existsInThisMonth && saveMode === 'append') {
                        skipped++;
                    } else {
                        existing.nama = item.nama;
                        existing.jabatan = item.jabatan;
                        if (item.unit && item.unit !== '-') existing.unit = item.unit;
                        if (item.lokasi && item.lokasi !== '-') existing.lokasi = item.lokasi;
                        if (item.offDay && item.offDay !== '-') existing.offDay = item.offDay;
                        if (!existing.scheduleByMonth) existing.scheduleByMonth = {};
                        existing.scheduleByMonth[ymKey] = item.monthSched;
                        touchedSet.add(existing);
                        if (existsInThisMonth) updated++;
                        else added++;
                    }
                } else {
                    const newRow = {
                        id: nextId++,
                        nrp: item.nrp,
                        nama: item.nama,
                        jabatan: item.jabatan,
                        unit: item.unit,
                        lokasi: item.lokasi || '-',
                        offDay: item.offDay,
                        scheduleByMonth: { [ymKey]: item.monthSched }
                    };
                    rosterState.push(newRow);
                    touchedSet.add(newRow);
                    added++;
                }
            });
        }

        if (removedNrps.length > 0 && typeof deleteRosterRowsFromSupabase === 'function') {
            await deleteRosterRowsFromSupabase(removedNrps).catch(() => { });
        }
        const rowsToPush = Array.from(touchedSet);
        if (rowsToPush.length > 0 && typeof pushRosterRowsToSupabase === 'function') {
            const ok = await pushRosterRowsToSupabase(rowsToPush);
            if (ok === null && typeof isSupabaseConfigured === 'function' && isSupabaseConfigured()) {
                alert('Peringatan: Data Roster SE gagal tersimpan ke Supabase. Periksa koneksi internet Anda lalu coba upload ulang.');
            }
        }
        if (typeof schedulePersistLocalCache === 'function') schedulePersistLocalCache();
        renderRosterTable();
        if (typeof renderRosterPersonalCalendar === 'function') renderRosterPersonalCalendar();
        if (typeof renderRosterDailyView === 'function') renderRosterDailyView();
        renderManpowerTable();
        if (typeof finishUploadProgressVisual === 'function') {
            await finishUploadProgressVisual('Roster berhasil tersimpan!');
        }
        closeRosterUploadModal();
        showToast(formatUploadResultToast(`Roster SE (${daysInMonth} hari)`, { added, updated, skipped }, saveMode), 'success');
    };

    if (typeof runWithUploadButtonLoading === 'function') {
        await runWithUploadButtonLoading('btn-apply-roster-upload', task, 'Menyimpan ke Supabase...');
    } else {
        await task();
    }
}

function openRosterUploadModal() {
    if (!requireRosterEditAccess(activeRosterSubMenu, null, () => openRosterUploadModal())) return;
    resetRosterUploadModalState();
    const modal = document.getElementById('modal-roster-upload');
    if (modal) {
        modal.classList.remove('hidden');
        modal.classList.add('flex');
    }
}

function closeRosterUploadModal() {
    resetRosterUploadModalState();
    const modal = document.getElementById('modal-roster-upload');
    if (modal) {
        modal.classList.add('hidden');
        modal.classList.remove('flex');
    }
}

function toggleGenericTableSort(tableId, colIndex, type = 'text') {
    const table = document.getElementById(tableId);
    const tbody = table?.querySelector('tbody');
    if (!tbody) return;

    const rows = Array.from(tbody.querySelectorAll('tr'));
    if (rows.length <= 1) return;

    if (!genericTableSortState[tableId]) {
        rows.forEach((tr, idx) => tr.dataset.origOrder = String(idx));
        genericTableSortState[tableId] = { colIndex: null, direction: 'none' };
    }

    const st = genericTableSortState[tableId];
    if (st.colIndex !== colIndex) {
        st.colIndex = colIndex;
        st.direction = 'desc';
    } else if (st.direction === 'desc') {
        st.direction = 'asc';
    } else {
        st.colIndex = null;
        st.direction = 'none';
    }

    table.querySelectorAll('[data-gen-sort-icon]').forEach(icon => {
        const key = icon.getAttribute('data-gen-sort-icon');
        icon.className = 'fa-solid text-[9px] transition-colors';
        if (st.colIndex !== null && key === `${tableId}:${st.colIndex}`) {
            icon.classList.add(st.direction === 'desc' ? 'fa-sort-down' : 'fa-sort-up', 'text-teal-600');
        } else {
            icon.classList.add('fa-sort', 'text-gray-300');
        }
    });

    if (st.direction === 'none' || st.colIndex === null) {
        rows.sort((a, b) => Number(a.dataset.origOrder || 0) - Number(b.dataset.origOrder || 0));
    } else {
        const dir = st.direction === 'asc' ? 1 : -1;
        rows.sort((a, b) => {
            const txtA = (a.children[colIndex]?.textContent || '').trim();
            const txtB = (b.children[colIndex]?.textContent || '').trim();
            if (type === 'number') {
                const nA = parseFloat(txtA.replace(/[^0-9.\-]/g, '')) || 0;
                const nB = parseFloat(txtB.replace(/[^0-9.\-]/g, '')) || 0;
                return (nA - nB) * dir;
            }
            return txtA.toLowerCase().localeCompare(txtB.toLowerCase(), 'id') * dir;
        });
    }

    rows.forEach(tr => tbody.appendChild(tr));
}

/* =====================================================================
 * 8. MODAL KONFIRMASI HAPUS DATA (REUSABLE)
 * ===================================================================== */
function openConfirmDeleteModal({ title, message, confirmText, confirmIcon, danger = true, onConfirm }) {
    pendingConfirmDeleteAction = typeof onConfirm === 'function' ? onConfirm : null;
    const isDanger = danger !== false;
    const rowEl = document.getElementById('confirm-delete-row');
    const iconWrapEl = document.getElementById('confirm-delete-icon-wrap');
    const leadIconEl = document.getElementById('confirm-delete-lead-icon');
    const titleEl = document.getElementById('confirm-delete-title');
    const msgEl = document.getElementById('confirm-delete-message');
    const btnOkEl = document.getElementById('btn-confirm-delete-ok');
    const btnIconEl = document.getElementById('btn-confirm-delete-icon');
    const btnTextEl = document.getElementById('btn-confirm-delete-text');

    if (titleEl) titleEl.textContent = title || 'Konfirmasi Hapus Data';
    const hasMessage = message === undefined ? true : Boolean(String(message || '').trim());
    if (msgEl) {
        if (hasMessage) {
            msgEl.innerHTML = message === undefined ? 'Apakah Anda yakin ingin menghapus data ini?' : message;
            msgEl.classList.remove('hidden');
        } else {
            msgEl.innerHTML = '';
            msgEl.classList.add('hidden');
        }
    }
    if (rowEl) {
        rowEl.classList.toggle('items-center', !hasMessage);
        rowEl.classList.toggle('items-start', hasMessage);
    }
    if (iconWrapEl) {
        iconWrapEl.className = isDanger
            ? 'w-10 h-10 rounded-xl bg-red-50 text-red-600 flex items-center justify-center shrink-0'
            : 'w-10 h-10 rounded-xl bg-teal-50 text-teal-600 flex items-center justify-center shrink-0';
    }
    if (leadIconEl) {
        leadIconEl.className = isDanger
            ? 'fa-solid fa-triangle-exclamation text-base'
            : 'fa-solid fa-circle-question text-base';
    }
    if (btnOkEl) {
        btnOkEl.className = isDanger
            ? 'px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold shadow-sm shadow-red-600/25 transition-colors inline-flex items-center gap-1.5'
            : 'px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold shadow-sm shadow-teal-600/25 transition-colors inline-flex items-center gap-1.5';
    }
    if (btnIconEl) {
        btnIconEl.className = `fa-solid ${confirmIcon || 'fa-trash-can'}`;
    }
    if (btnTextEl) btnTextEl.textContent = confirmText || 'Ya, Hapus';

    const modal = document.getElementById('modal-confirm-delete');
    if (modal) { modal.classList.remove('hidden'); modal.classList.add('flex'); }
}

function closeConfirmDeleteModal() {
    pendingConfirmDeleteAction = null;
    const modal = document.getElementById('modal-confirm-delete');
    if (modal) { modal.classList.add('hidden'); modal.classList.remove('flex'); }
}

function executeConfirmDelete() {
    const action = pendingConfirmDeleteAction;
    closeConfirmDeleteModal();
    if (action) action();
}

/* =====================================================================
 * 9. UTILITAS UMUM & TOAST NOTIFICATION
 * ===================================================================== */
function getTodayISO() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

function formatDateID(dateStr) {
    if (!dateStr) return '-';
    const clean = String(dateStr).trim().slice(0, 10);
    const parts = clean.split('-');
    if (parts.length !== 3) return clean;
    const y = parseInt(parts[0], 10);
    const m = parseInt(parts[1], 10) - 1;
    const d = parseInt(parts[2], 10);
    if (isNaN(y) || isNaN(m) || isNaN(d) || m < 0 || m > 11) return clean;
    return `${String(d).padStart(2, '0')} ${MONTH_SHORT_ID[m]} ${y}`;
}

function escapeHtml(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function escapeJsString(str) {
    return String(str ?? '')
        .replace(/\\/g, '\\\\')
        .replace(/'/g, "\\'")
        .replace(/"/g, '\\"')
        .replace(/\r/g, '\\r')
        .replace(/\n/g, '\\n')
        .replace(/</g, '\\x3C')
        .replace(/>/g, '\\x3E');
}

function findRowValueByAliases(row, aliases) {
    if (!row || typeof row !== 'object') return '';
    const keys = Object.keys(row);
    for (const alias of aliases) {
        const target = alias.trim().toLowerCase();
        const foundKey = keys.find(k => k.trim().toLowerCase() === target);
        if (foundKey !== undefined && row[foundKey] !== undefined && row[foundKey] !== '') {
            return row[foundKey];
        }
    }
    return '';
}

function normalizeExcelDate(val) {
    if (val === null || val === undefined || val === '') return '';
    if (typeof val === 'number') {
        const utcDays = Math.floor(val - 25569);
        const d = new Date(utcDays * 86400 * 1000);
        if (!isNaN(d.getTime())) {
            return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
        }
    }
    const str = String(val).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
    const dmy = str.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
    if (dmy) {
        return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
    }
    const parsed = new Date(str);
    if (!isNaN(parsed.getTime())) {
        return `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, '0')}-${String(parsed.getDate()).padStart(2, '0')}`;
    }
    return '';
}

function showToast(message, type = 'info') {
    // Notifikasi toast melayang dinonaktifkan sepenuhnya sesuai preferensi UI bersih
    return;
}

/* =====================================================================
 * 9C. PUSAT INFORMASI (CHANNEL TELEGRAM: AUDIENS, LINK, EDIT & SLOW MODE)
 * ===================================================================== */
const INFO_CATEGORY_BADGE = {
    'SAFETY ALERT': 'bg-red-100 text-red-700',
    'OPERASIONAL': 'bg-teal-100 text-teal-700',
    'ADMINISTRASI': 'bg-indigo-100 text-indigo-700',
    'URGENT': 'bg-amber-100 text-amber-800',
    'UMUM': 'bg-gray-100 text-gray-700'
};

function getActiveUserProfile() {
    return USER_ACCESS_PROFILES[activeUserProfileKey] || USER_ACCESS_PROFILES.admin;
}

function sanitizeExternalUrl(rawUrl) {
    const trimmed = String(rawUrl || '').trim();
    if (!trimmed) return '';
    if (/^javascript:|^data:|^vbscript:/i.test(trimmed)) return '';
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    return `https://${trimmed}`;
}

const INFO_AUTO_LINK_REGEX = /(https?:\/\/[^\s<>"']+|www\.[^\s<>"']+|(?<![@\w/.-])(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:com|co\.id|go\.id|or\.id|ac\.id|sch\.id|web\.id|my\.id|id|net|org|io|app|me|ly|gle|ee|be|gg|ai|dev|xyz|at|link|site|online)(?:\/[^\s<>"']*)?)/gi;

function splitTrailingUrlPunctuation(rawToken) {
    let url = String(rawToken || '');
    let trail = '';
    while (url.length > 0) {
        const last = url[url.length - 1];
        if (/[.,;:!?'"\]\}>]/.test(last)) {
            trail = last + trail;
            url = url.slice(0, -1);
            continue;
        }
        if (last === ')') {
            const opens = (url.match(/\(/g) || []).length;
            const closes = (url.match(/\)/g) || []).length;
            if (closes > opens) {
                trail = last + trail;
                url = url.slice(0, -1);
                continue;
            }
        }
        break;
    }
    return { url, trail };
}

function linkifyInfoText(rawText, variant = 'light') {
    const str = String(rawText ?? '');
    if (!str) return '';
    const linkCls = variant === 'dark'
        ? 'text-white underline decoration-white/80 underline-offset-2 break-all font-medium hover:text-blue-100'
        : 'text-sky-600 hover:text-sky-700 underline decoration-sky-400/70 underline-offset-2 break-all font-medium';

    INFO_AUTO_LINK_REGEX.lastIndex = 0;
    let out = '';
    let lastIndex = 0;
    let match;

    while ((match = INFO_AUTO_LINK_REGEX.exec(str)) !== null) {
        const startIdx = match.index;
        const fullMatch = match[0];
        if (startIdx > lastIndex) {
            out += escapeHtml(str.slice(lastIndex, startIdx));
        }

        const { url, trail } = splitTrailingUrlPunctuation(fullMatch);
        const safeHref = url ? sanitizeExternalUrl(url) : '';
        if (safeHref) {
            out += `<a href="${escapeHtml(safeHref)}" target="_blank" rel="noopener noreferrer" onclick="event.stopPropagation()" class="${linkCls}">${escapeHtml(url)}</a>${escapeHtml(trail)}`;
        } else {
            out += escapeHtml(fullMatch);
        }
        lastIndex = startIdx + fullMatch.length;
    }

    if (lastIndex < str.length) {
        out += escapeHtml(str.slice(lastIndex));
    }
    return out;
}

function getUnembeddedLegacyInfoLinks(item) {
    if (!item || !Array.isArray(item.links) || !item.links.length) return [];
    const descLower = String(item.deskripsi || '').toLowerCase();
    return item.links.filter(lnk => {
        const u = String(lnk?.url || '').trim();
        if (!u) return false;
        const bare = u.replace(/^https?:\/\//i, '').toLowerCase();
        return !descLower.includes(u.toLowerCase()) && !descLower.includes(bare);
    });
}

function formatNowWitaLabel(dateObj = new Date()) {
    const dt = (dateObj instanceof Date && !isNaN(dateObj.getTime())) ? dateObj : new Date();
    const wita = new Date(dt.getTime() + (8 * 3600 * 1000));
    const months = (typeof MONTH_SHORT_ID !== 'undefined' && Array.isArray(MONTH_SHORT_ID))
        ? MONTH_SHORT_ID
        : ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
    const dd = String(wita.getUTCDate()).padStart(2, '0');
    const mon = months[wita.getUTCMonth()] || '';
    const yyyy = wita.getUTCFullYear();
    const hh = String(wita.getUTCHours()).padStart(2, '0');
    const mm = String(wita.getUTCMinutes()).padStart(2, '0');
    return `${dd} ${mon} ${yyyy}, ${hh}:${mm} WITA`;
}

function getInfoCooldownMs(item) {
    const val = Number(item?.chatCooldownValue) || 0;
    if (val <= 0) return 0;
    return item.chatCooldownUnit === 'hours' ? val * 3600000 : val * 60000;
}

function formatInfoCooldownLabel(item) {
    if (!item.chatEnabled) return 'Komentar Ditutup';
    const val = Number(item.chatCooldownValue) || 0;
    if (val <= 0) return 'Chat Terbuka';
    return `Jeda Chat: ${val} ${item.chatCooldownUnit === 'hours' ? 'Jam' : 'Menit'}`;
}

function getRemainingCommentWaitMs(item, profile) {
    if (!item.chatEnabled || profile.type === 'admin') return 0;
    const cooldownMs = getInfoCooldownMs(item);
    if (cooldownMs <= 0) return 0;
    const lastAt = infoCommentCooldowns[`${item.id}::${profile.key}`];
    if (!lastAt) return 0;
    return Math.max(0, cooldownMs - (Date.now() - lastAt));
}

function formatCountdownClock(ms) {
    const totalSec = Math.ceil(ms / 1000);
    const hrs = Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    if (hrs > 0) {
        return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    }
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function isInfoVisibleToProfile(item, profile) {
    if (profile.type === 'admin') return true;
    if (item.audiensAll) return true;
    return Array.isArray(item.audiens) && item.audiens.some(aud =>
        typeof matchesMasterJabatan === 'function'
            ? matchesMasterJabatan(profile.jabatan, aud)
            : String(aud || '').trim().toLowerCase() === String(profile.jabatan || '').trim().toLowerCase()
    );
}

/**
 * Mengubah mode akses aktif (Admin, Group Leader, atau Karyawan/Audiens)
 * dan menyinkronkan tampilan Sidebar Footer + toolbar Pusat Informasi.
 */
function setActiveUserProfile(profileKey, notify = true) {
    if (!USER_ACCESS_PROFILES[profileKey]) return;
    activeUserProfileKey = profileKey;
    const profile = getActiveUserProfile();

    const avatarEl = document.getElementById('sidebar-user-avatar');
    const nameEl = document.getElementById('sidebar-user-name');
    const roleEl = document.getElementById('sidebar-user-role');
    if (avatarEl) {
        avatarEl.textContent = profile.avatar;
        avatarEl.className = `w-8 h-8 rounded-full text-white flex items-center justify-center font-bold text-xs shrink-0 ${profile.type === 'admin' ? 'bg-teal-600' : (profile.type === 'section' ? 'bg-purple-700' : (profile.type === 'gl' ? 'bg-gray-800' : 'bg-sky-600'))
            }`;
    }
    if (nameEl) nameEl.textContent = profile.nama;
    if (roleEl) roleEl.textContent = profile.roleLabel;

    const addBtn = document.getElementById('btn-add-informasi');
    if (addBtn) {
        addBtn.classList.toggle('hidden', profile.type !== 'admin');
        addBtn.classList.toggle('inline-flex', profile.type === 'admin');
    }

    const accessBadge = document.getElementById('info-access-badge');
    if (accessBadge) {
        accessBadge.className = 'hidden';
        accessBadge.innerHTML = '';
        if (accessBadge.parentElement) {
            accessBadge.parentElement.classList.toggle('hidden', profile.type !== 'admin');
        }
    }

    renderInformasiSection();
    if (typeof syncMobileInfoAddFab === 'function') syncMobileInfoAddFab();
    clearRosterPicUnlockedGrants();
    if (typeof applyRoleAccessAndNavigationUi === 'function') {
        applyRoleAccessAndNavigationUi();
    }
    if (document.getElementById('roster-table-body')) {
        renderRosterTable();
    }
    if (notify) {
        showToast(`Mode akses aktif diubah ke ${profile.nama} (${profile.roleLabel}).`, 'info');
    }
}

function syncInfoCooldownTicker() {
    const profile = getActiveUserProfile();
    const hasActiveCooldown = informasiState.some(item =>
        activeInfoChatId === item.id &&
        isInfoVisibleToProfile(item, profile) &&
        getRemainingCommentWaitMs(item, profile) > 0
    );

    if (!hasActiveCooldown) {
        if (infoCooldownTickerId) {
            clearInterval(infoCooldownTickerId);
            infoCooldownTickerId = null;
        }
        return;
    }

    if (infoCooldownTickerId) return;
    infoCooldownTickerId = setInterval(() => {
        const currentProfile = getActiveUserProfile();
        let stillWaiting = false;
        let anyJustExpired = false;

        document.querySelectorAll('.info-cooldown-timer[data-info-id]').forEach(el => {
            const infoId = Number(el.getAttribute('data-info-id'));
            const item = informasiState.find(i => i.id === infoId);
            if (!item) return;
            const rem = getRemainingCommentWaitMs(item, currentProfile);
            if (rem > 0) {
                stillWaiting = true;
                el.textContent = formatCountdownClock(rem);
            } else {
                anyJustExpired = true;
            }
        });

        if (anyJustExpired) {
            renderInformasiSection();
        } else if (!stillWaiting && infoCooldownTickerId) {
            clearInterval(infoCooldownTickerId);
            infoCooldownTickerId = null;
        }
    }, 1000);
}

function isOwnInfoComment(comment, profile) {
    if (!comment || !profile) return false;
    if (comment.authorKey) return comment.authorKey === profile.key;
    const cName = String(comment.authorName || '').trim().toLowerCase();
    const pName = String(profile.nama || '').trim().toLowerCase();
    return Boolean(cName && pName && cName === pName);
}

function getInfoCardAccent(kategori) {
    const map = {
        'SAFETY ALERT': 'border-l-red-500',
        'URGENT': 'border-l-rose-600',
        'OPERASIONAL': 'border-l-teal-500',
        'ADMINISTRASI': 'border-l-indigo-500',
        'UMUM': 'border-l-slate-400'
    };
    return map[kategori] || 'border-l-teal-500';
}

function getInfoCategoryDotColor(kategori) {
    const map = {
        'SAFETY ALERT': 'bg-red-500',
        'URGENT': 'bg-rose-600',
        'OPERASIONAL': 'bg-teal-500',
        'ADMINISTRASI': 'bg-indigo-500',
        'UMUM': 'bg-slate-400'
    };
    return map[kategori] || 'bg-teal-500';
}

const INFO_QUICK_EMOJIS = ['👍', '❤️', '🔥', '✅', '👏', '🙏', '🫡', '💪', '⚠️'];
let openInfoEmojiPickerId = null;
let openChatEmojiBarId = null;
let _infoChatShouldScrollBottom = false;
let _activeShareInfoContext = null;
const INFO_MAX_PHOTOS = 20;
let infoModalPhotos = [];
let infoModalRemovedPhotos = [];
let _infoLightboxPhotos = [];
let _infoLightboxIndex = 0;
let _infoLightboxTitle = '';

function ensureInfoSocialState(item) {
    if (!item) return;
    if (!Array.isArray(item.likes)) item.likes = [];
    if (!item.reactions || typeof item.reactions !== 'object') item.reactions = {};
    if (typeof item.shares !== 'number' || Number.isNaN(item.shares)) item.shares = 0;
    if (!Array.isArray(item.photos)) item.photos = [];
}

function getInformasiPhotos(item) {
    if (!item) return [];
    const safeUrl = (u) => (typeof sanitizeSafeMediaUrl === 'function'
        ? sanitizeSafeMediaUrl(u)
        : (/^https?:\/\//i.test(String(u || '').trim()) ? String(u).trim() : ''));
    const out = [];
    const seen = new Set();
    const addEntry = (p) => {
        if (!p || typeof p !== 'object') return;
        const url = safeUrl(p.url || p.viewUrl || p.photoUrl || p.driveUrl || '') || (p._localPreviewUrl || '');
        if (!url) return;
        const fileId = String(p.fileId || p.driveFileId || '').trim();
        const mediaCode = String(p.mediaCode || '').trim();
        const driveUrl = safeUrl(p.driveUrl || '') || (fileId ? `https://drive.google.com/file/d/${fileId}/view` : url);
        const fileName = String(p.fileName || p.name || '').trim();
        const dedup = fileId || mediaCode || url;
        if (seen.has(dedup)) return;
        seen.add(dedup);
        out.push({ url, driveUrl, fileId, mediaCode, fileName });
    };
    if (Array.isArray(item.photos)) item.photos.forEach(addEntry);
    if (item.photoUrl) {
        addEntry({
            url: item.photoUrl,
            driveUrl: item.photoDriveFileId ? `https://drive.google.com/file/d/${item.photoDriveFileId}/view` : item.photoUrl,
            fileId: item.photoDriveFileId || '',
            mediaCode: item.photoMediaCode || '',
            fileName: item.photoName || ''
        });
    }
    return out;
}

function compressInfoPhotoFile(file, maxEdge = 1440, quality = 0.84) {
    return new Promise((resolve, reject) => {
        if (!file || !file.type || !file.type.startsWith('image/')) {
            reject(new Error('File harus berupa gambar (JPG, PNG, atau WEBP).'));
            return;
        }
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
        reader.onload = () => {
            const img = new Image();
            img.onerror = () => reject(new Error('Format gambar tidak dapat diproses.'));
            img.onload = () => {
                try {
                    const origW = img.width || maxEdge;
                    const origH = img.height || maxEdge;
                    const scale = Math.min(1, maxEdge / Math.max(origW, origH));
                    const outW = Math.max(1, Math.round(origW * scale));
                    const outH = Math.max(1, Math.round(origH * scale));
                    const canvas = document.createElement('canvas');
                    canvas.width = outW;
                    canvas.height = outH;
                    const ctx = canvas.getContext('2d');
                    ctx.fillStyle = '#FFFFFF';
                    ctx.fillRect(0, 0, outW, outH);
                    ctx.imageSmoothingEnabled = true;
                    ctx.imageSmoothingQuality = 'high';
                    ctx.drawImage(img, 0, 0, outW, outH);
                    resolve(canvas.toDataURL('image/jpeg', quality));
                } catch (err) {
                    reject(err);
                }
            };
            img.src = reader.result;
        };
        reader.readAsDataURL(file);
    });
}

function buildInfoImgFallbackOnError(fileId) {
    const cleanId = String(fileId || '').replace(/[^a-zA-Z0-9_-]/g, '');
    if (!cleanId) return '';
    return `onerror="if(!this.dataset.fb){this.dataset.fb='1';this.src='https://drive.google.com/thumbnail?id=${cleanId}&sz=w1200';}"`;
}

function buildInformasiPhotosGalleryHtml(item, inChatRoom = false) {
    const photos = getInformasiPhotos(item);
    if (!photos.length) return '';

    if (photos.length === 1) {
        const p = photos[0];
        const maxHCls = inChatRoom ? 'max-h-[520px]' : 'max-h-[400px]';
        return `
            <div class="mt-2">
                <button type="button" onclick="openInfoPhotoLightbox(${item.id}, 0)"
                    class="block w-full sm:w-auto max-w-full rounded-xl overflow-hidden border border-gray-200/90 bg-gray-50 hover:opacity-95 transition-opacity text-left group"
                    title="Klik untuk memperbesar foto">
                    <img src="${escapeHtml(p.url)}" alt="${escapeHtml(p.fileName || item.judul || 'Foto Informasi')}" loading="lazy"
                        ${buildInfoImgFallbackOnError(p.fileId)}
                        class="w-full sm:w-auto max-w-full ${maxHCls} object-contain bg-gray-50 block">
                </button>
            </div>
        `;
    }

    const total = photos.length;
    const carouselUid = `info-car-${Number(item.id)}-${inChatRoom ? 'room' : 'feed'}`;
    const slideHeightCls = inChatRoom ? 'h-[360px] sm:h-[480px]' : 'h-[320px] sm:h-[400px]';

    const slidesHtml = photos.map((p, idx) => `
        <div class="ig-carousel-slide shrink-0 w-full">
            <button type="button" onclick="openInfoPhotoLightbox(${item.id}, ${idx})"
                class="block w-full ${slideHeightCls} flex items-center justify-center cursor-pointer"
                title="Klik untuk memperbesar foto (${idx + 1}/${total})">
                <img src="${escapeHtml(p.url)}" alt="${escapeHtml(p.fileName || item.judul || 'Foto Informasi')}" loading="lazy"
                    ${buildInfoImgFallbackOnError(p.fileId)}
                    class="w-full h-full object-contain block">
            </button>
        </div>
    `).join('');

    const dotsHtml = photos.map((_, idx) => {
        let dotStateCls = 'is-near';
        if (idx === 0) dotStateCls = 'is-active';
        else if (total > 7) {
            if (idx >= 7) dotStateCls = 'is-hidden-dot';
            else if (idx === 6) dotStateCls = 'is-far';
        }
        return `<button type="button" aria-label="Slide ${idx + 1}" onclick="event.stopPropagation(); goToInfoCarouselSlide('${carouselUid}', ${idx})" class="ig-carousel-dot ${dotStateCls}"></button>`;
    }).join('');

    return `
        <div class="ig-carousel-wrap mt-2 max-w-xl w-full relative select-none" data-carousel-uid="${carouselUid}">
            <div class="ig-carousel-frame rounded-xl overflow-hidden border border-gray-200/90 relative">
                <div id="${carouselUid}-counter"
                    class="ig-carousel-counter absolute top-2.5 right-2.5 z-10 px-2.5 py-0.5 rounded-full bg-black/65 backdrop-blur-xs text-white text-[10.5px] font-bold font-mono pointer-events-none">1/${total}</div>
                <div id="${carouselUid}-track"
                    class="ig-carousel-track flex overflow-x-auto"
                    data-carousel-uid="${carouselUid}"
                    data-total="${total}"
                    onscroll="handleInfoCarouselScroll(this)">
                    ${slidesHtml}
                </div>
                <button type="button" id="${carouselUid}-prev"
                    onclick="event.stopPropagation(); stepInfoCarousel('${carouselUid}', -1)"
                    aria-label="Foto sebelumnya"
                    class="ig-carousel-nav-btn hidden absolute left-2.5 top-1/2 -translate-y-1/2 z-10 w-8 h-8 rounded-full bg-black/55 hover:bg-black/80 text-white items-center justify-center shadow-md cursor-pointer transition-all">
                    <i class="fa-solid fa-chevron-left text-xs"></i>
                </button>
                <button type="button" id="${carouselUid}-next"
                    onclick="event.stopPropagation(); stepInfoCarousel('${carouselUid}', 1)"
                    aria-label="Foto berikutnya"
                    class="ig-carousel-nav-btn flex absolute right-2.5 top-1/2 -translate-y-1/2 z-10 w-8 h-8 rounded-full bg-black/55 hover:bg-black/80 text-white items-center justify-center shadow-md cursor-pointer transition-all">
                    <i class="fa-solid fa-chevron-right text-xs"></i>
                </button>
            </div>
            <div id="${carouselUid}-dots" class="ig-carousel-dots flex items-center justify-center gap-1.5 mt-2">
                ${dotsHtml}
            </div>
        </div>
    `;
}

const _infoCarouselScrollRaf = {};

function updateInfoCarouselIndicators(carouselUid, activeIdx, total) {
    const safeIdx = Math.max(0, Math.min(Number(activeIdx) || 0, Math.max(0, total - 1)));
    const counterEl = document.getElementById(`${carouselUid}-counter`);
    const prevBtn = document.getElementById(`${carouselUid}-prev`);
    const nextBtn = document.getElementById(`${carouselUid}-next`);
    const dotsWrap = document.getElementById(`${carouselUid}-dots`);

    if (counterEl) counterEl.textContent = `${safeIdx + 1}/${total}`;
    if (prevBtn) {
        prevBtn.classList.toggle('hidden', safeIdx <= 0);
        prevBtn.classList.toggle('flex', safeIdx > 0);
    }
    if (nextBtn) {
        nextBtn.classList.toggle('hidden', safeIdx >= total - 1);
        nextBtn.classList.toggle('flex', safeIdx < total - 1);
    }
    if (dotsWrap) {
        const dots = Array.from(dotsWrap.querySelectorAll('.ig-carousel-dot'));
        let winStart = 0;
        let winEnd = total - 1;
        if (total > 7) {
            winStart = Math.max(0, Math.min(safeIdx - 3, total - 7));
            winEnd = winStart + 6;
        }
        dots.forEach((dot, i) => {
            dot.classList.remove('is-active', 'is-near', 'is-far', 'is-hidden-dot');
            if (i === safeIdx) {
                dot.classList.add('is-active');
            } else if (total > 7 && (i < winStart || i > winEnd)) {
                dot.classList.add('is-hidden-dot');
            } else if (total > 7 && ((i === winStart && winStart > 0) || (i === winEnd && winEnd < total - 1))) {
                dot.classList.add('is-far');
            } else {
                dot.classList.add('is-near');
            }
        });
    }
}

function handleInfoCarouselScroll(trackEl) {
    if (!trackEl) return;
    const uid = trackEl.dataset.carouselUid;
    const total = Number(trackEl.dataset.total || '0');
    if (!uid || total <= 1) return;
    if (_infoCarouselScrollRaf[uid]) cancelAnimationFrame(_infoCarouselScrollRaf[uid]);
    _infoCarouselScrollRaf[uid] = requestAnimationFrame(() => {
        delete _infoCarouselScrollRaf[uid];
        const w = trackEl.clientWidth || 1;
        const idx = Math.max(0, Math.min(total - 1, Math.round(trackEl.scrollLeft / w)));
        updateInfoCarouselIndicators(uid, idx, total);
    });
}

function goToInfoCarouselSlide(carouselUid, targetIdx) {
    const trackEl = document.getElementById(`${carouselUid}-track`);
    if (!trackEl) return;
    const total = Number(trackEl.dataset.total || '0');
    if (!total) return;
    const safeIdx = Math.max(0, Math.min(total - 1, Number(targetIdx) || 0));
    const w = trackEl.clientWidth || 1;
    trackEl.scrollTo({ left: safeIdx * w, behavior: 'smooth' });
    updateInfoCarouselIndicators(carouselUid, safeIdx, total);
}

function stepInfoCarousel(carouselUid, delta) {
    const trackEl = document.getElementById(`${carouselUid}-track`);
    if (!trackEl) return;
    const total = Number(trackEl.dataset.total || '0');
    if (!total) return;
    const w = trackEl.clientWidth || 1;
    const curIdx = Math.round(trackEl.scrollLeft / w);
    const nextIdx = Math.max(0, Math.min(total - 1, curIdx + Number(delta || 0)));
    goToInfoCarouselSlide(carouselUid, nextIdx);
}

function isDesktopPhotoZoomMode() {
    if (typeof window === 'undefined') return false;
    const finePointer = !window.matchMedia || window.matchMedia('(pointer: fine)').matches;
    return window.innerWidth >= 1024 && finePointer;
}

function resetDesktopPhotoZoom(imgEl) {
    if (!imgEl) return;
    imgEl._pZoomState = { scale: 1, tx: 0, ty: 0, dragging: false, startX: 0, startY: 0, moved: false };
    imgEl.style.transform = '';
    imgEl.style.transition = '';
    imgEl.style.cursor = isDesktopPhotoZoomMode() ? 'zoom-in' : '';
}
window.resetDesktopPhotoZoom = resetDesktopPhotoZoom;

function attachDesktopPhotoWheelZoom(modalEl, imgEl) {
    if (!modalEl || !imgEl) return;
    if (!imgEl._pZoomState) resetDesktopPhotoZoom(imgEl);
    if (modalEl.dataset.desktopWheelZoomBound === '1') return;
    modalEl.dataset.desktopWheelZoomBound = '1';

    const applyTransform = (animate = false) => {
        const st = imgEl._pZoomState || { scale: 1, tx: 0, ty: 0 };
        if (st.scale <= 1.001) {
            st.scale = 1;
            st.tx = 0;
            st.ty = 0;
        }
        imgEl.style.transformOrigin = 'center center';
        imgEl.style.transition = animate ? 'transform 85ms ease-out' : 'none';
        imgEl.style.transform = st.scale > 1
            ? `translate3d(${st.tx}px, ${st.ty}px, 0) scale(${st.scale})`
            : '';
        imgEl.style.cursor = !isDesktopPhotoZoomMode()
            ? ''
            : (st.scale > 1 ? (st.dragging ? 'grabbing' : 'grab') : 'zoom-in');
    };

    modalEl.addEventListener('wheel', (ev) => {
        if (!isDesktopPhotoZoomMode()) return;
        if (modalEl.classList.contains('hidden')) return;
        ev.preventDefault();
        const st = imgEl._pZoomState || (imgEl._pZoomState = { scale: 1, tx: 0, ty: 0, dragging: false, startX: 0, startY: 0, moved: false });
        const step = ev.deltaY < 0 ? 0.2 : -0.2;
        const nextScale = Math.max(1, Math.min(4, Number((st.scale + step).toFixed(2))));
        if (nextScale === st.scale) return;
        if (nextScale === 1) {
            st.scale = 1;
            st.tx = 0;
            st.ty = 0;
        } else {
            const ratio = nextScale / st.scale;
            st.tx = st.tx * ratio;
            st.ty = st.ty * ratio;
            st.scale = nextScale;
        }
        applyTransform(true);
    }, { passive: false });

    imgEl.addEventListener('mousedown', (ev) => {
        if (!isDesktopPhotoZoomMode() || ev.button !== 0) return;
        const st = imgEl._pZoomState;
        if (!st || st.scale <= 1) return;
        ev.preventDefault();
        st.dragging = true;
        st.moved = false;
        st.startX = ev.clientX - st.tx;
        st.startY = ev.clientY - st.ty;
        applyTransform(false);
    });

    window.addEventListener('mousemove', (ev) => {
        const st = imgEl._pZoomState;
        if (!st || !st.dragging) return;
        const nextTx = ev.clientX - st.startX;
        const nextTy = ev.clientY - st.startY;
        if (Math.abs(nextTx - st.tx) > 3 || Math.abs(nextTy - st.ty) > 3) {
            st.moved = true;
        }
        st.tx = nextTx;
        st.ty = nextTy;
        applyTransform(false);
    });

    window.addEventListener('mouseup', () => {
        const st = imgEl._pZoomState;
        if (!st || !st.dragging) return;
        st.dragging = false;
        if (st.moved) {
            modalEl.dataset.suppressNextCloseClick = '1';
            setTimeout(() => { delete modalEl.dataset.suppressNextCloseClick; }, 120);
        }
        applyTransform(false);
    });

    imgEl.addEventListener('dragstart', (ev) => {
        if (isDesktopPhotoZoomMode()) ev.preventDefault();
    });
}
window.attachDesktopPhotoWheelZoom = attachDesktopPhotoWheelZoom;

function openInfoPhotoLightbox(infoId, startIdx = 0) {
    const item = informasiState.find(i => Number(i.id) === Number(infoId));
    if (!item) return;
    const photos = getInformasiPhotos(item);
    if (!photos.length) return;
    _infoLightboxPhotos = photos;
    _infoLightboxIndex = Math.max(0, Math.min(startIdx, photos.length - 1));
    _infoLightboxTitle = item.judul || 'Foto Informasi';
    renderInfoPhotoLightboxState();
    const modal = document.getElementById('modal-info-photo-lightbox');
    const imgEl = document.getElementById('info-lightbox-img');
    if (modal) {
        if (imgEl) {
            resetDesktopPhotoZoom(imgEl);
            attachDesktopPhotoWheelZoom(modal, imgEl);
        }
        if (!modal.dataset.tapAnywhereCloseBound) {
            modal.dataset.tapAnywhereCloseBound = '1';
            modal.addEventListener('click', (ev) => {
                if (modal.dataset.suppressNextCloseClick === '1') return;
                if (ev.target.closest('a, #info-lightbox-prev, #info-lightbox-next')) return;
                closeInfoPhotoLightbox();
            });
        }
        if (!modal.dataset.lightboxSwipeBound) {
            modal.dataset.lightboxSwipeBound = '1';
            let swipeStartX = 0;
            let swipeStartY = 0;
            modal.addEventListener('touchstart', (ev) => {
                const t = ev.touches && ev.touches[0];
                if (!t) return;
                swipeStartX = t.clientX;
                swipeStartY = t.clientY;
            }, { passive: true });
            modal.addEventListener('touchend', (ev) => {
                if (_infoLightboxPhotos.length <= 1) return;
                const zoomScale = imgEl?._pZoomState?.scale || 1;
                if (zoomScale > 1.05) return;
                const t = ev.changedTouches && ev.changedTouches[0];
                if (!t) return;
                const dx = t.clientX - swipeStartX;
                const dy = t.clientY - swipeStartY;
                if (Math.abs(dx) >= 45 && Math.abs(dx) > Math.abs(dy) * 1.2) {
                    stepInfoPhotoLightbox(dx < 0 ? 1 : -1);
                }
            }, { passive: true });
        }
        if (!window._infoLightboxKeydownBound) {
            window._infoLightboxKeydownBound = true;
            document.addEventListener('keydown', (ev) => {
                const lbModal = document.getElementById('modal-info-photo-lightbox');
                if (!lbModal || lbModal.classList.contains('hidden')) return;
                if (ev.key === 'ArrowLeft') {
                    if (_infoLightboxPhotos.length > 1) {
                        ev.preventDefault();
                        stepInfoPhotoLightbox(-1);
                    }
                } else if (ev.key === 'ArrowRight') {
                    if (_infoLightboxPhotos.length > 1) {
                        ev.preventDefault();
                        stepInfoPhotoLightbox(1);
                    }
                } else if (ev.key === 'Escape') {
                    ev.preventDefault();
                    closeInfoPhotoLightbox();
                }
            });
        }
        modal.classList.remove('hidden');
        modal.classList.add('flex');
    }
}

function renderInfoPhotoLightboxState() {
    const p = _infoLightboxPhotos[_infoLightboxIndex];
    if (!p) return;
    const imgEl = document.getElementById('info-lightbox-img');
    const titleEl = document.getElementById('info-lightbox-title');
    const driveEl = document.getElementById('info-lightbox-drive-link');
    const prevBtn = document.getElementById('info-lightbox-prev');
    const nextBtn = document.getElementById('info-lightbox-next');

    if (imgEl) {
        resetDesktopPhotoZoom(imgEl);
        delete imgEl.dataset.fb;
        imgEl.onerror = () => {
            if (!imgEl.dataset.fb && p.fileId) {
                imgEl.dataset.fb = '1';
                imgEl.src = `https://drive.google.com/thumbnail?id=${p.fileId}&sz=w1600`;
            }
        };
        imgEl.src = p.url;
    }
    if (titleEl) {
        titleEl.textContent = _infoLightboxPhotos.length > 1
            ? `${_infoLightboxTitle} (${_infoLightboxIndex + 1}/${_infoLightboxPhotos.length})`
            : _infoLightboxTitle;
    }
    if (driveEl) {
        driveEl.removeAttribute('href');
        driveEl.classList.add('hidden');
        driveEl.classList.remove('inline-flex');
    }
    const multi = _infoLightboxPhotos.length > 1;
    if (prevBtn) {
        prevBtn.classList.toggle('hidden', !multi);
        prevBtn.classList.toggle('flex', multi);
    }
    if (nextBtn) {
        nextBtn.classList.toggle('hidden', !multi);
        nextBtn.classList.toggle('flex', multi);
    }
}

function stepInfoPhotoLightbox(delta) {
    if (!_infoLightboxPhotos.length) return;
    _infoLightboxIndex = (_infoLightboxIndex + delta + _infoLightboxPhotos.length) % _infoLightboxPhotos.length;
    renderInfoPhotoLightboxState();
}

function closeInfoPhotoLightbox() {
    const modal = document.getElementById('modal-info-photo-lightbox');
    const imgEl = document.getElementById('info-lightbox-img');
    if (imgEl) resetDesktopPhotoZoom(imgEl);
    if (modal) {
        modal.classList.add('hidden');
        modal.classList.remove('flex');
    }
}

function renderInfoModalPhotosPreview() {
    const grid = document.getElementById('info-photos-preview-grid');
    const countBadge = document.getElementById('info-photo-count-badge');
    if (countBadge) {
        countBadge.textContent = `${infoModalPhotos.length}/${INFO_MAX_PHOTOS}`;
        countBadge.classList.toggle('hidden', !infoModalPhotos.length);
    }
    if (!grid) return;
    if (!infoModalPhotos.length) {
        grid.innerHTML = '';
        grid.classList.add('hidden');
        return;
    }
    grid.classList.remove('hidden');
    grid.innerHTML = infoModalPhotos.map((p, idx) => {
        const previewSrc = p.dataUrl || p.url || '';
        const badgeText = p.mediaCode ? p.mediaCode : (p.isNew ? 'Siap Upload' : 'Tersimpan');
        const badgeCls = p.isNew
            ? 'bg-amber-500/90 text-white'
            : 'bg-teal-600/90 text-white';
        return `
            <div class="relative rounded-xl overflow-hidden border border-gray-200 bg-white group">
                <div class="aspect-square bg-gray-100 overflow-hidden">
                    <img src="${escapeHtml(previewSrc)}" alt="${escapeHtml(p.fileName || 'Foto')}"
                        ${buildInfoImgFallbackOnError(p.fileId)}
                        class="w-full h-full object-cover">
                </div>
                <span class="absolute top-1 left-1 px-1.5 py-0.5 rounded-full bg-black/65 text-white text-[9px] font-bold font-mono leading-none pointer-events-none">${idx + 1}</span>
                <button type="button" onclick="removeInfoModalPhoto(${idx})" title="Hapus foto"
                    class="absolute top-1 right-1 w-5 h-5 rounded-full bg-red-600/90 hover:bg-red-700 text-white flex items-center justify-center text-[10px] shadow-xs">
                    <i class="fa-solid fa-xmark"></i>
                </button>
                <div class="px-1.5 py-1 bg-white border-t border-gray-100">
                    <p class="text-[8.5px] font-medium text-gray-700 truncate" title="${escapeHtml(p.fileName || '')}">${escapeHtml(p.fileName || `Foto ${idx + 1}`)}</p>
                    <span class="inline-block mt-0.5 px-1 py-0.2 rounded text-[7.5px] font-mono font-semibold ${badgeCls}">${escapeHtml(badgeText)}</span>
                </div>
            </div>
        `;
    }).join('');
}

function buildInfoPhotoFileNameFromTitle(judul, photoIdx = 0, totalPhotos = 1) {
    const cleanTitle = String(judul || '')
        .trim()
        .replace(/[\\/:*?"<>|]+/g, ' ')
        .replace(/[^a-zA-Z0-9\s_-]+/g, '')
        .replace(/\s+/g, '_')
        .replace(/_+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 75);
    const base = cleanTitle || 'Informasi_Beranda';
    const suffix = totalPhotos > 1 ? `_${photoIdx + 1}` : '';
    return `${base}${suffix}.jpg`;
}

function syncInfoModalPhotoNamesWithTitle() {
    if (!Array.isArray(infoModalPhotos) || !infoModalPhotos.length) return;
    const judulVal = String(document.getElementById('info-judul')?.value || '').trim();
    if (!judulVal) return;
    const total = infoModalPhotos.length;
    let changed = false;
    infoModalPhotos.forEach((p, idx) => {
        if (p && p.isNew) {
            const nextName = buildInfoPhotoFileNameFromTitle(judulVal, idx, total);
            if (p.fileName !== nextName) {
                p.fileName = nextName;
                changed = true;
            }
        }
    });
    if (changed) renderInfoModalPhotosPreview();
}

async function handleInfoPhotoFilesSelected(event) {
    const files = Array.from(event?.target?.files || []);
    if (!files.length) return;
    const statusEl = document.getElementById('info-photo-upload-status');
    const maxPhotos = INFO_MAX_PHOTOS;
    const remain = maxPhotos - infoModalPhotos.length;
    if (remain <= 0) {
        showToast(`Maksimal ${maxPhotos} foto per informasi.`, 'error');
        event.target.value = '';
        return;
    }

    const picked = files.slice(0, remain);
    if (files.length > remain) {
        showToast(`Hanya ${remain} foto tambahan yang diproses (maksimal ${maxPhotos} foto).`, 'info');
    }

    if (statusEl) {
        statusEl.textContent = `Memproses 0/${picked.length} foto...`;
        statusEl.classList.remove('hidden');
    }

    try {
        const currentJudul = String(document.getElementById('info-judul')?.value || '').trim();
        let processedCount = 0;
        for (const f of picked) {
            if (!f.type || !f.type.startsWith('image/')) continue;
            processedCount++;
            if (statusEl) statusEl.textContent = `Memproses foto ${processedCount}/${picked.length}...`;
            const dataUrl = await compressInfoPhotoFile(f, 1440, 0.84);
            const fallbackBase = String(f.name || 'foto_informasi.jpg').replace(/\.[^.]+$/, '');
            infoModalPhotos.push({
                isNew: true,
                dataUrl,
                url: '',
                driveUrl: '',
                mediaCode: '',
                fileId: '',
                fileName: currentJudul ? '' : `${fallbackBase}.jpg`
            });
        }
        syncInfoModalPhotoNamesWithTitle();
        renderInfoModalPhotosPreview();
    } catch (err) {
        showToast(err?.message || 'Gagal memproses foto yang dipilih.', 'error');
    } finally {
        if (statusEl) statusEl.classList.add('hidden');
        if (event?.target) event.target.value = '';
    }
}

function removeInfoModalPhoto(idx) {
    if (!infoModalPhotos[idx]) return;
    const performRemove = () => {
        const removed = infoModalPhotos[idx];
        if (!removed) return;
        if (!removed.isNew && (removed.fileId || removed.mediaCode)) {
            infoModalRemovedPhotos.push({ fileId: removed.fileId, mediaCode: removed.mediaCode });
        }
        infoModalPhotos.splice(idx, 1);
        syncInfoModalPhotoNamesWithTitle();
        renderInfoModalPhotosPreview();
    };
    if (typeof openConfirmDeleteModal === 'function') {
        openConfirmDeleteModal({
            title: 'Hapus Foto Postingan?',
            message: 'Apakah Anda yakin ingin menghapus foto ini dari postingan?',
            confirmText: 'Ya, Hapus',
            confirmIcon: 'fa-trash-can',
            onConfirm: performRemove
        });
    } else if (window.confirm('Apakah Anda yakin ingin menghapus foto ini dari postingan?')) {
        performRemove();
    }
}

function getInfoAuthorInitials(name) {
    const clean = String(name || 'SE').trim();
    if (!clean) return 'SE';
    const parts = clean.split(/\s+/);
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
    return clean.slice(0, 2).toUpperCase();
}

function resolveInfoPostAuthorForViewer(rawAuthorName) {
    const clean = String(rawAuthorName || 'Admin SE').trim() || 'Admin SE';
    const viewerRole = (typeof getNormalizedAccessRole === 'function')
        ? getNormalizedAccessRole()
        : String(getActiveUserProfile()?.type || 'karyawan').toLowerCase();
    // Admin, GL, dan Section tetap melihat nama pemosting aslinya
    if (viewerRole === 'admin' || viewerRole === 'gl' || viewerRole === 'section') {
        return clean;
    }
    // Tampilan Manpower (selain Admin, GL, & Section):
    // Postingan yang dibuat oleh akun berjabatan Admin ditampilkan sebagai "Admin SE"
    const lower = clean.toLowerCase();
    if (lower.includes('admin')) return 'Admin SE';
    if (typeof manpowerState !== 'undefined' && Array.isArray(manpowerState)) {
        const normName = lower.replace(/\s+/g, ' ');
        const matched = manpowerState.find(m => String(m?.nama || '').trim().toLowerCase().replace(/\s+/g, ' ') === normName);
        if (matched && /admin/i.test(String(matched.jabatan || ''))) {
            return 'Admin SE';
        }
    }
    return clean;
}

function getInfoReactionTotal(item) {
    ensureInfoSocialState(item);
    return Object.values(item.reactions).reduce((sum, arr) => sum + (Array.isArray(arr) ? arr.length : 0), 0);
}

function toggleInfoLike(infoId) {
    const item = informasiState.find(i => Number(i.id) === Number(infoId));
    if (!item) return;
    ensureInfoSocialState(item);
    const key = getActiveUserProfile().key;
    const idx = item.likes.indexOf(key);
    const isLiked = idx < 0;
    if (idx >= 0) item.likes.splice(idx, 1);
    else item.likes.push(key);
    if (typeof persistBerandaCacheNow === 'function') persistBerandaCacheNow();

    const likeCount = item.likes.length;
    const btns = document.querySelectorAll(`[data-info-like-btn="${Number(item.id)}"]`);
    if (btns.length > 0) {
        btns.forEach(btn => {
            btn.title = isLiked ? 'Batal Suka' : 'Suka';
            btn.setAttribute('aria-pressed', isLiked ? 'true' : 'false');
            btn.className = `inline-flex items-center gap-1 px-1.5 py-1 rounded-full transition-colors cursor-pointer ${isLiked ? 'text-rose-500 hover:bg-rose-50' : 'text-gray-600 hover:bg-gray-100 hover:text-rose-500'}`;
            btn.innerHTML = `<i class="${isLiked ? 'fa-solid' : 'fa-regular'} fa-heart text-[11px]"></i>${likeCount > 0 ? `<span class="text-[9.5px] font-medium tabular-nums">${likeCount}</span>` : ''}`;
        });
    } else {
        renderInformasiSection();
    }
    if (typeof schedulePatchInformasiSocial === 'function') schedulePatchInformasiSocial(item);
}

function toggleInfoEmojiPicker(infoId, event) {
    if (event) event.stopPropagation();
    const numId = Number(infoId);
    openInfoEmojiPickerId = openInfoEmojiPickerId === numId ? null : numId;
    renderInformasiSection();
}

function toggleInfoEmojiReaction(infoId, emoji) {
    const item = informasiState.find(i => Number(i.id) === Number(infoId));
    const cleanEmoji = String(emoji || '').trim();
    if (!item || !cleanEmoji) return;
    ensureInfoSocialState(item);
    const key = getActiveUserProfile().key;
    const alreadySame = Array.isArray(item.reactions[cleanEmoji]) && item.reactions[cleanEmoji].includes(key);

    // 1 user maksimal 1 emoji per postingan: bersihkan reaksi sebelumnya dari semua emoji
    Object.keys(item.reactions).forEach((emKey) => {
        if (!Array.isArray(item.reactions[emKey])) return;
        const pos = item.reactions[emKey].indexOf(key);
        if (pos >= 0) {
            item.reactions[emKey].splice(pos, 1);
            if (item.reactions[emKey].length === 0) delete item.reactions[emKey];
        }
    });

    // Jika memilih emoji yang berbeda, pasang sebagai reaksi baru (jika klik emoji yang sama, batal/toggle off)
    if (!alreadySame) {
        if (!Array.isArray(item.reactions[cleanEmoji])) item.reactions[cleanEmoji] = [];
        item.reactions[cleanEmoji].push(key);
    }

    openInfoEmojiPickerId = null;
    renderInformasiSection();
    if (typeof schedulePatchInformasiSocial === 'function') schedulePatchInformasiSocial(item);
}

function extractFirstEmojiToken(rawStr) {
    const text = String(rawStr || '').trim();
    if (!text) return '';
    if (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
        const seg = new Intl.Segmenter('id', { granularity: 'grapheme' });
        const first = Array.from(seg.segment(text))[0]?.segment || '';
        return first.trim();
    }
    return Array.from(text).slice(0, 2).join('').trim();
}

function submitCustomInfoEmoji(event, infoId) {
    if (event) {
        event.preventDefault();
        event.stopPropagation();
    }
    const inp = document.getElementById(`info-custom-emoji-${infoId}`);
    const token = extractFirstEmojiToken(inp?.value || '');
    if (!token) {
        showToast('Ketik atau pilih emoji/stiker dari keyboard HP Anda.', 'info');
        if (inp) inp.focus();
        return;
    }
    toggleInfoEmojiReaction(infoId, token);
}

function toggleChatEmojiBar(infoId) {
    const numId = Number(infoId);
    openChatEmojiBarId = openChatEmojiBarId === numId ? null : numId;
    renderInformasiSection();
    const inp = document.getElementById(`info-comment-input-${numId}`);
    if (inp) inp.focus();
}

function appendEmojiToChatInput(infoId, emoji) {
    const inp = document.getElementById(`info-comment-input-${infoId}`);
    if (!inp) return;
    const start = inp.selectionStart ?? inp.value.length;
    const end = inp.selectionEnd ?? inp.value.length;
    inp.value = inp.value.slice(0, start) + emoji + inp.value.slice(end);
    const pos = start + emoji.length;
    inp.focus();
    try { inp.setSelectionRange(pos, pos); } catch (_) { /* ignore */ }
}

function copyTextFallback(text) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (_) { ok = false; }
    document.body.removeChild(ta);
    return ok;
}

function buildInfoSharePayload(item) {
    const baseHref = window.location.href.split('#')[0];
    const shareUrl = /^https?:\/\//i.test(baseHref) ? `${baseHref}#info-${item.id}` : '';
    const firstLink = Array.isArray(item.links) && item.links.length ? item.links[0].url : '';
    const photos = getInformasiPhotos(item);
    const firstPhoto = photos.length ? (photos[0].driveUrl || photos[0].url) : '';
    const shareTitle = String(item.judul || 'Informasi PANTAU SE').trim();
    const lines = [
        `*${shareTitle}*`,
        '',
        String(item.deskripsi || '').trim()
    ];
    if (firstPhoto) lines.push('', `Foto: ${firstPhoto}`);
    if (firstLink) lines.push(`Lampiran: ${firstLink}`);
    const shareTextNoUrl = lines.join('\n').trim();
    const fullText = shareUrl ? `${shareTextNoUrl}\n\n${shareUrl}` : shareTextNoUrl;
    const shortText = `${shareTitle} · ${String(item.deskripsi || '').replace(/\s+/g, ' ').trim().slice(0, 180)}`;
    return {
        infoId: item.id,
        shareTitle,
        shareUrl: shareUrl || firstLink || firstPhoto || window.location.href,
        shareTextNoUrl,
        fullText,
        shortText,
        previewThumb: photos.length ? photos[0].url : '',
        previewFileId: photos.length ? photos[0].fileId : ''
    };
}

function recordInfoShareSuccess(item) {
    if (!item) return;
    ensureInfoSocialState(item);
    item.shares += 1;
    renderInformasiSection();
    if (typeof schedulePatchInformasiSocial === 'function') schedulePatchInformasiSocial(item);
}

function openInfoShareSheet(item, payload) {
    _activeShareInfoContext = { item, payload };
    const modal = document.getElementById('modal-info-share-sheet');
    const previewEl = document.getElementById('info-share-preview');
    const nativeBtn = document.getElementById('btn-info-share-native');
    if (previewEl) {
        const snippet = String(item.deskripsi || '').replace(/\s+/g, ' ').trim();
        previewEl.innerHTML = `
            ${payload.previewThumb ? `
                <img src="${escapeHtml(payload.previewThumb)}" alt="Preview"
                    ${buildInfoImgFallbackOnError(payload.previewFileId)}
                    class="w-12 h-12 rounded-lg object-cover border border-gray-200 shrink-0 bg-white">
            ` : `
                <div class="w-10 h-10 rounded-lg bg-teal-100 text-teal-700 flex items-center justify-center shrink-0">
                    <i class="fa-solid fa-bullhorn text-sm"></i>
                </div>
            `}
            <div class="min-w-0 flex-1">
                <p class="text-xs font-bold text-gray-900 line-clamp-1">${escapeHtml(item.judul)}</p>
                <p class="text-[10.5px] text-gray-500 line-clamp-2 mt-0.5">${escapeHtml(snippet)}</p>
            </div>
        `;
    }
    if (nativeBtn) {
        const hasNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
        nativeBtn.classList.toggle('hidden', !hasNativeShare);
        nativeBtn.classList.toggle('inline-flex', hasNativeShare);
    }
    if (modal) {
        modal.classList.remove('hidden');
        modal.classList.add('flex');
    }
}

function closeInfoShareSheet() {
    const modal = document.getElementById('modal-info-share-sheet');
    if (modal) {
        modal.classList.add('hidden');
        modal.classList.remove('flex');
    }
}

async function triggerInfoShareTarget(target) {
    const ctx = _activeShareInfoContext;
    if (!ctx || !ctx.item || !ctx.payload) return;
    const { item, payload } = ctx;

    if (target === 'native') {
        try {
            if (navigator.share) {
                const shareData = { title: payload.shareTitle, text: payload.shareTextNoUrl };
                if (/^https?:\/\//i.test(payload.shareUrl)) shareData.url = payload.shareUrl;
                await navigator.share(shareData);
                closeInfoShareSheet();
                recordInfoShareSuccess(item);
                showToast('Informasi berhasil dibagikan.', 'success');
                return;
            }
        } catch (err) {
            if (err && err.name === 'AbortError') return;
        }
        showToast('Perangkat/browser ini tidak mendukung menu bagikan sistem.', 'info');
        return;
    }

    if (target === 'whatsapp') {
        window.open(`https://wa.me/?text=${encodeURIComponent(payload.fullText)}`, '_blank', 'noopener,noreferrer');
        closeInfoShareSheet();
        recordInfoShareSuccess(item);
        return;
    }

    if (target === 'facebook') {
        const fbUrl = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(payload.shareUrl)}&quote=${encodeURIComponent(payload.shareTextNoUrl)}`;
        window.open(fbUrl, '_blank', 'noopener,noreferrer');
        closeInfoShareSheet();
        recordInfoShareSuccess(item);
        return;
    }

    if (target === 'telegram') {
        const tgUrl = `https://t.me/share/url?url=${encodeURIComponent(payload.shareUrl)}&text=${encodeURIComponent(payload.shareTextNoUrl)}`;
        window.open(tgUrl, '_blank', 'noopener,noreferrer');
        closeInfoShareSheet();
        recordInfoShareSuccess(item);
        return;
    }

    if (target === 'twitter') {
        const twUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(payload.shortText)}&url=${encodeURIComponent(payload.shareUrl)}`;
        window.open(twUrl, '_blank', 'noopener,noreferrer');
        closeInfoShareSheet();
        recordInfoShareSuccess(item);
        return;
    }

    if (target === 'email') {
        window.location.href = `mailto:?subject=${encodeURIComponent(payload.shareTitle)}&body=${encodeURIComponent(payload.fullText)}`;
        closeInfoShareSheet();
        recordInfoShareSuccess(item);
        return;
    }

    // Default / copy
    let copied = false;
    try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(payload.fullText);
            copied = true;
        }
    } catch (_) {
        copied = false;
    }
    if (!copied) copied = copyTextFallback(payload.fullText);
    closeInfoShareSheet();
    recordInfoShareSuccess(item);
    showToast(
        copied ? 'Isi & link informasi berhasil disalin · siap ditempel di aplikasi apa saja!' : 'Siap dibagikan.',
        copied ? 'success' : 'info'
    );
}

async function shareInformasiPost(infoId) {
    const item = informasiState.find(i => Number(i.id) === Number(infoId));
    if (!item) return;
    ensureInfoSocialState(item);

    const payload = buildInfoSharePayload(item);

    // 1. Pada HP (Android/iOS/PWA) & Desktop yang mendukung Web Share API (Edge/Safari),
    //    langsung munculkan OS Share Sheet berisi aplikasi terpasang (WA, FB, Telegram, dll.)
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (window.location.protocol === 'https:' || window.location.hostname === 'localhost')) {
        try {
            const shareData = { title: payload.shareTitle, text: payload.shareTextNoUrl };
            if (/^https?:\/\//i.test(payload.shareUrl)) shareData.url = payload.shareUrl;
            await navigator.share(shareData);
            recordInfoShareSuccess(item);
            showToast('Postingan berhasil dibagikan.', 'success');
            return;
        } catch (err) {
            if (err && err.name === 'AbortError') return;
        }
    }

    // 2. Fallback untuk Chrome Desktop / Firefox / browser tanpa Web Share API:
    //    tampilkan modal pilihan aplikasi berbagi (WhatsApp, Facebook, Telegram, X, Email, Salin)
    openInfoShareSheet(item, payload);
}

function renderInfoEmojiVisual(emoji, sizePx = 16) {
    const clean = String(emoji || '').trim();
    if (clean === '🫡') {
        const s = Number(sizePx) || 16;
        return `<svg viewBox="0 0 36 36" width="${s}" height="${s}" class="inline-block align-middle shrink-0" aria-label="Hormat">
            <defs>
                <radialGradient id="saluteFaceGrad" cx="45%" cy="38%" r="58%">
                    <stop offset="0%" stop-color="#FFE66D"/>
                    <stop offset="72%" stop-color="#FFCC33"/>
                    <stop offset="100%" stop-color="#F59E0B"/>
                </radialGradient>
            </defs>
            <circle cx="18" cy="19" r="14.5" fill="url(#saluteFaceGrad)" stroke="#E58E0A" stroke-width="0.9"/>
            <ellipse cx="14.2" cy="18.2" rx="1.9" ry="2.2" fill="#4A2C14"/>
            <ellipse cx="22.8" cy="18.2" rx="1.9" ry="2.2" fill="#4A2C14"/>
            <path d="M13.5 24.4 Q18 26.2 22.8 24.4 Q18 23.6 13.5 24.4 Z" fill="#4A2C14"/>
            <path d="M5.2 13.2 C4.6 11.2 6.6 9.5 9.2 8.2 L16.2 4.9 C17.8 4.2 19.3 5.2 18.8 6.8 L18.2 8.1 L19.6 7.5 C21.0 7.0 21.8 8.3 20.6 9.4 L18.9 10.9 C17.1 12.5 14.5 13.9 11.2 14.5 C8.4 15.0 5.8 14.8 5.2 13.2 Z" fill="#FFE066" stroke="#E58E0A" stroke-width="1.1" stroke-linejoin="round"/>
            <path d="M9.6 10.7 L16.6 7.3 M10.6 12.6 L17.9 9.1" stroke="#E58E0A" stroke-width="0.9" stroke-linecap="round" opacity="0.85"/>
        </svg>`;
    }
    return escapeHtml(clean);
}

function buildThreadsActionBarHtml(item, profile, inChatRoom = false) {
    ensureInfoSocialState(item);
    const key = profile.key;
    const likeCount = Array.isArray(item.likes) ? item.likes.length : 0;
    const isLiked = Array.isArray(item.likes) && item.likes.includes(key);
    const commentCount = Array.isArray(item.comments) ? item.comments.length : 0;

    const commentBtnAction = inChatRoom
        ? `document.getElementById('info-comment-input-${item.id}')?.focus()`
        : `openInfoChatRoom(${item.id})`;

    return `
        <div class="relative flex flex-wrap items-center gap-1 sm:gap-1.5 mt-1.5 -ml-1.5 select-none">
            <button type="button" data-info-like-btn="${Number(item.id)}" onclick="toggleInfoLike(${item.id})" title="${isLiked ? 'Batal Suka' : 'Suka'}" aria-pressed="${isLiked ? 'true' : 'false'}"
                class="inline-flex items-center gap-1 px-1.5 py-1 rounded-full transition-colors cursor-pointer ${isLiked ? 'text-rose-500 hover:bg-rose-50' : 'text-gray-600 hover:bg-gray-100 hover:text-rose-500'}">
                <i class="${isLiked ? 'fa-solid' : 'fa-regular'} fa-heart text-[11px]"></i>
                ${likeCount > 0 ? `<span class="text-[9.5px] font-medium tabular-nums">${likeCount}</span>` : ''}
            </button>

            <button type="button" onclick="${commentBtnAction}" title="Obrolan &amp; Komentar"
                class="inline-flex items-center gap-1 px-1.5 py-1 rounded-full text-gray-600 hover:bg-gray-100 hover:text-gray-900 transition-colors cursor-pointer">
                <i class="fa-regular fa-comment text-[11px]"></i>
                ${commentCount > 0 ? `<span class="text-[9.5px] font-medium tabular-nums">${commentCount}</span>` : ''}
            </button>

            <button type="button" onclick="shareInformasiPost(${item.id})" title="Bagikan ke WhatsApp, Facebook, dll."
                class="inline-flex items-center gap-1 px-1.5 py-1 rounded-full text-gray-600 hover:bg-gray-100 hover:text-gray-900 transition-colors cursor-pointer">
                <i class="fa-regular fa-paper-plane text-[10.5px]"></i>
                ${item.shares > 0 ? `<span class="text-[9.5px] font-medium tabular-nums">${item.shares}</span>` : ''}
            </button>
        </div>
    `;
}

if (typeof document !== 'undefined' && !window.__pantauInfoEmojiDocListener) {
    window.__pantauInfoEmojiDocListener = true;
    document.addEventListener('click', (e) => {
        if (openInfoEmojiPickerId !== null && !e.target.closest('.info-emoji-popover')) {
            openInfoEmojiPickerId = null;
            renderInformasiSection();
        }
    });
}

function renderInformasiChatRoom(item, profile) {
    const chatView = document.getElementById('informasi-chat-view');
    if (!chatView || !item) return;

    const isAdmin = profile.type === 'admin';
    const canEdit = isAdmin || profile.type === 'gl' || profile.type === 'section';
    const comments = Array.isArray(item.comments) ? item.comments : [];
    const remainingMs = getRemainingCommentWaitMs(item, profile);

    const catStyle = INFO_CATEGORY_BADGE[item.kategori] || 'bg-gray-100 text-gray-700';
    const audLabel = item.audiensAll ? 'Semua Karyawan' : (item.audiens && item.audiens.length ? item.audiens.join(', ') : '-');
    const cooldownText = formatInfoCooldownLabel(item);
    const cooldownStyle = !item.chatEnabled
        ? 'bg-red-50 text-red-600 border-red-200'
        : (getInfoCooldownMs(item) > 0 ? 'bg-amber-50 text-amber-700 border-amber-200' : 'bg-emerald-50 text-emerald-700 border-emerald-200');
    const cooldownIcon = !item.chatEnabled ? 'fa-comment-slash' : (getInfoCooldownMs(item) > 0 ? 'fa-clock' : 'fa-comments');
    const cardAccent = getInfoCardAccent(item.kategori);
    const editedMeta = item.editedBy ? ` · Diedit oleh ${escapeHtml(item.editedBy)}` : '';

    const legacyLinks = getUnembeddedLegacyInfoLinks(item);
    const linksHtml = legacyLinks.length
        ? `<div class="flex flex-wrap items-center gap-2 mt-2">
                ${legacyLinks.map(lnk => `
                    <a href="${escapeHtml(lnk.url)}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-teal-50/70 hover:bg-teal-100 border border-teal-200 text-[10px] font-medium text-teal-700 transition-colors">
                        <i class="fa-solid fa-link text-[9px]"></i>
                        <span>${escapeHtml(lnk.label || lnk.url)}</span>
                        <i class="fa-solid fa-arrow-up-right-from-square text-[8px] opacity-75"></i>
                    </a>
                `).join('')}
           </div>`
        : '';

    const messagesHtml = comments.length
        ? comments.map(c => {
            const own = isOwnInfoComment(c, profile);
            const displayAuthorName = String(c.authorName || '')
                .trim()
                .toLowerCase()
                .replace(/\b\w/g, ch => ch.toUpperCase());
            if (own) {
                return `
                    <div class="flex justify-end" data-chat-side="right">
                        <div class="max-w-[84%] sm:max-w-[68%] rounded-2xl rounded-br-sm bg-blue-600 text-white px-3.5 py-2.5 shadow-sm">
                            <div class="flex items-center justify-between gap-3 mb-0.5">
                                <span class="text-[10px] font-bold text-blue-100">${escapeHtml(displayAuthorName)}</span>
                                <div class="flex items-center gap-1.5 shrink-0">
                                    <span class="text-[9.5px] text-blue-200">${escapeHtml(c.timeLabel)}</span>
                                    ${isAdmin ? `
                                        <button type="button" onclick="deleteInfoComment(${item.id}, ${c.id})" title="Hapus pesan" class="text-blue-200 hover:text-white text-[10px]">
                                            <i class="fa-solid fa-trash-can"></i>
                                        </button>
                                    ` : ''}
                                </div>
                            </div>
                            <p class="text-xs text-white leading-relaxed break-words whitespace-pre-line">${linkifyInfoText(c.text, 'dark')}</p>
                        </div>
                    </div>
                `;
            }

            const roleColor = c.authorType === 'admin'
                ? 'bg-teal-100 text-teal-700'
                : (c.authorType === 'gl'
                    ? 'bg-indigo-100 text-indigo-700'
                    : (c.authorType === 'section' ? 'bg-purple-100 text-purple-700' : 'bg-gray-200/80 text-gray-600'));
            const initials = String(c.authorName || '?').trim().split(/\s+/).map(p => p[0]).join('').slice(0, 2).toUpperCase();

            return `
                <div class="flex justify-start items-end gap-2" data-chat-side="left">
                    <div class="info-chat-avatar-badge w-7 h-7 rounded-full bg-slate-200 text-slate-700 flex items-center justify-center text-[9.5px] font-bold shrink-0 shadow-xs">
                        ${escapeHtml(initials)}
                    </div>
                    <div class="max-w-[84%] sm:max-w-[68%] rounded-2xl rounded-bl-sm bg-gradient-to-b from-white to-slate-100 border border-slate-200 text-gray-800 px-3.5 py-2.5 shadow-xs">
                        <div class="flex flex-wrap items-center justify-between gap-2 mb-0.5">
                            <div class="flex items-center gap-1.5 min-w-0">
                                <span class="text-[11px] font-bold text-gray-800 truncate">${escapeHtml(displayAuthorName)}</span>
                                <span class="info-chat-role-badge px-1.5 py-0.5 rounded-full text-[8.5px] font-semibold leading-none ${roleColor}">${escapeHtml(c.authorRole)}</span>
                            </div>
                            <div class="flex items-center gap-1.5 shrink-0">
                                <span class="text-[9.5px] text-gray-400">${escapeHtml(c.timeLabel)}</span>
                                ${isAdmin ? `
                                    <button type="button" onclick="deleteInfoComment(${item.id}, ${c.id})" title="Hapus pesan" class="text-gray-400 hover:text-red-600 text-[10px]">
                                        <i class="fa-solid fa-trash-can"></i>
                                    </button>
                                ` : ''}
                            </div>
                        </div>
                        <p class="text-xs text-gray-700 leading-relaxed break-words whitespace-pre-line">${linkifyInfoText(c.text, 'light')}</p>
                    </div>
                </div>
            `;
        }).join('')
        : `
            <div class="py-10 text-center space-y-1.5">
                <div class="w-10 h-10 rounded-full bg-white border border-slate-200 text-slate-400 flex items-center justify-center mx-auto">
                    <i class="fa-regular fa-comments"></i>
                </div>
                <p class="text-xs font-semibold text-gray-500">Belum ada obrolan</p>
            </div>
        `;

    let composerHtml = '';
    if (!item.chatEnabled) {
        composerHtml = `
            <div class="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-gray-100 border border-gray-200 text-[11px] text-gray-600">
                <span><i class="fa-solid fa-lock mr-1.5 text-gray-500"></i>Obrolan dinonaktifkan oleh Admin.</span>
                ${isAdmin ? `<button type="button" onclick="openInformasiModal(${item.id})" class="text-teal-600 font-semibold hover:underline shrink-0">Ubah Pengaturan</button>` : ''}
            </div>
        `;
    } else if (remainingMs > 0) {
        composerHtml = `
            <div class="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-800">
                <span>
                    <i class="fa-solid fa-hourglass-half mr-1.5 text-amber-600"></i>
                    Jeda chat aktif (${escapeHtml(cooldownText)}). Kirim lagi dalam
                    <strong class="info-cooldown-timer font-mono text-amber-900" data-info-id="${item.id}">${formatCountdownClock(remainingMs)}</strong>.
                </span>
            </div>
        `;
    } else {
        const showEmojiBar = Number(openChatEmojiBarId) === Number(item.id);
        composerHtml = `
            <div class="space-y-2">
                ${showEmojiBar ? `
                    <div class="flex flex-wrap items-center gap-1 px-2 py-1.5 rounded-xl bg-gray-50 border border-gray-200">
                        ${INFO_QUICK_EMOJIS.map(em => `
                            <button type="button" onclick="appendEmojiToChatInput(${item.id}, '${em}')"
                                class="w-7 h-7 rounded-full hover:bg-white hover:shadow-xs flex items-center justify-center text-[15px] transition-all"
                                title="${em === '🫡' ? 'Hormat' : em}">${renderInfoEmojiVisual(em, 17)}</button>
                        `).join('')}
                    </div>
                ` : ''}
                <form onsubmit="submitInfoComment(event, ${item.id})" class="flex items-center gap-2">
                    <button type="button" onclick="toggleChatEmojiBar(${item.id})" title="Pilih Emoji / Stiker"
                        class="w-8 h-8 rounded-full border border-gray-200 ${showEmojiBar ? 'bg-teal-50 text-teal-700 border-teal-300' : 'bg-gray-50 text-gray-500 hover:bg-gray-100 hover:text-gray-700'} flex items-center justify-center shrink-0 transition-colors">
                        <i class="fa-regular fa-face-smile text-[14px]"></i>
                    </button>
                    <input
                        type="text"
                        id="info-comment-input-${item.id}"
                        data-info-chat-input="1"
                        required
                        autocomplete="off"
                        placeholder="Tulis balasan atau emoji sebagai ${escapeHtml(profile.nama)}..."
                        class="flex-1 px-3.5 py-2 rounded-full border border-gray-200 bg-gray-50 focus:bg-white text-[13px] focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                    <button type="submit" class="px-4 py-2 rounded-full bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 shadow-sm transition-colors">
                        <i class="fa-solid fa-paper-plane text-[10px]"></i>
                        <span>Kirim</span>
                    </button>
                </form>
            </div>
        `;
    }

    const photosHtml = buildInformasiPhotosGalleryHtml(item, true);

    chatView.innerHTML = `
        <!-- Header Ruang Obrolan -->
        <div class="px-4 py-2.5 bg-white border-b border-gray-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div class="flex items-center gap-2.5 min-w-0">
                <button type="button" onclick="closeInfoChatRoom()"
                    class="hidden lg:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gray-100 hover:bg-teal-50 text-gray-700 hover:text-teal-700 text-xs font-semibold transition-colors shrink-0">
                    <i class="fa-solid fa-arrow-left text-[10px]"></i>
                    <span>Kembali</span>
                </button>
                <div class="min-w-0">
                    <div class="flex items-center gap-1.5">
                        ${isAdmin ? `<span class="px-1.5 py-0.5 rounded-full text-[8px] leading-tight font-bold shrink-0 ${catStyle}">${escapeHtml(item.kategori)}</span>` : ''}
                        <h3 class="text-[13px] sm:text-[14px] font-bold text-gray-900 truncate">${escapeHtml(item.judul)}</h3>
                    </div>
                </div>
            </div>
            ${(canEdit || isAdmin) ? `
                <button type="button" onclick="openInfoRoomHeaderKebabMenu(this, event, ${item.id}, ${canEdit ? 'true' : 'false'}, ${isAdmin ? 'true' : 'false'})"
                    title="Menu Opsi Informasi" aria-label="Menu Opsi Informasi"
                    class="w-7 h-7 rounded-full hover:bg-gray-100 text-gray-400 hover:text-gray-700 inline-flex items-center justify-center transition-colors shrink-0 cursor-pointer">
                    <i class="fa-solid fa-ellipsis-vertical text-xs"></i>
                </button>
            ` : ''}
        </div>

        <!-- Area Scroll Terpadu: Full Informasi Utama + Daftar Pesan Obrolan -->
        <div id="info-chat-scroll-body" class="flex-1 min-h-0 overflow-y-auto bg-slate-50/70">
            <!-- Informasi Utama (Tampil Full tanpa terpotong) -->
            <div id="info-chat-pinned-post" class="px-3.5 sm:px-5 py-3.5 bg-white border-b border-gray-200">
                <div class="flex items-start gap-2.5">
                    <div class="relative w-7 h-7 rounded-full bg-teal-700 text-white flex items-center justify-center font-bold text-[9px] shrink-0 shadow-xs">
                        ${escapeHtml(getInfoAuthorInitials(resolveInfoPostAuthorForViewer(item.createdBy)))}
                        <span class="absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full ${getInfoCategoryDotColor(item.kategori)} ring-2 ring-white"></span>
                    </div>
                    <div class="flex-1 min-w-0">
                        <div class="flex flex-wrap items-center justify-between gap-1">
                            <div class="flex items-center gap-1 min-w-0">
                                <span class="text-[10px] font-bold text-gray-900">${escapeHtml(resolveInfoPostAuthorForViewer(item.createdBy))}</span>
                                <i class="fa-solid fa-circle-check text-teal-600 text-[8.5px]"></i>
                                <span class="text-[8.5px] text-gray-400">· ${escapeHtml(item.createdAtLabel)}${editedMeta}</span>
                            </div>
                            ${isAdmin ? `
                                <div class="flex flex-wrap items-center gap-1">
                                    <span class="px-1.5 py-0.5 rounded-full text-[7.5px] leading-tight font-bold tracking-wide ${catStyle}">${escapeHtml(item.kategori)}</span>
                                    <span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[7.5px] leading-tight font-medium bg-gray-100 text-gray-600">
                                        <i class="fa-solid fa-users text-[6.5px] text-gray-400"></i>
                                        <span>${escapeHtml(audLabel)}</span>
                                    </span>
                                    <span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[7.5px] leading-tight font-medium border ${cooldownStyle}">
                                        <i class="fa-solid ${cooldownIcon} text-[6.5px]"></i>
                                        <span>${escapeHtml(cooldownText)}</span>
                                    </span>
                                </div>
                            ` : ''}
                        </div>
                        <h4 class="text-[11px] sm:text-[11.5px] font-bold text-gray-900 leading-snug tracking-tight mt-1">${escapeHtml(item.judul)}</h4>
                        <p class="text-[10px] sm:text-[10.5px] text-gray-700 mt-0.5 leading-relaxed whitespace-pre-line break-words">${linkifyInfoText(item.deskripsi, 'light')}</p>
                        ${photosHtml}
                        ${linksHtml}
                        ${buildThreadsActionBarHtml(item, profile, true)}
                    </div>
                </div>
            </div>

            <!-- Daftar Pesan Obrolan -->
            <div id="info-chat-messages" class="px-4 py-4 space-y-2.5">
                ${comments.length ? `
                    <div class="flex items-center gap-2 pb-1">
                        <span class="text-[10px] font-bold uppercase tracking-wider text-gray-400">Obrolan (${comments.length})</span>
                        <div class="h-px flex-1 bg-gray-200/80"></div>
                    </div>
                ` : ''}
                ${messagesHtml}
            </div>
        </div>

        <!-- Kolom Kirim Pesan -->
        <div id="info-chat-composer-bar" class="info-chat-composer-bar px-3.5 sm:px-4 py-2.5 sm:py-3 bg-white border-t border-gray-200 shrink-0">
            ${composerHtml}
        </div>
    `;

    const scrollBody = document.getElementById('info-chat-scroll-body');
    if (scrollBody) {
        if (_infoChatShouldScrollBottom) {
            scrollBody.scrollTop = scrollBody.scrollHeight;
            _infoChatShouldScrollBottom = false;
        } else {
            scrollBody.scrollTop = 0;
        }
    }
}

const INFO_READ_STORAGE_PREFIX = 'pantau_se_read_info_ids_v1:';

function getInformasiReaderKey() {
    const actor = (typeof getCurrentRosterActor === 'function') ? getCurrentRosterActor() : null;
    const prof = (typeof getActiveUserProfile === 'function') ? getActiveUserProfile() : null;
    const raw = actor?.nrp || prof?.nrp || prof?.key || actor?.nama || 'guest';
    return String(raw).trim().toLowerCase() || 'guest';
}

function getReadInformasiIdSet() {
    try {
        const raw = localStorage.getItem(INFO_READ_STORAGE_PREFIX + getInformasiReaderKey());
        if (!raw) return new Set();
        const arr = JSON.parse(raw);
        if (!Array.isArray(arr)) return new Set();
        return new Set(arr.map(x => String(x)));
    } catch (_) {
        return new Set();
    }
}

function saveReadInformasiIdSet(idSet) {
    try {
        const arr = Array.from(idSet).slice(-500);
        localStorage.setItem(INFO_READ_STORAGE_PREFIX + getInformasiReaderKey(), JSON.stringify(arr));
    } catch (_) { /* ignore storage quota */ }
}

function markVisibleInformasiAsRead(visibleItems = null) {
    const profile = getActiveUserProfile();
    const list = Array.isArray(visibleItems)
        ? visibleItems
        : informasiState.filter(item => isInfoVisibleToProfile(item, profile));
    if (!list.length) return;
    const readSet = getReadInformasiIdSet();
    let changed = false;
    list.forEach(item => {
        const key = String(item.id);
        if (!readSet.has(key)) {
            readSet.add(key);
            changed = true;
        }
    });
    if (changed) saveReadInformasiIdSet(readSet);
}

function getUnreadInformasiCount(visibleItems = null) {
    const profile = getActiveUserProfile();
    const list = Array.isArray(visibleItems)
        ? visibleItems
        : informasiState.filter(item => isInfoVisibleToProfile(item, profile));
    if (!list.length) return 0;
    const readSet = getReadInformasiIdSet();
    return list.reduce((acc, item) => acc + (readSet.has(String(item.id)) ? 0 : 1), 0);
}

function syncInformasiUnreadBadges(visibleItems = null) {
    const unreadCount = getUnreadInformasiCount(visibleItems);
    const badgeEl = document.getElementById('sidebar-informasi-badge');
    if (badgeEl) {
        if (unreadCount > 0) {
            badgeEl.textContent = unreadCount > 99 ? '99+' : String(unreadCount);
            badgeEl.classList.remove('hidden');
        } else {
            badgeEl.textContent = '';
            badgeEl.classList.add('hidden');
        }
    }
    const mobBadgeEl = document.getElementById('mobile-informasi-badge');
    if (mobBadgeEl) {
        if (unreadCount > 0) {
            mobBadgeEl.textContent = unreadCount > 99 ? '99+' : String(unreadCount);
            mobBadgeEl.classList.remove('hidden');
            mobBadgeEl.classList.add('inline-flex');
        } else {
            mobBadgeEl.textContent = '';
            mobBadgeEl.classList.add('hidden');
            mobBadgeEl.classList.remove('inline-flex');
        }
    }
    return unreadCount;
}

const expandedInfoDescIds = new Set();

function ensureBerandaDateFilterInput() {
    const catSel = document.getElementById('info-category-filter');
    if (!catSel || !catSel.parentNode) return document.getElementById('info-date-filter');
    let dateInp = document.getElementById('info-date-filter');
    if (!dateInp) {
        dateInp = document.createElement('input');
        dateInp.type = 'date';
        dateInp.id = 'info-date-filter';
        dateInp.title = 'Filter Tanggal Posting';
        dateInp.setAttribute('aria-label', 'Filter Tanggal Posting');
        dateInp.className = 'rounded-xl border border-gray-200 bg-gray-50 px-2.5 py-1.5 text-xs font-medium text-gray-700 focus:outline-none focus:ring-2 focus:ring-teal-500';
        dateInp.addEventListener('change', () => {
            renderInformasiSection();
            if (typeof syncMobileFilterTriggerDots === 'function') syncMobileFilterTriggerDots();
        });
        catSel.insertAdjacentElement('afterend', dateInp);
    }
    return dateInp;
}

function getInfoItemWitaDateIso(item) {
    if (item && item.createdAt) {
        const dt = new Date(item.createdAt);
        if (!isNaN(dt.getTime())) {
            const wita = new Date(dt.getTime() + (8 * 3600 * 1000));
            return wita.toISOString().slice(0, 10);
        }
    }
    const lbl = String(item?.createdAtLabel || '').trim();
    const m = lbl.match(/(\d{1,2})\s+([A-Za-z]{3,})\s+(\d{4})/);
    if (m) {
        const monMap = { jan: '01', feb: '02', mar: '03', apr: '04', mei: '05', may: '05', jun: '06', jul: '07', agu: '08', aug: '08', sep: '09', okt: '10', oct: '10', nov: '11', des: '12', dec: '12' };
        const mm = monMap[m[2].slice(0, 3).toLowerCase()];
        if (mm) return `${m[3]}-${mm}-${m[1].padStart(2, '0')}`;
    }
    return '';
}

function toggleInfoPostDesc(postId, forceExpand = null, event = null) {
    if (event && event.target && event.target.closest('a')) return;
    const idKey = String(postId);
    const pEl = document.getElementById(`info-desc-${idKey}`);
    const moreBtn = document.getElementById(`info-desc-more-${idKey}`);
    if (!pEl) return;
    if (forceExpand === false && pEl.dataset.canCollapse !== '1') return;
    const nextExpanded = (forceExpand === null) ? !expandedInfoDescIds.has(idKey) : Boolean(forceExpand);
    if (nextExpanded) {
        expandedInfoDescIds.add(idKey);
        pEl.classList.remove('info-desc-clamped');
        if (pEl.dataset.canCollapse === '1') pEl.classList.add('cursor-pointer');
        if (moreBtn) moreBtn.classList.add('hidden');
    } else {
        expandedInfoDescIds.delete(idKey);
        pEl.classList.add('info-desc-clamped');
        pEl.classList.remove('cursor-pointer');
        if (moreBtn && pEl.dataset.canCollapse === '1') moreBtn.classList.remove('hidden');
    }
}

function syncInfoDescClampOverflow() {
    document.querySelectorAll('[data-info-desc-id]').forEach((pEl) => {
        const idKey = pEl.getAttribute('data-info-desc-id');
        const moreBtn = document.getElementById(`info-desc-more-${idKey}`);
        if (!moreBtn) return;
        const wasExpanded = expandedInfoDescIds.has(idKey);
        if (wasExpanded) pEl.classList.add('info-desc-clamped');
        const overflows = (pEl.scrollHeight - pEl.clientHeight) > 3;
        if (wasExpanded) pEl.classList.remove('info-desc-clamped');
        pEl.dataset.canCollapse = overflows ? '1' : '0';
        if (overflows && !wasExpanded) {
            moreBtn.classList.remove('hidden');
            pEl.classList.remove('cursor-pointer');
        } else if (overflows && wasExpanded) {
            moreBtn.classList.add('hidden');
            pEl.classList.add('cursor-pointer');
        } else {
            moreBtn.classList.add('hidden');
            pEl.classList.remove('cursor-pointer');
        }
    });
}

function ensureMobileInfoAddFabDom() {
    if (typeof document === 'undefined') return null;
    let fab = document.getElementById('mob-info-add-fab');
    if (fab) return fab;
    fab = document.createElement('button');
    fab.id = 'mob-info-add-fab';
    fab.type = 'button';
    fab.title = 'Tambah Informasi';
    fab.setAttribute('aria-label', 'Tambah Informasi');
    fab.setAttribute('onclick', 'openInformasiModal()');
    fab.className = 'mob-info-add-fab';
    fab.innerHTML = '<i class="fa-solid fa-plus"></i>';
    document.body.appendChild(fab);
    return fab;
}

function syncMobileInfoAddFab() {
    const fab = ensureMobileInfoAddFabDom();
    if (!fab) return;
    const isMob = typeof window !== 'undefined' && window.innerWidth < 1024;
    const profile = typeof getActiveUserProfile === 'function' ? getActiveUserProfile() : null;
    const isAdmin = Boolean(profile && profile.type === 'admin');
    const isOnBerandaFeed = (typeof currentSection !== 'undefined' && currentSection === 'informasi')
        && (typeof activeInfoChatId === 'undefined' || activeInfoChatId === null);
    const navHidden = document.body.classList.contains('mob-dock-is-hidden');
    const shouldShow = isMob && isAdmin && isOnBerandaFeed && navHidden;
    fab.classList.toggle('is-visible', shouldShow);
}
window.syncMobileInfoAddFab = syncMobileInfoAddFab;

const BERANDA_PINS_STORAGE_KEY = 'pantau_se_beranda_pins_v1';
const MAX_BERANDA_PINS = 3;
let berandaPinnedItemsState = [];
let berandaPinsLoaded = false;

function ensureBerandaPinsLoaded() {
    if (berandaPinsLoaded) return;
    berandaPinsLoaded = true;
    try {
        const raw = localStorage.getItem(BERANDA_PINS_STORAGE_KEY);
        if (raw) {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) {
                berandaPinnedItemsState = parsed
                    .filter(x => x && typeof x.key === 'string' && x.key.trim())
                    .slice(0, MAX_BERANDA_PINS);
            }
        }
    } catch (_) { /* abaikan */ }
}

function saveBerandaPinsLocal() {
    try {
        localStorage.setItem(BERANDA_PINS_STORAGE_KEY, JSON.stringify(berandaPinnedItemsState));
    } catch (_) { /* abaikan */ }
}

function getActiveValidBerandaPins() {
    ensureBerandaPinsLoaded();
    const infoIds = new Set((Array.isArray(informasiState) ? informasiState : []).map(i => `info::${i.id}`));
    const openFormIds = new Set(
        (typeof formSeState !== 'undefined' && Array.isArray(formSeState) ? formSeState : [])
            .filter(f => f && f.status === 'open' && f.show_on_beranda)
            .map(f => `form::${f.id}`)
    );
    // Hanya buang pin bila data sumber sudah termuat dan item benar-benar hilang/ditutup
    const infoLoaded = infoIds.size > 0;
    const formLoaded = typeof formSeState !== 'undefined' && Array.isArray(formSeState) && formSeState.length > 0;
    return berandaPinnedItemsState.filter(p => {
        if (!p || !p.key) return false;
        if (p.key.startsWith('info::')) return !infoLoaded || infoIds.has(p.key);
        if (p.key.startsWith('form::')) return !formLoaded || openFormIds.has(p.key);
        return false;
    });
}

function getBerandaPinTimestamp(pinKey) {
    const active = getActiveValidBerandaPins();
    const found = active.find(p => p.key === pinKey);
    return found ? (Number(found.pinnedAt) || 1) : 0;
}

function toggleBerandaPin(pinKey) {
    const key = String(pinKey || '').trim();
    if (!key) return;
    ensureBerandaPinsLoaded();
    const active = getActiveValidBerandaPins();
    const existsIdx = active.findIndex(p => p.key === key);

    let nextPins;
    let actionMsg = '';
    if (existsIdx >= 0) {
        nextPins = active.filter(p => p.key !== key);
        actionMsg = 'Pin postingan dilepas.';
    } else {
        if (active.length >= MAX_BERANDA_PINS) {
            if (typeof showToast === 'function') {
                showToast(`Maksimal hanya ${MAX_BERANDA_PINS} postingan yang bisa di-pin. Lepas salah satu pin terlebih dahulu.`, 'warning');
            }
            return;
        }
        nextPins = [{ key, pinnedAt: Date.now() }, ...active].slice(0, MAX_BERANDA_PINS);
        actionMsg = `Postingan disematkan ke paling atas (${nextPins.length}/${MAX_BERANDA_PINS}).`;
    }

    berandaPinnedItemsState = nextPins;
    saveBerandaPinsLocal();
    if (typeof pushBerandaPinsToSupabase === 'function') {
        pushBerandaPinsToSupabase(berandaPinnedItemsState);
    }
    if (typeof renderInformasiSection === 'function') renderInformasiSection();
    if (typeof showToast === 'function') showToast(actionMsg, 'success');
}
window.toggleBerandaPin = toggleBerandaPin;

function hydrateBerandaPinsFromConfigRow(rawJson) {
    ensureBerandaPinsLoaded();
    try {
        const parsed = JSON.parse(String(rawJson || '[]'));
        if (Array.isArray(parsed)) {
            berandaPinnedItemsState = parsed
                .filter(x => x && typeof x.key === 'string' && x.key.trim())
                .slice(0, MAX_BERANDA_PINS);
            saveBerandaPinsLocal();
            if (typeof currentSection !== 'undefined' && currentSection === 'informasi' && typeof renderInformasiSection === 'function') {
                renderInformasiSection();
            }
        }
    } catch (_) { /* abaikan */ }
}
window.hydrateBerandaPinsFromConfigRow = hydrateBerandaPinsFromConfigRow;

function closeAllBerandaPostMenus() {
    document.querySelectorAll('[data-beranda-post-menu]').forEach(el => el.classList.add('hidden'));
}
window.closeAllBerandaPostMenus = closeAllBerandaPostMenus;

function toggleBerandaPostMenu(menuId, event) {
    if (event) event.stopPropagation();
    const menu = document.getElementById(menuId);
    if (!menu) return;
    const willOpen = menu.classList.contains('hidden');
    closeAllBerandaPostMenus();
    if (willOpen) menu.classList.remove('hidden');
}
window.toggleBerandaPostMenu = toggleBerandaPostMenu;

if (typeof document !== 'undefined' && !window._pantauBerandaPostMenuOutsideBound) {
    window._pantauBerandaPostMenuOutsideBound = true;
    document.addEventListener('click', (e) => {
        if (!e.target?.closest?.('[data-beranda-post-menu-wrap]')) {
            closeAllBerandaPostMenus();
        }
    });
}

function parseBerandaPostTimeMs(raw) {
    if (!raw) return 0;
    if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
    const ms = Date.parse(String(raw));
    return Number.isFinite(ms) ? ms : 0;
}

function renderInformasiSection() {
    syncMobileInfoAddFab();
    const feedView = document.getElementById('informasi-feed-view');
    const chatView = document.getElementById('informasi-chat-view');
    const container = document.getElementById('informasi-list-container');
    const profile = getActiveUserProfile();
    const isAdmin = profile.type === 'admin';
    const canEdit = isAdmin || profile.type === 'gl' || profile.type === 'section';

    const visibleAll = informasiState.filter(item => isInfoVisibleToProfile(item, profile));
    if (typeof currentSection !== 'undefined' && currentSection === 'informasi') {
        markVisibleInformasiAsRead(visibleAll);
    }
    syncInformasiUnreadBadges(visibleAll);

    // Jika sedang membuka ruang obrolan salah satu informasi
    const activeItem = activeInfoChatId !== null
        ? visibleAll.find(i => Number(i.id) === Number(activeInfoChatId))
        : null;

    if (activeItem && chatView && feedView) {
        feedView.classList.add('hidden');
        feedView.classList.remove('flex');
        chatView.classList.remove('hidden');
        chatView.classList.add('flex');
        renderInformasiChatRoom(activeItem, profile);
        const titleEl = document.getElementById('header-page-title');
        if (titleEl && currentSection === 'informasi') titleEl.textContent = 'Beranda › Obrolan';
        syncInfoCooldownTicker();
        return;
    }

    activeInfoChatId = null;
    if (feedView && chatView) {
        feedView.classList.remove('hidden');
        feedView.classList.add('flex');
        chatView.classList.add('hidden');
        chatView.classList.remove('flex');
    }
    const titleEl = document.getElementById('header-page-title');
    if (titleEl && currentSection === 'informasi') titleEl.textContent = 'Beranda';
    if (!container) return;

    ensureBerandaDateFilterInput();
    const query = (document.getElementById('info-search')?.value || '').trim().toLowerCase();
    window._pantauInsideRenderInfoFeed = true;
    try {
        if (typeof renderBerandaFormSeCards === 'function') {
            renderBerandaFormSeCards(query);
        }
    } finally {
        window._pantauInsideRenderInfoFeed = false;
    }
    const catFilter = document.getElementById('info-category-filter')?.value || 'all';
    const dateFilter = String(document.getElementById('info-date-filter')?.value || '').trim();

    const filtered = visibleAll.filter(item => {
        if (catFilter !== 'all' && item.kategori !== catFilter) return false;
        if (dateFilter && getInfoItemWitaDateIso(item) !== dateFilter) return false;
        if (!query) return true;
        const audText = item.audiensAll ? 'semua karyawan' : (item.audiens || []).join(' ').toLowerCase();
        return (
            String(item.judul || '').toLowerCase().includes(query) ||
            String(item.deskripsi || '').toLowerCase().includes(query) ||
            String(item.kategori || '').toLowerCase().includes(query) ||
            audText.includes(query)
        );
    });

    const formSeCandidates = (catFilter === 'all' && typeof getBerandaFormSeCandidates === 'function')
        ? getBerandaFormSeCandidates(query, dateFilter)
        : [];

    const unifiedFeed = [
        ...filtered.map(item => ({
            kind: 'info',
            pinKey: `info::${item.id}`,
            pinnedAt: getBerandaPinTimestamp(`info::${item.id}`),
            createdAtMs: parseBerandaPostTimeMs(item.createdAt || item.created_at) || Number(item.id) || 0,
            item
        })),
        ...formSeCandidates.map(form => ({
            kind: 'form',
            pinKey: `form::${form.id}`,
            pinnedAt: getBerandaPinTimestamp(`form::${form.id}`),
            createdAtMs: parseBerandaPostTimeMs(form.created_at) || 0,
            form
        }))
    ];

    // Urutan: 1) Postingan yang di-PIN (maks 3) paling atas, 2) Postingan terbaru berdasarkan waktu pembuatan
    unifiedFeed.sort((a, b) => {
        const aPin = a.pinnedAt > 0 ? 1 : 0;
        const bPin = b.pinnedAt > 0 ? 1 : 0;
        if (aPin !== bPin) return bPin - aPin;
        if (aPin && bPin && a.pinnedAt !== b.pinnedAt) return b.pinnedAt - a.pinnedAt;
        return (b.createdAtMs || 0) - (a.createdAtMs || 0);
    });

    if (!unifiedFeed.length) {
        container.innerHTML = `
                    <div class="py-12 text-center space-y-2">
                        <div class="w-10 h-10 rounded-full bg-gray-100 text-gray-400 flex items-center justify-center mx-auto">
                            <i class="fa-solid fa-house"></i>
                        </div>
                        <p class="text-xs font-semibold text-gray-600">Tidak ada informasi tersedia.</p>
                        ${isAdmin ? `<button type="button" onclick="openInformasiModal()" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-teal-50 text-teal-700 text-xs font-semibold hover:bg-teal-100"><i class="fa-solid fa-plus"></i> Tambah Informasi Baru</button>` : ''}
                    </div>
                `;
        syncInfoCooldownTicker();
        return;
    }

    container.innerHTML = unifiedFeed.map(entry => {
        const isPinned = entry.pinnedAt > 0;
        if (entry.kind === 'form') {
            return typeof buildBerandaFormSePostCardHtml === 'function'
                ? buildBerandaFormSePostCardHtml(entry.form, isPinned)
                : '';
        }
        const item = entry.item;
        ensureInfoSocialState(item);
        const catStyle = INFO_CATEGORY_BADGE[item.kategori] || 'bg-gray-100 text-gray-700';
        const audLabel = item.audiensAll ? 'Semua Karyawan' : (item.audiens && item.audiens.length ? item.audiens.join(', ') : '-');
        const cooldownText = formatInfoCooldownLabel(item);
        const cooldownStyle = !item.chatEnabled
            ? 'bg-red-50 text-red-600 border-red-200'
            : (getInfoCooldownMs(item) > 0 ? 'bg-amber-50 text-amber-700 border-amber-200' : 'bg-emerald-50 text-emerald-700 border-emerald-200');
        const cooldownIcon = !item.chatEnabled ? 'fa-comment-slash' : (getInfoCooldownMs(item) > 0 ? 'fa-clock' : 'fa-comments');

        const legacyLinks = getUnembeddedLegacyInfoLinks(item);
        const linksHtml = legacyLinks.length
            ? `<div class="flex flex-wrap items-center gap-1 mt-1.5">
                        ${legacyLinks.map(lnk => `
                            <a href="${escapeHtml(lnk.url)}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-gray-50 hover:bg-teal-50 border border-gray-200 hover:border-teal-200 text-[8.5px] font-medium text-teal-700 transition-colors">
                                <i class="fa-solid fa-link text-[7.5px]"></i>
                                <span>${escapeHtml(lnk.label || lnk.url)}</span>
                                <i class="fa-solid fa-arrow-up-right-from-square text-[7px] opacity-70"></i>
                            </a>
                        `).join('')}
                    </div>`
            : '';

        const comments = Array.isArray(item.comments) ? item.comments : [];
        const commentCount = comments.length;
        const editedMeta = item.editedBy ? ` · Diedit ${escapeHtml(resolveInfoPostAuthorForViewer(item.editedBy))}` : '';
        const authorName = resolveInfoPostAuthorForViewer(item.createdBy);
        const authorInitials = getInfoAuthorInitials(authorName);
        const catDot = getInfoCategoryDotColor(item.kategori);
        const uniqueReplyAuthors = [];
        comments.forEach(c => {
            const init = getInfoAuthorInitials(c.authorName);
            if (!uniqueReplyAuthors.includes(init)) uniqueReplyAuthors.push(init);
        });
        const miniReplyAvatarsHtml = uniqueReplyAuthors.slice(0, 2).map((init, idx) =>
            `<span class="w-3.5 h-3.5 rounded-full ${idx === 0 ? 'bg-slate-600' : 'bg-teal-600'} text-white text-[6px] font-bold inline-flex items-center justify-center ring-1 ring-white ${idx > 0 ? '-ml-1' : ''}">${escapeHtml(init)}</span>`
        ).join('');

        const photosHtml = buildInformasiPhotosGalleryHtml(item, false);
        const isPendingSync = Boolean(item._pendingSync || Number(item.id) >= 1e12);
        const adminBadgesRowHtml = (isAdmin || isPendingSync || isPinned) ? `
                                        <div class="flex flex-wrap items-center gap-1 mt-1">
                                            ${isPinned ? `
                                                <span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[7.5px] leading-tight font-bold uppercase tracking-wide bg-amber-50 text-amber-700 border border-amber-200/90">
                                                    <i class="fa-solid fa-thumbtack text-[6.5px]"></i>
                                                    <span>Disematkan</span>
                                                </span>
                                            ` : ''}
                                            ${isAdmin ? `
                                                <span class="px-1.5 py-0.5 rounded-full text-[7.5px] leading-tight font-bold tracking-wide ${catStyle}">${escapeHtml(item.kategori)}</span>
                                                <span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[7.5px] leading-tight font-medium bg-gray-100 text-gray-600">
                                                    <i class="fa-solid fa-users text-[6.5px] text-gray-400"></i>
                                                    <span>${escapeHtml(audLabel)}</span>
                                                </span>
                                                <span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[7.5px] leading-tight font-medium border ${cooldownStyle}">
                                                    <i class="fa-solid ${cooldownIcon} text-[6.5px]"></i>
                                                    <span>${escapeHtml(cooldownText)}</span>
                                                </span>
                                            ` : ''}
                                            ${isPendingSync ? `
                                                <button type="button" onclick="if(typeof syncBerandaFromSupabase==='function'){syncBerandaFromSupabase({deltaOnly:false});}" title="Belum tersinkron ke server · klik untuk kirim ulang" class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[7.5px] leading-tight font-semibold bg-amber-50 text-amber-700 border border-amber-200 hover:bg-amber-100">
                                                    <i class="fa-solid fa-cloud-arrow-up text-[6.5px]"></i>
                                                    <span>Menunggu Sinkron</span>
                                                </button>
                                            ` : ''}
                                        </div>` : '';

        return `
                    <article id="info-post-${item.id}" class="px-3.5 sm:px-5 py-3 bg-white hover:bg-gray-50/40 transition-colors">
                        <div class="flex items-start gap-2.5 max-w-4xl">
                            <!-- Kolom Kiri: Avatar Penulis & Garis Thread -->
                            <div class="w-7 shrink-0 flex flex-col items-center self-stretch">
                                <div class="relative w-7 h-7 rounded-full bg-teal-700 text-white flex items-center justify-center font-bold text-[9px] shadow-xs shrink-0">
                                    ${escapeHtml(authorInitials)}
                                    <span class="absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full ${catDot} ring-2 ring-white" title="${escapeHtml(item.kategori)}"></span>
                                </div>
                                ${commentCount > 0 ? `
                                    <div class="w-[1.5px] flex-1 bg-gray-200/90 rounded-full my-1.5 min-h-[14px]"></div>
                                    <button type="button" onclick="openInfoChatRoom(${item.id})" class="flex items-center justify-center hover:opacity-80 transition-opacity" title="Lihat ${commentCount} balasan">
                                        ${miniReplyAvatarsHtml}
                                    </button>
                                ` : ''}
                            </div>

                            <!-- Kolom Kanan: Header, Badge Kecil (Khusus Admin), Isi Informasi, Foto, & Action Bar -->
                            <div class="flex-1 min-w-0">
                                <div class="flex items-start justify-between gap-2">
                                    <div class="min-w-0">
                                        <div class="flex flex-wrap items-center gap-1">
                                            <span class="text-[10px] font-bold text-gray-900 leading-none">${escapeHtml(authorName)}</span>
                                            <i class="fa-solid fa-circle-check text-teal-600 text-[8.5px]" title="Resmi Support Equipment"></i>
                                            <span class="text-[8.5px] text-gray-400 leading-none">${escapeHtml(item.createdAtLabel)}${editedMeta}</span>
                                        </div>
                                        ${adminBadgesRowHtml}
                                    </div>

                                    ${(isAdmin || canEdit) ? `
                                        <div class="relative shrink-0" data-beranda-post-menu-wrap>
                                            <button type="button" onclick="toggleBerandaPostMenu('beranda-menu-info-${Number(item.id)}', event)"
                                                class="w-7 h-7 rounded-full hover:bg-gray-100 text-gray-400 hover:text-gray-700 inline-flex items-center justify-center transition-colors cursor-pointer"
                                                title="Menu Opsi Postingan">
                                                <i class="fa-solid fa-ellipsis-vertical text-xs"></i>
                                            </button>
                                            <div id="beranda-menu-info-${Number(item.id)}" data-beranda-post-menu
                                                class="hidden absolute right-0 top-full mt-1 w-44 rounded-xl bg-white border border-gray-200 shadow-xl py-1 z-40">
                                                ${isAdmin ? `
                                                    <button type="button" onclick="closeAllBerandaPostMenus(); toggleBerandaPin('info::${Number(item.id)}')"
                                                        class="w-full px-3 py-2 text-left text-[11px] font-semibold ${isPinned ? 'text-amber-600' : 'text-gray-700'} hover:bg-gray-50 flex items-center gap-2 transition-colors cursor-pointer">
                                                        <i class="fa-solid fa-thumbtack text-[10px] w-3.5 text-center ${isPinned ? 'text-amber-500' : 'text-gray-400'}"></i>
                                                        <span>${isPinned ? 'Lepas Sematan' : 'Sematkan ke Atas'}</span>
                                                    </button>
                                                ` : ''}
                                                ${canEdit ? `
                                                    <button type="button" onclick="closeAllBerandaPostMenus(); openInformasiModal(${item.id})"
                                                        class="w-full px-3 py-2 text-left text-[11px] font-semibold text-gray-700 hover:bg-gray-50 flex items-center gap-2 transition-colors cursor-pointer">
                                                        <i class="fa-solid fa-pen-to-square text-[10px] w-3.5 text-center text-teal-600"></i>
                                                        <span>Edit Postingan</span>
                                                    </button>
                                                ` : ''}
                                                ${isAdmin ? `
                                                    <div class="my-1 border-t border-gray-100"></div>
                                                    <button type="button" onclick="closeAllBerandaPostMenus(); confirmDeleteInformasi(${item.id})"
                                                        class="w-full px-3 py-2 text-left text-[11px] font-semibold text-red-600 hover:bg-red-50 flex items-center gap-2 transition-colors cursor-pointer">
                                                        <i class="fa-solid fa-trash-can text-[10px] w-3.5 text-center"></i>
                                                        <span>Hapus Postingan</span>
                                                    </button>
                                                ` : ''}
                                            </div>
                                        </div>
                                    ` : ''}
                                </div>

                                <!-- Konten Postingan (Proporsional & Kompak; clamp 9 baris + Selengkapnya...) -->
                                <h4 class="text-[11px] sm:text-[11.5px] font-bold text-gray-900 leading-snug tracking-tight mt-1.5">${escapeHtml(item.judul)}</h4>
                                <p id="info-desc-${item.id}" data-info-desc-id="${item.id}" onclick="if(expandedInfoDescIds.has('${item.id}')) toggleInfoPostDesc('${item.id}', false, event)" class="text-[10px] sm:text-[10.5px] text-gray-700 mt-0.5 leading-relaxed whitespace-pre-line break-words ${expandedInfoDescIds.has(String(item.id)) ? 'cursor-pointer' : 'info-desc-clamped'}">${linkifyInfoText(item.deskripsi, 'light')}</p>
                                <button type="button" id="info-desc-more-${item.id}" onclick="toggleInfoPostDesc('${item.id}', true, event)" class="hidden mt-0.5 text-[10px] sm:text-[10.5px] font-semibold text-teal-600 hover:underline focus:outline-none">Selengkapnya...</button>
                                ${photosHtml}
                                ${linksHtml}

                                <!-- Bar Aksi Bawah (Like, Obrolan, Share) -->
                                ${buildThreadsActionBarHtml(item, profile, false)}

                                ${commentCount > 0 ? `
                                    <div class="mt-0.5 flex items-center gap-1.5 text-[8.5px] text-gray-400">
                                        <button type="button" onclick="openInfoChatRoom(${item.id})" class="hover:text-gray-700 hover:underline transition-colors">
                                            ${commentCount} balasan · ${item.chatEnabled ? 'Lihat obrolan' : 'Obrolan dikunci'}
                                        </button>
                                    </div>
                                ` : ''}
                            </div>
                        </div>
                    </article>
                `;
    }).join('');

    syncInfoCooldownTicker();
    requestAnimationFrame(syncInfoDescClampOverflow);
}

function openInfoChatRoom(infoId) {
    _infoChatShouldScrollBottom = false;
    if (typeof navigateTo === 'function') {
        navigateTo('informasi', String(Number(infoId)));
    } else {
        activeInfoChatId = Number(infoId);
        renderInformasiSection();
    }
    if (window.innerWidth >= 1024) {
        const input = document.getElementById(`info-comment-input-${Number(infoId)}`);
        if (input) input.focus();
    }
}

function closeInfoChatRoom() {
    if (typeof handleMobileAppBack === 'function' && typeof _pantauHistoryDepth !== 'undefined' && _pantauHistoryDepth > 0 && currentSection === 'informasi' && activeInfoChatId !== null) {
        handleMobileAppBack();
        return;
    }
    if (typeof navigateTo === 'function') {
        navigateTo('informasi');
    } else {
        activeInfoChatId = null;
        renderInformasiSection();
    }
}

function toggleInfoComments(infoId) {
    openInfoChatRoom(infoId);
}

function submitInfoComment(event, infoId) {
    event.preventDefault();
    const item = informasiState.find(i => Number(i.id) === Number(infoId));
    if (!item) return;

    const profile = getActiveUserProfile();
    if (!item.chatEnabled) {
        showToast('Obrolan pada informasi ini sedang dinonaktifkan oleh Admin.', 'error');
        return;
    }

    const remainingMs = getRemainingCommentWaitMs(item, profile);
    if (remainingMs > 0) {
        showToast(`Jeda chat aktif. Tunggu ${formatCountdownClock(remainingMs)} lagi.`, 'error');
        return;
    }

    const input = document.getElementById(`info-comment-input-${infoId}`);
    const text = String(input?.value || '').trim();
    if (!text) return;

    if (!Array.isArray(item.comments)) item.comments = [];
    const commentObj = {
        id: Date.now(),
        authorKey: profile.key,
        authorName: profile.nama,
        authorRole: profile.jabatan,
        authorType: profile.type,
        text,
        timeLabel: formatNowWitaLabel().replace('Hari ini, ', ''),
        _pendingSync: true
    };
    item.comments.push(commentObj);
    if (typeof persistBerandaCacheNow === 'function') persistBerandaCacheNow();

    if (profile.type !== 'admin' && getInfoCooldownMs(item) > 0) {
        infoCommentCooldowns[`${infoId}::${profile.key}`] = Date.now();
    }

    activeInfoChatId = Number(infoId);
    _infoChatShouldScrollBottom = true;
    renderInformasiSection();
    const nextInput = document.getElementById(`info-comment-input-${infoId}`);
    if (nextInput) nextInput.focus();

    // Kirim realtime ke Supabase + Broadcast ke seluruh audiens online
    if (typeof pushInformasiCommentToSupabase === 'function') {
        pushInformasiCommentToSupabase(item.id, commentObj).then((saved) => {
            if (saved && saved.id) {
                commentObj.id = Number(saved.id);
                delete commentObj._pendingSync;
                if (typeof persistBerandaCacheNow === 'function') persistBerandaCacheNow();
                if (typeof renderInformasiSection === 'function') renderInformasiSection();
            }
        }).catch(() => { });
    }
}

function deleteInfoComment(infoId, commentId) {
    if (getActiveUserProfile().type !== 'admin') {
        showToast('Hanya Admin yang dapat menghapus komentar.', 'error');
        return;
    }
    const item = informasiState.find(i => Number(i.id) === Number(infoId));
    if (!item || !Array.isArray(item.comments)) return;
    const targetComment = item.comments.find(c => Number(c.id) === Number(commentId));
    if (!targetComment) return;
    const performDelete = () => {
        const targetItem = informasiState.find(i => Number(i.id) === Number(infoId));
        if (!targetItem || !Array.isArray(targetItem.comments)) return;
        targetItem.comments = targetItem.comments.filter(c => Number(c.id) !== Number(commentId));
        if (typeof persistBerandaCacheNow === 'function') persistBerandaCacheNow();
        renderInformasiSection();
        if (typeof deleteInformasiCommentFromSupabase === 'function') {
            deleteInformasiCommentFromSupabase(infoId, commentId);
        }
        showToast('Komentar dihapus oleh Admin.', 'success');
    };
    if (typeof openConfirmDeleteModal === 'function') {
        openConfirmDeleteModal({
            title: 'Hapus Komentar?',
            message: `Apakah Anda yakin ingin menghapus komentar dari <strong>${escapeHtml(targetComment.authorName || targetComment.author || 'pengguna')}</strong>?`,
            confirmText: 'Ya, Hapus',
            confirmIcon: 'fa-trash-can',
            onConfirm: performDelete
        });
    } else if (window.confirm(`Hapus komentar dari ${targetComment.authorName || targetComment.author || 'pengguna'}?`)) {
        performDelete();
    }
}

function toggleAllInfoAudience(checked) {
    document.querySelectorAll('.info-audience-checkbox').forEach(cb => {
        cb.checked = Boolean(checked);
    });
}

function onSpecificInfoAudienceChange() {
    const allCbs = Array.from(document.querySelectorAll('.info-audience-checkbox'));
    const allChecked = allCbs.length > 0 && allCbs.every(cb => cb.checked);
    const allCb = document.getElementById('info-audience-all');
    if (allCb) allCb.checked = allChecked;
}

function addInfoLinkRow(url = '', label = '') {
    const container = document.getElementById('info-links-container');
    if (!container) return;
    const row = document.createElement('div');
    row.className = 'info-link-row grid grid-cols-1 sm:grid-cols-12 gap-2 items-center';
    row.innerHTML = `
                <input type="text" class="info-link-label sm:col-span-5 px-2.5 py-1.5 rounded-xl border border-gray-200 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-teal-500" placeholder="Judul link (opsional)" value="${escapeHtml(label)}">
                <input type="text" class="info-link-url sm:col-span-6 px-2.5 py-1.5 rounded-xl border border-gray-200 bg-white text-xs font-mono focus:outline-none focus:ring-2 focus:ring-teal-500" placeholder="https://contoh-link.com/dokumen" value="${escapeHtml(url)}">
                <button type="button" onclick="removeInfoLinkRow(this)" class="sm:col-span-1 w-full sm:w-7 h-7 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 flex items-center justify-center shrink-0" title="Hapus baris link">
                    <i class="fa-solid fa-xmark text-xs"></i>
                </button>
            `;
    container.appendChild(row);
}

function removeInfoLinkRow(btn) {
    const row = btn?.closest?.('.info-link-row');
    if (!row) return;
    const performRemove = () => {
        if (row && row.isConnected) row.remove();
    };
    if (typeof openConfirmDeleteModal === 'function') {
        openConfirmDeleteModal({
            title: 'Hapus Baris Tautan?',
            message: 'Apakah Anda yakin ingin menghapus baris tautan ini?',
            confirmText: 'Ya, Hapus',
            confirmIcon: 'fa-trash-can',
            onConfirm: performRemove
        });
    } else if (window.confirm('Apakah Anda yakin ingin menghapus baris tautan ini?')) {
        performRemove();
    }
}

function toggleInfoChatCooldownFields() {
    const enabled = Boolean(document.getElementById('info-chat-enabled')?.checked);
    const wrap = document.getElementById('info-cooldown-wrap');
    if (wrap) {
        wrap.classList.toggle('opacity-50', !enabled);
        wrap.classList.toggle('pointer-events-none', !enabled);
    }
}

function setInfoCooldownPreset(value, unit, enabled) {
    const enabledEl = document.getElementById('info-chat-enabled');
    const valEl = document.getElementById('info-cooldown-value');
    const unitEl = document.getElementById('info-cooldown-unit');
    if (enabledEl) enabledEl.checked = enabled;
    if (valEl) valEl.value = String(value);
    if (unitEl) unitEl.value = unit;
    toggleInfoChatCooldownFields();
}

function openInformasiModal(infoId = null) {
    const profile = getActiveUserProfile();
    const isAdmin = profile.type === 'admin';
    const isGl = profile.type === 'gl' || profile.type === 'section';

    if (!infoId && !isAdmin) {
        showToast('Hanya Admin yang dapat menambahkan informasi baru.', 'error');
        return;
    }
    if (infoId && !isAdmin && !isGl) {
        showToast('Hanya Admin atau Group Leader yang dapat mengedit informasi.', 'error');
        return;
    }

    const modal = document.getElementById('modal-informasi');
    const form = document.getElementById('form-informasi');
    if (!modal || !form) return;
    form.reset();

    const item = infoId ? informasiState.find(i => i.id === infoId) : null;
    document.getElementById('info-edit-id').value = item ? String(item.id) : '';
    document.getElementById('modal-info-title').textContent = item ? 'Edit Informasi' : 'Tambah Informasi Baru';
    document.getElementById('modal-info-subtitle').textContent = item
        ? (isAdmin ? 'Perbarui konten, audiens target, foto, & pembatasan chat' : 'Mode Group Leader: edit keterangan, judul, deskripsi, & lampiran foto')
        : 'Bagikan pengumuman beserta audiens target, foto, & pembatasan chat';
    document.getElementById('btn-submit-info-text').textContent = item ? 'Simpan Perubahan' : 'Bagikan Informasi';

    infoModalRemovedPhotos = [];
    const photoStatusEl = document.getElementById('info-photo-upload-status');
    if (photoStatusEl) {
        photoStatusEl.textContent = '';
        photoStatusEl.classList.add('hidden');
    }

    if (item) {
        document.getElementById('info-kategori').value = item.kategori;
        document.getElementById('info-judul').value = item.judul;
        // Jika informasi lama pernah punya lampiran link terpisah yang belum ada di deskripsi, gabungkan otomatis ke deskripsi
        const legacyUnembedded = getUnembeddedLegacyInfoLinks(item);
        const descWithLegacy = legacyUnembedded.length
            ? `${String(item.deskripsi || '').trim()}\n\n${legacyUnembedded.map(l => (l.label && l.label !== l.url ? `${l.label}\n${l.url}` : l.url)).join('\n')}`
            : String(item.deskripsi || '');
        document.getElementById('info-deskripsi').value = descWithLegacy;
        const isAllAud = Boolean(item.audiensAll);
        document.getElementById('info-audience-all').checked = isAllAud;
        document.querySelectorAll('.info-audience-checkbox').forEach(cb => {
            cb.checked = isAllAud || (Array.isArray(item.audiens) && item.audiens.includes(cb.value));
        });
        onSpecificInfoAudienceChange();
        infoModalPhotos = getInformasiPhotos(item).map(p => ({ ...p, isNew: false, dataUrl: '' }));
        document.getElementById('info-chat-enabled').checked = Boolean(item.chatEnabled);
        document.getElementById('info-cooldown-value').value = String(item.chatCooldownValue || 0);
        document.getElementById('info-cooldown-unit').value = item.chatCooldownUnit || 'minutes';
    } else {
        document.getElementById('info-kategori').value = 'OPERASIONAL';
        document.getElementById('info-audience-all').checked = true;
        document.querySelectorAll('.info-audience-checkbox').forEach(cb => { cb.checked = true; });
        infoModalPhotos = [];
        document.getElementById('info-chat-enabled').checked = true;
        document.getElementById('info-cooldown-value').value = '0';
        document.getElementById('info-cooldown-unit').value = 'minutes';
    }
    renderInfoModalPhotosPreview();

    // Kunci kontrol pembatasan audiens, slow mode chat & hapus bila user adalah GL (hanya Admin)
    const lockAdminControls = !isAdmin;
    const audAllEl = document.getElementById('info-audience-all');
    if (audAllEl) audAllEl.disabled = lockAdminControls;
    document.querySelectorAll('.info-audience-checkbox').forEach(cb => { cb.disabled = lockAdminControls; });
    document.getElementById('info-audience-lock-note')?.classList.toggle('hidden', !lockAdminControls);

    const chatEnabledEl = document.getElementById('info-chat-enabled');
    const cooldownValEl = document.getElementById('info-cooldown-value');
    const cooldownUnitEl = document.getElementById('info-cooldown-unit');
    if (chatEnabledEl) chatEnabledEl.disabled = lockAdminControls;
    if (cooldownValEl) cooldownValEl.disabled = lockAdminControls;
    if (cooldownUnitEl) cooldownUnitEl.disabled = lockAdminControls;
    document.querySelectorAll('#info-cooldown-wrap button').forEach(btn => { btn.disabled = lockAdminControls; });
    document.getElementById('info-chat-lock-note')?.classList.toggle('hidden', !lockAdminControls);

    const delBtn = document.getElementById('btn-delete-informasi');
    if (delBtn) {
        const showDelete = Boolean(item && isAdmin);
        delBtn.classList.toggle('hidden', !showDelete);
        delBtn.classList.toggle('inline-flex', showDelete);
    }

    toggleInfoChatCooldownFields();
    modal.classList.remove('hidden');
    modal.classList.add('flex');
}

function closeInformasiModal() {
    const modal = document.getElementById('modal-informasi');
    if (modal) {
        modal.classList.add('hidden');
        modal.classList.remove('flex');
    }
}

async function handleInformasiSubmit(event) {
    event.preventDefault();
    const profile = getActiveUserProfile();
    const isAdmin = profile.type === 'admin';
    const editId = Number(document.getElementById('info-edit-id').value) || 0;

    if (!editId && !isAdmin) {
        showToast('Hanya Admin yang dapat menambahkan informasi baru.', 'error');
        return;
    }
    if (editId && !isAdmin && profile.type !== 'gl' && profile.type !== 'section') {
        showToast('Hanya Admin, Section, atau Group Leader yang dapat mengedit informasi.', 'error');
        return;
    }

    const kategori = document.getElementById('info-kategori').value;
    const judul = document.getElementById('info-judul').value.trim();
    const deskripsi = document.getElementById('info-deskripsi').value.trim();
    const allAudCbs = Array.from(document.querySelectorAll('.info-audience-checkbox'));
    const audiens = allAudCbs
        .filter(cb => cb.checked)
        .map(cb => cb.value);
    const audiensAll = Boolean(document.getElementById('info-audience-all').checked) ||
        (allAudCbs.length > 0 && audiens.length === allAudCbs.length);

    if (!judul || !deskripsi) {
        showToast('Judul dan deskripsi informasi wajib diisi.', 'error');
        return;
    }

    if (isAdmin && !audiensAll && audiens.length === 0) {
        showToast('Pilih "Semua Karyawan" atau minimal satu jabatan audiens.', 'error');
        return;
    }

    // Link kini dibaca otomatis dari teks deskripsi (tidak perlu input lampiran link terpisah)
    const links = [];

    const chatEnabled = Boolean(document.getElementById('info-chat-enabled').checked);
    const rawCooldown = Math.max(0, parseInt(document.getElementById('info-cooldown-value').value, 10) || 0);
    const chatCooldownUnit = document.getElementById('info-cooldown-unit').value === 'hours' ? 'hours' : 'minutes';

    const submitBtn = document.querySelector('#form-informasi button[type="submit"]');
    const submitLbl = document.getElementById('btn-submit-info-text');
    const prevLblText = submitLbl ? submitLbl.textContent : '';
    if (submitBtn) {
        if (submitBtn.disabled) return;
        submitBtn.disabled = true;
    }
    if (submitLbl) submitLbl.textContent = 'Loading...';

    const photoStatusEl = document.getElementById('info-photo-upload-status');
    if (photoStatusEl) {
        photoStatusEl.textContent = '';
        photoStatusEl.classList.add('hidden');
    }

    try {
        // Upload foto baru (jika ada) ke Google Drive via GAS -> simpan hanya kode link & URL Google Drive
        const finalPhotos = [];
        const totalModalPhotos = infoModalPhotos.length;
        const newPhotoTotal = infoModalPhotos.filter(p => p && p.isNew && p.dataUrl).length;
        let uploadedNewCount = 0;

        for (let idx = 0; idx < totalModalPhotos; idx++) {
            const p = infoModalPhotos[idx];
            if (!p) continue;
            const titledFileName = buildInfoPhotoFileNameFromTitle(judul, idx, totalModalPhotos);
            if (!p.isNew && p.url) {
                finalPhotos.push({
                    mediaCode: String(p.mediaCode || ''),
                    url: String(p.url || ''),
                    driveUrl: String(p.driveUrl || p.url || ''),
                    fileId: String(p.fileId || ''),
                    fileName: String(p.fileName || titledFileName)
                });
                continue;
            }
            if (p.isNew && p.dataUrl) {
                if (typeof isGasConfigured === 'function' && isGasConfigured() && typeof uploadMediaToGas === 'function') {
                    uploadedNewCount++;
                    if (submitLbl) submitLbl.textContent = newPhotoTotal > 1 ? `Upload ${uploadedNewCount}/${newPhotoTotal}...` : 'Loading...';
                    if (photoStatusEl && newPhotoTotal > 0) {
                        photoStatusEl.textContent = `Mengunggah foto ${uploadedNewCount}/${newPhotoTotal} ke Google Drive...`;
                        photoStatusEl.classList.remove('hidden');
                    }
                    const gasRes = await uploadMediaToGas({
                        module: 'INFORMASI',
                        refId: String(editId || 'NEW'),
                        label: `Info Beranda: ${judul.slice(0, 60)}`,
                        fileName: titledFileName,
                        mimeType: 'image/jpeg',
                        dataUrl: p.dataUrl,
                        uploadedBy: profile.nama || 'Admin SE'
                    });
                    const safeView = typeof sanitizeSafeMediaUrl === 'function'
                        ? sanitizeSafeMediaUrl(gasRes?.viewUrl || gasRes?.driveUrl || '')
                        : (gasRes?.viewUrl || gasRes?.driveUrl || '');
                    if (!gasRes || !gasRes.ok || !safeView) {
                        throw new Error(gasRes?.error || 'Gagal menyimpan foto.');
                    }
                    finalPhotos.push({
                        mediaCode: String(gasRes.mediaCode || ''),
                        url: safeView,
                        driveUrl: String(gasRes.driveUrl || safeView),
                        fileId: String(gasRes.fileId || ''),
                        fileName: titledFileName
                    });
                } else {
                    throw new Error('Layanan penyimpanan foto belum aktif.');
                }
            }
        }

        if (photoStatusEl) photoStatusEl.classList.add('hidden');
        if (submitLbl) submitLbl.textContent = 'Loading...';

        const primaryPhoto = finalPhotos[0] || null;
        const photoMeta = {
            photoMediaCode: String(primaryPhoto?.mediaCode || ''),
            photoName: String(primaryPhoto?.fileName || ''),
            photos: finalPhotos
        };

        if (editId) {
            const target = informasiState.find(i => Number(i.id) === editId);
            if (!target) return;
            target.kategori = kategori;
            target.judul = judul;
            target.deskripsi = deskripsi;
            target.links = links;
            Object.assign(target, photoMeta);
            target.editedBy = `${profile.nama} (${profile.type === 'admin' ? 'Admin' : (profile.type === 'section' ? 'Section' : 'GL')})`;
            if (isAdmin) {
                target.audiensAll = audiensAll;
                target.audiens = audiensAll ? [] : audiens;
                target.chatEnabled = chatEnabled;
                target.chatCooldownValue = rawCooldown;
                target.chatCooldownUnit = chatCooldownUnit;
            }
            target._pendingSync = true;
            target._pendingAction = Number(target.id) >= 1e12 ? 'insert' : 'update';
            if (typeof persistBerandaCacheNow === 'function') persistBerandaCacheNow();

            if (typeof pushInformasiPostToSupabase === 'function' && typeof isSupabaseConfigured === 'function' && isSupabaseConfigured()) {
                try {
                    await pushInformasiPostToSupabase(target, Number(target.id) >= 1e12, { throwOnError: true });
                    showToast('Informasi berhasil diperbarui & tersimpan di server.', 'success');
                } catch (err) {
                    showToast(`Perubahan tersimpan lokal (gagal kirim ke server: ${err?.message || 'koneksi terganggu'}). Akan dicoba ulang otomatis.`, 'error');
                }
            } else {
                showToast('Informasi berhasil diperbarui (tersimpan lokal).', 'success');
            }

            if (infoModalRemovedPhotos.length && typeof deleteMediaBatchFromGas === 'function') {
                deleteMediaBatchFromGas(infoModalRemovedPhotos).catch(() => { });
                infoModalRemovedPhotos = [];
            }
        } else {
            const tempId = Date.now();
            const newItem = {
                id: tempId,
                kategori,
                judul,
                deskripsi,
                audiensAll,
                audiens: audiensAll ? [] : audiens,
                links,
                ...photoMeta,
                chatEnabled,
                chatCooldownValue: rawCooldown,
                chatCooldownUnit,
                createdBy: profile.nama,
                createdAt: new Date().toISOString(),
                createdAtLabel: formatNowWitaLabel(),
                editedBy: '',
                likes: [],
                reactions: {},
                shares: 0,
                comments: [],
                _pendingSync: true,
                _pendingAction: 'insert'
            };
            informasiState.unshift(newItem);
            expandedInfoCommentIds.add(tempId);
            if (typeof persistBerandaCacheNow === 'function') persistBerandaCacheNow();
            renderInformasiSection();

            if (typeof pushInformasiPostToSupabase === 'function' && typeof isSupabaseConfigured === 'function' && isSupabaseConfigured()) {
                try {
                    const saved = await pushInformasiPostToSupabase(newItem, true, { throwOnError: true });
                    if (saved && saved.id) {
                        const realId = Number(saved.id);
                        newItem.id = realId;
                        expandedInfoCommentIds.delete(tempId);
                        expandedInfoCommentIds.add(realId);
                        if (Number(activeInfoChatId) === Number(tempId)) {
                            activeInfoChatId = realId;
                        }
                        const readSet = getReadInformasiIdSet();
                        readSet.add(String(realId));
                        saveReadInformasiIdSet(readSet);
                        if (typeof persistBerandaCacheNow === 'function') persistBerandaCacheNow();
                        showToast('Informasi baru berhasil disimpan & dikirim realtime ke seluruh audiens.', 'success');
                    } else {
                        showToast('Informasi tersimpan lokal · respon server kosong, akan otomatis disinkronkan ulang.', 'info');
                    }
                } catch (err) {
                    showToast(`Informasi tersimpan di perangkat (gagal kirim ke server: ${err?.message || 'koneksi terganggu'}). Otomatis dicoba ulang saat refresh/online.`, 'error');
                }
            } else {
                showToast('Informasi baru berhasil disimpan secara lokal.', 'success');
            }
        }

        infoModalPhotos = [];
        infoModalRemovedPhotos = [];
        closeInformasiModal();
        renderInformasiSection();
    } catch (uploadErr) {
        if (photoStatusEl) {
            photoStatusEl.textContent = uploadErr?.message || 'Gagal menyimpan foto.';
            photoStatusEl.classList.remove('hidden');
        }
        showToast(uploadErr?.message || 'Gagal menyimpan foto.', 'error');
    } finally {
        if (submitBtn) submitBtn.disabled = false;
        if (submitLbl && prevLblText) submitLbl.textContent = prevLblText;
    }
}

function confirmDeleteInformasi(infoId) {
    if (getActiveUserProfile().type !== 'admin') {
        showToast('Hanya Admin yang dapat menghapus informasi.', 'error');
        return;
    }
    const item = informasiState.find(i => Number(i.id) === Number(infoId));
    if (!item) return;
    const itemPhotos = getInformasiPhotos(item);
    openConfirmDeleteModal({
        title: 'Hapus Informasi?',
        message: `Informasi "<strong>${escapeHtml(item.judul || '-')}</strong>" beserta seluruh komentarnya akan dihapus.`,
        confirmText: 'Ya, Hapus',
        onConfirm: () => {
            if (typeof pushItemsToRecycleBin === 'function') pushItemsToRecycleBin('informasi', [item]);
            informasiState = informasiState.filter(i => Number(i.id) !== Number(infoId));
            expandedInfoCommentIds.delete(infoId);
            if (Number(activeInfoChatId) === Number(infoId)) activeInfoChatId = null;
            if (typeof persistBerandaCacheNow === 'function') persistBerandaCacheNow();
            if (typeof deleteInformasiPostFromSupabase === 'function') {
                deleteInformasiPostFromSupabase(infoId);
            }
            closeInformasiModal();
            renderInformasiSection();
            showToast('Informasi dipindahkan ke Tong Sampah (15 hari).', 'success');
        }
    });
}

function deleteInformasiFromModal() {
    const editId = Number(document.getElementById('info-edit-id').value) || 0;
    if (editId) confirmDeleteInformasi(editId);
}

/* =====================================================================
 * 9D. MASTER DATA & SINKRONISASI TERPUSAT KE SELURUH TABEL & FILTER
 * ===================================================================== */
const ROSTER_SYSTEM_ACTION_META = {
    SHIFT_1: { label: 'SHIFT 1 / Siang', badgeCls: 'bg-white text-gray-900 border border-gray-300 font-bold' },
    SHIFT_2: { label: 'SHIFT 2 / Malam', badgeCls: 'bg-[#006740] text-white font-bold' },
    LIBUR: { label: 'LIBUR / OFF', badgeCls: 'bg-[#FF0000] text-white font-bold' },
    CUTI: { label: 'CUTI / CCUTI', badgeCls: 'bg-[#00B0F0] text-gray-950 font-bold' },
    INDUKSI: { label: 'INDUKSI / INDK', badgeCls: 'bg-[#FFC000] text-gray-950 font-bold' },
    MCU: { label: 'MCU', badgeCls: 'bg-[#7030A0] text-white font-bold' },
    TRAINING: { label: 'TRAINING / TR', badgeCls: 'bg-[#FFFF00] text-gray-950 font-bold' },
    SAKIT: { label: 'SAKIT', badgeCls: 'bg-[#ED7D31] text-white font-bold' },
    IZIN: { label: 'IZIN', badgeCls: 'bg-[#ED7D31] text-white font-bold' }
};

/**
 * Resolusi kode roster berbasis:
 * 1) Cocok persis di Master Kode Roster
 * 2) Cocok kode awalan terpanjang di Master Kode Roster (mis. D520 -> D, N520 -> N, INDK1 -> INDK)
 * 3) Fallback awalan bawaan (OFF/OOFF, CCUTI/CUTI, INDK, MCU, TR, D, N)
 */
function resolveRosterCodeExactRule(rawCode) {
    const clean = String(rawCode || '').trim().toUpperCase();
    if (!clean) return null;
    return masterKodeRosterState.find(item => String(item.kode || '').trim().toUpperCase() === clean) || null;
}

const ROSTER_CODE_AUTO_UNIT_MAP = {
    // Oil Storage & Washpad bays (kode 2 huruf setelah D/N)
    W1: 'W1', W2: 'W2', HL: 'HL', PU: 'PU', HU: 'HU',
    PT: 'PT', PR: 'PR', PS: 'PS', SP: 'SP', TA: 'TA',
    HS: 'HS', WB: 'WB', TF: 'TF',
    // Telehandler
    H01: 'THDH01', S07: 'THDS07', S08: 'THDS08', S09: 'THDS09', S10: 'THDS10', S11: 'THDS11',
    // Forklift
    L07: 'FL07', L09: 'FL09', L10: 'FL10', L12: 'FL12',
    // Crane & Lowboy
    '001': 'MC7001', '7001': 'MC7001', '501': 'GR501', '801': 'LB5801',
    '503': 'CT52503', '505': 'CT52505', '508': 'CT52508',
    // Driver Elf (Tyre, Fabrikasi, Track, Wheel, Support, Hauling)
    T05: 'TT05', T14: 'TT14', T18: 'TT18', T19: 'TT19', T20: 'TT20', T21: 'TT21', T22: 'TT22', T23: 'TT23',
    F13: 'TF13', F17: 'TF17', F18: 'TF18', F23: 'TF23', F24: 'TF24', F25: 'TF25', F26: 'TF26',
    S03: 'TS03', H02: 'TH02',
    // Lube Truck & Water Truck (3 digit akhir)
    '515': 'LT2515', '510': 'LT2510', '525': 'LT2525', '541': 'LT2541',
    '514': 'LT2514', '518': 'LT2518', '506': 'LT52506',
    '622': 'LT2622', '535': 'LT2535', '530': 'LT2530',
    '605': 'LT52605', '536': 'LT2536', '507': 'LT52507', '540': 'LT2540', '539': 'LT2539',
    '604': 'LT52604', '612': 'LT2612', '615': 'LT2615', '621': 'LT2621',
    '640': 'WT2640', '534': 'WT52534', '645': 'WT2645', '520': 'WT2520',
    '623': 'WT2623', '636': 'WT2636', '620': 'WT2620', '638': 'WT2638', '644': 'WT2644', '654': 'WT52654'
};

/**
 * Menginferensi unit settingan khusus dari pola kode roster (mis. D622 -> LT2622, DPU -> PU,
 * DH01 -> THDH01, DS09 -> THDS09, DL07 -> FL07, D501 -> GR501, D7001 -> MC7001, DT05 -> TT05)
 * apabila kolom unitTarget pada Master Data Kode Roster belum diisi manual.
 */
function inferUnitTargetFromRosterCode(rawCode, jabatan = '') {
    const clean = String(rawCode || '').trim().toUpperCase();
    if (!clean || clean.length < 3) return '';
    // Abaikan kode reguler & status non-unit
    if (/^(DWS|NWS|OFF|OOFF|CUTI|CCUTI|INDK|INDUKSI|MCU|DMC|NMC|DMCU|NMCU|TR|S1|S2|HR)$/.test(clean)) return '';
    if (clean[0] !== 'D' && clean[0] !== 'N') return '';

    const suffix = clean.slice(1);
    const role = String(jabatan || '').trim().toLowerCase();
    const isLiftingRole = /crane|rigger|lowboy|helper/.test(role);
    const isDriverRole = /driver/.test(role);

    // Disambiguasi kode yang dipakai lebih dari satu departemen
    if (isDriverRole && suffix === 'S07') return 'TS07';
    if (isLiftingRole && suffix === '514') return 'CT2514';
    if (isLiftingRole && suffix === '515') return 'CT2515';

    if (Object.prototype.hasOwnProperty.call(ROSTER_CODE_AUTO_UNIT_MAP, suffix)) {
        return ROSTER_CODE_AUTO_UNIT_MAP[suffix];
    }

    // Fallback: cocokkan suffix 3-4 digit dengan Master Komisioning Unit
    if (/^\d{3,4}$/.test(suffix) && typeof komisioningState !== 'undefined' && Array.isArray(komisioningState)) {
        const candidates = komisioningState.filter(u =>
            String(u.no_unit || '').trim().toUpperCase().endsWith(suffix)
        );
        if (candidates.length === 1) return String(candidates[0].no_unit).trim().toUpperCase();
        if (candidates.length > 1) {
            const pref = isLiftingRole ? /^(CT|MC|GR|LB)/ : (role.includes('wash') ? /^WT/ : (role.includes('oil') ? /^LT/ : /^(LT|WT)/));
            const best = candidates.find(u => pref.test(String(u.no_unit || '').trim().toUpperCase())) || candidates[0];
            if (best) return String(best.no_unit).trim().toUpperCase();
        }
    }
    return '';
}

function extractUnitTargetFromKeterangan(keterangan, rawCode = '') {
    const ket = String(keterangan || '').trim();
    if (ket) {
        const bracketMatch = ket.match(/\[Unit:\s*([^\]]+)\]/i);
        if (bracketMatch && bracketMatch[1]) {
            return bracketMatch[1].trim().toUpperCase();
        }
        const inlineMatch = ket.match(/\bUnit:\s*([A-Z0-9]+(?:\s*\/\s*[A-Z0-9]+)*)/i);
        if (inlineMatch && inlineMatch[1]) {
            return inlineMatch[1].replace(/\s*\/\s*/g, ' / ').trim().toUpperCase();
        }
    }
    const clean = String(rawCode || '').trim().toUpperCase();
    if (!clean) return '';
    if (/^[DN]514$/.test(clean)) return 'LT2514 / CT2514';
    if (/^[DN]515$/.test(clean)) return 'LT2515 / CT2515';
    if (/^[DN]S07$/.test(clean)) return 'THDS07 / TS07';
    if (/^FL\d{2}$/.test(clean)) return clean;
    return inferUnitTargetFromRosterCode(clean, '');
}

function pickUnitTargetByJabatan(rawTarget, jabatan = '') {
    const raw = String(rawTarget || '').trim().toUpperCase();
    if (!raw || raw === '-') return '';
    const candidates = raw.split(/[/,|]+/).map(s => s.trim()).filter(Boolean);
    if (candidates.length <= 1) return candidates[0] || '';

    const role = String(jabatan || '').trim().toLowerCase();
    if (/driver/.test(role)) {
        const hit = candidates.find(u => /^(TS|TT|TF|TH)\d/.test(u));
        if (hit) return hit;
    }
    if (/crane|rigger|lowboy|helper/.test(role)) {
        const hit = candidates.find(u => /^(CT|MC|GR|LB)/.test(u));
        if (hit) return hit;
    }
    if (/telehandler|forklift/.test(role)) {
        const hit = candidates.find(u => /^(THD|FL)/.test(u));
        if (hit) return hit;
    }
    if (/wash/.test(role)) {
        const hit = candidates.find(u => /^WT/.test(u));
        if (hit) return hit;
    }
    if (/oil|lt/.test(role)) {
        const hit = candidates.find(u => /^LT/.test(u));
        if (hit) return hit;
    }
    return candidates[0];
}

/**
 * Mengambil Unit Settingan Khusus (unitTarget) dari Master Data > Kode Roster.
 * 1) Prioritaskan kolom unitTarget eksplisit di Master Data (exact match kode), mendukung multi-unit (mis. "LT2515 / CT2515" atau "THDS07 / TS07") sesuai jabatan.
 * 2) Disambiguasi otomatis untuk kode lintas departemen (D514/N514, D515/N515, DS07/NS07).
 * 3) Jika unitTarget di Master Data masih kosong, otomatis inferensi dari pola kode (mis. D622 -> LT2622, DH01 -> THDH01).
 */
function resolveRosterCodeTargetUnit(rawCode, jabatan = '') {
    const clean = String(rawCode || '').trim().toUpperCase();
    if (!clean) return '';
    const exact = resolveRosterCodeExactRule(clean);
    if (exact) {
        const rawTarget = String(exact.unitTarget || '').trim().toUpperCase();
        if (rawTarget && rawTarget !== '-') {
            const picked = pickUnitTargetByJabatan(rawTarget, jabatan);
            // Tetap hormati disambiguasi lintas jabatan bila master diisi 1 unit saja untuk kode bersama (D514/D515/DS07)
            const role = String(jabatan || '').trim().toLowerCase();
            if (/^[DN]S07$/.test(clean) && /driver/.test(role)) return 'TS07';
            if (/^[DN]S07$/.test(clean) && /telehandler|forklift/.test(role)) return 'THDS07';
            if (/^[DN]514$/.test(clean) && /crane|rigger|lowboy|helper/.test(role)) return 'CT2514';
            if (/^[DN]515$/.test(clean) && /crane|rigger|lowboy|helper/.test(role)) return 'CT2515';
            if (picked) return picked;
        }
    }
    if (/^FL\d{2}$/.test(clean)) return clean;
    return inferUnitTargetFromRosterCode(clean, jabatan);
}

function resolveRosterCodeRule(rawCode) {
    const clean = String(rawCode || '').trim().toUpperCase();
    if (!clean) return null;

    const exact = resolveRosterCodeExactRule(clean);
    if (exact) return exact;

    if (/^DMC(?:U)?(?:\d*)?$/.test(clean)) return { kode: 'DMC', artiSistem: 'MCU', keterangan: 'MCU Shift 1 / Siang' };
    if (/^NMC(?:U)?(?:\d*)?$/.test(clean)) return { kode: 'NMC', artiSistem: 'MCU', keterangan: 'MCU Shift 2 / Malam' };

    const byPrefix = [...masterKodeRosterState]
        .filter(item => {
            const k = String(item.kode || '').trim().toUpperCase();
            return k.length > 0 && clean.startsWith(k);
        })
        .sort((a, b) => String(b.kode || '').length - String(a.kode || '').length);
    if (byPrefix.length > 0) return byPrefix[0];

    if (/^O+FF/.test(clean)) return { kode: 'OFF', artiSistem: 'LIBUR', keterangan: 'LIBUR' };
    if (clean.startsWith('CCUTI') || clean.startsWith('CUTI')) return { kode: 'CCUTI', artiSistem: 'CUTI', keterangan: 'CUTI' };
    if (clean.startsWith('INDK') || clean.startsWith('INDUKSI')) return { kode: 'INDK', artiSistem: 'INDUKSI', keterangan: 'INDUKSI' };
    if (clean.startsWith('MCU')) return { kode: 'MCU', artiSistem: 'MCU', keterangan: 'MCU' };
    if (clean.startsWith('TR')) return { kode: 'TR', artiSistem: 'TRAINING', keterangan: 'TRAINING' };
    if (clean.startsWith('N') || clean === 'S2') return { kode: 'N', artiSistem: 'SHIFT_2', keterangan: 'MALAM / SHIFT 2' };
    if (clean.startsWith('D') || clean === 'S1') return { kode: 'D', artiSistem: 'SHIFT_1', keterangan: 'SIANG / SHIFT 1' };
    return null;
}

function renderRosterLegend() {
    renderRosterPicBar();

    const datalist = document.getElementById('roster-kode-datalist');
    if (datalist) {
        datalist.innerHTML = masterKodeRosterState
            .map(item => {
                const ut = String(item.unitTarget || '').trim().toUpperCase();
                const desc = ut ? `Unit ${ut} · ${item.keterangan || ''}` : (item.keterangan || '');
                return `<option value="${escapeHtml(item.kode)}">${escapeHtml(desc)}</option>`;
            })
            .join('');
    }
    const unitDatalist = document.getElementById('roster-unit-datalist');
    if (unitDatalist) {
        unitDatalist.innerHTML = [
            '<option value="-">Tanpa Unit / Kosong</option>',
            '<option value="SPARE">SPARE (MP Cadangan / Standby)</option>'
        ].concat(
            komisioningState.map(u => `<option value="${escapeHtml(u.no_unit)}">${escapeHtml(u.model_tipe || '')}</option>`)
        ).join('');
    }
}

function fillSelectPreserveValue(selectEl, defaultOptionHtml, itemsHtml) {
    if (!selectEl) return;
    const prevVal = selectEl.value;
    const prevSelectedOpt = prevVal ? Array.from(selectEl.options).find(o => o.value === prevVal) : null;
    const hadTemp = Boolean(prevSelectedOpt && prevSelectedOpt.getAttribute('data-temp-opt') === '1');
    selectEl.innerHTML = `${defaultOptionHtml}${itemsHtml}`;
    if (!prevVal) return;
    const opts = Array.from(selectEl.options);
    const exact = opts.find(o => o.value === prevVal);
    if (exact) {
        selectEl.value = exact.value;
    } else {
        const ci = opts.find(o => String(o.value || '').trim().toLowerCase() === prevVal.trim().toLowerCase());
        if (ci) {
            selectEl.value = ci.value;
        } else if (hadTemp) {
            const tempOpt = document.createElement('option');
            tempOpt.value = prevVal;
            tempOpt.textContent = prevVal;
            tempOpt.setAttribute('data-temp-opt', '1');
            selectEl.appendChild(tempOpt);
            selectEl.value = prevVal;
        }
    }
}

/**
 * Menyinkronkan seluruh dropdown filter, form modal, checkbox audiens, & legend kode roster
 * dari Master Data secara otomatis.
 */
function nextIdFor(arr) {
    return (Array.isArray(arr) ? arr : []).reduce((m, x) => Math.max(m, Number(x?.id) || 0), 0) + 1;
}

function syncMasterDropdownOptions() {
    if (Array.isArray(masterJabatanState) && typeof normalizeMasterJabatanList === 'function') {
        masterJabatanState = normalizeMasterJabatanList(masterJabatanState);
    }
    const jabatanOpts = masterJabatanState
        .map(j => `<option value="${escapeHtml(j.nama)}">${escapeHtml(j.nama)}</option>`)
        .join('');
    fillSelectPreserveValue(document.getElementById('atr-role-filter'), '<option value="all">Semua Jabatan</option>', jabatanOpts);
    fillSelectPreserveValue(document.getElementById('master-mp-role-filter'), '<option value="all">Semua Jabatan</option>', jabatanOpts);
    fillSelectPreserveValue(document.getElementById('mp-jabatan'), '<option value="">Pilih Jabatan / Role</option>', jabatanOpts);

    const companyFilterOpts = masterPerusahaanState
        .map(p => `<option value="${escapeHtml(p.kode)}">${escapeHtml(p.kode)}</option>`)
        .join('');
    const companyModalOpts = masterPerusahaanState
        .map(p => `<option value="${escapeHtml(p.kode)}">${escapeHtml(p.kode)}${p.keterangan ? ` · ${escapeHtml(p.keterangan)}` : ''}</option>`)
        .join('');
    fillSelectPreserveValue(document.getElementById('master-mp-company-filter'), '<option value="all">Semua Perusahaan</option>', companyFilterOpts);
    fillSelectPreserveValue(document.getElementById('mp-perusahaan'), '', companyModalOpts);

    const craneUnitSet = new Set(['MC7001', 'GR501']);
    komisioningState.forEach(u => {
        if (getUnitCategoryGroup(u.no_unit, u.model_tipe, u.kategori_unit) === 'lifting') {
            craneUnitSet.add(String(u.no_unit).trim().toUpperCase());
        }
    });
    const craneUnitOpts = Array.from(craneUnitSet)
        .map(code => `<option value="${escapeHtml(code)}">${escapeHtml(code)}</option>`)
        .join('');
    fillSelectPreserveValue(document.getElementById('crane-no-unit'), '', craneUnitOpts);

    const audWrap = document.getElementById('info-audience-list-wrap');
    if (audWrap) {
        const checkedSet = new Set(
            Array.from(audWrap.querySelectorAll('.info-audience-checkbox:checked')).map(cb => cb.value)
        );
        audWrap.innerHTML = masterJabatanState.map(j => `
                    <label class="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-white border border-gray-200 text-[10px] text-gray-700 cursor-pointer hover:border-teal-300">
                        <input type="checkbox" value="${escapeHtml(j.nama)}" ${checkedSet.has(j.nama) ? 'checked' : ''} onchange="onSpecificInfoAudienceChange()" class="info-audience-checkbox rounded text-teal-600 focus:ring-teal-500">
                        <span class="truncate">${escapeHtml(j.nama)}</span>
                    </label>
                `).join('');
    }
}

function syncAllMasterConnections(masterOnly = false) {
    syncMasterDropdownOptions();
    populateRentalModalDatalists();
    renderRosterLegend();
    renderMasterDataSection();

    if (!masterOnly) {
        renderManpowerTable();
        renderPerformaManpower();
        renderInputKpiPengawasTable();
        renderDashboardKpiPengawas();
        renderKomisioningTable();
        renderRentalBibTable();
        renderBigCraneTimeframeTable();
        renderRosterTable();
        if (typeof renderRosterPersonalCalendar === 'function') renderRosterPersonalCalendar();
        if (typeof renderRosterDailyView === 'function') renderRosterDailyView();
        renderInformasiSection();
    }
}

function renderMasterDataSection(activeTab = '') {
    ensureMasterDocLinksTabDom();
    const tab = activeTab || (currentSection === 'master' ? currentSubSection : '');
    if (!tab || tab === 'manpower') renderMasterManpowerTable();
    if (!tab || tab === 'jabatan') renderMasterJabatanTable();
    if (!tab || tab === 'perusahaan') renderMasterPerusahaanTable();
    if (!tab || tab === 'unit') renderMasterUnitTable();
    if (!tab || tab === 'kode-roster') renderMasterKodeRosterTable();
    if (!tab || tab === 'kode-spi') renderMasterKodeSpiTable();
    if (!tab || tab === 'tgl-merah') renderMasterTglMerahTable();
    if (!tab || tab === 'link-dokumen') renderMasterDocLinksTab();
}

/* =====================================================================
 * MASTER DATA: LINK TAUTAN DOKUMEN (PERMIT BIB & PERMIT TIA) + TRACKING
 * ===================================================================== */
const DOC_LINKS_STORAGE_KEY = 'pantau_se_doc_links_v1';
const PERMIT_SUBMISSIONS_STORAGE_KEY = 'pantau_se_permit_submissions_v1';
const PERMIT_LINK_DOC_KEYS = ['PERMIT_BIB', 'PERMIT_TIA'];

let docLinksConfigState = {
    PERMIT_BIB: { url: '', label: 'Pengajuan Permit BIB', note: '', updatedAt: '' },
    PERMIT_TIA: { url: '', label: 'Pengajuan Permit TIA', note: '', updatedAt: '' },
    customLinks: [],
    customLinksUpdatedAt: ''
};
let docLinksConfigLoaded = false;
let editingQuickMenuLinkId = null;
let permitSubmissionsState = {};
let permitSubmissionsLoaded = false;

function normalizeQuickLinksArray(list) {
    if (!Array.isArray(list)) return [];
    const seen = new Set();
    const out = [];
    list.forEach((item, idx) => {
        if (!item || typeof item !== 'object') return;
        const title = String(item.title || item.label || '').trim();
        const url = normalizeHttpLinkUrl(item.url || '');
        if (!title || !url) return;
        const id = String(item.id || `ql_${idx + 1}_${title.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`).trim();
        if (seen.has(id)) return;
        seen.add(id);
        out.push({
            id,
            title,
            url,
            note: String(item.note || item.description || '').trim(),
            updatedAt: String(item.updatedAt || '')
        });
    });
    return out;
}

function resolveQuickLinkIconMeta(rawTitle) {
    const t = String(rawTitle || '').trim().toLowerCase();
    const rules = [
        { re: /\b(permit|simper|kimper|id\s*card|kartu|mine\s*permit)\b/, icon: 'fa-id-card', bg: 'bg-teal-50', text: 'text-teal-600', border: 'border-teal-200/80' },
        { re: /\b(gaji|slip|payslip|payroll|upah|lembur|bpjs|tunjangan|thr|insentif)\b/, icon: 'fa-money-bill-wave', bg: 'bg-emerald-50', text: 'text-emerald-600', border: 'border-emerald-200/80' },
        { re: /\b(cuti|izin|leave|libur|roster|jadwal|shift)\b/, icon: 'fa-calendar-check', bg: 'bg-sky-50', text: 'text-sky-600', border: 'border-sky-200/80' },
        { re: /\b(absen|absensi|cekin|check\s*in|presensi|hadir|kehadiran|finger)\b/, icon: 'fa-fingerprint', bg: 'bg-indigo-50', text: 'text-indigo-600', border: 'border-indigo-200/80' },
        { re: /\b(safety|k3|hse|hazard|insiden|loto|lototo|apd|jsa|ibpr|near\s*miss|kecelakaan)\b/, icon: 'fa-helmet-safety', bg: 'bg-amber-50', text: 'text-amber-600', border: 'border-amber-200/80' },
        { re: /\b(mcu|medis|kesehatan|klinik|dokter|sakit|fit\s*to\s*work|ftw|fatigue)\b/, icon: 'fa-heart-pulse', bg: 'bg-rose-50', text: 'text-rose-600', border: 'border-rose-200/80' },
        { re: /\b(training|pelatihan|induksi|ujian|quiz|tes|sertifikat|sio|kompetensi|modul|belajar)\b/, icon: 'fa-graduation-cap', bg: 'bg-violet-50', text: 'text-violet-600', border: 'border-violet-200/80' },
        { re: /\b(p2h|inspeksi|checklist|cek\s*unit|audit|verifikasi|evaluasi)\b/, icon: 'fa-list-check', bg: 'bg-teal-50', text: 'text-teal-600', border: 'border-teal-200/80' },
        { re: /\b(unit|alat|crane|forklift|telehandler|lifting|truck|lt|wt|kendaraan|driver|bus|elf|lv|mobil)\b/, icon: 'fa-truck-pickup', bg: 'bg-blue-50', text: 'text-blue-600', border: 'border-blue-200/80' },
        { re: /\b(bbm|fuel|solar|oli|oil|lube|grease|workshop|bengkel|servis|maintenance)\b/, icon: 'fa-gas-pump', bg: 'bg-orange-50', text: 'text-orange-600', border: 'border-orange-200/80' },
        { re: /\b(whatsapp|wa|grup|group|chat|kontak|call|hotline|darurat|emergency|helpdesk|bantuan)\b/, icon: 'fa-comments', bg: 'bg-emerald-50', text: 'text-emerald-600', border: 'border-emerald-200/80' },
        { re: /\b(drive|folder|dokumen|sop|ik|manual|panduan|file|arsip|materi|download|unduh)\b/, icon: 'fa-folder-open', bg: 'bg-amber-50', text: 'text-amber-600', border: 'border-amber-200/80' },
        { re: /\b(form|formulir|pengajuan|daftar|registrasi|survey|kuesioner|saran|keluhan|pengaduan|request)\b/, icon: 'fa-file-pen', bg: 'bg-cyan-50', text: 'text-cyan-600', border: 'border-cyan-200/80' },
        { re: /\b(lapor|laporan|report|kpi|performa|nilai|monitoring|dashboard|statistik|data)\b/, icon: 'fa-chart-column', bg: 'bg-indigo-50', text: 'text-indigo-600', border: 'border-indigo-200/80' },
        { re: /\b(berita|info|informasi|pengumuman|buletin|portal|web|website|aplikasi|app)\b/, icon: 'fa-bullhorn', bg: 'bg-sky-50', text: 'text-sky-600', border: 'border-sky-200/80' },
        { re: /\b(mess|kantin|makan|laundry|akomodasi|tiket|travel|perjalanan|dinas)\b/, icon: 'fa-house-user', bg: 'bg-teal-50', text: 'text-teal-600', border: 'border-teal-200/80' },
        { re: /\b(profil|karyawan|manpower|hr|hrd|hc|personal|biodata)\b/, icon: 'fa-user-gear', bg: 'bg-slate-100', text: 'text-slate-700', border: 'border-slate-200' }
    ];
    for (const r of rules) {
        if (r.re.test(t)) return r;
    }
    return { icon: 'fa-arrow-up-right-from-square', bg: 'bg-teal-50', text: 'text-teal-600', border: 'border-teal-200/80' };
}

function getQuickMenuLinks() {
    ensureDocLinksAndPermitLoaded();
    const out = [];
    PERMIT_LINK_DOC_KEYS.forEach(k => {
        const cfg = docLinksConfigState[k];
        if (cfg && cfg.url) {
            out.push({
                id: k,
                title: cfg.label || (k === 'PERMIT_BIB' ? 'Pengajuan Permit BIB' : 'Pengajuan Permit TIA'),
                url: cfg.url,
                note: cfg.note || '',
                updatedAt: cfg.updatedAt || '',
                isPermitKey: true
            });
        }
    });
    if (Array.isArray(docLinksConfigState.customLinks)) {
        docLinksConfigState.customLinks.forEach(item => {
            if (item && item.title && item.url) out.push(item);
        });
    }
    return out;
}

function normalizePermitSubKey(nrp, docKey) {
    const n = String(nrp || '').trim().replace(/\.0+$/, '').toUpperCase();
    const d = String(docKey || '').trim().toUpperCase();
    return (n && d) ? `${n}::${d}` : '';
}

function ensureDocLinksAndPermitLoaded() {
    if (!docLinksConfigLoaded) {
        docLinksConfigLoaded = true;
        try {
            const raw = localStorage.getItem(DOC_LINKS_STORAGE_KEY);
            if (raw) {
                const parsed = JSON.parse(raw);
                if (parsed && typeof parsed === 'object') {
                    PERMIT_LINK_DOC_KEYS.forEach(k => {
                        if (parsed[k] && typeof parsed[k] === 'object') {
                            docLinksConfigState[k] = {
                                url: String(parsed[k].url || '').trim(),
                                label: String(parsed[k].label || (k === 'PERMIT_BIB' ? 'Pengajuan Permit BIB' : 'Pengajuan Permit TIA')).trim(),
                                note: String(parsed[k].note || '').trim(),
                                updatedAt: String(parsed[k].updatedAt || '')
                            };
                        }
                    });
                    if (Array.isArray(parsed.customLinks)) {
                        docLinksConfigState.customLinks = normalizeQuickLinksArray(parsed.customLinks);
                        docLinksConfigState.customLinksUpdatedAt = String(parsed.customLinksUpdatedAt || '');
                    }
                }
            }
        } catch (_) { /* abaikan */ }
    }
    if (!permitSubmissionsLoaded) {
        permitSubmissionsLoaded = true;
        try {
            const raw = localStorage.getItem(PERMIT_SUBMISSIONS_STORAGE_KEY);
            if (raw) {
                const parsed = JSON.parse(raw);
                if (parsed && typeof parsed === 'object') {
                    permitSubmissionsState = parsed;
                }
            }
        } catch (_) { /* abaikan */ }
    }
}

function saveDocLinksConfigLocal() {
    try {
        localStorage.setItem(DOC_LINKS_STORAGE_KEY, JSON.stringify(docLinksConfigState));
    } catch (_) { /* abaikan */ }
}

function savePermitSubmissionsLocal() {
    try {
        localStorage.setItem(PERMIT_SUBMISSIONS_STORAGE_KEY, JSON.stringify(permitSubmissionsState));
    } catch (_) { /* abaikan */ }
}

function hydrateMasterDocLinksFromTable(rows) {
    ensureDocLinksAndPermitLoaded();
    if (!Array.isArray(rows) || !rows.length) return;
    let changed = false;
    rows.forEach(r => {
        const k = String(r?.doc_key || '').trim().toUpperCase();
        if (k === 'MENU_CARI_LINKS') {
            const rawList = String(r.note || '').trim();
            const incomingTs = Date.parse(String(r.updated_at || r.created_at || '')) || 0;
            const currentTs = Date.parse(String(docLinksConfigState.customLinksUpdatedAt || '')) || 0;
            if (docLinksConfigState.customLinks?.length && currentTs > incomingTs) return;
            try {
                const parsedArr = rawList ? JSON.parse(rawList) : [];
                if (Array.isArray(parsedArr)) {
                    docLinksConfigState.customLinks = normalizeQuickLinksArray(parsedArr);
                    docLinksConfigState.customLinksUpdatedAt = String(r.updated_at || r.created_at || '');
                    changed = true;
                }
            } catch (_) { /* abaikan */ }
            return;
        }
        if (!PERMIT_LINK_DOC_KEYS.includes(k)) return;
        const incomingUrl = String(r.url || '').trim();
        const incomingNote = String(r.note || '').trim();
        const incomingTs = Date.parse(String(r.updated_at || r.created_at || '')) || 0;
        const current = docLinksConfigState[k] || {};
        const currentTs = Date.parse(String(current.updatedAt || '')) || 0;
        // Jangan timpa link lokal yang lebih baru bila baris tabel hanya seed kosong lama
        if (!incomingUrl && !incomingNote && current.url && currentTs > incomingTs) return;
        docLinksConfigState[k] = {
            url: incomingUrl,
            label: String(r.label || (k === 'PERMIT_BIB' ? 'Pengajuan Permit BIB' : 'Pengajuan Permit TIA')).trim(),
            note: incomingNote,
            updatedAt: String(r.updated_at || r.created_at || '')
        };
        changed = true;
    });
    if (changed) {
        saveDocLinksConfigLocal();
        if (typeof renderProfilSection === 'function' && typeof currentSection !== 'undefined' && currentSection === 'profil') {
            renderProfilSection();
        }
        if (typeof currentSection !== 'undefined' && currentSection === 'master' && typeof currentSubSection !== 'undefined' && currentSubSection === 'link-dokumen') {
            renderMasterDocLinksTab();
        }
        if (typeof renderGlobalSearchResults === 'function' && typeof currentSection !== 'undefined' && currentSection === 'searching') {
            renderGlobalSearchResults();
        }
    }
}

function hydratePengajuanPermitFromTable(rows, replaceAll = false) {
    ensureDocLinksAndPermitLoaded();
    if (!Array.isArray(rows)) return;
    const prevMap = permitSubmissionsState || {};
    const nextMap = replaceAll ? {} : { ...prevMap };

    rows.forEach(r => {
        const subKey = String(r?.sub_key || '').trim();
        if (!subKey) return;
        const existing = prevMap[subKey] || {};
        const driveId = String(r.proof_drive_file_id || existing.proofDriveFileId || '').trim();
        let hydratedProofUrl = String(r.proof_url || existing.proofUrl || '').trim();
        if (!hydratedProofUrl && driveId) {
            hydratedProofUrl = `https://lh3.googleusercontent.com/d/${encodeURIComponent(driveId)}=w1600`;
        }
        nextMap[subKey] = {
            mpId: r.mp_id ?? existing.mpId ?? null,
            nrp: String(r.nrp || existing.nrp || '').trim(),
            nama: String(r.nama || existing.nama || '').trim(),
            docKey: String(r.doc_key || existing.docKey || '').trim().toUpperCase(),
            docDateAtSubmit: String(r.doc_date_at_submit || existing.docDateAtSubmit || '').trim(),
            step: Number(r.step) || Number(existing.step) || 1,
            linkClickedAt: r.link_clicked_at || existing.linkClickedAt || '',
            proofUploadedAt: r.proof_uploaded_at || existing.proofUploadedAt || '',
            proofTimestampText: String(r.proof_timestamp_text || existing.proofTimestampText || ''),
            proofUrl: hydratedProofUrl,
            proofDriveFileId: driveId,
            proofMediaCode: String(r.proof_media_code || existing.proofMediaCode || ''),
            updatedAt: String(r.updated_at || existing.updatedAt || '')
        };
    });

    permitSubmissionsState = nextMap;
    savePermitSubmissionsLocal();
    if (typeof autoClearUpdatedPermitSubmissions === 'function') {
        autoClearUpdatedPermitSubmissions(null, { skipRenderTab: true });
    }
    updateSidebarPermitBadge();
    if (typeof currentSection !== 'undefined' && currentSection === 'manpower' && typeof currentSubSection !== 'undefined' && currentSubSection === 'pengajuan-permit') {
        renderManpowerPengajuanPermitTab();
    }
    if (typeof renderProfilSection === 'function' && typeof currentSection !== 'undefined' && currentSection === 'profil') {
        renderProfilSection();
    }
}

function hydrateDocumentLinkAndPermitRecords(cfgRows) {
    ensureDocLinksAndPermitLoaded();
    if (!Array.isArray(cfgRows) || !cfgRows.length) return;
    let linksChanged = false;
    let subsChanged = false;

    cfgRows.forEach(r => {
        const key = String(r?.submenu_key || '').trim();
        const rawJson = String(r?.pic_nama || '').trim();
        if (!key || !rawJson) return;

        if (key === '__cfg_beranda_pins_v1') {
            if (typeof hydrateBerandaPinsFromConfigRow === 'function') {
                hydrateBerandaPinsFromConfigRow(rawJson);
            }
            return;
        }

        if (key === '__cfg_doc_links_v1') {
            try {
                const parsed = JSON.parse(rawJson);
                if (parsed && typeof parsed === 'object') {
                    PERMIT_LINK_DOC_KEYS.forEach(k => {
                        if (parsed[k] && typeof parsed[k] === 'object') {
                            const incomingUrl = String(parsed[k].url || '').trim();
                            const incomingNote = String(parsed[k].note || '').trim();
                            const incomingTs = Date.parse(String(parsed[k].updatedAt || r.updated_at || '')) || 0;
                            const current = docLinksConfigState[k] || {};
                            const currentTs = Date.parse(String(current.updatedAt || '')) || 0;
                            // Hanya terapkan mirror roster_pic bila data lebih baru atau saat ini belum terisi
                            if (current.url && currentTs > incomingTs) return;
                            if (!incomingUrl && !incomingNote && current.url) return;
                            docLinksConfigState[k] = {
                                url: incomingUrl,
                                label: String(parsed[k].label || (k === 'PERMIT_BIB' ? 'Pengajuan Permit BIB' : 'Pengajuan Permit TIA')).trim(),
                                note: incomingNote,
                                updatedAt: String(parsed[k].updatedAt || r.updated_at || '')
                            };
                            linksChanged = true;
                        }
                    });
                    if (Array.isArray(parsed.customLinks)) {
                        const incomingTs = Date.parse(String(parsed.customLinksUpdatedAt || r.updated_at || '')) || 0;
                        const currentTs = Date.parse(String(docLinksConfigState.customLinksUpdatedAt || '')) || 0;
                        if (!(docLinksConfigState.customLinks?.length && currentTs > incomingTs)) {
                            docLinksConfigState.customLinks = normalizeQuickLinksArray(parsed.customLinks);
                            docLinksConfigState.customLinksUpdatedAt = String(parsed.customLinksUpdatedAt || r.updated_at || '');
                            linksChanged = true;
                        }
                    }
                }
            } catch (_) { /* abaikan */ }
            return;
        }

        if (key.startsWith('__cfg_permit_sub_::')) {
            const subKey = key.slice('__cfg_permit_sub_::'.length);
            if (!subKey) return;
            try {
                const parsed = JSON.parse(rawJson);
                if (parsed && typeof parsed === 'object') {
                    const existing = permitSubmissionsState[subKey];
                    const mergedProofUrl = parsed.proofUrl || existing?.proofUrl || '';
                    permitSubmissionsState[subKey] = {
                        ...existing,
                        ...parsed,
                        proofUrl: mergedProofUrl
                    };
                    subsChanged = true;
                }
            } catch (_) { /* abaikan */ }
        }
    });

    if (linksChanged) saveDocLinksConfigLocal();
    if (subsChanged) savePermitSubmissionsLocal();
    if ((linksChanged || subsChanged) && typeof renderProfilSection === 'function' && typeof currentSection !== 'undefined' && currentSection === 'profil') {
        renderProfilSection();
    }
    if ((linksChanged || subsChanged) && typeof currentSection !== 'undefined' && currentSection === 'master' && typeof currentSubSection !== 'undefined' && currentSubSection === 'link-dokumen') {
        renderMasterDocLinksTab();
    }
    if (linksChanged && typeof renderGlobalSearchResults === 'function' && typeof currentSection !== 'undefined' && currentSection === 'searching') {
        renderGlobalSearchResults();
    }
}

function removePermitSubmissionLocalByFullKey(fullKey) {
    ensureDocLinksAndPermitLoaded();
    const prefix = '__cfg_permit_sub_::';
    const subKey = fullKey.startsWith(prefix) ? fullKey.slice(prefix.length) : fullKey;
    if (subKey && permitSubmissionsState[subKey]) {
        delete permitSubmissionsState[subKey];
        savePermitSubmissionsLocal();
    }
}

function getPermitDocLinkConfig(docKey) {
    ensureDocLinksAndPermitLoaded();
    const k = String(docKey || '').trim().toUpperCase();
    return docLinksConfigState[k] || { url: '', label: k === 'PERMIT_BIB' ? 'Pengajuan Permit BIB' : 'Pengajuan Permit TIA', note: '', updatedAt: '' };
}

function getPermitSubmissionRecord(nrp, docKey) {
    ensureDocLinksAndPermitLoaded();
    const subKey = normalizePermitSubKey(nrp, docKey);
    return subKey ? (permitSubmissionsState[subKey] || null) : null;
}

function upsertPermitSubmissionRecord(nrp, docKey, patchObj = {}) {
    ensureDocLinksAndPermitLoaded();
    const subKey = normalizePermitSubKey(nrp, docKey);
    if (!subKey) return null;
    const prev = permitSubmissionsState[subKey] || {};
    const next = {
        ...prev,
        ...patchObj,
        nrp: String(nrp || prev.nrp || '').trim(),
        docKey: String(docKey || prev.docKey || '').trim().toUpperCase(),
        updatedAt: new Date().toISOString()
    };
    permitSubmissionsState[subKey] = next;
    savePermitSubmissionsLocal();
    if (typeof pushPermitSubmissionToSupabase === 'function') {
        const cloudNext = { ...next };
        delete cloudNext._localProofPreview;
        if (cloudNext.proofUrl && /^data:/i.test(String(cloudNext.proofUrl))) cloudNext.proofUrl = '';
        pushPermitSubmissionToSupabase(subKey, cloudNext);
    }
    updateSidebarPermitBadge();
    if (typeof currentSection !== 'undefined' && currentSection === 'manpower' && typeof currentSubSection !== 'undefined' && currentSubSection === 'pengajuan-permit') {
        renderManpowerPengajuanPermitTab();
    }
    return next;
}

function ensureMasterDocLinksTabDom() {
    if (typeof document === 'undefined') return;
    const tabBar = document.getElementById('master-subtab-bar');
    if (tabBar && !tabBar.querySelector('[data-master-tab="link-dokumen"]')) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.setAttribute('onclick', "navigateTo('master', 'link-dokumen')");
        btn.setAttribute('data-master-tab', 'link-dokumen');
        btn.className = 'master-subtab-btn px-3 py-1.5 rounded-lg text-xs font-medium text-gray-600 hover:text-gray-800 transition-all inline-flex items-center gap-1.5';
        btn.innerHTML = '<i class="fa-solid fa-link"></i><span>Link Tautan Dokumen</span>';
        tabBar.appendChild(btn);
    }

    const masterSection = document.getElementById('section-master');
    if (masterSection && !document.getElementById('master-tab-link-dokumen')) {
        const panel = document.createElement('div');
        panel.id = 'master-tab-link-dokumen';
        panel.className = 'hidden flex-1 flex-col space-y-3 overflow-y-auto';
        panel.innerHTML = '<div id="master-doc-links-host" class="space-y-3"></div>';
        masterSection.appendChild(panel);
    }
}

function normalizeHttpLinkUrl(rawUrl) {
    const clean = String(rawUrl || '').trim();
    if (!clean) return '';
    if (/^https?:\/\//i.test(clean)) return clean;
    if (/^[a-z0-9.-]+\.[a-z]{2,}/i.test(clean)) return `https://${clean}`;
    return clean;
}

async function saveMasterDocLinkForm(docKey) {
    ensureDocLinksAndPermitLoaded();
    const k = String(docKey || '').trim().toUpperCase();
    if (!PERMIT_LINK_DOC_KEYS.includes(k)) return;
    const slug = k === 'PERMIT_BIB' ? 'bib' : 'tia';
    const urlInput = document.getElementById(`master-doc-link-url-${slug}`);
    const noteInput = document.getElementById(`master-doc-link-note-${slug}`);
    const rawUrl = (urlInput?.value || '').trim();
    const cleanUrl = normalizeHttpLinkUrl(rawUrl);

    if (cleanUrl && !/^https?:\/\//i.test(cleanUrl)) {
        if (typeof showToast === 'function') showToast('Format URL harus diawali https:// atau http://', 'error');
        return;
    }

    docLinksConfigState[k] = {
        url: cleanUrl,
        label: k === 'PERMIT_BIB' ? 'Pengajuan Permit BIB' : 'Pengajuan Permit TIA',
        note: (noteInput?.value || '').trim(),
        updatedAt: new Date().toISOString()
    };
    saveDocLinksConfigLocal();
    let syncResult = null;
    if (typeof pushDocLinksConfigToSupabase === 'function') {
        syncResult = await pushDocLinksConfigToSupabase(docLinksConfigState);
    }
    renderMasterDocLinksTab();
    if (typeof renderProfilSection === 'function' && typeof currentSection !== 'undefined' && currentSection === 'profil') {
        renderProfilSection();
    }
    if (typeof showToast === 'function') {
        if (syncResult && syncResult.ok === false) {
            showToast(`Link ${docLinksConfigState[k].label} tersimpan lokal, namun gagal sinkron ke Supabase. Periksa koneksi.`, 'error');
        } else {
            showToast(`Link ${docLinksConfigState[k].label} berhasil disimpan & disinkronkan ke Supabase.`, 'success');
        }
    }
}

function openMasterDocLinkTest(docKey) {
    const cfg = getPermitDocLinkConfig(docKey);
    if (!cfg.url) {
        if (typeof showToast === 'function') showToast('Link belum diisi.', 'info');
        return;
    }
    window.open(cfg.url, '_blank', 'noopener,noreferrer');
}

function updateQuickMenuLinkIconPreview(rawTitle) {
    const previewEl = document.getElementById('master-quick-link-icon-preview');
    if (!previewEl) return;
    const meta = resolveQuickLinkIconMeta(rawTitle);
    previewEl.className = `w-11 h-11 rounded-xl ${meta.bg} ${meta.text} border ${meta.border} flex items-center justify-center shrink-0 transition-all`;
    previewEl.innerHTML = `<i class="fa-solid ${meta.icon} text-base"></i>`;
}

function ensureMasterDocLinkModalDom() {
    if (typeof document === 'undefined') return null;
    let modal = document.getElementById('modal-master-doc-link');
    if (modal) return modal;

    modal = document.createElement('div');
    modal.id = 'modal-master-doc-link';
    modal.className = 'fixed inset-0 z-[95] hidden items-center justify-center bg-black/55 backdrop-blur-xs p-4';
    modal.addEventListener('click', (e) => {
        if (e.target === modal) closeMasterDocLinkModal();
    });
    modal.innerHTML = `
        <div class="relative w-full max-w-md bg-white rounded-2xl border border-gray-200 shadow-2xl overflow-hidden flex flex-col">
            <div class="px-4 py-3 border-b border-gray-100 flex items-center justify-between gap-2">
                <div class="flex items-center gap-2.5 min-w-0">
                    <div id="master-quick-link-icon-preview" title="Ikon otomatis sesuai judul"
                        class="w-11 h-11 rounded-xl bg-teal-50 text-teal-600 border border-teal-200/80 flex items-center justify-center shrink-0 transition-all">
                        <i class="fa-solid fa-arrow-up-right-from-square text-base"></i>
                    </div>
                    <div class="min-w-0">
                        <h3 id="modal-master-doc-link-heading" class="text-xs font-bold text-gray-800 truncate">Tambah Link Tautan</h3>
                        <p class="text-[10px] text-gray-400">Ikon otomatis menyesuaikan kata kunci judul.</p>
                    </div>
                </div>
                <button type="button" onclick="closeMasterDocLinkModal()"
                    class="w-7 h-7 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-500 flex items-center justify-center shrink-0 cursor-pointer">
                    <i class="fa-solid fa-xmark text-xs"></i>
                </button>
            </div>
            <div class="p-4 space-y-3">
                <div>
                    <label for="mdl-link-title" class="block text-[10.5px] font-semibold text-gray-600 mb-1">Judul Link</label>
                    <input type="text" id="mdl-link-title" oninput="updateQuickMenuLinkIconPreview(this.value)"
                        placeholder="Contoh: Pengajuan Permit BIB, Slip Gaji, Form Cuti"
                        class="w-full px-3 py-2 rounded-xl border border-gray-200 bg-gray-50 focus:bg-white text-xs text-gray-800 focus:outline-none focus:ring-2 focus:ring-teal-500 transition-all">
                </div>
                <div>
                    <label for="mdl-link-url" class="block text-[10.5px] font-semibold text-gray-600 mb-1">URL Link Tujuan</label>
                    <input type="url" id="mdl-link-url"
                        placeholder="https://forms.gle/... atau tautan portal"
                        class="w-full px-3 py-2 rounded-xl border border-gray-200 bg-gray-50 focus:bg-white text-xs text-gray-800 focus:outline-none focus:ring-2 focus:ring-teal-500 transition-all">
                </div>
                <div>
                    <label for="mdl-link-note" class="block text-[10.5px] font-semibold text-gray-600 mb-1">Keterangan (Opsional)</label>
                    <input type="text" id="mdl-link-note"
                        placeholder="Contoh: Isi formulir lalu screenshot bukti kirim"
                        class="w-full px-3 py-2 rounded-xl border border-gray-200 bg-gray-50 focus:bg-white text-xs text-gray-800 focus:outline-none focus:ring-2 focus:ring-teal-500 transition-all">
                </div>
            </div>
            <div class="px-4 py-3 border-t border-gray-100 bg-gray-50/70 flex items-center justify-end gap-2">
                <button type="button" onclick="closeMasterDocLinkModal()"
                    class="px-3.5 py-1.5 rounded-xl border border-gray-200 bg-white hover:bg-gray-100 text-gray-600 text-xs font-semibold transition-colors cursor-pointer">
                    Batal
                </button>
                <button type="button" onclick="saveMasterDocLinkModal()"
                    class="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold shadow-sm transition-colors cursor-pointer">
                    <i class="fa-solid fa-floppy-disk text-[11px]"></i>
                    <span>Simpan Link</span>
                </button>
            </div>
        </div>
    `;
    document.body.appendChild(modal);
    return modal;
}

function openMasterDocLinkModal(targetId = null) {
    ensureDocLinksAndPermitLoaded();
    const modal = ensureMasterDocLinkModalDom();
    if (!modal) return;

    editingQuickMenuLinkId = targetId ? String(targetId) : null;
    const headingEl = document.getElementById('modal-master-doc-link-heading');
    const titleEl = document.getElementById('mdl-link-title');
    const urlEl = document.getElementById('mdl-link-url');
    const noteEl = document.getElementById('mdl-link-note');

    let initialTitle = '';
    let initialUrl = '';
    let initialNote = '';

    if (editingQuickMenuLinkId && PERMIT_LINK_DOC_KEYS.includes(editingQuickMenuLinkId)) {
        const cfg = getPermitDocLinkConfig(editingQuickMenuLinkId);
        initialTitle = cfg.label || (editingQuickMenuLinkId === 'PERMIT_BIB' ? 'Pengajuan Permit BIB' : 'Pengajuan Permit TIA');
        initialUrl = cfg.url || '';
        initialNote = cfg.note || '';
        if (headingEl) headingEl.textContent = `Edit Link · ${initialTitle}`;
    } else if (editingQuickMenuLinkId) {
        const target = (docLinksConfigState.customLinks || []).find(x => String(x.id) === editingQuickMenuLinkId);
        if (target) {
            initialTitle = target.title || '';
            initialUrl = target.url || '';
            initialNote = target.note || '';
        }
        if (headingEl) headingEl.textContent = 'Edit Link Tautan';
    } else {
        if (headingEl) headingEl.textContent = 'Tambah Link Tautan Baru';
    }

    if (titleEl) titleEl.value = initialTitle;
    if (urlEl) urlEl.value = initialUrl;
    if (noteEl) noteEl.value = initialNote;
    updateQuickMenuLinkIconPreview(initialTitle);

    modal.classList.remove('hidden');
    modal.classList.add('flex');
    setTimeout(() => titleEl?.focus(), 40);
}

function closeMasterDocLinkModal() {
    editingQuickMenuLinkId = null;
    const modal = document.getElementById('modal-master-doc-link');
    if (modal) {
        modal.classList.add('hidden');
        modal.classList.remove('flex');
    }
}

async function saveMasterDocLinkModal() {
    ensureDocLinksAndPermitLoaded();
    const titleEl = document.getElementById('mdl-link-title');
    const urlEl = document.getElementById('mdl-link-url');
    const noteEl = document.getElementById('mdl-link-note');
    const title = String(titleEl?.value || '').trim();
    const cleanUrl = normalizeHttpLinkUrl(urlEl?.value || '');
    const note = String(noteEl?.value || '').trim();

    if (!title) {
        if (typeof showToast === 'function') showToast('Judul link wajib diisi.', 'warning');
        titleEl?.focus();
        return;
    }
    if (!cleanUrl || !/^https?:\/\//i.test(cleanUrl)) {
        if (typeof showToast === 'function') showToast('URL link wajib diisi dan diawali https:// atau http://', 'error');
        urlEl?.focus();
        return;
    }

    const nowIso = new Date().toISOString();
    const targetId = editingQuickMenuLinkId;
    const isPermitKey = Boolean(targetId && PERMIT_LINK_DOC_KEYS.includes(targetId));

    if (isPermitKey) {
        docLinksConfigState[targetId] = {
            url: cleanUrl,
            label: title,
            note,
            updatedAt: nowIso
        };
    } else {
        const list = Array.isArray(docLinksConfigState.customLinks) ? [...docLinksConfigState.customLinks] : [];
        if (targetId) {
            const idx = list.findIndex(x => String(x.id) === String(targetId));
            if (idx >= 0) {
                list[idx] = { ...list[idx], title, url: cleanUrl, note, updatedAt: nowIso };
            } else {
                list.push({ id: `ql_${Date.now()}`, title, url: cleanUrl, note, updatedAt: nowIso });
            }
        } else {
            list.push({ id: `ql_${Date.now()}`, title, url: cleanUrl, note, updatedAt: nowIso });
        }
        docLinksConfigState.customLinks = list;
        docLinksConfigState.customLinksUpdatedAt = nowIso;
    }

    saveDocLinksConfigLocal();
    closeMasterDocLinkModal();

    let syncResult = null;
    if (typeof pushDocLinksConfigToSupabase === 'function') {
        syncResult = await pushDocLinksConfigToSupabase(docLinksConfigState);
    }

    renderMasterDocLinksTab();
    if (typeof renderProfilSection === 'function' && typeof currentSection !== 'undefined' && currentSection === 'profil') {
        renderProfilSection();
    }
    if (typeof renderGlobalSearchResults === 'function' && typeof currentSection !== 'undefined' && currentSection === 'searching') {
        renderGlobalSearchResults();
    }
    if (typeof showToast === 'function') {
        if (syncResult && syncResult.ok === false) {
            showToast(`Link "${title}" tersimpan lokal, namun gagal sinkron ke Supabase.`, 'error');
        } else {
            showToast(`Link "${title}" berhasil disimpan & disinkronkan.`, 'success');
        }
    }
}

async function deleteQuickMenuLink(linkId) {
    ensureDocLinksAndPermitLoaded();
    const idStr = String(linkId || '');
    const nowIso = new Date().toISOString();

    if (PERMIT_LINK_DOC_KEYS.includes(idStr)) {
        const cfg = getPermitDocLinkConfig(idStr);
        const lbl = cfg.label || (idStr === 'PERMIT_BIB' ? 'Pengajuan Permit BIB' : 'Pengajuan Permit TIA');
        const execResetLink = async () => {
            docLinksConfigState[idStr] = {
                url: '',
                label: idStr === 'PERMIT_BIB' ? 'Pengajuan Permit BIB' : 'Pengajuan Permit TIA',
                note: '',
                updatedAt: nowIso
            };
            saveDocLinksConfigLocal();
            if (typeof pushDocLinksConfigToSupabase === 'function') {
                await pushDocLinksConfigToSupabase(docLinksConfigState);
            }
            renderMasterDocLinksTab();
            if (typeof renderProfilSection === 'function' && typeof currentSection !== 'undefined' && currentSection === 'profil') {
                renderProfilSection();
            }
            if (typeof renderGlobalSearchResults === 'function' && typeof currentSection !== 'undefined' && currentSection === 'searching') {
                renderGlobalSearchResults();
            }
            if (typeof showToast === 'function') showToast(`Link "${lbl}" telah dihapus.`, 'success');
        };
        if (typeof openConfirmDeleteModal === 'function') {
            openConfirmDeleteModal({
                title: 'Hapus Link Tautan?',
                message: `Hapus / kosongkan link tautan "<strong>${escapeHtml(lbl)}</strong>"?`,
                confirmText: 'Ya, Hapus',
                onConfirm: execResetLink
            });
        } else if (window.confirm(`Hapus / kosongkan link tautan "${lbl}"?`)) {
            await execResetLink();
        }
        return;
    }

    const list = Array.isArray(docLinksConfigState.customLinks) ? [...docLinksConfigState.customLinks] : [];
    const target = list.find(x => String(x.id) === idStr);
    if (!target) return;
    const execDeleteCustom = async () => {
        docLinksConfigState.customLinks = list.filter(x => String(x.id) !== idStr);
        docLinksConfigState.customLinksUpdatedAt = nowIso;
        saveDocLinksConfigLocal();

        if (typeof pushDocLinksConfigToSupabase === 'function') {
            await pushDocLinksConfigToSupabase(docLinksConfigState);
        }
        renderMasterDocLinksTab();
        if (typeof renderGlobalSearchResults === 'function' && typeof currentSection !== 'undefined' && currentSection === 'searching') {
            renderGlobalSearchResults();
        }
        if (typeof showToast === 'function') {
            showToast(`Link "${target.title}" berhasil dihapus.`, 'success');
        }
    };
    if (typeof openConfirmDeleteModal === 'function') {
        openConfirmDeleteModal({
            title: 'Hapus Link Tautan?',
            message: `Hapus link tautan "<strong>${escapeHtml(target.title || '-')}</strong>"?`,
            confirmText: 'Ya, Hapus',
            onConfirm: execDeleteCustom
        });
    } else if (window.confirm(`Hapus link tautan "${target.title}"?`)) {
        await execDeleteCustom();
    }
}

function showPermitStillSafeModal(titleText, messageText, detailText = '') {
    const existing = document.getElementById('modal-permit-safe-info');
    if (existing) existing.remove();
    const isDark = document.documentElement.getAttribute('data-pantau-theme') === 'obsidian-glass';
    const overlay = document.createElement('div');
    overlay.id = 'modal-permit-safe-info';
    overlay.className = 'fixed inset-0 z-[9999] flex items-center justify-center p-4';
    overlay.style.background = isDark ? 'rgba(8, 9, 12, 0.72)' : 'rgba(15, 23, 42, 0.45)';
    overlay.style.backdropFilter = 'blur(8px)';
    overlay.style.webkitBackdropFilter = 'blur(8px)';

    const cardBg = isDark
        ? 'linear-gradient(155deg, rgba(36, 36, 40, 0.96) 0%, rgba(24, 24, 27, 0.98) 100%)'
        : '#FFFFFF';
    const cardBorder = isDark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(226, 232, 240, 0.95)';
    const titleColor = isDark ? '#F5F5F7' : '#0F172A';
    const msgColor = isDark ? '#D4D4D8' : '#475569';
    const detailBg = isDark ? 'rgba(16, 185, 129, 0.12)' : '#ECFDF5';
    const detailBorder = isDark ? 'rgba(16, 185, 129, 0.28)' : '#A7F3D0';
    const detailColor = isDark ? '#6EE7B7' : '#047857';
    const btnBg = isDark ? 'rgba(255, 255, 255, 0.12)' : '#0F172A';
    const btnBorder = isDark ? 'rgba(255, 255, 255, 0.20)' : '#0F172A';

    overlay.innerHTML = `
        <div role="dialog" aria-modal="true" class="w-full max-w-[340px] rounded-2xl p-5 shadow-2xl" style="background:${cardBg};border:1px solid ${cardBorder};">
            <div class="flex flex-col items-center text-center">
                <div class="w-11 h-11 rounded-full flex items-center justify-center mb-3" style="background:rgba(16,185,129,0.14);border:1px solid rgba(16,185,129,0.32);color:#10B981;">
                    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                        <path d="M12 2.5L4.5 5.7v5.4c0 4.8 3.2 9.1 7.5 10.4 4.3-1.3 7.5-5.6 7.5-10.4V5.7L12 2.5z"/>
                        <path d="M9 12.2l2.1 2.1 4.2-4.4"/>
                    </svg>
                </div>
                <h3 class="text-[15px] font-bold leading-snug" style="color:${titleColor};">${escapeHtml(titleText)}</h3>
                <p class="mt-1.5 text-[12.5px] leading-relaxed" style="color:${msgColor};">${escapeHtml(messageText)}</p>
                ${detailText ? `<div class="mt-3 w-full px-3 py-2 rounded-xl text-[11.5px] font-semibold font-mono" style="background:${detailBg};border:1px solid ${detailBorder};color:${detailColor};">${escapeHtml(detailText)}</div>` : ''}
            </div>
            <button type="button" data-close-permit-safe="1" class="mt-4 w-full py-2.5 px-4 rounded-xl text-[12.5px] font-bold text-white transition active:scale-[0.98] cursor-pointer" style="background:${btnBg};border:1px solid ${btnBorder};">Mengerti</button>
        </div>
    `;

    const closeModal = () => overlay.remove();
    overlay.addEventListener('click', (e) => {
        if (e.target === overlay || e.target.closest('[data-close-permit-safe]')) closeModal();
    });
    document.body.appendChild(overlay);
}

function openQuickMenuLinkUrl(linkId, fromManpowerMenu = false) {
    const idStr = String(linkId || '');
    if (PERMIT_LINK_DOC_KEYS.includes(idStr)) {
        if (fromManpowerMenu) {
            const docLabel = idStr === 'PERMIT_BIB' ? 'Permit BIB' : 'Permit TIA';
            const mp = (typeof getActiveRegisteredManpowerForNotif === 'function')
                ? getActiveRegisteredManpowerForNotif()
                : null;
            if (mp) {
                const allowedDocs = typeof getAllowedDocsForRole === 'function' ? getAllowedDocsForRole(mp.jabatan) : [];
                if (Array.isArray(allowedDocs) && allowedDocs.length > 0 && !allowedDocs.includes(idStr)) {
                    showPermitStillSafeModal(
                        `${docLabel} Tidak Diwajibkan`,
                        `Dokumen ${docLabel} tidak termasuk persyaratan untuk jabatan Anda saat ini.`
                    );
                    return;
                }
                const dt = mp.docs?.[idStr] || '';
                const ev = typeof evaluateDocumentStatus === 'function' ? evaluateDocumentStatus(idStr, dt) : null;
                const isDueForRenewal = Boolean(ev && ['warning', 'kritis', 'mati'].includes(ev.level));

                if (isDueForRenewal) {
                    if (typeof navigateTo === 'function') navigateTo('profil');
                    if (typeof showToast === 'function') {
                        showToast(`${docLabel} sudah masuk masa pengajuan · lanjutkan pengajuan bertahap di halaman Profil.`, 'info');
                    }
                    setTimeout(() => {
                        const docRow = document.querySelector(`#profil-content-host [data-profil-doc-key="${idStr}"]`);
                        if (docRow && typeof docRow.scrollIntoView === 'function') {
                            docRow.scrollIntoView({ behavior: 'smooth', block: 'center' });
                        }
                    }, 180);
                    return;
                }

                if (ev && ev.level === 'aman') {
                    const formattedDate = (typeof formatDateID === 'function' && dt) ? formatDateID(dt) : dt;
                    showPermitStillSafeModal(
                        `${docLabel} Masih Aman`,
                        `Masa berlaku ${docLabel} Anda masih aman dan belum memasuki masa peringatan pengajuan perpanjangan.`,
                        `Berlaku s.d. ${formattedDate} (${ev.subText || ''})`
                    );
                    return;
                }

                // Jika tanggal dokumen belum diisi, arahkan ke Profil untuk cek/pengajuan
                if (typeof navigateTo === 'function') navigateTo('profil');
                if (typeof showToast === 'function') {
                    showToast(`Silakan periksa status ${docLabel} Anda di halaman Profil.`, 'info');
                }
                return;
            }
        }
        openMasterDocLinkTest(idStr);
        return;
    }
    const list = getQuickMenuLinks();
    const target = list.find(x => String(x.id) === idStr);
    if (!target || !target.url) {
        if (typeof showToast === 'function') showToast('Link belum diisi.', 'info');
        return;
    }
    window.open(target.url, '_blank', 'noopener,noreferrer');
}
window.updateQuickMenuLinkIconPreview = updateQuickMenuLinkIconPreview;
window.openMasterDocLinkModal = openMasterDocLinkModal;
window.closeMasterDocLinkModal = closeMasterDocLinkModal;
window.saveMasterDocLinkModal = saveMasterDocLinkModal;
window.deleteQuickMenuLink = deleteQuickMenuLink;
window.openQuickMenuLinkUrl = openQuickMenuLinkUrl;
window.resolveQuickLinkIconMeta = resolveQuickLinkIconMeta;
window.getQuickMenuLinks = getQuickMenuLinks;

function autoClearUpdatedPermitSubmissions(targetMps = null, opts = {}) {
    ensureDocLinksAndPermitLoaded();
    const entries = Object.entries(permitSubmissionsState || {});
    if (!entries.length) return [];

    const mpPool = Array.isArray(targetMps) && targetMps.length
        ? targetMps
        : (typeof manpowerState !== 'undefined' && Array.isArray(manpowerState) ? manpowerState : []);
    if (!mpPool.length) return [];

    const byNrp = new Map();
    const byId = new Map();
    mpPool.forEach(m => {
        if (!m) return;
        const n = String(m.nrp || '').trim().toLowerCase();
        if (n) byNrp.set(n, m);
        if (m.id !== undefined && m.id !== null) byId.set(String(m.id), m);
    });

    const clearedKeys = [];
    entries.forEach(([subKey, rec]) => {
        if (!rec || !rec.docKey) return;
        const docKey = String(rec.docKey || '').trim().toUpperCase();
        const recNrp = String(rec.nrp || '').trim().toLowerCase();
        const mp = (recNrp && byNrp.get(recNrp)) || (rec.mpId != null && byId.get(String(rec.mpId))) || null;
        if (!mp) return;

        const currDate = String(mp.docs?.[docKey] || '').trim();
        const submitDate = String(rec.docDateAtSubmit || '').trim();
        let isUpdated = false;

        // 1. Tanggal dokumen permit berubah dari tanggal saat pengajuan (atau tadinya kosong kini terisi)
        if (currDate && currDate !== submitDate) {
            isUpdated = true;
        }
        // 2. Fallback bila docDateAtSubmit tidak terekam, namun dokumen kini sudah aktif aman (> 30 hari)
        if (!isUpdated && currDate && !submitDate && typeof getDocStatus === 'function') {
            const st = getDocStatus(currDate);
            if (st === 'active' || st === 'valid' || st === 'ok') {
                isUpdated = true;
            }
        }

        if (isUpdated) {
            delete permitSubmissionsState[subKey];
            clearedKeys.push(subKey);
            if (typeof deletePermitSubmissionFromSupabase === 'function') {
                deletePermitSubmissionFromSupabase(subKey).catch(() => { });
            }
        }
    });

    if (clearedKeys.length > 0) {
        savePermitSubmissionsLocal();
        updateSidebarPermitBadge();
        if (!opts.skipRenderTab && typeof currentSection !== 'undefined' && currentSection === 'manpower' && typeof currentSubSection !== 'undefined' && currentSubSection === 'pengajuan-permit') {
            renderManpowerPengajuanPermitTab();
        }
        if (typeof currentSection !== 'undefined' && currentSection === 'master' && typeof currentSubSection !== 'undefined' && currentSubSection === 'link-dokumen') {
            renderMasterDocLinksTab();
        }
        if (typeof renderProfilSection === 'function' && typeof currentSection !== 'undefined' && currentSection === 'profil') {
            renderProfilSection();
        }
    }
    return clearedKeys;
}

async function resetPermitSubmissionByAdmin(subKey) {
    ensureDocLinksAndPermitLoaded();
    const sub = subKey ? permitSubmissionsState[subKey] : null;
    if (!sub) return;
    const docLabel = sub.docKey === 'PERMIT_BIB'
        ? 'Permit BIB'
        : (sub.docKey === 'PERMIT_TIA' ? 'Permit TIA' : (sub.docKey || 'Permit'));
    const nama = sub.nama || sub.nrp || 'Manpower';
    const nrp = sub.nrp || '-';
    const runReset = async () => {
        delete permitSubmissionsState[subKey];
        savePermitSubmissionsLocal();
        if (typeof deletePermitSubmissionFromSupabase === 'function') {
            await deletePermitSubmissionFromSupabase(subKey);
        }
        updateSidebarPermitBadge();
        renderManpowerPengajuanPermitTab();
        renderMasterDocLinksTab();
        if (typeof renderProfilSection === 'function' && typeof currentSection !== 'undefined' && currentSection === 'profil') {
            renderProfilSection();
        }
        if (typeof showToast === 'function') {
            showToast('Status pengajuan permit telah ditandai selesai / direset.', 'success');
        }
    };
    if (typeof openConfirmDeleteModal === 'function') {
        openConfirmDeleteModal({
            title: 'Konfirmasi Selesai / Reset Permit',
            message: `Tandai pengajuan <strong>${escapeHtml(docLabel)}</strong> milik <strong>${escapeHtml(nama)}</strong> (${escapeHtml(nrp)}) sebagai selesai dan reset status pengajuannya?`,
            confirmText: 'Ya, Selesai / Reset',
            confirmIcon: 'fa-rotate-left',
            danger: true,
            onConfirm: runReset
        });
    } else if (window.confirm(`Tandai pengajuan ${docLabel} milik ${nama} (${nrp}) sebagai selesai dan reset statusnya?`)) {
        await runReset();
    }
}

function extractGoogleDriveFileIdFromUrl(url) {
    const raw = String(url || '').trim();
    if (!raw) return '';
    let m = raw.match(/lh3\.googleusercontent\.com\/d\/([a-zA-Z0-9_-]+)/i);
    if (m && m[1]) return m[1];
    m = raw.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/i);
    if (m && m[1]) return m[1];
    m = raw.match(/[?&]id=([a-zA-Z0-9_-]+)/i);
    if (m && m[1]) return m[1];
    return '';
}

function resolvePermitProofDisplayUrl(subRec) {
    if (!subRec || typeof subRec !== 'object') return '';
    const rawUrl = String(subRec.proofUrl || subRec.proof_url || '').trim();
    const rawDriveId = String(subRec.proofDriveFileId || subRec.proof_drive_file_id || '').trim()
        || extractGoogleDriveFileIdFromUrl(rawUrl);

    if (rawUrl && /^https?:\/\//i.test(rawUrl)) {
        if (/^https?:\/\/drive\.google\.com\/file\/d\//i.test(rawUrl) && rawDriveId) {
            return `https://lh3.googleusercontent.com/d/${encodeURIComponent(rawDriveId)}=w1600`;
        }
        return rawUrl;
    }
    if (rawDriveId) {
        return `https://lh3.googleusercontent.com/d/${encodeURIComponent(rawDriveId)}=w1600`;
    }
    const localPrev = String(subRec._localProofPreview || '').trim();
    if (localPrev && /^data:image\//i.test(localPrev)) {
        return localPrev;
    }
    return '';
}

function openPermitProofLightbox(imgUrl, caption = 'Bukti Pengajuan Permit') {
    const cleanUrl = String(imgUrl || '').trim();
    if (!cleanUrl) {
        if (typeof showToast === 'function') showToast('Foto bukti pengajuan tidak tersedia.', 'info');
        return;
    }
    const fileId = extractGoogleDriveFileIdFromUrl(cleanUrl);
    const displayUrl = (/^https?:\/\/drive\.google\.com\/file\/d\//i.test(cleanUrl) && fileId)
        ? `https://lh3.googleusercontent.com/d/${encodeURIComponent(fileId)}=w1600`
        : cleanUrl;

    let modal = document.getElementById('modal-permit-proof-preview');
    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'modal-permit-proof-preview';
        modal.className = 'fixed inset-0 z-[95] hidden flex-col items-center justify-center p-3 sm:p-6 bg-black/85 backdrop-blur-xs';
        modal.addEventListener('click', (e) => {
            if (modal.dataset.suppressNextCloseClick === '1') return;
            if (e.target.closest('a, button')) return;
            closePermitProofLightbox();
        });
        modal.innerHTML = `
            <div class="w-full max-w-4xl flex items-center justify-between gap-3 mb-2.5 text-white">
                <div class="min-w-0">
                    <p id="permit-proof-preview-title" class="text-xs sm:text-sm font-bold truncate">Bukti Pengajuan Permit</p>
                </div>
                <div class="flex items-center gap-2 shrink-0">
                    <button type="button" onclick="closePermitProofLightbox()"
                        class="w-8 h-8 rounded-lg bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors cursor-pointer">
                        <i class="fa-solid fa-xmark text-sm"></i>
                    </button>
                </div>
            </div>
            <div class="relative w-full max-w-4xl flex-1 min-h-0 flex items-center justify-center">
                <img id="permit-proof-preview-img" src="" alt="Bukti Pengajuan" class="max-w-full max-h-[82vh] rounded-xl shadow-2xl object-contain bg-black/30 select-none">
            </div>
        `;
        document.body.appendChild(modal);
    }
    const titleEl = document.getElementById('permit-proof-preview-title');
    const imgEl = document.getElementById('permit-proof-preview-img');
    if (titleEl) titleEl.textContent = caption;
    if (imgEl) {
        imgEl.dataset.fbStep = '0';
        imgEl.onerror = () => {
            const step = Number(imgEl.dataset.fbStep || '0');
            if (fileId && step === 0) {
                imgEl.dataset.fbStep = '1';
                imgEl.src = `https://drive.google.com/thumbnail?id=${encodeURIComponent(fileId)}&sz=w1600`;
                return;
            }
            if (fileId && step === 1) {
                imgEl.dataset.fbStep = '2';
                imgEl.src = `https://drive.google.com/uc?export=view&id=${encodeURIComponent(fileId)}`;
                return;
            }
            imgEl.onerror = null;
            if (typeof showToast === 'function') {
                showToast('Gagal memuat gambar bukti pengajuan dari Google Drive.', 'error');
            }
        };
        imgEl.src = displayUrl;
        resetDesktopPhotoZoom(imgEl);
        attachDesktopPhotoWheelZoom(modal, imgEl);
    }
    modal.classList.remove('hidden');
    modal.classList.add('flex');
}

function closePermitProofLightbox() {
    const modal = document.getElementById('modal-permit-proof-preview');
    const imgEl = document.getElementById('permit-proof-preview-img');
    if (imgEl) resetDesktopPhotoZoom(imgEl);
    if (modal) {
        modal.classList.add('hidden');
        modal.classList.remove('flex');
    }
}

function renderMasterDocLinksTab() {
    ensureMasterDocLinksTabDom();
    ensureDocLinksAndPermitLoaded();
    const host = document.getElementById('master-doc-links-host');
    if (!host) return;

    const bibCfg = getPermitDocLinkConfig('PERMIT_BIB');
    const tiaCfg = getPermitDocLinkConfig('PERMIT_TIA');

    const formatTs = (iso) => {
        if (!iso) return 'Belum diatur';
        const d = new Date(iso);
        if (isNaN(d.getTime())) return iso;
        return d.toLocaleString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    };

    const buildUnifiedLinkCard = ({ id, title, url, note, updatedAt, isPermitKey }) => {
        const hasUrl = Boolean(url);
        const iconMeta = resolveQuickLinkIconMeta(title);
        const idSafe = escapeJsString(id);
        return `
            <div class="bg-white rounded-xl border border-gray-200 shadow-sm p-4 flex flex-col justify-between gap-3">
                <div class="space-y-2.5">
                    <div class="flex items-start justify-between gap-2">
                        <div class="flex items-center gap-2.5 min-w-0">
                            <div class="w-9 h-9 rounded-xl ${iconMeta.bg} ${iconMeta.text} border ${iconMeta.border} flex items-center justify-center shrink-0">
                                <i class="fa-solid ${iconMeta.icon} text-sm"></i>
                            </div>
                            <div class="min-w-0">
                                <h4 class="text-xs font-bold text-gray-800 truncate">${escapeHtml(title)}</h4>
                                <p class="text-[10px] text-gray-500 truncate">${escapeHtml(note || (isPermitKey ? 'Tampil otomatis di Permit Profil & Menu Cari' : 'Tampil di Menu Cari karyawan'))}</p>
                            </div>
                        </div>
                        <span class="px-2 py-0.5 rounded-full text-[9.5px] font-bold ${hasUrl ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-amber-50 text-amber-700 border border-amber-200'} shrink-0">
                            ${hasUrl ? 'Aktif' : 'Belum Diisi'}
                        </span>
                    </div>
                    <div class="rounded-lg bg-gray-50 border border-gray-100 px-2.5 py-1.5">
                        <p class="text-[10.5px] font-mono ${hasUrl ? 'text-teal-700' : 'text-gray-400 italic'} truncate" title="${escapeHtml(url || '')}">
                            ${hasUrl ? escapeHtml(url) : 'URL belum diisi'}
                        </p>
                    </div>
                </div>
                <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-gray-100">
                    <span class="text-[9.5px] text-gray-400">Diubah: ${escapeHtml(formatTs(updatedAt))}</span>
                    <div class="flex items-center gap-1.5">
                        ${hasUrl ? `
                        <button type="button" onclick="openQuickMenuLinkUrl('${idSafe}')"
                            class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 text-[11px] font-semibold transition-colors cursor-pointer">
                            <i class="fa-solid fa-arrow-up-right-from-square text-[10px] text-teal-600"></i><span>Buka</span>
                        </button>` : ''}
                        <button type="button" onclick="openQuickMenuLinkKebabMenu(this, event, '${idSafe}', ${(hasUrl || !isPermitKey) ? 'true' : 'false'})"
                            title="Menu Opsi Link" aria-label="Menu Opsi Link"
                            class="w-7 h-7 rounded-full hover:bg-gray-100 text-gray-400 hover:text-gray-700 inline-flex items-center justify-center transition-colors cursor-pointer">
                            <i class="fa-solid fa-ellipsis-vertical text-xs"></i>
                        </button>
                    </div>
                </div>
            </div>
        `;
    };

    const submissionsCount = Object.values(permitSubmissionsState || {}).filter(x => x && x.nrp && x.docKey).length;
    const allCards = [
        {
            id: 'PERMIT_BIB',
            title: bibCfg.label || 'Pengajuan Permit BIB',
            url: bibCfg.url || '',
            note: bibCfg.note || '',
            updatedAt: bibCfg.updatedAt || '',
            isPermitKey: true
        },
        {
            id: 'PERMIT_TIA',
            title: tiaCfg.label || 'Pengajuan Permit TIA',
            url: tiaCfg.url || '',
            note: tiaCfg.note || '',
            updatedAt: tiaCfg.updatedAt || '',
            isPermitKey: true
        },
        ...(Array.isArray(docLinksConfigState.customLinks) ? docLinksConfigState.customLinks.map(x => ({
            id: x.id,
            title: x.title,
            url: x.url,
            note: x.note || '',
            updatedAt: x.updatedAt || '',
            isPermitKey: false
        })) : [])
    ];

    host.innerHTML = `
        <div class="rounded-xl bg-teal-50/60 border border-teal-200/70 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
            <div class="flex items-start gap-2.5 min-w-0 flex-1">
                <i class="fa-solid fa-circle-info text-teal-600 text-xs mt-0.5 shrink-0"></i>
                <p class="text-[11px] text-gray-700 leading-relaxed">
                    Semua link aktif di bawah otomatis tampil sebagai menu pada tab <strong>Cari</strong> khusus akun karyawan (non-Admin, GL, &amp; Section) dengan ikon otomatis sesuai judul. <strong>Permit BIB</strong> &amp; <strong>Permit TIA</strong> juga terhubung ke pengajuan permit di profil.
                </p>
            </div>
            <div class="flex flex-wrap items-center gap-2 shrink-0">
                <button type="button" onclick="navigateTo('manpower', 'pengajuan-permit')"
                    class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-teal-200 bg-white hover:bg-teal-500 text-teal-700 hover:text-white text-[11px] font-semibold transition-colors cursor-pointer">
                    <i class="fa-solid fa-file-signature text-[10px]"></i>
                    <span>Pantauan Pengajuan Permit (${submissionsCount})</span>
                </button>
                <button type="button" onclick="openMasterDocLinkModal()"
                    class="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-[11px] font-semibold shadow-sm transition-colors cursor-pointer">
                    <i class="fa-solid fa-plus text-[10px]"></i>
                    <span>Tambah Link</span>
                </button>
            </div>
        </div>

        <div class="grid grid-cols-1 lg:grid-cols-2 gap-3">
            ${allCards.map(c => buildUnifiedLinkCard(c)).join('')}
        </div>
    `;
}

function updateSidebarPermitBadge() {
    ensureDocLinksAndPermitLoaded();
    const count = Object.values(permitSubmissionsState || {}).filter(x => x && x.nrp && x.docKey).length;
    const badge = document.getElementById('sidebar-permit-sub-badge');
    if (badge) {
        badge.textContent = String(count);
        badge.classList.toggle('hidden', count === 0);
    }
}

function ensureManpowerSubViewsDom() {
    if (typeof document === 'undefined') return;
    const sec = document.getElementById('section-manpower');
    if (!sec) return;

    if (!document.getElementById('manpower-tab-dokumen')) {
        const docWrap = document.createElement('div');
        docWrap.id = 'manpower-tab-dokumen';
        docWrap.className = 'flex flex-1 flex-col space-y-3 min-h-0';
        const existingChildren = Array.from(sec.children);
        existingChildren.forEach(ch => docWrap.appendChild(ch));
        sec.appendChild(docWrap);
    }

    if (!document.getElementById('manpower-tab-pengajuan-permit')) {
        const permitTab = document.createElement('div');
        permitTab.id = 'manpower-tab-pengajuan-permit';
        permitTab.className = 'hidden flex-1 flex-col space-y-3 min-h-0 overflow-y-auto';
        permitTab.innerHTML = '<div id="manpower-pengajuan-permit-host" class="space-y-3"></div>';
        sec.appendChild(permitTab);
    }
}

let _permitTabSearchQuery = '';
let _permitTabDocFilter = 'all';
let _permitTabStatusFilter = 'all';

function onManpowerPermitFilterChange() {
    _permitTabSearchQuery = (document.getElementById('mp-permit-search')?.value || '').trim().toLowerCase();
    _permitTabDocFilter = document.getElementById('mp-permit-doc-filter')?.value || 'all';
    _permitTabStatusFilter = document.getElementById('mp-permit-status-filter')?.value || 'all';
    renderManpowerPengajuanPermitTableBody();
}

function renderManpowerPengajuanPermitTab() {
    ensureManpowerSubViewsDom();
    ensureDocLinksAndPermitLoaded();
    updateSidebarPermitBadge();
    const host = document.getElementById('manpower-pengajuan-permit-host');
    if (!host) return;

    host.innerHTML = `
        <div class="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden flex flex-col">
            <div class="px-4 py-2.5 border-b border-gray-100 flex flex-wrap items-center justify-between gap-2">
                <div class="flex flex-wrap items-center gap-2">
                    <div class="relative w-52 sm:w-64 max-w-full">
                        <i class="fa-solid fa-magnifying-glass absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-xs"></i>
                        <input type="text" id="mp-permit-search" value="${escapeHtml(_permitTabSearchQuery)}"
                            oninput="onManpowerPermitFilterChange()"
                            placeholder="Cari NRP atau nama karyawan..."
                            class="w-full pl-8 pr-3 py-1.5 rounded-xl border border-gray-200 bg-gray-50 text-xs focus:outline-none focus:ring-2 focus:ring-teal-500 focus:bg-white transition-all">
                    </div>
                    <select id="mp-permit-doc-filter" onchange="onManpowerPermitFilterChange()"
                        class="rounded-xl border border-gray-200 bg-gray-50 px-2.5 py-1.5 text-xs font-medium text-gray-700 focus:outline-none focus:ring-2 focus:ring-teal-500">
                        <option value="all" ${_permitTabDocFilter === 'all' ? 'selected' : ''}>Semua Permit</option>
                        <option value="PERMIT_BIB" ${_permitTabDocFilter === 'PERMIT_BIB' ? 'selected' : ''}>Permit BIB</option>
                        <option value="PERMIT_TIA" ${_permitTabDocFilter === 'PERMIT_TIA' ? 'selected' : ''}>Permit TIA</option>
                    </select>
                    <select id="mp-permit-status-filter" onchange="onManpowerPermitFilterChange()"
                        class="rounded-xl border border-gray-200 bg-gray-50 px-2.5 py-1.5 text-xs font-medium text-gray-700 focus:outline-none focus:ring-2 focus:ring-teal-500">
                        <option value="all" ${_permitTabStatusFilter === 'all' ? 'selected' : ''}>Semua Status</option>
                        <option value="waiting" ${_permitTabStatusFilter === 'waiting' ? 'selected' : ''}>Menunggu Bukti Foto</option>
                        <option value="ppd" ${_permitTabStatusFilter === 'ppd' ? 'selected' : ''}>Berkas Diterima PPD</option>
                    </select>
                </div>
                <button type="button" onclick="navigateTo('master', 'link-dokumen')"
                    class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 text-xs font-semibold transition-colors">
                    <i class="fa-solid fa-link text-teal-600 text-[11px]"></i>
                    <span>Atur Link Pengajuan</span>
                </button>
            </div>
            <div class="overflow-x-auto">
                <table class="w-full text-left border-collapse">
                    <thead>
                        <tr class="bg-gray-50 border-b border-gray-100 text-[10px] text-gray-500 uppercase">
                            <th class="py-2.5 px-3 font-semibold">NRP</th>
                            <th class="py-2.5 px-3 font-semibold">Nama Karyawan</th>
                            <th class="py-2.5 px-3 font-semibold">Dokumen</th>
                            <th class="py-2.5 px-3 font-semibold">Status Tahap</th>
                            <th class="py-2.5 px-3 font-semibold">Waktu / Timestamp</th>
                            <th class="py-2.5 px-3 font-semibold">Bukti Foto</th>
                            <th class="py-2.5 px-3 font-semibold text-right">Aksi</th>
                        </tr>
                    </thead>
                    <tbody id="mp-permit-tbody" class="divide-y divide-gray-100 text-[11px]"></tbody>
                </table>
            </div>
        </div>
    `;
    renderManpowerPengajuanPermitTableBody();
}

function renderManpowerPengajuanPermitTableBody() {
    const tbody = document.getElementById('mp-permit-tbody');
    if (!tbody) return;
    ensureDocLinksAndPermitLoaded();
    autoClearUpdatedPermitSubmissions(null, { skipRenderTab: true });

    const formatTs = (iso) => {
        if (!iso) return '-';
        const d = new Date(iso);
        if (isNaN(d.getTime())) return iso;
        return d.toLocaleString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    };

    const filtered = Object.entries(permitSubmissionsState || {})
        .map(([subKey, rec]) => ({ subKey, ...(rec || {}) }))
        .filter(x => x.nrp && x.docKey)
        .filter(x => {
            if (_permitTabDocFilter !== 'all' && x.docKey !== _permitTabDocFilter) return false;
            const isPpd = Number(x.step) >= 3;
            if (_permitTabStatusFilter === 'ppd' && !isPpd) return false;
            if (_permitTabStatusFilter === 'waiting' && isPpd) return false;
            if (_permitTabSearchQuery) {
                const hay = `${x.nrp} ${x.nama} ${x.docKey}`.toLowerCase();
                if (!hay.includes(_permitTabSearchQuery)) return false;
            }
            return true;
        })
        .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));

    if (!filtered.length) {
        tbody.innerHTML = '<tr><td colspan="7" class="py-10 text-center text-xs text-gray-400">Belum ada data pengajuan Permit BIB / TIA yang cocok.</td></tr>';
        return;
    }

    tbody.innerHTML = filtered.map(s => {
        const docLabel = s.docKey === 'PERMIT_BIB' ? 'Permit BIB' : (s.docKey === 'PERMIT_TIA' ? 'Permit TIA' : s.docKey);
        const stepNum = Number(s.step) || 1;
        const proofSrc = resolvePermitProofDisplayUrl(s);
        const stepBadge = stepNum >= 3
            ? (proofSrc
                ? '<span class="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[9.5px] font-bold">Berkas Diterima PPD</span>'
                : '<span class="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 text-[9.5px] font-bold">Terima PPD (Tanpa Foto)</span>')
            : '<span class="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 text-[9.5px] font-bold">Menunggu Bukti Foto</span>';
        const proofBtn = proofSrc
            ? `<button type="button" onclick="openPermitProofLightbox('${escapeJsString(proofSrc)}', '${escapeJsString(`${docLabel} · ${s.nama || s.nrp} (${s.proofTimestampText || ''})`)}')"
                    class="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-teal-50 hover:bg-teal-600 text-teal-700 hover:text-white border border-teal-200 text-[10px] font-semibold transition-colors">
                    <i class="fa-solid fa-image text-[9px]"></i><span>Lihat Bukti</span>
               </button>`
            : (stepNum >= 3
                ? '<span class="text-[10px] font-semibold text-amber-600">Foto belum masuk</span>'
                : '<span class="text-[10px] text-gray-400">Belum upload</span>');
        return `
            <tr class="bg-white even:bg-gray-50/60 hover:bg-teal-50/30 transition-colors">
                <td class="py-2.5 px-3 font-mono text-gray-600 whitespace-nowrap">${escapeHtml(s.nrp)}</td>
                <td class="py-2.5 px-3 font-semibold text-gray-800 whitespace-nowrap">${escapeHtml(s.nama || '-')}</td>
                <td class="py-2.5 px-3 whitespace-nowrap"><span class="px-2 py-0.5 rounded-md bg-gray-100 text-gray-700 font-semibold text-[10px]">${escapeHtml(docLabel)}</span></td>
                <td class="py-2.5 px-3 whitespace-nowrap">${stepBadge}</td>
                <td class="py-2.5 px-3 text-gray-600 font-mono text-[10px] whitespace-nowrap">${escapeHtml(s.proofTimestampText || formatTs(s.linkClickedAt))}</td>
                <td class="py-2.5 px-3 whitespace-nowrap">${proofBtn}</td>
                <td class="py-2.5 px-3 text-right whitespace-nowrap">
                    <button type="button" onclick="resetPermitSubmissionByAdmin('${escapeJsString(s.subKey)}')"
                        title="Tandai permit jadi / reset status pengajuan"
                        class="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-gray-200 bg-white hover:bg-emerald-50 hover:text-emerald-700 text-gray-600 text-[10px] font-semibold transition-colors">
                        <i class="fa-solid fa-check text-[9px]"></i><span>Selesai / Reset</span>
                    </button>
                </td>
            </tr>
        `;
    }).join('');
}

function getAutoNationalHolidayLabel(isoDate) {
    const clean = typeof normalizeMasterTglMerahDateIso === 'function' ? normalizeMasterTglMerahDateIso(isoDate) : String(isoDate || '').trim();
    if (!clean) return '';
    if (typeof getIndonesiaNationalHolidayLabelForIso === 'function') {
        return getIndonesiaNationalHolidayLabelForIso(clean) || '';
    }
    return '';
}

function populateMasterTglMerahYearFilter() {
    const sel = document.getElementById('master-tgl-merah-year-filter');
    if (!sel) return;
    const prev = sel.value || 'all';
    const years = new Set([new Date().getFullYear(), 2025, 2026, 2027]);
    (Array.isArray(masterTglMerahState) ? masterTglMerahState : []).forEach(item => {
        const iso = typeof normalizeMasterTglMerahDateIso === 'function' ? normalizeMasterTglMerahDateIso(item?.tanggal) : '';
        if (iso) years.add(Number(iso.slice(0, 4)));
    });
    const sorted = Array.from(years).filter(y => !isNaN(y)).sort((a, b) => a - b);
    sel.innerHTML = `<option value="all">Semua Tahun</option>${sorted.map(y => `<option value="${y}">${y}</option>`).join('')}`;
    if (prev && Array.from(sel.options).some(o => o.value === prev)) {
        sel.value = prev;
    } else {
        sel.value = 'all';
    }
}

function updateMasterTglMerahAutoPreview() {
    const box = document.getElementById('master-tgl-merah-auto-preview');
    const dateVal = document.getElementById('master-tgl-merah-date')?.value || '';
    if (!box) return;
    const clean = typeof normalizeMasterTglMerahDateIso === 'function' ? normalizeMasterTglMerahDateIso(dateVal) : '';
    if (!clean) {
        box.innerHTML = `
            <p class="font-semibold text-red-700">Pilih tanggal merah perusahaan untuk tahun berjalan.</p>
            <p class="text-[10px] text-gray-500 mt-0.5">Keterangan hari libur dibaca otomatis dari Kalender Nasional Indonesia. Hari kerja pada tanggal ini otomatis dihitung <strong>indeks 25</strong> di Roster Personal.</p>
        `;
        return;
    }
    const dt = new Date(clean + 'T00:00:00');
    const dayName = typeof DAYS_FULL_ID !== 'undefined' ? (DAYS_FULL_ID[dt.getDay()] || '') : (typeof DAYS_SHORT_ID !== 'undefined' ? (DAYS_SHORT_ID[dt.getDay()] || '') : '');
    const mName = (typeof MONTH_NAMES_ID !== 'undefined' && MONTH_NAMES_ID[dt.getMonth()]) ? MONTH_NAMES_ID[dt.getMonth()] : '';
    const dateText = `${dayName ? dayName + ', ' : ''}${String(dt.getDate()).padStart(2, '0')} ${mName} ${dt.getFullYear()}`;
    const autoLabel = getAutoNationalHolidayLabel(clean);
    box.innerHTML = `
        <p class="font-semibold text-red-700 flex items-center gap-1.5">
            <i class="fa-solid fa-calendar-check text-[10px]"></i>
            <span>${escapeHtml(dateText)}</span>
        </p>
        <p class="text-[10.5px] text-gray-700 mt-1">
            Kalender Nasional: <strong class="${autoLabel ? 'text-red-700' : 'text-gray-600'}">${escapeHtml(autoLabel || 'Tanggal Merah Perusahaan (Custom)')}</strong>
        </p>
        <p class="text-[10px] text-gray-500 mt-0.5">Setiap hari kerja (Siang/Malam/Induksi) pada tanggal ini otomatis mendapat <strong>indeks 25</strong> di Roster Personal.</p>
    `;
}

function renderMasterTglMerahTable() {
    const tbody = document.getElementById('master-tgl-merah-tbody');
    if (!tbody) return;
    populateMasterTglMerahYearFilter();

    const query = (document.getElementById('master-tgl-merah-search')?.value || '').trim().toLowerCase();
    const yearFilter = document.getElementById('master-tgl-merah-year-filter')?.value || 'all';
    const normalized = typeof normalizeMasterTglMerahList === 'function'
        ? normalizeMasterTglMerahList(masterTglMerahState)
        : (Array.isArray(masterTglMerahState) ? [...masterTglMerahState] : []);

    const rows = normalized.filter(item => {
        const iso = item.tanggal;
        const yr = iso.slice(0, 4);
        if (yearFilter !== 'all' && yr !== yearFilter) return false;
        if (!query) return true;
        const dt = new Date(iso + 'T00:00:00');
        const dNum = String(dt.getDate()).padStart(2, '0');
        const mName = (typeof MONTH_NAMES_ID !== 'undefined' && MONTH_NAMES_ID[dt.getMonth()]) ? MONTH_NAMES_ID[dt.getMonth()] : '';
        const dayName = typeof DAYS_SHORT_ID !== 'undefined' ? (DAYS_SHORT_ID[dt.getDay()] || '') : '';
        const autoLabel = getAutoNationalHolidayLabel(iso);
        return `${iso} ${dNum} ${dayName} ${mName} ${yr} ${autoLabel}`.toLowerCase().includes(query);
    });

    if (!rows.length) {
        tbody.innerHTML = '<tr><td colspan="6" class="py-10 text-center text-xs text-gray-400">Belum ada data Tanggal Merah perusahaan. Klik <strong>Tambah Tgl Merah</strong> untuk menambahkan.</td></tr>';
        return;
    }

    tbody.innerHTML = rows.map((item, idx) => {
        const dt = new Date(item.tanggal + 'T00:00:00');
        const dNum = String(dt.getDate()).padStart(2, '0');
        const dayShort = typeof DAYS_SHORT_ID !== 'undefined' ? (DAYS_SHORT_ID[dt.getDay()] || '') : '';
        const mName = (typeof MONTH_NAMES_ID !== 'undefined' && MONTH_NAMES_ID[dt.getMonth()]) ? MONTH_NAMES_ID[dt.getMonth()] : '-';
        const yr = dt.getFullYear();
        const autoLabel = getAutoNationalHolidayLabel(item.tanggal);
        const labelBadge = autoLabel
            ? `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-50 border border-red-200/80 text-red-700 font-semibold">${escapeHtml(autoLabel)}</span>`
            : '<span class="text-gray-400 italic">Tanggal Merah Perusahaan</span>';
        return `
            <tr class="bg-white even:bg-gray-50/60 hover:bg-red-50/30 transition-colors">
                <td class="py-2.5 px-4 text-center font-mono text-gray-500">${idx + 1}</td>
                <td class="py-2.5 px-4 font-mono font-bold text-red-600 whitespace-nowrap">${escapeHtml(dNum)}${dayShort ? ` <span class="text-[9px] font-sans font-medium text-gray-400">(${escapeHtml(dayShort)})</span>` : ''}</td>
                <td class="py-2.5 px-4 font-semibold text-gray-800 whitespace-nowrap">${escapeHtml(mName)}</td>
                <td class="py-2.5 px-4 font-mono text-gray-700 whitespace-nowrap">${yr}</td>
                <td class="py-2.5 px-4 text-gray-600">${labelBadge}</td>
                <td class="py-2.5 px-4 text-center whitespace-nowrap">
                    <button type="button" onclick="openMasterItemRowKebabMenu(this, event, 'tgl-merah', ${Number(item.id)})" title="Menu Opsi" aria-label="Menu Opsi"
                        class="w-7 h-7 rounded-full hover:bg-gray-100 text-gray-400 hover:text-gray-700 inline-flex items-center justify-center transition-colors cursor-pointer">
                        <i class="fa-solid fa-ellipsis-vertical text-xs"></i>
                    </button>
                </td>
            </tr>
        `;
    }).join('');
}

function formatMasterSpiDateLabel(item) {
    const iso = typeof normalizeMasterSpiDateIso === 'function' ? normalizeMasterSpiDateIso(item?.tanggal) : '';
    if (iso) {
        const dt = new Date(iso + 'T00:00:00');
        if (!isNaN(dt.getTime())) {
            const dayName = typeof DAYS_SHORT_ID !== 'undefined' ? (DAYS_SHORT_ID[dt.getDay()] || '') : '';
            const formatted = typeof formatDateID === 'function' ? formatDateID(iso) : iso;
            return dayName ? `${dayName}, ${formatted}` : formatted;
        }
        return iso;
    }
    const mName = (typeof MONTH_NAMES_ID !== 'undefined' && MONTH_NAMES_ID[Number(item?.bulan)]) ? MONTH_NAMES_ID[Number(item.bulan)] : '';
    return `${mName} ${Number(item?.tahun) || ''}`.trim();
}

function getKodeSpiForDate(dateOrYear, monthIdxFallback = null) {
    let targetIso = '';
    let y = NaN;
    let m = NaN;
    if (typeof dateOrYear === 'string') {
        targetIso = typeof normalizeMasterSpiDateIso === 'function' ? normalizeMasterSpiDateIso(dateOrYear) : '';
        if (targetIso) {
            y = Number(targetIso.slice(0, 4));
            m = Number(targetIso.slice(5, 7)) - 1;
        }
    } else if (dateOrYear && typeof dateOrYear === 'object') {
        targetIso = typeof normalizeMasterSpiDateIso === 'function' ? normalizeMasterSpiDateIso(dateOrYear.iso || dateOrYear.tanggal || '') : '';
        y = Number(dateOrYear.year ?? (targetIso ? targetIso.slice(0, 4) : NaN));
        m = Number(dateOrYear.monthIdx ?? (targetIso ? Number(targetIso.slice(5, 7)) - 1 : NaN));
    } else {
        y = Number(dateOrYear);
        m = Number(monthIdxFallback);
    }

    const list = Array.isArray(masterKodeSpiState) ? masterKodeSpiState : [];
    const exactDate = targetIso
        ? list.find(item => (typeof normalizeMasterSpiDateIso === 'function' ? normalizeMasterSpiDateIso(item?.tanggal) : '') === targetIso)
        : null;
    const matchItem = exactDate || ((!isNaN(y) && !isNaN(m))
        ? list.find(item => !(typeof normalizeMasterSpiDateIso === 'function' && normalizeMasterSpiDateIso(item?.tanggal)) && Number(item?.tahun) === y && Number(item?.bulan) === m)
        : null);

    if (matchItem) {
        return {
            found: true,
            isExactDate: Boolean(exactDate),
            record: matchItem,
            kodePengawas: String(matchItem.kodePengawas || '').trim().toUpperCase() || '',
            kodeOperator: String(matchItem.kodeOperator || '').trim().toUpperCase() || ''
        };
    }

    return {
        found: false,
        isExactDate: false,
        record: null,
        kodePengawas: '',
        kodeOperator: ''
    };
}

function getKodeSpiForMonth(year, monthIdx) {
    const dailyDateVal = document.getElementById('roster-daily-date')?.value || '';
    const dIso = typeof normalizeMasterSpiDateIso === 'function' ? normalizeMasterSpiDateIso(dailyDateVal) : '';
    if (dIso && Number(dIso.slice(0, 4)) === Number(year) && (Number(dIso.slice(5, 7)) - 1) === Number(monthIdx)) {
        return getKodeSpiForDate(dIso);
    }
    return getKodeSpiForDate(year, monthIdx);
}

function renderMasterKodeSpiTable() {
    const tbody = document.getElementById('master-kode-spi-tbody');
    if (!tbody) return;
    const query = (document.getElementById('master-spi-search')?.value || '').trim().toLowerCase();
    const todayIso = typeof getTodayISO === 'function' ? getTodayISO() : '';

    const sortKey = (s) => {
        const iso = typeof normalizeMasterSpiDateIso === 'function' ? normalizeMasterSpiDateIso(s?.tanggal) : '';
        if (iso) return iso;
        const yr = String(Number(s?.tahun) || 0).padStart(4, '0');
        const mo = String((Number(s?.bulan) || 0) + 1).padStart(2, '0');
        return `${yr}-${mo}-00`;
    };

    const rows = [...(Array.isArray(masterKodeSpiState) ? masterKodeSpiState : [])]
        .sort((a, b) => sortKey(b).localeCompare(sortKey(a)))
        .filter(s => {
            if (!query) return true;
            const dateLabel = formatMasterSpiDateLabel(s);
            const cleanKet = typeof stripSpiDailyMetadata === 'function' ? stripSpiDailyMetadata(s.keterangan) : (s.keterangan || '');
            return `${s.tanggal || ''} ${dateLabel} ${s.kodePengawas} ${s.kodeOperator} ${cleanKet}`.toLowerCase().includes(query);
        });

    if (!rows.length) {
        tbody.innerHTML = '<tr><td colspan="6" class="py-10 text-center text-xs text-gray-400">Belum ada data Kode SPI harian. Klik <strong>Tambah / Update Kode SPI</strong> untuk menambahkan.</td></tr>';
        return;
    }

    tbody.innerHTML = rows.map((s, idx) => {
        const cleanIso = typeof normalizeMasterSpiDateIso === 'function' ? normalizeMasterSpiDateIso(s.tanggal) : '';
        const isToday = Boolean(cleanIso && todayIso && cleanIso === todayIso);
        const activeBadge = isToday
            ? ' <span class="ml-1.5 px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[8.5px] font-bold">Hari Ini</span>'
            : '';
        const dateDisplay = formatMasterSpiDateLabel(s);
        const cleanKet = typeof stripSpiDailyMetadata === 'function' ? stripSpiDailyMetadata(s.keterangan) : (s.keterangan || '');
        return `
                    <tr class="bg-white even:bg-gray-50/60 hover:bg-teal-50/30 transition-colors">
                        <td class="py-2.5 px-4 text-center font-mono text-gray-500">${idx + 1}</td>
                        <td class="py-2.5 px-4 text-gray-800 font-semibold whitespace-nowrap">${escapeHtml(dateDisplay)}${activeBadge}</td>
                        <td class="py-2.5 px-4 whitespace-nowrap"><span class="px-2.5 py-0.5 rounded-lg bg-teal-50 border border-teal-200 font-mono font-bold text-teal-800">${escapeHtml(s.kodePengawas)}</span></td>
                        <td class="py-2.5 px-4 whitespace-nowrap"><span class="px-2.5 py-0.5 rounded-lg bg-indigo-50 border border-indigo-200 font-mono font-bold text-indigo-800">${escapeHtml(s.kodeOperator)}</span></td>
                        <td class="py-2.5 px-4 text-gray-600">${escapeHtml(cleanKet || '-')}</td>
                        <td class="py-2.5 px-4 text-center whitespace-nowrap">
                            <button type="button" onclick="openMasterItemRowKebabMenu(this, event, 'kode-spi', ${Number(s.id)})" title="Menu Opsi" aria-label="Menu Opsi"
                                class="w-7 h-7 rounded-full hover:bg-gray-100 text-gray-400 hover:text-gray-700 inline-flex items-center justify-center transition-colors cursor-pointer">
                                <i class="fa-solid fa-ellipsis-vertical text-xs"></i>
                            </button>
                        </td>
                    </tr>
                `;
    }).join('');
}

let masterManpowerPage = 1;
let masterManpowerPageSize = (typeof TABLE_PAGE_SIZE !== 'undefined') ? TABLE_PAGE_SIZE : 50;
let masterManpowerLastSig = '';

function onMasterManpowerSearchInput(inputEl) {
    if (typeof scheduleDebouncedSearch === 'function') {
        scheduleDebouncedSearch('master-mp-search', () => renderMasterManpowerTable(), inputEl, 140);
    } else {
        renderMasterManpowerTable();
    }
}

function onRosterSearchInput(inputEl) {
    if (typeof scheduleDebouncedSearch === 'function') {
        scheduleDebouncedSearch('roster-search', () => renderRosterTable(), inputEl, 150);
    } else {
        renderRosterTable();
    }
}

function renderMasterManpowerTable() {
    const tbody = document.getElementById('master-manpower-tbody');
    if (!tbody) return;
    const tableEl = tbody.closest('table');
    if (tableEl) tableEl.dataset.manualPagination = 'true';

    const rawQuery = (document.getElementById('master-mp-search')?.value || '').trim();
    const query = rawQuery.toLowerCase();
    const roleFilter = document.getElementById('master-mp-role-filter')?.value || 'all';
    const companyFilter = document.getElementById('master-mp-company-filter')?.value || 'all';

    const rows = manpowerState.filter(mp => {
        if (roleFilter !== 'all') {
            const matchedRole = typeof matchesMasterJabatan === 'function'
                ? matchesMasterJabatan(mp.jabatan, roleFilter)
                : String(mp.jabatan || '').trim().toLowerCase() === String(roleFilter).trim().toLowerCase();
            if (!matchedRole) return false;
        }
        if (companyFilter !== 'all' && String(mp.perusahaan || '').trim().toUpperCase() !== String(companyFilter).trim().toUpperCase()) return false;
        if (!query) return true;
        if (typeof matchesManpowerSearchQuery === 'function') {
            return matchesManpowerSearchQuery(mp, rawQuery);
        }
        return `${mp.nrp} ${mp.nama} ${mp.jabatan} ${mp.perusahaan} ${mp.domisili}`.toLowerCase().includes(query);
    });

    window.masterManpowerFilteredIds = rows.map(mp => String(mp.id));

    if (!rows.length) {
        masterManpowerPage = 1;
        tbody.innerHTML = '<tr><td colspan="7" class="py-10 text-center text-xs text-gray-400">Tidak ada data manpower yang cocok dengan filter.</td></tr>';
        if (tableEl && typeof renderSharedPaginationBar === 'function') {
            renderSharedPaginationBar(tableEl, 0, 1, masterManpowerPageSize, () => { });
        }
        return;
    }

    const pageSig = `${query}|${roleFilter}|${companyFilter}|${rows.length}`;
    if (pageSig !== masterManpowerLastSig) {
        masterManpowerPage = 1;
        masterManpowerLastSig = pageSig;
    }
    const effSize = typeof resolveEffectivePageSize === 'function'
        ? resolveEffectivePageSize(masterManpowerPageSize, rows.length)
        : (masterManpowerPageSize === 'all' ? Math.max(1, rows.length) : (parseInt(masterManpowerPageSize, 10) || 50));
    const totalPages = Math.max(1, Math.ceil(rows.length / effSize));
    if (masterManpowerPage > totalPages) masterManpowerPage = totalPages;
    if (masterManpowerPage < 1) masterManpowerPage = 1;

    const startIdx = (masterManpowerPage - 1) * effSize;
    const pageRows = rows.slice(startIdx, startIdx + effSize);

    tbody.innerHTML = pageRows.map((mp, idx) => {
        const outBadge = isPersonOutOfRoster(mp) ? ' <span class="text-red-600 font-semibold">(out)</span>' : '';
        const pwdVal = getManpowerPassword(mp);
        const maskedPwd = pwdVal ? '•'.repeat(Math.min(10, Math.max(6, pwdVal.length))) : '-';
        return `
                    <tr class="bg-white even:bg-gray-50/60 hover:bg-teal-50/30 transition-colors">
                        <td class="py-2.5 px-4 text-center font-mono text-gray-500">${startIdx + idx + 1}</td>
                        <td class="py-2.5 px-4 whitespace-nowrap">
                            <button type="button" onclick="openManpowerDetailModal(${Number(mp.id)})"
                                title="Klik NRP untuk Edit atau Hapus data manpower"
                                class="font-mono font-semibold text-teal-600 hover:text-teal-800 hover:underline cursor-pointer focus:outline-none">${escapeHtml(mp.nrp)}</button>
                        </td>
                        <td class="py-2.5 px-4 text-gray-800 font-medium whitespace-nowrap">${escapeHtml(mp.nama)}${outBadge}</td>
                        <td class="py-2.5 px-4 text-gray-700 whitespace-nowrap">${escapeHtml(mp.jabatan || '-')}</td>
                        <td class="py-2.5 px-4 text-gray-700 whitespace-nowrap">${escapeHtml(mp.perusahaan || '-')}</td>
                        <td class="py-2.5 px-4 text-gray-600 whitespace-nowrap">${escapeHtml(mp.domisili || '-')}</td>
                        <td class="py-2.5 px-4 whitespace-nowrap">
                            <div class="inline-flex items-center gap-2">
                                <span id="master-mp-pwd-${Number(mp.id)}" data-revealed="0" class="font-mono text-gray-700 tracking-wider">${escapeHtml(maskedPwd)}</span>
                                <button type="button" onclick="toggleMasterMpPasswordVisibility(${Number(mp.id)})"
                                    title="Lihat / sembunyikan password"
                                    class="text-gray-400 hover:text-teal-600 transition-colors focus:outline-none cursor-pointer">
                                    <i id="master-mp-pwd-icon-${Number(mp.id)}" class="fa-regular fa-eye text-[11px]"></i>
                                </button>
                            </div>
                        </td>
                    </tr>
                `;
    }).join('');

    if (tableEl && typeof renderSharedPaginationBar === 'function') {
        renderSharedPaginationBar(tableEl, rows.length, masterManpowerPage, masterManpowerPageSize, (nextPage) => {
            masterManpowerPage = nextPage;
            renderMasterManpowerTable();
            if (typeof syncBulkCheckboxesState === 'function') syncBulkCheckboxesState(tableEl);
            if (typeof scrollTableContainerTop === 'function') scrollTableContainerTop(tableEl);
        }, (nextSize) => {
            masterManpowerPageSize = nextSize;
            masterManpowerPage = 1;
            renderMasterManpowerTable();
            if (typeof syncBulkCheckboxesState === 'function') syncBulkCheckboxesState(tableEl);
            if (typeof scrollTableContainerTop === 'function') scrollTableContainerTop(tableEl);
        });
    }
}

function getManpowerPassword(mp) {
    if (!mp) return '';
    const custom = String(mp.password || '').trim();
    return custom || String(mp.nrp || '').trim();
}

function toggleMasterMpPasswordVisibility(mpId) {
    const mp = manpowerState.find(m => Number(m.id) === Number(mpId));
    const spanEl = document.getElementById(`master-mp-pwd-${Number(mpId)}`);
    const iconEl = document.getElementById(`master-mp-pwd-icon-${Number(mpId)}`);
    if (!mp || !spanEl) return;

    const pwdVal = getManpowerPassword(mp);
    const isRevealed = spanEl.dataset.revealed === '1';
    if (isRevealed) {
        spanEl.dataset.revealed = '0';
        spanEl.textContent = pwdVal ? '•'.repeat(Math.min(10, Math.max(6, pwdVal.length))) : '-';
        if (iconEl) iconEl.className = 'fa-regular fa-eye text-[11px]';
    } else {
        spanEl.dataset.revealed = '1';
        spanEl.textContent = pwdVal || '-';
        if (iconEl) iconEl.className = 'fa-regular fa-eye-slash text-[11px] text-teal-600';
    }
}

function confirmDeleteMasterManpower(mpId) {
    const mp = manpowerState.find(m => Number(m.id) === Number(mpId));
    if (!mp) return;
    openConfirmDeleteModal({
        title: 'Hapus Master Manpower',
        message: `Hapus <strong>${escapeHtml(mp.nama)}</strong> (NRP: ${escapeHtml(mp.nrp)})? Seluruh tabel yang terkoneksi akan otomatis diperbarui.`,
        confirmText: 'Ya, Hapus',
        onConfirm: () => {
            if (typeof pushItemsToRecycleBin === 'function') pushItemsToRecycleBin('manpower', [mp]);
            manpowerState = manpowerState.filter(m => Number(m.id) !== Number(mpId));
            if (typeof deleteManpowerRowsFromSupabase === 'function' && mp.nrp) {
                deleteManpowerRowsFromSupabase([mp.nrp]);
            }
            syncAllMasterConnections(false);
            showToast(`Manpower ${mp.nama} dihapus dari Master Data & Supabase.`, 'info');
        }
    });
}

function renderMasterJabatanTable() {
    const tbody = document.getElementById('master-jabatan-tbody');
    if (!tbody) return;
    const query = (document.getElementById('master-jabatan-search')?.value || '').trim().toLowerCase();
    const rows = masterJabatanState.filter(j => !query || String(j.nama).toLowerCase().includes(query));

    if (!rows.length) {
        tbody.innerHTML = '<tr><td colspan="5" class="py-10 text-center text-xs text-gray-400">Tidak ada data jabatan yang cocok.</td></tr>';
        return;
    }

    tbody.innerHTML = rows.map((j, idx) => {
        const docList = getAllowedDocsForRole(j.nama).map(k => DOC_RULES[k]?.label || k).join(', ');
        const mpCount = manpowerState.filter(m =>
            typeof matchesMasterJabatan === 'function'
                ? matchesMasterJabatan(m.jabatan, j.nama)
                : String(m.jabatan || '').trim().toLowerCase() === String(j.nama || '').trim().toLowerCase()
        ).length;
        return `
                    <tr class="bg-white even:bg-gray-50/60 hover:bg-teal-50/30 transition-colors">
                        <td class="py-2.5 px-4 text-center font-mono text-gray-500">${idx + 1}</td>
                        <td class="py-2.5 px-4 text-gray-800 font-semibold whitespace-nowrap">${escapeHtml(j.nama)}</td>
                        <td class="py-2.5 px-4 text-gray-600">${escapeHtml(docList || '-')}</td>
                        <td class="py-2.5 px-4 text-center font-mono font-semibold text-teal-700">${mpCount} orang</td>
                        <td class="py-2.5 px-4 text-center whitespace-nowrap">
                            <button type="button" onclick="openMasterItemRowKebabMenu(this, event, 'jabatan', ${Number(j.id)})" title="Menu Opsi" aria-label="Menu Opsi"
                                class="w-7 h-7 rounded-full hover:bg-gray-100 text-gray-400 hover:text-gray-700 inline-flex items-center justify-center transition-colors cursor-pointer">
                                <i class="fa-solid fa-ellipsis-vertical text-xs"></i>
                            </button>
                        </td>
                    </tr>
                `;
    }).join('');
}

function renderMasterPerusahaanTable() {
    const tbody = document.getElementById('master-perusahaan-tbody');
    if (!tbody) return;
    const query = (document.getElementById('master-perusahaan-search')?.value || '').trim().toLowerCase();
    const rows = masterPerusahaanState.filter(p =>
        !query || `${p.kode} ${p.keterangan}`.toLowerCase().includes(query)
    );

    if (!rows.length) {
        tbody.innerHTML = '<tr><td colspan="5" class="py-10 text-center text-xs text-gray-400">Tidak ada data perusahaan yang cocok.</td></tr>';
        return;
    }

    tbody.innerHTML = rows.map((p, idx) => {
        const mpCount = manpowerState.filter(m => m.perusahaan === p.kode).length;
        return `
                    <tr class="bg-white even:bg-gray-50/60 hover:bg-teal-50/30 transition-colors">
                        <td class="py-2.5 px-4 text-center font-mono text-gray-500">${idx + 1}</td>
                        <td class="py-2.5 px-4 font-mono font-bold text-teal-700 whitespace-nowrap">${escapeHtml(p.kode)}</td>
                        <td class="py-2.5 px-4 text-gray-700">${escapeHtml(p.keterangan || '-')}</td>
                        <td class="py-2.5 px-4 text-center font-mono font-semibold text-gray-700">${mpCount} orang</td>
                        <td class="py-2.5 px-4 text-center whitespace-nowrap">
                            <button type="button" onclick="openMasterItemRowKebabMenu(this, event, 'perusahaan', ${Number(p.id)})" title="Menu Opsi" aria-label="Menu Opsi"
                                class="w-7 h-7 rounded-full hover:bg-gray-100 text-gray-400 hover:text-gray-700 inline-flex items-center justify-center transition-colors cursor-pointer">
                                <i class="fa-solid fa-ellipsis-vertical text-xs"></i>
                            </button>
                        </td>
                    </tr>
                `;
    }).join('');
}

function renderMasterUnitTable() {
    const tbody = document.getElementById('master-unit-tbody');
    if (!tbody) return;
    const query = (document.getElementById('master-unit-search')?.value || '').trim().toLowerCase();
    const catFilter = document.getElementById('master-unit-cat-filter')?.value || 'all';

    const rows = komisioningState.filter(u => {
        const cat = getUnitCategoryGroup(u.no_unit, u.model_tipe, u.kategori_unit);
        if (catFilter !== 'all' && cat !== catFilter) return false;
        if (!query) return true;
        return `${u.no_unit} ${u.model_tipe}`.toLowerCase().includes(query);
    });

    if (!rows.length) {
        tbody.innerHTML = '<tr><td colspan="7" class="py-10 text-center text-xs text-gray-400">Tidak ada data unit yang cocok.</td></tr>';
        return;
    }

    tbody.innerHTML = rows.map((u, idx) => {
        const cat = getUnitCategoryGroup(u.no_unit, u.model_tipe, u.kategori_unit);
        const catBadgeMap = {
            lt_wt: '<span class="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 font-semibold">LT &amp; WT</span>',
            driver_elf: '<span class="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 font-semibold">Driver Elf</span>',
            lifting: '<span class="px-2 py-0.5 rounded-full bg-teal-50 text-teal-700 font-semibold">Lifting</span>'
        };
        const catBadge = catBadgeMap[cat] || catBadgeMap.lifting;
        const hmCharge = Number(u.hm_rate ?? 0);
        const rentalRate = Number(u.rental_rate ?? 0);
        return `
                    <tr class="bg-white even:bg-gray-50/60 hover:bg-teal-50/30 transition-colors">
                        <td class="py-2.5 px-4 text-center font-mono text-gray-500">${idx + 1}</td>
                        <td class="py-2.5 px-4 font-mono font-bold text-gray-800 whitespace-nowrap">${escapeHtml(u.no_unit)}</td>
                        <td class="py-2.5 px-4 text-gray-700 whitespace-nowrap">${escapeHtml(u.model_tipe || '-')}</td>
                        <td class="py-2.5 px-4 whitespace-nowrap">${catBadge}</td>
                        <td class="py-2.5 px-4 text-right font-mono font-semibold text-gray-700 whitespace-nowrap">${hmCharge.toFixed(2)} Jam</td>
                        <td class="py-2.5 px-4 text-right font-mono font-semibold text-teal-700 whitespace-nowrap">${formatRupiah(rentalRate)} / Jam</td>
                        <td class="py-2.5 px-4 text-center whitespace-nowrap">
                            <button type="button" onclick="openMasterItemRowKebabMenu(this, event, 'unit', ${Number(u.id)})" title="Menu Opsi" aria-label="Menu Opsi"
                                class="w-7 h-7 rounded-full hover:bg-gray-100 text-gray-400 hover:text-gray-700 inline-flex items-center justify-center transition-colors cursor-pointer">
                                <i class="fa-solid fa-ellipsis-vertical text-xs"></i>
                            </button>
                        </td>
                    </tr>
                `;
    }).join('');
}

function populateMasterKodeUnitDatalist() {
    const dl = document.getElementById('master-kode-unit-datalist');
    if (!dl) return;
    const opts = [];
    const seen = new Set();
    const pushOpt = (code, label) => {
        const clean = String(code || '').trim().toUpperCase();
        if (!clean || clean === '-' || seen.has(clean)) return;
        seen.add(clean);
        opts.push(`<option value="${escapeHtml(clean)}">${escapeHtml(label ? `${clean} · ${label}` : clean)}</option>`);
    };
    if (Array.isArray(komisioningState)) {
        komisioningState.forEach(u => pushOpt(u.no_unit, u.model_tipe || ''));
    }
    if (typeof DEFAULT_OIL_STORAGE_BAYS !== 'undefined' && Array.isArray(DEFAULT_OIL_STORAGE_BAYS)) {
        DEFAULT_OIL_STORAGE_BAYS.forEach(b => pushOpt(b.code, `Oil Storage ${b.area || ''}`));
    }
    if (typeof DEFAULT_WASHPAD_BAYS !== 'undefined' && Array.isArray(DEFAULT_WASHPAD_BAYS)) {
        DEFAULT_WASHPAD_BAYS.forEach(b => pushOpt(b.code, `Washpad ${b.area || ''}`));
    }
    dl.innerHTML = opts.join('');
}

function renderMasterKodeRosterTable() {
    const tbody = document.getElementById('master-kode-roster-tbody');
    if (!tbody) return;
    const query = (document.getElementById('master-kode-search')?.value || '').trim().toLowerCase();
    const rows = masterKodeRosterState.filter(k =>
        !query || `${k.kode} ${k.artiSistem} ${k.unitTarget || ''} ${k.keterangan}`.toLowerCase().includes(query)
    );

    if (!rows.length) {
        tbody.innerHTML = '<tr><td colspan="6" class="py-10 text-center text-xs text-gray-400">Tidak ada kode roster yang cocok.</td></tr>';
        return;
    }

    tbody.innerHTML = rows.map((k, idx) => {
        const meta = ROSTER_SYSTEM_ACTION_META[k.artiSistem] || ROSTER_SYSTEM_ACTION_META.LIBUR;
        const unitTarget = String(
            k.unitTarget || (typeof extractUnitTargetFromKeterangan === 'function' ? extractUnitTargetFromKeterangan(k.keterangan, k.kode) : '') || ''
        ).trim().toUpperCase();
        const unitCellHtml = unitTarget && unitTarget !== '-'
            ? `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 border border-indigo-200 text-indigo-700 font-mono font-bold text-[9.5px]"><i class="fa-solid fa-star text-[8px]"></i>${escapeHtml(unitTarget)}</span>`
            : '<span class="text-[9.5px] text-gray-400">Ikut Batangan</span>';
        return `
                    <tr class="bg-white even:bg-gray-50/60 hover:bg-teal-50/30 transition-colors">
                        <td class="py-2.5 px-4 text-center font-mono text-gray-500">${idx + 1}</td>
                        <td class="py-2.5 px-4 font-mono font-bold text-gray-800 whitespace-nowrap">${escapeHtml(k.kode)}</td>
                        <td class="py-2.5 px-4 whitespace-nowrap"><span class="px-2.5 py-0.5 rounded-full text-[9px] font-semibold ${meta.badgeCls}">${escapeHtml(meta.label)}</span></td>
                        <td class="py-2.5 px-4 whitespace-nowrap">${unitCellHtml}</td>
                        <td class="py-2.5 px-4 text-gray-700">${escapeHtml(k.keterangan)}</td>
                        <td class="py-2.5 px-4 text-center whitespace-nowrap">
                            <button type="button" onclick="openMasterItemRowKebabMenu(this, event, 'kode-roster', ${Number(k.id)})" title="Menu Opsi" aria-label="Menu Opsi"
                                class="w-7 h-7 rounded-full hover:bg-gray-100 text-gray-400 hover:text-gray-700 inline-flex items-center justify-center transition-colors cursor-pointer">
                                <i class="fa-solid fa-ellipsis-vertical text-xs"></i>
                            </button>
                        </td>
                    </tr>
                `;
    }).join('');
}

function openInfoRoomHeaderKebabMenu(btn, event, infoId, canEdit, isAdmin) {
    if (typeof togglePantauKebabMenu !== 'function') return;
    const menuItems = [];
    if (canEdit) {
        menuItems.push({
            label: 'Edit Informasi',
            icon: 'fa-pen-to-square',
            onClick: () => openInformasiModal(infoId)
        });
    }
    if (isAdmin) {
        menuItems.push({
            dividerBefore: menuItems.length > 0,
            danger: true,
            label: 'Hapus Informasi',
            icon: 'fa-trash-can',
            onClick: () => confirmDeleteInformasi(infoId)
        });
    }
    togglePantauKebabMenu(btn, event, menuItems);
}
window.openInfoRoomHeaderKebabMenu = openInfoRoomHeaderKebabMenu;

function openQuickMenuLinkKebabMenu(btn, event, linkId, allowDelete) {
    if (typeof togglePantauKebabMenu !== 'function') return;
    const menuItems = [
        {
            label: 'Edit Link',
            icon: 'fa-pen-to-square',
            onClick: () => openMasterDocLinkModal(linkId)
        }
    ];
    if (allowDelete) {
        menuItems.push({
            dividerBefore: true,
            danger: true,
            label: 'Hapus Link',
            icon: 'fa-trash-can',
            onClick: () => deleteQuickMenuLink(linkId)
        });
    }
    togglePantauKebabMenu(btn, event, menuItems);
}
window.openQuickMenuLinkKebabMenu = openQuickMenuLinkKebabMenu;

function openMasterItemRowKebabMenu(btn, event, typeKey, itemId) {
    if (typeof togglePantauKebabMenu !== 'function') return;
    togglePantauKebabMenu(btn, event, [
        {
            label: 'Edit',
            icon: 'fa-pen-to-square',
            onClick: () => openMasterItemModal(typeKey, itemId)
        },
        {
            dividerBefore: true,
            danger: true,
            label: 'Hapus',
            icon: 'fa-trash-can',
            onClick: () => confirmDeleteMasterItem(typeKey, itemId)
        }
    ]);
}
window.openMasterItemRowKebabMenu = openMasterItemRowKebabMenu;

let pendingMasterExcelUpload = { type: '', rows: [] };

function resetMasterItemExcelState() {
    pendingMasterExcelUpload = { type: '', rows: [] };
    const fileInput = document.getElementById('master-excel-file');
    const nameEl = document.getElementById('master-excel-filename');
    const sumEl = document.getElementById('master-excel-summary');
    const prevEl = document.getElementById('master-excel-preview');
    const btn = document.getElementById('btn-import-master-excel');
    const modeSel = document.getElementById('master-excel-save-mode');
    if (fileInput) fileInput.value = '';
    if (nameEl) nameEl.textContent = 'Pilih file Excel (.xlsx, .xls, .csv)';
    if (sumEl) { sumEl.classList.add('hidden'); sumEl.textContent = ''; }
    if (prevEl) { prevEl.classList.add('hidden'); prevEl.innerHTML = ''; }
    if (btn) btn.disabled = true;
    if (modeSel) modeSel.value = 'overwrite';
}

function switchMasterItemModalMode(mode = 'manual') {
    const isExcel = mode === 'excel';
    const formEl = document.getElementById('form-master-item');
    const excelEl = document.getElementById('master-item-excel-panel');
    const btnManual = document.getElementById('btn-master-mode-manual');
    const btnExcel = document.getElementById('btn-master-mode-excel');

    if (formEl) formEl.classList.toggle('hidden', isExcel);
    if (excelEl) {
        excelEl.classList.toggle('hidden', !isExcel);
        excelEl.classList.toggle('flex', isExcel);
    }
    if (btnManual && btnExcel) {
        const activeCls = 'py-1.5 px-3 rounded-lg text-xs font-semibold bg-white text-teal-600 shadow-sm transition-all flex items-center justify-center gap-1.5';
        const idleCls = 'py-1.5 px-3 rounded-lg text-xs font-medium text-gray-600 hover:text-gray-800 transition-all flex items-center justify-center gap-1.5';
        btnManual.className = isExcel ? idleCls : activeCls;
        btnExcel.className = isExcel ? activeCls : idleCls;
    }
}

function openMasterItemModal(type, editId = null, initialMode = 'manual') {
    const modal = document.getElementById('modal-master-item');
    const form = document.getElementById('form-master-item');
    if (!modal || !form) return;
    form.reset();
    resetMasterItemExcelState();

    document.getElementById('master-item-type').value = type;
    document.getElementById('master-item-edit-id').value = editId ? String(editId) : '';

    ['jabatan', 'perusahaan', 'unit', 'kode-roster', 'kode-spi', 'tgl-merah'].forEach(panelType => {
        document.getElementById(`master-fields-${panelType}`)?.classList.toggle('hidden', panelType !== type);
    });

    const supportsExcel = (type === 'kode-roster' || type === 'kode-spi') && !editId;
    const switcher = document.getElementById('master-mode-switcher');
    if (switcher) switcher.classList.toggle('hidden', !supportsExcel);

    const tplDesc = document.getElementById('master-excel-template-desc');
    if (tplDesc) {
        if (type === 'kode-roster') {
            tplDesc.textContent = 'Kolom: KODE ROSTER, PEMBACAAN SISTEM (SHIFT_1 / SHIFT_2 / LIBUR / CUTI / INDUKSI / MCU / TRAINING), UNIT SETTINGAN KHUSUS (opsional), KETERANGAN.';
        } else if (type === 'kode-spi') {
            tplDesc.textContent = 'Kolom: TANGGAL (YYYY-MM-DD atau DD/MM/YYYY), KODE PENGAWAS, KODE OPERATOR, KETERANGAN.';
        }
    }

    const titles = {
        jabatan: editId ? 'Edit Master Jabatan' : 'Tambah Jabatan Baru',
        perusahaan: editId ? 'Edit Master Perusahaan' : 'Tambah Perusahaan Baru',
        unit: editId ? 'Edit Unit, Type, HM Charge & Rental Rate' : 'Tambah Unit & Tarif Baru',
        'kode-roster': editId ? 'Edit Kode Roster' : 'Tambah / Upload Kode Roster',
        'kode-spi': editId ? 'Edit Kode SPI Harian' : 'Tambah / Upload Kode SPI Harian',
        'tgl-merah': editId ? 'Edit Tanggal Merah' : 'Tambah Tanggal Merah'
    };
    document.getElementById('modal-master-title').textContent = titles[type] || 'Master Data';
    document.getElementById('btn-submit-master-text').textContent = editId ? 'Simpan Perubahan' : 'Simpan Data';

    switchMasterItemModalMode(supportsExcel && initialMode === 'excel' ? 'excel' : 'manual');

    if (type === 'jabatan' && editId) {
        const item = masterJabatanState.find(j => Number(j.id) === Number(editId));
        if (item) document.getElementById('master-jabatan-nama').value = item.nama;
    } else if (type === 'perusahaan' && editId) {
        const item = masterPerusahaanState.find(p => Number(p.id) === Number(editId));
        if (item) {
            document.getElementById('master-perusahaan-kode').value = item.kode;
            document.getElementById('master-perusahaan-nama').value = item.keterangan || '';
        }
    } else if (type === 'unit') {
        const hmRateInp = document.getElementById('master-unit-hm-rate');
        const rentalRateInp = document.getElementById('master-unit-rental-rate');
        if (hmRateInp) hmRateInp.setAttribute('step', 'any');
        if (rentalRateInp) rentalRateInp.setAttribute('step', 'any');
        if (editId) {
            const item = komisioningState.find(u => Number(u.id) === Number(editId));
            if (item) {
                document.getElementById('master-unit-no').value = item.no_unit;
                document.getElementById('master-unit-type').value = item.model_tipe || '';
                document.getElementById('master-unit-kategori').value = getUnitCategoryGroup(item.no_unit, item.model_tipe, item.kategori_unit);
                if (hmRateInp) hmRateInp.value = String(item.hm_rate ?? 8);
                if (rentalRateInp) rentalRateInp.value = String(item.rental_rate ?? 0);
            }
        } else {
            if (hmRateInp) hmRateInp.value = '8';
            if (rentalRateInp) rentalRateInp.value = '0';
        }
    } else if (type === 'kode-roster') {
        populateMasterKodeUnitDatalist();
        const unitTargetInput = document.getElementById('master-kode-roster-unit-target');
        if (editId) {
            const item = masterKodeRosterState.find(k => Number(k.id) === Number(editId));
            if (item) {
                document.getElementById('master-kode-roster-code').value = item.kode;
                document.getElementById('master-kode-roster-action').value = item.artiSistem;
                if (unitTargetInput) unitTargetInput.value = item.unitTarget || '';
                document.getElementById('master-kode-roster-ket').value = item.keterangan;
            }
        } else if (unitTargetInput) {
            unitTargetInput.value = '';
        }
    } else if (type === 'kode-spi') {
        const dateEl = document.getElementById('master-spi-date');
        const todayIso = typeof getTodayISO === 'function' ? getTodayISO() : '';
        if (editId) {
            const item = masterKodeSpiState.find(s => Number(s.id) === Number(editId));
            if (item) {
                const itemIso = typeof normalizeMasterSpiDateIso === 'function' ? normalizeMasterSpiDateIso(item.tanggal) : '';
                if (dateEl) dateEl.value = itemIso || todayIso;
                document.getElementById('master-spi-pengawas').value = item.kodePengawas || '';
                document.getElementById('master-spi-operator').value = item.kodeOperator || '';
                document.getElementById('master-spi-ket').value = typeof stripSpiDailyMetadata === 'function' ? stripSpiDailyMetadata(item.keterangan) : (item.keterangan || '');
            }
        } else {
            const dailyDateStr = document.getElementById('roster-daily-date')?.value || '';
            const cleanDaily = typeof normalizeMasterSpiDateIso === 'function' ? normalizeMasterSpiDateIso(dailyDateStr) : '';
            if (dateEl) dateEl.value = cleanDaily || todayIso;
        }
    } else if (type === 'tgl-merah') {
        const dateEl = document.getElementById('master-tgl-merah-date');
        const todayIso = typeof getTodayISO === 'function' ? getTodayISO() : '';
        if (editId) {
            const item = (Array.isArray(masterTglMerahState) ? masterTglMerahState : []).find(x => Number(x.id) === Number(editId));
            if (dateEl) dateEl.value = item?.tanggal || todayIso;
        } else if (dateEl) {
            dateEl.value = todayIso;
        }
        updateMasterTglMerahAutoPreview();
    }

    modal.classList.remove('hidden');
    modal.classList.add('flex');
}

function closeMasterItemModal() {
    const modal = document.getElementById('modal-master-item');
    if (modal) {
        modal.classList.add('hidden');
        modal.classList.remove('flex');
    }
}

function handleMasterItemSubmit(event) {
    event.preventDefault();
    const type = document.getElementById('master-item-type').value;
    const editId = Number(document.getElementById('master-item-edit-id').value) || 0;

    if (type === 'jabatan') {
        const nama = document.getElementById('master-jabatan-nama').value.trim();
        if (!nama) { showToast('Nama jabatan wajib diisi.', 'error'); return; }
        const dup = masterJabatanState.some(j => j.nama.toLowerCase() === nama.toLowerCase() && Number(j.id) !== editId);
        if (dup) { showToast(`Jabatan "${nama}" sudah terdaftar.`, 'error'); return; }

        let oldJabatanToDelete = '';
        let savedJabatan = null;
        if (editId) {
            const item = masterJabatanState.find(j => Number(j.id) === editId);
            if (!item) return;
            const oldName = item.nama;
            if (oldName && oldName.toLowerCase() !== nama.toLowerCase()) oldJabatanToDelete = oldName;
            item.nama = nama;
            savedJabatan = item;
            manpowerState.forEach(m => { if (m.jabatan === oldName) m.jabatan = nama; });
            rosterState.forEach(r => { if (r.jabatan === oldName) r.jabatan = nama; });
            informasiState.forEach(info => {
                if (Array.isArray(info.audiens)) {
                    info.audiens = info.audiens.map(a => a === oldName ? nama : a);
                }
            });
            showToast(`Jabatan diperbarui ke "${nama}" & tersinkron.`, 'success');
        } else {
            savedJabatan = { id: nextIdFor(masterJabatanState), nama };
            masterJabatanState.push(savedJabatan);
            showToast(`Jabatan "${nama}" ditambahkan & tersedia di semua filter.`, 'success');
        }
        if (oldJabatanToDelete && typeof deleteMasterJabatanFromSupabase === 'function') {
            deleteMasterJabatanFromSupabase([oldJabatanToDelete]);
        }
        if (savedJabatan && typeof pushMasterJabatanToSupabase === 'function') {
            pushMasterJabatanToSupabase([savedJabatan]);
        }
    } else if (type === 'perusahaan') {
        const kode = document.getElementById('master-perusahaan-kode').value.trim().toUpperCase();
        const keterangan = document.getElementById('master-perusahaan-nama').value.trim();
        if (!kode) { showToast('Kode perusahaan wajib diisi.', 'error'); return; }
        const dup = masterPerusahaanState.some(p => p.kode.toUpperCase() === kode && Number(p.id) !== editId);
        if (dup) { showToast(`Perusahaan "${kode}" sudah terdaftar.`, 'error'); return; }

        let oldPerusahaanToDelete = '';
        let savedPerusahaan = null;
        if (editId) {
            const item = masterPerusahaanState.find(p => Number(p.id) === editId);
            if (!item) return;
            const oldKode = item.kode;
            if (oldKode && oldKode.toUpperCase() !== kode) oldPerusahaanToDelete = oldKode;
            item.kode = kode;
            item.keterangan = keterangan;
            savedPerusahaan = item;
            manpowerState.forEach(m => { if (m.perusahaan === oldKode) m.perusahaan = kode; });
            showToast(`Perusahaan "${kode}" diperbarui & tersinkron.`, 'success');
        } else {
            savedPerusahaan = { id: nextIdFor(masterPerusahaanState), kode, keterangan };
            masterPerusahaanState.push(savedPerusahaan);
            showToast(`Perusahaan "${kode}" ditambahkan.`, 'success');
        }
        if (oldPerusahaanToDelete && typeof deleteMasterPerusahaanFromSupabase === 'function') {
            deleteMasterPerusahaanFromSupabase([oldPerusahaanToDelete]);
        }
        if (savedPerusahaan && typeof pushMasterPerusahaanToSupabase === 'function') {
            pushMasterPerusahaanToSupabase([savedPerusahaan]);
        }
    } else if (type === 'unit') {
        const noUnit = document.getElementById('master-unit-no').value.trim().toUpperCase();
        const modelTipe = document.getElementById('master-unit-type').value.trim();
        const kategoriUnit = document.getElementById('master-unit-kategori').value || 'lifting';
        const hmRate = Math.max(0, parseFloat(document.getElementById('master-unit-hm-rate').value) || 0);
        const rawRentalVal = String(document.getElementById('master-unit-rental-rate').value || '').replace(',', '.');
        const rentalRate = Math.max(0, parseFloat(rawRentalVal) || 0);
        if (!noUnit || !modelTipe) { showToast('Nama/No Unit dan Type Unit wajib diisi.', 'error'); return; }

        const dup = komisioningState.some(u => normalizeUnitKey(u.no_unit) === normalizeUnitKey(noUnit) && Number(u.id) !== editId);
        if (dup) { showToast(`Unit "${noUnit}" sudah ada di Master Unit.`, 'error'); return; }

        let oldUnitToDelete = '';
        let savedUnit = null;
        if (editId) {
            const item = komisioningState.find(u => Number(u.id) === editId);
            if (!item) return;
            const oldKey = normalizeUnitKey(item.no_unit);
            if (item.no_unit && normalizeUnitKey(item.no_unit) !== normalizeUnitKey(noUnit)) {
                oldUnitToDelete = String(item.no_unit).trim().toUpperCase();
            }
            item.no_unit = noUnit;
            item.model_tipe = modelTipe;
            item.kategori_unit = kategoriUnit;
            item.hm_rate = hmRate;
            item.rental_rate = rentalRate;
            savedUnit = item;
            Object.values(hmUaRecordsState).forEach(rec => {
                if (normalizeUnitKey(rec.unit) === oldKey) rec.unit = noUnit;
            });
            // Sinkronkan tarif/HM Charge yang masih kosong (0) pada Rental BIB untuk unit ini
            if (Array.isArray(rentalBibState)) {
                rentalBibState.forEach(r => {
                    const rKey = normalizeUnitKey(typeof extractCleanUnitCodeForRental === 'function' ? extractCleanUnitCodeForRental(r.no_unit) : r.no_unit);
                    if (rKey === oldKey || rKey === normalizeUnitKey(noUnit)) {
                        let changed = false;
                        if (rKey === oldKey && normalizeUnitKey(noUnit) !== oldKey) { r.no_unit = noUnit; changed = true; }
                        if ((Number(r.hm_charge) || 0) <= 0 && hmRate > 0) { r.hm_charge = Number(hmRate.toFixed(2)); changed = true; }
                        if ((Number(r.rental_rate) || 0) <= 0 && rentalRate > 0) { r.rental_rate = rentalRate; changed = true; }
                        if (changed) {
                            r.total = Math.round((Number(r.hm_charge) || 0) * (Number(r.rental_rate) || 0));
                            if (typeof pushRentalBibRowToSupabase === 'function') pushRentalBibRowToSupabase(r, { skipRerender: true });
                        }
                    }
                });
            }
            showToast(`Unit ${noUnit} (HM Charge: ${hmRate} Jam, Rental: ${formatRupiah(rentalRate)}) diperbarui & tersinkron.`, 'success');
        } else {
            savedUnit = {
                id: nextIdFor(komisioningState),
                no_unit: noUnit,
                model_tipe: modelTipe,
                kategori_unit: kategoriUnit,
                hm_rate: hmRate,
                rental_rate: rentalRate,
                KOMISIONING_BIB: '',
                KOMISIONING_TIA: '',
                KOMISIONING_TMA: ''
            };
            komisioningState.push(savedUnit);
            showToast(`Unit ${noUnit} ditambahkan & otomatis terhubung ke HM & UA, Komisioning, & Rental BIB.`, 'success');
        }
        if (oldUnitToDelete && typeof deleteKomisioningRowsFromSupabase === 'function') {
            deleteKomisioningRowsFromSupabase([oldUnitToDelete]);
        }
        if (savedUnit && typeof pushKomisioningRowsToSupabase === 'function') {
            pushKomisioningRowsToSupabase([savedUnit]);
        }
    } else if (type === 'kode-roster') {
        const kode = document.getElementById('master-kode-roster-code').value.trim().toUpperCase();
        const artiSistem = document.getElementById('master-kode-roster-action').value || 'SHIFT_1';
        const rawUnitTarget = String(document.getElementById('master-kode-roster-unit-target')?.value || '').trim().toUpperCase();
        const unitTarget = (rawUnitTarget && rawUnitTarget !== '-') ? rawUnitTarget : '';
        const keterangan = document.getElementById('master-kode-roster-ket').value.trim()
            || (unitTarget ? `${artiSistem === 'SHIFT_2' ? 'SHIFT 2' : 'SHIFT 1'} · Settingan Khusus ${unitTarget}` : '');
        if (!kode || !keterangan) { showToast('Kode roster dan keterangan wajib diisi.', 'error'); return; }

        const dup = masterKodeRosterState.some(k => k.kode.toUpperCase() === kode && Number(k.id) !== editId);
        if (dup) { showToast(`Kode roster "${kode}" sudah terdaftar.`, 'error'); return; }

        let oldKodeToDelete = '';
        let savedItem = null;
        if (editId) {
            const item = masterKodeRosterState.find(k => Number(k.id) === editId);
            if (!item) return;
            if (item.kode && item.kode.toUpperCase() !== kode) oldKodeToDelete = item.kode.toUpperCase();
            item.kode = kode;
            item.artiSistem = artiSistem;
            item.unitTarget = unitTarget;
            item.keterangan = keterangan;
            savedItem = item;
            showToast(`Kode roster "${kode}"${unitTarget ? ` → Unit ${unitTarget}` : ''} (${keterangan}) diperbarui & tersinkron ke Roster & Roster Daily.`, 'success');
        } else {
            savedItem = {
                id: nextIdFor(masterKodeRosterState),
                kode,
                artiSistem,
                unitTarget,
                keterangan
            };
            masterKodeRosterState.push(savedItem);
            showToast(`Kode roster "${kode}"${unitTarget ? ` → Unit ${unitTarget}` : ''} ditambahkan ke Master Data & Roster Daily.`, 'success');
        }
        if (oldKodeToDelete && typeof deleteMasterKodeRosterFromSupabase === 'function') {
            deleteMasterKodeRosterFromSupabase([oldKodeToDelete]);
        }
        if (savedItem && typeof pushMasterKodeRosterToSupabase === 'function') {
            pushMasterKodeRosterToSupabase([savedItem]);
        }
    } else if (type === 'kode-spi') {
        const rawTanggal = document.getElementById('master-spi-date')?.value || '';
        const tanggal = typeof normalizeMasterSpiDateIso === 'function' ? normalizeMasterSpiDateIso(rawTanggal) : rawTanggal.trim();
        if (!tanggal) {
            showToast('Tanggal Berlaku Kode SPI wajib diisi.', 'error');
            return;
        }
        const tahun = Number(tanggal.slice(0, 4));
        const bulan = Number(tanggal.slice(5, 7)) - 1;
        const dateLabel = typeof formatDateID === 'function' ? formatDateID(tanggal) : tanggal;
        const kodePengawas = document.getElementById('master-spi-pengawas').value.trim().toUpperCase();
        const kodeOperator = document.getElementById('master-spi-operator').value.trim().toUpperCase();
        const rawKet = document.getElementById('master-spi-ket').value.trim();
        const keterangan = (typeof stripSpiDailyMetadata === 'function' ? stripSpiDailyMetadata(rawKet) : rawKet) || `Kode SPI Tgl ${dateLabel}`;
        if (!kodePengawas || !kodeOperator) {
            showToast('Kode SPI Pengawas dan Operator wajib diisi.', 'error');
            return;
        }

        const existingSameDate = masterKodeSpiState.find(s =>
            (typeof normalizeMasterSpiDateIso === 'function' ? normalizeMasterSpiDateIso(s.tanggal) : s.tanggal) === tanggal
            && Number(s.id) !== editId
        );
        let oldPeriodToDelete = null;
        let savedSpi = null;
        if (editId) {
            if (existingSameDate) {
                showToast(`Kode SPI untuk tanggal ${dateLabel} sudah ada. Edit langsung baris tersebut.`, 'error');
                return;
            }
            const item = masterKodeSpiState.find(s => Number(s.id) === editId);
            if (!item) return;
            if (Number(item.tahun) !== tahun || Number(item.bulan) !== bulan) {
                oldPeriodToDelete = { tanggal: item.tanggal || '', tahun: Number(item.tahun), bulan: Number(item.bulan) };
            }
            item.id = typeof makeMasterSpiDailyId === 'function' ? makeMasterSpiDailyId(tanggal, item.id) : item.id;
            item.tanggal = tanggal;
            item.tahun = tahun;
            item.bulan = bulan;
            item.kodePengawas = kodePengawas;
            item.kodeOperator = kodeOperator;
            item.keterangan = keterangan;
            savedSpi = item;
            showToast(`Kode SPI ${dateLabel} (${kodePengawas} / ${kodeOperator}) diperbarui & tersinkron ke Roster Daily.`, 'success');
        } else if (existingSameDate) {
            existingSameDate.tahun = tahun;
            existingSameDate.bulan = bulan;
            existingSameDate.kodePengawas = kodePengawas;
            existingSameDate.kodeOperator = kodeOperator;
            existingSameDate.keterangan = keterangan;
            savedSpi = existingSameDate;
            showToast(`Kode SPI ${dateLabel} diperbarui ke ${kodePengawas} / ${kodeOperator} & tersinkron ke Roster Daily.`, 'success');
        } else {
            savedSpi = {
                id: typeof makeMasterSpiDailyId === 'function' ? makeMasterSpiDailyId(tanggal, nextIdFor(masterKodeSpiState)) : nextIdFor(masterKodeSpiState),
                tanggal,
                tahun,
                bulan,
                kodePengawas,
                kodeOperator,
                keterangan
            };
            masterKodeSpiState.push(savedSpi);
            showToast(`Kode SPI ${dateLabel} ditambahkan & tersinkron ke Roster Daily.`, 'success');
        }
        if (oldPeriodToDelete && typeof deleteMasterKodeSpiFromSupabase === 'function') {
            deleteMasterKodeSpiFromSupabase([oldPeriodToDelete]);
        }
        if (savedSpi && typeof pushMasterKodeSpiToSupabase === 'function') {
            pushMasterKodeSpiToSupabase([savedSpi]);
        }
    } else if (type === 'tgl-merah') {
        const rawTanggal = document.getElementById('master-tgl-merah-date')?.value || '';
        const tanggal = typeof normalizeMasterTglMerahDateIso === 'function' ? normalizeMasterTglMerahDateIso(rawTanggal) : rawTanggal.trim();
        if (!tanggal) {
            showToast('Tanggal Merah wajib diisi.', 'error');
            return;
        }
        if (!Array.isArray(masterTglMerahState)) masterTglMerahState = [];
        const dup = masterTglMerahState.some(x =>
            (typeof normalizeMasterTglMerahDateIso === 'function' ? normalizeMasterTglMerahDateIso(x.tanggal) : x.tanggal) === tanggal
            && Number(x.id) !== editId
        );
        if (dup) {
            showToast(`Tanggal ${typeof formatDateID === 'function' ? formatDateID(tanggal) : tanggal} sudah terdaftar di Master Tanggal Merah.`, 'error');
            return;
        }

        let oldDateToDelete = '';
        let savedItem = null;
        if (editId) {
            const item = masterTglMerahState.find(x => Number(x.id) === editId);
            if (!item) return;
            if (item.tanggal && item.tanggal !== tanggal) oldDateToDelete = item.tanggal;
            item.id = typeof makeMasterTglMerahId === 'function' ? makeMasterTglMerahId(tanggal, item.id) : item.id;
            item.tanggal = tanggal;
            savedItem = item;
            showToast(`Tanggal Merah diperbarui ke ${typeof formatDateID === 'function' ? formatDateID(tanggal) : tanggal} & tersinkron ke Indeks Roster Personal.`, 'success');
        } else {
            savedItem = {
                id: typeof makeMasterTglMerahId === 'function' ? makeMasterTglMerahId(tanggal, nextIdFor(masterTglMerahState)) : nextIdFor(masterTglMerahState),
                tanggal
            };
            masterTglMerahState.push(savedItem);
            showToast(`Tanggal Merah ${typeof formatDateID === 'function' ? formatDateID(tanggal) : tanggal} ditambahkan & tersinkron ke Indeks Roster Personal.`, 'success');
        }
        masterTglMerahState = typeof normalizeMasterTglMerahList === 'function' ? normalizeMasterTglMerahList(masterTglMerahState) : masterTglMerahState;
        if (typeof saveMasterTglMerahLocal === 'function') saveMasterTglMerahLocal();
        if (oldDateToDelete && typeof deleteMasterTglMerahFromSupabase === 'function') {
            deleteMasterTglMerahFromSupabase([oldDateToDelete]);
        }
        if (savedItem && typeof pushMasterTglMerahToSupabase === 'function') {
            pushMasterTglMerahToSupabase([savedItem]);
        }
    }

    closeMasterItemModal();
    syncAllMasterConnections(false);
}

function downloadMasterItemExcelTemplate() {
    if (typeof XLSX === 'undefined') {
        showToast('Library Excel (SheetJS) belum termuat.', 'error');
        return;
    }
    const type = document.getElementById('master-item-type')?.value || 'kode-roster';
    const wb = XLSX.utils.book_new();
    if (type === 'kode-spi') {
        const todayIso = typeof getTodayISO === 'function' ? getTodayISO() : '2026-12-01';
        const dBase = new Date(todayIso + 'T00:00:00');
        const fmtIso = (offsetDays) => {
            const d = new Date(dBase.getTime() + offsetDays * 86400000);
            const y = d.getFullYear();
            const m = String(d.getMonth() + 1).padStart(2, '0');
            const dd = String(d.getDate()).padStart(2, '0');
            return `${y}-${m}-${dd}`;
        };
        const d1 = fmtIso(0), d2 = fmtIso(1), d3 = fmtIso(2);
        const aoa = [
            ['TANGGAL', 'KODE PENGAWAS', 'KODE OPERATOR', 'KETERANGAN'],
            [d1, 'GUNAKAN', 'APD', `Kode SPI Tgl ${d1}`],
            [d2, 'PATUHI', 'RAMBU', `Kode SPI Tgl ${d2}`],
            [d3, 'UTAMAKAN', 'SAFETY', `Kode SPI Tgl ${d3}`]
        ];
        const ws = XLSX.utils.aoa_to_sheet(aoa);
        ws['!cols'] = [{ wch: 14 }, { wch: 18 }, { wch: 18 }, { wch: 30 }];
        XLSX.utils.book_append_sheet(wb, ws, 'Template Kode SPI');
        XLSX.writeFile(wb, `Template_Master_Kode_SPI_${todayIso}.xlsx`);
        showToast('Template Excel Master Kode SPI Harian berhasil diunduh.', 'success');
        return;
    }

    const aoa = [
        ['KODE ROSTER', 'PEMBACAAN SISTEM', 'UNIT SETTINGAN KHUSUS', 'KETERANGAN'],
        ['DWS', 'SHIFT_1', '', 'SHIFT 1 (Reguler ikut Unit Batangan)'],
        ['NWS', 'SHIFT_2', '', 'SHIFT 2 (Reguler ikut Unit Batangan)'],
        ['DS08', 'SHIFT_1', 'WT2645', 'SHIFT 1 · Settingan Khusus WT2645'],
        ['NS08', 'SHIFT_2', 'WT2645', 'SHIFT 2 · Settingan Khusus WT2645'],
        ['OOFF', 'LIBUR', '', 'LIBUR / OFF'],
        ['CCUTI', 'CUTI', '', 'CUTI']
    ];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = [{ wch: 15 }, { wch: 18 }, { wch: 24 }, { wch: 36 }];
    XLSX.utils.book_append_sheet(wb, ws, 'Template Kode Roster');
    XLSX.writeFile(wb, 'Template_Master_Kode_Roster.xlsx');
    showToast('Template Excel Master Kode Roster berhasil diunduh.', 'success');
}

function downloadMasterKodeRosterExcel() {
    if (typeof XLSX === 'undefined') {
        showToast('Library Excel (SheetJS) belum termuat.', 'error');
        return;
    }
    const aoa = [['NO', 'KODE ROSTER', 'PEMBACAAN SISTEM', 'UNIT SETTINGAN KHUSUS', 'KETERANGAN']];
    masterKodeRosterState.forEach((k, idx) => {
        aoa.push([idx + 1, k.kode || '', k.artiSistem || 'SHIFT_1', k.unitTarget || '', k.keterangan || '']);
    });
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = [{ wch: 5 }, { wch: 15 }, { wch: 18 }, { wch: 24 }, { wch: 36 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Master Kode Roster');
    XLSX.writeFile(wb, `Master_Kode_Roster_${getTodayISO()}.xlsx`);
    showToast(`Berhasil mengekspor ${masterKodeRosterState.length} Kode Roster ke Excel.`, 'success');
}

function downloadMasterKodeSpiExcel() {
    if (typeof XLSX === 'undefined') {
        showToast('Library Excel (SheetJS) belum termuat.', 'error');
        return;
    }
    const sortKey = (s) => {
        const iso = typeof normalizeMasterSpiDateIso === 'function' ? normalizeMasterSpiDateIso(s?.tanggal) : '';
        if (iso) return iso;
        return `${String(Number(s?.tahun) || 0).padStart(4, '0')}-${String((Number(s?.bulan) || 0) + 1).padStart(2, '0')}-00`;
    };
    const sorted = [...masterKodeSpiState].sort((a, b) => sortKey(b).localeCompare(sortKey(a)));
    const aoa = [['NO', 'TANGGAL', 'KODE PENGAWAS', 'KODE OPERATOR', 'KETERANGAN']];
    sorted.forEach((s, idx) => {
        const dateVal = (typeof normalizeMasterSpiDateIso === 'function' && normalizeMasterSpiDateIso(s.tanggal)) || formatMasterSpiDateLabel(s);
        const cleanKet = typeof stripSpiDailyMetadata === 'function' ? stripSpiDailyMetadata(s.keterangan) : (s.keterangan || '');
        aoa.push([idx + 1, dateVal, s.kodePengawas || '', s.kodeOperator || '', cleanKet]);
    });
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = [{ wch: 5 }, { wch: 16 }, { wch: 18 }, { wch: 18 }, { wch: 32 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Master Kode SPI');
    XLSX.writeFile(wb, `Master_Kode_SPI_${getTodayISO()}.xlsx`);
    showToast(`Berhasil mengekspor ${sorted.length} Kode SPI ke Excel.`, 'success');
}

function parseMasterKodeRosterAction(rawAction, kodeFallback = '') {
    const s = String(rawAction || '').trim().toUpperCase();
    if (s) {
        if (/SHIFT[\s_\-]?2|\bS2\b|MALAM|\bNWS\b|^N$/.test(s)) return 'SHIFT_2';
        if (/SHIFT[\s_\-]?1|\bS1\b|SIANG|\bDWS\b|^D$/.test(s)) return 'SHIFT_1';
        if (/LIBUR|\bO+FF\b/.test(s)) return 'LIBUR';
        if (/CUTI|CCUTI/.test(s)) return 'CUTI';
        if (/INDUKSI|INDK/.test(s)) return 'INDUKSI';
        if (/MCU|MEDICAL/.test(s)) return 'MCU';
        if (/TRAINING|\bTR\b/.test(s)) return 'TRAINING';
        if (/SAKIT/.test(s)) return 'SAKIT';
        if (/IZIN|IJIN/.test(s)) return 'IZIN';
    }
    const k = String(kodeFallback || '').trim().toUpperCase();
    if (/^O+FF/.test(k)) return 'LIBUR';
    if (/CUTI/.test(k)) return 'CUTI';
    if (/^INDK|INDUKSI/.test(k)) return 'INDUKSI';
    if (/^MCU|^[DN]MC(?:U)?(?:\d*)?$/.test(k)) return 'MCU';
    if (/^TR/.test(k)) return 'TRAINING';
    if (/^N/.test(k) || k === 'S2') return 'SHIFT_2';
    return 'SHIFT_1';
}

function parseMasterSpiMonthYear(rawMonth, rawYear) {
    let monthIdx = -1;
    let year = parseInt(String(rawYear || '').replace(/[^0-9]/g, ''), 10);
    if (isNaN(year) || year < 2020 || year > 2099) year = NaN;

    if (rawMonth instanceof Date && !isNaN(rawMonth.getTime())) {
        monthIdx = rawMonth.getMonth();
        if (isNaN(year)) year = rawMonth.getFullYear();
        return { monthIdx, year: isNaN(year) ? new Date().getFullYear() : year };
    }
    if (typeof rawMonth === 'number' && rawMonth > 25000 && rawMonth < 80000) {
        const dt = new Date(Math.round((Math.floor(rawMonth) - 25569) * 86400 * 1000));
        if (!isNaN(dt.getTime())) {
            monthIdx = dt.getUTCMonth();
            if (isNaN(year)) year = dt.getUTCFullYear();
            return { monthIdx, year: isNaN(year) ? new Date().getFullYear() : year };
        }
    }

    const s = String(rawMonth ?? '').trim();
    if (!s) return { monthIdx: -1, year: isNaN(year) ? new Date().getFullYear() : year };

    // Format YYYY-MM atau MM/YYYY
    const ymMatch = s.match(/^(\d{4})[\-\/](\d{1,2})$/);
    if (ymMatch) {
        const y = parseInt(ymMatch[1], 10);
        const m = parseInt(ymMatch[2], 10);
        if (m >= 1 && m <= 12) return { monthIdx: m - 1, year: isNaN(year) ? y : year };
    }
    const myMatch = s.match(/^(\d{1,2})[\-\/](\d{4})$/);
    if (myMatch) {
        const m = parseInt(myMatch[1], 10);
        const y = parseInt(myMatch[2], 10);
        if (m >= 1 && m <= 12) return { monthIdx: m - 1, year: isNaN(year) ? y : year };
    }

    // Angka bulan 1..12
    if (/^\d{1,2}$/.test(s)) {
        const m = parseInt(s, 10);
        if (m >= 1 && m <= 12) return { monthIdx: m - 1, year: isNaN(year) ? new Date().getFullYear() : year };
    }

    // Nama bulan (ID / EN), opsional diikuti tahun mis. "November 2026"
    const yearInMonth = s.match(/\b(20\d{2})\b/);
    if (yearInMonth && isNaN(year)) year = parseInt(yearInMonth[1], 10);

    const low = s.toLowerCase();
    const monthTokens = [
        ['januari', 'january', 'jan'],
        ['februari', 'february', 'feb'],
        ['maret', 'march', 'mar'],
        ['april', 'apr'],
        ['mei', 'may'],
        ['juni', 'june', 'jun'],
        ['juli', 'july', 'jul'],
        ['agustus', 'august', 'agu', 'agt', 'aug'],
        ['september', 'sept', 'sep'],
        ['oktober', 'october', 'okt', 'oct'],
        ['november', 'nopember', 'nov', 'nop'],
        ['desember', 'december', 'des', 'dec']
    ];
    for (let i = 0; i < monthTokens.length; i++) {
        if (monthTokens[i].some(tok => new RegExp(`\\b${tok}\\b`, 'i').test(low))) {
            monthIdx = i;
            break;
        }
    }
    return { monthIdx, year: isNaN(year) ? new Date().getFullYear() : year };
}

function parseMasterSpiDateInput(rawDateVal) {
    if (rawDateVal instanceof Date && !isNaN(rawDateVal.getTime())) {
        const y = rawDateVal.getFullYear();
        const m = String(rawDateVal.getMonth() + 1).padStart(2, '0');
        const d = String(rawDateVal.getDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
    }
    if (typeof rawDateVal === 'number' && rawDateVal > 25000 && rawDateVal < 80000) {
        const dt = new Date(Math.round((Math.floor(rawDateVal) - 25569) * 86400 * 1000));
        if (!isNaN(dt.getTime())) {
            return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
        }
    }
    const s = String(rawDateVal ?? '').trim();
    if (!s) return '';
    const isoDirect = typeof normalizeMasterSpiDateIso === 'function' ? normalizeMasterSpiDateIso(s) : '';
    if (isoDirect) return isoDirect;

    const dmy = s.match(/^(\d{1,2})[\-\/\.](\d{1,2})[\-\/\.](\d{4})$/);
    if (dmy) {
        const dd = parseInt(dmy[1], 10);
        const mm = parseInt(dmy[2], 10);
        const yyyy = parseInt(dmy[3], 10);
        if (yyyy >= 2020 && yyyy <= 2099 && mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31) {
            return `${yyyy}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
        }
    }
    const dMonY = s.match(/^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})$/);
    if (dMonY) {
        const dd = parseInt(dMonY[1], 10);
        const parsedMY = parseMasterSpiMonthYear(dMonY[2], dMonY[3]);
        if (parsedMY.monthIdx >= 0 && dd >= 1 && dd <= 31) {
            return `${parsedMY.year}-${String(parsedMY.monthIdx + 1).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
        }
    }
    return '';
}

function handleMasterItemExcelFileChange(event) {
    const file = event.target?.files?.[0];
    if (!file) return;
    if (typeof XLSX === 'undefined') {
        showToast('Library Excel (SheetJS) belum termuat.', 'error');
        return;
    }
    const type = document.getElementById('master-item-type')?.value || 'kode-roster';
    const nameEl = document.getElementById('master-excel-filename');
    const sumEl = document.getElementById('master-excel-summary');
    const prevEl = document.getElementById('master-excel-preview');
    const btn = document.getElementById('btn-import-master-excel');
    if (nameEl) nameEl.textContent = file.name;

    const reader = new FileReader();
    reader.onload = function (e) {
        try {
            const data = new Uint8Array(e.target.result);
            const wb = XLSX.read(data, { type: 'array' });
            const ws = wb.Sheets[wb.SheetNames[0]];
            const aoa = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '', raw: true });
            const normHdr = (v) => String(v || '').replace(/\r?\n/g, ' ').replace(/[^a-zA-Z0-9]+/g, ' ').trim().toLowerCase();

            const parsed = [];
            if (type === 'kode-roster') {
                let hdrIdx = aoa.findIndex(r => Array.isArray(r) && r.some(c => ['kode roster', 'kode', 'code'].includes(normHdr(c))));
                if (hdrIdx < 0) hdrIdx = 0;
                const hdr = (aoa[hdrIdx] || []).map(normHdr);
                const findCol = (aliases) => hdr.findIndex(h => aliases.includes(h));

                let kodeCol = findCol(['kode roster', 'kode', 'code', 'kode shift']);
                let actionCol = findCol(['pembacaan sistem', 'arti sistem', 'arti', 'sistem', 'shift', 'status', 'kategori', 'tipe']);
                let unitCol = findCol(['unit settingan khusus', 'unit target', 'target unit', 'unit khusus', 'settingan khusus', 'unit', 'no unit', 'no lambung']);
                let ketCol = findCol(['keterangan', 'keterangan kode', 'ket', 'deskripsi', 'catatan', 'remarks']);

                // Fallback jika file tanpa header resmi (kolom 0=Kode, 1=Pembacaan, 2=Unit, 3=Keterangan)
                if (kodeCol < 0) {
                    kodeCol = 0;
                    actionCol = hdr.length >= 2 ? 1 : -1;
                    unitCol = hdr.length >= 4 ? 2 : -1;
                    ketCol = hdr.length >= 4 ? 3 : (hdr.length === 3 ? 2 : -1);
                }

                for (let r = hdrIdx + 1; r < aoa.length; r++) {
                    const row = aoa[r];
                    if (!Array.isArray(row)) continue;
                    const kode = String(row[kodeCol] ?? '').trim().toUpperCase();
                    if (!kode || kode === '-' || /^(NO|KODE|KODE ROSTER)$/i.test(kode)) continue;
                    const rawAct = actionCol >= 0 ? row[actionCol] : '';
                    const artiSistem = parseMasterKodeRosterAction(rawAct, kode);
                    const rawUnit = unitCol >= 0 ? String(row[unitCol] ?? '').trim().toUpperCase() : '';
                    const unitTarget = (rawUnit && rawUnit !== '-' && rawUnit !== 'IKUT BATANGAN') ? rawUnit : '';
                    const rawKet = ketCol >= 0 ? String(row[ketCol] ?? '').trim() : '';
                    const defaultKet = unitTarget
                        ? `${artiSistem === 'SHIFT_2' ? 'SHIFT 2' : 'SHIFT 1'} · Settingan Khusus ${unitTarget}`
                        : (ROSTER_SYSTEM_ACTION_META[artiSistem]?.label || artiSistem);
                    parsed.push({ kode, artiSistem, unitTarget, keterangan: rawKet || defaultKet });
                }
            } else if (type === 'kode-spi') {
                let hdrIdx = aoa.findIndex(r => Array.isArray(r) && r.some(c => ['tanggal', 'tgl', 'date', 'bulan', 'month', 'bulan tahun', 'periode', 'kode pengawas', 'kode spi pengawas', 'pengawas'].includes(normHdr(c))));
                if (hdrIdx < 0) hdrIdx = 0;
                const hdr = (aoa[hdrIdx] || []).map(normHdr);
                const findCol = (aliases) => hdr.findIndex(h => aliases.includes(h));

                const tglCol = findCol(['tanggal', 'tgl', 'date', 'tanggal berlaku']);
                const bulanCol = findCol(['bulan', 'month', 'bulan tahun', 'periode', 'bulan berlaku']);
                const tahunCol = findCol(['tahun', 'year']);
                const pengawasCol = findCol(['kode pengawas', 'kode spi pengawas', 'spi pengawas', 'pengawas', 'gl']);
                const operatorCol = findCol(['kode operator', 'kode spi operator', 'spi operator', 'operator', 'opt']);
                const ketCol = findCol(['keterangan', 'ket', 'deskripsi', 'catatan']);

                for (let r = hdrIdx + 1; r < aoa.length; r++) {
                    const row = aoa[r];
                    if (!Array.isArray(row)) continue;
                    const rawTgl = tglCol >= 0 ? row[tglCol] : row[0];
                    const tanggalIso = parseMasterSpiDateInput(rawTgl);
                    const rawBulan = bulanCol >= 0 ? row[bulanCol] : (tglCol < 0 ? row[0] : '');
                    const rawTahun = tahunCol >= 0 ? row[tahunCol] : '';
                    const parsedMY = tanggalIso
                        ? { monthIdx: Number(tanggalIso.slice(5, 7)) - 1, year: Number(tanggalIso.slice(0, 4)) }
                        : parseMasterSpiMonthYear(rawBulan, rawTahun);
                    const defaultPIdx = tglCol >= 0 ? 1 : 2;
                    const defaultOIdx = tglCol >= 0 ? 2 : 3;
                    const kodePengawas = String((pengawasCol >= 0 ? row[pengawasCol] : row[defaultPIdx]) ?? '').trim().toUpperCase();
                    const kodeOperator = String((operatorCol >= 0 ? row[operatorCol] : row[defaultOIdx]) ?? '').trim().toUpperCase();
                    if ((!tanggalIso && parsedMY.monthIdx < 0) || (!kodePengawas && !kodeOperator)) continue;
                    const rawKet = ketCol >= 0 ? String(row[ketCol] ?? '').trim() : '';
                    const fallbackKet = tanggalIso
                        ? `Kode SPI Tgl ${tanggalIso}`
                        : `Kode SPI Bulan ${MONTH_NAMES_ID[parsedMY.monthIdx] || ''} ${parsedMY.year}`;
                    parsed.push({
                        tanggal: tanggalIso,
                        bulan: parsedMY.monthIdx,
                        tahun: parsedMY.year,
                        kodePengawas: kodePengawas || '-',
                        kodeOperator: kodeOperator || '-',
                        keterangan: rawKet || fallbackKet
                    });
                }
            }

            pendingMasterExcelUpload = { type, rows: parsed };

            if (parsed.length > 0) {
                if (sumEl) {
                    sumEl.textContent = `${parsed.length} baris siap diimport`;
                    sumEl.classList.remove('hidden');
                }
                if (prevEl) {
                    const sample = parsed.slice(0, 5);
                    if (type === 'kode-roster') {
                        prevEl.innerHTML = `
                            <table class="w-full text-left text-[10px]">
                                <thead class="bg-gray-50 border-b border-gray-200 text-gray-600">
                                    <tr><th class="py-1.5 px-2.5">Kode</th><th class="py-1.5 px-2.5">Sistem</th><th class="py-1.5 px-2.5">Unit Khusus</th><th class="py-1.5 px-2.5">Keterangan</th></tr>
                                </thead>
                                <tbody class="divide-y divide-gray-100">
                                    ${sample.map(x => `<tr><td class="py-1.5 px-2.5 font-mono font-bold">${escapeHtml(x.kode)}</td><td class="py-1.5 px-2.5">${escapeHtml(x.artiSistem)}</td><td class="py-1.5 px-2.5 font-mono text-indigo-700">${escapeHtml(x.unitTarget || '-')}</td><td class="py-1.5 px-2.5 truncate max-w-[140px]">${escapeHtml(x.keterangan)}</td></tr>`).join('')}
                                </tbody>
                            </table>
                            ${parsed.length > 5 ? `<p class="px-2.5 py-1 bg-gray-50 text-[9.5px] text-gray-500 border-t border-gray-100">+ ${parsed.length - 5} baris lainnya...</p>` : ''}
                        `;
                    } else {
                        prevEl.innerHTML = `
                            <table class="w-full text-left text-[10px]">
                                <thead class="bg-gray-50 border-b border-gray-200 text-gray-600">
                                    <tr><th class="py-1.5 px-2.5">Tanggal</th><th class="py-1.5 px-2.5">Pengawas</th><th class="py-1.5 px-2.5">Operator</th></tr>
                                </thead>
                                <tbody class="divide-y divide-gray-100">
                                    ${sample.map(x => `<tr><td class="py-1.5 px-2.5 font-semibold">${escapeHtml(formatMasterSpiDateLabel(x))}</td><td class="py-1.5 px-2.5 font-mono font-bold text-teal-700">${escapeHtml(x.kodePengawas)}</td><td class="py-1.5 px-2.5 font-mono font-bold text-indigo-700">${escapeHtml(x.kodeOperator)}</td></tr>`).join('')}
                                </tbody>
                            </table>
                            ${parsed.length > 5 ? `<p class="px-2.5 py-1 bg-gray-50 text-[9.5px] text-gray-500 border-t border-gray-100">+ ${parsed.length - 5} baris lainnya...</p>` : ''}
                        `;
                    }
                    prevEl.classList.remove('hidden');
                }
                if (btn) btn.disabled = false;
            } else {
                if (sumEl) {
                    sumEl.textContent = '0 baris valid ditemukan · periksa format header Excel';
                    sumEl.classList.remove('hidden');
                }
                if (prevEl) { prevEl.classList.add('hidden'); prevEl.innerHTML = ''; }
                if (btn) btn.disabled = true;
            }
        } catch (err) {
            console.error('Gagal membaca Excel Master Data:', err);
            showToast('File Excel tidak dapat dibaca. Pastikan format .xlsx/.xls/.csv valid.', 'error');
            resetMasterItemExcelState();
        }
    };
    reader.readAsArrayBuffer(file);
}

async function handleMasterItemExcelImport() {
    const { type, rows } = pendingMasterExcelUpload || {};
    if (!type || !Array.isArray(rows) || !rows.length) return;
    const saveMode = document.getElementById('master-excel-save-mode')?.value || 'overwrite';

    if (saveMode === 'replace_all') {
        const masterLabel = type === 'kode-spi' ? 'Master Kode SPI' : 'Master Kode Roster';
        const confirmed = await new Promise((resolve) => {
            if (typeof openConfirmDeleteModal === 'function') {
                openConfirmDeleteModal({
                    title: `Ganti Semua Data ${masterLabel}?`,
                    message: `Mode <strong>Ganti Semua</strong> akan mengganti seluruh data ${escapeHtml(masterLabel)} yang ada dengan <strong>${rows.length} baris</strong> dari file Excel ini.`,
                    confirmText: 'Ya, Ganti Semua',
                    confirmIcon: 'fa-rotate',
                    onConfirm: () => resolve(true),
                    onCancel: () => resolve(false)
                });
            } else {
                resolve(window.confirm(`Ganti semua data ${masterLabel} dengan ${rows.length} baris baru dari Excel?`));
            }
        });
        if (!confirmed) return;
    }

    const task = async () => {
        let added = 0;
        let updated = 0;
        let skipped = 0;

        if (type === 'kode-roster') {
            const removedKodes = [];
            if (saveMode === 'replace_all') {
                const nextSet = new Set(rows.map(x => x.kode.toUpperCase()));
                masterKodeRosterState.forEach(old => {
                    if (old.kode && !nextSet.has(old.kode.toUpperCase())) removedKodes.push(old.kode.toUpperCase());
                });
                let nid = 1;
                const dedup = new Map();
                rows.forEach(item => dedup.set(item.kode.toUpperCase(), item));
                masterKodeRosterState = Array.from(dedup.values()).map(item => ({
                    id: nid++,
                    kode: item.kode,
                    artiSistem: item.artiSistem,
                    unitTarget: item.unitTarget || '',
                    keterangan: item.keterangan
                }));
                added = masterKodeRosterState.length;
            } else {
                rows.forEach(item => {
                    const existing = masterKodeRosterState.find(k => String(k.kode || '').trim().toUpperCase() === item.kode);
                    if (existing) {
                        if (saveMode === 'append') {
                            skipped++;
                        } else {
                            existing.artiSistem = item.artiSistem;
                            existing.unitTarget = item.unitTarget || '';
                            existing.keterangan = item.keterangan;
                            updated++;
                        }
                    } else {
                        masterKodeRosterState.push({
                            id: nextIdFor(masterKodeRosterState),
                            kode: item.kode,
                            artiSistem: item.artiSistem,
                            unitTarget: item.unitTarget || '',
                            keterangan: item.keterangan
                        });
                        added++;
                    }
                });
            }

            if (removedKodes.length && typeof deleteMasterKodeRosterFromSupabase === 'function') {
                await deleteMasterKodeRosterFromSupabase(removedKodes).catch(() => { });
            }
            if (typeof pushMasterKodeRosterToSupabase === 'function') {
                const ok = await pushMasterKodeRosterToSupabase(masterKodeRosterState);
                if (ok === null && typeof isSupabaseConfigured === 'function' && isSupabaseConfigured()) {
                    alert('Peringatan: Data Master Kode Roster gagal tersimpan ke Supabase. Periksa koneksi internet Anda lalu coba upload ulang.');
                }
            }
            showToast(formatUploadResultToast('Master Kode Roster', { added, updated, skipped }, saveMode), 'success');
        } else if (type === 'kode-spi') {
            const spiItemKey = (s) => {
                const iso = typeof normalizeMasterSpiDateIso === 'function' ? normalizeMasterSpiDateIso(s?.tanggal) : '';
                return iso || `${Number(s?.tahun)}-${Number(s?.bulan)}`;
            };
            const removedPeriods = [];
            if (saveMode === 'replace_all') {
                const nextSet = new Set(rows.map(x => spiItemKey(x)));
                masterKodeSpiState.forEach(old => {
                    const pk = spiItemKey(old);
                    if (!nextSet.has(pk)) removedPeriods.push({ tanggal: old.tanggal || '', tahun: Number(old.tahun), bulan: Number(old.bulan) });
                });
                const dedup = new Map();
                rows.forEach(item => dedup.set(spiItemKey(item), item));
                let nid = 1;
                masterKodeSpiState = Array.from(dedup.values()).map(item => ({
                    id: typeof makeMasterSpiDailyId === 'function' ? makeMasterSpiDailyId(item.tanggal, nid++) : nid++,
                    tanggal: item.tanggal || '',
                    tahun: item.tahun,
                    bulan: item.bulan,
                    kodePengawas: item.kodePengawas,
                    kodeOperator: item.kodeOperator,
                    keterangan: item.keterangan
                }));
                added = masterKodeSpiState.length;
            } else {
                rows.forEach(item => {
                    const itemKey = spiItemKey(item);
                    const existing = masterKodeSpiState.find(s => spiItemKey(s) === itemKey);
                    if (existing) {
                        if (saveMode === 'append') {
                            skipped++;
                        } else {
                            existing.tanggal = item.tanggal || existing.tanggal || '';
                            existing.tahun = item.tahun;
                            existing.bulan = item.bulan;
                            existing.kodePengawas = item.kodePengawas;
                            existing.kodeOperator = item.kodeOperator;
                            existing.keterangan = item.keterangan;
                            updated++;
                        }
                    } else {
                        masterKodeSpiState.push({
                            id: typeof makeMasterSpiDailyId === 'function' ? makeMasterSpiDailyId(item.tanggal, nextIdFor(masterKodeSpiState)) : nextIdFor(masterKodeSpiState),
                            tanggal: item.tanggal || '',
                            tahun: item.tahun,
                            bulan: item.bulan,
                            kodePengawas: item.kodePengawas,
                            kodeOperator: item.kodeOperator,
                            keterangan: item.keterangan
                        });
                        added++;
                    }
                });
            }

            if (removedPeriods.length && typeof deleteMasterKodeSpiFromSupabase === 'function') {
                await deleteMasterKodeSpiFromSupabase(removedPeriods).catch(() => { });
            }
            if (typeof pushMasterKodeSpiToSupabase === 'function') {
                const ok = await pushMasterKodeSpiToSupabase(masterKodeSpiState);
                if (ok === null && typeof isSupabaseConfigured === 'function' && isSupabaseConfigured()) {
                    alert('Peringatan: Data Master Kode SPI gagal tersimpan ke Supabase. Periksa koneksi internet Anda lalu coba upload ulang.');
                }
            }
            showToast(formatUploadResultToast('Master Kode SPI', { added, updated, skipped }, saveMode), 'success');
        }

        if (typeof finishUploadProgressVisual === 'function') {
            await finishUploadProgressVisual('Master Data berhasil tersimpan!');
        }
        resetMasterItemExcelState();
        closeMasterItemModal();
        syncAllMasterConnections(false);
    };

    if (typeof runWithUploadButtonLoading === 'function') {
        await runWithUploadButtonLoading('btn-import-master-excel', task, 'Menyimpan ke Supabase...');
    } else {
        await task();
    }
}

function confirmDeleteMasterItem(type, id) {
    const labelMap = {
        jabatan: () => masterJabatanState.find(j => Number(j.id) === Number(id))?.nama,
        perusahaan: () => masterPerusahaanState.find(p => Number(p.id) === Number(id))?.kode,
        unit: () => komisioningState.find(u => Number(u.id) === Number(id))?.no_unit,
        'kode-roster': () => masterKodeRosterState.find(k => Number(k.id) === Number(id))?.kode,
        'kode-spi': () => {
            const s = masterKodeSpiState.find(x => Number(x.id) === Number(id));
            return s ? `Kode SPI ${formatMasterSpiDateLabel(s)} (${s.kodePengawas}/${s.kodeOperator})` : null;
        },
        'tgl-merah': () => {
            const t = (Array.isArray(masterTglMerahState) ? masterTglMerahState : []).find(x => Number(x.id) === Number(id));
            if (!t) return null;
            const autoLabel = getAutoNationalHolidayLabel(t.tanggal);
            const dateStr = typeof formatDateID === 'function' ? formatDateID(t.tanggal) : t.tanggal;
            return autoLabel ? `Tgl Merah ${dateStr} (${autoLabel})` : `Tgl Merah ${dateStr}`;
        }
    };
    const targetLabel = labelMap[type]?.() || `#${id}`;
    openConfirmDeleteModal({
        title: 'Hapus Item Master Data?',
        message: `Apakah Anda yakin ingin menghapus <strong>${escapeHtml(targetLabel)}</strong> dari Master Data? Perubahan akan tersinkron ke tabel & filter terkait.`,
        confirmText: 'Ya, Hapus',
        onConfirm: () => {
            if (type === 'jabatan') {
                const delObj = masterJabatanState.find(j => Number(j.id) === Number(id));
                const delNama = delObj?.nama;
                if (delObj && typeof pushItemsToRecycleBin === 'function') pushItemsToRecycleBin('master_jabatan', [delObj]);
                masterJabatanState = masterJabatanState.filter(j => Number(j.id) !== Number(id));
                if (delNama && typeof deleteMasterJabatanFromSupabase === 'function') deleteMasterJabatanFromSupabase([delNama]);
            }
            if (type === 'perusahaan') {
                const delObj = masterPerusahaanState.find(p => Number(p.id) === Number(id));
                const delKode = delObj?.kode;
                if (delObj && typeof pushItemsToRecycleBin === 'function') pushItemsToRecycleBin('master_perusahaan', [delObj]);
                masterPerusahaanState = masterPerusahaanState.filter(p => Number(p.id) !== Number(id));
                if (delKode && typeof deleteMasterPerusahaanFromSupabase === 'function') deleteMasterPerusahaanFromSupabase([delKode]);
            }
            if (type === 'unit') {
                const delObj = komisioningState.find(u => Number(u.id) === Number(id));
                const delUnit = delObj?.no_unit;
                if (delObj && typeof pushItemsToRecycleBin === 'function') pushItemsToRecycleBin('komisioning', [delObj]);
                komisioningState = komisioningState.filter(u => Number(u.id) !== Number(id));
                if (delUnit && typeof deleteKomisioningRowsFromSupabase === 'function') deleteKomisioningRowsFromSupabase([delUnit]);
            }
            if (type === 'kode-roster') {
                const delObj = masterKodeRosterState.find(k => Number(k.id) === Number(id));
                const delKode = delObj?.kode;
                if (delObj && typeof pushItemsToRecycleBin === 'function') pushItemsToRecycleBin('master_kode_roster', [delObj]);
                masterKodeRosterState = masterKodeRosterState.filter(k => Number(k.id) !== Number(id));
                if (delKode && typeof deleteMasterKodeRosterFromSupabase === 'function') {
                    deleteMasterKodeRosterFromSupabase([delKode]);
                }
            }
            if (type === 'kode-spi') {
                const delSpi = masterKodeSpiState.find(s => Number(s.id) === Number(id));
                if (delSpi && typeof pushItemsToRecycleBin === 'function') pushItemsToRecycleBin('master_kode_spi', [delSpi]);
                masterKodeSpiState = masterKodeSpiState.filter(s => Number(s.id) !== Number(id));
                if (delSpi && typeof deleteMasterKodeSpiFromSupabase === 'function') {
                    deleteMasterKodeSpiFromSupabase([delSpi]);
                }
            }
            if (type === 'tgl-merah') {
                const delTgl = (Array.isArray(masterTglMerahState) ? masterTglMerahState : []).find(x => Number(x.id) === Number(id));
                if (delTgl && typeof pushItemsToRecycleBin === 'function') pushItemsToRecycleBin('master_tgl_merah', [delTgl]);
                masterTglMerahState = (Array.isArray(masterTglMerahState) ? masterTglMerahState : []).filter(x => Number(x.id) !== Number(id));
                if (typeof saveMasterTglMerahLocal === 'function') saveMasterTglMerahLocal();
                if (delTgl?.tanggal && typeof deleteMasterTglMerahFromSupabase === 'function') {
                    deleteMasterTglMerahFromSupabase([delTgl.tanggal]);
                }
            }
            syncAllMasterConnections(false);
            showToast(`Item Master Data "${targetLabel}" dihapus.`, 'info');
        }
    });
}

/* =====================================================================
 * 10. INISIALISASI APLIKASI SAAT HALAMAN SELESAI DIMUAT
 * ===================================================================== */
document.addEventListener('DOMContentLoaded', () => {
    // Tampilkan tanggal hari ini pada pill header
    const datePillSpan = document.querySelector('#current-date-pill span');
    if (datePillSpan) {
        const daysID = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
        const now = new Date();
        datePillSpan.textContent = `${daysID[now.getDay()]}, ${formatDateID(getTodayISO())}`;
    }

    // Sinkronkan default bulan/tahun filter dengan tanggal sekarang
    const now = new Date();
    const currMonth = String(now.getMonth());
    const currYear = String(now.getFullYear());
    ['atr-monitoring-month', 'atr-weekly-month', 'atr-upload-month', 'absensi-monthly-month', 'ua-weekly-month', 'ua-mtd-month', 'hmua-upload-month', 'rental-filter-month', 'crane-filter-month', 'roster-filter-month', 'roster-personal-month'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = currMonth;
    });
    ['atr-monitoring-year', 'atr-weekly-year', 'atr-monthly-year', 'atr-upload-year', 'absensi-monthly-year', 'ua-weekly-year', 'ua-mtd-year', 'hmua-upload-year', 'rental-filter-year', 'crane-filter-year', 'roster-filter-year', 'roster-personal-year'].forEach(id => {
        const el = document.getElementById(id);
        if (el && Array.from(el.options).some(o => o.value === currYear)) el.value = currYear;
    });
    const dailyDateInput = document.getElementById('roster-daily-date');
    if (dailyDateInput && !dailyDateInput.value) dailyDateInput.value = getTodayISO();

    // Inisialisasi dropdown week kalender & grafik
    populateKpiWeekFilters();
    populateAtrMonitoringPeriodOptions();
    populateAtrUploadWeekOptions();
    populateHmUaUploadWeekOptions();
    toggleHmUaUploadTargetFields();
    initCharts();

    // Muat cache lokal instan (0 query); sinkronisasi Supabase & Realtime dijalankan setelah sesi login aktif
    if (typeof hydrateStateFromLocalCache === 'function') {
        hydrateStateFromLocalCache();
    }
    syncMasterDropdownOptions();
    renderRosterLegend();
    setActiveUserProfile(activeUserProfileKey, false);
    renderManpowerTable();
    renderKomisioningTable();
    renderRentalBibTable();
    renderBigCraneTimeframeTable();
    if (typeof initOperasionalSeState === 'function') initOperasionalSeState();
    if (typeof initUniversalTablePagination === 'function') initUniversalTablePagination();
    if (typeof initUniversalTableBulkSelect === 'function') initUniversalTableBulkSelect();
    renderRosterTable();
    if (typeof initRosterSubViews === 'function') initRosterSubViews();
    renderMasterDataSection();
    renderInformasiSection();

    // Tutup semua dropdown sidebar saat pertama kali masuk halaman Beranda utama
    SIDEBAR_DROPDOWN_KEYS.forEach(key => setSidebarDropdown(key, false));
});

/* =====================================================================
 * RIWAYAT PERUBAHAN ROSTER (LOG BARIS, UNIT, LOKASI, TUKAR NAMA, JADWAL)
 * ===================================================================== */
const PANTAU_ROSTER_CHANGE_LOG_LS_KEY = 'pantau_se_roster_change_logs_v1';
const PANTAU_ROSTER_CHANGE_LOG_MAX = 200;
let _rosterChangeLogCache = null;
let _rosterChangeLogFilterType = 'all';
let _rosterChangeLogCloudMissing = false;

function loadRosterChangeLogsLocal() {
    if (Array.isArray(_rosterChangeLogCache)) return _rosterChangeLogCache;
    try {
        const raw = localStorage.getItem(PANTAU_ROSTER_CHANGE_LOG_LS_KEY);
        const parsed = raw ? JSON.parse(raw) : [];
        _rosterChangeLogCache = Array.isArray(parsed) ? parsed.slice(0, PANTAU_ROSTER_CHANGE_LOG_MAX) : [];
    } catch (_) {
        _rosterChangeLogCache = [];
    }
    return _rosterChangeLogCache;
}

function saveRosterChangeLogsLocal(list = null) {
    const arr = Array.isArray(list) ? list : loadRosterChangeLogsLocal();
    const sorted = arr
        .filter(it => it && it.id)
        .sort((a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime())
        .slice(0, PANTAU_ROSTER_CHANGE_LOG_MAX);
    _rosterChangeLogCache = sorted;
    try {
        localStorage.setItem(PANTAU_ROSTER_CHANGE_LOG_LS_KEY, JSON.stringify(sorted));
    } catch (_) { /* ignore quota */ }
    return sorted;
}

function resolveRosterChangeLogActor() {
    const profile = (typeof getActiveUserProfile === 'function') ? getActiveUserProfile() : null;
    const actor = (typeof getCurrentRosterActor === 'function') ? getCurrentRosterActor() : null;
    const nama = String(actor?.nama || profile?.nama || 'Admin').trim() || 'Admin';
    const nrp = String(actor?.nrp || profile?.nrp || '').trim();
    const role = String(profile?.jabatan || profile?.role || (actor?.isAdmin ? 'Admin' : 'PIC Roster')).trim();
    return { nama, nrp, role };
}

function recordRosterChangeLog({ actionType = 'cells', targetNrp = '', targetNama = '', summary = '', details = {} } = {}) {
    if (!summary) return null;
    const actor = resolveRosterChangeLogActor();
    const { ymKey } = (typeof getRosterActiveMonthYear === 'function') ? getRosterActiveMonthYear() : { ymKey: '' };
    const entry = {
        id: `rcl_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        created_at: new Date().toISOString(),
        scope_key: String(typeof activeRosterSubMenu !== 'undefined' ? activeRosterSubMenu : 'all') || 'all',
        ym_key: String(ymKey || ''),
        action_type: String(actionType || 'cells'),
        target_nrp: String(targetNrp || ''),
        target_nama: String(targetNama || ''),
        summary: String(summary || ''),
        details: details && typeof details === 'object' ? details : {},
        changed_by_nrp: actor.nrp,
        changed_by_nama: actor.nama,
        changed_by_role: actor.role
    };

    const existing = loadRosterChangeLogsLocal().filter(x => x && x.id !== entry.id);
    saveRosterChangeLogsLocal([entry, ...existing]);

    if (typeof pushRosterChangeLogToSupabase === 'function') {
        pushRosterChangeLogToSupabase(entry).then((ok) => {
            if (ok) _rosterChangeLogCloudMissing = false;
        }).catch(() => { /* ignore */ });
    }
    return entry;
}

function formatRosterChangeLogTimestamp(isoStr) {
    const dt = new Date(isoStr || '');
    if (Number.isNaN(dt.getTime())) return '-';
    try {
        const dateStr = dt.toLocaleDateString('id-ID', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
            timeZone: 'Asia/Makassar'
        });
        const timeStr = dt.toLocaleTimeString('id-ID', {
            hour: '2-digit',
            minute: '2-digit',
            hour12: false,
            timeZone: 'Asia/Makassar'
        }).replace('.', ':');
        return `${dateStr} Â· ${timeStr} WITA`;
    } catch (_) {
        return dt.toISOString().slice(0, 16).replace('T', ' ');
    }
}

function getRosterChangeLogMeta(actionType) {
    const t = String(actionType || '').toLowerCase();
    if (t === 'swap_person') return { label: 'Tukar Nama', badgeCls: 'bg-indigo-50 text-indigo-700 border-indigo-200', icon: 'fa-right-left' };
    if (t === 'replace_person') return { label: 'Ganti Nama', badgeCls: 'bg-sky-50 text-sky-700 border-sky-200', icon: 'fa-user-pen' };
    if (t === 'nrp') return { label: 'Ubah NRP', badgeCls: 'bg-cyan-50 text-cyan-700 border-cyan-200', icon: 'fa-id-card' };
    if (t === 'unit') return { label: 'Unit', badgeCls: 'bg-teal-50 text-teal-700 border-teal-200', icon: 'fa-truck-pickup' };
    if (t === 'lokasi') return { label: 'Lokasi', badgeCls: 'bg-emerald-50 text-emerald-700 border-emerald-200', icon: 'fa-location-dot' };
    if (t === 'off') return { label: 'Hari OFF', badgeCls: 'bg-red-50 text-red-700 border-red-200', icon: 'fa-calendar-xmark' };
    if (t === 'undo') return { label: 'Undo', badgeCls: 'bg-amber-50 text-amber-800 border-amber-200', icon: 'fa-rotate-left' };
    if (t === 'redo') return { label: 'Redo', badgeCls: 'bg-amber-50 text-amber-800 border-amber-200', icon: 'fa-rotate-right' };
    return { label: 'Jadwal', badgeCls: 'bg-slate-100 text-slate-700 border-slate-200', icon: 'fa-calendar-days' };
}

function ensureRosterChangeLogModalDom() {
    let modal = document.getElementById('modal-roster-change-log');
    if (modal) return modal;

    modal = document.createElement('div');
    modal.id = 'modal-roster-change-log';
    modal.className = 'fixed inset-0 z-[110] hidden items-center justify-center p-3 sm:p-4 bg-gray-900/60 backdrop-blur-xs';
    modal.addEventListener('click', (e) => {
        if (e.target === modal) closeRosterChangeLogModal();
    });

    modal.innerHTML = `
        <div role="dialog" aria-modal="true" class="bg-white rounded-2xl shadow-2xl border border-gray-200 w-full max-w-2xl max-h-[86vh] flex flex-col overflow-hidden">
            <div class="px-4 py-3.5 border-b border-gray-100 flex items-center justify-between gap-3 shrink-0">
                <div class="flex items-center gap-2.5 min-w-0">
                    <div class="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                        <i class="fa-solid fa-clock-rotate-left text-sm"></i>
                    </div>
                    <div class="min-w-0">
                        <h3 class="text-sm font-bold text-gray-800 truncate">Riwayat Perubahan Roster</h3>
                        <p class="text-[11px] text-gray-500 truncate">Perubahan terakhir pada NRP, Nama, Unit, Lokasi, OFF &amp; Jadwal beserta pengubahnya</p>
                    </div>
                </div>
                <div class="flex items-center gap-1.5 shrink-0">
                    <button type="button" onclick="refreshRosterChangeLogModal(true)" title="Muat ulang dari Supabase"
                        class="w-8 h-8 rounded-xl border border-gray-200 bg-white hover:bg-indigo-50 text-indigo-600 flex items-center justify-center transition-colors cursor-pointer">
                        <i id="roster-log-refresh-icon" class="fa-solid fa-arrows-rotate text-xs"></i>
                    </button>
                    <button type="button" onclick="closeRosterChangeLogModal()" title="Tutup"
                        class="w-8 h-8 rounded-xl border border-gray-200 bg-white hover:bg-gray-100 text-gray-500 flex items-center justify-center transition-colors cursor-pointer">
                        <i class="fa-solid fa-xmark text-xs"></i>
                    </button>
                </div>
            </div>

            <div class="px-4 py-2.5 border-b border-gray-100 bg-gray-50/70 space-y-2 shrink-0">
                <div class="flex flex-wrap items-center gap-1.5" id="roster-log-filter-bar">
                    <button type="button" data-log-filter="all" onclick="setRosterChangeLogFilter('all')" class="px-2.5 py-1 rounded-full text-[10px] font-semibold bg-indigo-600 text-white cursor-pointer">Semua</button>
                    <button type="button" data-log-filter="person" onclick="setRosterChangeLogFilter('person')" class="px-2.5 py-1 rounded-full text-[10px] font-semibold bg-white border border-gray-200 text-gray-600 cursor-pointer">Nama / NRP</button>
                    <button type="button" data-log-filter="unit" onclick="setRosterChangeLogFilter('unit')" class="px-2.5 py-1 rounded-full text-[10px] font-semibold bg-white border border-gray-200 text-gray-600 cursor-pointer">Unit</button>
                    <button type="button" data-log-filter="lokasi" onclick="setRosterChangeLogFilter('lokasi')" class="px-2.5 py-1 rounded-full text-[10px] font-semibold bg-white border border-gray-200 text-gray-600 cursor-pointer">Lokasi</button>
                    <button type="button" data-log-filter="cells" onclick="setRosterChangeLogFilter('cells')" class="px-2.5 py-1 rounded-full text-[10px] font-semibold bg-white border border-gray-200 text-gray-600 cursor-pointer">Jadwal</button>
                    <button type="button" data-log-filter="off" onclick="setRosterChangeLogFilter('off')" class="px-2.5 py-1 rounded-full text-[10px] font-semibold bg-white border border-gray-200 text-gray-600 cursor-pointer">Hari OFF</button>
                    <button type="button" data-log-filter="undo" onclick="setRosterChangeLogFilter('undo')" class="px-2.5 py-1 rounded-full text-[10px] font-semibold bg-white border border-gray-200 text-gray-600 cursor-pointer">Undo / Redo</button>
                </div>
                <div class="relative">
                    <i class="fa-solid fa-magnifying-glass absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-[11px]"></i>
                    <input type="text" id="roster-log-search" oninput="renderRosterChangeLogModalList()"
                        placeholder="Cari nama karyawan, NRP, pengubah, unit, atau rincian perubahan..."
                        class="w-full pl-8 pr-3 py-1.5 rounded-xl border border-gray-200 bg-white text-xs text-gray-800 focus:outline-none focus:ring-2 focus:ring-indigo-500">
                </div>
                <div id="roster-log-cloud-notice" class="hidden px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-[10.5px] text-amber-800 flex items-start gap-2">
                    <i class="fa-solid fa-circle-info mt-0.5 shrink-0"></i>
                    <span>Tabel <code>roster_change_logs</code> belum tersedia di Supabase Â· log sementara hanya tersimpan di perangkat ini. Jalankan file <code>supabase/setup_roster_change_logs.sql</code> agar sinkron lintas admin.</span>
                </div>
            </div>

            <div id="roster-log-list-host" class="flex-1 min-h-0 overflow-y-auto p-3 sm:p-4 space-y-2.5"></div>
        </div>
    `;

    document.body.appendChild(modal);
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && !modal.classList.contains('hidden')) {
            closeRosterChangeLogModal();
        }
    });
    return modal;
}

function setRosterChangeLogFilter(filterKey) {
    _rosterChangeLogFilterType = String(filterKey || 'all');
    const bar = document.getElementById('roster-log-filter-bar');
    if (bar) {
        bar.querySelectorAll('button[data-log-filter]').forEach(btn => {
            const active = btn.dataset.logFilter === _rosterChangeLogFilterType;
            btn.className = active
                ? 'px-2.5 py-1 rounded-full text-[10px] font-semibold bg-indigo-600 text-white cursor-pointer'
                : 'px-2.5 py-1 rounded-full text-[10px] font-semibold bg-white border border-gray-200 text-gray-600 hover:bg-gray-100 cursor-pointer';
        });
    }
    renderRosterChangeLogModalList();
}

function renderRosterChangeLogModalList() {
    const host = document.getElementById('roster-log-list-host');
    const notice = document.getElementById('roster-log-cloud-notice');
    if (!host) return;
    if (notice) notice.classList.toggle('hidden', !_rosterChangeLogCloudMissing);

    const q = String(document.getElementById('roster-log-search')?.value || '').trim().toLowerCase();
    const list = loadRosterChangeLogsLocal();
    const filtered = list.filter(it => {
        const type = String(it.action_type || '').toLowerCase();
        if (_rosterChangeLogFilterType !== 'all') {
            if (_rosterChangeLogFilterType === 'person' && type !== 'swap_person' && type !== 'replace_person' && type !== 'nrp') return false;
            else if (_rosterChangeLogFilterType === 'undo' && type !== 'undo' && type !== 'redo') return false;
            else if (_rosterChangeLogFilterType !== 'person' && _rosterChangeLogFilterType !== 'undo' && type !== _rosterChangeLogFilterType) return false;
        }
        if (!q) return true;
        const samplesText = Array.isArray(it.details?.samples) ? it.details.samples.join(' ') : '';
        const hay = `${it.summary || ''} ${it.target_nama || ''} ${it.target_nrp || ''} ${it.changed_by_nama || ''} ${it.changed_by_nrp || ''} ${samplesText}`.toLowerCase();
        return hay.includes(q);
    });

    if (!filtered.length) {
        host.innerHTML = `
            <div class="py-12 text-center space-y-2">
                <div class="w-11 h-11 rounded-2xl bg-gray-100 text-gray-400 flex items-center justify-center mx-auto">
                    <i class="fa-solid fa-clock-rotate-left text-base"></i>
                </div>
                <p class="text-xs font-semibold text-gray-500">Belum ada catatan perubahan roster yang cocok.</p>
                <p class="text-[10.5px] text-gray-400">Setiap ubahan Nama, Unit, Lokasi, OFF, Jadwal, atau Undo akan langsung tercatat di sini.</p>
            </div>
        `;
        return;
    }

    host.innerHTML = filtered.map(it => {
        const meta = getRosterChangeLogMeta(it.action_type);
        const samples = Array.isArray(it.details?.samples) ? it.details.samples : [];
        const samplesHtml = samples.length > 1
            ? `<div class="mt-1.5 pl-2.5 border-l-2 border-indigo-200 space-y-0.5 text-[10.5px] text-gray-500">${samples.map(s => `<div>${escapeHtml(s)}</div>`).join('')}${(Number(it.details?.count || 0) > samples.length) ? `<div class="italic text-gray-400">+${Number(it.details.count) - samples.length} perubahan lainnya</div>` : ''}</div>`
            : '';
        const actorMeta = it.changed_by_nrp
            ? `${escapeHtml(it.changed_by_nama || 'Admin')} (${escapeHtml(it.changed_by_nrp)})`
            : escapeHtml(it.changed_by_nama || 'Admin');

        return `
            <div class="rounded-xl border border-gray-200 bg-white p-3 shadow-2xs space-y-1.5">
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[9.5px] font-bold ${meta.badgeCls}">
                        <i class="fa-solid ${meta.icon} text-[9px]"></i>
                        <span>${escapeHtml(meta.label)}</span>
                    </span>
                    <span class="text-[10px] font-mono text-gray-400">${escapeHtml(formatRosterChangeLogTimestamp(it.created_at))}</span>
                </div>
                <p class="text-xs font-semibold text-gray-800 leading-relaxed">${escapeHtml(it.summary || '-')}</p>
                ${samplesHtml}
                <div class="pt-1 border-t border-gray-100 flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-gray-500">
                    <span><i class="fa-solid fa-user-pen text-indigo-500 mr-1"></i>Diubah oleh: <strong class="text-gray-700">${actorMeta}</strong></span>
                    ${it.ym_key ? `<span class="font-mono text-[9.5px] text-gray-400">Periode ${escapeHtml(typeof formatRosterChangeLogYmLabel === 'function' ? formatRosterChangeLogYmLabel(it.ym_key) : it.ym_key)}</span>` : ''}
                </div>
            </div>
        `;
    }).join('');
}

function formatRosterChangeLogYmLabel(ymKey) {
    const raw = String(ymKey || '').trim();
    const m = raw.match(/^(\d{4})-(\d{2})$/);
    if (!m) return raw;
    const idx = parseInt(m[2], 10) - 1;
    const mon = (typeof MONTH_NAMES_ID !== 'undefined' && MONTH_NAMES_ID[idx]) ? MONTH_NAMES_ID[idx] : m[2];
    return `${mon} ${m[1]}`.trim();
}

async function refreshRosterChangeLogModal(showSpin = false) {
    const icon = document.getElementById('roster-log-refresh-icon');
    if (showSpin && icon) icon.classList.add('fa-spin');
    try {
        if (typeof pullRosterChangeLogsFromSupabase === 'function') {
            const res = await pullRosterChangeLogsFromSupabase(150, Boolean(showSpin));
            _rosterChangeLogCloudMissing = Boolean(res?.missingTable);
            if (res?.ok && Array.isArray(res.rows)) {
                const map = new Map();
                loadRosterChangeLogsLocal().forEach(it => { if (it?.id) map.set(it.id, it); });
                res.rows.forEach(it => { if (it?.id) map.set(it.id, it); });
                saveRosterChangeLogsLocal(Array.from(map.values()));
            }
        }
    } finally {
        if (icon) icon.classList.remove('fa-spin');
        renderRosterChangeLogModalList();
    }
}

function openRosterChangeLogModal() {
    const modal = ensureRosterChangeLogModalDom();
    modal.classList.remove('hidden');
    modal.classList.add('flex');
    renderRosterChangeLogModalList();
    refreshRosterChangeLogModal(false);
}

function closeRosterChangeLogModal() {
    const modal = document.getElementById('modal-roster-change-log');
    if (modal) {
        modal.classList.add('hidden');
        modal.classList.remove('flex');
    }
}

window.openRosterChangeLogModal = openRosterChangeLogModal;
window.closeRosterChangeLogModal = closeRosterChangeLogModal;
window.refreshRosterChangeLogModal = refreshRosterChangeLogModal;
window.setRosterChangeLogFilter = setRosterChangeLogFilter;
window.handleRosterNamaDirectFocus = handleRosterNamaDirectFocus;
window.handleRosterNamaDirectInput = handleRosterNamaDirectInput;
window.handleRosterNamaDirectKeydown = handleRosterNamaDirectKeydown;
window.commitRosterNamaDirectInput = commitRosterNamaDirectInput;
