/* =====================================================================
 * PANTAU SE — DASHBOARD KPI SE (LIFTING, LT/WT, UA HM WEEKLY, ATR)
 *             & MONITORING KPI PENGAWAS / GL (GLOSSY + AKSEN MERAH)
 * Terhubung realtime ke:
 *   - opsLiftingState, opsLtWtState (Operasional SE)
 *   - komisioningState, hmUaRecordsState, uaWeeklyUploadState, uaMtdUploadState
 *   - manpowerState, atrWeeklyState, atrMonthlyState, kpiPengawasState
 * ===================================================================== */

let activeKpiSeTab = 'lifting';
const kpiSeChartInstances = {};
const PANTAU_GL_PHOTOS_LS_KEY = 'pantau_se_gl_photos_v1';
const PANTAU_GL_BOARD_LS_KEY = 'pantau_se_kpi_gl_board_v1';
const PANTAU_GL_PHOTO_POS_LS_KEY = 'pantau_se_kpi_gl_photo_pos_v1';
let _pendingKpiGlPhotoMpKey = '';
let kpiPengawasBoardState = null;
let kpiGlReorderMode = false;
let _kpiGlDraggingKey = '';
let _kpiGlUploadingPhotoKey = '';
let _kpiGlOrderPushTimer = null;
let _kpiGlCardPointerDrag = null;
let _kpiGlPhotoPressState = null;
let _kpiGlPhotoSuppressClickUntil = 0;

/* ---------------------------------------------------------------------
 * 1. HELPER PARSING & FORMATTING (DURASI, JAM, TANGGAL, WARNA)
 * --------------------------------------------------------------------- */

function kpiGetOpsLiftingRows() {
    if (typeof initOperasionalSeState === 'function') initOperasionalSeState();
    if (typeof opsLiftingState !== 'undefined' && Array.isArray(opsLiftingState)) {
        window.opsLiftingState = opsLiftingState;
        return opsLiftingState;
    }
    return Array.isArray(window.opsLiftingState) ? window.opsLiftingState : [];
}

function kpiGetOpsLtWtRows() {
    if (typeof initOperasionalSeState === 'function') initOperasionalSeState();
    const raw = (typeof opsLtWtState !== 'undefined' && Array.isArray(opsLtWtState))
        ? opsLtWtState
        : (Array.isArray(window.opsLtWtState) ? window.opsLtWtState : []);
    const clean = typeof dedupOpsLtWtRows === 'function' ? dedupOpsLtWtRows(raw) : raw;
    if (typeof opsLtWtState !== 'undefined') opsLtWtState = clean;
    window.opsLtWtState = clean;
    return clean;
}

function kpiGetSelectedWeekContext() {
    const allWeeks = typeof getAvailableCalendarWeeks === 'function' ? getAvailableCalendarWeeks() : [];
    const currInfo = typeof getCurrentCalendarWeekInfo === 'function' ? getCurrentCalendarWeekInfo() : null;
    const weekSel = document.getElementById('filter-kpi-se-week');
    if (weekSel && weekSel.options.length === 0 && typeof populateKpiWeekFilters === 'function') {
        populateKpiWeekFilters();
    }
    const weekKey = weekSel?.value || '';
    let idx = allWeeks.findIndex(w => w.key === weekKey);
    if (idx < 0) idx = allWeeks.length >= 2 ? (allWeeks.length - 2) : (allWeeks.length - 1);
    const selectedWeek = allWeeks[idx] || currInfo || {
        key: '',
        weekNum: 1,
        label: 'Week 1',
        shortRange: '',
        year: new Date().getFullYear(),
        months: [new Date().getMonth()],
        startDate: new Date(),
        endDate: new Date()
    };
    const prevWeek = (idx > 0 && allWeeks[idx - 1]) ? allWeeks[idx - 1] : null;
    return { allWeeks, idx, selectedWeek, prevWeek };
}

function kpiFormatDateObjToIso(d) {
    if (!(d instanceof Date) || isNaN(d.getTime())) return '';
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function kpiParseDateIso(raw) {
    if (raw === null || raw === undefined || raw === '') return '';
    if (raw instanceof Date) return kpiFormatDateObjToIso(raw);

    // Excel serial date
    if (typeof raw === 'number' && raw > 25000 && raw < 80000) {
        const dt = new Date(Math.round((Math.floor(raw) - 25569) * 86400 * 1000));
        if (!isNaN(dt.getTime())) {
            return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
        }
    }

    const s = String(raw).trim();
    if (!s || s === '-') return '';

    // 1. YYYY-MM-DD atau YYYY/MM/DD (dengan atau tanpa jam)
    const iso = s.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
    if (iso) {
        const y = Number(iso[1]);
        const m = Number(iso[2]);
        const d = Number(iso[3]);
        if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
            return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        }
    }

    // 2. DD/MM/YYYY atau DD-MM-YYYY (juga tangani MM/DD/YYYY bila angka kedua > 12)
    const dmy = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})/);
    if (dmy) {
        let p1 = Number(dmy[1]);
        let p2 = Number(dmy[2]);
        let y = Number(dmy[3]);
        if (y < 100) y += 2000;
        let d = p1;
        let m = p2;
        if (p2 > 12 && p1 <= 12) {
            m = p1;
            d = p2;
        }
        if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
            return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        }
    }

    // 3. Format teks bulan Indonesia & Inggris (mis. "28 Nov 2026", "28 Des 2026", "28-Mei-26")
    const monthNames = {
        jan: 1, januari: 1, january: 1,
        feb: 2, februari: 2, february: 2,
        mar: 3, maret: 3, march: 3,
        apr: 4, april: 4,
        mei: 5, may: 5,
        jun: 6, juni: 6, june: 6,
        jul: 7, juli: 7, july: 7,
        agu: 8, agt: 8, agustus: 8, aug: 8, august: 8,
        sep: 9, sept: 9, september: 9,
        okt: 10, oktober: 10, oct: 10, october: 10,
        nov: 11, nop: 11, november: 11,
        des: 12, desember: 12, dec: 12, december: 12
    };
    const named = s.match(/^(\d{1,2})[\s\-\/]+([a-zA-Z]+)[\s\-\/,]+(\d{2,4})/);
    if (named) {
        const d = Number(named[1]);
        const m = monthNames[named[2].toLowerCase()];
        let y = Number(named[3]);
        if (y < 100) y += 2000;
        if (m && d >= 1 && d <= 31) {
            return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        }
    }

    // 4. Fallback parseLooseDateIsoForKpi -> konversi Date menjadi string YYYY-MM-DD
    if (typeof parseLooseDateIsoForKpi === 'function') {
        const res = parseLooseDateIsoForKpi(s);
        if (res instanceof Date) return kpiFormatDateObjToIso(res);
        if (typeof res === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(res)) return res;
    }

    return '';
}

function kpiGetLiftingRowDateIso(r) {
    if (!r) return '';
    return kpiParseDateIso(r.tglPelaksanaan) || kpiParseDateIso(r.timestamp);
}

function kpiGetLtWtRowDateIso(r) {
    if (!r) return '';
    // Prioritaskan tanggal operasional (plan) agar shift malam awal (mis. Tgl Action 21 Nov utk Plan 22 Nov)
    // tetap masuk minggu operasional yang benar. Jika plan berupa teks non-tanggal, fallback ke tglAction -> timestamp.
    return kpiParseDateIso(r.plan) || kpiParseDateIso(r.tglAction) || kpiParseDateIso(r.timestamp);
}

function kpiToDateObj(dateVal) {
    if (!dateVal) return null;
    if (dateVal instanceof Date) return isNaN(dateVal.getTime()) ? null : dateVal;
    const iso = kpiParseDateIso(dateVal);
    if (!iso) return null;
    const d = new Date(iso + 'T00:00:00');
    return isNaN(d.getTime()) ? null : d;
}

function kpiIsInWeek(dateVal, weekObj) {
    const d = kpiToDateObj(dateVal);
    if (!d || !weekObj || !weekObj.startDate || !weekObj.endDate) return false;
    if (typeof isDateWithinWeekObj === 'function') {
        return isDateWithinWeekObj(d, weekObj);
    }
    const t = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const s = new Date(weekObj.startDate.getFullYear(), weekObj.startDate.getMonth(), weekObj.startDate.getDate()).getTime();
    const e = new Date(weekObj.endDate.getFullYear(), weekObj.endDate.getMonth(), weekObj.endDate.getDate()).getTime();
    return t >= s && t <= e;
}

function kpiGetMtdTargetYearMonth(weekObj) {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const start = weekObj?.startDate ? new Date(weekObj.startDate.getFullYear(), weekObj.startDate.getMonth(), weekObj.startDate.getDate()) : today;
    const end = weekObj?.endDate ? new Date(weekObj.endDate.getFullYear(), weekObj.endDate.getMonth(), weekObj.endDate.getDate()) : today;

    // Jika minggu lintas bulan sedang berjalan hari ini (mis. 29 Nov - 05 Des pada tanggal 29 Nov),
    // gunakan bulan hari ini (November) sebagai acuan MTD agar tidak kosong mencari Desember.
    if (today >= start && today <= end) {
        return { year: today.getFullYear(), month: today.getMonth(), cutoffDate: end };
    }
    if (start.getMonth() === end.getMonth()) {
        return { year: end.getFullYear(), month: end.getMonth(), cutoffDate: end };
    }
    // Minggu lintas bulan (masa lalu/depan): pilih bulan dengan jumlah hari terbanyak dalam minggu tersebut
    let startMonthDays = 0;
    let endMonthDays = 0;
    for (let cur = new Date(start); cur <= end; cur.setDate(cur.getDate() + 1)) {
        if (cur.getMonth() === start.getMonth()) startMonthDays++;
        else endMonthDays++;
    }
    if (startMonthDays > endMonthDays) {
        return { year: start.getFullYear(), month: start.getMonth(), cutoffDate: end };
    }
    return { year: end.getFullYear(), month: end.getMonth(), cutoffDate: end };
}

function kpiIsInMonthUpToWeek(dateVal, weekObj) {
    const d = kpiToDateObj(dateVal);
    if (!d || !weekObj) return false;
    const { year, month, cutoffDate } = kpiGetMtdTargetYearMonth(weekObj);
    const dTime = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    return d.getFullYear() === year
        && d.getMonth() === month
        && dTime <= cutoffDate.getTime();
}

function kpiFindLatestWeekWithData(rows, dateExtractorFn, allWeeks) {
    if (!Array.isArray(rows) || !rows.length || !Array.isArray(allWeeks) || !allWeeks.length) return null;
    const validIsos = [];
    for (let i = 0; i < rows.length; i++) {
        const iso = dateExtractorFn(rows[i]);
        if (iso) validIsos.push(iso);
    }
    if (!validIsos.length) return null;
    for (let wIdx = allWeeks.length - 1; wIdx >= 0; wIdx--) {
        const wk = allWeeks[wIdx];
        if (validIsos.some(iso => kpiIsInWeek(iso, wk))) {
            return wk;
        }
    }
    return null;
}

function kpiJumpToWeekKey(weekKey) {
    const weekSel = document.getElementById('filter-kpi-se-week');
    if (!weekSel || !weekKey) return;
    if (Array.from(weekSel.options).some(o => o.value === weekKey)) {
        weekSel.value = weekKey;
        window.__kpiSeWeekManualPick = true;
        if (typeof applyDashboardFilters === 'function') applyDashboardFilters(true);
        else renderAllKpiSeSubDashboards();
    }
}

function kpiAutoSelectLatestDataWeekIfNeeded() {
    // Default KPI SE selalu mengunci ke week minggu lalu (mis. hari ini W50 -> W49) tanpa melompat otomatis ke week lain
    return false;
}

function kpiParseTimeToMinutes(raw) {
    if (raw === null || raw === undefined || raw === '') return null;
    if (typeof raw === 'number' && raw >= 0 && raw < 1) {
        return Math.round(raw * 24 * 60);
    }
    const s = String(raw).trim();
    const hm = s.match(/(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?/);
    if (hm) {
        const h = parseInt(hm[1], 10);
        const m = parseInt(hm[2], 10);
        if (!isNaN(h) && !isNaN(m) && h >= 0 && h <= 24 && m >= 0 && m < 60) {
            return (h % 24) * 60 + m;
        }
    }
    return null;
}

function kpiParseDurationToMinutes(raw, startRaw = '', endRaw = '') {
    const st = kpiParseTimeToMinutes(startRaw);
    const en = kpiParseTimeToMinutes(endRaw);
    let timeDiff = 0;
    if (st !== null && en !== null) {
        let diff = en - st;
        if (diff < 0) diff += 1440;
        if (diff > 0 && diff <= 720) timeDiff = diff;
    }

    const s = String(raw ?? '').trim().toLowerCase();
    if (s && s !== '-' && s !== '0') {
        const colon = s.match(/^(\d+):(\d{1,2})(?::(\d{1,2}))?$/);
        if (colon) {
            const mins = parseInt(colon[1], 10) * 60 + parseInt(colon[2], 10) + (colon[3] ? Math.round(parseInt(colon[3], 10) / 60) : 0);
            if (mins > 0) return mins;
        }
        const hMatch = s.match(/(\d+(?:[.,]\d+)?)\s*(?:jam|hr|hrs|hour|j)\b/);
        const mMatch = s.match(/(\d+(?:[.,]\d+)?)\s*(?:menit|mnt|min|m)\b/);
        if (hMatch || mMatch) {
            const hrs = hMatch ? parseFloat(hMatch[1].replace(',', '.')) : 0;
            const mins = mMatch ? parseFloat(mMatch[1].replace(',', '.')) : 0;
            return Math.max(0, Math.round(hrs * 60 + mins));
        }
        const num = parseFloat(s.replace(',', '.'));
        if (Number.isFinite(num) && num > 0) {
            if (timeDiff > 0) {
                const asMin = Math.round(num);
                const asHr = Math.round(num * 60);
                const asDay = Math.round(num * 1440);
                const errMin = Math.abs(asMin - timeDiff);
                const errHr = Math.abs(asHr - timeDiff);
                const errDay = num < 1 ? Math.abs(asDay - timeDiff) : Infinity;
                if (errDay <= errMin && errDay <= errHr && errDay <= 5) return asDay;
                if (errMin <= errHr) return asMin;
                return asHr;
            }
            if (num < 1) return Math.round(num * 1440);
            return num <= 12 ? Math.round(num * 60) : Math.round(num);
        }
    }
    return timeDiff;
}

function kpiFormatMinutesToHHMM(totalMin) {
    const m = Math.max(0, Math.round(Number(totalMin || 0)));
    const hrs = Math.floor(m / 60);
    const rem = m % 60;
    return `${hrs}:${String(rem).padStart(2, '0')}`;
}

function kpiFormatMinutesToJm(totalMin) {
    const m = Math.max(0, Math.round(Number(totalMin || 0)));
    const hrs = Math.floor(m / 60);
    const rem = m % 60;
    return `${hrs}j ${rem}m`;
}

function kpiFormatMinutesToJamMenit(totalMin) {
    const m = Math.max(0, Math.round(Number(totalMin || 0)));
    const hrs = Math.floor(m / 60);
    const rem = m % 60;
    return `${hrs} Jam ${rem} Menit`;
}

function kpiParseFullDateTimeMs(dateRaw, timeRaw = '') {
    const s = String(dateRaw || '').trim();
    if (!s) return null;
    const dmyTime = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})\s+(\d{1,2})[:.](\d{2})/);
    if (dmyTime) {
        const dt = new Date(
            parseInt(dmyTime[3], 10),
            parseInt(dmyTime[2], 10) - 1,
            parseInt(dmyTime[1], 10),
            parseInt(dmyTime[4], 10),
            parseInt(dmyTime[5], 10)
        );
        return isNaN(dt.getTime()) ? null : dt.getTime();
    }
    const isoTime = s.match(/^(\d{4})-(\d{2})-(\d{2})[T\s]+(\d{1,2})[:.](\d{2})/);
    if (isoTime) {
        const dt = new Date(
            parseInt(isoTime[1], 10),
            parseInt(isoTime[2], 10) - 1,
            parseInt(isoTime[3], 10),
            parseInt(isoTime[4], 10),
            parseInt(isoTime[5], 10)
        );
        return isNaN(dt.getTime()) ? null : dt.getTime();
    }
    const isoDate = kpiParseDateIso(s);
    if (!isoDate) return null;
    const tMin = kpiParseTimeToMinutes(timeRaw || s);
    const [y, mo, da] = isoDate.split('-').map(Number);
    const hh = tMin !== null ? Math.floor(tMin / 60) : 0;
    const mm = tMin !== null ? (tMin % 60) : 0;
    const dt = new Date(y, mo - 1, da, hh, mm);
    return isNaN(dt.getTime()) ? null : dt.getTime();
}

function kpiDestroyChart(key) {
    if (kpiSeChartInstances[key]) {
        try { kpiSeChartInstances[key].destroy(); } catch (_) { /* ignore */ }
        delete kpiSeChartInstances[key];
    }
}

/* ---------------------------------------------------------------------
 * 2. NAVIGASI SUB-TAB KPI SE (LIFTING | LT / WT | UA HM WEEKLY | ATR)
 * --------------------------------------------------------------------- */

let _lastKpiDefaultUserSig = '';

function syncKpiSeTabsForUser(forceDefaultTab = false) {
    const teamInfo = (typeof getManpowerTeamInfo === 'function') ? getManpowerTeamInfo() : null;
    const isLtwtTeam = Boolean(teamInfo?.isManpower && teamInfo.team === 'ltwt');
    const desiredOrder = isLtwtTeam
        ? ['ltwt', 'lifting', 'uahm', 'atr']
        : ['lifting', 'ltwt', 'uahm', 'atr'];

    const track = document.getElementById('kpi-se-barmenu') || document.querySelector('#sub-kpi-se .kpi-se-tab-track');
    if (track) {
        desiredOrder.forEach(k => {
            const btn = document.getElementById(`btn-kpi-se-tab-${k}`);
            if (btn && btn.parentElement === track) {
                track.appendChild(btn);
            }
        });
    }

    const sig = teamInfo
        ? `${teamInfo.isManpower ? 'mp' : 'staff'}|${teamInfo.team || 'all'}|${teamInfo.nrp || ''}`
        : 'default';
    if (forceDefaultTab || _lastKpiDefaultUserSig !== sig) {
        _lastKpiDefaultUserSig = sig;
        switchKpiSeTab(desiredOrder[0]);
    }
}

function switchKpiSeTab(tabKey) {
    const allowed = ['lifting', 'ltwt', 'uahm', 'atr'];
    activeKpiSeTab = allowed.includes(tabKey) ? tabKey : 'lifting';

    const labelMap = { lifting: 'LIFTING', ltwt: 'LT / WT', uahm: 'UA WEEKLY', atr: 'ATR' };
    const mobActivePill = document.getElementById('mob-kpi-se-active-pill');
    if (mobActivePill) {
        mobActivePill.textContent = labelMap[activeKpiSeTab] || 'LIFTING';
    }

    allowed.forEach(k => {
        const panel = document.getElementById(`kpi-se-panel-${k}`);
        const btn = document.getElementById(`btn-kpi-se-tab-${k}`);
        if (panel) {
            if (k === activeKpiSeTab) {
                panel.classList.remove('hidden');
                panel.classList.add('flex');
            } else {
                panel.classList.add('hidden');
                panel.classList.remove('flex');
            }
        }
        if (btn) {
            btn.classList.toggle('is-active', k === activeKpiSeTab);
            btn.classList.toggle('font-bold', k === activeKpiSeTab);
            btn.classList.toggle('font-semibold', k !== activeKpiSeTab);
        }
    });

    renderAllKpiSeSubDashboards();
}

const _kpiSeLastRenderSig = {};

function buildKpiSeRenderSignature(tabKey) {
    const weekVal = document.getElementById('filter-kpi-se-week')?.value || '';
    const themeVal = document.documentElement.getAttribute('data-pantau-theme') || '';
    const rev = Number(window._pantauDataRev || 1);
    const liftLen = (typeof opsLiftingState !== 'undefined' && Array.isArray(opsLiftingState)) ? opsLiftingState.length : 0;
    const ltwtLen = (typeof opsLtWtState !== 'undefined' && Array.isArray(opsLtWtState)) ? opsLtWtState.length : 0;
    const komLen = (typeof komisioningState !== 'undefined' && Array.isArray(komisioningState)) ? komisioningState.length : 0;
    const mpLen = (typeof manpowerState !== 'undefined' && Array.isArray(manpowerState)) ? manpowerState.length : 0;
    return `${tabKey}|${weekVal}|${themeVal}|r${rev}|${liftLen}|${ltwtLen}|${komLen}|${mpLen}`;
}

function renderAllKpiSeSubDashboards(forceRender = false) {
    kpiAutoSelectLatestDataWeekIfNeeded();
    const panelEl = document.getElementById(`kpi-se-panel-${activeKpiSeTab}`);
    const sig = buildKpiSeRenderSignature(activeKpiSeTab);
    if (!forceRender && panelEl && panelEl.children.length > 0 && _kpiSeLastRenderSig[activeKpiSeTab] === sig) {
        return;
    }

    // Matikan animasi ulang Chart.js agar grafik langsung tampil tajam dan tidak bergerak 2x saat sync atau pindah halaman
    if (typeof Chart !== 'undefined' && Chart.defaults) {
        Chart.defaults.animation = false;
    }

    if (activeKpiSeTab === 'lifting') {
        renderKpiSeLiftingDashboard();
    } else if (activeKpiSeTab === 'ltwt') {
        renderKpiSeLtWtDashboard();
    } else if (activeKpiSeTab === 'uahm') {
        renderKpiSeUaHmDashboard();
    } else if (activeKpiSeTab === 'atr') {
        renderKpiSeAtrDashboard();
    }
    _kpiSeLastRenderSig[activeKpiSeTab] = sig;
}

/* ---------------------------------------------------------------------
 * 3. DASHBOARD LIFTING — LAYOUT SIDE-BY-SIDE 1 LAYAR (FOTO 6)
 * --------------------------------------------------------------------- */

function classifyLiftingStatus(statusRaw) {
    const s = String(statusRaw || '').trim().toLowerCase();
    if (!s) return 'pending';
    if (s.includes('cancel') || s.includes('batal')) return 'canceled';
    if (s.includes('done') || s.includes('selesai') || s.includes('complete') || s.includes('close') || s.includes('ok')) return 'completed';
    if (s.includes('progress') || s.includes('proses') || s.includes('jalan') || s.includes('aktif')) return 'progress';
    return 'pending';
}

function classifyLiftingUnitType(unitRaw, katRaw = '') {
    const s = `${unitRaw || ''} ${katRaw || ''}`.toLowerCase();
    if (s.includes('big') || s.includes('mc') || s.includes('mobile crane') || s.includes('crane 50') || s.includes('crane 70') || s.includes('crane 80') || s.includes('crane 100') || s.includes('crane 130')) {
        return 'Big Crane';
    }
    if (s.includes('lowboy') || s.includes('lb') || s.includes('trailer')) {
        return 'Lowboy';
    }
    if (s.includes('forklift') || /\bfl\d/i.test(s)) {
        return 'Forklift';
    }
    if (s.includes('telehandler') || /\bth/i.test(s)) {
        return 'Telehandler';
    }
    return 'Crane Truck';
}

function classifyLiftingDeptGroup(row) {
    const comp = String(row.perusahaan || '').trim().toUpperCase();
    const dept = String(row.departemen || row.section || '').trim().toUpperCase();
    if (comp && comp !== 'PPA' && !comp.includes('PUTRA PERKASA')) {
        return 'Non PPA';
    }
    if (dept.includes('PLANT') || dept.includes('TRACK') || dept.includes('WHEEL') || dept.includes('FABRIKASI')
        || dept.includes('SUPPORT') || dept.includes('HAULING') || dept.includes('TYRE')
        || dept.includes('MAINT') || dept.includes('FMC') || dept === 'SE') {
        return 'Plant PPA';
    }
    return 'Non Plant PPA';
}

const LIFTING_SCHEDULE_RULE_HOURS = 6;
const LIFTING_SCHEDULE_RULE_MS = LIFTING_SCHEDULE_RULE_HOURS * 60 * 60 * 1000;

function isLiftingPpaPlantRow(row) {
    if (!row) return false;
    const comp = String(row.perusahaan || '').trim().toUpperCase();
    const dept = String(row.departemen || '').trim().toUpperCase();
    const isPpa = comp === 'PPA' || comp.includes('PUTRA PERKASA');
    const isPlant = dept === 'PLANT' || dept.includes('PLANT');
    return isPpa && isPlant;
}

function getLiftingRequestAndPlanMs(row) {
    const rawTs = String(row?.timestamp || '').trim();
    const reqMs = (rawTs && kpiParseTimeToMinutes(rawTs) !== null) ? kpiParseFullDateTimeMs(rawTs) : null;

    const baseDateIso = kpiGetLiftingRowDateIso(row);
    let planMs = null;
    if (baseDateIso && kpiParseTimeToMinutes(row?.jamPelaksanaan) !== null) {
        planMs = kpiParseFullDateTimeMs(baseDateIso, row.jamPelaksanaan);
    }
    return { reqMs, planMs, baseDateIso };
}

function classifyLiftingDelay(row) {
    const actTimeMin = kpiParseTimeToMinutes(row?.jamStartAktual);
    const planMin = kpiParseTimeToMinutes(row?.jamPelaksanaan);
    if (actTimeMin === null || planMin === null) {
        return null;
    }

    // Bandingkan langsung Jam Start Aktual terhadap Jam Pelaksanaan; delay < 60 menit digabung ke NO DELAY
    let diff = actTimeMin - planMin;
    if (diff < -720) diff += 1440;
    if (diff > 720) diff -= 1440;
    if (diff < 60) return { bucket: 'nodelay', delayMin: 0 };
    return { bucket: 'delayct', delayMin: diff };
}

function isLiftingScheduled(row) {
    const { reqMs, planMs } = getLiftingRequestAndPlanMs(row);
    if (reqMs !== null && planMs !== null) {
        const diffHrs = (planMs - reqMs) / (1000 * 60 * 60);
        return diffHrs >= LIFTING_SCHEDULE_RULE_HOURS;
    }
    const kat = String(row.kategori || '').toLowerCase();
    if (kat.includes('unsched') || kat.includes('urgent') || kat.includes('dadak')) return false;
    if (kat.includes('sched') || kat.includes('plan')) return true;
    return false;
}

function renderKpiSeLiftingDashboard() {
    const host = document.getElementById('kpi-se-panel-lifting');
    if (!host) return;

    const { allWeeks, selectedWeek, prevWeek } = kpiGetSelectedWeekContext();
    // Hanya masukkan job Lifting yang sudah Completed atau Canceled (Pending & On Progress tidak masuk rekapan)
    const allRows = kpiGetOpsLiftingRows().filter(r => {
        const st = classifyLiftingStatus(r.status);
        return st === 'completed' || st === 'canceled';
    });

    const weekRows = allRows.filter(r => kpiIsInWeek(kpiGetLiftingRowDateIso(r), selectedWeek));
    const prevRows = prevWeek ? allRows.filter(r => kpiIsInWeek(kpiGetLiftingRowDateIso(r), prevWeek)) : [];
    const mtdRows = allRows.filter(r => kpiIsInMonthUpToWeek(kpiGetLiftingRowDateIso(r), selectedWeek));
    const latestDataWeek = (weekRows.length === 0 && allRows.length > 0)
        ? kpiFindLatestWeekWithData(allRows, kpiGetLiftingRowDateIso, allWeeks)
        : null;

    // 1. 3 Status Cards (Total Order = Completed + Canceled, Completed, Canceled)
    const stCounts = { total: weekRows.length, completed: 0, canceled: 0 };
    weekRows.forEach(r => {
        const st = classifyLiftingStatus(r.status);
        if (st === 'completed') stCounts.completed++;
        else if (st === 'canceled') stCounts.canceled++;
    });

    // 2. Data Perusahaan (Top 7 + ke-8 Lainnya) & Dept Plant (khusus Perusahaan PPA + Departemen PLANT -> Section Top 7 + ke-8 Lainnya)
    const compMap = {};
    const deptMap = {};
    weekRows.forEach(r => {
        const comp = String(r.perusahaan || 'LAINNYA').trim().toUpperCase() || 'LAINNYA';
        const durMin = kpiParseDurationToMinutes(r.durasiAktual || r.durasiRequest, r.jamStartAktual, r.jamEndAktual);
        if (!compMap[comp]) compMap[comp] = { name: comp, count: 0, mins: 0 };
        compMap[comp].count++;
        compMap[comp].mins += durMin;

        // Tabel Dept Plant: khusus dari perusahaan PPA & departemen PLANT, dikelompokkan berdasarkan Section
        if (isLiftingPpaPlantRow(r)) {
            const secName = String(r.section || 'LAINNYA').trim().toUpperCase() || 'LAINNYA';
            if (!deptMap[secName]) deptMap[secName] = { name: secName, count: 0, mins: 0 };
            deptMap[secName].count++;
            deptMap[secName].mins += durMin;
        }
    });

    const compListRaw = Object.values(compMap).sort((a, b) => (b.count - a.count) || (b.mins - a.mins));
    const topComp = compListRaw.slice(0, 7);
    if (compListRaw.length > 7) {
        const rest = compListRaw.slice(7).reduce((acc, c) => ({ name: 'Lainnya', count: acc.count + c.count, mins: acc.mins + c.mins }), { name: 'Lainnya', count: 0, mins: 0 });
        topComp.push(rest);
    }
    const compColors = ['#2563EB', '#EAB308', '#10B981', '#7C3AED', '#111827', '#EC4899', '#06B6D4', '#94A3B8'];
    const totalCompOrders = Math.max(1, weekRows.length);

    const deptListRaw = Object.values(deptMap).sort((a, b) => (b.count - a.count) || (b.mins - a.mins));
    const deptList = deptListRaw.slice(0, 7);
    if (deptListRaw.length > 7) {
        const restDept = deptListRaw.slice(7).reduce((acc, d) => ({ name: 'Lainnya', count: acc.count + d.count, mins: acc.mins + d.mins }), { name: 'Lainnya', count: 0, mins: 0 });
        deptList.push(restDept);
    }
    const totalDeptOrders = Math.max(1, deptListRaw.reduce((s, d) => s + d.count, 0));

    // 3. Weekly Trend Order (Minggu -> Sabtu) vs Minggu Lalu
    const daysOrder = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
    const currDayCounts = [0, 0, 0, 0, 0, 0, 0];
    const prevDayCounts = [0, 0, 0, 0, 0, 0, 0];
    weekRows.forEach(r => {
        const iso = kpiGetLiftingRowDateIso(r);
        if (!iso) return;
        const dow = new Date(iso + 'T00:00:00').getDay();
        if (dow >= 0 && dow <= 6) currDayCounts[dow]++;
    });
    prevRows.forEach(r => {
        const iso = kpiGetLiftingRowDateIso(r);
        if (!iso) return;
        const dow = new Date(iso + 'T00:00:00').getDay();
        if (dow >= 0 && dow <= 6) prevDayCounts[dow]++;
    });

    // 4. Departement Order (MTD vs Last Week)
    const calcDeptShare = (rows) => {
        const c = { 'Plant PPA': 0, 'Non Plant PPA': 0, 'Non PPA': 0 };
        rows.forEach(r => { c[classifyLiftingDeptGroup(r)]++; });
        const tot = rows.length || 1;
        return {
            plant: Number(((c['Plant PPA'] / tot) * 100).toFixed(1)),
            nonPlant: Number(((c['Non Plant PPA'] / tot) * 100).toFixed(1)),
            nonPpa: Number(((c['Non PPA'] / tot) * 100).toFixed(1))
        };
    };
    const mtdDeptShare = calcDeptShare(mtdRows);
    const lwDeptShare = calcDeptShare(prevRows.length ? prevRows : weekRows);

    // 5. Distribusi & Total Unit
    const unitTypeMap = {};
    weekRows.forEach(r => {
        const t = classifyLiftingUnitType(r.unit, r.kategori);
        unitTypeMap[t] = (unitTypeMap[t] || 0) + 1;
    });
    const unitTypes = Object.entries(unitTypeMap).sort((a, b) => b[1] - a[1]);
    if (unitTypes.length === 0) {
        unitTypes.push(['Crane Truck', 0], ['Big Crane', 0], ['Lowboy', 0]);
    }
    const unitColors = ['#0D9488', '#34D399', '#A7F3D0', '#0284C7', '#6366F1'];

    // 6. Scheduled vs Unscheduled
    let schCount = 0;
    let unschCount = 0;
    weekRows.forEach(r => { if (isLiftingScheduled(r)) schCount++; else unschCount++; });

    // 7. Planning Accuracy & Delay Time (Weekly vs MTD)
    const calcDelayStats = (rows) => {
        const active = rows.filter(r => classifyLiftingStatus(r.status) !== 'canceled');
        const out = {
            nodelay: { count: 0, mins: 0 },
            delayct: { count: 0, mins: 0 }
        };
        let counted = 0;
        active.forEach(r => {
            const res = classifyLiftingDelay(r);
            if (!res) return;
            const { bucket, delayMin } = res;
            const durMin = kpiParseDurationToMinutes(r.durasiAktual || r.durasiRequest, r.jamStartAktual, r.jamEndAktual);
            out[bucket].count++;
            out[bucket].mins += bucket === 'nodelay' ? durMin : delayMin;
            counted++;
        });
        const total = counted;
        const pct = (n) => total > 0 ? Number(((n / total) * 100).toFixed(1)) : 0;
        const totalDelayMins = out.delayct.mins;
        const avgDelayMin = total > 0 ? Math.round(totalDelayMins / total) : 0;
        return {
            ...out,
            total,
            pctNoDelay: pct(out.nodelay.count),
            pctDelayCt: pct(out.delayct.count),
            avgDelayLabel: avgDelayMin > 0 ? `+${kpiFormatMinutesToHHMM(avgDelayMin)}` : '0:00'
        };
    };
    const wkDelay = calcDelayStats(weekRows);
    const mtdDelay = calcDelayStats(mtdRows);

    host.innerHTML = `
        <div class="kpi-screenshot-sheet space-y-2.5">
            <!-- Header Ringkas Merah -->
            <div class="flex flex-wrap items-center justify-between gap-2 px-0.5">
                <div class="flex items-center gap-2">
                    <span class="px-2.5 py-0.5 rounded-full bg-gradient-to-r from-[#991B1B] to-[#DC2626] text-white text-[9.5px] font-extrabold uppercase tracking-wider shadow-xs">Dashboard Lifting</span>
                    <span class="text-[11px] font-bold text-gray-700">${escapeHtml(selectedWeek.label || 'Weekly')}${selectedWeek.shortRange ? ` (${escapeHtml(selectedWeek.shortRange)})` : ''}</span>
                </div>
                <div class="flex flex-wrap items-center gap-2">
                    <span class="text-[10px] text-gray-500 font-medium">Sumber: Operasional SE &bull; Lifting (${weekRows.length} Order${allRows.length > weekRows.length ? ` • Total ${allRows.length}` : ''})</span>
                    ${latestDataWeek && latestDataWeek.key !== selectedWeek.key ? `<button type="button" onclick="kpiJumpToWeekKey('${escapeHtml(latestDataWeek.key)}')" class="px-2 py-0.5 rounded-full bg-red-50 hover:bg-red-100 text-[#B91C1C] border border-red-200 text-[9.5px] font-bold transition-colors">Lihat Data Terbaru (${escapeHtml(latestDataWeek.label)})</button>` : ''}
                </div>
            </div>

            <!-- LAYOUT SIDE-BY-SIDE 1 LAYAR (KIRI 8 KOLOM + KANAN 4 KOLOM SIMETRIS SEPERTI FOTO 6) -->
            <div class="grid grid-cols-1 xl:grid-cols-12 gap-3 items-stretch">
                <!-- SISI KIRI (8 KOLOM) -->
                <div class="xl:col-span-8 flex flex-col gap-3">
                    <!-- Baris 1: 3 Kartu Status Order (Total Order, Completed, Canceled) -->
                    <div class="grid grid-cols-3 gap-2.5">
                        <div class="rounded-xl bg-white border border-gray-200/90 p-3 shadow-2xs relative overflow-hidden">
                            <p class="text-[8.5px] font-extrabold uppercase tracking-wider text-gray-500">Total Order</p>
                            <p class="text-2xl font-black text-gray-900 mt-1 leading-none">${stCounts.total}</p>
                            <i class="fa-regular fa-file-lines absolute right-2.5 bottom-2 text-xl text-gray-200/80"></i>
                        </div>
                        <div class="rounded-xl bg-emerald-50/80 border border-emerald-200/80 p-3 shadow-2xs relative overflow-hidden">
                            <p class="text-[8.5px] font-extrabold uppercase tracking-wider text-emerald-600">Completed</p>
                            <p class="text-2xl font-black text-emerald-700 mt-1 leading-none">${stCounts.completed}</p>
                            <i class="fa-regular fa-circle-check absolute right-2.5 bottom-2 text-xl text-emerald-200/80"></i>
                        </div>
                        <div class="rounded-xl bg-rose-50/80 border border-rose-200/80 p-3 shadow-2xs relative overflow-hidden">
                            <p class="text-[8.5px] font-extrabold uppercase tracking-wider text-rose-600">Canceled</p>
                            <p class="text-2xl font-black text-rose-700 mt-1 leading-none">${stCounts.canceled}</p>
                            <i class="fa-solid fa-xmark absolute right-2.5 bottom-2 text-xl text-rose-200/80"></i>
                        </div>
                    </div>

                    <!-- Baris 2: Data Perusahaan (Donut + Tabel Perusahaan + Tabel Dept Plant) -->
                    <div class="rounded-xl bg-white border border-gray-200/90 p-3.5 shadow-2xs">
                        <div class="grid grid-cols-1 lg:grid-cols-12 gap-3 items-start">
                            <div class="lg:col-span-3 flex flex-col items-center">
                                <p class="text-[9.5px] font-extrabold uppercase tracking-wider text-[#991B1B] self-start mb-2">Data Perusahaan</p>
                                <div class="relative w-32 h-32">
                                    <canvas id="kpi-lift-company-donut"></canvas>
                                </div>
                            </div>
                            <div class="lg:col-span-5 overflow-x-auto rounded-lg border border-red-100">
                                <table class="kpi-red-table w-full text-left border-collapse text-[9.5px]">
                                    <thead>
                                        <tr class="text-[8.5px] uppercase">
                                            <th class="py-1.5 px-2">Perusahaan</th>
                                            <th class="py-1.5 px-1.5 text-right">%</th>
                                            <th class="py-1.5 px-1.5 text-right">Total Jam</th>
                                            <th class="py-1.5 px-2 text-right">Order</th>
                                        </tr>
                                    </thead>
                                    <tbody class="divide-y divide-gray-100">
                                        ${topComp.length ? topComp.map((c, i) => `
                                            <tr>
                                                <td class="py-1.5 px-2 font-bold text-gray-800 whitespace-nowrap">
                                                    <span class="inline-flex items-center gap-1.5">
                                                        <span class="w-2 h-2 rounded-xs shrink-0" style="background:${compColors[i % compColors.length]}"></span>
                                                        <span>${escapeHtml(c.name)}</span>
                                                    </span>
                                                </td>
                                                <td class="py-1.5 px-1.5 text-right font-semibold text-gray-600">${Math.round((c.count / totalCompOrders) * 100)}%</td>
                                                <td class="py-1.5 px-1.5 text-right font-mono font-bold text-gray-800">${(c.mins / 60).toFixed(1)}J</td>
                                                <td class="py-1.5 px-2 text-right font-bold text-gray-900 whitespace-nowrap">${c.count} Job</td>
                                            </tr>
                                        `).join('') : '<tr><td colspan="4" class="py-5 text-center text-gray-400">Belum ada data order minggu ini.</td></tr>'}
                                    </tbody>
                                </table>
                            </div>
                            <div class="lg:col-span-4 overflow-x-auto rounded-lg border border-red-100">
                                <table class="kpi-red-table w-full text-left border-collapse text-[9.5px]">
                                    <thead>
                                        <tr class="text-[8.5px] uppercase">
                                            <th class="py-1.5 px-2">Dept Plant</th>
                                            <th class="py-1.5 px-1.5 text-right">%</th>
                                            <th class="py-1.5 px-1.5 text-right">Jam</th>
                                            <th class="py-1.5 px-2 text-right">Order</th>
                                        </tr>
                                    </thead>
                                    <tbody class="divide-y divide-gray-100">
                                        ${deptList.length ? deptList.map(d => `
                                            <tr>
                                                <td class="py-1.5 px-2 font-bold text-gray-800 whitespace-nowrap">${escapeHtml(d.name)}</td>
                                                <td class="py-1.5 px-1.5 text-right font-semibold text-gray-600">${Math.round((d.count / totalDeptOrders) * 100)}%</td>
                                                <td class="py-1.5 px-1.5 text-right font-mono font-bold text-gray-800">${(d.mins / 60).toFixed(1)}J</td>
                                                <td class="py-1.5 px-2 text-right font-bold text-gray-900 whitespace-nowrap">${d.count} Job</td>
                                            </tr>
                                        `).join('') : '<tr><td colspan="4" class="py-5 text-center text-gray-400">-</td></tr>'}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>

                    <!-- Baris 3: Weekly Trend Order & Departement Order -->
                    <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div class="rounded-xl bg-white border border-gray-200/90 p-3.5 shadow-2xs">
                            <p class="text-[9.5px] font-extrabold uppercase tracking-wider text-gray-800 mb-2">Weekly Trend Order (vs Minggu Lalu)</p>
                            <div class="relative h-44 w-full">
                                <canvas id="kpi-lift-trend-line"></canvas>
                            </div>
                        </div>
                        <div class="rounded-xl bg-white border border-gray-200/90 p-3.5 shadow-2xs">
                            <p class="text-[9.5px] font-extrabold uppercase tracking-wider text-gray-800 mb-2">Departement Order</p>
                            <div class="relative h-44 w-full">
                                <canvas id="kpi-lift-dept-stacked"></canvas>
                            </div>
                        </div>
                    </div>

                    <!-- Baris 4: Distribusi & Total Unit + Scheduled vs Unscheduled -->
                    <div class="grid grid-cols-1 md:grid-cols-2 gap-3 flex-1">
                        <div class="rounded-xl bg-white border border-gray-200/90 p-3.5 shadow-2xs flex flex-col justify-between">
                            <p class="text-[9.5px] font-extrabold uppercase tracking-wider text-gray-800 mb-2.5">Distribusi &amp; Total Unit</p>
                            <div class="flex flex-col sm:flex-row items-center gap-3.5 flex-1">
                                <div class="relative w-28 h-28 shrink-0">
                                    <canvas id="kpi-lift-unit-pie"></canvas>
                                </div>
                                <div class="flex-1 w-full space-y-1.5">
                                    ${unitTypes.map(([uName, cnt], i) => {
        const pct = weekRows.length ? Math.round((cnt / weekRows.length) * 100) : 0;
        return `
                                            <div class="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-gray-50/90 border border-gray-100 text-[10px]">
                                                <span class="flex items-center gap-1.5 font-bold text-gray-700">
                                                    <span class="w-2.5 h-2.5 rounded-xs shrink-0" style="background:${unitColors[i % unitColors.length]}"></span>
                                                    <span>${escapeHtml(uName)}</span>
                                                </span>
                                                <span class="font-extrabold text-gray-900">${pct}% <span class="text-[9px] font-medium text-gray-500">(${cnt} Order)</span></span>
                                            </div>
                                        `;
    }).join('')}
                                </div>
                            </div>
                        </div>
                        <div class="rounded-xl bg-white border border-gray-200/90 p-3.5 shadow-2xs flex flex-col justify-between">
                            <p class="text-[9.5px] font-extrabold uppercase tracking-wider text-gray-800 mb-2">Scheduled (&ge; 4 Jam) vs Unscheduled (&lt; 4 Jam)</p>
                            <div class="relative h-32 w-full flex-1">
                                <canvas id="kpi-lift-sch-bar"></canvas>
                            </div>
                        </div>
                    </div>
                </div>

                <!-- SISI KANAN (4 KOLOM — FULL HEIGHT SIMETRIS SEPERTI FOTO 6) -->
                <div class="xl:col-span-4 flex flex-col">
                    <div class="rounded-xl bg-white border border-gray-200/90 p-3.5 shadow-2xs flex-1 flex flex-col justify-between gap-3.5">
                        <!-- Atas: Event by Planning Accuracy -->
                        <div class="flex-1 flex flex-col">
                            <p class="text-[10px] font-extrabold uppercase tracking-wider text-gray-800 mb-2">Event by Planning Accuracy</p>
                            <div class="relative flex-1 min-h-[245px] w-full">
                                <canvas id="kpi-lift-planning-stacked"></canvas>
                            </div>
                        </div>

                        <!-- Tengah: Event by Delay Time (Judul Tabel Merah) -->
                        <div>
                            <p class="text-[9.5px] font-extrabold uppercase tracking-wider text-[#991B1B] mb-1.5">Event by Delay Time</p>
                            <div class="overflow-x-auto rounded-lg border border-red-100">
                                <table class="kpi-red-table w-full text-left border-collapse text-[10px]">
                                    <thead>
                                        <tr class="text-[8.5px] uppercase">
                                            <th class="py-1.5 px-2">Category</th>
                                            <th class="py-1.5 px-1.5 text-center">Weekly</th>
                                            <th class="py-1.5 px-1.5 text-center">MTD</th>
                                            <th class="py-1.5 px-1.5 text-center">%Weekly</th>
                                            <th class="py-1.5 px-1.5 text-center">%MTD</th>
                                        </tr>
                                    </thead>
                                    <tbody class="divide-y divide-gray-100">
                                        <tr>
                                            <td class="py-1.5 px-2 font-bold text-gray-800 whitespace-nowrap"><span class="inline-flex items-center gap-1.5"><span class="w-2 h-2 rounded-xs bg-[#16A34A] shrink-0"></span><span>NO DELAY</span></span></td>
                                            <td class="py-1.5 px-1.5 text-center font-mono font-bold text-gray-800">${wkDelay.nodelay.count}</td>
                                            <td class="py-1.5 px-1.5 text-center font-mono font-bold text-gray-800">${mtdDelay.nodelay.count}</td>
                                            <td class="py-1.5 px-1.5 text-center font-mono font-bold text-emerald-700">${wkDelay.pctNoDelay.toFixed(1)}%</td>
                                            <td class="py-1.5 px-1.5 text-center font-mono font-bold text-emerald-700">${mtdDelay.pctNoDelay.toFixed(1)}%</td>
                                        </tr>
                                        <tr>
                                            <td class="py-1.5 px-2 font-bold text-gray-800 whitespace-nowrap"><span class="inline-flex items-center gap-1.5"><span class="w-2 h-2 rounded-xs bg-[#EF4444] shrink-0"></span><span>DELAY BY CT</span></span></td>
                                            <td class="py-1.5 px-1.5 text-center font-mono font-bold text-gray-800">${wkDelay.delayct.count}</td>
                                            <td class="py-1.5 px-1.5 text-center font-mono font-bold text-gray-800">${mtdDelay.delayct.count}</td>
                                            <td class="py-1.5 px-1.5 text-center font-mono font-bold text-red-600">${wkDelay.pctDelayCt.toFixed(1)}%</td>
                                            <td class="py-1.5 px-1.5 text-center font-mono font-bold text-red-600">${mtdDelay.pctDelayCt.toFixed(1)}%</td>
                                        </tr>
                                    </tbody>
                                    <tfoot>
                                        <tr class="border-t border-red-200 bg-red-50/50 font-extrabold text-gray-900">
                                            <td class="py-1.5 px-2">TOTAL</td>
                                            <td class="py-1.5 px-1.5 text-center font-mono">${wkDelay.total}</td>
                                            <td class="py-1.5 px-1.5 text-center font-mono">${mtdDelay.total}</td>
                                            <td class="py-1.5 px-1.5 text-center font-mono">${wkDelay.total ? '100.0%' : '0.0%'}</td>
                                            <td class="py-1.5 px-1.5 text-center font-mono">${mtdDelay.total ? '100.0%' : '0.0%'}</td>
                                        </tr>
                                    </tfoot>
                                </table>
                            </div>
                        </div>

                        <!-- Bawah: Duration by Delay Time (Judul Tabel Merah) -->
                        <div>
                            <p class="text-[9.5px] font-extrabold uppercase tracking-wider text-[#991B1B] mb-1.5">Duration by Delay Time</p>
                            <div class="overflow-x-auto rounded-lg border border-red-100">
                                <table class="kpi-red-table w-full text-left border-collapse text-[10px]">
                                    <thead>
                                        <tr class="text-[8.5px] uppercase">
                                            <th class="py-1.5 px-2">Category</th>
                                            <th class="py-1.5 px-1.5 text-center">Weekly</th>
                                            <th class="py-1.5 px-1.5 text-center">MTD</th>
                                            <th class="py-1.5 px-1.5 text-center">Value</th>
                                        </tr>
                                    </thead>
                                    <tbody class="divide-y divide-gray-100">
                                        <tr>
                                            <td class="py-1.5 px-2 font-bold text-gray-800 whitespace-nowrap">NO DELAY</td>
                                            <td class="py-1.5 px-1.5 text-center font-mono font-bold text-gray-800">${kpiFormatMinutesToHHMM(wkDelay.nodelay.mins)}</td>
                                            <td class="py-1.5 px-1.5 text-center font-mono font-bold text-gray-800">${kpiFormatMinutesToHHMM(mtdDelay.nodelay.mins)}</td>
                                            <td class="py-1.5 px-1.5 text-center font-extrabold text-emerald-700">(-)</td>
                                        </tr>
                                        <tr>
                                            <td class="py-1.5 px-2 font-bold text-gray-800 whitespace-nowrap">DELAY BY CT</td>
                                            <td class="py-1.5 px-1.5 text-center font-mono font-bold text-gray-800">${kpiFormatMinutesToHHMM(wkDelay.delayct.mins)}</td>
                                            <td class="py-1.5 px-1.5 text-center font-mono font-bold text-gray-800">${kpiFormatMinutesToHHMM(mtdDelay.delayct.mins)}</td>
                                            <td class="py-1.5 px-1.5 text-center font-extrabold text-red-600">(+)</td>
                                        </tr>
                                    </tbody>
                                    <tfoot>
                                        <tr class="border-t border-red-200 bg-red-50/50 font-extrabold text-gray-900">
                                            <td class="py-1.5 px-2">TOTAL</td>
                                            <td class="py-1.5 px-1.5 text-center font-mono">${wkDelay.avgDelayLabel}</td>
                                            <td class="py-1.5 px-1.5 text-center font-mono">${mtdDelay.avgDelayLabel}</td>
                                            <td class="py-1.5 px-1.5 text-center"></td>
                                        </tr>
                                    </tfoot>
                                </table>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    `;

    if (typeof Chart === 'undefined') return;

    // Chart 1: Data Perusahaan Donut
    kpiDestroyChart('liftCompanyDonut');
    const c1 = document.getElementById('kpi-lift-company-donut');
    if (c1) {
        kpiSeChartInstances.liftCompanyDonut = new Chart(c1.getContext('2d'), {
            type: 'doughnut',
            data: {
                labels: topComp.length ? topComp.map(c => c.name) : ['Belum ada data'],
                datasets: [{
                    data: topComp.length ? topComp.map(c => c.count) : [1],
                    backgroundColor: topComp.length ? topComp.map((_, i) => compColors[i % compColors.length]) : ['#E5E7EB'],
                    borderWidth: 0
                }]
            },
            options: { responsive: true, maintainAspectRatio: false, cutout: '54%', plugins: { legend: { display: false } } }
        });
    }

    // Chart 2: Weekly Trend Order Line
    kpiDestroyChart('liftTrendLine');
    const c2 = document.getElementById('kpi-lift-trend-line');
    if (c2) {
        kpiSeChartInstances.liftTrendLine = new Chart(c2.getContext('2d'), {
            type: 'line',
            data: {
                labels: daysOrder,
                datasets: [
                    {
                        label: 'Minggu Ini',
                        data: currDayCounts,
                        borderColor: '#0D9488',
                        backgroundColor: 'rgba(13, 148, 136, 0.14)',
                        fill: true,
                        tension: 0.4,
                        borderWidth: 2.2,
                        pointRadius: 3,
                        pointBackgroundColor: '#FFFFFF',
                        pointBorderColor: '#0D9488',
                        pointBorderWidth: 2
                    },
                    {
                        label: 'Minggu Lalu',
                        data: prevDayCounts,
                        borderColor: '#94A3B8',
                        borderDash: [4, 4],
                        fill: false,
                        tension: 0.4,
                        borderWidth: 1.5,
                        pointRadius: 0
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { position: 'top', labels: { usePointStyle: true, boxWidth: 7, font: { size: 9.5 } } } },
                scales: {
                    y: { beginAtZero: true, grid: { color: 'rgba(15, 23, 42, 0.06)' }, ticks: { font: { size: 9 } } },
                    x: { grid: { display: false }, ticks: { font: { size: 8.5 } } }
                }
            }
        });
    }

    // Chart 3: Departement Order (100% Horizontal Stacked Bar)
    kpiDestroyChart('liftDeptStacked');
    const c3 = document.getElementById('kpi-lift-dept-stacked');
    if (c3) {
        kpiSeChartInstances.liftDeptStacked = new Chart(c3.getContext('2d'), {
            type: 'bar',
            data: {
                labels: ['MTD', 'Last Week'],
                datasets: [
                    { label: 'Plant PPA', data: [mtdDeptShare.plant, lwDeptShare.plant], backgroundColor: '#3B82F6', borderRadius: 2 },
                    { label: 'Non Plant PPA', data: [mtdDeptShare.nonPlant, lwDeptShare.nonPlant], backgroundColor: '#7CC4FA', borderRadius: 2 },
                    { label: 'Non PPA', data: [mtdDeptShare.nonPpa, lwDeptShare.nonPpa], backgroundColor: '#FB923C', borderRadius: 2 }
                ]
            },
            options: {
                indexAxis: 'y',
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { position: 'bottom', labels: { usePointStyle: true, boxWidth: 7, font: { size: 9.5 } } } },
                scales: {
                    x: { stacked: true, max: 100, ticks: { callback: v => `${v}%`, font: { size: 8.5 } }, grid: { color: 'rgba(15, 23, 42, 0.06)' } },
                    y: { stacked: true, grid: { display: false }, ticks: { font: { size: 9.5, weight: '600' } } }
                }
            }
        });
    }

    // Chart 4: Distribusi & Total Unit Pie
    kpiDestroyChart('liftUnitPie');
    const c4 = document.getElementById('kpi-lift-unit-pie');
    if (c4) {
        const hasUnitData = unitTypes.some(([, n]) => n > 0);
        kpiSeChartInstances.liftUnitPie = new Chart(c4.getContext('2d'), {
            type: 'pie',
            data: {
                labels: unitTypes.map(([k]) => k),
                datasets: [{
                    data: hasUnitData ? unitTypes.map(([, v]) => v) : [1],
                    backgroundColor: hasUnitData ? unitTypes.map((_, i) => unitColors[i % unitColors.length]) : ['#E5E7EB'],
                    borderWidth: 0
                }]
            },
            options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } }
        });
    }

    // Chart 5: Scheduled vs Unscheduled Bar
    kpiDestroyChart('liftSchBar');
    const c5 = document.getElementById('kpi-lift-sch-bar');
    if (c5) {
        kpiSeChartInstances.liftSchBar = new Chart(c5.getContext('2d'), {
            type: 'bar',
            data: {
                labels: ['SCH (≥ 4 JAM)', 'UNSCH (< 4 JAM)'],
                datasets: [{
                    data: [schCount, unschCount],
                    backgroundColor: ['#10B981', '#F43F5E'],
                    borderRadius: 5,
                    barThickness: 24
                }]
            },
            options: {
                indexAxis: 'y',
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: false } },
                scales: {
                    x: { beginAtZero: true, grid: { color: 'rgba(15, 23, 42, 0.06)' }, ticks: { font: { size: 8.5 } } },
                    y: { grid: { display: false }, ticks: { font: { size: 9, weight: '600' } } }
                }
            }
        });
    }

    // Chart 6: Event by Planning Accuracy (100% Vertical Stacked Bar + Inline % Labels)
    kpiDestroyChart('liftPlanningStacked');
    const c6 = document.getElementById('kpi-lift-planning-stacked');
    if (c6) {
        const segmentLabelPlugin = {
            id: 'liftSegmentLabels',
            afterDatasetsDraw(chart) {
                const { ctx } = chart;
                ctx.save();
                ctx.font = '700 10px Inter, sans-serif';
                ctx.fillStyle = '#FFFFFF';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                chart.data.datasets.forEach((ds, dsIdx) => {
                    const meta = chart.getDatasetMeta(dsIdx);
                    meta.data.forEach((bar, i) => {
                        const val = Number(ds.data[i] || 0);
                        if (val >= 7) {
                            const h = Math.abs(bar.base - bar.y);
                            if (h >= 16) ctx.fillText(`${val.toFixed(1)}%`, bar.x, bar.y + h / 2);
                        }
                    });
                });
                ctx.restore();
            }
        };
        kpiSeChartInstances.liftPlanningStacked = new Chart(c6.getContext('2d'), {
            type: 'bar',
            data: {
                labels: ['%WEEKLY', '%MTD'],
                datasets: [
                    { label: 'NO DELAY', data: [wkDelay.pctNoDelay, mtdDelay.pctNoDelay], backgroundColor: '#16A34A', barThickness: 40 },
                    { label: 'DELAY BY CT', data: [wkDelay.pctDelayCt, mtdDelay.pctDelayCt], backgroundColor: '#EF4444', barThickness: 40 }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { position: 'right', labels: { usePointStyle: true, boxWidth: 7, font: { size: 9 } } }
                },
                scales: {
                    x: { stacked: true, grid: { display: false }, ticks: { font: { size: 9.5, weight: '700' } } },
                    y: { stacked: true, max: 100, ticks: { callback: v => `${v}%`, font: { size: 8.5 } }, grid: { color: 'rgba(15, 23, 42, 0.06)' } }
                }
            },
            plugins: [segmentLabelPlugin]
        });
    }
}

/* ---------------------------------------------------------------------
 * 4. DASHBOARD LT / WT — SIMETRIS SEJAJAR & JUDUL TABEL MERAH (5 ATURAN KPI)
 *    1. Donut Event Job      : Request status SERVICE -> Schedule; selain SERVICE (BD, WASHING REQUEST) -> Unschedule
 *    2. Donut Duration Job   : Total waktu Schedule (schJobs + req SERVICE) vs Unschedule (req selain SERVICE)
 *    3. Donut Durasi Unsch   : Pecah durasi ke 4 kategori dari Request BD/Washing Req (GREASING, ADD OIL, CLEAN AIR CLEANER, WASHING REQUEST)
 *    4. Bar ACH + Tabel PICA : Murni schJobs (tanpa Request, SERVICE, BD) utk 5 kategori + PICA (RAIN, UNSAFE_ACCESS, CROWDED, LT_WT_BD) dari non_ach
 *    5. Pie Opportunity      : Khusus WSC (bukan ROM, bukan Non-Coal, bukan Request) berstatus ACH/ACHIEVED/DONE yang jamStart-jamEnd beririsan
 *                              Shift 1 (11:55-13:10) / Shift 2 (23:55-01:10); SESUAI REGULASI hanya jika adaOperator=YA & unitTurun=YA & unitSwing=YA
 * --------------------------------------------------------------------- */

function isLtWtNonAchStatus(statusRaw) {
    const s = String(statusRaw || '').trim().toUpperCase();
    if (!s || s === '-') return false;
    return /\bNON[\s_\-]?ACH|\bNOT[\s_\-]?ACH|\bNO[\s_\-]?ACH|TIDAK\s*ACH|TIDAK\s*TERCAPAI|BELUM|CANCEL|BATAL|FAIL|TUNDA|NOT\s*DONE/.test(s);
}

function isLtWtAchievedStatus(statusRaw) {
    const s = String(statusRaw || '').trim().toUpperCase();
    if (!s || s === '-') return false;
    if (isLtWtNonAchStatus(s)) return false;
    return /\bACH(IEVED|IEVE)?\b|\bDONE\b|\bSELESAI\b|\bOK\b|\bCLOSE[D]?\b|\bCOMPLET(E|ED)\b|\bTERCAPAI\b|\bSESUAI\b/.test(s);
}

function isLtWtServiceRow(row) {
    const st = String(row.status || '').trim().toUpperCase();
    if (!st || isLtWtNonAchStatus(st) || /LT[\s_\/\-]*WT/i.test(st)) return false;
    return /\b(SERVICE|SERVIS|SRV|PM\s*SERVICE)\b/.test(st);
}

function isLtWtBreakdownRow(row) {
    const st = String(row.status || '').trim().toUpperCase();
    if (!st || isLtWtNonAchStatus(st) || /LT[\s_\/\-]*WT/i.test(st)) return false;
    return /\b(BD|BREAKDOWN|BREAK\s*DOWN)\b/.test(st);
}

function isLtWtWashingRequestRow(row) {
    const st = String(row.status || '').trim().toUpperCase();
    const jj = String(row.jenisJob || '').trim().toUpperCase();
    const pl = String(row.plan || '').trim().toUpperCase();
    const sh = String(row.sourceSheet || '').trim().toUpperCase();
    if (/WASH(ING)?\s*REQ(UEST)?|REQ(UEST)?\s*WASH(ING)?|CUCI\s*REQ(UEST)?/.test(`${st} ${jj} ${pl} ${sh}`)) return true;
    return false;
}

function isLtWtJobRequestRow(row) {
    // Hanya item yang benar-benar berasal dari sheet/job Job Request (Unscheduled).
    // PENTING: Baris status SERVICE/BREAKDOWN/PARKIR di sheet Schedule (Small Track, Big Digger, Air Cleaner,
    // Top Up Oil, Washing Coal/ROM/Non-Coal) adalah bagian dari schJobs, BUKAN Job Request!
    const sheet = String(row.sourceSheet || '').trim().toUpperCase();
    const jj = String(row.jenisJob || '').trim().toUpperCase();
    const pl = String(row.plan || '').trim().toUpperCase();
    const st = String(row.status || '').trim().toUpperCase();
    const noId = String(row.noId || '').trim().toUpperCase();

    if (/\b(JOB\s*REQUEST|REQUEST|REQ|UNSCH|UNSCHEDULE|UNSCHEDULED|UNPLAN|UNPLANNED)\b/.test(sheet)) return true;
    if (/\b(JOB\s*REQUEST|REQUEST|REQ|UNSCH|UNSCHEDULE|UNSCHEDULED|UNPLAN|UNPLANNED)\b/.test(jj)) return true;
    if (/(?:^|[\-_])REQ(?:[\-_]|$)/.test(noId)) return true;
    if (/\b(UNSCH|UNSCHEDULE|UNSCHEDULED|UNPLAN|UNPLANNED|NON[\s\-]?PLAN|REQUEST|JOB\s*REQUEST|DADAK)\b/.test(pl)) return true;
    if (isLtWtWashingRequestRow(row) || /\b(REQUEST|UNSCH|UNSCHEDULE)\b/.test(st)) return true;
    return false;
}

function classifyLtWtScheduleCategory(row) {
    // Prioritaskan sourceSheet, jenisJob, dan kode No ID agar tidak tercampur kata di lokasi/cluster.
    const noId = String(row.noId || '').trim().toUpperCase();
    const primary = `${row.sourceSheet || ''} ${row.jenisJob || ''}`.toUpperCase();

    if (/SMALL\s*TRACK|BIG\s*DIGGER|GREAS|GEMUK/.test(primary) || /\bLT\-GRS\b/.test(noId)) return 'GREASING';
    if (/AIR\s*CLEANER|CLEANER|FILTER/.test(primary) || /\bLT\-CAC\b/.test(noId)) return 'AIR CLEANER';
    if (/TOP\s*UP|TOPUP|ADD\s*OIL|\bOLI\b|\bOIL\b/.test(primary) || /\bLT\-TUO\b/.test(noId)) return 'TOP UP OIL';
    if (/NON[\s_\-]?COAL|\bWSNC\b|\bWNC\b|OVERBURDEN/.test(primary) || /\bWT\-WNC\b/.test(noId)) return 'WASHING NON COAL';
    if (/WASH|CUCI|\bCOAL\b|\bROM\b|\bWSC\b/.test(primary) || /\bWT\-WSC\b/.test(noId)) return 'WASHING COAL';

    const fallback = `${row.plan || ''} ${row.armada || ''}`.toUpperCase();
    if (fallback.includes('WATER') || /\bWT\b|^WT[\s\-0-9]/.test(fallback)) return 'WASHING COAL';
    return 'GREASING';
}

function classifyLtWtUnscheduleBreakdownBucket(row) {
    // Aturan 3: Memecah durasi Unschedule (Job Request selain SERVICE) ke 4 kategori:
    // GREASING, ADD OIL, CLEAN AIR CLEANER, WASHING REQUEST.
    if (isLtWtWashingRequestRow(row)) return 'washingReq';

    const kendala = String(row.temuanKendala || '').toUpperCase();
    const armada = String(row.armada || '').trim().toUpperCase();

    // 1. Cek tag kategori resmi dari laporan BD (...) terlebih dulu agar tidak tercampur catatan di bawahnya
    const bdTagMatch = kendala.match(/BD\s*\(([^)]+)\)/);
    if (bdTagMatch && bdTagMatch[1]) {
        const tag = bdTagMatch[1];
        if (/GREAS(ING)?\s*\/\s*ADJUST|ADJUST\s*TRACK|^GREAS/.test(tag)) return 'greasing';
        if (/ADD\s*OIL|TOP\s*UP|OIL|OLI/.test(tag)) return 'addOil';
        if (/AIR\s*CLEANER|CLEANER/.test(tag)) return 'airCleaner';
        if (/WASH|CUCI/.test(tag)) return 'washingReq';
    }

    // 2. Unit Water Truck (WT...) pada Job Request BD/Washing masuk kelompok WASHING REQUEST
    if (/^WT[\s\-0-9]|\bWT\b|WATER\s*TRUCK/.test(armada)) return 'washingReq';

    // 3. Fallback kata kunci pada jenisJob / temuan / lokasi
    const txt = `${row.jenisJob || ''} ${kendala} ${row.plan || ''} ${row.lokasi || ''}`.toUpperCase();
    if (/WASH|CUCI|KACHER|\bWSC\b|\bWSNC\b/.test(txt)) return 'washingReq';
    if (/AIR\s*CLEANER|CLEAN\s*AIR|CLEANER|FILTER/.test(txt)) return 'airCleaner';
    if (/ADD\s*OIL|TOP\s*UP|TOPUP|\bOLI\b|\bOIL\b|\bHYD\b|COOLANT|COLANT|COLLENT/.test(txt)) return 'addOil';
    if (/GREAS|GEMUK|ADJUST\s*TRACK|\bTRACK\b/.test(txt)) return 'greasing';
    return 'greasing';
}

function classifyLtWtProblem(row) {
    const s = `${row.temuanKendala || ''} ${row.status || ''}`.toUpperCase();
    // Prioritas 1: RAIN (termasuk akses licin / hujan yang tercatat di dalam UNSAFE ACCESS (akses licin / hujan))
    if (/\bRAIN\b|HUJAN|SLIPPERY|LICIN/.test(s)) return 'rain';
    // Prioritas 2: CROWDED (termasuk typo crodit / waktu tidak cukup / tidak sempat / antri)
    if (/CROWD|CRODIT|ANTRI|RAMAI|MACET|SIBUK|PADAT|WAKTU\s*TIDAK\s*(?:SEMPAT|CUKUP)/.test(s)) return 'crowded';
    // Prioritas 3: LT/WT BD/SERVICE
    if (/LT[\s_\/\-]*WT[\s_\/\-]*(BD|SERV|BREAK)|\bLT_WT_BD\b|\bLT\s*BD\b|\bWT\s*BD\b|BREAKDOWN|\bBD\b|SERVICE|RUSAK|REPAIR/.test(s)) return 'bd';
    // Prioritas 4: UNSAFE ACCESS (termasuk tidak ada akses, tebing, sloping, atau fallback Non ACH lainnya)
    if (/UNSAFE[\s_\-]?ACCESS|UNSAFE|AKSES|ACCESS|BAHAYA|AMBLAS|LONGSOR|TEBING|SLOPING|GA\s*ADA\s*DI|TIDAK\s*ADA\s*DI/.test(s)) return 'unsafe';
    return 'unsafe';
}

function isPureWashingCoalWscRow(row) {
    // Khusus Washing Coal (WSC): BUKAN ROM, BUKAN Non-Coal, BUKAN Request, dan berstatus ACH/ACHIEVED/DONE
    if (isLtWtJobRequestRow(row)) return false;
    if (!isLtWtAchievedStatus(row.status)) return false;

    const sheetJob = `${row.sourceSheet || ''} ${row.jenisJob || ''}`.toUpperCase();
    if (/\bROM\b/.test(sheetJob)) return false;
    if (/NON[\s_\-]?COAL|\bWSNC\b|\bWNC\b|OVERBURDEN/.test(sheetJob)) return false;
    if (/\bREQUEST\b|\bUNSCH/.test(sheetJob)) return false;

    const noId = String(row.noId || '').trim().toUpperCase();
    if (/\bWT\-WNC\b/.test(noId)) return false;
    if (/WASH(ING)?\s*COAL|CUCI\s*COAL|\bWSC\b/.test(sheetJob)) return true;
    return classifyLtWtScheduleCategory(row) === 'WASHING COAL';
}

function doesExecutionOverlapOpportunityWindow(startRaw, endRaw) {
    // Jendela Opportunity:
    //   Shift 1: 11:55 (715) - 13:10 (790)
    //   Shift 2: 23:55 (1435) - 01:10 (1510 / 0..70)
    const st = kpiParseTimeToMinutes(startRaw);
    if (st === null) return false;
    const enParsed = kpiParseTimeToMinutes(endRaw);
    const en = enParsed !== null ? enParsed : st;

    const a = st;
    const b = en < st ? (en + 1440) : en;
    const overlaps = (x1, x2, y1, y2) => (x1 <= y2 && x2 >= y1);

    const hitShift1 = overlaps(a, b, 715, 790);
    const hitShift2 = overlaps(a, b, 1435, 1510) || overlaps(a, b, 0, 70);
    return hitShift1 || hitShift2;
}

function normalizeSopYaTidak(rawVal) {
    const s = String(rawVal ?? '').trim().toUpperCase();
    if (!s || s === '-') return '';
    if (/^(TIDAK|TDK|NO|N|FALSE|0|BELUM|BLM|NON|X)$/.test(s)) return 'TIDAK';
    if (/^(YA|YES|Y|ADA|TRUE|1|OK|SESUAI|SUDAH|SDH)$/.test(s)) return 'YA';
    return '';
}

function evaluateLtWtOpportunitySop(row) {
    const noteRaw = String(row.temuanKendala || '').trim();
    const note = noteRaw.toUpperCase();

    const extractTagged = (labelRegex) => {
        const m = note.match(labelRegex);
        if (!m || !m[1]) return '';
        return normalizeSopYaTidak(m[1]);
    };

    // 1. adaOperator
    let adaOperator = normalizeSopYaTidak(row.adaOperator);
    if (!adaOperator) {
        adaOperator = extractTagged(/(?:ADA\s*OPERATOR|ADA\s*OPT|OPERATOR\s*ADA)\s*[:=\-]?\s*(YA|YES|ADA|TIDAK|TDK|NO)\b/);
    }
    if (!adaOperator) {
        if (/TIDAK\s*ADA\s*(OPERATOR|OPT)|TANPA\s*(OPERATOR|OPT)|NO\s*(OPERATOR|OPT)|(OPERATOR|OPT)\s*(TIDAK\s*ADA|KOSONG|ABSEN|BELUM\s*ADA)|TDK\s*ADA\s*(OPERATOR|OPT)/.test(note)) {
            adaOperator = 'TIDAK';
        } else {
            adaOperator = 'YA';
        }
    }

    // 2. unitTurun
    let unitTurun = normalizeSopYaTidak(row.unitTurun);
    if (!unitTurun) {
        unitTurun = extractTagged(/(?:UNIT\s*TURUN)\s*[:=\-]?\s*(YA|YES|TIDAK|TDK|NO)\b/);
    }
    if (!unitTurun) {
        if (/TIDAK\s*(?:BISA\s*)?TURUN|TDK\s*(?:BISA\s*)?TURUN|BELUM\s*TURUN|BLM\s*TURUN|NO\s*TURUN|NON\s*TURUN|MASIH\s*DI\s*ATAS/.test(note)) {
            unitTurun = 'TIDAK';
        } else {
            unitTurun = 'YA';
        }
    }

    // 3. unitSwing — Hanya YA bila secara eksplisit terkonfirmasi SWING/YA (sesuai standar audit SOP Opportunity)
    let unitSwing = normalizeSopYaTidak(row.unitSwing);
    if (!unitSwing) {
        unitSwing = extractTagged(/(?:UNIT\s*SWING)\s*[:=\-]?\s*(YA|YES|TIDAK|TDK|NO)\b/);
    }
    if (!unitSwing) {
        if (/TIDAK\s*(?:BISA\s*|MAU\s*)?SWING|TDK\s*(?:BISA\s*|MAU\s*)?SWING|BELUM\s*SWING|BLM\s*SWING|NO\s*SWING|NON\s*SWING|GAGAL\s*SWING/.test(note)) {
            unitSwing = 'TIDAK';
        } else if (/\bSWING\b/.test(note)) {
            unitSwing = 'YA';
        } else {
            unitSwing = 'TIDAK';
        }
    }

    // SESUAI REGULASI hanya jika ketiganya bernilai YA
    const compliant = (adaOperator === 'YA' && unitTurun === 'YA' && unitSwing === 'YA');
    return { adaOperator, unitTurun, unitSwing, compliant };
}

function renderKpiSeLtWtDashboard() {
    const host = document.getElementById('kpi-se-panel-ltwt');
    if (!host) return;

    const { allWeeks, selectedWeek } = kpiGetSelectedWeekContext();
    const allRows = kpiGetOpsLtWtRows();
    const weekRows = allRows.filter(r => kpiIsInWeek(kpiGetLtWtRowDateIso(r), selectedWeek));
    const latestDataWeek = (weekRows.length === 0 && allRows.length > 0)
        ? kpiFindLatestWeekWithData(allRows, kpiGetLtWtRowDateIso, allWeeks)
        : null;

    const catKeys = ['WASHING COAL', 'WASHING NON COAL', 'GREASING', 'AIR CLEANER', 'TOP UP OIL'];
    const catMatrixMeta = [
        { key: 'GREASING', label: 'GREASING (Unit Small dan Big Digger)' },
        { key: 'AIR CLEANER', label: 'CLEAN AIR CLEANER' },
        { key: 'TOP UP OIL', label: 'TOP UP OIL' },
        { key: 'WASHING COAL', label: 'WASHING COAL (Coal dan ROM)' },
        { key: 'WASHING NON COAL', label: 'WASHING NON COAL' }
    ];
    const catStats = {};
    catKeys.forEach(k => { catStats[k] = { total: 0, done: 0, rain: 0, unsafe: 0, crowded: 0, bd: 0 }; });

    let schEvent = 0; let unschEvent = 0;
    let schMins = 0; let unschMins = 0;
    const unschBreak = { greasing: 0, addOil: 0, airCleaner: 0, washingReq: 0 };
    const oppRows = [];
    const oppSeenKeys = new Set();

    weekRows.forEach(r => {
        const mins = kpiParseDurationToMinutes(r.durasi, r.start, r.end);
        const isReq = isLtWtJobRequestRow(r);
        const isSrv = isLtWtServiceRow(r);

        if (isReq) {
            if (isSrv) {
                // Aturan 1 & 2: Job Request berstatus SERVICE masuk ke kelompok Schedule (Event & Durasi),
                // namun TIDAK masuk schJobs (Aturan 4: Bar Chart ACH KPI Schedule & PICA).
                schEvent++;
                schMins += mins;
            } else {
                // Aturan 1 & 2: Job Request selain SERVICE (BD, WASHING REQUEST, dll.) masuk Unschedule.
                unschEvent++;
                unschMins += mins;

                // Aturan 3: Donut Durasi Unschedule memecah seluruh durasi unschedule (BD & WASHING REQUEST)
                // ke 4 kategori: GREASING, ADD OIL, CLEAN AIR CLEANER, WASHING REQUEST.
                const bucket = classifyLtWtUnscheduleBreakdownBucket(r);
                if (unschBreak[bucket] !== undefined) {
                    unschBreak[bucket] += mins;
                }
            }
            return;
        }

        // Murni schJobs (dari 7 sheet Schedule: Small Track, Big Digger, Air Cleaner, Top Up Oil, Washing Coal/ROM/Non-Coal)
        const isNonAch = isLtWtNonAchStatus(r.status);
        if (!isNonAch) {
            schEvent++;
        }
        schMins += mins;

        // Aturan 4: Bar Chart ACH KPI Schedule + Tabel KPI & PICA
        // Status ACHIEVED, PARKIR, SERVICE, dan BREAKDOWN pada sheet Schedule tidak dihitung gagal;
        // HANYA item berstatus NON_ACH yang mengurangi ACH% dan masuk matriks kendala PICA.
        const cat = classifyLtWtScheduleCategory(r);
        if (catStats[cat]) {
            catStats[cat].total++;
            if (!isNonAch) {
                catStats[cat].done++;
            } else {
                const prob = classifyLtWtProblem(r) || 'unsafe';
                if (catStats[cat][prob] !== undefined) {
                    catStats[cat][prob]++;
                }
            }
        }

        // Aturan 5: Pie Chart Opportunity — khusus WSC (bukan ROM, bukan Non-Coal, bukan Request)
        // berstatus ACH/ACHIEVED/DONE yang jamStart-jamEnd beririsan jendela Opportunity (ketat per week terpilih & bebas duplikat)
        const oppDateIso = kpiGetLtWtRowDateIso(r);
        if (oppDateIso && kpiIsInWeek(oppDateIso, selectedWeek) && isPureWashingCoalWscRow(r) && doesExecutionOverlapOpportunityWindow(r.start, r.end)) {
            const noIdNorm = String(r.noId || '').trim().toUpperCase();
            const oppDedupKey = (noIdNorm && noIdNorm !== '-')
                ? `id::${noIdNorm}`
                : `${oppDateIso}|${String(r.cluster || r.lokasi || '').trim().toUpperCase()}|${String(r.armada || '').trim().toUpperCase()}|${String(r.noUnit || '').trim().toUpperCase()}|${String(r.start || '').trim()}|${String(r.end || '').trim()}`;
            if (oppSeenKeys.has(oppDedupKey)) return;
            oppSeenKeys.add(oppDedupKey);

            const sop = evaluateLtWtOpportunitySop(r);
            oppRows.push({
                tanggal: oppDateIso,
                cluster: r.cluster || r.lokasi || '-',
                unitWt: r.armada || '-',
                unitCoal: r.noUnit || '-',
                start: r.start || '-',
                finish: r.end || '-',
                compliant: sop.compliant,
                adaOperator: sop.adaOperator,
                unitTurun: sop.unitTurun,
                unitSwing: sop.unitSwing
            });
        }
    });

    const picaTotals = catMatrixMeta.reduce((acc, item) => {
        const st = catStats[item.key];
        acc.rain += st.rain;
        acc.unsafe += st.unsafe;
        acc.crowded += st.crowded;
        acc.bd += st.bd;
        acc.total += (st.rain + st.unsafe + st.crowded + st.bd);
        return acc;
    }, { rain: 0, unsafe: 0, crowded: 0, bd: 0, total: 0 });

    // Urutkan tabel PICA Opportunity terbaru dulu
    oppRows.sort((a, b) => String(b.tanggal || '').localeCompare(String(a.tanggal || '')) || String(b.start || '').localeCompare(String(a.start || '')));

    const catPcts = catKeys.map(k => {
        const st = catStats[k];
        return st.total > 0 ? Number(((st.done / st.total) * 100).toFixed(1)) : 0;
    });
    const paretoEntries = catKeys.map((k, idx) => {
        const st = catStats[k];
        const pctOf = (n) => st.total > 0 ? Number(((n / st.total) * 100).toFixed(1)) : 0;
        const rainPct = pctOf(st.rain);
        const unsafePct = pctOf(st.unsafe);
        const crowdedPct = pctOf(st.crowded);
        const bdPct = pctOf(st.bd);
        const totalPct = Number((rainPct + unsafePct + crowdedPct + bdPct).toFixed(2));
        return { key: k, origIdx: idx, rainPct, unsafePct, crowdedPct, bdPct, totalPct };
    }).sort((a, b) => (b.totalPct - a.totalPct) || (a.origIdx - b.origIdx));

    const activeThemeKey = document.documentElement.getAttribute('data-pantau-theme') || '';
    const isDarkTheme = activeThemeKey === 'obsidian-glass';
    // Palet gradasi merah PICA Pareto (adaptif terang & gelap)
    const paretoColors = isDarkTheme
        ? { bd: '#FECACA', crowded: '#F87171', unsafe: '#DC2626', rain: '#991B1B' }
        : (activeThemeKey === 'soft-pastel'
            ? { bd: '#FCA5A5', crowded: '#F87171', unsafe: '#DC2626', rain: '#991B1B' }
            : { bd: '#FCA5A5', crowded: '#EF4444', unsafe: '#B91C1C', rain: '#7F1D1D' });

    const anyBelowTarget = catPcts.some((v, idx) => catStats[catKeys[idx]].total > 0 && v < 95);
    const totalEvents = schEvent + unschEvent;
    const schEventPct = totalEvents > 0 ? Math.round((schEvent / totalEvents) * 100) : 0;
    const totalMins = schMins + unschMins;
    const schDurPct = totalMins > 0 ? Math.round((schMins / totalMins) * 100) : 0;

    const unschTotalBreak = unschBreak.greasing + unschBreak.addOil + unschBreak.airCleaner + unschBreak.washingReq;
    const dominantUnsch = [
        { label: 'GREASING', mins: unschBreak.greasing },
        { label: 'ADD OIL', mins: unschBreak.addOil },
        { label: 'AIR CLEANER', mins: unschBreak.airCleaner },
        { label: 'WASHING', mins: unschBreak.washingReq }
    ].sort((a, b) => b.mins - a.mins)[0];
    const dominantUnschPct = unschTotalBreak > 0 ? Math.round((dominantUnsch.mins / unschTotalBreak) * 100) : 0;

    const oppCompliant = oppRows.filter(o => o.compliant).length;
    const oppNonCompliant = oppRows.length - oppCompliant;
    const oppPctOk = oppRows.length > 0 ? Math.round((oppCompliant / oppRows.length) * 100) : 0;
    const oppPctNo = oppRows.length > 0 ? (100 - oppPctOk) : 0;

    const formatDateSlash = (iso) => {
        if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso || '-';
        const [y, m, d] = iso.split('-');
        return `${d}/${m}/${y}`;
    };

    host.innerHTML = `
        <div class="kpi-screenshot-sheet space-y-3.5">
            <!-- Header Ringkas Merah -->
            <div class="flex flex-wrap items-center justify-between gap-2 px-0.5">
                <div class="flex items-center gap-2">
                    <span class="px-2.5 py-0.5 rounded-full bg-gradient-to-r from-[#991B1B] to-[#DC2626] text-white text-[9.5px] font-extrabold uppercase tracking-wider shadow-xs">Dashboard LT / WT</span>
                    <span class="text-[11px] font-bold text-gray-700">${escapeHtml(selectedWeek.label || 'Weekly')}${selectedWeek.shortRange ? ` (${escapeHtml(selectedWeek.shortRange)})` : ''}</span>
                </div>
                <div class="flex flex-wrap items-center gap-2">
                    <span class="text-[10px] text-gray-500 font-medium">Sumber: Operasional SE &bull; LT/WT (${weekRows.length} Event${allRows.length > weekRows.length ? ` • Total ${allRows.length}` : ''})</span>
                    ${latestDataWeek && latestDataWeek.key !== selectedWeek.key ? `<button type="button" onclick="kpiJumpToWeekKey('${escapeHtml(latestDataWeek.key)}')" class="px-2 py-0.5 rounded-full bg-red-50 hover:bg-red-100 text-[#B91C1C] border border-red-200 text-[9.5px] font-bold transition-colors">Lihat Data Terbaru (${escapeHtml(latestDataWeek.label)})</button>` : ''}
                </div>
            </div>

            <!-- BAGIAN A: KIRI (8 KOLOM: TABEL SCHEDULE + ACH. KPI SCHEDULE & PICA PARETO SEJAJAR) + KANAN (4 KOLOM: 3 DONUT MENYESUAIKAN TINGGI) -->
            <div class="grid grid-cols-1 xl:grid-cols-12 gap-3 items-stretch">
                <!-- Kiri (8 kolom): Tabel Schedule di atas + ACH. KPI SCHEDULE & PICA PARETO sejajar di bawah -->
                <div class="xl:col-span-8 flex flex-col gap-3 min-w-0">
                    <!-- 1. Tabel Matrix Schedule & Problem LT/WT (Font +50%) -->
                    <div class="rounded-xl bg-white border border-red-200/70 shadow-2xs overflow-hidden">
                        <div class="overflow-x-auto">
                            <table class="kpi-red-table w-full text-left border-collapse text-[15px] min-w-[740px]">
                                <thead>
                                    <tr class="text-[13.5px] uppercase">
                                        <th rowspan="2" class="py-3 px-4 text-[19px] leading-tight tracking-wide" style="font-size: 19px;">Schedule</th>
                                        <th colspan="2" class="py-2 px-3 text-center">ACH. KPI LT/WT</th>
                                        <th colspan="4" class="py-2 px-3 text-center">Problem LT/WT (%)</th>
                                    </tr>
                                    <tr class="kpi-red-subhead text-[12.5px] uppercase">
                                        <th class="py-2 px-2.5 text-center">Target</th>
                                        <th class="py-2 px-2.5 text-center">ACH.</th>
                                        <th class="py-2 px-2.5 text-center">Rain (%)</th>
                                        <th class="py-2 px-2.5 text-center">Unsafe Access (%)</th>
                                        <th class="py-2 px-2.5 text-center">Crowded (%)</th>
                                        <th class="py-2 px-2.5 text-center">LT/WT BD/Service (%)</th>
                                    </tr>
                                </thead>
                                <tbody class="divide-y divide-gray-100">
                                    ${catMatrixMeta.map(item => {
        const st = catStats[item.key];
        const ach = st.total > 0 ? (st.done / st.total) * 100 : 0;
        const pPct = (n) => st.total > 0 ? ((n / st.total) * 100).toFixed(1) : '0.0';
        const achBadge = st.total === 0
            ? 'bg-gray-100 text-gray-500 border-gray-200'
            : (ach >= 95 ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-red-50 text-red-700 border-red-200');
        return `
                                            <tr class="hover:bg-red-50/20">
                                                <td class="py-2.5 px-4 font-bold text-gray-800 whitespace-nowrap">${escapeHtml(item.label)}</td>
                                                <td class="py-2.5 px-2.5 text-center font-mono font-semibold text-gray-600">95.0%</td>
                                                <td class="py-2.5 px-2.5 text-center">
                                                    <span class="inline-block px-2.5 py-0.5 rounded-md border font-mono font-extrabold text-[15px] ${achBadge}">${ach.toFixed(1)}%</span>
                                                </td>
                                                <td class="py-2.5 px-2.5 text-center font-mono font-bold ${st.rain ? 'bg-red-50/70 text-red-600' : 'text-gray-400'}">${pPct(st.rain)}%</td>
                                                <td class="py-2.5 px-2.5 text-center font-mono font-bold ${st.unsafe ? 'bg-amber-50/80 text-amber-700' : 'text-gray-400'}">${pPct(st.unsafe)}%</td>
                                                <td class="py-2.5 px-2.5 text-center font-mono font-bold ${st.crowded ? 'bg-purple-50/70 text-purple-700' : 'text-gray-400'}">${pPct(st.crowded)}%</td>
                                                <td class="py-2.5 px-2.5 text-center font-mono font-bold ${st.bd ? 'bg-sky-50/70 text-blue-700' : 'text-gray-400'}">${pPct(st.bd)}%</td>
                                            </tr>
                                        `;
    }).join('')}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    <!-- 2. ACH. KPI SCHEDULE (Kiri) + PICA PARETO Merah (Kanan) — Sejajar dengan lebar Tabel Schedule -->
                    <div class="grid grid-cols-1 lg:grid-cols-2 gap-3 flex-1 items-stretch">
                        <!-- Kiri: ACH. KPI SCHEDULE -->
                        <div class="rounded-xl bg-white border border-gray-200/90 p-3.5 shadow-2xs flex flex-col justify-between min-w-0">
                            <div class="flex flex-wrap items-center justify-between gap-1.5 mb-2">
                                <div class="min-w-0">
                                    <p class="text-[11px] font-extrabold uppercase tracking-wide text-gray-800">ACH. KPI SCHEDULE</p>
                                    <p class="text-[9px] text-gray-500">Realisasi persentase ketercapaian per kategori jadwal</p>
                                </div>
                                <span class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-red-50 border border-red-200 text-[9px] font-bold text-red-600 shrink-0">
                                    <span class="w-2.5 border-t-2 border-dashed border-red-500"></span>
                                    Target 95%
                                </span>
                            </div>
                            <div class="relative flex-1 min-h-[210px] w-full">
                                <canvas id="kpi-ltwt-schedule-bar"></canvas>
                            </div>
                            <div class="mt-2 pt-2 border-t border-gray-100 flex flex-wrap items-center justify-between gap-1.5 text-[9px]">
                                <span class="text-gray-500">*Merah = belum capai target 95%</span>
                                <span class="font-bold ${anyBelowTarget ? 'text-red-600' : 'text-emerald-700'}">
                                    Status: ${weekRows.length === 0 ? 'Belum Ada Data' : (anyBelowTarget ? 'Di Bawah Target' : 'Tercapai (≥ 95%)')}
                                </span>
                            </div>
                        </div>

                        <!-- Kanan: PICA PARETO (Batang Merah Gradasi + Tabel Persentase Sejajar 1:1, Urut Tertinggi -> Terkecil) -->
                        <div class="rounded-xl bg-white border border-gray-200/90 p-3.5 shadow-2xs flex flex-col justify-between min-w-0">
                            <div class="flex flex-wrap items-center justify-between gap-1.5 mb-2">
                                <div class="min-w-0">
                                    <p class="text-[11px] font-extrabold uppercase tracking-wide text-gray-800">PICA PARETO</p>
                                    <p class="text-[9px] text-gray-500">Kendala tertinggi ke terendah (kiri ke kanan)</p>
                                </div>
                                <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-50 border border-red-200 text-[9px] font-bold text-red-600 shrink-0">
                                    <i class="fa-solid fa-arrow-down-wide-short text-[8.5px]"></i>
                                    Tertinggi &rarr; Terkecil
                                </span>
                            </div>
                            <div class="overflow-x-auto flex-1 flex flex-col justify-end">
                                <div class="min-w-[360px] w-full">
                                    <div class="relative h-40 w-full">
                                        <canvas id="kpi-ltwt-pica-pareto"></canvas>
                                    </div>
                                    <table class="pica-pareto-table w-full table-fixed border-collapse text-[8.5px]">
                                        <colgroup>
                                            <col style="width: 132px;">
                                            ${paretoEntries.map(() => '<col>').join('')}
                                        </colgroup>
                                        <thead>
                                            <tr class="bg-gray-50/80 text-[7.5px] font-extrabold uppercase text-gray-800">
                                                <th class="pica-pareto-corner py-1 px-1.5 border border-gray-200/90 text-left"></th>
                                                ${paretoEntries.map(e => `<th class="py-1 px-0.5 border border-gray-200/90 text-center leading-tight break-words">${escapeHtml(e.key)}</th>`).join('')}
                                            </tr>
                                        </thead>
                                        <tbody>
                                            <tr>
                                                <td class="py-1 px-1.5 border border-gray-200/90 font-bold text-gray-700 whitespace-nowrap text-[8px]">
                                                    <span class="inline-block w-2 h-2 rounded-[2px] mr-1 align-middle" style="background:${paretoColors.bd};"></span>LT/WT BD/SERVICE (Qty)
                                                </td>
                                                ${paretoEntries.map(e => `<td class="py-1 px-0.5 border border-gray-200/90 text-center font-mono font-bold ${e.bdPct > 0 ? 'text-red-600' : 'text-gray-500'}">${e.bdPct.toFixed(1)}%</td>`).join('')}
                                            </tr>
                                            <tr>
                                                <td class="py-1 px-1.5 border border-gray-200/90 font-bold text-gray-700 whitespace-nowrap text-[8px]">
                                                    <span class="inline-block w-2 h-2 rounded-[2px] mr-1 align-middle" style="background:${paretoColors.crowded};"></span>CROWDED
                                                </td>
                                                ${paretoEntries.map(e => `<td class="py-1 px-0.5 border border-gray-200/90 text-center font-mono font-bold ${e.crowdedPct > 0 ? 'text-red-600' : 'text-gray-500'}">${e.crowdedPct.toFixed(1)}%</td>`).join('')}
                                            </tr>
                                            <tr>
                                                <td class="py-1 px-1.5 border border-gray-200/90 font-bold text-gray-700 whitespace-nowrap text-[8px]">
                                                    <span class="inline-block w-2 h-2 rounded-[2px] mr-1 align-middle" style="background:${paretoColors.unsafe};"></span>UNSAFE ACCESS
                                                </td>
                                                ${paretoEntries.map(e => `<td class="py-1 px-0.5 border border-gray-200/90 text-center font-mono font-bold ${e.unsafePct > 0 ? 'text-red-700' : 'text-gray-500'}">${e.unsafePct.toFixed(1)}%</td>`).join('')}
                                            </tr>
                                            <tr>
                                                <td class="py-1 px-1.5 border border-gray-200/90 font-bold text-gray-700 whitespace-nowrap text-[8px]">
                                                    <span class="inline-block w-2 h-2 rounded-[2px] mr-1 align-middle" style="background:${paretoColors.rain};"></span>RAIN
                                                </td>
                                                ${paretoEntries.map(e => `<td class="py-1 px-0.5 border border-gray-200/90 text-center font-mono font-bold ${e.rainPct > 0 ? 'text-red-800' : 'text-gray-500'}">${e.rainPct.toFixed(1)}%</td>`).join('')}
                                            </tr>
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                <!-- Kanan (4 kolom): 3 Kartu Donut Tetap di Tempat & Menyesuaikan Tinggi Penuh Sejajar Kiri -->
                <div class="xl:col-span-4 flex flex-col gap-3 h-full">
                    <!-- Kartu 1: EVENT JOB LT/WT -->
                    <div class="rounded-xl bg-white border border-gray-200/90 p-3.5 shadow-2xs flex-1 flex flex-col justify-between">
                        <div class="flex items-center justify-between gap-2 mb-2">
                            <span class="text-[10px] font-extrabold uppercase text-gray-800 flex items-center gap-1.5">
                                <span class="w-2 h-2 rounded-full bg-red-600"></span>Event Job LT/WT
                            </span>
                            <span class="text-[9.5px] font-semibold text-gray-500">Total Event: ${totalEvents.toLocaleString('id-ID')}</span>
                        </div>
                        <div class="flex items-center gap-3 my-auto">
                            <div class="relative w-24 h-24 shrink-0">
                                <canvas id="kpi-ltwt-event-donut"></canvas>
                                <div class="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                                    <span class="text-sm font-black text-[#1E3A8A] leading-none">${schEventPct}%</span>
                                    <span class="text-[7px] font-bold uppercase text-gray-500 mt-0.5">Schedule</span>
                                </div>
                            </div>
                            <div class="flex-1 min-w-0 rounded-lg overflow-hidden border border-red-100">
                                <table class="kpi-red-table w-full text-[9.5px] border-collapse">
                                    <thead>
                                        <tr class="text-[8.5px] uppercase">
                                            <th class="py-1.5 px-2 text-left">Category | Event</th>
                                            <th class="py-1.5 px-2 text-right"></th>
                                        </tr>
                                    </thead>
                                    <tbody class="divide-y divide-gray-100">
                                        <tr><td class="py-1.5 px-2 font-bold text-gray-700">SCHEDULE</td><td class="py-1.5 px-2 text-right font-mono font-extrabold text-red-700">${schEvent.toLocaleString('id-ID')}</td></tr>
                                        <tr><td class="py-1.5 px-2 font-bold text-gray-700">UNSCHEDULE</td><td class="py-1.5 px-2 text-right font-mono font-extrabold text-orange-600">${unschEvent.toLocaleString('id-ID')}</td></tr>
                                        <tr class="bg-red-50/40 font-extrabold"><td class="py-1.5 px-2 text-gray-800">TOTAL EVENT</td><td class="py-1.5 px-2 text-right font-mono text-gray-900">${totalEvents.toLocaleString('id-ID')} Event</td></tr>
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>

                    <!-- Kartu 2: DURATION JOB (HRS) -->
                    <div class="rounded-xl bg-white border border-gray-200/90 p-3.5 shadow-2xs flex-1 flex flex-col justify-between">
                        <div class="flex items-center justify-between gap-2 mb-2">
                            <span class="text-[10px] font-extrabold uppercase text-gray-800 flex items-center gap-1.5">
                                <span class="w-2 h-2 rounded-full bg-red-600"></span>Duration Job (Hrs)
                            </span>
                            <span class="text-[9.5px] font-semibold text-gray-500">Total: ${kpiFormatMinutesToJm(totalMins)}</span>
                        </div>
                        <div class="flex items-center gap-3 my-auto">
                            <div class="relative w-24 h-24 shrink-0">
                                <canvas id="kpi-ltwt-duration-donut"></canvas>
                                <div class="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                                    <span class="text-sm font-black text-[#1E3A8A] leading-none">${schDurPct}%</span>
                                    <span class="text-[7px] font-bold uppercase text-gray-500 mt-0.5">Schedule</span>
                                </div>
                            </div>
                            <div class="flex-1 min-w-0 rounded-lg overflow-hidden border border-red-100">
                                <table class="kpi-red-table w-full text-[9.5px] border-collapse">
                                    <thead>
                                        <tr class="text-[8.5px] uppercase">
                                            <th class="py-1.5 px-2 text-left">Category | Duration (Hrs)</th>
                                            <th class="py-1.5 px-2 text-right"></th>
                                        </tr>
                                    </thead>
                                    <tbody class="divide-y divide-gray-100">
                                        <tr><td class="py-1.5 px-2 font-bold text-gray-700">SCHEDULE</td><td class="py-1.5 px-2 text-right font-mono font-extrabold text-red-700">${kpiFormatMinutesToJm(schMins)}</td></tr>
                                        <tr><td class="py-1.5 px-2 font-bold text-gray-700">UNSCHEDULE</td><td class="py-1.5 px-2 text-right font-mono font-extrabold text-orange-600">${kpiFormatMinutesToJm(unschMins)}</td></tr>
                                        <tr class="bg-red-50/40 font-extrabold"><td class="py-1.5 px-2 text-gray-800">TOTAL DURASI</td><td class="py-1.5 px-2 text-right font-mono text-gray-900">${kpiFormatMinutesToJm(totalMins)}</td></tr>
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>

                    <!-- Kartu 3: DURASI UNSCHEDULE LT/WT -->
                    <div class="rounded-xl bg-white border border-gray-200/90 p-3.5 shadow-2xs flex-1 flex flex-col justify-between">
                        <div class="flex items-center justify-between gap-2 mb-2">
                            <span class="text-[10px] font-extrabold uppercase text-gray-800 flex items-center gap-1.5">
                                <span class="w-2 h-2 rounded-full bg-red-600"></span>Durasi Unschedule LT/WT
                            </span>
                            <span class="text-[9.5px] font-semibold text-gray-500">Total: ${kpiFormatMinutesToJamMenit(unschTotalBreak)}</span>
                        </div>
                        <div class="flex items-center gap-3 my-auto">
                            <div class="relative w-24 h-24 shrink-0">
                                <canvas id="kpi-ltwt-unsch-donut"></canvas>
                                <div class="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center px-1">
                                    <span class="text-sm font-black text-orange-600 leading-none">${dominantUnschPct}%</span>
                                    <span class="text-[6.5px] font-bold uppercase text-gray-500 mt-0.5 truncate max-w-full">${escapeHtml(dominantUnsch.label)}</span>
                                </div>
                            </div>
                            <div class="flex-1 min-w-0 rounded-lg overflow-hidden border border-red-100">
                                <table class="kpi-red-table w-full text-[9px] border-collapse">
                                    <thead>
                                        <tr class="text-[8px] uppercase">
                                            <th class="py-1.5 px-2 text-left">Job | Durasi</th>
                                            <th class="py-1.5 px-2 text-right"></th>
                                        </tr>
                                    </thead>
                                    <tbody class="divide-y divide-gray-100">
                                        <tr><td class="py-1 px-2 font-bold text-gray-700">GREASING</td><td class="py-1 px-2 text-right font-mono font-bold text-red-700">${kpiFormatMinutesToJamMenit(unschBreak.greasing)}</td></tr>
                                        <tr><td class="py-1 px-2 font-bold text-gray-700">ADD OIL</td><td class="py-1 px-2 text-right font-mono font-bold text-orange-600">${kpiFormatMinutesToJamMenit(unschBreak.addOil)}</td></tr>
                                        <tr><td class="py-1 px-2 font-bold text-gray-700">CLEAN AIR CLEANER</td><td class="py-1 px-2 text-right font-mono font-bold text-sky-700">${kpiFormatMinutesToJamMenit(unschBreak.airCleaner)}</td></tr>
                                        <tr><td class="py-1 px-2 font-bold text-gray-700">WASHING REQUEST</td><td class="py-1 px-2 text-right font-mono font-bold text-cyan-700">${kpiFormatMinutesToJamMenit(unschBreak.washingReq)}</td></tr>
                                        <tr class="bg-red-50/40 font-extrabold"><td class="py-1 px-2 text-gray-800">TOTAL DURASI</td><td class="py-1 px-2 text-right font-mono text-gray-900">${kpiFormatMinutesToJamMenit(unschTotalBreak)}</td></tr>
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            <!-- BAGIAN A3: PICA — RINGKASAN MATRIKS KENDALA SCHEDULE LT & WT (HEADER & FOOTER MERAH EKSEKUTIF) -->
            <div class="rounded-xl bg-white border border-red-200/80 shadow-2xs overflow-hidden">
                <div class="px-4 py-2.5 bg-gradient-to-r from-[#991B1B] via-[#B91C1C] to-[#DC2626] text-white border-b border-red-700/40 flex flex-wrap items-center justify-between gap-2">
                    <span class="text-[11px] font-extrabold text-white flex items-center gap-1.5">
                        <i class="fa-solid fa-triangle-exclamation text-amber-200"></i>
                        PICA &mdash; Ringkasan Matriks Kendala Schedule LT &amp; WT
                    </span>
                    <span class="px-2.5 py-0.5 rounded-full bg-white/15 border border-white/25 text-[9.5px] font-bold text-white">Matriks Kendala Schedule</span>
                </div>
                <div class="overflow-x-auto">
                    <table class="kpi-red-table w-full text-left border-collapse text-[10.5px] min-w-[640px]">
                        <thead>
                            <tr class="kpi-red-subhead text-[9px] font-extrabold uppercase tracking-wider">
                                <th class="py-2 px-3 text-center w-10">No</th>
                                <th class="py-2 px-3">Scheduled</th>
                                <th class="py-2 px-2.5 text-center">Rain</th>
                                <th class="py-2 px-2.5 text-center">Unsafe Access</th>
                                <th class="py-2 px-2.5 text-center">Crowded</th>
                                <th class="py-2 px-2.5 text-center">LT/WT BD/Service</th>
                                <th class="py-2 px-3 text-center">Total</th>
                            </tr>
                        </thead>
                        <tbody class="divide-y divide-gray-100">
                            ${catMatrixMeta.map((item, idx) => {
        const st = catStats[item.key];
        const rowTotal = st.rain + st.unsafe + st.crowded + st.bd;
        return `
                                    <tr class="hover:bg-red-50/20">
                                        <td class="py-2 px-3 text-center font-mono font-semibold text-gray-500">${idx + 1}</td>
                                        <td class="py-2 px-3 font-extrabold text-gray-800 uppercase whitespace-nowrap">${escapeHtml(item.label)}</td>
                                        <td class="py-2 px-2.5 text-center font-mono font-bold ${st.rain ? 'bg-red-50/70 text-red-600' : 'text-gray-400'}">${st.rain}</td>
                                        <td class="py-2 px-2.5 text-center font-mono font-bold ${st.unsafe ? 'bg-amber-50/80 text-amber-700' : 'text-gray-400'}">${st.unsafe}</td>
                                        <td class="py-2 px-2.5 text-center font-mono font-bold ${st.crowded ? 'bg-purple-50/70 text-purple-700' : 'text-gray-400'}">${st.crowded}</td>
                                        <td class="py-2 px-2.5 text-center font-mono font-bold ${st.bd ? 'bg-sky-50/70 text-blue-700' : 'text-gray-400'}">${st.bd}</td>
                                        <td class="py-2 px-3 text-center font-mono font-extrabold ${rowTotal ? 'text-gray-900' : 'text-gray-400'}">${rowTotal}</td>
                                    </tr>
                                `;
    }).join('')}
                        </tbody>
                        <tfoot>
                            <tr class="kpi-red-foot font-extrabold text-white">
                                <td colspan="2" class="py-2.5 px-3 text-right uppercase text-[10px] tracking-wide text-white">Total Kasus Kendala (PICA)</td>
                                <td class="py-2.5 px-2.5 text-center font-mono text-white">${picaTotals.rain}</td>
                                <td class="py-2.5 px-2.5 text-center font-mono text-white">${picaTotals.unsafe}</td>
                                <td class="py-2.5 px-2.5 text-center font-mono text-white">${picaTotals.crowded}</td>
                                <td class="py-2.5 px-2.5 text-center font-mono text-white">${picaTotals.bd}</td>
                                <td class="py-2.5 px-3 text-center font-mono text-white">${picaTotals.total} <span class="text-[9.5px] font-bold text-white/90">unit</span></td>
                            </tr>
                        </tfoot>
                    </table>
                </div>
            </div>

            <!-- BAGIAN B: WASHING COAL OPPORTUNITY & KEPATUHAN REGULASI + PICA (JUDUL MERAH) -->
            <div class="rounded-xl bg-white border border-gray-200/90 p-4 shadow-2xs space-y-4">
                <div class="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-gray-100">
                    <div class="flex items-center gap-2.5 min-w-0">
                        <span class="px-2.5 py-1 rounded-full bg-gradient-to-r from-[#991B1B] to-[#DC2626] text-white text-[9px] font-extrabold uppercase tracking-wider shrink-0 shadow-xs">Opportunity</span>
                        <div class="min-w-0">
                            <p class="text-[11px] font-extrabold text-gray-800 truncate">Washing Coal Opportunity &amp; Kepatuhan Regulasi Jam Operasi</p>
                            <p class="text-[9px] text-gray-500 truncate">Monitoring pencucian saat pergantian shift &amp; jeda operasional (Opportunity Windows)</p>
                        </div>
                    </div>
                    <div class="flex flex-wrap items-center gap-1.5 text-[9px] font-bold">
                        <span class="px-2.5 py-1 rounded-full bg-gray-100 border border-gray-200 text-gray-700">${escapeHtml(selectedWeek.label || 'Weekly')}${selectedWeek.shortRange ? ` (${escapeHtml(selectedWeek.shortRange)})` : ''}</span>
                        <span class="px-2.5 py-1 rounded-full bg-red-50 border border-red-200 text-[#991B1B]">Shift 1: 11:55 - 13:10</span>
                        <span class="px-2.5 py-1 rounded-full bg-rose-50 border border-rose-200 text-[#991B1B]">Shift 2: 23:55 - 01:10</span>
                    </div>
                </div>

                <!-- Pie + Tabel Opportunity Summary -->
                <div class="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                    <div class="md:col-span-5 flex flex-col items-center">
                        <div class="relative w-36 h-36">
                            <canvas id="kpi-ltwt-opp-pie"></canvas>
                        </div>
                        <div class="flex flex-wrap items-center justify-center gap-3 mt-2 text-[9.5px] font-bold">
                            <span class="flex items-center gap-1 text-gray-700"><span class="w-2.5 h-2.5 rounded-xs bg-[#16A34A]"></span>SESUAI REGULASI (${oppPctOk}%)</span>
                            <span class="flex items-center gap-1 text-gray-700"><span class="w-2.5 h-2.5 rounded-xs bg-[#C2410C]"></span>TIDAK SESUAI REGULASI (${oppPctNo}%)</span>
                        </div>
                    </div>
                    <div class="md:col-span-7">
                        <div class="rounded-xl overflow-hidden border border-red-200/70">
                            <table class="kpi-red-table w-full text-left border-collapse text-[10.5px]">
                                <thead>
                                    <tr class="text-[9px] uppercase">
                                        <th class="py-2 px-3">Opportunity</th>
                                        <th class="py-2 px-3 text-center">Event</th>
                                    </tr>
                                </thead>
                                <tbody class="divide-y divide-gray-100">
                                    <tr class="bg-emerald-50/40">
                                        <td class="py-2 px-3 font-extrabold text-emerald-800">SESUAI REGULASI</td>
                                        <td class="py-2 px-3 text-center font-mono font-extrabold text-emerald-700">${oppCompliant}</td>
                                    </tr>
                                    <tr>
                                        <td class="py-2 px-3 font-extrabold text-gray-800">TIDAK SESUAI REGULASI</td>
                                        <td class="py-2 px-3 text-center font-mono font-extrabold text-orange-600">${oppNonCompliant}</td>
                                    </tr>
                                    <tr class="bg-red-50/40 font-extrabold">
                                        <td class="py-2 px-3 text-gray-900">TOTAL EVENT OPPORTUNITY</td>
                                        <td class="py-2 px-3 text-center font-mono text-[#991B1B]">${oppRows.length} Event</td>
                                    </tr>
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>

                <!-- Tabel Pica (Judul Tabel Merah) -->
                <div>
                    <p class="text-[11px] font-extrabold text-[#991B1B] uppercase tracking-wider text-center mb-2">Pica</p>
                    <div class="overflow-x-auto rounded-xl border border-red-200/75 max-h-[340px] overflow-y-auto">
                        <table class="kpi-red-table w-full text-left border-collapse text-[10px] min-w-[760px]">
                            <thead class="sticky top-0 z-10">
                                <tr class="text-[9px] uppercase">
                                    <th class="py-2 px-2.5 text-center">Tanggal</th>
                                    <th class="py-2 px-2.5 text-center">Cluster</th>
                                    <th class="py-2 px-2.5 text-center">Unit WT</th>
                                    <th class="py-2 px-2.5 text-center">Unit Coal</th>
                                    <th class="py-2 px-2.5 text-center">Start</th>
                                    <th class="py-2 px-2.5 text-center">Finish</th>
                                    <th class="py-2 px-2.5 text-center">Regulasi</th>
                                    <th class="py-2 px-2.5 text-center">Ada Operator</th>
                                    <th class="py-2 px-2.5 text-center">Unit Turun</th>
                                    <th class="py-2 px-2.5 text-center">Unit Swing</th>
                                </tr>
                            </thead>
                            <tbody class="divide-y divide-gray-100">
                                ${oppRows.length ? oppRows.map(o => `
                                    <tr class="hover:bg-red-50/25">
                                        <td class="py-1.5 px-2.5 text-center font-mono text-gray-700 whitespace-nowrap">${escapeHtml(formatDateSlash(o.tanggal))}</td>
                                        <td class="py-1.5 px-2.5 text-center font-bold text-gray-800 uppercase whitespace-nowrap">${escapeHtml(o.cluster)}</td>
                                        <td class="py-1.5 px-2.5 text-center font-mono font-semibold text-gray-700 whitespace-nowrap">${escapeHtml(o.unitWt)}</td>
                                        <td class="py-1.5 px-2.5 text-center whitespace-nowrap">
                                            <span class="px-2 py-0.5 rounded border border-blue-300 bg-blue-50/60 text-blue-800 font-mono font-bold text-[9.5px]">${escapeHtml(o.unitCoal)}</span>
                                        </td>
                                        <td class="py-1.5 px-2.5 text-center font-mono text-gray-700">${escapeHtml(o.start)}</td>
                                        <td class="py-1.5 px-2.5 text-center font-mono text-gray-700">${escapeHtml(o.finish)}</td>
                                        <td class="py-1.5 px-2.5 text-center whitespace-nowrap">
                                            ${o.compliant
            ? '<span class="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-700 font-extrabold text-[8.5px]">SESUAI</span>'
            : '<span class="px-2 py-0.5 rounded-md bg-rose-100 text-rose-700 font-extrabold text-[8.5px]">TIDAK SESUAI</span>'}
                                        </td>
                                        <td class="py-1.5 px-2.5 text-center font-extrabold ${o.adaOperator === 'YA' ? 'text-emerald-700' : 'text-red-600'}">${o.adaOperator}</td>
                                        <td class="py-1.5 px-2.5 text-center font-extrabold ${o.unitTurun === 'YA' ? 'text-emerald-700' : 'text-red-600'}">${o.unitTurun}</td>
                                        <td class="py-1.5 px-2.5 text-center font-extrabold ${o.unitSwing === 'TIDAK' ? 'text-red-600' : 'text-emerald-700'}">${o.unitSwing}</td>
                                    </tr>
                                `).join('') : '<tr><td colspan="10" class="py-7 text-center text-xs text-gray-400">Belum ada data Washing Coal Opportunity pada minggu ini.</td></tr>'}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        </div>
    `;

    if (typeof Chart === 'undefined') return;

    // Chart 1: ACH. KPI SCHEDULE Bar Chart + Target Line 95% + Top Value Labels
    const chartTickColor = isDarkTheme ? '#D4D3DC' : '#475569';
    const chartGridColor = isDarkTheme ? 'rgba(255, 255, 255, 0.09)' : 'rgba(15, 23, 42, 0.06)';

    kpiDestroyChart('ltwtScheduleBar');
    const cBar = document.getElementById('kpi-ltwt-schedule-bar');
    if (cBar) {
        const targetLineAndLabelsPlugin = {
            id: 'ltwtTargetAndLabels',
            afterDatasetsDraw(chart) {
                const { ctx, chartArea, scales } = chart;
                if (!chartArea || !scales.y) return;
                ctx.save();
                const y95 = scales.y.getPixelForValue(95);
                ctx.beginPath();
                ctx.setLineDash([4, 4]);
                ctx.strokeStyle = '#EF4444';
                ctx.lineWidth = 1.6;
                ctx.moveTo(chartArea.left, y95);
                ctx.lineTo(chartArea.right, y95);
                ctx.stroke();
                ctx.setLineDash([]);

                const meta = chart.getDatasetMeta(0);
                ctx.font = '800 10.5px Inter, sans-serif';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'bottom';
                meta.data.forEach((bar, idx) => {
                    const val = Number(chart.data.datasets[0].data[idx] || 0);
                    ctx.fillStyle = val >= 95
                        ? (isDarkTheme ? '#93C5FD' : '#1D4ED8')
                        : (isDarkTheme ? '#FCA5A5' : '#DC2626');
                    ctx.fillText(val === 100 ? '100%' : `${val.toFixed(1)}%`, bar.x, Math.max(chartArea.top + 12, bar.y - 4));
                });
                ctx.restore();
            }
        };
        const scheduleBarLabels = [
            ['WASHING', 'COAL'],
            ['WASHING', 'NON COAL'],
            'GREASING',
            ['AIR', 'CLEANER'],
            ['TOP UP', 'OIL']
        ];
        kpiSeChartInstances.ltwtScheduleBar = new Chart(cBar.getContext('2d'), {
            type: 'bar',
            data: {
                labels: scheduleBarLabels,
                datasets: [{
                    data: catPcts,
                    backgroundColor: catPcts.map(v => v >= 95 ? '#2563EB' : '#EF4444'),
                    borderRadius: 6,
                    maxBarThickness: 38
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                layout: { padding: { top: 20 } },
                plugins: { legend: { display: false } },
                scales: {
                    y: { beginAtZero: true, max: 108, ticks: { stepSize: 20, callback: v => v <= 100 ? `${v}%` : '', font: { size: 8.5 }, color: chartTickColor }, grid: { color: chartGridColor } },
                    x: { grid: { display: false }, ticks: { maxRotation: 0, minRotation: 0, autoSkip: false, font: { size: 7.5, weight: '700' }, color: chartTickColor } }
                }
            },
            plugins: [targetLineAndLabelsPlugin]
        });
    }

    // Chart 1B: PICA PARETO (Stacked Bar Chart, Urut Tertinggi -> Terkecil dari Kiri ke Kanan)
    kpiDestroyChart('ltwtPicaPareto');
    const cPareto = document.getElementById('kpi-ltwt-pica-pareto');
    if (cPareto) {
        const maxParetoVal = paretoEntries.reduce((m, e) => Math.max(m, e.totalPct), 0);
        const suggestedMaxPareto = maxParetoVal <= 0
            ? 1.6
            : Number((Math.ceil((maxParetoVal * 1.18) * 5) / 5).toFixed(1));
        kpiSeChartInstances.ltwtPicaPareto = new Chart(cPareto.getContext('2d'), {
            type: 'bar',
            data: {
                labels: paretoEntries.map(e => e.key),
                datasets: [
                    {
                        label: 'RAIN',
                        data: paretoEntries.map(e => e.rainPct),
                        backgroundColor: paretoColors.rain,
                        borderRadius: 2,
                        maxBarThickness: 34
                    },
                    {
                        label: 'UNSAFE ACCESS',
                        data: paretoEntries.map(e => e.unsafePct),
                        backgroundColor: paretoColors.unsafe,
                        borderRadius: 2,
                        maxBarThickness: 34
                    },
                    {
                        label: 'CROWDED',
                        data: paretoEntries.map(e => e.crowdedPct),
                        backgroundColor: paretoColors.crowded,
                        borderRadius: 2,
                        maxBarThickness: 34
                    },
                    {
                        label: 'LT/WT BD/SERVICE (Qty)',
                        data: paretoEntries.map(e => e.bdPct),
                        backgroundColor: paretoColors.bd,
                        borderRadius: { topLeft: 4, topRight: 4 },
                        maxBarThickness: 34
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                layout: { padding: { left: 0, right: 0, top: 8, bottom: 0 } },
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        callbacks: {
                            label: (ctx) => `${ctx.dataset.label}: ${Number(ctx.parsed.y || 0).toFixed(1)}%`
                        }
                    }
                },
                scales: {
                    x: {
                        stacked: true,
                        grid: { display: false },
                        border: { display: false },
                        ticks: { display: false }
                    },
                    y: {
                        stacked: true,
                        beginAtZero: true,
                        suggestedMax: suggestedMaxPareto,
                        border: { display: false },
                        afterFit(scale) {
                            scale.width = 132;
                        },
                        grid: { color: chartGridColor },
                        ticks: {
                            padding: 6,
                            color: chartTickColor,
                            font: { size: 8.5, weight: '700' },
                            callback: (v) => `${Number(v).toFixed(1)}%`
                        }
                    }
                }
            }
        });
    }

    const makeSmallDonut = (key, canvasId, data, colors) => {
        kpiDestroyChart(key);
        const cv = document.getElementById(canvasId);
        if (!cv) return;
        const hasAny = data.some(v => v > 0);
        kpiSeChartInstances[key] = new Chart(cv.getContext('2d'), {
            type: 'doughnut',
            data: {
                datasets: [{
                    data: hasAny ? data : [1],
                    backgroundColor: hasAny ? colors : ['#E5E7EB'],
                    borderWidth: 0
                }]
            },
            options: { responsive: true, maintainAspectRatio: false, cutout: '70%', plugins: { legend: { display: false }, tooltip: { enabled: hasAny } } }
        });
    };

    makeSmallDonut('ltwtEventDonut', 'kpi-ltwt-event-donut', [schEvent, unschEvent], ['#1E3A8A', '#F97316']);
    makeSmallDonut('ltwtDurDonut', 'kpi-ltwt-duration-donut', [schMins, unschMins], ['#1E3A8A', '#F97316']);
    makeSmallDonut('ltwtUnschDonut', 'kpi-ltwt-unsch-donut', [unschBreak.greasing, unschBreak.addOil, unschBreak.airCleaner, unschBreak.washingReq], ['#DC2626', '#F97316', '#2563EB', '#06B6D4']);

    kpiDestroyChart('ltwtOppPie');
    const cOpp = document.getElementById('kpi-ltwt-opp-pie');
    if (cOpp) {
        const hasOpp = oppRows.length > 0;
        kpiSeChartInstances.ltwtOppPie = new Chart(cOpp.getContext('2d'), {
            type: 'pie',
            data: {
                labels: ['Sesuai Regulasi', 'Tidak Sesuai Regulasi'],
                datasets: [{
                    data: hasOpp ? [oppCompliant, oppNonCompliant] : [1],
                    backgroundColor: hasOpp ? ['#16A34A', '#C2410C'] : ['#E5E7EB'],
                    borderWidth: 1,
                    borderColor: '#FFFFFF'
                }]
            },
            options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } }
        });
    }
}

/* ---------------------------------------------------------------------
 * 5. DASHBOARD UA / HM WEEKLY — JUDUL TABEL MERAH
 * --------------------------------------------------------------------- */

function renderKpiSeUaHmDashboard() {
    const host = document.getElementById('kpi-se-panel-uahm');
    if (!host) return;

    const { selectedWeek } = kpiGetSelectedWeekContext();
    const weekNum = selectedWeek.weekNum || 1;
    const mtdTarget = kpiGetMtdTargetYearMonth(selectedWeek);
    const targetYear = mtdTarget.year;
    const targetMonth = mtdTarget.month;
    const refEnd = mtdTarget.cutoffDate || new Date();

    const allKom = Array.isArray(typeof komisioningState !== 'undefined' ? komisioningState : []) ? komisioningState : [];
    const liftingUnits = allKom.filter(u => {
        if (typeof getUnitCategoryGroup === 'function') {
            return getUnitCategoryGroup(u.no_unit, u.model_tipe) === 'lifting';
        }
        return String(u.kategori_unit || '').toLowerCase() === 'lifting';
    });

    const bottomUnitRank = (noUnit) => {
        const key = typeof normalizeUnitKey === 'function'
            ? normalizeUnitKey(noUnit)
            : String(noUnit || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
        if (key === 'LB5801' || key === 'LB8501' || /^LB/.test(key)) return 1;
        if (key === 'GR501' || /^GR/.test(key)) return 2;
        if (key === 'MC7001' || /^MC/.test(key)) return 3;
        return 0;
    };
    const orderedLiftingUnits = liftingUnits
        .map((unit, idx) => ({ unit, idx, rank: bottomUnitRank(unit.no_unit) }))
        .sort((a, b) => (a.rank - b.rank) || (a.idx - b.idx))
        .map(item => item.unit);

    const hmMap = typeof hmUaRecordsState !== 'undefined' ? hmUaRecordsState : {};
    const wkUploadMap = typeof uaWeeklyUploadState !== 'undefined' ? uaWeeklyUploadState : {};
    const mtdUploadMap = typeof uaMtdUploadState !== 'undefined' ? uaMtdUploadState : {};
    const nowDt = new Date();
    const daysElapsedInMonth = (nowDt.getFullYear() === targetYear && nowDt.getMonth() === targetMonth)
        ? Math.max(1, nowDt.getDate())
        : (refEnd.getMonth() === targetMonth ? Math.max(1, refEnd.getDate()) : new Date(targetYear, targetMonth + 1, 0).getDate());

    const rows = orderedLiftingUnits.map(unit => {
        const uKey = typeof normalizeUnitKey === 'function' ? normalizeUnitKey(unit.no_unit) : String(unit.no_unit || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
        const dailyTargetFull = (Number(unit.hm_rate) > 0 && Number(unit.hm_rate) <= 24) ? Number(unit.hm_rate) : 8.0;
        const shiftWeeklyTarget = (dailyTargetFull / 2) * 7;
        const weekTotalTarget = dailyTargetFull * 7;

        const isSingleShiftUnit = /^(MC|GR|LB)/i.test(String(unit.no_unit || '').trim());
        let dayHm = 0;
        let nightHm = 0;
        let mtdHm = 0;
        const mtdDaysSet = new Set();

        // Data mingguan UA WEEKLY pure diambil dari Upload Excel UA Weekly (uaWeeklyUploadState)
        const upWk = wkUploadMap[`${uKey}::${selectedWeek.key}`];
        if (upWk) {
            const hasSplit = (upWk.day_hm !== undefined && upWk.day_hm !== null) || (upWk.night_hm !== undefined && upWk.night_hm !== null);
            if (!isSingleShiftUnit && hasSplit && (Number(upWk.day_hm || 0) > 0 || Number(upWk.night_hm || 0) > 0)) {
                dayHm = Number(upWk.day_hm || 0);
                nightHm = Number(upWk.night_hm || 0);
            } else if (Number(upWk.total) > 0) {
                dayHm = Number(upWk.total);
            }
        }

        // Kolom MTD di Dashboard pure mengambil dari data UA MTD (uaMtdUploadState)
        let mtdPct = null;
        const upMtd = mtdUploadMap[`${uKey}::${targetYear}-${targetMonth}`];
        if (upMtd) {
            const mtdDailyTarget = (unit.hm_rate !== undefined && unit.hm_rate !== null && !isNaN(Number(unit.hm_rate)) && Number(unit.hm_rate) > 0)
                ? Number(unit.hm_rate)
                : dailyTargetFull;
            const mtdDaysUsed = Number(upMtd.days) > 0 ? Number(upMtd.days) : daysElapsedInMonth;
            const mtdDenom = mtdDaysUsed * mtdDailyTarget;
            if (mtdDenom > 0) {
                mtdPct = (Number(upMtd.total || 0) / mtdDenom) * 100;
            }
        }

        const isSingleShiftOnly = /^(MC|GR|LB)/i.test(String(unit.no_unit || '').trim());
        const totalHm = dayHm + nightHm;
        const dayPct = isSingleShiftOnly ? null : (shiftWeeklyTarget > 0 ? (dayHm / shiftWeeklyTarget) * 100 : 0);
        const nightPct = isSingleShiftOnly ? null : (shiftWeeklyTarget > 0 ? (nightHm / shiftWeeklyTarget) * 100 : 0);
        const avgPct = isSingleShiftOnly ? null : (weekTotalTarget > 0 ? (totalHm / weekTotalTarget) * 100 : 0);

        return {
            unit: unit.no_unit,
            dayHm,
            dayPct,
            nightHm: isSingleShiftOnly ? null : nightHm,
            nightPct,
            totalHm: isSingleShiftOnly ? null : totalHm,
            avgPct,
            mtdPct: isSingleShiftOnly ? null : mtdPct,
            isSingleShiftOnly
        };
    });

    const calcAvg = (fn) => {
        const vals = rows.map(fn).filter(v => v !== null && v !== undefined && Number.isFinite(v));
        if (!vals.length) return 0;
        return vals.reduce((a, b) => a + b, 0) / vals.length;
    };

    const avgDayHm = calcAvg(r => r.dayHm);
    const avgDayPct = calcAvg(r => r.dayPct);
    const avgNightHm = calcAvg(r => r.nightHm);
    const avgNightPct = calcAvg(r => r.nightPct);
    const avgTotalHm = calcAvg(r => r.totalHm);
    const avgAvgPct = calcAvg(r => r.avgPct);
    const avgMtdPct = calcAvg(r => r.mtdPct);

    const cellTone = (pctVal, softGreenBg = false) => {
        if (pctVal === null || pctVal === undefined) return 'text-gray-400';
        if (pctVal >= 100) return softGreenBg ? 'kpi-cell-ok bg-[#D6F5E3] text-[#15803D] font-bold' : 'text-[#15803D] font-bold';
        return 'text-[#B91C1C] font-bold';
    };

    host.innerHTML = `
        <div class="kpi-screenshot-sheet space-y-2.5">
            <div class="flex flex-wrap items-center justify-between gap-2 px-0.5">
                <div class="flex items-center gap-2">
                    <span class="px-2.5 py-0.5 rounded-full bg-gradient-to-r from-[#991B1B] to-[#DC2626] text-white text-[12.5px] font-extrabold uppercase tracking-wider shadow-xs">UA / HM Weekly</span>
                    <span class="text-[14.5px] font-bold text-gray-700">Achievement Week ${weekNum}${selectedWeek.shortRange ? ` (${escapeHtml(selectedWeek.shortRange)})` : ''}</span>
                </div>
                <span class="text-[13px] text-gray-500 font-medium">Sumber: HM &amp; UA Unit Lifting (${rows.length} Unit)</span>
            </div>

            <div class="rounded-xl bg-white border border-red-200/80 shadow-sm overflow-hidden">
                <div class="overflow-x-auto">
                    <table class="kpi-red-table w-full text-center border-collapse text-[14.5px] min-w-[760px]">
                        <thead>
                            <tr class="uppercase text-[14px]">
                                <th class="py-3 px-3.5">KPI Lifting</th>
                                <th colspan="7" class="py-3 px-3.5 tracking-wider">Achievement Week ${weekNum}</th>
                            </tr>
                            <tr class="kpi-red-subhead uppercase text-[13px]">
                                <th rowspan="2" class="py-2.5 px-3.5 align-middle">Unit</th>
                                <th colspan="2" class="py-2 px-2.5">Day Shift</th>
                                <th colspan="2" class="py-2 px-2.5">Night Shift</th>
                                <th rowspan="2" class="py-2.5 px-3.5 align-middle">Total</th>
                                <th rowspan="2" class="py-2.5 px-3.5 align-middle">Average%</th>
                                <th rowspan="2" class="py-2.5 px-3.5 align-middle">MTD</th>
                            </tr>
                            <tr class="kpi-red-subhead text-[12.5px]">
                                <th class="py-2 px-2.5">HM</th>
                                <th class="py-2 px-2.5">Persentase%</th>
                                <th class="py-2 px-2.5">HM</th>
                                <th class="py-2 px-2.5">Persentase%</th>
                            </tr>
                        </thead>
                        <tbody class="divide-y divide-gray-200/80">
                            ${rows.length ? rows.map(r => `
                                <tr class="hover:bg-red-50/20">
                                    <td class="py-2.5 px-3.5 bg-rose-50/55 font-extrabold text-gray-900 whitespace-nowrap">${escapeHtml(r.unit)}</td>
                                    <td class="py-2.5 px-3 font-mono ${r.isSingleShiftOnly ? 'text-[#15803D] font-bold' : cellTone(r.dayPct)}">${r.dayHm.toFixed(1)}</td>
                                    <td class="py-2.5 px-3 font-mono ${cellTone(r.dayPct)}">${r.dayPct !== null ? `${r.dayPct.toFixed(1)}%` : '-'}</td>
                                    <td class="py-2.5 px-3 font-mono ${cellTone(r.nightPct)}">${r.nightHm !== null ? r.nightHm.toFixed(1) : '-'}</td>
                                    <td class="py-2.5 px-3 font-mono ${cellTone(r.nightPct)}">${r.nightPct !== null ? `${r.nightPct.toFixed(1)}%` : '-'}</td>
                                    <td class="py-2.5 px-3 font-mono ${cellTone(r.avgPct, true)}">${r.totalHm !== null ? r.totalHm.toFixed(1) : '-'}</td>
                                    <td class="py-2.5 px-3 font-mono ${cellTone(r.avgPct, true)}">${r.avgPct !== null ? `${r.avgPct.toFixed(1)}%` : '-'}</td>
                                    <td class="py-2.5 px-3 font-mono ${cellTone(r.mtdPct, true)}">${r.mtdPct !== null ? `${r.mtdPct.toFixed(1)}%` : '-'}</td>
                                </tr>
                            `).join('') : '<tr><td colspan="8" class="py-8 text-center text-sm text-gray-400">Belum ada unit Lifting di Komisioning Unit / data HM &amp; UA.</td></tr>'}
                        </tbody>
                        <tfoot>
                            <tr class="kpi-red-foot font-extrabold font-mono text-[14.5px]">
                                <td class="py-3 px-3.5 font-sans uppercase">Average</td>
                                <td class="py-3 px-3">${avgDayHm.toFixed(2)}</td>
                                <td class="py-3 px-3">${avgDayPct.toFixed(1)}%</td>
                                <td class="py-3 px-3">${avgNightHm.toFixed(2)}</td>
                                <td class="py-3 px-3">${avgNightPct.toFixed(1)}%</td>
                                <td class="py-3 px-3">${avgTotalHm.toFixed(2)}</td>
                                <td class="py-3 px-3">${avgAvgPct.toFixed(1)}%</td>
                                <td class="py-3 px-3">${Math.round(avgMtdPct)}%</td>
                            </tr>
                        </tfoot>
                    </table>
                </div>
            </div>
        </div>
    `;
}

/* ---------------------------------------------------------------------
 * 6. DASHBOARD ATTENDANCE RATIO / ATR — JUDUL TABEL MERAH
 * --------------------------------------------------------------------- */

function renderKpiSeAtrDashboard() {
    const host = document.getElementById('kpi-se-panel-atr');
    if (!host) return;

    const { allWeeks, idx, selectedWeek } = kpiGetSelectedWeekContext();
    const rollingWeeks = allWeeks.length
        ? allWeeks.slice(Math.max(0, idx - 3), idx + 1)
        : [selectedWeek];
    while (rollingWeeks.length < 4 && rollingWeeks.length > 0) {
        rollingWeeks.unshift({ key: '', weekNum: Math.max(1, (rollingWeeks[0].weekNum || 1) - 1), label: `Week ${Math.max(1, (rollingWeeks[0].weekNum || 1) - 1)}` });
    }

    const mpList = Array.isArray(typeof manpowerState !== 'undefined' ? manpowerState : []) ? manpowerState : [];
    const atrWkMap = typeof atrWeeklyState !== 'undefined' ? atrWeeklyState : {};
    const atrMoMap = typeof atrMonthlyState !== 'undefined' ? atrMonthlyState : {};

    const refEnd = selectedWeek.endDate ? new Date(selectedWeek.endDate) : new Date();
    const targetYear = refEnd.getFullYear();
    const targetMonth = refEnd.getMonth();
    const TARGET_ATR = 98.50;

    const preferredOrder = ['PPA', 'BJM', 'SRJ'];
    const compBuckets = {};
    preferredOrder.forEach(c => { compBuckets[c] = []; });
    mpList.forEach(mp => {
        const comp = String(mp.perusahaan || 'PPA').trim().toUpperCase() || 'PPA';
        if (!compBuckets[comp]) compBuckets[comp] = [];
        compBuckets[comp].push(mp);
    });
    const companyNames = Object.keys(compBuckets).filter(c => preferredOrder.includes(c) || compBuckets[c].length > 0);

    const calcGroupAtrForWeek = (members, wkKey) => {
        if (!wkKey || !members.length) return null;
        const vals = [];
        members.forEach(mp => {
            const rec = atrWkMap[`${mp.id}::${wkKey}`];
            if (rec && rec.atr !== null && rec.atr !== undefined && !isNaN(Number(rec.atr))) {
                vals.push(Number(rec.atr));
            }
        });
        if (!vals.length) return null;
        return vals.reduce((a, b) => a + b, 0) / vals.length;
    };

    const calcGroupAtrMtd = (members) => {
        if (!members.length) return null;
        const vals = [];
        const moKey = `${targetYear}-${targetMonth}`;
        members.forEach(mp => {
            const mRec = atrMoMap[`${mp.id}::${moKey}`];
            if (mRec && mRec.atr !== null && mRec.atr !== undefined && !isNaN(Number(mRec.atr))) {
                vals.push(Number(mRec.atr));
            } else {
                const wkVals = rollingWeeks
                    .map(w => atrWkMap[`${mp.id}::${w.key}`]?.atr)
                    .filter(v => v !== null && v !== undefined && !isNaN(Number(v)))
                    .map(Number);
                if (wkVals.length) vals.push(wkVals.reduce((a, b) => a + b, 0) / wkVals.length);
            }
        });
        if (!vals.length) return null;
        return vals.reduce((a, b) => a + b, 0) / vals.length;
    };

    const companyRows = companyNames.map(comp => {
        const members = compBuckets[comp] || [];
        return {
            comp,
            qty: members.length,
            weekVals: rollingWeeks.map(w => calcGroupAtrForWeek(members, w.key)),
            mtdVal: calcGroupAtrMtd(members)
        };
    });

    const teamQty = companyRows.reduce((s, r) => s + r.qty, 0);
    const teamWeekVals = rollingWeeks.map(w => calcGroupAtrForWeek(mpList, w.key));
    const teamMtdVal = calcGroupAtrMtd(mpList);

    const renderAtrCell = (val) => {
        if (val === null || val === undefined) {
            return '<td class="py-3 px-3 font-mono text-gray-400">-</td>';
        }
        const ok = val >= TARGET_ATR;
        const cls = ok ? 'kpi-cell-ok bg-[#D6F5E3] text-[#15803D] font-bold' : 'kpi-cell-low bg-white text-[#B91C1C] font-bold';
        return `<td class="py-3 px-3 font-mono ${cls}">${val.toFixed(2)}%</td>`;
    };

    const renderTeamCell = (val) => {
        if (val === null || val === undefined) {
            return '<td class="py-3 px-3 font-mono text-white/75">-</td>';
        }
        const ok = val >= TARGET_ATR;
        return `<td class="py-3 px-3 font-mono font-extrabold ${ok ? 'text-white' : 'text-[#FDE047]'}">${val.toFixed(2)}%</td>`;
    };

    host.innerHTML = `
        <div class="kpi-screenshot-sheet space-y-2.5">
            <div class="flex flex-wrap items-center justify-between gap-2 px-0.5">
                <div class="flex items-center gap-2">
                    <span class="px-2.5 py-0.5 rounded-full bg-gradient-to-r from-[#991B1B] to-[#DC2626] text-white text-[9.5px] font-extrabold uppercase tracking-wider shadow-xs">Attendance Ratio (ATR)</span>
                    <span class="text-[11px] font-bold text-gray-700">Target Minimum ${TARGET_ATR.toFixed(2)}%</span>
                </div>
                <span class="text-[10px] text-gray-500 font-medium">Sumber: Data ATR Weekly &amp; Manpower (${teamQty} Personil)</span>
            </div>

            <div class="rounded-xl bg-white border border-red-200/80 shadow-sm overflow-hidden">
                <div class="overflow-x-auto">
                    <table class="kpi-red-table w-full text-center border-collapse text-[12px] min-w-[680px]">
                        <thead>
                            <tr class="uppercase text-[12px] tracking-wider">
                                <th colspan="8" class="py-3 px-4">Attendance Ratio (ATR)</th>
                            </tr>
                            <tr class="kpi-red-subhead uppercase text-[10.5px]">
                                <th rowspan="2" class="py-2.5 px-4 align-middle">Perusahaan</th>
                                <th rowspan="2" class="py-2.5 px-4 align-middle">QTY</th>
                                <th rowspan="2" class="py-2.5 px-4 align-middle">Target</th>
                                <th colspan="5" class="py-2 px-3">Achievement (%)</th>
                            </tr>
                            <tr class="kpi-red-subhead uppercase text-[10px]">
                                ${rollingWeeks.map(w => `<th class="py-2 px-3 whitespace-nowrap">Week ${w.weekNum}</th>`).join('')}
                                <th class="py-2 px-3 whitespace-nowrap">MTD</th>
                            </tr>
                        </thead>
                        <tbody class="divide-y divide-gray-200/80">
                            ${companyRows.map(r => `
                                <tr class="hover:bg-red-50/20">
                                    <td class="py-3 px-4 font-extrabold text-gray-900">${escapeHtml(r.comp)}</td>
                                    <td class="py-3 px-4 font-mono font-bold text-gray-800">${r.qty}</td>
                                    <td class="py-3 px-4 font-mono font-bold text-gray-800">${TARGET_ATR.toFixed(2)}%</td>
                                    ${r.weekVals.map(v => renderAtrCell(v)).join('')}
                                    ${renderAtrCell(r.mtdVal)}
                                </tr>
                            `).join('')}
                        </tbody>
                        <tfoot>
                            <tr class="kpi-red-foot font-extrabold text-[12px]">
                                <td colspan="2" class="py-3 px-4 uppercase tracking-wide">Team SE (${teamQty})</td>
                                <td class="py-3 px-4 font-mono">${TARGET_ATR.toFixed(2)}%</td>
                                ${teamWeekVals.map(v => renderTeamCell(v)).join('')}
                                ${renderTeamCell(teamMtdVal)}
                            </tr>
                        </tfoot>
                    </table>
                </div>
            </div>
        </div>
    `;
}

/* ---------------------------------------------------------------------
 * 7. MONITORING KPI PENGAWAS / KPI GL — SINKRON INPUT KPI, DRAG REPOSISI,
 *    & UPLOAD FOTO GOOGLE DRIVE + SUPABASE (ZERO BASE64 DI CLOUD)
 * --------------------------------------------------------------------- */

function normalizeKpiGlBoardKey(raw) {
    return String(raw || '').trim().toLowerCase();
}

function sanitizeKpiGlPhotoUrl(url) {
    const s = String(url || '').trim();
    if (!s) return '';
    if (typeof sanitizeSafeMediaUrl === 'function') return sanitizeSafeMediaUrl(s);
    if (/^(data:|blob:)/i.test(s)) return '';
    if (/^https?:\/\//i.test(s)) return s;
    return '';
}

function getKpiPengawasBoardMap() {
    if (kpiPengawasBoardState && typeof kpiPengawasBoardState === 'object') {
        return kpiPengawasBoardState;
    }
    try {
        const raw = localStorage.getItem(PANTAU_GL_BOARD_LS_KEY);
        const parsed = raw ? JSON.parse(raw) : {};
        kpiPengawasBoardState = (parsed && typeof parsed === 'object') ? parsed : {};
    } catch (_) {
        kpiPengawasBoardState = {};
    }
    return kpiPengawasBoardState;
}

function saveKpiPengawasBoardLocal() {
    try {
        const map = getKpiPengawasBoardMap();
        localStorage.setItem(PANTAU_GL_BOARD_LS_KEY, JSON.stringify(map));
    } catch (_) { /* ignore quota */ }
}

function hydrateKpiPengawasBoardFromSupabase(rows, replaceAll = false) {
    if (!Array.isArray(rows)) return;
    const map = getKpiPengawasBoardMap();
    if (replaceAll && rows.length > 0) {
        const nextMap = {};
        rows.forEach((r) => {
            const key = normalizeKpiGlBoardKey(r?.nrp || r?.mp_id);
            if (!key) return;
            const prev = map[key] || {};
            const safeUrl = sanitizeKpiGlPhotoUrl(r.photo_url || '');
            nextMap[key] = {
                mp_id: Number(r.mp_id) || prev.mp_id || null,
                nrp: String(r.nrp || prev.nrp || '').trim(),
                nama: String(r.nama || prev.nama || '').trim(),
                display_order: Number.isFinite(Number(r.display_order)) ? Number(r.display_order) : (prev.display_order ?? 999),
                is_visible: r.is_visible !== false,
                photo_media_code: String(r.photo_media_code || ''),
                photo_url: safeUrl,
                photo_drive_file_id: String(r.photo_drive_file_id || '')
            };
        });
        kpiPengawasBoardState = nextMap;
        saveKpiPengawasBoardLocal();
        return;
    }

    rows.forEach((r) => {
        const key = normalizeKpiGlBoardKey(r?.nrp || r?.mp_id);
        if (!key) return;
        const prev = map[key] || {};
        const hasPhotoField = Object.prototype.hasOwnProperty.call(r, 'photo_url');
        const safeUrl = sanitizeKpiGlPhotoUrl(r.photo_url || '');
        map[key] = {
            mp_id: Number(r.mp_id) || prev.mp_id || null,
            nrp: String(r.nrp || prev.nrp || '').trim(),
            nama: String(r.nama || prev.nama || '').trim(),
            display_order: Number.isFinite(Number(r.display_order)) ? Number(r.display_order) : (prev.display_order ?? 999),
            is_visible: r.is_visible !== false,
            photo_media_code: Object.prototype.hasOwnProperty.call(r, 'photo_media_code')
                ? String(r.photo_media_code || '')
                : String(prev.photo_media_code || ''),
            photo_url: hasPhotoField ? safeUrl : String(prev.photo_url || ''),
            photo_drive_file_id: Object.prototype.hasOwnProperty.call(r, 'photo_drive_file_id')
                ? String(r.photo_drive_file_id || '')
                : String(prev.photo_drive_file_id || '')
        };
    });
    saveKpiPengawasBoardLocal();
}

function ensureKpiBoardEntryForMp(mp, fallbackOrder = 999) {
    const map = getKpiPengawasBoardMap();
    const key = normalizeKpiGlBoardKey(mp?.nrp || mp?.id);
    if (!key) return null;
    const prev = map[key] || {};
    map[key] = {
        mp_id: Number(mp?.id) || prev.mp_id || null,
        nrp: String(mp?.nrp || prev.nrp || '').trim(),
        nama: String(mp?.nama || prev.nama || '').trim(),
        display_order: Number.isFinite(Number(prev.display_order)) ? Number(prev.display_order) : fallbackOrder,
        is_visible: prev.is_visible !== false,
        photo_media_code: String(prev.photo_media_code || ''),
        photo_url: sanitizeKpiGlPhotoUrl(prev.photo_url || ''),
        photo_drive_file_id: String(prev.photo_drive_file_id || '')
    };
    return map[key];
}

function hideKpiPengawasFromBoard(mpList) {
    const list = (Array.isArray(mpList) ? mpList : [mpList]).filter(Boolean);
    if (!list.length) return;
    const updated = [];
    list.forEach((mp, idx) => {
        const entry = ensureKpiBoardEntryForMp(mp, 900 + idx);
        if (!entry) return;
        entry.is_visible = false;
        updated.push({ ...entry });
    });
    saveKpiPengawasBoardLocal();
    if (updated.length && typeof pushKpiPengawasBoardToSupabase === 'function') {
        pushKpiPengawasBoardToSupabase(updated);
    }
}

function restoreAllHiddenKpiPengawas() {
    const map = getKpiPengawasBoardMap();
    const allMps = typeof getGroupLeaderManpowerList === 'function' ? getGroupLeaderManpowerList(true) : [];
    const restored = [];
    allMps.forEach((mp, idx) => {
        const key = normalizeKpiGlBoardKey(mp.nrp || mp.id);
        const cur = map[key];
        if (cur && cur.is_visible === false) {
            cur.is_visible = true;
            cur.mp_id = Number(mp.id) || cur.mp_id || null;
            cur.nrp = String(mp.nrp || cur.nrp || '').trim();
            cur.nama = String(mp.nama || cur.nama || '').trim();
            if (!Number.isFinite(Number(cur.display_order))) cur.display_order = idx;
            restored.push({ ...cur });
        }
    });
    if (!restored.length) return;
    const applyRestore = () => {
        saveKpiPengawasBoardLocal();
        if (typeof pushKpiPengawasBoardToSupabase === 'function') {
            pushKpiPengawasBoardToSupabase(restored);
        }
        if (typeof renderInputKpiPengawasTable === 'function') renderInputKpiPengawasTable();
        if (typeof renderDashboardKpiPengawas === 'function') renderDashboardKpiPengawas();
        if (typeof showToast === 'function') showToast(`${restored.length} pengawas dipulihkan ke papan KPI.`, 'success');
    };
    if (typeof openConfirmDeleteModal === 'function') {
        openConfirmDeleteModal({
            title: 'Pulihkan Semua Pengawas Tersembunyi?',
            message: `Tampilkan kembali <strong>${restored.length} kartu pengawas</strong> yang sebelumnya disembunyikan?`,
            confirmText: 'Ya, Pulihkan',
            confirmIcon: 'fa-eye',
            danger: false,
            onConfirm: applyRestore
        });
        return;
    }
    if (window.confirm(`Pulihkan ${restored.length} pengawas yang disembunyikan ke papan KPI?`)) applyRestore();
}

function readKpiGlPhotosMap() {
    try {
        const raw = localStorage.getItem(PANTAU_GL_PHOTOS_LS_KEY);
        const parsed = raw ? JSON.parse(raw) : {};
        return (parsed && typeof parsed === 'object') ? parsed : {};
    } catch (_) {
        return {};
    }
}

function saveKpiGlPhotoLocal(mpKey, dataUrl) {
    try {
        const map = readKpiGlPhotosMap();
        if (dataUrl) map[mpKey] = dataUrl;
        else delete map[mpKey];
        localStorage.setItem(PANTAU_GL_PHOTOS_LS_KEY, JSON.stringify(map));
    } catch (_) { /* ignore */ }
}

function readKpiGlPhotoPosMap() {
    try {
        const raw = localStorage.getItem(PANTAU_GL_PHOTO_POS_LS_KEY);
        const parsed = raw ? JSON.parse(raw) : {};
        return (parsed && typeof parsed === 'object') ? parsed : {};
    } catch (_) {
        return {};
    }
}

function getKpiGlPhotoPos(mpKey) {
    const key = normalizeKpiGlBoardKey(mpKey);
    const map = readKpiGlPhotoPosMap();
    const saved = key ? map[key] : null;
    const x = Number(saved?.x);
    const y = Number(saved?.y);
    return {
        x: Number.isFinite(x) ? Math.min(100, Math.max(0, x)) : 50,
        y: Number.isFinite(y) ? Math.min(100, Math.max(0, y)) : 50
    };
}

function saveKpiGlPhotoPos(mpKey, x, y) {
    const key = normalizeKpiGlBoardKey(mpKey);
    if (!key) return;
    const clampVal = (v) => Math.round(Math.min(100, Math.max(0, Number(v) || 0)) * 10) / 10;
    try {
        const map = readKpiGlPhotoPosMap();
        map[key] = { x: clampVal(x), y: clampVal(y) };
        localStorage.setItem(PANTAU_GL_PHOTO_POS_LS_KEY, JSON.stringify(map));
    } catch (_) { /* ignore */ }
}

function handleKpiGlPhotoClick(event, mpKey) {
    if (kpiGlReorderMode) return;
    if (Date.now() < _kpiGlPhotoSuppressClickUntil) {
        event?.preventDefault?.();
        event?.stopPropagation?.();
        return;
    }
    triggerKpiGlPhotoUpload(mpKey);
}

function showKpiGlPhotoPanPill(boxEl, text, isSaved = false) {
    if (!boxEl) return null;
    let pill = boxEl.querySelector('.kpi-gl-photo-pan-pill');
    if (!pill) {
        pill = document.createElement('span');
        pill.className = 'kpi-gl-photo-pan-pill';
        boxEl.appendChild(pill);
    }
    pill.textContent = text;
    pill.classList.toggle('is-saved', Boolean(isSaved));
    return pill;
}

function clearKpiGlPhotoPanPill(boxEl) {
    if (!boxEl) return;
    boxEl.querySelectorAll('.kpi-gl-photo-pan-pill').forEach(el => el.remove());
}

function handleKpiGlPhotoPointerDown(event, mpKey, hasPhoto) {
    if (kpiGlReorderMode || !hasPhoto) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;

    const btnEl = event.currentTarget;
    const boxEl = btnEl?.querySelector('.kpi-gl-photo-box');
    const imgEl = boxEl?.querySelector('img');
    if (!btnEl || !boxEl || !imgEl) return;

    const key = normalizeKpiGlBoardKey(mpKey);
    const startPos = getKpiGlPhotoPos(key);

    if (_kpiGlPhotoPressState && typeof _kpiGlPhotoPressState.cleanup === 'function') {
        _kpiGlPhotoPressState.cleanup(false);
    }

    const state = {
        key,
        pointerId: event.pointerId,
        btnEl,
        boxEl,
        imgEl,
        startX: event.clientX,
        startY: event.clientY,
        lastX: event.clientX,
        lastY: event.clientY,
        anchorX: event.clientX,
        anchorY: event.clientY,
        startPosX: startPos.x,
        startPosY: startPos.y,
        curX: startPos.x,
        curY: startPos.y,
        active: false,
        holdTimer: null,
        cleanup: null
    };

    const onMove = (ev) => {
        if (ev.pointerId !== state.pointerId) return;
        state.lastX = ev.clientX;
        state.lastY = ev.clientY;

        if (!state.active) {
            if (Math.hypot(ev.clientX - state.startX, ev.clientY - state.startY) > 10) {
                state.cleanup(false);
            }
            return;
        }

        ev.preventDefault();
        const frameW = Math.max(48, state.boxEl.clientWidth || 76);
        const frameH = Math.max(48, state.boxEl.clientHeight || 76);
        const dx = ev.clientX - state.anchorX;
        const dy = ev.clientY - state.anchorY;
        const nextX = Math.min(100, Math.max(0, state.startPosX - (dx / frameW) * 100));
        const nextY = Math.min(100, Math.max(0, state.startPosY - (dy / frameH) * 100));
        state.curX = nextX;
        state.curY = nextY;
        state.imgEl.style.objectPosition = `${nextX.toFixed(1)}% ${nextY.toFixed(1)}%`;
        showKpiGlPhotoPanPill(state.boxEl, `${Math.round(nextX)}% · ${Math.round(nextY)}%`, false);
    };

    const onEnd = (ev) => {
        if (ev.pointerId !== state.pointerId) return;
        if (state.active) {
            ev.preventDefault();
            _kpiGlPhotoSuppressClickUntil = Date.now() + 450;
            saveKpiGlPhotoPos(state.key, state.curX, state.curY);
            state.cleanup(true);
        } else {
            state.cleanup(false);
        }
    };

    state.cleanup = (showSavedBadge = false) => {
        if (state.holdTimer) {
            clearTimeout(state.holdTimer);
            state.holdTimer = null;
        }
        window.removeEventListener('pointermove', onMove, { capture: true });
        window.removeEventListener('pointerup', onEnd, { capture: true });
        window.removeEventListener('pointercancel', onEnd, { capture: true });
        try {
            if (state.btnEl.hasPointerCapture && state.btnEl.hasPointerCapture(state.pointerId)) {
                state.btnEl.releasePointerCapture(state.pointerId);
            }
        } catch (_) { /* ignore */ }
        state.btnEl.classList.remove('is-photo-repositioning');
        if (showSavedBadge) {
            showKpiGlPhotoPanPill(state.boxEl, 'Tersimpan', true);
            setTimeout(() => {
                if (!_kpiGlPhotoPressState || _kpiGlPhotoPressState.boxEl !== state.boxEl) {
                    clearKpiGlPhotoPanPill(state.boxEl);
                }
            }, 900);
        } else {
            clearKpiGlPhotoPanPill(state.boxEl);
        }
        if (_kpiGlPhotoPressState === state) {
            _kpiGlPhotoPressState = null;
        }
    };

    state.holdTimer = setTimeout(() => {
        if (_kpiGlPhotoPressState !== state) return;
        state.active = true;
        state.anchorX = state.lastX;
        state.anchorY = state.lastY;
        _kpiGlPhotoSuppressClickUntil = Date.now() + 900;
        state.btnEl.classList.add('is-photo-repositioning');
        showKpiGlPhotoPanPill(state.boxEl, 'Geser Foto', false);
        try { if (navigator.vibrate) navigator.vibrate(18); } catch (_) { /* ignore */ }
        try { state.btnEl.setPointerCapture(state.pointerId); } catch (_) { /* ignore */ }
    }, 380);

    _kpiGlPhotoPressState = state;
    window.addEventListener('pointermove', onMove, { capture: true, passive: false });
    window.addEventListener('pointerup', onEnd, { capture: true });
    window.addEventListener('pointercancel', onEnd, { capture: true });
}

function triggerKpiGlPhotoUpload(mpKey) {
    if (kpiGlReorderMode) return;
    _pendingKpiGlPhotoMpKey = normalizeKpiGlBoardKey(mpKey);
    const inp = document.getElementById('kpi-gl-photo-input');
    if (!inp || !_pendingKpiGlPhotoMpKey) return;
    inp.value = '';
    inp.click();
}

async function handleKpiGlPhotoSelected(event) {
    const file = event?.target?.files?.[0];
    const targetKey = _pendingKpiGlPhotoMpKey;
    if (!file || !targetKey) return;
    try {
        let dataUrl = '';
        if (typeof compressProfileImageFile === 'function') {
            dataUrl = await compressProfileImageFile(file, 360, 0.84);
        } else {
            dataUrl = await new Promise((resolve, reject) => {
                const fr = new FileReader();
                fr.onload = () => resolve(fr.result);
                fr.onerror = () => reject(new Error('Gagal baca gambar'));
                fr.readAsDataURL(file);
            });
        }

        // 1. Preview instan lokal agar tidak terasa menunggu
        saveKpiGlPhotoLocal(targetKey, dataUrl);
        _kpiGlUploadingPhotoKey = targetKey;
        if (typeof renderDashboardKpiPengawas === 'function') renderDashboardKpiPengawas();

        // 2. Upload foto permanen ke Google Drive via GAS (code.gs) & simpan link Drive ke Supabase
        const mpList = Array.isArray(typeof manpowerState !== 'undefined' ? manpowerState : []) ? manpowerState : [];
        const mp = mpList.find(m => normalizeKpiGlBoardKey(m.nrp || m.id) === targetKey);
        const allVisible = getKpiGlBoardMembers();
        const orderIdx = Math.max(0, allVisible.findIndex(m => normalizeKpiGlBoardKey(m.nrp || m.id) === targetKey));
        const boardEntry = mp ? ensureKpiBoardEntryForMp(mp, orderIdx) : null;

        if (typeof isGasConfigured === 'function' && isGasConfigured() && typeof uploadMediaToGas === 'function') {
            const safeNrpSlug = String(mp?.nrp || targetKey).replace(/[^a-zA-Z0-9_-]/g, '');
            const uploadRes = await uploadMediaToGas({
                module: 'KPI_PENGAWAS_PHOTO',
                refId: String(mp?.id || ''),
                nrp: String(mp?.nrp || targetKey),
                label: `Foto Pengawas ${mp?.nama || targetKey}`,
                fileName: `kpi_pengawas_${safeNrpSlug || Date.now()}.jpg`,
                mimeType: 'image/jpeg',
                dataUrl,
                oldFileId: boardEntry?.photo_drive_file_id || ''
            });

            const cloudUrl = sanitizeKpiGlPhotoUrl(uploadRes?.viewUrl || uploadRes?.driveUrl || '');
            if (cloudUrl) {
                const map = getKpiPengawasBoardMap();
                const entry = boardEntry || {
                    mp_id: Number(mp?.id) || null,
                    nrp: String(mp?.nrp || targetKey),
                    nama: String(mp?.nama || ''),
                    display_order: orderIdx,
                    is_visible: true
                };
                entry.photo_url = cloudUrl;
                entry.photo_media_code = String(uploadRes?.mediaCode || '');
                entry.photo_drive_file_id = String(uploadRes?.fileId || '');
                map[targetKey] = entry;
                saveKpiPengawasBoardLocal();
                if (typeof pushKpiPengawasBoardToSupabase === 'function') {
                    await pushKpiPengawasBoardToSupabase(entry);
                }
            }
        }
    } catch (err) {
        console.warn('Upload foto GL gagal:', err);
    } finally {
        _kpiGlUploadingPhotoKey = '';
        _pendingKpiGlPhotoMpKey = '';
        if (event?.target) event.target.value = '';
        if (typeof renderDashboardKpiPengawas === 'function') renderDashboardKpiPengawas();
    }
}

function toggleKpiGlDetailTable() {
    const wrap = document.getElementById('kpi-gl-detail-table-wrap');
    const lbl = document.getElementById('btn-kpi-gl-table-toggle-label');
    if (!wrap) return;
    const isHidden = wrap.classList.toggle('hidden');
    if (lbl) lbl.textContent = isHidden ? 'Lihat Tabel Detail' : 'Sembunyikan Tabel';
}

function updateKpiGlReorderButtonUi() {
    const btn = document.getElementById('btn-kpi-gl-reorder-toggle');
    const icon = document.getElementById('btn-kpi-gl-reorder-icon');
    const lbl = document.getElementById('btn-kpi-gl-reorder-label');
    if (!btn) return;
    if (kpiGlReorderMode) {
        btn.className = 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-[#991B1B] to-[#DC2626] hover:brightness-105 text-white border border-transparent text-[10px] font-semibold shadow-sm shadow-red-600/25 transition-all';
        if (icon) icon.className = 'fa-solid fa-check';
        if (lbl) lbl.textContent = 'Selesai Atur Posisi';
    } else {
        btn.className = 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-red-50 text-[#991B1B] border border-red-200 text-[10px] font-semibold transition-all';
        if (icon) icon.className = 'fa-solid fa-pen';
        if (lbl) lbl.textContent = 'Edit Posisi';
    }
}

function toggleKpiGlReorderMode(forceState) {
    kpiGlReorderMode = typeof forceState === 'boolean' ? forceState : !kpiGlReorderMode;
    _kpiGlDraggingKey = '';
    updateKpiGlReorderButtonUi();
    if (typeof renderDashboardKpiPengawas === 'function') renderDashboardKpiPengawas();
}

function getKpiGlCurrentDomOrderKeys() {
    const board = document.getElementById('kpi-gl-visual-board');
    if (!board) return [];
    const keys = [];
    const slot0 = board.querySelector('[data-kpi-gl-slot-wrap="0"] > .kpi-gl-card[data-gl-key]');
    const slot1 = board.querySelector('[data-kpi-gl-slot-wrap="1"] > .kpi-gl-card[data-gl-key]');
    if (slot0?.dataset?.glKey) keys.push(normalizeKpiGlBoardKey(slot0.dataset.glKey));
    if (slot1?.dataset?.glKey) keys.push(normalizeKpiGlBoardKey(slot1.dataset.glKey));
    board.querySelectorAll('#kpi-gl-bottom-grid > .kpi-gl-card[data-gl-key]').forEach((card) => {
        const k = normalizeKpiGlBoardKey(card.dataset.glKey);
        if (k && !keys.includes(k)) keys.push(k);
    });
    return keys;
}

function syncKpiGlBoardDomOrder(orderedKeys, animate = true, skipFlipKey = '') {
    const board = document.getElementById('kpi-gl-visual-board');
    if (!board || !Array.isArray(orderedKeys) || !orderedKeys.length) return false;
    const slot0Wrap = board.querySelector('[data-kpi-gl-slot-wrap="0"]');
    const slot1Wrap = board.querySelector('[data-kpi-gl-slot-wrap="1"]');
    const bottomGrid = board.querySelector('#kpi-gl-bottom-grid');
    if (!slot0Wrap || !slot1Wrap) return false;

    const cardMap = new Map();
    board.querySelectorAll('.kpi-gl-card[data-gl-key]').forEach((el) => {
        const k = normalizeKpiGlBoardKey(el.dataset.glKey);
        if (k) cardMap.set(k, el);
    });
    if (!cardMap.size) return false;

    const cleanKeys = orderedKeys.map(normalizeKpiGlBoardKey).filter(k => cardMap.has(k));
    if (!cleanKeys.length) return false;

    const oldRects = new Map();
    if (animate) {
        cleanKeys.forEach((k) => {
            const el = cardMap.get(k);
            if (el) oldRects.set(k, el.getBoundingClientRect());
        });
    }

    const total = cleanKeys.length;
    cleanKeys.forEach((k, idx) => {
        const el = cardMap.get(k);
        if (!el) return;
        if (idx === 0) {
            if (el.parentElement !== slot0Wrap) slot0Wrap.appendChild(el);
        } else if (idx === 1) {
            if (el.parentElement !== slot1Wrap) slot1Wrap.appendChild(el);
        } else if (bottomGrid) {
            bottomGrid.appendChild(el);
        }

        const labelEl = el.querySelector('[data-gl-slot-label]');
        if (labelEl) {
            labelEl.textContent = idx === 0 ? 'Atas Kiri (#1)' : (idx === 1 ? 'Atas Kanan (#2)' : `Posisi #${idx + 1}`);
        }
        const prevBtn = el.querySelector('[data-gl-move-prev]');
        if (prevBtn) prevBtn.disabled = idx <= 0;
        const nextBtn = el.querySelector('[data-gl-move-next]');
        if (nextBtn) nextBtn.disabled = idx >= total - 1;
    });

    if (animate) {
        const flipMoved = [];
        cleanKeys.forEach((k) => {
            if (k === skipFlipKey) return;
            const el = cardMap.get(k);
            const oldR = oldRects.get(k);
            if (!el || !oldR) return;
            const newR = el.getBoundingClientRect();
            const dx = oldR.left - newR.left;
            const dy = oldR.top - newR.top;
            if (Math.abs(dx) > 1 || Math.abs(dy) > 1) {
                el.style.transition = 'none';
                el.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
                flipMoved.push(el);
            }
        });
        if (flipMoved.length) {
            void board.offsetHeight;
            requestAnimationFrame(() => {
                flipMoved.forEach((el) => {
                    el.style.transition = 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)';
                    el.style.transform = '';
                });
                setTimeout(() => {
                    flipMoved.forEach((el) => {
                        el.style.transition = '';
                        el.style.transform = '';
                    });
                }, 250);
            });
        }
    }
    return true;
}

function commitKpiGlOrderFast(orderedKeys) {
    const members = getKpiGlBoardMembers();
    const byKey = new Map(members.map(mp => [normalizeKpiGlBoardKey(mp.nrp || mp.id), mp]));
    const orderedMps = [];
    const seen = new Set();

    (orderedKeys || []).forEach((rawKey) => {
        const k = normalizeKpiGlBoardKey(rawKey);
        const mp = byKey.get(k);
        if (mp && !seen.has(k)) {
            seen.add(k);
            orderedMps.push(mp);
        }
    });
    members.forEach((mp) => {
        const k = normalizeKpiGlBoardKey(mp.nrp || mp.id);
        if (!seen.has(k)) {
            seen.add(k);
            orderedMps.push(mp);
        }
    });
    if (!orderedMps.length) return;

    const payload = [];
    orderedMps.forEach((mp, idx) => {
        const entry = ensureKpiBoardEntryForMp(mp, idx);
        if (!entry) return;
        entry.display_order = idx;
        entry.is_visible = true;
        payload.push({ ...entry });
    });

    saveKpiPengawasBoardLocal();
    if (typeof schedulePersistLocalCache === 'function') schedulePersistLocalCache();
    if (typeof markLocalRecentWrite === 'function') {
        markLocalRecentWrite('kpi_pengawas_board', 'batch');
        payload.forEach(item => markLocalRecentWrite('kpi_pengawas_board', normalizeKpiGlBoardKey(item.nrp || item.mp_id)));
    }

    // Debounce push ke Supabase agar beberapa kali geser cepat tidak memicu burst & echo render
    if (_kpiGlOrderPushTimer) clearTimeout(_kpiGlOrderPushTimer);
    _kpiGlOrderPushTimer = setTimeout(() => {
        _kpiGlOrderPushTimer = null;
        if (payload.length && typeof pushKpiPengawasBoardToSupabase === 'function') {
            pushKpiPengawasBoardToSupabase(payload);
        }
    }, 650);

    // Refresh tabel input hanya bila sedang terlihat agar drag board 0ms lag
    const inputSection = document.getElementById('input-kpi-pengawas-tbody')?.closest('section');
    if (inputSection && !inputSection.classList.contains('hidden') && typeof renderInputKpiPengawasTable === 'function') {
        setTimeout(() => renderInputKpiPengawasTable(), 160);
    }
}

function applyNewKpiGlOrder(orderedMps) {
    if (!Array.isArray(orderedMps) || !orderedMps.length) return;
    const keys = orderedMps.map(mp => normalizeKpiGlBoardKey(mp.nrp || mp.id)).filter(Boolean);
    const synced = syncKpiGlBoardDomOrder(keys, true);
    commitKpiGlOrderFast(keys);
    if (!synced && typeof renderDashboardKpiPengawas === 'function') {
        renderDashboardKpiPengawas();
    }
}

function handleKpiGlCardPointerDown(event, mpKey) {
    if (!kpiGlReorderMode) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (event.target && event.target.closest('button, a, input, select, textarea')) return;

    const cardEl = event.currentTarget;
    if (!cardEl) return;
    if (_kpiGlCardPointerDrag && typeof _kpiGlCardPointerDrag.cleanup === 'function') {
        _kpiGlCardPointerDrag.cleanup();
    }
    const sourceKey = normalizeKpiGlBoardKey(mpKey || cardEl.dataset.glKey);
    if (!sourceKey) return;

    event.preventDefault();

    const rect = cardEl.getBoundingClientRect();
    const initialOrder = getKpiGlCurrentDomOrderKeys();
    const state = {
        sourceKey,
        cardEl,
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        lastX: event.clientX,
        lastY: event.clientY,
        offsetX: event.clientX - rect.left,
        offsetY: event.clientY - rect.top,
        width: rect.width,
        height: rect.height,
        dragging: false,
        ghostEl: null,
        rafId: null,
        lastSwapAt: 0,
        initialOrderStr: initialOrder.join('|'),
        orderChanged: false
    };

    const startDragging = () => {
        state.dragging = true;
        _kpiGlDraggingKey = sourceKey;
        window._kpiGlCardDragActive = true;
        document.body.classList.add('kpi-gl-card-dragging');

        const ghost = cardEl.cloneNode(true);
        ghost.removeAttribute('onpointerdown');
        ghost.classList.remove('is-reorder-mode', 'is-dragging', 'is-drag-placeholder');
        ghost.classList.add('kpi-gl-drag-ghost');
        ghost.style.width = `${state.width}px`;
        ghost.style.height = `${state.height}px`;
        ghost.style.transform = `translate3d(${rect.left}px, ${rect.top}px, 0) scale(1.025)`;
        document.body.appendChild(ghost);
        state.ghostEl = ghost;

        cardEl.classList.add('is-drag-placeholder');
        try { if (navigator.vibrate) navigator.vibrate(12); } catch (_) { /* ignore */ }
    };

    const tickDrag = () => {
        state.rafId = null;
        if (!state.dragging || !state.ghostEl) return;
        const gx = state.lastX - state.offsetX;
        const gy = state.lastY - state.offsetY;
        state.ghostEl.style.transform = `translate3d(${gx}px, ${gy}px, 0) scale(1.025)`;

        // Auto-scroll lembut saat menarik kartu mendekati tepi atas/bawah layar
        const vh = window.innerHeight || document.documentElement.clientHeight || 800;
        if (state.lastY < 68) {
            window.scrollBy(0, -10);
            state.rafId = requestAnimationFrame(tickDrag);
        } else if (state.lastY > vh - 68) {
            window.scrollBy(0, 10);
            state.rafId = requestAnimationFrame(tickDrag);
        }

        const now = performance.now();
        if (now - state.lastSwapAt < 90) return;

        const board = document.getElementById('kpi-gl-visual-board');
        if (!board) return;
        let hitKey = '';
        const cards = board.querySelectorAll('.kpi-gl-card[data-gl-key]');
        for (let i = 0; i < cards.length; i++) {
            const c = cards[i];
            const k = normalizeKpiGlBoardKey(c.dataset.glKey);
            if (!k || k === state.sourceKey) continue;
            const r = c.getBoundingClientRect();
            if (state.lastX >= r.left && state.lastX <= r.right && state.lastY >= r.top && state.lastY <= r.bottom) {
                hitKey = k;
                break;
            }
        }
        if (!hitKey) return;

        const curKeys = getKpiGlCurrentDomOrderKeys();
        const fromIdx = curKeys.indexOf(state.sourceKey);
        const toIdx = curKeys.indexOf(hitKey);
        if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) return;

        const [moved] = curKeys.splice(fromIdx, 1);
        curKeys.splice(toIdx, 0, moved);
        state.lastSwapAt = now;
        state.orderChanged = true;
        syncKpiGlBoardDomOrder(curKeys, true, state.sourceKey);
    };

    const onMove = (ev) => {
        if (ev.pointerId !== state.pointerId) return;
        state.lastX = ev.clientX;
        state.lastY = ev.clientY;
        if (!state.dragging) {
            if (Math.hypot(ev.clientX - state.startX, ev.clientY - state.startY) < 6) return;
            startDragging();
        }
        ev.preventDefault();
        if (!state.rafId) {
            state.rafId = requestAnimationFrame(tickDrag);
        }
    };

    const finishDrag = (ev) => {
        if (ev && ev.pointerId !== undefined && ev.pointerId !== state.pointerId) return;
        window.removeEventListener('pointermove', onMove, { capture: true });
        window.removeEventListener('pointerup', finishDrag, { capture: true });
        window.removeEventListener('pointercancel', finishDrag, { capture: true });
        if (state.rafId) {
            cancelAnimationFrame(state.rafId);
            state.rafId = null;
        }
        if (state.ghostEl) {
            state.ghostEl.remove();
            state.ghostEl = null;
        }
        state.cardEl.classList.remove('is-drag-placeholder', 'is-dragging');
        document.body.classList.remove('kpi-gl-card-dragging');
        _kpiGlDraggingKey = '';
        window._kpiGlCardDragActive = false;
        if (_kpiGlCardPointerDrag === state) _kpiGlCardPointerDrag = null;

        if (state.dragging) {
            const finalKeys = getKpiGlCurrentDomOrderKeys();
            if (finalKeys.length && (state.orderChanged || finalKeys.join('|') !== state.initialOrderStr)) {
                const prevOrderKeys = state.initialOrderStr ? state.initialOrderStr.split('|').filter(Boolean) : [];
                const applyMove = () => commitKpiGlOrderFast(finalKeys);
                const cancelMove = () => {
                    if (prevOrderKeys.length) syncKpiGlBoardDomOrder(prevOrderKeys, true);
                };
                if (typeof openConfirmDeleteModal === 'function') {
                    openConfirmDeleteModal({
                        title: 'Simpan Perubahan Urutan Kartu GL?',
                        message: 'Terapkan posisi urutan baru kartu Group Leader pada papan KPI Pengawas?',
                        confirmText: 'Ya, Pindahkan',
                        confirmIcon: 'fa-arrows-up-down',
                        danger: false,
                        onConfirm: applyMove
                    });
                    const cancelBtn = document.querySelector('#modal-confirm-delete button[onclick="closeConfirmDeleteModal()"]');
                    if (cancelBtn) {
                        cancelBtn.addEventListener('click', cancelMove, { once: true });
                    }
                } else if (window.confirm('Simpan perubahan urutan kartu Group Leader ini?')) {
                    applyMove();
                } else {
                    cancelMove();
                }
            }
        }
    };

    state.cleanup = () => {
        window.removeEventListener('pointermove', onMove, { capture: true });
        window.removeEventListener('pointerup', finishDrag, { capture: true });
        window.removeEventListener('pointercancel', finishDrag, { capture: true });
        if (state.rafId) cancelAnimationFrame(state.rafId);
        if (state.ghostEl) state.ghostEl.remove();
        state.cardEl.classList.remove('is-drag-placeholder', 'is-dragging');
        document.body.classList.remove('kpi-gl-card-dragging');
        _kpiGlDraggingKey = '';
        window._kpiGlCardDragActive = false;
        if (_kpiGlCardPointerDrag === state) _kpiGlCardPointerDrag = null;
    };

    _kpiGlCardPointerDrag = state;
    window.addEventListener('pointermove', onMove, { capture: true, passive: false });
    window.addEventListener('pointerup', finishDrag, { capture: true });
    window.addEventListener('pointercancel', finishDrag, { capture: true });
}

function handleKpiGlDragStart(event, mpKey) {
    event.preventDefault();
}

function handleKpiGlDragOver(event) {
    event.preventDefault();
}

function handleKpiGlDragLeave() { }

function handleKpiGlDrop(event) {
    event.preventDefault();
}

function handleKpiGlDragEnd() {
    _kpiGlDraggingKey = '';
    window._kpiGlCardDragActive = false;
    document.querySelectorAll('.kpi-gl-card.is-dragging, .kpi-gl-card.is-drag-over, .kpi-gl-card.is-drag-placeholder').forEach(el => {
        el.classList.remove('is-dragging', 'is-drag-over', 'is-drag-placeholder');
    });
}

function moveKpiGlCardByStep(mpKey, delta) {
    if (!kpiGlReorderMode) return;
    const key = normalizeKpiGlBoardKey(mpKey);
    const domKeys = getKpiGlCurrentDomOrderKeys();
    const keys = domKeys.length
        ? domKeys.slice()
        : getKpiGlBoardMembers().map(m => normalizeKpiGlBoardKey(m.nrp || m.id)).filter(Boolean);
    const fromIdx = keys.indexOf(key);
    if (fromIdx < 0) return;
    const toIdx = Math.max(0, Math.min(keys.length - 1, fromIdx + Number(delta || 0)));
    if (toIdx === fromIdx) return;

    const member = getKpiGlBoardMembers().find(m => normalizeKpiGlBoardKey(m.nrp || m.id) === key);
    const glName = String(member?.nama || key || 'Pengawas');
    const dirLabel = Number(delta || 0) < 0 ? 'maju' : 'mundur';

    const performMove = () => {
        const liveDomKeys = getKpiGlCurrentDomOrderKeys();
        const latestKeys = liveDomKeys.length
            ? liveDomKeys.slice()
            : getKpiGlBoardMembers().map(m => normalizeKpiGlBoardKey(m.nrp || m.id)).filter(Boolean);
        const curIdx = latestKeys.indexOf(key);
        if (curIdx < 0) return;
        const targetIdx = Math.max(0, Math.min(latestKeys.length - 1, curIdx + Number(delta || 0)));
        if (targetIdx === curIdx) return;
        const [moved] = latestKeys.splice(curIdx, 1);
        latestKeys.splice(targetIdx, 0, moved);

        const synced = syncKpiGlBoardDomOrder(latestKeys, true);
        commitKpiGlOrderFast(latestKeys);
        if (!synced && typeof renderDashboardKpiPengawas === 'function') {
            renderDashboardKpiPengawas();
        }
    };

    if (typeof openConfirmDeleteModal === 'function') {
        openConfirmDeleteModal({
            title: 'Pindahkan Urutan Kartu GL?',
            message: `Pindahkan posisi kartu <strong>${escapeHtml(glName)}</strong> ${dirLabel} ke urutan #${toIdx + 1}?`,
            confirmText: 'Ya, Pindahkan',
            confirmIcon: 'fa-arrows-up-down',
            danger: false,
            onConfirm: performMove
        });
    } else if (window.confirm(`Pindahkan posisi kartu ${glName} ${dirLabel} ke urutan #${toIdx + 1}?`)) {
        performMove();
    }
}

function getKpiGlBoardMembers() {
    if (typeof getGroupLeaderManpowerList === 'function') {
        return getGroupLeaderManpowerList(false);
    }
    const mpList = Array.isArray(typeof manpowerState !== 'undefined' ? manpowerState : []) ? manpowerState : [];
    return mpList.filter(mp => {
        const j = String(mp.jabatan || '').trim().toLowerCase();
        return j === 'section' || j.includes('section head') || j.includes('group leader') || j.includes('pengawas') || j === 'gl';
    });
}

function renderKpiGlSingleCardHtml(mp, rec, glPhotosMap, slotIdx = 0, totalMembers = 0) {
    const mpKey = normalizeKpiGlBoardKey(mp.nrp || mp.id);
    const boardMap = getKpiPengawasBoardMap();
    const boardRec = boardMap[mpKey] || null;
    const cloudPhotoUrl = sanitizeKpiGlPhotoUrl(boardRec?.photo_url || '');
    const localPhotoUrl = glPhotosMap[mpKey] || (typeof readLocalProfilePhotoSync === 'function' ? readLocalProfilePhotoSync(`nrp:${mpKey}`) : '');
    const isUploading = _kpiGlUploadingPhotoKey === mpKey;
    const photoUrl = isUploading ? (localPhotoUrl || cloudPhotoUrl) : (cloudPhotoUrl || localPhotoUrl);
    const initials = typeof buildInitialsFromName === 'function' ? buildInitialsFromName(mp.nama || 'GL') : String(mp.nama || 'GL').slice(0, 2).toUpperCase();

    const parseMetric = (raw, isSqi = false, isPct = false) => {
        if (raw === null || raw === undefined || raw === '') {
            return { label: '-', pct: 0, isCuti: false, isZero: true };
        }
        const str = String(raw).trim().toUpperCase();
        if (str === 'CUTI' || str === 'OFF') {
            return { label: 'CUTI', pct: 0, isCuti: true, isZero: false };
        }
        const num = Number(raw);
        if (!Number.isFinite(num)) return { label: '-', pct: 0, isCuti: false, isZero: true };
        const pct = isSqi
            ? Math.min(100, Math.max(0, num <= 5 ? (num / 5) * 100 : num))
            : Math.min(100, Math.max(0, num));
        const numFmt = Number.isInteger(num) ? String(num) : num.toFixed(2).replace(/\.?0+$/, '');
        return { label: isPct ? `${numFmt}%` : numFmt, pct, isCuti: false, isZero: num <= 0 };
    };

    const metricRows = [
        { name: 'SAP', ...parseMetric(rec?.sap, false, false) },
        { name: 'CLOSING RATE', ...parseMetric(rec?.closing_rate, false, false) },
        { name: 'SQI', ...parseMetric(rec?.sqi, true, false) },
        { name: 'ATR INDIVIDU', ...parseMetric(rec?.atr_individu, false, true) },
        { name: 'ATR ANAK', ...parseMetric(rec?.atr_anak_asuh, false, true) }
    ];

    const renderedBars = metricRows.map(m => {
        if (m.isCuti) {
            return `
                <div class="grid grid-cols-[74px_1fr] items-center gap-1.5">
                    <span class="text-[8px] font-extrabold uppercase tracking-tight text-gray-700 text-right truncate">${m.name}</span>
                    <div class="h-[16px] rounded-[4px] bg-white/90 border border-gray-200/90 flex items-center px-1.5 overflow-hidden">
                        <span class="text-[8px] font-bold text-gray-400 tracking-wider">CUTI</span>
                    </div>
                </div>
            `;
        }
        const widthPct = Math.max(0, Math.min(100, m.pct));
        const isLightBgText = widthPct < 24;
        return `
            <div class="grid grid-cols-[74px_1fr] items-center gap-1.5">
                <span class="text-[8px] font-extrabold uppercase tracking-tight text-gray-700 text-right truncate">${m.name}</span>
                <div class="relative h-[16px] rounded-[4px] bg-white/90 border border-gray-200/90 overflow-hidden flex items-center">
                    <div class="h-full transition-all duration-500" style="width: ${widthPct}%; background: linear-gradient(90deg, #0B5A87 0%, #117DBA 55%, #1E94D6 100%);"></div>
                    <span class="absolute left-1.5 text-[8.5px] font-extrabold font-mono leading-none ${isLightBgText ? 'kpi-gl-metric-label-low text-[#117DBA]' : 'text-white'}">${escapeHtml(m.label)}</span>
                </div>
            </div>
        `;
    }).join('');

    const photoPos = getKpiGlPhotoPos(mpKey);
    const hasPhoto = Boolean(photoUrl);
    const slotLabel = slotIdx === 0 ? 'Atas Kiri (#1)' : (slotIdx === 1 ? 'Atas Kanan (#2)' : `Posisi #${slotIdx + 1}`);
    const dragAttrs = kpiGlReorderMode
        ? `data-gl-key="${escapeHtml(mpKey)}" onpointerdown="handleKpiGlCardPointerDown(event, '${escapeJsString(mpKey)}')"`
        : `data-gl-key="${escapeHtml(mpKey)}"`;
    const reorderHeaderHtml = kpiGlReorderMode ? `
        <div class="flex items-center justify-between gap-2 pb-1.5 mb-1.5 border-b border-dashed border-red-200/90">
            <span class="kpi-gl-slot-badge inline-flex items-center gap-1.5 text-[9px] font-extrabold uppercase tracking-wide text-[#991B1B]">
                <i class="fa-solid fa-grip-vertical text-red-400"></i>
                <span data-gl-slot-label="1">${slotLabel}</span>
            </span>
            <div class="flex items-center gap-1">
                <button type="button" data-gl-move-prev="1" onclick="event.stopPropagation(); moveKpiGlCardByStep('${escapeJsString(mpKey)}', -1)"
                    ${slotIdx <= 0 ? 'disabled' : ''}
                    title="Geser ke atas / posisi sebelumnya"
                    class="kpi-gl-reorder-btn w-5 h-5 rounded-md border border-red-200 bg-white hover:bg-red-50 text-[#991B1B] disabled:opacity-35 disabled:cursor-not-allowed flex items-center justify-center text-[9px]">
                    <i class="fa-solid fa-chevron-left"></i>
                </button>
                <button type="button" data-gl-move-next="1" onclick="event.stopPropagation(); moveKpiGlCardByStep('${escapeJsString(mpKey)}', 1)"
                    ${slotIdx >= totalMembers - 1 ? 'disabled' : ''}
                    title="Geser ke bawah / posisi berikutnya"
                    class="kpi-gl-reorder-btn w-5 h-5 rounded-md border border-red-200 bg-white hover:bg-red-50 text-[#991B1B] disabled:opacity-35 disabled:cursor-not-allowed flex items-center justify-center text-[9px]">
                    <i class="fa-solid fa-chevron-right"></i>
                </button>
            </div>
        </div>
    ` : '';

    return `
        <div class="kpi-gl-card ${kpiGlReorderMode ? 'is-reorder-mode' : ''} rounded-xl p-2.5 flex flex-col h-full" ${dragAttrs}>
            ${reorderHeaderHtml}
            <div class="flex items-center gap-2.5 my-auto">
                <!-- Bingkai Foto Polaroid GL -->
                <button type="button"
                    data-has-photo="${hasPhoto ? '1' : '0'}"
                    onpointerdown="handleKpiGlPhotoPointerDown(event, '${escapeJsString(mpKey)}', ${hasPhoto ? 'true' : 'false'})"
                    onclick="handleKpiGlPhotoClick(event, '${escapeJsString(mpKey)}')"
                    oncontextmenu="if(this.dataset.hasPhoto==='1') event.preventDefault();"
                    title="${kpiGlReorderMode ? 'Tarik kartu ini untuk memindahkan posisi' : (hasPhoto ? `Klik: ganti foto ${escapeHtml(mp.nama)} • Tahan lama & geser: atur posisi foto di frame` : `Klik untuk ganti foto ${escapeHtml(mp.nama)} (tersimpan di Google Drive)`)}"
                    class="kpi-gl-photo-frame w-[78px] sm:w-[84px] shrink-0 rounded-lg p-1 flex flex-col items-center ${kpiGlReorderMode ? 'pointer-events-none' : ''} transition-all group focus:outline-none">
                    <div class="kpi-gl-photo-box relative w-full aspect-square rounded-md overflow-hidden flex items-center justify-center">
                        ${photoUrl
            ? `<img src="${photoUrl}" alt="${escapeHtml(mp.nama)}" loading="lazy" referrerpolicy="no-referrer" draggable="false" class="w-full h-full object-cover" style="object-position: ${photoPos.x}% ${photoPos.y}%;">`
            : `<div class="kpi-gl-photo-placeholder flex flex-col items-center justify-center">
                                   <i class="fa-solid fa-user-tie text-2xl"></i>
                                   <span class="text-[8px] font-extrabold mt-0.5">${escapeHtml(initials)}</span>
                               </div>`}
                        ${isUploading ? `
                            <span class="absolute inset-0 bg-black/45 flex items-center justify-center text-white text-xs">
                                <i class="fa-solid fa-spinner fa-spin"></i>
                            </span>
                        ` : `
                            <span class="absolute bottom-0.5 right-0.5 w-4 h-4 rounded-full bg-[#B91C1C]/90 text-white text-[7px] flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                                <i class="fa-solid fa-camera"></i>
                            </span>
                        `}
                    </div>
                    <p class="kpi-gl-photo-name mt-1 w-full min-h-[24px] px-0.5 flex items-center justify-center text-[8.5px] font-extrabold uppercase tracking-tight text-center leading-[1.18] whitespace-normal break-words" style="text-wrap: balance;" title="${escapeHtml(mp.nama)}">
                        ${escapeHtml(mp.nama)}
                    </p>
                </button>

                <!-- 5 Bar Horisontal Dominan Merah -->
                <div class="flex-1 min-w-0 space-y-1">
                    ${renderedBars}
                </div>
            </div>
        </div>
    `;
}

function renderKpiGlVisualBoard(rows, weekObj) {
    const board = document.getElementById('kpi-gl-visual-board');
    if (!board) return;
    updateKpiGlReorderButtonUi();

    const allMembers = getKpiGlBoardMembers();
    const rowById = new Map((rows || []).map(r => [Number(r.mp?.id), r]));
    const memberEntries = allMembers.map(mp => {
        const existing = rowById.get(Number(mp.id));
        if (existing) return existing;
        const rec = typeof getOrInitKpiRecord === 'function' ? getOrInitKpiRecord(mp, weekObj) : {};
        return { mp, rec };
    });

    const meanOf = (fn) => {
        const vals = memberEntries.map(fn).filter(v => v !== null && v !== undefined && Number.isFinite(v));
        if (!vals.length) return 0;
        return vals.reduce((a, b) => a + b, 0) / vals.length;
    };
    const avgSap = meanOf(r => (r.rec?.sap !== null && r.rec?.sap !== undefined && r.rec?.sap !== '' && !isNaN(Number(r.rec.sap))) ? Number(r.rec.sap) : null);
    const avgSqiRaw = meanOf(r => {
        const v = r.rec?.sqi;
        if (v === null || v === undefined || v === '' || isNaN(Number(v))) return null;
        return Number(v);
    });
    const avgSqi = avgSqiRaw <= 5 ? (avgSqiRaw / 5) * 100 : avgSqiRaw;
    const avgCr = meanOf(r => (r.rec?.closing_rate !== null && r.rec?.closing_rate !== undefined && r.rec?.closing_rate !== '' && !isNaN(Number(r.rec.closing_rate))) ? Number(r.rec.closing_rate) : null);
    const avgAtrInd = meanOf(r => (r.rec?.atr_individu !== null && r.rec?.atr_individu !== undefined && r.rec?.atr_individu !== '' && !isNaN(Number(r.rec.atr_individu))) ? Number(r.rec.atr_individu) : null);
    const avgAtrAnak = meanOf(r => (r.rec?.atr_anak_asuh !== null && r.rec?.atr_anak_asuh !== undefined && r.rec?.atr_anak_asuh !== '' && !isNaN(Number(r.rec.atr_anak_asuh))) ? Number(r.rec.atr_anak_asuh) : null);

    const summaryCols = [
        { key: 'SAP', val: avgSap, text: `${avgSap.toFixed(avgSap % 1 === 0 ? 0 : 1)}%` },
        { key: 'SQI', val: avgSqi, text: `${avgSqiRaw.toFixed(avgSqiRaw % 1 === 0 ? 0 : 2).replace(/\.?0+$/, '')}` },
        { key: 'CR', val: avgCr, text: `${avgCr.toFixed(1)}%` },
        { key: 'ATR INDIVIDU', val: avgAtrInd, text: `${avgAtrInd.toFixed(avgAtrInd % 1 === 0 ? 0 : 1)}%` },
        { key: 'ATR ANAK', val: avgAtrAnak, text: `${avgAtrAnak.toFixed(1)}%` }
    ];

    const glPhotosMap = readKpiGlPhotosMap();
    const totalCount = memberEntries.length;
    const topLeft = memberEntries[0] || null;
    const topRight = memberEntries[1] || null;
    const gridMembers = memberEntries.slice(2);

    const centerSummaryHtml = `
        <div class="kpi-gl-card rounded-xl p-3 flex flex-col justify-between h-full">
            <div class="grid grid-cols-5 gap-1.5 border-b border-gray-200/80 pb-1.5 mb-2">
                ${summaryCols.map(c => `<span class="text-[7.5px] font-extrabold uppercase text-[#991B1B] text-center leading-tight">${c.key}</span>`).join('')}
            </div>
            <div class="grid grid-cols-5 gap-2 items-end h-[108px] px-1">
                ${summaryCols.map(c => {
        const hasTallBar = c.val >= 28;
        const hPct = c.val > 0 ? Math.max(10, Math.min(100, c.val)) : 6;
        return `
                        <div class="h-full flex flex-col justify-end items-center gap-1">
                            ${!hasTallBar ? `<span class="kpi-gl-metric-label-low text-[8.5px] font-extrabold text-[#117DBA] font-mono leading-none">${c.text}</span>` : ''}
                            <div class="w-full max-w-[36px] rounded-t-md shadow-xs flex items-center justify-center transition-all duration-500"
                                style="height: ${hPct}%; background: linear-gradient(0deg, #0B5A87 0%, #117DBA 55%, #1E94D6 100%);">
                                ${hasTallBar ? `<span class="text-[8.5px] font-extrabold text-white font-mono [writing-mode:vertical-rl] rotate-180 leading-none select-none">${c.text}</span>` : ''}
                            </div>
                        </div>
                    `;
    }).join('')}
            </div>
        </div>
    `;

    const reorderHintBannerHtml = kpiGlReorderMode ? `
        <div class="rounded-xl bg-red-50/90 border border-dashed border-red-300 px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-[10px] text-[#991B1B] font-semibold">
            <span class="flex items-center gap-2">
                <i class="fa-solid fa-up-down-left-right text-red-600"></i>
                <span>Mode Edit Posisi Aktif · Tarik &amp; lepas (drag) kartu papan nama atau gunakan tombol panah untuk mengatur siapa di atas / bawah.</span>
            </span>
            <button type="button" onclick="toggleKpiGlReorderMode(false)"
                class="px-2.5 py-1 rounded-lg bg-[#B91C1C] hover:bg-[#991B1B] text-white text-[9.5px] font-bold">Selesai</button>
        </div>
    ` : '';

    const shCount = memberEntries.filter(e => /section|\bsh\b/i.test(String(e?.mp?.jabatan || ''))).length;
    const glCount = Math.max(0, memberEntries.length - shCount);
    const pengawasCountLabel = (shCount > 0 && glCount > 0)
        ? `${shCount} SH dan ${glCount} GL`
        : (shCount > 0 ? `${shCount} SH` : (glCount > 0 ? `${glCount} GL` : '0 Pengawas'));

    board.innerHTML = `
        <div class="kpi-gl-board-shell rounded-2xl p-3.5 sm:p-5 space-y-4">
            <!-- Banner Judul Dominan Merah di atas Latar Glossy -->
            <div class="flex flex-col items-center justify-center text-center gap-1">
                <div class="inline-flex items-center gap-2.5 px-6 sm:px-10 py-2 rounded-xl bg-gradient-to-r from-[#7F1D1D] via-[#B91C1C] to-[#DC2626] text-white shadow-md shadow-red-900/20 border border-red-400/30">
                    <h3 class="text-sm sm:text-base font-black uppercase tracking-widest leading-none">Monitoring KPI Pengawas</h3>
                </div>
                <p class="text-[10px] font-bold text-gray-500">
                    ${escapeHtml(weekObj?.fullLabel || 'Weekly')} • ${pengawasCountLabel}
                </p>
            </div>

            ${reorderHintBannerHtml}

            ${memberEntries.length === 0
            ? `<div class="kpi-gl-card rounded-xl py-8 px-4 text-center space-y-2">
                       ${centerSummaryHtml}
                       <p class="text-xs font-semibold text-gray-500 pt-3">Belum ada pengawas aktif untuk ditampilkan pada papan KPI.</p>
                   </div>`
            : `
                    <!-- Baris Atas: Leader 1 | Grafik Ringkasan Tim Merah | Leader 2 -->
                    <div class="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-stretch">
                        <div data-kpi-gl-slot-wrap="0" class="lg:col-span-4 flex flex-col justify-center">
                            ${topLeft ? renderKpiGlSingleCardHtml(topLeft.mp, topLeft.rec, glPhotosMap, 0, totalCount) : ''}
                        </div>
                        <div data-kpi-gl-summary="1" class="lg:col-span-4 flex flex-col justify-center">
                            ${centerSummaryHtml}
                        </div>
                        <div data-kpi-gl-slot-wrap="1" class="lg:col-span-4 flex flex-col justify-center">
                            ${topRight ? renderKpiGlSingleCardHtml(topRight.mp, topRight.rec, glPhotosMap, 1, totalCount) : ''}
                        </div>
                    </div>

                    ${gridMembers.length > 0 ? `
                        <!-- Grid 3 Kolom Seluruh Group Leader -->
                        <div id="kpi-gl-bottom-grid" data-kpi-gl-bottom-grid="1" class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
                            ${gridMembers.map((item, gIdx) => renderKpiGlSingleCardHtml(item.mp, item.rec, glPhotosMap, gIdx + 2, totalCount)).join('')}
                        </div>
                    ` : ''}
                `}
        </div>
    `;
}


/* ---------------------------------------------------------------------
 * 8. DASHBOARD DOKUMEN ANALISIS (MANPOWER & KOMISIONING UNIT)
 *    4 Kartu Analitik (Summary + 3 Donut Charts) + Mode Table & Board
 * --------------------------------------------------------------------- */

let docAnalisisViewMode = 'table'; // 'table' | 'board'
let docAnalisisScope = 'all';      // 'all' | 'manpower' | 'unit' | 'attention'
let docAnalisisSort = { col: 'priority', dir: 'asc' };
let docAnalisisPage = 1;
const DOC_ANALISIS_PAGE_SIZE = 20;

let docAnalisisCalYear = null;
let docAnalisisCalMonth = null; // 0..11
let docAnalisisSelectedDate = ''; // 'YYYY-MM-DD' atau ''

function normalizeDocAnalisisIsoDate(rawDate) {
    const clean = String(rawDate || '').trim().slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) return '';
    const [yStr, mStr, dStr] = clean.split('-');
    const y = parseInt(yStr, 10);
    const m = parseInt(mStr, 10);
    const d = parseInt(dStr, 10);
    if (isNaN(y) || isNaN(m) || isNaN(d) || m < 1 || m > 12 || d < 1 || d > 31) return '';
    return clean;
}

function initDocAnalisisCalendarMonthIfNeeded() {
    if (docAnalisisCalYear !== null && docAnalisisCalMonth !== null) return;
    const todayIso = (typeof getTodayISO === 'function' ? getTodayISO() : '') || new Date().toISOString().slice(0, 10);
    const parts = todayIso.split('-');
    const y = parseInt(parts[0], 10);
    const m = parseInt(parts[1], 10) - 1;
    docAnalisisCalYear = isNaN(y) ? new Date().getFullYear() : y;
    docAnalisisCalMonth = (isNaN(m) || m < 0 || m > 11) ? new Date().getMonth() : m;
}

function shiftDocAnalisisCalendarMonth(delta) {
    initDocAnalisisCalendarMonthIfNeeded();
    let nextMonth = docAnalisisCalMonth + (Number(delta) || 0);
    let nextYear = docAnalisisCalYear;
    while (nextMonth < 0) {
        nextMonth += 12;
        nextYear -= 1;
    }
    while (nextMonth > 11) {
        nextMonth -= 12;
        nextYear += 1;
    }
    docAnalisisCalYear = nextYear;
    docAnalisisCalMonth = nextMonth;
    renderDokumenAnalisisDashboard(false);
}

function jumpDocAnalisisCalendarMonth(year, monthIdx) {
    const y = parseInt(year, 10);
    const m = parseInt(monthIdx, 10);
    if (isNaN(y) || isNaN(m) || m < 0 || m > 11) return;
    docAnalisisCalYear = y;
    docAnalisisCalMonth = m;
    renderDokumenAnalisisDashboard(false);
}

function toggleDocAnalisisCalendarDate(isoDate) {
    const clean = normalizeDocAnalisisIsoDate(isoDate);
    if (!clean) return;
    docAnalisisSelectedDate = (docAnalisisSelectedDate === clean) ? '' : clean;
    docAnalisisPage = 1;
    renderDokumenAnalisisDashboard(false);
}

function clearDocAnalisisCalendarDate() {
    docAnalisisSelectedDate = '';
    docAnalisisPage = 1;
    renderDokumenAnalisisDashboard(false);
}

function renderDocAnalisisExpCalendarHtml(calendarBaseRecords) {
    initDocAnalisisCalendarMonthIfNeeded();
    const monthNames = (typeof MONTH_NAMES_ID !== 'undefined' && Array.isArray(MONTH_NAMES_ID) && MONTH_NAMES_ID.length === 12)
        ? MONTH_NAMES_ID
        : ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
    const weekDays = ['MIN', 'SEN', 'SEL', 'RAB', 'KAM', 'JUM', 'SAB'];

    const todayIso = normalizeDocAnalisisIsoDate(typeof getTodayISO === 'function' ? getTodayISO() : '') || new Date().toISOString().slice(0, 10);
    const [todayY, todayM] = todayIso.split('-').map(v => parseInt(v, 10));
    const isCurrentRealMonth = (docAnalisisCalYear === todayY && docAnalisisCalMonth === (todayM - 1));

    const expByDateMap = new Map();
    const prioRankOrder = { urgent: 0, high: 1, normal: 2, low: 3, none: 4 };
    (Array.isArray(calendarBaseRecords) ? calendarBaseRecords : []).forEach(r => {
        const iso = normalizeDocAnalisisIsoDate(r?.dateStr);
        if (!iso) return;
        let bucket = expByDateMap.get(iso);
        if (!bucket) {
            bucket = {
                count: 0,
                topPriority: 'none',
                topRank: 99,
                countsByPrio: { urgent: 0, high: 0, normal: 0, low: 0 },
                sampleTitles: []
            };
            expByDateMap.set(iso, bucket);
        }
        bucket.count += 1;
        const pKey = Object.prototype.hasOwnProperty.call(bucket.countsByPrio, r.priority) ? r.priority : 'low';
        bucket.countsByPrio[pKey] += 1;
        const pRank = prioRankOrder[pKey] ?? 3;
        if (pRank < bucket.topRank) {
            bucket.topRank = pRank;
            bucket.topPriority = pKey;
        }
        if (bucket.sampleTitles.length < 3) {
            bucket.sampleTitles.push(`${r.docShort}: ${r.title}`);
        }
    });

    const year = docAnalisisCalYear;
    const month = docAnalisisCalMonth;
    const firstDayJs = new Date(year, month, 1).getDay(); // 0=Min, 1=Sen, ...
    const leadingBlanks = firstDayJs; // Minggu di kolom 0
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const prevMonthDays = new Date(year, month, 0).getDate();
    const totalCells = Math.ceil((leadingBlanks + daysInMonth) / 7) * 7;

    let monthExpDays = 0;
    let monthExpDocs = 0;
    const monthPrefix = `${year}-${String(month + 1).padStart(2, '0')}-`;
    expByDateMap.forEach((info, iso) => {
        if (iso.startsWith(monthPrefix)) {
            monthExpDays += 1;
            monthExpDocs += info.count;
        }
    });

    const cellsHtml = [];
    for (let idx = 0; idx < totalCells; idx++) {
        if (idx < leadingBlanks) {
            const num = prevMonthDays - leadingBlanks + idx + 1;
            cellsHtml.push(`<span class="doc-cal-day doc-cal-day--outside">${num}</span>`);
            continue;
        }
        const dayNum = idx - leadingBlanks + 1;
        if (dayNum > daysInMonth) {
            const nextNum = dayNum - daysInMonth;
            cellsHtml.push(`<span class="doc-cal-day doc-cal-day--outside">${nextNum}</span>`);
            continue;
        }

        const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
        const info = expByDateMap.get(iso);
        const isToday = iso === todayIso;
        const isSelected = Boolean(docAnalisisSelectedDate && iso === docAnalisisSelectedDate);

        if (info && info.count > 0) {
            const prioCls = `doc-cal-day--${info.topPriority}`;
            const selectedCls = isSelected ? ' doc-cal-day--selected' : '';
            const todayCls = isToday ? ' doc-cal-day--today' : '';
            const dateLabel = (typeof formatDateID === 'function') ? formatDateID(iso) : iso;
            const detailParts = [];
            if (info.countsByPrio.urgent > 0) detailParts.push(`${info.countsByPrio.urgent} Urgent`);
            if (info.countsByPrio.high > 0) detailParts.push(`${info.countsByPrio.high} Kritis`);
            if (info.countsByPrio.normal > 0) detailParts.push(`${info.countsByPrio.normal} Warning`);
            if (info.countsByPrio.low > 0) detailParts.push(`${info.countsByPrio.low} Valid`);
            const tooltipText = `${dateLabel}: ${info.count} dokumen (${detailParts.join(', ')})${info.sampleTitles.length ? ' · ' + info.sampleTitles.join(' | ') : ''}`;
            const countBadge = info.count > 1
                ? `<span class="doc-cal-count">${info.count > 99 ? '99+' : info.count}</span>`
                : '';

            cellsHtml.push(`
                <button type="button" onclick="toggleDocAnalisisCalendarDate('${iso}')"
                    title="${escapeHtml(tooltipText)}"
                    aria-label="${escapeHtml(tooltipText)}"
                    aria-pressed="${isSelected ? 'true' : 'false'}"
                    class="doc-cal-day doc-cal-day--has-exp ${prioCls}${selectedCls}${todayCls}">
                    <span>${dayNum}</span>${countBadge}
                </button>
            `);
        } else {
            const todayCls = isToday ? ' doc-cal-day--today' : '';
            cellsHtml.push(`<span class="doc-cal-day doc-cal-day--empty${todayCls}">${dayNum}</span>`);
        }
    }

    let nearestJumpHtml = '';
    if (monthExpDays === 0 && expByDateMap.size > 0) {
        const curYmScore = year * 12 + month;
        let bestYm = null;
        let bestDist = Infinity;
        expByDateMap.forEach((_, iso) => {
            const [yy, mm] = iso.split('-').map(v => parseInt(v, 10));
            const score = yy * 12 + (mm - 1);
            const dist = Math.abs(score - curYmScore);
            if (dist < bestDist) {
                bestDist = dist;
                bestYm = { y: yy, m: mm - 1 };
            }
        });
        if (bestYm) {
            const targetLabel = `${monthNames[bestYm.m]} ${bestYm.y}`;
            nearestJumpHtml = `
                <button type="button" onclick="jumpDocAnalisisCalendarMonth(${bestYm.y}, ${bestYm.m})"
                    class="doc-cal-jump-btn mt-2 w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[10px] font-semibold transition-colors">
                    <i class="fa-regular fa-calendar-check text-[9.5px]"></i>
                    <span>Lihat EXP di ${escapeHtml(targetLabel)}</span>
                </button>
            `;
        }
    }

    const selectedInfo = docAnalisisSelectedDate ? expByDateMap.get(docAnalisisSelectedDate) : null;
    const selectedBarHtml = docAnalisisSelectedDate ? `
        <div class="doc-cal-selected-bar mt-2.5 px-2.5 py-1.5 rounded-xl flex items-center justify-between gap-2 text-[10px]">
            <div class="min-w-0">
                <p class="font-bold truncate">${escapeHtml(typeof formatDateID === 'function' ? formatDateID(docAnalisisSelectedDate) : docAnalisisSelectedDate)}</p>
                <p class="doc-cal-muted text-[9px]">${selectedInfo ? selectedInfo.count : 0} dokumen exp</p>
            </div>
            <button type="button" onclick="clearDocAnalisisCalendarDate()"
                class="doc-cal-clear-btn shrink-0 px-2 py-1 rounded-lg text-[9.5px] font-bold transition-colors">
                Semua Tgl
            </button>
        </div>
    ` : '';

    return `
        <div class="doc-cal-card rounded-2xl p-4 w-full h-full flex flex-col">
            <div class="flex items-center justify-between gap-2 mb-3.5 shrink-0">
                <h4 class="doc-cal-title text-[15px] xl:text-[17px] font-extrabold tracking-tight truncate">${monthNames[month]}, ${year}</h4>
                <div class="flex items-center gap-1 shrink-0">
                    <button type="button" onclick="shiftDocAnalisisCalendarMonth(-1)" title="Bulan sebelumnya" aria-label="Bulan sebelumnya"
                        class="doc-cal-nav-btn w-8 h-8 xl:w-9 xl:h-9 rounded-full inline-flex items-center justify-center transition-colors">
                        <i class="fa-solid fa-chevron-left text-xs"></i>
                    </button>
                    <button type="button" onclick="shiftDocAnalisisCalendarMonth(1)" title="Bulan berikutnya" aria-label="Bulan berikutnya"
                        class="doc-cal-nav-btn w-8 h-8 xl:w-9 xl:h-9 rounded-full inline-flex items-center justify-center transition-colors">
                        <i class="fa-solid fa-chevron-right text-xs"></i>
                    </button>
                </div>
            </div>

            <div class="grid grid-cols-7 gap-1 mb-2.5 shrink-0">
                ${weekDays.map(d => `<span class="doc-cal-weekday text-center text-[10.5px] xl:text-[11.5px] font-bold tracking-wide select-none">${d}</span>`).join('')}
            </div>

            <div class="doc-cal-days-grid flex-1 grid grid-cols-7 auto-rows-fr gap-x-1 gap-y-1.5 place-items-center">
                ${cellsHtml.join('')}
            </div>

            <div class="mt-2.5 pt-2.5 doc-cal-foot shrink-0">
                ${selectedBarHtml}
                ${nearestJumpHtml}

                <div class="${(selectedBarHtml || nearestJumpHtml) ? 'mt-2 ' : ''}flex items-center justify-between gap-2 text-[11px]">
                    <span class="doc-cal-muted truncate">${monthExpDays > 0 ? `<strong class="doc-cal-strong font-mono">${monthExpDays}</strong> tgl · <strong class="doc-cal-strong font-mono">${monthExpDocs}</strong> dok` : 'Tidak ada tgl exp bulan ini'}</span>
                    ${!isCurrentRealMonth ? `<button type="button" onclick="jumpDocAnalisisCalendarMonth(${todayY}, ${todayM - 1})" class="doc-cal-today-btn shrink-0 font-bold hover:underline">Bulan Ini</button>` : ''}
                </div>

                <div class="mt-2 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[10.5px] doc-cal-muted">
                    <span class="inline-flex items-center gap-1.5"><span class="doc-cal-legend-dot bg-[#18181B]"></span>Urgent</span>
                    <span class="inline-flex items-center gap-1.5"><span class="doc-cal-legend-dot bg-[#EF4444]"></span>Kritis</span>
                    <span class="inline-flex items-center gap-1.5"><span class="doc-cal-legend-dot bg-[#FACC15]"></span>Warning</span>
                    <span class="inline-flex items-center gap-1.5"><span class="doc-cal-legend-dot bg-[#10B981]"></span>Valid</span>
                </div>
            </div>
        </div>
    `;
}

const DOC_TYPE_VISUAL_META = {
    PERMIT_BIB: { short: 'Permit BIB', color: '#2563EB', pillCls: 'bg-blue-500 text-white' },
    PERMIT_TIA: { short: 'Permit TIA', color: '#10B981', pillCls: 'bg-emerald-500 text-white' },
    MCU: { short: 'MCU', color: '#84CC16', pillCls: 'bg-lime-500 text-white' },
    SIO: { short: 'SIO', color: '#A855F7', pillCls: 'bg-purple-500 text-white' },
    SIMPOL: { short: 'SIMPOL', color: '#F43F5E', pillCls: 'bg-rose-500 text-white' },
    LOTOTO: { short: 'LOTOTO', color: '#F97316', pillCls: 'bg-orange-500 text-white' },
    KETINGGIAN: { short: 'Ketinggian', color: '#EC4899', pillCls: 'bg-pink-500 text-white' },
    KOMISIONING_BIB: { short: 'Kom. BIB', color: '#0EA5E9', pillCls: 'bg-sky-500 text-white' },
    KOMISIONING_TIA: { short: 'Kom. TIA', color: '#06B6D4', pillCls: 'bg-cyan-500 text-white' },
    KOMISIONING_TMA: { short: 'Kom. TMA', color: '#6366F1', pillCls: 'bg-indigo-500 text-white' }
};

function buildDokumenAnalisisDataset() {
    const records = [];
    const mpList = Array.isArray(typeof manpowerState !== 'undefined' ? manpowerState : []) ? manpowerState : [];
    const rawUnitList = Array.isArray(typeof komisioningState !== 'undefined' ? komisioningState : []) ? komisioningState : [];
    const unitList = typeof isKomisioningLtwtOrLiftingUnit === 'function'
        ? rawUnitList.filter(isKomisioningLtwtOrLiftingUnit)
        : rawUnitList;

    const classifyRecord = (docKey, dateStr) => {
        const cleanDate = String(dateStr || '').trim();
        if (!cleanDate) {
            return {
                ev: { level: 'none', diffDays: null, subText: 'Belum Diisi', subColor: 'text-gray-400' },
                priority: 'none',
                priorityLabel: 'None',
                priorityRank: 4,
                isAttention: false
            };
        }
        const ev = typeof evaluateDocumentStatus === 'function'
            ? evaluateDocumentStatus(docKey, cleanDate)
            : { level: 'aman', diffDays: 99, subText: '-', subColor: 'text-emerald-600' };

        if (ev.level === 'mati') {
            return { ev, priority: 'urgent', priorityLabel: 'Urgent', priorityRank: 0, isAttention: true };
        }
        if (ev.level === 'kritis') {
            return { ev, priority: 'high', priorityLabel: 'High', priorityRank: 1, isAttention: true };
        }
        if (ev.level === 'warning') {
            return { ev, priority: 'normal', priorityLabel: 'Normal', priorityRank: 2, isAttention: true };
        }
        return { ev, priority: 'low', priorityLabel: 'Low', priorityRank: 3, isAttention: false };
    };

    // 1. Ambil seluruh dokumen wajib dari Data Manpower
    mpList.forEach(mp => {
        const allowed = typeof getAllowedDocsForRole === 'function' ? getAllowedDocsForRole(mp.jabatan) : [];
        allowed.forEach(docKey => {
            const rawDate = docKey === 'MCU'
                ? (typeof getEffectiveMcuDate === 'function' ? getEffectiveMcuDate(mp) : (mp.docs?.MCU || ''))
                : (mp.docs?.[docKey] || '');
            const st = classifyRecord(docKey, rawDate);
            const ruleLabel = (typeof DOC_RULES !== 'undefined' && DOC_RULES[docKey]?.label) || DOC_TYPE_VISUAL_META[docKey]?.short || docKey;
            records.push({
                uid: `mp-${mp.id}-${docKey}`,
                source: 'manpower',
                sourceLabel: 'Karyawan',
                id: Number(mp.id),
                title: String(mp.nama || '-'),
                code: String(mp.nrp || '-'),
                meta: `${mp.jabatan || '-'}${mp.perusahaan ? ' • ' + mp.perusahaan : ''}`,
                docKey,
                docLabel: ruleLabel,
                docShort: DOC_TYPE_VISUAL_META[docKey]?.short || ruleLabel,
                dateStr: String(rawDate || '').trim(),
                diffDays: st.ev.diffDays,
                subText: st.ev.subText,
                level: st.ev.level,
                priority: st.priority,
                priorityLabel: st.priorityLabel,
                priorityRank: st.priorityRank,
                isAttention: st.isAttention
            });
        });
    });

    // 2. Ambil seluruh dokumen Komisioning BIB, TIA, TMA dari Data Komisioning Unit
    unitList.forEach(unit => {
        ['KOMISIONING_BIB', 'KOMISIONING_TIA', 'KOMISIONING_TMA'].forEach(docKey => {
            const rawDate = String(unit[docKey] || '').trim();
            const st = classifyRecord(docKey, rawDate);
            const ruleLabel = (typeof DOC_RULES !== 'undefined' && DOC_RULES[docKey]?.label) || DOC_TYPE_VISUAL_META[docKey]?.short || docKey;
            records.push({
                uid: `unit-${unit.id}-${docKey}`,
                source: 'unit',
                sourceLabel: 'Komisioning Unit',
                id: Number(unit.id),
                title: String(unit.no_unit || '-'),
                code: String(unit.kategori_unit || 'Unit').toUpperCase(),
                meta: String(unit.model_tipe || '-'),
                docKey,
                docLabel: ruleLabel,
                docShort: DOC_TYPE_VISUAL_META[docKey]?.short || ruleLabel,
                dateStr: rawDate,
                diffDays: st.ev.diffDays,
                subText: st.ev.subText,
                level: st.ev.level,
                priority: st.priority,
                priorityLabel: st.priorityLabel,
                priorityRank: st.priorityRank,
                isAttention: st.isAttention
            });
        });
    });

    return { records, mpCount: mpList.length, unitCount: unitList.length };
}

function setDocAnalisisViewMode(mode) {
    docAnalisisViewMode = mode === 'board' ? 'board' : 'table';
    const btnTable = document.getElementById('btn-doc-view-table');
    const btnBoard = document.getElementById('btn-doc-view-board');
    if (btnTable && btnBoard) {
        const activeCls = 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold bg-white text-teal-600 shadow-2xs transition-all';
        const idleCls = 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-semibold text-gray-500 hover:text-gray-800 transition-all';
        btnTable.className = docAnalisisViewMode === 'table' ? activeCls : idleCls;
        btnBoard.className = docAnalisisViewMode === 'board' ? activeCls : idleCls;
    }
    renderDokumenAnalisisDashboard(false);
}

function setDocAnalisisScope(scope) {
    docAnalisisScope = scope || 'all';
    docAnalisisPage = 1;
    document.querySelectorAll('#doc-analisis-scope-tabs .doc-scope-tab').forEach(btn => {
        const isAct = btn.getAttribute('data-doc-scope') === docAnalisisScope;
        btn.classList.toggle('border-teal-600', isAct);
        btn.classList.toggle('font-bold', isAct);
        btn.classList.toggle('text-gray-900', isAct);
        btn.classList.toggle('border-transparent', !isAct);
        btn.classList.toggle('font-medium', !isAct);
        btn.classList.toggle('text-gray-500', !isAct);
    });
    renderDokumenAnalisisDashboard(false);
}

function onDocAnalisisSearchInput(inputEl) {
    if (typeof scheduleDebouncedSearch === 'function') {
        scheduleDebouncedSearch('doc-analisis-search', () => handleDocAnalisisFilterChange(), inputEl, 140);
    } else {
        handleDocAnalisisFilterChange();
    }
}

function handleDocAnalisisFilterChange() {
    docAnalisisPage = 1;
    renderDokumenAnalisisDashboard(false);
}

function quickFilterDocAnalisisByPriority(priorityVal) {
    const sel = document.getElementById('doc-analisis-priority-filter');
    if (sel) {
        sel.value = (sel.value === priorityVal) ? 'ALL' : priorityVal;
    }
    docAnalisisPage = 1;
    renderDokumenAnalisisDashboard(false);
}

function quickFilterDocAnalisisByType(typeVal) {
    const sel = document.getElementById('doc-analisis-type-filter');
    if (typeVal === 'KOMISIONING_GROUP') {
        if (sel) sel.value = 'ALL';
        setDocAnalisisScope(docAnalisisScope === 'unit' ? 'all' : 'unit');
        return;
    }
    if (sel) {
        sel.value = (sel.value === typeVal) ? 'ALL' : typeVal;
    }
    docAnalisisPage = 1;
    renderDokumenAnalisisDashboard(false);
}

function toggleDocAnalisisSort(col) {
    if (docAnalisisSort.col === col) {
        docAnalisisSort.dir = docAnalisisSort.dir === 'asc' ? 'desc' : 'asc';
    } else {
        docAnalisisSort = { col, dir: 'asc' };
    }
    docAnalisisPage = 1;
    renderDokumenAnalisisDashboard(false);
}

function setDocAnalisisPage(nextPage) {
    docAnalisisPage = Math.max(1, Number(nextPage) || 1);
    renderDokumenAnalisisDashboard(false);
}

function renderDocPriorityFlagHtml(priority) {
    const cfgMap = {
        urgent: { ring: 'border-gray-900 bg-gray-100 text-gray-900', title: 'Urgent · Expired / Lewat Batas' },
        high: { ring: 'border-red-400 bg-red-50/70 text-red-600', title: 'High · Kritis Mendekati Expired' },
        normal: { ring: 'border-amber-400 bg-amber-50/70 text-amber-500', title: 'Normal · Masa Warning' },
        low: { ring: 'border-emerald-300 bg-emerald-50/60 text-emerald-500', title: 'Low · Dokumen Valid / Aman' },
        none: { ring: 'border-gray-200 bg-gray-50 text-gray-300', title: 'None · Tanggal Belum Diisi' }
    };
    const c = cfgMap[priority] || cfgMap.none;
    return `
        <span title="${c.title}"
            class="inline-flex items-center justify-center w-7 h-7 rounded-full border ${c.ring}">
            <i class="fa-regular fa-flag text-[10.5px]"></i>
        </span>
    `;
}

function renderDokumenAnalisisDashboard(rebuildCharts = true) {
    const { records, mpCount, unitCount } = buildDokumenAnalisisDataset();

    // Hitung statistik global
    const totalTracked = records.length;
    const mpRecords = records.filter(r => r.source === 'manpower');
    const unitRecords = records.filter(r => r.source === 'unit');
    const attentionRecords = records.filter(r => r.isAttention);

    const urgentCount = records.filter(r => r.priority === 'urgent').length;
    const highCount = records.filter(r => r.priority === 'high').length;
    const normalCount = records.filter(r => r.priority === 'normal').length;
    const lowCount = records.filter(r => r.priority === 'low').length;
    const noneCount = records.filter(r => r.priority === 'none').length;

    const filledCount = totalTracked - noneCount;
    const expCritCount = urgentCount + highCount;
    const compliancePct = filledCount > 0 ? ((lowCount / filledCount) * 100).toFixed(1) : '0.0';

    // Update badge global sidebar & overview
    const sidebarBadge = document.getElementById('sidebar-warning-badge');
    if (sidebarBadge) sidebarBadge.textContent = String(attentionRecords.length);
    const overviewCount = document.getElementById('overview-warning-count');
    if (overviewCount) {
        if (typeof animateNumericElement === 'function') {
            animateNumericElement(overviewCount, attentionRecords.length, { decimals: 0, duration: 900 });
        } else {
            overviewCount.textContent = String(attentionRecords.length);
        }
    }

    // Update counter sub-tab
    const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = String(v); };
    setTxt('doc-scope-count-all', totalTracked);
    setTxt('doc-scope-count-manpower', mpRecords.length);
    setTxt('doc-scope-count-unit', unitRecords.length);
    setTxt('doc-scope-count-attention', attentionRecords.length);

    // Hitung sebaran per Jenis Dokumen (yang terisi tanggalnya)
    const countTypeFilled = (k) => records.filter(r => r.docKey === k && r.dateStr).length;
    const komFilledTotal = records.filter(r => r.source === 'unit' && r.dateStr).length;
    const stageItems = [
        { key: 'PERMIT_BIB', label: 'Permit BIB', color: '#2563EB', count: countTypeFilled('PERMIT_BIB') },
        { key: 'PERMIT_TIA', label: 'Permit TIA', color: '#10B981', count: countTypeFilled('PERMIT_TIA') },
        { key: 'MCU', label: 'MCU', color: '#84CC16', count: countTypeFilled('MCU') },
        { key: 'SIO', label: 'SIO', color: '#A855F7', count: countTypeFilled('SIO') },
        { key: 'SIMPOL', label: 'SIMPOL', color: '#F43F5E', count: countTypeFilled('SIMPOL') },
        { key: 'LOTOTO', label: 'LOTOTO', color: '#FB923C', count: countTypeFilled('LOTOTO') },
        { key: 'KETINGGIAN', label: 'Ketinggian', color: '#EC4899', count: countTypeFilled('KETINGGIAN') },
        { key: 'KOMISIONING_GROUP', label: 'Komisioning', color: '#0EA5E9', count: komFilledTotal }
    ];

    const pad2 = (n) => (n > 0 && n < 10) ? `0${n}` : String(n);

    // 1. RENDER 4 KARTU ANALITIK ATAS (REFERENSI FOTO 1)
    const topHost = document.getElementById('dokumen-analisis-top-cards');
    if (topHost && rebuildCharts) {
        topHost.innerHTML = `
            <!-- Kartu 1: Ringkasan (Summary) -->
            <div class="bg-white rounded-2xl border border-gray-200 p-4 shadow-sm flex flex-col justify-between">
                <div class="flex items-center justify-between gap-2 mb-3">
                    <h4 class="text-xs font-extrabold text-gray-800 tracking-tight">Ringkasan</h4>
                    <span class="text-[9.5px] font-semibold text-gray-400">${mpCount} MP • ${unitCount} Unit</span>
                </div>
                <div class="space-y-3 my-auto">
                    <div class="flex items-center gap-3">
                        <span class="w-10 h-10 rounded-full bg-[#FF8A5B] text-white flex items-center justify-center shrink-0 shadow-xs">
                            <i class="fa-regular fa-folder-open text-sm"></i>
                        </span>
                        <div class="min-w-0">
                            <p class="text-[10px] font-medium text-gray-500 leading-tight">Total Dokumen Terpantau</p>
                            <p class="text-lg font-extrabold text-gray-900 leading-tight font-mono mt-0.5">${totalTracked.toLocaleString('id-ID')}</p>
                        </div>
                    </div>
                    <div class="flex items-center gap-3">
                        <span class="w-10 h-10 rounded-full bg-[#F43F7E] text-white flex items-center justify-center shrink-0 shadow-xs">
                            <i class="fa-solid fa-clock-rotate-left text-sm"></i>
                        </span>
                        <div class="min-w-0">
                            <p class="text-[10px] font-medium text-gray-500 leading-tight">Perlu Tindak Lanjut</p>
                            <p class="text-lg font-extrabold text-gray-900 leading-tight font-mono mt-0.5">${attentionRecords.length.toLocaleString('id-ID')}</p>
                        </div>
                    </div>
                    <div class="flex items-center gap-3">
                        <span class="w-10 h-10 rounded-full bg-[#10B981] text-white flex items-center justify-center shrink-0 shadow-xs">
                            <i class="fa-solid fa-shield-halved text-sm"></i>
                        </span>
                        <div class="min-w-0">
                            <p class="text-[10px] font-medium text-gray-500 leading-tight">Kepatuhan Valid (${lowCount})</p>
                            <p class="text-lg font-extrabold text-gray-900 leading-tight font-mono mt-0.5">${compliancePct}%</p>
                        </div>
                    </div>
                </div>
            </div>

            <!-- Kartu 2: Status Dokumen (Donut Score) -->
            <div class="bg-white rounded-2xl border border-gray-200 p-4 shadow-sm flex flex-col justify-between">
                <div class="flex items-center justify-between gap-2 mb-3">
                    <h4 class="text-xs font-extrabold text-gray-800 tracking-tight">Status Dokumen</h4>
                    <span class="text-[9.5px] font-semibold text-gray-400">Aktif &amp; Exp</span>
                </div>
                <div class="flex items-center gap-3.5 my-auto">
                    <div class="relative w-[108px] h-[108px] shrink-0">
                        <canvas id="doc-chart-status"></canvas>
                        <div class="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                            <span class="text-[9.5px] font-medium text-gray-400 leading-none">Total</span>
                            <span class="text-lg font-extrabold text-gray-900 font-mono leading-tight mt-0.5">${filledCount}</span>
                        </div>
                    </div>
                    <div class="flex-1 min-w-0 space-y-2">
                        <button type="button" onclick="quickFilterDocAnalisisByPriority('urgent')"
                            class="w-full text-left hover:bg-gray-50 rounded-lg px-1.5 py-0.5 -mx-1.5 transition-colors">
                            <p class="flex items-center gap-1.5 text-[10px] text-gray-500"><span class="w-2 h-2 rounded-full bg-[#EF4444] shrink-0"></span><span class="truncate">Expired &amp; Kritis</span></p>
                            <p class="text-xs font-extrabold text-gray-900 pl-3.5 font-mono">${pad2(expCritCount)}</p>
                        </button>
                        <button type="button" onclick="quickFilterDocAnalisisByPriority('low')"
                            class="w-full text-left hover:bg-gray-50 rounded-lg px-1.5 py-0.5 -mx-1.5 transition-colors">
                            <p class="flex items-center gap-1.5 text-[10px] text-gray-500"><span class="w-2 h-2 rounded-full bg-[#10B981] shrink-0"></span><span class="truncate">Valid / Aman</span></p>
                            <p class="text-xs font-extrabold text-gray-900 pl-3.5 font-mono">${pad2(lowCount)}</p>
                        </button>
                        <button type="button" onclick="quickFilterDocAnalisisByPriority('normal')"
                            class="w-full text-left hover:bg-gray-50 rounded-lg px-1.5 py-0.5 -mx-1.5 transition-colors">
                            <p class="flex items-center gap-1.5 text-[10px] text-gray-500"><span class="w-2 h-2 rounded-full bg-[#FACC15] shrink-0"></span><span class="truncate">Warning</span></p>
                            <p class="text-xs font-extrabold text-gray-900 pl-3.5 font-mono">${pad2(normalCount)}</p>
                        </button>
                    </div>
                </div>
            </div>

            <!-- Kartu 3: Jenis Dokumen (Multi-Segment Donut Stages) -->
            <div class="bg-white rounded-2xl border border-gray-200 p-4 shadow-sm flex flex-col justify-between">
                <div class="flex items-center justify-between gap-2 mb-3">
                    <h4 class="text-xs font-extrabold text-gray-800 tracking-tight">Jenis Dokumen</h4>
                    <span class="text-[9.5px] font-semibold text-gray-400">MP &amp; Unit</span>
                </div>
                <div class="flex items-center gap-3 my-auto">
                    <div class="relative w-[104px] h-[104px] shrink-0">
                        <canvas id="doc-chart-types"></canvas>
                        <div class="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                            <span class="text-[9.5px] font-medium text-gray-400 leading-none">Terisi</span>
                            <span class="text-lg font-extrabold text-gray-900 font-mono leading-tight mt-0.5">${filledCount}</span>
                        </div>
                    </div>
                    <div class="flex-1 min-w-0 grid grid-cols-2 gap-x-2 gap-y-1.5">
                        ${stageItems.map(st => `
                            <button type="button" onclick="quickFilterDocAnalisisByType('${st.key}')"
                                class="text-left hover:bg-gray-50 rounded-md px-1 py-0.5 -mx-1 transition-colors min-w-0">
                                <p class="flex items-center gap-1 text-[9.5px] text-gray-500 truncate">
                                    <span class="w-1.5 h-1.5 rounded-full shrink-0" style="background:${st.color};"></span>
                                    <span class="truncate">${st.label}</span>
                                </p>
                                <p class="text-[11px] font-extrabold text-gray-900 pl-2.5 font-mono leading-tight">${pad2(st.count)}</p>
                            </button>
                        `).join('')}
                    </div>
                </div>
            </div>

            <!-- Kartu 4: Prioritas (Donut Priority) -->
            <div class="bg-white rounded-2xl border border-gray-200 p-4 shadow-sm flex flex-col justify-between">
                <div class="flex items-center justify-between gap-2 mb-3">
                    <h4 class="text-xs font-extrabold text-gray-800 tracking-tight">Prioritas</h4>
                    <span class="text-[9.5px] font-semibold text-gray-400">Early Warning</span>
                </div>
                <div class="flex items-center gap-3 my-auto">
                    <div class="relative w-[104px] h-[104px] shrink-0">
                        <canvas id="doc-chart-priority"></canvas>
                        <div class="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                            <span class="text-[9.5px] font-medium text-gray-400 leading-none">Total</span>
                            <span class="text-lg font-extrabold text-gray-900 font-mono leading-tight mt-0.5">${totalTracked}</span>
                        </div>
                    </div>
                    <div class="flex-1 min-w-0 grid grid-cols-2 gap-x-2 gap-y-2">
                        <button type="button" onclick="quickFilterDocAnalisisByPriority('urgent')"
                            class="text-left hover:bg-gray-50 rounded-md px-1 py-0.5 -mx-1 transition-colors">
                            <p class="flex items-center gap-1 text-[9.5px] text-gray-500"><span class="w-1.5 h-1.5 rounded-full bg-[#111827] shrink-0"></span>Urgent</p>
                            <p class="text-[11px] font-extrabold text-gray-900 pl-2.5 font-mono leading-tight">${pad2(urgentCount)}</p>
                        </button>
                        <button type="button" onclick="quickFilterDocAnalisisByPriority('low')"
                            class="text-left hover:bg-gray-50 rounded-md px-1 py-0.5 -mx-1 transition-colors">
                            <p class="flex items-center gap-1 text-[9.5px] text-gray-500"><span class="w-1.5 h-1.5 rounded-full bg-[#10B981] shrink-0"></span>Low</p>
                            <p class="text-[11px] font-extrabold text-gray-900 pl-2.5 font-mono leading-tight">${pad2(lowCount)}</p>
                        </button>
                        <button type="button" onclick="quickFilterDocAnalisisByPriority('high')"
                            class="text-left hover:bg-gray-50 rounded-md px-1 py-0.5 -mx-1 transition-colors">
                            <p class="flex items-center gap-1 text-[9.5px] text-gray-500"><span class="w-1.5 h-1.5 rounded-full bg-[#EF4444] shrink-0"></span>High</p>
                            <p class="text-[11px] font-extrabold text-gray-900 pl-2.5 font-mono leading-tight">${pad2(highCount)}</p>
                        </button>
                        <button type="button" onclick="quickFilterDocAnalisisByPriority('none')"
                            class="text-left hover:bg-gray-50 rounded-md px-1 py-0.5 -mx-1 transition-colors">
                            <p class="flex items-center gap-1 text-[9.5px] text-gray-500"><span class="w-1.5 h-1.5 rounded-full bg-[#E5E7EB] shrink-0"></span>None</p>
                            <p class="text-[11px] font-extrabold text-gray-900 pl-2.5 font-mono leading-tight">${pad2(noneCount)}</p>
                        </button>
                        <button type="button" onclick="quickFilterDocAnalisisByPriority('normal')"
                            class="text-left hover:bg-gray-50 rounded-md px-1 py-0.5 -mx-1 transition-colors col-span-2">
                            <p class="flex items-center gap-1 text-[9.5px] text-gray-500"><span class="w-1.5 h-1.5 rounded-full bg-[#FACC15] shrink-0"></span>Normal (Warning)</p>
                            <p class="text-[11px] font-extrabold text-gray-900 pl-2.5 font-mono leading-tight">${pad2(normalCount)}</p>
                        </button>
                    </div>
                </div>
            </div>
        `;

        // Render 3 Donut Charts (Chart.js)
        if (typeof Chart !== 'undefined') {
            const makeDocDonut = (instanceKey, canvasId, labels, dataArr, colors, cutout = '68%') => {
                kpiDestroyChart(instanceKey);
                const cv = document.getElementById(canvasId);
                if (!cv) return;
                const hasData = dataArr.some(v => v > 0);
                kpiSeChartInstances[instanceKey] = new Chart(cv.getContext('2d'), {
                    type: 'doughnut',
                    data: {
                        labels: hasData ? labels : ['Belum Ada Data'],
                        datasets: [{
                            data: hasData ? dataArr : [1],
                            backgroundColor: hasData ? colors : ['#E5E7EB'],
                            borderWidth: hasData ? 2.5 : 0,
                            borderColor: '#FFFFFF',
                            hoverOffset: 3
                        }]
                    },
                    options: {
                        responsive: true,
                        maintainAspectRatio: false,
                        cutout,
                        plugins: {
                            legend: { display: false },
                            tooltip: { enabled: hasData }
                        }
                    }
                });
            };

            makeDocDonut(
                'docStatus',
                'doc-chart-status',
                ['Expired & Kritis', 'Valid / Aman', 'Warning'],
                [expCritCount, lowCount, normalCount],
                ['#EF4444', '#10B981', '#FACC15'],
                '68%'
            );

            makeDocDonut(
                'docTypes',
                'doc-chart-types',
                stageItems.map(s => s.label),
                stageItems.map(s => s.count),
                stageItems.map(s => s.color),
                '65%'
            );

            makeDocDonut(
                'docPriority',
                'doc-chart-priority',
                ['Urgent (Expired)', 'High (Kritis)', 'Normal (Warning)', 'Low (Aman)', 'None (Kosong)'],
                [urgentCount, highCount, normalCount, lowCount, noneCount],
                ['#111827', '#EF4444', '#FACC15', '#10B981', '#E5E7EB'],
                '68%'
            );
        }
    }

    // 2. FILTER & SORT DATASET UNTUK TABLE / BOARD
    const listEl = document.getElementById('dokumen-warning-list');
    if (!listEl) return;

    const searchQ = (document.getElementById('doc-analisis-search')?.value || '').trim().toLowerCase();
    const typeFilter = document.getElementById('doc-analisis-type-filter')?.value || 'ALL';
    const prioFilter = document.getElementById('doc-analisis-priority-filter')?.value || 'ALL';

    const calendarBaseRecords = records.filter(r => {
        if (docAnalisisScope === 'manpower' && r.source !== 'manpower') return false;
        if (docAnalisisScope === 'unit' && r.source !== 'unit') return false;
        if (docAnalisisScope === 'attention' && !r.isAttention) return false;
        if (typeFilter !== 'ALL' && r.docKey !== typeFilter) return false;
        if (prioFilter !== 'ALL' && r.priority !== prioFilter) return false;
        if (searchQ) {
            const hay = `${r.title} ${r.code} ${r.meta} ${r.docLabel} ${r.sourceLabel} ${r.subText}`.toLowerCase();
            if (!hay.includes(searchQ)) return false;
        }
        return true;
    });

    if (docAnalisisSelectedDate) {
        const stillExists = calendarBaseRecords.some(r => normalizeDocAnalisisIsoDate(r.dateStr) === docAnalisisSelectedDate);
        if (!stillExists) {
            docAnalisisSelectedDate = '';
        }
    }

    let filtered = docAnalisisSelectedDate
        ? calendarBaseRecords.filter(r => normalizeDocAnalisisIsoDate(r.dateStr) === docAnalisisSelectedDate)
        : [...calendarBaseRecords];

    const dirMul = docAnalisisSort.dir === 'asc' ? 1 : -1;
    filtered.sort((a, b) => {
        if (docAnalisisSort.col === 'title') return a.title.localeCompare(b.title, 'id') * dirMul;
        if (docAnalisisSort.col === 'date') {
            const da = a.dateStr || '9999-12-31';
            const db = b.dateStr || '9999-12-31';
            return da.localeCompare(db) * dirMul;
        }
        if (docAnalisisSort.col === 'doc') return a.docLabel.localeCompare(b.docLabel, 'id') * dirMul;
        if (docAnalisisSort.col === 'source') return a.sourceLabel.localeCompare(b.sourceLabel, 'id') * dirMul;
        // Default: priority rank lalu sisa hari paling mendesak
        if (a.priorityRank !== b.priorityRank) return (a.priorityRank - b.priorityRank) * dirMul;
        const diffA = a.diffDays === null ? 99999 : a.diffDays;
        const diffB = b.diffDays === null ? 99999 : b.diffDays;
        if (diffA !== diffB) return (diffA - diffB) * dirMul;
        return a.title.localeCompare(b.title, 'id');
    });

    const calendarPanelHtml = renderDocAnalisisExpCalendarHtml(calendarBaseRecords);
    let mainContentHtml = '';

    if (filtered.length === 0) {
        mainContentHtml = `
            <div class="rounded-xl border border-gray-200/80 bg-white/70 p-10 text-center flex-1 flex flex-col items-center justify-center">
                <span class="w-12 h-12 rounded-full bg-emerald-50 text-emerald-500 inline-flex items-center justify-center mb-2.5">
                    <i class="fa-solid fa-circle-check text-xl"></i>
                </span>
                <p class="text-xs font-bold text-gray-800">Tidak Ada Data Dokumen yang Cocok</p>
                <p class="text-[10.5px] text-gray-400 mt-1">Ubah filter atau pastikan data di menu Data Manpower &amp; Komisioning Unit sudah terisi.</p>
            </div>
        `;
    } else if (docAnalisisViewMode === 'board') {
        // MODE BOARD (Kanban 4 Kolom Prioritas + Kalender EXP di Sisi Kanan)
        const columns = [
            { key: 'urgent', title: 'Urgent (Expired)', dot: 'bg-gray-900', badge: 'bg-gray-900 text-white' },
            { key: 'high', title: 'High (Kritis)', dot: 'bg-red-500', badge: 'bg-red-50 text-red-700' },
            { key: 'normal', title: 'Normal (Warning)', dot: 'bg-amber-400', badge: 'bg-amber-50 text-amber-700' },
            { key: 'low', title: 'Valid / Aman', dot: 'bg-emerald-500', badge: 'bg-emerald-50 text-emerald-700' }
        ];
        mainContentHtml = `
            <div class="doc-board-grid grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 flex-1 min-w-0">
                ${columns.map(col => {
            const colItems = filtered.filter(r => r.priority === col.key);
            return `
                        <div class="doc-board-col rounded-xl bg-white/80 border border-gray-200/80 p-2 flex flex-col xl:h-[540px] max-h-[540px] min-w-0">
                            <div class="doc-board-col-head flex items-center justify-between gap-1.5 pb-1.5 mb-2 border-b border-gray-100">
                                <span class="flex items-center gap-1.5 text-[10.5px] font-extrabold text-gray-800 min-w-0">
                                    <span class="w-2 h-2 rounded-full shrink-0 ${col.dot}"></span>
                                    <span class="truncate">${col.title}</span>
                                </span>
                                <span class="px-1.5 py-0.5 rounded-full text-[9px] font-bold font-mono shrink-0 ${col.badge}">${colItems.length}</span>
                            </div>
                            <div class="space-y-1.5 overflow-y-auto pr-0.5 flex-1">
                                ${colItems.length ? colItems.slice(0, 40).map(r => {
                const pillCls = DOC_TYPE_VISUAL_META[r.docKey]?.pillCls || 'bg-gray-700 text-white';
                const actFn = r.source === 'manpower'
                    ? `openManpowerDetailModal(${Number(r.id)})`
                    : `openKomisioningDetailModal(${Number(r.id)})`;
                return `
                                        <button type="button" onclick="${actFn}"
                                            class="doc-board-card w-full text-left p-2 rounded-xl bg-white border border-gray-200/85 hover:border-teal-400 shadow-2xs hover:shadow-sm transition-all space-y-1">
                                            <div class="flex items-center justify-between gap-1">
                                                <span class="px-1.5 py-0.5 rounded-full text-[8px] font-bold truncate ${pillCls}">${escapeHtml(r.docShort)}</span>
                                                <span class="doc-board-card-source text-[8.5px] font-semibold text-gray-400 shrink-0">${r.source === 'manpower' ? 'Karyawan' : 'Unit'}</span>
                                            </div>
                                            <p class="doc-board-card-title text-[10.5px] font-bold text-gray-900 truncate">${escapeHtml(r.title)}</p>
                                            <p class="doc-board-card-meta text-[9px] text-gray-500 truncate">${escapeHtml(r.code)} • ${escapeHtml(r.meta)}</p>
                                            <div class="doc-board-card-foot pt-1 border-t border-gray-100 flex items-center justify-between gap-1 text-[9px]">
                                                <span class="doc-board-card-date font-mono text-gray-600 truncate">${r.dateStr ? formatDateID(r.dateStr) : '-'}</span>
                                                <span class="font-bold shrink-0 ${r.priority === 'urgent' ? 'text-gray-900' : (r.priority === 'high' ? 'text-red-600' : (r.priority === 'normal' ? 'text-amber-600' : 'text-emerald-600'))}">${escapeHtml(r.subText)}</span>
                                            </div>
                                        </button>
                                    `;
            }).join('') : '<p class="py-6 text-center text-[10px] text-gray-400">Tidak ada dokumen</p>'}
                            </div>
                        </div>
                    `;
        }).join('')}
            </div>
        `;
    } else {
        // MODE TABLE (Clean Table + Stage Pills + Flag Priority + Pagination + Kalender EXP)
        const totalPages = Math.max(1, Math.ceil(filtered.length / DOC_ANALISIS_PAGE_SIZE));
        if (docAnalisisPage > totalPages) docAnalisisPage = totalPages;
        const startIdx = (docAnalisisPage - 1) * DOC_ANALISIS_PAGE_SIZE;
        const pageRows = filtered.slice(startIdx, startIdx + DOC_ANALISIS_PAGE_SIZE);

        const sortIcon = (col) => {
            if (docAnalisisSort.col !== col) return '<i class="fa-solid fa-sort text-[8.5px] text-gray-300 ml-1"></i>';
            return docAnalisisSort.dir === 'asc'
                ? '<i class="fa-solid fa-sort-up text-[8.5px] text-teal-600 ml-1"></i>'
                : '<i class="fa-solid fa-sort-down text-[8.5px] text-teal-600 ml-1"></i>';
        };

        mainContentHtml = `
            <div class="flex-1 min-w-0 rounded-xl border border-gray-200/80 overflow-hidden flex flex-col">
                <div class="flex-1 overflow-x-auto">
                    <table class="w-full text-left border-collapse text-[11px] min-w-[780px]">
                        <thead>
                            <tr class="text-[10px] uppercase tracking-wider text-gray-500 border-b border-gray-200">
                                <th class="py-2.5 px-4 cursor-pointer select-none" onclick="toggleDocAnalisisSort('title')">Nama / No Unit ${sortIcon('title')}</th>
                                <th class="py-2.5 px-3 cursor-pointer select-none" onclick="toggleDocAnalisisSort('date')">Berlaku s/d ${sortIcon('date')}</th>
                                <th class="py-2.5 px-3 cursor-pointer select-none" onclick="toggleDocAnalisisSort('priority')">Sisa Hari ${sortIcon('priority')}</th>
                                <th class="py-2.5 px-3 cursor-pointer select-none" onclick="toggleDocAnalisisSort('doc')">Dokumen ${sortIcon('doc')}</th>
                                <th class="py-2.5 px-3 text-center cursor-pointer select-none" onclick="toggleDocAnalisisSort('priority')">Prioritas ${sortIcon('priority')}</th>
                                <th class="py-2.5 px-3 cursor-pointer select-none" onclick="toggleDocAnalisisSort('source')">Sumber ${sortIcon('source')}</th>
                                <th class="py-2.5 px-3">Jabatan / Model</th>
                                <th class="py-2.5 px-4 text-right">Aksi</th>
                            </tr>
                        </thead>
                        <tbody class="divide-y divide-gray-100">
                            ${pageRows.map(r => {
            const pillCls = DOC_TYPE_VISUAL_META[r.docKey]?.pillCls || 'bg-gray-700 text-white';
            const initials = r.source === 'manpower'
                ? (typeof buildInitialsFromName === 'function' ? buildInitialsFromName(r.title) : r.title.slice(0, 2).toUpperCase())
                : '';
            const avatarHtml = r.source === 'manpower'
                ? `<span class="w-7 h-7 rounded-full bg-teal-50 text-teal-700 border border-teal-200/70 text-[9.5px] font-extrabold flex items-center justify-center shrink-0">${escapeHtml(initials)}</span>`
                : `<span class="w-7 h-7 rounded-full bg-sky-50 text-sky-600 border border-sky-200/70 text-[10px] flex items-center justify-center shrink-0"><i class="fa-solid fa-truck-front"></i></span>`;
            const statusTxtCls = r.priority === 'urgent'
                ? 'text-gray-900 font-extrabold'
                : (r.priority === 'high' ? 'text-red-600 font-bold'
                    : (r.priority === 'normal' ? 'text-amber-600 font-semibold'
                        : (r.priority === 'low' ? 'text-emerald-600 font-semibold' : 'text-gray-400 italic')));
            const actFn = r.source === 'manpower'
                ? `openManpowerDetailModal(${Number(r.id)})`
                : `openKomisioningDetailModal(${Number(r.id)})`;

            return `
                                    <tr class="bg-white hover:bg-gray-50/70 transition-colors">
                                        <td class="py-2.5 px-4 whitespace-nowrap">
                                            <button type="button" onclick="${actFn}" class="flex items-center gap-2.5 text-left group focus:outline-none">
                                                ${avatarHtml}
                                                <div class="min-w-0">
                                                    <p class="font-bold text-gray-900 group-hover:text-teal-600 truncate max-w-[200px]">${escapeHtml(r.title)}</p>
                                                    <p class="text-[9.5px] text-gray-400 font-mono truncate">${escapeHtml(r.code)}</p>
                                                </div>
                                            </button>
                                        </td>
                                        <td class="py-2.5 px-3 font-mono text-gray-700 whitespace-nowrap">
                                            ${r.dateStr ? formatDateID(r.dateStr) : '<span class="text-gray-300">-</span>'}
                                        </td>
                                        <td class="py-2.5 px-3 font-mono whitespace-nowrap ${statusTxtCls}">
                                            ${escapeHtml(r.subText)}
                                        </td>
                                        <td class="py-2.5 px-3 whitespace-nowrap">
                                            <span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-[9.5px] font-bold shadow-2xs ${pillCls}">
                                                ${escapeHtml(r.docShort)}
                                            </span>
                                        </td>
                                        <td class="py-2.5 px-3 text-center whitespace-nowrap">
                                            ${renderDocPriorityFlagHtml(r.priority)}
                                        </td>
                                        <td class="py-2.5 px-3 whitespace-nowrap">
                                            <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[9.5px] font-semibold ${r.source === 'manpower' ? 'bg-gray-100 text-gray-700' : 'bg-sky-50 text-sky-700'}">
                                                <i class="fa-solid ${r.source === 'manpower' ? 'fa-user' : 'fa-truck-front'} text-[8.5px]"></i>
                                                <span>${escapeHtml(r.sourceLabel)}</span>
                                            </span>
                                        </td>
                                        <td class="py-2.5 px-3 text-gray-600 whitespace-nowrap max-w-[200px] truncate" title="${escapeHtml(r.meta)}">
                                            ${escapeHtml(r.meta)}
                                        </td>
                                        <td class="py-2.5 px-4 text-right whitespace-nowrap">
                                            <button type="button" onclick="${actFn}"
                                                class="px-2.5 py-1 rounded-lg bg-white border border-gray-200 hover:border-teal-500 text-[10px] font-semibold text-gray-700 hover:text-teal-700 transition-colors">
                                                Perbarui
                                            </button>
                                        </td>
                                    </tr>
                                `;
        }).join('')}
                        </tbody>
                    </table>
                </div>
                <div class="px-4 py-2.5 border-t border-gray-100 flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-gray-500 bg-gray-50/50">
                    <span>Menampilkan <strong>${startIdx + 1}–${Math.min(startIdx + pageRows.length, filtered.length)}</strong> dari <strong>${filtered.length}</strong> dokumen</span>
                    ${totalPages > 1 ? `
                        <div class="inline-flex items-center gap-1.5">
                            <button type="button" onclick="setDocAnalisisPage(${docAnalisisPage - 1})" ${docAnalisisPage <= 1 ? 'disabled' : ''}
                                class="px-2.5 py-1 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed font-semibold text-gray-700">
                                <i class="fa-solid fa-chevron-left text-[9px]"></i>
                            </button>
                            <span class="px-2 font-mono font-bold text-gray-700">${docAnalisisPage} / ${totalPages}</span>
                            <button type="button" onclick="setDocAnalisisPage(${docAnalisisPage + 1})" ${docAnalisisPage >= totalPages ? 'disabled' : ''}
                                class="px-2.5 py-1 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed font-semibold text-gray-700">
                                <i class="fa-solid fa-chevron-right text-[9px]"></i>
                            </button>
                        </div>
                    ` : ''}
                </div>
            </div>
        `;
    }

    const calAsideCls = docAnalisisViewMode === 'board'
        ? 'doc-cal-aside w-full xl:w-[clamp(380px,29vw,540px)] xl:aspect-square xl:self-start shrink-0 flex flex-col'
        : 'doc-cal-aside w-full xl:w-[clamp(420px,31vw,540px)] xl:aspect-square xl:self-start shrink-0 flex flex-col xl:sticky xl:top-2';

    listEl.innerHTML = `
        <div class="doc-analisis-workspace p-3 flex flex-col xl:flex-row items-stretch xl:items-stretch gap-3 flex-1 min-w-0">
            <div class="flex-1 min-w-0 w-full flex flex-col">${mainContentHtml}</div>
            <aside class="${calAsideCls}">${calendarPanelHtml}</aside>
        </div>
    `;

    if (docAnalisisViewMode === 'table' && typeof initUniversalTableDragScroll === 'function') {
        initUniversalTableDragScroll();
    }
}
