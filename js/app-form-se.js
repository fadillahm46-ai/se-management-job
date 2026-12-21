/* =====================================================================
 * FORM SE — Sistem Form Pengambilan Barang ala Google Form
 * - Admin: Buat, Edit, Hapus Form, Kelola Daftar Nama Penerima, Pantau Status, Reset, Export CSV
 * - Manpower: Hanya Melihat Form Aktif, Cari Nama/NRP, dan Klik Ambil (item terambil otomatis hilang)
 * - Pengambil: Default sesuai akun login, atau dapat diambilkan orang lain dengan memasukkan NRP
 * - Terintegrasi otomatis ke Beranda (Pusat Informasi), Sidebar, Tab Cari, & Supabase Realtime
 * ===================================================================== */

const FORM_SE_STORAGE_KEY = 'pantau_se_form_se_cache_v1';
const FORM_SE_PULL_COOLDOWN_MS = 60 * 1000;
const FORM_SE_FALLBACK_POLL_MS = 90 * 1000;
const FORM_SE_FULL_RECONCILE_MS = 12 * 60 * 60 * 1000; // 12 jam (selaras TTL Beranda, mencegah full pull tiap 60 detik)
const FORM_SE_RT_HEALTHY_DELTA_SKIP_MS = 5 * 60 * 1000; // Selama WebSocket Realtime sehat, skip REST otomatis < 5 menit

const FORM_SE_SELECT_COLS = 'id,judul,deskripsi,nama_barang,kategori,form_type,schema_json,settings_json,status,show_on_beranda,photo_media_code,photo_url,photo_drive_file_id,photo_name,created_by,created_by_nrp,updated_by,created_at,updated_at';
const FORM_SE_LEGACY_SELECT_COLS = 'id,judul,deskripsi,nama_barang,kategori,status,show_on_beranda,photo_media_code,photo_url,photo_drive_file_id,photo_name,created_by,created_by_nrp,updated_by,created_at,updated_at';
const FORM_SE_ITEMS_SELECT_COLS = 'id,form_id,recipient_nrp,recipient_nama,recipient_jabatan,item_note,status,taken_by_nrp,taken_by_name,is_taken_by_other,taken_at,evidence_url,evidence_drive_url,evidence_file_id,evidence_media_code,sort_order,created_at,updated_at';
const FORM_SE_RESPONSES_SELECT_COLS = 'id,form_id,respondent_nrp,respondent_nama,respondent_jabatan,respondent_perusahaan,answers_json,score,max_score,score_pct,correct_count,total_questions,passed,submitted_at,updated_at';

let _formSeLegacyColsOnly = false;

let formSeState = [];
let formSeItemsState = [];
let formSeResponsesState = [];
let _formSeCacheLoaded = false;
let _formSeLastPullAt = 0;
let _formSeLastFullPullAt = 0;
let _formSeLastFullPullRole = '';
let _formSeMaxUpdatedAt = '';
let _formSePullInFlight = null;
let _formSeDeltaPullInFlight = null;
let _formSePushInFlight = null;
let _formSeCloudTableMissing = false;
let _formSeResponsesTableMissing = false;
let _formSeIdSeq = 0;
let _formSeSavingBuilder = false;
let _formSeRtRefreshTimer = null;
let _formSeRealtimeWatchersBound = false;
let _formSeBootPullTriggered = false;

let formSeActiveId = null;
let formSeListSearch = '';
let formSeListStatusFilter = 'all';
let formSeDetailSearch = '';
let formSeDetailStatusFilter = 'all';
let formSeDetailExactSizeFilter = '';
let formSeDetailSortState = { column: null, direction: null };
let formSeDetailViewMode = 'list'; // 'list' | 'dashboard'
let formSeDashCompanyMode = 'count'; // 'count' | 'pct'
let formSeDashWeekKey = 'auto'; // 'auto' | 'all' | 'YYYY-MM-DD'
let formSeDashSelectedDay = null; // 0..6 | null
let formSeDashJabatanSort = 'sisa'; // 'sisa' | 'total' | 'name'

let formSeBuilderDraft = null;
let formSeBuilderTab = 'manpower'; // 'manpower' | 'paste' | 'manual'
let formSeBuilderMpSearch = '';
let formSeBuilderMpJabatan = 'all';
const formSeBuilderMpSelected = new Set();
let _formSePendingEvidence = null; // { dataUrl, fileName, sizeBytes }
let _formSeTakeSubmitting = false;
let _formSeLastDateKey = '';
let _formSeDateWatcherBound = false;

const FORM_SE_SHORT_MONTHS_ID = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

function getFormSeTodayWitaParts() {
    const now = new Date();
    try {
        const parts = new Intl.DateTimeFormat('en-CA', {
            timeZone: 'Asia/Makassar',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit'
        }).formatToParts(now);
        const year = Number(parts.find(p => p.type === 'year')?.value || now.getFullYear());
        const month1 = Number(parts.find(p => p.type === 'month')?.value || (now.getMonth() + 1));
        const day = Number(parts.find(p => p.type === 'day')?.value || now.getDate());
        const monthIdx = Math.max(0, Math.min(11, month1 - 1));
        const mm = String(month1).padStart(2, '0');
        const dd = String(day).padStart(2, '0');
        return {
            year,
            monthIdx,
            day,
            ymKey: `${year}-${monthIdx}`,
            dateKey: `${year}-${mm}-${dd}`,
            shortLabel: `${day} ${FORM_SE_SHORT_MONTHS_ID[monthIdx]}`,
            fullLabel: `${day} ${FORM_SE_SHORT_MONTHS_ID[monthIdx]} ${year}`
        };
    } catch (_) {
        const year = now.getFullYear();
        const monthIdx = now.getMonth();
        const day = now.getDate();
        const mm = String(monthIdx + 1).padStart(2, '0');
        const dd = String(day).padStart(2, '0');
        return {
            year,
            monthIdx,
            day,
            ymKey: `${year}-${monthIdx}`,
            dateKey: `${year}-${mm}-${dd}`,
            shortLabel: `${day} ${FORM_SE_SHORT_MONTHS_ID[monthIdx]}`,
            fullLabel: `${day} ${FORM_SE_SHORT_MONTHS_ID[monthIdx]} ${year}`
        };
    }
}

function buildFormSeRosterLookupIndex() {
    const byNrp = new Map();
    const byName = new Map();
    const byNameNoNrp = new Map();
    const list = (typeof rosterState !== 'undefined' && Array.isArray(rosterState)) ? rosterState : [];
    list.forEach(r => {
        if (!r || typeof r !== 'object') return;
        const nrpKey = normalizeFormSeNrpKey(r.nrp);
        const hasNrp = Boolean(nrpKey && nrpKey !== '-');
        if (hasNrp && !byNrp.has(nrpKey)) byNrp.set(nrpKey, r);
        const cleanNama = typeof stripLegacyTiaSuffix === 'function' ? stripLegacyTiaSuffix(r.nama) : String(r.nama || '').trim();
        const nameKey = normalizeFormSeNameKey(cleanNama);
        if (nameKey) {
            if (!byName.has(nameKey)) byName.set(nameKey, r);
            if (!hasNrp && !byNameNoNrp.has(nameKey)) byNameNoNrp.set(nameKey, r);
        }
    });
    return { byNrp, byName, byNameNoNrp };
}

function resolveFormSeRosterShiftInfo(recipientNrp, recipientNama, todayParts, rosterIndex) {
    const nrpKey = normalizeFormSeNrpKey(recipientNrp);
    const hasNrp = Boolean(nrpKey && nrpKey !== '-');
    const nameKey = normalizeFormSeNameKey(recipientNama);
    const row = hasNrp
        ? (rosterIndex.byNrp.get(nrpKey) || (nameKey && rosterIndex.byNameNoNrp?.get(nameKey)) || null)
        : ((nameKey && rosterIndex.byName.get(nameKey)) || null);

    if (!row || !row.scheduleByMonth || typeof row.scheduleByMonth !== 'object') {
        return {
            code: '',
            label: '-',
            tooltip: `Belum ada jadwal roster pada ${todayParts.fullLabel}`,
            badgeClass: 'form-se-shift-text form-se-shift-empty text-gray-400',
            sortRank: 99,
            isEmpty: true,
            searchText: ''
        };
    }

    const monthSched = row.scheduleByMonth[todayParts.ymKey];
    const rawCode = monthSched ? (monthSched[todayParts.day] ?? monthSched[String(todayParts.day)] ?? '') : '';
    const code = String(rawCode || '').trim().toUpperCase();
    if (!code || code === '-') {
        return {
            code: '',
            label: '-',
            tooltip: `Belum ada kode shift pada ${todayParts.fullLabel}`,
            badgeClass: 'form-se-shift-text form-se-shift-empty text-gray-400',
            sortRank: 99,
            isEmpty: true,
            searchText: ''
        };
    }

    const rule = typeof resolveRosterCodeRule === 'function' ? resolveRosterCodeRule(code) : null;
    const arti = String(rule?.artiSistem || '').trim().toUpperCase();
    const ruleKet = String(rule?.keterangan || '').trim();

    if (arti === 'LIBUR' || /^O+FF/.test(code)) {
        return {
            code,
            label: 'OFF',
            tooltip: `${code} · Libur / OFF (${todayParts.fullLabel})`,
            badgeClass: 'form-se-shift-text form-se-shift-off text-red-600',
            sortRank: 4,
            isEmpty: false,
            searchText: `off libur ${code} ${ruleKet}`.toLowerCase()
        };
    }
    if (arti === 'CUTI' || code.startsWith('CCUTI') || code.startsWith('CUTI')) {
        return {
            code,
            label: 'Cuti',
            tooltip: `${code} · Cuti (${todayParts.fullLabel})`,
            badgeClass: 'form-se-shift-text form-se-shift-cuti text-sky-600',
            sortRank: 3,
            isEmpty: false,
            searchText: `cuti ${code} ${ruleKet}`.toLowerCase()
        };
    }
    if (arti === 'INDUKSI' || code.startsWith('INDK') || code.startsWith('INDUKSI')) {
        return {
            code,
            label: 'Induksi',
            tooltip: `${code} · Induksi (${todayParts.fullLabel})`,
            badgeClass: 'form-se-shift-text form-se-shift-induksi text-amber-600',
            sortRank: 6,
            isEmpty: false,
            searchText: `induksi ${code} ${ruleKet}`.toLowerCase()
        };
    }
    if (arti === 'MCU' || code.startsWith('MCU') || /^[DN]MC(?:U)?(?:\d*)?$/.test(code)) {
        return {
            code,
            label: 'MCU',
            tooltip: `${code} · Medical Check Up (${todayParts.fullLabel})`,
            badgeClass: 'form-se-shift-text form-se-shift-mcu text-purple-700',
            sortRank: 7,
            isEmpty: false,
            searchText: `mcu medical check up ${code} ${ruleKet}`.toLowerCase()
        };
    }
    if (arti === 'TRAINING' || code.startsWith('TR')) {
        return {
            code,
            label: 'Training',
            tooltip: `${code} · Training (${todayParts.fullLabel})`,
            badgeClass: 'form-se-shift-text form-se-shift-training text-amber-700',
            sortRank: 5,
            isEmpty: false,
            searchText: `training ${code} ${ruleKet}`.toLowerCase()
        };
    }
    if (arti === 'SAKIT' || code.startsWith('SAKIT') || code === 'SKT') {
        return {
            code,
            label: 'Sakit',
            tooltip: `${code} · Sakit (${todayParts.fullLabel})`,
            badgeClass: 'form-se-shift-text form-se-shift-sakit text-orange-600',
            sortRank: 8,
            isEmpty: false,
            searchText: `sakit ${code} ${ruleKet}`.toLowerCase()
        };
    }
    if (arti === 'IZIN' || code.startsWith('IZIN') || code === 'IZN') {
        return {
            code,
            label: 'Izin',
            tooltip: `${code} · Izin (${todayParts.fullLabel})`,
            badgeClass: 'form-se-shift-text form-se-shift-izin text-orange-600',
            sortRank: 9,
            isEmpty: false,
            searchText: `izin ${code} ${ruleKet}`.toLowerCase()
        };
    }
    if (arti === 'SHIFT_2' || code.startsWith('N') || code === 'S2') {
        return {
            code,
            label: 'Shift 2',
            tooltip: `${code} · Shift 2 / Malam (${todayParts.fullLabel})`,
            badgeClass: 'form-se-shift-text form-se-shift-s2 text-[#006740]',
            sortRank: 2,
            isEmpty: false,
            searchText: `shift 2 malam s2 ${code} ${ruleKet}`.toLowerCase()
        };
    }
    if (arti === 'SHIFT_1' || code.startsWith('D') || code === 'S1') {
        return {
            code,
            label: 'Shift 1',
            tooltip: `${code} · Shift 1 / Siang (${todayParts.fullLabel})`,
            badgeClass: 'form-se-shift-text form-se-shift-s1 text-gray-800',
            sortRank: 1,
            isEmpty: false,
            searchText: `shift 1 siang s1 ${code} ${ruleKet}`.toLowerCase()
        };
    }

    const customLabel = (ruleKet && ruleKet.length <= 16) ? ruleKet : code;
    return {
        code,
        label: customLabel,
        tooltip: `${code}${ruleKet ? ' · ' + ruleKet : ''} (${todayParts.fullLabel})`,
        badgeClass: 'form-se-shift-text form-se-shift-other text-gray-600',
        sortRank: 10,
        isEmpty: false,
        searchText: `${code} ${ruleKet}`.toLowerCase()
    };
}

function ensureFormSeDateAutoRefreshWatcher() {
    if (_formSeDateWatcherBound || typeof window === 'undefined') return;
    _formSeDateWatcherBound = true;
    _formSeLastDateKey = getFormSeTodayWitaParts().dateKey;

    const checkRollover = () => {
        const nextKey = getFormSeTodayWitaParts().dateKey;
        if (nextKey !== _formSeLastDateKey) {
            _formSeLastDateKey = nextKey;
            if (typeof currentSection !== 'undefined' && currentSection === 'form-se') {
                renderFormSeSection();
            }
        }
    };

    setInterval(checkRollover, 60 * 1000);
    if (typeof document !== 'undefined') {
        document.addEventListener('visibilitychange', () => {
            if (!document.hidden) checkRollover();
        });
    }
}

function isFormSeAdmin() {
    return typeof getNormalizedAccessRole === 'function'
        ? getNormalizedAccessRole() === 'admin'
        : false;
}

function canViewFormSeItemEvidence(item, actor = null) {
    if (!item) return false;
    if (isFormSeAdmin()) return true;
    const act = actor || getFormSeLoginActor();
    if (!act) return false;
    return isFormSeSamePerson(item.recipient_nrp, item.recipient_nama, act.nrp, act.nama);
}

function getFormSeLoginActor() {
    const role = typeof getNormalizedAccessRole === 'function' ? getNormalizedAccessRole() : 'karyawan';
    const session = typeof getPantauAuthSession === 'function' ? getPantauAuthSession() : null;
    const profile = typeof getActiveUserProfile === 'function' ? getActiveUserProfile() : null;

    let nrp = String(session?.nrp || profile?.nrp || '').trim();
    let nama = String(session?.nama || profile?.nama || profile?.label || '').trim();
    let jabatan = String(session?.jabatan || profile?.jabatan || '').trim();

    if (nrp) {
        const matched = lookupFormSeManpowerByNrp(nrp);
        if (matched) {
            if (!nama) nama = matched.nama;
            if (!jabatan) jabatan = matched.jabatan;
        }
    }

    if (!nama) {
        if (role === 'admin') nama = 'Admin SE';
        else if (role === 'gl') nama = 'Group Leader';
        else if (role === 'section') nama = 'Section Head';
        else nama = 'Manpower';
    }

    return {
        role,
        nrp: nrp.toUpperCase(),
        nama: nama.trim(),
        jabatan
    };
}

function normalizeFormSeNameKey(name) {
    return String(name || '').trim().toUpperCase().replace(/\s+/g, ' ');
}

function normalizeFormSeNrpKey(nrp) {
    return String(nrp || '').trim().toUpperCase().replace(/\s+/g, '');
}

function lookupFormSeManpowerByNrp(rawNrp) {
    const nrpKey = normalizeFormSeNrpKey(rawNrp);
    if (!nrpKey) return null;

    const mpList = (typeof manpowerState !== 'undefined' && Array.isArray(manpowerState)) ? manpowerState : [];
    const foundMp = mpList.find(m => normalizeFormSeNrpKey(m?.nrp) === nrpKey);
    if (foundMp) {
        const cleanNama = typeof stripLegacyTiaSuffix === 'function'
            ? stripLegacyTiaSuffix(foundMp.nama)
            : String(foundMp.nama || '').trim();
        return {
            nrp: String(foundMp.nrp || '').trim(),
            nama: cleanNama || String(foundMp.nama || '').trim(),
            jabatan: String(foundMp.jabatan || '').trim(),
            perusahaan: String(foundMp.perusahaan || foundMp.company || '').trim()
        };
    }

    const rList = (typeof rosterState !== 'undefined' && Array.isArray(rosterState)) ? rosterState : [];
    const foundR = rList.find(r => normalizeFormSeNrpKey(r?.nrp) === nrpKey);
    if (foundR) {
        const cleanNama = typeof stripLegacyTiaSuffix === 'function'
            ? stripLegacyTiaSuffix(foundR.nama)
            : String(foundR.nama || '').trim();
        const fallbackComp = String(foundR.perusahaan || foundR.company || '').trim();
        return {
            nrp: String(foundR.nrp || '').trim(),
            nama: cleanNama || String(foundR.nama || '').trim(),
            jabatan: String(foundR.jabatan || '').trim(),
            perusahaan: fallbackComp
        };
    }

    return null;
}

function lookupFormSeManpowerByName(rawName) {
    const nameKey = normalizeFormSeNameKey(rawName);
    if (!nameKey) return null;

    const mpList = (typeof manpowerState !== 'undefined' && Array.isArray(manpowerState)) ? manpowerState : [];
    const foundMp = mpList.find(m => {
        const clean = typeof stripLegacyTiaSuffix === 'function' ? stripLegacyTiaSuffix(m?.nama) : m?.nama;
        return normalizeFormSeNameKey(clean) === nameKey;
    });
    if (foundMp) {
        const cleanNama = typeof stripLegacyTiaSuffix === 'function'
            ? stripLegacyTiaSuffix(foundMp.nama)
            : String(foundMp.nama || '').trim();
        return {
            nrp: String(foundMp.nrp || '').trim(),
            nama: cleanNama || String(foundMp.nama || '').trim(),
            jabatan: String(foundMp.jabatan || '').trim(),
            perusahaan: String(foundMp.perusahaan || foundMp.company || '').trim()
        };
    }

    const rList = (typeof rosterState !== 'undefined' && Array.isArray(rosterState)) ? rosterState : [];
    const foundR = rList.find(r => {
        const clean = typeof stripLegacyTiaSuffix === 'function' ? stripLegacyTiaSuffix(r?.nama) : r?.nama;
        return normalizeFormSeNameKey(clean) === nameKey;
    });
    if (foundR) {
        const cleanNama = typeof stripLegacyTiaSuffix === 'function'
            ? stripLegacyTiaSuffix(foundR.nama)
            : String(foundR.nama || '').trim();
        const fallbackComp = String(foundR.perusahaan || foundR.company || '').trim();
        return {
            nrp: String(foundR.nrp || '').trim(),
            nama: cleanNama || String(foundR.nama || '').trim(),
            jabatan: String(foundR.jabatan || '').trim(),
            perusahaan: fallbackComp
        };
    }

    return null;
}

function isFormSeSamePerson(nrpA, nameA, nrpB, nameB) {
    const nA = normalizeFormSeNrpKey(nrpA);
    const nB = normalizeFormSeNrpKey(nrpB);
    if (nA && nB) return nA === nB;
    const nmA = normalizeFormSeNameKey(nameA);
    const nmB = normalizeFormSeNameKey(nameB);
    return Boolean(nmA && nmB && nmA === nmB);
}

function generateFormSeId(prefix = 'fse') {
    _formSeIdSeq = (_formSeIdSeq + 1) % 1679616;
    const seq = _formSeIdSeq.toString(36);
    const rand = Math.random().toString(36).slice(2, 8);
    return `${prefix}_${Date.now()}_${seq}_${rand}`;
}

function formatFormSeTimestampWita(isoStr) {
    if (!isoStr) return '-';
    const d = new Date(isoStr);
    if (isNaN(d.getTime())) return String(isoStr);
    try {
        const parts = new Intl.DateTimeFormat('id-ID', {
            timeZone: 'Asia/Makassar',
            day: '2-digit',
            month: 'short',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hour12: false
        }).formatToParts(d);
        const get = (t) => parts.find(p => p.type === t)?.value || '';
        return `${get('day')} ${get('month')} ${get('year')}, ${get('hour')}:${get('minute')}:${get('second')} WITA`;
    } catch (_) {
        return d.toLocaleString('id-ID');
    }
}

function parseFormSeJsonSafe(raw, fallback) {
    if (raw === null || raw === undefined || raw === '') return fallback;
    if (typeof raw === 'object') return raw;
    try {
        const parsed = JSON.parse(String(raw));
        return (parsed !== null && parsed !== undefined) ? parsed : fallback;
    } catch (_) {
        return fallback;
    }
}

function normalizeFormSeType(raw) {
    const clean = String(raw || '').trim().toLowerCase();
    if (clean === 'pengisian' || clean === 'biodata' || clean === 'survey' || clean === 'isian') return 'pengisian';
    if (clean === 'soal' || clean === 'quiz' || clean === 'ujian' || clean === 'tes') return 'soal';
    return 'pengambilan';
}

function getFormSeTypeMeta(rawType) {
    const type = normalizeFormSeType(rawType);
    if (type === 'pengisian') {
        return {
            type: 'pengisian',
            label: 'Form Pengisian',
            shortLabel: 'Pengisian',
            badgeCls: 'bg-sky-50 text-sky-700 border border-sky-200/80',
            icon: 'fa-clipboard-list',
            defaultKategori: 'Pengisian Data',
            desc: 'Isi biodata, survei, atau pertanyaan lainnya secara langsung.'
        };
    }
    if (type === 'soal') {
        return {
            type: 'soal',
            label: 'Form Soal',
            shortLabel: 'Soal',
            badgeCls: 'bg-indigo-50 text-indigo-700 border border-indigo-200/80',
            icon: 'fa-list-check',
            defaultKategori: 'Evaluasi & Soal',
            desc: 'Kerjakan soal dengan kunci jawaban dan nilai akhir otomatis.'
        };
    }
    return {
        type: 'pengambilan',
        label: 'Form Pengambilan',
        shortLabel: 'Pengambilan',
        badgeCls: 'bg-teal-50 text-teal-700 border border-teal-200/80',
        icon: 'fa-box-open',
        defaultKategori: 'Pengambilan Barang',
        desc: 'Daftar penerima barang (jaket, sepatu, dll.) lengkap dengan eviden foto.'
    };
}
window.normalizeFormSeType = normalizeFormSeType;
window.getFormSeTypeMeta = getFormSeTypeMeta;

function normalizeFormSeHeaderRow(r) {
    if (!r || typeof r !== 'object') return null;
    const id = String(r.id || '').trim();
    if (!id) return null;
    const formType = normalizeFormSeType(r.form_type || r.type);
    const parsedSchema = parseFormSeJsonSafe(r.schema_json ?? r.schema, []);
    const parsedSettings = parseFormSeJsonSafe(r.settings_json ?? r.settings, {});
    const typeMeta = getFormSeTypeMeta(formType);
    return {
        id,
        judul: String(r.judul || '').trim() || 'Form SE',
        deskripsi: String(r.deskripsi || '').trim(),
        nama_barang: String(r.nama_barang || '').trim(),
        kategori: String(r.kategori || typeMeta.defaultKategori).trim(),
        form_type: formType,
        schema_json: Array.isArray(parsedSchema) ? parsedSchema : [],
        settings_json: (parsedSettings && typeof parsedSettings === 'object' && !Array.isArray(parsedSettings)) ? parsedSettings : {},
        status: String(r.status || 'open').toLowerCase() === 'closed' ? 'closed' : 'open',
        show_on_beranda: r.show_on_beranda !== false,
        photo_media_code: String(r.photo_media_code || '').trim(),
        photo_url: String(r.photo_url || '').trim(),
        photo_drive_file_id: String(r.photo_drive_file_id || '').trim(),
        photo_name: String(r.photo_name || '').trim(),
        created_by: String(r.created_by || '').trim(),
        created_by_nrp: String(r.created_by_nrp || '').trim(),
        updated_by: String(r.updated_by || '').trim(),
        created_at: r.created_at || new Date().toISOString(),
        updated_at: r.updated_at || r.created_at || new Date().toISOString()
    };
}

function normalizeFormSeResponseRow(r) {
    if (!r || typeof r !== 'object') return null;
    const id = String(r.id || '').trim();
    const formId = String(r.form_id || '').trim();
    if (!id || !formId) return null;
    const parsedAnswers = parseFormSeJsonSafe(r.answers_json ?? r.answers, {});
    const cleanAnswers = (parsedAnswers && typeof parsedAnswers === 'object' && !Array.isArray(parsedAnswers)) ? parsedAnswers : {};
    const toOptNum = (v) => (v === null || v === undefined || v === '' || isNaN(Number(v))) ? null : Number(v);
    return {
        id,
        form_id: formId,
        respondent_nrp: String(r.respondent_nrp || '').trim(),
        respondent_nama: String(r.respondent_nama || '').trim() || '-',
        respondent_jabatan: String(r.respondent_jabatan || '').trim(),
        respondent_perusahaan: String(r.respondent_perusahaan || '').trim(),
        answers_json: cleanAnswers,
        score: toOptNum(r.score),
        max_score: toOptNum(r.max_score),
        score_pct: toOptNum(r.score_pct),
        correct_count: Number(r.correct_count) || 0,
        total_questions: Number(r.total_questions) || 0,
        passed: typeof r.passed === 'boolean' ? r.passed : (r.passed === null || r.passed === undefined ? null : Boolean(r.passed)),
        submitted_at: r.submitted_at || r.created_at || r.updated_at || new Date().toISOString(),
        updated_at: r.updated_at || r.submitted_at || new Date().toISOString()
    };
}
window.normalizeFormSeResponseRow = normalizeFormSeResponseRow;

function normalizeFormSeItemRow(r) {
    if (!r || typeof r !== 'object') return null;
    const id = String(r.id || '').trim();
    const formId = String(r.form_id || '').trim();
    if (!id || !formId) return null;
    const status = String(r.status || 'belum').toLowerCase() === 'sudah' ? 'sudah' : 'belum';
    const recipientNrp = String(r.recipient_nrp || '').trim();
    const recipientNama = String(r.recipient_nama || '').trim() || '-';
    const takenByNrp = String(r.taken_by_nrp || '').trim();
    const takenByName = String(r.taken_by_name || '').trim();
    const isOther = status === 'sudah'
        ? (typeof r.is_taken_by_other === 'boolean'
            ? r.is_taken_by_other
            : Boolean(takenByName && !isFormSeSamePerson(recipientNrp, recipientNama, takenByNrp, takenByName)))
        : false;
    return {
        id,
        form_id: formId,
        recipient_nrp: recipientNrp,
        recipient_nama: recipientNama,
        recipient_jabatan: String(r.recipient_jabatan || '').trim(),
        item_note: String(r.item_note || '').trim(),
        status,
        taken_by_nrp: takenByNrp,
        taken_by_name: takenByName,
        is_taken_by_other: isOther,
        taken_at: status === 'sudah' ? (r.taken_at || null) : null,
        evidence_url: status === 'sudah' ? String(r.evidence_url || '').trim() : '',
        evidence_drive_url: status === 'sudah' ? String(r.evidence_drive_url || '').trim() : '',
        evidence_file_id: status === 'sudah' ? String(r.evidence_file_id || '').trim() : '',
        evidence_media_code: status === 'sudah' ? String(r.evidence_media_code || '').trim() : '',
        sort_order: Number(r.sort_order) || 0,
        created_at: r.created_at || new Date().toISOString(),
        updated_at: r.updated_at || r.created_at || new Date().toISOString()
    };
}

function ensureFormSeLoaded() {
    if (_formSeCacheLoaded) return;
    _formSeCacheLoaded = true;
    try {
        const raw = localStorage.getItem(FORM_SE_STORAGE_KEY);
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed?.forms)) {
            formSeState = parsed.forms.map(normalizeFormSeHeaderRow).filter(Boolean);
        }
        if (Array.isArray(parsed?.items)) {
            formSeItemsState = parsed.items.map(normalizeFormSeItemRow).filter(Boolean);
        }
        if (Array.isArray(parsed?.responses)) {
            formSeResponsesState = parsed.responses.map(normalizeFormSeResponseRow).filter(Boolean);
        }
        const curRoleScope = isFormSeAdmin() ? 'admin' : `user:${String(getFormSeLoginActor()?.nrp || '').trim()}`;
        if (Number(parsed?.cacheVersion) === 2 && String(parsed?.cachedRoleScope || '') === curRoleScope) {
            const savedFullAt = Number(parsed?.lastFullPullAt || 0);
            if (Number.isFinite(savedFullAt) && savedFullAt > 0) {
                _formSeLastFullPullAt = savedFullAt;
                _formSeLastFullPullRole = curRoleScope;
            }
            if (typeof parsed?.maxUpdatedAt === 'string' && parsed.maxUpdatedAt) {
                _formSeMaxUpdatedAt = parsed.maxUpdatedAt;
            }
        }
        updateFormSeMaxUpdatedAt();
    } catch (_) { }
}

function updateFormSeMaxUpdatedAt() {
    let maxMs = _formSeMaxUpdatedAt ? Date.parse(_formSeMaxUpdatedAt) : 0;
    if (!Number.isFinite(maxMs)) maxMs = 0;
    const scan = (arr) => {
        if (!Array.isArray(arr)) return;
        for (let i = 0; i < arr.length; i++) {
            const raw = arr[i]?.updated_at || arr[i]?.submitted_at || arr[i]?.created_at || '';
            if (!raw) continue;
            const ms = Date.parse(raw);
            if (Number.isFinite(ms) && ms > maxMs) {
                maxMs = ms;
            }
        }
    };
    scan(formSeState);
    scan(formSeItemsState);
    scan(formSeResponsesState);
    if (maxMs > 0) {
        _formSeMaxUpdatedAt = new Date(maxMs).toISOString();
    }
}

function saveFormSeCacheLocal() {
    updateFormSeMaxUpdatedAt();
    try {
        const curRoleScope = isFormSeAdmin() ? 'admin' : `user:${String(getFormSeLoginActor()?.nrp || '').trim()}`;
        localStorage.setItem(FORM_SE_STORAGE_KEY, JSON.stringify({
            cacheVersion: 2,
            cachedRoleScope: curRoleScope,
            lastFullPullAt: _formSeLastFullPullAt || 0,
            maxUpdatedAt: _formSeMaxUpdatedAt || '',
            forms: formSeState,
            items: formSeItemsState,
            responses: formSeResponsesState,
            savedAt: Date.now()
        }));
    } catch (_) { }
}

function getFormSeResponsesForForm(formId) {
    ensureFormSeLoaded();
    return formSeResponsesState
        .filter(r => r.form_id === String(formId))
        .sort((a, b) => new Date(b.submitted_at || b.updated_at).getTime() - new Date(a.submitted_at || a.updated_at).getTime());
}
window.getFormSeResponsesForForm = getFormSeResponsesForForm;

function getFormSeResponseStats(formId, formObj = null) {
    const responses = getFormSeResponsesForForm(formId);
    const total = responses.length;
    let sumPct = 0;
    let passedCount = 0;
    let highestPct = null;
    const kkm = Number(formObj?.settings_json?.passing_score ?? 70);
    responses.forEach(r => {
        const pct = r.score_pct !== null ? Number(r.score_pct) : (r.max_score > 0 ? Math.round((Number(r.score || 0) / Number(r.max_score)) * 100) : 0);
        if (Number.isFinite(pct)) {
            sumPct += pct;
            if (highestPct === null || pct > highestPct) highestPct = pct;
            if (r.passed === true || (r.passed === null && pct >= kkm)) passedCount++;
        }
    });
    const avgPct = total > 0 ? Math.round(sumPct / total) : 0;
    return {
        total,
        avgPct,
        passedCount,
        highestPct: highestPct === null ? 0 : Math.round(highestPct),
        responses
    };
}
window.getFormSeResponseStats = getFormSeResponseStats;

function getFormSeItemsForForm(formId) {
    ensureFormSeLoaded();
    return formSeItemsState
        .filter(it => it.form_id === String(formId))
        .sort((a, b) => (a.sort_order - b.sort_order) || a.recipient_nama.localeCompare(b.recipient_nama, 'id'));
}

function getFormSeStats(formId) {
    const items = getFormSeItemsForForm(formId);
    const total = items.length;
    let sudah = 0;
    let belum = 0;
    items.forEach(it => {
        if (it.status === 'sudah') sudah++;
        else belum++;
    });
    const pct = total > 0 ? Math.round((sudah / total) * 100) : 0;
    return { total, sudah, belum, pct, items };
}

/* =====================================================================
 * SUPABASE SYNC & REALTIME (TABEL form_se & form_se_items)
 * ===================================================================== */

async function selectFormSeHeadersSafe(extraQuery) {
    const cols = _formSeLegacyColsOnly ? FORM_SE_LEGACY_SELECT_COLS : FORM_SE_SELECT_COLS;
    try {
        return await supabaseSelect('form_se', `select=${cols}&${extraQuery}`);
    } catch (err) {
        const msg = String(err?.message || err || '');
        if (!_formSeLegacyColsOnly && /42703|column|form_type|schema_json|settings_json/i.test(msg)) {
            _formSeLegacyColsOnly = true;
            return await supabaseSelect('form_se', `select=${FORM_SE_LEGACY_SELECT_COLS}&${extraQuery}`);
        }
        throw err;
    }
}

function isFormSeRealtimeActiveSafe() {
    return typeof isPantauFormSeRealtimeHealthy === 'function' && isPantauFormSeRealtimeHealthy();
}

async function pullFormSeFromSupabase(force = false, silent = true) {
    ensureFormSeLoaded();
    if (typeof isSupabaseConfigured !== 'function' || !isSupabaseConfigured() || typeof supabaseSelect !== 'function') {
        return { ok: false, skipped: true };
    }
    // Jangan pernah menarik data parsial dari cloud saat proses simpan batch masih berlangsung
    if (_formSePushInFlight) {
        try { await _formSePushInFlight; } catch (_) { }
    }
    if (_formSePullInFlight) {
        return _formSePullInFlight;
    }
    const now = Date.now();
    if (!force && _formSeLastPullAt > 0 && (now - _formSeLastPullAt) < FORM_SE_PULL_COOLDOWN_MS) {
        return { ok: true, cached: true };
    }

    const prevMissing = _formSeCloudTableMissing;
    if (force) _formSeResponsesTableMissing = false;
    _formSeLastPullAt = now;

    _formSePullInFlight = (async () => {
        try {
            const formsRows = await selectFormSeHeadersSafe('order=updated_at.desc&limit=2000');
            const normForms = Array.isArray(formsRows) ? formsRows.map(normalizeFormSeHeaderRow).filter(Boolean) : formSeState;
            const isAdmin = isFormSeAdmin();
            const actor = getFormSeLoginActor();

            const allPickupForms = normForms.filter(f => normalizeFormSeType(f.form_type) === 'pengambilan');
            const openPickupIds = allPickupForms.filter(f => f.status === 'open').map(f => f.id);
            const hasDynForms = normForms.some(f => {
                const t = normalizeFormSeType(f.form_type);
                return t === 'pengisian' || t === 'soal';
            });

            // Non-admin hanya butuh item form pengambilan yang sedang open; Admin tarik semua pengambilan jika ada
            let itemsPromise = Promise.resolve([]);
            if (isAdmin && allPickupForms.length > 0) {
                itemsPromise = supabaseSelect('form_se_items', `select=${FORM_SE_ITEMS_SELECT_COLS}&order=sort_order.asc,created_at.asc&limit=20000`);
            } else if (!isAdmin && openPickupIds.length > 0) {
                const inIds = openPickupIds.map(id => encodeURIComponent(id)).join(',');
                itemsPromise = supabaseSelect('form_se_items', `select=${FORM_SE_ITEMS_SELECT_COLS}&form_id=in.(${inIds})&order=sort_order.asc,created_at.asc&limit=20000`);
            }

            // Lazy load & scoped responses: lewati jika belum ada Form Pengisian/Soal; non-admin hanya tarik jawabannya sendiri
            let responsesPromise = Promise.resolve(null);
            if (hasDynForms && !_formSeResponsesTableMissing) {
                const nrpFilter = (!isAdmin && actor.nrp)
                    ? `&respondent_nrp=eq.${encodeURIComponent(actor.nrp)}`
                    : '';
                responsesPromise = supabaseSelect(
                    'form_se_responses',
                    `select=${FORM_SE_RESPONSES_SELECT_COLS}${nrpFilter}&order=submitted_at.desc&limit=20000`
                ).catch((rErr) => {
                    const msg = String(rErr?.message || rErr || '');
                    if (/404|PGRST205|does not exist|relation/i.test(msg)) _formSeResponsesTableMissing = true;
                    return null;
                });
            }

            const [itemsRows, responsesRows] = await Promise.all([itemsPromise, responsesPromise]);

            _formSeLastPullAt = Date.now();
            _formSeLastFullPullAt = _formSeLastPullAt;
            _formSeLastFullPullRole = isAdmin ? 'admin' : `user:${String(actor?.nrp || '').trim()}`;
            _formSeCloudTableMissing = false;
            if (Array.isArray(responsesRows)) _formSeResponsesTableMissing = false;

            const prevFormIds = formSeState.map(f => `${f.id}|${f.form_type}|${f.status}|${f.show_on_beranda}|${f.judul}|${f.deskripsi}|${f.nama_barang}|${f.photo_url}|${f.photo_media_code}|${(f.schema_json || []).length}|${f.updated_at || ''}`).join(';;');
            const prevItemsSig = formSeItemsState.map(it => `${it.id}|${it.status}|${it.taken_at || ''}|${it.taken_by_name || ''}|${it.updated_at || ''}`).join(';;');
            const prevRespSig = formSeResponsesState.map(rp => `${rp.id}|${rp.score_pct ?? ''}|${rp.updated_at || ''}`).join(';;');

            if (Array.isArray(formsRows)) {
                formSeState = normForms;
            }
            if (Array.isArray(itemsRows)) {
                formSeItemsState = itemsRows.map(normalizeFormSeItemRow).filter(Boolean);
            }
            if (Array.isArray(responsesRows)) {
                formSeResponsesState = responsesRows.map(normalizeFormSeResponseRow).filter(Boolean);
            }
            saveFormSeCacheLocal();

            const nextFormIds = formSeState.map(f => `${f.id}|${f.form_type}|${f.status}|${f.show_on_beranda}|${f.judul}|${f.deskripsi}|${f.nama_barang}|${f.photo_url}|${f.photo_media_code}|${(f.schema_json || []).length}|${f.updated_at || ''}`).join(';;');
            const nextItemsSig = formSeItemsState.map(it => `${it.id}|${it.status}|${it.taken_at || ''}|${it.taken_by_name || ''}|${it.updated_at || ''}`).join(';;');
            const nextRespSig = formSeResponsesState.map(rp => `${rp.id}|${rp.score_pct ?? ''}|${rp.updated_at || ''}`).join(';;');

            if (prevFormIds !== nextFormIds) {
                refreshAllFormSeViews('full');
            } else if (prevItemsSig !== nextItemsSig || prevRespSig !== nextRespSig || !silent) {
                refreshAllFormSeViews('items');
            } else {
                updateFormSeSidebarBadge();
            }
            if (!silent && typeof showToast === 'function') {
                showToast('Data Form SE berhasil disinkronkan.', 'success');
            }
            return { ok: true };
        } catch (err) {
            _formSeLastPullAt = Date.now();
            const msg = String(err?.message || err || '');
            if (/404|PGRST205|does not exist|relation/i.test(msg)) {
                _formSeCloudTableMissing = true;
            }
            if (!silent) {
                console.warn('Sinkron Form SE dari Supabase terkendala:', err);
                if (typeof showToast === 'function') {
                    showToast(
                        _formSeCloudTableMissing
                            ? 'Tabel Supabase Form SE belum dibuat. Jalankan supabase/setup_form_se.sql terlebih dahulu.'
                            : 'Gagal sinkron Form SE dari Supabase. Menampilkan data lokal.',
                        'info'
                    );
                }
            }
            if (prevMissing !== _formSeCloudTableMissing) {
                refreshAllFormSeViews();
            }
            return { ok: false, error: err };
        } finally {
            _formSePullInFlight = null;
        }
    })();

    return _formSePullInFlight;
}
window.pullFormSeFromSupabase = pullFormSeFromSupabase;

async function pullFormSeDeltaFromSupabase(options = {}) {
    ensureFormSeLoaded();
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        return { ok: false, offline: true };
    }
    if (typeof isSupabaseConfigured !== 'function' || !isSupabaseConfigured() || typeof supabaseSelect !== 'function') {
        return { ok: false, skipped: true };
    }
    if (_formSeCloudTableMissing || _formSePushInFlight || _formSePullInFlight || _formSeDeltaPullInFlight) {
        return { ok: true, busy: true };
    }

    const opts = (options && typeof options === 'object') ? options : {};
    const bypassCooldown = Boolean(opts.bypassCooldown);
    const respectRealtimeCooldown = Boolean(opts.respectRealtimeCooldown);
    const now = Date.now();

    const curRoleScope = isFormSeAdmin() ? 'admin' : `user:${String(getFormSeLoginActor()?.nrp || '').trim()}`;
    const roleChanged = Boolean(_formSeLastFullPullRole && _formSeLastFullPullRole !== curRoleScope);
    if (roleChanged) {
        _formSeLastFullPullAt = 0;
    }

    if (!bypassCooldown && !roleChanged && _formSeLastPullAt > 0) {
        const elapsed = now - _formSeLastPullAt;
        if (respectRealtimeCooldown && isFormSeRealtimeActiveSafe() && elapsed < FORM_SE_RT_HEALTHY_DELTA_SKIP_MS) {
            return { ok: true, skippedRealtimeHealthy: true };
        }
        if (elapsed < FORM_SE_PULL_COOLDOWN_MS) {
            return { ok: true, throttled: true };
        }
    }

    // Full reconcile hanya bila belum pernah full pull di cache atau sudah lewat 12 jam (atau ganti role)
    if (!_formSeLastFullPullAt || !_formSeMaxUpdatedAt || (now - _formSeLastFullPullAt) >= FORM_SE_FULL_RECONCILE_MS) {
        return pullFormSeFromSupabase(true, true);
    }

    // Safety margin 5 detik ke belakang untuk mengantisipasi perbedaan jam antar perangkat
    const maxMs = Date.parse(_formSeMaxUpdatedAt);
    if (!Number.isFinite(maxMs)) {
        return pullFormSeFromSupabase(true, true);
    }
    const sinceIso = new Date(Math.max(0, maxMs - 5 * 1000)).toISOString();
    const encodedSince = encodeURIComponent(sinceIso);

    _formSeDeltaPullInFlight = (async () => {
        try {
            const isAdmin = isFormSeAdmin();
            const actor = getFormSeLoginActor();
            const openPickupIds = formSeState
                .filter(f => normalizeFormSeType(f.form_type) === 'pengambilan' && f.status === 'open')
                .map(f => f.id);
            const openPickupIdSet = new Set(openPickupIds);
            const existingDynIdSet = new Set(
                formSeState
                    .filter(f => {
                        const t = normalizeFormSeType(f.form_type);
                        return t === 'pengisian' || t === 'soal';
                    })
                    .map(f => f.id)
            );
            const hasPickupForms = formSeState.some(f => normalizeFormSeType(f.form_type) === 'pengambilan');
            const hasDynForms = existingDynIdSet.size > 0;

            let itemsDeltaPromise = Promise.resolve(null);
            if (isAdmin && hasPickupForms) {
                itemsDeltaPromise = supabaseSelect('form_se_items', `select=${FORM_SE_ITEMS_SELECT_COLS}&updated_at=gt.${encodedSince}&order=updated_at.asc&limit=1000`);
            } else if (!isAdmin && openPickupIds.length > 0) {
                const inIds = openPickupIds.map(id => encodeURIComponent(id)).join(',');
                itemsDeltaPromise = supabaseSelect('form_se_items', `select=${FORM_SE_ITEMS_SELECT_COLS}&form_id=in.(${inIds})&updated_at=gt.${encodedSince}&order=updated_at.asc&limit=1000`);
            }

            let respDeltaPromise = Promise.resolve(null);
            if (hasDynForms && !_formSeResponsesTableMissing) {
                const nrpFilter = (!isAdmin && actor.nrp)
                    ? `&respondent_nrp=eq.${encodeURIComponent(actor.nrp)}`
                    : '';
                respDeltaPromise = supabaseSelect(
                    'form_se_responses',
                    `select=${FORM_SE_RESPONSES_SELECT_COLS}${nrpFilter}&updated_at=gt.${encodedSince}&order=updated_at.asc&limit=1000`
                ).catch((rErr) => {
                    const msg = String(rErr?.message || rErr || '');
                    if (/404|PGRST205|does not exist|relation/i.test(msg)) _formSeResponsesTableMissing = true;
                    return null;
                });
            }

            const [formsRows, itemsRowsRaw, responsesRowsRaw] = await Promise.all([
                selectFormSeHeadersSafe(`updated_at=gt.${encodedSince}&order=updated_at.asc&limit=200`),
                itemsDeltaPromise,
                respDeltaPromise
            ]);
            let itemsRows = itemsRowsRaw;
            let responsesRows = responsesRowsRaw;
            _formSeLastPullAt = Date.now();
            _formSeCloudTableMissing = false;
            if (Array.isArray(responsesRows)) _formSeResponsesTableMissing = false;

            let formsChanged = false;
            let itemsChanged = false;
            const newOpenPickupIds = [];
            const newDynFormIds = [];

            if (Array.isArray(formsRows) && formsRows.length > 0) {
                formsRows.forEach(raw => {
                    const norm = normalizeFormSeHeaderRow(raw);
                    if (!norm) return;
                    const idx = formSeState.findIndex(f => f.id === norm.id);
                    if (idx >= 0) {
                        const prev = formSeState[idx];
                        if (
                            prev.updated_at !== norm.updated_at ||
                            prev.status !== norm.status ||
                            prev.form_type !== norm.form_type ||
                            prev.show_on_beranda !== norm.show_on_beranda ||
                            prev.judul !== norm.judul ||
                            prev.deskripsi !== norm.deskripsi ||
                            prev.nama_barang !== norm.nama_barang ||
                            prev.photo_url !== norm.photo_url ||
                            prev.photo_media_code !== norm.photo_media_code
                        ) {
                            formSeState[idx] = norm;
                            formsChanged = true;
                        }
                    } else {
                        formSeState.unshift(norm);
                        formsChanged = true;
                        const t = normalizeFormSeType(norm.form_type);
                        if (t === 'pengambilan' && (isAdmin || norm.status === 'open') && !openPickupIdSet.has(norm.id)) {
                            newOpenPickupIds.push(norm.id);
                        } else if ((t === 'pengisian' || t === 'soal') && !existingDynIdSet.has(norm.id)) {
                            newDynFormIds.push(norm.id);
                        }
                    }
                });
                if (formsChanged) {
                    formSeState.sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime());
                }
            }

            // Jika muncul form baru yang ID-nya belum masuk filter batch paralel di atas, tarik item/respons form baru tersebut dan gabungkan
            if (newOpenPickupIds.length > 0) {
                const inNew = newOpenPickupIds.map(id => encodeURIComponent(id)).join(',');
                const extraItems = await supabaseSelect('form_se_items', `select=${FORM_SE_ITEMS_SELECT_COLS}&form_id=in.(${inNew})&order=sort_order.asc&limit=5000`).catch(() => null);
                if (Array.isArray(extraItems) && extraItems.length > 0) {
                    itemsRows = Array.isArray(itemsRows) ? [...itemsRows, ...extraItems] : extraItems;
                }
            }
            if (newDynFormIds.length > 0 && !_formSeResponsesTableMissing) {
                const inNewDyn = newDynFormIds.map(id => encodeURIComponent(id)).join(',');
                const nrpFilter = (!isAdmin && actor.nrp) ? `&respondent_nrp=eq.${encodeURIComponent(actor.nrp)}` : '';
                const extraResponses = await supabaseSelect('form_se_responses', `select=${FORM_SE_RESPONSES_SELECT_COLS}&form_id=in.(${inNewDyn})${nrpFilter}&limit=5000`).catch(() => null);
                if (Array.isArray(extraResponses) && extraResponses.length > 0) {
                    responsesRows = Array.isArray(responsesRows) ? [...responsesRows, ...extraResponses] : extraResponses;
                }
            }

            if (Array.isArray(itemsRows) && itemsRows.length > 0) {
                const itemIdxById = new Map();
                formSeItemsState.forEach((it, idx) => itemIdxById.set(it.id, idx));
                itemsRows.forEach(raw => {
                    const norm = normalizeFormSeItemRow(raw);
                    if (!norm) return;
                    const existingIdx = itemIdxById.get(norm.id);
                    if (existingIdx !== undefined) {
                        const prev = formSeItemsState[existingIdx];
                        if (
                            prev.status !== norm.status ||
                            prev.taken_at !== norm.taken_at ||
                            prev.taken_by_name !== norm.taken_by_name ||
                            prev.taken_by_nrp !== norm.taken_by_nrp ||
                            prev.is_taken_by_other !== norm.is_taken_by_other ||
                            prev.evidence_url !== norm.evidence_url ||
                            prev.item_note !== norm.item_note ||
                            prev.recipient_nama !== norm.recipient_nama ||
                            prev.updated_at !== norm.updated_at
                        ) {
                            formSeItemsState[existingIdx] = norm;
                            itemsChanged = true;
                        }
                    } else {
                        itemIdxById.set(norm.id, formSeItemsState.length);
                        formSeItemsState.push(norm);
                        itemsChanged = true;
                    }
                });
            }

            if (Array.isArray(responsesRows) && responsesRows.length > 0) {
                const respIdxById = new Map();
                formSeResponsesState.forEach((rp, idx) => respIdxById.set(rp.id, idx));
                responsesRows.forEach(raw => {
                    const norm = normalizeFormSeResponseRow(raw);
                    if (!norm) return;
                    const existingIdx = respIdxById.get(norm.id);
                    if (existingIdx !== undefined) {
                        const prev = formSeResponsesState[existingIdx];
                        if (prev.updated_at !== norm.updated_at || prev.score_pct !== norm.score_pct || prev.submitted_at !== norm.submitted_at) {
                            formSeResponsesState[existingIdx] = norm;
                            itemsChanged = true;
                        }
                    } else {
                        respIdxById.set(norm.id, formSeResponsesState.length);
                        formSeResponsesState.push(norm);
                        itemsChanged = true;
                    }
                });
            }

            if (formsChanged || itemsChanged) {
                saveFormSeCacheLocal();
                refreshAllFormSeViews(formsChanged ? 'full' : 'items');
            }
            return { ok: true, changed: formsChanged || itemsChanged };
        } catch (err) {
            const msg = String(err?.message || err || '');
            if (/404|PGRST205|does not exist|relation/i.test(msg)) {
                _formSeCloudTableMissing = true;
            }
            return { ok: false, error: err };
        } finally {
            _formSeDeltaPullInFlight = null;
        }
    })();

    return _formSeDeltaPullInFlight;
}
window.pullFormSeDeltaFromSupabase = pullFormSeDeltaFromSupabase;

function ensureFormSeRealtimeSyncWatchers() {
    if (_formSeRealtimeWatchersBound || typeof window === 'undefined') return;
    _formSeRealtimeWatchersBound = true;

    // Fallback poller HEMAT: HANYA aktif bila WebSocket Realtime putus/belum tersambung.
    // Selama WebSocket Realtime sehat, interval ini 0 HTTP request / 0 Log Ingestion.
    setInterval(() => {
        if (typeof document !== 'undefined' && document.hidden) return;
        if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
        if (typeof isSupabaseConfigured !== 'function' || !isSupabaseConfigured()) return;
        if (isFormSeRealtimeActiveSafe()) return;
        const sec = typeof currentSection !== 'undefined' ? currentSection : 'informasi';
        if (sec !== 'informasi' && sec !== 'form-se') return;
        pullFormSeDeltaFromSupabase({ respectRealtimeCooldown: true }).catch(() => { });
    }, FORM_SE_FALLBACK_POLL_MS);
}

async function upsertFormSeChunkWithRetry(table, rows, onConflict = 'id', maxAttempts = 3) {
    let lastErr = null;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
            // Hindari keepalive:true pada batch besar agar tidak terpotong batas 64KB browser
            await supabaseUpsert(table, rows, onConflict, { returnData: false, keepalive: false });
            return true;
        } catch (err) {
            lastErr = err;
            const msg = String(err?.message || err || '');
            // Jangan retry jika tabel memang belum dibuat (404 / PGRST205)
            if (/404|PGRST205|does not exist|relation/i.test(msg)) {
                throw err;
            }
            if (attempt < maxAttempts) {
                await new Promise(resolve => setTimeout(resolve, 350 * attempt));
            }
        }
    }
    throw lastErr;
}

async function pushFormSeHeaderAndItemsToSupabase(formObj, itemsToUpsert = [], deletedItemIds = [], onProgress = null) {
    if (typeof isSupabaseConfigured !== 'function' || !isSupabaseConfigured() || typeof supabaseUpsert !== 'function') {
        return { ok: false, localOnly: true };
    }

    const runPush = (async () => {
        try {
            if (typeof onProgress === 'function') onProgress(0, itemsToUpsert.length, 'Menyimpan header form...');
            try {
                await upsertFormSeChunkWithRetry('form_se', [formObj], 'id', 3);
            } catch (hdrErr) {
                const hMsg = String(hdrErr?.message || hdrErr || '');
                if (/PGRST204|column|form_type|schema_json|settings_json/i.test(hMsg)) {
                    if (normalizeFormSeType(formObj?.form_type) === 'pengambilan') {
                        const legacyObj = { ...formObj };
                        delete legacyObj.form_type;
                        delete legacyObj.schema_json;
                        delete legacyObj.settings_json;
                        await upsertFormSeChunkWithRetry('form_se', [legacyObj], 'id', 3);
                    } else {
                        _formSeResponsesTableMissing = true;
                        throw new Error('Kolom jenis Form SE di Supabase belum diperbarui. Jalankan ulang supabase/setup_form_se.sql di Supabase SQL Editor.');
                    }
                } else {
                    throw hdrErr;
                }
            }

            // Hapus item yang dihilangkan secara bertahap (maks 50 ID per request agar aman batas panjang URL)
            if (Array.isArray(deletedItemIds) && deletedItemIds.length > 0 && typeof supabaseDelete === 'function') {
                const delChunkSize = 50;
                for (let i = 0; i < deletedItemIds.length; i += delChunkSize) {
                    const delSlice = deletedItemIds.slice(i, i + delChunkSize);
                    const inList = delSlice.map(id => encodeURIComponent(String(id).trim())).filter(Boolean).join(',');
                    if (inList) {
                        await supabaseDelete('form_se_items', `id=in.(${inList})`);
                    }
                }
            }

            // Dedup by ID & upsert per 50 baris tanpa keepalive + retry otomatis agar 100% baris tersimpan
            const uniqueById = new Map();
            (Array.isArray(itemsToUpsert) ? itemsToUpsert : []).forEach(it => {
                if (it && it.id) uniqueById.set(String(it.id), it);
            });
            const cleanItems = Array.from(uniqueById.values());

            if (cleanItems.length > 0) {
                const chunkSize = 50;
                let savedCount = 0;
                for (let i = 0; i < cleanItems.length; i += chunkSize) {
                    const slice = cleanItems.slice(i, i + chunkSize);
                    await upsertFormSeChunkWithRetry('form_se_items', slice, 'id', 3);
                    savedCount = Math.min(cleanItems.length, i + slice.length);
                    if (typeof onProgress === 'function') {
                        onProgress(savedCount, cleanItems.length, `Menyimpan penerima (${savedCount}/${cleanItems.length})...`);
                    }
                }
            }

            // Broadcast ringan (1 sinyal REFRESH untuk batch besar agar tidak membanjiri limit 100 msg/detik Realtime)
            if (typeof emitPantauRealtimeBroadcast === 'function') {
                emitPantauRealtimeBroadcast('form_se', 'UPSERT', formObj);
                if (cleanItems.length > 10 || (Array.isArray(deletedItemIds) && deletedItemIds.length > 10)) {
                    emitPantauRealtimeBroadcast('form_se_items', 'REFRESH', { form_id: formObj.id });
                } else {
                    if (Array.isArray(deletedItemIds)) {
                        deletedItemIds.forEach(id => emitPantauRealtimeBroadcast('form_se_items', 'DELETE', { id, form_id: formObj.id }));
                    }
                    cleanItems.forEach(it => emitPantauRealtimeBroadcast('form_se_items', 'UPSERT', it));
                }
            }

            _formSeCloudTableMissing = false;
            _formSeLastPullAt = Date.now();
            return { ok: true, savedCount: cleanItems.length };
        } catch (err) {
            const msg = String(err?.message || err || '');
            if (/404|PGRST205|does not exist|relation/i.test(msg)) {
                _formSeCloudTableMissing = true;
            }
            console.warn('Gagal menyimpan Form SE ke Supabase:', err);
            return { ok: false, error: err };
        }
    })();

    _formSePushInFlight = runPush;
    try {
        return await runPush;
    } finally {
        if (_formSePushInFlight === runPush) {
            _formSePushInFlight = null;
        }
    }
}

async function pushSingleFormSeItemToSupabase(itemObj) {
    if (!itemObj || typeof isSupabaseConfigured !== 'function' || !isSupabaseConfigured() || typeof supabaseUpsert !== 'function') {
        return { ok: false, localOnly: true };
    }
    try {
        await upsertFormSeChunkWithRetry('form_se_items', [itemObj], 'id', 3);
        if (typeof emitPantauRealtimeBroadcast === 'function') {
            emitPantauRealtimeBroadcast('form_se_items', 'UPSERT', itemObj);
        }
        _formSeCloudTableMissing = false;
        updateFormSeMaxUpdatedAt();
        return { ok: true };
    } catch (err) {
        const msg = String(err?.message || err || '');
        if (/404|PGRST205|does not exist|relation/i.test(msg)) {
            _formSeCloudTableMissing = true;
        }
        console.warn('Gagal menyimpan status pengambilan item Form SE ke Supabase:', err);
        return { ok: false, error: err };
    }
}

async function deleteFormSeFromSupabase(formId) {
    if (!formId || typeof isSupabaseConfigured !== 'function' || !isSupabaseConfigured() || typeof supabaseDelete !== 'function') {
        return { ok: false, localOnly: true };
    }
    try {
        await supabaseDelete('form_se', `id=eq.${encodeURIComponent(formId)}`);
        if (typeof emitPantauRealtimeBroadcast === 'function') {
            emitPantauRealtimeBroadcast('form_se', 'DELETE', { id: formId });
        }
        return { ok: true };
    } catch (err) {
        console.warn('Gagal menghapus Form SE di Supabase:', err);
        return { ok: false, error: err };
    }
}

async function pushFormSeResponseToSupabase(respObj) {
    if (!respObj || typeof isSupabaseConfigured !== 'function' || !isSupabaseConfigured() || typeof supabaseUpsert !== 'function') {
        return { ok: false, localOnly: true };
    }
    try {
        await upsertFormSeChunkWithRetry('form_se_responses', [respObj], 'id', 3);
        if (typeof emitPantauRealtimeBroadcast === 'function') {
            emitPantauRealtimeBroadcast('form_se_responses', 'UPSERT', respObj);
        }
        _formSeResponsesTableMissing = false;
        updateFormSeMaxUpdatedAt();
        return { ok: true };
    } catch (err) {
        const msg = String(err?.message || err || '');
        if (/404|PGRST205|does not exist|relation/i.test(msg)) {
            _formSeResponsesTableMissing = true;
        }
        console.warn('Gagal menyimpan jawaban Form SE ke Supabase:', err);
        return { ok: false, error: err };
    }
}
window.pushFormSeResponseToSupabase = pushFormSeResponseToSupabase;

async function deleteFormSeResponseFromSupabase(respId, formId = '') {
    if (!respId || typeof isSupabaseConfigured !== 'function' || !isSupabaseConfigured() || typeof supabaseDelete !== 'function') {
        return { ok: false, localOnly: true };
    }
    try {
        await supabaseDelete('form_se_responses', `id=eq.${encodeURIComponent(respId)}`);
        if (typeof emitPantauRealtimeBroadcast === 'function') {
            emitPantauRealtimeBroadcast('form_se_responses', 'DELETE', { id: respId, form_id: formId });
        }
        return { ok: true };
    } catch (err) {
        console.warn('Gagal menghapus jawaban Form SE di Supabase:', err);
        return { ok: false, error: err };
    }
}
window.deleteFormSeResponseFromSupabase = deleteFormSeResponseFromSupabase;

function hydrateFormSeRealtimeEvent(table, op, record, oldRecord) {
    ensureFormSeLoaded();
    const cleanOp = String(op || '').toUpperCase();

    if (cleanOp === 'REFRESH') {
        if (_formSePushInFlight) return;
        if (_formSeRtRefreshTimer) clearTimeout(_formSeRtRefreshTimer);
        const jitterMs = 400 + Math.floor(Math.random() * 1600);
        _formSeRtRefreshTimer = setTimeout(() => {
            _formSeRtRefreshTimer = null;
            if (!_formSeLastFullPullAt) {
                pullFormSeFromSupabase(true, true).catch(() => { });
            } else {
                pullFormSeDeltaFromSupabase({ bypassCooldown: true }).catch(() => { });
            }
        }, jitterMs);
        return;
    }

    if (table === 'form_se') {
        if (cleanOp === 'DELETE') {
            const delId = String(oldRecord?.id || record?.id || '').trim();
            if (!delId) return;
            formSeState = formSeState.filter(f => f.id !== delId);
            formSeItemsState = formSeItemsState.filter(it => it.form_id !== delId);
            formSeResponsesState = formSeResponsesState.filter(rp => rp.form_id !== delId);
            if (formSeActiveId === delId) formSeActiveId = null;
        } else {
            const norm = normalizeFormSeHeaderRow(record);
            if (!norm) return;
            const idx = formSeState.findIndex(f => f.id === norm.id);
            if (idx >= 0) formSeState[idx] = norm;
            else formSeState.unshift(norm);
            formSeState.sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime());
        }
    } else if (table === 'form_se_items') {
        if (cleanOp === 'DELETE') {
            const delId = String(oldRecord?.id || record?.id || '').trim();
            if (!delId) return;
            formSeItemsState = formSeItemsState.filter(it => it.id !== delId);
        } else {
            const norm = normalizeFormSeItemRow(record);
            if (!norm) return;
            const idx = formSeItemsState.findIndex(it => it.id === norm.id);
            if (idx >= 0) formSeItemsState[idx] = norm;
            else formSeItemsState.push(norm);
        }
    } else if (table === 'form_se_responses') {
        if (cleanOp === 'DELETE') {
            const delId = String(oldRecord?.id || record?.id || '').trim();
            if (!delId) return;
            formSeResponsesState = formSeResponsesState.filter(rp => rp.id !== delId);
        } else {
            const norm = normalizeFormSeResponseRow(record);
            if (!norm) return;
            const idx = formSeResponsesState.findIndex(rp => rp.id === norm.id);
            if (idx >= 0) formSeResponsesState[idx] = norm;
            else formSeResponsesState.push(norm);
        }
    }

    saveFormSeCacheLocal();
    if (!_formSePushInFlight) {
        const refreshMode = ((table === 'form_se_items' || table === 'form_se_responses') && cleanOp !== 'DELETE') ? 'items' : 'full';
        refreshAllFormSeViews(refreshMode);
    }
}
window.hydrateFormSeRealtimeEvent = hydrateFormSeRealtimeEvent;

function buildBerandaFormSeStatsInnerHtml(formObj) {
    if (!formObj) return '';
    const isAdmin = isFormSeAdmin();
    const actor = getFormSeLoginActor();
    const formType = normalizeFormSeType(formObj.form_type);

    if (formType === 'pengisian') {
        const respStats = getFormSeResponseStats(formObj.id, formObj);
        if (isAdmin) {
            return `<span>Sudah Mengisi: <strong class="text-sky-700 font-mono">${respStats.total}</strong> orang</span><span>Pertanyaan: <strong class="text-gray-700 font-mono">${(formObj.schema_json || []).length}</strong></span>`;
        }
        const mine = respStats.responses.find(r =>
            isFormSeSamePerson(r.respondent_nrp, r.respondent_nama, actor.nrp, actor.nama)
        );
        return mine
            ? `<span class="text-emerald-600 font-semibold">Sudah Anda isi pada ${escapeHtml(formatFormSeTimestampWita(mine.submitted_at))}</span>`
            : `<span class="text-gray-500">Silakan isi form ini</span>`;
    }

    if (formType === 'soal') {
        const respStats = getFormSeResponseStats(formObj.id, formObj);
        const totalQ = (formObj.schema_json || []).length;
        if (isAdmin) {
            return `<span>Peserta: <strong class="text-indigo-700 font-mono">${respStats.total}</strong></span><span>Rata-rata: <strong class="text-teal-700 font-mono">${respStats.avgPct}</strong></span><span>Lulus: <strong class="text-emerald-700 font-mono">${respStats.passedCount}</strong></span>`;
        }
        const mine = respStats.responses.find(r =>
            isFormSeSamePerson(r.respondent_nrp, r.respondent_nama, actor.nrp, actor.nama)
        );
        if (!mine) {
            return `<span class="text-gray-500">${totalQ} soal tersedia</span>`;
        }
        const showScore = formObj.settings_json?.show_score_to_user !== false;
        const pct = mine.score_pct !== null ? Math.round(Number(mine.score_pct)) : 0;
        if (!showScore) {
            return `<span class="text-emerald-600 font-semibold">Sudah dikerjakan</span>`;
        }
        return `<span>Nilai Anda: <strong class="font-mono ${mine.passed ? 'text-emerald-700' : 'text-amber-600'}">${pct}/100</strong> (${mine.passed ? 'Lulus' : 'Belum Lulus'})</span>`;
    }

    const stats = getFormSeStats(formObj.id);
    const isActorInList = isAdmin || stats.items.some(it =>
        isFormSeSamePerson(it.recipient_nrp, it.recipient_nama, actor.nrp, actor.nama)
    );
    if (isAdmin) {
        return `<span>Sudah Diambil: <strong class="text-teal-700 font-mono">${stats.sudah}/${stats.total}</strong> (${stats.pct}%)</span><span>Belum: <strong class="text-amber-600 font-mono">${stats.belum}</strong></span>`;
    }
    return !isActorInList ? `<span class="text-gray-400">Anda belum dapat pada form ini</span>` : '';
}

function tryPatchBerandaFormSeStatsInPlace() {
    const container = document.getElementById('informasi-list-container');
    if (!container) return false;
    const catFilter = document.getElementById('info-category-filter')?.value || 'all';
    const query = (document.getElementById('info-search')?.value || '').trim().toLowerCase();
    const dateFilter = String(document.getElementById('info-date-filter')?.value || '').trim();
    const candidates = (catFilter === 'all') ? getBerandaFormSeCandidates(query, dateFilter) : [];

    const existingArticles = Array.from(container.querySelectorAll('article[id^="beranda-form-se-"]'));
    if (existingArticles.length !== candidates.length) return false;

    const isAdmin = isFormSeAdmin();
    const actor = getFormSeLoginActor();

    for (let i = 0; i < candidates.length; i++) {
        const f = candidates[i];
        const art = document.getElementById(`beranda-form-se-${f.id}`);
        const statsEl = document.getElementById(`beranda-form-se-stats-${f.id}`);
        if (!art || !statsEl) return false;
        const fType = normalizeFormSeType(f.form_type);
        if (!isAdmin) {
            if (fType === 'pengambilan') {
                const stats = getFormSeStats(f.id);
                const myPending = stats.items.some(it =>
                    it.status === 'belum' && isFormSeSamePerson(it.recipient_nrp, it.recipient_nama, actor.nrp, actor.nama)
                );
                const prevPending = art.getAttribute('data-form-se-mypending') === '1';
                if (myPending !== prevPending) return false;
            }
        }
    }

    candidates.forEach(f => {
        const statsEl = document.getElementById(`beranda-form-se-stats-${f.id}`);
        if (statsEl) {
            statsEl.innerHTML = buildBerandaFormSeStatsInnerHtml(f);
        }
        const ctaEl = document.getElementById(`beranda-form-se-cta-${f.id}`);
        if (ctaEl) {
            ctaEl.textContent = getBerandaFormSeCtaLabel(f, isAdmin, actor);
        }
    });
    return true;
}

function refreshAllFormSeViews(mode = 'full') {
    updateFormSeSidebarBadge();

    if (typeof currentSection !== 'undefined' && currentSection === 'form-se') {
        const activeForm = formSeActiveId ? formSeState.find(f => f.id === formSeActiveId) : null;
        if (mode === 'items' && activeForm && patchFormSeDetailInPlace(activeForm)) {
            // Diperbarui secara in-place tanpa menyentuh banner foto atau input pencarian
        } else {
            const activeEl = typeof document !== 'undefined' ? document.activeElement : null;
            const preserveId = (activeEl && (activeEl.id === 'form-se-detail-search' || activeEl.id === 'form-se-list-search'))
                ? activeEl.id
                : '';
            const selStart = preserveId ? activeEl.selectionStart : null;
            const selEnd = preserveId ? activeEl.selectionEnd : null;

            renderFormSeSection();

            if (preserveId) {
                const nextInput = document.getElementById(preserveId);
                if (nextInput) {
                    nextInput.focus({ preventScroll: true });
                    try {
                        if (selStart !== null && selEnd !== null) nextInput.setSelectionRange(selStart, selEnd);
                    } catch (_) { }
                }
            }
        }
    }

    // Perbarui kartu Form SE di feed kronologis Beranda (tanpa flicker foto bila hanya perubahan item)
    if (
        typeof document !== 'undefined' &&
        document.getElementById('informasi-list-container') &&
        !window._pantauInsideRenderInfoFeed &&
        (typeof activeInfoChatId === 'undefined' || activeInfoChatId === null)
    ) {
        if (mode === 'items' && tryPatchBerandaFormSeStatsInPlace()) {
            return;
        }
        if (typeof renderInformasiPreservingComposer === 'function') {
            renderInformasiPreservingComposer();
        } else if (typeof renderInformasiSection === 'function') {
            renderInformasiSection();
        }
    }
}

function updateFormSeSidebarBadge() {
    const badge = typeof document !== 'undefined' ? document.getElementById('sidebar-form-se-badge') : null;
    if (badge) badge.remove();
}
window.updateFormSeSidebarBadge = updateFormSeSidebarBadge;

/* =====================================================================
 * INJEKSI DOM SIDEBAR & SECTION FORM SE
 * ===================================================================== */

function ensureFormSeSidebarMenuDom() {
    if (typeof document === 'undefined') return;
    if (document.getElementById('sidebar-btn-form-se')) {
        updateFormSeSidebarBadge();
        return;
    }
    const rosterGrp = document.getElementById('sidebar-group-roster');
    if (!rosterGrp || !rosterGrp.parentNode) return;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'sidebar-btn-form-se';
    btn.setAttribute('onclick', "navigateTo('form-se')");
    btn.className = `nav-sidebar-item w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-sm font-medium text-gray-600 hover:bg-gray-100 hover:text-gray-900 focus:outline-none transition-all duration-200${isFormSeAdmin() ? '' : ' hidden'}`;
    btn.innerHTML = `
        <span class="flex items-center gap-2.5 min-w-0">
            <i class="fa-solid fa-file-signature w-4 text-center shrink-0"></i>
            <span class="truncate">Form SE</span>
        </span>
    `;
    rosterGrp.parentNode.insertBefore(btn, rosterGrp.nextSibling);
}
window.ensureFormSeSidebarMenuDom = ensureFormSeSidebarMenuDom;

function ensureFormSeDom() {
    if (typeof document === 'undefined') return null;
    ensureFormSeSidebarMenuDom();
    let sec = document.getElementById('section-form-se');
    if (sec) return sec;

    const mainEl = document.querySelector('#app-main-shell main') || document.querySelector('main');
    if (!mainEl) return null;

    sec = document.createElement('section');
    sec.id = 'section-form-se';
    sec.className = 'spa-section hidden flex-1 flex-col space-y-3';
    sec.style.display = 'none';
    sec.innerHTML = '<div id="form-se-content-host" class="w-full max-w-5xl mx-auto space-y-3 pb-6"></div>';

    const profilSec = document.getElementById('section-profil');
    if (profilSec && profilSec.parentNode === mainEl) {
        mainEl.insertBefore(sec, profilSec);
    } else {
        mainEl.appendChild(sec);
    }
    return sec;
}
window.ensureFormSeDom = ensureFormSeDom;

function setFormSeActiveIdFromNav(nextId) {
    const clean = String(nextId || '').trim() || null;
    if (clean !== formSeActiveId) {
        formSeActiveId = clean;
        formSeDetailSearch = '';
        formSeDetailStatusFilter = 'all';
        formSeDetailSortState = { column: null, direction: null };
    }
}
window.setFormSeActiveIdFromNav = setFormSeActiveIdFromNav;

function openFormSeById(formId) {
    ensureFormSeLoaded();
    const targetId = String(formId || '').trim() || null;
    formSeActiveId = targetId;
    formSeDetailSearch = '';
    formSeDetailStatusFilter = 'all';
    formSeDetailExactSizeFilter = '';
    formSeDetailSortState = { column: null, direction: null };
    formSeDetailViewMode = 'list';
    formSeDashWeekKey = 'auto';
    formSeDashSelectedDay = null;
    if (typeof navigateTo === 'function') {
        navigateTo('form-se', targetId, { forceRender: true });
    } else {
        renderFormSeSection();
    }
    if (typeof isSupabaseConfigured === 'function' && isSupabaseConfigured()) {
        pullFormSeDeltaFromSupabase({ respectRealtimeCooldown: true }).catch(() => { });
    }
}
window.openFormSeById = openFormSeById;

function closeFormSeDetailView() {
    formSeActiveId = null;
    formSeDetailSearch = '';
    formSeDetailStatusFilter = 'all';
    formSeDetailExactSizeFilter = '';
    formSeDetailSortState = { column: null, direction: null };
    formSeDetailViewMode = 'list';
    formSeDashWeekKey = 'auto';
    formSeDashSelectedDay = null;
    if (!isFormSeAdmin()) {
        if (typeof navigateTo === 'function') navigateTo('informasi');
        return;
    }
    if (typeof navigateTo === 'function') {
        navigateTo('form-se', null, { forceRender: true });
    } else {
        renderFormSeSection();
    }
}
window.closeFormSeDetailView = closeFormSeDetailView;

/* =====================================================================
 * INTEGRASI BERANDA — KARTU FORM SE OTOMATIS TERDAFTAR DI BERANDA
 * ===================================================================== */

function getFormSeWitaDateIso(isoStr) {
    if (!isoStr) return '';
    try {
        const dt = new Date(isoStr);
        if (isNaN(dt.getTime())) return '';
        const wita = new Date(dt.getTime() + (8 * 60 * 60 * 1000));
        const y = wita.getUTCFullYear();
        const m = String(wita.getUTCMonth() + 1).padStart(2, '0');
        const d = String(wita.getUTCDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
    } catch (_) {
        return '';
    }
}

function getBerandaFormSeCandidates(queryFilter = '', dateFilter = '') {
    ensureFormSeLoaded();
    const isAdmin = isFormSeAdmin();
    const actor = getFormSeLoginActor();
    const q = String(queryFilter || '').trim().toLowerCase();
    const dFilter = String(dateFilter || '').trim();

    return formSeState.filter(f => {
        if (!f.show_on_beranda) return false;
        if (f.status !== 'open') return false;
        if (dFilter && getFormSeWitaDateIso(f.created_at) !== dFilter) return false;

        const formType = normalizeFormSeType(f.form_type);
        const typeMeta = getFormSeTypeMeta(formType);

        if (formType === 'pengisian' || formType === 'soal') {
            if (!isAdmin && typeof isFormSeVisibleToActor === 'function' && !isFormSeVisibleToActor(f, actor)) {
                return false;
            }
            if (!q) return true;
            const audLabel = (typeof getFormSeAudienceSummary === 'function') ? getFormSeAudienceSummary(f).fullLabel : '';
            const matchHeader = `${f.judul} ${f.nama_barang} ${f.kategori} ${typeMeta.label} ${f.deskripsi} ${audLabel} form se`.toLowerCase().includes(q);
            if (matchHeader) return true;
            if (isAdmin) {
                const resps = getFormSeResponsesForForm(f.id);
                return resps.some(r => `${r.respondent_nama} ${r.respondent_nrp}`.toLowerCase().includes(q));
            }
            return false;
        }

        const stats = getFormSeStats(f.id);
        if (!isAdmin && stats.belum === 0) return false;
        if (!q) return true;
        const matchHeader = `${f.judul} ${f.nama_barang} ${typeMeta.label} ${f.deskripsi} form se`.toLowerCase().includes(q);
        if (matchHeader) return true;
        const isActorInList = isAdmin || stats.items.some(it =>
            isFormSeSamePerson(it.recipient_nrp, it.recipient_nama, actor.nrp, actor.nama)
        );
        if (!isActorInList) return false;
        return stats.items.some(it =>
            `${it.recipient_nama} ${it.recipient_nrp} ${it.item_note}`.toLowerCase().includes(q)
        );
    });
}
window.getBerandaFormSeCandidates = getBerandaFormSeCandidates;

function getBerandaFormSeCtaLabel(f, isAdmin, actor) {
    if (isAdmin) return 'Buka Rekap';
    const formType = normalizeFormSeType(f?.form_type);
    if (formType === 'pengisian') {
        const mine = getFormSeResponsesForForm(f.id).find(r =>
            isFormSeSamePerson(r.respondent_nrp, r.respondent_nama, actor.nrp, actor.nama)
        );
        return mine ? 'Lihat Jawaban' : 'Isi Form';
    }
    if (formType === 'soal') {
        const mine = getFormSeResponsesForForm(f.id).find(r =>
            isFormSeSamePerson(r.respondent_nrp, r.respondent_nama, actor.nrp, actor.nama)
        );
        return mine ? 'Lihat Nilai' : 'Kerjakan Soal';
    }
    return 'Cek & Ambil';
}

function buildBerandaFormSePostCardHtml(f, isPinned = false) {
    if (!f) return '';
    const isAdmin = isFormSeAdmin();
    const actor = getFormSeLoginActor();
    const formType = normalizeFormSeType(f.form_type);
    const typeMeta = getFormSeTypeMeta(formType);
    const stats = formType === 'pengambilan' ? getFormSeStats(f.id) : null;
    const myPending = formType === 'pengambilan' && !isAdmin && stats.items.some(it =>
        it.status === 'belum' && isFormSeSamePerson(it.recipient_nrp, it.recipient_nama, actor.nrp, actor.nama)
    );
    const idSafe = escapeJsString(f.id);
    const authorName = String(f.created_by || 'Admin SE').trim() || 'Admin SE';
    const authorInitials = typeof getInfoAuthorInitials === 'function'
        ? getInfoAuthorInitials(authorName)
        : authorName.split(/\s+/).map(w => w[0] || '').join('').slice(0, 2).toUpperCase();
    const createdLabel = f.created_at ? formatFormSeTimestampWita(f.created_at) : '';
    const ctaLabel = getBerandaFormSeCtaLabel(f, isAdmin, actor);
    const dynAudSummary = (formType === 'pengisian' || formType === 'soal') && typeof getFormSeAudienceSummary === 'function'
        ? getFormSeAudienceSummary(f)
        : null;

    return `
        <article id="beranda-form-se-${escapeHtml(f.id)}" data-form-se-mypending="${myPending ? '1' : '0'}" class="form-se-beranda-card px-3.5 sm:px-5 py-3 bg-white hover:bg-gray-50/40 transition-colors">
            <div class="flex items-start gap-2.5 max-w-4xl">
                <!-- Kolom Kiri: Avatar Penulis -->
                <div class="w-7 shrink-0 flex flex-col items-center self-stretch">
                    <div class="relative w-7 h-7 rounded-full bg-teal-700 text-white flex items-center justify-center font-bold text-[9px] shadow-xs shrink-0">
                        ${escapeHtml(authorInitials || 'AS')}
                        <span class="absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full bg-emerald-500 ring-2 ring-white" title="Form SE Aktif"></span>
                    </div>
                </div>

                <!-- Kolom Kanan: Header Postingan, Badge, Konten, & Aksi -->
                <div class="flex-1 min-w-0">
                    <div class="flex items-start justify-between gap-2">
                        <div class="min-w-0">
                            <div class="flex flex-wrap items-center gap-1">
                                <span class="text-[10px] font-bold text-gray-900 leading-none">${escapeHtml(authorName)}</span>
                                <i class="fa-solid fa-circle-check text-teal-600 text-[8.5px]" title="Resmi Support Equipment"></i>
                                ${createdLabel ? `<span class="text-[8.5px] text-gray-400 leading-none">${escapeHtml(createdLabel)}</span>` : ''}
                            </div>
                            <div class="flex flex-wrap items-center gap-1 mt-1">
                                ${isPinned ? `
                                    <span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[7.5px] leading-tight font-bold uppercase tracking-wide bg-amber-50 text-amber-700 border border-amber-200/90">
                                        <i class="fa-solid fa-thumbtack text-[6.5px]"></i>
                                        <span>Disematkan</span>
                                    </span>
                                ` : ''}
                                <span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[7.5px] leading-tight font-bold uppercase tracking-wide ${typeMeta.badgeCls}">
                                    <i class="fa-solid ${typeMeta.icon} text-[6.5px]"></i>
                                    <span>${escapeHtml(typeMeta.label)}</span>
                                </span>
                                ${dynAudSummary ? `
                                    <span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[7.5px] leading-tight font-semibold bg-gray-100 text-gray-600" title="${escapeHtml(dynAudSummary.fullLabel)}">
                                        <i class="fa-solid fa-users text-[6.5px] text-gray-400"></i>
                                        <span>${escapeHtml(dynAudSummary.shortLabel)}</span>
                                    </span>
                                ` : ''}
                                ${f.nama_barang ? `<span class="px-1.5 py-0.5 rounded-full text-[7.5px] leading-tight font-bold uppercase bg-gray-100 text-gray-600">${escapeHtml(f.nama_barang)}</span>` : ''}
                                ${myPending ? `<span class="px-1.5 py-0.5 rounded-full text-[7.5px] leading-tight font-bold bg-amber-100 text-amber-800 border border-amber-200">Nama Anda Terdaftar</span>` : ''}
                            </div>
                        </div>

                        ${isAdmin ? `
                            <div class="relative shrink-0" data-beranda-post-menu-wrap>
                                <button type="button" onclick="if(typeof toggleBerandaPostMenu==='function') toggleBerandaPostMenu('beranda-menu-form-${idSafe}', event)"
                                    class="w-7 h-7 rounded-full hover:bg-gray-100 text-gray-400 hover:text-gray-700 inline-flex items-center justify-center transition-colors cursor-pointer"
                                    title="Menu Opsi Form SE">
                                    <i class="fa-solid fa-ellipsis-vertical text-xs"></i>
                                </button>
                                <div id="beranda-menu-form-${escapeHtml(f.id)}" data-beranda-post-menu
                                    class="hidden absolute right-0 top-full mt-1 w-44 rounded-xl bg-white border border-gray-200 shadow-xl py-1 z-40">
                                    <button type="button" onclick="if(typeof closeAllBerandaPostMenus==='function') closeAllBerandaPostMenus(); if(typeof toggleBerandaPin==='function') toggleBerandaPin('form::${idSafe}')"
                                        class="w-full px-3 py-2 text-left text-[11px] font-semibold ${isPinned ? 'text-amber-600' : 'text-gray-700'} hover:bg-gray-50 flex items-center gap-2 transition-colors cursor-pointer">
                                        <i class="fa-solid fa-thumbtack text-[10px] w-3.5 text-center ${isPinned ? 'text-amber-500' : 'text-gray-400'}"></i>
                                        <span>${isPinned ? 'Lepas Sematan' : 'Sematkan ke Atas'}</span>
                                    </button>
                                    <button type="button" onclick="if(typeof closeAllBerandaPostMenus==='function') closeAllBerandaPostMenus(); openFormSeBuilderModal('${idSafe}')"
                                        class="w-full px-3 py-2 text-left text-[11px] font-semibold text-gray-700 hover:bg-gray-50 flex items-center gap-2 transition-colors cursor-pointer">
                                        <i class="fa-solid fa-pen-to-square text-[10px] w-3.5 text-center text-teal-600"></i>
                                        <span>Edit Form SE</span>
                                    </button>
                                    <button type="button" onclick="if(typeof closeAllBerandaPostMenus==='function') closeAllBerandaPostMenus(); toggleFormSeOpenStatus('${idSafe}')"
                                        class="w-full px-3 py-2 text-left text-[11px] font-semibold text-gray-700 hover:bg-gray-50 flex items-center gap-2 transition-colors cursor-pointer">
                                        <i class="fa-solid fa-lock text-[10px] w-3.5 text-center text-amber-500"></i>
                                        <span>Tutup / Nonaktifkan</span>
                                    </button>
                                    <div class="my-1 border-t border-gray-100"></div>
                                    <button type="button" onclick="if(typeof closeAllBerandaPostMenus==='function') closeAllBerandaPostMenus(); confirmDeleteFormSe('${idSafe}')"
                                        class="w-full px-3 py-2 text-left text-[11px] font-semibold text-red-600 hover:bg-red-50 flex items-center gap-2 transition-colors cursor-pointer">
                                        <i class="fa-solid fa-trash-can text-[10px] w-3.5 text-center"></i>
                                        <span>Hapus Form SE</span>
                                    </button>
                                </div>
                            </div>
                        ` : ''}
                    </div>

                    <h4 class="text-[11px] sm:text-[11.5px] font-bold text-gray-900 leading-snug tracking-tight mt-1.5">${escapeHtml(f.judul)}</h4>
                    ${f.deskripsi ? `<p class="text-[10px] sm:text-[10.5px] text-gray-700 mt-0.5 leading-relaxed whitespace-pre-line break-words">${escapeHtml(f.deskripsi)}</p>` : ''}
                    ${buildFormSeBannerPhotoHtml(f, false)}

                    <div class="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                        <div id="beranda-form-se-stats-${escapeHtml(f.id)}" class="flex flex-wrap items-center gap-2.5 text-[10px] text-gray-500">
                            ${buildBerandaFormSeStatsInnerHtml(f)}
                        </div>
                        <button type="button" onclick="openFormSeById('${idSafe}')"
                            class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-[10.5px] font-semibold shadow-2xs transition-colors cursor-pointer">
                            <span id="beranda-form-se-cta-${escapeHtml(f.id)}">${ctaLabel}</span>
                            <i class="fa-solid fa-arrow-right text-[9.5px]"></i>
                        </button>
                    </div>
                </div>
            </div>
        </article>
    `;
}
window.buildBerandaFormSePostCardHtml = buildBerandaFormSePostCardHtml;

function renderBerandaFormSeCards() {
    // Sembunyikan container terpisah lama; Form SE kini digabung ke feed kronologis Beranda (renderInformasiSection)
    const oldHost = document.getElementById('beranda-form-se-host');
    if (oldHost) {
        oldHost.innerHTML = '';
        oldHost.classList.add('hidden');
    }
    if (!window._pantauInsideRenderInfoFeed && typeof renderInformasiSection === 'function') {
        renderInformasiSection();
    }
}
window.renderBerandaFormSeCards = renderBerandaFormSeCards;

/* =====================================================================
 * RENDER HALAMAN UTAMA MENU FORM SE (DAFTAR & DETAIL ALA GOOGLE FORM)
 * ===================================================================== */

function renderFormSeSection() {
    ensureFormSeDom();
    ensureFormSeLoaded();
    const host = document.getElementById('form-se-content-host');
    if (!host) return;

    const isAdmin = isFormSeAdmin();
    const actor = getFormSeLoginActor();

    // Sinkron hemat saat pertama membuka menu Form SE (skip bila WebSocket Realtime sehat & baru sync)
    if (!_formSePullInFlight && !_formSeCloudTableMissing) {
        pullFormSeDeltaFromSupabase({ respectRealtimeCooldown: true }).catch(() => { });
    }

    if (formSeActiveId) {
        const activeForm = formSeState.find(f => f.id === formSeActiveId);
        if (activeForm) {
            renderFormSeDetailView(host, activeForm, isAdmin, actor);
            return;
        }
        formSeActiveId = null;
    }

    // Non-Admin tidak punya menu daftar Form SE (hanya membuka form pengisian langsung dari Beranda)
    if (!isAdmin) {
        if (typeof navigateTo === 'function') {
            navigateTo('informasi', null, { skipHistory: true });
        }
        return;
    }

    renderFormSeListView(host, isAdmin, actor);
}
window.renderFormSeSection = renderFormSeSection;

function buildFormSeListCardsHtml(isAdmin, actor) {
    const q = String(formSeListSearch || '').trim().toLowerCase();
    const filtered = formSeState.filter(f => {
        if (!isAdmin && f.status !== 'open') return false;
        if (!isAdmin && typeof isFormSeVisibleToActor === 'function' && !isFormSeVisibleToActor(f, actor)) return false;
        if (isAdmin && formSeListStatusFilter !== 'all' && f.status !== formSeListStatusFilter) return false;
        if (!q) return true;
        const formType = normalizeFormSeType(f.form_type);
        const typeMeta = getFormSeTypeMeta(formType);
        if (`${f.judul} ${f.nama_barang} ${f.kategori} ${typeMeta.label} ${f.deskripsi}`.toLowerCase().includes(q)) return true;
        if (formType === 'pengisian' || formType === 'soal') {
            return getFormSeResponsesForForm(f.id).some(r =>
                `${r.respondent_nama} ${r.respondent_nrp}`.toLowerCase().includes(q)
            );
        }
        const stats = getFormSeStats(f.id);
        const isActorInList = isAdmin || stats.items.some(it =>
            isFormSeSamePerson(it.recipient_nrp, it.recipient_nama, actor.nrp, actor.nama)
        );
        if (!isActorInList) return false;
        return stats.items.some(it =>
            `${it.recipient_nama} ${it.recipient_nrp} ${it.item_note}`.toLowerCase().includes(q)
        );
    });

    return filtered.length ? filtered.map(f => {
        const formType = normalizeFormSeType(f.form_type);
        const typeMeta = getFormSeTypeMeta(formType);
        const idSafe = escapeJsString(f.id);
        const isClosed = f.status === 'closed';

        let cardBodyMetaHtml = '';
        let badgeExtraHtml = '';

        if (formType === 'pengisian') {
            const respStats = getFormSeResponseStats(f.id, f);
            const qCount = (f.schema_json || []).length;
            const aud = (typeof getFormSeAudienceSummary === 'function') ? getFormSeAudienceSummary(f) : null;
            if (aud) {
                badgeExtraHtml = `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-semibold bg-gray-100 text-gray-600" title="${escapeHtml(aud.fullLabel)}"><i class="fa-solid fa-users text-[8px] text-gray-400"></i><span>${escapeHtml(aud.shortLabel)}</span></span>`;
            }
            cardBodyMetaHtml = `
                <div class="mt-auto pt-1 flex items-center justify-between text-[10px] text-gray-500">
                    <span>Jawaban masuk: <strong class="font-mono text-sky-700">${respStats.total}</strong> orang</span>
                    <span class="font-mono font-semibold text-gray-600">${qCount} Pertanyaan</span>
                </div>
            `;
        } else if (formType === 'soal') {
            const respStats = getFormSeResponseStats(f.id, f);
            const qCount = (f.schema_json || []).length;
            const aud = (typeof getFormSeAudienceSummary === 'function') ? getFormSeAudienceSummary(f) : null;
            if (aud) {
                badgeExtraHtml = `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-semibold bg-gray-100 text-gray-600" title="${escapeHtml(aud.fullLabel)}"><i class="fa-solid fa-users text-[8px] text-gray-400"></i><span>${escapeHtml(aud.shortLabel)}</span></span>`;
            }
            cardBodyMetaHtml = `
                <div class="mt-auto pt-1 flex flex-wrap items-center justify-between gap-2 text-[10px] text-gray-500">
                    <span>Peserta: <strong class="font-mono text-indigo-700">${respStats.total}</strong> · Lulus: <strong class="font-mono text-emerald-700">${respStats.passedCount}</strong></span>
                    <span class="font-mono font-bold text-gray-700">Rata-rata ${respStats.avgPct} · ${qCount} Soal</span>
                </div>
            `;
        } else {
            const stats = getFormSeStats(f.id);
            const isActorInList = isAdmin || stats.items.some(it =>
                isFormSeSamePerson(it.recipient_nrp, it.recipient_nama, actor.nrp, actor.nama)
            );
            const myPending = !isAdmin && stats.items.some(it =>
                it.status === 'belum' && isFormSeSamePerson(it.recipient_nrp, it.recipient_nama, actor.nrp, actor.nama)
            );
            if (myPending) {
                badgeExtraHtml = `<span class="px-2 py-0.5 rounded-full text-[9px] font-bold bg-amber-100 text-amber-800 border border-amber-200">Nama Anda Terdaftar</span>`;
            }
            cardBodyMetaHtml = isAdmin ? `
                <div class="mt-auto pt-1 space-y-1.5">
                    <div class="flex items-center justify-between text-[10px] text-gray-500">
                        <span>Terambil <strong class="font-mono text-teal-700">${stats.sudah}</strong> / <strong class="font-mono text-gray-800">${stats.total}</strong></span>
                        <span class="font-mono font-bold text-gray-700">${stats.pct}%</span>
                    </div>
                    <div class="w-full h-1.5 rounded-full bg-gray-100 overflow-hidden">
                        <div class="h-full rounded-full bg-teal-500 transition-all" style="width:${stats.pct}%"></div>
                    </div>
                </div>
            ` : `
                <div class="mt-auto pt-1 text-[10.5px] text-gray-500">
                    ${!isActorInList
                        ? `<span class="text-gray-400">Anda belum dapat pada form ini</span>`
                        : (stats.belum > 0
                            ? `Sisa belum diambil: <strong class="font-mono text-teal-700">${stats.belum}</strong> orang`
                            : `<span class="text-emerald-600 font-semibold">Semua barang pada form ini sudah diambil</span>`)
                    }
                </div>
            `;
        }

        return `
            <div class="form-se-card rounded-2xl border border-gray-200 bg-white overflow-hidden shadow-2xs hover:border-teal-300 transition-all flex flex-col">
                <div class="p-4 flex-1 flex flex-col gap-2.5">
                    <div class="flex items-start justify-between gap-2">
                        <div class="flex flex-wrap items-center gap-1.5">
                            <span class="px-2 py-0.5 rounded-full text-[9px] font-bold uppercase ${isClosed ? 'bg-gray-100 text-gray-600' : 'bg-emerald-50 text-emerald-700 border border-emerald-200/80'}">${isClosed ? 'Ditutup' : 'Aktif'}</span>
                            <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-bold ${typeMeta.badgeCls}">
                                <i class="fa-solid ${typeMeta.icon} text-[8.5px]"></i>
                                <span>${escapeHtml(typeMeta.shortLabel)}</span>
                            </span>
                            ${f.nama_barang ? `<span class="px-2 py-0.5 rounded-full text-[9px] font-semibold bg-gray-100 text-gray-700">${escapeHtml(f.nama_barang)}</span>` : ''}
                            ${isAdmin && f.show_on_beranda ? `<span class="px-2 py-0.5 rounded-full text-[9px] font-medium bg-gray-100 text-gray-600">Tampil di Beranda</span>` : ''}
                            ${badgeExtraHtml}
                        </div>
                        ${isAdmin ? `
                            <button type="button" onclick="openFormSeCardKebabMenu(this, event, '${idSafe}')"
                                title="Menu Opsi Form" aria-label="Menu Opsi Form"
                                class="w-7 h-7 rounded-full hover:bg-gray-100 text-gray-400 hover:text-gray-700 inline-flex items-center justify-center transition-colors cursor-pointer shrink-0">
                                <i class="fa-solid fa-ellipsis-vertical text-xs"></i>
                            </button>
                        ` : ''}
                    </div>
                    <div class="min-w-0 cursor-pointer" onclick="openFormSeById('${idSafe}')">
                        <h3 class="text-[14px] font-extrabold text-gray-900 leading-snug">${escapeHtml(f.judul)}</h3>
                        ${f.deskripsi ? `<p class="text-[11px] text-gray-500 mt-1 line-clamp-2">${escapeHtml(f.deskripsi)}</p>` : ''}
                    </div>
                    ${cardBodyMetaHtml}
                </div>
                <div class="px-4 py-2.5 border-t border-gray-100 bg-gray-50/70 flex items-center justify-between gap-2">
                    <span class="text-[9.5px] text-gray-400 truncate">${escapeHtml(formatFormSeTimestampWita(f.updated_at))}</span>
                    <button type="button" onclick="openFormSeById('${idSafe}')"
                        class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-[11px] font-semibold transition-colors cursor-pointer shrink-0">
                        <span>${isAdmin ? 'Buka & Kelola' : 'Buka Form'}</span>
                        <i class="fa-solid fa-arrow-right text-[10px]"></i>
                    </button>
                </div>
            </div>
        `;
    }).join('') : `
        <div class="col-span-full py-14 px-6 text-center rounded-2xl border border-dashed border-gray-300 bg-white space-y-2.5">
            <div class="w-11 h-11 rounded-2xl bg-teal-50 text-teal-600 flex items-center justify-center mx-auto">
                <i class="fa-solid fa-file-signature text-base"></i>
            </div>
            <p class="text-xs font-bold text-gray-700">${q ? 'Tidak ada Form SE yang cocok dengan pencarian' : 'Belum ada Form SE tersedia'}</p>
            <p class="text-[11px] text-gray-400 max-w-md mx-auto">
                ${isAdmin
                    ? 'Klik tombol "Buat Form SE" untuk memilih jenis form (Form Pengambilan, Form Pengisian, atau Form Soal).'
                    : 'Form yang dibuat Admin akan otomatis tampil di sini dan di Beranda.'}
            </p>
            ${isAdmin && !q ? `
                <button type="button" onclick="openFormSeBuilderModal(null)"
                    class="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold transition-colors cursor-pointer">
                    <i class="fa-solid fa-plus text-[10px]"></i>
                    <span>Buat Form SE Baru</span>
                </button>
            ` : ''}
        </div>
    `;
}

function buildFormSeListStatusTabsHtml() {
    return ['all', 'open', 'closed'].map(st => {
        const lbl = st === 'all' ? 'Semua' : (st === 'open' ? 'Aktif' : 'Ditutup');
        const act = formSeListStatusFilter === st;
        return `<button type="button" onclick="setFormSeListStatusFilter('${st}')" class="px-3 py-1 rounded-lg text-[11px] transition-all cursor-pointer ${act ? 'bg-white text-teal-700 font-bold shadow-2xs' : 'text-gray-600 font-medium hover:text-gray-900'}">${lbl}</button>`;
    }).join('');
}

function renderFormSeListView(host, isAdmin, actor) {
    const cloudWarnHtml = (isAdmin && _formSeCloudTableMissing) ? `
        <div class="rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-[11px] text-amber-800 flex items-start gap-2.5">
            <i class="fa-solid fa-database mt-0.5 text-amber-600 shrink-0"></i>
            <div>
                <p class="font-bold">Tabel Supabase Form SE belum dibuat</p>
                <p class="mt-0.5 text-[10.5px]">Data saat ini tersimpan lokal di browser. Jalankan script <code class="font-mono font-semibold">supabase/setup_form_se.sql</code> pada Supabase SQL Editor agar sinkron real-time ke seluruh perangkat.</p>
            </div>
        </div>
    ` : '';

    const cardsHtml = buildFormSeListCardsHtml(isAdmin, actor);

    host.innerHTML = `
        ${cloudWarnHtml}
        <div class="rounded-2xl border border-gray-200 bg-white overflow-hidden shadow-2xs">
            <div class="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                    <h2 class="text-[15px] font-extrabold text-gray-900">Form SE</h2>
                    <p class="text-[11px] text-gray-500 mt-0.5">
                        ${isAdmin
                            ? 'Kelola form pengambilan barang, daftar penerima, dan pantau status pengambilan secara real-time.'
                            : `Pilih form aktif lalu cari nama atau NRP Anda untuk mengambil barang. Login: ${escapeHtml(actor.nama)}${actor.nrp ? ' (' + escapeHtml(actor.nrp) + ')' : ''}`}
                    </p>
                </div>
                <div class="flex items-center gap-2 shrink-0">
                    <button type="button" onclick="pullFormSeFromSupabase(true, false)" title="Muat ulang data terbaru"
                        class="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 text-xs font-semibold transition-colors cursor-pointer">
                        <i class="fa-solid fa-arrows-rotate text-[11px]"></i>
                        <span class="hidden sm:inline">Sinkron</span>
                    </button>
                    ${isAdmin ? `
                        <button type="button" onclick="openFormSeBuilderModal(null)"
                            class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer">
                            <i class="fa-solid fa-plus text-[11px]"></i>
                            <span>Buat Form SE</span>
                        </button>
                    ` : ''}
                </div>
            </div>
            <div class="px-4 pb-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <div class="relative flex-1">
                    <i class="fa-solid fa-magnifying-glass absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-xs pointer-events-none"></i>
                    <input type="text" id="form-se-list-search" value="${escapeHtml(formSeListSearch)}"
                        oninput="onFormSeListSearchInput(this.value)"
                        autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"
                        placeholder="Cari judul form, nama barang, atau nama/NRP penerima..."
                        class="w-full pl-9 pr-8 py-2 rounded-xl border border-gray-200 text-[15px] sm:text-xs focus:outline-none focus:border-teal-500">
                    <button type="button" id="form-se-list-search-clear" onclick="onFormSeListSearchInput('', true)" class="${formSeListSearch ? '' : 'hidden '}absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 cursor-pointer"><i class="fa-solid fa-xmark text-xs"></i></button>
                </div>
                ${isAdmin ? `
                    <div id="form-se-list-status-tabs" class="inline-flex items-center p-1 rounded-xl bg-gray-100 shrink-0">
                        ${buildFormSeListStatusTabsHtml()}
                    </div>
                ` : ''}
            </div>
        </div>
        <div id="form-se-list-cards-grid" class="grid grid-cols-1 md:grid-cols-2 gap-3 min-h-[50vh] md:min-h-0">${cardsHtml}</div>
    `;
}

function patchFormSeListInPlace() {
    const grid = document.getElementById('form-se-list-cards-grid');
    if (!grid) return false;
    const isAdmin = isFormSeAdmin();
    const actor = getFormSeLoginActor();
    grid.innerHTML = buildFormSeListCardsHtml(isAdmin, actor);
    const clearBtn = document.getElementById('form-se-list-search-clear');
    if (clearBtn) clearBtn.classList.toggle('hidden', !formSeListSearch);
    const tabsHost = document.getElementById('form-se-list-status-tabs');
    if (tabsHost && isAdmin) tabsHost.innerHTML = buildFormSeListStatusTabsHtml();
    return true;
}

function onFormSeListSearchInput(val, syncInputEl = false) {
    formSeListSearch = String(val || '');
    if (syncInputEl) {
        const inp = document.getElementById('form-se-list-search');
        if (inp) inp.value = formSeListSearch;
    }
    if (!patchFormSeListInPlace()) {
        renderFormSeSection();
    }
}
window.onFormSeListSearchInput = onFormSeListSearchInput;

function setFormSeListStatusFilter(st) {
    formSeListStatusFilter = st || 'all';
    if (!patchFormSeListInPlace()) {
        renderFormSeSection();
    }
}
window.setFormSeListStatusFilter = setFormSeListStatusFilter;

const FORM_SE_GARMENT_SIZE_RANK = {
    'XXS': 1, 'XS': 2, 'S': 3, 'M': 4, 'L': 5, 'XL': 6,
    'XXL': 7, '2XL': 7, 'XXXL': 8, '3XL': 8, 'XXXXL': 9, '4XL': 9, '5XL': 10, '6XL': 11
};

function compareFormSeNoteValues(aRaw, bRaw) {
    const a = String(aRaw || '').trim();
    const b = String(bRaw || '').trim();
    const aKey = a.toUpperCase();
    const bKey = b.toUpperCase();
    const aRank = FORM_SE_GARMENT_SIZE_RANK[aKey];
    const bRank = FORM_SE_GARMENT_SIZE_RANK[bKey];
    if (aRank !== undefined && bRank !== undefined && aRank !== bRank) {
        return aRank - bRank;
    }
    return a.localeCompare(b, 'id', { numeric: true, sensitivity: 'base' });
}

function toggleFormSeDetailSort(col) {
    if (!col) return;
    if (formSeDetailSortState.column !== col) {
        formSeDetailSortState = { column: col, direction: 'asc' };
    } else if (formSeDetailSortState.direction === 'asc') {
        formSeDetailSortState = { column: col, direction: 'desc' };
    } else {
        formSeDetailSortState = { column: null, direction: null };
    }
    const activeForm = formSeActiveId ? formSeState.find(f => f.id === formSeActiveId) : null;
    if (!activeForm || !patchFormSeDetailInPlace(activeForm)) {
        renderFormSeSection();
    }
}
window.toggleFormSeDetailSort = toggleFormSeDetailSort;

function getFormSeItemTakenTimestampMs(it) {
    if (!it || it.status !== 'sudah') return 0;
    const raw = it.taken_at || it.updated_at || '';
    const ms = raw ? Date.parse(raw) : 0;
    return Number.isFinite(ms) ? ms : 0;
}

function buildFormSeDetailParts(formObj, isAdmin, actor) {
    const stats = getFormSeStats(formObj.id);
    const idSafe = escapeJsString(formObj.id);
    const isClosed = formObj.status === 'closed';
    const q = String(formSeDetailSearch || '').trim().toLowerCase();

    const todayParts = getFormSeTodayWitaParts();
    _formSeLastDateKey = todayParts.dateKey;
    const rosterIndex = buildFormSeRosterLookupIndex();
    const shiftMap = new Map();
    const getShiftInfo = (it) => {
        if (!shiftMap.has(it.id)) {
            shiftMap.set(it.id, resolveFormSeRosterShiftInfo(it.recipient_nrp, it.recipient_nama, todayParts, rosterIndex));
        }
        return shiftMap.get(it.id);
    };

    // Cek apakah nama akun yang login terdaftar di daftar penerima form ini
    const isActorInList = isAdmin || stats.items.some(it =>
        isFormSeSamePerson(it.recipient_nrp, it.recipient_nama, actor.nrp, actor.nama)
    );

    const isMobileViewport = typeof window !== 'undefined' && window.innerWidth < 768;
    const effectiveAdminStatusFilter = (isAdmin && isMobileViewport && formSeDetailStatusFilter === 'all')
        ? 'belum'
        : formSeDetailStatusFilter;
    const effectiveManpowerStatusFilter = formSeDetailStatusFilter === 'sudah' ? 'sudah' : 'belum';

    const mpCompByNrp = new Map();
    const mpCompByName = new Map();
    const mpListAll = (typeof manpowerState !== 'undefined' && Array.isArray(manpowerState)) ? manpowerState : [];
    mpListAll.forEach(m => {
        const comp = String(m?.perusahaan || m?.company || '').trim();
        if (!comp) return;
        const nk = normalizeFormSeNrpKey(m?.nrp);
        if (nk && !mpCompByNrp.has(nk)) mpCompByNrp.set(nk, comp);
        const nmRaw = typeof stripLegacyTiaSuffix === 'function' ? stripLegacyTiaSuffix(m?.nama) : m?.nama;
        const nmk = normalizeFormSeNameKey(nmRaw);
        if (nmk && !mpCompByName.has(nmk)) mpCompByName.set(nmk, comp);
    });
    const getCompanyText = (it) => {
        const nk = normalizeFormSeNrpKey(it.recipient_nrp);
        if (nk && mpCompByNrp.has(nk)) return mpCompByNrp.get(nk);
        const nmRaw = typeof stripLegacyTiaSuffix === 'function' ? stripLegacyTiaSuffix(it.recipient_nama) : it.recipient_nama;
        const nmk = normalizeFormSeNameKey(nmRaw);
        return (nmk && mpCompByName.get(nmk)) || '';
    };

    let visibleItems = isActorInList ? stats.items.filter(it => {
        if (!isAdmin && it.status !== effectiveManpowerStatusFilter) return false;
        if (isAdmin && effectiveAdminStatusFilter !== 'all' && it.status !== effectiveAdminStatusFilter) return false;
        if (formSeDetailExactSizeFilter && normalizeFormSeSizeLabel(it.item_note) !== formSeDetailExactSizeFilter) return false;
        if (!q) return true;
        const sh = getShiftInfo(it);
        const comp = getCompanyText(it);
        return `${it.recipient_nama} ${it.recipient_nrp} ${it.recipient_jabatan} ${comp} ${it.item_note} ${it.taken_by_name} ${it.taken_by_nrp} ${sh.label} ${sh.searchText}`.toLowerCase().includes(q);
    }) : [];

    // Helper prioritas urutan pengambil (diri sendiri / diambil oleh akun login)
    const getActorTakenRank = (it) => {
        if (isFormSeSamePerson(it.recipient_nrp, it.recipient_nama, actor.nrp, actor.nama)) return 0;
        if (!isAdmin && it.status === 'sudah' && isFormSeSamePerson(it.taken_by_nrp, it.taken_by_name, actor.nrp, actor.nama)) return 1;
        return 2;
    };

    // Di tampilan Admin, terapkan sortir 3-klik jika kolom aktif dipilih; jika default, utamakan yang sudah mengambil & timestamp terbaru di atas
    if (isAdmin && visibleItems.length) {
        if (formSeDetailSortState.column && formSeDetailSortState.direction) {
            const col = formSeDetailSortState.column;
            const dir = formSeDetailSortState.direction === 'desc' ? -1 : 1;
            visibleItems = [...visibleItems].sort((a, b) => {
                let cmp = 0;
                if (col === 'no') {
                    cmp = (a.sort_order - b.sort_order) || a.recipient_nama.localeCompare(b.recipient_nama, 'id');
                } else if (col === 'penerima') {
                    cmp = a.recipient_nama.localeCompare(b.recipient_nama, 'id', { sensitivity: 'base' })
                        || String(a.recipient_nrp || '').localeCompare(String(b.recipient_nrp || ''), 'id', { numeric: true });
                } else if (col === 'shift') {
                    const sa = getShiftInfo(a);
                    const sb = getShiftInfo(b);
                    cmp = (sa.sortRank - sb.sortRank)
                        || sa.label.localeCompare(sb.label, 'id', { sensitivity: 'base' })
                        || a.recipient_nama.localeCompare(b.recipient_nama, 'id', { sensitivity: 'base' });
                } else if (col === 'keterangan') {
                    const na = a.item_note || formObj.nama_barang || '';
                    const nb = b.item_note || formObj.nama_barang || '';
                    cmp = compareFormSeNoteValues(na, nb)
                        || a.recipient_nama.localeCompare(b.recipient_nama, 'id', { sensitivity: 'base' });
                } else if (col === 'status') {
                    const ra = a.status === 'sudah' ? 1 : 0;
                    const rb = b.status === 'sudah' ? 1 : 0;
                    const ta = getFormSeItemTakenTimestampMs(a);
                    const tb = getFormSeItemTakenTimestampMs(b);
                    cmp = (ra - rb) || (ta - tb) || a.recipient_nama.localeCompare(b.recipient_nama, 'id', { sensitivity: 'base' });
                }
                return cmp * dir;
            });
        } else {
            visibleItems = [...visibleItems].sort((a, b) => {
                const aTaken = a.status === 'sudah' ? 0 : 1;
                const bTaken = b.status === 'sudah' ? 0 : 1;
                if (aTaken !== bTaken) return aTaken - bTaken;
                if (aTaken === 0) {
                    const aRank = getActorTakenRank(a);
                    const bRank = getActorTakenRank(b);
                    if (aRank !== bRank) return aRank - bRank;
                    const timeDiff = getFormSeItemTakenTimestampMs(b) - getFormSeItemTakenTimestampMs(a);
                    if (timeDiff !== 0) return timeDiff;
                }
                return (a.sort_order - b.sort_order) || a.recipient_nama.localeCompare(b.recipient_nama, 'id');
            });
        }
    }

    // Di tampilan Manpower:
    // - Tab Sudah: prioritas pertama nama pengambil / milik akun login paling atas, kedua timestamp pengambilan terbaru paling atas
    // - Tab Belum: Nama akun login paling atas, diikuti urutan normal
    if (!isAdmin && visibleItems.length) {
        visibleItems = [...visibleItems].sort((a, b) => {
            const aRank = getActorTakenRank(a);
            const bRank = getActorTakenRank(b);
            if (aRank !== bRank) return aRank - bRank;
            if (effectiveManpowerStatusFilter === 'sudah') {
                const timeDiff = getFormSeItemTakenTimestampMs(b) - getFormSeItemTakenTimestampMs(a);
                if (timeDiff !== 0) return timeDiff;
            }
            return (a.sort_order - b.sort_order) || a.recipient_nama.localeCompare(b.recipient_nama, 'id');
        });
    }

    const myPendingItem = !isAdmin
        ? stats.items.find(it => it.status === 'belum' && isFormSeSamePerson(it.recipient_nrp, it.recipient_nama, actor.nrp, actor.nama))
        : null;

    const adminStatsHtml = isAdmin ? `
        <div class="grid grid-cols-3 gap-2.5">
            <div class="rounded-2xl border border-gray-200 bg-white p-3.5 shadow-2xs">
                <p class="text-[10px] font-bold uppercase tracking-wide text-gray-400">Total Penerima</p>
                <p class="text-[28px] leading-tight font-extrabold font-mono text-gray-900 mt-1">${stats.total}</p>
            </div>
            <div class="rounded-2xl border border-amber-200/80 bg-amber-50/40 p-3.5 shadow-2xs">
                <p class="text-[10px] font-bold uppercase tracking-wide text-amber-700">Belum Diambil</p>
                <p class="text-[28px] leading-tight font-extrabold font-mono text-amber-700 mt-1">${stats.belum}</p>
            </div>
            <div class="rounded-2xl border border-emerald-200/80 bg-emerald-50/40 p-3.5 shadow-2xs">
                <p class="text-[10px] font-bold uppercase tracking-wide text-emerald-700">Sudah Diambil</p>
                <p class="text-[28px] leading-tight font-extrabold font-mono text-emerald-700 mt-1">${stats.sudah} <span class="text-[15px] font-semibold">(${stats.pct}%)</span></p>
            </div>
        </div>
    ` : '';

    const myPendingBtnHtml = (!isAdmin && myPendingItem) ? `
        <button type="button" onclick="onFormSeDetailSearchInput('${escapeJsString(actor.nrp || actor.nama)}', true)"
            class="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-teal-50 hover:bg-teal-100 border border-teal-200 text-teal-700 text-xs font-semibold shrink-0 cursor-pointer">
            <i class="fa-solid fa-user text-[10px]"></i>
            <span>Cari Nama Saya</span>
        </button>
    ` : '';

    const statusTabsHtml = isAdmin ? `
        <div class="fse-status-tab-bar grid grid-cols-2 md:hidden items-center p-1 rounded-xl bg-gray-100 shrink-0">
            ${['belum', 'sudah'].map(st => {
                const lbl = st === 'belum' ? `Belum (${stats.belum})` : `Sudah (${stats.sudah})`;
                const act = effectiveAdminStatusFilter === st;
                return `<button type="button" onclick="setFormSeDetailStatusFilter('${st}')" class="px-2.5 py-1.5 rounded-lg text-[11px] text-center transition-all cursor-pointer ${act ? 'bg-white text-teal-700 font-bold shadow-2xs' : 'text-gray-600 font-medium hover:text-gray-900'}">${lbl}</button>`;
            }).join('')}
        </div>
        <div class="fse-status-tab-bar hidden md:inline-flex items-center p-1 rounded-xl bg-gray-100 shrink-0">
            ${['all', 'belum', 'sudah'].map(st => {
                const lbl = st === 'all' ? `Semua (${stats.total})` : (st === 'belum' ? `Belum (${stats.belum})` : `Sudah (${stats.sudah})`);
                const act = formSeDetailStatusFilter === st;
                return `<button type="button" onclick="setFormSeDetailStatusFilter('${st}')" class="px-2.5 py-1 rounded-lg text-[10.5px] transition-all cursor-pointer ${act ? 'bg-white text-teal-700 font-bold shadow-2xs' : 'text-gray-600 font-medium hover:text-gray-900'}">${lbl}</button>`;
            }).join('')}
        </div>
    ` : `
        <div class="fse-status-tab-bar grid grid-cols-2 sm:inline-flex items-center p-1 rounded-xl bg-gray-100 shrink-0">
            ${['belum', 'sudah'].map(st => {
                const lbl = st === 'belum' ? `Belum (${stats.belum})` : `Sudah (${stats.sudah})`;
                const act = effectiveManpowerStatusFilter === st;
                return `<button type="button" onclick="setFormSeDetailStatusFilter('${st}')" class="px-2.5 py-1.5 rounded-lg text-[11px] text-center transition-all cursor-pointer ${act ? 'bg-white text-teal-700 font-bold shadow-2xs' : 'text-gray-600 font-medium hover:text-gray-900'}">${lbl}</button>`;
            }).join('')}
        </div>
    `;

    let listBodyHtml = '';
    if (!isAdmin && !isActorInList) {
        listBodyHtml = `
            <div class="py-12 px-5 text-center space-y-2">
                <div class="w-11 h-11 rounded-full bg-amber-50 text-amber-600 border border-amber-200/80 flex items-center justify-center mx-auto">
                    <i class="fa-solid fa-circle-info text-base"></i>
                </div>
                <p class="text-xs font-bold text-gray-900">Anda belum dapat pada form ini</p>
                <p class="text-[11px] text-gray-500 max-w-md mx-auto">
                    Nama Anda (<strong class="text-gray-700">${escapeHtml(actor.nama)}</strong>${actor.nrp ? ` · <span class="font-mono">${escapeHtml(actor.nrp)}</span>` : ''}) belum terdaftar pada daftar penerima form ini.
                </p>
            </div>
        `;
    } else if (!visibleItems.length) {
        const emptyTitle = !isAdmin
            ? (effectiveManpowerStatusFilter === 'sudah'
                ? (q ? `Nama atau NRP "${formSeDetailSearch}" tidak ditemukan pada daftar sudah diambil` : 'Belum ada data barang yang sudah diambil')
                : (stats.belum === 0
                    ? 'Semua barang pada form ini sudah diambil'
                    : (q ? `Nama atau NRP "${formSeDetailSearch}" tidak ditemukan pada daftar belum diambil` : 'Tidak ada daftar barang yang tersisa')))
            : (q
                ? `Tidak ada data yang cocok untuk "${formSeDetailSearch}"`
                : (effectiveAdminStatusFilter === 'sudah'
                    ? 'Belum ada penerima yang sudah mengambil'
                    : (effectiveAdminStatusFilter === 'belum' && stats.total > 0
                        ? 'Semua penerima pada form ini sudah mengambil'
                        : 'Belum ada daftar nama penerima pada form ini')));
        listBodyHtml = `
            <div class="py-12 px-5 text-center space-y-2">
                <div class="w-10 h-10 rounded-full bg-gray-100 text-gray-400 flex items-center justify-center mx-auto">
                    <i class="fa-solid ${stats.belum === 0 && !isAdmin ? 'fa-circle-check text-emerald-500' : 'fa-magnifying-glass'}"></i>
                </div>
                <p class="text-xs font-bold text-gray-700">${escapeHtml(emptyTitle)}</p>
                ${!isAdmin && q ? `<p class="text-[10.5px] text-gray-400">Pastikan penulisan nama/NRP benar, atau barang Anda kemungkinan sudah tercatat diambil.</p>` : ''}
                ${isAdmin && stats.total === 0 ? `<button type="button" onclick="openFormSeBuilderModal('${idSafe}')" class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer">+ Tambah Daftar Nama</button>` : ''}
            </div>
        `;
    } else if (isAdmin) {
        const getSortIconCls = (col) => {
            if (formSeDetailSortState.column === col && formSeDetailSortState.direction === 'asc') return 'fa-sort-up text-teal-600';
            if (formSeDetailSortState.column === col && formSeDetailSortState.direction === 'desc') return 'fa-sort-down text-teal-600';
            return 'fa-sort text-gray-300';
        };
        const adminMobileCardsHtml = `
            <div class="md:hidden divide-y divide-gray-100">
                ${visibleItems.map((it) => {
                    const itemIdSafe = escapeJsString(it.id);
                    const isTaken = it.status === 'sudah';
                    const shiftInfo = getShiftInfo(it);
                    const evUrl = String(it.evidence_url || it.evidence_drive_url || '').trim();
                    const noteText = it.item_note || formObj.nama_barang || '';
                    const takenDetailHtml = isTaken
                        ? `
                            <div class="mt-1.5 flex flex-wrap items-center gap-1.5">
                                <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9.5px] font-bold ${it.is_taken_by_other && it.taken_by_name ? 'bg-sky-50 text-sky-700 border border-sky-200' : 'bg-emerald-50 text-emerald-700 border border-emerald-200'}">
                                    <i class="fa-solid ${it.is_taken_by_other && it.taken_by_name ? 'fa-user-check' : 'fa-check'} text-[8.5px]"></i>
                                    <span>${it.is_taken_by_other && it.taken_by_name ? 'Diambil ' + escapeHtml(it.taken_by_name) : 'Sudah Diambil'}</span>
                                </span>
                                ${it.taken_at ? `<span class="text-[9.5px] text-gray-400 font-mono">${escapeHtml(formatFormSeTimestampWita(it.taken_at))}</span>` : ''}
                            </div>
                        `
                        : '';
                    return `
                        <div class="px-4 py-3 flex items-center justify-between gap-3 hover:bg-gray-50/70 transition-colors">
                            <div class="min-w-0 flex-1">
                                <div class="flex flex-wrap items-center gap-1.5">
                                    ${isTaken
                                        ? `<button type="button" onclick="openFormSeTakenDetailModal('${itemIdSafe}')" title="Klik untuk lihat detail &amp; eviden foto" class="text-[13px] font-bold text-gray-900 hover:text-teal-600 hover:underline truncate text-left cursor-pointer">${escapeHtml(it.recipient_nama)}</button>`
                                        : `<p class="text-[13px] font-bold text-gray-900 truncate">${escapeHtml(it.recipient_nama)}</p>`
                                    }
                                    ${!shiftInfo.isEmpty ? `<span title="${escapeHtml(shiftInfo.tooltip)}" class="text-[10.5px] font-bold ${shiftInfo.badgeClass}">• ${escapeHtml(shiftInfo.label)}</span>` : ''}
                                </div>
                                <p class="text-[10.5px] text-gray-500 font-mono mt-0.5 truncate">
                                    ${escapeHtml(it.recipient_nrp || '-')}${it.recipient_jabatan ? ' • ' + escapeHtml(it.recipient_jabatan) : ''}
                                </p>
                                ${noteText ? `<p class="text-[11px] text-teal-700 font-medium mt-0.5">${escapeHtml(noteText)}</p>` : ''}
                                ${takenDetailHtml}
                            </div>
                            <div class="inline-flex items-center gap-1.5 shrink-0">
                                ${!isTaken ? `
                                    <button type="button" onclick="openFormSeTakeModal('${itemIdSafe}')"
                                        class="px-3.5 py-2 rounded-xl text-xs font-bold bg-teal-600 hover:bg-teal-700 active:scale-[0.98] text-white shadow-2xs transition-all cursor-pointer">
                                        Ambil
                                    </button>
                                    <button type="button" onclick="openFormSeItemKebabMenu(this, event, '${itemIdSafe}')" title="Opsi Lainnya" aria-label="Opsi Lainnya"
                                        class="w-8 h-8 rounded-full hover:bg-gray-100 text-gray-400 hover:text-gray-700 inline-flex items-center justify-center transition-colors cursor-pointer">
                                        <i class="fa-solid fa-ellipsis-vertical text-xs"></i>
                                    </button>
                                ` : `
                                    <button type="button" onclick="${evUrl ? `openFormSeEvidenceLightbox('${itemIdSafe}')` : `openFormSeTakenDetailModal('${itemIdSafe}')`}" title="Lihat Eviden Foto"
                                        class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-teal-200 bg-teal-50 hover:bg-teal-100 text-teal-700 text-[11px] font-semibold transition-colors cursor-pointer">
                                        <i class="fa-solid fa-image text-[10px]"></i>
                                        <span>Eviden</span>
                                    </button>
                                `}
                            </div>
                        </div>
                    `;
                }).join('')}
            </div>
        `;
        listBodyHtml = `
            ${adminMobileCardsHtml}
            <div class="hidden md:block overflow-x-auto">
                <table class="w-full text-left border-collapse">
                    <thead>
                        <tr class="bg-gray-50 border-b border-gray-200 text-[10px] font-bold uppercase tracking-wide text-gray-500">
                            <th onclick="toggleFormSeDetailSort('no')" class="py-2.5 px-3 w-12 text-center cursor-pointer select-none hover:bg-gray-100/80 transition-colors whitespace-nowrap">
                                <span class="inline-flex items-center justify-center gap-1"><span>No</span><i class="fa-solid ${getSortIconCls('no')} text-[9px]"></i></span>
                            </th>
                            <th onclick="toggleFormSeDetailSort('penerima')" class="py-2.5 px-3 cursor-pointer select-none hover:bg-gray-100/80 transition-colors whitespace-nowrap">
                                <span class="inline-flex items-center gap-1.5"><span>Penerima</span><i class="fa-solid ${getSortIconCls('penerima')} text-[9px]"></i></span>
                            </th>
                            <th onclick="toggleFormSeDetailSort('shift')" class="py-2.5 px-3 cursor-pointer select-none hover:bg-gray-100/80 transition-colors whitespace-nowrap">
                                <span class="inline-flex items-center gap-1.5"><span>Shift <span class="font-medium normal-case text-[9px] text-gray-400">(${escapeHtml(todayParts.shortLabel)})</span></span><i class="fa-solid ${getSortIconCls('shift')} text-[9px]"></i></span>
                            </th>
                            <th onclick="toggleFormSeDetailSort('keterangan')" class="py-2.5 px-3 cursor-pointer select-none hover:bg-gray-100/80 transition-colors whitespace-nowrap">
                                <span class="inline-flex items-center gap-1.5"><span>Keterangan</span><i class="fa-solid ${getSortIconCls('keterangan')} text-[9px]"></i></span>
                            </th>
                            <th onclick="toggleFormSeDetailSort('status')" class="py-2.5 px-3 cursor-pointer select-none hover:bg-gray-100/80 transition-colors whitespace-nowrap">
                                <span class="inline-flex items-center gap-1.5"><span>Status &amp; Waktu Ambil</span><i class="fa-solid ${getSortIconCls('status')} text-[9px]"></i></span>
                            </th>
                            <th class="py-2.5 px-3 text-right">Aksi</th>
                        </tr>
                    </thead>
                    <tbody class="divide-y divide-gray-100 text-xs">
                        ${visibleItems.map((it, idx) => {
                            const itemIdSafe = escapeJsString(it.id);
                            const isTaken = it.status === 'sudah';
                            const shiftInfo = getShiftInfo(it);
                            const shiftCellHtml = shiftInfo.isEmpty
                                ? `<span class="text-[11px] text-gray-400" title="${escapeHtml(shiftInfo.tooltip)}">-</span>`
                                : `<span title="${escapeHtml(shiftInfo.tooltip)}" class="text-[11px] font-bold ${shiftInfo.badgeClass}">${escapeHtml(shiftInfo.label)}</span>`;
                            const evUrl = String(it.evidence_url || it.evidence_drive_url || '').trim();
                            const evBtnHtml = isTaken && evUrl
                                ? `<button type="button" onclick="openFormSeEvidenceLightbox('${itemIdSafe}')" class="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-lg bg-teal-50 hover:bg-teal-100 border border-teal-200 text-teal-700 text-[10px] font-semibold transition-colors cursor-pointer"><i class="fa-solid fa-image text-[9.5px]"></i><span>Lihat Eviden</span></button>`
                                : '';
                            let statusBadgeHtml = '';
                            if (!isTaken) {
                                statusBadgeHtml = `<span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">Belum Diambil</span>`;
                            } else if (it.is_taken_by_other && it.taken_by_name) {
                                statusBadgeHtml = `
                                    <div class="space-y-0.5">
                                        <span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-sky-50 text-sky-700 border border-sky-200">
                                            <i class="fa-solid fa-user-check text-[9px]"></i>
                                            <span>Sudah diambil oleh ${escapeHtml(it.taken_by_name)}</span>
                                        </span>
                                        <p class="text-[10px] text-gray-400 font-mono pl-1">${escapeHtml(formatFormSeTimestampWita(it.taken_at))}${it.taken_by_nrp ? ' • NRP ' + escapeHtml(it.taken_by_nrp) : ''}</p>
                                    </div>
                                `;
                            } else {
                                statusBadgeHtml = `
                                    <div class="space-y-0.5">
                                        <span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                            <i class="fa-solid fa-check text-[9px]"></i>
                                            <span>Sudah Diambil</span>
                                        </span>
                                        <p class="text-[10px] text-gray-400 font-mono pl-1">${escapeHtml(formatFormSeTimestampWita(it.taken_at))}</p>
                                    </div>
                                `;
                            }

                            return `
                                <tr class="hover:bg-gray-50/70 transition-colors">
                                    <td class="py-2.5 px-3 text-center font-mono text-[10.5px] text-gray-400">${idx + 1}</td>
                                    <td class="py-2.5 px-3">
                                        ${isTaken
                                            ? `<button type="button" onclick="openFormSeTakenDetailModal('${itemIdSafe}')" title="Klik untuk lihat detail &amp; eviden foto" class="font-bold text-gray-900 hover:text-teal-600 hover:underline text-[12px] text-left cursor-pointer">${escapeHtml(it.recipient_nama)}</button>`
                                            : `<p class="font-bold text-gray-900 text-[12px]">${escapeHtml(it.recipient_nama)}</p>`
                                        }
                                        <p class="text-[10px] text-gray-500 font-mono">${escapeHtml(it.recipient_nrp || '-')}${it.recipient_jabatan ? ' • ' + escapeHtml(it.recipient_jabatan) : ''}</p>
                                    </td>
                                    <td class="py-2.5 px-3 whitespace-nowrap">${shiftCellHtml}</td>
                                    <td class="py-2.5 px-3 text-[11px] text-gray-600">${escapeHtml(it.item_note || formObj.nama_barang || '-')}</td>
                                    <td class="py-2.5 px-3">${statusBadgeHtml}</td>
                                    <td class="py-2.5 px-3 text-right whitespace-nowrap">
                                        <div class="inline-flex items-center gap-1.5">
                                            ${!isTaken ? `
                                                <button type="button" onclick="openFormSeTakeModal('${itemIdSafe}')"
                                                    class="px-2.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-[10.5px] font-semibold transition-colors cursor-pointer">
                                                    Ambil
                                                </button>
                                                <button type="button" onclick="openFormSeItemKebabMenu(this, event, '${itemIdSafe}')" title="Opsi Lainnya" aria-label="Opsi Lainnya"
                                                    class="w-7 h-7 rounded-full hover:bg-gray-100 text-gray-400 hover:text-gray-700 inline-flex items-center justify-center transition-colors cursor-pointer">
                                                    <i class="fa-solid fa-ellipsis-vertical text-xs"></i>
                                                </button>
                                            ` : `
                                                <button type="button" onclick="${evUrl ? `openFormSeEvidenceLightbox('${itemIdSafe}')` : `openFormSeTakenDetailModal('${itemIdSafe}')`}" title="Lihat Eviden Foto"
                                                    class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-teal-200 bg-teal-50 hover:bg-teal-100 text-teal-700 text-[10.5px] font-semibold transition-colors cursor-pointer">
                                                    <i class="fa-solid fa-image text-[10px]"></i>
                                                    <span>Eviden</span>
                                                </button>
                                            `}
                                        </div>
                                    </td>
                                </tr>
                            `;
                        }).join('')}
                    </tbody>
                </table>
            </div>
        `;
    } else {
        // Tampilan Manpower: mendukung tab Belum (tombol Ambil) & tab Sudah (status pengambilan)
        listBodyHtml = `
            <div class="divide-y divide-gray-100">
                ${visibleItems.map((it) => {
                    const itemIdSafe = escapeJsString(it.id);
                    const isMine = isFormSeSamePerson(it.recipient_nrp, it.recipient_nama, actor.nrp, actor.nama);
                    const canViewEviden = canViewFormSeItemEvidence(it, actor);
                    const isTaken = it.status === 'sudah';
                    const shiftInfo = getShiftInfo(it);
                    const evUrl = String(it.evidence_url || it.evidence_drive_url || '').trim();
                    const takenDetailHtml = isTaken
                        ? `
                            <div class="mt-1.5 flex flex-wrap items-center gap-1.5">
                                <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9.5px] font-bold ${it.is_taken_by_other && it.taken_by_name ? 'bg-sky-50 text-sky-700 border border-sky-200' : 'bg-emerald-50 text-emerald-700 border border-emerald-200'}">
                                    <i class="fa-solid ${it.is_taken_by_other && it.taken_by_name ? 'fa-user-check' : 'fa-check'} text-[8.5px]"></i>
                                    <span>${it.is_taken_by_other && it.taken_by_name ? 'Diambil ' + escapeHtml(it.taken_by_name) : 'Sudah Diambil'}</span>
                                </span>
                                ${it.taken_at ? `<span class="text-[9.5px] text-gray-400 font-mono">${escapeHtml(formatFormSeTimestampWita(it.taken_at))}</span>` : ''}
                            </div>
                        `
                        : '';
                    return `
                        <div class="px-4 py-3 flex items-center justify-between gap-3 ${isMine ? 'bg-teal-50/45' : 'hover:bg-gray-50/70'} transition-colors">
                            <div class="min-w-0 flex-1">
                                <div class="flex flex-wrap items-center gap-1.5">
                                    ${isTaken && canViewEviden
                                        ? `<button type="button" onclick="openFormSeTakenDetailModal('${itemIdSafe}')" title="Klik untuk lihat detail &amp; eviden foto" class="text-[13px] font-bold text-gray-900 hover:text-teal-600 hover:underline truncate text-left cursor-pointer">${escapeHtml(it.recipient_nama)}</button>`
                                        : `<p class="text-[13px] font-bold text-gray-900 truncate">${escapeHtml(it.recipient_nama)}</p>`
                                    }
                                    ${isMine ? `<span class="px-2 py-0.5 rounded-full text-[9px] font-bold bg-teal-600 text-white">Nama Anda</span>` : ''}
                                    ${!shiftInfo.isEmpty ? `<span title="${escapeHtml(shiftInfo.tooltip)}" class="text-[10.5px] font-bold ${shiftInfo.badgeClass}">• ${escapeHtml(shiftInfo.label)}</span>` : ''}
                                </div>
                                <p class="text-[10.5px] text-gray-500 font-mono mt-0.5">
                                    ${escapeHtml(it.recipient_nrp || '-')}${it.recipient_jabatan ? ' • ' + escapeHtml(it.recipient_jabatan) : ''}
                                </p>
                                ${it.item_note ? `<p class="text-[11px] text-teal-700 font-medium mt-0.5">${escapeHtml(it.item_note)}</p>` : ''}
                                ${takenDetailHtml}
                            </div>
                            ${!isTaken ? `
                                <button type="button" ${isClosed ? 'disabled' : `onclick="openFormSeTakeModal('${itemIdSafe}')"`}
                                    class="px-4 py-2 rounded-xl text-xs font-bold shrink-0 transition-all ${isClosed ? 'bg-gray-200 text-gray-400 cursor-not-allowed' : 'bg-teal-600 hover:bg-teal-700 active:scale-[0.98] text-white shadow-2xs cursor-pointer'}">
                                    Ambil
                                </button>
                            ` : (canViewEviden ? `
                                <button type="button" onclick="${evUrl ? `openFormSeEvidenceLightbox('${itemIdSafe}')` : `openFormSeTakenDetailModal('${itemIdSafe}')`}" title="Lihat Eviden Foto"
                                    class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-teal-200 bg-teal-50 hover:bg-teal-100 text-teal-700 text-[11px] font-semibold shrink-0 transition-colors cursor-pointer">
                                    <i class="fa-solid fa-image text-[10px]"></i>
                                    <span>Eviden</span>
                                </button>
                            ` : '')}
                        </div>
                    `;
                }).join('')}
            </div>
        `;
    }

    return {
        stats,
        isActorInList,
        myPendingItem,
        adminStatsHtml,
        myPendingBtnHtml,
        statusTabsHtml,
        listBodyHtml
    };
}

function openFormSeCardKebabMenu(btn, event, formId) {
    if (typeof togglePantauKebabMenu !== 'function') return;
    const f = formSeState.find(x => x.id === String(formId));
    const isClosed = f && f.status === 'closed';
    togglePantauKebabMenu(btn, event, [
        {
            label: 'Edit Form',
            icon: 'fa-pen-to-square',
            onClick: () => openFormSeBuilderModal(formId)
        },
        {
            label: isClosed ? 'Buka Form' : 'Tutup Form',
            icon: isClosed ? 'fa-lock-open' : 'fa-lock',
            iconColor: '#F59E0B',
            onClick: () => toggleFormSeOpenStatus(formId)
        },
        {
            dividerBefore: true,
            danger: true,
            label: 'Hapus Form',
            icon: 'fa-trash-can',
            onClick: () => confirmDeleteFormSe(formId)
        }
    ]);
}
window.openFormSeCardKebabMenu = openFormSeCardKebabMenu;

function openFormSeItemKebabMenu(btn, event, itemId) {
    if (typeof togglePantauKebabMenu !== 'function') return;
    togglePantauKebabMenu(btn, event, [
        {
            label: 'Ambil Barang',
            icon: 'fa-hand-holding-box',
            onClick: () => openFormSeTakeModal(itemId)
        },
        {
            dividerBefore: true,
            danger: true,
            label: 'Hapus dari Daftar',
            icon: 'fa-trash-can',
            onClick: () => confirmDeleteFormSeItem(itemId)
        }
    ]);
}
window.openFormSeItemKebabMenu = openFormSeItemKebabMenu;

function closeAllFormSeDetailAdminMenus() {
    if (typeof document === 'undefined') return;
    document.querySelectorAll('[data-form-se-detail-menu]').forEach(el => el.classList.add('hidden'));
}
window.closeAllFormSeDetailAdminMenus = closeAllFormSeDetailAdminMenus;

function toggleFormSeDetailAdminMenu(menuId, event) {
    if (event) event.stopPropagation();
    const menu = document.getElementById(menuId);
    if (!menu) return;
    const willOpen = menu.classList.contains('hidden');
    closeAllFormSeDetailAdminMenus();
    if (willOpen) menu.classList.remove('hidden');
}
window.toggleFormSeDetailAdminMenu = toggleFormSeDetailAdminMenu;

if (typeof document !== 'undefined' && !window._pantauFormSeDetailMenuBound) {
    window._pantauFormSeDetailMenuBound = true;
    document.addEventListener('click', (e) => {
        if (!e.target?.closest?.('[data-form-se-detail-menu-wrap]')) {
            closeAllFormSeDetailAdminMenus();
        }
    });
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') closeAllFormSeDetailAdminMenus();
    });
}

const FORM_SE_DASH_SIZE_ORDER = ['XS', 'S', 'M', 'L', 'XL', 'XXL', '2XL', 'XXXL', '3XL', '4XL', '5XL', '6XL', '7XL'];
const FORM_SE_DASH_COMPANY_PALETTE = ['#0D9488', '#2563EB', '#EC4899', '#F59E0B', '#8B5CF6', '#10B981', '#06B6D4', '#64748B'];
const FORM_SE_DASH_DAYS_SHORT = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
const FORM_SE_DASH_DAYS_FULL = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

function normalizeFormSeSizeLabel(raw) {
    const clean = String(raw || '').trim().replace(/\s+/g, ' ');
    if (!clean) return 'Tanpa Ukuran';
    if (/^(xs|s|m|l|xl|xxl|xxxl|xxxxl|[2-7]xl|jumbo|all\s*size)$/i.test(clean)) {
        return clean.toUpperCase();
    }
    return clean;
}

function compareFormSeSizeOrder(aRaw, bRaw) {
    const a = String(aRaw || '');
    const b = String(bRaw || '');
    if (a === 'Tanpa Ukuran' && b !== 'Tanpa Ukuran') return 1;
    if (b === 'Tanpa Ukuran' && a !== 'Tanpa Ukuran') return -1;

    const aU = a.toUpperCase();
    const bU = b.toUpperCase();
    const idxA = FORM_SE_DASH_SIZE_ORDER.indexOf(aU);
    const idxB = FORM_SE_DASH_SIZE_ORDER.indexOf(bU);
    if (idxA >= 0 && idxB >= 0) return idxA - idxB;
    if (idxA >= 0) return -1;
    if (idxB >= 0) return 1;

    const numA = Number(a);
    const numB = Number(b);
    const aIsNum = /^\d+(\.\d+)?$/.test(a) && Number.isFinite(numA);
    const bIsNum = /^\d+(\.\d+)?$/.test(b) && Number.isFinite(numB);
    if (aIsNum && bIsNum) return numA - numB;
    if (aIsNum) return -1;
    if (bIsNum) return 1;

    return a.localeCompare(b, 'id', { numeric: true, sensitivity: 'base' });
}

function getFormSeSundayWeekBoundsWita(dateIso) {
    const m = String(dateIso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return null;
    const baseMs = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    const baseDate = new Date(baseMs);
    const dayIdx = baseDate.getUTCDay(); // 0=Minggu .. 6=Sabtu
    const sundayMs = baseMs - (dayIdx * 86400000);
    const fmtIso = (ms) => {
        const d = new Date(ms);
        const yy = d.getUTCFullYear();
        const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
        const dd = String(d.getUTCDate()).padStart(2, '0');
        return `${yy}-${mm}-${dd}`;
    };
    const fmtShort = (ms) => {
        const d = new Date(ms);
        return `${String(d.getUTCDate()).padStart(2, '0')} ${FORM_SE_SHORT_MONTHS_ID[d.getUTCMonth()] || ''}`;
    };
    const sundayKey = fmtIso(sundayMs);
    const satMs = sundayMs + (6 * 86400000);
    const satYear = new Date(satMs).getUTCFullYear();
    const dates = [];
    for (let i = 0; i < 7; i++) {
        const ms = sundayMs + (i * 86400000);
        dates.push({
            idx: i,
            shortName: FORM_SE_DASH_DAYS_SHORT[i],
            fullName: FORM_SE_DASH_DAYS_FULL[i],
            dateIso: fmtIso(ms),
            shortDate: fmtShort(ms)
        });
    }
    return {
        weekKey: sundayKey,
        dayIdx,
        label: `${fmtShort(sundayMs)} – ${fmtShort(satMs)} ${satYear}`,
        dates
    };
}

function computeFormSePickupDashboardData(formObj, stats) {
    const items = Array.isArray(stats?.items) ? stats.items : [];
    const total = items.length;
    let sudah = 0;
    let belum = 0;
    let todayTaken = 0;

    const todayParts = getFormSeTodayWitaParts();
    const todayIso = todayParts.dateKey;

    const mpByNrp = new Map();
    const mpByName = new Map();
    const mpList = (typeof manpowerState !== 'undefined' && Array.isArray(manpowerState)) ? manpowerState : [];
    mpList.forEach(m => {
        const comp = String(m?.perusahaan || m?.company || '').trim();
        const jab = String(m?.jabatan || '').trim();
        const rec = { perusahaan: comp, jabatan: jab };
        const nk = normalizeFormSeNrpKey(m?.nrp);
        if (nk && !mpByNrp.has(nk)) mpByNrp.set(nk, rec);
        const nmRaw = typeof stripLegacyTiaSuffix === 'function' ? stripLegacyTiaSuffix(m?.nama) : m?.nama;
        const nmk = normalizeFormSeNameKey(nmRaw);
        if (nmk && !mpByName.has(nmk)) mpByName.set(nmk, rec);
    });

    const rosterByNrp = new Map();
    const rosterByName = new Map();
    const rList = (typeof rosterState !== 'undefined' && Array.isArray(rosterState)) ? rosterState : [];
    rList.forEach(r => {
        const comp = String(r?.perusahaan || r?.company || '').trim();
        const jab = String(r?.jabatan || '').trim();
        const rec = { perusahaan: comp, jabatan: jab };
        const nk = normalizeFormSeNrpKey(r?.nrp);
        if (nk && !rosterByNrp.has(nk)) rosterByNrp.set(nk, rec);
        const nmRaw = typeof stripLegacyTiaSuffix === 'function' ? stripLegacyTiaSuffix(r?.nama) : r?.nama;
        const nmk = normalizeFormSeNameKey(nmRaw);
        if (nmk && !rosterByName.has(nmk)) rosterByName.set(nmk, rec);
    });

    const sizeMap = new Map();
    const companyMap = new Map();
    const jabatanMap = new Map();
    const weekMap = new Map();
    const allDayCounts = [0, 0, 0, 0, 0, 0, 0];

    const currBounds = getFormSeSundayWeekBoundsWita(todayIso);
    if (currBounds) {
        weekMap.set(currBounds.weekKey, {
            weekKey: currBounds.weekKey,
            label: currBounds.label,
            total: 0,
            days: currBounds.dates.map(d => ({ ...d, count: 0 }))
        });
    }

    const ensureCounter = (map, key) => {
        if (!map.has(key)) {
            map.set(key, { label: key, total: 0, sudah: 0, belum: 0, sizeRemMap: new Map() });
        }
        return map.get(key);
    };

    items.forEach(it => {
        const isTaken = it.status === 'sudah';
        if (isTaken) sudah++;
        else belum++;

        const nrpKey = normalizeFormSeNrpKey(it.recipient_nrp);
        const nameRaw = typeof stripLegacyTiaSuffix === 'function' ? stripLegacyTiaSuffix(it.recipient_nama) : it.recipient_nama;
        const nameKey = normalizeFormSeNameKey(nameRaw);
        const mpMatch = (nrpKey && mpByNrp.get(nrpKey)) || (nameKey && mpByName.get(nameKey)) || null;
        const rMatch = (nrpKey && rosterByNrp.get(nrpKey)) || (nameKey && rosterByName.get(nameKey)) || null;

        const sizeLabel = normalizeFormSeSizeLabel(it.item_note);
        const compLabel = (mpMatch?.perusahaan || rMatch?.perusahaan || '').trim() || 'Lainnya';
        const jabLabel = String(it.recipient_jabatan || mpMatch?.jabatan || rMatch?.jabatan || '').trim() || 'Belum Diisi';

        const sEntry = ensureCounter(sizeMap, sizeLabel);
        sEntry.total++;
        if (isTaken) sEntry.sudah++;
        else sEntry.belum++;

        const cEntry = ensureCounter(companyMap, compLabel);
        cEntry.total++;
        if (isTaken) cEntry.sudah++;
        else cEntry.belum++;

        const jEntry = ensureCounter(jabatanMap, jabLabel);
        jEntry.total++;
        if (isTaken) jEntry.sudah++;
        else {
            jEntry.belum++;
            if (sizeLabel !== 'Tanpa Ukuran' || items.some(x => String(x.item_note || '').trim())) {
                jEntry.sizeRemMap.set(sizeLabel, (jEntry.sizeRemMap.get(sizeLabel) || 0) + 1);
            }
        }

        if (isTaken) {
            const rawTs = it.taken_at || it.updated_at || '';
            const witaDate = getFormSeWitaDateIso(rawTs);
            if (witaDate) {
                if (witaDate === todayIso) todayTaken++;
                const b = getFormSeSundayWeekBoundsWita(witaDate);
                if (b) {
                    if (!weekMap.has(b.weekKey)) {
                        weekMap.set(b.weekKey, {
                            weekKey: b.weekKey,
                            label: b.label,
                            total: 0,
                            days: b.dates.map(d => ({ ...d, count: 0 }))
                        });
                    }
                    const wb = weekMap.get(b.weekKey);
                    wb.total++;
                    wb.days[b.dayIdx].count++;
                    allDayCounts[b.dayIdx]++;
                }
            }
        }
    });

    const sizeRows = Array.from(sizeMap.values())
        .map(r => ({
            ...r,
            pct: r.total > 0 ? Math.round((r.sudah / r.total) * 100) : 0
        }))
        .sort((a, b) => compareFormSeSizeOrder(a.label, b.label));

    const companyRows = Array.from(companyMap.values())
        .map(r => ({
            ...r,
            pct: r.total > 0 ? Math.round((r.sudah / r.total) * 100) : 0
        }))
        .sort((a, b) => (b.belum - a.belum) || (b.total - a.total) || a.label.localeCompare(b.label, 'id'))
        .map((r, idx) => ({
            ...r,
            color: FORM_SE_DASH_COMPANY_PALETTE[idx % FORM_SE_DASH_COMPANY_PALETTE.length]
        }));

    const jabatanRows = Array.from(jabatanMap.values())
        .map(r => {
            const remainingSizes = Array.from(r.sizeRemMap.entries())
                .map(([label, count]) => ({ label, count }))
                .sort((a, b) => compareFormSeSizeOrder(a.label, b.label));
            return {
                label: r.label,
                total: r.total,
                sudah: r.sudah,
                belum: r.belum,
                pct: r.total > 0 ? Math.round((r.sudah / r.total) * 100) : 0,
                remainingSizes
            };
        });

    if (formSeDashJabatanSort === 'total') {
        jabatanRows.sort((a, b) => (b.total - a.total) || (b.belum - a.belum) || a.label.localeCompare(b.label, 'id'));
    } else if (formSeDashJabatanSort === 'name') {
        jabatanRows.sort((a, b) => a.label.localeCompare(b.label, 'id', { sensitivity: 'base' }));
    } else {
        jabatanRows.sort((a, b) => (b.belum - a.belum) || (b.total - a.total) || a.label.localeCompare(b.label, 'id'));
    }

    const weekBuckets = Array.from(weekMap.values()).sort((a, b) => b.weekKey.localeCompare(a.weekKey));
    const currentWeekKey = currBounds ? currBounds.weekKey : '';
    const latestWithData = weekBuckets.find(w => w.total > 0);
    let resolvedWeekKey = formSeDashWeekKey;
    if (resolvedWeekKey === 'auto' || (resolvedWeekKey !== 'all' && !weekMap.has(resolvedWeekKey))) {
        const currBucket = currentWeekKey ? weekMap.get(currentWeekKey) : null;
        if (currBucket && currBucket.total > 0) resolvedWeekKey = currBucket.weekKey;
        else if (latestWithData) resolvedWeekKey = latestWithData.weekKey;
        else if (currBucket) resolvedWeekKey = currBucket.weekKey;
        else resolvedWeekKey = 'all';
    }

    let trendDays = [];
    let trendPeriodTotal = 0;
    let trendPeriodLabel = 'Semua Minggu';
    if (resolvedWeekKey === 'all') {
        trendDays = FORM_SE_DASH_DAYS_SHORT.map((shortName, idx) => ({
            idx,
            shortName,
            fullName: FORM_SE_DASH_DAYS_FULL[idx],
            dateIso: '',
            shortDate: 'Akumulasi',
            count: allDayCounts[idx]
        }));
        trendPeriodTotal = allDayCounts.reduce((acc, v) => acc + v, 0);
        trendPeriodLabel = 'Semua Minggu (Min–Sab)';
    } else {
        const activeBucket = weekMap.get(resolvedWeekKey);
        trendDays = activeBucket ? activeBucket.days : FORM_SE_DASH_DAYS_SHORT.map((shortName, idx) => ({
            idx, shortName, fullName: FORM_SE_DASH_DAYS_FULL[idx], dateIso: '', shortDate: '', count: 0
        }));
        trendPeriodTotal = activeBucket ? activeBucket.total : 0;
        trendPeriodLabel = activeBucket ? activeBucket.label : 'Minggu Ini';
    }

    let activeDayIdx = formSeDashSelectedDay;
    if (activeDayIdx === null || activeDayIdx < 0 || activeDayIdx > 6) {
        const todayIdxInBucket = trendDays.findIndex(d => d.dateIso === todayIso && d.count > 0);
        if (todayIdxInBucket >= 0) {
            activeDayIdx = todayIdxInBucket;
        } else {
            let bestIdx = currBounds ? currBounds.dayIdx : 0;
            let bestVal = -1;
            trendDays.forEach((d, idx) => {
                if (d.count > bestVal) {
                    bestVal = d.count;
                    bestIdx = idx;
                }
            });
            activeDayIdx = bestVal > 0 ? bestIdx : (currBounds ? currBounds.dayIdx : 0);
        }
    }

    let peakDay = trendDays[0] || { fullName: 'Minggu', count: 0 };
    trendDays.forEach(d => {
        if (d.count > peakDay.count) peakDay = d;
    });

    return {
        total,
        sudah,
        belum,
        pct: total > 0 ? Math.round((sudah / total) * 100) : 0,
        belumPct: total > 0 ? Math.max(0, 100 - Math.round((sudah / total) * 100)) : 0,
        todayTaken,
        sizeRows,
        companyRows,
        jabatanRows,
        weekBuckets,
        currentWeekKey,
        resolvedWeekKey,
        trendDays,
        trendPeriodTotal,
        trendPeriodLabel,
        activeDayIdx,
        peakDay
    };
}

function buildFormSeDonutSvg(companyRows, totalCount, sudahCount, pctTaken) {
    const cx = 84;
    const cy = 84;
    const r = 62;
    const circ = 2 * Math.PI * r;
    const centerMain = formSeDashCompanyMode === 'pct'
        ? `${pctTaken}%`
        : `${sudahCount}/${totalCount}`;
    const centerSub = formSeDashCompanyMode === 'pct' ? 'sudah diambil' : 'diambil';

    let arcsHtml = '';
    if (totalCount <= 0 || !companyRows.length) {
        arcsHtml = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="rgba(148,163,184,0.22)" stroke-width="16"></circle>`;
    } else {
        const activeRows = companyRows.filter(row => row.total > 0);
        const gap = activeRows.length > 1 ? 5 : 0;
        let offset = 0;
        arcsHtml = activeRows.map(row => {
            const rawLen = (row.total / totalCount) * circ;
            const segLen = Math.max(2, rawLen - gap);
            const dashOffset = -offset;
            offset += rawLen;
            return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${row.color}" stroke-width="16" stroke-linecap="round" stroke-dasharray="${segLen.toFixed(2)} ${circ.toFixed(2)}" stroke-dashoffset="${dashOffset.toFixed(2)}" transform="rotate(-90 ${cx} ${cy})"></circle>`;
        }).join('');
    }

    return `
        <svg viewBox="0 0 168 168" class="w-[152px] h-[152px] mx-auto block overflow-visible" aria-hidden="true">
            <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="rgba(148,163,184,0.14)" stroke-width="16"></circle>
            ${arcsHtml}
            <text x="${cx}" y="${cy - 3}" text-anchor="middle" dominant-baseline="central" class="fse-dash-svg-title">${escapeHtml(centerMain)}</text>
            <text x="${cx}" y="${cy + 18}" text-anchor="middle" dominant-baseline="central" class="fse-dash-svg-sub">${escapeHtml(centerSub)}</text>
        </svg>
    `;
}

function buildFormSeWeeklyTrendSvg(days, activeDayIdx) {
    const W = 350;
    const H = 132;
    const padX = 20;
    const padTop = 18;
    const padBot = 16;
    const usableW = W - (padX * 2);
    const usableH = H - padTop - padBot;

    const counts = days.map(d => Number(d.count) || 0);
    const maxVal = Math.max(4, ...counts);
    const pts = days.map((d, i) => {
        const x = padX + (days.length > 1 ? (i / (days.length - 1)) * usableW : usableW / 2);
        const ratio = maxVal > 0 ? (d.count / maxVal) : 0;
        const y = padTop + usableH - (ratio * usableH);
        return { x, y, count: d.count, idx: i };
    });

    // Buat kurva Bezier halus antar titik
    let lineD = '';
    if (pts.length) {
        lineD = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
        for (let i = 0; i < pts.length - 1; i++) {
            const p0 = pts[i];
            const p1 = pts[i + 1];
            const cpx = ((p0.x + p1.x) / 2).toFixed(1);
            lineD += ` C ${cpx} ${p0.y.toFixed(1)}, ${cpx} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
        }
    }
    const baseLineY = (padTop + usableH).toFixed(1);
    const areaD = pts.length
        ? `${lineD} L ${pts[pts.length - 1].x.toFixed(1)} ${baseLineY} L ${pts[0].x.toFixed(1)} ${baseLineY} Z`
        : '';

    const activePt = pts[activeDayIdx] || pts[0];
    const gridLines = [0.25, 0.5, 0.75, 1].map(r => {
        const gy = (padTop + usableH * (1 - r)).toFixed(1);
        return `<line x1="${padX}" y1="${gy}" x2="${W - padX}" y2="${gy}" stroke="rgba(148,163,184,0.22)" stroke-dasharray="3 4" stroke-width="1"></line>`;
    }).join('');

    const dotsHtml = pts.map(p => {
        const isAct = p.idx === activePt.idx;
        return `
            <g onclick="selectFormSeDashDay(${p.idx})" class="cursor-pointer">
                <rect x="${(p.x - 22).toFixed(1)}" y="0" width="44" height="${H}" fill="transparent"></rect>
                ${isAct ? `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="9" fill="rgba(13,148,136,0.2)"></circle>` : ''}
                <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${isAct ? '4.8' : '3'}" fill="${isAct ? '#0D9488' : '#FFFFFF'}" stroke="#0D9488" stroke-width="${isAct ? '2.5' : '1.8'}"></circle>
            </g>
        `;
    }).join('');

    return `
        <svg viewBox="0 0 ${W} ${H}" class="w-full h-[132px] block select-none overflow-visible" aria-hidden="true">
            <defs>
                <linearGradient id="fseDashTrendAreaGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stop-color="#0D9488" stop-opacity="0.24"></stop>
                    <stop offset="100%" stop-color="#0D9488" stop-opacity="0.01"></stop>
                </linearGradient>
            </defs>
            ${gridLines}
            <line x1="${padX}" y1="${baseLineY}" x2="${W - padX}" y2="${baseLineY}" stroke="rgba(148,163,184,0.28)" stroke-width="1"></line>
            ${activePt ? `<line x1="${activePt.x.toFixed(1)}" y1="6" x2="${activePt.x.toFixed(1)}" y2="${baseLineY}" stroke="rgba(13,148,136,0.45)" stroke-width="1.5" stroke-dasharray="3 3"></line>` : ''}
            ${areaD ? `<path d="${areaD}" fill="url(#fseDashTrendAreaGrad)"></path>` : ''}
            ${lineD ? `<path d="${lineD}" fill="none" stroke="#0D9488" stroke-width="2.6" stroke-linecap="round"></path>` : ''}
            ${dotsHtml}
        </svg>
    `;
}

function buildFormSePickupDashboardHtml(formObj, stats) {
    const d = computeFormSePickupDashboardData(formObj, stats);
    const activeDay = d.trendDays[d.activeDayIdx] || d.trendDays[0] || { fullName: 'Minggu', shortDate: '', count: 0 };
    const sizeLeftKinds = d.sizeRows.filter(s => s.belum > 0).length;

    const sizeCardsHtml = d.sizeRows.length ? d.sizeRows.map(s => {
        const isDone = s.belum === 0;
        const sizeSafe = escapeJsString(s.label);
        const statusTarget = isDone ? 'all' : 'belum';
        const clickableAttr = s.label !== 'Tanpa Ukuran'
            ? `onclick="jumpFormSeDashboardToFilter('', '${statusTarget}', '${sizeSafe}')" title="Klik untuk melihat penerima ukuran ${escapeHtml(s.label)}"`
            : '';
        return `
            <div ${clickableAttr}
                class="fse-dash-size-tile rounded-xl p-2.5 border transition-all ${s.label !== 'Tanpa Ukuran' ? 'cursor-pointer hover:-translate-y-0.5' : ''} ${isDone ? 'border-emerald-200/80 bg-emerald-50/45' : 'border-gray-200 bg-gray-50/70'}">
                <div class="flex items-center justify-between gap-1.5">
                    <span class="text-xs font-extrabold text-gray-900 truncate">${escapeHtml(s.label)}</span>
                    <span class="px-1.5 py-0.5 rounded-md text-[9.5px] font-bold font-mono shrink-0 ${isDone ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'}">
                        ${isDone ? 'Habis' : `Sisa ${s.belum}`}
                    </span>
                </div>
                <div class="mt-2 flex items-baseline justify-between gap-1">
                    <span class="text-[20px] leading-none font-extrabold font-mono ${isDone ? 'text-emerald-700' : 'text-gray-900'}">${s.belum}</span>
                    <span class="text-[10px] font-mono text-gray-500">${s.sudah}/${s.total} (${s.pct}%)</span>
                </div>
                <div class="mt-2 h-1.5 rounded-full bg-gray-200/80 overflow-hidden">
                    <div class="h-full rounded-full transition-all ${isDone ? 'bg-emerald-500' : 'bg-teal-500'}" style="width:${s.pct}%;"></div>
                </div>
            </div>
        `;
    }).join('') : `
        <div class="col-span-full py-8 text-center text-xs text-gray-400">Belum ada data ukuran pada form ini.</div>
    `;

    const companyRowsHtml = d.companyRows.length ? d.companyRows.map(c => {
        const compSafe = escapeJsString(c.label);
        const valText = formSeDashCompanyMode === 'pct' ? `${c.pct}%` : `${c.sudah}/${c.total}`;
        const canJump = c.label !== 'Lainnya';
        return `
            <div ${canJump ? `onclick="jumpFormSeDashboardToFilter('${compSafe}', '${c.belum > 0 ? 'belum' : 'all'}')" title="Lihat daftar penerima ${escapeHtml(c.label)}"` : ''}
                class="space-y-1.5 ${canJump ? 'cursor-pointer rounded-xl p-1.5 -mx-1.5 hover:bg-gray-50/80 transition-colors' : ''}">
                <div class="flex items-center justify-between gap-2 text-xs">
                    <div class="flex items-center gap-2 min-w-0">
                        <span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:${c.color};"></span>
                        <span class="font-bold text-gray-800 truncate">${escapeHtml(c.label)}</span>
                    </div>
                    <div class="flex items-center gap-2 shrink-0">
                        <span class="px-1.5 py-0.5 rounded-md text-[9.5px] font-semibold font-mono ${c.belum === 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}">
                            ${c.belum === 0 ? 'Selesai' : `Sisa ${c.belum}`}
                        </span>
                        <span class="font-mono font-bold text-gray-700 text-[11px] min-w-[44px] text-right">${escapeHtml(valText)}</span>
                    </div>
                </div>
                <div class="h-2 rounded-full bg-gray-100 overflow-hidden">
                    <div class="h-full rounded-full transition-all" style="width:${c.pct}%; background:${c.color};"></div>
                </div>
            </div>
        `;
    }).join('') : `<p class="text-xs text-gray-400 text-center py-4">Belum ada data perusahaan.</p>`;

    const weekOptionsHtml = [
        ...d.weekBuckets.map(w => `
            <option value="${escapeHtml(w.weekKey)}" ${d.resolvedWeekKey === w.weekKey ? 'selected' : ''}>
                ${w.weekKey === d.currentWeekKey ? `Minggu Ini (${escapeHtml(w.label)})` : escapeHtml(w.label)}
            </option>
        `),
        `<option value="all" ${d.resolvedWeekKey === 'all' ? 'selected' : ''}>Semua Minggu (Min–Sab)</option>`
    ].join('');

    const dayPillsHtml = d.trendDays.map(day => {
        const isAct = day.idx === d.activeDayIdx;
        return `
            <button type="button" onclick="selectFormSeDashDay(${day.idx})"
                class="fse-dash-day-pill flex flex-col items-center justify-center py-1.5 px-1 rounded-xl text-center transition-all cursor-pointer ${isAct ? 'is-active bg-teal-600 text-white shadow-xs' : 'bg-white/90 text-gray-600 hover:bg-gray-100 border border-gray-200/80'}">
                <span class="text-[10px] font-bold leading-tight">${escapeHtml(day.shortName)}</span>
                <span class="text-[10px] font-mono font-semibold mt-0.5 ${isAct ? 'text-white' : (day.count > 0 ? 'text-teal-700' : 'text-gray-400')}">${day.count}</span>
            </button>
        `;
    }).join('');

    const jabatanCardsHtml = d.jabatanRows.length ? d.jabatanRows.map(j => {
        const isDone = j.belum === 0;
        const jabSafe = escapeJsString(j.label);
        const remSizeHtml = j.remainingSizes.length
            ? j.remainingSizes.map(rs => `
                <span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-white border border-gray-200 text-[9.5px] font-mono text-gray-700">
                    <strong class="font-bold text-gray-900">${escapeHtml(rs.label)}</strong>
                    <span class="text-amber-700 font-bold">${rs.count}</span>
                </span>
            `).join('')
            : `<span class="text-[10px] text-emerald-700 font-semibold">${isDone ? 'Semua sudah diambil' : 'Tidak ada rincian ukuran'}</span>`;

        return `
            <div onclick="jumpFormSeDashboardToFilter('${jabSafe}', '${isDone ? 'all' : 'belum'}')"
                title="Klik untuk memfilter daftar penerima jabatan ${escapeHtml(j.label)}"
                class="fse-dash-inner rounded-xl border border-gray-200 bg-gray-50/70 hover:border-teal-300 p-3 transition-all cursor-pointer space-y-2">
                <div class="flex items-start justify-between gap-2">
                    <div class="min-w-0 flex-1">
                        <p class="text-xs font-bold text-gray-900 truncate">${escapeHtml(j.label)}</p>
                        <p class="text-[10.5px] font-mono text-gray-500 mt-0.5">Diambil ${j.sudah} dari ${j.total} (${j.pct}%)</p>
                    </div>
                    <span class="px-2 py-0.5 rounded-full text-[10px] font-bold font-mono shrink-0 ${isDone ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'}">
                        ${isDone ? 'Selesai' : `Sisa ${j.belum}`}
                    </span>
                </div>
                <div class="h-1.5 rounded-full bg-gray-200/80 overflow-hidden">
                    <div class="h-full rounded-full transition-all ${isDone ? 'bg-emerald-500' : 'bg-teal-500'}" style="width:${j.pct}%;"></div>
                </div>
                <div class="flex flex-wrap items-center gap-1 pt-0.5">
                    ${remSizeHtml}
                </div>
            </div>
        `;
    }).join('') : `<div class="col-span-full py-8 text-center text-xs text-gray-400">Belum ada data jabatan pada form ini.</div>`;

    return `
        <div class="space-y-3">
            <!-- Baris 1: 3 Kartu Ringkasan Bento -->
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div class="fse-dash-card rounded-2xl border border-gray-200 bg-white p-4 shadow-2xs flex flex-col justify-between">
                    <div class="flex items-start justify-between gap-2">
                        <div class="flex items-center gap-2.5">
                            <span class="w-9 h-9 rounded-full bg-sky-50 text-sky-600 border border-sky-200/70 flex items-center justify-center shrink-0">
                                <i class="fa-solid fa-users text-sm"></i>
                            </span>
                            <div>
                                <p class="text-[11px] font-bold text-gray-600">Total Penerima</p>
                                <p class="text-[10px] text-gray-400">${d.companyRows.length} Perusahaan · ${d.jabatanRows.length} Jabatan</p>
                            </div>
                        </div>
                        <button type="button" onclick="setFormSeDetailViewMode('list')" title="Lihat Daftar Penerima"
                            class="w-7 h-7 rounded-full border border-gray-200 bg-gray-50 hover:bg-teal-50 text-gray-500 hover:text-teal-700 inline-flex items-center justify-center transition-colors cursor-pointer">
                            <i class="fa-solid fa-arrow-up-right-from-square text-[10px]"></i>
                        </button>
                    </div>
                    <div class="mt-3 flex items-baseline justify-between gap-2">
                        <p class="text-[30px] leading-none font-extrabold font-mono text-gray-900">${d.total}</p>
                        ${formObj.nama_barang ? `<span class="px-2 py-0.5 rounded-full bg-gray-100 text-gray-600 text-[10px] font-semibold truncate max-w-[140px]">${escapeHtml(formObj.nama_barang)}</span>` : ''}
                    </div>
                </div>

                <div class="fse-dash-card rounded-2xl border border-emerald-200/80 bg-emerald-50/35 p-4 shadow-2xs flex flex-col justify-between">
                    <div class="flex items-start justify-between gap-2">
                        <div class="flex items-center gap-2.5">
                            <span class="w-9 h-9 rounded-full bg-emerald-100 text-emerald-700 border border-emerald-200 flex items-center justify-center shrink-0">
                                <i class="fa-solid fa-circle-check text-sm"></i>
                            </span>
                            <div>
                                <p class="text-[11px] font-bold text-emerald-800">Sudah Diambil</p>
                                <p class="text-[10px] text-emerald-700/80">Hari ini: <strong class="font-mono">${d.todayTaken}</strong> diambil</p>
                            </div>
                        </div>
                        <span class="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10.5px] font-bold font-mono">${d.pct}%</span>
                    </div>
                    <div class="mt-3 flex items-baseline justify-between gap-2">
                        <p class="text-[30px] leading-none font-extrabold font-mono text-emerald-700">${d.sudah}</p>
                        <span class="text-[10.5px] font-semibold text-emerald-700/80">dari ${d.total} penerima</span>
                    </div>
                </div>

                <div class="fse-dash-card rounded-2xl border border-amber-200/80 bg-amber-50/35 p-4 shadow-2xs flex flex-col justify-between">
                    <div class="flex items-start justify-between gap-2">
                        <div class="flex items-center gap-2.5">
                            <span class="w-9 h-9 rounded-full bg-amber-100 text-amber-700 border border-amber-200 flex items-center justify-center shrink-0">
                                <i class="fa-solid fa-box-open text-sm"></i>
                            </span>
                            <div>
                                <p class="text-[11px] font-bold text-amber-800">Sisa Belum Diambil</p>
                                <p class="text-[10px] text-amber-700/80">${sizeLeftKinds} varian ukuran tersisa</p>
                            </div>
                        </div>
                        <span class="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10.5px] font-bold font-mono">${d.belumPct}%</span>
                    </div>
                    <div class="mt-3 flex items-baseline justify-between gap-2">
                        <p class="text-[30px] leading-none font-extrabold font-mono text-amber-700">${d.belum}</p>
                        <button type="button" onclick="jumpFormSeDashboardToFilter('', 'belum')"
                            class="text-[10.5px] font-bold text-amber-800 hover:underline cursor-pointer">
                            Lihat sisa &rarr;
                        </button>
                    </div>
                </div>
            </div>

            <!-- Baris 2: 3 Kartu Analitik Bento -->
            <div class="grid grid-cols-1 lg:grid-cols-12 gap-3">
                <!-- Kiri: Sisa Masing-Masing Ukuran -->
                <div class="lg:col-span-4 fse-dash-card rounded-2xl border border-gray-200 bg-white p-4 shadow-2xs flex flex-col justify-between space-y-3">
                    <div class="flex items-start justify-between gap-2">
                        <div>
                            <h3 class="text-sm font-extrabold text-gray-900">Sisa Per Ukuran</h3>
                            <p class="text-[10.5px] text-gray-500 mt-0.5">${escapeHtml(formObj.nama_barang || 'Jaket / Baju / Celana')} · klik ukuran untuk filter</p>
                        </div>
                        <span class="px-2 py-0.5 rounded-lg bg-gray-100 text-gray-700 text-[10px] font-bold font-mono shrink-0">${d.sizeRows.length} Ukuran</span>
                    </div>
                    <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 gap-2 max-h-[330px] overflow-y-auto pr-0.5">
                        ${sizeCardsHtml}
                    </div>
                </div>

                <!-- Tengah: Per Perusahaan (Donut + Progress Bars) -->
                <div class="lg:col-span-4 fse-dash-card rounded-2xl border border-gray-200 bg-white p-4 shadow-2xs flex flex-col justify-between space-y-3">
                    <div class="flex items-center justify-between gap-2">
                        <div>
                            <h3 class="text-sm font-extrabold text-gray-900">Per Perusahaan</h3>
                            <p class="text-[10.5px] text-gray-500 mt-0.5">Distribusi &amp; progres pengambilan</p>
                        </div>
                        <div class="fse-dash-toggle inline-flex items-center p-0.5 rounded-xl bg-gray-100 border border-gray-200/70 shrink-0">
                            <button type="button" onclick="setFormSeDashCompanyMode('count')"
                                class="px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${formSeDashCompanyMode === 'count' ? 'bg-white text-gray-900 shadow-2xs' : 'text-gray-500 hover:text-gray-800'}"
                                title="Tampilkan angka">&Sigma;</button>
                            <button type="button" onclick="setFormSeDashCompanyMode('pct')"
                                class="px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${formSeDashCompanyMode === 'pct' ? 'bg-white text-gray-900 shadow-2xs' : 'text-gray-500 hover:text-gray-800'}"
                                title="Tampilkan persentase">%</button>
                        </div>
                    </div>
                    <div class="py-1">
                        ${buildFormSeDonutSvg(d.companyRows, d.total, d.sudah, d.pct)}
                    </div>
                    <div class="space-y-2.5 max-h-[190px] overflow-y-auto pr-0.5">
                        ${companyRowsHtml}
                    </div>
                </div>

                <!-- Kanan: Trafik Harian Minggu - Sabtu -->
                <div class="lg:col-span-4 fse-dash-card rounded-2xl border border-gray-200 bg-white p-4 shadow-2xs flex flex-col justify-between space-y-3">
                    <div class="flex items-start justify-between gap-2">
                        <div class="min-w-0">
                            <h3 class="text-sm font-extrabold text-gray-900">Trafik Harian</h3>
                            <p class="text-[10.5px] text-gray-500 mt-0.5 truncate">${escapeHtml(d.trendPeriodLabel)}</p>
                        </div>
                        <select onchange="setFormSeDashWeekKey(this.value)" aria-label="Pilih periode minggu"
                            class="max-w-[165px] px-2.5 py-1 rounded-xl border border-gray-200 bg-gray-50 text-[10.5px] font-semibold text-gray-700 focus:outline-none focus:border-teal-500 cursor-pointer shrink-0">
                            ${weekOptionsHtml}
                        </select>
                    </div>

                    <div class="fse-dash-inner rounded-2xl bg-gray-50/85 border border-gray-200/70 p-3 space-y-2.5">
                        <div class="flex items-center justify-between gap-2">
                            <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-gray-900 text-white text-[10.5px] font-semibold shadow-2xs">
                                <span class="w-1.5 h-1.5 rounded-full bg-teal-400"></span>
                                <span>${escapeHtml(activeDay.fullName)}${activeDay.shortDate && activeDay.shortDate !== 'Akumulasi' ? ` (${escapeHtml(activeDay.shortDate)})` : ''}: <strong class="font-mono">${activeDay.count}</strong> diambil</span>
                            </span>
                        </div>

                        ${buildFormSeWeeklyTrendSvg(d.trendDays, d.activeDayIdx)}

                        <div class="grid grid-cols-7 gap-1">
                            ${dayPillsHtml}
                        </div>
                    </div>

                    <div class="grid grid-cols-2 gap-2.5 pt-0.5">
                        <div>
                            <p class="text-[10px] font-semibold text-gray-500">Total Periode</p>
                            <p class="text-lg font-extrabold font-mono text-gray-900 mt-0.5">${d.trendPeriodTotal} <span class="text-[11px] font-normal text-gray-500">org</span></p>
                        </div>
                        <div>
                            <p class="text-[10px] font-semibold text-gray-500">Puncak Harian</p>
                            <p class="text-lg font-extrabold font-mono text-teal-700 mt-0.5">${escapeHtml(d.peakDay.shortName)} <span class="text-xs font-bold">(${d.peakDay.count})</span></p>
                        </div>
                    </div>
                </div>
            </div>

            <!-- Baris 3: Pengambilan Per Jabatan -->
            <div class="fse-dash-card rounded-2xl border border-gray-200 bg-white p-4 shadow-2xs space-y-3">
                <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                        <h3 class="text-sm font-extrabold text-gray-900">Pengambilan Per Jabatan</h3>
                        <p class="text-[10.5px] text-gray-500 mt-0.5">${d.jabatanRows.length} jabatan · sisa per jabatan beserta rincian sisa ukuran</p>
                    </div>
                    <div class="fse-dash-toggle inline-flex items-center p-1 rounded-xl bg-gray-100 border border-gray-200/70 self-start sm:self-auto shrink-0">
                        ${[
                            { k: 'sisa', lbl: 'Sisa Terbanyak' },
                            { k: 'total', lbl: 'Total Terbanyak' },
                            { k: 'name', lbl: 'A–Z' }
                        ].map(opt => {
                            const act = formSeDashJabatanSort === opt.k;
                            return `<button type="button" onclick="setFormSeDashJabatanSort('${opt.k}')" class="px-2.5 py-1 rounded-lg text-[10.5px] transition-all cursor-pointer ${act ? 'bg-white text-teal-700 font-bold shadow-2xs' : 'text-gray-600 font-medium hover:text-gray-900'}">${opt.lbl}</button>`;
                        }).join('')}
                    </div>
                </div>
                <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
                    ${jabatanCardsHtml}
                </div>
            </div>
        </div>
    `;
}

function refreshFormSeDashboardInPlace() {
    const activeForm = formSeActiveId ? formSeState.find(f => f.id === formSeActiveId) : null;
    if (!activeForm) return;
    const host = document.getElementById('form-se-detail-dashboard-host');
    if (!host) {
        renderFormSeSection();
        return;
    }
    const stats = getFormSeStats(activeForm.id);
    host.innerHTML = buildFormSePickupDashboardHtml(activeForm, stats);
}

function setFormSeDetailViewMode(mode) {
    const nextMode = mode === 'dashboard' ? 'dashboard' : 'list';
    formSeDetailViewMode = nextMode;
    const activeForm = formSeActiveId ? formSeState.find(f => f.id === formSeActiveId) : null;
    if (!activeForm) {
        renderFormSeSection();
        return;
    }
    const listWrap = document.getElementById('form-se-detail-list-wrap');
    const dashHost = document.getElementById('form-se-detail-dashboard-host');
    const btnList = document.getElementById('btn-form-se-view-list');
    const btnDash = document.getElementById('btn-form-se-view-dashboard');
    if (!listWrap || !dashHost || !btnList || !btnDash) {
        renderFormSeSection();
        return;
    }

    const isDash = nextMode === 'dashboard';
    listWrap.classList.toggle('hidden', isDash);
    dashHost.classList.toggle('hidden', !isDash);
    btnList.className = `inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${!isDash ? 'bg-teal-600 border-teal-600 text-white shadow-2xs' : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-50'}`;
    btnDash.className = `inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${isDash ? 'bg-teal-600 border-teal-600 text-white shadow-2xs' : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-50'}`;

    if (isDash) {
        const stats = getFormSeStats(activeForm.id);
        dashHost.innerHTML = buildFormSePickupDashboardHtml(activeForm, stats);
    } else {
        patchFormSeDetailInPlace(activeForm);
    }
}
window.setFormSeDetailViewMode = setFormSeDetailViewMode;

function setFormSeDashCompanyMode(mode) {
    formSeDashCompanyMode = mode === 'pct' ? 'pct' : 'count';
    refreshFormSeDashboardInPlace();
}
window.setFormSeDashCompanyMode = setFormSeDashCompanyMode;

function setFormSeDashWeekKey(weekKey) {
    formSeDashWeekKey = String(weekKey || 'auto');
    formSeDashSelectedDay = null;
    refreshFormSeDashboardInPlace();
}
window.setFormSeDashWeekKey = setFormSeDashWeekKey;

function selectFormSeDashDay(dayIdx) {
    const n = Number(dayIdx);
    if (!Number.isFinite(n) || n < 0 || n > 6) return;
    formSeDashSelectedDay = n;
    refreshFormSeDashboardInPlace();
}
window.selectFormSeDashDay = selectFormSeDashDay;

function setFormSeDashJabatanSort(sortKey) {
    formSeDashJabatanSort = ['sisa', 'total', 'name'].includes(sortKey) ? sortKey : 'sisa';
    refreshFormSeDashboardInPlace();
}
window.setFormSeDashJabatanSort = setFormSeDashJabatanSort;

function jumpFormSeDashboardToFilter(queryText, statusFilter = 'belum', exactSize = '') {
    formSeDetailExactSizeFilter = String(exactSize || '').trim();
    formSeDetailSearch = formSeDetailExactSizeFilter ? '' : String(queryText || '').trim();
    formSeDetailStatusFilter = ['all', 'belum', 'sudah'].includes(statusFilter) ? statusFilter : 'belum';
    setFormSeDetailViewMode('list');
    const inp = document.getElementById('form-se-detail-search');
    if (inp) inp.value = formSeDetailSearch;
    const listWrap = document.getElementById('form-se-detail-list-wrap');
    if (listWrap && typeof listWrap.scrollIntoView === 'function') {
        setTimeout(() => listWrap.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
    }
}
window.jumpFormSeDashboardToFilter = jumpFormSeDashboardToFilter;

function clearFormSeDetailExactSizeFilter() {
    formSeDetailExactSizeFilter = '';
    const activeForm = formSeActiveId ? formSeState.find(f => f.id === formSeActiveId) : null;
    if (!activeForm || !patchFormSeDetailInPlace(activeForm)) {
        renderFormSeSection();
    }
}
window.clearFormSeDetailExactSizeFilter = clearFormSeDetailExactSizeFilter;

function renderFormSeDetailView(host, formObj, isAdmin, actor) {
    const formType = normalizeFormSeType(formObj.form_type);
    if ((formType === 'pengisian' || formType === 'soal') && typeof renderFormSeDynamicDetailView === 'function') {
        renderFormSeDynamicDetailView(host, formObj, isAdmin, actor);
        return;
    }
    const idSafe = escapeJsString(formObj.id);
    const isClosed = formObj.status === 'closed';
    const parts = buildFormSeDetailParts(formObj, isAdmin, actor);
    const canViewDashboard = isAdmin || actor.role === 'gl' || actor.role === 'section';
    const isDash = canViewDashboard && formSeDetailViewMode === 'dashboard';

    host.innerHTML = `
        <div id="form-se-detail-root" data-form-id="${escapeHtml(formObj.id)}" data-actor-in-list="${parts.isActorInList ? '1' : '0'}" class="space-y-3">
            <div class="hidden lg:flex items-center justify-between gap-2">
                <button type="button" onclick="${isAdmin ? 'closeFormSeDetailView()' : "navigateTo('informasi')"}"
                    class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 text-xs font-semibold transition-colors cursor-pointer">
                    <i class="fa-solid fa-arrow-left text-[10px]"></i>
                    <span>${isAdmin ? 'Daftar Form SE' : 'Beranda'}</span>
                </button>
            </div>

            <div class="rounded-2xl border border-gray-200 bg-white overflow-visible shadow-2xs">
                <div class="p-4 sm:p-5 space-y-2.5">
                    <div class="flex items-start justify-between gap-2.5">
                        <div class="min-w-0 flex-1 flex flex-col md:flex-row md:items-start gap-3 md:gap-5">
                            <div class="min-w-0 flex-1">
                                <div class="flex flex-wrap items-center gap-1.5 mb-1.5">
                                    <span class="px-2 py-0.5 rounded-full text-[9px] font-bold uppercase whitespace-nowrap ${isClosed ? 'bg-gray-100 text-gray-600' : 'bg-emerald-50 text-emerald-700 border border-emerald-200/80'}">${isClosed ? 'Form Ditutup' : 'Form Aktif'}</span>
                                    ${formObj.nama_barang ? `<span class="px-2 py-0.5 rounded-full text-[9px] font-semibold whitespace-nowrap bg-sky-50 text-sky-700 border border-sky-200/70">${escapeHtml(formObj.nama_barang)}</span>` : ''}
                                    ${isAdmin && formObj.show_on_beranda ? `<span class="px-2 py-0.5 rounded-full text-[9px] font-medium whitespace-nowrap bg-gray-100 text-gray-600">Terdaftar di Beranda</span>` : ''}
                                </div>
                                <h2 class="text-[16px] sm:text-[18px] font-extrabold text-gray-900 leading-snug break-words">${escapeHtml(formObj.judul)}</h2>
                                ${formObj.deskripsi ? `<p class="text-[13.8px] text-gray-600 mt-1.5 whitespace-pre-line leading-relaxed break-words">${escapeHtml(formObj.deskripsi)}</p>` : ''}
                                ${canViewDashboard ? `
                                    <div class="mt-3 flex flex-wrap items-center gap-2">
                                        <button type="button" id="btn-form-se-view-list" onclick="setFormSeDetailViewMode('list')"
                                            class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${!isDash ? 'bg-teal-600 border-teal-600 text-white shadow-2xs' : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-50'}">
                                            <i class="fa-solid fa-list-check text-[11px]"></i>
                                            <span>Daftar Penerima</span>
                                        </button>
                                        <button type="button" id="btn-form-se-view-dashboard" onclick="setFormSeDetailViewMode('dashboard')"
                                            class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${isDash ? 'bg-teal-600 border-teal-600 text-white shadow-2xs' : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-50'}">
                                            <i class="fa-solid fa-chart-pie text-[11px]"></i>
                                            <span>Dashboard</span>
                                        </button>
                                    </div>
                                ` : ''}
                            </div>
                            ${buildFormSeBannerPhotoHtml(formObj, true)}
                        </div>
                        ${isAdmin ? `
                            <div class="relative shrink-0" data-form-se-detail-menu-wrap>
                                <button type="button" onclick="toggleFormSeDetailAdminMenu('form-se-detail-admin-menu-${idSafe}', event)"
                                    class="w-8 h-8 rounded-full hover:bg-gray-100 text-gray-500 hover:text-gray-800 inline-flex items-center justify-center transition-colors cursor-pointer"
                                    title="Menu Opsi Form SE" aria-label="Menu Opsi Form SE">
                                    <i class="fa-solid fa-ellipsis-vertical text-sm"></i>
                                </button>
                                <div id="form-se-detail-admin-menu-${escapeHtml(formObj.id)}" data-form-se-detail-menu
                                    class="hidden absolute right-0 top-full mt-1 w-48 rounded-xl bg-white border border-gray-200 shadow-xl py-1 z-40">
                                    <button type="button" onclick="closeAllFormSeDetailAdminMenus(); openFormSeBuilderModal('${idSafe}')"
                                        class="w-full px-3.5 py-2.5 text-left text-xs font-semibold text-gray-700 hover:bg-gray-50 flex items-center gap-2.5 transition-colors cursor-pointer">
                                        <i class="fa-solid fa-pen-to-square text-[11px] w-4 text-center text-teal-600"></i>
                                        <span>Edit / Tambah Nama</span>
                                    </button>
                                    <button type="button" onclick="closeAllFormSeDetailAdminMenus(); exportFormSeToCsv('${idSafe}')"
                                        class="w-full px-3.5 py-2.5 text-left text-xs font-semibold text-gray-700 hover:bg-gray-50 flex items-center gap-2.5 transition-colors cursor-pointer">
                                        <i class="fa-solid fa-file-excel text-[11px] w-4 text-center text-emerald-600"></i>
                                        <span>Export</span>
                                    </button>
                                    <button type="button" onclick="closeAllFormSeDetailAdminMenus(); toggleFormSeOpenStatus('${idSafe}')"
                                        class="w-full px-3.5 py-2.5 text-left text-xs font-semibold text-gray-700 hover:bg-gray-50 flex items-center gap-2.5 transition-colors cursor-pointer">
                                        <i class="fa-solid ${isClosed ? 'fa-lock-open' : 'fa-lock'} text-[11px] w-4 text-center text-amber-500"></i>
                                        <span>${isClosed ? 'Buka' : 'Tutup'}</span>
                                    </button>
                                    <div class="my-1 border-t border-gray-100"></div>
                                    <button type="button" onclick="closeAllFormSeDetailAdminMenus(); confirmDeleteFormSe('${idSafe}')"
                                        class="w-full px-3.5 py-2.5 text-left text-xs font-semibold text-red-600 hover:bg-red-50 flex items-center gap-2.5 transition-colors cursor-pointer">
                                        <i class="fa-solid fa-trash-can text-[11px] w-4 text-center"></i>
                                        <span>Hapus Form SE</span>
                                    </button>
                                </div>
                            </div>
                        ` : ''}
                    </div>
                </div>
            </div>

            <div id="form-se-detail-dashboard-host" class="${isDash ? '' : 'hidden'}">${isDash ? buildFormSePickupDashboardHtml(formObj, parts.stats) : ''}</div>

            <div id="form-se-detail-list-wrap" class="${isDash ? 'hidden' : 'space-y-3'}">
                <div id="form-se-detail-stats-host">${parts.adminStatsHtml}</div>

                <div class="rounded-2xl border border-gray-200 bg-white overflow-hidden shadow-2xs">
                    ${parts.isActorInList ? `
                        <div class="p-3.5 border-b border-gray-100 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                            <div class="relative flex-1">
                                <i class="fa-solid fa-magnifying-glass absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-xs pointer-events-none"></i>
                                <input type="text" id="form-se-detail-search" value="${escapeHtml(formSeDetailSearch)}"
                                    oninput="onFormSeDetailSearchInput(this.value)"
                                    autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"
                                    placeholder="${isAdmin ? 'Cari NRP, nama, shift (Shift 1/2, Cuti, OFF), keterangan...' : 'Ketik Nama, NRP, atau Shift untuk cek daftar pengambilan...'}"
                                    class="w-full pl-9 pr-8 py-2 rounded-xl border border-gray-200 text-[15px] sm:text-xs focus:outline-none focus:border-teal-500">
                                <button type="button" id="form-se-detail-search-clear" onclick="onFormSeDetailSearchInput('', true)" class="${formSeDetailSearch ? '' : 'hidden '}absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 cursor-pointer"><i class="fa-solid fa-xmark text-xs"></i></button>
                            </div>
                            <div id="form-se-detail-size-filter-host" class="${formSeDetailExactSizeFilter ? 'contents' : 'hidden'}">${formSeDetailExactSizeFilter ? `
                                <button type="button" onclick="clearFormSeDetailExactSizeFilter()" title="Hapus filter ukuran"
                                    class="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-teal-50 hover:bg-teal-100 border border-teal-200 text-teal-700 text-xs font-bold shrink-0 cursor-pointer">
                                    <span>Ukuran: ${escapeHtml(formSeDetailExactSizeFilter)}</span>
                                    <i class="fa-solid fa-xmark text-[10px]"></i>
                                </button>
                            ` : ''}</div>
                            <div id="form-se-detail-mine-btn-host" class="${parts.myPendingBtnHtml ? 'contents' : 'hidden'}">${parts.myPendingBtnHtml}</div>
                            <div id="form-se-detail-tabs-host" class="shrink-0">${parts.statusTabsHtml}</div>
                        </div>
                    ` : ''}
                    <div id="form-se-detail-list-body" class="min-h-[60vh] md:min-h-0">${parts.listBodyHtml}</div>
                </div>
            </div>
        </div>
    `;
}

function patchFormSeDetailInPlace(formObj) {
    if (!formObj) return false;
    const formType = normalizeFormSeType(formObj.form_type);
    if ((formType === 'pengisian' || formType === 'soal') && typeof patchFormSeDynamicDetailInPlace === 'function') {
        return patchFormSeDynamicDetailInPlace(formObj);
    }
    const root = document.getElementById('form-se-detail-root');
    const listBody = document.getElementById('form-se-detail-list-body');
    if (!root || !listBody) return false;
    if (root.getAttribute('data-form-id') !== String(formObj.id)) return false;

    const isAdmin = isFormSeAdmin();
    const actor = getFormSeLoginActor();
    const parts = buildFormSeDetailParts(formObj, isAdmin, actor);
    const prevActorInList = root.getAttribute('data-actor-in-list') === '1';
    if (prevActorInList !== Boolean(parts.isActorInList)) return false;

    const statsHost = document.getElementById('form-se-detail-stats-host');
    if (statsHost) statsHost.innerHTML = parts.adminStatsHtml;

    const tabsHost = document.getElementById('form-se-detail-tabs-host');
    if (tabsHost) tabsHost.innerHTML = parts.statusTabsHtml;

    const sizeFilterHost = document.getElementById('form-se-detail-size-filter-host');
    if (sizeFilterHost) {
        sizeFilterHost.innerHTML = formSeDetailExactSizeFilter ? `
            <button type="button" onclick="clearFormSeDetailExactSizeFilter()" title="Hapus filter ukuran"
                class="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-teal-50 hover:bg-teal-100 border border-teal-200 text-teal-700 text-xs font-bold shrink-0 cursor-pointer">
                <span>Ukuran: ${escapeHtml(formSeDetailExactSizeFilter)}</span>
                <i class="fa-solid fa-xmark text-[10px]"></i>
            </button>
        ` : '';
        sizeFilterHost.className = formSeDetailExactSizeFilter ? 'contents' : 'hidden';
    }

    const mineHost = document.getElementById('form-se-detail-mine-btn-host');
    if (mineHost) {
        mineHost.innerHTML = parts.myPendingBtnHtml;
        mineHost.className = parts.myPendingBtnHtml ? 'contents' : 'hidden';
    }

    const clearBtn = document.getElementById('form-se-detail-search-clear');
    if (clearBtn) clearBtn.classList.toggle('hidden', !formSeDetailSearch);

    listBody.innerHTML = parts.listBodyHtml;

    const dashHost = document.getElementById('form-se-detail-dashboard-host');
    if (dashHost && formSeDetailViewMode === 'dashboard') {
        dashHost.innerHTML = buildFormSePickupDashboardHtml(formObj, parts.stats);
    }
    return true;
}

function onFormSeDetailSearchInput(val, syncInputEl = false) {
    formSeDetailSearch = String(val || '');
    if (syncInputEl) {
        const inp = document.getElementById('form-se-detail-search');
        if (inp) inp.value = formSeDetailSearch;
    }
    const activeForm = formSeActiveId ? formSeState.find(f => f.id === formSeActiveId) : null;
    if (!activeForm || !patchFormSeDetailInPlace(activeForm)) {
        renderFormSeSection();
    }
}
window.onFormSeDetailSearchInput = onFormSeDetailSearchInput;

function setFormSeDetailStatusFilter(st) {
    formSeDetailStatusFilter = st || 'all';
    const activeForm = formSeActiveId ? formSeState.find(f => f.id === formSeActiveId) : null;
    if (!activeForm || !patchFormSeDetailInPlace(activeForm)) {
        renderFormSeSection();
    }
}
window.setFormSeDetailStatusFilter = setFormSeDetailStatusFilter;

/* =====================================================================
 * MODAL KONFIRMASI AMBIL BARANG (SESUAI LOGIN ATAU DIAMBILKAN VIA NRP)
 * ===================================================================== */

function formatFormSeWatermarkTimestampWita(dateObj = new Date()) {
    try {
        const wita = new Date(dateObj.getTime() + (8 * 60 * 60 * 1000));
        const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
        const dd = String(wita.getUTCDate()).padStart(2, '0');
        const mm = months[wita.getUTCMonth()] || 'Jan';
        const yyyy = wita.getUTCFullYear();
        const hh = String(wita.getUTCHours()).padStart(2, '0');
        const mi = String(wita.getUTCMinutes()).padStart(2, '0');
        const ss = String(wita.getUTCSeconds()).padStart(2, '0');
        return `${dd} ${mm} ${yyyy} • ${hh}:${mi}:${ss} WITA`;
    } catch (_) {
        return new Date().toLocaleString('id-ID');
    }
}

function drawFormSeTimestampWatermark(ctx, w, h, meta = {}) {
    const line1 = formatFormSeWatermarkTimestampWita(new Date());
    const recName = String(meta?.recipientNama || '').trim();
    const line2 = recName ? `PANTAU SE • ${recName}` : 'PANTAU SE';

    const baseSide = Math.min(w, h);
    const fontSize1 = Math.max(14, Math.min(34, Math.round(baseSide * 0.032)));
    const fontSize2 = Math.max(11, Math.min(24, Math.round(fontSize1 * 0.76)));
    const padX = Math.max(10, Math.round(fontSize1 * 0.65));
    const padY = Math.max(8, Math.round(fontSize1 * 0.5));
    const gapY = Math.max(4, Math.round(fontSize1 * 0.25));
    const margin = Math.max(12, Math.round(baseSide * 0.025));

    ctx.save();
    ctx.textBaseline = 'top';

    ctx.font = `700 ${fontSize1}px "Plus Jakarta Sans", "Segoe UI", Arial, sans-serif`;
    const w1 = ctx.measureText(line1).width;
    ctx.font = `600 ${fontSize2}px "Plus Jakarta Sans", "Segoe UI", Arial, sans-serif`;
    const w2 = ctx.measureText(line2).width;

    const maxTextW = Math.max(w1, w2);
    const boxW = Math.min(w - margin * 2, Math.ceil(maxTextW + padX * 2));
    const boxH = Math.ceil(padY * 2 + fontSize1 + gapY + fontSize2);
    const x = margin;
    const y = Math.max(margin, h - boxH - margin);
    const radius = Math.max(8, Math.round(fontSize1 * 0.45));

    // Kotak gelap semi-transparan di pojok kiri bawah agar teks selalu terbaca jelas
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + boxW - radius, y);
    ctx.quadraticCurveTo(x + boxW, y, x + boxW, y + radius);
    ctx.lineTo(x + boxW, y + boxH - radius);
    ctx.quadraticCurveTo(x + boxW, y + boxH, x + boxW - radius, y + boxH);
    ctx.lineTo(x + radius, y + boxH);
    ctx.quadraticCurveTo(x, y + boxH, x, y + boxH - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
    ctx.fillStyle = 'rgba(10, 12, 16, 0.72)';
    ctx.fill();
    ctx.lineWidth = Math.max(1, Math.round(baseSide * 0.0018));
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.stroke();

    ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
    ctx.shadowBlur = 4;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 1;

    ctx.fillStyle = '#FFFFFF';
    ctx.font = `700 ${fontSize1}px "Plus Jakarta Sans", "Segoe UI", Arial, sans-serif`;
    ctx.fillText(line1, x + padX, y + padY, boxW - padX * 2);

    ctx.fillStyle = 'rgba(226, 232, 240, 0.92)';
    ctx.font = `600 ${fontSize2}px "Plus Jakarta Sans", "Segoe UI", Arial, sans-serif`;
    ctx.fillText(line2, x + padX, y + padY + fontSize1 + gapY, boxW - padX * 2);
    ctx.restore();
}

function compressFormSeEvidencePhoto(file, maxSide = 1440, quality = 0.82, watermarkMeta = null) {
    return new Promise((resolve, reject) => {
        if (!file || !String(file.type || '').startsWith('image/')) {
            reject(new Error('File harus berupa gambar (JPG/PNG/WEBP).'));
            return;
        }
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
        reader.onload = () => {
            const img = new Image();
            img.onerror = () => reject(new Error('Format gambar tidak dapat diproses.'));
            img.onload = () => {
                let w = img.naturalWidth || img.width || 1000;
                let h = img.naturalHeight || img.height || 1000;
                if (w > maxSide || h > maxSide) {
                    if (w >= h) {
                        h = Math.max(1, Math.round((h * maxSide) / w));
                        w = maxSide;
                    } else {
                        w = Math.max(1, Math.round((w * maxSide) / h));
                        h = maxSide;
                    }
                }
                const canvas = document.createElement('canvas');
                canvas.width = w;
                canvas.height = h;
                const ctx = canvas.getContext('2d');
                ctx.fillStyle = '#FFFFFF';
                ctx.fillRect(0, 0, w, h);
                ctx.drawImage(img, 0, 0, w, h);
                // Otomatis tempel timestamp WITA di pojok kiri bawah (baik kamera maupun galeri)
                drawFormSeTimestampWatermark(ctx, w, h, watermarkMeta || {});
                const dataUrl = canvas.toDataURL('image/jpeg', quality);
                resolve({
                    dataUrl,
                    fileName: String(file.name || `eviden_form_se_${Date.now()}.jpg`).replace(/\.[^.]+$/, '') + '.jpg',
                    sizeBytes: Math.round((dataUrl.length * 3) / 4)
                });
            };
            img.src = String(reader.result || '');
        };
        reader.readAsDataURL(file);
    });
}

function closeFormSeEvidenceLightbox() {
    const el = document.getElementById('modal-form-se-evidence-lightbox');
    if (el) {
        const imgEl = el.querySelector('#form-se-evidence-lightbox-img');
        if (imgEl && typeof resetDesktopPhotoZoom === 'function') resetDesktopPhotoZoom(imgEl);
        if (el._escHandler) document.removeEventListener('keydown', el._escHandler);
        el.remove();
    }
}
window.closeFormSeEvidenceLightbox = closeFormSeEvidenceLightbox;

function openFormSeEvidenceLightbox(itemId) {
    ensureFormSeLoaded();
    const item = formSeItemsState.find(it => it.id === String(itemId));
    if (!item) return;
    if (!canViewFormSeItemEvidence(item)) {
        if (typeof showToast === 'function') {
            showToast('Eviden foto hanya dapat dilihat oleh Admin atau pemilik data sendiri.', 'warning');
        }
        return;
    }
    const rawUrl = String(item.evidence_url || item.evidence_drive_url || '').trim();
    if (!rawUrl) return;
    const displayUrl = (typeof toDisplayableMediaUrl === 'function')
        ? (toDisplayableMediaUrl(rawUrl, item.evidence_file_id) || rawUrl)
        : rawUrl;
    const driveOpenUrl = String(item.evidence_drive_url || rawUrl).trim();
    const fileIdClean = String(item.evidence_file_id || '').replace(/[^a-zA-Z0-9_-]/g, '');
    const fbAttr = fileIdClean
        ? `onerror="if(!this.dataset.fb){this.dataset.fb='1';this.src='https://drive.google.com/thumbnail?id=${fileIdClean}&sz=w1600';}"`
        : '';

    closeFormSeEvidenceLightbox();

    const statusLine = item.is_taken_by_other && item.taken_by_name
        ? `Sudah diambil oleh ${item.taken_by_name} • ${formatFormSeTimestampWita(item.taken_at)}`
        : `Sudah diambil • ${formatFormSeTimestampWita(item.taken_at)}`;

    const overlay = document.createElement('div');
    overlay.id = 'modal-form-se-evidence-lightbox';
    overlay.className = 'fixed inset-0 z-[10000] flex flex-col items-center justify-center p-3 sm:p-6 bg-black/85 backdrop-blur-xs';

    overlay.innerHTML = `
        <div class="w-full max-w-4xl flex items-center justify-between gap-3 mb-2.5 text-white">
            <div class="min-w-0">
                <p class="text-xs sm:text-sm font-bold truncate">Eviden Pengambilan · ${escapeHtml(item.recipient_nama)}</p>
                <p class="text-[10.5px] text-white/80 truncate">${escapeHtml(statusLine)}</p>
            </div>
            <div class="flex items-center gap-2 shrink-0">
                <a href="${escapeHtml(driveOpenUrl)}" target="_blank" rel="noopener noreferrer"
                    class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-semibold transition-colors">
                    <i class="fa-brands fa-google-drive text-[11px]"></i>
                    <span>Buka Drive</span>
                </a>
                <button type="button" onclick="closeFormSeEvidenceLightbox()"
                    class="w-8 h-8 rounded-lg bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors cursor-pointer">
                    <i class="fa-solid fa-xmark text-sm"></i>
                </button>
            </div>
        </div>
        <div class="relative w-full max-w-4xl flex-1 min-h-0 flex items-center justify-center">
            <img id="form-se-evidence-lightbox-img" src="${escapeHtml(displayUrl)}" alt="Eviden Pengambilan ${escapeHtml(item.recipient_nama)}"
                referrerpolicy="no-referrer" ${fbAttr}
                class="max-w-full max-h-[82vh] rounded-xl shadow-2xl object-contain bg-black/30 select-none">
        </div>
    `;

    const onKey = (e) => { if (e.key === 'Escape') closeFormSeEvidenceLightbox(); };
    overlay._escHandler = onKey;
    overlay.addEventListener('click', (ev) => {
        if (overlay.dataset.suppressNextCloseClick === '1') return;
        if (ev.target.closest('a, button')) return;
        closeFormSeEvidenceLightbox();
    });
    document.addEventListener('keydown', onKey);
    document.body.appendChild(overlay);

    const imgEl = overlay.querySelector('#form-se-evidence-lightbox-img');
    if (imgEl && typeof attachDesktopPhotoWheelZoom === 'function') {
        if (typeof resetDesktopPhotoZoom === 'function') resetDesktopPhotoZoom(imgEl);
        attachDesktopPhotoWheelZoom(overlay, imgEl);
    }
}
window.openFormSeEvidenceLightbox = openFormSeEvidenceLightbox;

function closeFormSeTakenDetailModal() {
    const el = document.getElementById('modal-form-se-taken-detail');
    if (el) {
        if (el._escHandler) document.removeEventListener('keydown', el._escHandler);
        el.remove();
    }
}
window.closeFormSeTakenDetailModal = closeFormSeTakenDetailModal;

function openFormSeTakenDetailModal(itemId) {
    ensureFormSeLoaded();
    const item = formSeItemsState.find(it => it.id === String(itemId));
    if (!item) return;
    const isAdmin = isFormSeAdmin();
    if (!canViewFormSeItemEvidence(item)) {
        if (typeof showToast === 'function') {
            showToast('Eviden foto hanya dapat dilihat oleh Admin atau pemilik data sendiri.', 'warning');
        }
        return;
    }
    const formObj = formSeState.find(f => f.id === item.form_id);
    closeFormSeTakenDetailModal();

    const isDark = document.documentElement.getAttribute('data-pantau-theme') === 'obsidian-glass';
    const cardBg = isDark ? 'linear-gradient(155deg, rgba(34, 34, 38, 0.98) 0%, rgba(22, 22, 26, 0.99) 100%)' : '#FFFFFF';
    const cardBorder = isDark ? 'rgba(255, 255, 255, 0.14)' : '#E2E8F0';
    const titleColor = isDark ? '#F5F5F7' : '#0F172A';
    const subColor = isDark ? '#A1A1AA' : '#64748B';
    const boxBg = isDark ? 'rgba(255, 255, 255, 0.05)' : '#F8FAFC';

    const rawUrl = String(item.evidence_url || item.evidence_drive_url || '').trim();
    const displayUrl = rawUrl
        ? ((typeof toDisplayableMediaUrl === 'function') ? (toDisplayableMediaUrl(rawUrl, item.evidence_file_id) || rawUrl) : rawUrl)
        : '';
    const driveOpenUrl = String(item.evidence_drive_url || rawUrl).trim();
    const itemIdSafe = escapeJsString(item.id);
    const noteText = item.item_note || formObj?.nama_barang || '-';
    const statusText = item.is_taken_by_other && item.taken_by_name
        ? `Diambilkan oleh ${item.taken_by_name}${item.taken_by_nrp ? ' (NRP ' + item.taken_by_nrp + ')' : ''}`
        : 'Diambil langsung oleh penerima';

    const overlay = document.createElement('div');
    overlay.id = 'modal-form-se-taken-detail';
    overlay.className = 'fixed inset-0 z-[9999] flex items-center justify-center p-4';
    overlay.style.cssText = `position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;padding:16px;background:${isDark ? 'rgba(8, 9, 12, 0.78)' : 'rgba(15, 23, 42, 0.50)'};backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);`;

    overlay.innerHTML = `
        <div role="dialog" aria-modal="true" class="w-full max-w-[460px] max-h-[90vh] flex flex-col rounded-2xl shadow-2xl overflow-hidden" style="width:100%;max-width:460px;max-height:90vh;display:flex;flex-direction:column;background:${cardBg};border:1px solid ${cardBorder};">
            <div class="px-4 py-3.5 flex items-start justify-between gap-2.5 shrink-0" style="border-bottom:1px solid ${cardBorder};">
                <div class="min-w-0">
                    <h3 class="text-[14px] font-extrabold truncate" style="color:${titleColor};">Detail Pengambilan Barang</h3>
                    <p class="text-[11px] mt-0.5 truncate" style="color:${subColor};">${escapeHtml(formObj?.judul || 'Form SE')}</p>
                </div>
                <button type="button" onclick="closeFormSeTakenDetailModal()" class="w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer shrink-0" style="background:rgba(148,163,184,0.18);color:${titleColor};">
                    <i class="fa-solid fa-xmark text-xs"></i>
                </button>
            </div>
            <div class="p-4 space-y-3 overflow-y-auto flex-1">
                <div class="rounded-xl p-3 space-y-1.5" style="background:${boxBg};border:1px solid ${cardBorder};">
                    <p class="text-[13.5px] font-extrabold" style="color:${titleColor};">${escapeHtml(item.recipient_nama || '-')}</p>
                    <p class="text-[11px] font-mono" style="color:${subColor};">${escapeHtml(item.recipient_nrp || '-')}${item.recipient_jabatan ? ' • ' + escapeHtml(item.recipient_jabatan) : ''}</p>
                    <div class="pt-1.5 mt-1.5 space-y-1 text-[11px]" style="border-top:1px solid ${cardBorder};">
                        <div class="flex items-center justify-between gap-2">
                            <span style="color:${subColor};">Keterangan</span>
                            <span class="font-bold text-teal-600">${escapeHtml(noteText)}</span>
                        </div>
                        <div class="flex items-center justify-between gap-2">
                            <span style="color:${subColor};">Status</span>
                            <span class="font-semibold text-right" style="color:${titleColor};">${escapeHtml(statusText)}</span>
                        </div>
                        <div class="flex items-center justify-between gap-2">
                            <span style="color:${subColor};">Waktu Ambil</span>
                            <span class="font-mono font-semibold" style="color:${titleColor};">${escapeHtml(formatFormSeTimestampWita(item.taken_at))}</span>
                        </div>
                    </div>
                </div>

                <div class="space-y-1.5">
                    <div class="flex items-center justify-between gap-2">
                        <span class="text-[11px] font-bold" style="color:${titleColor};">Eviden Foto Pengambilan</span>
                        ${displayUrl ? `
                            <div class="flex items-center gap-1.5">
                                <button type="button" onclick="openFormSeEvidenceLightbox('${itemIdSafe}')" class="text-[10.5px] font-semibold text-teal-600 hover:underline cursor-pointer">Perbesar</button>
                                <a href="${escapeHtml(driveOpenUrl)}" target="_blank" rel="noopener noreferrer" class="text-[10.5px] font-semibold text-sky-600 hover:underline">Buka Drive</a>
                            </div>
                        ` : ''}
                    </div>
                    ${displayUrl ? `
                        <button type="button" onclick="openFormSeEvidenceLightbox('${itemIdSafe}')" title="Klik untuk memperbesar foto eviden"
                            class="block w-full rounded-xl overflow-hidden bg-black/85 border cursor-pointer" style="border-color:${cardBorder};">
                            <img src="${escapeHtml(displayUrl)}" alt="Eviden ${escapeHtml(item.recipient_nama)}" referrerpolicy="no-referrer"
                                class="w-full max-h-[320px] object-contain mx-auto block">
                        </button>
                    ` : `
                        <div class="rounded-xl p-5 text-center text-[11px]" style="background:${boxBg};border:1px dashed ${cardBorder};color:${subColor};">
                            <i class="fa-regular fa-image text-lg mb-1 block opacity-60"></i>
                            <span>Tidak ada foto eviden terlampir.</span>
                        </div>
                    `}
                </div>
            </div>
            ${isAdmin && item.status === 'sudah' ? `
                <div class="px-4 py-3 flex items-center justify-between gap-2 shrink-0" style="border-top:1px solid ${cardBorder};">
                    <span class="text-[10.5px]" style="color:${subColor};">Aksi Khusus Admin</span>
                    <button type="button" onclick="confirmResetFormSeItem('${itemIdSafe}')"
                        class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-amber-600 text-xs font-bold transition-colors cursor-pointer">
                        <i class="fa-solid fa-rotate-left text-[11px]"></i>
                        <span>Reset Pengambilan</span>
                    </button>
                </div>
            ` : ''}
        </div>
    `;

    const onKey = (e) => { if (e.key === 'Escape') closeFormSeTakenDetailModal(); };
    overlay._escHandler = onKey;
    overlay.addEventListener('click', (e) => { if (e.target === overlay) closeFormSeTakenDetailModal(); });
    document.addEventListener('keydown', onKey);
    document.body.appendChild(overlay);
}
window.openFormSeTakenDetailModal = openFormSeTakenDetailModal;

function closeFormSeTakeModal() {
    if (_formSeTakeSubmitting) return;
    const el = document.getElementById('modal-form-se-take');
    if (el) {
        if (el._escHandler) document.removeEventListener('keydown', el._escHandler);
        el.remove();
    }
    _formSePendingEvidence = null;
}
window.closeFormSeTakeModal = closeFormSeTakeModal;

function openFormSeTakeModal(itemId, skipOtherConfirm = false) {
    ensureFormSeLoaded();
    const item = formSeItemsState.find(it => it.id === String(itemId));
    if (!item || item.status === 'sudah') return;
    const formObj = formSeState.find(f => f.id === item.form_id);
    if (!formObj) return;
    if (formObj.status === 'closed' && !isFormSeAdmin()) {
        if (typeof showToast === 'function') showToast('Form ini sudah ditutup oleh Admin.', 'info');
        return;
    }

    // Jika mengambilkan barang atas nama orang lain, tampilkan peringatan Ya / Tidak terlebih dahulu
    const actor = getFormSeLoginActor();
    const isOwnItem = isFormSeSamePerson(item.recipient_nrp, item.recipient_nama, actor.nrp, actor.nama);
    if (!skipOtherConfirm && !isOwnItem) {
        openFormSeConfirmDialog({
            title: 'Ambilkan Barang Orang Lain?',
            message: `Barang ini atas nama "${item.recipient_nama}"${item.recipient_nrp ? ` (NRP ${item.recipient_nrp})` : ''}. Apakah kamu yakin mengambilkannya?`,
            confirmLabel: 'Ya',
            cancelLabel: 'Tidak',
            danger: false,
            onConfirm: () => openFormSeTakeModal(itemId, true)
        });
        return;
    }

    _formSeTakeSubmitting = false;
    closeFormSeTakeModal();
    _formSePendingEvidence = null;

    const isDark = document.documentElement.getAttribute('data-pantau-theme') === 'obsidian-glass';
    const cardBg = isDark ? 'linear-gradient(155deg, rgba(34, 34, 38, 0.98) 0%, rgba(22, 22, 26, 0.99) 100%)' : '#FFFFFF';
    const cardBorder = isDark ? 'rgba(255, 255, 255, 0.14)' : '#E2E8F0';
    const titleColor = isDark ? '#F5F5F7' : '#0F172A';
    const subColor = isDark ? '#A1A1AA' : '#64748B';
    const boxBg = isDark ? 'rgba(255, 255, 255, 0.05)' : '#F8FAFC';

    const overlay = document.createElement('div');
    overlay.id = 'modal-form-se-take';
    overlay.dataset.recipientNama = String(item.recipient_nama || '');
    overlay.className = 'fixed inset-0 z-[9999] flex items-center justify-center p-4';
    overlay.style.cssText = `position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;padding:16px;background:${isDark ? 'rgba(8, 9, 12, 0.75)' : 'rgba(15, 23, 42, 0.48)'};backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);`;

    const itemIdSafe = escapeJsString(item.id);

    overlay.innerHTML = `
        <div role="dialog" aria-modal="true" class="w-full max-w-[440px] max-h-[90vh] flex flex-col rounded-2xl shadow-2xl overflow-hidden" style="width:100%;max-width:440px;max-height:90vh;display:flex;flex-direction:column;background:${cardBg};border:1px solid ${cardBorder};">
            <div class="px-4 py-3.5 flex items-start justify-between gap-2.5 shrink-0" style="border-bottom:1px solid ${cardBorder};">
                <div class="min-w-0">
                    <h3 class="text-[14px] font-extrabold" style="color:${titleColor};">Konfirmasi Pengambilan Barang</h3>
                    <p class="text-[11px] mt-0.5 truncate" style="color:${subColor};">${escapeHtml(formObj.judul)}</p>
                </div>
                <button type="button" onclick="closeFormSeTakeModal()" class="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 cursor-pointer" style="background:${boxBg};color:${subColor};">
                    <i class="fa-solid fa-xmark text-xs"></i>
                </button>
            </div>
            <div class="p-4 space-y-3.5 overflow-y-auto flex-1">
                <div class="rounded-xl p-3 space-y-1" style="background:${boxBg};border:1px solid ${cardBorder};">
                    <p class="text-[10px] font-bold uppercase tracking-wide" style="color:${subColor};">Data Penerima</p>
                    <p class="text-[13.5px] font-extrabold" style="color:${titleColor};">${escapeHtml(item.recipient_nama)}</p>
                    <p class="text-[11px] font-mono" style="color:${subColor};">${escapeHtml(item.recipient_nrp || '-')}${item.recipient_jabatan ? ' • ' + escapeHtml(item.recipient_jabatan) : ''}</p>
                    ${(item.item_note || formObj.nama_barang) ? `<p class="text-[11px] font-semibold text-teal-600 pt-0.5">${escapeHtml(item.item_note || formObj.nama_barang)}</p>` : ''}
                </div>

                <div class="space-y-2">
                    <div class="flex items-center justify-between gap-2">
                        <p class="text-[10.5px] font-bold uppercase tracking-wide" style="color:${subColor};">Eviden Foto Pengambilan <span class="text-red-500">*</span></p>
                    </div>
                    <input type="file" id="form-se-eviden-camera" accept="image/*" capture="environment" class="hidden" onchange="handleFormSeEvidenceFileChange(this)">
                    <input type="file" id="form-se-eviden-gallery" accept="image/*" class="hidden" onchange="handleFormSeEvidenceFileChange(this)">
                    <div id="form-se-eviden-picker" class="grid grid-cols-2 gap-2">
                        <button type="button" onclick="document.getElementById('form-se-eviden-camera')?.click()"
                            class="flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer"
                            style="background:${boxBg};border:1px dashed ${cardBorder};color:${titleColor};">
                            <i class="fa-solid fa-camera text-teal-600"></i>
                            <span>Ambil Foto</span>
                        </button>
                        <button type="button" onclick="document.getElementById('form-se-eviden-gallery')?.click()"
                            class="flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer"
                            style="background:${boxBg};border:1px dashed ${cardBorder};color:${titleColor};">
                            <i class="fa-solid fa-images text-sky-600"></i>
                            <span>Pilih Galeri</span>
                        </button>
                    </div>
                    <div id="form-se-eviden-preview-wrap" class="hidden rounded-xl overflow-hidden relative" style="border:1px solid ${cardBorder};background:${boxBg};">
                        <img id="form-se-eviden-preview-img" src="" alt="Preview Eviden" class="w-full max-h-[200px] object-contain bg-black/80">
                        <div class="px-3 py-2 flex items-center justify-between gap-2 text-[10.5px]">
                            <span id="form-se-eviden-meta" class="truncate font-mono" style="color:${subColor};"></span>
                            <button type="button" onclick="clearFormSePendingEvidence()" class="text-red-500 font-semibold hover:underline shrink-0 cursor-pointer">Ganti Foto</button>
                        </div>
                    </div>
                    <div id="form-se-eviden-error" class="hidden text-[11px] text-red-500 font-medium"></div>
                </div>

                <div id="form-se-take-progress-wrap" class="hidden rounded-xl p-3 space-y-1.5" style="background:${boxBg};border:1px solid ${cardBorder};">
                    <div class="flex items-center justify-between text-[11px] font-semibold" style="color:${titleColor};">
                        <span id="form-se-take-progress-text" class="inline-flex items-center gap-1.5"><i class="fa-solid fa-spinner fa-spin text-teal-600"></i><span>Sedang proses mengunggah...</span></span>
                        <span id="form-se-take-progress-pct" class="font-mono text-teal-600">0%</span>
                    </div>
                    <div class="w-full h-1.5 rounded-full overflow-hidden" style="background:${cardBorder};">
                        <div id="form-se-take-progress-bar" class="h-full rounded-full bg-teal-600 transition-all duration-300" style="width:10%"></div>
                    </div>
                </div>
            </div>
            <div class="px-4 py-3 flex items-center justify-end gap-2 shrink-0" style="border-top:1px solid ${cardBorder};">
                <button type="button" id="btn-form-se-cancel-take" onclick="closeFormSeTakeModal()" class="px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer" style="background:${boxBg};color:${subColor};">Batal</button>
                <button type="button" id="btn-form-se-confirm-take" onclick="confirmFormSeTakeSubmit('${itemIdSafe}')"
                    class="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer">
                    <span>Konfirmasi Ambil</span>
                </button>
            </div>
        </div>
    `;

    const onKeyDown = (e) => {
        if (e.key === 'Escape') closeFormSeTakeModal();
    };
    overlay._escHandler = onKeyDown;
    overlay.addEventListener('click', (e) => {
        if (e.target === overlay) closeFormSeTakeModal();
    });
    document.addEventListener('keydown', onKeyDown);
    document.body.appendChild(overlay);
}
window.openFormSeTakeModal = openFormSeTakeModal;

async function handleFormSeEvidenceFileChange(inputEl) {
    const file = inputEl?.files?.[0];
    if (!file) return;
    const errEl = document.getElementById('form-se-eviden-error');
    if (errEl) { errEl.textContent = ''; errEl.classList.add('hidden'); }

    try {
        const takeModalEl = document.getElementById('modal-form-se-take');
        const recipientNama = takeModalEl?.dataset?.recipientNama || '';
        const compressed = await compressFormSeEvidencePhoto(file, 1440, 0.82, { recipientNama });
        _formSePendingEvidence = compressed;
        const picker = document.getElementById('form-se-eviden-picker');
        const prevWrap = document.getElementById('form-se-eviden-preview-wrap');
        const prevImg = document.getElementById('form-se-eviden-preview-img');
        const metaEl = document.getElementById('form-se-eviden-meta');
        if (prevImg) prevImg.src = compressed.dataUrl;
        if (metaEl) metaEl.textContent = `${compressed.fileName} (${Math.max(1, Math.round(compressed.sizeBytes / 1024))} KB)`;
        if (picker) picker.classList.add('hidden');
        if (prevWrap) prevWrap.classList.remove('hidden');
    } catch (err) {
        _formSePendingEvidence = null;
        if (errEl) {
            errEl.textContent = err?.message || 'Gagal memproses foto eviden.';
            errEl.classList.remove('hidden');
        }
    } finally {
        if (inputEl) inputEl.value = '';
    }
}
window.handleFormSeEvidenceFileChange = handleFormSeEvidenceFileChange;

function clearFormSePendingEvidence() {
    if (_formSeTakeSubmitting || !_formSePendingEvidence) return;
    const performClear = () => {
        if (_formSeTakeSubmitting) return;
        _formSePendingEvidence = null;
        const picker = document.getElementById('form-se-eviden-picker');
        const prevWrap = document.getElementById('form-se-eviden-preview-wrap');
        const prevImg = document.getElementById('form-se-eviden-preview-img');
        if (prevImg) prevImg.src = '';
        if (prevWrap) prevWrap.classList.add('hidden');
        if (picker) picker.classList.remove('hidden');
    };
    if (typeof openFormSeConfirmDialog === 'function') {
        openFormSeConfirmDialog({
            title: 'Hapus Foto Eviden?',
            message: 'Foto eviden yang dipilih akan dihapus agar Anda bisa memilih foto baru. Lanjutkan?',
            confirmLabel: 'Ya, Hapus',
            cancelLabel: 'Batal',
            danger: true,
            onConfirm: performClear
        });
    } else if (window.confirm('Hapus foto eviden yang dipilih untuk memilih foto baru?')) {
        performClear();
    }
}
window.clearFormSePendingEvidence = clearFormSePendingEvidence;

function setFormSeTakeProgress(visible, text = '', pct = 0) {
    const wrap = document.getElementById('form-se-take-progress-wrap');
    const txtEl = document.getElementById('form-se-take-progress-text');
    const pctEl = document.getElementById('form-se-take-progress-pct');
    const barEl = document.getElementById('form-se-take-progress-bar');
    const okBtn = document.getElementById('btn-form-se-confirm-take');
    const cancelBtn = document.getElementById('btn-form-se-cancel-take');
    if (wrap) wrap.classList.toggle('hidden', !visible);
    if (txtEl && text) txtEl.innerHTML = `<i class="fa-solid fa-spinner fa-spin text-teal-600"></i><span>${escapeHtml(text)}</span>`;
    if (pctEl) pctEl.textContent = `${Math.max(0, Math.min(100, Math.round(pct)))}%`;
    if (barEl) barEl.style.width = `${Math.max(5, Math.min(100, Math.round(pct)))}%`;
    if (okBtn) {
        okBtn.disabled = visible;
        okBtn.style.opacity = visible ? '0.65' : '1';
    }
    if (cancelBtn) cancelBtn.disabled = visible;
}

async function confirmFormSeTakeSubmit(itemId) {
    if (_formSeTakeSubmitting) return;
    ensureFormSeLoaded();
    const item = formSeItemsState.find(it => it.id === String(itemId));
    if (!item) return;
    const formObj = formSeState.find(f => f.id === item.form_id);

    // Pengambil otomatis membaca identitas akun yang sedang login
    const actor = getFormSeLoginActor();
    const takenByNrp = actor.nrp;
    const takenByName = actor.nama;

    const errEl = document.getElementById('form-se-eviden-error');
    if (!_formSePendingEvidence || !_formSePendingEvidence.dataUrl) {
        if (errEl) {
            errEl.textContent = 'Eviden foto wajib dilampirkan sebelum mengambil barang.';
            errEl.classList.remove('hidden');
        }
        return;
    }
    if (errEl) { errEl.textContent = ''; errEl.classList.add('hidden'); }

    _formSeTakeSubmitting = true;
    setFormSeTakeProgress(true, 'Sedang proses mengunggah...', 35);

    let evidenceUrl = '';
    let evidenceDriveUrl = '';
    let evidenceFileId = '';
    let evidenceMediaCode = '';

    try {
        if (typeof isGasConfigured !== 'function' || !isGasConfigured() || typeof uploadMediaToGas !== 'function') {
            throw new Error('Konfigurasi Google Drive (GAS) belum tersedia.');
        }
        const safeFormSlug = String(formObj?.judul || 'FormSE').replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 32);
        const safeRecipientSlug = String(item.recipient_nrp || item.recipient_nama || 'MP').replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 24);
        const uploadFileName = `Eviden_${safeFormSlug}_${safeRecipientSlug}_${Date.now()}.jpg`;

        const gasRes = await uploadMediaToGas({
            module: 'FORM_SE',
            refId: item.id,
            nrp: item.recipient_nrp || takenByNrp || '',
            label: `Eviden ${formObj?.judul || 'Form SE'} - ${item.recipient_nama}`,
            fileName: uploadFileName,
            mimeType: 'image/jpeg',
            dataUrl: _formSePendingEvidence.dataUrl,
            uploadedBy: takenByName || actor.nama || 'Manpower'
        });

        evidenceUrl = String(gasRes?.viewUrl || gasRes?.driveUrl || '').trim();
        evidenceDriveUrl = String(gasRes?.driveUrl || gasRes?.viewUrl || '').trim();
        evidenceFileId = String(gasRes?.fileId || '').trim();
        evidenceMediaCode = String(gasRes?.mediaCode || '').trim();

        if (!evidenceUrl) {
            throw new Error('Upload ke Google Drive berhasil tetapi link foto tidak diterima.');
        }

        setFormSeTakeProgress(true, 'Menyimpan catatan pengambilan...', 85);

        const nowIso = new Date().toISOString();
        const isTakenByOther = !isFormSeSamePerson(item.recipient_nrp, item.recipient_nama, takenByNrp, takenByName);
        const prevItemSnapshot = {
            status: item.status,
            taken_by_nrp: item.taken_by_nrp,
            taken_by_name: item.taken_by_name,
            is_taken_by_other: item.is_taken_by_other,
            taken_at: item.taken_at,
            evidence_url: item.evidence_url,
            evidence_drive_url: item.evidence_drive_url,
            evidence_file_id: item.evidence_file_id,
            evidence_media_code: item.evidence_media_code,
            updated_at: item.updated_at
        };

        item.status = 'sudah';
        item.taken_by_nrp = takenByNrp;
        item.taken_by_name = takenByName;
        item.is_taken_by_other = isTakenByOther;
        item.taken_at = nowIso;
        item.evidence_url = evidenceUrl;
        item.evidence_drive_url = evidenceDriveUrl;
        item.evidence_file_id = evidenceFileId;
        item.evidence_media_code = evidenceMediaCode;
        item.updated_at = nowIso;

        const pushRes = await pushSingleFormSeItemToSupabase(item);
        if (!pushRes.ok && !pushRes.localOnly && !_formSeCloudTableMissing) {
            Object.assign(item, prevItemSnapshot);
            saveFormSeCacheLocal();
            throw new Error('Gagal menyimpan status pengambilan ke server. Periksa koneksi internet lalu coba lagi.');
        }

        saveFormSeCacheLocal();
        setFormSeTakeProgress(true, 'Selesai', 100);
        _formSeTakeSubmitting = false;
        closeFormSeTakeModal();
        refreshAllFormSeViews('items');

        if (typeof showToast === 'function') {
            const msg = isTakenByOther
                ? `Tercatat: barang ${item.recipient_nama} sudah diambil oleh ${takenByName} beserta eviden foto.`
                : `Tercatat: barang ${item.recipient_nama} sudah diambil beserta eviden foto.`;
            showToast(msg, 'success');
        }
    } catch (err) {
        _formSeTakeSubmitting = false;
        setFormSeTakeProgress(false);
        if (errEl) {
            errEl.textContent = err?.message || 'Gagal mengunggah eviden foto. Silakan coba lagi.';
            errEl.classList.remove('hidden');
        }
    }
}
window.confirmFormSeTakeSubmit = confirmFormSeTakeSubmit;

/* =====================================================================
 * ADMIN ACTIONS: RESET, HAPUS ITEM, BUKA/TUTUP, HAPUS FORM, EXPORT CSV
 * ===================================================================== */

function openFormSeConfirmDialog({ title, message, confirmLabel = 'Ya, Lanjutkan', cancelLabel = 'Batal', danger = false, onConfirm }) {
    const existing = document.getElementById('modal-form-se-confirm');
    if (existing) existing.remove();

    const isDark = document.documentElement.getAttribute('data-pantau-theme') === 'obsidian-glass';
    const cardBg = isDark ? 'linear-gradient(155deg, rgba(34, 34, 38, 0.98) 0%, rgba(22, 22, 26, 0.99) 100%)' : '#FFFFFF';
    const cardBorder = isDark ? 'rgba(255, 255, 255, 0.14)' : '#E2E8F0';
    const titleColor = isDark ? '#F5F5F7' : '#0F172A';
    const subColor = isDark ? '#A1A1AA' : '#64748B';
    const btnCancelBg = isDark ? 'rgba(255, 255, 255, 0.08)' : '#F1F5F9';

    const overlay = document.createElement('div');
    overlay.id = 'modal-form-se-confirm';
    overlay.className = 'fixed inset-0 z-[10000] flex items-center justify-center p-4';
    overlay.style.cssText = `position:fixed;inset:0;z-index:10000;display:flex;align-items:center;justify-content:center;padding:16px;background:${isDark ? 'rgba(8, 9, 12, 0.76)' : 'rgba(15, 23, 42, 0.48)'};backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);`;

    const close = () => {
        document.removeEventListener('keydown', onKey);
        overlay.remove();
    };
    const onKey = (e) => { if (e.key === 'Escape') close(); };

    overlay.innerHTML = `
        <div role="dialog" aria-modal="true" class="w-full max-w-[380px] rounded-2xl shadow-2xl overflow-hidden" style="width:100%;max-width:380px;background:${cardBg};border:1px solid ${cardBorder};">
            <div class="p-4 space-y-2">
                <h3 class="text-[14px] font-extrabold" style="color:${titleColor};">${escapeHtml(title)}</h3>
                <p class="text-[12px] leading-relaxed" style="color:${subColor};">${escapeHtml(message)}</p>
            </div>
            <div class="px-4 py-3 flex items-center justify-end gap-2" style="border-top:1px solid ${cardBorder};">
                <button type="button" data-confirm-cancel class="px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer" style="background:${btnCancelBg};color:${subColor};">${escapeHtml(cancelLabel)}</button>
                <button type="button" data-confirm-ok class="px-4 py-1.5 rounded-xl text-xs font-bold text-white cursor-pointer ${danger ? 'bg-red-600 hover:bg-red-700' : 'bg-teal-600 hover:bg-teal-700'}">${escapeHtml(confirmLabel)}</button>
            </div>
        </div>
    `;

    overlay.querySelector('[data-confirm-cancel]')?.addEventListener('click', close);
    overlay.querySelector('[data-confirm-ok]')?.addEventListener('click', () => {
        close();
        if (typeof onConfirm === 'function') onConfirm();
    });
    overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
    document.addEventListener('keydown', onKey);
    document.body.appendChild(overlay);
}

function confirmResetFormSeItem(itemId) {
    if (!isFormSeAdmin()) return;
    const item = formSeItemsState.find(it => it.id === String(itemId));
    if (!item) return;
    openFormSeConfirmDialog({
        title: 'Reset Status Pengambilan',
        message: `Kembalikan status "${item.recipient_nama}" menjadi Belum Diambil? Item ini akan muncul kembali di tampilan Manpower.`,
        confirmLabel: 'Reset Status',
        danger: false,
        onConfirm: async () => {
            const oldFileId = item.evidence_file_id || '';
            const oldMediaCode = item.evidence_media_code || '';
            item.status = 'belum';
            item.taken_by_nrp = '';
            item.taken_by_name = '';
            item.is_taken_by_other = false;
            item.taken_at = null;
            item.evidence_url = '';
            item.evidence_drive_url = '';
            item.evidence_file_id = '';
            item.evidence_media_code = '';
            item.updated_at = new Date().toISOString();
            closeFormSeTakenDetailModal();
            saveFormSeCacheLocal();
            refreshAllFormSeViews();
            if (typeof showToast === 'function') showToast(`Status ${item.recipient_nama} direset menjadi Belum Diambil.`, 'info');
            await pushSingleFormSeItemToSupabase(item);
            if ((oldFileId || oldMediaCode) && typeof deleteMediaFromGas === 'function') {
                deleteMediaFromGas({ fileId: oldFileId, mediaCode: oldMediaCode }).catch(() => { });
            }
        }
    });
}
window.confirmResetFormSeItem = confirmResetFormSeItem;

function confirmDeleteFormSeItem(itemId) {
    if (!isFormSeAdmin()) return;
    const item = formSeItemsState.find(it => it.id === String(itemId));
    if (!item) return;
    openFormSeConfirmDialog({
        title: 'Hapus Penerima dari Form',
        message: `Hapus "${item.recipient_nama}" dari daftar penerima pada form ini?`,
        confirmLabel: 'Hapus',
        danger: true,
        onConfirm: async () => {
            const formObj = formSeState.find(f => f.id === item.form_id);
            formSeItemsState = formSeItemsState.filter(it => it.id !== item.id);
            saveFormSeCacheLocal();
            refreshAllFormSeViews();
            if (formObj) {
                await pushFormSeHeaderAndItemsToSupabase(formObj, [], [item.id]);
            }
        }
    });
}
window.confirmDeleteFormSeItem = confirmDeleteFormSeItem;

async function toggleFormSeOpenStatus(formId) {
    if (!isFormSeAdmin()) return;
    const formObj = formSeState.find(f => f.id === String(formId));
    if (!formObj) return;
    const actor = getFormSeLoginActor();
    formObj.status = formObj.status === 'closed' ? 'open' : 'closed';
    formObj.updated_by = actor.nama;
    formObj.updated_at = new Date().toISOString();
    saveFormSeCacheLocal();
    refreshAllFormSeViews();
    if (typeof showToast === 'function') {
        showToast(formObj.status === 'closed' ? 'Form SE ditutup.' : 'Form SE dibuka kembali.', 'info');
    }
    await pushFormSeHeaderAndItemsToSupabase(formObj, [], []);
}
window.toggleFormSeOpenStatus = toggleFormSeOpenStatus;

function confirmDeleteFormSe(formId) {
    if (!isFormSeAdmin()) return;
    const formObj = formSeState.find(f => f.id === String(formId));
    if (!formObj) return;
    openFormSeConfirmDialog({
        title: 'Hapus Form SE',
        message: `Hapus permanen form "${formObj.judul}" beserta seluruh daftar penerima dan riwayat pengambilannya?`,
        confirmLabel: 'Hapus Permanen',
        danger: true,
        onConfirm: async () => {
            const relatedItems = formSeItemsState.filter(it => it.form_id === formObj.id);
            const relatedResponses = formSeResponsesState.filter(rp => rp.form_id === formObj.id);
            if (typeof pushItemsToRecycleBin === 'function') {
                pushItemsToRecycleBin('form_se', [{
                    form: formObj,
                    items: relatedItems,
                    responses: relatedResponses
                }]);
            }
            formSeState = formSeState.filter(f => f.id !== formObj.id);
            formSeItemsState = formSeItemsState.filter(it => it.form_id !== formObj.id);
            formSeResponsesState = formSeResponsesState.filter(rp => rp.form_id !== formObj.id);
            if (formSeActiveId === formObj.id) formSeActiveId = null;
            saveFormSeCacheLocal();
            refreshAllFormSeViews();
            if (typeof showToast === 'function') showToast(`Form "${formObj.judul}" dihapus.`, 'info');
            await deleteFormSeFromSupabase(formObj.id);
        }
    });
}
window.confirmDeleteFormSe = confirmDeleteFormSe;

function exportFormSeToCsv(formId) {
    if (!isFormSeAdmin()) return;
    const formObj = formSeState.find(f => f.id === String(formId));
    if (!formObj) return;
    const formType = normalizeFormSeType(formObj.form_type);
    if ((formType === 'pengisian' || formType === 'soal') && typeof exportFormSeDynamicToCsv === 'function') {
        exportFormSeDynamicToCsv(formObj);
        return;
    }
    const items = getFormSeItemsForForm(formObj.id);
    const todayParts = getFormSeTodayWitaParts();
    const rosterIndex = buildFormSeRosterLookupIndex();
    const escCsv = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const headers = ['No', 'NRP', 'Nama Penerima', 'Jabatan', `Shift (${todayParts.fullLabel})`, 'Keterangan Barang', 'Status', 'Diambil Oleh', 'NRP Pengambil', 'Waktu Ambil (WITA)', 'Link Eviden (Google Drive)'];
    const lines = [headers.map(escCsv).join(',')];
    items.forEach((it, idx) => {
        const shiftInfo = resolveFormSeRosterShiftInfo(it.recipient_nrp, it.recipient_nama, todayParts, rosterIndex);
        const statusText = it.status === 'sudah'
            ? (it.is_taken_by_other && it.taken_by_name ? `Sudah diambil oleh ${it.taken_by_name}` : 'Sudah Diambil')
            : 'Belum Diambil';
        lines.push([
            idx + 1,
            it.recipient_nrp || '-',
            it.recipient_nama,
            it.recipient_jabatan || '-',
            shiftInfo.label || '-',
            it.item_note || formObj.nama_barang || '-',
            statusText,
            it.status === 'sudah' ? (it.taken_by_name || it.recipient_nama) : '-',
            it.status === 'sudah' ? (it.taken_by_nrp || '-') : '-',
            it.status === 'sudah' ? formatFormSeTimestampWita(it.taken_at) : '-',
            it.status === 'sudah' ? (it.evidence_drive_url || it.evidence_url || '-') : '-'
        ].map(escCsv).join(','));
    });

    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const safeName = String(formObj.judul || 'form_se').replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 50);
    a.download = `Form_SE_${safeName}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}
window.exportFormSeToCsv = exportFormSeToCsv;

/* =====================================================================
 * ADMIN BUILDER MODAL — BUAT / EDIT FORM SE & DAFTAR NAMA PENERIMA
 * ===================================================================== */

function closeFormSeBuilderModal(force = false) {
    if (_formSeSavingBuilder && !force) return;
    const el = document.getElementById('modal-form-se-builder');
    if (el) {
        if (el._escHandler) document.removeEventListener('keydown', el._escHandler);
        el.remove();
    }
    formSeBuilderDraft = null;
    formSeBuilderMpSelected.clear();
}
window.closeFormSeBuilderModal = closeFormSeBuilderModal;

function resolveFormSeBannerDisplayUrl(f) {
    if (!f) return '';
    const rawUrl = String(f.photo_url || '').trim();
    const fileId = String(f.photo_drive_file_id || '').trim();
    if (!rawUrl && !fileId) return '';
    if (typeof toDisplayableMediaUrl === 'function') {
        return toDisplayableMediaUrl(rawUrl, fileId) || rawUrl;
    }
    if (rawUrl) return rawUrl;
    return fileId ? `https://lh3.googleusercontent.com/d/${encodeURIComponent(fileId)}` : '';
}

function buildFormSeBannerPhotoHtml(f, isDetail = false) {
    const displayUrl = resolveFormSeBannerDisplayUrl(f);
    if (!displayUrl) return '';
    const idSafe = escapeJsString(f.id);
    const fileIdClean = String(f.photo_drive_file_id || '').replace(/[^a-zA-Z0-9_-]/g, '');
    const fbAttr = fileIdClean
        ? `onerror="if(!this.dataset.fb){this.dataset.fb='1';this.src='https://drive.google.com/thumbnail?id=${fileIdClean}&sz=w1200';}"`
        : '';
    const wrapCls = isDetail ? 'mt-3 md:mt-0 md:shrink-0' : 'mt-2';
    const btnCls = isDetail
        ? 'block w-full sm:w-auto max-w-full md:max-w-[260px] lg:max-w-[300px] rounded-xl overflow-hidden border border-gray-200/90 bg-gray-50 hover:opacity-95 transition-opacity text-left cursor-pointer'
        : 'block w-full sm:w-auto max-w-full rounded-xl overflow-hidden border border-gray-200/90 bg-gray-50 hover:opacity-95 transition-opacity text-left cursor-pointer';
    const maxHCls = isDetail ? 'max-h-[360px] md:max-h-[190px] lg:max-h-[210px]' : 'max-h-[400px]';
    return `
        <div class="${wrapCls}">
            <button type="button" onclick="openFormSeBannerPhotoLightbox('${idSafe}')"
                class="${btnCls}"
                title="Klik untuk memperbesar foto">
                <img src="${escapeHtml(displayUrl)}" alt="${escapeHtml(f.photo_name || f.judul || 'Foto Form SE')}" loading="lazy"
                    referrerpolicy="no-referrer" ${fbAttr}
                    class="w-full sm:w-auto max-w-full ${maxHCls} object-contain bg-gray-50 block">
            </button>
        </div>
    `;
}

function closeFormSeBannerPhotoLightbox() {
    const el = document.getElementById('modal-form-se-banner-lightbox');
    if (el) {
        const imgEl = el.querySelector('#form-se-banner-lightbox-img');
        if (imgEl && typeof resetDesktopPhotoZoom === 'function') resetDesktopPhotoZoom(imgEl);
        if (el._escHandler) document.removeEventListener('keydown', el._escHandler);
        el.remove();
    }
}
window.closeFormSeBannerPhotoLightbox = closeFormSeBannerPhotoLightbox;

function openFormSeBannerPhotoLightbox(formId) {
    ensureFormSeLoaded();
    const f = formSeState.find(x => x.id === String(formId));
    if (!f) return;
    const displayUrl = resolveFormSeBannerDisplayUrl(f);
    if (!displayUrl) return;
    closeFormSeBannerPhotoLightbox();

    const fileIdClean = String(f.photo_drive_file_id || '').replace(/[^a-zA-Z0-9_-]/g, '');
    const fbAttr = fileIdClean
        ? `onerror="if(!this.dataset.fb){this.dataset.fb='1';this.src='https://drive.google.com/thumbnail?id=${fileIdClean}&sz=w1600';}"`
        : '';

    const overlay = document.createElement('div');
    overlay.id = 'modal-form-se-banner-lightbox';
    overlay.className = 'fixed inset-0 z-[10000] flex flex-col items-center justify-center p-3 sm:p-6 bg-black/85 backdrop-blur-xs';
    overlay.innerHTML = `
        <div class="w-full max-w-4xl flex items-center justify-between gap-3 mb-2.5 text-white">
            <div class="min-w-0">
                <p class="text-xs sm:text-sm font-bold truncate">${escapeHtml(f.judul || 'Lampiran Foto')}</p>
            </div>
            <div class="flex items-center gap-2 shrink-0">
                <button type="button" onclick="closeFormSeBannerPhotoLightbox()"
                    class="w-8 h-8 rounded-lg bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors cursor-pointer">
                    <i class="fa-solid fa-xmark text-sm"></i>
                </button>
            </div>
        </div>
        <div class="relative w-full max-w-4xl flex-1 min-h-0 flex items-center justify-center">
            <img id="form-se-banner-lightbox-img" src="${escapeHtml(displayUrl)}" alt="${escapeHtml(f.judul || 'Foto Form SE')}" referrerpolicy="no-referrer" ${fbAttr}
                class="max-w-full max-h-[82vh] rounded-xl shadow-2xl object-contain bg-black/30 select-none">
        </div>
    `;
    const onKey = (e) => { if (e.key === 'Escape') closeFormSeBannerPhotoLightbox(); };
    overlay._escHandler = onKey;
    overlay.addEventListener('click', (ev) => {
        if (overlay.dataset.suppressNextCloseClick === '1') return;
        if (ev.target.closest('a, button')) return;
        closeFormSeBannerPhotoLightbox();
    });
    document.addEventListener('keydown', onKey);
    document.body.appendChild(overlay);

    const imgEl = overlay.querySelector('#form-se-banner-lightbox-img');
    if (imgEl && typeof attachDesktopPhotoWheelZoom === 'function') {
        if (typeof resetDesktopPhotoZoom === 'function') resetDesktopPhotoZoom(imgEl);
        attachDesktopPhotoWheelZoom(overlay, imgEl);
    }
}
window.openFormSeBannerPhotoLightbox = openFormSeBannerPhotoLightbox;

function compressFormSeBannerPhoto(file, maxSide = 1440, quality = 0.84) {
    return new Promise((resolve, reject) => {
        if (!file || !String(file.type || '').startsWith('image/')) {
            reject(new Error('File harus berupa gambar (JPG/PNG/WEBP).'));
            return;
        }
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
        reader.onload = () => {
            const img = new Image();
            img.onerror = () => reject(new Error('Format gambar tidak dapat diproses.'));
            img.onload = () => {
                let w = img.naturalWidth || img.width || 1000;
                let h = img.naturalHeight || img.height || 1000;
                if (w > maxSide || h > maxSide) {
                    if (w >= h) {
                        h = Math.max(1, Math.round((h * maxSide) / w));
                        w = maxSide;
                    } else {
                        w = Math.max(1, Math.round((w * maxSide) / h));
                        h = maxSide;
                    }
                }
                const canvas = document.createElement('canvas');
                canvas.width = w;
                canvas.height = h;
                const ctx = canvas.getContext('2d');
                ctx.fillStyle = '#FFFFFF';
                ctx.fillRect(0, 0, w, h);
                ctx.drawImage(img, 0, 0, w, h);
                const dataUrl = canvas.toDataURL('image/jpeg', quality);
                resolve({
                    dataUrl,
                    fileName: String(file.name || `banner_form_se_${Date.now()}.jpg`).replace(/\.[^.]+$/, '') + '.jpg',
                    sizeBytes: Math.round((dataUrl.length * 3) / 4)
                });
            };
            img.src = String(reader.result || '');
        };
        reader.readAsDataURL(file);
    });
}

async function handleFormSeBuilderPhotoChange(inputEl) {
    const file = inputEl?.files?.[0];
    if (!file || !formSeBuilderDraft) return;
    try {
        const compressed = await compressFormSeBannerPhoto(file, 1440, 0.84);
        syncFormSeBuilderHeaderFromDom();
        formSeBuilderDraft.pendingPhoto = compressed;
        formSeBuilderDraft.removeExistingPhoto = false;
        renderFormSeBuilderModal();
        renderFormSeBuilderPickerBody();
        renderFormSeBuilderItemsList();
    } catch (err) {
        if (typeof showToast === 'function') showToast(err?.message || 'Gagal memproses foto.', 'error');
    } finally {
        if (inputEl) inputEl.value = '';
    }
}
window.handleFormSeBuilderPhotoChange = handleFormSeBuilderPhotoChange;

function removeFormSeBuilderPhoto() {
    if (!formSeBuilderDraft) return;
    syncFormSeBuilderHeaderFromDom();
    const performRemove = () => {
        if (!formSeBuilderDraft) return;
        formSeBuilderDraft.pendingPhoto = null;
        formSeBuilderDraft.removeExistingPhoto = true;
        renderFormSeBuilderModal();
        renderFormSeBuilderPickerBody();
        renderFormSeBuilderItemsList();
    };
    if (typeof openFormSeConfirmDialog === 'function') {
        openFormSeConfirmDialog({
            title: 'Hapus Foto Header Form?',
            message: 'Foto yang terpasang pada form ini akan dihapus. Lanjutkan?',
            confirmLabel: 'Ya, Hapus',
            cancelLabel: 'Batal',
            danger: true,
            onConfirm: performRemove
        });
    } else if (window.confirm('Hapus foto yang terpasang pada form ini?')) {
        performRemove();
    }
}
window.removeFormSeBuilderPhoto = removeFormSeBuilderPhoto;

function openFormSeBuilderModal(formId = null, forcedType = null) {
    try {
        if (!isFormSeAdmin()) return;
        ensureFormSeLoaded();
        closeFormSeBuilderModal();

        const existing = formId ? formSeState.find(f => f.id === String(formId)) : null;

        // Jika membuat form baru dan belum memilih jenis form, tampilkan pemilih 3 jenis form terlebih dahulu
        if (!existing && !forcedType && typeof openFormSeTypePickerModal === 'function') {
            openFormSeTypePickerModal();
            return;
        }

        const targetType = existing ? normalizeFormSeType(existing.form_type) : normalizeFormSeType(forcedType);
        if ((targetType === 'pengisian' || targetType === 'soal') && typeof openFormSeDynamicBuilderModal === 'function') {
            openFormSeDynamicBuilderModal(existing || null, targetType);
            return;
        }

        const existingItems = existing ? getFormSeItemsForForm(existing.id) : [];

        formSeBuilderDraft = {
            isEdit: Boolean(existing),
            id: existing ? existing.id : generateFormSeId('fse'),
            form_type: 'pengambilan',
            judul: existing ? existing.judul : '',
            nama_barang: existing ? existing.nama_barang : '',
            deskripsi: existing ? existing.deskripsi : '',
            status: existing ? existing.status : 'open',
            show_on_beranda: existing ? existing.show_on_beranda : true,
            photo_media_code: existing ? String(existing.photo_media_code || '') : '',
            photo_url: existing ? String(existing.photo_url || '') : '',
            photo_drive_file_id: existing ? String(existing.photo_drive_file_id || '') : '',
            photo_name: existing ? String(existing.photo_name || '') : '',
            pendingPhoto: null,
            removeExistingPhoto: false,
            items: existingItems.map(it => ({ ...it })),
            originalItemIds: existingItems.map(it => it.id)
        };
        formSeBuilderTab = 'manpower';
        formSeBuilderMpSearch = '';
        formSeBuilderMpJabatan = 'all';
        formSeBuilderMpSelected.clear();

        renderFormSeBuilderModal();

        if (!existing && typeof window !== 'undefined' && window.innerWidth >= 1024) {
            setTimeout(() => {
                document.getElementById('fse-b-judul')?.focus();
            }, 30);
        }
    } catch (err) {
        console.error('Gagal membuka modal Form SE:', err);
        if (typeof showToast === 'function') {
            showToast('Gagal membuka form pembuatan Form SE. Silakan muat ulang halaman.', 'error');
        }
    }
}
window.openFormSeBuilderModal = openFormSeBuilderModal;

function syncFormSeBuilderHeaderFromDom() {
    if (!formSeBuilderDraft) return;
    const judulEl = document.getElementById('fse-b-judul');
    const barangEl = document.getElementById('fse-b-barang');
    const deskEl = document.getElementById('fse-b-deskripsi');
    const statusEl = document.getElementById('fse-b-status');
    const berandaEl = document.getElementById('fse-b-beranda');
    if (judulEl) formSeBuilderDraft.judul = judulEl.value;
    if (barangEl) formSeBuilderDraft.nama_barang = barangEl.value;
    if (deskEl) formSeBuilderDraft.deskripsi = deskEl.value;
    if (statusEl) formSeBuilderDraft.status = statusEl.value === 'closed' ? 'closed' : 'open';
    if (berandaEl) formSeBuilderDraft.show_on_beranda = Boolean(berandaEl.checked);
}

function renderFormSeBuilderModal() {
    if (!formSeBuilderDraft) return;
    const isDark = document.documentElement.getAttribute('data-pantau-theme') === 'obsidian-glass';
    const cardBg = isDark ? 'linear-gradient(155deg, rgba(32, 32, 36, 0.99) 0%, rgba(20, 20, 24, 0.99) 100%)' : '#FFFFFF';
    const cardBorder = isDark ? 'rgba(255, 255, 255, 0.14)' : '#E2E8F0';
    const titleColor = isDark ? '#F5F5F7' : '#0F172A';
    const subColor = isDark ? '#A1A1AA' : '#64748B';
    const boxBg = isDark ? 'rgba(255, 255, 255, 0.045)' : '#F8FAFC';
    const inputBg = isDark ? 'rgba(18, 18, 22, 0.9)' : '#FFFFFF';

    let overlay = document.getElementById('modal-form-se-builder');
    if (!overlay) {
        overlay = document.createElement('div');
        overlay.id = 'modal-form-se-builder';
        overlay.className = 'fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4';
        overlay.style.cssText = `position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;padding:12px;background:${isDark ? 'rgba(8, 9, 12, 0.78)' : 'rgba(15, 23, 42, 0.5)'};backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);`;
        const onKey = (e) => { if (e.key === 'Escape') closeFormSeBuilderModal(); };
        overlay._escHandler = onKey;
        overlay.addEventListener('click', (e) => { if (e.target === overlay) closeFormSeBuilderModal(); });
        document.addEventListener('keydown', onKey);
        document.body.appendChild(overlay);
    }

    const d = formSeBuilderDraft;

    overlay.innerHTML = `
        <div role="dialog" aria-modal="true" class="w-full max-w-[740px] max-h-[90vh] flex flex-col rounded-2xl shadow-2xl overflow-hidden" style="width:100%;max-width:740px;max-height:90vh;display:flex;flex-direction:column;background:${cardBg};border:1px solid ${cardBorder};">
            <div class="px-5 py-3.5 flex items-center justify-between gap-3 shrink-0" style="border-bottom:1px solid ${cardBorder};">
                <div class="min-w-0">
                    <div class="flex flex-wrap items-center gap-2">
                        <h3 class="text-[15px] font-extrabold" style="color:${titleColor};">${d.isEdit ? 'Edit Form Pengambilan' : 'Buat Form Pengambilan'}</h3>
                        ${!d.isEdit ? `<button type="button" onclick="closeFormSeBuilderModal(true); if(typeof openFormSeTypePickerModal==='function') openFormSeTypePickerModal();" class="px-2 py-0.5 rounded-lg text-[10px] font-semibold bg-teal-500/10 text-teal-600 hover:bg-teal-500/20 cursor-pointer">Ganti Jenis</button>` : ''}
                    </div>
                    <p class="text-[11px]" style="color:${subColor};">Atur informasi form dan masukkan daftar nama penerima barang</p>
                </div>
                <button type="button" onclick="closeFormSeBuilderModal()" class="w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer" style="background:${boxBg};color:${subColor};">
                    <i class="fa-solid fa-xmark text-xs"></i>
                </button>
            </div>

            <div class="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1">
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div class="sm:col-span-2">
                        <label class="block text-[10.5px] font-bold uppercase tracking-wide mb-1" style="color:${subColor};">Judul Form *</label>
                        <input type="text" id="fse-b-judul" value="${escapeHtml(d.judul)}" placeholder="Contoh: Pengambilan Sepatu Safety Periode Des 2026"
                            class="w-full px-3 py-2 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-teal-500"
                            style="background:${inputBg};border:1px solid ${cardBorder};color:${titleColor};">
                    </div>
                    <div>
                        <label class="block text-[10.5px] font-bold uppercase tracking-wide mb-1" style="color:${subColor};">Nama Barang</label>
                        <input type="text" id="fse-b-barang" value="${escapeHtml(d.nama_barang)}" placeholder="Contoh: Sepatu Safety / Helm / Seragam"
                            class="w-full px-3 py-2 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-teal-500"
                            style="background:${inputBg};border:1px solid ${cardBorder};color:${titleColor};">
                    </div>
                    <div>
                        <label class="block text-[10.5px] font-bold uppercase tracking-wide mb-1" style="color:${subColor};">Status Form</label>
                        <select id="fse-b-status" class="w-full px-3 py-2 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-teal-500"
                            style="background:${inputBg};border:1px solid ${cardBorder};color:${titleColor};">
                            <option value="open" ${d.status === 'open' ? 'selected' : ''}>Aktif (Bisa Diisi Manpower)</option>
                            <option value="closed" ${d.status === 'closed' ? 'selected' : ''}>Ditutup</option>
                        </select>
                    </div>
                    <div class="sm:col-span-2">
                        <label class="block text-[10.5px] font-bold uppercase tracking-wide mb-1" style="color:${subColor};">Deskripsi / Petunjuk</label>
                        <textarea id="fse-b-deskripsi" rows="2" placeholder="Contoh: Silakan cari nama Anda dan klik Ambil saat menerima barang di Office SE."
                            class="w-full px-3 py-2 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-teal-500 resize-none"
                            style="background:${inputBg};border:1px solid ${cardBorder};color:${titleColor};">${escapeHtml(d.deskripsi)}</textarea>
                    </div>
                    <div class="sm:col-span-2">
                        <label class="block text-[10.5px] font-bold uppercase tracking-wide mb-1.5" style="color:${subColor};">Foto Lampiran (Opsional)</label>
                        <input type="file" id="fse-b-photo-file" accept="image/*" class="hidden" onchange="handleFormSeBuilderPhotoChange(this)">
                        ${(() => {
                            const previewSrc = d.pendingPhoto
                                ? d.pendingPhoto.dataUrl
                                : (!d.removeExistingPhoto ? resolveFormSeBannerDisplayUrl(d) : '');
                            const previewName = d.pendingPhoto
                                ? `${d.pendingPhoto.fileName} (${Math.max(1, Math.round(d.pendingPhoto.sizeBytes / 1024))} KB)`
                                : (d.photo_name || 'Foto terlampir (Google Drive)');
                            if (previewSrc) {
                                return `
                                    <div class="rounded-xl p-2.5 flex items-center gap-3" style="background:${boxBg};border:1px solid ${cardBorder};">
                                        <img src="${escapeHtml(previewSrc)}" alt="Preview Foto Form SE" referrerpolicy="no-referrer"
                                            class="w-16 h-16 rounded-lg object-cover shrink-0 bg-black/20 border" style="border-color:${cardBorder};">
                                        <div class="min-w-0 flex-1">
                                            <p class="text-[11px] font-bold truncate" style="color:${titleColor};">${escapeHtml(previewName)}</p>
                                            <p class="text-[10px] mt-0.5" style="color:${subColor};">${d.pendingPhoto ? 'Siap diunggah ke Google Drive (GAS) saat simpan' : 'Tersimpan di Google Drive'}</p>
                                            <div class="flex items-center gap-2 mt-1.5">
                                                <button type="button" onclick="document.getElementById('fse-b-photo-file')?.click()"
                                                    class="px-2.5 py-1 rounded-lg text-[10px] font-semibold bg-teal-600 hover:bg-teal-700 text-white cursor-pointer">Ganti Foto</button>
                                                <button type="button" onclick="removeFormSeBuilderPhoto()"
                                                    class="px-2.5 py-1 rounded-lg text-[10px] font-semibold bg-red-500/15 hover:bg-red-500/25 text-red-500 cursor-pointer">Hapus</button>
                                            </div>
                                        </div>
                                    </div>
                                `;
                            }
                            return `
                                <button type="button" onclick="document.getElementById('fse-b-photo-file')?.click()"
                                    class="w-full px-3 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                                    style="background:${boxBg};border:1px dashed ${cardBorder};color:${titleColor};">
                                    <i class="fa-regular fa-image text-teal-600"></i>
                                    <span>Lampirkan Foto</span>
                                </button>
                            `;
                        })()}
                    </div>
                    <div class="sm:col-span-2">
                        <label class="inline-flex items-center gap-2 cursor-pointer select-none">
                            <input type="checkbox" id="fse-b-beranda" ${d.show_on_beranda ? 'checked' : ''} class="w-4 h-4 rounded accent-teal-600">
                            <span class="text-xs font-semibold" style="color:${titleColor};">Tampilkan form ini di Beranda</span>
                        </label>
                    </div>
                </div>

                <div class="rounded-xl overflow-hidden" style="border:1px solid ${cardBorder};background:${boxBg};">
                    <div class="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2" style="border-bottom:1px solid ${cardBorder};">
                        <span class="text-[11px] font-extrabold uppercase tracking-wide" style="color:${titleColor};">Tambahkan Daftar Nama Penerima</span>
                        <div class="inline-flex items-center gap-1 p-0.5 rounded-lg" style="background:${inputBg};border:1px solid ${cardBorder};">
                            ${[
                                { k: 'manpower', l: 'Dari Manpower' },
                                { k: 'paste', l: 'Paste Excel' },
                                { k: 'manual', l: 'Input Manual' }
                            ].map(t => {
                                const act = formSeBuilderTab === t.k;
                                return `<button type="button" onclick="switchFormSeBuilderTab('${t.k}')" class="px-2.5 py-1 rounded-md text-[10.5px] font-semibold transition-colors cursor-pointer ${act ? 'bg-teal-600 text-white' : ''}" style="${act ? '' : `color:${subColor};`}">${t.l}</button>`;
                            }).join('')}
                        </div>
                    </div>
                    <div id="fse-builder-picker-body" class="p-3.5"></div>
                </div>

                <div class="rounded-xl overflow-hidden" style="border:1px solid ${cardBorder};">
                    <div class="px-3.5 py-2.5 flex items-center justify-between gap-2" style="background:${boxBg};border-bottom:1px solid ${cardBorder};">
                        <span class="text-[11px] font-extrabold uppercase tracking-wide" style="color:${titleColor};">Daftar Penerima Terdaftar (<span id="fse-builder-count">${d.items.length}</span>)</span>
                        ${d.items.length > 0 ? `<button type="button" onclick="clearUnclaimedFormSeDraftItems()" class="text-[10.5px] font-semibold text-red-500 hover:underline cursor-pointer">Bersihkan yg Belum Diambil</button>` : ''}
                    </div>
                    <div id="fse-builder-items-host" class="max-h-[240px] overflow-y-auto divide-y" style="border-color:${cardBorder};"></div>
                </div>
            </div>

            <div class="px-5 py-3 flex items-center justify-between gap-2 shrink-0" style="border-top:1px solid ${cardBorder};">
                <span class="text-[10.5px]" style="color:${subColor};">Total penerima: <strong id="fse-builder-footer-count">${d.items.length}</strong> orang</span>
                <div class="flex items-center gap-2">
                    <button type="button" id="btn-fse-builder-cancel" onclick="closeFormSeBuilderModal()" class="px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer" style="background:${boxBg};color:${subColor};">Batal</button>
                    <button type="button" id="btn-fse-builder-save" onclick="saveFormSeBuilderDraft()" class="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer">
                        ${d.isEdit ? 'Simpan Perubahan' : 'Publikasikan Form SE'}
                    </button>
                </div>
            </div>
        </div>
    `;

    renderFormSeBuilderPickerBody();
    renderFormSeBuilderItemsList();
}

function switchFormSeBuilderTab(tabKey) {
    syncFormSeBuilderHeaderFromDom();
    formSeBuilderTab = tabKey || 'manpower';
    renderFormSeBuilderModal();
}
window.switchFormSeBuilderTab = switchFormSeBuilderTab;

function renderFormSeBuilderPickerBody() {
    const body = document.getElementById('fse-builder-picker-body');
    if (!body || !formSeBuilderDraft) return;
    const isDark = document.documentElement.getAttribute('data-pantau-theme') === 'obsidian-glass';
    const cardBorder = isDark ? 'rgba(255, 255, 255, 0.14)' : '#E2E8F0';
    const titleColor = isDark ? '#F5F5F7' : '#0F172A';
    const subColor = isDark ? '#A1A1AA' : '#64748B';
    const inputBg = isDark ? 'rgba(18, 18, 22, 0.9)' : '#FFFFFF';

    if (formSeBuilderTab === 'manpower') {
        const rawMpList = (typeof manpowerState !== 'undefined' && Array.isArray(manpowerState) && manpowerState.length)
            ? manpowerState
            : ((typeof rosterState !== 'undefined' && Array.isArray(rosterState)) ? rosterState : []);
        const mpList = rawMpList.filter(m => m && typeof m === 'object');
        const jabatans = Array.from(new Set(mpList.map(m => String(m?.jabatan || '').trim()).filter(Boolean))).sort((a, b) => a.localeCompare(b, 'id'));
        const existingKeys = new Set(formSeBuilderDraft.items.map(it => normalizeFormSeNrpKey(it.recipient_nrp) || normalizeFormSeNameKey(it.recipient_nama)));
        const q = String(formSeBuilderMpSearch || '').trim().toLowerCase();

        const filteredMp = mpList.filter(m => {
            const jab = String(m?.jabatan || '').trim();
            if (formSeBuilderMpJabatan !== 'all' && jab !== formSeBuilderMpJabatan) return false;
            if (!q) return true;
            return `${m?.nrp || ''} ${m?.nama || ''} ${jab}`.toLowerCase().includes(q);
        });

        body.innerHTML = `
            <div class="space-y-2.5">
                <div class="flex flex-col sm:flex-row gap-2">
                    <input type="text" id="fse-mp-search" value="${escapeHtml(formSeBuilderMpSearch)}"
                        oninput="onFormSeBuilderMpSearch(this.value)"
                        placeholder="Cari NRP / Nama Manpower..."
                        class="flex-1 px-3 py-1.5 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-teal-500"
                        style="background:${inputBg};border:1px solid ${cardBorder};color:${titleColor};">
                    <select onchange="onFormSeBuilderMpJabatanChange(this.value)"
                        class="sm:w-48 px-2.5 py-1.5 rounded-xl text-xs focus:outline-none"
                        style="background:${inputBg};border:1px solid ${cardBorder};color:${titleColor};">
                        <option value="all">Semua Jabatan</option>
                        ${jabatans.map(j => `<option value="${escapeHtml(j)}" ${formSeBuilderMpJabatan === j ? 'selected' : ''}>${escapeHtml(j)}</option>`).join('')}
                    </select>
                </div>
                <div class="flex flex-wrap items-center justify-between gap-2 text-[10.5px]" style="color:${subColor};">
                    <span>Ditemukan ${filteredMp.length} personil • Terpilih: <strong style="color:${titleColor};">${formSeBuilderMpSelected.size}</strong></span>
                    <div class="flex items-center gap-2">
                        <button type="button" onclick="selectAllFilteredFormSeMp(true)" class="text-teal-600 font-semibold hover:underline cursor-pointer">Pilih Semua Hasil</button>
                        <button type="button" onclick="selectAllFilteredFormSeMp(false)" class="hover:underline cursor-pointer">Batal Pilih</button>
                    </div>
                </div>
                <div class="max-h-[165px] overflow-y-auto rounded-xl divide-y" style="background:${inputBg};border:1px solid ${cardBorder};border-color:${cardBorder};">
                    ${filteredMp.length ? filteredMp.slice(0, 120).map(m => {
                        const nrp = String(m?.nrp || '').trim();
                        const cleanNama = typeof stripLegacyTiaSuffix === 'function' ? stripLegacyTiaSuffix(m?.nama) : String(m?.nama || '').trim();
                        const key = normalizeFormSeNrpKey(nrp) || normalizeFormSeNameKey(cleanNama);
                        const already = existingKeys.has(key);
                        const checked = formSeBuilderMpSelected.has(key);
                        return `
                            <label class="px-3 py-1.5 flex items-center justify-between gap-2 text-xs ${already ? 'opacity-50' : 'cursor-pointer hover:bg-teal-50/40'}">
                                <span class="flex items-center gap-2 min-w-0">
                                    <input type="checkbox" ${already ? 'disabled checked' : (checked ? 'checked' : '')}
                                        onchange="toggleFormSeBuilderMpPick('${escapeJsString(key)}', this.checked)"
                                        class="rounded accent-teal-600">
                                    <span class="font-semibold truncate" style="color:${titleColor};">${escapeHtml(cleanNama)}</span>
                                    <span class="font-mono text-[10px]" style="color:${subColor};">${escapeHtml(nrp)}</span>
                                </span>
                                <span class="text-[10px] shrink-0" style="color:${subColor};">${already ? 'Sudah di daftar' : escapeHtml(m?.jabatan || '')}</span>
                            </label>
                        `;
                    }).join('') : `<p class="p-4 text-center text-[11px]" style="color:${subColor};">Tidak ada data manpower cocok.</p>`}
                </div>
                <div class="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                    <input type="text" id="fse-mp-batch-note" placeholder="Keterangan barang opsional (mis. 1 Pcs / Uk. L)..."
                        class="flex-1 px-3 py-1.5 rounded-xl text-xs focus:outline-none"
                        style="background:${inputBg};border:1px solid ${cardBorder};color:${titleColor};">
                    <button type="button" onclick="addSelectedMpToFormSeDraft()"
                        class="px-3.5 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold shrink-0 cursor-pointer">
                        + Tambahkan Terpilih (${formSeBuilderMpSelected.size})
                    </button>
                </div>
            </div>
        `;
        return;
    }

    if (formSeBuilderTab === 'paste') {
        body.innerHTML = `
            <div class="space-y-2">
                <p class="text-[11px]" style="color:${subColor};">Tempel langsung dari Excel atau teks (1 orang per baris). Format fleksibel: <code class="font-mono">NRP</code>, <code class="font-mono">Nama</code>, atau <code class="font-mono">NRP [TAB] Nama [TAB] Keterangan</code>.</p>
                <textarea id="fse-paste-bulk-text" rows="5" placeholder="26001111&#9;BUDI SANTOSO&#9;Ukuran 42&#10;26002222&#9;ANDI WIJAYA&#9;Ukuran 41"
                    class="w-full px-3 py-2 rounded-xl text-xs font-mono focus:outline-none focus:ring-2 focus:ring-teal-500"
                    style="background:${inputBg};border:1px solid ${cardBorder};color:${titleColor};"></textarea>
                <div class="flex justify-end">
                    <button type="button" onclick="processFormSeBulkPaste()"
                        class="px-3.5 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold cursor-pointer">
                        Proses &amp; Tambahkan ke Daftar
                    </button>
                </div>
            </div>
        `;
        return;
    }

    // Tab Manual
    body.innerHTML = `
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input type="text" id="fse-manual-nrp" oninput="onFormSeManualNrpInput(this.value)" placeholder="NRP (auto-isi nama)"
                class="px-3 py-1.5 rounded-xl text-xs font-mono focus:outline-none focus:ring-2 focus:ring-teal-500"
                style="background:${inputBg};border:1px solid ${cardBorder};color:${titleColor};">
            <input type="text" id="fse-manual-nama" placeholder="Nama Penerima *"
                class="px-3 py-1.5 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-teal-500"
                style="background:${inputBg};border:1px solid ${cardBorder};color:${titleColor};">
            <input type="text" id="fse-manual-note" placeholder="Keterangan (opsional)"
                class="px-3 py-1.5 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-teal-500"
                style="background:${inputBg};border:1px solid ${cardBorder};color:${titleColor};">
        </div>
        <div class="flex justify-end mt-2">
            <button type="button" onclick="addManualItemToFormSeDraft()"
                class="px-3.5 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold cursor-pointer">
                + Tambah ke Daftar
            </button>
        </div>
    `;
}

function onFormSeBuilderMpSearch(val) {
    formSeBuilderMpSearch = String(val || '');
    renderFormSeBuilderPickerBody();
    const inp = document.getElementById('fse-mp-search');
    if (inp) {
        inp.focus();
        const len = inp.value.length;
        try { inp.setSelectionRange(len, len); } catch (_) { }
    }
}
window.onFormSeBuilderMpSearch = onFormSeBuilderMpSearch;

function onFormSeBuilderMpJabatanChange(val) {
    formSeBuilderMpJabatan = val || 'all';
    renderFormSeBuilderPickerBody();
}
window.onFormSeBuilderMpJabatanChange = onFormSeBuilderMpJabatanChange;

function toggleFormSeBuilderMpPick(key, isChecked) {
    if (isChecked) formSeBuilderMpSelected.add(key);
    else formSeBuilderMpSelected.delete(key);
    renderFormSeBuilderPickerBody();
}
window.toggleFormSeBuilderMpPick = toggleFormSeBuilderMpPick;

function selectAllFilteredFormSeMp(selectAll) {
    if (!formSeBuilderDraft) return;
    if (!selectAll) {
        formSeBuilderMpSelected.clear();
        renderFormSeBuilderPickerBody();
        return;
    }
    const rawMpList = (typeof manpowerState !== 'undefined' && Array.isArray(manpowerState) && manpowerState.length)
        ? manpowerState
        : ((typeof rosterState !== 'undefined' && Array.isArray(rosterState)) ? rosterState : []);
    const mpList = rawMpList.filter(m => m && typeof m === 'object');
    const existingKeys = new Set(formSeBuilderDraft.items.map(it => normalizeFormSeNrpKey(it.recipient_nrp) || normalizeFormSeNameKey(it.recipient_nama)));
    const q = String(formSeBuilderMpSearch || '').trim().toLowerCase();
    mpList.forEach(m => {
        const jab = String(m?.jabatan || '').trim();
        if (formSeBuilderMpJabatan !== 'all' && jab !== formSeBuilderMpJabatan) return;
        if (q && !`${m?.nrp || ''} ${m?.nama || ''} ${jab}`.toLowerCase().includes(q)) return;
        const cleanNama = typeof stripLegacyTiaSuffix === 'function' ? stripLegacyTiaSuffix(m?.nama) : String(m?.nama || '').trim();
        const key = normalizeFormSeNrpKey(m?.nrp) || normalizeFormSeNameKey(cleanNama);
        if (key && !existingKeys.has(key)) formSeBuilderMpSelected.add(key);
    });
    renderFormSeBuilderPickerBody();
}
window.selectAllFilteredFormSeMp = selectAllFilteredFormSeMp;

function addSelectedMpToFormSeDraft() {
    if (!formSeBuilderDraft || formSeBuilderMpSelected.size === 0) return;
    const note = String(document.getElementById('fse-mp-batch-note')?.value || '').trim();
    const rawMpList = (typeof manpowerState !== 'undefined' && Array.isArray(manpowerState) && manpowerState.length)
        ? manpowerState
        : ((typeof rosterState !== 'undefined' && Array.isArray(rosterState)) ? rosterState : []);
    const mpList = rawMpList.filter(m => m && typeof m === 'object');
    const existingKeys = new Set(formSeBuilderDraft.items.map(it => normalizeFormSeNrpKey(it.recipient_nrp) || normalizeFormSeNameKey(it.recipient_nama)));
    const nowIso = new Date().toISOString();
    let added = 0;

    mpList.forEach(m => {
        const cleanNama = typeof stripLegacyTiaSuffix === 'function' ? stripLegacyTiaSuffix(m?.nama) : String(m?.nama || '').trim();
        const key = normalizeFormSeNrpKey(m?.nrp) || normalizeFormSeNameKey(cleanNama);
        if (!formSeBuilderMpSelected.has(key) || existingKeys.has(key)) return;
        existingKeys.add(key);
        formSeBuilderDraft.items.push({
            id: generateFormSeId('fsei'),
            form_id: formSeBuilderDraft.id,
            recipient_nrp: String(m?.nrp || '').trim(),
            recipient_nama: cleanNama || String(m?.nama || '').trim(),
            recipient_jabatan: String(m?.jabatan || '').trim(),
            item_note: note,
            status: 'belum',
            taken_by_nrp: '',
            taken_by_name: '',
            is_taken_by_other: false,
            taken_at: null,
            evidence_url: '',
            evidence_drive_url: '',
            evidence_file_id: '',
            evidence_media_code: '',
            sort_order: formSeBuilderDraft.items.length,
            created_at: nowIso,
            updated_at: nowIso
        });
        added++;
    });

    formSeBuilderMpSelected.clear();
    renderFormSeBuilderPickerBody();
    renderFormSeBuilderItemsList();
    if (added > 0 && typeof showToast === 'function') showToast(`${added} nama ditambahkan ke daftar penerima.`, 'success');
}
window.addSelectedMpToFormSeDraft = addSelectedMpToFormSeDraft;

function processFormSeBulkPaste() {
    if (!formSeBuilderDraft) return;
    const ta = document.getElementById('fse-paste-bulk-text');
    const raw = String(ta?.value || '').trim();
    if (!raw) return;

    const existingKeys = new Set(formSeBuilderDraft.items.map(it => normalizeFormSeNrpKey(it.recipient_nrp) || normalizeFormSeNameKey(it.recipient_nama)));
    const lines = raw.replace(/\r\n/g, '\n').split('\n').map(l => l.trim()).filter(Boolean);
    const nowIso = new Date().toISOString();
    let added = 0;

    lines.forEach(line => {
        const parts = line.includes('\t')
            ? line.split('\t').map(s => s.trim())
            : (line.includes('|') ? line.split('|').map(s => s.trim()) : [line]);

        let nrp = '';
        let nama = '';
        let jabatan = '';
        let note = '';

        if (parts.length === 1) {
            const byNrp = lookupFormSeManpowerByNrp(parts[0]);
            if (byNrp) {
                nrp = byNrp.nrp;
                nama = byNrp.nama;
                jabatan = byNrp.jabatan;
            } else {
                const byName = lookupFormSeManpowerByName(parts[0]);
                if (byName) {
                    nrp = byName.nrp;
                    nama = byName.nama;
                    jabatan = byName.jabatan;
                } else {
                    nama = parts[0];
                }
            }
        } else {
            const firstLooksNrp = /^[A-Z0-9]{5,12}$/i.test(parts[0]) && /\d{4,}/.test(parts[0]);
            if (firstLooksNrp) {
                nrp = parts[0];
                nama = parts[1] || '';
                note = parts.slice(2).filter(Boolean).join(' - ');
                const byNrp = lookupFormSeManpowerByNrp(nrp);
                if (byNrp) {
                    nrp = byNrp.nrp;
                    if (!nama) nama = byNrp.nama;
                    jabatan = byNrp.jabatan;
                }
            } else {
                nama = parts[0];
                const secondLooksNrp = parts[1] && /^[A-Z0-9]{5,12}$/i.test(parts[1]) && /\d{4,}/.test(parts[1]);
                if (secondLooksNrp) {
                    nrp = parts[1];
                    note = parts.slice(2).filter(Boolean).join(' - ');
                } else {
                    note = parts.slice(1).filter(Boolean).join(' - ');
                }
                const matched = (nrp && lookupFormSeManpowerByNrp(nrp)) || lookupFormSeManpowerByName(nama);
                if (matched) {
                    nrp = matched.nrp;
                    nama = matched.nama;
                    jabatan = matched.jabatan;
                }
            }
        }

        if (!nama) return;
        const key = normalizeFormSeNrpKey(nrp) || normalizeFormSeNameKey(nama);
        if (existingKeys.has(key)) return;
        existingKeys.add(key);

        formSeBuilderDraft.items.push({
            id: generateFormSeId('fsei'),
            form_id: formSeBuilderDraft.id,
            recipient_nrp: nrp,
            recipient_nama: nama,
            recipient_jabatan: jabatan,
            item_note: note,
            status: 'belum',
            taken_by_nrp: '',
            taken_by_name: '',
            is_taken_by_other: false,
            taken_at: null,
            evidence_url: '',
            evidence_drive_url: '',
            evidence_file_id: '',
            evidence_media_code: '',
            sort_order: formSeBuilderDraft.items.length,
            created_at: nowIso,
            updated_at: nowIso
        });
        added++;
    });

    if (ta) ta.value = '';
    renderFormSeBuilderItemsList();
    if (typeof showToast === 'function') {
        showToast(added > 0 ? `${added} nama berhasil diproses ke daftar penerima.` : 'Tidak ada nama baru ditambahkan (duplikat/kosong).', added > 0 ? 'success' : 'info');
    }
}
window.processFormSeBulkPaste = processFormSeBulkPaste;

function onFormSeManualNrpInput(rawVal) {
    const found = lookupFormSeManpowerByNrp(rawVal);
    const namaEl = document.getElementById('fse-manual-nama');
    if (found && namaEl) {
        namaEl.value = found.nama;
    }
}
window.onFormSeManualNrpInput = onFormSeManualNrpInput;

function addManualItemToFormSeDraft() {
    if (!formSeBuilderDraft) return;
    const nrpEl = document.getElementById('fse-manual-nrp');
    const namaEl = document.getElementById('fse-manual-nama');
    const noteEl = document.getElementById('fse-manual-note');
    let nrp = String(nrpEl?.value || '').trim();
    let nama = String(namaEl?.value || '').trim();
    const note = String(noteEl?.value || '').trim();
    let jabatan = '';

    const matched = (nrp && lookupFormSeManpowerByNrp(nrp)) || (nama && lookupFormSeManpowerByName(nama));
    if (matched) {
        nrp = matched.nrp;
        if (!nama) nama = matched.nama;
        jabatan = matched.jabatan;
    }
    if (!nama) {
        if (typeof showToast === 'function') showToast('Nama penerima wajib diisi.', 'error');
        return;
    }

    const nowIso = new Date().toISOString();
    formSeBuilderDraft.items.push({
        id: generateFormSeId('fsei'),
        form_id: formSeBuilderDraft.id,
        recipient_nrp: nrp,
        recipient_nama: nama,
        recipient_jabatan: jabatan,
        item_note: note,
        status: 'belum',
        taken_by_nrp: '',
        taken_by_name: '',
        is_taken_by_other: false,
        taken_at: null,
        evidence_url: '',
        evidence_drive_url: '',
        evidence_file_id: '',
        evidence_media_code: '',
        sort_order: formSeBuilderDraft.items.length,
        created_at: nowIso,
        updated_at: nowIso
    });

    if (nrpEl) nrpEl.value = '';
    if (namaEl) namaEl.value = '';
    if (noteEl) noteEl.value = '';
    renderFormSeBuilderItemsList();
}
window.addManualItemToFormSeDraft = addManualItemToFormSeDraft;

function updateFormSeDraftItemNote(idx, val) {
    if (!formSeBuilderDraft || !formSeBuilderDraft.items[idx]) return;
    formSeBuilderDraft.items[idx].item_note = String(val || '').trim();
}
window.updateFormSeDraftItemNote = updateFormSeDraftItemNote;

function removeFormSeDraftItem(idx) {
    if (!formSeBuilderDraft || !formSeBuilderDraft.items[idx]) return;
    const target = formSeBuilderDraft.items[idx];
    const label = target.recipient_nama || target.recipient_nrp || 'penerima ini';
    const performRemove = () => {
        if (!formSeBuilderDraft || !formSeBuilderDraft.items[idx]) return;
        formSeBuilderDraft.items.splice(idx, 1);
        renderFormSeBuilderItemsList();
        if (formSeBuilderTab === 'manpower') renderFormSeBuilderPickerBody();
    };
    if (typeof openFormSeConfirmDialog === 'function') {
        openFormSeConfirmDialog({
            title: 'Hapus Penerima dari Daftar?',
            message: `Hapus "${label}" dari daftar penerima form ini?`,
            confirmLabel: 'Ya, Hapus',
            cancelLabel: 'Batal',
            danger: true,
            onConfirm: performRemove
        });
    } else if (window.confirm(`Hapus "${label}" dari daftar penerima form ini?`)) {
        performRemove();
    }
}
window.removeFormSeDraftItem = removeFormSeDraftItem;

function clearUnclaimedFormSeDraftItems() {
    if (!formSeBuilderDraft) return;
    const unclaimedCount = formSeBuilderDraft.items.filter(it => it.status !== 'sudah').length;
    if (!unclaimedCount) return;
    const performClear = () => {
        if (!formSeBuilderDraft) return;
        formSeBuilderDraft.items = formSeBuilderDraft.items.filter(it => it.status === 'sudah');
        renderFormSeBuilderItemsList();
        if (formSeBuilderTab === 'manpower') renderFormSeBuilderPickerBody();
    };
    if (typeof openFormSeConfirmDialog === 'function') {
        openFormSeConfirmDialog({
            title: 'Bersihkan Daftar Belum Diambil?',
            message: `Hapus ${unclaimedCount} penerima yang belum mengambil dari daftar form ini?`,
            confirmLabel: 'Ya, Bersihkan',
            cancelLabel: 'Batal',
            danger: true,
            onConfirm: performClear
        });
    } else if (window.confirm(`Hapus ${unclaimedCount} penerima yang belum mengambil dari daftar form ini?`)) {
        performClear();
    }
}
window.clearUnclaimedFormSeDraftItems = clearUnclaimedFormSeDraftItems;

function renderFormSeBuilderItemsList() {
    const host = document.getElementById('fse-builder-items-host');
    if (!host || !formSeBuilderDraft) return;

    const countEl = document.getElementById('fse-builder-count');
    const footerCountEl = document.getElementById('fse-builder-footer-count');
    if (countEl) countEl.textContent = String(formSeBuilderDraft.items.length);
    if (footerCountEl) footerCountEl.textContent = String(formSeBuilderDraft.items.length);

    const isDark = document.documentElement.getAttribute('data-pantau-theme') === 'obsidian-glass';
    const cardBorder = isDark ? 'rgba(255, 255, 255, 0.12)' : '#E2E8F0';
    const titleColor = isDark ? '#F5F5F7' : '#0F172A';
    const subColor = isDark ? '#A1A1AA' : '#64748B';
    const inputBg = isDark ? 'rgba(18, 18, 22, 0.9)' : '#FFFFFF';

    if (!formSeBuilderDraft.items.length) {
        host.innerHTML = `<p class="p-6 text-center text-[11.5px]" style="color:${subColor};">Belum ada nama penerima. Pilih dari Manpower, Paste dari Excel, atau Input Manual di atas.</p>`;
        return;
    }

    host.innerHTML = formSeBuilderDraft.items.map((it, idx) => `
        <div class="px-3.5 py-2 flex items-center justify-between gap-2 text-xs">
            <div class="min-w-0 flex-1">
                <div class="flex items-center gap-1.5">
                    <span class="font-mono text-[10px]" style="color:${subColor};">${idx + 1}.</span>
                    <span class="font-bold truncate" style="color:${titleColor};">${escapeHtml(it.recipient_nama)}</span>
                    ${it.status === 'sudah' ? `<span class="px-1.5 py-0.5 rounded text-[9px] font-bold bg-emerald-100 text-emerald-700 shrink-0">Sudah Diambil</span>` : ''}
                </div>
                <p class="text-[10px] font-mono pl-4" style="color:${subColor};">${escapeHtml(it.recipient_nrp || '-')}${it.recipient_jabatan ? ' • ' + escapeHtml(it.recipient_jabatan) : ''}</p>
            </div>
            <input type="text" value="${escapeHtml(it.item_note || '')}" onchange="updateFormSeDraftItemNote(${idx}, this.value)"
                placeholder="Ket. item"
                class="w-28 sm:w-36 px-2 py-1 rounded-lg text-[11px] focus:outline-none"
                style="background:${inputBg};border:1px solid ${cardBorder};color:${titleColor};">
            <button type="button" onclick="removeFormSeDraftItem(${idx})" title="Hapus"
                class="w-7 h-7 rounded-lg text-gray-400 hover:text-red-500 flex items-center justify-center shrink-0 cursor-pointer">
                <i class="fa-solid fa-xmark text-xs"></i>
            </button>
        </div>
    `).join('');
}

async function saveFormSeBuilderDraft() {
    if (_formSeSavingBuilder || !formSeBuilderDraft || !isFormSeAdmin()) return;
    syncFormSeBuilderHeaderFromDom();

    const judul = String(formSeBuilderDraft.judul || '').trim();
    if (!judul) {
        if (typeof showToast === 'function') showToast('Judul Form wajib diisi.', 'error');
        document.getElementById('fse-b-judul')?.focus();
        return;
    }

    const actor = getFormSeLoginActor();
    const nowIso = new Date().toISOString();
    const existing = formSeState.find(f => f.id === formSeBuilderDraft.id);

    const saveBtnPre = document.getElementById('btn-fse-builder-save');
    const cancelBtnPre = document.getElementById('btn-fse-builder-cancel');
    let nextPhotoCode = formSeBuilderDraft.removeExistingPhoto ? '' : String(formSeBuilderDraft.photo_media_code || '');
    let nextPhotoUrl = formSeBuilderDraft.removeExistingPhoto ? '' : String(formSeBuilderDraft.photo_url || '');
    let nextPhotoFileId = formSeBuilderDraft.removeExistingPhoto ? '' : String(formSeBuilderDraft.photo_drive_file_id || '');
    let nextPhotoName = formSeBuilderDraft.removeExistingPhoto ? '' : String(formSeBuilderDraft.photo_name || '');
    const oldPhotoFileId = existing ? String(existing.photo_drive_file_id || '') : '';
    const oldPhotoCode = existing ? String(existing.photo_media_code || '') : '';

    if (formSeBuilderDraft.pendingPhoto) {
        _formSeSavingBuilder = true;
        if (saveBtnPre) {
            saveBtnPre.disabled = true;
            saveBtnPre.style.opacity = '0.75';
            saveBtnPre.innerHTML = '<i class="fa-solid fa-spinner fa-spin text-[11px]"></i><span>Mengunggah Foto ke Drive...</span>';
        }
        if (cancelBtnPre) cancelBtnPre.disabled = true;
        try {
            if (typeof isGasConfigured !== 'function' || !isGasConfigured() || typeof uploadMediaToGas !== 'function') {
                throw new Error('Konfigurasi Google Drive (GAS) belum tersedia.');
            }
            const safeSlug = String(judul || 'FormSE').replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 32);
            const uploadFileName = `Banner_${safeSlug}_${Date.now()}.jpg`;
            const gasRes = await uploadMediaToGas({
                module: 'FORM_SE',
                refId: formSeBuilderDraft.id,
                nrp: actor.nrp || 'ADMIN',
                label: `Banner Form SE - ${judul}`,
                fileName: uploadFileName,
                mimeType: 'image/jpeg',
                dataUrl: formSeBuilderDraft.pendingPhoto.dataUrl
            });
            if (!gasRes || (!gasRes.viewUrl && !gasRes.driveUrl && !gasRes.fileId)) {
                throw new Error('Upload foto ke Google Drive gagal.');
            }
            nextPhotoCode = String(gasRes.mediaCode || '').trim();
            nextPhotoUrl = String(gasRes.viewUrl || gasRes.driveUrl || '').trim();
            nextPhotoFileId = String(gasRes.fileId || '').trim();
            nextPhotoName = String(formSeBuilderDraft.pendingPhoto.fileName || uploadFileName).trim();

            if ((oldPhotoFileId || oldPhotoCode) && typeof deleteMediaFromGas === 'function') {
                deleteMediaFromGas({ fileId: oldPhotoFileId, mediaCode: oldPhotoCode }).catch(() => { });
            }
        } catch (uploadErr) {
            _formSeSavingBuilder = false;
            if (saveBtnPre) {
                saveBtnPre.disabled = false;
                saveBtnPre.style.opacity = '1';
                saveBtnPre.innerHTML = formSeBuilderDraft.isEdit ? 'Simpan Perubahan' : 'Buat Form SE';
            }
            if (cancelBtnPre) cancelBtnPre.disabled = false;
            if (typeof showToast === 'function') {
                showToast(uploadErr?.message || 'Gagal mengunggah foto ke Google Drive.', 'error');
            }
            return;
        }
    } else if (formSeBuilderDraft.removeExistingPhoto && (oldPhotoFileId || oldPhotoCode) && typeof deleteMediaFromGas === 'function') {
        deleteMediaFromGas({ fileId: oldPhotoFileId, mediaCode: oldPhotoCode }).catch(() => { });
    }

    const formObj = {
        id: formSeBuilderDraft.id,
        judul,
        deskripsi: String(formSeBuilderDraft.deskripsi || '').trim(),
        nama_barang: String(formSeBuilderDraft.nama_barang || '').trim(),
        kategori: 'Pengambilan Barang',
        form_type: 'pengambilan',
        schema_json: [],
        settings_json: {},
        status: formSeBuilderDraft.status === 'closed' ? 'closed' : 'open',
        show_on_beranda: Boolean(formSeBuilderDraft.show_on_beranda),
        photo_media_code: nextPhotoCode,
        photo_url: nextPhotoUrl,
        photo_drive_file_id: nextPhotoFileId,
        photo_name: nextPhotoName,
        created_by: existing ? existing.created_by : actor.nama,
        created_by_nrp: existing ? existing.created_by_nrp : actor.nrp,
        updated_by: actor.nama,
        created_at: existing ? existing.created_at : nowIso,
        updated_at: nowIso
    };

    const seenIds = new Set();
    const nextItems = [];
    formSeBuilderDraft.items.forEach((it, idx) => {
        const norm = normalizeFormSeItemRow({
            ...it,
            id: (it?.id && !seenIds.has(String(it.id))) ? String(it.id) : generateFormSeId('fsei'),
            form_id: formObj.id,
            sort_order: idx,
            updated_at: nowIso
        });
        if (!norm || seenIds.has(norm.id)) return;
        seenIds.add(norm.id);
        nextItems.push(norm);
    });

    const nextIdSet = new Set(nextItems.map(it => it.id));
    const deletedItemIds = (formSeBuilderDraft.originalItemIds || []).filter(id => !nextIdSet.has(id));

    const fIdx = formSeState.findIndex(f => f.id === formObj.id);
    if (fIdx >= 0) formSeState[fIdx] = formObj;
    else formSeState.unshift(formObj);

    formSeItemsState = formSeItemsState.filter(it => it.form_id !== formObj.id).concat(nextItems);
    saveFormSeCacheLocal();

    const wasEdit = formSeBuilderDraft.isEdit;
    const savedId = formObj.id;
    const saveBtn = document.getElementById('btn-fse-builder-save');
    const cancelBtn = document.getElementById('btn-fse-builder-cancel');

    _formSeSavingBuilder = true;
    if (saveBtn) {
        saveBtn.disabled = true;
        saveBtn.style.opacity = '0.75';
        saveBtn.innerHTML = `<i class="fa-solid fa-spinner fa-spin text-[11px]"></i><span>Menyimpan (0/${nextItems.length})...</span>`;
    }
    if (cancelBtn) cancelBtn.disabled = true;

    let res = { ok: false, localOnly: true };
    try {
        res = await pushFormSeHeaderAndItemsToSupabase(formObj, nextItems, deletedItemIds, (done, total) => {
            if (saveBtn) {
                saveBtn.innerHTML = `<i class="fa-solid fa-spinner fa-spin text-[11px]"></i><span>Menyimpan (${done}/${total})...</span>`;
            }
        });
    } finally {
        _formSeSavingBuilder = false;
    }

    closeFormSeBuilderModal(true);
    formSeActiveId = savedId;
    refreshAllFormSeViews();

    if (typeof showToast === 'function') {
        if (res.ok) {
            showToast(
                wasEdit
                    ? `Form "${judul}" diperbarui (${nextItems.length} penerima tersimpan ke cloud).`
                    : `Form "${judul}" berhasil dibuat (${nextItems.length} penerima tersimpan ke cloud).`,
                'success'
            );
        } else if (res.localOnly) {
            showToast(wasEdit ? `Form "${judul}" diperbarui secara lokal.` : `Form "${judul}" berhasil dibuat secara lokal.`, 'success');
        } else {
            const errMsg = _formSeCloudTableMissing
                ? 'Form tersimpan lokal. Jalankan supabase/setup_form_se.sql untuk sinkronisasi cloud.'
                : `Form tersimpan lokal (${nextItems.length} penerima), namun sinkron cloud terkendala. Klik Edit lalu Simpan Perubahan untuk mencoba ulang.`;
            showToast(errMsg, 'error');
        }
    }
}
window.saveFormSeBuilderDraft = saveFormSeBuilderDraft;

function initFormSeModule() {
    ensureFormSeLoaded();
    ensureFormSeDom();
    ensureFormSeDateAutoRefreshWatcher();
    ensureFormSeRealtimeSyncWatchers();
    updateFormSeSidebarBadge();
    if (document.getElementById('informasi-list-container')) {
        const q = (document.getElementById('info-search')?.value || '').trim().toLowerCase();
        renderBerandaFormSeCards(q);
    }
    if (typeof currentSection !== 'undefined' && currentSection === 'form-se') {
        renderFormSeSection();
    }
    if (typeof isSupabaseConfigured === 'function' && isSupabaseConfigured() && !_formSeBootPullTriggered) {
        _formSeBootPullTriggered = true;
        pullFormSeDeltaFromSupabase({ bypassCooldown: true }).catch(() => { });
    }
}
window.initFormSeModule = initFormSeModule;

if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => {
            initFormSeModule();
            setTimeout(initFormSeModule, 180);
        });
    } else {
        initFormSeModule();
        setTimeout(initFormSeModule, 180);
    }
}
