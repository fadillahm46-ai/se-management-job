/**
 * Mengecek apakah sebuah objek job adalah Permintaan Lapangan (Job Request / Order Unscheduled)
 */
function isJobAnOrderRequest(j) {
  if (typeof isUnitReqJob === 'function') return isUnitReqJob(j);
  if (!j) return false;
  const rawId = String(j.id || j.job_id || j.noId || j.no_id || '').toUpperCase();
  if (rawId.includes('-REQ-') || rawId.startsWith('UNS') || rawId.startsWith('REQ-')) return true;
  if (j.isRequest || j.is_request) return true;
  if (j.cat === 'unscheduled') return true;
  const jType = String(j.job_type || '').toLowerCase();
  if (jType === 'unsch_lt' || jType === 'unsch_wt') return true;
  const sType = String(j.serviceType || j.service_type || '').toLowerCase();
  if (sType === 'job request' || sType === 'job_request') return true;
  if (Boolean(j.namaPemesan || j.pemesan || j.kondisi) && !j.washingRound && j.cat !== 'digger' && j.cat !== 'small' && j.cat !== 'aircleaner' && j.cat !== 'topup') return true;
  return false;
}
window.isJobAnOrderRequest = isJobAnOrderRequest;

/**
 * Mengembalikan waktu eksekusi dalam format 4 digit kompak tanpa pemisah: hhmm (contoh: 1440 atau 0628)
 * Khusus digunakan pada format No ID Job Request selesai di Job History: LT-24102026-REQ-1-E250-hhmm
 */
function getJobTimeHHmmCompact(j) {
  if (j) {
    const rawEnd = String(j.jamEnd || j.jam_end || '').trim();
    const mEnd = rawEnd.match(/(\d{1,2})[:.](\d{2})/);
    if (mEnd) return String(mEnd[1]).padStart(2, '0') + String(mEnd[2]).padStart(2, '0');

    const rawStart = String(j.jamStart || j.jam_start || '').trim();
    const mStart = rawStart.match(/(\d{1,2})[:.](\d{2})/);
    if (mStart) return String(mStart[1]).padStart(2, '0') + String(mStart[2]).padStart(2, '0');

    if (j.created_at) {
      try {
        const dCreated = new Date(j.created_at);
        if (!isNaN(dCreated.getTime())) {
          return String(dCreated.getHours()).padStart(2, '0') + String(dCreated.getMinutes()).padStart(2, '0');
        }
      } catch (e) { }
    }
  }
  const now = new Date();
  return String(now.getHours()).padStart(2, '0') + String(now.getMinutes()).padStart(2, '0');
}
window.getJobTimeHHmmCompact = getJobTimeHHmmCompact;

/**
 * Menghasilkan string NO ID Baku Sesuai Permintaan Pengguna:
 * 1. Schedule Reguler:
 *    - Belum Action : LT-{TYPE}-{DDMMYYYY}-{SHIFT}-{NO_LAMBUNG} (contoh: LT-CAC-24102026-1-D85183)
 *    - Selesai      : LT-{TYPE}-{DDMMYYYY}-{SHIFT}-{NO_LAMBUNG}-{hh.mm} (contoh: LT-CAC-24102026-1-D85183-06.28)
 * 2. Job Request (Permintaan Lapangan):
 *    - Belum Action : LT-{DDMMYYYY}-REQ-{SHIFT}-{NO_LAMBUNG} (contoh: LT-24102026-REQ-1-E250)
 *    - Repeat Order : LT-{DDMMYYYY}-REQ-{SHIFT}-{NO_LAMBUNG}-02 (jika di hari & shift sama order ke-2)
 *    - Selesai      : LT-{DDMMYYYY}-REQ-{SHIFT}-{NO_LAMBUNG}-hhmm (contoh: LT-24102026-REQ-1-E250-1440)
 */
function getJobNoId(j) {
  if (!j) return '-';
  let curId = String(j.job_id || j.noId || j.no_id || j.id || '').trim();

  // Migrasi otomatis data lama: ubah awalan PLT- -> LT- dan PWT- -> WT-
  if (/^PLT-/i.test(curId)) {
    curId = curId.replace(/^PLT-/i, 'LT-');
  } else if (/^PWT-/i.test(curId)) {
    curId = curId.replace(/^PWT-/i, 'WT-');
  }

  // ======================================================================
  // ATURAN KERAS PRIORITAS ID NO 1 DARI DATABASE (SINGLE SOURCE OF TRUTH)
  // DILARANG KERAS MEREKONSTRUKSI ATAU MENGUBAH TYPECODE (MISAL WSC JADI WSR).
  // JIKA curId SUDAH LENGKAP DENGAN JAM (REALISASI/SELESAI), GUNAKAN LANGSUNG!
  // ======================================================================
  const isCompleteActionedId = /^(?:LT|WT)-[A-Z0-9]+-\d{8}-\d-(?:REQ-)?[A-Z0-9]+(?:-W\d)?-\d{2,4}$/i.test(curId);
  if (isCompleteActionedId) {
    if (j && typeof j === 'object') {
      j.job_id = curId;
      j.noId = curId;
      j.no_id = curId;
    }
    return curId;
  }

  const isWt = isJobWaterTruck(j);
  const prefix = isWt ? 'WT' : 'LT';
  const tglStr = j.tanggal || j.tanggal_rencana || j.tanggalRealisasi || j.tanggal_eksekusi || '';
  const datePart = formatDateToDDMMYYYY(tglStr);
  const shiftPart = parseInt(j.shift || j.shift_rencana || 1, 10) || 1;

  // Ambil nomor lambung unit secara akurat dan bersih
  let cleanLambung = String(j.no_lambung || j.noLambung || j.kodeUnit || j.unit || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!cleanLambung) {
    const mLambung = curId.match(/^(?:LT|WT)-(?:[A-Z0-9]+-)?(?:REQ-)?\d{8}-\d-([A-Z0-9]+)/i) || curId.match(/^(?:LT|WT)-[A-Z0-9]+-\d{8}-\d-([A-Z0-9]+)/i);
    if (mLambung && !/^\d{4}$/.test(mLambung[1])) {
      cleanLambung = mLambung[1].toUpperCase();
    } else {
      cleanLambung = 'UNIT';
    }
  }

  const isActioned = ['ach', 'achieved', 'done', 'service', 'bd', 'breakdown', 'parkir', 'non_ach', 'non-ach', 'cancel', 'cancelled'].includes(String(j.status || j.status_final || '').toLowerCase().trim());
  const hasRealizationTime = Boolean(j.status_final || (j.jamStart && j.jamEnd) || (isActioned && (j.jamStart || j.jamEnd)));

  // ----------------------------------------------------------------------
  // CABANG 1: KHUSUS JOB REQUEST (Order Lapangan / Unscheduled)
  // ----------------------------------------------------------------------
  const isReq = isJobAnOrderRequest(j);
  if (isReq) {
    let seqPart = '';
    const mSeq = curId.match(/-REQ-\d-[A-Z0-9]+-(\d{2})(?:-\d{2,4})?$/i);
    if (mSeq) {
      seqPart = `-${mSeq[1]}`;
    } else if (j.orderSequence && parseInt(j.orderSequence, 10) > 1) {
      seqPart = `-${String(j.orderSequence).padStart(2, '0')}`;
    }

    const baseReqId = `${prefix}-${datePart}-REQ-${shiftPart}-${cleanLambung}${seqPart}`;

    if (isActioned || hasRealizationTime) {
      const mTime = curId.match(new RegExp(`^${prefix}-${datePart}-REQ-${shiftPart}-${cleanLambung}${seqPart}-(\\d{2})[.:]?(\\d{2})$`, 'i')) || curId.match(/-(\d{4})$/);
      let timePart = '';
      if (mTime) {
        timePart = mTime[2] ? `${mTime[1]}${mTime[2]}` : mTime[1];
      } else {
        timePart = getJobTimeHHmmCompact(j);
      }
      const fullId = `${baseReqId}-${timePart}`;
      if (j && typeof j === 'object') {
        j.job_id = fullId;
        j.noId = fullId;
      }
      return fullId;
    }

    if (j && typeof j === 'object') {
      j.noId = baseReqId;
      if (!j.id || /^UNS-/i.test(String(j.id)) || !String(j.id).includes('-REQ-')) {
        j.id = baseReqId;
      }
    }
    return baseReqId;
  }

  // ----------------------------------------------------------------------
  // CABANG 2: KHUSUS SCHEDULE REGULER (Lubetruck & Water Truck)
  // ----------------------------------------------------------------------
  // PRIORITAS NO ID ASLI: Jika curId sudah memiliki kode tipe resmi (WSC, WSR, WNC, GRS, DIG, TUO, CAC),
  // PERTAHANKAN KODE ASLI TERSEBUT! DILARANG KERAS MENGGANTINYA!
  let typeCode = '';
  const mExistingType = curId.match(/^(?:LT|WT)-([A-Z0-9]+)-\d{8}-\d/i);
  if (mExistingType && mExistingType[1] !== 'REQ') {
    typeCode = mExistingType[1].toUpperCase();
  } else {
    typeCode = (typeof getJobTypeCode === 'function') ? getJobTypeCode(j) : (isWt ? 'WSC' : 'GRS');
  }

  let isRound2 = false;
  if (isWt) {
    const curUpper = curId.toUpperCase();
    if (curUpper.includes('-W2-') || curUpper.endsWith('-W2') || curUpper.includes('_W2')) {
      isRound2 = true;
    } else if (typeof getJobWashingRound === 'function') {
      isRound2 = (getJobWashingRound(j) === 2);
    } else {
      const explicitRound = parseInt(j.washingRound !== undefined ? j.washingRound : j.washing_round, 10);
      isRound2 = (explicitRound === 2);
    }
  }
  const roundPart = (isWt && isRound2) ? '-W2' : '';
  const baseNoId = `${prefix}-${typeCode}-${datePart}-${shiftPart}-${cleanLambung}${roundPart}`;

  if (isActioned || hasRealizationTime) {
    const mFull = curId.match(new RegExp(`^${prefix}-[A-Z0-9]+-\\d{8}-\\d-${cleanLambung}(?:-W2)?-(\\d{2})[.:]?(\\d{2})$`, 'i'));
    let timePart = '';
    if (mFull) {
      timePart = `${mFull[1]}${mFull[2]}`;
      if (curId.toUpperCase().includes('-W2-')) {
        isRound2 = true;
      }
    } else {
      timePart = getJobTimeHHmm(j);
    }
    const activeRoundPart = (isWt && isRound2) ? '-W2' : '';
    const fullId = `${prefix}-${typeCode}-${datePart}-${shiftPart}-${cleanLambung}${activeRoundPart}-${timePart}`;
    if (j && typeof j === 'object') {
      j.job_id = fullId;
      j.noId = fullId;
      j.no_id = fullId;
      if (isWt) {
        j.washingRound = isRound2 ? 2 : 1;
        j.washing_round = isRound2 ? 2 : 1;
      }
    }
    return fullId;
  }

  // Jika masih jadwal aktif belum di-action: format menyertakan nomor lambung tanpa jam (WT-WSC-01112026-1-E1225-W2)
  if (j && typeof j === 'object') {
    j.noId = baseNoId;
    j.no_id = baseNoId;
    if (isWt) {
      j.washingRound = isRound2 ? 2 : 1;
      j.washing_round = isRound2 ? 2 : 1;
    }
    if (!j.id || /^LT-[A-Z0-9]+-\d{8}-\d$/i.test(String(j.id)) || /^WT-[A-Z0-9]+-\d{8}-\d$/i.test(String(j.id))) {
      j.id = baseNoId;
    }
  }
  return baseNoId;
}
window.getJobNoId = getJobNoId;

/**
 * Menghasilkan Job ID Baku Unik untuk pembuatan jadwal / job baru
 */
function generateJobNoId(j, uniqueSuffix = '') {
  const baseNoId = getJobNoId(j);
  if (!uniqueSuffix) return baseNoId;
  return `${baseNoId}-${uniqueSuffix}`;
}
window.generateJobNoId = generateJobNoId;

/**
 * Memformat string NO ID pada tabel Desktop agar terbagi 2 baris rapi:
 * Baris 1: PREFIX-TYPE-DDMMYYYY-SHIFT (contoh: LT-GRS-26102026-1)
 * Baris 2: -NO_LAMBUNG-HHMM (contoh: -E52002AMM-1215)
 * Berlaku untuk semua role/akses di mode desktop.
 */
function handleJobNoIdCopy(e, fullId) {
  try {
    if (!e || !e.clipboardData) return;
    const cleanText = String(fullId || '').replace(/[\r\n\s]+/g, '').trim();
    if (cleanText) {
      e.preventDefault();
      e.clipboardData.setData('text/plain', cleanText);
    }
  } catch (err) { }
}
window.handleJobNoIdCopy = handleJobNoIdCopy;

function normalizeJobSearchQuery(rawVal) {
  if (!rawVal) return '';
  let s = String(rawVal).trim();
  // Bersihkan spasi/newline di sekitar tanda '-' pada format No ID (contoh: "LT-CAC-27102026-1 \n -D85151" -> "LT-CAC-27102026-1-D85151")
  s = s.replace(/[\r\n]+/g, '').replace(/\s*-\s*/g, '-').replace(/^#/, '').trim();
  return s.toLowerCase();
}
window.normalizeJobSearchQuery = normalizeJobSearchQuery;

function matchesJobNoIdSearch(j, searchVal) {
  if (!j || !searchVal) return false;
  const cleanQ = normalizeJobSearchQuery(searchVal);
  if (!cleanQ) return false;
  const genNoId = (typeof getJobNoId === 'function') ? String(getJobNoId(j) || '').toLowerCase() : '';
  const rawId = String(j.id || '').toLowerCase();
  const altNoId = String(j.noId || j.no_id || j.job_id || '').toLowerCase();
  return (genNoId && genNoId.includes(cleanQ)) ||
    (rawId && rawId.includes(cleanQ)) ||
    (altNoId && altNoId.includes(cleanQ));
}
window.matchesJobNoIdSearch = matchesJobNoIdSearch;

if (typeof document !== 'undefined' && !window._noIdCopyPasteHooked) {
  window._noIdCopyPasteHooked = true;
  document.addEventListener('copy', (e) => {
    try {
      const sel = window.getSelection ? window.getSelection() : null;
      if (!sel || sel.isCollapsed) return;
      const anchorEl = sel.anchorNode ? (sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement) : null;
      const noIdWrap = anchorEl && anchorEl.closest ? anchorEl.closest('.job-noid-copy') : null;
      if (noIdWrap && noIdWrap.dataset && noIdWrap.dataset.noid) {
        e.preventDefault();
        e.clipboardData.setData('text/plain', noIdWrap.dataset.noid);
        return;
      }
      const rawSel = sel.toString();
      if (rawSel && /^(?:#?(?:LT|WT)-[A-Z0-9-]+)\s*[\r\n]+\s*-[A-Z0-9-]+$/i.test(rawSel.trim())) {
        const merged = rawSel.trim().replace(/[\r\n\s]+/g, '');
        e.preventDefault();
        e.clipboardData.setData('text/plain', merged);
      }
    } catch (err) { }
  });
  document.addEventListener('paste', (e) => {
    try {
      const target = e.target;
      if (!target || target.tagName !== 'INPUT') return;
      const pasted = (e.clipboardData || window.clipboardData)?.getData('text');
      if (pasted && /((?:LT|WT)-[A-Z0-9-]+)\s*[\r\n\s]+\s*(-[A-Z0-9-]+)/i.test(pasted)) {
        e.preventDefault();
        const cleaned = pasted.replace(/[\r\n]+/g, '').replace(/\s*-\s*/g, '-').trim();
        target.value = cleaned;
        target.dispatchEvent(new Event('input', { bubbles: true }));
      }
    } catch (err) { }
  });
}

function formatJobNoIdDesktopHtml(rawId) {
  if (!rawId || rawId === '-') return '-';
  const str = String(rawId).replace(/[\r\n\s]+/g, '').trim();

  const buildTwoLineInlineWrap = (p1, p2) => {
    const chWidth = Math.max(10, p1.length);
    return `<span class="job-noid-copy inline-block leading-tight select-all" style="max-width:${chWidth}ch;" data-noid="${str}" oncopy="handleJobNoIdCopy(event, '${str}')"><span class="whitespace-nowrap">${p1}</span><wbr><span class="whitespace-nowrap text-slate-700">${p2}</span></span>`;
  };

  // Pola 1: Format Reguler LT/WT: ((?:LT|WT)-[A-Z0-9]+-\d{8}-\d)(-[A-Za-z0-9_.-]+)
  const mReg = str.match(/^((?:LT|WT)-[A-Z0-9]+-\d{8}-\d)(-[A-Za-z0-9_.-]+)$/i);
  if (mReg) {
    return buildTwoLineInlineWrap(mReg[1], mReg[2]);
  }

  // Pola 2: Format Request LT/WT: ((?:LT|WT)-\d{8}-REQ-\d)(-[A-Za-z0-9_.-]+)
  const mReq = str.match(/^((?:LT|WT)-\d{8}-REQ-\d)(-[A-Za-z0-9_.-]+)$/i);
  if (mReq) {
    return buildTwoLineInlineWrap(mReq[1], mReq[2]);
  }

  // Pola 3: Fallback untuk kode ID umum berpola (PREFIX-TYPE-DATE-SHIFT)-(SISANYA)
  const mGen = str.match(/^([A-Za-z0-9]+-[A-Za-z0-9]+-\d{8}-\d)(-[A-Za-z0-9_.-]+)$/i);
  if (mGen) {
    return buildTwoLineInlineWrap(mGen[1], mGen[2]);
  }

  // Fallback pembagian segmen tanda hubung jika string panjang
  if (str.length > 20 && str.includes('-')) {
    const parts = str.split('-');
    if (parts.length >= 4) {
      const midIdx = Math.ceil(parts.length / 2);
      const p1 = parts.slice(0, midIdx).join('-');
      const p2 = '-' + parts.slice(midIdx).join('-');
      return buildTwoLineInlineWrap(p1, p2);
    }
  }

  return `<span class="job-noid-copy inline-block whitespace-nowrap leading-tight select-all" data-noid="${str}" oncopy="handleJobNoIdCopy(event, '${str}')">${str}</span>`;
}
window.formatJobNoIdDesktopHtml = formatJobNoIdDesktopHtml;

/**
 * Mengembalikan durasi polosan teks khusus mode desktop
 * Angka durasi dan teks satuan menit ditata proporsional (text-xs) dan diberi jarak rapi (tidak mepet)
 */
function calculateDurationPlain(jamStart, jamEnd, fallbackDur = null) {
  const diff = (typeof calculateDurationRaw === 'function') ? calculateDurationRaw(jamStart, jamEnd) : null;
  let durVal = null;
  if (diff !== null && !isNaN(diff)) {
    durVal = diff;
  } else if (fallbackDur !== null && fallbackDur !== undefined && fallbackDur !== '' && fallbackDur !== '-') {
    const s = String(fallbackDur).replace(/<[^>]*>/g, '').replace(/mnt|menit/gi, '').trim();
    if (s && !isNaN(parseFloat(s))) {
      durVal = parseFloat(s);
    } else if (s) {
      return `<span class="font-bold text-[10px] text-slate-700">${s}</span>`;
    }
  }
  if (durVal !== null && !isNaN(durVal)) {
    if (durVal > 720 && (1440 - durVal) > 0 && (1440 - durVal) <= 720) {
      durVal = 1440 - durVal;
    }
    return `<span class="inline-flex items-baseline justify-center select-text"><span class="font-bold text-[10px] text-slate-800 leading-none">${durVal}</span><span class="text-[10px] font-medium text-slate-500 ml-1 leading-none">mnt</span></span>`;
  }
  return `<span class="text-slate-300 text-[10px] font-medium">-</span>`;
}
window.calculateDurationPlain = calculateDurationPlain;

function resetCompDateFilterToToday() {
  window._compArchiveSearchBypassKey = '';
  const today = (typeof getEffectiveTodayString === 'function') ? getEffectiveTodayString() : new Date().toISOString().split('T')[0];
  const startEl = document.getElementById('comp-filter-start-date');
  const endEl = document.getElementById('comp-filter-end-date');

  if (startEl) startEl.value = today;
  if (endEl) endEl.value = today;
  state.completedFilterStartDate = today;
  state.completedFilterEndDate = today;
  state.completedFilterDate = today;
  updateCompDateClearBtn();

  const isTodayCovered = (typeof window.isHistoryRangeCovered === 'function')
    ? window.isHistoryRangeCovered(today, today)
    : false;
  if (isTodayCovered || !state.supabaseClient || typeof loadJobHistoryFromSupabase !== 'function') {
    renderCompletedTable();
  } else {
    const container = document.getElementById('completed-table-container');
    if (container && typeof showTableLazyLoading === 'function') {
      showTableLazyLoading(container, 'Memuat riwayat hari ini...', 'emerald', 10);
    }
    loadJobHistoryFromSupabase(false, today, today).then(() => {
      renderCompletedTable();
    }).catch(() => {
      renderCompletedTable();
    });
  }

  const dispToday = (typeof formatDisplayDate === 'function') ? formatDisplayDate(today) : today;
  showToast(`Filter riwayat di-reset ke hari ini (${dispToday})`, 'info');
}
window.resetCompDateFilterToToday = resetCompDateFilterToToday;
window.resetCompMiningWeekFilter = resetCompDateFilterToToday; // Backwards compatibility

function _hasMissingCacheDatesInRange(startDate, endDate) {
  if (!startDate || !window.globalDataCache?.loadedDates) return false;
  const endTarget = endDate || startDate;
  let cur = new Date(startDate);
  const endD = new Date(endTarget);
  let guard = 0;
  while (!isNaN(cur.getTime()) && !isNaN(endD.getTime()) && cur <= endD && guard < 120) {
    guard++;
    const dStr = cur.toISOString().split('T')[0];
    if (!window.globalDataCache.loadedDates.has(dStr)) return true;
    cur.setDate(cur.getDate() + 1);
  }
  return false;
}

function handleCompDateRangeChange() {
  window._compArchiveSearchBypassKey = '';
  const startEl = document.getElementById('comp-filter-start-date');
  const endEl = document.getElementById('comp-filter-end-date');
  const rawStart = startEl ? startEl.value : '';
  const rawEnd = endEl ? endEl.value : '';
  state.completedFilterStartDate = rawStart;
  state.completedFilterEndDate = rawEnd || rawStart;
  updateCompDateClearBtn();

  const startDate = state.completedFilterStartDate;
  const endDate = state.completedFilterEndDate || startDate;
  const container = document.getElementById('completed-table-container');

  // LAZY LOADING ON-DEMAND HANYA JIKA RENTANG BELUM TERSEDIA DI RAM (0 KB jika masih di dalam Hot-Window 14 hari / arsip yg sudah ditarik)
  if (startDate && state.supabaseClient) {
    const needHist = (typeof window.isHistoryRangeCovered === 'function')
      ? !window.isHistoryRangeCovered(startDate, endDate)
      : true;
    const needArch = _hasMissingCacheDatesInRange(startDate, endDate);

    if (needHist || needArch) {
      if (container && typeof showTableLazyLoading === 'function') {
        showTableLazyLoading(container, 'Memuat data arsip riwayat dari Cloud Supabase...', 'emerald', 10);
      }
      const histPromise = (needHist && typeof loadJobHistoryFromSupabase === 'function')
        ? loadJobHistoryFromSupabase(false, startDate, endDate)
        : Promise.resolve();
      const archPromise = (needArch && typeof fetchArchiveJobsOnDemand === 'function')
        ? fetchArchiveJobsOnDemand(startDate, endDate)
        : Promise.resolve();

      Promise.all([histPromise, archPromise]).then(() => {
        renderCompletedTable();
      }).catch(() => {
        renderCompletedTable();
      });
      return;
    }
  }

  renderCompletedTable();
}
window.handleCompDateRangeChange = handleCompDateRangeChange;

async function searchArchivedHistoryFromSupabase(rawKeyword, autoExpandDates = true) {
  const kw = String(rawKeyword || '').trim();
  const safeKw = kw.replace(/[,()%]/g, ' ').trim();
  if (!kw || kw.length < 3 || safeKw.length < 2 || !state.supabaseClient) {
    if (kw.length < 3 || safeKw.length < 2) showToast('Masukkan minimal 3 karakter kata kunci (huruf/angka valid) untuk mencari arsip cloud.', 'info');
    return;
  }
  if (window._isSearchingArchiveHistory) return;
  window._isSearchingArchiveHistory = true;

  const container = document.getElementById('completed-table-container');
  if (container && typeof showTableLazyLoading === 'function') {
    showTableLazyLoading(container, `Mencari "${kw}" di seluruh arsip riwayat Supabase...`, 'emerald', 8);
  }

  try {
    // Hemat Egress: kolom fotos dilewati pada pencarian arsip massal dan dimuat on-demand saat detail dibuka
    const HIST_COLS_LT = 'id,no_lambung,type_unit,cat,job_type,tanggal_rencana,shift_rencana,waktu_rencana,cluster,lokasi,armada_unit,opt_name,mp1,mp2,tanggal_eksekusi,jam_start,jam_end,durasi,hm_start,hm_end,hm_stop,hm_ready,status_final,keterangan,non_ach_category,non_ach_reason,created_at';
    const HIST_COLS_WT = 'id,no_lambung,type_unit,cat,job_type,washing_round,tanggal_rencana,shift_rencana,waktu_rencana,cluster,lokasi,armada_unit,opt_name,mp1,mp2,ada_operator,unit_turun,unit_swing,tanggal_eksekusi,jam_start,jam_end,durasi,hm_start,hm_end,hm_stop,hm_ready,status_final,keterangan,non_ach_category,non_ach_reason,created_at';
    const orFilter = `id.ilike.%${safeKw}%,no_lambung.ilike.%${safeKw}%,lokasi.ilike.%${safeKw}%,opt_name.ilike.%${safeKw}%`;

    const [resLt, resWt] = await Promise.allSettled([
      state.supabaseClient.from('job_history_lt').select(HIST_COLS_LT).or(orFilter).order('created_at', { ascending: false }).limit(250),
      state.supabaseClient.from('job_history_wt').select(HIST_COLS_WT).or(orFilter).order('created_at', { ascending: false }).limit(250)
    ]);

    const rows = [];
    if (resLt.status === 'fulfilled' && !resLt.value.error && Array.isArray(resLt.value.data)) rows.push(...resLt.value.data);
    if (resWt.status === 'fulfilled' && !resWt.value.error && Array.isArray(resWt.value.data)) rows.push(...resWt.value.data);

    if (rows.length > 0) {
      const existingMap = new Map();
      (state.jobHistory || []).forEach(h => {
        const hid = String(h.id || h.job_id || '');
        if (hid) existingMap.set(hid, h);
      });

      let minDateFound = '';
      let maxDateFound = '';
      rows.forEach(item => {
        if (!item || !item.id) return;
        item.job_id = item.id;
        item.no_id = item.id;
        item.noId = item.id;
        item.base_job_id = (typeof stripHistoryTimeSuffix === 'function') ? stripHistoryTimeSuffix(item.id) : item.id;
        if (item.tanggal_rencana) item.tanggal = item.tanggal_rencana;
        item.washing_round = typeof getJobWashingRound === 'function' ? getJobWashingRound(item) : (parseInt(item.washing_round, 10) || 1);
        item.washingRound = item.washing_round;
        item.adaOperator = item.ada_operator || item.adaOperator || 'Ya';
        item.unitTurun = item.unit_turun || item.unitTurun || 'Ya';
        item.unitSwing = item.unit_swing || item.unitSwing || 'Ya';
        item.hmStart = item.hm_start || item.hm_stop || null;
        item.hmEnd = item.hm_end || item.hm_ready || null;
        item.hmStop = item.hm_stop || item.hm_start || null;
        item.hmReady = item.hm_ready || item.hm_end || null;
        existingMap.set(String(item.id), item);

        const dCandidate = String(item.tanggal_rencana || item.tanggal_eksekusi || '').split('T')[0];
        if (/^\d{4}-\d{2}-\d{2}$/.test(dCandidate)) {
          if (!minDateFound || dCandidate < minDateFound) minDateFound = dCandidate;
          if (!maxDateFound || dCandidate > maxDateFound) maxDateFound = dCandidate;
        }
      });

      state.jobHistory = Array.from(existingMap.values()).sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));
      if (typeof safeSaveJobHistoryToStorage === 'function') safeSaveJobHistoryToStorage();

      if (autoExpandDates && minDateFound) {
        const startEl = document.getElementById('comp-filter-start-date');
        const endEl = document.getElementById('comp-filter-end-date');
        const curStart = startEl?.value || state.completedFilterStartDate || '';
        const curEnd = endEl?.value || state.completedFilterEndDate || '';
        let nextStart = curStart;
        let nextEnd = curEnd;
        if (!curStart || minDateFound < curStart) {
          nextStart = minDateFound;
          if (startEl) startEl.value = minDateFound;
          state.completedFilterStartDate = minDateFound;
        }
        if (maxDateFound && (!curEnd || maxDateFound > curEnd)) {
          nextEnd = maxDateFound;
          if (endEl) endEl.value = maxDateFound;
          state.completedFilterEndDate = maxDateFound;
        }
        if (nextStart) {
          window._compArchiveSearchBypassKey = `${nextStart}|${nextEnd || nextStart}`;
        }
        if (typeof updateCompDateClearBtn === 'function') updateCompDateClearBtn();
      }
      showToast(`Ditemukan ${rows.length} data arsip cocok dengan "${kw}".`, 'success');
    } else {
      showToast(`Tidak ada arsip tambahan untuk "${kw}" di server.`, 'info');
    }
  } catch (e) {
    console.warn('[searchArchivedHistoryFromSupabase Error]', e);
  } finally {
    window._isSearchingArchiveHistory = false;
    renderCompletedTable();
  }
}
window.searchArchivedHistoryFromSupabase = searchArchivedHistoryFromSupabase;

function handleCompSearchEnter() {
  const searchVal = (document.getElementById('comp-search-input')?.value || '').trim();
  if (searchVal.length < 3) return;
  if (!Array.isArray(state._lastFilteredCompletedJobs) || state._lastFilteredCompletedJobs.length === 0) {
    searchArchivedHistoryFromSupabase(searchVal, true);
  }
}
window.handleCompSearchEnter = handleCompSearchEnter;

function clearCompDateFilter() {
  window._compArchiveSearchBypassKey = '';
  const today = (typeof getEffectiveTodayString === 'function') ? getEffectiveTodayString() : new Date().toISOString().split('T')[0];
  const startEl = document.getElementById('comp-filter-start-date');
  const endEl = document.getElementById('comp-filter-end-date');
  if (startEl) startEl.value = today;
  if (endEl) endEl.value = today;
  state.completedFilterStartDate = today;
  state.completedFilterEndDate = today;
  state.completedFilterDate = today;
  updateCompDateClearBtn();
  renderCompletedTable();
}
window.clearCompDateFilter = clearCompDateFilter;

function updateCompDateClearBtn() {
  const startEl = document.getElementById('comp-filter-start-date');
  const endEl = document.getElementById('comp-filter-end-date');
  const btn = document.getElementById('comp-filter-date-clear');
  const hasValue = (startEl && startEl.value) || (endEl && endEl.value);
  if (btn) {
    if (hasValue) btn.classList.remove('hidden');
    else btn.classList.add('hidden');
  }
}
window.updateCompDateClearBtn = updateCompDateClearBtn;


/**
 * Helper ikon indikator sorting tabel riwayat
 */
function renderCompletedSortIcon(col) {
  const current = state.completedSort?.column;
  const dir = state.completedSort?.direction;
  if (current !== col) {
    return '<svg class="inline-block ml-0.5 w-2.5 h-2.5 text-slate-300 group-hover:text-slate-500 transition select-none shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M7 16V4m0 0L3 8m4-4l4 4m6 0v12m0 0l4-4m-4 4l-4-4"/></svg>';
  }
  if (dir === 'asc') {
    return '<svg class="inline-block ml-0.5 w-2.5 h-2.5 text-emerald-600 transition select-none shrink-0" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M5 15l7-7 7 7"/></svg>';
  }
  return '<svg class="inline-block ml-0.5 w-2.5 h-2.5 text-emerald-600 transition select-none shrink-0" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7"/></svg>';
}
window.renderCompletedSortIcon = renderCompletedSortIcon;

/**
 * Helper waktu presisi untuk pengurutan riwayat pekerjaan selesai.
 * Mengembalikan timestamp integer milidetik (terbesar = data masuk/selesai paling baru).
 */
function getCompletedJobSortTime(j) {
  if (!j) return 0;
  // 1. Ekstraksi tanggal YYYY-MM-DD
  const rawDate = j.tanggalRealisasi || j.tanggal_eksekusi || j.tanggal || j.tanggal_rencana || '';
  const normDate = (typeof normalizeDateStr === 'function') ? normalizeDateStr(rawDate) : String(rawDate || '').trim();

  // 2. Ekstraksi jam selesai (utamakan jamEnd, lalu jamStart, atau dari suffix noId HHMM)
  let timeStr = String(j.jamEnd || j.jam_end || '').trim();
  if (!timeStr || timeStr === '-') {
    timeStr = String(j.jamStart || j.jam_start || '').trim();
  }
  if (!timeStr || timeStr === '-') {
    const noId = String(j.noId || j.no_id || j.id || '');
    const m = noId.match(/-(\d{4})$/);
    if (m) {
      timeStr = `${m[1].slice(0, 2)}:${m[1].slice(2, 4)}`;
    }
  }

  // Normalisasi timeStr ke HH:MM
  let normTime = '00:00';
  if (timeStr && timeStr !== '-') {
    const tm = timeStr.match(/(\d{1,2})[:.](\d{2})/);
    if (tm) {
      normTime = `${String(parseInt(tm[1], 10)).padStart(2, '0')}:${String(parseInt(tm[2], 10)).padStart(2, '0')}`;
    }
  }

  // 3. Fallback created_at timestamp jika ada
  let createdMs = 0;
  if (j.created_at || j.createdAt) {
    const t = new Date(j.created_at || j.createdAt).getTime();
    if (!isNaN(t) && t > 0) createdMs = t;
  }

  // Gabungkan tanggal normDate dengan normTime menjadi timestamp milidetik
  if (normDate) {
    const dt = new Date(`${normDate}T${normTime}:00`).getTime();
    if (!isNaN(dt) && dt > 0) {
      // Tambahkan pecahan detik dari createdMs agar jika menitnya sama, yang disubmit belakangan tetap berada di atas
      const subMs = createdMs > 0 ? (createdMs % 60000) : 0;
      return dt + subMs;
    }
  }
  return createdMs || 0;
}
window.getCompletedJobSortTime = getCompletedJobSortTime;

/**
 * Tri-State Sort Kolom Tabel Riwayat Pekerjaan:
 * - Klik 1: Arah pertama (ASC, atau DESC untuk kolom waktu/realisasi/durasi)
 * - Klik 2: Arah sebaliknya
 * - Klik 3: Reset sortir kembali ke awal (urutan default riwayat tanpa sort kolom)
 */
function sortCompletedBy(col) {
  const defaultDescCols = ['realisasi', 'waktu', 'durasi'];
  const initialDirection = defaultDescCols.includes(col) ? 'desc' : 'asc';
  const oppositeDirection = (initialDirection === 'asc' ? 'desc' : 'asc');

  if (!state.completedSort || state.completedSort.column !== col) {
    // Klik 1: Arah pertama
    state.completedSort = { column: col, direction: initialDirection, step: 1 };
  } else if (state.completedSort.step === 1) {
    // Klik 2: Arah sebaliknya
    state.completedSort.direction = oppositeDirection;
    state.completedSort.step = 2;
  } else {
    // Klik 3: Reset sortir kembali ke awal
    state.completedSort = null;
  }
  renderCompletedTable();
}
window.sortCompletedBy = sortCompletedBy;
window.renderCompletedTable = renderCompletedTable;
window.renderHistoryTable = renderCompletedTable;

function renderCompletedTimestampHtml(job) {
  const rawTs = job.created_at || job.actionTimestamp;
  let dateStr = '';
  let timeStr = '';

  if (rawTs) {
    try {
      const d = new Date(rawTs);
      if (!isNaN(d.getTime())) {
        const yyyy = d.getFullYear();
        const mm = String(d.getMonth() + 1).padStart(2, '0');
        const dd = String(d.getDate()).padStart(2, '0');
        dateStr = `${dd}/${mm}/${yyyy}`;
        const hh = String(d.getHours()).padStart(2, '0');
        const mins = String(d.getMinutes()).padStart(2, '0');
        timeStr = `${hh}:${mins}`;
      }
    } catch (e) { }
  }

  if (!dateStr) {
    const rawDate = job.tanggalRealisasi || job.tanggal || job.tanggal_eksekusi || '';
    dateStr = (typeof formatDisplayDate === 'function') ? formatDisplayDate(rawDate) : (rawDate || '-');
  }

  if (!timeStr || timeStr === '-') {
    timeStr = job.jamEnd || job.jamStart || '-';
  }

  return `
    <div class="font-medium text-slate-700 text-[8px] md:text-[8.5px] leading-tight text-left">${dateStr}</div>
    <div class="text-slate-400 text-[7.5px] md:text-[8px] font-mono mt-0.5 leading-tight text-left">${timeStr}</div>
  `;
}
window.renderCompletedTimestampHtml = renderCompletedTimestampHtml;

function getCompletedJobPlannedShift(job) {
  if (!job) return 1;
  // 1. Verifikasi waktu rencana (Golden Source penetapan jadwal SCH)
  const waktuStr = String(job.waktu || job.waktu_rencana || '').trim();
  if (waktuStr && typeof detectShiftFromTimeString === 'function') {
    const sTime = detectShiftFromTimeString(waktuStr);
    if (sTime) return sTime;
  }
  // 2. Format ID jadwal baku
  const rawId = String(job.id || job.job_id || job.no_id || job.noId || '').trim();
  const m = rawId.match(/^[A-Z]{2}-[A-Z0-9]+-\d{8}-([12])-/i);
  if (m) return parseInt(m[1], 10);
  const m2 = rawId.match(/[-_]S([12])[-_]/i);
  if (m2) return parseInt(m2[1], 10);
  // 3. Properti shift rencana / shift asli
  if (job.originalShift) return parseInt(job.originalShift, 10);
  if (job.shift_rencana) return parseInt(job.shift_rencana, 10);
  if (job.shift) return parseInt(job.shift, 10);
  return 1;
}
window.getCompletedJobPlannedShift = getCompletedJobPlannedShift;

function renderCompletedShiftHtml(job) {
  const s = (typeof getCompletedJobPlannedShift === 'function')
    ? getCompletedJobPlannedShift(job)
    : parseInt(job.shift_rencana || job.shift || 1, 10);
  // Sesuai instruksi pengguna: teks shift polosan tanpa background warna / badge
  return `<span class="font-medium text-slate-700 text-[8.5px] whitespace-nowrap">Shift ${s}</span>`;
}
window.renderCompletedShiftHtml = renderCompletedShiftHtml;

function renderCompletedHmUnitHtml(job) {
  const startVal = (job.hmStart !== null && job.hmStart !== undefined && job.hmStart !== '') ? job.hmStart : ((job.hm_start !== null && job.hm_start !== undefined && job.hm_start !== '') ? job.hm_start : ((job.hmStop !== null && job.hmStop !== undefined && job.hmStop !== '') ? job.hmStop : (job.hm_stop || null)));
  const endVal = (job.hmEnd !== null && job.hmEnd !== undefined && job.hmEnd !== '') ? job.hmEnd : ((job.hm_end !== null && job.hm_end !== undefined && job.hm_end !== '') ? job.hm_end : ((job.hmReady !== null && job.hmReady !== undefined && job.hmReady !== '') ? job.hmReady : (job.hm_ready || null)));

  const hasStart = (startVal !== null && startVal !== undefined && startVal !== '-' && startVal !== '');
  const hasEnd = (endVal !== null && endVal !== undefined && endVal !== '-' && endVal !== '');

  if (hasStart && hasEnd) {
    return `
      <div class="leading-tight space-y-0.5 text-left font-mono">
        <div class="text-slate-700 text-[8px] md:text-[8.5px] truncate" title="HM Start: ${startVal}">
          <span class="text-slate-400 font-normal text-[7.5px] md:text-[8px]">S:</span> ${startVal}
        </div>
        <div class="text-slate-700 text-[8px] md:text-[8.5px] truncate" title="HM End: ${endVal}">
          <span class="text-slate-400 font-normal text-[7.5px] md:text-[8px]">E:</span> ${endVal}
        </div>
      </div>
    `;
  } else if (hasStart || hasEnd) {
    const val = hasStart ? startVal : endVal;
    const label = hasStart ? 'S' : 'E';
    return `
      <div class="text-slate-700 text-[8px] md:text-[8.5px] font-mono leading-tight text-left">
        <span class="text-slate-400 font-normal text-[7.5px] md:text-[8px]">${label}:</span> ${val}
      </div>
    `;
  } else {
    return `<span class="text-slate-300 text-[8px] md:text-[8.5px] text-left block">-</span>`;
  }
}
window.renderCompletedHmUnitHtml = renderCompletedHmUnitHtml;

/**
 * Menyesuaikan tinggi kartu tabel Riwayat Selesai pada mode HP (< 768px)
 * agar pas mengisi ruang di bawah filter bar dan di atas mobile bottom nav.
 * Memastikan scroll berjalan di .table-freeze-container sehingga header kolom tetap freeze/diam.
 */
function syncCompletedTableMobileHeight() {
  const card = document.getElementById('completed-table-card');
  if (!card) return;
  if (window.innerWidth >= 768) {
    card.style.height = '';
    card.style.maxHeight = '';
    return;
  }
  if (state.activeTab !== 'completed') return;

  const nav = document.getElementById('mobile-bottom-nav');
  const navRect = nav ? nav.getBoundingClientRect() : null;
  const bottomLimit = (navRect && navRect.height > 0 && navRect.top > 120)
    ? navRect.top
    : (window.innerHeight - 76);

  const mainEl = document.querySelector('main');
  const mainScrollTop = mainEl ? mainEl.scrollTop : 0;
  const cardRect = card.getBoundingClientRect();
  if (cardRect.width === 0 && cardRect.height === 0) return;

  // Hitung posisi top natural kartu tabel relatif terhadap puncak viewport saat mainEl.scrollTop === 0
  const naturalCardTop = cardRect.top + mainScrollTop;
  const available = Math.floor(bottomLimit - naturalCardTop - 8);
  card.style.height = `${Math.max(290, available)}px`;
}
window.syncCompletedTableMobileHeight = syncCompletedTableMobileHeight;

function renderCompletedTable() {
  const container = document.getElementById('completed-table-container');
  const badge = document.getElementById('completed-total-badge');
  if (!container) return;

  // Koreksi otomatis data riwayat hanya dijalankan 1x per perubahan state.jobHistory (bukan tiap buka tab/klik filter)
  const histArrRef = Array.isArray(state.jobHistory) ? state.jobHistory : [];
  const histLen = histArrRef.length;
  const histFp = `${histLen}|${histLen > 0 ? (histArrRef[0]?.id || histArrRef[0]?.job_id || '') : ''}|${histLen > 0 ? (histArrRef[histLen - 1]?.id || histArrRef[histLen - 1]?.job_id || '') : ''}`;
  if (window._lastCompHistoryRepairFp !== histFp) {
    window._lastCompHistoryRepairFp = histFp;
    if (typeof repairSpecificSugengHistoryJobs === 'function') {
      repairSpecificSugengHistoryJobs();
    }
    if (typeof repairHistoryPlannedShift === 'function') {
      repairHistoryPlannedShift();
    }
  }

  const isAdmin = isAdminOrPlanner();
  const userRole = String(state.currentUser?.role || '').toLowerCase().trim();
  const userJabatan = String(state.currentUser?.jabatan || '').toLowerCase().trim();
  const isBaseControl = ['basecontrol', 'base_control', 'bsc'].includes(userRole);
  const isTrack = ['track', 'tim_track'].includes(userRole);
  const isGl = ['gl', 'group_leader'].includes(userRole);
  const isCmc = (userRole === 'cmc');
  const canViewAll = (isAdmin || isBaseControl || isTrack || isCmc || isGl);
  const isWt = (!canViewAll && (userRole === 'mp_wt' || userRole === 'washingman' || userJabatan.includes('wash') || userJabatan.includes('water') || userJabatan.includes('cuci') || state.currentUser?.nrp === 'wm'));
  const isLt = (!canViewAll && !isWt && userRole !== 'user');

  renderCompletedCategories();

  // Ambil filter rentang tanggal (Dari & Sampai) - Default: Tanggal Hari Ini
  const today = (typeof getEffectiveTodayString === 'function') ? getEffectiveTodayString() : new Date().toISOString().split('T')[0];
  const compStartDateInput = document.getElementById('comp-filter-start-date');
  const compEndDateInput = document.getElementById('comp-filter-end-date');
  const isCompPending = (typeof isFilterGroupPending === 'function') && isFilterGroupPending('completed');
  if (!isCompPending) {
    if (compStartDateInput && !compStartDateInput.value) {
      compStartDateInput.value = state.completedFilterStartDate || today;
    }
    if (compEndDateInput && !compEndDateInput.value) {
      compEndDateInput.value = state.completedFilterEndDate || compStartDateInput?.value || today;
    }
  }
  const startDate = (typeof getEffectiveFilterValue === 'function')
    ? getEffectiveFilterValue('completed', 'comp-filter-start-date', state.completedFilterStartDate || today)
    : (compStartDateInput ? compStartDateInput.value : (state.completedFilterStartDate || today));
  const endDate = (typeof getEffectiveFilterValue === 'function')
    ? getEffectiveFilterValue('completed', 'comp-filter-end-date', state.completedFilterEndDate || startDate)
    : (compEndDateInput ? compEndDateInput.value : (state.completedFilterEndDate || startDate));
  if (!isCompPending && typeof captureAppliedFilterSnapshot === 'function') {
    captureAppliedFilterSnapshot('completed');
  }

  // LAZY LOADING ON-DEMAND UNTUK RIWAYAT SELESAI (Hot-Window 14 Hari + Arsip On-Demand)
  const searchVal = (document.getElementById('comp-search-input')?.value || '').toLowerCase().trim();
  if (!searchVal && window._compArchiveSearchBypassKey) {
    window._compArchiveSearchBypassKey = '';
  }
  const compRangeKey = `${startDate}|${endDate}`;
  const isCompSearchBypass = Boolean(searchVal && window._compArchiveSearchBypassKey === compRangeKey);
  const isCompHistCovered = (typeof window.isHistoryRangeCovered === 'function')
    ? window.isHistoryRangeCovered(startDate, endDate)
    : Boolean(window._hasLoadedJobHistory);
  const _compLastAuto = state._compLastAutoFetch;
  const _compOnCooldown = Boolean(_compLastAuto && _compLastAuto.key === compRangeKey && (Date.now() - _compLastAuto.ts < 15000));
  if (state.supabaseClient && !isCompHistCovered && !isCompSearchBypass && !_compOnCooldown) {
    showTableLazyLoading(container, 'Memuat data Riwayat Selesai dari Cloud Supabase...', 'emerald');
    if (!state._compHistFetchInFlight || state._compHistFetchInFlight.key !== compRangeKey || (Date.now() - state._compHistFetchInFlight.ts > 15000)) {
      state._compHistFetchInFlight = { key: compRangeKey, ts: Date.now() };
      state._compLastAutoFetch = { key: compRangeKey, ts: Date.now() };
      loadJobHistoryFromSupabase(false, startDate, endDate).finally(() => {
        state._compHistFetchInFlight = null;
        if (state.activeTab === 'completed') renderCompletedTable();
      });
    }
    return;
  }
  state.completedFilterStartDate = startDate;
  state.completedFilterEndDate = endDate;
  state.completedFilterDate = startDate;
  if (window.updateCompDateClearBtn) updateCompDateClearBtn();

  const shiftFilter = (typeof getEffectiveFilterValue === 'function')
    ? getEffectiveFilterValue('completed', 'comp-filter-shift', 'ALL')
    : (document.getElementById('comp-filter-shift')?.value || 'ALL');
  const clusterFilter = (typeof getEffectiveFilterValue === 'function')
    ? getEffectiveFilterValue('completed', 'comp-filter-cluster', 'ALL')
    : (document.getElementById('comp-filter-cluster')?.value || 'ALL');
  const cat = (typeof getEffectiveFilterValue === 'function')
    ? getEffectiveFilterValue('completed', 'comp-filter-category', state.completedCategory || 'all')
    : state.completedCategory;

  const isCompletedFilter = j => {
    const s = String(j.status || '').toLowerCase().trim();
    // Tampilkan SEMUA unit yang sudah di-action (ACH, SERVICE, BD, NON-ACH, CANCEL) di semua akses
    return ['ach', 'achieved', 'done', 'service', 'bd', 'breakdown', 'parkir', 'non_ach', 'non-ach', 'cancel', 'cancelled'].includes(s) ||
      (j.status_final !== undefined && j.status_final !== null && String(j.status_final).trim() !== '');
  };

  let allCompleted = [];
  if (canViewAll) {
    // Admin & Base Control: Menampilkan seluruh riwayat lengkap (Lube Truck, Water Truck, Job Request)
    allCompleted = [
      ...(state.lubetruckState?.jobs || []).filter(isCompletedFilter),
      ...(state.unscheduledLtJobs || []).filter(isCompletedFilter),
      ...(state.watertruckState?.jobs || []).filter(isCompletedFilter),
      ...(state.unscheduledWtJobs || []).filter(isCompletedFilter)
    ];
  } else if (isWt) {
    allCompleted = [
      ...(state.watertruckState?.jobs || []).filter(isCompletedFilter),
      ...(state.unscheduledWtJobs || []).filter(isCompletedFilter)
    ];
  } else if (userRole === 'user') {
    const currentNrp = state.currentUser?.nrp || '';
    const currentNama = (state.currentUser?.nama || '').toLowerCase();

    const myLtOrders = (state.unscheduledLtJobs || []).filter(j =>
      (j.createdByRole === 'user') ||
      (j.createdByNrp && j.createdByNrp === currentNrp) ||
      (j.namaPemesan && currentNama && j.namaPemesan.toLowerCase().includes(currentNama))
    );
    const myWtOrders = (state.unscheduledWtJobs || []).filter(j =>
      (j.createdByRole === 'user') ||
      (j.createdByNrp && j.createdByNrp === currentNrp) ||
      (j.namaPemesan && currentNama && j.namaPemesan.toLowerCase().includes(currentNama))
    );
    const doneLtJobs = (state.lubetruckState?.jobs || []).filter(isCompletedFilter);
    const doneWtJobs = (state.watertruckState?.jobs || []).filter(isCompletedFilter);

    allCompleted = [
      ...myLtOrders,
      ...myWtOrders,
      ...doneLtJobs,
      ...doneWtJobs
    ];
  } else {
    // Oilman (mp_oil / lubeman): HANYA Lube Truck, TANPA Water Truck
    allCompleted = [
      ...(state.lubetruckState?.jobs || []).filter(j => isCompletedFilter(j) && !isJobWaterTruck(j)),
      ...(state.unscheduledLtJobs || []).filter(j => isCompletedFilter(j) && !isJobWaterTruck(j))
    ];
  }

  // Gabungkan rekaman riwayat snapshot terkunci dari state.jobHistory
  if (Array.isArray(state.jobHistory) && state.jobHistory.length > 0) {
    const existingJobMap = new Map();
    allCompleted.forEach(j => {
      if (j.id) existingJobMap.set(String(j.id), j);
      if (j.job_id) existingJobMap.set(String(j.job_id), j);
      if (j.noId && j.noId !== '-') existingJobMap.set(String(j.noId), j);
      if (j.no_id && j.no_id !== '-') existingJobMap.set(String(j.no_id), j);
      const isWtJob = (typeof isJobWaterTruck === 'function') ? isJobWaterTruck(j) : false;
      const round = isWtJob ? ((typeof getJobWashingRound === 'function') ? getJobWashingRound(j) : (parseInt(j.washingRound || j.washing_round || 1, 10))) : 0;
      const roundSuffix = (isWtJob && round) ? `_W${round}` : '';
      const uKey = `${String(j.noLambung || j.no_lambung || '').trim().toUpperCase()}_${j.tanggalRealisasi || j.tanggal || ''}_${j.shift || 1}_${String(j.cat || '').toLowerCase().trim()}${roundSuffix}`;
      if (uKey) existingJobMap.set(uKey, j);
    });

    state.jobHistory.forEach(h => {
      const hid = String(h.job_id || h.no_id || h.id || '');
      if (!hid) return;
      const isWtHist = (typeof isJobWaterTruck === 'function') ? isJobWaterTruck(h) : false;
      if (isWt && !isWtHist) return;
      if (isLt && isWtHist) return;
      const hRound = isWtHist ? ((typeof getJobWashingRound === 'function') ? getJobWashingRound(h) : (parseInt(h.washing_round || h.washingRound || 1, 10))) : 0;
      const hRoundSuffix = (isWtHist && hRound) ? `_W${hRound}` : '';
      const hPlannedShift = (typeof getCompletedJobPlannedShift === 'function') ? getCompletedJobPlannedShift(h) : parseInt(h.shift_rencana || h.shift || 1, 10);
      const hUnitKey = `${String(h.no_lambung || '').trim().toUpperCase()}_${h.tanggal_eksekusi || h.tanggal_rencana || ''}_${hPlannedShift}_${String(h.cat || '').toLowerCase().trim()}${hRoundSuffix}`;
      let ex = existingJobMap.get(hid) || existingJobMap.get(String(h.no_id || '')) || existingJobMap.get(String(h.job_id || '')) || existingJobMap.get(hUnitKey);

      // PENGAMAN MUTLAK: Jika record Water Truck memiliki putaran cuci (round) berbeda, JANGAN campur aduk ex dengan h!
      if (ex && isWtHist) {
        const exRound = (typeof getJobWashingRound === 'function') ? getJobWashingRound(ex) : (parseInt(ex.washingRound || ex.washing_round || 1, 10) || 1);
        if (hRound && exRound && hRound !== exRound) {
          ex = null;
        }
      }

      // PENGAMAN MUTLAK: Pencocokan hanya boleh jika shift-nya selaras (Shift 2 DILARANG menimpa Shift 1!)
      const exPlannedShift = ex ? ((typeof getCompletedJobPlannedShift === 'function') ? getCompletedJobPlannedShift(ex) : parseInt(ex.shift || ex.shift_rencana || 1, 10)) : null;
      const isShiftMatched = !ex || !hPlannedShift || !exPlannedShift || String(exPlannedShift) === String(hPlannedShift);

      if (ex && isShiftMatched) {
        const isExAch = ['achieved', 'done', 'service', 'breakdown', 'parkir'].includes(String(ex.status_final || ex.status || '').toLowerCase());
        const isHAch = ['achieved', 'done', 'service', 'breakdown', 'parkir'].includes(String(h.status_final || '').toLowerCase());

        // ATURAN STATUS EMAS: Jika record history h berstatus ACHIEVED/SERVICE, tetapi ex berstatus NON_ACH:
        // Status ex WAJIB DIPROMOSIKAN ke status h (ACHIEVED/SERVICE) dan alasan kendala NON-ACH dihapus!
        if (isHAch && !isExAch) {
          ex.status = String(h.status_final || 'achieved').toLowerCase();
          ex.status_final = h.status_final;
          const rawHKet = h.keterangan || 'Nihil / Lancar sesuai SOP';
          ex.keterangan = (typeof formatTopUpAchKeterangan === 'function') ? formatTopUpAchKeterangan(h, rawHKet) : rawHKet;
          ex.alasanNonAch = '';
          ex.id = h.job_id || h.id;
          ex.noId = h.no_id || (typeof getJobNoId === 'function' ? getJobNoId(h) : hid);
        }

        // Perkaya jam pelaksanaan, timestamp, HM & durasi dari job_history jika di job aktif masih kosong
        if ((!ex.created_at || ex.created_at === '-') && h.created_at) ex.created_at = h.created_at;
        if ((!ex.jamStart || ex.jamStart === '-') && h.jam_start) ex.jamStart = h.jam_start;
        if ((!ex.jamEnd || ex.jamEnd === '-') && h.jam_end) ex.jamEnd = h.jam_end;
        if ((ex.durasi === null || ex.durasi === undefined || ex.durasi === '' || ex.durasi === '-') && h.durasi) ex.durasi = h.durasi;
        if ((!ex.hmStart || ex.hmStart === '-') && (h.hm_start || h.hm_stop)) ex.hmStart = h.hm_start || h.hm_stop;
        if ((!ex.hmEnd || ex.hmEnd === '-') && (h.hm_end || h.hm_ready)) ex.hmEnd = h.hm_end || h.hm_ready;
        if ((!ex.hmStop || ex.hmStop === '-') && (h.hm_stop || h.hm_start)) ex.hmStop = h.hm_stop || h.hm_start;
        if ((!ex.hmReady || ex.hmReady === '-') && (h.hm_ready || h.hm_end)) ex.hmReady = h.hm_ready || h.hm_end;
        if (!ex.adaOperator && h.ada_operator) ex.adaOperator = h.ada_operator;
        if (!ex.unitTurun && h.unit_turun) ex.unitTurun = h.unit_turun;
        if (!ex.unitSwing && h.unit_swing) ex.unitSwing = h.unit_swing;
        if ((!ex.fotos || ex.fotos.length === 0) && Array.isArray(h.fotos) && h.fotos.length > 0) ex.fotos = h.fotos;
        if (!ex.tanggalRealisasi && h.tanggal_eksekusi) ex.tanggalRealisasi = h.tanggal_eksekusi;
        if (!ex.noId && h.no_id) ex.noId = h.no_id;
        if (h.armada_unit && h.armada_unit !== '-') {
          ex.armada = h.armada_unit;
          ex.armada_unit = h.armada_unit;
          ex.ltUnit = h.armada_unit;
          ex.wtUnit = h.armada_unit;
        }
        if (h.opt_name && h.opt_name !== '-') {
          ex.opt = h.opt_name;
          ex.opt_name = h.opt_name;
        }
        if (h.mp1 && h.mp1 !== '-') ex.mp1 = h.mp1;
        if (h.mp2 && h.mp2 !== '-') ex.mp2 = h.mp2;
        existingJobMap.set(hid, ex);
        existingJobMap.set(hUnitKey, ex);
      } else if (!ex) {
        const finalNoId = h.no_id || (typeof getJobNoId === 'function' ? getJobNoId(h) : hid);
        const newJob = {
          id: h.job_id || h.id,
          noId: finalNoId,
          noLambung: h.no_lambung,
          typeUnit: h.type_unit,
          cat: h.cat,
          washingRound: hRound || 1,
          washing_round: hRound || 1,
          tanggal: h.tanggal_rencana,
          tanggalRealisasi: h.tanggal_eksekusi,
          shift: hPlannedShift,
          shift_rencana: hPlannedShift,
          originalShift: hPlannedShift,
          waktu: h.waktu_rencana,
          cluster: h.cluster,
          lokasi: h.lokasi,
          armada: h.armada_unit,
          ltUnit: h.armada_unit,
          wtUnit: h.armada_unit,
          armada_unit: h.armada_unit,
          opt: h.opt_name,
          mp1: h.mp1,
          mp2: h.mp2,
          created_at: h.created_at,
          jamStart: h.jam_start,
          jamEnd: h.jam_end,
          durasi: h.durasi,
          hmStart: h.hm_start || h.hm_stop || (h.snapshot_data ? (h.snapshot_data.hmStart || h.snapshot_data.hmStop || h.snapshot_data.hm_start || h.snapshot_data.hm_stop) : null),
          hmEnd: h.hm_end || h.hm_ready || (h.snapshot_data ? (h.snapshot_data.hmEnd || h.snapshot_data.hmReady || h.snapshot_data.hm_end || h.snapshot_data.hm_ready) : null),
          hmStop: h.hm_stop || h.hm_start || (h.snapshot_data ? (h.snapshot_data.hmStop || h.snapshot_data.hmStart) : null),
          hmReady: h.hm_ready || h.hm_end || (h.snapshot_data ? (h.snapshot_data.hmReady || h.snapshot_data.hmEnd) : null),
          adaOperator: h.ada_operator || (h.snapshot_data ? (h.snapshot_data.adaOperator || h.snapshot_data.ada_operator) : 'Ya'),
          unitTurun: h.unit_turun || (h.snapshot_data ? (h.snapshot_data.unitTurun || h.snapshot_data.unit_turun) : 'Ya'),
          unitSwing: h.unit_swing || (h.snapshot_data ? (h.snapshot_data.unitSwing || h.snapshot_data.unit_swing) : 'Ya'),
          status: String(h.status_final || '').toLowerCase(),
          status_final: h.status_final,
          keterangan: (typeof formatTopUpAchKeterangan === 'function') ? formatTopUpAchKeterangan(h, h.keterangan) : h.keterangan,
          alasanNonAch: (String(h.status_final || '').toUpperCase() === 'ACHIEVED') ? '' : h.non_ach_reason,
          fotos: Array.isArray(h.fotos) ? h.fotos : []
        };
        allCompleted.push(newJob);
        existingJobMap.set(hid, newJob);
        if (newJob.id) existingJobMap.set(String(newJob.id), newJob);
        if (newJob.noId) existingJobMap.set(String(newJob.noId), newJob);
        existingJobMap.set(hUnitKey, newJob);
      }
    });
  }

  // PRIORITAS STATUS EMAS SEBELUM DEDUPLIKASI:
  // Pastikan status ACHIEVED / SERVICE selalu berada di urutan teratas sebelum deduplikasi
  allCompleted.sort((a, b) => {
    const getRank = item => {
      const s = String(item.status_final || item.status || '').toLowerCase();
      if (['achieved', 'done'].includes(s)) return 100;
      if (['service', 'breakdown', 'parkir'].includes(s)) return 80;
      if (['non_ach', 'non-ach', 'cancel', 'cancelled'].includes(s)) return 10;
      return 50;
    };
    return getRank(b) - getRank(a);
  });

  // Deduplikasi Mutlak: Pastikan setiap unit per shift rencana, kategori, dan putaran cuci muncul tepat 1 baris
  const seenCompletedKeys = new Set();
  allCompleted = allCompleted.filter(j => {
    const isWtJob = (typeof isJobWaterTruck === 'function') ? isJobWaterTruck(j) : false;
    const round = isWtJob ? ((typeof getJobWashingRound === 'function') ? getJobWashingRound(j) : (parseInt(j.washingRound || j.washing_round || 1, 10))) : 0;
    const roundSuffix = (isWtJob && round) ? `_W${round}` : '';
    const rawDateForDedup = j.tanggal || j.tanggal_rencana || j.planDate || j.tanggalRealisasi || '';
    const jPlannedShift = (typeof getCompletedJobPlannedShift === 'function') ? getCompletedJobPlannedShift(j) : parseInt(j.shift || j.shift_rencana || 1, 10);
    const uKey = `${String(j.noLambung || j.no_lambung || '').trim().toUpperCase()}_${rawDateForDedup}_${jPlannedShift}_${String(j.cat || '').toLowerCase().trim()}${roundSuffix}`;
    if (seenCompletedKeys.has(uKey)) return false;
    seenCompletedKeys.add(uKey);
    return true;
  });

  // Akses Washingman (mp_wt): HANYA riwayat Water Truck, tanpa SCH/Job Request Lubetruck
  if (isWt) {
    allCompleted = allCompleted.filter(j => (typeof isJobWaterTruck === 'function') ? isJobWaterTruck(j) : false);
  } else if (isLt) {
    // Akses Oilman (mp_oil): HANYA riwayat Lubetruck, tanpa SCH/Job Request Water Truck
    allCompleted = allCompleted.filter(j => (typeof isJobWaterTruck === 'function') ? !isJobWaterTruck(j) : true);
  }

  // Pastikan fallback tanggalRealisasi ada jika belum terisi
  allCompleted.forEach(j => {
    if (!j.tanggalRealisasi) {
      j.tanggalRealisasi = j.tanggal || getEffectiveTodayString();
    }
  });

  // FILTER RENTANG TANGGAL: Mutlak diambil dari tanggal kolom waktu (jadwal/rencana), BUKAN dari realisasi atau timestamp
  const normStart = startDate ? normalizeDateStr(startDate) : '';
  const normEnd = endDate ? normalizeDateStr(endDate) : '';

  if (normStart || normEnd) {
    allCompleted = allCompleted.filter(j => {
      // Tanggal kolom waktu (jadwal/rencana) diutamakan
      const rawDate = j.tanggal || j.tanggal_rencana || j.planDate || '';
      const fallbackDate = rawDate || j.tanggalRealisasi || j.tanggal_eksekusi || '';
      const jobDate = normalizeDateStr(String(fallbackDate).split('T')[0]);
      if (!jobDate) return false;
      if (normStart && jobDate < normStart) return false;
      if (normEnd && jobDate > normEnd) return false;
      return true;
    });
  }

  const totalAch = allCompleted.filter(j => isAchLikeStatus(j)).length;
  const totalNonAch = allCompleted.filter(j => j.status === 'non_ach').length;

  if (badge) {
    let dateSuffix = '';
    if (startDate && endDate && startDate === endDate) {
      dateSuffix = ` • ${formatDisplayDate(startDate)}`;
    } else if (startDate && endDate) {
      dateSuffix = ` • ${formatDisplayDate(startDate)} s/d ${formatDisplayDate(endDate)}`;
    } else if (startDate) {
      dateSuffix = ` • Dari ${formatDisplayDate(startDate)}`;
    }
    badge.textContent = `Total Riwayat: ${allCompleted.length} Unit (${totalAch} ACH • ${totalNonAch} Non-ACH${dateSuffix})`;
    if (isWt) {
      badge.className = 'px-3 py-1.5 rounded-xl bg-cyan-50 border border-cyan-200 text-cyan-800 font-extrabold text-xs shadow-2xs';
    } else {
      badge.className = 'px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 font-extrabold text-xs shadow-2xs';
    }
  }

  let filtered = allCompleted;
  if (cat && cat !== 'all') {
    filtered = filtered.filter(j => {
      const normCat = (typeof getJobNormalizedCategory === 'function') ? getJobNormalizedCategory(j) : (j.cat || '');
      // Penggabungan Washing ROM ke Washing Coal di Main Filter sesuai instruksi pengguna
      if (cat === 'coal') {
        return normCat === 'coal' || normCat === 'rom';
      }
      return normCat === cat;
    });
  }

  if (shiftFilter !== 'ALL') {
    filtered = filtered.filter(j => {
      const s = (typeof getCompletedJobPlannedShift === 'function') ? getCompletedJobPlannedShift(j) : parseInt(j.shift || j.shift_rencana || 1, 10);
      return String(s) === String(shiftFilter);
    });
  }
  if (clusterFilter !== 'ALL') {
    filtered = filtered.filter(j => isClusterMatchFilter(j.cluster, clusterFilter, j.lokasi));
  }

  if (searchVal) {
    const normQ = (typeof normalizeJobSearchQuery === 'function') ? normalizeJobSearchQuery(searchVal) : searchVal;
    filtered = filtered.filter(j =>
      (typeof matchesRiwayatOpportunitySearch === 'function' && matchesRiwayatOpportunitySearch(j, searchVal)) ||
      (typeof matchesJobNoIdSearch === 'function' && matchesJobNoIdSearch(j, searchVal)) ||
      (typeof getJobNoId === 'function' && getJobNoId(j).toLowerCase().includes(normQ)) ||
      (typeof getJobSchLabel === 'function' && getJobSchLabel(j).toLowerCase().includes(searchVal)) ||
      (typeof getJobTypeCode === 'function' && getJobTypeCode(j).toLowerCase().includes(searchVal)) ||
      (j.noLambung && j.noLambung.toLowerCase().includes(searchVal)) ||
      (j.lokasi && j.lokasi.toLowerCase().includes(searchVal)) ||
      (j.typeUnit && j.typeUnit.toLowerCase().includes(searchVal)) ||
      (j.opt && j.opt.toLowerCase().includes(searchVal)) ||
      (j.mp1 && j.mp1.toLowerCase().includes(searchVal)) ||
      (j.mp2 && j.mp2.toLowerCase().includes(searchVal)) ||
      (j.ltUnit && j.ltUnit.toLowerCase().includes(searchVal)) ||
      (j.keterangan && j.keterangan.toLowerCase().includes(searchVal))
    );
  }

  // Logika sorting di semua kolom (Tri-state: Klik 1 = Arah A, Klik 2 = Arah B, Klik 3 = Reset ke default)
  if (state.completedSort && state.completedSort.column) {
    const sortCol = state.completedSort.column;
    const sortDir = state.completedSort.direction === 'desc' ? -1 : 1;

    filtered.sort((a, b) => {
      let cmp = 0;
      switch (sortCol) {
        case 'timestamp': {
          const timeA = a.created_at ? new Date(a.created_at).getTime() : ((typeof getCompletedJobSortTime === 'function') ? getCompletedJobSortTime(a) : 0);
          const timeB = b.created_at ? new Date(b.created_at).getTime() : ((typeof getCompletedJobSortTime === 'function') ? getCompletedJobSortTime(b) : 0);
          cmp = sortDir * (timeA - timeB);
          break;
        }
        case 'hmUnit': {
          const hmA = parseFloat(a.hmStart || a.hm_start || a.hmStop || a.hm_stop || 0);
          const hmB = parseFloat(b.hmStart || b.hm_start || b.hmStop || b.hm_stop || 0);
          cmp = sortDir * (hmA - hmB);
          break;
        }
        case 'sch': {
          const codeA = (typeof getJobTypeCode === 'function') ? getJobTypeCode(a) : ((typeof getJobSchLabel === 'function') ? getJobSchLabel(a) : (a.cat || ''));
          const codeB = (typeof getJobTypeCode === 'function') ? getJobTypeCode(b) : ((typeof getJobSchLabel === 'function') ? getJobSchLabel(b) : (b.cat || ''));
          cmp = sortDir * codeA.localeCompare(codeB);
          break;
        }
        case 'noId': {
          const valA = (typeof getJobNoId === 'function') ? getJobNoId(a) : String(a.id || '');
          const valB = (typeof getJobNoId === 'function') ? getJobNoId(b) : String(b.id || '');
          cmp = sortDir * valA.localeCompare(valB);
          break;
        }
        case 'waktu': {
          const dateA = (typeof normalizeDateStr === 'function') ? normalizeDateStr(a.tanggal || a.tanggal_rencana || a.planDate || a.tanggalRealisasi) : (a.tanggal || '');
          const dateB = (typeof normalizeDateStr === 'function') ? normalizeDateStr(b.tanggal || b.tanggal_rencana || b.planDate || b.tanggalRealisasi) : (b.tanggal || '');
          const valA = dateA + ' ' + (a.waktu || '');
          const valB = dateB + ' ' + (b.waktu || '');
          cmp = sortDir * valA.localeCompare(valB);
          break;
        }
        case 'shift': {
          const valA = (typeof getCompletedJobPlannedShift === 'function') ? getCompletedJobPlannedShift(a) : parseInt(a.shift || a.shift_rencana || 1, 10);
          const valB = (typeof getCompletedJobPlannedShift === 'function') ? getCompletedJobPlannedShift(b) : parseInt(b.shift || b.shift_rencana || 1, 10);
          cmp = sortDir * (valA - valB);
          break;
        }
        case 'unit': {
          const valA = (a.noLambung || '').toUpperCase();
          const valB = (b.noLambung || '').toUpperCase();
          cmp = sortDir * valA.localeCompare(valB, undefined, { numeric: true });
          break;
        }
        case 'cluster': {
          const valA = (a.cluster || '') + ' ' + (a.lokasi || '');
          const valB = (b.cluster || '') + ' ' + (b.lokasi || '');
          cmp = sortDir * valA.localeCompare(valB);
          break;
        }
        case 'armada': {
          const valA = (a.armada || a.ltUnit || a.wtUnit || '').toUpperCase();
          const valB = (b.armada || b.ltUnit || b.wtUnit || '').toUpperCase();
          cmp = sortDir * valA.localeCompare(valB, undefined, { numeric: true });
          break;
        }
        case 'personil': {
          const valA = (a.opt || a.mp1 || a.mp2 || '').toLowerCase();
          const valB = (b.opt || b.mp1 || b.mp2 || '').toLowerCase();
          cmp = sortDir * valA.localeCompare(valB);
          break;
        }
        case 'realisasi': {
          const timeA = (typeof getCompletedJobSortTime === 'function') ? getCompletedJobSortTime(a) : 0;
          const timeB = (typeof getCompletedJobSortTime === 'function') ? getCompletedJobSortTime(b) : 0;
          if (timeA !== timeB) {
            cmp = sortDir * (timeA - timeB);
          } else {
            const valA = String(a.noId || a.id || '');
            const valB = String(b.noId || b.id || '');
            cmp = sortDir * valA.localeCompare(valB);
          }
          break;
        }
        case 'durasi': {
          const durA = (a.durasi !== null && a.durasi !== undefined) ? parseFloat(a.durasi) : -1;
          const durB = (b.durasi !== null && b.durasi !== undefined) ? parseFloat(b.durasi) : -1;
          cmp = sortDir * (durA - durB);
          break;
        }
        case 'status': {
          const valA = (a.status || '').toLowerCase();
          const valB = (b.status || '').toLowerCase();
          cmp = sortDir * valA.localeCompare(valB);
          break;
        }
        default:
          cmp = 0;
          break;
      }

      if (cmp !== 0) return cmp;
      // Tie-breaker: Jika nilai kolom sama, tempatkan data masuk terbaru di paling atas
      const tA = (typeof getCompletedJobSortTime === 'function') ? getCompletedJobSortTime(a) : 0;
      const tB = (typeof getCompletedJobSortTime === 'function') ? getCompletedJobSortTime(b) : 0;
      return tB - tA;
    });
  } else {
    // Default Urutan Awal (Reset Sortir): Waktu data masuk/selesai paling baru di atas
    filtered.sort((a, b) => {
      const tA = (typeof getCompletedJobSortTime === 'function') ? getCompletedJobSortTime(a) : 0;
      const tB = (typeof getCompletedJobSortTime === 'function') ? getCompletedJobSortTime(b) : 0;
      return tB - tA;
    });
  }

  // Reset ke halaman 1 jika filter tanggal, shift, cluster, kategori, atau kata kunci berubah
  const currentFilterKey = `${normStart}|${normEnd}|${shiftFilter}|${clusterFilter}|${cat}|${searchVal}`;
  if (state._lastCompFilterKey !== currentFilterKey) {
    state._lastCompFilterKey = currentFilterKey;
    state.completedPage = 1;
  }

  state._lastFilteredCompletedIds = filtered.map(j => String(j.id));
  state._lastFilteredCompletedJobs = filtered;

  // Paginasi Riwayat Selesai (Dibatasi 100 per halaman sesuai permintaan agar ringan dan super cepat)
  state.completedPageSize = state.completedPageSize || 100;
  state.completedPage = state.completedPage || 1;

  const pageSize = state.completedPageSize === 'ALL' ? filtered.length : (parseInt(state.completedPageSize, 10) || 100);
  const totalPages = Math.ceil(filtered.length / pageSize) || 1;
  if (state.completedPage > totalPages) state.completedPage = totalPages;
  if (state.completedPage < 1) state.completedPage = 1;

  const startIndex = (state.completedPage - 1) * pageSize;
  const endIndex = Math.min(startIndex + pageSize, filtered.length);
  const pagedList = filtered.slice(startIndex, endIndex);
  state._lastPagedCompletedIds = pagedList.map(j => String(j.id));

  container.innerHTML = `
    <div id="completed-table-card" class="bg-white rounded-2xl md:rounded-b-none md:border-b-0 border border-slate-200/80 shadow-2xs flex flex-col overflow-hidden h-[calc(100dvh-335px)] min-h-[290px] md:h-[calc(100vh-114px)] md:min-h-[calc(100vh-114px)]">
      <!-- Area Scroll Tabel dengan Sticky Header (Mengisi Penuh Layar Bawah) -->
      <div class="flex-1 min-h-0 overflow-y-auto overflow-x-auto table-freeze-container" style="max-height: none !important; border-radius: 0 !important;">
        <table class="w-full table-fixed text-left text-xs">
          <thead class="sticky top-0 bg-slate-100 text-slate-700 uppercase text-[8.5px] md:text-[9.5px] tracking-wider border-b border-slate-200 font-semibold select-none z-20">
          <tr>
            ${state.isCompSelectMode ? `
              <th class="py-2 px-1 w-[7%] md:w-[3%] text-center align-middle select-none" title="Pilih Semua yang Tampil">
                <input type="checkbox" id="comp-check-all" onchange="toggleSelectAllCompletedCheckboxes(this.checked)"
                  class="rounded text-rose-600 focus:ring-rose-500 cursor-pointer w-3.5 h-3.5">
              </th>
            ` : ''}
            <th onclick="sortCompletedBy('noId')" class="hidden md:table-cell py-2 px-1.5 text-left align-middle ${state.isCompSelectMode ? (isWt ? 'md:w-[8.5%]' : 'md:w-[9.5%]') : (isWt ? 'md:w-[9%]' : 'md:w-[9.5%]')} cursor-pointer group hover:bg-slate-100 transition" title="Urutkan berdasarkan No ID Unik">
              <div class="flex items-center justify-start space-x-1">
                <span>NO ID</span>
                ${renderCompletedSortIcon('noId')}
              </div>
            </th>
            <th onclick="sortCompletedBy('timestamp')" class="hidden md:table-cell py-2 px-1.5 ${state.isCompSelectMode ? (isWt ? 'md:w-[7%]' : 'md:w-[7.5%]') : (isWt ? 'md:w-[7%]' : 'md:w-[7.5%]')} text-left align-middle cursor-pointer group hover:bg-slate-100 transition" title="Urutkan berdasarkan Waktu Submit / Input Riwayat">
              <div class="flex items-center justify-start space-x-1">
                <span>TIMESTAMP</span>
                ${renderCompletedSortIcon('timestamp')}
              </div>
            </th>
            <th onclick="sortCompletedBy('sch')" class="py-2 px-1.5 sm:px-2 ${state.isCompSelectMode ? (isWt ? 'w-[14%] md:w-[5%]' : 'w-[15%] md:w-[5%]') : (isWt ? 'w-[14%] md:w-[5%]' : 'w-[15%] md:w-[5%]')} text-left align-middle cursor-pointer group hover:bg-slate-100 transition border-r border-slate-200/50 md:border-r-0" title="Urutkan berdasarkan Type Job">
              <div class="flex items-center justify-between sm:justify-start space-x-1 leading-tight">
                <span class="leading-tight text-[8px] md:text-[9.5px] font-bold">TYPE<br class="md:hidden">JOB</span>
                <span class="shrink-0">${renderCompletedSortIcon('sch')}</span>
              </div>
            </th>
            <th onclick="sortCompletedBy('waktu')" class="hidden md:table-cell py-2 px-1.5 ${state.isCompSelectMode ? (isWt ? 'md:w-[7%]' : 'md:w-[7%]') : (isWt ? 'md:w-[7%]' : 'md:w-[7.5%]')} text-left align-middle cursor-pointer group hover:bg-slate-100 transition" title="Urutkan berdasarkan Waktu Rencana">
              <div class="flex items-center justify-start space-x-1">
                <span>WAKTU</span>
                ${renderCompletedSortIcon('waktu')}
              </div>
            </th>
            <th onclick="sortCompletedBy('shift')" class="hidden md:table-cell py-2 px-1.5 ${state.isCompSelectMode ? (isWt ? 'md:w-[4.5%]' : 'md:w-[4.5%]') : (isWt ? 'md:w-[4.5%]' : 'md:w-[5%]')} text-center align-middle cursor-pointer group hover:bg-slate-100 transition whitespace-nowrap" title="Urutkan berdasarkan Shift">
              <div class="flex items-center justify-center space-x-1 whitespace-nowrap">
                <span>SHIFT</span>
                ${renderCompletedSortIcon('shift')}
              </div>
            </th>
            <th onclick="sortCompletedBy('unit')" class="py-2 px-1.5 sm:px-2 ${state.isCompSelectMode ? (isWt ? 'w-[18%] md:w-[9%]' : 'w-[20%] md:w-[9.5%]') : (isWt ? 'w-[18%] md:w-[9%]' : 'w-[20%] md:w-[10%]')} text-left align-middle cursor-pointer group hover:bg-slate-100 transition" title="Urutkan berdasarkan No Lambung Unit">
              <div class="flex items-center justify-between sm:justify-start space-x-1 leading-tight">
                <span class="md:hidden leading-tight text-[8px] md:text-[9.5px] font-bold">NO UNIT</span>
                <span class="hidden md:inline leading-tight font-semibold">${isAdmin ? 'NO & TYPE UNIT' : 'NO UNIT'}</span>
                <span class="shrink-0">${renderCompletedSortIcon('unit')}</span>
              </div>
            </th>
            <th onclick="sortCompletedBy('cluster')" class="py-2 px-1.5 ${state.isCompSelectMode ? (isWt ? 'w-[21%] md:w-[10.5%]' : 'w-[24%] md:w-[11.5%]') : (isWt ? 'w-[22%] md:w-[11%]' : 'w-[25%] md:w-[12%]')} text-left align-middle cursor-pointer group hover:bg-slate-100 transition" title="Urutkan berdasarkan Cluster & Lokasi Pit">
              <div class="flex items-center justify-start space-x-1">
                <span>CLUSTER & LOKASI</span>
                ${renderCompletedSortIcon('cluster')}
              </div>
            </th>
            <!-- KOLOM REALISASI MODE HP (SETELAH CLUSTER & LOKASI) -->
            <th onclick="sortCompletedBy('realisasi')" class="md:hidden py-2 px-1 w-[20%] text-left align-middle cursor-pointer group hover:bg-slate-100 transition whitespace-nowrap" title="Urutkan berdasarkan Realisasi">
              <div class="flex items-center justify-start space-x-1 whitespace-nowrap">
                <span>REALISASI</span>
                ${renderCompletedSortIcon('realisasi')}
              </div>
            </th>
            <th onclick="sortCompletedBy('armada')" class="hidden sm:table-cell py-2 px-1.5 ${state.isCompSelectMode ? (isWt ? 'w-[13%] md:w-[6%]' : 'w-[14%] md:w-[6.5%]') : (isWt ? 'w-[13%] md:w-[6%]' : 'w-[15%] md:w-[6.5%]')} text-left align-middle cursor-pointer group hover:bg-slate-100 transition" title="Urutkan berdasarkan Armada">
              <div class="flex items-center justify-start space-x-1">
                <span>ARMADA</span>
                ${renderCompletedSortIcon('armada')}
              </div>
            </th>
            <th onclick="sortCompletedBy('personil')" class="hidden md:table-cell py-2 px-1.5 ${state.isCompSelectMode ? (isWt ? 'md:w-[13%]' : 'md:w-[14%]') : (isWt ? 'md:w-[13.5%]' : 'md:w-[15%]')} text-left align-middle cursor-pointer group hover:bg-slate-100 transition" title="Urutkan berdasarkan Personil Petugas">
              <div class="flex items-center justify-start space-x-1">
                <span>PERSONIL</span>
                ${renderCompletedSortIcon('personil')}
              </div>
            </th>
            <th onclick="sortCompletedBy('hmUnit')" class="${isWt ? '' : 'hidden'} md:table-cell py-2 px-1 md:px-1.5 ${state.isCompSelectMode ? (isWt ? 'w-[15%] md:w-[8%]' : 'md:w-[8%]') : (isWt ? 'w-[17%] md:w-[8%]' : 'md:w-[8%]')} text-left align-middle cursor-pointer group hover:bg-slate-100 transition" title="Urutkan berdasarkan Hour Meter (HM) Unit">
              <div class="flex items-center justify-start space-x-1">
                <span>HM UNIT</span>
                ${renderCompletedSortIcon('hmUnit')}
              </div>
            </th>
            <th onclick="sortCompletedBy('realisasi')" class="hidden md:table-cell py-2 px-1.5 ${state.isCompSelectMode ? (isWt ? 'md:w-[9%]' : 'md:w-[11%]') : (isWt ? 'md:w-[9.5%]' : 'md:w-[11.5%]')} text-left align-middle cursor-pointer group hover:bg-slate-100 transition" title="Urutkan berdasarkan Tanggal & Jam Realisasi">
              <div class="flex items-center justify-start space-x-1">
                <span>REALISASI</span>
                ${renderCompletedSortIcon('realisasi')}
              </div>
            </th>
            <th onclick="sortCompletedBy('durasi')" class="hidden md:table-cell py-2 px-1 ${state.isCompSelectMode ? (isWt ? 'md:w-[4.5%]' : 'md:w-[5%]') : (isWt ? 'md:w-[4.5%]' : 'md:w-[5%]')} text-center align-middle cursor-pointer group hover:bg-slate-100 transition" title="Urutkan berdasarkan Durasi Pengerjaan">
              <div class="flex items-center justify-center space-x-1">
                <span>DURASI</span>
                ${renderCompletedSortIcon('durasi')}
              </div>
            </th>
            <th onclick="sortCompletedBy('status')" class="py-2 px-1 ${state.isCompSelectMode ? (isWt ? 'w-[13%] md:w-[5%]' : 'w-[16%] md:w-[5.5%]') : (isWt ? 'w-[17%] md:w-[5%]' : 'w-[20%] md:w-[5.5%]')} text-center align-middle cursor-pointer group hover:bg-slate-100 transition" title="Urutkan berdasarkan Status (ACH / Non-ACH)">
              <div class="flex items-center justify-center space-x-1">
                <span>STATUS</span>
                ${renderCompletedSortIcon('status')}
              </div>
            </th>
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-100 text-slate-700 font-medium"></tbody>
      </table>
    </div>

    <!-- Footer Navigasi & Pagination Riwayat Selesai (Docked di Bagian Bawah Kartu) -->
    <div class="shrink-0 px-3 py-2 sm:px-3.5 sm:py-2.5 bg-slate-50 border-t border-slate-200/90 flex flex-col md:flex-row items-center justify-between gap-2.5 text-xs text-slate-600 select-none z-10 md:rounded-b-none">
      <div class="flex items-center space-x-2 flex-wrap gap-y-1">
        <span id="completed-footer-count" class="font-semibold text-slate-700"></span>
        <span class="text-slate-300">|</span>
        <span class="text-slate-500 font-medium">Per halaman:</span>
        <select id="comp-page-size" onchange="changeCompletedPageSize(this.value)"
          class="px-2 py-1 bg-white border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 focus:outline-none focus:ring-1 focus:ring-brand-500 cursor-pointer shadow-2xs">
          <option value="50" ${pageSize === 50 ? 'selected' : ''}>50 / halaman</option>
          <option value="100" ${pageSize === 100 ? 'selected' : ''}>100 / halaman (Rekomendasi)</option>
          <option value="200" ${pageSize === 200 ? 'selected' : ''}>200 / halaman</option>
          <option value="ALL" ${state.completedPageSize === 'ALL' ? 'selected' : ''}>Semua Data</option>
        </select>
      </div>
      <div id="completed-pagination-controls" class="flex items-center space-x-1 flex-wrap"></div>
    </div>
  </div>
  `;

  const tbody = container.querySelector('tbody');
  if (!tbody) return;
  if (filtered.length === 0) {
    let emptyDateMsg = '';
    if (normStart && normEnd) {
      emptyDateMsg = (normStart === normEnd)
        ? `pada tanggal ${formatDisplayDate(startDate)}`
        : `dari tanggal ${formatDisplayDate(startDate)} s/d ${formatDisplayDate(endDate)}`;
    } else if (normStart) {
      emptyDateMsg = `mulai tanggal ${formatDisplayDate(startDate)}`;
    } else if (normEnd) {
      emptyDateMsg = `sampai tanggal ${formatDisplayDate(endDate)}`;
    }

    const emptyMsg = searchVal
      ? `Tidak ada riwayat pekerjaan yang cocok dengan "${searchVal}"`
      : (emptyDateMsg
        ? `Tidak ada riwayat pekerjaan ${emptyDateMsg}`
        : 'Belum ada riwayat pekerjaan selesai untuk kategori ini');

    const archiveSearchBtnHtml = (searchVal && searchVal.length >= 3 && state.supabaseClient)
      ? `<div class="mt-3"><button type="button" onclick="if(typeof searchArchivedHistoryFromSupabase==='function') searchArchivedHistoryFromSupabase(document.getElementById('comp-search-input')?.value || '', true)" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold not-italic shadow-sm transition-colors cursor-pointer"><i data-lucide="cloud-download" class="w-3.5 h-3.5"></i> Cari di Seluruh Arsip Cloud (&gt; 7 Hari)</button></div>`
      : '';

    tbody.innerHTML = `<tr><td colspan="${(state.isCompSelectMode ? 1 : 0) + 11 + (isAdmin ? 1 : 0)}" class="py-8 text-center text-slate-400 italic text-xs"><div>${emptyMsg}</div>${archiveSearchBtnHtml}</td></tr>`;
    const footerCount = container.querySelector('#completed-footer-count');
    if (footerCount) footerCount.textContent = 'Menampilkan 0 riwayat';
    renderCompletedPagination(0, 1);
    if (typeof syncCompletedTableMobileHeight === 'function') {
      requestAnimationFrame(syncCompletedTableMobileHeight);
    }
    return;
  }

  const compFrag = document.createDocumentFragment();
  pagedList.forEach(job => {
    // Lazy-hydrate foto HANYA untuk baris yang benar-benar tampil di halaman aktif (bukan 2.000 baris di luar halaman)
    if ((!Array.isArray(job.fotos) || job.fotos.length === 0) && (job.job_id || job.id)) {
      try {
        const storedFotosRaw = safeStorage.getItem('SE_JOB_FOTOS_' + (job.job_id || job.id));
        if (storedFotosRaw) {
          const parsedFotos = JSON.parse(storedFotosRaw);
          if (Array.isArray(parsedFotos) && parsedFotos.length > 0) job.fotos = parsedFotos;
        }
      } catch (eFotos) { }
    }
    const unitType = getUnitTypeFromMaster(job.noLambung, job.typeUnit || 'Unit');
    const planDateDisplay = formatDisplayDate(job.tanggal || selectedDate || '2026-10-05');
    const realisasiDateDisplay = formatDisplayDate(job.tanggalRealisasi || job.tanggal || selectedDate || '2026-10-05');

    // Evaluasi armada dan personil akurat tanpa tertimpa string '-'
    let rawArmada = (job.armada && job.armada !== '-') ? job.armada : ((job.wtUnit && job.wtUnit !== '-') ? job.wtUnit : ((job.ltUnit && job.ltUnit !== '-') ? job.ltUnit : ((job.armadaUnit && job.armadaUnit !== '-') ? job.armadaUnit : '')));
    let finalArmada = rawArmada || (typeof resolveJobArmada === 'function' ? resolveJobArmada(job) : '') || '-';
    if ((finalArmada === '-' || !finalArmada || finalArmada.startsWith('--')) && typeof autoResolveJobArmadaAndCrew === 'function') {
      const res = autoResolveJobArmadaAndCrew(job);
      if (res && res.armada && res.armada !== '-') finalArmada = res.armada;
    }
    const isThisJobWt = (finalArmada.startsWith('WT') || job.targetType === 'WT' || ['coal', 'rom', 'non_coal'].includes(job.cat) || String(job.id || '').includes('WT') || job.serviceType === 'watertruck');

    // Personil fallback dari roster armada jika belum tersimpan di job
    const crewFallback = (finalArmada !== '-' && typeof getPersonnelForArmada === 'function')
      ? getPersonnelForArmada(finalArmada, job.cluster, job.shift, job.tanggalRealisasi || job.tanggal)
      : { opt: '-', mp1: '-', mp2: '-' };

    let optDisplay = !isDummyPersonnelName(job.opt) ? job.opt : (!isDummyPersonnelName(crewFallback.opt) ? crewFallback.opt : (job.opt && job.opt !== '-' ? job.opt : '-'));
    let mp1Display = !isDummyPersonnelName(job.mp1) ? job.mp1 : (!isDummyPersonnelName(crewFallback.mp1) ? crewFallback.mp1 : (job.mp1 && job.mp1 !== '-' ? job.mp1 : '-'));
    let mp2Display = !isDummyPersonnelName(job.mp2) ? job.mp2 : (!isDummyPersonnelName(crewFallback.mp2) ? crewFallback.mp2 : (job.mp2 && job.mp2 !== '-' ? job.mp2 : '-'));

    let mpCombined = '-';
    if (mp1Display !== '-' && mp2Display !== '-') {
      mpCombined = `${mp1Display} & ${mp2Display}`;
    } else if (mp1Display !== '-') {
      mpCombined = mp1Display;
    } else if (mp2Display !== '-') {
      mpCombined = mp2Display;
    }

    const isSelected = state.isCompSelectMode && state.selectedCompJobIds && state.selectedCompJobIds.has(String(job.id));
    const oppInfo = (typeof evaluateRiwayatOpportunity === 'function') ? evaluateRiwayatOpportunity(job) : { isOpp: false };
    const oppTooltipEsc = oppInfo.isOpp ? String(oppInfo.tooltip || 'Opportunity').replace(/"/g, '&quot;') : '';
    const oppPillDesktopHtml = oppInfo.isOpp
      ? `<span class="opp-riwayat-pill inline-flex items-center px-1.5 py-[1px] rounded-full bg-blue-600 text-white font-bold text-[7.5px] leading-tight tracking-wide uppercase shrink-0" title="${oppTooltipEsc}">OPP</span>`
      : '';
    const oppPillMobileHtml = oppInfo.isOpp
      ? `<span class="opp-riwayat-pill inline-flex items-center px-1 py-[0.5px] rounded-full bg-blue-600 text-white font-bold text-[6.5px] leading-tight tracking-wide uppercase shrink-0" title="${oppTooltipEsc}">OPP</span>`
      : '';
    const tr = document.createElement('tr');
    tr.className = 'hover:bg-slate-50/80 transition align-middle ' + (isSelected ? 'bg-rose-50/70 border-l-4 border-l-rose-500' : '');
    tr.innerHTML = `
      ${state.isCompSelectMode ? `
        <td class="py-2 px-1 text-center align-middle">
          <input type="checkbox" value="${job.id}" ${isSelected ? 'checked' : ''}
            onchange="toggleCompletedJobSelection('${job.id}', this.checked)"
            class="rounded text-rose-600 focus:ring-rose-500 cursor-pointer w-3.5 h-3.5">
        </td>
      ` : ''}
      <!-- KOLOM 0: NO ID (RATA KIRI TENGAH) -->
      <td class="hidden md:table-cell py-2 px-1.5 text-left align-middle font-mono font-medium text-[8px] lg:text-[8.5px] text-slate-700 select-all tracking-tight leading-tight">
        ${formatJobNoIdDesktopHtml(getJobNoId(job))}
      </td>

      <!-- KOLOM BARU 1: TIMESTAMP (DESKTOP ONLY) -->
      <td class="hidden md:table-cell py-2 px-1.5 text-left align-middle break-words">
        ${renderCompletedTimestampHtml(job)}
      </td>

      <!-- KOLOM 2: TYPE JOB (RATA KIRI TENGAH - WRAP TEXT KE BAWAH) -->
      <td class="py-2 px-1.5 text-left align-middle break-words leading-tight whitespace-normal">
        <span class="md:hidden font-bold text-slate-700 text-[8.5px] leading-tight text-left cursor-pointer break-words block whitespace-normal" onclick="openJobDetailModal('${job.id}')" title="Klik untuk lihat detail">${getJobSchPlainHtml(job)}</span>
        <span class="hidden md:inline font-medium text-slate-700 text-[8.5px] leading-tight text-left break-words whitespace-normal">${getJobSchPlainHtml(job)}</span>
      </td>

      <!-- KOLOM 3: WAKTU (RATA KIRI TENGAH) -->
      <td class="hidden md:table-cell py-2 px-1.5 text-left align-middle text-slate-700 break-words">
        <div class="font-medium text-slate-800 text-[8.5px] leading-tight text-left">${planDateDisplay}</div>
        <div class="text-slate-400 text-[8px] mt-0.5 leading-tight text-left">${job.waktu || '-'}</div>
      </td>

      <!-- KOLOM 3B: SHIFT (SEBELAH KANAN WAKTU - DESKTOP ONLY) -->
      <td class="hidden md:table-cell py-2 px-1.5 text-center align-middle whitespace-nowrap">
        ${renderCompletedShiftHtml(job)}
      </td>

      <!-- KOLOM 4: NO UNIT (RATA KIRI TENGAH) -->
      <td class="py-2 px-1.5 text-left align-middle break-words">
        <button type="button" onclick="openJobDetailModal('${escapeHtml(job.id)}')" class="font-medium text-slate-900 hover:text-emerald-700 text-left cursor-pointer text-[8.5px] md:text-[9px] leading-snug tracking-wide block w-full">
          ${escapeHtml(job.noLambung)}
        </button>
        <span class="hidden md:block text-[8px] text-slate-400 uppercase tracking-tight mt-0.5 text-left">${escapeHtml(unitType)}</span>
      </td>

      <!-- KOLOM 5: CLUSTER & LOKASI (RATA KIRI TENGAH) -->
      <td class="py-2 px-1.5 text-left align-middle break-words">
        <span class="font-medium text-slate-800 text-[8.5px] block leading-tight text-left">${formatClusterLabel(job.cluster)}</span>
        <span class="text-[8px] text-slate-400 uppercase mt-0.5 block leading-tight text-left">${escapeHtml(job.lokasi)}</span>
      </td>

      <!-- KOLOM REALISASI MODE HP (SETELAH CLUSTER & LOKASI) -->
      <td class="md:hidden py-2 px-1 text-left align-middle text-slate-700 break-words">
        <div class="flex items-center gap-1 flex-wrap leading-tight text-left">
          <span class="font-medium text-slate-800 text-[8.5px]">${realisasiDateDisplay}</span>
          ${oppPillMobileHtml}
        </div>
        <div class="text-slate-500 text-[8px] font-mono mt-0.5 leading-tight text-left">
          ${(job.jamStart && job.jamEnd) ? `${job.jamStart} - ${job.jamEnd}` : (job.jamStart || '-')}
        </div>
      </td>

      <!-- KOLOM 6: ARMADA (RATA KIRI TENGAH) -->
      <td class="hidden sm:table-cell py-2 px-1.5 text-left align-middle break-words">
        <span class="font-medium text-[8.5px] text-left block leading-tight ${finalArmada !== '-' ? 'text-slate-700' : 'text-slate-300'}">
          ${finalArmada}
        </span>
      </td>

      <!-- KOLOM 7: PERSONIL (RATA KIRI TENGAH) -->
      <td class="hidden md:table-cell py-2 px-1.5 text-left align-middle break-words text-[8.5px]">
        <div class="leading-tight space-y-0.5 text-left">
          <div class="truncate text-left" title="Operator (OPT): ${optDisplay}">
            <span class="text-slate-400 font-normal text-[8px] uppercase tracking-wider">OPT:</span>
            <span class="font-medium text-slate-700 text-[8px] md:text-[8.5px] ml-0.5">${optDisplay}</span>
          </div>
          <div class="truncate text-slate-600 text-left" title="Manpower (MP): ${mpCombined}">
            <span class="text-slate-400 font-normal text-[8px] uppercase tracking-wider">MP:</span>
            <span class="font-medium text-slate-600 text-[8px] md:text-[8.5px] ml-0.5">${mpCombined}</span>
          </div>
        </div>
      </td>

      <!-- KOLOM 8: HM UNIT (DESKTOP + MOBILE KHUSUS AKSES WM - SEBELUM STATUS DI HP) -->
      <td class="${isWt ? '' : 'hidden'} md:table-cell py-2 px-1 md:px-1.5 text-left align-middle break-words">
        ${renderCompletedHmUnitHtml(job)}
      </td>

      <!-- KOLOM 9: REALISASI (RATA KIRI TENGAH) -->
      <td class="hidden md:table-cell py-2 px-1.5 text-left align-middle text-slate-700 break-words">
        <div class="flex items-center gap-1.5 flex-wrap leading-tight text-left">
          <span class="font-medium text-emerald-700 text-[8.5px]">${realisasiDateDisplay}</span>
          ${oppPillDesktopHtml}
        </div>
        <div class="text-slate-500 text-[8px] font-mono mt-0.5 leading-tight text-left">
          ${(job.jamStart && job.jamEnd) ? `${job.jamStart} s/d ${job.jamEnd}` : (job.jamStart ? `Start: ${job.jamStart}` : '-')}
        </div>
      </td>

      <!-- KOLOM 10: DURASI (KECUALI: RATA TENGAH) -->
      <td class="hidden md:table-cell py-2 px-1 text-center align-middle break-words">
        <div class="flex items-center justify-center text-[8.5px] font-medium text-slate-600">
          ${calculateDurationPlain(job.jamStart, job.jamEnd, job.durasi)}
        </div>
      </td>

      <!-- KOLOM 11: STATUS (KECUALI: RATA TENGAH) -->
      <td class="py-2 px-1 text-center align-middle">
        <div class="flex items-center justify-center">
          ${String(job.status || '').toLowerCase() === 'service' || job.status_final === 'SERVICE'
        ? `<span class="inline-flex items-center justify-center min-w-[38px] md:min-w-[42px] px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800 font-medium text-[8.5px] tracking-wide uppercase text-center" title="${job.serviceNotes || job.keterangan || '-'}">SERVICE</span>`
        : (['bd', 'breakdown'].includes(String(job.status || '').toLowerCase()) || job.status_final === 'BREAKDOWN'
          ? `<span class="inline-flex items-center justify-center min-w-[38px] md:min-w-[42px] px-1.5 py-0.5 rounded-full bg-orange-100 text-orange-800 font-medium text-[8.5px] tracking-wide uppercase text-center" title="${job.bdNotes || job.keterangan || '-'}">BD</span>`
          : (['washing', 'wash'].includes(String(job.status || '').toLowerCase()) || job.status_final === 'WASHING REQUEST' || job.kondisi === 'WASHING'
            ? `<span class="inline-flex items-center justify-center min-w-[38px] md:min-w-[42px] px-1.5 py-0.5 rounded-full bg-cyan-100 text-cyan-800 font-medium text-[8.5px] tracking-wide uppercase text-center" title="${job.keterangan || '-'}">WASHING</span>`
            : (['ach', 'achieved', 'done'].includes(String(job.status || '').toLowerCase()) || job.status_final === 'ACHIEVED'
              ? `<span class="inline-flex items-center justify-center min-w-[38px] md:min-w-[42px] px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-medium text-[8.5px] tracking-wide uppercase text-center">ACH</span>`
              : (['non_ach', 'non-ach'].includes(String(job.status || '').toLowerCase()) || job.status_final === 'NON_ACH'
                ? `<span class="inline-flex items-center justify-center min-w-[38px] md:min-w-[42px] px-1.5 py-0.5 rounded-full bg-rose-100 text-rose-800 font-medium text-[8.5px] tracking-wide uppercase text-center" title="${job.alasanNonAch || job.keterangan || '-'}">NON-ACH</span>`
                : `<span class="inline-flex items-center justify-center min-w-[38px] md:min-w-[42px] px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800 font-medium text-[8.5px] tracking-wide uppercase text-center">${job.status || 'DONE'}</span>`))))}
        </div>
      </td>
    `;
    compFrag.appendChild(tr);
  });
  tbody.appendChild(compFrag);

  // Perbarui label status footer dan render tombol navigasi pagination
  const footerCount = container.querySelector('#completed-footer-count');
  if (footerCount) {
    footerCount.textContent = `Menampilkan ${(startIndex + 1).toLocaleString('id-ID')} - ${endIndex.toLocaleString('id-ID')} dari ${filtered.length.toLocaleString('id-ID')} riwayat`;
  }
  renderCompletedPagination(totalPages, state.completedPage);
  if (typeof syncCompletedTableMobileHeight === 'function') {
    requestAnimationFrame(syncCompletedTableMobileHeight);
  }

  // Sinkronisasi status master checkbox "Pilih Semua" (berdasarkan baris yang tampil di halaman aktif)
  if (state.isCompSelectMode) {
    const checkAllEl = document.getElementById("comp-check-all");
    if (checkAllEl && pagedList.length > 0) {
      const allSelected = pagedList.every(j => state.selectedCompJobIds.has(String(j.id)));
      checkAllEl.checked = allSelected;
    }
  }
  updateCompBulkActionBar();
}

function changeCompletedPageSize(newSize) {
  state.completedPageSize = newSize;
  state.completedPage = 1;
  renderCompletedTable();
}
window.changeCompletedPageSize = changeCompletedPageSize;

function goToCompletedPage(pageNum) {
  state.completedPage = pageNum;
  renderCompletedTable();
  const c = document.getElementById('completed-table-container');
  if (c) c.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
window.goToCompletedPage = goToCompletedPage;

function renderCompletedPagination(totalPages, currentPage) {
  const paginationContainer = document.getElementById('completed-pagination-controls');
  if (!paginationContainer) return;

  if (totalPages <= 1) {
    paginationContainer.innerHTML = '';
    return;
  }

  let html = '';
  const prevDisabled = currentPage <= 1;
  html += `<button type="button" onclick="goToCompletedPage(${currentPage - 1})" ${prevDisabled ? 'disabled' : ''} class="px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-semibold ${prevDisabled ? 'opacity-40 cursor-not-allowed bg-slate-50 text-slate-400' : 'bg-white text-slate-700 hover:bg-slate-100 cursor-pointer'}">Prev</button>`;

  let startP = Math.max(1, currentPage - 2);
  let endP = Math.min(totalPages, startP + 4);
  if (endP - startP < 4) {
    startP = Math.max(1, endP - 4);
  }

  if (startP > 1) {
    html += `<button type="button" onclick="goToCompletedPage(1)" class="w-7 h-7 rounded-lg border border-slate-200 text-xs font-semibold bg-white text-slate-700 hover:bg-slate-100 cursor-pointer">1</button>`;
    if (startP > 2) html += `<span class="px-1 text-slate-400">...</span>`;
  }

  for (let p = startP; p <= endP; p++) {
    const isActive = p === currentPage;
    html += `<button type="button" onclick="goToCompletedPage(${p})" class="w-7 h-7 rounded-lg text-xs font-bold ${isActive ? 'bg-brand-600 text-white shadow-2xs' : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 cursor-pointer'}">${p}</button>`;
  }

  if (endP < totalPages) {
    if (endP < totalPages - 1) html += `<span class="px-1 text-slate-400">...</span>`;
    html += `<button type="button" onclick="goToCompletedPage(${totalPages})" class="w-7 h-7 rounded-lg border border-slate-200 text-xs font-semibold bg-white text-slate-700 hover:bg-slate-100 cursor-pointer">${totalPages}</button>`;
  }

  const nextDisabled = currentPage >= totalPages;
  html += `<button type="button" onclick="goToCompletedPage(${currentPage + 1})" ${nextDisabled ? 'disabled' : ''} class="px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-semibold ${nextDisabled ? 'opacity-40 cursor-not-allowed bg-slate-50 text-slate-400' : 'bg-white text-slate-700 hover:bg-slate-100 cursor-pointer'}">Next</button>`;

  paginationContainer.innerHTML = html;
}
window.renderCompletedPagination = renderCompletedPagination;

// ========================================================================
// CONTROLLER & LOGIKA HAPUS MASAL RIWAYAT PEKERJAAN SELESAI
// ========================================================================
function toggleCompletedSelectMode() {
  if (!isAdminOrPlanner()) {
    if (typeof showToast === 'function') showToast('Fitur ini hanya dapat diakses oleh Administrator.', 'warning');
    return;
  }
  state.isCompSelectMode = !state.isCompSelectMode;
  const btn = document.getElementById("btn-toggle-select-comp");
  const btnText = document.getElementById("btn-toggle-select-comp-text");
  const bar = document.getElementById("comp-bulk-actions-bar");

  if (state.isCompSelectMode) {
    if (btnText) btnText.textContent = "Keluar Mode Pilih";
    if (btn) btn.className = "px-3.5 py-1.5 rounded-xl bg-rose-100 hover:bg-rose-200 text-rose-900 font-extrabold text-xs flex items-center space-x-1.5 transition cursor-pointer shadow-2xs border border-rose-300";
    if (bar) bar.classList.remove("hidden");
  } else {
    if (btnText) btnText.textContent = "Pilih & Hapus Masal";
    if (btn) btn.className = "px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 border border-slate-200 text-slate-700 font-bold text-xs flex items-center space-x-1.5 transition shadow-2xs cursor-pointer";
    if (bar) bar.classList.add("hidden");
    if (state.selectedCompJobIds) state.selectedCompJobIds.clear();
  }
  updateCompBulkActionBar();
  renderCompletedTable();
}
window.toggleCompletedSelectMode = toggleCompletedSelectMode;

function cancelCompletedSelectMode() {
  state.isCompSelectMode = false;
  if (state.selectedCompJobIds) state.selectedCompJobIds.clear();
  const btn = document.getElementById("btn-toggle-select-comp");
  const btnText = document.getElementById("btn-toggle-select-comp-text");
  const bar = document.getElementById("comp-bulk-actions-bar");
  if (btnText) btnText.textContent = "Pilih & Hapus Masal";
  if (btn) btn.className = "px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 border border-slate-200 text-slate-700 font-bold text-xs flex items-center space-x-1.5 transition shadow-2xs cursor-pointer";
  if (bar) bar.classList.add("hidden");
  updateCompBulkActionBar();
  renderCompletedTable();
}
window.cancelCompletedSelectMode = cancelCompletedSelectMode;

function toggleCompletedJobSelection(jobId, isChecked) {
  if (!state.selectedCompJobIds) state.selectedCompJobIds = new Set();
  const idStr = String(jobId);
  if (isChecked) {
    state.selectedCompJobIds.add(idStr);
  } else {
    state.selectedCompJobIds.delete(idStr);
  }
  updateCompBulkActionBar();
  renderCompletedTable();
}
window.toggleCompletedJobSelection = toggleCompletedJobSelection;

function toggleSelectAllCompletedCheckboxes(isChecked) {
  if (!state.selectedCompJobIds) state.selectedCompJobIds = new Set();
  const targetIds = (state._lastPagedCompletedIds && state._lastPagedCompletedIds.length > 0)
    ? state._lastPagedCompletedIds
    : (state._lastFilteredCompletedIds || []);
  if (isChecked) {
    targetIds.forEach(id => state.selectedCompJobIds.add(String(id)));
  } else {
    targetIds.forEach(id => state.selectedCompJobIds.delete(String(id)));
  }
  updateCompBulkActionBar();
  renderCompletedTable();
}
window.toggleSelectAllCompletedCheckboxes = toggleSelectAllCompletedCheckboxes;

function selectAllFilteredCompleted() {
  if (!state.selectedCompJobIds) state.selectedCompJobIds = new Set();
  const currentIds = state._lastFilteredCompletedIds || [];
  currentIds.forEach(id => state.selectedCompJobIds.add(String(id)));
  updateCompBulkActionBar();
  renderCompletedTable();
}
window.selectAllFilteredCompleted = selectAllFilteredCompleted;

function deselectAllCompleted() {
  if (state.selectedCompJobIds) state.selectedCompJobIds.clear();
  updateCompBulkActionBar();
  renderCompletedTable();
}
window.deselectAllCompleted = deselectAllCompleted;

function updateCompBulkActionBar() {
  const selectedCount = state.selectedCompJobIds ? state.selectedCompJobIds.size : 0;
  const countEl = document.getElementById("comp-selected-count");
  const deleteBtn = document.getElementById("btn-prompt-delete-comp");
  if (countEl) countEl.textContent = selectedCount + " Riwayat Terpilih";
  if (deleteBtn) {
    deleteBtn.disabled = (selectedCount === 0);
    if (selectedCount === 0) {
      deleteBtn.classList.add("opacity-50", "cursor-not-allowed");
    } else {
      deleteBtn.classList.remove("opacity-50", "cursor-not-allowed");
    }
  }
}
window.updateCompBulkActionBar = updateCompBulkActionBar;

function promptBulkDeleteCompleted() {
  const selectedCount = state.selectedCompJobIds ? state.selectedCompJobIds.size : 0;
  if (selectedCount === 0) {
    showToast("Silakan pilih minimal 1 riwayat pekerjaan yang ingin dihapus!", "warning");
    return;
  }
  const descEl = document.getElementById("bulk-completed-delete-desc");
  if (descEl) {
    descEl.textContent = "Apakah Anda yakin ingin menghapus " + selectedCount + " data riwayat pekerjaan terpilih secara permanen dari database?";
  }
  toggleModal("modal-confirm-bulk-delete-completed", true);
}
window.promptBulkDeleteCompleted = promptBulkDeleteCompleted;

async function executeBulkDeleteCompleted() {
  const deleteIds = Array.from(state.selectedCompJobIds || []);
  if (deleteIds.length === 0) {
    toggleModal("modal-confirm-bulk-delete-completed", false);
    return;
  }

  const confirmBtn = document.getElementById("btn-confirm-bulk-delete-completed");
  if (confirmBtn) {
    confirmBtn.disabled = true;
    confirmBtn.innerHTML = "<span>Menghapus...</span>";
  }

  // Kumpulkan seluruh variasi ID dari riwayat terpilih (id, job_id, no_id, snapshot_data.id)
  const allTargetIds = new Set(deleteIds.map(String));
  if (Array.isArray(state.jobHistory)) {
    state.jobHistory.forEach(h => {
      if (allTargetIds.has(String(h.job_id)) || allTargetIds.has(String(h.id)) || allTargetIds.has(String(h.no_id))) {
        if (h.id) allTargetIds.add(String(h.id));
        if (h.job_id) allTargetIds.add(String(h.job_id));
        if (h.no_id) allTargetIds.add(String(h.no_id));
        if (h.snapshot_data?.id) allTargetIds.add(String(h.snapshot_data.id));
      }
    });
  }
  const deleteSet = allTargetIds;

  try {
    // 1. Hapus dari state lokal
    const matchesDel = (item) => {
      if (!item) return false;
      return deleteSet.has(String(item.id || '')) ||
        deleteSet.has(String(item.job_id || '')) ||
        deleteSet.has(String(item.noId || item.no_id || '')) ||
        deleteSet.has(String(item.kode_order || ''));
    };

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
            state.supabaseClient.from("pica_records").delete().in("id", chunk)
          ]);
        }
        console.log("[Supabase Bulk Delete Riwayat] " + deleteIds.length + " data riwayat berhasil dihapus dari cloud.");
      } catch (supaErr) {
        console.warn("[Supabase Bulk Delete Riwayat Warning]", supaErr);
      }
    }

    toggleModal("modal-confirm-bulk-delete-completed", false);
    showToast("Berhasil menghapus masal " + deleteIds.length + " data riwayat pekerjaan!", "success");

    cancelCompletedSelectMode();
    if (typeof notifyDataChanged === "function") {
      notifyDataChanged({ source: "bulk_delete_completed" });
    }
  } catch (err) {
    console.error("[Execute Bulk Delete Riwayat Error]", err);
    showToast("Terjadi kesalahan saat menghapus data: " + err.message, "error");
  } finally {
    if (confirmBtn) {
      confirmBtn.disabled = false;
      confirmBtn.innerHTML = "<span>Ya, Hapus Riwayat</span>";
    }
  }
}
window.executeBulkDeleteCompleted = executeBulkDeleteCompleted;

function switchMasterSubtab(subtabKey) {
  state.masterSubtab = subtabKey;
  ['upload', 'database', 'autofill-test'].forEach(sub => {
    const paneEl = document.getElementById(`master-subtab-${sub}`) || document.getElementById(`roster-subpane-${sub}`);
    const btnEl = document.getElementById(`btn-master-${sub === 'autofill-test' ? 'test' : sub}`);
    if (paneEl) {
      if (sub === subtabKey) paneEl.classList.remove('hidden');
      else paneEl.classList.add('hidden');
    }
    if (btnEl) {
      if (sub === subtabKey) {
        btnEl.className = 'px-4 py-2 rounded-xl text-xs font-bold transition bg-brand-200 text-brand-800 shadow-2xs';
      } else {
        btnEl.className = 'px-4 py-2 rounded-xl text-xs font-bold transition bg-slate-100 text-slate-600 hover:bg-slate-200';
      }
    }
  });
  if (subtabKey === 'database') {
    renderDatabaseRosterTable();
    if ((!state._isRosterFullyLoaded || !state.masterRoster || state.masterRoster.length === 0) && state.supabaseClient) {
      loadRosterFromSupabase('__ACTIVE_MONTH__', false);
    }
  }
}
window.switchMasterSubtab = switchMasterSubtab;

/**
 * =========================================================================
 * FITUR PENGAMAN ANTI-DUPLIKASI & ANTI-OVERWRITE JOB (3-LAYER DEFENSE)
 * Mencegah pengguna meng-action ulang unit yang sudah diselesaikan rekan lain
 * =========================================================================
 */

// 1. Pencarian di Riwayat Lokal (Kecepatan 0ms) dengan Pengecekan Kategori / Type Code Ketat
function findActionedRecordLocally(job) {
  if (!job || !Array.isArray(state.jobHistory)) return null;
  const lambung = String(job.noLambung || job.no_lambung || job.kodeUnit || job.unit || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!lambung) return null;

  const tglRencana = String(job.tanggal || job.tanggal_rencana || job.tanggalRealisasi || '').trim().split('T')[0];
  const shift = parseInt(job.shift || job.shift_rencana || 1, 10);
  const isWt = isJobWaterTruck(job);
  const round = parseInt(job.washingRound || job.washing_round || 1, 10);
  const isReq = isJobAnOrderRequest(job);
  const jobId = String(job.id || job.job_id || '').trim();
  const jobTypeCode = (typeof getJobTypeCode === 'function') ? getJobTypeCode(job) : '';
  const jobCat = String(job.cat || '').toLowerCase().trim();

  // Cek kecocokan ID langsung (paling akurat)
  let found = state.jobHistory.find(h => {
    const hId = String(h.id || h.job_id || '');
    if (jobId && (hId === jobId || hId.startsWith(jobId + '-'))) {
      if (isWt) {
        const hCat = String(h.cat || '').toLowerCase().trim();
        if (hCat && jobCat && hCat !== jobCat) return false;
        const hRound = (typeof getJobWashingRound === 'function')
          ? getJobWashingRound(h)
          : (parseInt(h.washingRound || h.washing_round || (hId.includes('-W2') ? 2 : 1), 10) || 1);
        if (round && hRound && round !== hRound) return false;
      }
      const st = String(h.status_final || h.status || '').toUpperCase();
      return ['ACHIEVED', 'DONE', 'SERVICE', 'BREAKDOWN', 'PARKIR', 'ACH'].includes(st);
    }
    return false;
  });
  if (found) return found;

  // Cek kecocokan nomor lambung, tanggal, shift, dan KATEGORI PEKERJAAN
  found = state.jobHistory.find(h => {
    const hLambung = String(h.no_lambung || h.noLambung || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!hLambung || hLambung !== lambung) return false;

    // PROTEKSI KATEGORI: Air Cleaner (CAC), Greasing (GRS), Top Up (TUO), Washing (WSC/WNC), dan Order (REQ)
    // tidak boleh saling menimpa atau terbaca sebagai pekerjaan yang sama!
    const hTypeCode = (typeof getJobTypeCode === 'function') ? getJobTypeCode(h) : '';
    if (jobTypeCode && hTypeCode && jobTypeCode !== hTypeCode) {
      return false;
    }

    const hCat = String(h.cat || '').toLowerCase().trim();
    if (jobCat && hCat && jobCat !== hCat) {
      // Pengecualian khusus: small track dan big digger sama-sama berkode GRS (greasing)
      const isBothGrs = (jobCat === 'small' || jobCat === 'digger') && (hCat === 'small' || hCat === 'digger');
      if (!isBothGrs) return false;
    }

    if (isReq) {
      const hId = String(h.id || h.job_id || '');
      return jobId && (hId === jobId || hId.includes(jobId));
    }

    const hTgl = String(h.tanggal_rencana || h.tanggal_eksekusi || h.tanggal || '').trim().split('T')[0];
    if (tglRencana && hTgl) {
      const norm1 = tglRencana.includes('/') ? tglRencana.split('/').reverse().join('-') : tglRencana;
      const norm2 = hTgl.includes('/') ? hTgl.split('/').reverse().join('-') : hTgl;
      if (norm1 !== norm2) return false;
    }

    const hShift = parseInt(h.shift_rencana || h.shift || 1, 10);
    if (shift && hShift && shift !== hShift) return false;

    if (isWt) {
      const hRound = (typeof extractRoundFromJob === 'function')
        ? extractRoundFromJob(h)
        : (parseInt(h.washingRound || h.washing_round || (String(h.id || '').includes('-W2') ? 2 : 1), 10) || 1);
      const jRound = (typeof extractRoundFromJob === 'function')
        ? extractRoundFromJob(job)
        : round;
      if (jRound && hRound && jRound !== hRound) return false;
    }

    const st = String(h.status_final || h.status || '').toUpperCase();
    return ['ACHIEVED', 'DONE', 'SERVICE', 'BREAKDOWN', 'PARKIR', 'ACH'].includes(st);
  });

  return found || null;
}
window.findActionedRecordLocally = findActionedRecordLocally;

// 2. Pemeriksaan Langsung ke Cloud Supabase (~100ms) dengan Pengecekan Kategori / Type Code
async function checkActionedRecordOnServer(job) {
  if (!state.supabaseClient || !job) return null;
  const lambung = String(job.noLambung || job.no_lambung || job.kodeUnit || job.unit || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!lambung) return null;

  const isWt = isJobWaterTruck(job);
  const targetTable = isWt ? 'job_history_wt' : 'job_history_lt';
  const shift = parseInt(job.shift || job.shift_rencana || 1, 10);
  const rawDate = String(job.tanggal || job.tanggal_rencana || job.tanggalRealisasi || '').trim().split('T')[0];
  const jobId = String(job.id || job.job_id || '').trim();
  const jobTypeCode = (typeof getJobTypeCode === 'function') ? getJobTypeCode(job) : '';
  const jobCat = String(job.cat || '').toLowerCase().trim();
  const isReq = isJobAnOrderRequest(job);

  try {
    const COMMON_HIST_CHECK_COLS = 'id, no_lambung, armada_unit, opt_name, mp1, mp2, jam_start, jam_end, status_final, keterangan, created_at, tanggal_rencana, tanggal_eksekusi, shift_rencana, cat, job_type';
    const HISTORY_CHECK_COLS = isWt ? ('washing_round, ' + COMMON_HIST_CHECK_COLS) : COMMON_HIST_CHECK_COLS;
    let query = state.supabaseClient
      .from(targetTable)
      .select(HISTORY_CHECK_COLS)
      .eq('no_lambung', lambung)
      .limit(10);

    if (rawDate) {
      const dateIso = rawDate.includes('/') ? rawDate.split('/').reverse().join('-') : rawDate;
      query = query.or(`tanggal_rencana.eq.${dateIso},tanggal_eksekusi.eq.${dateIso}`);
    }

    const timeoutPromise = new Promise((_, reject) => setTimeout(() => reject(new Error('Timeout check server')), 2500));
    let { data, error } = await Promise.race([query, timeoutPromise]);
    if (error && (error.code === 'PGRST205' || error.code === '42P01' || error.code === '42703')) {
      const fb = await state.supabaseClient
        .from('job_history')
        .select(COMMON_HIST_CHECK_COLS)
        .eq('no_lambung', lambung)
        .limit(10);
      data = fb.data;
      error = fb.error;
    }

    if (!error && Array.isArray(data) && data.length > 0) {
      const matched = data.find(r => {
        const s = String(r.status_final || '').toUpperCase();
        const isCompleted = ['ACHIEVED', 'DONE', 'SERVICE', 'BREAKDOWN', 'PARKIR', 'ACH'].includes(s);
        if (!isCompleted) return false;
        if (shift && r.shift_rencana && parseInt(r.shift_rencana, 10) !== shift) return false;

        // Cek jika ID langsung cocok
        const rId = String(r.id || r.job_id || r.no_id || '');
        if (jobId && (rId === jobId || rId.startsWith(jobId + '-'))) {
          if (isWt) {
            const rCat = String(r.cat || '').toLowerCase().trim();
            if (rCat && jobCat && rCat !== jobCat) return false;
            const jRound = (typeof extractRoundFromJob === 'function') ? extractRoundFromJob(job) : (parseInt(job.washingRound || (jobId.includes('-W2') ? 2 : 1), 10) || 1);
            const rRound = (typeof extractRoundFromJob === 'function') ? extractRoundFromJob(r) : (parseInt(r.washing_round || (rId.includes('-W2') ? 2 : 1), 10) || 1);
            if (jRound !== rRound) return false;
          }
          return true;
        }

        // Validasi KATEGORI/TYPE CODE
        const rTypeCode = (typeof getJobTypeCode === 'function') ? getJobTypeCode(r) : '';
        if (jobTypeCode && rTypeCode && jobTypeCode !== rTypeCode) return false;

        const rCat = String(r.cat || '').toLowerCase().trim();
        if (jobCat && rCat && jobCat !== rCat) {
          const isBothGrs = (jobCat === 'small' || jobCat === 'digger') && (rCat === 'small' || rCat === 'digger');
          if (!isBothGrs) return false;
        }

        if (isReq) {
          return jobId && (rId === jobId || rId.includes(jobId));
        }

        // ATURAN MUTLAK WATER TRUCK: Washing 1 dan Washing 2 TIDAK BOLEH saling mematikan!
        if (isWt) {
          const jRound = (typeof getJobWashingRound === 'function')
            ? getJobWashingRound(job)
            : (parseInt(job.washingRound || (String(job.id || '').includes('-W2') ? 2 : 1), 10) || 1);
          const rRound = (typeof getJobWashingRound === 'function')
            ? getJobWashingRound(r)
            : (parseInt(r.washing_round || (String(r.id || '').includes('-W2') ? 2 : 1), 10) || 1);
          if (jRound !== rRound) return false;
        }

        return true;
      });

      if (matched) {
        if (!Array.isArray(state.jobHistory)) state.jobHistory = [];
        const exIdx = state.jobHistory.findIndex(h => String(h.id || h.job_id) === String(matched.id));
        if (exIdx !== -1) {
          state.jobHistory[exIdx] = matched;
        } else {
          state.jobHistory.unshift(matched);
        }
        if (typeof invalidateClosedHistoryIndex === 'function') invalidateClosedHistoryIndex();
        if (typeof safeSaveJobHistoryToStorage === 'function') safeSaveJobHistoryToStorage();
        return matched;
      }
    }
  } catch (err) {
    console.warn('[checkActionedRecordOnServer Exception]', err);
  }
  return null;
}
window.checkActionedRecordOnServer = checkActionedRecordOnServer;

// 3. Tampilkan Modal Dialog Peringatan Sudah Dikerjakan
function showAlreadyActionedModal(info) {
  const elTitle = document.getElementById('already-actioned-title');
  const elMsg = document.getElementById('already-actioned-msg');
  const elUnit = document.getElementById('already-actioned-unit');
  const elPic = document.getElementById('already-actioned-pic');
  const elTime = document.getElementById('already-actioned-time');
  const elStatus = document.getElementById('already-actioned-status');

  if (elTitle) elTitle.textContent = info.isSubmitting ? 'Simpan Dibatalkan (Sudah Selesai)' : 'Pekerjaan Sudah Selesai';
  if (elMsg) {
    elMsg.textContent = info.isSubmitting
      ? `Pekerjaan untuk unit ini baru saja disubmit oleh rekan Anda. Untuk mencegah data tertimpa atau duplikasi, formulir ini dibatalkan.`
      : `Unit ini sudah diselesaikan oleh rekan Anda dan tercatat di sistem. Anda tidak perlu menginput ulang.`;
  }
  if (elUnit) elUnit.textContent = info.unitNo || '-';
  if (elPic) elPic.textContent = `${info.pelaku}${info.armadaStr ? ' (' + info.armadaStr + ')' : ''}`;
  if (elTime) elTime.textContent = info.jamStr || 'Tercatat Selesai';
  if (elStatus) elStatus.textContent = (info.statusStr || 'ACHIEVED').toUpperCase();

  toggleModal('modal-already-actioned', true);
}
window.showAlreadyActionedModal = showAlreadyActionedModal;

// 4. Controller Guard Sentral Anti-Duplikasi & Anti-Overwrite
async function checkJobAlreadyActionedGuard(job, isSubmitting = false) {
  if (!job) return false;

  // 1. Cek di riwayat lokal di RAM (Kecepatan 0ms - Bebas Macet & Bebas Kuota Egress)
  let record = findActionedRecordLocally(job);

  // 2. Hanya lakukan query server database saat proses SUBMITTING (penyimpanan form aktual)
  // Saat hanya membuka modal pilihan (isSubmitting === false), pemeriksaan riwayat lokal di RAM sudah 100% memadai (0ms)
  if (!record && isSubmitting && state.supabaseClient) {
    try {
      record = await checkActionedRecordOnServer(job);
    } catch (e) {
      console.warn('[checkJobAlreadyActionedGuard Server Check Warn]', e);
    }
  }

  if (record) {
    const unitNo = job.noLambung || record.no_lambung || 'Unit';
    const armadaStr = (record.armada_unit && record.armada_unit !== '-') ? record.armada_unit : ((job.armada || job.ltUnit || job.wtUnit || '').trim());

    // Ambil nama kedua Manpower (Oilman untuk Lubetruck / Washingman untuk Watertruck)
    let mp1 = !isDummyPersonnelName(record.mp1) ? record.mp1 : (!isDummyPersonnelName(job.mp1) ? job.mp1 : '');
    let mp2 = !isDummyPersonnelName(record.mp2) ? record.mp2 : (!isDummyPersonnelName(job.mp2) ? job.mp2 : '');

    // Fallback jika record riwayat belum terisi mp1/mp2 atau bernilai dummy, cari dari penugasan roster armada
    if ((!mp1 || !mp2) && typeof getPersonnelForArmada === 'function' && armadaStr) {
      const shift = parseInt(job.shift || job.shift_rencana || record.shift_rencana || 1, 10);
      const tgl = job.tanggal || job.tanggal_rencana || record.tanggal_rencana || record.tanggal_eksekusi;
      const crew = getPersonnelForArmada(armadaStr, job.cluster || record.cluster, shift, tgl);
      if (!mp1 && !isDummyPersonnelName(crew.mp1)) mp1 = crew.mp1;
      if (!mp2 && !isDummyPersonnelName(crew.mp2)) mp2 = crew.mp2;
    }

    let pelaku = '';
    if (mp1 && mp2 && mp1 !== '-' && mp2 !== '-') {
      pelaku = `${mp1} & ${mp2}`;
    } else if (mp1 && mp1 !== '-') {
      pelaku = mp1;
    } else if (mp2 && mp2 !== '-') {
      pelaku = mp2;
    } else {
      // Fallback jika memang tidak ada data MP, tampilkan nama operator atau default
      pelaku = (record.opt_name && record.opt_name !== '-') ? record.opt_name : 'Rekan Anda';
    }
    const jam = record.jam_end || record.jam_start || '';
    const jamStr = jam ? `Pukul ${jam}` : (record.created_at ? new Date(record.created_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) : '-');
    const statusStr = record.status_final || 'ACHIEVED';

    // Bersihkan HANYA pekerjaan yang bersesuaian dari antrean jadwal aktif di HP pengguna agar tidak muncul lagi
    const targetId = String(job.id || '');
    const cleanUnit = String(unitNo).toUpperCase().replace(/[^A-Z0-9]/g, '');
    const cleanDate = String(job.tanggal || job.tanggal_rencana || record.tanggal_rencana || '').split('T')[0];
    const shift = (typeof extractShiftFromJob === 'function')
      ? extractShiftFromJob(job)
      : parseInt(job.shift || job.shift_rencana || record.shift_rencana || 1, 10);
    const jobTypeCode = (typeof getJobTypeCode === 'function') ? getJobTypeCode(job) : '';
    const jobCat = String(job.cat || record.cat || '').toLowerCase().trim();

    if (state.lubetruckState?.jobs) {
      state.lubetruckState.jobs = state.lubetruckState.jobs.filter(j => {
        if (String(j.id) === targetId) return false;
        const jU = String(j.noLambung || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
        const jD = String(j.tanggal || '').split('T')[0];
        const jS = (typeof extractShiftFromJob === 'function') ? extractShiftFromJob(j) : parseInt(j.shift || 1, 10);
        const jTypeCode = (typeof getJobTypeCode === 'function') ? getJobTypeCode(j) : '';
        const jCat = String(j.cat || '').toLowerCase().trim();

        const isSameUnitDateShift = (jU === cleanUnit && jD === cleanDate && jS === shift);
        const isSameCategory = (jobTypeCode && jTypeCode && jobTypeCode === jTypeCode) || (jobCat && jCat && (jobCat === jCat || ((jobCat === 'small' || jobCat === 'digger') && (jCat === 'small' || jCat === 'digger'))));

        // HANYA hapus baris jika unit, tanggal, shift, DAN KATEGORI pekerjaannya sama persis!
        return !(isSameUnitDateShift && isSameCategory);
      });
    }
    if (state.watertruckState?.jobs) {
      const currentRound = (typeof extractRoundFromJob === 'function')
        ? extractRoundFromJob(job)
        : ((typeof getJobWashingRound === 'function')
          ? getJobWashingRound(job)
          : (parseInt(job.washingRound || (String(job.id || '').includes('-W2') ? 2 : 1), 10) || 1));

      state.watertruckState.jobs = state.watertruckState.jobs.filter(j => {
        if (String(j.id) === targetId) return false;
        const jU = String(j.noLambung || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
        const jD = String(j.tanggal || '').split('T')[0];
        const jS = (typeof extractShiftFromJob === 'function') ? extractShiftFromJob(j) : parseInt(j.shift || 1, 10);
        const jTypeCode = (typeof getJobTypeCode === 'function') ? getJobTypeCode(j) : '';
        const jCat = String(j.cat || '').toLowerCase().trim();
        const jRound = (typeof extractRoundFromJob === 'function')
          ? extractRoundFromJob(j)
          : ((typeof getJobWashingRound === 'function')
            ? getJobWashingRound(j)
            : (parseInt(j.washingRound || (String(j.id || '').includes('-W2') ? 2 : 1), 10) || 1));

        const isSameUnitDateShiftRound = (jU === cleanUnit && jD === cleanDate && jS === shift && jRound === currentRound);
        const isSameCategory = (jobTypeCode && jTypeCode && jobTypeCode === jTypeCode) || (jobCat && jCat && jobCat === jCat);

        return !(isSameUnitDateShiftRound && isSameCategory);
      });
    }
    if (state.unscheduledLtJobs) {
      state.unscheduledLtJobs = state.unscheduledLtJobs.filter(j => String(j.id) !== targetId);
    }
    if (state.unscheduledWtJobs) {
      state.unscheduledWtJobs = state.unscheduledWtJobs.filter(j => String(j.id) !== targetId);
    }
    if (window.globalDataCache) {
      window.globalDataCache.jobs?.delete(targetId);
      window.globalDataCache.orderRequests?.delete(targetId);
    }

    if (typeof safeSaveTrimmedJobsToStorage === 'function') safeSaveTrimmedJobsToStorage();
    if (typeof refreshActiveTable === 'function') refreshActiveTable();
    if (typeof debouncedRefreshUI === 'function') debouncedRefreshUI();

    showAlreadyActionedModal({
      isSubmitting,
      unitNo,
      pelaku,
      armadaStr,
      jamStr,
      statusStr
    });

    return true;
  }

  return false;
}
window.checkJobAlreadyActionedGuard = checkJobAlreadyActionedGuard;

/**
 * Menghitung interval siklus pekerjaan (dalam hari) sesuai aturan frekuensi:
 * - Greasing Big Digger: Interval 3 hari
 * - Clean Air Cleaner:
 *   - Coal: Interval 1 hari (harian biasa, tidak ditahan)
 *   - Dozer 85, PC500, PC3000: Interval 3 hari
 *   - Small Non-Coal type 200 & 300, Dozer 15, Big Digger PC2000, dll: Interval 7 hari (seminggu)
 * - Washing Non-Coal: Interval 7 hari (seminggu)
 * - Jadwal harian lainnya: Interval 1 hari
 */
function getScheduleIntervalDays(job) {
  if (!job) return 1;
  const cat = String(job.cat || job.kategori || '').toLowerCase().trim();
  const unitNo = String(job.noLambung || job.no_lambung || job.unit || '').toUpperCase();
  let typeStr = String(job.typeUnit || job.type_unit || job.type || '').toUpperCase();

  if (!typeStr || typeStr === 'UNIT' || typeStr === '-' || typeStr === 'EXCAVATOR' || typeStr === 'BULLDOZER') {
    if (typeof getUnitTypeFromMaster === 'function' && unitNo) {
      typeStr = String(getUnitTypeFromMaster(unitNo, '')).toUpperCase();
    }
    if ((!typeStr || typeStr === 'UNIT') && typeof state !== 'undefined' && Array.isArray(state?.masterUnits)) {
      const mu = state.masterUnits.find(m => {
        const l = (m.lambung || m.no_lambung || m.noLambung || '').trim().toUpperCase();
        return l === unitNo;
      });
      if (mu) {
        typeStr = String(mu.type || mu.type_model || '').toUpperCase();
      }
    }
  }

  const isWt = (job.targetType === 'WT' || ['coal', 'rom', 'non_coal', 'noncoal'].includes(cat) || String(job.id || '').startsWith('WT'));

  // 1. Harian (Interval 1 hari): Greasing Small, Washing Coal, Washing ROM
  if (cat === 'small' || cat === 'greasing_small') return 1;
  if (isWt && (cat === 'coal' || cat === 'rom')) return 1;

  // 2. Greasing Big Digger -> Interval 3 hari
  if (!isWt && (cat === 'digger' || cat === 'big_digger' || cat === 'big digger')) {
    return 3;
  }

  // 3. Washing Non-Coal & Top Up Oil -> Interval 7 hari (seminggu sekali)
  if (isWt && (cat === 'non_coal' || cat === 'noncoal' || cat === 'non coal' || String(job.id || '').includes('WNC'))) {
    return 7;
  }
  if (!isWt && (cat === 'topup' || cat === 'top up oil' || cat === 'topup_oil' || cat === 'tuo' || String(job.id || '').includes('-TOP-') || String(job.id || '').includes('-TUO-'))) {
    return 7;
  }

  // 4. Air Cleaner
  if (cat === 'aircleaner' || cat === 'air_cleaner' || cat === 'air cleaner' || String(job.id || '').includes('-CAC-')) {
    const isDozer85 = /(?:D|DZ|DOZER)\s*85/i.test(unitNo) || /(?:D|DZ|DOZER)\s*85/i.test(typeStr);
    const isPc500 = /PC\s*5000|PC5000|PC\s*500|PC500/i.test(unitNo) || /PC\s*5000|PC5000|PC\s*500|PC500/i.test(typeStr);
    const isPc3000 = /PC\s*3000|PC3000|3000/i.test(unitNo) || /PC\s*3000|PC3000/i.test(typeStr);

    // Cek apakah Air Cleaner Unit Coal
    const isCoal = (typeof isAirCleanerUnitCoal === 'function')
      ? isAirCleanerUnitCoal(unitNo, typeStr)
      : (/COAL/i.test(typeStr) || /COAL/i.test(String(job.kategori_unit || job.kategori || '')) || String(job.kondisi || '').toLowerCase().includes('coal'));

    // ATURAN BARU USER: Unit Coal PC2000, PC1200 / PC1250, dan PC800 / PC850 -> Interval 5 Hari Sekali!
    const isPc2000_1200_800 = (typeof isAirCleanerUnitCoalPc2000_1200_800 === 'function')
      ? isAirCleanerUnitCoalPc2000_1200_800(job)
      : (/PC\s*(2000|1250|1200|850|800)/i.test(typeStr) || /^E(20|520|2\d{2}|12|512|85|EX85)/i.test(unitNo.replace(/[\s\-_]/g, '')));

    if (isCoal && isPc2000_1200_800) {
      return 5;
    }

    // Unit Interval 3 Hari: Air Cleaner PC3000, PC5000 / PC500 Non-Coal, Dozer 85
    if (isDozer85 || isPc500 || isPc3000) {
      return 3;
    }

    if (isCoal) {
      return 1; // Air Cleaner Coal lainnya -> Harian (1 hari), pilihan ACH & NON-ACH selalu ada setiap hari
    }

    // Unit Air Cleaner Non-Coal Interval 7 Hari: PC2000, PC200, PC300, Dozer 15 (D155 / D15), dll.
    return 7;
  }

  // Default: Harian (1 hari)
  return 1;
}
window.getScheduleIntervalDays = getScheduleIntervalDays;

/**
 * Memeriksa apakah jadwal multi-hari (interval 3 hari atau 7 hari) sudah mencapai minimal H-1 sebelum pergantian siklus selanjutnya.
 * Sesuai aturan pengguna:
 * - Sebelum H-1: return false (tombol NON-ACH sementara hilang, klik ACTION langsung tampil form penyelesaian ACH).
 * - Ketika H-1 sebelum SCH selanjutnya: return true (muncul pilihan ACH dan NON ACH).
 */
function isJobEligibleForNonAch(job, targetDate) {
  if (!job) return true;
  const intervalDays = (typeof getScheduleIntervalDays === 'function') ? getScheduleIntervalDays(job) : 1;
  if (intervalDays <= 1) return true;

  const refDate = targetDate || (typeof getEffectiveTodayString === 'function' ? getEffectiveTodayString() : new Date().toISOString().slice(0, 10));
  const startDate = String(job.originalDate || job.original_date || job.tanggal_rencana || job.tanggal || refDate).slice(0, 10);

  const dToday = new Date(refDate + 'T00:00:00');
  const dStart = new Date(startDate + 'T00:00:00');

  // Ambil daftar jadwal aktif untuk mendeteksi SCH selanjutnya dari unit ini
  const cat = String(job.cat || job.kategori || '').toLowerCase().trim();
  const unitNo = String(job.noLambung || job.no_lambung || job.unit || '').toUpperCase();
  const isWt = (job.targetType === 'WT' || ['coal', 'rom', 'non_coal', 'noncoal'].includes(cat) || String(job.id || '').startsWith('WT'));
  const jobsList = isWt ? (state.watertruckState?.jobs || []) : (state.lubetruckState?.jobs || []);

  // 1. Cari tanggal SCH selanjutnya untuk unit & kategori yang sama dengan tanggal > startDate
  const futureDates = jobsList
    .filter(j => {
      if (!j) return false;
      const u = String(j.noLambung || j.no_lambung || j.unit || '').toUpperCase();
      const c = String(j.cat || j.kategori || '').toLowerCase().trim();
      const d = String(j.tanggal || '').slice(0, 10);
      return u === unitNo && c === cat && d > startDate;
    })
    .map(j => String(j.tanggal || '').slice(0, 10))
    .sort();

  let nextSchedDate = null;
  if (futureDates.length > 0) {
    nextSchedDate = futureDates[0];
  } else {
    // Jika belum ada jadwal berikutnya di antrean, hitung secara matematis berdasarkan interval
    const dNextCalculated = new Date(dStart.getTime() + intervalDays * 86400000);
    nextSchedDate = dNextCalculated.toISOString().slice(0, 10);
  }

  // H-1 sebelum SCH selanjutnya
  const dNext = new Date(nextSchedDate + 'T00:00:00');
  const dHMinusOne = new Date(dNext.getTime() - 1 * 86400000);

  // Jika tanggal hari ini (refDate) sudah mencapai H-1 (atau hari H jadwal berikutnya / lewat),
  // maka opsi pilihan NON-ACH aktif
  if (dToday >= dHMinusOne) {
    return true;
  }

  // Sebelum H-1: opsi NON-ACH sementara disembunyikan
  return false;
}
window.isJobEligibleForNonAch = isJobEligibleForNonAch;

/**
 * Deteksi SCH Greasing Small Track untuk unit PC200 dan D85.
 */
function isSmallGreasingPc200OrD85(job) {
  if (!job) return false;
  const normCat = (typeof getJobNormalizedCategory === 'function') ? getJobNormalizedCategory(job) : String(job.cat || '').toLowerCase();
  if (normCat !== 'small') return false;
  const unitType = String(job.typeUnit || job.type_unit || (typeof getUnitTypeFromMaster === 'function' ? getUnitTypeFromMaster(job.noLambung || job.no_lambung, '') : '')).toUpperCase().replace(/\s+/g, '');
  const lambung = String(job.noLambung || job.no_lambung || '').toUpperCase().trim();
  return unitType.includes('PC200') || unitType.includes('PC210') || unitType.includes('D85') || lambung.startsWith('D85') || lambung.startsWith('PC200') || lambung.startsWith('PC210');
}
window.isSmallGreasingPc200OrD85 = isSmallGreasingPc200OrD85;

/**
 * Aturan Greasing Small PC200 & D85:
 * - Shift 1 (hari jadwal): opsi NON-ACH dikunci, klik ACTION langsung form penyelesaian ACH.
 * - Setelah masuk Shift 2 (atau jadwal sudah lewat hari): opsi ACH & NON-ACH muncul.
 */
function isSmallGreasingNonAchLockedShift1(job) {
  if (!isSmallGreasingPc200OrD85(job)) return false;
  const realShift = (typeof getEffectiveShift === 'function') ? getEffectiveShift(new Date()) : ((new Date().getHours() >= 5 && new Date().getHours() < 17) ? 1 : 2);
  if (realShift !== 1) return false;
  const today = (typeof getEffectiveTodayString === 'function') ? getEffectiveTodayString() : new Date().toISOString().slice(0, 10);
  const jobDate = String(job.tanggal || job.tanggal_rencana || '').slice(0, 10);
  // Jadwal hari sebelumnya yang belum selesai tetap boleh NON-ACH
  if (jobDate && jobDate < today) return false;
  return true;
}
window.isSmallGreasingNonAchLockedShift1 = isSmallGreasingNonAchLockedShift1;

async function openActionDecision(jobId) {
  const curUserRole = String(state.currentUser?.role || '').toLowerCase();
  const canExecuteAction = (curUserRole === 'admin' || curUserRole === 'planner' || curUserRole === 'oilman' || curUserRole === 'washingman' || curUserRole === 'mp_lt' || curUserRole === 'mp_wt');
  if (!canExecuteAction) {
    showToast('Akses ditolak: Akun Anda dalam mode View Only.', 'info');
    return;
  }

  if (window._bgJobQueue && window._bgJobQueue[jobId]) {
    const bg = window._bgJobQueue[jobId];
    if (bg.status === 'uploading' || bg.status === 'saving') {
      showToast('Unit ini sedang dalam proses pengiriman foto di latar belakang...', 'info');
      return;
    }
    if (bg.status === 'error') {
      // User menekan EDIT: Bersihkan status error dari antrean dan izinkan buka modal
      delete window._bgJobQueue[jobId];
      if (typeof triggerScheduleTableRefresh === 'function') triggerScheduleTableRefresh();
    }
  }

  state.currentActionJobId = jobId;
  const job = (typeof findJobById === 'function') ? findJobById(jobId) : null;
  if (!job) {
    showToast('Data unit tidak ditemukan!', 'error');
    return;
  }

  // Pastikan noLambung dan typeUnit selalu ada dan tidak pernah kosong/hilang
  if (!job.noLambung) {
    job.noLambung = job.no_lambung || job.lambung || (typeof extractLambungFromId === 'function' ? extractLambungFromId(jobId) : '');
    job.no_lambung = job.noLambung;
  }
  if (!job.typeUnit || job.typeUnit === 'Unit') {
    job.typeUnit = (typeof getUnitTypeFromMaster === 'function') ? getUnitTypeFromMaster(job.noLambung, 'Unit') : 'Unit';
  }

  // LAYER 1 GUARD: Pre-check apakah unit sudah diselesaikan rekan lain
  const isAlreadyDone = await checkJobAlreadyActionedGuard(job, false);
  if (isAlreadyDone) {
    return;
  }

  const isJobRequest = isJobAnOrderRequest(job);
  if (isJobRequest) {
    // [Aturan Pengguna]: Untuk Job Request langsung muncul pop up pengisian data, bukan pilihan ACH / NON-ACH
    if (typeof closeJobDetailModal === 'function') closeJobDetailModal();
    if (typeof toggleModal === 'function') toggleModal('modal-action-decision', false);
    openAchForm();
    return;
  }

  // [Aturan Pengguna]: Untuk seluruh jadwal dengan interval lebih dari sehari (Big Digger, Non-Coal Air Cleaner, Washing Non-Coal):
  // Sebelum mencapai H-1 pergantian jadwal selanjutnya, hilangkan opsi Non-ACH dan langsung muncul pop-up form penyelesaian (ACH).
  const intervalDays = (typeof getScheduleIntervalDays === 'function') ? getScheduleIntervalDays(job) : 1;
  const canNonAch = (intervalDays <= 1) || ((typeof isJobEligibleForNonAch === 'function') ? isJobEligibleForNonAch(job) : true);

  if (intervalDays > 1 && !canNonAch) {
    if (typeof closeJobDetailModal === 'function') closeJobDetailModal();
    if (typeof toggleModal === 'function') toggleModal('modal-action-decision', false);
    openAchForm();
    return;
  }

  // [Aturan Pengguna]: Greasing Small PC200 & D85 di Shift 1 tidak ada NON-ACH -> langsung form penyelesaian ACH
  if (isSmallGreasingNonAchLockedShift1(job)) {
    if (typeof closeJobDetailModal === 'function') closeJobDetailModal();
    if (typeof toggleModal === 'function') toggleModal('modal-action-decision', false);
    openAchForm();
    return;
  }

  const titleEl = document.getElementById('decision-modal-title');
  const subEl = document.getElementById('decision-modal-subtitle');
  const leftLabel = document.getElementById('decision-left-label');
  const rightLabel = document.getElementById('decision-right-label');
  const rightContainer = document.getElementById('decision-right-container');
  const buttonsGrid = document.getElementById('decision-buttons-grid');
  const unitType = (typeof getUnitTypeFromMaster === 'function') ? getUnitTypeFromMaster(job.noLambung, job.typeUnit || 'Unit') : (job.typeUnit || 'Unit');

  if (titleEl) titleEl.textContent = 'Pilih Hasil Tindakan';
  if (subEl) subEl.textContent = `${job.noLambung} (${unitType}) • ${formatClusterLabel(job.cluster)} (${job.lokasi})`;

  if (leftLabel) leftLabel.textContent = 'ACH';
  if (rightLabel) rightLabel.textContent = 'NON-ACH';

  // Pengamanan tampilan tombol kanan
  const isLockedShift1Greasing = (typeof isSmallGreasingNonAchLockedShift1 === 'function') && isSmallGreasingNonAchLockedShift1(job);
  const canShowNonAch = canNonAch && !isLockedShift1Greasing;
  if (rightContainer) {
    rightContainer.style.display = canShowNonAch ? '' : 'none';
  }
  if (buttonsGrid) {
    if (canShowNonAch) {
      buttonsGrid.className = 'grid grid-cols-2 gap-3.5 sm:gap-4 w-full px-1';
    } else {
      buttonsGrid.className = 'flex justify-center w-full px-1';
    }
  }

  toggleModal('modal-action-decision', true);
}
window.openActionDecision = openActionDecision;

function handleDecisionLeftClick() {
  toggleModal('modal-action-decision', false);
  openAchForm();
}

function handleDecisionRightClick() {
  const job = (typeof findJobById === 'function') ? findJobById(state.currentActionJobId) : null;
  if (job) {
    if (typeof isSmallGreasingNonAchLockedShift1 === 'function' && isSmallGreasingNonAchLockedShift1(job)) {
      showToast('Unit PC200 / D85 di Shift 1 tidak dapat di-Non-ACH karena masih dapat dikerjakan di Shift 2.', 'warning');
      return;
    }
    const intervalDays = (typeof getScheduleIntervalDays === 'function') ? getScheduleIntervalDays(job) : 1;
    const canNonAch = (intervalDays <= 1) || ((typeof isJobEligibleForNonAch === 'function') ? isJobEligibleForNonAch(job) : true);
    if (intervalDays > 1 && !canNonAch) {
      showToast(`Pemberitahuan: Jadwal ini memiliki interval ${intervalDays} hari. Opsi NON-ACH hanya dapat dilakukan pada H-1 sebelum pergantian jadwal.`, 'warning');
      return;
    }
  }
  toggleModal('modal-action-decision', false);
  const isJobRequest = isJobAnOrderRequest(job);
  if (isJobRequest) {
    openJobReqCancelModal();
  } else {
    openNonAchForm();
  }
}

function openJobReqCancelModal() {
  const job = findJobById(state.currentActionJobId);
  if (!job) return;
  const unitLabel = document.getElementById('cancel-jobreq-unit-label');
  const reasonInput = document.getElementById('cancel-jobreq-reason');
  if (unitLabel) unitLabel.textContent = `Unit: ${job.noLambung} • ${formatClusterLabel(job.cluster)} (${job.lokasi})`;
  if (reasonInput) reasonInput.value = '';
  toggleModal('modal-jobreq-cancel', true);
}

function submitJobReqCancel(event) {
  if (event) event.preventDefault();
  const job = findJobById(state.currentActionJobId);
  if (!job) return;
  const reason = document.getElementById('cancel-jobreq-reason')?.value.trim() || 'Dibatalkan di lapangan';
  job.status = 'cancel';
  job.isPending = false;
  job.isLocked = true;
  job.keterangan = `[CANCEL]: ${reason}`;
  if (typeof lockJobHistorySnapshot === 'function') {
    lockJobHistorySnapshot(job, 'CANCEL', job.keterangan);
  }
  toggleModal('modal-jobreq-cancel', false);
  showToast(`Job Request unit ${job.noLambung} telah dibatalkan (CANCEL) & dipindahkan ke Riwayat!`, 'warning');
  notifyDataChanged({ source: 'cancel_jobreq', jobId: job.id, orderId: job.id });
}

// Helper untuk mengubah URL Google Drive ke direct view CDN yang cepat dan otomatis tampil di browser
function formatDriveImageUrl(url) {
  if (!url || typeof url !== 'string') return '';
  if (url.startsWith('data:image/')) return url;
  // Ekstraksi File ID Google Drive jika berbentuk link view / open
  const m1 = url.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (m1 && m1[1]) return `https://lh3.googleusercontent.com/d/${m1[1]}`;
  const m2 = url.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (m2 && m2[1]) return `https://lh3.googleusercontent.com/d/${m2[1]}`;
  return url;
}
window.formatDriveImageUrl = formatDriveImageUrl;

// Helper kompresi gambar via canvas HTML5 + Auto Watermark Footer Putih untuk Kamera HP
function compressImageFile(file, maxDim = 1024, quality = 0.70, watermarkOptions = null) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = function (e) {
      const img = new Image();
      img.onerror = reject;
      img.onload = function () {
        let width = img.width;
        let height = img.height;
        if (width > height) {
          if (width > maxDim) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          }
        } else {
          if (height > maxDim) {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }

        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');

        if (watermarkOptions && watermarkOptions.enabled) {
          // Ukuran Footer Putih Proporsional (Tinggi ditambah 10% sesuai instruksi user, panjang normal, tanpa garis hijau)
          const baseFooterHeight = Math.max(48, Math.min(70, Math.round(width * 0.055)));
          const footerHeight = Math.round(baseFooterHeight * 1.10);
          canvas.width = width;
          canvas.height = height + footerHeight;

          // 1. Gambar foto asli di bagian atas kanvas (0, 0, width, height)
          ctx.drawImage(img, 0, 0, width, height);

          // 2. Gambar background footer putih bersih solid (panjang normal, tanpa garis hijau emerald)
          const footerY = height;
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, footerY, width, footerHeight);

          // 3. Pengaturan Teks Footer di Tengah Vertikal
          let fontSize = Math.max(13, Math.min(20, Math.round(footerHeight * 0.35)));
          const textBaselineY = footerY + Math.round(footerHeight / 2) + Math.round(fontSize * 0.35);
          const paddingX = Math.max(12, Math.round(width * 0.02));

          const leftText = (watermarkOptions.armada || 'ARMADA').toUpperCase();
          const rightText = watermarkOptions.timestamp || `SE-${getEffectiveTodayString()}`;

          // Proteksi agar teks sisi kiri & kanan tidak bertumpuk jika kanvas sempit
          ctx.font = `bold ${fontSize + 1}px system-ui, -apple-system, sans-serif`;
          let leftWidth = ctx.measureText(leftText).width;
          ctx.font = `bold ${fontSize}px "SF Mono", Menlo, Consolas, monospace, sans-serif`;
          let rightWidth = ctx.measureText(rightText).width;

          if (leftWidth + rightWidth + (paddingX * 2.5) > width) {
            fontSize = Math.max(11, Math.round(fontSize * 0.8));
          }

          // Sisi Kiri: Nama Armada (Font Bold, Hitam Slate-900)
          ctx.font = `bold ${fontSize + 1}px system-ui, -apple-system, sans-serif`;
          ctx.fillStyle = '#0F172A';
          ctx.textAlign = 'left';
          ctx.fillText(leftText, paddingX, textBaselineY);

          // Sisi Kanan: SE-timestamp (Ujung kanan footer putih)
          ctx.font = `bold ${fontSize}px "SF Mono", Menlo, Consolas, monospace, sans-serif`;
          ctx.fillStyle = '#1E293B';
          ctx.textAlign = 'right';
          ctx.fillText(rightText, width - paddingX, textBaselineY);

        } else {
          canvas.width = width;
          canvas.height = height;
          ctx.drawImage(img, 0, 0, width, height);
        }

        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  });
}

// Trigger ambil foto kamera HP dengan validasi armada
function triggerAchPhotoCamera() {
  const armadaRaw = (document.getElementById('ach-lt-custom')?.value || document.getElementById('search-ach-lt-custom')?.value || '').trim();
  const hasArmada = Boolean(armadaRaw && armadaRaw !== '-' && !armadaRaw.startsWith('--'));
  if (!hasArmada) {
    if (typeof showToast === 'function') {
      showToast('Opsi ambil foto akan aktif ketika armada telah dipilih!', 'warning');
    }
    const searchInp = document.getElementById('search-ach-lt-custom');
    if (searchInp) {
      searchInp.scrollIntoView({ behavior: 'smooth', block: 'center' });
      searchInp.focus();
    }
    return;
  }
  const camInp = document.getElementById('ach-photo-camera-input');
  if (camInp) camInp.click();
}
window.triggerAchPhotoCamera = triggerAchPhotoCamera;

// Aturan Baru: Eviden foto tidak akan muncul dulu sebelum memilih armada (untuk generate watermark)
function updateAchPhotoVisibility() {
  const container = document.getElementById('ach-photo-container');
  if (!container) return;

  const job = (typeof findJobById === 'function' && state.currentActionJobId) ? findJobById(state.currentActionJobId) : null;
  const isJobRequest = job ? (typeof isJobAnOrderRequest === 'function' && isJobAnOrderRequest(job)) : false;

  // Jika Job Request: sembunyikan foto total
  if (isJobRequest) {
    container.classList.add('hidden');
    return;
  }

  container.classList.remove('hidden');

  // Periksa apakah Armada sudah terisi / dipilih
  const armadaSelectVal = (document.getElementById('ach-lt-custom')?.value || '').trim();
  const armadaSearchVal = (document.getElementById('search-ach-lt-custom')?.value || '').trim();
  const activeArmada = armadaSelectVal || armadaSearchVal;
  const hasArmada = Boolean(activeArmada && activeArmada !== '-' && !activeArmada.startsWith('--'));

  const noticeBox = document.getElementById('ach-photo-armada-required-notice');
  const uploadBox = document.getElementById('ach-photo-upload-box');
  const statusMsg = document.getElementById('ach-photo-status-msg');
  const photoSlots = document.getElementById('ach-photo-slots');

  if (!hasArmada) {
    // Armada belum terisi -> SEMBUNYIKAN pengisian eviden/foto & tampilkan notice
    if (noticeBox) noticeBox.classList.remove('hidden');
    if (uploadBox) uploadBox.classList.add('hidden');
    if (statusMsg) statusMsg.classList.add('hidden');
    if (photoSlots) photoSlots.classList.add('hidden');
  } else {
    // Armada sudah terisi -> MUNCULKAN pengisian eviden/foto & sembunyikan notice
    if (noticeBox) noticeBox.classList.add('hidden');
    if (uploadBox) uploadBox.classList.remove('hidden');
    if (statusMsg) statusMsg.classList.remove('hidden');
    if (photoSlots) photoSlots.classList.remove('hidden');
  }
}
window.updateAchPhotoVisibility = updateAchPhotoVisibility;

// Render Preview Foto (1 Tombol Utama + Thumbnail Cards yang BISA DIKLIK & DI-ZOOM + Tombol Hapus)
function renderAchPhotoSlots() {
  const container = document.getElementById('ach-photo-slots');
  const countBadge = document.getElementById('ach-photo-count-badge');
  const hint = document.getElementById('ach-photo-validation-hint');
  if (!container) return;
  container.innerHTML = '';

  if (!Array.isArray(state.currentAchPhotos)) {
    state.currentAchPhotos = [];
  }

  // Ambil foto yang tidak kosong
  const validPhotos = state.currentAchPhotos.filter(p => p && typeof p === 'string' && p.trim() !== '');
  window.__currentAchPreviewPhotos = validPhotos;

  const actJob = (typeof findJobById === 'function' && state.currentActionJobId) ? findJobById(state.currentActionJobId) : null;
  const unitLabel = actJob && actJob.noLambung ? actJob.noLambung : '';

  if (countBadge) {
    countBadge.textContent = `${validPhotos.length} foto terpilih`;
  }

  if (hint) {
    if (validPhotos.length < 2) {
      hint.className = 'text-rose-600 font-bold';
      hint.textContent = `Wajib minimal 2 foto (kurang ${2 - validPhotos.length} lagi)`;
    } else if (validPhotos.length > 5) {
      hint.className = 'text-rose-600 font-bold';
      hint.textContent = 'Maksimal 5 foto (kelebihan)';
    } else {
      hint.className = 'text-emerald-600 font-bold';
      hint.textContent = `✓ ${validPhotos.length} foto siap dilampirkan (klik foto untuk zoom)`;
    }
  }

  validPhotos.forEach((photo, idx) => {
    const slot = document.createElement('div');
    const isDrive = photo && typeof photo === 'string' && photo.startsWith('http');
    const directSrc = formatDriveImageUrl(photo);
    const titleStr = unitLabel ? `Eviden Foto - ${unitLabel}` : 'Eviden Foto';
    slot.className = 'relative border border-slate-200 bg-slate-50 rounded-xl overflow-hidden shadow-2xs group cursor-pointer hover:border-brand-500 hover:shadow-md transition';
    slot.innerHTML = `
      <div class="aspect-4/3 w-full bg-slate-900 overflow-hidden flex items-center justify-center relative cursor-pointer" onclick="openPhotoPreview(window.__currentAchPreviewPhotos, '${titleStr}', ${idx}, '${unitLabel}')">
        <img src="${directSrc}" class="w-full h-full object-cover group-hover:scale-105 transition duration-200" alt="Foto ${idx + 1}">
        <!-- Overlay Info Klik Zoom -->
        <div class="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex flex-col items-center justify-center text-white transition-opacity duration-150 p-2 text-center pointer-events-none">
          <span class="text-base mb-0.5">🔍</span>
          <span class="text-[10px] font-bold bg-black/60 px-2 py-0.5 rounded-full backdrop-blur-xs">Klik untuk Zoom</span>
        </div>
      </div>
      <div class="p-1.5 bg-white flex items-center justify-between border-t border-slate-100 cursor-pointer" onclick="openPhotoPreview(window.__currentAchPreviewPhotos, '${titleStr}', ${idx}, '${unitLabel}')">
        <span class="text-[9.5px] font-bold text-slate-700 flex items-center space-x-1">
          <span>Foto ${idx + 1}</span>
          <span class="text-slate-400 text-[9px]">🔍</span>
        </span>
        <span class="text-[8px] font-extrabold px-1.5 py-0.2 rounded ${isDrive ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}">
          ${isDrive ? 'Drive' : 'Lokal'}
        </span>
      </div>
      <button type="button" onclick="event.stopPropagation(); removeAchPhoto(${idx});"
        title="Hapus foto ini"
        class="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-rose-600 hover:bg-rose-700 text-white flex items-center justify-center text-xs font-bold shadow-md cursor-pointer transition z-10">
        ×
      </button>
    `;
    container.appendChild(slot);
  });
}

// Handler Pemilihan Multi Foto (Galeri / Kamera HP): Min 2 - Max 5 Foto
async function handleMultipleAchPhotoSelect(event, isCamera = false) {
  const files = Array.from(event.target.files || []);
  if (!files || files.length === 0) return;

  if (!Array.isArray(state.currentAchPhotos)) {
    state.currentAchPhotos = [];
  }

  // Bersihkan array dari elemen kosong
  state.currentAchPhotos = state.currentAchPhotos.filter(p => p && typeof p === 'string' && p.trim() !== '');

  const currentCount = state.currentAchPhotos.length;
  let filesToProcess = files;

  // Cek jika pemilihan kali ini melebihi 5
  if (files.length > 5) {
    showToast('Maksimal 5 foto! Sistem otomatis membatasi 5 foto pertama.', 'warning');
    filesToProcess = files.slice(0, 5);
  }

  // Cek total setelah digabung
  if (currentCount + filesToProcess.length > 5) {
    const allowed = Math.max(0, 5 - currentCount);
    if (allowed <= 0) {
      showToast('Maksimal 5 foto telah tercapai. Hapus foto yang ada terlebih dahulu jika ingin mengganti.', 'warning');
      event.target.value = '';
      return;
    }
    showToast(`Maksimal 5 foto diperbolehkan! Hanya menambahkan ${allowed} foto berikutnya.`, 'warning');
    filesToProcess = filesToProcess.slice(0, allowed);
  }

  const totalAfter = currentCount + filesToProcess.length;
  if (totalAfter < 2) {
    showToast(`Perhatian: Minimal 2 foto wajib dilampirkan! (Saat ini baru ${totalAfter} foto terpilih)`, 'warning');
  } else {
    showToast(`Memproses ${filesToProcess.length} foto terpilih...`, 'info');
  }

  // Reset file input agar pengguna dapat memilih lagi
  event.target.value = '';

  const job = (typeof findJobById === 'function' && state.currentActionJobId) ? findJobById(state.currentActionJobId) : null;
  const unit = job ? job.noLambung : 'UNIT';
  const category = job ? (job.cat || 'ACH') : 'ACH';

  // Persiapkan Watermark Footer jika foto diambil dari kamera HP
  let watermarkOptions = null;
  if (isCamera) {
    const armadaRaw = (document.getElementById('ach-lt-custom')?.value || document.getElementById('search-ach-lt-custom')?.value || (job ? (job.armada || job.armadaUnit || job.ltUnit || job.wtUnit) : '') || '').trim();
    const cleanArmada = armadaRaw.replace(/\s*\(.*?\)/g, '').trim().toUpperCase() || armadaRaw || 'ARMADA';

    const now = new Date();
    const day = String(now.getDate()).padStart(2, '0');
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const year = now.getFullYear();
    const hours = String(now.getHours()).padStart(2, '0');
    const minutes = String(now.getMinutes()).padStart(2, '0');
    const seconds = String(now.getSeconds()).padStart(2, '0');
    const timestampStr = `${day}/${month}/${year} ${hours}:${minutes}:${seconds} WITA`;

    watermarkOptions = {
      enabled: true,
      armada: cleanArmada,
      rawArmada: armadaRaw,
      timestamp: `SE-${timestampStr}`,
      unit: unit || ''
    };
  }

  for (let i = 0; i < filesToProcess.length; i++) {
    const file = filesToProcess[i];
    try {
      const photoDataUrl = await compressImageFile(file, 1024, 0.70, watermarkOptions);
      state.currentAchPhotos.push(photoDataUrl);
      renderAchPhotoSlots();

      if (state.currentActionJobId) {
        safeStorage.setItem('SE_JOB_FOTOS_' + state.currentActionJobId, JSON.stringify(state.currentAchPhotos));
        const actJob = (typeof findJobById === 'function') ? findJobById(state.currentActionJobId) : null;
        if (actJob) {
          const actNoId = (typeof getJobNoId === 'function') ? getJobNoId(actJob) : (actJob.noId || actJob.no_id);
          if (actNoId && actNoId !== '-' && actNoId !== state.currentActionJobId) {
            safeStorage.setItem('SE_JOB_FOTOS_' + actNoId, JSON.stringify(state.currentAchPhotos));
          }
        }
      }
    } catch (err) {
      console.error('[Compress Photo Error]', err);
      showToast(`Gagal memproses berkas ${file.name}`, 'error');
    }
  }

  renderAchPhotoSlots();
  if (state.currentAchPhotos.length >= 2 && state.currentAchPhotos.length <= 5) {
    showToast(`${state.currentAchPhotos.length} foto berhasil dipilih (akan diunggah ke Google Drive saat klik Simpan)!`, 'success');
  }
}
window.handleMultipleAchPhotoSelect = handleMultipleAchPhotoSelect;

// HELPER: Upload satu foto Base64 ke Google Drive via Google Apps Script
// Memastikan kolom Job ID di Google Spreadsheet mengikuti NO ID baku yang ada pada Job Story / Riwayat Selesai
async function uploadBase64PhotoToDrive(photoDataUrl, unit, category, slotIdx, jobId, extraData = null) {
  const endpointUrl = APPS_SCRIPT_CONFIG.uploadEndpointUrl || safeStorage.getItem('SE_APPS_SCRIPT_URL') || '';
  if (!endpointUrl || !endpointUrl.trim().startsWith('http')) {
    throw new Error('URL Google Apps Script belum terpasang.');
  }

  // Pastikan Job ID yang dikirim ke spreadsheet adalah NO ID baku yang ada pada Job Story / Riwayat Selesai (DENGAN -HHMM)
  let finalJobId = '';

  // 1. Jika parameter jobId yang diberikan sudah membawa suffix jam -HHMM (contoh: LT-GRS-27102026-1-E1237-0740)
  if (jobId && /-\d{4}$/.test(String(jobId).trim())) {
    finalJobId = String(jobId).trim().toUpperCase();
    if (finalJobId.startsWith('PLT-')) finalJobId = finalJobId.replace('PLT-', 'LT-');
    if (finalJobId.startsWith('PWT-')) finalJobId = finalJobId.replace('PWT-', 'WT-');
  }

  let targetJob = jobId ? ((typeof findJobById === 'function') ? findJobById(jobId) : null) : null;
  if (!targetJob && jobId && window._bgJobQueue) {
    const bgQ = window._bgJobQueue[jobId] || Object.values(window._bgJobQueue).find(q => q.job?.targetHistId === jobId || q.job?.id === jobId);
    if (bgQ) targetJob = bgQ.job;
  }
  if (!targetJob && jobId && Array.isArray(state.jobHistory)) {
    targetJob = state.jobHistory.find(h => String(h.job_id) === String(jobId) || String(h.no_id) === String(jobId) || String(h.id) === String(jobId));
  }

  if (!finalJobId && targetJob) {
    if (targetJob.targetHistId && /-\d{4}$/.test(targetJob.targetHistId)) {
      finalJobId = targetJob.targetHistId;
    } else if (typeof getJobNoId === 'function') {
      const generated = getJobNoId(targetJob);
      if (generated && generated !== '-') finalJobId = generated;
    }
    if (!finalJobId && targetJob.noId && targetJob.noId !== '-') finalJobId = targetJob.noId;
    if (!finalJobId && targetJob.no_id && targetJob.no_id !== '-') finalJobId = targetJob.no_id;
    if (!finalJobId && targetJob.job_id && targetJob.job_id !== '-') finalJobId = targetJob.job_id;
  }

  // Jika jobId yang dioper sudah berupa No ID baku (LT-..., WT-..., PLT-..., atau PWT-...)
  if (!finalJobId && jobId && /^(LT|WT|PLT|PWT)-/i.test(String(jobId))) {
    let cleanId = String(jobId).toUpperCase();
    if (cleanId.startsWith('PLT-')) cleanId = cleanId.replace('PLT-', 'LT-');
    if (cleanId.startsWith('PWT-')) cleanId = cleanId.replace('PWT-', 'WT-');
    finalJobId = cleanId;
  }

  // Fallback jika tidak ditemukan objek job: gunakan jobId asli
  if (!finalJobId) {
    finalJobId = (typeof jobId === 'string' ? jobId : '') || '';
  }

  // GARANSI MUTLAK: Seluruh ID yang dikirim ke Google Sheets WAJIB membawa suffix -HHMM (Waktu Selesai Realisasi)
  if (finalJobId && !/-\d{4}$/.test(finalJobId)) {
    let timeSuffix = '';
    const endVal = (targetJob && targetJob.jamEnd && targetJob.jamEnd !== '-') ? targetJob.jamEnd : (document.getElementById('ach-jam-end')?.value || '');
    if (endVal && endVal.includes(':')) {
      timeSuffix = '-' + endVal.replace(':', '').trim();
    } else {
      const now = new Date();
      timeSuffix = '-' + String(now.getHours()).padStart(2, '0') + String(now.getMinutes()).padStart(2, '0');
    }
    finalJobId = finalJobId + timeSuffix;
  }

  // Ambil data personil & armada cadangan (backup data)
  const formArmadaRaw = (document.getElementById('ach-lt-custom')?.value || document.getElementById('ach-lt-unit')?.value || '').trim();
  const formArmada = formArmadaRaw.replace(/\s*\(.*?\)/g, '').trim().toUpperCase();
  const formOpt = (document.getElementById('ach-opt-name')?.value || document.getElementById('search-ach-opt-name')?.value || document.getElementById('ach-opt')?.value || '').trim();
  const formMp1 = (document.getElementById('ach-mp1-name')?.value || document.getElementById('search-ach-mp1-name')?.value || document.getElementById('ach-mp1')?.value || '').trim();
  const formMp2 = (document.getElementById('ach-mp2-name')?.value || document.getElementById('search-ach-mp2-name')?.value || document.getElementById('ach-mp2')?.value || '').trim();

  let rawArmada = (extraData && extraData.armada && extraData.armada !== '-') ? extraData.armada : ((targetJob ? (targetJob.armada || targetJob.armadaUnit || targetJob.armada_unit || targetJob.ltUnit || targetJob.wtUnit) : '') || formArmada || '-');
  const armadaVal = String(rawArmada || '-').replace(/\s*\(.*?\)/g, '').trim().toUpperCase() || '-';
  const optVal = (extraData && extraData.opt && extraData.opt !== '-') ? extraData.opt : ((targetJob ? (targetJob.opt || targetJob.opt_name || targetJob.operator) : '') || formOpt || '-');
  const mp1Val = (extraData && extraData.mp1 && extraData.mp1 !== '-') ? extraData.mp1 : ((targetJob ? (targetJob.mp1 || targetJob.manpower1) : '') || formMp1 || '-');
  const mp2Val = (extraData && extraData.mp2 && extraData.mp2 !== '-') ? extraData.mp2 : ((targetJob ? (targetJob.mp2 || targetJob.manpower2) : '') || formMp2 || '-');

  const payload = {
    base64: photoDataUrl,
    unit: unit || (targetJob ? targetJob.noLambung : 'UNIT'),
    category: category || (targetJob ? targetJob.cat : 'ACH'),
    slot: (typeof slotIdx === 'number' ? slotIdx + 1 : 1),
    jobId: finalJobId,
    armada: armadaVal,
    opt: optVal,
    mp1: mp1Val,
    mp2: mp2Val
  };

  const res = await fetch(endpointUrl, {
    method: 'POST',
    mode: 'cors',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(payload)
  });

  const resData = await res.json();
  const directUrl = resData && (resData.url || resData.directUrl);
  if (directUrl) {
    const slotZeroIdx = (typeof slotIdx === 'number' ? Math.max(0, slotIdx) : 0);
    if (!state.jobPhotosMap) state.jobPhotosMap = {};
    if (finalJobId) {
      if (!state.jobPhotosMap[finalJobId]) state.jobPhotosMap[finalJobId] = ['', '', '', '', ''];
      state.jobPhotosMap[finalJobId][slotZeroIdx] = directUrl;
      try { safeStorage.setItem('SE_JOB_FOTOS_' + finalJobId, JSON.stringify(state.jobPhotosMap[finalJobId])); } catch (e) { }
    }
    if (jobId && jobId !== finalJobId) {
      if (!state.jobPhotosMap[jobId]) state.jobPhotosMap[jobId] = ['', '', '', '', ''];
      state.jobPhotosMap[jobId][slotZeroIdx] = directUrl;
      try { safeStorage.setItem('SE_JOB_FOTOS_' + jobId, JSON.stringify(state.jobPhotosMap[jobId])); } catch (e) { }
    }
    return directUrl;
  }
  throw new Error(resData?.message || 'Gagal menyimpan foto ke Google Drive');
}
window.uploadBase64PhotoToDrive = uploadBase64PhotoToDrive;

/**
 * SINKRONISASI LOG FOTO DARI GOOGLE SPREADSHEET (CLOUD MULTI-DEVICE SYNC)
 * Mengambil riwayat URL foto Google Drive dari Google Sheet "Log Foto Operasional"
 * sehingga foto langsung tampil di semua peran (Admin, Basecontrol, Pengawas, MP) dan semua perangkat.
 */
async function loadRemotePhotoLogsFromGoogleSheet(targetJobId = null) {
  // Pada protokol file:///, browser membatasi CORS ke endpoint eksternal.
  // Seluruh data foto utama terpusat aman di Cloud Supabase & penyimpanan lokal.
  if (typeof window !== 'undefined' && window.location.protocol === 'file:') {
    return false;
  }
  try {
    const sheetCsvUrl = 'https://docs.google.com/spreadsheets/d/1zoDx6VZQkfwZ_rZ97qV3d-WVYC8KGBC7RN0c8aLQRSY/gviz/tq?tqx=out:csv&sheet=' + encodeURIComponent('Log Foto Operasional');
    const res = await fetch(sheetCsvUrl);
    if (!res.ok) return false;
    const csvText = await res.text();
    if (!csvText || !csvText.includes('Direct URL Gambar')) return false;

    const lines = csvText.split(/\r?\n/).filter(l => l.trim() !== '');
    if (lines.length <= 1) return false;

    if (!state.jobPhotosMap) state.jobPhotosMap = {};
    if (!state.unitDatePhotosMap) state.unitDatePhotosMap = {};

    function parseCsvLine(line) {
      const result = [];
      let current = '';
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const char = line[i];
        if (char === '"') {
          if (inQuotes && line[i + 1] === '"') {
            current += '"';
            i++;
          } else {
            inQuotes = !inQuotes;
          }
        } else if (char === ',' && !inQuotes) {
          result.push(current.trim());
          current = '';
        } else {
          current += char;
        }
      }
      result.push(current.trim());
      return result;
    }

    const headers = parseCsvLine(lines[0]);
    const idxUnit = headers.findIndex(h => h.toLowerCase().includes('unit') || h.toLowerCase().includes('lambung'));
    const idxKat = headers.findIndex(h => h.toLowerCase().includes('kategori'));
    const idxSlot = headers.findIndex(h => h.toLowerCase().includes('slot'));
    const idxJobId = headers.findIndex(h => h.toLowerCase().includes('job id'));
    const idxDirectUrl = headers.findIndex(h => h.toLowerCase().includes('direct url') || h.toLowerCase().includes('gambar'));
    const idxDriveUrl = headers.findIndex(h => h.toLowerCase().includes('link buka') || h.toLowerCase().includes('google drive'));
    const idxWaktu = headers.findIndex(h => h.toLowerCase().includes('waktu'));

    if (!state.jobPhotosMap) state.jobPhotosMap = {};
    if (!state.unitCatDatePhotosMap) state.unitCatDatePhotosMap = {};

    for (let i = 1; i < lines.length; i++) {
      const row = parseCsvLine(lines[i]);
      const jobId = (idxJobId !== -1 ? row[idxJobId] : '').replace(/^["']|["']$/g, '').trim();
      const unit = (idxUnit !== -1 ? row[idxUnit] : '').replace(/^["']|["']$/g, '').trim().toUpperCase();
      const kat = (idxKat !== -1 ? row[idxKat] : '').replace(/^["']|["']$/g, '').toLowerCase().trim();
      const slotRaw = (idxSlot !== -1 ? row[idxSlot] : '').replace(/[^0-9]/g, '');
      const slotNum = parseInt(slotRaw, 10);
      const slotIdx = (slotNum >= 1 && slotNum <= 5) ? slotNum - 1 : 0;
      const directUrl = (idxDirectUrl !== -1 ? row[idxDirectUrl] : '').replace(/^["']|["']$/g, '').trim();
      const driveUrl = (idxDriveUrl !== -1 ? row[idxDriveUrl] : '').replace(/^["']|["']$/g, '').trim();
      const photoUrl = directUrl || driveUrl;

      if (!photoUrl || !photoUrl.startsWith('http')) continue;

      // 1. Simpan berdasarkan Job ID unik yang spesifik
      if (jobId && jobId !== '-' && jobId.length > 5) {
        if (!state.jobPhotosMap[jobId]) state.jobPhotosMap[jobId] = ['', '', '', '', ''];
        state.jobPhotosMap[jobId][slotIdx] = photoUrl;
        const baseId = jobId.replace(/-\d{4}$/, '');
        if (!state.jobPhotosMap[baseId]) state.jobPhotosMap[baseId] = ['', '', '', '', ''];
        state.jobPhotosMap[baseId][slotIdx] = photoUrl;
      }

      // 2. Simpan juga berdasarkan kombinasi spesifik: NO_LAMBUNG + KATEGORI + TANGGAL + SHIFT + ROUND
      if (unit && idxWaktu !== -1) {
        const rawWaktu = row[idxWaktu] || '';
        const tglMatch = rawWaktu.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
        if (tglMatch) {
          const d = tglMatch[1].padStart(2, '0');
          const m = tglMatch[2].padStart(2, '0');
          const y = tglMatch[3];
          const dateIso = `${y}-${m}-${d}`;
          const isWtCat = (kat.includes('wash') || kat.includes('coal') || kat.includes('rom'));
          const roundSuffix = isWtCat ? (jobId.includes('-W2') ? '_W2' : '_W1') : '';

          // Ekstrak Shift dari Job ID baris sheet (misal: WT-WSC-02112026-1-... vs WT-WSC-02112026-2-...)
          const shiftMatch = jobId.match(/-\d{8}-([12])-/i) || jobId.match(/[-_]S([12])[-_]/i);
          const rowShift = shiftMatch ? shiftMatch[1] : (jobId.includes('-1-') ? '1' : (jobId.includes('-2-') ? '2' : ''));
          const shiftSuffix = rowShift ? `_S${rowShift}` : '';

          const unitCatKey = `${unit}_${kat}_${dateIso}${shiftSuffix}${roundSuffix}`;
          if (!state.unitCatDatePhotosMap[unitCatKey]) state.unitCatDatePhotosMap[unitCatKey] = ['', '', '', '', ''];
          state.unitCatDatePhotosMap[unitCatKey][slotIdx] = photoUrl;
        }
      }
    }

    const allJobs = [
      ...(state.lubetruckState?.jobs || []),
      ...(state.watertruckState?.jobs || []),
      ...(state.unscheduledLtJobs || []),
      ...(state.unscheduledWtJobs || []),
      ...(Array.isArray(state.jobHistory) ? state.jobHistory : [])
    ];

    allJobs.forEach(j => {
      if (!j) return;
      // PENGAMAN MUTLAK: Jadwal yang masih berstatus scheduled (belum dikerjakan) DILARANG disuntikkan foto riwayat!
      if (String(j.status || '').toLowerCase().trim() === 'scheduled') {
        j.fotos = [];
        return;
      }

      const jId = String(j.id || j.job_id || '');
      const jNoId = String(j.noId || j.no_id || '');

      // PENGAMAN MUTLAK: Job NON-ACH / KENDALA (Service, BD, Breakdown, Parkir) DILARANG disuntikkan foto fallback pencucian!
      const s = String(j.status || '').toLowerCase().trim();
      const isNonAch = (s === 'non_ach' || s === 'non-ach' || s === 'service' || s === 'bd' || s === 'breakdown' || s === 'parkir' || Boolean(j.alasanNonAch) || String(j.keterangan || '').includes('Non ACH') || String(j.keterangan || '').startsWith('[SERVICE]') || String(j.keterangan || '').startsWith('[BREAKDOWN]'));
      if (isNonAch) {
        if (jId) safeStorage.removeItem('SE_JOB_FOTOS_' + jId);
        if (jNoId && jNoId !== '-') safeStorage.removeItem('SE_JOB_FOTOS_' + jNoId);
        const cleanBaseNonAch = jId.replace(/-\d{4}$/, '');
        if (cleanBaseNonAch) safeStorage.removeItem('SE_JOB_FOTOS_' + cleanBaseNonAch);
        j.fotos = [];
        return;
      }

      const cleanBase = jId.replace(/-\d{4}$/, '');
      const cleanNoBase = jNoId.replace(/-\d{4}$/, '');
      const jUnit = String(j.noLambung || j.no_lambung || '').trim().toUpperCase();
      const jCat = String(j.cat || '').trim().toLowerCase();
      const jDate = j.tanggal || j.tanggal_rencana || j.tanggal_eksekusi || j.tanggalRealisasi || '';
      const isWtJob = (jCat === 'coal' || jCat === 'rom' || jCat === 'non_coal' || jCat === 'noncoal' || jId.startsWith('WT'));
      const jShift = (typeof extractShiftFromJob === 'function') ? extractShiftFromJob(j) : (j.shift || 1);
      const jRound = (typeof extractRoundFromJob === 'function') ? extractRoundFromJob(j) : ((typeof getJobWashingRound === 'function') ? getJobWashingRound(j) : (parseInt(j.washingRound || (jId.includes('-W2') ? 2 : 1), 10) || 1));
      const jUnitCatKey = (jUnit && jCat && jDate) ? `${jUnit}_${jCat}_${jDate}_S${jShift}${isWtJob ? `_W${jRound}` : ''}` : '';

      let photos = null;
      if (jId && state.jobPhotosMap[jId]) {
        photos = state.jobPhotosMap[jId];
      } else if (jNoId && jNoId !== '-' && state.jobPhotosMap[jNoId]) {
        photos = state.jobPhotosMap[jNoId];
      } else if (cleanBase && state.jobPhotosMap[cleanBase]) {
        photos = state.jobPhotosMap[cleanBase];
      } else if (cleanNoBase && cleanNoBase !== '-' && state.jobPhotosMap[cleanNoBase]) {
        photos = state.jobPhotosMap[cleanNoBase];
      } else if (jUnitCatKey && state.unitCatDatePhotosMap[jUnitCatKey]) {
        photos = state.unitCatDatePhotosMap[jUnitCatKey];
      }

      if (photos && photos.some(p => p && p.trim() !== '')) {
        if (!Array.isArray(j.fotos) || j.fotos.filter(p => p && p.trim() !== '').length < photos.filter(p => p && p.trim() !== '').length) {
          j.fotos = [...photos];
        }
        if (jId) safeStorage.setItem('SE_JOB_FOTOS_' + jId, JSON.stringify(photos));
        if (jNoId && jNoId !== '-' && jNoId !== jId) safeStorage.setItem('SE_JOB_FOTOS_' + jNoId, JSON.stringify(photos));
        if (cleanBase && cleanBase !== jId) safeStorage.setItem('SE_JOB_FOTOS_' + cleanBase, JSON.stringify(photos));
      }
    });

    if (state.activeTab === 'completed' && typeof renderCompletedTable === 'function') {
      renderCompletedTable();
    }

    const detailModalEl = document.getElementById('modal-job-detail');
    if (targetJobId && state.currentDetailJobId === targetJobId && detailModalEl && !detailModalEl.classList.contains('hidden')) {
      openJobDetailModal(targetJobId, true);
    }
    return true;
  } catch (err) {
    console.warn('[Google Sheet Photo Log Warning]', err);
    return false;
  }
}
window.loadRemotePhotoLogsFromGoogleSheet = loadRemotePhotoLogsFromGoogleSheet;

// SINKRONISASI FOTO DETAIL MODAL: Unggah foto lokal (base64) yang belum masuk Drive
async function syncDetailJobPhotosToGoogleDrive(jobId) {
  const targetId = jobId || state.currentDetailJobId;
  const job = findJobById(targetId);
  if (!job) return;

  let fotosArray = Array.isArray(job.fotos) ? [...job.fotos] : [];
  const savedKey = 'SE_JOB_FOTOS_' + job.id;
  const saved = safeStorage.getItem(savedKey);
  if (saved) {
    try {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) fotosArray = parsed;
    } catch (e) { }
  }

  const btnSync = document.getElementById('btn-sync-detail-photos');
  if (btnSync) {
    btnSync.disabled = true;
    btnSync.innerHTML = `
      <svg class="animate-spin w-3 h-3 text-white" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>
      <span>Mengunggah ke Drive...</span>
    `;
  }

  let uploadSuccessCount = 0;
  try {
    const syncPromises = fotosArray.map(async (src, i) => {
      if (src && typeof src === 'string' && src.startsWith('data:image/')) {
        const driveUrl = await uploadBase64PhotoToDrive(src, job.noLambung, job.cat, i, job.id, {
          armada: job.armada || job.armadaUnit || job.armada_unit || job.ltUnit || job.wtUnit || '-',
          opt: job.opt || job.opt_name || job.operator || '-',
          mp1: job.mp1 || job.manpower1 || '-',
          mp2: job.mp2 || job.manpower2 || '-',
          shift: job.shift || 1
        });
        if (driveUrl) {
          fotosArray[i] = driveUrl;
          uploadSuccessCount++;
        }
      }
    });
    await Promise.all(syncPromises);

    job.fotos = fotosArray;
    safeStorage.setItem(savedKey, JSON.stringify(fotosArray));
    const stdNoId = (typeof getJobNoId === 'function') ? getJobNoId(job) : (job.noId || job.no_id);
    if (stdNoId && stdNoId !== '-' && stdNoId !== job.id) {
      safeStorage.setItem('SE_JOB_FOTOS_' + stdNoId, JSON.stringify(fotosArray));
    }

    if (uploadSuccessCount > 0) {
      // Silent: showToast(`${uploadSuccessCount} foto berhasil masuk ke Google Drive!`, 'success');
    } else {
      // Silent: showToast('Seluruh foto sudah tersimpan di Google Drive.', 'info');
    }
  } catch (err) {
    console.error('[Sync Detail Photos Error]', err);
    showToast('Gagal sinkronisasi foto: ' + (err.message || 'Error jaringan'), 'error');
  } finally {
    const detailModalEl = document.getElementById('modal-job-detail');
    if (state.currentDetailJobId === targetId && detailModalEl && !detailModalEl.classList.contains('hidden')) {
      openJobDetailModal(targetId, true);
    }
  }
}
window.syncDetailJobPhotosToGoogleDrive = syncDetailJobPhotosToGoogleDrive;

// SINKRONISASI OTOMATIS BACKGROUND: Menelusuri seluruh foto base64 lokal di cache
async function syncAllPendingLocalPhotosToGoogleDrive() {
  const endpointUrl = APPS_SCRIPT_CONFIG.uploadEndpointUrl || safeStorage.getItem('SE_APPS_SCRIPT_URL') || '';
  if (!endpointUrl || !endpointUrl.trim().startsWith('http')) return;

  const allJobs = [
    ...(state.lubetruckState?.jobs || []),
    ...(state.watertruckState?.jobs || []),
    ...(state.unscheduledLtJobs || []),
    ...(state.unscheduledWtJobs || []),
    ...(Array.isArray(state.jobHistory) ? state.jobHistory : [])
  ];

  for (const job of allJobs) {
    if (!job || !job.id) continue;
    const savedKey = 'SE_JOB_FOTOS_' + job.id;
    let fotos = Array.isArray(job.fotos) ? [...job.fotos] : [];
    const saved = safeStorage.getItem(savedKey);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) fotos = parsed;
      } catch (e) { }
    }

    let hasPending = fotos.some(f => f && typeof f === 'string' && f.startsWith('data:image/'));
    if (hasPending) {
      let updated = false;
      for (let i = 0; i < fotos.length; i++) {
        const photo = fotos[i];
        if (photo && typeof photo === 'string' && photo.startsWith('data:image/')) {
          try {
            const driveUrl = await uploadBase64PhotoToDrive(photo, job.noLambung, job.cat, i, job.id, {
              armada: job.armada || job.armadaUnit || job.armada_unit || job.ltUnit || job.wtUnit || '-',
              opt: job.opt || job.opt_name || job.operator || '-',
              mp1: job.mp1 || job.manpower1 || '-',
              mp2: job.mp2 || job.manpower2 || '-',
              shift: job.shift || 1
            });
            if (driveUrl) {
              fotos[i] = driveUrl;
              updated = true;
            }
          } catch (e) {
            console.warn('[Auto-Sync Drive Warning]', e.message);
          }
        }
      }
      if (updated) {
        job.fotos = fotos;
        safeStorage.setItem(savedKey, JSON.stringify(fotos));
        const stdNoId = (typeof getJobNoId === 'function') ? getJobNoId(job) : (job.noId || job.no_id);
        if (stdNoId && stdNoId !== '-' && stdNoId !== job.id) {
          safeStorage.setItem('SE_JOB_FOTOS_' + stdNoId, JSON.stringify(fotos));
        }
        const detailModalEl = document.getElementById('modal-job-detail');
        if (state.currentDetailJobId === job.id && detailModalEl && !detailModalEl.classList.contains('hidden')) {
          openJobDetailModal(job.id, true);
        }
      }
    }
  }
}
window.syncAllPendingLocalPhotosToGoogleDrive = syncAllPendingLocalPhotosToGoogleDrive;

async function handleAchPhotoUpload(event, slotIdx) {
  const file = event.target.files && event.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = function (e) {
    const img = new Image();
    img.onload = async function () {
      const canvas = document.createElement('canvas');
      const maxDim = 1200;
      let width = img.width;
      let height = img.height;
      if (width > height) {
        if (width > maxDim) {
          height = Math.round((height * maxDim) / width);
          width = maxDim;
        }
      } else {
        if (height > maxDim) {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }
      }
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, width, height);
      const photoDataUrl = canvas.toDataURL('image/jpeg', 0.85);

      // Preview lokal langsung tampil cepat (pengunggahan ke Drive dilakukan saat klik Simpan)
      state.currentAchPhotos[slotIdx] = photoDataUrl;
      renderAchPhotoSlots();

      // Simpan cadangan foto lokal agar tidak hilang (pada raw ID dan No ID)
      if (state.currentActionJobId) {
        safeStorage.setItem('SE_JOB_FOTOS_' + state.currentActionJobId, JSON.stringify(state.currentAchPhotos));
        const actJob = (typeof findJobById === 'function') ? findJobById(state.currentActionJobId) : null;
        if (actJob) {
          const actNoId = (typeof getJobNoId === 'function') ? getJobNoId(actJob) : (actJob.noId || actJob.no_id);
          if (actNoId && actNoId !== '-' && actNoId !== state.currentActionJobId) {
            safeStorage.setItem('SE_JOB_FOTOS_' + actNoId, JSON.stringify(state.currentAchPhotos));
          }
        }
      }
      showToast(`Foto ${slotIdx + 1} terpilih (akan diunggah ke Google Drive saat klik Simpan)`, 'info');
    };
    img.src = e.target.result;
  };
  reader.readAsDataURL(file);
}

function removeAchPhoto(slotIdx) {
  if (Array.isArray(state.currentAchPhotos) && slotIdx >= 0 && slotIdx < state.currentAchPhotos.length) {
    state.currentAchPhotos.splice(slotIdx, 1);
    if (state.currentActionJobId) {
      safeStorage.setItem('SE_JOB_FOTOS_' + state.currentActionJobId, JSON.stringify(state.currentAchPhotos));
    }
    renderAchPhotoSlots();
    showToast('Foto berhasil dihapus', 'info');
  }
}

// =========================================================================
// SEARCHABLE DROPDOWN COMPONENT UNTUK FORM ACH (NAMA OPT, MP 1, MP 2)
// =========================================================================
window._searchablePersonnelData = {
  'ach-lt-custom': [],
  'ach-opt-name': [],
  'ach-mp1-name': [],
  'ach-mp2-name': []
};

// Flag proteksi: menandai personil yang telah diubah atau dihapus manual oleh user
// agar TIDAK ditimpa kembali secara otomatis oleh background roster sync
window._achPersonnelManualOverride = {
  'ach-opt-name': false,
  'ach-mp1-name': false,
  'ach-mp2-name': false
};

window._suppressSearchableOpen = false;

function openSearchableDropdown(fieldId) {
  if (window._suppressSearchableOpen) return;
  ['ach-lt-custom', 'ach-opt-name', 'ach-mp1-name', 'ach-mp2-name', 'direct-opt-name', 'direct-mp1-name', 'direct-mp2-name'].forEach(id => {
    if (id !== fieldId) closeSearchableDropdown(id);
  });
  const dropdownEl = document.getElementById(`dropdown-${fieldId}`);
  const inputEl = document.getElementById(`search-${fieldId}`);
  if (!dropdownEl) return;
  dropdownEl.classList.remove('hidden');
  // Tampilkan seluruh daftar nama (query kosong) saat pertama kali dibuka agar user dapat melihat semua pilihan
  filterSearchableDropdown(fieldId, '');
  if (inputEl) {
    inputEl.select();
  }
}
window.openSearchableDropdown = openSearchableDropdown;

function closeSearchableDropdown(fieldId) {
  const dropdownEl = document.getElementById(`dropdown-${fieldId}`);
  if (dropdownEl) dropdownEl.classList.add('hidden');
}
window.closeSearchableDropdown = closeSearchableDropdown;

function closeAllSearchableDropdowns() {
  ['ach-lt-custom', 'ach-opt-name', 'ach-mp1-name', 'ach-mp2-name', 'direct-opt-name', 'direct-mp1-name', 'direct-mp2-name'].forEach(id => {
    closeSearchableDropdown(id);
  });
  if (typeof closeDirectArmadaDropdown === 'function') {
    closeDirectArmadaDropdown();
  }
  if (typeof closeDirectKodeUnitDropdown === 'function') {
    closeDirectKodeUnitDropdown();
  }
}
window.closeAllSearchableDropdowns = closeAllSearchableDropdowns;

function toggleSearchableDropdown(e, fieldId) {
  if (e) {
    if (typeof e.preventDefault === 'function') e.preventDefault();
    if (typeof e.stopPropagation === 'function') e.stopPropagation();
  }
  const dropdownEl = document.getElementById(`dropdown-${fieldId}`);
  if (dropdownEl && !dropdownEl.classList.contains('hidden')) {
    closeSearchableDropdown(fieldId);
  } else {
    openSearchableDropdown(fieldId);
  }
}
window.toggleSearchableDropdown = toggleSearchableDropdown;

function filterSearchableDropdown(fieldId, query = '') {
  const dropdownEl = document.getElementById(`dropdown-${fieldId}`);
  const clearBtn = document.getElementById(`clear-${fieldId}`);
  if (!dropdownEl) return;

  const rawList = window._searchablePersonnelData[fieldId] || [];
  const cleanQ = String(query || '').trim().toLowerCase();

  if (clearBtn) {
    const inputEl = document.getElementById(`search-${fieldId}`);
    const curVal = (inputEl ? inputEl.value : cleanQ).trim();
    if (curVal !== '' && curVal !== '-') clearBtn.classList.remove('hidden');
    else clearBtn.classList.add('hidden');
  }

  const filtered = cleanQ === ''
    ? rawList
    : rawList.filter(item => String(item.value || '').toLowerCase().includes(cleanQ) || String(item.label || '').toLowerCase().includes(cleanQ) || String(item.cluster || '').toLowerCase().includes(cleanQ));

  const nativeSelect = document.getElementById(fieldId);
  if (cleanQ !== '' && nativeSelect) {
    const exactMatch = rawList.find(item => item.value && (item.value.toLowerCase() === cleanQ || item.label.toLowerCase() === cleanQ));
    if (exactMatch) {
      nativeSelect.value = exactMatch.value;
    }
  }
  const currentSelectedVal = nativeSelect ? nativeSelect.value : '';

  dropdownEl.innerHTML = '';
  if (filtered.length === 0) {
    dropdownEl.innerHTML = `
      <div class="px-3 py-2.5 text-center text-slate-400 italic">
        <span>${fieldId === 'ach-lt-custom' ? 'Armada tidak ditemukan' : 'Nama tidak ditemukan'}</span>
      </div>
    `;
    return;
  }

  const createOptionClickHandler = (item) => {
    return (e) => {
      if (e) {
        if (typeof e.preventDefault === 'function') e.preventDefault();
        if (typeof e.stopPropagation === 'function') e.stopPropagation();
      }
      if (['ach-opt-name', 'ach-mp1-name', 'ach-mp2-name'].includes(fieldId)) {
        if (!window._achPersonnelManualOverride) window._achPersonnelManualOverride = {};
        window._achPersonnelManualOverride[fieldId] = true;
      }
      selectSearchableOption(fieldId, item.value, item.label, true);
    };
  };

  // Khusus Armada: Kelompokkan per Cluster (UTARA, TENGAH, SELATAN, WORKSHOP, dll)
  if (fieldId === 'ach-lt-custom') {
    const grouped = {};
    filtered.forEach(item => {
      if (!item.value) return;
      const cName = (item.cluster || 'LAINNYA').toUpperCase();
      if (!grouped[cName]) grouped[cName] = [];
      grouped[cName].push(item);
    });

    Object.keys(grouped).forEach(cName => {
      const header = document.createElement('div');
      header.className = 'px-3 py-1 bg-slate-100 font-bold text-slate-600 text-[10px] uppercase tracking-wider sticky top-0 z-10';
      header.textContent = cName;
      dropdownEl.appendChild(header);

      grouped[cName].forEach(item => {
        const isSelected = (item.value === currentSelectedVal);
        const row = document.createElement('div');
        row.className = `px-3 py-2 text-left cursor-pointer transition flex items-center justify-between ${isSelected ? 'bg-emerald-50 text-emerald-800 font-bold' : 'hover:bg-slate-50 text-slate-800 font-semibold'}`;
        if (isSelected) row.setAttribute('data-selected', 'true');

        let labelHtml = item.label;
        if (cleanQ !== '' && item.value !== '') {
          const idx = item.label.toLowerCase().indexOf(cleanQ);
          if (idx !== -1) {
            const before = item.label.slice(0, idx);
            const match = item.label.slice(idx, idx + cleanQ.length);
            const after = item.label.slice(idx + cleanQ.length);
            labelHtml = `${before}<span class="text-brand-600 bg-brand-50 font-bold underline">${match}</span>${after}`;
          }
        }

        row.innerHTML = `
          <span class="truncate font-mono">${labelHtml}</span>
          ${isSelected ? '<svg class="w-3.5 h-3.5 text-emerald-600 flex-shrink-0 ml-1.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M5 13l4 4L19 7"></path></svg>' : ''}
        `;
        const pickHandler = createOptionClickHandler(item);
        row.onclick = pickHandler;
        row.onmousedown = (e) => {
          if (e) {
            if (typeof e.preventDefault === 'function') e.preventDefault();
            if (typeof e.stopPropagation === 'function') e.stopPropagation();
          }
        };
        row.ontouchend = pickHandler;
        dropdownEl.appendChild(row);
      });
    });
  } else {
    filtered.forEach(item => {
      const isSelected = (item.value === currentSelectedVal);
      const row = document.createElement('div');
      row.className = `px-3 py-2 text-left cursor-pointer transition flex items-center justify-between ${isSelected ? 'bg-emerald-50 text-emerald-800 font-bold' : 'hover:bg-slate-50 text-slate-800 font-semibold'}`;
      if (isSelected) row.setAttribute('data-selected', 'true');

      let labelHtml = item.label;
      if (cleanQ !== '' && item.value !== '' && item.value !== '-') {
        const idx = item.label.toLowerCase().indexOf(cleanQ);
        if (idx !== -1) {
          const before = item.label.slice(0, idx);
          const match = item.label.slice(idx, idx + cleanQ.length);
          const after = item.label.slice(idx + cleanQ.length);
          labelHtml = `${before}<span class="text-brand-600 bg-brand-50 font-bold underline">${match}</span>${after}`;
        }
      }

      row.innerHTML = `
        <span class="truncate">${labelHtml}</span>
        ${isSelected ? '<svg class="w-3.5 h-3.5 text-emerald-600 flex-shrink-0 ml-1.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M5 13l4 4L19 7"></path></svg>' : ''}
      `;
      const pickHandler = createOptionClickHandler(item);
      row.onclick = pickHandler;
      row.onmousedown = (e) => {
        if (e) {
          if (typeof e.preventDefault === 'function') e.preventDefault();
          if (typeof e.stopPropagation === 'function') e.stopPropagation();
        }
      };
      row.ontouchend = pickHandler;
      dropdownEl.appendChild(row);
    });
  }

  // Auto-scroll ke posisi opsi yang sedang terpilih agar nyaman di HP
  try {
    const selectedEl = dropdownEl.querySelector('[data-selected="true"]');
    if (selectedEl && cleanQ === '') {
      setTimeout(() => selectedEl.scrollIntoView({ block: 'nearest' }), 10);
    }
  } catch (e) { }
}
window.filterSearchableDropdown = filterSearchableDropdown;

function selectSearchableOption(fieldId, value, customLabel, isUserManualAction = false) {
  if (isUserManualAction && ['ach-opt-name', 'ach-mp1-name', 'ach-mp2-name'].includes(fieldId)) {
    if (!window._achPersonnelManualOverride) window._achPersonnelManualOverride = {};
    window._achPersonnelManualOverride[fieldId] = true;
  }

  const nativeSelect = document.getElementById(fieldId);
  const inputEl = document.getElementById(`search-${fieldId}`);
  const clearBtn = document.getElementById(`clear-${fieldId}`);

  if (nativeSelect) {
    if (value && value !== '-' && ![...nativeSelect.options].some(o => o.value === value)) {
      const opt = document.createElement('option');
      opt.value = value;
      opt.textContent = customLabel || value;
      nativeSelect.appendChild(opt);
    }
    if (value && value !== '-' && window._searchablePersonnelData && window._searchablePersonnelData[fieldId]) {
      if (!window._searchablePersonnelData[fieldId].some(item => item.value === value)) {
        window._searchablePersonnelData[fieldId].push({ value: value, label: customLabel || value });
      }
    }
    const prevVal = nativeSelect.value;
    nativeSelect.value = value || '';
    // PENTING: Hanya dispatch event 'change' jika nilai native select benar-benar berubah!
    // Mencegah Armada me-reset personil jika pengguna hanya mengklik opsi yang sama atau mengklik di luar field
    if (prevVal !== (value || '')) {
      try {
        const ev = new Event('change', { bubbles: true });
        nativeSelect.dispatchEvent(ev);
      } catch (e) { }
    }
  }

  if (inputEl) {
    if (!value || value === '') inputEl.value = '';
    else if (value === '-') inputEl.value = '- (Tidak Ada)';
    else if (customLabel) inputEl.value = customLabel;
    else {
      const matchedItem = (window._searchablePersonnelData[fieldId] || []).find(i => i.value === value);
      inputEl.value = (matchedItem ? matchedItem.label : value) || '';
    }
  }

  if (clearBtn) {
    if (value && value !== '' && value !== '-') clearBtn.classList.remove('hidden');
    else clearBtn.classList.add('hidden');
  }

  if (fieldId === 'ach-lt-custom' && typeof updateAchPhotoVisibility === 'function') {
    updateAchPhotoVisibility();
  }

  closeSearchableDropdown(fieldId);
}
window.selectSearchableOption = selectSearchableOption;

function clearSearchableSelect(fieldId, openDropdown = false) {
  if (['ach-opt-name', 'ach-mp1-name', 'ach-mp2-name'].includes(fieldId)) {
    if (!window._achPersonnelManualOverride) window._achPersonnelManualOverride = {};
    window._achPersonnelManualOverride[fieldId] = true;
  }

  const nativeSelect = document.getElementById(fieldId);
  const inputEl = document.getElementById(`search-${fieldId}`);
  const clearBtn = document.getElementById(`clear-${fieldId}`);

  if (nativeSelect) {
    const prevVal = nativeSelect.value;
    nativeSelect.value = '';
    if (prevVal !== '') {
      try {
        const ev = new Event('change', { bubbles: true });
        nativeSelect.dispatchEvent(ev);
      } catch (e) { }
    }
  }

  if (inputEl) {
    inputEl.value = '';
    if (openDropdown) {
      inputEl.focus();
    }
  }

  if (clearBtn) clearBtn.classList.add('hidden');

  // Khusus armada: jika armada di-clear, kosongkan juga personil yang terkait
  if (fieldId === 'ach-lt-custom') {
    const job = (typeof findJobById === 'function') ? findJobById(state.currentActionJobId) : null;
    const isWashing = job ? Boolean(job.targetType === 'WT' || ['coal', 'rom', 'non_coal'].includes(job.cat)) : false;
    populateAchPersonnelSelects('', '', '', isWashing);
    clearSearchableSelect('ach-opt-name', false);
    clearSearchableSelect('ach-mp1-name', false);
    clearSearchableSelect('ach-mp2-name', false);
    if (typeof updateAchPhotoVisibility === 'function') {
      updateAchPhotoVisibility();
    }
  }

  if (openDropdown) {
    // Buka dropdown opsi nama hanya jika diminta eksplisit (misal user klik tombol X)
    openSearchableDropdown(fieldId);
  } else {
    closeSearchableDropdown(fieldId);
  }
}
window.clearSearchableSelect = clearSearchableSelect;

// Handler terpadu untuk tombol X (Clear) yang ramah touch & desktop
function handleClearSearchableClick(e, fieldId) {
  if (e) {
    if (typeof e.preventDefault === 'function') e.preventDefault();
    if (typeof e.stopPropagation === 'function') e.stopPropagation();
  }
  clearSearchableSelect(fieldId, true);
}
window.handleClearSearchableClick = handleClearSearchableClick;

// Menutup popup dropdown jika user mengklik area lain
if (!window._searchableDropdownListenerAttached) {
  document.addEventListener('click', (e) => {
    ['ach-lt-custom', 'ach-opt-name', 'ach-mp1-name', 'ach-mp2-name', 'direct-opt-name', 'direct-mp1-name', 'direct-mp2-name'].forEach(fieldId => {
      const dropdownEl = document.getElementById(`dropdown-${fieldId}`);
      if (!dropdownEl || dropdownEl.classList.contains('hidden')) return;
      const container = document.getElementById(`container-${fieldId}`);
      if (container && !container.contains(e.target)) {
        closeSearchableDropdown(fieldId);
        // KUNCI UTAMA: Jika dropdown field ini sudah ditutup, lanjutkan rekonsiliasi ringan

        const nativeSelect = document.getElementById(fieldId);
        const inputEl = document.getElementById(`search-${fieldId}`);
        if (inputEl && nativeSelect) {
          const rawInput = (inputEl.value || '').trim();
          if (rawInput === '' || rawInput === '- (Tidak Ada)' || rawInput === '-') {
            // User memang sengaja memilih Tidak Ada / mengosongkan field
            if (rawInput === '- (Tidak Ada)' || ((fieldId === 'ach-mp2-name' || fieldId === 'direct-mp2-name') && (rawInput === '-' || rawInput === 'Tidak Ada'))) {
              nativeSelect.value = '-';
              inputEl.value = '- (Tidak Ada)';
              if (typeof clearDirectFieldError === 'function') clearDirectFieldError(fieldId);
            } else {
              nativeSelect.value = '';
              inputEl.value = '';
            }
            const clearBtn = document.getElementById(`clear-${fieldId}`);
            if (clearBtn) {
              if (inputEl.value !== '') clearBtn.classList.remove('hidden');
              else clearBtn.classList.add('hidden');
            }
          } else {
            const rawList = window._searchablePersonnelData[fieldId] || [];
            const matched = rawList.find(item => item.value && (item.value.toLowerCase() === rawInput.toLowerCase() || item.label.toLowerCase() === rawInput.toLowerCase() || item.label.toLowerCase().startsWith(rawInput.toLowerCase())));
            if (matched) {
              selectSearchableOption(fieldId, matched.value, matched.label, true);
            } else {
              selectSearchableOption(fieldId, rawInput.toUpperCase(), rawInput.toUpperCase(), true);
            }
          }
        }
      }
    });
  });
  window._searchableDropdownListenerAttached = true;
}

async function ensureRosterForDate(targetDate) {
  if (!targetDate || !state.supabaseClient || !state.currentUser) return false;
  if (typeof _rosterLoadPromise !== 'undefined' && _rosterLoadPromise) return false;
  const normDate = (typeof normalizeDateStr === 'function') ? normalizeDateStr(targetDate) : String(targetDate).trim();
  if (!normDate) return false;

  const alreadyHasFullRoster = (state.masterRoster || []).some(r => {
    const rNorm = (typeof normalizeDateStr === 'function') ? normalizeDateStr(r.tanggal) : r.tanggal;
    return rNorm === normDate && r.jenis === 'OPT';
  });

  if (alreadyHasFullRoster) return false;

  window._checkedRosterDates = window._checkedRosterDates || new Map();
  const prevCheckedTs = window._checkedRosterDates.get(normDate) || 0;
  if (Date.now() - prevCheckedTs < 15 * 60 * 1000) {
    return false;
  }

  window._inFlightRosterDateChecks = window._inFlightRosterDateChecks || new Map();
  if (window._inFlightRosterDateChecks.has(normDate)) {
    return window._inFlightRosterDateChecks.get(normDate);
  }

  const task = (async () => {
    try {
      console.log(`[Supabase Hot-Window Roster] Mengambil roster aktif untuk tanggal ${normDate}...`);
      let query = state.supabaseClient
        .from('master_roster')
        .select(SUPABASE_ROSTER_COLS);

      if (targetDate && normDate && targetDate !== normDate) {
        query = query.or(`tanggal.eq.${normDate},tanggal.eq.${targetDate}`);
      } else {
        query = query.eq('tanggal', normDate);
      }

      const { data, error } = await query;

      const opMap = {};
      if (Array.isArray(state.masterOperators)) {
        state.masterOperators.forEach(o => { if (o.nrp) opMap[String(o.nrp).trim()] = o; });
      }

      const existingRoster = state.masterRoster || [];
      const existingKeys = new Set(existingRoster.map(r => r.id || `${r.nrp}_${r.tanggal}_${r.shift}`));
      let addedCount = 0;

      if (!error && Array.isArray(data) && data.length > 0) {
        const mappedRows = data.map((r, idx) => {
          const opInfo = opMap[String(r.nrp).trim()] || {};
          const baseUnit = r.unit || opInfo.unit || '-';
          let unitEfektif = r.unit_efektif || baseUnit;
          const shiftCode = String(r.kode_shift || r.shift_code || 'DWS').trim();
          const matchSpare = shiftCode.match(/^[DN](\d{2,5})$/i);
          if (matchSpare && typeof resolveArmadaFromShiftCode === 'function') {
            const resolvedUnit = resolveArmadaFromShiftCode(shiftCode, baseUnit, r.jenis || r.tipe_karyawan);
            if (resolvedUnit && resolvedUnit !== '-') unitEfektif = resolvedUnit;
          }
          const shiftNum = r.shift || ((shiftCode.toUpperCase().startsWith('N')) ? 2 : 1);
          const armMatch = (state.masterArmada || []).find(a => (a.unit || '').toUpperCase() === (unitEfektif || baseUnit).toUpperCase());
          const resolvedCluster = armMatch?.cluster || opInfo.cluster || 'Selatan';
          return {
            id: r.id || ('ROSTER-HOT-' + normDate + '-' + idx),
            jenis: r.jenis || r.tipe_karyawan || 'OPT',
            nrp: r.nrp,
            nik: r.nrp,
            nama: r.nama || opInfo.nama || '-',
            unit: baseUnit,
            unitEfektif: unitEfektif,
            cluster: resolvedCluster,
            periode: r.periode,
            tanggal: r.tanggal,
            shift: shiftNum,
            kodeShift: shiftCode,
            isSpare: r.is_spare !== undefined ? Boolean(r.is_spare) : !!matchSpare
          };
        });

        mappedRows.forEach(row => {
          const k = row.id || `${row.nrp}_${row.tanggal}_${row.shift}`;
          if (!existingKeys.has(k)) {
            existingRoster.push(row);
            existingKeys.add(k);
            addedCount++;
          }
        });
      }

      // Jika data Roster OPT Plant masih kosong di HP MP, ambil data master_roster khusus jenis 'OPT' (cooldown 15 mnt)
      const hasOptPlant = existingRoster.some(r => r.jenis === 'OPT' || r.tipe_karyawan === 'OPT');
      const optFallbackReady = !window._lastOptRosterFallbackTs || (Date.now() - window._lastOptRosterFallbackTs >= 15 * 60 * 1000);
      if (!hasOptPlant && optFallbackReady) {
        window._lastOptRosterFallbackTs = Date.now();
        try {
          console.log('[Supabase Roster] Mengambil data Master Roster OPT Plant dari tabel master_roster...');
          const { data: optData } = await state.supabaseClient
            .from('master_roster')
            .select(SUPABASE_ROSTER_COLS)
            .eq('jenis', 'OPT')
            .limit(1000);
          if (Array.isArray(optData) && optData.length > 0) {
            optData.forEach((r, idx) => {
              const shiftCode = String(r.kode_shift || r.shift_code || 'DWS').trim();
              const shiftNum = r.shift || ((shiftCode.toUpperCase().startsWith('N')) ? 2 : 1);
              const optItem = {
                id: r.id || ('ROSTER-OPT-INIT-' + idx),
                jenis: 'OPT',
                nrp: r.nrp,
                nik: r.nrp,
                nama: r.nama || '-',
                unit: r.unit || '-',
                unitEfektif: r.unit_efektif || r.unit || '-',
                cluster: r.cluster || 'Selatan',
                periode: r.periode,
                tanggal: r.tanggal,
                shift: shiftNum,
                kodeShift: shiftCode,
                isSpare: Boolean(r.is_spare)
              };
              const k = optItem.id || `${optItem.nrp}_${optItem.tanggal}_${optItem.shift}`;
              if (!existingKeys.has(k)) {
                existingRoster.push(optItem);
                existingKeys.add(k);
                addedCount++;
              }
            });
          }
        } catch (eOpt) { }
      }

      if (!error) {
        window._checkedRosterDates.set(normDate, Date.now());
      }

      if (addedCount > 0) {
        state.masterRoster = existingRoster;
        if (typeof saveMasterRosterToCache === 'function') {
          saveMasterRosterToCache(existingRoster);
        } else {
          try { safeStorage.setItem('SE_MASTER_ROSTER', JSON.stringify(existingRoster.slice(0, 1000))); } catch (e) { }
        }
      }

      console.log(`[Supabase Hot-Window Roster] Selesai cek master_roster (${normDate}): +${addedCount} baru, total ${existingRoster.length} personil.`);
      return addedCount > 0;
    } catch (err) {
      console.warn('[ensureRosterForDate Warning]', err);
      return false;
    } finally {
      window._inFlightRosterDateChecks.delete(normDate);
    }
  })();

  window._inFlightRosterDateChecks.set(normDate, task);
  return task;
}
window.ensureRosterForDate = ensureRosterForDate;

function populateAchPersonnelSelects(selectedOpt, selectedMp1, selectedMp2, isWashing) {
  const optSelect = document.getElementById('ach-opt-name');
  const mp1Select = document.getElementById('ach-mp1-name');
  const mp2Select = document.getElementById('ach-mp2-name');

  // 1. Kumpulkan seluruh data nama Operator OPT MURNI dari Data Master Roster (OPT Plant, BUKAN Kontak Produksi!)
  const optNames = new Set();
  (state.masterRoster || []).filter(r => r.jenis === 'OPT' || r.tipe_karyawan === 'OPT').forEach(r => {
    if (r.nama && r.nama !== '-' && r.nama.trim() !== '') {
      optNames.add(r.nama.trim().toUpperCase());
    }
  });
  if (selectedOpt && selectedOpt !== '-' && selectedOpt.trim() !== '') {
    optNames.add(selectedOpt.trim().toUpperCase());
  }

  const sortedOpt = Array.from(optNames).sort();

  if (optSelect) {
    optSelect.innerHTML = '<option value="">-- Pilih Operator (OPT) --</option>';
    sortedOpt.forEach(name => {
      const opt = document.createElement('option');
      opt.value = name;
      opt.textContent = name;
      optSelect.appendChild(opt);
    });
    optSelect.value = selectedOpt || '';
  }

  window._searchablePersonnelData['ach-opt-name'] = [
    { value: '', label: '-- Pilih Operator (OPT) --' },
    ...sortedOpt.map(name => ({ value: name, label: name }))
  ];
  selectSearchableOption('ach-opt-name', selectedOpt || '');

  // 2. Kumpulkan seluruh data personil MP (Oilman / Washingman) dari Roster & Akun
  const mpNames = new Set();
  const filterJenis = isWashing ? 'WM' : 'OM';
  (state.masterRoster || []).filter(r => r.jenis === filterJenis || r.jenis === 'OM' || r.jenis === 'WM').forEach(r => {
    if (r.nama && r.nama !== '-' && r.nama.trim() !== '') mpNames.add(r.nama.trim().toUpperCase());
  });
  (state.masterUsers || []).filter(u => u.role === 'mp_lt' || u.role === 'mp_wt' || u.role === 'oilman' || u.role === 'washingman').forEach(u => {
    if (u.nama && u.nama !== '-' && u.nama.trim() !== '') mpNames.add(u.nama.trim().toUpperCase());
  });
  if (selectedMp1 && selectedMp1 !== '-' && selectedMp1.trim() !== '') mpNames.add(selectedMp1.trim().toUpperCase());
  if (selectedMp2 && selectedMp2 !== '-' && selectedMp2.trim() !== '') mpNames.add(selectedMp2.trim().toUpperCase());

  const sortedMp = Array.from(mpNames).sort();

  if (mp1Select) {
    mp1Select.innerHTML = '<option value="">-- Pilih MP 1 --</option>';
    sortedMp.forEach(name => {
      const opt = document.createElement('option');
      opt.value = name;
      opt.textContent = name;
      mp1Select.appendChild(opt);
    });
    mp1Select.value = selectedMp1 || '';
  }

  window._searchablePersonnelData['ach-mp1-name'] = [
    { value: '', label: '-- Pilih MP 1 --' },
    ...sortedMp.map(name => ({ value: name, label: name }))
  ];
  selectSearchableOption('ach-mp1-name', selectedMp1 || '');

  if (mp2Select) {
    mp2Select.innerHTML = '<option value="">-- Pilih MP 2 --</option><option value="-">- (Tidak Ada)</option>';
    sortedMp.forEach(name => {
      const opt = document.createElement('option');
      opt.value = name;
      opt.textContent = name;
      mp2Select.appendChild(opt);
    });
    mp2Select.value = selectedMp2 || '';
  }

  window._searchablePersonnelData['ach-mp2-name'] = [
    { value: '', label: '-- Pilih MP 2 --' },
    { value: '-', label: '- (Tidak Ada)' },
    ...sortedMp.map(name => ({ value: name, label: name }))
  ];
  selectSearchableOption('ach-mp2-name', selectedMp2 || '');
}

function handleAchArmadaInput(armadaUnit) {
  const optSelect = document.getElementById('ach-opt-name');
  const mp1Select = document.getElementById('ach-mp1-name');
  const mp2Select = document.getElementById('ach-mp2-name');

  const job = findJobById(state.currentActionJobId);
  const isWashing = job ? Boolean(job.targetType === 'WT' || ['coal', 'rom', 'non_coal'].includes(job.cat)) : false;

  // Reset manual override jika armada baru dipilih
  window._achPersonnelManualOverride = {
    'ach-opt-name': false,
    'ach-mp1-name': false,
    'ach-mp2-name': false
  };

  // Jika user memilih opsi kosong ("-- Pilih Armada --"), kosongkan seluruh field crew
  if (!armadaUnit) {
    populateAchPersonnelSelects('', '', '', isWashing);
    clearSearchableSelect('ach-opt-name');
    clearSearchableSelect('ach-mp1-name');
    clearSearchableSelect('ach-mp2-name');
    if (typeof updateAchPhotoVisibility === 'function') {
      updateAchPhotoVisibility();
    }
    return;
  }

  const cleanArmada = String(armadaUnit || '').replace(/\s*\(.*?\)/g, '').trim().toUpperCase();
  const cluster = job ? job.cluster : 'Selatan';
  const shiftEl = document.getElementById('ach-execution-shift');
  const effectiveShift = shiftEl ? (parseInt(shiftEl.value, 10) || 1) : ((typeof getEffectiveShiftForJob === 'function') ? getEffectiveShiftForJob(job) : (job ? job.shift : 1));
  const dateInput = document.getElementById('ach-execution-date');
  const tanggal = (dateInput && dateInput.value) ? dateInput.value : (job ? (job.tanggalRealisasi || job.tanggal) : getEffectiveTodayString());
  const crew = getPersonnelForArmada(cleanArmada, cluster, effectiveShift, tanggal);

  const targetOpt = (crew.opt && crew.opt !== '-') ? crew.opt : '';
  const targetMp1 = (crew.mp1 && crew.mp1 !== '-') ? crew.mp1 : '';
  const targetMp2 = (crew.mp2 && crew.mp2 !== '-') ? crew.mp2 : '-';

  // Repopulasi dropdown searchable agar semua nama operator dan personil muncul lengkap & otomatis terpilih sesuai armada baru
  populateAchPersonnelSelects(targetOpt, targetMp1, targetMp2, isWashing);

  // Munculkan / sembunyikan foto eviden sesuai keberadaan armada
  if (typeof updateAchPhotoVisibility === 'function') {
    updateAchPhotoVisibility();
  }

  // Jika data roster belum sempat terambil lengkap di HP, tarik di background dan update otomatis
  if (tanggal && typeof ensureRosterForDate === 'function') {
    ensureRosterForDate(tanggal).then(hasNewRoster => {
      if (hasNewRoster && state.currentActionJobId === job?.id) {
        const shiftCheck = document.getElementById('ach-execution-shift');
        const curShift = shiftCheck ? (parseInt(shiftCheck.value, 10) || 1) : effectiveShift;
        const updatedCrew = getPersonnelForArmada(cleanArmada, cluster, curShift, tanggal);
        const userOpt = (document.getElementById('ach-opt-name')?.value || document.getElementById('search-ach-opt-name')?.value || '').trim();
        const userMp1 = (document.getElementById('ach-mp1-name')?.value || document.getElementById('search-ach-mp1-name')?.value || '').trim();
        const userMp2 = (document.getElementById('ach-mp2-name')?.value || document.getElementById('search-ach-mp2-name')?.value || '').trim();

        const isOptOverridden = window._achPersonnelManualOverride && window._achPersonnelManualOverride['ach-opt-name'];
        const isMp1Overridden = window._achPersonnelManualOverride && window._achPersonnelManualOverride['ach-mp1-name'];
        const isMp2Overridden = window._achPersonnelManualOverride && window._achPersonnelManualOverride['ach-mp2-name'];

        const freshOpt = isOptOverridden ? userOpt : ((userOpt && userOpt !== '-' && !userOpt.startsWith('--')) ? userOpt : ((updatedCrew.opt && updatedCrew.opt !== '-') ? updatedCrew.opt : targetOpt));
        const freshMp1 = isMp1Overridden ? userMp1 : ((userMp1 && userMp1 !== '-' && !userMp1.startsWith('--')) ? userMp1 : ((updatedCrew.mp1 && updatedCrew.mp1 !== '-') ? updatedCrew.mp1 : targetMp1));
        const freshMp2 = isMp2Overridden ? userMp2 : ((userMp2 && !userMp2.startsWith('--')) ? userMp2 : ((updatedCrew.mp2 && updatedCrew.mp2 !== '-') ? updatedCrew.mp2 : targetMp2));
        populateAchPersonnelSelects(freshOpt, freshMp1, freshMp2, isWashing);
      }
    });
  }
}

/**
 * HANDLER PERUBAHAN TANGGAL PELAKSANAAN PADA FORM PENYELESAIAN (ACH)
 * Mengatur personil (OPT, MP 1, MP 2) otomatis sinkron ke Master Roster pada tanggal & shift tersebut.
 */
function handleAchDateChange(newDateVal) {
  const todayStr = (typeof getEffectiveTodayString === 'function') ? getEffectiveTodayString() : new Date().toISOString().split('T')[0];
  const targetDate = newDateVal || todayStr;
  const dateInput = document.getElementById('ach-execution-date');
  if (dateInput && !dateInput.value) {
    dateInput.value = todayStr;
  }
  const dateBadge = document.getElementById('ach-date-badge-info');
  if (dateBadge) {
    if (targetDate === todayStr) {
      dateBadge.textContent = 'Hari Ini';
      dateBadge.className = 'text-[10px] font-bold text-blue-700 bg-blue-50 border border-blue-200 px-1.5 py-0.5 rounded-full whitespace-nowrap';
    } else {
      dateBadge.textContent = 'Manual';
      dateBadge.className = 'text-[10px] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded-full whitespace-nowrap';
    }
  }
  const shiftEl = document.getElementById('ach-execution-shift');
  const curShift = shiftEl ? (parseInt(shiftEl.value, 10) || 1) : 1;
  // Sinkronkan personil tim dari Data Master Roster untuk tanggal dan shift terpilih
  handleAchShiftChange(curShift, false);
}
window.handleAchDateChange = handleAchDateChange;

/**
 * HANDLER PERUBAHAN SHIFT PELAKSANAAN PADA FORM PENYELESAIAN (ACH)
 * Mengatur personil (OPT, MP 1, MP 2) agar otomatis mengikuti roster tim shift yang dipilih.
 * Sangat berguna saat pergantian shift (misal: shift 2 mengerjakan/input job susulan shift 1).
 */
function handleAchShiftChange(newShiftVal, isSilent = false) {
  const shiftNum = parseInt(newShiftVal, 10) || 1;
  const job = findJobById(state.currentActionJobId);
  const isWashing = job ? Boolean(job.targetType === 'WT' || ['coal', 'rom', 'non_coal'].includes(job.cat)) : false;

  // Reset manual override saat shift sengaja diganti oleh user
  window._achPersonnelManualOverride = {
    'ach-opt-name': false,
    'ach-mp1-name': false,
    'ach-mp2-name': false
  };

  const shiftBadge = document.getElementById('ach-shift-badge-info');
  if (shiftBadge) {
    const curHour = new Date().getHours();
    const curLiveShift = (curHour >= 5 && curHour < 17) ? 1 : 2;
    if (shiftNum === curLiveShift) {
      shiftBadge.textContent = `Shift ${shiftNum} (Sesuai Jam Kerja)`;
      shiftBadge.className = 'text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full';
    } else {
      shiftBadge.textContent = `Shift ${shiftNum} (Pilihan Manual MP)`;
      shiftBadge.className = 'text-[10px] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full';
    }
  }

  // Ambil armada yang sedang terpilih di form
  const ltEl = document.getElementById('ach-lt-custom');
  let chosenArmada = ltEl ? ltEl.value : '';
  if (!chosenArmada) {
    chosenArmada = document.getElementById('search-ach-lt-custom')?.value || '';
  }
  if (!chosenArmada && job) {
    chosenArmada = (job.armada && job.armada !== '-') ? job.armada : ((job.wtUnit && job.wtUnit !== '-') ? job.wtUnit : ((job.ltUnit && job.ltUnit !== '-') ? job.ltUnit : ''));
    if (!chosenArmada || chosenArmada === '-') {
      chosenArmada = (typeof resolveJobArmada === 'function' ? resolveJobArmada(job) : '');
    }
    if (chosenArmada) {
      selectSearchableOption('ach-lt-custom', chosenArmada);
    }
  }

  const cleanArmada = String(chosenArmada || '').replace(/\s*\(.*?\)/g, '').trim().toUpperCase();
  if (!cleanArmada || cleanArmada === '-' || cleanArmada.startsWith('--')) {
    populateAchPersonnelSelects('', '', '', isWashing);
    if (!isSilent) showToast(`Shift ${shiftNum} dipilih. Silakan pilih armada untuk memunculkan personil tim Shift ${shiftNum}.`, 'info', 2500);
    return;
  }

  const cluster = job ? job.cluster : 'Selatan';
  const dateInput = document.getElementById('ach-execution-date');
  const tanggal = (dateInput && dateInput.value) ? dateInput.value : (job ? (job.tanggalRealisasi || job.tanggal) : getEffectiveTodayString());
  const crew = getPersonnelForArmada(cleanArmada, cluster, shiftNum, tanggal);

  let targetOpt = (crew.opt && crew.opt !== '-' && !isDummyPersonnelName(crew.opt)) ? crew.opt : '';
  let targetMp1 = (crew.mp1 && crew.mp1 !== '-' && !isDummyPersonnelName(crew.mp1)) ? crew.mp1 : '';
  let targetMp2 = (crew.mp2 && crew.mp2 !== '-' && !isDummyPersonnelName(crew.mp2)) ? crew.mp2 : '-';

  // Jika job aslinya memang dari shift ini dan memiliki data personil valid, utamakan jika roster kosong
  // (Khusus SCH Top Up Oil jangan gunakan fallback personil dari jadwal H+1)
  const isTopUpForShift = (typeof isTopUpJobRecord === 'function') ? isTopUpJobRecord(job) : false;
  if (job && Number(job.shift) === shiftNum && !isTopUpForShift) {
    if (!targetOpt && !isDummyPersonnelName(job.opt)) targetOpt = job.opt;
    if (!targetMp1 && !isDummyPersonnelName(job.mp1)) targetMp1 = job.mp1;
    if ((!targetMp2 || targetMp2 === '-') && !isDummyPersonnelName(job.mp2)) targetMp2 = job.mp2;
  }

  populateAchPersonnelSelects(targetOpt, targetMp1, targetMp2, isWashing);
  if (!isSilent) showToast(`Personil disesuaikan otomatis untuk Shift ${shiftNum} (${cleanArmada})`, 'success', 2500);

  // Pastikan Master Roster ter-load di background jika belum ada
  if (tanggal && typeof ensureRosterForDate === 'function') {
    ensureRosterForDate(tanggal).then(hasNewRoster => {
      if (hasNewRoster && state.currentActionJobId === job?.id) {
        const shiftCheck = document.getElementById('ach-execution-shift')?.value;
        if (parseInt(shiftCheck, 10) === shiftNum) {
          const updatedCrew = getPersonnelForArmada(cleanArmada, cluster, shiftNum, tanggal);
          const userOpt = (document.getElementById('ach-opt-name')?.value || document.getElementById('search-ach-opt-name')?.value || '').trim();
          const userMp1 = (document.getElementById('ach-mp1-name')?.value || document.getElementById('search-ach-mp1-name')?.value || '').trim();
          const userMp2 = (document.getElementById('ach-mp2-name')?.value || document.getElementById('search-ach-mp2-name')?.value || '').trim();

          const isOptOverridden = window._achPersonnelManualOverride && window._achPersonnelManualOverride['ach-opt-name'];
          const isMp1Overridden = window._achPersonnelManualOverride && window._achPersonnelManualOverride['ach-mp1-name'];
          const isMp2Overridden = window._achPersonnelManualOverride && window._achPersonnelManualOverride['ach-mp2-name'];

          const freshOpt = isOptOverridden ? userOpt : (!isDummyPersonnelName(updatedCrew.opt) ? updatedCrew.opt : (targetOpt || ''));
          const freshMp1 = isMp1Overridden ? userMp1 : (!isDummyPersonnelName(updatedCrew.mp1) ? updatedCrew.mp1 : (targetMp1 || ''));
          const freshMp2 = isMp2Overridden ? userMp2 : (!isDummyPersonnelName(updatedCrew.mp2) ? updatedCrew.mp2 : ((targetMp2 && targetMp2 !== '-') ? targetMp2 : '-'));
          populateAchPersonnelSelects(freshOpt, freshMp1, freshMp2, isWashing);
        }
      }
    });
  }
}
window.handleAchShiftChange = handleAchShiftChange;

function handleOilmanConditionChange(val) {
  const normalFields = document.getElementById('ach-normal-form-fields');
  const servicePsBox = document.getElementById('ach-service-ps-container');
  const bdBox = document.getElementById('ach-bd-container');
  const parkirBox = document.getElementById('ach-parkir-container');
  const submitBtn = document.getElementById('ach-form-submit-btn');

  const jamStart = document.getElementById('ach-jam-start');
  const jamEnd = document.getElementById('ach-jam-end');
  if (jamStart) jamStart.required = false;
  if (jamEnd) jamEnd.required = false;

  if (val === 'service') {
    // Sesuai permintaan pengguna: Form keadaan normal disembunyikan total! Cukup mengisi keterangan service yang wajib diisi.
    if (normalFields) normalFields.classList.add('hidden');
    if (servicePsBox) servicePsBox.classList.remove('hidden');
    if (bdBox) bdBox.classList.add('hidden');
    if (parkirBox) parkirBox.classList.add('hidden');
    if (submitBtn) {
      submitBtn.textContent = 'SIMPAN SERVICE';
      submitBtn.className = 'flex-1 py-3 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-extrabold uppercase tracking-wider transition shadow-sm cursor-pointer';
    }
  } else if (val === 'breakdown') {
    if (normalFields) normalFields.classList.add('hidden');
    if (servicePsBox) servicePsBox.classList.add('hidden');
    if (bdBox) bdBox.classList.remove('hidden');
    if (parkirBox) parkirBox.classList.add('hidden');
    if (submitBtn) {
      submitBtn.textContent = 'SIMPAN BD';
      submitBtn.className = 'flex-1 py-3 rounded-2xl bg-amber-600 hover:bg-amber-700 text-white font-extrabold uppercase tracking-wider transition shadow-sm cursor-pointer';
    }
  } else if (val === 'parkir') {
    // Sesuai permintaan pengguna: Unit parkir tidak perlu dimintai foto, hanya dimintai keterangan seperti unit breakdown!
    if (normalFields) normalFields.classList.add('hidden');
    if (servicePsBox) servicePsBox.classList.add('hidden');
    if (bdBox) bdBox.classList.add('hidden');
    if (parkirBox) parkirBox.classList.remove('hidden');
    if (submitBtn) {
      submitBtn.textContent = 'SIMPAN PARKIR';
      submitBtn.className = 'flex-1 py-3 rounded-2xl bg-purple-600 hover:bg-purple-700 text-white font-extrabold uppercase tracking-wider transition shadow-sm cursor-pointer';
    }
    const parkirNoteEl = document.getElementById('ach-parkir-notes');
    if (parkirNoteEl) setTimeout(() => parkirNoteEl.focus(), 80);
  } else if (val === 'normal') {
    if (normalFields) normalFields.classList.remove('hidden');
    if (servicePsBox) servicePsBox.classList.add('hidden');
    if (bdBox) bdBox.classList.add('hidden');
    if (parkirBox) parkirBox.classList.add('hidden');
    if (submitBtn) {
      submitBtn.textContent = 'SIMPAN ACH';
      submitBtn.className = 'flex-1 py-3 rounded-2xl bg-emerald-500 hover:bg-emerald-600 text-white font-extrabold uppercase tracking-wider transition shadow-sm cursor-pointer';
    }
  } else {
    // Belum dipilih / kosong
    if (normalFields) normalFields.classList.add('hidden');
    if (servicePsBox) servicePsBox.classList.add('hidden');
    if (bdBox) bdBox.classList.add('hidden');
    if (parkirBox) parkirBox.classList.add('hidden');
    if (submitBtn) {
      submitBtn.textContent = 'PILIH KONDISI UNIT';
      submitBtn.className = 'flex-1 py-3 rounded-2xl bg-slate-300 text-slate-500 font-extrabold uppercase tracking-wider transition shadow-sm cursor-not-allowed';
    }
  }
  if (typeof updateAchPhotoVisibility === 'function') {
    updateAchPhotoVisibility();
  }
}


/**
 * Handler Pilihan Keadaan Unit Lapangan (Job Request MP):
 * 1. BREAKDOWN -> Tampilkan sub-pilihan: Greasing, Air Cleaner, Top Up Oil
 * 2. SERVICE   -> Sembunyikan sub-pilihan karena Service otomatis mencakup ketiganya
 */
function handleAchKeadaanChange(val) {
  const subjobBox = document.getElementById('ach-subjob-box');
  const serviceInfo = document.getElementById('ach-service-info-box');
  const jobTypeSelect = document.getElementById('ach-job-type');

  if (val === 'BREAKDOWN') {
    if (subjobBox) subjobBox.classList.remove('hidden');
    if (serviceInfo) serviceInfo.classList.add('hidden');
    if (jobTypeSelect && jobTypeSelect.value === 'Service / Maintenance') {
      jobTypeSelect.value = '';
    }
  } else if (val === 'SERVICE') {
    if (subjobBox) subjobBox.classList.add('hidden');
    if (serviceInfo) serviceInfo.classList.remove('hidden');
    if (jobTypeSelect) {
      jobTypeSelect.value = 'Service / Maintenance';
    }
  } else {
    if (subjobBox) subjobBox.classList.add('hidden');
    if (serviceInfo) serviceInfo.classList.add('hidden');
  }
}
window.handleAchKeadaanChange = handleAchKeadaanChange;

/**
 * Konfigurasi & State Manajemen Pemeriksaan Komponen Khusus SCH Top Up Oil
 */
const topUpComponentKeys = [
  { key: 'engine', label: 'OLI ENGINE' },
  { key: 'transmisi', label: 'OLI TRANSMISI/SWING' },
  { key: 'hydraulic', label: 'OLI HYDRAULIC' },
  { key: 'coolant', label: 'AIR COOLANT' }
];

window._topUpState = {
  engine: { status: '', reason: '' },
  transmisi: { status: '', reason: '' },
  hydraulic: { status: '', reason: '' },
  coolant: { status: '', reason: '' }
};

function setTopUpStatus(compKey, status) {
  if (!window._topUpState) window._topUpState = {};
  if (!window._topUpState[compKey]) window._topUpState[compKey] = { status: '', reason: '' };
  window._topUpState[compKey].status = status;

  const btnAman = document.getElementById(`btn-topup-${compKey}-aman`);
  const btnTidak = document.getElementById(`btn-topup-${compKey}-tidak`);
  const dropdownBox = document.getElementById(`dropdown-topup-${compKey}`);
  const cardBox = document.getElementById(`card-topup-${compKey}`);

  if (status === 'Aman') {
    if (btnAman) {
      btnAman.className = 'px-3 py-1.5 rounded-xl border text-xs font-bold transition flex items-center space-x-1 cursor-pointer border-emerald-500 bg-emerald-500 text-white shadow-2xs';
    }
    if (btnTidak) {
      btnTidak.className = 'px-3 py-1.5 rounded-xl border text-xs font-bold transition flex items-center space-x-1 cursor-pointer border-slate-200 bg-white text-slate-600 hover:border-slate-300';
    }
    if (dropdownBox) dropdownBox.classList.add('hidden');
    if (cardBox) {
      cardBox.className = 'p-2.5 rounded-2xl bg-emerald-50/30 border border-emerald-200 space-y-2 transition';
    }
  } else if (status === 'Tidak') {
    if (btnTidak) {
      btnTidak.className = 'px-3 py-1.5 rounded-xl border text-xs font-bold transition flex items-center space-x-1 cursor-pointer border-rose-500 bg-rose-500 text-white shadow-2xs';
    }
    if (btnAman) {
      btnAman.className = 'px-3 py-1.5 rounded-xl border text-xs font-bold transition flex items-center space-x-1 cursor-pointer border-slate-200 bg-white text-slate-600 hover:border-slate-300';
    }
    if (dropdownBox) dropdownBox.classList.remove('hidden');
    if (cardBox) {
      cardBox.className = 'p-2.5 rounded-2xl bg-rose-50/30 border border-rose-200 space-y-2 transition';
    }
    const selEl = document.getElementById(`sel-topup-${compKey}`);
    if (selEl && !selEl.value) {
      try { selEl.focus(); } catch (e) { }
    }
  } else {
    if (btnAman) {
      btnAman.className = 'px-3 py-1.5 rounded-xl border text-xs font-bold transition flex items-center space-x-1 cursor-pointer border-slate-200 bg-white text-slate-600 hover:border-slate-300';
    }
    if (btnTidak) {
      btnTidak.className = 'px-3 py-1.5 rounded-xl border text-xs font-bold transition flex items-center space-x-1 cursor-pointer border-slate-200 bg-white text-slate-600 hover:border-slate-300';
    }
    if (dropdownBox) dropdownBox.classList.add('hidden');
    if (cardBox) {
      cardBox.className = 'p-2.5 rounded-2xl bg-slate-50/70 border border-slate-200 space-y-2 transition';
    }
  }
}

function setAllTopUpAman() {
  topUpComponentKeys.forEach(comp => {
    setTopUpStatus(comp.key, 'Aman');
  });
  showToast('Semua komponen Top Up diset Aman', 'success');
}

function handleTopUpSelectReason(compKey, val) {
  const descEl = document.getElementById(`desc-topup-${compKey}`);
  if (val === 'Lainnya') {
    if (descEl) {
      descEl.focus();
      descEl.placeholder = 'Ketik keterangan kendala secara manual...';
    }
  } else if (val) {
    if (descEl && !descEl.value) {
      descEl.placeholder = 'Detail / liter penambahan (opsional)...';
    }
  }
}

function getTopUpComponentReason(compKey) {
  const selEl = document.getElementById(`sel-topup-${compKey}`);
  const descEl = document.getElementById(`desc-topup-${compKey}`);
  const selVal = (selEl?.value || '').trim();
  const descVal = (descEl?.value || '').trim();

  if (selVal === 'Lainnya') {
    return descVal;
  }
  if (selVal && descVal) {
    return `${selVal} - ${descVal}`;
  }
  return selVal || descVal || '';
}

const DEFAULT_TOPUP_AMAN_TEXT = [
  'OLI ENGINE : Aman',
  'OLI TRANSMISI/SWING : Aman',
  'OLI HYDRAULIC : Aman',
  'AIR COOLANT : Aman'
].join('\n');

function isTopUpJobRecord(jobOrRow) {
  if (!jobOrRow) return false;
  const cat = String(jobOrRow.cat || jobOrRow.category || '').toLowerCase().trim();
  // Kategori resmi SCH lain atau Washing tidak boleh dianggap Top Up Oil
  if (['aircleaner', 'air_cleaner', 'small', 'big', 'digger', 'coal', 'rom', 'non_coal', 'noncoal'].includes(cat)) {
    return false;
  }
  if (cat === 'topup' || cat === 'top up oil' || cat === 'topup_oil' || cat === 'tuo' || cat.includes('top up') || cat.includes('topup')) return true;
  const rawId = String(jobOrRow.id || jobOrRow.noId || jobOrRow.no_id || jobOrRow.job_id || '').toUpperCase().trim();
  if (rawId.startsWith('LT-TUO-') || rawId.includes('TUO') || rawId.includes('TOPUP')) return true;
  const req = String(jobOrRow.requestedJob || jobOrRow.jobType || jobOrRow.pekerjaan || '').toLowerCase();
  if (req.includes('top up') || req.includes('topup') || req.includes('top-up')) return true;
  // Cek context UI aktif: jika tab Lubetruck sedang aktif di sub-kategori Top Up Oil
  if (typeof state !== 'undefined' && state.lubetruckState && state.lubetruckState.activeCategory === 'topup') {
    const jType = (jobOrRow.targetType || '').toUpperCase();
    if (jType !== 'WT' && !['coal', 'rom', 'non_coal', 'noncoal', 'aircleaner', 'air_cleaner', 'small', 'big', 'digger'].includes(cat)) {
      return true;
    }
  }
  return false;
}

function formatTopUpAchKeterangan(jobOrRow, rawKet) {
  const txt = String(rawKet || '').trim();
  if (!isTopUpJobRecord(jobOrRow)) return txt;
  const st = String(jobOrRow.status_final || jobOrRow.status || '').toLowerCase().trim();
  const isAch = (st === 'ach' || st === 'achieved' || st === 'done' || !st);
  if (!isAch) return txt;
  const lower = txt.toLowerCase();
  if (!txt || txt === '-' || lower === 'nihil / lancar sesuai sop' || lower === 'nihil / tidak ada kendala' || lower === 'selesai sesuai sop' || lower === 'aman') {
    return DEFAULT_TOPUP_AMAN_TEXT;
  }
  return txt;
}
window.isTopUpJobRecord = isTopUpJobRecord;
window.formatTopUpAchKeterangan = formatTopUpAchKeterangan;

function buildTopUpKeteranganText() {
  const lines = topUpComponentKeys.map(comp => {
    const status = window._topUpState?.[comp.key]?.status || 'Aman';
    if (status === 'Tidak') {
      const reason = getTopUpComponentReason(comp.key);
      return reason ? `${comp.label} : Tidak (${reason})` : `${comp.label} : Tidak`;
    }
    return `${comp.label} : Aman`;
  });
  return lines.join('\n');
}

function resetTopUpComponent(compKey) {
  if (window._topUpState && window._topUpState[compKey]) {
    window._topUpState[compKey] = { status: '', reason: '' };
  }
  setTopUpStatus(compKey, '');
  const selEl = document.getElementById(`sel-topup-${compKey}`);
  const descEl = document.getElementById(`desc-topup-${compKey}`);
  if (selEl) selEl.value = '';
  if (descEl) descEl.value = '';
}

function initTopUpFormValues(job) {
  const existingKet = String(job.keterangan || '');
  const hasTopUpFormat = topUpComponentKeys.some(c => existingKet.toUpperCase().includes(c.label));

  topUpComponentKeys.forEach(comp => {
    resetTopUpComponent(comp.key);
    if (hasTopUpFormat) {
      const regex = new RegExp(comp.label.replace(/[\/\(\)]/g, '\\$&') + '\\s*:\\s*([^\\n\\r]+)', 'i');
      const match = existingKet.match(regex);
      if (match) {
        const rawVal = match[1].trim();
        if (rawVal.toLowerCase().startsWith('tidak')) {
          setTopUpStatus(comp.key, 'Tidak');
          const reasonMatch = rawVal.match(/tidak\s*[\(\-:]\s*(.+)\)?/i);
          let reason = reasonMatch ? reasonMatch[1].replace(/\)$/, '').trim() : '';
          const selEl = document.getElementById(`sel-topup-${comp.key}`);
          const descEl = document.getElementById(`desc-topup-${comp.key}`);
          if (selEl && reason) {
            const optFound = Array.from(selEl.options).some(o => o.value === reason);
            if (optFound) {
              selEl.value = reason;
            } else {
              selEl.value = 'Lainnya';
              if (descEl) descEl.value = reason;
            }
          }
        } else if (rawVal.toLowerCase().startsWith('aman')) {
          setTopUpStatus(comp.key, 'Aman');
        }
      }
    }
  });
}

window.topUpComponentKeys = topUpComponentKeys;
window.setTopUpStatus = setTopUpStatus;
window.setAllTopUpAman = setAllTopUpAman;
window.handleTopUpSelectReason = handleTopUpSelectReason;
window.getTopUpComponentReason = getTopUpComponentReason;
window.buildTopUpKeteranganText = buildTopUpKeteranganText;
window.resetTopUpComponent = resetTopUpComponent;
window.initTopUpFormValues = initTopUpFormValues;

function openAchForm() {
  toggleModal('modal-action-decision', false);
  const job = findJobById(state.currentActionJobId);
  if (!job) return;

  // Pastikan noLambung selalu ada dan tidak pernah kosong/hilang
  if (!job.noLambung) {
    job.noLambung = job.no_lambung || job.lambung || (typeof extractLambungFromId === 'function' ? extractLambungFromId(state.currentActionJobId) : '');
    job.no_lambung = job.noLambung;
  }
  if (!job.typeUnit || job.typeUnit === 'Unit') {
    job.typeUnit = (typeof getUnitTypeFromMaster === 'function') ? getUnitTypeFromMaster(job.noLambung, 'Unit') : 'Unit';
  }

  // Reset manual override flag saat form dibuka fresh
  window._achPersonnelManualOverride = {
    'ach-opt-name': false,
    'ach-mp1-name': false,
    'ach-mp2-name': false
  };

  const isJobRequest = isJobAnOrderRequest(job);
  const isWashing = (job.cat === 'coal' || job.cat === 'rom' || job.cat === 'non_coal' || (job.id && job.id.startsWith('WTJ')) || job.serviceType === 'watertruck');

  // Tampilkan atau sembunyikan dropdown kondisi unit (Normal, Breakdown, Service)
  // Sesuai permintaan pengguna: Buka juga untuk akses Washingman (mp_wt) saat action job
  const oilmanBox = document.getElementById('ach-oilman-condition-box');
  const condSelect = document.getElementById('ach-unit-condition');
  const role = state.currentUser?.role;
  const canChooseCondition = (role === 'mp_lt' || role === 'mp_wt' || role === 'oilman' || role === 'washingman' || role === 'admin' || role === 'planner' || role === 'basecontrol');
  if (oilmanBox) {
    if (canChooseCondition && !isJobRequest) {
      oilmanBox.classList.remove('hidden');
      if (condSelect) {
        condSelect.value = job.unitCondition || '';
        handleOilmanConditionChange(condSelect.value);
      }
    } else {
      oilmanBox.classList.add('hidden');
      handleOilmanConditionChange('normal');
    }
  }

  // Khusus SCH Air Cleaner: Tampilkan informasi terakhir kali diganti (replace), berapa kali cleaning, dan sisa kuota cleaning (Foto 2)
  if (typeof renderAchAirCleanerInfo === 'function') {
    renderAchAirCleanerInfo(job);
  }

  const unitLabel = document.getElementById('ach-form-unit-label');
  const formTitle = document.getElementById('ach-form-title');
  const submitBtn = document.getElementById('ach-form-submit-btn');
  if (unitLabel) {
    const safeText = (v) => (typeof escapeHtml === 'function' ? escapeHtml(v) : String(v || '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch])));
    const unitCode = String(job.noLambung || '').trim();
    const unitLoc = String(job.lokasi || '').trim();
    const htmlParts = [];
    if (unitCode) htmlParts.push(`<span class="text-slate-950 font-bold">${safeText(unitCode)}</span>`);
    if (unitLoc) htmlParts.push(`<span class="text-slate-400 font-semibold">${safeText(unitLoc)}</span>`);
    if (isJobRequest) htmlParts.push('<span class="text-slate-400 font-semibold">[Job Request]</span>');
    unitLabel.innerHTML = htmlParts.length ? htmlParts.join(' ') : '-';
  }

  // Prefill Lokasi & Cluster Aktual untuk MP di lapangan
  const achClusterSel = document.getElementById('ach-cluster');
  const achLokasiInp = document.getElementById('ach-lokasi');
  if (achClusterSel) {
    achClusterSel.value = job.cluster || 'Selatan';
    if (!achClusterSel.value) achClusterSel.value = getParentCluster(job.cluster);
  }
  if (achLokasiInp) {
    achLokasiInp.value = job.lokasi || '';
  }
  if (formTitle) formTitle.textContent = isJobRequest ? 'Form Penyelesaian Job Request (DONE)' : 'Form Penyelesaian';
  if (submitBtn && isJobRequest) submitBtn.textContent = 'SIMPAN DONE';

  // Prefill Tanggal Pelaksanaan Pekerjaan (Default otomatis mengikuti hari ini / tanggal job)
  const currentTodayStr = (typeof getEffectiveTodayString === 'function') ? getEffectiveTodayString() : new Date().toISOString().split('T')[0];
  const isTopUpJob = (typeof isTopUpJobRecord === 'function') ? isTopUpJobRecord(job) : false;

  // Khusus SCH Top Up Oil: aturan jadwal sengaja dimajukan 1 hari (H+1) dari hari ini.
  // Ketika form penyelesaian job dibuka untuk dijalankan (baik oleh Admin maupun MP/Oilman),
  // tanggal pelaksanaan HARUS SELALU mengikuti waktu asli hari ini (currentTodayStr), bukan tanggal jadwal H+1.
  let initialExecDate;
  const isJobActuallyDone = Boolean(job.actionTimestamp || (job.status === 'ach' && job.tanggal_eksekusi));
  if (isTopUpJob && !isJobActuallyDone) {
    // SELALU tanggal hari ini jika baru dijalankan / belum selesai!
    initialExecDate = currentTodayStr;
  } else if (isJobActuallyDone && (job.tanggal_eksekusi || job.tanggalRealisasi)) {
    initialExecDate = (job.tanggal_eksekusi || job.tanggalRealisasi);
  } else if (isTopUpJob) {
    initialExecDate = currentTodayStr;
  } else {
    initialExecDate = (job.tanggalRealisasi || job.tanggal || currentTodayStr);
  }

  const dateInput = document.getElementById('ach-execution-date');
  const dateBadge = document.getElementById('ach-date-badge-info');
  if (dateInput) {
    dateInput.value = initialExecDate;
  }
  if (dateBadge) {
    if (initialExecDate === currentTodayStr) {
      dateBadge.textContent = 'Hari Ini';
      dateBadge.className = 'text-[10px] font-bold text-blue-700 bg-blue-50 border border-blue-200 px-1.5 py-0.5 rounded-full whitespace-nowrap';
    } else {
      dateBadge.textContent = 'Manual';
      dateBadge.className = 'text-[10px] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded-full whitespace-nowrap';
    }
  }

  // Prefill Shift Pelaksanaan Pekerjaan (Default otomatis mengikuti shift jadwal asli atau jam kerja realtime)
  const currentHour = new Date().getHours();
  // Jam 05:00 s/d 16:59 adalah Shift 1, Jam 17:00 s/d 04:59 adalah Shift 2
  const currentLiveShift = (currentHour >= 5 && currentHour < 17) ? 1 : 2;

  // AMBIL SHIFT ASLI DARI JADWAL (ID Baku atau properti shift/shift_rencana)
  const scheduledShift = (typeof extractShiftFromJob === 'function')
    ? extractShiftFromJob(job)
    : (parseInt(job.shift_rencana !== undefined ? job.shift_rencana : job.shift, 10) || null);

  let initialExecShift = currentLiveShift;
  if (isTopUpJob && !isJobActuallyDone) {
    // SCH Top Up yang baru dijalankan selalu mengikuti jam realtime saat form dibuka
    initialExecShift = currentLiveShift;
  } else if (job.executedShift) {
    initialExecShift = parseInt(job.executedShift, 10) || currentLiveShift;
  } else if (job.tanggalRealisasi && job.shift && !isTopUpJob) {
    initialExecShift = parseInt(job.shift, 10) || currentLiveShift;
  } else if (scheduledShift) {
    // ATURAN INTEGRITAS: Jadwal reguler (Greasing, Washing Coal/ROM, Air Cleaner) 
    // WAJIB menghormati shift jadwal aslinya (Shift 1 tetap 1, Shift 2 tetap 2)
    // agar jadwal Shift 1 tidak otomatis membajak Shift 2 saat diinput di malam hari!
    initialExecShift = scheduledShift;
  } else {
    initialExecShift = currentLiveShift;
  }

  const shiftSelect = document.getElementById('ach-execution-shift');
  const shiftBadge = document.getElementById('ach-shift-badge-info');
  if (shiftSelect) {
    shiftSelect.value = String(initialExecShift);
  }
  if (shiftBadge) {
    if (initialExecShift === currentLiveShift) {
      shiftBadge.textContent = 'Shift ' + initialExecShift + ' (Sesuai Jam Kerja)';
      shiftBadge.className = 'text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded-full whitespace-nowrap';
    } else {
      shiftBadge.textContent = 'Shift ' + initialExecShift + ' (Pilihan Manual MP)';
      shiftBadge.className = 'text-[10px] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded-full whitespace-nowrap';
    }
  }

  const startEl = document.getElementById('ach-jam-start');
  const endEl = document.getElementById('ach-jam-end');
  if (startEl) startEl.value = job.jamStart || job.jam_start || '';
  if (endEl) endEl.value = job.jamEnd || job.jam_end || '';

  const hmRow = document.getElementById('ach-hm-row');
  const jobKeadaanRow = document.getElementById('ach-job-keadaan-row');
  const photoContainer = document.getElementById('ach-photo-container');
  const jobTypeSelect = document.getElementById('ach-job-type');
  const keadaanSelect = document.getElementById('ach-unit-keadaan');
  const hmStopInput = document.getElementById('ach-hm-stop');
  const hmReadyInput = document.getElementById('ach-hm-ready');

  // Atur label HM secara seragam: HM Start & HM End (Sama untuk Job Request LT/WT dan Washing)
  const hmStopLabel = document.getElementById('ach-hm-stop-label');
  const hmReadyLabel = document.getElementById('ach-hm-ready-label');
  if (hmStopLabel) hmStopLabel.textContent = 'HM Start';
  if (hmReadyLabel) hmReadyLabel.textContent = 'HM End';

  if (isJobRequest) {
    if (photoContainer) photoContainer.classList.add('hidden');
    if (hmRow) hmRow.classList.remove('hidden');
    if (jobKeadaanRow) jobKeadaanRow.classList.remove('hidden');

    if (hmStopInput) hmStopInput.value = job.hmStart || job.hmStop || '';
    if (hmReadyInput) hmReadyInput.value = job.hmEnd || job.hmReady || '';

    if (keadaanSelect) {
      const initKondisi = String(job.kondisi || '').toUpperCase();
      const defaultKeadaan = (initKondisi.includes('SERVICE')) ? 'SERVICE' : 'BREAKDOWN';
      keadaanSelect.value = defaultKeadaan;
    }

    if (jobTypeSelect) {
      if (isWashing) {
        jobTypeSelect.innerHTML = `
          <option value="">-- Pilih Job --</option>
          <option value="Washing Coal">Washing Coal</option>
          <option value="Washing Non Coal">Washing Non Coal</option>
        `;
      } else {
        jobTypeSelect.innerHTML = `
          <option value="">-- Pilih Pekerjaan Breakdown --</option>
          <option value="Greasing">Greasing</option>
          <option value="Clean Air Cleaner">Air Cleaner</option>
          <option value="Top Up Oil">Top Up Oil</option>
        `;
        const reqJob = String(job.requestedJob || '').toLowerCase();
        if (reqJob.includes('air')) jobTypeSelect.value = 'Clean Air Cleaner';
        else if (reqJob.includes('greas')) jobTypeSelect.value = 'Greasing';
        else if (reqJob.includes('oil') || reqJob.includes('top')) jobTypeSelect.value = 'Top Up Oil';
        else jobTypeSelect.value = '';
      }
    }

    if (typeof handleAchKeadaanChange === 'function' && keadaanSelect) {
      handleAchKeadaanChange(keadaanSelect.value);
    }
  } else {
    if (photoContainer) photoContainer.classList.remove('hidden');
    // Untuk pekerjaan Washing (Washing ROM, Coal, Non-Coal): Tampilkan input HM Start & End pada action normal
    if (isWashing) {
      if (hmRow) hmRow.classList.remove('hidden');
      if (hmStopInput) hmStopInput.value = job.hmStart || job.hmStop || '';
      if (hmReadyInput) hmReadyInput.value = job.hmEnd || job.hmReady || '';
    } else {
      if (hmRow) hmRow.classList.add('hidden');
    }
    if (jobKeadaanRow) jobKeadaanRow.classList.add('hidden');
  }

  const ltCustom = document.getElementById('ach-lt-custom');
  if (ltCustom) {
    ltCustom.innerHTML = '<option value="">-- Pilih Armada --</option>';
    // Sesuai Foto 2: Pilihan armada disinkronkan murni dari Data Master state.masterArmada
    const armadaList = (state.masterArmada && state.masterArmada.length > 0)
      ? state.masterArmada.filter(a => {
        const jenis = (a.jenis || a.tipe || '').toUpperCase();
        const nomor = (a.nomor || a.unit || '').toUpperCase();
        return isWashing
          ? (jenis.includes('WT') || jenis.includes('WATER') || nomor.startsWith('WT'))
          : (jenis.includes('LT') || jenis.includes('LUBE') || nomor.startsWith('LT'));
      })
      : [];

    // Kelompokkan armada per cluster
    const clusterGroups = {};
    armadaList.forEach(arm => {
      const cName = (arm.cluster || 'KGU SELATAN').toUpperCase();
      if (!clusterGroups[cName]) clusterGroups[cName] = [];
      const noArmada = arm.nomor || arm.unit;
      if (noArmada && !clusterGroups[cName].includes(noArmada)) {
        clusterGroups[cName].push(noArmada);
      }
    });

    if (Object.keys(clusterGroups).length === 0) {
      // Tidak ada armada dummy - murni dari master data
    }

    window._searchablePersonnelData['ach-lt-custom'] = [
      { value: '', label: '-- Pilih Armada --', cluster: '' }
    ];

    Object.keys(clusterGroups).forEach(cName => {
      const grp = document.createElement('optgroup');
      grp.label = cName;
      clusterGroups[cName].forEach(u => {
        const opt = document.createElement('option');
        opt.value = u;
        opt.textContent = `${u} (${cName})`;
        grp.appendChild(opt);

        window._searchablePersonnelData['ach-lt-custom'].push({
          value: u,
          label: `${u} (${cName})`,
          cluster: cName
        });
      });
      ltCustom.appendChild(grp);
    });

    // DETEKSI KERAS AKUN LOGIN MANPOWER (NRP / NAMA):
    // Jika user yang login adalah Manpower (Washingman / Oilman), default armada otomatis adalah armada akun login tersebut!
    const mpProfileAch = (typeof detectActionManpowerProfile === 'function')
      ? detectActionManpowerProfile(job, initialExecShift, initialExecDate)
      : null;

    let existingArmada = '';
    if (mpProfileAch && mpProfileAch.isFieldWorker && mpProfileAch.armada) {
      existingArmada = mpProfileAch.armada;
    } else {
      existingArmada = (job.armada && job.armada !== '-') ? job.armada : ((job.wtUnit && job.wtUnit !== '-') ? job.wtUnit : ((job.ltUnit && job.ltUnit !== '-') ? job.ltUnit : ''));
      if (!existingArmada || existingArmada === '-') {
        existingArmada = (typeof resolveJobArmada === 'function' ? resolveJobArmada(job) : '');
      }
    }

    const cleanExisting = String(existingArmada || '').replace(/\s*\(.*?\)/g, '').trim().toUpperCase();
    const matchedItem = window._searchablePersonnelData['ach-lt-custom'].find(i => i.value === cleanExisting || i.value === existingArmada);

    if (cleanExisting && (matchedItem || [...ltCustom.options].some(o => o.value === cleanExisting))) {
      selectSearchableOption('ach-lt-custom', cleanExisting, matchedItem ? matchedItem.label : cleanExisting, false);
      // Sinkronkan personil otomatis mengikuti shift pelaksanaan yang aktif (isSilent = true agar tidak memunculkan toast saat form dibuka)
      handleAchShiftChange(initialExecShift, true);

      // Jika akun login adalah MP, pastikan MP1 terisi nama akun login dan driver armada
      if (mpProfileAch && mpProfileAch.isFieldWorker) {
        if (mpProfileAch.mp1) {
          selectSearchableOption('ach-mp1-name', mpProfileAch.mp1, mpProfileAch.mp1, false);
        }
        if (mpProfileAch.opt && mpProfileAch.opt !== '-') {
          selectSearchableOption('ach-opt-name', mpProfileAch.opt, mpProfileAch.opt, false);
        }
        if (mpProfileAch.mp2 && mpProfileAch.mp2 !== '-') {
          selectSearchableOption('ach-mp2-name', mpProfileAch.mp2, mpProfileAch.mp2, false);
        }
      }
    } else {
      selectSearchableOption('ach-lt-custom', '', '', false);
      populateAchPersonnelSelects('', '', '', isWashing);
    }
  }

  const washConditionsEl = document.getElementById('ach-washing-conditions');
  if (washConditionsEl) {
    if (isWashing && !isJobRequest) {
      washConditionsEl.classList.remove('hidden');
      const opSel = document.getElementById('ach-wash-operator');
      const trnSel = document.getElementById('ach-wash-turun');
      const swgSel = document.getElementById('ach-wash-swing');
      const isAlreadyActioned = ['ach', 'achieved', 'done', 'service', 'bd', 'breakdown', 'non_ach', 'non-ach'].includes(String(job.status_final || job.status || '').toLowerCase().trim());
      if (opSel) opSel.value = (isAlreadyActioned && job.adaOperator && job.adaOperator !== '-') ? job.adaOperator : 'Ya';
      if (trnSel) trnSel.value = (isAlreadyActioned && job.unitTurun && job.unitTurun !== '-') ? job.unitTurun : 'Ya';
      if (swgSel) swgSel.value = (isAlreadyActioned && job.unitSwing && job.unitSwing !== '-') ? job.unitSwing : 'Ya';
    } else {
      washConditionsEl.classList.add('hidden');
    }
  }

  const isSchTopUp = !isJobRequest && isTopUpJob;
  const topupContainer = document.getElementById('ach-topup-container');
  const ketContainer = document.getElementById('ach-keterangan-container');

  if (topupContainer) {
    if (isSchTopUp) {
      topupContainer.classList.remove('hidden');
      initTopUpFormValues(job);
    } else {
      topupContainer.classList.add('hidden');
    }
  }

  if (ketContainer) {
    if (isSchTopUp) {
      ketContainer.classList.add('hidden');
    } else {
      ketContainer.classList.remove('hidden');
    }
  }

  const ketInput = document.getElementById('ach-keterangan');
  const ketLabel = document.getElementById('ach-keterangan-label');

  if (ketLabel) {
    if (isJobRequest) {
      ketLabel.textContent = 'Keterangan';
    } else {
      ketLabel.textContent = 'Temuan / Kendala Penghambat Job';
    }
  }

  if (ketInput) {
    ketInput.value = '';
    if (isJobRequest) {
      ketInput.placeholder = 'Keterangan pengerjaan...';
    } else {
      ketInput.placeholder = 'Contoh: Nihil / Tidak ada kendala';
    }
  }

  state.currentAchPhotos = [];
  const mInp = document.getElementById('ach-photo-multi-input'); if (mInp) mInp.value = '';
  const cInp = document.getElementById('ach-photo-camera-input'); if (cInp) cInp.value = '';
  const gInp = document.getElementById('ach-photo-gallery-input'); if (gInp) gInp.value = '';
  renderAchPhotoSlots();

  // Aturan Pengguna: Eviden foto tidak akan muncul dulu sebelum memilih armada (untuk generate watermark)
  if (typeof updateAchPhotoVisibility === 'function') {
    updateAchPhotoVisibility();
  }

  const sNotesEl = document.getElementById('ach-service-notes');
  if (sNotesEl) sNotesEl.value = job.serviceNotes || '';
  const bdNotesEl = document.getElementById('ach-bd-notes');
  if (bdNotesEl) bdNotesEl.value = job.bdNotes || '';
  const parkirNotesEl = document.getElementById('ach-parkir-notes');
  if (parkirNotesEl) parkirNotesEl.value = job.parkirNotes || '';

  toggleModal('modal-ach-form', true);
}

async function submitAchAction(event) {
  if (event) event.preventDefault();
  const job = findJobById(state.currentActionJobId);
  if (!job) {
    showToast('Job tidak ditemukan!', 'error');
    return;
  }

  const isJobRequest = isJobAnOrderRequest(job);
  const isWashing = (job.cat === 'coal' || job.cat === 'rom' || job.cat === 'non_coal' || (job.id && job.id.startsWith('WTJ')) || job.serviceType === 'watertruck');
  const isTopUpJob = (typeof isTopUpJobRecord === 'function') ? isTopUpJobRecord(job) : false;
  const isSchTopUp = !isJobRequest && isTopUpJob;
  const canChooseCondition = (state.currentUser?.role === 'mp_lt' || state.currentUser?.role === 'mp_wt' || state.currentUser?.role === 'oilman' || state.currentUser?.role === 'washingman' || state.currentUser?.role === 'admin' || state.currentUser?.role === 'planner' || state.currentUser?.role === 'basecontrol');
  const hasConditionBox = canChooseCondition && !isJobRequest;
  const unitCondition = hasConditionBox ? (document.getElementById('ach-unit-condition')?.value || '') : 'normal';

  if (hasConditionBox && (!unitCondition || unitCondition === '')) {
    showToast('Silakan pilih Kondisi Unit Lapangan terlebih dahulu!', 'warning');
    return;
  }

  if (unitCondition === 'service') {
    const serviceNotes = (document.getElementById('ach-service-notes')?.value || '').trim();
    if (!serviceNotes) {
      showToast('Keterangan / catatan service wajib diisi!', 'warning');
      const noteEl = document.getElementById('ach-service-notes');
      if (noteEl) noteEl.focus();
      return;
    }

    const execShift = parseInt(document.getElementById('ach-execution-shift')?.value || job.shift || 1, 10);
    const execDate = document.getElementById('ach-execution-date')?.value || getEffectiveTodayString();

    // Otomatis deteksi armada & personil dari akun pengisi keterangan / settingan penugasan
    const resolved = (typeof autoResolveJobArmadaAndCrew === 'function')
      ? autoResolveJobArmadaAndCrew(job, execShift, execDate)
      : { armada: '-', opt: '-', mp1: '-', mp2: '-' };

    let rawLtVal = (document.getElementById('ach-lt-custom')?.value || '').trim();
    let ltValue = rawLtVal.replace(/\s*\(.*?\)/g, '').trim().toUpperCase();
    if (!ltValue || ltValue === '-' || ltValue.startsWith('--')) {
      const ltEl = document.getElementById('ach-lt-custom');
      const selText = ltEl && ltEl.selectedIndex >= 0 ? (ltEl.options[ltEl.selectedIndex]?.text || '') : '';
      const cleanedText = selText.replace(/\s*\(.*?\)/g, '').trim().toUpperCase();
      if (cleanedText && cleanedText !== '-' && !cleanedText.startsWith('--')) ltValue = cleanedText;
    }
    if (!ltValue || ltValue === '-' || ltValue.startsWith('--')) {
      ltValue = resolved.armada || (typeof resolveJobArmada === 'function' ? resolveJobArmada(job) : '') || job.armada || job.ltUnit || job.wtUnit || '-';
    }
    ltValue = ltValue.replace(/\s*\(.*?\)/g, '').trim().toUpperCase();

    const optVal = (document.getElementById('ach-opt-name')?.value || document.getElementById('search-ach-opt-name')?.value || '').trim() || ((typeof isDummyPersonnelName === 'function' && !isDummyPersonnelName(resolved.opt)) ? resolved.opt : '') || job.opt || '-';
    const mp1Val = (document.getElementById('ach-mp1-name')?.value || document.getElementById('search-ach-mp1-name')?.value || '').trim() || ((typeof isDummyPersonnelName === 'function' && !isDummyPersonnelName(resolved.mp1)) ? resolved.mp1 : '') || job.mp1 || '-';
    const mp2Val = (document.getElementById('ach-mp2-name')?.value || document.getElementById('search-ach-mp2-name')?.value || '').trim() || ((typeof isDummyPersonnelName === 'function' && !isDummyPersonnelName(resolved.mp2)) ? resolved.mp2 : '') || job.mp2 || '-';

    job.status = 'service';
    job.unitCondition = 'service';
    job.isPending = false;
    job.isLocked = true;
    job.executedShift = execShift;
    job.shift_eksekusi = execShift;
    if (isJobRequest) {
      job.shift = execShift;
    } else {
      job.originalShift = job.originalShift || job.shift_rencana || (typeof getCompletedJobPlannedShift === 'function' ? getCompletedJobPlannedShift(job) : job.shift) || 1;
      job.shift_rencana = job.originalShift;
      job.shift = job.originalShift;
    }
    job.ltUnit = isWashing ? '-' : ltValue;
    job.wtUnit = isWashing ? ltValue : '-';
    job.armada = ltValue;
    job.armadaUnit = ltValue;
    job.armada_unit = ltValue;
    if (isWashing) job.targetType = 'WT';
    job.opt = optVal;
    job.opt_name = optVal;
    job.mp1 = mp1Val;
    job.mp2 = mp2Val;
    job.keterangan = `[SERVICE]: ${serviceNotes}`;
    job.serviceNotes = serviceNotes;
    job.tanggalRealisasi = execDate;
    job.tanggal_eksekusi = execDate;

    // Sesuai aturan: Unit yang service WAJIB ada penyemprotan air cleaner sehingga otomatis masuk ke rekapan Air Cleaner
    // Dengan label keterangan service (misal: "PCR", "Service", dsb)
    // Air Cleaner hanya dicatat untuk SCH Air Cleaner & Job Request LT (bukan SCH kategori lain / washing WT)
    const isAcSchCat = (job.cat === 'aircleaner' || job.cat === 'air_cleaner');
    if (typeof updateAirCleanerRecord === 'function' && !isWashing && (isAcSchCat || isJobRequest)) {
      updateAirCleanerRecord(job.noLambung, getUnitTypeFromMaster(job.noLambung, job.typeUnit), 'service', serviceNotes, execDate);
    }

    if (typeof lockJobHistorySnapshot === 'function') {
      lockJobHistorySnapshot(job, 'SERVICE', job.keterangan);
    }
    toggleModal('modal-ach-form', false);
    showToast(`Unit ${job.noLambung} dicatat status SERVICE (${serviceNotes}) & otomatis masuk rekapan Air Cleaner!`, 'success');
    notifyDataChanged({ source: 'service_status', jobId: job.id, orderId: isJobRequest ? job.id : null });
    return;
  }

  if (unitCondition === 'breakdown') {
    const bdNotes = document.getElementById('ach-bd-notes')?.value.trim() || 'Unit breakdown lapangan';
    const execShift = parseInt(document.getElementById('ach-execution-shift')?.value || job.shift || 1, 10);
    const execDate = document.getElementById('ach-execution-date')?.value || getEffectiveTodayString();

    // Otomatis deteksi armada & personil dari akun pengisi keterangan / settingan penugasan
    const resolved = (typeof autoResolveJobArmadaAndCrew === 'function')
      ? autoResolveJobArmadaAndCrew(job, execShift, execDate)
      : { armada: '-', opt: '-', mp1: '-', mp2: '-' };

    job.status = 'bd';
    job.unitCondition = 'breakdown';
    job.isPending = false;
    job.isLocked = true;
    job.executedShift = execShift;
    job.shift_eksekusi = execShift;
    if (isJobRequest) {
      job.shift = execShift;
    } else {
      job.originalShift = job.originalShift || job.shift_rencana || (typeof getCompletedJobPlannedShift === 'function' ? getCompletedJobPlannedShift(job) : job.shift) || 1;
      job.shift_rencana = job.originalShift;
      job.shift = job.originalShift;
    }
    if (resolved.armada && resolved.armada !== '-') {
      job.armada = resolved.armada;
      job.armada_unit = resolved.armada;
      job.armadaUnit = resolved.armada;
      job.ltUnit = isWashing ? '-' : resolved.armada;
      job.wtUnit = isWashing ? resolved.armada : '-';
    }
    if (resolved.opt && resolved.opt !== '-') { job.opt = resolved.opt; job.opt_name = resolved.opt; }
    if (resolved.mp1 && resolved.mp1 !== '-') { job.mp1 = resolved.mp1; }
    if (resolved.mp2 && resolved.mp2 !== '-') { job.mp2 = resolved.mp2; }
    job.keterangan = `[BREAKDOWN]: ${bdNotes}`;
    job.bdNotes = bdNotes;
    job.tanggalRealisasi = execDate;
    job.tanggal_eksekusi = execDate;
    // Job Request LT yang breakdown air cleaner tercatat di riwayat Air Cleaner
    const bdAcText = `${job.requestedJob || ''} ${job.deskripsi || ''} ${bdNotes}`.toLowerCase();
    if (isJobRequest && !isWashing && bdAcText.includes('air cleaner') && typeof updateAirCleanerRecord === 'function') {
      updateAirCleanerRecord(job.noLambung, getUnitTypeFromMaster(job.noLambung, job.typeUnit), 'service', 'BD', execDate);
    }
    if (typeof lockJobHistorySnapshot === 'function') {
      lockJobHistorySnapshot(job, 'BREAKDOWN', job.keterangan);
    }
    toggleModal('modal-ach-form', false);
    showToast(`Unit ${job.noLambung} dicatat status BD (Breakdown)!`, 'warning');
    notifyDataChanged({ source: 'bd_status', jobId: job.id, orderId: isJobRequest ? job.id : null });
    return;
  }

  if (unitCondition === 'parkir') {
    // Sesuai permintaan pengguna: Unit parkir hanya dimintai keterangan (seperti breakdown), tanpa meminta foto!
    const parkirNotes = (document.getElementById('ach-parkir-notes')?.value || '').trim() || 'Unit parkir / standby lapangan';
    const execShift = parseInt(document.getElementById('ach-execution-shift')?.value || job.shift || 1, 10);
    const execDate = document.getElementById('ach-execution-date')?.value || getEffectiveTodayString();

    // Otomatis deteksi armada & personil dari akun pengisi keterangan / settingan penugasan
    const resolved = (typeof autoResolveJobArmadaAndCrew === 'function')
      ? autoResolveJobArmadaAndCrew(job, execShift, execDate)
      : { armada: '-', opt: '-', mp1: '-', mp2: '-' };

    job.status = 'parkir';
    job.unitCondition = 'parkir';
    job.isPending = false;
    job.isLocked = true;
    job.executedShift = execShift;
    job.shift_eksekusi = execShift;
    if (isJobRequest) {
      job.shift = execShift;
    } else {
      job.originalShift = job.originalShift || job.shift_rencana || (typeof getCompletedJobPlannedShift === 'function' ? getCompletedJobPlannedShift(job) : job.shift) || 1;
      job.shift_rencana = job.originalShift;
      job.shift = job.originalShift;
    }
    if (resolved.armada && resolved.armada !== '-') {
      job.armada = resolved.armada;
      job.armada_unit = resolved.armada;
      job.armadaUnit = resolved.armada;
      job.ltUnit = isWashing ? '-' : resolved.armada;
      job.wtUnit = isWashing ? resolved.armada : '-';
    }
    if (resolved.opt && resolved.opt !== '-') { job.opt = resolved.opt; job.opt_name = resolved.opt; }
    if (resolved.mp1 && resolved.mp1 !== '-') { job.mp1 = resolved.mp1; }
    if (resolved.mp2 && resolved.mp2 !== '-') { job.mp2 = resolved.mp2; }
    job.keterangan = `[PARKIR]: ${parkirNotes}`;
    job.parkirNotes = parkirNotes;
    job.tanggalRealisasi = execDate;
    job.tanggal_eksekusi = execDate;
    if (typeof lockJobHistorySnapshot === 'function') {
      lockJobHistorySnapshot(job, 'PARKIR', job.keterangan);
    }
    toggleModal('modal-ach-form', false);
    showToast(`Unit ${job.noLambung} dicatat status PARKIR (${parkirNotes})!`, 'info');
    notifyDataChanged({ source: 'parkir_status', jobId: job.id, orderId: isJobRequest ? job.id : null });
    return;
  }

  const jamStart = document.getElementById('ach-jam-start')?.value || '';
  const jamEnd = document.getElementById('ach-jam-end')?.value || '';

  if (unitCondition === 'normal') {
    const ltEl = document.getElementById('ach-lt-custom');
    const optEl = document.getElementById('ach-opt-name');
    const mp1El = document.getElementById('ach-mp1-name');
    const mp2El = document.getElementById('ach-mp2-name');

    const searchOptEl = document.getElementById('search-ach-opt-name');
    const searchMp1El = document.getElementById('search-ach-mp1-name');
    const searchMp2El = document.getElementById('search-ach-mp2-name');

    let rawLt = (ltEl?.value || '').replace(/\s*\(.*?\)/g, '').trim().toUpperCase();
    if (!rawLt || rawLt === '' || rawLt === '-' || rawLt.startsWith('--')) {
      const selText = ltEl && ltEl.selectedIndex >= 0 ? (ltEl.options[ltEl.selectedIndex]?.text || '') : '';
      const cleanedText = selText.replace(/\s*\(.*?\)/g, '').trim().toUpperCase();
      if (cleanedText && cleanedText !== '-' && !cleanedText.startsWith('--')) rawLt = cleanedText;
    }

    const rawOpt = (optEl?.value || searchOptEl?.value || '').trim();
    const rawMp1 = (mp1El?.value || searchMp1El?.value || '').trim();
    let rawMp2 = (mp2El?.value || searchMp2El?.value || '').trim();
    if (rawMp2 === '- (Tidak Ada)' || rawMp2 === 'Tidak Ada') {
      rawMp2 = '-';
    }
    if (mp2El && rawMp2 === '-') {
      mp2El.value = '-';
    }

    if (!rawLt || rawLt === '' || rawLt === '-' || rawLt.startsWith('--')) {
      showToast('Armada wajib dipilih!', 'warning');
      if (ltEl) ltEl.focus();
      return;
    }
    if (!rawOpt || rawOpt === '' || rawOpt === '-' || rawOpt.startsWith('--')) {
      showToast('Nama Operator (OPT) wajib dipilih!', 'warning');
      if (searchOptEl) searchOptEl.focus();
      else if (optEl) optEl.focus();
      return;
    }
    if (!rawMp1 || rawMp1 === '' || rawMp1 === '-' || rawMp1.startsWith('--')) {
      showToast('Nama MP 1 wajib dipilih!', 'warning');
      if (searchMp1El) searchMp1El.focus();
      else if (mp1El) mp1El.focus();
      return;
    }
    // MP 2: Nilai '-' (- Tidak Ada) adalah AMAN (sah), hanya error jika benar-benar belum dipilih (kosong atau placeholder '--')
    if (!rawMp2 || rawMp2 === '' || rawMp2.startsWith('--')) {
      showToast('Nama MP 2 wajib dipilih (pilih nama personil atau - Tidak Ada)!', 'warning');
      if (searchMp2El) searchMp2El.focus();
      else if (mp2El) mp2El.focus();
      return;
    }

    if (!jamStart || !jamEnd) {
      showToast('Jam Start dan Jam Selesai (End) wajib diisi!', 'warning');
      return;
    }
  }

  if (!isJobRequest) {
    const validPhotos = (state.currentAchPhotos || []).filter(p => p && typeof p === 'string' && p.trim() !== '');
    if (validPhotos.length < 2) {
      showToast(`Minimal 2 foto wajib dilampirkan sebelum menyelesaikan job! (Saat ini baru ada ${validPhotos.length} foto)`, 'warning');
      return;
    }
    if (validPhotos.length > 5) {
      showToast('Maksimal 5 foto yang diperbolehkan! Silakan hapus kelebihan foto.', 'warning');
      return;
    }
  }

  let topUpBuiltKeterangan = '';

  // Validasi Khusus SCH Top Up Oil: Pastikan 4 komponen (Oli Engine, Transmisi/Swing, Hydraulic, Coolant) terisi
  if (isSchTopUp && unitCondition === 'normal') {
    for (const comp of topUpComponentKeys) {
      const compStatus = window._topUpState?.[comp.key]?.status;
      if (!compStatus) {
        showToast(`Silakan pilih status (Aman / Tidak) untuk ${comp.label}!`, 'warning');
        const cardEl = document.getElementById(`card-topup-${comp.key}`);
        if (cardEl) {
          cardEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
          cardEl.classList.add('ring-2', 'ring-rose-400');
          setTimeout(() => cardEl.classList.remove('ring-2', 'ring-rose-400'), 2500);
        }
        return;
      }
      if (compStatus === 'Tidak') {
        const reason = getTopUpComponentReason(comp.key);
        if (!reason) {
          showToast(`Silakan pilih atau isi keterangan kendala untuk ${comp.label}!`, 'warning');
          const selEl = document.getElementById(`sel-topup-${comp.key}`);
          if (selEl) {
            selEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
            selEl.focus();
          }
          return;
        }
      }
    }
    topUpBuiltKeterangan = buildTopUpKeteranganText();
  }

  // LAYER 2 GUARD: CEK DOUBLE-ACTION / OVERWRITE SEBELUM PROSES SIMPAN KE CLOUD
  if (window._isAchSubmitting) {
    console.warn('[Submit Ach Action] Proses simpan sedang berjalan, mengabaikan klik berulang.');
    return;
  }
  window._isAchSubmitting = true;

  const isAlreadyDone = await checkJobAlreadyActionedGuard(job, true);
  if (isAlreadyDone) {
    window._isAchSubmitting = false;
    toggleModal('modal-ach-form', false);
    return;
  }

  const submitBtn = document.getElementById('ach-form-submit-btn');
  const origBtnHtml = submitBtn ? submitBtn.innerHTML : 'Simpan ACH';

  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.innerHTML = `
      <span class="inline-flex items-center justify-center space-x-2">
        <svg class="animate-spin -ml-1 mr-2 h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
          <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
          <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
        </svg>
        <span id="ach-submit-loading-msg">Menyimpan Job...</span>
      </span>
    `;
  }

  try {
    let uploadedPhotos = isJobRequest ? [] : [...(state.currentAchPhotos || [])].filter(p => p && typeof p === 'string' && p.trim() !== '');
    // isWashing sudah diinisialisasi di awal fungsi submitAchAction
    let rawLtVal = (document.getElementById('ach-lt-custom')?.value || '').trim();
    let ltValue = rawLtVal.replace(/\s*\(.*?\)/g, '').trim().toUpperCase();
    if (!ltValue || ltValue === '-' || ltValue.startsWith('--')) {
      const ltEl = document.getElementById('ach-lt-custom');
      const selText = ltEl && ltEl.selectedIndex >= 0 ? (ltEl.options[ltEl.selectedIndex]?.text || '') : '';
      const cleanedText = selText.replace(/\s*\(.*?\)/g, '').trim().toUpperCase();
      if (cleanedText && cleanedText !== '-' && !cleanedText.startsWith('--')) ltValue = cleanedText;
    }
    if (!ltValue || ltValue === '-' || ltValue.startsWith('--')) {
      ltValue = (typeof resolveJobArmada === 'function' ? resolveJobArmada(job) : '') || job.armada || job.ltUnit || job.wtUnit || '-';
    }
    ltValue = ltValue.replace(/\s*\(.*?\)/g, '').trim().toUpperCase();

    const optVal = (document.getElementById('ach-opt-name')?.value || document.getElementById('search-ach-opt-name')?.value || '').trim() || job.opt || '-';
    const mp1Val = (document.getElementById('ach-mp1-name')?.value || document.getElementById('search-ach-mp1-name')?.value || '').trim() || job.mp1 || '-';
    const mp2Val = (document.getElementById('ach-mp2-name')?.value || document.getElementById('search-ach-mp2-name')?.value || '').trim() || job.mp2 || '-';
    const execShift = parseInt(document.getElementById('ach-execution-shift')?.value || job.shift || 1, 10);
    job.executedShift = execShift;
    job.shift_eksekusi = execShift;
    if (isJobRequest) {
      job.shift = execShift;
    } else {
      job.originalShift = job.originalShift || job.shift_rencana || (typeof getCompletedJobPlannedShift === 'function' ? getCompletedJobPlannedShift(job) : job.shift) || 1;
      job.shift_rencana = job.originalShift;
      job.shift = job.originalShift;
    }
    let ket = (isSchTopUp && unitCondition === 'normal')
      ? (topUpBuiltKeterangan || buildTopUpKeteranganText())
      : ((document.getElementById('ach-keterangan')?.value || '').trim() || (isJobRequest ? 'Selesai sesuai SOP' : 'Nihil / Lancar sesuai SOP'));

    let reqFinalStatus = 'DONE';
    let reqStatusLower = 'done';
    if (isJobRequest) {
      if (!jamStart || !jamEnd) {
        showToast('Jam start dan jam selesai wajib diisi!', 'warning');
        return;
      }
      const selectedKeadaan = document.getElementById('ach-unit-keadaan')?.value;
      if (!selectedKeadaan) {
        showToast('Silakan pilih Keadaan Unit (Breakdown atau Service / Maintenance)!', 'warning');
        return;
      }

      let selectedJobType = document.getElementById('ach-job-type')?.value;
      if (selectedKeadaan === 'SERVICE') {
        selectedJobType = 'Service / Maintenance';
        reqFinalStatus = 'SERVICE';
        reqStatusLower = 'service';
      } else if (selectedKeadaan === 'WASHING') {
        selectedJobType = 'Washing Request';
        reqFinalStatus = 'WASHING REQUEST';
        reqStatusLower = 'washing';
      } else if (selectedKeadaan === 'BREAKDOWN') {
        if (!selectedJobType) {
          showToast('Untuk Breakdown, silakan pilih Pekerjaan: Greasing, Air Cleaner, atau Top Up Oil!', 'warning');
          return;
        }
        reqFinalStatus = 'BREAKDOWN';
        reqStatusLower = 'bd';
        let bdPrefix = '';
        const jtLow = String(selectedJobType).toLowerCase();
        if (jtLow.includes('greas')) bdPrefix = 'BD (Greasing/Adjust Track)';
        else if (jtLow.includes('oil') || jtLow.includes('top up')) bdPrefix = 'BD (Add Oil/Grease)';
        else if (jtLow.includes('air cleaner')) bdPrefix = 'BD (Clean Air Cleaner)';
        if (bdPrefix) {
          const cleanKet = String(ket || '').trim();
          if (!cleanKet || cleanKet === '-' || cleanKet.toLowerCase() === 'selesai sesuai sop') {
            ket = bdPrefix;
          } else if (!cleanKet.toLowerCase().startsWith(bdPrefix.toLowerCase())) {
            ket = `${bdPrefix} : ${cleanKet}`;
          }
        }
      }

      job.hmStop = document.getElementById('ach-hm-stop')?.value || '';
      job.hmReady = document.getElementById('ach-hm-ready')?.value || '';
      job.requestedJob = selectedJobType;
      job.kondisi = selectedKeadaan;
    }

    // Ambil nilai HM Start & HM End jika form HM terisi (baik Washing maupun Job Request)
    const hmValStart = (document.getElementById('ach-hm-stop')?.value || '').trim();
    const hmValEnd = (document.getElementById('ach-hm-ready')?.value || '').trim();
    if (hmValStart || hmValEnd) {
      job.hmStart = hmValStart;
      job.hmEnd = hmValEnd;
      job.hmStop = hmValStart;
      job.hmReady = hmValEnd;
      if (hmValStart && hmValEnd) {
        job.hmUnit = `${hmValStart} s/d ${hmValEnd}`;
      } else {
        job.hmUnit = hmValStart || hmValEnd;
      }
    }

    // Sinkronisasi otomatis ke Monitoring Air Cleaner (KHUSUS LT):
    // 1. Dari schedule air cleaner (job.cat === 'aircleaner')
    // 2. Dari job request yang permintaannya air cleaner / deskripsi mengandung air cleaner
    // 3. Dari unit berstatus SERVICE, atau Job Request yang mengandung kata "service" (walau tanpa kata air cleaner)
    const isLtTarget = (job.targetType === 'LT' || !job.serviceType || job.serviceType === 'lubetruck' || String(job.id || '').startsWith('LT') || String(job.id || '').startsWith('UNS-LT'));
    if (isLtTarget) {
      const selectedReqJob = document.getElementById('ach-job-type')?.value || '';
      const selectedKeadaan = (document.getElementById('ach-keadaan-unit')?.value || job.kondisi || '').toUpperCase();
      const reqJobStr = String(selectedReqJob || job.requestedJob || '').toLowerCase();
      const descStr = String(job.deskripsi || '').toLowerCase();
      const ketStr = String(ket || job.keterangan || '').toLowerCase();

      const isAcCat = (job.cat === 'aircleaner' || job.cat === 'air_cleaner');
      const isAcReq = (selectedReqJob === 'Clean Air Cleaner') ||
        reqJobStr.includes('air cleaner') ||
        descStr.includes('air cleaner') ||
        ketStr.includes('air cleaner');

      // Kriteria baru: jika job request mengandung SERVICE walau tidak ada kata air cleaner, ATAU unit berstatus/kondisi SERVICE:
      const isServiceAction = (job.status === 'service' || selectedKeadaan === 'SERVICE' || String(job.kondisi || '').toUpperCase() === 'SERVICE') ||
        reqJobStr.includes('service') ||
        descStr.includes('service') ||
        ketStr.includes('service');

      const isReqBdAction = isJobRequest && (reqStatusLower === 'bd' || selectedKeadaan === 'BREAKDOWN');
      if (isAcCat || (!isReqBdAction && (isAcReq || isServiceAction) && isJobRequest)) {
        const psRadio = document.querySelector('input[name="ach-ps-type"]:checked');
        let psCode = psRadio ? psRadio.value : '';
        if (!psCode) {
          const allText = `${selectedKeadaan} ${descStr} ${ketStr}`;
          const m = allText.match(/PS\s*(\d+)/i);
          if (m) psCode = 'PS' + m[1];
          else if (isServiceAction) psCode = (job.serviceNotes && job.serviceNotes.length <= 15) ? job.serviceNotes : 'SERVICE';
        }
        const execDateVal = document.getElementById('ach-execution-date')?.value || getEffectiveTodayString();
        updateAirCleanerRecord(job.noLambung, getUnitTypeFromMaster(job.noLambung, job.typeUnit), isServiceAction ? 'service' : 'clean', psCode, execDateVal);
      }
    }

    // isWashing already defined above
    if (isWashing && !isJobRequest) {
      job.adaOperator = document.getElementById('ach-wash-operator')?.value || 'Ya';
      job.unitTurun = document.getElementById('ach-wash-turun')?.value || 'Ya';
      job.unitSwing = document.getElementById('ach-wash-swing')?.value || 'Ya';
    }

    // Prioritas Manpower (MP): Perbarui lokasi & cluster aktual langsung ke Master Unit & Jadwal
    const newCluster = document.getElementById('ach-cluster')?.value || job.cluster;
    const newLokasi = (document.getElementById('ach-lokasi')?.value || job.lokasi || '').trim().toUpperCase();
    const normAchCluster = (c) => String((typeof getParentCluster === 'function') ? getParentCluster(c) : String(c || '').replace(/^KGU\s+/i, '')).trim().toLowerCase();
    const isAchClusterMoved = Boolean(newCluster && job.cluster && normAchCluster(newCluster) !== normAchCluster(job.cluster));
    const isAchLokasiChanged = Boolean(newLokasi && newLokasi !== String(job.lokasi || '').trim().toUpperCase());
    if (newCluster && (newCluster !== job.cluster || isAchLokasiChanged)) {
      // Sinkronkan ke Data Master Unit & seluruh jadwal aktif unit ini. Job yang sedang di-Action dikecualikan dari pengosongan armada/personil.
      if (typeof propagateUnitLocationAndCluster === 'function' && job.noLambung) {
        propagateUnitLocationAndCluster(job.noLambung, newCluster, newLokasi || job.lokasi, true, isAchClusterMoved, job.id)
          .catch(err => console.warn('[submitAchAction propagate error]', err));
      } else if (typeof syncMasterUnitLocation === 'function' && job.noLambung) {
        syncMasterUnitLocation(job.noLambung, newCluster, newLokasi);
      }
      job.cluster = newCluster;
      job.lokasi = newLokasi || job.lokasi;
    }

    // Simpan seluruh data input eksekusi ke objek job
    job.ltUnit = isWashing ? '-' : ltValue;
    job.wtUnit = isWashing ? ltValue : '-';
    job.armada = ltValue;
    job.armadaUnit = ltValue;
    job.armada_unit = ltValue;
    if (isWashing) job.targetType = 'WT';
    job.opt = optVal;
    job.mp1 = mp1Val;
    job.mp2 = mp2Val;
    job.jamStart = jamStart;
    job.jamEnd = jamEnd;
    const rawDur = (typeof calculateDurationRaw === 'function') ? calculateDurationRaw(jamStart, jamEnd) : null;
    job.durasi = rawDur;
    job.durasiMins = rawDur;
    const actionDate = document.getElementById('ach-execution-date')?.value || getEffectiveTodayString();
    job.tanggalRealisasi = actionDate;
    job.tanggal_eksekusi = actionDate;
    if (!job.tanggal) job.tanggal = actionDate;
    job.actionTimestamp = Date.now();
    job.created_at = job.created_at || new Date().toISOString();
    job.keterangan = ket;

    // Evaluasi Foto Base64 & Background Processing
    const endpointUrl = APPS_SCRIPT_CONFIG.uploadEndpointUrl || safeStorage.getItem('SE_APPS_SCRIPT_URL') || '';
    const canUploadDrive = endpointUrl && endpointUrl.trim().startsWith('http');
    const hasBase64Photos = !isJobRequest && uploadedPhotos.some(p => p && typeof p === 'string' && p.startsWith('data:image/'));

    // ATURAN PENGGUNA: SISTEM PENGIRIMAN FOTO BERJALAN DI BELAKANG LAYAR (BACKGROUND QUEUE)
    // 1. Modal langsung tertutup seketika (< 1 detik) agar MP tidak tertahan 5-10 detik.
    // 2. Tombol ACTION pada baris unit bersangkutan berganti menjadi badge [ Mengunggah Foto... ].
    // 3. Foto dikirim ke Google Apps Script (Drive & Sheets).
    // 4. JIKA FOTO GAGAL: JANGAN SIMPAN ID APAPUN KE SUPABASE & JANGAN HAPUS DARI JADWAL AKTIF.
    //    Tombol di baris tabel berubah menjadi [ 🔄 COBA LAGI ] dan [ EDIT ].
    // 5. JIKA FOTO SUKSES: Ubah badge menjadi [ Menyimpan Server... ], simpan ke Supabase job_history
    //    dan hapus dari tabel aktif, lalu tampilkan centang hijau [ ✓ Selesai ], dan baris berpindah ke riwayat.
    if (hasBase64Photos && canUploadDrive) {
      // Amankan foto lokal di safeStorage agar tidak hilang jika terjadi kendala jaringan
      if (job.id && uploadedPhotos.length > 0) {
        try { safeStorage.setItem('SE_JOB_FOTOS_' + job.id, JSON.stringify(uploadedPhotos)); } catch (e) { }
        if (!state.jobPhotosMap) state.jobPhotosMap = {};
        state.jobPhotosMap[job.id] = [...uploadedPhotos];
      }

      // Kunci status lokal agar tidak ditimpa oleh event realtime Supabase selama upload berlangsung
      job.isLocked = true;
      job.is_locked = true;

      // Daftarkan ke Antrean Background Processing dengan snapshot data personil & armada yang terkunci (frozen)
      window._bgJobQueue = window._bgJobQueue || {};
      window._bgJobQueue[job.id] = {
        jobId: job.id,
        job: job,
        isJobRequest: isJobRequest,
        uploadedPhotos: [...uploadedPhotos],
        ket: ket,
        status: 'uploading',
        error: null,
        startedAt: Date.now(),
        executedDate: actionDate,
        executedShift: execShift,
        executedArmada: ltValue,
        executedOpt: optVal,
        executedMp1: mp1Val,
        executedMp2: mp2Val,
        executedJamStart: jamStart,
        executedJamEnd: jamEnd
      };

      // Tutup Modal Form ACH Seketika
      toggleModal('modal-ach-form', false);
      showToast(`Pekerjaan ${job.noLambung || ''} tersimpan! Foto sedang dikirim di latar belakang...`, 'info', 3500);

      // Segera perbarui tampilan tabel agar tombol ACTION langsung berganti jadi badge [ Mengunggah Foto... ]
      if (typeof triggerScheduleTableRefresh === 'function') triggerScheduleTableRefresh();

      // Jalankan proses latar belakang
      processBackgroundAchJob(job.id);
      return;
    }

    // JIKA TIDAK ADA FOTO BASE64 (Atau semua foto sudah berupa link URL Drive):
    job.status = isJobRequest ? reqStatusLower : 'ach';
    if (isJobRequest) job.status_final = reqFinalStatus;
    job.isPending = false;
    job.isLocked = true;
    job.is_locked = true;
    if (job.pendingFromShift) { job.pendingFromShift = null; }
    job.fotos = [...uploadedPhotos];
    if (job.id && uploadedPhotos.length > 0) {
      try { safeStorage.setItem('SE_JOB_FOTOS_' + job.id, JSON.stringify(uploadedPhotos)); } catch (e) { }
      if (!state.jobPhotosMap) state.jobPhotosMap = {};
      state.jobPhotosMap[job.id] = [...uploadedPhotos];
    }

    // Kunci snapshot data historis ke tabel job_history di Supabase
    if (typeof lockJobHistorySnapshot === 'function') {
      await lockJobHistorySnapshot(job, isJobRequest ? reqFinalStatus : 'ACHIEVED', ket);
    }

    toggleModal('modal-ach-form', false);
    showToast(isJobRequest ? `Job Request unit ${job.noLambung} selesai (DONE)!` : `Unit ${job.noLambung} selesai (ACH) & dipindahkan ke menu Riwayat!`, 'success');
    notifyDataChanged({ source: 'ach_action', jobId: job.id, orderId: isJobRequest ? job.id : null });
  } catch (submitErr) {
    console.error('[Submit Ach Action Error]', submitErr);
    showToast('Terjadi kendala saat menyimpan job: ' + (submitErr.message || 'Error'), 'error');
  } finally {
    window._isAchSubmitting = false;
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.innerHTML = origBtnHtml;
    }
  }
}

// ========================================================================
// ATOMIC BACKGROUND ACH JOB PROCESSOR (PENGIRIMAN FOTO & SINKRONISASI SUPABASE)
// ========================================================================
async function processBackgroundAchJob(jobId) {
  const qItem = window._bgJobQueue?.[jobId];
  if (!qItem) return;
  const { job, isJobRequest, uploadedPhotos, ket } = qItem;

  qItem.status = 'uploading';
  qItem.error = null;
  if (typeof triggerScheduleTableRefresh === 'function') triggerScheduleTableRefresh();

  try {
    // TAHAP 1: Unggah Seluruh Foto Base64 ke Google Drive & Spreadsheet via Apps Script
    // Hitung suffix jam waktu eksekusi aktual agar ID foto yang dikirim ke Google Apps Script / Drive
    // PERSIS SAMA 100% dengan ID yang akan disimpan ke Supabase job_history
    let timeSuffix = '';
    if (job.jamEnd && job.jamEnd !== '-' && job.jamEnd.includes(':')) {
      timeSuffix = '-' + job.jamEnd.replace(':', '').trim();
    } else {
      const now = new Date();
      timeSuffix = '-' + String(now.getHours()).padStart(2, '0') + String(now.getMinutes()).padStart(2, '0');
    }
    let cleanBaseId = String(job.id || job.noId || job.no_id || '').trim();
    if (cleanBaseId.startsWith('JOB-') || cleanBaseId.startsWith('TMP-') || !cleanBaseId.includes('-')) {
      const isWt = isJobWaterTruck(job);
      const planDate = job.tanggal_rencana || job.originalDate || job.planDate || job.tanggal;
      const planShift = (typeof getCompletedJobPlannedShift === 'function')
        ? getCompletedJobPlannedShift(job)
        : parseInt(job.originalShift || job.shift_rencana || job.shift || 1, 10);
      cleanBaseId = (typeof generateScheduleJobId === 'function')
        ? generateScheduleJobId(job, planDate, planShift, job.washingRound)
        : `${isWt ? 'WT-GRS-' : 'LT-GRS-'}${String(planDate || getEffectiveTodayString()).replace(/-/g, '')}-${planShift}-${String(job.noLambung || 'UNIT').trim().toUpperCase()}`;
    }
    let targetHistId = cleanBaseId;
    const alreadyHasSuffix = (typeof stripHistoryTimeSuffix === 'function')
      ? (stripHistoryTimeSuffix(targetHistId) !== targetHistId)
      : /-([01]\d|2[0-3])[0-5]\d$/.test(targetHistId);
    if (!alreadyHasSuffix) {
      targetHistId = targetHistId + timeSuffix;
    }
    job.targetHistId = targetHistId;
    job.noId = targetHistId;
    job.no_id = targetHistId;

    const photosToUpload = [...uploadedPhotos];
    const uploadPromises = photosToUpload.map(async (photoSrc, i) => {
      if (photoSrc && typeof photoSrc === 'string' && photoSrc.startsWith('data:image/')) {
        const driveUrl = await uploadBase64PhotoToDrive(photoSrc, job.noLambung, job.cat, i, targetHistId, {
          armada: qItem.executedArmada || job.armada || job.armadaUnit || job.armada_unit || job.ltUnit || job.wtUnit || '-',
          opt: qItem.executedOpt || job.opt || '-',
          mp1: qItem.executedMp1 || job.mp1 || '-',
          mp2: qItem.executedMp2 || job.mp2 || '-',
          shift: qItem.executedShift || job.shift || 1
        });
        if (driveUrl && typeof driveUrl === 'string' && driveUrl.startsWith('http')) {
          photosToUpload[i] = driveUrl;
        } else {
          throw new Error('Gagal mendapatkan tautan Drive untuk foto ' + (i + 1));
        }
      }
    });

    await Promise.all(uploadPromises);

    // Validasi ketat: Jangan lanjutkan jika masih ada foto Base64 (berarti ada foto yang gagal upload)
    const hasFailedPhotos = photosToUpload.some(p => p && typeof p === 'string' && p.startsWith('data:image/'));
    if (hasFailedPhotos) {
      throw new Error('Sebagian foto belum berhasil masuk ke Google Drive.');
    }

    // TAHAP 2: FOTO 100% SUKSES! Siapkan objek job dan simpan ke Supabase
    qItem.status = 'saving';
    if (typeof triggerScheduleTableRefresh === 'function') triggerScheduleTableRefresh();

    job.status = isJobRequest ? 'done' : 'ach';
    job.isPending = false;
    job.isLocked = true;
    job.is_locked = true;
    if (job.pendingFromShift) { job.pendingFromShift = null; }
    job.fotos = [...photosToUpload];

    // Terapkan snapshot personil & armada yang dieksekusi agar tidak terkontaminasi mutasi realtime
    if (qItem.executedDate) {
      job.tanggalRealisasi = qItem.executedDate;
      job.tanggal_eksekusi = qItem.executedDate;
    }
    if (qItem.executedShift) {
      job.executedShift = qItem.executedShift;
      job.shift_eksekusi = qItem.executedShift;
      if (isJobRequest) job.shift = qItem.executedShift;
    }
    if (qItem.executedArmada) {
      const isWt = (typeof isJobWaterTruck === 'function') ? isJobWaterTruck(job) : false;
      job.armada = qItem.executedArmada;
      job.armadaUnit = qItem.executedArmada;
      job.armada_unit = qItem.executedArmada;
      if (isWt) { job.wtUnit = qItem.executedArmada; job.ltUnit = '-'; }
      else { job.ltUnit = qItem.executedArmada; job.wtUnit = '-'; }
    }
    if (qItem.executedOpt) job.opt = qItem.executedOpt;
    if (qItem.executedMp1) job.mp1 = qItem.executedMp1;
    if (qItem.executedMp2) job.mp2 = qItem.executedMp2;
    if (qItem.executedJamStart) job.jamStart = qItem.executedJamStart;
    if (qItem.executedJamEnd) job.jamEnd = qItem.executedJamEnd;

    if (photosToUpload.length > 0) {
      try {
        safeStorage.setItem('SE_JOB_FOTOS_' + targetHistId, JSON.stringify(photosToUpload));
        safeStorage.setItem('SE_JOB_FOTOS_' + cleanBaseId, JSON.stringify(photosToUpload));
        if (job.id) safeStorage.setItem('SE_JOB_FOTOS_' + job.id, JSON.stringify(photosToUpload));
      } catch (e) { }
      if (!state.jobPhotosMap) state.jobPhotosMap = {};
      state.jobPhotosMap[targetHistId] = [...photosToUpload];
      state.jobPhotosMap[cleanBaseId] = [...photosToUpload];
      if (job.id) state.jobPhotosMap[job.id] = [...photosToUpload];
      if (job.serviceNotes && (job.serviceNotes.startsWith('PHOTOS:') || job.serviceNotes.startsWith('PHOTOS_ATTACHED'))) {
        job.serviceNotes = '';
      }
    }

    // Kunci snapshot data historis ke tabel job_history_lt / job_history_wt di Supabase & hapus dari tabel aktif
    if (typeof lockJobHistorySnapshot === 'function') {
      await lockJobHistorySnapshot(job, isJobRequest ? 'DONE' : 'ACHIEVED', ket);
    }

    // TAHAP 3: Berhasil Penuh! Tampilkan tanda centang hijau
    qItem.status = 'success';
    if (typeof triggerScheduleTableRefresh === 'function') triggerScheduleTableRefresh();
    showToast(`✓ Foto & data unit ${job.noLambung || ''} sukses tersimpan!`, 'success');

    // Beri jeda 1.8 detik agar MP melihat tanda centang hijau sebelum baris hilang masuk ke Riwayat
    setTimeout(() => {
      delete window._bgJobQueue[jobId];
      notifyDataChanged({ source: 'ach_action', jobId: job.id, orderId: isJobRequest ? job.id : null });
    }, 1800);

  } catch (err) {
    console.error('[Background ACH Job Error]', err);
    qItem.status = 'error';
    qItem.error = err.message || 'Gagal mengirim foto';
    if (typeof triggerScheduleTableRefresh === 'function') triggerScheduleTableRefresh();
    showToast(`⚠️ Unit ${job.noLambung || ''}: Foto gagal dikirim ke Drive (${err.message || 'Kendala jaringan'}). Data belum disimpan ke Supabase demi menjaga konsistensi. Silakan klik 'COBA LAGI' pada baris unit!`, 'error', 7000);
  }
}
window.processBackgroundAchJob = processBackgroundAchJob;

function retryBackgroundJob(jobId) {
  const qItem = window._bgJobQueue?.[jobId];
  if (!qItem) {
    openActionDecision(jobId);
    return;
  }
  showToast('Mencoba mengunggah ulang foto unit...', 'info');
  processBackgroundAchJob(jobId);
}
window.retryBackgroundJob = retryBackgroundJob;

