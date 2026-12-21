// ==============================================================================
// LOGIKA BISNIS: ATURAN PENDING, SIKLUS CARRY-OVER & AUTO-GENERATE BULANAN
// ==============================================================================
function parseDateString(dStr) {
  if (!dStr) return new Date();
  const parts = String(dStr).split('-');
  return new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
}

function addDaysToDateStr(dStr, n) {
  const d = parseDateString(dStr);
  d.setDate(d.getDate() + n);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function isSameMiningWeek(dStr1, dStr2) {
  const d1 = parseDateString(dStr1);
  const d2 = parseDateString(dStr2);
  const sun1 = new Date(d1);
  sun1.setDate(d1.getDate() - d1.getDay());
  sun1.setHours(0, 0, 0, 0);
  const sun2 = new Date(d2);
  sun2.setDate(d2.getDate() - d2.getDay());
  sun2.setHours(0, 0, 0, 0);
  return sun1.getTime() === sun2.getTime();
}

// Helper komprehensif pencarian Master Unit
function findMasterUnitRecord(unitNo) {
  if (!unitNo) return null;
  const raw = String(unitNo).trim().toUpperCase();
  const clean = raw.replace(/[\s\-_]/g, '');

  let list = Array.isArray(state.masterUnits) ? state.masterUnits : [];
  if (list.length === 0) {
    try {
      const saved = safeStorage.getItem('SE_MASTER_UNITS');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          list = parsed;
          state.masterUnits = parsed;
        }
      }
    } catch (e) { }
  }

  let found = list.find(u => {
    const lb = String(u.lambung || u.no_lambung || u.unit || '').trim().toUpperCase();
    if (lb === raw) return true;
    const lbClean = lb.replace(/[\s\-_]/g, '');
    return lbClean && lbClean === clean;
  });
  if (found) return found;

  let armadaList = Array.isArray(state.masterArmada) ? state.masterArmada : [];
  if (armadaList.length === 0) {
    try {
      const savedA = safeStorage.getItem('SE_MASTER_ARMADA');
      if (savedA) {
        const parsedA = JSON.parse(savedA);
        if (Array.isArray(parsedA)) armadaList = parsedA;
      }
    } catch (e) { }
  }
  found = armadaList.find(a => {
    const alb = String(a.unit || a.lambung || a.noLambung || '').trim().toUpperCase();
    if (alb === raw) return true;
    const aClean = alb.replace(/[\s\-_]/g, '');
    return aClean && aClean === clean;
  });
  return found || null;
}
window.findMasterUnitRecord = findMasterUnitRecord;

// Helper deteksi Big Digger vs Small Track
function isBigDiggerUnit(j) {
  if (!j) return false;
  if (j.cat === 'digger') return true;
  if (j.cat === 'small') return false;

  const noUnit = String(j.noLambung || j.unit || j.no_lambung || '').trim().toUpperCase();
  const cleanNo = noUnit.replace(/[\s\-_]/g, '');
  const mUnit = findMasterUnitRecord(noUnit);

  const typeUnit = String(j.typeUnit || j.type || j.type_unit || '').trim().toUpperCase();
  const masterType = String(mUnit?.type || mUnit?.type_model || '').trim().toUpperCase();
  const fullType = `${typeUnit} ${masterType}`.toUpperCase();

  if (/(PC\s*3000|PC3000|PC\s*2000|PC2000|PC\s*1250|PC1250|PC\s*3400|PC3400|PC\s*850|PC850|PC\s*800|PC800|CAT\s*395|CAT395|EX\s*1200|EX\s*2000|EX\s*2600|EX\s*3600|BIG\s*DIGGER)/i.test(fullType)) {
    return true;
  }

  if (/^E30\d+/i.test(cleanNo) || /^E340\d/i.test(cleanNo)) return true;
  if (/^E20\d{2}/i.test(cleanNo) || /^E520\d+/i.test(cleanNo)) return true;
  if (/^E12\d{2}/i.test(cleanNo) || /^E512\d{2,}/i.test(cleanNo)) return true;
  if (/^E85\d{2}/i.test(cleanNo)) return true;
  if (/^E39\d{2}/i.test(cleanNo)) return true;
  if (/^DM\d+/i.test(cleanNo)) return true;

  if (/(PC\s*300(?!\d)|PC\s*200(?!\d)|PC\s*210(?!\d)|PC\s*500(?!\d)|SY\s*215|SY\s*600|D155|D85|GD|DOZER|GRADER|CRANE|SUPPORT)/i.test(fullType)) {
    return false;
  }

  return false;
}
window.isBigDiggerUnit = isBigDiggerUnit;

// Helper deteksi apakah unit berasal dari Cluster ROM Area (Dilarang masuk Monitoring Air Cleaner)
function isUnitFromRomCluster(noLambung, jobOrUnit) {
  const rawNo = String(noLambung || jobOrUnit?.noLambung || jobOrUnit?.unit || jobOrUnit?.no_lambung || '').trim().toUpperCase();
  if (!rawNo && !jobOrUnit) return false;
  const cleanNo = rawNo.replace(/[\s\-_]/g, '');

  // Daftar eksplisit unit ROM Area sesuai Master Unit (EB56001AMM-EB56005AMM, EB521001AMM-EB521002AMM, WB596001AMM-WB596004AMM, D5172AMM)
  if (/^(EB560\d+|EB521\d+|WB596\d+|D5172AMM)$/i.test(cleanNo)) return true;

  const mUnit = rawNo ? findMasterUnitRecord(rawNo) : null;
  if (mUnit) {
    const mCluster = String(mUnit.cluster || '').toUpperCase();
    const mLokasi = String(mUnit.lokasi || '').toUpperCase();
    const mKat = String(mUnit.kategori || mUnit.cat || mUnit.kategori_unit || '').trim().toLowerCase();
    if (mCluster.includes('ROM') || /\bROM\b/.test(mLokasi) || mKat === 'rom') return true;
  }

  if (jobOrUnit) {
    const jCluster = String(jobOrUnit.cluster || '').toUpperCase();
    const rawJLokasi = String(jobOrUnit.lokasi || '');
    const jLokasi = rawJLokasi.startsWith('__AC_EXCL__:') ? '' : rawJLokasi.toUpperCase();
    const jKat = String(jobOrUnit.kategori || jobOrUnit.cat || '').trim().toLowerCase();
    if (jCluster.includes('ROM') || /\bROM\b/.test(jLokasi) || jKat === 'rom') return true;
  }

  const inWtRom = (state.watertruckState?.jobs || []).some(wj => {
    if (!wj) return false;
    const wNo = String(wj.noLambung || wj.unit || '').trim().toUpperCase().replace(/[\s\-_]/g, '');
    if (wNo !== cleanNo) return false;
    const wCluster = String(wj.cluster || '').toUpperCase();
    const wLokasi = String(wj.lokasi || '').toUpperCase();
    return wj.cat === 'rom' || wCluster.includes('ROM') || /\bROM\b/.test(wLokasi);
  });
  if (inWtRom) return true;

  return false;
}
window.isUnitFromRomCluster = isUnitFromRomCluster;

// Helper mendapatkan Parent Cluster unit untuk Monitoring Air Cleaner ('Selatan' | 'Tengah' | 'Utara' | 'ROM')
function getAirCleanerUnitCluster(noLambung, item) {
  const rawNo = String(noLambung || item?.noLambung || item?.no_lambung || '').trim().toUpperCase();
  if (isUnitFromRomCluster(rawNo, item)) return 'ROM';

  const mUnit = rawNo ? findMasterUnitRecord(rawNo) : null;
  if (mUnit && mUnit.cluster) {
    return getParentCluster(mUnit.cluster);
  }
  if (item && item.cluster) {
    return getParentCluster(item.cluster);
  }

  // Fallback cek jadwal terakhir unit di Lube Truck atau Water Truck
  const cleanNo = rawNo.replace(/[\s\-_]/g, '');
  const ltJobs = state.lubetruckState?.jobs || [];
  for (let i = ltJobs.length - 1; i >= 0; i--) {
    const j = ltJobs[i];
    if (!j || !j.cluster) continue;
    const jNo = String(j.noLambung || j.unit || '').trim().toUpperCase().replace(/[\s\-_]/g, '');
    if (jNo === cleanNo) return getParentCluster(j.cluster);
  }
  return 'Selatan';
}
window.getAirCleanerUnitCluster = getAirCleanerUnitCluster;

// Helper deteksi Unit Coal vs Non-Coal (Unit Coal yang BUKAN dari Cluster ROM Area)
function isCoalUnit(j) {
  if (!j) return false;
  const noUnit = String(j.noLambung || j.unit || j.no_lambung || '').trim().toUpperCase();
  const cleanNo = noUnit.replace(/[\s\-_]/g, '');

  // Unit dari Cluster ROM Area bukan merupakan unit Coal untuk Monitoring Air Cleaner
  if (isUnitFromRomCluster(noUnit, j)) return false;

  const mUnit = findMasterUnitRecord(noUnit);

  if (mUnit) {
    const mKat = String(mUnit.kategori || mUnit.cat || mUnit.kategori_unit || '').trim().toLowerCase();
    if (mKat.includes('non') || mKat === 'rom') return false;
    if (mKat.includes('coal')) return true;
    const masterLokasi = String(mUnit.lokasi || '').toUpperCase();
    if (/(COAL|BATUBARA|\bP1\b|PIT\s*1\b)/i.test(masterLokasi)) return true;
  }

  const jKat = String(j.kategori || j.cat || '').trim().toLowerCase();
  if (jKat.includes('non') || jKat === 'rom') return false;
  if (jKat.includes('coal')) return true;

  const jobLokasi = String(j.lokasi || '').toUpperCase();
  if (/(COAL|BATUBARA|\bP1\b|PIT\s*1\b)/i.test(jobLokasi)) return true;

  const ket = `${j.keterangan || ''} ${j.deskripsi || ''}`.toUpperCase();
  if (/(COAL|BATUBARA|\bP1\b)/i.test(ket)) return true;

  const inWtCoal = (state.watertruckState?.jobs || []).some(wj => {
    if (!wj || wj.cat !== 'coal') return false;
    const wNo = String(wj.noLambung || wj.unit || '').trim().toUpperCase().replace(/[\s\-_]/g, '');
    return wNo === cleanNo;
  });
  if (inWtCoal) return true;

  return false;
}
window.isCoalUnit = isCoalUnit;

function isUnitCoal(noLambung, job) {
  const obj = job || { noLambung };
  return isCoalUnit(obj);
}
window.isUnitCoal = isUnitCoal;

// ============================================================================
// DETEKSI OPPORTUNITY RIWAYAT SELESAI (SCH LT & SCH WT - UNTUK PILL "OPP" & SEARCH)
// Catatan: Opportunity di Dashboard tetap khusus SCH WT (tidak berubah).
// ============================================================================
function isDrillingUnit(j) {
  if (!j) return false;
  const noUnit = String(j.noLambung || j.unit || j.no_lambung || '').trim().toUpperCase();
  const cleanNo = noUnit.replace(/[\s\-_]/g, '');
  const mUnit = (typeof findMasterUnitRecord === 'function' && noUnit) ? findMasterUnitRecord(noUnit) : null;
  const typeUnit = String(j.typeUnit || j.type || j.type_unit || '').trim().toUpperCase();
  const masterType = String(mUnit?.type || mUnit?.type_model || '').trim().toUpperCase();
  const fullType = `${typeUnit} ${masterType}`.toUpperCase();

  if (/(DRIL|D\s*245|D245|DM\s*45|DM45|PV\s*271|PV271|FURUKAWA|SANDVIK)/i.test(fullType)) return true;
  if (/^DM\d+/i.test(cleanNo) || /^DR\d+/i.test(cleanNo) || /^D245/i.test(cleanNo) || /^D24\d/i.test(cleanNo)) return true;
  return false;
}
window.isDrillingUnit = isDrillingUnit;

function _parseOppTimeToMinutes(tStr) {
  if (!tStr) return null;
  const s = String(tStr).trim().replace('.', ':');
  const m = s.match(/^(\d{1,2}):(\d{2})/);
  if (!m) return null;
  const h = parseInt(m[1], 10);
  const min = parseInt(m[2], 10);
  if (isNaN(h) || isNaN(min) || h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

function _doesIntervalOverlapNormalWindow(sMin, eMin, wStart, wEnd) {
  if (sMin <= eMin) {
    return sMin <= wEnd && eMin >= wStart;
  }
  // Job melintasi tengah malam: pecah menjadi [sMin, 1440] dan [0, eMin]
  return (sMin <= wEnd && 1440 >= wStart) || (0 <= wEnd && eMin >= wStart);
}

function _isTimeOverlapOppWindow(sMin, eMin, wStart, wEnd) {
  if (wStart <= wEnd) {
    return _doesIntervalOverlapNormalWindow(sMin, eMin, wStart, wEnd);
  }
  // Jendela melintasi tengah malam (misal 23:55 s/d 01:10 -> [1435, 1440] U [0, 70])
  return _doesIntervalOverlapNormalWindow(sMin, eMin, wStart, 1440) ||
    _doesIntervalOverlapNormalWindow(sMin, eMin, 0, wEnd);
}

function _extractRiwayatExecTimes(j) {
  if (!j) return { start: '', end: '' };
  let start = String(j.jamStart || j.jam_start || j.start || '').trim();
  let end = String(j.jamEnd || j.jam_end || j.finish || j.end || '').trim();
  if ((!start || start === '-' || !end || end === '-') && j.realisasi) {
    const match = String(j.realisasi).trim().match(/(\d{1,2}[:.]\d{2})\s*(?:s\/?d|-)\s*(\d{1,2}[:.]\d{2})/i);
    if (match) {
      if (!start || start === '-') start = match[1].replace('.', ':');
      if (!end || end === '-') end = match[2].replace('.', ':');
    }
  }
  return { start, end };
}

function evaluateRiwayatOpportunity(j) {
  if (!j) return { isOpp: false };

  const cat = String(j.cat || '').toLowerCase().trim();
  const idStr = String(j.id || j.job_id || j.noId || j.no_id || '').toUpperCase().trim();
  const cluster = String(j.cluster || '').toUpperCase().trim();
  const lokasi = String(j.lokasi || '').toUpperCase().trim();
  const jenis = String(j.jenis_pekerjaan || j.typeJob || j.job_type || '').toUpperCase().trim();

  // 1. Wajib Job Schedule (BUKAN Unscheduled / Job Request / Order Lapangan)
  const isUnsch = (typeof isJobAnOrderRequest === 'function' && isJobAnOrderRequest(j)) ||
    idStr.startsWith('WT-REQ') || idStr.startsWith('LT-REQ') ||
    idStr.includes('-REQ-') || idStr.includes('-DIR-') ||
    idStr.startsWith('UNS') || idStr.startsWith('ORD') ||
    cat === 'unscheduled' || cat === 'request';
  if (isUnsch) return { isOpp: false };

  // 2. Wajib berstatus selesai dikerjakan (ACH / ACHIEVED / DONE)
  const st = String(j.status_final || j.status || '').toLowerCase().trim();
  if (!['ach', 'achieved', 'done'].includes(st)) return { isOpp: false };

  // 3. Wajib memiliki Jam Realisasi aktual yang valid
  const { start: tStart, end: tFinish } = _extractRiwayatExecTimes(j);
  if (!tStart || tStart === '-' || !tFinish || tFinish === '-') return { isOpp: false };
  const sMin = _parseOppTimeToMinutes(tStart);
  const eMin = _parseOppTimeToMinutes(tFinish);
  if (sMin === null || eMin === null) return { isOpp: false };

  // 4. Bedakan SCH Water Truck (WT) vs SCH Lubetruck (LT)
  const isExplicitLt = /^(LT-|PLT-|LTJ)/i.test(idStr) ||
    ['small', 'digger', 'aircleaner', 'air_cleaner', 'topup', 'topup_oil', 'top up oil'].includes(cat);
  const armadaUpper = String(j.armada || j.armada_unit || j.wtUnit || j.ltUnit || '').toUpperCase().trim();
  const isWtJob = !isExplicitLt && (
    (typeof isJobWaterTruck === 'function' && isJobWaterTruck(j)) ||
    ['coal', 'rom', 'non_coal', 'wsc', 'wnc'].includes(cat) ||
    idStr.startsWith('WT-') ||
    armadaUpper.startsWith('WT')
  );

  // 5A. ATURAN OPPORTUNITY SCH WT (Washing Coal: Shift 1 11:55–13:10 | Shift 2 23:55–01:10)
  if (isWtJob) {
    if (cat === 'non_coal' || cat === 'wnc' || idStr.includes('-WNC-') || jenis.includes('NON COAL') || jenis.includes('NON-COAL')) {
      return { isOpp: false };
    }
    if (cat === 'rom' || cluster === 'ROM' || cluster.includes('ROM') || lokasi.includes('ROM') || idStr.includes('-ROM-') || idStr.includes('ROM') || jenis.includes('ROM')) {
      return { isOpp: false };
    }
    const isCoalWt = (cat === 'coal' || cat === 'wsc' || idStr.includes('-WSC-') || idStr.startsWith('WT-WSC') || jenis.includes('WASHING COAL') || jenis === 'WSC');
    if (!isCoalWt) return { isOpp: false };

    if (_isTimeOverlapOppWindow(sMin, eMin, 11 * 60 + 55, 13 * 60 + 10)) {
      return { isOpp: true, scope: 'WT', group: 'WT Washing Coal', tooltip: 'Opportunity WT Coal (Shift 1: 11:55–13:10)' };
    }
    if (_isTimeOverlapOppWindow(sMin, eMin, 23 * 60 + 55, 1 * 60 + 10)) {
      return { isOpp: true, scope: 'WT', group: 'WT Washing Coal', tooltip: 'Opportunity WT Coal (Shift 2: 23:55–01:10)' };
    }
    return { isOpp: false };
  }

  // 5B. ATURAN OPPORTUNITY SCH LT (Semua SCH LT: Small Track, Big Digger, Air Cleaner, Top Up Oil)
  // Urutan klasifikasi: 1) UNIT DRILLING -> 2) UNIT COAL BIG DIGGER -> 3) UNIT OB BIG DIGGER & SMALL TRACK
  if (isDrillingUnit(j)) {
    // UNIT DRILLING — Shift 1: 06:00–07:00 | 16:00–16:12 (Sholat Ashar)
    const drillWindows = [
      { s: 6 * 60, e: 7 * 60, label: 'Shift 1: 06:00–07:00' },
      { s: 16 * 60, e: 16 * 60 + 12, label: 'Shift 1: 16:00–16:12 (Sholat Ashar)' }
    ];
    const hit = drillWindows.find(w => _isTimeOverlapOppWindow(sMin, eMin, w.s, w.e));
    return hit
      ? { isOpp: true, scope: 'LT', group: 'LT Unit Drilling', tooltip: `Opportunity LT Drilling (${hit.label})` }
      : { isOpp: false };
  }

  const isBig = (typeof isBigDiggerUnit === 'function') ? isBigDiggerUnit(j) : (cat === 'digger');
  const isCoal = (typeof isCoalUnit === 'function') ? isCoalUnit(j) : false;

  if (isBig && isCoal) {
    // UNIT COAL BIG DIGGER
    // Shift 1: 06:25–06:44 (Bareng WT Coal) | 12:00–13:00 (Restime) | 16:00–16:12 (Sholat Ashar)
    // Shift 2: 20:00–20:12 (Sholat Isya) | 00:00–01:00 (Restime)
    const coalBigWindows = [
      { s: 6 * 60 + 25, e: 6 * 60 + 44, label: 'Shift 1: 06:25–06:44 (Bareng WT Coal)' },
      { s: 12 * 60, e: 13 * 60, label: 'Shift 1: 12:00–13:00 (Restime)' },
      { s: 16 * 60, e: 16 * 60 + 12, label: 'Shift 1: 16:00–16:12 (Sholat Ashar)' },
      { s: 20 * 60, e: 20 * 60 + 12, label: 'Shift 2: 20:00–20:12 (Sholat Isya)' },
      { s: 0, e: 60, label: 'Shift 2: 00:00–01:00 (Restime)' }
    ];
    const hit = coalBigWindows.find(w => _isTimeOverlapOppWindow(sMin, eMin, w.s, w.e));
    return hit
      ? { isOpp: true, scope: 'LT', group: 'LT Coal Big Digger', tooltip: `Opportunity LT Coal Big Digger (${hit.label})` }
      : { isOpp: false };
  }

  // UNIT OB BIG DIGGER & SMALL TRACK
  // Shift 1: 12:00–13:00 (Restime) | 16:00–16:12 (Sholat Ashar)
  // Shift 2: 20:00–20:12 (Sholat Isya) | 00:00–01:00 (Restime)
  const obAndSmallWindows = [
    { s: 12 * 60, e: 13 * 60, label: 'Shift 1: 12:00–13:00 (Restime)' },
    { s: 16 * 60, e: 16 * 60 + 12, label: 'Shift 1: 16:00–16:12 (Sholat Ashar)' },
    { s: 20 * 60, e: 20 * 60 + 12, label: 'Shift 2: 20:00–20:12 (Sholat Isya)' },
    { s: 0, e: 60, label: 'Shift 2: 00:00–01:00 (Restime)' }
  ];
  const hitObSmall = obAndSmallWindows.find(w => _isTimeOverlapOppWindow(sMin, eMin, w.s, w.e));
  if (hitObSmall) {
    const grpLabel = isBig ? 'LT OB Big Digger' : 'LT Small Track';
    return { isOpp: true, scope: 'LT', group: grpLabel, tooltip: `Opportunity ${grpLabel} (${hitObSmall.label})` };
  }

  return { isOpp: false };
}
window.evaluateRiwayatOpportunity = evaluateRiwayatOpportunity;

function isRiwayatOpportunityJob(j) {
  return Boolean(evaluateRiwayatOpportunity(j)?.isOpp);
}
window.isRiwayatOpportunityJob = isRiwayatOpportunityJob;

function matchesRiwayatOpportunitySearch(j, searchVal) {
  const q = String(searchVal || '').toLowerCase().trim();
  if (!q) return false;
  const isOppQuery = (q === 'opp' || q === 'opportunity' || q === 'opp lt' || q === 'opp wt' || q === 'opportunity lt' || q === 'opportunity wt');
  if (!isOppQuery) return false;
  const info = evaluateRiwayatOpportunity(j);
  if (!info || !info.isOpp) return false;
  if (q.endsWith(' lt')) return info.scope === 'LT';
  if (q.endsWith(' wt')) return info.scope === 'WT';
  return true;
}
window.matchesRiwayatOpportunitySearch = matchesRiwayatOpportunitySearch;

// Helper deteksi unit Air Cleaner Coal PC2000, PC1200 / PC1250, dan PC800 / PC850
function isAirCleanerUnitCoalPc2000_1200_800(job) {
  if (!job) return false;
  const noUnit = String(job.noLambung || job.unit || job.no_lambung || '').trim().toUpperCase();
  const cleanNo = noUnit.replace(/[\s\-_]/g, '');
  let fullType = String(job.typeUnit || job.type || job.type_model || '').toUpperCase();

  if (!fullType || fullType === 'UNIT' || fullType === '-' || fullType === 'EXCAVATOR') {
    if (typeof getUnitTypeFromMaster === 'function' && noUnit) {
      fullType = String(getUnitTypeFromMaster(noUnit, '')).toUpperCase();
    }
    if ((!fullType || fullType === 'UNIT') && typeof state !== 'undefined' && Array.isArray(state?.masterUnits)) {
      const mu = state.masterUnits.find(m => {
        const l = (m.lambung || m.no_lambung || m.noLambung || '').trim().toUpperCase();
        return l === noUnit;
      });
      if (mu) {
        fullType = String(mu.type || mu.type_model || '').toUpperCase();
      }
    }
  }

  // Deteksi nomor lambung untuk PC2000, PC1200/PC1250, PC800/PC850
  if (/^E20/i.test(cleanNo) || /^E520/i.test(cleanNo) || /^E2\d{2}/i.test(cleanNo)) return true;
  if (/^E12/i.test(cleanNo) || /^E512/i.test(cleanNo)) return true;
  if (/^E85/i.test(cleanNo) || /^EX85/i.test(cleanNo)) return true;

  // Deteksi tipe model untuk PC2000, PC1200/PC1250, PC800/PC850
  if (/PC\s*(2000|1250|1200|850|800)/i.test(fullType) || /EX\s*(2000|1200)/i.test(fullType)) return true;

  return false;
}
window.isAirCleanerUnitCoalPc2000_1200_800 = isAirCleanerUnitCoalPc2000_1200_800;

function getJobCategoryRule(job) {
  const cat = (job.cat || '').toLowerCase().trim();
  if (cat === 'small') return 'GREASING_SMALL';
  if (cat === 'digger') return 'BIG_DIGGER';
  if (cat === 'aircleaner' || cat === 'air_cleaner') {
    const typeStr = String(job.typeUnit || job.type || job.type_model || '').toUpperCase();
    const noLambungStr = String(job.noLambung || job.unit || job.no_lambung || '').toUpperCase();
    const isPc3000 = /PC\s*3000|PC3000/i.test(typeStr) || (typeof findMasterUnitRecord === 'function' && /PC\s*3000|PC3000/i.test(String(findMasterUnitRecord(noLambungStr)?.type || '')));
    const isCoal = isPc3000 || isCoalUnit(job) || (typeof isAirCleanerUnitCoal === 'function' && isAirCleanerUnitCoal(noLambungStr, typeStr));
    if (isCoal) {
      // ATURAN BARU USER: Unit Coal PC2000, PC1200/PC1250, dan PC800/PC850 dibuat per 5 hari sekali
      if (isAirCleanerUnitCoalPc2000_1200_800(job)) {
        return 'AIR_CLEANER_COAL_5DAYS';
      }
      const isBig = isBigDiggerUnit(job);
      return isBig ? 'AIR_CLEANER_COAL_BIG_DIGGER' : 'AIR_CLEANER_COAL_SMALL_TRACK';
    }
    return 'AIR_CLEANER_NON_COAL';
  }
  if (cat === 'topup' || cat === 'top up oil' || cat === 'topup_oil') return 'TOP_UP_OIL';
  if (cat === 'coal' || cat === 'rom') return 'WASHING_COAL_ROM';
  if (cat === 'non_coal' || cat === 'noncoal') return 'WASHING_NON_COAL';
  return 'GENERAL';
}

/**
 * Memeriksa apakah suatu pekerjaan (job) sudah terkunci kluster & lokasinya.
 * Terkunci jika job sudah ACH, NON ACH, Done, Service, BD, Cancel, atau sudah mulai/dikerjakan (jamStart terisi).
 */
function isJobLockedOrFinished(j) {
  if (!j) return false;
  const s = String(j.status || '').toLowerCase().trim();
  // PENGAMAN MUTLAK: Jadwal yang masih berstatus scheduled (belum dikerjakan) TIDAK BOLEH dianggap locked/finished!
  if (s === 'scheduled') return false;
  if (j.isLocked || j.is_locked) return true;
  if (['ach', 'achieved', 'done', 'service', 'bd', 'non_ach', 'non-ach', 'cancel', 'cancelled'].includes(s)) {
    return true;
  }
  if (j.status_final !== undefined && j.status_final !== null && String(j.status_final).trim() !== '') {
    return true;
  }
  if (j.jamStart && String(j.jamStart).trim() !== '' && String(j.jamStart).trim() !== '-') {
    return true;
  }
  if (j.jam_start && String(j.jam_start).trim() !== '' && String(j.jam_start).trim() !== '-') {
    return true;
  }
  if (Array.isArray(j.fotos) && j.fotos.some(p => p && typeof p === 'string' && p.trim() !== '')) {
    return true;
  }
  return false;
}
window.isJobLockedOrFinished = isJobLockedOrFinished;

/**
 * Helper pencocokan nama personil fleksibel (mengabaikan suffix (TIA), (PPA), (RMC), spasi ganda, case-insensitive)
 */
function isSamePersonName(rawName1, rawName2) {
  if (!rawName1 || !rawName2) return false;
  const clean = (s) => String(s || '').replace(/\s*\(.*?\)/g, '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase().trim();
  const n1 = clean(rawName1);
  const n2 = clean(rawName2);
  if (!n1 || !n2) return false;
  return n1 === n2 || (n1.length >= 4 && (n2.includes(n1) || n1.includes(n2)));
}
window.isSamePersonName = isSamePersonName;

/**
 * DETEKSI KERAS IDENTITAS MANPOWER DARI AKUN LOGIN (NRP & NAMA)
 * Mengidentifikasi armada yang dinaiki MP dan rekan kru (OPT & MP2)
 * berdasarkan akun login aktif (state.currentUser).
 */
function detectActionManpowerProfile(job, overrideShift = null, overrideDate = null) {
  const user = state.currentUser;
  if (!user) return null;

  const userNrp = String(user.nrp || user.nik || '').trim();
  const userNama = String(user.nama || '').trim();
  const userRole = String(user.role || '').toLowerCase();
  const userJabatan = String(user.jabatan || '').toLowerCase();

  // Hanya berlaku jika user yang login adalah personil lapangan (MP / Oilman / Washingman / Operator)
  // atau user yang memiliki penugasan unit armada di roster/master
  const isFieldWorker = ['oilman', 'mp_lt', 'washingman', 'mp_wt', 'operator'].includes(userRole) ||
    userJabatan.includes('oilman') || userJabatan.includes('wash') || userJabatan.includes('mp') ||
    userJabatan.includes('operator') || userJabatan.includes('driver');

  const isWt = (typeof isJobWaterTruck === 'function')
    ? isJobWaterTruck(job)
    : (job && (job.targetType === 'WT' || ['coal', 'rom', 'non_coal'].includes(job.cat) || String(job.id || '').includes('WT') || job.serviceType === 'watertruck'));

  const todayStr = (typeof getEffectiveTodayString === 'function') ? getEffectiveTodayString() : new Date().toISOString().slice(0, 10);
  const execDate = overrideDate || (job ? (job.tanggalRealisasi || job.tanggal_eksekusi || job.tanggal) : '') || todayStr;
  const currentOpShift = (typeof getEffectiveShift === 'function') ? getEffectiveShift() : (state.currentShift || 1);
  const execShift = (overrideShift !== null && overrideShift !== undefined && overrideShift !== '')
    ? Number(overrideShift)
    : (job ? (job.executedShift || job.shift || currentOpShift) : currentOpShift);

  let detectedArmada = '';
  let rosterCluster = '';

  // 1. Cari armada dari Master Roster berdasarkan NRP (Prioritas Tertinggi) atau Nama
  let userRostersTargetDate = [];
  if (Array.isArray(state.masterRoster) && state.masterRoster.length > 0) {
    // Cek record roster pada tanggal target (execDate)
    userRostersTargetDate = state.masterRoster.filter(r => {
      const mNrp = String(r.nrp || r.nik || '').trim();
      const matchUser = (userNrp && mNrp === userNrp) || (typeof isSamePersonName === 'function' ? isSamePersonName(r.nama, userNama) : false);
      if (!matchUser) return false;
      const rDate = String(r.tanggal || '').split('T')[0];
      const eDate = String(execDate || '').split('T')[0];
      return !rDate || !eDate || rDate === eDate;
    });

    if (userRostersTargetDate.length > 0) {
      // MP terdaftar di roster pada tanggal target
      const rTargetWithArmada = userRostersTargetDate.find(r => {
        const matchShift = !r.shift || Number(r.shift) === Number(execShift);
        const valid = (typeof extractValidArmadaFromRoster === 'function') ? extractValidArmadaFromRoster(r) : null;
        return matchShift && Boolean(valid);
      }) || userRostersTargetDate.find(r => {
        const valid = (typeof extractValidArmadaFromRoster === 'function') ? extractValidArmadaFromRoster(r) : null;
        return Boolean(valid);
      });

      if (rTargetWithArmada) {
        detectedArmada = (typeof extractValidArmadaFromRoster === 'function')
          ? extractValidArmadaFromRoster(rTargetWithArmada)
          : String(rTargetWithArmada.unitEfektif || rTargetWithArmada.unit).trim().toUpperCase();
        if (rTargetWithArmada.cluster) {
          rosterCluster = (typeof getParentCluster === 'function') ? getParentCluster(rTargetWithArmada.cluster) : rTargetWithArmada.cluster;
        }
      } else {
        // Status di tanggal target adalah SPARE / tanpa armada:
        // DILARANG KERAS mencari ke tanggal kemarin/lainnya!
        detectedArmada = '-';
        rosterCluster = '-';
      }
    }
  }

  // 2. Fallback via getCurrentUserAssignedUnitAndCluster
  if (!detectedArmada || detectedArmada === '-' || detectedArmada.startsWith('--')) {
    if (typeof getCurrentUserAssignedUnitAndCluster === 'function') {
      const userAssigned = getCurrentUserAssignedUnitAndCluster(isWt);
      const uUnit = String(userAssigned?.unit || '').replace(/\s*\(.*?\)/g, '').trim().toUpperCase();
      if (uUnit && uUnit !== '-' && !uUnit.startsWith('--') && !uUnit.startsWith('SPARE')) {
        detectedArmada = uUnit;
        if (userAssigned.cluster) rosterCluster = (typeof getParentCluster === 'function') ? getParentCluster(userAssigned.cluster) : userAssigned.cluster;
      }
    }
  }

  // 3. Fallback via DOM Dashboard MP (#mp-info-unit)
  if (!detectedArmada || detectedArmada === '-' || detectedArmada.startsWith('--')) {
    const domUnit = document.getElementById('mp-info-unit')?.textContent?.trim().toUpperCase();
    if (domUnit && domUnit !== '-' && !domUnit.startsWith('--') && !domUnit.startsWith('SPARE')) {
      detectedArmada = domUnit;
    }
  }

  // 4. Fallback via masterOperators (HANYA jika belum terdeteksi dan bukan SPARE)
  if ((!detectedArmada || detectedArmada === '-' || detectedArmada.startsWith('--')) && Array.isArray(state.masterOperators)) {
    const opMatch = state.masterOperators.find(o => (userNrp && String(o.nrp).trim() === userNrp) || (typeof isSamePersonName === 'function' ? isSamePersonName(o.nama, userNama) : false));
    if (opMatch && opMatch.unit && opMatch.unit !== '-' && !opMatch.unit.startsWith('SPARE')) {
      detectedArmada = String(opMatch.unit).trim().toUpperCase();
    }
  }

  // 5. Fallback via properti user
  if (!detectedArmada || detectedArmada === '-' || detectedArmada.startsWith('--')) {
    const propUnit = String(user.unit || user.armada || user.unitEfektif || '').replace(/\s*\(.*?\)/g, '').trim().toUpperCase();
    if (propUnit && propUnit !== '-' && !propUnit.startsWith('--') && !propUnit.startsWith('SPARE')) {
      detectedArmada = propUnit;
    }
  }

  detectedArmada = (detectedArmada && detectedArmada !== '-' && !detectedArmada.startsWith('--')) ? detectedArmada : '';

  // Khusus jika user adalah Sugeng Hariyanto dan bekerja pada Water Truck:
  if (!detectedArmada && (typeof isSamePersonName === 'function' ? isSamePersonName(userNama, 'SUGENG HARIYANTO') : userNama.toUpperCase().includes('SUGENG'))) {
    detectedArmada = 'WT2644';
    rosterCluster = 'Utara';
  }

  // Jika bukan field worker dan tidak ada armada yang terdeteksi, return null agar tidak mengintervensi admin
  if (!isFieldWorker && !detectedArmada) {
    return null;
  }

  // Jika status personil terdeteksi SPARE murni di tanggal ini:
  if (detectedArmada === '-' || (!detectedArmada && isFieldWorker && userRostersTargetDate && userRostersTargetDate.length > 0)) {
    return {
      armada: '-',
      cluster: '-',
      opt: '-',
      mp1: userNama,
      mp2: '-',
      shift: execShift,
      tanggal: execDate,
      nrp: userNrp,
      nama: userNama,
      role: userRole,
      isFieldWorker: true,
      isSpare: true
    };
  }

  // Jika field worker tapi tidak ditemukan armadanya di roster, armada default sesuai layanan
  const finalArmada = detectedArmada || (isWt ? 'WT2644' : 'LT2510');
  const finalCluster = rosterCluster || (typeof getArmadaRegisteredCluster === 'function' ? getArmadaRegisteredCluster(finalArmada) : (isWt ? 'Utara' : 'Selatan'));

  // Ambil kru armada untuk OPT dan partner
  const crew = (typeof getPersonnelForArmada === 'function')
    ? getPersonnelForArmada(finalArmada, finalCluster, execShift, execDate)
    : { opt: '-', mp1: '-', mp2: '-' };

  const isOperator = userRole === 'operator' || userJabatan.includes('operator') || userJabatan.includes('driver');

  let opt = crew.opt;
  let mp1 = userNama;
  let mp2 = '-';

  if (isOperator) {
    opt = userNama;
    mp1 = crew.mp1;
    mp2 = crew.mp2;
  } else {
    // User adalah MP (Oilman / Washingman)
    // Pastikan nama user login yang tertera (tambahkan suffix TIA jika ada di user.nama atau di crew.mp1)
    let formattedUserName = userNama;
    if (!formattedUserName.includes('(TIA)') && !formattedUserName.includes('(PPA)') && !formattedUserName.includes('(RMC)')) {
      formattedUserName = `${formattedUserName} (TIA)`;
    }
    mp1 = formattedUserName;

    // MP2 adalah kru pasangan jika ada
    const isCurrentUser = (name) => {
      if (!name || name === '-') return false;
      return (typeof isSamePersonName === 'function') ? isSamePersonName(name, userNama) : (String(name).toLowerCase() === userNama.toLowerCase());
    };
    if (crew.mp1 && crew.mp1 !== '-' && !isCurrentUser(crew.mp1)) {
      mp2 = crew.mp1;
    } else if (crew.mp2 && crew.mp2 !== '-' && !isCurrentUser(crew.mp2)) {
      mp2 = crew.mp2;
    }
  }

  return {
    armada: finalArmada,
    cluster: finalCluster,
    opt: opt || '-',
    mp1: mp1 || userNama,
    mp2: mp2 || '-',
    nrp: userNrp,
    nama: userNama,
    role: userRole,
    isFieldWorker: true
  };
}
window.detectActionManpowerProfile = detectActionManpowerProfile;

/**
 * Otomatis mendeteksi dan menetapkan armada serta personil (Operator, MP1, MP2)
 * berdasarkan akun yang sedang login / mengisi form atau settingan penugasan roster.
 * Mengutamakan akun login Manpower (NRP & Nama) agar data riwayat tidak salah komunikasi.
 */
function autoResolveJobArmadaAndCrew(job, overrideShift = null, overrideDate = null) {
  if (!job) return { armada: '-', opt: '-', mp1: '-', mp2: '-' };

  const isWt = (typeof isJobWaterTruck === 'function')
    ? isJobWaterTruck(job)
    : (job.targetType === 'WT' || ['coal', 'rom', 'non_coal'].includes(job.cat) || String(job.id || '').includes('WT') || job.serviceType === 'watertruck');

  const user = state.currentUser;
  const userRole = String(user?.role || '').toLowerCase();
  const userJabatan = String(user?.jabatan || '').toLowerCase();

  // 1. Tentukan Tanggal & Shift Eksekusi
  const todayStr = (typeof getEffectiveTodayString === 'function') ? getEffectiveTodayString() : new Date().toISOString().slice(0, 10);
  const execDate = overrideDate || job.tanggalRealisasi || job.tanggal_eksekusi || document.getElementById('ach-execution-date')?.value || job.tanggal || todayStr;

  const currentOpShift = (typeof getEffectiveShift === 'function') ? getEffectiveShift() : (state.currentShift || 1);
  const modalShiftVal = document.getElementById('ach-execution-shift')?.value;
  const execShift = (overrideShift !== null && overrideShift !== undefined && overrideShift !== '')
    ? Number(overrideShift)
    : (modalShiftVal ? Number(modalShiftVal) : (job.executedShift || job.shift || currentOpShift));

  // 2. Deteksi Armada
  let detectedArmada = '';

  // Prioritas A: Dropdown atau form modal jika dipilih secara manual oleh user
  const modalLtEl = document.getElementById('ach-lt-custom');
  if (modalLtEl && modalLtEl.value) {
    const val = modalLtEl.value.replace(/\s*\(.*?\)/g, '').trim().toUpperCase();
    if (val && val !== '-' && !val.startsWith('--')) {
      detectedArmada = val;
    }
  }

  // Prioritas B (DETEKSI KERAS AKUN LOGIN MANPOWER DARI NRP / NAMA):
  // Jika yang sedang login adalah Manpower / personil lapangan, ARMADA DARI AKUN LOGIN ADALAH PRIORITAS UTAMA!
  // Mengesampingkan armada rencana/plotting awal agar data riwayat tidak salah mencatat personil/armada.
  const mpProfile = (typeof detectActionManpowerProfile === 'function') ? detectActionManpowerProfile(job, execShift, execDate) : null;
  if (mpProfile) {
    if (mpProfile.isSpare || mpProfile.armada === '-') {
      // Manpower sedang berstatus SPARE / tanpa armada pada tanggal target
      // Jangan timpa dengan armada tanggal lain
    } else if (!detectedArmada && mpProfile.armada) {
      detectedArmada = mpProfile.armada;
      if (!job.cluster && mpProfile.cluster) job.cluster = mpProfile.cluster;
    }
  }

  // Prioritas C: Dari job itu sendiri jika sudah terisi dan valid (untuk Admin / Job yang sudah terkunci)
  if (!detectedArmada || detectedArmada === '-' || detectedArmada.startsWith('--')) {
    const existingJobArmada = (typeof resolveJobArmada === 'function')
      ? resolveJobArmada(job)
      : (job.armada || job.armada_unit || job.armadaUnit || (isWt ? job.wtUnit : job.ltUnit) || '');
    const cleanJobArmada = String(existingJobArmada || '').replace(/\s*\(.*?\)/g, '').trim().toUpperCase();
    if (cleanJobArmada && cleanJobArmada !== '-' && !cleanJobArmada.startsWith('--') && !cleanJobArmada.startsWith('SPARE')) {
      detectedArmada = cleanJobArmada;
    }
  }

  // Prioritas D: Dari Roster Penugasan Akun yang Sedang Login (HANYA tanggal eksekusi, TIDAK BOLEH ambil tanggal lain)
  if ((!detectedArmada || detectedArmada === '-' || detectedArmada.startsWith('--')) && user) {
    const uNrp = String(user.nrp || user.nik || '').trim();
    const uNama = String(user.nama || '').trim();
    if (Array.isArray(state.masterRoster) && state.masterRoster.length > 0) {
      const rToday = state.masterRoster.find(r => {
        const mNrp = String(r.nrp || r.nik || '').trim();
        const matchUser = (uNrp && mNrp === uNrp) || (typeof isSamePersonName === 'function' ? isSamePersonName(r.nama, uNama) : false);
        if (!matchUser) return false;
        const rDate = String(r.tanggal || '').split('T')[0];
        const eDate = String(execDate || '').split('T')[0];
        const matchDate = !rDate || !eDate || rDate === eDate;
        const valid = (typeof extractValidArmadaFromRoster === 'function') ? extractValidArmadaFromRoster(r) : null;
        return matchDate && Boolean(valid);
      });
      if (rToday) {
        detectedArmada = (typeof extractValidArmadaFromRoster === 'function')
          ? extractValidArmadaFromRoster(rToday)
          : String(rToday.unitEfektif || rToday.unit).trim().toUpperCase();
        if (!job.cluster && rToday.cluster) job.cluster = getParentCluster(rToday.cluster);
      }
    }
  }

  // Prioritas E: Dari fungsi getCurrentUserAssignedUnitAndCluster
  if (!detectedArmada || detectedArmada === '-' || detectedArmada.startsWith('--')) {
    if (typeof getCurrentUserAssignedUnitAndCluster === 'function') {
      const userAssigned = getCurrentUserAssignedUnitAndCluster(isWt);
      const uUnit = String(userAssigned?.unit || '').replace(/\s*\(.*?\)/g, '').trim().toUpperCase();
      if (uUnit && uUnit !== '-' && !uUnit.startsWith('--') && !uUnit.startsWith('SPARE')) {
        detectedArmada = uUnit;
      }
    }
  }

  // Prioritas F: Dari elemen DOM Dashboard MP (#mp-info-unit)
  if (!detectedArmada || detectedArmada === '-' || detectedArmada.startsWith('--')) {
    const domUnit = document.getElementById('mp-info-unit')?.textContent?.trim().toUpperCase();
    if (domUnit && domUnit !== '-' && !domUnit.startsWith('--') && !domUnit.startsWith('SPARE')) {
      detectedArmada = domUnit;
    }
  }

  // Prioritas G: Jika masih kosong, cari armada default dari cluster job
  if (!detectedArmada || detectedArmada === '-' || detectedArmada.startsWith('--')) {
    const jCluster = String(job.cluster || (isWt ? 'Tengah' : 'Selatan')).trim();
    if (Array.isArray(state.masterArmada) && state.masterArmada.length > 0) {
      const matchArmada = state.masterArmada.find(a => {
        const aType = String(a.jenis || a.tipe || '').toUpperCase();
        const aNo = String(a.nomor || a.unit || '').toUpperCase();
        const isMatchService = isWt
          ? (aType.includes('WT') || aType.includes('WATER') || aNo.startsWith('WT'))
          : (aType.includes('LT') || aType.includes('LUBE') || aNo.startsWith('LT'));
        if (!isMatchService) return false;
        if (typeof isClusterMatchFilter === 'function') {
          return isClusterMatchFilter(a.cluster, jCluster);
        }
        return String(a.cluster || '').toLowerCase().includes(jCluster.toLowerCase());
      });
      if (matchArmada) {
        detectedArmada = String(matchArmada.nomor || matchArmada.unit || '').trim().toUpperCase();
      }
    }
  }

  // Normalisasi armada akhir
  detectedArmada = (detectedArmada && detectedArmada !== '-' && !detectedArmada.startsWith('--')) ? detectedArmada : '-';

  // 3. Tentukan Cluster
  let cluster = job.cluster || '';
  if (!cluster && detectedArmada !== '-' && typeof getArmadaRegisteredCluster === 'function') {
    cluster = getArmadaRegisteredCluster(detectedArmada);
  }
  if (!cluster) cluster = isWt ? 'Tengah' : 'Selatan';

  // 4. Deteksi Personil (Kru: OPT, MP1, MP2)
  let crew = { opt: '-', mp1: '-', mp2: '-' };
  if (detectedArmada !== '-' && typeof getPersonnelForArmada === 'function') {
    crew = getPersonnelForArmada(detectedArmada, cluster, execShift, execDate);
  }

  // Prioritas Personil: Jika akun login adalah MP lapangan, UTAMAKAN MP1 = NAMA AKUN LOGIN
  let finalOpt = '-';
  let finalMp1 = '-';
  let finalMp2 = '-';

  if (mpProfile && mpProfile.isFieldWorker) {
    finalMp1 = mpProfile.mp1;
    finalOpt = mpProfile.opt;
    finalMp2 = mpProfile.mp2;
  } else {
    const existingOpt = (job.opt && job.opt !== '-' && typeof isDummyPersonnelName === 'function' && !isDummyPersonnelName(job.opt)) ? job.opt : '';
    const existingMp1 = (job.mp1 && job.mp1 !== '-' && typeof isDummyPersonnelName === 'function' && !isDummyPersonnelName(job.mp1)) ? job.mp1 : '';
    const existingMp2 = (job.mp2 && job.mp2 !== '-' && typeof isDummyPersonnelName === 'function' && !isDummyPersonnelName(job.mp2)) ? job.mp2 : '';

    finalOpt = existingOpt || ((typeof isDummyPersonnelName === 'function' && !isDummyPersonnelName(crew.opt)) ? crew.opt : '-');
    finalMp1 = existingMp1 || ((typeof isDummyPersonnelName === 'function' && !isDummyPersonnelName(crew.mp1)) ? crew.mp1 : '-');
    finalMp2 = existingMp2 || ((typeof isDummyPersonnelName === 'function' && !isDummyPersonnelName(crew.mp2)) ? crew.mp2 : '-');

    if (user && user.nama) {
      const uName = String(user.nama).trim().toUpperCase();
      const isOperator = userRole === 'operator' || userJabatan.includes('operator') || userJabatan.includes('driver');
      const isMp = ['oilman', 'mp_lt', 'washingman', 'mp_wt'].includes(userRole) || userJabatan.includes('oilman') || userJabatan.includes('wash') || userJabatan.includes('mp');

      if (isOperator) {
        if (finalOpt === '-' || (typeof isDummyPersonnelName === 'function' && isDummyPersonnelName(finalOpt))) {
          finalOpt = uName;
        }
      } else if (isMp) {
        if (finalMp1 === '-' || (typeof isDummyPersonnelName === 'function' && isDummyPersonnelName(finalMp1))) {
          finalMp1 = uName;
        } else if (finalMp1 !== uName && (finalMp2 === '-' || (typeof isDummyPersonnelName === 'function' && isDummyPersonnelName(finalMp2)))) {
          finalMp2 = uName;
        }
      }
    }
  }

  // Catat jejak audit pengisi job
  if (user && user.nrp) {
    job.action_by_nrp = user.nrp;
    job.action_by_nama = user.nama;
  }

  // 5. Tuliskan kembali ke objek job
  if (detectedArmada !== '-') {
    job.armada = detectedArmada;
    job.armada_unit = detectedArmada;
    job.armadaUnit = detectedArmada;
    if (isWt) {
      job.wtUnit = detectedArmada;
      if (!job.ltUnit || job.ltUnit === detectedArmada) job.ltUnit = '-';
    } else {
      job.ltUnit = detectedArmada;
      if (!job.wtUnit || job.wtUnit === detectedArmada) job.wtUnit = '-';
    }
  }

  if (mpProfile && mpProfile.isFieldWorker) {
    job.opt = finalOpt;
    job.opt_name = finalOpt;
    job.mp1 = finalMp1;
    job.mp2 = finalMp2;
  } else {
    if (finalOpt !== '-') {
      job.opt = finalOpt;
      job.opt_name = finalOpt;
    }
    if (finalMp1 !== '-') {
      job.mp1 = finalMp1;
    }
    if (finalMp2 !== '-') {
      job.mp2 = finalMp2;
    }
  }

  job.shift = execShift;
  job.executedShift = execShift;
  job.tanggalRealisasi = execDate;
  job.tanggal_eksekusi = execDate;

  return {
    armada: detectedArmada,
    opt: finalOpt,
    mp1: finalMp1,
    mp2: finalMp2,
    shift: execShift,
    date: execDate,
    cluster: cluster
  };
}
window.autoResolveJobArmadaAndCrew = autoResolveJobArmadaAndCrew;

/**
 * Koreksi otomatis riwayat job eksekusi Sugeng Hariyanto (WT2644)
 * Mengoreksi job unit E548, E549, E543, E8511 tgl 01/11/2026 yang di-action oleh Sugeng Hariyanto
 * agar tercatat dengan armada aktual WT2644 dan MP Sugeng Hariyanto (TIA).
 */
function repairSpecificSugengHistoryJobs() {
  const targetIds = [
    'WT-WSC-02112026-1-E548-0737',
    'WT-WSC-02112026-1-E549-0736',
    'WT-WSC-02112026-1-E543-0735',
    'WT-WSC-02112026-1-E8511-0735'
  ];
  const targetUnits = ['E548', 'E549', 'E543', 'E8511'];
  const targetDates = new Set(['2026-11-01', '2026-11-02']);

  let driverWt2644 = '-';
  let partnerWt2644 = '-';
  if (typeof getPersonnelForArmada === 'function') {
    const c1 = getPersonnelForArmada('WT2644', 'Utara', 1, '2026-11-01');
    const c2 = getPersonnelForArmada('WT2644', 'Utara', 1, '2026-11-02');
    driverWt2644 = (c1.opt && c1.opt !== '-') ? c1.opt : ((c2.opt && c2.opt !== '-') ? c2.opt : '-');
    partnerWt2644 = (c1.mp2 && c1.mp2 !== '-') ? c1.mp2 : ((c2.mp2 && c2.mp2 !== '-') ? c2.mp2 : '-');
  }

  const patchJob = (j) => {
    if (!j) return false;
    const jId = String(j.id || j.noId || j.no_id || j.job_id || '').trim().toUpperCase();
    const jUnit = String(j.noLambung || j.no_lambung || '').trim().toUpperCase();
    const jDate = String(j.tanggal_eksekusi || j.tanggal_rencana || j.tanggal || j.tanggalRealisasi || '').trim().split('T')[0];
    const isMatchId = Boolean(jId) && targetIds.some(id => jId === id || jId.startsWith(id));
    const isMatchUnit = targetUnits.includes(jUnit) && targetDates.has(jDate) && (
      String(j.status || j.status_final || '').toLowerCase().includes('parkir') ||
      String(j.keterangan || '').toLowerCase().includes('parkir') ||
      String(j.alasanNonAch || '').toLowerCase().includes('parkir')
    );

    if (isMatchId || isMatchUnit) {
      j.armada = 'WT2644';
      j.armada_unit = 'WT2644';
      j.armadaUnit = 'WT2644';
      j.wtUnit = 'WT2644';
      j.ltUnit = '-';
      j.mp1 = 'SUGENG HARIYANTO (TIA)';
      if (driverWt2644 !== '-') {
        j.opt = driverWt2644;
        j.opt_name = driverWt2644;
      }
      j.mp2 = (partnerWt2644 && partnerWt2644 !== '-' && partnerWt2644 !== 'SUGENG HARIYANTO (TIA)') ? partnerWt2644 : '-';
      j.action_by_nama = 'SUGENG HARIYANTO (TIA)';
      return true;
    }
    return false;
  };

  // Normalisasi di memori saja untuk 4 riwayat historis 01-02/11/2026 (0 PATCH DB / 0 Realtime WAL saat boot/reload)
  if (Array.isArray(state.jobHistory)) {
    state.jobHistory.forEach(h => { patchJob(h); });
  }
  if (state.watertruckState && Array.isArray(state.watertruckState.jobs)) {
    state.watertruckState.jobs.forEach(j => { patchJob(j); });
  }
  if (Array.isArray(state._lastFilteredCompletedJobs)) {
    state._lastFilteredCompletedJobs.forEach(j => { patchJob(j); });
  }
}
window.repairSpecificSugengHistoryJobs = repairSpecificSugengHistoryJobs;

/**
 * Koreksi otomatis shift rencana pada riwayat pekerjaan
 * Menjamin shift di kolom Riwayat Selesai selalu mengikuti jadwal (SCH) saat ditetapkan,
 * bukan shift ketika dikerjakan/realisasi di lapangan.
 */
function repairHistoryPlannedShift() {
  if (!Array.isArray(state.jobHistory) || state.jobHistory.length === 0) return;

  // Normalisasi tampilan shift_rencana di memori saja (tanpa memicu PATCH DB massal berulang saat render/filter)
  state.jobHistory.forEach(h => {
    if (!h) return;
    const waktuStr = String(h.waktu_rencana || h.waktu || '').trim();
    if (waktuStr && typeof detectShiftFromTimeString === 'function') {
      const correctShift = detectShiftFromTimeString(waktuStr);
      if (correctShift && Number(h.shift_rencana) !== correctShift) {
        h.shift_rencana = correctShift;
        h.shift = correctShift;
        h.originalShift = correctShift;
      }
    }
  });
}
window.repairHistoryPlannedShift = repairHistoryPlannedShift;

/**
 * Mengunci snapshot histori pekerjaan secara permanen (Snapshot Table)
 */
async function lockJobHistorySnapshot(job, finalStatus, reason = '') {
  if (!job || !job.id) return;

  job.isLocked = true;
  const normFinalStatus = (finalStatus || job.status || 'ACHIEVED').toUpperCase();
  const statusFinal = (normFinalStatus === 'ACH' || normFinalStatus === 'DONE') ? 'ACHIEVED' : ((normFinalStatus === 'NON-ACH' || normFinalStatus === 'NON_ACH') ? 'NON_ACH' : normFinalStatus);

  if (!state.jobHistory) state.jobHistory = [];

  // SKEMA ID ASLI: Format jadwal asli (misal: LT-CAC-25102026-1-D1558)
  // Saat selesai dan pindah ke job_history, ID ditambahkan suffix jam-menit (-HHMM)
  const originalJobId = String(job.id || job.noId || job.no_id || '').trim();
  const isWt = isJobWaterTruck(job);

  let cleanBaseId = originalJobId;
  if (!cleanBaseId || cleanBaseId.startsWith('JOB-') || cleanBaseId.startsWith('TMP-') || !cleanBaseId.includes('-')) {
    const planDate = job.tanggal_rencana || job.originalDate || job.planDate || job.tanggal;
    const planShift = (typeof getCompletedJobPlannedShift === 'function')
      ? getCompletedJobPlannedShift(job)
      : parseInt(job.originalShift || job.shift_rencana || job.shift || 1, 10);
    cleanBaseId = (typeof generateScheduleJobId === 'function')
      ? generateScheduleJobId(job, planDate, planShift, job.washingRound)
      : `${isWt ? 'WT-GRS-' : 'LT-GRS-'}${String(planDate || getEffectiveTodayString()).replace(/-/g, '')}-${planShift}-${String(job.noLambung || 'UNIT').trim().toUpperCase()}`;
  }

  // Tentukan suffix waktu eksekusi -HHMM
  let timeSuffix = '';
  if (job.jamEnd && job.jamEnd !== '-' && job.jamEnd.includes(':')) {
    timeSuffix = '-' + job.jamEnd.replace(':', '').trim();
  } else {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    timeSuffix = '-' + hh + mm;
  }

  let histId = cleanBaseId;
  const alreadyHasTimeSuffix = (typeof stripHistoryTimeSuffix === 'function')
    ? (stripHistoryTimeSuffix(histId) !== histId)
    : /-([01]\d|2[0-3])[0-5]\d$/.test(histId);
  if (!alreadyHasTimeSuffix) {
    histId = histId + timeSuffix;
  }
  const cleanId = histId;

  const existingIdx = state.jobHistory.findIndex(h => {
    if (!h) return false;
    if (h.id === histId || h.job_id === cleanBaseId || h.id === cleanBaseId) return true;
    const hIdStr = String(h.id || '');
    if (hIdStr.startsWith(cleanBaseId + '-')) {
      const suffix = hIdStr.slice(cleanBaseId.length);
      if (/^-([01]\d|2[0-3])[0-5]\d$/.test(suffix)) return true;
    }
    return false;
  });

  // Proteksi Anti-Downgrade: Jika job sudah pernah berstatus ACHIEVED / SERVICE / BREAKDOWN,
  // DILARANG KERAS ditimpa menjadi NON_ACH oleh evaluasi otomatis atau sinkronisasi background!
  if (existingIdx !== -1) {
    const ex = state.jobHistory[existingIdx];
    const exFinal = String(ex.status_final || '').toUpperCase();
    if (['ACHIEVED', 'DONE', 'SERVICE', 'BREAKDOWN', 'PARKIR'].includes(exFinal) && statusFinal === 'NON_ACH') {
      console.warn(`[History Protection] Dilarang downgrade job ${cleanBaseId} dari ${exFinal} ke NON_ACH! Snapshot ditolak.`);
      return;
    }
  }

  // Proteksi Tambahan Lapis Baja: Cek HANYA job yang benar-benar IDENTIK (tabel, kategori, unit, tanggal, shift, & putaran)
  // DILARANG memblokir NON_ACH antar-kategori (misal Small Track vs Air Cleaner / Top Up / Washing) atau antar-shift (S1 vs S2)!
  if (statusFinal === 'NON_ACH') {
    const targetUnit = String(job.noLambung || job.no_lambung || '').trim().toUpperCase();
    const targetDate = String(job.tanggal_rencana || job.originalDate || job.tanggal || getEffectiveTodayString()).trim().split('T')[0];
    const targetShift = (typeof extractShiftFromJob === 'function') ? extractShiftFromJob(job) : (parseInt(job.shift || 1, 10) || 1);
    const normCatKey = (obj, objIsWt) => {
      const idU = String(obj?.id || obj?.job_id || obj?.no_id || '').toUpperCase();
      if (idU.startsWith('LT-CAC') || idU.includes('-CAC-')) return 'aircleaner';
      if (idU.startsWith('LT-TUO') || idU.includes('-TUO-')) return 'topup';
      if (idU.startsWith('WT-WNC') || idU.includes('-WNC-')) return 'non_coal';
      const c = String(obj?.cat || '').toLowerCase().trim();
      if (c === 'air_cleaner' || c === 'cac') return 'aircleaner';
      if (c === 'topup_oil' || c === 'top_up' || c === 'top up oil' || c === 'tuo') return 'topup';
      if (c === 'noncoal' || c === 'wnc') return 'non_coal';
      if (c) return c;
      return objIsWt ? 'coal' : 'small';
    };
    const jCat = normCatKey(job, isWt);
    const jRound = isWt
      ? ((typeof getJobWashingRound === 'function') ? getJobWashingRound(job) : (parseInt(job.washingRound || job.washing_round || (cleanBaseId.includes('-W2') ? 2 : 1), 10) || 1))
      : 1;

    const alreadyDone = Array.isArray(state.jobHistory) && state.jobHistory.some(h => {
      if (!h) return false;
      const hst = String(h.status_final || '').toUpperCase();
      const isDoneSt = ['ACHIEVED', 'DONE', 'SERVICE', 'BREAKDOWN', 'PARKIR'].includes(hst);
      if (!isDoneSt) return false;
      const hIsWt = (typeof isJobWaterTruck === 'function') ? isJobWaterTruck(h) : (String(h.job_type || '').toLowerCase() === 'water' || /^(WT-|PWT-|UNS-WT|WTJ)/i.test(String(h.id || '')));
      if (hIsWt !== isWt) return false;
      const hu = String(h.no_lambung || '').trim().toUpperCase();
      const hd = String(h.tanggal_rencana || h.tanggal_eksekusi || '').trim().split('T')[0];
      if (hu !== targetUnit || hd !== targetDate) return false;
      const hs = (typeof extractShiftFromJob === 'function') ? extractShiftFromJob(h) : (parseInt(h.shift_rencana || h.shift || 1, 10) || 1);
      if (hs !== targetShift) return false;
      const hCat = normCatKey(h, hIsWt);
      if (hCat !== jCat) return false;
      if (isWt) {
        const hRound = (typeof getJobWashingRound === 'function')
          ? getJobWashingRound(h)
          : (parseInt(h.washing_round || h.washingRound || (String(h.id || '').includes('-W2') ? 2 : 1), 10) || 1);
        return hRound === jRound;
      }
      return true;
    });

    if (alreadyDone) {
      console.warn(`[History Protection] Ditolak mutlak pembuatan NON_ACH untuk unit ${targetUnit} (${jCat} S${targetShift}${isWt ? ' W' + jRound : ''}) tgl ${targetDate} karena jadwal identik sudah ACHIEVED/SERVICE!`);
      return;
    }
  }

  // Ambil snapshot eksekusi beku jika job sedang diproses di background queue
  const bgSnapshot = (window._bgJobQueue && (window._bgJobQueue[job.id] || window._bgJobQueue[cleanBaseId] || window._bgJobQueue[originalJobId])) || null;

  // DETEKSI KERAS AKUN LOGIN MANPOWER PADA SNAPSHOT RIWAYAT:
  const mpProfileSnapshot = (typeof detectActionManpowerProfile === 'function')
    ? detectActionManpowerProfile(job, bgSnapshot?.executedShift || job.executedShift || job.shift, job.tanggalRealisasi || job.tanggal)
    : null;

  let finalArmada = '';
  let finalOpt = '';
  let finalMp1 = '';
  let finalMp2 = '';

  if (bgSnapshot?.executedArmada) {
    finalArmada = String(bgSnapshot.executedArmada).replace(/\s*\(.*?\)/g, '').trim().toUpperCase();
    finalOpt = (bgSnapshot.executedOpt || '-').trim();
    finalMp1 = (bgSnapshot.executedMp1 || '-').trim();
    finalMp2 = (bgSnapshot.executedMp2 || '-').trim();
  } else if (mpProfileSnapshot && mpProfileSnapshot.isFieldWorker && mpProfileSnapshot.armada) {
    finalArmada = mpProfileSnapshot.armada;
    finalOpt = mpProfileSnapshot.opt;
    finalMp1 = mpProfileSnapshot.mp1;
    finalMp2 = mpProfileSnapshot.mp2;
  } else {
    finalArmada = String(job.armada || job.ltUnit || job.wtUnit || job.armada_unit || '-').replace(/\s*\(.*?\)/g, '').trim().toUpperCase() || '-';
    finalOpt = (job.opt || job.opt_name || '-').trim();
    finalMp1 = (job.mp1 || '-').trim();
    finalMp2 = (job.mp2 || '-').trim();
  }

  // Deteksi otomatis armada dan personil jika saat ini masih kosong / '-' (misal job service, bd, parkir, atau non ach)
  if (finalArmada === '-' || !finalArmada || finalOpt === '-' || (typeof isDummyPersonnelName === 'function' && isDummyPersonnelName(finalOpt))) {
    const resolved = (typeof autoResolveJobArmadaAndCrew === 'function')
      ? autoResolveJobArmadaAndCrew(job, bgSnapshot?.executedShift || job.executedShift || job.shift, job.tanggalRealisasi || job.tanggal)
      : null;
    if (resolved) {
      if ((finalArmada === '-' || !finalArmada) && resolved.armada && resolved.armada !== '-') {
        finalArmada = resolved.armada;
        job.armada = resolved.armada;
        job.armada_unit = resolved.armada;
        job.armadaUnit = resolved.armada;
        if (isWt) { job.wtUnit = resolved.armada; } else { job.ltUnit = resolved.armada; }
      }
      if ((finalOpt === '-' || (typeof isDummyPersonnelName === 'function' && isDummyPersonnelName(finalOpt))) && resolved.opt && resolved.opt !== '-') {
        finalOpt = resolved.opt;
        job.opt = resolved.opt;
        job.opt_name = resolved.opt;
      }
      if ((finalMp1 === '-' || (typeof isDummyPersonnelName === 'function' && isDummyPersonnelName(finalMp1))) && resolved.mp1 && resolved.mp1 !== '-') {
        finalMp1 = resolved.mp1;
        job.mp1 = resolved.mp1;
      }
      if ((finalMp2 === '-' || (typeof isDummyPersonnelName === 'function' && isDummyPersonnelName(finalMp2))) && resolved.mp2 && resolved.mp2 !== '-') {
        finalMp2 = resolved.mp2;
        job.mp2 = resolved.mp2;
      }
    }
  }
  const finalJamStart = bgSnapshot?.executedJamStart || job.jamStart || job.jam_start || '';
  const finalJamEnd = bgSnapshot?.executedJamEnd || job.jamEnd || job.jam_end || '';

  const jWashingRound = (typeof getJobWashingRound === 'function')
    ? getJobWashingRound(job)
    : (parseInt(job.washingRound || job.washing_round || (cleanBaseId.includes('-W2') ? 2 : 1), 10) || 1);

  const snapshotRecord = {
    id: histId,
    job_id: cleanBaseId,
    no_id: histId,
    no_lambung: job.noLambung || job.no_lambung || 'UNIT',
    type_unit: job.typeUnit || job.type_unit || 'Unit',
    cat: job.cat || 'small',
    washing_round: jWashingRound,
    washingRound: jWashingRound,
    job_type: (/^(LT-|PLT-|UNS-LT|LTJ)/i.test(cleanBaseId) || /^(LT-|PLT-|UNS-LT|LTJ)/i.test(cleanId))
      ? 'lube'
      : ((isWt || /^(WT-|PWT-|UNS-WT|WTJ)/i.test(cleanBaseId) || /^(WT-|PWT-|UNS-WT|WTJ)/i.test(cleanId) || job.targetType === 'WT') ? 'water' : 'lube'),
    tanggal_rencana: job.originalDate || job.original_date || job.tanggal_rencana || job.planDate || job.tanggal,
    shift_rencana: (typeof getCompletedJobPlannedShift === 'function')
      ? getCompletedJobPlannedShift(job)
      : parseInt(job.originalShift || job.shift_rencana || job.shift || 1, 10),
    executed_shift: parseInt(bgSnapshot?.executedShift || job.executedShift || 1, 10),
    shift_eksekusi: parseInt(bgSnapshot?.executedShift || job.executedShift || 1, 10),
    waktu_rencana: job.waktu || job.waktu_rencana || '07:00 s/d 07:15',
    cluster: job.cluster || 'Selatan',
    lokasi: job.lokasi || 'Pit Area',
    armada_unit: finalArmada,
    opt_name: finalOpt,
    mp1: finalMp1,
    mp2: finalMp2,
    tanggal_eksekusi: job.tanggalRealisasi || job.tanggal_eksekusi || job.tanggal || getEffectiveTodayString(),
    jam_start: finalJamStart,
    jam_end: finalJamEnd,
    durasi: (typeof calculateDurationRaw === 'function') ? (calculateDurationRaw(finalJamStart, finalJamEnd) || job.durasi || null) : (job.durasi || null),
    hm_start: (job.hmStart !== null && job.hmStart !== undefined && job.hmStart !== '') ? parseFloat(job.hmStart) : ((job.hmStop !== null && job.hmStop !== undefined && job.hmStop !== '') ? parseFloat(job.hmStop) : null),
    hm_end: (job.hmEnd !== null && job.hmEnd !== undefined && job.hmEnd !== '') ? parseFloat(job.hmEnd) : ((job.hmReady !== null && job.hmReady !== undefined && job.hmReady !== '') ? parseFloat(job.hmReady) : null),
    hm_stop: job.hmStop || job.hmStart || null,
    hm_ready: job.hmReady || job.hmEnd || null,
    hm_unit: job.hmUnit || null,
    ada_operator: job.adaOperator || 'Ya',
    unit_turun: job.unitTurun || 'Ya',
    unit_swing: job.unitSwing || 'Ya',
    status_final: statusFinal,
    keterangan: (typeof formatTopUpAchKeterangan === 'function')
      ? formatTopUpAchKeterangan({ ...job, status_final: statusFinal }, reason || job.keterangan || '')
      : (reason || job.keterangan || ''),
    non_ach_category: job.nonAchCategory || job.non_ach_category || 'Operasional',
    non_ach_reason: (statusFinal === 'NON_ACH' || statusFinal === 'PENDING' || statusFinal === 'CANCEL')
      ? (reason || job.alasanNonAch || job.non_ach_reason || '')
      : (job.alasanNonAch || ''),
    deskripsi: (job.deskripsi && !job.deskripsi.startsWith('[SERVICE]') && !job.deskripsi.includes('oli Engine') && job.deskripsi !== job.keterangan) ? job.deskripsi : (job.deskripsiAwal || job.requestedJob || ''),
    deskripsiAwal: job.deskripsiAwal || job.deskripsi || '',
    requestedJob: job.requestedJob || job.requested_job || '',
    pemesan: job.namaPemesan || job.pemesan || '',
    kondisi: job.kondisi || '',
    serviceNotes: job.serviceNotes || (job.status === 'service' ? (job.keterangan || '') : ''),
    fotos: Array.isArray(job.fotos) ? [...job.fotos] : [],
    created_at: new Date().toISOString()
  };

  // [Audit Log Ingestion] Snapshot identik sudah ada -> lewati (tanpa tulis lokal & tanpa upsert cloud)
  if (existingIdx !== -1) {
    const ex = state.jobHistory[existingIdx];
    if (ex && String(ex.status_final || '') === String(snapshotRecord.status_final || '') &&
      String(ex.keterangan || '') === String(snapshotRecord.keterangan || '') &&
      String(ex.non_ach_reason || '') === String(snapshotRecord.non_ach_reason || '') &&
      String(ex.jam_start || '') === String(snapshotRecord.jam_start || '') &&
      String(ex.jam_end || '') === String(snapshotRecord.jam_end || '') &&
      (Array.isArray(ex.fotos) ? ex.fotos.length : 0) === (Array.isArray(job.fotos) ? job.fotos.length : 0)) {
      return;
    }
  }

  if (!Array.isArray(job.fotos) || job.fotos.length === 0) {
    try {
      const sRaw = safeStorage.getItem('SE_JOB_FOTOS_' + (job.id || '')) ||
        safeStorage.getItem('SE_JOB_FOTOS_' + cleanBaseId) ||
        safeStorage.getItem('SE_JOB_FOTOS_' + cleanId);
      if (sRaw) {
        const p = JSON.parse(sRaw);
        if (Array.isArray(p) && p.length > 0) {
          job.fotos = p;
          snapshotRecord.fotos = p;
        }
      }
    } catch (e) { }
  }

  if (Array.isArray(job.fotos) && job.fotos.length > 0) {
    safeStorage.setItem('SE_JOB_FOTOS_' + cleanId, JSON.stringify(job.fotos));
    safeStorage.setItem('SE_JOB_FOTOS_' + cleanBaseId, JSON.stringify(job.fotos));
    if (job.id && job.id !== cleanId && job.id !== cleanBaseId) {
      safeStorage.setItem('SE_JOB_FOTOS_' + job.id, JSON.stringify(job.fotos));
    }
  }

  if (existingIdx !== -1) {
    state.jobHistory[existingIdx] = snapshotRecord;
  } else {
    state.jobHistory.unshift(snapshotRecord);
  }
  if (typeof invalidateClosedHistoryIndex === 'function') invalidateClosedHistoryIndex();
  if (typeof safeSaveJobHistoryToStorage === 'function') safeSaveJobHistoryToStorage();

  // Bersihkan job dari antrean lokal (baik unscheduled maupun scheduled)
  const origId = String(job.id || '');
  if (state.unscheduledLtJobs) state.unscheduledLtJobs = state.unscheduledLtJobs.filter(j => String(j.id) !== origId && String(j.id) !== cleanBaseId && String(j.id) !== cleanId);
  if (state.unscheduledWtJobs) state.unscheduledWtJobs = state.unscheduledWtJobs.filter(j => String(j.id) !== origId && String(j.id) !== cleanBaseId && String(j.id) !== cleanId);
  if (state.lubetruckState?.jobs) state.lubetruckState.jobs = state.lubetruckState.jobs.filter(j => String(j.id) !== origId && String(j.id) !== cleanBaseId && String(j.id) !== cleanId);
  if (state.watertruckState?.jobs) state.watertruckState.jobs = state.watertruckState.jobs.filter(j => String(j.id) !== origId && String(j.id) !== cleanBaseId && String(j.id) !== cleanId);
  if (window.globalDataCache) {
    window.globalDataCache.jobs?.delete(origId);
    window.globalDataCache.jobs?.delete(cleanBaseId);
    window.globalDataCache.jobs?.delete(cleanId);
    window.globalDataCache.orderRequests?.delete(origId);
  }

  // Kunci ke Supabase tabel job_history (atau tabel split job_history_lt / job_history_wt)
  if (state.supabaseClient && window._supabaseHasJobHistory !== false) {
    try {
      const isExplicitLtHist = (/^(LT-|PLT-|UNS-LT|LTJ)/i.test(cleanBaseId) || /^(LT-|PLT-|UNS-LT|LTJ)/i.test(cleanId));
      const isWtHist = isExplicitLtHist
        ? false
        : (isWt || /^(WT-|PWT-|UNS-WT|WTJ)/i.test(cleanBaseId) || /^(WT-|PWT-|UNS-WT|WTJ)/i.test(cleanId) || job.targetType === 'WT' || snapshotRecord.job_type === 'water');
      const targetHistTable = isWtHist ? 'job_history_wt' : 'job_history_lt';

      const histPayload = {
        id: cleanId,
        no_lambung: snapshotRecord.no_lambung,
        type_unit: snapshotRecord.type_unit,
        cat: snapshotRecord.cat,
        job_type: snapshotRecord.job_type,
        tanggal_rencana: snapshotRecord.tanggal_rencana,
        shift_rencana: snapshotRecord.shift_rencana,
        waktu_rencana: snapshotRecord.waktu_rencana,
        cluster: snapshotRecord.cluster,
        lokasi: snapshotRecord.lokasi,
        armada_unit: snapshotRecord.armada_unit,
        opt_name: snapshotRecord.opt_name,
        mp1: snapshotRecord.mp1,
        mp2: snapshotRecord.mp2,
        tanggal_eksekusi: snapshotRecord.tanggal_eksekusi,
        jam_start: snapshotRecord.jam_start,
        jam_end: snapshotRecord.jam_end,
        durasi: snapshotRecord.durasi,
        hm_start: snapshotRecord.hm_start,
        hm_end: snapshotRecord.hm_end,
        status_final: snapshotRecord.status_final,
        keterangan: snapshotRecord.keterangan,
        non_ach_category: snapshotRecord.non_ach_category,
        non_ach_reason: snapshotRecord.non_ach_reason,
        // ATURAN ULTRA-LOW EGRESS: Jangan pernah mengirim string base64 (data:image/) ke Supabase!
        // Hanya kirim URL cloud permanen (Google Drive http:// atau https://)
        fotos: (Array.isArray(snapshotRecord.fotos) ? snapshotRecord.fotos : [])
          .filter(f => f && typeof f === 'string' && (f.startsWith('http://') || f.startsWith('https://'))),
        created_at: snapshotRecord.created_at
      };
      // Kolom washing_round hanya ada pada job_history_wt (hindari 4xx/retry berulang pada Log Ingestion)
      if (isWtHist && !window._supaHistMissingWashingRound) {
        histPayload.washing_round = snapshotRecord.washing_round || snapshotRecord.washingRound || (cleanBaseId.includes('-W2') ? 2 : 1);
      }
      if (window._supaHistMissingHmCols) {
        delete histPayload.hm_start;
        delete histPayload.hm_end;
      }

      // Upsert dengan Primary Key 'id' (karena kolom redundan job_id dihapus sesuai permintaan)
      let { error } = await state.supabaseClient.from(targetHistTable).upsert(histPayload, { onConflict: 'id' });
      if (error && (/washing_round/i.test(error.message || '') || error.code === '42703' || error.code === 'PGRST204')) {
        if (/washing_round/i.test(error.message || '')) {
          window._supaHistMissingWashingRound = true;
          if (typeof savePersistedSchemaFlag === 'function') savePersistedSchemaFlag('NO_WASHING_ROUND');
        }
        delete histPayload.washing_round;
        const resNoRound = await state.supabaseClient.from(targetHistTable).upsert(histPayload, { onConflict: 'id' });
        if (!resNoRound.error) error = null;
      }
      if (error && (/hm_start/i.test(error.message || '') || /hm_end/i.test(error.message || '') || error.code === '42703' || error.code === 'PGRST204')) {
        window._supaHistMissingHmCols = true;
        if (typeof savePersistedSchemaFlag === 'function') savePersistedSchemaFlag('NO_HM_COLS');
        delete histPayload.hm_start;
        delete histPayload.hm_end;
        const resFallback = await state.supabaseClient.from(targetHistTable).upsert(histPayload, { onConflict: 'id' });
        if (!resFallback.error) error = null;
      }
      if (error) {
        // Kompatibilitas jika constraint database masih menggunakan job_id
        histPayload.job_id = cleanBaseId || cleanId;
        const resJobId = await state.supabaseClient.from(targetHistTable).upsert(histPayload, { onConflict: 'job_id' });
        if (!resJobId.error) {
          error = null;
        } else {
          // Fallback langsung update baris yang sudah ada
          const resUpdate = await state.supabaseClient.from(targetHistTable).update(histPayload).or(`id.eq.${cleanId},job_id.eq.${cleanId},id.eq.${cleanBaseId},job_id.eq.${cleanBaseId}`);
          if (!resUpdate.error) error = null;
        }
      }
      if (error && (error.code === 'PGRST205' || error.code === '42P01')) {
        // Fallback jika database belum migrasi ke tabel split
        const fb = await state.supabaseClient.from('job_history').upsert(histPayload, { onConflict: 'id' });
        error = fb.error;
      }

      if (error) {
        console.warn('[Snapshot History Lock Warn]', error.message);
      } else {
        window._supabaseHasJobHistory = true;
        console.log('[Snapshot History Locked OK]', histId, '->', targetHistTable);

        // ATURAN PENGGUNA: Setelah tercatat di job_history, HAPUS dari tabel jobs aktif (jobs_lt / jobs_wt) yang sesuai di Supabase & di RAM lokal
        const candidateDeleteIds = Array.from(new Set([
          cleanBaseId,
          originalJobId,
          cleanId,
          histId,
          job && job.id,
          job && job.noId,
          job && job.no_id
        ].filter(Boolean).map(String)));

        if (candidateDeleteIds.length > 0) {
          try {
            const targetActiveTable = (typeof isJobWaterTruck === 'function' ? isJobWaterTruck(job) : isWtHist) ? 'jobs_wt' : 'jobs_lt';
            await state.supabaseClient.from(targetActiveTable).delete().in('id', candidateDeleteIds);
            window._recentlyClearedActiveJobIds = window._recentlyClearedActiveJobIds || new Map();
            const clearedAt = Date.now();
            candidateDeleteIds.forEach(cid => window._recentlyClearedActiveJobIds.set(String(cid), clearedAt));
            console.log('[Supabase Move Job OK] Berhasil memindahkan ke ' + targetHistTable + ' dan menghapus ID aktif dari ' + targetActiveTable + ':', candidateDeleteIds);
          } catch (delEx) { }
          if (typeof _jobSyncQueue !== 'undefined') {
            candidateDeleteIds.forEach(id => _jobSyncQueue.delete(id));
          }
        }
        if (typeof emitJobClosedBroadcast === 'function') {
          emitJobClosedBroadcast(snapshotRecord, candidateDeleteIds, isWtHist);
        }

        // Hapus juga job selesai dari antrean jadwal aktif di memori frontend (jobs_lt / jobs_wt)
        if (state.lubetruckState && Array.isArray(state.lubetruckState.jobs)) {
          state.lubetruckState.jobs = state.lubetruckState.jobs.filter(j =>
            !candidateDeleteIds.includes(String(j.id)) &&
            !candidateDeleteIds.includes(String(j.noId)) &&
            !candidateDeleteIds.includes(String(j.no_id))
          );
        }
        if (state.watertruckState && Array.isArray(state.watertruckState.jobs)) {
          state.watertruckState.jobs = state.watertruckState.jobs.filter(j =>
            !candidateDeleteIds.includes(String(j.id)) &&
            !candidateDeleteIds.includes(String(j.noId)) &&
            !candidateDeleteIds.includes(String(j.no_id))
          );
        }
        if (window.globalDataCache && window.globalDataCache.jobs) {
          candidateDeleteIds.forEach(id => window.globalDataCache.jobs.delete(id));
        }
        if (typeof safeStorage !== 'undefined') {
          try {
            if (state.lubetruckState?.jobs) safeStorage.setItem('SE_LT_JOBS', JSON.stringify(state.lubetruckState.jobs.slice(-300)));
            if (state.watertruckState?.jobs) safeStorage.setItem('SE_WT_JOBS', JSON.stringify(state.watertruckState.jobs.slice(-300)));
          } catch (e) { }
        }
      }
    } catch (err) {
      console.warn('[Snapshot History Exception]', err);
    }
  }
}
window.lockJobHistorySnapshot = lockJobHistorySnapshot;

/**
 * Menghitung Siklus 3 Hari Big Digger Otomatis Berdasarkan Tanggal / Hari Awal
 * Pola A: Minggu & Rabu
 * Pola B: Senin & Kamis
 * Pola C: Selasa & Sabtu
 * Jumat: Libur Operasi (dialihkan ke Sabtu / Pola C)
 */
function getDiggerCycleFromDate(dateStr) {
  if (!dateStr) return { pattern: 'POLA_C', name: 'Pola C (Selasa & Sabtu)', days: 'Selasa & Sabtu', dayOfWeek: 2, dayName: 'Selasa', isFriday: false, desc: 'Pola C (Selasa & Sabtu)' };
  const d = (typeof parseDateString === 'function') ? parseDateString(dateStr) : new Date(dateStr);
  const dayOfWeek = d.getDay(); // 0 = Sun, 1 = Mon, 2 = Tue, 3 = Wed, 4 = Thu, 5 = Fri, 6 = Sat
  const dayNames = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  const dayName = dayNames[dayOfWeek] || 'Hari';

  if (dayOfWeek === 0 || dayOfWeek === 3) {
    return {
      pattern: 'POLA_A',
      name: 'Pola A (Minggu & Rabu)',
      days: 'Minggu & Rabu',
      dayOfWeek,
      dayName,
      isFriday: false,
      desc: 'Hari ' + dayName + ' terdeteksi ? Siklus Pola A (Minggu & Rabu)'
    };
  } else if (dayOfWeek === 1 || dayOfWeek === 4) {
    return {
      pattern: 'POLA_B',
      name: 'Pola B (Senin & Kamis)',
      days: 'Senin & Kamis',
      dayOfWeek,
      dayName,
      isFriday: false,
      desc: 'Hari ' + dayName + ' terdeteksi ? Siklus Pola B (Senin & Kamis)'
    };
  } else if (dayOfWeek === 2 || dayOfWeek === 6) {
    return {
      pattern: 'POLA_C',
      name: 'Pola C (Selasa & Sabtu)',
      days: 'Selasa & Sabtu',
      dayOfWeek,
      dayName,
      isFriday: false,
      desc: 'Hari ' + dayName + ' terdeteksi ? Siklus Pola C (Selasa & Sabtu)'
    };
  } else {
    // Hari Jumat (dayOfWeek === 5) -> Libur Operasi
    return {
      pattern: 'POLA_C',
      name: 'Jumat Libur Operasi (Dialihkan ke Sabtu)',
      days: 'Selasa & Sabtu',
      dayOfWeek,
      dayName,
      isFriday: true,
      desc: 'Hari Jumat Libur Operasi Big Digger (Operasi berikutnya: Sabtu - Pola C)'
    };
  }
}
window.getDiggerCycleFromDate = getDiggerCycleFromDate;

function updateDiggerCycleInAddModal(dateStr) {
  const targetDate = dateStr || document.getElementById('add-job-tanggal')?.value || (typeof getEffectiveTodayString === 'function' ? getEffectiveTodayString() : new Date().toISOString().slice(0, 10));
  const info = getDiggerCycleFromDate(targetDate);
  const patternSelect = document.getElementById('add-job-pattern');
  const patternBadge = document.getElementById('add-job-pattern-badge');
  const patternDesc = document.getElementById('add-job-pattern-desc');

  if (patternSelect) {
    patternSelect.value = info.pattern;
  }
  if (patternBadge) {
    if (info.isFriday) {
      patternBadge.className = 'px-2 py-0.5 rounded-lg bg-rose-100 text-rose-800 font-extrabold text-[10px] border border-rose-200';
      patternBadge.textContent = 'Libur Jumat';
    } else {
      patternBadge.className = 'px-2 py-0.5 rounded-lg bg-amber-200 text-amber-900 font-extrabold text-[10px] border border-amber-300';
      patternBadge.textContent = 'Pola ' + info.name.split(' ')[0] + ' ' + info.name.split(' ')[1];
    }
  }
  if (patternDesc) {
    if (info.isFriday) {
      patternDesc.textContent = '⚠️ Peringatan: Hari Jumat seluruh armada Big Digger libur operasi. Jadwal operasi siklus dialihkan ke hari Sabtu (Pola C).';
    } else {
      patternDesc.textContent = 'Berdasarkan tanggal ' + targetDate + ' (' + info.dayName + '), unit otomatis dijadwalkan pada hari ' + info.days + ' (Jumat Libur).';
    }
  }
}
window.updateDiggerCycleInAddModal = updateDiggerCycleInAddModal;

function handleDateChangeInAddModal(newDate) {
  const cat = document.getElementById('add-job-cat')?.value;
  if (cat === 'digger') {
    updateDiggerCycleInAddModal(newDate);
  }
  const curArmada = document.getElementById('add-job-lt')?.value || document.getElementById('add-job-armada-search')?.value || '';
  if (curArmada && typeof handleArmadaSelectChange === 'function') {
    handleArmadaSelectChange(curArmada);
  }
}
window.handleDateChangeInAddModal = handleDateChangeInAddModal;

/**
 * Membentuk jadwal 1 bulan penuh (auto-fill 30/31 hari) sesuai aturan frekuensi pekerjaan
 */
function getScheduleCategoryKey(cat, isWt = false) {
  const c = String(cat || '').toLowerCase().trim();
  if (c === 'aircleaner' || c === 'air_cleaner') return 'aircleaner';
  if (c === 'topup' || c === 'topup_oil') return 'topup';
  if (c === 'digger') return 'digger';
  if (c === 'small') return 'small';
  if (c === 'non_coal' || c === 'noncoal') return 'noncoal';
  if (c === 'rom') return 'rom';
  return isWt ? 'coal' : 'small';
}
window.getScheduleCategoryKey = getScheduleCategoryKey;

/**
 * Generator ID Baku Job Terjadwal (LT & WT) Sesuai Permintaan Pengguna:
 * Format: {prefix}-{typeCode}-{tgl_DDMMYYYY}-{shift}-{no_lambung}{washing_round}
 * Contoh:
 * - LT-CAC-24102026-1-D1521 (Clean Air Cleaner)
 * - LT-GRS-24102026-1-D85146 (Greasing Small)
 * - LT-GRS-24102026-1-EX2168 (Greasing Big Digger)
 * - LT-TUO-24102026-1-D8589 (Top Up Oil)
 * - WT-WSC-24102026-1-DT101 (Washing Coal & Washing ROM)
 * - WT-WNC-24102026-1-DT102 (Washing Non-Coal)
 * - WT-WNC-24102026-1-DT102-W2 (Washing Non-Coal Putaran 2)
 */
function generateScheduleJobId(job, targetDate = null, shift = null, washingRound = null) {
  if (!job) return 'JOB-' + Date.now();
  const isWt = (job.targetType === 'WT' || ['coal', 'rom', 'non_coal', 'noncoal'].includes(job.cat) || (job.wtUnit && job.wtUnit !== '-'));
  const prefix = isWt ? 'WT' : 'LT';

  let typeCode = 'GRS';
  const c = String(job.cat || '').toLowerCase().trim();
  const lok = String(job.lokasi || job.cluster || '').toLowerCase();
  const arm = String(job.armada || job.wtUnit || job.armada_unit || '').toUpperCase();
  const rawExistingId = String(job.id || job.job_id || job.noId || job.no_id || '').toUpperCase();
  if (isWt) {
    // Utamakan membaca No ID (WNC vs WSC) dan pastikan kategori 'non_coal' TIDAK pernah masuk ke kondisi 'coal' (WSC)
    if (rawExistingId.startsWith('WT-WNC') || rawExistingId.includes('-WNC-') ||
      c === 'non_coal' || c === 'noncoal' || c === 'wnc' || c.includes('non_coal') || c.includes('noncoal') || c.includes('non coal')) {
      typeCode = 'WNC';
    } else {
      // Unit Coal dan Unit ROM keduanya resmi menggunakan kode ID WSC sesuai instruksi pengguna
      typeCode = 'WSC';
    }
  } else {
    if (rawExistingId.startsWith('LT-CAC') || rawExistingId.includes('-CAC-') || c === 'aircleaner' || c === 'clean air cleaner' || c === 'air cleaner') typeCode = 'CAC';
    else if (rawExistingId.startsWith('LT-TUO') || rawExistingId.includes('-TUO-') || c === 'topup' || c === 'top up oil' || c === 'topup_oil') typeCode = 'TUO';
    else typeCode = 'GRS';
  }

  // Format tanggal: DDMMYYYY (contoh: 25102026)
  let tglStr = String(targetDate || job.tanggalRealisasi || job.tanggal || (typeof getEffectiveTodayString === 'function' ? getEffectiveTodayString() : '2026-10-26')).trim();
  let cleanDate = '';
  if (tglStr.includes('-')) {
    const parts = tglStr.split('T')[0].split('-');
    if (parts.length === 3) {
      cleanDate = `${parts[2].padStart(2, '0')}${parts[1].padStart(2, '0')}${parts[0]}`;
    }
  } else if (tglStr.includes('/')) {
    const parts = tglStr.split('/');
    if (parts.length === 3) {
      cleanDate = `${parts[0].padStart(2, '0')}${parts[1].padStart(2, '0')}${parts[2]}`;
    }
  }
  if (!cleanDate || cleanDate.length !== 8) {
    cleanDate = tglStr.replace(/[^0-9]/g, '').slice(0, 8);
  }
  if (!cleanDate || cleanDate.length < 8) {
    cleanDate = '26102026';
  }

  const shiftPart = (shift !== null && shift !== undefined)
    ? (parseInt(shift, 10) || 1)
    : ((typeof extractShiftFromJob === 'function') ? extractShiftFromJob(job) : (parseInt(job.shift || job.shift_rencana, 10) || 1));
  const cleanLambung = String(job.noLambung || job.no_lambung || job.kodeUnit || job.unit || 'UNIT').trim().toUpperCase().replace(/[^A-Z0-9]/g, '') || 'UNIT';
  let round = parseInt(washingRound !== null && washingRound !== undefined ? washingRound : (job.washingRound !== undefined ? job.washingRound : job.washing_round), 10);
  if (isNaN(round) && typeof extractRoundFromJob === 'function') {
    round = extractRoundFromJob(job);
  } else if (isNaN(round) && typeof getJobWashingRound === 'function') {
    round = getJobWashingRound(job);
  }
  const rawIdStr = String(job.id || job.job_id || job.noId || job.no_id || '').toUpperCase();
  if (rawIdStr.includes('-W2-') || rawIdStr.endsWith('-W2') || rawIdStr.includes('_W2')) {
    round = 2;
  }
  const roundPart = (isWt && round === 2) ? '-W2' : '';

  return `${prefix}-${typeCode}-${cleanDate}-${shiftPart}-${cleanLambung}${roundPart}`;
}
window.generateScheduleJobId = generateScheduleJobId;

/**
 * Batch Upsert Job ke Cloud Supabase langsung ke tabel fisik (jobs_lt & jobs_wt)
 * Menghilangkan error 'cannot insert into view jobs' sehingga seluruh job greasing,
 * digger, topup, dan washing 100% tersimpan aman di Supabase dan tidak hilang saat refresh!
 */
async function batchUpsertJobsToSupabase(batchRows) {
  if (!state.supabaseClient || !Array.isArray(batchRows) || batchRows.length === 0) return { error: null };

  const isBatchWtRow = (r) => {
    const uid = String(r?.id || '').toUpperCase();
    if (/^(LT-|PLT-|UNS-LT|LTJ)/i.test(uid)) return false;
    if (/^(WT-|PWT-|UNS-WT|WTJ)/i.test(uid)) return true;
    return r?.job_type === 'sch_wt' || r?.job_type === 'unsch_wt' || r?.job_type === 'water' || ['coal', 'rom', 'non_coal', 'noncoal'].includes(String(r?.cat || '').toLowerCase().trim());
  };
  const ltRows = batchRows.filter(r => !isBatchWtRow(r));
  const wtRows = batchRows.filter(r => isBatchWtRow(r));

  let err = null;
  if (ltRows.length > 0) {
    const resLt = await state.supabaseClient.from('jobs_lt').upsert(ltRows, { onConflict: 'id' });
    if (resLt?.error) {
      console.warn('[batchUpsertJobsToSupabase LT Error]', resLt.error.message);
      err = resLt.error;
    }
  }
  if (wtRows.length > 0) {
    const resWt = await state.supabaseClient.from('jobs_wt').upsert(wtRows, { onConflict: 'id' });
    if (resWt?.error) {
      console.warn('[batchUpsertJobsToSupabase WT Error]', resWt.error.message);
      err = err || resWt.error;
    }
  }

  if (!err) {
    console.log(`[batchUpsertJobsToSupabase OK] ${batchRows.length} jobs tersinkronisasi ke cloud (LT: ${ltRows.length}, WT: ${wtRows.length}).`);
    if (typeof emitBatchSyncBroadcast === 'function') {
      if (ltRows.length > 0) emitBatchSyncBroadcast('jobs_lt', ltRows);
      if (wtRows.length > 0) emitBatchSyncBroadcast('jobs_wt', wtRows);
    }
  }
  return { error: err };
}
window.batchUpsertJobsToSupabase = batchUpsertJobsToSupabase;
function generateMonthlySchedule(baseJob, targetMonthStr, masterUnits = []) {
  const todayStr = getEffectiveTodayString();
  const currentMonthKey = todayStr.slice(0, 7);
  const targetMonth = targetMonthStr || (baseJob.tanggal ? baseJob.tanggal.slice(0, 7) : currentMonthKey);
  const [yearStr, monthStr] = targetMonth.split('-');
  const year = parseInt(yearStr, 10);
  const month = parseInt(monthStr, 10);
  const daysInMonth = new Date(year, month, 0).getDate();

  const rule = getJobCategoryRule(baseJob);
  const baseDate = baseJob.tanggal || todayStr;
  const baseDayOfWeek = parseDateString(baseDate).getDay(); // 0 = Sun
  const baseDayNum = parseDateString(baseDate).getDate();
  const todayDayNum = parseDateString(todayStr).getDate();

  const generatedJobs = [];
  // Autogenerate 1 bulan: jika ditentukan baseDayNum (misal tgl kemarin atau tgl tertentu), mulai dari baseDayNum
  let startDay = baseDayNum || 1;
  startDay = Math.max(1, Math.min(daysInMonth, startDay));

  for (let day = startDay; day <= daysInMonth; day++) {
    const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const dayOfWeek = parseDateString(dateStr).getDay();

    let shouldInclude = false;

    switch (rule) {
      case 'GREASING_SMALL':
        // 1x sehari (Daily) -> auto-fill seluruh 30/31 hari
        shouldInclude = true;
        break;

      case 'BIG_DIGGER': {
        // Siklus per 3 hari: Pola A (Sun & Wed), Pola B (Mon & Thu), Pola C (Tue & Sat). Jumat Libur.
        let pattern = baseJob.pattern || 'AUTO';
        if (pattern === 'AUTO') {
          const detectedCycle = (typeof getDiggerCycleFromDate === 'function')
            ? getDiggerCycleFromDate(baseDate)
            : { pattern: 'POLA_C' };
          pattern = detectedCycle.pattern;
        }

        if (dayOfWeek === 5) {
          shouldInclude = false; // Jumat Libur Operasi
        } else if (pattern === 'POLA_A' && (dayOfWeek === 0 || dayOfWeek === 3)) {
          shouldInclude = true;
        } else if (pattern === 'POLA_B' && (dayOfWeek === 1 || dayOfWeek === 4)) {
          shouldInclude = true;
        } else if (pattern === 'POLA_C' && (dayOfWeek === 2 || dayOfWeek === 6)) {
          shouldInclude = true;
        }
        break;
      }

      case 'AIR_CLEANER_COAL_5DAYS':
      case 'AIR_CLEANER_COAL_BIG_DIGGER':
      case 'AIR_CLEANER_COAL_SMALL_TRACK':
      case 'AIR_CLEANER_COAL':
      case 'AIR_CLEANER_NON_COAL': {
        // Sesuai instruksi admin: SCH Air Cleaner diisi manual per tanggal (tanpa auto-generate 1 bulan), seperti Top Up Oil
        shouldInclude = (dateStr === baseDate);
        break;
      }

      case 'TOP_UP_OIL': {
        // Sesuai instruksi pengguna: Top Up Oil menerapkan interval 7 hari sekali (per week sekali).
        if (dayOfWeek === baseDayOfWeek) {
          shouldInclude = true;
        }
        break;
      }

      case 'WASHING_COAL_ROM': {
        // Washing Coal & ROM: Duplikat ke seluruh hari dalam sebulan
        shouldInclude = true;
        break;
      }

      case 'WASHING_NON_COAL': {
        // Sesuai permintaan pengguna: interval 7 hari sekali (per week sekali).
        // Misal hari ini Senin maka Senin depan SCH-nya baru muncul kembali (dayOfWeek === baseDayOfWeek).
        if (dayOfWeek === baseDayOfWeek) {
          shouldInclude = true;
        }
        break;
      }

      default:
        shouldInclude = (dateStr === baseDate);
        break;
    }

    if (shouldInclude) {
      const isWt = (baseJob.targetType === 'WT' || baseJob.cat === 'coal' || baseJob.cat === 'rom' || baseJob.cat === 'non_coal');
      const cleanLambung = (baseJob.noLambung || 'UNIT').trim().toUpperCase();
      const shift = parseInt(baseJob.shift || 1, 10);
      const idPrefix = isWt ? 'WT-SCH-' : 'LT-SCH-';
      const roundSuffix = (isWt && parseInt(baseJob.washingRound, 10) === 2) ? '-W2' : '';
      const catKey = (typeof getScheduleCategoryKey === "function") ? getScheduleCategoryKey(baseJob.cat, isWt) : (isWt ? "coal" : "small");
      const jobId = (typeof generateScheduleJobId === 'function') ? generateScheduleJobId(baseJob, dateStr, shift, baseJob.washingRound) : `${idPrefix}${dateStr.replace(/-/g, '')}-${cleanLambung}-${catKey}-S${shift}${roundSuffix}`;

      // Otomatis tentukan armada & personil roster untuk tanggal dan shift tersebut
      const assignedArmada = baseJob.ltUnit || baseJob.armada || '-';
      const crew = (typeof getPersonnelForArmada === 'function')
        ? getPersonnelForArmada(assignedArmada, baseJob.cluster || 'Selatan', shift, dateStr)
        : { opt: baseJob.opt || '-', mp1: baseJob.mp1 || '-', mp2: baseJob.mp2 || '-' };

      const newJob = {
        ...baseJob,
        id: jobId,
        tanggal: dateStr,
        shift: shift,
        status: 'scheduled',
        isPending: false,
        carryCount: 0,
        originalDate: dateStr,
        armada: assignedArmada,
        ltUnit: isWt ? '-' : assignedArmada,
        wtUnit: isWt ? assignedArmada : '-',
        opt: crew.opt || baseJob.opt || '-',
        mp1: crew.mp1 || baseJob.mp1 || '-',
        mp2: crew.mp2 || baseJob.mp2 || '-',
        keterangan: baseJob.keterangan || '',
        fotos: []
      };
      generatedJobs.push(newJob);
    }
  }

  return generatedJobs;
}
window.generateMonthlySchedule = generateMonthlySchedule;

function openAdminEditModal(jobId) {
  const job = findJobById(jobId);
  if (!job) {
    showToast('Job tidak ditemukan!', 'error');
    return;
  }
  const idEl = document.getElementById('edit-job-id');
  const waktuEl = document.getElementById('edit-waktu');
  const lambungEl = document.getElementById('edit-no-lambung');
  const lokasiEl = document.getElementById('edit-lokasi');
  const clusterEl = document.getElementById('edit-cluster');
  const ketEl = document.getElementById('edit-keterangan');

  const isLocked = (typeof isJobLockedOrFinished === 'function') && isJobLockedOrFinished(job);
  if (idEl) idEl.value = job.id;
  if (waktuEl) waktuEl.value = job.waktu || '07:00 s/d 07:15';
  if (lambungEl) lambungEl.value = job.noLambung || '';
  if (lokasiEl) {
    lokasiEl.value = job.lokasi || '';
    lokasiEl.disabled = isLocked;
    lokasiEl.title = isLocked ? 'Lokasi terkunci karena job sudah selesai / dikerjakan' : '';
  }
  if (clusterEl) {
    clusterEl.value = (typeof getParentCluster === 'function' ? getParentCluster(job.cluster) : job.cluster) || 'Selatan';
    clusterEl.disabled = isLocked;
    clusterEl.title = isLocked ? 'Kluster terkunci karena job sudah selesai / dikerjakan' : '';
  }
  if (ketEl) ketEl.value = job.keterangan || '';

  if (typeof updateEditJobTimePresets === 'function') {
    const cat = job.cat || (job.serviceType ? 'unscheduled' : 'small');
    updateEditJobTimePresets(cat, job.shift || 1, job.washingRound || 1);
  }
  toggleModal('modal-admin-edit', true);
}

function extractLambungFromId(jobId) {
  if (!jobId || typeof jobId !== 'string') return '';
  const s = String(jobId).trim();
  const m1 = s.match(/^[A-Z]{2}-[A-Z0-9]+-\d{8}-\d-([A-Z0-9]+?)(?:-\d{2,4})?$/i);
  if (m1 && m1[1]) return m1[1].toUpperCase();
  const m2 = s.match(/(?:REQ-\d+-|-(?:1|2)-)([A-Z0-9]+?)(?:-\d{2,4})?$/i);
  if (m2 && m2[1]) return m2[1].toUpperCase();
  const m3 = s.match(/WT-SCH-\d{8}-([A-Z0-9]+?)-S\d/i);
  if (m3 && m3[1]) return m3[1].toUpperCase();
  const m4 = s.match(/-([A-Z0-9]{2,10})(?:-\d{2,4})?$/i);
  if (m4 && m4[1] && !['SCH', 'REQ', 'COAL', 'ROM'].includes(m4[1].toUpperCase())) return m4[1].toUpperCase();
  return '';
}
window.extractLambungFromId = extractLambungFromId;

async function saveAdminJobEdit() {
  const id = document.getElementById('edit-job-id')?.value;
  const waktu = document.getElementById('edit-waktu')?.value?.trim();
  const noLambung = document.getElementById('edit-no-lambung')?.value?.trim().toUpperCase();
  const clusterInp = document.getElementById('edit-cluster')?.value;
  const lokasi = document.getElementById('edit-lokasi')?.value?.trim().toUpperCase();
  const keterangan = document.getElementById('edit-keterangan')?.value?.trim();

  const job = findJobById(id);
  if (!job) {
    showToast('Job tidak ditemukan!', 'error');
    return;
  }

  if (!noLambung) {
    showToast('Nomor lambung unit wajib diisi!', 'warning');
    return;
  }

  const isLocked = (typeof isJobLockedOrFinished === 'function') && isJobLockedOrFinished(job);

  job.waktu = waktu || job.waktu;
  const detectedShift = (typeof detectShiftFromTimeString === 'function') ? detectShiftFromTimeString(job.waktu) : null;
  if (detectedShift) {
    job.shift = detectedShift;
  }
  job.noLambung = noLambung;
  job.no_lambung = noLambung;
  job.keterangan = keterangan !== undefined ? keterangan : job.keterangan;
  job.typeUnit = getUnitTypeFromMaster(noLambung, job.typeUnit || 'Unit');

  if (!isLocked) {
    const prevCluster = job.cluster;
    const effectiveCluster = clusterInp || ((typeof deriveClusterFromLocation === 'function') ? deriveClusterFromLocation(lokasi, job.cluster) : job.cluster);
    const prevParent = (typeof getParentCluster === 'function') ? getParentCluster(prevCluster) : String(prevCluster || '').trim();
    const nextParent = (typeof getParentCluster === 'function') ? getParentCluster(effectiveCluster) : String(effectiveCluster || '').trim();
    const isClusterMoved = Boolean(prevParent && nextParent && prevParent.toLowerCase() !== nextParent.toLowerCase());
    if (isClusterMoved) {
      job.armada = '-';
      job.ltUnit = '-';
      job.wtUnit = '-';
      job.armadaUnit = '-';
      job.armada_unit = '-';
      job.opt = '-';
      job.opt_name = '-';
      job.mp1 = '-';
      job.mp2 = '-';
    }
    const nowIso = new Date().toISOString();
    job.cluster = effectiveCluster;
    job.lokasi = lokasi || job.lokasi;
    job.updatedAt = nowIso;
    job.updated_at = nowIso;
    if (window.globalDataCache && window.globalDataCache.jobs && job.id) {
      window.globalDataCache.jobs.set(String(job.id), job);
    }
    if (typeof safeSaveTrimmedJobsToStorage === 'function') {
      safeSaveTrimmedJobsToStorage();
    }
    if (state.supabaseClient && typeof syncJobToSupabase === 'function') {
      syncJobToSupabase(job);
    }
    // Flush langsung ke tabel fisik agar tidak terpotong bila user segera refresh halaman (<350ms)
    if (state.supabaseClient && job.id) {
      try {
        const isWtAdmin = (typeof isJobWaterTruck === 'function')
          ? isJobWaterTruck(job)
          : (String(job.id || '').toUpperCase().startsWith('WT') || job.targetType === 'WT' || ['coal', 'rom', 'non_coal'].includes(String(job.cat || '').toLowerCase()));
        const targetTbl = isWtAdmin ? 'jobs_wt' : 'jobs_lt';
        const directPayload = {
          waktu_rencana: job.waktu,
          shift: job.shift || 1,
          keterangan: job.keterangan || '',
          cluster: job.cluster,
          lokasi: job.lokasi,
          updated_at: nowIso
        };
        if (isClusterMoved) {
          directPayload.armada_unit = '-';
          directPayload.opt_name = '-';
          directPayload.mp1 = '-';
          directPayload.mp2 = '-';
        }
        const { error: directErr } = await state.supabaseClient
          .from(targetTbl)
          .update(directPayload)
          .eq('id', String(job.id));
        if (directErr) {
          console.warn('[saveAdminJobEdit direct update error]', directErr.message || directErr);
        }
      } catch (eDirect) {
        console.warn('[saveAdminJobEdit direct update exception]', eDirect);
      }
    }

    // Sinkronkan serentak ke Data Master Populasi Unit & SELURUH jadwal unit ini (Shift 1, Shift 2, dll)
    if (typeof propagateUnitLocationAndCluster === 'function' && noLambung) {
      await propagateUnitLocationAndCluster(noLambung, effectiveCluster, lokasi, true, isClusterMoved, job.id);
    } else if (typeof syncMasterUnitLocation === 'function' && noLambung) {
      await syncMasterUnitLocation(noLambung, effectiveCluster, lokasi);
    }
    if (typeof renderMasterUnitsTable === 'function') {
      renderMasterUnitsTable();
    }
  } else {
    console.log(`[saveAdminJobEdit] Job ${id} terkunci (ACH/NON-ACH/Selesai). Kluster & Lokasi tetap dipertahankan.`);
  }

  toggleModal('modal-admin-edit', false);
  showToast(`Perubahan jadwal unit ${noLambung} berhasil disimpan!${isLocked ? ' (Kluster & Lokasi tetap terkunci)' : ''}`, 'success');
  notifyDataChanged({ source: 'admin_edit', jobId: id });
}

function formatIndonesianDateWithDay(dateStr) {
  if (!dateStr) return '';
  try {
    const parts = dateStr.split('-');
    if (parts.length === 3) {
      const d = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
      return d.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    }
    return dateStr;
  } catch (e) {
    return dateStr;
  }
}

function getJobArmadaName(job, isWt = false) {
  if (!job) return '-';
  const wtFlag = Boolean(isWt || job.targetType === 'WT' || ['coal', 'rom', 'non_coal'].includes(job.cat) || String(job.id || '').startsWith('WT'));
  const candidates = wtFlag
    ? [job.wtUnit, job.unitWt, job.armada, job.armada_unit, job.armadaUnit, job.ltUnit]
    : [job.ltUnit, job.armada, job.armada_unit, job.armadaUnit, job.wtUnit, job.unitWt];
  const valid = candidates.find(u => {
    if (!u || typeof u !== 'string') return false;
    const s = u.trim().toUpperCase();
    return s !== '' && s !== '-' && !s.startsWith('--') && !s.includes('DIISI');
  });
  return valid ? valid.trim().toUpperCase() : '-';
}
window.getJobArmadaName = getJobArmadaName;

function isArmadaAssigned(job) {
  if (!job) return false;
  return getJobArmadaName(job) !== '-';
}
window.isArmadaAssigned = isArmadaAssigned;

function isDummyPersonnelName(val) {
  if (!val || typeof val !== 'string') return true;
  const s = val.trim().toLowerCase();
  return s === '' || s === '-' || s === '--' ||
    s.includes('operator lapangan') ||
    s.includes('mp lapangan') ||
    s.includes('personil lapangan');
}
window.isDummyPersonnelName = isDummyPersonnelName;

let _masterRosterIdxCache = null;
function invalidateMasterRosterIndex() {
  window._masterRosterMutationSeq = (window._masterRosterMutationSeq || 0) + 1;
  _masterRosterIdxCache = null;
}
window.invalidateMasterRosterIndex = invalidateMasterRosterIndex;

function _buildMasterRosterRowSig(r) {
  if (!r) return '';
  return `${r.nama || ''}|${r.jenis || ''}|${r.unit || ''}|${r.unitEfektif || ''}|${r.unit_efektif || ''}|${r.tanggal || ''}|${r.shift || ''}|${r.kodeShift || ''}|${r.kode_shift || ''}`;
}

function getMasterRosterIndex(roster) {
  const len = roster.length;
  const seq = window._masterRosterMutationSeq || 0;
  const firstSig = len > 0 ? _buildMasterRosterRowSig(roster[0]) : '';
  const midSig = len > 0 ? _buildMasterRosterRowSig(roster[len >> 1]) : '';
  const lastSig = len > 0 ? _buildMasterRosterRowSig(roster[len - 1]) : '';

  if (
    _masterRosterIdxCache &&
    _masterRosterIdxCache.ref === roster &&
    _masterRosterIdxCache.len === len &&
    _masterRosterIdxCache.seq === seq &&
    _masterRosterIdxCache.firstSig === firstSig &&
    _masterRosterIdxCache.midSig === midSig &&
    _masterRosterIdxCache.lastSig === lastSig
  ) {
    return _masterRosterIdxCache;
  }

  const byJenisUnit = new Map();
  const byJenisUnitDate = new Map();
  const hasNormDateFn = (typeof normalizeDateStr === 'function');

  for (let i = 0; i < len; i++) {
    const r = roster[i];
    if (!r) continue;
    const rJenis = String(r.jenis || '').trim();
    if (rJenis !== 'OM' && rJenis !== 'WM' && rJenis !== 'OPT') continue;

    const k = String(r.kodeShift || r.kode_shift || '').trim().toUpperCase();
    if (k === 'OOFF' || k === 'CCUTI' || k === 'OFF' || k === 'CUTI' || k.includes('OFF') || k.includes('CUTI')) continue;

    const uNorm1 = r.unit ? String(r.unit).toUpperCase().replace(/[^A-Z0-9]/g, '') : '';
    const uNorm2 = r.unitEfektif ? String(r.unitEfektif).toUpperCase().replace(/[^A-Z0-9]/g, '') : '';
    const uNorm3 = r.unit_efektif ? String(r.unit_efektif).toUpperCase().replace(/[^A-Z0-9]/g, '') : '';
    const unitKeys = [];
    if (uNorm1) unitKeys.push(uNorm1);
    if (uNorm2 && uNorm2 !== uNorm1) unitKeys.push(uNorm2);
    if (uNorm3 && uNorm3 !== uNorm1 && uNorm3 !== uNorm2) unitKeys.push(uNorm3);
    if (unitKeys.length === 0) continue;

    const rawDt = r.tanggal ? String(r.tanggal) : '';
    const normDt = (rawDt && hasNormDateFn) ? normalizeDateStr(rawDt) : rawDt;

    for (let j = 0; j < unitKeys.length; j++) {
      const juKey = `${rJenis}|${unitKeys[j]}`;
      let list = byJenisUnit.get(juKey);
      if (!list) {
        list = [];
        byJenisUnit.set(juKey, list);
      }
      list.push(r);

      if (rawDt) {
        const judKey1 = `${juKey}|${rawDt}`;
        let dList1 = byJenisUnitDate.get(judKey1);
        if (!dList1) {
          dList1 = [];
          byJenisUnitDate.set(judKey1, dList1);
        }
        dList1.push(r);
      }
      if (normDt && normDt !== rawDt) {
        const judKey2 = `${juKey}|${normDt}`;
        let dList2 = byJenisUnitDate.get(judKey2);
        if (!dList2) {
          dList2 = [];
          byJenisUnitDate.set(judKey2, dList2);
        }
        dList2.push(r);
      }
    }
  }

  _masterRosterIdxCache = {
    ref: roster,
    len,
    seq,
    firstSig,
    midSig,
    lastSig,
    byJenisUnit,
    byJenisUnitDate,
    resultCache: new Map()
  };
  return _masterRosterIdxCache;
}

function getPersonnelForArmada(armadaUnit, cluster = 'Selatan', shift = null, tanggal = '') {
  const cleanArmada = (armadaUnit || '').replace(/\s*\(.*?\)/g, '').trim().toUpperCase();
  if (!cleanArmada || cleanArmada === '-' || cleanArmada.startsWith('--')) {
    return { opt: '-', mp1: '-', mp2: '-' };
  }

  // Tentukan shift target: gunakan parameter shift jika ada, atau sinkronkan dengan shift operasional saat ini
  const targetShift = (shift !== null && shift !== undefined && shift !== '')
    ? Number(shift)
    : (typeof getEffectiveShift === 'function' ? getEffectiveShift() : (state.currentShift || 1));

  const isWt = cleanArmada.startsWith('WT');
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const calendarToday = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const effectiveToday = (typeof getEffectiveTodayString === 'function') ? getEffectiveTodayString() : calendarToday;
  const targetDate = tanggal || effectiveToday;
  const normTargetDate = (typeof normalizeDateStr === 'function' && targetDate) ? normalizeDateStr(targetDate) : targetDate;
  const cleanArmadaNorm = cleanArmada.replace(/[^A-Z0-9]/g, '');

  const roster = state.masterRoster || [];
  const rosterIdx = getMasterRosterIndex(roster);
  const memoKey = `${cleanArmadaNorm}|${targetShift}|${targetDate}|${calendarToday}|${effectiveToday}`;
  const cachedRes = rosterIdx.resultCache.get(memoKey);
  if (cachedRes) {
    return { opt: cachedRes.opt, mp1: cachedRes.mp1, mp2: cachedRes.mp2 };
  }

  // Daftar tanggal kandidat pencarian (tanggal target, tanggal kalender saat ini, dan tanggal operasional)
  const candidateDates = [...new Set([targetDate, normTargetDate, calendarToday, effectiveToday].filter(Boolean))];

  let defaultOpt = '-';
  let defaultMp1 = '-';
  let defaultMp2 = '-';

  // Cari dari data Master Roster terindeks O(1)
  try {
    const targetJenis = isWt ? 'WM' : 'OM';

    const normMatch = (unitVal) => {
      if (!unitVal) return false;
      const uNorm = String(unitVal).toUpperCase().replace(/[^A-Z0-9]/g, '');
      return uNorm === cleanArmadaNorm;
    };

    const shiftMatch = (rShift, rKodeShift) => {
      let sNum = Number(rShift);
      const rawCode = String(rKodeShift || '').trim().toUpperCase();
      if (!sNum && rawCode) {
        if (rawCode.startsWith('N') || rawCode === 'NS' || rawCode === 'NIGHT') sNum = 2;
        else if (rawCode.startsWith('D') || rawCode === 'DS' || rawCode === 'DAY') sNum = 1;
      }
      if (rawCode.startsWith('D') && targetShift === 1) return true;
      if (rawCode.startsWith('N') && targetShift === 2) return true;
      if (!sNum) return true;
      return sNum === targetShift;
    };

    // 1. Cari MP1 & MP2 aktif dari Roster yang bertugas pada armada/unit ini
    let matchedMp = [];
    const mpPrefix = `${targetJenis}|${cleanArmadaNorm}`;
    for (const dt of candidateDates) {
      const bucket = rosterIdx.byJenisUnitDate.get(`${mpPrefix}|${dt}`);
      if (!bucket || bucket.length === 0) continue;
      for (let i = 0; i < bucket.length; i++) {
        const r = bucket[i];
        if (!shiftMatch(r.shift, r.kodeShift || r.kode_shift)) continue;
        if (!matchedMp.some(m => m.nama === r.nama)) {
          matchedMp.push(r);
        }
      }
      if (matchedMp.length >= 2) break;
    }

    // Fallback jika belum lengkap di tanggal kandidat: cari tanpa batasan tanggal dengan WAJIB filter targetShift!
    if (matchedMp.length === 0) {
      const allMpBucket = rosterIdx.byJenisUnit.get(mpPrefix);
      if (allMpBucket && allMpBucket.length > 0) {
        matchedMp = allMpBucket.filter(r => shiftMatch(r.shift, r.kodeShift || r.kode_shift));
      }
    }

    if (matchedMp.length >= 2) {
      defaultMp1 = matchedMp[0].nama;
      defaultMp2 = matchedMp[1].nama;
    } else if (matchedMp.length === 1) {
      defaultMp1 = matchedMp[0].nama;
    }

    // 2. Cari OPT dari Roster yang bertugas pada armada/unit ini (unitEfektif atau unit batangan)
    let optCandidates = [];
    const optPrefix = `OPT|${cleanArmadaNorm}`;
    for (const dt of candidateDates) {
      const bucket = rosterIdx.byJenisUnitDate.get(`${optPrefix}|${dt}`);
      if (!bucket || bucket.length === 0) continue;
      const found = bucket.filter(r => shiftMatch(r.shift, r.kodeShift || r.kode_shift));
      if (found.length > 0) {
        optCandidates = found;
        break;
      }
    }

    // Fallback tahap 3 OPT: WAJIB tetap filter targetShift & hanya OPT dari Roster!
    if (optCandidates.length === 0) {
      const allOptBucket = rosterIdx.byJenisUnit.get(optPrefix);
      if (allOptBucket && allOptBucket.length > 0) {
        optCandidates = allOptBucket.filter(r => shiftMatch(r.shift, r.kodeShift || r.kode_shift));
      }
    }

    // Prioritas kandidat OPT: unitEfektif (misal spare aktif pengganti), lalu unit batangan
    const matchedOpt = optCandidates.find(r => normMatch(r.unitEfektif) || normMatch(r.unit_efektif))
      || optCandidates.find(r => normMatch(r.unit))
      || null;

    if (matchedOpt && matchedOpt.nama) {
      defaultOpt = matchedOpt.nama;
    }
    // Bebas kontak produksi: Sesuai instruksi pengguna, dilarang fallback ke masterOperators!
  } catch (err) {
    console.warn('[Roster Lookup Error]', err);
  }

  const resObj = {
    opt: defaultOpt,
    mp1: defaultMp1,
    mp2: defaultMp2
  };
  if (rosterIdx.resultCache.size >= 1500) rosterIdx.resultCache.clear();
  rosterIdx.resultCache.set(memoKey, resObj);
  return { opt: resObj.opt, mp1: resObj.mp1, mp2: resObj.mp2 };
}

function renderArmadaCell(job, isWt = false) {
  const isAdmin = isAdminOrPlanner();
  const assigned = isArmadaAssigned(job);
  const armadaName = assigned ? getJobArmadaName(job, isWt) : '-';

  if (isAdmin) {
    return `
      <button type="button" onclick="openQuickArmadaSelector('${job.id}', '${assigned ? armadaName : ''}', ${isWt})" class="inline-flex items-center space-x-1 px-1.5 py-0.5 rounded-lg ${assigned ? (isWt ? 'bg-cyan-50 hover:bg-cyan-100 text-cyan-800 border border-cyan-200' : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200') : 'bg-slate-100 hover:bg-slate-200 text-slate-400 border border-slate-200'} font-mono font-bold text-[9px] md:text-[9.5px] transition shadow-2xs" title="${assigned ? 'Klik untuk ganti armada' : 'Klik untuk tentukan armada'}">
        <span>${armadaName}</span>
        <svg class="w-2 h-2 ${assigned ? (isWt ? 'text-cyan-600' : 'text-emerald-600') : 'text-slate-400'}" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M19 9l-7 7-7-7"></path></svg>
      </button>
    `;
  } else {
    if (assigned) {
      return `<span class="font-mono font-bold ${isWt ? 'text-cyan-800' : 'text-emerald-800'} text-[9px] md:text-[9.5px]">${armadaName}</span>`;
    }
    return `<span class="text-slate-300 font-bold text-[9px] md:text-[9.5px]">-</span>`;
  }
}
window.renderArmadaCell = renderArmadaCell;

function renderArmadaOnlyCell(job, isWt = false) {
  const isAdmin = isAdminOrPlanner();
  const assigned = isArmadaAssigned(job);
  const armadaName = assigned ? getJobArmadaName(job, isWt) : '-';

  if (isAdmin) {
    return `
      <button type="button" onclick="openQuickArmadaSelector('${job.id}', '${assigned ? armadaName : ''}', ${isWt})" class="inline-flex items-center justify-center px-1.5 py-0.5 rounded-lg ${assigned ? (isWt ? 'bg-cyan-50 hover:bg-cyan-100 text-cyan-800 border border-cyan-200' : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200') : 'bg-slate-100 hover:bg-slate-200 text-slate-400 border border-slate-200'} font-mono font-bold text-[9px] md:text-[9.5px] transition shadow-2xs truncate max-w-full" title="${assigned ? 'Klik untuk ganti armada' : 'Klik untuk tentukan armada'}">
        <span>${armadaName}</span>
      </button>
    `;
  } else {
    if (assigned) {
      return `<span class="inline-block px-1.5 py-0.5 rounded-lg font-mono font-bold ${isWt ? 'text-cyan-800 bg-cyan-50/90 border border-cyan-200' : 'text-emerald-800 bg-emerald-50/90 border border-emerald-200'} text-[9px] md:text-[9.5px] shadow-2xs">${armadaName}</span>`;
    }
    return `<span class="text-slate-300 font-bold text-[9px] md:text-[9.5px]">-</span>`;
  }
}
window.renderArmadaOnlyCell = renderArmadaOnlyCell;

function isDailyRollingCategory(cat, job) {
  const c = String(cat || (job && job.cat) || '').toLowerCase().trim();
  return ['digger', 'aircleaner', 'air_cleaner', 'topup', 'topup_oil'].includes(c);
}
window.isDailyRollingCategory = isDailyRollingCategory;

function getEffectiveShiftForJob(job) {
  if (!job) return 1;
  const isDaily = isDailyRollingCategory(job.cat, job);
  const s = String(job.status || '').toLowerCase().trim();
  const isFinished = ['ach', 'achieved', 'done', 'non_ach', 'non-ach', 'service', 'bd', 'breakdown', 'cancel', 'cancelled'].includes(s) || (job.status_final !== undefined && job.status_final !== null && String(job.status_final).trim() !== '');

  // Jika kategori sistem hari (Big Digger, Air Cleaner, Top Up Oil, Washing Non Coal) dan job belum actioned/selesai:
  // Jam 05:00 - 17:00 => Shift 1, Jam 17:00 - 05:00 => Shift 2
  if (isDaily && !isFinished) {
    const hour = new Date().getHours();
    return (hour >= 5 && hour < 17) ? 1 : 2;
  }
  return Number(job.shift) || 1;
}
window.getEffectiveShiftForJob = getEffectiveShiftForJob;

function renderPersonnelCell(job) {
  if (!isArmadaAssigned(job)) {
    return `<div class="text-center font-bold text-slate-300 text-[11.5px]">-</div>`;
  }

  const isWt = (job.targetType === 'WT' || ['coal', 'rom', 'non_coal'].includes(job.cat) || String(job.id || '').startsWith('WT'));
  const armadaUnit = getJobArmadaName(job, isWt);
  const isDaily = isDailyRollingCategory(job.cat, job);
  const s = String(job.status || '').toLowerCase().trim();
  const isFinished = ['ach', 'achieved', 'done', 'non_ach', 'non-ach', 'service', 'bd', 'breakdown', 'cancel', 'cancelled'].includes(s) || (job.status_final !== undefined && job.status_final !== null && String(job.status_final).trim() !== '');

  const effectiveShift = (job.shift && Number(job.shift)) ? Number(job.shift) : getEffectiveShiftForJob(job);
  const crew = getPersonnelForArmada(armadaUnit, job.cluster, effectiveShift, job.tanggal);

  let optName = crew.opt;
  let mp1 = crew.mp1;
  let mp2 = crew.mp2;

  // Jika job sudah selesai atau bukan kategori harian, pertahankan nama spesifik yang tersimpan di record job jika valid (bukan placeholder)
  if (isFinished || !isDaily) {
    if (!isDummyPersonnelName(job.opt)) optName = job.opt;
    if (!isDummyPersonnelName(job.mp1)) mp1 = job.mp1;
    if (!isDummyPersonnelName(job.mp2)) mp2 = job.mp2;
  }

  let mpText = '-';
  if (mp1 !== '-' && mp2 !== '-') {
    mpText = `${mp1} & ${mp2}`;
  } else if (mp1 !== '-') {
    mpText = mp1;
  } else if (mp2 !== '-') {
    mpText = mp2;
  }

  return `
    <div class="text-slate-700 leading-tight text-[8.5px]">
      <span class="text-slate-400 font-semibold text-[8px]">OPT:</span> <span class="font-bold text-slate-800 text-[8.5px]">${optName}</span>
    </div>
    <div class="text-slate-600 leading-tight mt-0.5 text-[8.5px]">
      <span class="text-slate-400 font-semibold text-[8px]">MP:</span> <span class="font-semibold text-slate-700 text-[8.5px]">${mpText}</span>
    </div>
  `;
}

function handlePicaCategoryChange() {
  const selectEl = document.getElementById('pica-filter-category');
  const cat = selectEl ? selectEl.value : 'ALL';
  state.picaCategory = cat;
  renderPicaTable();
}
window.handlePicaCategoryChange = handlePicaCategoryChange;

function switchPicaCategory(cat) {
  state.picaCategory = cat;
  const selectEl = document.getElementById('pica-filter-category');
  if (selectEl && selectEl.value !== cat) {
    selectEl.value = cat;
  }
  renderPicaTable();
}
window.switchPicaCategory = switchPicaCategory;

function resetPicaMiningWeekFilter() {
  const startEl = document.getElementById('pica-filter-start-date');
  const endEl = document.getElementById('pica-filter-end-date');
  const weekRange = (typeof getMiningWeekRange === 'function')
    ? getMiningWeekRange(new Date())
    : { startDate: '2026-10-11', endDate: '2026-10-17' };

  if (startEl) startEl.value = weekRange.startDate;
  if (endEl) endEl.value = weekRange.endDate;
  state.picaFilterStartDate = weekRange.startDate;
  state.picaFilterEndDate = weekRange.endDate;
  renderPicaTable();

  const dispStart = (typeof formatDisplayDate === 'function') ? formatDisplayDate(weekRange.startDate) : weekRange.startDate;
  const dispEnd = (typeof formatDisplayDate === 'function') ? formatDisplayDate(weekRange.endDate) : weekRange.endDate;
  if (typeof showToast === 'function') {
    showToast(`Filter PICA di-reset ke Mining Week hari ini (${dispStart} - ${dispEnd})`, 'info');
  }
}
window.resetPicaMiningWeekFilter = resetPicaMiningWeekFilter;

/**
 * Memeriksa apakah pekerjaan merupakan Unit Request (Job Request / Order Lapangan / Unscheduled Job)
 */
function isUnitReqJob(j) {
  if (!j) return false;
  const rawId = String(j.id || j.job_id || j.noId || j.no_id || '').toUpperCase();
  if (rawId.startsWith('LT-REQ') || rawId.startsWith('WT-REQ') || rawId.startsWith('REQ') || rawId.startsWith('UNS') || rawId.includes('-REQ-') || rawId.includes('-DIR-')) {
    return true;
  }
  const cat = String(j.cat || '').toLowerCase().trim();
  if (cat === 'unscheduled' || cat === 'request' || cat === 'job_request') {
    return true;
  }
  if (j.isRequest || j.is_request || j.isUnscheduled || j.is_unscheduled || j.isJobRequest || j.isOrder) {
    return true;
  }
  const jType = String(j.job_type || '').toLowerCase().trim();
  if (jType === 'unsch_lt' || jType === 'unsch_wt' || jType === 'request' || jType === 'job_request') {
    return true;
  }
  const sType = String(j.serviceType || j.service_type || '').toLowerCase().trim();
  if (sType === 'job request' || sType === 'job_request') {
    return true;
  }
  if (Boolean(j.namaPemesan || j.pemesan || j.kondisi) && !j.washingRound && j.cat !== 'digger' && j.cat !== 'small' && j.cat !== 'aircleaner' && j.cat !== 'topup' && j.cat !== 'coal' && j.cat !== 'rom' && j.cat !== 'non_coal') {
    return true;
  }
  return false;
}
window.isUnitReqJob = isUnitReqJob;

/**
 * Memeriksa apakah pekerjaan merupakan Job Schedule Resmi (Small Track, Big Digger, Air Cleaner, Top Up Oil, Washing Coal, ROM, Non-Coal)
 */
function isScheduleJob(j) {
  if (!j) return false;
  if (isUnitReqJob(j)) return false;
  const cat = String(j.cat || '').toLowerCase().trim();
  const schCats = ['small', 'digger', 'aircleaner', 'air_cleaner', 'topup', 'topup_oil', 'top up oil', 'coal', 'rom', 'non_coal'];
  if (schCats.includes(cat)) return true;
  const rawId = String(j.id || j.job_id || j.noId || j.no_id || '').toUpperCase();
  if (rawId.startsWith('LT-SCH') || rawId.startsWith('WT-SCH') || rawId.startsWith('LTJ') || rawId.startsWith('WTJ') || rawId.startsWith('SCH-') || rawId.startsWith('PLT-') || rawId.startsWith('PWT-')) {
    return true;
  }
  return false;
}
window.isScheduleJob = isScheduleJob;

function getFilteredPicaJobs() {
  const activeCat = (typeof getEffectiveFilterValue === 'function')
    ? getEffectiveFilterValue('pica', 'pica-filter-category', state.picaCategory || 'ALL')
    : (document.getElementById('pica-filter-category')?.value || state.picaCategory || 'ALL');
  const shiftFilter = (typeof getEffectiveFilterValue === 'function')
    ? getEffectiveFilterValue('pica', 'pica-filter-shift', 'ALL')
    : (document.getElementById('pica-filter-shift')?.value || 'ALL');
  const clusterFilter = (typeof getEffectiveFilterValue === 'function')
    ? getEffectiveFilterValue('pica', 'pica-filter-cluster', 'ALL')
    : (document.getElementById('pica-filter-cluster')?.value || 'ALL');
  const searchVal = (document.getElementById('pica-search-input')?.value || '').toLowerCase().trim();
  const startDate = (typeof getEffectiveFilterValue === 'function')
    ? getEffectiveFilterValue('pica', 'pica-filter-start-date', state.picaFilterStartDate || '')
    : (document.getElementById('pica-filter-start-date')?.value || state.picaFilterStartDate || '');
  const endDate = (typeof getEffectiveFilterValue === 'function')
    ? getEffectiveFilterValue('pica', 'pica-filter-end-date', state.picaFilterEndDate || '')
    : (document.getElementById('pica-filter-end-date')?.value || state.picaFilterEndDate || '');

  const isPicaEligible = j => {
    if (!j) return false;
    // ATURAN PENGGUNA: Unit Request (Job Request / Order Lapangan / Unscheduled) TIDAK MASUK ke dalam Log PICA!
    // Log PICA khusus untuk Job Schedule saja!
    if (isUnitReqJob(j) || !isScheduleJob(j)) return false;

    const st = String(j.status_final || j.status || '').toLowerCase().trim();
    const idStr = String(j.id || '');
    const isCarry = Boolean(j.isPending || j.isPendingShift || j.pendingFromShift || j.isCarryOver);

    // 1. NON-ACH, CANCEL, PENDING, BREAKDOWN (BD), PARKIR PASTI OTOMATIS MASUK PICA
    const isDefiniteNonAch = ['non_ach', 'non-ach', 'pending', 'cancel', 'cancelled', 'bd', 'breakdown', 'parkir'].includes(st) ||
      idStr.includes('NON-ACH') || idStr.includes('NON_ACH') || isCarry;
    if (isDefiniteNonAch) return true;

    // Ambil seluruh teks catatan kendala
    const rawReason = String(j.non_ach_reason || j.alasanNonAch || j.problem_description || '').trim();
    const rawKet = String(j.keterangan || j.service_notes || j.bd_notes || '').trim();
    const combinedLower = `${rawReason} ${rawKet}`.toLowerCase();

    // Cek indikasi khusus "Pending" atau "Dialihkan" di keterangan
    if (combinedLower.includes('pending shift') || combinedLower.includes('dialihkan ke shift') || combinedLower.includes('non ach') || combinedLower.includes('non-ach')) {
      return true;
    }

    // 2. Jika status SCHEDULED (antrean belum selesai):
    if (st === 'scheduled') {
      // Hanya masuk ke PICA jika ada catatan kendala / dialihkan
      const hasObstacle = combinedLower.includes('crowded') || combinedLower.includes('hujan') || combinedLower.includes('rain') ||
        combinedLower.includes('badai') || combinedLower.includes('kendala') || combinedLower.includes('breakdown') ||
        combinedLower.includes('antri') || combinedLower.includes('antre') || combinedLower.includes('slip') ||
        combinedLower.includes('licin') || combinedLower.includes('blasting') || combinedLower.includes('dialihkan') ||
        combinedLower.includes('pending') || combinedLower.includes('terhambat');
      return hasObstacle;
    }

    // 3. Untuk Job ACH / ACHIEVED / DONE / SERVICE:
    // ATURAN PENGGUNA: Jika job ACH tapi ada keterangan kendala (crowded, hujan, dll) -> masuk PICA.
    // Khusus Top Up Oil yang sudah ACHIEVED dan Aman semua (atau catatan pemeriksaan oli): TIDAK MASUK PICA!
    const isAchievedStatus = ['ach', 'achieved', 'done', 'service'].includes(st) || !st;
    if (isAchievedStatus) {
      const isTopUpJob = (typeof isTopUpJobRecord === 'function') ? isTopUpJobRecord(j) : (String(j.cat || '').toLowerCase().includes('topup') || String(j.id || '').toUpperCase().startsWith('LT-TUO-'));
      if (isTopUpJob && (st === 'ach' || st === 'achieved' || st === 'done' || !st)) {
        return false;
      }

      // Fungsi pembersih teks default normal/aman
      const isSafeOrNormalText = (txt) => {
        if (!txt) return true;
        const t = txt.toLowerCase().trim();
        if (t === '-' || t === 'tidak ada' || t === 'nihil' || t === 'aman' || t === 'operasional' || t === 'normal') return true;
        if (t === 'selesai' || t === 'done' || t === 'ok' || t === 'sesuai sop' || t === 'aman sudah') return true;
        if (t.includes('nihil / lancar') || t.includes('lancar sesuai sop') || t.includes('selesai sesuai sop')) return true;
        if (t === 'tidak ada kendala' || t === 'aman lancar' || t === 'lancar aman' || t === 'lancar') return true;
        if ((t.includes('oli engine') || t.includes('oli hydraulic') || t.includes('air coolant')) && !/:\s*tidak\b/i.test(t)) return true;
        return false;
      };

      const hasSpecificReason = rawReason && !isSafeOrNormalText(rawReason);
      const hasSpecificKet = rawKet && !isSafeOrNormalText(rawKet);

      // Jika teks hanya kosong atau status normal/aman -> TIDAK MASUK PICA
      if (!hasSpecificReason && !hasSpecificKet) return false;

      // Periksa apakah memuat kata kunci kendala yang menghambat job
      const obstacleKeywords = [
        'crowded', 'hujan', 'rain', 'badai', 'terhambat', 'telat', 'delay',
        'antri', 'antre', 'antrian', 'amblas', 'slip', 'licin', 'becek',
        'blasting', 'ledakan', 'trouble', 'rusak', 'bocor', 'pecah', 'pica',
        'kendala', 'menunggu', 'tunggu', 'breakdown', 'bd', 'pending',
        'dialihkan', 'carry over', 'tertutup', 'parkir', 'terkendala'
      ];

      const hasKeyword = obstacleKeywords.some(kw => combinedLower.includes(kw));
      if (hasKeyword) return true;

      // Jika ada catatan khusus dari MP yang panjangnya signifikan dan bukan kata aman/lancar
      if (hasSpecificReason && rawReason.length > 3) return true;
      if (hasSpecificKet && rawKet.length > 3) {
        const stripped = rawKet.toLowerCase().replace(/^(job|unit)?\s*(selesai|aman|sudah|done)\s*/g, '').trim();
        if (stripped.length > 2 && !stripped.includes('lancar') && !stripped.includes('sop') && !stripped.includes('aman')) {
          return true;
        }
      }

      return false;
    }

    return false;
  };

  // PICA HANYA DARI JOB SCHEDULE (Lubetruck & Water Truck Schedule)
  // Unit Request (unscheduledLtJobs / unscheduledWtJobs) DIKECUALIKAN TOTAL
  // PENTING: Job di tabel jobs_lt/jobs_wt (tanpa -HHMM) yang SUDAH CLOSE di job_history (dengan -HHMM)
  // WAJIB DIKECUALIKAN dari pool jadwal aktif agar tidak terbaca sebagai PENDING di Log PICA!
  const isNotClosedInHistory = j => !(typeof isJobAlreadyClosedInHistory === 'function' && isJobAlreadyClosedInHistory(j, state.jobHistory));
  let pool = [
    ...(state.lubetruckState?.jobs || []).filter(j => isPicaEligible(j) && isNotClosedInHistory(j)),
    ...(state.watertruckState?.jobs || []).filter(j => isPicaEligible(j) && isNotClosedInHistory(j))
  ];

  if (Array.isArray(state.jobHistory) && state.jobHistory.length > 0) {
    const existingIds = new Set(pool.map(j => String(j.id || '')));
    const existingBaseIds = new Set(pool.map(j => typeof stripHistoryTimeSuffix === 'function' ? stripHistoryTimeSuffix(j.id) : String(j.id || '')));
    state.jobHistory.forEach(h => {
      // Filter ketat: Unit request tidak masuk ke Log PICA
      if (isUnitReqJob(h) || !isScheduleJob(h)) return;
      const targetHid = String(h.id || h.job_id || '');
      const baseHid = (typeof stripHistoryTimeSuffix === 'function') ? stripHistoryTimeSuffix(targetHid) : targetHid;
      if (isPicaEligible(h) && targetHid && !existingIds.has(targetHid) && !existingBaseIds.has(baseHid)) {
        existingBaseIds.add(baseHid);
        const rawStatus = h.status_final || h.status || 'ACH';
        pool.push({
          id: targetHid,
          noLambung: h.no_lambung || h.noLambung,
          typeUnit: h.type_unit || h.typeUnit,
          cat: h.cat,
          tanggal: h.tanggal_rencana || h.tanggal_eksekusi || h.tanggal,
          tanggalRealisasi: h.tanggal_eksekusi || h.tanggalRealisasi || h.tanggal,
          shift: h.shift_rencana || h.shift,
          waktu: h.waktu_rencana || h.waktu,
          cluster: h.cluster,
          lokasi: h.lokasi,
          armada: h.armada_unit || h.armada || h.ltUnit || h.wtUnit || '-',
          ltUnit: h.armada_unit || h.ltUnit || '-',
          wtUnit: h.armada_unit || h.wtUnit || '-',
          armada_unit: h.armada_unit || h.armada || '-',
          opt: h.opt_name || h.opt || '-',
          mp1: h.mp1 || '-',
          mp2: h.mp2 || '-',
          jamStart: h.jam_start || h.jamStart,
          jamEnd: h.jam_end || h.jamEnd,
          durasi: h.durasi,
          status: rawStatus,
          status_final: h.status_final || (typeof rawStatus === 'string' ? rawStatus.toUpperCase() : 'ACH'),
          keterangan: h.keterangan || h.non_ach_reason,
          alasanNonAch: h.non_ach_reason || h.keterangan,
          fotos: Array.isArray(h.fotos) ? h.fotos : []
        });
        existingIds.add(targetHid);
      }
    });
  }

  // SINKRONISASI PICA CLOUD: Gabungkan data kendala dari tabel pica_records Supabase (Khusus Job Schedule)
  if (Array.isArray(state.picaCloudRecords) && state.picaCloudRecords.length > 0) {
    const existingIds = new Set(pool.map(j => String(j.id || '')));
    state.picaCloudRecords.forEach(p => {
      const jId = String(p.job_id || p.id || '');
      // Filter ketat: Jangan masukkan record jika berasal dari unit request
      if (isUnitReqJob(p) || isUnitReqJob({ id: jId }) || (!isScheduleJob(p) && !isScheduleJob({ id: jId, cat: p.cat }))) return;
      // Jangan ambil pica_records tanpa -HHMM jika job tersebut sudah close di job_history (dengan -HHMM)
      if (typeof isJobAlreadyClosedInHistory === 'function' && isJobAlreadyClosedInHistory({ id: jId, noLambung: p.no_lambung, cat: p.cat, tanggal: p.tanggal, shift: p.shift }, state.jobHistory)) return;
      if (jId && !existingIds.has(jId)) {
        const candidate = {
          status: p.status_final || p.status || 'ACH',
          status_final: p.status_final || (p.status ? String(p.status).toUpperCase() : 'ACH'),
          keterangan: p.problem_description || p.root_cause || '-',
          alasanNonAch: p.problem_description || '-',
          non_ach_reason: p.problem_description || ''
        };
        if (!isPicaEligible(candidate)) return;

        pool.push({
          id: jId,
          noLambung: p.no_lambung,
          typeUnit: p.type_unit || 'Unit',
          cat: p.cat || 'small',
          tanggal: p.tanggal,
          tanggalRealisasi: p.tanggal,
          shift: p.shift || 1,
          waktu: '07:00 s/d 07:15',
          cluster: p.cluster || 'Selatan',
          lokasi: p.lokasi || 'Pit Area',
          armada: p.armada_unit || '-',
          ltUnit: p.armada_unit || '-',
          opt: p.pic || '-',
          mp1: '-',
          mp2: '-',
          jamStart: '',
          jamEnd: '',
          status: candidate.status,
          status_final: candidate.status_final,
          keterangan: candidate.keterangan,
          alasanNonAch: candidate.alasanNonAch,
          nonAchCategory: p.kategori || 'Operasional',
          fotos: []
        });
        existingIds.add(jId);
      }
    });
  }

  // 1. Filter Kategori PICA (Hanya Job Schedule)
  if (activeCat !== 'ALL') {
    pool = pool.filter(j => {
      if (activeCat === 'greasing') {
        return j.cat === 'small' || j.cat === 'digger';
      } else if (activeCat === 'aircleaner') {
        return j.cat === 'aircleaner';
      } else if (activeCat === 'topup') {
        return j.cat === 'topup';
      } else if (activeCat === 'washing_coal') {
        return j.cat === 'coal' || j.cat === 'rom';
      } else if (activeCat === 'washing_non_coal') {
        return j.cat === 'non_coal';
      }
      return true;
    });
  }

  // 2. Filter Rentang Tanggal
  if (startDate || endDate) {
    const normStart = startDate ? normalizeDateStr(startDate) : '';
    const normEnd = endDate ? normalizeDateStr(endDate) : '';
    pool = pool.filter(j => {
      if (searchVal && typeof matchesJobNoIdSearch === 'function' && matchesJobNoIdSearch(j, searchVal)) return true;
      const jobDate = normalizeDateStr(j.tanggal || j.tanggalRealisasi || '');
      if (!jobDate) return true;
      if (normStart && normEnd) return jobDate >= normStart && jobDate <= normEnd;
      if (normStart) return jobDate >= normStart;
      if (normEnd) return jobDate <= normEnd;
      return true;
    });
  }

  // 3. Filter Shift
  if (shiftFilter !== 'ALL') {
    pool = pool.filter(j => String(j.shift) === String(shiftFilter));
  }

  // 4. Filter Cluster
  if (clusterFilter !== 'ALL') {
    pool = pool.filter(j => (typeof isClusterMatchFilter === 'function' ? isClusterMatchFilter(j.cluster, clusterFilter) : true));
  }

  // 5. Filter Search
  if (searchVal) {
    const normQ = (typeof normalizeJobSearchQuery === 'function') ? normalizeJobSearchQuery(searchVal) : searchVal;
    pool = pool.filter(j => {
      if (typeof matchesJobNoIdSearch === 'function' && matchesJobNoIdSearch(j, searchVal)) return true;
      const noIdStr = (typeof getJobNoId === 'function') ? getJobNoId(j) : (j.noId || j.id || '');
      const text = `${noIdStr} ${j.id || ''} ${j.noId || ''} ${j.noLambung || ''} ${j.typeUnit || ''} ${j.lokasi || ''} ${j.cluster || ''} ${j.keterangan || ''} ${j.alasanNonAch || ''} ${j.opt || ''} ${j.mp1 || ''} ${j.mp2 || ''}`.toLowerCase();
      return text.includes(searchVal) || (normQ && text.includes(normQ));
    });
  }

  return pool;
}
window.getFilteredPicaJobs = getFilteredPicaJobs;

/**
 * Helper ikon indikator sorting tabel Log PICA Kendala
 */
function updatePicaSortHeaderIcons() {
  const cols = ['noId', 'typeJob', 'waktu', 'unit', 'cluster', 'armada', 'personil', 'keterangan', 'status'];
  const curCol = state.picaSort?.column;
  const curDir = state.picaSort?.direction;
  cols.forEach(c => {
    const el = document.getElementById(`pica-sort-icon-${c}`);
    if (!el) return;
    if (curCol !== c || !curDir) {
      el.className = 'inline-block ml-0.5 text-slate-300 group-hover:text-slate-600 font-mono text-[9px] leading-none transition';
      el.textContent = '↕';
    } else if (curDir === 'asc') {
      el.className = 'inline-block ml-0.5 text-emerald-600 font-black text-[10px] leading-none';
      el.textContent = '▲';
    } else {
      el.className = 'inline-block ml-0.5 text-emerald-600 font-black text-[10px] leading-none';
      el.textContent = '▼';
    }
  });
}
window.updatePicaSortHeaderIcons = updatePicaSortHeaderIcons;

/**
 * Tri-State Sort Kolom Tabel Log PICA Kendala:
 * - Klik 1: Arah pertama (ASC, atau DESC untuk kolom waktu)
 * - Klik 2: Arah sebaliknya
 * - Klik 3: Reset sortir kembali ke awal (urutan default tanpa sort kolom)
 */
function sortPicaBy(col) {
  const defaultDescCols = ['waktu'];
  const initialDirection = defaultDescCols.includes(col) ? 'desc' : 'asc';
  const oppositeDirection = (initialDirection === 'asc' ? 'desc' : 'asc');

  if (!state.picaSort || state.picaSort.column !== col) {
    state.picaSort = { column: col, direction: initialDirection, step: 1 };
  } else if (state.picaSort.step === 1) {
    state.picaSort.direction = oppositeDirection;
    state.picaSort.step = 2;
  } else {
    state.picaSort = null;
  }
  renderPicaTable();
}
window.sortPicaBy = sortPicaBy;

function getPicaStatusBadgeHtml(job) {
  const raw = String(job.status_final || job.status || '').toLowerCase().trim();
  if (['ach', 'achieved', 'done', 'service'].includes(raw)) {
    return `<span class="inline-flex items-center justify-center min-w-[54px] px-2.5 py-0.5 rounded-full text-[9.5px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 shadow-2xs">ACH</span>`;
  }
  if (['non_ach', 'non-ach'].includes(raw)) {
    return `<span class="inline-flex items-center justify-center min-w-[54px] px-2.5 py-0.5 rounded-full text-[9.5px] font-bold bg-rose-100 text-rose-800 border border-rose-300 shadow-2xs">NON-ACH</span>`;
  }
  if (['bd', 'breakdown'].includes(raw)) {
    return `<span class="inline-flex items-center justify-center min-w-[54px] px-2.5 py-0.5 rounded-full text-[9.5px] font-bold bg-amber-100 text-amber-800 border border-amber-300 shadow-2xs">BD</span>`;
  }
  if (['pending'].includes(raw)) {
    return `<span class="inline-flex items-center justify-center min-w-[54px] px-2.5 py-0.5 rounded-full text-[9.5px] font-bold bg-amber-100 text-amber-800 border border-amber-300 shadow-2xs">PENDING</span>`;
  }
  if (['parkir'].includes(raw)) {
    return `<span class="inline-flex items-center justify-center min-w-[54px] px-2.5 py-0.5 rounded-full text-[9.5px] font-bold bg-purple-100 text-purple-800 border border-purple-300 shadow-2xs">PARKIR</span>`;
  }
  const label = (job.status_final || job.status || 'ACH').toUpperCase();
  return `<span class="inline-flex items-center justify-center min-w-[54px] px-2.5 py-0.5 rounded-full text-[9.5px] font-bold bg-slate-100 text-slate-800 border border-slate-300 shadow-2xs">${label}</span>`;
}
window.getPicaStatusBadgeHtml = getPicaStatusBadgeHtml;

function renderPicaTable() {
  const tbody = document.getElementById('pica-logs-tbody');
  const badge = document.getElementById('pica-count-badge');
  if (!tbody) return;

  const picaStartVal = (typeof getEffectiveFilterValue === 'function')
    ? getEffectiveFilterValue('pica', 'pica-filter-start-date', state.picaFilterStartDate || '')
    : (document.getElementById('pica-filter-start-date')?.value || state.picaFilterStartDate || '');
  const picaEndVal = (typeof getEffectiveFilterValue === 'function')
    ? getEffectiveFilterValue('pica', 'pica-filter-end-date', state.picaFilterEndDate || '')
    : (document.getElementById('pica-filter-end-date')?.value || state.picaFilterEndDate || '');
  if (typeof isFilterGroupPending === 'function' && !isFilterGroupPending('pica') && typeof captureAppliedFilterSnapshot === 'function') {
    captureAppliedFilterSnapshot('pica');
  }
  const effPicaStart = picaStartVal || picaEndVal || null;
  const effPicaEnd = picaEndVal || picaStartVal || null;
  const picaRangeKey = `${effPicaStart || 'HOT'}|${effPicaEnd || 'HOT'}`;
  const isPicaHistCovered = (effPicaStart && effPicaEnd && typeof window.isHistoryRangeCovered === 'function')
    ? window.isHistoryRangeCovered(effPicaStart, effPicaEnd)
    : Boolean(window._hasLoadedJobHistory);
  const _picaLastAuto = state._picaLastAutoFetch;
  const _picaOnCooldown = Boolean(_picaLastAuto && _picaLastAuto.key === picaRangeKey && (Date.now() - _picaLastAuto.ts < 15000));

  if (state.supabaseClient && !isPicaHistCovered && !_picaOnCooldown) {
    showTableLazyLoading(tbody, 'Memuat data catatan kendala PICA dari Supabase...', 'amber');
    if (!state._picaHistFetchInFlight || state._picaHistFetchInFlight.key !== picaRangeKey || (Date.now() - state._picaHistFetchInFlight.ts > 15000)) {
      state._picaHistFetchInFlight = { key: picaRangeKey, ts: Date.now() };
      state._picaLastAutoFetch = { key: picaRangeKey, ts: Date.now() };
      loadJobHistoryFromSupabase(false, effPicaStart, effPicaEnd).finally(() => {
        state._picaHistFetchInFlight = null;
        if (state.activeTab === 'pica') renderPicaTable();
      });
    }
    return;
  }

  if (typeof updatePicaSortHeaderIcons === 'function') {
    updatePicaSortHeaderIcons();
  }

  let nonAchJobs = getFilteredPicaJobs();

  if (badge) {
    badge.textContent = `Total Kendala: ${nonAchJobs.length} Unit`;
  }

  // Reset ke halaman 1 jika filter berubah
  const picaCatVal = (typeof getEffectiveFilterValue === 'function')
    ? getEffectiveFilterValue('pica', 'pica-filter-category', state.picaCategory || 'ALL')
    : (document.getElementById('pica-filter-category')?.value || (state.picaCategory || 'ALL'));
  const picaShiftVal = (typeof getEffectiveFilterValue === 'function')
    ? getEffectiveFilterValue('pica', 'pica-filter-shift', 'ALL')
    : (document.getElementById('pica-filter-shift')?.value || 'ALL');
  const picaClusterVal = (typeof getEffectiveFilterValue === 'function')
    ? getEffectiveFilterValue('pica', 'pica-filter-cluster', 'ALL')
    : (document.getElementById('pica-filter-cluster')?.value || 'ALL');
  const picaSearchVal = (document.getElementById('pica-search-input')?.value || '').toLowerCase().trim();
  const currentPicaFilterKey = `${picaStartVal}|${picaEndVal}|${picaShiftVal}|${picaClusterVal}|${picaCatVal}|${picaSearchVal}`;
  if (state._lastPicaFilterKey !== currentPicaFilterKey) {
    state._lastPicaFilterKey = currentPicaFilterKey;
    state.picaPage = 1;
  }

  state._lastFilteredPicaIds = nonAchJobs.map(j => String(j.id));

  const thSelect = document.getElementById('pica-th-select');
  if (thSelect) {
    if (state.isPicaSelectMode) thSelect.classList.remove('hidden');
    else thSelect.classList.add('hidden');
  }

  tbody.innerHTML = '';
  if (nonAchJobs.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="${state.isPicaSelectMode ? 11 : 10}" class="py-8 text-center text-slate-400 italic text-xs">
          Tidak ada catatan kendala PICA untuk kriteria pencarian / filter ini.
        </td>
      </tr>
    `;
    const footerCount = document.getElementById('pica-footer-count');
    if (footerCount) footerCount.textContent = 'Menampilkan 0 riwayat';
    renderPicaPagination(0, 1);
    const checkAllEl = document.getElementById('pica-check-all');
    if (checkAllEl) checkAllEl.checked = false;
    return;
  }

  // Terapkan sortir tri-state jika kolom aktif
  if (state.picaSort && state.picaSort.column && state.picaSort.direction) {
    const col = state.picaSort.column;
    const mult = (state.picaSort.direction === 'asc') ? 1 : -1;
    nonAchJobs.sort((a, b) => {
      if (col === 'noId') {
        const valA = (typeof getJobNoId === 'function') ? getJobNoId(a) : (a.id || '');
        const valB = (typeof getJobNoId === 'function') ? getJobNoId(b) : (b.id || '');
        return String(valA).localeCompare(String(valB)) * mult;
      }
      if (col === 'typeJob') {
        const valA = (typeof getJobTypeCode === 'function') ? getJobTypeCode(a) : (a.cat || '');
        const valB = (typeof getJobTypeCode === 'function') ? getJobTypeCode(b) : (b.cat || '');
        return String(valA).localeCompare(String(valB)) * mult;
      }
      if (col === 'waktu') {
        const tA = (typeof getCompletedJobSortTime === 'function') ? getCompletedJobSortTime(a) : 0;
        const tB = (typeof getCompletedJobSortTime === 'function') ? getCompletedJobSortTime(b) : 0;
        return (tA - tB) * mult;
      }
      if (col === 'unit') {
        const valA = String(a.noLambung || '').toUpperCase();
        const valB = String(b.noLambung || '').toUpperCase();
        return valA.localeCompare(valB) * mult;
      }
      if (col === 'cluster') {
        const valA = (String(a.cluster || '') + ' ' + String(a.lokasi || '')).toUpperCase();
        const valB = (String(b.cluster || '') + ' ' + String(b.lokasi || '')).toUpperCase();
        return valA.localeCompare(valB) * mult;
      }
      if (col === 'armada') {
        const valA = String((typeof resolveJobArmada === 'function' ? resolveJobArmada(a) : a.armada) || '').toUpperCase();
        const valB = String((typeof resolveJobArmada === 'function' ? resolveJobArmada(b) : b.armada) || '').toUpperCase();
        return valA.localeCompare(valB) * mult;
      }
      if (col === 'personil') {
        const valA = String(a.opt || a.opt_name || '').toUpperCase();
        const valB = String(b.opt || b.opt_name || '').toUpperCase();
        return valA.localeCompare(valB) * mult;
      }
      if (col === 'keterangan') {
        const valA = String(a.keterangan || a.alasanNonAch || '').toUpperCase();
        const valB = String(b.keterangan || b.alasanNonAch || '').toUpperCase();
        return valA.localeCompare(valB) * mult;
      }
      if (col === 'status') {
        const valA = String(a.status_final || a.status || '').toUpperCase();
        const valB = String(b.status_final || b.status || '').toUpperCase();
        return valA.localeCompare(valB) * mult;
      }
      return 0;
    });
  }

  // Paginasi Log PICA (Dibatasi 100 per halaman secara default sesuai rekomendasi)
  state.picaPageSize = state.picaPageSize || 100;
  state.picaPage = state.picaPage || 1;

  const pageSize = state.picaPageSize === 'ALL' ? nonAchJobs.length : (parseInt(state.picaPageSize, 10) || 100);
  const totalPages = Math.ceil(nonAchJobs.length / pageSize) || 1;
  if (state.picaPage > totalPages) state.picaPage = totalPages;
  if (state.picaPage < 1) state.picaPage = 1;

  const startIndex = (state.picaPage - 1) * pageSize;
  const endIndex = Math.min(startIndex + pageSize, nonAchJobs.length);
  const pagedList = nonAchJobs.slice(startIndex, endIndex);
  state._lastPagedPicaIds = pagedList.map(j => String(j.id));

  const checkAllEl = document.getElementById('pica-check-all');
  if (checkAllEl) {
    checkAllEl.checked = pagedList.length > 0 && pagedList.every(j => state.selectedPicaJobIds && state.selectedPicaJobIds.has(String(j.id)));
  }

  const picaFrag = document.createDocumentFragment();
  pagedList.forEach(job => {
    if ((!Array.isArray(job.fotos) || job.fotos.length === 0) && (job.job_id || job.id)) {
      try {
        const storedFotosRaw = safeStorage.getItem('SE_JOB_FOTOS_' + (job.job_id || job.id));
        if (storedFotosRaw) {
          const parsedFotos = JSON.parse(storedFotosRaw);
          if (Array.isArray(parsedFotos) && parsedFotos.length > 0) job.fotos = parsedFotos;
        }
      } catch (ePicaFotos) { }
    }
    const unitType = getUnitTypeFromMaster(job.noLambung, job.typeUnit || 'Unit');
    const planDateDisplay = (typeof formatDisplayDate === 'function') ? formatDisplayDate(job.tanggal || '2026-10-27') : (job.tanggal || '-');
    const waktuKendala = (job.jamStart && job.jamEnd) ? `${job.jamStart} s/d ${job.jamEnd}` : (job.waktu || job.jamStart || '-');

    // Evaluasi armada dan personil akurat persis seperti di tabel Riwayat Selesai
    let rawArmada = (job.armada && job.armada !== '-') ? job.armada : ((job.wtUnit && job.wtUnit !== '-') ? job.wtUnit : ((job.ltUnit && job.ltUnit !== '-') ? job.ltUnit : ((job.armadaUnit && job.armadaUnit !== '-') ? job.armadaUnit : '')));
    let finalArmada = rawArmada || (typeof resolveJobArmada === 'function' ? resolveJobArmada(job) : '') || '';

    const targetDate = job.tanggalRealisasi || job.tanggal_eksekusi || job.tanggal || (typeof getEffectiveTodayString === 'function' ? getEffectiveTodayString() : '');
    const targetShift = Number(job.shift || job.shift_rencana || 1);

    // Fallback cerdas: Jika armada belum ketemu, cari dari nama operator di Master Roster
    const rawOpt = String(job.opt || job.opt_name || '').trim().toUpperCase();
    if ((!finalArmada || finalArmada === '-' || finalArmada.startsWith('--')) && rawOpt && rawOpt !== '-' && Array.isArray(state.masterRoster)) {
      const rOpt = state.masterRoster.find(r =>
        String(r.nama || '').trim().toUpperCase() === rawOpt &&
        (!targetDate || r.tanggal === targetDate) &&
        (!r.shift || Number(r.shift) === targetShift) &&
        (r.unitEfektif || r.unit_efektif || r.unit) &&
        (r.unitEfektif !== 'SPARE' && r.unit_efektif !== 'SPARE')
      );
      if (rOpt) {
        finalArmada = String(rOpt.unitEfektif || rOpt.unit_efektif || rOpt.unit || '').trim().toUpperCase();
      }
    }

    // Fallback kluster jika armada belum ada
    if (!finalArmada || finalArmada === '-' || finalArmada.startsWith('--')) {
      const isWt = (job.targetType === 'WT' || ['coal', 'rom', 'non_coal'].includes(job.cat) || String(job.id || '').includes('WT'));
      const assignedMap = isWt ? state.clusterWtAssigned : state.clusterLtAssigned;
      if (assignedMap && job.cluster && assignedMap[job.cluster]) {
        const firstAssigned = assignedMap[job.cluster].split(',')[0].trim().toUpperCase();
        if (firstAssigned && firstAssigned !== '-') finalArmada = firstAssigned;
      }
    }

    if (!finalArmada) finalArmada = '-';

    // Personil fallback dari roster armada jika belum tersimpan di job
    const crewFallback = (finalArmada !== '-' && typeof getPersonnelForArmada === 'function')
      ? getPersonnelForArmada(finalArmada, job.cluster, targetShift, targetDate)
      : { opt: '-', mp1: '-', mp2: '-' };

    const optDisplay = !isDummyPersonnelName(job.opt) ? job.opt : (!isDummyPersonnelName(crewFallback.opt) ? crewFallback.opt : (job.opt && job.opt !== '-' ? job.opt : '-'));
    const mp1Display = !isDummyPersonnelName(job.mp1) ? job.mp1 : (!isDummyPersonnelName(crewFallback.mp1) ? crewFallback.mp1 : (job.mp1 && job.mp1 !== '-' ? job.mp1 : '-'));
    const mp2Display = !isDummyPersonnelName(job.mp2) ? job.mp2 : (!isDummyPersonnelName(crewFallback.mp2) ? crewFallback.mp2 : (job.mp2 && job.mp2 !== '-' ? job.mp2 : '-'));

    let mpCombined = '-';
    if (mp1Display !== '-' && mp2Display !== '-') {
      mpCombined = `${mp1Display} & ${mp2Display}`;
    } else if (mp1Display !== '-') {
      mpCombined = mp1Display;
    } else if (mp2Display !== '-') {
      mpCombined = mp2Display;
    }

    const isChecked = Boolean(state.isPicaSelectMode && state.selectedPicaJobIds && state.selectedPicaJobIds.has(String(job.id)));
    const tdCheck = state.isPicaSelectMode ? `
      <td class="py-2.5 px-2 text-center align-middle">
        <input type="checkbox" value="${job.id}" ${isChecked ? 'checked' : ''}
          onchange="togglePicaJobSelection('${job.id}', this.checked)"
          class="rounded text-rose-600 focus:ring-rose-500 cursor-pointer w-3.5 h-3.5">
      </td>
    ` : '';

    const tr = document.createElement('tr');
    tr.className = `hover:bg-slate-50/80 transition align-middle ${isChecked ? 'bg-rose-50/60' : ''}`;
    tr.innerHTML = `
      ${tdCheck}
      <!-- KOLOM 0: NO ID (RATA KIRI TENGAH) -->
      <td class="hidden md:table-cell py-2.5 px-2.5 text-left align-middle font-mono font-medium text-[8.5px] lg:text-[9.5px] text-slate-700 select-all tracking-tight leading-tight">
        ${(typeof formatJobNoIdDesktopHtml === 'function' && typeof getJobNoId === 'function') ? formatJobNoIdDesktopHtml(getJobNoId(job)) : (job.noId || job.id || '-')}
      </td>

      <!-- KOLOM 1: TYPE JOB (RATA KIRI TENGAH) -->
      <td class="py-2.5 px-1.5 text-left align-middle break-words leading-tight">
        <span class="md:hidden flex items-center justify-start cursor-pointer break-words" onclick="openJobDetailModal('${job.id}')" title="Klik untuk lihat detail">${(typeof getJobSchPlainHtml === 'function') ? getJobSchPlainHtml(job) : (job.cat || 'JOB')}</span>
        <span class="hidden md:inline font-medium text-slate-700 text-[8.5px] md:text-[9.5px] leading-tight text-left break-words">${(typeof getJobSchPlainHtml === 'function') ? getJobSchPlainHtml(job) : (job.cat || 'JOB')}</span>
      </td>

      <!-- KOLOM 2: WAKTU KENDALA (RATA KIRI TENGAH) -->
      <td class="hidden md:table-cell py-2.5 px-2 text-left align-middle text-slate-700 break-words">
        <div class="font-medium text-slate-800 text-[8.5px] md:text-[9.5px] leading-tight text-left">${planDateDisplay}</div>
        <div class="text-slate-400 text-[8px] md:text-[8.5px] font-normal mt-0.5 leading-tight text-left">${waktuKendala}</div>
      </td>

      <!-- KOLOM 3: NO UNIT (RATA KIRI TENGAH) -->
      <td class="py-2.5 px-2 text-left align-middle break-words">
        <button type="button" onclick="openJobDetailModal('${job.id}')" class="font-medium text-slate-900 hover:text-emerald-700 text-left cursor-pointer text-[8.5px] md:text-[9.5px] leading-snug tracking-wide block w-full">
          ${job.noLambung}
        </button>
        <span class="hidden md:block text-[8px] md:text-[8.5px] font-normal text-slate-400 uppercase tracking-tight mt-0.5 text-left">${unitType}</span>
      </td>

      <!-- KOLOM 4: CLUSTER & LOKASI (RATA KIRI TENGAH - HANYA DESKTOP) -->
      <td class="hidden md:table-cell py-2.5 px-2 text-left align-middle break-words">
        <span class="font-medium text-slate-800 text-[8.5px] md:text-[9.5px] block leading-tight text-left">${(typeof formatClusterLabel === 'function') ? formatClusterLabel(job.cluster) : (job.cluster || '-')}</span>
        <span class="text-[8px] md:text-[8.5px] text-slate-400 font-normal uppercase mt-0.5 block leading-tight text-left">${job.lokasi || '-'}</span>
      </td>

      <!-- KOLOM 5: ARMADA (RATA KIRI TENGAH) -->
      <td class="py-2.5 px-2 text-left align-middle break-words">
        <span class="font-medium text-[8.5px] md:text-[9.5px] text-left block leading-tight ${finalArmada !== '-' ? 'text-slate-700' : 'text-slate-300'}">
          ${finalArmada}
        </span>
      </td>

      <!-- KOLOM 6: PERSONIL (RATA KIRI TENGAH - HANYA DESKTOP) -->
      <td class="hidden md:table-cell py-2.5 px-2.5 text-left align-middle break-words text-[8.5px] md:text-[9.5px]">
        <div class="leading-tight space-y-0.5 text-left">
          <div class="truncate text-left" title="Operator (OPT): ${optDisplay}">
            <span class="text-slate-400 font-normal text-[8px] uppercase tracking-wider">OPT:</span>
            <span class="font-medium text-slate-700 text-[8.5px] md:text-[9.5px] ml-0.5">${optDisplay}</span>
          </div>
          <div class="truncate text-slate-600 text-left" title="Manpower (MP): ${mpCombined}">
            <span class="text-slate-400 font-normal text-[8px] uppercase tracking-wider">MP:</span>
            <span class="font-normal text-slate-600 text-[8.5px] md:text-[9.5px] ml-0.5">${mpCombined}</span>
          </div>
        </div>
      </td>

      <!-- KOLOM 7: KETERANGAN PICA (PENYEBAB - TAMPIL DI HP & DESKTOP) -->
      <td class="py-2.5 px-2 md:px-2.5 text-left align-middle break-words">
        <span class="text-rose-700 font-medium text-[10px] leading-relaxed block">${job.keterangan || job.alasanNonAch || 'Kendala operasional di pit tambang'}</span>
      </td>

      <!-- KOLOM 8: STATUS (RATA TENGAH - HANYA DESKTOP) -->
      <td class="hidden md:table-cell py-2.5 px-1 md:px-2 text-center align-middle">
        <div class="flex items-center justify-center">
          ${getPicaStatusBadgeHtml(job)}
        </div>
      </td>

      <!-- KOLOM 9: AKSI (ACTION / DETAIL - HANYA DESKTOP) -->
      <td class="hidden md:table-cell py-2.5 px-1 md:px-2 text-center align-middle">
        ${renderPicaActionCell(job)}
      </td>
    `;
    picaFrag.appendChild(tr);
  });
  tbody.appendChild(picaFrag);

  // Perbarui label status footer dan render tombol navigasi pagination PICA
  const footerCount = document.getElementById('pica-footer-count');
  if (footerCount) {
    footerCount.textContent = `Menampilkan ${(startIndex + 1).toLocaleString('id-ID')} - ${endIndex.toLocaleString('id-ID')} dari ${nonAchJobs.length.toLocaleString('id-ID')} riwayat`;
  }
  renderPicaPagination(totalPages, state.picaPage);

  const picaPageSizeSelect = document.getElementById('pica-page-size');
  if (picaPageSizeSelect && picaPageSizeSelect.value !== String(state.picaPageSize)) {
    picaPageSizeSelect.value = String(state.picaPageSize);
  }
}

/**
 * Render Tombol Aksi di Tabel Log PICA Kendala:
 * - Jika job masih SCHEDULED / PENDING (belum di-close/selesai): Sediakan tombol ACTION langsung dan JADWAL ?
 * - Jika job sudah selesai (ACH, NON-ACH, SERVICE, BD, CANCEL): Sediakan tombol DETAIL
 */
function renderPicaActionCell(job) {
  if (!job) return '<span class="text-slate-300">-</span>';
  const rawStatus = String(job.status_final || job.status || '').toLowerCase().trim();
  const isPendingOrScheduled = (rawStatus === 'scheduled' || rawStatus === 'pending' || Boolean(job.isPending));

  if (isPendingOrScheduled) {
    return `
      <div class="flex items-center justify-center gap-1 flex-wrap">
        <button type="button" onclick="openPicaJobAction('${job.id}')"
          class="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-[9px] uppercase transition shadow-2xs cursor-pointer active:scale-95 whitespace-nowrap"
          title="Tindakan Langsung: Selesaikan (ACH) atau Tutup (Non-ACH)">
          ACTION
        </button>
        <button type="button" onclick="jumpFromPicaToSchedule('${job.id}')"
          class="px-1.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[9px] transition shadow-2xs cursor-pointer active:scale-95 whitespace-nowrap"
          title="Lompat ke Layar Jadwal sesuai Tanggal (${job.tanggal || '-'}) &amp; Kategori">
          SCH ?
        </button>
      </div>
    `;
  }

  return `
    <div class="flex items-center justify-center">
      <button type="button" onclick="openJobDetailModal('${job.id}')"
        class="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[9px] transition shadow-2xs cursor-pointer active:scale-95 whitespace-nowrap"
        title="Lihat Detail Riwayat &amp; Bukti Foto">
        DETAIL
      </button>
    </div>
  `;
}
window.renderPicaActionCell = renderPicaActionCell;

function changePicaPageSize(newSize) {
  state.picaPageSize = newSize;
  state.picaPage = 1;
  renderPicaTable();
}
window.changePicaPageSize = changePicaPageSize;

function goToPicaPage(pageNum) {
  state.picaPage = pageNum;
  renderPicaTable();
  const c = document.getElementById('pica-table-card') || document.getElementById('tab-pica');
  if (c) c.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
window.goToPicaPage = goToPicaPage;

function renderPicaPagination(totalPages, currentPage) {
  const paginationContainer = document.getElementById('pica-pagination-controls');
  if (!paginationContainer) return;

  if (totalPages <= 1) {
    paginationContainer.innerHTML = '';
    return;
  }

  let html = '';
  const prevDisabled = currentPage <= 1;
  html += `<button type="button" onclick="goToPicaPage(${currentPage - 1})" ${prevDisabled ? 'disabled' : ''} class="px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-semibold ${prevDisabled ? 'opacity-40 cursor-not-allowed bg-slate-50 text-slate-400' : 'bg-white text-slate-700 hover:bg-slate-100 cursor-pointer'}">Prev</button>`;

  let startP = Math.max(1, currentPage - 2);
  let endP = Math.min(totalPages, startP + 4);
  if (endP - startP < 4) {
    startP = Math.max(1, endP - 4);
  }

  if (startP > 1) {
    html += `<button type="button" onclick="goToPicaPage(1)" class="w-7 h-7 rounded-lg border border-slate-200 text-xs font-semibold bg-white text-slate-700 hover:bg-slate-100 cursor-pointer">1</button>`;
    if (startP > 2) html += `<span class="px-1 text-slate-400">...</span>`;
  }

  for (let p = startP; p <= endP; p++) {
    const isActive = p === currentPage;
    html += `<button type="button" onclick="goToPicaPage(${p})" class="w-7 h-7 rounded-lg text-xs font-bold ${isActive ? 'bg-brand-600 text-white shadow-2xs' : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 cursor-pointer'}">${p}</button>`;
  }

  if (endP < totalPages) {
    if (endP < totalPages - 1) html += `<span class="px-1 text-slate-400">...</span>`;
    html += `<button type="button" onclick="goToPicaPage(${totalPages})" class="w-7 h-7 rounded-lg border border-slate-200 text-xs font-semibold bg-white text-slate-700 hover:bg-slate-100 cursor-pointer">${totalPages}</button>`;
  }

  const nextDisabled = currentPage >= totalPages;
  html += `<button type="button" onclick="goToPicaPage(${currentPage + 1})" ${nextDisabled ? 'disabled' : ''} class="px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-semibold ${nextDisabled ? 'opacity-40 cursor-not-allowed bg-slate-50 text-slate-400' : 'bg-white text-slate-700 hover:bg-slate-100 cursor-pointer'}">Next</button>`;

  paginationContainer.innerHTML = html;
}
window.renderPicaPagination = renderPicaPagination;

/**
 * Membuka form aksi (ACH / Non-ACH) langsung dari tabel Log PICA Kendala
 */
async function openPicaJobAction(jobId) {
  if (!jobId) return;
  let job = (typeof findJobById === 'function') ? findJobById(jobId) : null;
  if (!job) {
    const picaList = (typeof getFilteredPicaJobs === 'function') ? getFilteredPicaJobs() : [];
    job = picaList.find(j => String(j.id) === String(jobId));
  }
  if (!job) {
    showToast('Data pekerjaan kendala tidak ditemukan!', 'error');
    return;
  }

  // Pastikan job ada di daftar antrean aktif agar sinkronisasi dan form aksi bekerja mulus
  const isWt = (typeof isJobWaterTruck === 'function' ? isJobWaterTruck(job) : false) || String(job.id).includes('WT');
  const targetList = isWt ? (state.watertruckState?.jobs || []) : (state.lubetruckState?.jobs || []);
  const existsInActive = targetList.some(x => String(x.id) === String(job.id));
  if (!existsInActive && Array.isArray(targetList)) {
    targetList.push(job);
  }

  // Buka modal keputusan tindakan (ACH vs NON-ACH)
  if (typeof openActionDecision === 'function') {
    openActionDecision(job.id);
  } else {
    showToast('Modal tindakan tidak tersedia.', 'warning');
  }
}
window.openPicaJobAction = openPicaJobAction;

/**
 * Navigasi cerdas: Lompat dari Log PICA langsung ke layar menu jadwal LT / WT
 * dengan tanggal, kategori, dan shift yang otomatis terpasang sesuai job tersebut.
 */
function jumpFromPicaToSchedule(jobId) {
  if (!jobId) return;
  let job = (typeof findJobById === 'function') ? findJobById(jobId) : null;
  if (!job) {
    const picaList = (typeof getFilteredPicaJobs === 'function') ? getFilteredPicaJobs() : [];
    job = picaList.find(j => String(j.id) === String(jobId));
  }
  if (!job) {
    showToast('Data pekerjaan tidak ditemukan.', 'error');
    return;
  }

  const isWt = (typeof isJobWaterTruck === 'function' ? isJobWaterTruck(job) : false) || String(job.id).includes('WT');
  const targetTab = isWt ? 'wt-schedule' : 'lt-schedule';
  const targetDate = String(job.tanggal || job.tanggal_rencana || job.tanggalRealisasi || getEffectiveTodayString()).split('T')[0];
  const targetCat = job.cat || (isWt ? 'coal' : 'small');
  const targetShift = String(job.shift || 1);

  if (isWt) {
    if (!state.watertruckState) state.watertruckState = {};
    state.watertruckState.filterDate = targetDate;
    state.watertruckState.activeCategory = targetCat;
    state.watertruckState.filterShift = targetShift;
    const dInp = document.getElementById('wt-filter-date');
    if (dInp) dInp.value = targetDate;
    const sInp = document.getElementById('wt-filter-shift');
    if (sInp) sInp.value = targetShift;
    if (typeof switchWtCategory === 'function') switchWtCategory(targetCat);
  } else {
    if (!state.lubetruckState) state.lubetruckState = {};
    state.lubetruckState.filterDate = targetDate;
    state.lubetruckState.activeCategory = targetCat;
    state.lubetruckState.filterShift = targetShift;
    const dInp = document.getElementById('lt-filter-date');
    if (dInp) dInp.value = targetDate;
    const sInp = document.getElementById('lt-filter-shift');
    if (sInp) sInp.value = targetShift;
    if (typeof switchLtCategory === 'function') switchLtCategory(targetCat);
  }

  navigateTab(targetTab);
  showToast(`Membuka Jadwal: ${targetCat.toUpperCase()} • Tgl ${targetDate} (Shift ${targetShift})`, 'info');
}
window.jumpFromPicaToSchedule = jumpFromPicaToSchedule;

// ========================================================================
// CONTROLLER & LOGIKA HAPUS MASAL LOG PICA KENDALA
// ========================================================================
function togglePicaSelectMode() {
  if (!isAdminOrPlanner()) {
    if (typeof showToast === 'function') showToast('Fitur ini hanya dapat diakses oleh Administrator.', 'warning');
    return;
  }
  state.isPicaSelectMode = !state.isPicaSelectMode;
  const btn = document.getElementById("btn-toggle-select-pica");
  const btnText = document.getElementById("btn-toggle-select-pica-text");
  const bar = document.getElementById("pica-bulk-actions-bar");

  if (state.isPicaSelectMode) {
    if (btnText) btnText.textContent = "Keluar Mode Pilih";
    if (btn) btn.className = "px-3.5 py-1.5 rounded-xl bg-rose-100 hover:bg-rose-200 text-rose-900 font-extrabold text-xs flex items-center space-x-1.5 transition cursor-pointer shadow-2xs border border-rose-300";
    if (bar) bar.classList.remove("hidden");
  } else {
    if (btnText) btnText.textContent = "Pilih & Hapus Masal";
    if (btn) btn.className = "px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 border border-slate-200 text-slate-700 font-bold text-xs flex items-center space-x-1.5 transition shadow-2xs cursor-pointer";
    if (bar) bar.classList.add("hidden");
    if (state.selectedPicaJobIds) state.selectedPicaJobIds.clear();
  }
  updatePicaBulkActionBar();
  renderPicaTable();
}
window.togglePicaSelectMode = togglePicaSelectMode;

function cancelPicaSelectMode() {
  state.isPicaSelectMode = false;
  if (state.selectedPicaJobIds) state.selectedPicaJobIds.clear();
  const btn = document.getElementById("btn-toggle-select-pica");
  const btnText = document.getElementById("btn-toggle-select-pica-text");
  const bar = document.getElementById("pica-bulk-actions-bar");
  if (btnText) btnText.textContent = "Pilih & Hapus Masal";
  if (btn) btn.className = "px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 border border-slate-200 text-slate-700 font-bold text-xs flex items-center space-x-1.5 transition shadow-2xs cursor-pointer";
  if (bar) bar.classList.add("hidden");
  updatePicaBulkActionBar();
  renderPicaTable();
}
window.cancelPicaSelectMode = cancelPicaSelectMode;

function togglePicaJobSelection(jobId, isChecked) {
  if (!state.selectedPicaJobIds) state.selectedPicaJobIds = new Set();
  const idStr = String(jobId);
  if (isChecked) {
    state.selectedPicaJobIds.add(idStr);
  } else {
    state.selectedPicaJobIds.delete(idStr);
  }
  updatePicaBulkActionBar();
  renderPicaTable();
}
window.togglePicaJobSelection = togglePicaJobSelection;

function toggleSelectAllPicaCheckboxes(isChecked) {
  if (!state.selectedPicaJobIds) state.selectedPicaJobIds = new Set();
  const targetIds = state._lastFilteredPicaIds || [];
  if (isChecked) {
    targetIds.forEach(id => state.selectedPicaJobIds.add(String(id)));
  } else {
    targetIds.forEach(id => state.selectedPicaJobIds.delete(String(id)));
  }
  updatePicaBulkActionBar();
  renderPicaTable();
}
window.toggleSelectAllPicaCheckboxes = toggleSelectAllPicaCheckboxes;

function selectAllFilteredPica() {
  if (!state.selectedPicaJobIds) state.selectedPicaJobIds = new Set();
  const currentIds = state._lastFilteredPicaIds || [];
  currentIds.forEach(id => state.selectedPicaJobIds.add(String(id)));
  updatePicaBulkActionBar();
  renderPicaTable();
}
window.selectAllFilteredPica = selectAllFilteredPica;

function deselectAllPica() {
  if (state.selectedPicaJobIds) state.selectedPicaJobIds.clear();
  updatePicaBulkActionBar();
  renderPicaTable();
}
window.deselectAllPica = deselectAllPica;

function updatePicaBulkActionBar() {
  const selectedCount = state.selectedPicaJobIds ? state.selectedPicaJobIds.size : 0;
  const countEl = document.getElementById("pica-selected-count");
  const deleteBtn = document.getElementById("btn-prompt-delete-pica");
  if (countEl) countEl.textContent = selectedCount + " Kendala Terpilih";
  if (deleteBtn) {
    deleteBtn.disabled = (selectedCount === 0);
    if (selectedCount === 0) {
      deleteBtn.classList.add("opacity-50", "cursor-not-allowed");
    } else {
      deleteBtn.classList.remove("opacity-50", "cursor-not-allowed");
    }
  }
}
window.updatePicaBulkActionBar = updatePicaBulkActionBar;

function promptBulkDeletePica() {
  const selectedCount = state.selectedPicaJobIds ? state.selectedPicaJobIds.size : 0;
  if (selectedCount === 0) {
    showToast("Silakan pilih minimal 1 catatan kendala PICA yang ingin dihapus!", "warning");
    return;
  }
  const descEl = document.getElementById("bulk-pica-delete-desc");
  if (descEl) {
    descEl.textContent = "Apakah Anda yakin ingin menghapus " + selectedCount + " data kendala PICA terpilih secara permanen dari antrean dan database?";
  }
  toggleModal("modal-confirm-bulk-delete-pica", true);
}
window.promptBulkDeletePica = promptBulkDeletePica;

async function executeBulkDeletePica() {
  const deleteIds = Array.from(state.selectedPicaJobIds || []);
  if (deleteIds.length === 0) {
    toggleModal("modal-confirm-bulk-delete-pica", false);
    return;
  }

  const confirmBtn = document.getElementById("btn-confirm-bulk-delete-pica");
  if (confirmBtn) {
    confirmBtn.disabled = true;
    confirmBtn.innerHTML = "<span>Menghapus...</span>";
  }

  // Kumpulkan seluruh variasi ID target (id, job_id, no_id)
  const allTargetIds = new Set(deleteIds.map(String));
  const scanList = [
    ...(state.lubetruckState?.jobs || []),
    ...(state.watertruckState?.jobs || []),
    ...(state.unscheduledLtJobs || []),
    ...(state.unscheduledWtJobs || []),
    ...(Array.isArray(state.jobHistory) ? state.jobHistory : []),
    ...(Array.isArray(state.picaCloudRecords) ? state.picaCloudRecords : [])
  ];

  scanList.forEach(item => {
    if (!item) return;
    const sId = String(item.id || '');
    const sJobId = String(item.job_id || '');
    const sNoId = String(item.noId || item.no_id || '');
    if (allTargetIds.has(sId) || allTargetIds.has(sJobId) || allTargetIds.has(sNoId)) {
      if (sId) allTargetIds.add(sId);
      if (sJobId) allTargetIds.add(sJobId);
      if (sNoId) allTargetIds.add(sNoId);
    }
  });
  const deleteSet = allTargetIds;

  try {
    const matchesDel = (item) => {
      if (!item) return false;
      return deleteSet.has(String(item.id || '')) ||
        deleteSet.has(String(item.job_id || '')) ||
        deleteSet.has(String(item.noId || item.no_id || '')) ||
        deleteSet.has(String(item.kode_order || ''));
    };

    // 1. Hapus dari state lokal
    if (state.lubetruckState && Array.isArray(state.lubetruckState.jobs)) {
      state.lubetruckState.jobs = state.lubetruckState.jobs.filter(j => !matchesDel(j));
    }
    if (state.watertruckState && Array.isArray(state.watertruckState.jobs)) {
      state.watertruckState.jobs = state.watertruckState.jobs.filter(j => !matchesDel(j));
    }
    if (Array.isArray(state.unscheduledLtJobs)) {
      state.unscheduledLtJobs = state.unscheduledLtJobs.filter(j => !matchesDel(j));
    }
    if (Array.isArray(state.unscheduledWtJobs)) {
      state.unscheduledWtJobs = state.unscheduledWtJobs.filter(j => !matchesDel(j));
    }
    if (Array.isArray(state.jobHistory)) {
      state.jobHistory = state.jobHistory.filter(h => !matchesDel(h));
    }
    if (Array.isArray(state.picaCloudRecords)) {
      state.picaCloudRecords = state.picaCloudRecords.filter(p => !matchesDel(p));
    }

    saveDatabaseSync();

    if (window.globalDataCache) {
      deleteSet.forEach(id => {
        if (window.globalDataCache.jobs) window.globalDataCache.jobs.delete(id);
        if (window.globalDataCache.orderRequests) window.globalDataCache.orderRequests.delete(id);
      });
    }
    if (typeof safeSaveTrimmedJobsToStorage === 'function') {
      safeSaveTrimmedJobsToStorage();
    }

    // 2. Hapus dari Supabase cloud secara permanen dari tabel fisik
    if (state.supabaseClient) {
      try {
        const fullList = Array.from(allTargetIds);
        for (let i = 0; i < fullList.length; i += 50) {
          const chunk = fullList.slice(i, i + 50);
          await Promise.allSettled([
            state.supabaseClient.from("jobs_lt").delete().in("id", chunk),
            state.supabaseClient.from("jobs_wt").delete().in("id", chunk),
            state.supabaseClient.from("job_history_lt").delete().in("id", chunk),
            state.supabaseClient.from("job_history_wt").delete().in("id", chunk),
            state.supabaseClient.from("pica_records").delete().in("id", chunk),
            state.supabaseClient.from("pica_records").delete().in("job_id", chunk)
          ]);
        }
        console.log("[Supabase Bulk Delete PICA] " + deleteIds.length + " kendala berhasil dihapus dari cloud.");
      } catch (supaErr) {
        console.warn("[Supabase Bulk Delete PICA Warning]", supaErr);
      }
    }

    toggleModal("modal-confirm-bulk-delete-pica", false);
    showToast("Berhasil menghapus masal " + deleteIds.length + " data kendala PICA!", "success");

    cancelPicaSelectMode();
    if (typeof notifyDataChanged === "function") {
      notifyDataChanged({ source: "bulk_delete_pica" });
    }
    if (typeof refreshDashboardData === "function") {
      refreshDashboardData();
    }
    if (typeof refreshActiveTable === "function") {
      refreshActiveTable();
    }
  } catch (err) {
    console.error("[Execute Bulk Delete PICA Error]", err);
    showToast("Terjadi kesalahan saat menghapus data: " + err.message, "error");
  } finally {
    if (confirmBtn) {
      confirmBtn.disabled = false;
      confirmBtn.innerHTML = "<span>Ya, Hapus Kendala</span>";
    }
  }
}
window.executeBulkDeletePica = executeBulkDeletePica;

/**
 * Khusus SCH Top Up Oil: Tampilkan opsi filter "ROM Area" di dropdown Kluster Lubetruck.
 * Untuk kategori lain (Small Track, Big Digger, Clean Air Cleaner): sembunyikan/hapus opsi ROM Area.
 */
function updateLtClusterFilterOptions() {
  const selectEl = document.getElementById('lt-filter-cluster');
  if (!selectEl) return;
  const isTopUp = (state.lubetruckState?.activeCategory === 'topup');
  const existingRomOpt = selectEl.querySelector('option[value="ROM"]');

  if (isTopUp) {
    if (!existingRomOpt) {
      const romOpt = document.createElement('option');
      romOpt.value = 'ROM';
      romOpt.textContent = 'ROM Area';
      const utamaGroup = document.getElementById('lt-optgroup-cluster-utama') || selectEl.querySelector('optgroup[label="Cluster Utama"]') || selectEl;
      utamaGroup.appendChild(romOpt);
    }
  } else {
    if (existingRomOpt) {
      if (selectEl.value === 'ROM') {
        selectEl.value = 'ALL';
        state.lubetruckState.filterCluster = 'ALL';
        state.lubetruckState.hasManualClusterFilter = false;
      }
      existingRomOpt.remove();
    }
  }
  if (!selectEl.value || !Array.from(selectEl.options).some(o => o.value === selectEl.value)) {
    selectEl.value = 'ALL';
    if (state.lubetruckState) state.lubetruckState.filterCluster = 'ALL';
  }
}
window.updateLtClusterFilterOptions = updateLtClusterFilterOptions;

function switchLtCategory(cat) {
  if (typeof triggerHaptic === 'function') triggerHaptic(8);
  if (_pendingNavRenderRaf) {
    cancelAnimationFrame(_pendingNavRenderRaf);
    _pendingNavRenderRaf = null;
  }
  state.lubetruckState.activeCategory = cat;
  state.lubetruckState.hasManualDateFilter = false;
  if (typeof updateLtClusterFilterOptions === 'function') {
    updateLtClusterFilterOptions();
  }

  const isOilman = (state.currentUser?.role === 'mp_lt' || state.currentUser?.role === 'oilman');
  const today = getEffectiveTodayString();
  const tomorrow = (typeof getTomorrowDateStr === 'function') ? getTomorrowDateStr(today) : today;
  const ltDate = document.getElementById('lt-filter-date');

  if (isOilman) {
    if (cat === 'topup') {
      // Khusus SCH Top Up Oil di akses Oilman:
      // - Shift 1 (05:00 - 16:59): tetap tanggal hari ini (today) agar jadwal hari ini tidak tersembunyi
      // - Shift 2 (17:00 - 04:59): maju 1 hari (H+1 / tomorrow) setelah pergantian Shift 1 ke 2
      const topUpTargetDate = (typeof getTopUpOilOilmanTargetDate === 'function') ? getTopUpOilOilmanTargetDate(today) : today;
      if (ltDate) {
        ltDate.value = topUpTargetDate;
        ltDate.max = tomorrow;
      }
      state.lubetruckState.filterDate = topUpTargetDate;
      if (typeof ensureJobsForDate === 'function') ensureJobsForDate(topUpTargetDate);
    } else {
      // Kategori lain (small, digger, aircleaner): kembali ke hari ini
      if (ltDate) {
        ltDate.value = today;
        ltDate.max = today;
      }
      state.lubetruckState.filterDate = today;
      if (typeof ensureJobsForDate === 'function') ensureJobsForDate(today);
    }
  }

  ['small', 'digger', 'aircleaner', 'topup'].forEach(c => {
    const btn = document.getElementById(`btn-lt-cat-${c}`);
    if (btn) {
      if (c === cat) {
        btn.className = 'px-3 py-1.5 rounded-xl text-xs font-bold transition bg-brand-200 text-brand-800 shadow-2xs cursor-pointer outline-none focus:outline-none';
        try { btn.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' }); } catch (e) { }
      } else {
        btn.className = 'px-3 py-1.5 rounded-xl text-xs font-bold transition bg-slate-100 text-slate-600 hover:bg-slate-200 cursor-pointer outline-none focus:outline-none';
      }
      try { btn.blur(); } catch (e) { }
    }
  });
  if (typeof syncAcSchUploadButtonVisibility === 'function') syncAcSchUploadButtonVisibility();
  if (window._pendingLtCatSwitchRaf) {
    cancelAnimationFrame(window._pendingLtCatSwitchRaf);
    window._pendingLtCatSwitchRaf = null;
  }
  if (typeof requestAnimationFrame === 'function') {
    window._pendingLtCatSwitchRaf = requestAnimationFrame(() => {
      window._pendingLtCatSwitchRaf = requestAnimationFrame(() => {
        window._pendingLtCatSwitchRaf = null;
        if (state.activeTab === 'lt-schedule') renderLtScheduleTable();
      });
    });
  } else {
    renderLtScheduleTable();
  }
}

/**
 * Hitung string tanggal besok (YYYY-MM-DD / H+1)
 */
function getTomorrowDateStr(dateStr) {
  if (!dateStr) return '';
  const parts = dateStr.split('-');
  const y = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10) - 1;
  const d = parseInt(parts[2], 10);
  const dt = new Date(y, m, d);
  dt.setDate(dt.getDate() + 1);
  const resY = dt.getFullYear();
  const resM = String(dt.getMonth() + 1).padStart(2, '0');
  const resD = String(dt.getDate()).padStart(2, '0');
  return `${resY}-${resM}-${resD}`;
}
window.getTomorrowDateStr = getTomorrowDateStr;

/**
 * Menentukan tanggal filter target untuk SCH Top Up Oil pada akses Oilman:
 * - Shift 1 (05:00 - 16:59): Tetap tanggal hari ini (today) agar jadwal hari ini tidak tersembunyi
 * - Shift 2 (17:00 - 04:59): Maju ke tanggal esok hari (tomorrow / H+1) setelah berganti dari Shift 1 ke 2
 */
function getTopUpOilOilmanTargetDate(todayStr = null) {
  const today = todayStr || (typeof getEffectiveTodayString === 'function' ? getEffectiveTodayString() : new Date().toISOString().slice(0, 10));
  const hour = new Date().getHours();
  // Shift 1: 05:00 - 16:59, Shift 2: 17:00 - 04:59
  const isShift2 = (hour < 5 || hour >= 17);
  if (isShift2) {
    return (typeof getTomorrowDateStr === 'function') ? getTomorrowDateStr(today) : today;
  }
  return today;
}
window.getTopUpOilOilmanTargetDate = getTopUpOilOilmanTargetDate;

/**
 * Hitung string tanggal kemarin (YYYY-MM-DD)
 */
function getYesterdayDateStr(dateStr) {
  if (!dateStr) return '';
  const parts = dateStr.split('-');
  const y = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10) - 1;
  const d = parseInt(parts[2], 10);
  const dt = new Date(y, m, d);
  dt.setDate(dt.getDate() - 1);
  const resY = dt.getFullYear();
  const resM = String(dt.getMonth() + 1).padStart(2, '0');
  const resD = String(dt.getDate()).padStart(2, '0');
  return `${resY}-${resM}-${resD}`;
}

/**
 * Buka modal konfirmasi untuk menyalin jadwal tanggal kemarin ke tanggal 1
 */
/**
 * Buka modal konfirmasi untuk menyalin jadwal tanggal kemarin ke tanggal 1 (Generate Shift 1 & 2 sekaligus)
 */
async function promptApplyYesterdaySchedule(targetCat, targetShift = 'ALL', targetType = 'LT') {
  const isAdmin = isAdminOrPlanner();
  if (!isAdmin) {
    showToast('Hanya Admin / Planner yang memiliki akses menyalin jadwal.', 'warning');
    return;
  }

  const isWt = (targetType === 'WT' || targetCat === 'coal' || targetCat === 'non_coal');
  const selectedDate = (isWt ? state.watertruckState?.filterDate : state.lubetruckState?.filterDate) || getEffectiveTodayString();
  const yesterdayDateStr = getYesterdayDateStr(selectedDate);

  const catNames = {
    small: 'Small Track',
    digger: 'Greasing Big Digger',
    coal: 'Washing Coal',
    non_coal: 'Washing Non-Coal'
  };
  const catLabel = catNames[targetCat] || targetCat;

  // 1. Ambil kandidat job kemarin dari memori (Shift 1 & Shift 2 sekaligus jika targetShift === 'ALL')
  const sourceArray = isWt ? (state.watertruckState?.jobs || []) : (state.lubetruckState?.jobs || []);
  let foundJobs = sourceArray.filter(j => {
    const mCat = (j.cat === targetCat);
    const mDate = (j.tanggal === yesterdayDateStr);
    const mShift = (targetShift === 'ALL' || targetCat === 'digger' || targetCat === 'non_coal') ? true : (Number(j.shift) === Number(targetShift));
    return mCat && mDate && mShift;
  });

  let effectiveSourceDate = yesterdayDateStr;

  // 2. Jika di memori belum ada data kemarin, query langsung ke Supabase
  if (foundJobs.length === 0 && state.supabaseClient) {
    try {
      let supaQuery = state.supabaseClient.from('jobs')
        .select('id, cat, tanggal, shift, cluster, lokasi, type_unit, no_lambung, armada_unit, opt_name, mp1, mp2, waktu_rencana, ada_operator, service_type')
        .eq('tanggal', yesterdayDateStr)
        .eq('cat', targetCat);
      if (targetShift !== 'ALL' && targetCat !== 'digger' && targetCat !== 'non_coal' && targetShift) {
        supaQuery = supaQuery.eq('shift', parseInt(targetShift, 10));
      }
      const { data: supaYesterday, error } = await supaQuery.limit(500);
      if (!error && Array.isArray(supaYesterday) && supaYesterday.length > 0) {
        foundJobs = supaYesterday.map(row => ({
          id: String(row.id),
          cat: row.cat || targetCat,
          tanggal: row.tanggal,
          shift: parseInt(row.shift, 10) || 1,
          cluster: row.cluster || 'Selatan',
          lokasi: row.lokasi || '',
          typeUnit: row.type_unit || 'Unit',
          noLambung: row.no_lambung || '',
          waktu: row.waktu_rencana || row.waktu || '07:00 s/d 07:15',
          ltUnit: row.armada_unit || '-',
          wtUnit: row.armada_unit || '-',
          armada: row.armada_unit,
          opt: row.opt_name || '-',
          mp1: row.mp1 || '-',
          mp2: row.mp2 || '-',
          keterangan: row.keterangan || '',
          washingRound: row.washing_round || 1,
          pattern: row.pattern || 'AUTO'
        }));
      }
    } catch (err) {
      console.warn('[Supabase Fallback Query Error]', err);
    }
  }

  // 3. Fallback jika kemarin hari libur: ambil dari tanggal jadwal terakhir sebelumnya
  if (foundJobs.length === 0) {
    const priorJobs = sourceArray.filter(j => j.cat === targetCat && j.tanggal && j.tanggal < selectedDate);
    if (priorJobs.length > 0) {
      priorJobs.sort((a, b) => b.tanggal.localeCompare(a.tanggal));
      const latestPriorDate = priorJobs[0].tanggal;
      const fallbackJobs = priorJobs.filter(j => {
        const mDate = (j.tanggal === latestPriorDate);
        const mShift = (targetShift === 'ALL' || targetCat === 'digger' || targetCat === 'non_coal') ? true : (Number(j.shift) === Number(targetShift));
        return mDate && mShift;
      });
      if (fallbackJobs.length > 0) {
        foundJobs = fallbackJobs;
        effectiveSourceDate = latestPriorDate;
      }
    }
  }

  // 4. Jika tetap tidak ada job sama sekali
  if (foundJobs.length === 0) {
    showToast(`Tidak ditemukan riwayat unit untuk kategori ${catLabel} pada tanggal kemarin (${yesterdayDateStr}) maupun sebelumnya.`, 'warning');
    return;
  }

  // Hitung rincian Shift 1 & Shift 2
  const s1Count = foundJobs.filter(j => Number(j.shift) === 1).length;
  const s2Count = foundJobs.filter(j => Number(j.shift) === 2).length;

  // 5. Simpan konteks untuk dieksekusi oleh modal
  state._pendingApplyYesterday = {
    targetCat,
    targetShift,
    targetType: isWt ? 'WT' : 'LT',
    selectedDate,
    sourceDate: effectiveSourceDate,
    sourceJobs: foundJobs
  };

  // 6. Populasi konten Modal
  const titleEl = document.getElementById('apply-yesterday-title');
  const descEl = document.getElementById('apply-yesterday-desc');
  const previewEl = document.getElementById('apply-yesterday-preview');
  const countEl = document.getElementById('apply-yesterday-unit-count');

  if (titleEl) {
    titleEl.textContent = `Gunakan Jadwal ${catLabel}`;
  }
  if (descEl) {
    const isExactYesterday = (effectiveSourceDate === yesterdayDateStr);
    const shiftBreakdown = (targetCat === 'digger' || targetCat === 'non_coal')
      ? ''
      : ` (Shift 1: ${s1Count} unit, Shift 2: ${s2Count} unit)`;
    descEl.innerHTML = `Ditemukan <b>${foundJobs.length} unit</b> dari jadwal tanggal <b>${formatIndonesianDateWithDay(effectiveSourceDate)}</b>${shiftBreakdown}${!isExactYesterday ? ' <i>(jadwal terakhir sebelumnya)</i>' : ''}.<br>Salin dan generate unit-unit ini ke tanggal <b>${formatIndonesianDateWithDay(selectedDate)}</b> untuk <b>Shift 1 &amp; Shift 2</b>?`;
  }
  if (countEl) {
    countEl.textContent = `${foundJobs.length} Unit (Shift 1 & 2)`;
  }
  if (previewEl) {
    previewEl.innerHTML = foundJobs.map(j => `
      <div class="px-2.5 py-1.5 rounded-xl bg-white border border-slate-200/80 shadow-2xs flex items-center justify-between text-left">
        <div>
          <div class="flex items-center space-x-1.5">
            <span class="font-mono font-black text-slate-800 text-xs block leading-tight">${j.noLambung}</span>
            <span class="px-1.5 py-0.2 rounded text-[8px] font-extrabold ${Number(j.shift) === 2 ? 'bg-indigo-100 text-indigo-700' : 'bg-amber-100 text-amber-800'}">S${j.shift || 1}</span>
          </div>
          <span class="text-[9px] font-bold text-slate-400 block uppercase leading-tight mt-0.5">${j.typeUnit || 'Unit'}</span>
        </div>
        <div class="text-right">
          <span class="text-[10px] font-extrabold text-emerald-800 block leading-tight">KGU ${j.cluster || '-'}</span>
          <span class="text-[9px] text-slate-500 font-semibold block uppercase leading-tight">${j.lokasi || '-'}</span>
        </div>
      </div>
    `).join('');
  }

  const autoMonthWrap = document.getElementById('apply-yesterday-auto-month-label');
  const autoMonthChk = document.getElementById('apply-yesterday-auto-month');
  const normPendingCat = String(targetCat || '').toLowerCase().trim();
  const hideAutoMonth = ['topup', 'topup_oil', 'top up oil', 'aircleaner', 'air_cleaner', 'air cleaner'].includes(normPendingCat);
  if (autoMonthWrap) autoMonthWrap.classList.toggle('hidden', hideAutoMonth);
  if (autoMonthChk) autoMonthChk.checked = !hideAutoMonth;

  toggleModal('modal-apply-yesterday-schedule', true);
}
window.promptApplyYesterdaySchedule = promptApplyYesterdaySchedule;

/**
 * Eksekusi penerapan jadwal tanggal kemarin ke tanggal 1 (Shift 1 & 2) dan sinkronisasi Cloud Supabase
 */
async function executeApplyYesterdaySchedule() {
  const pending = state._pendingApplyYesterday;
  if (!pending || !pending.sourceJobs || pending.sourceJobs.length === 0) {
    showToast('Data jadwal tidak valid.', 'error');
    toggleModal('modal-apply-yesterday-schedule', false);
    return;
  }

  const { targetCat, targetType, selectedDate, sourceJobs } = pending;
  const isWt = (targetType === 'WT');
  const normTargetCat = String(targetCat || '').toLowerCase().trim();
  const isManualOnlyCat = ['topup', 'topup_oil', 'top up oil', 'aircleaner', 'air_cleaner', 'air cleaner'].includes(normTargetCat);
  const autoMonth = !isManualOnlyCat && (document.getElementById('apply-yesterday-auto-month')?.checked !== false);
  const targetMonthKey = selectedDate.slice(0, 7);

  const confirmBtn = document.getElementById('btn-apply-yesterday-confirm');
  if (confirmBtn) {
    confirmBtn.disabled = true;
    confirmBtn.innerHTML = '<span>⌛ Memproses Jadwal Shift 1 & 2...</span>';
  }

  try {
    const targetArray = isWt ? state.watertruckState.jobs : state.lubetruckState.jobs;
    const existingIds = new Set(targetArray.map(j => j.id));
    const createdJobs = [];
    const masterUnits = state.masterUnits || [];

    sourceJobs.forEach(src => {
      const cleanLambung = (src.noLambung || 'UNIT').trim().toUpperCase();
      const unitInfo = masterUnits.find(u => (u.lambung || '').toUpperCase() === cleanLambung);
      const currentCluster = unitInfo?.cluster || src.cluster || 'Selatan';
      const currentLokasi = unitInfo?.lokasi || src.lokasi || '';
      const currentType = unitInfo?.type || src.typeUnit || 'Unit';
      const effectiveShift = parseInt(src.shift || 1, 10);

      let pattern = src.pattern || 'AUTO';
      if (targetCat === 'digger' && (pattern === 'AUTO' || !pattern)) {
        const cInfo = (typeof getDiggerCycleFromDate === 'function')
          ? getDiggerCycleFromDate(selectedDate)
          : { pattern: 'POLA_C' };
        pattern = cInfo.pattern;
      }

      const baseJob = {
        cat: targetCat,
        tanggal: selectedDate,
        tanggalRealisasi: selectedDate,
        shift: effectiveShift,
        cluster: currentCluster,
        lokasi: currentLokasi,
        typeUnit: currentType,
        noLambung: cleanLambung,
        waktu: src.waktu || '07:00 s/d 07:15',
        ltUnit: isWt ? '-' : (src.ltUnit || src.armada || '-'),
        wtUnit: isWt ? (src.wtUnit || src.armada || '-') : '-',
        armada: src.armada || '-',
        targetType: isWt ? 'WT' : 'LT',
        opt: src.opt || '-',
        mp1: src.mp1 || '-',
        mp2: src.mp2 || '-',
        status: 'scheduled',
        isPending: false,
        carryCount: 0,
        jamStart: '',
        jamEnd: '',
        durasi: null,
        fotos: [],
        keterangan: src.keterangan || '',
        washingRound: src.washingRound || 1,
        pattern: pattern
      };

      if (autoMonth && typeof generateMonthlySchedule === 'function') {
        const monthlyList = generateMonthlySchedule(baseJob, targetMonthKey, masterUnits);
        monthlyList.forEach(mj => createdJobs.push(mj));
      } else {
        const idPrefix = isWt ? 'WT-SCH-' : 'LT-SCH-';
        const catKey = (typeof getScheduleCategoryKey === "function") ? getScheduleCategoryKey(baseJob.cat, isWt) : (isWt ? "coal" : "small");
        const roundSuffix = (isWt && parseInt(baseJob.washingRound, 10) === 2) ? "-W2" : "";
        baseJob.id = (typeof generateScheduleJobId === 'function') ? generateScheduleJobId(baseJob, selectedDate, effectiveShift, baseJob.washingRound) : `${idPrefix}${selectedDate.replace(/-/g, '')}-${cleanLambung}-${catKey}-S${effectiveShift}${roundSuffix}`;
        createdJobs.push(baseJob);
      }
    });

    // Masukkan ke targetArray in-memory dengan proteksi anti-overwrite job selesai
    createdJobs.forEach(nj => {
      if (existingIds.has(nj.id)) {
        const idx = targetArray.findIndex(item => item.id === nj.id);
        if (idx !== -1) {
          const existingJob = targetArray[idx];
          // PENGAMAN MUTLAK: Jangan pernah menimpa job yang sudah selesai / dikerjakan / terkunci!
          if (typeof isJobLockedOrFinished === 'function' && isJobLockedOrFinished(existingJob)) {
            return; // Pertahankan job yang sudah selesai
          }
          targetArray[idx] = nj;
        }
      } else {
        targetArray.push(nj);
        existingIds.add(nj.id);
      }
    });

    saveDatabaseSync();

    // Kirim batch atomic ke Supabase (Hanya jadwal baru atau belum dikerjakan, JANGAN menimpa yang sudah selesai)
    if (state.supabaseClient && createdJobs.length > 0) {
      const batchRows = [];
      createdJobs.forEach(job => {
        const targetId = String(job.id);
        const existingJob = targetArray.find(item => String(item.id) === targetId);
        if (existingJob && typeof isJobLockedOrFinished === 'function' && isJobLockedOrFinished(existingJob)) {
          return; // Lewati dari update scheduled agar status selesai di Supabase tidak tertimpa
        }
        const isWtRow = (targetId.startsWith('WTJ') || targetId.startsWith('WT-SCH') || job.targetType === 'WT' || (job.wtUnit && job.wtUnit !== '-'));
        batchRows.push({
          id: targetId,
          job_type: isWtRow ? 'sch_wt' : 'sch_lt',
          cat: job.cat || 'small',
          tanggal: job.tanggal,
          shift: parseInt(job.shift, 10) || 1,
          washing_round: typeof getJobWashingRound === 'function' ? getJobWashingRound(job) : (parseInt(job.washingRound, 10) || 1),
          cluster: job.cluster || 'Selatan',
          waktu_rencana: job.waktu || '07:00 s/d 07:15',
          type_unit: job.typeUnit || 'Unit',
          no_lambung: job.noLambung || '',
          lokasi: job.lokasi || '',
          armada_unit: isWtRow ? (job.wtUnit || job.armada || '-') : (job.ltUnit || job.armada || '-'),
          opt_name: job.opt || '-',
          mp1: job.mp1 || '-',
          mp2: job.mp2 || '-',
          jam_start: '',
          jam_end: '',
          durasi: null,
          status: 'scheduled',
          keterangan: job.keterangan || '',
          is_pending: false,
          updated_at: new Date().toISOString()
        });
      });

      const { error } = batchRows.length > 0
        ? await batchUpsertJobsToSupabase(batchRows)
        : { error: null };
      if (error) {
        console.warn('[Supabase Apply Yesterday Batch Error]', error);
      } else {
        console.log(`[Supabase Apply Yesterday Batch OK] ${batchRows.length} jobs tersinkronisasi ke cloud sebagai sch_lt / sch_wt.`);
      }
    }

    toggleModal('modal-apply-yesterday-schedule', false);
    showToast(`Berhasil menerapkan ${sourceJobs.length} unit (${createdJobs.length} total jadwal) untuk Shift 1 & 2!`, 'success');
    refreshActiveTable();
  } catch (err) {
    console.error('[Apply Yesterday Error]', err);
    showToast('Terjadi kesalahan saat menerapkan jadwal: ' + err.message, 'error');
  } finally {
    if (confirmBtn) {
      confirmBtn.disabled = false;
      confirmBtn.innerHTML = '<span>Ya, Terapkan Jadwal</span>';
    }
    state._pendingApplyYesterday = null;
  }
}
window.executeApplyYesterdaySchedule = executeApplyYesterdaySchedule;

/**
 * =========================================================================
 * FITUR DUPLIKASI JADWAL WATER TRUCK (WASHING COAL & WASHING ROM)
 * Mempermudah Admin menduplikasi unit:
 * 1. Washing 1 ke Washing 2 (Shift 1 atau Shift 2)
 * 2. Shift 1 ke Shift 2 (Washing 1 & 2 pada hari yang sama)
 * 3. Shift Kemarin ke Shift Hari Ini
 * =========================================================================
 */

function getJobWashingRound(job) {
  if (!job) return 1;
  const idStr = String(job.job_id || job.no_id || job.noId || job.id || '').toUpperCase();
  if (/(?:^|[-_])W2(?:[-_]|$)/i.test(idStr)) return 2;
  if (/(?:^|[-_])W1(?:[-_]|$)/i.test(idStr)) return 1;

  const explicitRound = parseInt(job.washingRound !== undefined ? job.washingRound : job.washing_round, 10);
  if (explicitRound === 2) return 2;
  if (explicitRound === 1) return 1;

  // Jangan gunakan jamStart eksekusi aktual untuk menebak round karena jadwal W1 bisa saja dikerjakan telat di jendela jam W2
  const waktuStr = String(job.waktu || job.waktu_rencana || '');
  if (/(?:11:[2-5]\d|12:\d\d|13:\d\d|14:\d\d|23:[3-5]\d|00:\d\d|01:\d\d|02:\d\d)/.test(waktuStr)) return 2;
  return 1;
}
window.getJobWashingRound = getJobWashingRound;

async function quickDuplicateWtWashing1To2(shiftNum = 1) {
  if (!isAdminOrPlanner()) {
    showToast('Hanya akun Admin yang dapat menduplikasi jadwal.', 'warning');
    return;
  }
  const activeCat = state.watertruckState?.activeCategory || 'coal';
  const selectedDate = state.watertruckState?.filterDate || getEffectiveTodayString();
  const shift = parseInt(shiftNum, 10) || 1;

  // 1. Ambil unit di Washing 1 untuk tanggal & shift ini
  const allWtJobs = state.watertruckState?.jobs || [];
  const sourceJobs = allWtJobs.filter(j => {
    const jS = (typeof extractShiftFromJob === 'function') ? extractShiftFromJob(j) : (parseInt(j.shift, 10) || 1);
    const jR = (typeof extractRoundFromJob === 'function') ? extractRoundFromJob(j) : (parseInt(j.washingRound, 10) || 1);
    return (j.cat === activeCat) &&
      (j.tanggal === selectedDate) &&
      (jS === shift) &&
      (jR === 1);
  });

  if (sourceJobs.length === 0) {
    showToast(`Tidak ditemukan unit di Washing Ke 1 (Shift ${shift}) pada tanggal ${selectedDate} untuk disalin.`, 'warning');
    return;
  }

  // 2. Cek unit yang sudah ada di Washing 2 (cegah duplikasi)
  const existingW2Lambungs = new Set(
    allWtJobs.filter(j => {
      const jS = (typeof extractShiftFromJob === 'function') ? extractShiftFromJob(j) : (parseInt(j.shift, 10) || 1);
      const jR = (typeof extractRoundFromJob === 'function') ? extractRoundFromJob(j) : (parseInt(j.washingRound, 10) || 1);
      return (j.cat === activeCat) &&
        (j.tanggal === selectedDate) &&
        (jS === shift) &&
        (jR === 2);
    }).map(j => (j.noLambung || '').trim().toUpperCase())
  );

  const candidates = sourceJobs.filter(j => !existingW2Lambungs.has((j.noLambung || '').trim().toUpperCase()));
  if (candidates.length === 0) {
    showToast(`Semua (${sourceJobs.length}) unit dari Washing Ke 1 sudah ada di Washing Ke-2!`, 'info');
    return;
  }

  const defaultTime = (shift === 1) ? '11:30 s/d 12:00' : '23:30 s/d 00:00';
  const newJobs = [];
  let skippedCrossCat = 0;

  candidates.forEach(src => {
    const cleanLambung = (src.noLambung || '').trim().toUpperCase();
    const randSuffix = Math.random().toString(36).substr(2, 4);
    const id = (typeof generateScheduleJobId === 'function') ? generateScheduleJobId({ ...src, targetType: 'WT', cat: activeCat, washingRound: 2 }, selectedDate, shift, 2) : `WT-SCH-${selectedDate.replace(/-/g, '')}-${cleanLambung}-S${shift}-W2-${randSuffix}`;
    const conflictOtherCat = allWtJobs.find(x => String(x.id) === String(id) && String(x.cat || '').toLowerCase().trim() !== String(activeCat).toLowerCase().trim());
    if (conflictOtherCat) {
      skippedCrossCat++;
      return;
    }
    const job = {
      id: id,
      cat: activeCat,
      tanggal: selectedDate,
      tanggalRealisasi: selectedDate,
      shift: shift,
      cluster: src.cluster || 'Selatan',
      lokasi: src.lokasi || '',
      typeUnit: src.typeUnit || 'Unit',
      noLambung: cleanLambung,
      waktu: defaultTime,
      ltUnit: '-',
      wtUnit: src.wtUnit || src.armada || 'WT101',
      armada: src.armada || src.wtUnit || 'WT101',
      targetType: 'WT',
      opt: src.opt || '-',
      mp1: src.mp1 || '-',
      mp2: src.mp2 || '-',
      status: 'scheduled',
      isPending: false,
      carryCount: 0,
      jamStart: '',
      jamEnd: '',
      durasi: null,
      fotos: [],
      keterangan: '',
      washingRound: 2,
      adaOperator: 'Ya',
      unitTurun: 'Ya',
      unitSwing: 'Ya',
      pattern: src.pattern || 'AUTO'
    };
    newJobs.push(job);
    state.watertruckState.jobs.push(job);
    if (typeof registerJobToGlobalCache === 'function') {
      registerJobToGlobalCache(job);
    }
  });

  saveDatabaseSync();

  // Supabase batch sync
  if (state.supabaseClient && newJobs.length > 0) {
    const batchRows = newJobs.map(job => ({
      id: String(job.id),
      job_type: 'sch_wt',
      cat: job.cat,
      tanggal: job.tanggal,
      shift: parseInt(job.shift, 10),
      washing_round: 2,
      cluster: job.cluster,
      waktu_rencana: job.waktu,
      type_unit: job.typeUnit,
      no_lambung: job.noLambung,
      lokasi: job.lokasi,
      armada_unit: job.armada,
      opt_name: job.opt,
      mp1: job.mp1,
      mp2: job.mp2,
      status: 'scheduled',
      is_pending: false,
      updated_at: new Date().toISOString()
    }));
    batchUpsertJobsToSupabase(batchRows).then(({ error }) => {
      if (error) console.warn('[Supabase Duplicate W1->W2 Error]', error);
      else console.log(`[Supabase Duplicate W1->W2 OK] ${batchRows.length} jobs synced.`);
    });
  }

  if (typeof notifyDataChanged === 'function') notifyDataChanged('jobs_updated');
  renderWtScheduleTable();
  const skipNote = skippedCrossCat > 0 ? ` (${skippedCrossCat} unit dilewati karena bentrok ID dengan kategori Washing lain)` : '';
  showToast(`Berhasil menduplikasi ${newJobs.length} unit ke Washing Ke-2 (Shift ${shift})!${skipNote}`, skippedCrossCat > 0 ? 'warning' : 'success');
}
window.quickDuplicateWtWashing1To2 = quickDuplicateWtWashing1To2;

async function quickDuplicateWtShift(fromShift = 1, toShift = 2) {
  if (!isAdminOrPlanner()) {
    showToast('Hanya akun Admin yang dapat menduplikasi jadwal.', 'warning');
    return;
  }
  const activeCat = state.watertruckState?.activeCategory || 'coal';
  const selectedDate = state.watertruckState?.filterDate || getEffectiveTodayString();
  const fShift = parseInt(fromShift, 10);
  const tShift = parseInt(toShift, 10);

  const allWtJobs = state.watertruckState?.jobs || [];
  const sourceJobs = allWtJobs.filter(j => {
    return (j.cat === activeCat) &&
      (j.tanggal === selectedDate) &&
      (parseInt(j.shift, 10) === fShift);
  });

  if (sourceJobs.length === 0) {
    showToast(`Tidak ditemukan unit di Shift ${fShift} pada tanggal ${selectedDate} untuk disalin.`, 'warning');
    return;
  }

  // Cek unit yang sudah ada di target shift per washing round
  const existingTargetKeys = new Set(
    allWtJobs.filter(j => {
      return (j.cat === activeCat) &&
        (j.tanggal === selectedDate) &&
        (parseInt(j.shift, 10) === tShift);
    }).map(j => `${(j.noLambung || '').trim().toUpperCase()}_W${j.washingRound || 1}`)
  );

  const candidates = sourceJobs.filter(j => {
    const key = `${(j.noLambung || '').trim().toUpperCase()}_W${j.washingRound || 1}`;
    return !existingTargetKeys.has(key);
  });

  if (candidates.length === 0) {
    showToast(`Semua (${sourceJobs.length}) unit dari Shift ${fShift} sudah ada di Shift ${tShift}!`, 'info');
    return;
  }

  const newJobs = [];
  let skippedCrossCat = 0;
  candidates.forEach(src => {
    const cleanLambung = (src.noLambung || '').trim().toUpperCase();
    const round = parseInt(src.washingRound, 10) || 1;
    const defaultTime = (tShift === 2)
      ? (round === 1 ? '18:00 s/d 18:30' : '23:30 s/d 00:00')
      : (round === 1 ? '06:00 s/d 06:30' : '11:30 s/d 12:00');

    let opt = src.opt || '-';
    let mp1 = src.mp1 || '-';
    let mp2 = src.mp2 || '-';
    if (typeof getPersonnelForArmada === 'function' && src.armada) {
      const crew = getPersonnelForArmada(src.armada, src.cluster, tShift, selectedDate);
      if (crew?.opt && crew.opt !== '-') opt = crew.opt;
      if (crew?.mp1 && crew.mp1 !== '-') mp1 = crew.mp1;
      if (crew?.mp2 && crew.mp2 !== '-') mp2 = crew.mp2;
    }

    const randSuffix = Math.random().toString(36).substr(2, 4);
    const id = (typeof generateScheduleJobId === 'function') ? generateScheduleJobId({ ...src, targetType: 'WT', cat: activeCat, washingRound: round }, selectedDate, tShift, round) : `WT-SCH-${selectedDate.replace(/-/g, '')}-${cleanLambung}-S${tShift}-W${round}-${randSuffix}`;
    const conflictOtherCat = allWtJobs.find(x => String(x.id) === String(id) && String(x.cat || '').toLowerCase().trim() !== String(activeCat).toLowerCase().trim());
    if (conflictOtherCat) {
      skippedCrossCat++;
      return;
    }
    const job = {
      id: id,
      cat: activeCat,
      tanggal: selectedDate,
      tanggalRealisasi: selectedDate,
      shift: tShift,
      cluster: src.cluster || 'Selatan',
      lokasi: src.lokasi || '',
      typeUnit: src.typeUnit || 'Unit',
      noLambung: cleanLambung,
      waktu: defaultTime,
      ltUnit: '-',
      wtUnit: src.wtUnit || src.armada || 'WT101',
      armada: src.armada || src.wtUnit || 'WT101',
      targetType: 'WT',
      opt: opt,
      mp1: mp1,
      mp2: mp2,
      status: 'scheduled',
      isPending: false,
      carryCount: 0,
      jamStart: '',
      jamEnd: '',
      durasi: null,
      fotos: [],
      keterangan: src.keterangan || '',
      washingRound: round,
      adaOperator: 'Ya',
      unitTurun: 'Ya',
      unitSwing: 'Ya',
      pattern: src.pattern || 'AUTO'
    };
    newJobs.push(job);
    state.watertruckState.jobs.push(job);
    if (typeof registerJobToGlobalCache === 'function') {
      registerJobToGlobalCache(job);
    }
  });

  saveDatabaseSync();

  if (state.supabaseClient && newJobs.length > 0) {
    const batchRows = newJobs.map(job => ({
      id: String(job.id),
      job_type: 'sch_wt',
      cat: job.cat,
      tanggal: job.tanggal,
      shift: parseInt(job.shift, 10),
      washing_round: parseInt(job.washingRound, 10) || 1,
      cluster: job.cluster,
      waktu_rencana: job.waktu,
      type_unit: job.typeUnit,
      no_lambung: job.noLambung,
      lokasi: job.lokasi,
      armada_unit: job.armada,
      opt_name: job.opt,
      mp1: job.mp1,
      mp2: job.mp2,
      status: 'scheduled',
      is_pending: false,
      updated_at: new Date().toISOString()
    }));
    batchUpsertJobsToSupabase(batchRows).then(({ error }) => {
      if (error) console.warn('[Supabase Duplicate Shift Error]', error);
      else console.log(`[Supabase Duplicate Shift OK] ${batchRows.length} jobs synced.`);
    });
  }

  if (typeof notifyDataChanged === 'function') notifyDataChanged('jobs_updated');
  renderWtScheduleTable();
  showToast(`Berhasil menduplikasi ${newJobs.length} unit dari Shift ${fShift} ke Shift ${tShift}!`, 'success');
}
window.quickDuplicateWtShift = quickDuplicateWtShift;

async function quickDuplicateWtFromYesterdayShift(sourceShift = 1, targetShift = 1) {
  if (!isAdminOrPlanner()) {
    showToast('Hanya akun Admin yang dapat menduplikasi jadwal.', 'warning');
    return;
  }
  const activeCat = state.watertruckState?.activeCategory || 'coal';
  const selectedDate = state.watertruckState?.filterDate || getEffectiveTodayString();
  const yesterdayDateStr = getYesterdayDateStr(selectedDate);
  const sShift = parseInt(sourceShift, 10);
  const tShift = parseInt(targetShift, 10);

  let foundJobs = (state.watertruckState?.jobs || []).filter(j => {
    return (j.cat === activeCat) &&
      (j.tanggal === yesterdayDateStr) &&
      (parseInt(j.shift, 10) === sShift);
  });

  // Supabase fallback
  if (foundJobs.length === 0 && state.supabaseClient) {
    try {
      const { data, error } = await state.supabaseClient.from('jobs')
        .select('id, cat, tanggal, shift, washing_round, cluster, lokasi, type_unit, no_lambung, armada_unit, opt_name, mp1, mp2, waktu_rencana, ada_operator, service_type')
        .eq('tanggal', yesterdayDateStr)
        .eq('cat', activeCat)
        .eq('shift', sShift)
        .limit(500);
      if (!error && Array.isArray(data) && data.length > 0) {
        foundJobs = data.map(row => ({
          id: String(row.id),
          cat: row.cat || activeCat,
          tanggal: row.tanggal,
          shift: parseInt(row.shift, 10) || sShift,
          washingRound: row.washing_round || 1,
          cluster: row.cluster || 'Selatan',
          lokasi: row.lokasi || '',
          typeUnit: row.type_unit || 'Unit',
          noLambung: row.no_lambung || '',
          waktu: row.waktu_rencana || '',
          wtUnit: row.armada_unit || 'WT101',
          armada: row.armada_unit || 'WT101',
          opt: row.opt_name || '-',
          mp1: row.mp1 || '-',
          mp2: row.mp2 || '-',
          keterangan: row.keterangan || ''
        }));
      }
    } catch (e) {
      console.warn('[Supabase Yesterday Fallback Error]', e);
    }
  }

  // Prior date fallback
  if (foundJobs.length === 0) {
    const priorJobs = (state.watertruckState?.jobs || []).filter(j => j.cat === activeCat && j.tanggal && j.tanggal < selectedDate && parseInt(j.shift, 10) === sShift);
    if (priorJobs.length > 0) {
      priorJobs.sort((a, b) => b.tanggal.localeCompare(a.tanggal));
      const latestPriorDate = priorJobs[0].tanggal;
      foundJobs = priorJobs.filter(j => j.tanggal === latestPriorDate);
    }
  }

  if (foundJobs.length === 0) {
    showToast(`Tidak ditemukan riwayat unit Shift ${sShift} kemarin (${yesterdayDateStr}) untuk disalin.`, 'warning');
    return;
  }

  const existingTargetKeys = new Set(
    (state.watertruckState?.jobs || []).filter(j => {
      return (j.cat === activeCat) &&
        (j.tanggal === selectedDate) &&
        (parseInt(j.shift, 10) === tShift);
    }).map(j => `${(j.noLambung || '').trim().toUpperCase()}_W${j.washingRound || 1}`)
  );

  const candidates = foundJobs.filter(j => {
    const key = `${(j.noLambung || '').trim().toUpperCase()}_W${j.washingRound || 1}`;
    return !existingTargetKeys.has(key);
  });

  if (candidates.length === 0) {
    showToast(`Semua (${foundJobs.length}) unit dari Shift ${sShift} kemarin sudah ada di jadwal hari ini!`, 'info');
    return;
  }

  const newJobs = [];
  candidates.forEach(src => {
    const cleanLambung = (src.noLambung || '').trim().toUpperCase();
    const round = parseInt(src.washingRound, 10) || 1;
    const defaultTime = (tShift === 1)
      ? (round === 1 ? '06:00 s/d 06:30' : '11:30 s/d 12:00')
      : (round === 1 ? '18:00 s/d 18:30' : '23:30 s/d 00:00');

    let opt = src.opt || '-';
    let mp1 = src.mp1 || '-';
    let mp2 = src.mp2 || '-';
    if (typeof getPersonnelForArmada === 'function' && src.armada) {
      const crew = getPersonnelForArmada(src.armada, src.cluster, tShift, selectedDate);
      if (crew?.opt && crew.opt !== '-') opt = crew.opt;
      if (crew?.mp1 && crew.mp1 !== '-') mp1 = crew.mp1;
      if (crew?.mp2 && crew.mp2 !== '-') mp2 = crew.mp2;
    }

    const randSuffix = Math.random().toString(36).substr(2, 4);
    const id = (typeof generateScheduleJobId === 'function') ? generateScheduleJobId({ ...src, targetType: 'WT', cat: activeCat, washingRound: round }, selectedDate, tShift, round) : `WT-SCH-${selectedDate.replace(/-/g, '')}-${cleanLambung}-S${tShift}-W${round}-${randSuffix}`;
    const job = {
      id: id,
      cat: activeCat,
      tanggal: selectedDate,
      tanggalRealisasi: selectedDate,
      shift: tShift,
      cluster: src.cluster || 'Selatan',
      lokasi: src.lokasi || '',
      typeUnit: src.typeUnit || 'Unit',
      noLambung: cleanLambung,
      waktu: defaultTime,
      ltUnit: '-',
      wtUnit: src.wtUnit || src.armada || 'WT101',
      armada: src.armada || src.wtUnit || 'WT101',
      targetType: 'WT',
      opt: opt,
      mp1: mp1,
      mp2: mp2,
      status: 'scheduled',
      isPending: false,
      carryCount: 0,
      jamStart: '',
      jamEnd: '',
      durasi: null,
      fotos: [],
      keterangan: src.keterangan || '',
      washingRound: round,
      adaOperator: 'Ya',
      unitTurun: 'Ya',
      unitSwing: 'Ya',
      pattern: src.pattern || 'AUTO'
    };
    newJobs.push(job);
    state.watertruckState.jobs.push(job);
    if (typeof registerJobToGlobalCache === 'function') {
      registerJobToGlobalCache(job);
    }
  });

  saveDatabaseSync();

  if (state.supabaseClient && newJobs.length > 0) {
    const batchRows = newJobs.map(job => ({
      id: String(job.id),
      job_type: 'sch_wt',
      cat: job.cat,
      tanggal: job.tanggal,
      shift: parseInt(job.shift, 10),
      washing_round: parseInt(job.washingRound, 10) || 1,
      cluster: job.cluster,
      waktu_rencana: job.waktu,
      type_unit: job.typeUnit,
      no_lambung: job.noLambung,
      lokasi: job.lokasi,
      armada_unit: job.armada,
      opt_name: job.opt,
      mp1: job.mp1,
      mp2: job.mp2,
      status: 'scheduled',
      is_pending: false,
      updated_at: new Date().toISOString()
    }));
    batchUpsertJobsToSupabase(batchRows).then(({ error }) => {
      if (error) console.warn('[Supabase Duplicate Yesterday Error]', error);
    });
  }

  if (typeof notifyDataChanged === 'function') notifyDataChanged('jobs_updated');
  renderWtScheduleTable();
  showToast(`Berhasil menyalin ${newJobs.length} unit dari Shift ${sShift} kemarin ke Shift ${tShift} hari ini!`, 'success');
}
window.quickDuplicateWtFromYesterdayShift = quickDuplicateWtFromYesterdayShift;

// Duplikasi Modal Controls
function openDuplicateWtScheduleModal() {
  if (!isAdminOrPlanner()) {
    showToast('Hanya akun Admin yang dapat menduplikasi jadwal.', 'warning');
    return;
  }
  const activeCat = state.watertruckState?.activeCategory || 'coal';
  const catLabel = (activeCat === 'rom') ? 'Washing ROM' : 'Washing Coal';
  const selectedDate = state.watertruckState?.filterDate || getEffectiveTodayString();

  const titleEl = document.getElementById('dup-wt-modal-title');
  const subEl = document.getElementById('dup-wt-modal-subtitle');
  if (titleEl) titleEl.textContent = `Duplikasi Jadwal ${catLabel}`;
  if (subEl) subEl.textContent = `Tanggal: ${formatIndonesianDateWithDay(selectedDate)} • ${catLabel}`;

  const shiftFilterVal = document.getElementById('wt-filter-shift')?.value || state.watertruckState?.filterShift;
  const initialMode = (shiftFilterVal === '2') ? 's1_to_s2' : 'w1_to_w2';
  setDuplicateWtMode(initialMode);

  toggleModal('modal-duplicate-wt-schedule', true);
}
window.openDuplicateWtScheduleModal = openDuplicateWtScheduleModal;

function setDuplicateWtMode(mode = 'w1_to_w2') {
  state._duplicateWtMode = mode;

  const tabW1W2 = document.getElementById('dup-tab-w1-w2');
  const tabS1S2 = document.getElementById('dup-tab-s1-s2');
  const tabYesterday = document.getElementById('dup-tab-yesterday');

  const paramW1W2 = document.getElementById('dup-param-w1-w2');
  const paramS1S2 = document.getElementById('dup-param-s1-s2');
  const paramYesterday = document.getElementById('dup-param-yesterday');
  const btnText = document.getElementById('btn-dup-wt-submit-text');

  const activeClasses = ['bg-white', 'text-cyan-900', 'shadow-2xs'];
  const inactiveClasses = ['text-slate-600', 'hover:text-slate-900'];

  [tabW1W2, tabS1S2, tabYesterday].forEach(t => {
    if (t) {
      t.classList.remove(...activeClasses);
      t.classList.add(...inactiveClasses);
    }
  });

  if (mode === 'w1_to_w2') {
    tabW1W2?.classList.add(...activeClasses);
    tabW1W2?.classList.remove(...inactiveClasses);
    paramW1W2?.classList.remove('hidden');
    paramS1S2?.classList.add('hidden');
    paramYesterday?.classList.add('hidden');
    if (btnText) btnText.textContent = 'Duplikasi ke Washing 2';
  } else if (mode === 's1_to_s2') {
    tabS1S2?.classList.add(...activeClasses);
    tabS1S2?.classList.remove(...inactiveClasses);
    paramW1W2?.classList.add('hidden');
    paramS1S2?.classList.remove('hidden');
    paramYesterday?.classList.add('hidden');
    if (btnText) btnText.textContent = 'Duplikasi ke Shift 2';
  } else {
    tabYesterday?.classList.add(...activeClasses);
    tabYesterday?.classList.remove(...inactiveClasses);
    paramW1W2?.classList.add('hidden');
    paramS1S2?.classList.add('hidden');
    paramYesterday?.classList.remove('hidden');
    if (btnText) btnText.textContent = 'Duplikasi dari Kemarin';
  }

  refreshDuplicateWtPreview();
}
window.setDuplicateWtMode = setDuplicateWtMode;

function refreshDuplicateWtPreview() {
  const mode = state._duplicateWtMode || 'w1_to_w2';
  const activeCat = state.watertruckState?.activeCategory || 'coal';
  const selectedDate = state.watertruckState?.filterDate || getEffectiveTodayString();
  const allWtJobs = state.watertruckState?.jobs || [];

  let sourceJobs = [];
  let targetDesc = '';

  if (mode === 'w1_to_w2') {
    const shiftVal = parseInt(document.getElementById('dup-wt-shift-w1-w2')?.value || '1', 10);
    sourceJobs = allWtJobs.filter(j => {
      return (j.cat === activeCat) &&
        (j.tanggal === selectedDate) &&
        (parseInt(j.shift, 10) === shiftVal) &&
        (!j.washingRound || parseInt(j.washingRound, 10) === 1);
    });
    targetDesc = `Washing Ke-2 (Shift ${shiftVal})`;
  } else if (mode === 's1_to_s2') {
    sourceJobs = allWtJobs.filter(j => {
      return (j.cat === activeCat) &&
        (j.tanggal === selectedDate) &&
        (parseInt(j.shift, 10) === 1);
    });
    targetDesc = `Shift 2 (${selectedDate})`;
  } else {
    const sShift = document.getElementById('dup-wt-source-shift')?.value || '1';
    const yesterdayDateStr = getYesterdayDateStr(selectedDate);
    sourceJobs = allWtJobs.filter(j => {
      const mDate = (j.tanggal === yesterdayDateStr);
      const mShift = (sShift === 'ALL') ? true : (parseInt(j.shift, 10) === parseInt(sShift, 10));
      return (j.cat === activeCat) && mDate && mShift;
    });
    targetDesc = `Shift Hari Ini (${selectedDate})`;
    const descEl = document.getElementById('dup-wt-yesterday-source-date-desc');
    if (descEl) {
      descEl.innerHTML = `Data sumber: <b>${formatIndonesianDateWithDay(yesterdayDateStr)}</b> • Shift ${sShift}.`;
    }
  }

  state._duplicateWtCandidates = sourceJobs;

  const countEl = document.getElementById('dup-wt-preview-count');
  const listEl = document.getElementById('dup-wt-preview-list');
  const selectAllCb = document.getElementById('dup-wt-select-all');

  if (countEl) countEl.textContent = `${sourceJobs.length} Unit Terdeteksi`;
  if (selectAllCb) selectAllCb.checked = true;

  if (!listEl) return;

  if (sourceJobs.length === 0) {
    listEl.innerHTML = `<div class="py-6 text-center text-slate-400 italic text-xs">Tidak ditemukan unit sumber untuk kriteria ini.</div>`;
    return;
  }

  listEl.innerHTML = sourceJobs.map(job => {
    const roundNum = parseInt(job.washingRound, 10) || 1;
    const roundBadge = roundNum === 2 ? 'W2' : 'W1';
    const shiftBadge = `S${job.shift || 1}`;
    return `
      <div class="px-2.5 py-1.5 rounded-xl bg-white border border-slate-200/80 shadow-2xs flex items-center justify-between text-left hover:bg-slate-50 transition">
        <div class="flex items-center space-x-2.5">
          <input type="checkbox" class="dup-unit-check rounded border-slate-300 text-cyan-600 focus:ring-cyan-500 cursor-pointer"
            data-id="${job.id}" checked onchange="updateDuplicateSelectedCount()">
          <div>
            <div class="flex items-center space-x-1.5">
              <span class="font-mono font-black text-slate-900 text-xs leading-tight">${job.noLambung || 'UNIT'}</span>
              <span class="px-1.5 py-0.2 rounded text-[8px] font-extrabold ${job.shift === 2 ? 'bg-indigo-100 text-indigo-700' : 'bg-amber-100 text-amber-800'}">${shiftBadge}</span>
              <span class="px-1.5 py-0.2 rounded text-[8px] font-extrabold ${roundNum === 2 ? 'bg-teal-700 text-white' : 'bg-teal-100 text-teal-800'}">${roundBadge}</span>
            </div>
            <span class="text-[9px] font-bold text-slate-400 block uppercase leading-tight mt-0.5">${job.typeUnit || 'Unit'}</span>
          </div>
        </div>
        <div class="text-right">
          <span class="text-[10px] font-extrabold text-cyan-900 block leading-tight">KGU ${job.cluster || '-'}</span>
          <span class="text-[9px] text-slate-500 font-semibold block uppercase leading-tight">${job.lokasi || '-'} • ${job.armada || job.wtUnit || 'WT'}</span>
        </div>
      </div>
    `;
  }).join('');
}
window.refreshDuplicateWtPreview = refreshDuplicateWtPreview;

function toggleSelectAllDuplicateUnits(checked) {
  const checkboxes = document.querySelectorAll('#dup-wt-preview-list .dup-unit-check');
  checkboxes.forEach(cb => { cb.checked = checked; });
  updateDuplicateSelectedCount();
}
window.toggleSelectAllDuplicateUnits = toggleSelectAllDuplicateUnits;

function updateDuplicateSelectedCount() {
  const checkedCount = document.querySelectorAll('#dup-wt-preview-list .dup-unit-check:checked').length;
  const countEl = document.getElementById('dup-wt-preview-count');
  if (countEl) countEl.textContent = `${checkedCount} Unit Terpilih`;
}
window.updateDuplicateSelectedCount = updateDuplicateSelectedCount;

async function executeDuplicateWtFromModal() {
  const mode = state._duplicateWtMode || 'w1_to_w2';
  const activeCat = state.watertruckState?.activeCategory || 'coal';
  const selectedDate = state.watertruckState?.filterDate || getEffectiveTodayString();
  const skipExisting = document.getElementById('dup-wt-skip-existing')?.checked !== false;

  const checkedBoxes = Array.from(document.querySelectorAll('#dup-wt-preview-list .dup-unit-check:checked'));
  if (checkedBoxes.length === 0) {
    showToast('Pilih minimal satu unit yang ingin diduplikasi.', 'warning');
    return;
  }

  const selectedIds = new Set(checkedBoxes.map(cb => cb.getAttribute('data-id')));
  const sourceList = (state._duplicateWtCandidates || []).filter(j => selectedIds.has(String(j.id)));

  if (sourceList.length === 0) {
    showToast('Tidak ada unit valid untuk diduplikasi.', 'warning');
    return;
  }

  const submitBtn = document.getElementById('btn-dup-wt-submit');
  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.innerHTML = '<span>Memproses Duplikasi...</span>';
  }

  try {
    const allWtJobs = state.watertruckState?.jobs || [];
    const newJobs = [];

    if (mode === 'w1_to_w2') {
      const shift = parseInt(document.getElementById('dup-wt-shift-w1-w2')?.value || '1', 10);
      const defaultTime = (shift === 1) ? '11:30 s/d 12:00' : '23:30 s/d 00:00';

      const existingW2 = new Set(
        allWtJobs.filter(j => {
          const jS = (typeof extractShiftFromJob === 'function') ? extractShiftFromJob(j) : (parseInt(j.shift, 10) || 1);
          const jR = (typeof extractRoundFromJob === 'function') ? extractRoundFromJob(j) : (parseInt(j.washingRound, 10) || 1);
          return j.cat === activeCat && j.tanggal === selectedDate && jS === shift && jR === 2;
        }).map(j => (j.noLambung || '').trim().toUpperCase())
      );

      sourceList.forEach(src => {
        const cleanLambung = (src.noLambung || '').trim().toUpperCase();
        if (skipExisting && existingW2.has(cleanLambung)) return;

        const randSuffix = Math.random().toString(36).substr(2, 4);
        const id = (typeof generateScheduleJobId === 'function') ? generateScheduleJobId({ ...src, targetType: 'WT', cat: activeCat, washingRound: 2 }, selectedDate, shift, 2) : `WT-SCH-${selectedDate.replace(/-/g, '')}-${cleanLambung}-S${shift}-W2-${randSuffix}`;
        const job = {
          id: id,
          cat: activeCat,
          tanggal: selectedDate,
          tanggalRealisasi: selectedDate,
          shift: shift,
          cluster: src.cluster || 'Selatan',
          lokasi: src.lokasi || '',
          typeUnit: src.typeUnit || 'Unit',
          noLambung: cleanLambung,
          waktu: defaultTime,
          ltUnit: '-',
          wtUnit: src.wtUnit || src.armada || 'WT101',
          armada: src.armada || src.wtUnit || 'WT101',
          targetType: 'WT',
          opt: src.opt || '-',
          mp1: src.mp1 || '-',
          mp2: src.mp2 || '-',
          status: 'scheduled',
          isPending: false,
          carryCount: 0,
          jamStart: '',
          jamEnd: '',
          durasi: null,
          fotos: [],
          keterangan: '',
          washingRound: 2,
          adaOperator: 'Ya',
          unitTurun: 'Ya',
          unitSwing: 'Ya',
          pattern: src.pattern || 'AUTO'
        };
        newJobs.push(job);
        state.watertruckState.jobs.push(job);
        if (typeof registerJobToGlobalCache === 'function') {
          registerJobToGlobalCache(job);
        }
      });
    } else if (mode === 's1_to_s2') {
      const existingS2 = new Set(
        allWtJobs.filter(j => {
          const jS = (typeof extractShiftFromJob === 'function') ? extractShiftFromJob(j) : (parseInt(j.shift, 10) || 1);
          return j.cat === activeCat && j.tanggal === selectedDate && jS === 2;
        }).map(j => {
          const jR = (typeof extractRoundFromJob === 'function') ? extractRoundFromJob(j) : (parseInt(j.washingRound, 10) || 1);
          return `${(j.noLambung || '').trim().toUpperCase()}_W${jR}`;
        })
      );

      sourceList.forEach(src => {
        const cleanLambung = (src.noLambung || '').trim().toUpperCase();
        const round = (typeof extractRoundFromJob === 'function') ? extractRoundFromJob(src) : (parseInt(src.washingRound, 10) || 1);
        const key = `${cleanLambung}_W${round}`;
        if (skipExisting && existingS2.has(key)) return;

        const defaultTime = (round === 1) ? '18:00 s/d 18:30' : '23:30 s/d 00:00';
        let opt = src.opt || '-';
        let mp1 = src.mp1 || '-';
        let mp2 = src.mp2 || '-';
        if (typeof getPersonnelForArmada === 'function' && src.armada) {
          const crew = getPersonnelForArmada(src.armada, src.cluster, 2, selectedDate);
          if (crew?.opt && crew.opt !== '-') opt = crew.opt;
          if (crew?.mp1 && crew.mp1 !== '-') mp1 = crew.mp1;
          if (crew?.mp2 && crew.mp2 !== '-') mp2 = crew.mp2;
        }

        const randSuffix = Math.random().toString(36).substr(2, 4);
        const id = (typeof generateScheduleJobId === 'function') ? generateScheduleJobId({ ...src, targetType: 'WT', cat: activeCat, washingRound: round }, selectedDate, 2, round) : `WT-SCH-${selectedDate.replace(/-/g, '')}-${cleanLambung}-S2-W${round}-${randSuffix}`;
        const job = {
          id: id,
          cat: activeCat,
          tanggal: selectedDate,
          tanggalRealisasi: selectedDate,
          shift: 2,
          cluster: src.cluster || 'Selatan',
          lokasi: src.lokasi || '',
          typeUnit: src.typeUnit || 'Unit',
          noLambung: cleanLambung,
          waktu: defaultTime,
          ltUnit: '-',
          wtUnit: src.wtUnit || src.armada || 'WT101',
          armada: src.armada || src.wtUnit || 'WT101',
          targetType: 'WT',
          opt: opt,
          mp1: mp1,
          mp2: mp2,
          status: 'scheduled',
          isPending: false,
          carryCount: 0,
          jamStart: '',
          jamEnd: '',
          durasi: null,
          fotos: [],
          keterangan: '',
          washingRound: round,
          adaOperator: 'Ya',
          unitTurun: 'Ya',
          unitSwing: 'Ya',
          pattern: src.pattern || 'AUTO'
        };
        newJobs.push(job);
        state.watertruckState.jobs.push(job);
        if (typeof registerJobToGlobalCache === 'function') {
          registerJobToGlobalCache(job);
        }
      });
    } else {
      // Mode Yesterday
      const targetShiftChoice = document.getElementById('dup-wt-target-shift')?.value || '1';

      sourceList.forEach(src => {
        const cleanLambung = (src.noLambung || '').trim().toUpperCase();
        const round = parseInt(src.washingRound, 10) || 1;
        const targetShift = (targetShiftChoice === 'SAME') ? (parseInt(src.shift, 10) || 1) : parseInt(targetShiftChoice, 10);
        const key = `${cleanLambung}_S${targetShift}_W${round}`;

        const existingTarget = new Set(
          allWtJobs.filter(j => j.cat === activeCat && j.tanggal === selectedDate && parseInt(j.shift, 10) === targetShift)
            .map(j => `${(j.noLambung || '').trim().toUpperCase()}_S${j.shift}_W${j.washingRound || 1}`)
        );
        if (skipExisting && existingTarget.has(key)) return;

        const defaultTime = (targetShift === 1)
          ? (round === 1 ? '06:00 s/d 06:30' : '11:30 s/d 12:00')
          : (round === 1 ? '18:00 s/d 18:30' : '23:30 s/d 00:00');

        let opt = src.opt || '-';
        let mp1 = src.mp1 || '-';
        let mp2 = src.mp2 || '-';
        if (typeof getPersonnelForArmada === 'function' && src.armada) {
          const crew = getPersonnelForArmada(src.armada, src.cluster, targetShift, selectedDate);
          if (crew?.opt && crew.opt !== '-') opt = crew.opt;
          if (crew?.mp1 && crew.mp1 !== '-') mp1 = crew.mp1;
          if (crew?.mp2 && crew.mp2 !== '-') mp2 = crew.mp2;
        }

        const randSuffix = Math.random().toString(36).substr(2, 4);
        const id = (typeof generateScheduleJobId === 'function') ? generateScheduleJobId({ ...src, targetType: 'WT', cat: activeCat, washingRound: round }, selectedDate, targetShift, round) : `WT-SCH-${selectedDate.replace(/-/g, '')}-${cleanLambung}-S${targetShift}-W${round}-${randSuffix}`;
        const job = {
          id: id,
          cat: activeCat,
          tanggal: selectedDate,
          tanggalRealisasi: selectedDate,
          shift: targetShift,
          cluster: src.cluster || 'Selatan',
          lokasi: src.lokasi || '',
          typeUnit: src.typeUnit || 'Unit',
          noLambung: cleanLambung,
          waktu: defaultTime,
          ltUnit: '-',
          wtUnit: src.wtUnit || src.armada || 'WT101',
          armada: src.armada || src.wtUnit || 'WT101',
          targetType: 'WT',
          opt: opt,
          mp1: mp1,
          mp2: mp2,
          status: 'scheduled',
          isPending: false,
          carryCount: 0,
          jamStart: '',
          jamEnd: '',
          durasi: null,
          fotos: [],
          keterangan: '',
          washingRound: round,
          adaOperator: 'Ya',
          unitTurun: 'Ya',
          unitSwing: 'Ya',
          pattern: src.pattern || 'AUTO'
        };
        newJobs.push(job);
        state.watertruckState.jobs.push(job);
        if (typeof registerJobToGlobalCache === 'function') {
          registerJobToGlobalCache(job);
        }
      });
    }

    if (newJobs.length === 0) {
      showToast('Semua unit yang dipilih sudah terdaftar di jadwal tujuan (tidak ada unit baru yang ditambahkan).', 'info');
      toggleModal('modal-duplicate-wt-schedule', false);
      return;
    }

    saveDatabaseSync();

    if (state.supabaseClient && newJobs.length > 0) {
      const batchRows = newJobs.map(job => ({
        id: String(job.id),
        job_type: 'sch_wt',
        cat: job.cat,
        tanggal: job.tanggal,
        shift: parseInt(job.shift, 10),
        washing_round: parseInt(job.washingRound, 10) || 1,
        cluster: job.cluster,
        waktu_rencana: job.waktu,
        type_unit: job.typeUnit,
        no_lambung: job.noLambung,
        lokasi: job.lokasi,
        armada_unit: job.armada,
        opt_name: job.opt,
        mp1: job.mp1,
        mp2: job.mp2,
        status: 'scheduled',
        is_pending: false,
        updated_at: new Date().toISOString()
      }));
      batchUpsertJobsToSupabase(batchRows).then(({ error }) => {
        if (error) console.warn('[Supabase Modal Duplicate Error]', error);
      });
    }

    if (typeof notifyDataChanged === 'function') notifyDataChanged('jobs_updated');
    toggleModal('modal-duplicate-wt-schedule', false);
    renderWtScheduleTable();
    showToast(`Berhasil menduplikasi ${newJobs.length} unit ke jadwal target!`, 'success');
  } catch (err) {
    console.error('[Duplicate WT Schedule Error]', err);
    showToast('Gagal menduplikasi jadwal: ' + err.message, 'error');
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.innerHTML = `
        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7v8a2 2 0 002 2h6M8 7V5a2 2 0 012-2h4.586a1 1 0 01.707.293l4.414 4.414a1 1 0 01.293.707V15a2 2 0 01-2 2h-2M8 7H6a2 2 0 00-2 2v10a2 2 0 002 2h8a2 2 0 002-2v-2"></path>
        </svg>
        <span id="btn-dup-wt-submit-text">Terapkan Duplikasi</span>
      `;
    }
  }
}
window.executeDuplicateWtFromModal = executeDuplicateWtFromModal;

function renderSchedSortIcon(col, type) {
  const isWt = (type === 'WT');
  const sortConfig = isWt ? state.wtSchedSort : state.ltSchedSort;
  const current = sortConfig?.column;
  const dir = sortConfig?.direction;
  const activeColor = isWt ? 'text-cyan-600' : 'text-emerald-600';
  if (current !== col) {
    return '<svg class="inline-block ml-1 w-2.5 h-2.5 text-slate-300 group-hover:text-slate-500 transition select-none shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M7 16V4m0 0L3 8m4-4l4 4m6 0v12m0 0l4-4m-4 4l-4-4"/></svg>';
  }
  if (dir === 'asc') {
    return `<svg class="inline-block ml-1 w-2.5 h-2.5 ${activeColor} transition select-none shrink-0" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M5 15l7-7 7 7"/></svg>`;
  }
  return `<svg class="inline-block ml-1 w-2.5 h-2.5 ${activeColor} transition select-none shrink-0" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7"/></svg>`;
}
window.renderSchedSortIcon = renderSchedSortIcon;

/**
 * Helper ranking model unit khusus Air Cleaner:
 * - Small Track: PC small 200/210, PC 300, PC 500, D85, D15, baru GD
 * - Big Digger: PC 3000 / PC 3400 baru PC 2000, dst.
 */
function getAirCleanerUnitModelRank(job) {
  if (!job) return 999;
  const lambung = String(job.noLambung || job.unit || job.no_lambung || '').trim().toUpperCase();
  const cleanNo = lambung.replace(/[\s\-_]/g, '');
  const mUnit = (typeof findMasterUnitRecord === 'function') ? findMasterUnitRecord(lambung) : null;
  const masterType = String(mUnit?.type || mUnit?.type_model || '').toUpperCase();
  const jobType = String(job.typeUnit || job.type || job.type_unit || '').toUpperCase();
  const resolvedType = (typeof getUnitTypeFromMaster === 'function') ? getUnitTypeFromMaster(lambung, jobType).toUpperCase() : '';
  const fullType = `${lambung} ${resolvedType} ${jobType} ${masterType}`.toUpperCase();

  const isBig = (typeof isBigDiggerUnit === 'function') ? isBigDiggerUnit(job) : false;

  if (isBig) {
    // Big Digger: PC3000 / PC3400 baru PC2000, dst.
    if (/PC\s*3400|PC\s*3000|PC3400|PC3000|EX\s*3600|EX3600/i.test(fullType) || /^E34/i.test(cleanNo)) return 110;
    if (/PC\s*2000|PC2000|EX\s*2600|EX2600|EX\s*2000|EX2000/i.test(fullType) || /^E20/i.test(cleanNo) || /^E520/i.test(cleanNo)) return 120;
    if (/PC\s*1250|PC1250|EX\s*1200|EX1200/i.test(fullType) || /^E12/i.test(cleanNo) || /^E512/i.test(cleanNo)) return 130;
    if (/PC\s*850|PC850|PC\s*800|PC800|CAT\s*395|CAT395/i.test(fullType) || /^E85/i.test(cleanNo) || /^E39/i.test(cleanNo)) return 140;
    return 190;
  }

  // Small Track: PC small 200, 300, 500, d85, d15, baru GD
  // 1. PC 200 / PC 210
  if (/PC\s*210|PC210|PC\s*200(?!\d)|PC200(?!\d)/i.test(fullType) || /^E21/i.test(cleanNo) || /^E25/i.test(cleanNo) || /^E28/i.test(cleanNo) || /^EX21/i.test(cleanNo) || /^EX001/i.test(cleanNo)) {
    return 10;
  }
  // 2. PC 300
  if (/PC\s*300(?!\d)|PC300(?!\d)/i.test(fullType) || /^E3\d{2}/i.test(cleanNo) || /^EX3/i.test(cleanNo) || /^EX002/i.test(cleanNo)) {
    return 20;
  }
  // 3. PC 500
  if (/PC\s*500|PC500/i.test(fullType) || /^E5/i.test(cleanNo)) {
    return 30;
  }
  // 4. D85
  if (/D\s*85|D85|DZ85/i.test(fullType) || /^D85/i.test(cleanNo) || /^DZ85/i.test(cleanNo) || /^D8/i.test(cleanNo)) {
    return 40;
  }
  // 5. D15 / D155 (and D245)
  if (/D\s*155|D155|D\s*15(?!\d)|D15(?!\d)|D\s*245|D245/i.test(fullType) || /^D15/i.test(cleanNo) || /^DZ15/i.test(cleanNo) || /^D1/i.test(cleanNo) || /^D24/i.test(cleanNo)) {
    return 50;
  }
  // 6. GD (Motor Grader)
  if (/GD|GRADER|GD\s*705|GD705|GD\s*755|GD755|GD\s*825|GD825/i.test(fullType) || /^GD/i.test(cleanNo) || /^G\d/i.test(cleanNo)) {
    return 60;
  }

  return 90;
}
window.getAirCleanerUnitModelRank = getAirCleanerUnitModelRank;

function sortAirCleanerJobsList(jobsList) {
  if (!jobsList || !jobsList.length) return jobsList;
  jobsList.sort((a, b) => {
    const rankA = getAirCleanerUnitModelRank(a);
    const rankB = getAirCleanerUnitModelRank(b);
    if (rankA !== rankB) return rankA - rankB;

    // Jika model sama, urutkan nomor lambung secara alami (numerik)
    const noA = String(a.noLambung || a.unit || '').trim().toUpperCase();
    const noB = String(b.noLambung || b.unit || '').trim().toUpperCase();
    return noA.localeCompare(noB, undefined, { numeric: true });
  });
  return jobsList;
}
window.sortAirCleanerJobsList = sortAirCleanerJobsList;

function sortSchedJobsList(jobsList, sortConfig) {
  if (!jobsList || !jobsList.length) return jobsList;

  if (!sortConfig || !sortConfig.column) {
    // Default: Pending selalu di posisi atas, disusul waktu rencana / ranking model
    jobsList.sort((a, b) => {
      const aPending = (a.status === 'pending' || a.isPending) ? 1 : 0;
      const bPending = (b.status === 'pending' || b.isPending) ? 1 : 0;
      if (bPending !== aPending) return bPending - aPending;

      const catA = String(a.cat || '').toLowerCase().trim();
      const catB = String(b.cat || '').toLowerCase().trim();
      const isModelRankedCat = ['aircleaner', 'air_cleaner', 'small', 'digger'].includes(catA) ||
        ['aircleaner', 'air_cleaner', 'small', 'digger'].includes(catB);
      if (isModelRankedCat && typeof getAirCleanerUnitModelRank === 'function') {
        const rankA = getAirCleanerUnitModelRank(a);
        const rankB = getAirCleanerUnitModelRank(b);
        if (rankA !== rankB) return rankA - rankB;
        const noA = String(a.noLambung || a.unit || '').trim().toUpperCase();
        const noB = String(b.noLambung || b.unit || '').trim().toUpperCase();
        return noA.localeCompare(noB, undefined, { numeric: true });
      }

      return (a.waktu || '').localeCompare(b.waktu || '');
    });
    return jobsList;
  }

  const col = sortConfig.column;
  const dir = sortConfig.direction === 'desc' ? -1 : 1;

  jobsList.sort((a, b) => {
    let diff = 0;
    switch (col) {
      case 'waktu': {
        const valA = (a.waktu || '').trim();
        const valB = (b.waktu || '').trim();
        diff = valA.localeCompare(valB);
        break;
      }
      case 'unit': {
        const valA = String(a.noLambung || '').toUpperCase().trim();
        const valB = String(b.noLambung || '').toUpperCase().trim();
        diff = valA.localeCompare(valB, undefined, { numeric: true });
        if (diff === 0) {
          const typeA = (typeof getUnitTypeFromMaster === 'function') ? getUnitTypeFromMaster(a.noLambung, a.typeUnit || 'Unit') : (a.typeUnit || 'Unit');
          const typeB = (typeof getUnitTypeFromMaster === 'function') ? getUnitTypeFromMaster(b.noLambung, b.typeUnit || 'Unit') : (b.typeUnit || 'Unit');
          diff = typeA.localeCompare(typeB);
        }
        break;
      }
      case 'lokasi': {
        const locA = `${a.cluster || ''} ${a.lokasi || ''}`.trim().toLowerCase();
        const locB = `${b.cluster || ''} ${b.lokasi || ''}`.trim().toLowerCase();
        diff = locA.localeCompare(locB);
        break;
      }
      case 'armada': {
        const armA = String(a.armada || a.ltUnit || a.wtUnit || a.armada_unit || '').toUpperCase().trim();
        const armB = String(b.armada || b.ltUnit || b.wtUnit || b.armada_unit || '').toUpperCase().trim();
        diff = armA.localeCompare(armB, undefined, { numeric: true });
        break;
      }
      case 'personil': {
        const persA = `${a.opt || ''} ${a.mp1 || ''} ${a.mp2 || ''}`.trim().toLowerCase();
        const persB = `${b.opt || ''} ${b.mp1 || ''} ${b.mp2 || ''}`.trim().toLowerCase();
        diff = persA.localeCompare(persB);
        break;
      }
      case 'status': {
        const stA = String(a.status || (a.isPending ? 'pending' : 'scheduled')).toLowerCase().trim();
        const stB = String(b.status || (b.isPending ? 'pending' : 'scheduled')).toLowerCase().trim();
        diff = stA.localeCompare(stB);
        break;
      }
      case 'cleaning': {
        const countA = (typeof getAirCleanerUnitStatusInfo === 'function') ? (getAirCleanerUnitStatusInfo(a.noLambung)?.cleansCount || 0) : 0;
        const countB = (typeof getAirCleanerUnitStatusInfo === 'function') ? (getAirCleanerUnitStatusInfo(b.noLambung)?.cleansCount || 0) : 0;
        diff = countA - countB;
        break;
      }
      default:
        diff = 0;
    }

    if (diff !== 0) {
      return dir * diff;
    }

    // Secondary fallback jika sama: Waktu
    return (a.waktu || '').localeCompare(b.waktu || '');
  });

  return jobsList;
}
window.sortSchedJobsList = sortSchedJobsList;

function sortLtSchedBy(col) {
  const defaultDescCols = ['status'];
  const initialDirection = defaultDescCols.includes(col) ? 'desc' : 'asc';
  const oppositeDirection = (initialDirection === 'asc' ? 'desc' : 'asc');

  if (!state.ltSchedSort || state.ltSchedSort.column !== col) {
    // Klik 1: Urutkan arah pertama
    state.ltSchedSort = { column: col, direction: initialDirection, step: 1 };
  } else if (state.ltSchedSort.step === 1) {
    // Klik 2: Urutkan arah sebaliknya
    state.ltSchedSort.direction = oppositeDirection;
    state.ltSchedSort.step = 2;
  } else {
    // Klik 3: Reset sortir kembali ke awal (urutan default)
    state.ltSchedSort = null;
  }
  if (typeof renderLtScheduleTable === 'function') {
    renderLtScheduleTable();
  }
}
window.sortLtSchedBy = sortLtSchedBy;

function sortWtSchedBy(col) {
  const defaultDescCols = ['status'];
  const initialDirection = defaultDescCols.includes(col) ? 'desc' : 'asc';
  const oppositeDirection = (initialDirection === 'asc' ? 'desc' : 'asc');

  if (!state.wtSchedSort || state.wtSchedSort.column !== col) {
    // Klik 1: Urutkan arah pertama
    state.wtSchedSort = { column: col, direction: initialDirection, step: 1 };
  } else if (state.wtSchedSort.step === 1) {
    // Klik 2: Urutkan arah sebaliknya
    state.wtSchedSort.direction = oppositeDirection;
    state.wtSchedSort.step = 2;
  } else {
    // Klik 3: Reset sortir kembali ke awal (urutan default)
    state.wtSchedSort = null;
  }
  if (typeof renderWtScheduleTable === 'function') {
    renderWtScheduleTable();
  }
}
window.sortWtSchedBy = sortWtSchedBy;

// Helper deteksi apakah suatu unit berbarengan dengan jadwal Greasing (Big Digger atau Small Track)
function isUnitConcurrentWithGreasing(unitNo, targetDate) {
  if (!unitNo) return false;
  const targetLambung = String(unitNo).trim().toUpperCase();
  const targetD = targetDate || (typeof getEffectiveTodayString === 'function' ? getEffectiveTodayString() : new Date().toISOString().split('T')[0]);

  // 1. Cek di antrean Lubetruck aktif (Greasing Small Track atau Big Digger yang aktif / scheduled / pending)
  const matchLtGrs = (state.lubetruckState?.jobs || []).some(j => {
    if (!j) return false;
    const isGrs = (j.cat === 'digger' || j.cat === 'small' || j.cat === 'greasing');
    const jDate = j.tanggal || targetD;
    const jLambung = String(j.noLambung || j.unit || '').trim().toUpperCase();
    const s = String(j.status || '').toLowerCase().trim();
    const isActive = (s === 'scheduled' || s === 'pending' || !s) && !['non_ach', 'non-ach', 'cancel', 'cancelled'].includes(s);
    return isGrs && jDate === targetD && jLambung === targetLambung && isActive;
  });
  if (matchLtGrs) return true;

  // 2. Cek di antrean Unscheduled / Order Request Greasing aktif
  const matchUnschGrs = (state.unscheduledLtJobs || []).some(j => {
    if (!j) return false;
    const jLambung = String(j.noLambung || j.unit || '').trim().toUpperCase();
    const jDate = j.tanggal || targetD;
    const reqStr = String(j.requestedJob || '').toLowerCase();
    const descStr = String(j.deskripsi || j.keterangan || '').toLowerCase();
    const isGrs = (j.cat === 'digger' || j.cat === 'small' || reqStr.includes('greasing') || descStr.includes('greasing'));
    const s = String(j.status || '').toLowerCase().trim();
    const isActive = !['non_ach', 'non-ach', 'cancel', 'cancelled'].includes(s);
    return isGrs && jDate === targetD && jLambung === targetLambung && isActive;
  });
  if (matchUnschGrs) return true;

  // 3. Cek di antrean Order Request umum jika ada order greasing untuk unit ini hari ini
  const matchOrderGrs = (state.orders || []).some(o => {
    if (!o) return false;
    const oDate = o.tanggal || targetD;
    const oLambung = String(o.noLambung || o.no_lambung || '').trim().toUpperCase();
    const oSvc = String(o.serviceType || o.service_type || o.job_type || '').toLowerCase();
    const isGrs = (oSvc.includes('greas') || oSvc.includes('small') || oSvc.includes('digger'));
    const s = String(o.status || '').toLowerCase().trim();
    const isActive = !['non_ach', 'non-ach', 'cancel', 'cancelled'].includes(s);
    return isGrs && oDate === targetD && oLambung === targetLambung && isActive;
  });
  if (matchOrderGrs) return true;

  // 4. Cek di Riwayat Pekerjaan Selesai (HANYA JIKA pekerjaan greasing hari ini benar-benar SUDAH SELESAI / ACHIEVED)
  // Status NON_ACH atau CANCEL DILARANG memicu badge + GRS!
  const matchHistGrs = (state.jobHistory || []).some(h => {
    if (!h) return false;
    const isGrs = (h.cat === 'digger' || h.cat === 'small' || String(h.job_type || '').includes('digger') || String(h.job_type || '').includes('small') || String(h.job_type || '').includes('greas'));
    const hDate = String(h.tanggal_rencana || h.tanggal_eksekusi || h.tanggal || '').split('T')[0];
    const hLambung = String(h.no_lambung || h.noLambung || '').trim().toUpperCase();
    const hStatus = String(h.status_final || h.status || '').toUpperCase().trim();
    const isRealDone = ['ACHIEVED', 'ACH', 'DONE', 'SERVICE'].includes(hStatus) || Boolean(h.is_achieved);
    return isGrs && hDate === targetD && hLambung === targetLambung && isRealDone;
  });
  if (matchHistGrs) return true;

  return false;
}
window.isUnitConcurrentWithGreasing = isUnitConcurrentWithGreasing;

// ==============================================================================
// KETERANGAN PENDINGAN SCHEDULE TANGGAL SEBELUMNYA (BIG DIGGER, AIR CLEANER, TOP UP OIL, WASHING NON-COAL)
// ==============================================================================
function jumpToSchedulePendingDate(dateStr, sourceType) {
  if (!dateStr) return;
  const isWt = (sourceType === 'WT');
  const dateInputId = isWt ? 'wt-filter-date' : 'lt-filter-date';
  const clusterSelectId = isWt ? 'wt-filter-cluster' : 'lt-filter-cluster';
  const dateInput = document.getElementById(dateInputId);
  const clusterSelect = document.getElementById(clusterSelectId);
  if (dateInput) {
    dateInput.value = dateStr;
  }
  if (clusterSelect) {
    clusterSelect.value = 'ALL';
  }
  if (isWt) {
    state.watertruckState.filterDate = dateStr;
    state.watertruckState.hasManualDateFilter = true;
    state.watertruckState.filterCluster = 'ALL';
    state.watertruckState.hasManualClusterFilter = false;
    if (typeof ensureJobsForDate === 'function') {
      ensureJobsForDate(dateStr);
    }
    if (typeof renderWtScheduleTable === 'function') {
      renderWtScheduleTable();
    }
  } else {
    state.lubetruckState.filterDate = dateStr;
    state.lubetruckState.hasManualDateFilter = true;
    state.lubetruckState.filterCluster = 'ALL';
    state.lubetruckState.hasManualClusterFilter = false;
    if (typeof ensureJobsForDate === 'function') {
      ensureJobsForDate(dateStr);
    }
    if (typeof renderLtScheduleTable === 'function') {
      renderLtScheduleTable();
    }
  }
}
window.jumpToSchedulePendingDate = jumpToSchedulePendingDate;

function renderPendingScheduleBanner(sourceType, activeCat, clusterFilter, selectedDate) {
  const containerId = (sourceType === 'WT') ? 'wt-pending-banner-container' : 'lt-pending-banner-container';
  const container = document.getElementById(containerId);
  if (!container) return;

  const hidePendingBanner = () => {
    container.classList.add('hidden');
    container.innerHTML = '';
  };

  const todayStr = (typeof getEffectiveTodayString === 'function')
    ? getEffectiveTodayString()
    : new Date().toISOString().split('T')[0];

  // ATURAN PENGGUNA MUTLAK:
  // Keterangan pendingan HANYA akan muncul di hari dan tgl hari ini (today).
  // Jika user sedang melihat tanggal selain hari ini (masa lalu < today atau masa depan > today),
  // banner pendingan WAJIB disembunyikan agar tidak membingungkan pengguna!
  if (!selectedDate || selectedDate !== todayStr) {
    hidePendingBanner();
    return;
  }

  const isAdmin = isAdminOrPlanner();
  const isMp = !isAdmin;
  const isWt = (sourceType === 'WT');
  const cleanCat = String(activeCat || '').toLowerCase().trim();

  // GUARD KATEGORI KHUSUS MULTI-HARI:
  // Banner pendingan lintas tanggal HANYA berlaku untuk:
  // - WT: non_coal (Washing Non-Coal) -> kategori harian seperti coal & rom DILARANG memunculkan banner!
  // - LT: digger (Big Digger), aircleaner (Air Cleaner), topup (Top Up Oil) -> small (Small Track) DILARANG!
  const allowedWtCats = ['non_coal', 'noncoal'];
  const allowedLtCats = ['digger', 'big_digger', 'aircleaner', 'air_cleaner', 'cac', 'topup', 'top_up', 'topup_oil'];
  if (isWt ? !allowedWtCats.includes(cleanCat) : !allowedLtCats.includes(cleanCat)) {
    hidePendingBanner();
    return;
  }

  // GUARD ANTI-GLITCH SELAMA INITIAL SYNC / FETCH CLOUD:
  // Tahan tampilan banner sampai data aktif & rekonsiliasi history awal selesai ditarik dari Supabase,
  // sehingga cache lokal usang tidak memicu banner muncul sesaat lalu hilang sendiri.
  if (state.supabaseClient && (
    window._initialBootJobsPending ||
    window.globalDataCache?.isFetchingActiveJobs ||
    !state._initialJobsReconciled
  )) {
    hidePendingBanner();
    return;
  }

  function resolveBannerJobCat(jobObj) {
    const jIdUpper = String(jobObj?.id || jobObj?.job_id || jobObj?.noId || jobObj?.no_id || '').toUpperCase();
    let effectiveCat = String(jobObj?.cat || '').toLowerCase().trim();
    if (isWt) {
      if (jIdUpper.startsWith('WT-WNC') || jIdUpper.includes('-WNC-')) {
        effectiveCat = 'non_coal';
      } else if (jIdUpper.startsWith('WT-WSC') || jIdUpper.includes('-WSC-')) {
        const clUpper = String(jobObj?.cluster || '').toUpperCase().trim();
        const isRomCluster = (clUpper === 'ROM' || clUpper === 'ROM AREA' || (typeof getParentCluster === 'function' && getParentCluster(jobObj?.cluster) === 'ROM'));
        effectiveCat = (effectiveCat === 'rom' || isRomCluster) ? 'rom' : 'coal';
      } else if (effectiveCat === 'noncoal') {
        effectiveCat = 'non_coal';
      }
      return effectiveCat;
    }
    if (effectiveCat === 'air_cleaner' || effectiveCat === 'cac' || effectiveCat === 'air cleaner') effectiveCat = 'aircleaner';
    else if (effectiveCat === 'topup_oil' || effectiveCat === 'top_up' || effectiveCat === 'top up oil' || effectiveCat === 'tuo') effectiveCat = 'topup';
    else if (effectiveCat === 'big_digger') effectiveCat = 'digger';

    if (jIdUpper.startsWith('LT-CAC') || jIdUpper.includes('-CAC-')) {
      effectiveCat = 'aircleaner';
    } else if (jIdUpper.startsWith('LT-TUO') || jIdUpper.includes('-TUO-')) {
      effectiveCat = 'topup';
    } else if (jIdUpper.startsWith('LT-GRS') || jIdUpper.includes('-GRS-')) {
      effectiveCat = (effectiveCat === 'digger') ? 'digger' : 'small';
    }
    return effectiveCat;
  }

  function isCatMatched(jobObj) {
    const effCat = resolveBannerJobCat(jobObj);
    if (isWt) {
      return effCat === 'non_coal';
    }
    if (cleanCat === 'digger' || cleanCat === 'big_digger') return effCat === 'digger';
    if (cleanCat === 'aircleaner' || cleanCat === 'air_cleaner' || cleanCat === 'cac') return effCat === 'aircleaner';
    if (cleanCat === 'topup' || cleanCat === 'top_up' || cleanCat === 'topup_oil') return effCat === 'topup';
    return false;
  }

  // Tentukan target kluster
  let targetCluster = clusterFilter || 'ALL';
  let myUnit = '';
  if (isMp) {
    const myUnitInfo = (typeof getCurrentUserAssignedUnitAndCluster === 'function')
      ? getCurrentUserAssignedUnitAndCluster(isWt)
      : { unit: '-', cluster: (isWt ? 'Tengah' : 'Selatan') };
    myUnit = (myUnitInfo.unit || '').trim().toUpperCase();
    if ((!targetCluster || targetCluster === 'ALL') && myUnitInfo.cluster) {
      targetCluster = myUnitInfo.cluster;
    }
  }

  // Ambil daftar pekerjaan schedule bersih HANYA dari state tabel aktif (hindari globalDataCache.jobs mentah yg berisi UNS-/-REQ-/orderRequests)
  const rawJobList = isWt ? (state.watertruckState?.jobs || []) : (state.lubetruckState?.jobs || []);

  const seenJobIds = new Set();
  const allJobs = [];
  rawJobList.forEach(j => {
    if (!j || !j.id) return;
    const jId = String(j.id);
    const upperId = jId.toUpperCase();
    // Tolak eksplisit job unscheduled / job request
    if (
      upperId.startsWith('UNS') ||
      upperId.includes('-REQ-') ||
      j.cat === 'unscheduled' ||
      j.job_type === 'unsch_wt' ||
      j.job_type === 'unsch_lt' ||
      j.serviceType === 'Job Request'
    ) {
      return;
    }
    if (!seenJobIds.has(jId)) {
      seenJobIds.add(jId);
      allJobs.push(j);
    }
  });

  // Selaraskan batas tanggal mundur ke Hot-Window 7 hari agar 100% terverifikasi terhadap state.jobHistory
  const minDateLimit = (typeof addDaysToDateStr === 'function')
    ? addDaysToDateStr(todayStr, -7)
    : '';

  const pendingDatesSet = new Set();

  allJobs.forEach(j => {
    if (!j) return;
    if (!isCatMatched(j)) return;

    const jDate = j.tanggal || '';
    // Pendingan HANYA pekerjaan dengan tanggal SEBELUM hari ini (jDate < todayStr)
    // dan tidak lebih lama dari batas hot-window 7 hari
    if (!jDate || jDate >= todayStr) return;
    if (minDateLimit && jDate < minDateLimit) return;

    // Cek kecocokan kluster jika ada filter kluster spesifik (untuk Manpower / Operator)
    if (targetCluster && targetCluster !== 'ALL') {
      const matchCluster = (typeof isClusterMatchFilter === 'function')
        ? isClusterMatchFilter(j.cluster, targetCluster)
        : String(j.cluster || '').toLowerCase().includes(String(targetCluster).toLowerCase());
      const matchMyUnit = isMp && myUnit && myUnit !== '-' && (
        (j.ltUnit && j.ltUnit.trim().toUpperCase() === myUnit) ||
        (j.armada && j.armada.trim().toUpperCase() === myUnit) ||
        (j.unitWt && j.unitWt.trim().toUpperCase() === myUnit)
      );
      if (!matchCluster && !matchMyUnit) return;
    }

    // Cek status apakah sudah di-action (selaras 100% dengan isQueueActive di tabel schedule)
    const s = String(j.status || '').toLowerCase().trim();
    const inHistory = (typeof isJobAlreadyClosedInHistory === 'function')
      ? isJobAlreadyClosedInHistory(j, state.jobHistory, { includeNonAch: true })
      : false;

    const isActioned = ['ach', 'achieved', 'done', 'service', 'bd', 'breakdown', 'parkir', 'non_ach', 'non-ach', 'cancel', 'cancelled'].includes(s)
      || (j.status_final !== undefined && j.status_final !== null && String(j.status_final).trim() !== '')
      || inHistory;

    const isPending = ((s === 'scheduled') || (s === 'pending') || Boolean(j.isPending)) && !isActioned;
    if (isPending) {
      pendingDatesSet.add(jDate);
    }
  });

  const pendingDates = Array.from(pendingDatesSet).sort();
  if (pendingDates.length === 0) {
    hidePendingBanner();
    return;
  }

  // Format badges tombol tanggal berkotak warna kuning
  const monthNamesIndo = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const pToday = todayStr.split('-');

  const badgesList = pendingDates.map(dStr => {
    const pD = dStr.split('-');
    let displayNum = '';
    if (pToday[0] === pD[0] && pToday[1] === pD[1]) {
      displayNum = String(parseInt(pD[2], 10));
    } else {
      const mIdx = parseInt(pD[1], 10) - 1;
      displayNum = `${parseInt(pD[2], 10)} ${monthNamesIndo[mIdx] || ''}`;
    }
    return `<button type="button" onclick="jumpToSchedulePendingDate('${dStr}', '${sourceType}')" class="inline-flex items-center justify-center px-2 py-0.5 min-w-[24px] h-6 rounded-md bg-amber-300 hover:bg-amber-400 active:scale-95 text-amber-950 font-bold text-xs shadow-2xs border border-amber-400 transition cursor-pointer" title="Lihat pendingan tanggal ${dStr}">${displayNum}</button>`;
  });

  let badgesSentenceHtml = '';
  if (badgesList.length === 1) {
    badgesSentenceHtml = badgesList[0];
  } else if (badgesList.length === 2) {
    badgesSentenceHtml = `${badgesList[0]} <span class="text-amber-900 font-semibold mx-0.5">dan</span> ${badgesList[1]}`;
  } else {
    const allExceptLast = badgesList.slice(0, -1).join(', ');
    const last = badgesList[badgesList.length - 1];
    badgesSentenceHtml = `${allExceptLast} <span class="text-amber-900 font-semibold mx-0.5">dan</span> ${last}`;
  }

  container.innerHTML = `
    <div class="w-full bg-amber-50 border border-amber-300/80 rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-3 shadow-2xs mb-3 text-amber-900">
      <div class="flex items-center gap-2 flex-wrap text-xs">
        <span class="inline-flex items-center justify-center w-5 h-5 rounded-full bg-amber-200/90 text-amber-800 shrink-0 font-bold">
          <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"></path>
          </svg>
        </span>
        <span class="text-amber-900 font-bold">Pendingan tanggal</span>
        <div class="inline-flex items-center gap-1.5 flex-wrap">
          ${badgesSentenceHtml}
        </div>
      </div>
      <div class="text-[10px] text-amber-700/80 hidden sm:block shrink-0">
        Klik tanggal untuk melihat unit pendingan
      </div>
    </div>
  `;
  container.classList.remove('hidden');
}

/**
 * =========================================================================
 * HELPER UNIVERSAL LAZY LOADING (Untuk Semua Menu & Tabel)
 * Menampilkan animasi indikator loading bertahap & shimmer skeleton
 * agar aplikasi terasa sangat ringan dan transisi data mulus.
 * =========================================================================
 */
/**
 * =========================================================================
 * HELPER UNIVERSAL FULL SKELETON TABLE SHIMMER (LAZY LOADING)
 * Persis sesuai referensi foto pengguna (media_1793675121844_253dcc8f.jpg):
 * Menampilkan baris-baris horizontal skeleton shimmer penuh (8-12 baris)
 * berulang dengan animasi pulse halus, membuat perpindahan menu dan filter
 * tanggal terasa instan tanpa delay/freezing saat data ditarik dari Supabase.
 * =========================================================================
 */
function generateTableSkeletonTrRows(numRows = 10) {
  const colWidths2 = ['w-24', 'w-28', 'w-32', 'w-20', 'w-36'];
  const colWidths3 = ['w-36', 'w-44', 'w-40', 'w-48', 'w-32'];
  const colWidths4 = ['w-28', 'w-32', 'w-24', 'w-36', 'w-40'];
  const colWidths5 = ['w-20', 'w-24', 'w-16', 'w-28', 'w-20'];
  let trs = '';
  for (let i = 0; i < numRows; i++) {
    const w2 = colWidths2[i % colWidths2.length];
    const w3 = colWidths3[i % colWidths3.length];
    const w4 = colWidths4[i % colWidths4.length];
    const w5 = colWidths5[i % colWidths5.length];
    trs += `
      <tr class="animate-pulse border-b border-slate-100/90 hover:bg-slate-50/40 transition">
        <td class="py-3 px-3 text-center w-12 shrink-0">
          <div class="flex items-center justify-center space-x-1.5">
            <div class="h-4 w-4 bg-slate-200/80 rounded shrink-0"></div>
            <div class="h-3 w-8 bg-slate-200/70 rounded hidden sm:block"></div>
          </div>
        </td>
        <td class="py-3 px-3">
          <div class="h-3.5 bg-slate-200/80 rounded-md ${w2}"></div>
        </td>
        <td class="py-3 px-3">
          <div class="h-3.5 bg-slate-200/70 rounded-md ${w3}"></div>
        </td>
        <td class="py-3 px-3 hidden md:table-cell">
          <div class="h-3.5 bg-slate-200/60 rounded-md ${w4}"></div>
        </td>
        <td class="py-3 px-3 hidden lg:table-cell">
          <div class="h-3.5 bg-slate-200/60 rounded-md ${w5}"></div>
        </td>
        <td class="py-3 px-3 text-center w-24 shrink-0">
          <div class="h-5 w-16 bg-slate-200/80 rounded-full mx-auto"></div>
        </td>
      </tr>`;
  }
  return trs;
}
window.generateTableSkeletonTrRows = generateTableSkeletonTrRows;

function showTableLazyLoading(targetEl, message = '', themeColor = 'brand', numRows = 10) {
  if (!targetEl) return;
  if (typeof targetEl === 'string') {
    targetEl = document.getElementById(targetEl);
    if (!targetEl) return;
  }
  const skeletonTrs = generateTableSkeletonTrRows(numRows);

  if (targetEl.tagName === 'TBODY') {
    targetEl.innerHTML = skeletonTrs;
  } else {
    targetEl.innerHTML = `
      <div class="w-full select-none">
        <!-- Full Skeleton Table (Murni Skeleton Tanpa Keterangan Teks & Tanpa Spinner Spiral) -->
        <div class="overflow-x-auto rounded-2xl md:rounded-b-none md:border-b-0 border border-slate-200/70 bg-white shadow-2xs min-h-[calc(100vh-210px)] md:h-[calc(100vh-114px)]">
          <table class="w-full text-left border-collapse">
            <thead>
              <tr class="border-b border-slate-100 bg-slate-50/70 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                <th class="py-3 px-3 w-12 text-center">
                  <div class="h-3.5 w-6 bg-slate-200/70 rounded mx-auto animate-pulse"></div>
                </th>
                <th class="py-3 px-3">
                  <div class="h-3.5 w-20 bg-slate-200/70 rounded animate-pulse"></div>
                </th>
                <th class="py-3 px-3">
                  <div class="h-3.5 w-28 bg-slate-200/70 rounded animate-pulse"></div>
                </th>
                <th class="py-3 px-3 hidden md:table-cell">
                  <div class="h-3.5 w-24 bg-slate-200/70 rounded animate-pulse"></div>
                </th>
                <th class="py-3 px-3 hidden lg:table-cell">
                  <div class="h-3.5 w-20 bg-slate-200/70 rounded animate-pulse"></div>
                </th>
                <th class="py-3 px-3 text-center w-24">
                  <div class="h-3.5 w-16 bg-slate-200/70 rounded mx-auto animate-pulse"></div>
                </th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100/80">
              ${skeletonTrs}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }
}
window.showTableLazyLoading = showTableLazyLoading;

window.renderPendingScheduleBanner = renderPendingScheduleBanner;

