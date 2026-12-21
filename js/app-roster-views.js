/* =====================================================================
 * 11. ROSTER PERSONAL (KALENDER BULANAN + SETTINGAN UNIT PER TANGGAL)
 *     & ROSTER DAILY (3 FORMAT SIAP EDIT & SALIN — SINKRON ROSTER ALL)
 * ===================================================================== */

const DAYS_FULL_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

// Daftar Hari Libur Nasional (Tanggal Merah Nasional Indonesia) per tahun (key: YYYY-MM-DD)
const INDONESIA_NATIONAL_HOLIDAYS = {
    // 2025
    '2025-01-01': 'Tahun Baru 2025 Masehi',
    '2025-01-27': 'Isra Mikraj Nabi Muhammad SAW',
    '2025-01-29': 'Tahun Baru Imlek 2576 Kongzili',
    '2025-03-29': 'Hari Suci Nyepi (Tahun Baru Saka 1947)',
    '2025-03-31': 'Hari Raya Idulfitri 1446 H',
    '2025-04-01': 'Hari Raya Idulfitri 1446 H',
    '2025-04-18': 'Wafat Yesus Kristus',
    '2025-04-20': 'Kebangkitan Yesus Kristus (Paskah)',
    '2025-05-01': 'Hari Buruh Internasional',
    '2025-05-12': 'Hari Raya Waisak 2569 BE',
    '2025-05-29': 'Kenaikan Yesus Kristus',
    '2025-06-01': 'Hari Lahir Pancasila',
    '2025-06-06': 'Hari Raya Iduladha 1446 H',
    '2025-06-27': 'Tahun Baru Islam 1447 H',
    '2025-08-17': 'Hari Kemerdekaan RI',
    '2025-09-05': 'Maulid Nabi Muhammad SAW',
    '2025-12-25': 'Hari Raya Natal',
    // 2026
    '2026-01-01': 'Tahun Baru 2026 Masehi',
    '2026-01-16': 'Isra Mikraj Nabi Muhammad SAW',
    '2026-02-17': 'Tahun Baru Imlek 2577 Kongzili',
    '2026-03-19': 'Hari Suci Nyepi (Tahun Baru Saka 1948)',
    '2026-03-21': 'Hari Raya Idulfitri 1447 H',
    '2026-03-22': 'Hari Raya Idulfitri 1447 H',
    '2026-04-03': 'Wafat Yesus Kristus',
    '2026-04-05': 'Kebangkitan Yesus Kristus (Paskah)',
    '2026-05-01': 'Hari Buruh Internasional',
    '2026-05-14': 'Kenaikan Yesus Kristus',
    '2026-05-27': 'Hari Raya Iduladha 1447 H',
    '2026-05-31': 'Hari Raya Waisak 2570 BE',
    '2026-06-01': 'Hari Lahir Pancasila',
    '2026-06-16': 'Tahun Baru Islam 1448 H',
    '2026-08-17': 'Hari Kemerdekaan RI',
    '2026-08-25': 'Maulid Nabi Muhammad SAW',
    '2026-12-25': 'Hari Raya Natal',
    // 2027
    '2027-01-01': 'Tahun Baru 2027 Masehi',
    '2027-01-05': 'Isra Mikraj Nabi Muhammad SAW',
    '2027-02-06': 'Tahun Baru Imlek 2578 Kongzili',
    '2027-03-09': 'Hari Suci Nyepi (Tahun Baru Saka 1949)',
    '2027-03-10': 'Hari Raya Idulfitri 1448 H',
    '2027-03-11': 'Hari Raya Idulfitri 1448 H',
    '2027-03-26': 'Wafat Yesus Kristus',
    '2027-03-28': 'Kebangkitan Yesus Kristus (Paskah)',
    '2027-05-01': 'Hari Buruh Internasional',
    '2027-05-06': 'Kenaikan Yesus Kristus',
    '2027-05-17': 'Hari Raya Iduladha 1448 H',
    '2027-05-20': 'Hari Raya Waisak 2571 BE',
    '2027-06-01': 'Hari Lahir Pancasila',
    '2027-06-06': 'Tahun Baru Islam 1449 H',
    '2027-08-15': 'Maulid Nabi Muhammad SAW',
    '2027-08-17': 'Hari Kemerdekaan RI',
    '2027-12-25': 'Hari Raya Natal'
};

const INDONESIA_FIXED_ANNUAL_HOLIDAYS = {
    '01-01': 'Tahun Baru Masehi',
    '05-01': 'Hari Buruh Internasional',
    '06-01': 'Hari Lahir Pancasila',
    '08-17': 'Hari Kemerdekaan RI',
    '12-25': 'Hari Raya Natal'
};

const _indonesiaHolidayYearCache = new Map();

function computeGregorianEasterUtc(year) {
    const a = year % 19;
    const b = Math.floor(year / 100);
    const c = year % 100;
    const d = Math.floor(b / 4);
    const e = b % 4;
    const f = Math.floor((b + 8) / 25);
    const g = Math.floor((b - f + 1) / 3);
    const h = (19 * a + b - d - g + 15) % 30;
    const i = Math.floor(c / 4);
    const k = c % 4;
    const l = (32 + 2 * e + 2 * i - h - k) % 7;
    const m = Math.floor((a + 11 * h + 22 * l) / 451);
    const month = Math.floor((h + l - 7 * m + 114) / 31); // 3=Mar, 4=Apr
    const day = ((h + l - 7 * m + 114) % 31) + 1;
    return Date.UTC(year, month - 1, day);
}

function getIndonesiaNationalHolidaysMapForYear(year) {
    const y = parseInt(year, 10);
    if (isNaN(y) || y < 2000 || y > 2099) return {};
    if (_indonesiaHolidayYearCache.has(y)) return _indonesiaHolidayYearCache.get(y);

    const map = {};
    const prefix = `${y}-`;
    const hasExplicitYear = Object.keys(INDONESIA_NATIONAL_HOLIDAYS).some(k => k.startsWith(prefix));
    if (hasExplicitYear) {
        Object.entries(INDONESIA_NATIONAL_HOLIDAYS).forEach(([k, v]) => {
            if (k.startsWith(prefix)) map[k] = v;
        });
        _indonesiaHolidayYearCache.set(y, map);
        return map;
    }

    const fmtUtcIso = (ms) => {
        const dt = new Date(ms);
        return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
    };

    // 1. Hari Libur Nasional Tetap (Masehi)
    Object.entries(INDONESIA_FIXED_ANNUAL_HOLIDAYS).forEach(([mmdd, label]) => {
        map[`${y}-${mmdd}`] = mmdd === '01-01' ? `Tahun Baru ${y} Masehi` : label;
    });

    // 2. Hari Libur Nasional Paskah (Wafat, Paskah, Kenaikan Yesus Kristus)
    const easterMs = computeGregorianEasterUtc(y);
    map[fmtUtcIso(easterMs - 2 * 86400000)] = 'Wafat Yesus Kristus';
    map[fmtUtcIso(easterMs)] = 'Kebangkitan Yesus Kristus (Paskah)';
    map[fmtUtcIso(easterMs + 39 * 86400000)] = 'Kenaikan Yesus Kristus';

    // 3. Estimasi Otomatis Kalender Hijriah & Imlek (Intl API untuk tahun selain tabel SKB)
    try {
        const islamicFmt = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', {
            timeZone: 'UTC', year: 'numeric', month: 'numeric', day: 'numeric'
        });
        const chineseFmt = new Intl.DateTimeFormat('en-u-ca-chinese', {
            timeZone: 'UTC', month: 'numeric', day: 'numeric'
        });
        const startMs = Date.UTC(y, 0, 1);
        const endMs = Date.UTC(y + 1, 0, 1);
        const getParts = (fmt, dt) => {
            const obj = {};
            fmt.formatToParts(dt).forEach(p => { obj[p.type] = p.value; });
            return obj;
        };
        const addLabel = (iso, lbl) => {
            if (!map[iso]) map[iso] = lbl;
            else if (!map[iso].includes(lbl)) map[iso] = `${map[iso]} / ${lbl}`;
        };
        for (let ms = startMs; ms < endMs; ms += 86400000) {
            const dt = new Date(ms);
            const iso = fmtUtcIso(ms);
            const ip = getParts(islamicFmt, dt);
            const im = parseInt(ip.month, 10);
            const iday = parseInt(ip.day, 10);
            const iyr = String(ip.year || '').replace(/[^0-9]/g, '');
            if (im === 1 && iday === 1) addLabel(iso, `Tahun Baru Islam${iyr ? ` ${iyr} H` : ''}`);
            else if (im === 3 && iday === 12) addLabel(iso, 'Maulid Nabi Muhammad SAW');
            else if (im === 7 && iday === 27) addLabel(iso, 'Isra Mikraj Nabi Muhammad SAW');
            else if (im === 10 && (iday === 1 || iday === 2)) addLabel(iso, `Hari Raya Idulfitri${iyr ? ` ${iyr} H` : ''}`);
            else if (im === 12 && iday === 10) addLabel(iso, `Hari Raya Iduladha${iyr ? ` ${iyr} H` : ''}`);

            const cp = getParts(chineseFmt, dt);
            const cm = parseInt(cp.month, 10);
            const cday = parseInt(cp.day, 10);
            if (cm === 1 && cday === 1) {
                addLabel(iso, `Tahun Baru Imlek ${y + 551} Kongzili`);
            }
        }
    } catch (_) { /* fallback ke hari libur tetap & Paskah bila browser tidak mendukung Intl calendar */ }

    _indonesiaHolidayYearCache.set(y, map);
    return map;
}

function getIndonesiaNationalHolidayLabelForIso(isoDate) {
    const clean = typeof normalizeMasterTglMerahDateIso === 'function'
        ? normalizeMasterTglMerahDateIso(isoDate)
        : String(isoDate || '').trim();
    if (!clean || !/^\d{4}-\d{2}-\d{2}$/.test(clean)) return '';
    const y = parseInt(clean.slice(0, 4), 10);
    const map = getIndonesiaNationalHolidaysMapForYear(y);
    return map[clean] || '';
}

function getIndonesiaNationalHolidaysForMonth(year, monthIdx) {
    const y = parseInt(year, 10);
    const mm = String(monthIdx + 1).padStart(2, '0');
    const daysInMonth = new Date(y, monthIdx + 1, 0).getDate();
    const yearMap = getIndonesiaNationalHolidaysMapForYear(y);
    const list = [];
    for (let d = 1; d <= daysInMonth; d++) {
        const dd = String(d).padStart(2, '0');
        const iso = `${y}-${mm}-${dd}`;
        const nationalLabel = yearMap[iso] || '';
        const isMasterHoliday = typeof isMasterTglMerahDate === 'function' && isMasterTglMerahDate(iso);
        if (nationalLabel || isMasterHoliday) {
            list.push({
                day: d,
                iso,
                label: nationalLabel || 'Tanggal Merah Perusahaan',
                isNational: Boolean(nationalLabel),
                isMasterHoliday
            });
        }
    }
    return list;
}

function classifyRosterCodeForIndex(rawCode) {
    const code = String(rawCode || '').trim().toUpperCase();
    if (!code || code === '-') return 'empty';
    const arti = (typeof resolveRosterCodeRule === 'function' ? resolveRosterCodeRule(code)?.artiSistem : '') || '';
    if (arti === 'LIBUR' || /^O+FF/.test(code)) return 'off';
    if (arti === 'CUTI' || code.startsWith('CCUTI') || code.startsWith('CUTI')) return 'cuti';
    if (arti === 'SAKIT' || arti === 'IZIN') return 'absent';
    if (arti === 'INDUKSI' || code.startsWith('INDK') || code.startsWith('INDUKSI')) return 'induksi';
    if (arti === 'SHIFT_2' || (code.startsWith('N') && !/^N\/?A$/.test(code))) return 'night';
    if (arti === 'SHIFT_1' || code.startsWith('D') || arti === 'MCU' || code.startsWith('MCU') || arti === 'TRAINING' || code.startsWith('TR')) return 'day';
    return 'empty';
}

function getRosterOffEpochDays(row, year, monthIdx) {
    const toEpochDay = (y, mIdx, d) => Math.floor(Date.UTC(y, mIdx, d) / 86400000);
    const curOffs = [];
    const otherOffs = [];
    const curYm = `${year}-${monthIdx}`;
    const byMonth = row?.scheduleByMonth || {};

    Object.entries(byMonth).forEach(([ym, schedMap]) => {
        if (!schedMap || typeof schedMap !== 'object') return;
        const m = String(ym).match(/^(\d{4})-(\d{1,2})$/);
        if (!m) return;
        const y = parseInt(m[1], 10);
        const mi = parseInt(m[2], 10);
        Object.entries(schedMap).forEach(([dayStr, rawCode]) => {
            const dNum = parseInt(dayStr, 10);
            if (!dNum || dNum < 1 || dNum > 31) return;
            if (classifyRosterCodeForIndex(rawCode) === 'off') {
                const ep = toEpochDay(y, mi, dNum);
                if (ym === curYm) curOffs.push(ep);
                else otherOffs.push(ep);
            }
        });
    });

    curOffs.sort((a, b) => a - b);
    otherOffs.sort((a, b) => a - b);
    const allOffs = [...curOffs, ...otherOffs].sort((a, b) => a - b);
    if (allOffs.length > 0) {
        return { allOffs, curOffs };
    }

    // Fallback ke informasi Hari OFF (mis. 'Sabtu 1', 'Senin 2', atau 'Sabtu')
    const offRaw = String(row?.offDay || '').trim();
    const dowNames = ['minggu', 'senin', 'selasa', 'rabu', 'kamis', 'jumat', 'sabtu'];
    const low = offRaw.toLowerCase();
    const matchedDow = dowNames.findIndex(n => low.includes(n));
    if (matchedDow >= 0) {
        const weekMatch = low.match(/\b([12])\b/);
        const nth = weekMatch ? parseInt(weekMatch[1], 10) : 1;
        let seen = 0;
        const daysInMonth = new Date(year, monthIdx + 1, 0).getDate();
        for (let d = 1; d <= daysInMonth; d++) {
            if (new Date(year, monthIdx, d).getDay() === matchedDow) {
                seen++;
                if (seen === nth) {
                    const ep = toEpochDay(year, monthIdx, d);
                    return { allOffs: [ep], curOffs: [ep] };
                }
            }
        }
    }

    return { allOffs: [], curOffs: [] };
}

/**
 * Menghitung total indeks bulanan karyawan berdasarkan siklus kerja 14 hari (13 hari kerja + 1 OFF)
 * serta Tanggal Merah Lemburan dari Master Data -> Tgl Merah:
 * - OFF & Cuti (serta Sakit/Izin): 0 indeks, namun hitungan siklus tetap berjalan dari tanggal OFF
 * - Jika hari kerja (Siang/Malam/Induksi) jatuh pada tanggal yang terdaftar di Master Data -> Tgl Merah:
 *   otomatis mendapat indeks 25 (menggantikan 5,5 / 7,5 / 9,5)
 * - Hari kerja ke-1 s/d ke-5 : Siang/Induksi = 5,5 | Malam = 7,5
 * - Hari kerja ke-6          : 9,5
 * - Hari kerja ke-7          : 25 (baik Siang, Malam, maupun Induksi)
 * - Hari kerja ke-8 s/d ke-12: Siang/Induksi = 5,5 | Malam = 7,5
 * - Hari kerja ke-13         : 9,5
 * - Jika Induksi / masuk pada hari jadwal OFF (pos 0): normal 5,5 (atau 7,5 bila malam), atau 25 jika Tgl Merah Master Data
 */
function calculatePersonalMonthlyRosterIndex(row, year, monthIdx) {
    const ymKey = `${year}-${monthIdx}`;
    const sched = row?.scheduleByMonth?.[ymKey] || {};
    const daysInMonth = new Date(year, monthIdx + 1, 0).getDate();
    const mm = String(monthIdx + 1).padStart(2, '0');
    const toEpochDay = (y, mIdx, d) => Math.floor(Date.UTC(y, mIdx, d) / 86400000);
    const { allOffs } = getRosterOffEpochDays(row, year, monthIdx);

    let total = 0;
    let masterHolidayWorkDays = 0;
    const perDay = {};

    for (let d = 1; d <= daysInMonth; d++) {
        const kind = classifyRosterCodeForIndex(sched[d]);
        if (kind === 'empty' || kind === 'off' || kind === 'cuti' || kind === 'absent') {
            perDay[d] = 0;
            continue;
        }

        const ep = toEpochDay(year, monthIdx, d);
        let pos = ((d - 1) % 14) + 1;
        if (allOffs.length > 0) {
            let anchor = allOffs[0];
            for (let i = 0; i < allOffs.length; i++) {
                if (allOffs[i] <= ep) anchor = allOffs[i];
                else break;
            }
            pos = (((ep - anchor) % 14) + 14) % 14;
        }

        const dateIso = `${year}-${mm}-${String(d).padStart(2, '0')}`;
        const isMasterHoliday = typeof isMasterTglMerahDate === 'function' && isMasterTglMerahDate(dateIso);

        let idxVal = 0;
        if (isMasterHoliday) {
            // Hari kerja tepat pada Tanggal Merah yang didaftarkan di Master Data -> otomatis indeks 25
            idxVal = 25;
            masterHolidayWorkDays++;
        } else if (pos === 0) {
            // Induksi / kerja tepat di hari jadwal OFF -> dihitung normal 5,5 (atau 7,5 jika malam)
            idxVal = kind === 'night' ? 7.5 : 5.5;
        } else if (pos === 7) {
            // Hari kerja ke-7 -> tetap 25 (baik siang, malam, maupun induksi)
            idxVal = 25;
        } else if (pos === 6 || pos === 13) {
            // Hari kerja ke-6 & ke-13 -> 9,5
            idxVal = 9.5;
        } else {
            // Hari kerja ke-1..5 & ke-8..12 -> siang/induksi 5,5 | malam 7,5
            idxVal = kind === 'night' ? 7.5 : 5.5;
        }

        perDay[d] = idxVal;
        total += idxVal;
    }

    const roundedTotal = Math.round(total * 100) / 100;
    return { total: roundedTotal, perDay, masterHolidayWorkDays };
}

function formatRosterIndexNumber(val) {
    const num = Math.round((Number(val) || 0) * 100) / 100;
    if (Number.isInteger(num)) return num.toLocaleString('id-ID');
    return num.toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 2 });
}

/**
 * Menentukan unit aktif personil pada tanggal tertentu berdasarkan hierarki prioritas:
 *   1. Kode Roster Khusus di Master Data (exact match kode yang memiliki unitTarget, mis. DS08 -> WT2645) — PRIORITAS TERTINGGI
 *      (Mengalihkan MP Batangan ke unit target DAN menarik MP SPARE/Cadangan mengisi unit target)
 *   2. Override unit manual per tanggal di Roster Personal (row.unitByMonth[ymKey][dayNum])
 *   3. Acuan Dasar: Unit Batangan di kolom UNIT (sebelah JABATAN). Jika SPARE / '-', masuk STANDBY.
 */
let _komisioningUnitMapCache = { rev: -1, len: -1, map: new Map() };
function findMasterUnitFastByCode(codeUnit) {
    if (!Array.isArray(komisioningState) || !komisioningState.length) return null;
    const rev = window._pantauDataRev || 0;
    if (_komisioningUnitMapCache.rev !== rev || _komisioningUnitMapCache.len !== komisioningState.length) {
        const m = new Map();
        for (let i = 0; i < komisioningState.length; i++) {
            const u = komisioningState[i];
            if (u && u.no_unit) m.set(normalizeUnitKey(u.no_unit), u);
        }
        _komisioningUnitMapCache = { rev, len: komisioningState.length, map: m };
    }
    return _komisioningUnitMapCache.map.get(normalizeUnitKey(codeUnit)) || null;
}

function getRosterUnitAssignmentForDate(row, ymKey, dayNum) {
    if (!row) return { unit: '-', source: 'none', priority: 9, code: '', isCustom: false, isSpare: true };
    const rawCode = String(row.scheduleByMonth?.[ymKey]?.[dayNum] || '').trim().toUpperCase();
    const codeUnit = (typeof resolveRosterCodeTargetUnit === 'function')
        ? resolveRosterCodeTargetUnit(rawCode, row.jabatan || '')
        : '';
    const baseUnit = String(row.unit || '-').trim() || '-';
    const baseIsSpare = typeof isRosterSpareUnit === 'function'
        ? isRosterSpareUnit(baseUnit)
        : (!baseUnit || baseUnit === '-');

    // Prioritas 1: Kode Settingan Khusus yang terdaftar di Master Data Kode Roster
    if (codeUnit && codeUnit !== '-') {
        const matchedMaster = findMasterUnitFastByCode(codeUnit);
        const canonical = matchedMaster?.no_unit || codeUnit;
        return {
            unit: canonical,
            source: 'code',
            priority: 1,
            code: rawCode,
            isCustom: baseIsSpare || normalizeUnitKey(canonical) !== normalizeUnitKey(baseUnit),
            isSpare: false
        };
    }

    // Prioritas 2: Override Manual per Tanggal (Roster Personal)
    const overrideVal = row.unitByMonth?.[ymKey]?.[dayNum];
    if (overrideVal !== undefined && overrideVal !== null && String(overrideVal).trim() !== '') {
        const cleanOv = String(overrideVal).trim();
        const ovSpare = typeof isRosterSpareUnit === 'function'
            ? isRosterSpareUnit(cleanOv)
            : (!cleanOv || cleanOv === '-');
        return {
            unit: ovSpare ? '-' : cleanOv,
            source: 'override',
            priority: 2,
            code: rawCode,
            isCustom: !ovSpare && (baseIsSpare || normalizeUnitKey(cleanOv) !== normalizeUnitKey(baseUnit)),
            isSpare: ovSpare
        };
    }

    // Prioritas 3: Unit Batangan (kolom UNIT) atau SPARE -> Standby
    if (baseIsSpare) {
        return { unit: '-', source: 'spare', priority: 4, code: rawCode, isCustom: false, isSpare: true };
    }
    return { unit: baseUnit, source: 'batangan', priority: 3, code: rawCode, isCustom: false, isSpare: false };
}

function getRosterUnitForDate(row, ymKey, dayNum) {
    return getRosterUnitAssignmentForDate(row, ymKey, dayNum).unit;
}

function hasCustomRosterUnitForDate(row, ymKey, dayNum) {
    return getRosterUnitAssignmentForDate(row, ymKey, dayNum).isCustom;
}

function setRosterUnitForDate(row, ymKey, dayNum, unitVal) {
    if (!row) return;
    const clean = String(unitVal || '').trim();
    const defaultUnit = String(row.unit || '-').trim() || '-';
    if (!row.unitByMonth) row.unitByMonth = {};
    if (!row.unitByMonth[ymKey]) row.unitByMonth[ymKey] = {};

    if (!clean || normalizeUnitKey(clean) === normalizeUnitKey(defaultUnit)) {
        delete row.unitByMonth[ymKey][dayNum];
    } else {
        row.unitByMonth[ymKey][dayNum] = clean;
    }
}

function findManpowerForRosterRow(row) {
    if (!row || !Array.isArray(manpowerState)) return null;
    const nrpKey = String(row.nrp || '').trim().toLowerCase();
    const hasRowNrp = Boolean(nrpKey && nrpKey !== '-');
    const rawName = typeof stripLegacyTiaSuffix === 'function' ? stripLegacyTiaSuffix(row.nama) : String(row.nama || '');
    const nameKey = rawName.trim().toLowerCase();

    if (hasRowNrp) {
        const byNrp = manpowerState.find(m => String(m?.nrp || '').trim().toLowerCase() === nrpKey);
        if (byNrp) return byNrp;
        // Jika NRP tidak ketemu, hanya cocokkan nama bila data manpower pembanding tidak punya NRP valid
        if (nameKey) {
            return manpowerState.find(m => {
                const mNrp = String(m?.nrp || '').trim().toLowerCase();
                if (mNrp && mNrp !== '-') return false;
                const mName = (typeof stripLegacyTiaSuffix === 'function' ? stripLegacyTiaSuffix(m?.nama) : String(m?.nama || '')).trim().toLowerCase();
                return mName === nameKey;
            }) || null;
        }
        return null;
    }

    if (!nameKey) return null;
    return manpowerState.find(m => {
        const mName = (typeof stripLegacyTiaSuffix === 'function' ? stripLegacyTiaSuffix(m?.nama) : String(m?.nama || '')).trim().toLowerCase();
        return mName === nameKey;
    }) || null;
}

function findManpowerByName(rawName) {
    const clean = String(rawName || '').trim().toLowerCase();
    if (!clean) return null;
    return manpowerState.find(m => String(m.nama || '').trim().toLowerCase() === clean) || null;
}

function hasActivePermitTia(mp) {
    if (typeof isActivePermitTiaDate === 'function') {
        return isActivePermitTiaDate(mp?.docs?.PERMIT_TIA);
    }
    if (!mp || !mp.docs || !mp.docs.PERMIT_TIA) return false;
    const st = evaluateDocumentStatus('PERMIT_TIA', mp.docs.PERMIT_TIA);
    return st.level !== 'none' && st.level !== 'mati';
}

function formatDailyPhone(rawKontak, withLeadingZero = false) {
    const digits = String(rawKontak || '').replace(/[^0-9]/g, '');
    if (!digits) return '';
    let body = digits;
    if (body.startsWith('62')) body = body.slice(2);
    if (body.startsWith('0')) body = body.slice(1);
    if (!body) return '';
    return withLeadingZero ? `0${body}` : body;
}

function formatDailyPersonName(nama, mp = null, fallbackJabatan = '') {
    const rawClean = typeof stripLegacyTiaSuffix === 'function'
        ? stripLegacyTiaSuffix(nama)
        : String(nama || '').replace(/\s*\(\s*TIA(?:\s+ELF)?\s*\)/gi, '').replace(/\s{2,}/g, ' ').trim();
    if (!rawClean) return '';
    const resolvedMp = mp || findManpowerByName(rawClean);
    const tiaType = typeof getManpowerTiaBadgeType === 'function'
        ? getManpowerTiaBadgeType(resolvedMp, fallbackJabatan)
        : (hasActivePermitTia(resolvedMp) ? 'TIA' : '');
    return `${rawClean.toUpperCase()}${tiaType ? ` (${tiaType})` : ''}`;
}

function formatDailyPersonLine(nama, mp = null, withLeadingZero = false, fallbackJabatan = '') {
    const cleanName = String(nama || '').trim();
    if (!cleanName) return '';
    const resolvedMp = mp || findManpowerByName(cleanName);
    const nameOut = formatDailyPersonName(cleanName, resolvedMp, fallbackJabatan);
    const phone = formatDailyPhone(resolvedMp?.kontak || '', withLeadingZero);
    return phone ? `${nameOut}\t${phone}` : nameOut;
}

function getRoleShortPrefix(jabatan, formatKey = '') {
    const role = String(jabatan || '').trim().toLowerCase();
    if (role.includes('oilman')) return 'OM';
    if (role.includes('washing')) return 'WM';
    if ((role.includes('helper') && role.includes('lowboy')) || role === 'helper lb' || (role.includes('lowboy') && !role.includes('operator') && !role.includes('opt'))) return 'HL';
    if (role.includes('rigger') || role.includes('helper')) return 'RIG';
    if (role.includes('section') || /\bsec\.?\s*head\b/.test(role)) return 'SH';
    if (role.includes('group leader') || role === 'gl' || role.startsWith('gl ') || role.includes('pengawas')) return 'GL';
    if (role.includes('admin')) return 'ADM';
    if (role.includes('driver')) return 'DRV';
    if (formatKey === 'lifting') {
        if (role.includes('crane')) return 'OPT CT';
        if (role.includes('telehandler')) return 'OPT TH';
        if (role.includes('forklift')) return 'OPT FL';
    }
    return 'OPT';
}

function getPersonInitials(nama) {
    const parts = String(nama || '').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return 'SE';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/* =====================================================================
 * 11A. ROSTER PERSONAL — KALENDER BULANAN PER PERSONIL
 * ===================================================================== */

let _rosterPersonalForceSelf = true;
let _rosterPersonalAdminNeedsSearch = true;
let _rosterPersonalListenersBound = false;

function isBuiltInAdminAccount() {
    const session = (typeof getPantauAuthSession === 'function') ? getPantauAuthSession() : null;
    if (!session) return false;
    const type = String(session.type || '').trim().toLowerCase();
    const uname = String(session.username || '').trim().toLowerCase();
    const nrp = String(session.nrp || '').trim().toUpperCase();
    // Akun manpower yang login pakai NRP (walaupun jabatannya Admin) BUKAN pure built-in admin
    if (type === 'manpower' || Boolean(session.mpId)) return false;
    if (nrp && nrp !== 'ADMIN' && /\d/.test(nrp)) return false;
    return type === 'admin' || uname === 'admin' || nrp === 'ADMIN';
}

function resetRosterPersonalForAdminEmpty() {
    _rosterPersonalAdminNeedsSearch = true;
    const searchEl = document.getElementById('roster-personal-search');
    const personSel = document.getElementById('roster-personal-person');
    if (searchEl) searchEl.value = '';
    if (personSel) personSel.value = '';
}

function markRosterPersonalAdminSelected() {
    _rosterPersonalAdminNeedsSearch = false;
}

function focusRosterPersonalSearchInput() {
    const searchEl = document.getElementById('roster-personal-search');
    if (searchEl) {
        searchEl.focus();
        searchEl.select();
    }
}

function ensureRosterPersonalControlListeners() {
    if (_rosterPersonalListenersBound || typeof document === 'undefined') return;
    const personSel = document.getElementById('roster-personal-person');
    const searchEl = document.getElementById('roster-personal-search');
    if (personSel || searchEl) {
        _rosterPersonalListenersBound = true;
        personSel?.addEventListener('change', () => {
            _rosterPersonalForceSelf = false;
            _rosterPersonalAdminNeedsSearch = !String(personSel.value || '').trim();
        });
        searchEl?.addEventListener('input', () => {
            _rosterPersonalForceSelf = false;
            if (String(searchEl.value || '').trim()) {
                _rosterPersonalAdminNeedsSearch = false;
            }
        });
    }
}

function resetRosterPersonalDefaultToSelf() {
    _rosterPersonalForceSelf = true;
    const searchEl = document.getElementById('roster-personal-search');
    if (searchEl) searchEl.value = '';
}

function ensureRosterPersonalSelfButton() {
    if (typeof document === 'undefined') return null;
    let btn = document.getElementById('btn-roster-personal-self');
    if (btn) return btn;
    const personSel = document.getElementById('roster-personal-person');
    if (!personSel || !personSel.parentNode) return null;

    btn = document.createElement('button');
    btn.id = 'btn-roster-personal-self';
    btn.type = 'button';
    btn.title = 'Kembali langsung ke Roster Saya';
    btn.setAttribute('onclick', 'jumpToOwnRosterPersonal()');
    btn.className = 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all shrink-0 cursor-pointer';
    btn.innerHTML = '<i class="fa-solid fa-user-check text-[11px]"></i><span>Roster Saya</span>';
    personSel.insertAdjacentElement('afterend', btn);
    return btn;
}

function syncRosterPersonalSelfButton(activeRow = null) {
    const btn = ensureRosterPersonalSelfButton();
    if (!btn) return;
    const ownRow = getOwnRosterRowByActor();
    if (!ownRow) {
        btn.classList.add('hidden');
        return;
    }
    btn.classList.remove('hidden');
    const isOwn = activeRow
        ? (Number(activeRow.id) === Number(ownRow.id) || isViewingOwnRosterPersonalRow(activeRow))
        : false;
    if (isOwn) {
        btn.className = 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border border-teal-200 bg-teal-50 text-teal-700 hover:bg-teal-100 transition-all shrink-0 cursor-pointer';
    } else {
        btn.className = 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-teal-600 hover:bg-teal-700 active:scale-[0.98] text-white shadow-xs transition-all shrink-0 cursor-pointer';
    }
}

function jumpToOwnRosterPersonal() {
    const ownRow = getOwnRosterRowByActor();
    if (!ownRow) {
        if (typeof showToast === 'function') showToast('Data roster untuk akun Anda tidak ditemukan.', 'info');
        return;
    }
    const searchEl = document.getElementById('roster-personal-search');
    if (searchEl) {
        searchEl.value = '';
        searchEl.dispatchEvent(new Event('input', { bubbles: true }));
    }
    _rosterPersonalForceSelf = true;
    _rosterPersonalAdminNeedsSearch = false;
    populateRosterPersonalSelect(false);
    const personSel = document.getElementById('roster-personal-person');
    if (personSel && Array.from(personSel.options).some(o => Number(o.value) === Number(ownRow.id))) {
        personSel.value = String(ownRow.id);
    }
    renderRosterPersonalCalendar();
}
window.jumpToOwnRosterPersonal = jumpToOwnRosterPersonal;

function getOwnRosterRowByActor() {
    const teamInfo = (typeof getManpowerTeamInfo === 'function') ? getManpowerTeamInfo() : null;
    const actor = (typeof getCurrentRosterActor === 'function') ? getCurrentRosterActor() : null;
    const nrpLower = String(teamInfo?.nrp || actor?.nrp || '').trim().toLowerCase();
    if (!nrpLower || nrpLower === 'admin' || !Array.isArray(rosterState)) return null;
    return rosterState.find(r => String(r.nrp || '').trim().toLowerCase() === nrpLower) || null;
}

function getRosterPersonalTeamForJabatan(jabatan) {
    const canon = (typeof normalizeJabatanCanonicalKey === 'function')
        ? normalizeJabatanCanonicalKey(jabatan)
        : String(jabatan || '').trim().toLowerCase();
    if (canon === 'driver_elf' || canon === 'driver_truck') return 'driver';
    if (canon === 'operator_lt_wt' || canon === 'oilman' || canon === 'washingman') return 'ltwt';
    if (
        canon === 'operator_crane' ||
        canon === 'operator_telehandler' ||
        canon === 'operator_forklift' ||
        canon === 'operator_exca_dozer' ||
        canon === 'rigger_helper_lowboy'
    ) return 'lifting';
    if (canon === 'admin' || canon === 'group_leader' || canon === 'section') return 'management';
    return '';
}

function isRosterRowAllowedForTeam(row, teamInfo) {
    if (!row || !teamInfo?.isManpower) return true;
    if (teamInfo.nrp && String(row.nrp || '').trim().toLowerCase() === teamInfo.nrp.toLowerCase()) return true;
    const rowTeam = getRosterPersonalTeamForJabatan(row.jabatan);
    if (teamInfo.team && rowTeam) {
        return rowTeam === teamInfo.team;
    }
    if (Array.isArray(teamInfo.allowedRosterSubTabs)) {
        return teamInfo.allowedRosterSubTabs.some(k => typeof matchesRosterSubMenu === 'function' && matchesRosterSubMenu(row.jabatan, k));
    }
    return false;
}

function isViewingOwnRosterPersonalRow(row) {
    if (!row) return false;
    const teamInfo = (typeof getManpowerTeamInfo === 'function') ? getManpowerTeamInfo() : null;
    const actor = (typeof getCurrentRosterActor === 'function') ? getCurrentRosterActor() : null;
    const actorNrp = String(teamInfo?.nrp || actor?.nrp || '').trim().toLowerCase();
    const rowNrp = String(row.nrp || '').trim().toLowerCase();
    if (actorNrp && actorNrp !== 'admin' && rowNrp && actorNrp === rowNrp) return true;
    const ownRow = getOwnRosterRowByActor();
    if (ownRow && Number(ownRow.id) === Number(row.id)) return true;
    return false;
}

function canViewPersonalRosterIndex(row) {
    // Hanya pure built-in Admin yang memiliki akses penuh melihat Total Indeks & Kalkulator Gaji semua personil.
    // Semua akun berbasis NRP (termasuk jabatan Admin, GL, Section, dan Manpower) hanya melihat milik NRP sendiri.
    if (isBuiltInAdminAccount()) return true;
    return isViewingOwnRosterPersonalRow(row);
}

function populateRosterPersonalSelect(triggerRender = false) {
    ensureRosterPersonalControlListeners();
    ensureRosterPersonalSelfButton();
    const sel = document.getElementById('roster-personal-person');
    if (!sel) return;
    const teamInfo = (typeof getManpowerTeamInfo === 'function') ? getManpowerTeamInfo() : null;
    const query = (document.getElementById('roster-personal-search')?.value || '').trim().toLowerCase();
    const monthSel = document.getElementById('roster-personal-month');
    const yearSel = document.getElementById('roster-personal-year');

    const ownRow = getOwnRosterRowByActor();
    if (_rosterPersonalForceSelf && ownRow && monthSel && yearSel && typeof isRosterRowInMonth === 'function' && typeof getLatestRosterMonthForRow === 'function') {
        const curYm = `${yearSel.value || '2026'}-${monthSel.value ?? '10'}`;
        if (!isRosterRowInMonth(ownRow, curYm)) {
            const latest = getLatestRosterMonthForRow(ownRow);
            if (latest) {
                if (!Array.from(yearSel.options).some(o => Number(o.value) === latest.year)) {
                    const opt = document.createElement('option');
                    opt.value = String(latest.year);
                    opt.textContent = String(latest.year);
                    yearSel.appendChild(opt);
                }
                monthSel.value = String(latest.monthIdx);
                yearSel.value = String(latest.year);
            }
        }
    }

    const monthIdx = parseInt(monthSel?.value ?? '10', 10);
    const year = parseInt(yearSel?.value || '2026', 10);
    const ymKey = `${year}-${monthIdx}`;
    const prevVal = sel.value;

    const filtered = rosterState.filter(r => {
        if (typeof isRosterRowInMonth === 'function' && !isRosterRowInMonth(r, ymKey)) return false;
        if (teamInfo?.isManpower && !isRosterRowAllowedForTeam(r, teamInfo)) return false;
        if (!query) return true;
        return `${r.nrp} ${r.nama} ${r.jabatan} ${r.unit} ${r.lokasi || ''}`.toLowerCase().includes(query);
    });

    const isDefaultAdmin = isBuiltInAdminAccount();

    if (!filtered.length) {
        sel.innerHTML = '<option value="">Tidak ada personil pada bulan ini</option>';
        sel.value = '';
    } else {
        const placeholderOpt = isDefaultAdmin
            ? '<option value="">Cari / Pilih Manpower terlebih dahulu</option>'
            : '';
        sel.innerHTML = placeholderOpt + filtered.map(r => {
            const cleanOptNama = typeof stripLegacyTiaSuffix === 'function' ? stripLegacyTiaSuffix(r.nama) : String(r.nama || '').trim();
            return `<option value="${Number(r.id)}">${escapeHtml(cleanOptNama)} (${escapeHtml(r.nrp)}) · ${escapeHtml(r.jabatan || '-')}</option>`;
        }).join('');
        const ownInFiltered = ownRow ? filtered.find(r => Number(r.id) === Number(ownRow.id)) : null;
        if (isDefaultAdmin) {
            if (query) {
                // Admin mengetik pencarian -> langsung pilih hasil teratas agar kalender langsung tampil
                sel.value = String(filtered[0].id);
                _rosterPersonalAdminNeedsSearch = false;
            } else if (!_rosterPersonalAdminNeedsSearch && prevVal && filtered.some(r => String(r.id) === String(prevVal))) {
                sel.value = prevVal;
            } else {
                sel.value = '';
            }
        } else if (_rosterPersonalForceSelf && ownInFiltered) {
            sel.value = String(ownInFiltered.id);
            _rosterPersonalForceSelf = false;
        } else if (prevVal && filtered.some(r => String(r.id) === String(prevVal))) {
            sel.value = prevVal;
        } else if (ownInFiltered) {
            sel.value = String(ownInFiltered.id);
        } else {
            sel.value = String(filtered[0].id);
        }
    }

    if (triggerRender) renderRosterPersonalCalendar();
}

function changeRosterPersonalMonth(delta) {
    const monthSel = document.getElementById('roster-personal-month');
    const yearSel = document.getElementById('roster-personal-year');
    if (!monthSel || !yearSel) return;

    let m = parseInt(monthSel.value, 10) + delta;
    let y = parseInt(yearSel.value, 10);
    if (m < 0) { m = 11; y -= 1; }
    if (m > 11) { m = 0; y += 1; }

    if (!Array.from(yearSel.options).some(o => Number(o.value) === y)) {
        const opt = document.createElement('option');
        opt.value = String(y);
        opt.textContent = String(y);
        yearSel.appendChild(opt);
    }
    monthSel.value = String(m);
    yearSel.value = String(y);
    renderRosterPersonalCalendar();
}

function isNonUnitPersonalRole(jabatan) {
    const role = String(jabatan || '').trim().toLowerCase();
    if (!role) return false;
    return (
        role.includes('group leader') ||
        role === 'gl' ||
        role.startsWith('gl ') ||
        role.includes('pengawas') ||
        role.includes('admin') ||
        role.includes('section') ||
        /\bsec\.?\s*head\b/.test(role)
    );
}

const PERSONAL_CALENDAR_AREA_LABELS = {
    W1: 'Workshop Wheel 01',
    W2: 'Workshop Wheel 02',
    HL: 'Workshop Hauling',
    PU: 'Pitstop Utara',
    HU: 'Pitstop Hauling Utara',
    PT: 'Pitstop Tengah',
    PR: 'Pitstop Track Tengah',
    PS: 'Pitstop Selatan',
    SP: 'WS Support Temporary',
    TA: 'WS Track Assembling',
    HS: 'Washpad Hauling & Support',
    WB: 'Washpad Workshop Baru',
    TF: 'Washpad Track-FMC-Hauling'
};

function isOilmanOrWashingmanRole(jabatan) {
    const role = String(jabatan || '').trim().toLowerCase();
    if (!role) return false;
    return role.includes('oilman') || role.includes('oil man') || role.includes('wash');
}

function mapNonUnitAreaToCode(rawText, rawLokasi = '', isWashman = false) {
    const txt = String(rawText || '').trim().toUpperCase();
    const compact = txt.replace(/[^A-Z0-9&]/g, '');
    const lok = String(rawLokasi || '').trim().toUpperCase();

    if (!compact || compact === '-') return '';
    if (PERSONAL_CALENDAR_AREA_LABELS[compact]) return compact;

    if (isWashman) {
        if (compact === 'HAULING&SUPPORT' || compact === 'HAULINGSUPPORT' || /HAULING\s*&\s*SUPPORT/.test(txt) || /HAULING\s*&\s*SUPPORT/.test(lok)) return 'HS';
        if (/PITSTOP\s*UTARA/.test(txt) || (/^(WHEEL|WASHPAD)/.test(compact) && /PITSTOP\s*UTARA/.test(lok))) return 'PU';
        if (/PITSTOP\s*TENGAH/.test(txt) || (/^(WHEEL|WASHPAD)/.test(compact) && /PITSTOP\s*TENGAH/.test(lok))) return 'PT';
        if (/PITSTOP\s*SELATAN/.test(txt) || (/^(WHEEL|WASHPAD)/.test(compact) && /PITSTOP\s*SELATAN/.test(lok))) return 'PS';
        if (/WORKSHOP\s*BARU|WS\s*BARU/.test(txt) || (/^(WHEEL|WASHPAD)/.test(compact) && /WORKSHOP\s*BARU|WS\s*BARU/.test(lok))) return 'WB';
        if (compact === 'TRACK' || compact === 'TRACKFMCHAULING' || /TRACK|FMC/.test(txt) || (/^(WHEEL|WASHPAD)/.test(compact) && /TRACK|FMC/.test(lok))) return 'TF';
    } else {
        if (compact.includes('WORKSHOPWHEEL') || compact === 'WSWHEEL') {
            if (/\bLS11\b|BAY\s*5|WHEEL\s*0?2|\bW2\b/.test(lok) || /WHEEL\s*0?2|BAY\s*5/.test(txt)) return 'W2';
            return 'W1';
        }
        if (compact === 'WSHAULING' || compact === 'WORKSHOPHAULING') return 'HL';
        if (compact === 'PITSTOPHAULINGUTARA' || /PITSTOP\s*HAULING\s*UTARA/.test(txt) || /\bLS0?7\b/.test(lok)) return 'HU';
        if (compact === 'PITSTOPUTARA' || /PITSTOP\s*UTARA/.test(txt) || /\bLS0?2\b/.test(lok)) return 'PU';
        if (compact === 'PITSTOPTENGAHTRACK' || /PITSTOP.*TRACK/.test(txt) || /\bLS0?5\b/.test(lok)) return 'PR';
        if (compact === 'PITSTOPTENGAH' || /PITSTOP\s*TENGAH/.test(txt) || /\bLS0?3\b/.test(lok)) return 'PT';
        if (compact === 'PITSTOPSELATAN' || /PITSTOP\s*SELATAN/.test(txt) || /\bLS0?9\b/.test(lok)) return 'PS';
        if (compact === 'WSSUPPORT' || compact === 'WSSUPPORTTEMPORARY' || /WS\s*SUPPORT/.test(txt)) return 'SP';
        if (compact === 'WSTRACKASSEMBLING' || /TRACK\s*ASSEMBLING/.test(txt) || /\bLS0?4\b/.test(lok)) return 'TA';
    }
    return '';
}

function resolvePersonalCalendarDisplayUnit(row, ymKey, dayNum, unitAssign) {
    const isOw = isOilmanOrWashingmanRole(row?.jabatan);
    const resolvedUnitRaw = unitAssign.isSpare ? (String(row?.unit || '-').trim() || '-') : unitAssign.unit;

    if (!isOw) {
        const isStandby = unitAssign.isSpare || !resolvedUnitRaw || resolvedUnitRaw === '-' || /^SPARE$/i.test(resolvedUnitRaw);
        const display = isStandby ? 'STANDBY' : resolvedUnitRaw;
        return { label: display, fullDesc: display, isAreaCode: false };
    }

    const isWashman = String(row?.jabatan || '').toLowerCase().includes('wash');
    const roleSlot = isWashman ? 'washman' : 'oilman';
    const resolved = typeof resolveRosterDailyTargetsForRow === 'function'
        ? resolveRosterDailyTargetsForRow(row, ymKey, dayNum, roleSlot, 'ltwt')
        : null;

    if (resolved && !resolved.isSpare && Array.isArray(resolved.targets) && resolved.targets.length > 0) {
        if (resolved.targets.length > 1) {
            const mappedList = resolved.targets.map(t => {
                if (/^(LT|WT)\d+/i.test(t)) return t;
                return mapNonUnitAreaToCode(t, row?.lokasi, isWashman) || t;
            });
            return {
                label: mappedList.join('/'),
                fullDesc: mappedList.map(t => PERSONAL_CALENDAR_AREA_LABELS[t] ? `${t} (${PERSONAL_CALENDAR_AREA_LABELS[t]})` : t).join(' & '),
                isAreaCode: mappedList.some(t => Boolean(PERSONAL_CALENDAR_AREA_LABELS[t]))
            };
        }

        const primary = String(resolved.targets[0] || '').trim().toUpperCase();
        if (/^(LT|WT)\d+/i.test(primary)) {
            return { label: primary, fullDesc: primary, isAreaCode: false };
        }

        const mappedArea = mapNonUnitAreaToCode(primary, row?.lokasi, isWashman);
        if (mappedArea) {
            return {
                label: mappedArea,
                fullDesc: `${mappedArea} (${PERSONAL_CALENDAR_AREA_LABELS[mappedArea] || primary})`,
                isAreaCode: true
            };
        }

        // Fallback kode inisial non-LT/WT: ambil inisial setelah D/N pada kode roster (mis. DPU -> PU), atau inisial kata
        const rawCode = String(unitAssign?.code || '').trim().toUpperCase();
        if (/^[DN][A-Z0-9]{2,3}$/.test(rawCode) && !/^(DWS|NWS)$/.test(rawCode)) {
            const suffix = rawCode.slice(1);
            return { label: suffix, fullDesc: `${suffix} (${primary})`, isAreaCode: true };
        }
        const words = String(resolvedUnitRaw || primary).replace(/[^A-Z0-9\s&-]/gi, ' ').split(/[\s&-]+/).filter(Boolean);
        const initials = words.length >= 2
            ? words.map(w => w[0]).join('').slice(0, 4).toUpperCase()
            : primary.slice(0, 4);
        return { label: initials || primary, fullDesc: `${initials} (${resolvedUnitRaw || primary})`, isAreaCode: true };
    }

    if (unitAssign.isSpare || !resolvedUnitRaw || resolvedUnitRaw === '-' || /^SPARE$/i.test(resolvedUnitRaw)) {
        return { label: 'STANDBY', fullDesc: 'STANDBY', isAreaCode: false };
    }

    const normHull = typeof normalizeHullKey === 'function' ? normalizeHullKey(resolvedUnitRaw) : resolvedUnitRaw.toUpperCase();
    if (/^(LT|WT)\d+/i.test(normHull)) {
        return { label: normHull, fullDesc: normHull, isAreaCode: false };
    }
    const fallbackArea = mapNonUnitAreaToCode(resolvedUnitRaw, row?.lokasi, isWashman);
    if (fallbackArea) {
        return { label: fallbackArea, fullDesc: `${fallbackArea} (${PERSONAL_CALENDAR_AREA_LABELS[fallbackArea] || resolvedUnitRaw})`, isAreaCode: true };
    }
    return { label: resolvedUnitRaw, fullDesc: resolvedUnitRaw, isAreaCode: false };
}

function isPersonalRosterTeamLtWtOrLifting(row) {
    if (!row) return false;
    const jab = String(row.jabatan || '').trim().toLowerCase();
    if (!jab) return false;
    if (/admin|section|group\s*leader|\bgl\b|pengawas|driver\s*elf|elf|forklift|telehandler/i.test(jab)) return false;
    if (/lt\s*(?:\/|&|dan|-)?\s*wt|\boperator\s+(?:lt|wt)\b|lubetruck|lube\s*truck|watertruck|water\s*truck|oilman|washingman|washman|crane|lowboy|rigger|lifting/i.test(jab)) {
        return true;
    }
    if (/\boperator\b|\bopt\b/i.test(jab)) {
        const unitCompact = String(row.unit || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
        if (/^(LT|WT|MC|GR|LB|CT)[A-Z0-9]+$/i.test(unitCompact)) return true;
    }
    return false;
}

function getPersonalRosterDayShiftBucket(code) {
    const c = String(code || '').trim().toUpperCase();
    if (!c) return '';
    const rule = typeof resolveRosterCodeRule === 'function' ? resolveRosterCodeRule(c) : null;
    const arti = String(rule?.artiSistem || '').toUpperCase();
    if (arti === 'SHIFT_1') return 'SHIFT_1';
    if (arti === 'SHIFT_2') return 'SHIFT_2';
    if (arti) return '';
    if (c.startsWith('D') && !c.startsWith('DISP')) return 'SHIFT_1';
    if (c.startsWith('N')) return 'SHIFT_2';
    return '';
}

function resolvePersonalJobMeta(targetCode, isWashman = false) {
    const clean = String(targetCode || '').trim().toUpperCase();
    const norm = typeof normalizeHullKey === 'function' ? normalizeHullKey(clean) : clean;
    if (!clean || clean === 'SPARE' || clean === 'STANDBY' || clean === '-') {
        return { unitCode: 'STANDBY', locationTitle: '', taskDetail: '', optFixed: '' };
    }

    // 1. Cek di daftar unit LT/WT (Kluster Utara, Tengah, Selatan, Support, FMC)
    if (typeof DEFAULT_LTWT_ZONES !== 'undefined' && Array.isArray(DEFAULT_LTWT_ZONES)) {
        const zoneLabelMap = {
            UTARA: 'KLUSTER UTARA',
            TENGAH: 'KLUSTER TENGAH',
            SELATAN: 'KLUSTER SELATAN',
            SUPPORT: 'AREA SUPPORT',
            FMC: 'AREA FMC'
        };
        for (const z of DEFAULT_LTWT_ZONES) {
            const found = (z.units || []).find(u => {
                const uNorm = typeof normalizeHullKey === 'function' ? normalizeHullKey(u.code) : String(u.code || '').replace(/\.$/, '').toUpperCase();
                return uNorm === norm || String(u.code || '').replace(/\.$/, '').toUpperCase() === clean;
            });
            if (found) {
                const cleanTask = String(found.task || '').replace(/[{}*]/g, '').trim();
                return {
                    unitCode: String(found.code || clean).replace(/\.$/, ''),
                    locationTitle: zoneLabelMap[z.key] || z.key || '',
                    taskDetail: cleanTask,
                    optFixed: String(found.optFixed || '').replace(/\*/g, '').trim()
                };
            }
        }
    }

    // 2. Cek di daftar unit Lifting (Mobile Crane, Crane Truck, Lowboy)
    // Lokasi diambil dari kolom Lokasi Roster ALL, bukan nama grup statis
    if (typeof DEFAULT_LIFTING_GROUPS !== 'undefined' && Array.isArray(DEFAULT_LIFTING_GROUPS)) {
        for (const g of DEFAULT_LIFTING_GROUPS) {
            const found = (g.units || []).find(u => {
                const uNorm = typeof normalizeHullKey === 'function' ? normalizeHullKey(u.code) : String(u.code || '').toUpperCase();
                return uNorm === norm || String(u.code || '').toUpperCase() === clean;
            });
            if (found) {
                return {
                    unitCode: clean,
                    locationTitle: '',
                    taskDetail: '',
                    optFixed: ''
                };
            }
        }
    }

    // 3. Cek bay Oilman / Washpad
    const bayPool = isWashman
        ? (typeof DEFAULT_WASHPAD_BAYS !== 'undefined' ? DEFAULT_WASHPAD_BAYS : [])
        : (typeof DEFAULT_OIL_STORAGE_BAYS !== 'undefined' ? DEFAULT_OIL_STORAGE_BAYS : []);
    const foundBay = (bayPool || []).find(b => String(b.code || '').toUpperCase() === clean);
    if (foundBay) {
        return {
            unitCode: foundBay.code,
            locationTitle: String(foundBay.area || '').replace(/[{}*]/g, '').trim(),
            taskDetail: '',
            optFixed: ''
        };
    }

    if (typeof PERSONAL_CALENDAR_AREA_LABELS !== 'undefined' && PERSONAL_CALENDAR_AREA_LABELS[clean]) {
        return {
            unitCode: clean,
            locationTitle: PERSONAL_CALENDAR_AREA_LABELS[clean].toUpperCase(),
            taskDetail: '',
            optFixed: ''
        };
    }

    return { unitCode: clean, locationTitle: '', taskDetail: '', optFixed: '' };
}

function resolveManpowerContactForRosterRow(row) {
    const pool = (typeof manpowerState !== 'undefined' && Array.isArray(manpowerState)) ? manpowerState : [];
    const nrpClean = String(row?.nrp || '').trim().toUpperCase();
    const namaClean = String(row?.nama || '').trim().toUpperCase().replace(/\s+/g, ' ');
    const mp = pool.find(m => nrpClean && String(m?.nrp || '').trim().toUpperCase() === nrpClean)
        || pool.find(m => namaClean && String(m?.nama || '').trim().toUpperCase().replace(/\s+/g, ' ') === namaClean);
    const kontak = String(mp?.kontak || row?.kontak || '').trim();
    const digits = kontak.replace(/[^0-9]/g, '');
    let waHref = '';
    if (digits) {
        if (digits.startsWith('0')) waHref = `https://wa.me/62${digits.slice(1)}`;
        else if (digits.startsWith('62')) waHref = `https://wa.me/${digits}`;
        else waHref = `https://wa.me/62${digits}`;
    }
    return { kontak, waHref };
}

function openPersonalRosterDayDetailModal(rowKey, year, monthIdx, dayNum) {
    const allRows = (typeof rosterState !== 'undefined' && Array.isArray(rosterState)) ? rosterState : [];
    const targetRow = allRows.find(r => String(r.nrp || r.id || '') === String(rowKey));
    if (!targetRow || !isPersonalRosterTeamLtWtOrLifting(targetRow)) return;

    const ymKey = `${year}-${monthIdx}`;
    const targetCode = String(targetRow.scheduleByMonth?.[ymKey]?.[dayNum] || '').trim().toUpperCase();
    const targetShift = getPersonalRosterDayShiftBucket(targetCode);
    if (!targetShift) return;

    const unitAssign = typeof getRosterUnitAssignmentForDate === 'function'
        ? getRosterUnitAssignmentForDate(targetRow, ymKey, dayNum)
        : { unit: targetRow.unit || 'SPARE', isSpare: !targetRow.unit || /^SPARE$/i.test(targetRow.unit), code: targetCode };
    const displayInfo = resolvePersonalCalendarDisplayUnit(targetRow, ymKey, dayNum, unitAssign);
    const isWashmanRole = (jab) => /wash/i.test(String(jab || ''));
    const isOilmanRole = (jab) => /oil\s*man/i.test(String(jab || ''));
    const isOperatorJabatan = (jab) => /\boperator\b|\bopt\b/i.test(String(jab || ''));
    const isWashman = isWashmanRole(targetRow.jabatan);
    const isOilman = isOilmanRole(targetRow.jabatan);
    const isViewerOperator = isOperatorJabatan(targetRow.jabatan);

    const rawTargets = String(displayInfo.label || '')
        .split(/[\/,&]+/)
        .map(s => s.trim().toUpperCase())
        .filter(Boolean);
    const primaryTarget = rawTargets[0] || 'SPARE';
    const primaryNorm = typeof normalizeHullKey === 'function' ? normalizeHullKey(primaryTarget) : primaryTarget;
    const jobMeta = resolvePersonalJobMeta(primaryTarget, isWashman);
    const isUnitTarget = Boolean(!displayInfo.isAreaCode && /^(LT|WT|MC|GR|LB|CT)[A-Z0-9]+$/i.test(primaryNorm));
    const isLiftingUnit = Boolean(!displayInfo.isAreaCode && /^(MC|GR|LB|CT)[A-Z0-9]+$/i.test(primaryNorm));
    const isCtUnit = Boolean(!displayInfo.isAreaCode && /^CT[A-Z0-9]+$/i.test(primaryNorm));

    // Kumpulkan semua rekan se-shift dari Roster ALL (tanpa menampilkan nama sendiri)
    // Washingman hanya dipasangkan dengan sesama Washingman; Oilman hanya dengan sesama Oilman
    const operators = [];
    const teammates = [];
    const cleanRosterLokasi = (val) => {
        const s = String(val || '').trim();
        if (!s || /^[-]$|^spare$/i.test(s)) return '';
        if (!isLiftingUnit && /^area\s*se$/i.test(s)) return '';
        return s;
    };
    let rosterLokasiMatch = '';
    const targetUnitNorm = typeof normalizeHullKey === 'function'
        ? normalizeHullKey(String(targetRow.unit || '').trim().toUpperCase())
        : String(targetRow.unit || '').trim().toUpperCase();
    if (targetUnitNorm && targetUnitNorm === primaryNorm) {
        rosterLokasiMatch = cleanRosterLokasi(targetRow.lokasi);
    }

    const selfNrp = String(targetRow.nrp || '').trim().toUpperCase();
    const selfName = String(targetRow.nama || '').trim().toUpperCase().replace(/\s+/g, ' ');

    if (primaryTarget && primaryTarget !== 'SPARE' && primaryTarget !== 'STANDBY' && primaryTarget !== '-') {
        const seenKeys = new Set();
        allRows.forEach((r) => {
            if (!r || !isPersonalRosterTeamLtWtOrLifting(r)) return;

            const rIsWash = isWashmanRole(r.jabatan);
            const rIsOil = isOilmanRole(r.jabatan);
            const rIsOp = isOperatorJabatan(r.jabatan);

            // Pisahkan mutlak Washingman vs Oilman (khususnya area non-unit seperti PU, PT, PS)
            if (isWashman && !rIsWash && !(isUnitTarget && rIsOp)) return;
            if (isOilman && !rIsOil && !(isUnitTarget && rIsOp)) return;
            if (!isUnitTarget && isWashman !== rIsWash) return;
            if (!isUnitTarget && isOilman !== rIsOil) return;

            // Ambil referensi kolom Lokasi dari Roster ALL untuk unit/area & peran yang sama (meski beda shift)
            if (!rosterLokasiMatch) {
                const rBaseUnitNorm = typeof normalizeHullKey === 'function'
                    ? normalizeHullKey(String(r.unit || '').trim().toUpperCase())
                    : String(r.unit || '').trim().toUpperCase();
                if (rBaseUnitNorm && rBaseUnitNorm === primaryNorm) {
                    const lokCandidate = cleanRosterLokasi(r.lokasi);
                    if (lokCandidate) rosterLokasiMatch = lokCandidate;
                }
            }

            // Jangan tampilkan nama sendiri
            const rNrp = String(r.nrp || '').trim().toUpperCase();
            const rName = String(r.nama || '').trim().toUpperCase().replace(/\s+/g, ' ');
            if (String(r.id) === String(targetRow.id) || (selfNrp && rNrp && rNrp === selfNrp) || (selfName && rName && rName === selfName)) {
                return;
            }

            // Hanya yang se-shift pada tanggal yang persis sama
            const rCode = String(r.scheduleByMonth?.[ymKey]?.[dayNum] || '').trim().toUpperCase();
            if (getPersonalRosterDayShiftBucket(rCode) !== targetShift) return;

            const rAssign = typeof getRosterUnitAssignmentForDate === 'function'
                ? getRosterUnitAssignmentForDate(r, ymKey, dayNum)
                : { unit: r.unit || 'SPARE', isSpare: !r.unit || /^SPARE$/i.test(r.unit), code: rCode };
            const rDisp = resolvePersonalCalendarDisplayUnit(r, ymKey, dayNum, rAssign);
            const rTargets = String(rDisp.label || '')
                .split(/[\/,&]+/)
                .map(s => (typeof normalizeHullKey === 'function' ? normalizeHullKey(s.trim().toUpperCase()) : s.trim().toUpperCase()))
                .filter(Boolean);

            const hasOverlap = rawTargets.some(t => {
                const tNorm = typeof normalizeHullKey === 'function' ? normalizeHullKey(t) : t;
                return rTargets.includes(tNorm) || rTargets.includes(primaryNorm);
            });
            if (!hasOverlap) return;

            if (!rosterLokasiMatch) {
                const lokCandidate = cleanRosterLokasi(r.lokasi);
                if (lokCandidate) rosterLokasiMatch = lokCandidate;
            }

            const uniqKey = rNrp || rName || String(r.id || '');
            if (seenKeys.has(uniqKey)) return;
            seenKeys.add(uniqKey);

            const { kontak, waHref } = resolveManpowerContactForRosterRow(r);
            const entry = {
                nama: String(r.nama || '-').trim(),
                jabatan: String(r.jabatan || '').trim(),
                kontak,
                waHref
            };

            if (isUnitTarget && rIsOp) operators.push(entry);
            else teammates.push(entry);
        });
    }

    // Untuk area non-unit dan unit Lifting (CT, MC, GR, LB),
    // prioritaskan nama lokasi aktual dari kolom Lokasi di Roster ALL
    if (rosterLokasiMatch) {
        if (!isUnitTarget || isLiftingUnit || !jobMeta.locationTitle) {
            jobMeta.locationTitle = rosterLokasiMatch.toUpperCase();
        }
    }

    const existing = document.getElementById('modal-roster-day-job-detail');
    if (existing) existing.remove();

    const isDark = document.documentElement.getAttribute('data-pantau-theme') === 'obsidian-glass';
    const cardBg = isDark
        ? 'linear-gradient(155deg, rgba(36, 36, 40, 0.97) 0%, rgba(24, 24, 27, 0.98) 100%)'
        : '#FFFFFF';
    const cardBorder = isDark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(226, 232, 240, 0.95)';
    const titleColor = isDark ? '#F5F5F7' : '#0F172A';
    const subColor = isDark ? '#A1A1AA' : '#64748B';
    const sectionLabelColor = isDark ? '#9CA3AF' : '#64748B';
    const rowBg = isDark ? 'rgba(255, 255, 255, 0.055)' : '#F8FAFC';
    const rowBorder = isDark ? 'rgba(255, 255, 255, 0.10)' : '#E2E8F0';
    const closeBg = isDark ? 'rgba(255, 255, 255, 0.08)' : '#F1F5F9';
    const closeColor = isDark ? '#E4E4E7' : '#475569';

    const monthNamesId = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
    const shiftLabel = targetShift === 'SHIFT_2' ? 'Shift 2 (Malam)' : 'Shift 1 (Siang)';
    const dateLabel = `${dayNum} ${monthNamesId[monthIdx] || ''} ${year}`;
    const headerTitle = jobMeta.locationTitle
        ? `${jobMeta.unitCode} ${jobMeta.locationTitle}`
        : jobMeta.unitCode;

    const renderPersonRow = (p) => `
        <div class="flex items-center justify-between gap-3 py-1.5">
            <p class="text-[12.5px] font-bold truncate min-w-0" style="color:${titleColor};">${escapeHtml(p.nama)}</p>
            ${p.waHref ? `
                <a href="${escapeHtml(p.waHref)}" target="_blank" rel="noopener noreferrer"
                    title="Chat WhatsApp ${escapeHtml(p.nama)}"
                    class="inline-flex items-center gap-1.5 text-[11.5px] font-semibold font-mono shrink-0 transition-opacity hover:opacity-80"
                    style="color:#10B981;">
                    <i class="fa-brands fa-whatsapp text-[13.5px]"></i>
                    <span>${escapeHtml(p.kontak)}</span>
                </a>
            ` : `<span class="text-[11px] font-mono shrink-0" style="color:${subColor};">-</span>`}
        </div>
    `;

    const renderPersonList = (list, emptyText) => {
        if (!list.length) {
            return `<p class="text-[11.5px] italic py-1" style="color:${subColor};">${escapeHtml(emptyText)}</p>`;
        }
        return list.map(renderPersonRow).join('');
    };

    const operatorBodyHtml = operators.length
        ? renderPersonList(operators, '')
        : (jobMeta.optFixed
            ? `<div class="py-1.5 text-[12.5px] font-bold" style="color:${titleColor};">${escapeHtml(jobMeta.optFixed)}</div>`
            : renderPersonList([], 'Belum ada operator terjadwal'));

    const isStandbyTarget = !primaryTarget || primaryTarget === 'SPARE' || primaryTarget === 'STANDBY' || primaryTarget === '-';
    const modalBodyHtml = isStandbyTarget
        ? `
            <div class="space-y-1.5">
                <p class="text-[10.5px] font-bold uppercase tracking-wider" style="color:${sectionLabelColor};">Keterangan</p>
                <p class="text-[12.5px] font-medium leading-relaxed" style="color:${titleColor};">Standby di rest area Office SE, dilarang standby di area lain.</p>
            </div>
        `
        : (isViewerOperator
            ? (isCtUnit
                ? `<p class="text-[11.5px] italic py-1" style="color:${subColor};">Tidak ada manpower terjadwal di unit ini</p>`
                : (teammates.length
                    ? teammates.map((p, idx) => `
                        <div class="space-y-1">
                            <p class="text-[10.5px] font-bold uppercase tracking-wider" style="color:${sectionLabelColor};">MP ${idx + 1}</p>
                            ${renderPersonRow(p)}
                        </div>
                    `).join('')
                    : `
                        <div class="space-y-1.5">
                            <p class="text-[10.5px] font-bold uppercase tracking-wider" style="color:${sectionLabelColor};">MP 1</p>
                            <p class="text-[11.5px] italic py-1" style="color:${subColor};">Belum ada manpower terjadwal di unit ini</p>
                        </div>
                    `))
            : `
                ${isUnitTarget ? `
                <div class="space-y-1.5">
                    <p class="text-[10.5px] font-bold uppercase tracking-wider" style="color:${sectionLabelColor};">Operator</p>
                    <div class="space-y-1.5">${operatorBodyHtml}</div>
                </div>` : ''}
                ${!isCtUnit ? `
                <div class="space-y-1.5">
                    <p class="text-[10.5px] font-bold uppercase tracking-wider" style="color:${sectionLabelColor};">Teman</p>
                    <div class="space-y-1.5">${renderPersonList(teammates, 'Tidak ada teman terjadwal di unit/area ini')}</div>
                </div>` : ''}
            `);

    const overlay = document.createElement('div');
    overlay.id = 'modal-roster-day-job-detail';
    overlay.className = 'fixed inset-0 z-[9999] flex items-center justify-center p-4';
    overlay.style.background = isDark ? 'rgba(8, 9, 12, 0.72)' : 'rgba(15, 23, 42, 0.45)';
    overlay.style.backdropFilter = 'blur(8px)';
    overlay.style.webkitBackdropFilter = 'blur(8px)';

    overlay.innerHTML = `
        <div role="dialog" aria-modal="true" class="w-full max-w-[390px] max-h-[82vh] flex flex-col rounded-2xl shadow-2xl overflow-hidden" style="background:${cardBg};border:1px solid ${cardBorder};">
            <div class="px-4 py-3.5 flex items-start justify-between gap-2.5 shrink-0" style="border-bottom:1px solid ${cardBorder};">
                <div class="min-w-0">
                    <h3 class="text-[14px] font-extrabold leading-snug" style="color:${titleColor};">${escapeHtml(headerTitle)}</h3>
                    <p class="text-[11px] mt-0.5" style="color:${subColor};">${escapeHtml(dateLabel)} • ${escapeHtml(shiftLabel)}</p>
                    ${jobMeta.taskDetail ? `<p class="text-[10.5px] mt-1 leading-snug" style="color:${subColor};">${escapeHtml(jobMeta.taskDetail)}</p>` : ''}
                </div>
                <button type="button" onclick="closePersonalRosterDayDetailModal()" class="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 cursor-pointer" style="background:${closeBg};color:${closeColor};">
                    <i class="fa-solid fa-xmark text-xs"></i>
                </button>
            </div>
            <div class="p-4 space-y-3.5 overflow-y-auto flex-1">
                ${modalBodyHtml}
            </div>
        </div>
    `;

    const onKeyDown = (e) => {
        if (e.key === 'Escape') closePersonalRosterDayDetailModal();
    };
    overlay._escHandler = onKeyDown;
    overlay.addEventListener('click', (e) => {
        if (e.target === overlay) closePersonalRosterDayDetailModal();
    });
    document.addEventListener('keydown', onKeyDown);
    document.body.appendChild(overlay);
}
window.openPersonalRosterDayDetailModal = openPersonalRosterDayDetailModal;

function closePersonalRosterDayDetailModal() {
    const overlay = document.getElementById('modal-roster-day-job-detail');
    if (overlay) {
        if (overlay._escHandler) document.removeEventListener('keydown', overlay._escHandler);
        overlay.remove();
    }
}
window.closePersonalRosterDayDetailModal = closePersonalRosterDayDetailModal;

function renderRosterPersonalCalendar() {
    const gridEl = document.getElementById('roster-personal-calendar-grid');
    const profileEl = document.getElementById('roster-personal-profile-strip');
    const calTitleEl = document.getElementById('roster-personal-cal-title');
    const footerNotesEl = document.getElementById('roster-personal-footer-notes');
    if (!gridEl || !profileEl) return;

    populateRosterPersonalSelect(false);

    const monthIdx = parseInt(document.getElementById('roster-personal-month')?.value ?? '10', 10);
    const year = parseInt(document.getElementById('roster-personal-year')?.value || '2026', 10);
    const ymKey = `${year}-${monthIdx}`;
    const daysInMonth = new Date(year, monthIdx + 1, 0).getDate();
    const periodLabel = `${(typeof MONTH_NAMES_ID !== 'undefined' && MONTH_NAMES_ID[monthIdx]) ? MONTH_NAMES_ID[monthIdx] : ''} ${year}`.trim();
    if (calTitleEl) calTitleEl.textContent = periodLabel;

    const teamInfo = (typeof getManpowerTeamInfo === 'function') ? getManpowerTeamInfo() : null;
    const monthRows = rosterState.filter(r =>
        (typeof isRosterRowInMonth === 'function' ? isRosterRowInMonth(r, ymKey) : true) &&
        (!teamInfo?.isManpower || isRosterRowAllowedForTeam(r, teamInfo))
    );

    const personSel = document.getElementById('roster-personal-person');
    const rowId = Number(personSel?.value || 0);
    const isDefaultAdmin = isBuiltInAdminAccount();
    const row = (isDefaultAdmin && !rowId)
        ? null
        : (monthRows.find(r => Number(r.id) === rowId) || (isDefaultAdmin ? null : (monthRows[0] || null)));

    syncRosterPersonalSelfButton(row);

    if (!row) {
        if (isDefaultAdmin && !rowId) {
            profileEl.innerHTML = `
                <div class="flex items-center gap-2.5 min-w-0">
                    <div class="w-9 h-9 rounded-xl bg-gray-100 text-gray-500 flex items-center justify-center shrink-0">
                        <i class="fa-solid fa-magnifying-glass text-xs"></i>
                    </div>
                    <div class="min-w-0">
                        <p class="text-xs font-bold text-gray-700">Pilih / Cari Manpower</p>
                        <p class="text-[11px] text-gray-400">Ketik nama atau NRP di kotak pencarian untuk melihat Roster Personal.</p>
                    </div>
                </div>
            `;
            gridEl.innerHTML = `
                <div class="col-span-7 py-10 px-4 text-center flex flex-col items-center justify-center gap-2.5">
                    <div class="w-11 h-11 rounded-2xl bg-teal-50 text-teal-600 flex items-center justify-center">
                        <i class="fa-solid fa-magnifying-glass text-base"></i>
                    </div>
                    <p class="text-xs font-semibold text-gray-700">Belum ada manpower yang dipilih</p>
                    <p class="text-[11px] text-gray-400 max-w-xs">Silakan cari nama atau NRP manpower terlebih dahulu untuk menampilkan kalender Roster Personal bulan <strong>${escapeHtml(periodLabel)}</strong>.</p>
                    <button type="button" onclick="focusRosterPersonalSearchInput()"
                        class="mt-1 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold shadow-xs transition-colors">
                        <i class="fa-solid fa-magnifying-glass text-[10px]"></i>
                        <span>Cari Manpower</span>
                    </button>
                </div>
            `;
        } else {
            profileEl.innerHTML = `<p class="text-xs text-gray-400">Belum ada personil terdaftar pada Roster bulan <strong>${escapeHtml(periodLabel)}</strong>. Tambahkan personil atau upload di <strong>Roster ALL</strong> terlebih dahulu.</p>`;
            gridEl.innerHTML = `<div class="col-span-7 py-10 text-center text-xs text-gray-400">Kalender ${escapeHtml(periodLabel)} kosong karena belum ada data personil Roster pada bulan ini.</div>`;
        }
        if (footerNotesEl) {
            footerNotesEl.innerHTML = '';
            footerNotesEl.classList.add('hidden');
        }
        return;
    }

    if (personSel && String(personSel.value) !== String(row.id)) {
        personSel.value = String(row.id);
    }

    const mp = findManpowerForRosterRow(row);
    const hideUnitSetting = isNonUnitPersonalRole(row.jabatan);
    const sched = row.scheduleByMonth?.[ymKey] || {};
    const offRaw = row.offDay || detectOffDayFromSchedule(year, monthIdx, sched, daysInMonth) || '-';
    const offLabel = typeof formatRosterOffDayShort === 'function' ? formatRosterOffDayShort(offRaw) : offRaw;
    const offFullTitle = typeof formatRosterOffDayLabel === 'function' ? formatRosterOffDayLabel(offRaw) : offRaw;

    let countDws = 0, countNws = 0, countOff = 0, countSpecial = 0;
    for (let d = 1; d <= daysInMonth; d++) {
        const code = String(sched[d] || '').trim().toUpperCase();
        if (code && code !== '-') {
            const arti = resolveRosterCodeRule(code)?.artiSistem || '';
            if (arti === 'SHIFT_1' || code.startsWith('D')) countDws++;
            else if (arti === 'SHIFT_2' || code.startsWith('N')) countNws++;
            else if (arti === 'LIBUR' || /^O+FF/.test(code)) countOff++;
            else countSpecial++;
        }
    }

    const displayPersonalNama = typeof stripLegacyTiaSuffix === 'function'
        ? stripLegacyTiaSuffix(row.nama)
        : String(row.nama || '').trim();

    profileEl.innerHTML = `
                <div class="flex items-center gap-3 min-w-0 flex-1">
                    <div class="w-10 h-10 rounded-xl bg-teal-500 text-white font-bold text-xs flex items-center justify-center shrink-0 shadow-xs">
                        ${escapeHtml(getPersonInitials(displayPersonalNama))}
                    </div>
                    <div class="min-w-0">
                        <div class="flex flex-wrap items-center gap-1.5">
                            <h3 class="text-[20px] sm:text-[20px] lg:text-[15px] font-extrabold uppercase tracking-wide text-gray-900 truncate leading-snug">${escapeHtml(displayPersonalNama)}</h3>
                            <span class="font-mono text-[10px] px-2 py-0.5 rounded-md bg-teal-50 text-teal-700 font-semibold shrink-0">${escapeHtml(row.nrp)}</span>
                        </div>
                        <div class="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10px] text-gray-500 mt-0.5">
                            <span><i class="fa-solid fa-briefcase mr-1 text-gray-400"></i>${escapeHtml(row.jabatan || '-')}</span>
                            ${!hideUnitSetting ? `<span>•</span><span><i class="fa-solid fa-truck-monster mr-1 text-teal-600"></i>Unit: <strong class="font-mono text-gray-700">${escapeHtml(row.unit || '-')}</strong></span>` : ''}
                            ${row.lokasi && row.lokasi !== '-' ? `<span>•</span><span><i class="fa-solid fa-location-dot mr-1 text-sky-600"></i>${escapeHtml(row.lokasi)}</span>` : ''}
                            <span>•</span>
                            <span title="${escapeHtml(offFullTitle)}"><i class="fa-solid fa-calendar-day mr-1 text-red-500"></i>OFF: <strong class="text-red-700">${escapeHtml(offLabel)}</strong></span>
                        </div>
                    </div>
                </div>
                <div class="grid grid-cols-4 sm:flex sm:items-center gap-1.5 w-full sm:w-auto shrink-0">
                    <div class="px-1.5 sm:px-2 py-1 rounded-lg bg-white border border-gray-300 text-center min-w-0 sm:min-w-[48px]">
                        <p class="text-[11px] font-extrabold font-mono text-gray-900 leading-tight">${countDws}</p>
                        <p class="text-[8px] font-semibold text-gray-600 leading-tight mt-0.5 truncate">Siang (D)</p>
                    </div>
                    <div class="px-1.5 sm:px-2 py-1 rounded-lg bg-[#006740] border border-[#004A2E] text-center min-w-0 sm:min-w-[48px]">
                        <p class="text-[11px] font-extrabold font-mono text-white leading-tight">${countNws}</p>
                        <p class="text-[8px] font-semibold text-white/85 leading-tight mt-0.5 truncate">Malam (N)</p>
                    </div>
                    <div class="px-1.5 sm:px-2 py-1 rounded-lg bg-[#FF0000] border border-[#CC0000] text-center min-w-0 sm:min-w-[44px]">
                        <p class="text-[11px] font-extrabold font-mono text-white leading-tight">${countOff}</p>
                        <p class="text-[8px] font-semibold text-white/90 leading-tight mt-0.5 truncate">OFF</p>
                    </div>
                    <div class="px-1.5 sm:px-2 py-1 rounded-lg bg-[#00B0F0] border border-[#008EC4] text-center min-w-0 sm:min-w-[48px]">
                        <p class="text-[11px] font-extrabold font-mono text-gray-950 leading-tight">${countSpecial}</p>
                        <p class="text-[8px] font-semibold text-gray-900 leading-tight mt-0.5 truncate">Cuti/Lain</p>
                    </div>
                </div>
            `;

    const holidaysMonth = getIndonesiaNationalHolidaysForMonth(year, monthIdx);
    const holidayByDay = new Map(holidaysMonth.map(h => [h.day, h]));

    const firstDow = new Date(year, monthIdx, 1).getDay();
    const prevMonthDays = new Date(year, monthIdx, 0).getDate();
    const todayISO = getTodayISO();
    const cellHeightCls = hideUnitSetting
        ? 'min-h-[44px] sm:min-h-[48px] lg:min-h-[72px]'
        : 'min-h-[50px] sm:min-h-[54px] lg:min-h-[82px]';
    const cells = [];

    // Tanggal pudar dari bulan sebelumnya
    for (let i = firstDow - 1; i >= 0; i--) {
        const prevDay = prevMonthDays - i;
        cells.push(`<div class="${cellHeightCls} min-w-0 rounded-lg lg:rounded-xl flex items-center justify-center text-[12px] lg:text-[17px] font-medium text-gray-300 select-none">${prevDay}</div>`);
    }

    for (let d = 1; d <= daysInMonth; d++) {
        const dateISO = `${year}-${String(monthIdx + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        const isToday = dateISO === todayISO;
        const dow = new Date(year, monthIdx, d).getDay();
        const isSunday = dow === 0;
        const holidayInfo = holidayByDay.get(d) || null;
        const isRedDate = isSunday || Boolean(holidayInfo);

        const code = String(sched[d] || '').trim().toUpperCase();
        const rule = code ? resolveRosterCodeRule(code) : null;
        const arti = rule?.artiSistem || '';
        const isNonWorkingArti = ['LIBUR', 'CUTI', 'INDUKSI', 'MCU', 'TRAINING', 'SAKIT', 'IZIN'].includes(arti)
            || /^(?:O+FF|CCUTI|CUTI|INDK|INDUKSI|MCU|[DN]MC(?:U)?(?:\d*)?|TR|SAKIT|IZIN)/.test(code);
        const isWorkingShift = !isNonWorkingArti && (arti === 'SHIFT_1' || arti === 'SHIFT_2' || (code && (code.startsWith('D') || code.startsWith('N'))));

        const unitAssign = getRosterUnitAssignmentForDate(row, ymKey, d);
        const unitDisplayInfo = resolvePersonalCalendarDisplayUnit(row, ymKey, d, unitAssign);
        const displayUnit = unitDisplayInfo.label;

        let cardBg = 'bg-white border-gray-200/90';
        let dayInkCls = isRedDate ? 'text-red-500' : 'text-gray-800';
        let subInkCls = 'text-black/45';
        let todayRingCls = 'ring-2 ring-offset-1 ring-gray-800';

        if (arti === 'LIBUR' || /^O+FF/.test(code)) {
            cardBg = 'bg-[#FF0000] border-[#CC0000]';
            dayInkCls = 'text-white';
            subInkCls = 'text-white/75';
            todayRingCls = 'ring-2 ring-offset-1 ring-[#FF0000]';
        } else if (arti === 'CUTI' || code.startsWith('CCUTI') || code.startsWith('CUTI')) {
            cardBg = 'bg-[#00B0F0] border-[#008EC4]';
            dayInkCls = 'text-gray-950';
            subInkCls = 'text-black/55';
            todayRingCls = 'ring-2 ring-offset-1 ring-[#008EC4]';
        } else if (arti === 'INDUKSI' || code.startsWith('INDK') || code.startsWith('INDUKSI')) {
            cardBg = 'bg-[#FFC000] border-[#D9A300]';
            dayInkCls = 'text-gray-950';
            subInkCls = 'text-black/55';
            todayRingCls = 'ring-2 ring-offset-1 ring-[#D9A300]';
        } else if (arti === 'MCU' || code.startsWith('MCU') || /^[DN]MC(?:U)?(?:\d*)?$/.test(code)) {
            cardBg = 'bg-[#7030A0] border-[#532178]';
            dayInkCls = 'text-white';
            subInkCls = 'text-white/75';
            todayRingCls = 'ring-2 ring-offset-1 ring-[#7030A0]';
        } else if (arti === 'TRAINING' || code.startsWith('TR')) {
            cardBg = 'bg-[#FFFF00] border-[#D4C400]';
            dayInkCls = 'text-gray-950';
            subInkCls = 'text-black/50';
            todayRingCls = 'ring-2 ring-offset-1 ring-[#CA8A04]';
        } else if (arti === 'SAKIT' || arti === 'IZIN') {
            cardBg = 'bg-[#ED7D31] border-[#C6611E]';
            dayInkCls = 'text-white';
            subInkCls = 'text-white/75';
            todayRingCls = 'ring-2 ring-offset-1 ring-[#ED7D31]';
        } else if (arti === 'SHIFT_2' || code.startsWith('N')) {
            cardBg = 'bg-[#006740] border-[#004A2E]';
            dayInkCls = 'text-white';
            subInkCls = 'text-white/70';
            todayRingCls = 'ring-2 ring-offset-1 ring-[#006740]';
        } else if (arti === 'SHIFT_1' || code.startsWith('D')) {
            cardBg = 'bg-white border-gray-200';
            dayInkCls = isRedDate ? 'text-red-500' : 'text-gray-800';
            subInkCls = 'text-black/45';
            todayRingCls = 'ring-2 ring-offset-1 ring-gray-800';
        }

        // Tampilkan settingan unit hanya untuk jabatan operasional pada hari kerja (GL, Admin, Section tidak perlu settingan unit)
        const showUnitSub = !hideUnitSetting && isWorkingShift;
        const canOpenJobDetail = showUnitSub && isPersonalRosterTeamLtWtOrLifting(row);
        const rowKeySafe = escapeJsString(String(row.nrp || row.id || ''));
        const clickAttrs = canOpenJobDetail
            ? `onclick="openPersonalRosterDayDetailModal('${rowKeySafe}', ${year}, ${monthIdx}, ${d})"`
            : '';
        const clickableCls = canOpenJobDetail ? 'cursor-pointer hover:brightness-95 active:scale-[0.97]' : '';
        const cellTitle = [
            `Tgl ${d} ${periodLabel}`,
            holidayInfo ? `Tanggal Merah: ${holidayInfo.label}` : '',
            code ? `Kode: ${code}` : 'Belum ada jadwal',
            showUnitSub ? `${unitDisplayInfo.isAreaCode ? 'Area' : 'Unit'}: ${unitDisplayInfo.fullDesc}${unitAssign.source === 'code' ? ' (Settingan Khusus)' : ''}` : '',
            canOpenJobDetail ? 'Klik untuk detail lokasi job & teman' : ''
        ].filter(Boolean).join(' • ');

        cells.push(`
                    <div data-cal-day="${d}" data-cal-code="${escapeHtml(code || '')}" title="${escapeHtml(cellTitle)}" ${clickAttrs}
                        class="${cellHeightCls} min-w-0 overflow-hidden px-0.5 sm:px-1 py-1.5 lg:px-2 lg:py-2.5 rounded-lg lg:rounded-xl border ${cardBg} ${isToday ? todayRingCls : ''} ${clickableCls} flex flex-col items-center justify-center gap-0.5 lg:gap-1 text-center select-none transition-all">
                        <span class="text-[13px] sm:text-[14px] lg:text-[20px] font-bold leading-none ${dayInkCls}">${d}</span>
                        ${showUnitSub ? `<span class="w-full max-w-full truncate font-mono text-[7.5px] sm:text-[9px] lg:text-[12px] font-medium leading-tight tracking-tight ${subInkCls}">${escapeHtml(displayUnit)}</span>` : ''}
                    </div>
                `);
    }

    // Tanggal pudar dari bulan berikutnya
    const totalCells = firstDow + daysInMonth;
    const trailing = (7 - (totalCells % 7)) % 7;
    for (let i = 1; i <= trailing; i++) {
        cells.push(`<div class="${cellHeightCls} min-w-0 rounded-lg lg:rounded-xl flex items-center justify-center text-[12px] lg:text-[17px] font-medium text-gray-300 select-none">${i}</div>`);
    }

    gridEl.innerHTML = cells.join('');

    if (footerNotesEl) {
        const showIndexCard = canViewPersonalRosterIndex(row);
        const indexResult = showIndexCard ? calculatePersonalMonthlyRosterIndex(row, year, monthIdx) : null;
        const totalIdxStr = indexResult ? formatRosterIndexNumber(indexResult.total) : '';
        const hasMasterHolidayInMonth = holidaysMonth.some(h => h.isMasterHoliday);
        const holidayListHtml = holidaysMonth.length > 0
            ? `<ul class="mt-1 space-y-0.5 text-[11px] lg:text-xs text-gray-700">
                ${holidaysMonth.map(h => `
                    <li class="flex items-baseline gap-1.5">
                        <span class="font-mono font-bold text-red-600 shrink-0">${h.day}</span>
                        <span class="text-gray-400 shrink-0">:</span>
                        <span class="text-gray-700">${escapeHtml(h.label)}</span>
                    </li>
                `).join('')}
               </ul>`
            : `<p class="mt-0.5 text-[11px] lg:text-xs text-gray-400">Tidak ada tanggal merah nasional di bulan ini.</p>`;

        const indexNoteText = hasMasterHolidayInMonth
            ? 'Catatan : jika ada izin atau sakit, silahkan dihitung secara manual.'
            : 'Catatan : jika ada izin atau sakit dan tanggal merah nasional, silahkan dihitung secara manual.';

        const indexCardHtml = showIndexCard
            ? `<div id="roster-personal-index-card" class="rounded-xl bg-gray-50/90 border border-gray-200/80 px-3 py-2.5 text-[11px] lg:text-xs text-gray-700 leading-relaxed">
                <p class="text-gray-800">Total indeks adalah <strong class="font-extrabold text-gray-950 font-mono text-[13px] lg:text-[14px]">${escapeHtml(totalIdxStr)}</strong></p>
                <p class="text-[10px] lg:text-[11px] text-gray-500 italic mt-1">${escapeHtml(indexNoteText)}</p>
            </div>`
            : '';

        const salaryCalcCardHtml = (showIndexCard && indexResult)
            ? buildRosterSalaryCalcInlineHtml(Number(indexResult.total || 0), totalIdxStr, row.nama || '', periodLabel, row.nrp || '')
            : '';

        footerNotesEl.classList.remove('hidden');
        footerNotesEl.innerHTML = `
            <div class="rounded-xl bg-red-50/55 border border-red-100/90 px-3 py-2">
                <p class="text-[10px] lg:text-[11px] font-bold uppercase tracking-wider text-red-600 flex items-center gap-1.5">
                    <i class="fa-solid fa-calendar-check text-[10px]"></i>
                    <span>Tanggal Merah Nasional</span>
                </p>
                ${holidayListHtml}
            </div>
            ${indexCardHtml}
            ${salaryCalcCardHtml}
        `;
        if (showIndexCard && indexResult) {
            recalcRosterSalaryModal(false);
        }
    }
}

/* =====================================================================
 * 11A. KALKULATOR GAJI ROSTER PERSONAL (INLINE ACCORDION + REALTIME)
 * ===================================================================== */
const ROSTER_SALARY_CALC_LS_PREFIX = 'pantau_se_salary_calc_v1_';
let _activeSalaryCalcCtx = { totalIndex: 0, nama: '', periodLabel: '', nrp: '' };
let _rosterSalaryCalcExpanded = false;

function parseSalaryRupiahInput(raw) {
    const digits = String(raw ?? '').replace(/[^0-9]/g, '');
    return digits ? Number(digits) : 0;
}

function parseSalaryPercentInput(raw) {
    const clean = String(raw ?? '').trim().replace(/,/g, '.').replace(/[^0-9.]/g, '');
    const num = parseFloat(clean);
    return Number.isFinite(num) && num >= 0 ? num : 0;
}

function formatSalaryRupiah(val) {
    const num = Math.round(Number(val) || 0);
    const sign = num < 0 ? '-' : '';
    return `${sign}Rp ${Math.abs(num).toLocaleString('id-ID')}`;
}

function formatSalaryInputLive(inputEl) {
    if (!inputEl) return;
    const num = parseSalaryRupiahInput(inputEl.value);
    inputEl.value = num > 0 ? num.toLocaleString('id-ID') : '';
    recalcRosterSalaryModal(true);
}

function getSalaryCalcStorageKey(nrp) {
    const clean = String(nrp || 'default').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    return `${ROSTER_SALARY_CALC_LS_PREFIX}${clean || 'default'}`;
}

function buildRosterSalaryCalcInlineHtml(totalIndex, totalIdxStr, nama = '', periodLabel = '', nrp = '') {
    _activeSalaryCalcCtx = {
        totalIndex: Number(totalIndex) || 0,
        nama: String(nama || '').trim(),
        periodLabel: String(periodLabel || '').trim(),
        nrp: String(nrp || '').trim()
    };

    let saved = null;
    try {
        const raw = localStorage.getItem(getSalaryCalcStorageKey(_activeSalaryCalcCtx.nrp));
        if (raw) saved = JSON.parse(raw);
    } catch (_) { /* abaikan */ }

    const gapokVal = saved?.gapok ? Number(saved.gapok).toLocaleString('id-ID') : '';
    const otherIncomeVal = saved?.otherIncome ? Number(saved.otherIncome).toLocaleString('id-ID') : '';
    const jknVal = (saved && saved.jknPct !== undefined && saved.jknPct !== '') ? String(saved.jknPct) : '1';
    const jhtVal = (saved && saved.jhtPct !== undefined && saved.jhtPct !== '') ? String(saved.jhtPct) : '3';
    const taxVal = (saved && saved.taxPct !== undefined && saved.taxPct !== '') ? String(saved.taxPct) : '0';
    const haloVal = saved?.halo ? Number(saved.halo).toLocaleString('id-ID') : '';
    const otherVal = saved?.other ? Number(saved.other).toLocaleString('id-ID') : '';
    const isOpen = Boolean(_rosterSalaryCalcExpanded);

    return `
        <div id="roster-salary-calc-card" class="rounded-xl bg-white border border-gray-200 shadow-2xs overflow-hidden transition-colors">
            <button type="button" id="btn-roster-salary-calc" onclick="toggleRosterSalaryCalcAccordion()"
                class="w-full px-3.5 py-2.5 flex items-center justify-between gap-2.5 text-left hover:bg-teal-50/50 transition-colors cursor-pointer">
                <div class="flex items-center gap-2.5 min-w-0">
                    <span class="w-8 h-8 rounded-lg bg-teal-50 text-teal-600 border border-teal-200/70 flex items-center justify-center shrink-0">
                        <i class="fa-solid fa-calculator text-xs"></i>
                    </span>
                    <div class="min-w-0">
                        <p class="text-[12px] lg:text-xs font-bold text-gray-800 truncate">Kalkulator Gaji</p>
                        <p class="text-[10px] text-gray-500 truncate">Hitung estimasi gaji berdasarkan indeks ${escapeHtml(totalIdxStr)}</p>
                    </div>
                </div>
                <i id="sal-calc-chevron" class="fa-solid fa-chevron-right text-xs text-gray-400 shrink-0 transition-transform duration-300" style="transform:${isOpen ? 'rotate(90deg)' : 'rotate(0deg)'}"></i>
            </button>

            <div id="roster-salary-calc-accordion" class="doc-photo-accordion-shell ${isOpen ? 'is-open' : ''}" style="margin-top:0">
                <div class="doc-photo-accordion-inner">
                    <div class="px-3.5 pb-3.5 pt-2.5 border-t border-gray-100 space-y-3">
                        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <div>
                                <label for="sal-calc-gapok" class="block text-[10.5px] font-semibold text-gray-600 mb-1">Gaji Pokok (Rp)</label>
                                <div class="relative">
                                    <span class="absolute left-3 top-1/2 -translate-y-1/2 text-[11px] font-bold text-gray-400">Rp</span>
                                    <input type="text" inputmode="numeric" id="sal-calc-gapok" value="${escapeHtml(gapokVal)}" oninput="formatSalaryInputLive(this)"
                                        placeholder="0"
                                        class="w-full pl-9 pr-3 py-2 rounded-xl border border-gray-200 bg-gray-50 focus:bg-white text-xs font-mono font-bold text-gray-800 focus:outline-none focus:ring-2 focus:ring-teal-500 transition-all">
                                </div>
                                <p id="sal-calc-rate-hint" class="text-[10px] text-gray-400 mt-1 font-mono">Gaji Pokok / 173 = Rp 0 / jam</p>
                            </div>
                            <div>
                                <label for="sal-calc-other-income" class="block text-[10.5px] font-semibold text-gray-600 mb-1">Pendapatan Lain (Rp)</label>
                                <div class="relative">
                                    <span class="absolute left-3 top-1/2 -translate-y-1/2 text-[11px] font-bold text-gray-400">Rp</span>
                                    <input type="text" inputmode="numeric" id="sal-calc-other-income" value="${escapeHtml(otherIncomeVal)}" oninput="formatSalaryInputLive(this)"
                                        placeholder="0"
                                        class="w-full pl-9 pr-3 py-2 rounded-xl border border-gray-200 bg-gray-50 focus:bg-white text-xs font-mono font-bold text-gray-800 focus:outline-none focus:ring-2 focus:ring-teal-500 transition-all">
                                </div>
                                <p class="text-[10px] text-gray-400 mt-1">Tunjangan, bonus, atau pendapatan tambahan</p>
                            </div>
                        </div>

                        <div class="grid grid-cols-2 gap-2.5">
                            <div>
                                <label for="sal-calc-jkn-pct" class="block text-[10.5px] font-semibold text-gray-600 mb-1">Pot. BPJS JKN (%)</label>
                                <div class="relative">
                                    <input type="text" inputmode="decimal" id="sal-calc-jkn-pct" value="${escapeHtml(jknVal)}" oninput="recalcRosterSalaryModal()"
                                        class="w-full pl-3 pr-7 py-2 rounded-xl border border-gray-200 bg-gray-50 focus:bg-white text-xs font-mono font-bold text-gray-800 focus:outline-none focus:ring-2 focus:ring-teal-500 transition-all">
                                    <span class="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-bold text-gray-400">%</span>
                                </div>
                                <p id="sal-calc-jkn-val" class="text-[10px] text-red-500 font-mono mt-0.5">- Rp 0</p>
                            </div>
                            <div>
                                <label for="sal-calc-jht-pct" class="block text-[10.5px] font-semibold text-gray-600 mb-1">Pot. BPJS JHT &amp; JP (%)</label>
                                <div class="relative">
                                    <input type="text" inputmode="decimal" id="sal-calc-jht-pct" value="${escapeHtml(jhtVal)}" oninput="recalcRosterSalaryModal()"
                                        class="w-full pl-3 pr-7 py-2 rounded-xl border border-gray-200 bg-gray-50 focus:bg-white text-xs font-mono font-bold text-gray-800 focus:outline-none focus:ring-2 focus:ring-teal-500 transition-all">
                                    <span class="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-bold text-gray-400">%</span>
                                </div>
                                <p id="sal-calc-jht-val" class="text-[10px] text-red-500 font-mono mt-0.5">- Rp 0</p>
                            </div>
                        </div>

                        <div class="grid grid-cols-2 gap-2.5">
                            <div>
                                <label for="sal-calc-tax-pct" class="block text-[10.5px] font-semibold text-gray-600 mb-1">Pajak (%)</label>
                                <div class="relative">
                                    <input type="text" inputmode="decimal" id="sal-calc-tax-pct" value="${escapeHtml(taxVal)}" oninput="recalcRosterSalaryModal()"
                                        placeholder="0"
                                        class="w-full pl-3 pr-7 py-2 rounded-xl border border-gray-200 bg-gray-50 focus:bg-white text-xs font-mono font-bold text-gray-800 focus:outline-none focus:ring-2 focus:ring-teal-500 transition-all">
                                    <span class="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-bold text-gray-400">%</span>
                                </div>
                                <p id="sal-calc-tax-val" class="text-[10px] text-red-500 font-mono mt-0.5">- Rp 0</p>
                            </div>
                            <div>
                                <label for="sal-calc-halo" class="block text-[10.5px] font-semibold text-gray-600 mb-1">Pot. Kartu Halo (Rp)</label>
                                <div class="relative">
                                    <span class="absolute left-2.5 top-1/2 -translate-y-1/2 text-[10.5px] font-bold text-gray-400">Rp</span>
                                    <input type="text" inputmode="numeric" id="sal-calc-halo" value="${escapeHtml(haloVal)}" oninput="formatSalaryInputLive(this)"
                                        placeholder="0"
                                        class="w-full pl-8 pr-2.5 py-2 rounded-xl border border-gray-200 bg-gray-50 focus:bg-white text-xs font-mono font-bold text-gray-800 focus:outline-none focus:ring-2 focus:ring-teal-500 transition-all">
                                </div>
                            </div>
                        </div>

                        <div>
                            <label for="sal-calc-other" class="block text-[10.5px] font-semibold text-gray-600 mb-1">Potongan Lainnya (Rp)</label>
                            <div class="relative">
                                <span class="absolute left-3 top-1/2 -translate-y-1/2 text-[11px] font-bold text-gray-400">Rp</span>
                                <input type="text" inputmode="numeric" id="sal-calc-other" value="${escapeHtml(otherVal)}" oninput="formatSalaryInputLive(this)"
                                    placeholder="0"
                                    class="w-full pl-9 pr-3 py-2 rounded-xl border border-gray-200 bg-gray-50 focus:bg-white text-xs font-mono font-bold text-gray-800 focus:outline-none focus:ring-2 focus:ring-teal-500 transition-all">
                            </div>
                        </div>

                        <div class="rounded-xl border border-gray-200 bg-gray-50/80 p-3 space-y-1.5 text-[11px]">
                            <div class="flex items-center justify-between gap-2">
                                <span class="text-gray-500">Gaji Pokok</span>
                                <span id="sal-res-gapok" class="font-mono font-semibold text-gray-800">Rp 0</span>
                            </div>
                            <div class="flex items-center justify-between gap-2">
                                <span class="text-gray-500">Upah Indeks <span id="sal-res-idx-formula" class="text-[10px] text-gray-400"></span></span>
                                <span id="sal-res-lembur" class="font-mono font-semibold text-teal-700">Rp 0</span>
                            </div>
                            <div class="flex items-center justify-between gap-2">
                                <span class="text-gray-500">Pendapatan Lain</span>
                                <span id="sal-res-other-income" class="font-mono font-semibold text-teal-700">Rp 0</span>
                            </div>
                            <div class="flex items-center justify-between gap-2">
                                <span class="text-gray-600 font-semibold">Total Gaji (Bruto)</span>
                                <span id="sal-res-bruto" class="font-mono font-bold text-gray-900">Rp 0</span>
                            </div>
                            <div class="flex items-center justify-between gap-2">
                                <span class="text-gray-500">Total Potongan</span>
                                <span id="sal-res-deduct" class="font-mono font-semibold text-red-600">- Rp 0</span>
                            </div>
                            <div class="border-t border-gray-200 pt-2 mt-1 flex items-center justify-between gap-2">
                                <span class="text-xs font-bold text-gray-800">Estimasi Gaji Bersih</span>
                                <span id="sal-res-net" class="font-mono text-sm font-extrabold text-teal-700">Rp 0</span>
                            </div>
                        </div>

                        <div class="flex items-start justify-between gap-3 pt-0.5">
                            <p class="text-[10px] lg:text-[11px] text-gray-500 italic leading-relaxed">
                                Catatan: Hasil perhitungan bersifat perkiraan dan dapat berbeda dengan nominal pada slip gaji resmi.
                            </p>
                            <button type="button" onclick="resetRosterSalaryCalcInputs()"
                                class="px-2.5 py-1 rounded-lg border border-gray-200 bg-white hover:bg-gray-100 text-gray-500 text-[10.5px] font-semibold transition-colors shrink-0 cursor-pointer">
                                Reset
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    `;
}

function toggleRosterSalaryCalcAccordion() {
    _rosterSalaryCalcExpanded = !_rosterSalaryCalcExpanded;
    const acc = document.getElementById('roster-salary-calc-accordion');
    const chev = document.getElementById('sal-calc-chevron');
    const card = document.getElementById('roster-salary-calc-card');
    if (acc) acc.classList.toggle('is-open', _rosterSalaryCalcExpanded);
    if (chev) chev.style.transform = _rosterSalaryCalcExpanded ? 'rotate(90deg)' : 'rotate(0deg)';
    if (_rosterSalaryCalcExpanded) {
        recalcRosterSalaryModal(false);
        if (card) {
            setTimeout(() => {
                card.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }, 140);
            setTimeout(() => {
                card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            }, 340);
        }
    }
}

function resetRosterSalaryCalcInputs() {
    const performReset = () => {
        const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
        setVal('sal-calc-gapok', '');
        setVal('sal-calc-other-income', '');
        setVal('sal-calc-jkn-pct', '1');
        setVal('sal-calc-jht-pct', '3');
        setVal('sal-calc-tax-pct', '0');
        setVal('sal-calc-halo', '');
        setVal('sal-calc-other', '');
        try { localStorage.removeItem(getSalaryCalcStorageKey(_activeSalaryCalcCtx.nrp)); } catch (_) { /* abaikan */ }
        recalcRosterSalaryModal(false);
        if (typeof showToast === 'function') showToast('Input kalkulator gaji telah direset.', 'info');
    };
    if (typeof openConfirmDeleteModal === 'function') {
        openConfirmDeleteModal({
            title: 'Reset Kalkulator Gaji?',
            message: 'Semua isian kalkulator estimasi gaji yang tersimpan akan dikosongkan dan dikembalikan ke nilai default. Lanjutkan?',
            confirmText: 'Ya, Reset',
            confirmIcon: 'fa-rotate-left',
            onConfirm: performReset
        });
    } else if (window.confirm('Reset semua isian kalkulator estimasi gaji ke nilai default?')) {
        performReset();
    }
}

function recalcRosterSalaryModal(persist = true) {
    const gapok = parseSalaryRupiahInput(document.getElementById('sal-calc-gapok')?.value);
    const otherIncome = parseSalaryRupiahInput(document.getElementById('sal-calc-other-income')?.value);
    const jknPct = parseSalaryPercentInput(document.getElementById('sal-calc-jkn-pct')?.value);
    const jhtPct = parseSalaryPercentInput(document.getElementById('sal-calc-jht-pct')?.value);
    const taxPct = parseSalaryPercentInput(document.getElementById('sal-calc-tax-pct')?.value);
    const halo = parseSalaryRupiahInput(document.getElementById('sal-calc-halo')?.value);
    const other = parseSalaryRupiahInput(document.getElementById('sal-calc-other')?.value);

    const totalIdx = Number(_activeSalaryCalcCtx.totalIndex) || 0;
    const hourlyRate = gapok / 173;
    const overtimePay = hourlyRate * totalIdx;
    const bruto = gapok + overtimePay + otherIncome;

    // Potongan BPJS JKN, BPJS JHT & JP, serta Pajak dihitung dari Total Gaji (Bruto)
    const potJkn = bruto * (jknPct / 100);
    const potJht = bruto * (jhtPct / 100);
    const potTax = bruto * (taxPct / 100);
    const totalDeduct = potJkn + potJht + potTax + halo + other;
    const netPay = bruto - totalDeduct;

    const setText = (id, txt) => { const el = document.getElementById(id); if (el) el.textContent = txt; };
    const idxFmt = typeof formatRosterIndexNumber === 'function' ? formatRosterIndexNumber(totalIdx) : String(totalIdx);

    setText('sal-calc-rate-hint', `Gaji Pokok / 173 = ${formatSalaryRupiah(hourlyRate)} / jam`);
    setText('sal-calc-jkn-val', `- ${formatSalaryRupiah(potJkn)}`);
    setText('sal-calc-jht-val', `- ${formatSalaryRupiah(potJht)}`);
    setText('sal-calc-tax-val', `- ${formatSalaryRupiah(potTax)}`);

    setText('sal-res-gapok', formatSalaryRupiah(gapok));
    setText('sal-res-idx-formula', `(x ${idxFmt})`);
    setText('sal-res-lembur', formatSalaryRupiah(overtimePay));
    setText('sal-res-other-income', formatSalaryRupiah(otherIncome));
    setText('sal-res-bruto', formatSalaryRupiah(bruto));
    setText('sal-res-deduct', `- ${formatSalaryRupiah(totalDeduct)}`);
    setText('sal-res-net', formatSalaryRupiah(netPay));

    if (persist) {
        try {
            localStorage.setItem(getSalaryCalcStorageKey(_activeSalaryCalcCtx.nrp), JSON.stringify({
                gapok,
                otherIncome,
                jknPct: document.getElementById('sal-calc-jkn-pct')?.value ?? '1',
                jhtPct: document.getElementById('sal-calc-jht-pct')?.value ?? '3',
                taxPct: document.getElementById('sal-calc-tax-pct')?.value ?? '0',
                halo,
                other
            }));
        } catch (_) { /* abaikan */ }
    }
}

window.toggleRosterSalaryCalcAccordion = toggleRosterSalaryCalcAccordion;
window.resetRosterSalaryCalcInputs = resetRosterSalaryCalcInputs;
window.recalcRosterSalaryModal = recalcRosterSalaryModal;
window.formatSalaryInputLive = formatSalaryInputLive;

/* =====================================================================
 * 11B. ROSTER DAILY — 3 FORMAT (LTWT, LIFTING, DRIVER) SINKRON ROSTER ALL
 *      - Format 1 (LTWT): OPT LT & WT, Oilman, Washingman (1 Unit = 1 OPT + 2 Helper)
 *      - Format 2 (Lifting): OPT Crane/Lifting, Lowboy, Rigger (1 Unit = 1 OPT + 2 Helper)
 *      - Format 3 (Driver): Driver (1 Unit = Hanya OPT)
 *      - Isi format bebas diedit (ubah no lambung unit, area, catatan) & disinkron ulang
 *      - Setiap nama otomatis menampilkan No WA di sebelah nama
 * ===================================================================== */

const ROSTER_DAILY_FORMAT_META = {
    ltwt: {
        key: 'ltwt',
        label: 'Settingan LT & WT',
        title: '🌟*UPDATE CREW SUPPORT EQUIPMENT LT & WT*🌟',
        divider: '---------------------🛠️ *LUBE TRUCK & WATER TRUCK* 🛠️---------------------',
        hint: 'OPT LT & WT, Oilman, Washingman • Zona KGU, Support, FMC, Oil Storage & Washpad',
        hasHelpers: true,
        hasSpi: true,
        standbyHeading: 'A.\tSTANDBY',
        standbyMinRows: 4,
        absentMinRows: 2,
        mcuMinRows: 2,
        induksiMinRows: 3,
        noteLines: [
            '_APABILA ADA PERMINTAAN DARI GL LAPANGAN & GRUP, LANGSUNG DI ACTION TANPA HARUS MENUNGGU INSTRUKSI._'
        ]
    },
    lifting: {
        key: 'lifting',
        label: 'Settingan Lifting',
        title: '⛓️🪝_*UPDATE CREW SUPPORT EQUIPMENT LIFTING*_⛓️🪝',
        divider: '---------------------🏗️ *SETTING CREW SE LIFTING *🏗️---------------------',
        hint: 'OPT Crane, Telehandler, Forklift, Rigger & Helper Lowboy',
        hasHelpers: true,
        hasSpi: true,
        standbyHeading: 'A.\tSTANDBY',
        standbyMinRows: 4,
        absentMinRows: 2,
        mcuMinRows: 2,
        induksiMinRows: 3,
        noteLines: [
            '1. ALL OPERATOR LAKUKAN CHECK IN & P2H UNIT DI AWAL SHIFT BATAS MAX JAM 08:00/20.00',
            '2. ALL RIGGER LAKUKAN P2H TOOLS² LIFTING DI AWAL SHIFT & PASTIKAN TOOLS DALAM KONDISI BAIK & AMAN.',
            '3. SETELAH INDUKSI TEMUI GL YG ON SITE UNTUK COACHING PASCA INDUKSI'
        ]
    },
    driver: {
        key: 'driver',
        label: 'Settingan Driver',
        title: '🌟_*UPDATE CREW SUPPORT EQUIPMENT DRIVER TRUCK*_🌟',
        divider: '---------------------🚛 *SETTING UNIT DRIVER TRUCK *🚛---------------------',
        hint: 'Driver Elf • Area Workshop Tyre, Fabrikasi, Track, Wheel, Support & Hauling',
        hasHelpers: false,
        hasSpi: false,
        standbyHeading: 'A.\tDRIVER STANDBY',
        standbyMinRows: 5,
        absentMinRows: 3,
        mcuMinRows: 4,
        induksiMinRows: 4,
        noteLines: [
            '1. ALL DRIVER LAKUKAN CHECK IN & P2H UNIT DI AWAL SHIFT BATAS MAX JAM 08:00/20.00.',
            '2. SETELAH INDUKSI TEMUI GL YG ON SITE UNTUK COACHING PASCA INDUKSI'
        ]
    }
};

const DEFAULT_LTWT_ZONES = [
    {
        key: 'UTARA',
        header: '🟦 *KGU UTARA* 🟦',
        units: [
            { code: 'LT2515', task: '{SCHEDULE + UNSCHEDULE + ALL AREA UTARA + DISP ELANG & GARUDA}', type: 'LT', slots: 2 },
            { code: 'LT2510', task: '{P1 PITSTOP UTARA+SCHEDULE + UNSCHEDULE + ALL AREA UTARA}', type: 'LT', slots: 2 },
            { code: 'LT2525', task: '{SCHEDULE + UNSCHEDULE + ALL AREA UTARA + DISP ELANG & GARUDA}', type: 'LT', slots: 2 },
            { code: 'LT2541', task: '{AIR CLEANER UTARA + PC 3400}', type: 'LT', slots: 2 },
            { code: 'WT2640', task: '{P1 COAL+NONCOAL+ UNSCHEDULE + ALL AREA UTARA}', type: 'WT', slots: 2 },
            { code: 'WT52534', task: '{P1 COAL+NONCOAL+ UNSCHEDULE + ALL AREA UTARA}', type: 'WT', slots: 2 }
        ]
    },
    {
        key: 'TENGAH',
        header: '🟨 *KGU TENGAH* 🟨',
        units: [
            { code: 'LT2514', task: '{SCHEDULE + UNSCHEDULE + ALL AREA TENGAH+DISP RAJAWALI & CENDRAWASIH}', type: 'LT', slots: 2 },
            { code: 'LT2518', task: '{SCHEDULE + UNSCHEDULE + ALL AREA TENGAH+DISP RAJAWALI & CENDRAWASIH}', type: 'LT', slots: 2 },
            { code: 'LT52506', task: '{SCHEDULE + UNSCHEDULE + ALL AREA TENGAH+DISP RAJAWALI & CENDRAWASIH}', type: 'LT', slots: 2 },
            { code: 'WT2645', task: '{P1 COAL+NONCOAL+ UNSCHEDULE + ALL AREA TENGAH}', type: 'WT', slots: 2 },
            { code: 'WT2520', task: '{P1 COAL+NONCOAL+ UNSCHEDULE + ALL AREA TENGAH}', type: 'WT', slots: 2 }
        ]
    },
    {
        key: 'SELATAN',
        header: '🟧 *KGU SELATAN* 🟧',
        units: [
            { code: 'LT2622', task: '{SCHEDULE + UNSCHEDULE + ALL AREA SELATAN+ DISP MERAK & RANGKONG}', type: 'LT', slots: 2 },
            { code: 'LT2535', task: '{SCHEDULE + UNSCHEDULE + ALL AREA SELATAN+ DISP MERAK & RANGKONG}', type: 'LT', slots: 2 },
            { code: 'LT2530', task: '{SCHEDULE + UNSCHEDULE + ALL AREA SELATAN+ DISP MERAK & RANGKONG}', type: 'LT', slots: 2 },
            { code: 'WT2623', task: '{P1 COAL+NONCOAL+ UNSCHEDULE + ALL AREA SELATAN}', type: 'WT', slots: 2 },
            { code: 'WT2636', task: '{P1 COAL+NONCOAL+ UNSCHEDULE + ALL AREA SELATAN}', type: 'WT', slots: 2 },
            { code: 'WT2620.', task: '{WORKSHOP + TANDON AREA MESS + ROM A2}', type: 'WT', slots: 2 }
        ]
    },
    {
        key: 'SUPPORT',
        header: '',
        units: [
            { code: 'LT52605', task: '{WORKSHOP SUPPORT}', type: 'LT', slots: 1 },
            { code: 'LT2536', task: '{SCH + UNSCH+AREA MESS+ WS BARU+ROM+PIT SELTAN}', type: 'LT', slots: 2 },
            { code: 'LT52507', task: '{P1 BUSSER, SCHEDULE + UNSCHEDULE ALL AREA}', type: 'LT', slots: 2 },
            { code: 'LT2540', task: '{WORKSHOP HAULING}', type: 'LT', slots: 1 },
            { code: 'WT2638', task: '{BACKUP HAULING}', type: 'WT', slots: 2 }
        ]
    },
    {
        key: 'FMC',
        header: '*FMC*',
        units: [
            { code: 'LT52604', task: '{BACKUP FMC}', type: 'LT', slots: 1, optFixed: '*OPT FMC*' },
            { code: 'LT2612', task: '{BACKUP FMC}', type: 'LT', slots: 1, optFixed: '*OPT FMC*' },
            { code: 'LT2615', task: '{BACKUP FMC}', type: 'LT', slots: 1, optFixed: '*OPT FMC*' },
            { code: 'WT52654', task: '{BACKUP FMC}', type: 'WT', slots: 1, optFixed: '*OPT FMC*', emptyHelperText: '*NO WASHINGMAN*' }
        ]
    }
];

const DEFAULT_OIL_STORAGE_BAYS = [
    { code: 'W1', area: 'WORKSHOP WHEEL 01 (BAY 1-4)', slots: 4 },
    { code: 'W2', area: 'WORKSHOP WHEEL 02 (BAY 5-8)', slots: 4 },
    { code: 'HL', area: '{WORKSHOP HAULING}', slots: 2 },
    { code: 'PU', area: '{PITSTOP KGU UTARA}', slots: 3 },
    { code: 'HU', area: '{PITSTOP HAULING KGU UTARA}', slots: 2 },
    { code: 'PT', area: '{PITSTOP KGU TENGAH}', slots: 3 },
    { code: 'PR', area: '{PITSTOP TRACK KGU TENGAH}', slots: 2 },
    { code: 'PS', area: '{PITSTOP KGU SELATAN}', slots: 2 },
    { code: 'SP', area: '{WS SUPPORT TEMPORARY}', slots: 2 },
    { code: 'TA', area: '{WS TRACK ASSEMBLING}', slots: 2 }
];

const DEFAULT_WASHPAD_BAYS = [
    { code: 'HS', area: '{WASHPAD HAULING & SUPPORT}', slots: 4 },
    { code: 'PU', area: '{WASHPAD PITSTOP UTARA}', slots: 2 },
    { code: 'PT', area: '{WASHPAD PITSTOP TENGAH}', slots: 2 },
    { code: 'PS', area: '{WASHPAD PITSTOP SELATAN}', slots: 2 },
    { code: 'WB', area: '{WASHPAD WORKSHOP BARU}', slots: 3 },
    { code: 'TF', area: '{WASHPAD TRACK-FMC-HAULING}', slots: 2 }
];

const DEFAULT_LIFTING_GROUPS = [
    {
        header: '*LOWBOY, MOBILE CRANE & CRANE TRUCK*',
        leadingBlank: true,
        units: [
            { code: 'MC7001', desc: '*LIEBHERR*', rigSlots: 2 },
            { code: 'GR501', desc: '*TADANO*', rigSlots: 2 },
            { code: 'LB5801', desc: '*LOWBOY*', rigSlots: 1 },
            { code: 'CT52503', desc: '', rigSlots: 1 },
            { code: 'CT52505', desc: '', rigSlots: 1 },
            { code: 'CT52508', desc: '', rigSlots: 1 },
            { code: 'CT2514', desc: '', rigSlots: 1 },
            { code: 'CT2515', desc: '', rigSlots: 1 }
        ]
    },
    {
        header: '------*TELEHANDLER*------',
        leadingBlank: false,
        units: [
            { code: 'THDH01', desc: '*DIECI BIG (WS WHEEL & SEPUTARAN)*', rigSlots: 0 },
            { code: 'THDS07', desc: '*DIECI SMALL (WORKSHOP TYRE)*', rigSlots: 0 },
            { code: 'THDS08', desc: '*DIECI SMALL (WORKSHOP TYRE)*', rigSlots: 0 },
            { code: 'THDS09', desc: '*DIECI SMALL (ASEMBLING & PS TENGAH & PS UTARA)*', rigSlots: 0 },
            { code: 'THDS11', desc: '*DIECI SMALL (WS TEMPORARY & FLEXSIBLE ALL WS )*', rigSlots: 0 },
            { code: 'THDS10', desc: '*(WS TRACK-FMC)*', rigSlots: 0 }
        ]
    },
    {
        header: '--------*FORKLIFT*--------',
        leadingBlank: false,
        units: [
            { code: 'FL07', desc: '*WHEEL & FLEXSIBLE WS SUPPORT & HAULING*', rigSlots: 0 },
            { code: 'FL09', desc: '*WS TRACK & WS FMC*', rigSlots: 0 },
            { code: 'FL10', desc: '*LOGISTIC, COMEX, FLEXSIBLE WS SUPPORT & HAULING*', rigSlots: 0 },
            { code: 'FL12', desc: '*GUDANG OLI, FAB, FLEXSIBLE WS SUPPORT & HAULING*', rigSlots: 0 }
        ]
    }
];

const DEFAULT_DRIVER_AREAS = [
    { header: '*AREA WORKSHOP TYRE*', units: ['TT05', 'TT18', 'TT19', 'TT20', 'TT21', 'TT23'] },
    { header: '*AREA WORKSHOP FABRIKASI*', units: ['TF13', 'TF17', 'TF18', 'TF23', 'TF24', 'TF25', 'TF26'] },
    { header: '*AREA WORKSHOP TRACK*', units: ['TS03', 'TT14'] },
    { header: '*AREA WORKSHOP WHEEL*', units: ['TT22'] },
    { header: '*AREA WORKSHOP SUPPORT*', units: ['TS07'] },
    { header: '*AREA WORKSHOP HAULING*', units: ['TH02'] }
];

// Normalisasi typo / alias no lambung unit pada Roster ALL agar langsung cocok dengan unit standar Roster Daily
const ROSTER_UNIT_HULL_ALIASES = {
    'LT2506': 'LT52506',
    'LT2507': 'LT52507',
    'WA52534': 'WT52534',
    'WT2654': 'WT52654',
    'CT25508': 'CT52508'
};

const ROSTER_DAILY_MISSING_OPT_TEXT = 'TIDAK ADA OPERATOR';
const DAY_ONLY_LIFTING_UNITS = new Set(['MC7001', 'GR501', 'LB5801', 'LB8501']);

function isDayOnlyLiftingUnit(unitCode) {
    return DAY_ONLY_LIFTING_UNITS.has(normalizeHullKey(unitCode));
}

function getMasterDriverElfUnits() {
    const existing = new Set();
    DEFAULT_DRIVER_AREAS.forEach(area => {
        (area.units || []).forEach(u => existing.add(normalizeHullKey(u)));
    });
    const list = [];
    const seen = new Set();
    if (typeof komisioningState !== 'undefined' && Array.isArray(komisioningState)) {
        komisioningState.forEach(u => {
            const cat = (typeof getUnitCategoryGroup === 'function')
                ? getUnitCategoryGroup(u.no_unit, u.model_tipe, u.kategori_unit)
                : String(u.kategori_unit || '').toLowerCase();
            if (cat !== 'driver_elf') return;
            const code = String(u.no_unit || '').trim().toUpperCase();
            const key = normalizeHullKey(code);
            if (!code || !key || existing.has(key) || seen.has(key)) return;
            seen.add(key);
            list.push(code);
        });
    }
    return list;
}

function formatDriverBlockLines(lines, unitCode, entry) {
    lines.push(`▪️\t*${unitCode}*`);
    lines.push(`DRV :\t${entry?.name || ROSTER_DAILY_MISSING_OPT_TEXT}`);
    lines.push(`NO WA :\t${entry?.phone || ''}`);
    lines.push('');
}

function appendKeteranganSectionBlock(lines, heading, items) {
    if (!Array.isArray(items) || !items.length) return;
    lines.push(heading);
    for (let i = 0; i < items.length; i++) {
        lines.push(`${i + 1}\t${items[i]}`);
    }
    lines.push('');
}

const ROSTER_DAILY_DEFAULTS_LS_KEY = 'pantau_se_roster_daily_defaults_v1';
const ROSTER_DAILY_SAVED_LOGS_LS_KEY = 'pantau_se_roster_daily_saved_v1';
const ROSTER_DAILY_CLOUD_DEFAULT_DATE = '2000-01-01';
const ROSTER_DAILY_CLOUD_DEFAULT_SHIFT = 'DEFAULT';

function loadRosterDailyLocalStorage(key, fallbackVal) {
    try {
        const raw = localStorage.getItem(key);
        if (!raw) return fallbackVal;
        const parsed = JSON.parse(raw);
        return (parsed && typeof parsed === 'object') ? parsed : fallbackVal;
    } catch (_) {
        return fallbackVal;
    }
}

function persistRosterDailyDefaultsLocal() {
    try {
        localStorage.setItem(ROSTER_DAILY_DEFAULTS_LS_KEY, JSON.stringify(rosterDailyState.customDefaults || {}));
    } catch (_) { /* ignore quota */ }
}

function persistRosterDailySavedLogsLocal() {
    try {
        const entries = Object.entries(rosterDailyState.savedLogs || {});
        // Jaga maksimal 120 simpanan harian terbaru di localStorage agar tetap ringan
        entries.sort((a, b) => String(b[1]?.savedAt || '').localeCompare(String(a[1]?.savedAt || '')));
        const trimmed = Object.fromEntries(entries.slice(0, 120));
        rosterDailyState.savedLogs = trimmed;
        localStorage.setItem(ROSTER_DAILY_SAVED_LOGS_LS_KEY, JSON.stringify(trimmed));
    } catch (_) { /* ignore quota */ }
}

const rosterDailyState = {
    activeFormat: 'ltwt', // 'ltwt' | 'lifting' | 'driver'
    templates: { ltwt: '', lifting: '', driver: '' },
    customized: { ltwt: false, lifting: false, driver: false },
    customDefaults: Object.assign({ ltwt: '', lifting: '', driver: '' }, loadRosterDailyLocalStorage(ROSTER_DAILY_DEFAULTS_LS_KEY, {})),
    savedLogs: loadRosterDailyLocalStorage(ROSTER_DAILY_SAVED_LOGS_LS_KEY, {}),
    unsavedDrafts: {},
    viewSource: 'system_default', // 'system_default' | 'custom_default' | 'saved_daily' | 'unsaved'
    cloudLoaded: false,
    cloudLoadingPromise: null,
    searchQuery: '',
    searchMatches: [],
    activeMatchIndex: -1
};

function getRosterDailyActiveContext(formatOverride = null) {
    const fmt = (formatOverride && ROSTER_DAILY_FORMAT_META[formatOverride])
        ? formatOverride
        : (rosterDailyState.activeFormat || 'ltwt');
    const dt = getRosterDailyTargetDate();
    const shiftCode = document.getElementById('roster-daily-shift')?.value || 'DWS';
    const logKey = `${fmt}::${dt.iso}::${shiftCode}`;
    return { fmt, dt, shiftCode, logKey };
}

function getRosterDailyActorName() {
    try {
        if (typeof currentAuthUser !== 'undefined' && currentAuthUser) {
            return String(currentAuthUser.nama || currentAuthUser.nrp || 'User').trim();
        }
    } catch (_) { /* ignore */ }
    return 'Admin';
}

const ROSTER_DAILY_WM_KEY = 'pantau_se_roster_daily_wm_v1';
const ROSTER_DAILY_SYNC_COOLDOWN_MS = 3 * 60 * 1000;
let _rosterDailyLastCloudSyncAt = 0;

function ensureRosterDailyCloudHydrated(forceRefresh = false) {
    if (rosterDailyState.cloudLoadingPromise) {
        return rosterDailyState.cloudLoadingPromise;
    }
    const now = Date.now();
    if (!forceRefresh && rosterDailyState.cloudLoaded) {
        return Promise.resolve();
    }
    if (forceRefresh && rosterDailyState.cloudLoaded && (now - _rosterDailyLastCloudSyncAt) < ROSTER_DAILY_SYNC_COOLDOWN_MS) {
        return Promise.resolve();
    }
    if (typeof supabaseSelect !== 'function' || typeof isSupabaseConfigured !== 'function' || !isSupabaseConfigured()) {
        rosterDailyState.cloudLoaded = true;
        return Promise.resolve();
    }

    let lastWm = '';
    try { lastWm = String(localStorage.getItem(ROSTER_DAILY_WM_KEY) || '').trim(); } catch (_) { lastWm = ''; }
    const hasLocalSaved = Object.keys(rosterDailyState.savedLogs || {}).length > 0
        || Object.keys(rosterDailyState.customDefaults || {}).length > 0
        || Object.keys(rosterDailyState.savedDailyFormats || {}).length > 0;
    const useDelta = Boolean(lastWm && hasLocalSaved);
    const qs = useDelta
        ? `select=tanggal,shift,format_type,content_text,updated_at&updated_at=gt.${encodeURIComponent(lastWm)}&order=updated_at.asc&limit=150`
        : 'select=tanggal,shift,format_type,content_text,updated_at&order=updated_at.desc&limit=150';

    rosterDailyState.cloudLoadingPromise = supabaseSelect(
        'roster_daily_log',
        qs
    ).then(rows => {
        rosterDailyState.cloudLoaded = true;
        _rosterDailyLastCloudSyncAt = Date.now();
        if (!Array.isArray(rows) || rows.length === 0) {
            if (!lastWm) {
                try { localStorage.setItem(ROSTER_DAILY_WM_KEY, new Date().toISOString()); } catch (_) { }
            }
            return;
        }

        let maxWm = lastWm;
        let changed = false;
        rows.forEach(row => {
            const rTs = String(row.updated_at || '');
            if (rTs && rTs > maxWm) maxWm = rTs;
            const fmt = String(row.format_type || '').trim().toLowerCase();
            if (!ROSTER_DAILY_FORMAT_META[fmt]) return;
            const text = String(row.content_text || '');
            if (!text.trim()) return;
            const tgl = String(row.tanggal || '').slice(0, 10);
            const sh = String(row.shift || '').trim().toUpperCase();

            if (tgl === ROSTER_DAILY_CLOUD_DEFAULT_DATE && sh === ROSTER_DAILY_CLOUD_DEFAULT_SHIFT) {
                if (rosterDailyState.customDefaults[fmt] !== text) {
                    rosterDailyState.customDefaults[fmt] = text;
                    changed = true;
                }
            } else if (/^\d{4}-\d{2}-\d{2}$/.test(tgl) && sh) {
                const key = `${fmt}::${tgl}::${sh}`;
                const existingAt = String(rosterDailyState.savedLogs[key]?.savedAt || '');
                const remoteAt = String(row.updated_at || '');
                if (!rosterDailyState.savedLogs[key] || (remoteAt && remoteAt > existingAt)) {
                    rosterDailyState.savedLogs[key] = { text, savedAt: remoteAt || new Date().toISOString() };
                    changed = true;
                }
            }
        });

        if (maxWm) {
            try { localStorage.setItem(ROSTER_DAILY_WM_KEY, maxWm); } catch (_) { }
        }

        if (changed) {
            persistRosterDailyDefaultsLocal();
            persistRosterDailySavedLogsLocal();
            const { logKey } = getRosterDailyActiveContext();
            const hasDraft = Object.prototype.hasOwnProperty.call(rosterDailyState.unsavedDrafts, logKey);
            const section = document.getElementById('roster-view-daily');
            if (!hasDraft && section && !section.classList.contains('hidden')) {
                renderRosterDailyView();
            }
        }
    }).catch(err => {
        console.warn('Hydrate roster_daily_log dilewati:', err?.message || err);
    }).finally(() => {
        rosterDailyState.cloudLoadingPromise = null;
    });

    return rosterDailyState.cloudLoadingPromise;
}

function applyRealtimeRosterDailyLogEvent(op, record) {
    if (!record || typeof record !== 'object') return;
    const cleanOp = String(op || '').toUpperCase();
    const fmt = String(record.format_type || '').trim().toLowerCase();
    if (!ROSTER_DAILY_FORMAT_META[fmt]) return;
    const tgl = String(record.tanggal || '').slice(0, 10);
    const sh = String(record.shift || '').trim().toUpperCase();
    const isDefaultRow = (tgl === ROSTER_DAILY_CLOUD_DEFAULT_DATE && sh === ROSTER_DAILY_CLOUD_DEFAULT_SHIFT);

    let changed = false;
    if (cleanOp === 'DELETE') {
        if (isDefaultRow) {
            if (rosterDailyState.customDefaults[fmt]) {
                rosterDailyState.customDefaults[fmt] = '';
                persistRosterDailyDefaultsLocal();
                changed = true;
            }
        } else if (/^\d{4}-\d{2}-\d{2}$/.test(tgl) && sh) {
            const key = `${fmt}::${tgl}::${sh}`;
            if (rosterDailyState.savedLogs[key]) {
                delete rosterDailyState.savedLogs[key];
                persistRosterDailySavedLogsLocal();
                changed = true;
            }
        }
    } else {
        const text = String(record.content_text || '');
        if (!text.trim()) return;
        if (isDefaultRow) {
            if (rosterDailyState.customDefaults[fmt] !== text) {
                rosterDailyState.customDefaults[fmt] = text;
                persistRosterDailyDefaultsLocal();
                changed = true;
            }
        } else if (/^\d{4}-\d{2}-\d{2}$/.test(tgl) && sh) {
            const key = `${fmt}::${tgl}::${sh}`;
            const remoteAt = String(record.updated_at || new Date().toISOString());
            rosterDailyState.savedLogs[key] = { text, savedAt: remoteAt };
            persistRosterDailySavedLogsLocal();
            changed = true;
        }
    }

    if (changed) {
        const { logKey } = getRosterDailyActiveContext();
        const hasDraft = Object.prototype.hasOwnProperty.call(rosterDailyState.unsavedDrafts, logKey);
        const section = document.getElementById('roster-view-daily');
        if (!hasDraft && section && !section.classList.contains('hidden')) {
            renderRosterDailyView();
        }
    }
}

function getRosterDailyTargetDate() {
    const el = document.getElementById('roster-daily-date');
    let iso = el?.value || getTodayISO();
    if (el && !el.value) el.value = iso;
    const dObj = new Date(iso + 'T00:00:00');
    if (isNaN(dObj.getTime())) {
        const now = new Date();
        const dd = String(now.getDate()).padStart(2, '0');
        return {
            iso: getTodayISO(),
            year: now.getFullYear(),
            monthIdx: now.getMonth(),
            dayNum: now.getDate(),
            ymKey: `${now.getFullYear()}-${now.getMonth()}`,
            formatted: `${DAYS_FULL_ID[now.getDay()]}, ${dd} ${MONTH_NAMES_ID[now.getMonth()]} ${now.getFullYear()}`
        };
    }
    const dd = String(dObj.getDate()).padStart(2, '0');
    return {
        iso,
        year: dObj.getFullYear(),
        monthIdx: dObj.getMonth(),
        dayNum: dObj.getDate(),
        ymKey: `${dObj.getFullYear()}-${dObj.getMonth()}`,
        formatted: `${DAYS_FULL_ID[dObj.getDay()]}, ${dd} ${MONTH_NAMES_ID[dObj.getMonth()]} ${dObj.getFullYear()}`
    };
}

function classifyRosterRoleForDailyFormat(jabatan, formatKey) {
    const j = String(jabatan || '').trim().toLowerCase();
    if (!j) return null;

    if (formatKey === 'ltwt') {
        if (matchesRosterSubMenu(j, 'operator-lt-wt')) return 'operator';
        if (matchesRosterSubMenu(j, 'oilman')) return 'oilman';
        if (matchesRosterSubMenu(j, 'washingman')) return 'washman';
        return null;
    }

    if (formatKey === 'lifting') {
        if (matchesRosterSubMenu(j, 'rigger-lowboy')) return 'helper';
        if (
            matchesRosterSubMenu(j, 'operator-crane') ||
            matchesRosterSubMenu(j, 'operator-telehandler') ||
            matchesRosterSubMenu(j, 'operator-forklift') ||
            (j.includes('lowboy') && !j.includes('helper') && !j.includes('rigger'))
        ) {
            return 'operator';
        }
        return null;
    }

    if (formatKey === 'driver') {
        if (matchesRosterSubMenu(j, 'driver-elf') || j.includes('driver')) return 'operator';
        return null;
    }

    return null;
}

function normalizeHullKey(rawHull) {
    const k = normalizeUnitKey(String(rawHull || '').replace(/[*_.\s]+$/g, '').replace(/^[*_\s]+/g, ''));
    return ROSTER_UNIT_HULL_ALIASES[k] || k;
}

/**
 * Memetakan kolom UNIT + LOKASI dari Roster ALL ke target unit/bay Roster Daily.
 * Mendukung:
 * - Kode khusus (prioritas 1) & override tanggal (prioritas 2)
 * - Alias typo unit (LT2506->LT52506, WA52534->WT52534, CT25508->CT52508)
 * - Unit ganda seperti WSSUPPORT&LT52605 -> ['LT52605', 'SP']
 * - Nama area Oil Storage (WORKSHOPWHEEL+LS01->W1, LS11->W2, WSHAULING->HL, PITSTOPUTARA->PU, dst.)
 * - Nama area Washpad (HAULING&SUPPORT->HS, WHEEL+PITSTOP UTARA->PU, dst.)
 */
function resolveRosterDailyTargetsForRow(row, ymKey, dayNum, roleSlot, formatKey) {
    const assign = getRosterUnitAssignmentForDate(row, ymKey, dayNum);
    if (assign.source === 'code' || assign.source === 'override') {
        if (assign.isSpare || !assign.unit || assign.unit === '-') {
            return { targets: [], isSpare: true, priority: assign.priority, source: assign.source, code: assign.code };
        }
        const norm = normalizeHullKey(assign.unit);
        return { targets: norm ? [norm] : [], isSpare: false, priority: assign.priority, source: assign.source, code: assign.code };
    }

    if (assign.isSpare) {
        return { targets: [], isSpare: true, priority: 4, source: 'spare', code: assign.code };
    }

    const rawUnit = String(row.unit || '').trim();
    const rawLokasi = String(row.lokasi || '').trim();
    const uUpper = rawUnit.toUpperCase();
    const uCompact = uUpper.replace(/[^A-Z0-9&]/g, '');
    const lUpper = rawLokasi.toUpperCase();

    if (!rawUnit || rawUnit === '-') {
        return { targets: [], isSpare: true, priority: 4, source: 'spare', code: assign.code };
    }

    // 1. Oilman di area Oil Storage / kombinasi unit+bay
    const isLineUnit = /^(LT|WT|MC|CT|FL|TH|CR)\s*\d+/i.test(rawUnit);
    if (formatKey === 'ltwt' && roleSlot === 'oilman') {
        if (uCompact === 'WSSUPPORT&LT52605' || (uCompact.includes('WSSUPPORT') && uCompact.includes('LT52605'))) {
            return { targets: ['LT52605', 'SP'], isSpare: false, priority: 3, source: 'batangan', code: assign.code };
        }
        if (uCompact.includes('WORKSHOPWHEEL') || uCompact === 'WSWHEEL') {
            if (!isLineUnit && /\bLS0?1\b|BAY\s*1|WHEEL\s*0?1|\bW1\b/.test(lUpper)) {
                return { targets: ['W1'], isSpare: false, priority: 3, source: 'batangan', code: assign.code };
            }
            if (!isLineUnit && /\bLS11\b|BAY\s*5|WHEEL\s*0?2|\bW2\b/.test(lUpper)) {
                return { targets: ['W2'], isSpare: false, priority: 3, source: 'batangan', code: assign.code };
            }
            return { targets: ['W1'], isSpare: false, priority: 3, source: 'batangan', code: assign.code };
        }
        if (uCompact === 'WSHAULING' || uCompact === 'WORKSHOPHAULING') return { targets: ['HL'], isSpare: false, priority: 3, source: 'batangan', code: assign.code };
        if (uCompact === 'PITSTOPHAULINGUTARA' || /\bLS0?7\b/.test(lUpper)) return { targets: ['HU'], isSpare: false, priority: 3, source: 'batangan', code: assign.code };
        if (uCompact === 'PITSTOPUTARA' || /\bLS0?2\b/.test(lUpper)) return { targets: ['PU'], isSpare: false, priority: 3, source: 'batangan', code: assign.code };
        if (uCompact === 'PITSTOPTENGAHTRACK' || /\bLS0?5\b/.test(lUpper)) return { targets: ['PR'], isSpare: false, priority: 3, source: 'batangan', code: assign.code };
        if (uCompact === 'PITSTOPTENGAH' || /\bLS0?3\b/.test(lUpper)) return { targets: ['PT'], isSpare: false, priority: 3, source: 'batangan', code: assign.code };
        if (uCompact === 'PITSTOPSELATAN' || /\bLS0?9\b/.test(lUpper)) return { targets: ['PS'], isSpare: false, priority: 3, source: 'batangan', code: assign.code };
        if (uCompact === 'WSSUPPORT' || uCompact === 'WSSUPPORTTEMPORARY') return { targets: ['SP'], isSpare: false, priority: 3, source: 'batangan', code: assign.code };
        if (uCompact === 'WSTRACKASSEMBLING' || /\bLS0?4\b/.test(lUpper)) return { targets: ['TA'], isSpare: false, priority: 3, source: 'batangan', code: assign.code };
    }

    // 2. Washingman di area Washpad (kolom UNIT seperti HAULING&SUPPORT / WHEEL + LOKASI)
    if (formatKey === 'ltwt' && roleSlot === 'washman') {
        if (uCompact === 'HAULING&SUPPORT' || uCompact === 'HAULINGSUPPORT' || /HAULING\s*&\s*SUPPORT/.test(lUpper)) {
            return { targets: ['HS'], isSpare: false, priority: 3, source: 'batangan', code: assign.code };
        }
        if (uCompact === 'WHEEL' || uCompact.startsWith('WASHPAD')) {
            if (/PITSTOP\s*UTARA/.test(lUpper)) return { targets: ['PU'], isSpare: false, priority: 3, source: 'batangan', code: assign.code };
            if (/PITSTOP\s*TENGAH/.test(lUpper)) return { targets: ['PT'], isSpare: false, priority: 3, source: 'batangan', code: assign.code };
            if (/PITSTOP\s*SELATAN/.test(lUpper)) return { targets: ['PS'], isSpare: false, priority: 3, source: 'batangan', code: assign.code };
            if (/WORKSHOP\s*BARU|WS\s*BARU/.test(lUpper)) return { targets: ['WB'], isSpare: false, priority: 3, source: 'batangan', code: assign.code };
            if (/TRACK|FMC/.test(lUpper)) return { targets: ['TF'], isSpare: false, priority: 3, source: 'batangan', code: assign.code };
        }
        if (uCompact === 'TRACK' || uCompact === 'TRACKFMCHAULING' || uCompact === 'TF') {
            return { targets: ['TF'], isSpare: false, priority: 3, source: 'batangan', code: assign.code };
        }
    }

    // 3. Unit batangan normal (juga tangani unit ganda dipisah '&' atau '/')
    const parts = rawUnit.includes('&') ? rawUnit.split('&') : [rawUnit];
    const targets = parts
        .map(p => normalizeHullKey(p))
        .filter(k => k && k !== '-');
    if (!targets.length) {
        return { targets: [], isSpare: true, priority: 4, source: 'spare', code: assign.code };
    }
    return { targets, isSpare: false, priority: 3, source: 'batangan', code: assign.code };
}

function collectRosterDailySnapshotForFormat(formatKey) {
    const dt = getRosterDailyTargetDate();
    const shiftCode = document.getElementById('roster-daily-shift')?.value || 'DWS';
    const targetArti = shiftCode === 'NWS' ? 'SHIFT_2' : 'SHIFT_1';
    const isDriverFmt = formatKey === 'driver';

    const crewByUnit = {}; // { [hullKey]: { operators: [], oilmen: [], washmen: [], helpers: [] } }
    const standbyAuto = [];
    const standbyPersonKeys = new Set();
    const mcuAuto = [];
    const induksiAuto = [];

    rosterState.forEach((r, rosterIdx) => {
        if (typeof isRosterRowInMonth === 'function' && !isRosterRowInMonth(r, dt.ymKey)) return;
        const roleSlot = classifyRosterRoleForDailyFormat(r.jabatan, formatKey);
        if (!roleSlot) return;

        const sched = r.scheduleByMonth?.[dt.ymKey] || {};
        const rawCode = String(sched[dt.dayNum] || '').trim().toUpperCase();
        if (!rawCode || rawCode === '-') return;

        const rule = resolveRosterCodeRule(rawCode);
        const arti = rule?.artiSistem || '';
        const mp = findManpowerForRosterRow(r);
        const prefix = getRoleShortPrefix(r.jabatan, formatKey);
        const personName = formatDailyPersonName(r.nama, mp, r.jabatan);
        const personPhone = formatDailyPhone(mp?.kontak || '', isDriverFmt);
        const personLine = formatDailyPersonLine(r.nama, mp, isDriverFmt, r.jabatan);
        const ketLine = isDriverFmt ? personLine : `${prefix}_${personLine}`;
        const personKey = String(r.id ?? `${r.nrp || ''}::${r.nama || ''}::${rosterIdx}`);

        // Rules Keterangan:
        // - B. TIDAK HADIR diisi manual (CUTI, TR, OFF, dll. TIDAK dimasukkan ke B)
        // - C. MCU diisi otomatis dari kode MCU (D / DMC = Shift 1 Siang, N / NMC = Shift 2 Malam)
        // - D. INDUKSI diisi otomatis dari kode INDK / INDUKSI (khusus Shift 1 / DWS; Shift 2 / NWS tidak tampil)
        if (arti === 'INDUKSI' || rawCode.startsWith('INDK') || rawCode.startsWith('INDUKSI')) {
            if (shiftCode !== 'NWS') {
                induksiAuto.push(ketLine);
            }
            return;
        }
        if (arti === 'MCU' || rawCode.startsWith('MCU') || /^[DN]MC(?:U)?(?:\d*)?$/.test(rawCode)) {
            const isNightMcu = rawCode.startsWith('N') || /^MCU[\s_-]*(?:2|N|NWS|MALAM)$/.test(rawCode);
            const mcuShiftCode = isNightMcu ? 'NWS' : 'DWS';
            if (shiftCode === mcuShiftCode) {
                mcuAuto.push(ketLine);
            }
            return;
        }
        if (['LIBUR', 'CUTI', 'TRAINING', 'SAKIT', 'IZIN'].includes(arti)) {
            return;
        }
        if (arti !== targetArti) return;

        const resolved = resolveRosterDailyTargetsForRow(r, dt.ymKey, dt.dayNum, roleSlot, formatKey);
        const activeTargets = (formatKey === 'lifting' && shiftCode === 'NWS')
            ? resolved.targets.filter(t => !isDayOnlyLiftingUnit(t))
            : resolved.targets;

        // Rules Standby: MP SPARE / tanpa unit batangan / batangan day-only di Shift 2 (MC7001, GR501, LB5801/LB8501) -> Standby
        if (resolved.isSpare || !activeTargets.length) {
            if (!standbyPersonKeys.has(personKey)) {
                standbyPersonKeys.add(personKey);
                standbyAuto.push(ketLine);
            }
            return;
        }

        const rawBaseUnit = String(r?.unit || '-').trim() || '-';
        const entryBaseIsSpare = typeof isRosterSpareUnit === 'function'
            ? isRosterSpareUnit(rawBaseUnit)
            : (!rawBaseUnit || rawBaseUnit === '-');

        activeTargets.forEach(uKey => {
            if (!crewByUnit[uKey]) {
                crewByUnit[uKey] = { operators: [], oilmen: [], washmen: [], helpers: [] };
            }
            const entry = {
                row: r,
                mp,
                name: personName,
                phone: personPhone,
                line: personLine,
                ketLine,
                personKey,
                rosterIdx,
                priority: resolved.priority,
                source: resolved.source,
                baseIsSpare: entryBaseIsSpare,
                code: rawCode
            };
            if (roleSlot === 'operator') {
                crewByUnit[uKey].operators.push(entry);
            } else if (roleSlot === 'oilman') {
                crewByUnit[uKey].oilmen.push(entry);
                crewByUnit[uKey].helpers.push(entry);
            } else if (roleSlot === 'washman') {
                crewByUnit[uKey].washmen.push(entry);
                crewByUnit[uKey].helpers.push(entry);
            } else if (roleSlot === 'helper') {
                crewByUnit[uKey].helpers.push(entry);
            }
        });
    });

    // Urutkan tiap slot unit/workshop di SEMUA roster:
    //   Rank 0: Batangan asli unit/workshop tersebut (bukan SPARE) -> SELALU paling atas
    //   Rank 1: Non-spare perbantuan/alih unit (kode khusus/override dari unit lain)
    //   Rank 2: Status SPARE yang mendapat settingan ke unit/workshop -> SELALU di bawah batangan
    // Jika rank sama, urutkan berdasarkan priority lalu urutan baris Roster ALL.
    const getSlotOriginRank = (e) => {
        if (e.baseIsSpare) return 2;
        if (e.source === 'batangan') return 0;
        return 1;
    };
    const sortByPriorityAndRosterOrder = (a, b) =>
        (getSlotOriginRank(a) - getSlotOriginRank(b))
        || (a.priority - b.priority)
        || (a.rosterIdx - b.rosterIdx);

    // Aturan khusus OIL STORAGE (LT/WT):
    // Jika W1 melebihi 3 MP, alokasikan kelebihannya (prioritas dari urutan bawah / SPARE) ke W2
    // walau di roster kodenya W1, dengan prioritas W2 diisi 2–3 MP.
    if (formatKey === 'ltwt' && crewByUnit.W1 && Array.isArray(crewByUnit.W1.oilmen) && crewByUnit.W1.oilmen.length > 3) {
        if (!crewByUnit.W2) {
            crewByUnit.W2 = { operators: [], oilmen: [], washmen: [], helpers: [] };
        }
        crewByUnit.W1.oilmen.sort(sortByPriorityAndRosterOrder);
        crewByUnit.W2.oilmen.sort(sortByPriorityAndRosterOrder);

        while (crewByUnit.W1.oilmen.length > 3 && crewByUnit.W2.oilmen.length < 3) {
            const moved = crewByUnit.W1.oilmen.pop();
            if (!moved) break;
            // Tandai sebagai alokasi dari W1 agar tetap berada di bawah batangan asli W2
            crewByUnit.W2.oilmen.push({ ...moved, source: moved.baseIsSpare ? moved.source : 'code', priority: Math.max(moved.priority, 2) });
        }
        // Jika W1 masih > 4 dan W2 masih punya slot ke-4, pindahkan ke W2 daripada terbuang ke standby
        while (crewByUnit.W1.oilmen.length > 4 && crewByUnit.W2.oilmen.length < 4) {
            const moved = crewByUnit.W1.oilmen.pop();
            if (!moved) break;
            crewByUnit.W2.oilmen.push({ ...moved, source: moved.baseIsSpare ? moved.source : 'code', priority: Math.max(moved.priority, 2) });
        }
    }
    const getDailyRoleSlotQuota = (uKey, roleType) => {
        if (roleType === 'operator') return 1;
        if (typeof getRosterUnitShiftQuota === 'function') {
            if (roleType === 'oilman') return getRosterUnitShiftQuota(uKey, 'oilman');
            if (roleType === 'washman') return getRosterUnitShiftQuota(uKey, 'washingman');
            if (roleType === 'helper' && formatKey === 'lifting') return getRosterUnitShiftQuota(uKey, 'rigger');
        }
        return 2;
    };

    const assignedPersonKeys = new Set();
    const overflowEntries = [];

    const enforceQuotaAndCollectOverflow = (list, quota) => {
        list.sort(sortByPriorityAndRosterOrder);
        const safeQuota = Math.max(0, Number(quota) || 0);
        const kept = list.slice(0, safeQuota);
        const overflow = list.slice(safeQuota);
        kept.forEach(e => assignedPersonKeys.add(e.personKey));
        overflow.forEach(e => overflowEntries.push(e));
        return kept;
    };

    Object.entries(crewByUnit).forEach(([uKey, crew]) => {
        crew.operators = enforceQuotaAndCollectOverflow(crew.operators, getDailyRoleSlotQuota(uKey, 'operator'));
        if (formatKey === 'ltwt') {
            crew.oilmen = enforceQuotaAndCollectOverflow(crew.oilmen, getDailyRoleSlotQuota(uKey, 'oilman'));
            crew.washmen = enforceQuotaAndCollectOverflow(crew.washmen, getDailyRoleSlotQuota(uKey, 'washman'));
            crew.helpers = [...crew.oilmen, ...crew.washmen];
        } else if (formatKey === 'lifting') {
            crew.helpers = enforceQuotaAndCollectOverflow(crew.helpers, getDailyRoleSlotQuota(uKey, 'helper'));
        } else {
            crew.helpers.sort(sortByPriorityAndRosterOrder);
        }
    });

    // Double settingan yang belum diubah: nama di bawahnya otomatis masuk sementara ke A. STANDBY / A. DRIVER STANDBY
    overflowEntries.forEach(e => {
        if (assignedPersonKeys.has(e.personKey)) return;
        if (standbyPersonKeys.has(e.personKey)) return;
        standbyPersonKeys.add(e.personKey);
        standbyAuto.push(e.ketLine);
    });

    const getKetRoleSortRank = (line) => {
        const clean = String(line || '').trim().toUpperCase();
        const prefix = clean.includes('_') ? clean.split('_')[0].trim() : '';
        if (formatKey === 'ltwt') {
            if (prefix === 'OPT' || prefix.startsWith('OPT ')) return 1;
            if (prefix === 'OM') return 2;
            if (prefix === 'WM') return 3;
            return 9;
        }
        if (formatKey === 'lifting') {
            if (prefix === 'OPT' || prefix.startsWith('OPT ')) return 1;
            if (prefix === 'RIG') return 2;
            if (prefix === 'HL') return 3;
            return 9;
        }
        return 1;
    };
    const sortKetLines = (a, b) => {
        const ra = getKetRoleSortRank(a);
        const rb = getKetRoleSortRank(b);
        if (ra !== rb) return ra - rb;
        return String(a || '').localeCompare(String(b || ''), 'id');
    };

    standbyAuto.sort(sortKetLines);
    mcuAuto.sort(sortKetLines);
    induksiAuto.sort(sortKetLines);

    return { dt, shiftCode, crewByUnit, standbyAuto, mcuAuto, induksiAuto };
}

function appendKeteranganAndNoteLines(lines, formatKey, standbyAuto, mcuAuto, induksiAuto) {
    const meta = ROSTER_DAILY_FORMAT_META[formatKey] || ROSTER_DAILY_FORMAT_META.ltwt;
    lines.push('--------------------- 📢 _*KETERANGAN*_ ️📢  --------------------');
    lines.push(meta.standbyHeading || 'A.\tSTANDBY');
    for (let i = 0; i < standbyAuto.length; i++) {
        lines.push(`${i + 1}\t${standbyAuto[i]}`);
    }
    lines.push('');

    lines.push('B.\tTIDAK HADIR');
    lines.push('');

    appendKeteranganSectionBlock(lines, 'C.\t*MCU*', mcuAuto);
    appendKeteranganSectionBlock(lines, 'D.\tINDUKSI', induksiAuto);

    lines.push('*NOTE:*');
    (meta.noteLines || []).forEach(n => lines.push(n));
}

function buildDefaultRosterDailyTemplate(formatKey) {
    const meta = ROSTER_DAILY_FORMAT_META[formatKey] || ROSTER_DAILY_FORMAT_META.ltwt;
    const { dt, shiftCode, crewByUnit, standbyAuto, mcuAuto, induksiAuto } = collectRosterDailySnapshotForFormat(formatKey);
    const spi = typeof getKodeSpiForDate === 'function' ? getKodeSpiForDate(dt.iso) : getKodeSpiForMonth(dt.year, dt.monthIdx);

    const lines = [];
    lines.push(meta.title);
    lines.push('');
    lines.push(`🗓️\tDATE:\t${dt.formatted}`);
    lines.push(`⏰\tSHIFT:\t${shiftCode}`);
    lines.push('');
    if (meta.hasSpi) {
        const pVal = spi.kodePengawas && spi.kodePengawas !== '-' ? `*${spi.kodePengawas}*` : '';
        const oVal = spi.kodeOperator && spi.kodeOperator !== '-' ? `*${spi.kodeOperator}*` : '';
        lines.push('*KODE SPI*');
        lines.push(`*PENGAWAS :*\t\t${pVal}`);
        lines.push(`*OPERATOR :*\t\t${oVal}`);
        lines.push('');
    }
    lines.push(meta.divider);

    if (formatKey === 'ltwt') {
        const knownKeys = new Set([
            ...DEFAULT_OIL_STORAGE_BAYS.map(b => normalizeHullKey(b.code)),
            ...DEFAULT_WASHPAD_BAYS.map(b => normalizeHullKey(b.code))
        ]);

        DEFAULT_LTWT_ZONES.forEach((zone, zIdx) => {
            if (zIdx > 0) lines.push('-------------------------------------------------------------------------------');
            if (zone.header) lines.push(zone.header);
            zone.units.forEach(u => {
                const uKey = normalizeHullKey(u.code);
                knownKeys.add(uKey);
                const crew = crewByUnit[uKey] || { operators: [], oilmen: [], washmen: [], helpers: [] };
                const isWt = u.type === 'WT';
                lines.push(`▪️\t*${u.code}*\t${u.task}`);
                const optText = u.optFixed ? u.optFixed : (crew.operators[0]?.line || ROSTER_DAILY_MISSING_OPT_TEXT);
                lines.push(`OPT:\t${optText}`);
                const helperList = isWt ? crew.washmen : crew.oilmen;
                const tag = isWt ? 'WM' : 'OM';
                const slotCount = Math.max(u.slots || 1, helperList.length);
                for (let s = 0; s < slotCount; s++) {
                    let val = helperList[s]?.line || '';
                    if (!val && s === 0 && u.emptyHelperText) val = u.emptyHelperText;
                    lines.push(`${tag}${s + 1}:\t${val}`);
                }
                lines.push('');
            });
        });

        // Tambahkan unit LT/WT lain yang aktif di Roster ALL di luar daftar standar agar tidak hilang
        const extraKeys = Object.keys(crewByUnit).filter(k => !knownKeys.has(k)).sort();
        if (extraKeys.length) {
            lines.push('-------------------------------------------------------------------------------');
            lines.push('*UNIT TAMBAHAN*');
            extraKeys.forEach(uKey => {
                const crew = crewByUnit[uKey];
                const isWt = /^WT/i.test(uKey);
                const tag = isWt ? 'WM' : 'OM';
                const helperList = isWt ? crew.washmen : crew.oilmen;
                lines.push(`▪️\t*${uKey}*\t{SUPPORT ALL AREA}`);
                lines.push(`OPT:\t${crew.operators[0]?.line || ROSTER_DAILY_MISSING_OPT_TEXT}`);
                const slots = Math.max(2, helperList.length);
                for (let s = 0; s < slots; s++) {
                    lines.push(`${tag}${s + 1}:\t${helperList[s]?.line || ''}`);
                }
                lines.push('');
            });
        }

        lines.push('----------------------🛢️ *OIL STORAGE* 🛢️---------------------');
        lines.push('');
        DEFAULT_OIL_STORAGE_BAYS.forEach(bay => {
            const bayCrew = crewByUnit[normalizeHullKey(bay.code)]?.oilmen || [];
            lines.push(`▪️\t*${bay.code}*\t${bay.area}`);
            const slots = Math.max(bay.slots, bayCrew.length);
            for (let i = 0; i < slots; i++) {
                lines.push(`OM${i + 1}:\t${bayCrew[i]?.line || ''}`);
            }
            lines.push('');
        });

        lines.push('');
        lines.push('----------------------🛢️ *WASHPAD* 🛢️---------------------');
        lines.push('');
        DEFAULT_WASHPAD_BAYS.forEach(bay => {
            const bayCrew = crewByUnit[normalizeHullKey(bay.code)]?.washmen || [];
            lines.push(`▪️\t*${bay.code}*\t${bay.area}`);
            const slots = Math.max(bay.slots, bayCrew.length);
            for (let i = 0; i < slots; i++) {
                lines.push(`WM${i + 1}:\t${bayCrew[i]?.line || ''}`);
            }
            lines.push('');
        });
    } else if (formatKey === 'lifting') {
        const knownKeys = new Set();
        const isNwsShift = shiftCode === 'NWS';
        DEFAULT_LIFTING_GROUPS.forEach(grp => {
            const visibleUnits = grp.units.filter(u => !(isNwsShift && isDayOnlyLiftingUnit(u.code)));
            if (!visibleUnits.length) return;
            lines.push(grp.header);
            if (grp.leadingBlank) lines.push('');
            visibleUnits.forEach(u => {
                const uKey = normalizeHullKey(u.code);
                knownKeys.add(uKey);
                const crew = crewByUnit[uKey] || { operators: [], helpers: [] };
                lines.push(u.desc ? `▪️\t*${u.code}*\t${u.desc}` : `▪️\t*${u.code}*`);
                lines.push(`OPT:\t${crew.operators[0]?.line || ROSTER_DAILY_MISSING_OPT_TEXT}`);
                if (u.rigSlots > 0) {
                    const slots = Math.max(u.rigSlots, crew.helpers.length);
                    for (let rIdx = 0; rIdx < slots; rIdx++) {
                        lines.push(`RIG${rIdx + 1}:\t${crew.helpers[rIdx]?.line || ''}`);
                    }
                }
                lines.push('');
            });
        });

        const extraKeys = Object.keys(crewByUnit)
            .filter(k => !knownKeys.has(k) && !(isNwsShift && isDayOnlyLiftingUnit(k)))
            .sort();
        if (extraKeys.length) {
            lines.push('------*UNIT TAMBAHAN*------');
            extraKeys.forEach(uKey => {
                const crew = crewByUnit[uKey];
                lines.push(`▪️\t*${uKey}*`);
                lines.push(`OPT:\t${crew.operators[0]?.line || ROSTER_DAILY_MISSING_OPT_TEXT}`);
                crew.helpers.forEach((h, rIdx) => lines.push(`RIG${rIdx + 1}:\t${h.line}`));
                lines.push('');
            });
        }
    } else if (formatKey === 'driver') {
        lines.push('');
        const knownKeys = new Set();
        DEFAULT_DRIVER_AREAS.forEach(area => {
            lines.push(area.header);
            area.units.forEach(code => {
                const uKey = normalizeHullKey(code);
                knownKeys.add(uKey);
                const entry = crewByUnit[uKey]?.operators?.[0] || null;
                formatDriverBlockLines(lines, code, entry);
            });
        });

        const driverElfUnits = getMasterDriverElfUnits();
        if (driverElfUnits.length) {
            lines.push('*DRIVER ELF*');
            driverElfUnits.forEach(code => {
                const uKey = normalizeHullKey(code);
                knownKeys.add(uKey);
                const entry = crewByUnit[uKey]?.operators?.[0] || null;
                formatDriverBlockLines(lines, code, entry);
            });
        }

        const extraKeys = Object.keys(crewByUnit).filter(k => !knownKeys.has(k)).sort();
        if (extraKeys.length) {
            lines.push('*AREA LAINNYA*');
            extraKeys.forEach(uKey => {
                const entry = crewByUnit[uKey]?.operators?.[0] || null;
                formatDriverBlockLines(lines, uKey, entry);
            });
        }
    }

    appendKeteranganAndNoteLines(lines, formatKey, standbyAuto, mcuAuto, induksiAuto);
    return lines.join('\n');
}

/**
 * Menyinkronkan teks format yang sudah diedit user dengan Roster ALL, Data Manpower (No WA),
 * dan Master Kode SPI berdasarkan NO LAMBUNG UNIT yang tertulis pada format.
 * - Mendukung bold WhatsApp (*LT2515*), RIG1/RIG2, DRV:/NO WA:, *OPT FMC*, & B. TIDAK HADIR manual.
 */
function syncTemplateTextWithRoster(templateText, formatKey) {
    const meta = ROSTER_DAILY_FORMAT_META[formatKey] || ROSTER_DAILY_FORMAT_META.ltwt;
    const { dt, shiftCode, crewByUnit, standbyAuto, mcuAuto, induksiAuto } = collectRosterDailySnapshotForFormat(formatKey);
    const spi = typeof getKodeSpiForDate === 'function' ? getKodeSpiForDate(dt.iso) : getKodeSpiForMonth(dt.year, dt.monthIdx);
    const isNwsLifting = formatKey === 'lifting' && shiftCode === 'NWS';

    const rawLines = String(templateText || '').replace(/\r\n/g, '\n').split('\n');
    const out = [];

    let section = 'units'; // 'units' | 'oil' | 'wash' | 'keterangan' | 'note'
    let currentUnitKey = null;
    let optCounter = 0;
    let helperCounter = 0;
    let lastDriverEntry = null;
    let emittedMcu = false;
    let emittedInduksi = false;
    let mcuHeading = 'C.\t*MCU*';
    let induksiHeading = 'D.\tINDUKSI';
    let hasDriverElfHeader = false;
    let flushedDriverElf = false;
    const seenDriverUnitKeys = new Set();

    const flushPendingDriverElfUnits = () => {
        if (flushedDriverElf || formatKey !== 'driver') return;
        flushedDriverElf = true;
        const missingElf = getMasterDriverElfUnits().filter(c => !seenDriverUnitKeys.has(normalizeHullKey(c)));
        if (!missingElf.length) return;
        if (!hasDriverElfHeader) {
            out.push('*DRIVER ELF*');
            hasDriverElfHeader = true;
        }
        missingElf.forEach(code => {
            const uKey = normalizeHullKey(code);
            seenDriverUnitKeys.add(uKey);
            formatDriverBlockLines(out, code, crewByUnit[uKey]?.operators?.[0] || null);
        });
    };

    const flushPendingKetSections = () => {
        const hasPendingMcu = !emittedMcu && mcuAuto.length > 0;
        const hasPendingInduksi = !emittedInduksi && induksiAuto.length > 0;
        if (!hasPendingMcu && !hasPendingInduksi) return;
        while (out.length > 0 && !out[out.length - 1].trim()) {
            out.pop();
        }
        if (out.length > 0) {
            out.push('');
        }
        if (hasPendingMcu) {
            appendKeteranganSectionBlock(out, mcuHeading, mcuAuto);
            emittedMcu = true;
        }
        if (hasPendingInduksi) {
            appendKeteranganSectionBlock(out, induksiHeading, induksiAuto);
            emittedInduksi = true;
        }
    };

    for (let i = 0; i < rawLines.length; i++) {
        const line = rawLines[i];

        // Update Tanggal, Shift, & Kode SPI
        if (/DATE\s*:/i.test(line)) {
            out.push(`🗓️\tDATE:\t${dt.formatted}`);
            continue;
        }
        if (/SHIFT\s*:/i.test(line)) {
            out.push(`⏰\tSHIFT:\t${shiftCode}`);
            continue;
        }
        if (/^\s*\*?PENGAWAS\s*:\*?/i.test(line)) {
            const pVal = spi.kodePengawas && spi.kodePengawas !== '-' ? `*${spi.kodePengawas}*` : '';
            out.push(`*PENGAWAS :*\t\t${pVal}`);
            continue;
        }
        if (/^\s*\*?OPERATOR\s*:\*?/i.test(line)) {
            const oVal = spi.kodeOperator && spi.kodeOperator !== '-' ? `*${spi.kodeOperator}*` : '';
            out.push(`*OPERATOR :*\t\t${oVal}`);
            continue;
        }

        // Deteksi perpindahan seksi
        if (/OIL\s+STORAGE/i.test(line) && /---/.test(line)) {
            section = 'oil';
            currentUnitKey = null;
            out.push(line);
            continue;
        }
        if (/WASHPAD/i.test(line) && /---/.test(line)) {
            section = 'wash';
            currentUnitKey = null;
            out.push(line);
            continue;
        }
        if (/KETERANGAN/i.test(line) && /---/.test(line)) {
            flushPendingDriverElfUnits();
            section = 'keterangan';
            currentUnitKey = null;
            out.push(line);
            continue;
        }
        if (/^\s*\*?NOTE\s*:\*?/i.test(line)) {
            flushPendingDriverElfUnits();
            flushPendingKetSections();
            section = 'note';
            currentUnitKey = null;
            out.push(line);
            continue;
        }

        // Seksi KETERANGAN:
        // - A. STANDBY / DRIVER STANDBY -> otomatis sejumlah karyawan STB
        // - B. TIDAK HADIR -> pertahankan bila diisi manual oleh user
        // - C. *MCU* -> hanya tampil bila ada karyawan MCU pada tanggal tsb
        // - D. INDUKSI -> hanya tampil pada Shift 1 (DWS) bila ada karyawan INDUKSI pada tanggal tsb; Shift 2 (NWS) tidak ditampilkan
        if (section === 'keterangan') {
            if (/^\s*B\.\s*TIDAK\s+HADIR/i.test(line)) {
                out.push(line);
                while (i + 1 < rawLines.length && /^\s*\d+\s*$/.test(rawLines[i + 1])) {
                    i++;
                }
                continue;
            }
            if (/^\s*A\.\s*(?:DRIVER\s+)?STANDBY/i.test(line)) {
                out.push(line);
                while (i + 1 < rawLines.length && /^\s*\d+\s*(?:\t.*|\s+.*)?$/.test(rawLines[i + 1])) {
                    i++;
                }
                for (let k = 0; k < standbyAuto.length; k++) {
                    out.push(`${k + 1}\t${standbyAuto[k]}`);
                }
                continue;
            }
            if (/^\s*(?:[CD]\.)?\s*\*?_?MCU\*?_?/i.test(line)) {
                mcuHeading = line.replace(/^\s*D\./i, 'C.');
                while (i + 1 < rawLines.length && /^\s*\d+\s*(?:\t.*|\s+.*)?$/.test(rawLines[i + 1])) {
                    i++;
                }
                if (i + 1 < rawLines.length && !rawLines[i + 1].trim()) {
                    i++;
                }
                continue;
            }
            if (/^\s*(?:[CD]\.)?\s*\*?_?INDUKSI\*?_?/i.test(line)) {
                induksiHeading = line.replace(/^\s*C\./i, 'D.');
                while (i + 1 < rawLines.length && /^\s*\d+\s*(?:\t.*|\s+.*)?$/.test(rawLines[i + 1])) {
                    i++;
                }
                if (i + 1 < rawLines.length && !rawLines[i + 1].trim()) {
                    i++;
                }
                continue;
            }

            out.push(line);
            continue;
        }

        if (section === 'note') {
            out.push(line);
            continue;
        }

        if (formatKey === 'driver' && /^\s*\*?DRIVER\s+ELF\*?/i.test(line)) {
            hasDriverElfHeader = true;
        }

        // Deteksi baris NO LAMBUNG UNIT / BAY (mendukung bold WhatsApp: "▪️\t*LT2515*\t{...}" atau "▪️\tLT2515")
        const unitMatch = line.match(/^\s*(?:▪️|▪|•|-\s+)\s*[*_]*([A-Za-z0-9][A-Za-z0-9._-]*)[*_]*/);
        if (unitMatch) {
            const normUnit = normalizeHullKey(unitMatch[1]);
            // Di Shift 2 Settingan Lifting, hilangkan unit day-only (MC7001, GR501, LB5801/LB8501)
            if (isNwsLifting && section === 'units' && isDayOnlyLiftingUnit(normUnit)) {
                while (i + 1 < rawLines.length) {
                    const nxt = rawLines[i + 1];
                    if (!nxt.trim()) {
                        i++;
                        break;
                    }
                    if (/^-{5,}/.test(nxt.trim())
                        || /^\s*(?:▪️|▪|•|-\s+)/.test(nxt)
                        || (/OIL\s+STORAGE|WASHPAD|KETERANGAN/i.test(nxt) && /---/.test(nxt))
                        || /^\s*\*?NOTE\s*:\*?/i.test(nxt)
                        || /^\s*---/.test(nxt)) {
                        break;
                    }
                    i++;
                }
                currentUnitKey = null;
                continue;
            }
            currentUnitKey = normUnit;
            seenDriverUnitKeys.add(normUnit);
            optCounter = 0;
            helperCounter = 0;
            lastDriverEntry = null;
            out.push(line);
            continue;
        }

        // Reset unit saat baris pemisah zona
        if (/^-{5,}/.test(line.trim())) {
            currentUnitKey = null;
            lastDriverEntry = null;
            out.push(line);
            continue;
        }

        // Isi baris DRV : + NO WA : untuk format Driver Elf
        const drvMatch = line.match(/^(\s*DRV\s*:)(.*)$/i);
        if (drvMatch && currentUnitKey && section === 'units') {
            const crew = crewByUnit[currentUnitKey] || { operators: [] };
            const entry = crew.operators[optCounter] || null;
            optCounter++;
            lastDriverEntry = entry;
            out.push(`${drvMatch[1]}\t${entry?.name || ROSTER_DAILY_MISSING_OPT_TEXT}`);
            continue;
        }
        const waMatch = line.match(/^(\s*NO\s*WA\s*:)(.*)$/i);
        if (waMatch && currentUnitKey && section === 'units') {
            out.push(`${waMatch[1]}\t${lastDriverEntry?.phone || ''}`);
            continue;
        }

        // Isi baris OPT: berdasarkan NO LAMBUNG UNIT dari Roster ALL (pertahankan *OPT FMC* hanya bila unit tidak punya OPT sendiri)
        const optMatch = line.match(/^(\s*OPT\s*:)(.*)$/i);
        if (optMatch && currentUnitKey && section === 'units') {
            const crew = crewByUnit[currentUnitKey] || { operators: [] };
            const entry = crew.operators[optCounter];
            optCounter++;
            if (!entry && /OPT\s+FMC/i.test(optMatch[2] || '')) {
                out.push(line);
                continue;
            }
            out.push(`${optMatch[1]}\t${entry?.line || ROSTER_DAILY_MISSING_OPT_TEXT}`);
            continue;
        }

        // Isi baris Helper (OM1..4, WM1..4, RIG1..2, RGR1..2, HLP1..2)
        const helperMatch = line.match(/^(\s*(OM|WM|RIG|RGR|HLP|HELPER)(\d*)\s*:)(.*)$/i);
        if (helperMatch && currentUnitKey) {
            const prefix = helperMatch[1];
            const roleTag = helperMatch[2].toUpperCase();
            const slotNum = parseInt(helperMatch[3], 10);
            const slotIdx = !isNaN(slotNum) && slotNum >= 1 ? (slotNum - 1) : helperCounter;
            helperCounter++;

            const crew = crewByUnit[currentUnitKey] || { oilmen: [], washmen: [], helpers: [] };
            if (section === 'units') {
                if (formatKey === 'driver') {
                    out.push(line);
                } else if (formatKey === 'ltwt') {
                    let effectiveTag = roleTag;
                    let effectivePrefix = prefix;
                    if ((roleTag === 'OM' || roleTag === 'WM') && /^WT/i.test(currentUnitKey)) {
                        effectiveTag = 'WM';
                        effectivePrefix = prefix.replace(/OM/i, 'WM');
                    } else if ((roleTag === 'OM' || roleTag === 'WM') && /^LT/i.test(currentUnitKey)) {
                        effectiveTag = 'OM';
                        effectivePrefix = prefix.replace(/WM/i, 'OM');
                    }
                    let entry = null;
                    if (effectiveTag === 'OM') entry = crew.oilmen[slotIdx] || null;
                    else if (effectiveTag === 'WM') entry = crew.washmen[slotIdx] || null;
                    else entry = crew.helpers[slotIdx] || null;
                    if (!entry && /NO\s+WASHINGMAN|NO\s+OILMAN/i.test(helperMatch[4] || '')) {
                        out.push(line);
                    } else {
                        out.push(`${effectivePrefix}\t${entry?.line || ''}`);
                    }
                } else {
                    const entry = crew.helpers[slotIdx] || null;
                    out.push(`${prefix}\t${entry?.line || ''}`);
                }
                continue;
            } else if (section === 'oil' || section === 'wash') {
                const list = section === 'oil' ? (crew.oilmen || []) : (crew.washmen || []);
                const entry = list[slotIdx] || null;
                out.push(`${prefix}\t${entry?.line || ''}`);
                continue;
            }
        }

        out.push(line);
    }

    flushPendingDriverElfUnits();
    flushPendingKetSections();
    return out.join('\n');
}

const rosterDailyBaselineTextByKey = {};
const rosterDailyBaselineSourceByKey = {};

function syncRosterDailySaveButtonsVisibility() {
    const isViewOnly = typeof isManpowerViewOnlyUser === 'function' && isManpowerViewOnlyUser();
    const { logKey } = getRosterDailyActiveContext();
    const textarea = document.getElementById('roster-daily-preview');
    const baseline = rosterDailyBaselineTextByKey[logKey];
    const hasUnsaved = Boolean(
        !isViewOnly &&
        textarea &&
        (
            rosterDailyState.viewSource === 'unsaved' ||
            Object.prototype.hasOwnProperty.call(rosterDailyState.unsavedDrafts, logKey) ||
            (baseline !== undefined && textarea.value !== baseline)
        )
    );

    const saveBtns = [
        document.getElementById('btn-roster-daily-save-default'),
        document.getElementById('btn-roster-daily-save-daily')
    ];
    saveBtns.forEach(btn => {
        if (!btn) return;
        btn.classList.toggle('hidden', !hasUnsaved);
        btn.classList.toggle('inline-flex', hasUnsaved);
    });

    if (typeof syncMobileActionGroupVisibility === 'function') {
        syncMobileActionGroupVisibility();
    }
}

function updateRosterDailyUiMeta(sourceMode = null) {
    const { fmt, dt, shiftCode } = getRosterDailyActiveContext();
    const meta = ROSTER_DAILY_FORMAT_META[fmt] || ROSTER_DAILY_FORMAT_META.ltwt;

    // Dukung kompatibilitas boolean lama (true -> 'unsaved', false -> gunakan rosterDailyState.viewSource)
    let resolvedMode = rosterDailyState.viewSource || 'system_default';
    if (typeof sourceMode === 'string' && sourceMode) {
        resolvedMode = sourceMode;
        rosterDailyState.viewSource = sourceMode;
    } else if (sourceMode === true) {
        resolvedMode = 'unsaved';
        rosterDailyState.viewSource = 'unsaved';
    }

    // Perbarui tab aktif 3 format (pertahankan status hidden/visible berdasarkan role)
    const teamInfo = (typeof getManpowerTeamInfo === 'function') ? getManpowerTeamInfo() : null;
    const isScopedDaily = Boolean(teamInfo?.isManpower && Array.isArray(teamInfo.allowedDailyFormats));
    document.querySelectorAll('.roster-daily-format-btn').forEach(btn => {
        const btnKey = btn.getAttribute('data-daily-format');
        const visible = !isScopedDaily || teamInfo.allowedDailyFormats.includes(btnKey);
        const isAct = btnKey === fmt;
        btn.className = `${visible ? 'inline-flex' : 'hidden'} roster-daily-format-btn px-3 py-1.5 rounded-lg text-xs ${isAct ? 'font-semibold bg-white text-teal-600 shadow-sm' : 'font-medium text-gray-600 hover:text-gray-800'} transition-all items-center justify-center`;
    });

    const hintEl = document.getElementById('roster-daily-format-hint');
    if (hintEl) hintEl.textContent = meta.hint;

    const textarea = document.getElementById('roster-daily-preview');
    const metaEl = document.getElementById('roster-daily-preview-meta');
    if (metaEl && textarea) {
        const lineCount = textarea.value.split('\n').length;
        metaEl.textContent = `${meta.label} • ${dt.formatted} • Shift ${shiftCode} • ${lineCount} baris`;
    }

    const badgeEl = document.getElementById('roster-daily-sync-badge');
    if (badgeEl) {
        if (resolvedMode === 'unsaved') {
            badgeEl.className = 'px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[9px] font-bold';
            badgeEl.textContent = 'Diedit (Belum Disimpan)';
        } else if (resolvedMode === 'saved_daily') {
            badgeEl.className = 'px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 text-[9px] font-bold';
            badgeEl.textContent = 'Tersimpan (Khusus Tgl Ini)';
        } else if (resolvedMode === 'custom_default') {
            badgeEl.className = 'px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 text-[9px] font-bold';
            badgeEl.textContent = 'Default Tersimpan • Sinkron';
        } else {
            badgeEl.className = 'px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[9px] font-bold';
            badgeEl.textContent = 'Sinkron Roster ALL';
        }
    }

    syncRosterDailySaveButtonsVisibility();
}

let rosterDailyBackdropObserver = null;

function syncRosterDailyBackdropGeometry() {
    const textarea = document.getElementById('roster-daily-preview');
    const backdrop = document.getElementById('roster-daily-backdrop');
    if (!textarea || !backdrop) return;
    const cs = window.getComputedStyle(textarea);
    backdrop.style.width = `${textarea.clientWidth}px`;
    backdrop.style.height = `${textarea.clientHeight}px`;
    backdrop.style.paddingTop = cs.paddingTop;
    backdrop.style.paddingRight = cs.paddingRight;
    backdrop.style.paddingBottom = cs.paddingBottom;
    backdrop.style.paddingLeft = cs.paddingLeft;
    backdrop.style.fontFamily = cs.fontFamily;
    backdrop.style.fontSize = cs.fontSize;
    backdrop.style.lineHeight = cs.lineHeight;
}

function syncRosterDailyBackdropScroll() {
    const textarea = document.getElementById('roster-daily-preview');
    const backdrop = document.getElementById('roster-daily-backdrop');
    if (!textarea || !backdrop) return;
    const inner = backdrop.firstElementChild;
    if (inner) {
        inner.style.transform = `translate3d(${-textarea.scrollLeft}px, ${-textarea.scrollTop}px, 0)`;
    }
}

function renderRosterDailyHighlightBackdrop() {
    const textarea = document.getElementById('roster-daily-preview');
    const backdrop = document.getElementById('roster-daily-backdrop');
    if (!textarea || !backdrop) return;

    syncRosterDailyBackdropGeometry();
    const lines = String(textarea.value || '').replace(/\r\n/g, '\n').split('\n');
    const htmlLines = lines.map(line => {
        const safe = line ? escapeHtml(line) : ' ';
        const highlighted = safe.replace(/(TIDAK\s+ADA\s+OPERATOR)/gi, '<span class="roster-daily-bd-missing-text">$1</span>');
        return `<div class="roster-daily-bd-line">${highlighted}</div>`;
    }).join('');

    backdrop.innerHTML = `<div class="roster-daily-backdrop-inner">${htmlLines}</div>`;
    syncRosterDailyBackdropScroll();

    if (!rosterDailyBackdropObserver && typeof ResizeObserver === 'function') {
        rosterDailyBackdropObserver = new ResizeObserver(() => {
            syncRosterDailyBackdropGeometry();
            syncRosterDailyBackdropScroll();
        });
        rosterDailyBackdropObserver.observe(textarea);
    }
}

let rosterDailyLiveUnitSyncTimer = null;
let rosterDailyPendingUnitSync = null; // { fmt, lineIndices: Set<number> }
const rosterDailyLastUnitHeaders = { ltwt: null, lifting: null, driver: null };

function extractRosterDailyUnitHeaders(text) {
    const rawLines = String(text || '').replace(/\r\n/g, '\n').split('\n');
    const byLine = new Map();
    const list = [];
    let section = 'units';
    for (let i = 0; i < rawLines.length; i++) {
        const line = rawLines[i];
        if (/OIL\s+STORAGE/i.test(line) && /---/.test(line)) { section = 'oil'; continue; }
        if (/WASHPAD/i.test(line) && /---/.test(line)) { section = 'wash'; continue; }
        if (/KETERANGAN/i.test(line) && /---/.test(line)) { section = 'keterangan'; continue; }
        if (/^\s*\*?NOTE\s*:\*?/i.test(line)) { section = 'note'; continue; }
        if (section === 'keterangan' || section === 'note') continue;

        const unitMatch = line.match(/^\s*(?:▪️|▪|•|-\s+)\s*[*_]*([A-Za-z0-9][A-Za-z0-9._-]*)[*_]*/);
        if (unitMatch) {
            const entry = {
                lineIdx: i,
                section,
                rawUnit: unitMatch[1],
                unitKey: normalizeHullKey(unitMatch[1])
            };
            byLine.set(i, entry);
            list.push(entry);
        }
    }
    return { byLine, list };
}

function getTextareaLineColFromOffset(text, offset) {
    const safeOff = Math.max(0, Math.min(Number(offset) || 0, text.length));
    const before = text.slice(0, safeOff);
    const parts = before.split('\n');
    return {
        lineIdx: parts.length - 1,
        col: parts[parts.length - 1].length
    };
}

function getTextareaOffsetFromLineCol(lines, lineIdx, col) {
    const safeLine = Math.max(0, Math.min(lineIdx, Math.max(0, lines.length - 1)));
    let offset = 0;
    for (let i = 0; i < safeLine; i++) {
        offset += lines[i].length + 1;
    }
    const safeCol = Math.max(0, Math.min(col, (lines[safeLine] || '').length));
    return offset + safeCol;
}

/**
 * Memperbarui baris personil (OPT / DRV / NO WA / OM / WM / RIG) HANYA pada blok unit
 * yang nama unitnya baru diubah user di textarea Roster Daily, tanpa mengganggu editan manual lain.
 */
function syncSpecificUnitBlocksInText(templateText, formatKey, targetLineIndices) {
    if (!targetLineIndices || !targetLineIndices.size) return templateText;
    const { crewByUnit } = collectRosterDailySnapshotForFormat(formatKey);
    const rawLines = String(templateText || '').replace(/\r\n/g, '\n').split('\n');
    const out = [...rawLines];

    let section = 'units';
    let activeUnitKey = null;
    let activeSection = 'units';
    let optCounter = 0;
    let helperCounter = 0;
    let lastDriverEntry = null;

    for (let i = 0; i < rawLines.length; i++) {
        const line = rawLines[i];

        if (/OIL\s+STORAGE/i.test(line) && /---/.test(line)) { section = 'oil'; activeUnitKey = null; continue; }
        if (/WASHPAD/i.test(line) && /---/.test(line)) { section = 'wash'; activeUnitKey = null; continue; }
        if (/KETERANGAN/i.test(line) && /---/.test(line)) { section = 'keterangan'; activeUnitKey = null; continue; }
        if (/^\s*\*?NOTE\s*:\*?/i.test(line)) { section = 'note'; activeUnitKey = null; continue; }
        if (section === 'keterangan' || section === 'note') { activeUnitKey = null; continue; }

        const unitMatch = line.match(/^\s*(?:▪️|▪|•|-\s+)\s*[*_]*([A-Za-z0-9][A-Za-z0-9._-]*)[*_]*/);
        if (unitMatch) {
            if (targetLineIndices.has(i)) {
                activeUnitKey = normalizeHullKey(unitMatch[1]);
                activeSection = section;
                optCounter = 0;
                helperCounter = 0;
                lastDriverEntry = null;
            } else {
                activeUnitKey = null;
            }
            continue;
        }

        if (!activeUnitKey) continue;

        // Akhir blok unit bila bertemu baris kosong atau pemisah zona
        if (!line.trim() || /^-{5,}/.test(line.trim()) || /^[🟦🟨🟧]/.test(line.trim())) {
            activeUnitKey = null;
            lastDriverEntry = null;
            continue;
        }

        // 1. DRV : & NO WA : (Format Driver)
        const drvMatch = line.match(/^(\s*DRV\s*:)(.*)$/i);
        if (drvMatch && activeSection === 'units') {
            const crew = crewByUnit[activeUnitKey] || { operators: [] };
            const entry = crew.operators[optCounter] || null;
            optCounter++;
            lastDriverEntry = entry;
            out[i] = `${drvMatch[1]}\t${entry?.name || ROSTER_DAILY_MISSING_OPT_TEXT}`;
            continue;
        }
        const waMatch = line.match(/^(\s*NO\s*WA\s*:)(.*)$/i);
        if (waMatch && activeSection === 'units') {
            out[i] = `${waMatch[1]}\t${lastDriverEntry?.phone || ''}`;
            continue;
        }

        // 2. OPT : (Format LTWT & Lifting)
        const optMatch = line.match(/^(\s*OPT\s*:)(.*)$/i);
        if (optMatch && activeSection === 'units') {
            const crew = crewByUnit[activeUnitKey] || { operators: [] };
            const entry = crew.operators[optCounter] || null;
            optCounter++;
            if (entry?.line) {
                out[i] = `${optMatch[1]}\t${entry.line}`;
            } else if (/OPT\s+FMC/i.test(optMatch[2] || '') && ['LT52604', 'LT2612', 'LT2615', 'WT52654', 'LT2621', 'LT2539'].includes(activeUnitKey)) {
                out[i] = line;
            } else {
                out[i] = `${optMatch[1]}\t${ROSTER_DAILY_MISSING_OPT_TEXT}`;
            }
            continue;
        }

        // 3. Helper (OM1..4, WM1..4, RIG1..2, RGR1..2, HLP1..2)
        const helperMatch = line.match(/^(\s*(OM|WM|RIG|RGR|HLP|HELPER)(\d*)\s*:)(.*)$/i);
        if (helperMatch) {
            const prefix = helperMatch[1];
            const roleTag = helperMatch[2].toUpperCase();
            const slotNum = parseInt(helperMatch[3], 10);
            const slotIdx = !isNaN(slotNum) && slotNum >= 1 ? (slotNum - 1) : helperCounter;
            helperCounter++;

            const crew = crewByUnit[activeUnitKey] || { oilmen: [], washmen: [], helpers: [] };
            if (activeSection === 'units') {
                if (formatKey === 'ltwt') {
                    let effectiveTag = roleTag;
                    let effectivePrefix = prefix;
                    if ((roleTag === 'OM' || roleTag === 'WM') && /^WT/i.test(activeUnitKey)) {
                        effectiveTag = 'WM';
                        effectivePrefix = prefix.replace(/OM/i, 'WM');
                    } else if ((roleTag === 'OM' || roleTag === 'WM') && /^LT/i.test(activeUnitKey)) {
                        effectiveTag = 'OM';
                        effectivePrefix = prefix.replace(/WM/i, 'OM');
                    }
                    let entry = null;
                    if (effectiveTag === 'OM') entry = crew.oilmen[slotIdx] || null;
                    else if (effectiveTag === 'WM') entry = crew.washmen[slotIdx] || null;
                    else entry = crew.helpers[slotIdx] || null;
                    out[i] = `${effectivePrefix}\t${entry?.line || ''}`;
                } else if (formatKey !== 'driver') {
                    const entry = crew.helpers[slotIdx] || null;
                    out[i] = `${prefix}\t${entry?.line || ''}`;
                }
                continue;
            } else if (activeSection === 'oil' || activeSection === 'wash') {
                const list = activeSection === 'oil' ? (crew.oilmen || []) : (crew.washmen || []);
                const entry = list[slotIdx] || null;
                out[i] = `${prefix}\t${entry?.line || ''}`;
                continue;
            }
        }
    }

    return out.join('\n');
}

function flushRosterDailyLiveUnitSync(immediate = false) {
    if (rosterDailyLiveUnitSyncTimer) {
        clearTimeout(rosterDailyLiveUnitSyncTimer);
        rosterDailyLiveUnitSyncTimer = null;
    }
    const pending = rosterDailyPendingUnitSync;
    rosterDailyPendingUnitSync = null;
    if (!pending || !pending.lineIndices || !pending.lineIndices.size) return;

    const textarea = document.getElementById('roster-daily-preview');
    if (!textarea) return;
    const fmt = rosterDailyState.activeFormat || 'ltwt';
    if (pending.fmt !== fmt) return;

    const currentText = textarea.value;
    const nextText = syncSpecificUnitBlocksInText(currentText, fmt, pending.lineIndices);
    rosterDailyLastUnitHeaders[fmt] = extractRosterDailyUnitHeaders(nextText);

    if (nextText !== currentText) {
        const isFocused = document.activeElement === textarea;
        const savedScrollTop = textarea.scrollTop;
        const startPos = getTextareaLineColFromOffset(currentText, textarea.selectionStart);
        const endPos = getTextareaLineColFromOffset(currentText, textarea.selectionEnd);

        textarea.value = nextText;
        rosterDailyState.templates[fmt] = nextText;
        const { logKey } = getRosterDailyActiveContext(fmt);
        rosterDailyState.unsavedDrafts[logKey] = nextText;

        const nextLines = nextText.replace(/\r\n/g, '\n').split('\n');
        if (isFocused && !immediate) {
            const nextStart = getTextareaOffsetFromLineCol(nextLines, startPos.lineIdx, startPos.col);
            const nextEnd = getTextareaOffsetFromLineCol(nextLines, endPos.lineIdx, endPos.col);
            try {
                textarea.setSelectionRange(nextStart, nextEnd);
            } catch (_) { /* ignore */ }
        }
        textarea.scrollTop = savedScrollTop;
        updateRosterDailyUiMeta('unsaved');
        renderRosterDailyHighlightBackdrop();
        refreshRosterDailySearch(false);
    }
}

function resolveRosterDailyDisplayForContext(fmt) {
    const { logKey } = getRosterDailyActiveContext(fmt);
    if (Object.prototype.hasOwnProperty.call(rosterDailyState.unsavedDrafts, logKey)) {
        return { text: rosterDailyState.unsavedDrafts[logKey], source: 'unsaved' };
    }
    const savedDaily = rosterDailyState.savedLogs?.[logKey];
    if (savedDaily && typeof savedDaily.text === 'string' && savedDaily.text.trim()) {
        return { text: savedDaily.text, source: 'saved_daily' };
    }
    const customDefault = rosterDailyState.customDefaults?.[fmt];
    if (typeof customDefault === 'string' && customDefault.trim()) {
        return { text: syncTemplateTextWithRoster(customDefault, fmt), source: 'custom_default' };
    }
    return { text: buildDefaultRosterDailyTemplate(fmt), source: 'system_default' };
}

function syncRosterDailyFormatsForUser(applyDefaultFormat = false) {
    const teamInfo = (typeof getManpowerTeamInfo === 'function') ? getManpowerTeamInfo() : null;
    const isScoped = Boolean(teamInfo?.isManpower && Array.isArray(teamInfo.allowedDailyFormats));
    const isViewOnly = Boolean(teamInfo?.viewOnly);

    if (applyDefaultFormat) {
        rosterDailyState.activeFormat = teamInfo?.defaultDailyFormat || 'ltwt';
    } else if (isScoped && !teamInfo.allowedDailyFormats.includes(rosterDailyState.activeFormat)) {
        rosterDailyState.activeFormat = teamInfo.defaultDailyFormat || 'ltwt';
    }

    document.querySelectorAll('.roster-daily-format-btn[data-daily-format]').forEach(btn => {
        const key = btn.getAttribute('data-daily-format');
        const visible = !isScoped || teamInfo.allowedDailyFormats.includes(key);
        btn.classList.toggle('hidden', !visible);
        btn.classList.toggle('inline-flex', visible);
    });

    const resetBtn = document.querySelector('#roster-view-daily button[onclick="resetRosterDailyTemplate()"]');
    if (resetBtn) {
        resetBtn.classList.toggle('hidden', isViewOnly);
        resetBtn.classList.toggle('inline-flex', !isViewOnly);
    }

    const textarea = document.getElementById('roster-daily-preview');
    if (textarea) {
        textarea.readOnly = isViewOnly;
    }

    syncRosterDailySaveButtonsVisibility();
}

function renderRosterDailyView() {
    const textarea = document.getElementById('roster-daily-preview');
    if (!textarea) return;

    ensureRosterDailyCloudHydrated();
    syncRosterDailyFormatsForUser(false);

    const fmt = rosterDailyState.activeFormat || 'ltwt';
    const { logKey } = getRosterDailyActiveContext(fmt);
    const resolved = resolveRosterDailyDisplayForContext(fmt);
    if (resolved.source !== 'unsaved') {
        rosterDailyBaselineTextByKey[logKey] = resolved.text;
        rosterDailyBaselineSourceByKey[logKey] = resolved.source;
    } else if (rosterDailyBaselineTextByKey[logKey] === undefined) {
        const savedDaily = rosterDailyState.savedLogs?.[logKey];
        if (savedDaily && typeof savedDaily.text === 'string' && savedDaily.text.trim()) {
            rosterDailyBaselineTextByKey[logKey] = savedDaily.text;
            rosterDailyBaselineSourceByKey[logKey] = 'saved_daily';
        } else {
            const customDefault = rosterDailyState.customDefaults?.[fmt];
            if (typeof customDefault === 'string' && customDefault.trim()) {
                rosterDailyBaselineTextByKey[logKey] = syncTemplateTextWithRoster(customDefault, fmt);
                rosterDailyBaselineSourceByKey[logKey] = 'custom_default';
            } else {
                rosterDailyBaselineTextByKey[logKey] = buildDefaultRosterDailyTemplate(fmt);
                rosterDailyBaselineSourceByKey[logKey] = 'system_default';
            }
        }
    }

    rosterDailyState.templates[fmt] = resolved.text;
    rosterDailyState.customized[fmt] = resolved.source !== 'system_default';

    textarea.value = resolved.text;
    rosterDailyLastUnitHeaders[fmt] = extractRosterDailyUnitHeaders(textarea.value);
    rosterDailyPendingUnitSync = null;
    updateRosterDailyUiMeta(resolved.source);
    renderRosterDailyHighlightBackdrop();
    refreshRosterDailySearch(false);
}

function switchRosterDailyFormat(formatKey) {
    if (!ROSTER_DAILY_FORMAT_META[formatKey]) return;
    const teamInfo = (typeof getManpowerTeamInfo === 'function') ? getManpowerTeamInfo() : null;
    if (teamInfo?.isManpower && Array.isArray(teamInfo.allowedDailyFormats) && !teamInfo.allowedDailyFormats.includes(formatKey)) {
        formatKey = teamInfo.defaultDailyFormat;
    }
    flushRosterDailyLiveUnitSync(true);
    rosterDailyState.activeFormat = formatKey;
    renderRosterDailyView();
}

function onRosterDailyControlChange() {
    flushRosterDailyLiveUnitSync(true);
    renderRosterDailyView();
}

function onRosterDailyPreviewManualEdit() {
    if (typeof isManpowerViewOnlyUser === 'function' && isManpowerViewOnlyUser()) return;
    const textarea = document.getElementById('roster-daily-preview');
    if (!textarea) return;
    const { fmt, logKey } = getRosterDailyActiveContext();
    const prevHeaders = rosterDailyLastUnitHeaders[fmt] || extractRosterDailyUnitHeaders(rosterDailyState.templates[fmt] || '');
    const currText = textarea.value;
    const currHeaders = extractRosterDailyUnitHeaders(currText);

    const baseline = rosterDailyBaselineTextByKey[logKey];
    const isRevertedToBaseline = baseline !== undefined && currText === baseline;

    rosterDailyState.templates[fmt] = currText;
    if (isRevertedToBaseline) {
        delete rosterDailyState.unsavedDrafts[logKey];
        const baseSrc = rosterDailyBaselineSourceByKey[logKey] || 'system_default';
        rosterDailyState.customized[fmt] = baseSrc !== 'system_default';
    } else {
        rosterDailyState.customized[fmt] = true;
        rosterDailyState.unsavedDrafts[logKey] = currText;
    }

    const changedLines = new Set();
    const cursorLineIdx = getTextareaLineColFromOffset(currText, textarea.selectionStart).lineIdx;
    const currAtCursor = currHeaders.byLine.get(cursorLineIdx);
    const prevAtCursor = prevHeaders.byLine.get(cursorLineIdx);
    if (currAtCursor && (!prevAtCursor || prevAtCursor.unitKey !== currAtCursor.unitKey)) {
        changedLines.add(cursorLineIdx);
    }

    // Deteksi juga perubahan nama unit akibat paste atau edit di baris lain
    currHeaders.byLine.forEach((entry, lineIdx) => {
        const prev = prevHeaders.byLine.get(lineIdx);
        if (prev && prev.unitKey !== entry.unitKey) {
            changedLines.add(lineIdx);
        }
    });

    rosterDailyLastUnitHeaders[fmt] = currHeaders;

    if (changedLines.size > 0) {
        if (!rosterDailyPendingUnitSync || rosterDailyPendingUnitSync.fmt !== fmt) {
            rosterDailyPendingUnitSync = { fmt, lineIndices: new Set() };
        }
        changedLines.forEach(idx => rosterDailyPendingUnitSync.lineIndices.add(idx));
        if (rosterDailyLiveUnitSyncTimer) clearTimeout(rosterDailyLiveUnitSyncTimer);
        rosterDailyLiveUnitSyncTimer = setTimeout(() => {
            flushRosterDailyLiveUnitSync(false);
        }, 260);
    }

    updateRosterDailyUiMeta(isRevertedToBaseline ? (rosterDailyBaselineSourceByKey[logKey] || 'system_default') : 'unsaved');
    renderRosterDailyHighlightBackdrop();
    refreshRosterDailySearch(false);
}

function saveRosterDailyAsDefault() {
    if (typeof isManpowerViewOnlyUser === 'function' && isManpowerViewOnlyUser()) return;
    flushRosterDailyLiveUnitSync(true);
    const textarea = document.getElementById('roster-daily-preview');
    if (!textarea) return;
    const text = textarea.value;
    if (!text.trim()) {
        showToast('Format di layar masih kosong, tidak dapat disimpan sebagai Default.', 'error');
        return;
    }

    const { fmt, dt, shiftCode, logKey } = getRosterDailyActiveContext();
    const spi = typeof getKodeSpiForDate === 'function' ? getKodeSpiForDate(dt.iso) : getKodeSpiForMonth(dt.year, dt.monthIdx);
    const label = ROSTER_DAILY_FORMAT_META[fmt]?.label || 'Roster Daily';

    rosterDailyState.customDefaults[fmt] = text;
    delete rosterDailyState.unsavedDrafts[logKey];
    const hadDailyOverride = Boolean(rosterDailyState.savedLogs[logKey]);
    if (hadDailyOverride) {
        delete rosterDailyState.savedLogs[logKey];
        persistRosterDailySavedLogsLocal();
    }
    persistRosterDailyDefaultsLocal();

    rosterDailyState.templates[fmt] = text;
    rosterDailyState.customized[fmt] = true;
    rosterDailyBaselineTextByKey[logKey] = text;
    rosterDailyBaselineSourceByKey[logKey] = 'custom_default';
    updateRosterDailyUiMeta('custom_default');

    if (typeof supabaseUpsert === 'function' && typeof isSupabaseConfigured === 'function' && isSupabaseConfigured()) {
        const payloadRow = {
            tanggal: ROSTER_DAILY_CLOUD_DEFAULT_DATE,
            shift: ROSTER_DAILY_CLOUD_DEFAULT_SHIFT,
            format_type: fmt,
            spi_pengawas: spi.kodePengawas || '',
            spi_operator: spi.kodeOperator || '',
            content_text: text,
            updated_by: getRosterDailyActorName(),
            updated_at: new Date().toISOString()
        };
        if (typeof markLocalRecentWrite === 'function') {
            markLocalRecentWrite('roster_daily_log', `${fmt}::${payloadRow.tanggal}::${payloadRow.shift}`);
        }
        supabaseUpsert('roster_daily_log', [payloadRow], 'tanggal,shift,format_type').then(() => {
            if (typeof emitPantauRealtimeBroadcast === 'function') {
                emitPantauRealtimeBroadcast('roster_daily_log', 'UPSERT', payloadRow);
            }
        }).catch(err => {
            console.warn('Simpan Default Roster Daily ke cloud gagal:', err?.message || err);
        });

        if (hadDailyOverride && typeof supabaseDelete === 'function') {
            supabaseDelete(
                'roster_daily_log',
                `tanggal=eq.${encodeURIComponent(dt.iso)}&shift=eq.${encodeURIComponent(shiftCode)}&format_type=eq.${encodeURIComponent(fmt)}`
            ).then(() => {
                if (typeof emitPantauRealtimeBroadcast === 'function') {
                    emitPantauRealtimeBroadcast('roster_daily_log', 'DELETE', { tanggal: dt.iso, shift: shiftCode, format_type: fmt });
                }
            }).catch(() => { /* ignore */ });
        }
    }

    showToast(`Format ${label} disimpan sebagai Default permanen (berlaku untuk semua tanggal & shift).`, 'success');
}

function saveRosterDailyNonDefault() {
    if (typeof isManpowerViewOnlyUser === 'function' && isManpowerViewOnlyUser()) return;
    flushRosterDailyLiveUnitSync(true);
    const textarea = document.getElementById('roster-daily-preview');
    if (!textarea) return;
    const text = textarea.value;
    if (!text.trim()) {
        showToast('Format di layar masih kosong, tidak ada yang disimpan.', 'error');
        return;
    }

    const { fmt, dt, shiftCode, logKey } = getRosterDailyActiveContext();
    const spi = typeof getKodeSpiForDate === 'function' ? getKodeSpiForDate(dt.iso) : getKodeSpiForMonth(dt.year, dt.monthIdx);
    const label = ROSTER_DAILY_FORMAT_META[fmt]?.label || 'Roster Daily';
    const nowIso = new Date().toISOString();

    rosterDailyState.savedLogs[logKey] = { text, savedAt: nowIso };
    delete rosterDailyState.unsavedDrafts[logKey];
    persistRosterDailySavedLogsLocal();

    rosterDailyState.templates[fmt] = text;
    rosterDailyState.customized[fmt] = true;
    rosterDailyBaselineTextByKey[logKey] = text;
    rosterDailyBaselineSourceByKey[logKey] = 'saved_daily';
    updateRosterDailyUiMeta('saved_daily');

    if (typeof supabaseUpsert === 'function' && typeof isSupabaseConfigured === 'function' && isSupabaseConfigured()) {
        const payloadRow = {
            tanggal: dt.iso,
            shift: shiftCode,
            format_type: fmt,
            spi_pengawas: spi.kodePengawas || '',
            spi_operator: spi.kodeOperator || '',
            content_text: text,
            updated_by: getRosterDailyActorName(),
            updated_at: nowIso
        };
        if (typeof markLocalRecentWrite === 'function') {
            markLocalRecentWrite('roster_daily_log', logKey);
        }
        supabaseUpsert('roster_daily_log', [payloadRow], 'tanggal,shift,format_type').then(() => {
            if (typeof emitPantauRealtimeBroadcast === 'function') {
                emitPantauRealtimeBroadcast('roster_daily_log', 'UPSERT', payloadRow);
            }
        }).catch(err => {
            console.warn('Simpan Roster Daily harian ke cloud gagal:', err?.message || err);
        });
    }

    showToast(`Perubahan ${label} disimpan khusus untuk ${dt.formatted} (${shiftCode}). Format Default tetap aman.`, 'success');
}

function syncRosterDailyFromRoster(showFeedback = false) {
    if (typeof isManpowerViewOnlyUser === 'function' && isManpowerViewOnlyUser()) return;
    if (rosterDailyLiveUnitSyncTimer) {
        clearTimeout(rosterDailyLiveUnitSyncTimer);
        rosterDailyLiveUnitSyncTimer = null;
    }
    rosterDailyPendingUnitSync = null;
    const textarea = document.getElementById('roster-daily-preview');
    const { fmt, logKey } = getRosterDailyActiveContext();
    const prevSource = rosterDailyState.viewSource || 'system_default';

    let syncedText = '';
    if (textarea && textarea.value.trim()) {
        syncedText = syncTemplateTextWithRoster(textarea.value, fmt);
    } else {
        const resolved = resolveRosterDailyDisplayForContext(fmt);
        syncedText = resolved.text;
    }

    rosterDailyState.templates[fmt] = syncedText;
    if (prevSource === 'unsaved' || prevSource === 'saved_daily') {
        rosterDailyState.unsavedDrafts[logKey] = syncedText;
    }
    if (textarea) {
        textarea.value = syncedText;
        rosterDailyLastUnitHeaders[fmt] = extractRosterDailyUnitHeaders(textarea.value);
    }
    const nextBadge = (prevSource === 'custom_default' || prevSource === 'system_default')
        ? prevSource
        : 'unsaved';
    updateRosterDailyUiMeta(nextBadge);
    renderRosterDailyHighlightBackdrop();
    refreshRosterDailySearch(false);
    if (showFeedback) {
        const label = ROSTER_DAILY_FORMAT_META[fmt]?.label || 'Roster Daily';
        showToast(`${label} disinkronkan dari Roster ALL & Master Kode SPI berdasarkan no lambung unit.`, 'success');
    }
}

function resetRosterDailyTemplate() {
    if (typeof isManpowerViewOnlyUser === 'function' && isManpowerViewOnlyUser()) return;
    if (rosterDailyLiveUnitSyncTimer) {
        clearTimeout(rosterDailyLiveUnitSyncTimer);
        rosterDailyLiveUnitSyncTimer = null;
    }
    rosterDailyPendingUnitSync = null;

    const { fmt, dt, shiftCode, logKey } = getRosterDailyActiveContext();
    const label = ROSTER_DAILY_FORMAT_META[fmt]?.label || 'Roster Daily';
    const hasCustomDefault = Boolean(rosterDailyState.customDefaults?.[fmt] && rosterDailyState.customDefaults[fmt].trim());

    const clearDailyOverrideAndRestoreDefault = (toastMsg) => {
        delete rosterDailyState.unsavedDrafts[logKey];
        const hadSaved = Boolean(rosterDailyState.savedLogs?.[logKey]);
        if (hadSaved) {
            delete rosterDailyState.savedLogs[logKey];
            persistRosterDailySavedLogsLocal();
            if (typeof supabaseDelete === 'function' && typeof isSupabaseConfigured === 'function' && isSupabaseConfigured()) {
                if (typeof markLocalRecentWrite === 'function') markLocalRecentWrite('roster_daily_log', logKey);
                supabaseDelete(
                    'roster_daily_log',
                    `tanggal=eq.${encodeURIComponent(dt.iso)}&shift=eq.${encodeURIComponent(shiftCode)}&format_type=eq.${encodeURIComponent(fmt)}`
                ).then(() => {
                    if (typeof emitPantauRealtimeBroadcast === 'function') {
                        emitPantauRealtimeBroadcast('roster_daily_log', 'DELETE', { tanggal: dt.iso, shift: shiftCode, format_type: fmt });
                    }
                }).catch(() => { /* ignore */ });
            }
        }
        renderRosterDailyView();
        showToast(toastMsg, 'info');
    };

    if (hasCustomDefault) {
        const performResetToSavedDefault = () => clearDailyOverrideAndRestoreDefault(`${label} dikembalikan ke template terakhir yang disimpan Default (sinkron Roster ALL).`);
        if (typeof openConfirmDeleteModal === 'function') {
            openConfirmDeleteModal({
                title: 'Reset ke Default Tersimpan?',
                message: `Perubahan khusus untuk <strong>${escapeHtml(label)}</strong> pada tanggal dan shift ini akan direset dan dikembalikan ke <strong>template terakhir yang disimpan Default</strong> (dengan nama crew sinkron dari Roster ALL).`,
                confirmText: 'Ya, Reset ke Default',
                confirmIcon: 'fa-rotate-left',
                onConfirm: performResetToSavedDefault
            });
        } else if (window.confirm(`Kembalikan ${label} pada tanggal/shift ini ke template terakhir yang disimpan Default?`)) {
            performResetToSavedDefault();
        }
        return;
    }

    const performTemplateReset = () => clearDailyOverrideAndRestoreDefault(`Template ${label} dikembalikan ke susunan default dari Master Unit & Roster ALL.`);
    if (typeof openConfirmDeleteModal === 'function') {
        openConfirmDeleteModal({
            title: `Reset Template ${label}?`,
            message: `Template <strong>${escapeHtml(label)}</strong> pada tanggal dan shift ini akan direset dan dikembalikan ke susunan default dari Master Unit & Roster ALL. Lanjutkan?`,
            confirmText: 'Ya, Reset',
            confirmIcon: 'fa-rotate-left',
            onConfirm: performTemplateReset
        });
    } else if (window.confirm(`Reset template ${label} ke susunan default dari Master Unit & Roster ALL?`)) {
        performTemplateReset();
    }
}

/* =====================================================================
 * PENCARIAN CEPAT ROSTER DAILY (DALAM TAB AKTIF & LINTAS 3 FORMAT)
 * ===================================================================== */
function buildRosterDailySearchRegex(query) {
    const clean = String(query || '').trim();
    if (!clean) return null;
    const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const pattern = escaped.replace(/[\s-]+/g, '[\\s-]+');
    return new RegExp(pattern, 'gi');
}

function getRosterDailyTextForFormat(fmt) {
    if (fmt === rosterDailyState.activeFormat) {
        const ta = document.getElementById('roster-daily-preview');
        if (ta) return ta.value || '';
    }
    return resolveRosterDailyDisplayForContext(fmt).text;
}

function findRosterDailyMatchesInText(text, query) {
    const regex = buildRosterDailySearchRegex(query);
    if (!regex) return [];

    const normalized = String(text || '').replace(/\r\n/g, '\n');
    const lines = normalized.split('\n');
    const matches = [];
    let charOffset = 0;
    let currentContext = '';

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];

        // Catat konteks unit / seksi agar hasil pencarian nama langsung menampilkan unitnya
        const unitMatch = line.match(/^\s*(?:▪️|▪|•|-\s+)\s*[*_]*([A-Za-z0-9][A-Za-z0-9._\-\s]{0,20}?)[*_]*(?:\t|\s*\{|$)/);
        if (unitMatch) {
            currentContext = unitMatch[1].trim();
        } else if (/^\s*A\.\s*(?:DRIVER\s+)?STANDBY/i.test(line)) {
            currentContext = 'STANDBY';
        } else if (/^\s*B\.\s*TIDAK\s+HADIR/i.test(line)) {
            currentContext = 'TIDAK HADIR';
        } else if (/^\s*C\.\s*\*?_?MCU\*?_?/i.test(line)) {
            currentContext = 'MCU';
        } else if (/^\s*D\.\s*\*?_?INDUKSI\*?_?/i.test(line)) {
            currentContext = 'INDUKSI';
        } else if (/OIL\s+STORAGE/i.test(line) && /---/.test(line)) {
            currentContext = 'OIL STORAGE';
        } else if (/WASHPAD/i.test(line) && /---/.test(line)) {
            currentContext = 'WASHPAD';
        } else if (/^-{5,}/.test(line.trim())) {
            currentContext = '';
        }

        regex.lastIndex = 0;
        let m;
        while ((m = regex.exec(line)) !== null) {
            if (!m[0]) break;
            matches.push({
                start: charOffset + m.index,
                end: charOffset + m.index + m[0].length,
                lineIndex: i,
                lineNum: i + 1,
                lineText: line,
                matchStartInLine: m.index,
                matchEndInLine: m.index + m[0].length,
                context: currentContext
            });
        }

        charOffset += line.length + 1;
    }

    return matches;
}

function scrollRosterDailyTextareaToMatch(match, shouldFocus = false) {
    const textarea = document.getElementById('roster-daily-preview');
    if (!textarea || !match) return;

    const style = window.getComputedStyle(textarea);
    const lineHeight = parseFloat(style.lineHeight) || 20;
    const paddingTop = parseFloat(style.paddingTop) || 20;
    const targetTop = Math.max(0, paddingTop + match.lineIndex * lineHeight - textarea.clientHeight * 0.35);

    if (shouldFocus) {
        textarea.focus();
        textarea.setSelectionRange(match.start, match.end);
    }
    textarea.scrollTop = targetTop;
    syncRosterDailyBackdropScroll();
}

function highlightRosterDailyLineHtml(lineText, matchStart, matchEnd) {
    const raw = String(lineText || '');
    const before = escapeHtml(raw.slice(0, matchStart));
    const hit = escapeHtml(raw.slice(matchStart, matchEnd));
    const after = escapeHtml(raw.slice(matchEnd));
    return `${before}<mark class="bg-yellow-200 text-gray-900 font-bold rounded px-0.5">${hit}</mark>${after}`;
}

function refreshRosterDailySearch(autoScroll = true) {
    const inputEl = document.getElementById('roster-daily-search');
    const clearBtn = document.getElementById('roster-daily-search-clear');
    const controlsEl = document.getElementById('roster-daily-search-controls');
    const countEl = document.getElementById('roster-daily-search-count');
    const resultsEl = document.getElementById('roster-daily-search-results');

    const query = String(inputEl?.value ?? rosterDailyState.searchQuery ?? '').trim();
    rosterDailyState.searchQuery = query;

    if (!query) {
        rosterDailyState.searchMatches = [];
        rosterDailyState.activeMatchIndex = -1;
        if (clearBtn) clearBtn.classList.add('hidden');
        if (controlsEl) {
            controlsEl.classList.add('hidden');
            controlsEl.classList.remove('inline-flex');
        }
        if (resultsEl) {
            resultsEl.classList.add('hidden');
            resultsEl.innerHTML = '';
        }
        return;
    }

    if (clearBtn) clearBtn.classList.remove('hidden');
    if (controlsEl) {
        controlsEl.classList.remove('hidden');
        controlsEl.classList.add('inline-flex');
    }

    const activeFmt = rosterDailyState.activeFormat || 'ltwt';
    const activeText = getRosterDailyTextForFormat(activeFmt);
    const matches = findRosterDailyMatchesInText(activeText, query);
    rosterDailyState.searchMatches = matches;

    if (!matches.length) {
        rosterDailyState.activeMatchIndex = -1;
    } else if (rosterDailyState.activeMatchIndex < 0 || rosterDailyState.activeMatchIndex >= matches.length) {
        rosterDailyState.activeMatchIndex = 0;
    }

    // Cek kecocokan di tab format lain yang diizinkan untuk user aktif
    const allowedDailyFormats = getAllowedRosterDailyFormats();
    const otherFormatHits = Object.keys(ROSTER_DAILY_FORMAT_META)
        .filter(k => k !== activeFmt && allowedDailyFormats.includes(k))
        .map(k => {
            const hitList = findRosterDailyMatchesInText(getRosterDailyTextForFormat(k), query);
            return { key: k, label: ROSTER_DAILY_FORMAT_META[k].label, count: hitList.length };
        })
        .filter(x => x.count > 0);

    if (countEl) {
        if (matches.length > 0) {
            countEl.className = 'px-2 py-1 rounded-lg bg-teal-50 border border-teal-200 text-teal-700 text-[10px] font-bold font-mono';
            countEl.textContent = `${rosterDailyState.activeMatchIndex + 1} / ${matches.length}`;
        } else if (otherFormatHits.length > 0) {
            countEl.className = 'px-2 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-700 text-[10px] font-bold';
            countEl.textContent = 'Di tab lain';
        } else {
            countEl.className = 'px-2 py-1 rounded-lg bg-red-50 border border-red-200 text-red-600 text-[10px] font-bold';
            countEl.textContent = '0 hasil';
        }
    }

    if (resultsEl) {
        const otherPillsHtml = otherFormatHits.length
            ? `<div class="px-3.5 py-1.5 bg-amber-50/80 border-b border-amber-100 flex flex-wrap items-center gap-1.5 text-[10px]">
                            <span class="font-semibold text-amber-800">Ditemukan di tab lain:</span>
                            ${otherFormatHits.map(o => `
                                <button type="button" onclick="switchRosterDailyFormatFromSearch('${o.key}')"
                                    class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white hover:bg-teal-500 text-amber-800 hover:text-white border border-amber-200 hover:border-teal-500 font-semibold transition-colors">
                                    <span>${escapeHtml(o.label)}</span>
                                    <span class="font-mono">(${o.count})</span>
                                </button>
                            `).join('')}
                       </div>`
            : '';

        let rowsHtml = '';
        if (matches.length > 0) {
            rowsHtml = `<div class="divide-y divide-gray-100">
                        ${matches.map((m, idx) => {
                const isAct = idx === rosterDailyState.activeMatchIndex;
                const ctxBadge = m.context
                    ? `<span class="px-1.5 py-0.5 rounded bg-indigo-50 border border-indigo-200 text-indigo-700 text-[9px] font-bold font-mono shrink-0">${escapeHtml(m.context)}</span>`
                    : '';
                return `
                                <button type="button" onclick="jumpToRosterDailySearchMatch(${idx})"
                                    data-daily-match-idx="${idx}"
                                    class="w-full text-left px-3.5 py-1.5 flex items-center gap-2 hover:bg-teal-50/70 transition-colors ${isAct ? 'bg-teal-50/90' : 'bg-white'}">
                                    <span class="px-1.5 py-0.5 rounded bg-gray-100 text-gray-500 text-[9px] font-mono font-semibold shrink-0">Brs ${m.lineNum}</span>
                                    ${ctxBadge}
                                    <span class="font-mono text-[11px] text-gray-800 truncate">${highlightRosterDailyLineHtml(m.lineText.trim(), Math.max(0, m.matchStartInLine - (m.lineText.length - m.lineText.trimStart().length)), Math.max(0, m.matchEndInLine - (m.lineText.length - m.lineText.trimStart().length)))}</span>
                                </button>
                            `;
            }).join('')}
                    </div>`;
        } else if (!otherFormatHits.length) {
            rowsHtml = `<div class="px-3.5 py-2.5 text-center text-[11px] text-gray-500">
                        Tidak ada hasil untuk "<strong class="text-gray-700">${escapeHtml(query)}</strong>" di seluruh format Roster Daily.
                    </div>`;
        }

        resultsEl.innerHTML = `${otherPillsHtml}${rowsHtml}`;
        resultsEl.classList.remove('hidden');
    }

    if (autoScroll && matches.length > 0 && rosterDailyState.activeMatchIndex >= 0) {
        scrollRosterDailyTextareaToMatch(matches[rosterDailyState.activeMatchIndex], false);
    }
}

function onRosterDailySearchInput() {
    rosterDailyState.activeMatchIndex = 0;
    refreshRosterDailySearch(true);
}

function navigateRosterDailySearchMatch(delta, focusTextarea = false) {
    const matches = rosterDailyState.searchMatches || [];
    if (!matches.length) return;
    const nextIdx = (rosterDailyState.activeMatchIndex + delta + matches.length) % matches.length;
    rosterDailyState.activeMatchIndex = nextIdx;
    refreshRosterDailySearch(false);
    scrollRosterDailyTextareaToMatch(matches[nextIdx], focusTextarea);
    const activeRow = document.querySelector(`#roster-daily-search-results [data-daily-match-idx="${nextIdx}"]`);
    if (activeRow) activeRow.scrollIntoView({ block: 'nearest' });
}

function jumpToRosterDailySearchMatch(idx) {
    const matches = rosterDailyState.searchMatches || [];
    if (idx < 0 || idx >= matches.length) return;
    rosterDailyState.activeMatchIndex = idx;
    refreshRosterDailySearch(false);
    scrollRosterDailyTextareaToMatch(matches[idx], true);
}

function switchRosterDailyFormatFromSearch(formatKey) {
    if (!ROSTER_DAILY_FORMAT_META[formatKey]) return;
    rosterDailyState.activeMatchIndex = 0;
    switchRosterDailyFormat(formatKey);
    const matches = rosterDailyState.searchMatches || [];
    if (matches.length > 0) {
        scrollRosterDailyTextareaToMatch(matches[0], true);
    }
}

function handleRosterDailySearchKeydown(event) {
    if (event.key === 'Enter') {
        event.preventDefault();
        navigateRosterDailySearchMatch(event.shiftKey ? -1 : 1, false);
    } else if (event.key === 'Escape') {
        event.preventDefault();
        clearRosterDailySearch();
    }
}

function clearRosterDailySearch() {
    const inputEl = document.getElementById('roster-daily-search');
    if (inputEl) inputEl.value = '';
    rosterDailyState.searchQuery = '';
    rosterDailyState.searchMatches = [];
    rosterDailyState.activeMatchIndex = -1;
    refreshRosterDailySearch(false);
    if (inputEl) inputEl.focus();
}

function openActiveMonthKodeSpiModal() {
    if (typeof isManpowerViewOnlyUser === 'function' && isManpowerViewOnlyUser()) return;
    const dt = getRosterDailyTargetDate();
    const spi = typeof getKodeSpiForDate === 'function' ? getKodeSpiForDate(dt.iso) : getKodeSpiForMonth(dt.year, dt.monthIdx);
    if (spi.found && spi.record) {
        openMasterItemModal('kode-spi', spi.record.id);
    } else {
        openMasterItemModal('kode-spi');
    }
}

function copyRosterDailyBroadcast() {
    const textarea = document.getElementById('roster-daily-preview');
    if (!textarea) return;
    const text = textarea.value || '';
    if (!text.trim()) {
        showToast('Teks Roster Daily masih kosong.', 'error');
        return;
    }

    const onSuccess = () => {
        const label = ROSTER_DAILY_FORMAT_META[rosterDailyState.activeFormat]?.label || 'Roster Daily';
        showToast(`Format ${label} berhasil disalin! Siap ditempel ke grup WhatsApp.`, 'success');
        const btn = document.getElementById('btn-copy-roster-daily');
        if (btn) {
            const prevHtml = btn.innerHTML;
            btn.innerHTML = '<i class="fa-solid fa-check"></i><span>Tersalin!</span>';
            setTimeout(() => { btn.innerHTML = prevHtml; }, 1800);
        }
    };

    const fallbackCopy = () => {
        try {
            textarea.focus();
            textarea.select();
            textarea.setSelectionRange(0, text.length);
            document.execCommand('copy');
            onSuccess();
        } catch (err) {
            showToast('Gagal menyalin otomatis. Silakan blok teks lalu tekan Ctrl+C.', 'error');
        }
    };

    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        navigator.clipboard.writeText(text).then(onSuccess).catch(fallbackCopy);
    } else {
        fallbackCopy();
    }
}

function initRosterSubViews() {
    populateRosterPersonalSelect(false);
    renderRosterPersonalCalendar();
    renderRosterDailyView();
}
