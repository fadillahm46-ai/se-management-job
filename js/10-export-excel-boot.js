/**
 * Memperbarui badge versi aplikasi secara otomatis berdasarkan
 * tanggal file index.html terakhir kali diubah / diedit.
 */
function updateAppVersionBadge() {
  const versionBadge = document.getElementById('app-version-badge');
  if (!versionBadge) return;

  try {
    let modDate = null;
    if (document.lastModified) {
      const parsed = new Date(document.lastModified);
      if (!isNaN(parsed.getTime()) && parsed.getFullYear() >= 2020) {
        modDate = parsed;
      }
    }

    if (!modDate) {
      modDate = new Date();
    }

    const yyyy = modDate.getFullYear();
    const mm = String(modDate.getMonth() + 1).padStart(2, '0');
    const dd = String(modDate.getDate()).padStart(2, '0');
    const hh = String(modDate.getHours()).padStart(2, '0');
    const min = String(modDate.getMinutes()).padStart(2, '0');

    versionBadge.textContent = `Versi: ${yyyy}.${mm}.${dd}-v1`;
    versionBadge.setAttribute('title', `Terakhir diedit: ${dd}/${mm}/${yyyy} ${hh}:${min}`);
  } catch (err) {
    console.warn('Gagal update badge versi:', err);
  }
}
window.updateAppVersionBadge = updateAppVersionBadge;


/**
 * Menampilkan menu layar penuh 'Lainnya' sesuai role pengguna (Admin / MP)
 */
function renderFullMoreMenu() {
  const role = state.currentUser?.role;
  const isGl = (role === 'gl' || role === 'group_leader');
  const isTrackOrBc = (role === 'track' || role === 'basecontrol' || role === 'base_control' || role === 'cmc');
  const isMp = (role === 'mp_lt' || role === 'mp_wt' || role === 'oilman' || role === 'washingman');
  const isOilman = (role === 'mp_lt' || role === 'oilman');
  const isWashingman = (role === 'mp_wt' || role === 'washingman' || state.currentUser?.nrp === 'wm');

  const trackBcGrid = document.getElementById('more-full-track-bc-grid');
  const adminGrid = document.getElementById('more-full-admin-grid');
  const glGrid = document.getElementById('more-full-gl-grid');
  const mpGrid = document.getElementById('more-full-mp-grid');
  const bottomLogoutSec = document.getElementById('more-full-bottom-logout-section');

  if (isGl) {
    if (trackBcGrid) trackBcGrid.classList.add('hidden');
    if (adminGrid) adminGrid.classList.add('hidden');
    if (glGrid) glGrid.classList.remove('hidden');
    if (mpGrid) mpGrid.classList.add('hidden');
    if (bottomLogoutSec) bottomLogoutSec.classList.remove('hidden');
  } else if (isTrackOrBc) {
    // Mode HP Track & Base Control: HANYA menampilkan Profil, Form Order, Job Request, Tombol Keluar
    if (trackBcGrid) trackBcGrid.classList.remove('hidden');
    if (adminGrid) adminGrid.classList.add('hidden');
    if (glGrid) glGrid.classList.add('hidden');
    if (mpGrid) mpGrid.classList.add('hidden');
    if (bottomLogoutSec) bottomLogoutSec.classList.add('hidden');
  } else if (isMp) {
    if (trackBcGrid) trackBcGrid.classList.add('hidden');
    if (adminGrid) adminGrid.classList.add('hidden');
    if (glGrid) glGrid.classList.add('hidden');
    if (mpGrid) mpGrid.classList.remove('hidden');
    if (bottomLogoutSec) bottomLogoutSec.classList.remove('hidden');

    const mpAirCleaner = document.getElementById('more-mp-full-aircleaner');
    const mpFlowMeter = document.getElementById('more-mp-full-flowmeter');
    const mpWashChecklistFull = document.getElementById('more-mp-full-wash-checklist');

    if (mpAirCleaner) {
      if (isOilman) mpAirCleaner.classList.remove('hidden');
      else mpAirCleaner.classList.add('hidden');
    }
    if (mpFlowMeter) {
      if (isOilman) mpFlowMeter.classList.remove('hidden');
      else mpFlowMeter.classList.add('hidden');
    }
    if (mpWashChecklistFull) {
      if (isWashingman) mpWashChecklistFull.classList.remove('hidden');
      else mpWashChecklistFull.classList.add('hidden');
    }
  } else {
    // Mode Admin / Planner
    if (trackBcGrid) trackBcGrid.classList.add('hidden');
    if (adminGrid) adminGrid.classList.remove('hidden');
    if (glGrid) glGrid.classList.add('hidden');
    if (mpGrid) mpGrid.classList.add('hidden');
    if (bottomLogoutSec) bottomLogoutSec.classList.remove('hidden');
    const fullMasterCard = document.getElementById('more-full-admin-master');
    if (fullMasterCard) {
      fullMasterCard.classList.toggle('hidden', String(role || '').toLowerCase() !== 'admin');
    }
  }
  if (isTrackOrBc) {
    const trackPicaInspCard = document.getElementById('more-full-track-pica-inspeksi');
    if (trackPicaInspCard) {
      trackPicaInspCard.classList.toggle('hidden', String(role || '').toLowerCase() !== 'track');
    }
  }
}
window.renderFullMoreMenu = renderFullMoreMenu;

/**
 * Membangun dataset jadwal (aoa) untuk ekspor Excel atau Salin Teks Clipboard
 * Format sesuai template baku lapangan untuk 7 kategori jadwal:
 * - Greasing Small Track
 * - Big Digger
 * - Air Cleaner
 * - Top Up Oil
 * - Washing Coal
 * - Washing ROM
 * - Washing Non Coal
 */
async function buildScheduleExportData(sourceType) {
  const role = state.currentUser?.role;
  const curRole = String(role || '').toLowerCase();
  if (!['admin', 'planner', 'basecontrol', 'base_control', 'bsc', 'track', 'tim_track', 'cmc', 'gl', 'group_leader'].includes(curRole)) {
    showToast('Akses ditolak: Fitur ini hanya tersedia untuk Admin Operasional, GL, dan Base Control.', 'error');
    return null;
  }

  // ON-DEMAND ARCHIVE FETCH SEBELUM EXPORT
  const sevenDaysAgo = (typeof getSevenDaysAgoDateString === 'function') ? getSevenDaysAgoDateString() : ((typeof getFourteenDaysAgoDateString === 'function') ? getFourteenDaysAgoDateString() : '');
  const hasMissingExportDate = (dStr) => {
    const nd = (typeof normalizeDateStr === 'function') ? normalizeDateStr(dStr) : String(dStr || '').split('T')[0];
    if (!nd) return false;
    if (window.globalDataCache?.loadedDates instanceof Set) return !window.globalDataCache.loadedDates.has(nd);
    return Boolean(sevenDaysAgo && nd < sevenDaysAgo);
  };
  if (typeof fetchArchiveJobsOnDemand === 'function') {
    if (sourceType === 'LT') {
      const filterDate = document.getElementById('lt-filter-date')?.value || state.lubetruckState?.filterDate || '';
      const normD = filterDate ? ((typeof normalizeDateStr === 'function') ? normalizeDateStr(filterDate) : String(filterDate).split('T')[0]) : '';
      if (normD && hasMissingExportDate(normD)) {
        showToast('Menyiapkan data arsip Lubetruck...', 'info');
        await fetchArchiveJobsOnDemand(normD, normD);
      }
    } else if (sourceType === 'WT') {
      const filterDate = document.getElementById('wt-filter-date')?.value || state.watertruckState?.filterDate || '';
      const normD = filterDate ? ((typeof normalizeDateStr === 'function') ? normalizeDateStr(filterDate) : String(filterDate).split('T')[0]) : '';
      if (normD && hasMissingExportDate(normD)) {
        showToast('Menyiapkan data arsip Water Truck...', 'info');
        await fetchArchiveJobsOnDemand(normD, normD);
      }
    }
  }

  let jobs = [];
  if (sourceType === 'LT') {
    const filterDate = document.getElementById('lt-filter-date')?.value || state.lubetruckState?.filterDate || '';
    const filterShift = document.getElementById('lt-filter-shift')?.value || 'ALL';
    const filterCluster = document.getElementById('lt-filter-cluster')?.value || 'ALL';
    const activeCat = state.lubetruckState?.activeCategory || 'small';
    const searchVal = (document.getElementById('lt-search-input')?.value || '').toLowerCase().trim();

    jobs = (state.lubetruckState?.jobs || []).filter(j => {
      if (j.cat !== activeCat) return false;
      if (filterDate && normalizeDateStr(j.tanggal) !== normalizeDateStr(filterDate)) return false;
      if (filterShift !== 'ALL' && String(j.shift) !== String(filterShift)) return false;
      if (filterCluster !== 'ALL' && !isClusterMatchFilter(j.cluster, filterCluster)) return false;
      if (searchVal) {
        const text = `${j.noLambung || ''} ${j.typeUnit || ''} ${j.lokasi || ''} ${j.opt || ''}`.toLowerCase();
        if (!text.includes(searchVal)) return false;
      }
      return true;
    });
  } else if (sourceType === 'WT') {
    const filterDate = document.getElementById('wt-filter-date')?.value || state.watertruckState?.filterDate || '';
    const filterShift = document.getElementById('wt-filter-shift')?.value || 'ALL';
    const filterCluster = document.getElementById('wt-filter-cluster')?.value || 'ALL';
    const activeCat = state.watertruckState?.activeCategory || 'coal';
    const searchVal = (document.getElementById('wt-search-input')?.value || '').toLowerCase().trim();

    jobs = (state.watertruckState?.jobs || []).filter(j => {
      if (j.cat !== activeCat) return false;
      if (filterDate && normalizeDateStr(j.tanggal) !== normalizeDateStr(filterDate)) return false;
      if (filterShift !== 'ALL' && String(j.shift) !== String(filterShift)) return false;
      if (filterCluster !== 'ALL' && !isClusterMatchFilter(j.cluster, filterCluster)) return false;
      if (searchVal) {
        const text = `${j.noLambung || ''} ${j.typeUnit || ''} ${j.lokasi || ''} ${j.opt || ''}`.toLowerCase();
        if (!text.includes(searchVal)) return false;
      }
      return true;
    });
  }

  if (!jobs || jobs.length === 0) {
    showToast('Tidak ada data jadwal yang sesuai filter untuk diproses.', 'warning');
    return null;
  }

  // Terapkan pengurutan jadwal agar urutan baris sama dengan tampilan tabel aktif di web
  const sortConfig = (sourceType === 'WT') ? state.wtSchedSort : state.ltSchedSort;
  if (typeof sortSchedJobsList === 'function') {
    sortSchedJobsList(jobs, sortConfig);
  }

  // Ambil tanggal filter yang sedang dipilih atau tanggal job aktif
  const rawDate = (sourceType === 'WT')
    ? (document.getElementById('wt-filter-date')?.value || state.watertruckState?.filterDate || jobs[0]?.tanggal || (typeof getEffectiveTodayString === 'function' ? getEffectiveTodayString() : ''))
    : (document.getElementById('lt-filter-date')?.value || state.lubetruckState?.filterDate || jobs[0]?.tanggal || (typeof getEffectiveTodayString === 'function' ? getEffectiveTodayString() : ''));

  let dayName = 'SENIN';
  let formattedDate = '';
  const dayNames = ['MINGGU', 'SENIN', 'SELASA', 'RABU', 'KAMIS', 'JUMAT', 'SABTU'];

  if (rawDate && rawDate.includes('-')) {
    const dParts = rawDate.split('-');
    if (dParts.length === 3) {
      const y = parseInt(dParts[0], 10);
      const m = parseInt(dParts[1], 10);
      const d = parseInt(dParts[2], 10);
      const dateObj = new Date(y, m - 1, d);
      dayName = dayNames[dateObj.getDay()] || 'SENIN';
      formattedDate = `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`;
    }
  }
  if (!formattedDate) {
    const dObj = new Date();
    dayName = dayNames[dObj.getDay()] || 'SENIN';
    const d = String(dObj.getDate()).padStart(2, '0');
    const m = String(dObj.getMonth() + 1).padStart(2, '0');
    const y = dObj.getFullYear();
    formattedDate = `${d}/${m}/${y}`;
  }

  const formattedHeaderDate = `${dayName} ${formattedDate}`;

  const activeCat = (sourceType === 'WT')
    ? (state.watertruckState?.activeCategory || 'coal')
    : (state.lubetruckState?.activeCategory || 'small');

  // Helper deteksi apakah unit memiliki jadwal Air Cleaner pada tanggal target
  const hasAirCleanerSchedule = (unitNo, targetDate) => {
    if (!unitNo) return false;
    const targetLambung = String(unitNo).trim().toUpperCase();
    const targetD = targetDate || rawDate;

    const inLt = (state.lubetruckState?.jobs || []).some(j => {
      if (!j) return false;
      const isAc = (j.cat === 'aircleaner' || j.cat === 'air_cleaner');
      const jDate = j.tanggal;
      const jLambung = String(j.noLambung || j.unit || '').trim().toUpperCase();
      return isAc && (!targetD || jDate === targetD) && jLambung === targetLambung;
    });
    if (inLt) return true;

    const inUnsch = (state.unscheduledLtJobs || []).some(j => {
      if (!j) return false;
      const jLambung = String(j.noLambung || j.unit || '').trim().toUpperCase();
      const jDate = j.tanggal;
      const reqStr = String(j.requestedJob || '').toLowerCase();
      const descStr = String(j.deskripsi || j.keterangan || '').toLowerCase();
      const isAc = (j.cat === 'aircleaner' || reqStr.includes('air cleaner') || descStr.includes('air cleaner'));
      return isAc && (!targetD || jDate === targetD) && jLambung === targetLambung;
    });
    if (inUnsch) return true;

    if (Array.isArray(state.airCleanerMonitor)) {
      const acItem = state.airCleanerMonitor.find(m => String(m.noLambung || '').trim().toUpperCase() === targetLambung);
      if (acItem) {
        const formattedDateSlash = (typeof formatDateToCustomSlash === 'function') ? formatDateToCustomSlash(targetD) : '';
        if (Array.isArray(acItem.cleans) && formattedDateSlash && acItem.cleans.includes(formattedDateSlash)) {
          return true;
        }
      }
    }
    return false;
  };

  // Helper deteksi apakah unit memiliki jadwal Greasing (small atau digger) pada tanggal target
  const hasGreasingSchedule = (unitNo, targetDate) => {
    if (!unitNo) return false;
    const targetD = targetDate || rawDate;
    if (typeof isUnitConcurrentWithGreasing === 'function') {
      return isUnitConcurrentWithGreasing(unitNo, targetD);
    }
    const targetLambung = String(unitNo).trim().toUpperCase();
    const inLt = (state.lubetruckState?.jobs || []).some(j => {
      if (!j) return false;
      const isGrs = (j.cat === 'small' || j.cat === 'digger');
      const jDate = j.tanggal;
      const jLambung = String(j.noLambung || j.unit || '').trim().toUpperCase();
      return isGrs && (!targetD || jDate === targetD) && jLambung === targetLambung;
    });
    if (inLt) return true;

    const inUnsch = (state.unscheduledLtJobs || []).some(j => {
      if (!j) return false;
      const jLambung = String(j.noLambung || j.unit || '').trim().toUpperCase();
      const jDate = j.tanggal;
      const reqStr = String(j.requestedJob || '').toLowerCase();
      const descStr = String(j.deskripsi || j.keterangan || '').toLowerCase();
      const isGrs = (j.cat === 'small' || j.cat === 'digger' || reqStr.includes('greasing') || descStr.includes('greasing'));
      return isGrs && (!targetD || jDate === targetD) && jLambung === targetLambung;
    });
    if (inUnsch) return true;

    return false;
  };

  // Helper komprehensif pencarian Master Unit & klasifikasi (merujuk ke implementasi global)
  const findMasterUnitRecord = (unitNo) => (typeof window.findMasterUnitRecord === 'function' ? window.findMasterUnitRecord(unitNo) : null);
  const isBigDiggerUnit = (j) => (typeof window.isBigDiggerUnit === 'function' ? window.isBigDiggerUnit(j) : false);
  const isCoalUnit = (j) => (typeof window.isCoalUnit === 'function' ? window.isCoalUnit(j) : false);

  const getJobParentCluster = (j) => {
    let c = '';
    if (typeof getParentCluster === 'function') {
      c = getParentCluster(j.cluster) || '';
    } else {
      c = j.cluster || '';
    }
    const cu = String(c).toUpperCase();
    if (cu.includes('SELATAN')) return 'SELATAN';
    if (cu.includes('TENGAH')) return 'TENGAH';
    if (cu.includes('UTARA')) return 'UTARA';
    return 'SELATAN';
  };

  // Helper format string per baris unit
  const buildUnitLine = (j, cat, grpType = null) => {
    const noUnit = String(j.noLambung || j.unit || '').trim().toUpperCase();
    const lokasi = String(j.lokasi || '').trim().toUpperCase();

    let rawArmada = (j.armada && j.armada !== '-') ? j.armada : ((j.wtUnit && j.wtUnit !== '-') ? j.wtUnit : ((j.ltUnit && j.ltUnit !== '-') ? j.ltUnit : ((j.armadaUnit && j.armadaUnit !== '-') ? j.armadaUnit : '')));
    if (!rawArmada || rawArmada === '-' || rawArmada.startsWith('--')) {
      rawArmada = (typeof resolveJobArmada === 'function') ? resolveJobArmada(j) : '';
    }
    const armada = String(rawArmada || '').replace(/\s*\(.*?\)/g, '').trim().toUpperCase();
    const cleanArmada = (armada === '-' || armada.startsWith('--')) ? '' : armada;

    const parts = [];
    if (noUnit && noUnit !== '-') parts.push(noUnit);

    // Aturan Format Sesuai Permintaan Pengguna:
    // 1. Big Digger (cat === 'digger'): Format (unit waktu armada) TANPA LOKASI
    // 2. Air Cleaner (cat === 'aircleaner' | 'air_cleaner'):
    //    - Big Digger Non Coal, Big Digger Coal, Small Coal -> Format (unit waktu armada) TANPA LOKASI
    //    - Small Non Coal -> Tetap pakai format (unit lokasi armada)
    // 3. Kategori lainnya (small, topup, dll) -> Tetap format (unit lokasi armada)
    const isAcCategory = (cat === 'aircleaner' || cat === 'air_cleaner');
    const isBigDigger = isBigDiggerUnit(j);
    const isCoal = isCoalUnit(j);

    let useTimeFormatWithoutLocation = false;
    if (cat === 'digger') {
      useTimeFormatWithoutLocation = true;
    } else if (isAcCategory) {
      if (grpType === 'small_non_coal' || (!isBigDigger && !isCoal)) {
        useTimeFormatWithoutLocation = false; // Small Non Coal tetap pakai lokasi
      } else {
        useTimeFormatWithoutLocation = true; // Big Digger Non Coal, Big Digger Coal, Small Coal
      }
    }

    if (useTimeFormatWithoutLocation) {
      let waktuStr = (j.waktu && j.waktu !== '-' && j.waktu.trim() !== '') ? j.waktu.trim() : '';
      if (!waktuStr && j.waktu_rencana && j.waktu_rencana !== '-') waktuStr = j.waktu_rencana.trim();
      if (!waktuStr && j.jamStart && j.jamEnd) waktuStr = `${j.jamStart} s/d ${j.jamEnd}`;
      if (!waktuStr || waktuStr === '-') waktuStr = '12:00 s/d 13:00';
      parts.push(waktuStr);
    } else {
      if (lokasi && lokasi !== '-') parts.push(lokasi);
    }

    if (cleanArmada) parts.push(cleanArmada);

    const targetD = j.tanggal || rawDate;
    if (cat === 'digger' || cat === 'small') {
      if (hasAirCleanerSchedule(noUnit, targetD)) {
        parts.push('+ AC');
      }
    } else if (isAcCategory) {
      if (hasGreasingSchedule(noUnit, targetD)) {
        parts.push('+ GRS');
      }
    }

    return parts.join(' ');
  };

  let aoa = [];
  let categorySheetName = 'SCHEDULE';

  if (activeCat === 'digger') {
    categorySheetName = 'SCH_BIG_DIGGER';
    aoa.push(['SCHEDULLE DAILY GREASING UNIT BIG DIGGER']);
    aoa.push([formattedHeaderDate]);

    const clusters = ['SELATAN', 'TENGAH', 'UTARA'];
    clusters.forEach((clName, idx) => {
      if (idx > 0) aoa.push(['']);
      aoa.push([`KGU ${clName}`]);
      const cJobs = jobs.filter(j => getJobParentCluster(j) === clName);
      if (typeof sortAirCleanerJobsList === 'function') {
        sortAirCleanerJobsList(cJobs);
      } else if (typeof sortSchedJobsList === 'function') {
        sortSchedJobsList(cJobs, sortConfig);
      }
      cJobs.forEach(j => {
        aoa.push([buildUnitLine(j, activeCat)]);
      });
    });

    aoa.push(['']);
    aoa.push(['NOTE']);
    aoa.push(['PRIORITASKAN GREASING BIG DIGGER ANTARA 12.00 - 13:00 & 16:00 - 16:12']);

  } else if (activeCat === 'small') {
    categorySheetName = 'SCH_SMALL_TRACK';
    aoa.push(['SCHEDULLE DAILY SMALL TRACK']);
    aoa.push([formattedHeaderDate]);

    const clusters = ['SELATAN', 'TENGAH', 'UTARA'];
    clusters.forEach((clName, idx) => {
      if (idx > 0) aoa.push(['']);
      aoa.push([`KGU ${clName}`]);
      const cJobs = jobs.filter(j => getJobParentCluster(j) === clName);
      if (typeof sortAirCleanerJobsList === 'function') {
        sortAirCleanerJobsList(cJobs);
      } else if (typeof sortSchedJobsList === 'function') {
        sortSchedJobsList(cJobs, sortConfig);
      }
      cJobs.forEach(j => {
        aoa.push([buildUnitLine(j, activeCat)]);
      });
    });

  } else if (activeCat === 'aircleaner' || activeCat === 'air_cleaner') {
    categorySheetName = 'SCH_AIR_CLEANER';

    aoa.push(['SCHEDULE PENYEMPROTAN AIR CLEANER UNIT TRACK & GD (P1 COAL)']);
    aoa.push([formattedHeaderDate]);

    const allGroups = [
      {
        title: 'BIG DIGGER NON COAL',
        filter: j => isBigDiggerUnit(j) && !isCoalUnit(j),
        type: 'big_digger_non_coal'
      },
      {
        title: 'BIG DIGGER COAL',
        filter: j => isBigDiggerUnit(j) && isCoalUnit(j),
        type: 'big_digger_coal'
      },
      {
        title: 'SMALL TRACK COAL',
        filter: j => !isBigDiggerUnit(j) && isCoalUnit(j),
        type: 'small_coal'
      },
      {
        title: 'SMALL TRACK NON COAL',
        filter: j => !isBigDiggerUnit(j) && !isCoalUnit(j),
        type: 'small_non_coal'
      }
    ];

    allGroups.forEach((grp, idx) => {
      aoa.push(['']);
      aoa.push([grp.title]);
      const grpJobs = jobs.filter(grp.filter);
      if (typeof sortAirCleanerJobsList === 'function') {
        sortAirCleanerJobsList(grpJobs);
      } else if (typeof sortSchedJobsList === 'function') {
        sortSchedJobsList(grpJobs, sortConfig);
      }
      grpJobs.forEach(j => {
        aoa.push([buildUnitLine(j, activeCat, grp.type)]);
      });
    });

  } else if (activeCat === 'topup') {
    categorySheetName = 'SCH_TOP_UP_OIL';
    aoa.push(['SCHEDULLE DAILY TOP UP OIL']);
    aoa.push([formattedHeaderDate]);

    const clusters = ['SELATAN', 'TENGAH', 'UTARA'];
    clusters.forEach((clName, idx) => {
      if (idx > 0) aoa.push(['']);
      aoa.push([`KGU ${clName}`]);
      const cJobs = jobs.filter(j => getJobParentCluster(j) === clName);
      if (typeof sortSchedJobsList === 'function') sortSchedJobsList(cJobs, sortConfig);
      cJobs.forEach((j, jIdx) => {
        const noUnit = String(j.noLambung || j.unit || '').trim().toUpperCase();
        const lokasi = String(j.lokasi || '').trim().toUpperCase();

        let rawArmada = (j.armada && j.armada !== '-') ? j.armada : ((j.wtUnit && j.wtUnit !== '-') ? j.wtUnit : ((j.ltUnit && j.ltUnit !== '-') ? j.ltUnit : ((j.armadaUnit && j.armadaUnit !== '-') ? j.armadaUnit : '')));
        if (!rawArmada || rawArmada === '-' || rawArmada.startsWith('--')) {
          rawArmada = (typeof resolveJobArmada === 'function') ? resolveJobArmada(j) : '';
        }
        const armada = String(rawArmada || '').replace(/\s*\(.*?\)/g, '').trim().toUpperCase();
        const cleanArmada = (armada === '-' || armada.startsWith('--')) ? '' : armada;

        const parts = [noUnit];
        if (lokasi && lokasi !== '-') parts.push(lokasi);
        if (cleanArmada) parts.push(cleanArmada);
        const unitLocLine = parts.join(' ');

        if (jIdx > 0) aoa.push(['']);
        aoa.push([unitLocLine]);
        aoa.push(['* Oli Engine :']);
        aoa.push(['* Oli Hydraulic :']);
        aoa.push(['* Oli Tm/Swing :']);
        aoa.push(['* Coolant :']);
      });
    });

  } else if (activeCat === 'coal' || activeCat === 'rom') {
    const isRom = (activeCat === 'rom');
    categorySheetName = isRom ? 'SCH_WASHING_ROM' : 'SCH_WASHING_COAL';
    aoa.push([isRom ? 'SCHEDULLE DAILY WASHING ROM' : 'SCHEDULLE DAILY WASHING COAL']);
    aoa.push([formattedHeaderDate]);

    // Helper normalisasi format waktu Washing: e.g. "06:25 s/d 06:44" -> "06.25 - 06.44"
    const normalizeWashingTimeSlot = (timeStr, roundNum = 1) => {
      if (!timeStr || timeStr === '-' || timeStr.trim() === '') {
        return roundNum === 1 ? '08.00 - 09.00' : '13.00 - 14.00';
      }
      let clean = timeStr.replace(/s\/d|s\.d|\bto\b/gi, '-').replace(/:/g, '.').replace(/\s*-\s*/g, ' - ').trim();
      clean = clean.replace(/^\(|\)$/g, '').trim();
      return clean;
    };

    // Helper label armada WT per cluster: e.g. "(WT 2636 & WT 2644)"
    const getClusterWtLabel = (clName, cJobs) => {
      let armadaSet = new Set();
      (cJobs || []).forEach(j => {
        const a = (j.armada && j.armada !== '-') ? j.armada : (j.wtUnit && j.wtUnit !== '-' ? j.wtUnit : '');
        if (a && a !== '-' && !a.startsWith('--')) {
          const clean = a.replace(/\s*\(.*?\)/g, '').trim().toUpperCase();
          if (clean) armadaSet.add(clean);
        }
      });

      if (armadaSet.size === 0 && state.clusterWtAssigned) {
        const rawAssigned = state.clusterWtAssigned[clName] || state.clusterWtAssigned[clName.toLowerCase()] || state.clusterWtAssigned[`KGU ${clName}`] || '';
        if (rawAssigned) {
          rawAssigned.split(/[,&]/).forEach(a => {
            const clean = a.trim().toUpperCase();
            if (clean) armadaSet.add(clean);
          });
        }
      }

      if (armadaSet.size === 0 && Array.isArray(state.masterArmada)) {
        state.masterArmada.forEach(a => {
          const jns = (a.jenis || a.tipe || '').toUpperCase();
          const no = (a.nomor || a.unit || '').toUpperCase();
          const cls = (a.cluster || '').toUpperCase();
          if ((jns.includes('WT') || no.startsWith('WT')) && cls.includes(clName)) {
            if (no) armadaSet.add(no);
          }
        });
      }

      const armadas = Array.from(armadaSet);
      if (armadas.length > 0) {
        const formattedArmadas = armadas.map(a => {
          const match = a.match(/^([A-Z]+)\s*(\d+)$/i);
          return match ? `${match[1].toUpperCase()} ${match[2]}` : a;
        });
        return ` (${formattedArmadas.join(' & ')})`;
      }
      return '';
    };

    const clusters = isRom ? ['ROM'] : ['SELATAN', 'TENGAH', 'UTARA'];

    clusters.forEach((clName, idx) => {
      const cJobs = isRom ? jobs : jobs.filter(j => getJobParentCluster(j) === clName);
      if (cJobs.length === 0) return;

      aoa.push(['']);
      const wtLabel = getClusterWtLabel(clName, cJobs);
      const pitHeader = isRom ? `PIT ROM AREA${wtLabel}` : `PIT KGU ${clName}${wtLabel}`;
      aoa.push([pitHeader]);
      aoa.push([isRom ? 'UNIT ROM' : 'UNIT COAL']);

      // Kumpulkan unit unik di cluster ini beserta waktu Washing 1 dan Washing 2
      const unitMap = new Map();
      cJobs.forEach(j => {
        const noUnit = String(j.noLambung || j.unit || '').trim().toUpperCase();
        if (!noUnit || noUnit === '-') return;

        const round = (typeof getJobWashingRound === 'function')
          ? getJobWashingRound(j)
          : (parseInt(j.washingRound || j.washing_round, 10) || (String(j.id || '').includes('-W2-') ? 2 : 1));

        if (!unitMap.has(noUnit)) {
          unitMap.set(noUnit, { noUnit, w1: '', w2: '' });
        }
        const entry = unitMap.get(noUnit);
        const wStr = (j.waktu && j.waktu !== '-' && j.waktu.trim() !== '') ? j.waktu.trim() : '';
        if (round === 2) {
          entry.w2 = wStr;
        } else {
          entry.w1 = wStr;
        }
      });

      // Kelompokkan unit berdasarkan pasangan waktu (Round 1 & Round 2)
      const timeGroups = new Map();
      unitMap.forEach((entry, noUnit) => {
        const w1Clean = normalizeWashingTimeSlot(entry.w1, 1);
        const w2Clean = normalizeWashingTimeSlot(entry.w2, 2);

        let timeHeader = '';
        if (entry.w1 && entry.w2) {
          timeHeader = `(${w1Clean}) & (${w2Clean})`;
        } else if (entry.w1) {
          timeHeader = `(${w1Clean})`;
        } else if (entry.w2) {
          timeHeader = `(${w2Clean})`;
        } else {
          timeHeader = `(08.00 - 09.00) & (13.00 - 14.00)`;
        }

        if (!timeGroups.has(timeHeader)) {
          timeGroups.set(timeHeader, []);
        }
        timeGroups.get(timeHeader).push(noUnit);
      });

      timeGroups.forEach((units, timeHdr) => {
        aoa.push([timeHdr]);
        units.forEach(u => {
          aoa.push([u]);
        });
        aoa.push(['']);
      });
      // Hapus baris kosong ekstra di akhir cluster jika ada
      if (aoa.length > 0 && aoa[aoa.length - 1][0] === '') {
        aoa.pop();
      }
    });

    if (!isRom) {
      aoa.push(['']);
      aoa.push(['NOTE ']);
      aoa.push(['MEKANISME PENCUCIAN UNIT']);
      aoa.push(['06.25 - 06.44 (Utamakan 2000, 1250, 800)']);
      aoa.push(['08.00 - 09.00 (Sisa unit coal yg belum di cuci saat HSCS)']);
      aoa.push(['11.55 - 12.10 (pencucian opportunity)']);
      aoa.push(['12.55 - 14.00 (pencucian kedua)jb']);
      aoa.push(['16.00 - 16.12 (Spare waktu jika ada yg belum dicuci pada pencucian kedua) ']);
      aoa.push(['18.25 - 18.44 (Utamakan 2000, 1250, 800) ']);
      aoa.push(['20.00 - 21.00 (Sisa unit coal yg belum di cuci saat HSCS) ']);
      aoa.push(['01.00 - 02.00 (pencucian kedua)']);
      aoa.push(['pencucian schedule unit non coal bisa di action kapan pun']);
    }

  } else if (activeCat === 'non_coal' || activeCat === 'noncoal') {
    categorySheetName = 'SCH_WASHING_NON_COAL';
    aoa.push(['SCHEDULLE DAILY WASHING NON COAL']);
    aoa.push([formattedHeaderDate]);

    const clusters = ['SELATAN', 'TENGAH', 'UTARA'];
    clusters.forEach((clName, idx) => {
      if (idx > 0) aoa.push(['']);
      aoa.push([`KGU ${clName}`]);
      const cJobs = jobs.filter(j => getJobParentCluster(j) === clName);
      if (typeof sortSchedJobsList === 'function') sortSchedJobsList(cJobs, sortConfig);
      cJobs.forEach(j => {
        aoa.push([buildUnitLine(j, activeCat)]);
      });
    });

  } else {
    categorySheetName = 'SCHEDULE';
    aoa.push([`SCHEDULLE DAILY ${String(activeCat).toUpperCase()}`]);
    aoa.push([formattedHeaderDate]);
    jobs.forEach(j => {
      aoa.push([buildUnitLine(j, activeCat)]);
    });
  }

  return {
    jobs,
    aoa,
    categorySheetName,
    formattedDate,
    formattedHeaderDate,
    activeCat
  };
}
window.buildScheduleExportData = buildScheduleExportData;

/**
 * Salin data jadwal (SCH) ke clipboard dengan format yang sama persis seperti file Excel
 * Dapat dijalankan pada seluruh kategori SCH di akses admin/basecontrol
 */
async function copyScheduleData(sourceType, buttonEl = null) {
  const data = await buildScheduleExportData(sourceType);
  if (!data || !data.aoa || data.aoa.length === 0) return;

  const textToCopy = data.aoa.map(r => (r && r[0] !== undefined) ? String(r[0]) : '').join('\n');

  let copied = false;
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(textToCopy);
      copied = true;
    }
  } catch (err) {
    console.warn('[Clipboard API failed, trying fallback]', err);
  }

  if (!copied) {
    try {
      const ta = document.createElement('textarea');
      ta.value = textToCopy;
      ta.style.position = 'fixed';
      ta.style.left = '-999999px';
      ta.style.top = '-999999px';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      copied = document.execCommand('copy');
      document.body.removeChild(ta);
    } catch (e) {
      console.error('[Fallback Copy failed]', e);
    }
  }

  if (copied) {
    const catName = data.categorySheetName.replace('SCH_', '').replace(/_/g, ' ');
    showToast(`Berhasil menyalin jadwal ${catName} (${data.jobs.length} unit) ke clipboard! Format identik dengan file Excel.`, 'success');

    if (buttonEl) {
      const origHtml = buttonEl.innerHTML;
      buttonEl.classList.remove('bg-teal-600', 'hover:bg-teal-700');
      buttonEl.classList.add('bg-emerald-700', 'ring-2', 'ring-emerald-300');
      buttonEl.innerHTML = `
        <svg class="w-3.5 h-3.5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M5 13l4 4L19 7"></path>
        </svg>
        <span>Tersalin!</span>
      `;
      setTimeout(() => {
        buttonEl.innerHTML = origHtml;
        buttonEl.classList.remove('bg-emerald-700', 'ring-2', 'ring-emerald-300');
        buttonEl.classList.add('bg-teal-600', 'hover:bg-teal-700');
      }, 2000);
    }
  } else {
    showToast('Gagal menyalin jadwal ke clipboard browser.', 'error');
  }
}
window.copyScheduleData = copyScheduleData;

/**
 * Mengunduh data tabel operasional (LT, WT, Job Request, Riwayat) ke format file Excel (.xlsx)
 * Format kolom tabel:
 * No, No ID, Timestamp, Jenis Job, Plan, Waktu, Shift, Type Unit, No Unit, Cluster, Lokasi, HM Start, HM End, Tgl Action, Start, End, Durasi, Status, Temuan/Kendala, Armada, OPT, MP 1, MP 2
 */
/**
 * Helper memformat Timestamp pengerjaan/realisasi job ke format string Excel (DD/MM/YYYY HH:MM)
 */
function formatJobTimestampForExport(j) {
  if (!j) return '-';
  const rawTs = j.created_at || j.actionTimestamp;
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
        const min = String(d.getMinutes()).padStart(2, '0');
        timeStr = `${hh}:${min}`;
      }
    } catch (e) { }
  }

  if (!dateStr) {
    const rawDate = j.tanggalRealisasi || j.tanggal || j.tanggal_eksekusi || '';
    dateStr = (typeof formatDisplayDate === 'function') ? formatDisplayDate(rawDate) : (rawDate || '-');
  }

  if (!timeStr || timeStr === '-') {
    timeStr = j.jamEnd || j.jamStart || '-';
  }

  if (dateStr && dateStr !== '-' && timeStr && timeStr !== '-') {
    return `${dateStr} ${timeStr}`;
  } else if (dateStr && dateStr !== '-') {
    return dateStr;
  }
  return '-';
}
window.formatJobTimestampForExport = formatJobTimestampForExport;

/**
 * Helper mengekstrak HM Start dan HM End unit untuk ekspor Excel
 */
function formatJobHmForExport(j) {
  if (!j) return { hmStart: '-', hmEnd: '-' };
  const startVal = (j.hmStart !== null && j.hmStart !== undefined && j.hmStart !== '') ? j.hmStart : ((j.hm_start !== null && j.hm_start !== undefined && j.hm_start !== '') ? j.hm_start : ((j.hmStop !== null && j.hmStop !== undefined && j.hmStop !== '') ? j.hmStop : (j.hm_stop || null)));
  const endVal = (j.hmEnd !== null && j.hmEnd !== undefined && j.hmEnd !== '') ? j.hmEnd : ((j.hm_end !== null && j.hm_end !== undefined && j.hm_end !== '') ? j.hm_end : ((j.hmReady !== null && j.hmReady !== undefined && j.hmReady !== '') ? j.hmReady : (j.hm_ready || null)));

  const hmStart = (startVal !== null && startVal !== undefined && startVal !== '' && startVal !== '-') ? String(startVal) : '-';
  const hmEnd = (endVal !== null && endVal !== undefined && endVal !== '' && endVal !== '-') ? String(endVal) : '-';

  return { hmStart, hmEnd };
}
window.formatJobHmForExport = formatJobHmForExport;

/**
 * Membentuk baris data operasional lengkap 23 kolom untuk diekspor ke Excel
 * Menambahkan kolom Timestamp setelah No ID, dan kolom HM Start & HM End sebelum Realisasi
 */
function formatJobRowForExport(j, rowIdx) {
  const noId = (typeof getJobNoId === 'function') ? getJobNoId(j) : (j.noId || j.id || '-');
  const timestamp = formatJobTimestampForExport(j);
  const plan = j.tanggal || '-';
  const waktu = j.waktu || '-';
  const shift = j.shift ? `Shift ${j.shift}` : '-';
  const typeUnit = j.typeUnit || j.tipeUnit || (typeof getUnitTypeFromMaster === 'function' ? getUnitTypeFromMaster(j.noLambung || j.unit, '-') : '-');
  const noUnit = j.noLambung || j.unit || '-';
  const cluster = j.cluster ? (typeof formatClusterLabel === 'function' ? formatClusterLabel(j.cluster) : j.cluster) : '-';
  const lokasi = j.lokasi || '-';

  const { hmStart, hmEnd } = formatJobHmForExport(j);

  const isActioned = Boolean(j.jamStart || j.status === 'ach' || j.status === 'done' || j.status === 'service' || j.status === 'bd' || j.status === 'non_ach');
  const tglAction = isActioned ? (j.tanggalRealisasi || j.tanggal_eksekusi || j.tanggal || '-') : '-';

  const startAction = j.jamStart || '-';
  const endAction = j.jamEnd || '-';

  let durasi = '-';
  const diff = (typeof calculateDurationRaw === 'function') ? calculateDurationRaw(j.jamStart, j.jamEnd) : null;
  if (diff !== null && !isNaN(diff)) {
    durasi = `${diff} menit`;
  } else if (j.durasi !== null && j.durasi !== undefined && j.durasi !== '') {
    durasi = `${j.durasi} menit`;
  }

  const status = (j.status_final || j.status || 'SCHEDULED').toUpperCase();
  const kendala = j.alasanNonAch || j.non_ach_reason || j.keterangan || j.kendala || '-';
  let armada = j.armada || j.armada_unit || j.ltUnit || j.wtUnit || '-';
  let opt = j.opt || j.opt_name || j.operator || '-';
  let mp1 = j.mp1 || j.personil1 || '-';
  let mp2 = j.mp2 || j.personil2 || '-';

  if ((armada === '-' || !armada || opt === '-' || !opt) && typeof autoResolveJobArmadaAndCrew === 'function') {
    const res = autoResolveJobArmadaAndCrew(j);
    if (res) {
      if (armada === '-' || !armada) armada = res.armada;
      if (opt === '-' || !opt) opt = res.opt;
      if (mp1 === '-' || !mp1) mp1 = res.mp1;
      if (mp2 === '-' || !mp2) mp2 = res.mp2;
    }
  }
  if (armada === '-' || !armada) {
    armada = (j.id && String(j.id).includes('WT')) ? 'Water Truck' : 'Lubetruck';
  }

  let jenisJob = (typeof getJobSchLabel === 'function') ? getJobSchLabel(j) : 'Scheduled';
  if (typeof isJobAnOrderRequest === 'function' && isJobAnOrderRequest(j)) {
    jenisJob = 'Job Request';
  }

  return [
    rowIdx,
    noId,
    timestamp,
    jenisJob,
    plan,
    waktu,
    shift,
    typeUnit,
    noUnit,
    cluster,
    lokasi,
    hmStart,
    hmEnd,
    tglAction,
    startAction,
    endAction,
    durasi,
    status,
    kendala,
    armada,
    opt,
    mp1,
    mp2
  ];
}
window.formatJobRowForExport = formatJobRowForExport;

/**
 * Mengambil daftar pekerjaan riwayat selesai lengkap (mencakup data aktif & job_history)
 * sesuai rentang tanggal (Dari & Ke), shift, cluster, kategori, dan pencarian.
 */
function getFilteredCompletedJobs() {
  // Koreksi otomatis riwayat job eksekusi Sugeng Hariyanto (WT2644)
  if (typeof repairSpecificSugengHistoryJobs === 'function') {
    repairSpecificSugengHistoryJobs();
  }

  // Koreksi otomatis shift rencana pada riwayat pekerjaan
  if (typeof repairHistoryPlannedShift === 'function') {
    repairHistoryPlannedShift();
  }

  const compStartDateInput = document.getElementById('comp-filter-start-date');
  const compEndDateInput = document.getElementById('comp-filter-end-date');
  const startDate = compStartDateInput ? (compStartDateInput.value || '') : (state.completedFilterStartDate || '');
  const endDate = compEndDateInput ? (compEndDateInput.value || '') : (state.completedFilterEndDate || '');
  const normStart = startDate ? normalizeDateStr(startDate) : '';
  const normEnd = endDate ? normalizeDateStr(endDate) : '';
  const shiftFilter = document.getElementById('comp-filter-shift')?.value || 'ALL';
  const clusterFilter = document.getElementById('comp-filter-cluster')?.value || 'ALL';
  const searchVal = (document.getElementById('comp-search-input')?.value || '').toLowerCase().trim();
  const cat = state.completedCategory || 'all';
  const currentFilterKey = `${normStart}|${normEnd}|${shiftFilter}|${clusterFilter}|${cat}|${searchVal}`;

  // 1. Jika data riwayat yang tampil di layar sudah tersedia dan cocok dengan filter aktif, gunakan langsung
  if (Array.isArray(state._lastFilteredCompletedJobs) && state._lastFilteredCompletedJobs.length > 0 && state._lastCompFilterKey === currentFilterKey) {
    return state._lastFilteredCompletedJobs;
  }

  // 2. Bangun data riwayat lengkap mencakup snapshot terkunci job_history
  const userRole = String(state.currentUser?.role || '').toLowerCase();
  const isAdmin = isAdminOrPlanner(userRole);
  const isBaseControl = ['basecontrol', 'base_control', 'bsc'].includes(userRole);
  const isTrack = ['track', 'tim_track'].includes(userRole);
  const isGl = ['gl', 'group_leader'].includes(userRole);
  const isCmc = (userRole === 'cmc');
  const canViewAll = (isAdmin || isBaseControl || isTrack || isGl);
  const isWt = (userRole === 'mp_wt' || userRole === 'washingman' || String(state.currentUser?.jabatan || '').toLowerCase().includes('wash'));

  const isCompletedFilter = j => {
    const s = String(j.status || '').toLowerCase().trim();
    return ['ach', 'achieved', 'done', 'service', 'bd', 'breakdown', 'parkir', 'non_ach', 'non-ach', 'cancel', 'cancelled'].includes(s) ||
      (j.status_final !== undefined && j.status_final !== null && String(j.status_final).trim() !== '');
  };

  let allCompleted = [];
  if (canViewAll) {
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
  } else {
    allCompleted = [
      ...(state.lubetruckState?.jobs || []).filter(isCompletedFilter),
      ...(state.unscheduledLtJobs || []).filter(isCompletedFilter)
    ];
  }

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

      const exPlannedShift = ex ? ((typeof getCompletedJobPlannedShift === 'function') ? getCompletedJobPlannedShift(ex) : parseInt(ex.shift || ex.shift_rencana || 1, 10)) : null;
      const isShiftMatched = !ex || !hPlannedShift || !exPlannedShift || String(exPlannedShift) === String(hPlannedShift);

      if (ex && isShiftMatched) {
        const isExAch = ['achieved', 'done', 'service', 'breakdown', 'parkir'].includes(String(ex.status_final || ex.status || '').toLowerCase());
        const isHAch = ['achieved', 'done', 'service', 'breakdown', 'parkir'].includes(String(h.status_final || '').toLowerCase());
        if (isHAch && !isExAch) {
          ex.status = String(h.status_final || 'achieved').toLowerCase();
          ex.status_final = h.status_final;
          const rawHKet = h.keterangan || 'Nihil / Lancar sesuai SOP';
          ex.keterangan = (typeof formatTopUpAchKeterangan === 'function') ? formatTopUpAchKeterangan(h, rawHKet) : rawHKet;
          ex.alasanNonAch = '';
          ex.id = h.job_id || h.id;
          ex.noId = h.no_id || (typeof getJobNoId === 'function' ? getJobNoId(h) : hid);
        }
        if ((!ex.created_at || ex.created_at === '-') && h.created_at) ex.created_at = h.created_at;
        if ((!ex.actionTimestamp || ex.actionTimestamp === '-') && (h.actionTimestamp || h.created_at)) ex.actionTimestamp = h.actionTimestamp || h.created_at;
        if ((!ex.jamStart || ex.jamStart === '-') && h.jam_start) ex.jamStart = h.jam_start;
        if ((!ex.jamEnd || ex.jamEnd === '-') && h.jam_end) ex.jamEnd = h.jam_end;
        if ((ex.durasi === null || ex.durasi === undefined || ex.durasi === '' || ex.durasi === '-') && h.durasi) ex.durasi = h.durasi;
        if ((!ex.hmStart || ex.hmStart === '-') && (h.hm_start || h.hm_stop)) ex.hmStart = h.hm_start || h.hm_stop;
        if ((!ex.hmEnd || ex.hmEnd === '-') && (h.hm_end || h.hm_ready)) ex.hmEnd = h.hm_end || h.hm_ready;
        if ((!ex.hmStop || ex.hmStop === '-') && (h.hm_stop || h.hm_start)) ex.hmStop = h.hm_stop || h.hm_start;
        if ((!ex.hmReady || ex.hmReady === '-') && (h.hm_ready || h.hm_end)) ex.hmReady = h.hm_ready || h.hm_end;
        if (!ex.hm_start && h.hm_start) ex.hm_start = h.hm_start;
        if (!ex.hm_end && h.hm_end) ex.hm_end = h.hm_end;
        if (!ex.tanggalRealisasi && h.tanggal_eksekusi) ex.tanggalRealisasi = h.tanggal_eksekusi;
        if (!ex.noId && h.no_id) ex.noId = h.no_id;
        if (h.armada_unit && h.armada_unit !== '-') ex.armada = h.armada_unit;
        if (h.opt_name && h.opt_name !== '-') ex.opt = h.opt_name;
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
          actionTimestamp: h.actionTimestamp || h.created_at,
          jamStart: h.jam_start,
          jamEnd: h.jam_end,
          durasi: h.durasi,
          hmStart: h.hm_start || h.hm_stop || (h.snapshot_data ? (h.snapshot_data.hmStart || h.snapshot_data.hmStop || h.snapshot_data.hm_start || h.snapshot_data.hm_stop) : null),
          hmEnd: h.hm_end || h.hm_ready || (h.snapshot_data ? (h.snapshot_data.hmEnd || h.snapshot_data.hmReady || h.snapshot_data.hm_end || h.snapshot_data.hm_ready) : null),
          hmStop: h.hm_stop || h.hm_start || (h.snapshot_data ? (h.snapshot_data.hmStop || h.snapshot_data.hmStart) : null),
          hmReady: h.hm_ready || h.hm_end || (h.snapshot_data ? (h.snapshot_data.hmReady || h.snapshot_data.hmEnd) : null),
          hm_start: h.hm_start,
          hm_end: h.hm_end,
          status: String(h.status_final || '').toLowerCase(),
          status_final: h.status_final,
          keterangan: (typeof formatTopUpAchKeterangan === 'function') ? formatTopUpAchKeterangan(h, h.keterangan) : h.keterangan,
          alasanNonAch: (String(h.status_final || '').toUpperCase() === 'ACHIEVED') ? '' : h.non_ach_reason,
          fotos: (Array.isArray(h.fotos) && h.fotos.length > 0) ? h.fotos : (JSON.parse(safeStorage.getItem('SE_JOB_FOTOS_' + h.job_id) || '[]'))
        };
        allCompleted.push(newJob);
        existingJobMap.set(hid, newJob);
        if (newJob.id) existingJobMap.set(String(newJob.id), newJob);
        if (newJob.noId) existingJobMap.set(String(newJob.noId), newJob);
        existingJobMap.set(hUnitKey, newJob);
      }
    });
  }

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

  if (isWt) {
    allCompleted = allCompleted.filter(j => {
      const arm = String(j.armada || j.wtUnit || j.armada_unit || '').toUpperCase();
      const idStr = String(j.id || '').toUpperCase();
      if (String(j.ltUnit || '').toUpperCase().startsWith('LT') || idStr.includes('-LT') || idStr.startsWith('LT')) return false;
      return j.targetType === 'WT' || j.serviceType === 'watertruck' || ['coal', 'rom', 'non_coal'].includes(j.cat) || arm.startsWith('WT') || idStr.includes('WT');
    });
  }

  allCompleted.forEach(j => {
    if (!j.tanggalRealisasi) {
      j.tanggalRealisasi = j.tanggal || getEffectiveTodayString();
    }
  });

  if (normStart || normEnd) {
    allCompleted = allCompleted.filter(j => {
      const rawDate = j.tanggalRealisasi || j.tanggal_eksekusi || j.tanggal || j.tanggal_rencana || '';
      const jobDate = normalizeDateStr(String(rawDate).split('T')[0]);
      if (!jobDate) return false;
      if (normStart && jobDate < normStart) return false;
      if (normEnd && jobDate > normEnd) return false;
      return true;
    });
  }

  let filtered = allCompleted;
  if (cat && cat !== 'all') {
    filtered = filtered.filter(j => {
      const normCat = (typeof getJobNormalizedCategory === 'function') ? getJobNormalizedCategory(j) : (j.cat || '');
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
    filtered = filtered.filter(j => isClusterMatchFilter(j.cluster, clusterFilter));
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

  return filtered;
}
window.getFilteredCompletedJobs = getFilteredCompletedJobs;

/**
 * Mengekspor data operasional ke file Excel dengan pembagian masing-masing Sheet per Type Job:
 * - Small Track
 * - Big Digger
 * - Air Cleaner
 * - Top Up Oil
 * - Washing Coal
 * - Washing ROM
 * - Washing Non-Coal
 * - Job Request (Termasuk request)
 * Format kolom lengkap 20 kolom sesuai permintaan pengguna.
 */
function exportExcelMultiSheetPerTypeJob(jobs, fileNamePrefix) {
  if (!Array.isArray(jobs) || jobs.length === 0) {
    alert('Tidak ada data yang sesuai filter untuk diunduh.');
    return;
  }

  const wb = XLSX.utils.book_new();

  const standardCategories = [
    { key: 'small', sheetName: 'Small Track' },
    { key: 'digger', sheetName: 'Big Digger' },
    { key: 'aircleaner', sheetName: 'Air Cleaner' },
    { key: 'topup', sheetName: 'Top Up Oil' },
    { key: 'coal', sheetName: 'Washing Coal' },
    { key: 'rom', sheetName: 'Washing ROM' },
    { key: 'non_coal', sheetName: 'Washing Non-Coal' },
    { key: 'request', sheetName: 'Job Request' }
  ];

  const getSheetKey = (j) => {
    const normCat = (typeof getJobNormalizedCategory === 'function') ? getJobNormalizedCategory(j) : (j.cat || '');
    if (normCat === 'unscheduled') return 'request';
    return normCat || 'small';
  };

  const grouped = new Map();
  standardCategories.forEach(c => grouped.set(c.key, []));

  jobs.forEach(j => {
    const key = getSheetKey(j);
    if (!grouped.has(key)) {
      grouped.set(key, []);
    }
    grouped.get(key).push(j);
  });

  const headers = [
    'No',
    'No ID',
    'Timestamp',
    'Jenis Job',
    'Plan',
    'Waktu',
    'Shift',
    'Type Unit',
    'No Unit',
    'Cluster',
    'Lokasi',
    'HM Start',
    'HM End',
    'Tgl Action',
    'Start',
    'End',
    'Durasi',
    'Status',
    'Temuan/Kendala',
    'Armada',
    'OPT',
    'MP 1',
    'MP 2'
  ];

  let sheetsAdded = 0;

  standardCategories.forEach(catMeta => {
    const groupJobs = grouped.get(catMeta.key) || [];
    if (groupJobs.length > 0) {
      const rows = groupJobs.map((j, idx) => formatJobRowForExport(j, idx + 1));
      const aoa = [headers, ...rows];
      const ws = XLSX.utils.aoa_to_sheet(aoa);

      const colWidths = headers.map((h, i) => {
        let max = h.length;
        rows.forEach(r => {
          const val = String(r[i] || '');
          if (val.length > max) max = val.length;
        });
        return { wch: Math.min(Math.max(max + 3, 10), 45) };
      });
      ws['!cols'] = colWidths;

      const safeSheetName = catMeta.sheetName.slice(0, 31);
      XLSX.utils.book_append_sheet(wb, ws, safeSheetName);
      sheetsAdded++;
    }
  });

  for (const [key, groupJobs] of grouped.entries()) {
    if (!standardCategories.some(c => c.key === key) && groupJobs.length > 0) {
      const rows = groupJobs.map((j, idx) => formatJobRowForExport(j, idx + 1));
      const aoa = [headers, ...rows];
      const ws = XLSX.utils.aoa_to_sheet(aoa);
      const colWidths = headers.map((h, i) => {
        let max = h.length;
        rows.forEach(r => {
          const val = String(r[i] || '');
          if (val.length > max) max = val.length;
        });
        return { wch: Math.min(Math.max(max + 3, 10), 45) };
      });
      ws['!cols'] = colWidths;
      const safeSheetName = key.slice(0, 31);
      XLSX.utils.book_append_sheet(wb, ws, safeSheetName);
      sheetsAdded++;
    }
  }

  if (sheetsAdded === 0) {
    alert('Tidak ada data yang sesuai filter untuk diekspor ke sheet.');
    return;
  }

  const todayStr = (typeof getEffectiveTodayString === 'function') ? getEffectiveTodayString() : new Date().toISOString().split('T')[0];
  const fullFileName = `${fileNamePrefix}_${todayStr}.xlsx`;
  XLSX.writeFile(wb, fullFileName);
  if (typeof showToast === 'function') {
    showToast(`Berhasil mengunduh ${fullFileName} (${sheetsAdded} Sheet Type Job)!`, 'success');
  }
}
window.exportExcelMultiSheetPerTypeJob = exportExcelMultiSheetPerTypeJob;

function exportExcelSimpleTable(headers, rows, fileNamePrefix, sheetName = 'DATA') {
  const aoa = [headers, ...rows];
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  const colWidths = headers.map((h, i) => {
    let max = h.length;
    rows.forEach(r => {
      const val = String(r[i] || '');
      if (val.length > max) max = val.length;
    });
    return { wch: Math.min(Math.max(max + 4, 12), 45) };
  });
  ws['!cols'] = colWidths;

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));

  const todayStr = (typeof getEffectiveTodayString === 'function') ? getEffectiveTodayString() : new Date().toISOString().split('T')[0];
  const fullFileName = `${fileNamePrefix}_${todayStr}.xlsx`;
  XLSX.writeFile(wb, fullFileName);
  if (typeof showToast === 'function') {
    showToast(`Berhasil mengunduh ${fullFileName}!`, 'success');
  }
}
window.exportExcelSimpleTable = exportExcelSimpleTable;
async function downloadExcelData(sourceType) {
  // Keamanan Akses: Hanya Admin dan Base Control yang diizinkan mengunduh
  const role = state.currentUser?.role;
  const curRole = String(role || '').toLowerCase();
  if (!['admin', 'planner', 'basecontrol', 'base_control', 'bsc', 'track', 'tim_track', 'cmc', 'gl', 'group_leader'].includes(curRole)) {
    showToast('Akses ditolak: Fitur unduh Excel hanya tersedia untuk Admin, GL, Base Control, Tim Track, dan CMC.', 'error');
    return;
  }

  if (typeof XLSX === 'undefined') {
    alert('Library Excel (SheetJS) belum selesai dimuat, mohon periksa koneksi internet Anda.');
    return;
  }

  // ========================================================================
  // KHUSUS MENU JADWAL / SCH (LT & WT): FORMAT EKSPOR 1 KOLOM SESUAI PERMINTAAN
  // ========================================================================
  if (sourceType === 'LT' || sourceType === 'WT') {
    const data = await buildScheduleExportData(sourceType);
    if (!data || !data.aoa || data.aoa.length === 0) return;

    const ws = XLSX.utils.aoa_to_sheet(data.aoa);

    // Auto-fit lebar kolom Excel agar teks muat rapi dan lega
    let maxLen = 30;
    data.aoa.forEach(r => {
      const val = String(r[0] || '');
      if (val.length > maxLen) maxLen = val.length;
    });
    ws['!cols'] = [{ wch: Math.min(Math.max(maxLen + 4, 32), 80) }];

    const wb = XLSX.utils.book_new();
    const sheetName = data.categorySheetName.slice(0, 31);
    XLSX.utils.book_append_sheet(wb, ws, sheetName);

    const cleanDateFile = data.formattedDate.replace(/\//g, '-');
    const fullFileName = `${data.categorySheetName}_${cleanDateFile}.xlsx`;
    XLSX.writeFile(wb, fullFileName);
    showToast(`Berhasil mengunduh ${data.aoa[0][0]} (${data.formattedDate})!`, 'success');
    return;
  }

  // ON-DEMAND ARCHIVE FETCH SEBELUM EXPORT EXCEL
  const sevenDaysAgo = (typeof getSevenDaysAgoDateString === 'function') ? getSevenDaysAgoDateString() : ((typeof getFourteenDaysAgoDateString === 'function') ? getFourteenDaysAgoDateString() : '');
  const hasMissingExportDate = (dStr) => {
    const nd = (typeof normalizeDateStr === 'function') ? normalizeDateStr(dStr) : String(dStr || '').split('T')[0];
    if (!nd) return false;
    if (window.globalDataCache?.loadedDates instanceof Set) return !window.globalDataCache.loadedDates.has(nd);
    return Boolean(sevenDaysAgo && nd < sevenDaysAgo);
  };
  if (state.supabaseClient && (typeof fetchArchiveJobsOnDemand === 'function' || typeof loadJobHistoryFromSupabase === 'function')) {
    if (sourceType === 'LT' && typeof fetchArchiveJobsOnDemand === 'function') {
      const filterDate = document.getElementById('lt-filter-date')?.value || state.lubetruckState?.filterDate || '';
      const normD = filterDate ? ((typeof normalizeDateStr === 'function') ? normalizeDateStr(filterDate) : String(filterDate).split('T')[0]) : '';
      if (normD && hasMissingExportDate(normD)) {
        showToast('Menyiapkan data arsip Lubetruck...', 'info');
        await fetchArchiveJobsOnDemand(normD, normD);
      }
    } else if (sourceType === 'WT' && typeof fetchArchiveJobsOnDemand === 'function') {
      const filterDate = document.getElementById('wt-filter-date')?.value || state.watertruckState?.filterDate || '';
      const normD = filterDate ? ((typeof normalizeDateStr === 'function') ? normalizeDateStr(filterDate) : String(filterDate).split('T')[0]) : '';
      if (normD && hasMissingExportDate(normD)) {
        showToast('Menyiapkan data arsip Water Truck...', 'info');
        await fetchArchiveJobsOnDemand(normD, normD);
      }
    } else if (sourceType === 'RIWAYAT') {
      const compStartDateInput = document.getElementById('comp-filter-start-date');
      const compEndDateInput = document.getElementById('comp-filter-end-date');
      const startDate = compStartDateInput?.value || state.completedFilterStartDate || '';
      const endDate = compEndDateInput?.value || state.completedFilterEndDate || startDate;
      const effStart = startDate || endDate;
      const effEnd = endDate || startDate;
      if (effStart) {
        const needHist = (typeof window.isHistoryRangeCovered === 'function')
          ? !window.isHistoryRangeCovered(effStart, effEnd)
          : !window._hasLoadedJobHistory;
        const needActive = (typeof _hasMissingCacheDatesInRange === 'function')
          ? _hasMissingCacheDatesInRange(effStart, effEnd)
          : Boolean(sevenDaysAgo && effStart < sevenDaysAgo);
        if (needHist || needActive) {
          showToast('Menyiapkan data arsip Riwayat Selesai...', 'info');
          const jobsTasks = [];
          if (needHist && typeof loadJobHistoryFromSupabase === 'function') {
            jobsTasks.push(loadJobHistoryFromSupabase(false, effStart, effEnd));
          }
          if (needActive && typeof fetchArchiveJobsOnDemand === 'function') {
            jobsTasks.push(fetchArchiveJobsOnDemand(effStart, effEnd));
          }
          if (jobsTasks.length > 0) await Promise.all(jobsTasks);
        }
      }
    } else if (sourceType === 'PICA' && typeof loadJobHistoryFromSupabase === 'function') {
      const picaStart = document.getElementById('pica-filter-start-date')?.value || state.picaFilterStartDate || '';
      const picaEnd = document.getElementById('pica-filter-end-date')?.value || state.picaFilterEndDate || picaStart;
      const effPStart = picaStart || picaEnd || null;
      const effPEnd = picaEnd || picaStart || null;
      const needPicaHist = (effPStart && effPEnd && typeof window.isHistoryRangeCovered === 'function')
        ? !window.isHistoryRangeCovered(effPStart, effPEnd)
        : !window._hasLoadedJobHistory;
      if (needPicaHist) {
        showToast('Menyiapkan data arsip PICA...', 'info');
        await loadJobHistoryFromSupabase(false, effPStart, effPEnd);
      }
    }
  }

  let jobs = [];
  let fileNamePrefix = 'Data_Operasional';

  if (sourceType === 'LT') {
    fileNamePrefix = 'Data_Lubetruck';
    const filterDate = document.getElementById('lt-filter-date')?.value || state.lubetruckState?.filterDate || '';
    const filterShift = document.getElementById('lt-filter-shift')?.value || 'ALL';
    const filterCluster = document.getElementById('lt-filter-cluster')?.value || 'ALL';
    const activeCat = state.lubetruckState?.activeCategory || 'small';
    const searchVal = (document.getElementById('lt-search-input')?.value || '').toLowerCase().trim();

    jobs = (state.lubetruckState?.jobs || []).filter(j => {
      if (j.cat !== activeCat) return false;
      if (filterDate && normalizeDateStr(j.tanggal) !== normalizeDateStr(filterDate)) return false;
      if (filterShift !== 'ALL' && String(j.shift) !== String(filterShift)) return false;
      if (filterCluster !== 'ALL' && !isClusterMatchFilter(j.cluster, filterCluster)) return false;
      if (searchVal) {
        const text = `${j.noLambung || ''} ${j.typeUnit || ''} ${j.lokasi || ''} ${j.opt || ''}`.toLowerCase();
        if (!text.includes(searchVal)) return false;
      }
      return true;
    });
  } else if (sourceType === 'WT') {
    fileNamePrefix = 'Data_WaterTruck';
    const filterDate = document.getElementById('wt-filter-date')?.value || state.watertruckState?.filterDate || '';
    const filterShift = document.getElementById('wt-filter-shift')?.value || 'ALL';
    const filterCluster = document.getElementById('wt-filter-cluster')?.value || 'ALL';
    const activeCat = state.watertruckState?.activeCategory || 'coal';
    const searchVal = (document.getElementById('wt-search-input')?.value || '').toLowerCase().trim();

    jobs = (state.watertruckState?.jobs || []).filter(j => {
      if (j.cat !== activeCat) return false;
      if (filterDate && normalizeDateStr(j.tanggal) !== normalizeDateStr(filterDate)) return false;
      if (filterShift !== 'ALL' && String(j.shift) !== String(filterShift)) return false;
      if (filterCluster !== 'ALL' && !isClusterMatchFilter(j.cluster, filterCluster)) return false;
      if (searchVal) {
        const text = `${j.noLambung || ''} ${j.typeUnit || ''} ${j.lokasi || ''} ${j.opt || ''}`.toLowerCase();
        if (!text.includes(searchVal)) return false;
      }
      return true;
    });
  } else if (sourceType === 'JOBREQ') {
    fileNamePrefix = 'Data_JobRequest';
    const filterType = document.getElementById('admin-jobreq-filter-type')?.value || state.adminJobReqFilterType || 'ALL';
    let pool = [];
    if (filterType === 'LT') {
      pool = [...(state.unscheduledLtJobs || [])];
    } else if (filterType === 'WT') {
      pool = [...(state.unscheduledWtJobs || [])];
    } else {
      pool = [
        ...(state.unscheduledLtJobs || []),
        ...(state.unscheduledWtJobs || [])
      ];
    }
    const searchVal = (document.getElementById('admin-jobreq-search-input')?.value || '').toLowerCase().trim();

    jobs = pool.filter(j => {
      if (searchVal) {
        const text = `${j.noLambung || ''} ${j.typeUnit || ''} ${j.lokasi || ''} ${j.pemesan || ''} ${j.namaPemesan || ''} ${j.opt || ''}`.toLowerCase();
        if (!text.includes(searchVal)) return false;
      }
      return true;
    });
  } else if (sourceType === 'PICA') {
    fileNamePrefix = 'Data_Log_PICA_Kendala';
    jobs = (typeof getFilteredPicaJobs === 'function') ? getFilteredPicaJobs() : [];
  } else if (sourceType === 'AIRCLEANER') {
    fileNamePrefix = 'Data_Clean_Air_Cleaner';
    const currentTab = state.airCleanerCategoryTab || 'non_coal';
    const selectedCluster = (document.getElementById('filter-aircleaner-cluster')?.value || 'ALL');
    const selectedType = (document.getElementById('filter-aircleaner-type')?.value || 'ALL');
    const searchVal = (document.getElementById('search-aircleaner-input')?.value || '').toLowerCase().trim();

    if (currentTab === 'replace') {
      fileNamePrefix = 'Data_Replace_Air_Cleaner';
      const replacements = Array.isArray(state.airCleanerReplacements) ? state.airCleanerReplacements : [];
      let filtered = replacements.filter(r => {
        const rUnit = r.no_lambung || r.noLambung || '';
        if (isUnitFromRomCluster(rUnit, r)) return false;
        if (selectedCluster !== 'ALL' && getAirCleanerUnitCluster(rUnit, r) !== selectedCluster) return false;
        if (searchVal) {
          const text = `${rUnit} ${r.type_model || r.typeUnit || ''} ${r.lokasi || ''} ${r.pic || r.optPic || ''}`.toLowerCase();
          if (!text.includes(searchVal)) return false;
        }
        if (selectedType !== 'ALL') {
          const rType = r.type_model || r.typeUnit || (typeof getUnitTypeFromMaster === 'function' ? getUnitTypeFromMaster(rUnit, '') : '');
          if (rType !== selectedType) return false;
        }
        return true;
      });

      if (filtered.length === 0) {
        alert('Tidak ada data riwayat replace yang sesuai untuk diunduh.');
        return;
      }

      // Yang terdata hanya unit dan tanggal saja
      const headers = ['No', 'No Unit', 'Type Unit', 'Tanggal'];
      const rows = filtered.map((r, idx) => {
        const noUnit = r.no_lambung || r.noLambung || '-';
        const typeUnit = r.type_model || r.typeUnit || (typeof getUnitTypeFromMaster === 'function' ? getUnitTypeFromMaster(noUnit, '-') : '-');
        const tgl = r.tanggal || r.tanggalReplace || (typeof getEffectiveTodayString === 'function' ? getEffectiveTodayString() : '-');
        return [idx + 1, noUnit, typeUnit, tgl];
      });

      return exportExcelSimpleTable(headers, rows, fileNamePrefix, 'REPLACE_AIR_CLEANER');
    } else {
      // Tab 'non_coal' atau 'coal'
      const isTabCoal = (currentTab === 'coal');
      fileNamePrefix = isTabCoal ? 'Data_Clean_Air_Cleaner_COAL' : 'Data_Clean_Air_Cleaner_NON_COAL';

      let rawList = state.airCleanerMonitor || [];
      let allowedBaseList = rawList.filter(m => isEligibleAirCleanerUnit(m.noLambung, m));

      if (selectedCluster !== 'ALL') {
        allowedBaseList = allowedBaseList.filter(m => getAirCleanerUnitCluster(m.noLambung, m) === selectedCluster);
      }

      let list = allowedBaseList.filter(m => {
        const isCoal = isAirCleanerUnitCoal(m.noLambung, m.type);
        return isTabCoal ? isCoal : !isCoal;
      });

      if (selectedType !== 'ALL') {
        const selKey = normalizeAirCleanerTypeKey(selectedType);
        list = list.filter(m => {
          const mType = (m.type || (typeof getUnitTypeFromMaster === 'function' ? getUnitTypeFromMaster(m.noLambung, 'Unit') : '')).trim();
          return (mType === selectedType) || (normalizeAirCleanerTypeKey(mType) === selKey);
        });
      }

      if (searchVal) {
        list = list.filter(m =>
          (m.noLambung && m.noLambung.toLowerCase().includes(searchVal)) ||
          (m.type && m.type.toLowerCase().includes(searchVal))
        );
      }

      if (list.length === 0) {
        alert('Tidak ada data Clean Air Cleaner yang sesuai filter untuk diunduh.');
        return;
      }

      // Format menyamping sesuai Foto 2:
      // Kolom: No | No Unit | Type Unit | Ke 1 | Ke 2 | Ke 3 | Ke 4 | Ke 5 | Ke 6
      const maxCycles = isTabCoal ? 3 : 6;
      const cycleHeaders = [];
      for (let i = 1; i <= maxCycles; i++) {
        cycleHeaders.push(`Ke ${i}`);
      }
      const headers = ['No', 'No Unit', 'Type Unit', ...cycleHeaders];
      const rows = [];
      let rowNo = 1;

      list.forEach(item => {
        const noUnit = item.noLambung || '-';
        const typeUnit = item.type || (typeof getUnitTypeFromMaster === 'function' ? getUnitTypeFromMaster(noUnit, '-') : '-');
        const cleans = Array.isArray(item.cleans) ? item.cleans : [];

        const cleanDates = cleans.map(c => {
          if (typeof c === 'object' && c !== null) {
            return c.date || c.tanggal || '';
          } else if (typeof c === 'string') {
            const dMatch = c.trim().match(/^(\d{1,4}[\/\-]\d{1,2}[\/\-]\d{1,4})/);
            if (dMatch) return dMatch[1];
            return c.replace(/\s*\(.*?\)/g, '').split('#PHOTOS#')[0].trim();
          }
          return '';
        }).filter(Boolean);

        const row = [rowNo++, noUnit, typeUnit];
        for (let i = 0; i < maxCycles; i++) {
          row.push(cleanDates[i] || '');
        }
        rows.push(row);
      });

      return exportExcelSimpleTable(headers, rows, fileNamePrefix, isTabCoal ? 'COAL' : 'NON_COAL');
    }
  } else if (sourceType === 'RIWAYAT') {
    fileNamePrefix = 'Data_Riwayat_Selesai';
    jobs = (typeof getFilteredCompletedJobs === 'function') ? getFilteredCompletedJobs() : [];
    // ATURAN PENGGUNA: Unduh Riwayat Selesai format lengkap 20 kolom & dipisah masing-masing Sheet per Type Job (termasuk Request)
    return exportExcelMultiSheetPerTypeJob(jobs, fileNamePrefix);
  } else if (sourceType === 'PICA') {
    fileNamePrefix = 'Data_Log_PICA_Kendala';
    jobs = (typeof getFilteredPicaJobs === 'function') ? getFilteredPicaJobs() : [];
    // ATURAN PENGGUNA: Unduh Log PICA Kendala format lengkap 20 kolom & dipisah masing-masing Sheet per Type Job seperti riwayat
    return exportExcelMultiSheetPerTypeJob(jobs, fileNamePrefix);
  }

  // Format kolom tabel Excel yang dipisah sesuai permintaan pengguna (Khusus Riwayat Selesai, Job Request, PICA):
  // No, No ID, Jenis Job, Plan, Waktu, Shift, Type Unit, No Unit, Cluster, Lokasi, Tgl Action, Start, End, Durasi, Status, Temuan/Kendala, Armada, OPT, MP 1, MP 2
  const headers = [
    'No',
    'No ID',
    'Jenis Job',
    'Plan',
    'Waktu',
    'Shift',
    'Type Unit',
    'No Unit',
    'Cluster',
    'Lokasi',
    'Tgl Action',
    'Start',
    'End',
    'Durasi',
    'Status',
    'Temuan/Kendala',
    'Armada',
    'OPT',
    'MP 1',
    'MP 2'
  ];

  const rows = jobs.map((j, idx) => {
    const noId = (typeof getJobNoId === 'function') ? getJobNoId(j) : (j.noId || j.id || '-');
    const timestamp = (typeof formatJobTimestampForExport === 'function') ? formatJobTimestampForExport(j) : '-';
    const plan = j.tanggal || '-';
    const waktu = j.waktu || '-';
    const shift = j.shift ? `Shift ${j.shift}` : '-';
    const typeUnit = j.typeUnit || j.tipeUnit || '-';
    const noUnit = j.noLambung || j.unit || '-';
    const cluster = j.cluster ? formatClusterLabel(j.cluster) : '-';
    const lokasi = j.lokasi || '-';

    const { hmStart, hmEnd } = (typeof formatJobHmForExport === 'function') ? formatJobHmForExport(j) : { hmStart: '-', hmEnd: '-' };

    const isActioned = Boolean(j.jamStart || j.status === 'ach' || j.status === 'done' || j.status === 'service' || j.status === 'bd' || j.status === 'non_ach');
    const tglAction = isActioned ? (j.tanggalRealisasi || j.tanggal || '-') : '-';

    const startAction = j.jamStart || '-';
    const endAction = j.jamEnd || '-';

    // Durasi: Perbaiki error HTML badge menjadi teks waktu murni (misal: "5 menit")
    let durasi = '-';
    const diff = (typeof calculateDurationRaw === 'function') ? calculateDurationRaw(j.jamStart, j.jamEnd) : null;
    if (diff !== null && !isNaN(diff)) {
      durasi = `${diff} menit`;
    } else if (j.durasi !== null && j.durasi !== undefined && j.durasi !== '') {
      durasi = `${j.durasi} menit`;
    }

    const status = j.status ? j.status.toUpperCase() : 'SCHEDULED';
    const kendala = j.alasanNonAch || j.keterangan || j.kendala || '-';
    const armada = j.armada || j.ltUnit || (j.id && String(j.id).includes('WT') ? 'Water Truck' : 'Lubetruck');
    const opt = j.opt || j.operator || '-';
    const mp1 = j.mp1 || j.personil1 || '-';
    const mp2 = j.mp2 || j.personil2 || '-';

    // Tentukan Jenis Job: Small Track, Big Digger, Top Up Oil, Air Cleaner, Washing Coal, Washing ROM, Washing Non-Coal, atau Job Request
    const jenisJob = (typeof getJobSchLabel === 'function') ? getJobSchLabel(j) : 'Scheduled';

    return [
      idx + 1,
      noId,
      timestamp,
      jenisJob,
      plan,
      waktu,
      shift,
      typeUnit,
      noUnit,
      cluster,
      lokasi,
      hmStart,
      hmEnd,
      tglAction,
      startAction,
      endAction,
      durasi,
      status,
      kendala,
      armada,
      opt,
      mp1,
      mp2
    ];
  });

  const aoa = [headers, ...rows];
  const ws = XLSX.utils.aoa_to_sheet(aoa);

  // Auto-fit kolom agar rapi saat dibuka di Microsoft Excel
  const colWidths = headers.map((h, i) => {
    let max = h.length;
    rows.forEach(r => {
      const val = String(r[i] || '');
      if (val.length > max) max = val.length;
    });
    return { wch: Math.min(Math.max(max + 3, 10), 45) };
  });
  ws['!cols'] = colWidths;

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'DATA_OPERASIONAL');

  const todayStr = (typeof getEffectiveTodayString === 'function') ? getEffectiveTodayString() : new Date().toISOString().split('T')[0];
  const fullFileName = `${fileNamePrefix}_${todayStr}.xlsx`;
  XLSX.writeFile(wb, fullFileName);
}
window.downloadExcelData = downloadExcelData;


// Initialization on DOMContentLoaded

// ==========================================================================
// SPLASH SCREEN CONTROLLER & WALLPAPER ROTATOR (DURASI 3 DETIK)
// ==========================================================================
const SPLASH_WALLPAPERS = [
  'https://lh3.googleusercontent.com/d/1HdWJm4xe7WoW7rkbBfZN_T6YRT2Er86F',
  'https://lh3.googleusercontent.com/d/1wwl4IRJggVH1EBW54ANXb2Mi3dnUejEU'
];

function initSplashScreen() {
  const splashEl = document.getElementById('app-splash-screen');
  const imgEl = document.getElementById('splash-wallpaper-img');
  if (!splashEl) return;

  if (imgEl) {
    // Ambil indeks wallpaper terakhir dari storage, lalu ganti ke wallpaper berikutnya
    let lastIndex = 0;
    try {
      const stored = (typeof safeStorage !== 'undefined')
        ? safeStorage.getItem('SE_SPLASH_WALLPAPER_INDEX')
        : localStorage.getItem('SE_SPLASH_WALLPAPER_INDEX');
      lastIndex = parseInt(stored || '0', 10);
      if (isNaN(lastIndex) || lastIndex < 0 || lastIndex >= SPLASH_WALLPAPERS.length) {
        lastIndex = 0;
      }
    } catch (e) {
      lastIndex = 0;
    }

    // Pasang gambar wallpaper terpilih
    const selectedWallpaper = SPLASH_WALLPAPERS[lastIndex];
    imgEl.src = selectedWallpaper;

    // Simpan index berikutnya agar berganti saat dibuka lagi
    const nextIndex = (lastIndex + 1) % SPLASH_WALLPAPERS.length;
    try {
      if (typeof safeStorage !== 'undefined') {
        safeStorage.setItem('SE_SPLASH_WALLPAPER_INDEX', nextIndex.toString());
      } else {
        localStorage.setItem('SE_SPLASH_WALLPAPER_INDEX', nextIndex.toString());
      }
    } catch (e) { }

    setTimeout(() => {
      imgEl.classList.remove('opacity-0');
      imgEl.classList.add('opacity-100');
    }, 50);
  }

  // Hilangkan splash screen setelah 2 detik dengan transisi halus
  setTimeout(() => {
    splashEl.classList.add('opacity-0', 'pointer-events-none');
    setTimeout(() => {
      splashEl.style.display = 'none';
    }, 500);
  }, 2000);
}
window.initSplashScreen = initSplashScreen;


// Listener Resize Window untuk menjaga skala font sinkron antara Desktop & Mobile
window.addEventListener('resize', () => {
  if (typeof activeConfirmedFontStep !== 'undefined') {
    const step = (typeof pendingFontStep !== 'undefined') ? pendingFontStep : activeConfirmedFontStep;
    applyFontStep(step);
  }
  if (typeof syncCompletedTableMobileHeight === 'function') {
    requestAnimationFrame(syncCompletedTableMobileHeight);
  }
});

// Inisialisasi Aplikasi Terproteksi & Tahan Banting (Anti Macet) - RENDER-FIRST STARTUP
/**
 * Gestur Sentuh Geser Layar HP (Mobile Touch Swipe) untuk Menu Schedule
 * Memungkinkan personil menggeser ke kiri untuk kategori berikutnya, dan ke kanan untuk kategori sebelumnya.
 * Lubetruck: Greasing Small Track <-> Big Digger <-> Clean Air Cleaner <-> Top Up Oil
 * Water Truck: Washing Coal <-> Washing ROM <-> Washing Non-Coal
 */
function initScheduleSwipeGestures() {
  const ltCats = ['small', 'digger', 'aircleaner', 'topup'];
  const wtCats = ['coal', 'rom', 'non_coal'];

  function setupSwipeHandler(containerId, getActiveCatFn, switchCatFn, catList) {
    const targetContainer = document.getElementById(containerId);
    if (!targetContainer) return;

    let startX = 0;
    let startY = 0;
    let startTime = 0;
    let isValidGesture = false;

    targetContainer.addEventListener('touchstart', (e) => {
      // Abaikan jika menyentuh input form atau modal dialog sedang terbuka
      if (e.target.closest('input, select, textarea, [contenteditable="true"]')) {
        isValidGesture = false;
        return;
      }
      const openModal = document.querySelector('.modal:not(.hidden), [id^="modal-"]:not(.hidden)');
      if (openModal) {
        isValidGesture = false;
        return;
      }

      const touch = e.touches[0];
      startX = touch.clientX;
      startY = touch.clientY;
      startTime = Date.now();
      isValidGesture = true;
    }, { passive: true });

    targetContainer.addEventListener('touchmove', (e) => {
      if (!isValidGesture) return;
      const touch = e.touches[0];
      const diffX = Math.abs(touch.clientX - startX);
      const diffY = Math.abs(touch.clientY - startY);
      // Jika gerakan vertikal lebih dominan dari horizontal, batalkan gesture agar scrolling layar tetap normal
      if (diffY > diffX && diffY > 30) {
        isValidGesture = false;
      }
    }, { passive: true });

    targetContainer.addEventListener('touchend', (e) => {
      if (!isValidGesture) return;
      isValidGesture = false;

      const touch = e.changedTouches[0];
      const deltaX = touch.clientX - startX;
      const deltaY = touch.clientY - startY;
      const elapsed = Date.now() - startTime;

      // Ambang batas swipe horizontal:
      // 1. Jarak horizontal minimal 45px
      // 2. Perpindahan horizontal lebih dominan daripada vertikal minimal 1.35x
      // 3. Durasi sentuhan di bawah 650ms (swipe wajar)
      if (Math.abs(deltaX) >= 45 && Math.abs(deltaX) > Math.abs(deltaY) * 1.35 && elapsed < 650) {
        const currentCat = getActiveCatFn();
        const currentIndex = catList.indexOf(currentCat);
        if (currentIndex === -1) return;

        if (deltaX < 0) {
          // Geser ke KIRI (Jari ditarik dari kanan ke kiri) -> Kategori berikutnya
          if (currentIndex < catList.length - 1) {
            const nextCat = catList[currentIndex + 1];
            switchCatFn(nextCat);
          }
        } else {
          // Geser ke KANAN (Jari ditarik dari kiri ke kanan) -> Kategori sebelumnya
          if (currentIndex > 0) {
            const prevCat = catList[currentIndex - 1];
            switchCatFn(prevCat);
          }
        }
      }
    }, { passive: true });
  }

  setupSwipeHandler('tab-lt-schedule', () => state.lubetruckState?.activeCategory || 'small', switchLtCategory, ltCats);
  setupSwipeHandler('tab-wt-schedule', () => state.watertruckState?.activeCategory || 'coal', switchWtCategory, wtCats);
}
window.initScheduleSwipeGestures = initScheduleSwipeGestures;

function bootApplication() {
  try {
    initSplashScreen();
  } catch (e) {
    console.warn('[Boot] initSplashScreen warning:', e);
    const sp = document.getElementById('app-splash-screen');
    if (sp) sp.style.display = 'none';
  }

  try {
    if (typeof getSavedFontStep === 'function' && typeof applyFontStep === 'function') {
      applyFontStep(getSavedFontStep());
    }
  } catch (e) { console.warn('[Boot] applyFontStep warning:', e); }

  try {
    if (typeof initMobileBottomNavHaptic === 'function') {
      initMobileBottomNavHaptic();
    }
  } catch (e) { console.warn('[Boot] initMobileBottomNavHaptic warning:', e); }

  // 1. RENDER-FIRST: Pulihkan state & 300 transaksi terbaru dari LocalStorage seketika
  try { loadDatabaseSync(); } catch (e) { console.warn('[Boot] loadDatabaseSync warning:', e); }
  try { initMiningWeekData(); } catch (e) { console.warn('[Boot] initMiningWeekData warning:', e); }
  try { updateAppVersionBadge(); } catch (e) { console.warn('[Boot] updateAppVersionBadge warning:', e); }

  // 2. Siapkan instance client Supabase di memori (0 HTTP request / 0 WebSocket sebelum sesi login terverifikasi)
  try {
    if (typeof ensureSupabaseClient === 'function') {
      ensureSupabaseClient(false);
    }
  } catch (e) { console.warn('[Boot] ensureSupabaseClient warning:', e); }

  try {
    if (typeof loadRemotePhotoLogsFromGoogleSheet === 'function') {
      loadRemotePhotoLogsFromGoogleSheet();
    }
  } catch (e) { console.warn('[Boot] loadRemotePhotoLogsFromGoogleSheet warning:', e); }

  try {
    if (state.lubetruckState?.jobs) {
      const histJobIds = new Set((state.jobHistory || []).map(h => String(h.job_id || h.id || '')));
      const histUnitKeys = new Set((state.jobHistory || []).map(h => `${String(h.no_lambung || '').trim().toUpperCase()}_${h.tanggal_eksekusi || h.tanggal_rencana || ''}_${h.shift_rencana || 1}_${String(h.cat || '').toLowerCase().trim()}`));
      state.lubetruckState.jobs.forEach(j => {
        if (!j.tanggalRealisasi) j.tanggalRealisasi = j.tanggal || getEffectiveTodayString();
        const jId = String(j.id || '');
        const jKey = `${String(j.noLambung || '').trim().toUpperCase()}_${j.tanggal || ''}_${j.shift || 1}_${String(j.cat || '').toLowerCase().trim()}`;
        const isInHist = histJobIds.has(jId) || histUnitKeys.has(jKey);
        if (!isInHist && (j.keterangan === 'Selesai (Eviden Foto Terlampir)' || (j.jamStart === '08:00' && j.jamEnd === '08:00' && (!j.durasi || j.durasi === 0)))) {
          j.status = 'scheduled';
          j.isPending = false;
          j.isLocked = false;
          j.is_locked = false;
          j.jamStart = '';
          j.jamEnd = '';
          j.durasi = null;
          j.keterangan = '';
          j.fotos = [];
        }
        if (String(j.status || '').toLowerCase().trim() === 'scheduled') {
          j.fotos = [];
          const sId = (typeof getJobNoId === 'function') ? getJobNoId(j) : (j.noId || j.no_id);
          if (sId && sId !== '-') safeStorage.removeItem('SE_JOB_FOTOS_' + sId);
          if (j.id) safeStorage.removeItem('SE_JOB_FOTOS_' + j.id);
        }
      });
      safeStorage.setItem('SE_LT_JOBS', JSON.stringify(state.lubetruckState.jobs));
    }
    // Normalisasi riwayat ROM 04/11/2026 Shift 1 pagi (05:00-09:00) yang sempat tercatat sebagai W2 agar kembali ke W1
    if (Array.isArray(state.jobHistory)) {
      let histChanged = false;
      state.jobHistory.forEach(h => {
        if (!h) return;
        const hCat = String(h.cat || '').toLowerCase().trim();
        const hTgl = String(h.tanggal_rencana || h.tanggal_eksekusi || '').split('T')[0];
        const hShift = parseInt(h.shift_rencana || h.shift || 1, 10);
        const hJam = String(h.jam_start || h.jamStart || '').trim();
        if (hCat === 'rom' && hTgl === '2026-11-04' && hShift === 1 && hJam >= '05:00' && hJam <= '09:00') {
          if (h.washing_round === 2 || String(h.id || '').includes('-W2-') || h.waktu_rencana === '11:55 s/d 12:10') {
            h.id = String(h.id || '').replace('-W2-', '-');
            if (h.job_id) h.job_id = String(h.job_id).replace('-W2-', '-');
            if (h.no_id) h.no_id = String(h.no_id).replace('-W2-', '-');
            h.washing_round = 1;
            h.washingRound = 1;
            h.waktu_rencana = '06:25 s/d 06:44';
            histChanged = true;
          }
        }
      });
      if (histChanged && typeof saveHistoryToLocalStorageSafely === 'function') {
        saveHistoryToLocalStorageSafely(state.jobHistory);
      }
    }
    if (state.watertruckState?.jobs) {
      state.watertruckState.jobs.forEach(j => {
        if (j && typeof j.id === 'string' && j.id.startsWith('WT-WSR-')) {
          j.id = j.id.replace(/^WT-WSR-/, 'WT-WSC-');
        }
      });
      const romUnits0411 = [
        { noLambung: 'D5172AMM', typeUnit: 'D155A-6' },
        { noLambung: 'EB521001AMM', typeUnit: 'AMM_SY215E' },
        { noLambung: 'EB521002AMM', typeUnit: 'AMM_SY215E' },
        { noLambung: 'EB56001AMM', typeUnit: 'AMM_SY600E' },
        { noLambung: 'EB56002AMM', typeUnit: 'AMM_SY600E' },
        { noLambung: 'EB56003AMM', typeUnit: 'AMM_SY600E' },
        { noLambung: 'EB56004AMM', typeUnit: 'AMM_SY600E' },
        { noLambung: 'EB56005AMM', typeUnit: 'AMM_SY600E' },
        { noLambung: 'WB596001AMM', typeUnit: 'AMM_SW966E' },
        { noLambung: 'WB596002AMM', typeUnit: 'AMM_SW966E' },
        { noLambung: 'WB596003AMM', typeUnit: 'AMM_SW966E' },
        { noLambung: 'WB596004AMM', typeUnit: 'AMM_SW966E' }
      ];
      const existingW2Ids0411 = new Set(state.watertruckState.jobs.map(j => String(j?.id || '')));
      const histIds0411 = new Set((state.jobHistory || []).map(h => String(h?.id || h?.job_id || '').replace(/-\d{4}$/, '')));
      romUnits0411.forEach(u => {
        const w2Id = `WT-WSC-04112026-1-${u.noLambung}-W2`;
        if (!existingW2Ids0411.has(w2Id) && !histIds0411.has(w2Id)) {
          state.watertruckState.jobs.push({
            id: w2Id,
            noLambung: u.noLambung,
            typeUnit: u.typeUnit,
            cat: 'rom',
            jobType: 'sch_wt',
            tanggal: '2026-11-04',
            tanggalRealisasi: '2026-11-04',
            shift: 1,
            washingRound: 2,
            washing_round: 2,
            cluster: 'ROM',
            waktu: '11:55 s/d 12:10',
            lokasi: 'ROM A2',
            wtUnit: 'WT2620',
            armada: 'WT2620',
            opt: 'RENO SAFRUDIN SYIHFULLAH',
            mp1: 'ARYA (TIA)',
            mp2: 'HERFAN FRANSISCO (TIA)',
            adaOperator: 'Ya',
            unitTurun: 'Ya',
            unitSwing: 'Tidak',
            jamStart: '',
            jamEnd: '',
            durasi: null,
            hmStart: null,
            hmEnd: null,
            status: 'scheduled',
            keterangan: '',
            fotos: []
          });
        }
      });
      const histJobIds = new Set((state.jobHistory || []).map(h => String(h.job_id || h.id || '')));
      const histUnitKeys = new Set((state.jobHistory || []).map(h => `${String(h.no_lambung || '').trim().toUpperCase()}_${h.tanggal_eksekusi || h.tanggal_rencana || ''}_${h.shift_rencana || 1}_${String(h.cat || '').toLowerCase().trim()}_W${h.washing_round || h.washingRound || 1}`));
      state.watertruckState.jobs.forEach(j => {
        if (!j.tanggalRealisasi) j.tanggalRealisasi = j.tanggal || getEffectiveTodayString();
        const jId = String(j.id || '');
        const jRound = (typeof getJobWashingRound === 'function') ? getJobWashingRound(j) : (parseInt(j.washingRound || (jId.includes('-W2') ? 2 : 1), 10) || 1);
        const jKey = `${String(j.noLambung || '').trim().toUpperCase()}_${j.tanggal || ''}_${j.shift || 1}_${String(j.cat || '').toLowerCase().trim()}_W${jRound}`;
        const isInHist = histJobIds.has(jId) || histUnitKeys.has(jKey);
        if (!isInHist && (j.keterangan === 'Selesai (Eviden Foto Terlampir)' || (j.jamStart === '08:00' && j.jamEnd === '08:00' && (!j.durasi || j.durasi === 0)))) {
          j.status = 'scheduled';
          j.isPending = false;
          j.isLocked = false;
          j.is_locked = false;
          j.jamStart = '';
          j.jamEnd = '';
          j.durasi = null;
          j.keterangan = '';
          j.fotos = [];
        }
        if (String(j.status || '').toLowerCase().trim() === 'scheduled') {
          j.fotos = [];
          const sId = (typeof getJobNoId === 'function') ? getJobNoId(j) : (j.noId || j.no_id);
          if (sId && sId !== '-') safeStorage.removeItem('SE_JOB_FOTOS_' + sId);
          if (j.id) safeStorage.removeItem('SE_JOB_FOTOS_' + j.id);
        }
      });
      safeStorage.setItem('SE_WT_JOBS', JSON.stringify(state.watertruckState.jobs));
    }
  } catch (e) { }

  try { initDashboardFilters(); } catch (e) { }
  try { syncAllDateFiltersToToday(); } catch (e) { }
  try {
    updateLiveClocks();
    if (!window._liveClockTimer) {
      window._liveClockTimer = setInterval(updateLiveClocks, 1000);
    }
  } catch (e) { }
  try { enforceDateRestrictions(); } catch (e) { }

  try {
    const rosterPeriodInput = document.getElementById('roster-upload-period');
    if (rosterPeriodInput) {
      const now = new Date();
      const yyyy = now.getFullYear();
      const mm = String(now.getMonth() + 1).padStart(2, '0');
      rosterPeriodInput.value = `${yyyy}-${mm}`;
    }
  } catch (e) { }

  try {
    const stored = safeStorage.getItem('SE_SESSION_USER');
    if (stored) {
      const user = JSON.parse(stored);
      if (user && (user.role || user.jabatan)) {
        if (user.role === 'mp_lt') user.role = 'oilman';
        if (user.role === 'mp_wt') user.role = 'washingman';
        if (['gl', 'group_leader', 'group leader'].includes(String(user.role || '').toLowerCase().trim())) {
          user.role = 'gl';
        }

        if (user.jabatan) {
          const jLower = String(user.jabatan).toLowerCase();
          if (jLower.includes('wash') || jLower.includes('cuci')) {
            user.role = 'washingman';
          } else if (jLower.includes('oil') || jLower.includes('lube')) {
            user.role = 'oilman';
          } else if (jLower.includes('track')) {
            user.role = 'track';
          } else if (jLower.includes('cmc')) {
            user.role = 'cmc';
          } else if (String(user.role || '').toLowerCase() !== 'admin' && !jLower.includes('admin') && jLower.includes('planner')) {
            user.role = 'planner';
          } else if (String(user.role || '').toLowerCase() !== 'admin' && (jLower.includes('group leader') || /\bgl\b/.test(jLower))) {
            user.role = 'gl';
          }
        }

        if (user.role === 'washingman' && (!user.jabatan || user.jabatan === 'Staff Operasional')) {
          user.jabatan = 'Washingman';
        } else if (user.role === 'oilman' && (!user.jabatan || user.jabatan === 'Staff Operasional')) {
          user.jabatan = 'Oilman';
        } else if (user.role === 'gl' && (!user.jabatan || user.jabatan === 'Staff Operasional')) {
          user.jabatan = 'Group Leader (GL)';
        } else if (user.role === 'planner' && (!user.jabatan || user.jabatan === 'Staff Operasional')) {
          user.jabatan = 'Planner';
        }

        state.currentUser = user;
        const _bootRole = String(user.role || '').toLowerCase().trim();
        const _isExecDash = ['admin', 'planner', 'basecontrol', 'base_control', 'bsc', 'track', 'tim_track', 'gl', 'group_leader'].includes(_bootRole);
        if (typeof ensureSupabaseClient === 'function' && ensureSupabaseClient(false)) {
          window._initialBootJobsPending = true;
          if (_isExecDash) window._initialBootHistoryPending = true;
        }
        renderAppForUser(user);
        // Jalankan sinkronisasi Supabase & Realtime WebSocket SETELAH sesi user terpulihkan (role sudah akurat & 0 request saat belum login)
        try {
          initSupabase().then(() => {
            if (typeof startRelaxedBackgroundPolling === 'function') {
              startRelaxedBackgroundPolling();
            }
          }).catch(() => {
            window._initialBootJobsPending = false;
            window._initialBootHistoryPending = false;
          });
        } catch (eSupaBoot) {
          window._initialBootJobsPending = false;
          window._initialBootHistoryPending = false;
          console.warn('[Boot] initSupabase post-session warning:', eSupaBoot);
        }
      } else {
        if (typeof resetLoginButtonState === 'function') resetLoginButtonState();
      }
    } else {
      if (typeof resetLoginButtonState === 'function') resetLoginButtonState();
    }
  } catch (e) {
    safeStorage.removeItem('SE_SESSION_USER');
    if (typeof resetLoginButtonState === 'function') resetLoginButtonState();
  }

  // Inisialisasi gestur geser (swipe left / right) pada menu schedule Lubetruck & Water Truck untuk mode HP
  try {
    if (typeof initScheduleSwipeGestures === 'function') {
      initScheduleSwipeGestures();
    }
  } catch (eSwipe) { }

  // Inisialisasi tombol silang pengkosong input pencarian di seluruh halaman
  try {
    if (typeof initSearchClearButtons === 'function') {
      initSearchClearButtons();
    }
  } catch (eClear) { }
}
window.bootApplication = bootApplication;

// Eksekusi bootApplication: Baik jika DOMContentLoaded sedang menunggu maupun sudah lewat
if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', bootApplication);
} else {
  bootApplication();
}

// Shortcut Keyboard untuk Lightbox Foto (ESC untuk keluar, + / - untuk zoom, 0 untuk reset)
document.addEventListener('keydown', (e) => {
  const previewModal = document.getElementById('modal-photo-preview');
  if (previewModal && !previewModal.classList.contains('hidden')) {
    if (e.key === 'Escape') {
      closePhotoPreview();
    } else if (e.key === '+' || e.key === '=') {
      zoomPhoto(0.25);
    } else if (e.key === '-' || e.key === '_') {
      zoomPhoto(-0.25);
    } else if (e.key === '0') {
      resetPhotoZoom();
    }
  }
});

document.addEventListener('dblclick', function (e) {
  e.preventDefault();
}, { passive: false });

// ========================================================================
// FITUR LUPA PASSWORD (2-STEP IN-CARD) & PENDAFTARAN AKUN IN-CARD
// ========================================================================
let verifiedForgotUser = null;

// window.switchAuthPanel sudah didefinisikan secara global di head

// Pastikan fungsi kembali ke Step 1 Lupa Password mengubah class dan style secara tegas
function backToForgotStep1() {
  const step1 = document.getElementById('forgot-step-1');
  const step2 = document.getElementById('forgot-step-2');
  if (step1) {
    step1.classList.remove('hidden');
    step1.style.display = 'flex';
  }
  if (step2) {
    step2.classList.add('hidden');
    step2.style.display = 'none';
  }
  const errNrp = document.getElementById('forgot-nrp-error');
  if (errNrp) errNrp.classList.add('hidden');
  const forgotInput = document.getElementById('forgot-input-nrp');
  if (forgotInput) setTimeout(() => forgotInput.focus(), 50);
}

// TAHAP 1 LUPA PASSWORD: Isi NRP saja -> Cek ke sistem
async function handleVerifyForgotNrp(event) {
  if (event) {
    try { event.preventDefault(); event.stopPropagation(); } catch (e) { }
  }

  const input = document.getElementById('forgot-input-nrp');
  const errEl = document.getElementById('forgot-nrp-error');
  const errText = document.getElementById('forgot-nrp-error-text');
  const nrp = (input?.value || '').trim();

  if (errEl) errEl.classList.add('hidden');

  if (!nrp) {
    if (errEl && errText) {
      errText.textContent = 'Masukkan NRP Anda terlebih dahulu!';
      errEl.classList.remove('hidden');
    } else {
      showToast('Masukkan NRP Anda!', 'warning');
    }
    if (input) input.focus();
    return;
  }

  const nrpLower = nrp.toLowerCase();

  // Cari user di masterUsers, MOCK_USERS, serta local storage SE_REGISTERED_USERS
  const pool = [...(state.masterUsers || []), ...MOCK_USERS];
  try {
    const savedUsers = JSON.parse(safeStorage.getItem('SE_REGISTERED_USERS') || '[]');
    if (Array.isArray(savedUsers)) {
      pool.push(...savedUsers);
    }
  } catch (e) { }

  let target = pool.find(u => {
    const uNrp = (u.nrp || '').toLowerCase();
    return uNrp === nrpLower ||
      (nrpLower === 'admin' && (uNrp === 'admin' || uNrp === 'admin01')) ||
      (nrpLower === 'admin01' && (uNrp === 'admin' || uNrp === 'admin01')) ||
      (nrpLower === 'user' && (uNrp === 'user' || uNrp === 'user01')) ||
      (nrpLower === 'user01' && (uNrp === 'user' || uNrp === 'user01')) ||
      (nrpLower === 'om' && (uNrp === 'om' || uNrp === 'om1001')) ||
      (nrpLower === 'wm' && (uNrp === 'wm' || uNrp === 'wm2001')) ||
      (nrpLower === 'bsc' && (uNrp === 'bsc' || uNrp === 'bc01'));
  });

  // Jika belum ketemu dan ada koneksi Supabase, cek ke Supabase
  if (!target && state.supabaseClient) {
    try {
      const { data, error } = await state.supabaseClient
        .from('users')
        .select(SUPABASE_USER_COLS)
        .ilike('nrp', nrp)
        .limit(1);
      if (!error && data && data.length > 0) {
        target = {
          id: data[0].id || ('usr_' + Date.now()),
          nrp: data[0].nrp,
          nama: data[0].nama,
          role: data[0].role,
          jabatan: data[0].jabatan || 'Pegawai Tambang',
          statusAktif: true
        };
        if (!state.masterUsers.some(u => (u.nrp || '').toLowerCase() === target.nrp.toLowerCase())) {
          state.masterUsers.push(target);
        }
      }
    } catch (e) {
      console.warn('[Forgot] Supabase lookup fallback:', e);
    }
  }

  if (!target) {
    if (errEl && errText) {
      errText.textContent = `NRP "${nrp}" tidak ditemukan! Pastikan NRP sudah benar.`;
      errEl.classList.remove('hidden');
    }
    showToast(`NRP "${nrp}" belum terdaftar dalam sistem.`, 'error');
    if (input) input.focus();
    return;
  }

  // NRP Ditemukan! Lanjut ke TAHAP 2: Masukkan Password Baru
  verifiedForgotUser = target;

  const badgeNrp = document.getElementById('forgot-badge-nrp');
  const vName = document.getElementById('forgot-verified-name');
  const vRole = document.getElementById('forgot-verified-role');
  if (badgeNrp) badgeNrp.textContent = target.nrp.toUpperCase();
  if (vName) vName.textContent = target.nama || 'Pegawai Terdaftar';
  if (vRole) vRole.textContent = target.jabatan || target.role || 'Operasional Tambang';

  const step1 = document.getElementById('forgot-step-1');
  const step2 = document.getElementById('forgot-step-2');
  if (step1) {
    step1.classList.add('hidden');
    step1.style.display = 'none';
  }
  if (step2) {
    step2.classList.remove('hidden');
    step2.style.display = 'flex';
  }

  const passInput = document.getElementById('forgot-new-password');
  const confInput = document.getElementById('forgot-confirm-password');
  if (passInput) passInput.value = '';
  if (confInput) confInput.value = '';
  const passErr = document.getElementById('forgot-pass-error');
  if (passErr) passErr.classList.add('hidden');

  setTimeout(() => { if (passInput) passInput.focus(); }, 60);
  showToast(`✓ NRP terverifikasi atas nama ${target.nama}. Silakan masukkan password baru!`, 'success');
}

// TAHAP 2 LUPA PASSWORD: Simpan Password Baru
async function handleSaveNewPassword(event) {
  if (event) {
    try { event.preventDefault(); event.stopPropagation(); } catch (e) { }
  }

  if (!verifiedForgotUser) {
    showToast('Sesi verifikasi NRP tidak valid. Silakan ulangi.', 'error');
    backToForgotStep1();
    return;
  }

  const passInput = document.getElementById('forgot-new-password');
  const confInput = document.getElementById('forgot-confirm-password');
  const errEl = document.getElementById('forgot-pass-error');
  const errText = document.getElementById('forgot-pass-error-text');

  const newPass = (passInput?.value || '').trim();
  const confPass = (confInput?.value || '').trim();

  if (errEl) errEl.classList.add('hidden');

  if (!newPass || !confPass) {
    if (errEl && errText) {
      errText.textContent = 'Password baru dan konfirmasi wajib diisi!';
      errEl.classList.remove('hidden');
    }
    showToast('Password baru dan konfirmasi wajib diisi!', 'warning');
    return;
  }

  if (newPass.length < 4) {
    if (errEl && errText) {
      errText.textContent = 'Password minimal 4 karakter!';
      errEl.classList.remove('hidden');
    }
    showToast('Password minimal 4 karakter!', 'warning');
    if (passInput) passInput.focus();
    return;
  }

  if (newPass !== confPass) {
    if (errEl && errText) {
      errText.textContent = 'Password baru dan konfirmasi tidak cocok!';
      errEl.classList.remove('hidden');
    }
    showToast('Password baru dan konfirmasi tidak cocok!', 'error');
    if (confInput) confInput.focus();
    return;
  }

  const targetNrp = (verifiedForgotUser.nrp || '').toLowerCase();

  // 1. Jangan simpan password plaintext ke state.masterUsers / SE_MASTER_USERS
  // 2. Perbarui ke Supabase melalui RPC reset_user_password_by_nrp (dengan fallback aman)
  if (state.supabaseClient) {
    try {
      let rpcRes = null;
      if (typeof state.supabaseClient.rpc === 'function') {
        rpcRes = await state.supabaseClient.rpc('reset_user_password_by_nrp', {
          p_nrp: verifiedForgotUser.nrp,
          p_new_password: newPass
        });
      }
      const rpcMissing = !rpcRes || (rpcRes.error && (
        rpcRes.error.code === 'PGRST202' ||
        rpcRes.error.code === '42883' ||
        /reset_user_password_by_nrp|could not find the function|does not exist/i.test(String(rpcRes.error.message || ''))
      ));
      if (rpcMissing) {
        await state.supabaseClient
          .from('users')
          .update({ password: newPass })
          .ilike('nrp', verifiedForgotUser.nrp);
      } else if (rpcRes.error) {
        console.warn('[Forgot] Gagal reset password RPC:', rpcRes.error.message);
      }
      console.log('[Forgot] Password baru terupdate di Supabase untuk:', verifiedForgotUser.nrp);
    } catch (e) {
      console.warn('[Forgot] Gagal update password di Supabase:', e);
    }
  } else {
    // Fallback offline-only untuk akun terdaftar lokal
    try {
      const savedUsers = JSON.parse(safeStorage.getItem('SE_REGISTERED_USERS') || '[]');
      const existingIdx = savedUsers.findIndex(u => (u.nrp || '').toLowerCase() === targetNrp);
      if (existingIdx >= 0) {
        savedUsers[existingIdx].password = newPass;
        safeStorage.setItem('SE_REGISTERED_USERS', JSON.stringify(savedUsers));
      }
    } catch (e) { }
  }

  showToast(`✓ Password baru untuk NRP ${verifiedForgotUser.nrp} berhasil disimpan! Silakan masuk.`, 'success');

  // Beralih kembali ke panel login & isi otomatis form login
  window.switchAuthPanel('login');
  const loginNrp = document.getElementById('input-nrp');
  const loginPass = document.getElementById('input-password');
  if (loginNrp) loginNrp.value = verifiedForgotUser.nrp;
  if (loginPass) {
    loginPass.value = newPass;
    setTimeout(() => loginPass.focus(), 60);
  }

  // Bersihkan state temporary
  verifiedForgotUser = null;
}

// REGISTRASI IN-CARD: NRP, Nama, Jabatan, Password -> Simpan (Tanpa Pop-up)
async function handleIncardRegisterSubmit(event) {
  if (event) {
    try { event.preventDefault(); event.stopPropagation(); } catch (e) { }
  }

  const nrpInput = document.getElementById('incard-reg-nrp');
  const namaInput = document.getElementById('incard-reg-nama');
  const jabatanInput = document.getElementById('incard-reg-jabatan');
  const passInput = document.getElementById('incard-reg-password');
  const confInput = document.getElementById('incard-reg-password-confirm');
  const errEl = document.getElementById('incard-reg-error');
  const errText = document.getElementById('incard-reg-error-text');

  if (errEl) errEl.classList.add('hidden');

  const nrp = (nrpInput?.value || '').trim().toUpperCase();
  const nama = (namaInput?.value || '').trim();
  const jabatanName = (jabatanInput?.value || '').trim() || 'User Lapangan';
  const password = (passInput?.value || '').trim();
  const confirmPass = (confInput?.value || '').trim();

  if (!nrp || !nama || !jabatanName || !password) {
    if (errEl && errText) {
      errText.textContent = 'Semua kolom bertanda * wajib diisi!';
      errEl.classList.remove('hidden');
    }
    showToast('Semua kolom bertanda * wajib diisi!', 'warning');
    return;
  }

  if (password.length < 4) {
    if (errEl && errText) {
      errText.textContent = 'Password minimal 4 karakter!';
      errEl.classList.remove('hidden');
    }
    showToast('Password minimal 4 karakter!', 'warning');
    if (passInput) passInput.focus();
    return;
  }

  if (password !== confirmPass) {
    if (errEl && errText) {
      errText.textContent = 'Password dan Konfirmasi Password tidak cocok!';
      errEl.classList.remove('hidden');
    }
    showToast('Password dan Konfirmasi Password tidak cocok!', 'error');
    if (confInput) confInput.focus();
    return;
  }

  // Cek apakah NRP sudah terdaftar
  const pool = [...(state.masterUsers || []), ...MOCK_USERS];
  try {
    const savedUsers = JSON.parse(safeStorage.getItem('SE_REGISTERED_USERS') || '[]');
    if (Array.isArray(savedUsers)) pool.push(...savedUsers);
  } catch (e) { }

  const exists = pool.some(u => (u.nrp || '').toLowerCase() === nrp.toLowerCase());
  if (exists) {
    if (errEl && errText) {
      errText.textContent = `NRP ${nrp} sudah terdaftar! Gunakan NRP lain atau Lupa Password.`;
      errEl.classList.remove('hidden');
    }
    showToast(`NRP ${nrp} sudah terdaftar! Silakan login atau gunakan menu Lupa Password.`, 'warning');
    if (nrpInput) nrpInput.focus();
    return;
  }

  // Khusus registrasi mandiri publik: apapun jabatannya, role selalu 'user'
  const roleCode = 'user';

  const newUser = {
    id: 'usr_' + Date.now(),
    nrp: nrp,
    nama: nama,
    role: roleCode,
    jabatan: jabatanName,
    password: password,
    statusAktif: true
  };

  // 1. Simpan ke state.masterUsers
  if (!Array.isArray(state.masterUsers)) state.masterUsers = [];
  state.masterUsers.push(newUser);

  // 2. Simpan ke safeStorage
  try {
    const savedUsers = JSON.parse(safeStorage.getItem('SE_REGISTERED_USERS') || '[]');
    savedUsers.push(newUser);
    safeStorage.setItem('SE_REGISTERED_USERS', JSON.stringify(savedUsers));
  } catch (e) {
    console.warn('[Register] Gagal simpan user baru ke safeStorage:', e);
  }

  // 3. Simpan ke Supabase jika terhubung
  if (state.supabaseClient) {
    try {
      await state.supabaseClient.from('users').insert([{
        nrp: newUser.nrp,
        nama: newUser.nama,
        role: newUser.role === 'mp_lt' ? 'oilman' : (newUser.role === 'mp_wt' ? 'washingman' : newUser.role),
        jabatan: newUser.jabatan,
        password: newUser.password,
        status_aktif: true
      }]);
      console.log('[Auth] Pengguna baru tersimpan ke Supabase:', newUser.nrp);
    } catch (e) {
      console.warn('[Auth] Gagal simpan pengguna baru ke Supabase:', e);
    }
  }

  showToast(`✓ Akun ${nama} (${nrp}) berhasil disimpan! Silakan masuk.`, 'success');

  // Reset form pendaftaran
  if (nrpInput) nrpInput.value = '';
  if (namaInput) namaInput.value = '';
  if (jabatanInput) jabatanInput.value = '';
  if (passInput) passInput.value = '';
  if (confInput) confInput.value = '';

  // Beralih ke login & isi otomatis form login
  window.switchAuthPanel('login');
  const loginNrp = document.getElementById('input-nrp');
  const loginPass = document.getElementById('input-password');
  if (loginNrp) loginNrp.value = nrp;
  if (loginPass) {
    loginPass.value = password;
    setTimeout(() => loginPass.focus(), 60);
  }
}

// Kompatibilitas & Bind Global Window
window.handleVerifyForgotNrp = handleVerifyForgotNrp;
window.handleSaveNewPassword = handleSaveNewPassword;
window.handleIncardRegisterSubmit = handleIncardRegisterSubmit;
window.backToForgotStep1 = backToForgotStep1;

function openForgotPasswordModal() { window.switchAuthPanel('forgot'); }
function closeForgotPasswordModal() { window.switchAuthPanel('login'); }
function handleResetPasswordSelf() { handleVerifyForgotNrp(); }
function openRegisterModal() { window.switchAuthPanel('register'); }
function closeRegisterModal() { window.switchAuthPanel('login'); }
function handleRegisterSubmit(event) { handleIncardRegisterSubmit(event); }

// Load registered users saat inisialisasi state
try {
  const customUsers = JSON.parse(safeStorage.getItem('SE_REGISTERED_USERS') || '[]');
  if (Array.isArray(customUsers) && customUsers.length > 0) {
    customUsers.forEach(cu => {
      if (!state.masterUsers.some(u => (u.nrp || '').toLowerCase() === (cu.nrp || '').toLowerCase())) {
        state.masterUsers.push(cu);
      }
    });
  }
} catch (e) { }

// ========================================================================
// PWA INSTALLATION PROMPT HANDLER (Menyediakan Dialog Resmi Instalasi)
// ========================================================================
let deferredInstallPrompt = null;

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredInstallPrompt = e;
  console.log('[PWA] Event beforeinstallprompt aktif. Aplikasi siap diinstal.');

  // Tampilkan tombol instalasi di UI login dan header
  const loginPwaContainer = document.getElementById('login-pwa-install-container');
  if (loginPwaContainer) loginPwaContainer.classList.remove('hidden');

  const headerInstallBtn = document.getElementById('btn-pwa-install-header');
  if (headerInstallBtn) headerInstallBtn.classList.remove('hidden');
});

window.triggerPWAInstall = async function () {
  if (deferredInstallPrompt) {
    deferredInstallPrompt.prompt();
    const { outcome } = await deferredInstallPrompt.userChoice;
    console.log(`[PWA] Hasil respons instalasi: ${outcome}`);
    if (outcome === 'accepted') {
      showToast('Memasang aplikasi SE MANAGEMENT JOB...', 'success');
    }
    deferredInstallPrompt = null;
    const loginPwaContainer = document.getElementById('login-pwa-install-container');
    if (loginPwaContainer) loginPwaContainer.classList.add('hidden');
    const headerInstallBtn = document.getElementById('btn-pwa-install-header');
    if (headerInstallBtn) headerInstallBtn.classList.add('hidden');
  } else {
    // Panduan jika browser belum memicu prompt atau sudah terinstal
    showToast('💡 Tips Instal: Klik ikon "Instal Aplikasi" di bilah alamat browser (kanan atas) atau buka menu Chrome/Edge (titik tiga) > Pasang / Instal SE MANAGEMENT JOB.', 'info', 7000);
  }
};

window.addEventListener('appinstalled', () => {
  console.log('[PWA] Aplikasi berhasil diinstal!');
  showToast('🎉 Aplikasi SE MANAGEMENT JOB berhasil terpasang di perangkat Anda!', 'success');
  const loginPwaContainer = document.getElementById('login-pwa-install-container');
  if (loginPwaContainer) loginPwaContainer.classList.add('hidden');
  const headerInstallBtn = document.getElementById('btn-pwa-install-header');
  if (headerInstallBtn) headerInstallBtn.classList.add('hidden');
});

// Progressive Web App: Service Worker Registration (hanya pada origin yang didukung: https, localhost, atau 127.0.0.1)
const isSupportedPwaOrigin = typeof window !== 'undefined' && (
  window.location.protocol === 'https:' ||
  window.location.hostname === 'localhost' ||
  window.location.hostname === '127.0.0.1'
);
if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator && isSupportedPwaOrigin) {
  // Auto-reload saat Service Worker versi baru mengambil alih kontrol halaman
  let refreshing = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!refreshing) {
      refreshing = true;
      console.log('[PWA] Service Worker baru aktif, memuat ulang halaman untuk memperbarui versi...');
      window.location.reload();
    }
  });

  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js', { scope: './', updateViaCache: 'none' })
      .then((reg) => {
        console.log('[PWA] Service Worker terdaftar dengan scope:', reg.scope);
        // Paksa periksa update setiap kali aplikasi dibuka
        if (typeof reg.update === 'function') {
          reg.update().catch(() => { });
        }
        reg.onupdatefound = () => {
          const installingWorker = reg.installing;
          if (installingWorker) {
            installingWorker.onstatechange = () => {
              if (installingWorker.state === 'installed') {
                if (navigator.serviceWorker.controller) {
                  console.log('[PWA] Versi baru aplikasi ditemukan. Mengaktifkan segera...');
                  installingWorker.postMessage({ type: 'SKIP_WAITING' });
                }
              }
            };
          }
        };
      })
      .catch((err) => {
        console.warn('[PWA] Pendaftaran Service Worker gagal:', err);
      });
  });
}


