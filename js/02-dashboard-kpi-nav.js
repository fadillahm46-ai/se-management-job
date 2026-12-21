function initKpiSchedulePicaCharts() {
  if (typeof Chart === 'undefined') return;

  // 0. Ambil status filter aktif untuk kalkulasi dinamis SCH & UNSCH
  const currentDefWeek = (typeof getMiningWeekRange === 'function') ? getMiningWeekRange(new Date()) : { startDate: '2026-11-01', endDate: '2026-11-07' };
  const startDate = document.getElementById('dash-filter-start')?.value || currentDefWeek.startDate;
  const endDate = document.getElementById('dash-filter-end')?.value || currentDefWeek.endDate;
  const clusterFilter = document.getElementById('dash-filter-cluster')?.value || 'ALL';
  const shiftFilter = document.getElementById('dash-filter-shift')?.value || 'ALL';

  // Pastikan data Riwayat Selesai (job_history_lt & job_history_wt) rentang filter sudah ditarik ke RAM (Hot-Window / On-Demand)
  const chartHistRangeKey = `${startDate}|${endDate}`;
  const isChartHistCovered = (typeof window.isHistoryRangeCovered === 'function')
    ? window.isHistoryRangeCovered(startDate, endDate)
    : Boolean(window._hasLoadedJobHistory);
  const _chartDashLast = state._dashChartLastHistFetch;
  const _chartDashOnCooldown = Boolean(_chartDashLast && _chartDashLast.key === chartHistRangeKey && (Date.now() - _chartDashLast.ts < 15000));
  const _chartDashInFlight = Boolean(state._dashChartHistInFlight && state._dashChartHistInFlight.key === chartHistRangeKey && (Date.now() - state._dashChartHistInFlight.ts < 15000));
  const _chartDashRole = String(state.currentUser?.role || '').toLowerCase();
  const _canFetchChartDash = Boolean(state.supabaseClient && state.currentUser && state.activeTab === 'dashboard' && ['admin', 'planner', 'basecontrol', 'base_control', 'bsc', 'track', 'tim_track', 'gl', 'group_leader'].includes(_chartDashRole));
  if (_canFetchChartDash && typeof isDashboardCloudSyncing === 'function' && isDashboardCloudSyncing(startDate, endDate)) {
    if (typeof renderDashboardZeroLoadingState === 'function') renderDashboardZeroLoadingState('Menarik Data...');
    return;
  }
  if (_canFetchChartDash && !isChartHistCovered && !_chartDashOnCooldown && !_chartDashInFlight && typeof loadJobHistoryFromSupabase === 'function') {
    state._dashChartHistInFlight = { key: chartHistRangeKey, ts: Date.now() };
    state._dashChartLastHistFetch = { key: chartHistRangeKey, ts: Date.now() };
    loadJobHistoryFromSupabase(false, startDate, endDate).finally(() => {
      state._dashChartHistInFlight = null;
      if (state.activeTab === 'dashboard') initKpiSchedulePicaCharts();
    });
  }

  const { schJobs: filteredSch, unschJobs: filteredUnsch } = getUnifiedDashboardJobs(startDate, endDate, clusterFilter, shiftFilter);

  // Helper durasi menit per job (Mendukung angka riil, format string '4 mnt', '2 mnt', dan rentang jam)
  const calcJobDurationMins = (job) => {
    if (!job) return 0;
    if (typeof job.durasi === 'number' && !isNaN(job.durasi) && job.durasi > 0) return job.durasi;
    if (typeof job.durasiMins === 'number' && !isNaN(job.durasiMins) && job.durasiMins > 0) return job.durasiMins;
    if (job.durasi && typeof job.durasi === 'string') {
      const str = String(job.durasi).trim().toLowerCase();
      const mMatch = str.match(/(\d+(\.\d+)?)\s*(mnt|menit)/);
      if (mMatch) return Math.round(parseFloat(mMatch[1]));
      const hMatch = str.match(/(\d+(\.\d+)?)\s*(jam|h)/);
      if (hMatch) return Math.round(parseFloat(hMatch[1]) * 60);
      const num = parseFloat(str);
      if (!isNaN(num) && num > 0) return Math.round(num);
    }
    const start = job.jamStart || job.start;
    const end = job.jamEnd || job.finish || job.end;
    if (!start || !end || start === '-' || end === '-') return 0;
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

  // Format menit ke teks jam dan menit
  const formatMinsToHoursMins = (totalM) => {
    const h = Math.floor(totalM / 60);
    const m = totalM % 60;
    return `${h} Jam ${m} Menit`;
  };

  // -----------------------------------------------------------------
  // 1. HITUNG EVENT RIIL (DIAMBIL DARI JOB YANG TELAH DISELESAIKAN)
  // Aturan: Khusus untuk 3 kartu grafik ini, Job Request berstatus SERVICE masuk ke SCHEDULE (Event & Durasi),
  // sedangkan Bar Chart ACH. KPI SCHEDULE & KPI target 95% tetap murni dari jadwal SCH (filteredSch).
  // -----------------------------------------------------------------
  const isJobCompleted = (j) => {
    if (!j) return false;
    const s = String(j.status || '').toLowerCase().trim();
    const sf = String(j.status_final || '').toUpperCase().trim();
    if (['non_ach', 'non-ach', 'cancel', 'cancelled', 'pending', 'scheduled', 'open', 'queue'].includes(s)) return false;
    if (['NON_ACH', 'NON-ACH', 'CANCEL', 'CANCELLED', 'PENDING'].includes(sf)) return false;
    if (['ach', 'achieved', 'done', 'service', 'bd', 'breakdown', 'washing', 'washing request', 'wash'].includes(s)) return true;
    if (['ACHIEVED', 'ACH', 'DONE', 'SERVICE', 'BREAKDOWN', 'BD', 'WASHING REQUEST', 'WASHING', 'WASH'].includes(sf)) return true;
    if (typeof window.isAchLikeStatus === 'function') return window.isAchLikeStatus(j);
    return false;
  };

  // Klasifikasi Job Request yang telah selesai: apakah SERVICE, WASHING, BD Baru (Greasing/Add Oil/Air Cleaner), atau BD Lama
  const classifyCompletedUnschJob = (j) => {
    const s = String(j.status || '').toLowerCase().trim();
    const sf = String(j.status_final || '').toUpperCase().trim();
    const kond = String(j.kondisi || j.unitCondition || '').toLowerCase().trim();
    const ketRaw = String(j.keterangan || j.bdNotes || j.bd_notes || '').trim();
    const reqJobRaw = String(j.requestedJob || j.requested_job || '').trim();
    const descLower = `${j.deskripsi || ''} ${ketRaw}`.toLowerCase();
    const isWt = (j.targetType === 'WT' || j.serviceType === 'watertruck' || j.job_type === 'water' || j.job_type === 'unsch_wt' || String(j.id || '').toUpperCase().startsWith('WT'));

    // 1. Washing Request (WT)
    if (sf === 'WASHING REQUEST' || sf === 'WASHING' || sf === 'WASH' || ['washing', 'washing request', 'wash'].includes(s) || kond === 'washing' || kond === 'washing request') {
      return 'WASHING';
    }
    // 2. Service (masuk ke Schedule pada 3 kartu ini)
    if (sf === 'SERVICE' || s === 'service' || kond === 'service') {
      return 'SERVICE';
    }
    // 3. Breakdown (BD)
    const isBd = (sf === 'BREAKDOWN' || sf === 'BD' || ['bd', 'breakdown'].includes(s) || kond === 'breakdown' || kond === 'bd' || descLower.includes('breakdown') || descLower.includes('[bd]'));
    if (isBd) {
      if (isWt) return 'WASHING';
      // Cek prefix/kategori BD spesifik dari pilihan baru:
      // - BD (Greasing/Adjust Track)
      // - BD (Add Oil/Grease)
      // - BD (Clean Air Cleaner)
      if (/^bd\s*\(\s*greasing/i.test(ketRaw) || /\bbd\s*\(\s*greasing\/adjust\s*track\s*\)/i.test(ketRaw) || /^greasing/i.test(reqJobRaw)) {
        return 'BD_GREASING';
      }
      if (/^bd\s*\(\s*add\s*oil/i.test(ketRaw) || /\bbd\s*\(\s*add\s*oil\/grease\s*\)/i.test(ketRaw) || /^(add\s*oil|top\s*up\s*oil)/i.test(reqJobRaw)) {
        return 'BD_ADD_OIL';
      }
      if (/^bd\s*\(\s*clean\s*air\s*cleaner/i.test(ketRaw) || /\bbd\s*\(\s*clean\s*air\s*cleaner\s*\)/i.test(ketRaw) || /^(clean\s*)?air\s*cleaner/i.test(reqJobRaw)) {
        return 'BD_AIR_CLEANER';
      }
      // Data BD lama (sebelum pemecahan 3 opsi BD): dibagi 10% Greasing, 90% Add Oil, 0% Air Cleaner
      return 'BD_LEGACY';
    }
    // 4. Fallback untuk Job Request lama yang status_final-nya 'DONE' / 'ACHIEVED'
    if (isWt || descLower.includes('washing') || descLower.includes('cuci')) return 'WASHING';
    return 'SERVICE';
  };

  const completedSchJobs = filteredSch.filter(isJobCompleted);
  const rawCompletedUnschJobs = filteredUnsch.filter(isJobCompleted);
  const serviceReqJobs = rawCompletedUnschJobs.filter(j => classifyCompletedUnschJob(j) === 'SERVICE');
  const completedUnschJobs = rawCompletedUnschJobs.filter(j => classifyCompletedUnschJob(j) !== 'SERVICE');
  const cardCompletedSchJobs = [...completedSchJobs, ...serviceReqJobs];

  const schEventCount = cardCompletedSchJobs.length;
  const unschEventCount = completedUnschJobs.length;
  const totalEvents = schEventCount + unschEventCount;
  const schEventPct = totalEvents > 0 ? Math.round((schEventCount / totalEvents) * 100) : 0;
  const unschEventPct = totalEvents > 0 ? (100 - schEventPct) : 0;

  // Update nilai Event di DOM
  const eventCenterPctEl = document.getElementById('kpi-event-center-pct');
  const eventLegendSchEl = document.getElementById('kpi-event-legend-sch');
  const eventLegendUnschEl = document.getElementById('kpi-event-legend-unsch');
  const eventTableSchEl = document.getElementById('kpi-event-table-sch');
  const eventTableUnschEl = document.getElementById('kpi-event-table-unsch');
  const eventTableTotalEl = document.getElementById('kpi-event-table-total');
  const eventHeaderTotalEl = document.getElementById('kpi-event-header-total');

  if (eventCenterPctEl) eventCenterPctEl.textContent = `${schEventPct}%`;
  if (eventLegendSchEl) eventLegendSchEl.textContent = `Schedule (${schEventPct}%)`;
  if (eventLegendUnschEl) eventLegendUnschEl.textContent = `Unschedule (${unschEventPct}%)`;
  if (eventTableSchEl) eventTableSchEl.textContent = schEventCount.toLocaleString('id-ID');
  if (eventTableUnschEl) eventTableUnschEl.textContent = unschEventCount.toLocaleString('id-ID');
  if (eventTableTotalEl) eventTableTotalEl.textContent = `${totalEvents.toLocaleString('id-ID')} Event`;
  if (eventHeaderTotalEl) eventHeaderTotalEl.textContent = `Total Event: ${totalEvents.toLocaleString('id-ID')}`;

  // Render Donut Chart EVENT JOB
  const canvasEvent = document.getElementById('chart-kpi-event-job');
  if (canvasEvent && canvasEvent.getContext) {
    const ctxEvent = canvasEvent.getContext('2d');
    if (kpiEventJobChartInstance) kpiEventJobChartInstance.destroy();

    const hasEvents = totalEvents > 0;
    kpiEventJobChartInstance = new Chart(ctxEvent, {
      type: 'doughnut',
      data: {
        labels: hasEvents ? ['Schedule', 'Unschedule'] : ['Belum Ada Event'],
        datasets: [{
          data: hasEvents ? [schEventPct, unschEventPct] : [1],
          backgroundColor: hasEvents ? ['#1E3A8A', '#F97316'] : ['#E2E8F0'],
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
            enabled: hasEvents,
            callbacks: {
              label: (c) => ` ${c.label}: ${c.raw}% (${c.label === 'Schedule' ? schEventCount.toLocaleString('id-ID') : unschEventCount.toLocaleString('id-ID')} Event)`
            }
          }
        }
      }
    });
  }

  // -----------------------------------------------------------------
  // 2. HITUNG DURASI RIIL (TERMASUK SERVICE JOB REQUEST DI SCHEDULE)
  // -----------------------------------------------------------------
  let schMins = 0;
  cardCompletedSchJobs.forEach(j => {
    schMins += calcJobDurationMins(j);
  });

  let unschMins = 0;
  completedUnschJobs.forEach(j => {
    unschMins += calcJobDurationMins(j);
  });

  const totalMins = schMins + unschMins;
  const formatDurationShort = (totalM) => {
    if (!totalM || totalM <= 0) return '0 Jam';
    const h = Math.floor(totalM / 60);
    const m = Math.round(totalM % 60);
    if (h === 0) return `${m} Mnt`;
    if (m === 0) return `${h} Jam`;
    return `${h}j ${m}m`;
  };

  const schDurPct = totalMins > 0 ? Math.round((schMins / totalMins) * 100) : 0;
  const unschDurPct = totalMins > 0 ? (100 - schDurPct) : 0;

  const durCenterPctEl = document.getElementById('kpi-dur-center-pct');
  const durLegendSchEl = document.getElementById('kpi-dur-legend-sch');
  const durLegendUnschEl = document.getElementById('kpi-dur-legend-unsch');
  const durTableSchEl = document.getElementById('kpi-dur-table-sch');
  const durTableUnschEl = document.getElementById('kpi-dur-table-unsch');
  const durTableTotalEl = document.getElementById('kpi-dur-table-total');
  const durHeaderTotalEl = document.getElementById('kpi-dur-header-total');

  if (durCenterPctEl) durCenterPctEl.textContent = `${schDurPct}%`;
  if (durLegendSchEl) durLegendSchEl.textContent = `Schedule (${schDurPct}%)`;
  if (durLegendUnschEl) durLegendUnschEl.textContent = `Unschedule (${unschDurPct}%)`;
  if (durTableSchEl) durTableSchEl.textContent = formatDurationShort(schMins);
  if (durTableUnschEl) durTableUnschEl.textContent = formatDurationShort(unschMins);
  if (durTableTotalEl) durTableTotalEl.textContent = formatDurationShort(totalMins);
  if (durHeaderTotalEl) durHeaderTotalEl.textContent = `Total: ${formatDurationShort(totalMins)}`;

  // Render Donut Chart DURATION JOB (HRS)
  const canvasDuration = document.getElementById('chart-kpi-duration-job');
  if (canvasDuration && canvasDuration.getContext) {
    const ctxDuration = canvasDuration.getContext('2d');
    if (kpiDurationJobChartInstance) kpiDurationJobChartInstance.destroy();

    const hasDuration = totalMins > 0;
    kpiDurationJobChartInstance = new Chart(ctxDuration, {
      type: 'doughnut',
      data: {
        labels: hasDuration ? ['Schedule', 'Unschedule'] : ['Belum Ada Durasi'],
        datasets: [{
          data: hasDuration ? [schDurPct, unschDurPct] : [1],
          backgroundColor: hasDuration ? ['#1E3A8A', '#F97316'] : ['#E2E8F0'],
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
            enabled: hasDuration,
            callbacks: {
              label: (c) => ` ${c.label}: ${c.raw}% (${c.label === 'Schedule' ? formatDurationShort(schMins) : formatDurationShort(unschMins)})`
            }
          }
        }
      }
    });
  }

  // -----------------------------------------------------------------
  // 2B. DURASI UNSCHEDULE LT/WT (4 KATEGORI: GREASING, ADD OIL, CLEAN AIR CLEANER, WASHING REQUEST)
  // -----------------------------------------------------------------
  const canvasUnschDur = document.getElementById('chart-kpi-unschedule-duration');
  if (canvasUnschDur && canvasUnschDur.getContext) {
    const ctxUnschDur = canvasUnschDur.getContext('2d');
    if (kpiUnscheduledDurationChartInstance) kpiUnscheduledDurationChartInstance.destroy();

    let minsGreasing = 0;
    let minsAddOil = 0;
    let minsAirCleaner = 0;
    let minsWashing = 0;
    let legacyBdMins = 0;

    completedUnschJobs.forEach(j => {
      const dur = calcJobDurationMins(j);
      if (dur <= 0) return;
      const cat = classifyCompletedUnschJob(j);
      if (cat === 'WASHING') {
        minsWashing += dur;
      } else if (cat === 'BD_GREASING') {
        minsGreasing += dur;
      } else if (cat === 'BD_ADD_OIL') {
        minsAddOil += dur;
      } else if (cat === 'BD_AIR_CLEANER') {
        minsAirCleaner += dur;
      } else if (cat === 'BD_LEGACY') {
        legacyBdMins += dur;
      }
    });

    // Aturan pengguna untuk data BD lama: 10% Greasing, 90% Add Oil, 0% Air Cleaner
    if (legacyBdMins > 0) {
      const legacyGreasing = Math.round(legacyBdMins * 0.10);
      const legacyAddOil = legacyBdMins - legacyGreasing;
      minsGreasing += legacyGreasing;
      minsAddOil += legacyAddOil;
    }

    const totalUnschMins = minsGreasing + minsAddOil + minsAirCleaner + minsWashing;

    const pctGreasing = totalUnschMins > 0 ? Math.round((minsGreasing / totalUnschMins) * 100) : 0;
    const pctAddOil = totalUnschMins > 0 ? Math.round((minsAddOil / totalUnschMins) * 100) : 0;
    const pctAirCleaner = totalUnschMins > 0 ? Math.round((minsAirCleaner / totalUnschMins) * 100) : 0;
    const pctWashing = totalUnschMins > 0 ? Math.round((minsWashing / totalUnschMins) * 100) : 0;

    const unschTableGreasing = document.getElementById('kpi-unsch-dur-table-greasing');
    const unschTableAddOil = document.getElementById('kpi-unsch-dur-table-addoil');
    const unschTableAirCleaner = document.getElementById('kpi-unsch-dur-table-aircleaner');
    const unschTableWashing = document.getElementById('kpi-unsch-dur-table-washing');
    const unschTableTotal = document.getElementById('kpi-unsch-dur-table-total');
    const unschHeaderTotal = document.getElementById('kpi-unsch-dur-header-total');
    const unschCenterPct = document.getElementById('kpi-unsch-dur-center-pct');
    const unschCenterLabel = document.getElementById('kpi-unsch-dur-center-label');

    const unschLegGreasing = document.getElementById('kpi-unsch-dur-legend-greasing');
    const unschLegAddOil = document.getElementById('kpi-unsch-dur-legend-addoil');
    const unschLegAirCleaner = document.getElementById('kpi-unsch-dur-legend-aircleaner');
    const unschLegWashing = document.getElementById('kpi-unsch-dur-legend-washing');

    if (unschTableGreasing) unschTableGreasing.textContent = formatMinsToHoursMins(minsGreasing);
    if (unschTableAddOil) unschTableAddOil.textContent = formatMinsToHoursMins(minsAddOil);
    if (unschTableAirCleaner) unschTableAirCleaner.textContent = formatMinsToHoursMins(minsAirCleaner);
    if (unschTableWashing) unschTableWashing.textContent = formatMinsToHoursMins(minsWashing);
    if (unschTableTotal) unschTableTotal.textContent = formatMinsToHoursMins(totalUnschMins);
    if (unschHeaderTotal) unschHeaderTotal.textContent = `Total: ${formatMinsToHoursMins(totalUnschMins)}`;

    if (unschLegGreasing) unschLegGreasing.textContent = `Greasing (${pctGreasing}%)`;
    if (unschLegAddOil) unschLegAddOil.textContent = `Add Oil (${pctAddOil}%)`;
    if (unschLegAirCleaner) unschLegAirCleaner.textContent = `Clean Air Cleaner (${pctAirCleaner}%)`;
    if (unschLegWashing) unschLegWashing.textContent = `Washing Request (${pctWashing}%)`;

    // Cari kategori dominan untuk angka tengah donat
    let dominantPct = 0;
    let dominantLabel = '-';
    if (totalUnschMins > 0) {
      const catEntries = [
        { mins: minsAddOil, pct: pctAddOil, label: 'ADD OIL' },
        { mins: minsGreasing, pct: pctGreasing, label: 'GREASING' },
        { mins: minsAirCleaner, pct: pctAirCleaner, label: 'AIR CLEANER' },
        { mins: minsWashing, pct: pctWashing, label: 'WASHING' }
      ];
      catEntries.sort((a, b) => b.mins - a.mins);
      dominantPct = catEntries[0].pct;
      dominantLabel = catEntries[0].label;
    }

    if (unschCenterPct) unschCenterPct.textContent = totalUnschMins > 0 ? `${dominantPct}%` : '0%';
    if (unschCenterLabel) unschCenterLabel.textContent = totalUnschMins > 0 ? dominantLabel : '-';

    const hasUnschDur = totalUnschMins > 0;
    kpiUnscheduledDurationChartInstance = new Chart(ctxUnschDur, {
      type: 'doughnut',
      data: {
        labels: hasUnschDur ? ['GREASING', 'ADD OIL', 'CLEAN AIR CLEANER', 'WASHING REQUEST'] : ['Belum Ada Permintaan'],
        datasets: [{
          data: hasUnschDur ? [minsGreasing, minsAddOil, minsAirCleaner, minsWashing] : [1],
          backgroundColor: hasUnschDur ? ['#DC2626', '#EA580C', '#0284C7', '#06B6D4'] : ['#E2E8F0'],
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
            enabled: hasUnschDur,
            callbacks: {
              label: (c) => {
                const infoMap = {
                  'GREASING': { pct: pctGreasing, txt: formatMinsToHoursMins(minsGreasing) },
                  'ADD OIL': { pct: pctAddOil, txt: formatMinsToHoursMins(minsAddOil) },
                  'CLEAN AIR CLEANER': { pct: pctAirCleaner, txt: formatMinsToHoursMins(minsAirCleaner) },
                  'WASHING REQUEST': { pct: pctWashing, txt: formatMinsToHoursMins(minsWashing) }
                };
                const info = infoMap[c.label] || { pct: 0, txt: '0 Jam 0 Menit' };
                return ` ${c.label}: ${info.pct}% (${info.txt})`;
              }
            }
          }
        }
      }
    });
  }

  // -----------------------------------------------------------------
  // 3. BAR CHART "ACH. KPI SCHEDULE" (MURNI DARI STATUS RIIL SCH)
  // -----------------------------------------------------------------
  const calcCatStats = (filterFn) => {
    const catJobs = filteredSch.filter(filterFn);
    if (catJobs.length === 0) return 0;
    const done = catJobs.filter(j => window.isAchLikeStatus(j)).length;
    return parseFloat(((done / catJobs.length) * 100).toFixed(1));
  };

  const matchGreasing = j => {
    const cat = String(j.cat || '').toLowerCase();
    const id = String(j.id || '').toUpperCase();
    return cat === 'small' || cat === 'digger' || cat === 'grs' || id.includes('-GRS-') || cat.includes('greas');
  };
  const matchAirCleaner = j => {
    const cat = String(j.cat || '').toLowerCase();
    const id = String(j.id || '').toUpperCase();
    return cat === 'aircleaner' || cat === 'cac' || id.includes('-CAC-') || cat.includes('air');
  };
  const matchTopUp = j => {
    const cat = String(j.cat || '').toLowerCase();
    const id = String(j.id || '').toUpperCase();
    return cat === 'topup' || cat === 'tuo' || id.includes('-TUO-') || cat.includes('top');
  };
  const matchCoal = j => {
    const cat = String(j.cat || '').toLowerCase();
    const id = String(j.id || j.job_id || j.noId || j.no_id || '').toUpperCase();
    if (id.startsWith('WT-WNC') || id.includes('-WNC-')) return false;
    if (id.startsWith('WT-WSC') || id.includes('-WSC-')) return true;
    return (cat === 'coal' || cat === 'rom' || cat === 'wsc') && cat !== 'non_coal' && cat !== 'noncoal';
  };
  const matchNonCoal = j => {
    const cat = String(j.cat || '').toLowerCase();
    const id = String(j.id || j.job_id || j.noId || j.no_id || '').toUpperCase();
    const cluster = String(j.cluster || '').toUpperCase().trim();
    if (id.startsWith('WT-WNC') || id.includes('-WNC-')) return cat !== 'rom' && cluster !== 'ROM';
    if (id.startsWith('WT-WSC') || id.includes('-WSC-')) return false;
    return (cat === 'non_coal' || cat === 'noncoal' || cat === 'wnc') && cat !== 'rom' && cluster !== 'ROM';
  };

  const achCoal = calcCatStats(matchCoal);
  const achNonCoal = calcCatStats(matchNonCoal);
  const achGreasing = calcCatStats(matchGreasing);
  const achAir = calcCatStats(matchAirCleaner);
  const achTopUp = calcCatStats(matchTopUp);

  const canvasAchSchedule = document.getElementById('chart-kpi-ach-schedule');
  if (canvasAchSchedule && canvasAchSchedule.getContext) {
    const ctxAch = canvasAchSchedule.getContext('2d');
    if (kpiAchScheduleBarChartInstance) kpiAchScheduleBarChartInstance.destroy();

    const achData = [achCoal, achNonCoal, achGreasing, achAir, achTopUp];
    // Aturan Pengguna: Jika belum mencapai target ( < 95% ) warna merah, jika tercapai ( >= 95% ) warna biru
    const barColors = achData.map(v => v >= 95 ? '#2563EB' : '#EF4444');
    const barHoverColors = achData.map(v => v >= 95 ? '#1E3A8A' : '#DC2626');

    const barLabelsPlugin = {
      id: 'barLabelsTop',
      afterDatasetsDraw(chart) {
        const { ctx, data } = chart;
        ctx.save();
        ctx.font = 'bold 15px Inter, sans-serif';
        ctx.textAlign = 'center';
        chart.getDatasetMeta(0).data.forEach((bar, index) => {
          const val = data.datasets[0].data[index];
          const isMet = val >= 95;
          ctx.fillStyle = isMet
            ? (document.documentElement.classList.contains('dark-mode') ? '#60A5FA' : '#1E3A8A')
            : '#DC2626';
          ctx.fillText(`${val}%`, bar.x, Math.max(16, bar.y - 8));
        });
        ctx.restore();
      }
    };

    kpiAchScheduleBarChartInstance = new Chart(ctxAch, {
      type: 'bar',
      data: {
        labels: ['WASHING COAL', 'WASHING NON COAL', 'GREASING', 'AIR CLEANER', 'TOP UP OIL'],
        datasets: [
          {
            type: 'bar',
            label: 'Realisasi ACH (%)',
            data: achData,
            backgroundColor: barColors,
            hoverBackgroundColor: barHoverColors,
            borderRadius: { topLeft: 8, topRight: 8, bottomLeft: 0, bottomRight: 0 },
            borderSkipped: false,
            barPercentage: 0.52
          },
          {
            type: 'line',
            label: 'Target KPI (95%)',
            data: [95, 95, 95, 95, 95],
            borderColor: '#EF4444',
            borderWidth: 2,
            borderDash: [5, 5],
            pointRadius: 0,
            fill: false
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        layout: { padding: { top: 22 } },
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
            grid: { color: '#F1F5F9', borderDash: [4, 4] },
            ticks: { stepSize: 20, callback: (v) => v + '%', font: { size: 13, weight: 'bold' } }
          },
          x: {
            grid: { display: false },
            ticks: { font: { size: 12.5, weight: 'bold' } }
          }
        }
      },
      plugins: [barLabelsPlugin]
    });

    // Update teks footer status di bawah grafik secara dinamis
    const footerDescEl = document.getElementById('kpi-ach-schedule-footer-desc');
    const footerStatusEl = document.getElementById('kpi-ach-schedule-footer-status');
    const allTargetMet = achData.every(v => v >= 95);
    if (footerDescEl) {
      footerDescEl.textContent = allTargetMet
        ? '*Semua kategori jadwal melampaui target minimum 95%'
        : '*Kategori berwarna merah belum mencapai target minimum 95%';
    }
    if (footerStatusEl) {
      if (allTargetMet) {
        footerStatusEl.textContent = 'Status: Optimal';
        footerStatusEl.className = 'font-black text-[#1E3A8A]';
      } else {
        footerStatusEl.textContent = 'Status: Di Bawah Target';
        footerStatusEl.className = 'font-black text-rose-600';
      }
    }
  }

  // Render Tabel Performance KPI Schedule (dash-kpi-perf-tbody)
  renderDashboardKpiPerformanceTable(filteredSch);

  // -----------------------------------------------------------------
  function parseTimeToMinutes(timeStr) {
    if (!timeStr || timeStr === '-' || typeof timeStr !== 'string') return null;
    const clean = timeStr.replace('.', ':').trim();
    const m = clean.match(/(\d{1,2}):(\d{2})/);
    if (!m) return null;
    const h = parseInt(m[1], 10);
    const min = parseInt(m[2], 10);
    if (isNaN(h) || isNaN(min)) return null;
    return h * 60 + min;
  }

  // Cek irisan rentang waktu pelaksanaan aktual dengan Jendela Opportunity:
  // Shift 1: 11:55 s/d 13:10 (715m s/d 790m)
  // Shift 2: 23:55 s/d 01:10 (1435m s/d 70m)
  function extractJobExecutionTimes(j) {
    if (!j) return { start: '', end: '' };
    let start = String(j.jamStart || j.jam_start || j.start || '').trim();
    let end = String(j.jamEnd || j.jam_end || j.finish || j.end || '').trim();

    if ((!start || start === '-' || !end || end === '-') && j.realisasi) {
      const rStr = String(j.realisasi).trim();
      const timeMatch = rStr.match(/(\d{1,2}[:.]\d{2})\s*(?:s\/?d|-)\s*(\d{1,2}[:.]\d{2})/i);
      if (timeMatch) {
        if (!start || start === '-') start = timeMatch[1].replace('.', ':');
        if (!end || end === '-') end = timeMatch[2].replace('.', ':');
      }
    }
    return { start, end };
  }

  function isJobOverlapOpportunity(startStr, endStr) {
    const s = parseTimeToMinutes(startStr);
    const e = parseTimeToMinutes(endStr);
    if (s === null && e === null) return false;

    const sMin = s !== null ? s : (e !== null ? Math.max(0, e - 10) : 0);
    const eMin = e !== null ? e : (s !== null ? (s + 10) % 1440 : 0);

    // 1. Shift 1 Window: 11:55 (715) s/d 13:10 (790)
    if (sMin <= eMin) {
      if (sMin <= 790 && eMin >= 715) return true;
    } else {
      // Melintasi tengah hari / tengah malam
      if (eMin >= 715 || sMin <= 790) return true;
    }

    // 2. Shift 2 Window: 23:55 (1435) s/d 01:10 (70)
    if (sMin > eMin) {
      // Melintasi tengah malam (misal 23:50 s/d 00:05) -> memotong rentang opportunity
      return true;
    }
    // Bagian sebelum tengah malam: [1435, 1440)
    if (sMin >= 1200 && eMin >= 1435) return true;
    // Bagian setelah tengah malam (dini hari): [0, 70]
    if (eMin <= 300 && sMin <= 70) return true;

    return false;
  }

  function isOpportunityJobItem(j) {
    if (!j) return false;
    const cat = String(j.cat || '').toLowerCase().trim();
    const idStr = String(j.id || j.job_id || '').toUpperCase();
    const cluster = String(j.cluster || '').toUpperCase().trim();
    const lokasi = String(j.lokasi || '').toUpperCase().trim();
    const jenis = String(j.jenis_pekerjaan || j.typeJob || j.job_type || '').toUpperCase().trim();

    // 1. BUKAN Unscheduled / Order Request
    const isUnsch = (typeof isJobAnOrderRequest === 'function' && isJobAnOrderRequest(j)) ||
      idStr.startsWith('WT-REQ') || idStr.includes('-REQ-') || idStr.includes('-DIR-') ||
      cat === 'unscheduled' || cat === 'request';
    if (isUnsch) return false;

    // 2. HANYA WASHING COAL: Bukan ROM dan Bukan Non-Coal
    if (cat === 'non_coal' || cat === 'wnc' || idStr.includes('-WNC-') || jenis.includes('NON COAL') || jenis.includes('NON-COAL')) {
      return false;
    }
    if (cat === 'rom' || cluster === 'ROM' || cluster.includes('ROM') || lokasi.includes('ROM') || idStr.includes('-ROM-') || idStr.includes('ROM') || jenis.includes('ROM')) {
      return false;
    }
    const isCoal = (cat === 'coal' || cat === 'wsc' || idStr.includes('-WSC-') || idStr.startsWith('WT-WSC') || jenis.includes('WASHING COAL') || jenis === 'WSC');
    if (!isCoal) return false;

    // 3. HANYA STATUS ACH / ACHIEVED (Bukan non-ach, bukan cancel, bukan scheduled)
    const st = String(j.status_final || j.status || '').toLowerCase().trim();
    const isAch = ['ach', 'achieved', 'done'].includes(st);
    if (!isAch) return false;

    // 4. Jam Start dan Finish WAJIB diambil dari kolom realisasi (bukan kolom waktu rencana)
    const { start: tStart, end: tFinish } = (typeof extractJobExecutionTimes === "function") ? extractJobExecutionTimes(j) : { start: String(j.jamStart || j.jam_start || "").trim(), end: String(j.jamEnd || j.jam_end || "").trim() };
    if (!tStart || tStart === '-' || !tFinish || tFinish === '-') {
      return false;
    }

    // 5. Seleksi apakah jam realisasi beririsan (overlap) dengan jendela opportunity
    return isJobOverlapOpportunity(tStart, tFinish);
  }

  // Kumpulkan seluruh data kandidat (dari filteredSch dan state.jobHistory sesuai filter rentang tanggal dashboard)
  const allCandidateJobs = [...(filteredSch || [])];
  (Array.isArray(state.jobHistory) ? state.jobHistory : []).forEach(h => {
    const rawD = (typeof extractPlanDateFromJob === 'function') ? extractPlanDateFromJob(h) : (h.tanggal_rencana || h.tanggal || h.tanggal_eksekusi || h.tanggalRealisasi || '');
    const d = (typeof normalizeDateStr === 'function') ? normalizeDateStr(rawD) : (rawD.includes('T') ? rawD.split('T')[0] : rawD);
    const sD = (typeof normalizeDateStr === 'function') ? normalizeDateStr(startDate) : startDate;
    const eD = (typeof normalizeDateStr === 'function') ? normalizeDateStr(endDate) : endDate;

    if (sD && d && d < sD) return;
    if (eD && d && d > eD) return;
    if (shiftFilter !== 'ALL' && String(h.shift || h.shift_rencana || 1) !== String(shiftFilter)) return;
    if (clusterFilter !== 'ALL' && !isClusterMatchFilter(h.cluster, clusterFilter)) return;
    allCandidateJobs.push(h);
  });

  const combinedOppMap = new Map();
  allCandidateJobs.forEach(job => {
    if (!isOpportunityJobItem(job)) return;

    const jId = String(job.id || job.job_id || '');
    const jNo = String(job.noLambung || job.no_lambung || job.unitCoal || '').trim().toUpperCase();
    const rawDate = (typeof extractPlanDateFromJob === 'function') ? extractPlanDateFromJob(job) : (job.tanggal_rencana || job.tanggal || job.tanggalRealisasi || job.tanggal_eksekusi || '');
    const jDate = (typeof normalizeDateStr === 'function') ? normalizeDateStr(rawDate) : rawDate;
    const jStart = String(job.jamStart || job.jam_start || '').trim();
    const key = jId || `${jDate}_${jNo}_${jStart}`;

    if (!combinedOppMap.has(key)) {
      combinedOppMap.set(key, job);
    } else {
      const ex = combinedOppMap.get(key);
      const hasSop = job.ada_operator || job.adaOperator || job.unit_turun || job.unitTurun;
      if (hasSop && (!ex.ada_operator && !ex.adaOperator)) {
        combinedOppMap.set(key, job);
      }
    }
  });

  const oppJobs = Array.from(combinedOppMap.values());

  function isParamYa(val) {
    if (val === true || val === 1) return true;
    if (!val) return false;
    const s = String(val).trim().toUpperCase();
    return s === 'YA' || s === 'YES' || s === 'TRUE' || s === '1';
  }

  let calculatedSesuai = 0;
  let calculatedTidakSesuai = 0;

  // Evaluasi 3 Parameter SOP: opt ada (YA), unit turun dari atas tanah (YA), unit swing (YA)
  const evaluatedOppLogs = oppJobs.map(item => {
    const snap = item.snapshot_data || {};
    const rawOp = item.adaOperator ?? item.ada_operator ?? snap.adaOperator ?? snap.ada_operator ?? 'Tidak';
    const rawTr = item.unitTurun ?? item.unit_turun ?? snap.unitTurun ?? snap.unit_turun ?? 'Tidak';
    const rawSw = item.unitSwing ?? item.unit_swing ?? snap.unitSwing ?? snap.unit_swing ?? 'Tidak';

    const isOpYa = isParamYa(rawOp);
    const isTrYa = isParamYa(rawTr);
    const isSwYa = isParamYa(rawSw);

    // Sesuai regulasi HANYA JIKA KETIGA parameter YA
    const isRegulasiSesuai = isOpYa && isTrYa && isSwYa;
    const regulasiStatus = isRegulasiSesuai ? 'SESUAI' : 'TIDAK SESUAI';

    if (isRegulasiSesuai) {
      calculatedSesuai++;
    } else {
      calculatedTidakSesuai++;
    }

    return {
      ...item,
      adaOperator: isOpYa ? 'YA' : 'TIDAK',
      unitTurun: isTrYa ? 'YA' : 'TIDAK',
      unitSwing: isSwYa ? 'YA' : 'TIDAK',
      regulasi: regulasiStatus
    };
  });

  const totalOpp = calculatedSesuai + calculatedTidakSesuai;
  const sesuaiPct = totalOpp > 0 ? Math.round((calculatedSesuai / totalOpp) * 100) : 0;
  const tidakSesuaiPct = totalOpp > 0 ? (100 - sesuaiPct) : 0;

  const oppTableSesuaiEl = document.getElementById('kpi-opp-table-sesuai');
  const oppTableTidakSesuaiEl = document.getElementById('kpi-opp-table-tidaksesuai');
  const oppTableTotalEl = document.getElementById('kpi-opp-table-total');
  const oppLegendSesuaiEl = document.getElementById('kpi-opp-legend-sesuai');
  const oppLegendTidakSesuaiEl = document.getElementById('kpi-opp-legend-tidaksesuai');

  if (oppTableSesuaiEl) oppTableSesuaiEl.textContent = calculatedSesuai;
  if (oppTableTidakSesuaiEl) oppTableTidakSesuaiEl.textContent = calculatedTidakSesuai;
  if (oppTableTotalEl) oppTableTotalEl.textContent = `${totalOpp} Event`;
  if (oppLegendSesuaiEl) oppLegendSesuaiEl.textContent = `SESUAI REGULASI (${sesuaiPct}%)`;
  if (oppLegendTidakSesuaiEl) oppLegendTidakSesuaiEl.textContent = `TIDAK SESUAI REGULASI (${tidakSesuaiPct}%)`;

  const canvasOpp = document.getElementById('chart-kpi-opportunity');
  if (canvasOpp && canvasOpp.getContext) {
    const ctxOpp = canvasOpp.getContext('2d');
    if (kpiOpportunityChartInstance) kpiOpportunityChartInstance.destroy();

    const pieLabelsInsidePlugin = {
      id: 'pieLabelsInside',
      afterDatasetsDraw(chart) {
        const { ctx, data } = chart;
        ctx.save();
        ctx.font = 'bold 19px Inter, sans-serif';
        ctx.fillStyle = '#FFFFFF';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const meta = chart.getDatasetMeta(0);
        meta.data.forEach((arc, i) => {
          const val = data.datasets[0].data[i];
          if (val > 5) {
            const center = arc.getCenterPoint();
            ctx.fillText(`${val}%`, center.x, center.y);
          }
        });
        ctx.restore();
      }
    };

    const hasOppData = totalOpp > 0;
    kpiOpportunityChartInstance = new Chart(ctxOpp, {
      type: 'pie',
      data: {
        labels: hasOppData ? ['SESUAI REGULASI', 'TIDAK SESUAI REGULASI'] : ['Belum Ada Pekerjaan Opportunity'],
        datasets: [{
          data: hasOppData ? [sesuaiPct, tidakSesuaiPct] : [1],
          backgroundColor: hasOppData ? ['#BE123C', '#C2410C'] : ['#E2E8F0'],
          hoverBackgroundColor: hasOppData ? ['#9F1239', '#9A3412'] : ['#CBD5E1'],
          borderWidth: 2,
          borderColor: '#FFFFFF'
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            enabled: hasOppData,
            callbacks: {
              label: (c) => ` ${c.label}: ${c.raw}% (${c.label === 'SESUAI REGULASI' ? calculatedSesuai : calculatedTidakSesuai} Event)`
            }
          }
        }
      },
      plugins: hasOppData ? [pieLabelsInsidePlugin] : []
    });
  }

  // Render PICA Opportunity Table (Menampilkan unit-unit yang TIDAK SESUAI REGULASI)
  const picaOnlyList = evaluatedOppLogs.filter(item => item.regulasi === 'TIDAK SESUAI');
  const oppTbody = document.getElementById('pica-opportunity-tbody');
  if (oppTbody) {
    oppTbody.innerHTML = '';
    if (picaOnlyList.length === 0) {
      oppTbody.innerHTML = `
        <tr>
          <td colspan="10" class="py-6 text-center bg-white text-slate-400 italic text-xs">
            Tidak ada temuan kasus PICA di jam opportunity (Seluruh pencucian unit sesuai regulasi atau belum ada penugasan).
          </td>
        </tr>
      `;
    } else {
      picaOnlyList.forEach((item, idx) => {
        const bgClass = (idx % 2 === 0) ? 'bg-[#FFF7ED]/70' : 'bg-white';
        const tr = document.createElement('tr');
        tr.className = `${bgClass} hover:bg-[#FED7AA]/40 transition text-[11px] font-semibold text-slate-800`;

        const unitCoal = item.noLambung || item.unitCoal || item.no_lambung || '-';
        const cleanArmada = (typeof resolveJobArmada === 'function') ? resolveJobArmada(item) : ((item.armada_unit || item.armada || item.wtUnit || '-').trim().toUpperCase());
        const unitWt = cleanArmada || 'WT-';
        const rawDate = item.tanggalRealisasi || item.tanggal_eksekusi || item.tanggal || item.tanggal_rencana || '';
        let displayDate = rawDate;
        if (rawDate && rawDate.includes('-')) {
          const parts = rawDate.split('-');
          if (parts.length === 3) displayDate = `${parts[2]}/${parts[1]}/${parts[0]}`;
        }

        const { start: execStart, end: execEnd } = (typeof extractJobExecutionTimes === "function") ? extractJobExecutionTimes(item) : { start: "", end: "" };
        let startTime = execStart || String(item.jamStart || item.jam_start || "-").trim();
        let finishTime = execEnd || String(item.jamEnd || item.jam_end || "-").trim();
        if (!startTime || startTime === '') startTime = '-';
        if (!finishTime || finishTime === '') finishTime = '-';
        startTime = startTime.replace(':', '.');
        finishTime = finishTime.replace(':', '.');

        tr.innerHTML = `
          <td class="py-2.5 px-2.5 text-center font-mono text-slate-700 border-r border-amber-200/60 whitespace-nowrap">${displayDate}</td>
          <td class="py-2.5 px-2.5 text-center font-black text-slate-900 border-r border-amber-200/60 uppercase">${item.cluster || '-'}</td>
          <td class="py-2.5 px-2.5 text-center font-mono font-bold text-slate-800 border-r border-amber-200/60">${unitWt}</td>
          <td class="py-2.5 px-2.5 text-center border-r border-amber-200/60">
            <span class="inline-block px-2 py-0.5 rounded border border-[#2563EB] font-mono font-black text-[11px] text-[#1E3A8A] bg-blue-50/80">
              ${unitCoal}
            </span>
          </td>
          <td class="py-2.5 px-2.5 text-center font-mono font-bold text-slate-800 border-r border-amber-200/60">${startTime}</td>
          <td class="py-2.5 px-2.5 text-center font-mono font-bold text-slate-800 border-r border-amber-200/60">${finishTime}</td>
          <td class="py-2.5 px-2.5 text-center border-r border-amber-200/60">
            <span class="inline-block px-2 py-0.5 rounded text-[10px] font-black tracking-wide text-rose-800 bg-rose-100/90 border border-rose-300">
              TIDAK SESUAI
            </span>
          </td>
          <td class="py-2.5 px-2.5 text-center font-bold border-r border-amber-200/60">
            ${item.adaOperator === 'YA' ? '<span class="text-emerald-700 font-black">YA</span>' : '<span class="text-rose-600 font-bold">TIDAK</span>'}
          </td>
          <td class="py-2.5 px-2.5 text-center font-bold border-r border-amber-200/60">
            ${item.unitTurun === 'YA' ? '<span class="text-emerald-700 font-black">YA</span>' : '<span class="text-rose-600 font-bold">TIDAK</span>'}
          </td>
          <td class="py-2.5 px-2.5 text-center font-bold">
            ${item.unitSwing === 'YA' ? '<span class="text-emerald-700 font-black">YA</span>' : '<span class="text-rose-600 font-bold">TIDAK</span>'}
          </td>
        `;
        oppTbody.appendChild(tr);
      });
    }
  }
}

// ========================================================================
// HELPER KLASIFIKASI KENDALA SCHEDULE TERPADU (SINKRON KPI & PICA)
// ========================================================================
function classifyNonAchProblem(j) {
  const prob = String(j.problemCategory || j.non_ach_category || j.problem_category || '').toUpperCase();
  const ket = String(j.keterangan || j.alasanNonAch || j.non_ach_reason || j.problem_description || '').toUpperCase();

  if (prob === 'RAIN' || prob.includes('RAIN') || ket.includes('RAIN') || ket.includes('LICIN') || ket.includes('SLIPPERY') || ket.includes('HUJAN') || ket.includes('BECEK') || ket.includes('BADAI')) {
    return 'RAIN';
  } else if (prob === 'CROWDED' || prob.includes('CROWD') || ket.includes('CROWD') || ket.includes('PADAT') || ket.includes('ANTRI') || ket.includes('ANTRE')) {
    return 'CROWDED';
  } else if (prob.includes('ARMADA') || prob.includes('LT') || prob.includes('WT') || prob.includes('BD') || ket.includes('ARMADA') || ket.includes('LUBETRUCK') || ket.includes('WATERTRUCK') || ket.includes('MOBIL') || ket.includes('TRUK') || ket.includes('LT BD') || ket.includes('WT BD')) {
    return 'LT_WT_BD';
  } else if (prob === 'UNSAFE ACCESS' || prob.includes('UNSAFE') || ket.includes('UNSAFE') || ket.includes('AKSES') || ket.includes('BLASTING') || ket.includes('LEDAKAN') || ket.includes('TERTUTUP') || ket.includes('LONGSOR')) {
    return 'UNSAFE_ACCESS';
  }
  return 'UNSAFE_ACCESS';
}

function isJobNonAchProblem(j) {
  if (!j) return false;
  const idStr = String(j.id || '').toUpperCase();
  const cat = String(j.cat || '').toLowerCase();
  const isUnsch = idStr.startsWith('UNS') || idStr.startsWith('LT-REQ') || idStr.startsWith('WT-REQ') || idStr.includes('-REQ-') || idStr.includes('-DIR-') || cat === 'unscheduled' || cat === 'request';
  if (isUnsch) return false;

  const st = String(j.status_final || j.status || '').toLowerCase().trim();
  const cond = String(j.kondisi || j.unitCondition || j.keadaan_unit || '').toLowerCase().trim();

  // ATURAN PENGGUNA: Unit produksi yang SERVICE atau di-backup saat service masuknya ACH, BUKAN NON-ACH!
  if (st === 'service' || cond === 'service') {
    return false;
  }

  // HANYA schedule yang benar-benar berstatus Non-ACH yang masuk hitungan
  if (st === 'non_ach' || st === 'non-ach' || idStr.includes('NON-ACH') || idStr.includes('NON_ACH')) {
    return true;
  }
  return false;
}

// ========================================================================
// FUNGSI RENDER TABEL PERFORMANCE KPI SCHEDULE (dash-kpi-perf-tbody)
// PROBLEM LT/WT (%) DITAMPILKAN DALAM PERSENAN DENGAN FONT DIPERBESAR 20%
// ========================================================================
function renderDashboardKpiPerformanceTable(filteredSchJobs) {
  const tbody = document.getElementById('dash-kpi-perf-tbody');
  if (!tbody) return;

  if ((!filteredSchJobs || filteredSchJobs.length === 0) && state.supabaseClient && !window._hasLoadedJobHistory) {
    showTableLazyLoading(tbody, 'Menyiapkan analitik KPI Schedule...', 'brand');
    return;
  }

  const schJobs = filteredSchJobs || [];
  const categories = [
    {
      name: 'GREASING (Unit Small dan Big Digger)',
      filter: j => {
        const cat = String(j.cat || '').toLowerCase();
        const id = String(j.id || '').toUpperCase();
        return cat === 'small' || cat === 'digger' || cat === 'grs' || id.includes('-GRS-') || cat.includes('greas');
      }
    },
    {
      name: 'CLEAN AIR CLEANER',
      filter: j => {
        const cat = String(j.cat || '').toLowerCase();
        const id = String(j.id || '').toUpperCase();
        return cat === 'aircleaner' || cat === 'cac' || id.includes('-CAC-') || cat.includes('air');
      }
    },
    {
      name: 'TOP UP OIL',
      filter: j => {
        const cat = String(j.cat || '').toLowerCase();
        const id = String(j.id || '').toUpperCase();
        return cat === 'topup' || cat === 'tuo' || id.includes('-TUO-') || cat.includes('top');
      }
    },
    {
      name: 'WASHING COAL (Coal dan ROM)',
      filter: j => {
        const cat = String(j.cat || '').toLowerCase();
        const id = String(j.id || j.job_id || j.noId || j.no_id || '').toUpperCase();
        if (id.startsWith('WT-WNC') || id.includes('-WNC-')) return false;
        if (id.startsWith('WT-WSC') || id.includes('-WSC-')) return true;
        return (cat === 'coal' || cat === 'rom' || cat === 'wsc') && cat !== 'non_coal';
      }
    },
    {
      name: 'WASHING NON COAL',
      filter: j => {
        const cat = String(j.cat || '').toLowerCase();
        const id = String(j.id || j.job_id || j.noId || j.no_id || '').toUpperCase();
        if (id.startsWith('WT-WNC') || id.includes('-WNC-')) return true;
        if (id.startsWith('WT-WSC') || id.includes('-WSC-')) return false;
        return cat === 'non_coal' || cat === 'noncoal' || cat === 'wnc';
      }
    }
  ];

  tbody.innerHTML = '';

  categories.forEach((cat, idx) => {
    const catJobs = schJobs.filter(cat.filter);
    const total = catJobs.length;
    const done = catJobs.filter(j => window.isAchLikeStatus(j)).length;
    const nonAch = catJobs.filter(isJobNonAchProblem);
    const achRate = total > 0 ? ((done / total) * 100).toFixed(1) : '0.0';

    let countRain = 0;
    let countUnsafe = 0;
    let countCrowded = 0;
    let countBd = 0;

    nonAch.forEach(j => {
      const type = classifyNonAchProblem(j);
      if (type === 'RAIN') countRain++;
      else if (type === 'UNSAFE_ACCESS') countUnsafe++;
      else if (type === 'CROWDED') countCrowded++;
      else if (type === 'LT_WT_BD') countBd++;
    });

    // Hitung persentase kendala dari total jadwal kategori (Diperbesar 20% dan ditampilkan persen)
    const pctRain = total > 0 ? ((countRain / total) * 100).toFixed(1) : '0.0';
    const pctUnsafe = total > 0 ? ((countUnsafe / total) * 100).toFixed(1) : '0.0';
    const pctCrowded = total > 0 ? ((countCrowded / total) * 100).toFixed(1) : '0.0';
    const pctBd = total > 0 ? ((countBd / total) * 100).toFixed(1) : '0.0';

    const isTargetMet = parseFloat(achRate) >= 95.0;
    const achBadgeClass = isTargetMet
      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
      : (parseFloat(achRate) > 0 ? 'bg-amber-50 text-amber-700 border-amber-200' : 'bg-slate-50 text-slate-500 border-slate-200');

    const tr = document.createElement('tr');
    tr.className = (idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/50') + ' hover:bg-red-50/30 transition text-xs font-semibold text-slate-800';
    tr.innerHTML = `
      <td class="py-2.5 px-3 font-bold text-slate-800 border-r border-slate-200/80">${cat.name}</td>
      <td class="py-2.5 px-3 text-center font-mono font-bold text-slate-700 border-r border-slate-200/80 text-[15px] sm:text-base">95.0%</td>
      <td class="py-2.5 px-3 text-center border-r border-slate-200/80">
        <span class="inline-block px-2.5 py-0.5 rounded font-mono font-black text-[15px] sm:text-base border ${achBadgeClass}">
          ${achRate}%
        </span>
      </td>
      <td class="py-2.5 px-3 text-center font-mono text-base sm:text-lg border-r border-slate-200/80 ${parseFloat(pctRain) > 0 ? 'font-black text-rose-700 bg-rose-50/70' : 'font-medium text-slate-400'}">${pctRain}%</td>
      <td class="py-2.5 px-3 text-center font-mono text-base sm:text-lg border-r border-slate-200/80 ${parseFloat(pctUnsafe) > 0 ? 'font-black text-amber-700 bg-amber-50/70' : 'font-medium text-slate-400'}">${pctUnsafe}%</td>
      <td class="py-2.5 px-3 text-center font-mono text-base sm:text-lg border-r border-slate-200/80 ${parseFloat(pctCrowded) > 0 ? 'font-black text-purple-700 bg-purple-50/70' : 'font-medium text-slate-400'}">${pctCrowded}%</td>
      <td class="py-2.5 px-3 text-center font-mono text-base sm:text-lg ${parseFloat(pctBd) > 0 ? 'font-black text-blue-700 bg-blue-50/70' : 'font-medium text-slate-400'}">${pctBd}%</td>
    `;
    tbody.appendChild(tr);
  });

  // Render matriks kendala PICA dashboard agar sinkron seketika
  if (typeof renderDashboardPicaMatrix === 'function') {
    renderDashboardPicaMatrix();
  }
}

// ========================================================================
// FUNGSI RENDER MATRIKS KENDALA PICA DASHBOARD (BLOK 4 BARU)
// SINKRON 100% DENGAN TABEL KPI ATAS DALAM BENTUK JUMLAH KASUS (QTY)
// ========================================================================
function renderDashboardPicaMatrix() {
  const tbody = document.getElementById('dash-pica-matrix-tbody');
  const tfoot = document.getElementById('dash-pica-matrix-tfoot');
  if (!tbody) return;

  const currentDefWeek = (typeof getMiningWeekRange === 'function') ? getMiningWeekRange(new Date()) : { startDate: '2026-11-01', endDate: '2026-11-07' };
  const startDate = document.getElementById('dash-filter-start')?.value || currentDefWeek.startDate;
  const endDate = document.getElementById('dash-filter-end')?.value || currentDefWeek.endDate;
  const clusterFilter = document.getElementById('dash-filter-cluster')?.value || 'ALL';
  const shiftFilter = document.getElementById('dash-filter-shift')?.value || 'ALL';

  // Jika riwayat cloud rentang tanggal ini belum ter-load dan sedang tidak fetching, ambil On-Demand tanpa memblokir UI
  const picaMatrixRangeKey = `${startDate}|${endDate}`;
  const isPicaMatrixHistCovered = (typeof window.isHistoryRangeCovered === 'function')
    ? window.isHistoryRangeCovered(startDate, endDate)
    : Boolean(window._hasLoadedJobHistory);
  const _picaDashLast = state._dashPicaLastHistFetch;
  const _picaDashOnCooldown = Boolean(_picaDashLast && _picaDashLast.key === picaMatrixRangeKey && (Date.now() - _picaDashLast.ts < 15000));
  const _picaDashInFlight = Boolean(state._dashPicaHistInFlight && state._dashPicaHistInFlight.key === picaMatrixRangeKey && (Date.now() - state._dashPicaHistInFlight.ts < 15000));
  const _picaDashRole = String(state.currentUser?.role || '').toLowerCase();
  const _canFetchPicaDash = Boolean(state.supabaseClient && state.currentUser && state.activeTab === 'dashboard' && ['admin', 'planner', 'basecontrol', 'base_control', 'bsc', 'track', 'tim_track', 'gl', 'group_leader'].includes(_picaDashRole));
  if (_canFetchPicaDash && typeof isDashboardCloudSyncing === 'function' && isDashboardCloudSyncing(startDate, endDate)) {
    if (typeof showTableLazyLoading === 'function') {
      showTableLazyLoading(tbody, 'Menarik data matriks kendala PICA...', 'amber', 5);
    }
    if (tfoot) tfoot.innerHTML = '';
    return;
  }
  if (_canFetchPicaDash && !isPicaMatrixHistCovered && !_picaDashOnCooldown && !_picaDashInFlight && typeof loadJobHistoryFromSupabase === 'function') {
    state._dashPicaHistInFlight = { key: picaMatrixRangeKey, ts: Date.now() };
    state._dashPicaLastHistFetch = { key: picaMatrixRangeKey, ts: Date.now() };
    loadJobHistoryFromSupabase(false, startDate, endDate).finally(() => {
      state._dashPicaHistInFlight = null;
      if (state.activeTab === 'dashboard') renderDashboardPicaMatrix();
    });
  }

  // Ambil seluruh job schedule dari unified (antrean aktif + riwayat terkunci)
  const { schJobs } = (typeof getUnifiedDashboardJobs === 'function')
    ? getUnifiedDashboardJobs(startDate, endDate, clusterFilter, shiftFilter)
    : { schJobs: [] };
  const allJobs = schJobs || [];

  const categories = [
    {
      no: 1,
      name: 'GREASING (UNIT SMALL DAN BIG DIGGER)',
      filter: j => {
        const cat = String(j.cat || '').toLowerCase();
        const id = String(j.id || '').toUpperCase();
        return cat === 'small' || cat === 'digger' || cat === 'grs' || id.includes('-GRS-') || cat.includes('greas');
      }
    },
    {
      no: 2,
      name: 'CLEAN AIR CLEANER',
      filter: j => {
        const cat = String(j.cat || '').toLowerCase();
        const id = String(j.id || '').toUpperCase();
        return cat === 'aircleaner' || cat === 'cac' || id.includes('-CAC-') || cat.includes('air');
      }
    },
    {
      no: 3,
      name: 'TOP UP OIL',
      filter: j => {
        const cat = String(j.cat || '').toLowerCase();
        const id = String(j.id || '').toUpperCase();
        return cat === 'topup' || cat === 'tuo' || id.includes('-TUO-') || cat.includes('top');
      }
    },
    {
      no: 4,
      name: 'WASHING COAL (COAL DAN ROM)',
      filter: j => {
        const cat = String(j.cat || '').toLowerCase();
        const id = String(j.id || j.job_id || j.noId || j.no_id || '').toUpperCase();
        if (id.startsWith('WT-WNC') || id.includes('-WNC-')) return false;
        if (id.startsWith('WT-WSC') || id.includes('-WSC-')) return true;
        return (cat === 'coal' || cat === 'rom' || cat === 'wsc') && cat !== 'non_coal';
      }
    },
    {
      no: 5,
      name: 'WASHING NON COAL',
      filter: j => {
        const cat = String(j.cat || '').toLowerCase();
        const id = String(j.id || j.job_id || j.noId || j.no_id || '').toUpperCase();
        if (id.startsWith('WT-WNC') || id.includes('-WNC-')) return true;
        if (id.startsWith('WT-WSC') || id.includes('-WSC-')) return false;
        return cat === 'non_coal' || cat === 'noncoal' || cat === 'wnc';
      }
    }
  ];

  let sumRain = 0;
  let sumUnsafe = 0;
  let sumCrowded = 0;
  let sumBd = 0;
  let sumTotal = 0;

  tbody.innerHTML = '';

  categories.forEach((cat, idx) => {
    const catJobs = allJobs.filter(cat.filter);
    const catNonAch = catJobs.filter(isJobNonAchProblem);

    let countRain = 0;
    let countUnsafe = 0;
    let countCrowded = 0;
    let countBd = 0;

    catNonAch.forEach(j => {
      const type = classifyNonAchProblem(j);
      if (type === 'RAIN') countRain++;
      else if (type === 'UNSAFE_ACCESS') countUnsafe++;
      else if (type === 'CROWDED') countCrowded++;
      else if (type === 'LT_WT_BD') countBd++;
    });

    const rowTotal = countRain + countUnsafe + countCrowded + countBd;
    sumRain += countRain;
    sumUnsafe += countUnsafe;
    sumCrowded += countCrowded;
    sumBd += countBd;
    sumTotal += rowTotal;

    const tr = document.createElement('tr');
    tr.className = idx % 2 === 0 ? 'bg-[#FFF7ED] hover:bg-[#FFEDD5] transition' : 'bg-white hover:bg-[#FFF7ED] transition';
    tr.innerHTML = `
      <td class="py-3.5 px-3 text-center font-mono font-bold text-slate-600 border-r border-amber-200/50 text-sm sm:text-base">${cat.no}</td>
      <td class="py-3.5 px-4 font-black text-slate-900 border-r border-amber-200/50 uppercase tracking-tight text-xs sm:text-[13px]">${cat.name}</td>
      <td class="py-3.5 px-3 text-center font-mono ${countRain > 0 ? 'text-rose-700 bg-rose-50/70 font-black' : 'text-slate-400 font-semibold'} border-r border-amber-200/50 text-sm sm:text-base">${countRain}</td>
      <td class="py-3.5 px-3 text-center font-mono ${countUnsafe > 0 ? 'text-amber-800 bg-amber-100/70 font-black' : 'text-slate-400 font-semibold'} border-r border-amber-200/50 text-sm sm:text-base">${countUnsafe}</td>
      <td class="py-3.5 px-3 text-center font-mono ${countCrowded > 0 ? 'text-purple-700 bg-purple-50/70 font-black' : 'text-slate-400 font-semibold'} border-r border-amber-200/50 text-sm sm:text-base">${countCrowded}</td>
      <td class="py-3.5 px-3 text-center font-mono ${countBd > 0 ? 'text-blue-700 bg-blue-50/70 font-black' : 'text-slate-400 font-semibold'} border-r border-amber-200/50 text-sm sm:text-base">${countBd}</td>
      <td class="py-3.5 px-3 text-center font-mono font-black text-slate-900 text-sm sm:text-base bg-amber-50/30">${rowTotal}</td>
    `;
    tbody.appendChild(tr);
  });

  if (tfoot) {
    tfoot.innerHTML = `
      <tr class="bg-gradient-to-r from-[#FEF3C7] via-[#FDE68A] to-[#FCD34D] text-slate-900 font-black text-xs sm:text-sm border-t-2 border-amber-300">
        <td colspan="2" class="py-3.5 px-4 text-right uppercase tracking-wider border-r border-amber-300 font-extrabold">TOTAL KASUS KENDALA (PICA)</td>
        <td class="py-3.5 px-3 text-center font-mono text-slate-900 border-r border-amber-300 text-base sm:text-xl">${sumRain}</td>
        <td class="py-3.5 px-3 text-center font-mono text-slate-900 border-r border-amber-300 text-base sm:text-xl">${sumUnsafe}</td>
        <td class="py-3.5 px-3 text-center font-mono text-slate-900 border-r border-amber-300 text-base sm:text-xl">${sumCrowded}</td>
        <td class="py-3.5 px-3 text-center font-mono text-slate-900 border-r border-amber-300 text-base sm:text-xl">${sumBd}</td>
        <td class="py-3.5 px-3 text-center font-mono font-black text-rose-800 text-lg sm:text-2xl">${sumTotal} <span class="text-xs sm:text-base font-bold">Unit</span></td>
      </tr>
    `;
  }
}

function fillQuickAuth(nrp, autoSubmit = false) {
  const nrpInput = document.getElementById('input-nrp');
  const passInput = document.getElementById('input-password');
  if (nrpInput) nrpInput.value = nrp;
  if (passInput) passInput.value = nrp;
  if (autoSubmit) {
    handleLoginSubmit();
  }
}

function getCurrentShiftAndWeekInfo(dateObj) {
  const d = dateObj || new Date();
  const hour = d.getHours();
  // Mining Shift 1 (DWS): 05:00 - 16:59, Shift 2 (NWS): 17:00 - 04:59
  const isShift1 = hour >= 5 && hour < 17;
  const shiftNumber = isShift1 ? 1 : 2;
  const shiftCode = isShift1 ? 'DWS' : 'NWS';

  // Mining Week (W39 aktif untuk rentang 27 Sep - 03 Okt 2026)
  const startOfYear = new Date(d.getFullYear(), 0, 1);
  const pastDaysOfYear = (d - startOfYear) / 86400000;
  const weekNum = Math.ceil((pastDaysOfYear + startOfYear.getDay() + 1) / 7);
  const weekString = `W${weekNum || 39}`;

  return {
    shiftNumber,
    shiftCode,
    shiftLabel: `Shift ${shiftNumber} (${shiftCode})`,
    weekString
  };
}

function getEffectiveShift(targetTime = null) {
  if (targetTime) {
    if (targetTime instanceof Date) {
      const h = targetTime.getHours();
      return (h >= 5 && h < 17) ? 1 : 2;
    }
    if (typeof targetTime === 'string') {
      const clean = targetTime.trim().replace('.', ':');
      const m = clean.match(/^(\d{1,2}):(\d{2})/);
      if (m) {
        const h = parseInt(m[1], 10);
        return (h >= 5 && h < 17) ? 1 : 2;
      }
    }
  }
  if (typeof state !== 'undefined' && state && state.currentShift) {
    return Number(state.currentShift) || 1;
  }
  const hour = new Date().getHours();
  return (hour >= 5 && hour < 17) ? 1 : 2;
}
window.getEffectiveShift = getEffectiveShift;

function getMiningWeekRange(dateObj) {
  const baseDate = dateObj ? new Date(dateObj) : new Date();
  const d = isNaN(baseDate.getTime()) ? new Date() : baseDate;
  const day = d.getDay(); // 0 = Minggu (Sunday), 6 = Sabtu (Saturday)
  // Hitung hari Minggu (Sunday) awal week
  const sunday = new Date(d.getFullYear(), d.getMonth(), d.getDate() - day);
  // Hitung hari Sabtu (Saturday) akhir week
  const saturday = new Date(d.getFullYear(), d.getMonth(), d.getDate() - day + 6);

  const formatDate = (date) => {
    const yyyy = date.getFullYear();
    const mm = String(date.getMonth() + 1).padStart(2, '0');
    const dd = String(date.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  };

  return {
    startDate: formatDate(sunday),
    endDate: formatDate(saturday)
  };
}

function setMiningWeekFilter() {
  const startInput = document.getElementById('dash-filter-start');
  const endInput = document.getElementById('dash-filter-end');
  const shiftSelect = document.getElementById('dash-filter-shift');
  const clusterSelect = document.getElementById('dash-filter-cluster');

  // Default ke rentang Mining Week hari ini (Minggu - Sabtu)
  const range = getMiningWeekRange(new Date());
  if (startInput) startInput.value = range.startDate;
  if (endInput) endInput.value = range.endDate;
  if (shiftSelect) shiftSelect.value = 'ALL';
  if (clusterSelect) clusterSelect.value = 'ALL';

  refreshDashboardData();
  renderArmadaJobChart();

  // Sinkronkan ulang data realtime secara langsung dari Supabase
  if (state.supabaseClient && typeof loadJobsFromSupabase === 'function') {
    loadJobsFromSupabase();
  }

  const dispStart = (typeof formatDisplayDate === 'function') ? formatDisplayDate(range.startDate) : range.startDate;
  const dispEnd = (typeof formatDisplayDate === 'function') ? formatDisplayDate(range.endDate) : range.endDate;
  showToast(`Filter tanggal di-reset ke Mining Week hari ini (${dispStart} - ${dispEnd})!`, 'info');
}

let lastObservedShiftNum = null;

function handleLtShiftFilterChange(val) {
  if (!state.lubetruckState) state.lubetruckState = {};
  state.lubetruckState.hasManualShiftFilter = true;
  state.lubetruckState.filterShift = val;
  renderLtScheduleTable();
}

function handleWtShiftFilterChange(val) {
  if (!state.watertruckState) state.watertruckState = {};
  state.watertruckState.hasManualShiftFilter = true;
  state.watertruckState.filterShift = val;
  renderWtScheduleTable();
}

function handleLtClusterFilterChange(val) {
  if (!state.lubetruckState) state.lubetruckState = {};
  state.lubetruckState.hasManualClusterFilter = true;
  state.lubetruckState.filterCluster = val || 'ALL';
  renderLtScheduleTable();
}
window.handleLtClusterFilterChange = handleLtClusterFilterChange;

function handleWtClusterFilterChange(val) {
  if (!state.watertruckState) state.watertruckState = {};
  state.watertruckState.hasManualClusterFilter = true;
  state.watertruckState.filterCluster = val || 'ALL';
  renderWtScheduleTable();
}
window.handleWtClusterFilterChange = handleWtClusterFilterChange;

function updateLiveClocks() {
  const clockEl = document.getElementById('sidebar-live-clock');
  const shiftEl = document.getElementById('sidebar-live-shift');
  const weekEl = document.getElementById('sidebar-live-week');

  const now = new Date();
  const info = getCurrentShiftAndWeekInfo(now);
  state.currentShift = info.shiftNumber;

  if (shiftEl && shiftEl.textContent !== info.shiftLabel) shiftEl.textContent = info.shiftLabel;
  if (weekEl && weekEl.textContent !== info.weekString) weekEl.textContent = info.weekString;
  const dashWeekBadge = document.getElementById('dash-mining-week-badge');
  const desiredWeekBadge = `${info.weekString} (Sun - Sat)`;
  if (dashWeekBadge && dashWeekBadge.textContent !== desiredWeekBadge) {
    dashWeekBadge.textContent = desiredWeekBadge;
  }

  if (clockEl) {
    const day = String(now.getDate()).padStart(2, '0');
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
    const month = monthNames[now.getMonth()];
    const year = now.getFullYear();
    const hours = String(now.getHours()).padStart(2, '0');
    const minutes = String(now.getMinutes()).padStart(2, '0');
    const seconds = String(now.getSeconds()).padStart(2, '0');
    const desiredClock = `${day} ${month} ${year} • ${hours}:${minutes}:${seconds} WITA`;
    if (clockEl.textContent !== desiredClock) {
      clockEl.textContent = desiredClock;
    }
  }

  // Deteksi pergantian shift operasional otomatis (05:00 DWS & 17:00 NWS)
  if (lastObservedShiftNum !== null && lastObservedShiftNum !== info.shiftNumber) {
    console.log(`[Shift Otomatis] Jam kerja beralih ke Shift ${info.shiftNumber} (${info.shiftCode})`);
    const isMp = (state.currentUser?.role === 'mp_lt' || state.currentUser?.role === 'mp_wt' || state.currentUser?.role === 'oilman' || state.currentUser?.role === 'washingman');
    if (isMp) {
      if (state.lubetruckState) state.lubetruckState.hasManualShiftFilter = false;
      if (state.watertruckState) state.watertruckState.hasManualShiftFilter = false;
      if (state.activeTab === 'lt-schedule') renderLtScheduleTable();
      else if (state.activeTab === 'wt-schedule') renderWtScheduleTable();
    }
  }
  lastObservedShiftNum = info.shiftNumber;
}

async function handleLoginSubmit(event) {
  if (event) {
    try {
      event.preventDefault();
      event.stopPropagation();
    } catch (e) { }
  }

  const loginErrEl = document.getElementById('login-error-msg');
  const loginErrText = document.getElementById('login-error-text');
  if (loginErrEl) loginErrEl.classList.add('hidden');

  const nrpInput = document.getElementById('input-nrp');
  const passInput = document.getElementById('input-password');
  const btnSignIn = document.getElementById('btn-sign-in');

  const nrp = (nrpInput?.value || '').trim();
  const password = (passInput?.value || '').trim();

  if (!nrp) {
    if (loginErrEl && loginErrText) {
      loginErrText.textContent = 'NRP wajib diisi!';
      loginErrEl.classList.remove('hidden');
    }
    if (nrpInput) nrpInput.focus();
    return;
  }
  if (!password) {
    if (loginErrEl && loginErrText) {
      loginErrText.textContent = 'Password wajib diisi!';
      loginErrEl.classList.remove('hidden');
    }
    if (passInput) passInput.focus();
    return;
  }

  // ANIMASI PROSES MASUK: Logo/Spinner berputar di tombol Sign In
  if (btnSignIn) {
    btnSignIn.disabled = true;
    btnSignIn.innerHTML = `
      <svg class="animate-spin w-4 h-4 text-[#065F46]" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
        <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
        <path class="opacity-95" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
      </svg>
      <span class="tracking-widest">MEMPROSES...</span>
    `;
  }

  try {
    // Berikan jeda animasi singkat (350ms) agar pengguna melihat indikator proses
    await new Promise(resolve => setTimeout(resolve, 350));

    let user = null;
    const nrpLower = nrp.toLowerCase();
    const passLower = password.toLowerCase();

    // 1. CEK POOL LOKAL (Hanya untuk akun yang punya password lokal — akun Supabase diverifikasi server via RPC)
    const activeMockUsers = (typeof MOCK_USERS !== 'undefined' && Array.isArray(MOCK_USERS)) ? MOCK_USERS : [];
    const activeMasterUsers = (typeof state !== 'undefined' && Array.isArray(state?.masterUsers)) ? state.masterUsers : [];
    const userPool = [...activeMockUsers, ...activeMasterUsers];

    user = userPool.find(u => {
      if (!u) return false;
      const uNrpLower = (u.nrp || '').toLowerCase();
      const uPass = String(u.password || '').toLowerCase();
      if (!uPass) return false;

      const matchNrp = (uNrpLower === nrpLower) ||
        (nrpLower === 'track' && (uNrpLower === 'track' || uNrpLower === 'tim_track')) ||
        (nrpLower === 'tim_track' && (uNrpLower === 'track' || uNrpLower === 'tim_track')) ||
        (nrpLower === 'admin' && (uNrpLower === 'admin' || uNrpLower === 'admin01')) ||
        (nrpLower === 'admin01' && (uNrpLower === 'admin' || uNrpLower === 'admin01')) ||
        (nrpLower === 'user' && (uNrpLower === 'user' || uNrpLower === 'user01')) ||
        (nrpLower === 'user01' && (uNrpLower === 'user' || uNrpLower === 'user01')) ||
        (nrpLower === 'om' && (uNrpLower === 'om' || uNrpLower === 'om1001')) ||
        (nrpLower === 'om1001' && (uNrpLower === 'om' || uNrpLower === 'om1001')) ||
        (nrpLower === 'wm' && (uNrpLower === 'wm' || uNrpLower === 'wm2001')) ||
        (nrpLower === 'wm2001' && (uNrpLower === 'wm' || uNrpLower === 'wm2001')) ||
        (nrpLower === 'bsc' && (uNrpLower === 'bsc' || uNrpLower === 'bc01' || uNrpLower === 'basecontrol')) ||
        (nrpLower === 'bc01' && (uNrpLower === 'bsc' || uNrpLower === 'bc01' || uNrpLower === 'basecontrol')) ||
        (nrpLower === 'basecontrol' && (uNrpLower === 'bsc' || uNrpLower === 'bc01' || uNrpLower === 'basecontrol')) ||
        (nrpLower === 'cmc' && (uNrpLower === 'cmc' || uNrpLower === 'cmc01')) ||
        (nrpLower === 'planner' && (uNrpLower === 'planner' || uNrpLower === 'planner01')) ||
        (nrpLower === 'gl' && (uNrpLower === 'gl' || uNrpLower === 'gl01')) ||
        (nrpLower === 'gl01' && (uNrpLower === 'gl' || uNrpLower === 'gl01'));

      if (!matchNrp) return false;

      const matchPass = (uPass === passLower) ||
        (nrpLower === 'track' && password === 'track123') ||
        (nrpLower === 'tim_track' && password === 'track123') ||
        (nrpLower === 'admin' && password === 'admin123') ||
        (nrpLower === 'admin01' && password === 'admin123') ||
        (nrpLower === 'user' && password === 'user123') ||
        (nrpLower === 'user01' && password === 'user123') ||
        (nrpLower === 'om' && password === 'om123') ||
        (nrpLower === 'om1001' && password === 'om123') ||
        (nrpLower === 'wm' && password === 'wm123') ||
        (nrpLower === 'wm2001' && password === 'wm123') ||
        (nrpLower === 'bsc' && password === 'bsc123') ||
        (nrpLower === 'bc01' && password === 'bsc123') ||
        (nrpLower === 'cmc' && password === 'cmc123') ||
        (nrpLower === 'planner' && password === 'planner123') ||
        (nrpLower === 'gl' && password === 'gl123') ||
        (nrpLower === 'gl01' && password === 'gl123') ||
        (password.toLowerCase() === uNrpLower) ||
        (password.toLowerCase() === nrpLower);

      return matchPass;
    });

    // 2. VERIFIKASI SERVER VIA SUPABASE RPC AMAN (tanpa menarik kolom password ke client)
    if (!user && typeof ensureSupabaseClient === 'function') {
      ensureSupabaseClient();
    }
    if (!user && typeof state !== 'undefined' && state.supabaseClient) {
      try {
        const timeoutPromise = new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 2500));
        let rpcRes = null;
        if (typeof state.supabaseClient.rpc === 'function') {
          try {
            rpcRes = await Promise.race([
              state.supabaseClient.rpc('verify_user_login', { p_nrp: nrp, p_password: password }),
              timeoutPromise
            ]);
          } catch (eRpc) {
            rpcRes = { error: eRpc };
          }
        }
        const rpcMissing = !rpcRes || (rpcRes.error && (
          rpcRes.error.code === 'PGRST202' ||
          rpcRes.error.code === '42883' ||
          /verify_user_login|could not find the function|does not exist/i.test(String(rpcRes.error.message || ''))
        ));
        if (!rpcMissing && !rpcRes.error) {
          const row = Array.isArray(rpcRes.data) ? rpcRes.data[0] : rpcRes.data;
          if (row && row.nrp) user = { ...row };
        } else {
          // Fallback kompatibilitas bila skrip supabase_audit_security_wal_opt.sql belum dijalankan
          const queryPromise = state.supabaseClient
            .from('users')
            .select(SUPABASE_USER_COLS)
            .ilike('nrp', nrp)
            .eq('password', password)
            .maybeSingle();
          const result = await Promise.race([queryPromise, new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 2500))]);
          if (result && !result.error && result.data) user = { ...result.data };
        }
      } catch (e) {
        console.warn('[Auth] Supabase query skip/timeout:', e.message);
      }
    }

    if (user) {
      // Normalisasi role dan jabatan pengguna sistem secara akurat
      if (user.role === 'mp_lt') user.role = 'oilman';
      if (user.role === 'mp_wt') user.role = 'washingman';
      const rawRoleLow = String(user.role || '').toLowerCase().trim();
      if (['gl', 'group_leader', 'group leader'].includes(rawRoleLow)) user.role = 'gl';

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

      // Pastikan password plaintext tidak pernah disimpan di sesi browser / localStorage
      const safeUser = { ...user };
      delete safeUser.password;
      if (typeof state !== 'undefined') state.currentUser = safeUser;
      if (typeof safeStorage !== 'undefined') {
        safeStorage.setItem('SE_SESSION_USER', JSON.stringify(safeUser));
      }

      // Reset tombol login segera ke kondisi normal agar saat logout nanti tombol sudah siap normal
      if (typeof window.resetLoginButtonState === 'function') window.resetLoginButtonState();
      else if (typeof resetLoginButtonState === 'function') resetLoginButtonState();

      if (typeof showToast === 'function') {
        showToast(`Login berhasil! Selamat bertugas, ${user.nama}`, 'success');
      }
      const _loginRole = String(user.role || '').toLowerCase().trim();
      const _isExecDashLogin = ['admin', 'planner', 'basecontrol', 'base_control', 'bsc', 'track', 'tim_track', 'gl', 'group_leader'].includes(_loginRole);
      if (typeof ensureSupabaseClient === 'function' && ensureSupabaseClient(false)) {
        window._initialBootJobsPending = true;
        if (_isExecDashLogin) window._initialBootHistoryPending = true;
      }
      try {
        renderAppForUser(user);
      } catch (err) {
        console.error('[Login] Error saat renderAppForUser:', err);
      }
      // Mulai sinkronisasi Supabase & Realtime WebSocket setelah user benar-benar login
      try {
        if (typeof initSupabase === 'function') {
          initSupabase(true).then(() => {
            if (typeof startRelaxedBackgroundPolling === 'function') {
              startRelaxedBackgroundPolling();
            }
          }).catch(() => {
            window._initialBootJobsPending = false;
            window._initialBootHistoryPending = false;
          });
        } else {
          window._initialBootJobsPending = false;
          window._initialBootHistoryPending = false;
        }
      } catch (supaLoginErr) {
        window._initialBootJobsPending = false;
        window._initialBootHistoryPending = false;
        console.warn('[Login] initSupabase warning:', supaLoginErr);
      }
    } else {
      // Kembalikan tombol ke keadaan normal jika login gagal
      if (typeof window.resetLoginButtonState === 'function') window.resetLoginButtonState();
      else if (typeof resetLoginButtonState === 'function') resetLoginButtonState();

      // Tampilkan error inline di bawah kolom password
      if (loginErrEl && loginErrText) {
        loginErrText.textContent = 'NRP atau Password salah!';
        loginErrEl.classList.remove('hidden');
      }
      if (passInput) {
        passInput.focus();
      }
    }
  } catch (err) {
    console.error('[Login] Exception tak terduga saat login:', err);
    if (typeof window.resetLoginButtonState === 'function') window.resetLoginButtonState();
    else if (typeof resetLoginButtonState === 'function') resetLoginButtonState();

    if (loginErrEl && loginErrText) {
      loginErrText.textContent = 'Terjadi kesalahan sistem, silakan coba lagi.';
      loginErrEl.classList.remove('hidden');
    }
    if (typeof showToast === 'function') {
      showToast('Gagal memproses login: ' + (err.message || 'Kesalahan sistem'), 'error');
    }
  }
}

function renderAppForUser(user) {
  // Reset cache navigasi & dirty-state agar pergantian akun/role selalu merender bersih
  _lastActiveTabPane = null;
  _lastActiveSidebarBtn = null;
  _lastActiveMobNavBtn = null;
  window._tabLastRenderedVersion = {};
  window._acSyncedThisSession = false;
  window._acNeedsFingerprintVerify = true;
  window._dashboardRenderedInZeroLoading = false;
  window._mpDashboardRenderedInZeroLoading = false;
  markTabsDirty('all');

  // KONTROL AKSES EXCEL: Hanya Admin dan Base Control yang boleh melihat & mengunduh Excel
  // KONTROL AKSES EXCEL:
  const userRole = String(user.role || '').toLowerCase();
  const isBaseControl = ['basecontrol', 'base_control', 'bsc'].includes(userRole);
  const isTrack = ['track', 'tim_track'].includes(userRole);
  const isGl = ['gl', 'group_leader'].includes(userRole);
  const isCmc = (userRole === 'cmc');
  const isStrictAdmin = (userRole === 'admin');
  const isAdmin = (userRole === 'admin' || userRole === 'planner');

  // Tombol export jadwal & log umum (LT, WT, JobReq): Admin, Base Control, Track, CMC, GL
  const canExportGeneralExcel = (isAdmin || isBaseControl || isTrack || isCmc || isGl);
  document.querySelectorAll('.btn-export-excel:not(.btn-export-riwayat):not(.btn-export-pica)').forEach(el => {
    if (canExportGeneralExcel) el.classList.remove('hidden');
    else el.classList.add('hidden');
  });

  // Tombol export Riwayat Selesai
  const canExportRiwayat = (isAdmin || isBaseControl || isTrack || isCmc || isGl);
  document.querySelectorAll('.btn-export-riwayat').forEach(el => {
    if (canExportRiwayat) el.classList.remove('hidden');
    else el.classList.add('hidden');
  });

  // Tombol export Log PICA Kendala
  const canExportPica = (isAdmin || isBaseControl || isTrack || isCmc || isGl);
  document.querySelectorAll('.btn-export-pica').forEach(el => {
    if (canExportPica) el.classList.remove('hidden');
    else el.classList.add('hidden');
  });

  // Tombol export Clean Air Cleaner
  const canExportAirCleaner = (isAdmin || isBaseControl || isTrack || isCmc || isGl);
  const btnDownloadAc = document.getElementById('btn-download-aircleaner');
  if (btnDownloadAc) {
    if (canExportAirCleaner) btnDownloadAc.classList.remove('hidden');
    else btnDownloadAc.classList.add('hidden');
  }

  // KONTROL AKSES FITUR EDIT / HAPUS MASAL (SCHEDULE & RIWAYAT): ADMIN & PLANNER
  const isAdminRole = (userRole === 'admin' || userRole === 'planner');

  // KONTROL AKSES TOMBOL RESET SIKLUS AIR CLEANER: HANYA ADA DI AKSES ADMIN (Hilangkan untuk BSC, OM, WM, USER)
  const btnResetAc = document.getElementById('btn-reset-aircleaner');
  if (btnResetAc) {
    if (isAdminRole) btnResetAc.classList.remove('hidden');
    else btnResetAc.classList.add('hidden');
  }
  const bulkSelectBtns = [
    document.getElementById('btn-toggle-select-lt-sched'),
    document.getElementById('btn-toggle-select-wt-sched'),
    document.getElementById('btn-toggle-select-comp'),
    document.getElementById('btn-toggle-select-pica')
  ];
  bulkSelectBtns.forEach(btn => {
    if (btn) {
      if (isAdminRole) btn.classList.remove('hidden');
      else btn.classList.add('hidden');
    }
  });

  // Batalkan mode select jika bukan admin
  if (!isAdminRole) {
    if (typeof state !== 'undefined') {
      if (state.isLtSchedSelectMode && typeof cancelLtScheduleSelectMode === 'function') cancelLtScheduleSelectMode();
      if (state.isWtSchedSelectMode && typeof cancelWtScheduleSelectMode === 'function') cancelWtScheduleSelectMode();
      if (state.isCompSelectMode && typeof cancelCompletedSelectMode === 'function') cancelCompletedSelectMode();
      if (state.isPicaSelectMode && typeof cancelPicaSelectMode === 'function') cancelPicaSelectMode();
    }
  }

  // KONTROL AKSES UPLOAD FOTO GOOGLE DRIVE: HANYA ADA DI AKSES ADMIN
  const cardAppsScript = document.getElementById('card-apps-script-setting');
  if (cardAppsScript) {
    if (isAdminRole) cardAppsScript.classList.remove('hidden');
    else cardAppsScript.classList.add('hidden');
  }

  // KONTROL TOMBOL KELUAR DI TAB PROFIL:
  // Khusus akses role user & CMC pada mode HP: tampilkan tombol keluar di menu profil (di bawah instal aplikasi)
  // Untuk role lain (admin, basecontrol, manpower), logout sudah tersedia di menu Lainnya.
  const profileLogoutBtn = document.getElementById('profile-card-logout-btn');
  if (profileLogoutBtn) {
    if (user.role === 'user' || user.role === 'cmc') {
      profileLogoutBtn.classList.remove('hidden');
      profileLogoutBtn.classList.add('flex');
    } else {
      profileLogoutBtn.classList.add('hidden');
      profileLogoutBtn.classList.remove('flex');
    }
  }

  // Bar Switcher Dashboard (LT/WT & INSPEKSI): hanya untuk Admin, Planner, dan GL
  const dashSwitcher = document.getElementById('dashboard-mode-switcher');
  const inspDashEl = document.getElementById('inspeksi-dashboard-container');
  const canUseInspeksiDash = ['admin', 'planner', 'gl', 'group_leader'].includes(String(user.role || '').toLowerCase());
  if (typeof state !== 'undefined') {
    state.activeDashboardSubtab = 'ltwt';
  }
  if (dashSwitcher) {
    if (canUseInspeksiDash) {
      dashSwitcher.classList.remove('hidden');
      dashSwitcher.classList.add('flex');
    } else {
      dashSwitcher.classList.add('hidden');
      dashSwitcher.classList.remove('flex');
    }
  }
  if (inspDashEl) inspDashEl.classList.add('hidden');
  const btnDashLt = document.getElementById('btn-dash-sub-ltwt');
  const btnDashInsp = document.getElementById('btn-dash-sub-inspeksi');
  if (btnDashLt && btnDashInsp) {
    btnDashLt.className = 'px-4 py-1.5 rounded-xl text-xs font-extrabold tracking-wide bg-emerald-600 text-white shadow-2xs transition cursor-pointer';
    btnDashInsp.className = 'px-4 py-1.5 rounded-xl text-xs font-extrabold tracking-wide text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition cursor-pointer';
  }

  console.log('[App] Rendering UI untuk role:', user.role);

  // Forceful layout transition
  const loginView = document.getElementById('view-login');
  const appView = document.getElementById('view-app');

  if (loginView) {
    loginView.classList.add('hidden');
    loginView.style.setProperty('display', 'none', 'important');
  }
  if (appView) {
    appView.classList.remove('hidden');
    appView.style.setProperty('display', 'flex', 'important');
  }

  // Pastikan semua modal dalam keadaan tertutup dan bersih saat login baru
  document.querySelectorAll('[id^="modal-"]').forEach(m => {
    m.classList.add('hidden');
    m.style.display = 'none';
  });

  // Set user badges
  const displayNameEl = document.getElementById('user-display-name');
  const displayRoleEl = document.getElementById('user-display-role');
  const roleBadgeText = document.getElementById('role-badge-text');
  const userAvatar = document.getElementById('user-avatar');

  const roleLabels = {
    admin: 'Administrasi',
    planner: 'Planner',
    gl: 'GL (Group Leader)',
    basecontrol: 'Base Control',
    cmc: 'CMC',
    track: 'Track',
    user: 'User',
    oilman: 'Oilman',
    washingman: 'Washingman',
    mp_lt: 'Oilman',
    mp_wt: 'Washingman'
  };

  if (displayNameEl) displayNameEl.textContent = user.nama;
  if (displayRoleEl) displayRoleEl.textContent = user.jabatan || roleLabels[user.role] || user.role;
  if (roleBadgeText) roleBadgeText.textContent = roleLabels[user.role] || user.role;
  if (userAvatar) userAvatar.textContent = user.nama.substring(0, 2).toUpperCase();

  // Navigation Groups & Sections
  const secHome = document.getElementById('sidebar-sec-home');
  const navGroupAdmin = document.getElementById('nav-group-admin');
  const navGroupMp = document.getElementById('nav-group-mp');
  const secPekerjaan = document.getElementById('sidebar-sec-pekerjaan');
  const secMonitoring = document.getElementById('sidebar-sec-monitoring');
  const navGroupAdminMon = document.getElementById('nav-group-admin-monitoring');
  const navGroupMpMon = document.getElementById('nav-group-mp-monitoring');
  const secLainnya = document.getElementById('sidebar-sec-lainnya');
  const navGroupAdminLain = document.getElementById('nav-group-admin-lainnya');
  const navGroupMpLain = document.getElementById('nav-group-mp-lainnya');
  const secKendala = document.getElementById('sidebar-sec-kendala');
  const secMaster = document.getElementById('sidebar-sec-master');
  const secAkun = document.getElementById('sidebar-sec-akun');

  // Specific Nav Buttons
  const btnNavLt = document.getElementById('nav-btn-lt');
  const btnNavWt = document.getElementById('nav-btn-wt');
  const btnNavInspeksi = document.getElementById('nav-btn-inspeksi');
  const btnNavJobReq = document.getElementById('nav-btn-admin-jobreq');
  const textNavJobReq = document.getElementById('nav-text-admin-jobreq');
  const btnNavOrder = document.getElementById('nav-group-order');
  const textNavOrder = document.getElementById('nav-text-order');
  const btnNavComp = document.getElementById('nav-btn-admin-completed');
  const btnNavRiwayatInspeksi = document.getElementById('nav-btn-riwayat-inspeksi');
  const btnNavAir = document.getElementById('nav-btn-admin-aircleaner');
  const btnNavWashMon = document.getElementById('nav-btn-admin-wash-checklist-monitor');
  const btnNavPicaInspeksi = document.getElementById('nav-btn-pica-inspeksi');
  const secKendalaLabel = document.getElementById('sidebar-sec-kendala-label');
  const btnNavAdminKontak = document.getElementById('nav-btn-admin-kontak');
  const btnNavAdminFlow = document.getElementById('nav-btn-admin-flowmeter');
  const btnNavAdminWashLink = document.getElementById('nav-btn-admin-wash-checklist');
  const navMpAir = document.getElementById('nav-btn-mp-aircleaner');
  const moreMpAir = document.getElementById('more-mp-aircleaner');
  const btnDashJumpJadwal = document.getElementById('btn-dash-jump-jadwal');

  // Mobile Bottom Bar Buttons
  const mobDashboard = document.getElementById('mob-nav-dashboard');
  const mobLt = document.getElementById('mob-nav-lt');
  const mobWt = document.getElementById('mob-nav-wt');
  const mobJobReq = document.getElementById('mob-nav-jobreq');
  const mobAdminMore = document.getElementById('mob-nav-admin-more');
  const mobAirCleaner = document.getElementById('mob-nav-aircleaner');
  const mobMpSched = document.getElementById('mob-nav-mp-sched');
  const mobMpUnsched = document.getElementById('mob-nav-mp-unsched');
  const mobMpComp = document.getElementById('mob-nav-mp-comp');
  const mobMpMore = document.getElementById('mob-nav-mp-more');
  const mobOrder = document.getElementById('mob-nav-order');
  const mobProfile = document.getElementById('mob-nav-profile');
  const mobInspeksi = document.getElementById('mob-nav-inspeksi');
  const mobRiwayatInspeksi = document.getElementById('mob-nav-riwayat-inspeksi');
  const mobPicaInspeksi = document.getElementById('mob-nav-pica-inspeksi');

  // Dashboard Containers & Sections
  const adminDash = document.getElementById('admin-dashboard-container');
  const mpDash = document.getElementById('mp-dashboard-container');
  const secKpiSchedulePica = document.getElementById('section-kpi-schedule-pica');

  // Search & Input Request Controls
  const ltSearchContainer = document.getElementById('lt-search-container');
  const wtSearchContainer = document.getElementById('wt-search-container');
  const btnInputLt = document.getElementById('btn-input-request-lt');
  const btnInputWt = document.getElementById('btn-input-request-wt');

  if (typeof window.syncInspeksiRoleUI === 'function') window.syncInspeksiRoleUI();

  // Kartu Penyelesaian Job di Mobile More (Khusus Admin)
  ['more-page-penyelesaian-job', 'more-modal-penyelesaian-job'].forEach(elId => {
    const el = document.getElementById(elId);
    if (!el) return;
    if (isAdminRole) {
      el.classList.remove('hidden');
      el.classList.add('flex');
    } else {
      el.classList.add('hidden');
      el.classList.remove('flex');
    }
  });

  if (user.role === 'admin' || user.role === 'planner') {
    // Mode Admin & Planner (Planner identik Admin kecuali tidak bisa membuka/mengubah Data Master)
    if (secHome) secHome.classList.remove('hidden');
    if (secPekerjaan) secPekerjaan.classList.remove('hidden');
    if (navGroupAdmin) navGroupAdmin.classList.remove('hidden');
    if (navGroupMp) navGroupMp.classList.add('hidden');
    if (btnNavLt) btnNavLt.classList.remove('hidden');
    if (btnNavWt) btnNavWt.classList.remove('hidden');
    if (btnNavInspeksi) btnNavInspeksi.classList.remove('hidden');
    if (btnNavJobReq) btnNavJobReq.classList.add('hidden'); // Job Request dihilangkan di semua akses
    if (btnNavOrder) btnNavOrder.classList.remove('hidden');
    if (textNavOrder) textNavOrder.textContent = 'Penyelesaian Job';

    if (secMonitoring) secMonitoring.classList.remove('hidden');
    if (navGroupAdminMon) navGroupAdminMon.classList.remove('hidden');
    if (navGroupMpMon) navGroupMpMon.classList.add('hidden');
    if (btnNavComp) btnNavComp.classList.remove('hidden');
    if (btnNavRiwayatInspeksi) btnNavRiwayatInspeksi.classList.remove('hidden');
    if (btnNavAir) btnNavAir.classList.remove('hidden');
    if (btnNavWashMon) btnNavWashMon.classList.remove('hidden');
    if (navMpAir) navMpAir.classList.add('hidden');

    if (secLainnya) secLainnya.classList.remove('hidden');
    if (navGroupAdminLain) navGroupAdminLain.classList.remove('hidden');
    if (navGroupMpLain) navGroupMpLain.classList.add('hidden');
    if (btnNavAdminKontak) btnNavAdminKontak.classList.remove('hidden');
    if (btnNavAdminFlow) btnNavAdminFlow.classList.remove('hidden');
    if (btnNavAdminWashLink) btnNavAdminWashLink.classList.remove('hidden');
    if (secKendala) secKendala.classList.remove('hidden');
    if (secKendalaLabel) secKendalaLabel.textContent = 'TEMUAN';
    if (btnNavPicaInspeksi) btnNavPicaInspeksi.classList.remove('hidden');
    if (secMaster) secMaster.classList.toggle('hidden', !isStrictAdmin);
    if (secAkun) secAkun.classList.remove('hidden');

    if (ltSearchContainer) ltSearchContainer.classList.remove('hidden');
    if (wtSearchContainer) wtSearchContainer.classList.remove('hidden');
    if (btnInputLt) btnInputLt.classList.add('hidden');
    if (btnInputWt) btnInputWt.classList.add('hidden');
    if (btnDashJumpJadwal) btnDashJumpJadwal.classList.remove('hidden');

    // Mobile Nav Admin/Planner: Beranda (1), Lubetruck (2), Water Truck (3), Riwayat (4), Lainnya (5)
    if (mobDashboard) mobDashboard.style.order = '1';
    if (mobLt) mobLt.style.order = '2';
    if (mobWt) mobWt.style.order = '3';
    if (mobMpComp) mobMpComp.style.order = '4';
    if (mobAdminMore) mobAdminMore.style.order = '5';
    const mobCompLblAdmin = document.getElementById('mob-nav-comp-label');
    if (mobCompLblAdmin) mobCompLblAdmin.textContent = 'Riwayat';
    [mobInspeksi, mobRiwayatInspeksi, mobPicaInspeksi, mobJobReq, mobAirCleaner, mobOrder, mobProfile, mobMpSched, mobMpUnsched, mobMpMore].forEach(el => {
      if (el) el.style.order = '';
    });
    if (mobDashboard) mobDashboard.classList.remove('hidden');
    if (mobLt) mobLt.classList.remove('hidden');
    if (mobWt) mobWt.classList.remove('hidden');
    if (mobMpComp) mobMpComp.classList.remove('hidden');
    if (mobAdminMore) mobAdminMore.classList.remove('hidden');
    [mobInspeksi, mobRiwayatInspeksi, mobPicaInspeksi, mobJobReq, mobAirCleaner, mobOrder, mobProfile, mobMpSched, mobMpUnsched, mobMpMore].forEach(el => {
      if (el) el.classList.add('hidden');
    });

    if (adminDash) adminDash.classList.remove('hidden');
    if (mpDash) mpDash.classList.add('hidden');
    if (secKpiSchedulePica) secKpiSchedulePica.classList.remove('hidden');

    // Pastikan kartu Total Job Armada tampil untuk Admin
    const colArmadaAdmin = document.getElementById('dash-col-armada-job');
    const colMonitoringAdmin = document.getElementById('dash-col-monitoring-ketercapaian');
    if (colArmadaAdmin) colArmadaAdmin.classList.remove('hidden');
    if (colMonitoringAdmin) {
      colMonitoringAdmin.classList.remove('lg:col-span-3');
      colMonitoringAdmin.classList.add('lg:col-span-2');
    }

    syncAllDateFiltersToToday();
    navigateTab('dashboard');

  } else if (user.role === 'gl') {
    // Mode GL (Group Leader):
    if (secHome) secHome.classList.remove('hidden');
    if (secPekerjaan) secPekerjaan.classList.remove('hidden');
    if (navGroupAdmin) navGroupAdmin.classList.remove('hidden');
    if (navGroupMp) navGroupMp.classList.add('hidden');
    if (btnNavLt) btnNavLt.classList.remove('hidden');
    if (btnNavWt) btnNavWt.classList.remove('hidden');
    if (btnNavInspeksi) btnNavInspeksi.classList.remove('hidden');
    if (btnNavJobReq) btnNavJobReq.classList.add('hidden');
    if (btnNavOrder) btnNavOrder.classList.add('hidden');

    if (secMonitoring) secMonitoring.classList.remove('hidden');
    if (navGroupAdminMon) navGroupAdminMon.classList.remove('hidden');
    if (navGroupMpMon) navGroupMpMon.classList.add('hidden');
    if (btnNavComp) btnNavComp.classList.remove('hidden');
    if (btnNavRiwayatInspeksi) btnNavRiwayatInspeksi.classList.remove('hidden');
    if (btnNavAir) btnNavAir.classList.remove('hidden');
    if (btnNavWashMon) btnNavWashMon.classList.add('hidden');
    if (navMpAir) navMpAir.classList.add('hidden');

    if (secKendala) secKendala.classList.remove('hidden');
    if (secKendalaLabel) secKendalaLabel.textContent = 'TEMUAN';
    if (btnNavPicaInspeksi) btnNavPicaInspeksi.classList.remove('hidden');

    if (secLainnya) secLainnya.classList.remove('hidden');
    if (navGroupAdminLain) navGroupAdminLain.classList.remove('hidden');
    if (navGroupMpLain) navGroupMpLain.classList.add('hidden');
    if (btnNavAdminKontak) btnNavAdminKontak.classList.remove('hidden');
    if (btnNavAdminFlow) btnNavAdminFlow.classList.add('hidden');
    if (btnNavAdminWashLink) btnNavAdminWashLink.classList.add('hidden');

    if (secMaster) secMaster.classList.add('hidden');
    if (secAkun) secAkun.classList.remove('hidden');

    if (ltSearchContainer) ltSearchContainer.classList.remove('hidden');
    if (wtSearchContainer) wtSearchContainer.classList.remove('hidden');
    if (btnInputLt) btnInputLt.classList.add('hidden');
    if (btnInputWt) btnInputWt.classList.add('hidden');
    if (btnDashJumpJadwal) btnDashJumpJadwal.classList.remove('hidden');

    if (adminDash) adminDash.classList.remove('hidden');
    if (mpDash) mpDash.classList.add('hidden');
    if (secKpiSchedulePica) secKpiSchedulePica.classList.remove('hidden');

    const colArmadaGl = document.getElementById('dash-col-armada-job');
    const colMonitoringGl = document.getElementById('dash-col-monitoring-ketercapaian');
    if (colArmadaGl) colArmadaGl.classList.remove('hidden');
    if (colMonitoringGl) {
      colMonitoringGl.classList.remove('lg:col-span-3');
      colMonitoringGl.classList.add('lg:col-span-2');
    }

    // Mobile Nav GL: Beranda (1), Inspeksi (2), Riwayat Insp. (3), PICA Insp. (4), Lainnya (5)
    if (mobDashboard) { mobDashboard.classList.remove('hidden'); mobDashboard.style.order = '1'; }
    if (mobInspeksi) { mobInspeksi.classList.remove('hidden'); mobInspeksi.style.order = '2'; }
    if (mobRiwayatInspeksi) { mobRiwayatInspeksi.classList.remove('hidden'); mobRiwayatInspeksi.style.order = '3'; }
    if (mobPicaInspeksi) { mobPicaInspeksi.classList.remove('hidden'); mobPicaInspeksi.style.order = '4'; }
    if (mobAdminMore) { mobAdminMore.classList.remove('hidden'); mobAdminMore.style.order = '5'; }
    [mobLt, mobWt, mobMpComp, mobJobReq, mobAirCleaner, mobOrder, mobProfile, mobMpSched, mobMpUnsched, mobMpMore].forEach(el => {
      if (el) { el.classList.add('hidden'); el.style.order = ''; }
    });

    syncAllDateFiltersToToday();
    navigateTab('dashboard');

  } else if (user.role === 'cmc') {
    // Mode CMC (View Only):
    // HANYA: Lubetruck, Water Truck, Riwayat Selesai, dan Profil Pengguna
    // Hapus: Dashboard, Job Request, Form Order, Clean Air Cleaner, dan Log PICA Kendala
    if (secHome) secHome.classList.add('hidden');
    if (secPekerjaan) secPekerjaan.classList.remove('hidden');
    if (navGroupAdmin) navGroupAdmin.classList.remove('hidden');
    if (navGroupMp) navGroupMp.classList.add('hidden');
    if (btnNavLt) btnNavLt.classList.remove('hidden');
    if (btnNavWt) btnNavWt.classList.remove('hidden');
    if (btnNavInspeksi) btnNavInspeksi.classList.add('hidden');
    if (btnNavJobReq) btnNavJobReq.classList.add('hidden');
    if (btnNavOrder) btnNavOrder.classList.add('hidden');

    if (secMonitoring) secMonitoring.classList.remove('hidden');
    if (navGroupAdminMon) navGroupAdminMon.classList.remove('hidden');
    if (navGroupMpMon) navGroupMpMon.classList.add('hidden');
    if (btnNavComp) btnNavComp.classList.remove('hidden');
    if (btnNavRiwayatInspeksi) btnNavRiwayatInspeksi.classList.add('hidden');
    if (btnNavAir) btnNavAir.classList.add('hidden');
    if (btnNavWashMon) btnNavWashMon.classList.add('hidden');
    if (navMpAir) navMpAir.classList.add('hidden');

    if (secLainnya) secLainnya.classList.add('hidden');
    if (secKendala) secKendala.classList.add('hidden');
    if (btnNavPicaInspeksi) btnNavPicaInspeksi.classList.add('hidden');
    if (secMaster) secMaster.classList.add('hidden');
    if (secAkun) secAkun.classList.remove('hidden');

    // Buka kotak filter pencarian unit di jadwal
    if (ltSearchContainer) ltSearchContainer.classList.remove('hidden');
    if (wtSearchContainer) wtSearchContainer.classList.remove('hidden');
    if (btnInputLt) btnInputLt.classList.add('hidden');
    if (btnInputWt) btnInputWt.classList.add('hidden');
    if (btnDashJumpJadwal) btnDashJumpJadwal.classList.add('hidden');

    if (adminDash) adminDash.classList.add('hidden');
    if (mpDash) mpDash.classList.add('hidden');
    if (secKpiSchedulePica) secKpiSchedulePica.classList.add('hidden');

    // Mobile Nav CMC: HANYA 4 Menu:
    // 1. Lubetruck (1)
    // 2. Water Truck (2)
    // 3. Riwayat (3)
    // 4. Profil (4)
    if (mobDashboard) mobDashboard.classList.add('hidden');
    if (mobLt) {
      mobLt.classList.remove('hidden');
      mobLt.style.order = '1';
    }
    if (mobWt) {
      mobWt.classList.remove('hidden');
      mobWt.style.order = '2';
    }
    if (mobMpComp) {
      mobMpComp.classList.remove('hidden');
      mobMpComp.style.order = '3';
    }
    if (mobProfile) {
      mobProfile.classList.remove('hidden');
      mobProfile.style.order = '4';
    }
    if (profileLogoutBtn) {
      profileLogoutBtn.classList.remove('hidden');
      profileLogoutBtn.classList.add('flex');
    }
    // Sembunyikan tombol lainnya di bottom nav
    [mobAdminMore, mobAirCleaner, mobJobReq, mobOrder, mobMpSched, mobMpUnsched, mobMpMore, mobInspeksi, mobRiwayatInspeksi, mobPicaInspeksi].forEach(el => {
      if (el) { el.classList.add('hidden'); el.style.order = ''; }
    });

    syncAllDateFiltersToToday();
    navigateTab('lt-schedule');

  } else if (user.role === 'basecontrol' || user.role === 'track') {
    // Mode Base Control & Tim Track:
    // Dashboard Pencapaian Foto 1 & 2, Lubetruck & Water Truck (View Only), Riwayat Selesai, Clean Air Cleaner, Log PICA, Profil
    // Hapus: Job Request & Form Order (sesuai instruksi pengguna)
    if (secHome) secHome.classList.remove('hidden');
    if (secPekerjaan) secPekerjaan.classList.remove('hidden');
    if (navGroupAdmin) navGroupAdmin.classList.remove('hidden');
    if (navGroupMp) navGroupMp.classList.add('hidden');
    if (btnNavLt) btnNavLt.classList.remove('hidden');
    if (btnNavWt) btnNavWt.classList.remove('hidden');
    if (btnNavInspeksi) btnNavInspeksi.classList.add('hidden');
    if (btnNavJobReq) btnNavJobReq.classList.add('hidden'); // HAPUS Job Request
    if (btnNavOrder) btnNavOrder.classList.add('hidden');   // HAPUS Form Order

    if (secMonitoring) secMonitoring.classList.remove('hidden');
    if (navGroupAdminMon) navGroupAdminMon.classList.remove('hidden');
    if (navGroupMpMon) navGroupMpMon.classList.add('hidden');
    if (btnNavComp) btnNavComp.classList.remove('hidden');
    if (btnNavRiwayatInspeksi) btnNavRiwayatInspeksi.classList.add('hidden');
    if (btnNavAir) btnNavAir.classList.remove('hidden');
    if (btnNavWashMon) btnNavWashMon.classList.remove('hidden');
    if (navMpAir) navMpAir.classList.add('hidden');

    if (secLainnya) secLainnya.classList.add('hidden');
    if (secKendala) secKendala.classList.remove('hidden');
    if (secKendalaLabel) secKendalaLabel.textContent = (user.role === 'track') ? 'TEMUAN' : 'KENDALA';
    if (btnNavPicaInspeksi) {
      if (user.role === 'track') btnNavPicaInspeksi.classList.remove('hidden');
      else btnNavPicaInspeksi.classList.add('hidden');
    }
    if (secMaster) secMaster.classList.add('hidden');
    if (secAkun) secAkun.classList.remove('hidden');

    // Buka kotak filter pencarian unit di jadwal
    if (ltSearchContainer) ltSearchContainer.classList.remove('hidden');
    if (wtSearchContainer) wtSearchContainer.classList.remove('hidden');
    if (btnInputLt) btnInputLt.classList.add('hidden');
    if (btnInputWt) btnInputWt.classList.add('hidden');
    if (btnDashJumpJadwal) btnDashJumpJadwal.classList.add('hidden');

    // Dashboard BC / Track: Hanya Foto 1 & 2, sembunyikan section detail kpi & schedule admin di bawahnya
    if (adminDash) adminDash.classList.remove('hidden');
    if (mpDash) mpDash.classList.add('hidden');
    if (secKpiSchedulePica) secKpiSchedulePica.classList.add('hidden');

    // Sembunyikan Total Job Armada untuk akses Base Control / Track
    const colArmadaBc = document.getElementById('dash-col-armada-job');
    const colMonitoringBc = document.getElementById('dash-col-monitoring-ketercapaian');
    if (colArmadaBc) colArmadaBc.classList.add('hidden');
    if (colMonitoringBc) {
      colMonitoringBc.classList.remove('lg:col-span-2');
      colMonitoringBc.classList.add('lg:col-span-3');
    }

    // Mobile Nav Track & Base Control:
    // 1. Beranda (1)
    // 2. Lubetruck (2)
    // 3. Water Truck (3)
    // 4. Riwayat (4)
    // 5. Lainnya (5) -> Clean Air Cleaner, Log PICA, Profil, Keluar
    if (mobDashboard) {
      mobDashboard.classList.remove('hidden');
      mobDashboard.style.order = '1';
    }
    if (mobLt) {
      mobLt.classList.remove('hidden');
      mobLt.style.order = '2';
    }
    if (mobWt) {
      mobWt.classList.remove('hidden');
      mobWt.style.order = '3';
    }
    if (mobMpComp) {
      mobMpComp.classList.remove('hidden');
      mobMpComp.style.order = '4';
    }
    if (mobAdminMore) {
      mobAdminMore.classList.remove('hidden');
      mobAdminMore.style.order = '5';
    }
    // Sembunyikan tombol lainnya di bottom nav utama
    [mobAirCleaner, mobJobReq, mobOrder, mobProfile, mobMpSched, mobMpUnsched, mobMpMore, mobInspeksi, mobRiwayatInspeksi, mobPicaInspeksi].forEach(el => {
      if (el) { el.classList.add('hidden'); el.style.order = ''; }
    });

    syncAllDateFiltersToToday();
    navigateTab('dashboard');

  } else if (user.role === 'user') {
    // Mode User Lapangan: Job Request & Form Order Lapangan dihilangkan -> arahkan ke Profil
    if (secHome) secHome.classList.add('hidden');
    if (secPekerjaan) secPekerjaan.classList.add('hidden');
    if (navGroupAdmin) navGroupAdmin.classList.add('hidden');
    if (navGroupMp) navGroupMp.classList.add('hidden');
    if (btnNavLt) btnNavLt.classList.add('hidden');
    if (btnNavWt) btnNavWt.classList.add('hidden');
    if (btnNavInspeksi) btnNavInspeksi.classList.add('hidden');
    if (btnNavJobReq) btnNavJobReq.classList.add('hidden');
    if (btnNavOrder) btnNavOrder.classList.add('hidden');

    if (secMonitoring) secMonitoring.classList.add('hidden');
    if (btnNavRiwayatInspeksi) btnNavRiwayatInspeksi.classList.add('hidden');
    if (secLainnya) secLainnya.classList.add('hidden');
    if (secKendala) secKendala.classList.add('hidden');
    if (btnNavPicaInspeksi) btnNavPicaInspeksi.classList.add('hidden');
    if (secMaster) secMaster.classList.add('hidden');
    if (secAkun) secAkun.classList.remove('hidden');

    if (ltSearchContainer) ltSearchContainer.classList.add('hidden');
    if (wtSearchContainer) wtSearchContainer.classList.add('hidden');
    if (btnInputLt) btnInputLt.classList.add('hidden');
    if (btnInputWt) btnInputWt.classList.add('hidden');
    if (btnDashJumpJadwal) btnDashJumpJadwal.classList.add('hidden');

    if (adminDash) adminDash.classList.add('hidden');
    if (mpDash) mpDash.classList.add('hidden');

    // Mobile Nav User: Profil
    if (mobDashboard) mobDashboard.classList.add('hidden');
    if (mobLt) mobLt.classList.add('hidden');
    if (mobWt) mobWt.classList.add('hidden');
    if (mobAdminMore) mobAdminMore.classList.add('hidden');
    if (mobMpSched) mobMpSched.classList.add('hidden');
    if (mobMpUnsched) mobMpUnsched.classList.add('hidden');
    if (mobMpComp) mobMpComp.classList.add('hidden');
    if (mobMpMore) mobMpMore.classList.add('hidden');
    if (mobOrder) mobOrder.classList.add('hidden');
    if (mobJobReq) mobJobReq.classList.add('hidden');
    if (mobProfile) mobProfile.classList.remove('hidden');
    [mobInspeksi, mobRiwayatInspeksi, mobPicaInspeksi].forEach(el => {
      if (el) { el.classList.add('hidden'); el.style.order = ''; }
    });

    syncAllDateFiltersToToday();
    navigateTab('profile');

  } else {
    // Mode Manpower (Oilman & Washingman): Job Request & Form Order dihilangkan
    if (secHome) secHome.classList.remove('hidden');
    if (secPekerjaan) secPekerjaan.classList.remove('hidden');
    if (navGroupAdmin) navGroupAdmin.classList.add('hidden');
    if (navGroupMp) navGroupMp.classList.remove('hidden');
    const btnNavMpOrder = document.getElementById('nav-btn-mp-order');
    if (btnNavMpOrder) btnNavMpOrder.classList.add('hidden');
    if (secMonitoring) secMonitoring.classList.remove('hidden');
    if (navGroupAdminMon) navGroupAdminMon.classList.add('hidden');
    if (navGroupMpMon) navGroupMpMon.classList.remove('hidden');
    if (secLainnya) secLainnya.classList.remove('hidden');
    if (navGroupAdminLain) navGroupAdminLain.classList.add('hidden');
    if (navGroupMpLain) navGroupMpLain.classList.remove('hidden');
    if (secKendala) secKendala.classList.add('hidden');
    if (btnNavInspeksi) btnNavInspeksi.classList.add('hidden');
    if (btnNavRiwayatInspeksi) btnNavRiwayatInspeksi.classList.add('hidden');
    if (btnNavPicaInspeksi) btnNavPicaInspeksi.classList.add('hidden');
    if (secMaster) secMaster.classList.add('hidden');
    if (secAkun) secAkun.classList.remove('hidden');

    if (ltSearchContainer) ltSearchContainer.classList.add('hidden');
    if (wtSearchContainer) wtSearchContainer.classList.add('hidden');
    if (btnInputLt) btnInputLt.classList.add('hidden');
    if (btnInputWt) btnInputWt.classList.add('hidden');
    if (btnDashJumpJadwal) btnDashJumpJadwal.classList.add('hidden');

    const mpFlowMeterSidebar = document.getElementById('nav-btn-mp-flowmeter');
    const mpWashChecklistSidebar = document.getElementById('nav-btn-mp-wash-checklist');
    const mpWashChecklistMonitorSidebar = document.getElementById('nav-btn-mp-wash-checklist-monitor');
    const moreMpFullWashChecklistMonitor = document.getElementById('more-mp-full-wash-checklist-monitor');
    const moreMpModalWashChecklistMonitor = document.getElementById('more-mp-modal-wash-checklist-monitor');
    if (user.role === 'mp_lt' || user.role === 'oilman') {
      if (mpFlowMeterSidebar) mpFlowMeterSidebar.classList.remove('hidden');
      if (mpWashChecklistSidebar) mpWashChecklistSidebar.classList.add('hidden');
      if (mpWashChecklistMonitorSidebar) mpWashChecklistMonitorSidebar.classList.add('hidden');
      if (moreMpFullWashChecklistMonitor) moreMpFullWashChecklistMonitor.classList.add('hidden');
      if (moreMpModalWashChecklistMonitor) moreMpModalWashChecklistMonitor.classList.add('hidden');
      if (navMpAir) navMpAir.classList.remove('hidden');
      if (moreMpAir) moreMpAir.classList.remove('hidden');
    } else {
      // Akses Washingman (mp_wt): tampilkan menu Input Ceklist Washing & Monitoring Ceklist Washing
      if (mpFlowMeterSidebar) mpFlowMeterSidebar.classList.add('hidden');
      if (mpWashChecklistSidebar) mpWashChecklistSidebar.classList.remove('hidden');
      if (mpWashChecklistMonitorSidebar) mpWashChecklistMonitorSidebar.classList.remove('hidden');
      if (moreMpFullWashChecklistMonitor) moreMpFullWashChecklistMonitor.classList.remove('hidden');
      if (moreMpModalWashChecklistMonitor) moreMpModalWashChecklistMonitor.classList.remove('hidden');
      if (navMpAir) navMpAir.classList.add('hidden');
      if (moreMpAir) moreMpAir.classList.add('hidden');
    }

    [mobDashboard, mobLt, mobWt, mobJobReq, mobAdminMore, mobAirCleaner, mobOrder, mobProfile, mobMpSched, mobMpUnsched, mobMpComp, mobMpMore, mobInspeksi, mobRiwayatInspeksi, mobPicaInspeksi].forEach(el => { if (el) el.style.order = ''; });
    [mobInspeksi, mobRiwayatInspeksi, mobPicaInspeksi].forEach(el => { if (el) el.classList.add('hidden'); });
    const mobCompLblMp = document.getElementById('mob-nav-comp-label');
    if (mobCompLblMp) mobCompLblMp.textContent = 'Riwayat';
    // Mobile Nav Manpower:
    // 1. Beranda (1), 2. Schedule (2), 3. Riwayat (3), 4. Lainnya (4) (Job Request & Form Order dihilangkan)
    if (mobDashboard) {
      mobDashboard.classList.remove('hidden');
      mobDashboard.style.order = '1';
    }
    if (mobMpSched) {
      mobMpSched.classList.remove('hidden');
      mobMpSched.style.order = '2';
    }
    if (mobOrder) {
      mobOrder.classList.add('hidden');
      mobOrder.style.order = '';
    }
    if (mobMpComp) {
      mobMpComp.classList.remove('hidden');
      mobMpComp.style.order = '3';
    }
    if (mobMpMore) {
      mobMpMore.classList.remove('hidden');
      mobMpMore.style.order = '4';
    }
    if (mobLt) mobLt.classList.add('hidden');
    if (mobWt) mobWt.classList.add('hidden');
    if (mobJobReq) mobJobReq.classList.add('hidden');
    if (mobAdminMore) mobAdminMore.classList.add('hidden');
    if (mobAirCleaner) mobAirCleaner.classList.add('hidden');
    if (mobProfile) mobProfile.classList.add('hidden');
    if (mobMpUnsched) mobMpUnsched.classList.add('hidden');

    if (adminDash) adminDash.classList.add('hidden');
    if (mpDash) mpDash.classList.remove('hidden');

    if (state.lubetruckState) {
      state.lubetruckState.hasManualClusterFilter = false;
      state.lubetruckState.hasManualShiftFilter = false;
    }
    if (state.watertruckState) {
      state.watertruckState.hasManualClusterFilter = false;
      state.watertruckState.hasManualShiftFilter = false;
    }
    renderManpowerDashboard();
    syncAllDateFiltersToToday();
    navigateTab('dashboard');

    // Tampilkan pop-up Informasi Jadwal Schedule otomatis untuk Oilman & Washingman saat membuka aplikasi
    if (typeof maybeAutoShowMpScheduleInfoModal === 'function') {
      maybeAutoShowMpScheduleInfoModal(user);
    }
  }

  if (typeof initOrderSubtabView === 'function') {
    initOrderSubtabView();
  }
}

let _masterUnitTypeIdxCache = null;
function getMasterUnitTypeIndex(units) {
  const len = units.length;
  const firstU = len > 0 && units[0] ? `${units[0].lambung || units[0].no_lambung || ''}|${units[0].type || units[0].type_model || ''}` : '';
  const lastU = len > 0 && units[len - 1] ? `${units[len - 1].lambung || units[len - 1].no_lambung || ''}|${units[len - 1].type || units[len - 1].type_model || ''}` : '';
  if (_masterUnitTypeIdxCache && _masterUnitTypeIdxCache.ref === units && _masterUnitTypeIdxCache.len === len && _masterUnitTypeIdxCache.firstU === firstU && _masterUnitTypeIdxCache.lastU === lastU) {
    return _masterUnitTypeIdxCache.map;
  }
  const map = new Map();
  for (let i = 0; i < len; i++) {
    const item = units[i];
    if (!item) continue;
    const l = (item.lambung || item.no_lambung || '').trim().toUpperCase();
    if (!l || map.has(l)) continue;
    const mType = (item.type || item.type_model || '').trim();
    const resolved = (mType && !['EXCAVATOR', 'BULLDOZER', 'UNIT'].includes(mType.toUpperCase())) ? mType : null;
    map.set(l, resolved);
  }
  _masterUnitTypeIdxCache = { ref: units, len, firstU, lastU, map };
  return map;
}

function getUnitTypeFromMaster(lambung, defaultType = 'Unit') {
  const cleanDefault = (defaultType && typeof defaultType === 'string') ? defaultType.trim() : '';
  const isGenericDefault = !cleanDefault || ['UNIT', 'EXCAVATOR', 'BULLDOZER', '-', 'UNDEFINED', 'NULL'].includes(cleanDefault.toUpperCase());

  if (!lambung) {
    return !isGenericDefault ? cleanDefault : 'Unit';
  }

  const clean = lambung.trim().toUpperCase();

  // 1. Prioritas Utama: Ambil langsung dari Data Master (state.masterUnits) via indeks O(1)
  if (Array.isArray(state.masterUnits) && state.masterUnits.length > 0) {
    const typeMap = getMasterUnitTypeIndex(state.masterUnits);
    const mType = typeMap.get(clean);
    if (mType) return mType;
  }

  // 2. Prioritas Kedua: Gunakan defaultType jika defaultType sudah merupakan tipe model spesifik
  if (!isGenericDefault) {
    return cleanDefault;
  }

  // 3. Prioritas Ketiga: Pemetaan cerdas prefix nomor lambung ke tipe model spesifik dari Data Master
  // (JANGAN PERNAH mengembalikan generic "Excavator" atau "Bulldozer"!)
  if (clean.startsWith('E20')) return 'PPA_PC 2000-8';
  if (clean.startsWith('E21') || clean.startsWith('E25') || clean.startsWith('E28')) return 'PPA_PC210-10M0';
  if (clean.startsWith('E2')) return 'PPA_PC 2000-8';
  if (clean.startsWith('E3')) return 'PPA_PC300SE-8M0';
  if (clean.startsWith('E512') || clean.startsWith('E12')) return 'PPA_PC 1250-8R';
  if (clean.startsWith('E531')) return 'PPA_PC300SE-8M0';
  if (clean.startsWith('E5')) return 'PPA_PC500LC-10R';
  if (clean.startsWith('E85')) return 'PPA_PC850-8R1';
  if (clean.startsWith('EX21')) return 'PPA_PC210-10M0';
  if (clean.startsWith('EX85')) return 'PPA_PC850-8R1';
  if (clean.startsWith('EX001')) return 'PPA_PC200-8M0';
  if (clean.startsWith('EX002') || clean.startsWith('EX3')) return 'PPA_PC300SE-8M0';
  if (clean.startsWith('EX')) return 'PPA_PC300SE-8M0';

  if (clean.startsWith('D85') || clean.startsWith('DZ85') || clean.startsWith('D8')) return 'PPA_D85ESS-2';
  if (clean.startsWith('D15') || clean.startsWith('DZ15') || clean.startsWith('D1')) return 'PPA_D155A-6';
  if (clean.startsWith('D245X')) return 'PPA_D245X';
  if (clean.startsWith('D24') || clean.startsWith('DM') || clean.startsWith('D5')) return 'PPA_D245S';
  if (clean.startsWith('DZ')) return 'PPA_D85ESS-2';

  if (clean.startsWith('GD75')) return 'PPA_GD755-5R';
  if (clean.startsWith('GD82') || clean.startsWith('GD8')) return 'PPA_GD825A-2';
  if (clean.startsWith('GD70') || clean.startsWith('GD7') || clean.startsWith('GD')) return 'PPA_GD 705A-5';

  if (clean.startsWith('SRT')) return 'PPA_SRT100S';
  if (clean.startsWith('HD78')) return 'PPA_HD785-7';
  if (clean.startsWith('H54') || clean.startsWith('HD46')) return 'PPA_HD465-7R';
  if (clean.startsWith('DT') || clean.startsWith('F54') || clean.startsWith('DA54')) return 'PPA_FMX400';
  if (clean.startsWith('WT')) return 'PPA_FM260JD';
  if (clean.startsWith('LT')) return 'PPA_AXOR 2528 CH';
  if (clean.startsWith('SV') || clean.startsWith('VS')) return 'PPA_SV526D';

  return !isGenericDefault ? cleanDefault : 'PPA_PC 2000-8';
}

function toggleSubmenu(id) {
  const el = document.getElementById(id);
  if (el) el.classList.toggle('hidden');
}

function syncAllDateFiltersToToday() {
  const today = getEffectiveTodayString();
  const defWeekRange = (typeof getMiningWeekRange === 'function')
    ? getMiningWeekRange(new Date())
    : { startDate: '2026-10-11', endDate: '2026-10-17' };

  const ltDate = document.getElementById('lt-filter-date');
  const wtDate = document.getElementById('wt-filter-date');
  const compStartDate = document.getElementById('comp-filter-start-date');
  const compEndDate = document.getElementById('comp-filter-end-date');
  const picaStartDate = document.getElementById('pica-filter-start-date');
  const picaEndDate = document.getElementById('pica-filter-end-date');
  if (picaStartDate) picaStartDate.value = defWeekRange.startDate;
  if (picaEndDate) picaEndDate.value = defWeekRange.endDate;
  state.picaFilterStartDate = defWeekRange.startDate;
  state.picaFilterEndDate = defWeekRange.endDate;
  const orderDate = document.getElementById('order-tanggal');

  if (ltDate) ltDate.value = today;
  if (wtDate) wtDate.value = today;
  if (compStartDate) compStartDate.value = today;
  if (compEndDate) compEndDate.value = today;
  state.completedFilterStartDate = today;
  state.completedFilterEndDate = today;
  if (orderDate) orderDate.value = today;

  const ltClusterEl = document.getElementById('lt-filter-cluster');
  if (ltClusterEl && (!state.lubetruckState?.hasManualClusterFilter || !ltClusterEl.value)) {
    ltClusterEl.value = 'ALL';
  }
  const wtClusterEl = document.getElementById('wt-filter-cluster');
  if (wtClusterEl && (!state.watertruckState?.hasManualClusterFilter || !wtClusterEl.value)) {
    wtClusterEl.value = 'ALL';
  }

  if (state.lubetruckState) {
    state.lubetruckState.filterDate = today;
    if (!state.lubetruckState.hasManualClusterFilter) state.lubetruckState.filterCluster = 'ALL';
  }
  if (state.watertruckState) {
    state.watertruckState.filterDate = today;
    if (!state.watertruckState.hasManualClusterFilter) state.watertruckState.filterCluster = 'ALL';
  }

  const dObj = new Date();
  const weekRange = getMiningWeekRange(dObj);
  const startEl = document.getElementById('dash-filter-start');
  const endEl = document.getElementById('dash-filter-end');
  if (startEl) startEl.value = weekRange.startDate;
  if (endEl) endEl.value = weekRange.endDate;

  ensureJobsForDate(today);
}

async function fetchAllPagedSupabaseRows(tableName, selectCols, applyFilterFn, options = {}) {
  if (!state.supabaseClient) return { data: [], error: new Error('No Supabase client') };
  const CHUNK = options.chunkSize || 1000;
  const maxRows = options.maxRows || 20000;
  const orderCol = options.orderCol !== undefined ? options.orderCol : 'tanggal';
  const ascending = options.ascending !== false;
  let offset = 0;
  let allRows = [];
  let lastError = null;
  while (offset < maxRows) {
    let q = state.supabaseClient.from(tableName).select(selectCols);
    if (typeof applyFilterFn === 'function') q = applyFilterFn(q);
    if (orderCol) {
      q = q.order(orderCol, { ascending }).order('id', { ascending: true });
    } else {
      q = q.order('id', { ascending: true });
    }
    const res = await q.range(offset, offset + CHUNK - 1);
    if (res?.error) {
      lastError = res.error;
      break;
    }
    const batch = Array.isArray(res?.data) ? res.data : [];
    if (batch.length > 0) allRows = allRows.concat(batch);
    if (batch.length < CHUNK) break;
    offset += CHUNK;
  }
  return { data: allRows, error: lastError };
}
window.fetchAllPagedSupabaseRows = fetchAllPagedSupabaseRows;

async function ensureJobsForDate(dateStr, force = false) {
  if (!dateStr || !state.supabaseClient || !state.currentUser) return;
  if (!force) {
    if (window.globalDataCache?.isFetchingActiveJobs || window._initialBootJobsPending) return;
    const isDateLoaded = Boolean(window.globalDataCache?.loadedDates?.has(dateStr));
    const isWsHealthy = (typeof window.isSupabaseRealtimeHealthy === 'function')
      ? window.isSupabaseRealtimeHealthy()
      : Boolean(window._supaRealtimeHealthy);
    const msSinceGlobalSync = Date.now() - (window.globalDataCache?.lastFetchTime || 0);
    // Hemat Egress: jika tanggal sudah dimuat & WebSocket sehat (atau Hot-Window baru sync < 30 dtk), lewati GET ulang
    if (isDateLoaded && (isWsHealthy || (window.globalDataCache?.lastFetchTime > 0 && msSinceGlobalSync < 30000))) {
      return;
    }
    window._dateLastFetched = window._dateLastFetched || {};
    const lastFetchTime = window._dateLastFetched[dateStr] || 0;
    const cooldownMs = isDateLoaded ? 30000 : 8000;
    if (Date.now() - lastFetchTime < cooldownMs) return;
  }
  window._dateLastFetched = window._dateLastFetched || {};
  window._dateLastFetched[dateStr] = Date.now();

  try {
    console.log(`[Supabase On-Demand] Memuat jadwal untuk tanggal ${dateStr} (force: ${force})...`);
    const [resLt, resWt] = await Promise.allSettled([
      fetchAllPagedSupabaseRows('jobs_lt', SUPABASE_JOB_LIST_COLS, q => q.eq('tanggal', dateStr), { orderCol: 'id' }),
      fetchAllPagedSupabaseRows('jobs_wt', SUPABASE_JOB_LIST_COLS, q => q.eq('tanggal', dateStr), { orderCol: 'id' })
    ]);

    let cloudLtJobs = [];
    let cloudWtJobs = [];
    let fetchedLt = false;
    let fetchedWt = false;

    if (resLt.status === 'fulfilled' && !resLt.value.error && Array.isArray(resLt.value.data)) {
      cloudLtJobs = resLt.value.data;
      fetchedLt = true;
    }
    if (resWt.status === 'fulfilled' && !resWt.value.error && Array.isArray(resWt.value.data)) {
      cloudWtJobs = resWt.value.data;
      fetchedWt = true;
    }

    // Fallback ke view jobs jika keduanya gagal
    if (!fetchedLt && !fetchedWt) {
      const { data, error } = await fetchAllPagedSupabaseRows('jobs', SUPABASE_JOB_LIST_COLS, q => q.eq('tanggal', dateStr), { orderCol: 'id' });
      if (!error && Array.isArray(data)) {
        fetchedLt = true;
        fetchedWt = true;
        data.forEach(j => {
          const uid = String(j.id || '').toUpperCase();
          const isLtPfx = /^(LT-|PLT-|UNS-LT|LTJ)/i.test(uid);
          const isWtPfx = /^(WT-|PWT-|UNS-WT|WTJ)/i.test(uid);
          const isWtRow = isLtPfx ? false : (isWtPfx || j.targetType === 'WT' || ['coal', 'rom', 'non_coal', 'noncoal'].includes(String(j.cat || '').toLowerCase().trim()));
          if (isWtRow) cloudWtJobs.push(j);
          else cloudLtJobs.push(j);
        });
      }
    }

    const reconcileSideForDate = (isWtSide, cloudRows) => {
      if (!window.globalDataCache || !window.globalDataCache.jobs) return;
      const cloudIds = new Set(cloudRows.map(j => String(j.id)));
      for (const [jId, jObj] of Array.from(window.globalDataCache.jobs.entries())) {
        if (String(jId).startsWith('UNS-') || window.globalDataCache.orderRequests?.has(jId)) continue;
        if (window._bgJobQueue && window._bgJobQueue[jId]) continue; // Jangan hapus jika sedang upload background
        if (typeof _jobSyncQueue !== 'undefined' && _jobSyncQueue.has(jId)) continue; // Jangan hapus jika ada di sync queue
        if (jObj?.actionTimestamp && (Date.now() - jObj.actionTimestamp < 60000)) continue; // Proteksi 60 detik untuk job lokal baru
        if (jObj?.tanggal !== dateStr) continue;
        const uid = String(jId).toUpperCase();
        const isLtPfx = /^(LT-|PLT-|UNS-LT|LTJ)/i.test(uid);
        const isWtPfx = /^(WT-|PWT-|UNS-WT|WTJ)/i.test(uid);
        const cLow = String(jObj?.cat || '').toLowerCase().trim();
        const jIsWt = isLtPfx ? false : (isWtPfx || ['coal', 'rom', 'non_coal', 'noncoal'].includes(cLow) || jObj?.targetType === 'WT' || jObj?.job_type === 'sch_wt');
        if (jIsWt === isWtSide && !cloudIds.has(jId)) {
          window.globalDataCache.jobs.delete(jId);
        }
      }
      cloudRows.forEach(row => {
        const jobObj = mapSupabaseJobRowToModel(row);
        if (jobObj && jobObj.id) {
          const jId = String(jobObj.id);
          const existing = window.globalDataCache?.jobs?.get(jId);
          if (existing) {
            const isLockedOrBg = existing.isLocked ||
              Boolean(window._bgJobQueue && window._bgJobQueue[jId]) ||
              ['ach', 'achieved', 'done', 'service', 'bd', 'parkir'].includes(String(existing.status || '').toLowerCase());
            if (isLockedOrBg) return;
          }
          window.globalDataCache.jobs.set(jId, jobObj);
        }
      });
    };

    // Rekonsiliasi LT & WT secara independen agar gagalnya 1 tabel tidak pernah menghapus tabel satunya!
    if (fetchedLt) reconcileSideForDate(false, cloudLtJobs);
    if (fetchedWt) reconcileSideForDate(true, cloudWtJobs);

    if (fetchedLt && fetchedWt) {
      window.globalDataCache?.loadedDates?.add(dateStr);
    }
    if (typeof alignJobsWithMasterUnits === 'function') alignJobsWithMasterUnits();
    syncGlobalCacheToState();
    if (typeof alignJobsWithMasterUnits === 'function') alignJobsWithMasterUnits();
    if (typeof healCrossCategoryScheduleCollisions === 'function') healCrossCategoryScheduleCollisions();
    if (state.activeTab === 'lt-schedule') renderLtScheduleTable();
    else if (state.activeTab === 'wt-schedule') renderWtScheduleTable();

    // Pastikan Master Roster untuk tanggal aktif ini juga tersedia di memori HP
    if (typeof ensureRosterForDate === 'function') {
      ensureRosterForDate(dateStr).then(hasNewRoster => {
        if (hasNewRoster) {
          if (typeof refreshActiveTable === 'function') refreshActiveTable();
        }
      });
    }
  } catch (e) {
    console.warn('[Supabase On-Demand Error]', e);
  }
}
window.ensureJobsForDate = ensureJobsForDate;

function switchAdminJobReqSubtab(type) {
  state.adminJobReqFilterType = type || 'ALL';
  const select = document.getElementById('admin-jobreq-filter-type');
  if (select && select.value !== state.adminJobReqFilterType) {
    select.value = state.adminJobReqFilterType;
  }
  renderAdminJobRequests();
}

function renderAdminJobRequests() {
  const container = document.getElementById('admin-jobreq-table-container');
  if (!container) return;

  const isAdmin = (typeof isAdminOrPlanner === 'function') ? isAdminOrPlanner(state.currentUser?.role) : (state.currentUser?.role === 'admin' || state.currentUser?.role === 'planner');
  const userRole = state.currentUser?.role;
  const isBc = (userRole === 'basecontrol');
  const isUser = (userRole === 'user');

  const filterType = (typeof getEffectiveFilterValue === 'function')
    ? getEffectiveFilterValue('job-requests', 'admin-jobreq-filter-type', state.adminJobReqFilterType || 'ALL')
    : (document.getElementById('admin-jobreq-filter-type')?.value || state.adminJobReqFilterType || 'ALL');
  state.adminJobReqFilterType = filterType;

  const searchVal = (document.getElementById('admin-jobreq-search-input')?.value || '').toLowerCase().trim();

  // Kumpulkan pool pekerjaan sesuai pilihan filter (ALL, LT, atau WT)
  const ltJobs = (state.unscheduledLtJobs || []).map(j => ({ ...j, serviceType: j.serviceType || 'lubetruck' }));
  const wtJobs = (state.unscheduledWtJobs || []).map(j => ({ ...j, serviceType: j.serviceType || 'watertruck' }));

  let pool = [];
  if (filterType === 'LT') {
    pool = ltJobs;
  } else if (filterType === 'WT') {
    pool = wtJobs;
  } else {
    // 'ALL' -> Tampilkan SEMUA job request pending (LT & WT)
    pool = [...ltJobs, ...wtJobs];
  }

  // Saring pekerjaan sesuai role
  let jobs = pool.filter(j => {
    // Pengaman: Jangan pernah tampilkan job scheduled (LT-SCH / WT-SCH) di tabel Job Request
    if ((String(j.id || '').startsWith('LT-') || String(j.id || '').startsWith('WT-')) && !String(j.id || '').startsWith('LT-REQ') && !String(j.id || '').startsWith('WT-REQ') && j.cat !== 'unscheduled') {
      return false;
    }
    // Aturan Pengguna: Jika di-action, job akan masuk ke riwayat (selesai), keluar dari antrean Job Request pending
    const isDone = (j.status === 'done' || j.status === 'ach' || j.status === 'cancel' || (j.isLocked && j.status !== 'pending'));
    if (isDone) return false;

    if (isAdmin) {
      return true;
    } else if (isBc) {
      return (j.createdBy === 'basecontrol') ||
        (j.createdByRole === 'basecontrol') ||
        (j.namaPemesan && j.namaPemesan.toUpperCase().includes('BC')) ||
        (j.namaPemesan && j.namaPemesan.toLowerCase().includes('base control'));
    } else if (isUser) {
      return (j.createdBy === 'user') ||
        (j.createdByRole === 'user') ||
        (j.createdByNrp && j.createdByNrp === state.currentUser?.nrp) ||
        (j.namaPemesan && state.currentUser?.nama && j.namaPemesan.toLowerCase().includes(state.currentUser.nama.toLowerCase()));
    } else {
      return (j.status === 'scheduled') || (j.status === 'pending') || j.isPending || !j.status || j.status === '-';
    }
  });

  // Saring berdasarkan kata kunci pencarian
  if (searchVal) {
    jobs = jobs.filter(j =>
      (typeof matchesJobNoIdSearch === 'function' && matchesJobNoIdSearch(j, searchVal)) ||
      (j.noLambung && j.noLambung.toLowerCase().includes(searchVal)) ||
      (j.lokasi && j.lokasi.toLowerCase().includes(searchVal)) ||
      (j.deskripsi && j.deskripsi.toLowerCase().includes(searchVal)) ||
      (j.namaPemesan && j.namaPemesan.toLowerCase().includes(searchVal)) ||
      (j.ltUnit && j.ltUnit.toLowerCase().includes(searchVal)) ||
      (j.wtUnit && j.wtUnit.toLowerCase().includes(searchVal)) ||
      (j.armada && j.armada.toLowerCase().includes(searchVal)) ||
      (j.opt && j.opt.toLowerCase().includes(searchVal)) ||
      (j.kondisi && j.kondisi.toLowerCase().includes(searchVal)) ||
      (j.keterangan && j.keterangan.toLowerCase().includes(searchVal))
    );
  }

  container.innerHTML = `
    <div class="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
      <table class="w-full table-fixed text-left text-xs">
        <thead class="bg-slate-50/90 text-slate-500 uppercase text-[9.5px] tracking-wider border-b border-slate-200 font-extrabold select-none">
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
    let emptyText = 'Tidak ada job request pending';
    if (filterType === 'LT') emptyText = 'Tidak ada request Lubetruck pending';
    else if (filterType === 'WT') emptyText = 'Tidak ada request Water Truck pending';
    tbody.innerHTML = `<tr><td colspan="8" class="py-8 text-center text-slate-400 italic font-semibold text-xs">${searchVal ? `Tidak ada job request yang cocok dengan "${searchVal}"` : emptyText}</td></tr>`;
    return;
  }

  jobs.forEach(job => {
    const isWt = (job.serviceType === 'watertruck' || Boolean(job.wtUnit) || String(job.id || '').toUpperCase().startsWith('WT'));
    const unitType = getUnitTypeFromMaster(job.noLambung, job.typeUnit || 'Unit');
    const jobNoId = (typeof getJobNoId === 'function') ? getJobNoId(job) : (job.noId || job.job_id || job.id || '-');

    const isActioned = (job.status === 'done' || job.status === 'ach' || job.status === 'cancel');
    const badgeKondisiClass = job.kondisi === 'BREAKDOWN' ? 'bg-rose-100 text-rose-800' : 'bg-amber-100 text-amber-900';

    const tr = document.createElement('tr');
    tr.className = `hover:bg-slate-50/80 transition align-top ${job.status === 'done' || job.status === 'ach' ? (isWt ? 'bg-cyan-50/20' : 'bg-emerald-50/20') : (job.status === 'cancel' ? 'bg-rose-50/20' : '')}`;
    tr.innerHTML = `
      <td class="py-1 px-1.5 md:py-1.5 md:px-2 font-mono text-[10px] md:text-[10.5px] font-extrabold text-slate-800 select-all leading-tight">
        <button type="button" onclick="openJobDetailModal('${job.id}')" class="text-left font-mono font-extrabold text-slate-900 ${isWt ? 'hover:text-cyan-700' : 'hover:text-emerald-700'} cursor-pointer" title="Klik untuk lihat detail ${jobNoId}">
          ${formatJobNoIdDesktopHtml(jobNoId)}
        </button>
      </td>
      <td class="py-1 px-1.5 md:py-1.5 md:px-2 font-mono text-[10px] text-slate-700 break-words">
        <div class="font-bold text-slate-800">${job.tanggal || getEffectiveTodayString()}</div>
        <div class="text-slate-500 text-[9.5px]">${job.waktu || '-'}</div>
      </td>
      <td class="py-1 px-1.5 md:py-1.5 md:px-2 break-words">
        <button type="button" onclick="openJobDetailModal('${job.id}')" class="font-black text-slate-900 font-mono ${isWt ? 'hover:text-cyan-700' : 'hover:text-emerald-700'} text-left cursor-pointer text-[14.5px] leading-snug">
          ${job.noLambung}
        </button>
        <span class="inline-block px-1.5 py-0.2 rounded text-[8px] font-bold ${badgeKondisiClass} ml-1">
          ${job.kondisi}
        </span>
        ${isAdmin ? `<span class="text-[8px] font-bold text-slate-400 block uppercase tracking-tight leading-tight mt-0.5">${unitType}</span>` : ''}
      </td>
      <td class="py-1 px-1.5 md:py-1.5 md:px-2 break-words">
        <span class="font-bold text-slate-800 text-[10px] block">${formatClusterLabel(job.cluster)}</span>
        <span class="text-[9.5px] text-slate-500 font-semibold uppercase">${job.lokasi}</span>
      </td>
      <td class="hidden md:table-cell py-1.5 px-2 text-[10px] text-slate-600 break-words">
        <div class="line-clamp-2">${job.deskripsi || '-'}</div>
        ${job.namaPemesan ? `<div class="text-[8.5px] text-slate-400 font-semibold mt-0.5">Pemesan: ${job.namaPemesan}</div>` : ''}
      </td>
      <td class="hidden md:table-cell py-1.5 px-2 text-center">
        ${renderArmadaCell(job, isWt)}
      </td>
      <td class="hidden md:table-cell py-1.5 px-2 break-words text-[10.5px]">
        ${renderPersonnelCell(job)}
      </td>
      <td class="py-1.5 px-2 md:py-2 md:px-2 text-center">
        ${(isBc || isUser) && !isAdmin ? `
          <div class="flex items-center justify-center">
            ${getJobRequestStatusBadge(job)}
          </div>
        ` : (isActioned ? `
          <div class="flex items-center justify-center space-x-1.5">
            ${getJobRequestStatusBadge(job)}
            ${isAdmin ? `
              <button type="button" onclick="event.stopPropagation(); promptDeleteJob('${job.id}')" 
                title="Hapus Job Request Ini (Khusus Admin)" 
                class="p-1 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer">
                <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path>
                </svg>
              </button>
            ` : ''}
          </div>
        ` : `
          <div class="flex items-center justify-center space-x-1.5">
            <button type="button" onclick="openActionDecision('${job.id}')" class="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-extrabold tracking-wider uppercase transition shadow-2xs cursor-pointer active:scale-95" title="Kerjakan / Action Job Request">
              ACTION
            </button>
            ${isAdmin ? `
              <button type="button" onclick="event.stopPropagation(); promptDeleteJob('${job.id}')" 
                title="Hapus Job Request Ini (Khusus Admin)" 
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

function handleMpScheduleClick() {
  const user = state.currentUser;
  const isWt = (user?.role === 'mp_wt' || user?.role === 'washingman' || String(user?.jabatan || '').toLowerCase().includes('wash') || String(user?.jabatan || '').toLowerCase().includes('cuci'));
  if (isWt) {
    navigateTab('wt-schedule');
  } else {
    navigateTab('lt-schedule');
  }
}

function handleMpUnscheduleClick() {
  navigateTab('orders');
}

function openProfileLogoutModal() {
  toggleModal('modal-profile-logout', true);
}

function confirmProfileLogout() {
  toggleModal('modal-profile-logout', false);
  handleLogout();
}

function switchMasterSection(sectionKey) {
  state.masterActiveSection = sectionKey;
  ['roster', 'units', 'armada', 'operators', 'accounts', 'schedule-info'].forEach(sec => {
    const secEl = document.getElementById(`master-section-${sec}`);
    const btnEl = document.getElementById(`btn-master-sec-${sec}`);
    if (secEl) {
      if (sec === sectionKey) secEl.classList.remove('hidden');
      else secEl.classList.add('hidden');
    }
    if (btnEl) {
      if (sec === sectionKey) {
        btnEl.className = 'px-3.5 py-2 rounded-xl text-xs font-bold transition bg-brand-200 text-brand-800 shadow-2xs flex items-center space-x-1.5 cursor-pointer';
      } else {
        btnEl.className = 'px-3.5 py-2 rounded-xl text-xs font-bold transition bg-slate-100 text-slate-600 hover:bg-slate-200 flex items-center space-x-1.5 cursor-pointer';
      }
    }
  });
  if (sectionKey === 'units') {
    renderMasterUnitsTable();
    if (!state._unitsLoadedFromSupabase && state.supabaseClient) {
      loadUnitsFromSupabase(false, false);
    }
  }
  else if (sectionKey === 'armada') renderMasterArmadaTable();
  else if (sectionKey === 'operators') renderMasterOperatorsTable();
  else if (sectionKey === 'accounts') {
    renderMasterAccountsTable();
    // [Audit] Tarik akun terbaru dari Supabase (cooldown 2 menit agar hemat egress)
    if (state.supabaseClient && typeof refreshMasterUsersFromSupabase === 'function') {
      refreshMasterUsersFromSupabase(false, 2 * 60 * 1000);
    }
  }
  else if (sectionKey === 'schedule-info') {
    if (typeof renderMasterScheduleInfoEditor === 'function') {
      renderMasterScheduleInfoEditor();
    }
    if (state.supabaseClient && typeof loadScheduleInfoFromSupabase === 'function') {
      loadScheduleInfoFromSupabase(false);
    }
  }
  else if (sectionKey === 'roster' && state.masterSubtab === 'database') {
    renderDatabaseRosterTable();
    if ((!state._isRosterFullyLoaded || !state.masterRoster || state.masterRoster.length === 0) && state.supabaseClient) {
      loadRosterFromSupabase('__ACTIVE_MONTH__', false);
    }
  }

  try {
    if (typeof initSearchClearButtons === 'function') {
      setTimeout(initSearchClearButtons, 50);
    }
  } catch (eSecClear) { }
}

function handleLogout() {
  // Clear current session state & hentikan Realtime/Polling agar sesi logout 0 traffic ke Supabase
  state.currentUser = null;
  _lastActiveTabPane = null;
  _lastActiveSidebarBtn = null;
  _lastActiveMobNavBtn = null;
  window._tabLastRenderedVersion = {};
  window._acSyncedThisSession = false;
  window._acNeedsFingerprintVerify = false;
  window._dashboardRenderedInZeroLoading = false;
  window._mpDashboardRenderedInZeroLoading = false;
  window._mpScheduleInfoShownForSessionKey = null;
  safeStorage.removeItem('SE_SESSION_USER');
  if (typeof teardownSupabaseSession === 'function') {
    teardownSupabaseSession();
  }

  document.querySelectorAll('[id^="modal-"]').forEach(m => {
    m.classList.add('hidden');
    m.style.display = 'none';
  });

  // Seamless display swap back to login view
  const loginView = document.getElementById('view-login');
  const appView = document.getElementById('view-app');

  if (appView) {
    appView.classList.add('hidden');
    appView.style.setProperty('display', 'none', 'important');
  }
  if (loginView) {
    loginView.classList.remove('hidden');
    loginView.style.setProperty('display', 'flex', 'important');
  }

  // Reset login form fields
  const nrpInput = document.getElementById('input-nrp');
  const passInput = document.getElementById('input-password');
  if (nrpInput) nrpInput.value = '';
  if (passInput) passInput.value = '';

  // Reset tombol login agar langsung aktif normal & tidak berputar terus
  if (typeof resetLoginButtonState === 'function') resetLoginButtonState();
  else if (typeof window.resetLoginButtonState === 'function') window.resetLoginButtonState();

  showToast('Anda telah berhasil keluar dari sistem.', 'info');
}

function openProfileIdentityModal() {
  const user = state.currentUser;
  if (!user) return;

  const nrpEl = document.getElementById('identitas-val-nrp');
  const namaEl = document.getElementById('identitas-val-nama');
  const deptEl = document.getElementById('identitas-val-dept');
  const roleEl = document.getElementById('identitas-val-role');

  const roleLabels = {
    admin: 'Administrasi',
    planner: 'Planner',
    gl: 'GL (Group Leader)',
    basecontrol: 'Base Control',
    cmc: 'CMC',
    track: 'Track',
    user: 'User',
    oilman: 'Oilman',
    washingman: 'Washingman',
    mp_lt: 'Oilman',
    mp_wt: 'Washingman'
  };

  if (nrpEl) nrpEl.textContent = user.nrp;
  if (namaEl) namaEl.textContent = user.nama;
  if (deptEl) deptEl.textContent = user.jabatan || 'PLANT OPERATION';
  if (roleEl) roleEl.textContent = roleLabels[user.role] || user.role;

  toggleModal('modal-profile-identity', true);
}

const fontScaleSteps = [
  { name: 'Original', sub: 'Kecil', rem: '12.5px', mobileRem: '11.5px' },
  { name: 'Sedang', sub: '(+12%)', rem: '14px', mobileRem: '12.8px' },
  { name: 'Besar', sub: '(+25%)', rem: '15.6px', mobileRem: '14.3px' },
  { name: 'Sangat Besar', sub: '(+50%)', rem: '18.75px', mobileRem: '17.2px' }
];

function getSavedFontStep() {
  try {
    let val = null;
    if (typeof safeStorage !== 'undefined' && safeStorage && typeof safeStorage.getItem === 'function') {
      val = safeStorage.getItem('SE_FONT_STEP');
    }
    if (val === null || val === undefined) {
      val = localStorage.getItem('SE_FONT_STEP');
    }
    const num = parseInt(val || '0', 10);
    return (isNaN(num) || num < 0 || num > 3) ? 0 : num;
  } catch (e) {
    return 0;
  }
}

let activeConfirmedFontStep = getSavedFontStep();
let pendingFontStep = activeConfirmedFontStep;

function applyFontStep(step) {
  step = parseInt(step, 10);
  if (isNaN(step) || step < 0) step = 0;
  if (step > 3) step = 3;

  const cfg = fontScaleSteps[step];
  if (cfg) {
    if (window.innerWidth <= 640) {
      document.documentElement.style.fontSize = cfg.mobileRem;
    } else {
      document.documentElement.style.fontSize = cfg.rem;
    }
  }
}

function updateFontSliderUI(step) {
  step = parseInt(step, 10);
  if (isNaN(step) || step < 0) step = 0;
  if (step > 3) step = 3;

  const sliderInput = document.getElementById('font-scale-slider');
  if (sliderInput) sliderInput.value = step;

  const badgeEl = document.getElementById('font-scale-badge');
  if (badgeEl && fontScaleSteps[step]) {
    badgeEl.textContent = `${fontScaleSteps[step].name} ${fontScaleSteps[step].sub}`;
  }

  for (let i = 0; i <= 3; i++) {
    const label = document.getElementById(`font-label-${i}`);
    if (label) {
      const title = label.querySelector('.step-title');
      const sub = label.querySelector('.step-sub');
      if (title) {
        if (i === step) {
          title.className = 'text-[11px] font-extrabold text-blue-600 step-title';
          if (sub) sub.className = 'text-[9px] text-blue-500 step-sub font-semibold leading-none';
        } else {
          title.className = 'text-[11px] font-medium text-slate-500 step-title';
          if (sub) sub.className = 'text-[9px] text-slate-400 step-sub font-medium leading-none';
        }
      }
    }
  }

  const infoEl = document.getElementById('font-scale-info');
  const btnConfirm = document.getElementById('btn-confirm-font-step');
  const isChanged = (step !== activeConfirmedFontStep);

  if (infoEl) {
    infoEl.innerHTML = '';
    infoEl.className = 'hidden';
  }

  if (btnConfirm) {
    if (isChanged) {
      btnConfirm.className = 'px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-95 text-white font-bold text-[11px] shadow-sm transition flex items-center gap-1.5 cursor-pointer ring-2 ring-blue-400/50';
      btnConfirm.innerHTML = `<svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M5 13l4 4L19 7"></path></svg><span>Konfirmasi</span>`;
      btnConfirm.disabled = false;
    } else {
      btnConfirm.className = 'px-3 py-1.5 rounded-xl bg-slate-100 text-slate-400 font-bold text-[11px] shadow-none transition flex items-center gap-1.5 cursor-not-allowed';
      btnConfirm.innerHTML = `<svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M5 13l4 4L19 7"></path></svg><span>Tersimpan</span>`;
      btnConfirm.disabled = true;
    }
  }
}

function setFontStep(step) {
  step = parseInt(step, 10);
  if (isNaN(step) || step < 0) step = 0;
  if (step > 3) step = 3;
  pendingFontStep = step;
  applyFontStep(step); // Berikan live preview langsung saat digeser/dipilih
  updateFontSliderUI(step);
}

function confirmFontStepChange() {
  activeConfirmedFontStep = pendingFontStep;
  applyFontStep(activeConfirmedFontStep);

  const stepStr = activeConfirmedFontStep.toString();
  try {
    if (typeof safeStorage !== 'undefined' && safeStorage && typeof safeStorage.setItem === 'function') {
      safeStorage.setItem('SE_FONT_STEP', stepStr);
    }
    localStorage.setItem('SE_FONT_STEP', stepStr);
  } catch (e) {
    console.warn('Gagal menyimpan SE_FONT_STEP:', e);
  }

  updateFontSliderUI(activeConfirmedFontStep);
  const stepCfg = fontScaleSteps[activeConfirmedFontStep];
  const stepName = stepCfg ? `${stepCfg.name} ${stepCfg.sub}` : '';
  showToast(`Ukuran teks (${stepName}) berhasil dikonfirmasi & disimpan permanen!`, 'success');
}

function saveAppsScriptUrlFromUI() {
  const inp = document.getElementById('input-apps-script-url');
  if (!inp) return;
  const url = (inp.value || '').trim();
  APPS_SCRIPT_CONFIG.uploadEndpointUrl = url;
  safeStorage.setItem('SE_APPS_SCRIPT_URL', url);
  updateAppsScriptStatusBadge();
  showToast(url ? 'URL Google Apps Script berhasil disimpan!' : 'URL Google Apps Script dikosongkan.', 'success');
}
window.saveAppsScriptUrlFromUI = saveAppsScriptUrlFromUI;

async function testAppsScriptConnectionFromUI() {
  const inp = document.getElementById('input-apps-script-url');
  const url = (inp ? inp.value : APPS_SCRIPT_CONFIG.uploadEndpointUrl || '').trim();
  const resBox = document.getElementById('apps-script-test-result');
  const btn = document.getElementById('btn-test-apps-script');

  if (!url) {
    showToast('Silakan masukkan Web App URL Google Apps Script terlebih dahulu!', 'warning');
    return;
  }

  if (btn) {
    btn.disabled = true;
    btn.innerHTML = '<span>Menguji...</span>';
  }
  if (resBox) {
    resBox.classList.remove('hidden', 'bg-emerald-50', 'text-emerald-700', 'border-emerald-200', 'bg-rose-50', 'text-rose-700', 'border-rose-200');
    resBox.classList.add('bg-blue-50', 'text-blue-700', 'border', 'border-blue-200');
    resBox.textContent = 'Menghubungkan ke Google Apps Script & Google Drive...';
  }

  try {
    const fetchUrl = url + (url.includes('?') ? '&' : '?') + 't=' + Date.now();
    const res = await fetch(fetchUrl, {
      method: 'GET',
      mode: 'cors'
    });
    const data = await res.json();
    if (data && (data.status === 'ok' || data.service)) {
      APPS_SCRIPT_CONFIG.uploadEndpointUrl = url;
      safeStorage.setItem('SE_APPS_SCRIPT_URL', url);
      updateAppsScriptStatusBadge();
      if (resBox) {
        resBox.className = 'text-[10px] rounded-xl p-2.5 font-medium bg-emerald-50 text-emerald-800 border border-emerald-200 space-y-1';
        resBox.innerHTML = `
          <div class="font-bold flex items-center gap-1 text-emerald-700">
            <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M5 13l4 4L19 7"/></svg>
            <span>Koneksi Berhasil!</span>
          </div>
          <div>Folder Drive: <b>${data.folderName || 'Terkoneksi'}</b></div>
          <div>Spreadsheet: <a href="${data.spreadsheetUrl || APPS_SCRIPT_CONFIG.spreadsheetUrl}" target="_blank" class="underline font-bold text-emerald-800 hover:text-emerald-900">${data.spreadsheetName || 'Log Foto Operasional'}</a></div>
        `;
      }
      showToast('Koneksi ke Google Drive & Apps Script Sukses!', 'success');
    } else {
      throw new Error(data.message || 'Respon status bukan OK');
    }
  } catch (err) {
    if (resBox) {
      resBox.className = 'text-[10px] rounded-xl p-2.5 font-medium bg-rose-50 text-rose-800 border border-rose-200 space-y-0.5';
      resBox.innerHTML = `
        <div class="font-bold flex items-center gap-1 text-rose-700">
          <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/></svg>
          <span>Gagal Terhubung</span>
        </div>
        <div class="text-[9.5px] leading-tight text-rose-600">${err.message || err}</div>
        <div class="text-[9px] text-slate-500 pt-0.5">Pastikan saat Deploy di Apps Script pilih <b>Who has access: Anyone</b></div>
      `;
    }
    showToast('Koneksi gagal: ' + err.message, 'error');
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = '<svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 10V3L4 14h7v7l9-11h-7z"/></svg><span>Tes Koneksi</span>';
    }
  }
}
window.testAppsScriptConnectionFromUI = testAppsScriptConnectionFromUI;

function updateAppsScriptStatusBadge() {
  const badge = document.getElementById('apps-script-status-badge');
  const url = APPS_SCRIPT_CONFIG.uploadEndpointUrl || safeStorage.getItem('SE_APPS_SCRIPT_URL') || '';
  if (!badge) return;
  if (url && url.trim().startsWith('http')) {
    badge.textContent = 'URL Terpasang';
    badge.className = 'text-[9px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200';
  } else {
    badge.textContent = 'Belum Terhubung';
    badge.className = 'text-[9px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 border border-slate-200';
  }
}
window.updateAppsScriptStatusBadge = updateAppsScriptStatusBadge;

function openProfileSettingsModal() {
  const oldPass = document.getElementById('input-prof-old-pass');
  const newPass = document.getElementById('input-prof-new-pass');
  const confirmPass = document.getElementById('input-prof-confirm-pass');
  if (oldPass) oldPass.value = '';
  if (newPass) newPass.value = '';
  if (confirmPass) confirmPass.value = '';

  activeConfirmedFontStep = getSavedFontStep();
  pendingFontStep = activeConfirmedFontStep;
  applyFontStep(activeConfirmedFontStep);
  updateFontSliderUI(activeConfirmedFontStep);

  const appsInput = document.getElementById('input-apps-script-url');
  if (appsInput) {
    appsInput.value = APPS_SCRIPT_CONFIG.uploadEndpointUrl || safeStorage.getItem('SE_APPS_SCRIPT_URL') || '';
  }
  updateAppsScriptStatusBadge();

  // Kontrol Hak Akses Upload Foto Google Drive: Hanya Admin
  const cardAppsScriptModal = document.getElementById('card-apps-script-setting');
  if (cardAppsScriptModal) {
    if (state.currentUser && state.currentUser.role === 'admin') {
      cardAppsScriptModal.classList.remove('hidden');
    } else {
      cardAppsScriptModal.classList.add('hidden');
    }
  }

  toggleModal('modal-profile-settings', true);
}

function closeProfileSettingsModal() {
  // Revert preview jika modal ditutup tanpa konfirmasi
  if (pendingFontStep !== activeConfirmedFontStep) {
    applyFontStep(activeConfirmedFontStep);
    pendingFontStep = activeConfirmedFontStep;
  }
  toggleModal('modal-profile-settings', false);
}

function calculateDurationRaw(jamStart, jamEnd) {
  if (!jamStart || !jamEnd || jamStart === '-' || jamEnd === '-') return null;
  try {
    const p1 = String(jamStart).trim().split(':');
    const p2 = String(jamEnd).trim().split(':');
    if (p1.length < 2 || p2.length < 2) return null;
    const h1 = parseInt(p1[0], 10);
    const m1 = parseInt(p1[1], 10);
    const h2 = parseInt(p2[0], 10);
    const m2 = parseInt(p2[1], 10);
    if (isNaN(h1) || isNaN(m1) || isNaN(h2) || isNaN(m2)) return null;
    const t1 = h1 * 60 + m1;
    const t2 = h2 * 60 + m2;
    let diff = t2 - t1;
    if (diff < 0) {
      // Handling cerdas:
      // 1. Cek apakah ini lintasan tengah malam valid Shift Malam (Shift 2: dari malam >= 17:00 ke pagi <= 08:00)
      const midnightDur = diff + (24 * 60);
      if (midnightDur <= 720 && (h1 >= 17 || h1 > h2)) {
        diff = midnightDur;
      } else {
        // 2. Jika bukan lintas tengah malam atau menghasilkan > 720 menit (misal start 06:53 dan end 06:00),
        // ini adalah kasus jam terbalik di shift yang sama: ambil selisih mutlak yang sebenarnya (misal 53 menit)
        diff = Math.abs(diff);
      }
    }
    // Batas maksimal perlindungan: pengerjaan 1 unit tidak mungkin melebihi 12 jam (720 menit)
    if (diff > 720) {
      const absDiff = Math.abs(t2 - t1);
      if (absDiff > 0 && absDiff <= 720) {
        diff = absDiff;
      } else if ((1440 - diff) > 0 && (1440 - diff) <= 720) {
        diff = 1440 - diff;
      }
    }
    return diff;
  } catch (e) {
    return null;
  }
}
window.calculateDurationRaw = calculateDurationRaw;

function formatDurationBadge(durVal) {
  if (!durVal || durVal === '-') return '-';
  if (typeof durVal === 'string' && durVal.includes('<span')) return durVal;
  let num = parseFloat(String(durVal).replace(/[^0-9.]/g, ''));
  if (isNaN(num)) return String(durVal);
  // Sanitasi nilai anomali historis lama (misal 1387 mnt -> 53 mnt)
  if (num > 720 && (1440 - num) > 0 && (1440 - num) <= 720) {
    num = 1440 - num;
  }
  return `<span class="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 font-bold border border-emerald-200/80">${num} mnt</span>`;
}
window.formatDurationBadge = formatDurationBadge;

function calculateDuration(jamStart, jamEnd, fallbackDur = null) {
  let diff = calculateDurationRaw(jamStart, jamEnd);
  if (diff === null || isNaN(diff)) {
    if (fallbackDur !== null && fallbackDur !== undefined && fallbackDur !== '' && fallbackDur !== '-') {
      return formatDurationBadge(fallbackDur);
    }
    return '-';
  }
  return `<span class="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 font-bold border border-emerald-200/80">${diff} mnt</span>`;
}
window.calculateDuration = calculateDuration;

function updateMobileHamburgerVisibility(tabKey = state.activeTab) {
  const btn = document.getElementById('btn-mobile-drawer');
  if (btn) btn.className = 'hidden';
}

function applyAppTheme(mode) {
  const isDark = (mode === 'dark');
  const root = document.documentElement;
  if (isDark) {
    root.classList.add('dark-mode');
  } else {
    root.classList.remove('dark-mode');
  }
  try {
    localStorage.setItem('SE_THEME_MODE', isDark ? 'dark' : 'light');
  } catch (e) { }
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', isDark ? '#0f172a' : '#ffffff');
  }
  if (typeof Chart !== 'undefined' && Chart.defaults) {
    Chart.defaults.color = isDark ? '#ffffff' : '#475569';
  }
}
window.applyAppTheme = applyAppTheme;

function toggleAppTheme() {
  if (typeof triggerHaptic === 'function') triggerHaptic(8);
  const isCurrentlyDark = document.documentElement.classList.contains('dark-mode');
  applyAppTheme(isCurrentlyDark ? 'light' : 'dark');
}
window.toggleAppTheme = toggleAppTheme;

function updateDrawerContextUI() {
  const isWt = (state.activeTab === 'wt-schedule' || state.activeTab === 'wt-unschedule');
  const isUnscheduled = (state.activeTab === 'lt-unschedule' || state.activeTab === 'wt-unschedule');

  const titleEl = document.getElementById('drawer-context-title');
  const subEl = document.getElementById('drawer-context-sub');
  const iconEl = document.getElementById('drawer-context-icon');
  const btnSched = document.getElementById('drawer-btn-scheduled');
  const btnUnsched = document.getElementById('drawer-btn-unscheduled');
  const schedActiveBadge = document.getElementById('drawer-sched-active-badge');
  const unschedActiveBadge = document.getElementById('drawer-unsched-active-badge');

  if (titleEl) titleEl.textContent = isWt ? 'WATER TRUCK' : 'LUBETRUCK';
  if (subEl) {
    subEl.textContent = isWt ? 'MENU WATER JOB' : 'MENU LUBE JOB';
    subEl.className = isWt ? 'text-[9px] font-bold text-cyan-600 uppercase tracking-wider' : 'text-[9px] font-bold text-emerald-600 uppercase tracking-wider';
  }
  if (iconEl) {
    iconEl.textContent = isWt ? 'WT' : 'LT';
    iconEl.className = isWt ? 'w-8 h-8 rounded-xl bg-cyan-100 text-cyan-800 flex items-center justify-center font-black text-xs shadow-2xs' : 'w-8 h-8 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center font-black text-xs shadow-2xs';
  }

  // Perbarui tampilan tombol Scheduled
  if (btnSched) {
    if (!isUnscheduled) {
      btnSched.className = isWt
        ? 'w-full p-4 rounded-2xl bg-cyan-50 border-2 border-cyan-400 text-cyan-950 transition shadow-xs text-left relative cursor-pointer active:scale-[0.98]'
        : 'w-full p-4 rounded-2xl bg-emerald-50 border-2 border-emerald-400 text-emerald-950 transition shadow-xs text-left relative cursor-pointer active:scale-[0.98]';
      if (schedActiveBadge) {
        schedActiveBadge.classList.remove('hidden');
        schedActiveBadge.className = isWt
          ? 'px-2 py-0.5 rounded-full text-[9px] font-extrabold bg-cyan-200 text-cyan-900'
          : 'px-2 py-0.5 rounded-full text-[9px] font-extrabold bg-emerald-200 text-emerald-900';
      }
    } else {
      btnSched.className = 'w-full p-4 rounded-2xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 transition text-left relative cursor-pointer active:scale-[0.98]';
      if (schedActiveBadge) schedActiveBadge.classList.add('hidden');
    }
  }

  // Perbarui tampilan tombol Unscheduled
  if (btnUnsched) {
    if (isUnscheduled) {
      btnUnsched.className = 'w-full p-4 rounded-2xl bg-amber-50 border-2 border-amber-400 text-amber-950 transition shadow-xs text-left relative cursor-pointer active:scale-[0.98]';
      if (unschedActiveBadge) unschedActiveBadge.classList.remove('hidden');
    } else {
      btnUnsched.className = 'w-full p-4 rounded-2xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 transition text-left relative cursor-pointer active:scale-[0.98]';
      if (unschedActiveBadge) unschedActiveBadge.classList.add('hidden');
    }
  }
}

function toggleMobileDrawer(show = true) {
  const drawer = document.getElementById('drawer-mobile-menu');
  if (!drawer) return;
  if (show) {
    updateDrawerContextUI();
    drawer.classList.remove('hidden');
  } else {
    drawer.classList.add('hidden');
  }
}

function openMobileScheduleContext() {
  toggleMobileDrawer(false);
  const isWt = (state.activeTab === 'wt-schedule' || state.activeTab === 'wt-unschedule');
  if (isWt) {
    navigateTab('wt-schedule');
  } else {
    navigateTab('lt-schedule');
  }
}

function openMobileUnscheduleContext() {
  toggleMobileDrawer(false);
  const isWt = (state.activeTab === 'wt-schedule' || state.activeTab === 'wt-unschedule');
  if (isWt) {
    navigateTab('wt-unschedule');
  } else {
    navigateTab('lt-unschedule');
  }
}

function openQuickArmadaSelector(jobId, currentUnit, isWt = false) {
  state.activeQuickArmadaJobId = jobId;
  state.activeQuickArmadaIsWt = isWt;

  const job = findJobById(jobId);
  const rawCluster = job ? job.cluster : 'Selatan';
  const parentCluster = getParentCluster(rawCluster);

  const titleEl = document.getElementById('quick-armada-title');
  const subEl = document.getElementById('quick-armada-subtitle');
  const iconEl = document.getElementById('quick-armada-icon');
  const pillsContainer = document.getElementById('quick-armada-cluster-pills');
  const clusterLabelEl = document.getElementById('quick-armada-cluster-label');
  const listContainer = document.getElementById('quick-armada-list');
  const searchInput = document.getElementById('quick-armada-search');

  if (titleEl) titleEl.textContent = isWt ? 'Pilih Armada Water Truck' : 'Pilih Armada Lubetruck';
  if (subEl) subEl.textContent = `Unit: ${job ? job.noLambung : ''} • KGU ${rawCluster}`;
  if (clusterLabelEl) clusterLabelEl.textContent = `Armada Bertugas di KGU ${parentCluster.toUpperCase()}:`;
  if (iconEl) {
    iconEl.textContent = isWt ? 'WT' : 'LT';
    iconEl.className = isWt ? 'w-8 h-8 rounded-xl bg-cyan-100 text-cyan-800 flex items-center justify-center font-bold text-sm' : 'w-8 h-8 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center font-bold text-sm';
  }

  if (searchInput) {
    searchInput.value = '';
    setTimeout(() => searchInput.focus(), 150);
  }

  // 1. Ambil armada bertugas di cluster ini langsung dari Data Master Armada & state.clusterLtAssigned
  const allMaster = (state.masterArmada && state.masterArmada.length > 0)
    ? state.masterArmada
    : (typeof DEFAULT_MASTER_ARMADA !== 'undefined' ? DEFAULT_MASTER_ARMADA : []);

  // Filter unit aktif yang cocok dengan cluster atau parentCluster ini
  const matchedFromMaster = allMaster.filter(a => {
    const isType = isWt
      ? ((a.typeUnit || a.tipe || '').toLowerCase().includes('water') || (a.unit && a.unit.toUpperCase().startsWith('WT')))
      : ((a.typeUnit || a.tipe || '').toLowerCase().includes('lube') || (a.unit && a.unit.toUpperCase().startsWith('LT')));
    const isActive = (a.status === 'Aktif' || !a.status || a.status === 'Operasional') && (a.statusAktif !== false);
    if (!isType || !isActive) return false;

    const aClean = (a.cluster || '').replace(/^KGU\s+/i, '').trim().toLowerCase();
    const aParent = getParentCluster(a.cluster).toLowerCase();
    const targetClean = (rawCluster || '').replace(/^KGU\s+/i, '').trim().toLowerCase();
    const targetParent = parentCluster.toLowerCase();

    return aClean === targetClean || aParent === targetParent || aClean === targetParent;
  }).map(a => a.unit);

  // Cek juga dari state.clusterLtAssigned / state.clusterWtAssigned
  const assignedObj = isWt ? state.clusterWtAssigned : state.clusterLtAssigned;
  let assignedString = '';
  if (assignedObj) {
    assignedString = assignedObj[rawCluster]
      || assignedObj[parentCluster]
      || assignedObj[`KGU ${parentCluster}`]
      || assignedObj[rawCluster.replace(/^KGU\s+/i, '')]
      || '';
  }
  const matchedFromAssigned = (assignedString || '').split(',').map(s => s.trim()).filter(Boolean);

  // Gabungkan unit yang bertugas di cluster ini (tanpa duplikat)
  const assignedUnits = [...new Set([...matchedFromMaster, ...matchedFromAssigned])].sort();

  // Render tombol pilihan cepat (pills) dari armada yang bertugas di cluster tersebut
  if (pillsContainer) {
    pillsContainer.innerHTML = '';
    if (assignedUnits.length === 0) {
      pillsContainer.innerHTML = `<span class="text-[11px] text-slate-400 italic">Belum ada armada ${isWt ? 'WT' : 'LT'} terdaftar di cluster ini.</span>`;
    } else {
      assignedUnits.forEach(u => {
        const isSelected = (u.toUpperCase() === (currentUnit || '').toUpperCase());
        const pill = document.createElement('button');
        pill.type = 'button';
        pill.onclick = () => selectQuickArmada(u);
        pill.className = `px-3 py-1.5 rounded-lg text-xs font-mono font-black transition cursor-pointer flex items-center space-x-1 ${isSelected
          ? (isWt ? 'bg-cyan-600 text-white shadow-sm ring-2 ring-cyan-300' : 'bg-emerald-600 text-white shadow-sm ring-2 ring-emerald-300')
          : (isWt ? 'bg-cyan-50 hover:bg-cyan-100 text-cyan-800 border border-cyan-200' : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200')
          }`;
        pill.innerHTML = `<span>+ ${u}</span>${isSelected ? '<span class="text-[9px] font-sans font-bold bg-white/20 px-1 rounded ml-1">Aktif</span>' : ''}`;
        pillsContainer.appendChild(pill);
      });
    }
  }

  // 2. Isi seluruh daftar unit yang tersedia murni dari Data Master (bukan hardcoded!)
  if (listContainer) {
    listContainer.innerHTML = '';

    const allTypeArmadas = allMaster.filter(a => {
      const isType = isWt
        ? ((a.typeUnit || a.tipe || '').toLowerCase().includes('water') || (a.unit && a.unit.toUpperCase().startsWith('WT')))
        : ((a.typeUnit || a.tipe || '').toLowerCase().includes('lube') || (a.unit && a.unit.toUpperCase().startsWith('LT')));
      const isActive = (a.status === 'Aktif' || !a.status || a.status === 'Operasional') && (a.statusAktif !== false);
      return isType && isActive;
    });

    const allUnitNames = [...new Set([
      ...assignedUnits,
      ...allTypeArmadas.map(a => a.unit)
    ])].sort((a, b) => {
      // Prioritaskan unit bertugas di cluster ini berada paling atas
      const aInCluster = assignedUnits.includes(a);
      const bInCluster = assignedUnits.includes(b);
      if (aInCluster && !bInCluster) return -1;
      if (!aInCluster && bInCluster) return 1;
      return a.localeCompare(b);
    });

    allUnitNames.forEach(u => {
      const isSelected = (u.toUpperCase() === (currentUnit || '').toUpperCase());
      const isCurrentCluster = assignedUnits.includes(u);
      const armObj = allTypeArmadas.find(x => (x.unit || '').toUpperCase() === u.toUpperCase());
      const clusterText = armObj ? formatClusterLabel(armObj.cluster) : (isCurrentCluster ? formatClusterLabel(parentCluster) : '');

      const itemBtn = document.createElement('button');
      itemBtn.type = 'button';
      itemBtn.setAttribute('data-unit', u.toUpperCase());
      itemBtn.onclick = () => selectQuickArmada(u);
      itemBtn.className = `w-full flex items-center justify-between p-2.5 rounded-xl text-left transition text-xs font-mono font-bold quick-armada-item cursor-pointer ${isSelected
        ? (isWt ? 'bg-cyan-100 text-cyan-950 font-black border border-cyan-300' : 'bg-emerald-100 text-emerald-950 font-black border border-emerald-300')
        : 'hover:bg-slate-100 text-slate-800 border border-transparent'
        }`;
      itemBtn.innerHTML = `
        <div class="flex items-center space-x-2">
          <span class="text-sm">${u}</span>
          ${clusterText ? `<span class="text-[10px] font-sans font-semibold px-2 py-0.5 rounded-full ${isCurrentCluster ? (isWt ? 'bg-cyan-100 text-cyan-800' : 'bg-emerald-100 text-emerald-800') : 'bg-slate-100 text-slate-500'}">${clusterText}</span>` : ''}
          ${isCurrentCluster ? `<span class="text-[9px] font-sans font-black ${isWt ? 'text-cyan-700' : 'text-emerald-700'}">✓ Cluster Ini</span>` : ''}
        </div>
        ${isSelected ? '<span class="text-[10px] font-sans text-emerald-700 font-black">✓ Sedang Digunakan</span>' : '<span class="text-[10px] font-sans text-slate-400">Pilih</span>'}
      `;
      listContainer.appendChild(itemBtn);
    });
  }

  toggleModal('modal-quick-armada', true);
}

function filterQuickArmadaList() {
  const searchVal = (document.getElementById('quick-armada-search')?.value || '').trim().toUpperCase();
  const items = document.querySelectorAll('.quick-armada-item');
  items.forEach(el => {
    const unit = el.getAttribute('data-unit') || '';
    if (!searchVal || unit.includes(searchVal)) {
      el.classList.remove('hidden');
    } else {
      el.classList.add('hidden');
    }
  });
}

function handleQuickArmadaKeydown(event) {
  if (event.key === 'Enter') {
    event.preventDefault();
    applyCustomQuickArmada();
  }
}

function applyCustomQuickArmada() {
  const searchVal = (document.getElementById('quick-armada-search')?.value || '').trim().toUpperCase();
  if (!searchVal) {
    showToast('Ketik nomor armada terlebih dahulu!', 'warning');
    return;
  }
  selectQuickArmada(searchVal);
}

function selectQuickArmada(unitName) {
  if (!unitName) return;
  const jobId = state.activeQuickArmadaJobId;
  const job = findJobById(jobId);
  if (!job) {
    showToast('Data pekerjaan tidak ditemukan!', 'error');
    return;
  }

  const isWt = Boolean(state.activeQuickArmadaIsWt || job.targetType === 'WT' || ['coal', 'rom', 'non_coal'].includes(job.cat) || String(job.id || '').startsWith('WT'));
  const upperUnit = unitName.toUpperCase().trim();
  if (isWt) {
    job.wtUnit = upperUnit;
    job.unitWt = upperUnit;
    job.armada = upperUnit;
    job.armada_unit = upperUnit;
    job.ltUnit = '-';
  } else {
    job.ltUnit = upperUnit;
    job.armada = upperUnit;
    job.armada_unit = upperUnit;
    job.wtUnit = '-';
    job.unitWt = '-';
  }

  const effectiveShift = (typeof getEffectiveShiftForJob === 'function') ? getEffectiveShiftForJob(job) : (job.shift || 1);
  const crew = getPersonnelForArmada(upperUnit, job.cluster, effectiveShift, job.tanggal);
  job.opt = crew.opt;
  job.mp1 = crew.mp1;
  job.mp2 = crew.mp2;

  // Perbarui juga di cache RAM dan local storage
  if (window.globalDataCache?.jobs && job.id) {
    window.globalDataCache.jobs.set(String(job.id), job);
  }
  if (typeof syncGlobalCacheToState === 'function') syncGlobalCacheToState();
  if (typeof saveDatabaseSync === 'function') saveDatabaseSync();
  if (typeof safeSaveTrimmedJobsToStorage === 'function') safeSaveTrimmedJobsToStorage();

  // Sync ke Supabase jika online
  if (typeof syncJobToSupabase === 'function') {
    syncJobToSupabase(job, true);
  } else if (state.supabaseClient && job.id) {
    const isWtJob = (typeof isJobWaterTruck === 'function') ? isJobWaterTruck(job) : (String(job.id).startsWith('WT') || job.targetType === 'WT');
    state.supabaseClient.from(isWtJob ? 'jobs_wt' : 'jobs_lt').update({
      armada_unit: upperUnit,
      opt_name: job.opt || '-',
      mp1: job.mp1 || '-',
      mp2: job.mp2 || '-',
      updated_at: new Date().toISOString()
    }).eq('id', String(job.id)).then(({ error }) => {
      if (error) console.warn('[Supabase Update Armada Error]', error.message);
      else console.log('[Supabase Update Armada OK]', job.id, upperUnit);
    }).catch(() => { });
  }

  toggleModal('modal-quick-armada', false);
  showToast(`Armada untuk unit ${job.noLambung} diubah menjadi ${upperUnit}!`, 'success');
  refreshActiveTable();
}
function setTextScale(scale) {
  if (scale === 'compact') setFontStep(0);
  else if (scale === 'standard') setFontStep(1);
  else if (scale === 'large') setFontStep(2);
}

async function handleProfilePasswordChange(event) {
  if (event) event.preventDefault();
  const user = state.currentUser;
  if (!user) return;

  const oldPass = document.getElementById('input-prof-old-pass')?.value || '';
  const newPass = document.getElementById('input-prof-new-pass')?.value || '';
  const confirmPass = document.getElementById('input-prof-confirm-pass')?.value || '';

  if (newPass.length < 4) {
    showToast('Kata sandi baru minimal 4 karakter!', 'warning');
    return;
  }
  if (newPass !== confirmPass) {
    showToast('Konfirmasi kata sandi baru tidak cocok!', 'error');
    return;
  }

  let updatedOk = false;
  if (state.supabaseClient) {
    try {
      let rpcRes = null;
      if (typeof state.supabaseClient.rpc === 'function') {
        rpcRes = await state.supabaseClient.rpc('change_user_password', {
          p_nrp: user.nrp,
          p_old_password: oldPass,
          p_new_password: newPass
        });
      }
      const rpcMissing = !rpcRes || (rpcRes.error && (
        rpcRes.error.code === 'PGRST202' ||
        rpcRes.error.code === '42883' ||
        /change_user_password|could not find the function|does not exist/i.test(String(rpcRes.error.message || ''))
      ));
      if (!rpcMissing) {
        if (rpcRes.error) {
          showToast('Gagal mengubah kata sandi: ' + (rpcRes.error.message || 'Error'), 'error');
          return;
        }
        if (rpcRes.data && rpcRes.data.ok === false) {
          showToast(rpcRes.data.message || 'Kata sandi saat ini salah!', 'error');
          return;
        }
        updatedOk = true;
      } else {
        // Fallback kompatibilitas bila RPC belum dijalankan di SQL Editor
        const { data: matchRow, error: checkErr } = await state.supabaseClient
          .from('users')
          .select('id')
          .ilike('nrp', user.nrp)
          .eq('password', oldPass)
          .maybeSingle();
        if (checkErr || !matchRow) {
          showToast('Kata sandi saat ini salah!', 'error');
          return;
        }
        const { error: updErr } = await state.supabaseClient
          .from('users')
          .update({ password: newPass })
          .eq('id', matchRow.id);
        if (updErr) {
          showToast('Gagal memperbarui kata sandi: ' + updErr.message, 'error');
          return;
        }
        updatedOk = true;
      }
    } catch (e) {
      showToast('Gagal terhubung ke server: ' + (e?.message || 'Error'), 'error');
      return;
    }
  } else {
    const localAcc = (typeof MOCK_USERS !== 'undefined' ? MOCK_USERS : []).find(u => String(u.nrp || '').toLowerCase() === String(user.nrp || '').toLowerCase());
    if (localAcc && localAcc.password && oldPass !== localAcc.password) {
      showToast('Kata sandi saat ini salah!', 'error');
      return;
    }
    if (localAcc) localAcc.password = newPass;
    updatedOk = true;
  }

  if (updatedOk) {
    const safeUser = { ...user };
    delete safeUser.password;
    state.currentUser = safeUser;
    safeStorage.setItem('SE_SESSION_USER', JSON.stringify(safeUser));
    toggleModal('modal-profile-settings', false);
    showToast('Kata sandi berhasil diperbarui!', 'success');
  }
}

function openProfileMasterModal() {
  // Langsung menuju menu Master Data tanpa dialog popup
  navigateTab('master-data');
}

function selectMasterFromProfile(targetTab) {
  if (targetTab === 'master-units') switchMasterSection('units');
  else if (targetTab === 'master-accounts') switchMasterSection('accounts');
  else switchMasterSection('roster');
  navigateTab('master-data');
}

// Fungsi untuk memperbarui highlight latar belakang menu sidebar yang sedang aktif
let _lastActiveSidebarBtn = null;
function updateSidebarActiveMenu(tabKey) {
  const isMp = (state.currentUser?.role === 'mp_lt' || state.currentUser?.role === 'mp_wt' || state.currentUser?.role === 'oilman' || state.currentUser?.role === 'washingman');

  const tabToNavBtnMap = {
    'dashboard': 'nav-btn-dashboard',
    'lt-schedule': 'nav-btn-lt',
    'wt-schedule': 'nav-btn-wt',
    'inspeksi': 'nav-btn-inspeksi',
    'job-requests': 'nav-btn-admin-jobreq',
    'orders': 'nav-group-order',
    'completed': 'nav-btn-admin-completed',
    'riwayat-inspeksi': 'nav-btn-riwayat-inspeksi',
    'air-cleaner-monitor': 'nav-btn-admin-aircleaner',
    'wash-checklist-monitor': (isMp ? 'nav-btn-mp-wash-checklist-monitor' : 'nav-btn-admin-wash-checklist-monitor'),
    'mp-kontak-pro': 'nav-btn-admin-kontak',
    'pica-inspeksi': 'nav-btn-pica-inspeksi',
    'pica': 'nav-group-pica',
    'master-data': 'nav-group-master',
    'profile': 'nav-btn-profile'
  };

  let targetBtnId = tabToNavBtnMap[tabKey] || `nav-btn-${tabKey}`;

  if (isMp) {
    if (tabKey === 'lt-schedule' || tabKey === 'wt-schedule') {
      targetBtnId = 'nav-btn-mp-schedule';
    } else if (tabKey === 'lt-unschedule' || tabKey === 'wt-unschedule') {
      targetBtnId = 'nav-btn-mp-unschedule';
    } else if (tabKey === 'orders') {
      targetBtnId = 'nav-btn-mp-order';
    } else if (tabKey === 'completed') {
      targetBtnId = 'nav-group-completed';
    } else if (tabKey === 'air-cleaner-monitor') {
      targetBtnId = 'nav-btn-mp-aircleaner';
    } else if (tabKey === 'wash-checklist-monitor') {
      targetBtnId = 'nav-btn-mp-wash-checklist-monitor';
    } else if (tabKey === 'mp-kontak-pro') {
      targetBtnId = 'nav-btn-mp-kontak';
    } else if (tabKey === 'profile') {
      targetBtnId = 'nav-btn-profile';
    }
  }

  const activeBtn = document.getElementById(targetBtnId);
  if (_lastActiveSidebarBtn && _lastActiveSidebarBtn === activeBtn && activeBtn.classList.contains('bg-brand-200')) {
    return;
  }

  // O(1) toggle bila tombol sebelumnya tercatat; fallback penuh hanya saat inisialisasi pertama
  if (_lastActiveSidebarBtn && _lastActiveSidebarBtn.id !== 'nav-btn-desktop-logout') {
    _lastActiveSidebarBtn.classList.remove('bg-brand-200', 'text-brand-900', 'font-black', 'shadow-xs', 'border', 'border-brand-300/80');
    _lastActiveSidebarBtn.classList.add('text-slate-600', 'hover:text-slate-900', 'hover:bg-slate-100', 'font-semibold');
  } else {
    document.querySelectorAll('aside nav button, aside nav a').forEach(btn => {
      if (btn.id === 'nav-btn-desktop-logout') return;
      btn.classList.remove('bg-brand-200', 'text-brand-900', 'font-black', 'shadow-xs', 'border', 'border-brand-300/80');
      btn.classList.add('text-slate-600', 'hover:text-slate-900', 'hover:bg-slate-100', 'font-semibold');
    });
  }

  if (activeBtn) {
    activeBtn.classList.remove('text-slate-600', 'hover:text-slate-900', 'hover:bg-slate-100', 'font-semibold');
    activeBtn.classList.add('bg-brand-200', 'text-brand-900', 'font-black', 'shadow-xs', 'border', 'border-brand-300/80');
    _lastActiveSidebarBtn = activeBtn;
  } else {
    _lastActiveSidebarBtn = null;
  }
}

// ========================================================================
// HAPTIC FEEDBACK CONTROLLER (UNTUK MOBILE BOTTOM BAR & TOUCH INTERACTION)
// Seirama dengan ketukan cepat (0-delay pointerdown) & getaran lebih halus (8ms)
// ========================================================================
let _lastRawHapticTime = 0;
let _lastPointerDownHapticTime = 0;
let _pendingNavRenderRaf = null;
let _pendingNavRenderTimer = null;
let _lastActiveTabPane = null;

// =========================================================================
// FAST TAB-SWITCHING DIRTY-STATE CACHE (INSTANT SWITCH 0ms BILA DATA SAMA)
// Menghindari destroy/rebuild DOM & Chart.js berulang saat bolak-balik menu
// =========================================================================
window.SCHEDULE_REALTIME_TABS = window.SCHEDULE_REALTIME_TABS || [
  'dashboard',
  'lt-schedule',
  'wt-schedule',
  'lt-unschedule',
  'wt-unschedule',
  'job-requests',
  'completed',
  'pica',
  'wash-checklist-monitor'
];
window._tabDataVersions = window._tabDataVersions || { _all: 1 };
window._tabLastRenderedVersion = window._tabLastRenderedVersion || {};

function markTabsDirty(tabs = 'all') {
  const nextVer = (window._tabDataVersions._all || 1) + 1;
  if (tabs === 'all' || !tabs) {
    window._tabDataVersions._all = nextVer;
  } else if (Array.isArray(tabs)) {
    tabs.forEach(t => {
      window._tabDataVersions[String(t)] = Math.max(nextVer, (window._tabDataVersions[String(t)] || 0) + 1);
    });
  } else {
    const k = String(tabs);
    window._tabDataVersions[k] = Math.max(nextVer, (window._tabDataVersions[k] || 0) + 1);
  }
}
window.markTabsDirty = markTabsDirty;

function getTabCurrentDataVersion(tabKey) {
  return Math.max(window._tabDataVersions._all || 1, window._tabDataVersions[tabKey] || 0);
}

function isTabRenderDirty(tabKey) {
  const renderedVer = window._tabLastRenderedVersion[tabKey] || 0;
  return renderedVer < getTabCurrentDataVersion(tabKey);
}

function markTabRendered(tabKey) {
  window._tabLastRenderedVersion[tabKey] = getTabCurrentDataVersion(tabKey);
}
window.markTabRendered = markTabRendered;

function hasTabDomContent(tabKey) {
  const checkNonEmpty = (id) => {
    const el = document.getElementById(id);
    if (!el || el.children.length === 0) return false;
    // Pastikan bukan skeleton shimmer atau placeholder kosong
    if (el.querySelector('.animate-pulse')) return false;
    return true;
  };
  if (tabKey === 'dashboard') {
    if (window._dashboardRenderedInZeroLoading || window._mpDashboardRenderedInZeroLoading) return false;
    const isExecDash = (typeof isExecutiveDashboardRole === 'function')
      ? isExecutiveDashboardRole(state.currentUser?.role)
      : ['admin', 'planner', 'basecontrol', 'base_control', 'bsc', 'track', 'tim_track', 'gl', 'group_leader'].includes(String(state.currentUser?.role || '').toLowerCase());
    return isExecDash ? checkNonEmpty('dash-kpi-perf-tbody') : Boolean(window._tabLastRenderedVersion['dashboard']);
  }
  if (tabKey === 'lt-schedule') return checkNonEmpty('lt-schedule-table-container');
  if (tabKey === 'wt-schedule') return checkNonEmpty('wt-schedule-table-container');
  if (tabKey === 'completed') return checkNonEmpty('completed-table-container');
  if (tabKey === 'air-cleaner-monitor') {
    return state.airCleanerCategoryTab === 'replace'
      ? checkNonEmpty('ac-replace-tbody')
      : checkNonEmpty('aircleaner-monitor-tbody');
  }
  if (tabKey === 'wash-checklist-monitor') {
    return checkNonEmpty('wash-checklist-monitor-desktop-tbody') || checkNonEmpty('wash-checklist-monitor-mobile-tbody');
  }
  if (tabKey === 'pica') return checkNonEmpty('pica-logs-tbody');
  if (tabKey === 'mp-kontak-pro') return checkNonEmpty('mp-kontak-pro-tbody');
  if (tabKey === 'job-requests') return checkNonEmpty('admin-jobreq-table-container');
  if (tabKey === 'lt-unschedule') return checkNonEmpty('lt-unschedule-table-container');
  if (tabKey === 'wt-unschedule') return checkNonEmpty('wt-unschedule-table-container');
  return false;
}

/**
 * =========================================================================
 * HELPER UNIVERSAL LAZY LOADING SKELETON PLACEHOLDER UNTUK SEMUA MENU
 * Seperti menu monitoring Air Cleaner: saat menu disentuh/diketuk, area tabel
 * langsung menampilkan baris skeleton shimmer seketika (0 ms), sehingga UI
 * terasa sangat ringan dan bebas delay. Kemudian data ditarik/dirender halus.
 * =========================================================================
 */
function displayTabSkeletonPlaceholder(tabKey) {
  try {
    if (typeof showTableLazyLoading !== 'function') return;

    if (tabKey === 'dashboard') {
      const kpiTb = document.getElementById('dash-kpi-perf-tbody');
      const picaTb = document.getElementById('dash-pica-matrix-tbody');
      if (kpiTb) showTableLazyLoading(kpiTb, 'Menyiapkan analitik KPI Schedule...', 'brand', 6);
      if (picaTb) showTableLazyLoading(picaTb, 'Menghitung matriks kendala PICA...', 'amber', 6);
    } else if (tabKey === 'lt-schedule') {
      const c = document.getElementById('lt-schedule-table-container');
      if (c) showTableLazyLoading(c, 'Memuat jadwal Lubetruck...', 'emerald', 8);
    } else if (tabKey === 'wt-schedule') {
      const c = document.getElementById('wt-schedule-table-container');
      if (c) showTableLazyLoading(c, 'Memuat jadwal Water Truck...', 'cyan', 8);
    } else if (tabKey === 'completed') {
      const c = document.getElementById('completed-table-container');
      if (c) showTableLazyLoading(c, 'Memuat riwayat pekerjaan selesai...', 'emerald', 10);
    } else if (tabKey === 'air-cleaner-monitor') {
      const tb = document.getElementById('aircleaner-monitor-tbody');
      if (tb) showTableLazyLoading(tb, 'Memuat data monitoring filter Air Cleaner...', 'teal', 10);
      const repTb = document.getElementById('ac-replace-tbody');
      if (repTb) showTableLazyLoading(repTb, 'Memuat riwayat penggantian filter...', 'teal', 8);
    } else if (tabKey === 'wash-checklist-monitor') {
      const tbDesktop = document.getElementById('wash-checklist-monitor-desktop-tbody');
      const tbMobile = document.getElementById('wash-checklist-monitor-mobile-tbody');
      if (tbDesktop) showTableLazyLoading(tbDesktop, 'Memuat komparasi Ceklist Washing...', 'emerald', 10);
      if (tbMobile) showTableLazyLoading(tbMobile, 'Memuat komparasi Ceklist Washing...', 'emerald', 6);
    } else if (tabKey === 'pica') {
      const tb = document.getElementById('pica-logs-tbody');
      if (tb) showTableLazyLoading(tb, 'Memuat catatan kendala PICA...', 'amber', 8);
    } else if (tabKey === 'job-requests') {
      const c = document.getElementById('admin-jobreq-table-container');
      if (c) showTableLazyLoading(c, 'Memuat antrean Job Request...', 'brand', 8);
    } else if (tabKey === 'mp-kontak-pro') {
      const tb = document.getElementById('mp-kontak-pro-tbody');
      if (tb) showTableLazyLoading(tb, 'Memuat data kontak personil...', 'brand', 8);
    } else if (tabKey === 'master-data') {
      const sec = state.masterActiveSection || 'units';
      if (sec === 'units') {
        const tb = document.getElementById('master-units-tbody');
        if (tb) showTableLazyLoading(tb, 'Memuat data master unit...', 'emerald', 8);
      } else if (sec === 'accounts') {
        const tb = document.getElementById('master-accounts-tbody');
        if (tb) showTableLazyLoading(tb, 'Memuat data akun pengguna...', 'brand', 8);
      } else if (sec === 'roster') {
        const tb = document.getElementById('master-roster-tbody');
        if (tb) showTableLazyLoading(tb, 'Memuat jadwal roster armada...', 'amber', 8);
      }
    } else if (tabKey === 'lt-unschedule') {
      const c = document.getElementById('lt-unschedule-table-container');
      if (c) showTableLazyLoading(c, 'Memuat job request Lubetruck...', 'emerald', 8);
    } else if (tabKey === 'wt-unschedule') {
      const c = document.getElementById('wt-unschedule-table-container');
      if (c) showTableLazyLoading(c, 'Memuat job request Water Truck...', 'cyan', 8);
    }
  } catch (e) {
    console.warn('[displayTabSkeletonPlaceholder Error]', e);
  }
}
window.displayTabSkeletonPlaceholder = displayTabSkeletonPlaceholder;

function triggerHaptic(pattern = 8, fromPointerDown = false) {
  const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();

  if (fromPointerDown) {
    // Cegah event ganda (pointerdown + touchstart) pada 1 ketukan yang sama (< 20ms)
    if (now - _lastRawHapticTime < 20) return;
    _lastPointerDownHapticTime = now;
    _lastRawHapticTime = now;
  } else {
    // Jika ketukan ini sudah digetarkan seketika saat jari menyentuh layar (pointerdown),
    // lewati getaran kedua saat onclick/navigateTab agar tidak double-vibrate
    if (now - _lastPointerDownHapticTime < 280) {
      _lastPointerDownHapticTime = 0;
      return;
    }
    // Cegah pemanggilan beruntun dari fungsi JS dalam 1 aksi yang sama (< 25ms)
    if (now - _lastRawHapticTime < 25) return;
    _lastRawHapticTime = now;
  }

  try {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator && typeof navigator.vibrate === 'function') {
      // Durasi 8ms: getaran mikro yang halus, ringan, dan langsung seirama saat klik cepat
      navigator.vibrate(pattern);
    }
  } catch (e) {
    // Abaikan bila browser membatasi izin getaran
  }
}
window.triggerHaptic = triggerHaptic;

function initMobileBottomNavHaptic() {
  const nav = document.getElementById('mobile-bottom-nav');
  if (nav && !nav._contextMenuGuarded) {
    nav._contextMenuGuarded = true;
    // Cegah getaran bawaan OS saat tombol bottom bar ditekan lama (di-rendam)
    nav.addEventListener('contextmenu', (e) => {
      if (e.target.closest('.mob-nav-btn')) {
        e.preventDefault();
      }
    });
  }

  if (window._mobileInstantHapticBound) return;
  window._mobileInstantHapticBound = true;

  // Trigger getaran seketika saat jari menyentuh tombol menu (0ms delay sebelum render DOM)
  const menuSelector = '.mob-nav-btn, .theme-toggle-btn, [id^="btn-lt-cat-"], [id^="btn-wt-cat-"], #tab-more [onclick], #modal-mobile-more button';
  const onTouchOrPointerDown = (e) => {
    if (!e || !e.target || typeof e.target.closest !== 'function') return;
    if (e.target.closest(menuSelector)) {
      triggerHaptic(8, true);
    }
  };

  if (typeof window !== 'undefined' && 'PointerEvent' in window) {
    document.addEventListener('pointerdown', onTouchOrPointerDown, { passive: true, capture: true });
  } else {
    document.addEventListener('touchstart', onTouchOrPointerDown, { passive: true, capture: true });
  }
}
window.initMobileBottomNavHaptic = initMobileBottomNavHaptic;
if (document.readyState !== 'loading') {
  initMobileBottomNavHaptic();
}

function navigateTab(tabKey) {
  triggerHaptic(8);
  if (typeof closeMobileFilterDrawer === 'function') {
    closeMobileFilterDrawer(true);
  }
  // Admin & Manpower diizinkan membuka tab Riwayat dan Kontak Pro

  // Handler khusus untuk navigasi langsung ke menu master
  let masterTargetSection = null;
  if (tabKey === 'master-units') {
    masterTargetSection = 'units';
    tabKey = 'master-data';
  } else if (tabKey === 'master-accounts') {
    masterTargetSection = 'accounts';
    tabKey = 'master-data';
  } else if (tabKey === 'master-roster') {
    masterTargetSection = 'roster';
    tabKey = 'master-data';
  }

  // Perlindungan hak akses role:
  // - Menu Job Request (job-requests / lt-unschedule / wt-unschedule) dihilangkan di SEMUA akses
  // - Form Order Lapangan dihilangkan di SEMUA akses; tab 'orders' (Penyelesaian Job) HANYA untuk Admin
  if (tabKey === 'job-requests' || tabKey === 'lt-unschedule' || tabKey === 'wt-unschedule') {
    tabKey = (state.currentUser?.role === 'user') ? 'profile' : (state.currentUser?.role === 'cmc' ? 'lt-schedule' : 'dashboard');
  }
  if (tabKey === 'orders' && !isAdminOrPlanner(state.currentUser?.role)) {
    tabKey = (state.currentUser?.role === 'user') ? 'profile' : (state.currentUser?.role === 'cmc' ? 'lt-schedule' : 'dashboard');
  }
  if (tabKey === 'master-data' && String(state.currentUser?.role || '').toLowerCase() !== 'admin') {
    if (typeof showToast === 'function') showToast('Akses Data Master hanya tersedia untuk Administrator.', 'warning');
    tabKey = (state.currentUser?.role === 'user') ? 'profile' : (state.currentUser?.role === 'cmc' ? 'lt-schedule' : 'dashboard');
  }
  if (['inspeksi', 'riwayat-inspeksi'].includes(tabKey) && !isAdminOrPlanner(state.currentUser?.role) && state.currentUser?.role !== 'gl') {
    tabKey = (state.currentUser?.role === 'user') ? 'profile' : (state.currentUser?.role === 'cmc' ? 'lt-schedule' : 'dashboard');
  }
  if (tabKey === 'pica-inspeksi' && !isAdminOrPlanner(state.currentUser?.role) && state.currentUser?.role !== 'gl' && state.currentUser?.role !== 'track') {
    tabKey = (state.currentUser?.role === 'user') ? 'profile' : (state.currentUser?.role === 'cmc' ? 'lt-schedule' : 'dashboard');
  }

  if (state.currentUser?.role === 'gl') {
    const glAllowedTabs = ['dashboard', 'lt-schedule', 'wt-schedule', 'inspeksi', 'completed', 'riwayat-inspeksi', 'air-cleaner-monitor', 'pica-inspeksi', 'pica', 'mp-kontak-pro', 'profile', 'more'];
    if (!glAllowedTabs.includes(tabKey)) {
      tabKey = 'dashboard';
    }
  } else if (state.currentUser?.role === 'user') {
    if (tabKey !== 'completed' && tabKey !== 'profile') {
      tabKey = 'profile';
    }
  } else if (state.currentUser?.role === 'cmc') {
    // Akun CMC HANYA diizinkan membuka Lubetruck, Water Truck, Riwayat Selesai, dan Profil
    if (tabKey !== 'lt-schedule' && tabKey !== 'wt-schedule' && tabKey !== 'completed' && tabKey !== 'profile') {
      tabKey = 'lt-schedule';
    }
  } else if (state.currentUser?.role === 'basecontrol' || state.currentUser?.role === 'track') {
    // Akun BSC dan Track TIDAK memiliki akses Job Request dan Form Order
    if (tabKey === 'job-requests' || tabKey === 'orders' || tabKey === 'master-data' || tabKey === 'mp-kontak-pro') {
      tabKey = 'dashboard';
    }
  } else if (state.currentUser?.role === 'mp_lt' || state.currentUser?.role === 'oilman') {
    // Oilman TIDAK memiliki akses ke Monitoring Ceklist Washing, Master Data, maupun Penyelesaian Job Admin
    if (tabKey === 'wash-checklist-monitor' || tabKey === 'master-data' || tabKey === 'orders') {
      tabKey = 'dashboard';
    }
  } else if (state.currentUser?.role === 'mp_wt' || state.currentUser?.role === 'washingman') {
    if (tabKey === 'master-data' || tabKey === 'orders') {
      tabKey = 'dashboard';
    }
  }

  const prevActiveTab = state.activeTab;
  const targetPane = document.getElementById(`tab-${tabKey}`);

  // Fast-path: jika user mengetuk ulang tab yang sudah terbuka (bukan pindah sub-section Master baru), lewati rebuild DOM
  if (prevActiveTab === tabKey && !masterTargetSection && targetPane && !targetPane.classList.contains('hidden')) {
    if (tabKey === 'air-cleaner-monitor' && (window._acRealtimeDirty || window._acNeedsFingerprintVerify) && typeof loadAirCleanerFromSupabase === 'function') {
      loadAirCleanerFromSupabase(Boolean(window._acRealtimeDirty));
    }
    return;
  }

  state.activeTab = tabKey;

  // O(1) Swap Pane: hanya sembunyikan pane lama & tampilkan pane baru (fallback penuh hanya saat pertama kali)
  if (_lastActiveTabPane && _lastActiveTabPane !== targetPane) {
    _lastActiveTabPane.classList.add('hidden');
  } else if (!_lastActiveTabPane) {
    document.querySelectorAll('.tab-pane').forEach(el => {
      if (el !== targetPane) el.classList.add('hidden');
    });
  }
  if (targetPane) {
    targetPane.classList.remove('hidden');
    _lastActiveTabPane = targetPane;
  }

  // Pastikan tombol logout di tab profil tampil untuk role user & CMC pada mode HP
  if (tabKey === 'profile') {
    const pBtn = document.getElementById('profile-card-logout-btn');
    if (pBtn && state.currentUser) {
      const r = state.currentUser.role;
      if (r === 'user' || r === 'cmc') {
        pBtn.classList.remove('hidden');
        pBtn.classList.add('flex');
      }
    }
  }

  // Update highlight latar belakang sidebar desktop & mobile bottom nav (O(1))
  updateSidebarActiveMenu(tabKey);
  updateMobileNav(tabKey);

  // Evaluasi apakah tab perlu dirender ulang atau bisa langsung tampil instan (0ms DOM retention)
  const alwaysLightRefreshTabs = ['orders', 'profile', 'more', 'master-data', 'inspeksi', 'riwayat-inspeksi', 'pica-inspeksi'];
  const hasExistingDom = hasTabDomContent(tabKey);
  const needsRender = alwaysLightRefreshTabs.includes(tabKey) || !hasExistingDom || isTabRenderDirty(tabKey);

  // HANYA tampilkan skeleton shimmer bila tab memang masih kosong / first-load (cegah destroy+rebuild DOM 2x & layar berkedip)
  if (!hasExistingDom) {
    displayTabSkeletonPlaceholder(tabKey);
  }

  // Perbarui Nama & Role di Header HANYA jika teks berubah (hindari reflow header setiap klik tab)
  const titleEl = document.getElementById('page-title');
  const desiredTitle = state.currentUser ? state.currentUser.nama : 'Admin Operasional';
  if (titleEl && titleEl.textContent !== desiredTitle) {
    titleEl.textContent = desiredTitle;
  }
  const roleBadgeText = document.getElementById('role-badge-text');
  if (roleBadgeText && state.currentUser) {
    const roleLabels = {
      admin: 'Administrasi',
      planner: 'Planner',
      gl: 'GL (Group Leader)',
      basecontrol: 'Base Control',
      cmc: 'CMC',
      track: 'Track',
      user: 'User',
      oilman: 'Oilman',
      washingman: 'Washingman',
      mp_lt: 'Oilman',
      mp_wt: 'Washingman'
    };
    const desiredRole = state.currentUser.jabatan || roleLabels[state.currentUser.role] || state.currentUser.role;
    if (roleBadgeText.textContent !== desiredRole) {
      roleBadgeText.textContent = desiredRole;
    }
  }

  if (tabKey === 'profile' && state.currentUser) {
    const u = state.currentUser;
    const profName = document.getElementById('profile-card-name');
    const profRole = document.getElementById('profile-card-role');
    const profNrp = document.getElementById('profile-card-nrp');
    if (profName) profName.textContent = (u.nama || 'PENGGUNA').toUpperCase();
    if (profRole) profRole.textContent = (u.jabatan || u.role || 'OPERASIONAL').toUpperCase();
    if (profNrp) profNrp.textContent = `NRP: ${u.nrp || 'ADMIN'}`;
  }

  // Perbarui status tampilan tombol hamburger header mobile
  updateMobileHamburgerVisibility(tabKey);

  // Sinkronisasi state ringan sebelum jadwalkan render tabel
  if (tabKey === 'lt-schedule') {
    const today = getEffectiveTodayString();
    const isOilman = (state.currentUser?.role === 'mp_lt' || state.currentUser?.role === 'oilman');
    const isTopUp = (state.lubetruckState?.activeCategory === 'topup');
    const tomorrow = (typeof getTomorrowDateStr === 'function') ? getTomorrowDateStr(today) : today;
    const targetDefaultDate = (isOilman && isTopUp) ? ((typeof getTopUpOilOilmanTargetDate === 'function') ? getTopUpOilOilmanTargetDate(today) : today) : today;

    const ltDate = document.getElementById('lt-filter-date');
    if (ltDate) {
      if (!ltDate.value || (isOilman && isTopUp && !state.lubetruckState?.hasManualDateFilter)) {
        ltDate.value = targetDefaultDate;
      }
      if (isOilman && isTopUp) ltDate.max = tomorrow;
      else if (isOilman) ltDate.max = today;
    }
    if (state.lubetruckState) {
      if (!state.lubetruckState.filterDate || (isOilman && isTopUp && !state.lubetruckState.hasManualDateFilter)) {
        state.lubetruckState.filterDate = targetDefaultDate;
      }
    }
    const ltCluster = document.getElementById('lt-filter-cluster');
    if (ltCluster && (!ltCluster.value || !state.lubetruckState?.hasManualClusterFilter)) {
      ltCluster.value = state.lubetruckState?.filterCluster || 'ALL';
    }
  } else if (tabKey === 'wt-schedule') {
    const today = getEffectiveTodayString();
    const wtDate = document.getElementById('wt-filter-date');
    if (wtDate && !wtDate.value) wtDate.value = today;
    if (state.watertruckState && !state.watertruckState.filterDate) state.watertruckState.filterDate = today;
    const wtCluster = document.getElementById('wt-filter-cluster');
    if (wtCluster && (!wtCluster.value || !state.watertruckState?.hasManualClusterFilter)) {
      wtCluster.value = state.watertruckState?.filterCluster || 'ALL';
    }
  } else if (tabKey === 'master-data') {
    if (masterTargetSection) state.masterActiveSection = masterTargetSection;
  } else if (tabKey === 'orders') {
    const orderDateInput = document.getElementById('order-tanggal');
    if (orderDateInput && !orderDateInput.value) {
      orderDateInput.value = getEffectiveTodayString();
    }
  } else if (tabKey === 'more') {
    renderFullMoreMenu();
  }

  // Batalkan antrean render tab sebelumnya jika user berpindah menu dengan sangat cepat
  if (_pendingNavRenderRaf) {
    cancelAnimationFrame(_pendingNavRenderRaf);
    _pendingNavRenderRaf = null;
  }
  if (_pendingNavRenderTimer) {
    clearTimeout(_pendingNavRenderTimer);
    _pendingNavRenderTimer = null;
  }

  // Helper sinkronisasi on-demand ringan untuk tab berbasis cloud (berjalan di background tanpa memblokir perpindahan menu)
  const triggerTabBackgroundSync = () => {
    if (tabKey === 'air-cleaner-monitor') {
      const needAcCheck = Boolean(
        window._acRealtimeDirty ||
        window._acNeedsFingerprintVerify ||
        !window._acSyncedThisSession ||
        !Array.isArray(state.airCleanerMonitor) ||
        state.airCleanerMonitor.length === 0
      );
      if (needAcCheck && typeof loadAirCleanerFromSupabase === 'function') {
        loadAirCleanerFromSupabase(Boolean(window._acRealtimeDirty));
      }
      const needAcRepCheck = Boolean(
        window._acRepRealtimeDirty ||
        window._acNeedsFingerprintVerify ||
        !window._hasLoadedAcReplacements ||
        !Array.isArray(state.airCleanerReplacements) ||
        state.airCleanerReplacements.length === 0
      );
      if (needAcRepCheck && typeof loadAirCleanerReplacementsFromSupabase === 'function') {
        loadAirCleanerReplacementsFromSupabase(Boolean(window._acRepRealtimeDirty));
      }
    } else if (tabKey === 'wash-checklist-monitor') {
      const wStart = state.washChecklistFilterStartDate || (typeof getEffectiveTodayString === 'function' ? getEffectiveTodayString() : new Date().toISOString().split('T')[0]);
      const wEnd = state.washChecklistFilterEndDate || wStart;
      const needWtHist = typeof window.isHistoryRangeCovered === 'function'
        ? !window.isHistoryRangeCovered(wStart, wEnd, 'wt')
        : !window._hasLoadedJobHistoryWt;
      const isWashRtHealthy = (typeof window.isWashChecklistRealtimeSubscribed === 'function')
        ? window.isWashChecklistRealtimeSubscribed()
        : false;
      const needWashChk = (typeof window._isWashChecklistRangeCovered === 'function'
        ? !window._isWashChecklistRangeCovered(wStart, wEnd)
        : (!Array.isArray(state.washingChecklists) || state.washingChecklists.length === 0)) || !isWashRtHealthy;
      if (needWtHist || needWashChk) {
        Promise.all([
          (needWtHist && typeof loadJobHistoryFromSupabase === 'function')
            ? loadJobHistoryFromSupabase(false, wStart, wEnd, { scope: 'wt' })
            : Promise.resolve(),
          (needWashChk && typeof loadWashingChecklistsFromSupabase === 'function')
            ? loadWashingChecklistsFromSupabase(false, wStart, wEnd)
            : Promise.resolve()
        ]).then(() => {
          if (state.activeTab === 'wash-checklist-monitor' && typeof renderWashChecklistMonitorTable === 'function') {
            renderWashChecklistMonitorTable();
            markTabRendered('wash-checklist-monitor');
          }
        }).catch(() => { });
      }
    } else if (tabKey === 'completed') {
      const today = (typeof getEffectiveTodayString === 'function') ? getEffectiveTodayString() : new Date().toISOString().split('T')[0];
      const compStartEl = document.getElementById('comp-filter-start-date');
      const compEndEl = document.getElementById('comp-filter-end-date');
      const curStart = compStartEl?.value || state.completedFilterStartDate || today;
      const curEnd = compEndEl?.value || state.completedFilterEndDate || curStart;
      const isCompHistCovered = (typeof window.isHistoryRangeCovered === 'function')
        ? window.isHistoryRangeCovered(curStart, curEnd)
        : Boolean(window._hasLoadedJobHistory);
      if (!isCompHistCovered && typeof loadJobHistoryFromSupabase === 'function') {
        loadJobHistoryFromSupabase(false, curStart, curEnd).then(() => {
          if (state.activeTab === 'completed') {
            renderCompletedTable();
            markTabRendered('completed');
          }
        }).catch(() => { });
      }
    } else if (tabKey === 'pica') {
      if (!window._hasLoadedPica && typeof loadPicaFromSupabase === 'function') {
        loadPicaFromSupabase();
      }
    } else if (tabKey === 'mp-kontak-pro') {
      if ((!Array.isArray(state.masterOperators) || state.masterOperators.length === 0) && typeof syncMasterOperatorsFromSupabase === 'function') {
        syncMasterOperatorsFromSupabase(false);
      }
    }
  };

  // FAST PATH: Jika DOM tab masih segar (data & filter belum berubah), tampilkan 100% instan tanpa rebuild berat!
  if (!needsRender) {
    if (tabKey === 'completed' && typeof syncCompletedTableMobileHeight === 'function') {
      requestAnimationFrame(syncCompletedTableMobileHeight);
    } else if (tabKey === 'air-cleaner-monitor' && typeof syncAcReplaceTableHeight === 'function') {
      requestAnimationFrame(syncAcReplaceTableHeight);
    }
    triggerTabBackgroundSync();
    return;
  }

  const runTabSubRenderer = () => {
    _pendingNavRenderRaf = null;
    _pendingNavRenderTimer = null;
    if (state.activeTab !== tabKey) return;
    if (tabKey === 'dashboard') {
      const curRole = String(state.currentUser?.role || '').toLowerCase();
      const canUseInspeksiDash = ['admin', 'planner', 'gl', 'group_leader'].includes(curRole);
      if (canUseInspeksiDash && state.activeDashboardSubtab === 'inspeksi') {
        if (typeof switchDashboardSubtab === 'function') {
          switchDashboardSubtab('inspeksi');
        }
      } else {
        const isExecDash = (typeof isExecutiveDashboardRole === 'function')
          ? isExecutiveDashboardRole(state.currentUser?.role)
          : ['admin', 'planner', 'basecontrol', 'base_control', 'bsc', 'track', 'tim_track', 'gl', 'group_leader'].includes(curRole);
        if (isExecDash) {
          refreshDashboardData();
        } else {
          renderManpowerDashboard();
        }
      }
    } else if (tabKey === 'lt-schedule') {
      renderLtScheduleTable();
    } else if (tabKey === 'lt-unschedule') {
      renderLtUnscheduleTable();
    } else if (tabKey === 'wt-schedule') {
      renderWtScheduleTable();
    } else if (tabKey === 'wt-unschedule') {
      renderWtUnscheduleTable();
    } else if (tabKey === 'job-requests') {
      renderAdminJobRequests();
    } else if (tabKey === 'master-data') {
      switchMasterSection(state.masterActiveSection || 'roster');
    } else if (tabKey === 'completed') {
      const mainEl = document.querySelector('main');
      if (mainEl) mainEl.scrollTop = 0;
      const today = (typeof getEffectiveTodayString === 'function') ? getEffectiveTodayString() : new Date().toISOString().split('T')[0];
      const compStartEl = document.getElementById('comp-filter-start-date');
      const compEndEl = document.getElementById('comp-filter-end-date');
      if (compStartEl && !compStartEl.value) {
        compStartEl.value = state.completedFilterStartDate || today;
        state.completedFilterStartDate = compStartEl.value;
      }
      if (compEndEl && !compEndEl.value) {
        compEndEl.value = state.completedFilterEndDate || compStartEl?.value || today;
        state.completedFilterEndDate = compEndEl.value;
      }
      renderCompletedTable();
      if (typeof syncCompletedTableMobileHeight === 'function') {
        requestAnimationFrame(syncCompletedTableMobileHeight);
      }
    } else if (tabKey === 'mp-kontak-pro') {
      renderMpKontakProTable();
    } else if (tabKey === 'pica') {
      renderPicaTable();
    } else if (tabKey === 'air-cleaner-monitor') {
      if (state.airCleanerCategoryTab === 'replace') {
        const mainEl = document.querySelector('main');
        if (mainEl) mainEl.scrollTop = 0;
        renderAirCleanerReplacementsTable();
      } else {
        renderAirCleanerMonitorTable();
      }
    } else if (tabKey === 'wash-checklist-monitor') {
      if (typeof initWashChecklistModule === 'function') initWashChecklistModule();
      if (typeof renderWashChecklistTab === 'function') {
        renderWashChecklistTab();
      }
    } else if (tabKey === 'orders') {
      if (typeof populateOrderUnitsDatalist === 'function') populateOrderUnitsDatalist();
      if (typeof initOrderSubtabView === 'function') initOrderSubtabView();
    } else if (['inspeksi', 'riwayat-inspeksi', 'pica-inspeksi'].includes(tabKey)) {
      if (typeof window.onNavigateInspeksiTab === 'function') window.onNavigateInspeksiTab(tabKey);
    }
    const isStillZeroLoading = (tabKey === 'dashboard') && (window._dashboardRenderedInZeroLoading || window._mpDashboardRenderedInZeroLoading);
    if (!isStillZeroLoading) {
      markTabRendered(tabKey);
    }
    triggerTabBackgroundSync();

    // Inisialisasi tombol silang pencarian HANYA 1x pada pane tab aktif (bukan scan seluruh document setiap pindah menu)
    try {
      if (targetPane && !targetPane._searchClearInited && typeof initSearchClearButtons === 'function') {
        initSearchClearButtons(targetPane);
      }
    } catch (eNavClear) { }
  };

  // Jadwalkan render mulus dengan double-rAF agar browser menyelesaikan paint perpindahan tab & highlight menu dulu (0ms tap feel)
  if (typeof requestAnimationFrame === 'function') {
    _pendingNavRenderRaf = requestAnimationFrame(() => {
      if (state.activeTab !== tabKey) {
        _pendingNavRenderRaf = null;
        return;
      }
      _pendingNavRenderRaf = requestAnimationFrame(runTabSubRenderer);
    });
  } else {
    _pendingNavRenderTimer = setTimeout(runTabSubRenderer, 16);
  }
}

let _lastActiveMobNavBtn = null;
function updateMobileNav(tabKey) {
  let targetBtnId = null;
  let activeColorClass = 'text-slate-900';

  if (tabKey === 'dashboard') {
    targetBtnId = 'mob-nav-dashboard';
    activeColorClass = 'text-slate-900';
  } else if (tabKey === 'lt-schedule') {
    const r = state.currentUser?.role;
    if (r === 'gl' || r === 'group_leader') {
      targetBtnId = 'mob-nav-admin-more';
      activeColorClass = 'text-[#78350f]';
    } else if (isAdminOrPlanner(r) || r === 'basecontrol' || r === 'track' || r === 'cmc') {
      targetBtnId = 'mob-nav-lt';
      activeColorClass = 'text-[#78350f]';
    } else {
      targetBtnId = 'mob-nav-mp-sched';
      activeColorClass = 'text-emerald-700';
    }
  } else if (tabKey === 'wt-schedule') {
    const r = state.currentUser?.role;
    if (r === 'gl' || r === 'group_leader') {
      targetBtnId = 'mob-nav-admin-more';
      activeColorClass = 'text-blue-600';
    } else if (isAdminOrPlanner(r) || r === 'basecontrol' || r === 'track' || r === 'cmc') {
      targetBtnId = 'mob-nav-wt';
      activeColorClass = 'text-blue-600';
    } else {
      targetBtnId = 'mob-nav-mp-sched';
      activeColorClass = 'text-emerald-700';
    }
  } else if (tabKey === 'job-requests') {
    if (isAdminOrPlanner(state.currentUser?.role) || state.currentUser?.role === 'basecontrol' || state.currentUser?.role === 'track') {
      targetBtnId = 'mob-nav-admin-more';
      activeColorClass = 'text-amber-600';
    } else {
      targetBtnId = 'mob-nav-jobreq';
      activeColorClass = 'text-amber-600';
    }
  } else if (tabKey === 'lt-unschedule' || tabKey === 'wt-unschedule') {
    targetBtnId = 'mob-nav-mp-unsched';
    activeColorClass = 'text-amber-600';
  } else if (tabKey === 'completed') {
    const r = state.currentUser?.role;
    targetBtnId = (r === 'gl' || r === 'group_leader') ? 'mob-nav-admin-more' : 'mob-nav-mp-comp';
    activeColorClass = 'text-emerald-700';
  } else if (tabKey === 'air-cleaner-monitor') {
    const isTrackOrBc = (state.currentUser?.role === 'track' || state.currentUser?.role === 'basecontrol' || state.currentUser?.role === 'base_control');
    if (isTrackOrBc) {
      targetBtnId = 'mob-nav-aircleaner';
      activeColorClass = 'text-teal-600';
    } else if (isAdminOrPlanner(state.currentUser?.role) || state.currentUser?.role === 'gl') {
      targetBtnId = 'mob-nav-admin-more';
      activeColorClass = 'text-purple-600';
    } else {
      targetBtnId = 'mob-nav-mp-more';
      activeColorClass = 'text-emerald-700';
    }
  } else if (tabKey === 'inspeksi') {
    const r = state.currentUser?.role;
    if (r === 'gl' || r === 'group_leader') {
      targetBtnId = 'mob-nav-inspeksi';
      activeColorClass = 'text-emerald-700';
    } else {
      targetBtnId = 'mob-nav-admin-more';
      activeColorClass = 'text-emerald-700';
    }
  } else if (tabKey === 'riwayat-inspeksi') {
    const r = state.currentUser?.role;
    if (r === 'gl' || r === 'group_leader') {
      targetBtnId = 'mob-nav-riwayat-inspeksi';
      activeColorClass = 'text-indigo-600';
    } else {
      targetBtnId = 'mob-nav-admin-more';
      activeColorClass = 'text-indigo-600';
    }
  } else if (tabKey === 'pica-inspeksi') {
    const r = state.currentUser?.role;
    if (r === 'gl' || r === 'group_leader') {
      targetBtnId = 'mob-nav-pica-inspeksi';
      activeColorClass = 'text-rose-600';
    } else {
      targetBtnId = 'mob-nav-admin-more';
      activeColorClass = 'text-rose-600';
    }
  } else if (tabKey === 'mp-kontak-pro' || tabKey === 'more') {
    if (isAdminOrPlanner(state.currentUser?.role) || state.currentUser?.role === 'gl' || state.currentUser?.role === 'basecontrol' || state.currentUser?.role === 'base_control' || state.currentUser?.role === 'track') {
      targetBtnId = 'mob-nav-admin-more';
      activeColorClass = 'text-slate-900';
    } else {
      targetBtnId = 'mob-nav-mp-more';
      activeColorClass = 'text-emerald-700';
    }
  } else if (tabKey === 'profile' || tabKey === 'orders' || tabKey === 'pica' || tabKey === 'master-data') {
    const curRole = state.currentUser?.role;
    const isMpUser = (curRole === 'mp_lt' || curRole === 'mp_wt' || curRole === 'oilman' || curRole === 'washingman');
    if (tabKey === 'orders') {
      targetBtnId = 'mob-nav-order';
      activeColorClass = 'text-emerald-700';
    } else if (tabKey === 'profile') {
      targetBtnId = (curRole === 'cmc' || curRole === 'user') ? 'mob-nav-profile' : (isMpUser ? 'mob-nav-mp-more' : 'mob-nav-admin-more');
      activeColorClass = (curRole === 'cmc' || curRole === 'user') ? 'text-blue-600' : 'text-slate-900';
    } else if (isAdminOrPlanner(curRole) || curRole === 'gl') {
      targetBtnId = 'mob-nav-admin-more';
      activeColorClass = 'text-purple-600';
    } else {
      targetBtnId = isMpUser ? 'mob-nav-mp-more' : 'mob-nav-admin-more';
      activeColorClass = 'text-slate-900';
    }
  }

  const resetBtn = (btn) => {
    btn.classList.remove(
      'mob-nav-pop',
      'text-slate-900', 'text-emerald-700', 'text-amber-600', 'text-rose-600', 'text-purple-600', 'text-indigo-600',
      'text-[#78350f]', 'text-blue-600', 'text-teal-600', 'font-bold'
    );
    btn.classList.add('text-slate-400');
    const dot = btn.querySelector('.mob-dot');
    if (dot) dot.classList.add('opacity-0');
  };

  if (_lastActiveMobNavBtn) {
    resetBtn(_lastActiveMobNavBtn);
  } else {
    document.querySelectorAll('.mob-nav-btn').forEach(resetBtn);
  }

  if (targetBtnId) {
    const activeBtn = document.getElementById(targetBtnId);
    if (activeBtn) {
      activeBtn.classList.remove('text-slate-400');
      activeBtn.classList.add(activeColorClass, 'font-bold', 'mob-nav-pop');
      const dot = activeBtn.querySelector('.mob-dot');
      if (dot) dot.classList.remove('opacity-0');
      _lastActiveMobNavBtn = activeBtn;
      return;
    }
  }
  _lastActiveMobNavBtn = null;
}

function toggleMobileMoreMenu(show = true) {
  const modal = document.getElementById('modal-mobile-more');
  if (!modal) return;
  if (show) {
    const isGl = (state.currentUser?.role === 'gl' || state.currentUser?.role === 'group_leader');
    const isMp = (state.currentUser?.role === 'mp_lt' || state.currentUser?.role === 'mp_wt' || state.currentUser?.role === 'oilman' || state.currentUser?.role === 'washingman');
    const isOilman = (state.currentUser?.role === 'mp_lt' || state.currentUser?.role === 'oilman');

    const adminContainer = document.getElementById('more-modal-admin');
    const glContainer = document.getElementById('more-modal-gl');
    const mpContainer = document.getElementById('more-modal-mp');
    const mpFlowMeterLink = document.getElementById('more-mp-flowmeter');
    const mpWashChecklist = document.getElementById('more-mp-wash-checklist');
    const isWashingman = (state.currentUser?.role === 'mp_wt' || state.currentUser?.role === 'washingman' || state.currentUser?.nrp === 'wm');

    if (isGl) {
      if (adminContainer) adminContainer.classList.add('hidden');
      if (glContainer) glContainer.classList.remove('hidden');
      if (mpContainer) mpContainer.classList.add('hidden');
    } else if (isMp) {
      if (adminContainer) adminContainer.classList.add('hidden');
      if (glContainer) glContainer.classList.add('hidden');
      if (mpContainer) mpContainer.classList.remove('hidden');

      // Flow meter HANYA ADA di MP Oilman, MP Washingman TIDAK ADA:
      if (mpFlowMeterLink) {
        if (isOilman) {
          mpFlowMeterLink.classList.remove('hidden');
        } else {
          mpFlowMeterLink.classList.add('hidden');
        }
      }
      if (mpWashChecklist) {
        if (isWashingman) mpWashChecklist.classList.remove('hidden');
        else mpWashChecklist.classList.add('hidden');
      }
    } else {
      // Admin / Planner / Track / BC
      if (adminContainer) adminContainer.classList.remove('hidden');
      if (glContainer) glContainer.classList.add('hidden');
      if (mpContainer) mpContainer.classList.add('hidden');
      const modalMasterBtn = document.getElementById('more-modal-admin-master');
      if (modalMasterBtn) {
        if (state.currentUser?.role === 'admin') modalMasterBtn.classList.remove('hidden');
        else modalMasterBtn.classList.add('hidden');
      }
      const modalPicaInspBtn = document.getElementById('more-modal-admin-pica-inspeksi');
      if (modalPicaInspBtn) {
        const showPicaInsp = isAdminOrPlanner(state.currentUser?.role) || state.currentUser?.role === 'track';
        modalPicaInspBtn.classList.toggle('hidden', !showPicaInsp);
      }
      const modalInspBtn = document.getElementById('more-modal-admin-inspeksi');
      const modalRiwInspBtn = document.getElementById('more-modal-admin-riwayat-inspeksi');
      const showInspBtns = isAdminOrPlanner(state.currentUser?.role);
      if (modalInspBtn) modalInspBtn.classList.toggle('hidden', !showInspBtns);
      if (modalRiwInspBtn) modalRiwInspBtn.classList.toggle('hidden', !showInspBtns);
    }

    modal.classList.remove('hidden');
    modal.style.display = 'flex';
  } else {
    modal.classList.add('hidden');
    modal.style.display = 'none';
  }
}

function selectMoreMenuTab(tabKey) {
  toggleMobileMoreMenu(false);
  navigateTab(tabKey);
}

function toggleModal(modalId, show = true) {
  const modal = document.getElementById(modalId);
  if (!modal) return;
  if (show) {
    modal.classList.remove('hidden');
    modal.style.display = 'flex';
  } else {
    modal.classList.add('hidden');
    modal.style.display = 'none';
    if (modalId === 'modal-job-detail') {
      state.currentDetailJobId = null;
    }
    if (modalId === 'modal-profile-settings') {
      if (typeof activeConfirmedFontStep !== 'undefined' && typeof pendingFontStep !== 'undefined') {
        if (pendingFontStep !== activeConfirmedFontStep) {
          applyFontStep(activeConfirmedFontStep);
          pendingFontStep = activeConfirmedFontStep;
        }
      }
    }
  }
}

function closeJobDetailModal(e) {
  if (e) {
    if (typeof e.stopPropagation === 'function') e.stopPropagation();
    if (typeof e.preventDefault === 'function') e.preventDefault();
  }
  if (typeof exitDetailJobEditMode === 'function') {
    exitDetailJobEditMode(false);
  }
  state.currentDetailJobId = null;
  toggleModal('modal-job-detail', false);
}
window.closeJobDetailModal = closeJobDetailModal;

// ============================================================================
// MODUL POP-UP INFORMASI (OILMAN & WASHINGMAN) + DATA MASTER ADMIN
// ============================================================================
const SCHEDULE_INFO_STORAGE_KEY = 'SE_SCHEDULE_INFO_NOTES';
const DEFAULT_SCHEDULE_INFO_NOTES = {
  oilman: {
    role_key: 'oilman',
    title: 'Informasi',
    content: [
      'INFO JADWAL SCHEDULE UNIT TRACK BIG DIGGER',
      '',
      '🔹 UNIT OB BIG DIGGER',
      '• Shift 1: 12:00–13:00 (Restime) | 16:00–16:12 (Sholat Ashar)',
      '• Shift 2: 20:00–20:12 (Sholat Isya) | 00:00–01:00 (Restime)',
      '',
      '🔹 UNIT COAL BIG DIGGER',
      '• Shift 1: 06:25–06:44 (Bareng WT Coal) | 12:00–13:00 (Restime) | 16:00–16:12 (Sholat Ashar)',
      '• Shift 2: 20:00–20:12 (Sholat Isya) | 00:00–01:00 (Restime)',
      '',
      '🔹 UNIT DRILLING',
      '• Shift 1: 06:00–07:00 | 16:00–16:12 (Sholat Ashar)'
    ].join('\n'),
    is_active: true,
    updated_by: null,
    updated_at: null
  },
  washingman: {
    role_key: 'washingman',
    title: 'Informasi',
    content: [
      'INFO JADWAL SCHEDULE WASHING UNIT COAL',
      '',
      '🔹 SHIFT 1',
      '• 06.25–06.44 : Utamakan unit 2000, 1250, 800',
      '• 08.00–09.00 : Sisa unit coal yang belum dicuci saat HSCS',
      '• 11.55–12.10 : Pencucian opportunity',
      '• 12.55–14.00 : Pencucian kedua',
      '• 16.00–16.12 : Spare waktu (sisa pencucian kedua)',
      '',
      '🔹 SHIFT 2',
      '• 18.25–18.44 : Utamakan unit 2000, 1250, 800',
      '• 20.00–21.00 : Sisa unit coal yang belum dicuci saat HSCS',
      '• 01.00–02.00 : Pencucian kedua'
    ].join('\n'),
    is_active: true,
    updated_by: null,
    updated_at: null
  }
};

function _cloneDefaultScheduleInfoNotes() {
  return {
    oilman: { ...DEFAULT_SCHEDULE_INFO_NOTES.oilman },
    washingman: { ...DEFAULT_SCHEDULE_INFO_NOTES.washingman }
  };
}

function _normalizeLegacyScheduleInfoContent(title, content) {
  const cleanTitle = String(title || '').trim();
  const cleanContent = String(content || '').trim();
  if (!cleanContent) return cleanTitle;
  if (!cleanTitle || cleanTitle.toLowerCase() === 'informasi') return cleanContent;
  if (cleanContent.toLowerCase().includes(cleanTitle.toLowerCase())) return cleanContent;
  return `${cleanTitle}\n\n${cleanContent}`;
}

function getScheduleInfoNotesStore() {
  if (!state.scheduleInfoNotes) {
    const base = _cloneDefaultScheduleInfoNotes();
    try {
      const raw = (typeof safeStorage !== 'undefined') ? safeStorage.getItem(SCHEDULE_INFO_STORAGE_KEY) : null;
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          ['oilman', 'washingman'].forEach(rk => {
            if (parsed[rk] && typeof parsed[rk] === 'object') {
              const mergedContent = (parsed[rk].content !== undefined && parsed[rk].content !== null)
                ? _normalizeLegacyScheduleInfoContent(parsed[rk].title, parsed[rk].content)
                : base[rk].content;
              base[rk] = {
                ...base[rk],
                ...parsed[rk],
                role_key: rk,
                title: 'Informasi',
                content: mergedContent,
                is_active: parsed[rk].is_active !== undefined ? Boolean(parsed[rk].is_active) : true
              };
            }
          });
        }
      }
    } catch (e) { }
    state.scheduleInfoNotes = base;
  }
  return state.scheduleInfoNotes;
}

function persistScheduleInfoNotesToLocal() {
  try {
    if (typeof safeStorage !== 'undefined' && state.scheduleInfoNotes) {
      safeStorage.setItem(SCHEDULE_INFO_STORAGE_KEY, JSON.stringify(state.scheduleInfoNotes));
    }
  } catch (e) { }
}

function resolveScheduleInfoRoleKey(user) {
  const r = String(user?.role || '').toLowerCase().trim();
  if (r === 'oilman' || r === 'mp_lt') return 'oilman';
  if (r === 'washingman' || r === 'mp_wt') return 'washingman';
  const j = String(user?.jabatan || '').toLowerCase();
  if (j.includes('wash') || j.includes('cuci')) return 'washingman';
  if (j.includes('oil') || j.includes('lube')) return 'oilman';
  return null;
}

function _escapeSchedInfoHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatScheduleInfoContentHtml(rawContent) {
  const lines = String(rawContent || '').replace(/\r\n/g, '\n').split('\n');
  const trimmedAll = lines.join('').trim();
  if (!trimmedAll) {
    return '<p class="mp-sched-info-line text-[13px] text-slate-400">Belum ada informasi.</p>';
  }

  const htmlParts = [];
  let prevWasBlank = false;
  lines.forEach((rawLine, idx) => {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      if (htmlParts.length > 0 && !prevWasBlank) {
        htmlParts.push('<div class="h-3"></div>');
        prevWasBlank = true;
      }
      return;
    }
    prevWasBlank = false;

    const isSectionHeading = /^🔹|^🔸|^📌|^▶|^▪/.test(trimmed) ||
      (idx === 0 && trimmed === trimmed.toUpperCase() && /[A-Z]/.test(trimmed) && trimmed.length <= 80 && !/^[•\-*]/.test(trimmed));

    if (isSectionHeading) {
      const cleanHeading = trimmed.replace(/^[🔹🔸📌▶▪]+\s*/, '').trim();
      htmlParts.push(
        `<p class="mp-sched-info-heading text-[13px] font-semibold text-slate-800 leading-snug mb-1">${_escapeSchedInfoHtml(cleanHeading)}</p>`
      );
      return;
    }

    const isBullet = /^[•\-*]\s*/.test(trimmed);
    if (isBullet) {
      const cleanItem = trimmed.replace(/^[•\-*]\s*/, '').trim();
      htmlParts.push(
        `<div class="mp-sched-info-line flex items-start gap-2 text-[13px] text-slate-500 leading-[1.6] mb-0.5"><span class="select-none text-slate-400">•</span><span class="flex-1 break-words">${_escapeSchedInfoHtml(cleanItem)}</span></div>`
      );
      return;
    }

    htmlParts.push(
      `<p class="mp-sched-info-line text-[13px] text-slate-500 leading-[1.6] mb-1 break-words">${_escapeSchedInfoHtml(trimmed)}</p>`
    );
  });

  return htmlParts.join('');
}

function renderMpScheduleInfoModalContent(roleKey, overrideData = null) {
  const store = getScheduleInfoNotesStore();
  const targetRole = (roleKey === 'washingman') ? 'washingman' : 'oilman';
  const note = overrideData || store[targetRole] || DEFAULT_SCHEDULE_INFO_NOTES[targetRole];
  const isWash = (targetRole === 'washingman');

  const modalEl = document.getElementById('modal-mp-schedule-info');
  const titleEl = document.getElementById('mp-sched-info-title');
  const bodyEl = document.getElementById('mp-sched-info-body');
  const okBtn = document.getElementById('btn-mp-sched-info-understand');

  if (modalEl) {
    modalEl.dataset.activeRoleKey = targetRole;
    modalEl.classList.toggle('theme-washingman', isWash);
  }
  if (titleEl) {
    titleEl.textContent = 'Informasi';
  }
  if (bodyEl) {
    bodyEl.innerHTML = formatScheduleInfoContentHtml(note.content || '');
  }
  if (okBtn) {
    okBtn.className = isWash
      ? 'w-full py-2.5 px-4 rounded-xl bg-cyan-600 hover:bg-cyan-700 active:scale-[0.98] text-white font-semibold text-sm transition cursor-pointer'
      : 'w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] text-white font-semibold text-sm transition cursor-pointer';
  }
}

function openMpScheduleInfoModal(roleKeyOverride = null, overrideData = null) {
  const roleKey = roleKeyOverride || resolveScheduleInfoRoleKey(state.currentUser);
  if (!roleKey) return;
  renderMpScheduleInfoModalContent(roleKey, overrideData);
  if (typeof triggerHaptic === 'function') triggerHaptic(8);
  toggleModal('modal-mp-schedule-info', true);
  // Jika dibuka normal oleh Oilman/Washingman (bukan pratinjau draft), cek update terbaru dari Supabase di background
  if (!overrideData && state.supabaseClient && typeof loadScheduleInfoFromSupabase === 'function') {
    loadScheduleInfoFromSupabase(false);
  }
}
window.openMpScheduleInfoModal = openMpScheduleInfoModal;

function closeMpScheduleInfoModal() {
  if (typeof triggerHaptic === 'function') triggerHaptic(8);
  toggleModal('modal-mp-schedule-info', false);
}
window.closeMpScheduleInfoModal = closeMpScheduleInfoModal;

function updateMpScheduleInfoBookButtonTheme(user) {
  const btn = document.getElementById('btn-mp-schedule-info-book');
  if (!btn) return;
  const roleKey = resolveScheduleInfoRoleKey(user || state.currentUser);
  if (!roleKey) {
    btn.classList.add('hidden');
    btn.classList.remove('flex');
    return;
  }
  btn.classList.remove('hidden');
  btn.classList.add('flex');
  if (roleKey === 'washingman') {
    btn.className = 'absolute top-3.5 left-3.5 z-20 w-9 h-9 rounded-full bg-cyan-600/95 hover:bg-cyan-700 text-white flex items-center justify-center cursor-pointer shadow-md transition active:scale-95 border-2 border-white/80';
    btn.title = 'Informasi Washingman';
  } else {
    btn.className = 'absolute top-3.5 left-3.5 z-20 w-9 h-9 rounded-full bg-emerald-600/95 hover:bg-emerald-700 text-white flex items-center justify-center cursor-pointer shadow-md transition active:scale-95 border-2 border-white/80';
    btn.title = 'Informasi Oilman';
  }
}

function maybeAutoShowMpScheduleInfoModal(user) {
  const targetUser = user || state.currentUser;
  updateMpScheduleInfoBookButtonTheme(targetUser);
  const roleKey = resolveScheduleInfoRoleKey(targetUser);
  if (!roleKey) return;

  const sessionKey = `${String(targetUser?.nrp || targetUser?.nama || roleKey)}_${roleKey}`;
  if (window._mpScheduleInfoShownForSessionKey === sessionKey) return;

  const store = getScheduleInfoNotesStore();
  const note = store[roleKey] || DEFAULT_SCHEDULE_INFO_NOTES[roleKey];
  if (note && note.is_active === false) return;

  window._mpScheduleInfoShownForSessionKey = sessionKey;

  const triggerOpen = () => {
    if (!state.currentUser || resolveScheduleInfoRoleKey(state.currentUser) !== roleKey) return;
    const latestNote = getScheduleInfoNotesStore()[roleKey] || DEFAULT_SCHEDULE_INFO_NOTES[roleKey];
    if (latestNote && latestNote.is_active === false) return;
    openMpScheduleInfoModal(roleKey);
  };

  // Tunggu splash screen selesai jika aplikasi baru saja dibuka agar pop-up tampil mulus
  const splashEl = document.getElementById('app-splash-screen');
  const isSplashVisible = splashEl && splashEl.style.display !== 'none' && !splashEl.classList.contains('hidden');
  if (!isSplashVisible) {
    setTimeout(triggerOpen, 320);
    return;
  }

  let waitedMs = 0;
  const pollSplash = setInterval(() => {
    waitedMs += 200;
    const sp = document.getElementById('app-splash-screen');
    const stillShown = sp && sp.style.display !== 'none' && !sp.classList.contains('hidden');
    if (!stillShown || waitedMs >= 3600) {
      clearInterval(pollSplash);
      setTimeout(triggerOpen, 180);
    }
  }, 200);
}
window.maybeAutoShowMpScheduleInfoModal = maybeAutoShowMpScheduleInfoModal;

function renderMasterScheduleInfoEditor() {
  const store = getScheduleInfoNotesStore();
  ['oilman', 'washingman'].forEach(rk => {
    const note = store[rk] || DEFAULT_SCHEDULE_INFO_NOTES[rk];
    const contentInp = document.getElementById(`master-sched-info-${rk}-content`);
    const activeChk = document.getElementById(`master-sched-info-${rk}-active`);

    if (contentInp) contentInp.value = note.content || '';
    if (activeChk) activeChk.checked = (note.is_active !== false);
  });
}
window.renderMasterScheduleInfoEditor = renderMasterScheduleInfoEditor;

function previewScheduleInfoDraft(roleKey) {
  const rk = (roleKey === 'washingman') ? 'washingman' : 'oilman';
  const contentVal = (document.getElementById(`master-sched-info-${rk}-content`)?.value || '').trim();
  openMpScheduleInfoModal(rk, {
    role_key: rk,
    title: 'Informasi',
    content: contentVal
  });
}
window.previewScheduleInfoDraft = previewScheduleInfoDraft;

function resetScheduleInfoDraftToDefault(roleKey) {
  const rk = (roleKey === 'washingman') ? 'washingman' : 'oilman';
  const def = DEFAULT_SCHEDULE_INFO_NOTES[rk];
  const contentInp = document.getElementById(`master-sched-info-${rk}-content`);
  const activeChk = document.getElementById(`master-sched-info-${rk}-active`);
  if (contentInp) contentInp.value = def.content;
  if (activeChk) activeChk.checked = true;
  showToast(`Isi ${rk === 'oilman' ? 'Oilman' : 'Washingman'} dikembalikan ke default. Klik Simpan untuk menerapkan.`, 'info');
}
window.resetScheduleInfoDraftToDefault = resetScheduleInfoDraftToDefault;

function _applyScheduleInfoRows(rows) {
  if (!Array.isArray(rows) || rows.length === 0) return false;
  const store = getScheduleInfoNotesStore();
  let changed = false;
  rows.forEach(row => {
    if (!row || !row.role_key) return;
    const rk = String(row.role_key).toLowerCase().trim();
    if (rk !== 'oilman' && rk !== 'washingman') return;
    const mergedContent = (row.content !== undefined && row.content !== null)
      ? _normalizeLegacyScheduleInfoContent(row.title, row.content)
      : DEFAULT_SCHEDULE_INFO_NOTES[rk].content;
    store[rk] = {
      role_key: rk,
      title: 'Informasi',
      content: mergedContent,
      is_active: row.is_active !== undefined ? Boolean(row.is_active) : true,
      updated_by: row.updated_by || null,
      updated_at: row.updated_at || null
    };
    changed = true;
  });
  if (changed) {
    persistScheduleInfoNotesToLocal();
    // Jika modal pop-up sedang terbuka untuk role terkait, langsung perbarui tampilannya
    const modalEl = document.getElementById('modal-mp-schedule-info');
    if (modalEl && !modalEl.classList.contains('hidden') && modalEl.style.display !== 'none') {
      const activeRoleKey = modalEl.dataset.activeRoleKey;
      if (activeRoleKey === 'oilman' || activeRoleKey === 'washingman') {
        renderMpScheduleInfoModalContent(activeRoleKey);
      }
    }
    // Jika Admin sedang membuka editor Data Master -> Info Jadwal, sinkronkan form
    if (state.activeTab === 'master-data' && state.masterActiveSection === 'schedule-info') {
      renderMasterScheduleInfoEditor();
    }
  }
  return changed;
}

async function loadScheduleInfoFromSupabase(showFeedback = false) {
  getScheduleInfoNotesStore();
  if (!state.supabaseClient) {
    return false;
  }
  const now = Date.now();
  const SCHED_INFO_TTL_MS = 4 * 60 * 60 * 1000; // 4 jam TTL (perubahan tetap masuk instan via Realtime)
  const savedTs = Number(safeStorage.getItem('SE_SCHED_INFO_LAST_TS') || 0);
  const hasLocalNotes = Boolean(state.scheduleInfoNotes && (state.scheduleInfoNotes.oilman || state.scheduleInfoNotes.washingman));
  if (!showFeedback && hasLocalNotes && ((window._lastScheduleInfoFetchAt && (now - window._lastScheduleInfoFetchAt) < 15000) || (savedTs > 0 && (now - savedTs) < SCHED_INFO_TTL_MS))) {
    return true;
  }
  window._lastScheduleInfoFetchAt = now;

  try {
    const { data, error } = await state.supabaseClient
      .from('schedule_info_notes')
      .select('role_key, title, content, is_active, updated_by, updated_at');
    if (error) {
      if (error.code === '42P01' || error.code === 'PGRST205') {
        console.warn('[ScheduleInfo] Tabel schedule_info_notes belum dibuat di Supabase, memakai default lokal.');
      } else {
        console.warn('[ScheduleInfo] Gagal memuat dari Supabase:', error.message);
      }
      return false;
    }
    try { safeStorage.setItem('SE_SCHED_INFO_LAST_TS', String(Date.now())); } catch (eTs) { }
    if (Array.isArray(data) && data.length > 0) {
      _applyScheduleInfoRows(data);
    } else if (state.activeTab === 'master-data' && state.masterActiveSection === 'schedule-info') {
      renderMasterScheduleInfoEditor();
    }
    return true;
  } catch (err) {
    console.warn('[ScheduleInfo] Exception fetch:', err);
    return false;
  }
}
window.loadScheduleInfoFromSupabase = loadScheduleInfoFromSupabase;

async function saveScheduleInfoNote(roleKey) {
  if (state.currentUser?.role !== 'admin') {
    showToast('Akses ditolak: Hanya Admin yang dapat mengubah Informasi!', 'error');
    return;
  }
  const rk = (roleKey === 'washingman') ? 'washingman' : 'oilman';
  const contentInp = document.getElementById(`master-sched-info-${rk}-content`);
  const activeChk = document.getElementById(`master-sched-info-${rk}-active`);
  const saveBtn = document.getElementById(`btn-save-sched-info-${rk}`);

  const contentVal = String(contentInp?.value || '').trim();
  const isActiveVal = activeChk ? Boolean(activeChk.checked) : true;

  if (!contentVal) {
    showToast('Isi informasi tidak boleh kosong!', 'warning');
    if (contentInp) contentInp.focus();
    return;
  }

  const origHtml = saveBtn ? saveBtn.innerHTML : '';
  if (saveBtn) {
    saveBtn.disabled = true;
    saveBtn.innerHTML = '<svg class="w-3.5 h-3.5 animate-spin" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"></path></svg><span>Menyimpan...</span>';
  }

  const nowIso = new Date().toISOString();
  const editorName = state.currentUser?.nama || state.currentUser?.nrp || 'Admin';
  const payload = {
    role_key: rk,
    title: 'Informasi',
    content: contentVal,
    is_active: isActiveVal,
    updated_by: editorName,
    updated_at: nowIso
  };

  try {
    let supaErr = null;
    if (state.supabaseClient) {
      const { data, error } = await state.supabaseClient
        .from('schedule_info_notes')
        .upsert(payload, { onConflict: 'role_key' })
        .select('role_key, title, content, is_active, updated_by, updated_at')
        .maybeSingle();
      if (error) {
        supaErr = error;
      } else if (data) {
        payload.updated_at = data.updated_at || nowIso;
      }
    }

    const store = getScheduleInfoNotesStore();
    store[rk] = { ...payload };
    persistScheduleInfoNotesToLocal();
    renderMasterScheduleInfoEditor();

    try {
      const sender = (typeof APP_CLIENT_ID !== 'undefined' ? APP_CLIENT_ID : '');
      if (typeof realtimeBroadcastBus !== 'undefined' && realtimeBroadcastBus) {
        realtimeBroadcastBus.postMessage({ type: 'SCHEDULE_INFO_UPDATED', row: payload });
      }
      const rtCh = (typeof window.getActiveSupabaseRealtimeChannel === 'function') ? window.getActiveSupabaseRealtimeChannel() : null;
      if (rtCh) {
        rtCh.send({ type: 'broadcast', event: 'SCHEDULE_INFO_UPDATED', payload: { row: payload, sender } }).catch(() => { });
      }
    } catch (eBc) { }

    const roleLabel = (rk === 'oilman') ? 'Oilman' : 'Washingman';
    if (supaErr) {
      if (supaErr.code === '42P01' || supaErr.code === 'PGRST205') {
        showToast(`Tersimpan lokal, namun tabel schedule_info_notes belum dibuat di Supabase!`, 'warning');
      } else {
        showToast(`Tersimpan lokal, gagal sinkron cloud: ${supaErr.message || 'Error'}`, 'warning');
      }
    } else {
      showToast(`Informasi ${roleLabel} berhasil disimpan!`, 'success');
    }
  } catch (err) {
    console.error('[saveScheduleInfoNote Error]', err);
    showToast('Gagal menyimpan informasi: ' + (err?.message || 'Error'), 'error');
  } finally {
    if (saveBtn) {
      saveBtn.disabled = false;
      saveBtn.innerHTML = origHtml;
    }
  }
}
window.saveScheduleInfoNote = saveScheduleInfoNote;

function handleRealtimeScheduleInfoChange(payload) {
  const row = payload?.new;
  if (row && row.role_key) {
    _applyScheduleInfoRows([row]);
  }
}
window.handleRealtimeScheduleInfoChange = handleRealtimeScheduleInfoChange;

// ============================================================================
// UNIFIED FILTER "TERAPKAN" SYSTEM & MOBILE RIGHT-TO-LEFT SLIDE FILTER DRAWER
// ============================================================================
window._pendingFilterGroups = window._pendingFilterGroups || new Set();
window._appliedFilterSnapshots = window._appliedFilterSnapshots || {};
window._mobileFilterDrawerState = window._mobileFilterDrawerState || {
  activeKey: null,
  placeholder: null,
  groupEl: null,
  closeTimer: null
};

function _normalizeDatePairInputs(startId, endId) {
  const sEl = document.getElementById(startId);
  const eEl = document.getElementById(endId);
  if (!sEl || !eEl) return;
  const sVal = sEl.value || '';
  const eVal = eEl.value || '';
  if (sVal && eVal && sVal > eVal) {
    sEl.value = eVal;
    eEl.value = sVal;
  } else if (sVal && !eVal) {
    eEl.value = sVal;
  } else if (!sVal && eVal) {
    sEl.value = eVal;
  }
}

const FILTER_GROUPS_CONFIG = {
  'dashboard': {
    title: 'Filter Dashboard',
    groupId: 'filter-group-dashboard',
    btnId: 'btn-apply-filter-dashboard',
    mobTriggerId: 'mob-filter-trigger-dashboard',
    inputs: ['dash-filter-start', 'dash-filter-end', 'dash-filter-shift', 'dash-filter-cluster'],
    resetLabel: 'Mining Week',
    apply() {
      _normalizeDatePairInputs('dash-filter-start', 'dash-filter-end');
      captureAppliedFilterSnapshot('dashboard');
      if (window._dashHistAttemptedFailed) window._dashHistAttemptedFailed.clear();
      if (typeof refreshDashboardData === 'function') refreshDashboardData();
      if (typeof renderArmadaJobChart === 'function' && !window._dashboardRenderedInZeroLoading) renderArmadaJobChart();
    },
    reset() {
      if (window._dashHistAttemptedFailed) window._dashHistAttemptedFailed.clear();
      if (typeof setMiningWeekFilter === 'function') setMiningWeekFilter();
      captureAppliedFilterSnapshot('dashboard');
    },
    isActive() {
      const s = getEffectiveFilterValue('dashboard', 'dash-filter-shift', 'ALL');
      const c = getEffectiveFilterValue('dashboard', 'dash-filter-cluster', 'ALL');
      return (s && s !== 'ALL') || (c && c !== 'ALL');
    }
  },
  'completed': {
    title: 'Filter Riwayat Selesai',
    groupId: 'filter-group-completed',
    btnId: 'btn-apply-filter-completed',
    mobTriggerId: 'mob-filter-trigger-completed',
    inputs: ['comp-filter-start-date', 'comp-filter-end-date', 'comp-filter-shift', 'comp-filter-cluster', 'comp-filter-category'],
    resetLabel: 'Reset Hari Ini',
    apply() {
      _normalizeDatePairInputs('comp-filter-start-date', 'comp-filter-end-date');
      const catEl = document.getElementById('comp-filter-category');
      if (catEl) state.completedCategory = catEl.value || 'all';
      captureAppliedFilterSnapshot('completed');
      if (typeof handleCompDateRangeChange === 'function') {
        handleCompDateRangeChange();
      } else if (typeof renderCompletedTable === 'function') {
        renderCompletedTable();
      }
    },
    reset() {
      const shiftEl = document.getElementById('comp-filter-shift');
      const clusterEl = document.getElementById('comp-filter-cluster');
      const catEl = document.getElementById('comp-filter-category');
      if (shiftEl) shiftEl.value = 'ALL';
      if (clusterEl) clusterEl.value = 'ALL';
      if (catEl) catEl.value = 'all';
      state.completedCategory = 'all';
      if (typeof resetCompDateFilterToToday === 'function') {
        resetCompDateFilterToToday();
      }
      captureAppliedFilterSnapshot('completed');
    },
    isActive() {
      const today = (typeof getEffectiveTodayString === 'function') ? getEffectiveTodayString() : '';
      const d1 = getEffectiveFilterValue('completed', 'comp-filter-start-date', today);
      const d2 = getEffectiveFilterValue('completed', 'comp-filter-end-date', today);
      const s = getEffectiveFilterValue('completed', 'comp-filter-shift', 'ALL');
      const c = getEffectiveFilterValue('completed', 'comp-filter-cluster', 'ALL');
      const cat = getEffectiveFilterValue('completed', 'comp-filter-category', 'all');
      return (today && ((d1 && d1 !== today) || (d2 && d2 !== today))) || (s && s !== 'ALL') || (c && c !== 'ALL') || (cat && cat !== 'all');
    }
  },
  'pica': {
    title: 'Filter Log PICA',
    groupId: 'filter-group-pica',
    btnId: 'btn-apply-filter-pica',
    mobTriggerId: 'mob-filter-trigger-pica',
    inputs: ['pica-filter-start-date', 'pica-filter-end-date', 'pica-filter-shift', 'pica-filter-cluster', 'pica-filter-category'],
    resetLabel: 'Mining Week',
    apply() {
      _normalizeDatePairInputs('pica-filter-start-date', 'pica-filter-end-date');
      const startEl = document.getElementById('pica-filter-start-date');
      const endEl = document.getElementById('pica-filter-end-date');
      const catEl = document.getElementById('pica-filter-category');
      if (startEl) state.picaFilterStartDate = startEl.value || '';
      if (endEl) state.picaFilterEndDate = endEl.value || '';
      if (catEl) state.picaCategory = catEl.value || 'ALL';
      captureAppliedFilterSnapshot('pica');
      if (typeof renderPicaTable === 'function') renderPicaTable();
    },
    reset() {
      const shiftEl = document.getElementById('pica-filter-shift');
      const clusterEl = document.getElementById('pica-filter-cluster');
      const catEl = document.getElementById('pica-filter-category');
      if (shiftEl) shiftEl.value = 'ALL';
      if (clusterEl) clusterEl.value = 'ALL';
      if (catEl) catEl.value = 'ALL';
      state.picaCategory = 'ALL';
      if (typeof resetPicaMiningWeekFilter === 'function') resetPicaMiningWeekFilter();
      captureAppliedFilterSnapshot('pica');
    },
    isActive() {
      const s = getEffectiveFilterValue('pica', 'pica-filter-shift', 'ALL');
      const c = getEffectiveFilterValue('pica', 'pica-filter-cluster', 'ALL');
      const cat = getEffectiveFilterValue('pica', 'pica-filter-category', 'ALL');
      return (s && s !== 'ALL') || (c && c !== 'ALL') || (cat && cat !== 'ALL');
    }
  },
  'lt-schedule': {
    title: 'Filter Jadwal Lubetruck',
    groupId: 'filter-group-lt-schedule',
    btnId: null,
    noApplyButton: true,
    mobTriggerId: 'mob-filter-trigger-lt-schedule',
    inputs: ['lt-filter-date', 'lt-filter-shift', 'lt-filter-cluster'],
    resetLabel: 'Reset',
    apply() {
      const today = (typeof getEffectiveTodayString === 'function') ? getEffectiveTodayString() : new Date().toISOString().split('T')[0];
      const dEl = document.getElementById('lt-filter-date');
      const sEl = document.getElementById('lt-filter-shift');
      const cEl = document.getElementById('lt-filter-cluster');
      if (!state.lubetruckState) state.lubetruckState = {};
      const prevSnap = window._appliedFilterSnapshots['lt-schedule'] || {};
      const dVal = dEl?.value || today;
      const sVal = sEl?.value || 'ALL';
      const cVal = cEl?.value || 'ALL';
      if (dVal !== prevSnap['lt-filter-date']) state.lubetruckState.hasManualDateFilter = true;
      if (sVal !== prevSnap['lt-filter-shift']) state.lubetruckState.hasManualShiftFilter = true;
      if (cVal !== prevSnap['lt-filter-cluster']) state.lubetruckState.hasManualClusterFilter = true;
      state.lubetruckState.filterDate = dVal;
      state.lubetruckState.filterShift = sVal;
      state.lubetruckState.filterCluster = cVal;
      captureAppliedFilterSnapshot('lt-schedule');
      if (typeof renderLtScheduleTable === 'function') renderLtScheduleTable();
      if (typeof ensureJobsForDate === 'function' && dVal) ensureJobsForDate(dVal);
    },
    reset() {
      const today = (typeof getEffectiveTodayString === 'function') ? getEffectiveTodayString() : new Date().toISOString().split('T')[0];
      if (!state.lubetruckState) state.lubetruckState = {};
      state.lubetruckState.hasManualDateFilter = false;
      state.lubetruckState.hasManualShiftFilter = false;
      state.lubetruckState.hasManualClusterFilter = false;
      const dEl = document.getElementById('lt-filter-date');
      const sEl = document.getElementById('lt-filter-shift');
      const cEl = document.getElementById('lt-filter-cluster');
      if (dEl) dEl.value = today;
      if (sEl) sEl.value = 'ALL';
      if (cEl) cEl.value = 'ALL';
      state.lubetruckState.filterDate = today;
      state.lubetruckState.filterShift = 'ALL';
      state.lubetruckState.filterCluster = 'ALL';
      if (typeof renderLtScheduleTable === 'function') renderLtScheduleTable();
      captureAppliedFilterSnapshot('lt-schedule');
    },
    isActive() {
      const today = (typeof getEffectiveTodayString === 'function') ? getEffectiveTodayString() : '';
      const d = getEffectiveFilterValue('lt-schedule', 'lt-filter-date', today);
      const s = getEffectiveFilterValue('lt-schedule', 'lt-filter-shift', 'ALL');
      const c = getEffectiveFilterValue('lt-schedule', 'lt-filter-cluster', 'ALL');
      return (today && d && d !== today) || (s && s !== 'ALL') || (c && c !== 'ALL');
    }
  },
  'wt-schedule': {
    title: 'Filter Jadwal Water Truck',
    groupId: 'filter-group-wt-schedule',
    btnId: null,
    noApplyButton: true,
    mobTriggerId: 'mob-filter-trigger-wt-schedule',
    inputs: ['wt-filter-date', 'wt-filter-shift', 'wt-filter-cluster'],
    resetLabel: 'Reset',
    apply() {
      const today = (typeof getEffectiveTodayString === 'function') ? getEffectiveTodayString() : new Date().toISOString().split('T')[0];
      const dEl = document.getElementById('wt-filter-date');
      const sEl = document.getElementById('wt-filter-shift');
      const cEl = document.getElementById('wt-filter-cluster');
      if (!state.watertruckState) state.watertruckState = {};
      const prevSnap = window._appliedFilterSnapshots['wt-schedule'] || {};
      const dVal = dEl?.value || today;
      const sVal = sEl?.value || 'ALL';
      const cVal = cEl?.value || 'ALL';
      if (sVal !== prevSnap['wt-filter-shift']) state.watertruckState.hasManualShiftFilter = true;
      if (cVal !== prevSnap['wt-filter-cluster']) state.watertruckState.hasManualClusterFilter = true;
      state.watertruckState.filterDate = dVal;
      state.watertruckState.filterShift = sVal;
      state.watertruckState.filterCluster = cVal;
      captureAppliedFilterSnapshot('wt-schedule');
      if (typeof renderWtScheduleTable === 'function') renderWtScheduleTable();
      if (typeof ensureJobsForDate === 'function' && dVal) ensureJobsForDate(dVal);
    },
    reset() {
      const today = (typeof getEffectiveTodayString === 'function') ? getEffectiveTodayString() : new Date().toISOString().split('T')[0];
      if (!state.watertruckState) state.watertruckState = {};
      state.watertruckState.hasManualShiftFilter = false;
      state.watertruckState.hasManualClusterFilter = false;
      const dEl = document.getElementById('wt-filter-date');
      const sEl = document.getElementById('wt-filter-shift');
      const cEl = document.getElementById('wt-filter-cluster');
      if (dEl) dEl.value = today;
      if (sEl) sEl.value = 'ALL';
      if (cEl) cEl.value = 'ALL';
      state.watertruckState.filterDate = today;
      state.watertruckState.filterShift = 'ALL';
      state.watertruckState.filterCluster = 'ALL';
      if (typeof renderWtScheduleTable === 'function') renderWtScheduleTable();
      captureAppliedFilterSnapshot('wt-schedule');
    },
    isActive() {
      const today = (typeof getEffectiveTodayString === 'function') ? getEffectiveTodayString() : '';
      const d = getEffectiveFilterValue('wt-schedule', 'wt-filter-date', today);
      const s = getEffectiveFilterValue('wt-schedule', 'wt-filter-shift', 'ALL');
      const c = getEffectiveFilterValue('wt-schedule', 'wt-filter-cluster', 'ALL');
      return (today && d && d !== today) || (s && s !== 'ALL') || (c && c !== 'ALL');
    }
  },
  'wash-monitor': {
    title: 'Filter Monitoring Ceklist',
    groupId: 'filter-group-wash-monitor',
    btnId: 'btn-apply-filter-wash-monitor',
    mobTriggerId: 'mob-filter-trigger-wash-monitor',
    inputs: ['wash-check-filter-start-date', 'wash-check-filter-end-date', 'wash-check-filter-shift', 'wash-check-filter-cluster', 'wash-check-filter-status'],
    resetLabel: 'Hari Ini',
    apply() {
      _normalizeDatePairInputs('wash-check-filter-start-date', 'wash-check-filter-end-date');
      captureAppliedFilterSnapshot('wash-monitor');
      if (typeof handleWashChecklistFilterChange === 'function') handleWashChecklistFilterChange();
    },
    reset() {
      const sEl = document.getElementById('wash-check-filter-shift');
      const cEl = document.getElementById('wash-check-filter-cluster');
      const stEl = document.getElementById('wash-check-filter-status');
      if (sEl) sEl.value = 'ALL';
      if (cEl) cEl.value = 'ALL';
      if (stEl) stEl.value = 'ALL';
      state.washChecklistFilterShift = 'ALL';
      state.washChecklistFilterCluster = 'ALL';
      state.washChecklistFilterStatus = 'ALL';
      if (typeof setWashChecklistFilterToday === 'function') setWashChecklistFilterToday();
      captureAppliedFilterSnapshot('wash-monitor');
    },
    isActive() {
      const s = getEffectiveFilterValue('wash-monitor', 'wash-check-filter-shift', 'ALL');
      const c = getEffectiveFilterValue('wash-monitor', 'wash-check-filter-cluster', 'ALL');
      const st = getEffectiveFilterValue('wash-monitor', 'wash-check-filter-status', 'ALL');
      return (s && s !== 'ALL') || (c && c !== 'ALL') || (st && st !== 'ALL');
    }
  },
  'wash-data': {
    title: 'Filter Data Ceklist',
    groupId: 'filter-group-wash-data',
    btnId: 'btn-apply-filter-wash-data',
    mobTriggerId: 'mob-filter-trigger-wash-data',
    inputs: ['wash-data-filter-start-date', 'wash-data-filter-end-date', 'wash-data-filter-shift', 'wash-data-filter-remark'],
    resetLabel: 'Hari Ini',
    apply() {
      _normalizeDatePairInputs('wash-data-filter-start-date', 'wash-data-filter-end-date');
      captureAppliedFilterSnapshot('wash-data');
      if (typeof handleWashChecklistDataFilterChange === 'function') handleWashChecklistDataFilterChange();
    },
    reset() {
      const sEl = document.getElementById('wash-data-filter-shift');
      const rEl = document.getElementById('wash-data-filter-remark');
      if (sEl) sEl.value = 'ALL';
      if (rEl) rEl.value = 'ALL';
      state.washChecklistDataFilterShift = 'ALL';
      state.washChecklistDataFilterRemark = 'ALL';
      if (typeof setWashChecklistDataFilterToday === 'function') setWashChecklistDataFilterToday();
      captureAppliedFilterSnapshot('wash-data');
    },
    isActive() {
      const s = getEffectiveFilterValue('wash-data', 'wash-data-filter-shift', 'ALL');
      const r = getEffectiveFilterValue('wash-data', 'wash-data-filter-remark', 'ALL');
      return (s && s !== 'ALL') || (r && r !== 'ALL');
    }
  },
  'aircleaner': {
    title: 'Filter Clean Air Cleaner',
    groupId: 'filter-group-aircleaner',
    btnId: 'btn-apply-filter-aircleaner',
    mobTriggerId: 'mob-filter-trigger-aircleaner',
    inputs: ['filter-aircleaner-cluster', 'filter-aircleaner-type'],
    resetLabel: 'Reset',
    apply() {
      captureAppliedFilterSnapshot('aircleaner');
      if (typeof handleAirCleanerSearchInput === 'function') handleAirCleanerSearchInput();
    },
    reset() {
      const cEl = document.getElementById('filter-aircleaner-cluster');
      const tEl = document.getElementById('filter-aircleaner-type');
      if (cEl) cEl.value = 'ALL';
      if (tEl) tEl.value = 'ALL';
      captureAppliedFilterSnapshot('aircleaner');
      if (typeof handleAirCleanerSearchInput === 'function') handleAirCleanerSearchInput();
    },
    isActive() {
      const c = getEffectiveFilterValue('aircleaner', 'filter-aircleaner-cluster', 'ALL');
      const t = getEffectiveFilterValue('aircleaner', 'filter-aircleaner-type', 'ALL');
      return (c && c !== 'ALL') || (t && t !== 'ALL');
    }
  },
  'job-requests': {
    title: 'Filter Job Request',
    groupId: 'filter-group-job-requests',
    btnId: 'btn-apply-filter-job-requests',
    mobTriggerId: 'mob-filter-trigger-job-requests',
    inputs: ['admin-jobreq-filter-type'],
    resetLabel: 'Reset',
    apply() {
      captureAppliedFilterSnapshot('job-requests');
      if (typeof renderAdminJobRequests === 'function') renderAdminJobRequests();
    },
    reset() {
      const tEl = document.getElementById('admin-jobreq-filter-type');
      if (tEl) tEl.value = 'ALL';
      captureAppliedFilterSnapshot('job-requests');
      if (typeof renderAdminJobRequests === 'function') renderAdminJobRequests();
    },
    isActive() {
      const t = getEffectiveFilterValue('job-requests', 'admin-jobreq-filter-type', 'ALL');
      return Boolean(t && t !== 'ALL');
    }
  },
  'master-roster': {
    title: 'Filter Data Roster',
    groupId: 'filter-group-master-roster',
    btnId: 'btn-apply-filter-master-roster',
    mobTriggerId: 'mob-filter-trigger-master-roster',
    inputs: ['db-roster-filter-type'],
    resetLabel: 'Reset',
    apply() {
      captureAppliedFilterSnapshot('master-roster');
      if (typeof handleRosterFilterChange === 'function') handleRosterFilterChange();
    },
    reset() {
      const tEl = document.getElementById('db-roster-filter-type');
      if (tEl) tEl.value = 'ALL';
      captureAppliedFilterSnapshot('master-roster');
      if (typeof handleRosterFilterChange === 'function') handleRosterFilterChange();
    },
    isActive() {
      const t = getEffectiveFilterValue('master-roster', 'db-roster-filter-type', 'ALL');
      return Boolean(t && t !== 'ALL');
    }
  },
  'master-units': {
    title: 'Filter Populasi Unit',
    groupId: 'filter-group-master-units',
    btnId: 'btn-apply-filter-master-units',
    mobTriggerId: 'mob-filter-trigger-master-units',
    inputs: ['filter-unit-type', 'filter-unit-cluster', 'filter-unit-kategori'],
    resetLabel: 'Reset',
    apply() {
      captureAppliedFilterSnapshot('master-units');
      if (typeof renderMasterUnitsTable === 'function') renderMasterUnitsTable();
    },
    reset() {
      ['filter-unit-type', 'filter-unit-cluster', 'filter-unit-kategori'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.value = 'ALL';
      });
      captureAppliedFilterSnapshot('master-units');
      if (typeof renderMasterUnitsTable === 'function') renderMasterUnitsTable();
    },
    isActive() {
      return ['filter-unit-type', 'filter-unit-cluster', 'filter-unit-kategori'].some(id => {
        const v = getEffectiveFilterValue('master-units', id, 'ALL');
        return v && v !== 'ALL';
      });
    }
  },
  'master-accounts': {
    title: 'Filter Manajemen Akun',
    groupId: 'filter-group-master-accounts',
    btnId: 'btn-apply-filter-master-accounts',
    mobTriggerId: 'mob-filter-trigger-master-accounts',
    inputs: ['filter-account-role'],
    resetLabel: 'Reset',
    apply() {
      captureAppliedFilterSnapshot('master-accounts');
      if (typeof renderMasterAccountsTable === 'function') renderMasterAccountsTable();
    },
    reset() {
      const el = document.getElementById('filter-account-role');
      if (el) el.value = 'ALL';
      captureAppliedFilterSnapshot('master-accounts');
      if (typeof renderMasterAccountsTable === 'function') renderMasterAccountsTable();
    },
    isActive() {
      const v = getEffectiveFilterValue('master-accounts', 'filter-account-role', 'ALL');
      return Boolean(v && v !== 'ALL');
    }
  },
  'master-armada': {
    title: 'Filter Data Armada',
    groupId: 'filter-group-master-armada',
    btnId: 'btn-apply-filter-master-armada',
    mobTriggerId: 'mob-filter-trigger-master-armada',
    inputs: ['filter-armada-type', 'filter-armada-cluster'],
    resetLabel: 'Reset',
    apply() {
      captureAppliedFilterSnapshot('master-armada');
      if (typeof renderMasterArmadaTable === 'function') renderMasterArmadaTable();
    },
    reset() {
      const tEl = document.getElementById('filter-armada-type');
      const cEl = document.getElementById('filter-armada-cluster');
      if (tEl) tEl.value = 'ALL';
      if (cEl) cEl.value = 'ALL';
      captureAppliedFilterSnapshot('master-armada');
      if (typeof renderMasterArmadaTable === 'function') renderMasterArmadaTable();
    },
    isActive() {
      const t = getEffectiveFilterValue('master-armada', 'filter-armada-type', 'ALL');
      const c = getEffectiveFilterValue('master-armada', 'filter-armada-cluster', 'ALL');
      return (t && t !== 'ALL') || (c && c !== 'ALL');
    }
  },
  'inspeksi': {
    title: 'Filter Jadwal Inspeksi',
    groupId: 'filter-group-inspeksi',
    mobTriggerId: 'mob-filter-trigger-inspeksi',
    noApplyButton: true,
    inputs: ['inspeksi-filter-date', 'inspeksi-filter-cluster', 'inspeksi-filter-gl'],
    resetLabel: 'Reset',
    apply() {
      captureAppliedFilterSnapshot('inspeksi');
      if (typeof onInspeksiFilterChange === 'function') onInspeksiFilterChange();
    },
    reset() {
      const today = (typeof getEffectiveTodayString === 'function') ? getEffectiveTodayString() : new Date().toISOString().split('T')[0];
      const dEl = document.getElementById('inspeksi-filter-date');
      const cEl = document.getElementById('inspeksi-filter-cluster');
      const gEl = document.getElementById('inspeksi-filter-gl');
      if (dEl) dEl.value = today;
      if (cEl) cEl.value = 'all';
      if (gEl) gEl.value = 'all';
      if (typeof setInspeksiViewMode === 'function') setInspeksiViewMode('day');
      captureAppliedFilterSnapshot('inspeksi');
      if (typeof onInspeksiFilterChange === 'function') onInspeksiFilterChange();
    },
    isActive() {
      const today = (typeof getEffectiveTodayString === 'function') ? getEffectiveTodayString() : '';
      const d = document.getElementById('inspeksi-filter-date')?.value || '';
      const c = document.getElementById('inspeksi-filter-cluster')?.value || 'all';
      const g = document.getElementById('inspeksi-filter-gl')?.value || 'all';
      const vm = state?.inspeksiFilter?.viewMode || 'day';
      return (today && d && d !== today) || c !== 'all' || g !== 'all' || vm === 'week';
    }
  },
  'riwayat-inspeksi': {
    title: 'Filter Riwayat Inspeksi',
    groupId: 'filter-group-riwayat-inspeksi',
    mobTriggerId: 'mob-filter-trigger-riwayat-inspeksi',
    noApplyButton: true,
    inputs: ['riwayat-inspeksi-date-from', 'riwayat-inspeksi-date-to', 'riwayat-inspeksi-filter-cluster', 'riwayat-inspeksi-filter-status'],
    resetLabel: 'Reset 1 Week',
    apply() {
      captureAppliedFilterSnapshot('riwayat-inspeksi');
      if (typeof onRiwayatInspeksiFilterChange === 'function') onRiwayatInspeksiFilterChange();
    },
    reset() {
      if (typeof resetRiwayatInspeksiFilter === 'function') resetRiwayatInspeksiFilter();
      captureAppliedFilterSnapshot('riwayat-inspeksi');
    },
    isActive() {
      const c = document.getElementById('riwayat-inspeksi-filter-cluster')?.value || 'all';
      const s = document.getElementById('riwayat-inspeksi-filter-status')?.value || 'all';
      const df = document.getElementById('riwayat-inspeksi-date-from')?.value || '';
      const dt = document.getElementById('riwayat-inspeksi-date-to')?.value || '';
      const today = (typeof getEffectiveTodayString === 'function') ? getEffectiveTodayString() : new Date().toISOString().split('T')[0];
      const wk = (typeof getMiningWeekRange === 'function') ? getMiningWeekRange(today) : null;
      const dateChanged = Boolean(wk && ((df && df !== wk.startDate) || (dt && dt !== wk.endDate)));
      return c !== 'all' || s !== 'all' || dateChanged;
    }
  },
  'pica-inspeksi': {
    title: 'Filter Log PICA Inspeksi',
    groupId: 'filter-group-pica-inspeksi',
    mobTriggerId: 'mob-filter-trigger-pica-inspeksi',
    noApplyButton: true,
    inputs: ['pica-inspeksi-date-from', 'pica-inspeksi-date-to', 'pica-inspeksi-filter-cluster'],
    resetLabel: 'Reset 1 Week',
    apply() {
      captureAppliedFilterSnapshot('pica-inspeksi');
      if (typeof onPicaInspeksiFilterChange === 'function') onPicaInspeksiFilterChange();
    },
    reset() {
      if (typeof resetPicaInspeksiFilter === 'function') resetPicaInspeksiFilter();
      captureAppliedFilterSnapshot('pica-inspeksi');
    },
    isActive() {
      const c = document.getElementById('pica-inspeksi-filter-cluster')?.value || 'all';
      const st = state?.picaInspeksiFilter?.status || 'all';
      const df = document.getElementById('pica-inspeksi-date-from')?.value || '';
      const dt = document.getElementById('pica-inspeksi-date-to')?.value || '';
      const today = (typeof getEffectiveTodayString === 'function') ? getEffectiveTodayString() : new Date().toISOString().split('T')[0];
      const wk = (typeof getMiningWeekRange === 'function') ? getMiningWeekRange(today) : null;
      const dateChanged = Boolean(wk && ((df && df !== wk.startDate) || (dt && dt !== wk.endDate)));
      return c !== 'all' || st !== 'all' || dateChanged;
    }
  }
};

function isFilterGroupPending(groupKey) {
  return Boolean(window._pendingFilterGroups && window._pendingFilterGroups.has(groupKey));
}
window.isFilterGroupPending = isFilterGroupPending;

function captureAppliedFilterSnapshot(groupKey) {
  const cfg = FILTER_GROUPS_CONFIG[groupKey];
  if (!cfg) return;
  const snap = {};
  (cfg.inputs || []).forEach(id => {
    const el = document.getElementById(id);
    if (el) snap[id] = el.value;
  });
  window._appliedFilterSnapshots[groupKey] = snap;
  window._pendingFilterGroups.delete(groupKey);
  updateFilterGroupVisualState(groupKey);
}
window.captureAppliedFilterSnapshot = captureAppliedFilterSnapshot;

function getEffectiveFilterValue(groupKey, inputId, fallback = '') {
  if (isFilterGroupPending(groupKey)) {
    const snap = window._appliedFilterSnapshots[groupKey];
    if (snap && snap[inputId] !== undefined) {
      return snap[inputId] || fallback;
    }
  }
  const el = document.getElementById(inputId);
  const val = el ? el.value : '';
  if (el && !isFilterGroupPending(groupKey)) {
    if (!window._appliedFilterSnapshots[groupKey]) window._appliedFilterSnapshots[groupKey] = {};
    window._appliedFilterSnapshots[groupKey][inputId] = val;
  }
  return val || fallback;
}
window.getEffectiveFilterValue = getEffectiveFilterValue;

function updateFilterGroupVisualState(groupKey) {
  const cfg = FILTER_GROUPS_CONFIG[groupKey];
  if (!cfg) return;
  const isPending = isFilterGroupPending(groupKey);
  const applyBtn = cfg.btnId ? document.getElementById(cfg.btnId) : null;
  if (applyBtn) {
    applyBtn.classList.toggle('is-filter-pending', isPending);
  }
  const mobBtn = cfg.mobTriggerId ? document.getElementById(cfg.mobTriggerId) : null;
  if (mobBtn) {
    mobBtn.classList.toggle('is-filter-pending', isPending);
    let activeFlag = false;
    try {
      activeFlag = typeof cfg.isActive === 'function' ? Boolean(cfg.isActive()) : false;
    } catch (e) { }
    mobBtn.classList.toggle('has-active-filter', activeFlag);
  }
}
window.updateFilterGroupVisualState = updateFilterGroupVisualState;

function markFilterPending(groupKey) {
  const cfg = FILTER_GROUPS_CONFIG[groupKey];
  if (!cfg) return;
  if (cfg.noApplyButton) {
    window._pendingFilterGroups.delete(groupKey);
    updateFilterGroupVisualState(groupKey);
    return;
  }
  window._pendingFilterGroups.add(groupKey);
  updateFilterGroupVisualState(groupKey);
}
window.markFilterPending = markFilterPending;

const FILTER_GROUP_TO_TAB_MAP = {
  'dashboard': 'dashboard',
  'completed': 'completed',
  'pica': 'pica',
  'lt-schedule': 'lt-schedule',
  'wt-schedule': 'wt-schedule',
  'wash-monitor': 'wash-checklist-monitor',
  'wash-data': 'wash-checklist-monitor',
  'aircleaner': 'air-cleaner-monitor',
  'job-requests': 'job-requests',
  'master-roster': 'master-data',
  'master-units': 'master-data',
  'master-accounts': 'master-data',
  'master-armada': 'master-data',
  'inspeksi': 'inspeksi',
  'riwayat-inspeksi': 'riwayat-inspeksi',
  'pica-inspeksi': 'pica-inspeksi'
};

function applyFilterGroup(groupKey) {
  const cfg = FILTER_GROUPS_CONFIG[groupKey];
  if (!cfg) return;
  if (typeof triggerHaptic === 'function') triggerHaptic(10);
  if (typeof markTabsDirty === 'function') markTabsDirty(FILTER_GROUP_TO_TAB_MAP[groupKey] || 'all');
  window._pendingFilterGroups.delete(groupKey);
  if (typeof cfg.apply === 'function') {
    cfg.apply();
  }
  updateFilterGroupVisualState(groupKey);
}
window.applyFilterGroup = applyFilterGroup;

function resetFilterGroup(groupKey) {
  const cfg = FILTER_GROUPS_CONFIG[groupKey];
  if (!cfg) return;
  if (typeof triggerHaptic === 'function') triggerHaptic(8);
  if (typeof markTabsDirty === 'function') markTabsDirty(FILTER_GROUP_TO_TAB_MAP[groupKey] || 'all');
  window._pendingFilterGroups.delete(groupKey);
  if (typeof cfg.reset === 'function') {
    cfg.reset();
  }
  updateFilterGroupVisualState(groupKey);
}
window.resetFilterGroup = resetFilterGroup;

function applyQuickWashDataPreset(preset) {
  window._pendingFilterGroups.delete('wash-data');
  if (preset === 'today' && typeof setWashChecklistDataFilterToday === 'function') {
    setWashChecklistDataFilterToday();
  } else if (preset === 'month' && typeof setWashChecklistDataFilterThisMonth === 'function') {
    setWashChecklistDataFilterThisMonth();
  } else if (preset === 'all' && typeof setWashChecklistDataFilterAll === 'function') {
    setWashChecklistDataFilterAll();
  }
  captureAppliedFilterSnapshot('wash-data');
  if (window._mobileFilterDrawerState?.activeKey === 'wash-data') {
    closeMobileFilterDrawer(false);
  }
}
window.applyQuickWashDataPreset = applyQuickWashDataPreset;

function _restoreMobileFilterDrawerDom() {
  const st = window._mobileFilterDrawerState;
  if (!st) return;
  if (st.groupEl) {
    st.groupEl.classList.remove('in-mobile-drawer');
    if (st.placeholder && st.placeholder.parentNode) {
      st.placeholder.parentNode.insertBefore(st.groupEl, st.placeholder);
      st.placeholder.parentNode.removeChild(st.placeholder);
    }
  }
  st.activeKey = null;
  st.placeholder = null;
  st.groupEl = null;
}

function openMobileFilterDrawer(groupKey) {
  const cfg = FILTER_GROUPS_CONFIG[groupKey];
  const drawer = document.getElementById('mobile-filter-drawer');
  const body = document.getElementById('mobile-filter-drawer-body');
  const titleEl = document.getElementById('mobile-filter-drawer-title');
  const subtitleEl = document.getElementById('mobile-filter-drawer-subtitle');
  const resetBtn = document.getElementById('mobile-filter-drawer-reset-btn');
  const applyBtn = document.getElementById('mobile-filter-drawer-apply-btn');
  const closeBtn = document.getElementById('mobile-filter-drawer-close-btn');
  if (!cfg || !drawer || !body) return;

  const st = window._mobileFilterDrawerState;
  if (st.closeTimer) {
    clearTimeout(st.closeTimer);
    st.closeTimer = null;
  }
  // Jika sebelumnya masih ada grup lain di dalam drawer, kembalikan dulu ke lokasi asalnya
  if (st.groupEl && st.activeKey !== groupKey) {
    _restoreMobileFilterDrawerDom();
  }

  const groupEl = document.getElementById(cfg.groupId);
  if (!groupEl) return;

  // Pastikan snapshot awal tersimpan sebelum user mengubah filter di dalam drawer
  if (!isFilterGroupPending(groupKey)) {
    captureAppliedFilterSnapshot(groupKey);
  }

  if (st.activeKey !== groupKey) {
    const placeholder = document.createComment('filter-anchor-' + groupKey);
    if (groupEl.parentNode) {
      groupEl.parentNode.insertBefore(placeholder, groupEl);
    }
    body.innerHTML = '';
    groupEl.classList.add('in-mobile-drawer');
    body.appendChild(groupEl);
    st.activeKey = groupKey;
    st.placeholder = placeholder;
    st.groupEl = groupEl;
  }

  if (titleEl) titleEl.textContent = cfg.title || 'Filter Data';
  if (resetBtn) resetBtn.textContent = cfg.resetLabel || 'Reset';
  const isInstantFilter = Boolean(cfg.noApplyButton);
  if (subtitleEl) {
    subtitleEl.textContent = isInstantFilter
      ? 'Filter langsung diterapkan otomatis'
      : 'Atur filter lalu klik Terapkan';
  }
  if (applyBtn) {
    if (isInstantFilter) {
      applyBtn.classList.add('hidden');
      applyBtn.classList.remove('flex');
      applyBtn.style.display = 'none';
    } else {
      applyBtn.classList.remove('hidden');
      applyBtn.classList.add('flex');
      applyBtn.style.display = '';
    }
  }
  if (closeBtn) {
    if (isInstantFilter) {
      closeBtn.classList.remove('hidden');
      closeBtn.classList.add('flex');
      closeBtn.style.display = '';
    } else {
      closeBtn.classList.add('hidden');
      closeBtn.classList.remove('flex');
      closeBtn.style.display = 'none';
    }
  }

  if (typeof triggerHaptic === 'function') triggerHaptic(8);
  document.body.style.overflow = 'hidden';

  // Trigger smooth right-to-left slide animation on next frame
  drawer.classList.remove('is-open');
  void drawer.offsetWidth;
  requestAnimationFrame(() => {
    drawer.classList.add('is-open');
  });
}
window.openMobileFilterDrawer = openMobileFilterDrawer;

function closeMobileFilterDrawer(immediate = false) {
  const drawer = document.getElementById('mobile-filter-drawer');
  const st = window._mobileFilterDrawerState;
  if (!drawer || !st) return;

  if (st.closeTimer) {
    clearTimeout(st.closeTimer);
    st.closeTimer = null;
  }

  drawer.classList.remove('is-open');
  document.body.style.overflow = '';

  if (immediate) {
    _restoreMobileFilterDrawerDom();
  } else {
    st.closeTimer = setTimeout(() => {
      st.closeTimer = null;
      if (!drawer.classList.contains('is-open')) {
        _restoreMobileFilterDrawerDom();
      }
    }, 310);
  }
}
window.closeMobileFilterDrawer = closeMobileFilterDrawer;

function applyActiveMobileFilterDrawer() {
  const key = window._mobileFilterDrawerState?.activeKey;
  if (key) {
    applyFilterGroup(key);
  }
  closeMobileFilterDrawer(false);
}
window.applyActiveMobileFilterDrawer = applyActiveMobileFilterDrawer;

function resetActiveMobileFilterDrawer() {
  const key = window._mobileFilterDrawerState?.activeKey;
  if (key) {
    resetFilterGroup(key);
  }
  closeMobileFilterDrawer(false);
}
window.resetActiveMobileFilterDrawer = resetActiveMobileFilterDrawer;

// Kembalikan kontrol filter otomatis jika layar diperlebar ke mode desktop (>= 768px)
window.addEventListener('resize', () => {
  if (window.innerWidth >= 768 && window._mobileFilterDrawerState?.activeKey) {
    closeMobileFilterDrawer(true);
  }
});

function showToast(msg, type = 'info') {
  const toast = document.getElementById('toast');
  const toastMsg = document.getElementById('toast-msg');
  const toastIcon = document.getElementById('toast-icon');
  if (!toast || !toastMsg) return;

  toastMsg.textContent = msg;
  // Posisi Melayang di Atas Tengah Layar (Mobile & Desktop) dengan z-index 9999 di atas seluruh modal
  toast.className = 'fixed z-[9999] top-5 left-1/2 -translate-x-1/2 w-max max-w-[90vw] px-4 py-2.5 rounded-full shadow-2xl border text-xs font-bold transition-all duration-300 transform pointer-events-none inline-flex items-center space-x-2';

  if (type === 'success') {
    toast.classList.add('bg-emerald-600', 'text-white', 'border-emerald-700', 'shadow-emerald-500/20');
    if (toastIcon) toastIcon.innerHTML = '<svg class="w-4 h-4 shrink-0 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M5 13l4 4L19 7"></path></svg>';
  } else if (type === 'error') {
    toast.classList.add('bg-rose-600', 'text-white', 'border-rose-700', 'shadow-rose-500/20');
    if (toastIcon) toastIcon.innerHTML = '<svg class="w-4 h-4 shrink-0 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M6 18L18 6M6 6l12 12"></path></svg>';
  } else if (type === 'warning') {
    toast.classList.add('bg-amber-500', 'text-white', 'border-amber-600', 'shadow-amber-500/20');
    if (toastIcon) toastIcon.innerHTML = '<svg class="w-4 h-4 shrink-0 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"></path></svg>';
  } else {
    toast.classList.add('bg-slate-900', 'text-white', 'border-slate-800', 'shadow-slate-900/20');
    if (toastIcon) toastIcon.innerHTML = '<svg class="w-4 h-4 shrink-0 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>';
  }

  toast.classList.remove('-translate-y-12', 'opacity-0');
  toast.classList.add('translate-y-0', 'opacity-100');

  if (window._toastTimeout) clearTimeout(window._toastTimeout);
  window._toastTimeout = setTimeout(() => {
    toast.classList.remove('translate-y-0', 'opacity-100');
    toast.classList.add('-translate-y-12', 'opacity-0');
  }, 3500);
}

function isExca300Unit(job) {
  if (!job) return false;
  const no = (job.noLambung || '').toUpperCase();
  const type = (job.typeUnit || '').toUpperCase();
  if (type.includes('PC300') || type.includes('300')) return true;
  if (/^E3\d{2}/.test(no)) return true;
  return false;
}

function getJobEndTimeMinutes(waktuStr) {
  if (!waktuStr || waktuStr === '-') return 17 * 60; // default jam 17:00 (akhir Shift 1)
  if (String(waktuStr).includes('s/d')) {
    const parts = String(waktuStr).split('s/d');
    const cleanEnd = (parts[1] || '').trim().replace('.', ':');
    const p = cleanEnd.split(':');
    if (p.length >= 2) {
      const h = parseInt(p[0], 10);
      const m = parseInt(p[1], 10);
      if (!isNaN(h) && !isNaN(m)) return h * 60 + m;
    }
  } else if (String(waktuStr).includes('-')) {
    const parts = String(waktuStr).split('-');
    const cleanEnd = (parts[1] || '').trim().replace('.', ':');
    const p = cleanEnd.split(':');
    if (p.length >= 2) {
      const h = parseInt(p[0], 10);
      const m = parseInt(p[1], 10);
      if (!isNaN(h) && !isNaN(m)) return h * 60 + m;
    }
  } else {
    const clean = String(waktuStr).trim().replace('.', ':');
    const p = clean.split(':');
    if (p.length >= 2) {
      const h = parseInt(p[0], 10);
      const m = parseInt(p[1], 10);
      if (!isNaN(h) && !isNaN(m)) return h * 60 + m;
    }
  }
  return 17 * 60;
}

