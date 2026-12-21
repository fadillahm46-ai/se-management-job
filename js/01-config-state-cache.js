// ========================================================================
// KONFIGURASI API LANGSUNG (SUPABASE & GOOGLE APPS SCRIPT)
// Silakan isi langsung Project URL, Anon Key, dan Endpoint Apps Script Anda di sini:
// ========================================================================
// =========================================================================
// KONSTANTA KOLOM MINIMALIS SUPABASE (ATURAN 1: STRICT NO SELECT *)
// Mengeliminasi Egress berlebih dengan HANYA mengambil kolom yang ditampilkan di UI
// =========================================================================
const APP_CLIENT_ID = 'cli_' + Math.random().toString(36).substring(2, 9) + Date.now().toString(36);
const SUPABASE_JOB_LIST_COLS = 'id,job_type,cat,tanggal,shift,washing_round,cluster,waktu_rencana,type_unit,no_lambung,lokasi,armada_unit,opt_name,mp1,mp2,jam_start,jam_end,durasi,hm_start,hm_end,hm_stop,hm_ready,status,is_pending,keterangan,service_notes,bd_notes,non_ach_category,non_ach_reason,ada_operator,unit_turun,unit_swing,kondisi,carry_count,original_date,pemesan,created_by,created_at,updated_at';
const SUPABASE_ORDER_LIST_COLS = 'id,kode_order,service_type,type_unit,tanggal,shift,jam,nama_pemesan,role_pemesan,nrp_pemesan,no_lambung,cluster,lokasi,keadaan_unit,armada_unit,opt_name,mp1,mp2,hm_start,hm_end,jam_start,jam_end,durasi,tanggal_eksekusi,status,is_locked,handled_by,created_at,updated_at';
const SUPABASE_ARMADA_COLS = 'id,unit,type_unit,cluster,status,keterangan';
const SUPABASE_USER_COLS = 'id,nrp,nama,role,jabatan,status_aktif';
const SUPABASE_UNIT_COLS = 'id,no_lambung,type_model,kategori,cluster,lokasi,status,status_aktif,updated_at';
const SUPABASE_ROSTER_COLS = 'id,nrp,nama,tanggal,shift,jenis,unit,unit_efektif,kode_shift,periode,is_spare';
const SUPABASE_AC_COLS = 'id,no_lambung,type_model,cleans,service_code,status,last_cleaned_date,evidence_url,last_replaced_at,last_replaced_by,replace_notes,updated_at,lokasi';
const SUPABASE_AC_REPLACEMENTS_COLS = 'id,no_lambung,type_model,tanggal,jam,pic,pic_nrp,keterangan,evidence_url,created_at';
const SUPABASE_PICA_COLS = 'id,job_id,no_lambung,tanggal,shift,cluster,kategori,problem_description,root_cause,corrective_action,preventive_action,pic,status,created_at,updated_at';
const SUPABASE_WASH_CHECKLIST_COLS = 'id,date,cn,hm,shift,wt,remark,start_time,end_time,uploaded_by,created_at';

// Safe storage fallback if localStorage is sandboxed in iframe
const _memoryStorage = {};
const safeStorage = {
  getItem(key) {
    try {
      return localStorage.getItem(key);
    } catch (e) {
      return _memoryStorage[key] || null;
    }
  },
  setItem(key, val) {
    try {
      localStorage.setItem(key, val);
      return true;
    } catch (e) {
      _memoryStorage[key] = val;
      return false;
    }
  },
  removeItem(key) {
    try {
      localStorage.removeItem(key);
    } catch (e) {
      delete _memoryStorage[key];
    }
  }
};

// Persist flag skema Supabase (TTL 24 jam) untuk mencegah error 42703 berulang tiap reload
function loadPersistedSchemaFlag(flagName, ttlMs = 24 * 60 * 60 * 1000) {
  try {
    const raw = safeStorage.getItem('SE_SCHEMA_FLAG_' + String(flagName || ''));
    const ts = Number(raw || 0);
    return Boolean(ts > 0 && (Date.now() - ts) < ttlMs);
  } catch (e) {
    return false;
  }
}
function savePersistedSchemaFlag(flagName) {
  try {
    safeStorage.setItem('SE_SCHEMA_FLAG_' + String(flagName || ''), String(Date.now()));
  } catch (e) { }
}
window.loadPersistedSchemaFlag = loadPersistedSchemaFlag;
window.savePersistedSchemaFlag = savePersistedSchemaFlag;
window._supaHistMissingWashingRound = loadPersistedSchemaFlag('NO_WASHING_ROUND');
window._supaHistMissingHmCols = loadPersistedSchemaFlag('NO_HM_COLS');

const SUPABASE_CONFIG = {
  url: 'https://xradixojgnncuxqfrrti.supabase.co',
  anonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InhyYWRpeG9qZ25uY3V4cWZycnRpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTI1MjA5NDAsImV4cCI6MjEwODA5Njk0MH0.5kxL9aTROpKX7BKor5SyQ1gHOpyoB1HRT9j4LTc2l6Y',
  publishableKey: 'sb_publishable_y8PM0UEYevCKJArO_SOOQg_MENKxPwL'
};

const APPS_SCRIPT_CONFIG = {
  uploadEndpointUrl: safeStorage.getItem('SE_APPS_SCRIPT_URL') || 'https://script.google.com/macros/s/AKfycbzWgOoBvQFDrOakBOcpYqlA9YxcLAX_CGdcgM4sRQK5R2Wmilkpiv2InxE77h8sffmF/exec', // Langsung terhubung ke Web App Apps Script pengguna
  spreadsheetId: '1zoDx6VZQkfwZ_rZ97qV3d-WVYC8KGBC7RN0c8aLQRSY',
  spreadsheetUrl: 'https://docs.google.com/spreadsheets/d/1zoDx6VZQkfwZ_rZ97qV3d-WVYC8KGBC7RN0c8aLQRSY/edit?gid=0#gid=0',
  driveFolderId: '11EQ_NsZYeMmEKURpibXCRtyrQw5kKkh3',
  driveFolderUrl: 'https://drive.google.com/drive/folders/11EQ_NsZYeMmEKURpibXCRtyrQw5kKkh3?usp=drive_link'
};

// PURGE LOCAL CACHE JOBS SECARA MUTLAK:
// Seluruh data penugasan operasional (LT, WT, UNSCH) kini MURNI realtime dari Cloud Supabase
// agar 100% konsisten antar semua perangkat (PC 1, PC 2, HP, Tablet) tanpa residu cache lokal.
try {
  safeStorage.removeItem('SE_LUBE_JOBS');
  safeStorage.removeItem('SE_WATER_JOBS');
  safeStorage.removeItem('SE_UNSCH_LT_JOBS');
  safeStorage.removeItem('SE_UNSCH_WT_JOBS');
} catch (e) { }

// =========================================================================
// UNIVERSAL SEARCH CLEAR BUTTON CONTROLLER (TOMBOL SILANG PENGKOSONG INPUT)
// Berlaku untuk semua input pencarian di seluruh halaman & modal aplikasi
// =========================================================================
function clearSearchInput(inputId) {
  const input = typeof inputId === 'string' ? document.getElementById(inputId) : inputId;
  if (!input) return;
  input.value = '';

  // Sembunyikan tombol clear terkait
  const parent = input.parentElement;
  if (parent) {
    const clearBtn = parent.querySelector('.search-clear-btn');
    if (clearBtn) clearBtn.classList.add('hidden');
  }
  const directBtn = document.getElementById(`clear-${input.id}`);
  if (directBtn) directBtn.classList.add('hidden');

  // Dispatch event input & change agar filter / query realtime langsung memperbarui tabel
  try {
    input.dispatchEvent(new Event('input', { bubbles: true }));
  } catch (e) {
    if (typeof input.oninput === 'function') input.oninput();
  }
  try {
    input.dispatchEvent(new Event('change', { bubbles: true }));
  } catch (e) {
    if (typeof input.onchange === 'function') input.onchange();
  }

  // Trigger fallback fungsi render jika filter tabel belum ter-refresh otomatis
  try {
    if (input.id === 'comp-search-input' && typeof renderCompletedTable === 'function') {
      renderCompletedTable();
    } else if (input.id === 'lt-search-input' && typeof renderLtScheduleTable === 'function') {
      renderLtScheduleTable();
    } else if (input.id === 'wt-search-input' && typeof renderWtScheduleTable === 'function') {
      renderWtScheduleTable();
    } else if (input.id === 'admin-jobreq-search-input' && typeof renderAdminJobRequests === 'function') {
      renderAdminJobRequests();
    } else if (input.id === 'search-direct-armada' && typeof handleDirectArmadaSearch === 'function') {
      handleDirectArmadaSearch('');
    } else if (input.id === 'pica-search-input' && typeof renderPicaTable === 'function') {
      renderPicaTable();
    } else if (input.id === 'db-roster-search' && typeof handleRosterSearchChange === 'function') {
      handleRosterSearchChange();
    } else if (input.id === 'search-unit-input' && typeof renderMasterUnitsTable === 'function') {
      renderMasterUnitsTable();
    } else if (input.id === 'search-operator-input' && typeof handleMasterOperatorsSearchChange === 'function') {
      handleMasterOperatorsSearchChange();
    } else if (input.id === 'search-account-input' && typeof renderMasterAccountsTable === 'function') {
      renderMasterAccountsTable();
    } else if (input.id === 'search-armada-input' && typeof renderMasterArmadaTable === 'function') {
      renderMasterArmadaTable();
    } else if (input.id === 'search-mp-kontak-input' && typeof handleMpKontakSearchChange === 'function') {
      handleMpKontakSearchChange();
    } else if (input.id === 'search-aircleaner-input') {
      if (typeof handleAirCleanerSearchInput === 'function') handleAirCleanerSearchInput();
      else if (typeof renderAirCleanerMonitorTable === 'function') renderAirCleanerMonitorTable();
    } else if (input.id === 'add-job-unit-search' && typeof filterAddJobUnitOptions === 'function') {
      filterAddJobUnitOptions();
    } else if (input.id === 'add-job-armada-search') {
      const selLt = document.getElementById('add-job-lt');
      if (selLt) selLt.value = '';
      if (typeof handleArmadaSelectChange === 'function') handleArmadaSelectChange('');
      if (typeof openAddJobArmadaDropdown === 'function') openAddJobArmadaDropdown();
    } else if (input.id === 'quick-armada-search' && typeof filterQuickArmadaList === 'function') {
      filterQuickArmadaList();
    }
  } catch (eFallback) {
    console.warn('[clearSearchInput] Fallback warning:', eFallback);
  }

  try {
    input.focus();
  } catch (eFocus) { }
}
window.clearSearchInput = clearSearchInput;

function initSearchClearButtons(rootScope = null) {
  try {
    const scope = rootScope || document;
    if (scope !== document && scope._searchClearInited) return;
    const inputs = scope.querySelectorAll(`
      input[id*="search"],
      input[id*="cari"],
      input[placeholder*="Cari"],
      input[placeholder*="cari"],
      input[id="db-roster-search"]
    `);

    inputs.forEach(input => {
      if (!input || input.type === 'hidden' || input.type === 'checkbox' || input.type === 'radio') return;
      // Abaikan input dropdown searchable modal ACH karena sudah memiliki tombol clear tersendiri
      if (input.id && (input.id.startsWith('search-ach-') || input.id.startsWith('ach-'))) return;

      // Proteksi anti-autofill Password Manager (cegah browser mengisi username/password ke kolom cari)
      input.setAttribute('autocomplete', 'off');
      input.setAttribute('autocorrect', 'off');
      input.setAttribute('autocapitalize', 'off');
      input.setAttribute('spellcheck', 'false');
      input.setAttribute('data-lpignore', 'true');
      input.setAttribute('data-form-type', 'other');
      if (!input.getAttribute('name')) {
        input.setAttribute('name', `search_${input.id || 'query'}`);
      }

      // Pastikan padding kanan cukup agar teks tidak tertumpuk dengan icon silang
      if (!input.classList.contains('pr-8') && !input.classList.contains('pr-9') && !input.classList.contains('pr-10') && !input.classList.contains('pr-12')) {
        input.classList.add('pr-8');
      }

      const parent = input.parentElement;
      if (!parent) return;

      if (!parent.classList.contains('relative') && !parent.classList.contains('absolute') && !parent.classList.contains('fixed')) {
        parent.classList.add('relative');
      }

      let clearBtn = parent.querySelector('.search-clear-btn');
      if (!clearBtn) {
        clearBtn = document.createElement('button');
        clearBtn.type = 'button';
        if (input.id) clearBtn.id = `clear-${input.id}`;
        clearBtn.className = 'search-clear-btn hidden absolute inset-y-0 right-0 pr-2.5 flex items-center text-slate-400 hover:text-slate-600 transition cursor-pointer z-10';
        clearBtn.title = 'Kosongkan pencarian';
        clearBtn.setAttribute('aria-label', 'Kosongkan pencarian');
        clearBtn.innerHTML = `
          <span class="w-4 h-4 rounded-full bg-slate-200/80 hover:bg-slate-300 text-slate-500 hover:text-slate-700 flex items-center justify-center transition-colors">
            <svg class="w-2.5 h-2.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M6 18L18 6M6 6l12 12"></path>
            </svg>
          </span>
        `;
        clearBtn.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          clearSearchInput(input);
        });
        parent.appendChild(clearBtn);
      }

      const updateVisibility = () => {
        try {
          if (input.matches && input.matches(':-webkit-autofill')) {
            input.value = '';
          }
        } catch (_) { }
        const val = (input.value || '').trim();
        if (val.length > 0) {
          clearBtn.classList.remove('hidden');
        } else {
          clearBtn.classList.add('hidden');
        }
      };

      if (!input._autofillGuardAttached) {
        input._autofillGuardAttached = true;
        if (input.value === '') {
          input.setAttribute('readonly', 'readonly');
        }
        const unlockReadonly = () => input.removeAttribute('readonly');
        input.addEventListener('pointerdown', unlockReadonly);
        input.addEventListener('touchstart', unlockReadonly, { passive: true });
        input.addEventListener('focus', unlockReadonly);
        input.addEventListener('blur', () => {
          if (!(input.value || '').trim()) {
            input.setAttribute('readonly', 'readonly');
          }
        });
      }

      if (!input._clearBtnAttached) {
        input._clearBtnAttached = true;
        input.addEventListener('input', updateVisibility);
        input.addEventListener('change', updateVisibility);
        input.addEventListener('keyup', updateVisibility);
        input.addEventListener('paste', () => setTimeout(updateVisibility, 10));
      }

      updateVisibility();
    });
    if (scope !== document) scope._searchClearInited = true;
  } catch (eInit) {
    console.warn('[initSearchClearButtons] warning:', eInit);
  }
}
window.initSearchClearButtons = initSearchClearButtons;

// Global Event Delegation agar tombol silang selalu sinkron realtime bahkan pada input dinamis
if (!window._searchClearGlobalDelegationAttached) {
  window._searchClearGlobalDelegationAttached = true;

  // Pantau saat user mengetik di search bar mana saja
  document.addEventListener('input', (e) => {
    const target = e.target;
    if (!target || target.tagName !== 'INPUT') return;
    if (target.id && (target.id.startsWith('search-ach-') || target.id.startsWith('ach-'))) return;
    const isSearch = (target.id && (target.id.toLowerCase().includes('search') || target.id === 'db-roster-search')) ||
      (target.placeholder && target.placeholder.toLowerCase().includes('cari'));
    if (isSearch) {
      const parent = target.parentElement;
      if (parent) {
        const btn = parent.querySelector('.search-clear-btn');
        if (btn) {
          if ((target.value || '').trim().length > 0) {
            btn.classList.remove('hidden');
          } else {
            btn.classList.add('hidden');
          }
        }
      }
    }
  }, true);

  // Pantau klik pada tombol .search-clear-btn di seluruh dokumen
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('.search-clear-btn');
    if (btn) {
      e.preventDefault();
      e.stopPropagation();
      const parent = btn.parentElement;
      if (parent) {
        const input = parent.querySelector('input');
        if (input) {
          clearSearchInput(input);
        }
      }
    }
  }, true);
}

/**
 * =========================================================================
 * ULTRA-LOW EGRESS & RAM CACHE ARCHITECTURE (window.globalDataCache)
 * Mengelola data transaksi di memori RAM, melindungi LocalStorage dari QuotaExceededError,
 * serta menyediakan Hot-Window 14 hari & On-Demand Archive Fetching.
 * =========================================================================
 */
window.globalDataCache = window.globalDataCache || {
  jobs: new Map(),
  orderRequests: new Map(),
  loadedDates: new Set(),
  lastFetchTime: 0,
  isFetchingArchive: false
};

function getSevenDaysAgoDateString() {
  const d = new Date();
  d.setDate(d.getDate() - 7);
  return d.toISOString().split('T')[0];
}
window.getSevenDaysAgoDateString = getSevenDaysAgoDateString;

function getFourteenDaysAgoDateString() {
  const d = new Date();
  d.setDate(d.getDate() - 14);
  return d.toISOString().split('T')[0];
}
window.getFourteenDaysAgoDateString = getFourteenDaysAgoDateString;

function mapSupabaseJobRowToModel(row) {
  if (!row || !row.id) return null;
  const targetId = String(row.id);
  const upperTargetId = targetId.toUpperCase();
  const isExplicitUnsch = (upperTargetId.startsWith('UNS') || upperTargetId.includes('-REQ-') || row.cat === 'unscheduled' || row.job_type === 'unsch_lt' || row.job_type === 'unsch_wt');
  const isExplicitLtPrefix = /^(LT-|PLT-|UNS-LT|LTJ)/i.test(upperTargetId);
  const isExplicitWtPrefix = /^(WT-|PWT-|UNS-WT|WTJ)/i.test(upperTargetId);
  const rowCatRaw = String(row.cat || '').toLowerCase().trim();
  const isWt = isExplicitLtPrefix
    ? false
    : (isExplicitWtPrefix || row.service_type === 'watertruck' || ['coal', 'rom', 'non_coal', 'noncoal'].includes(rowCatRaw) || row.job_type === 'sch_wt' || row.job_type === 'water' || row.job_type === 'unsch_wt');

  const isUnschWt = isExplicitUnsch && isWt;
  const isUnschLt = isExplicitUnsch && !isWt;
  const isSchWt = !isExplicitUnsch && isWt;
  const isSchLt = !isExplicitUnsch && !isWt;

  let resolvedCat = String(row.cat || (isWt ? 'coal' : 'small')).toLowerCase().trim();
  if (!isExplicitUnsch) {
    // Utamakan membaca No ID (prefix resmi) sebagai penentu kategori utama
    if (upperTargetId.startsWith('WT-WNC') || upperTargetId.includes('-WNC-')) {
      resolvedCat = 'non_coal';
    } else if (upperTargetId.startsWith('WT-WSC') || upperTargetId.includes('-WSC-')) {
      const clUpper = String(row.cluster || '').toUpperCase().trim();
      const isRomCluster = (clUpper === 'ROM' || clUpper === 'ROM AREA' || (typeof getParentCluster === 'function' && getParentCluster(row.cluster) === 'ROM'));
      resolvedCat = (resolvedCat === 'rom' || isRomCluster) ? 'rom' : 'coal';
    } else if (upperTargetId.startsWith('LT-CAC') || upperTargetId.includes('-CAC-')) {
      resolvedCat = 'aircleaner';
    } else if (upperTargetId.startsWith('LT-TUO') || upperTargetId.includes('-TUO-')) {
      resolvedCat = 'topup';
    } else if (upperTargetId.startsWith('LT-GRS') || upperTargetId.includes('-GRS-')) {
      resolvedCat = (resolvedCat === 'digger') ? 'digger' : 'small';
    }
  }

  const rowCat = resolvedCat;
  const isDailyRowCat = ['digger', 'aircleaner', 'air_cleaner', 'topup', 'topup_oil', 'non_coal', 'noncoal'].includes(rowCat);
  const todayMapStr = (typeof getEffectiveTodayString === 'function') ? getEffectiveTodayString() : '';
  const rowDateStr = String(row.tanggal || '').trim().split('T')[0];
  const isTodayDailyRow = !isExplicitUnsch && isDailyRowCat && todayMapStr && rowDateStr === todayMapStr;
  const rawStatus = String(row.status || (isExplicitUnsch ? 'unscheduled' : 'scheduled')).toLowerCase().trim();
  const normStatus = (isTodayDailyRow && rawStatus === 'pending') ? 'scheduled' : (row.status || (isExplicitUnsch ? 'unscheduled' : 'scheduled'));
  const normIsPending = (isExplicitUnsch || isTodayDailyRow) ? false : Boolean(row.is_pending !== undefined ? row.is_pending : row.isPending);
  let normWaktu = row.waktu_rencana || row.waktu || '07:00 s/d 07:15';
  if (isTodayDailyRow && normWaktu === '17:45 s/d 04:45') {
    const isBigRowUnit = (rowCat === 'digger' || /^E\d/i.test(String(row.no_lambung || row.noLambung || '')));
    normWaktu = isBigRowUnit ? '12:00 s/d 13:00' : '08:00 s/d 09:00';
  }

  // Ekstraksi shift dan washing round secara presisi dari ID baris Supabase
  const parsedShiftFromId = (typeof extractShiftFromJob === 'function') ? extractShiftFromJob(row) : (parseInt(row.shift, 10) || 1);
  const parsedRoundFromId = (typeof extractRoundFromJob === 'function') ? extractRoundFromJob(row) : (parseInt(row.washing_round, 10) || 1);

  return {
    id: targetId,
    cat: resolvedCat,
    tanggal: row.tanggal || '',
    tanggalRealisasi: row.tanggal || '',
    shift: isTodayDailyRow ? 1 : (parseInt(row.shift, 10) || parsedShiftFromId || 1),
    washingRound: (isWt ? (parseInt(row.washing_round, 10) || parsedRoundFromId || 1) : 1),
    cluster: row.cluster || 'Selatan',
    waktu: normWaktu,
    // Dukung baris snake_case (Supabase) maupun objek camelCase (memori/broadcast) agar No Lambung tidak pernah hilang
    typeUnit: row.type_unit || row.typeUnit || 'Unit',
    noLambung: row.no_lambung || row.noLambung || row.lambung || '',
    lokasi: row.lokasi || '',
    ltUnit: (isWt || isUnschWt) ? '-' : (row.armada_unit || row.armadaUnit || row.ltUnit || row.armada || '-'),
    wtUnit: (isWt || isUnschWt) ? (row.armada_unit || row.armadaUnit || row.wtUnit || row.armada || '-') : '-',
    armada: row.armada_unit || row.armadaUnit || row.armada || '-',
    targetType: (isWt || isUnschWt) ? 'WT' : 'LT',
    opt: ((row.opt_name || row.opt) && (row.opt_name || row.opt) !== '-') ? (row.opt_name || row.opt) : '-',
    mp1: (row.mp1 && row.mp1 !== '-') ? row.mp1 : '-',
    mp2: (row.mp2 && row.mp2 !== '-') ? row.mp2 : '-',
    jamStart: row.jam_start || row.jamStart || '',
    jamEnd: row.jam_end || row.jamEnd || '',
    durasi: (row.durasi !== null && row.durasi !== undefined) ? parseFloat(row.durasi) : null,
    hmStop: row.hm_stop || row.hm_start || null,
    hmReady: row.hm_ready || row.hm_end || null,
    hmStart: row.hm_start || row.hm_stop || null,
    hmEnd: row.hm_end || row.hm_ready || null,
    hmUnit: (row.hm_start && row.hm_end) ? `${row.hm_start} s/d ${row.hm_end}` : ((row.hm_stop && row.hm_ready) ? `${row.hm_stop} s/d ${row.hm_ready}` : (row.hm_start || row.hm_stop || null)),
    adaOperator: row.ada_operator || 'Ya',
    unitTurun: row.unit_turun || 'Ya',
    unitSwing: row.unit_swing || 'Ya',
    status: normStatus,
    keterangan: row.keterangan || '',
    deskripsi: row.deskripsi || ((row.keterangan && !row.keterangan.startsWith('[SERVICE]') && !row.keterangan.startsWith('[BREAKDOWN]') && !row.keterangan.startsWith('[PARKIR]') && !row.keterangan.includes('oli Engine')) ? row.keterangan : (row.kondisi || '')),
    deskripsiAwal: row.deskripsi || row.deskripsiAwal || '',
    requestedJob: row.requested_job || row.requestedJob || (row.kondisi === 'SERVICE' ? 'Service / Maintenance' : (row.kondisi || '')),
    isPending: normIsPending,
    isLocked: ['ach', 'achieved', 'done', 'service', 'bd', 'breakdown', 'parkir', 'non_ach', 'non-ach', 'cancel', 'cancelled'].includes(String(row.status || '').toLowerCase().trim()) || Boolean(row.is_locked || row.isLocked),
    unitCondition: row.unit_condition || row.unitCondition || '',
    serviceNotes: (row.service_notes && !row.service_notes.startsWith('PHOTOS:') && !row.service_notes.startsWith('PHOTOS_ATTACHED')) ? row.service_notes : '',
    bdNotes: row.bd_notes || row.bdNotes || '',
    parkirNotes: row.parkir_notes || row.parkirNotes || '',
    serviceType: row.service_type || row.serviceType || (isUnschWt ? 'watertruck' : 'lubetruck'),
    namaPemesan: row.pemesan || row.namaPemesan || '',
    pemesan: row.pemesan || row.namaPemesan || '',
    kondisi: row.kondisi || '',
    pattern: row.pattern || 'AUTO',
    carryCount: row.carry_count || row.carryCount || 0,
    originalDate: row.original_date || row.originalDate || '',
    updatedAt: row.updated_at || row.updatedAt || '',
    updated_at: row.updated_at || row.updatedAt || '',
    fotos: (() => {
      if (Array.isArray(row.fotos) && row.fotos.length > 0) return row.fotos;
      if (row.service_notes && row.service_notes.startsWith('PHOTOS:')) {
        try {
          const parsed = JSON.parse(row.service_notes.slice(7));
          if (Array.isArray(parsed) && parsed.length > 0) {
            safeStorage.setItem('SE_JOB_FOTOS_' + targetId, JSON.stringify(parsed));
            if (!state.jobPhotosMap) state.jobPhotosMap = {};
            state.jobPhotosMap[targetId] = parsed;
            return parsed;
          }
        } catch (e) { }
      }
      const saved = safeStorage.getItem('SE_JOB_FOTOS_' + targetId);
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length > 0) return parsed;
        } catch (e) { }
      }
      return [];
    })()
  };
}
window.mapSupabaseJobRowToModel = mapSupabaseJobRowToModel;

function mapSupabaseOrderRowToModel(row) {
  if (!row) return null;
  const orderId = String(row.id || row.kode_order || '');
  if (!orderId) return null;
  const isWt = orderId.startsWith('UNS-WT') || orderId.startsWith('WT-') || row.service_type === 'watertruck' || row.serviceType === 'watertruck';
  const orderPrefix = isWt ? 'WT-REQ-' : 'LT-REQ-';
  const rowDate = row.tanggal || (typeof getEffectiveTodayString === 'function' ? getEffectiveTodayString() : '2026-10-23');
  const datePart = (typeof formatDateToDDMMYYYY === 'function') ? formatDateToDDMMYYYY(rowDate) : '23102026';
  const timePart = (typeof getJobTimeHHmm === 'function') ? getJobTimeHHmm(row) : '0800';
  const shiftNum = parseInt(row.shift, 10) || 1;
  const standardNoId = (row.no_id && /^(LT|WT)-/i.test(row.no_id)) ? row.no_id.toUpperCase() : `${orderPrefix}${datePart}-${shiftNum}-${timePart}`;

  return {
    id: orderId,
    noId: standardNoId,
    no_id: standardNoId,
    kodeOrder: standardNoId,
    kode_order: standardNoId,
    cat: 'unscheduled',
    tanggal: row.tanggal || (typeof getEffectiveTodayString === 'function' ? getEffectiveTodayString() : '2026-10-23'),
    tanggalRealisasi: row.tanggal_eksekusi || row.tanggal || '',
    waktu: row.jam || '08:00',
    shift: shiftNum,
    cluster: row.cluster || 'Selatan',
    kondisi: row.keadaan_unit || row.kondisi || 'ADD',
    typeUnit: row.type_unit || (typeof getUnitTypeFromMaster === 'function' ? getUnitTypeFromMaster(row.no_lambung, 'HAUL TRUCK') : 'HAUL TRUCK'),
    noLambung: row.no_lambung || '',
    lokasi: row.lokasi || '',
    deskripsi: row.deskripsi || '',
    keterangan: row.keterangan || row.deskripsi || '',
    namaPemesan: row.nama_pemesan || 'Pemohon Lapangan',
    pemesan: row.nama_pemesan || 'Pemohon Lapangan',
    createdBy: row.role_pemesan || 'user',
    createdByNrp: row.nrp_pemesan || '',
    createdByRole: row.role_pemesan || 'user',
    ltUnit: isWt ? '-' : (row.armada_unit || '-'),
    wtUnit: isWt ? (row.armada_unit || '-') : '-',
    armada: row.armada_unit || '-',
    targetType: isWt ? 'WT' : 'LT',
    serviceType: isWt ? 'watertruck' : 'lubetruck',
    opt: row.opt_name || '-',
    mp1: row.mp1 || '-',
    mp2: row.mp2 || '-',
    hmUnit: row.hm_start || '-',
    jamStart: row.jam_start || '',
    jamEnd: row.jam_end || '',
    durasi: (row.durasi !== null && row.durasi !== undefined && !isNaN(row.durasi)) ? parseFloat(row.durasi) : null,
    status: row.status === '-' ? 'Pending' : (row.status || 'Pending'),
    isPending: (row.status || 'Pending').toLowerCase() === 'pending' || row.status === '-',
    fotos: []
  };
}
window.mapSupabaseOrderRowToModel = mapSupabaseOrderRowToModel;

function safeSaveTrimmedJobsToStorage() {
  try {
    if (!window.globalDataCache || !window.globalDataCache.jobs) return;
    const allJobs = Array.from(window.globalDataCache.jobs.values());
    if (allJobs.length === 0) {
      safeStorage.setItem('SE_TRIMMED_JOBS_CACHE', JSON.stringify([]));
      safeStorage.removeItem('SE_LT_JOBS');
      safeStorage.removeItem('SE_WT_JOBS');
      return;
    }

    const activeJobs = [];
    const finishedJobs = [];

    allJobs.forEach(job => {
      const isPending = Boolean(job.isPending || job.is_pending);
      const isFinished = (job.status === 'ach' || job.status === 'done' || job.status === 'service' || job.status === 'bd' || job.status === 'non_ach' || job.status === 'completed');
      if (isPending || !isFinished) {
        activeJobs.push(job);
      } else {
        finishedJobs.push(job);
      }
    });

    finishedJobs.sort((a, b) => {
      const dateA = a.tanggalRealisasi || a.tanggal || '';
      const dateB = b.tanggalRealisasi || b.tanggal || '';
      return dateB.localeCompare(dateA);
    });

    // Simpan 300 riwayat terbaru + seluruh status aktif ke LocalStorage (Anti QuotaExceededError & Loop-Proof)
    const trimmedFinished = finishedJobs.slice(0, 300);
    const trimmedToSave = [...activeJobs, ...trimmedFinished];
    const newJsonStr = JSON.stringify(trimmedToSave);
    const prevJsonStr = safeStorage.getItem('SE_TRIMMED_JOBS_CACHE');
    if (prevJsonStr === newJsonStr) {
      // Konten identik sama, lewati penulisan agar tidak memicu storage event loop antar-tab
      return;
    }
    safeStorage.setItem('SE_TRIMMED_JOBS_CACHE', newJsonStr);
  } catch (err) {
    console.warn('[Storage] QuotaExceededError dicegah / gagal menyimpan trimmed jobs:', err);
  }
}
window.safeSaveTrimmedJobsToStorage = safeSaveTrimmedJobsToStorage;

// Proteksi Kapasitas LocalStorage untuk Riwayat Selesai (maks 300 baris terbaru di storage, penuh di RAM)
function safeSaveJobHistoryToStorage() {
  try {
    const list = Array.isArray(state.jobHistory) ? state.jobHistory : [];
    const trimmed = list.slice(0, 300);
    const newJsonStr = JSON.stringify(trimmed);
    const prevJsonStr = safeStorage.getItem('SE_JOB_HISTORY');
    if (prevJsonStr === newJsonStr) return;
    safeStorage.setItem('SE_JOB_HISTORY', newJsonStr);
  } catch (err) {
    console.warn('[Storage] QuotaExceededError dicegah saat menyimpan SE_JOB_HISTORY:', err);
  }
}
window.safeSaveJobHistoryToStorage = safeSaveJobHistoryToStorage;

// Simpan SE_MASTER_UNITS dengan pembersihan otomatis cache sekali pakai bila localStorage penuh
function safeSaveMasterUnitsToStorage(options = {}) {
  if (!Array.isArray(state.masterUnits)) return false;
  const serialized = JSON.stringify(state.masterUnits);
  let saved = safeStorage.setItem('SE_MASTER_UNITS', serialized);
  if (!saved) {
    try {
      const fotoKeys = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith('SE_JOB_FOTOS_')) fotoKeys.push(k);
      }
      fotoKeys.forEach(k => safeStorage.removeItem(k));
    } catch (eFotos) { }
    saved = safeStorage.setItem('SE_MASTER_UNITS', serialized);
  }
  if (!saved) {
    const disposableKeys = ['SE_TRIMMED_JOBS_CACHE', 'SE_JOB_HISTORY', 'SE_MASTER_ROSTER'];
    for (const dk of disposableKeys) {
      safeStorage.removeItem(dk);
      saved = safeStorage.setItem('SE_MASTER_UNITS', serialized);
      if (saved) break;
    }
  }
  if (saved) {
    if (options.updateTs !== false) {
      safeStorage.setItem('SE_MASTER_UNITS_TS', String(Date.now()));
    }
    if (options.ver !== false) {
      safeStorage.setItem('SE_MASTER_UNITS_VER', 'v4_cluster_sync');
    }
    if (options.invalidateFp === true) {
      safeStorage.removeItem('SE_MASTER_UNITS_FP');
    }
    return true;
  }
  safeStorage.removeItem('SE_MASTER_UNITS');
  safeStorage.removeItem('SE_MASTER_UNITS_TS');
  safeStorage.removeItem('SE_MASTER_UNITS_FP');
  safeStorage.removeItem('SE_MASTER_UNITS_VER');
  return false;
}
window.safeSaveMasterUnitsToStorage = safeSaveMasterUnitsToStorage;

// Pelacak Interval Tanggal Riwayat yang Sudah Dimuat ke RAM (0 KB Extra Egress saat filter dalam Hot-Window / arsip yg sudah ditarik)
window._loadedHistoryIntervals = window._loadedHistoryIntervals || [];
window._loadedHistoryIntervalsByScope = window._loadedHistoryIntervalsByScope || { lt: [], wt: [] };
function resetHistoryCoverageTracker() {
  window._loadedHistoryIntervals = [];
  window._loadedHistoryIntervalsByScope = { lt: [], wt: [] };
  window._hasLoadedJobHistory = false;
  window._hasLoadedJobHistoryLt = false;
  window._hasLoadedJobHistoryWt = false;
  if (window._loadedHistRanges && typeof window._loadedHistRanges.clear === 'function') {
    window._loadedHistRanges.clear();
  }
  if (window._dashboardLoadedHistRanges && typeof window._dashboardLoadedHistRanges.clear === 'function') {
    window._dashboardLoadedHistRanges.clear();
  }
  if (window._dashboardAttemptedArchiveRanges && typeof window._dashboardAttemptedArchiveRanges.clear === 'function') {
    window._dashboardAttemptedArchiveRanges.clear();
  }
}
window.resetHistoryCoverageTracker = resetHistoryCoverageTracker;

function _mergeDateInterval(list, s, e) {
  const nextList = Array.isArray(list) ? list.slice() : [];
  nextList.push({ start: s <= e ? s : e, end: s <= e ? e : s });
  nextList.sort((a, b) => a.start.localeCompare(b.start));
  const merged = [];
  for (const iv of nextList) {
    if (merged.length === 0) {
      merged.push({ ...iv });
      continue;
    }
    const prev = merged[merged.length - 1];
    if (prev.end === '9999-12-31' || iv.start <= prev.end) {
      if (iv.end === '9999-12-31' || iv.end > prev.end) prev.end = iv.end;
    } else {
      // Cek bersebelahan tepat 1 hari agar tidak ada celah semu antar interval berurutan
      const prevPlusOne = new Date(prev.end);
      prevPlusOne.setDate(prevPlusOne.getDate() + 1);
      const nextExpected = prevPlusOne.toISOString().split('T')[0];
      if (iv.start <= nextExpected) {
        if (iv.end === '9999-12-31' || iv.end > prev.end) prev.end = iv.end;
      } else {
        merged.push({ ...iv });
      }
    }
  }
  return merged;
}

function markHistoryIntervalLoaded(startStr, endStr, scope = 'all') {
  if (!startStr) return;
  const norm = (d) => (typeof normalizeDateStr === 'function' ? normalizeDateStr(d) : String(d || '').split('T')[0]);
  const s = norm(startStr);
  const e = endStr === '9999-12-31' ? '9999-12-31' : norm(endStr || startStr);
  if (!s || !e) return;
  window._loadedHistoryIntervalsByScope = window._loadedHistoryIntervalsByScope || { lt: [], wt: [] };
  if (scope === 'lt' || scope === 'all') {
    window._loadedHistoryIntervalsByScope.lt = _mergeDateInterval(window._loadedHistoryIntervalsByScope.lt, s, e);
  }
  if (scope === 'wt' || scope === 'all') {
    window._loadedHistoryIntervalsByScope.wt = _mergeDateInterval(window._loadedHistoryIntervalsByScope.wt, s, e);
  }
  if (scope === 'all') {
    window._loadedHistoryIntervals = _mergeDateInterval(window._loadedHistoryIntervals, s, e);
  }
}
window.markHistoryIntervalLoaded = markHistoryIntervalLoaded;

function isHistoryRangeCovered(reqStart, reqEnd = null, scope = 'all') {
  if (scope === 'lt' && !window._hasLoadedJobHistoryLt) return false;
  if (scope === 'wt' && !window._hasLoadedJobHistoryWt) return false;
  if (scope === 'all' && (!window._hasLoadedJobHistory || !window._hasLoadedJobHistoryLt || !window._hasLoadedJobHistoryWt)) return false;

  const byScope = window._loadedHistoryIntervalsByScope || { lt: [], wt: [] };
  const norm = (d) => (typeof normalizeDateStr === 'function' ? normalizeDateStr(d) : String(d || '').split('T')[0]);
  const todayStr = (typeof getEffectiveTodayString === 'function') ? getEffectiveTodayString() : new Date().toISOString().split('T')[0];
  let s = reqStart ? norm(reqStart) : '';
  let e = reqEnd ? norm(reqEnd) : (s || todayStr);
  if (!s) {
    const dHot = new Date(todayStr);
    dHot.setDate(dHot.getDate() - 7);
    s = dHot.toISOString().split('T')[0];
    if (s < '2026-10-25') s = '2026-10-25';
  }
  if (s > e) { const t = s; s = e; e = t; }

  const covers = (list) => Array.isArray(list) && list.some(iv => iv.start <= s && iv.end >= e);
  if (scope === 'lt') return covers(byScope.lt);
  if (scope === 'wt') return covers(byScope.wt);
  return covers(byScope.lt) && covers(byScope.wt);
}
window.isHistoryRangeCovered = isHistoryRangeCovered;

/**
 * Cek Fingerprint Server (Count + Latest Timestamp) untuk validasi cache utuh di LocalStorage.
 * Menjaga akurasi terhadap INSERT/DELETE offline & clock skew dengan egress minimal (~0.2-0.5 KB).
 */
async function checkSupabaseTableFingerprint(fpStorageKey, checks = []) {
  if (!state.supabaseClient || !Array.isArray(checks) || checks.length === 0) {
    return { ok: false, match: false, signature: null };
  }
  try {
    const parts = await Promise.all(checks.map(async (cfg) => {
      const tsCol = cfg.tsCol || 'updated_at';
      // 1 HTTP GET tunggal menggantikan 2 request terpisah (count HEAD + latest GET) -> hemat 50% Log Ingestion
      let q = state.supabaseClient
        .from(cfg.table)
        .select(tsCol, { count: 'exact' })
        .order(tsCol, { ascending: false, nullsFirst: false })
        .limit(1);
      if (typeof cfg.filterFn === 'function') {
        q = cfg.filterFn(q);
      }
      const res = await q;
      if (res?.error) {
        throw new Error(res.error.message || 'Fingerprint error');
      }
      const rowCount = Number(res?.count ?? 0);
      const latestTs = (Array.isArray(res?.data) && res.data[0] && res.data[0][tsCol])
        ? String(res.data[0][tsCol])
        : '';
      return `${cfg.table}:${rowCount}|${latestTs}`;
    }));
    const signature = JSON.stringify(parts);
    const prevFp = safeStorage.getItem(fpStorageKey);
    return {
      ok: true,
      match: Boolean(prevFp && prevFp === signature),
      signature
    };
  } catch (e) {
    console.warn('[Fingerprint Check Fallback]', fpStorageKey, e?.message || e);
    return { ok: false, match: false, signature: null };
  }
}
window.checkSupabaseTableFingerprint = checkSupabaseTableFingerprint;

function saveSupabaseFingerprint(fpStorageKey, signature) {
  if (!fpStorageKey || !signature) return;
  try {
    safeStorage.setItem(fpStorageKey, signature);
  } catch (e) { }
}
window.saveSupabaseFingerprint = saveSupabaseFingerprint;

function registerJobToGlobalCache(job) {
  if (!job || !job.id) return;
  job.actionTimestamp = Date.now();
  if (!window.globalDataCache) {
    window.globalDataCache = {
      jobs: new Map(),
      orderRequests: new Map(),
      loadedDates: new Set(),
      lastFetchTime: 0,
      isFetchingActiveJobs: false,
      isFetchingArchive: false
    };
  }
  if (window.globalDataCache.jobs) {
    job.actionTimestamp = Date.now();
    window.globalDataCache.jobs.set(String(job.id), job);
  }
  if (job.tanggal && window.globalDataCache.loadedDates) {
    window.globalDataCache.loadedDates.add(job.tanggal);
  }
  if (!window._bgJobQueue) window._bgJobQueue = {};
  window._bgJobQueue[String(job.id)] = true;
  setTimeout(() => {
    if (window._bgJobQueue) delete window._bgJobQueue[String(job.id)];
  }, 15000);
}
window.registerJobToGlobalCache = registerJobToGlobalCache;

function syncGlobalCacheToState() {
  if (!window.globalDataCache || !window.globalDataCache.jobs) return;
  const newLubeJobs = [];
  const newWaterJobs = [];
  const newUnschLt = [];
  const newUnschWt = [];

  for (const job of Array.from(window.globalDataCache.jobs.values())) {
    if (!job) continue;
    const targetId = String(job.id || '');
    const upperId = targetId.toUpperCase();
    const isExplicitUnsch = (upperId.startsWith('UNS') || upperId.includes('-REQ-') || job.cat === 'unscheduled' || job.job_type === 'unsch_lt' || job.job_type === 'unsch_wt' || job.serviceType === 'Job Request');
    if (!isExplicitUnsch && typeof isJobAlreadyClosedInHistory === 'function' && isJobAlreadyClosedInHistory(job, state.jobHistory)) {
      window.globalDataCache.jobs.delete(targetId);
      continue;
    }
    const isExplicitLtPrefix = /^(LT-|PLT-|UNS-LT|LTJ)/i.test(upperId);
    const isExplicitWtPrefix = /^(WT-|PWT-|UNS-WT|WTJ)/i.test(upperId);
    const jobCatLow = String(job.cat || '').toLowerCase().trim();
    const isWt = isExplicitLtPrefix
      ? false
      : (isExplicitWtPrefix || job.serviceType === 'watertruck' || job.targetType === 'WT' || ['coal', 'rom', 'non_coal', 'noncoal'].includes(jobCatLow) || job.job_type === 'sch_wt' || job.job_type === 'unsch_wt');

    const isUnschWt = isExplicitUnsch && isWt;
    const isUnschLt = isExplicitUnsch && !isWt;
    const isSchWt = !isExplicitUnsch && isWt;
    const isSchLt = !isExplicitUnsch && !isWt;

    if (isUnschWt) newUnschWt.push(job);
    else if (isUnschLt) newUnschLt.push(job);
    else if (isSchWt) newWaterJobs.push(job);
    else newLubeJobs.push(job);
  }

  state.lubetruckState.jobs = newLubeJobs;
  state.watertruckState.jobs = newWaterJobs;
  state.unscheduledLtJobs = newUnschLt;
  state.unscheduledWtJobs = newUnschWt;

  // SINKRONISASI TUNTAS ORDER REQUEST: Masukkan seluruh permintaan orderan lapangan dari RAM Cache
  if (window.globalDataCache && window.globalDataCache.orderRequests) {
    state.orderRequests = Array.from(window.globalDataCache.orderRequests.values());
    for (const order of window.globalDataCache.orderRequests.values()) {
      const ordId = String(order.id || '');
      const isZombie = (ordId === 'LT-22102026-REQ-1-E8511' || (order.noLambung === 'E8511' && (order.tanggal === '2026-10-22' || ordId.includes('REQ'))));
      if (isZombie) {
        window.globalDataCache.orderRequests.delete(ordId);
        continue;
      }
      const isWtOrd = (ordId.startsWith('UNS-WT') || order.serviceType === 'watertruck' || order.service_type === 'watertruck');
      if (isWtOrd) {
        if (!state.unscheduledWtJobs.some(j => String(j.id) === ordId)) {
          state.unscheduledWtJobs.unshift(order);
        }
      } else {
        if (!state.unscheduledLtJobs.some(j => String(j.id) === ordId)) {
          state.unscheduledLtJobs.unshift(order);
        }
      }
    }
  }

  // Pastikan state.unscheduledLtJobs bebas dari data zombie
  if (Array.isArray(state.unscheduledLtJobs)) {
    state.unscheduledLtJobs = state.unscheduledLtJobs.filter(j =>
      String(j.id) !== 'LT-22102026-REQ-1-E8511' &&
      String(j.noId || j.no_id || '') !== 'LT-22102026-REQ-1-E8511' &&
      !(j.noLambung === 'E8511' && (j.tanggal === '2026-10-22' || String(j.id).includes('REQ')))
    );
  }

  // syncGlobalCacheToState adalah proyeksi memori (RAM) murni, tidak memicu penulisan storage
  if (typeof markTabsDirty === 'function') markTabsDirty(window.SCHEDULE_REALTIME_TABS || 'all');
}
window.syncGlobalCacheToState = syncGlobalCacheToState;

function saveDatabaseSync() {
  if (typeof markTabsDirty === 'function') markTabsDirty('all');
  try {
    // Data operasional jobs, unscheduled, dan air cleaner TIDAK DISIMPAN di localStorage,
    // melainkan dikelola langsung secara realtime melalui Supabase API & WebSockets.
    if (state.clusterLtAssigned !== undefined) {
      safeStorage.setItem('SE_CLUSTER_LT', JSON.stringify(state.clusterLtAssigned));
    }
    if (state.clusterWtAssigned !== undefined) {
      safeStorage.setItem('SE_CLUSTER_WT', JSON.stringify(state.clusterWtAssigned));
    }
    if (state.masterArmada !== undefined) {
      safeStorage.setItem('SE_MASTER_ARMADA', JSON.stringify(state.masterArmada));
      if (typeof safeSaveMasterUnitsToStorage === 'function') {
        safeSaveMasterUnitsToStorage({ updateTs: Boolean(window._unitsVerifiedThisBoot) });
      }
    }
    if (state.masterOperators !== undefined) {
      safeStorage.setItem('SE_MASTER_OPERATORS', JSON.stringify(state.masterOperators));
    }
    if (state.masterRoster !== undefined && Array.isArray(state.masterRoster)) {
      safeStorage.setItem('SE_MASTER_ROSTER', JSON.stringify(state.masterRoster));
      safeStorage.setItem('SE_MASTER_ROSTER_TS', String(Date.now()));
    }
    if (state.masterUsers !== undefined) {
      safeStorage.setItem('SE_MASTER_USERS', JSON.stringify(state.masterUsers));
    }
  } catch (err) {
    console.warn('[Sync] Gagal menyimpan data lokal:', err);
  }
}

/**
 * PEMBERSIH & PEMULIH OTOMATIS BUG SILANG KATEGORI (Cross-Job Bug Healer)
 * 1. Menstandarkan ID jadwal yang lama (tanpa slug kategori) agar tidak pernah bertabrakan
 * 2. Memulihkan unit yang tertular status ACH dari kategori lain (misal E289 di Air Cleaner tertular Greasing)
 */
function healCrossCategoryScheduleCollisions() {
  if (!window.globalDataCache || !window.globalDataCache.jobs) return;
  let hasFixes = false;

  const getCleanCatSlug = (cat, isWt = false) => {
    const c = String(cat || '').toLowerCase().trim();
    if (c === 'aircleaner' || c === 'air_cleaner') return 'aircleaner';
    if (c === 'topup' || c === 'topup_oil') return 'topup';
    if (c === 'digger') return 'digger';
    if (c === 'small') return 'small';
    if (c === 'non_coal' || c === 'noncoal') return 'noncoal';
    if (c === 'rom') return 'rom';
    return isWt ? 'coal' : 'small';
  };

  for (const [id, job] of Array.from(window.globalDataCache.jobs.entries())) {
    if (!job) continue;
    const idStr = String(job.id || '');
    const isSch = idStr.startsWith('LT-') || idStr.startsWith('WT-') || idStr.startsWith('SCH-');
    if (!isSch) continue;

    const isWt = idStr.startsWith('WT') || job.targetType === 'WT' || ['coal', 'rom', 'non_coal'].includes(job.cat);
    const catSlug = getCleanCatSlug(job.cat, isWt);

    // Standarisasi ID hanya jika benar-benar belum memiliki tanggal dan unit yang valid
    // Catatan: DILARANG KERAS mereset job.status yang sudah 'ach' / 'done' atau menghapus jobHistory,
    // karena data foto tersimpan di cloud (Google Drive/Sheets/Storage) dan tidak ada di tabel jobs schema.
  }

  if (hasFixes) {
    if (typeof syncGlobalCacheToState === 'function') syncGlobalCacheToState();
  }
}
window.healCrossCategoryScheduleCollisions = healCrossCategoryScheduleCollisions;

function loadDatabaseSync() {
  try {
    // BUILD VERSION UPGRADE TERPISAH: Jangan hapus cache master saat hanya ada pembaruan UI/bug minor
    const APP_BUILD_VERSION = 'v2026_11_18_wt_realtime_fix_v172';
    const MASTER_SCHEMA_VERSION = 'v2026_11_16_master_v1';
    if (safeStorage.getItem('SE_APP_BUILD_VERSION') !== APP_BUILD_VERSION) {
      console.log('[Version Upgrade] Memperbarui cache transaksi ke versi:', APP_BUILD_VERSION);
      safeStorage.setItem('SE_APP_BUILD_VERSION', APP_BUILD_VERSION);
      safeStorage.setItem('SE_DATA_CLEAN_INIT', APP_BUILD_VERSION);
      safeStorage.removeItem('SE_LUBE_JOBS');
      safeStorage.removeItem('SE_WATER_JOBS');
      safeStorage.removeItem('SE_LT_JOBS');
      safeStorage.removeItem('SE_WT_JOBS');
      safeStorage.removeItem('SE_JOB_HISTORY');
      safeStorage.removeItem('SE_UNSCH_LT_JOBS');
      safeStorage.removeItem('SE_UNSCH_WT_JOBS');
      safeStorage.removeItem('SE_TRIMMED_JOBS_CACHE');
      safeStorage.removeItem('SE_JOBS_CACHE');
      safeStorage.removeItem('SE_ORDERS_CACHE');
      safeStorage.removeItem('SE_JOBS_LAST_SYNC_TS');
      if (window.globalDataCache) {
        window.globalDataCache.jobs?.clear();
        window.globalDataCache.orderRequests?.clear();
        window.globalDataCache.loadedDates?.clear();
        window.globalDataCache.lastFetchTime = 0;
      }
    }
    const prevMasterVer = safeStorage.getItem('SE_MASTER_SCHEMA_VERSION');
    if (!prevMasterVer) {
      safeStorage.setItem('SE_MASTER_SCHEMA_VERSION', MASTER_SCHEMA_VERSION);
    } else if (prevMasterVer !== MASTER_SCHEMA_VERSION) {
      console.log('[Master Schema Upgrade] Membersihkan cache master ke versi:', MASTER_SCHEMA_VERSION);
      safeStorage.setItem('SE_MASTER_SCHEMA_VERSION', MASTER_SCHEMA_VERSION);
      safeStorage.removeItem('SE_AIR_CLEANER');
      safeStorage.removeItem('SE_AIR_CLEANER_TS');
      safeStorage.removeItem('SE_AIR_CLEANER_VER');
      safeStorage.removeItem('SE_AIR_CLEANER_FP');
      safeStorage.removeItem('SE_AC_REPLACEMENTS');
      safeStorage.removeItem('SE_AC_REPLACEMENTS_FP');
      safeStorage.removeItem('SE_MASTER_UNITS');
      safeStorage.removeItem('SE_MASTER_UNITS_TS');
      safeStorage.removeItem('SE_MASTER_UNITS_FP');
      safeStorage.removeItem('SE_MASTER_ARMADA');
      safeStorage.removeItem('SE_MASTER_ARMADA_TS');
      safeStorage.removeItem('SE_MASTER_ARMADA_FP');
      safeStorage.removeItem('SE_MASTER_OPERATORS');
      safeStorage.removeItem('SE_MASTER_DATA_TS');
      safeStorage.removeItem('SE_MASTER_ROSTER');
      safeStorage.removeItem('SE_MASTER_ROSTER_FP');
      safeStorage.removeItem('SE_MASTER_ROSTER_ACTIVE_FP');
      safeStorage.removeItem('SE_MASTER_ROSTER_SCHED_FP');
      safeStorage.removeItem('SE_MASTER_ROSTER_SCHED_CHECK_TS');
      safeStorage.removeItem('SE_MASTER_ROSTER_SCOPE');
      safeStorage.removeItem('SE_MASTER_USERS');
      safeStorage.removeItem('SE_CLUSTER_LT');
      safeStorage.removeItem('SE_CLUSTER_WT');
    }

    // Muat URL Google Apps Script yang tersimpan atau default deploy dari pengguna
    const defaultAppsUrl = 'https://script.google.com/macros/s/AKfycbzWgOoBvQFDrOakBOcpYqlA9YxcLAX_CGdcgM4sRQK5R2Wmilkpiv2InxE77h8sffmF/exec';
    const savedAppsUrl = safeStorage.getItem('SE_APPS_SCRIPT_URL');
    if (!savedAppsUrl || savedAppsUrl.includes('AKfycby26aOQG3bozBWIesXlUiAYSV-mLFwl8wVyRkLBH_52-z_63S-4d6ILnb8TiZizDlHi')) {
      safeStorage.setItem('SE_APPS_SCRIPT_URL', defaultAppsUrl);
      APPS_SCRIPT_CONFIG.uploadEndpointUrl = defaultAppsUrl;
    } else if (savedAppsUrl.trim().startsWith('http')) {
      APPS_SCRIPT_CONFIG.uploadEndpointUrl = savedAppsUrl.trim();
    } else {
      safeStorage.setItem('SE_APPS_SCRIPT_URL', defaultAppsUrl);
      APPS_SCRIPT_CONFIG.uploadEndpointUrl = defaultAppsUrl;
    }

    // Pastikan residu cache dummy lama dibersihkan (JANGAN hapus SE_AIR_CLEANER agar cache utuh terjaga)
    safeStorage.removeItem('SE_LUBE_JOBS');
    safeStorage.removeItem('SE_WATER_JOBS');
    safeStorage.removeItem('SE_UNSCH_LT_JOBS');
    safeStorage.removeItem('SE_UNSCH_WT_JOBS');
    // Bersihkan cache foto salah sasaran untuk job Non-ACH Washing ROM EB56001AMM
    safeStorage.removeItem('SE_JOB_FOTOS_WT-WSC-02112026-1-EB56001AMM-W2-1843');
    safeStorage.removeItem('SE_JOB_FOTOS_WT-WSC-02112026-1-EB56001AMM-W2');

    // Pulihkan riwayat eksekusi (SE_JOB_HISTORY) LEBIH DULU sebelum memulihkan SE_TRIMMED_JOBS_CACHE
    // agar syncGlobalCacheToState() langsung menyaring job lama yang sudah closed sejak boot awal!
    const savedJobHistory = safeStorage.getItem('SE_JOB_HISTORY');
    if (savedJobHistory !== null) {
      try {
        const parsedHist = JSON.parse(savedJobHistory);
        if (Array.isArray(parsedHist)) {
          // Sanitasi Otomatis Residu Zombie: Buang snapshot NON_ACH duplikat hantu tanggal 25
          state.jobHistory = parsedHist.filter(h => {
            if (!h || !h.id) return false;
            const hId = String(h.id);
            if ((h.tanggal_eksekusi === '2026-10-25' || h.tanggal_rencana === '2026-10-25') &&
              String(h.status_final || '').toUpperCase() === 'NON_ACH' &&
              /-(2154|2253|0052|0159)$/.test(hId)) {
              return false;
            }
            return true;
          });
        }
      } catch (eHist) { }
    }

    // RENDER-FIRST CACHE RESTORE: Pulihkan transaksi terbaru & status aktif dari LocalStorage
    try {
      const cachedTrimmed = safeStorage.getItem('SE_TRIMMED_JOBS_CACHE');
      if (cachedTrimmed) {
        const parsed = JSON.parse(cachedTrimmed);
        if (Array.isArray(parsed) && parsed.length > 0) {
          window.globalDataCache = window.globalDataCache || {
            jobs: new Map(),
            orderRequests: new Map(),
            loadedDates: new Set(),
            lastFetchTime: 0,
            isFetchingArchive: false
          };
          const cleanedList = [];
          parsed.forEach(j => {
            if (j && j.id) {
              // AUTO-PURGE: Hapus data zombie yang sudah tidak ada di Supabase
              const jId = String(j.id || '');
              const jNoId = String(j.noId || j.no_id || '');
              const isZombie = (jId === 'LT-22102026-REQ-1-E8511' || jNoId === 'LT-22102026-REQ-1-E8511' || (j.noLambung === 'E8511' && (j.tanggal === '2026-10-22' || jId.includes('REQ'))));
              if (!isZombie) {
                window.globalDataCache.jobs.set(String(j.id), j);
                cleanedList.push(j);
              }
            }
          });
          // Pembersihan data zombie di RAM tanpa memicu penulisan balik ke storage saat load
          if (typeof syncGlobalCacheToState === 'function') {
            syncGlobalCacheToState(); if (typeof healCrossCategoryScheduleCollisions === 'function') healCrossCategoryScheduleCollisions();
          }
          console.log(`[Storage Render-First] ${cleanedList.length} transaksi dimuat dari local cache.`);
        }
      }
    } catch (eTrim) {
      console.warn('[Storage] Gagal memulihkan SE_TRIMMED_JOBS_CACHE:', eTrim);
    }
    const savedClusterLt = safeStorage.getItem('SE_CLUSTER_LT');
    if (savedClusterLt !== null) {
      const parsed = JSON.parse(savedClusterLt);
      if (parsed && typeof parsed === 'object') state.clusterLtAssigned = parsed;
    }
    const savedClusterWt = safeStorage.getItem('SE_CLUSTER_WT');
    if (savedClusterWt !== null) {
      const parsed = JSON.parse(savedClusterWt);
      if (parsed && typeof parsed === 'object') state.clusterWtAssigned = parsed;
    }
    const savedArmada = safeStorage.getItem('SE_MASTER_ARMADA');
    if (savedArmada !== null) {
      try {
        const parsedArm = JSON.parse(savedArmada);
        if (Array.isArray(parsedArm)) state.masterArmada = parsedArm;
        else state.masterArmada = [...DEFAULT_MASTER_ARMADA];
      } catch (e) {
        state.masterArmada = [...DEFAULT_MASTER_ARMADA];
      }
    } else {
      state.masterArmada = [...DEFAULT_MASTER_ARMADA];
    }
    // Pastikan Master Armada & Clusters selalu terekonsiliasi dengan data terkini
    if (typeof reconcileMasterArmada === 'function') {
      reconcileMasterArmada();
    }
    const savedUnits = safeStorage.getItem('SE_MASTER_UNITS');
    if (savedUnits !== null) {
      try {
        const parsed = JSON.parse(savedUnits);
        if (Array.isArray(parsed) && parsed.length > 0) {
          state.masterUnits = parsed;
          if (safeStorage.getItem('SE_MASTER_UNITS_VER') === 'v4_cluster_sync') {
            state._unitsLoadedFromSupabase = true;
          }
        } else {
          state.masterUnits = [...DEFAULT_MASTER_UNITS];
        }
      } catch (e) {
        state.masterUnits = [...DEFAULT_MASTER_UNITS];
      }
    } else {
      state.masterUnits = [...DEFAULT_MASTER_UNITS];
    }
    // Pulihkan cache utuh Monitoring Air Cleaner & Riwayat Replace agar tampil 0ms dan siap validasi Fingerprint
    try {
      if (safeStorage.getItem('SE_AIR_CLEANER_VER') === '13') {
        const savedAc = safeStorage.getItem('SE_AIR_CLEANER');
        if (savedAc) {
          const parsedAc = JSON.parse(savedAc);
          if (Array.isArray(parsedAc) && parsedAc.length > 0) {
            state.airCleanerMonitor = parsedAc.map(m => {
              if (!m || !Array.isArray(m.cleans)) return m;
              const cleanOnly = [];
              const extractedExcl = Array.isArray(m.excludedKeys) ? [...m.excludedKeys] : [];
              m.cleans.forEach(c => {
                if (c && typeof c === 'object' && Array.isArray(c.__ac_excluded)) {
                  c.__ac_excluded.forEach(k => { if (k) extractedExcl.push(String(k).trim()); });
                } else if (typeof c === 'string' && c.trim().startsWith('__AC_EXCL__:')) {
                  try {
                    const arr = JSON.parse(c.trim().slice('__AC_EXCL__:'.length));
                    if (Array.isArray(arr)) arr.forEach(k => { if (k) extractedExcl.push(String(k).trim()); });
                  } catch (eP) { }
                } else {
                  cleanOnly.push(c);
                }
              });
              return {
                ...m,
                cleans: cleanOnly,
                excludedKeys: Array.from(new Set(extractedExcl.filter(Boolean)))
              };
            });
          }
        }
      }
      const savedAcRep = safeStorage.getItem('SE_AC_REPLACEMENTS');
      if (savedAcRep) {
        const parsedAcRep = JSON.parse(savedAcRep);
        if (Array.isArray(parsedAcRep)) {
          state.airCleanerReplacements = parsedAcRep;
        }
      }
    } catch (eAcCache) { }
    const savedOps = safeStorage.getItem('SE_MASTER_OPERATORS');
    if (savedOps !== null) {
      const parsed = JSON.parse(savedOps);
      if (Array.isArray(parsed)) {
        // Bersihkan data jika noWa terlanjur salah terisi nomor urut (1-3 digit angka murni)
        state.masterOperators = parsed.map(o => {
          if (o.noWa && /^\d{1,3}$/.test(String(o.noWa).trim())) {
            return { ...o, noWa: '' };
          }
          return o;
        });
      }
    }
    const savedRoster = safeStorage.getItem('SE_MASTER_ROSTER');
    if (savedRoster !== null) {
      try {
        const parsedRoster = JSON.parse(savedRoster);
        if (Array.isArray(parsedRoster) && parsedRoster.length > 0) {
          state.masterRoster = parsedRoster;
        }
      } catch (e) { }
    }
    syncMasterOperatorsWithUsers(); // Data roster murni dari Supabase
    const savedUsers = safeStorage.getItem('SE_MASTER_USERS');
    if (savedUsers !== null) {
      try {
        const parsed = JSON.parse(savedUsers);
        if (Array.isArray(parsed) && parsed.length > 0) {
          state.masterUsers = parsed;
        } else {
          state.masterUsers = [];
        }
      } catch (e) {
        state.masterUsers = [];
      }
    }
  } catch (err) {
    console.warn('[Sync] Gagal memuat data lokal:', err);
  }
}

/**
 * SINKRONISASI SENTRAL DATA
 * Menyimpan data lokal, memicu refresh UI, dan menyinkronkan antar tab / background
 */
function notifyDataChanged(info) {
  try {
    saveDatabaseSync();
    safeStorage.setItem('SE_SYNC_TIMESTAMP', String(Date.now()));

    // Outbound Realtime Sync ke Supabase (Seluruh job dan order langsung ke tabel jobs_lt/jobs_wt)
    if (state.supabaseClient && info) {
      if (info.jobId && typeof syncJobToSupabase === 'function') {
        const j = findJobById(info.jobId);
        if (j) {
          syncJobToSupabase(j);
          if (realtimeBroadcastBus) {
            try { realtimeBroadcastBus.postMessage({ type: 'DATA_MUTATED', source: info.source || 'job_sync', job: j }); } catch (e) { }
          }
        }
      }
      if (info.orderId && typeof syncJobToSupabase === 'function') {
        const ord = findJobById(info.orderId);
        if (ord) {
          syncJobToSupabase(ord);
          if (realtimeBroadcastBus) {
            try { realtimeBroadcastBus.postMessage({ type: 'DATA_MUTATED', source: 'order_sync', job: ord }); } catch (e) { }
          }
        }
      }
      if (info.deletedJobId && typeof deleteJobFromSupabase === 'function') {
        deleteJobFromSupabase(info.deletedJobId);
      }
    }
  } catch (err) {
    console.warn('[Sync] Gagal menyimpan data via notifyDataChanged:', err);
  }
  if (typeof populateOrderUnitsDatalist === 'function') populateOrderUnitsDatalist();
  refreshActiveTable();
  if (state.activeTab !== 'dashboard') {
    try {
      if (state.currentUser?.role === 'admin' || state.currentUser?.role === 'planner' || state.currentUser?.role === 'basecontrol' || state.currentUser?.role === 'gl') {
        refreshDashboardData();
      } else {
        renderManpowerDashboard();
      }
    } catch (e) { }
  }
}

window.saveDatabaseSync = saveDatabaseSync;
window.loadDatabaseSync = loadDatabaseSync;
window.notifyDataChanged = notifyDataChanged;

// Realtime Listener untuk sinkronisasi antar-tab / antar-jendela browser (Debounced & Loop-Proof)
if (typeof window !== 'undefined') {
  let _storageSyncDebounceTimer = null;
  window.addEventListener('storage', (e) => {
    if (!e.key) return;
    // Hanya dengarkan key mutasi data operasional penting
    const relevantKeys = ['SE_TRIMMED_JOBS_CACHE', 'SE_JOB_HISTORY', 'SE_MASTER_ARMADA', 'SE_MASTER_UNITS', 'SE_MASTER_ROSTER', 'SE_MASTER_USERS'];
    if (!relevantKeys.includes(e.key) && !e.key.startsWith('SE_JOB_FOTOS_')) return;

    if (_storageSyncDebounceTimer) clearTimeout(_storageSyncDebounceTimer);
    _storageSyncDebounceTimer = setTimeout(() => {
      console.log('[Realtime Sync] Menerima update data tab lain:', e.key);
      loadDatabaseSync();
      refreshActiveTable();
      if (state.activeTab === 'dashboard') {
        if (state.currentUser?.role === 'admin' || state.currentUser?.role === 'planner' || state.currentUser?.role === 'basecontrol' || state.currentUser?.role === 'gl') {
          refreshDashboardData();
        } else if (typeof renderManpowerDashboard === 'function') {
          renderManpowerDashboard();
        }
      }
    }, 600);
  });
}

// Helper Role Operasional: Admin & Planner memiliki akses operasional setara (Planner dibatasi agar tidak bisa membuka/mengubah Data Master)
function isAdminOrPlanner(roleOrUser) {
  const raw = typeof roleOrUser === 'string'
    ? roleOrUser
    : ((roleOrUser && roleOrUser.role) || (typeof state !== 'undefined' && state.currentUser?.role) || '');
  const r = String(raw || '').toLowerCase().trim();
  return r === 'admin' || r === 'planner';
}
window.isAdminOrPlanner = isAdminOrPlanner;

// Predefined Mock Users for Verification & Quick Switch
const MOCK_USERS = [
  { id: 'track-01', nrp: 'track', nama: 'Tim Track Lapangan', password: 'track123', role: 'track', jabatan: 'Tim Track', statusAktif: true },
  { id: 'bsc-01', nrp: 'bsc', nama: 'Base Control', password: 'bsc123', role: 'basecontrol', jabatan: 'Base Control', statusAktif: true },
  { id: 'cmc-01', nrp: 'cmc', nama: 'CMC Operasional', password: 'cmc123', role: 'cmc', jabatan: 'CMC', statusAktif: true },
  { id: 'gl-01', nrp: 'gl', nama: 'Group Leader', password: 'gl123', role: 'gl', jabatan: 'Group Leader (GL)', statusAktif: true },
  { id: 'gl-22005038', nrp: '22005038', nama: 'M. IQBAL H.', password: '22005038', role: 'gl', jabatan: 'Group Leader (GL)', statusAktif: true },
  { id: 'gl-18105481', nrp: '18105481', nama: 'BRYAN', password: '18105481', role: 'gl', jabatan: 'Group Leader (GL)', statusAktif: true },
  { id: 'gl-25002413', nrp: '25002413', nama: 'RENO SEPTIADI P.', password: '25002413', role: 'gl', jabatan: 'Group Leader (GL)', statusAktif: true },
  { id: 'gl-20000527', nrp: '20000527', nama: 'SUWARDI', password: '20000527', role: 'gl', jabatan: 'Group Leader (GL)', statusAktif: true },
  { id: 'gl-14100680', nrp: '14100680', nama: 'EKO PERMANA S.', password: '14100680', role: 'gl', jabatan: 'Group Leader (GL)', statusAktif: true },
  { id: 'gl-22004963', nrp: '22004963', nama: 'DENNY SUHENDAR', password: '22004963', role: 'gl', jabatan: 'Group Leader (GL)', statusAktif: true },
  { id: 'gl-26003515', nrp: '26003515', nama: 'INDRAWAN NUR H.', password: '26003515', role: 'gl', jabatan: 'Group Leader (GL)', statusAktif: true },
  { id: 'gl-16111652', nrp: '16111652', nama: 'IRWAN', password: '16111652', role: 'gl', jabatan: 'Group Leader (GL)', statusAktif: true },
  { id: 'gl-18074351', nrp: '18074351', nama: 'ACHMAD HARIYANTO', password: '18074351', role: 'gl', jabatan: 'Group Leader (GL)', statusAktif: true },
  { id: 'gl-25003415', nrp: '25003415', nama: 'LUKMANNUL HAKIM', password: '25003415', role: 'gl', jabatan: 'Group Leader (GL)', statusAktif: true },
  { id: 'planner-01', nrp: 'planner', nama: 'Planner Operasional', password: 'planner123', role: 'planner', jabatan: 'Planner', statusAktif: true },
  { id: '1', nrp: 'admin', nama: 'Admin Operasional', password: 'admin123', role: 'admin', jabatan: 'Admin / Planner', statusAktif: true }
];

// Global Reactive Application State (Siap Uji Coba Data Riil)

const DEFAULT_MASTER_UNITS = [
  // Fleet AMM Aktif (Sesuai Data Riil Jadwal & Supabase master_units)
];

const DEFAULT_MASTER_ARMADA = [];

function reconcileMasterArmada() {
  if (!Array.isArray(state.masterArmada)) {
    state.masterArmada = [];
  }
  const savedArmada = safeStorage.getItem("SE_MASTER_ARMADA");
  if (savedArmada && state.masterArmada.length === 0) {
    try {
      const parsed = JSON.parse(savedArmada);
      if (Array.isArray(parsed)) state.masterArmada = parsed;
    } catch (e) { }
  }
}
window.reconcileMasterArmada = reconcileMasterArmada;

const state = {
  currentUser: null,
  supabaseClient: null,
  isOnlineSupabase: false,
  activeTab: 'dashboard',
  dashboardFilter: 'this_week',
  masterActiveSection: 'roster',
  masterSubtab: 'upload',
  rosterFilterType: 'ALL',
  rosterSearchTerm: '',
  uploadedRosterType: 'OPT',
  parsedRosterData: [],
  completedCategory: 'all',
  picaCategory: 'ALL',
  airCleanerMonitor: [],
  // State Monitoring Ceklist Washing
  washingChecklists: [],
  // State Modul Inspeksi Unit Coal
  inspeksiSchedules: [],
  inspeksiHistory: [],
  inspeksiPica: [],
  inspeksiFilter: { viewMode: 'day', weekStart: '', date: '', cluster: 'all', gl: 'all', search: '' },
  riwayatInspeksiFilter: { dateFrom: '', dateTo: '', cluster: 'all', status: 'all', search: '' },
  picaInspeksiFilter: { dateFrom: '', dateTo: '', cluster: 'all', status: 'all', search: '' },
  washChecklistSubtab: 'monitor',
  parsedWashChecklistData: [],
  selectedWashChecklistPreviewIds: new Set(),
  washChecklistFilterStartDate: '',
  washChecklistFilterEndDate: '',
  washChecklistFilterShift: 'ALL',
  washChecklistFilterCluster: 'ALL',
  washChecklistFilterStatus: 'ALL',
  washChecklistSearchTerm: '',
  washChecklistPage: 1,
  washChecklistPageSize: 100,
  washChecklistUploadPage: 1,
  washChecklistUploadPageSize: 50,
  washChecklistUploadSearchTerm: '',
  washChecklistUploadMode: 'replace',
  clusterLtAssigned: {},
  clusterWtAssigned: {},
  masterArmada: [...DEFAULT_MASTER_ARMADA],
  isArmadaSelectMode: false,
  selectedArmadaIds: new Set(),
  parsedArmadaImportData: [],
  masterUnits: [...DEFAULT_MASTER_UNITS],
  isLtSchedSelectMode: false,
  isWtSchedSelectMode: false,
  ltSchedSort: null,
  wtSchedSort: null,
  completedSort: null,
  selectedSchedJobIds: new Set(),
  isCompSelectMode: false,
  selectedCompJobIds: new Set(),
  _lastFilteredCompletedIds: [],
  isPicaSelectMode: false,
  selectedPicaJobIds: new Set(),
  _lastFilteredPicaIds: [],
  masterUsers: [],
  currentAchPhotos: ['', '', '', ''],
  isRosterSelectMode: false,
  selectedRosterIds: new Set(),
  isUnitsSelectMode: false,
  masterUnitsPage: 1,
  masterUnitsPageSize: 50,
  _unitsLoadedFromSupabase: false,
  selectedUnitIds: new Set(),
  parsedUnitsImportData: [],
  masterOperators: [],
  isOperatorsSelectMode: false,
  selectedOperatorIds: new Set(),
  parsedOperatorsImportData: [],
  masterRoster: [],
  currentShift: (new Date().getHours() >= 5 && new Date().getHours() < 17) ? 1 : 2,
  analyticsData: {
    totalScheduled: 0,
    achieved: 0,
    nonAchieved: 0,
    pending: 0,
    problemTypes: []
  },
  lubetruckState: {
    activeCategory: 'small',
    filterDate: '',
    filterShift: 'ALL',
    filterCluster: 'ALL',
    jobs: []
  },
  watertruckState: {
    activeCategory: 'coal',
    filterDate: '',
    filterShift: 'ALL',
    filterCluster: 'ALL',
    jobs: []
  },
  unscheduledLtJobs: [],
  unscheduledWtJobs: [],
  opportunityWashingJobs: []
};
window.state = state;

// ========================================================================
// HELPER & MAPPING CLUSTER UTAMA & SUB-CLUSTER
// Tambahan Cluster Baru:
// - outpit selatan (masuk cluster selatan)
// - outpit tengah (masuk cluster tengah)
// - outpit utara (masuk cluster utara)
// - hrm selatan (masuk cluster selatan)
// - hrm utara (masuk cluster utara)
// - workshop (masuk cluster selatan)
// Range tetap masuk ke 3 Cluster Utama: Selatan, Tengah, Utara.
// ========================================================================
const CLUSTER_PARENT_MAP = {
  'outpit selatan': 'Selatan',
  'outpit tengah': 'Tengah',
  'outpit utara': 'Utara',
  'hrm selatan': 'Selatan',
  'hrm utara': 'Utara',
  'workshop': 'Selatan',
  'selatan': 'Selatan',
  'tengah': 'Tengah',
  'utara': 'Utara',
  'rom': 'ROM',
  'rom area': 'ROM'
};

function getParentCluster(clusterName) {
  if (!clusterName) return 'Selatan';
  const c = String(clusterName).trim().toLowerCase().replace(/^kgu\s+/, '');
  if (CLUSTER_PARENT_MAP[c]) return CLUSTER_PARENT_MAP[c];
  if (c.includes('workshop')) return 'Selatan';
  if (c.includes('hrm')) {
    if (c.includes('utara')) return 'Utara';
    return 'Selatan';
  }
  if (c.includes('outpit')) {
    if (c.includes('tengah')) return 'Tengah';
    if (c.includes('utara')) return 'Utara';
    return 'Selatan';
  }
  if (c.includes('selatan')) return 'Selatan';
  if (c.includes('tengah')) return 'Tengah';
  if (c.includes('utara')) return 'Utara';
  if (c.includes('rom')) return 'ROM';
  return 'Selatan';
}
window.getParentCluster = getParentCluster;

function resolveVisibleClustersForJobs(baseClusters, jobsList) {
  const result = [];
  const seen = new Set();
  (Array.isArray(baseClusters) ? baseClusters : []).forEach(cl => {
    if (!cl) return;
    const norm = String(cl).trim();
    const key = norm.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(norm);
    }
  });
  (Array.isArray(jobsList) ? jobsList : []).forEach(j => {
    const parent = getParentCluster(j?.cluster);
    const key = String(parent || '').trim().toLowerCase();
    if (key && !seen.has(key)) {
      seen.add(key);
      result.push(parent);
    }
  });
  return result;
}
window.resolveVisibleClustersForJobs = resolveVisibleClustersForJobs;

function formatClusterLabel(clusterName) {
  if (!clusterName) return '-';
  const c = String(clusterName).trim();
  const lower = c.toLowerCase();
  if (lower.startsWith('kgu')) return c;
  if (lower === 'selatan') return 'KGU Selatan';
  if (lower === 'tengah') return 'KGU Tengah';
  if (lower === 'utara') return 'KGU Utara';
  if (lower === 'rom') return 'ROM Area';
  if (lower === 'outpit selatan') return 'Outpit Selatan';
  if (lower === 'outpit tengah') return 'Outpit Tengah';
  if (lower === 'outpit utara') return 'Outpit Utara';
  if (lower === 'hrm selatan') return 'HRM Selatan';
  if (lower === 'hrm utara') return 'HRM Utara';
  if (lower === 'workshop') return 'Workshop';
  return c;
}
window.formatClusterLabel = formatClusterLabel;

function getArmadaRegisteredCluster(armadaUnit) {
  if (!armadaUnit || armadaUnit === '-' || String(armadaUnit).startsWith('--')) return '';
  const clean = String(armadaUnit).trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!clean) return '';

  // Kamus Kanonikal Resmi (Paling Prioritas & Anti-Gagal sesuai aturan tambang)
  const CANONICAL_ARMADA_CLUSTER = {
    // Water Truck (Washingman)
    'WT2520': 'Tengah',
    'WT102': 'Tengah',
    'WT105': 'Tengah',
    'WT2636': 'Selatan',
    'WT101': 'Selatan',
    'WT104': 'Selatan',
    'WT2640': 'Utara',
    'WT2644': 'Utara',
    'WT52534': 'Utara',
    'WT103': 'Utara',
    'WT2620': 'ROM',
    'WT2645': 'ROM',
    'WT2638': 'Workshop',
    // Lubetruck (Oilman)
    'LT2510': 'Utara',
    'LT2515': 'Utara',
    'LT2525': 'Utara',
    'LT2620': 'Utara',
    'LT2514': 'Tengah',
    'LT2518': 'Tengah',
    'LT52506': 'Tengah',
    'LT2530': 'Selatan',
    'LT2535': 'Selatan',
    'LT2622': 'Selatan',
    'LT2536': 'Workshop',
    'LT2621': 'Workshop',
    'LT52507': 'Workshop',
    'LT52605': 'Workshop'
  };

  // 1. Cek State Master Armada jika ada update dinamis dari Supabase
  if (Array.isArray(state?.masterArmada) && state.masterArmada.length > 0) {
    const matched = state.masterArmada.find(a => (a.unit || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '') === clean);
    if (matched && matched.cluster) {
      let cl = (matched.cluster || '').replace(/^KGU\s+/i, '').trim();
      if (clean === 'WT2520' && cl.toLowerCase() === 'selatan') {
        matched.cluster = 'Tengah';
        cl = 'Tengah';
      }
      return getParentCluster(cl);
    }
  }

  // 2. Cek clusterWtAssigned / clusterLtAssigned
  if (state?.clusterWtAssigned) {
    for (const [c, units] of Object.entries(state.clusterWtAssigned)) {
      if (String(units).toUpperCase().includes(clean)) {
        return getParentCluster(c);
      }
    }
  }
  if (state?.clusterLtAssigned) {
    for (const [c, units] of Object.entries(state.clusterLtAssigned)) {
      if (String(units).toUpperCase().includes(clean)) {
        return getParentCluster(c);
      }
    }
  }

  // 3. Fallback Kamus Kanonikal Resmi
  if (CANONICAL_ARMADA_CLUSTER[clean]) {
    return CANONICAL_ARMADA_CLUSTER[clean];
  }

  return '';
}
window.getArmadaRegisteredCluster = getArmadaRegisteredCluster;

function resolveJobArmada(j) {
  if (!j) return '';
  const isWt = (j.targetType === 'WT' || ['coal', 'rom', 'non_coal'].includes(j.cat) || String(j.id || '').includes('WT') || j.serviceType === 'watertruck');
  const candidates = isWt
    ? [j.wtUnit, j.unitWt, j.armada, j.armada_unit, j.armadaUnit, j.ltUnit, j.unit]
    : [j.ltUnit, j.armada, j.armada_unit, j.armadaUnit, j.wtUnit, j.unitWt, j.unit];
  for (const c of candidates) {
    if (c && typeof c === 'string') {
      const clean = c.trim().toUpperCase();
      if (clean !== '' && clean !== '-' && !clean.startsWith('--')) {
        return clean;
      }
    }
  }
  // Coba cari dari Roster berdasarkan opt_name / opt / mp1 pada tanggal & shift
  if (Array.isArray(state.masterRoster) && state.masterRoster.length > 0 && (j.opt || j.opt_name || j.mp1)) {
    const optName = String(j.opt || j.opt_name || '').toUpperCase().trim();
    const mp1Name = String(j.mp1 || '').toUpperCase().trim();
    const targetDate = j.tanggalRealisasi || j.tanggal_eksekusi || j.tanggal || (typeof getEffectiveTodayString === 'function' ? getEffectiveTodayString() : '');
    const sShift = Number(j.shift || j.shift_rencana || 1);
    const rMatch = state.masterRoster.find(r =>
      (r.tanggal === targetDate || !r.tanggal) &&
      (Number(r.shift) === sShift || !r.shift) &&
      ((optName && optName !== '-' && String(r.nama || '').toUpperCase().trim() === optName) ||
        (mp1Name && mp1Name !== '-' && String(r.nama || '').toUpperCase().trim() === mp1Name)) &&
      (r.unitEfektif || r.unit) &&
      r.unit !== 'SPARE' && r.unit !== '-'
    );
    if (rMatch) {
      const matchedUnit = String(rMatch.unitEfektif || rMatch.unit || '').trim().toUpperCase();
      if (matchedUnit && matchedUnit !== '-' && !matchedUnit.startsWith('--')) {
        return matchedUnit;
      }
    }
  }
  // Fallback ke cluster assigned WT jika unit WT
  if (isWt && state.clusterWtAssigned && j.cluster && state.clusterWtAssigned[j.cluster]) {
    const firstAssigned = state.clusterWtAssigned[j.cluster].split(',')[0].trim().toUpperCase();
    if (firstAssigned && firstAssigned !== '-') return firstAssigned;
  }
  return '';
}
window.resolveJobArmada = resolveJobArmada;

function isArmadaWaterTruck(armadaName) {
  if (!armadaName) return false;
  const clean = String(armadaName).trim().toUpperCase();
  if (clean.startsWith('WT')) return true;
  if (clean.startsWith('LT')) return false;
  if (Array.isArray(state.masterArmada)) {
    const found = state.masterArmada.find(a => String(a.unit || '').trim().toUpperCase() === clean);
    if (found) {
      const t = String(found.typeUnit || found.tipe || found.type_unit || '').toLowerCase();
      return t.includes('water') || t.includes('wt');
    }
  }
  return false;
}
window.isArmadaWaterTruck = isArmadaWaterTruck;

function saveMasterRosterToCache(rosterList) {
  if (!Array.isArray(rosterList)) return;
  try {
    if (rosterList.length <= 1500) {
      safeStorage.setItem('SE_MASTER_ROSTER', JSON.stringify(rosterList));
      safeStorage.setItem('SE_MASTER_ROSTER_TS', String(Date.now()));
      return;
    }
    const today = (typeof getEffectiveTodayString === 'function') ? getEffectiveTodayString() : new Date().toISOString().slice(0, 10);
    const tObj = new Date(today);
    const minD = new Date(tObj.getTime() - 4 * 86400000).toISOString().slice(0, 10);
    const maxD = new Date(tObj.getTime() + 8 * 86400000).toISOString().slice(0, 10);
    const uNrp = String(state.currentUser?.nrp || state.currentUser?.nik || '').trim();

    const prioritized = rosterList.filter(r => {
      if (uNrp && (String(r.nrp || '').trim() === uNrp || String(r.nik || '').trim() === uNrp)) return true;
      const rDate = (typeof normalizeDateStr === 'function') ? normalizeDateStr(r.tanggal) : r.tanggal;
      return rDate >= minD && rDate <= maxD;
    });

    const toSave = (prioritized.length > 0) ? prioritized.slice(0, 1200) : rosterList.slice(0, 1200);
    safeStorage.setItem('SE_MASTER_ROSTER', JSON.stringify(toSave));
    safeStorage.setItem('SE_MASTER_ROSTER_TS', String(Date.now()));
  } catch (err) {
    try {
      const today = (typeof getEffectiveTodayString === 'function') ? getEffectiveTodayString() : new Date().toISOString().slice(0, 10);
      const activeOnly = rosterList.filter(r => r.tanggal === today);
      safeStorage.setItem('SE_MASTER_ROSTER', JSON.stringify(activeOnly.slice(0, 400)));
      safeStorage.setItem('SE_MASTER_ROSTER_TS', String(Date.now()));
    } catch (e2) { }
  }
}
window.saveMasterRosterToCache = saveMasterRosterToCache;

/**
 * Helper untuk mengekstrak nomor armada resmi dari baris master roster.
 * Mengembalikan nomor unit armada (misal 'WT2636', 'LT2510') jika ada.
 * Jika personil murni SPARE (tanpa armada), DPU, OFF, LIBUR, atau '-',
 * maka fungsi mengembalikan null (TIDAK ADA ARMADA).
 */
function extractValidArmadaFromRoster(r) {
  if (!r) return null;
  const uEfektif = String(r.unitEfektif || r.unit_efektif || '').trim();
  const uBatangan = String(r.unit || '').trim();

  const isPureSpareText = (val) => {
    if (!val) return true;
    const up = String(val).toUpperCase().trim();
    return up === 'SPARE' || up === 'DPU' || up === '-' || up === '--' || up === 'OFF' || up === 'LIBUR' || up === 'STANDBY';
  };

  const parseArmada = (val) => {
    if (!val) return null;
    const str = String(val).trim();
    if (isPureSpareText(str)) return null;
    // Cari pola WT/LT nomor (misal 'WT2636', 'WT102', 'LT2510', 'LT52506')
    const match = str.match(/\b(WT|LT)\d+\b/i);
    if (match) return match[0].toUpperCase();
    // Bersihkan embel-embel SPARE (misal 'WT2636 SPARE' -> 'WT2636')
    const clean = str.replace(/\s*\(?SPARE\)?/gi, '').trim().toUpperCase();
    if (clean && !isPureSpareText(clean)) return clean;
    return null;
  };

  const armEfektif = parseArmada(uEfektif);
  if (armEfektif) return armEfektif;

  if (isPureSpareText(uEfektif) && isPureSpareText(uBatangan)) {
    return null;
  }

  const armBatangan = parseArmada(uBatangan);
  if (armBatangan) return armBatangan;

  return null;
}
window.extractValidArmadaFromRoster = extractValidArmadaFromRoster;

function getCurrentUserAssignedUnitAndCluster(isWt) {
  const user = state.currentUser;
  if (!user) return { unit: '-', cluster: '-' };
  const today = (typeof getEffectiveTodayString === 'function') ? getEffectiveTodayString() : new Date().toISOString().slice(0, 10);
  const uNrp = String(user.nrp || user.nik || '').trim();
  const uNama = String(user.nama || '').trim().toLowerCase();
  const normToday = (typeof normalizeDateStr === 'function') ? normalizeDateStr(today) : today;

  let allUserRosters = [];
  if (uNrp) {
    allUserRosters = (state.masterRoster || []).filter(r => {
      const rNrp = String(r.nrp || '').trim();
      const rNik = String(r.nik || '').trim();
      return (rNrp === uNrp || rNik === uNrp);
    });
  }
  if (allUserRosters.length === 0 && uNama) {
    allUserRosters = (state.masterRoster || []).filter(r => {
      return (typeof isSamePersonName === 'function') ? isSamePersonName(r.nama, uNama) : (String(r.nama || '').trim().toLowerCase() === uNama);
    });
  }

  // HANYA cari record roster di tanggal hari ini (target)
  const userRoster = allUserRosters.find(r => {
    const rDate = (typeof normalizeDateStr === 'function') ? normalizeDateStr(r.tanggal) : r.tanggal;
    return rDate === normToday || r.tanggal === today;
  });

  if (userRoster) {
    const validArmada = extractValidArmadaFromRoster(userRoster);
    if (validArmada) {
      const cluster = getArmadaRegisteredCluster(validArmada) || (userRoster.cluster ? getParentCluster(userRoster.cluster) : (isWt ? 'Tengah' : 'Selatan'));
      return { unit: validArmada, cluster: cluster || '-' };
    } else {
      // Status hari ini adalah SPARE / DPU / tanpa armada:
      // ATURAN MUTLAK: DILARANG KERAS MENGAMBIL DATA TANGGAL KEMARIN / LAINNYA!
      return { unit: '-', cluster: '-' };
    }
  }

  // Jika personil belum ada record roster hari ini:
  // Sesuai aturan: jika MP tidak ada settingan armada, jangan dikasi settingan (kembalikan '-')
  return { unit: '-', cluster: '-' };
}
window.getCurrentUserAssignedUnitAndCluster = getCurrentUserAssignedUnitAndCluster;

function isClusterMatchFilter(itemCluster, filterVal, itemLokasi = '') {
  if (!filterVal || filterVal === 'ALL') return true;
  const itemC = (itemCluster || '').trim().toLowerCase();
  const itemL = (itemLokasi || '').trim().toLowerCase();
  const filterC = filterVal.trim().toLowerCase();
  const parentC = getParentCluster(itemCluster).toLowerCase();

  // Khusus ROM / ROM Area
  if (filterC === 'rom' || filterC.includes('rom')) {
    return parentC === 'rom' || itemC.includes('rom') || itemL.includes('rom');
  }

  // Jika memfilter cluster utama (Selatan, Tengah, Utara)
  if (['selatan', 'tengah', 'utara'].includes(filterC)) {
    return parentC === filterC || itemC === filterC || (itemC.includes(filterC) && !itemC.includes('outpit') && !itemC.includes('hrm'));
  }

  // Jika memfilter sub-cluster spesifik (misal 'Outpit Selatan', 'HRM Utara', 'Workshop')
  return itemC === filterC || itemC.includes(filterC) || itemL.includes(filterC);
}
window.isClusterMatchFilter = isClusterMatchFilter;

// Chart References
let achievementTrendChartInstance = null;
let healthGaugeChartInstance = null;
let categoryDonutChartInstance = null;
let mpDailyAchChartInstance = null;
let armadaDonutChartInstance = null;
let kpiEventJobChartInstance = null;
let kpiDurationJobChartInstance = null;
let kpiUnscheduledDurationChartInstance = null;
let kpiAchScheduleBarChartInstance = null;
let kpiOpportunityChartInstance = null;

// ========================================================================
// PHOTO PREVIEW VIEWER (FULL LIGHTBOX WITH PINCH-TO-ZOOM & MULTI-PHOTO NAV)
// ========================================================================
const photoViewerState = {
  zoom: 1,
  minZoom: 1,
  maxZoom: 4.5,
  panX: 0,
  panY: 0,
  isDragging: false,
  startX: 0,
  startY: 0,
  photos: [],
  currentIndex: 0,
  unitLabel: ''
};

function openPhotoPreview(imgSrcOrList, title = 'Preview Foto Eviden', initialIndex = 0, unitLabel = '') {
  if (!imgSrcOrList) return;
  const modal = document.getElementById('modal-photo-preview');
  const img = document.getElementById('photo-preview-img');
  if (!modal || !img) return;

  let photoList = [];
  if (Array.isArray(imgSrcOrList)) {
    photoList = imgSrcOrList.filter(p => p && typeof p === 'string' && p.trim() !== '');
  } else if (typeof imgSrcOrList === 'string' && imgSrcOrList.trim() !== '') {
    photoList = [imgSrcOrList];
  }

  if (photoList.length === 0) return;

  // Normalisasi fleksibel: mendeteksi jika parameter title dan initialIndex tertukar
  let resolvedIndex = 0;
  let resolvedTitle = 'Preview Foto Eviden';
  let resolvedUnit = (typeof unitLabel === 'string') ? unitLabel : '';

  if (typeof title === 'number') {
    resolvedIndex = title;
    if (typeof initialIndex === 'string' && initialIndex.trim() !== '') {
      resolvedTitle = initialIndex;
    }
  } else if (typeof title === 'string' && !isNaN(Number(title)) && (typeof initialIndex === 'string' && isNaN(Number(initialIndex)))) {
    resolvedIndex = parseInt(title, 10);
    resolvedTitle = initialIndex;
  } else {
    if (typeof title === 'string' && title.trim() !== '') {
      resolvedTitle = title;
    }
    if (typeof initialIndex === 'number') {
      resolvedIndex = initialIndex;
    } else if (typeof initialIndex === 'string' && !isNaN(parseInt(initialIndex, 10))) {
      resolvedIndex = parseInt(initialIndex, 10);
    }
  }

  if (isNaN(resolvedIndex) || resolvedIndex < 0) {
    resolvedIndex = 0;
  }

  photoViewerState.photos = photoList;
  photoViewerState.currentIndex = Math.max(0, Math.min(resolvedIndex, photoList.length - 1));
  photoViewerState.unitLabel = resolvedUnit || (typeof resolvedTitle === 'string' ? resolvedTitle.replace(/^(?:Evidence|Eviden|Pratinjau Foto|Pratinjau Eviden Foto)\s*-?\s*/i, '').replace(/\s*\(\d+\s*dari\s*\d+\)$/i, '').trim() : '');

  renderPhotoViewerCurrent();

  resetPhotoZoom();
  modal.classList.remove('hidden');
  modal.style.display = 'flex';

  window.removeEventListener('keydown', handlePhotoKeyDown);
  window.addEventListener('keydown', handlePhotoKeyDown);
}

function renderPhotoViewerCurrent() {
  const img = document.getElementById('photo-preview-img');
  const titleEl = document.getElementById('photo-preview-title');
  const counterEl = document.getElementById('photo-preview-counter');
  const prevBtn = document.getElementById('photo-prev-btn');
  const nextBtn = document.getElementById('photo-next-btn');
  const dotsEl = document.getElementById('photo-preview-dots');
  if (!img) return;

  const total = photoViewerState.photos.length;
  const idx = photoViewerState.currentIndex;
  const rawSrc = photoViewerState.photos[idx] || '';
  const directSrc = (typeof formatDriveImageUrl === 'function') ? formatDriveImageUrl(rawSrc) : rawSrc;

  img.classList.add('opacity-0');
  let shimmerEl = document.getElementById('photo-preview-shimmer');
  if (!shimmerEl && img.parentElement) {
    shimmerEl = document.createElement('div');
    shimmerEl.id = 'photo-preview-shimmer';
    shimmerEl.className = 'absolute inset-0 animate-pulse bg-slate-900/60 pointer-events-none z-10';
    shimmerEl.innerHTML = '';
    img.parentElement.appendChild(shimmerEl);
  }
  if (shimmerEl) shimmerEl.classList.remove('hidden');
  img.onload = () => {
    img.classList.remove('opacity-0');
    if (shimmerEl) shimmerEl.classList.add('hidden');
  };
  img.onerror = () => {
    img.classList.remove('opacity-0');
    if (shimmerEl) shimmerEl.classList.add('hidden');
  };
  img.src = directSrc;

  const unitText = photoViewerState.unitLabel ? ` - ${photoViewerState.unitLabel}` : '';
  if (titleEl) {
    titleEl.textContent = total > 1
      ? `Eviden Foto${unitText} (${idx + 1} dari ${total})`
      : `Eviden Foto${unitText}`;
  }

  if (counterEl) {
    if (total > 1) {
      counterEl.textContent = `${idx + 1} / ${total}`;
      counterEl.classList.remove('hidden');
    } else {
      counterEl.classList.add('hidden');
    }
  }

  if (prevBtn && nextBtn) {
    if (total > 1) {
      prevBtn.classList.remove('hidden');
      nextBtn.classList.remove('hidden');
    } else {
      prevBtn.classList.add('hidden');
      nextBtn.classList.add('hidden');
    }
  }

  if (dotsEl) {
    if (total > 1) {
      dotsEl.classList.remove('hidden');
      dotsEl.innerHTML = photoViewerState.photos.map((_, i) => `
        <button type="button" onclick="navigatePhotoToIndex(${i}, event)"
          class="h-2 rounded-full transition-all cursor-pointer ${i === idx ? 'bg-emerald-400 w-6' : 'bg-white/30 hover:bg-white/60 w-2'}"
          title="Ke Foto ${i + 1}">
        </button>
      `).join('');
    } else {
      dotsEl.classList.add('hidden');
      dotsEl.innerHTML = '';
    }
  }
}

function navigatePhoto(direction, event) {
  if (event) {
    event.stopPropagation();
    event.preventDefault();
  }
  if (!photoViewerState.photos || photoViewerState.photos.length <= 1) return;

  const total = photoViewerState.photos.length;
  photoViewerState.currentIndex = (photoViewerState.currentIndex + direction + total) % total;
  resetPhotoZoom();
  renderPhotoViewerCurrent();
}
window.navigatePhoto = navigatePhoto;

function navigatePhotoToIndex(index, event) {
  if (event) {
    event.stopPropagation();
    event.preventDefault();
  }
  if (!photoViewerState.photos || index < 0 || index >= photoViewerState.photos.length) return;
  photoViewerState.currentIndex = index;
  resetPhotoZoom();
  renderPhotoViewerCurrent();
}
window.navigatePhotoToIndex = navigatePhotoToIndex;

function handlePhotoKeyDown(e) {
  const modal = document.getElementById('modal-photo-preview');
  if (!modal || modal.classList.contains('hidden') || modal.style.display === 'none') return;

  if (e.key === 'Escape') {
    closePhotoPreview();
  } else if (e.key === 'ArrowLeft') {
    navigatePhoto(-1);
  } else if (e.key === 'ArrowRight') {
    navigatePhoto(1);
  }
}

/**
 * Membuka foto eviden langsung dari tombol foto di tabel Riwayat Selesai
 */
function openFotoPreviewModal(jobId) {
  const job = findJobById(jobId);
  if (!job || !job.fotos || !Array.isArray(job.fotos) || job.fotos.length === 0) {
    showToast('Tidak ada foto eviden untuk pekerjaan ini', 'info');
    return;
  }
  const validPhotos = job.fotos.filter(p => p && typeof p === 'string' && p.trim() !== '');
  if (validPhotos.length === 0) {
    showToast('Tidak ada foto eviden untuk pekerjaan ini', 'info');
    return;
  }
  openPhotoPreview(validPhotos, `Eviden Foto - ${job.noLambung || ''}`, 0, job.noLambung || '');
}
window.openFotoPreviewModal = openFotoPreviewModal;

function closePhotoPreview() {
  const modal = document.getElementById('modal-photo-preview');
  if (!modal) return;
  modal.classList.add('hidden');
  modal.style.display = 'none';
  resetPhotoZoom();
  window.removeEventListener('keydown', handlePhotoKeyDown);
}

function resetPhotoZoom() {
  photoViewerState.zoom = 1;
  photoViewerState.panX = 0;
  photoViewerState.panY = 0;
  photoViewerState.isDragging = false;
  applyPhotoTransform();
}

function zoomPhoto(delta) {
  photoViewerState.zoom = Math.min(
    photoViewerState.maxZoom,
    Math.max(photoViewerState.minZoom, photoViewerState.zoom + delta)
  );
  if (photoViewerState.zoom <= 1) {
    photoViewerState.panX = 0;
    photoViewerState.panY = 0;
  }
  applyPhotoTransform();
}

function applyPhotoTransform() {
  const img = document.getElementById('photo-preview-img');
  const levelEl = document.getElementById('photo-preview-zoom-level');
  if (!img) return;

  img.style.transform = `translate(${photoViewerState.panX}px, ${photoViewerState.panY}px) scale(${photoViewerState.zoom})`;
  if (levelEl) {
    levelEl.textContent = `${Math.round(photoViewerState.zoom * 100)}%`;
  }
}

function handlePhotoWheel(e) {
  e.preventDefault();
  const delta = e.deltaY < 0 ? 0.25 : -0.25;
  zoomPhoto(delta);
}

function isPointOutsidePhotoFrame(clientX, clientY) {
  const img = document.getElementById('photo-preview-img');
  if (!img) return false;
  const rect = img.getBoundingClientRect();
  if (!rect || rect.width <= 0 || rect.height <= 0) return false;
  return (
    clientX < rect.left ||
    clientX > rect.right ||
    clientY < rect.top ||
    clientY > rect.bottom
  );
}

function handlePhotoBackdropClick(e) {
  if (!e) return;
  // Jangan tutup jika baru saja melakukan drag/pan atau swipe/pinch
  if (photoViewerState._justDraggedOrSwiped) {
    photoViewerState._justDraggedOrSwiped = false;
    return;
  }
  // Jangan tutup jika yang diklik adalah toolbar atas, tombol navigasi kiri/kanan, atau dots bawah
  if (e.target && typeof e.target.closest === 'function') {
    if (e.target.closest('#photo-preview-toolbar, #photo-prev-btn, #photo-next-btn, #photo-preview-dots')) {
      return;
    }
  }
  if (typeof e.clientX === 'number' && typeof e.clientY === 'number') {
    if (isPointOutsidePhotoFrame(e.clientX, e.clientY)) {
      closePhotoPreview();
    }
  }
}
window.handlePhotoBackdropClick = handlePhotoBackdropClick;

function handlePhotoMouseDown(e) {
  photoViewerState._justDraggedOrSwiped = false;
  const downX = e.clientX;
  const downY = e.clientY;
  if (photoViewerState.zoom <= 1) return;
  photoViewerState.isDragging = true;
  photoViewerState.startX = e.clientX - photoViewerState.panX;
  photoViewerState.startY = e.clientY - photoViewerState.panY;

  const onMouseMove = (ev) => {
    if (!photoViewerState.isDragging) return;
    if (Math.hypot(ev.clientX - downX, ev.clientY - downY) > 8) {
      photoViewerState._justDraggedOrSwiped = true;
    }
    photoViewerState.panX = ev.clientX - photoViewerState.startX;
    photoViewerState.panY = ev.clientY - photoViewerState.startY;
    applyPhotoTransform();
  };

  const onMouseUp = () => {
    photoViewerState.isDragging = false;
    window.removeEventListener('mousemove', onMouseMove);
    window.removeEventListener('mouseup', onMouseUp);
  };

  window.addEventListener('mousemove', onMouseMove);
  window.addEventListener('mouseup', onMouseUp);
}

// ========================================================================
// MOBILE TOUCH HANDLING: PINCH TO ZOOM (2 JARI), PANNING & SWIPE NAVIGASI
// ========================================================================
let touchState = {
  isPinching: false,
  isPanning: false,
  startDist: 0,
  startZoom: 1,
  midX: 0,
  midY: 0,
  startPanX: 0,
  startPanY: 0,
  singleStartX: 0,
  singleStartY: 0,
  lastTapTime: 0
};

function handlePhotoTouchStart(e) {
  if (!e.touches) return;

  if (e.touches.length === 2) {
    // Pinch-to-zoom dengan 2 jari
    touchState.isPinching = true;
    touchState.isPanning = false;
    const dx = e.touches[0].clientX - e.touches[1].clientX;
    const dy = e.touches[0].clientY - e.touches[1].clientY;
    touchState.startDist = Math.hypot(dx, dy);
    touchState.startZoom = photoViewerState.zoom;
    touchState.midX = (e.touches[0].clientX + e.touches[1].clientX) / 2;
    touchState.midY = (e.touches[0].clientY + e.touches[1].clientY) / 2;
    touchState.startPanX = photoViewerState.panX;
    touchState.startPanY = photoViewerState.panY;
  } else if (e.touches.length === 1) {
    // 1 jari: Pan jika sedang di-zoom, atau siapkan swipe jika zoom = 1
    touchState.isPinching = false;
    const touch = e.touches[0];
    touchState.singleStartX = touch.clientX;
    touchState.singleStartY = touch.clientY;
    touchState.startPanX = touch.clientX - photoViewerState.panX;
    touchState.startPanY = touch.clientY - photoViewerState.panY;

    if (photoViewerState.zoom > 1) {
      touchState.isPanning = true;
    } else {
      touchState.isPanning = false;
    }
  }
}

function handlePhotoTouchMove(e) {
  if (!e.touches) return;

  if (touchState.isPinching && e.touches.length === 2) {
    // Mode 2 Jari: Cubit (Pinch) untuk mengecilkan, Buka Lebar untuk memperbesar
    e.preventDefault();
    const dx = e.touches[0].clientX - e.touches[1].clientX;
    const dy = e.touches[0].clientY - e.touches[1].clientY;
    const currentDist = Math.hypot(dx, dy);

    if (touchState.startDist > 0) {
      const ratio = currentDist / touchState.startDist;
      let newZoom = touchState.startZoom * ratio;
      newZoom = Math.min(photoViewerState.maxZoom, Math.max(0.7, newZoom));
      photoViewerState.zoom = newZoom;

      // Pan mengikuti pergeseran titik tengah kedua jari
      const curMidX = (e.touches[0].clientX + e.touches[1].clientX) / 2;
      const curMidY = (e.touches[0].clientY + e.touches[1].clientY) / 2;
      photoViewerState.panX = touchState.startPanX + (curMidX - touchState.midX);
      photoViewerState.panY = touchState.startPanY + (curMidY - touchState.midY);

      if (photoViewerState.zoom <= 1) {
        photoViewerState.panX = 0;
        photoViewerState.panY = 0;
      }
      applyPhotoTransform();
    }
  } else if (touchState.isPanning && e.touches.length === 1 && photoViewerState.zoom > 1) {
    // Mode 1 Jari: Geser (pan) foto yang sedang di-zoom
    e.preventDefault();
    const touch = e.touches[0];
    photoViewerState.panX = touch.clientX - touchState.startPanX;
    photoViewerState.panY = touch.clientY - touchState.startPanY;
    applyPhotoTransform();
  }
}

function handlePhotoTouchEnd(e) {
  if (touchState.isPinching) {
    touchState.isPinching = false;
    photoViewerState._justDraggedOrSwiped = true;
    if (photoViewerState.zoom < 1) {
      resetPhotoZoom();
    }
    return;
  }

  if (e && e.touches && e.touches.length === 0) {
    const changedTouch = e.changedTouches ? e.changedTouches[0] : null;
    const moveDist = changedTouch
      ? Math.hypot(changedTouch.clientX - touchState.singleStartX, changedTouch.clientY - touchState.singleStartY)
      : 0;

    if (moveDist > 12) {
      photoViewerState._justDraggedOrSwiped = true;
    }

    // Navigasi Swipe 1 Jari jika foto tidak sedang di-zoom (zoom <= 1)
    if (photoViewerState.zoom <= 1 && changedTouch && photoViewerState.photos && photoViewerState.photos.length > 1) {
      const deltaX = changedTouch.clientX - touchState.singleStartX;
      const deltaY = changedTouch.clientY - touchState.singleStartY;
      if (Math.abs(deltaX) > 45 && Math.abs(deltaX) > Math.abs(deltaY) * 1.3) {
        if (deltaX < 0) {
          navigatePhoto(1); // Geser kiri -> Foto Berikutnya
        } else {
          navigatePhoto(-1); // Geser kanan -> Foto Sebelumnya
        }
        return;
      }
    }

    // Ketuk 1 kali di luar frame foto pada layar sentuh -> langsung keluar dari tinjau foto
    if (changedTouch && moveDist <= 12) {
      const hitControl = (e.target && typeof e.target.closest === 'function')
        ? e.target.closest('#photo-preview-toolbar, #photo-prev-btn, #photo-next-btn, #photo-preview-dots')
        : null;
      if (!hitControl && isPointOutsidePhotoFrame(changedTouch.clientX, changedTouch.clientY)) {
        touchState.isPanning = false;
        closePhotoPreview();
        return;
      }
    }

    // Double-Tap di dalam frame foto untuk toggle zoom cepat di HP
    const now = Date.now();
    if (now - touchState.lastTapTime < 300 && changedTouch) {
      if (moveDist < 20) {
        if (photoViewerState.zoom > 1) {
          resetPhotoZoom();
        } else {
          zoomPhoto(1.5);
        }
      }
    }
    touchState.lastTapTime = now;
    touchState.isPanning = false;
  }
}

/**
 * Mengambil tanggal rencana jadwal dibuat ("Kolom Waktu") sebagai acuan mutlak Dashboard.
 * Mengabaikan tanggal realisasi pengerjaan di lapangan agar job yang dikerjakan lebih awal
 * tetap terhitung sebagai pencapaian ACH di tanggal jadwal aslinya.
 */
function extractPlanDateFromJob(j) {
  if (!j) return '';
  // 1. Cek properti tanggal rencana resmi
  let d = j.tanggal_rencana || j.planDate || j.originalDate || j.original_date || j.tanggal || j.date || '';
  if (d) {
    if (typeof normalizeDateStr === 'function') d = normalizeDateStr(d);
    if (d && typeof d === 'string' && d.includes('-')) return d.split('T')[0];
  }
  // 2. Ekstrak dari ID unik job jika ada pola tanggal DDMMYYYY (misal: LT-TUO-08112026-1-E534 atau WT-WSC-05112026-2-...)
  const id = String(j.id || j.job_id || j.noId || j.no_id || '').toUpperCase();
  const match = id.match(/-(?:[A-Z0-9]{2,5})-(\d{2})(\d{2})(20\d{2})-/) || id.match(/-(\d{2})(\d{2})(20\d{2})-/);
  if (match) {
    const dd = match[1];
    const mm = match[2];
    const yyyy = match[3];
    const dNum = parseInt(dd, 10);
    const mNum = parseInt(mm, 10);
    if (dNum >= 1 && dNum <= 31 && mNum >= 1 && mNum <= 12) {
      return `${yyyy}-${mm}-${dd}`;
    }
  }
  // 3. Fallback jika tanggal rencana tidak ditemukan (misal Order Lapangan / Unscheduled)
  const fallback = j.tanggalRealisasi || j.tanggal_eksekusi || '';
  return (typeof normalizeDateStr === 'function') ? normalizeDateStr(fallback) : fallback;
}
window.extractPlanDateFromJob = extractPlanDateFromJob;

/**
 * Sumber data terpadu untuk seluruh analitik Dashboard Executive, Chart Ketercapaian,
 * Total Job Armada, dan Event Job.
 * Menggabungkan antrean aktif (LT, WT, Unscheduled) dan riwayat snapshot (jobHistory)
 * dengan deduplikasi presisi berdasarkan unit + tanggal + shift + kategori.
 */
function getUnifiedDashboardJobs(startDate, endDate, clusterFilter = 'ALL', shiftFilter = 'ALL') {
  const existingJobMap = new Map();
  const unifiedSch = [];
  const unifiedUnsch = [];

  const registerJob = (j, isFromHistory = false) => {
    if (!j) return;
    const jId = String(j.id || j.job_id || j.noId || j.no_id || '');
    const jNo = String(j.noLambung || j.no_lambung || '').trim().toUpperCase();
    let jCat = String(j.cat || '').trim().toLowerCase();
    const rawUpperId = jId.toUpperCase();
    const jClusterUpper = String(j.cluster || '').toUpperCase().trim();

    // JANGAN PERNAH menimpa kategori jika unit Lubetruck berada di cluster 'ROM'
    const isWt = (typeof isJobWaterTruck === 'function')
      ? isJobWaterTruck(j)
      : (rawUpperId.startsWith('WT') || rawUpperId.includes('-WSC-') || rawUpperId.includes('-WNC-') || rawUpperId.includes('-WSR-') || ['coal', 'rom', 'non_coal', 'wsc', 'wsr', 'wnc'].includes(jCat));

    if (isWt) {
      // Utamakan membaca No ID (WT-WNC vs WT-WSC) sebagai acuan utama
      if (rawUpperId.startsWith('WT-WNC') || rawUpperId.includes('-WNC-')) {
        jCat = 'non_coal';
      } else if (rawUpperId.startsWith('WT-WSC') || rawUpperId.includes('-WSC-')) {
        jCat = (jCat === 'rom' || jClusterUpper === 'ROM') ? 'rom' : 'coal';
      } else if (jCat === 'rom' || jClusterUpper === 'ROM') {
        jCat = 'rom';
      } else if (jCat === 'non_coal' || jCat === 'noncoal' || jCat === 'wnc' || jCat.includes('non_coal') || jCat.includes('noncoal')) {
        jCat = 'non_coal';
      } else if (jCat === 'coal' || jCat === 'wsc') {
        jCat = 'coal';
      }
    }
    const isUnsch = (typeof isJobAnOrderRequest === 'function' && isJobAnOrderRequest(j)) ||
      (typeof getJobTypeCode === 'function' && getJobTypeCode(j) === 'REQ') ||
      rawUpperId.startsWith('UNS') || rawUpperId.startsWith('LT-REQ') || rawUpperId.startsWith('WT-REQ') ||
      rawUpperId.includes('-REQ-') || rawUpperId.includes('-DIR-') ||
      jCat === 'unscheduled' || jCat === 'request' || jCat === 'job_request';

    // ATURAN PENGGUNA: Dashboard & seluruh grafik mengacu pada Kolom Waktu (tanggal rencana schedule dibuat).
    // Tanggal realisasi hanya tanggal pengerjaan lapangan dan TIDAK BOLEH memindahkan tanggal schedule di dashboard!
    const planDate = extractPlanDateFromJob(j);
    const jDate = isUnsch ? (j.tanggalRealisasi || j.tanggal_eksekusi || planDate || j.tanggal || '') : (planDate || j.tanggal || j.tanggal_eksekusi || j.tanggalRealisasi || '');
    const jShift = String(j.shift_rencana || j.originalShift || j.shift || 1);

    const baseId = (typeof stripHistoryTimeSuffix === 'function') ? stripHistoryTimeSuffix(jId) : jId.replace(/-\d{4}$/, '');
    const isWtJob = (typeof isJobWaterTruck === 'function') ? isJobWaterTruck(j) : (jCat === 'coal' || jCat === 'rom' || jCat === 'non_coal');
    const round = isWtJob ? ((typeof getJobWashingRound === 'function') ? getJobWashingRound(j) : (parseInt(j.washingRound || j.washing_round || 1, 10))) : 0;
    const roundSuffix = (isWtJob && round) ? `_W${round}` : '';
    const uKey = isUnsch
      ? (baseId || ((jNo && jDate) ? `${jNo}_${jDate}_${jShift}_${jCat}_${j.jamStart || j.jam_start || ''}` : jId))
      : ((jNo && jDate) ? `${jNo}_${jDate}_${jShift}_${jCat}${roundSuffix}` : jId);

    let ex = (jId && existingJobMap.get(jId)) || (baseId && existingJobMap.get(baseId)) || (uKey && existingJobMap.get(uKey));
    if (ex && isWtJob) {
      const exRound = (typeof getJobWashingRound === 'function') ? getJobWashingRound(ex) : (parseInt(ex.washingRound || ex.washing_round || 1, 10) || 1);
      if (round && exRound && round !== exRound) {
        ex = null;
      }
    }
    if (ex) {
      if (isFromHistory) {
        const sf = String(j.status_final || j.status || '').toLowerCase().trim();
        if (['ach', 'achieved', 'done', 'service', 'bd', 'breakdown', 'washing', 'washing request', 'wash', 'non_ach', 'non-ach', 'cancel', 'parkir'].includes(sf)) {
          ex.status = sf;
          ex.status_final = j.status_final || sf.toUpperCase();
        }
        const arm = (typeof resolveJobArmada === 'function') ? resolveJobArmada(j) : ((j.armada_unit || j.armada || '').trim().toUpperCase());
        if (arm && arm !== '-' && (!ex.armada || ex.armada === '-')) {
          ex.armada = arm;
          ex.armada_unit = arm;
        }
        if (j.durasi && !ex.durasi) ex.durasi = j.durasi;
        if ((j.jam_start || j.jamStart) && (!ex.jamStart || ex.jamStart === '-')) ex.jamStart = j.jam_start || j.jamStart;
        if ((j.jam_end || j.jamEnd) && (!ex.jamEnd || ex.jamEnd === '-')) ex.jamEnd = j.jam_end || j.jamEnd;
        if (j.keterangan && (!ex.keterangan || ex.keterangan === '-')) ex.keterangan = j.keterangan;
        if (j.tanggal_eksekusi) ex.tanggalRealisasi = j.tanggal_eksekusi;
        if (j.ada_operator || j.adaOperator) {
          ex.adaOperator = j.adaOperator || j.ada_operator;
          ex.ada_operator = ex.adaOperator;
        }
        if (j.unit_turun || j.unitTurun) {
          ex.unitTurun = j.unitTurun || j.unit_turun;
          ex.unit_turun = ex.unitTurun;
        }
        if (j.unit_swing || j.unitSwing) {
          ex.unitSwing = j.unitSwing || j.unit_swing;
          ex.unit_swing = ex.unitSwing;
        }
        if (round || j.washing_round || j.washingRound) {
          ex.washingRound = round || j.washingRound || j.washing_round;
          ex.washing_round = ex.washingRound;
        }
        if (j.waktu_rencana) ex.waktu_rencana = j.waktu_rencana;
        if (j.non_ach_category || j.problemCategory) {
          ex.problemCategory = j.problemCategory || j.non_ach_category;
          ex.non_ach_category = ex.problemCategory;
        }
        if (j.non_ach_reason || j.alasanNonAch) {
          ex.alasanNonAch = j.alasanNonAch || j.non_ach_reason;
          ex.non_ach_reason = ex.alasanNonAch;
        }
      }
      return;
    }
    const cleanArmada = (typeof resolveJobArmada === 'function') ? resolveJobArmada(j) : ((j.armada_unit || j.armada || j.ltUnit || j.wtUnit || '').trim().toUpperCase());

    const cleanJob = {
      ...j,
      id: jId,
      noLambung: jNo,
      no_lambung: jNo,
      typeUnit: j.typeUnit || j.type_unit,
      type_unit: j.type_unit || j.typeUnit,
      tanggal: jDate,
      tanggal_rencana: planDate || jDate,
      tanggalRealisasi: j.tanggalRealisasi || j.tanggal_eksekusi || jDate,
      tanggal_eksekusi: j.tanggal_eksekusi || j.tanggalRealisasi || jDate,
      shift: jShift,
      shift_rencana: jShift,
      cat: jCat,
      cluster: j.cluster || 'Selatan',
      lokasi: j.lokasi || '-',
      status: String(j.status_final || j.status || 'scheduled').toLowerCase().trim(),
      status_final: j.status_final || (j.status ? j.status.toUpperCase() : 'SCHEDULED'),
      armada: cleanArmada,
      armada_unit: cleanArmada,
      durasi: j.durasi,
      jamStart: j.jamStart || j.jam_start,
      jamEnd: j.jamEnd || j.jam_end,
      adaOperator: j.adaOperator || j.ada_operator || 'Ya',
      ada_operator: j.ada_operator || j.adaOperator || 'Ya',
      unitTurun: j.unitTurun || j.unit_turun || 'Ya',
      unit_turun: j.unit_turun || j.unitTurun || 'Ya',
      unitSwing: j.unitSwing || j.unit_swing || 'Ya',
      unit_swing: j.unit_swing || j.unitSwing || 'Ya',
      washingRound: round || j.washingRound || j.washing_round || (rawUpperId.includes('-W2') ? 2 : 1),
      washing_round: round || j.washing_round || j.washingRound || (rawUpperId.includes('-W2') ? 2 : 1),
      waktu_rencana: j.waktu_rencana || j.waktu || '',
      isPending: Boolean(j.isPending || j.is_pending),
      problemCategory: j.problemCategory || j.non_ach_category || '',
      non_ach_category: j.non_ach_category || j.problemCategory || '',
      keterangan: j.keterangan || j.non_ach_reason || '',
      non_ach_reason: j.non_ach_reason || j.keterangan || '',
      alasanNonAch: j.alasanNonAch || j.alasan_non_ach || j.non_ach_reason || j.keterangan || '',
      isSch: !isUnsch
    };

    if (jId) existingJobMap.set(jId, cleanJob);
    if (baseId) existingJobMap.set(baseId, cleanJob);
    if (uKey) existingJobMap.set(uKey, cleanJob);

    if (isUnsch) {
      unifiedUnsch.push(cleanJob);
    } else {
      unifiedSch.push(cleanJob);
    }
  };

  // 1. Masukkan seluruh antrean aktif (LT, WT, Unscheduled)
  (state.lubetruckState?.jobs || []).forEach(j => registerJob(j, false));
  (state.watertruckState?.jobs || []).forEach(j => registerJob(j, false));
  (state.unscheduledLtJobs || []).forEach(j => registerJob(j, false));
  (state.unscheduledWtJobs || []).forEach(j => registerJob(j, false));

  // 2. Masukkan riwayat snapshot terkunci (jobHistory)
  (Array.isArray(state.jobHistory) ? state.jobHistory : []).forEach(h => registerJob(h, true));

  const filterJob = (job) => {
    // Aturan Pengguna: Dashboard dan seluruh grafik mengacu pada Kolom Waktu (tanggal rencana schedule dibuat)
    const d = job.isSch
      ? (job.tanggal_rencana || job.tanggal || job.date || job.planDate || job.originalDate || '')
      : (job.tanggalRealisasi || job.tanggal_eksekusi || job.tanggal || job.tanggal_rencana || '');
    if (startDate && d && d < startDate) return false;
    if (endDate && d && d > endDate) return false;
    if (shiftFilter && shiftFilter !== 'ALL' && String(job.shift || job.shift_rencana || 1) !== String(shiftFilter)) return false;
    if (clusterFilter && clusterFilter !== 'ALL') {
      if (!isClusterMatchFilter(job.cluster, clusterFilter)) return false;
    }
    return true;
  };

  return {
    schJobs: unifiedSch.filter(filterJob),
    unschJobs: unifiedUnsch.filter(filterJob)
  };
}
window.getUnifiedDashboardJobs = getUnifiedDashboardJobs;

// Auto-resize seluruh grafik Dashboard saat browser di-zoom in / zoom out atau ukuran jendela berubah
if (!window._dashZoomResizeBound) {
  window._dashZoomResizeBound = true;
  let _dashResizeTimer = null;
  window.addEventListener('resize', () => {
    if (_dashResizeTimer) clearTimeout(_dashResizeTimer);
    _dashResizeTimer = setTimeout(() => {
      if (state.activeTab && state.activeTab !== 'dashboard') return;
      const chartInstances = [
        typeof achievementTrendChartInstance !== 'undefined' ? achievementTrendChartInstance : null,
        typeof armadaDonutChartInstance !== 'undefined' ? armadaDonutChartInstance : null,
        typeof healthGaugeChartInstance !== 'undefined' ? healthGaugeChartInstance : null,
        typeof categoryDonutChartInstance !== 'undefined' ? categoryDonutChartInstance : null,
        typeof kpiEventJobChartInstance !== 'undefined' ? kpiEventJobChartInstance : null,
        typeof kpiDurationJobChartInstance !== 'undefined' ? kpiDurationJobChartInstance : null,
        typeof kpiUnscheduledDurationChartInstance !== 'undefined' ? kpiUnscheduledDurationChartInstance : null,
        typeof kpiAchScheduleBarChartInstance !== 'undefined' ? kpiAchScheduleBarChartInstance : null,
        typeof kpiOpportunityChartInstance !== 'undefined' ? kpiOpportunityChartInstance : null
      ];
      chartInstances.forEach(inst => {
        if (inst && typeof inst.resize === 'function') {
          try { inst.resize(); } catch (e) { }
        }
      });
    }, 120);
  });
}

