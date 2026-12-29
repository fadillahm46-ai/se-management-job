// ============================================================================
// MODUL MONITORING CEKLIST WASHING (KOMPARASI JOB WT VS CEKLIST EKSTERNAL)
// ============================================================================

function formatWashDateDDMMYYYY(dStr) {
  if (!dStr || dStr === '-') return '-';
  const str = String(dStr).trim();
  if (str.includes('/')) return str;
  const parts = str.split('-');
  if (parts.length === 3) {
    if (parts[0].length === 4) {
      return `${parts[2]}/${parts[1]}/${parts[0]}`;
    }
  }
  return (typeof formatDisplayDate === 'function') ? formatDisplayDate(str) : str;
}
window.formatWashDateDDMMYYYY = formatWashDateDDMMYYYY;
// ============================================================================

function determineShiftFromRawAndStartTime(rawShiftStr, startTimeStr) {
  const raw = String(rawShiftStr || '').trim().toUpperCase();

  let h = -1;
  let m = 0;
  if (startTimeStr) {
    const parts = String(startTimeStr).trim().split(':');
    if (parts.length >= 1) {
      h = parseInt(parts[0], 10);
      if (isNaN(h)) h = -1;
      if (parts.length >= 2) m = parseInt(parts[1], 10) || 0;
    }
  }

  // 1. Evaluasi eksplisit dari teks kolom SHIFT Excel web ceklist (DAY vs NIGHT)
  if (raw.includes('NIGHT') || raw.includes('NIGH') || raw.includes('MALAM') || raw === '2' || raw.includes('SHIFT 2') || raw.includes('S2')) {
    return 2;
  }
  if (raw.includes('DAY') || raw.includes('SIANG') || raw === '1' || raw.includes('SHIFT 1') || raw.includes('S1')) {
    // Koreksi cerdas jam operasional tambang: jika tertulis DAY tapi jam kerjanya adalah subuh (00:00 s/d 04:59) atau malam (>= 17:00),
    // di dunia tambang pekerjaan subuh/malam mutlak adalah Shift 2 (Night).
    if (h >= 0 && (h < 5 || h >= 17)) {
      return 2;
    }
    return 1;
  }

  // 2. Fallback cerdas jam operasional tambang jika kolom shift kosong/ambigu:
  // - Shift 1 (Day: 05:00 s/d 16:59): h >= 5 && h < 17
  // - Shift 2 (Night: 17:00 s/d 04:59): h >= 17 || h < 5 (termasuk jam subuh 00:00 s/d 04:59)
  if (h >= 0) {
    if (h >= 5 && h < 17) return 1;
    return 2;
  }

  return 1;
}
window.determineShiftFromRawAndStartTime = determineShiftFromRawAndStartTime;

function determineWashingRoundFromStartTime(startTimeStr, shift = null) {
  if (!startTimeStr) return 1;

  let h = 0;
  let m = 0;
  const parts = String(startTimeStr).trim().split(':');
  if (parts.length >= 1) {
    h = parseInt(parts[0], 10);
    if (isNaN(h)) h = 0;
    if (parts.length >= 2) m = parseInt(parts[1], 10) || 0;
  }
  const totalMinutes = h * 60 + m;

  // Jika shift belum ditentukan, tentukan otomatis dari jam
  let s = parseInt(shift, 10);
  if (isNaN(s) || (s !== 1 && s !== 2)) {
    s = (totalMinutes >= 300 && totalMinutes < 1020) ? 1 : 2;
  }

  if (s === 1) {
    // Shift 1 (Day: 05:00 s/d 16:59):
    // - Washing 1 (W1): Jam mulai di bawah jam 11:00 (< 11:00 atau < 660 menit)
    // - Washing 2 (W2): Jam mulai di atas jam 11:00 sampai akhir Shift 1 (>= 11:00 s/d < 17:00 atau >= 660 menit)
    if (totalMinutes >= 660) {
      return 2;
    }
    return 1;
  } else {
    // Shift 2 (Night: 17:00 s/d 04:59):
    // - Washing 1 (W1): Jam mulai di bawah jam 23:00 (>= 17:00 s/d < 23:00 atau 1020 s/d < 1380 menit)
    // - Washing 2 (W2): Jam mulai di atas jam 23:00 sampai akhir Shift 2 jam 04:59 (>= 23:00 s/d 23:59 atau subuh 00:00 s/d 04:59)
    if (totalMinutes >= 1380 || totalMinutes < 300) {
      return 2;
    }
    return 1;
  }
}
window.determineWashingRoundFromStartTime = determineWashingRoundFromStartTime;


function classifyWashChecklistRemark(remarkStr) {
  const rem = String(remarkStr || '').trim().toLowerCase();
  if (!rem) return 'daily';
  if (rem.includes('service') || rem.includes('servis') || rem === 'srv' || rem.includes('maint')) {
    return 'service';
  }
  if (rem.includes('req')) {
    return 'request';
  }
  return 'daily';
}
window.classifyWashChecklistRemark = classifyWashChecklistRemark;

function isWashChecklistRequestType(remarkStr) {
  const cat = classifyWashChecklistRemark(remarkStr);
  return cat === 'request' || cat === 'service';
}
window.isWashChecklistRequestType = isWashChecklistRequestType;

function normalizeWashTimeHHMM(rawTime) {
  if (rawTime === undefined || rawTime === null || rawTime === '') return '';
  const s = String(rawTime).trim();
  const m = s.match(/(\d{1,2}):(\d{2})/);
  if (m) return `${String(m[1]).padStart(2, '0')}:${m[2]}`;
  return s.substring(0, 5);
}
window.normalizeWashTimeHHMM = normalizeWashTimeHHMM;

function buildWashChecklistRowKey(r) {
  const d = String(r?.date || '').trim().split('T')[0];
  const cn = normalizeUnitCodeForMatching(r?.cn || '');
  const st = normalizeWashTimeHHMM(r?.start_time || '');
  const sh = determineShiftFromRawAndStartTime(r?.shift, st);
  const wt = String(r?.wt || '').trim().toUpperCase().replace(/\s+/g, '');
  if (st) {
    return `${d}|${cn}|${sh}|${st}|${wt}`;
  }
  const remCat = classifyWashChecklistRemark(r?.remark);
  return `${d}|${cn}|${sh}||${wt}|${remCat}`;
}
window.buildWashChecklistRowKey = buildWashChecklistRowKey;

function normalizeUnitCodeForMatching(unitStr) {
  if (!unitStr) return '';
  return String(unitStr).trim().toUpperCase().replace(/[\s\-_]/g, '');
}

function checkUnitsMatch(unitA, unitB) {
  const a = normalizeUnitCodeForMatching(unitA);
  const b = normalizeUnitCodeForMatching(unitB);
  if (!a || !b) return false;
  if (a === b) return true;
  // Contoh: EX8501 vs E8501
  const cleanA = a.replace(/^EX/, 'E');
  const cleanB = b.replace(/^EX/, 'E');
  if (cleanA === cleanB) return true;
  // Jika panjang cukup spesifik, cek substring
  if (a.length >= 5 && b.length >= 5) {
    if (a.includes(b) || b.includes(a)) return true;
  }
  return false;
}

function initWashChecklistModule() {
  if (!Array.isArray(state.washingChecklists)) {
    try {
      const cached = JSON.parse(safeStorage.getItem('SE_WASHING_CHECKLISTS') || '[]');
      state.washingChecklists = Array.isArray(cached) ? cached : [];
      if (window.globalDataCache) {
        window.globalDataCache.washingChecklists = state.washingChecklists;
      }
    } catch (e) {
      state.washingChecklists = [];
    }
  }

  if (!state.washChecklistSort) {
    state.washChecklistSort = { column: 'realisasi', direction: 'desc' };
  }

  const today = (typeof getEffectiveTodayString === 'function') ? getEffectiveTodayString() : new Date().toISOString().split('T')[0];
  if (!state.washChecklistFilterStartDate) state.washChecklistFilterStartDate = today;
  if (!state.washChecklistFilterEndDate) state.washChecklistFilterEndDate = today;

  const startInp = document.getElementById('wash-check-filter-start-date');
  const endInp = document.getElementById('wash-check-filter-end-date');
  if (startInp && !startInp.value) startInp.value = state.washChecklistFilterStartDate;
  if (endInp && !endInp.value) endInp.value = state.washChecklistFilterEndDate;
}

function switchWashChecklistSubtab(subtabKey) {
  triggerHaptic(8);
  const isAdmin = isAdminOrPlanner();
  if (subtabKey === 'upload' && !isAdmin) {
    showToast('Menu ceklist hanya dapat diakses oleh Admin.', 'warning');
    subtabKey = 'monitor';
  }

  state.washChecklistSubtab = subtabKey;

  const btnMonitor = document.getElementById('wash-check-subtab-monitor-btn');
  const btnUpload = document.getElementById('wash-check-subtab-upload-btn');
  const paneMonitor = document.getElementById('wash-check-pane-monitor');
  const paneUpload = document.getElementById('wash-check-pane-upload');

  if (subtabKey === 'monitor') {
    if (btnMonitor) {
      btnMonitor.className = 'px-3.5 py-1.5 rounded-lg text-xs font-bold transition flex items-center space-x-1.5 bg-white text-emerald-800 shadow-2xs cursor-pointer';
    }
    if (btnUpload) {
      btnUpload.className = 'px-3.5 py-1.5 rounded-lg text-xs font-bold transition flex items-center space-x-1.5 text-slate-600 hover:text-slate-900 cursor-pointer';
    }
    if (paneMonitor) paneMonitor.classList.remove('hidden');
    if (paneUpload) paneUpload.classList.add('hidden');
    renderWashChecklistMonitorTable();
  } else {
    if (btnMonitor) {
      btnMonitor.className = 'px-3.5 py-1.5 rounded-lg text-xs font-bold transition flex items-center space-x-1.5 text-slate-600 hover:text-slate-900 cursor-pointer';
    }
    if (btnUpload) {
      btnUpload.className = 'px-3.5 py-1.5 rounded-lg text-xs font-bold transition flex items-center space-x-1.5 bg-white text-emerald-800 shadow-2xs cursor-pointer';
    }
    if (paneMonitor) paneMonitor.classList.add('hidden');
    if (paneUpload) paneUpload.classList.remove('hidden');
    switchWashChecklistNestedTab(state.washChecklistNestedTab || 'upload');
  }
}

function switchWashChecklistNestedTab(nestedKey) {
  triggerHaptic(8);
  state.washChecklistNestedTab = nestedKey;

  const btnUpload = document.getElementById('wash-nested-subtab-upload-btn');
  const btnData = document.getElementById('wash-nested-subtab-data-btn');
  const paneUpload = document.getElementById('wash-check-nested-pane-upload');
  const paneData = document.getElementById('wash-check-nested-pane-data');

  if (nestedKey === 'upload') {
    if (btnUpload) {
      btnUpload.className = 'px-3.5 py-1.5 rounded-lg text-xs font-bold transition flex items-center space-x-1.5 bg-white text-emerald-800 shadow-2xs cursor-pointer';
    }
    if (btnData) {
      btnData.className = 'px-3.5 py-1.5 rounded-lg text-xs font-bold transition flex items-center space-x-1.5 text-slate-600 hover:text-slate-900 cursor-pointer';
    }
    if (paneUpload) paneUpload.classList.remove('hidden');
    if (paneData) paneData.classList.add('hidden');
    renderWashChecklistPreviewTable();
  } else {
    if (btnUpload) {
      btnUpload.className = 'px-3.5 py-1.5 rounded-lg text-xs font-bold transition flex items-center space-x-1.5 text-slate-600 hover:text-slate-900 cursor-pointer';
    }
    if (btnData) {
      btnData.className = 'px-3.5 py-1.5 rounded-lg text-xs font-bold transition flex items-center space-x-1.5 bg-white text-emerald-800 shadow-2xs cursor-pointer';
    }
    if (paneUpload) paneUpload.classList.add('hidden');
    if (paneData) paneData.classList.remove('hidden');
    initWashChecklistDataFilters();
    renderWashChecklistDataTable();
    loadWashingChecklistsFromSupabase().then(() => {
      renderWashChecklistDataTable();
    });
  }
}

function setWashChecklistFilterToday() {
  triggerHaptic(8);
  const today = (typeof getEffectiveTodayString === 'function') ? getEffectiveTodayString() : new Date().toISOString().split('T')[0];
  state.washChecklistFilterStartDate = today;
  state.washChecklistFilterEndDate = today;
  const startInp = document.getElementById('wash-check-filter-start-date');
  const endInp = document.getElementById('wash-check-filter-end-date');
  if (startInp) startInp.value = today;
  if (endInp) endInp.value = today;
  state.washChecklistPage = 1;
  Promise.all([
    (typeof loadJobHistoryFromSupabase === 'function')
      ? loadJobHistoryFromSupabase(false, today, today, { scope: 'wt' })
      : Promise.resolve(),
    loadWashingChecklistsFromSupabase(false, today, today)
  ]).then(() => {
    renderWashChecklistMonitorTable();
  });
}

function handleWashChecklistFilterChange() {
  const startInp = document.getElementById('wash-check-filter-start-date');
  const endInp = document.getElementById('wash-check-filter-end-date');
  const shiftSelect = document.getElementById('wash-check-filter-shift');
  const clusterSelect = document.getElementById('wash-check-filter-cluster');
  const statusSelect = document.getElementById('wash-check-filter-status');

  if (startInp) state.washChecklistFilterStartDate = startInp.value;
  if (endInp) state.washChecklistFilterEndDate = endInp.value;
  if (shiftSelect) state.washChecklistFilterShift = shiftSelect.value;
  if (clusterSelect) state.washChecklistFilterCluster = clusterSelect.value;
  if (statusSelect) state.washChecklistFilterStatus = statusSelect.value;

  const today = (typeof getEffectiveTodayString === 'function') ? getEffectiveTodayString() : new Date().toISOString().split('T')[0];
  let effStart = String(state.washChecklistFilterStartDate || today).trim();
  let effEnd = String(state.washChecklistFilterEndDate || effStart).trim();
  if (effStart && effEnd && effStart > effEnd) {
    const tmp = effStart; effStart = effEnd; effEnd = tmp;
    state.washChecklistFilterStartDate = effStart;
    state.washChecklistFilterEndDate = effEnd;
    if (startInp) startInp.value = effStart;
    if (endInp) endInp.value = effEnd;
  }

  state.washChecklistPage = 1;

  // On-demand fetch rentang tanggal jauh untuk BOTH job_history_wt (scope: 'wt' hemat log) & washing_checklists
  const needWtHist = typeof window.isHistoryRangeCovered === 'function'
    ? !window.isHistoryRangeCovered(effStart, effEnd, 'wt')
    : !window._hasLoadedJobHistoryWt;
  const needWashChk = !_isWashChecklistRangeCovered(effStart, effEnd);

  if (needWtHist || needWashChk) {
    renderWashChecklistSkeleton();
  }

  Promise.all([
    (typeof loadJobHistoryFromSupabase === 'function')
      ? loadJobHistoryFromSupabase(false, effStart, effEnd, { scope: 'wt' })
      : Promise.resolve(),
    loadWashingChecklistsFromSupabase(false, effStart, effEnd)
  ]).then(() => {
    renderWashChecklistMonitorTable();
  }).catch(err => {
    console.warn('[WashChecklist Filter Fetch Warn]', err);
    renderWashChecklistMonitorTable();
  });
}

function handleWashChecklistSearchInput() {
  const inp = document.getElementById('wash-check-search-input');
  const clearBtn = document.getElementById('wash-check-search-clear-btn');
  const val = (inp?.value || '').trim();
  state.washChecklistSearchTerm = val;
  if (clearBtn) {
    if (val) clearBtn.classList.remove('hidden');
    else clearBtn.classList.add('hidden');
  }
  state.washChecklistPage = 1;
  renderWashChecklistMonitorTable();
}

function clearWashChecklistSearch() {
  const inp = document.getElementById('wash-check-search-input');
  const clearBtn = document.getElementById('wash-check-search-clear-btn');
  if (inp) inp.value = '';
  if (clearBtn) clearBtn.classList.add('hidden');
  state.washChecklistSearchTerm = '';
  state.washChecklistPage = 1;
  renderWashChecklistMonitorTable();
}

function refreshWashChecklistData() {
  triggerHaptic(10);
  renderWashChecklistSkeleton();

  const today = (typeof getEffectiveTodayString === 'function') ? getEffectiveTodayString() : new Date().toISOString().split('T')[0];
  const effStart = String(state.washChecklistFilterStartDate || today).trim();
  const effEnd = String(state.washChecklistFilterEndDate || effStart).trim();

  Promise.all([
    (typeof loadJobHistoryFromSupabase === 'function')
      ? loadJobHistoryFromSupabase(true, effStart, effEnd, { scope: 'wt' })
      : Promise.resolve(),
    loadWashingChecklistsFromSupabase(true, effStart, effEnd)
  ]).then(() => {
    showToast('Data Monitoring Ceklist berhasil dimuat ulang!', 'success');
    renderWashChecklistMonitorTable();
  }).catch(err => {
    console.error('[Refresh Wash Checklist Error]', err);
    showToast('Gagal memuat data: ' + err.message, 'error');
    renderWashChecklistMonitorTable();
  });
}

// ============================================================================
// SORTING SYSTEM UNTUK MONITORING CEKLIST (10 KOLOM DESKTOP & 6 KOLOM MOBILE)
// ============================================================================

function sortWashChecklistBy(col) {
  triggerHaptic(6);
  if (!state.washChecklistSort) {
    state.washChecklistSort = { column: col, direction: 'asc' };
  } else if (state.washChecklistSort.column === col) {
    state.washChecklistSort.direction = (state.washChecklistSort.direction === 'asc') ? 'desc' : 'asc';
  } else {
    state.washChecklistSort.column = col;
    state.washChecklistSort.direction = (['realisasi', 'noId', 'hm'].includes(col)) ? 'desc' : 'asc';
  }
  updateWashChecklistSortIcons();
  renderWashChecklistMonitorTable();
}

function updateWashChecklistSortIcons() {
  const cur = state.washChecklistSort || { column: 'realisasi', direction: 'desc' };
  const cols = ['noId', 'type', 'shift', 'unit', 'cluster', 'armada', 'personil', 'hm', 'realisasi', 'ceklist'];

  cols.forEach(c => {
    const iconEl = document.getElementById('wash-sort-icon-' + c);
    if (iconEl) {
      if (cur.column === c) {
        iconEl.innerHTML = (cur.direction === 'asc')
          ? '<svg class="inline-block w-2.5 h-2.5 text-emerald-600 shrink-0" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M5 15l7-7 7 7"/></svg>'
          : '<svg class="inline-block w-2.5 h-2.5 text-rose-600 shrink-0" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7"/></svg>';
      } else {
        iconEl.innerHTML = '<span class="text-slate-300 group-hover:text-slate-500 font-mono text-[9px] leading-none transition shrink-0">&#8597;</span>';
      }
    }

    const mobIconEl = document.getElementById('wash-sort-mob-icon-' + c);
    if (mobIconEl) {
      if (cur.column === c) {
        mobIconEl.innerHTML = (cur.direction === 'asc')
          ? '<svg class="inline-block w-2 h-2 text-emerald-600 shrink-0" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M5 15l7-7 7 7"/></svg>'
          : '<svg class="inline-block w-2 h-2 text-rose-600 shrink-0" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7"/></svg>';
      } else {
        mobIconEl.innerHTML = '<span class="text-slate-300 group-hover:text-slate-500 font-mono text-[8px] leading-none transition shrink-0">&#8597;</span>';
      }
    }
  });
}

function renderWashChecklistSkeleton() {
  const tbDesktop = document.getElementById('wash-checklist-monitor-desktop-tbody');
  const tbMobile = document.getElementById('wash-checklist-monitor-mobile-tbody');

  const skelDesktop = `
<tr class="animate-pulse">
  <td class="py-2.5 px-3.5"><div class="h-3 bg-slate-200 rounded w-24"></div></td>
  <td class="py-2.5 px-2"><div class="h-4 bg-slate-200 rounded w-16"></div></td>
  <td class="py-2.5 px-2"><div class="h-3 bg-slate-200 rounded w-10"></div></td>
  <td class="py-2.5 px-2"><div class="h-4 bg-slate-200 rounded w-14"></div></td>
  <td class="py-2.5 px-2.5"><div class="h-3 bg-slate-200 rounded w-20 mb-1"></div><div class="h-2.5 bg-slate-100 rounded w-16"></div></td>
  <td class="py-2.5 px-2"><div class="h-3 bg-slate-200 rounded w-12"></div></td>
  <td class="py-2.5 px-2.5"><div class="h-3 bg-slate-200 rounded w-16 mb-1"></div><div class="h-2.5 bg-slate-100 rounded w-12"></div></td>
  <td class="py-2.5 px-2"><div class="h-3 bg-slate-200 rounded w-14"></div></td>
  <td class="py-2.5 px-2"><div class="h-3 bg-slate-200 rounded w-16 mb-1"></div><div class="h-2.5 bg-slate-100 rounded w-12"></div></td>
  <td class="py-2.5 px-2 text-center"><div class="h-4 bg-slate-200 rounded-full w-12 mx-auto"></div></td>
</tr>
  `.repeat(4);

  const skelMobile = `
<tr class="animate-pulse">
  <td class="py-2.5 px-2"><div class="h-3.5 bg-slate-200 rounded w-8"></div></td>
  <td class="py-2.5 px-2"><div class="h-3.5 bg-slate-200 rounded w-12"></div></td>
  <td class="py-2.5 px-2"><div class="h-3 bg-slate-200 rounded w-14 mb-1"></div><div class="h-2 bg-slate-100 rounded w-10"></div></td>
  <td class="py-2.5 px-1.5"><div class="h-3 bg-slate-200 rounded w-10"></div></td>
  <td class="py-2.5 px-1.5"><div class="h-3 bg-slate-200 rounded w-12 mb-1"></div><div class="h-2 bg-slate-100 rounded w-10"></div></td>
  <td class="py-2.5 px-1.5 text-center"><div class="h-3.5 bg-slate-200 rounded-full w-10 mx-auto"></div></td>
</tr>
  `.repeat(4);

  if (tbDesktop) tbDesktop.innerHTML = skelDesktop;
  if (tbMobile) tbMobile.innerHTML = skelMobile;
}

// ============================================================================
// SUPABASE SYNC UNTUK WASHING CHECKLISTS
// ============================================================================

let _washChecklistLoading = false;
let _washChecklistInFlight = null;
let _washChecklistInFlightKey = '';
let _lastWashChecklistFetchTs = 0;
function _markWashChecklistIntervalLoaded(startStr, endStr) {
  window._loadedWashChecklistIntervals = Array.isArray(window._loadedWashChecklistIntervals)
    ? window._loadedWashChecklistIntervals
    : [];
  const s = startStr || '0000-01-01';
  const e = endStr || '9999-12-31';
  if (!startStr && !endStr) {
    window._loadedWashChecklistAll = true;
    window._loadedWashChecklistIntervals = [['0000-01-01', '9999-12-31']];
    return;
  }
  const merged = [...window._loadedWashChecklistIntervals, [s <= e ? s : e, s <= e ? e : s]]
    .sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]));
  const out = [];
  for (const iv of merged) {
    if (!out.length) {
      out.push([...iv]);
    } else {
      const prev = out[out.length - 1];
      const nextDayD = new Date(prev[1] + 'T00:00:00');
      const curD = new Date(iv[0] + 'T00:00:00');
      const isAdjacent = prev[1] !== '9999-12-31' && !isNaN(nextDayD) && !isNaN(curD) && ((curD - nextDayD) <= 86400000);
      if (iv[0] <= prev[1] || isAdjacent) {
        if (iv[1] > prev[1]) prev[1] = iv[1];
      } else {
        out.push([...iv]);
      }
    }
  }
  window._loadedWashChecklistIntervals = out;
}
function _isWashChecklistRangeCovered(startStr, endStr) {
  if (window._loadedWashChecklistAll) return true;
  if (!startStr && !endStr) return Boolean(window._loadedWashChecklistAll);
  const intervals = window._loadedWashChecklistIntervals;
  if (!Array.isArray(intervals) || intervals.length === 0) return false;
  const s = startStr || '0000-01-01';
  const e = endStr || '9999-12-31';
  const qs = s <= e ? s : e;
  const qe = s <= e ? e : s;
  return intervals.some(iv => iv[0] <= qs && iv[1] >= qe);
}
window._isWashChecklistRangeCovered = _isWashChecklistRangeCovered;

async function loadWashingChecklistsFromSupabase(force = false, customStart = null, customEnd = null) {
  if (!state.supabaseClient) return false;

  const isDataTab = (state.washChecklistSubtab === 'upload' && state.washChecklistNestedTab === 'data');
  const activeStart = isDataTab ? state.washChecklistDataFilterStartDate : state.washChecklistFilterStartDate;
  const activeEnd = isDataTab ? state.washChecklistDataFilterEndDate : state.washChecklistFilterEndDate;

  const today = (typeof getEffectiveTodayString === 'function') ? getEffectiveTodayString() : new Date().toISOString().split('T')[0];
  let startDate = (customStart !== null) ? customStart : (activeStart !== undefined ? activeStart : today);
  let endDate = (customEnd !== null) ? customEnd : (activeEnd !== undefined ? activeEnd : startDate);

  const effStart = String(startDate || '').trim();
  const effEnd = String(endDate || '').trim();
  const reqKey = `${effStart}|${effEnd}|${force ? '1' : '0'}`;

  // Jika request dengan rentang sama sedang berjalan, tunggu hasil yang sama;
  // jika rentang baru berbeda (mis. user ganti ke 1 Nov - 3 Des), tunggu sebentar lalu lanjut tarik rentang baru (JANGAN di-drop!)
  if (_washChecklistInFlight) {
    if (_washChecklistInFlightKey === reqKey) return _washChecklistInFlight;
    try { await _washChecklistInFlight; } catch (eWait) { }
  }

  const now = Date.now();
  const isWashRtHealthy = (typeof window.isWashChecklistRealtimeSubscribed === 'function')
    ? window.isWashChecklistRealtimeSubscribed()
    : false;
  // Role yang subscribe realtime washing_checklists (Admin/BaseControl/Track/Planner): 0 GET selama WS sehat.
  // Role lapangan (Washingman) yang tidak subscribe WAL washing_checklists demi hemat kuota: TTL cache 5 menit.
  const washCacheTtlMs = isWashRtHealthy ? Infinity : 300000;

  if (!force && Array.isArray(state.washingChecklists) && _isWashChecklistRangeCovered(effStart, effEnd)) {
    if (isWashRtHealthy || (now - _lastWashChecklistFetchTs < washCacheTtlMs)) {
      return true;
    }
  }
  if (force && !effStart && !effEnd) {
    window._loadedWashChecklistAll = false;
    window._loadedWashChecklistIntervals = [];
  }

  _washChecklistLoading = true;
  _washChecklistInFlightKey = reqKey;
  const task = (async () => {
  try {
    const CHUNK_SIZE = 1000;
    let fromOffset = 0;
    let hasMore = true;
    let fetchedRows = [];
    let iteration = 0;
    let hadFetchError = false;

    while (hasMore && iteration < 20) {
      iteration++;
      let query = state.supabaseClient
        .from('washing_checklists')
        .select(SUPABASE_WASH_CHECKLIST_COLS)
        .order('date', { ascending: false })
        .order('id', { ascending: false })
        .range(fromOffset, fromOffset + CHUNK_SIZE - 1);

      if (effStart) query = query.gte('date', effStart);
      if (effEnd) query = query.lte('date', effEnd);

      const { data, error } = await query;
      if (error) {
        console.error('[Supabase washing_checklists Error]', error);
        hadFetchError = true;
        break;
      }
      if (Array.isArray(data) && data.length > 0) {
        fetchedRows.push(...data);
        if (data.length < CHUNK_SIZE) {
          hasMore = false;
        } else {
          fromOffset += CHUNK_SIZE;
        }
      } else {
        hasMore = false;
      }
    }

    if (!hadFetchError) {
      _lastWashChecklistFetchTs = Date.now();
      _markWashChecklistIntervalLoaded(effStart, effEnd);
    }

    if (fetchedRows.length > 0 || force) {
      // Auto-koreksi baris yang shift-nya keliru (misal tertulis shift 1 padahal jam subuh 00:00 - 04:59 atau jam malam >= 17:00)
      fetchedRows = fetchedRows.map(r => {
        const correctShift = determineShiftFromRawAndStartTime(r.shift, r.start_time);
        return {
          ...r,
          shift: correctShift
        };
      });

      const existingMap = new Map();
      (state.washingChecklists || []).forEach(r => {
        if (!r.id) return;
        const idStr = String(r.id);
        if (idStr.startsWith('temp_')) return;
        if (force) {
          const rDate = String(r.date || '').split('T')[0];
          const inStart = !effStart || (rDate && rDate >= effStart);
          const inEnd = !effEnd || (rDate && rDate <= effEnd);
          if (inStart && inEnd) return;
        }
        existingMap.set(idStr, r);
      });
      fetchedRows.forEach(r => {
        if (r.id) existingMap.set(String(r.id), r);
      });

      state.washingChecklists = Array.from(existingMap.values());
      if (window.globalDataCache) {
        window.globalDataCache.washingChecklists = state.washingChecklists;
      }

      // Proteksi LocalStorage: Simpan 300 baris terbaru
      try {
        const sorted = [...state.washingChecklists].sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
        safeStorage.setItem('SE_WASHING_CHECKLISTS', JSON.stringify(sorted.slice(0, 300)));
      } catch (e) {
        console.warn('[LocalStorage Quota] Gagal menyimpan washingChecklists:', e);
      }
    }
    return !hadFetchError;
  } catch (err) {
    console.error('[loadWashingChecklistsFromSupabase Error]', err);
    return false;
  } finally {
    _washChecklistLoading = false;
    if (_washChecklistInFlightKey === reqKey) {
      _washChecklistInFlight = null;
      _washChecklistInFlightKey = '';
    }
  }
  })();
  _washChecklistInFlight = task;
  return task;
}

let _washChecklistRtRenderTimer = null;

function handleRealtimeWashingChecklistChange(payload) {
  if (!payload) return;
  const { eventType, new: newRow, old: oldRow } = payload;

  if (!Array.isArray(state.washingChecklists)) state.washingChecklists = [];

  if (eventType === 'INSERT' && newRow) {
    const normalizedRow = { ...newRow, shift: determineShiftFromRawAndStartTime(newRow.shift, newRow.start_time) };
    const idx = state.washingChecklists.findIndex(r => String(r.id) === String(normalizedRow.id));
    if (idx === -1) {
      state.washingChecklists.unshift(normalizedRow);
    } else {
      state.washingChecklists[idx] = normalizedRow;
    }
  } else if (eventType === 'UPDATE' && newRow) {
    const normalizedRow = { ...newRow, shift: determineShiftFromRawAndStartTime(newRow.shift, newRow.start_time) };
    const idx = state.washingChecklists.findIndex(r => String(r.id) === String(normalizedRow.id));
    if (idx !== -1) {
      state.washingChecklists[idx] = normalizedRow;
    } else {
      state.washingChecklists.unshift(normalizedRow);
    }
  } else if (eventType === 'DELETE' && oldRow) {
    state.washingChecklists = state.washingChecklists.filter(r => String(r.id) !== String(oldRow.id));
  }

  if (window.globalDataCache) {
    window.globalDataCache.washingChecklists = state.washingChecklists;
  }
  if (typeof markTabsDirty === 'function') markTabsDirty('wash-checklist-monitor');

  // Debounce 250ms agar burst event saat upload/hapus massal tidak memicu render DOM ratusan kali
  if (state.activeTab === 'wash-checklist-monitor') {
    if (_washChecklistRtRenderTimer) clearTimeout(_washChecklistRtRenderTimer);
    _washChecklistRtRenderTimer = setTimeout(() => {
      _washChecklistRtRenderTimer = null;
      if (state.activeTab !== 'wash-checklist-monitor') return;
      renderWashChecklistMonitorTable();
      if (state.washChecklistSubtab === 'upload' && state.washChecklistNestedTab === 'data') {
        renderWashChecklistDataTable();
      }
    }, 250);
  }
}

// ============================================================================
// EXCEL PARSER & PREVIEW
// ============================================================================

function handleWashChecklistExcelUpload(event) {
  const file = event.target.files?.[0];
  if (!file) return;

  if (typeof XLSX === 'undefined') {
    showToast('Library SheetJS (XLSX) belum siap. Silakan muat ulang halaman.', 'error');
    return;
  }

  const reader = new FileReader();
  reader.onload = function (e) {
    try {
      const data = e.target.result;
      const workbook = XLSX.read(data, { type: 'binary' });
      const sheetName = workbook.SheetNames[0];
      const sheet = workbook.Sheets[sheetName];
      const rawRows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });

      if (!rawRows || rawRows.length < 2) {
        showToast('File Excel kosong atau format tidak sesuai!', 'warning');
        return;
      }

      // CARI BARIS HEADER: NO | DATE | CN | HM | SHIFT | WT | REMARK | START | END
      let headerRowIdx = -1;
      let colNo = -1, colDate = -1, colCn = -1, colHm = -1, colShift = -1, colWt = -1, colRemark = -1, colStart = -1, colEnd = -1;

      for (let r = 0; r < Math.min(rawRows.length, 15); r++) {
        const row = (rawRows[r] || []).map(c => String(c || '').trim().toUpperCase());
        const hasCn = row.some(c => c === 'CN' || c.includes('LAMBUNG') || c === 'UNIT' || c.includes('NO UNIT'));
        const hasDateOrShift = row.some(c => c.includes('DATE') || c.includes('TANGGAL') || c.includes('TGL') || c.includes('SHIFT'));
        if (hasCn && hasDateOrShift) {
          headerRowIdx = r;
          colNo = row.findIndex(c => c === 'NO' || c === 'NO.');
          colDate = row.findIndex(c => c.includes('DATE') || c.includes('TANGGAL') || c.includes('TGL'));
          colCn = row.findIndex(c => c === 'CN' || c.includes('LAMBUNG') || c === 'UNIT' || c.includes('NO UNIT'));
          colHm = row.findIndex(c => c === 'HM' || c.includes('HOUR'));
          colShift = row.findIndex(c => c.includes('SHIFT'));
          colWt = row.findIndex(c => c === 'WT' || c.includes('WATER') || c.includes('ARMADA'));
          colRemark = row.findIndex(c => c.includes('REMARK') || c.includes('STATUS') || c.includes('KET'));
          colStart = row.findIndex(c => c.includes('START') || c.includes('MULAI') || c.includes('JAM'));
          colEnd = row.findIndex(c => c.includes('END') || c.includes('SELESAI'));
          break;
        }
      }

      if (headerRowIdx === -1 || colCn === -1) {
        showToast('Format kolom tidak sesuai! Pastikan terdapat kolom CN, DATE, SHIFT, START.', 'warning');
        return;
      }

      const parsedData = [];
      for (let r = headerRowIdx + 1; r < rawRows.length; r++) {
        const row = rawRows[r] || [];
        const rawCn = String(row[colCn] || '').trim().toUpperCase();
        if (!rawCn) continue;

        let parsedDate = '';
        const rawDate = row[colDate];
        if (rawDate instanceof Date && !isNaN(rawDate.getTime())) {
          const yyyy = rawDate.getFullYear();
          const mm = String(rawDate.getMonth() + 1).padStart(2, '0');
          const dd = String(rawDate.getDate()).padStart(2, '0');
          parsedDate = `${yyyy}-${mm}-${dd}`;
        } else if (typeof rawDate === 'number' && rawDate > 30000) {
          const jsDate = new Date(Math.round((rawDate - 25569) * 86400 * 1000));
          parsedDate = jsDate.toISOString().split('T')[0];
        } else if (rawDate) {
          const strDate = String(rawDate).trim();
          const isoMatch = strDate.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
          const dmyMatch = strDate.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
          if (isoMatch) {
            const y = isoMatch[1];
            const m = String(isoMatch[2]).padStart(2, '0');
            const d = String(isoMatch[3]).padStart(2, '0');
            parsedDate = `${y}-${m}-${d}`;
          } else if (dmyMatch) {
            const d = String(dmyMatch[1]).padStart(2, '0');
            const m = String(dmyMatch[2]).padStart(2, '0');
            const y = dmyMatch[3];
            parsedDate = `${y}-${m}-${d}`;
          } else {
            parsedDate = strDate;
          }
        }
        if (!parsedDate) {
          parsedDate = (typeof getEffectiveTodayString === 'function') ? getEffectiveTodayString() : new Date().toISOString().split('T')[0];
        }

        // Parse waktu start & end DAHULU agar jam mulai tersedia untuk penentuan Shift & Washing Round
        const parseExcelTimeCell = (rawVal) => {
          if (rawVal === undefined || rawVal === null || rawVal === '') return '';
          if (typeof rawVal === 'number' && rawVal >= 0) {
            const frac = rawVal >= 1 ? (rawVal % 1) : rawVal;
            const totalMinutes = Math.round(frac * 24 * 60) % (24 * 60);
            const h = String(Math.floor(totalMinutes / 60)).padStart(2, '0');
            const m = String(totalMinutes % 60).padStart(2, '0');
            return `${h}:${m}`;
          }
          const s = String(rawVal).trim();
          const hmMatch = s.match(/(\d{1,2}):(\d{2})/);
          if (hmMatch) {
            return `${String(hmMatch[1]).padStart(2, '0')}:${hmMatch[2]}`;
          }
          return s.substring(0, 5);
        };

        const startStr = parseExcelTimeCell(row[colStart]);
        const endStr = parseExcelTimeCell(row[colEnd]);

        // Tentukan Shift: DAY -> Shift 1, NIGHT -> Shift 2
        // Didukung aturan jam tambang:
        // - Shift 1 (Day: 05:00 s/d 16:59)
        // - Shift 2 (Night: 17:00 s/d 04:59, termasuk subuh 00:00 s/d 04:59)
        const rawShift = (colShift !== -1 && row[colShift] !== undefined) ? String(row[colShift]).trim() : '';
        const shiftNum = determineShiftFromRawAndStartTime(rawShift, startStr);

        const hmVal = (colHm !== -1 && row[colHm] !== undefined) ? String(row[colHm]).trim() : '';
        const wtVal = (colWt !== -1 && row[colWt] !== undefined) ? String(row[colWt]).trim().toUpperCase() : '';
        const rawRemark = (colRemark !== -1 && row[colRemark] !== undefined) ? String(row[colRemark]).trim().toLowerCase() : '';
        const remarkVal = rawRemark || 'daily';

        // Tentukan Washing Round (hanya untuk Daily / Schedule; Request & Service = 0):
        // - Shift 1: W1 jika < 11:00, W2 jika >= 11:00 s/d 16:59
        // - Shift 2: W1 jika >= 17:00 s/d < 23:00, W2 jika >= 23:00 atau subuh 00:00 s/d 04:59
        const estRound = isWashChecklistRequestType(remarkVal) ? 0 : determineWashingRoundFromStartTime(startStr, shiftNum);

        parsedData.push({
          tempId: 'wash-chk-' + Date.now() + '-' + r,
          date: parsedDate,
          cn: rawCn,
          hm: hmVal,
          shift: shiftNum,
          wt: wtVal,
          remark: remarkVal,
          start_time: startStr,
          end_time: endStr,
          estRound: estRound
        });
      }

      if (parsedData.length === 0) {
        showToast('Tidak ada data valid yang dapat dibaca dari file Excel!', 'warning');
        return;
      }

      state.parsedWashChecklistData = parsedData;
      state.selectedWashChecklistPreviewIds = new Set();
      state.washChecklistUploadPage = 1;

      const previewSec = document.getElementById('wash-check-preview-section');
      if (previewSec) previewSec.classList.remove('hidden');

      showToast(`Berhasil membaca ${parsedData.length} baris data ceklist dari Excel!`, 'success');
      renderWashChecklistPreviewTable();
    } catch (err) {
      console.error('[Parse Wash Checklist Excel Error]', err);
      showToast('Gagal memproses file Excel: ' + err.message, 'error');
    } finally {
      event.target.value = '';
    }
  };
  reader.readAsBinaryString(file);
}

function renderWashChecklistPreviewTable() {
  const tbody = document.getElementById('wash-checklist-preview-tbody');
  const summaryText = document.getElementById('wash-check-preview-summary-text');
  const btnBulkDelete = document.getElementById('wash-check-btn-bulk-delete');
  const selCountSpan = document.getElementById('wash-check-selected-count');
  const pageInfo = document.getElementById('wash-check-preview-page-info');
  const paginationControls = document.getElementById('wash-check-preview-pagination-controls');

  if (!tbody) return;

  const list = state.parsedWashChecklistData || [];
  if (summaryText) summaryText.textContent = `${list.length} baris data terbaca`;

  const selCount = state.selectedWashChecklistPreviewIds ? state.selectedWashChecklistPreviewIds.size : 0;
  if (selCountSpan) selCountSpan.textContent = selCount;
  if (btnBulkDelete) {
    if (selCount > 0) {
      btnBulkDelete.disabled = false;
      btnBulkDelete.classList.remove('opacity-50', 'cursor-not-allowed');
    } else {
      btnBulkDelete.disabled = true;
      btnBulkDelete.classList.add('opacity-50', 'cursor-not-allowed');
    }
  }

  if (list.length === 0) {
    tbody.innerHTML = '<tr><td colspan="12" class="py-8 text-center text-slate-400 italic">Belum ada file yang diunggah</td></tr>';
    if (pageInfo) pageInfo.textContent = 'Menampilkan 0 - 0 dari 0 baris';
    if (paginationControls) paginationControls.innerHTML = '';
    return;
  }

  const search = (state.washChecklistUploadSearchTerm || '').toLowerCase().trim();
  const filtered = list.filter(r => {
    if (!search) return true;
    return String(r.cn || '').toLowerCase().includes(search) ||
      String(r.wt || '').toLowerCase().includes(search) ||
      String(r.remark || '').toLowerCase().includes(search) ||
      String(r.date || '').toLowerCase().includes(search);
  });

  const pageSize = 50;
  const totalRows = filtered.length;
  const totalPages = Math.ceil(totalRows / pageSize) || 1;
  state.washChecklistUploadPage = Math.max(1, parseInt(state.washChecklistUploadPage, 10) || 1);
  if (state.washChecklistUploadPage > totalPages) state.washChecklistUploadPage = totalPages;

  const startIdx = (state.washChecklistUploadPage - 1) * pageSize;
  const pageItems = filtered.slice(startIdx, startIdx + pageSize);

  if (pageInfo) {
    pageInfo.textContent = `Menampilkan ${totalRows === 0 ? 0 : startIdx + 1} - ${Math.min(startIdx + pageSize, totalRows)} dari ${totalRows} baris`;
  }

  tbody.innerHTML = '';
  const dataFrag = document.createDocumentFragment();
  pageItems.forEach((r, idx) => {
    const isSelected = state.selectedWashChecklistPreviewIds?.has(r.tempId);
    const tr = document.createElement('tr');
    tr.className = 'hover:bg-slate-50/80 transition text-slate-800 text-xs';

    const effectiveShift = determineShiftFromRawAndStartTime(r.shift, r.start_time);
    const remarkCat = classifyWashChecklistRemark(r.remark);
    const isReq = (remarkCat === 'request' || remarkCat === 'service');
    const estRound = isReq ? 0 : determineWashingRoundFromStartTime(r.start_time, effectiveShift);

    let remarkBadge = '<span class="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-100 text-blue-800 border border-blue-200">Daily / Schedule</span>';
    if (remarkCat === 'service') {
      remarkBadge = '<span class="px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-100 text-indigo-800 border border-indigo-200">Service (Request)</span>';
    } else if (remarkCat === 'request') {
      remarkBadge = '<span class="px-2 py-0.5 rounded text-[10px] font-bold bg-purple-100 text-purple-800 border border-purple-200">Request</span>';
    }

    const roundBadge = isReq
      ? '<span class="text-slate-400 text-[11px]">-</span>'
      : `<span class="px-2 py-0.5 rounded text-[10.5px] font-bold ${estRound === 2 ? 'bg-amber-100 text-amber-800 border border-amber-200' : 'bg-emerald-100 text-emerald-800 border border-emerald-200'}">W${estRound}</span>`;

    tr.innerHTML = `
  <td class="py-2.5 px-3 text-center">
    <input type="checkbox" ${isSelected ? 'checked' : ''} onchange="toggleSelectWashChecklistPreview('${r.tempId}', this.checked)"
      class="rounded border-slate-300 text-brand-600 focus:ring-brand-500 cursor-pointer">
  </td>
  <td class="py-2.5 px-3 text-center font-mono text-[11px] text-slate-400">${startIdx + idx + 1}</td>
  <td class="py-2.5 px-3.5 font-mono text-xs font-semibold">${formatWashDateDDMMYYYY(r.date)}</td>
  <td class="py-2.5 px-3.5 font-mono text-xs font-bold text-slate-900">${r.cn}</td>
  <td class="py-2.5 px-3 font-mono text-[11px] text-slate-600">${r.hm || '-'}</td>
  <td class="py-2.5 px-3 text-center font-bold text-xs ${effectiveShift === 2 ? 'text-purple-700' : 'text-blue-700'}">Shift ${effectiveShift}</td>
  <td class="py-2.5 px-3.5 font-mono text-xs font-semibold text-slate-800">${r.wt || '-'}</td>
  <td class="py-2.5 px-3.5">${remarkBadge}</td>
  <td class="py-2.5 px-3 font-mono text-xs text-slate-700">${r.start_time || '-'}</td>
  <td class="py-2.5 px-3 font-mono text-xs text-slate-700">${r.end_time || '-'}</td>
  <td class="py-2.5 px-3.5 font-mono">${roundBadge}</td>
  <td class="py-2.5 px-3 text-center">
    <button type="button" onclick="deleteWashChecklistPreviewRow('${r.tempId}')" title="Hapus baris ini"
      class="p-1 rounded-lg hover:bg-rose-50 text-slate-400 hover:text-rose-600 transition cursor-pointer">
      <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
      </svg>
    </button>
  </td>
`;
    dataFrag.appendChild(tr);
  });
  tbody.appendChild(dataFrag);

  if (paginationControls) {
    paginationControls.innerHTML = `
  <button type="button" onclick="changeWashChecklistUploadPage(${state.washChecklistUploadPage - 1})" ${state.washChecklistUploadPage <= 1 ? 'disabled' : ''}
    class="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed font-medium text-xs text-slate-600 cursor-pointer">
    Prev
  </button>
  <span class="px-2 font-bold text-slate-700">${state.washChecklistUploadPage} / ${totalPages}</span>
  <button type="button" onclick="changeWashChecklistUploadPage(${state.washChecklistUploadPage + 1})" ${state.washChecklistUploadPage >= totalPages ? 'disabled' : ''}
    class="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed font-medium text-xs text-slate-600 cursor-pointer">
    Next
  </button>
`;
  }
}

function handleWashChecklistPreviewSearch() {
  const inp = document.getElementById('wash-check-preview-search-input');
  state.washChecklistUploadSearchTerm = (inp?.value || '').trim();
  state.washChecklistUploadPage = 1;
  renderWashChecklistPreviewTable();
}

function changeWashChecklistUploadPage(page) {
  state.washChecklistUploadPage = page;
  renderWashChecklistPreviewTable();
}

function toggleSelectWashChecklistPreview(tempId, isChecked) {
  if (!state.selectedWashChecklistPreviewIds) state.selectedWashChecklistPreviewIds = new Set();
  if (isChecked) state.selectedWashChecklistPreviewIds.add(tempId);
  else state.selectedWashChecklistPreviewIds.delete(tempId);

  const selCountSpan = document.getElementById('wash-check-selected-count');
  const btnBulkDelete = document.getElementById('wash-check-btn-bulk-delete');
  const count = state.selectedWashChecklistPreviewIds.size;
  if (selCountSpan) selCountSpan.textContent = count;
  if (btnBulkDelete) {
    if (count > 0) {
      btnBulkDelete.disabled = false;
      btnBulkDelete.classList.remove('opacity-50', 'cursor-not-allowed');
    } else {
      btnBulkDelete.disabled = true;
      btnBulkDelete.classList.add('opacity-50', 'cursor-not-allowed');
    }
  }
}

function toggleSelectAllWashChecklistPreview(isChecked) {
  if (!state.selectedWashChecklistPreviewIds) state.selectedWashChecklistPreviewIds = new Set();
  if (isChecked) {
    (state.parsedWashChecklistData || []).forEach(r => state.selectedWashChecklistPreviewIds.add(r.tempId));
  } else {
    state.selectedWashChecklistPreviewIds.clear();
  }
  renderWashChecklistPreviewTable();
}

function deleteWashChecklistPreviewRow(tempId) {
  triggerHaptic(8);
  state.parsedWashChecklistData = (state.parsedWashChecklistData || []).filter(r => r.tempId !== tempId);
  if (state.selectedWashChecklistPreviewIds) state.selectedWashChecklistPreviewIds.delete(tempId);
  renderWashChecklistPreviewTable();
}

function bulkDeleteWashChecklistPreviewRows() {
  const count = state.selectedWashChecklistPreviewIds ? state.selectedWashChecklistPreviewIds.size : 0;
  if (count === 0) return;
  triggerHaptic(10);
  if (!confirm(`Hapus ${count} baris data terpilih dari daftar pratinjau?`)) return;

  state.parsedWashChecklistData = (state.parsedWashChecklistData || []).filter(r => !state.selectedWashChecklistPreviewIds.has(r.tempId));
  state.selectedWashChecklistPreviewIds.clear();
  const selectAll = document.getElementById('wash-check-select-all-preview');
  if (selectAll) selectAll.checked = false;
  showToast(`Berhasil menghapus ${count} baris data!`, 'success');
  renderWashChecklistPreviewTable();
}

function clearWashChecklistPreview() {
  triggerHaptic(8);
  state.parsedWashChecklistData = [];
  if (state.selectedWashChecklistPreviewIds) state.selectedWashChecklistPreviewIds.clear();
  const previewSec = document.getElementById('wash-check-preview-section');
  if (previewSec) previewSec.classList.add('hidden');
  renderWashChecklistPreviewTable();
}

async function saveWashChecklistToSupabase() {
  if (!state.supabaseClient) {
    showToast('Koneksi Supabase belum siap!', 'warning');
    return;
  }
  const list = state.parsedWashChecklistData || [];
  if (list.length === 0) {
    showToast('Tidak ada data pratinjau untuk disimpan!', 'warning');
    return;
  }

  const btnSave = document.getElementById('wash-check-btn-save-db');
  const originalHtml = btnSave ? btnSave.innerHTML : '';
  if (btnSave) {
    btnSave.disabled = true;
    btnSave.innerHTML = '<svg class="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"></path></svg><span>Menyimpan ke Supabase...</span>';
  }

  try {
    const checkedModeRadio = document.querySelector('input[name="wash-check-upload-mode"]:checked');
    const activeUploadMode = checkedModeRadio?.value || state.washChecklistUploadMode || 'replace';
    const isUpsertMode = (activeUploadMode !== 'append');

    // 1. Siapkan & normalkan baris dari Excel, lalu deduplikasi internal bila ada baris identik di file yang sama
    const preparedRows = list.map(r => {
      const normStart = normalizeWashTimeHHMM(r.start_time) || null;
      const normEnd = normalizeWashTimeHHMM(r.end_time) || null;
      return {
        date: String(r.date || '').trim().split('T')[0],
        cn: String(r.cn || '').trim().toUpperCase(),
        hm: (r.hm !== undefined && r.hm !== null && String(r.hm).trim() !== '') ? String(r.hm).trim() : null,
        shift: determineShiftFromRawAndStartTime(r.shift, normStart),
        wt: (r.wt && String(r.wt).trim()) ? String(r.wt).trim().toUpperCase() : null,
        remark: String(r.remark || 'daily').trim().toLowerCase() || 'daily',
        start_time: normStart,
        end_time: normEnd,
        uploaded_by: state.currentUser?.nama || 'Admin'
      };
    });

    const incomingByKey = new Map();
    preparedRows.forEach(row => {
      const key = buildWashChecklistRowKey(row);
      incomingByKey.set(key, row);
    });

    const uniqueDates = Array.from(new Set(preparedRows.map(r => r.date).filter(Boolean))).sort();

    // 2. Ambil data lama yang sudah ada di Supabase pada tanggal-tanggal terkait
    //    (TIDAK menghapus data lama agar data lain pada tanggal yang sama tetap aman!)
    const existingRowsFromDb = [];
    const DATE_CHUNK_SIZE = 50;
    for (let i = 0; i < uniqueDates.length; i += DATE_CHUNK_SIZE) {
      const dChunk = uniqueDates.slice(i, i + DATE_CHUNK_SIZE);
      let fromOff = 0;
      let hasMore = true;
      let guard = 0;
      while (hasMore && guard < 20) {
        guard++;
        const { data: existData, error: fetchExistErr } = await state.supabaseClient
          .from('washing_checklists')
          .select(SUPABASE_WASH_CHECKLIST_COLS)
          .in('date', dChunk)
          .order('id', { ascending: false })
          .range(fromOff, fromOff + 999);
        if (fetchExistErr) {
          throw new Error(fetchExistErr.message || 'Gagal membaca data ceklist lama dari Supabase');
        }
        if (Array.isArray(existData) && existData.length > 0) {
          existingRowsFromDb.push(...existData);
          if (existData.length < 1000) hasMore = false;
          else fromOff += 1000;
        } else {
          hasMore = false;
        }
      }
    }

    const existingByKey = new Map();
    existingRowsFromDb.forEach(dbRow => {
      const key = buildWashChecklistRowKey(dbRow);
      if (!existingByKey.has(key)) {
        existingByKey.set(key, dbRow);
      }
    });

    const isWashChecklistRowChanged = (dbRow, newRow) => {
      const normStr = (v) => String(v ?? '').trim();
      const dbShift = determineShiftFromRawAndStartTime(dbRow.shift, dbRow.start_time);
      return (
        normStr(dbRow.cn).toUpperCase() !== normStr(newRow.cn).toUpperCase() ||
        normStr(dbRow.hm) !== normStr(newRow.hm) ||
        Number(dbRow.shift) !== Number(newRow.shift) ||
        dbShift !== Number(newRow.shift) ||
        normStr(dbRow.wt).toUpperCase() !== normStr(newRow.wt).toUpperCase() ||
        normStr(dbRow.remark).toLowerCase() !== normStr(newRow.remark).toLowerCase() ||
        normalizeWashTimeHHMM(dbRow.start_time) !== normalizeWashTimeHHMM(newRow.start_time) ||
        normalizeWashTimeHHMM(dbRow.end_time) !== normalizeWashTimeHHMM(newRow.end_time)
      );
    };

    // 3. Klasifikasikan setiap baris: Update data sama vs Tambah data baru vs Lewati
    const rowsToUpdate = [];
    const rowsToInsert = [];
    let unchangedCount = 0;
    let skippedCount = 0;

    incomingByKey.forEach((newRow, key) => {
      const existingRow = existingByKey.get(key);
      if (existingRow) {
        if (isUpsertMode) {
          if (isWashChecklistRowChanged(existingRow, newRow)) {
            rowsToUpdate.push({ id: existingRow.id, ...newRow });
          } else {
            unchangedCount++;
          }
        } else {
          skippedCount++;
        }
      } else {
        rowsToInsert.push(newRow);
      }
    });

    // 4. Jalankan UPDATE untuk data yang sama (hanya di mode Timpa Data Lama, tanpa menghapus data lama lainnya)
    const CHUNK_SIZE = 200;
    if (rowsToUpdate.length > 0) {
      for (let i = 0; i < rowsToUpdate.length; i += CHUNK_SIZE) {
        const chunk = rowsToUpdate.slice(i, i + CHUNK_SIZE);
        const { error: upErr } = await state.supabaseClient
          .from('washing_checklists')
          .upsert(chunk, { onConflict: 'id' });
        if (upErr) {
          console.warn('[Supabase Wash Checklist Upsert Fallback to Update]', upErr.message);
          // Fallback aman jika tabel memakai identity constraint yang menolak explicit id pada upsert
          const PARALLEL_BATCH = 10;
          for (let j = 0; j < chunk.length; j += PARALLEL_BATCH) {
            const sub = chunk.slice(j, j + PARALLEL_BATCH);
            const results = await Promise.all(sub.map(item => {
              const { id, ...updateFields } = item;
              return state.supabaseClient
                .from('washing_checklists')
                .update(updateFields)
                .eq('id', id);
            }));
            const failed = results.find(r => r && r.error);
            if (failed) {
              throw new Error(failed.error.message || 'Gagal memperbarui data lama di Supabase');
            }
          }
        }
      }
    }

    // 5. Jalankan INSERT untuk data baru
    if (rowsToInsert.length > 0) {
      for (let i = 0; i < rowsToInsert.length; i += CHUNK_SIZE) {
        const chunk = rowsToInsert.slice(i, i + CHUNK_SIZE);
        const { error: insErr } = await state.supabaseClient
          .from('washing_checklists')
          .insert(chunk);
        if (insErr) {
          throw new Error(insErr.message || 'Gagal menyimpan data baru ke Supabase');
        }
      }
    }

    // 6. Tampilkan ringkasan hasil yang jelas
    if (isUpsertMode) {
      if (rowsToUpdate.length === 0 && rowsToInsert.length === 0) {
        showToast(`Semua data (${unchangedCount} baris) sudah tersimpan & up-to-date di database.`, 'info');
      } else {
        const parts = [];
        if (rowsToUpdate.length > 0) parts.push(`${rowsToUpdate.length} data diperbarui`);
        if (rowsToInsert.length > 0) parts.push(`${rowsToInsert.length} data baru ditambahkan`);
        if (unchangedCount > 0) parts.push(`${unchangedCount} data sama sudah sesuai`);
        showToast(`Berhasil menyimpan! ${parts.join(', ')} (data lama tetap aman).`, 'success');
      }
    } else {
      if (rowsToInsert.length === 0) {
        showToast(`Tidak ada data baru — ${skippedCount} baris sudah ada di database.`, 'info');
      } else {
        const skipNote = skippedCount > 0 ? ` (${skippedCount} data sama dilewati)` : '';
        showToast(`Berhasil menambahkan ${rowsToInsert.length} data ceklist baru${skipNote}!`, 'success');
      }
    }
    clearWashChecklistPreview();

    // Deteksi rentang tanggal data yang baru di-upload
    const minUploadDate = uniqueDates[0];
    const maxUploadDate = uniqueDates[uniqueDates.length - 1];

    if (minUploadDate && maxUploadDate) {
      state.washChecklistFilterStartDate = minUploadDate;
      state.washChecklistFilterEndDate = maxUploadDate;
      state.washChecklistDataFilterStartDate = minUploadDate;
      state.washChecklistDataFilterEndDate = maxUploadDate;

      const startInpM = document.getElementById('wash-check-filter-start-date');
      const endInpM = document.getElementById('wash-check-filter-end-date');
      if (startInpM) startInpM.value = minUploadDate;
      if (endInpM) endInpM.value = maxUploadDate;

      const startInpD = document.getElementById('wash-data-filter-start-date');
      const endInpD = document.getElementById('wash-data-filter-end-date');
      if (startInpD) startInpD.value = minUploadDate;
      if (endInpD) endInpD.value = maxUploadDate;
    }

    // Gabungkan langsung ke state memori (mempertahankan semua data lama + update yang sama + tambah baru)
    const existingMap = new Map();
    (state.washingChecklists || []).forEach(r => {
      if (!r.id) return;
      const idStr = String(r.id);
      if (idStr.startsWith('temp_')) return;
      existingMap.set(idStr, r);
    });
    existingRowsFromDb.forEach(r => {
      if (r && r.id) {
        existingMap.set(String(r.id), { ...r, shift: determineShiftFromRawAndStartTime(r.shift, r.start_time) });
      }
    });
    rowsToUpdate.forEach(r => {
      existingMap.set(String(r.id), { ...(existingMap.get(String(r.id)) || {}), ...r });
    });
    rowsToInsert.forEach((r, idx) => {
      const tempId = `temp_${Date.now()}_${idx}`;
      existingMap.set(tempId, { ...r, id: tempId });
    });
    state.washingChecklists = Array.from(existingMap.values());
    if (window.globalDataCache) {
      window.globalDataCache.washingChecklists = state.washingChecklists;
    }

    // Hemat kuota & cegah double-fetch:
    // - Jika ada baris baru (insert), tarik 1x saja SEBELUM switch tab agar ID asli Supabase langsung terisi
    //   dan switchWashChecklistNestedTab('data') langsung kena cache-hit (0 GET ganda).
    // - Jika tidak ada insert (hanya update / tidak ada perubahan), data beserta ID asli sudah 100% lengkap di memori (0 GET ekstra!).
    if (rowsToInsert.length > 0) {
      await loadWashingChecklistsFromSupabase(true, minUploadDate, maxUploadDate);
    } else if (minUploadDate && maxUploadDate) {
      _lastWashChecklistFetchTs = Date.now();
      _markWashChecklistIntervalLoaded(minUploadDate, maxUploadDate);
    }
    emitWashChecklistBroadcast('UPLOAD', { minDate: minUploadDate || '', maxDate: maxUploadDate || '' });

    // Arahkan ke tab Data Ceklist agar admin langsung melihat data yang berhasil di-upload
    switchWashChecklistNestedTab('data');
    renderWashChecklistDataTable();
    renderWashChecklistMonitorTable();
  } catch (err) {
    console.error('[saveWashChecklistToSupabase Error]', err);
    showToast('Gagal menyimpan ke database: ' + err.message, 'error');
  } finally {
    if (btnSave) {
      btnSave.disabled = false;
      btnSave.innerHTML = originalHtml;
    }
  }
}

// ============================================================================
// REALTIME BROADCAST CEKLIST WASHING (0 OVERHEAD POSTGRES WAL)
// ============================================================================
function emitWashChecklistBroadcast(action, payloadObj = {}) {
  try {
    const sender = (typeof APP_CLIENT_ID !== 'undefined' ? APP_CLIENT_ID : '');
    const fullPayload = { action, ...payloadObj, sender };
    if (typeof realtimeBroadcastBus !== 'undefined' && realtimeBroadcastBus) {
      realtimeBroadcastBus.postMessage({ type: 'WASH_CHECKLIST_SYNC', ...fullPayload });
    }
    const ch = (typeof window.getActiveSupabaseRealtimeChannel === 'function') ? window.getActiveSupabaseRealtimeChannel() : null;
    if (ch) {
      ch.send({
        type: 'broadcast',
        event: 'WASH_CHECKLIST_SYNC',
        payload: fullPayload
      }).catch(() => { });
    }
  } catch (e) { }
}
window.emitWashChecklistBroadcast = emitWashChecklistBroadcast;

function handleWashChecklistBroadcast(payload) {
  if (!payload) return false;
  const act = String(payload.action || '').toUpperCase();
  if (act === 'DELETE_ONE' && payload.id) {
    const delId = String(payload.id);
    state.washingChecklists = (state.washingChecklists || []).filter(r => String(r?.id) !== delId);
    if (window.globalDataCache) window.globalDataCache.washingChecklists = state.washingChecklists;
    if (state.activeTab === 'wash-checklist-monitor') {
      if (typeof renderWashChecklistDataTable === 'function') renderWashChecklistDataTable();
      if (typeof renderWashChecklistMonitorTable === 'function') renderWashChecklistMonitorTable();
    }
    return true;
  }
  if (act === 'DELETE_BULK' && Array.isArray(payload.ids)) {
    const setIds = new Set(payload.ids.map(String));
    state.washingChecklists = (state.washingChecklists || []).filter(r => !setIds.has(String(r?.id)));
    if (window.globalDataCache) window.globalDataCache.washingChecklists = state.washingChecklists;
    if (state.activeTab === 'wash-checklist-monitor') {
      if (typeof renderWashChecklistDataTable === 'function') renderWashChecklistDataTable();
      if (typeof renderWashChecklistMonitorTable === 'function') renderWashChecklistMonitorTable();
    }
    return true;
  }
  if (act === 'UPLOAD') {
    window._loadedWashChecklistAll = false;
    window._loadedWashChecklistIntervals = [];
    if (state.activeTab === 'wash-checklist-monitor') {
      const minD = payload.minDate || state.washChecklistFilterStartDate || '';
      const maxD = payload.maxDate || state.washChecklistFilterEndDate || minD;
      loadWashingChecklistsFromSupabase(true, minD, maxD).then(() => {
        if (typeof renderWashChecklistDataTable === 'function') renderWashChecklistDataTable();
        if (typeof renderWashChecklistMonitorTable === 'function') renderWashChecklistMonitorTable();
      });
    }
    return true;
  }
  return false;
}
window.handleWashChecklistBroadcast = handleWashChecklistBroadcast;

// ============================================================================
// TABEL MONITORING KOMPARASI
// ============================================================================

function changeWashChecklistPageSize(val) {
  state.washChecklistPageSize = (val === 'ALL') ? 99999 : (parseInt(val, 10) || 100);
  state.washChecklistPage = 1;
  renderWashChecklistMonitorTable();
}

function goToWashChecklistPage(page) {
  state.washChecklistPage = page;
  renderWashChecklistMonitorTable();
}

function renderWashChecklistMonitorTable() {
  const tbDesktop = document.getElementById('wash-checklist-monitor-desktop-tbody');
  const tbMobile = document.getElementById('wash-checklist-monitor-mobile-tbody');
  const infoEl = document.getElementById('wash-check-pagination-info');
  const paginationControls = document.getElementById('wash-check-pagination-controls');

  if (!tbDesktop && !tbMobile) return;

  initWashChecklistModule();
  updateWashChecklistSortIcons();

  // Role Protection UI: Jika bukan admin (misal washingman), sembunyikan bar subtab admin
  const adminSubtabs = document.getElementById('wash-check-admin-subtabs');
  const isAdmin = isAdminOrPlanner();
  if (adminSubtabs) {
    if (isAdmin) adminSubtabs.classList.remove('hidden');
    else adminSubtabs.classList.add('hidden');
  }

  const startDate = state.washChecklistFilterStartDate;
  const endDate = state.washChecklistFilterEndDate || startDate;
  const shiftFilter = state.washChecklistFilterShift || 'ALL';
  const clusterFilter = state.washChecklistFilterCluster || 'ALL';
  const statusFilter = state.washChecklistFilterStatus || 'ALL';
  const searchTerm = (state.washChecklistSearchTerm || '').toLowerCase().trim();

  // Filter pengecualian: Monitoring Ceklist Washing hanya merekap unit Track (kecualikan GD / Grader & VS / SV / Compactor)
  const isExcludedNonTrackWashUnit = (j) => {
    const rawNo = String(j.noLambung || j.no_lambung || j.unit || '').toUpperCase().trim();
    const cleanNo = rawNo.replace(/[^A-Z0-9]/g, '');
    const rawType = String(j.typeUnit || j.type_unit || j.type || '').toUpperCase().trim();
    const masterType = (!rawType && typeof getUnitTypeFromMaster === 'function' && cleanNo)
      ? String(getUnitTypeFromMaster(cleanNo, '') || '').toUpperCase().trim()
      : '';
    const fullType = `${rawType} ${masterType}`.trim();

    // Unit GD (Motor Grader)
    if (/^(GD|GR)/i.test(cleanNo) || /\bGD\b|GD\s*\d|GRADER/i.test(fullType)) return true;
    // Unit VS / SV (Vibro / Compactor)
    if (/^(VS|SV)/i.test(cleanNo) || /\bVS\b|\bSV\b|VS\s*\d|SV\s*\d|VIBRO|COMPACTOR/i.test(fullType)) return true;
    return false;
  };

  // Kriteria job Water Truck yang relevan:
  // 1. Water Truck (isJobWaterTruck)
  // 2. Hanya unit Track (bukan GD / VS / SV)
  // 3. Schedule: status ACH / ACHIEVED / DONE
  // 4. Request: status ACH, SERVICE, BD, BREAKDOWN, WASHING request
  const isTargetJobFilter = j => {
    if (!j) return false;
    const isWt = (typeof isJobWaterTruck === 'function') ? isJobWaterTruck(j) : true;
    if (!isWt) return false;
    if (isExcludedNonTrackWashUnit(j)) return false;

    const sFinal = String(j.status_final || '').toLowerCase().trim();
    const sRaw = String(j.status || '').toLowerCase().trim();
    const s = sFinal || sRaw;
    const inactiveStatuses = ['non_ach', 'non-ach', 'cancel', 'cancelled', 'pending', 'scheduled', 'open', 'queue', 'progress', 'in_progress'];
    if (inactiveStatuses.includes(s) || (sFinal && inactiveStatuses.includes(sFinal))) return false;

    const isAch = ['ach', 'achieved', 'done'].includes(s) || ['ach', 'achieved', 'done'].includes(sRaw);
    const isReq = (typeof isUnitReqJob === 'function' && isUnitReqJob(j)) ||
      String(j.id || '').includes('UNS') ||
      String(j.targetType || '').toUpperCase() === 'UNSCHEDULED';

    if (isReq) {
      const reqCompletedStatuses = ['service', 'bd', 'breakdown', 'washing', 'washing request', 'wash'];
      const kondLower = String(j.kondisi || j.unitCondition || '').toLowerCase().trim();
      return isAch ||
        reqCompletedStatuses.includes(s) ||
        reqCompletedStatuses.includes(sRaw) ||
        kondLower.includes('service') ||
        kondLower.includes('washing');
    }
    // Schedule wajib achieved
    return isAch;
  };

  const pool = [
    ...(state.watertruckState?.jobs || []).filter(isTargetJobFilter),
    ...(state.unscheduledWtJobs || []).filter(isTargetJobFilter),
    ...(state.jobHistory || []).filter(isTargetJobFilter)
  ];

  // Deduplikasi berdasarkan Primary ID / Job ID
  const jobMap = new Map();
  pool.forEach(j => {
    const key = String(j.job_id || j.id || j.no_id || j.noId || '');
    if (key && !jobMap.has(key)) {
      jobMap.set(key, j);
    }
  });
  const allEligibleJobs = Array.from(jobMap.values());

  // Filter tanggal, shift, cluster (normalisasi YYYY-MM-DD agar timestamp ISO di endDate tidak terbuang)
  const normWashDate = (raw) => {
    const s = String(raw || '').trim();
    if (!s) return '';
    return typeof normalizeDateStr === 'function' ? normalizeDateStr(s) : s.split('T')[0];
  };
  const filteredJobs = allEligibleJobs.filter(j => {
    const jobDate = normWashDate(j.tanggalRealisasi || j.tanggal_eksekusi || j.tanggal || j.tanggal_rencana || '');
    if (startDate && jobDate < startDate) return false;
    if (endDate && jobDate > endDate) return false;

    if (shiftFilter !== 'ALL') {
      const s = String(j.shift || j.shift_rencana || 1);
      if (s !== shiftFilter) return false;
    }

    if (clusterFilter !== 'ALL') {
      const c = String(j.cluster || '').toLowerCase();
      if (!c.includes(clusterFilter.toLowerCase())) return false;
    }

    return true;
  });

  // Komparasi dengan state.washingChecklists
  const checklists = state.washingChecklists || [];
  const comparedList = filteredJobs.map(job => {
    const jobDate = normWashDate(job.tanggalRealisasi || job.tanggal_eksekusi || job.tanggal || job.tanggal_rencana || '');
    const rawJobShift = job.shift || job.shift_rencana || '';
    const jobShift = (Number(rawJobShift) === 1 || Number(rawJobShift) === 2)
      ? Number(rawJobShift)
      : ((typeof getEffectiveShiftForJob === 'function')
        ? Number(getEffectiveShiftForJob(job) || determineShiftFromRawAndStartTime(rawJobShift, job.jamStart || job.jam_start || ''))
        : determineShiftFromRawAndStartTime(rawJobShift, job.jamStart || job.jam_start || ''));
    const jobUnit = String(job.noLambung || job.no_lambung || job.unit || '').trim();
    const isReq = (typeof isUnitReqJob === 'function' && isUnitReqJob(job)) ||
      String(job.id || '').includes('UNS') ||
      String(job.targetType || '').toUpperCase() === 'UNSCHEDULED';
    const jobRound = isReq ? 0 : ((typeof getJobWashingRound === 'function') ? getJobWashingRound(job) : 1);
    const jobCatLower = String(job.cat || '').toLowerCase().trim();
    const jobIdUpper = String(job.id || job.job_id || job.no_id || job.noId || '').toUpperCase();
    const isNonCoalSch = !isReq && (
      jobCatLower === 'non_coal' ||
      jobCatLower === 'noncoal' ||
      jobCatLower === 'wnc' ||
      jobIdUpper.includes('-WNC-')
    );

    // Cari kecocokan di data checklist Supabase
    // Aturan kategori remark Excel (3 tipe: daily, request, service):
    // - Job Request di web (Washing Request & Service) dicocokkan dengan remark 'request' MAUPUN 'service'
    // - Job Schedule Washing Coal / ROM dicocokkan dengan remark 'daily'
    // - Job Schedule Washing Non-Coal memprioritaskan remark 'daily', namun jika belum ada maka
    //   menerima juga remark 'request' atau 'service' pada unit, tanggal, dan shift yang sama.
    const isJobServiceSubType = isReq && (
      String(job.status_final || '').toLowerCase().includes('service') ||
      String(job.status || '').toLowerCase().includes('service') ||
      String(job.kondisi || job.unitCondition || '').toLowerCase().includes('service') ||
      String(job.requestedJob || job.requested_job || '').toLowerCase().includes('service')
    );

    let matchedChecklist = null;
    if (isReq) {
      const reqCandidates = [];
      for (const c of checklists) {
        if (normWashDate(c.date) !== jobDate) continue;
        const cShift = determineShiftFromRawAndStartTime(c.shift, c.start_time);
        if (cShift !== jobShift) continue;
        if (!checkUnitsMatch(c.cn, jobUnit)) continue;

        const cRemarkCat = classifyWashChecklistRemark(c.remark);
        if (cRemarkCat === 'request' || cRemarkCat === 'service') {
          reqCandidates.push({ row: c, cat: cRemarkCat });
        }
      }
      if (reqCandidates.length > 0) {
        // Prioritaskan sub-tipe yang sama persis (service <-> service, request <-> request),
        // namun tetap terima lintas request/service karena keduanya tergabung ke Type Job Request.
        const preferredCat = isJobServiceSubType ? 'service' : 'request';
        const exactSubMatch = reqCandidates.find(cand => cand.cat === preferredCat);
        matchedChecklist = (exactSubMatch || reqCandidates[0]).row;
      }
    } else {
      let dailyFallback = null;
      let nonCoalReqFallback = null;
      for (const c of checklists) {
        if (normWashDate(c.date) !== jobDate) continue;
        const cShift = determineShiftFromRawAndStartTime(c.shift, c.start_time);
        if (cShift !== jobShift) continue;
        if (!checkUnitsMatch(c.cn, jobUnit)) continue;

        if (!isWashChecklistRequestType(c.remark)) {
          if (!dailyFallback) dailyFallback = c;
          const cRound = determineWashingRoundFromStartTime(c.start_time, cShift);
          if (cRound === jobRound) {
            matchedChecklist = c;
            break;
          }
        } else if (isNonCoalSch && !nonCoalReqFallback) {
          // Khusus SCH Washing Non-Coal: laporan ceklist 'request' atau 'service' pada unit, tanggal, dan shift yang sama juga dihitung Sudah Ceklist
          nonCoalReqFallback = c;
        }
      }
      // Prioritas: daily exact round -> daily fallback -> (khusus Non-Coal) request/service fallback
      if (!matchedChecklist && dailyFallback) {
        matchedChecklist = dailyFallback;
      } else if (!matchedChecklist && isNonCoalSch && nonCoalReqFallback) {
        matchedChecklist = nonCoalReqFallback;
      }
    }

    // Ekstrak data HM dan Personil (MP1 & MP2 saja)
    const effectiveShift = (job.shift && Number(job.shift)) ? Number(job.shift) : ((typeof getEffectiveShiftForJob === 'function') ? getEffectiveShiftForJob(job) : 1);
    let rawArmada = (job.armada && job.armada !== '-') ? job.armada : ((job.wtUnit && job.wtUnit !== '-') ? job.wtUnit : ((job.armadaUnit && job.armadaUnit !== '-') ? job.armadaUnit : ''));
    let finalArmada = rawArmada || (typeof resolveJobArmada === 'function' ? resolveJobArmada(job) : '') || '-';
    if ((finalArmada === '-' || !finalArmada || finalArmada.startsWith('--')) && typeof autoResolveJobArmadaAndCrew === 'function') {
      const res = autoResolveJobArmadaAndCrew(job);
      if (res && res.armada && res.armada !== '-') finalArmada = res.armada;
    }

    const crewFallback = (finalArmada !== '-' && typeof getPersonnelForArmada === 'function')
      ? getPersonnelForArmada(finalArmada, job.cluster, effectiveShift, jobDate)
      : { mp1: '-', mp2: '-' };

    let mp1 = job.mp1 || crewFallback.mp1 || '-';
    let mp2 = job.mp2 || crewFallback.mp2 || '-';
    if (typeof isDummyPersonnelName === 'function') {
      if (isDummyPersonnelName(mp1)) mp1 = '-';
      if (isDummyPersonnelName(mp2)) mp2 = '-';
    }

    // Ekstrak HM
    const hmStart = job.hmStart || job.hm_start || job.hmStop || job.hm_stop || job.snapshot_data?.hmStart || '';
    const hmEnd = job.hmEnd || job.hm_end || job.hmReady || job.hm_ready || job.snapshot_data?.hmEnd || '';
    let hmDisplay = '-';
    if (hmStart && hmEnd) {
      hmDisplay = `${hmStart} - ${hmEnd}`;
    } else if (hmStart || hmEnd) {
      hmDisplay = String(hmStart || hmEnd);
    }

    // Ekstrak jam realisasi
    const jStart = job.jamStart || job.jam_start || '';
    const jEnd = job.jamEnd || job.jam_end || '';
    let jamRealisasi = '-';
    if (jStart && jEnd) {
      jamRealisasi = `${jStart} - ${jEnd}`;
    } else if (jStart || jEnd) {
      jamRealisasi = String(jStart || jEnd);
    } else if (job.waktu) {
      jamRealisasi = String(job.waktu);
    }

    return {
      job,
      jobDate,
      jobShift,
      jobUnit,
      isReq,
      jobRound,
      finalArmada,
      mp1,
      mp2,
      hmStart,
      hmEnd,
      hmDisplay,
      jamRealisasi,
      isChecklistDone: Boolean(matchedChecklist),
      matchedChecklist
    };
  });

  // Filter Status Ceklist (Semua / Sudah / Belum)
  let statusFiltered = comparedList;
  if (statusFilter === 'sudah') {
    statusFiltered = comparedList.filter(item => item.isChecklistDone);
  } else if (statusFilter === 'belum') {
    statusFiltered = comparedList.filter(item => !item.isChecklistDone);
  }

  // Filter Search Input
  let searchFiltered = statusFiltered;
  if (searchTerm) {
    searchFiltered = statusFiltered.filter(item => {
      const j = item.job;
      const unit = String(item.jobUnit || '').toLowerCase();
      const lok = String(j.lokasi || '').toLowerCase();
      const armada = String(item.finalArmada || '').toLowerCase();
      const mp1 = String(item.mp1 || '').toLowerCase();
      const mp2 = String(item.mp2 || '').toLowerCase();
      const idStr = String(j.id || j.job_id || j.no_id || j.noId || '').toLowerCase();
      return unit.includes(searchTerm) || lok.includes(searchTerm) || armada.includes(searchTerm) || mp1.includes(searchTerm) || mp2.includes(searchTerm) || idStr.includes(searchTerm);
    });
  }

  // SORTING DINAMIS 10 KOLOM
  const sortCol = state.washChecklistSort?.column || 'realisasi';
  const sortDir = state.washChecklistSort?.direction || 'desc';
  const factor = (sortDir === 'asc') ? 1 : -1;

  searchFiltered.sort((a, b) => {
    let valA = '';
    let valB = '';

    if (sortCol === 'noId') {
      const idA = (typeof getStandardJobNoId === 'function') ? getStandardJobNoId(a.job) : (a.job.id || '');
      const idB = (typeof getStandardJobNoId === 'function') ? getStandardJobNoId(b.job) : (b.job.id || '');
      return factor * String(idA).localeCompare(String(idB));
    } else if (sortCol === 'type') {
      valA = a.isReq ? 'REQ' : ('W' + a.jobRound);
      valB = b.isReq ? 'REQ' : ('W' + b.jobRound);
      return factor * valA.localeCompare(valB);
    } else if (sortCol === 'shift') {
      return factor * (a.jobShift - b.jobShift);
    } else if (sortCol === 'unit') {
      return factor * String(a.jobUnit || '').localeCompare(String(b.jobUnit || ''));
    } else if (sortCol === 'cluster') {
      valA = String(a.job.cluster || '') + ' ' + String(a.job.lokasi || '');
      valB = String(b.job.cluster || '') + ' ' + String(b.job.lokasi || '');
      return factor * valA.localeCompare(valB);
    } else if (sortCol === 'armada') {
      return factor * String(a.finalArmada || '').localeCompare(String(b.finalArmada || ''));
    } else if (sortCol === 'personil') {
      valA = String(a.mp1 || '') + ' ' + String(a.mp2 || '');
      valB = String(b.mp1 || '') + ' ' + String(b.mp2 || '');
      return factor * valA.localeCompare(valB);
    } else if (sortCol === 'hm') {
      const hmA = parseFloat(a.hmStart || a.hmEnd || 0) || 0;
      const hmB = parseFloat(b.hmStart || b.hmEnd || 0) || 0;
      return factor * (hmA - hmB);
    } else if (sortCol === 'realisasi') {
      const tA = (a.jobDate || '') + ' ' + (a.jamRealisasi || '');
      const tB = (b.jobDate || '') + ' ' + (b.jamRealisasi || '');
      return factor * tA.localeCompare(tB);
    } else if (sortCol === 'ceklist') {
      const numA = a.isChecklistDone ? 1 : 0;
      const numB = b.isChecklistDone ? 1 : 0;
      return factor * (numA - numB);
    }

    // Default: tanggal & unit
    if (a.jobDate !== b.jobDate) return factor * String(a.jobDate).localeCompare(String(b.jobDate));
    return factor * String(a.jobUnit).localeCompare(String(b.jobUnit));
  });

  // Hitung KPI
  const totalJobsCount = comparedList.length;
  const doneCount = comparedList.filter(item => item.isChecklistDone).length;
  const pendingCount = totalJobsCount - doneCount;
  const complianceRate = totalJobsCount > 0 ? Math.round((doneCount / totalJobsCount) * 100) : 0;

  const kpiTotal = document.getElementById('wash-kpi-total-jobs');
  const kpiDone = document.getElementById('wash-kpi-done-count');
  const kpiPending = document.getElementById('wash-kpi-pending-count');
  const kpiRate = document.getElementById('wash-kpi-compliance-rate');
  if (kpiTotal) kpiTotal.textContent = totalJobsCount;
  if (kpiDone) kpiDone.textContent = doneCount;
  if (kpiPending) kpiPending.textContent = pendingCount;
  if (kpiRate) kpiRate.textContent = `${complianceRate}%`;

  // Paginasi
  const totalRows = searchFiltered.length;
  const pageSize = state.washChecklistPageSize || 100;
  const totalPages = Math.ceil(totalRows / pageSize) || 1;
  if (state.washChecklistPage > totalPages) state.washChecklistPage = totalPages;
  if (state.washChecklistPage < 1) state.washChecklistPage = 1;

  const startIdx = (state.washChecklistPage - 1) * pageSize;
  const pageItems = searchFiltered.slice(startIdx, startIdx + pageSize);

  if (infoEl) {
    infoEl.textContent = `Menampilkan ${totalRows === 0 ? 0 : startIdx + 1} - ${Math.min(startIdx + pageSize, totalRows)} dari ${totalRows} data`;
  }

  // RENDER DESKTOP (10 KOLOM - SIMETRIS DENGAN RIWAYAT SELESAI: SEMUA UKURAN KECIL, TIDAK ADA BOLD)
  if (tbDesktop) {
    tbDesktop.innerHTML = '';
    if (pageItems.length === 0) {
      tbDesktop.innerHTML = '<tr><td colspan="10" class="py-8 text-center text-slate-400 italic text-[8.5px] md:text-[9px]">Tidak ada data pekerjaan yang sesuai dengan filter.</td></tr>';
    } else {
      const desktopFrag = document.createDocumentFragment();
      pageItems.forEach((item) => {
        const j = item.job;
        const jobId = j.id || j.job_id || j.no_id || j.noId || '';
        const standardNoId = (typeof getStandardJobNoId === 'function') ? getStandardJobNoId(j) : (j.noId || j.no_id || jobId);
        const unit = item.jobUnit || '-';
        const isReq = item.isReq;
        const round = item.jobRound;
        const shiftNum = item.jobShift;
        const cluster = j.cluster || '-';
        const lokasi = j.lokasi || '-';
        const armada = item.finalArmada || '-';
        const tglRealisasi = item.jobDate || '-';
        const jamRealisasi = item.jamRealisasi;
        const hmDisplay = item.hmDisplay;

        let typeBadge = '';
        if (isReq) {
          typeBadge = '<span class="px-1.5 py-0.5 rounded text-[8px] md:text-[8.5px] font-medium bg-purple-50 text-purple-700 border border-purple-200">Request</span>';
        } else {
          typeBadge = `<span class="px-1.5 py-0.5 rounded text-[8px] md:text-[8.5px] font-medium ${round === 2 ? 'bg-amber-50 text-amber-800 border border-amber-200' : 'bg-emerald-50 text-emerald-800 border border-emerald-200'}">Schedule W${round}</span>`;
        }

        const checklistBadge = item.isChecklistDone
          ? `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[8px] md:text-[8.5px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200 shadow-2xs">
           <svg class="w-2.5 h-2.5 text-emerald-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"></path></svg>
           Sudah
         </span>`
          : `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[8px] md:text-[8.5px] font-medium bg-rose-50 text-rose-700 border border-rose-200 shadow-2xs">
           <svg class="w-2.5 h-2.5 text-rose-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path></svg>
           Belum
         </span>`;

        // Render Personil: MP 1 & MP 2 saja, tanpa opt, font kecil dan tidak bold
        let personilHtml = '<span class="text-slate-300 text-[8.5px]">-</span>';
        if (item.mp1 !== '-' && item.mp2 !== '-') {
          personilHtml = `
        <div class="font-medium text-slate-700 text-[8px] md:text-[8.5px] leading-tight truncate">${item.mp1}</div>
        <div class="font-medium text-slate-500 text-[8px] md:text-[8.5px] leading-tight mt-0.5 truncate">${item.mp2}</div>
      `;
        } else if (item.mp1 !== '-') {
          personilHtml = `<div class="font-medium text-slate-700 text-[8px] md:text-[8.5px] leading-tight truncate">${item.mp1}</div>`;
        } else if (item.mp2 !== '-') {
          personilHtml = `<div class="font-medium text-slate-700 text-[8px] md:text-[8.5px] leading-tight truncate">${item.mp2}</div>`;
        }

        const tr = document.createElement('tr');
        tr.className = 'hover:bg-slate-50/80 transition align-middle text-slate-700';
        tr.innerHTML = `
      <!-- 1. NO ID (Font Kecil Sesuai Riwayat Selesai) -->
      <td class="py-2 px-1.5 md:py-2.5 md:px-2 text-left align-middle font-mono font-medium text-[8px] lg:text-[8.5px] text-slate-700 select-all tracking-tight leading-tight whitespace-nowrap">
        <button type="button" onclick="openJobDetailModal('${jobId}')" class="text-left font-mono font-medium text-[8px] lg:text-[8.5px] text-slate-700 select-all tracking-tight leading-tight cursor-pointer hover:text-cyan-700" title="Klik untuk lihat detail">
          ${(typeof formatJobNoIdDesktopHtml === 'function') ? formatJobNoIdDesktopHtml(standardNoId) : standardNoId}
        </button>
      </td>

      <!-- 2. TYPE JOB (Font Kecil, Tidak Bold) -->
      <td class="py-2 px-1 text-left align-middle whitespace-nowrap">${typeBadge}</td>

      <!-- 3. SHIFT (Font Kecil, Tidak Bold) -->
      <td class="py-2 px-1 text-center align-middle whitespace-nowrap">
        <span class="font-medium text-[8px] md:text-[8.5px] ${shiftNum === 2 ? 'text-purple-700' : 'text-blue-700'}">Shift ${shiftNum}</span>
      </td>

      <!-- 4. NO UNIT (Font Kecil Sesuai Riwayat Selesai, Tidak Bold, Tidak Ada Link Icon) -->
      <td class="py-2 px-1.5 md:py-2.5 md:px-2 text-left align-middle break-words whitespace-nowrap">
        <button type="button" onclick="openJobDetailModal('${jobId}')" class="font-medium text-slate-900 font-mono hover:text-cyan-700 text-left cursor-pointer text-[8.5px] md:text-[9px] leading-snug tracking-wide block w-full" title="Klik untuk cek detail unit">
          ${unit}
        </button>
      </td>

      <!-- 5. CLUSTER & LOKASI (Font Kecil, Tidak Bold) -->
      <td class="py-2 px-1.5 md:py-2.5 md:px-2 text-left align-middle break-words">
        <div class="font-medium text-slate-800 text-[8.5px] leading-tight text-left">${(typeof formatClusterLabel === 'function') ? formatClusterLabel(cluster) : cluster}</div>
        <div class="text-[8px] text-slate-400 uppercase mt-0.5 block leading-tight text-left truncate max-w-[130px]">${lokasi}</div>
      </td>

      <!-- 6. ARMADA (Font Kecil, Tidak Bold) -->
      <td class="py-2 px-1.5 md:py-2.5 md:px-2 text-left align-middle font-mono font-medium text-[8.5px] text-slate-700 whitespace-nowrap">${armada}</td>

      <!-- 7. PERSONIL (MP 1 & MP 2 Saja, Font Kecil, Tidak Bold) -->
      <td class="py-2 px-1.5 md:py-2.5 md:px-2 text-left align-middle break-words text-[8.5px]">${personilHtml}</td>

      <!-- 8. HM (Start & End, Font Kecil, Tidak Bold) -->
      <td class="py-2 px-1.5 md:py-2.5 md:px-2 text-left align-middle font-mono font-medium text-[8px] md:text-[8.5px] text-slate-700 whitespace-nowrap">${hmDisplay}</td>

      <!-- 9. REALISASI (Tanpa Status Achieved, Jam di Bawah Tanggal, Font Kecil, Tidak Bold) -->
      <td class="py-2 px-1.5 md:py-2.5 md:px-2 text-left align-middle whitespace-nowrap">
        <div class="font-mono text-[8.5px] font-medium text-slate-800 leading-tight">${formatWashDateDDMMYYYY(tglRealisasi)}</div>
        <div class="font-mono text-[8px] text-slate-500 mt-0.5 leading-tight">${jamRealisasi}</div>
      </td>

      <!-- 10. CEKLIST (Badge Kecil, Font Medium) -->
      <td class="py-2 px-1.5 md:py-2.5 md:px-2 text-center align-middle whitespace-nowrap">${checklistBadge}</td>
    `;
        desktopFrag.appendChild(tr);
      });
      tbDesktop.appendChild(desktopFrag);
    }
  }

  // RENDER MOBILE (6 KOLOM - SEMUA UKURAN KECIL, TIDAK ADA BOLD)
  if (tbMobile) {
    tbMobile.innerHTML = '';
    if (pageItems.length === 0) {
      tbMobile.innerHTML = '<tr><td colspan="6" class="py-8 text-center text-slate-400 italic text-[8.5px]">Tidak ada data.</td></tr>';
    } else {
      const mobileFrag = document.createDocumentFragment();
      pageItems.forEach((item) => {
        const j = item.job;
        const jobId = j.id || j.job_id || j.no_id || j.noId || '';
        const unit = item.jobUnit || '-';
        const isReq = item.isReq;
        const round = item.jobRound;
        const cluster = j.cluster || '-';
        const lokasi = j.lokasi || '-';
        const armada = item.finalArmada || '-';
        const tglRealisasi = item.jobDate || '-';
        const jamRealisasi = item.jamRealisasi;

        let typeBadge = '';
        if (isReq) {
          typeBadge = '<span class="px-1.5 py-0.5 rounded text-[8px] font-medium bg-purple-50 text-purple-700 border border-purple-200">REQ</span>';
        } else {
          typeBadge = `<span class="px-1.5 py-0.5 rounded text-[8px] font-medium ${round === 2 ? 'bg-amber-50 text-amber-800 border border-amber-200' : 'bg-emerald-50 text-emerald-800 border border-emerald-200'}">W${round}</span>`;
        }

        const checklistBadge = item.isChecklistDone
          ? `<span class="inline-flex items-center px-1.5 py-0.5 rounded-full text-[8px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">Sudah</span>`
          : `<span class="inline-flex items-center px-1.5 py-0.5 rounded-full text-[8px] font-medium bg-rose-50 text-rose-700 border border-rose-200">Belum</span>`;

        const tr = document.createElement('tr');
        tr.className = 'hover:bg-slate-50 transition align-middle text-slate-700';
        tr.innerHTML = `
      <!-- 1. TYPE JOB -->
      <td class="py-2 px-1 text-left align-middle whitespace-nowrap">${typeBadge}</td>

      <!-- 2. NO UNIT (Font Kecil Sesuai Riwayat Selesai, Tidak Bold) -->
      <td class="py-2 px-1.5 text-left align-middle whitespace-nowrap">
        <button type="button" onclick="openJobDetailModal('${jobId}')" class="font-medium text-slate-900 font-mono hover:text-cyan-700 text-left cursor-pointer text-[8.5px] leading-snug">
          ${unit}
        </button>
      </td>

      <!-- 3. CLUSTER & LOKASI -->
      <td class="py-2 px-1 text-left align-middle break-words">
        <div class="font-medium text-[8.5px] text-slate-800 leading-tight">${(typeof formatClusterLabel === 'function') ? formatClusterLabel(cluster) : cluster}</div>
        <div class="text-[8px] text-slate-400 uppercase truncate max-w-[80px] mt-0.5 leading-tight">${lokasi}</div>
      </td>

      <!-- 4. ARMADA -->
      <td class="py-2 px-1 font-mono text-[8px] font-medium text-slate-700 whitespace-nowrap text-left align-middle">${armada}</td>

      <!-- 5. REALISASI (Tanpa Status Achieved, Jam di Bawah Tanggal) -->
      <td class="py-2 px-1 whitespace-nowrap text-left align-middle">
        <div class="font-mono text-[8.5px] font-medium text-slate-800 leading-tight">${formatWashDateDDMMYYYY(tglRealisasi)}</div>
        <div class="font-mono text-[8px] text-slate-500 mt-0.5 leading-tight">${jamRealisasi}</div>
      </td>

      <!-- 6. CEKLIST -->
      <td class="py-2 px-1 text-center align-middle whitespace-nowrap">${checklistBadge}</td>
    `;
        mobileFrag.appendChild(tr);
      });
      tbMobile.appendChild(mobileFrag);
    }
  }

  // Render pagination buttons
  if (paginationControls) {
    paginationControls.innerHTML = `
  <button type="button" onclick="goToWashChecklistPage(${state.washChecklistPage - 1})" ${state.washChecklistPage <= 1 ? 'disabled' : ''}
    class="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed font-medium text-xs text-slate-600 cursor-pointer">
    Prev
  </button>
  <span class="px-2 font-bold text-slate-700">${state.washChecklistPage} / ${totalPages}</span>
  <button type="button" onclick="goToWashChecklistPage(${state.washChecklistPage + 1})" ${state.washChecklistPage >= totalPages ? 'disabled' : ''}
    class="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed font-medium text-xs text-slate-600 cursor-pointer">
    Next
  </button>
`;
  }
}

function renderWashChecklistTab() {
  const isAdmin = isAdminOrPlanner();
  if (!isAdmin) {
    state.washChecklistSubtab = 'monitor';
  }
  switchWashChecklistSubtab(state.washChecklistSubtab || 'monitor');
}

window.switchWashChecklistSubtab = switchWashChecklistSubtab;
window.setWashChecklistFilterToday = setWashChecklistFilterToday;
window.handleWashChecklistFilterChange = handleWashChecklistFilterChange;
window.handleWashChecklistSearchInput = handleWashChecklistSearchInput;
window.clearWashChecklistSearch = clearWashChecklistSearch;
window.refreshWashChecklistData = refreshWashChecklistData;
window.sortWashChecklistBy = sortWashChecklistBy;
window.updateWashChecklistSortIcons = updateWashChecklistSortIcons;
window.renderWashChecklistSkeleton = renderWashChecklistSkeleton;
window.loadWashingChecklistsFromSupabase = loadWashingChecklistsFromSupabase;
window.handleRealtimeWashingChecklistChange = handleRealtimeWashingChecklistChange;
window.handleWashChecklistExcelUpload = handleWashChecklistExcelUpload;
window.renderWashChecklistPreviewTable = renderWashChecklistPreviewTable;
window.handleWashChecklistPreviewSearch = handleWashChecklistPreviewSearch;
window.changeWashChecklistUploadPage = changeWashChecklistUploadPage;
window.toggleSelectWashChecklistPreview = toggleSelectWashChecklistPreview;
window.toggleSelectAllWashChecklistPreview = toggleSelectAllWashChecklistPreview;
window.deleteWashChecklistPreviewRow = deleteWashChecklistPreviewRow;
window.bulkDeleteWashChecklistPreviewRows = bulkDeleteWashChecklistPreviewRows;
window.clearWashChecklistPreview = clearWashChecklistPreview;
window.saveWashChecklistToSupabase = saveWashChecklistToSupabase;
window.changeWashChecklistPageSize = changeWashChecklistPageSize;
window.goToWashChecklistPage = goToWashChecklistPage;
window.renderWashChecklistMonitorTable = renderWashChecklistMonitorTable;

// ============================================================================
// MODUL DATA CEKLIST WASHING (DATABASE ARCHIVE VIEW & MANAGEMENT)
// ============================================================================

function initWashChecklistDataFilters() {
  const today = (typeof getEffectiveTodayString === 'function') ? getEffectiveTodayString() : new Date().toISOString().split('T')[0];
  if (state.washChecklistDataFilterStartDate === undefined) state.washChecklistDataFilterStartDate = state.washChecklistFilterStartDate || today;
  if (state.washChecklistDataFilterEndDate === undefined) state.washChecklistDataFilterEndDate = state.washChecklistFilterEndDate || today;
  if (!state.washChecklistDataPage) state.washChecklistDataPage = 1;
  if (!state.washChecklistDataPageSize) state.washChecklistDataPageSize = 100;

  const startInp = document.getElementById('wash-data-filter-start-date');
  const endInp = document.getElementById('wash-data-filter-end-date');
  const shiftSel = document.getElementById('wash-data-filter-shift');
  const remarkSel = document.getElementById('wash-data-filter-remark');

  if (startInp && state.washChecklistDataFilterStartDate !== undefined) startInp.value = state.washChecklistDataFilterStartDate;
  if (endInp && state.washChecklistDataFilterEndDate !== undefined) endInp.value = state.washChecklistDataFilterEndDate;
  if (shiftSel && state.washChecklistDataFilterShift) shiftSel.value = state.washChecklistDataFilterShift;
  if (remarkSel && state.washChecklistDataFilterRemark) remarkSel.value = state.washChecklistDataFilterRemark;
}

function handleWashChecklistDataFilterChange() {
  const startInp = document.getElementById('wash-data-filter-start-date');
  const endInp = document.getElementById('wash-data-filter-end-date');
  const shiftSel = document.getElementById('wash-data-filter-shift');
  const remarkSel = document.getElementById('wash-data-filter-remark');

  if (startInp) state.washChecklistDataFilterStartDate = startInp.value;
  if (endInp) state.washChecklistDataFilterEndDate = endInp.value;
  if (shiftSel) state.washChecklistDataFilterShift = shiftSel.value;
  if (remarkSel) state.washChecklistDataFilterRemark = remarkSel.value;

  state.washChecklistDataPage = 1;

  // On-demand fetch sesuai rentang tanggal yang dipilih (gunakan cache cakupan jika sudah dimuat)
  loadWashingChecklistsFromSupabase(false, state.washChecklistDataFilterStartDate, state.washChecklistDataFilterEndDate).then(() => {
    renderWashChecklistDataTable();
  });
}

function setWashChecklistDataFilterToday() {
  triggerHaptic(8);
  const today = (typeof getEffectiveTodayString === 'function') ? getEffectiveTodayString() : new Date().toISOString().split('T')[0];
  state.washChecklistDataFilterStartDate = today;
  state.washChecklistDataFilterEndDate = today;

  const startInp = document.getElementById('wash-data-filter-start-date');
  const endInp = document.getElementById('wash-data-filter-end-date');
  if (startInp) startInp.value = today;
  if (endInp) endInp.value = today;

  state.washChecklistDataPage = 1;
  loadWashingChecklistsFromSupabase(false, today, today).then(() => {
    renderWashChecklistDataTable();
  });
}

function setWashChecklistDataFilterThisMonth() {
  triggerHaptic(8);
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const firstDay = `${year}-${month}-01`;
  const today = (typeof getEffectiveTodayString === 'function') ? getEffectiveTodayString() : now.toISOString().split('T')[0];

  state.washChecklistDataFilterStartDate = firstDay;
  state.washChecklistDataFilterEndDate = today;

  const startInp = document.getElementById('wash-data-filter-start-date');
  const endInp = document.getElementById('wash-data-filter-end-date');
  if (startInp) startInp.value = firstDay;
  if (endInp) endInp.value = today;

  state.washChecklistDataPage = 1;
  loadWashingChecklistsFromSupabase(false, firstDay, today).then(() => {
    renderWashChecklistDataTable();
  });
}

function setWashChecklistDataFilterAll() {
  triggerHaptic(8);
  state.washChecklistDataFilterStartDate = '';
  state.washChecklistDataFilterEndDate = '';

  const startInp = document.getElementById('wash-data-filter-start-date');
  const endInp = document.getElementById('wash-data-filter-end-date');
  if (startInp) startInp.value = '';
  if (endInp) endInp.value = '';

  state.washChecklistDataPage = 1;
  loadWashingChecklistsFromSupabase(false, '', '').then(() => {
    renderWashChecklistDataTable();
  });
}

function handleWashChecklistDataSearch() {
  const inp = document.getElementById('wash-data-search-input');
  const clearBtn = document.getElementById('wash-data-search-clear-btn');
  const val = (inp?.value || '').trim();
  state.washChecklistDataSearchTerm = val;
  if (clearBtn) {
    if (val) clearBtn.classList.remove('hidden');
    else clearBtn.classList.add('hidden');
  }
  state.washChecklistDataPage = 1;
  renderWashChecklistDataTable();
}

function clearWashChecklistDataSearch() {
  const inp = document.getElementById('wash-data-search-input');
  const clearBtn = document.getElementById('wash-data-search-clear-btn');
  if (inp) inp.value = '';
  if (clearBtn) clearBtn.classList.add('hidden');
  state.washChecklistDataSearchTerm = '';
  state.washChecklistDataPage = 1;
  renderWashChecklistDataTable();
}

function changeWashChecklistDataPageSize(val) {
  state.washChecklistDataPageSize = (val === 'ALL') ? 99999 : (parseInt(val, 10) || 100);
  state.washChecklistDataPage = 1;
  renderWashChecklistDataTable();
}

function goToWashChecklistDataPage(page) {
  state.washChecklistDataPage = page;
  renderWashChecklistDataTable();
}

function toggleSelectWashChecklistData(id, isChecked) {
  if (!state.selectedWashChecklistDataIds) state.selectedWashChecklistDataIds = new Set();
  if (isChecked) state.selectedWashChecklistDataIds.add(String(id));
  else state.selectedWashChecklistDataIds.delete(String(id));

  const selCountSpan = document.getElementById('wash-data-selected-count');
  const btnBulkDelete = document.getElementById('wash-data-btn-bulk-delete');
  const count = state.selectedWashChecklistDataIds.size;
  if (selCountSpan) selCountSpan.textContent = count;
  if (btnBulkDelete) {
    if (count > 0) {
      btnBulkDelete.disabled = false;
      btnBulkDelete.classList.remove('opacity-50', 'cursor-not-allowed', 'hidden');
    } else {
      btnBulkDelete.disabled = true;
      btnBulkDelete.classList.add('opacity-50', 'cursor-not-allowed', 'hidden');
    }
  }
}

function toggleSelectAllWashChecklistData(isChecked) {
  if (!state.selectedWashChecklistDataIds) state.selectedWashChecklistDataIds = new Set();
  const list = state._lastFilteredWashChecklistData || [];
  if (isChecked) {
    list.forEach(r => state.selectedWashChecklistDataIds.add(String(r.id)));
  } else {
    state.selectedWashChecklistDataIds.clear();
  }

  const selCountSpan = document.getElementById('wash-data-selected-count');
  const btnBulkDelete = document.getElementById('wash-data-btn-bulk-delete');
  const count = state.selectedWashChecklistDataIds.size;
  if (selCountSpan) selCountSpan.textContent = count;
  if (btnBulkDelete) {
    if (count > 0) {
      btnBulkDelete.disabled = false;
      btnBulkDelete.classList.remove('opacity-50', 'cursor-not-allowed', 'hidden');
    } else {
      btnBulkDelete.disabled = true;
      btnBulkDelete.classList.add('opacity-50', 'cursor-not-allowed', 'hidden');
    }
  }
  renderWashChecklistDataTable();
}

function refreshWashChecklistDataArchive() {
  triggerHaptic(10);
  const tbody = document.getElementById('wash-checklist-data-tbody');
  if (tbody) tbody.innerHTML = '<tr><td colspan="12" class="py-8 text-center text-slate-400 italic text-[8.5px]">Memuat data ceklist dari database Supabase...</td></tr>';

  loadWashingChecklistsFromSupabase(true).then(() => {
    showToast('Data ceklist berhasil dimuat ulang dari Supabase!', 'success');
    renderWashChecklistDataTable();
  }).catch(err => {
    console.error('[Refresh Wash Checklist Archive Error]', err);
    showToast('Gagal memuat data: ' + err.message, 'error');
    renderWashChecklistDataTable();
  });
}

function renderWashChecklistDataTable() {
  const tbody = document.getElementById('wash-checklist-data-tbody');
  const infoEl = document.getElementById('wash-data-pagination-info');
  const paginationControls = document.getElementById('wash-data-pagination-controls');

  if (!tbody) return;

  initWashChecklistDataFilters();

  const startDate = state.washChecklistDataFilterStartDate;
  const endDate = state.washChecklistDataFilterEndDate || startDate;
  const shiftFilter = state.washChecklistDataFilterShift || 'ALL';
  const remarkFilter = state.washChecklistDataFilterRemark || 'ALL';
  const searchTerm = (state.washChecklistDataSearchTerm || '').toLowerCase().trim();

  const list = state.washingChecklists || [];

  // 1. Filter Tanggal, Shift, Remark
  const filtered = list.filter(r => {
    const rowDate = r.date || '';
    if (startDate && rowDate < startDate) return false;
    if (endDate && rowDate > endDate) return false;

    if (shiftFilter !== 'ALL') {
      const rowShift = determineShiftFromRawAndStartTime(r.shift, r.start_time);
      if (String(rowShift) !== shiftFilter) return false;
    }

    if (remarkFilter !== 'ALL') {
      const remarkCat = classifyWashChecklistRemark(r.remark);
      if (remarkFilter === 'daily' && remarkCat !== 'daily') return false;
      if (remarkFilter === 'request' && remarkCat !== 'request' && remarkCat !== 'service') return false;
      if (remarkFilter === 'request_only' && remarkCat !== 'request') return false;
      if (remarkFilter === 'service' && remarkCat !== 'service') return false;
    }

    return true;
  });

  // 2. Filter Search Term
  let searchFiltered = filtered;
  if (searchTerm) {
    searchFiltered = filtered.filter(r => {
      const cn = String(r.cn || '').toLowerCase();
      const wt = String(r.wt || '').toLowerCase();
      const hm = String(r.hm || '').toLowerCase();
      const rem = String(r.remark || '').toLowerCase();
      const sTime = String(r.start_time || '').toLowerCase();
      return cn.includes(searchTerm) || wt.includes(searchTerm) || hm.includes(searchTerm) || rem.includes(searchTerm) || sTime.includes(searchTerm);
    });
  }

  // Simpan hasil filter untuk bulk action
  state._lastFilteredWashChecklistData = searchFiltered;

  // 3. Sort: Tanggal desc, ID desc
  searchFiltered.sort((a, b) => {
    if (a.date !== b.date) return String(b.date || '').localeCompare(String(a.date || ''));
    return Number(b.id || 0) - Number(a.id || 0);
  });

  // 4. Paginasi
  state.washChecklistDataPage = Math.max(1, parseInt(state.washChecklistDataPage, 10) || 1);
  const totalRows = searchFiltered.length;
  const pageSize = (state.washChecklistDataPageSize === 'ALL') ? 999999 : (parseInt(state.washChecklistDataPageSize, 10) || 100);
  const totalPages = Math.max(1, Math.ceil(totalRows / pageSize));
  if (state.washChecklistDataPage > totalPages) state.washChecklistDataPage = totalPages;

  const startIdx = (state.washChecklistDataPage - 1) * pageSize;
  const pageItems = searchFiltered.slice(startIdx, startIdx + pageSize);

  if (infoEl) {
    const endIdx = Math.min(startIdx + pageItems.length, totalRows);
    infoEl.textContent = `Menampilkan ${totalRows === 0 ? 0 : startIdx + 1} - ${endIdx} dari ${totalRows} data ceklist`;
  }

  const isAdmin = isAdminOrPlanner();

  tbody.innerHTML = '';
  if (pageItems.length === 0) {
    tbody.innerHTML = '<tr><td colspan="12" class="py-8 text-center text-slate-400 italic text-[8.5px]">Tidak ada data ceklist untuk periode filter ini.</td></tr>';
    if (paginationControls) paginationControls.innerHTML = '';
    return;
  }

  const dataFrag = document.createDocumentFragment();
  pageItems.forEach((r, idx) => {
    const isSelected = state.selectedWashChecklistDataIds?.has(String(r.id));
    const effectiveShift = determineShiftFromRawAndStartTime(r.shift, r.start_time);
    const remarkCat = classifyWashChecklistRemark(r.remark);
    const isReq = (remarkCat === 'request' || remarkCat === 'service');
    const estRound = isReq ? 0 : determineWashingRoundFromStartTime(r.start_time, effectiveShift);

    let remarkBadge = '<span class="px-1.5 py-0.5 rounded text-[8px] font-medium bg-blue-50 text-blue-700 border border-blue-200">Daily</span>';
    if (remarkCat === 'service') {
      remarkBadge = '<span class="px-1.5 py-0.5 rounded text-[8px] font-medium bg-indigo-50 text-indigo-700 border border-indigo-200">Service (Request)</span>';
    } else if (remarkCat === 'request') {
      remarkBadge = '<span class="px-1.5 py-0.5 rounded text-[8px] font-medium bg-purple-50 text-purple-700 border border-purple-200">Request</span>';
    }

    const roundBadge = isReq
      ? '<span class="text-slate-300 text-[8px]">-</span>'
      : `<span class="px-1.5 py-0.5 rounded text-[8px] font-medium ${estRound === 2 ? 'bg-amber-50 text-amber-800 border border-amber-200' : 'bg-emerald-50 text-emerald-800 border border-emerald-200'}">W${estRound}</span>`;

    const tr = document.createElement('tr');
    tr.className = 'hover:bg-slate-50/80 transition align-middle text-slate-700 ' + (isSelected ? 'bg-rose-50/50' : '');
    tr.innerHTML = `
  <td class="py-2 px-2 text-center align-middle">
    <input type="checkbox" ${isSelected ? 'checked' : ''} onchange="toggleSelectWashChecklistData('${r.id}', this.checked)"
      class="rounded border-slate-300 text-brand-600 focus:ring-brand-500 cursor-pointer">
  </td>
  <td class="py-2 px-2 text-center font-mono text-[8px] md:text-[8.5px] text-slate-400">${startIdx + idx + 1}</td>
  <td class="py-2 px-2 font-mono text-[8.5px] font-medium text-slate-800 whitespace-nowrap">${formatWashDateDDMMYYYY(r.date)}</td>
  <td class="py-2 px-2 font-mono text-[8.5px] font-medium text-slate-900 whitespace-nowrap">${r.cn || '-'}</td>
  <td class="py-2 px-2 font-mono text-[8.5px] font-medium text-slate-600 whitespace-nowrap">${r.hm || '-'}</td>
  <td class="py-2 px-1.5 text-center font-medium text-[8px] md:text-[8.5px] ${effectiveShift === 2 ? 'text-purple-700' : 'text-blue-700'} whitespace-nowrap">Shift ${effectiveShift}</td>
  <td class="py-2 px-2 font-mono text-[8.5px] font-medium text-slate-700 whitespace-nowrap">${r.wt || '-'}</td>
  <td class="py-2 px-2 whitespace-nowrap">${remarkBadge}</td>
  <td class="py-2 px-2 font-mono text-[8px] md:text-[8.5px] text-slate-600 whitespace-nowrap">${r.start_time || '-'}</td>
  <td class="py-2 px-2 font-mono text-[8px] md:text-[8.5px] text-slate-600 whitespace-nowrap">${r.end_time || '-'}</td>
  <td class="py-2 px-2 text-center whitespace-nowrap">${roundBadge}</td>
  <td class="py-2 px-2 text-center whitespace-nowrap">
    ${isAdmin ? `
      <button type="button" onclick="deleteSingleWashingChecklistRow('${r.id}')" title="Hapus data ceklist ini dari Supabase"
        class="p-1 rounded-lg hover:bg-rose-50 text-slate-400 hover:text-rose-600 transition cursor-pointer">
        <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
        </svg>
      </button>
    ` : '<span class="text-slate-300 text-xs">-</span>'}
  </td>
`;
    dataFrag.appendChild(tr);
  });
  tbody.appendChild(dataFrag);

  // Render pagination buttons
  if (paginationControls) {
    paginationControls.innerHTML = `
  <button type="button" onclick="goToWashChecklistDataPage(${state.washChecklistDataPage - 1})" ${state.washChecklistDataPage <= 1 ? 'disabled' : ''}
    class="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed font-medium text-xs text-slate-600 cursor-pointer">
    Prev
  </button>
  <span class="px-2 font-bold text-slate-700 text-xs">${state.washChecklistDataPage} / ${totalPages}</span>
  <button type="button" onclick="goToWashChecklistDataPage(${state.washChecklistDataPage + 1})" ${state.washChecklistDataPage >= totalPages ? 'disabled' : ''}
    class="px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed font-medium text-xs text-slate-600 cursor-pointer">
    Next
  </button>
`;
  }
}

async function deleteSingleWashingChecklistRow(id) {
  if (!id) return;
  triggerHaptic(10);
  if (!confirm('Hapus baris data ceklist ini dari database Supabase?')) return;

  try {
    if (state.supabaseClient) {
      const { error } = await state.supabaseClient
        .from('washing_checklists')
        .delete()
        .eq('id', id);
      if (error) throw error;
    }

    state.washingChecklists = (state.washingChecklists || []).filter(r => String(r.id) !== String(id));
    if (window.globalDataCache) {
      window.globalDataCache.washingChecklists = state.washingChecklists;
    }
    if (state.selectedWashChecklistDataIds) {
      state.selectedWashChecklistDataIds.delete(String(id));
    }
    emitWashChecklistBroadcast('DELETE_ONE', { id: String(id) });

    showToast('Baris data ceklist berhasil dihapus dari database!', 'success');
    renderWashChecklistDataTable();
    renderWashChecklistMonitorTable();
  } catch (err) {
    console.error('[deleteSingleWashingChecklistRow Error]', err);
    showToast('Gagal menghapus data: ' + err.message, 'error');
  }
}

async function bulkDeleteWashingChecklistData() {
  if (typeof isAdminOrPlanner === 'function' && !isAdminOrPlanner()) {
    showToast('Akses ditolak: Hanya Admin/Planner yang dapat menghapus data ceklist.', 'warning');
    return;
  }
  const ids = Array.from(state.selectedWashChecklistDataIds || []);
  if (ids.length === 0) return;
  triggerHaptic(10);
  if (!confirm(`Hapus ${ids.length} baris data ceklist terpilih dari database Supabase?`)) return;

  try {
    if (state.supabaseClient) {
      const { error } = await state.supabaseClient
        .from('washing_checklists')
        .delete()
        .in('id', ids);
      if (error) throw error;
    }

    const setIds = new Set(ids);
    state.washingChecklists = (state.washingChecklists || []).filter(r => !setIds.has(String(r.id)));
    if (window.globalDataCache) {
      window.globalDataCache.washingChecklists = state.washingChecklists;
    }
    state.selectedWashChecklistDataIds.clear();
    emitWashChecklistBroadcast('DELETE_BULK', { ids: ids.map(String) });

    const selCountSpan = document.getElementById('wash-data-selected-count');
    const btnBulkDelete = document.getElementById('wash-data-btn-bulk-delete');
    if (selCountSpan) selCountSpan.textContent = '0';
    if (btnBulkDelete) btnBulkDelete.classList.add('hidden');

    const selectAll = document.getElementById('wash-data-select-all');
    if (selectAll) selectAll.checked = false;

    showToast(`Berhasil menghapus ${ids.length} baris data ceklist dari database!`, 'success');
    renderWashChecklistDataTable();
    renderWashChecklistMonitorTable();
  } catch (err) {
    console.error('[bulkDeleteWashingChecklistData Error]', err);
    showToast('Gagal menghapus data: ' + err.message, 'error');
  }
}

function exportWashingChecklistsToExcel() {
  const list = state._lastFilteredWashChecklistData || state.washingChecklists || [];
  if (list.length === 0) {
    showToast('Tidak ada data ceklist untuk diunduh!', 'warning');
    return;
  }

  if (typeof XLSX === 'undefined') {
    showToast('Library XLSX belum siap!', 'error');
    return;
  }

  triggerHaptic(8);
  const rows = list.map((r, i) => {
    const s = determineShiftFromRawAndStartTime(r.shift, r.start_time);
    const isReq = isWashChecklistRequestType(r.remark);
    return {
      'NO': i + 1,
      'DATE': r.date || '',
      'CN': r.cn || '',
      'HM': r.hm || '',
      'SHIFT': s,
      'WT': r.wt || '',
      'REMARK': r.remark || '',
      'START': r.start_time || '',
      'END': r.end_time || '',
      'ROUND': isReq ? '-' : determineWashingRoundFromStartTime(r.start_time, s)
    };
  });

  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'DATA_CEKLIST');

  const startDate = state.washChecklistDataFilterStartDate || 'all';
  const endDate = state.washChecklistDataFilterEndDate || 'all';
  const filename = `Data_Ceklist_Washing_${startDate}_sd_${endDate}.xlsx`;

  XLSX.writeFile(wb, filename);
  showToast(`File ${filename} berhasil diunduh!`, 'success');
}


window.switchWashChecklistNestedTab = switchWashChecklistNestedTab;
window.initWashChecklistDataFilters = initWashChecklistDataFilters;
window.handleWashChecklistDataFilterChange = handleWashChecklistDataFilterChange;
window.setWashChecklistDataFilterToday = setWashChecklistDataFilterToday;
window.setWashChecklistDataFilterThisMonth = setWashChecklistDataFilterThisMonth;
window.setWashChecklistDataFilterAll = setWashChecklistDataFilterAll;
window.handleWashChecklistDataSearch = handleWashChecklistDataSearch;
window.clearWashChecklistDataSearch = clearWashChecklistDataSearch;
window.changeWashChecklistDataPageSize = changeWashChecklistDataPageSize;
window.goToWashChecklistDataPage = goToWashChecklistDataPage;
window.toggleSelectWashChecklistData = toggleSelectWashChecklistData;
window.toggleSelectAllWashChecklistData = toggleSelectAllWashChecklistData;
window.refreshWashChecklistDataArchive = refreshWashChecklistDataArchive;
window.renderWashChecklistDataTable = renderWashChecklistDataTable;
window.deleteSingleWashingChecklistRow = deleteSingleWashingChecklistRow;
window.bulkDeleteWashingChecklistData = bulkDeleteWashingChecklistData;
window.exportWashingChecklistsToExcel = exportWashingChecklistsToExcel;

window.renderWashChecklistTab = renderWashChecklistTab;


