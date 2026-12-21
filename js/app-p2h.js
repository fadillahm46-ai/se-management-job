/* =====================================================================
 * PANTAU SE — MODUL P2H SIAGA (PEMERIKSAAN PERAWATAN HARIAN)
 * - Menu "P2H Siaga" khusus Jabatan Operator & Driver Elf di tab Cari
 * - 7 Template Resmi PPA (TH, FL, LT, CT, EX, DZ, TS)
 * - Auto-filter GL bertugas sesuai Roster harian & Shift
 * - Auto-status: SIAP OPERASI / SIAP OPERASI BERSYARAT / TIDAK SIAP OPERASI
 * - Pratinjau Dokumen Resmi + Download PDF A4
 * - Menu "P2H" untuk GL & Admin di Utilitas & Operasi Unit (1-klik Approve)
 * - Sinkronisasi Supabase (tabel p2h_siaga) + Cache Lokal + Realtime
 * ===================================================================== */

const P2H_STORAGE_KEY = 'pantau_se_p2h_siaga_v1';

const P2H_TEMPLATES = {
    TH: {
        key: 'TH',
        title: 'CRANE TRUCK (TH)',
        shortLabel: 'Telehandler (TH)',
        docNo: 'PPA-F-SHE-240-ROT',
        revisi: '01',
        effectiveDate: '27 May 2020',
        items: [
            'Bahan Bakar', 'Air Radiator', 'Air Accu', 'Oli Mesin', 'Oli Transmisi',
            'Kebersihan Engine', 'Oil Brake', 'Grease', 'Kondisi Ban & Baut', 'APAR',
            'Kerusakan akibat insiden', 'Oil Hydraulic', 'V Belt (Tali Kipas)', 'Air Cleaner', 'Kabin',
            'Service Meter', 'Kaca Spion', 'Klakson', 'Wiper', 'Lampu Depan',
            'Lampu Belakang', 'Lampu Sign', 'Lampu Rotary', 'Sistem Kemudi', 'Rem Parkir',
            'Hydraulic Control Valve', 'Hydraulic Pump', 'PTO', 'Telescopic Arm', 'Wire Sling',
            'Fungsi Lift Interlock', 'Fungsi Travel Interlock', 'Fungsi Mast', 'Tyre Handler', 'Attachment',
            'Sticker Commissioning Aktif'
        ]
    },
    FL: {
        key: 'FL',
        title: 'FORK LIFT (FL)',
        shortLabel: 'Forklift (FL)',
        docNo: 'PPA-BIB-F-SHE-85Q',
        revisi: '01',
        effectiveDate: '27 May 2020',
        items: [
            'APAR', 'Tekanan ban', 'Oli Engine', 'Oli Hydraulic', 'Oli Transmisi',
            'Sistem LOTO', 'Safety Belt', 'Break System/Parking Break', 'Steering System', 'Klakson',
            'Alarm Mundur', 'Lampu Kerja', 'Rotary', 'Sign/Hazard', 'Spion',
            'Indicator Battery', 'Oli Rem', 'Oli Steering', 'Air Radiator', 'Air Battery',
            'Baut Roda', 'Fork', 'Backrest', 'Chain/Rantai', 'Mast',
            'Cek Fungsi', 'Indicator Lift Interlock warning', 'Nomor Unit', 'Indicator Engine Oil Pressure', 'Indicator Maintenance',
            'Stiker Commissioning Aktif'
        ]
    },
    LT: {
        key: 'LT',
        title: 'LUBE TRUCK (LT)',
        shortLabel: 'Lube / Water Truck (LT/WT)',
        docNo: 'PPA-F-SHE-24h-R1L',
        revisi: '01',
        effectiveDate: '27 May 2020',
        items: [
            'Bahan Bakar', 'Air Radiator', 'Air Accu', 'Oli Mesin', 'Oli Transmisi',
            'Oli Hidrolik', 'Oli Brake', 'Grease', 'Kondisi Ban dan Baut', 'APAR',
            'Kebersihan Engine', 'Kerusakan akibat insiden', 'V Belt (Tali Kipas)', 'Gardan/Differential', 'Radio Rig',
            'Alarm Mundur', 'Kaca Spion', 'Klakson', 'Safety Belt', 'Lampu Depan',
            'Lampu Belakang', 'Lampu Sign', 'Lampu Rotary', 'Sistem Kemudi', 'Rem Parkir',
            'Air Cleaner', 'Selang Pengisian', 'Kabin', 'Service Meter', 'Wiper',
            'Tangki', 'Tangga naik keunit', 'Sling (FT)', 'Radio Tangan (FT)', 'Hook (FT)',
            'Emergency Stop', 'Safety Cone', 'Wheel Chock', 'Stiker Commissioning Aktif'
        ]
    },
    WT: {
        key: 'WT',
        title: 'WATER TRUCK (WT)',
        shortLabel: 'Water Truck (WT)',
        docNo: 'PPA-F-SHE-24g-RO',
        revisi: '01',
        effectiveDate: '27 May 2020',
        items: [
            'Bahan Bakar', 'Air Radiator', 'Air Accu', 'Oil Mesin', 'Oil Transmisi',
            'Kebersihan Engine', 'Kondisi baut tangki air', 'Oil Brake', 'Grease', 'Kondisi Ban dan Baut',
            'APAR', 'Kerusakan akibat insident', 'Oil Hydraulic', 'Floating Switch System', 'V Belt (Tali Kipas)',
            'Air Cleaner', 'Gardan/Differential', 'Radio', 'Kaca Spion', 'Alarm Mundur',
            'Safety Belt', 'Lampu Depan', 'Lampu Belakang', 'Lampu Belok/Sign', 'Lampu Rotary',
            'Sistem Kemudi', 'Rem Parkir', 'Emergency Stop', 'Kabin', 'Tangki Air',
            'Pipa Sprayer', 'Pompa Sprayer', 'Service Meter', 'Klakson', 'Wiper',
            'Water Canon', 'Nozzle', 'Gun Sprayer', 'Selang', 'Tangga naik keunit',
            'Lubang Tangki Air', 'Lubang Man Hole', 'Wheel Chock', 'Safety Cone', 'Stiker Commissioning Aktif',
            'Kamera Mundur'
        ]
    },
    CT: {
        key: 'CT',
        title: 'CRANE TRUCK (CT)',
        shortLabel: 'Crane Truck (CT)',
        docNo: 'PPA-F-SHE-240-RO',
        revisi: '01',
        effectiveDate: '27 May 2020',
        items: [
            'BAN', 'KABIN', 'LAMPU ROTARY', 'KACA SPION', 'RADIO/ANTENA',
            'PER & SPRING', 'AIR RADIATOR', 'WIPER', 'FAN BELT', 'BATTERY',
            'LAMPU DEPAN', 'SEIN KIRI-KANAN', 'LAMPU SERI BLK', 'LAMPU REM', 'LAMPU MUNDUR',
            'ALARM MUNDUR', 'APAR', 'KOTAK P3K', 'REM', 'HAND REM',
            'KLAKSON', 'SAFETY BELT', 'SIM-PER', 'PENGAMAN SOLAR', 'HYDRAULIC CONTROL VALVE',
            'OUTRIGGER', 'HYDRAULIC PUMP', 'DRIVE SHAFT PTO', 'POWER TAKE OFF', 'TELESCOPIC ARM',
            'TELESCOPIC CYLINDER', 'HOOK', 'MOUNTING CRANE', 'TYRE HANDLER', 'LEVEL OIL HYDRAULIC',
            'FAN COOLING', 'WEEBING SLING', 'LIFTING CHAIN', 'LIFTING WIRE SLING', 'SAFETY CONE',
            'WHEEL CHOCK', 'KAMERA MUNDUR'
        ]
    },
    EX: {
        key: 'EX',
        title: 'EXCAVATOR (EX)',
        shortLabel: 'Excavator (EX)',
        docNo: 'PPA-F-SHE-24a-R1',
        revisi: '01',
        effectiveDate: '27 May 2020',
        items: [
            'Air Accu', 'Oil Mesin', 'Oil Hidrolik', 'Oil Swing', 'Grease',
            'APAR', 'Kebersihan Engine', 'Kerusakan akibat insident', 'V Belt (Tali Kipas)', 'Safety Belt',
            'Radio', 'Hose', 'Lampu Kerja', 'Klakson', 'Wiper',
            'Lampu Rotary', 'Kaca Spion', 'Bucket', 'Teeth Bucket', 'Alarm mundur',
            'Sproket', 'Pin Bucket', 'Boom', 'Boom Cylinder', 'Arm',
            'Arm Cylinder', 'Carrier Roller', 'Track Roller', 'Track Shoe', 'Monitor Panel',
            'Kabin', 'Air Cleaner', 'Front Idler', 'Fire Suppression Indicator', 'Emergency Stop',
            'Fire Suppression System', 'Wing Shroud/Side Cutter', 'Protector Bucket Depan', 'Protector Punggung Bucket', 'Stiker Commissioning Aktif',
            'Indicator Battary Solar Cell', 'Cutting Plate (Jika Excavator terpasang Plate pada Punggung Bucket)', 'Cutting Tooth (Jika Excavator terpasang Plate pada Punggung Bucket)', 'Layar Hexagon', 'Akses Tangga',
            'A/C System', 'Pompa Hyd, Ctr Valve, Swing & Final Drive', 'Travel Pad & Joy Stick'
        ]
    },
    DZ: {
        key: 'DZ',
        title: 'BULLDOZER (DZ)',
        shortLabel: 'Bulldozer (DZ)',
        docNo: 'PPA-F-SHE-24d-R1',
        revisi: '01',
        effectiveDate: '27 May 2020',
        items: [
            'Bahan Bakar', 'Air Radiator', 'Air Accu', 'Oil Mesin', 'Oil Hidrolik',
            'Oil Transmisi', 'Grease', 'APAR', 'Kebersihan Engine', 'Kerusakan akibat accident',
            'Shank Ripper', 'Shank Ripper Protector', 'Point Ripper', 'Pin Ripper', 'Hose',
            'Radio', 'Lampu Kerja', 'Lampu Rotary', 'Sistem Kemudi', 'Safety Belt',
            'Brake', 'Blade Cylinder', 'Cutting Edge/End Bit', 'Carrier Roller', 'Track Roller',
            'Track Shoe', 'V Belt (Tali Kipas)', 'Air Cleaner', 'Kabin', 'Service Meter',
            'Klakson', 'Wiper', 'Blade', 'Spion', 'ROPS',
            'Alarm Mundur', 'Emergency Stop', 'Safety Cone', 'Fire Suppression System', 'Stiker Commissioning Aktif'
        ]
    },
    TS: {
        key: 'TS',
        title: 'TRUCK SUPPORT (TS)',
        shortLabel: 'Truck Support / Elf (TS)',
        docNo: 'PPA-BIB-F-SHE-29Z',
        revisi: '01',
        effectiveDate: '20 Jul 2020',
        items: [
            'Klakson', 'Seatbelt (Sabuk Pengaman)', 'Rem (Break)', 'Permukaan ban', 'Radio Komunikasi',
            'Lampu Depan, Belakang, Rem & Sein', 'Baut Roda', 'Bendera Buggy Whip', 'Double Gardan', 'Steering',
            'Alarm Mundur', 'Speedometer & Panel Elektronik', 'Van Belt', 'Kaca Spion', 'Level Oil',
            'Air Conditioner (AC)', 'Wipper & Air Wipper', 'Air Radiator', 'Level Minyak Rem', 'Titik Penarikan Kendaraan',
            'Batery', 'Lampu Rotary', 'Kotak P3K', 'APAR', 'Safety Cone',
            'Kunci Roda', 'Dongkrak', 'Sticker Commissioining Aktif'
        ]
    }
};

let p2hRecordsState = [];
let p2hRecordsLoaded = false;
let p2hSiagaViewActive = false;
let p2hSiagaSubMode = 'form'; // 'form' | 'status'
let p2hDraftState = null;
let p2hEditingRecordId = null;

function ensureP2hRecordsLoaded() {
    if (p2hRecordsLoaded) return;
    p2hRecordsLoaded = true;
    try {
        const raw = localStorage.getItem(P2H_STORAGE_KEY);
        if (raw) {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) p2hRecordsState = parsed;
        }
    } catch (_) { /* abaikan */ }
}

function saveP2hRecordsLocal() {
    try {
        localStorage.setItem(P2H_STORAGE_KEY, JSON.stringify(p2hRecordsState));
    } catch (_) { /* abaikan */ }
}

function getP2hTodayIso() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

function getP2hNowTimeStr() {
    const now = new Date();
    return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
}

function getP2hDefaultShift() {
    const hr = new Date().getHours();
    return (hr >= 6 && hr < 18) ? 1 : 2;
}

function formatP2hDateDisplay(iso) {
    const s = String(iso || '').trim();
    if (!s) return '-';
    const d = new Date(`${s}T00:00:00`);
    if (isNaN(d.getTime())) return s;
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return `${String(d.getDate()).padStart(2, '0')} ${months[d.getMonth()]} ${d.getFullYear()}`;
}

const P2H_AUTO_REJECT_SHIFT1_HOUR = 15; // Maks. 15:00 WITA (Shift I / Siang)
const P2H_AUTO_REJECT_SHIFT2_HOUR = 3;  // Maks. 03:00 WITA (Shift II / Malam)
let _p2hAutoRejectSyncInFlight = false;

function addDaysToIsoDate(isoDate, deltaDays) {
    const s = String(isoDate || '').trim().slice(0, 10);
    const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return s;
    const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + Number(deltaDays || 0)));
    if (isNaN(dt.getTime())) return s;
    return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

function extractP2hSubmitHourWita(rec) {
    const jamStr = String(rec?.jam || '').trim();
    const jm = jamStr.match(/^(\d{1,2}):(\d{2})/);
    if (jm) {
        const hh = parseInt(jm[1], 10);
        if (!isNaN(hh) && hh >= 0 && hh <= 23) return hh;
    }
    const createdStr = String(rec?.createdAt || rec?.created_at || '').trim();
    if (createdStr) {
        const ms = Date.parse(createdStr);
        if (!isNaN(ms)) {
            const witaDate = new Date(ms + 8 * 3600 * 1000);
            return witaDate.getUTCHours();
        }
    }
    return null;
}

function getP2hApprovalDeadlineMs(rec) {
    if (!rec) return null;
    const tgl = String(rec.tanggal || '').trim().slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(tgl)) return null;
    const shiftNum = Number(rec.shift) === 2 ? 2 : 1;
    if (shiftNum === 2) {
        const submitHour = extractP2hSubmitHourWita(rec);
        const deadlineDate = (submitHour !== null && submitHour < 12) ? tgl : addDaysToIsoDate(tgl, 1);
        const ms = Date.parse(`${deadlineDate}T${String(P2H_AUTO_REJECT_SHIFT2_HOUR).padStart(2, '0')}:00:00+08:00`);
        return isNaN(ms) ? null : ms;
    }
    const ms = Date.parse(`${tgl}T${String(P2H_AUTO_REJECT_SHIFT1_HOUR).padStart(2, '0')}:00:00+08:00`);
    return isNaN(ms) ? null : ms;
}

function isP2hApprovalExpired(rec, nowMs = Date.now()) {
    if (!rec) return false;
    if (String(rec.approvalStatus || 'PENDING').toUpperCase() !== 'PENDING') return false;
    const deadlineMs = getP2hApprovalDeadlineMs(rec);
    return deadlineMs !== null && nowMs >= deadlineMs;
}
window.isP2hApprovalExpired = isP2hApprovalExpired;

function isP2hAutoRejectedRecord(rec) {
    if (!rec) return false;
    return String(rec.approvalStatus || '').toUpperCase() === 'REJECTED'
        && /^Auto Reject/i.test(String(rec.approvedBy || '').trim());
}

function enforceP2hAutoRejectExpired({ syncCloud = true, rerender = true } = {}) {
    ensureP2hRecordsLoaded();
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const expiredRecs = [];

    p2hRecordsState.forEach(rec => {
        if (!isP2hApprovalExpired(rec, nowMs)) return;
        const shiftNum = Number(rec.shift) === 2 ? 2 : 1;
        rec.approvalStatus = 'REJECTED';
        rec.approvedBy = shiftNum === 2 ? 'Auto Reject (> 03:00 WITA)' : 'Auto Reject (> 15:00 WITA)';
        rec.approvedAt = nowIso;
        rec.updatedAt = nowIso;
        expiredRecs.push(rec);
    });

    if (!expiredRecs.length) return 0;

    saveP2hRecordsLocal();

    if (
        syncCloud
        && !_p2hAutoRejectSyncInFlight
        && typeof isSupabaseConfigured === 'function' && isSupabaseConfigured()
        && typeof supabaseUpsert === 'function'
    ) {
        const payloads = expiredRecs.map(toP2hDbPayload);
        _p2hAutoRejectSyncInFlight = true;
        supabaseUpsert('p2h_siaga', payloads, 'id', { returnData: false, keepalive: true })
            .then(() => {
                if (typeof emitPantauRealtimeBroadcast === 'function') {
                    payloads.forEach(p => emitPantauRealtimeBroadcast('p2h_siaga', 'UPSERT', p));
                }
                const activeScope = buildP2hSyncScope();
                if (activeScope) advanceP2hSyncWatermark(activeScope.scopeKey, expiredRecs);
            })
            .catch(err => {
                console.warn('Sinkron batch auto-reject p2h_siaga gagal:', err);
            })
            .finally(() => {
                _p2hAutoRejectSyncInFlight = false;
            });
    }

    if (rerender) {
        refreshP2hActiveViews();
    }
    return expiredRecs.length;
}
window.enforceP2hAutoRejectExpired = enforceP2hAutoRejectExpired;

function getP2hOperatorProfile() {
    const prof = (typeof getActiveUserProfile === 'function') ? getActiveUserProfile() : null;
    const team = (typeof getManpowerTeamInfo === 'function') ? getManpowerTeamInfo() : null;
    const jabatan = String(team?.jabatan || prof?.jabatan || '').trim();
    const nrp = String(team?.nrp || prof?.nrp || '').trim();
    const nama = String(team?.nama || prof?.nama || '').trim();
    const role = (typeof getNormalizedAccessRole === 'function') ? getNormalizedAccessRole() : 'karyawan';
    const canon = (typeof normalizeJabatanCanonicalKey === 'function')
        ? normalizeJabatanCanonicalKey(jabatan)
        : jabatan.toLowerCase();
    const lower = jabatan.toLowerCase();

    let category = '';
    if (canon === 'operator_lt_wt' || lower.includes('lt') || lower.includes('wt') || lower.includes('lubetruck') || lower.includes('watertruck')) {
        category = 'ltwt';
    } else if (canon === 'operator_exca_dozer' || lower.includes('exca') || lower.includes('dozer')) {
        category = 'exca_dozer';
    } else if (canon === 'operator_crane' || canon === 'operator_telehandler' || canon === 'operator_forklift' || lower.includes('crane') || lower.includes('telehandler') || lower.includes('forklift')) {
        category = 'lifting';
    } else if (canon === 'driver_elf' || canon === 'driver_truck' || lower.includes('driver')) {
        category = 'driver';
    } else if (lower.includes('operator') || lower.startsWith('opt')) {
        category = 'lifting';
    }

    const isEligible = (role === 'karyawan') && Boolean(category);
    return { isEligible, category, jabatan, nrp, nama, role, canon };
}
window.getP2hOperatorProfile = getP2hOperatorProfile;

function isOperatorEligibleForP2hSiaga() {
    return getP2hOperatorProfile().isEligible;
}
window.isOperatorEligibleForP2hSiaga = isOperatorEligibleForP2hSiaga;

function resolveP2hTemplateKeyForUnit(unitCode, category, jabatanCanon = '') {
    const u = String(unitCode || '').trim().toUpperCase();
    if (category === 'exca_dozer') {
        if (/^(DZ|BD|D\d)/.test(u)) return 'DZ';
        return 'EX';
    }
    // Deteksi template berdasarkan kode unit yang dipilih agar tetap akurat saat semua unit ditampilkan
    if (/^WT/.test(u)) return 'WT';
    if (/^LT/.test(u)) return 'LT';
    if (/^(ELF|TS|LV|BUS)/.test(u)) return 'TS';
    if (/^TH/.test(u)) return 'TH';
    if (/^FL/.test(u)) return 'FL';
    if (/^(CT|MC|CR|LB|GR)/.test(u)) return 'CT';
    if (category === 'ltwt') return 'LT';
    if (category === 'driver') return 'TS';
    if (jabatanCanon === 'operator_telehandler') return 'TH';
    if (jabatanCanon === 'operator_forklift') return 'FL';
    return 'CT';
}

function resolveP2hDynamicFormTitle(unitCode, templateKey, unitModel = '') {
    const u = String(unitCode || '').trim().toUpperCase();
    const m = String(unitModel || '').trim().toUpperCase();
    const tpl = P2H_TEMPLATES[templateKey] || P2H_TEMPLATES.CT;
    if (templateKey === 'WT') return 'WATER TRUCK (WT)';
    if (templateKey === 'LT') {
        if (/^WT/.test(u) || m.includes('WATER TRUCK') || /\bWT\b/.test(m)) {
            return 'WATER TRUCK (WT)';
        }
        return 'LUBE TRUCK (LT)';
    }
    if (templateKey === 'TH') return 'TELEHANDLER (TH)';
    if (templateKey === 'FL') return 'FORK LIFT (FL)';
    if (templateKey === 'CT') {
        if (/^(GR|LB|MC)/.test(u) || m.includes('BIG CRANE') || m.includes('MOBILE CRANE')) {
            return 'CRANE TRUCK (CT)';
        }
        return 'CRANE TRUCK (CT)';
    }
    if (templateKey === 'TS') {
        if (/^ELF/.test(u) || m.includes('ELF')) return 'DRIVER ELF / TRUCK SUPPORT (TS)';
        return 'TRUCK SUPPORT (TS)';
    }
    if (templateKey === 'EX') return 'EXCAVATOR (EX)';
    if (templateKey === 'DZ') return 'BULLDOZER (DZ)';
    return tpl.title;
}

function getP2hUnitOptionsForCategory(category) {
    // Operator Exca & Dozer tetap ketik manual
    if (category === 'exca_dozer') return [];
    if (category !== 'ltwt' && category !== 'driver' && category !== 'lifting') return [];

    const hasFullKom = typeof komisioningState !== 'undefined' && Array.isArray(komisioningState) && komisioningState.length > 0;
    const pool = hasFullKom ? komisioningState : _p2hFallbackMasterUnits;
    const out = [];
    const seen = new Set();
    pool.forEach(u => {
        if (!u) return;
        const code = String(u.no_unit || u.unit || u.name || u.kode || '').trim().toUpperCase();
        const model = String(u.model_tipe || u.type || '').trim();
        if (!code || seen.has(code)) return;

        seen.add(code);
        out.push({ code, type: model });
    });
    return out.sort((a, b) => a.code.localeCompare(b.code, 'id'));
}

let _p2hKomisioningPulling = false;
let _p2hFallbackMasterUnits = [];
async function ensureP2hMasterUnitsLoaded() {
    if ((typeof komisioningState !== 'undefined' && Array.isArray(komisioningState) && komisioningState.length > 0) || _p2hFallbackMasterUnits.length > 0) return;
    if (_p2hKomisioningPulling) return;
    if (typeof isSupabaseConfigured !== 'function' || !isSupabaseConfigured() || typeof supabaseSelect !== 'function') return;
    _p2hKomisioningPulling = true;
    try {
        // Simpan ke cache fallback lokal P2H agar komisioningState global (rate, komisioning, dll.) tidak tertimpa data parsial 4 kolom
        const rows = await supabaseSelect('komisioning_unit', 'select=id,no_unit,model_tipe,kategori_unit&order=no_unit.asc');
        if (Array.isArray(rows) && rows.length) {
            _p2hFallbackMasterUnits = rows;
            refreshP2hActiveViews();
        }
    } catch (_) { /* abaikan */ }
    finally {
        _p2hKomisioningPulling = false;
    }
}

function getP2hDutyGlsForShift(dateIso, shiftNum) {
    const dt = new Date(`${dateIso || getP2hTodayIso()}T00:00:00`);
    const y = isNaN(dt.getTime()) ? new Date().getFullYear() : dt.getFullYear();
    const m = isNaN(dt.getTime()) ? new Date().getMonth() : dt.getMonth();
    const day = isNaN(dt.getTime()) ? new Date().getDate() : dt.getDate();
    const ymKey = `${y}-${m}`;
    const targetShift = Number(shiftNum) === 2 ? 2 : 1;

    const rosterList = (typeof rosterState !== 'undefined' && Array.isArray(rosterState)) ? rosterState : [];
    const mpList = (typeof manpowerState !== 'undefined' && Array.isArray(manpowerState)) ? manpowerState : [];

    const isGlRole = (jab) => {
        const l = String(jab || '').trim().toLowerCase();
        return l.includes('group leader') || l === 'gl' || l.startsWith('gl ') || l.includes('pengawas');
    };

    const dutyGls = [];
    const allGls = [];
    const seenDuty = new Set();
    const seenAll = new Set();

    rosterList.forEach(r => {
        if (!r || !isGlRole(r.jabatan)) return;
        const nrp = String(r.nrp || '').trim();
        const nama = String(r.nama || '').trim();
        const key = (nrp || nama).toUpperCase();
        if (!key) return;
        if (!seenAll.has(key)) {
            seenAll.add(key);
            allGls.push({ nrp, nama, onDuty: false });
        }
        const sched = r.scheduleByMonth?.[ymKey];
        const code = sched ? String(sched[day] || '').trim().toUpperCase() : '';
        const sh = (typeof getRosterCodeShiftNumber === 'function')
            ? getRosterCodeShiftNumber(code)
            : (code.startsWith('N') ? 2 : (code.startsWith('D') ? 1 : 0));
        if (sh === targetShift && !seenDuty.has(key)) {
            seenDuty.add(key);
            dutyGls.push({ nrp, nama, onDuty: true });
        }
    });

    mpList.forEach(m => {
        if (!m || !isGlRole(m.jabatan)) return;
        const nrp = String(m.nrp || '').trim();
        const nama = String(m.nama || '').trim();
        const key = (nrp || nama).toUpperCase();
        if (key && !seenAll.has(key)) {
            seenAll.add(key);
            allGls.push({ nrp, nama, onDuty: false });
        }
    });

    return {
        dutyGls,
        otherGls: allGls.filter(g => !seenDuty.has((g.nrp || g.nama).toUpperCase()))
    };
}

function computeP2hReadinessStatus(items) {
    const list = Array.isArray(items) ? items : [];
    const filled = list.filter(it => Boolean(String(it.status || '').trim())).length;
    if (list.length > 0 && filled < list.length) {
        return `BELUM LENGKAP (${filled}/${list.length})`;
    }
    const hasNa = list.some(it => String(it.status || '').toUpperCase() === 'NA');
    if (hasNa) return 'TIDAK SIAP OPERASI';
    const hasAbnormal = list.some(it => String(it.status || '').toUpperCase() === 'ABNORMAL');
    if (hasAbnormal) return 'SIAP OPERASI BERSYARAT';
    return 'SIAP OPERASI';
}

function getP2hPreviewIconSvg(cls = 'w-5 h-5') {
    return `
        <svg class="p2h-preview-svg ${cls}" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
            <path d="M10 49V14C10 11.7909 11.7909 10 14 10H48C50.2091 10 52 11.7909 52 14V49" stroke="currentColor" stroke-width="3.6" stroke-linecap="round"/>
            <circle cx="17" cy="17.5" r="1.8" fill="currentColor"/>
            <circle cx="22.5" cy="17.5" r="1.8" fill="currentColor"/>
            <circle cx="28" cy="17.5" r="1.8" fill="currentColor"/>
            <rect class="p2h-preview-accent" x="16" y="23" width="30" height="8" rx="2.5"/>
            <circle cx="18" cy="37.5" r="1.8" fill="currentColor"/>
            <circle cx="23.5" cy="37.5" r="1.8" fill="currentColor"/>
            <circle cx="29" cy="37.5" r="1.8" fill="currentColor"/>
            <circle cx="18" cy="43" r="1.8" fill="currentColor"/>
            <circle cx="29" cy="43" r="1.8" fill="currentColor"/>
            <circle cx="18" cy="48.5" r="1.8" fill="currentColor"/>
            <circle cx="23.5" cy="48.5" r="1.8" fill="currentColor"/>
            <circle cx="29" cy="48.5" r="1.8" fill="currentColor"/>
            <path d="M35.5 39L49.5 53C51.2 54.7 53.9 54.7 55.6 53C57.3 51.3 57.3 48.6 55.6 46.9L41.6 32.9L33.5 31L35.5 39Z" fill="var(--p2h-svg-bg, #ffffff)" stroke="currentColor" stroke-width="3.2" stroke-linejoin="round"/>
        </svg>
    `;
}
window.getP2hPreviewIconSvg = getP2hPreviewIconSvg;

/* =====================================================================
 * SUPABASE SYNC & REALTIME (TABEL p2h_siaga — ROLE-SCOPED + DELTA HEMAT KUOTA)
 * ===================================================================== */
const P2H_SYNC_META_KEY = 'pantau_se_p2h_sync_meta_v1';
const P2H_PULL_COOLDOWN_MS = 3 * 60 * 1000; // Cooldown 3 menit (update baru tetap instan via Realtime WebSocket)
let _p2hLastPullAt = 0;
let _p2hLastScopeKey = '';

function readP2hSyncMeta() {
    try {
        const raw = localStorage.getItem(P2H_SYNC_META_KEY);
        const parsed = raw ? JSON.parse(raw) : null;
        return (parsed && typeof parsed === 'object') ? parsed : { scopeKey: '', watermark: '' };
    } catch (_) {
        return { scopeKey: '', watermark: '' };
    }
}

function writeP2hSyncMeta(scopeKey, watermark) {
    try {
        localStorage.setItem(P2H_SYNC_META_KEY, JSON.stringify({ scopeKey, watermark }));
    } catch (_) { /* abaikan */ }
}

function advanceP2hSyncWatermark(scopeKey, rows) {
    if (!scopeKey || !Array.isArray(rows) || !rows.length) return;
    const meta = readP2hSyncMeta();
    let maxTs = (meta.scopeKey === scopeKey && meta.watermark) ? String(meta.watermark) : '';
    rows.forEach((r) => {
        const ts = String(r.updatedAt || r.updated_at || r.createdAt || r.created_at || '');
        if (ts && ts > maxTs) maxTs = ts;
    });
    if (maxTs) writeP2hSyncMeta(scopeKey, maxTs);
}

function buildP2hSyncScope() {
    const role = (typeof getNormalizedAccessRole === 'function') ? getNormalizedAccessRole() : '';
    if (!role) return null;
    if (role === 'karyawan') {
        const op = getP2hOperatorProfile();
        const nrp = String(op?.nrp || '').trim();
        if (!nrp) return null;
        return {
            scopeKey: `op:${nrp.toUpperCase()}`,
            filterQs: `&operator_nrp=eq.${encodeURIComponent(nrp)}`,
            limit: 60
        };
    }
    if (role === 'gl') {
        const gl = getCurrentActiveGlIdentity();
        if (!gl || (!gl.nama && !gl.nrp)) return null;
        const filterQs = (gl.nrp && gl.nama)
            ? `&or=(gl_nrp.eq.${encodeURIComponent(gl.nrp)},gl_nama.ilike.${encodeURIComponent(gl.nama)})`
            : (gl.nama
                ? `&gl_nama=ilike.${encodeURIComponent(gl.nama)}`
                : `&gl_nrp=eq.${encodeURIComponent(gl.nrp)}`);
        return {
            scopeKey: `gl:${gl.nrp || gl.nama}`,
            filterQs,
            limit: 100
        };
    }
    return {
        scopeKey: `all:${role}`,
        filterQs: '',
        limit: 180
    };
}

let _p2hPullInFlightPromise = null;

async function pullP2hRecordsFromSupabase(silent = true, forceFull = false) {
    ensureP2hRecordsLoaded();
    if (typeof isSupabaseConfigured !== 'function' || !isSupabaseConfigured() || typeof supabaseSelect !== 'function') return;
    const scope = buildP2hSyncScope();
    if (!scope) return;

    if (_p2hPullInFlightPromise && !forceFull) {
        return _p2hPullInFlightPromise;
    }

    const now = Date.now();
    const meta = readP2hSyncMeta();
    const hasLocal = meta.scopeKey === scope.scopeKey && Boolean(meta.watermark) && Array.isArray(p2hRecordsState);
    if (silent && !forceFull && _p2hLastScopeKey === scope.scopeKey) {
        if ((now - _p2hLastPullAt) < P2H_PULL_COOLDOWN_MS) return;
        const wsHealthy = typeof isPantauFormSeRealtimeHealthy === 'function' && isPantauFormSeRealtimeHealthy();
        if (wsHealthy && hasLocal && _p2hLastPullAt > 0 && (now - _p2hLastPullAt) < 5 * 60 * 1000) {
            return;
        }
    }

    const useDelta = Boolean(
        !forceFull
        && hasLocal
        && p2hRecordsState.length > 0
    );

    const runPull = (async () => {
        try {
            const qs = useDelta
                ? `select=*${scope.filterQs}&updated_at=gt.${encodeURIComponent(meta.watermark)}&order=updated_at.asc&limit=${scope.limit}`
                : `select=*${scope.filterQs}&order=created_at.desc&limit=${scope.limit}`;
            const rows = await supabaseSelect('p2h_siaga', qs);
            _p2hLastPullAt = Date.now();
            _p2hLastScopeKey = scope.scopeKey;

            if (Array.isArray(rows)) {
                const normalized = rows.map(normalizeP2hDbRow).filter(Boolean);
                let didMutate = false;
                if (!useDelta) {
                    p2hRecordsState = normalized;
                    if (normalized.length > 0) {
                        advanceP2hSyncWatermark(scope.scopeKey, normalized);
                    } else {
                        writeP2hSyncMeta(scope.scopeKey, new Date().toISOString());
                    }
                    didMutate = true;
                } else if (normalized.length > 0) {
                    const mapById = new Map();
                    p2hRecordsState.forEach((it, idx) => mapById.set(String(it.id), idx));
                    normalized.forEach((it) => {
                        const key = String(it.id);
                        if (mapById.has(key)) {
                            p2hRecordsState[mapById.get(key)] = it;
                        } else {
                            p2hRecordsState.unshift(it);
                            mapById.clear();
                            p2hRecordsState.forEach((x, idx) => mapById.set(String(x.id), idx));
                        }
                    });
                    advanceP2hSyncWatermark(scope.scopeKey, normalized);
                    didMutate = true;
                }
                const autoRejectedCount = enforceP2hAutoRejectExpired({ syncCloud: true, rerender: false });
                if (didMutate || autoRejectedCount > 0) {
                    saveP2hRecordsLocal();
                    refreshP2hActiveViews();
                }
                getPendingP2hRecordsForCurrentGl().forEach(r => notifyGlNewP2hRequest(r, { showInAppToast: false }));
            }
        } catch (err) {
            if (!silent) console.warn('Gagal mengambil data p2h_siaga dari Supabase:', err);
        }
    })();

    _p2hPullInFlightPromise = runPull;
    try {
        return await runPull;
    } finally {
        if (_p2hPullInFlightPromise === runPull) _p2hPullInFlightPromise = null;
    }
}
window.pullP2hRecordsFromSupabase = pullP2hRecordsFromSupabase;

function normalizeP2hDbRow(r) {
    if (!r || typeof r !== 'object') return null;
    let itemsArr = r.items;
    if (typeof itemsArr === 'string') {
        try { itemsArr = JSON.parse(itemsArr); } catch (_) { itemsArr = []; }
    }
    return {
        id: String(r.id || ''),
        tanggal: String(r.tanggal || getP2hTodayIso()).slice(0, 10),
        jam: String(r.jam || ''),
        shift: Number(r.shift) === 2 ? 2 : 1,
        operatorNrp: String(r.operator_nrp ?? r.operatorNrp ?? '').trim(),
        operatorNama: String(r.operator_nama ?? r.operatorNama ?? '').trim(),
        operatorJabatan: String(r.operator_jabatan ?? r.operatorJabatan ?? '').trim(),
        unitCode: String(r.unit_code ?? r.unitCode ?? '').trim().toUpperCase(),
        templateKey: String(r.template_key ?? r.templateKey ?? 'CT').trim().toUpperCase(),
        templateTitle: String(r.template_title ?? r.templateTitle ?? '').trim(),
        docNo: String(r.doc_no ?? r.docNo ?? '').trim(),
        glNrp: String(r.gl_nrp ?? r.glNrp ?? '').trim(),
        glNama: String(r.gl_nama ?? r.glNama ?? '').trim(),
        hazardCode: String(r.hazard_code ?? r.hazardCode ?? 'L. OK').trim(),
        readinessStatus: String(r.readiness_status ?? r.readinessStatus ?? 'SIAP OPERASI').trim(),
        items: Array.isArray(itemsArr) ? itemsArr : [],
        note: String(r.note || ''),
        approvalStatus: String(r.approval_status ?? r.approvalStatus ?? 'PENDING').trim().toUpperCase(),
        approvedBy: String(r.approved_by ?? r.approvedBy ?? '').trim(),
        approvedAt: String(r.approved_at ?? r.approvedAt ?? ''),
        createdAt: String(r.created_at ?? r.createdAt ?? new Date().toISOString()),
        updatedAt: String(r.updated_at ?? r.updatedAt ?? new Date().toISOString())
    };
}

function toP2hDbPayload(rec) {
    return {
        id: rec.id,
        tanggal: rec.tanggal,
        jam: rec.jam,
        shift: Number(rec.shift) === 2 ? 2 : 1,
        operator_nrp: rec.operatorNrp,
        operator_nama: rec.operatorNama,
        operator_jabatan: rec.operatorJabatan,
        unit_code: rec.unitCode,
        template_key: rec.templateKey,
        template_title: rec.templateTitle,
        doc_no: rec.docNo,
        gl_nrp: rec.glNrp,
        gl_nama: rec.glNama,
        hazard_code: rec.hazardCode || 'L. OK',
        readiness_status: rec.readinessStatus,
        items: rec.items || [],
        note: rec.note || '',
        approval_status: rec.approvalStatus || 'PENDING',
        approved_by: rec.approvedBy || '',
        approved_at: rec.approvedAt || null,
        updated_at: new Date().toISOString()
    };
}

async function pushP2hRecordToSupabase(rec) {
    if (!rec || typeof isSupabaseConfigured !== 'function' || !isSupabaseConfigured() || typeof supabaseUpsert !== 'function') {
        return { ok: false, reason: 'not_configured' };
    }
    try {
        const payload = toP2hDbPayload(rec);
        await supabaseUpsert('p2h_siaga', [payload], 'id', { returnData: false, keepalive: true });
        if (typeof emitPantauRealtimeBroadcast === 'function') {
            emitPantauRealtimeBroadcast('p2h_siaga', 'UPSERT', payload);
        }
        return { ok: true };
    } catch (err) {
        console.warn('Sinkron p2h_siaga ke Supabase gagal (pastikan SQL setup_p2h_siaga.sql sudah dijalankan):', err);
        return { ok: false, error: err };
    }
}

async function deleteP2hRecordFromSupabase(recordId) {
    if (!recordId || typeof isSupabaseConfigured !== 'function' || !isSupabaseConfigured() || typeof supabaseDelete !== 'function') return;
    try {
        await supabaseDelete('p2h_siaga', `id=eq.${encodeURIComponent(recordId)}`);
        if (typeof emitPantauRealtimeBroadcast === 'function') {
            emitPantauRealtimeBroadcast('p2h_siaga', 'DELETE', { id: recordId });
        }
    } catch (err) {
        console.warn('Hapus p2h_siaga di Supabase gagal:', err);
    }
}

const PANTAU_P2H_NOTIFIED_KEY = 'pantau_se_p2h_notified_ids_v1';

function normalizeP2hGlName(name) {
    return String(name || '').trim().toUpperCase().replace(/\s+/g, ' ');
}

function getCurrentActiveGlIdentity() {
    const role = (typeof getNormalizedAccessRole === 'function') ? getNormalizedAccessRole() : '';
    if (role !== 'gl') return null;
    const prof = (typeof getActiveUserProfile === 'function') ? getActiveUserProfile() : null;
    const session = (typeof getPantauAuthSession === 'function') ? getPantauAuthSession() : null;
    const nrp = String(prof?.nrp || session?.nrp || '').trim().toUpperCase();
    const nama = normalizeP2hGlName(prof?.nama || session?.nama || '');
    if (!nama && !nrp) return null;
    return { nrp, nama };
}

function isP2hRecordAssignedToGl(rec, glIdentity = null) {
    if (!rec) return false;
    const gl = glIdentity || getCurrentActiveGlIdentity();
    if (!gl) return false;
    const recGlName = normalizeP2hGlName(rec.glNama);
    const recGlNrp = String(rec.glNrp || '').trim().toUpperCase();
    if (gl.nrp && recGlNrp && gl.nrp === recGlNrp) return true;
    if (gl.nama && recGlName && gl.nama === recGlName) return true;
    return false;
}

function getPendingP2hRecordsForCurrentGl() {
    ensureP2hRecordsLoaded();
    const gl = getCurrentActiveGlIdentity();
    if (!gl) return [];
    return p2hRecordsState.filter(r =>
        r
        && String(r.approvalStatus || 'PENDING').toUpperCase() === 'PENDING'
        && isP2hRecordAssignedToGl(r, gl)
    );
}
window.getPendingP2hRecordsForCurrentGl = getPendingP2hRecordsForCurrentGl;

function notifyGlNewP2hRequest(rec, { showInAppToast = true } = {}) {
    if (!rec || !rec.id) return;
    if (String(rec.approvalStatus || 'PENDING').toUpperCase() !== 'PENDING') return;
    if (!isP2hRecordAssignedToGl(rec)) return;

    const gl = getCurrentActiveGlIdentity();
    const glKey = gl ? (gl.nrp || gl.nama) : 'gl';
    let seenMap = {};
    try { seenMap = JSON.parse(localStorage.getItem(PANTAU_P2H_NOTIFIED_KEY) || '{}') || {}; } catch (_) { seenMap = {}; }
    const seenSet = new Set(Array.isArray(seenMap[glKey]) ? seenMap[glKey] : []);
    if (seenSet.has(String(rec.id))) return;

    seenSet.add(String(rec.id));
    seenMap[glKey] = Array.from(seenSet).slice(-150);
    try { localStorage.setItem(PANTAU_P2H_NOTIFIED_KEY, JSON.stringify(seenMap)); } catch (_) { /* abaikan */ }

    const title = `Approval P2H Siaga · ${rec.unitCode}`;
    const body = `${rec.operatorNama || 'Operator'} meminta approval P2H unit ${rec.unitCode} (${rec.readinessStatus || 'Siap Operasi'}).`;
    if (typeof dispatchSystemMobileNotification === 'function') {
        dispatchSystemMobileNotification(title, body, {
            targetSection: 'utilitas-p2h',
            p2hId: String(rec.id),
            tag: `p2h-${rec.id}`
        });
    }
    if (showInAppToast && typeof showToast === 'function') {
        showToast(`${title}: ${rec.operatorNama || 'Operator'}`, 'info');
    }
}
window.notifyGlNewP2hRequest = notifyGlNewP2hRequest;

function updateP2hApprovalBadges() {
    if (typeof document === 'undefined') return;
    const count = getPendingP2hRecordsForCurrentGl().length;
    const subBadge = document.getElementById('sidebar-utilitas-p2h-badge');
    if (subBadge) {
        subBadge.textContent = count > 99 ? '99+' : String(count);
        subBadge.classList.toggle('hidden', count === 0);
    }
    const parentBadge = document.getElementById('sidebar-utilitas-parent-p2h-badge');
    if (parentBadge) {
        parentBadge.textContent = count > 99 ? '99+' : String(count);
        parentBadge.classList.toggle('hidden', count === 0);
    }
}
window.updateP2hApprovalBadges = updateP2hApprovalBadges;

function hydrateP2hRealtimeEvent(op, record, oldRecord) {
    ensureP2hRecordsLoaded();
    const cleanOp = String(op || '').toUpperCase();
    if (cleanOp === 'DELETE') {
        const delId = String(record?.id || oldRecord?.id || '').trim();
        if (delId) {
            p2hRecordsState = p2hRecordsState.filter(x => String(x.id) !== delId);
            saveP2hRecordsLocal();
            refreshP2hActiveViews();
        }
        return;
    }
    const norm = normalizeP2hDbRow(record);
    if (!norm || !norm.id) return;
    const role = (typeof getNormalizedAccessRole === 'function') ? getNormalizedAccessRole() : '';
    const activeProfile = (typeof getActiveUserProfile === 'function') ? getActiveUserProfile() : null;
    const myNrp = String(activeProfile?.nrp || '').trim().toUpperCase();
    if (role === 'karyawan' && myNrp && String(norm.operatorNrp || '').trim().toUpperCase() !== myNrp) {
        return;
    }
    if (role === 'gl' && !isP2hRecordAssignedToGl(norm)) {
        return;
    }
    const idx = p2hRecordsState.findIndex(x => String(x.id) === String(norm.id));
    const isNewRecord = idx < 0;
    if (idx >= 0) p2hRecordsState[idx] = norm;
    else p2hRecordsState.unshift(norm);
    const activeScope = buildP2hSyncScope();
    if (activeScope) advanceP2hSyncWatermark(activeScope.scopeKey, [norm]);
    enforceP2hAutoRejectExpired({ syncCloud: false, rerender: false });
    saveP2hRecordsLocal();
    refreshP2hActiveViews();
    if (isNewRecord && norm.approvalStatus === 'PENDING') {
        notifyGlNewP2hRequest(norm, { showInAppToast: true });
    }
}
window.hydrateP2hRealtimeEvent = hydrateP2hRealtimeEvent;

function refreshP2hActiveViews() {
    updateP2hApprovalBadges();
    if (typeof refreshPantauNotificationBell === 'function') {
        refreshPantauNotificationBell();
    }
    if (typeof currentSection !== 'undefined' && currentSection === 'searching' && p2hSiagaViewActive) {
        renderP2hSiagaOperatorPage();
    }
    if (typeof currentSection !== 'undefined' && currentSection === 'utilitas' && typeof currentSubSection !== 'undefined' && currentSubSection === 'p2h') {
        renderUtilitasP2hTab();
    }
}

/* =====================================================================
 * OPERATOR VIEW: HALAMAN "P2H SIAGA" (INLINE DI TAB CARI, BUKAN POP-UP)
 * ===================================================================== */
function openP2hSiagaPage(subMode = null) {
    ensureP2hRecordsLoaded();
    p2hSiagaViewActive = true;
    const op = getP2hOperatorProfile();
    const todayIso = getP2hTodayIso();
    const myToday = p2hRecordsState.filter(r =>
        String(r.operatorNrp || '').toUpperCase() === String(op.nrp || '').toUpperCase()
        && String(r.tanggal || '') === todayIso
    );
    if (subMode) {
        p2hSiagaSubMode = subMode;
    } else {
        p2hSiagaSubMode = myToday.length > 0 ? 'status' : 'form';
    }
    if (p2hSiagaSubMode === 'form' && !p2hDraftState) {
        initP2hDraftForOperator();
    }
    // Sembunyikan search box bawaan saat masuk ke halaman P2H Siaga
    const searchWrap = document.getElementById('global-search-input')?.closest('.bg-white');
    if (searchWrap) searchWrap.classList.add('hidden');
    renderP2hSiagaOperatorPage();
    ensureP2hMasterUnitsLoaded();
    pullP2hRecordsFromSupabase(true);
}
window.openP2hSiagaPage = openP2hSiagaPage;

function closeP2hSiagaPage() {
    closeP2hUnitComboList();
    p2hSiagaViewActive = false;
    p2hEditingRecordId = null;
    const searchWrap = document.getElementById('global-search-input')?.closest('.bg-white');
    if (searchWrap) searchWrap.classList.remove('hidden');
    if (typeof renderGlobalSearchResults === 'function') renderGlobalSearchResults();
}
window.closeP2hSiagaPage = closeP2hSiagaPage;

function initP2hDraftForOperator(existingRec = null) {
    const op = getP2hOperatorProfile();
    if (existingRec) {
        const tpl = P2H_TEMPLATES[existingRec.templateKey] || P2H_TEMPLATES.CT;
        p2hEditingRecordId = existingRec.id;
        p2hDraftState = {
            tanggal: existingRec.tanggal || getP2hTodayIso(),
            jam: existingRec.jam || getP2hNowTimeStr(),
            shift: Number(existingRec.shift) === 2 ? 2 : 1,
            unitCode: existingRec.unitCode || '',
            templateKey: tpl.key,
            glNrp: existingRec.glNrp || '',
            glNama: existingRec.glNama || '',
            note: existingRec.note || '',
            items: tpl.items.map((label, idx) => {
                const prev = (existingRec.items || []).find(it => Number(it.no) === idx + 1) || existingRec.items?.[idx];
                return {
                    no: idx + 1,
                    label,
                    status: prev?.status || 'NORMAL',
                    ket: prev?.ket || ''
                };
            })
        };
        return;
    }

    p2hEditingRecordId = null;
    const todayIso = getP2hTodayIso();
    const tplKey = resolveP2hTemplateKeyForUnit('', op.category, op.canon);
    const tpl = P2H_TEMPLATES[tplKey] || P2H_TEMPLATES.CT;

    // Pertama kali dibuka kosongan (Unit, Shift, dan GL belum dipilih)
    p2hDraftState = {
        tanggal: todayIso,
        jam: getP2hNowTimeStr(),
        shift: '',
        unitCode: '',
        templateKey: tpl.key,
        glNrp: '',
        glNama: '',
        note: '',
        items: tpl.items.map((label, idx) => ({
            no: idx + 1,
            label,
            status: '',
            ket: ''
        }))
    };
}

function startNewP2hForm() {
    initP2hDraftForOperator(null);
    p2hSiagaSubMode = 'form';
    renderP2hSiagaOperatorPage();
}
window.startNewP2hForm = startNewP2hForm;

function editOwnP2hRecord(recordId) {
    ensureP2hRecordsLoaded();
    const rec = p2hRecordsState.find(r => String(r.id) === String(recordId));
    if (!rec) return;
    if (rec.approvalStatus === 'FULL_APPROVED') {
        if (typeof showToast === 'function') showToast('P2H yang sudah Full Approved tidak dapat diedit.', 'info');
        return;
    }
    initP2hDraftForOperator(rec);
    p2hSiagaSubMode = 'form';
    renderP2hSiagaOperatorPage();
}
window.editOwnP2hRecord = editOwnP2hRecord;

function openP2hConfirmDialog(opts = {}) {
    return new Promise((resolve) => {
        const existing = document.getElementById('modal-p2h-confirm');
        if (existing) existing.remove();

        const title = String(opts.title || 'Konfirmasi Hapus');
        const message = String(opts.message || 'Apakah Anda yakin ingin melanjutkan?');
        const subtext = String(opts.subtext || '');
        const confirmLabel = String(opts.confirmLabel || 'Hapus');
        const cancelLabel = String(opts.cancelLabel || 'Batal');
        const iconClass = String(opts.iconClass || 'fa-trash');
        const isDanger = opts.danger !== false;
        const iconBadgeStyle = isDanger
            ? 'background:rgba(239,68,68,0.14);border:1px solid rgba(239,68,68,0.28);color:#EF4444;'
            : 'background:rgba(16,185,129,0.14);border:1px solid rgba(16,185,129,0.28);color:#10B981;';
        const okBtnStyle = isDanger
            ? 'background:linear-gradient(135deg,#DC2626 0%,#B91C1C 100%);border:1px solid rgba(248,113,113,0.45);box-shadow:0 6px 16px rgba(220,38,38,0.28);'
            : 'background:linear-gradient(135deg,#0D9488 0%,#0F766E 100%);border:1px solid rgba(45,212,191,0.45);box-shadow:0 6px 16px rgba(13,148,136,0.28);';
        const isDark = document.documentElement.getAttribute('data-pantau-theme') === 'obsidian-glass';

        const overlay = document.createElement('div');
        overlay.id = 'modal-p2h-confirm';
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
        const subColor = isDark ? '#9CA3AF' : '#64748B';
        const cancelBg = isDark ? 'rgba(255, 255, 255, 0.08)' : '#F1F5F9';
        const cancelBorder = isDark ? 'rgba(255, 255, 255, 0.14)' : '#CBD5E1';
        const cancelColor = isDark ? '#E4E4E7' : '#334155';

        overlay.innerHTML = `
            <div role="dialog" aria-modal="true" class="w-full max-w-[340px] rounded-2xl p-5 shadow-2xl" style="background:${cardBg};border:1px solid ${cardBorder};">
                <div class="flex flex-col items-center text-center">
                    <div class="w-11 h-11 rounded-full flex items-center justify-center mb-3" style="${iconBadgeStyle}">
                        <i class="fa-solid ${escapeHtml(iconClass)} text-base"></i>
                    </div>
                    <h3 class="text-[15px] font-bold leading-snug" style="color:${titleColor};">${escapeHtml(title)}</h3>
                    <p class="mt-1.5 text-[12.5px] leading-relaxed" style="color:${msgColor};">${escapeHtml(message)}</p>
                    ${subtext ? `<p class="mt-1 text-[11px]" style="color:${subColor};">${escapeHtml(subtext)}</p>` : ''}
                </div>
                <div class="grid grid-cols-2 gap-2.5 mt-5">
                    <button type="button" data-p2h-confirm="cancel" class="py-2.5 px-3 rounded-xl text-[12.5px] font-semibold transition active:scale-[0.98]" style="background:${cancelBg};border:1px solid ${cancelBorder};color:${cancelColor};">${escapeHtml(cancelLabel)}</button>
                    <button type="button" data-p2h-confirm="ok" class="py-2.5 px-3 rounded-xl text-[12.5px] font-bold text-white transition active:scale-[0.98]" style="${okBtnStyle}">${escapeHtml(confirmLabel)}</button>
                </div>
            </div>
        `;

        let settled = false;
        const cleanup = (result) => {
            if (settled) return;
            settled = true;
            document.removeEventListener('keydown', onKeyDown);
            overlay.remove();
            resolve(result);
        };
        const onKeyDown = (e) => {
            if (e.key === 'Escape') cleanup(false);
        };

        overlay.addEventListener('click', (e) => {
            if (e.target === overlay) cleanup(false);
        });
        overlay.querySelector('[data-p2h-confirm="cancel"]')?.addEventListener('click', () => cleanup(false));
        overlay.querySelector('[data-p2h-confirm="ok"]')?.addEventListener('click', () => cleanup(true));
        document.addEventListener('keydown', onKeyDown);
        document.body.appendChild(overlay);
    });
}

function openP2hOwnCardKebabMenu(btn, event, recordId) {
    if (typeof togglePantauKebabMenu !== 'function') return;
    togglePantauKebabMenu(btn, event, [
        {
            label: 'Edit P2H',
            icon: 'fa-pen-to-square',
            onClick: () => editOwnP2hRecord(recordId)
        },
        {
            dividerBefore: true,
            danger: true,
            label: 'Hapus P2H',
            icon: 'fa-trash-can',
            onClick: () => deleteOwnP2hRecord(recordId)
        }
    ]);
}
window.openP2hOwnCardKebabMenu = openP2hOwnCardKebabMenu;

async function deleteOwnP2hRecord(recordId) {
    ensureP2hRecordsLoaded();
    const rec = p2hRecordsState.find(r => String(r.id) === String(recordId));
    if (!rec) return;
    if (rec.approvalStatus === 'FULL_APPROVED') {
        if (typeof showToast === 'function') showToast('P2H yang sudah Full Approved tidak dapat dihapus.', 'info');
        return;
    }
    const confirmed = await openP2hConfirmDialog({
        title: 'Hapus P2H?',
        message: `Hapus P2H unit ${rec.unitCode} (${formatP2hDateDisplay(rec.tanggal)})?`,
        subtext: 'Data yang dihapus tidak dapat dikembalikan.',
        confirmLabel: 'Hapus',
        cancelLabel: 'Batal',
        iconClass: 'fa-trash'
    });
    if (!confirmed) return;
    if (typeof pushItemsToRecycleBin === 'function') pushItemsToRecycleBin('p2h', [rec]);
    p2hRecordsState = p2hRecordsState.filter(r => String(r.id) !== String(recordId));
    if (String(p2hEditingRecordId) === String(recordId)) {
        p2hEditingRecordId = null;
        p2hDraftState = null;
    }
    saveP2hRecordsLocal();
    renderP2hSiagaOperatorPage();
    await deleteP2hRecordFromSupabase(recordId);
    if (typeof showToast === 'function') showToast(`P2H unit ${rec.unitCode} berhasil dihapus.`, 'success');
}
window.deleteOwnP2hRecord = deleteOwnP2hRecord;

function isP2hDraftHeaderReady() {
    if (!p2hDraftState) return false;
    return Boolean(
        String(p2hDraftState.unitCode || '').trim()
        && (Number(p2hDraftState.shift) === 1 || Number(p2hDraftState.shift) === 2)
        && String(p2hDraftState.glNama || '').trim()
    );
}

function ensureP2hUnitComboPortalEl() {
    if (typeof document === 'undefined') return null;
    let el = document.getElementById('p2h-unit-combo-list');
    if (el && el.parentElement === document.body) return el;
    if (el) el.remove();
    el = document.createElement('div');
    el.id = 'p2h-unit-combo-list';
    el.className = 'p2h-unit-combo-list hidden fixed max-h-60 overflow-y-auto rounded-xl border border-gray-200 bg-white shadow-2xl divide-y divide-gray-100';
    el.style.zIndex = '9990';
    document.body.appendChild(el);
    return el;
}

function positionP2hUnitComboList() {
    const listEl = document.getElementById('p2h-unit-combo-list');
    const inp = document.getElementById('p2h-unit-input');
    if (!listEl || !inp || listEl.classList.contains('hidden')) return;
    const rect = inp.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom - 12;
    listEl.style.left = `${Math.max(8, rect.left)}px`;
    listEl.style.width = `${rect.width}px`;
    listEl.style.top = `${rect.bottom + 4}px`;
    listEl.style.maxHeight = `${Math.max(140, Math.min(240, spaceBelow))}px`;
}

function renderP2hUnitComboOptions(filterText = '') {
    const listEl = ensureP2hUnitComboPortalEl();
    if (!listEl) return;
    const op = getP2hOperatorProfile();
    const unitOptions = getP2hUnitOptionsForCategory(op.category);
    const q = String(filterText || '').trim().toLowerCase();
    const filtered = q
        ? unitOptions.filter(u => `${u.code} ${u.type || ''}`.toLowerCase().includes(q))
        : unitOptions;

    if (!filtered.length) {
        listEl.innerHTML = `<div class="px-3 py-2.5 text-[11px] text-gray-400 text-center">${unitOptions.length ? 'Unit tidak ditemukan.' : 'Memuat daftar unit Master Data...'}</div>`;
        return;
    }
    const activeCode = String(p2hDraftState?.unitCode || '').trim().toUpperCase();
    listEl.innerHTML = filtered.map(u => {
        const isSel = u.code === activeCode;
        return `
            <button type="button" onmousedown="event.preventDefault(); selectP2hUnitFromCombo('${escapeJsString(u.code)}')"
                class="w-full px-3 py-2 text-left flex items-center justify-between gap-2 text-xs transition-colors cursor-pointer ${isSel ? 'bg-teal-50 text-teal-700 font-bold' : 'text-gray-800 hover:bg-gray-100'}">
                <span class="font-mono font-bold">${escapeHtml(u.code)}</span>
                ${u.type ? `<span class="text-[10px] text-gray-400 truncate">${escapeHtml(u.type)}</span>` : ''}
            </button>
        `;
    }).join('');
}

function openP2hUnitComboList(filterText = '') {
    const listEl = ensureP2hUnitComboPortalEl();
    const chevEl = document.getElementById('p2h-unit-combo-chevron');
    if (!listEl) return;
    renderP2hUnitComboOptions(filterText);
    listEl.classList.remove('hidden');
    positionP2hUnitComboList();
    if (chevEl) chevEl.style.transform = 'rotate(180deg)';
}
window.openP2hUnitComboList = openP2hUnitComboList;

function closeP2hUnitComboList() {
    const listEl = document.getElementById('p2h-unit-combo-list');
    const chevEl = document.getElementById('p2h-unit-combo-chevron');
    if (listEl) listEl.classList.add('hidden');
    if (chevEl) chevEl.style.transform = 'rotate(0deg)';
}
window.closeP2hUnitComboList = closeP2hUnitComboList;

if (typeof window !== 'undefined' && !window.__p2hUnitComboScrollBound) {
    window.__p2hUnitComboScrollBound = true;
    window.addEventListener('scroll', positionP2hUnitComboList, { passive: true, capture: true });
    window.addEventListener('resize', positionP2hUnitComboList, { passive: true });
}

function toggleP2hUnitComboList() {
    const listEl = document.getElementById('p2h-unit-combo-list');
    const inp = document.getElementById('p2h-unit-input');
    if (!listEl) return;
    if (listEl.classList.contains('hidden')) {
        openP2hUnitComboList(inp?.value || '');
        inp?.focus();
    } else {
        closeP2hUnitComboList();
    }
}
window.toggleP2hUnitComboList = toggleP2hUnitComboList;

function onP2hUnitComboInput(val) {
    openP2hUnitComboList(val);
    onP2hDraftUnitChange(val, true);
}
window.onP2hUnitComboInput = onP2hUnitComboInput;

function selectP2hUnitFromCombo(code) {
    const inp = document.getElementById('p2h-unit-input');
    if (inp) inp.value = code;
    closeP2hUnitComboList();
    onP2hDraftUnitChange(code, false);
}
window.selectP2hUnitFromCombo = selectP2hUnitFromCombo;

function onP2hDraftUnitChange(val, isManualTyping = false) {
    if (!p2hDraftState) return;
    const op = getP2hOperatorProfile();
    const clean = String(val || '').trim().toUpperCase();
    p2hDraftState.unitCode = clean;
    const nextTplKey = resolveP2hTemplateKeyForUnit(clean, op.category, op.canon);
    const tplChanged = nextTplKey !== p2hDraftState.templateKey;
    if (tplChanged) {
        const tpl = P2H_TEMPLATES[nextTplKey] || P2H_TEMPLATES.CT;
        p2hDraftState.templateKey = tpl.key;
        p2hDraftState.items = tpl.items.map((label, idx) => ({
            no: idx + 1,
            label,
            status: '',
            ket: ''
        }));
    }
    if (isManualTyping) {
        const tplSel = document.getElementById('p2h-template-select');
        if (tplSel && tplSel.value !== p2hDraftState.templateKey) tplSel.value = p2hDraftState.templateKey;
        renderP2hChecklistSectionOnly();
    } else {
        renderP2hChecklistSectionOnly();
    }
}
window.onP2hDraftUnitChange = onP2hDraftUnitChange;

function onP2hDraftTemplateChange(tplKey) {
    if (!p2hDraftState || !P2H_TEMPLATES[tplKey]) return;
    const tpl = P2H_TEMPLATES[tplKey];
    p2hDraftState.templateKey = tpl.key;
    p2hDraftState.items = tpl.items.map((label, idx) => ({
        no: idx + 1,
        label,
        status: '',
        ket: ''
    }));
    renderP2hChecklistSectionOnly();
}
window.onP2hDraftTemplateChange = onP2hDraftTemplateChange;

function onP2hDraftShiftChange(shiftVal) {
    if (!p2hDraftState) return;
    const n = Number(shiftVal);
    p2hDraftState.shift = (n === 1 || n === 2) ? n : '';
    p2hDraftState.glNrp = '';
    p2hDraftState.glNama = '';
    renderP2hSiagaOperatorPage();
}
window.onP2hDraftShiftChange = onP2hDraftShiftChange;

function onP2hDraftGlChange(rawVal) {
    if (!p2hDraftState) return;
    const clean = String(rawVal || '').trim();
    if (!clean) {
        p2hDraftState.glNrp = '';
        p2hDraftState.glNama = '';
    } else {
        const [nrp, nama] = clean.split('||');
        p2hDraftState.glNrp = String(nrp || '').trim();
        p2hDraftState.glNama = String(nama || '').trim();
    }
    renderP2hChecklistSectionOnly();
}
window.onP2hDraftGlChange = onP2hDraftGlChange;

function setP2hItemStatus(idx, status) {
    if (!p2hDraftState || !p2hDraftState.items[idx]) return;
    const item = p2hDraftState.items[idx];
    item.status = status;
    if (status === 'NORMAL') item.ket = '';

    // Update baris & status kesiapan secara langsung tanpa me-reset scroll halaman
    const rowEl = document.querySelector(`[data-p2h-item-row="${idx}"]`);
    if (rowEl) {
        rowEl.querySelectorAll('[data-p2h-opt]').forEach(btn => {
            const opt = btn.getAttribute('data-p2h-opt');
            const active = opt === status;
            if (opt === 'NORMAL') {
                btn.className = `px-2 py-1 rounded-lg text-[10px] font-bold border transition-all cursor-pointer ${active ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-white text-gray-500 border-gray-200 hover:bg-emerald-50'}`;
            } else if (opt === 'ABNORMAL') {
                btn.className = `px-2 py-1 rounded-lg text-[10px] font-bold border transition-all cursor-pointer ${active ? 'bg-amber-500 text-white border-amber-500' : 'bg-white text-gray-500 border-gray-200 hover:bg-amber-50'}`;
            } else {
                btn.className = `px-2 py-1 rounded-lg text-[10px] font-bold border transition-all cursor-pointer ${active ? 'bg-red-600 text-white border-red-600' : 'bg-white text-gray-500 border-gray-200 hover:bg-red-50'}`;
            }
        });
        const ketWrap = rowEl.querySelector(`[data-p2h-ket-wrap="${idx}"]`);
        const ketInp = rowEl.querySelector(`[data-p2h-ket-input="${idx}"]`);
        const needKet = status === 'ABNORMAL' || status === 'NA';
        if (ketWrap) ketWrap.classList.toggle('hidden', !needKet);
        if (ketInp && !needKet) ketInp.value = '';
        if (ketInp && needKet) setTimeout(() => ketInp.focus(), 20);
    }
    updateP2hLiveReadinessBadge();
}
window.setP2hItemStatus = setP2hItemStatus;

function setP2hItemKet(idx, val) {
    if (!p2hDraftState || !p2hDraftState.items[idx]) return;
    p2hDraftState.items[idx].ket = String(val || '');
}
window.setP2hItemKet = setP2hItemKet;

function setAllP2hItemsNormal() {
    if (!p2hDraftState) return;
    p2hDraftState.items.forEach(it => {
        it.status = 'NORMAL';
        it.ket = '';
    });
    renderP2hSiagaOperatorPage();
}
window.setAllP2hItemsNormal = setAllP2hItemsNormal;

function updateP2hLiveReadinessBadge() {
    if (!p2hDraftState) return;
    const total = p2hDraftState.items.length;
    const filled = p2hDraftState.items.filter(it => Boolean(String(it.status || '').trim())).length;
    const progEl = document.getElementById('p2h-checklist-progress');
    if (progEl) progEl.textContent = `Terisi ${filled} / ${total} Item`;

    const status = computeP2hReadinessStatus(p2hDraftState.items);
    const badgeEl = document.getElementById('p2h-live-readiness-badge');
    if (!badgeEl) return;
    if (status.startsWith('BELUM LENGKAP')) {
        badgeEl.className = 'px-3 py-1 rounded-full text-[11px] font-extrabold bg-gray-100 text-gray-600 border border-gray-200';
    } else if (status === 'TIDAK SIAP OPERASI') {
        badgeEl.className = 'px-3 py-1 rounded-full text-[11px] font-extrabold bg-red-100 text-red-700 border border-red-200';
    } else if (status === 'SIAP OPERASI BERSYARAT') {
        badgeEl.className = 'px-3 py-1 rounded-full text-[11px] font-extrabold bg-amber-100 text-amber-800 border border-amber-200';
    } else {
        badgeEl.className = 'px-3 py-1 rounded-full text-[11px] font-extrabold bg-emerald-100 text-emerald-700 border border-emerald-200';
    }
    badgeEl.textContent = status;
}

async function submitP2hSiagaForm() {
    ensureP2hRecordsLoaded();
    if (!p2hDraftState) return;
    const op = getP2hOperatorProfile();

    const unitInp = document.getElementById('p2h-unit-input');
    const unitCode = String(unitInp ? unitInp.value : p2hDraftState.unitCode).trim().toUpperCase();
    if (!unitCode) {
        if (typeof showToast === 'function') showToast('Pilih atau ketik kode unit terlebih dahulu.', 'warning');
        unitInp?.focus();
        return;
    }

    const glSel = document.getElementById('p2h-gl-select');
    if (glSel && glSel.value) onP2hDraftGlChange(glSel.value);
    if (!p2hDraftState.glNama) {
        if (typeof showToast === 'function') showToast('Pilih Group Leader (GL) yang bertugas.', 'warning');
        glSel?.focus();
        return;
    }

    // Validasi setiap item wajib dicentang sendiri oleh operator
    const uncheckedItem = p2hDraftState.items.find(it => !String(it.status || '').trim());
    if (uncheckedItem) {
        if (typeof showToast === 'function') showToast(`Harap centang item #${uncheckedItem.no} (${uncheckedItem.label}) terlebih dahulu.`, 'warning');
        const rowEl = document.querySelector(`[data-p2h-item-row="${uncheckedItem.no - 1}"]`);
        if (rowEl) {
            rowEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
        return;
    }

    // Validasi alasan wajib untuk Abnormal / NA
    const missingReason = p2hDraftState.items.find(it => (it.status === 'ABNORMAL' || it.status === 'NA') && !String(it.ket || '').trim());
    if (missingReason) {
        if (typeof showToast === 'function') showToast(`Isi alasan untuk item #${missingReason.no} (${missingReason.label}).`, 'warning');
        const inp = document.querySelector(`[data-p2h-ket-input="${missingReason.no - 1}"]`);
        if (inp) {
            inp.scrollIntoView({ behavior: 'smooth', block: 'center' });
            inp.focus();
        }
        return;
    }

    if (!(Number(p2hDraftState.shift) === 1 || Number(p2hDraftState.shift) === 2)) {
        if (typeof showToast === 'function') showToast('Pilih Shift terlebih dahulu.', 'warning');
        return;
    }

    const noteVal = String(document.getElementById('p2h-note-input')?.value || p2hDraftState.note || '').trim();
    const tpl = P2H_TEMPLATES[p2hDraftState.templateKey] || P2H_TEMPLATES.CT;
    const matchedUnitObj = (typeof komisioningState !== 'undefined' && Array.isArray(komisioningState))
        ? komisioningState.find(u => String(u.no_unit || '').trim().toUpperCase() === unitCode)
        : null;
    const dynamicTitle = resolveP2hDynamicFormTitle(unitCode, tpl.key, matchedUnitObj?.model_tipe || '');
    const readiness = computeP2hReadinessStatus(p2hDraftState.items);
    const nowIso = new Date().toISOString();

    const record = {
        id: p2hEditingRecordId || `p2h_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        tanggal: p2hDraftState.tanggal || getP2hTodayIso(),
        jam: p2hEditingRecordId ? (p2hDraftState.jam || getP2hNowTimeStr()) : getP2hNowTimeStr(),
        shift: Number(p2hDraftState.shift) === 2 ? 2 : 1,
        operatorNrp: op.nrp,
        operatorNama: op.nama,
        operatorJabatan: op.jabatan,
        unitCode,
        templateKey: tpl.key,
        templateTitle: dynamicTitle,
        docNo: tpl.docNo,
        glNrp: p2hDraftState.glNrp,
        glNama: p2hDraftState.glNama,
        hazardCode: readiness === 'SIAP OPERASI' ? 'L. OK' : (readiness === 'SIAP OPERASI BERSYARAT' ? 'L. BERSYARAT' : 'L. STOP'),
        readinessStatus: readiness,
        items: p2hDraftState.items.map(it => ({ ...it })),
        note: noteVal || 'Ok',
        approvalStatus: 'PENDING',
        approvedBy: '',
        approvedAt: '',
        createdAt: nowIso,
        updatedAt: nowIso
    };

    const existingIdx = p2hRecordsState.findIndex(r => String(r.id) === String(record.id));
    if (existingIdx >= 0) p2hRecordsState[existingIdx] = record;
    else p2hRecordsState.unshift(record);

    saveP2hRecordsLocal();
    p2hEditingRecordId = null;
    p2hDraftState = null;
    p2hSiagaSubMode = 'status';
    renderP2hSiagaOperatorPage();

    const syncRes = await pushP2hRecordToSupabase(record);
    if (typeof showToast === 'function') {
        if (syncRes.ok) {
            showToast(`P2H unit ${unitCode} berhasil dikirim · Menunggu Approval GL ${record.glNama}.`, 'success');
        } else {
            showToast(`P2H unit ${unitCode} tersimpan lokal. Jalankan SQL p2h_siaga untuk sinkron cloud.`, 'info');
        }
    }
}
window.submitP2hSiagaForm = submitP2hSiagaForm;

function renderP2hSiagaOperatorPage() {
    const container = document.getElementById('global-search-results');
    if (!container) return;
    ensureP2hRecordsLoaded();
    enforceP2hAutoRejectExpired({ syncCloud: true, rerender: false });
    const op = getP2hOperatorProfile();

    const myRecords = p2hRecordsState.filter(r =>
        String(r.operatorNrp || '').trim().toUpperCase() === String(op.nrp || '').trim().toUpperCase()
    );

    const headerBarHtml = `
        <div class="bg-white rounded-2xl border border-gray-200 shadow-2xs p-3 flex items-center justify-between gap-2">
            <div class="flex items-center gap-2.5 min-w-0">
                <button type="button" onclick="closeP2hSiagaPage()"
                    class="w-8 h-8 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-600 flex items-center justify-center shrink-0 cursor-pointer">
                    <i class="fa-solid fa-arrow-left text-xs"></i>
                </button>
                <div class="min-w-0">
                    <h3 class="text-xs sm:text-sm font-bold text-gray-800 truncate">P2H Siaga</h3>
                    <p class="text-[10px] text-gray-500 truncate">${escapeHtml(op.nama)} • ${escapeHtml(op.jabatan)}</p>
                </div>
            </div>
            <div class="flex items-center gap-1.5 shrink-0">
                <button type="button" onclick="p2hSiagaSubMode='status'; renderP2hSiagaOperatorPage()"
                    class="px-2.5 py-1.5 rounded-xl text-[10.5px] font-semibold border transition-colors cursor-pointer ${p2hSiagaSubMode === 'status' ? 'bg-teal-600 text-white border-teal-600' : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'}">
                    Status (${myRecords.length})
                </button>
                <button type="button" onclick="startNewP2hForm()"
                    class="px-2.5 py-1.5 rounded-xl text-[10.5px] font-semibold border transition-colors cursor-pointer ${p2hSiagaSubMode === 'form' ? 'bg-teal-600 text-white border-teal-600' : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'}">
                    <i class="fa-solid fa-plus text-[9px] mr-1"></i>Isi P2H
                </button>
            </div>
        </div>
    `;

    if (p2hSiagaSubMode === 'status') {
        const listHtml = myRecords.length
            ? myRecords.map(rec => {
                const isApproved = rec.approvalStatus === 'FULL_APPROVED';
                const isRejected = rec.approvalStatus === 'REJECTED';
                const isAutoRejected = isP2hAutoRejectedRecord(rec);
                const idSafe = escapeJsString(rec.id);
                const statusBadge = isApproved
                    ? '<span class="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700 border border-emerald-200">Full Approved</span>'
                    : (isAutoRejected
                        ? `<span title="${escapeHtml(rec.approvedBy)}" class="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-red-100 text-red-700 border border-red-200">Auto Reject</span>`
                        : (isRejected
                            ? '<span class="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-red-100 text-red-700 border border-red-200">Ditolak</span>'
                            : '<span class="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">Menunggu Approval</span>'));
                const readyCls = rec.readinessStatus === 'TIDAK SIAP OPERASI'
                    ? 'text-red-600'
                    : (rec.readinessStatus === 'SIAP OPERASI BERSYARAT' ? 'text-amber-600' : 'text-emerald-600');
                const footerInfo = isApproved
                    ? `Disetujui oleh ${escapeHtml(rec.approvedBy || rec.glNama)}`
                    : (isAutoRejected
                        ? `Otomatis ditolak · Lewat batas jam ${Number(rec.shift) === 2 ? '03:00' : '15:00'} WITA`
                        : (isRejected
                            ? `Ditolak oleh ${escapeHtml(rec.approvedBy || rec.glNama)}`
                            : `Jam periksa: ${escapeHtml(rec.jam || '-')}`));
                return `
                    <div class="bg-white rounded-2xl border border-gray-200 shadow-2xs p-3.5 space-y-2.5">
                        <div class="flex items-start justify-between gap-2">
                            <div class="min-w-0">
                                <div class="flex items-center gap-2 flex-wrap">
                                    <span class="text-sm font-extrabold font-mono text-gray-900">${escapeHtml(rec.unitCode)}</span>
                                    <span class="text-[10px] font-semibold text-gray-400">Shift ${rec.shift === 2 ? 'II' : 'I'} • ${escapeHtml(formatP2hDateDisplay(rec.tanggal))}</span>
                                </div>
                                <p class="text-[10.5px] text-gray-500 mt-0.5">${escapeHtml(rec.templateTitle)}</p>
                                <p class="text-[10.5px] font-bold mt-0.5 ${readyCls}">${escapeHtml(rec.readinessStatus)}</p>
                            </div>
                            ${statusBadge}
                        </div>
                        <div class="flex items-center justify-between gap-2 pt-2 border-t border-gray-100">
                            <span class="text-[10px] ${isRejected ? 'text-red-500 font-semibold' : 'text-gray-400'}">
                                ${footerInfo}
                            </span>
                            <div class="flex items-center gap-1.5">
                                <button type="button" onclick="openP2hDocumentPreview('${idSafe}')" title="Pratinjau & Download PDF"
                                    class="p2h-preview-btn inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[11px] font-semibold transition-colors cursor-pointer">
                                    ${getP2hPreviewIconSvg('w-4 h-4')}
                                    <span>Pratinjau</span>
                                </button>
                                ${!isApproved ? `
                                <button type="button" onclick="openP2hOwnCardKebabMenu(this, event, '${idSafe}')" title="Opsi P2H" aria-label="Opsi P2H"
                                    class="w-7 h-7 rounded-full hover:bg-gray-100 text-gray-400 hover:text-gray-700 inline-flex items-center justify-center transition-colors cursor-pointer shrink-0">
                                    <i class="fa-solid fa-ellipsis-vertical text-xs"></i>
                                </button>` : ''}
                            </div>
                        </div>
                    </div>
                `;
            }).join('')
            : `<div class="bg-white rounded-2xl border border-gray-200 p-8 text-center space-y-2">
                <p class="text-xs font-bold text-gray-700">Belum ada P2H yang dikirim</p>
                <p class="text-[11px] text-gray-400">Klik tombol Isi P2H di kanan atas untuk membuat pemeriksaan harian unit.</p>
            </div>`;

        container.innerHTML = `<div class="space-y-3">${headerBarHtml}${listHtml}</div>`;
        return;
    }

    if (!p2hDraftState) initP2hDraftForOperator();
    const unitOptions = getP2hUnitOptionsForCategory(op.category);
    const hasShift = Number(p2hDraftState.shift) === 1 || Number(p2hDraftState.shift) === 2;
    const { dutyGls, otherGls } = hasShift
        ? getP2hDutyGlsForShift(p2hDraftState.tanggal, p2hDraftState.shift)
        : { dutyGls: [], otherGls: [] };

    const unitFieldHtml = op.category === 'exca_dozer'
        ? `
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                    <label class="block text-[10.5px] font-semibold text-gray-600 mb-1">Kode Unit (Ketik Manual)</label>
                    <input type="text" id="p2h-unit-input" value="${escapeHtml(p2hDraftState.unitCode)}"
                        oninput="onP2hDraftUnitChange(this.value, true)" placeholder="Contoh: E209 atau DZ85"
                        class="w-full px-3 py-2 rounded-xl border border-gray-200 bg-gray-50 focus:bg-white text-xs font-mono font-bold uppercase text-gray-800 focus:outline-none focus:ring-2 focus:ring-teal-500">
                </div>
                <div>
                    <label class="block text-[10.5px] font-semibold text-gray-600 mb-1">Jenis Unit</label>
                    <select id="p2h-template-select" onchange="onP2hDraftTemplateChange(this.value)"
                        class="w-full px-3 py-2 rounded-xl border border-gray-200 bg-gray-50 focus:bg-white text-xs font-semibold text-gray-800 focus:outline-none focus:ring-2 focus:ring-teal-500">
                        <option value="EX" ${p2hDraftState.templateKey === 'EX' ? 'selected' : ''}>Excavator (EX)</option>
                        <option value="DZ" ${p2hDraftState.templateKey === 'DZ' ? 'selected' : ''}>Bulldozer (DZ)</option>
                    </select>
                </div>
            </div>
        `
        : `
            <div class="relative">
                <label for="p2h-unit-input" class="block text-[10.5px] font-semibold text-gray-600 mb-1">Kode Unit</label>
                <div class="relative">
                    <input type="text" id="p2h-unit-input" value="${escapeHtml(p2hDraftState.unitCode)}"
                        autocomplete="off"
                        onfocus="openP2hUnitComboList(this.value)"
                        oninput="onP2hUnitComboInput(this.value)"
                        onblur="setTimeout(closeP2hUnitComboList, 160)"
                        placeholder="PILIH / KETIK UNIT..."
                        class="w-full pl-3 pr-9 py-2 rounded-xl border border-gray-200 bg-gray-50 focus:bg-white text-xs font-mono font-bold uppercase text-gray-800 focus:outline-none focus:ring-2 focus:ring-teal-500 transition-all">
                    <button type="button" onmousedown="event.preventDefault(); toggleP2hUnitComboList()" tabindex="-1"
                        class="absolute right-2 top-1/2 -translate-y-1/2 w-6 h-6 rounded-lg text-gray-400 hover:text-gray-600 flex items-center justify-center cursor-pointer">
                        <i id="p2h-unit-combo-chevron" class="fa-solid fa-chevron-down text-[10px] transition-transform duration-200"></i>
                    </button>
                </div>
            </div>
        `;

    const glOptionsHtml = !hasShift
        ? '<option value="">-- Pilih Shift terlebih dahulu --</option>'
        : [
            '<option value="">-- Pilih GL Bertugas --</option>',
            ...(dutyGls.length ? [`<optgroup label="GL Bertugas Shift ${p2hDraftState.shift === 2 ? 'II' : 'I'} (Sesuai Roster)">${dutyGls.map(g => {
                const val = `${g.nrp}||${g.nama}`;
                const sel = (g.nama && g.nama === p2hDraftState.glNama) ? 'selected' : '';
                return `<option value="${escapeHtml(val)}" ${sel}>${escapeHtml(g.nama)} (${escapeHtml(g.nrp || '-')})</option>`;
            }).join('')}</optgroup>`] : []),
            ...(otherGls.length ? [`<optgroup label="GL Lainnya">${otherGls.map(g => {
                const val = `${g.nrp}||${g.nama}`;
                const sel = (g.nama && g.nama === p2hDraftState.glNama) ? 'selected' : '';
                return `<option value="${escapeHtml(val)}" ${sel}>${escapeHtml(g.nama)} (${escapeHtml(g.nrp || '-')})</option>`;
            }).join('')}</optgroup>`] : [])
        ].join('');

    container.innerHTML = `
        <div class="space-y-3 pb-4">
            ${headerBarHtml}

            <div class="relative z-30 bg-white rounded-2xl border border-gray-200 shadow-2xs p-3.5 space-y-3">
                <div class="flex items-center justify-between gap-2 pb-2 border-b border-gray-100">
                    <h4 class="text-xs font-extrabold text-gray-800">Pilih Data Pemeriksaan</h4>
                    <span class="text-[10px] font-mono text-gray-400">${escapeHtml(formatP2hDateDisplay(p2hDraftState.tanggal))}</span>
                </div>

                ${unitFieldHtml}

                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                        <label class="block text-[10.5px] font-semibold text-gray-600 mb-1">Shift</label>
                        <select onchange="onP2hDraftShiftChange(this.value)"
                            class="w-full px-3 py-2 rounded-xl border border-gray-200 bg-gray-50 focus:bg-white text-xs font-semibold text-gray-800 focus:outline-none focus:ring-2 focus:ring-teal-500">
                            <option value="" ${!hasShift ? 'selected' : ''}>-- Pilih Shift --</option>
                            <option value="1" ${Number(p2hDraftState.shift) === 1 ? 'selected' : ''}>Shift I (Siang)</option>
                            <option value="2" ${Number(p2hDraftState.shift) === 2 ? 'selected' : ''}>Shift II (Malam)</option>
                        </select>
                    </div>
                    <div>
                        <label class="block text-[10.5px] font-semibold text-gray-600 mb-1">GL Bertugas (Sesuai Roster)</label>
                        <select id="p2h-gl-select" onchange="onP2hDraftGlChange(this.value)" ${!hasShift ? 'disabled' : ''}
                            class="w-full px-3 py-2 rounded-xl border border-gray-200 bg-gray-50 focus:bg-white text-xs font-semibold text-gray-800 focus:outline-none focus:ring-2 focus:ring-teal-500 disabled:opacity-60">
                            ${glOptionsHtml}
                        </select>
                    </div>
                </div>
            </div>

            <div id="p2h-checklist-section-host" class="relative z-10 space-y-3"></div>
        </div>
    `;
    renderP2hChecklistSectionOnly();
}

function renderP2hChecklistSectionOnly() {
    const host = document.getElementById('p2h-checklist-section-host');
    if (!host || !p2hDraftState) return;

    if (!isP2hDraftHeaderReady()) {
        host.innerHTML = `
            <div class="bg-white rounded-2xl border border-dashed border-gray-200 p-6 text-center space-y-1.5">
                <i class="fa-solid fa-clipboard-list text-lg text-gray-300"></i>
                <p class="text-xs font-semibold text-gray-600">Daftar Pemeriksaan Belum Tampil</p>
                <p class="text-[11px] text-gray-400">Pilih <strong>Kode Unit</strong>, <strong>Shift</strong>, dan <strong>GL Bertugas</strong> di atas terlebih dahulu untuk membuka formulir P2H.</p>
            </div>
        `;
        return;
    }

    const tpl = P2H_TEMPLATES[p2hDraftState.templateKey] || P2H_TEMPLATES.CT;
    const unitCode = String(p2hDraftState.unitCode || '').trim().toUpperCase();
    const matchedUnitObj = (typeof komisioningState !== 'undefined' && Array.isArray(komisioningState))
        ? komisioningState.find(u => String(u.no_unit || '').trim().toUpperCase() === unitCode)
        : null;
    const dynamicTitle = resolveP2hDynamicFormTitle(unitCode, tpl.key, matchedUnitObj?.model_tipe || '');
    const readiness = computeP2hReadinessStatus(p2hDraftState.items);
    const filledCount = p2hDraftState.items.filter(it => Boolean(String(it.status || '').trim())).length;
    const readinessCls = readiness.startsWith('BELUM LENGKAP')
        ? 'bg-gray-100 text-gray-600 border-gray-200'
        : (readiness === 'TIDAK SIAP OPERASI'
            ? 'bg-red-100 text-red-700 border-red-200'
            : (readiness === 'SIAP OPERASI BERSYARAT'
                ? 'bg-amber-100 text-amber-800 border-amber-200'
                : 'bg-emerald-100 text-emerald-700 border-emerald-200'));

    const checklistHtml = p2hDraftState.items.map((it, idx) => {
        const needKet = it.status === 'ABNORMAL' || it.status === 'NA';
        return `
            <div data-p2h-item-row="${idx}" class="py-2.5 flex flex-col gap-2">
                <div class="flex items-start justify-between gap-2">
                    <div class="flex items-start gap-2 min-w-0 flex-1">
                        <span class="w-5 text-[10.5px] font-mono font-bold text-gray-400 shrink-0 pt-0.5">${it.no}.</span>
                        <span class="text-[11.5px] font-semibold text-gray-800 leading-snug">${escapeHtml(it.label)}</span>
                    </div>
                    <div class="flex items-center gap-1 shrink-0">
                        <button type="button" data-p2h-opt="NORMAL" onclick="setP2hItemStatus(${idx}, 'NORMAL')"
                            class="px-2 py-1 rounded-lg text-[10px] font-bold border transition-all cursor-pointer ${it.status === 'NORMAL' ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-white text-gray-500 border-gray-200 hover:bg-emerald-50'}">Normal</button>
                        <button type="button" data-p2h-opt="ABNORMAL" onclick="setP2hItemStatus(${idx}, 'ABNORMAL')"
                            class="px-2 py-1 rounded-lg text-[10px] font-bold border transition-all cursor-pointer ${it.status === 'ABNORMAL' ? 'bg-amber-500 text-white border-amber-500' : 'bg-white text-gray-500 border-gray-200 hover:bg-amber-50'}">Abnormal</button>
                        <button type="button" data-p2h-opt="NA" onclick="setP2hItemStatus(${idx}, 'NA')"
                            class="px-2 py-1 rounded-lg text-[10px] font-bold border transition-all cursor-pointer ${it.status === 'NA' ? 'bg-red-600 text-white border-red-600' : 'bg-white text-gray-500 border-gray-200 hover:bg-red-50'}">NA</button>
                    </div>
                </div>
                <div data-p2h-ket-wrap="${idx}" class="${needKet ? '' : 'hidden'} pl-7">
                    <input type="text" data-p2h-ket-input="${idx}" value="${escapeHtml(it.ket || '')}"
                        oninput="setP2hItemKet(${idx}, this.value)"
                        placeholder="Isi alasan ${it.status === 'NA' ? 'NA' : 'Abnormal'}..."
                        class="w-full px-3 py-1.5 rounded-xl border border-amber-300 bg-amber-50/50 focus:bg-white text-[11px] text-gray-800 focus:outline-none focus:ring-2 focus:ring-amber-400">
                </div>
            </div>
        `;
    }).join('');

    host.innerHTML = `
        <div class="bg-white rounded-2xl border border-gray-200 shadow-2xs p-3.5 space-y-2">
            <div class="flex items-start justify-between gap-2 pb-2.5 border-b border-gray-100">
                <div class="min-w-0">
                    <p class="text-[10px] font-bold uppercase tracking-wider text-teal-600">${escapeHtml(tpl.docNo)}</p>
                    <h4 class="text-xs font-extrabold text-gray-800">FORMULIR P2H ${escapeHtml(dynamicTitle)}</h4>
                    <p class="text-[10px] text-gray-500 mt-0.5">Unit <strong class="font-mono text-gray-700">${escapeHtml(unitCode)}</strong> • <span id="p2h-checklist-progress">Terisi ${filledCount} / ${p2hDraftState.items.length} Item</span></p>
                </div>
            </div>
            <div class="divide-y divide-gray-100">
                ${checklistHtml}
            </div>
        </div>

        <div class="bg-white rounded-2xl border border-gray-200 shadow-2xs p-3.5 space-y-3">
            <div class="flex items-center justify-between gap-2">
                <span class="text-[11px] font-semibold text-gray-600">Status Kesiapan Unit:</span>
                <span id="p2h-live-readiness-badge" class="px-3 py-1 rounded-full text-[11px] font-extrabold border ${readinessCls}">${escapeHtml(readiness)}</span>
            </div>
            <div>
                <label for="p2h-note-input" class="block text-[10.5px] font-semibold text-gray-600 mb-1">Catatan (Note)</label>
                <textarea id="p2h-note-input" rows="2" placeholder="Tulis catatan tambahan (opsional)..."
                    class="w-full px-3 py-2 rounded-xl border border-gray-200 bg-gray-50 focus:bg-white text-xs text-gray-800 focus:outline-none focus:ring-2 focus:ring-teal-500">${escapeHtml(p2hDraftState.note || '')}</textarea>
            </div>
            <button type="button" onclick="submitP2hSiagaForm()"
                class="w-full py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 active:scale-[0.99] text-white text-xs font-bold shadow-sm transition-all cursor-pointer">
                <i class="fa-solid fa-paper-plane mr-1.5"></i>
                <span>${p2hEditingRecordId ? 'Simpan Perubahan P2H' : 'Submit P2H Siaga'}</span>
            </button>
        </div>
    `;
}

/* =====================================================================
 * PRATINJAU DOKUMEN RESMI PPA & DOWNLOAD PDF (A4)
 * ===================================================================== */
function buildP2hOfficialDocumentHtml(rec) {
    const tpl = P2H_TEMPLATES[rec.templateKey] || P2H_TEMPLATES.CT;
    const isSiap = rec.readinessStatus === 'SIAP OPERASI';
    const isBersyarat = rec.readinessStatus === 'SIAP OPERASI BERSYARAT';
    const isTidakSiap = rec.readinessStatus === 'TIDAK SIAP OPERASI';
    const isApproved = rec.approvalStatus === 'FULL_APPROVED';
    const isRejected = rec.approvalStatus === 'REJECTED';
    const isAutoRejected = isP2hAutoRejectedRecord(rec);
    const dateFmt = formatP2hDateDisplay(rec.tanggal);
    const glNameUpper = String((isApproved ? rec.approvedBy : '') || rec.glNama || '-').toUpperCase();
    const opNameUpper = String(rec.operatorNama || '-').toUpperCase();

    const approvedStampSvg = `
        <div class="p2h-stamp-approved" style="display:inline-block;border:2px solid #16A34A;color:#16A34A;font-weight:900;font-size:10px;letter-spacing:1px;padding:1px 7px;border-radius:4px;transform:rotate(-8deg);margin:2px 0;">
            APPROVED
        </div>
    `;

    let logoSrc = 'icons/ppa-logo.png';
    try {
        if (typeof window !== 'undefined' && window.location && /^https?:/.test(window.location.href)) {
            logoSrc = new URL('icons/ppa-logo.png', window.location.href).href;
        }
    } catch (_) { /* pakai path relatif */ }
    const ppaLogoHtml = `<img src="${escapeHtml(logoSrc)}" onerror="this.onerror=null;this.src='https://lh3.googleusercontent.com/d/1haRMrQywYO-EoFGTs45ZyTZzmq5I-Emq'" alt="Logo Perusahaan" style="width:48px;height:48px;object-fit:contain;display:block;margin:0 auto;">`;

    const rowsHtml = (rec.items || []).map(it => {
        const st = String(it.status || 'NORMAL').toUpperCase();
        return `
            <tr>
                <td style="text-align:center;width:28px;padding:1.5px;">${it.no}</td>
                <td style="padding:1.5px;">${escapeHtml(it.label)}</td>
                <td style="text-align:center;width:54px;font-weight:700;padding:1.5px;">${st === 'NORMAL' ? '&#10004;' : ''}</td>
                <td class="${st === 'ABNORMAL' ? 'p2h-mark-abnormal' : ''}" style="text-align:center;width:62px;font-weight:700;color:#B45309;padding:1.5px;">${st === 'ABNORMAL' ? '&#10004;' : ''}</td>
                <td class="${st === 'NA' ? 'p2h-mark-na' : ''}" style="text-align:center;width:44px;font-weight:700;color:#DC2626;padding:1.5px;">${st === 'NA' ? '&#10004;' : ''}</td>
                <td style="padding:1.5px;">${escapeHtml(it.ket || '')}</td>
                <td style="text-align:center;width:115px;font-size:9px;font-weight:700;padding:1.5px;">${isApproved ? escapeHtml(glNameUpper) : ''}</td>
            </tr>
        `;
    }).join('');

    return `
        <div class="p2h-doc-sheet" style="background:#FFFFFF;color:#111111;font-family:Arial,Helvetica,sans-serif;font-size:10px;line-height:1.25;border:1.5px solid #111111;padding:8px;">
            <div style="margin-bottom:6px;padding:1px 2px;">
                <div style="font-size:12px;font-weight:800;letter-spacing:0.3px;color:#111111;">P2H SIAGA Support Equipment</div>
                <div style="font-size:9.5px;font-style:italic;color:#444444;margin-top:1px;">dipakai jika aplikasi SS6 tidak bisa untuk di operasikan.</div>
            </div>
            <table style="width:100%;border-collapse:collapse;border:1px solid #111111;">
                <tr>
                    <td rowspan="3" style="width:82px;text-align:center;vertical-align:middle;border:1px solid #111111;padding:4px;">${ppaLogoHtml}</td>
                    <td rowspan="3" style="text-align:center;vertical-align:middle;border:1px solid #111111;padding:6px;font-weight:800;font-size:11px;">
                        FORMULIR<br>PEMERIKSAAN PERAWATAN HARIAN (P2H)<br>${escapeHtml(rec.templateTitle || resolveP2hDynamicFormTitle(rec.unitCode, tpl.key))}
                    </td>
                    <td style="width:105px;border:1px solid #111111;padding:3px 6px;font-weight:700;">No Dokumen</td>
                    <td style="width:130px;border:1px solid #111111;padding:3px 6px;font-weight:700;">${escapeHtml(rec.docNo || tpl.docNo)}</td>
                </tr>
                <tr>
                    <td style="border:1px solid #111111;padding:3px 6px;font-weight:700;">Revisi</td>
                    <td style="border:1px solid #111111;padding:3px 6px;">${escapeHtml(tpl.revisi)}</td>
                </tr>
                <tr>
                    <td style="border:1px solid #111111;padding:3px 6px;font-weight:700;">Tanggal Efektif</td>
                    <td style="border:1px solid #111111;padding:3px 6px;">${escapeHtml(tpl.effectiveDate)}</td>
                </tr>
            </table>

            <table style="width:100%;border-collapse:collapse;border:1px solid #111111;margin-top:6px;">
                <tr>
                    <td style="width:82px;border:1px solid #111111;padding:4px 6px;font-weight:700;">Nama Opt</td>
                    <td style="width:175px;border:1px solid #111111;padding:4px 6px;font-weight:700;">${escapeHtml(opNameUpper)}</td>
                    <td style="border:1px solid #111111;padding:4px 6px;font-weight:700;">MENYATAKAN BAHWA SEMUA ITEM TELAH DIPERIKSA DAN UNIT</td>
                    <td style="width:135px;border:1px solid #111111;padding:3px 6px;text-align:center;font-weight:700;">Mengetahui,<br>Group Leader</td>
                    <td style="width:135px;border:1px solid #111111;padding:3px 6px;text-align:center;font-weight:700;">Dilakukan Oleh,<br>Operator</td>
                </tr>
                <tr>
                    <td style="border:1px solid #111111;padding:4px 6px;font-weight:700;">Kode Unit</td>
                    <td style="border:1px solid #111111;padding:4px 6px;font-weight:700;">${escapeHtml(rec.unitCode)}</td>
                    <td style="border:1px solid #111111;padding:4px 6px;font-weight:700;">${isSiap ? '&#9745;' : '&#9744;'} SIAP OPERASI</td>
                    <td rowspan="2" style="border:1px solid #111111;padding:4px;text-align:center;vertical-align:middle;">
                        ${isApproved ? approvedStampSvg : (isRejected ? `<div class="p2h-mark-na" style="font-size:9.5px;color:#DC2626;font-weight:900;">${isAutoRejected ? 'AUTO REJECT' : 'DITOLAK'}</div>` : '<div class="p2h-stamp-pending" style="font-size:9px;color:#B45309;font-weight:700;">MENUNGGU APPROVAL</div>')}
                        <div style="font-size:8.5px;font-weight:700;margin-top:3px;">( ${escapeHtml(glNameUpper)} )</div>
                    </td>
                    <td rowspan="2" style="border:1px solid #111111;padding:4px;text-align:center;vertical-align:middle;">
                        ${approvedStampSvg}
                        <div style="font-size:8.5px;font-weight:700;margin-top:3px;">( ${escapeHtml(opNameUpper)} )</div>
                    </td>
                </tr>
                <tr>
                    <td style="border:1px solid #111111;padding:4px 6px;font-weight:700;">Date/Tgl</td>
                    <td style="border:1px solid #111111;padding:4px 6px;font-weight:700;">${escapeHtml(dateFmt)}</td>
                    <td style="border:1px solid #111111;padding:4px 6px;font-weight:700;">
                        <div>${isBersyarat ? '&#9745;' : '&#9744;'} SIAP OPERASI BERSYARAT</div>
                        <div style="margin-top:2px;">${isTidakSiap ? '&#9745;' : '&#9744;'} TIDAK SIAP OPERASI</div>
                    </td>
                </tr>
                <tr>
                    <td colspan="3" style="border:none;padding:5px 4px;font-weight:700;">
                        <span style="margin-right:36px;">SHIFT</span>
                        <span style="margin-right:28px;">${rec.shift === 1 ? '&#9745;' : '&#9744;'} I</span>
                        <span style="margin-right:36px;">${rec.shift === 2 ? '&#9745;' : '&#9744;'} II</span>
                        <span style="margin-right:36px;">Jam Pemeriksaan : ${escapeHtml(rec.jam || '-')}</span>
                        <span>Hazard Code : ${escapeHtml(rec.hazardCode || 'L. OK')}</span>
                    </td>
                    <td style="border:1px solid #111111;padding:3px 6px;font-weight:700;font-size:9px;">Date : ${isApproved ? escapeHtml(dateFmt) : '-'}</td>
                    <td style="border:1px solid #111111;padding:3px 6px;font-weight:700;font-size:9px;">Date : ${escapeHtml(dateFmt)}</td>
                </tr>
            </table>

            <div style="text-align:center;font-weight:800;margin:6px 0 3px;">Pemeriksaan</div>
            <table class="p2h-doc-grid" style="width:100%;border-collapse:collapse;border:1px solid #111111;font-size:9.5px;">
                <thead>
                    <tr style="background:#F8FAFC;font-weight:800;">
                        <th style="border:1px solid #111111;padding:1.5px;">No</th>
                        <th style="border:1px solid #111111;padding:1.5px;">Jenis</th>
                        <th style="border:1px solid #111111;padding:1.5px;">Normal</th>
                        <th style="border:1px solid #111111;padding:1.5px;">Abnormal</th>
                        <th style="border:1px solid #111111;padding:1.5px;">NA</th>
                        <th style="border:1px solid #111111;padding:1.5px;">Ket</th>
                        <th style="border:1px solid #111111;padding:1.5px;">Pengawas</th>
                    </tr>
                </thead>
                <tbody>
                    ${rowsHtml}
                </tbody>
            </table>

            <div style="border:1px solid #111111;margin-top:6px;padding:6px 8px;min-height:48px;">
                <span style="font-weight:700;">Note :</span>
                <span style="margin-left:10px;">${escapeHtml(rec.note || 'Ok')}</span>
            </div>
        </div>
    `;
}

function openP2hDocumentPreview(recordId) {
    ensureP2hRecordsLoaded();
    const rec = p2hRecordsState.find(r => String(r.id) === String(recordId));
    if (!rec) return;

    let modal = document.getElementById('modal-p2h-doc-preview');
    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'modal-p2h-doc-preview';
        modal.className = 'fixed inset-0 z-[96] hidden items-center justify-center bg-black/65 backdrop-blur-xs p-2 sm:p-4';
        modal.addEventListener('click', (e) => {
            if (e.target === modal) closeP2hDocumentPreview();
        });
        modal.innerHTML = `
            <div class="relative w-full max-w-5xl bg-white rounded-2xl border border-gray-200 shadow-2xl overflow-hidden flex flex-col max-h-[94vh]">
                <div class="px-4 py-3 border-b border-gray-200 flex items-center justify-between gap-2 bg-gray-50 shrink-0">
                    <div class="min-w-0">
                        <h3 id="p2h-prev-modal-title" class="text-xs sm:text-sm font-bold text-gray-800 truncate">Pratinjau Dokumen P2H</h3>
                    </div>
                    <div class="flex items-center gap-2 shrink-0">
                        <button type="button" id="btn-p2h-download-pdf"
                            class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer">
                            <i class="fa-solid fa-file-pdf text-[11px]"></i>
                            <span>Download PDF</span>
                        </button>
                        <button type="button" onclick="closeP2hDocumentPreview()"
                            class="w-8 h-8 rounded-xl bg-white hover:bg-gray-100 border border-gray-200 text-gray-500 flex items-center justify-center cursor-pointer">
                            <i class="fa-solid fa-xmark text-xs"></i>
                        </button>
                    </div>
                </div>
                <div id="p2h-prev-modal-body" class="p-3 sm:p-5 overflow-auto flex-1 bg-gray-100"></div>
            </div>
        `;
        document.body.appendChild(modal);
    }

    const titleEl = document.getElementById('p2h-prev-modal-title');
    const bodyEl = document.getElementById('p2h-prev-modal-body');
    const dlBtn = document.getElementById('btn-p2h-download-pdf');

    if (titleEl) titleEl.textContent = `P2H ${rec.unitCode} · ${rec.operatorNama} (${formatP2hDateDisplay(rec.tanggal)})`;
    if (bodyEl) {
        bodyEl.innerHTML = `<div class="min-w-[760px] max-w-[920px] mx-auto shadow-md">${buildP2hOfficialDocumentHtml(rec)}</div>`;
    }
    if (dlBtn) {
        dlBtn.onclick = () => downloadP2hPdf(rec.id);
    }

    modal.classList.remove('hidden');
    modal.classList.add('flex');
}
window.openP2hDocumentPreview = openP2hDocumentPreview;

function closeP2hDocumentPreview() {
    const modal = document.getElementById('modal-p2h-doc-preview');
    if (modal) {
        modal.classList.add('hidden');
        modal.classList.remove('flex');
    }
}
window.closeP2hDocumentPreview = closeP2hDocumentPreview;

function downloadP2hPdf(recordId) {
    ensureP2hRecordsLoaded();
    const rec = p2hRecordsState.find(r => String(r.id) === String(recordId));
    if (!rec) return;
    const htmlBody = buildP2hOfficialDocumentHtml(rec);
    const fileTitle = `P2H_${rec.unitCode}_${rec.tanggal}_Shift${rec.shift}`.replace(/[^A-Za-z0-9_-]/g, '_');

    const win = window.open('', '_blank');
    if (!win) {
        if (typeof showToast === 'function') showToast('Izinkan pop-up browser untuk mengunduh PDF P2H.', 'warning');
        return;
    }
    win.document.write(`<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="utf-8">
<title>${escapeHtml(fileTitle)}</title>
<style>
    @page { size: A4 portrait; margin: 7mm; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    body { margin: 0; padding: 0; background: #FFFFFF; }
    .p2h-doc-grid td, .p2h-doc-grid th { border: 1px solid #111111; padding: 1.5px !important; }
</style>
</head>
<body>
    ${htmlBody}
    <script>
        window.onload = function() { setTimeout(function() { window.print(); }, 250); };
    </script>
</body>
</html>`);
    win.document.close();
}
window.downloadP2hPdf = downloadP2hPdf;

/* =====================================================================
 * GL & ADMIN VIEW: MENU "APPROVAL P2H SIAGA" DI UTILITAS & OPERASI UNIT
 * ===================================================================== */
function ensureUtilitasP2hDom() {
    if (typeof document === 'undefined') return;
    const subWrap = document.getElementById('utilitas-submenu');
    if (subWrap && !document.getElementById('sidebar-btn-utilitas-p2h')) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.id = 'sidebar-btn-utilitas-p2h';
        btn.setAttribute('data-subnav-utilitas', 'p2h');
        btn.setAttribute('onclick', "navigateTo('utilitas', 'p2h')");
        btn.className = 'subnav-utilitas-item w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium text-gray-600 hover:bg-gray-100 hover:text-gray-900 text-left focus:outline-none transition-colors';
        btn.innerHTML = '<span class="flex items-center gap-2 min-w-0"><span class="w-1.5 h-1.5 rounded-full bg-gray-300 shrink-0"></span><span class="truncate">Approval P2H Siaga</span></span><span id="sidebar-utilitas-p2h-badge" class="hidden px-1.5 py-0.5 rounded-full bg-red-500 text-white text-[10px] font-bold leading-none shrink-0">0</span>';
        subWrap.appendChild(btn);
    }

    const parentUtilBtn = document.getElementById('sidebar-btn-utilitas');
    if (parentUtilBtn && !document.getElementById('sidebar-utilitas-parent-p2h-badge')) {
        const chev = parentUtilBtn.querySelector('.fa-chevron-right, .fa-chevron-down, #utilitas-chevron');
        const pBadge = document.createElement('span');
        pBadge.id = 'sidebar-utilitas-parent-p2h-badge';
        pBadge.className = 'hidden ml-auto mr-1.5 px-1.5 py-0.5 rounded-full bg-red-500 text-white text-[10px] font-bold leading-none shrink-0';
        pBadge.textContent = '0';
        if (chev && chev.parentNode === parentUtilBtn) {
            parentUtilBtn.insertBefore(pBadge, chev);
        } else {
            parentUtilBtn.appendChild(pBadge);
        }
    }

    const utilSec = document.getElementById('section-utilitas');
    if (utilSec && !document.getElementById('utilitas-tab-p2h')) {
        const panel = document.createElement('div');
        panel.id = 'utilitas-tab-p2h';
        panel.className = 'hidden flex-1 flex-col space-y-3 min-h-0';
        panel.innerHTML = '<div id="utilitas-p2h-host" class="space-y-3"></div>';
        utilSec.appendChild(panel);
    }

    updateP2hApprovalBadges();
}
window.ensureUtilitasP2hDom = ensureUtilitasP2hDom;

function canCurrentUserApproveP2h() {
    const role = (typeof getNormalizedAccessRole === 'function') ? getNormalizedAccessRole() : '';
    return role === 'gl';
}

async function approveP2hRecordByGl(recordId) {
    if (!canCurrentUserApproveP2h()) {
        if (typeof showToast === 'function') showToast('Hanya Group Leader (GL) yang memiliki akses approve P2H.', 'warning');
        return;
    }
    ensureP2hRecordsLoaded();
    const rec = p2hRecordsState.find(r => String(r.id) === String(recordId));
    if (!rec) return;
    if (!isP2hRecordAssignedToGl(rec)) {
        if (typeof showToast === 'function') showToast('P2H ini ditujukan ke Group Leader lain.', 'warning');
        return;
    }
    if (isP2hApprovalExpired(rec)) {
        enforceP2hAutoRejectExpired({ syncCloud: true, rerender: true });
        if (typeof showToast === 'function') {
            showToast(`Batas waktu approval P2H (${Number(rec.shift) === 2 ? '03:00 WITA Shift II' : '15:00 WITA Shift I'}) sudah lewat. P2H otomatis ditolak.`, 'warning');
        }
        return;
    }
    const confirmed = await openP2hConfirmDialog({
        title: 'Approve P2H?',
        message: `Setujui dan pindahkan P2H unit ${rec.unitCode} (${rec.operatorNama}) ke daftar Approved?`,
        confirmLabel: 'Ya, Approve',
        cancelLabel: 'Batal',
        iconClass: 'fa-check',
        danger: false
    });
    if (!confirmed) return;

    const actor = (typeof getActiveUserProfile === 'function') ? getActiveUserProfile() : null;
    const approverName = String(actor?.nama || rec.glNama || 'Group Leader').trim();
    rec.approvalStatus = 'FULL_APPROVED';
    rec.approvedBy = approverName;
    rec.approvedAt = new Date().toISOString();
    rec.updatedAt = rec.approvedAt;

    saveP2hRecordsLocal();
    refreshP2hActiveViews();

    await pushP2hRecordToSupabase(rec);
    if (typeof showToast === 'function') {
        showToast(`P2H ${rec.unitCode} (${rec.operatorNama}) berhasil di-approve.`, 'success');
    }
}
window.approveP2hRecordByGl = approveP2hRecordByGl;

async function rejectP2hRecordByGl(recordId) {
    if (!canCurrentUserApproveP2h()) {
        if (typeof showToast === 'function') showToast('Hanya Group Leader (GL) yang memiliki akses menolak P2H.', 'warning');
        return;
    }
    ensureP2hRecordsLoaded();
    const rec = p2hRecordsState.find(r => String(r.id) === String(recordId));
    if (!rec) return;
    if (!isP2hRecordAssignedToGl(rec)) {
        if (typeof showToast === 'function') showToast('P2H ini ditujukan ke Group Leader lain.', 'warning');
        return;
    }
    if (isP2hApprovalExpired(rec)) {
        enforceP2hAutoRejectExpired({ syncCloud: true, rerender: true });
        if (typeof showToast === 'function') {
            showToast(`Batas waktu approval P2H (${Number(rec.shift) === 2 ? '03:00 WITA Shift II' : '15:00 WITA Shift I'}) sudah lewat. P2H otomatis ditolak.`, 'warning');
        }
        return;
    }
    const confirmed = await openP2hConfirmDialog({
        title: 'Tolak P2H?',
        message: `Tolak P2H unit ${rec.unitCode} (${rec.operatorNama})?`,
        confirmLabel: 'Tolak',
        cancelLabel: 'Batal',
        iconClass: 'fa-xmark'
    });
    if (!confirmed) return;

    const actor = (typeof getActiveUserProfile === 'function') ? getActiveUserProfile() : null;
    const approverName = String(actor?.nama || rec.glNama || 'Group Leader').trim();
    rec.approvalStatus = 'REJECTED';
    rec.approvedBy = approverName;
    rec.approvedAt = new Date().toISOString();
    rec.updatedAt = rec.approvedAt;

    saveP2hRecordsLocal();
    refreshP2hActiveViews();

    await pushP2hRecordToSupabase(rec);
    if (typeof showToast === 'function') {
        showToast(`P2H ${rec.unitCode} (${rec.operatorNama}) ditolak.`, 'info');
    }
}
window.rejectP2hRecordByGl = rejectP2hRecordByGl;

async function deleteP2hRecordByAdmin(recordId) {
    ensureP2hRecordsLoaded();
    const rec = p2hRecordsState.find(r => String(r.id) === String(recordId));
    if (!rec) return;
    const confirmed = await openP2hConfirmDialog({
        title: 'Hapus Data P2H?',
        message: `Hapus data P2H unit ${rec.unitCode} (${rec.operatorNama})?`,
        subtext: 'Data yang dihapus tidak dapat dikembalikan.',
        confirmLabel: 'Hapus',
        cancelLabel: 'Batal',
        iconClass: 'fa-trash'
    });
    if (!confirmed) return;
    if (typeof pushItemsToRecycleBin === 'function') pushItemsToRecycleBin('p2h', [rec]);
    p2hRecordsState = p2hRecordsState.filter(r => String(r.id) !== String(recordId));
    saveP2hRecordsLocal();
    refreshP2hActiveViews();
    await deleteP2hRecordFromSupabase(recordId);
    if (typeof showToast === 'function') showToast('Data P2H berhasil dihapus.', 'success');
}
window.deleteP2hRecordByAdmin = deleteP2hRecordByAdmin;

let utilitasP2hActiveSubTab = 'pending'; // 'pending' (Minta Approval P2H) | 'approved' (All P2H Approved)

function switchUtilitasP2hSubTab(tab) {
    utilitasP2hActiveSubTab = tab === 'approved' ? 'approved' : 'pending';
    updateUtilitasP2hSubTabUi();
    renderUtilitasP2hRowsOnly();
}
window.switchUtilitasP2hSubTab = switchUtilitasP2hSubTab;

function updateUtilitasP2hSubTabUi() {
    const btnPending = document.getElementById('btn-util-p2h-tab-pending');
    const btnApproved = document.getElementById('btn-util-p2h-tab-approved');
    const activeCls = 'px-3 py-1.5 rounded-lg text-xs font-semibold bg-white text-teal-700 shadow-sm transition-all inline-flex items-center gap-1.5 cursor-pointer';
    const inactiveCls = 'px-3 py-1.5 rounded-lg text-xs font-medium text-gray-600 hover:text-gray-800 transition-all inline-flex items-center gap-1.5 cursor-pointer';
    if (btnPending) btnPending.className = utilitasP2hActiveSubTab === 'pending' ? activeCls : inactiveCls;
    if (btnApproved) btnApproved.className = utilitasP2hActiveSubTab === 'approved' ? activeCls : inactiveCls;
}

function normalizeWaPhoneForP2h(rawPhone) {
    let digits = String(rawPhone || '').replace(/\D+/g, '');
    if (!digits) return '';
    if (digits.startsWith('0')) digits = '62' + digits.slice(1);
    else if (digits.startsWith('8')) digits = '62' + digits;
    return digits.length >= 9 ? digits : '';
}

function lookupGlContactForP2h(glNrp, glNama) {
    const list = (typeof manpowerState !== 'undefined' && Array.isArray(manpowerState)) ? manpowerState : [];
    const nrpKey = String(glNrp || '').trim().toUpperCase();
    const namaKey = normalizeP2hGlName(glNama);
    const mp = list.find(m => {
        const mNrp = String(m?.nrp || '').trim().toUpperCase();
        const mNama = normalizeP2hGlName(m?.nama);
        return (nrpKey && mNrp === nrpKey) || (namaKey && mNama === namaKey);
    });
    return mp ? normalizeWaPhoneForP2h(mp.kontak || mp.no_wa || mp.wa || '') : '';
}

function remindGlForP2hApproval(recordId) {
    ensureP2hRecordsLoaded();
    const rec = p2hRecordsState.find(r => String(r.id) === String(recordId));
    if (!rec) return;

    const glName = String(rec.glNama || 'Group Leader').trim();
    const tglLabel = formatP2hDateDisplay(rec.tanggal);
    const shiftLabel = rec.shift === 2 ? 'Shift II' : 'Shift I';
    const msg = [
        `Halo Pak ${glName},`,
        `Mohon bantuannya untuk melakukan *Approval P2H Siaga* berikut:`,
        `• Unit: *${rec.unitCode || '-'}*`,
        `• Operator: ${rec.operatorNama || '-'} (${rec.operatorNrp || '-'})`,
        `• Tanggal / Shift: ${tglLabel} (${shiftLabel})`,
        `• Status Kesiapan: ${rec.readinessStatus || '-'}`,
        `Silakan buka menu *Utilitas & Operasi Unit → Approval P2H Siaga* di PANTAU SE. Terima kasih.`
    ].join('\n');

    const waNumber = lookupGlContactForP2h(rec.glNrp, rec.glNama);
    if (waNumber) {
        window.open(`https://wa.me/${waNumber}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
        if (typeof showToast === 'function') {
            showToast(`Membuka WhatsApp reminder untuk ${glName}.`, 'success');
        }
        return;
    }

    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        navigator.clipboard.writeText(msg).then(() => {
            if (typeof showToast === 'function') {
                showToast(`No. WA ${glName} belum terdaftar di Data Manpower. Teks reminder disalin ke clipboard.`, 'info');
            }
        }).catch(() => {
            if (typeof showToast === 'function') {
                showToast(`No. WA ${glName} belum terdaftar di Data Manpower.`, 'warning');
            }
        });
    } else if (typeof showToast === 'function') {
        showToast(`No. WA ${glName} belum terdaftar di Data Manpower.`, 'warning');
    }
}
window.remindGlForP2hApproval = remindGlForP2hApproval;

function getUtilitasP2hBuckets() {
    ensureP2hRecordsLoaded();
    const role = (typeof getNormalizedAccessRole === 'function') ? getNormalizedAccessRole() : '';
    const activeGl = getCurrentActiveGlIdentity();

    const pendingRecords = p2hRecordsState.filter(r => {
        const st = String(r.approvalStatus || 'PENDING').toUpperCase();
        if (st === 'FULL_APPROVED') return false;
        // GL hanya melihat permintaan approval sesuai nama/NRP GL yang dipakai
        if (role === 'gl' && activeGl && !isP2hRecordAssignedToGl(r, activeGl)) return false;
        return true;
    });

    const approvedRecords = p2hRecordsState.filter(r => {
        return String(r.approvalStatus || '').toUpperCase() === 'FULL_APPROVED';
    });

    return { pendingRecords, approvedRecords, role, activeGl };
}

function renderUtilitasP2hRowsOnly() {
    const tbody = document.getElementById('util-p2h-tbody');
    if (!tbody) return;
    const { pendingRecords, approvedRecords, role } = getUtilitasP2hBuckets();

    const pendingBadge = document.getElementById('util-p2h-tab-pending-count');
    const approvedBadge = document.getElementById('util-p2h-tab-approved-count');
    const waitingApprovalCount = pendingRecords.filter(r => String(r.approvalStatus || 'PENDING').toUpperCase() === 'PENDING').length;
    if (pendingBadge) {
        pendingBadge.textContent = String(waitingApprovalCount);
        pendingBadge.classList.toggle('hidden', waitingApprovalCount === 0);
    }
    if (approvedBadge) {
        approvedBadge.textContent = String(approvedRecords.length);
    }

    const canApprove = canCurrentUserApproveP2h();
    const isAdminOrSection = role === 'admin' || role === 'section';
    const isApprovedTab = utilitasP2hActiveSubTab === 'approved';
    const sourceRows = isApprovedTab ? approvedRecords : pendingRecords;

    const prevSearch = (document.getElementById('util-p2h-search')?.value || '').trim().toLowerCase();
    const filtered = sourceRows.filter(r => {
        if (!prevSearch) return true;
        const hay = `${r.operatorNrp} ${r.operatorNama} ${r.unitCode} ${r.glNama} ${r.approvedBy || ''} ${r.readinessStatus}`.toLowerCase();
        return hay.includes(prevSearch);
    });

    const emptyMsg = isApprovedTab
        ? 'Belum ada laporan P2H yang sudah di-approve.'
        : (role === 'gl'
            ? 'Tidak ada permintaan approval P2H untuk Anda saat ini.'
            : 'Semua laporan P2H sudah di-approve / belum ada permintaan approval.');

    tbody.innerHTML = filtered.length
        ? filtered.map(rec => {
            const isApproved = rec.approvalStatus === 'FULL_APPROVED';
            const isRejected = rec.approvalStatus === 'REJECTED';
            const isAutoRejected = isP2hAutoRejectedRecord(rec);
            const idSafe = escapeJsString(rec.id);
            const readyBadge = rec.readinessStatus === 'TIDAK SIAP OPERASI'
                ? '<span class="text-[11px] font-bold text-red-600">Tidak Siap</span>'
                : (rec.readinessStatus === 'SIAP OPERASI BERSYARAT'
                    ? '<span class="text-[11px] font-bold text-amber-600">Bersyarat</span>'
                    : '<span class="text-[11px] font-bold text-emerald-600">Siap Operasi</span>');
            const approvalBadge = isApproved
                ? '<span class="text-[11px] font-bold text-emerald-600">Full Approved</span>'
                : (isAutoRejected
                    ? `<span title="${escapeHtml(rec.approvedBy)}" class="text-[11px] font-bold text-red-600">Auto Reject</span>`
                    : (isRejected
                        ? '<span class="text-[11px] font-bold text-red-600">Ditolak</span>'
                        : '<span class="text-[11px] font-bold text-amber-600">Menunggu</span>'));
            const glInfoLabel = isApproved
                ? (rec.approvedBy || rec.glNama || '-')
                : (rec.glNama || '-');

            return `
                <tr class="hover:bg-gray-50/70 transition-colors">
                    <td class="hidden sm:table-cell px-3 py-2.5 font-mono text-[11px] font-semibold text-gray-700 whitespace-nowrap">${escapeHtml(rec.operatorNrp || '-')}</td>
                    <td class="px-3 py-2.5 text-xs font-bold text-gray-800">
                        <div class="leading-snug">${escapeHtml(rec.operatorNama || '-')}</div>
                        <div class="sm:hidden text-[10px] font-normal text-gray-400 mt-0.5">${escapeHtml(formatP2hDateDisplay(rec.tanggal))} · Shift ${rec.shift === 2 ? 'II' : 'I'}</div>
                    </td>
                    <td class="hidden sm:table-cell px-3 py-2.5 text-xs text-gray-600 whitespace-nowrap">
                        ${escapeHtml(formatP2hDateDisplay(rec.tanggal))} · Shift ${rec.shift === 2 ? 'II' : 'I'}
                    </td>
                    <td class="px-3 py-2.5 whitespace-nowrap">
                        <div class="inline-flex flex-wrap items-center gap-2">
                            <span class="font-mono text-xs font-bold text-gray-800">${escapeHtml(rec.unitCode)}</span>
                            ${readyBadge}
                        </div>
                    </td>
                    <td class="hidden sm:table-cell px-3 py-2.5 whitespace-nowrap">
                        <div class="inline-flex flex-wrap items-center gap-2">
                            <span class="text-xs font-semibold text-gray-700">${escapeHtml(glInfoLabel)}</span>
                            ${approvalBadge}
                        </div>
                    </td>
                    <td class="px-3 py-2.5 whitespace-nowrap text-right">
                        <div class="inline-flex items-center justify-end gap-1.5">
                            ${(!isApprovedTab && canApprove && !isApproved && !isRejected) ? `
                            <button type="button" onclick="approveP2hRecordByGl('${idSafe}')" title="Approve P2H"
                                class="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white shadow-2xs transition-colors cursor-pointer">
                                <i class="fa-solid fa-check text-xs"></i>
                            </button>
                            <button type="button" onclick="rejectP2hRecordByGl('${idSafe}')" title="Tolak (Reject) P2H"
                                class="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-red-600 hover:bg-red-700 text-white shadow-2xs transition-colors cursor-pointer">
                                <i class="fa-solid fa-xmark text-xs"></i>
                            </button>` : ''}
                            ${(!isApprovedTab && isAdminOrSection && !isApproved && !isRejected) ? `
                            <button type="button" onclick="remindGlForP2hApproval('${idSafe}')" title="Reminder GL (${escapeHtml(rec.glNama || 'GL')}) via WhatsApp"
                                class="inline-flex items-center gap-1 px-2.5 h-8 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-[10.5px] font-semibold shadow-2xs transition-colors cursor-pointer">
                                <i class="fa-solid fa-bell text-[10px]"></i>
                                <span class="hidden md:inline">Reminder GL</span>
                            </button>` : ''}
                            ${(isApprovedTab || (!canApprove && !isAdminOrSection) || isRejected) ? `<span class="sm:hidden">${approvalBadge}</span>` : ''}
                            <button type="button" onclick="openP2hDocumentPreview('${idSafe}')" title="Pratinjau & Download PDF"
                                class="p2h-preview-btn inline-flex items-center justify-center w-8 h-8 rounded-lg border transition-colors cursor-pointer">
                                ${getP2hPreviewIconSvg('w-4 h-4')}
                            </button>
                        </div>
                    </td>
                </tr>
            `;
        }).join('')
        : `<tr><td colspan="6" class="py-10 text-center text-xs text-gray-400">${emptyMsg}</td></tr>`;
}
window.renderUtilitasP2hRowsOnly = renderUtilitasP2hRowsOnly;

function renderUtilitasP2hTab() {
    ensureUtilitasP2hDom();
    ensureP2hRecordsLoaded();
    enforceP2hAutoRejectExpired({ syncCloud: true, rerender: false });
    pullP2hRecordsFromSupabase(true);
    const host = document.getElementById('utilitas-p2h-host');
    if (!host) return;

    if (!document.getElementById('util-p2h-tbody')) {
        host.innerHTML = `
            <!-- 2 Bar Menu: Minta Approval P2H & All P2H Approved -->
            <div class="flex flex-wrap items-center justify-between gap-2.5">
                <div class="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-gray-100 border border-gray-200/80">
                    <button type="button" id="btn-util-p2h-tab-pending" onclick="switchUtilitasP2hSubTab('pending')"
                        class="px-3 py-1.5 rounded-lg text-xs font-semibold bg-white text-teal-700 shadow-sm transition-all inline-flex items-center gap-1.5 cursor-pointer">
                        <i class="fa-solid fa-clock text-[11px]"></i>
                        <span>Minta Approval P2H</span>
                        <span id="util-p2h-tab-pending-count" class="hidden px-1.5 py-0.5 rounded-full bg-red-500 text-white text-[9.5px] font-bold leading-none">0</span>
                    </button>
                    <button type="button" id="btn-util-p2h-tab-approved" onclick="switchUtilitasP2hSubTab('approved')"
                        class="px-3 py-1.5 rounded-lg text-xs font-medium text-gray-600 hover:text-gray-800 transition-all inline-flex items-center gap-1.5 cursor-pointer">
                        <i class="fa-solid fa-circle-check text-[11px]"></i>
                        <span>All P2H Approved</span>
                        <span id="util-p2h-tab-approved-count" class="px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[9.5px] font-bold leading-none">0</span>
                    </button>
                </div>
            </div>

            <div class="bg-white rounded-2xl border border-gray-200 shadow-2xs p-3">
                <div class="relative w-full sm:max-w-xs">
                    <i class="fa-solid fa-magnifying-glass absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-xs"></i>
                    <input type="text" id="util-p2h-search" oninput="renderUtilitasP2hRowsOnly()"
                        placeholder="Cari NRP, nama, unit, atau GL..."
                        class="w-full pl-8 pr-3 py-2 rounded-xl border border-gray-200 bg-gray-50 focus:bg-white text-xs text-gray-800 focus:outline-none focus:ring-2 focus:ring-teal-500">
                </div>
            </div>

            <div class="bg-white rounded-2xl border border-gray-200 shadow-2xs overflow-x-auto">
                <table class="w-full text-left border-collapse">
                    <thead>
                        <tr class="bg-gray-50 border-b border-gray-200 text-[10.5px] font-bold uppercase tracking-wider text-gray-500">
                            <th class="hidden sm:table-cell px-3 py-2.5">NRP</th>
                            <th class="px-3 py-2.5">Nama</th>
                            <th class="hidden sm:table-cell px-3 py-2.5">Tanggal</th>
                            <th class="px-3 py-2.5">Unit</th>
                            <th class="hidden sm:table-cell px-3 py-2.5">GL / Status</th>
                            <th class="px-3 py-2.5 text-right">Aksi</th>
                        </tr>
                    </thead>
                    <tbody id="util-p2h-tbody" class="divide-y divide-gray-100"></tbody>
                </table>
            </div>
        `;
    }
    updateUtilitasP2hSubTabUi();
    renderUtilitasP2hRowsOnly();
}
window.renderUtilitasP2hTab = renderUtilitasP2hTab;

// Inisialisasi DOM submenu P2H di Utilitas & tarik data awal dari Supabase
if (typeof document !== 'undefined') {
    const bootP2h = () => {
        ensureUtilitasP2hDom();
        ensureP2hRecordsLoaded();
        enforceP2hAutoRejectExpired({ syncCloud: true, rerender: false });
        const role = (typeof getNormalizedAccessRole === 'function') ? getNormalizedAccessRole() : '';
        if (role === 'gl') {
            setTimeout(() => pullP2hRecordsFromSupabase(true), 1200);
        }
        if (!window._p2hAutoRejectIntervalId) {
            window._p2hAutoRejectIntervalId = setInterval(() => {
                if (typeof document !== 'undefined' && document.hidden) return;
                enforceP2hAutoRejectExpired({ syncCloud: true, rerender: true });
            }, 60 * 1000);
        }
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bootP2h);
    else bootP2h();
}
