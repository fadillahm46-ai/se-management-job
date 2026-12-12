function renderLtScheduleTable() {
  const container = document.getElementById('lt-schedule-table-container');
  if (!container) return;

  if (typeof updateLtClusterFilterOptions === 'function') {
    updateLtClusterFilterOptions();
  }

  const isAdmin = (state.currentUser?.role === 'admin');
  const isMp = !isAdmin;
  const isOilman = (state.currentUser?.role === 'mp_lt' || state.currentUser?.role === 'oilman');
  const today = getEffectiveTodayString();
  const activeCat = state.lubetruckState.activeCategory;
  if (typeof syncAcSchUploadButtonVisibility === 'function') syncAcSchUploadButtonVisibility();
  const isTopUp = (activeCat === 'topup');
  const tomorrow = (typeof getTomorrowDateStr === 'function') ? getTomorrowDateStr(today) : today;

  // Khusus SCH Top Up Oil di akses Oilman:
  // - Shift 1 (05:00 - 16:59): tetap tanggal hari ini (today) agar jadwal hari ini tidak tersembunyi
  // - Shift 2 (17:00 - 04:59): maju 1 hari (H+1 / tomorrow) setelah berganti dari shift 1 ke 2
  const targetDefaultDate = (isOilman && isTopUp) ? ((typeof getTopUpOilOilmanTargetDate === 'function') ? getTopUpOilOilmanTargetDate(today) : today) : today;
  const maxDate = (isOilman && isTopUp) ? tomorrow : today;

  const isLtPending = (typeof isFilterGroupPending === 'function') && isFilterGroupPending('lt-schedule');
  const dateInput = document.getElementById('lt-filter-date');
  if (dateInput && !isLtPending) {
    if (!dateInput.value) {
      dateInput.value = targetDefaultDate;
    } else if (isOilman && isTopUp && !state.lubetruckState.hasManualDateFilter && dateInput.value !== targetDefaultDate) {
      dateInput.value = targetDefaultDate;
    } else if (isMp && dateInput.value > maxDate) {
      dateInput.value = maxDate;
    }

    if (isOilman && isTopUp) {
      dateInput.max = maxDate;
    } else if (isMp) {
      dateInput.max = today;
    } else {
      dateInput.removeAttribute('max');
    }
  }
  const selectedDate = (typeof getEffectiveFilterValue === 'function')
    ? getEffectiveFilterValue('lt-schedule', 'lt-filter-date', state.lubetruckState.filterDate || targetDefaultDate)
    : (dateInput?.value || state.lubetruckState.filterDate || targetDefaultDate);
  state.lubetruckState.filterDate = selectedDate;
  const isTanggalSatu = (selectedDate && (selectedDate.endsWith('-01') || (typeof parseDateString === 'function' && parseDateString(selectedDate).getDate() === 1)));

  const currentShiftInfo = getCurrentShiftAndWeekInfo();
  const currentShiftNum = currentShiftInfo.shiftNumber; // 1 (DWS) atau 2 (NWS)

  const shiftFilterEl = document.getElementById('lt-filter-shift');
  // Otomatisasi shift filter:
  // - MP (Oilman): default adalah shift aktif yang berlaku
  // - Admin / Basecontrol: default adalah 'ALL' (All Shift / Tampilkan Semua Shift)
  if (!isLtPending) {
    if (isMp && shiftFilterEl && !state.lubetruckState.hasManualShiftFilter) {
      shiftFilterEl.value = String(currentShiftNum);
      state.lubetruckState.filterShift = String(currentShiftNum);
    } else if (isAdmin && shiftFilterEl && !state.lubetruckState.hasManualShiftFilter) {
      shiftFilterEl.value = 'ALL';
      state.lubetruckState.filterShift = 'ALL';
    }
  }

  // Otomatisasi cluster filter untuk Manpower (Oilman) & seluruh role:
  // Sesuai aturan pengguna: kluster personil berpatokan mutlak pada armada yang dinaiki!
  // Bagi Admin, BSC, CMC, Track, User: default adalah 'ALL' (All Cluster), jangan pernah blank!
  const clusterFilterEl = document.getElementById('lt-filter-cluster');
  if (clusterFilterEl && !isLtPending) {
    if (isOilman && !state.lubetruckState.hasManualClusterFilter) {
      const myUnitInfo = (typeof getCurrentUserAssignedUnitAndCluster === 'function')
        ? getCurrentUserAssignedUnitAndCluster(false)
        : { unit: '-', cluster: 'Selatan' };
      let targetCluster = 'ALL';
      if (myUnitInfo.cluster && myUnitInfo.cluster !== '-') {
        const hasOpt = Array.from(clusterFilterEl.options).some(o => o.value === myUnitInfo.cluster);
        if (hasOpt) targetCluster = myUnitInfo.cluster;
      }
      clusterFilterEl.value = targetCluster;
      state.lubetruckState.filterCluster = targetCluster;
    } else if (!state.lubetruckState.hasManualClusterFilter) {
      clusterFilterEl.value = 'ALL';
      state.lubetruckState.filterCluster = 'ALL';
    } else {
      // Ada filter manual: pastikan value yang tersimpan valid di options
      const hasOpt = Array.from(clusterFilterEl.options).some(o => o.value === clusterFilterEl.value);
      if (!clusterFilterEl.value || !hasOpt) {
        const fallback = state.lubetruckState.filterCluster || 'ALL';
        clusterFilterEl.value = Array.from(clusterFilterEl.options).some(o => o.value === fallback) ? fallback : 'ALL';
        state.lubetruckState.filterCluster = clusterFilterEl.value;
      }
    }
  }
  if (!isLtPending && typeof captureAppliedFilterSnapshot === 'function') {
    captureAppliedFilterSnapshot('lt-schedule');
  }

  const shiftFilter = (typeof getEffectiveFilterValue === 'function')
    ? getEffectiveFilterValue('lt-schedule', 'lt-filter-shift', state.lubetruckState.filterShift || (isMp ? String(currentShiftNum) : 'ALL'))
    : (shiftFilterEl?.value || state.lubetruckState.filterShift || (isMp ? String(currentShiftNum) : 'ALL'));
  const clusterFilter = (typeof getEffectiveFilterValue === 'function')
    ? getEffectiveFilterValue('lt-schedule', 'lt-filter-cluster', state.lubetruckState.filterCluster || 'ALL')
    : (clusterFilterEl?.value || 'ALL');
  // activeCat sudah dideklarasikan di atas
  const isSmallTrack = (activeCat === 'small');
  const isDailyRolling = !isSmallTrack; // Big Digger, Air Cleaner, Top Up Oil (Sistem Hari / Mingguan)

  // Sembunyikan filter shift jika kategori sistem hari (Big Digger, Air Cleaner, Top Up Oil) dan buat grid 2 kolom simetris
  const ltShiftWrapper = document.getElementById('lt-filter-shift-wrapper') || shiftFilterEl;
  const ltFilterGrid = document.getElementById('lt-filter-grid');
  if (ltShiftWrapper) {
    if (isDailyRolling) {
      ltShiftWrapper.classList.add('hidden');
      if (ltFilterGrid) {
        ltFilterGrid.classList.remove('grid-cols-3');
        ltFilterGrid.classList.add('grid-cols-2');
      }
    } else {
      ltShiftWrapper.classList.remove('hidden');
      if (ltFilterGrid) {
        ltFilterGrid.classList.remove('grid-cols-2');
        ltFilterGrid.classList.add('grid-cols-3');
      }
    }
  }

  // Ambil kata kunci pencarian realtime (Aktif untuk Admin, Oilman & seluruh role)
  const searchVal = (document.getElementById('lt-search-input')?.value || '').toLowerCase().trim();

  // LAZY LOADING ON-DEMAND UNTUK TANGGAL JADWAL LUBETRUCK
  const isLtDateLoaded = window.globalDataCache?.loadedDates?.has(selectedDate);
  if (!isLtDateLoaded && state.supabaseClient) {
    state._ltLoadingDates = state._ltLoadingDates || new Set();
    if (!state._ltLoadingDates.has(selectedDate)) {
      state._ltLoadingDates.add(selectedDate);
      showTableLazyLoading(container, `Memuat jadwal Lubetruck (${formatDisplayDate(selectedDate)})...`, 'emerald');
      ensureJobsForDate(selectedDate, true).then(() => {
        state._ltLoadingDates.delete(selectedDate);
        if (state.activeTab === 'lt-schedule') renderLtScheduleTable();
      }).catch(() => {
        state._ltLoadingDates.delete(selectedDate);
      });
      return;
    }
  } else if (typeof window.isSupabaseRealtimeHealthy !== 'function' || !window.isSupabaseRealtimeHealthy()) {
    ensureJobsForDate(selectedDate);
  }

  // Filter jobs:
  // Sesuai aturan baru: Baik Admin maupun MP hanya menampilkan antrean aktif yang belum di-action.
  // Unit yang sudah di-action (ACH, NON-ACH, SERVICE, BD, CANCEL, dsb) otomatis masuk ke menu Riwayat Selesai.
  let jobs = state.lubetruckState.jobs.filter(j => {
    const cleanJobId = String(j.id || j.job_id || j.noId || j.no_id || '');
    const upperJobId = cleanJobId.toUpperCase();
    // Normalisasi kategori LT secara konsisten dengan prefix ID resmi (LT-CAC, LT-TUO, LT-GRS)
    let effectiveCat = String(j.cat || '').toLowerCase().trim();
    if (effectiveCat === 'air_cleaner' || effectiveCat === 'cac' || effectiveCat === 'air cleaner') effectiveCat = 'aircleaner';
    else if (effectiveCat === 'topup_oil' || effectiveCat === 'top_up' || effectiveCat === 'top up oil' || effectiveCat === 'tuo') effectiveCat = 'topup';
    if (upperJobId.startsWith('LT-CAC') || upperJobId.includes('-CAC-')) {
      effectiveCat = 'aircleaner';
    } else if (upperJobId.startsWith('LT-TUO') || upperJobId.includes('-TUO-')) {
      effectiveCat = 'topup';
    } else if (upperJobId.startsWith('LT-GRS') || upperJobId.includes('-GRS-')) {
      effectiveCat = (effectiveCat === 'digger') ? 'digger' : 'small';
    }
    const matchCat = (effectiveCat === activeCat);
    const matchDate = (j.tanggal === selectedDate || (!j.tanggal && selectedDate === '2026-09-27'));
    const s = String(j.status || '').toLowerCase().trim();

    const inHistory = (typeof isJobAlreadyClosedInHistory === 'function')
      ? isJobAlreadyClosedInHistory(j, state.jobHistory)
      : false;
    const isActioned = ['ach', 'achieved', 'done', 'service', 'bd', 'breakdown', 'parkir', 'non_ach', 'non-ach', 'cancel', 'cancelled'].includes(s) || (j.status_final !== undefined && j.status_final !== null && String(j.status_final).trim() !== '') || inHistory;
    const isQueueActive = ((s === 'scheduled') || (s === 'pending') || Boolean(j.isPending)) && !isActioned;
    return matchCat && matchDate && isQueueActive;
  });

  if (clusterFilter !== 'ALL') {
    const myUnitInfo = (typeof getCurrentUserAssignedUnitAndCluster === 'function')
      ? getCurrentUserAssignedUnitAndCluster(false)
      : { unit: '-', cluster: 'Selatan' };
    const myUnit = (myUnitInfo.unit || '').trim().toUpperCase();
    jobs = jobs.filter(j => {
      const matchCluster = isClusterMatchFilter(j.cluster, clusterFilter);
      const matchMyUnit = isMp && myUnit && myUnit !== '-' && (
        (j.ltUnit && j.ltUnit.trim().toUpperCase() === myUnit) ||
        (j.armada && j.armada.trim().toUpperCase() === myUnit)
      );
      return matchCluster || matchMyUnit;
    });
  }

  // Terapkan filter pencarian Realtime (Admin, Washingman & Basecontrol)
  if (searchVal) {
    jobs = jobs.filter(j =>
      (typeof matchesJobNoIdSearch === 'function' && matchesJobNoIdSearch(j, searchVal)) ||
      (j.noLambung && j.noLambung.toLowerCase().includes(searchVal)) ||
      (j.lokasi && j.lokasi.toLowerCase().includes(searchVal)) ||
      (j.typeUnit && j.typeUnit.toLowerCase().includes(searchVal)) ||
      (j.opt && j.opt.toLowerCase().includes(searchVal)) ||
      (j.unitWt && j.unitWt.toLowerCase().includes(searchVal)) ||
      (j.armada && j.armada.toLowerCase().includes(searchVal)) ||
      (j.ltUnit && j.ltUnit.toLowerCase().includes(searchVal)) ||
      (j.mp1 && j.mp1.toLowerCase().includes(searchVal)) ||
      (j.mp2 && j.mp2.toLowerCase().includes(searchVal)) ||
      (j.keterangan && j.keterangan.toLowerCase().includes(searchVal)) ||
      ((searchVal === 'grs' || searchVal === '+ grs' || searchVal === '+grs') && (activeCat === 'aircleaner' || activeCat === 'air_cleaner') && isUnitConcurrentWithGreasing(j.noLambung, j.tanggal || selectedDate))
    );
  }

  container.innerHTML = '';
  const formattedDateText = formatIndonesianDateWithDay(selectedDate);

  // Deteksi Duplikasi Unit (Double Input) di dalam antrean SCH Lubetruck
  const ltUnitFrequencyMap = new Map();
  jobs.forEach(j => {
    const u = String(j.noLambung || '').trim().toUpperCase();
    if (!u) return;
    const s = String((typeof extractShiftFromJob === 'function') ? extractShiftFromJob(j) : (j.shift || 1));
    const key = isSmallTrack ? `${u}_${s}` : `${u}`;
    ltUnitFrequencyMap.set(key, (ltUnitFrequencyMap.get(key) || 0) + 1);
  });

  // Render banner info pendingan tanggal sebelumnya jika ada
  if (typeof renderPendingScheduleBanner === 'function') {
    renderPendingScheduleBanner('LT', activeCat, clusterFilter, selectedDate);
  }


  // Helper visual kolom Cleaning pada Schedule Air Cleaner
  function getAirCleanerCleaningBadgeHtml(noLambung) {
    if (!noLambung) return '<span class="text-slate-300 font-mono text-[9px]">-</span>';
    const info = (typeof getAirCleanerUnitStatusInfo === 'function')
      ? getAirCleanerUnitStatusInfo(noLambung)
      : null;

    const count = info ? (info.cleansCount !== undefined ? info.cleansCount : 0) : 0;
    const status = info ? (info.quotaStatus || 'safe') : 'safe';

    // Warna angka: kalau masih jauh hijau, mendekati kuning, saatnya ganti warna merah
    let colorClass = 'text-emerald-600';
    let titleText = `Sudah ${count}x penyemprotan (Kondisi Baik - Masih Jauh)`;

    if (status === 'danger') {
      colorClass = 'text-rose-600';
      titleText = `Sudah ${count}x penyemprotan (Saatnya Ganti Filter!)`;
    } else if (status === 'warning') {
      colorClass = 'text-amber-500';
      titleText = `Sudah ${count}x penyemprotan (Mendekati Masa Ganti)`;
    }

    return `<span class="font-black font-mono text-[11px] md:text-[12px] ${colorClass} cursor-pointer hover:underline" onclick="event.stopPropagation(); if (typeof openAirCleanerCardDetailModal === 'function') openAirCleanerCardDetailModal('${escapeHtml(noLambung)}');" title="${titleText}">${count}x</span>`;
  }
  window.getAirCleanerCleaningBadgeHtml = getAirCleanerCleaningBadgeHtml;

  // Kategori Non-Small Track (Big Digger, Air Cleaner, Top Up Oil) - SISTEM HARI (TANPA FILTER SHIFT)
  if (!isSmallTrack) {
    // Sistem hari: abaikan filter shift! Seluruh unit aktif pada hari tersebut ditampilkan dalam satu antrean harian.
    const wrapper = document.createElement('div');
    wrapper.className = 'bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden mb-3';

    const catTitles = {
      'digger': 'GREASING BIG DIGGER',
      'aircleaner': 'CLEAN AIR CLEANER',
      'topup': 'TOP UP OIL CHECK'
    };

    // Indikator Siklus Otomatis Khusus Big Digger (Hanya untuk Admin, Sembunyikan untuk MP Oilman/Washingman)
    let cycleBadgeHtml = '';
    if (isAdmin && activeCat === 'digger') {
      const cInfo = (typeof getDiggerCycleFromDate === 'function') ? getDiggerCycleFromDate(selectedDate) : null;
      if (cInfo) {
        if (cInfo.isFriday) {
          cycleBadgeHtml = ' <span class="bg-rose-500/90 text-white px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider ml-1 shadow-2xs">Libur Operasi (Jumat)</span>';
        } else {
          cycleBadgeHtml = ' <span class="bg-amber-400 text-amber-950 px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider ml-1 shadow-2xs">Pola ' + cInfo.name + '</span>';
        }
      }
    }

    const header = document.createElement('div');
    header.className = 'px-3.5 py-2.5 bg-emerald-800 text-white flex items-center justify-between shadow-2xs';
    header.innerHTML = `
      <div class="flex items-center space-x-2">
        <svg class="w-4 h-4 text-emerald-200 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"/></svg>
        <span class="font-black text-xs uppercase tracking-tight">${catTitles[activeCat] || 'LUBETRUCK SCHEDULE'} \u2022 ${formattedDateText.toUpperCase()}${cycleBadgeHtml}</span>
      </div>
      <div class="flex items-center space-x-2">
        <span class="text-[11px] font-bold text-emerald-100">Total: ${jobs.length} Unit</span>
        
        ${isAdmin ? `
          <button type="button" onclick="openAddJobModal(1, '', 'LT')" class="px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-white font-extrabold text-[11px] transition shadow-2xs flex items-center space-x-1 cursor-pointer">
            <span>+ Tambah Unit</span>
          </button>
        ` : ''}
      </div>
    `;
    wrapper.appendChild(header);

    const defaultClusters = (activeCat === 'topup')
      ? ['Selatan', 'Tengah', 'Utara', 'ROM']
      : ['Selatan', 'Tengah', 'Utara'];
    const targetParent = (clusterFilter === 'ALL') ? null : getParentCluster(clusterFilter);
    const baseClusters = (clusterFilter === 'ALL') ? defaultClusters : [targetParent];
    const clusters = resolveVisibleClustersForJobs(baseClusters, jobs);
    clusters.forEach(clusterName => {
      let clusterJobs = jobs.filter(j => getParentCluster(j.cluster).toLowerCase() === clusterName.toLowerCase());
      sortSchedJobsList(clusterJobs, state.ltSchedSort);
      const showCleaningCol = (isAdmin && activeCat === 'aircleaner');
      const emptyColspan = (state.isLtSchedSelectMode ? 1 : 0) + (showCleaningCol ? 7 : 6);
      const clusterSection = document.createElement('div');
      clusterSection.className = 'border-b border-slate-100 last:border-b-0';

      const clusterBar = document.createElement('div');
      clusterBar.className = 'px-3 py-1.5 bg-emerald-50/70 border-b border-emerald-100/60 flex items-center justify-between text-xs';
      const clusterDisplayName = clusterName.toUpperCase() === 'ROM' ? 'ROM AREA' : `KGU ${clusterName.toUpperCase()}`;
      clusterBar.innerHTML = `
        <div class="flex items-center space-x-2">
          <span class="font-extrabold text-emerald-950 text-[11px]">${clusterDisplayName}</span>
        </div>
        <div class="flex items-center space-x-2">
          <span class="text-[10px] text-emerald-800 font-bold">${clusterJobs.length} Alat Berat</span>
          ${isAdmin ? `
            <button type="button" onclick="openClusterArmadaModal('${clusterName}', 'LT')" class="px-2 py-0.5 rounded-lg bg-emerald-100 hover:bg-emerald-200 text-emerald-900 border border-emerald-300 text-[10px] font-extrabold transition shadow-2xs flex items-center space-x-1 cursor-pointer">
              <span>Armada</span>
            </button>
          ` : ''}
        </div>
      `;
      clusterSection.appendChild(clusterBar);

      const table = document.createElement('table');
      table.className = 'w-full table-fixed text-left text-xs';
      table.innerHTML = `
        <thead class="bg-slate-50/90 text-slate-500 uppercase text-[10.5px] md:text-[11px] tracking-wider border-b border-slate-100 font-extrabold select-none">
          <tr>
            ${state.isLtSchedSelectMode ? `<th class="py-1.5 px-1.5 ${isMp ? 'w-[8%] md:w-[4%]' : 'w-[5%] md:w-[4%]'} text-center"><input type="checkbox" onchange="toggleSelectAllClusterSchedJobs(this.checked, '${clusterName}', 'LT')" title="Pilih Semua di Cluster Ini" class="rounded border-slate-300 text-brand-600 cursor-pointer"></th>` : ''}
            <th onclick="sortLtSchedBy('waktu')" class="${isMp ? 'hidden md:table-cell' : ''} py-1.5 px-2 ${state.isLtSchedSelectMode ? 'w-[14%] md:w-[14%]' : (!isAdmin ? 'w-[14%] md:w-[12%]' : (showCleaningCol ? 'w-[14%] md:w-[13%]' : 'w-[15%] md:w-[15%]'))} cursor-pointer group hover:bg-slate-100 transition select-none" title="Urutkan berdasarkan Waktu">
              <div class="flex items-center space-x-0.5">
                <span>WAKTU</span>
                ${renderSchedSortIcon('waktu', 'LT')}
              </div>
            </th>
            <th onclick="sortLtSchedBy('unit')" class="py-1.5 px-2 ${state.isLtSchedSelectMode ? (isMp ? 'w-[22%] md:w-[22%]' : 'w-[22%] md:w-[22%]') : (!isAdmin ? 'w-[26%] md:w-[20%]' : (showCleaningCol ? 'w-[22%] md:w-[20%]' : 'w-[24%] md:w-[23%]'))} cursor-pointer group hover:bg-slate-100 transition select-none" title="Urutkan berdasarkan No & Type Unit">
              <div class="flex items-center space-x-0.5">
                <span>${isAdmin ? 'NO & TYPE UNIT' : 'NO UNIT'}</span>
                ${renderSchedSortIcon('unit', 'LT')}
              </div>
            </th>
            <th onclick="sortLtSchedBy('lokasi')" class="py-1.5 px-2 ${state.isLtSchedSelectMode ? (isMp ? 'w-[28%] md:w-[24%]' : 'w-[24%] md:w-[24%]') : (!isAdmin ? 'w-[32%] md:w-[23%]' : (showCleaningCol ? 'w-[20%] md:w-[20%]' : 'w-[27%] md:w-[25%]'))} cursor-pointer group hover:bg-slate-100 transition select-none" title="Urutkan berdasarkan Lokasi Pit">
              <div class="flex items-center space-x-0.5">
                <span>LOKASI</span>
                ${renderSchedSortIcon('lokasi', 'LT')}
              </div>
            </th>
            ${showCleaningCol ? `
              <th onclick="sortLtSchedBy('cleaning')" class="py-1.5 px-1 md:px-1.5 w-[14%] md:w-[12%] text-center cursor-pointer group hover:bg-slate-100 transition select-none" title="Urutkan berdasarkan Jumlah Cleaning">
                <div class="flex items-center justify-center space-x-0.5">
                  <span>CLEANING</span>
                  ${renderSchedSortIcon('cleaning', 'LT')}
                </div>
              </th>
            ` : ''}
            <th onclick="sortLtSchedBy('armada')" class="py-1.5 px-2 ${state.isLtSchedSelectMode ? (isMp ? 'w-[18%] md:w-[16%]' : 'w-[16%] md:w-[16%]') : (!isAdmin ? 'w-[18%] md:w-[15%]' : (showCleaningCol ? 'w-[15%] md:w-[15%]' : 'w-[17%] md:w-[17%]'))} text-center cursor-pointer group hover:bg-slate-100 transition select-none" title="Urutkan berdasarkan Armada LT">
              <div class="flex items-center justify-center space-x-0.5">
                <span>ARMADA</span>
                ${renderSchedSortIcon('armada', 'LT')}
              </div>
            </th>
            <th onclick="sortLtSchedBy('personil')" class="hidden md:table-cell py-1.5 px-2 ${state.isLtSchedSelectMode ? 'md:w-[20%]' : (!isAdmin ? 'md:w-[18%]' : (showCleaningCol ? 'md:w-[18%]' : 'md:w-[20%]'))} cursor-pointer group hover:bg-slate-100 transition select-none" title="Urutkan berdasarkan Personil Petugas">
              <div class="flex items-center space-x-0.5">
                <span>PERSONIL</span>
                ${renderSchedSortIcon('personil', 'LT')}
              </div>
            </th>
            <th onclick="sortLtSchedBy('status')" class="py-1.5 px-2 ${state.isLtSchedSelectMode ? 'w-[24%] md:w-[10%]' : (!isAdmin ? 'w-[24%] md:w-[12%]' : (showCleaningCol ? 'w-[15%] md:w-[10%]' : 'w-[17%] md:w-[12%]'))} text-center cursor-pointer group hover:bg-slate-100 transition select-none" title="Urutkan berdasarkan Aksi">
              <div class="flex items-center justify-center space-x-0.5">
                <span>AKSI</span>
                ${renderSchedSortIcon('status', 'LT')}
              </div>
            </th>
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-100 text-slate-700 font-medium"></tbody>
      `;

      const tbody = table.querySelector('tbody');
      if (clusterJobs.length === 0) {
        tbody.innerHTML = `<tr><td colspan="${emptyColspan}" class="py-5 text-center text-slate-400 italic text-[11px]">
          <div>${(activeCat === "digger" && (typeof parseDateString === "function" ? parseDateString(selectedDate).getDay() : new Date(selectedDate).getDay()) === 5) ? "Hari Jumat adalah Hari Libur Operasi Big Digger. Seluruh unit Big Digger libur operasional hari ini." : (isAdmin ? `Belum ada unit yang dijadwalkan untuk tanggal ${selectedDate}.` : `Tidak ada jadwal unit untuk tanggal ${selectedDate}`)}</div>
${isAdmin ? `<span class="mt-1 block">Klik <b>+ Tambah Unit</b> untuk menambahkan jadwal.</span>` : ''}
        </td></tr>`;
      } else {
        clusterJobs.forEach(job => {
          const unitType = getUnitTypeFromMaster(job.noLambung, job.typeUnit || 'Unit');
          const jobLambung = String(job.noLambung || '').trim().toUpperCase();
          const isDoubleInput = (ltUnitFrequencyMap.get(jobLambung) || 0) > 1;

          // Deteksi apakah unit Big Digger ini juga memiliki pekerjaan Clean Air Cleaner pada tanggal yang sama
          const hasAcJob = (() => {
            if (activeCat !== 'digger' && activeCat !== 'small') return false;
            const targetLambung = String(job.noLambung || '').trim().toUpperCase();
            if (!targetLambung) return false;
            const targetDate = job.tanggal || selectedDate;

            // 1. Cek di schedule Lubetruck kategori aircleaner
            const matchLtAc = (state.lubetruckState?.jobs || []).some(j => {
              if (!j) return false;
              const isAc = (j.cat === 'aircleaner' || j.cat === 'air_cleaner');
              const jDate = j.tanggal || selectedDate;
              const jLambung = String(j.noLambung || '').trim().toUpperCase();
              return isAc && jDate === targetDate && jLambung === targetLambung;
            });
            if (matchLtAc) return true;

            // 2. Cek di antrean Unscheduled / Order Request Air Cleaner
            const matchUnschAc = (state.unscheduledLtJobs || []).some(j => {
              if (!j) return false;
              const jLambung = String(j.noLambung || '').trim().toUpperCase();
              const jDate = j.tanggal || selectedDate;
              const reqStr = String(j.requestedJob || '').toLowerCase();
              const descStr = String(j.deskripsi || j.keterangan || '').toLowerCase();
              const isAc = (j.cat === 'aircleaner' || reqStr.includes('air cleaner') || descStr.includes('air cleaner'));
              return isAc && jDate === targetDate && jLambung === targetLambung;
            });
            if (matchUnschAc) return true;

            // 3. Cek di monitoring Air Cleaner jika tercatat untuk tanggal ini
            if (Array.isArray(state.airCleanerMonitor)) {
              const acItem = state.airCleanerMonitor.find(m => String(m.noLambung || '').trim().toUpperCase() === targetLambung);
              if (acItem) {
                const formattedDateSlash = (typeof formatDateToCustomSlash === 'function') ? formatDateToCustomSlash(targetDate) : '';
                if (Array.isArray(acItem.cleans) && formattedDateSlash && acItem.cleans.includes(formattedDateSlash)) {
                  return true;
                }
              }
            }
            return false;
          })();

          // Deteksi apakah unit Clean Air Cleaner ini berbarengan dengan jadwal Greasing (Big Digger / Small Track) pada tanggal yang sama
          const hasGrsJob = (() => {
            if (activeCat !== 'aircleaner' && activeCat !== 'air_cleaner') return false;
            const targetLambung = String(job.noLambung || '').trim().toUpperCase();
            if (!targetLambung) return false;
            const targetDate = job.tanggal || selectedDate;
            return (typeof isUnitConcurrentWithGreasing === 'function') ? isUnitConcurrentWithGreasing(targetLambung, targetDate) : false;
          })();

          const tr = document.createElement('tr');
          tr.className = `hover:bg-slate-50/80 transition align-top ${job.status === 'ach' ? 'bg-emerald-50/20' : (job.status === 'non_ach' ? 'bg-rose-50/20' : '')}`;
          tr.innerHTML = `
            ${state.isLtSchedSelectMode ? `
              <td class="py-1 px-1.5 md:py-1.5 md:px-2 text-center">
                <input type="checkbox" ${state.selectedSchedJobIds.has(job.id) ? 'checked' : ''} onchange="toggleSelectSchedJobRow('${job.id}', this.checked, 'LT')" class="rounded border-slate-300 text-brand-600 cursor-pointer">
              </td>
            ` : ''}
            <td class="${isMp ? 'hidden md:table-cell' : ''} py-1 px-1 md:py-1.5 md:px-1.5 font-mono text-[9px] md:text-[9.5px] font-semibold text-slate-700 break-words">${job.waktu || '08:00 s/d 08:30'}</td>
            <td class="py-1 px-1 md:py-1.5 md:px-1.5 break-words">
              <div class="flex items-center flex-wrap gap-1">
                <button type="button" onclick="openJobDetailModal('${job.id}')" class="font-black text-slate-950 font-mono hover:text-emerald-700 text-left cursor-pointer text-[11.5px] sm:text-[12px] leading-snug tracking-normal">
                  ${job.noLambung}
                </button>
                ${isDoubleInput ? `<span class="inline-flex items-center px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300 text-[8px] font-black font-sans ml-0.5 tracking-tight shadow-2xs cursor-default" title="Peringatan: Unit ini terdaftar lebih dari satu kali pada jadwal ini">(Double Input)</span>` : ''}
                ${hasAcJob ? `<span class="inline-flex items-center px-1 py-0.2 rounded bg-blue-50 text-blue-600 border border-blue-200 text-[8px] font-bold font-sans ml-1 tracking-tight shadow-2xs cursor-default" title="Unit ini juga memiliki jadwal Clean Air Cleaner hari ini">+ AC</span>` : ''}
                ${hasGrsJob ? `<span class="inline-flex items-center px-1.5 py-0.2 rounded bg-amber-50 text-amber-800 border border-amber-300 text-[8px] font-black font-sans ml-0.5 tracking-tight shadow-2xs cursor-default" title="Unit ini berbarengan dengan jadwal Greasing (Big Digger / Small Track) hari ini">+ GRS</span>` : ''}
              </div>
              ${isAdmin ? `<span class="text-[7.5px] sm:text-[8px] font-bold text-slate-400 block uppercase tracking-wider leading-tight mt-0.5">${unitType}</span>` : ''}
            </td>
            <td class="py-1 px-1 md:py-1.5 md:px-1.5 break-words">
              <span class="text-[9px] md:text-[9.5px] text-slate-950 font-bold uppercase leading-tight block">${job.lokasi || '-'}</span>
            </td>
            ${showCleaningCol ? `
              <td class="py-1 px-1 md:py-1.5 md:px-1.5 text-center align-middle whitespace-nowrap">
                ${getAirCleanerCleaningBadgeHtml(job.noLambung)}
              </td>
            ` : ''}
            <td class="py-1 px-1 md:px-1.5 text-center font-mono font-bold text-emerald-800 text-[9px] align-middle">
              ${renderArmadaOnlyCell(job, false)}
            </td>
            <td class="hidden md:table-cell py-1 px-1.5 break-words text-[8.5px]">
              ${renderPersonnelCell(job)}
            </td>
            <td class="py-1 px-1 md:px-1.5 text-center align-middle">
              ${renderJobActionCell(job)}
            </td>
          `;
          tbody.appendChild(tr);
        });
      }
      clusterSection.appendChild(table);
      wrapper.appendChild(clusterSection);
    });

    container.appendChild(wrapper);
    return;
  }

  // Render shift yang dipilih oleh filter (default: shift aktif saat ini untuk MP)
  let shiftsToRender = [];
  if (shiftFilter !== 'ALL') {
    jobs = jobs.filter(j => Number((typeof extractShiftFromJob === 'function') ? extractShiftFromJob(j) : (j.shift || 1)) === Number(shiftFilter));
    shiftsToRender = [Number(shiftFilter)];
  } else {
    shiftsToRender = [1, 2];
  }

  shiftsToRender.forEach(shiftNum => {
    const isThisShiftActive = (Number(shiftNum) === Number(currentShiftNum));
    const shiftJobs = jobs.filter(j => Number((typeof extractShiftFromJob === 'function') ? extractShiftFromJob(j) : (j.shift || 1)) === Number(shiftNum));
    const formattedShiftDate = formatDisplayDate(selectedDate);
    const shiftTitle = shiftNum === 1 ? `SHIFT 1 (${formattedShiftDate})` : `SHIFT 2 (${formattedShiftDate})`;

    const shiftWrapper = document.createElement('div');
    shiftWrapper.className = 'bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden mb-3';

    const shiftHeader = document.createElement('div');
    shiftHeader.className = 'px-3 py-2 bg-emerald-700 text-white flex items-center justify-between';
    shiftHeader.innerHTML = `
      <div class="flex items-center space-x-2">
        <span class="w-2 h-2 rounded-full ${shiftNum === 1 ? 'bg-amber-400' : 'bg-cyan-200'}"></span>
        <span class="font-black text-xs uppercase tracking-tight">${shiftTitle}</span>
        ${isMp && isThisShiftActive ? `<span class="ml-1.5 px-2 py-0.5 rounded-full text-[9px] font-extrabold bg-white/20 text-white animate-pulse">\u25CF SHIFT AKTIF</span>` : ''}
      </div>
      <div class="flex items-center space-x-2">
        <span class="text-[11px] font-bold text-emerald-100">Total: ${shiftJobs.length} Job</span>
        
        ${isAdmin ? `
          <button type="button" onclick="openAddJobModal(${shiftNum}, '', 'LT')" class="px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-white font-extrabold text-[11px] transition shadow-2xs flex items-center space-x-1 cursor-pointer">
            <span>+ Tambah Unit</span>
          </button>
        ` : ''}
      </div>
    `;
    shiftWrapper.appendChild(shiftHeader);

    const defaultClusters = ['Selatan', 'Tengah', 'Utara'];
    const targetParent = (clusterFilter === 'ALL') ? null : getParentCluster(clusterFilter);
    const baseClusters = (clusterFilter === 'ALL') ? defaultClusters : [targetParent];
    const clusters = resolveVisibleClustersForJobs(baseClusters, shiftJobs);
    clusters.forEach(clusterName => {
      let clusterJobs = shiftJobs.filter(j => getParentCluster(j.cluster).toLowerCase() === clusterName.toLowerCase());
      sortSchedJobsList(clusterJobs, state.ltSchedSort);
      const clusterSection = document.createElement('div');
      clusterSection.className = 'border-b border-slate-100 last:border-b-0';

      const clusterBar = document.createElement('div');
      clusterBar.className = 'px-3 py-1.5 bg-emerald-50/70 border-b border-emerald-100/60 flex items-center justify-between text-xs';
      const clusterDisplayName = clusterName.toUpperCase() === 'ROM' ? 'ROM AREA' : `KGU ${clusterName.toUpperCase()}`;
      clusterBar.innerHTML = `
        <div class="flex items-center space-x-2">
          <span class="font-extrabold text-emerald-950 text-[11px]">${clusterDisplayName}</span>
        </div>
        <div class="flex items-center space-x-2">
          <span class="text-[10px] text-emerald-800 font-bold">${clusterJobs.length} Alat Berat</span>
          ${isAdmin ? `
            <button type="button" onclick="openClusterArmadaModal('${clusterName}', 'LT')" class="px-2 py-0.5 rounded-lg bg-emerald-100 hover:bg-emerald-200 text-emerald-900 border border-emerald-300 text-[10px] font-extrabold transition shadow-2xs flex items-center space-x-1 cursor-pointer">
              <span>Armada</span>
            </button>
          ` : ''}
        </div>
      `;
      clusterSection.appendChild(clusterBar);

      const table = document.createElement('table');
      table.className = 'w-full table-fixed text-left text-xs';
      table.innerHTML = `
        <thead class="bg-slate-50/90 text-slate-500 uppercase text-[10.5px] md:text-[11px] tracking-wider border-b border-slate-100 font-extrabold select-none">
          <tr>
            ${state.isLtSchedSelectMode ? `<th class="py-1.5 px-2 ${isMp ? 'w-[8%] md:w-[4%]' : 'w-[4%] md:w-[4%]'} text-center"><input type="checkbox" onchange="toggleSelectAllClusterSchedJobs(this.checked, '${clusterName}', 'LT', ${shiftNum})" title="Pilih Semua di Cluster & Shift Ini" class="rounded border-slate-300 text-brand-600 cursor-pointer"></th>` : ''}
            <th onclick="sortLtSchedBy('waktu')" class="${isMp ? 'hidden md:table-cell' : ''} py-1.5 px-2 ${state.isLtSchedSelectMode ? 'w-[14%] md:w-[14%]' : (!isAdmin ? 'w-[14%] md:w-[12%]' : 'w-[15%] md:w-[15%]')} cursor-pointer group hover:bg-slate-100 transition select-none" title="Urutkan berdasarkan Waktu">
              <div class="flex items-center space-x-0.5">
                <span>WAKTU</span>
                ${renderSchedSortIcon('waktu', 'LT')}
              </div>
            </th>
            <th onclick="sortLtSchedBy('unit')" class="py-1.5 px-2 ${state.isLtSchedSelectMode ? (isMp ? 'w-[22%] md:w-[22%]' : 'w-[22%] md:w-[22%]') : (!isAdmin ? 'w-[26%] md:w-[20%]' : 'w-[24%] md:w-[23%]')} cursor-pointer group hover:bg-slate-100 transition select-none" title="Urutkan berdasarkan No & Type Unit">
              <div class="flex items-center space-x-0.5">
                <span>${isAdmin ? 'NO & TYPE UNIT' : 'NO UNIT'}</span>
                ${renderSchedSortIcon('unit', 'LT')}
              </div>
            </th>
            <th onclick="sortLtSchedBy('lokasi')" class="py-1.5 px-2 ${state.isLtSchedSelectMode ? (isMp ? 'w-[28%] md:w-[24%]' : 'w-[24%] md:w-[24%]') : (!isAdmin ? 'w-[32%] md:w-[23%]' : 'w-[27%] md:w-[25%]')} cursor-pointer group hover:bg-slate-100 transition select-none" title="Urutkan berdasarkan Lokasi Pit">
              <div class="flex items-center space-x-0.5">
                <span>LOKASI</span>
                ${renderSchedSortIcon('lokasi', 'LT')}
              </div>
            </th>
            <th onclick="sortLtSchedBy('armada')" class="py-1.5 px-2 ${state.isLtSchedSelectMode ? (isMp ? 'w-[18%] md:w-[16%]' : 'w-[16%] md:w-[16%]') : (!isAdmin ? 'w-[18%] md:w-[15%]' : 'w-[17%] md:w-[17%]')} text-center cursor-pointer group hover:bg-slate-100 transition select-none" title="Urutkan berdasarkan Armada LT">
              <div class="flex items-center justify-center space-x-0.5">
                <span>ARMADA</span>
                ${renderSchedSortIcon('armada', 'LT')}
              </div>
            </th>
            <th onclick="sortLtSchedBy('personil')" class="hidden md:table-cell py-1.5 px-2 ${state.isLtSchedSelectMode ? 'md:w-[20%]' : (!isAdmin ? 'md:w-[18%]' : 'md:w-[20%]')} cursor-pointer group hover:bg-slate-100 transition select-none" title="Urutkan berdasarkan Personil Petugas">
              <div class="flex items-center space-x-0.5">
                <span>PERSONIL</span>
                ${renderSchedSortIcon('personil', 'LT')}
              </div>
            </th>
            <th onclick="sortLtSchedBy('status')" class="py-1.5 px-2 ${state.isLtSchedSelectMode ? 'w-[24%] md:w-[10%]' : (!isAdmin ? 'w-[24%] md:w-[12%]' : 'w-[17%] md:w-[12%]')} text-center cursor-pointer group hover:bg-slate-100 transition select-none" title="Urutkan berdasarkan Aksi">
              <div class="flex items-center justify-center space-x-0.5">
                <span>AKSI</span>
                ${renderSchedSortIcon('status', 'LT')}
              </div>
            </th>
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-100 text-slate-700 font-medium"></tbody>
      `;

      const tbody = table.querySelector('tbody');
      if (clusterJobs.length === 0) {
        tbody.innerHTML = `<tr><td colspan="${state.isLtSchedSelectMode ? 7 : 6}" class="py-5 text-center text-slate-400 italic text-[11px]">
          <div>${isAdmin ? `Belum ada unit yang dijadwalkan untuk tanggal ${selectedDate}.` : `Tidak ada jadwal unit untuk tanggal ${selectedDate}`}</div>
${isAdmin ? `<span class="mt-1 block">Klik <b>+ Tambah Unit</b> untuk menambahkan jadwal.</span>` : ''}
        </td></tr>`;
      } else {
        clusterJobs.forEach(job => {
          const unitType = getUnitTypeFromMaster(job.noLambung, job.typeUnit || 'Unit');
          const jobLambung = String(job.noLambung || '').trim().toUpperCase();
          const jobShift = String((typeof extractShiftFromJob === 'function') ? extractShiftFromJob(job) : (job.shift || 1));
          const doubleKey = `${jobLambung}_${jobShift}`;
          const isDoubleInput = (ltUnitFrequencyMap.get(doubleKey) || 0) > 1;

          // Deteksi apakah unit Big Digger ini juga memiliki pekerjaan Clean Air Cleaner pada tanggal yang sama
          const hasAcJob = (() => {
            if (activeCat !== 'digger' && activeCat !== 'small') return false;
            const targetLambung = String(job.noLambung || '').trim().toUpperCase();
            if (!targetLambung) return false;
            const targetDate = job.tanggal || selectedDate;

            // 1. Cek di schedule Lubetruck kategori aircleaner
            const matchLtAc = (state.lubetruckState?.jobs || []).some(j => {
              if (!j) return false;
              const isAc = (j.cat === 'aircleaner' || j.cat === 'air_cleaner');
              const jDate = j.tanggal || selectedDate;
              const jLambung = String(j.noLambung || '').trim().toUpperCase();
              return isAc && jDate === targetDate && jLambung === targetLambung;
            });
            if (matchLtAc) return true;

            // 2. Cek di antrean Unscheduled / Order Request Air Cleaner
            const matchUnschAc = (state.unscheduledLtJobs || []).some(j => {
              if (!j) return false;
              const jLambung = String(j.noLambung || '').trim().toUpperCase();
              const jDate = j.tanggal || selectedDate;
              const reqStr = String(j.requestedJob || '').toLowerCase();
              const descStr = String(j.deskripsi || j.keterangan || '').toLowerCase();
              const isAc = (j.cat === 'aircleaner' || reqStr.includes('air cleaner') || descStr.includes('air cleaner'));
              return isAc && jDate === targetDate && jLambung === targetLambung;
            });
            if (matchUnschAc) return true;

            // 3. Cek di monitoring Air Cleaner jika tercatat untuk tanggal ini
            if (Array.isArray(state.airCleanerMonitor)) {
              const acItem = state.airCleanerMonitor.find(m => String(m.noLambung || '').trim().toUpperCase() === targetLambung);
              if (acItem) {
                const formattedDateSlash = (typeof formatDateToCustomSlash === 'function') ? formatDateToCustomSlash(targetDate) : '';
                if (Array.isArray(acItem.cleans) && formattedDateSlash && acItem.cleans.includes(formattedDateSlash)) {
                  return true;
                }
              }
            }
            return false;
          })();
          const tr = document.createElement('tr');
          const isPendingJob = (job.status === 'pending' || job.isPending);
          let rowHighlight = '';
          if (job.status === 'ach') rowHighlight = 'bg-emerald-50/20';
          else if (job.status === 'non_ach') rowHighlight = 'bg-rose-50/20';
          else if (isPendingJob) rowHighlight = 'bg-amber-50/70 border-l-4 border-l-amber-500';

          tr.className = `hover:bg-slate-50/80 transition align-top ${rowHighlight}`;
          tr.innerHTML = `
            ${state.isLtSchedSelectMode ? `
              <td class="py-1 px-1.5 md:py-1.5 md:px-2 text-center">
                <input type="checkbox" ${state.selectedSchedJobIds.has(job.id) ? 'checked' : ''} onchange="toggleSelectSchedJobRow('${job.id}', this.checked, 'LT')" class="rounded border-slate-300 text-brand-600 cursor-pointer">
              </td>
            ` : ''}
            <td class="${isMp ? 'hidden md:table-cell' : ''} py-1 px-1 md:py-1.5 md:px-1.5 font-mono text-[9px] md:text-[9.5px] font-semibold text-slate-700 break-words">
              <div>${job.waktu || '07:00 s/d 07:15'}</div>
              ${isPendingJob ? `<span class="inline-block mt-0.5 px-1 py-0.2 rounded text-[8px] font-extrabold bg-amber-200/80 text-amber-950 uppercase tracking-tighter">PENDING S1</span>` : ''}
            </td>
            <td class="py-1 px-1 md:py-1.5 md:px-1.5 break-words">
              <div class="flex items-center flex-wrap gap-1">
                <button type="button" onclick="openJobDetailModal('${job.id}')" class="font-black text-slate-950 font-mono hover:text-emerald-700 text-left cursor-pointer text-[11.5px] sm:text-[12px] leading-snug tracking-normal">
                  ${job.noLambung}
                </button>
                ${isDoubleInput ? `<span class="inline-flex items-center px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300 text-[8px] font-black font-sans ml-0.5 tracking-tight shadow-2xs cursor-default" title="Peringatan: Unit ini terdaftar lebih dari satu kali pada jadwal shift ini">(Double Input)</span>` : ''}
                ${hasAcJob ? `<span class="inline-flex items-center px-1 py-0.2 rounded bg-blue-50 text-blue-600 border border-blue-200 text-[8px] font-bold font-sans ml-1 tracking-tight shadow-2xs cursor-default" title="Unit ini juga memiliki jadwal Clean Air Cleaner hari ini">+ AC</span>` : ''}
                ${isPendingJob ? `<span class="md:hidden inline-flex items-center px-1 py-0.2 rounded bg-amber-200/80 text-amber-950 text-[7.5px] font-extrabold tracking-tight shadow-2xs">PENDING S1</span>` : ''}
              </div>
              ${isAdmin ? `<span class="text-[7.5px] sm:text-[8px] font-bold text-slate-400 block uppercase tracking-wider leading-tight mt-0.5">${unitType}</span>` : ''}
            </td>
            <td class="py-1 px-1 md:py-1.5 md:px-1.5 break-words">
              <span class="text-[9px] md:text-[9.5px] text-slate-950 font-bold uppercase leading-tight block">${job.lokasi || '-'}</span>
            </td>
            <td class="py-1 px-1 md:px-1.5 text-center align-middle">
              ${renderArmadaCell(job, false)}
            </td>
            <td class="hidden md:table-cell py-1 px-1.5 break-words text-[8.5px]">
              ${renderPersonnelCell(job)}
            </td>
            <td class="py-1 px-1 md:px-1.5 text-center align-middle">
              ${renderJobActionCell(job)}
            </td>
          `;
          tbody.appendChild(tr);
        });
      }

      clusterSection.appendChild(table);
      shiftWrapper.appendChild(clusterSection);
    });

    container.appendChild(shiftWrapper);
  });
}

function switchWtCategory(cat) {
  if (typeof triggerHaptic === 'function') triggerHaptic(8);
  if (_pendingNavRenderRaf) {
    cancelAnimationFrame(_pendingNavRenderRaf);
    _pendingNavRenderRaf = null;
  }
  if (!state.watertruckState) state.watertruckState = {};
  state.watertruckState.hasManualCategory = true;
  state.watertruckState.activeCategory = cat;
  ['coal', 'rom', 'non_coal'].forEach(c => {
    const btn = document.getElementById(`btn-wt-cat-${c}`);
    if (btn) {
      if (c === cat) {
        btn.className = 'px-3.5 py-1.5 rounded-xl text-xs font-bold transition bg-brand-200 text-brand-800 shadow-2xs cursor-pointer';
        try { btn.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' }); } catch (e) { }
      } else {
        btn.className = 'px-3.5 py-1.5 rounded-xl text-xs font-bold transition bg-slate-100 text-slate-600 hover:bg-slate-200 cursor-pointer';
      }
    }
  });
  const wtCont = document.getElementById('wt-schedule-table-container');
  const wtClusterEl = document.getElementById('wt-filter-cluster');
  if (wtClusterEl && (!wtClusterEl.value || !Array.from(wtClusterEl.options).some(o => o.value === wtClusterEl.value))) {
    wtClusterEl.value = state.watertruckState?.filterCluster || 'ALL';
    if (!Array.from(wtClusterEl.options).some(o => o.value === wtClusterEl.value)) {
      wtClusterEl.value = 'ALL';
    }
  }
  if (wtCont && typeof showTableLazyLoading === 'function') {
    showTableLazyLoading(wtCont, `Memuat antrean jadwal (${cat})...`, 'cyan', 8);
  }
  setTimeout(renderWtScheduleTable, 50);
}

function renderWtScheduleTable() {
  const container = document.getElementById('wt-schedule-table-container');
  if (!container) return;

  const isAdmin = (state.currentUser?.role === 'admin');
  const isMp = !isAdmin;
  const isWtPending = (typeof isFilterGroupPending === 'function') && isFilterGroupPending('wt-schedule');
  const maxDate = getEffectiveTodayString();
  const dateInput = document.getElementById('wt-filter-date');
  if (!isWtPending) {
    if (dateInput && !dateInput.value) {
      dateInput.value = maxDate;
    }
    if (isMp && dateInput && dateInput.value > maxDate) {
      dateInput.value = maxDate;
    }
  }
  const selectedDate = (typeof getEffectiveFilterValue === 'function')
    ? getEffectiveFilterValue('wt-schedule', 'wt-filter-date', state.watertruckState.filterDate || maxDate)
    : (dateInput?.value || state.watertruckState.filterDate || maxDate);
  state.watertruckState.filterDate = selectedDate;
  const isTanggalSatu = (selectedDate && (selectedDate.endsWith('-01') || (typeof parseDateString === 'function' && parseDateString(selectedDate).getDate() === 1)));

  const currentShiftInfo = getCurrentShiftAndWeekInfo();
  const currentShiftNum = currentShiftInfo.shiftNumber; // 1 (DWS) atau 2 (NWS)

  const shiftFilterEl = document.getElementById('wt-filter-shift');
  // Otomatisasi shift filter:
  // - MP (Washingman): default adalah shift aktif yang berlaku
  // - Admin / Basecontrol: default adalah 'ALL' (All Shift / Tampilkan Semua Shift)
  if (!isWtPending) {
    if (isMp && shiftFilterEl && !state.watertruckState.hasManualShiftFilter) {
      shiftFilterEl.value = String(currentShiftNum);
      state.watertruckState.filterShift = String(currentShiftNum);
    } else if (isAdmin && shiftFilterEl && !state.watertruckState.hasManualShiftFilter) {
      shiftFilterEl.value = 'ALL';
      state.watertruckState.filterShift = 'ALL';
    }
  }

  // Otomatisasi cluster filter untuk Manpower (Washingman) & seluruh role:
  // Sesuai aturan pengguna: kluster personil berpatokan mutlak pada armada yang dinaiki!
  // Bagi Admin, BSC, CMC, Track, User: default adalah 'ALL' (All Cluster), jangan pernah blank!
  const isActualWashingman = (state.currentUser?.role === 'mp_wt' || state.currentUser?.role === 'washingman');
  const clusterFilterEl = document.getElementById('wt-filter-cluster');
  if (clusterFilterEl && !isWtPending) {
    if (isActualWashingman && !state.watertruckState.hasManualClusterFilter) {
      const myUnitInfo = (typeof getCurrentUserAssignedUnitAndCluster === 'function')
        ? getCurrentUserAssignedUnitAndCluster(true)
        : { unit: '-', cluster: 'Tengah' };
      const myUnitUpper = (myUnitInfo.unit || '').trim().toUpperCase();

      let targetCluster = 'ALL';
      if (myUnitUpper === 'WT2620') {
        targetCluster = 'ROM';
        if (!state.watertruckState.hasManualCategory) {
          state.watertruckState.activeCategory = 'rom';
          ['coal', 'rom', 'non_coal'].forEach(c => {
            const btn = document.getElementById(`btn-wt-cat-${c}`);
            if (btn) {
              btn.className = (c === 'rom')
                ? 'px-3.5 py-1.5 rounded-xl text-xs font-bold transition bg-brand-200 text-brand-800 shadow-2xs cursor-pointer'
                : 'px-3.5 py-1.5 rounded-xl text-xs font-bold transition bg-slate-100 text-slate-600 hover:bg-slate-200 cursor-pointer';
            }
          });
        }
      } else if (myUnitInfo.cluster && myUnitInfo.cluster !== '-') {
        const hasOpt = Array.from(clusterFilterEl.options).some(o => o.value === myUnitInfo.cluster);
        if (hasOpt) targetCluster = myUnitInfo.cluster;
      }
      clusterFilterEl.value = targetCluster;
      state.watertruckState.filterCluster = targetCluster;
    } else if (!state.watertruckState.hasManualClusterFilter) {
      clusterFilterEl.value = 'ALL';
      state.watertruckState.filterCluster = 'ALL';
    } else {
      // Ada filter manual: pastikan value yang tersimpan valid di options
      const hasOpt = Array.from(clusterFilterEl.options).some(o => o.value === clusterFilterEl.value);
      if (!clusterFilterEl.value || !hasOpt) {
        const fallback = state.watertruckState.filterCluster || 'ALL';
        clusterFilterEl.value = Array.from(clusterFilterEl.options).some(o => o.value === fallback) ? fallback : 'ALL';
        state.watertruckState.filterCluster = clusterFilterEl.value;
      }
    }
  }
  if (!isWtPending && typeof captureAppliedFilterSnapshot === 'function') {
    captureAppliedFilterSnapshot('wt-schedule');
  }

  const shiftFilter = (typeof getEffectiveFilterValue === 'function')
    ? getEffectiveFilterValue('wt-schedule', 'wt-filter-shift', state.watertruckState.filterShift || (isMp ? String(currentShiftNum) : 'ALL'))
    : (shiftFilterEl?.value || state.watertruckState.filterShift || (isMp ? String(currentShiftNum) : 'ALL'));
  const clusterFilter = (typeof getEffectiveFilterValue === 'function')
    ? getEffectiveFilterValue('wt-schedule', 'wt-filter-cluster', state.watertruckState.filterCluster || 'ALL')
    : (clusterFilterEl?.value || 'ALL');
  const activeCat = state.watertruckState.activeCategory;
  const isWashingCoal = (activeCat === 'coal');
  const isWashingRom = (activeCat === 'rom');
  const isNonCoal = (activeCat === 'non_coal');

  // Ambil kata kunci pencarian realtime (Aktif untuk Admin, Washingman & seluruh role)
  const searchVal = (document.getElementById('wt-search-input')?.value || '').toLowerCase().trim();

  // LAZY LOADING ON-DEMAND UNTUK TANGGAL JADWAL WATER TRUCK
  const isWtDateLoaded = window.globalDataCache?.loadedDates?.has(selectedDate);
  if (!isWtDateLoaded && state.supabaseClient) {
    const wtPendingBannerEl = document.getElementById('wt-pending-banner-container');
    if (wtPendingBannerEl) {
      wtPendingBannerEl.classList.add('hidden');
      wtPendingBannerEl.innerHTML = '';
    }
    state._wtLoadingDates = state._wtLoadingDates || new Set();
    if (!state._wtLoadingDates.has(selectedDate)) {
      state._wtLoadingDates.add(selectedDate);
      showTableLazyLoading(container, `Memuat jadwal Water Truck (${formatDisplayDate(selectedDate)})...`, 'cyan');
      ensureJobsForDate(selectedDate, true).then(() => {
        state._wtLoadingDates.delete(selectedDate);
        if (state.activeTab === 'wt-schedule') renderWtScheduleTable();
      }).catch(() => {
        state._wtLoadingDates.delete(selectedDate);
      });
      return;
    }
  } else if (typeof window.isSupabaseRealtimeHealthy !== 'function' || !window.isSupabaseRealtimeHealthy()) {
    ensureJobsForDate(selectedDate);
  }

  // Render banner info pendingan tanggal sebelumnya jika ada (Hanya muncul untuk Non-Coal saat selectedDate === today & data siap)
  if (typeof renderPendingScheduleBanner === 'function') {
    renderPendingScheduleBanner('WT', activeCat, clusterFilter, selectedDate);
  }

  // Sembunyikan filter shift jika Washing Non-Coal dan buat grid tetap simetris
  const shiftWrapper = document.getElementById('wt-filter-shift-wrapper') || shiftFilterEl;
  const wtFilterGrid = document.getElementById('wt-filter-grid');
  if (shiftWrapper) {
    if (isNonCoal) {
      shiftWrapper.classList.add('hidden');
      if (wtFilterGrid) {
        wtFilterGrid.classList.remove('grid-cols-3');
        wtFilterGrid.classList.add('grid-cols-2');
      }
    } else {
      shiftWrapper.classList.remove('hidden');
      if (wtFilterGrid) {
        wtFilterGrid.classList.remove('grid-cols-2');
        wtFilterGrid.classList.add('grid-cols-3');
      }
    }
  }

  // Filter jobs: Baik Admin maupun MP hanya melihat antrean aktif yang belum di-action.
  // Unit yang sudah di-action otomatis masuk ke menu Riwayat Selesai.
  let jobs = state.watertruckState.jobs.filter(j => {
    const cleanJobId = String(j.id || j.job_id || j.noId || j.no_id || '');
    const upperJobId = cleanJobId.toUpperCase();
    // Utamakan membaca No ID untuk penentuan kategori WT (WT-WNC = non_coal, WT-WSC = coal/rom)
    let effectiveCat = String(j.cat || '').toLowerCase().trim();
    if (upperJobId.startsWith('WT-WNC') || upperJobId.includes('-WNC-')) {
      effectiveCat = 'non_coal';
    } else if (upperJobId.startsWith('WT-WSC') || upperJobId.includes('-WSC-')) {
      const clUpper = String(j.cluster || '').toUpperCase().trim();
      const isRomCluster = (clUpper === 'ROM' || clUpper === 'ROM AREA' || (typeof getParentCluster === 'function' && getParentCluster(j.cluster) === 'ROM'));
      effectiveCat = (effectiveCat === 'rom' || isRomCluster) ? 'rom' : 'coal';
    }
    const matchCat = (effectiveCat === activeCat);
    const matchDate = (j.tanggal === selectedDate || (!j.tanggal && selectedDate === '2026-09-27'));
    const s = String(j.status || '').toLowerCase().trim();
    const jUnit = String(j.noLambung || '').trim().toUpperCase();
    const jDate = j.tanggal || '';
    const jShiftNum = (typeof extractShiftFromJob === 'function') ? extractShiftFromJob(j) : (parseInt(j.shift, 10) || 1);
    const jCat = effectiveCat;
    const jRound = (typeof getJobWashingRound === 'function')
      ? getJobWashingRound(j)
      : (upperJobId.includes('-W2') ? 2 : (parseInt(j.washingRound || j.washing_round || 1, 10) || 1));
    const jBaseId = (typeof stripHistoryTimeSuffix === 'function') ? stripHistoryTimeSuffix(cleanJobId) : cleanJobId.replace(/-\d{4}$/, '');
    const jHasW2 = upperJobId.includes('-W2') || jBaseId.includes('-W2') || jRound === 2;

    const inHistory = (typeof isJobAlreadyClosedInHistory === 'function')
      ? isJobAlreadyClosedInHistory(j, state.jobHistory)
      : false;
    const isActioned = ['ach', 'achieved', 'done', 'service', 'bd', 'breakdown', 'parkir', 'non_ach', 'non-ach', 'cancel', 'cancelled'].includes(s) || (j.status_final !== undefined && j.status_final !== null && String(j.status_final).trim() !== '') || inHistory;
    const isQueueActive = ((s === 'scheduled') || (s === 'pending') || Boolean(j.isPending)) && !isActioned;
    return matchCat && matchDate && isQueueActive;
  });

  if (clusterFilter !== 'ALL') {
    const myUnitInfo = (typeof getCurrentUserAssignedUnitAndCluster === 'function')
      ? getCurrentUserAssignedUnitAndCluster(true)
      : { unit: '-', cluster: 'Tengah' };
    const myUnit = (myUnitInfo.unit || '').trim().toUpperCase();
    jobs = jobs.filter(j => {
      const matchCluster = isClusterMatchFilter(j.cluster, clusterFilter);
      const matchMyUnit = isMp && myUnit && myUnit !== '-' && (
        (j.unitWt && j.unitWt.trim().toUpperCase() === myUnit) ||
        (j.armada && j.armada.trim().toUpperCase() === myUnit)
      );
      return matchCluster || matchMyUnit;
    });
  }

  // Terapkan filter pencarian Realtime (Admin, Washingman & Basecontrol)
  if (searchVal) {
    jobs = jobs.filter(j =>
      (typeof matchesJobNoIdSearch === 'function' && matchesJobNoIdSearch(j, searchVal)) ||
      (j.noLambung && j.noLambung.toLowerCase().includes(searchVal)) ||
      (j.lokasi && j.lokasi.toLowerCase().includes(searchVal)) ||
      (j.typeUnit && j.typeUnit.toLowerCase().includes(searchVal)) ||
      (j.opt && j.opt.toLowerCase().includes(searchVal)) ||
      (j.unitWt && j.unitWt.toLowerCase().includes(searchVal)) ||
      (j.armada && j.armada.toLowerCase().includes(searchVal)) ||
      (j.ltUnit && j.ltUnit.toLowerCase().includes(searchVal)) ||
      (j.mp1 && j.mp1.toLowerCase().includes(searchVal)) ||
      (j.mp2 && j.mp2.toLowerCase().includes(searchVal)) ||
      (j.keterangan && j.keterangan.toLowerCase().includes(searchVal))
    );
  }

  container.innerHTML = '';
  const formattedDateText = formatIndonesianDateWithDay(selectedDate);

  // Deteksi Duplikasi Unit (Double Input) di dalam antrean SCH Water Truck
  const wtUnitFrequencyMap = new Map();
  jobs.forEach(j => {
    const u = String(j.noLambung || '').trim().toUpperCase();
    if (!u) return;
    const c = String(j.cat || activeCat || '').toLowerCase().trim();
    const s = String((typeof extractShiftFromJob === 'function') ? extractShiftFromJob(j) : (j.shift || 1));
    const r = (typeof getJobWashingRound === 'function')
      ? getJobWashingRound(j)
      : (String(j.id || '').includes('-W2') ? 2 : (parseInt(j.washingRound || j.washing_round || 1, 10) || 1));
    const key = (c === 'coal' || c === 'rom') ? `${u}_${s}_W${r}` : `${u}`;
    wtUnitFrequencyMap.set(key, (wtUnitFrequencyMap.get(key) || 0) + 1);
  });


  // KASUS 1: WASHING NON-COAL (MINGGUAN) - TANPA SHIFT 1 & 2
  if (isNonCoal) {
    const wrapper = document.createElement('div');
    wrapper.className = 'bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden mb-3';

    const dateHeader = document.createElement('div');
    dateHeader.className = 'px-3.5 py-2.5 bg-cyan-700 text-white flex items-center justify-between shadow-2xs';
    dateHeader.innerHTML = `
      <div class="flex items-center space-x-2">
        <svg class="w-4 h-4 text-cyan-200 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"/></svg>
        <span class="font-black text-xs uppercase tracking-tight">JADWAL WASHING NON-COAL \u2022 ${formattedDateText.toUpperCase()}</span>
      </div>
      <div class="flex items-center space-x-2">
        <span class="text-[11px] font-bold text-cyan-100">Total: ${jobs.length} Unit</span>
        
        ${isAdmin ? `
          <button type="button" onclick="openAddJobModal(1, '', 'WT')" class="px-2.5 py-1 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-white font-extrabold text-[11px] transition shadow-2xs flex items-center space-x-1 cursor-pointer">
            <span>+ Tambah Unit</span>
          </button>
        ` : ''}
      </div>
    `;
    wrapper.appendChild(dateHeader);

    const defaultClusters = ['Selatan', 'Tengah', 'Utara'];
    const targetParent = (clusterFilter === 'ALL') ? null : getParentCluster(clusterFilter);
    const baseClusters = (clusterFilter === 'ALL') ? defaultClusters : [targetParent];
    const clusters = resolveVisibleClustersForJobs(baseClusters, jobs);
    clusters.forEach(clusterName => {
      let clusterJobs = jobs.filter(j => getParentCluster(j.cluster).toLowerCase() === clusterName.toLowerCase());
      sortSchedJobsList(clusterJobs, state.wtSchedSort);
      const clusterSection = document.createElement('div');
      clusterSection.className = 'border-b border-slate-100 last:border-b-0';

      const clusterBar = document.createElement('div');
      clusterBar.className = 'px-3 py-1.5 bg-cyan-50/70 border-b border-cyan-100/60 flex items-center justify-between text-xs';
      const clusterDisplayName = clusterName.toUpperCase() === 'ROM' ? 'ROM AREA' : `KGU ${clusterName.toUpperCase()}`;
      clusterBar.innerHTML = `
        <div class="flex items-center space-x-2">
          <span class="font-extrabold text-cyan-950 text-[11px]">${clusterDisplayName}</span>
        </div>
        <div class="flex items-center space-x-2">
          <span class="text-[10px] text-cyan-800 font-bold">${clusterJobs.length} Alat Berat</span>
          ${isAdmin ? `
            <button type="button" onclick="openClusterArmadaModal('${clusterName}', 'WT')" class="px-2 py-0.5 rounded-lg bg-cyan-100 hover:bg-cyan-200 text-cyan-950 border border-cyan-300 text-[10px] font-extrabold transition shadow-2xs flex items-center space-x-1 cursor-pointer">
              <span>Armada</span>
            </button>
          ` : ''}
        </div>
      `;
      clusterSection.appendChild(clusterBar);

      const table = document.createElement('table');
      table.className = 'w-full table-fixed text-left text-xs';
      table.innerHTML = `
        <thead class="bg-slate-50/90 text-slate-500 uppercase text-[10.5px] md:text-[11px] tracking-wider border-b border-slate-100 font-extrabold select-none">
          <tr>
            ${state.isWtSchedSelectMode ? `<th class="py-1.5 px-1.5 ${isMp ? 'w-[8%] md:w-[4%]' : 'w-[5%] md:w-[4%]'} text-center"><input type="checkbox" onchange="toggleSelectAllClusterSchedJobs(this.checked, '${clusterName}', 'WT')" title="Pilih Semua di Cluster Ini" class="rounded border-slate-300 text-brand-600 cursor-pointer"></th>` : ''}
            <th onclick="sortWtSchedBy('waktu')" class="${isMp ? 'hidden md:table-cell' : ''} py-1.5 px-2 ${state.isWtSchedSelectMode ? 'w-[14%] md:w-[14%]' : (!isAdmin ? 'w-[14%] md:w-[12%]' : 'w-[15%] md:w-[15%]')} cursor-pointer group hover:bg-slate-100 transition select-none" title="Urutkan berdasarkan Waktu">
              <div class="flex items-center space-x-0.5">
                <span>WAKTU</span>
                ${renderSchedSortIcon('waktu', 'WT')}
              </div>
            </th>
            <th onclick="sortWtSchedBy('unit')" class="py-1.5 px-2 ${state.isWtSchedSelectMode ? (isMp ? 'w-[22%] md:w-[22%]' : 'w-[22%] md:w-[22%]') : (!isAdmin ? 'w-[26%] md:w-[20%]' : 'w-[24%] md:w-[23%]')} cursor-pointer group hover:bg-slate-100 transition select-none" title="Urutkan berdasarkan No & Type Unit">
              <div class="flex items-center space-x-0.5">
                <span>${isAdmin ? 'NO & TYPE UNIT' : 'NO UNIT'}</span>
                ${renderSchedSortIcon('unit', 'WT')}
              </div>
            </th>
            <th onclick="sortWtSchedBy('lokasi')" class="py-1.5 px-2 ${state.isWtSchedSelectMode ? (isMp ? 'w-[28%] md:w-[24%]' : 'w-[24%] md:w-[24%]') : (!isAdmin ? 'w-[32%] md:w-[23%]' : 'w-[27%] md:w-[25%]')} cursor-pointer group hover:bg-slate-100 transition select-none" title="Urutkan berdasarkan Cluster & Lokasi Pit">
              <div class="flex items-center space-x-0.5">
                <span>CLUSTER & LOKASI</span>
                ${renderSchedSortIcon('lokasi', 'WT')}
              </div>
            </th>
            <th onclick="sortWtSchedBy('armada')" class="py-1.5 px-2 ${state.isWtSchedSelectMode ? (isMp ? 'w-[18%] md:w-[16%]' : 'w-[16%] md:w-[16%]') : (!isAdmin ? 'w-[18%] md:w-[15%]' : 'w-[17%] md:w-[17%]')} text-center cursor-pointer group hover:bg-slate-100 transition select-none" title="Urutkan berdasarkan Armada WT">
              <div class="flex items-center justify-center space-x-0.5">
                <span>ARMADA</span>
                ${renderSchedSortIcon('armada', 'WT')}
              </div>
            </th>
            <th onclick="sortWtSchedBy('personil')" class="hidden md:table-cell py-1.5 px-2 ${state.isWtSchedSelectMode ? 'md:w-[20%]' : (!isAdmin ? 'md:w-[18%]' : 'md:w-[20%]')} cursor-pointer group hover:bg-slate-100 transition select-none" title="Urutkan berdasarkan Personil Petugas">
              <div class="flex items-center space-x-0.5">
                <span>PERSONIL</span>
                ${renderSchedSortIcon('personil', 'WT')}
              </div>
            </th>
            <th onclick="sortWtSchedBy('status')" class="py-1.5 px-2 ${state.isWtSchedSelectMode ? 'w-[24%] md:w-[10%]' : (!isAdmin ? 'w-[24%] md:w-[12%]' : 'w-[17%] md:w-[12%]')} text-center cursor-pointer group hover:bg-slate-100 transition select-none" title="Urutkan berdasarkan Aksi">
              <div class="flex items-center justify-center space-x-0.5">
                <span>AKSI</span>
                ${renderSchedSortIcon('status', 'WT')}
              </div>
            </th>
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-100 text-slate-700 font-medium"></tbody>
      `;

      const tbody = table.querySelector('tbody');
      if (clusterJobs.length === 0) {
        tbody.innerHTML = `<tr><td colspan="${state.isWtSchedSelectMode ? 7 : 6}" class="py-5 text-center text-slate-400 italic text-[11px]">
          <div>${isAdmin ? `Belum ada unit washing yang dijadwalkan untuk tanggal ${selectedDate}.` : `Tidak ada jadwal unit untuk tanggal ${selectedDate}`}</div>
${isAdmin ? `<span class="mt-1 block">Klik <b>+ Tambah Unit</b> untuk menambahkan.</span>` : ''}
        </td></tr>`;
      } else {
        clusterJobs.forEach(job => {
          const unitType = getUnitTypeFromMaster(job.noLambung, job.typeUnit || 'Unit');
          const jobLambung = String(job.noLambung || '').trim().toUpperCase();
          const isDoubleInput = (wtUnitFrequencyMap.get(jobLambung) || 0) > 1;

          // Deteksi apakah unit Big Digger ini juga memiliki pekerjaan Clean Air Cleaner pada tanggal yang sama
          const hasAcJob = (() => {
            if (activeCat !== 'digger' && activeCat !== 'small') return false;
            const targetLambung = String(job.noLambung || '').trim().toUpperCase();
            if (!targetLambung) return false;
            const targetDate = job.tanggal || selectedDate;

            // 1. Cek di schedule Lubetruck kategori aircleaner
            const matchLtAc = (state.lubetruckState?.jobs || []).some(j => {
              if (!j) return false;
              const isAc = (j.cat === 'aircleaner' || j.cat === 'air_cleaner');
              const jDate = j.tanggal || selectedDate;
              const jLambung = String(j.noLambung || '').trim().toUpperCase();
              return isAc && jDate === targetDate && jLambung === targetLambung;
            });
            if (matchLtAc) return true;

            // 2. Cek di antrean Unscheduled / Order Request Air Cleaner
            const matchUnschAc = (state.unscheduledLtJobs || []).some(j => {
              if (!j) return false;
              const jLambung = String(j.noLambung || '').trim().toUpperCase();
              const jDate = j.tanggal || selectedDate;
              const reqStr = String(j.requestedJob || '').toLowerCase();
              const descStr = String(j.deskripsi || j.keterangan || '').toLowerCase();
              const isAc = (j.cat === 'aircleaner' || reqStr.includes('air cleaner') || descStr.includes('air cleaner'));
              return isAc && jDate === targetDate && jLambung === targetLambung;
            });
            if (matchUnschAc) return true;

            // 3. Cek di monitoring Air Cleaner jika tercatat untuk tanggal ini
            if (Array.isArray(state.airCleanerMonitor)) {
              const acItem = state.airCleanerMonitor.find(m => String(m.noLambung || '').trim().toUpperCase() === targetLambung);
              if (acItem) {
                const formattedDateSlash = (typeof formatDateToCustomSlash === 'function') ? formatDateToCustomSlash(targetDate) : '';
                if (Array.isArray(acItem.cleans) && formattedDateSlash && acItem.cleans.includes(formattedDateSlash)) {
                  return true;
                }
              }
            }
            return false;
          })();
          const tr = document.createElement('tr');
          tr.className = `hover:bg-slate-50/80 transition align-top ${job.status === 'ach' ? 'bg-emerald-50/20' : (job.status === 'non_ach' ? 'bg-rose-50/20' : '')}`;
          tr.innerHTML = `
            ${state.isWtSchedSelectMode ? `
              <td class="py-1 px-1.5 md:py-1.5 md:px-2 text-center">
                <input type="checkbox" ${state.selectedSchedJobIds.has(job.id) ? 'checked' : ''} onchange="toggleSelectSchedJobRow('${job.id}', this.checked, 'WT')" class="rounded border-slate-300 text-brand-600 cursor-pointer">
              </td>
            ` : ''}
            <td class="${isMp ? 'hidden md:table-cell' : ''} py-1 px-1 md:py-1.5 md:px-1.5 font-mono text-[9px] md:text-[9.5px] font-semibold text-slate-700 break-words">${job.waktu || '08:00 s/d 09:00'}</td>
            <td class="py-1 px-1 md:py-1.5 md:px-1.5 break-words">
              <div class="flex items-center flex-wrap gap-1">
                <button type="button" onclick="openJobDetailModal('${job.id}')" class="font-black text-slate-950 font-mono hover:text-cyan-700 text-left cursor-pointer text-[11.5px] sm:text-[12px] leading-snug tracking-normal">
                  ${job.noLambung}
                </button>
                ${isDoubleInput ? `<span class="inline-flex items-center px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300 text-[8px] font-black font-sans ml-0.5 tracking-tight shadow-2xs cursor-default" title="Peringatan: Unit ini terdaftar lebih dari satu kali pada jadwal ini">(Double Input)</span>` : ''}
              </div>
              ${isAdmin ? `<span class="text-[7.5px] sm:text-[8px] font-bold text-slate-400 block uppercase tracking-wider leading-tight mt-0.5">${unitType}</span>` : ''}
            </td>
            <td class="py-1 px-1 md:py-1.5 md:px-1.5 break-words">
              <span class="font-bold text-slate-800 text-[9px] block leading-tight">${formatClusterLabel(job.cluster)}</span>
              <span class="text-[8.5px] text-slate-500 font-semibold uppercase leading-tight mt-0.5 block">${job.lokasi}</span>
            </td>
            <td class="py-1 px-1 md:px-1.5 text-center font-mono font-bold text-cyan-800 text-[9px] align-middle">
              ${renderArmadaOnlyCell(job, true)}
            </td>
            <td class="hidden md:table-cell py-1 px-1.5 break-words text-[8.5px]">
              ${renderPersonnelCell(job)}
            </td>
            <td class="py-1 px-1 md:px-1.5 text-center align-middle">
              ${renderJobActionCell(job)}
            </td>
          `;
          tbody.appendChild(tr);
        });
      }

      clusterSection.appendChild(table);
      wrapper.appendChild(clusterSection);
    });

    container.appendChild(wrapper);
    return;
  }

  // Sesuai Foto 5: Akses MP fleksibel melihat All Shift / Shift 1 / Shift 2
  let shiftsToRender = [];
  if (shiftFilter !== 'ALL') {
    jobs = jobs.filter(j => Number((typeof extractShiftFromJob === 'function') ? extractShiftFromJob(j) : (j.shift || 1)) === Number(shiftFilter));
    shiftsToRender = [Number(shiftFilter)];
  } else {
    shiftsToRender = [1, 2];
  }

  shiftsToRender.forEach(shiftNum => {
    const isThisShiftActive = (Number(shiftNum) === Number(currentShiftNum));
    const shiftJobs = jobs.filter(j => Number((typeof extractShiftFromJob === 'function') ? extractShiftFromJob(j) : (j.shift || 1)) === Number(shiftNum));
    const formattedShiftDate = formatDisplayDate(selectedDate);
    const shiftTitle = shiftNum === 1 ? `SHIFT 1 (${formattedShiftDate})` : `SHIFT 2 (${formattedShiftDate})`;

    const shiftWrapper = document.createElement('div');
    shiftWrapper.className = 'bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden mb-3';

    const shiftHeader = document.createElement('div');
    shiftHeader.className = 'px-3 py-2 bg-cyan-600 text-white flex items-center justify-between';
    shiftHeader.innerHTML = `
      <div class="flex items-center space-x-2">
        <span class="w-2 h-2 rounded-full ${shiftNum === 1 ? 'bg-amber-400' : 'bg-cyan-200'}"></span>
        <span class="font-black text-xs uppercase tracking-tight">${shiftTitle}</span>
        ${isMp && isThisShiftActive ? `<span class="ml-1.5 px-2 py-0.5 rounded-full text-[9px] font-extrabold bg-white/20 text-white animate-pulse">\u25CF SHIFT AKTIF</span>` : ''}
      </div>
      <div class="flex items-center space-x-2">
        <span class="text-[11px] font-bold text-cyan-100">Total: ${shiftJobs.length} Job</span>
      </div>
    `;
    shiftWrapper.appendChild(shiftHeader);

    let defaultClusters = (activeCat === 'rom') ? ['ROM'] : ['Selatan', 'Tengah', 'Utara'];
    const targetParent = (clusterFilter === 'ALL') ? null : getParentCluster(clusterFilter);
    const baseClusters = (clusterFilter === 'ALL') ? defaultClusters : [targetParent];

    const rounds = [
      { num: 1, title: 'WASHING KE 1', bg: 'bg-teal-600', defaultTime: shiftNum === 1 ? '06:00 s/d 06:30' : '18:00 s/d 18:30' },
      { num: 2, title: 'WASHING KE 2', bg: 'bg-teal-700', defaultTime: shiftNum === 1 ? '11:30 s/d 12:00' : '23:30 s/d 00:00' }
    ];

    rounds.forEach(round => {
      const roundJobs = shiftJobs.filter(j => ((typeof extractRoundFromJob === 'function') ? extractRoundFromJob(j) : ((typeof getJobWashingRound === 'function') ? getJobWashingRound(j) : (parseInt(j.washingRound, 10) || (String(j.id || '').includes('-W2') ? 2 : 1)))) === round.num);

      const roundHeader = document.createElement('div');
      roundHeader.className = `px-3 py-1.5 ${round.bg} text-white flex items-center justify-between border-t border-teal-500/40`;
      roundHeader.innerHTML = `
        <div class="flex items-center space-x-2">
          <span class="font-black text-[11px] tracking-wide uppercase">${round.title}</span>
        </div>
        <div class="flex items-center space-x-2">
          <span class="text-[10px] font-bold text-teal-100">${roundJobs.length} Job</span>
          ${isAdmin ? `
            <button type="button" onclick="openAddJobModal(${shiftNum}, '', 'WT', ${round.num})" title="Tambah Unit ke ${round.title} (Shift ${shiftNum})" class="px-2.5 py-0.5 rounded-lg bg-white/20 hover:bg-white/30 text-white font-extrabold text-[10px] transition shadow-2xs flex items-center space-x-1 cursor-pointer">
              <span>+ Tambah Unit</span>
            </button>
          ` : ''}
        </div>
      `;
      shiftWrapper.appendChild(roundHeader);

      const roundClusters = resolveVisibleClustersForJobs(baseClusters, roundJobs);
      roundClusters.forEach(clusterName => {
        let clusterJobs = roundJobs.filter(j => getParentCluster(j.cluster).toLowerCase() === clusterName.toLowerCase());
        sortSchedJobsList(clusterJobs, state.wtSchedSort);
        const clusterSection = document.createElement('div');
        clusterSection.className = 'border-b border-slate-100 last:border-b-0';

        const clusterBar = document.createElement('div');
        clusterBar.className = 'px-3 py-1.5 bg-cyan-50/70 border-b border-cyan-100/60 flex items-center justify-between text-xs';
        const clusterDisplayName = clusterName.toUpperCase() === 'ROM' ? 'ROM AREA' : `KGU ${clusterName.toUpperCase()}`;
        clusterBar.innerHTML = `
          <div class="flex items-center space-x-2">
            <span class="font-extrabold text-cyan-950 text-[11px]">${clusterDisplayName}</span>
          </div>
          <div class="flex items-center space-x-2">
            <span class="text-[10px] text-cyan-800 font-bold">${clusterJobs.length} Alat Berat</span>
            ${isAdmin ? `
              <button type="button" onclick="openClusterArmadaModal('${clusterName}', 'WT')" class="px-2 py-0.5 rounded-lg bg-cyan-100 hover:bg-cyan-200 text-cyan-950 border border-cyan-300 text-[10px] font-extrabold transition shadow-2xs flex items-center space-x-1 cursor-pointer">
                <span>Armada</span>
              </button>
              
            ` : ''}
          </div>
        `;
        clusterSection.appendChild(clusterBar);

        const table = document.createElement('table');
        table.className = 'w-full table-fixed text-left text-xs';
        table.innerHTML = `
          <thead class="bg-slate-50/90 text-slate-500 uppercase text-[10.5px] md:text-[11px] tracking-wider border-b border-slate-100 font-extrabold select-none">
            <tr>
              ${state.isWtSchedSelectMode ? `<th class="py-1.5 px-2 ${isMp ? 'w-[8%] md:w-[4%]' : 'w-[4%] md:w-[4%]'} text-center"><input type="checkbox" onchange="toggleSelectAllClusterSchedJobs(this.checked, '${clusterName}', 'WT', ${shiftNum})" title="Pilih Semua di Cluster & Shift Ini" class="rounded border-slate-300 text-brand-600 cursor-pointer"></th>` : ''}
              <th onclick="sortWtSchedBy('waktu')" class="${isMp ? 'hidden md:table-cell' : ''} py-1.5 px-2 ${state.isWtSchedSelectMode ? 'w-[14%] md:w-[14%]' : (!isAdmin ? 'w-[14%] md:w-[12%]' : 'w-[15%] md:w-[15%]')} cursor-pointer group hover:bg-slate-100 transition select-none" title="Urutkan berdasarkan Waktu">
                <div class="flex items-center space-x-0.5">
                  <span>WAKTU</span>
                  ${renderSchedSortIcon('waktu', 'WT')}
                </div>
              </th>
              <th onclick="sortWtSchedBy('unit')" class="py-1.5 px-2 ${state.isWtSchedSelectMode ? (isMp ? 'w-[22%] md:w-[22%]' : 'w-[22%] md:w-[22%]') : (!isAdmin ? 'w-[26%] md:w-[20%]' : 'w-[24%] md:w-[23%]')} cursor-pointer group hover:bg-slate-100 transition select-none" title="Urutkan berdasarkan No & Type Unit">
                <div class="flex items-center space-x-0.5">
                  <span>${isAdmin ? 'NO & TYPE UNIT' : 'NO UNIT'}</span>
                  ${renderSchedSortIcon('unit', 'WT')}
                </div>
              </th>
              <th onclick="sortWtSchedBy('lokasi')" class="py-1.5 px-2 ${state.isWtSchedSelectMode ? (isMp ? 'w-[28%] md:w-[24%]' : 'w-[24%] md:w-[24%]') : (!isAdmin ? 'w-[32%] md:w-[23%]' : 'w-[27%] md:w-[25%]')} cursor-pointer group hover:bg-slate-100 transition select-none" title="Urutkan berdasarkan Cluster & Lokasi Pit">
                <div class="flex items-center space-x-0.5">
                  <span>CLUSTER & LOKASI</span>
                  ${renderSchedSortIcon('lokasi', 'WT')}
                </div>
              </th>
              <th onclick="sortWtSchedBy('armada')" class="py-1.5 px-2 ${state.isWtSchedSelectMode ? (isMp ? 'w-[18%] md:w-[16%]' : 'w-[16%] md:w-[16%]') : (!isAdmin ? 'w-[18%] md:w-[15%]' : 'w-[17%] md:w-[17%]')} text-center cursor-pointer group hover:bg-slate-100 transition select-none" title="Urutkan berdasarkan Armada WT">
                <div class="flex items-center justify-center space-x-0.5">
                  <span>ARMADA</span>
                  ${renderSchedSortIcon('armada', 'WT')}
                </div>
              </th>
              <th onclick="sortWtSchedBy('personil')" class="hidden md:table-cell py-1.5 px-2 ${state.isWtSchedSelectMode ? 'md:w-[20%]' : (!isAdmin ? 'md:w-[18%]' : 'md:w-[20%]')} cursor-pointer group hover:bg-slate-100 transition select-none" title="Urutkan berdasarkan Personil Petugas">
                <div class="flex items-center space-x-0.5">
                  <span>PERSONIL</span>
                  ${renderSchedSortIcon('personil', 'WT')}
                </div>
              </th>
              <th onclick="sortWtSchedBy('status')" class="py-1.5 px-2 ${state.isWtSchedSelectMode ? 'w-[24%] md:w-[10%]' : (!isAdmin ? 'w-[24%] md:w-[12%]' : 'w-[17%] md:w-[12%]')} text-center cursor-pointer group hover:bg-slate-100 transition select-none" title="Urutkan berdasarkan Aksi">
                <div class="flex items-center justify-center space-x-0.5">
                  <span>AKSI</span>
                  ${renderSchedSortIcon('status', 'WT')}
                </div>
              </th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100 text-slate-700 font-medium"></tbody>
        `;

        const tbody = table.querySelector('tbody');
        if (clusterJobs.length === 0) {
          tbody.innerHTML = `<tr><td colspan="${state.isWtSchedSelectMode ? 7 : 6}" class="py-4 text-center text-slate-400 italic text-[11px]">
            <div>${isAdmin ? `Belum ada jadwal ${round.title.toLowerCase()} untuk tanggal ${selectedDate}.` : `Tidak ada jadwal unit untuk tanggal ${selectedDate}`}</div>
${isAdmin ? `<span class="mt-1 block">Klik <b>+ Tambah Unit</b> untuk menambahkan.</span>` : ''}
          </td></tr>`;
        } else {
          clusterJobs.forEach(job => {
            const unitType = getUnitTypeFromMaster(job.noLambung, job.typeUnit || 'Unit');
            const jobLambung = String(job.noLambung || '').trim().toUpperCase();
            const s = String((typeof extractShiftFromJob === 'function') ? extractShiftFromJob(job) : (job.shift || 1));
            const r = (typeof getJobWashingRound === 'function')
              ? getJobWashingRound(job)
              : (String(job.id || '').includes('-W2') ? 2 : (parseInt(job.washingRound || job.washing_round || 1, 10) || 1));
            const doubleKey = `${jobLambung}_${s}_W${r}`;
            const isDoubleInput = (wtUnitFrequencyMap.get(doubleKey) || 0) > 1;
            const tr = document.createElement('tr');
            tr.className = `hover:bg-slate-50/80 transition align-top ${job.status === 'ach' ? 'bg-emerald-50/20' : (job.status === 'non_ach' ? 'bg-rose-50/20' : '')}`;
            tr.innerHTML = `
              ${state.isWtSchedSelectMode ? `
                <td class="py-1 px-1.5 md:py-1.5 md:px-2 text-center">
                  <input type="checkbox" ${state.selectedSchedJobIds.has(job.id) ? 'checked' : ''} onchange="toggleSelectSchedJobRow('${job.id}', this.checked, 'WT')" class="rounded border-slate-300 text-brand-600 cursor-pointer">
                </td>
              ` : ''}
              <td class="${isMp ? 'hidden md:table-cell' : ''} py-1 px-1 md:py-1.5 md:px-1.5 font-mono text-[9px] md:text-[9.5px] font-semibold text-slate-700 break-words">${job.waktu || round.defaultTime}</td>
              <td class="py-1 px-1 md:py-1.5 md:px-1.5 break-words">
                <div class="flex items-center flex-wrap gap-1">
                  <button type="button" onclick="openJobDetailModal('${job.id}')" class="font-black text-slate-950 font-mono hover:text-cyan-700 text-left cursor-pointer text-[11.5px] sm:text-[12px] leading-snug tracking-normal">
                    ${job.noLambung}
                  </button>
                  ${isDoubleInput ? `<span class="inline-flex items-center px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300 text-[8px] font-black font-sans ml-0.5 tracking-tight shadow-2xs cursor-default" title="Peringatan: Unit ini terdaftar lebih dari satu kali pada putaran ini">(Double Input)</span>` : ''}
                </div>
                ${isAdmin ? `<span class="text-[7.5px] sm:text-[8px] font-bold text-slate-400 block uppercase tracking-wider leading-tight mt-0.5">${unitType}</span>` : ''}
              </td>
              <td class="py-1 px-1 md:py-1.5 md:px-1.5 break-words">
                <span class="font-bold text-slate-800 text-[9px] block leading-tight">${formatClusterLabel(job.cluster)}</span>
                <span class="text-[8.5px] text-slate-500 font-semibold uppercase leading-tight mt-0.5 block">${job.lokasi}</span>
              </td>
              <td class="py-1 px-1 md:px-1.5 text-center align-middle">
                ${renderArmadaCell(job, true)}
              </td>
              <td class="hidden md:table-cell py-1 px-1.5 break-words text-[8.5px]">
                ${renderPersonnelCell(job)}
              </td>
              <td class="py-1 px-1 md:px-1.5 text-center align-middle">
                ${renderJobActionCell(job)}
              </td>
            `;
            tbody.appendChild(tr);
          });
        }

        clusterSection.appendChild(table);
        shiftWrapper.appendChild(clusterSection);
      });
    });

    container.appendChild(shiftWrapper);
  });
}

function renderLtUnscheduleTable(customContainerId) {
  const container = document.getElementById(customContainerId || 'lt-unschedule-table-container');
  if (!container) return;

  const isAdmin = (state.currentUser?.role === 'admin');

  // Ambil kata kunci pencarian jika berada di tab Job Request Admin
  let searchVal = '';
  if (isAdmin && customContainerId === 'admin-jobreq-table-container') {
    searchVal = (document.getElementById('admin-jobreq-search-input')?.value || '').toLowerCase().trim();
  }

  const userRole = state.currentUser?.role;
  const isBc = (userRole === 'basecontrol');
  const isUser = (userRole === 'user');

  let jobs = state.unscheduledLtJobs.filter(j => {
    // Pengaman: Jangan pernah tampilkan job scheduled (LT-SCH) di tabel Job Request
    if ((String(j.id || '').startsWith('LT-') || String(j.id || '').startsWith('WT-')) && !String(j.id || '').startsWith('LT-REQ') && !String(j.id || '').startsWith('WT-REQ') && j.cat !== 'unscheduled') {
      return false;
    }
    // Aturan Pengguna: Jika di-action, job akan masuk ke riwayat (selesai), keluar dari antrean Job Request pending
    const isDone = (j.status === 'done' || j.status === 'ach' || j.status === 'cancel' || (j.isLocked && j.status !== 'pending'));
    if (isDone) return false;

    if (isAdmin) {
      return true;
    } else if (isBc) {
      // Hanya request yang diajukan oleh Base Control
      return (j.createdBy === 'basecontrol') ||
        (j.createdByRole === 'basecontrol') ||
        (j.namaPemesan && j.namaPemesan.toUpperCase().includes('BC')) ||
        (j.namaPemesan && j.namaPemesan.toLowerCase().includes('base control'));
    } else if (isUser) {
      // Hanya request yang diajukan oleh User tersebut
      return (j.createdBy === 'user') ||
        (j.createdByRole === 'user') ||
        (j.createdByNrp && j.createdByNrp === state.currentUser?.nrp) ||
        (j.namaPemesan && state.currentUser?.nama && j.namaPemesan.toLowerCase().includes(state.currentUser.nama.toLowerCase()));
    } else {
      return (j.status === 'scheduled') || (j.status === 'pending') || j.isPending || !j.status || j.status === '-';
    }
  });

  if (searchVal) {
    jobs = jobs.filter(j =>
      (typeof matchesJobNoIdSearch === 'function' && matchesJobNoIdSearch(j, searchVal)) ||
      (j.noLambung && j.noLambung.toLowerCase().includes(searchVal)) ||
      (j.lokasi && j.lokasi.toLowerCase().includes(searchVal)) ||
      (j.deskripsi && j.deskripsi.toLowerCase().includes(searchVal)) ||
      (j.namaPemesan && j.namaPemesan.toLowerCase().includes(searchVal)) ||
      (j.ltUnit && j.ltUnit.toLowerCase().includes(searchVal)) ||
      (j.opt && j.opt.toLowerCase().includes(searchVal)) ||
      (j.kondisi && j.kondisi.toLowerCase().includes(searchVal)) ||
      (j.keterangan && j.keterangan.toLowerCase().includes(searchVal))
    );
  }

  container.innerHTML = `
    <div class="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
      <table class="w-full table-fixed text-left text-xs">
        <thead class="bg-slate-50/90 text-slate-500 uppercase text-[10.5px] md:text-[11px] tracking-wider border-b border-slate-200 font-extrabold">
          <tr>
            <th class="py-2.5 px-2 w-[22%] md:w-[14%]">NO ID</th>
            <th class="py-2.5 px-2 w-[18%] md:w-[11%]">TGL & WAKTU</th>
            <th class="py-2.5 px-2 w-[20%] md:w-[14%]">
              <span class="md:hidden">NO UNIT</span>
              <span class="hidden md:inline">${isAdmin ? 'NO & TYPE UNIT' : 'NO UNIT'}</span>
            </th>
            <th class="py-2.5 px-2 w-[24%] md:w-[13%]">CLUSTER & LOKASI</th>
            <th class="hidden md:table-cell py-2.5 px-2 md:w-[18%]">DESKRIPSI</th>
            <th class="hidden md:table-cell py-2.5 px-2 md:w-[10%] text-center">ARMADA</th>
            <th class="hidden md:table-cell py-2.5 px-2 md:w-[11%]">PERSONIL</th>
            <th class="py-2.5 px-2 w-[16%] md:w-[9%] text-center">AKSI</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-100 text-slate-700 font-medium"></tbody>
      </table>
    </div>
  `;

  const tbody = container.querySelector('tbody');
  if (jobs.length === 0) {
    tbody.innerHTML = `<tr><td colspan="8" class="py-6 text-center text-slate-400 italic text-[11px]">${searchVal ? `Tidak ada job request yang cocok dengan pencarian "${searchVal}"` : 'Tidak ada request Lubetruck pending'}</td></tr>`;
    return;
  }

  jobs.forEach(job => {
    const unitType = getUnitTypeFromMaster(job.noLambung, job.typeUnit || 'Unit');
    const jobNoId = (typeof getJobNoId === 'function') ? getJobNoId(job) : (job.noId || job.job_id || job.id || '-');

    const isActioned = (job.status === 'done' || job.status === 'ach' || job.status === 'cancel' || job.status === 'service' || job.status === 'bd' || job.status === 'breakdown' || job.status === 'parkir');

    const tr = document.createElement('tr');
    tr.className = `hover:bg-slate-50/80 transition align-top ${job.status === 'done' || job.status === 'ach' ? 'bg-emerald-50/20' : (job.status === 'cancel' ? 'bg-rose-50/20' : '')}`;
    tr.innerHTML = `
      <td class="py-1 px-1.5 md:py-1.5 md:px-2 font-mono text-[10px] md:text-[10.5px] font-extrabold text-slate-800 select-all leading-tight">
        <button type="button" onclick="openJobDetailModal('${job.id}')" class="text-left font-mono font-extrabold text-slate-900 hover:text-emerald-700 cursor-pointer" title="Klik untuk lihat detail ${jobNoId}">
          ${formatJobNoIdDesktopHtml(jobNoId)}
        </button>
      </td>
      <td class="py-1.5 px-1.5 md:py-2 md:px-2 font-mono text-[11.5px] text-slate-700 break-words">
        <div class="font-bold text-slate-800 leading-tight">${job.tanggal || '2026-09-27'}</div>
        <div class="text-slate-500 text-[11px] font-semibold mt-0.5 leading-tight">${job.waktu || '-'}</div>
      </td>
      <td class="py-1.5 px-1.5 md:py-2 md:px-2 break-words">
        <button type="button" onclick="openJobDetailModal('${job.id}')" class="font-black text-slate-950 font-mono hover:text-emerald-700 text-left cursor-pointer text-[15px] sm:text-[16px] leading-snug tracking-normal">
          ${job.noLambung}
        </button>
        <span class="inline-block px-1.5 py-0.2 rounded text-[9.5px] font-bold ${job.kondisi === 'BREAKDOWN' ? 'bg-rose-100 text-rose-800' : 'bg-amber-100 text-amber-900'} ml-1">
          ${job.kondisi}
        </span>
        ${isAdmin ? `<span class="text-[9.5px] sm:text-[10px] font-bold text-slate-400 block uppercase tracking-wider leading-tight mt-0.5">${unitType}</span>` : ''}
      </td>
      <td class="py-1.5 px-1.5 md:py-2 md:px-2 break-words">
        <span class="font-bold text-slate-800 text-[11.5px] block leading-tight">${formatClusterLabel(job.cluster)}</span>
        <span class="text-[11px] text-slate-500 font-semibold uppercase leading-tight mt-0.5 block">${job.lokasi}</span>
      </td>
      <td class="hidden md:table-cell py-1.5 px-2 text-[11px] text-slate-700 break-words">
        <div class="line-clamp-2">${job.deskripsi || '-'}</div>
        ${job.namaPemesan ? `<div class="text-[10px] text-slate-500 font-semibold mt-0.5">Pemesan: ${job.namaPemesan}</div>` : ''}
      </td>
      <td class="hidden md:table-cell py-1.5 px-2 text-center align-middle">
        ${renderArmadaCell(job, false)}
      </td>
      <td class="hidden md:table-cell py-1.5 px-2 break-words text-[11px]">
        ${renderPersonnelCell(job)}
      </td>
      <td class="py-1.5 px-2 md:py-2 md:px-2 text-center align-middle">
        ${(isBc || isUser) && !isAdmin ? `
          <div class="flex items-center justify-center">
            ${getJobRequestStatusBadge(job)}
          </div>
        ` : (isActioned ? `
          <div class="flex items-center justify-center space-x-1.5">
            ${getJobRequestStatusBadge(job)}
            ${isAdmin ? `
              <button type="button" onclick="event.stopPropagation(); promptDeleteJob('${job.id}')" 
                title="Hapus Job Request (Khusus Admin)" 
                class="p-1 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer">
                <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path>
                </svg>
              </button>
            ` : ''}
          </div>
        ` : `
          <div class="flex items-center justify-center space-x-1.5">
            <button type="button" onclick="openActionDecision('${job.id}')" class="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10.5px] font-bold tracking-wider uppercase transition shadow-2xs cursor-pointer active:scale-95" title="Kerjakan / Action Job Request">
              ACTION
            </button>
            ${isAdmin ? `
              <button type="button" onclick="event.stopPropagation(); promptDeleteJob('${job.id}')" 
                title="Hapus Job Request (Khusus Admin)" 
                class="p-1 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer">
                <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path>
                </svg>
              </button>
            ` : ''}
          </div>
        `)}
      </td>
    `;
    tbody.appendChild(tr);
  });
}

function renderWtUnscheduleTable(customContainerId) {
  const container = document.getElementById(customContainerId || 'wt-unschedule-table-container');
  if (!container) return;

  const isAdmin = (state.currentUser?.role === 'admin');

  // Ambil kata kunci pencarian jika berada di tab Job Request Admin
  let searchVal = '';
  if (isAdmin && customContainerId === 'admin-jobreq-table-container') {
    searchVal = (document.getElementById('admin-jobreq-search-input')?.value || '').toLowerCase().trim();
  }

  const userRole = state.currentUser?.role;
  const isBc = (userRole === 'basecontrol');
  const isUser = (userRole === 'user');

  let jobs = state.unscheduledWtJobs.filter(j => {
    // Aturan Pengguna: Jika di-action, job akan masuk ke riwayat (selesai), keluar dari antrean Job Request pending
    const isDone = (j.status === 'done' || j.status === 'ach' || j.status === 'cancel' || (j.isLocked && j.status !== 'pending'));
    if (isDone) return false;

    if (isAdmin) {
      return true;
    } else if (isBc) {
      // Hanya request yang diajukan oleh Base Control
      return (j.createdBy === 'basecontrol') ||
        (j.createdByRole === 'basecontrol') ||
        (j.namaPemesan && j.namaPemesan.toUpperCase().includes('BC')) ||
        (j.namaPemesan && j.namaPemesan.toLowerCase().includes('base control'));
    } else if (isUser) {
      // Hanya request yang diajukan oleh User tersebut
      return (j.createdBy === 'user') ||
        (j.createdByRole === 'user') ||
        (j.createdByNrp && j.createdByNrp === state.currentUser?.nrp) ||
        (j.namaPemesan && state.currentUser?.nama && j.namaPemesan.toLowerCase().includes(state.currentUser.nama.toLowerCase()));
    } else {
      return (j.status === 'scheduled') || (j.status === 'pending') || j.isPending || !j.status || j.status === '-';
    }
  });

  if (searchVal) {
    jobs = jobs.filter(j =>
      (typeof matchesJobNoIdSearch === 'function' && matchesJobNoIdSearch(j, searchVal)) ||
      (j.noLambung && j.noLambung.toLowerCase().includes(searchVal)) ||
      (j.lokasi && j.lokasi.toLowerCase().includes(searchVal)) ||
      (j.deskripsi && j.deskripsi.toLowerCase().includes(searchVal)) ||
      (j.namaPemesan && j.namaPemesan.toLowerCase().includes(searchVal)) ||
      (j.ltUnit && j.ltUnit.toLowerCase().includes(searchVal)) ||
      (j.opt && j.opt.toLowerCase().includes(searchVal)) ||
      (j.kondisi && j.kondisi.toLowerCase().includes(searchVal)) ||
      (j.keterangan && j.keterangan.toLowerCase().includes(searchVal))
    );
  }

  container.innerHTML = `
    <div class="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
      <table class="w-full table-fixed text-left text-xs">
        <thead class="bg-slate-50/90 text-slate-500 uppercase text-[10.5px] md:text-[11px] tracking-wider border-b border-slate-200 font-extrabold">
          <tr>
            <th class="py-2.5 px-2 w-[22%] md:w-[14%]">NO ID</th>
            <th class="py-2.5 px-2 w-[18%] md:w-[11%]">TGL & WAKTU</th>
            <th class="py-2.5 px-2 w-[20%] md:w-[14%]">
              <span class="md:hidden">NO UNIT</span>
              <span class="hidden md:inline">${isAdmin ? 'NO & TYPE UNIT' : 'NO UNIT'}</span>
            </th>
            <th class="py-2.5 px-2 w-[24%] md:w-[13%]">CLUSTER & LOKASI</th>
            <th class="hidden md:table-cell py-2.5 px-2 md:w-[18%]">DESKRIPSI</th>
            <th class="hidden md:table-cell py-2.5 px-2 md:w-[10%] text-center">ARMADA</th>
            <th class="hidden md:table-cell py-2.5 px-2 md:w-[11%]">PERSONIL</th>
            <th class="py-2.5 px-2 w-[16%] md:w-[9%] text-center">AKSI</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-slate-100 text-slate-700 font-medium"></tbody>
      </table>
    </div>
  `;

  const tbody = container.querySelector('tbody');
  if (jobs.length === 0) {
    tbody.innerHTML = `<tr><td colspan="8" class="py-6 text-center text-slate-400 italic text-[11px]">${searchVal ? `Tidak ada job request yang cocok dengan pencarian "${searchVal}"` : 'Tidak ada request Water Truck pending'}</td></tr>`;
    return;
  }

  jobs.forEach(job => {
    const unitType = getUnitTypeFromMaster(job.noLambung, job.typeUnit || 'Unit');
    const jobNoId = (typeof getJobNoId === 'function') ? getJobNoId(job) : (job.noId || job.job_id || job.id || '-');

    const isActioned = (job.status === 'done' || job.status === 'ach' || job.status === 'cancel');

    let badgeKondisiClass = 'bg-amber-100 text-amber-900';
    if (job.kondisi === 'BREAKDOWN') badgeKondisiClass = 'bg-rose-100 text-rose-800';
    else if (job.kondisi === 'MAINTENANCE') badgeKondisiClass = 'bg-amber-100 text-amber-900';
    else if (job.kondisi === 'ACCIDENT') badgeKondisiClass = 'bg-rose-200 text-rose-900';
    else if (job.kondisi === 'ADD') badgeKondisiClass = 'bg-blue-100 text-blue-900';

    const tr = document.createElement('tr');
    tr.className = `hover:bg-slate-50/80 transition align-top ${job.status === 'done' || job.status === 'ach' ? 'bg-cyan-50/20' : (job.status === 'cancel' ? 'bg-rose-50/20' : '')}`;
    tr.innerHTML = `
      <td class="py-1 px-1.5 md:py-1.5 md:px-2 font-mono text-[10px] md:text-[10.5px] font-extrabold text-slate-800 select-all leading-tight">
        <button type="button" onclick="openJobDetailModal('${job.id}')" class="text-left font-mono font-extrabold text-slate-900 hover:text-cyan-700 cursor-pointer" title="Klik untuk lihat detail ${jobNoId}">
          ${formatJobNoIdDesktopHtml(jobNoId)}
        </button>
      </td>
      <td class="py-1.5 px-1.5 md:py-2 md:px-2 font-mono text-[11.5px] text-slate-700 break-words">
        <div class="font-bold text-slate-800 leading-tight">${job.tanggal || '2026-09-27'}</div>
        <div class="text-slate-500 text-[11px] font-semibold mt-0.5 leading-tight">${job.waktu || '-'}</div>
      </td>
      <td class="py-1.5 px-1.5 md:py-2 md:px-2 break-words">
        <button type="button" onclick="openJobDetailModal('${job.id}')" class="font-black text-slate-950 font-mono hover:text-cyan-700 text-left cursor-pointer text-[15px] sm:text-[16px] leading-snug tracking-normal">
          ${job.noLambung}
        </button>
        <span class="inline-block px-1.5 py-0.2 rounded text-[9.5px] font-bold ${badgeKondisiClass} ml-1">
          ${job.kondisi}
        </span>
        ${isAdmin ? `<span class="text-[9.5px] sm:text-[10px] font-bold text-slate-400 block uppercase tracking-wider leading-tight mt-0.5">${unitType}</span>` : ''}
      </td>
      <td class="py-1.5 px-1.5 md:py-2 md:px-2 break-words">
        <span class="font-bold text-slate-800 text-[11.5px] block leading-tight">${formatClusterLabel(job.cluster)}</span>
        <span class="text-[11px] text-slate-500 font-semibold uppercase leading-tight mt-0.5 block">${job.lokasi}</span>
      </td>
      <td class="hidden md:table-cell py-1.5 px-2 text-[11px] text-slate-700 break-words">
        <div class="line-clamp-2">${job.deskripsi || '-'}</div>
        ${job.namaPemesan ? `<div class="text-[10px] text-slate-500 font-semibold mt-0.5">Pemesan: ${job.namaPemesan}</div>` : ''}
      </td>
      <td class="hidden md:table-cell py-1.5 px-2 text-center align-middle">
        ${renderArmadaCell(job, true)}
      </td>
      <td class="hidden md:table-cell py-1.5 px-2 break-words text-[11px]">
        ${renderPersonnelCell(job)}
      </td>
      <td class="py-1.5 px-2 md:py-2 md:px-2 text-center align-middle">
        ${(isBc || isUser) && !isAdmin ? `
          <div class="flex items-center justify-center">
            ${getJobRequestStatusBadge(job)}
          </div>
        ` : (isActioned ? `
          <div class="flex items-center justify-center space-x-1.5">
            ${getJobRequestStatusBadge(job)}
            ${isAdmin ? `
              <button type="button" onclick="event.stopPropagation(); promptDeleteJob('${job.id}')" 
                title="Hapus Job Request (Khusus Admin)" 
                class="p-1 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer">
                <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path>
                </svg>
              </button>
            ` : ''}
          </div>
        ` : `
          <div class="flex items-center justify-center space-x-1.5">
            <button type="button" onclick="openActionDecision('${job.id}')" class="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10.5px] font-bold tracking-wider uppercase transition shadow-2xs cursor-pointer active:scale-95" title="Kerjakan / Action Job Request">
              ACTION
            </button>
            ${isAdmin ? `
              <button type="button" onclick="event.stopPropagation(); promptDeleteJob('${job.id}')" 
                title="Hapus Job Request (Khusus Admin)" 
                class="p-1 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer">
                <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path>
                </svg>
              </button>
            ` : ''}
          </div>
        `)}
      </td>
    `;
    tbody.appendChild(tr);
  });
}

function findJobById(jobId) {
  if (!jobId) return null;
  const cleanId = String(jobId);
  if (state.activeTab === 'completed') {
    const histFirst = state.jobHistory?.find(h => String(h.job_id) === cleanId || String(h.id) === cleanId || String(h.no_id) === cleanId);
    if (histFirst) {
      let histFotos = Array.isArray(histFirst.fotos) ? histFirst.fotos : [];
      if (histFotos.length === 0) {
        try {
          histFotos = JSON.parse(safeStorage.getItem('SE_JOB_FOTOS_' + cleanId) || '[]');
        } catch (e) { }
      }
      return {
        id: histFirst.job_id || histFirst.id,
        noLambung: histFirst.no_lambung,
        typeUnit: histFirst.type_unit,
        cat: histFirst.cat,
        tanggal: histFirst.tanggal_rencana || histFirst.tanggal_eksekusi,
        tanggal_rencana: histFirst.tanggal_rencana,
        tanggal_eksekusi: histFirst.tanggal_eksekusi,
        originalDate: histFirst.tanggal_rencana,
        shift: histFirst.shift_rencana,
        waktu: histFirst.waktu_rencana,
        cluster: histFirst.cluster,
        lokasi: histFirst.lokasi,
        armada: histFirst.armada_unit,
        ltUnit: histFirst.armada_unit,
        opt: histFirst.opt_name,
        mp1: histFirst.mp1,
        mp2: histFirst.mp2,
        tanggalRealisasi: histFirst.tanggal_eksekusi || histFirst.tanggal_rencana,
        jamStart: histFirst.jam_start,
        jamEnd: histFirst.jam_end,
        durasi: histFirst.durasi,
        hmStart: histFirst.hm_start || histFirst.hm_stop || (histFirst.snapshot_data ? (histFirst.snapshot_data.hmStart || histFirst.snapshot_data.hmStop || histFirst.snapshot_data.hm_start || histFirst.snapshot_data.hm_stop) : null),
        hmEnd: histFirst.hm_end || histFirst.hm_ready || (histFirst.snapshot_data ? (histFirst.snapshot_data.hmEnd || histFirst.snapshot_data.hmReady || histFirst.snapshot_data.hm_end || histFirst.snapshot_data.hm_ready) : null),
        hmStop: histFirst.hm_stop || histFirst.hm_start || (histFirst.snapshot_data ? (histFirst.snapshot_data.hmStop || histFirst.snapshot_data.hmStart) : null),
        hmReady: histFirst.hm_ready || histFirst.hm_end || (histFirst.snapshot_data ? (histFirst.snapshot_data.hmReady || histFirst.snapshot_data.hmEnd) : null),
        adaOperator: histFirst.ada_operator || (histFirst.snapshot_data ? (histFirst.snapshot_data.adaOperator || histFirst.snapshot_data.ada_operator) : 'Ya'),
        unitTurun: histFirst.unit_turun || (histFirst.snapshot_data ? (histFirst.snapshot_data.unitTurun || histFirst.snapshot_data.unit_turun) : 'Ya'),
        unitSwing: histFirst.unit_swing || (histFirst.snapshot_data ? (histFirst.snapshot_data.unitSwing || histFirst.snapshot_data.unit_swing) : 'Ya'),
        status: histFirst.status_final,
        keterangan: histFirst.keterangan,
        deskripsi: histFirst.deskripsi || histFirst.deskripsiAwal || (typeof isUnitReqJob === 'function' && isUnitReqJob(histFirst) ? (histFirst.requestedJob || histFirst.kondisi || (histFirst.status_final === 'SERVICE' ? 'Service / Maintenance' : 'Job Request Lapangan')) : ''),
        deskripsiAwal: histFirst.deskripsiAwal || histFirst.deskripsi || '',
        requestedJob: histFirst.requestedJob || histFirst.requested_job || (histFirst.status_final === 'SERVICE' ? 'Service / Maintenance' : ''),
        pemesan: histFirst.pemesan || histFirst.nama_pemesan || '',
        namaPemesan: histFirst.pemesan || histFirst.nama_pemesan || '',
        kondisi: histFirst.kondisi || (histFirst.status_final === 'SERVICE' ? 'SERVICE' : ''),
        serviceNotes: histFirst.serviceNotes || histFirst.service_notes || '',
        fotos: histFotos
      };
    }
  }
  const active = (
    state.lubetruckState?.jobs?.find(j => String(j.id) === cleanId) ||
    state.watertruckState?.jobs?.find(j => String(j.id) === cleanId) ||
    state.unscheduledLtJobs?.find(j => String(j.id) === cleanId) ||
    state.unscheduledWtJobs?.find(j => String(j.id) === cleanId)
  );
  if (active) return active;
  const hist = state.jobHistory?.find(h => String(h.job_id) === cleanId || String(h.id) === cleanId || String(h.no_id) === cleanId);
  if (hist) {
    let histFotos = Array.isArray(hist.fotos) ? hist.fotos : [];
    if (histFotos.length === 0) {
      try {
        histFotos = JSON.parse(safeStorage.getItem('SE_JOB_FOTOS_' + cleanId) || '[]');
      } catch (e) { }
    }
    return {
      id: hist.job_id || hist.id,
      noLambung: hist.no_lambung,
      typeUnit: hist.type_unit,
      cat: hist.cat,
      tanggal: hist.tanggal_rencana || hist.tanggal_eksekusi,
      tanggal_rencana: hist.tanggal_rencana,
      tanggal_eksekusi: hist.tanggal_eksekusi,
      originalDate: hist.tanggal_rencana,
      shift: hist.shift_rencana,
      waktu: hist.waktu_rencana,
      cluster: hist.cluster,
      lokasi: hist.lokasi,
      armada: hist.armada_unit,
      ltUnit: hist.armada_unit,
      opt: hist.opt_name,
      mp1: hist.mp1,
      mp2: hist.mp2,
      tanggalRealisasi: hist.tanggal_eksekusi || hist.tanggal_rencana,
      jamStart: hist.jam_start,
      jamEnd: hist.jam_end,
      durasi: hist.durasi,
      hmStart: hist.hm_start || hist.hm_stop || (hist.snapshot_data ? (hist.snapshot_data.hmStart || hist.snapshot_data.hmStop || hist.snapshot_data.hm_start || hist.snapshot_data.hm_stop) : null),
      hmEnd: hist.hm_end || hist.hm_ready || (hist.snapshot_data ? (hist.snapshot_data.hmEnd || hist.snapshot_data.hmReady || hist.snapshot_data.hm_end || hist.snapshot_data.hm_ready) : null),
      hmStop: hist.hm_stop || hist.hm_start || (hist.snapshot_data ? (hist.snapshot_data.hmStop || hist.snapshot_data.hmStart) : null),
      hmReady: hist.hm_ready || hist.hm_end || (hist.snapshot_data ? (hist.snapshot_data.hmReady || hist.snapshot_data.hmEnd) : null),
      adaOperator: hist.ada_operator || (hist.snapshot_data ? (hist.snapshot_data.adaOperator || hist.snapshot_data.ada_operator) : 'Ya'),
      unitTurun: hist.unit_turun || (hist.snapshot_data ? (hist.snapshot_data.unitTurun || hist.snapshot_data.unit_turun) : 'Ya'),
      unitSwing: hist.unit_swing || (hist.snapshot_data ? (hist.snapshot_data.unitSwing || hist.snapshot_data.unit_swing) : 'Ya'),
      status: hist.status_final,
      keterangan: hist.keterangan,
      deskripsi: hist.deskripsi || hist.deskripsiAwal || (typeof isUnitReqJob === 'function' && isUnitReqJob(hist) ? (hist.requestedJob || hist.kondisi || (hist.status_final === 'SERVICE' ? 'Service / Maintenance' : 'Job Request Lapangan')) : ''),
      deskripsiAwal: hist.deskripsiAwal || hist.deskripsi || '',
      requestedJob: hist.requestedJob || hist.requested_job || (hist.status_final === 'SERVICE' ? 'Service / Maintenance' : ''),
      pemesan: hist.pemesan || hist.nama_pemesan || '',
      namaPemesan: hist.pemesan || hist.nama_pemesan || '',
      kondisi: hist.kondisi || (hist.status_final === 'SERVICE' ? 'SERVICE' : ''),
      serviceNotes: hist.serviceNotes || hist.service_notes || '',
      fotos: histFotos
    };
  }
  return null;
}

function isExecutiveDashboardRole(role) {
  const r = String(role || '').toLowerCase().trim();
  return ['admin', 'basecontrol', 'base_control', 'bsc', 'track', 'tim_track'].includes(r);
}
window.isExecutiveDashboardRole = isExecutiveDashboardRole;

function refreshActiveTable() {
  if (state.activeTab === 'lt-schedule') renderLtScheduleTable();
  else if (state.activeTab === 'wt-schedule') renderWtScheduleTable();
  else if (state.activeTab === 'lt-unschedule') renderLtUnscheduleTable();
  else if (state.activeTab === 'wt-unschedule') renderWtUnscheduleTable();
  else if (state.activeTab === 'job-requests') renderAdminJobRequests();
  else if (state.activeTab === 'completed') renderCompletedTable();
  else if (state.activeTab === 'pica') renderPicaTable();
  else if (state.activeTab === 'air-cleaner-monitor') renderAirCleanerMonitorTable();
  else if (state.activeTab === 'mp-kontak-pro') renderMpKontakProTable();
  else if (state.activeTab === 'master-data') {
    if (state.masterActiveSection === 'operators') renderMasterOperatorsTable();
    else if (state.masterActiveSection === 'units') renderMasterUnitsTable();
    else if (state.masterActiveSection === 'armada') renderMasterArmadaTable();
    else if (state.masterActiveSection === 'accounts') renderMasterAccountsTable();
    else if (state.masterActiveSection === 'roster') renderDatabaseRosterTable();
  }
  else if (state.activeTab === 'more') renderFullMoreMenu();
  else if (state.activeTab === 'dashboard') {
    if (isExecutiveDashboardRole(state.currentUser?.role)) refreshDashboardData();
    else renderManpowerDashboard();
  }
}

function handleMpProfilePhotoUpload(event) {
  const file = event.target.files && event.target.files[0];
  if (!file) return;
  const user = state.currentUser;
  if (!user) return;

  const reader = new FileReader();
  reader.onload = function (e) {
    const img = new Image();
    img.onload = function () {
      const canvas = document.createElement('canvas');
      const size = 300;
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      const minDim = Math.min(img.width, img.height);
      const sx = (img.width - minDim) / 2;
      const sy = (img.height - minDim) / 2;
      ctx.drawImage(img, sx, sy, minDim, minDim, 0, 0, size, size);
      const photoDataUrl = canvas.toDataURL('image/jpeg', 0.85);

      // Simpan murni di local cache pengguna
      safeStorage.setItem('SE_MP_AVATAR_' + user.nrp, photoDataUrl);

      const avatarImg = document.getElementById('mp-profile-avatar-img');
      const initialsSpan = document.getElementById('mp-profile-initials');
      if (avatarImg) {
        avatarImg.src = photoDataUrl;
        avatarImg.classList.remove('hidden');
      }
      if (initialsSpan) {
        initialsSpan.classList.add('hidden');
      }
      showToast('Foto profil berhasil diperbarui di cache lokal!', 'success');
    };
    img.src = e.target.result;
  };
  reader.readAsDataURL(file);
}

function handleMpCardBgUpload(event) {
  const file = event.target.files && event.target.files[0];
  if (!file) return;
  const user = state.currentUser;
  if (!user) return;

  const reader = new FileReader();
  reader.onload = function (e) {
    const img = new Image();
    img.onload = function () {
      const canvas = document.createElement('canvas');
      const maxDim = 900;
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
      const bgDataUrl = canvas.toDataURL('image/jpeg', 0.82);

      // Simpan murni di local cache pengguna
      safeStorage.setItem('SE_MP_CARD_BG_' + user.nrp, bgDataUrl);

      const coverImg = document.getElementById('mp-card-cover-img');
      const coverOverlay = document.getElementById('mp-card-cover-overlay');
      if (coverImg) {
        coverImg.src = bgDataUrl;
        coverImg.classList.remove('hidden');
      }
      if (coverOverlay) {
        coverOverlay.classList.remove('hidden');
      }
      applyMpCardTheme(true);
      showToast('Background kartu profil berhasil diperbarui di cache lokal!', 'success');
    };
    img.src = e.target.result;
  };
  reader.readAsDataURL(file);
}

function applyMpCardTheme(hasBg) {
  const nameEl = document.getElementById('mp-profile-name');
  const roleEl = document.getElementById('mp-profile-role');
  const locEl = document.getElementById('mp-profile-location');
  const locIcon = document.getElementById('mp-profile-loc-icon');
  const nrpEl = document.getElementById('mp-profile-nrp');

  if (hasBg) {
    if (nameEl) {
      nameEl.classList.remove('text-slate-900');
      nameEl.classList.add('text-white', 'drop-shadow-md');
    }
    if (roleEl) {
      roleEl.classList.remove('text-slate-700');
      roleEl.classList.add('text-slate-100', 'drop-shadow-md');
    }
    if (locEl) {
      locEl.classList.remove('text-slate-600');
      locEl.classList.add('text-slate-200', 'drop-shadow-md');
    }
    if (locIcon) {
      locIcon.classList.remove('text-slate-400');
      locIcon.classList.add('text-slate-300');
    }
    if (nrpEl) {
      nrpEl.className = 'mt-2.5 font-mono text-[14px] sm:text-[15px] font-black text-white bg-black/60 px-4 py-1.5 rounded-xl border border-white/30 shadow-md backdrop-blur-xs';
    }
  } else {
    if (nameEl) {
      nameEl.classList.add('text-slate-900');
      nameEl.classList.remove('text-white', 'drop-shadow-md');
    }
    if (roleEl) {
      roleEl.classList.add('text-slate-700');
      roleEl.classList.remove('text-slate-100', 'drop-shadow-md');
    }
    if (locEl) {
      locEl.classList.add('text-slate-600');
      locEl.classList.remove('text-slate-200', 'drop-shadow-md');
    }
    if (locIcon) {
      locIcon.classList.add('text-slate-400');
      locIcon.classList.remove('text-slate-300');
    }
    if (nrpEl) {
      nrpEl.className = 'mt-2.5 font-mono text-[14px] sm:text-[15px] font-black text-slate-800 bg-white/90 px-4 py-1.5 rounded-xl border border-slate-300 shadow-xs';
    }
  }
}

function renderManpowerDashboard() {
  const user = state.currentUser;
  if (!user) return;

  const isWt = Boolean(
    user.role === 'mp_wt' ||
    user.role === 'washingman' ||
    String(user.jabatan || '').toLowerCase().includes('wash') ||
    String(user.jabatan || '').toLowerCase().includes('cuci')
  );
  const today = getEffectiveTodayString();
  ensureJobsForDate(today);
  if (typeof ensureRosterForDate === 'function') {
    ensureRosterForDate(today).then(hasNew => {
      if (hasNew) renderManpowerDashboard();
    });
  }

  // 1. Resolve Profile Information & Custom Photos dari Cache Lokal
  const profileName = document.getElementById('mp-profile-name');
  const profileRole = document.getElementById('mp-profile-role');
  const profileLocation = document.getElementById('mp-profile-location');
  const profileNrp = document.getElementById('mp-profile-nrp');
  const profileAvatar = document.getElementById('mp-profile-avatar');
  const avatarImg = document.getElementById('mp-profile-avatar-img');
  const initialsSpan = document.getElementById('mp-profile-initials');
  const coverImg = document.getElementById('mp-card-cover-img');
  const coverOverlay = document.getElementById('mp-card-cover-overlay');

  if (profileName) profileName.textContent = user.nama || 'Personil Lapangan';
  if (profileRole) profileRole.textContent = user.jabatan || (isWt ? 'Washingman' : 'Oilman');
  if (profileNrp) profileNrp.textContent = `NRP: ${user.nrp || '-'}`;

  // Inisialisasi inisial nama
  const initials = (user.nama || 'MP').split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();
  if (initialsSpan) initialsSpan.textContent = initials;

  // Muat foto profil kustom dari cache lokal jika pernah diunggah
  const savedAvatar = safeStorage.getItem('SE_MP_AVATAR_' + user.nrp);
  if (savedAvatar && avatarImg) {
    avatarImg.src = savedAvatar;
    avatarImg.classList.remove('hidden');
    if (initialsSpan) initialsSpan.classList.add('hidden');
  } else if (avatarImg) {
    avatarImg.classList.add('hidden');
    if (initialsSpan) initialsSpan.classList.remove('hidden');
  }

  // Muat background kartu kustom full dari cache lokal jika pernah diunggah
  const savedCardBg = safeStorage.getItem('SE_MP_CARD_BG_' + user.nrp);
  if (savedCardBg && coverImg) {
    coverImg.src = savedCardBg;
    coverImg.classList.remove('hidden');
    if (coverOverlay) coverOverlay.classList.remove('hidden');
    applyMpCardTheme(true);
  } else if (coverImg) {
    coverImg.classList.add('hidden');
    if (coverOverlay) coverOverlay.classList.add('hidden');
    applyMpCardTheme(false);
  }

  // 2. OTOMATIS RESOLVE SHIFT, CLUSTER, & ARMADA DARI ROSTER / KODE SHIFT MP
  // (Permintaan Pengguna: Filter manual dihilangkan, data otomatis mengambil dari code shift atau roster MP)
  // Cari roster personil hari ini terlebih dahulu (targetDate = today)
  const targetRosterDate = today;
  const normTargetDate = (typeof normalizeDateStr === 'function') ? normalizeDateStr(targetRosterDate) : targetRosterDate;
  const uNrp = String(user.nrp || user.nik || '').trim();
  const uNama = String(user.nama || '').trim().toLowerCase();

  // SINKRONISASI MUTLAK DENGAN DATA MASTER & SUPABASE: Cari berdasarkan NRP unik pegawai
  let allUserRosters = [];
  if (uNrp) {
    allUserRosters = (state.masterRoster || []).filter(r => {
      const rNrp = String(r.nrp || '').trim();
      const rNik = String(r.nik || '').trim();
      return (rNrp === uNrp || rNik === uNrp);
    });
  }
  // Fallback ke pencocokan nama fleksibel (mengabaikan suffix TIA/PPA dsb)
  if (allUserRosters.length === 0 && uNama) {
    allUserRosters = (state.masterRoster || []).filter(r => {
      return (typeof isSamePersonName === 'function') ? isSamePersonName(r.nama, uNama) : (String(r.nama || '').trim().toLowerCase() === uNama);
    });
  }

  const hasTodayUserRoster = allUserRosters.some(r => {
    const rDate = (typeof normalizeDateStr === 'function') ? normalizeDateStr(r.tanggal) : r.tanggal;
    return rDate === normTargetDate || r.tanggal === targetRosterDate;
  });

  // Jika personil belum ada data roster HARI INI di memory cache lokal, langsung tarik dari Cloud Supabase secara instan
  if (!hasTodayUserRoster && uNrp && state.supabaseClient && !state._isFetchingUserRoster) {
    state._isFetchingUserRoster = true;
    state.supabaseClient
      .from('master_roster')
      .select(SUPABASE_ROSTER_COLS)
      .eq('nrp', uNrp)
      .then(({ data, error }) => {
        state._isFetchingUserRoster = false;
        if (!error && Array.isArray(data) && data.length > 0) {
          const opMap = {};
          if (Array.isArray(state.masterOperators)) {
            state.masterOperators.forEach(o => { if (o.nrp) opMap[String(o.nrp).trim()] = o; });
          }
          const mapped = data.map((r, idx) => {
            const opInfo = opMap[String(r.nrp).trim()] || {};
            const baseUnit = r.unit || opInfo.unit || '-';
            let unitEfektif = r.unit_efektif || baseUnit;
            const shiftCode = String(r.kode_shift || r.shift_code || 'DWS').trim();
            const matchSpare = shiftCode.match(/^[DN](\d{2,5})$/i);
            if (matchSpare) {
              const resolvedUnit = resolveArmadaFromShiftCode(shiftCode, baseUnit, r.jenis || r.tipe_karyawan);
              if (resolvedUnit && resolvedUnit !== '-') {
                unitEfektif = resolvedUnit;
              }
            } else if (unitEfektif === 'LT2520') {
              unitEfektif = 'WT2520';
            }
            const shiftNum = r.shift || ((shiftCode.toUpperCase().startsWith('N')) ? 2 : 1);
            return {
              id: r.id || ('ROSTER-USER-' + idx),
              jenis: r.jenis || r.tipe_karyawan || 'OM',
              nrp: r.nrp,
              nik: r.nik || r.nrp,
              nama: r.nama || opInfo.nama || '-',
              unit: baseUnit,
              unitEfektif: unitEfektif,
              cluster: opInfo.cluster || 'Selatan',
              periode: r.periode,
              tanggal: r.tanggal,
              shift: shiftNum,
              kodeShift: shiftCode,
              isSpare: r.is_spare !== undefined ? Boolean(r.is_spare) : !!matchSpare
            };
          });
          state.masterRoster = (state.masterRoster || []).filter(r => String(r.nrp).trim() !== uNrp && String(r.nik).trim() !== uNrp).concat(mapped);
          if (typeof saveMasterRosterToCache === 'function') {
            saveMasterRosterToCache(state.masterRoster);
          }
          renderManpowerDashboard();
          if (typeof ensureRosterForDate === 'function') {
            ensureRosterForDate(targetRosterDate);
          }
        }
      })
      .catch(() => { state._isFetchingUserRoster = false; });
  }

  const userRosterToday = allUserRosters.find(r => {
    const rDate = (typeof normalizeDateStr === 'function') ? normalizeDateStr(r.tanggal) : r.tanggal;
    return rDate === normTargetDate || r.tanggal === targetRosterDate;
  });
  const userRoster = userRosterToday || null;

  let currentShiftNum = 1;
  let currentShiftCode = 'DWS';

  const targetRoster = userRosterToday || userRoster;
  if (targetRoster && targetRoster.kodeShift) {
    const ks = String(targetRoster.kodeShift).trim().toUpperCase();
    if (ks.includes('DWS') || ks.startsWith('D')) {
      currentShiftNum = 1;
      currentShiftCode = 'DWS';
    } else if (ks.includes('NWS') || ks.startsWith('N')) {
      currentShiftNum = 2;
      currentShiftCode = 'NWS';
    } else if (targetRoster.shift) {
      currentShiftNum = Number(targetRoster.shift);
      currentShiftCode = (currentShiftNum === 1) ? 'DWS' : 'NWS';
    }
  } else if (targetRoster && targetRoster.shift) {
    currentShiftNum = Number(targetRoster.shift);
    currentShiftCode = (currentShiftNum === 1) ? 'DWS' : 'NWS';
  } else {
    const liveShift = getCurrentShiftAndWeekInfo();
    currentShiftNum = liveShift.shiftNumber;
    currentShiftCode = liveShift.shiftCode;
  }

  // Tentukan unit penugasan personil (Washingman & Oilman)
  let assignedUnit = '-';
  let userCluster = '-';

  if (userRosterToday) {
    const validArmada = (typeof extractValidArmadaFromRoster === 'function')
      ? extractValidArmadaFromRoster(userRosterToday)
      : null;
    if (validArmada) {
      assignedUnit = validArmada;
      userCluster = getArmadaRegisteredCluster(validArmada) || (userRosterToday.cluster ? getParentCluster(userRosterToday.cluster) : (isWt ? 'Tengah' : 'Selatan'));
    } else {
      // Status personil di roster hari ini adalah SPARE / DPU / tanpa armada:
      // ATURAN MUTLAK: DILARANG KERAS MENGAMBIL ARMADA DARI TANGGAL KEMARIN / LAINNYA!
      assignedUnit = '-';
      userCluster = '-';
    }
  } else {
    // Personil tidak memiliki settingan roster untuk hari ini:
    // Cukup beri strip '-' agar tidak salah jadwal/roster
    assignedUnit = '-';
    userCluster = '-';
  }

  const crew = (assignedUnit && assignedUnit !== '-' && !assignedUnit.startsWith('--'))
    ? getPersonnelForArmada(assignedUnit, userCluster, currentShiftNum, today)
    : { opt: '-', mp1: '-', mp2: '-' };

  const infoUnit = document.getElementById('mp-info-unit');
  const infoOpt = document.getElementById('mp-info-opt');
  const infoPartner = document.getElementById('mp-info-partner');

  if (infoUnit) infoUnit.textContent = assignedUnit;
  if (infoOpt) {
    infoOpt.textContent = crew.opt;
    infoOpt.title = infoOpt.textContent;
  }
  if (infoPartner) {
    let partnerName = crew.mp2;
    const isCurrentMp = (name) => { if (!name || name === '-') return false; const n1 = String(name).trim().toLowerCase(); const n2 = String(user.nama || '').trim().toLowerCase(); return n1 === n2 || (n2.length >= 4 && (n1.includes(n2) || n2.includes(n1))); }; if (partnerName === '-' || isCurrentMp(partnerName)) {
      partnerName = (!isCurrentMp(crew.mp1) && crew.mp1 !== '-') ? crew.mp1 : '-';
    }
    infoPartner.textContent = partnerName;
    infoPartner.title = partnerName;
  }
  if (profileLocation) {
    if (userCluster && userCluster !== '-') {
      profileLocation.textContent = `Shift ${currentShiftNum} (${currentShiftCode}) • KGU ${userCluster}`;
    } else {
      // Jika spare murni / tanpa kluster, cukup beri strip '-' sesuai instruksi pengguna
      profileLocation.textContent = `Shift ${currentShiftNum} (${currentShiftCode}) • -`;
    }
  }
  if (profileRole) {
    const isAssignedWt = String(assignedUnit || '').toUpperCase().startsWith('WT');
    profileRole.textContent = user.jabatan || (isWt || isAssignedWt ? 'Washingman' : 'Oilman');
  }

  const normToday = normalizeDateStr(today);
  const topUpTargetDate = (!isWt && typeof getTopUpOilOilmanTargetDate === 'function')
    ? normalizeDateStr(getTopUpOilOilmanTargetDate(today))
    : normToday;

  // 3. Perhitungan Pencapaian Kluster MP (Menggabungkan Riwayat Selesai + Schedule Belum Ter-progres)
  // Lazy-load Riwayat Selesai HANYA untuk tabel role terkait (LT/WT), tanpa force=true berulang & tanpa kolom fotos
  const mpScope = isWt ? 'wt' : 'lt';
  const mpHistStartObj = new Date(normToday + 'T00:00:00');
  mpHistStartObj.setDate(mpHistStartObj.getDate() - 7);
  const mpHistStartStr = `${mpHistStartObj.getFullYear()}-${String(mpHistStartObj.getMonth() + 1).padStart(2, '0')}-${String(mpHistStartObj.getDate()).padStart(2, '0')}`;
  const mpHistEndStr = (topUpTargetDate && topUpTargetDate > normToday) ? topUpTargetDate : normToday;
  const isMpHistCovered = (typeof window.isHistoryRangeCovered === 'function')
    ? window.isHistoryRangeCovered(mpHistStartStr, mpHistEndStr, mpScope)
    : Boolean(isWt ? window._hasLoadedJobHistoryWt : window._hasLoadedJobHistoryLt);
  const mpHistOnCooldown = Boolean(window._mpLastHistFetchTs && (Date.now() - window._mpLastHistFetchTs < 30000));
  if (!isMpHistCovered && !mpHistOnCooldown && state.supabaseClient && !window._mpHistoryAutoLoading && typeof loadJobHistoryFromSupabase === 'function') {
    window._mpHistoryAutoLoading = true;
    window._mpLastHistFetchTs = Date.now();
    window._mpHistAttemptedFailed = false;
    loadJobHistoryFromSupabase(false, mpHistStartStr, mpHistEndStr, { scope: mpScope }).catch(() => {
      window._mpHistAttemptedFailed = true;
    }).finally(() => {
      window._mpHistoryAutoLoading = false;
      const mpOk = (typeof window.isHistoryRangeCovered === 'function')
        ? window.isHistoryRangeCovered(mpHistStartStr, mpHistEndStr, mpScope)
        : !window._lastHistoryFetchFailed;
      if (!mpOk) window._mpHistAttemptedFailed = true;
      renderManpowerDashboard();
    });
  }

  if (!isWt && topUpTargetDate && topUpTargetDate !== normToday && state.supabaseClient && !window.globalDataCache?.loadedDates?.has(topUpTargetDate) && !window._mpTopUpDateLoading && typeof ensureJobsForDate === 'function') {
    window._mpTopUpDateLoading = true;
    ensureJobsForDate(topUpTargetDate, true).finally(() => {
      window._mpTopUpDateLoading = false;
      renderManpowerDashboard();
    });
  }

  // Rentang hot-window 14 hari terakhir untuk jadwal outstanding tanggal sebelumnya
  const minDateObj = new Date(normToday + 'T00:00:00');
  minDateObj.setDate(minDateObj.getDate() - 14);
  const minDateStr = `${minDateObj.getFullYear()}-${String(minDateObj.getMonth() + 1).padStart(2, '0')}-${String(minDateObj.getDate()).padStart(2, '0')}`;
  const curMiningWeek = (typeof getMiningWeekRange === 'function')
    ? getMiningWeekRange(new Date(normToday + 'T00:00:00'))
    : { startDate: minDateStr, endDate: normToday };

  const resolveMpJobCat = (j) => {
    const rawCat = String(j?.cat || j?.category || '').toLowerCase().trim();
    const rawId = String(j?.id || j?.job_id || j?.noId || j?.no_id || '').toUpperCase().trim();
    if (isWt) {
      // Utamakan membaca No ID (WT-WNC vs WT-WSC)
      if (rawId.startsWith('WT-WNC') || rawId.includes('-WNC-')) return 'non_coal';
      if (rawId.startsWith('WT-WSC') || rawId.includes('-WSC-')) {
        const clUpper = String(j?.cluster || '').toUpperCase();
        const locUpper = String(j?.lokasi || '').toUpperCase();
        return (rawCat === 'rom' || clUpper.includes('ROM') || locUpper.includes('ROM')) ? 'rom' : 'coal';
      }
      if (rawCat === 'non_coal' || rawCat === 'noncoal') return 'non_coal';
      if (rawCat === 'rom' || rawId.includes('-ROM-')) return 'rom';
      const clUpper = String(j?.cluster || '').toUpperCase();
      const locUpper = String(j?.lokasi || '').toUpperCase();
      if (clUpper.includes('ROM') || locUpper.includes('ROM')) return 'rom';
      return 'coal';
    } else {
      if (rawId.startsWith('LT-CAC') || rawId.includes('-CAC-') || rawCat === 'aircleaner' || rawCat === 'air_cleaner' || rawCat === 'cac') return 'aircleaner';
      if (rawId.startsWith('LT-TUO') || rawId.includes('-TUO-') || rawCat === 'topup' || rawCat === 'top_up' || rawCat === 'top up oil' || rawCat === 'tuo' || (typeof isTopUpJobRecord === 'function' && isTopUpJobRecord(j))) return 'topup';
      if (rawCat === 'digger' || rawCat === 'big' || rawCat === 'big_digger' || rawId.includes('-BIG-')) return 'digger';
      return 'small';
    }
  };

  const resolveMpJobRound = (j) => {
    if (typeof getJobWashingRound === 'function') return getJobWashingRound(j);
    const rawId = String(j?.id || j?.job_id || j?.noId || j?.no_id || '').toUpperCase();
    if (rawId.includes('-W2')) return 2;
    return parseInt(j?.washingRound || j?.washing_round || 1, 10) || 1;
  };

  const getMpCatLabel = (catKey, roundNum) => {
    if (catKey === 'coal') return roundNum === 2 ? 'Washing Coal ke 2' : 'Washing Coal ke 1';
    if (catKey === 'rom') return roundNum === 2 ? 'Washing ROM ke 2' : 'Washing ROM';
    if (catKey === 'non_coal') return 'Washing Non-Coal';
    if (catKey === 'small') return 'Small Track';
    if (catKey === 'digger') return 'Greasing Big Digger';
    if (catKey === 'aircleaner') return 'Clean Air Cleaner';
    if (catKey === 'topup') return 'Top Up Oil';
    return catKey || 'Schedule';
  };

  const isJobInMpScope = (j) => {
    if (!j) return false;
    if (assignedUnit === '-' && userCluster === '-') return false;
    const jId = String(j.id || j.job_id || j.noId || j.no_id || '').toUpperCase().trim();
    const isReq = (typeof isJobAnOrderRequest === 'function')
      ? isJobAnOrderRequest(j)
      : (jId.includes('-REQ-') || jId.startsWith('UNS') || String(j.cat || '').toLowerCase() === 'unscheduled' || String(j.job_type || '').toLowerCase().startsWith('unsch'));
    if (isReq) return false;

    const jobIsWt = (typeof isJobWaterTruck === 'function')
      ? isJobWaterTruck(j)
      : Boolean(jId.startsWith('WT') || ['coal', 'rom', 'non_coal', 'noncoal'].includes(String(j.cat || '').toLowerCase()));
    if (Boolean(isWt) !== Boolean(jobIsWt)) return false;

    const uLambung = String(j.noLambung || j.no_lambung || '').trim().toUpperCase();
    let jCluster = String(j.cluster || '').trim();
    if ((!jCluster || jCluster === '-') && uLambung && Array.isArray(state.masterUnits)) {
      const mu = state.masterUnits.find(u => String(u.lambung || '').trim().toUpperCase() === uLambung);
      if (mu && mu.cluster) jCluster = mu.cluster;
    }

    const jClusterParent = getParentCluster(jCluster || '').toLowerCase();
    const uClusterLower = String(userCluster || '').toLowerCase();
    const matchCluster = (userCluster && userCluster !== '-') && (
      (jClusterParent === uClusterLower) ||
      (jCluster.toLowerCase() === uClusterLower) ||
      (isClusterMatchFilter(jCluster, userCluster)) ||
      (uClusterLower === 'rom' && resolveMpJobCat(j) === 'rom')
    );

    const cleanAssigned = (assignedUnit && assignedUnit !== '-') ? assignedUnit.trim().toUpperCase() : '';
    const jArmada = String(j.armada || j.armada_unit || j.armadaUnit || j.unitWt || j.wtUnit || j.ltUnit || '').trim().toUpperCase();
    const matchArmada = Boolean(cleanAssigned && (jArmada === cleanAssigned || (cleanAssigned === 'WT2620' && resolveMpJobCat(j) === 'rom')));

    return matchCluster || matchArmada;
  };

  const makeMpSlotKey = (catKey, roundNum, dateStr, shiftNum, unitStr) => {
    const isShiftBased = (catKey === 'coal' || catKey === 'rom' || catKey === 'small');
    const sKey = isShiftBased ? String(shiftNum || 1) : 'ALL';
    const rKey = (catKey === 'coal' || catKey === 'rom') ? String(roundNum || 1) : '1';
    return `${catKey}|${rKey}|${dateStr}|${sKey}|${String(unitStr || '').trim().toUpperCase()}`;
  };

  // A. Kumpulkan seluruh jadwal aktif dari state & globalDataCache
  const activePoolMap = new Map();
  const stateJobsList = isWt ? (state.watertruckState?.jobs || []) : (state.lubetruckState?.jobs || []);
  stateJobsList.forEach(j => {
    if (j && j.id) activePoolMap.set(String(j.id), j);
  });
  if (window.globalDataCache?.jobs) {
    window.globalDataCache.jobs.forEach((j, id) => {
      if (j && !activePoolMap.has(String(id))) {
        activePoolMap.set(String(id), j);
      }
    });
  }

  // B. Kumpulkan data yang SUDAH DI-ACTION dari Riwayat Selesai (state.jobHistory) + state aktif yang sudah di-action
  const doneAchMap = new Map();
  const nonAchMap = new Map();
  const closedSlotKeys = new Set();
  const closedBaseIds = new Set();

  const historyPool = Array.isArray(state.jobHistory) ? state.jobHistory : [];
  // Tandai seluruh jadwal yang sudah selesai secara global di Riwayat Selesai agar tidak muncul ganda di Antrean
  historyPool.forEach(h => {
    if (!h) return;
    const hFinal = String(h.status_final || h.status || '').toUpperCase().trim();
    const isRealDone = ['ACHIEVED', 'ACH', 'DONE', 'SERVICE', 'BREAKDOWN', 'BD', 'PARKIR'].includes(hFinal) || Boolean(h.is_achieved);
    const isNonAchHist = ['NON_ACH', 'NON-ACH', 'CANCEL', 'CANCELLED', 'PENDING'].includes(hFinal);
    if (!isRealDone && !isNonAchHist) return;

    const hId = String(h.id || h.job_id || '').trim();
    const hBaseId = (typeof stripHistoryTimeSuffix === 'function') ? stripHistoryTimeSuffix(hId) : hId.replace(/-\d{4}$/, '');
    if (isRealDone && hBaseId) closedBaseIds.add(hBaseId);
  });

  const registerActionedRecord = (rec) => {
    if (!isJobInMpScope(rec)) return;
    const catKey = resolveMpJobCat(rec);
    const roundNum = resolveMpJobRound(rec);
    const unitStr = String(rec.noLambung || rec.no_lambung || '').trim().toUpperCase();
    if (!unitStr) return;

    const planDate = normalizeDateStr(rec.tanggal_rencana || rec.tanggal || normToday);
    const execDate = normalizeDateStr(rec.tanggal_eksekusi || rec.tanggalRealisasi || planDate || normToday);
    const planShift = (typeof getCompletedJobPlannedShift === 'function')
      ? getCompletedJobPlannedShift(rec)
      : ((typeof extractShiftFromJob === 'function') ? extractShiftFromJob(rec) : (parseInt(rec.shift_rencana || rec.shift || 1, 10) || 1));
    const execShift = parseInt(rec.shift_eksekusi || rec.executedShift || planShift || 1, 10) || 1;

    // Filter apakah record Riwayat Selesai ini termasuk dalam capaian shift / hari aktif kluster ini
    let inCurrentScope = false;
    if (catKey === 'coal' || catKey === 'rom') {
      inCurrentScope = (planDate === normToday && Number(planShift) === Number(currentShiftNum));
    } else if (catKey === 'small') {
      inCurrentScope = (planDate === normToday && Number(planShift) === Number(currentShiftNum)) ||
        (execDate === normToday && Number(execShift) === Number(currentShiftNum) && planDate >= minDateStr);
    } else if (catKey === 'digger' || catKey === 'aircleaner') {
      inCurrentScope = (planDate === normToday) || (execDate === normToday && planDate >= minDateStr);
    } else if (catKey === 'topup') {
      inCurrentScope = (planDate === normToday || planDate === topUpTargetDate) || (execDate === normToday && planDate >= minDateStr);
    } else if (catKey === 'non_coal') {
      // Skema Pengguna: SCH Non-Coal tetap pada tanggal aslinya tanpa digabung lintas tanggal
      inCurrentScope = (planDate === normToday);
    }

    if (!inCurrentScope) return;

    const rawFinal = String(rec.status_final || rec.status || '').toUpperCase().trim();
    const isAch = ['ACHIEVED', 'ACH', 'DONE', 'SERVICE', 'BREAKDOWN', 'BD', 'PARKIR'].includes(rawFinal) ||
      Boolean(rec.is_achieved) ||
      (typeof window.isAchLikeStatus === 'function' && window.isAchLikeStatus(rec));
    const isNonAch = !isAch && (['NON_ACH', 'NON-ACH', 'CANCEL', 'CANCELLED', 'PENDING'].includes(rawFinal) || String(rec.status || '').toLowerCase() === 'non_ach');

    if (!isAch && !isNonAch) return;

    const slotKey = makeMpSlotKey(catKey, roundNum, planDate, planShift, unitStr);
    const recId = String(rec.id || rec.job_id || '').trim();
    const baseId = (typeof stripHistoryTimeSuffix === 'function') ? stripHistoryTimeSuffix(recId) : recId.replace(/-\d{4}$/, '');
    if (baseId) closedBaseIds.add(baseId);
    closedSlotKeys.add(slotKey);

    const normalizedItem = {
      ...rec,
      noLambung: unitStr,
      cat: catKey,
      washingRound: roundNum,
      tanggal: planDate,
      shift: planShift,
      _isAch: isAch
    };

    if (isAch) {
      doneAchMap.set(slotKey, normalizedItem);
      nonAchMap.delete(slotKey);
    } else if (!doneAchMap.has(slotKey)) {
      nonAchMap.set(slotKey, normalizedItem);
    }
  };

  historyPool.forEach(registerActionedRecord);
  activePoolMap.forEach(j => {
    const s = String(j.status || '').toLowerCase().trim();
    if (['ach', 'achieved', 'done', 'service', 'bd', 'breakdown', 'parkir', 'non_ach', 'non-ach'].includes(s)) {
      registerActionedRecord(j);
    }
  });

  // C. Kumpulkan daftar Schedule yang BELUM DIKERJAKAN / OUTSTANDING (pendingJobs)
  // Aturan Pengguna:
  // - Tampilkan semua job yang belum dikerjakan / outstanding di menu Schedule tanggal hari ini maupun tanggal kemarin-kemarinnya (misal Non-Coal, Big Digger, Air Cleaner, Top Up Oil, Small Track).
  // - Khusus Washing Coal (dan ROM) hanya menampilkan tanggal hari ini pada shift yang aktif saja.
  const pendingMap = new Map();
  activePoolMap.forEach(j => {
    if (!isJobInMpScope(j)) return;
    const s = String(j.status || '').toLowerCase().trim();
    if (['ach', 'achieved', 'done', 'service', 'bd', 'breakdown', 'parkir', 'non_ach', 'non-ach', 'cancel', 'cancelled'].includes(s)) return;
    if (j.status_final !== undefined && j.status_final !== null && String(j.status_final).trim() !== '') return;

    const cleanId = String(j.id || '').trim();
    const baseId = (typeof stripHistoryTimeSuffix === 'function') ? stripHistoryTimeSuffix(cleanId) : cleanId.replace(/-\d{4}$/, '');
    if (closedBaseIds.has(cleanId) || closedBaseIds.has(baseId)) return;
    if (typeof isJobAlreadyClosedInHistory === 'function' && isJobAlreadyClosedInHistory(j, state.jobHistory)) return;

    const catKey = resolveMpJobCat(j);
    const roundNum = resolveMpJobRound(j);
    const jDate = normalizeDateStr(j.tanggal || normToday);
    const jShift = (typeof extractShiftFromJob === 'function') ? extractShiftFromJob(j) : (parseInt(j.shift || 1, 10) || 1);
    const unitStr = String(j.noLambung || j.no_lambung || '').trim().toUpperCase();
    if (!unitStr) return;

    let matchDateAndShift = false;
    if (catKey === 'coal' || catKey === 'rom') {
      // Washing Coal & ROM: HANYA menampilkan tanggal hari ini pada shift yang aktif saja
      matchDateAndShift = (jDate === normToday && Number(jShift) === Number(currentShiftNum));
    } else if (catKey === 'small') {
      // Small Track: Tanggal hari ini pada shift aktif + tanggal kemarin yang belum dikerjakan (outstanding)
      if (jDate === normToday) {
        matchDateAndShift = (Number(jShift) === Number(currentShiftNum));
      } else if (jDate >= minDateStr && jDate < normToday) {
        matchDateAndShift = true;
      }
    } else if (catKey === 'topup') {
      // Top Up Oil: Sistem Hari (termasuk H+1 untuk Shift 2) + tanggal kemarin yang belum dikerjakan
      const maxTopUpDate = topUpTargetDate > normToday ? topUpTargetDate : normToday;
      matchDateAndShift = (jDate >= minDateStr && jDate <= maxTopUpDate);
    } else if (catKey === 'non_coal') {
      // Skema Pengguna: SCH Non-Coal tetap outstanding di tanggal aslinya tanpa menumpuk di tanggal selanjutnya
      // (informasi tanggal yang belum dikerjakan ditampilkan melalui banner informasi tanggal)
      matchDateAndShift = (jDate === normToday);
    } else {
      // Greasing Big Digger, Clean Air Cleaner: Sistem Hari
      matchDateAndShift = (jDate === normToday);
    }

    if (!matchDateAndShift) return;

    const slotKey = makeMpSlotKey(catKey, roundNum, jDate, jShift, unitStr);
    if (closedSlotKeys.has(slotKey) || doneAchMap.has(slotKey) || nonAchMap.has(slotKey)) return;

    if (!pendingMap.has(slotKey)) {
      pendingMap.set(slotKey, {
        ...j,
        noLambung: unitStr,
        cat: catKey,
        washingRound: roundNum,
        tanggal: jDate,
        shift: jShift
      });
    }
  });

  const isMpSyncing = Boolean(
    state.supabaseClient &&
    (typeof navigator === 'undefined' || navigator.onLine !== false) &&
    (
      window._initialBootJobsPending ||
      window.globalDataCache?.isFetchingActiveJobs ||
      window._mpHistoryAutoLoading ||
      window._mpTopUpDateLoading ||
      (!isMpHistCovered && !mpHistOnCooldown && !window._mpHistAttemptedFailed)
    )
  );

  const doneAchList = isMpSyncing ? [] : Array.from(doneAchMap.values());
  const nonAchList = isMpSyncing ? [] : Array.from(nonAchMap.values());
  let pendingJobs = isMpSyncing ? [] : Array.from(pendingMap.values());
  window._mpDashboardRenderedInZeroLoading = isMpSyncing;

  const doneAch = doneAchList.length;
  const nonAch = nonAchList.length;
  const pendingCount = pendingJobs.length;
  const totalJob = doneAch + nonAch + pendingCount;

  const achPct = totalJob > 0 ? ((doneAch / totalJob) * 100).toFixed(1) : '0.0';

  const statTotal = document.getElementById('mp-stat-total');
  const statAch = document.getElementById('mp-stat-ach');
  const statAchPct = document.getElementById('mp-stat-ach-pct');
  const statNonach = document.getElementById('mp-stat-nonach');
  const statPending = document.getElementById('mp-stat-pending');

  if (statTotal) statTotal.textContent = totalJob;
  if (statAch) statAch.textContent = doneAch;
  if (statAchPct) statAchPct.textContent = `${achPct}%`;
  if (statNonach) statNonach.textContent = nonAch;
  if (statPending) statPending.textContent = pendingCount;

  // 4. Render Diagram ACH Harian di Tiap Scheduled (Chart.js Bar Chart)
  let categories = [];
  if (isWt) {
    categories = [
      { key: 'coal', label: 'Washing Coal ke 1', round: 1 },
      { key: 'coal', label: 'Washing Coal ke 2', round: 2 },
      { key: 'rom', label: 'Washing ROM', round: null },
      { key: 'non_coal', label: 'Washing Non-Coal', round: null }
    ];
  } else {
    categories = [
      { key: 'small', label: 'Small Track', round: null },
      { key: 'digger', label: 'Greasing Big Digger', round: null },
      { key: 'aircleaner', label: 'Clean Air Cleaner', round: null },
      { key: 'topup', label: 'Top Up Oil', round: null }
    ];
  }

  const chartLabels = [];
  const chartAchRates = [];
  const chartMetaCounts = [];

  const matchCatFilter = (item, cat) => {
    if (cat.round) {
      return item.cat === cat.key && Number(item.washingRound || 1) === Number(cat.round);
    }
    return item.cat === cat.key;
  };

  categories.forEach(cat => {
    chartLabels.push(cat.label);
    const catAchCount = doneAchList.filter(j => matchCatFilter(j, cat)).length;
    const catNonAchCount = nonAchList.filter(j => matchCatFilter(j, cat)).length;
    const catPendCount = pendingJobs.filter(j => matchCatFilter(j, cat)).length;
    const catTotal = catAchCount + catNonAchCount + catPendCount;
    const rate = catTotal > 0 ? Math.round((catAchCount / catTotal) * 100) : 0;
    chartAchRates.push(rate);
    chartMetaCounts.push({ ach: catAchCount, nonAch: catNonAchCount, pending: catPendCount, total: catTotal });
  });

  if (typeof Chart !== 'undefined') {
    try {
      const canvas = document.getElementById('chart-mp-daily-ach');
      if (canvas && canvas.getContext) {
        const ctx = canvas.getContext('2d');
        if (mpDailyAchChartInstance) mpDailyAchChartInstance.destroy();

        mpDailyAchChartInstance = new Chart(ctx, {
          type: 'bar',
          data: {
            labels: chartLabels,
            datasets: [
              {
                label: 'Pencapaian ACH (%)',
                data: chartAchRates,
                backgroundColor: chartAchRates.map(v => v >= 95 ? '#10B981' : '#EF4444'),
                borderRadius: 8,
                borderSkipped: false,
                barPercentage: 0.55
              },
              {
                type: 'line',
                label: 'Target KPI (95%)',
                data: [95, 95, 95, 95],
                borderColor: '#047857',
                borderWidth: 1.5,
                borderDash: [4, 4],
                pointRadius: 0,
                fill: false
              }
            ]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
              legend: { display: false },
              tooltip: {
                callbacks: {
                  label: (c) => {
                    if (c.datasetIndex === 0 && chartMetaCounts[c.dataIndex]) {
                      const m = chartMetaCounts[c.dataIndex];
                      return `${c.dataset.label}: ${c.raw}% (${m.ach}/${m.total} Unit Selesai, ${m.pending} Antrean)`;
                    }
                    return `${c.dataset.label}: ${c.raw}%`;
                  }
                }
              }
            },
            scales: {
              y: {
                min: 0,
                max: 100,
                grid: { color: '#F1F5F9' },
                ticks: { callback: v => v + '%', font: { size: 10.5, weight: 'bold' }, color: '#475569' }
              },
              x: {
                grid: { display: false },
                ticks: { font: { size: 9.5 } }
              }
            }
          }
        });
      }
    } catch (e) {
      console.warn('[MP Chart Error]', e);
    }
  }

  // 5. Sortir & Render Daftar Scheduled Yang Belum Ter-progres (Paling Bawah)
  const sortCol = state.mpUnprogressSort?.col || null;
  const sortDir = state.mpUnprogressSort?.dir || 'asc';

  ['tanggal', 'unit', 'cluster', 'kategori', 'status', 'tindakan'].forEach(colKey => {
    const iconEl = document.getElementById(`sort-mp-unprog-${colKey}`);
    if (iconEl) {
      if (sortCol === colKey) {
        iconEl.textContent = sortDir === 'asc' ? '▲' : '▼';
        iconEl.className = 'text-[8px] text-emerald-600 font-black';
      } else {
        iconEl.textContent = '⇅';
        iconEl.className = 'text-[8px] text-slate-400';
      }
    }
  });

  pendingJobs.sort((a, b) => {
    if (!sortCol) {
      const dComp = String(a.tanggal || '').localeCompare(String(b.tanggal || ''));
      if (dComp !== 0) return dComp;
      return String(a.noLambung || '').localeCompare(String(b.noLambung || ''), undefined, { numeric: true, sensitivity: 'base' });
    }
    const dir = sortDir === 'asc' ? 1 : -1;
    let valA = '';
    let valB = '';
    if (sortCol === 'tanggal') {
      valA = `${a.tanggal || ''}_${a.noLambung || ''}`;
      valB = `${b.tanggal || ''}_${b.noLambung || ''}`;
    } else if (sortCol === 'unit') {
      valA = String(a.noLambung || '');
      valB = String(b.noLambung || '');
    } else if (sortCol === 'cluster') {
      valA = `${formatClusterLabel(a.cluster)} ${a.lokasi || ''}`;
      valB = `${formatClusterLabel(b.cluster)} ${b.lokasi || ''}`;
    } else if (sortCol === 'kategori') {
      valA = getMpCatLabel(a.cat, a.washingRound);
      valB = getMpCatLabel(b.cat, b.washingRound);
    } else {
      valA = `${a.tanggal || ''}_${a.noLambung || ''}`;
      valB = `${b.tanggal || ''}_${b.noLambung || ''}`;
    }
    return valA.localeCompare(valB, undefined, { numeric: true, sensitivity: 'base' }) * dir;
  });

  const unprogressTbody = document.getElementById('mp-unprogress-tbody');
  const unprogressBadge = document.getElementById('mp-unprogress-badge');

  if (unprogressBadge) {
    unprogressBadge.textContent = isMpSyncing ? 'Memuat...' : `${pendingCount} Unit Menunggu`;
    unprogressBadge.className = isMpSyncing
      ? 'px-2 py-0.5 rounded-full text-[9px] font-extrabold bg-slate-100 text-slate-600'
      : (pendingCount === 0
        ? 'px-2 py-0.5 rounded-full text-[9px] font-extrabold bg-emerald-100 text-emerald-800'
        : 'px-2 py-0.5 rounded-full text-[9px] font-extrabold bg-amber-100 text-amber-900 animate-pulse');
  }

  if (unprogressTbody) {
    unprogressTbody.innerHTML = '';
    if (isMpSyncing) {
      if (typeof showTableLazyLoading === 'function') {
        showTableLazyLoading(unprogressTbody, 'Menarik data jadwal & riwayat...', 'emerald', 4);
      } else {
        unprogressTbody.innerHTML = `<tr><td colspan="6" class="py-6 text-center text-slate-400 italic text-[11px]">Menarik data lengkap dari server...</td></tr>`;
      }
    } else if (pendingJobs.length === 0) {
      unprogressTbody.innerHTML = `<tr><td colspan="6" class="py-6 text-center text-slate-400 italic text-[11px]">Seluruh penugasan jadwal telah selesai dikerjakan!</td></tr>`;
    } else {
      pendingJobs.forEach(job => {
        const unitType = getUnitTypeFromMaster(job.noLambung, job.typeUnit || 'Unit');
        const dispDate = (typeof formatDisplayDate === 'function') ? formatDisplayDate(job.tanggal || normToday) : (job.tanggal || normToday);
        const catLabel = getMpCatLabel(job.cat, job.washingRound);
        const tr = document.createElement('tr');
        tr.className = 'hover:bg-slate-50 transition align-middle';
        tr.innerHTML = `
          <td class="py-2 px-2.5">
            <span class="font-mono text-[10px] text-slate-700 block">${dispDate}</span>
            <span class="text-[8px] text-slate-400 block sm:hidden uppercase tracking-tight mt-0.5">${catLabel}</span>
          </td>
          <td class="py-2 px-2.5">
            <button type="button" onclick="openJobDetailModal('${job.id}')" class="font-semibold text-slate-800 font-mono hover:text-emerald-700 text-left cursor-pointer text-[11px] leading-snug">
              ${job.noLambung}
            </button>
            <span class="text-[8px] text-slate-400 block uppercase tracking-tight mt-0.5">${unitType}</span>
          </td>
          <td class="py-2 px-2.5">
            <span class="text-slate-800 text-[10px] block">${formatClusterLabel(job.cluster)}</span>
            <span class="text-[9px] text-slate-400 uppercase">${job.lokasi || '-'}</span>
          </td>
          <td class="hidden sm:table-cell py-2 px-2.5 text-[10px] text-slate-600">
            ${catLabel}
          </td>
          <td class="hidden sm:table-cell py-2 px-2.5 text-center">
            <span class="inline-block px-2 py-0.5 rounded-full text-[9px] font-bold bg-amber-100 text-amber-900 border border-amber-200">
              Antrean
            </span>
          </td>
          <td class="py-2 px-2.5 text-center">
            ${(state.currentUser?.role === 'admin') ? `
              <span class="px-3 py-1 rounded-xl bg-emerald-600 text-white font-bold text-[10px] tracking-wider uppercase cursor-default opacity-90 select-none pointer-events-none">ACTION</span>
            ` : `
              <button type="button" onclick="openActionDecision('${job.id}')" class="px-3 py-1 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white font-bold text-[10px] tracking-wider uppercase transition shadow-xs cursor-pointer">
                ACTION
              </button>
            `}
          </td>
        `;
        unprogressTbody.appendChild(tr);
      });
    }
  }
}

function sortMpUnprogressBy(col) {
  if (!state.mpUnprogressSort) {
    state.mpUnprogressSort = { col: null, dir: 'asc' };
  }
  if (state.mpUnprogressSort.col === col) {
    if (state.mpUnprogressSort.dir === 'asc') {
      state.mpUnprogressSort.dir = 'desc';
    } else {
      state.mpUnprogressSort.col = null;
      state.mpUnprogressSort.dir = 'asc';
    }
  } else {
    state.mpUnprogressSort.col = col;
    state.mpUnprogressSort.dir = 'asc';
  }
  renderManpowerDashboard();
}
window.sortMpUnprogressBy = sortMpUnprogressBy;

function getEffectiveTodayString() {
  const d = new Date();
  // Standar Operasional Tambang:
  // Pergantian hari operasional (cutoff) baru terjadi pada pukul 05:00 WITA.
  // Pukul 00:00 s/d 04:59 WITA adalah kelanjutan Shift 2 (NWS / Malam) dari hari kemarin (H-1).
  if (d.getHours() < 5) {
    d.setDate(d.getDate() - 1);
  }
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function enforceDateRestrictions() {
  const isMp = (state.currentUser?.role === 'mp_lt' || state.currentUser?.role === 'mp_wt' || state.currentUser?.role === 'oilman' || state.currentUser?.role === 'washingman');
  const today = getEffectiveTodayString();
  const isOilman = (state.currentUser?.role === 'mp_lt' || state.currentUser?.role === 'oilman');
  const isTopUp = (state.lubetruckState?.activeCategory === 'topup');
  const tomorrow = (typeof getTomorrowDateStr === 'function') ? getTomorrowDateStr(today) : today;

  ['lt-filter-date', 'wt-filter-date', 'comp-filter-start-date', 'comp-filter-end-date'].forEach(id => {
    const el = document.getElementById(id);
    if (el) {
      if (isMp) {
        if (id === 'lt-filter-date' && isOilman && isTopUp) {
          el.max = tomorrow;
        } else {
          el.max = today;
        }
      } else {
        el.removeAttribute('max');
      }
    }
  });
}

function handleDateFilterChange(prefix) {
  const today = getEffectiveTodayString();

  if (prefix === 'lt') {
    state.lubetruckState.hasManualDateFilter = true;
    const d = document.getElementById('lt-filter-date')?.value || today;
    state.lubetruckState.filterDate = d;
    renderLtScheduleTable();
    if (typeof ensureJobsForDate === 'function') ensureJobsForDate(d);
  } else if (prefix === 'wt') {
    const d = document.getElementById('wt-filter-date')?.value || today;
    state.watertruckState.filterDate = d;
    renderWtScheduleTable();
    if (typeof ensureJobsForDate === 'function') ensureJobsForDate(d);
  }
}

function getActiveDashboardDateRange() {
  const isDashPending = (typeof isFilterGroupPending === 'function') && isFilterGroupPending('dashboard');
  const currentDefWeek = (typeof getMiningWeekRange === 'function') ? getMiningWeekRange(new Date()) : { startDate: '2026-11-01', endDate: '2026-11-07' };
  let startDate = (typeof getEffectiveFilterValue === 'function')
    ? getEffectiveFilterValue('dashboard', 'dash-filter-start', currentDefWeek.startDate)
    : (document.getElementById('dash-filter-start')?.value || currentDefWeek.startDate);
  let endDate = (typeof getEffectiveFilterValue === 'function')
    ? getEffectiveFilterValue('dashboard', 'dash-filter-end', currentDefWeek.endDate)
    : (document.getElementById('dash-filter-end')?.value || currentDefWeek.endDate);
  if (startDate > endDate) {
    const t = startDate;
    startDate = endDate;
    endDate = t;
  }
  return { startDate, endDate };
}

function isDashboardCloudSyncing(startDate, endDate) {
  const dashRole = String(state.currentUser?.role || '').toLowerCase();
  const canFetchDashCloud = Boolean(
    state.supabaseClient &&
    (typeof navigator === 'undefined' || navigator.onLine !== false) &&
    state.currentUser &&
    state.activeTab === 'dashboard' &&
    isExecutiveDashboardRole(dashRole)
  );
  if (!canFetchDashCloud) return false;

  if (
    window._initialBootJobsPending ||
    window._initialBootHistoryPending ||
    window.globalDataCache?.isFetchingActiveJobs ||
    window.globalDataCache?.isFetchingArchive ||
    window._dashWaitingBootSync
  ) {
    return true;
  }

  const sD = startDate || getActiveDashboardDateRange().startDate;
  const eD = endDate || getActiveDashboardDateRange().endDate;
  const histRangeKey = `${sD}_${eD}`;
  const isDashHistCovered = (typeof window.isHistoryRangeCovered === 'function')
    ? window.isHistoryRangeCovered(sD, eD)
    : Boolean(window._dashboardLoadedHistRanges?.has(histRangeKey) && window._hasLoadedJobHistory);
  const histFailed = Boolean(window._dashHistAttemptedFailed?.has(histRangeKey));
  if (!isDashHistCovered && !histFailed) {
    return true;
  }

  if (sD && eD && window.globalDataCache?.loadedDates) {
    let missingMin = '';
    let missingMax = '';
    let cur = new Date(sD);
    const endObj = new Date(eD);
    let guard = 0;
    while (!isNaN(cur.getTime()) && !isNaN(endObj.getTime()) && cur <= endObj && guard < 120) {
      guard++;
      const dStr = cur.toISOString().split('T')[0];
      if (!window.globalDataCache.loadedDates.has(dStr)) {
        if (!missingMin) missingMin = dStr;
        missingMax = dStr;
      }
      cur.setDate(cur.getDate() + 1);
    }
    if (missingMin && missingMax) {
      const missingRangeKey = `${missingMin}_${missingMax}`;
      if (!window._dashboardAttemptedArchiveRanges?.has(missingRangeKey)) {
        return true;
      }
    }
  }
  return false;
}
window.isDashboardCloudSyncing = isDashboardCloudSyncing;

/**
 * Mengatur seluruh angka, badge, tabel, dan grafik Dashboard ke nilai 0 / loading yang bersih
 * selama tarikan data cloud (Supabase) masih berlangsung, sehingga angka parsial tidak tampil sesaat.
 */
function renderDashboardZeroLoadingState(statusText = 'Menarik Data...') {
  window._dashboardRenderedInZeroLoading = true;

  const setText = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  };
  const setWidth = (id, w) => {
    const el = document.getElementById(id);
    if (el) el.style.width = w;
  };

  setText('metric-total-scheduled', '0');
  setText('metric-achieved', '0');
  setText('metric-achieved-pct', '0.0%');
  setText('metric-non-achieved', '0');
  setText('metric-nonach-pct', '0.0%');
  setText('metric-pending', '0');
  setText('metric-unscheduled-count', '0');
  setText('dash-big-ach-rate', '0.0%');

  const kpiBadgeEl = document.getElementById('dash-kpi-status-badge');
  if (kpiBadgeEl) {
    kpiBadgeEl.textContent = statusText;
    kpiBadgeEl.className = 'text-[10px] font-bold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200 animate-pulse';
  }

  setText('dash-health-pct', '0%');
  const healthLabelEl = document.getElementById('dash-health-label');
  if (healthLabelEl) {
    healthLabelEl.textContent = 'Memuat...';
    healthLabelEl.className = 'text-[8.5px] font-bold uppercase text-slate-500';
  }
  setText('dash-err-count', '0');
  setText('dash-warn-count', '0');
  setText('dash-total-donut-center', '0');

  setWidth('dash-bar-ach', '0%');
  setWidth('dash-bar-pending', '0%');
  setWidth('dash-bar-nonach', '0%');
  setText('dash-audit-total-label', 'Menarik data dari server...');
  setText('dash-audit-ach-count', '0 Job');
  setText('dash-audit-pending-count', '0 Job');
  setText('dash-audit-nonach-count', '0 Job');
  const compLbl = document.getElementById('dash-compliance-label');
  if (compLbl) {
    compLbl.textContent = 'MEMUAT DATA...';
    compLbl.className = 'text-xs font-black text-slate-500';
  }

  setText('dash-comp-selatan', '0%');
  setWidth('dash-bar-comp-selatan', '0%');
  setText('dash-comp-tengah', '0%');
  setWidth('dash-bar-comp-tengah', '0%');
  setText('dash-comp-utara', '0%');
  setWidth('dash-bar-comp-utara', '0%');

  setText('dash-cat-greasing-val', '0 Job (0.0%)');
  setText('dash-cat-coal-val', '0 Job (0.0%)');
  setText('dash-cat-noncoal-val', '0 Job (0.0%)');
  setText('dash-cat-rom-val', '0 Job (0.0%)');
  setText('dash-cat-aircleaner-val', '0 Job (0.0%)');
  setText('dash-cat-topup-val', '0 Job (0.0%)');
  setText('dash-cat-unsched-val', '0 Job (Di luar SCH)');

  setText('dash-legend-small', '0');
  setText('dash-legend-digger', '0');
  setText('dash-legend-coal', '0');
  setText('dash-legend-rom', '0');
  setText('dash-legend-air', '0');
  setText('dash-legend-unsched', '0');

  setText('dash-armada-donut-total', '0');
  setText('dash-armada-footer-count', '0 Armada Selesai');

  const topKendalaList = document.getElementById('dash-top-kendala-list');
  if (topKendalaList) {
    topKendalaList.innerHTML = `<div class="py-3 text-center text-slate-400 italic text-[11px] animate-pulse">Menarik data kendala lengkap dari server...</div>`;
  }
  const progressListEl = document.getElementById('dash-armada-progress-list');
  if (progressListEl) {
    progressListEl.innerHTML = `<div class="py-6 text-center text-slate-400 italic text-[11px] animate-pulse">Menarik ringkasan beban armada...</div>`;
  }

  const destroyIfExists = (inst) => {
    try { if (inst && typeof inst.destroy === 'function') inst.destroy(); } catch (e) { }
    return null;
  };
  if (typeof achievementTrendChartInstance !== 'undefined') achievementTrendChartInstance = destroyIfExists(achievementTrendChartInstance);
  if (typeof armadaDonutChartInstance !== 'undefined') armadaDonutChartInstance = destroyIfExists(armadaDonutChartInstance);
  if (typeof healthGaugeChartInstance !== 'undefined') healthGaugeChartInstance = destroyIfExists(healthGaugeChartInstance);
  if (typeof categoryDonutChartInstance !== 'undefined') categoryDonutChartInstance = destroyIfExists(categoryDonutChartInstance);
  if (typeof kpiEventJobChartInstance !== 'undefined') kpiEventJobChartInstance = destroyIfExists(kpiEventJobChartInstance);
  if (typeof kpiDurationJobChartInstance !== 'undefined') kpiDurationJobChartInstance = destroyIfExists(kpiDurationJobChartInstance);
  if (typeof kpiUnscheduledDurationChartInstance !== 'undefined') kpiUnscheduledDurationChartInstance = destroyIfExists(kpiUnscheduledDurationChartInstance);
  if (typeof kpiAchScheduleBarChartInstance !== 'undefined') kpiAchScheduleBarChartInstance = destroyIfExists(kpiAchScheduleBarChartInstance);
  if (typeof kpiOpportunityChartInstance !== 'undefined') kpiOpportunityChartInstance = destroyIfExists(kpiOpportunityChartInstance);

  // Reset metrik 3 kartu KPI, ACH Schedule, & Opportunity ke 0
  setText('kpi-event-center-pct', '0%');
  setText('kpi-event-legend-sch', 'Schedule (0%)');
  setText('kpi-event-legend-unsch', 'Unschedule (0%)');
  setText('kpi-event-table-sch', '0');
  setText('kpi-event-table-unsch', '0');
  setText('kpi-event-table-total', '0 Event');
  setText('kpi-event-header-total', 'Total Event: 0');

  setText('kpi-dur-center-pct', '0%');
  setText('kpi-dur-legend-sch', 'Schedule (0%)');
  setText('kpi-dur-legend-unsch', 'Unschedule (0%)');
  setText('kpi-dur-table-sch', '0 Jam');
  setText('kpi-dur-table-unsch', '0 Jam');
  setText('kpi-dur-table-total', '0 Jam');
  setText('kpi-dur-header-total', 'Total: 0 Jam');

  setText('kpi-unsch-dur-table-greasing', '0 Jam 0 Menit');
  setText('kpi-unsch-dur-table-addoil', '0 Jam 0 Menit');
  setText('kpi-unsch-dur-table-aircleaner', '0 Jam 0 Menit');
  setText('kpi-unsch-dur-table-washing', '0 Jam 0 Menit');
  setText('kpi-unsch-dur-table-total', '0 Jam 0 Menit');
  setText('kpi-unsch-dur-header-total', 'Total: 0 Jam 0 Menit');
  setText('kpi-unsch-dur-center-pct', '0%');
  setText('kpi-unsch-dur-center-label', '-');
  setText('kpi-unsch-dur-legend-greasing', 'Greasing (0%)');
  setText('kpi-unsch-dur-legend-addoil', 'Add Oil (0%)');
  setText('kpi-unsch-dur-legend-aircleaner', 'Clean Air Cleaner (0%)');
  setText('kpi-unsch-dur-legend-washing', 'Washing Request (0%)');

  setText('kpi-opp-table-sesuai', '0');
  setText('kpi-opp-table-tidaksesuai', '0');
  setText('kpi-opp-table-total', '0 Event');
  setText('kpi-opp-legend-sesuai', 'SESUAI REGULASI (0%)');
  setText('kpi-opp-legend-tidaksesuai', 'TIDAK SESUAI REGULASI (0%)');

  const kpiTbody = document.getElementById('dash-kpi-perf-tbody');
  const picaTbody = document.getElementById('dash-pica-matrix-tbody');
  const picaTfoot = document.getElementById('dash-pica-matrix-tfoot');
  const oppTbody = document.getElementById('pica-opportunity-tbody');
  if (kpiTbody && typeof showTableLazyLoading === 'function') {
    showTableLazyLoading(kpiTbody, 'Menarik data analitik KPI Schedule...', 'brand', 5);
  }
  if (picaTbody && typeof showTableLazyLoading === 'function') {
    showTableLazyLoading(picaTbody, 'Menarik data matriks kendala PICA...', 'amber', 5);
  }
  if (picaTfoot) picaTfoot.innerHTML = '';
  if (oppTbody && typeof showTableLazyLoading === 'function') {
    showTableLazyLoading(oppTbody, 'Menarik data opportunity...', 'brand', 3);
  }
}
window.renderDashboardZeroLoadingState = renderDashboardZeroLoadingState;

function refreshDashboardData() {
  // 1. Ambil nilai filter dari toolbar Dashboard (gunakan nilai yang sudah diterapkan agar tidak menarik data sebelum Terapkan diklik)
  const startInput = document.getElementById('dash-filter-start');
  const endInput = document.getElementById('dash-filter-end');
  const isDashPending = (typeof isFilterGroupPending === 'function') && isFilterGroupPending('dashboard');

  const currentDefWeek = (typeof getMiningWeekRange === 'function') ? getMiningWeekRange(new Date()) : { startDate: '2026-11-01', endDate: '2026-11-07' };
  let startDate = (typeof getEffectiveFilterValue === 'function')
    ? getEffectiveFilterValue('dashboard', 'dash-filter-start', currentDefWeek.startDate)
    : (startInput?.value || currentDefWeek.startDate);
  let endDate = (typeof getEffectiveFilterValue === 'function')
    ? getEffectiveFilterValue('dashboard', 'dash-filter-end', currentDefWeek.endDate)
    : (endInput?.value || currentDefWeek.endDate);
  const clusterFilter = (typeof getEffectiveFilterValue === 'function')
    ? getEffectiveFilterValue('dashboard', 'dash-filter-cluster', 'ALL')
    : (document.getElementById('dash-filter-cluster')?.value || 'ALL');
  const shiftFilter = (typeof getEffectiveFilterValue === 'function')
    ? getEffectiveFilterValue('dashboard', 'dash-filter-shift', 'ALL')
    : (document.getElementById('dash-filter-shift')?.value || 'ALL');

  // Pastikan rentang tanggal tidak terbalik
  if (startDate > endDate) {
    const temp = startDate;
    startDate = endDate;
    endDate = temp;
    if (!isDashPending) {
      if (startInput) startInput.value = startDate;
      if (endInput) endInput.value = endDate;
    }
  }
  if (!isDashPending && typeof captureAppliedFilterSnapshot === 'function') {
    captureAppliedFilterSnapshot('dashboard');
  }

  // Pastikan data riwayat selesai & arsip jadwal HANYA ditarik saat user sudah login, role manajemen/dashboard, dan tab Dashboard sedang aktif dibuka
  window._dashboardLoadedHistRanges = window._dashboardLoadedHistRanges || new Set();
  window._dashboardAttemptedArchiveRanges = window._dashboardAttemptedArchiveRanges || new Set();
  window._dashHistAttemptedFailed = window._dashHistAttemptedFailed || new Set();
  const dashRole = String(state.currentUser?.role || '').toLowerCase();
  const canFetchDashCloud = Boolean(
    state.supabaseClient &&
    (typeof navigator === 'undefined' || navigator.onLine !== false) &&
    state.currentUser &&
    state.activeTab === 'dashboard' &&
    isExecutiveDashboardRole(dashRole)
  );
  const histRangeKey = `${startDate}_${endDate}`;
  const isDashHistCovered = (typeof window.isHistoryRangeCovered === 'function')
    ? window.isHistoryRangeCovered(startDate, endDate)
    : window._dashboardLoadedHistRanges.has(histRangeKey);
  let hasActiveMissingArchive = false;
  let missingMin = '';
  let missingMax = '';
  let missingRangeKey = histRangeKey;

  if (canFetchDashCloud && !isDashHistCovered && !window._dashboardLoadedHistRanges.has(histRangeKey) && !window._dashHistAttemptedFailed.has(histRangeKey)) {
    window._dashboardLoadedHistRanges.add(histRangeKey);
    if (typeof loadJobHistoryFromSupabase === 'function') {
      loadJobHistoryFromSupabase(false, startDate, endDate).catch(() => {
        window._dashboardLoadedHistRanges.delete(histRangeKey);
        window._dashHistAttemptedFailed.add(histRangeKey);
      }).finally(() => {
        const okNow = (typeof window.isHistoryRangeCovered === 'function')
          ? window.isHistoryRangeCovered(startDate, endDate)
          : !window._lastHistoryFetchFailed;
        if (!okNow) {
          window._dashboardLoadedHistRanges.delete(histRangeKey);
          window._dashHistAttemptedFailed.add(histRangeKey);
        }
        if (typeof refreshDashboardData === 'function' && state.activeTab === 'dashboard') refreshDashboardData();
      });
    }
  }

  // Pastikan data jadwal aktif rentang tanggal dashboard sudah dimuat di RAM cache (tarik HANYA tanggal yang benar-benar belum ada)
  if (canFetchDashCloud && startDate && endDate && typeof fetchArchiveJobsOnDemand === 'function' && window.globalDataCache && window.globalDataCache.loadedDates) {
    let cur = new Date(startDate);
    const endD = new Date(endDate);
    let dashDayGuard = 0;
    while (!isNaN(cur.getTime()) && !isNaN(endD.getTime()) && cur <= endD && dashDayGuard < 120) {
      dashDayGuard++;
      const dStr = cur.toISOString().split('T')[0];
      if (!window.globalDataCache.loadedDates.has(dStr)) {
        if (!missingMin) missingMin = dStr;
        missingMax = dStr;
      }
      cur.setDate(cur.getDate() + 1);
    }
    const hasMissing = Boolean(missingMin && missingMax);
    missingRangeKey = hasMissing ? `${missingMin}_${missingMax}` : histRangeKey;
    if (hasMissing && !window._dashboardAttemptedArchiveRanges.has(missingRangeKey)) {
      hasActiveMissingArchive = true;
      if (!window.globalDataCache.isFetchingArchive) {
        // Cegah double-fetch saat startup: jika boot sync Hot-Window (getJobsWithCache) sedang berjalan, tunggu selesai dulu
        if (window.globalDataCache.isFetchingActiveJobs || window._initialBootJobsPending) {
          if (window._initialBootJobsPromise && !window._dashWaitingBootSync) {
            window._dashWaitingBootSync = true;
            window._initialBootJobsPromise.finally(() => {
              window._dashWaitingBootSync = false;
              if (state.activeTab === 'dashboard') refreshDashboardData();
            });
          }
        } else {
          window._dashboardAttemptedArchiveRanges.add(missingRangeKey);
          fetchArchiveJobsOnDemand(missingMin, missingMax).finally(() => {
            if (state.activeTab === 'dashboard') refreshDashboardData();
          });
        }
      }
    }
  }

  // JIKA PROSES MENARIK DATA CLOUD MASIH BERJALAN (Boot Jobs, Boot History, Archive Fetch, atau History periode belum selesai):
  // Jangan tampilkan angka setengah matang / parsial dari cache localStorage! Tampilkan 0 / Loading dahulu,
  // lalu otomatis tampilkan angka lengkap begitu seluruh tarikan selesai.
  if (canFetchDashCloud && (
    window._initialBootJobsPending ||
    window._initialBootHistoryPending ||
    window.globalDataCache?.isFetchingActiveJobs ||
    window.globalDataCache?.isFetchingArchive ||
    window._dashWaitingBootSync ||
    (!isDashHistCovered && !window._dashHistAttemptedFailed.has(histRangeKey)) ||
    hasActiveMissingArchive
  )) {
    // Pastikan saat _initialBootHistoryPromise selesai juga memicu refresh jika belum dipicu
    if (window._initialBootHistoryPending && window._initialBootHistoryPromise && !window._dashWaitingHistBootSync) {
      window._dashWaitingHistBootSync = true;
      window._initialBootHistoryPromise.finally(() => {
        window._dashWaitingHistBootSync = false;
        if (state.activeTab === 'dashboard') refreshDashboardData();
      });
    }
    renderDashboardZeroLoadingState('Menarik Data...');
    return;
  }

  window._dashboardRenderedInZeroLoading = false;

  // Helper untuk menyaring penugasan berdasarkan rentang tanggal, shift, dan cluster
  // Mengacu ke "Kolom Waktu" (tanggal rencana schedule dibuat) untuk job SCH
  const filterJobItem = (job) => {
    const isUnsch = (typeof isUnscheduledJob === 'function') ? isUnscheduledJob(job) : (job.isUnscheduled || job.type === 'UNSCHEDULED');
    const rawDate = isUnsch
      ? (job.tanggalRealisasi || job.tanggal_eksekusi || job.tanggal || '')
      : (typeof extractPlanDateFromJob === 'function' ? extractPlanDateFromJob(job) : (job.tanggal_rencana || job.tanggal || job.tanggalRealisasi || ''));
    const jobDate = (typeof normalizeDateStr === 'function') ? normalizeDateStr(rawDate) : rawDate;
    const sD = (typeof normalizeDateStr === 'function') ? normalizeDateStr(startDate) : startDate;
    const eD = (typeof normalizeDateStr === 'function') ? normalizeDateStr(endDate) : endDate;
    if (sD && jobDate && jobDate < sD) return false;
    if (eD && jobDate && jobDate > eD) return false;

    // Filter Shift
    if (shiftFilter !== 'ALL' && String(job.shift || job.shift_rencana || 1) !== String(shiftFilter)) return false;

    // Filter Cluster
    if (clusterFilter !== 'ALL') {
      if (!isClusterMatchFilter(job.cluster, clusterFilter)) return false;
    }

    return true;
  };

  const { schJobs, unschJobs } = getUnifiedDashboardJobs(startDate, endDate, clusterFilter, shiftFilter);

  // =========================================================================
  // CRITICAL LOGIC: ACH HANYA MENGHITUNG SEMUA SCH (LT & WT), TANPA UNSCHEDULED
  // =========================================================================
  const totalScheduled = schJobs.length; // Hanya penugasan SCH
  const totalUnscheduled = unschJobs.length; // Unscheduled dilaporkan terpisah

  const achieved = schJobs.filter(j => window.isAchLikeStatus(j)).length;
  const nonAchieved = schJobs.filter(j => typeof window.isJobNonAch === 'function' ? window.isJobNonAch(j) : (j.status === 'non_ach' || j.status === 'non-ach' || String(j.status_final || '').toUpperCase().trim() === 'NON_ACH')).length;
  const pending = schJobs.filter(j => (j.status === 'pending' || j.isPending) && !window.isAchLikeStatus(j) && !(typeof window.isJobNonAch === 'function' ? window.isJobNonAch(j) : (j.status === 'non_ach' || j.status === 'non-ach'))).length;

  // Hitung Rasio Ketercapaian KPI Riil MURNI DARI JADWAL SCH (HANYA SCH):
  const achRateNum = totalScheduled > 0 ? (achieved / totalScheduled) * 100 : 0;
  const achRate = totalScheduled > 0 ? achRateNum.toFixed(1) : '0.0';
  const nonAchRate = totalScheduled > 0 ? ((nonAchieved / totalScheduled) * 100).toFixed(1) : '0.0';

  // 3. Perbarui Strip Metrik Utama (Tanpa nilai statis mock)
  const totalEl = document.getElementById('metric-total-scheduled');
  const achEl = document.getElementById('metric-achieved');
  const achPctEl = document.getElementById('metric-achieved-pct');
  const nonAchEl = document.getElementById('metric-non-achieved');
  const nonAchPctEl = document.getElementById('metric-nonach-pct');
  const pendingEl = document.getElementById('metric-pending');
  const unschEl = document.getElementById('metric-unscheduled-count');
  const bigAchEl = document.getElementById('dash-big-ach-rate');
  const kpiBadgeEl = document.getElementById('dash-kpi-status-badge');
  const healthPctEl = document.getElementById('dash-health-pct');
  const healthLabelEl = document.getElementById('dash-health-label');
  const errCountEl = document.getElementById('dash-err-count');
  const warnCountEl = document.getElementById('dash-warn-count');
  const donutCenterEl = document.getElementById('dash-total-donut-center');

  if (totalEl) totalEl.textContent = totalScheduled;
  if (achEl) achEl.textContent = achieved;
  if (achPctEl) achPctEl.textContent = `${achRate}%`;
  if (nonAchEl) nonAchEl.textContent = nonAchieved;
  if (nonAchPctEl) nonAchPctEl.textContent = `${nonAchRate}%`;
  if (pendingEl) pendingEl.textContent = pending;
  if (unschEl) unschEl.textContent = totalUnscheduled;
  if (bigAchEl) bigAchEl.textContent = `${achRate}%`;

  // Status Badge Evaluasi Target KPI 95%
  if (kpiBadgeEl) {
    if (totalScheduled === 0) {
      kpiBadgeEl.textContent = 'Belum Ada Jadwal SCH';
      kpiBadgeEl.className = 'text-[10px] font-bold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200';
    } else if (achRateNum >= 95) {
      kpiBadgeEl.textContent = 'KPI Tercapai (=95%)';
      kpiBadgeEl.className = 'text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200';
    } else if (achRateNum >= 85) {
      kpiBadgeEl.textContent = 'On Track (<95%)';
      kpiBadgeEl.className = 'text-[10px] font-bold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200';
    } else {
      kpiBadgeEl.textContent = 'Di Bawah Target (<95%)';
      kpiBadgeEl.className = 'text-[10px] font-bold text-rose-700 bg-rose-50 px-1.5 py-0.5 rounded border border-rose-200';
    }
  }

  if (healthPctEl) healthPctEl.textContent = `${Math.round(achRateNum)}%`;
  if (healthLabelEl) {
    healthLabelEl.textContent = achRateNum >= 95 ? 'Optimal' : (achRateNum >= 85 ? 'Healthy' : 'Needs Action');
    healthLabelEl.className = `text-[8.5px] font-bold uppercase ${achRateNum >= 95 ? 'text-emerald-600' : (achRateNum >= 85 ? 'text-amber-600' : 'text-rose-600')}`;
  }
  if (errCountEl) errCountEl.textContent = nonAchieved;
  if (warnCountEl) warnCountEl.textContent = pending;
  if (donutCenterEl) donutCenterEl.textContent = totalScheduled;

  // 4. Perbarui Segmented Bar Progress Status SCH
  const barAch = document.getElementById('dash-bar-ach');
  const barPending = document.getElementById('dash-bar-pending');
  const barNonach = document.getElementById('dash-bar-nonach');
  const auditTotalLabel = document.getElementById('dash-audit-total-label');
  const auditAchCount = document.getElementById('dash-audit-ach-count');
  const auditPendingCount = document.getElementById('dash-audit-pending-count');
  const auditNonachCount = document.getElementById('dash-audit-nonach-count');
  const complianceLabel = document.getElementById('dash-compliance-label');

  const achPctBar = totalScheduled > 0 ? (achieved / totalScheduled) * 100 : 0;
  const pendingPctBar = totalScheduled > 0 ? (pending / totalScheduled) * 100 : 0;
  const nonachPctBar = totalScheduled > 0 ? (nonAchieved / totalScheduled) * 100 : 0;

  if (barAch) barAch.style.width = `${achPctBar}%`;
  if (barPending) barPending.style.width = `${pendingPctBar}%`;
  if (barNonach) barNonach.style.width = `${nonachPctBar}%`;

  if (auditTotalLabel) auditTotalLabel.textContent = `${totalScheduled} Total SCH Jobs Evaluated`;
  if (auditAchCount) auditAchCount.textContent = `${achieved} Job`;
  if (auditPendingCount) auditPendingCount.textContent = `${pending} Job`;
  if (auditNonachCount) auditNonachCount.textContent = `${nonAchieved} Job`;
  if (complianceLabel) {
    complianceLabel.textContent = `${achRateNum >= 95 ? 'OPTIMAL' : 'ON PROGRESS'} (${achRate}%)`;
  }

  // Kepatuhan per cluster SCH
  const calcClusterCompliance = (clusterName) => {
    const cJobs = schJobs.filter(j => getParentCluster(j.cluster).toLowerCase() === clusterName.toLowerCase());
    if (cJobs.length === 0) return 0;
    const cDone = cJobs.filter(j => window.isAchLikeStatus(j)).length;
    return Math.round((cDone / cJobs.length) * 100);
  };

  const compSelatan = calcClusterCompliance('Selatan');
  const compTengah = calcClusterCompliance('Tengah');
  const compUtara = calcClusterCompliance('Utara');

  const compSelatanEl = document.getElementById('dash-comp-selatan');
  const barCompSelatan = document.getElementById('dash-bar-comp-selatan');
  const compTengahEl = document.getElementById('dash-comp-tengah');
  const barCompTengah = document.getElementById('dash-bar-comp-tengah');
  const compUtaraEl = document.getElementById('dash-comp-utara');
  const barCompUtara = document.getElementById('dash-bar-comp-utara');

  if (compSelatanEl) compSelatanEl.textContent = `${compSelatan}%`;
  if (barCompSelatan) barCompSelatan.style.width = `${compSelatan}%`;
  if (compTengahEl) compTengahEl.textContent = `${compTengah}%`;
  if (barCompTengah) barCompTengah.style.width = `${compTengah}%`;
  if (compUtaraEl) compUtaraEl.textContent = `${compUtara}%`;
  if (barCompUtara) barCompUtara.style.width = `${compUtara}%`;

  // 5. Hitung Sebaran Kategori Pekerjaan SCH
  // Penggabungan Small Track & Big Digger menjadi satu metrik ringkasan
  const smallJobs = schJobs.filter(j => j.cat === 'small');
  const diggerJobs = schJobs.filter(j => j.cat === 'digger');
  const greasingJobs = [...smallJobs, ...diggerJobs];
  const coalJobs = schJobs.filter(j => j.cat === 'coal');
  const romJobs = schJobs.filter(j => j.cat === 'rom' || String(j.cluster || '').toUpperCase().trim() === 'ROM');
  const nonCoalJobs = schJobs.filter(j => (j.cat === 'non_coal' || j.cat === 'noncoal' || j.cat === 'wnc') && j.cat !== 'rom' && String(j.cluster || '').toUpperCase().trim() !== 'ROM');
  const aircleanerJobs = schJobs.filter(j => j.cat === 'aircleaner');
  const topupJobs = schJobs.filter(j => j.cat === 'topup');
  const unschedAll = totalUnscheduled;

  const calcCatRate = (arr) => {
    if (!arr || arr.length === 0) return '0.0%';
    const don = arr.filter(j => window.isAchLikeStatus(j)).length;
    return `${((don / arr.length) * 100).toFixed(1)}%`;
  };

  const catGreasingEl = document.getElementById('dash-cat-greasing-val');
  const catCoalEl = document.getElementById('dash-cat-coal-val');
  const catNoncoalEl = document.getElementById('dash-cat-noncoal-val');
  const catRomEl = document.getElementById('dash-cat-rom-val');
  const catAircleanerEl = document.getElementById('dash-cat-aircleaner-val');
  const catTopupEl = document.getElementById('dash-cat-topup-val');
  const catUnschedEl = document.getElementById('dash-cat-unsched-val');

  if (catGreasingEl) catGreasingEl.textContent = `${greasingJobs.length} Job (${calcCatRate(greasingJobs)})`;
  if (catCoalEl) catCoalEl.textContent = `${coalJobs.length} Job (${calcCatRate(coalJobs)})`;
  if (catNoncoalEl) catNoncoalEl.textContent = `${nonCoalJobs.length} Job (${calcCatRate(nonCoalJobs)})`;
  if (catRomEl) catRomEl.textContent = `${romJobs.length} Job (${calcCatRate(romJobs)})`;
  if (catAircleanerEl) catAircleanerEl.textContent = `${aircleanerJobs.length} Job (${calcCatRate(aircleanerJobs)})`;
  if (catTopupEl) catTopupEl.textContent = `${topupJobs.length} Job (${calcCatRate(topupJobs)})`;
  if (catUnschedEl) catUnschedEl.textContent = `${unschedAll} Job (Di luar SCH)`;

  // Legenda Donut
  const legSmall = document.getElementById('dash-legend-small');
  const legDigger = document.getElementById('dash-legend-digger');
  const legCoal = document.getElementById('dash-legend-coal');
  const legRom = document.getElementById('dash-legend-rom');
  const legAir = document.getElementById('dash-legend-air');
  const legUnsched = document.getElementById('dash-legend-unsched');

  if (legSmall) legSmall.textContent = smallJobs.length;
  if (legDigger) legDigger.textContent = diggerJobs.length;
  if (legCoal) legCoal.textContent = coalJobs.length;
  if (legRom) legRom.textContent = romJobs.length;
  if (legAir) legAir.textContent = aircleanerJobs.length + topupJobs.length;
  if (legUnsched) legUnsched.textContent = unschedAll;

  // 6. Render Daftar Kasus Kendala PICA Terkini
  const topKendalaList = document.getElementById('dash-top-kendala-list');
  if (topKendalaList) {
    topKendalaList.innerHTML = '';
    const nonAchList = schJobs.filter(j => j.status === 'non_ach');
    if (nonAchList.length === 0) {
      topKendalaList.innerHTML = `<div class="py-2 text-center text-slate-400 italic text-[11px]">Belum ada catatan kendala PICA di lapangan.</div>`;
    } else {
      nonAchList.slice(0, 3).forEach(job => {
        const item = document.createElement('div');
        item.className = 'flex items-center justify-between p-2 rounded-xl bg-slate-50 border border-slate-200/60 hover:bg-rose-50/50 transition cursor-pointer';
        item.onclick = () => openJobDetailModal(job.id);
        item.innerHTML = `
          <div class="flex items-center space-x-2 truncate">
            <span class="font-black text-slate-900 font-mono text-[12px]">${job.noLambung}</span>
            <span class="text-slate-400 text-[10px]">(${job.cluster} - ${job.lokasi})</span>
            <span class="text-rose-700 font-medium truncate text-[10px] hidden sm:inline-block">${job.keterangan || 'Kendala lapangan'}</span>
          </div>
          <span class="px-2 py-0.5 rounded-full text-[9px] font-extrabold bg-rose-100 text-rose-800 border border-rose-200 shrink-0">PICA</span>
        `;
        topKendalaList.appendChild(item);
      });
    }
  }

  // 7. Render Charts dengan Target KPI 95% & Render Diagram Total Job Armada
  renderDashboardAchievementChart(state.dashboardSelectedCategory || 'ALL');
  renderArmadaJobChart();
  initKpiSchedulePicaCharts();
  if (typeof renderDashboardPicaMatrix === 'function') {
    renderDashboardPicaMatrix();
  }

  if (typeof Chart !== 'undefined') {
    try {
      // Semi-Circle Gauge (Operational Health MURNI SCH)
      const gaugeCtx = document.getElementById('chart-health-gauge')?.getContext?.('2d');
      if (gaugeCtx) {
        if (healthGaugeChartInstance) healthGaugeChartInstance.destroy();
        const healthScore = Math.min(100, Math.max(0, achRateNum));
        healthGaugeChartInstance = new Chart(gaugeCtx, {
          type: 'doughnut',
          data: {
            labels: ['Operational Health (SCH)', 'Remaining'],
            datasets: [{
              data: [healthScore, 100 - healthScore],
              backgroundColor: ['#059669', '#E2E8F0'],
              borderWidth: 0,
              circumference: 180,
              rotation: -90
            }]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: '76%',
            plugins: {
              legend: { display: false },
              tooltip: { enabled: false }
            }
          }
        });
      }

      // Category Distribution Donut Chart
      const donutCtx = document.getElementById('chart-category-donut')?.getContext?.('2d');
      if (donutCtx) {
        if (categoryDonutChartInstance) categoryDonutChartInstance.destroy();
        categoryDonutChartInstance = new Chart(donutCtx, {
          type: 'doughnut',
          data: {
            labels: ['Small Track (SCH)', 'Big Digger (SCH)', 'Washing Coal (SCH)', 'Washing ROM (SCH)', 'Washing Non-Coal (SCH)', 'Clean Air Cleaner (SCH)', 'Top Up Oil (SCH)', 'Unscheduled'],
            datasets: [{
              data: [
                smallJobs.length,
                diggerJobs.length,
                coalJobs.length,
                romJobs.length,
                nonCoalJobs.length,
                aircleanerJobs.length,
                topupJobs.length,
                unschedAll
              ],
              backgroundColor: ['#10B981', '#06B6D4', '#3B82F6', '#14B8A6', '#8B5CF6', '#F59E0B', '#6366F1', '#EC4899'],
              borderWidth: 2,
              borderColor: '#ffffff'
            }]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: '70%',
            plugins: {
              legend: { display: false }
            }
          }
        });
      }
    } catch (e) {
      console.warn('[Dashboard Charts] Error inisialisasi auxiliary charts:', e);
    }
  }
}

function filterDashboardCategory(catKey) {
  state.dashboardSelectedCategory = catKey;

  const cards = ['greasing', 'coal', 'non_coal', 'rom', 'aircleaner', 'topup', 'unscheduled'];
  cards.forEach(k => {
    const el = document.getElementById(`dash-cat-card-${k}`);
    if (el) {
      if (k === catKey) {
        el.className = 'p-2 rounded-xl bg-emerald-100/90 border-2 border-emerald-500 flex items-center justify-between cursor-pointer transition active:scale-[0.99] shadow-xs ring-2 ring-emerald-300';
      } else {
        el.className = 'p-2 rounded-xl bg-slate-50 hover:bg-emerald-50/60 border border-slate-200/60 hover:border-emerald-300 flex items-center justify-between cursor-pointer transition active:scale-[0.99] group shadow-2xs';
      }
    }
  });

  const resetBtn = document.getElementById('dash-cat-btn-all');
  if (resetBtn) {
    if (catKey === 'ALL') {
      resetBtn.className = 'text-[8.5px] text-white font-bold bg-emerald-600 px-2 py-0.5 rounded-lg border border-emerald-700 transition cursor-pointer shadow-2xs';
    } else {
      resetBtn.className = 'text-[8.5px] text-emerald-700 font-bold bg-emerald-50 hover:bg-emerald-100 px-2 py-0.5 rounded-lg border border-emerald-200 transition cursor-pointer';
    }
  }

  const titleEl = document.getElementById('dash-chart-title');
  const subEl = document.getElementById('dash-chart-subtitle');
  const catNames = {
    'ALL': 'Monitoring Ketercapaian Per Tipe Unit (All Kategori)',
    'greasing': 'Monitoring Ketercapaian — Small Track & Big Digger',
    'coal': 'Monitoring Ketercapaian — Washing Coal',
    'non_coal': 'Monitoring Ketercapaian — Washing Non-Coal',
    'rom': 'Monitoring Ketercapaian — Washing ROM Area',
    'aircleaner': 'Monitoring Ketercapaian — Clean Air Cleaner',
    'topup': 'Monitoring Ketercapaian — Top Up Oil',
    'unscheduled': 'Monitoring Ketercapaian — Unscheduled Job Lapangan'
  };
  if (titleEl) titleEl.textContent = catNames[catKey] || 'Monitoring Ketercapaian Per Tipe Unit';
  if (subEl) {
    subEl.textContent = catKey === 'ALL'
      ? 'Tingkat keberhasilan penugasan aktual per tipe unit alat berat terhadap target KPI 95%'
      : `Menampilkan persentase ACH per tipe unit khusus kategori ${(catNames[catKey] || '').replace(/Monitoring Ketercapaian [—-]\s*/, '')}`;
  }

  renderDashboardAchievementChart(catKey);
}

function renderDashboardAchievementChart(selectedCat = 'ALL') {
  const trendCanvas = document.getElementById('chart-achievement-trend');
  if (!trendCanvas || !trendCanvas.getContext || typeof Chart === 'undefined') return;
  const trendCtx = trendCanvas.getContext('2d');
  if (!trendCtx) return;

  const startInput = document.getElementById('dash-filter-start');
  const endInput = document.getElementById('dash-filter-end');
  const clusterSelect = document.getElementById('dash-filter-cluster');
  const shiftSelect = document.getElementById('dash-filter-shift');

  const currentDefWeek = (typeof getMiningWeekRange === 'function') ? getMiningWeekRange(new Date()) : { startDate: '2026-10-11', endDate: '2026-10-17' };
  const startDate = startInput?.value || currentDefWeek.startDate;
  const endDate = endInput?.value || currentDefWeek.endDate;
  const clusterFilter = clusterSelect?.value || 'ALL';
  const shiftFilter = shiftSelect?.value || 'ALL';

  const { schJobs, unschJobs } = getUnifiedDashboardJobs(startDate, endDate, clusterFilter, shiftFilter);

  let targetJobs = [];
  if (selectedCat === 'greasing') {
    targetJobs = schJobs.filter(j => j.cat === 'small' || j.cat === 'digger');
  } else if (selectedCat === 'coal') {
    targetJobs = schJobs.filter(j => j.cat === 'coal');
  } else if (selectedCat === 'non_coal' || selectedCat === 'noncoal') {
    targetJobs = schJobs.filter(j => (j.cat === 'non_coal' || j.cat === 'noncoal' || j.cat === 'wnc') && j.cat !== 'rom' && String(j.cluster || '').toUpperCase().trim() !== 'ROM');
  } else if (selectedCat === 'rom') {
    targetJobs = schJobs.filter(j => j.cat === 'rom' || String(j.cluster || '').toUpperCase().trim() === 'ROM');
  } else if (selectedCat === 'aircleaner') {
    targetJobs = schJobs.filter(j => j.cat === 'aircleaner');
  } else if (selectedCat === 'topup') {
    targetJobs = schJobs.filter(j => j.cat === 'topup');
  } else if (selectedCat === 'unscheduled') {
    targetJobs = unschJobs;
  } else {
    // Default 'ALL': semua pekerjaan SCH
    targetJobs = schJobs;
  }

  // Filter pengaman: abaikan jika ada residu lokal orphan unit yang tidak terdaftar di SCH
  targetJobs = targetJobs.filter(j => {
    if (!j || !j.noLambung) return false;
    // Jika EB56003AMM dengan cluster ROM di topup, abaikan
    if (j.noLambung === 'EB56003AMM' && j.cat === 'topup' && j.cluster === 'ROM' && j.status === 'scheduled') return false;
    return true;
  });

  // Hitung persentase ACH untuk kategori yang dipilih
  const totalCat = targetJobs.length;
  const achCat = targetJobs.filter(j => window.isAchLikeStatus(j)).length;
  const catRateNum = totalCat > 0 ? (achCat / totalCat) * 100 : 0;

  const bigAchEl = document.getElementById('dash-big-ach-rate');
  const kpiBadgeEl = document.getElementById('dash-kpi-status-badge');
  if (bigAchEl) bigAchEl.textContent = totalCat > 0 ? `${catRateNum.toFixed(1)}%` : '0.0%';
  if (kpiBadgeEl) {
    if (totalCat === 0) {
      kpiBadgeEl.textContent = 'Tidak Ada Unit Terdaftar';
      kpiBadgeEl.className = 'text-[10px] font-bold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200';
    } else if (catRateNum >= 95) {
      kpiBadgeEl.textContent = 'KPI Tercapai (=95%)';
      kpiBadgeEl.className = 'text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200';
    } else if (catRateNum >= 85) {
      kpiBadgeEl.textContent = 'On Track (<95%)';
      kpiBadgeEl.className = 'text-[10px] font-bold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200';
    } else {
      kpiBadgeEl.textContent = 'Di Bawah Target (<95%)';
      kpiBadgeEl.className = 'text-[10px] font-bold text-rose-700 bg-rose-50 px-1.5 py-0.5 rounded border border-rose-200';
    }
  }

  // Hitung persentase ACH per Tipe Unit untuk grafik (Hanya dari unit yang benar-benar ada di SCH)
  const unitTypesMap = {};
  targetJobs.forEach(j => {
    let t = getUnitTypeFromMaster(j.noLambung, j.typeUnit || 'Unit');
    if (!t || ['EXCAVATOR', 'BULLDOZER', 'UNIT'].includes(t.toUpperCase())) {
      if (j.typeUnit && !['EXCAVATOR', 'BULLDOZER', 'UNIT'].includes(j.typeUnit.toUpperCase())) {
        t = j.typeUnit;
      } else {
        t = getUnitTypeFromMaster(j.noLambung, 'PPA_PC 2000-8');
      }
    }
    if (!unitTypesMap[t]) {
      unitTypesMap[t] = { total: 0, ach: 0 };
    }
    unitTypesMap[t].total++;
    if (window.isAchLikeStatus(j)) unitTypesMap[t].ach++;
  });

  // Filter KETAT: Hanya tampilkan tipe unit yang terdaftar di SCH (total > 0)
  let typeLabels = Object.keys(unitTypesMap).filter(t => unitTypesMap[t].total > 0);

  // JIKA TIDAK ADA UNIT TERDAFTAR DI SCH: Jangan render bar dummy palsu!
  const emptyStateEl = document.getElementById('chart-achievement-empty-state');

  // JIKA TIDAK ADA UNIT TERDAFTAR DI SCH: Munculkan empty state elegan, jangan render bar dummy palsu!
  if (typeLabels.length === 0) {
    if (achievementTrendChartInstance) {
      achievementTrendChartInstance.destroy();
      achievementTrendChartInstance = null;
    }
    trendCanvas.classList.add('hidden');
    if (emptyStateEl) emptyStateEl.classList.remove('hidden');
    return;
  }

  // Jika ada unit: Munculkan canvas dan sembunyikan empty state
  if (emptyStateEl) emptyStateEl.classList.add('hidden');
  trendCanvas.classList.remove('hidden');

  // Urutkan tipe unit berdasarkan nama agar rapi dan stabil
  typeLabels.sort();

  const typeAchRates = typeLabels.map(t => {
    const data = unitTypesMap[t];
    if (!data || data.total === 0) return 0;
    return Math.round((data.ach / data.total) * 100);
  });

  const kpiTargetLine = typeLabels.map(() => 95);

  if (achievementTrendChartInstance) {
    achievementTrendChartInstance.destroy();
  }

  achievementTrendChartInstance = new Chart(trendCtx, {
    type: 'bar',
    data: {
      labels: typeLabels,
      datasets: [
        {
          type: 'bar',
          label: 'Realisasi ACH (%)',
          data: typeAchRates,
          backgroundColor: typeAchRates.map(v => v >= 95 ? '#10B981' : '#EF4444'),
          borderRadius: 6,
          borderSkipped: false,
          barPercentage: 0.55
        },
        {
          type: 'line',
          label: 'Target KPI (95%)',
          data: kpiTargetLine,
          borderColor: '#047857',
          borderWidth: 1.5,
          borderDash: [4, 4],
          pointRadius: 0,
          fill: false
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: window._hasRenderedTrendChart ? false : { duration: 300 },
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: (ctx) => `${ctx.dataset.label}: ${ctx.raw}%`
          }
        }
      },
      scales: {
        y: {
          min: 0,
          max: 100,
          grid: { color: '#F1F5F9' },
          ticks: { callback: v => v + '%', font: { size: 10.5, weight: 'bold' }, color: '#475569' }
        },
        x: {
          grid: { display: false },
          ticks: { font: { size: 12, weight: 'bold' }, color: '#1E293B', maxRotation: 25, minRotation: 0 }
        }
      }
    }
  });
  window._hasRenderedTrendChart = true;
}

function renderArmadaJobChart() {
  const canvas = document.getElementById('chart-armada-donut');
  if (!canvas || !canvas.getContext || typeof Chart === 'undefined') return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const unitType = document.getElementById('dash-armada-unit-filter')?.value || 'ALL';
  const clusterFilter = document.getElementById('dash-armada-cluster-filter')?.value || 'ALL';

  const startInput = document.getElementById('dash-filter-start');
  const endInput = document.getElementById('dash-filter-end');
  const shiftSelect = document.getElementById('dash-filter-shift');

  const currentDefWeek = (typeof getMiningWeekRange === 'function') ? getMiningWeekRange(new Date()) : { startDate: '2026-10-11', endDate: '2026-10-17' };
  const startDate = startInput?.value || currentDefWeek.startDate;
  const endDate = endInput?.value || currentDefWeek.endDate;
  const shiftFilter = shiftSelect?.value || 'ALL';

  // Status selesai (ACH / DONE / SERVICE)
  const isAchStatus = (j) => {
    if (!j) return false;
    const s = String(j.status_final || j.status || '').toLowerCase();
    return s === 'ach' || s === 'achieved' || s === 'done' || s === 'service';
  };

  // Helper durasi menit per job aktual
  const getJobDurationMins = (job) => {
    if (!job) return 0;
    if (typeof job.durasiMins === 'number' && !isNaN(job.durasiMins)) return job.durasiMins;
    if (typeof job.durationMins === 'number' && !isNaN(job.durationMins)) return job.durationMins;
    if (typeof job.durasi === 'number' && !isNaN(job.durasi)) return job.durasi;
    const start = job.jamStart || job.jam_start || job.start;
    const end = job.jamEnd || job.jam_end || job.finish || job.end;
    if (!start || !end || start === '-' || end === '-') {
      if (job.waktu && String(job.waktu).includes('s/d')) {
        const parts = String(job.waktu).split('s/d');
        const cleanStart = parts[0].trim().replace('.', ':');
        const cleanEnd = parts[1].trim().replace('.', ':');
        const p1 = cleanStart.split(':');
        const p2 = cleanEnd.split(':');
        if (p1.length >= 2 && p2.length >= 2) {
          const h1 = parseInt(p1[0], 10);
          const m1 = parseInt(p1[1], 10);
          const h2 = parseInt(p2[0], 10);
          const m2 = parseInt(p2[1], 10);
          if (!isNaN(h1) && !isNaN(m1) && !isNaN(h2) && !isNaN(m2)) {
            let diff = (h2 * 60 + m2) - (h1 * 60 + m1);
            if (diff < 0) diff += 24 * 60;
            return diff;
          }
        }
      }
      return 0;
    }
    const cleanStart = String(start).replace('.', ':').trim();
    const cleanEnd = String(end).replace('.', ':').trim();
    const p1 = cleanStart.split(':');
    const p2 = cleanEnd.split(':');
    if (p1.length < 2 || p2.length < 2) return 0;
    const h1 = parseInt(p1[0], 10);
    const m1 = parseInt(p1[1], 10);
    const h2 = parseInt(p2[0], 10);
    const m2 = parseInt(p2[1], 10);
    if (isNaN(h1) || isNaN(m1) || isNaN(h2) || isNaN(m2)) return 0;
    let diff = (h2 * 60 + m2) - (h1 * 60 + m1);
    if (diff < 0) diff += 24 * 60;
    return diff;
  };

  // Ambil kandidat job terpadu (SCH & UNSCH) yang telah disaring tanggal & shift
  const { schJobs, unschJobs } = getUnifiedDashboardJobs(startDate, endDate, 'ALL', shiftFilter);
  const allCandidateJobs = [...schJobs, ...unschJobs];

  const armadaMap = {};
  const seenJobKeys = new Set();

  allCandidateJobs.forEach(j => {
    if (!isAchStatus(j)) return;

    const jId = String(j.id || j.job_id || '');
    const jNo = String(j.noLambung || j.no_lambung || '').trim().toUpperCase();
    const isUnsch = (typeof isUnscheduledJob === 'function') ? isUnscheduledJob(j) : (j.isUnscheduled || j.type === 'UNSCHEDULED');
    const jDate = isUnsch
      ? (j.tanggalRealisasi || j.tanggal_eksekusi || j.tanggal || '')
      : (typeof extractPlanDateFromJob === 'function' ? extractPlanDateFromJob(j) : (j.tanggal_rencana || j.tanggal || j.tanggalRealisasi || ''));
    const jShift = String(j.shift || j.shift_rencana || 1);
    const jCat = String(j.cat || '').trim().toLowerCase();
    const uKey = (jNo && jDate) ? `${jNo}_${jDate}_${jShift}_${jCat}` : jId;

    if (seenJobKeys.has(uKey)) return;

    // Ambil nama unit armada yang valid (LT / WT)
    const armada = (typeof resolveJobArmada === 'function') ? resolveJobArmada(j) : ((j.armada || j.armada_unit || j.wtUnit || j.ltUnit || '').trim().toUpperCase());
    if (!armada || armada === '-' || armada.startsWith('--')) return;

    // Filter tipe armada: ALL, LT, WT
    const isArmadaWt = (typeof isArmadaWaterTruck === 'function') ? isArmadaWaterTruck(armada) : armada.startsWith('WT');
    if (unitType === 'LT' && isArmadaWt) return;
    if (unitType === 'WT' && !isArmadaWt) return;

    // Filter Cluster
    if (clusterFilter !== 'ALL') {
      const armadaMasterCluster = (typeof getArmadaRegisteredCluster === 'function') ? getArmadaRegisteredCluster(armada) : null;
      if (armadaMasterCluster) {
        if (!isClusterMatchFilter(armadaMasterCluster, clusterFilter)) return;
      } else {
        if (!isClusterMatchFilter(j.cluster, clusterFilter)) return;
      }
    }

    seenJobKeys.add(uKey);

    if (!armadaMap[armada]) {
      armadaMap[armada] = { name: armada, count: 0, totalMins: 0 };
    }
    armadaMap[armada].count += 1;
    armadaMap[armada].totalMins += getJobDurationMins(j);
  });

  // Sinkron dengan data aktual murni (tanpa penambahan buatan):
  // Urutan: Beban job selesai terbanyak di atas, jika seri urutkan durasi aktual tertinggi
  const sortedArmada = Object.values(armadaMap).map(item => {
    const durasiHours = item.totalMins / 60;
    return {
      name: item.name,
      count: item.count,
      totalMins: item.totalMins,
      durasiHours: durasiHours
    };
  }).sort((a, b) => {
    if (b.count !== a.count) {
      return b.count - a.count;
    }
    return b.totalMins - a.totalMins;
  });

  const totalJobs = sortedArmada.reduce((acc, curr) => acc + curr.count, 0);

  const donutTotalEl = document.getElementById('dash-armada-donut-total');
  const donutUnitEl = document.getElementById('dash-armada-donut-unit');
  if (donutTotalEl) donutTotalEl.textContent = totalJobs;
  if (donutUnitEl) {
    if (unitType === 'ALL') donutUnitEl.textContent = 'Semua Armada';
    else if (unitType === 'WT') donutUnitEl.textContent = 'WT Jobs';
    else donutUnitEl.textContent = 'LT Jobs';
  }

  const footerCountEl = document.getElementById('dash-armada-footer-count');
  if (footerCountEl) {
    footerCountEl.textContent = totalJobs > 0 ? (sortedArmada.length + ' Armada Selesai') : '0 Armada Selesai';
  }

  if (armadaDonutChartInstance) armadaDonutChartInstance.destroy();

  const palette = ['#10B981', '#3B82F6', '#F59E0B', '#8B5CF6', '#EC4899', '#06B6D4', '#64748B'];

  // Format durasi aktual murni: Menit jika < 60 mnt, Jam jika >= 60 mnt
  const formatActualDurasi = (totalMins) => {
    if (!totalMins || totalMins <= 0) return '0 mnt';
    if (totalMins >= 60) {
      return Number((totalMins / 60).toFixed(1)) + ' Jam';
    }
    return Math.round(totalMins) + ' mnt';
  };

  if (totalJobs === 0) {
    armadaDonutChartInstance = new Chart(ctx, {
      type: 'doughnut',
      data: {
        labels: ['Belum Ada Job ACH'],
        datasets: [{
          data: [1],
          backgroundColor: ['#E2E8F0'],
          borderWidth: 1,
          borderColor: '#FFFFFF'
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: window._hasRenderedArmadaChart ? false : { duration: 300 },
        cutout: '72%',
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: () => ' 0 Job Selesai (Menunggu realisasi tim lapangan)'
            }
          }
        }
      }
    });
  } else {
    armadaDonutChartInstance = new Chart(ctx, {
      type: 'doughnut',
      data: {
        labels: sortedArmada.map(item => item.name),
        datasets: [{
          data: sortedArmada.map(item => item.count),
          backgroundColor: sortedArmada.map((_, idx) => palette[idx % palette.length]),
          borderWidth: 2,
          borderColor: '#FFFFFF'
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: window._hasRenderedArmadaChart ? false : { duration: 300 },
        cutout: '72%',
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (c) => {
                const item = sortedArmada[c.dataIndex];
                const durText = item ? formatActualDurasi(item.totalMins) : '';
                const pct = totalJobs > 0 ? Math.round((c.raw / totalJobs) * 100) : 0;
                return ' ' + c.label + ': ' + c.raw + ' Jobs (' + pct + '%) | Durasi: ' + durText;
              }
            }
          }
        }
      }
    });
  }
  window._hasRenderedArmadaChart = true;

  const progressListEl = document.getElementById('dash-armada-progress-list');
  if (progressListEl) {
    progressListEl.innerHTML = '';
    if (sortedArmada.length === 0) {
      progressListEl.innerHTML = '<div class="py-4 text-center text-slate-400 italic text-[11px]">Belum ada job armada yang diselesaikan (ACH). Menunggu realisasi checklist digital tim lapangan.</div>';
    } else {
      const isExpanded = Boolean(window._isArmadaListExpanded);
      const limit = 10;
      const hasMore = sortedArmada.length > limit;

      sortedArmada.forEach((item, idx) => {
        const pct = totalJobs > 0 ? Math.round((item.count / totalJobs) * 100) : 0;
        const barColor = palette[idx % palette.length];
        const durFormatted = formatActualDurasi(item.totalMins);
        const rankBg = idx === 0 ? 'bg-amber-100 text-amber-800' : (idx === 1 ? 'bg-slate-200 text-slate-700' : (idx === 2 ? 'bg-amber-50 text-amber-900' : 'bg-slate-100 text-slate-600'));

        const isExtra = idx >= limit;
        const div = document.createElement('div');
        div.className = `space-y-1 ${isExtra && !isExpanded ? 'hidden' : ''}`;
        if (isExtra) div.setAttribute('data-armada-extra', 'true');

        div.innerHTML = `
        <div class="flex items-center justify-between text-xs font-semibold">
          <span class="font-bold text-slate-800 font-mono flex items-center gap-1.5">
            <span class="inline-flex items-center justify-center w-4 h-4 rounded text-[9px] font-black ${rankBg}">#${idx + 1}</span>
            ${item.name}
          </span>
          <span class="font-mono text-slate-500 text-[11px] sm:text-xs">
            <span>${item.count} Job (${pct}%)</span>
            <span class="text-slate-300 mx-1">|</span>
            <span class="font-bold text-slate-900">${durFormatted}</span>
          </span>
        </div>
        <div class="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
          <div class="h-full rounded-full transition-all duration-300" style="width: ${pct}%; background-color: ${barColor}"></div>
        </div>
      `;
        progressListEl.appendChild(div);
      });

      // Tombol panah bawah bantu jika armada lebih dari 10 unit
      if (hasMore) {
        const remainingCount = sortedArmada.length - limit;
        const toggleDiv = document.createElement('div');
        toggleDiv.className = 'pt-2 flex items-center justify-center';
        toggleDiv.innerHTML = `
          <button type="button" onclick="toggleArmadaListExpand()" 
            class="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[11px] transition cursor-pointer shadow-2xs">
            <span>${isExpanded ? 'Tampilkan 10 Teratas' : `Lihat ${remainingCount} Armada Lainnya`}</span>
            <svg class="w-3.5 h-3.5 transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''}" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M19 9l-7 7-7-7"></path>
            </svg>
          </button>
        `;
        progressListEl.appendChild(toggleDiv);
      }
    }
  }
}

function toggleArmadaListExpand() {
  window._isArmadaListExpanded = !window._isArmadaListExpanded;
  if (typeof renderArmadaJobChart === 'function') {
    renderArmadaJobChart();
  }
}
window.toggleArmadaListExpand = toggleArmadaListExpand;


function syncMasterOperatorsWithUsers() {
  if (!Array.isArray(state.masterOperators)) {
    state.masterOperators = [];
  }

  const existingNrpMap = new Map();
  state.masterOperators.forEach(op => {
    if (op.nrp) existingNrpMap.set(String(op.nrp).toUpperCase().trim(), op);
  });

  let changed = false;

  // Sinkronkan nomor WA dari state.masterUsers jika ada kontak yang nomor WA-nya belum terisi
  if (Array.isArray(state.masterUsers) && state.masterUsers.length > 0) {
    state.masterUsers.forEach(u => {
      if (!u.nrp) return;
      const nrpKey = String(u.nrp).toUpperCase().trim();
      if (existingNrpMap.has(nrpKey)) {
        const existing = existingNrpMap.get(nrpKey);
        if ((!existing.noWa || existing.noWa === '-') && (u.noWa || u.telepon)) {
          existing.noWa = u.noWa || u.telepon;
          changed = true;
        }
      }
    });
  }

  if (changed) {
    safeStorage.setItem('SE_MASTER_OPERATORS', JSON.stringify(state.masterOperators));
  }
}
window.syncMasterOperatorsWithUsers = syncMasterOperatorsWithUsers;

function renderMasterOperatorsTable() {
  const tbody = document.getElementById('master-operators-tbody');
  const thSelect = document.getElementById('th-operators-select');
  const selectAllCheckbox = document.getElementById('operators-select-all');
  const countBadge = document.getElementById('operators-count-badge');
  if (!tbody) return;

  syncMasterOperatorsWithUsers();

  if (!state.masterOperatorsPagination) {
    state.masterOperatorsPagination = { page: 1, pageSize: 50 };
  }

  const search = (document.getElementById('search-operator-input')?.value || '').toLowerCase().trim();
  let list = state.masterOperators || [];

  if (search) {
    list = list.filter(o =>
      (o.nrp && o.nrp.toLowerCase().includes(search)) ||
      (o.nama && o.nama.toLowerCase().includes(search)) ||
      (o.noWa && o.noWa.toLowerCase().includes(search))
    );
  }

  const totalItems = list.length;
  if (countBadge) countBadge.textContent = 'Total: ' + totalItems + ' Kontak Produksi';

  if (thSelect) {
    if (state.isOperatorsSelectMode) thSelect.classList.remove('hidden');
    else thSelect.classList.add('hidden');
  }

  const pageSizeSelect = document.getElementById('master-operators-page-size');
  let pageSizeVal = state.masterOperatorsPagination.pageSize;
  if (pageSizeSelect && pageSizeSelect.value) {
    pageSizeVal = pageSizeSelect.value === 'ALL' ? 'ALL' : (parseInt(pageSizeSelect.value) || 50);
    state.masterOperatorsPagination.pageSize = pageSizeVal;
  }

  let pageSize = pageSizeVal === 'ALL' ? totalItems : (parseInt(pageSizeVal) || 50);
  if (pageSize <= 0) pageSize = 50;

  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  if (state.masterOperatorsPagination.page > totalPages) state.masterOperatorsPagination.page = totalPages;
  if (state.masterOperatorsPagination.page < 1) state.masterOperatorsPagination.page = 1;
  const currentPage = state.masterOperatorsPagination.page;

  const startIndex = (currentPage - 1) * pageSize;
  const endIndex = Math.min(startIndex + pageSize, totalItems);
  const pageList = pageSizeVal === 'ALL' ? list : list.slice(startIndex, endIndex);

  tbody.innerHTML = '';
  if (totalItems === 0) {
    tbody.innerHTML = '<tr><td colspan="' + (state.isOperatorsSelectMode ? 6 : 5) + '" class="py-6 text-center text-slate-400 italic text-[11px]">Tidak ada data kontak produksi yang cocok</td></tr>';
    if (selectAllCheckbox) selectAllCheckbox.checked = false;
    updateOperatorsBulkActionBar();
    const footerCount = document.getElementById('master-operators-footer-count');
    if (footerCount) footerCount.innerHTML = 'Menampilkan <strong class="text-slate-800">0</strong> data dari total <strong class="text-slate-800">' + (state.masterOperators || []).length + '</strong>';
    renderMasterOperatorsPagination(1, 1);
    return;
  }

  const footerCount = document.getElementById('master-operators-footer-count');
  if (footerCount) {
    if (pageSizeVal === 'ALL') {
      footerCount.innerHTML = 'Menampilkan seluruh <strong class="text-slate-800">' + totalItems + ' data</strong> yang tersimpan di sistem';
    } else {
      footerCount.innerHTML = 'Menampilkan data <strong class="text-slate-800">' + (startIndex + 1) + ' - ' + endIndex + '</strong> dari total <strong class="text-slate-800">' + totalItems + '</strong> (Halaman ' + currentPage + ' dari ' + totalPages + ')';
    }
  }

  let allChecked = true;
  pageList.forEach((op, idx) => {
    const rowNumber = startIndex + idx + 1;
    const opId = String(op.id || ('OPT-' + op.nrp));
    const isChecked = state.selectedOperatorIds.has(opId) || (op.nrp && state.selectedOperatorIds.has(String(op.nrp)));
    if (!isChecked) allChecked = false;
    const cleanWa = formatWaClean(op.noWa);

    const tr = document.createElement('tr');
    tr.className = 'hover:bg-slate-50 transition align-middle font-medium text-[11px] ' + (isChecked ? 'bg-amber-50/60' : '');
    tr.innerHTML = `
      ${state.isOperatorsSelectMode ? `
        <td class="py-2.5 px-3 text-center">
          <input 
            type="checkbox" 
            value="${opId}" 
            ${isChecked ? 'checked' : ''} 
            onchange="toggleSelectOperatorRow('${opId}', this.checked)" 
            class="w-4 h-4 rounded text-brand-600 focus:ring-brand-500 cursor-pointer"
          >
        </td>
      ` : ''}
      <td class="py-2.5 px-4 text-center text-slate-400 font-mono text-[11px] font-semibold">${rowNumber}</td>
      <td class="py-2.5 px-4 font-mono font-bold text-slate-900">${op.nrp}</td>
      <td class="py-2.5 px-4 font-bold text-slate-900">${op.nama}</td>
      <td class="py-2.5 px-4">
        <div class="flex items-center space-x-2">
          <span class="font-mono text-slate-700 font-semibold">${op.noWa || '-'}</span>
          ${op.noWa ? `
            <button type="button" onclick="copyContactNumber('${op.noWa}')" class="p-1 rounded-md bg-emerald-50 hover:bg-emerald-100 text-emerald-700 hover:text-emerald-900 border border-emerald-200/80 transition shadow-2xs inline-flex items-center justify-center cursor-pointer hover:scale-110 active:scale-95" title="Salin Nomor Kontak">
              <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"></path>
              </svg>
            </button>
          ` : ''}
          ${cleanWa ? `
            <a href="https://wa.me/${cleanWa}" target="_blank" rel="noopener noreferrer" class="px-2 py-0.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-[10px] font-bold flex items-center space-x-1 transition shadow-2xs cursor-pointer" title="Kirim Pesan WhatsApp">
              <span>Chat WA</span>
              <span>&rarr;</span>
            </a>
          ` : ''}
        </div>
      </td>
      <td class="py-2.5 px-4 text-center space-x-1.5">
        <button type="button" onclick="openEditOperatorModal('${opId}')" class="p-1 rounded-lg text-slate-500 hover:text-brand-800 hover:bg-slate-100 transition inline-flex items-center justify-center cursor-pointer" title="Edit Data Operator">
          <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z"></path></svg>
        </button>
        <button type="button" onclick="promptDeleteMasterOperator('${opId}')" class="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition inline-flex items-center justify-center cursor-pointer" title="Hapus Operator">
          <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg>
        </button>
      </td>
    `;
    tbody.appendChild(tr);
  });

  if (selectAllCheckbox) {
    selectAllCheckbox.checked = (pageList.length > 0 && allChecked);
  }
  updateOperatorsBulkActionBar();
  renderMasterOperatorsPagination(totalPages, currentPage);
}

function renderMasterOperatorsPagination(totalPages, currentPage) {
  const container = document.getElementById('master-operators-pagination-controls');
  if (!container) return;

  if (totalPages <= 1) {
    container.innerHTML = '';
    return;
  }

  let html = '';
  const isPrevDisabled = (currentPage <= 1);
  html += `
    <button 
      type="button" 
      onclick="${!isPrevDisabled ? `goToMasterOperatorsPage(${currentPage - 1})` : ''}"
      ${isPrevDisabled ? 'disabled' : ''}
      class="px-2.5 py-1.5 rounded-lg border text-xs font-bold transition flex items-center space-x-1 ${isPrevDisabled
      ? 'bg-slate-100/60 text-slate-300 border-slate-200/50 cursor-not-allowed'
      : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-200 shadow-2xs cursor-pointer'
    }"
      title="Halaman Sebelumnya"
    >
      <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M15 19l-7-7 7-7"/>
      </svg>
      <span class="hidden sm:inline">Sebelumnya</span>
    </button>
  `;

  const delta = 2;
  const pages = [];
  for (let i = 1; i <= totalPages; i++) {
    if (i === 1 || i === totalPages || (i >= currentPage - delta && i <= currentPage + delta)) {
      pages.push(i);
    } else if (pages[pages.length - 1] !== '...' && (i < currentPage - delta || i > currentPage + delta)) {
      pages.push('...');
    }
  }

  pages.forEach(p => {
    if (p === '...') {
      html += '<span class="px-2 py-1 text-slate-400 text-xs font-bold select-none">...</span>';
    } else if (p === currentPage) {
      html += `
        <button 
          type="button" 
          class="px-3 py-1.5 rounded-lg bg-brand-600 text-white font-black text-xs shadow-xs cursor-default"
          title="Halaman ${p} (Aktif)"
        >
          ${p}
        </button>
      `;
    } else {
      html += `
        <button 
          type="button" 
          onclick="goToMasterOperatorsPage(${p})"
          class="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs border border-slate-200 shadow-2xs transition cursor-pointer hover:border-brand-300"
          title="Menuju ke Halaman ${p}"
        >
          ${p}
        </button>
      `;
    }
  });

  const isNextDisabled = (currentPage >= totalPages);
  html += `
    <button 
      type="button" 
      onclick="${!isNextDisabled ? `goToMasterOperatorsPage(${currentPage + 1})` : ''}"
      ${isNextDisabled ? 'disabled' : ''}
      class="px-2.5 py-1.5 rounded-lg border text-xs font-bold transition flex items-center space-x-1 ${isNextDisabled
      ? 'bg-slate-100/60 text-slate-300 border-slate-200/50 cursor-not-allowed'
      : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-200 shadow-2xs cursor-pointer'
    }"
      title="Halaman Selanjutnya"
    >
      <span class="hidden sm:inline">Selanjutnya</span>
      <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M9 5l7 7-7 7"/>
      </svg>
    </button>
  `;

  container.innerHTML = html;
}

function goToMasterOperatorsPage(page) {
  if (!state.masterOperatorsPagination) {
    state.masterOperatorsPagination = { page: 1, pageSize: 50 };
  }
  state.masterOperatorsPagination.page = parseInt(page) || 1;
  renderMasterOperatorsTable();

  const tableWrapper = document.getElementById('master-operators-tbody')?.closest('.overflow-x-auto');
  if (tableWrapper) {
    tableWrapper.scrollTo({ top: 0, behavior: 'smooth' });
  }
}

function changeMasterOperatorsPageSize(newSize) {
  if (!state.masterOperatorsPagination) {
    state.masterOperatorsPagination = { page: 1, pageSize: 50 };
  }
  state.masterOperatorsPagination.pageSize = newSize === 'ALL' ? 'ALL' : (parseInt(newSize) || 50);
  state.masterOperatorsPagination.page = 1;
  renderMasterOperatorsTable();
}

function handleMasterOperatorsSearchChange() {
  if (state.masterOperatorsPagination) state.masterOperatorsPagination.page = 1;
  renderMasterOperatorsTable();
}

function toggleOperatorsSelectMode() {
  state.isOperatorsSelectMode = !state.isOperatorsSelectMode;
  const btnText = document.getElementById('btn-toggle-select-operators-text');
  const btn = document.getElementById('btn-toggle-select-operators');
  const bar = document.getElementById('operators-bulk-actions-bar');

  if (state.isOperatorsSelectMode) {
    if (btnText) btnText.textContent = 'Selesai Pilih';
    if (btn) btn.className = 'px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs flex items-center space-x-1.5 transition cursor-pointer shadow-sm';
    if (bar) bar.classList.remove('hidden');
  } else {
    if (btnText) btnText.textContent = 'Akses Edit / Pilih Masal';
    if (btn) btn.className = 'px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs flex items-center space-x-1.5 transition cursor-pointer shadow-2xs';
    if (bar) bar.classList.add('hidden');
    state.selectedOperatorIds.clear();
  }
  renderMasterOperatorsTable();
}

function cancelOperatorsSelectMode() {
  state.isOperatorsSelectMode = false;
  state.selectedOperatorIds.clear();
  const btnText = document.getElementById('btn-toggle-select-operators-text');
  const btn = document.getElementById('btn-toggle-select-operators');
  const bar = document.getElementById('operators-bulk-actions-bar');
  if (btnText) btnText.textContent = 'Akses Edit / Pilih Masal';
  if (btn) btn.className = 'px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs flex items-center space-x-1.5 transition cursor-pointer shadow-2xs';
  if (bar) bar.classList.add('hidden');
  renderMasterOperatorsTable();
}

function toggleSelectOperatorRow(opId, checked) {
  const idStr = String(opId);
  if (checked) {
    state.selectedOperatorIds.add(idStr);
  } else {
    state.selectedOperatorIds.delete(idStr);
  }
  updateOperatorsBulkActionBar();
}

function toggleSelectAllOperators(checked) {
  const search = (document.getElementById('search-operator-input')?.value || '').toLowerCase().trim();
  let list = state.masterOperators || [];
  if (search) {
    list = list.filter(o =>
      (o.nrp && o.nrp.toLowerCase().includes(search)) ||
      (o.nama && o.nama.toLowerCase().includes(search)) ||
      (o.noWa && o.noWa.toLowerCase().includes(search))
    );
  }
  list.forEach(op => {
    const idStr = String(op.id || ('OPT-' + op.nrp));
    if (checked) {
      state.selectedOperatorIds.add(idStr);
    } else {
      state.selectedOperatorIds.delete(idStr);
    }
  });
  renderMasterOperatorsTable();
}

function updateOperatorsBulkActionBar() {
  const countEl = document.getElementById('operators-selected-count');
  if (countEl) countEl.textContent = `${state.selectedOperatorIds.size} OPT Terpilih`;
}

function promptBulkDeleteOperators() {
  // Fallback cerdas: jika Set kosong tapi checkbox di tabel tercentang
  if (state.selectedOperatorIds.size === 0) {
    const checkedBoxes = document.querySelectorAll('#master-operators-tbody input[type="checkbox"]:checked');
    if (checkedBoxes && checkedBoxes.length > 0) {
      checkedBoxes.forEach(cb => {
        if (cb.value) state.selectedOperatorIds.add(String(cb.value));
      });
      updateOperatorsBulkActionBar();
    }
  }

  if (state.selectedOperatorIds.size === 0) {
    showToast('Pilih setidaknya satu operator untuk dihapus!', 'warning');
    return;
  }
  const descEl = document.getElementById('bulk-operators-delete-desc');
  if (descEl) {
    descEl.textContent = `Apakah Anda yakin ingin menghapus ${state.selectedOperatorIds.size} operator yang dipilih dari database? Tindakan ini tidak dapat dibatalkan.`;
  }
  toggleModal('modal-confirm-bulk-delete-operators', true);
}

async function executeBulkDeleteOperators() {
  // Fallback pastikan Set terisi jika ada checkbox DOM
  if (state.selectedOperatorIds.size === 0) {
    const checkedBoxes = document.querySelectorAll('#master-operators-tbody input[type="checkbox"]:checked');
    if (checkedBoxes && checkedBoxes.length > 0) {
      checkedBoxes.forEach(cb => {
        if (cb.value) state.selectedOperatorIds.add(String(cb.value));
      });
    }
  }

  const deleteCount = state.selectedOperatorIds.size;
  if (deleteCount === 0) {
    showToast('Pilih setidaknya satu operator untuk dihapus!', 'warning');
    return;
  }

  const selectedIds = Array.from(state.selectedOperatorIds).map(String);
  const targets = (state.masterOperators || []).filter(o => {
    const opId = String(o.id || ('OPT-' + o.nrp));
    return selectedIds.includes(opId) || (o.nrp && selectedIds.includes(String(o.nrp)));
  });
  const nrpsToDelete = targets.map(o => o.nrp).filter(Boolean);

  // 1. Hapus dari Supabase jika online
  if (state.supabaseClient && nrpsToDelete.length > 0) {
    showToast(`Menghapus ${deleteCount} kontak produksi dari cloud...`, "info");
    try {
      const chunkSize = 100;
      for (let i = 0; i < nrpsToDelete.length; i += chunkSize) {
        const chunk = nrpsToDelete.slice(i, i + chunkSize);
        await Promise.allSettled([
          state.supabaseClient.from("master_operators").delete().in("nrp", chunk),
          state.supabaseClient.from("master_kontak_pro").delete().in("nrp", chunk)
        ]);
      }
      console.log(`[Supabase Bulk Delete OK] ${nrpsToDelete.length} kontak terhapus dari cloud.`);
    } catch (supaErr) {
      console.warn("[Supabase Bulk Delete Operators Error]", supaErr);
    }
  }

  // 2. Hapus dari memory state (memperbaiki typo op.nrp -> o.nrp)
  state.masterOperators = (state.masterOperators || []).filter(o => {
    const opId = String(o.id || ("OPT-" + o.nrp));
    return !selectedIds.includes(opId) && (!o.nrp || !nrpsToDelete.includes(o.nrp));
  });

  // 3. Simpan ke local storage
  safeStorage.setItem("SE_MASTER_OPERATORS", JSON.stringify(state.masterOperators));
  safeStorage.setItem("SE_MASTER_DATA_TS", String(Date.now()));

  // 4. Bersihkan seleksi
  state.selectedOperatorIds.clear();
  toggleModal("modal-confirm-bulk-delete-operators", false);
  showToast(`Berhasil menghapus ${deleteCount} kontak produksi secara masal!`, "success");

  // 5. Render ulang kedua tabel kontak seketika
  renderMasterOperatorsTable();
  if (typeof renderMpKontakProTable === "function") renderMpKontakProTable();
  if (typeof notifyDataChanged === "function") notifyDataChanged();
}

function openAddOperatorModal() {
  document.getElementById("operator-form-id").value = "";
  document.getElementById("operator-modal-title").textContent = "Tambah OPT Baru";
  document.getElementById("operator-form-nrp").value = "";
  document.getElementById("operator-form-nama").value = "";
  document.getElementById("operator-form-nowa").value = "";
  toggleModal("modal-operator-form", true);
}

function openEditOperatorModal(id) {
  const idStr = String(id);
  const op = (state.masterOperators || []).find(o => String(o.id || ("OPT-" + o.nrp)) === idStr || String(o.id) === idStr);
  if (!op) return;
  document.getElementById("operator-form-id").value = op.id || ("OPT-" + op.nrp);
  document.getElementById("operator-modal-title").textContent = "Edit Data Operator";
  document.getElementById("operator-form-nrp").value = op.nrp || "";
  document.getElementById("operator-form-nama").value = op.nama || "";
  document.getElementById("operator-form-nowa").value = op.noWa || "";
  toggleModal("modal-operator-form", true);
}

async function handleSaveOperator(event) {
  if (event) event.preventDefault();
  if (state.currentUser?.role !== "admin") {
    showToast("Akses ditolak: Hanya Admin yang dapat mengelola Kontak Produksi!", "error");
    return;
  }
  const id = document.getElementById("operator-form-id")?.value;
  const nrp = (document.getElementById("operator-form-nrp")?.value || "").trim().toUpperCase();
  const nama = (document.getElementById("operator-form-nama")?.value || "").trim();
  const noWa = (document.getElementById("operator-form-nowa")?.value || "").trim();

  if (!nrp || !nama) {
    showToast("NRP dan Nama operator wajib diisi!", "warning");
    return;
  }

  if (!Array.isArray(state.masterOperators)) state.masterOperators = [];

  let isNew = false;
  if (id) {
    const idStr = String(id);
    const idx = state.masterOperators.findIndex(o => String(o.id || ("OPT-" + o.nrp)) === idStr || String(o.id) === idStr);
    if (idx !== -1) {
      state.masterOperators[idx].nrp = nrp;
      state.masterOperators[idx].nama = nama;
      state.masterOperators[idx].noWa = noWa;
    } else {
      state.masterOperators.push({ id: idStr, nrp, nama, noWa, cluster: "Selatan", statusAktif: true });
    }
  } else {
    const exists = state.masterOperators.some(o => String(o.nrp).toUpperCase() === nrp);
    if (exists) {
      showToast(`NRP operator ${nrp} sudah terdaftar! Gunakan tombol Edit jika ingin memperbarui.`, "warning");
      return;
    }
    isNew = true;
    state.masterOperators.push({
      id: "OPT-" + nrp,
      nrp,
      nama,
      noWa,
      cluster: "Selatan",
      statusAktif: true
    });
  }

  safeStorage.setItem("SE_MASTER_OPERATORS", JSON.stringify(state.masterOperators));
  safeStorage.setItem("SE_MASTER_DATA_TS", String(Date.now()));

  // Simpan langsung ke Supabase (master_operators & fallback master_kontak_pro) jika online
  let cloudSynced = false;
  if (state.supabaseClient) {
    const payload = {
      nrp,
      nama,
      no_wa: noWa,
      jabatan: "Operator",
      cluster: "Selatan",
      status_aktif: true,
      updated_at: new Date().toISOString()
    };
    try {
      // 1. Coba upsert ke master_operators
      const resOps = await state.supabaseClient
        .from("master_operators")
        .upsert(payload, { onConflict: "nrp" });
      if (!resOps.error) {
        cloudSynced = true;
        console.log("[Supabase Save Operator OK via master_operators]", nrp, nama);
      } else {
        console.error("[Supabase Save Operator Error]", resOps.error);
        showToast(`Tersimpan di lokal, namun gagal sinkron ke cloud: ${resOps.error.message}`, "warning");
      }
    } catch (supaErr) {
      console.error("[Supabase Save Operator Exception]", supaErr);
      showToast("Tersimpan di lokal (Gagal koneksi ke Supabase)", "warning");
    }
  }

  toggleModal("modal-operator-form", false);
  showToast(cloudSynced ? `Kontak operator ${nama} (${nrp}) berhasil disimpan ke Cloud & Lokal!` : `Kontak operator ${nama} (${nrp}) berhasil disimpan!`, "success");

  // Render ulang kedua tabel kontak produksi seketika
  renderMasterOperatorsTable();
  if (typeof renderMpKontakProTable === "function") renderMpKontakProTable();
  if (typeof notifyDataChanged === "function") notifyDataChanged();
  // Catatan: master_operators tidak memakai JOB_SIGNAL agar tidak memicu query view jobs (HTTP 406) di perangkat lain
}

function promptDeleteMasterOperator(id) {
  const idStr = String(id);
  state.currentDeletingOperatorId = idStr;
  const op = state.masterOperators.find(o => String(o.id || ("OPT-" + o.nrp)) === idStr || String(o.id) === idStr);
  const descEl = document.getElementById("delete-operator-confirm-desc");
  if (descEl && op) {
    descEl.textContent = `Apakah Anda yakin ingin menghapus data operator ${op.nama} (${op.nrp})?`;
  }
  toggleModal("modal-confirm-delete-operator", true);
}

async function executeDeleteMasterOperator() {
  const id = String(state.currentDeletingOperatorId);
  if (!id) return;
  const target = state.masterOperators.find(o => String(o.id || ("OPT-" + o.nrp)) === id || String(o.id) === id);
  state.masterOperators = state.masterOperators.filter(o => String(o.id || ("OPT-" + o.nrp)) !== id && String(o.id) !== id);
  safeStorage.setItem("SE_MASTER_OPERATORS", JSON.stringify(state.masterOperators));
  safeStorage.setItem("SE_MASTER_DATA_TS", String(Date.now()));

  if (state.supabaseClient && target && target.nrp) {
    try {
      await Promise.allSettled([
        state.supabaseClient.from("master_operators").delete().eq("nrp", target.nrp),
        state.supabaseClient.from("master_kontak_pro").delete().eq("nrp", target.nrp)
      ]);
      console.log("[Supabase Delete Operator OK]", target.nrp);
    } catch (delErr) {
      console.warn("[Supabase Delete Operator Warning]", delErr);
    }
  }
  toggleModal("modal-confirm-delete-operator", false);
  showToast("Data kontak produksi berhasil dihapus!", "info");

  renderMasterOperatorsTable();
  if (typeof renderMpKontakProTable === "function") renderMpKontakProTable();
  if (typeof notifyDataChanged === "function") notifyDataChanged();
  // Catatan: master_operators tidak memakai JOB_SIGNAL agar tidak memicu error HTTP 406 di perangkat lain
}
function openImportOperatorsModal() {
  state.parsedOperatorsImportData = [];
  const previewBox = document.getElementById('operators-import-preview-box');
  const fileLabel = document.getElementById('operators-import-file-label');
  const saveBtn = document.getElementById('btn-save-imported-operators');
  const fileInput = document.getElementById('input-operators-import-file');

  if (previewBox) previewBox.classList.add('hidden');
  if (fileLabel) fileLabel.textContent = 'Mendukung format .xlsx, .xls, atau .csv (Maksimal 10MB)';
  if (saveBtn) saveBtn.disabled = true;
  if (fileInput) fileInput.value = '';

  toggleModal('modal-import-operators', true);
}

/**
 * Helper universal untuk download berkas lintas browser, PWA, dan mode offline
 */
function triggerUniversalDownload(options) {
  const {
    fileName,
    staticPath,
    blobData,
    mimeType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    csvContent
  } = options;

  // 1. Prioritas 1: Download via Blob Data URL
  if (blobData && typeof Blob !== 'undefined') {
    try {
      const blob = (blobData instanceof Blob) ? blobData : new Blob([blobData], { type: mimeType });
      if (window.navigator && window.navigator.msSaveOrOpenBlob) {
        window.navigator.msSaveOrOpenBlob(blob, fileName);
        return true;
      }
      if (typeof URL !== 'undefined' && URL.createObjectURL) {
        const blobUrl = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.style.display = 'none';
        a.href = blobUrl;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        setTimeout(() => {
          if (document.body.contains(a)) document.body.removeChild(a);
          URL.revokeObjectURL(blobUrl);
        }, 3000);
        return true;
      }
    } catch (blobErr) {
      console.warn('[Download Warning] Gagal via Blob URL, mencoba fallback berkas statis:', blobErr);
    }
  }

  // 2. Prioritas 2: Download berkas statis fisik (.xlsx) yang ada di direktori aplikasi
  if (staticPath) {
    try {
      const a = document.createElement('a');
      a.style.display = 'none';
      a.href = staticPath;
      a.download = fileName;
      a.target = '_blank';
      document.body.appendChild(a);
      a.click();
      setTimeout(() => {
        if (document.body.contains(a)) document.body.removeChild(a);
      }, 3000);
      return true;
    } catch (staticErr) {
      console.warn('[Download Warning] Gagal via tautan statis, mencoba fallback CSV:', staticErr);
    }
  }

  // 3. Prioritas 3: Fallback unduh versi CSV jika Excel tidak dapat diproses browser
  if (csvContent && typeof Blob !== 'undefined') {
    try {
      const csvBlob = new Blob(["\uFEFF" + csvContent], { type: 'text/csv;charset=utf-8;' });
      const csvUrl = URL.createObjectURL(csvBlob);
      const a = document.createElement('a');
      a.style.display = 'none';
      a.href = csvUrl;
      a.download = fileName.replace(/\.xlsx$/i, '.csv');
      document.body.appendChild(a);
      a.click();
      setTimeout(() => {
        if (document.body.contains(a)) document.body.removeChild(a);
        URL.revokeObjectURL(csvUrl);
      }, 3000);
      return true;
    } catch (csvErr) {
      console.error('[Download Error] Semua metode unduh gagal:', csvErr);
    }
  }

  return false;
}
window.triggerUniversalDownload = triggerUniversalDownload;

function downloadMasterOperatorsTemplate() {
  showToast('Membuat template Excel Kontak Produksi...', 'info');
  const headers = ['NO', 'NRP', 'NAMA', 'NO WA'];
  const sampleData = [
    ['1', 'OPT3001', 'Budi Santoso', '081234567801'],
    ['2', 'OPT3002', 'Joko Widodo', '081234567802'],
    ['3', 'OPT3003', 'Slamet Riyadi', '081234567803'],
    ['4', 'OPT3004', 'Andi Saputra', '081234567804']
  ];

  let excelBlob = null;
  if (typeof XLSX !== 'undefined') {
    try {
      const ws = XLSX.utils.aoa_to_sheet([headers, ...sampleData]);
      ws['!cols'] = [{ wch: 6 }, { wch: 16 }, { wch: 24 }, { wch: 18 }];
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'KONTAK_PRODUKSI');
      const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
      excelBlob = new Blob([wbout], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    } catch (err) {
      console.warn('[Operators Template] SheetJS build error:', err);
    }
  }

  const csvContent = [headers, ...sampleData].map(row => row.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
  triggerUniversalDownload({
    fileName: 'TEMPLATE_NO_OPT_PRODUKSI_SE_MANAGEMENT.xlsx',
    staticPath: './TEMPLATE_NO_OPT_PRODUKSI_SE_MANAGEMENT.xlsx',
    blobData: excelBlob,
    csvContent: csvContent
  });
  showToast('Template Excel Kontak Produksi berhasil diunduh!', 'success');
}

function handleOperatorsDragOver(e) {
  e.preventDefault();
  e.stopPropagation();
  const dropZone = document.getElementById('operators-import-drop-zone');
  if (dropZone) dropZone.classList.add('border-emerald-500', 'bg-emerald-50/50');
}

function handleOperatorsDragLeave(e) {
  e.preventDefault();
  e.stopPropagation();
  const dropZone = document.getElementById('operators-import-drop-zone');
  if (dropZone) dropZone.classList.remove('border-emerald-500', 'bg-emerald-50/50');
}

function handleOperatorsDropFile(e) {
  e.preventDefault();
  e.stopPropagation();
  const dropZone = document.getElementById('operators-import-drop-zone');
  if (dropZone) dropZone.classList.remove('border-emerald-500', 'bg-emerald-50/50');
  const files = e.dataTransfer?.files;
  if (files && files.length > 0) {
    processOperatorsFile(files[0]);
  }
}

function handleOperatorsImportFile(e) {
  const files = e.target.files;
  if (files && files.length > 0) {
    processOperatorsFile(files[0]);
  }
}

function processOperatorsFile(file) {
  const fileLabel = document.getElementById('operators-import-file-label');
  if (fileLabel) fileLabel.textContent = `File terpilih: ${file.name} (${(file.size / 1024).toFixed(1)} KB)`;

  const reader = new FileReader();
  reader.onload = function (e) {
    try {
      const data = e.target.result;
      const workbook = XLSX.read(data, { type: 'binary' });
      const firstSheet = workbook.SheetNames[0];
      const rawRows = XLSX.utils.sheet_to_json(workbook.Sheets[firstSheet], { header: 1, defval: '' });

      if (!rawRows || rawRows.length < 2) {
        showToast('Format Excel tidak sesuai atau data kosong!', 'warning');
        return;
      }

      let headerRowIdx = -1;
      let colNrp = -1;
      let colNama = -1;
      let colWa = -1;

      for (let r = 0; r < Math.min(rawRows.length, 5); r++) {
        const rowUpper = rawRows[r].map(c => String(c).trim().toUpperCase());
        const nrpIdx = rowUpper.findIndex(c => c.includes('NRP') || c.includes('NIK'));
        const namaIdx = rowUpper.findIndex(c => c.includes('NAMA'));
        if (nrpIdx !== -1 && namaIdx !== -1) {
          headerRowIdx = r;
          colNrp = nrpIdx;
          colNama = namaIdx;

          // Cari kolom WA / Kontak / HP secara akurat dan abaikan kolom nomor urut (NO, NO., NOMOR, #)
          colWa = rowUpper.findIndex((c, idx) => {
            if (idx === colNrp || idx === colNama) return false;
            if (c === 'NO' || c === 'NO.' || c === 'NOMOR' || c === '#' || c === 'NO URUT' || c === 'NUM') return false;
            return c.includes('WA') || c.includes('WHATSAPP') || c.includes('TELP') || c.includes('TELEPON') || c.includes('HP') || c.includes('HANDPHONE') || c.includes('KONTAK') || c.includes('PHONE');
          });

          // Jika belum ketemu, cari kolom lain yang bukan NRP, bukan NAMA, dan bukan kolom NO urut
          if (colWa === -1) {
            colWa = rowUpper.findIndex((c, idx) => {
              if (idx === colNrp || idx === colNama) return false;
              if (c === 'NO' || c === 'NO.' || c === 'NOMOR' || c === '#' || c === 'NO URUT' || c === 'NUM') return false;
              return true;
            });
          }
          break;
        }
      }

      if (headerRowIdx === -1) {
        headerRowIdx = 0;
        colNrp = 1;
        colNama = 2;
        colWa = 3;
      } else if (colWa === -1) {
        colWa = (colNama !== -1 && colNama + 1 < rawRows[headerRowIdx].length) ? colNama + 1 : 3;
      }

      const parsedList = [];
      for (let r = headerRowIdx + 1; r < rawRows.length; r++) {
        const row = rawRows[r];
        if (!row || row.length === 0) continue;

        const nrp = String(row[colNrp] || '').trim().toUpperCase();
        const nama = String(row[colNama] || '').trim();
        if (!nrp || !nama || nrp === '-' || nrp.startsWith('NO')) continue;

        let noWa = (colWa !== -1 && row[colWa] !== undefined && row[colWa] !== null) ? String(row[colWa]).trim() : '';
        // Normalisasi nomor WA jika terpotong format number Excel (misal 85251438073)
        if (/^8\d{8,12}$/.test(noWa)) {
          noWa = '0' + noWa;
        }

        const isExisting = (state.masterOperators || []).some(o => o.nrp.toUpperCase() === nrp);

        parsedList.push({
          id: 'OPT-' + String(Date.now()).slice(-5) + r,
          nrp,
          nama,
          noWa,
          isUpdate: isExisting
        });
      }

      if (parsedList.length === 0) {
        showToast('Tidak ada data operator yang valid dalam file!', 'warning');
        return;
      }

      state.parsedOperatorsImportData = parsedList;
      renderOperatorsImportPreview();
      showToast(`Berhasil membaca ${parsedList.length} data operator dari file Excel!`, 'success');
    } catch (err) {
      console.error(err);
      showToast('Gagal memproses file Excel!', 'error');
    }
  };
  reader.readAsBinaryString(file);
}

function renderOperatorsImportPreview() {
  const previewBox = document.getElementById('operators-import-preview-box');
  const countEl = document.getElementById('operators-import-preview-count');
  const tbody = document.getElementById('operators-import-preview-tbody');
  const saveBtn = document.getElementById('btn-save-imported-operators');

  if (!previewBox || !tbody) return;

  const list = state.parsedOperatorsImportData || [];
  if (countEl) countEl.textContent = `Pratinjau Data Operator (${list.length} operator siap disimpan):`;

  tbody.innerHTML = '';
  list.forEach((o, idx) => {
    const tr = document.createElement('tr');
    tr.className = 'hover:bg-slate-50 transition font-medium';
    tr.innerHTML = `
      <td class="py-2 px-3 text-center font-mono text-[11px] text-slate-400">${idx + 1}</td>
      <td class="py-2 px-3 font-mono font-black text-slate-900">${o.nrp}</td>
      <td class="py-2 px-3 font-bold text-slate-900">${o.nama}</td>
      <td class="py-2 px-3 font-mono">${o.noWa || '-'}</td>
      <td class="py-2 px-3 text-center">
        <span class="inline-block px-2 py-0.2 rounded-full text-[9px] font-bold ${o.isUpdate ? 'bg-blue-100 text-blue-800' : 'bg-emerald-100 text-emerald-800'}">
          ${o.isUpdate ? 'Update Data' : '+ Operator Baru'}
        </span>
      </td>
    `;
    tbody.appendChild(tr);
  });

  previewBox.classList.remove('hidden');
  if (saveBtn) saveBtn.disabled = (list.length === 0);
}

async function saveImportedOperators() {
  const list = state.parsedOperatorsImportData;
  if (!list || list.length === 0) return;

  let newCount = 0;
  let updateCount = 0;
  const supaUpsertPayload = [];

  list.forEach(item => {
    const existingIdx = state.masterOperators.findIndex(o => o.nrp.toUpperCase() === item.nrp.toUpperCase());
    if (existingIdx !== -1) {
      state.masterOperators[existingIdx].nama = item.nama;
      state.masterOperators[existingIdx].noWa = item.noWa;
      updateCount++;
    } else {
      state.masterOperators.push({
        id: 'OPT-' + item.nrp,
        nrp: item.nrp,
        nama: item.nama,
        noWa: item.noWa,
        cluster: 'Selatan',
        statusAktif: true
      });
      newCount++;
    }

    supaUpsertPayload.push({
      nrp: item.nrp,
      nama: item.nama,
      no_wa: item.noWa,
      jabatan: 'Operator',
      status_aktif: true,
      updated_at: new Date().toISOString()
    });
  });

  // Simpan ke local storage
  safeStorage.setItem('SE_MASTER_OPERATORS', JSON.stringify(state.masterOperators));

  // Simpan langsung ke Supabase (master_kontak_pro & legacy master_operators) jika online
  if (state.supabaseClient && supaUpsertPayload.length > 0) {
    try {
      const cleanPayload = supaUpsertPayload.map(item => ({
        nrp: item.nrp,
        nama: item.nama,
        no_wa: item.no_wa,
        updated_at: new Date().toISOString()
      }));
      const chunkSize = 100;
      for (let i = 0; i < cleanPayload.length; i += chunkSize) {
        const chunk = cleanPayload.slice(i, i + chunkSize);
        await state.supabaseClient.from('master_operators').upsert(chunk, { onConflict: 'nrp' });
      }
      console.log('[Supabase Sync] Kontak Operator berhasil diupsert ke Supabase:', supaUpsertPayload.length);
    } catch (supaErr) {
      console.error('[Supabase Sync Operator Error]', supaErr);
    }
  }

  toggleModal('modal-import-operators', false);
  showToast(`Sukses import: ${newCount} operator baru ditambahkan, ${updateCount} operator diperbarui!`, 'success');
  if (typeof notifyDataChanged === 'function') notifyDataChanged();
  renderMasterOperatorsTable();
  if (typeof renderMpKontakProTable === 'function') renderMpKontakProTable();
}

function initMiningWeekData() {
  // Data riil langsung diinput oleh pengguna dari web.
  return;
}

function initDashboardFilters() {
  const startEl = document.getElementById('dash-filter-start');
  const endEl = document.getElementById('dash-filter-end');

  const weekRange = getMiningWeekRange(new Date());
  if (startEl) {
    startEl.value = weekRange.startDate;
  }
  if (endEl) {
    endEl.value = weekRange.endDate;
  }
}

function openEditClusterLtModal(clusterName) {
  const modal = document.getElementById('modal-edit-cluster-lt');
  if (!modal) return;
  const isRom = (clusterName || '').toUpperCase() === 'ROM';
  const clusterDisplay = isRom ? 'ROM Area' : `KGU ${clusterName}`;
  document.getElementById('edit-cluster-lt-name').value = clusterName;
  document.getElementById('cluster-lt-modal-subtitle').textContent = clusterDisplay;
  document.getElementById('edit-cluster-lt-value').value = (state.clusterLtAssigned && state.clusterLtAssigned[clusterName]) || '';

  // Render pilihan cepat unit LT murni dari Master Data
  const container = document.getElementById('quick-pick-lt-units');
  if (container) {
    container.innerHTML = '';
    const ltArmadas = (state.masterArmada || []).filter(a =>
      (a.typeUnit === 'Lubetruck' || a.tipe === 'Lubetruck' || (a.unit && a.unit.toUpperCase().startsWith('LT'))) &&
      (a.status === 'Aktif' || !a.status || a.status === 'Operasional') && (a.statusAktif !== false)
    );
    ltArmadas.forEach(a => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.onclick = () => appendLtToInput(a.unit);
      btn.className = 'px-2 py-1 rounded-lg bg-slate-100 hover:bg-emerald-100 text-slate-700 text-[10px] font-mono font-bold transition';
      btn.textContent = `+ ${a.unit}`;
      container.appendChild(btn);
    });
    if (ltArmadas.length === 0) {
      container.innerHTML = '<span class="text-[10px] text-slate-400 italic">Tidak ada armada LT di Data Master.</span>';
    }
  }
  toggleModal('modal-edit-cluster-lt', true);
}

function appendLtToInput(unit) {
  const input = document.getElementById('edit-cluster-lt-value');
  if (!input) return;
  const current = input.value.split(',').map(s => s.trim()).filter(Boolean);
  if (!current.includes(unit)) {
    current.push(unit);
    input.value = current.join(', ');
  }
}

async function saveClusterLtAssignment(e) {
  if (e) e.preventDefault();
  const cluster = document.getElementById('edit-cluster-lt-name')?.value;
  const value = document.getElementById('edit-cluster-lt-value')?.value.trim();
  if (cluster !== undefined) {
    if (!state.clusterLtAssigned) state.clusterLtAssigned = {};
    state.clusterLtAssigned[cluster] = value;
    safeStorage.setItem('SE_CLUSTER_LT', JSON.stringify(state.clusterLtAssigned));
    if (state.supabaseClient) {
      try {
        await state.supabaseClient.from('armada_clusters').upsert({
          cluster_name: cluster,
          armada_type: 'LT',
          assigned_units: value,
          updated_at: new Date().toISOString()
        }, { onConflict: 'cluster_name,armada_type' });
      } catch (supaErr) {
        console.error('[Supabase Upsert Cluster LT Error]', supaErr);
      }
    }
    // Sinkronkan cluster unit di Master Armada dalam 1 batch query (hemat Log Ingestion)
    const unitsInCluster = value.split(',').map(s => s.trim().toUpperCase()).filter(Boolean);
    const updatedLtArmadaIds = [];
    (state.masterArmada || []).forEach(a => {
      if (a.typeUnit === 'Lubetruck' || (a.unit && a.unit.toUpperCase().startsWith('LT'))) {
        if (unitsInCluster.includes(a.unit.toUpperCase()) && a.cluster !== cluster) {
          a.cluster = cluster;
          if (a.id) updatedLtArmadaIds.push(a.id);
        }
      }
    });
    if (state.supabaseClient && updatedLtArmadaIds.length > 0) {
      state.supabaseClient.from('master_armada').update({ cluster: cluster }).in('id', updatedLtArmadaIds).catch(() => { });
    }
    safeStorage.setItem('SE_MASTER_ARMADA', JSON.stringify(state.masterArmada));
    if (typeof notifyDataChanged === 'function') notifyDataChanged();
    toggleModal('modal-edit-cluster-lt', false);
    const isRomCluster = (cluster || '').toUpperCase() === 'ROM';
    showToast(`Daftar armada LT ${isRomCluster ? 'ROM Area' : 'KGU ' + cluster} berhasil diperbarui & tersinkron!`, 'success');
    if (typeof renderLtScheduleTable === 'function') renderLtScheduleTable();
  }
}

function openEditClusterWtModal(clusterName) {
  const modal = document.getElementById('modal-edit-cluster-wt');
  if (!modal) return;
  document.getElementById('edit-cluster-wt-name').value = clusterName;
  document.getElementById('cluster-wt-modal-subtitle').textContent = `KGU ${clusterName}`;
  document.getElementById('edit-cluster-wt-value').value = (state.clusterWtAssigned && state.clusterWtAssigned[clusterName]) || '';

  // Render pilihan cepat unit WT murni dari Master Data
  const container = document.getElementById('quick-pick-wt-units');
  if (container) {
    container.innerHTML = '';
    const wtArmadas = (state.masterArmada || []).filter(a =>
      (a.typeUnit === 'Water Truck' || a.tipe === 'Water Truck' || (a.unit && a.unit.toUpperCase().startsWith('WT'))) &&
      (a.status === 'Aktif' || !a.status || a.status === 'Operasional') && (a.statusAktif !== false)
    );
    wtArmadas.forEach(a => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.onclick = () => appendWtToInput(a.unit);
      btn.className = 'px-2 py-1 rounded-lg bg-cyan-50 hover:bg-cyan-100 text-cyan-800 text-[10px] font-mono font-bold border border-cyan-200 transition';
      btn.textContent = `+ ${a.unit}`;
      container.appendChild(btn);
    });
    if (wtArmadas.length === 0) {
      container.innerHTML = '<span class="text-[10px] text-slate-400 italic">Tidak ada armada WT di Data Master.</span>';
    }
  }
  toggleModal('modal-edit-cluster-wt', true);
}

function appendWtToInput(unit) {
  const input = document.getElementById('edit-cluster-wt-value');
  if (!input) return;
  const current = input.value.split(',').map(s => s.trim()).filter(Boolean);
  if (!current.includes(unit)) {
    current.push(unit);
    input.value = current.join(', ');
  }
}

async function saveClusterWtAssignment(e) {
  if (e) e.preventDefault();
  const cluster = document.getElementById('edit-cluster-wt-name')?.value;
  const value = document.getElementById('edit-cluster-wt-value')?.value.trim();
  if (cluster !== undefined) {
    if (!state.clusterWtAssigned) state.clusterWtAssigned = {};
    state.clusterWtAssigned[cluster] = value;
    safeStorage.setItem('SE_CLUSTER_WT', JSON.stringify(state.clusterWtAssigned));
    if (state.supabaseClient) {
      try {
        await state.supabaseClient.from('armada_clusters').upsert({
          cluster_name: cluster,
          armada_type: 'WT',
          assigned_units: value,
          updated_at: new Date().toISOString()
        }, { onConflict: 'cluster_name,armada_type' });
      } catch (supaErr) {
        console.error('[Supabase Upsert Cluster WT Error]', supaErr);
      }
    }
    // Sinkronkan cluster unit di Master Armada dalam 1 batch query (hemat Log Ingestion)
    const unitsInCluster = value.split(',').map(s => s.trim().toUpperCase()).filter(Boolean);
    const updatedWtArmadaIds = [];
    (state.masterArmada || []).forEach(a => {
      if (a.typeUnit === 'Water Truck' || (a.unit && a.unit.toUpperCase().startsWith('WT'))) {
        if (unitsInCluster.includes(a.unit.toUpperCase()) && a.cluster !== cluster) {
          a.cluster = cluster;
          if (a.id) updatedWtArmadaIds.push(a.id);
        }
      }
    });
    if (state.supabaseClient && updatedWtArmadaIds.length > 0) {
      state.supabaseClient.from('master_armada').update({ cluster: cluster }).in('id', updatedWtArmadaIds).catch(() => { });
    }
    safeStorage.setItem('SE_MASTER_ARMADA', JSON.stringify(state.masterArmada));
    if (typeof notifyDataChanged === 'function') notifyDataChanged();
    toggleModal('modal-edit-cluster-wt', false);
    showToast(`Daftar armada WT KGU ${cluster} berhasil diperbarui & tersinkron!`, 'success');
    if (typeof renderWtScheduleTable === 'function') renderWtScheduleTable();
  }
}

function getJobStatusBadge(job) {
  if (!job) return '<span class="text-slate-400 font-bold text-xs">-</span>';
  const isReq = (typeof isJobAnOrderRequest === 'function') && isJobAnOrderRequest(job);
  const st = String(job.status || '').toLowerCase().trim();

  if (st === 'ach') {
    return '<span class="inline-block px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-300">ACH</span>';
  }
  if (st === 'done') {
    return '<span class="inline-block px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-300">DONE</span>';
  }
  if (st === 'service') {
    const label = job.psType ? `SERVICE (${job.psType})` : 'SERVICE';
    return `<span class="inline-block px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-blue-100 text-blue-800 border border-blue-300">${label}</span>`;
  }
  if (st === 'bd' || st === 'breakdown') {
    return '<span class="inline-block px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-100 text-amber-900 border border-amber-300">BD</span>';
  }
  if (st === 'parkir') {
    return '<span class="inline-block px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-purple-100 text-purple-800 border border-purple-300">PARKIR</span>';
  }
  if (st === 'non_ach' || st === 'non-ach') {
    return '<span class="inline-block px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-100 text-rose-800 border border-rose-300">NON-ACH</span>';
  }
  if (st === 'cancel' || st === 'cancelled') {
    return '<span class="inline-block px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-100 text-rose-800 border border-rose-300">CANCEL</span>';
  }
  // Khusus Job Request yang aktif (belum selesai):
  if (isReq || st === 'unscheduled' || st === 'unschedule') {
    return '<span class="inline-block px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-sky-100 text-sky-800 border border-sky-300">UNSCHEDULE</span>';
  }
  // Unit terjadwal yang pending dari shift sebelumnya:
  if (st === 'pending' || job.isPending) {
    return '<span class="inline-block px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-100 text-amber-900 border border-amber-300 animate-pulse">PENDING</span>';
  }
  if (st === 'scheduled') {
    return '<span class="inline-block px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-slate-100 text-slate-700 border border-slate-300">SCHEDULED</span>';
  }
  return `<span class="inline-block px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-slate-100 text-slate-700 border border-slate-300">${(job.status || 'SCHEDULED').toUpperCase()}</span>`;
}

function getJobRequestStatusBadge(job) {
  if (!job) return '<span class="text-slate-400 font-bold text-xs">-</span>';
  const st = String(job.status || '').toLowerCase().trim();
  if (st === 'done' || st === 'ach') {
    return '<span class="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-300">DONE</span>';
  }
  if (st === 'cancel' || st === 'cancelled') {
    return '<span class="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-100 text-rose-800 border border-rose-300">CANCEL</span>';
  }
  return '<span class="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-sky-100 text-sky-800 border border-sky-300">UNSCHEDULE</span>';
}

function getAssignedServiceUnitForUser(user) {
  if (!user) return 'LT2535';
  const isWt = (user.role === 'mp_wt' || user.role === 'washingman' || String(user.jabatan || '').toLowerCase().includes('wash'));
  if (isWt) return 'WT101';
  return 'LT2535';
}

function renderCompletedCategories() {
  const select = document.getElementById('comp-filter-category');
  if (!select) return;

  const userRole = state.currentUser?.role;
  const isAdmin = (userRole === 'admin');
  const isWt = (userRole === 'mp_wt' || userRole === 'washingman' || String(state.currentUser?.jabatan || '').toLowerCase().includes('wash') || state.currentUser?.nrp === 'wm');

  let categories = [];
  if (isAdmin || userRole === 'basecontrol' || userRole === 'track') {
    categories = [
      { id: 'all', label: 'Semua Riwayat' },
      { id: 'small', label: 'Small Track' },
      { id: 'digger', label: 'Big Digger' },
      { id: 'aircleaner', label: 'Air Cleaner' },
      { id: 'topup', label: 'Top Up Oil' },
      { id: 'coal', label: 'Washing Coal' },
      { id: 'non_coal', label: 'Washing Non-Coal' },
      { id: 'unscheduled', label: 'Job Request' }
    ];
  } else if (isWt) {
    categories = [
      { id: 'all', label: 'Semua Riwayat' },
      { id: 'coal', label: 'Washing Coal' },
      { id: 'non_coal', label: 'Washing Non-Coal' },
      { id: 'unscheduled', label: 'Job Request' }
    ];
  } else {
    categories = [
      { id: 'all', label: 'Semua Riwayat' },
      { id: 'small', label: 'Small Track' },
      { id: 'digger', label: 'Big Digger' },
      { id: 'aircleaner', label: 'Air Cleaner' },
      { id: 'topup', label: 'Top Up Oil' },
      { id: 'unscheduled', label: 'Job Request' }
    ];
  }

  if (!state.completedCategory || !categories.some(c => c.id === state.completedCategory)) {
    state.completedCategory = 'all';
  }

  const currentVal = state.completedCategory || 'all';
  const draftCatVal = (typeof isFilterGroupPending === 'function' && isFilterGroupPending('completed')) ? select.value : currentVal;
  select.innerHTML = categories.map(cat =>
    `<option value="${cat.id}" ${cat.id === draftCatVal ? 'selected' : ''}>${cat.label}</option>`
  ).join('');
  select.value = draftCatVal;
}
window.renderCompletedCategories = renderCompletedCategories;

function handleCompCategoryChange() {
  const select = document.getElementById('comp-filter-category');
  if (select) {
    state.completedCategory = select.value;
  }
  const c = document.getElementById('completed-table-container');
  if (c && typeof showTableLazyLoading === 'function') {
    showTableLazyLoading(c, 'Memuat riwayat kategori terpilih...', 'emerald', 10);
  }
  setTimeout(renderCompletedTable, 50);
}
window.handleCompCategoryChange = handleCompCategoryChange;

function switchCompletedCategory(cat) {
  state.completedCategory = cat;
  const select = document.getElementById('comp-filter-category');
  if (select) select.value = cat;
  const c = document.getElementById('completed-table-container');
  if (c && typeof showTableLazyLoading === 'function') {
    showTableLazyLoading(c, 'Memuat riwayat kategori terpilih...', 'emerald', 10);
  }
  setTimeout(renderCompletedTable, 50);
}
window.switchCompletedCategory = switchCompletedCategory;

function openNonAchForm() {
  toggleModal('modal-action-decision', false);
  const job = findJobById(state.currentActionJobId);
  if (!job) return;
  if (typeof isSmallGreasingNonAchLockedShift1 === 'function' && isSmallGreasingNonAchLockedShift1(job)) {
    showToast('Unit PC200 / D85 di Shift 1 tidak dapat di-Non-ACH karena masih dapat dikerjakan di Shift 2.', 'warning');
    return;
  }
  if (!job.noLambung) {
    job.noLambung = job.no_lambung || job.lambung || (typeof extractLambungFromId === 'function' ? extractLambungFromId(state.currentActionJobId) : '');
    job.no_lambung = job.noLambung;
  }
  const label = document.getElementById('nonach-form-unit-label');
  if (label) {
    label.textContent = `Unit: ${job.noLambung || '-'}`;
  }
  const katSelect = document.getElementById('nonach-kategori');
  if (katSelect) katSelect.value = '';
  const alasanInput = document.getElementById('nonach-alasan');
  if (alasanInput) alasanInput.value = '';
  toggleModal('modal-non-ach-form', true);
}

/**
 * Memproses aksi NON ACH (SOP Baku: No Rollover & No Pendingan)
 * Ketika kendala Non-ACH dieksekusi, pekerjaan langsung tutup buku permanen di tanggal & shift terkait.
 */
function processNonAchByRoles(job, kategori, alasan) {
  if (!job) return { isClosed: false, message: '' };
  const activeShiftInfo = (typeof getCurrentShiftAndWeekInfo === 'function') ? getCurrentShiftAndWeekInfo() : null;
  const isDailyCat = (typeof isDailyRollingCategory === 'function') ? isDailyRollingCategory(job.cat, job) : false;
  const shiftNum = (isDailyCat && activeShiftInfo) ? Number(activeShiftInfo.shiftNumber) : Number(job.shift || 1);
  const actionDate = getEffectiveTodayString();
  job.tanggalRealisasi = actionDate;
  job.jamEnd = new Date().toTimeString().slice(0, 5);
  job.actionTimestamp = Date.now();
  job.created_at = job.created_at || new Date().toISOString();
  job.pica = true;
  job.alasanNonAch = alasan;
  job.nonAchCategory = kategori;

  // Sesuai aturan baru: TIDAK ADA LAGI SISTEM PENDINGAN / DIALIHKAN KE SHIFT 2 ATAU ROLLOVER KE HARI LAIN.
  // Ketika MP mengeksekusi kendala NON-ACH, seluruh kategori SCH (LT & WT) langsung berstatus Non ACH di shift & tanggal ini.
  job.status = 'non_ach';
  job.isPending = false;
  job.isLocked = true;
  job.keterangan = `Non ACH: ${kategori} (${alasan})`;
  const isClosed = true;
  const msg = `Unit ${job.noLambung} selesai sebagai Non ACH: ${kategori}`;

  // Kunci ke snapshot riwayat pekerjaan permanen (Prioritas Utama Akun Manpower Login)
  const mpProfileProc = (typeof detectActionManpowerProfile === 'function')
    ? detectActionManpowerProfile(job, shiftNum, actionDate)
    : null;

  if (mpProfileProc && mpProfileProc.armada) {
    job.armada = mpProfileProc.armada;
    job.armada_unit = mpProfileProc.armada;
    job.armadaUnit = mpProfileProc.armada;
    const isWt = (job.targetType === 'WT' || ['coal', 'rom', 'non_coal'].includes(job.cat) || String(job.id || '').includes('WT') || job.serviceType === 'watertruck');
    job.ltUnit = isWt ? '-' : mpProfileProc.armada;
    job.wtUnit = isWt ? mpProfileProc.armada : '-';
    job.opt = mpProfileProc.opt;
    job.opt_name = mpProfileProc.opt;
    job.mp1 = mpProfileProc.mp1;
    job.mp2 = mpProfileProc.mp2;
    job.action_by_nrp = mpProfileProc.nrp;
    job.action_by_nama = mpProfileProc.nama;
  } else if (typeof autoResolveJobArmadaAndCrew === 'function') {
    const resolved = autoResolveJobArmadaAndCrew(job, shiftNum, actionDate);
    if (resolved && resolved.armada && resolved.armada !== '-') {
      job.armada = resolved.armada;
      job.armada_unit = resolved.armada;
      job.armadaUnit = resolved.armada;
      const isWt = (job.targetType === 'WT' || ['coal', 'rom', 'non_coal'].includes(job.cat) || String(job.id || '').includes('WT') || job.serviceType === 'watertruck');
      job.ltUnit = isWt ? '-' : resolved.armada;
      job.wtUnit = isWt ? resolved.armada : '-';
    }
    if (resolved && resolved.opt && resolved.opt !== '-') { job.opt = resolved.opt; job.opt_name = resolved.opt; }
    if (resolved && resolved.mp1 && resolved.mp1 !== '-') { job.mp1 = resolved.mp1; }
    if (resolved && resolved.mp2 && resolved.mp2 !== '-') { job.mp2 = resolved.mp2; }
  }
  if (typeof lockJobHistorySnapshot === 'function') {
    lockJobHistorySnapshot(job, 'NON_ACH', job.keterangan);
  }

  // Sinkronisasi ke Supabase (jobs dan pica_records)
  // PENGAMAN MUTLAK: Jika isClosed = true (job ditutup/selesai), jangan pernah upsert kembali ke jobs_wt/jobs_lt!
  if (state.supabaseClient) {
    if (!isClosed && typeof syncJobToSupabase === 'function') {
      syncJobToSupabase(job);
    }
    if (typeof syncPicaToSupabase === 'function' && !isUnitReqJob(job) && isScheduleJob(job)) {
      syncPicaToSupabase(job, kategori, alasan);
    }
  }

  saveDatabaseSync();
  return { isClosed, message: msg };
}
window.processNonAchByRoles = processNonAchByRoles;

/**
 * Helper render tombol Aksi vs Badge Status pada seluruh tabel operasional
 * Jika job masih aktif (scheduled / pending) -> Tampilkan Tombol ACTION
 * Jika job sudah selesai (ACH / NON ACH) -> Tampilkan Badge Status
 */

// Helper untuk membersihkan kata atau teks TUTUP BUKU dari kendala / keterangan sesuai permintaan
function formatKendalaText(str) {
  if (!str) return '-';
  return String(str)
    .replace(/\[TUTUP\s*BUKU(\s+BULANAN)?\]\s*/gi, '')
    .replace(/\(Tutup\s*Buku[^)]*\)/gi, '')
    .replace(/Tutup\s*Buku\s*/gi, '')
    .trim() || '-';
}
window.formatKendalaText = formatKendalaText;

function renderJobActionCell(job) {
  if (!job) return '<span class="text-slate-400 font-bold text-xs">-</span>';
  const s = (job.status || '').toLowerCase();
  if (s === 'ach' || s === 'achieved' || s === 'done' || s === 'non_ach' || s === 'non-ach' || s === 'cancel' || s === 'cancelled' || s === 'service' || s === 'bd' || s === 'breakdown' || s === 'parkir') {
    return `<div class="flex items-center justify-center">${getJobStatusBadge(job)}</div>`;
  }

  // CEK STATUS BACKGROUND PROCESSING QUEUE (PENGIRIMAN FOTO & SINKRONISASI DI LATAR BELAKANG)
  const bg = (window._bgJobQueue && (window._bgJobQueue[job.id] || (job.noId && window._bgJobQueue[job.noId]) || (job.no_id && window._bgJobQueue[job.no_id])));
  if (bg) {
    if (bg.status === 'uploading') {
      return `
        <div class="flex items-center justify-center">
          <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-50 border border-blue-300 text-blue-700 text-[9.5px] font-bold shadow-2xs whitespace-nowrap animate-pulse" title="Sedang mengunggah foto ke Google Drive & Spreadsheet...">
            <svg class="animate-spin h-3.5 w-3.5 text-blue-600 shrink-0" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
              <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
              <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"></path>
            </svg>
            <span>Mengunggah Foto...</span>
          </span>
        </div>
      `;
    }
    if (bg.status === 'saving') {
      return `
        <div class="flex items-center justify-center">
          <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-300 text-emerald-700 text-[9.5px] font-bold shadow-2xs whitespace-nowrap animate-pulse" title="Foto berhasil! Menyimpan riwayat ke Supabase...">
            <svg class="animate-spin h-3.5 w-3.5 text-emerald-600 shrink-0" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
              <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
              <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"></path>
            </svg>
            <span>Menyimpan Server...</span>
          </span>
        </div>
      `;
    }
    if (bg.status === 'success') {
      return `
        <div class="flex items-center justify-center">
          <span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-600 text-white text-[9.5px] font-black shadow-xs whitespace-nowrap tracking-wide animate-bounce" title="Sukses tersimpan!">
            <svg class="h-3.5 w-3.5 text-white shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="3">
              <path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7" />
            </svg>
            <span>SELESAI</span>
          </span>
        </div>
      `;
    }
    if (bg.status === 'error') {
      return `
        <div class="flex items-center justify-center gap-1">
          <button type="button" onclick="retryBackgroundJob('${job.id}')" class="px-2 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[9px] font-extrabold uppercase transition shadow-2xs cursor-pointer active:scale-95 whitespace-nowrap" title="Foto gagal terkirim: ${bg.error || 'Kendala jaringan'}. Klik untuk mencoba kembali!">
            🔄 COBA LAGI
          </button>
          <button type="button" onclick="openActionDecision('${job.id}')" class="px-1.5 py-1 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-700 text-[9px] font-bold cursor-pointer" title="Edit Form / Foto">
            EDIT
          </button>
        </div>
      `;
    }
  }

  const curUserRole = String(state.currentUser?.role || '').toLowerCase();
  const canExecuteAction = (curUserRole === 'admin' || curUserRole === 'oilman' || curUserRole === 'washingman' || curUserRole === 'mp_lt' || curUserRole === 'mp_wt');
  if (!canExecuteAction) {
    // Mode View Only (CMC, Base Control, Tim Track, User)
    return `
      <div class="flex items-center justify-center">
        <span class="inline-block px-2.5 py-0.5 rounded text-[9.5px] font-bold bg-slate-100 text-slate-600 border border-slate-200 shadow-2xs">Terjadwal</span>
      </div>
    `;
  }

  // Akses Admin & MP: Sediakan tombol ACTION bersih tanpa keterangan/badge pending
  return `
    <div class="flex items-center justify-center">
      <button type="button" onclick="openActionDecision('${job.id}')" class="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-extrabold tracking-wider uppercase transition shadow-2xs cursor-pointer active:scale-95" title="Eksekusi Aksi Job (Admin / MP)">
        ACTION
      </button>
    </div>
  `;
}
window.renderJobActionCell = renderJobActionCell;

function triggerScheduleTableRefresh() {
  try {
    if (typeof renderLtScheduleTable === 'function') renderLtScheduleTable();
    if (typeof renderWtScheduleTable === 'function') renderWtScheduleTable();
    if (typeof renderUnscheduledJobsTable === 'function') renderUnscheduledJobsTable();
  } catch (e) { }
}
window.triggerScheduleTableRefresh = triggerScheduleTableRefresh;

async function submitNonAchAction(e) {
  if (e && e.preventDefault) e.preventDefault();
  const job = findJobById(state.currentActionJobId);
  if (!job) {
    showToast('Data job tidak ditemukan', 'error');
    return;
  }

  // LAYER 2 GUARD: Cek apakah unit sudah di-action rekan lain
  const isAlreadyDone = await checkJobAlreadyActionedGuard(job, true);
  if (isAlreadyDone) {
    toggleModal('modal-non-ach-form', false);
    return;
  }

  const kategori = document.getElementById('nonach-kategori')?.value || 'Lain-lain';
  const alasan = document.getElementById('nonach-alasan')?.value || '-';

  // DETEKSI KERAS DARI NRP/LOGIN MANPOWER PENGISI AKSI:
  const isWt = (job.targetType === 'WT' || ['coal', 'rom', 'non_coal'].includes(job.cat) || String(job.id || '').includes('WT') || job.serviceType === 'watertruck');
  const execShift = job.shift || (typeof getEffectiveShift === 'function' ? getEffectiveShift() : 1);
  const execDate = getEffectiveTodayString();

  const mpProfileNonAch = (typeof detectActionManpowerProfile === 'function')
    ? detectActionManpowerProfile(job, execShift, execDate)
    : null;

  if (mpProfileNonAch && mpProfileNonAch.armada) {
    job.armada = mpProfileNonAch.armada;
    job.armada_unit = mpProfileNonAch.armada;
    job.armadaUnit = mpProfileNonAch.armada;
    job.wtUnit = isWt ? mpProfileNonAch.armada : '-';
    job.ltUnit = isWt ? '-' : mpProfileNonAch.armada;
    job.opt = mpProfileNonAch.opt;
    job.opt_name = mpProfileNonAch.opt;
    job.mp1 = mpProfileNonAch.mp1;
    job.mp2 = mpProfileNonAch.mp2;
    job.action_by_nrp = mpProfileNonAch.nrp;
    job.action_by_nama = mpProfileNonAch.nama;
  } else if (typeof autoResolveJobArmadaAndCrew === 'function') {
    const resolved = autoResolveJobArmadaAndCrew(job, execShift, execDate);
    if (resolved.armada && resolved.armada !== '-') {
      job.armada = resolved.armada;
      job.armada_unit = resolved.armada;
      job.armadaUnit = resolved.armada;
      job.ltUnit = isWt ? '-' : resolved.armada;
      job.wtUnit = isWt ? resolved.armada : '-';
    }
    if (resolved.opt && resolved.opt !== '-') { job.opt = resolved.opt; job.opt_name = resolved.opt; }
    if (resolved.mp1 && resolved.mp1 !== '-') { job.mp1 = resolved.mp1; }
    if (resolved.mp2 && resolved.mp2 !== '-') { job.mp2 = resolved.mp2; }
  }

  // Evaluasi alur Non ACH sesuai roles bisnis (Pending vs Tutup Buku)
  const res = processNonAchByRoles(job, kategori, alasan);

  toggleModal('modal-non-ach-form', false);
  showToast(res.message || 'Laporan NON ACH berhasil diproses!', res.isClosed ? 'info' : 'warning');
  refreshActiveTable();
  notifyDataChanged({ source: 'non_ach_action', jobId: job.id });
}

function handleDragOver(e) {
  if (e && e.preventDefault) e.preventDefault();
  const zone = document.getElementById('roster-drop-zone');
  if (zone) zone.classList.add('border-brand-500', 'bg-brand-50');
}

function handleDragLeave(e) {
  if (e && e.preventDefault) e.preventDefault();
  const zone = document.getElementById('roster-drop-zone');
  if (zone) zone.classList.remove('border-brand-500', 'bg-brand-50');
}

function handleDropFile(e) {
  if (e && e.preventDefault) e.preventDefault();
  handleDragLeave(e);
  const files = e?.dataTransfer?.files;
  if (files && files.length > 0) {
    const input = document.getElementById('input-roster-file') || document.getElementById('roster-file-input');
    if (input) {
      input.files = files;
      triggerParseRoster();
    }
  }
}

function handleFileSelect(e) {
  if (e && e.target && e.target.files && e.target.files.length > 0) {
    triggerParseRoster();
  }
}

function triggerParseRoster() {
  const input = document.getElementById('input-roster-file');
  const files = input?.files;
  if (!files || files.length === 0) {
    showToast('Silakan pilih atau seret berkas Excel/CSV roster terlebih dahulu!', 'warning');
    return;
  }
  processRosterFile(files[0]);
}

/**
 * Resolusi Armada dari Kode Roster & Master Armada (PRD & Master Sync)
 * Mendukung Unit 5 Angka (LT52506, LT52507, LT52605, WT52534) & Penambahan Dinamis
 */
function resolveArmadaFromShiftCode(rawCode, baseUnit = '-', jenis = '') {
  const code = String(rawCode || '').trim().toUpperCase();
  if (!code) return baseUnit || '-';

  if (['OOFF', 'OFF', 'CCUTI', 'CUTI', 'INDK', 'INDR', 'TR', 'HR'].includes(code)) {
    return baseUnit || '-';
  }

  const match = code.match(/^[DN](\d{2,5})$/i);
  if (!match) return baseUnit || '-';

  const digits = match[1];

  // 1. Pengecualian benturan lambung 2 digit / khusus
  if (digits === '20') return 'LT2620';
  if (digits === '620') return 'WT2620';
  if (digits === '520') return 'WT2520';
  if (digits === '515') return 'LT2515';

  const isWater = (String(jenis).toUpperCase() === 'WM') ||
    (String(jenis).toUpperCase().includes('WATER')) ||
    (String(baseUnit).toUpperCase().startsWith('WT'));

  // 2. Kumpulkan seluruh master unit armada aktif yang diketahui sistem (state, local storage, master units, dan built-in)
  const masterList = (Array.isArray(state?.masterArmada) && state.masterArmada.length > 0)
    ? state.masterArmada
    : (typeof DEFAULT_MASTER_ARMADA !== 'undefined' ? DEFAULT_MASTER_ARMADA : []);

  let activeUnits = masterList
    .map(a => String(a.unit || '').trim().toUpperCase())
    .filter(u => u && u !== '-');

  if (activeUnits.length === 0) {
    try {
      const savedArmada = safeStorage.getItem('SE_MASTER_ARMADA');
      if (savedArmada) {
        const parsed = JSON.parse(savedArmada);
        if (Array.isArray(parsed)) {
          activeUnits = parsed.map(a => String(a.unit || '').trim().toUpperCase()).filter(u => u && u !== '-');
        }
      }
    } catch (e) { }
  }

  // Gabungkan juga dari state.masterUnits jika ada unit armada terdaftar di master units
  if (Array.isArray(state?.masterUnits)) {
    state.masterUnits.forEach(u => {
      const nl = String(u.noLambung || u.lambung || '').trim().toUpperCase();
      if ((nl.startsWith('LT') || nl.startsWith('WT')) && !activeUnits.includes(nl)) {
        activeUnits.push(nl);
      }
    });
  }

  // Gabungkan armada built-in resmi tambang agar selalu siap sedia bahkan saat offline / cold-start
  const DEFAULT_KNOWN_FLEET = [
    'LT52506', 'LT52507', 'LT52605', 'WT52534',
    'WT2520', 'WT102', 'WT105', 'WT2636', 'WT101', 'WT104', 'WT2640', 'WT2644', 'WT103', 'WT2620', 'WT2645', 'WT2638',
    'LT2510', 'LT2515', 'LT2525', 'LT2620', 'LT2514', 'LT2518', 'LT2530', 'LT2535', 'LT2622', 'LT2536', 'LT2621'
  ];
  DEFAULT_KNOWN_FLEET.forEach(u => {
    if (!activeUnits.includes(u)) activeUnits.push(u);
  });

  // 3. Pencocokan Cerdas: Jika digits sama persis dengan akhiran unit aktif (misal '506' -> 'LT52506', '507' -> 'LT52507', '605' -> 'LT52605', '534' -> 'WT52534')
  const endsWithMatches = activeUnits.filter(u => {
    if (isWater && !u.startsWith('WT')) return false;
    if (!isWater && !u.startsWith('LT')) return false;
    return u.endsWith(digits);
  });

  if (endsWithMatches.length === 1) {
    return endsWithMatches[0];
  } else if (endsWithMatches.length > 1) {
    // Prioritaskan unit 5 angka jika ada di kandidat
    const fiveDigitMatch = endsWithMatches.find(u => u.replace(/^[A-Z]+/, '').length === 5);
    if (fiveDigitMatch) return fiveDigitMatch;
    return endsWithMatches[0];
  }

  // Cek tanpa filter tipe jika belum ditemukan
  const anyEndsWith = activeUnits.filter(u => u.endsWith(digits));
  if (anyEndsWith.length === 1) {
    return anyEndsWith[0];
  } else if (anyEndsWith.length > 1) {
    const preferred = anyEndsWith.find(u => isWater ? u.startsWith('WT') : u.startsWith('LT'));
    if (preferred) return preferred;
    return anyEndsWith[0];
  }

  // 4. Pola Dinamis 5 Angka (misal: jika ada penambahan unit baru 5 angka yang belum sempat terinput di master)
  if (digits.length === 3) {
    const fiveDigitCandidate = (isWater ? 'WT52' : 'LT52') + digits;
    if (['506', '507', '605', '534'].includes(digits) || activeUnits.includes(fiveDigitCandidate)) {
      return fiveDigitCandidate;
    }
  }

  // 5. Fallback Standar Terakhir
  if (digits.length === 5) return isWater ? ('WT' + digits) : ('LT' + digits);
  if (digits.length === 4) return isWater ? ('WT' + digits) : ('LT' + digits);
  if (digits.startsWith('10')) return 'WT' + digits;
  return isWater ? ('WT2' + digits) : ('LT2' + digits);
}
window.resolveArmadaFromShiftCode = resolveArmadaFromShiftCode;

/**
 * Auto-Heal & Auto-Sync Roster ke Cloud Supabase:
 * Menyelaraskan seluruh unit efektif spare (misal LT2506 -> LT52506) secara otomatis ke Supabase
 * Tanpa perlu admin mengklik tombol edit 1 per 1.
 */
async function autoHealRosterSpareUnitsToSupabase() {
  if (!state.supabaseClient) return;
  const rosterList = state.masterRoster || [];
  if (!Array.isArray(rosterList) || rosterList.length === 0) return;

  const itemsToUpdate = [];
  const updatedPayload = [];

  rosterList.forEach(item => {
    const rawCode = String(item.kodeShift || item.kode_shift || '').trim();
    if (/^[DN]\d{2,5}$/i.test(rawCode)) {
      const resolved = resolveArmadaFromShiftCode(rawCode, item.unit, item.jenis);
      if (resolved && resolved !== '-' && resolved !== item.unitEfektif) {
        console.log(`[Auto-Heal Roster] Mengoreksi ${item.nama} (${item.tanggal}): ${item.unitEfektif} -> ${resolved}`);
        item.unitEfektif = resolved;
        item.isSpare = true;
        itemsToUpdate.push(item);
        updatedPayload.push({
          id: item.id,
          unit_efektif: resolved,
          is_spare: true
        });
      }
    }
  });

  if (updatedPayload.length > 0) {
    console.log(`[Auto-Heal Roster Sync] Memperbarui ${updatedPayload.length} baris roster ke Supabase Cloud...`);
    try {
      safeStorage.setItem('SE_MASTER_ROSTER', JSON.stringify(state.masterRoster));
    } catch (e) { }

    // Batch update ke Supabase (50 baris per batch)
    const BATCH_SIZE = 50;
    let successCount = 0;
    for (let i = 0; i < updatedPayload.length; i += BATCH_SIZE) {
      const batch = updatedPayload.slice(i, i + BATCH_SIZE);
      try {
        const { error } = await state.supabaseClient
          .from('master_roster')
          .upsert(batch, { onConflict: 'id' });
        if (!error) successCount += batch.length;
      } catch (err) {
        console.warn('[Auto-Heal Roster Batch Exception]', err);
      }
    }

    console.log(`[Auto-Heal Roster OK] Berhasil memperbarui ${successCount} dari ${updatedPayload.length} baris ke Supabase!`);
    if (typeof renderDatabaseRosterTable === 'function') {
      renderDatabaseRosterTable();
    }
    if (successCount > 0) {
      showToast(`Sistem otomatis menyelaraskan ${successCount} unit roster 5 angka (cth: LT52506) ke Cloud Supabase!`, 'success');
    }
  }
}
window.autoHealRosterSpareUnitsToSupabase = autoHealRosterSpareUnitsToSupabase;

function processRosterFile(file) {
  if (typeof XLSX === 'undefined') {
    showToast('Library SheetJS belum siap!', 'error');
    return;
  }

  const fileLabel = document.getElementById('roster-file-label');
  if (fileLabel) fileLabel.textContent = `File terpilih: ${file.name} (${(file.size / 1024).toFixed(1)} KB)`;
  showToast('Membaca & mem-parsing berkas roster...', 'info');

  const reader = new FileReader();
  reader.onload = function (e) {
    try {
      const data = e.target.result;
      const workbook = XLSX.read(data, { type: 'binary' });

      // Prioritaskan sheet sesuai nama yang umum di unit tambang
      const candidateSheets = ['ROSTER_LT_WT', 'LT WT', 'ROSTER', 'DATA_ROSTER', 'ROSTER OPT', 'OPT'];
      let sheetName = workbook.SheetNames[0];
      for (const s of candidateSheets) {
        if (workbook.SheetNames.includes(s)) {
          sheetName = s;
          break;
        }
      }

      const rawRows = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], { header: 1, defval: '' });

      if (!rawRows || rawRows.length < 2) {
        showToast('Format Excel tidak sesuai atau baris data kosong!', 'warning');
        return;
      }

      const defaultJenis = document.getElementById('roster-upload-type')?.value || 'OPT';
      const periodVal = document.getElementById('roster-upload-period')?.value || '2026-10';
      const parsedData = [];

      // 1. CARI BARIS HEADER DENGAN NIK/NRP & NAMA
      let headerRowIdx = -1;
      let colNik = -1, colNama = -1, colUnit = -1, colCluster = -1, colJenis = -1;
      let colTgl = -1, colShift = -1, colKode = -1;

      for (let r = 0; r < Math.min(rawRows.length, 10); r++) {
        const row = (rawRows[r] || []).map(c => String(c || '').trim().toUpperCase());
        const nikIdx = row.findIndex(c => c && (c.includes('NIK') || c.includes('NRP')));
        const namaIdx = row.findIndex(c => c && c.includes('NAMA'));
        if (nikIdx !== -1 && namaIdx !== -1) {
          headerRowIdx = r;
          colNik = nikIdx;
          colNama = namaIdx;
          colUnit = row.findIndex(c => c === 'UNIT' || c.includes('BATANGAN') || c.includes('LAMBUNG'));
          colCluster = row.findIndex(c => c.includes('CLUSTER') || c.includes('CLSUTER'));
          colJenis = row.findIndex(c => c.includes('JENIS') || c.includes('JABATAN'));
          colTgl = row.findIndex(c => c.includes('TANGGAL') || c.includes('DATE') || c.includes('TGL'));
          colShift = row.findIndex(c => c.includes('SHIFT'));
          colKode = row.findIndex(c => c.includes('KODE'));
          break;
        }
      }

      if (headerRowIdx === -1) {
        headerRowIdx = 0;
        colNik = 1; colNama = 2; colUnit = 3; colCluster = 4;
      }

      // 2. DETEKSI FORMAT MATRIKS (KOLOM HARI 1..31) ATAU FORMAT FLAT
      const headerRow = rawRows[headerRowIdx] || [];
      const dayCols = [];

      // Cek angka 1..31 di baris header
      for (let c = 0; c < headerRow.length; c++) {
        const num = parseInt(String(headerRow[c] || '').trim(), 10);
        if (!isNaN(num) && num >= 1 && num <= 31) {
          dayCols.push({ colIdx: c, dayNum: num });
        }
      }

      // Jika tidak di baris headerRowIdx, cek baris sebelumnya atau sesudahnya
      if (dayCols.length === 0 && headerRowIdx > 0) {
        const prevRow = rawRows[headerRowIdx - 1] || [];
        for (let c = 0; c < prevRow.length; c++) {
          const num = parseInt(String(prevRow[c] || '').trim(), 10);
          if (!isNaN(num) && num >= 1 && num <= 31) {
            dayCols.push({ colIdx: c, dayNum: num });
          }
        }
      }
      if (dayCols.length === 0 && headerRowIdx + 1 < rawRows.length) {
        const nextRow = rawRows[headerRowIdx + 1] || [];
        for (let c = 0; c < nextRow.length; c++) {
          const num = parseInt(String(nextRow[c] || '').trim(), 10);
          if (!isNaN(num) && num >= 1 && num <= 31) {
            dayCols.push({ colIdx: c, dayNum: num });
          }
        }
      }

      const isMatrixFormat = dayCols.length >= 7;

      if (isMatrixFormat) {
        // ========================================================
        // A. PARSING FORMAT MATRIKS BULANAN (FORMAT RESMI LAPANGAN)
        // ========================================================
        let dataStartRow = headerRowIdx + 1;
        if (dataStartRow < rawRows.length) {
          const nextRowVals = (rawRows[dataStartRow] || []).map(c => String(c || '').trim().toUpperCase());
          const hasDayNames = nextRowVals.some(v => ['SE', 'SL', 'RB', 'KM', 'JU', 'SA', 'MI', 'SENIN', 'SELASA', 'RABU', 'KAMIS', 'JUMAT', 'SABTU', 'MINGGU'].includes(v));
          if (hasDayNames) dataStartRow++;
        }

        for (let r = dataStartRow; r < rawRows.length; r++) {
          const row = rawRows[r];
          if (!row || row.length === 0) continue;

          const nik = String(row[colNik] || '').trim();
          const nama = String(row[colNama] || '').trim();
          if (!nik && !nama) continue;

          let unit = (colUnit !== -1 && row[colUnit]) ? String(row[colUnit]).trim().toUpperCase() : '-';
          let cluster = (colCluster !== -1 && row[colCluster]) ? String(row[colCluster]).trim() : 'Utara';
          let jenis = defaultJenis;

          if (colJenis !== -1 && row[colJenis]) {
            const jRaw = String(row[colJenis]).trim().toUpperCase();
            if (jRaw.includes('OILMAN') || jRaw === 'OM') jenis = 'OM';
            else if (jRaw.includes('WASHING') || jRaw === 'WM') jenis = 'WM';
            else if (jRaw.includes('OPERATOR') || jRaw === 'OPT') jenis = 'OPT';
          } else {
            jenis = defaultJenis;
            // Aturan: Jika upload Roster Operator (OPT), semua personil tetap Operator (OPT)
            // Jangan pernah mengubah menjadi WM hanya karena personil mengoperasikan unit Water Truck (WT)!
            if (defaultJenis === 'OPT') {
              if (nama.toUpperCase().includes('(OM)')) jenis = 'OM';
              else if (nama.toUpperCase().includes('(WM)')) jenis = 'WM';
            } else if (defaultJenis === 'OM') {
              if (nama.toUpperCase().includes('(WM)')) jenis = 'WM';
            } else if (defaultJenis === 'WM') {
              if (nama.toUpperCase().includes('(OM)')) jenis = 'OM';
            }
          }
          if (!['OPT', 'OM', 'WM'].includes(jenis)) jenis = defaultJenis;

          for (const d of dayCols) {
            const rawCode = String(row[d.colIdx] || '').trim().toUpperCase();
            if (!rawCode || rawCode === '-' || rawCode === '0') continue;

            const dayStr = String(d.dayNum).padStart(2, '0');
            const tanggal = `${periodVal}-${dayStr}`;

            let shift = 1;
            let isOff = false;
            let isSpare = false;
            let unitEfektif = unit;

            if (rawCode.includes('NWS') || rawCode.startsWith('N')) {
              shift = 2;
            } else if (rawCode.includes('DWS') || rawCode.startsWith('D')) {
              shift = 1;
            }

            if (['OOFF', 'OFF', 'CCUTI', 'CUTI', 'INDK', 'INDR', 'TR', 'HR'].includes(rawCode)) {
              isOff = true;
            }

            // Sesuai Aturan PRD & Master Armada: Format kode D/N + nomor unit (cth: D520 = WT2520, D515 = LT2515, D20 = LT2620, D620 = WT2620)
            const spareMatch = rawCode.match(/^([DN])(\d{2,5})$/i);
            if (spareMatch) {
              isSpare = true;
              shift = spareMatch[1].toUpperCase() === 'N' ? 2 : 1;
              unitEfektif = resolveArmadaFromShiftCode(rawCode, unit, jenis);
            }

            parsedData.push({
              id: `ROSTER-${r}-${d.dayNum}`,
              jenis,
              nrp: nik || `NIK-${r}`,
              nik: nik || `NIK-${r}`,
              nama: nama || `Pegawai ${r}`,
              unit: unit || '-',
              cluster: cluster || 'Utara',
              unitEfektif: unitEfektif || unit || '-',
              tanggal,
              shift,
              kodeShift: rawCode,
              isSpare,
              isOff
            });
          }
        }
      } else {
        // ========================================================
        // B. PARSING FORMAT FLAT VERTIKAL (CADANGAN/LEGACY)
        // ========================================================
        for (let r = headerRowIdx + 1; r < rawRows.length; r++) {
          const row = rawRows[r] || [];
          const nik = (colNik !== -1 && row[colNik]) ? String(row[colNik]).trim() : '';
          const nama = (colNama !== -1 && row[colNama]) ? String(row[colNama]).trim() : '';
          if (!nik && !nama) continue;

          let unit = (colUnit !== -1 && row[colUnit]) ? String(row[colUnit]).trim().toUpperCase() : '-';
          let cluster = (colCluster !== -1 && row[colCluster]) ? String(row[colCluster]).trim() : 'Utara';
          let jenis = defaultJenis;
          if (colJenis !== -1 && row[colJenis]) {
            const jRaw = String(row[colJenis]).trim().toUpperCase();
            if (jRaw.includes('OPERATOR') || jRaw.includes('OPT')) jenis = 'OPT';
            else if (jRaw.includes('MECHANIC') || jRaw.includes('MEKANIK') || jRaw.includes('MECH')) jenis = 'MEKANIK';
            else if (jRaw.includes('WASHING') || jRaw.includes('WASH')) jenis = 'WASHINGMAN';
          }

          let tgl = (colTgl !== -1 && row[colTgl]) ? String(row[colTgl]).trim() : '';
          let shift = 1;
          const rawShift = (colShift !== -1 && row[colShift]) ? String(row[colShift]).trim() : '';
          if (rawShift.includes('2') || rawShift.toUpperCase().includes('NIGHT')) shift = 2;

          let kodeShift = (colKode !== -1 && row[colKode]) ? String(row[colKode]).trim().toUpperCase() : (shift === 2 ? 'N' : 'D');

          parsedData.push({
            id: `ROSTER-${Date.now()}-${r}`,
            jenis,
            nrp: nik || `NRP-${r}`,
            nik: nik || `NRP-${r}`,
            nama: nama || `Pegawai ${r}`,
            unit,
            cluster,
            unitEfektif: unit,
            tanggal: tgl,
            shift,
            kodeShift,
            isSpare: false
          });
        }
      }

      if (parsedData.length === 0) {
        showToast('Tidak ada data roster valid yang dapat diparsing!', 'warning');
        return;
      }

      state.parsedRosterData = parsedData;
      renderRosterPreviewRows();
      showToast(`Berhasil mem-parsing ${parsedData.length} data roster ${isMatrixFormat ? '(Format Matriks Tanggal 1-31)' : '(Format Flat)'}!`, 'success');
    } catch (err) {
      console.error('[Process Roster File Error]', err);
      showToast('Gagal memproses file: ' + err.message, 'error');
    }
  };
  reader.readAsBinaryString(file);
}

function renderRosterPreviewRows() {
  const tbody = document.getElementById('roster-preview-tbody');
  const countEl = document.getElementById('preview-record-count');
  if (!tbody) return;

  const list = state.parsedRosterData || [];
  if (countEl) countEl.textContent = `Menampilkan seluruh ${list.length} data yang siap disimpan`;

  tbody.innerHTML = '';
  if (list.length === 0) {
    tbody.innerHTML = '<tr><td colspan="9" class="py-6 text-center text-slate-400 italic">Belum ada file yang di-preview</td></tr>';
    return;
  }

  // Render seluruh data yang diparsing tanpa pembatasan 100 baris
  list.forEach((r, idx) => {
    if (r.unitEfektif === 'LT2520') r.unitEfektif = 'WT2520';
    const tr = document.createElement('tr');
    tr.className = 'hover:bg-slate-50 transition font-medium';
    const kode = String(r.kodeShift || '').trim().toUpperCase();
    let statusBadge = '<span class="text-slate-600 font-medium">Batangan</span>';
    if (r.isSpare) {
      statusBadge = `<span class="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 font-bold border border-emerald-200">Spare ${r.unitEfektif}</span>`;
    } else if (['OOFF', 'OFF', 'CCUTI', 'CUTI'].includes(kode)) {
      statusBadge = `<span class="px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 font-bold border border-rose-200">Off / Cuti</span>`;
    } else if (['INDR', 'INDK', 'TR', 'HR'].includes(kode)) {
      statusBadge = `<span class="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 font-bold border border-blue-200">Induksi/Training</span>`;
    }

    tr.innerHTML = `
      <td class="py-2.5 px-3 text-center font-mono text-[11px] text-slate-400">${idx + 1}</td>
      <td class="py-2.5 px-3 font-bold"><span class="px-2 py-0.5 rounded text-[10px] ${r.jenis === 'OPT' ? 'bg-amber-100 text-amber-800' : (r.jenis === 'OM' ? 'bg-emerald-100 text-emerald-800' : 'bg-cyan-100 text-cyan-800')}">${r.jenis}</span></td>
      <td class="py-2.5 px-3 font-mono text-[11px] font-bold text-slate-900">${r.nrp || r.nik}</td>
      <td class="py-2.5 px-3 text-slate-900 font-semibold">${r.nama}</td>
      <td class="py-2.5 px-3"><span class="inline-block font-mono font-black text-sm text-slate-900 bg-slate-100/90 px-2.5 py-1 rounded-lg border border-slate-200">${r.unit || '-'}</span></td>
      <td class="py-2.5 px-3 font-mono text-[11px]">${r.tanggal}</td>
      <td class="py-2.5 px-3 font-semibold ${r.shift === 2 ? 'text-purple-700' : 'text-blue-700'}">Shift ${r.shift}</td>
      <td class="py-2.5 px-3 font-mono font-bold text-slate-700">${r.kodeShift}</td>
      <td class="py-2.5 px-3">${statusBadge}</td>
    `;
    tbody.appendChild(tr);
  });
}

let _rosterLoadPromise = null;
let _rosterLoadMode = null;
async function loadRosterFromSupabase(periodFilter = null, force = false) {
  if (!state.supabaseClient) {
    console.warn('[Supabase Roster] Client belum siap');
    return false;
  }
  const isScheduleWindowMode = (periodFilter === '__SCHEDULE_WINDOW__');
  const isActiveWindowMode = (periodFilter === '__ACTIVE_MONTH__');
  const todayRefStr = (typeof getEffectiveTodayString === 'function') ? getEffectiveTodayString() : new Date().toISOString().split('T')[0];
  const activeMinDateObj = new Date(todayRefStr + 'T00:00:00Z');
  activeMinDateObj.setUTCDate(activeMinDateObj.getUTCDate() - 30);
  const activeMinDateStr = activeMinDateObj.toISOString().split('T')[0];

  const schedMinObj = new Date(todayRefStr + 'T00:00:00Z');
  schedMinObj.setUTCDate(schedMinObj.getUTCDate() - 2);
  const schedMinDateStr = schedMinObj.toISOString().split('T')[0];
  const schedMaxObj = new Date(todayRefStr + 'T00:00:00Z');
  schedMaxObj.setUTCDate(schedMaxObj.getUTCDate() + 3);
  const schedMaxDateStr = schedMaxObj.toISOString().split('T')[0];
  const schedScopeKey = `sched_${schedMinDateStr}_${schedMaxDateStr}`;

  // Jika full/30-hari roster sudah ada di RAM, jangan turunkan dengan window jadwal sempit
  if (isScheduleWindowMode && !force && state._isRosterFullyLoaded && Array.isArray(state.masterRoster) && state.masterRoster.length > 0) {
    return true;
  }

  // Cek Cache TTL Murni (4 jam) terlebih dahulu agar reload web 0 request & super hemat Log Ingestion
  const ROSTER_TTL_MS = 4 * 60 * 60 * 1000;
  let pendingRosterFp = null;
  if (isScheduleWindowMode) {
    const hasTodayInMem = Array.isArray(state.masterRoster) && state.masterRoster.some(r => r && String(r.tanggal || '').split('T')[0] === todayRefStr);
    const savedScope = safeStorage.getItem('SE_MASTER_ROSTER_SCOPE') || '';
    const lastSchedCheckTs = Number(safeStorage.getItem('SE_MASTER_ROSTER_SCHED_CHECK_TS') || safeStorage.getItem('SE_MASTER_ROSTER_TS') || 0);
    const hasValidLocalScope = (savedScope === schedScopeKey || savedScope === 'active_30d' || savedScope === 'active_30d_truncated' || savedScope === 'full' || savedScope === 'full_truncated');
    if (!force && hasTodayInMem && hasValidLocalScope && (Date.now() - lastSchedCheckTs < ROSTER_TTL_MS)) {
      console.log('[Supabase Roster TTL OK] Window jadwal ±3 hari fresh di lokal (0 request):', state.masterRoster.length, 'baris');
      return true;
    }
    if (typeof checkSupabaseTableFingerprint === 'function') {
      const fp = await checkSupabaseTableFingerprint('SE_MASTER_ROSTER_SCHED_FP', [{
        table: 'master_roster',
        tsCol: 'updated_at',
        filterFn: (q => q.gte('tanggal', schedMinDateStr).lte('tanggal', schedMaxDateStr))
      }]);
      if (fp.ok) pendingRosterFp = { key: 'SE_MASTER_ROSTER_SCHED_FP', sig: fp.signature };
      if (!force && hasTodayInMem && savedScope === schedScopeKey && fp.ok && fp.match) {
        try { safeStorage.setItem('SE_MASTER_ROSTER_SCHED_CHECK_TS', String(Date.now())); } catch (eTs) { }
        console.log('[Supabase Fingerprint OK] Master Roster window jadwal identik dengan server:', state.masterRoster.length, 'baris');
        return true;
      }
    }
  } else if (!periodFilter || isActiveWindowMode) {
    const savedScope = safeStorage.getItem('SE_MASTER_ROSTER_SCOPE') || '';
    const lastActiveTs = Number(safeStorage.getItem('SE_MASTER_ROSTER_TS') || 0);
    const hasCachedRoster = Array.isArray(state.masterRoster) && state.masterRoster.length > 0 &&
      (state._isRosterFullyLoaded || (isActiveWindowMode && savedScope === 'active_30d') || (!periodFilter && savedScope === 'full'));
    if (!force && hasCachedRoster && lastActiveTs > 0 && (Date.now() - lastActiveTs < ROSTER_TTL_MS)) {
      state._isRosterFullyLoaded = true;
      console.log('[Supabase Roster TTL OK] Master Roster fresh di lokal (0 request):', state.masterRoster.length, 'baris');
      return true;
    }
    const fpKey = isActiveWindowMode ? 'SE_MASTER_ROSTER_ACTIVE_FP' : 'SE_MASTER_ROSTER_FP';
    if (typeof checkSupabaseTableFingerprint === 'function') {
      const fp = await checkSupabaseTableFingerprint(fpKey, [{
        table: 'master_roster',
        tsCol: 'updated_at',
        filterFn: isActiveWindowMode ? (q => q.gte('tanggal', activeMinDateStr)) : null
      }]);
      if (fp.ok) pendingRosterFp = { key: fpKey, sig: fp.signature };
      if (!force && hasCachedRoster && fp.ok && fp.match) {
        try { safeStorage.setItem('SE_MASTER_ROSTER_TS', String(Date.now())); } catch (eTs) { }
        state._isRosterFullyLoaded = true;
        console.log('[Supabase Fingerprint OK] Master Roster masih identik dengan server:', state.masterRoster.length, 'baris');
        return true;
      }
    }
  }
  if (_rosterLoadPromise) {
    // Jika request baru butuh cakupan lebih luas dari window jadwal yang sedang jalan, tunggu selesai lalu lanjut
    if (_rosterLoadMode === '__SCHEDULE_WINDOW__' && !isScheduleWindowMode) {
      try { await _rosterLoadPromise; } catch (eWait) { }
    } else {
      return _rosterLoadPromise;
    }
  }

  _rosterLoadMode = isScheduleWindowMode ? '__SCHEDULE_WINDOW__' : (isActiveWindowMode ? '__ACTIVE_MONTH__' : (periodFilter || 'full'));
  _rosterLoadPromise = (async () => {
    try {
      const isRosterTabVisible = (state.activeTab === 'master-data' && state.masterActiveSection === 'roster');
      const tbody = isRosterTabVisible ? document.getElementById('db-roster-tbody') : null;
      const countLabel = isRosterTabVisible ? document.getElementById('db-roster-count-label') : null;
      if (tbody && (!state.masterRoster || state.masterRoster.length === 0)) {
        tbody.innerHTML = (typeof generateTableSkeletonTrRows === 'function') ? generateTableSkeletonTrRows(8) : '';
      }
      if (countLabel) {
        countLabel.innerHTML = '';
      }

      const opMap = {};
      if (Array.isArray(state.masterOperators)) {
        state.masterOperators.forEach(o => {
          if (o.nrp) opMap[String(o.nrp).trim()] = o;
        });
      }

      const CHUNK_SIZE = 1000;
      let allRosterData = [];
      let fromOffset = 0;
      let hasMore = true;
      let iteration = 0;
      const MAX_ITERATIONS = isScheduleWindowMode ? 5 : 100; // Kapasitas hingga 100.000 baris roster

      while (hasMore && iteration < MAX_ITERATIONS) {
        iteration++;
        let query = state.supabaseClient
          .from('master_roster')
          .select(SUPABASE_ROSTER_COLS);

        if (isScheduleWindowMode) {
          query = query.gte('tanggal', schedMinDateStr).lte('tanggal', schedMaxDateStr);
        } else if (isActiveWindowMode) {
          query = query.gte('tanggal', activeMinDateStr);
        } else if (periodFilter) {
          query = query.eq('periode', periodFilter);
        }

        query = query
          .order('tanggal', { ascending: true })
          .order('id', { ascending: true })
          .range(fromOffset, fromOffset + CHUNK_SIZE - 1);

        const { data, error } = await query;
        if (error) {
          console.error('[Supabase Roster Error]', error);
          if (allRosterData.length === 0) {
            if (countLabel) countLabel.textContent = 'Gagal memuat data roster dari Cloud Supabase.';
            return false;
          }
          break;
        }

        if (Array.isArray(data) && data.length > 0) {
          allRosterData = allRosterData.concat(data);

          // PROGRESSIVE RENDERING: Setiap chunk 1.000 data langsung dipetakan & ditampilkan ke tabel
          const chunkMapped = data.map((r, idx) => {
            const opInfo = opMap[String(r.nrp).trim()] || {};
            const baseUnit = r.unit || opInfo.unit || '-';
            let unitEfektif = r.unit_efektif || baseUnit;
            const shiftCode = String(r.kode_shift || r.shift_code || 'DWS').trim();
            const matchSpare = shiftCode.match(/^[DN](\d{2,5})$/i);
            if (matchSpare) {
              const resolvedUnit = resolveArmadaFromShiftCode(shiftCode, baseUnit, r.jenis || r.tipe_karyawan);
              if (resolvedUnit && resolvedUnit !== '-') {
                unitEfektif = resolvedUnit;
              }
            } else if (unitEfektif === 'LT2520') {
              unitEfektif = 'WT2520';
            }
            const shiftNum = r.shift || ((shiftCode.toUpperCase().startsWith('N')) ? 2 : 1);
            const armMatch = (state.masterArmada || []).find(a => (a.unit || '').toUpperCase() === (unitEfektif || baseUnit).toUpperCase());
            const resolvedCluster = armMatch?.cluster || opInfo.cluster || 'Selatan';
            return {
              id: r.id || ('ROSTER-' + (fromOffset + idx)),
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

          if (iteration === 1) {
            state.masterRoster = chunkMapped;
          } else {
            state.masterRoster = state.masterRoster.concat(chunkMapped);
          }

          if (isRosterTabVisible && document.getElementById('db-roster-tbody')) {
            renderDatabaseRosterTable();
            if (countLabel) {
              countLabel.innerHTML = `Memuat data Cloud: <strong class="text-brand-600">${state.masterRoster.length.toLocaleString('id-ID')}</strong> data...`;
            }
          }

          if (data.length < CHUNK_SIZE) {
            hasMore = false;
          } else {
            fromOffset += data.length;
          }
        } else {
          hasMore = false;
        }
      }

      if (Array.isArray(state.masterRoster) && state.masterRoster.length > 0) {
        // Simpan cache lokal aman dari QuotaExceededError dengan memprioritaskan window tanggal aktif
        if (typeof saveMasterRosterToCache === 'function') {
          saveMasterRosterToCache(state.masterRoster);
        } else {
          try { safeStorage.setItem('SE_MASTER_ROSTER', JSON.stringify(state.masterRoster.slice(0, 1000))); } catch (e) { }
        }
        try {
          const isTruncatedLocal = state.masterRoster.length > 1500;
          if (isScheduleWindowMode) {
            safeStorage.setItem('SE_MASTER_ROSTER_SCOPE', schedScopeKey);
          } else if (isActiveWindowMode) {
            safeStorage.setItem('SE_MASTER_ROSTER_SCOPE', isTruncatedLocal ? 'active_30d_truncated' : 'active_30d');
          } else if (!periodFilter) {
            safeStorage.setItem('SE_MASTER_ROSTER_SCOPE', isTruncatedLocal ? 'full_truncated' : 'full');
          }
          safeStorage.setItem('SE_MASTER_ROSTER_SCHED_CHECK_TS', String(Date.now()));
          if (pendingRosterFp && !isTruncatedLocal) {
            saveSupabaseFingerprint(pendingRosterFp.key, pendingRosterFp.sig);
          }
        } catch (eFp) { }

        if (!isScheduleWindowMode) {
          state._isRosterFullyLoaded = true;
        }
        console.log('[Supabase Roster] Berhasil memuat total ' + state.masterRoster.length + ' data roster dari Supabase (' + (isScheduleWindowMode ? 'window ±3 hari' : (isActiveWindowMode ? '30 hari' : 'penuh')) + ').');
        if (isRosterTabVisible) {
          renderDatabaseRosterTable();
        }

        // Auto-heal data roster unit 5 angka hanya saat muat roster penuh/tab Roster (bukan saat boot ringan)
        if (!isScheduleWindowMode && typeof autoHealRosterSpareUnitsToSupabase === 'function') {
          autoHealRosterSpareUnitsToSupabase();
        }
        if (force) {
          showToast('Sinkron data roster berhasil (' + state.masterRoster.length + ' personil)', 'success');
        }
        return true;
      } else if (allRosterData.length === 0) {
        if (!periodFilter || isActiveWindowMode) {
          state.masterRoster = [];
          safeStorage.removeItem('SE_MASTER_ROSTER');
        }
        if (isRosterTabVisible) {
          renderDatabaseRosterTable();
        }
        return true;
      }
      return false;
    } catch (err) {
      console.error('[Supabase Roster Exception]', err);
      return false;
    } finally {
      _rosterLoadPromise = null;
      _rosterLoadMode = null;
    }
  })();

  return _rosterLoadPromise;
}

async function saveParsedRoster(append = false) {
  if (!state.parsedRosterData || state.parsedRosterData.length === 0) {
    showToast('Tidak ada data roster hasil parsing untuk disimpan!', 'warning');
    return;
  }

  if (!state.supabaseClient) {
    showToast('Koneksi Supabase belum aktif! Periksa koneksi internet Anda.', 'error');
    return;
  }

  const allSaveBtns = document.querySelectorAll('button[onclick*="saveParsedRoster"]');
  const originalTexts = Array.from(allSaveBtns).map(b => b.innerHTML);
  allSaveBtns.forEach(b => {
    b.disabled = true;
    b.innerHTML = '<span class="inline-flex items-center space-x-2"><svg class="w-3.5 h-3.5 animate-spin text-brand-800" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"></path></svg><span>Menyimpan ke Supabase...</span></span>';
  });

  showToast('Menyimpan ' + state.parsedRosterData.length + ' data roster langsung ke Supabase...', 'info');

  try {
    const periodVal = document.getElementById('roster-upload-period')?.value || '2026-10';

    // 1. Identifikasi semua jenis personil yang ada di file yang sedang diupload (contoh: ['OPT'], ['OM'], ['WM'])
    const uploadJenisSet = [...new Set(state.parsedRosterData.map(r => String(r.jenis || 'OPT').trim().toUpperCase()).filter(Boolean))];

    // 2. Jika bukan mode append murni, bersihkan HANYA data dari jenis personil yang sedang diupload pada periode ini.
    // PENTING: JANGAN PERNAH menghapus seluruh data bulan ini!
    // Contoh: Jika user upload Roster Oilman ('OM'), data Operator ('OPT') dan Washingman ('WM') TETAP AMAN dan TIDAK AKAN DIHAPUS.
    if (!append && periodVal && uploadJenisSet.length > 0) {
      try {
        for (const j of uploadJenisSet) {
          await state.supabaseClient
            .from('master_roster')
            .delete()
            .eq('periode', periodVal)
            .eq('jenis', j);
        }
      } catch (delErr) {
        console.warn('[Replace Role Warning]', delErr);
      }
    }

    // 3. Siapkan baris untuk master_roster sesuai kolom resmi schema Supabase
    const allRows = state.parsedRosterData.map((r, idx) => {
      const nrpClean = String(r.nik || r.nrp || `OP-${idx}`).trim();
      const jenisClean = String(r.jenis || 'OPT').trim().toUpperCase();
      const tglClean = String(r.tanggal || '').trim();
      const kodeShiftClean = String(r.kodeShift || 'DWS').trim();
      const shiftNum = r.shift || (kodeShiftClean.toUpperCase().startsWith('N') ? 2 : 1);
      // Sertakan jenisClean dalam safeId agar tidak ada tabrakan ID primer antar jenis personil (OPT vs OM vs WM)
      const safeId = `ROSTER_${periodVal}_${jenisClean}_${nrpClean}_${tglClean}`.replace(/[^a-zA-Z0-9_-]/g, '_');

      return {
        id: safeId,
        jenis: jenisClean,
        nrp: nrpClean,
        nama: String(r.nama || '').trim(),
        unit: String(r.unit || '-').trim(),
        unit_efektif: String(r.unitEfektif || r.unit || '-').trim(),
        periode: String(r.periode || periodVal).trim(),
        tanggal: tglClean,
        shift: shiftNum,
        kode_shift: kodeShiftClean,
        is_spare: Boolean(r.isSpare)
      };
    });

    // Simpan dalam batch 200 per request (cepat dan aman)
    const BATCH_SIZE = 200;
    let savedCount = 0;
    for (let i = 0; i < allRows.length; i += BATCH_SIZE) {
      let batch = allRows.slice(i, i + BATCH_SIZE);

      // Coba upsert dengan onConflict: 'id' (Primary Key tabel)
      let { error: batchErr } = await state.supabaseClient
        .from('master_roster')
        .upsert(batch, { onConflict: 'id' });

      // Fallback jika database memiliki constraint spesifik nrp,tanggal
      if (batchErr && (batchErr.message?.includes('ON CONFLICT') || batchErr.code === '42P10')) {
        const retryRes = await state.supabaseClient
          .from('master_roster')
          .upsert(batch, { onConflict: 'nrp,tanggal' });
        batchErr = retryRes.error;
      }

      // Fallback adaptif jika ada kolom opsional yang belum ada di schema database pengguna
      let retryCount = 0;
      while (batchErr && batchErr.message && batchErr.message.includes('in the schema cache') && retryCount < 5) {
        retryCount++;
        const colMatch = batchErr.message.match(/Could not find the '([^']+)' column/i);
        const missingCol = colMatch ? colMatch[1] : null;
        if (!missingCol) break;

        console.warn(`[Supabase Roster] Kolom '${missingCol}' tidak ditemukan di tabel Supabase, mencoba batch tanpa kolom tersebut...`);
        batch = batch.map(row => {
          const copy = { ...row };
          delete copy[missingCol];
          return copy;
        });

        let retryRes = await state.supabaseClient
          .from('master_roster')
          .upsert(batch, { onConflict: 'id' });
        if (retryRes.error && (retryRes.error.message?.includes('ON CONFLICT') || retryRes.error.code === '42P10')) {
          retryRes = await state.supabaseClient
            .from('master_roster')
            .upsert(batch, { onConflict: 'nrp,tanggal' });
        }
        batchErr = retryRes.error;
      }

      if (batchErr) {
        throw new Error('Gagal menyimpan batch: ' + batchErr.message);
      }
      savedCount += batch.length;
    }

    // 4. Segera perbarui state.masterRoster di memori secara instan dari data yang baru diunggah
    const uploadedRosterItems = allRows.map((r, idx) => ({
      id: r.id,
      jenis: r.jenis,
      nrp: r.nrp,
      nik: r.nrp,
      nama: r.nama,
      unit: r.unit,
      unitEfektif: r.unit_efektif,
      cluster: 'Selatan',
      periode: r.periode,
      tanggal: r.tanggal,
      shift: r.shift,
      kodeShift: r.kode_shift,
      isSpare: r.is_spare
    }));

    if (!append && periodVal && uploadJenisSet.length > 0) {
      state.masterRoster = (state.masterRoster || []).filter(r => !(r.periode === periodVal && uploadJenisSet.includes(r.jenis)));
    }
    state.masterRoster = (state.masterRoster || []).concat(uploadedRosterItems);
    if (typeof saveMasterRosterToCache === 'function') {
      saveMasterRosterToCache(state.masterRoster);
    } else {
      try { safeStorage.setItem('SE_MASTER_ROSTER', JSON.stringify(state.masterRoster.slice(0, 1000))); } catch (e) { }
    }

    // 5. Langsung beralih ke subtab Database Roster Aktif & render UI seketika
    switchMasterSubtab('database');
    renderDatabaseRosterTable();

    const roleNames = { 'OPT': 'Operator', 'OM': 'Oilman', 'WM': 'Washingman' };
    const uploadedLabels = uploadJenisSet.map(j => roleNames[j] || j).join(' & ');
    const totalRosterCount = (state.masterRoster || []).length;
    showToast(`Sukses! ${savedCount} data Roster ${uploadedLabels} berhasil disimpan & ditampilkan! (Total database: ${totalRosterCount} personil)`, 'success');

    // 6. Muat verifikasi data segar lengkap dari Cloud Supabase di background
    loadRosterFromSupabase(null, true);
  } catch (err) {
    console.error('[Save Roster Error]', err);
    showToast('Gagal menyimpan ke Supabase: ' + err.message, 'error');
  } finally {
    allSaveBtns.forEach((b, idx) => {
      b.disabled = false;
      if (originalTexts[idx]) b.innerHTML = originalTexts[idx];
    });
  }
}

function loadSampleRosterTemplate() {
  showToast('Template sample roster berhasil dimuat!', 'success');
  renderDatabaseRosterTable();
}

/**
 * Memastikan pemisahan ketat antara Job Terjadwal (SCH) dan Job Request (Form Order)
 */
// Status yang dihitung sebagai ACH: ACH / DONE / SERVICE / BD (unit sudah di-action tim lapangan)
function isAchLikeStatus(j) {
  if (!j) return false;
  const s = String(j.status || '').toLowerCase().trim();
  const sf = String(j.status_final || '').toUpperCase().trim();
  return ['ach', 'achieved', 'done', 'service', 'bd', 'breakdown', 'washing', 'washing request', 'wash', 'parkir'].includes(s) ||
    ['ACHIEVED', 'ACH', 'DONE', 'SERVICE', 'BREAKDOWN', 'BD', 'WASHING REQUEST', 'WASHING', 'WASH', 'PARKIR'].includes(sf);
}
window.isAchLikeStatus = isAchLikeStatus;

/**
 * Salin ringkasan job (Job SCH & Job REQ) ke clipboard sesuai format laporan:
 * *PELAPORAN JOB*
 * Kode Unit :
 * Deskripsi :
 * Hm Start & Finish :
 * Jam Start & Finish :
 * Status :
 * Armada :
 * Operator :
 * Mp 1 & 2 :
 * Keterangan :
 */
function copyJobDetailReport() {
  const jobId = state.currentDetailJobId;
  if (!jobId) {
    showToast('ID Job tidak ditemukan.', 'warning');
    return;
  }
  const job = (typeof findJobById === 'function') ? findJobById(jobId) : null;
  if (!job) {
    showToast('Data job tidak ditemukan.', 'error');
    return;
  }

  const isRequest = (typeof isJobAnOrderRequest === 'function')
    ? isJobAnOrderRequest(job)
    : (String(job.id).startsWith('UNS') || job.job_type === 'unsch_lt' || job.job_type === 'unsch_wt');

  const isWt = (job.cat === 'coal' || job.cat === 'rom' || job.cat === 'non_coal' || (job.id && String(job.id).includes('WT')) || job.serviceType === 'watertruck' || job.targetType === 'WT');

  // Format Header Bold sesuai permintaan pengguna (*PELAPORAN JOB*)
  const headerText = '*PELAPORAN JOB*';

  const kodeUnit = job.noLambung || '-';

  // 1. Evaluasi Keterangan (Laporan Aktual Manpower):
  let rawKet = '';
  if (job.status === 'service' || job.unitCondition === 'service') {
    rawKet = job.serviceNotes || job.service_notes || job.keterangan || '';
  } else if (job.status === 'bd' || job.unitCondition === 'breakdown') {
    rawKet = job.bdNotes || job.bd_notes || job.keterangan || 'Breakdown';
  } else if (job.status === 'parkir' || job.unitCondition === 'parkir') {
    rawKet = job.parkirNotes || job.parkir_notes || job.keterangan || 'Parkir / Standby';
  } else if (job.status === 'non_ach' || job.status === 'non-ach') {
    rawKet = job.alasanNonAch || job.non_ach_reason || job.keterangan || 'Non ACH';
  } else {
    rawKet = job.keterangan || job.serviceNotes || '';
  }

  if (rawKet && typeof rawKet === 'string') {
    if (rawKet.startsWith('PHOTOS_ATTACHED')) {
      rawKet = '-';
    } else {
      rawKet = rawKet.replace(/\bPS\s*1000\b/gi, '').replace(/^\[(SERVICE|BREAKDOWN|PARKIR|NON[ _-]ACH)\]:\s*/gi, '').replace(/\s*\(?PS\s*\d*\)?/gi, '').trim() || '-';
    }
  }
  const keterangan = rawKet || '-';

  // 2. Evaluasi Deskripsi (Deskripsi Permintaan dari User Lapangan / Tipe Pekerjaan):
  let deskripsi = '-';
  const catMap = {
    small: 'Small Track',
    digger: 'Greasing Big Digger',
    coal: 'Washing Coal',
    non_coal: 'Washing Non-Coal',
    aircleaner: 'Clean Air Cleaner',
    topup: 'Top Up Oil Check',
    rom: 'Washing ROM'
  };

  if (isRequest) {
    let rawUserDesc = (job.deskripsiAwal || job.deskripsi || '').trim();

    // Cek apakah rawUserDesc tidak sengaja terisi laporan manpower (misal format catatan pengerjaan MP)
    const isDescPollutedByMp = rawUserDesc && (
      rawUserDesc.startsWith('[SERVICE]:') ||
      rawUserDesc.startsWith('[BREAKDOWN]:') ||
      rawUserDesc.startsWith('[PARKIR]:') ||
      rawUserDesc.toLowerCase() === keterangan.toLowerCase() ||
      /(- oli|- refill|sedot waste|semprot aircliner|grease autolube)/i.test(rawUserDesc)
    );

    if (isDescPollutedByMp || !rawUserDesc || rawUserDesc === '-') {
      const fallbackJobType = job.requestedJob || job.requested_job || '';
      if (fallbackJobType && !fallbackJobType.startsWith('-')) {
        deskripsi = fallbackJobType;
      } else if (job.status === 'service' || String(job.kondisi || '').toUpperCase() === 'SERVICE') {
        deskripsi = 'Service / Maintenance';
      } else if (job.status === 'bd' || String(job.kondisi || '').toUpperCase() === 'BREAKDOWN') {
        deskripsi = 'Breakdown';
      } else {
        deskripsi = job.kondisi || (isWt ? 'Washing Request' : 'Job Request Lapangan');
      }
    } else {
      deskripsi = rawUserDesc;
    }
  } else {
    deskripsi = catMap[job.cat] || job.cat || (typeof getJobSchLabel === 'function' ? getJobSchLabel(job) : 'Scheduled Service');
  }

  // 3. Proteksi Mutlak Anti-Duplikasi (Deskripsi vs Keterangan tidak boleh sama persis):
  if (deskripsi.trim().toLowerCase() === keterangan.trim().toLowerCase() && keterangan !== '-') {
    if (isRequest) {
      deskripsi = (job.status === 'service' || String(job.kondisi || '').toUpperCase() === 'SERVICE')
        ? 'Service / Maintenance'
        : (job.requestedJob || job.kondisi || 'Job Request Lapangan');
    } else {
      deskripsi = catMap[job.cat] || (typeof getJobSchLabel === 'function' ? getJobSchLabel(job) : 'Scheduled Service');
    }
  }

  // Evaluasi HM Start & Finish:
  // Aturan pengguna:
  // - Job Request LT: isi HM start & end (sama seperti WT)
  // - Job Schedule LT: TIDAK ADA mengisi HM start & end -> '-'
  // - WT (Job Sch & Request): tetap ada HM start & end
  const hmStartVal = (job.hmStart !== null && job.hmStart !== undefined && job.hmStart !== '') ? job.hmStart : ((job.hmStop !== null && job.hmStop !== undefined && job.hmStop !== '') ? job.hmStop : '');
  const hmEndVal = (job.hmEnd !== null && job.hmEnd !== undefined && job.hmEnd !== '') ? job.hmEnd : ((job.hmReady !== null && job.hmReady !== undefined && job.hmReady !== '') ? job.hmReady : '');

  let hmStartFinish = '-';
  if (!isWt && !isRequest) {
    // Job Schedule LT: tidak ada mengisi HM start & end
    hmStartFinish = '-';
  } else if (hmStartVal && hmEndVal) {
    hmStartFinish = `${hmStartVal} s/d ${hmEndVal}`;
  } else if (hmStartVal || hmEndVal) {
    hmStartFinish = hmStartVal || hmEndVal;
  }

  const startFinish = (job.jamStart || job.jamEnd)
    ? `${job.jamStart || '-'} s/d ${job.jamEnd || '-'}`
    : (job.waktu || '-');

  let statusStr = (job.status ? String(job.status).toUpperCase() : 'SCHEDULED');
  if (job.status === 'ach') statusStr = 'ACH';
  else if (job.status === 'non_ach' || job.status === 'non-ach') statusStr = 'NON ACH';
  else if (job.status === 'pending' || job.isPending) statusStr = 'PENDING';
  else if (job.status === 'scheduled') statusStr = 'SCHEDULED';
  else if (job.status === 'cancel' || job.status === 'cancelled') statusStr = 'CANCEL';
  else if (job.status === 'service') statusStr = 'SERVICE';
  else if (job.status === 'bd' || job.status === 'breakdown') statusStr = 'BREAKDOWN';
  else if (job.status === 'washing' || job.status === 'wash' || job.status_final === 'WASHING REQUEST') statusStr = 'WASHING REQUEST';
  else if (job.status === 'parkir') statusStr = 'PARKIR';
  else if (job.status === 'done') statusStr = 'DONE';

  const armada = (job.armada && job.armada !== '-')
    ? job.armada
    : (job.ltUnit && job.ltUnit !== '-' ? job.ltUnit : (job.wtUnit && job.wtUnit !== '-' ? job.wtUnit : '-'));

  const operator = (job.opt && job.opt !== '-')
    ? job.opt
    : (job.optName && job.optName !== '-' ? job.optName : '-');

  const mps = [job.mp1, job.mp2].filter(m => m && m !== '-' && m !== '');
  const teamMps = (mps.length > 0)
    ? mps.join(' & ')
    : (job.mp && job.mp !== '-' ? job.mp : '-');

  // Template baku laporan sesuai instruksi pengguna:
  const textToCopy = `${headerText}
Kode Unit : ${kodeUnit}
Deskripsi : ${deskripsi}
Hm Start & Finish : ${hmStartFinish}
Jam Start & Finish : ${startFinish}
Status : ${statusStr}
Armada : ${armada}
Operator : ${operator}
Mp 1 & 2 : ${teamMps}
Keterangan : ${keterangan}`;

  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(textToCopy).then(() => {
      showToast('Format laporan berhasil disalin ke clipboard!', 'success');
    }).catch(() => {
      fallbackCopyText(textToCopy);
    });
  } else {
    fallbackCopyText(textToCopy);
  }
}
window.copyJobDetailReport = copyJobDetailReport;

function fallbackCopyText(text) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  try {
    document.execCommand('copy');
    showToast('Format laporan berhasil disalin ke clipboard!', 'success');
  } catch (e) {
    showToast('Gagal menyalin format laporan.', 'error');
  }
  document.body.removeChild(ta);
}

// Helper On-Demand Fetch: Mengambil kolom berat (deskripsi panjang, log, foto) HANYA saat modal detail dibuka (Aturan 1)
// Helper On-Demand Fetch: Mengambil kolom berat (deskripsi panjang, log, dan FOTO) HANYA saat modal detail dibuka (Aturan Egress)
async function fetchJobDetailPayload(jobId) {
  if (!state.supabaseClient || !jobId) return;
  const job = findJobById(jobId);
  const wasPhotosChecked = Boolean(job && job._photosChecked);
  // PENGAMAN MUTLAK: Jangan pernah cari di job_history jika job masih SCHEDULED aktif!
  if (job && String(job.status || '').toLowerCase().trim() === 'scheduled') {
    return;
  }
  // Pisahkan kolom sesuai skema tabel fisik agar tidak memicu HTTP 400 Bad Request
  const histCols = 'id, keterangan, non_ach_reason, fotos, hm_start, hm_end, hm_stop, hm_ready, jam_start, jam_end, durasi, created_at';
  const activeCols = 'id, keterangan, service_notes, bd_notes, non_ach_reason, hm_start, hm_end, hm_stop, hm_ready, jam_start, jam_end, durasi, created_at';
  try {
    const isWt = String(jobId).startsWith('WT');
    const targetHistTable = isWt ? 'job_history_wt' : 'job_history_lt';
    const targetActiveTable = isWt ? 'jobs_wt' : 'jobs_lt';

    // 1. Cek di tabel job_history_lt / job_history_wt (Data Riwayat Selesai)
    let row = null;
    let resHist = await state.supabaseClient.from(targetHistTable).select(histCols).eq('id', jobId).maybeSingle();
    if (resHist && resHist.data) {
      row = resHist.data;
    }

    // 1B. Fallback jika ID di riwayat membawa jam (-HHMM) atau sebaliknya
    if (!row) {
      const cleanBaseId = String(jobId).replace(/-\d{4}$/, '');
      resHist = await state.supabaseClient.from(targetHistTable).select(histCols).or(`id.eq.${cleanBaseId},id.ilike.${cleanBaseId}-%`).limit(1).maybeSingle();
      if (resHist && resHist.data) {
        row = resHist.data;
      }
    }

    // 2. Cek di tabel jobs aktif jika belum ditemukan
    if (!row) {
      const resAct = await state.supabaseClient.from(targetActiveTable).select(activeCols).eq('id', jobId).maybeSingle();
      if (resAct && resAct.data) row = resAct.data;
    }

    // 3. Fallback tabel legacy jobs / job_history
    if (!row) {
      const resLegacyHist = await state.supabaseClient.from('job_history').select(histCols).eq('id', jobId).maybeSingle();
      if (resLegacyHist && resLegacyHist.data) row = resLegacyHist.data;
      else {
        const resLegacyAct = await state.supabaseClient.from('jobs').select(activeCols).eq('id', jobId).maybeSingle();
        if (resLegacyAct && resLegacyAct.data) row = resLegacyAct.data;
      }
    }

    if (row) {
      const job = findJobById(jobId);
      let photosUpdated = false;
      let hmUpdated = false;
      if (job) {
        if (row.deskripsi) job.deskripsi = row.deskripsi;
        if (row.keterangan) job.keterangan = row.keterangan;
        if (row.hm_start !== undefined && row.hm_start !== null) {
          if (job.hmStart !== row.hm_start) { job.hmStart = row.hm_start; hmUpdated = true; }
          job.hm_start = row.hm_start;
        }
        if (row.hm_end !== undefined && row.hm_end !== null) {
          if (job.hmEnd !== row.hm_end) { job.hmEnd = row.hm_end; hmUpdated = true; }
          job.hm_end = row.hm_end;
        }
        if (row.hm_stop !== undefined && row.hm_stop !== null) {
          job.hmStop = row.hm_stop;
          job.hm_stop = row.hm_stop;
        }
        if (row.hm_ready !== undefined && row.hm_ready !== null) {
          job.hmReady = row.hm_ready;
          job.hm_ready = row.hm_ready;
        }
        if (row.jam_start && (!job.jamStart || job.jamStart === '-')) job.jamStart = row.jam_start;
        if (row.jam_end && (!job.jamEnd || job.jamEnd === '-')) job.jamEnd = row.jam_end;
        if (row.durasi && !job.durasi) job.durasi = row.durasi;
        if (row.created_at && !job.created_at) job.created_at = row.created_at;
        if (row.service_notes) {
          if (row.service_notes.startsWith('PHOTOS:')) {
            try {
              const parsed = JSON.parse(row.service_notes.slice(7));
              if (Array.isArray(parsed) && parsed.length > 0 && (!job.fotos || job.fotos.length === 0)) {
                job.fotos = parsed;
                photosUpdated = true;
                safeStorage.setItem('SE_JOB_FOTOS_' + jobId, JSON.stringify(parsed));
              }
            } catch (e) { }
          } else if (!row.service_notes.startsWith('PHOTOS_ATTACHED')) {
            job.serviceNotes = row.service_notes;
          }
        }
        if (row.bd_notes) job.bdNotes = row.bd_notes;
        if (row.non_ach_reason) job.alasanNonAch = row.non_ach_reason;

        // FOTO DARI DATABASE SUPABASE:
        if (job) job._photosChecked = true;
        const jobStatus = String(job?.status || row.status_final || row.status || '').toLowerCase().trim();
        const isRowAchieved = (jobStatus === 'ach' || jobStatus === 'achieved' || jobStatus === 'done' || String(row.status_final || '').toUpperCase() === 'ACHIEVED');
        if (isRowAchieved && Array.isArray(row.fotos) && row.fotos.length > 0) {
          const validP = row.fotos.filter(p => p && typeof p === 'string' && p.trim() !== '');
          if (validP.length > 0) {
            const cleanBase = String(jobId).replace(/-\d{4}$/, '');

            // 1. Simpan ke jobHistory di memori RAM
            if (Array.isArray(state.jobHistory)) {
              state.jobHistory.forEach(h => {
                const hId = String(h.id || h.job_id || h.no_id || '');
                if (hId === String(jobId) || hId === cleanBase || hId.startsWith(cleanBase)) {
                  h.fotos = validP;
                }
              });
            }

            // 2. Simpan ke active jobs di memori RAM
            const pool = [
              ...(state.lubetruckState?.jobs || []),
              ...(state.watertruckState?.jobs || []),
              ...(state.unscheduledLtJobs || []),
              ...(state.unscheduledWtJobs || [])
            ];
            pool.forEach(aj => {
              const aId = String(aj.id || aj.noId || '');
              if (aId === String(jobId) || aId === cleanBase || aId.startsWith(cleanBase)) {
                aj.fotos = validP;
              }
            });

            // 3. Simpan ke safeStorage
            safeStorage.setItem('SE_JOB_FOTOS_' + jobId, JSON.stringify(validP));
            if (cleanBase !== jobId) safeStorage.setItem('SE_JOB_FOTOS_' + cleanBase, JSON.stringify(validP));

            if (job) {
              job.fotos = validP;
            }
            photosUpdated = true;
          }
        }
      }

      if (state.currentDetailJobId === jobId) {
        const reqDescEl = document.getElementById('detail-modal-req-desc');
        if (reqDescEl && (row.deskripsi || row.keterangan)) {
          reqDescEl.textContent = row.deskripsi || row.keterangan || '-';
        }
        const descEl = document.getElementById('detail-modal-deskripsi');
        if (descEl && (row.deskripsi || row.keterangan)) {
          const pEl = descEl.querySelector('p');
          if (pEl) pEl.textContent = row.deskripsi || row.keterangan || '-';
          else descEl.textContent = row.deskripsi || row.keterangan || '-';
        }
        const cleanSn = (row.service_notes && !row.service_notes.startsWith('PHOTOS:') && !row.service_notes.startsWith('PHOTOS_ATTACHED')) ? row.service_notes : '';
        const ketEl = document.getElementById('detail-modal-keterangan');
        if (ketEl && (row.keterangan || cleanSn || row.non_ach_reason)) {
          const rawRowKet = row.keterangan || row.non_ach_reason || cleanSn || '-';
          ketEl.textContent = (typeof formatTopUpAchKeterangan === 'function') ? formatTopUpAchKeterangan(row, rawRowKet) : rawRowKet;
        }

        // Jika foto atau HM berhasil dimuat dari database (atau konfirmasi 0 foto untuk menutup skeleton), refresh tampilan modal
        const isFinishedRow = ['ach', 'achieved', 'done', 'service', 'bd', 'breakdown', 'parkir', 'non_ach', 'non-ach', 'cancel', 'cancelled'].includes(jobStatus);
        if (isFinishedRow) {
          job._detailPayloadFetched = true;
        }
        if (photosUpdated || hmUpdated || !wasPhotosChecked) {
          openJobDetailModal(jobId, true);
        }
      }
    } else {
      if (job) {
        job._photosChecked = true;
        if (!wasPhotosChecked && state.currentDetailJobId === jobId) {
          openJobDetailModal(jobId, true);
        }
      }
    }
  } catch (e) {
    console.warn('[fetchJobDetailPayload error]', e);
    if (job) {
      job._photosChecked = true;
      if (!wasPhotosChecked && state.currentDetailJobId === jobId) {
        openJobDetailModal(jobId, true);
      }
    }
  }
}
window.fetchJobDetailPayload = fetchJobDetailPayload;

function previewCurrentDetailPhoto(index) {
  const job = state.currentDetailJobId ? findJobById(state.currentDetailJobId) : null;
  let photos = window.__currentDetailJobFotos || [];
  if (!photos || photos.length === 0) {
    if (job && Array.isArray(job.fotos) && job.fotos.length > 0) {
      photos = job.fotos.filter(p => p && typeof p === 'string' && p.trim() !== '');
    }
  }
  if (!photos || photos.length === 0) return;
  const unitLabel = job?.noLambung || '';
  if (typeof openPhotoPreview === 'function') {
    openPhotoPreview(photos, `Evidence Foto - ${unitLabel}`, index, unitLabel);
  }
}
window.previewCurrentDetailPhoto = previewCurrentDetailPhoto;

