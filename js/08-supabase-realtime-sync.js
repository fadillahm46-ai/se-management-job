// ========================================================================
// SUPABASE REALTIME TWO-WAY ENGINE (EVENT-DRIVEN & HEMAT KUOTA EGRESS)
// ========================================================================
let realtimeChannel = null;
let uiRefreshDebounceTimer = null;

function debouncedRefreshUI() {
  if (typeof markTabsDirty === 'function') markTabsDirty(window.SCHEDULE_REALTIME_TABS || 'all');
  if (uiRefreshDebounceTimer) clearTimeout(uiRefreshDebounceTimer);
  uiRefreshDebounceTimer = setTimeout(() => {
    refreshActiveTable();
    if (state.activeTab === 'dashboard') {
      try {
        const isExecDash = (typeof isExecutiveDashboardRole === 'function')
          ? isExecutiveDashboardRole(state.currentUser?.role)
          : ['admin', 'planner', 'basecontrol', 'base_control', 'bsc', 'track', 'tim_track', 'gl', 'group_leader'].includes(String(state.currentUser?.role || '').toLowerCase());
        if (isExecDash) {
          refreshDashboardData();
        } else {
          renderManpowerDashboard();
        }
      } catch (e) { }
    } else if (state.activeTab === 'mp-kontak-pro') {
      renderMpKontakProTable();
    } else if (state.activeTab === 'master-data') {
      if (state.masterActiveSection === 'operators') renderMasterOperatorsTable();
      else if (state.masterActiveSection === 'units') renderMasterUnitsTable();
      else if (state.masterActiveSection === 'armada') renderMasterArmadaTable();
      else if (state.masterActiveSection === 'accounts') renderMasterAccountsTable();
      else if (state.masterActiveSection === 'roster') renderDatabaseRosterTable();
    } else if (state.activeTab === 'air-cleaner-monitor') {
      renderAirCleanerMonitorTable();
    } else if (state.activeTab === 'pica') {
      renderPicaTable();
    }
  }, 80);
}

// A. OUTBOUND SYNC HELPERS (WEB -> SUPABASE)
// Cache signature baris terakhir yang tersinkronisasi ke Supabase (Dirty Check Guard)
const _lastSyncedJobState = new Map();
let _jobSyncQueue = new Map();
let _jobSyncTimer = null;

function getJobSyncSignature(supaRow) {
  if (!supaRow) return '';
  return [
    supaRow.id,
    supaRow.status,
    supaRow.shift,
    supaRow.tanggal,
    supaRow.jam_start,
    supaRow.jam_end,
    supaRow.durasi,
    supaRow.is_pending,
    supaRow.keterangan,
    supaRow.opt_name,
    supaRow.mp1,
    supaRow.mp2,
    supaRow.armada_unit,
    supaRow.hm_stop,
    supaRow.hm_ready,
    supaRow.cluster,
    supaRow.lokasi,
    supaRow.service_notes,
    supaRow.bd_notes
  ].map(v => String(v ?? '')).join('|');
}

async function flushJobSyncQueue() {
  if (!state.supabaseClient || _jobSyncQueue.size === 0) return;
  if (_jobSyncTimer) {
    clearTimeout(_jobSyncTimer);
    _jobSyncTimer = null;
  }
  // ATURAN PENGGUNA: Filter hanya job aktif (belum di-action) yang boleh di-upsert ke tabel jobs
  const rowsToSync = Array.from(_jobSyncQueue.values()).filter(supaRow => {
    const s = String(supaRow.status || '').toLowerCase().trim();
    return !['ach', 'achieved', 'done', 'service', 'bd', 'breakdown', 'non_ach', 'non-ach', 'cancel', 'cancelled'].includes(s);
  });
  _jobSyncQueue.clear();

  if (rowsToSync.length === 0) return;

  try {
    console.log(`[Supabase Batch Outbound] Mengirim ${rowsToSync.length} baris mutasi ke tabel jobs_lt & jobs_wt...!`);
    const ltRows = rowsToSync.filter(r => !String(r.id || '').toUpperCase().startsWith('WT'));
    const wtRows = rowsToSync.filter(r => String(r.id || '').toUpperCase().startsWith('WT'));

    if (ltRows.length > 0) {
      const resLt = await state.supabaseClient.from('jobs_lt').upsert(ltRows, { onConflict: 'id' });
      if (resLt?.error) {
        console.warn('[Supabase Batch Outbound LT Error]', resLt.error.message);
      } else if (typeof emitBatchSyncBroadcast === 'function') {
        emitBatchSyncBroadcast('jobs_lt', ltRows);
      }
    }
    if (wtRows.length > 0) {
      const resWt = await state.supabaseClient.from('jobs_wt').upsert(wtRows, { onConflict: 'id' });
      if (resWt?.error) {
        console.warn('[Supabase Batch Outbound WT Error]', resWt.error.message);
      } else if (typeof emitBatchSyncBroadcast === 'function') {
        emitBatchSyncBroadcast('jobs_wt', wtRows);
      }
    }
  } catch (err) {
    console.warn('[Supabase Batch Outbound Exception]', err);
  }
}
window.flushJobSyncQueue = flushJobSyncQueue;

async function syncJobToSupabase(job, immediate = false) {
  if (!state.supabaseClient || !job || !job.id) return;
  try {
    const targetId = String(job.id);
    const s = String(job.status || '').toLowerCase().trim();
    const isActioned = ['ach', 'achieved', 'done', 'service', 'bd', 'breakdown', 'parkir', 'non_ach', 'non-ach', 'cancel', 'cancelled'].includes(s) || (job.status_final !== undefined && job.status_final !== null && String(job.status_final).trim() !== '') || Boolean(job.isLocked);
    const isWt = isJobWaterTruck(job);
    const targetActiveTable = isWt ? 'jobs_wt' : 'jobs_lt';

    // GUARD ANTI-ZOMBIE: Jika job tanpa -HHMM ini sebenarnya sudah selesai di job_history (dengan -HHMM),
    // DILARANG KERAS meng-upsert kembali ke jobs_lt/jobs_wt! Hapus dari antrean & tabel aktif yang sesuai.
    if (!isActioned && typeof isJobAlreadyClosedInHistory === 'function' && isJobAlreadyClosedInHistory(job, state.jobHistory)) {
      if (typeof _jobSyncQueue !== 'undefined' && _jobSyncQueue.has(targetId)) {
        _jobSyncQueue.delete(targetId);
      }
      try {
        await state.supabaseClient.from(targetActiveTable).delete().eq('id', targetId);
      } catch (e) { }
      return;
    }

    // ATURAN PENGGUNA: Jika job sudah di-action (ACH, SERVICE, BD, NON-ACH),
    // job HARUS berada di job_history dan DILARANG disimpan/di-upsert ke tabel jobs agar tabel jobs tidak menumpuk!
    if (isActioned) {
      if (typeof _jobSyncQueue !== 'undefined' && _jobSyncQueue.has(targetId)) {
        _jobSyncQueue.delete(targetId);
      }

      if (typeof lockJobHistorySnapshot === 'function') {
        await lockJobHistorySnapshot(job, job.status_final || job.status || 'ACHIEVED');
      }
      // Hindari DELETE ganda jika lockJobHistorySnapshot baru saja menghapus ID ini (< 30 dtk)
      const clearedAt = window._recentlyClearedActiveJobIds?.get(targetId) || 0;
      if (window._recentlyClearedActiveJobIds && window._recentlyClearedActiveJobIds.size > 200) {
        const cutoff = Date.now() - 30000;
        window._recentlyClearedActiveJobIds.forEach((ts, k) => { if (ts < cutoff) window._recentlyClearedActiveJobIds.delete(k); });
      }
      if (!clearedAt || (Date.now() - clearedAt > 30000)) {
        try {
          await state.supabaseClient.from(targetActiveTable).delete().eq('id', targetId);
          console.log('[Supabase Move Job] Job ' + targetId + ' (status ' + s + ') dihapus dari tabel ' + targetActiveTable + ' aktif.');
        } catch (delEx) { }
      }
      return;
    }
    const isReq = (typeof isJobAnOrderRequest === 'function')
      ? isJobAnOrderRequest(job)
      : (targetId.includes('-REQ-') || targetId.startsWith('UNS') || job.cat === 'unscheduled' || job.job_type === 'unsch_lt' || job.job_type === 'unsch_wt' || job.serviceType === 'Job Request' || Boolean(job.namaPemesan || job.pemesan));

    const isSchWt = !isReq && isWt;
    const isSchLt = !isReq && !isWt;
    const isUnschWt = isReq && isWt;
    const isUnschLt = isReq && !isWt;

    const supaRow = {
      id: targetId,
      job_type: isUnschWt ? 'unsch_wt' : isUnschLt ? 'unsch_lt' : isSchWt ? 'sch_wt' : 'sch_lt',
      cat: isReq ? 'unscheduled' : (job.cat || (isWt ? 'coal' : 'small')),
      tanggal: job.tanggal || getEffectiveTodayString(),
      shift: parseInt(job.shift, 10) || 1,
      washing_round: typeof getJobWashingRound === 'function' ? getJobWashingRound(job) : (parseInt(job.washingRound, 10) || (targetId.includes('-W2-') ? 2 : 1)),
      cluster: job.cluster || 'Selatan',
      waktu_rencana: job.waktu || '07:00 s/d 07:15',
      type_unit: job.typeUnit || 'Unit',
      no_lambung: job.noLambung || '',
      lokasi: job.lokasi || '',
      armada_unit: (isWt || isUnschWt) ? (job.wtUnit && job.wtUnit !== '-' ? job.wtUnit : (job.armada && job.armada !== '-' ? job.armada : (job.armadaUnit && job.armadaUnit !== '-' ? job.armadaUnit : '-'))) : (job.ltUnit && job.ltUnit !== '-' ? job.ltUnit : (job.armada && job.armada !== '-' ? job.armada : (job.armadaUnit && job.armadaUnit !== '-' ? job.armadaUnit : '-'))),
      opt_name: job.opt || job.optName || '-',
      mp1: job.mp1 || '-',
      mp2: job.mp2 || '-',
      jam_start: job.jamStart || job.jam_start || '',
      jam_end: job.jamEnd || job.jam_end || '',
      durasi: (function () {
        const calculated = (typeof calculateDurationRaw === 'function') ? calculateDurationRaw(job.jamStart || job.jam_start, job.jamEnd || job.jam_end) : null;
        if (calculated !== null && !isNaN(calculated)) return calculated;
        return (job.durasi !== null && job.durasi !== undefined && !isNaN(job.durasi)) ? parseFloat(job.durasi) : null;
      })(),
      hm_stop: job.hmStop || job.hmStart || null,
      hm_ready: job.hmReady || job.hmEnd || null,
      status: isReq ? (['done', 'ach', 'cancel', 'cancelled'].includes(String(job.status || '').toLowerCase()) ? job.status : 'unscheduled') : (job.status || 'scheduled'),
      keterangan: job.keterangan || job.deskripsi || '',
      is_pending: isReq ? false : Boolean(job.isPending),
      ada_operator: job.adaOperator || 'Ya',
      unit_turun: job.unitTurun || 'Ya',
      unit_swing: job.unitSwing || 'Ya',
      service_notes: (function () {
        let sn = job.serviceNotes || (job.status === 'service' ? (job.keterangan || '') : '');
        if (typeof sn === 'string' && (sn.startsWith('PHOTOS:') || sn.startsWith('PHOTOS_ATTACHED') || sn.includes('data:image/'))) {
          return '';
        }
        return sn || '';
      })(),
      bd_notes: job.bdNotes || (job.status === 'bd' ? job.keterangan : ''),
      pemesan: job.namaPemesan || job.pemesan || '',
      kondisi: job.kondisi || job.unitCondition || '',
      updated_at: new Date().toISOString()
    };

    // DIRTY CHECK GUARD: Bandingkan dengan snapshot data terakhir yang disinkronkan
    const currentSig = getJobSyncSignature(supaRow);
    if (_lastSyncedJobState.get(targetId) === currentSig) {
      // Data sama persis, lewati pengiriman (0 KB Egress, 0 PostgREST log!)
      return;
    }
    _lastSyncedJobState.set(targetId, currentSig);

    const targetTable = isWt ? 'jobs_wt' : 'jobs_lt';

    if (immediate) {
      let res = await state.supabaseClient.from(targetTable).upsert(supaRow, { onConflict: 'id' });
      if (res?.error) {
        console.warn('[Supabase Outbound Job Error]', res.error.message);
        // Bulletproof Auto-Heal: Hapus kolom jika skema tabel belum memiliki kolom tersebut
        const missingColMatch = res.error.message.match(/column ["']?([^"' ]+)["']? of relation/i) || res.error.message.match(/Could not find the ['"]?([^"' ]+)['"]? column/i);
        if (missingColMatch && missingColMatch[1]) {
          const badCol = missingColMatch[1];
          console.log(`[Supabase Auto-Heal] Menghapus kolom '${badCol}' dan mencoba upsert ulang...`);
          delete supaRow[badCol];
          res = await state.supabaseClient.from(targetTable).upsert(supaRow, { onConflict: 'id' });
        }
        // Fallback ke view jobs jika tabel fisik gagal
        if (res?.error) {
          console.log('[Supabase Outbound Fallback] Mencoba upsert ke view jobs...');
          const resView = await state.supabaseClient.from('jobs').upsert(supaRow, { onConflict: 'id' });
          if (resView?.error) {
            console.error('[Supabase Outbound Fatal Error]', resView.error.message);
          } else {
            console.log('[Supabase Outbound Job OK via View jobs]', targetId);
          }
        }
      } else {
        console.log('[Supabase Outbound Job OK]', targetId, '->', targetTable);
        if (typeof emitJobBroadcastSignal === 'function') {
          emitJobBroadcastSignal(targetId, 'UPDATE', targetTable, supaRow);
        }
      }
    } else {
      // Antrekan dalam batch queue (Debounce 350ms)
      _jobSyncQueue.set(targetId, supaRow);
      if (_jobSyncTimer) clearTimeout(_jobSyncTimer);
      _jobSyncTimer = setTimeout(flushJobSyncQueue, 350);
    }
  } catch (err) {
    console.warn('[Supabase Outbound Job Exception]', err);
  }
}

async function deleteJobFromSupabase(jobId, jobRef = null) {
  if (typeof isAdminOrPlanner === 'function' && !isAdminOrPlanner()) return;
  if (!state.supabaseClient || !jobId) return;
  try {
    const cleanJobId = String(jobId);
    const job = jobRef || findJobById(cleanJobId);

    // Kumpulkan seluruh kemungkinan ID / key yang merujuk ke record ini
    const targetIds = new Set();
    targetIds.add(cleanJobId);
    if (job) {
      if (job.id) targetIds.add(String(job.id));
      if (job.job_id) targetIds.add(String(job.job_id));
      if (job.noId) targetIds.add(String(job.noId));
      if (job.no_id) targetIds.add(String(job.no_id));
      if (job.kode_order) targetIds.add(String(job.kode_order));
      if (job.snapshot_data?.id) targetIds.add(String(job.snapshot_data.id));
    }
    if (Array.isArray(state.jobHistory)) {
      state.jobHistory.forEach(h => {
        if (targetIds.has(String(h.job_id)) || targetIds.has(String(h.id)) || targetIds.has(String(h.no_id))) {
          if (h.id) targetIds.add(String(h.id));
          if (h.job_id) targetIds.add(String(h.job_id));
          if (h.no_id) targetIds.add(String(h.no_id));
          if (h.snapshot_data?.id) targetIds.add(String(h.snapshot_data.id));
        }
      });
    }

    const idList = Array.from(targetIds);
    const hasWtPrefix = idList.some(id => /^(WT|PWT|UNS-WT)/i.test(id));
    const hasLtPrefix = idList.some(id => /^(LT|PLT|UNS-LT)/i.test(id));
    const wtFlag = job ? isJobWaterTruck(job) : false;
    const includeWt = wtFlag || hasWtPrefix || (!job && !hasLtPrefix);
    const includeLt = job ? (!wtFlag || hasLtPrefix) : !hasWtPrefix;

    const targetLambung = job?.noLambung || job?.no_lambung;
    const targetDate = job?.tanggal || job?.tanggal_rencana || job?.tanggal_eksekusi;
    const jobStatusStr = String(job?.status_final || job?.status || '').toLowerCase().trim();
    const isPureScheduledJob = Boolean(job) && ['scheduled', 'plan', 'unscheduled', 'pending', '-', ''].includes(jobStatusStr) && !job.isLocked;

    const delTasks = [];
    if (includeLt) {
      delTasks.push(state.supabaseClient.from('jobs_lt').delete().in('id', idList));
      if (!isPureScheduledJob) {
        delTasks.push(state.supabaseClient.from('job_history_lt').delete().in('id', idList));
      }
    }
    if (includeWt) {
      delTasks.push(state.supabaseClient.from('jobs_wt').delete().in('id', idList));
      if (!isPureScheduledJob) {
        delTasks.push(state.supabaseClient.from('job_history_wt').delete().in('id', idList));
      }
    }

    const hasKnownPicaRecord = Array.isArray(state.picaRecords) && state.picaRecords.some(p => {
      if (!p) return false;
      if (idList.includes(String(p.id || '')) || idList.includes(String(p.job_id || ''))) return true;
      if (targetLambung && targetDate) {
        const pTgl = String(p.tanggal || '').split('T')[0];
        const jTgl = String(targetDate).split('T')[0];
        return String(p.no_lambung || '').toUpperCase() === String(targetLambung).toUpperCase() && pTgl === jTgl;
      }
      return false;
    });

    // Hanya hapus PICA jika job berstatus non-scheduled/sudah pernah di-action atau terdeteksi ada di state.picaRecords
    if (!isPureScheduledJob || hasKnownPicaRecord) {
      const picaIds = [];
      idList.forEach(id => {
        picaIds.push(id);
        if (!id.startsWith('PICA-')) picaIds.push('PICA-' + id);
        else picaIds.push(id.replace(/^PICA-/, ''));
      });
      delTasks.push(
        state.supabaseClient.from('pica_records').delete().in('id', picaIds),
        state.supabaseClient.from('pica_records').delete().in('job_id', idList)
      );

      // Jika ada info lambung dan tanggal, hapus juga PICA spesifik
      if (targetLambung && targetDate) {
        const tgl = String(targetDate).split('T')[0];
        const sft = parseInt(job?.shift || job?.shift_rencana || 1, 10);
        delTasks.push(
          state.supabaseClient.from('pica_records').delete().eq('no_lambung', targetLambung).eq('tanggal', tgl).eq('shift', sft)
        );
      }
    }

    await Promise.allSettled(delTasks);

    console.log('[Supabase Outbound Job Deleted OK]', idList);

    // Bersihkan dari airCleanerJobCache dan rekonsiliasi Monitoring Air Cleaner hanya jika job memang terkait AC/REQ
    let removedAnyAcCache = false;
    if (state.airCleanerJobCache) {
      state.airCleanerJobCache.forEach((list, k) => {
        const nextList = (list || []).filter(j => !targetIds.has(String(j.id || j.job_id || '')));
        if (nextList.length !== (list || []).length) removedAnyAcCache = true;
        state.airCleanerJobCache.set(k, nextList);
      });
    }
    const delJobCat = String(job?.cat || '').toLowerCase();
    const isDeletedJobAcRelated = removedAnyAcCache || idList.some(jid => jid.includes('-CAC-') || jid.includes('-REQ-')) || ['aircleaner', 'air_cleaner', 'cac'].includes(delJobCat) || (delJobCat === 'unscheduled' && /air cleaner|service/i.test(`${job?.requestedJob || ''} ${job?.deskripsi || ''} ${job?.keterangan || ''}`));
    if (isDeletedJobAcRelated && targetLambung && typeof loadAirCleanerFromSupabase === 'function') {
      const uClean = String(targetLambung).trim().toUpperCase();
      const hasAcUnit = (state.airCleanerMonitor || []).some(m => String(m.noLambung || '').trim().toUpperCase() === uClean);
      if (hasAcUnit) {
        window._acRealtimeDirty = true;
        try { safeStorage.setItem('SE_AIR_CLEANER_TS', '0'); safeStorage.removeItem('SE_AIR_CLEANER_FP'); } catch (e) { }
        if (state.activeTab === 'air-cleaner-monitor') {
          setTimeout(() => { loadAirCleanerFromSupabase(true).catch(() => { }); }, 150);
        }
      }
    }

    // Pancarkan event Realtime Broadcast Instan (0 ms latency) agar semua perangkat tersinkronisasi
    if (realtimeChannel && typeof realtimeChannel.send === 'function') {
      try {
        realtimeChannel.send({
          type: 'broadcast',
          event: 'JOB_DELETED',
          payload: { id: cleanJobId, ids: idList, noLambung: job?.noLambung, tanggal: job?.tanggal }
        }).catch(() => { });
      } catch (eBc) { }
    }
  } catch (err) {
    console.warn('[Supabase Outbound Delete Job Exception]', err);
  }
}

// Wrapper kompatibilitas: order lapangan langsung masuk dan disinkronkan ke jobs_lt / jobs_wt
async function syncOrderToSupabase(order) {
  if (!state.supabaseClient || !order) return;
  return syncJobToSupabase(order, true);
}

function isAcExcludedMarker(entry) {
  if (!entry) return false;
  if (typeof entry === 'object' && Array.isArray(entry.__ac_excluded)) return true;
  if (typeof entry === 'string' && entry.trim().startsWith('__AC_EXCL__:')) return true;
  return false;
}
window.isAcExcludedMarker = isAcExcludedMarker;

function stripAcExcludedFromCleans(rawCleans) {
  if (!Array.isArray(rawCleans)) return [];
  return rawCleans.filter(entry => !isAcExcludedMarker(entry));
}
window.stripAcExcludedFromCleans = stripAcExcludedFromCleans;

function parseAcExcludedKeys(rawVal) {
  if (!rawVal) return [];
  if (Array.isArray(rawVal)) {
    return Array.from(new Set(rawVal.map(v => String(v || '').trim()).filter(Boolean)));
  }
  if (typeof rawVal === 'object' && Array.isArray(rawVal.__ac_excluded)) {
    return Array.from(new Set(rawVal.__ac_excluded.map(v => String(v || '').trim()).filter(Boolean)));
  }
  const s = String(rawVal).trim();
  if (!s.startsWith('__AC_EXCL__:')) return [];
  try {
    const parsed = JSON.parse(s.slice('__AC_EXCL__:'.length));
    if (Array.isArray(parsed)) {
      return Array.from(new Set(parsed.map(v => String(v || '').trim()).filter(Boolean)));
    }
  } catch (e) { }
  return [];
}
window.parseAcExcludedKeys = parseAcExcludedKeys;

function extractAcExcludedKeys(rawCleans, rawLokasi) {
  const merged = new Set();
  if (Array.isArray(rawCleans)) {
    rawCleans.forEach(entry => {
      if (isAcExcludedMarker(entry)) {
        parseAcExcludedKeys(entry).forEach(k => merged.add(k));
      }
    });
  }
  if (rawLokasi) {
    parseAcExcludedKeys(rawLokasi).forEach(k => merged.add(k));
  }
  return Array.from(merged);
}
window.extractAcExcludedKeys = extractAcExcludedKeys;

function encodeAcCleansForDb(cleans, excludedKeys) {
  const cleanOnly = stripAcExcludedFromCleans(Array.isArray(cleans) ? cleans : []);
  const cleanKeys = Array.isArray(excludedKeys)
    ? Array.from(new Set(excludedKeys.map(v => String(v || '').trim()).filter(Boolean)))
    : [];
  if (cleanKeys.length > 0) {
    return [...cleanOnly, { __ac_excluded: cleanKeys }];
  }
  return cleanOnly;
}
window.encodeAcCleansForDb = encodeAcCleansForDb;

function serializeAcExcludedKeys(keys) {
  if (!Array.isArray(keys) || keys.length === 0) return null;
  const clean = Array.from(new Set(keys.map(v => String(v || '').trim()).filter(Boolean)));
  if (clean.length === 0) return null;
  return '__AC_EXCL__:' + JSON.stringify(clean);
}
window.serializeAcExcludedKeys = serializeAcExcludedKeys;

function isJobExcludedFromAirCleaner(job, isoDate, excludedKeys) {
  if (!Array.isArray(excludedKeys) || excludedKeys.length === 0 || !job) return false;
  const exclSet = new Set(excludedKeys);
  const jId = String(job.id || job.job_id || '').trim();
  const jBaseId = jId ? ((typeof stripHistoryTimeSuffix === 'function') ? stripHistoryTimeSuffix(jId) : jId.replace(/-([01]\d|2[0-3])[0-5]\d$/, '')) : '';
  if (jId && exclSet.has('ID:' + jId)) return true;
  if (jBaseId && exclSet.has('ID:' + jBaseId)) return true;
  const jIdU = jId.toUpperCase();
  const jCatL = String(job.cat || '').toLowerCase().trim();
  const isReqJob = jIdU.includes('-REQ-') || jCatL === 'unscheduled' || (typeof isJobAnOrderRequest === 'function' && isJobAnOrderRequest(job));
  if (isReqJob && isoDate && exclSet.has('REQ_DATE:' + String(isoDate).split('T')[0].trim())) {
    return true;
  }
  return false;
}
window.isJobExcludedFromAirCleaner = isJobExcludedFromAirCleaner;

async function syncAirCleanerToSupabase(item, options = {}) {
  if (!state.supabaseClient || !item || !item.noLambung) {
    return { ok: false, error: new Error('Supabase client atau data unit Air Cleaner tidak valid.') };
  }
  // ATURAN BAKU: Hanya unit PC/Exca PPA & Dozer PPA non-ROM yang boleh disimpan ke air_cleaner_monitoring
  if (!isEligibleAirCleanerUnit(item.noLambung, item)) return { ok: true, skipped: true };
  try {
    const nlUpper = String(item.noLambung || '').toUpperCase().trim();
    const cleanOnly = stripAcExcludedFromCleans(item.cleans);
    const mergedExclSet = new Set(
      Array.isArray(item.excludedKeys)
        ? item.excludedKeys.map(v => String(v || '').trim()).filter(Boolean)
        : []
    );
    let hadLegacyLokasiExcl = Boolean(item._hadLegacyLokasiExcl);

    // Pertahankan & gabungkan excludedKeys yang sudah tersimpan di server agar perangkat ber-cache lama tidak menimpanya
    if (options.preserveRemoteExcluded !== false) {
      try {
        const { data: remoteRow } = await state.supabaseClient
          .from('air_cleaner_monitoring')
          .select('cleans,lokasi')
          .eq('no_lambung', nlUpper)
          .maybeSingle();
        if (remoteRow) {
          extractAcExcludedKeys(remoteRow.cleans, remoteRow.lokasi).forEach(k => mergedExclSet.add(k));
          if (String(remoteRow.lokasi || '').trim().startsWith('__AC_EXCL__:')) {
            hadLegacyLokasiExcl = true;
          }
        }
      } catch (eFetchExcl) { }
    }

    const mergedExcludedKeys = Array.from(mergedExclSet);
    item.excludedKeys = mergedExcludedKeys;

    const payload = {
      id: 'AC-' + nlUpper,
      no_lambung: nlUpper,
      type_model: item.type || 'Unit',
      // Simpan excludedKeys di dalam kolom `cleans` bertipe JSONB (tanpa batas 100 karakter)
      cleans: encodeAcCleansForDb(cleanOnly, mergedExcludedKeys),
      service_code: item.serviceCode || '',
      status: item.status || 'Baik',
      updated_at: new Date().toISOString()
    };
    // Bersihkan sisa legacy __AC_EXCL__ di kolom lokasi (VARCHAR 100) jika pernah ada
    if (hadLegacyLokasiExcl) {
      payload.lokasi = null;
    }

    const { error } = await state.supabaseClient
      .from('air_cleaner_monitoring')
      .upsert(payload, { onConflict: 'no_lambung' });
    if (error) {
      console.error('[Supabase Outbound Air Cleaner Error]', error, payload);
      return { ok: false, error };
    }
    item._hadLegacyLokasiExcl = false;
    return { ok: true, error: null };
  } catch (err) {
    console.warn('[Supabase Outbound Air Cleaner Exception]', err);
    return { ok: false, error: err };
  }
}

/**
 * Memuat Riwayat Pergantian (Replace) Air Cleaner dari Supabase Cloud
 */
let _acRepInFlight = null;
async function loadAirCleanerReplacementsFromSupabase(force = false) {
  if (!state.supabaseClient) {
    try {
      const cached = safeStorage.getItem('SE_AC_REPLACEMENTS');
      if (cached) {
        state.airCleanerReplacements = JSON.parse(cached);
        updateAirCleanerTabButtons();
        if (state.airCleanerCategoryTab === 'replace') renderAirCleanerReplacementsTable();
      }
    } catch (e) { }
    return;
  }

  if (!force && !window._acRepRealtimeDirty && window._hasLoadedAcReplacements && Array.isArray(state.airCleanerReplacements)) {
    return;
  }
  if (_acRepInFlight) {
    return _acRepInFlight;
  }

  _acRepInFlight = (async () => {
    const AC_TTL_MS = 30 * 60 * 1000; // 30 menit TTL lokal (hemat HTTP request saat data sudah tersinkron sesi ini)
    const isAcRtSubscribed = (typeof window.isAirCleanerRealtimeSubscribed === 'function') ? window.isAirCleanerRealtimeSubscribed() : false;
    const hasLocalRepCache = safeStorage.getItem('SE_AC_REPLACEMENTS') !== null && Array.isArray(state.airCleanerReplacements);
    const lastRepTs = Number(safeStorage.getItem('SE_AC_REPLACEMENTS_TS') || 0);
    // Jika sesi ini sudah tersinkron dan Realtime AC aktif, 0 HTTP request!
    // Jika baru login / baru bangun dari offline (_acNeedsFingerprintVerify), lewati TTL agar 1x fingerprint (~0.2 KB) memastikan data terbaru.
    if (!force && !window._acRepRealtimeDirty && !window._acNeedsFingerprintVerify && hasLocalRepCache) {
      if ((window._hasLoadedAcReplacements && isAcRtSubscribed) || (lastRepTs > 0 && (Date.now() - lastRepTs < AC_TTL_MS))) {
        window._hasLoadedAcReplacements = true;
        window._hasLoadedAirCleanerReplacements = true;
        updateAirCleanerTabButtons();
        if (state.airCleanerCategoryTab === 'replace') renderAirCleanerReplacementsTable();
        return;
      }
    }
    let pendingRepFp = null;
    if (!force && typeof checkSupabaseTableFingerprint === 'function') {
      const fp = await checkSupabaseTableFingerprint('SE_AC_REPLACEMENTS_FP', [
        { table: 'air_cleaner_replacements', tsCol: 'created_at' }
      ]);
      if (fp.ok) pendingRepFp = fp.signature;
      if (!window._acRepRealtimeDirty && hasLocalRepCache && fp.ok && fp.match) {
        try { safeStorage.setItem('SE_AC_REPLACEMENTS_TS', String(Date.now())); } catch (eTs) { }
        window._hasLoadedAcReplacements = true;
        window._hasLoadedAirCleanerReplacements = true;
        updateAirCleanerTabButtons();
        if (state.airCleanerCategoryTab === 'replace') renderAirCleanerReplacementsTable();
        console.log('[Supabase Fingerprint OK] Air Cleaner Replacements identik dengan server:', state.airCleanerReplacements.length, 'baris');
        return;
      }
    }

    try {
      const CHUNK = 1000;
      let offset = 0;
      let allReplacements = [];
      let error = null;
      for (let page = 0; page < 20; page++) {
        const { data: chunk, error: chunkErr } = await state.supabaseClient
          .from('air_cleaner_replacements')
          .select(SUPABASE_AC_REPLACEMENTS_COLS)
          .order('created_at', { ascending: false })
          .range(offset, offset + CHUNK - 1);
        if (chunkErr) {
          error = chunkErr;
          break;
        }
        if (Array.isArray(chunk) && chunk.length > 0) {
          allReplacements = allReplacements.concat(chunk);
        }
        if (!Array.isArray(chunk) || chunk.length < CHUNK) break;
        offset += CHUNK;
      }

      if (error) {
        console.warn('[loadAirCleanerReplacementsFromSupabase Error]', error);
        return;
      }

      state.airCleanerReplacements = allReplacements;
      window._hasLoadedAcReplacements = true;
      window._hasLoadedAirCleanerReplacements = true;
      window._acRepRealtimeDirty = false;
      const repSavedOk = safeStorage.setItem('SE_AC_REPLACEMENTS', JSON.stringify(allReplacements));
      try { safeStorage.setItem('SE_AC_REPLACEMENTS_TS', String(Date.now())); } catch (eTs) { }
      if (repSavedOk && pendingRepFp) {
        saveSupabaseFingerprint('SE_AC_REPLACEMENTS_FP', pendingRepFp);
      } else {
        safeStorage.removeItem('SE_AC_REPLACEMENTS_FP');
        if (!repSavedOk) {
          safeStorage.setItem('SE_AC_REPLACEMENTS', JSON.stringify(allReplacements.slice(0, 300)));
        }
      }
      updateAirCleanerTabButtons();
      if (state.airCleanerCategoryTab === 'replace') {
        renderAirCleanerReplacementsTable();
      }
    } catch (err) {
      console.warn('[loadAirCleanerReplacementsFromSupabase Exception]', err);
    }
  })().finally(() => {
    _acRepInFlight = null;
  });
  return _acRepInFlight;
}
window.loadAirCleanerReplacementsFromSupabase = loadAirCleanerReplacementsFromSupabase;

let _acMonInFlight = null;
async function loadAirCleanerFromSupabase(force = false) {
  if (!state.supabaseClient) return;
  if (_acMonInFlight && !force) {
    return _acMonInFlight;
  }

  const runTask = (async () => {
    // Hemat Log Ingestion + Realtime Anti-Stale:
    // - Bila sesi ini sudah sinkron & WebSocket AC aktif -> 0 HTTP request!
    // - Bila baru buka sesi / baru bangun dari sleep (_acNeedsFingerprintVerify) -> lakukan 1x Fingerprint Check (~0.2 KB)
    //   supaya perubahan yang terjadi saat offline langsung tertangkap otomatis tanpa perlu klik Sync Data.
    const AC_MON_TTL_MS = 30 * 60 * 1000;
    const isAcRtSubscribed = (typeof window.isAirCleanerRealtimeSubscribed === 'function') ? window.isAirCleanerRealtimeSubscribed() : false;
    const hasLocalAcCache = safeStorage.getItem('SE_AIR_CLEANER_VER') === '13' &&
      Array.isArray(state.airCleanerMonitor) &&
      state.airCleanerMonitor.length > 0 &&
      Array.isArray(state.airCleanerReplacements);
    const lastAcMonTs = Number(safeStorage.getItem('SE_AIR_CLEANER_TS') || 0);
    if (!force && !window._acRealtimeDirty && !window._acNeedsFingerprintVerify && hasLocalAcCache) {
      if ((window._acSyncedThisSession && isAcRtSubscribed) || (lastAcMonTs > 0 && (Date.now() - lastAcMonTs < AC_MON_TTL_MS))) {
        state.airCleanerMonitor = state.airCleanerMonitor.filter(m => isEligibleAirCleanerUnit(m.noLambung, m));
        window._hasLoadedAirCleaner = true;
        console.log('[Supabase TTL/RT OK] Air Cleaner Monitor fresh di lokal (0 request):', state.airCleanerMonitor.length, 'unit');
        return;
      }
    }

    let pendingAcFp = null;
    if (!force && typeof checkSupabaseTableFingerprint === 'function') {
      const fp = await checkSupabaseTableFingerprint('SE_AIR_CLEANER_FP', [
        {
          table: 'job_history_lt',
          tsCol: 'created_at',
          filterFn: (q) => q.or('cat.eq.aircleaner,cat.eq.cac,cat.eq.air_cleaner,cat.eq.unscheduled,id.like.*CAC*,id.like.*REQ*')
        },
        { table: 'air_cleaner_replacements', tsCol: 'created_at' },
        { table: 'air_cleaner_monitoring', tsCol: 'updated_at' }
      ]);
      if (fp.ok) pendingAcFp = fp.signature;
      if (!window._acRealtimeDirty && hasLocalAcCache && fp.ok && fp.match) {
        try { safeStorage.setItem('SE_AIR_CLEANER_TS', String(Date.now())); } catch (eTs) { }
        state.airCleanerMonitor = state.airCleanerMonitor.filter(m => isEligibleAirCleanerUnit(m.noLambung, m));
        window._hasLoadedAirCleaner = true;
        window._acSyncedThisSession = true;
        window._acNeedsFingerprintVerify = false;
        console.log('[Supabase Fingerprint OK] Air Cleaner Monitor identik dengan server:', state.airCleanerMonitor.length, 'unit');
        return;
      }
    }

    try {
      // Pastikan replacements termuat (menggunakan Fingerprint Check sendiri bila belum dirty)
      if (typeof loadAirCleanerReplacementsFromSupabase === 'function') {
        try {
          await loadAirCleanerReplacementsFromSupabase(force);
        } catch (eR) { }
      }

      // 1. Tarik riwayat pengerjaan Clean Air Cleaner & Request Service LT (dibatasi 90 hari terakhir agar hemat egress & Log Ingestion)
      const AC_HIST_LIST_COLS = 'id,no_lambung,type_unit,cat,job_type,tanggal_rencana,shift_rencana,waktu_rencana,cluster,lokasi,armada_unit,opt_name,mp1,mp2,tanggal_eksekusi,jam_start,jam_end,durasi,hm_start,hm_end,hm_stop,hm_ready,status_final,keterangan,created_at';
      const _acTodayStr = (typeof getEffectiveTodayString === 'function') ? getEffectiveTodayString() : new Date().toISOString().split('T')[0];
      const _acMinDateObj = new Date(_acTodayStr + 'T00:00:00Z');
      _acMinDateObj.setUTCDate(_acMinDateObj.getUTCDate() - 90);
      const _acMinDateStr = _acMinDateObj.toISOString().split('T')[0];
      let acHistoryJobs = [];
      try {
        const AC_CHUNK = 1000;
        let acOffset = 0;
        for (let page = 0; page < 15; page++) {
          const { data: acJobsData, error: acJobsErr } = await state.supabaseClient
            .from('job_history_lt')
            .select(AC_HIST_LIST_COLS)
            .gte('tanggal_rencana', _acMinDateStr)
            .or('cat.eq.aircleaner,cat.eq.cac,cat.eq.air_cleaner,cat.eq.unscheduled,id.like.*CAC*,id.like.*REQ*')
            .order('tanggal_rencana', { ascending: true })
            .range(acOffset, acOffset + AC_CHUNK - 1);
          if (acJobsErr) {
            console.warn('[loadAirCleanerFromSupabase] Error fetch CAC jobs chunk:', acJobsErr);
            break;
          }
          if (Array.isArray(acJobsData) && acJobsData.length > 0) {
            acHistoryJobs = acHistoryJobs.concat(acJobsData);
          }
          if (!Array.isArray(acJobsData) || acJobsData.length < AC_CHUNK) break;
          acOffset += AC_CHUNK;
        }
      } catch (eAc) {
        console.warn('[loadAirCleanerFromSupabase] Error fetch CAC jobs:', eAc);
      }

      // Susun cache in-memory untuk aksi modal detail instan
      if (!state.airCleanerJobCache) state.airCleanerJobCache = new Map();
      else state.airCleanerJobCache.clear();

      acHistoryJobs.forEach(j => {
        const u = String(j.no_lambung || '').toUpperCase().trim();
        if (!u) return;
        if (!state.airCleanerJobCache.has(u)) state.airCleanerJobCache.set(u, []);
        state.airCleanerJobCache.get(u).push(j);
      });

      const MON_CHUNK = 1000;
      let monOffset = 0;
      let data = [];
      let error = null;
      for (let page = 0; page < 20; page++) {
        const { data: monChunk, error: monErr } = await state.supabaseClient
          .from('air_cleaner_monitoring')
          .select(SUPABASE_AC_COLS)
          .order('no_lambung', { ascending: true })
          .range(monOffset, monOffset + MON_CHUNK - 1);
        if (monErr) {
          error = monErr;
          break;
        }
        if (Array.isArray(monChunk) && monChunk.length > 0) {
          data = data.concat(monChunk);
        }
        if (!Array.isArray(monChunk) || monChunk.length < MON_CHUNK) break;
        monOffset += MON_CHUNK;
      }

      if (error) {
        console.warn('[loadAirCleanerFromSupabase Error]', error);
        return;
      }

      const hasFullHistorySSOT = acHistoryJobs.length > 0;
      const supaRows = (Array.isArray(data) && data.length > 0) ? data : [];
      const supaMap = new Map();
      const romUnitsInSupa = [];
      supaRows.forEach(row => {
        const nl = String(row.no_lambung || '').toUpperCase().trim();
        if (!nl) return;
        if (isUnitFromRomCluster(nl, row)) {
          romUnitsInSupa.push(nl);
          return;
        }
        const resolvedType = resolveAirCleanerUnitType(nl, row);
        if (!isEligibleAirCleanerUnit(nl, resolvedType)) return;
        const rawDbCleans = (Array.isArray(row.cleans) && row.cleans.length > 0) ? [...row.cleans] : [];
        const dbCleans = stripAcExcludedFromCleans(rawDbCleans);
        const rowExcludedKeys = extractAcExcludedKeys(rawDbCleans, row.lokasi);
        const hadLegacyLokasiExcl = String(row.lokasi || '').trim().startsWith('__AC_EXCL__:');
        supaMap.set(nl, {
          id: row.id || ('AC-' + nl),
          noLambung: nl,
          type: resolvedType,
          // Jika acHistoryJobs tersedia sebagai Single Source of Truth, bangun ulang cleans dari 0 agar 100% sinkron dengan Riwayat Selesai tanpa duplikat/orphan
          cleans: hasFullHistorySSOT ? [] : dbCleans,
          cleanRecords: [],
          excludedKeys: rowExcludedKeys,
          _hadLegacyLokasiExcl: hadLegacyLokasiExcl,
          rawDbCleans: rawDbCleans,
          dbCleans: dbCleans,
          dbStatus: row.status || 'Baik',
          serviceCode: hasFullHistorySSOT ? '' : (row.service_code || ''),
          status: row.status || 'Baik',
          lastCleanedDate: row.last_cleaned_date || null,
          evidence_url: row.evidence_url || null,
          lastEvidenceUrl: row.evidence_url || null,
          lastReplacedAt: row.last_replaced_at || null,
          lastReplacedBy: row.last_replaced_by || null,
          replaceNotes: row.replace_notes || null,
          fromSupa: true
        });
      });

      // Auto-clean: Hapus unit Kluster ROM Area dalam 1 batch query (hemat Log Ingestion)
      if (romUnitsInSupa.length > 0 && state.supabaseClient) {
        state.supabaseClient.from('air_cleaner_monitoring').delete().in('no_lambung', romUnitsInSupa).then(() => {
          console.log('[Supabase Cleaned ROM Units from Air Cleaner]', romUnitsInSupa.length);
        }).catch(() => { });
      }

      // Kumpulkan unit alat berat dari masterUnits: HANYA tipe yang ada di 4 foto spesifikasi pengguna & BUKAN Kluster ROM Area
      const masterUnitList = Array.isArray(state.masterUnits) ? state.masterUnits : [];
      masterUnitList.forEach(u => {
        const nl = String(u.noLambung || u.lambung || '').toUpperCase().trim();
        if (!nl || isUnitFromRomCluster(nl, u)) return;
        const uType = u.typeUnit || u.tipe || u.type || u.type_model || (typeof getUnitTypeFromMaster === 'function' ? getUnitTypeFromMaster(nl, 'Unit') : 'Unit');
        if (nl && isAllowedAirCleanerType(uType) && !supaMap.has(nl)) {
          supaMap.set(nl, {
            id: 'AC-' + nl,
            noLambung: nl,
            type: uType,
            cleans: [],
            cleanRecords: [],
            dbCleans: [],
            dbStatus: 'Baik',
            serviceCode: '',
            status: 'Baik',
            lastCleanedDate: null,
            evidence_url: null,
            lastEvidenceUrl: null,
            lastReplacedAt: null
          });
        }
      });

      // Sinkronisasi HANYA dari pekerjaan aktual yang BENAR-BENAR SELESAI (Single Source of Truth):
      // 1. Schedule Air Cleaner (cat aircleaner) yang sudah di-action (ACH / SERVICE)
      // 2. Job Request LT yang request Air Cleaner, SERVICE, atau BREAKDOWN air cleaner
      const historyAsJobs = (Array.isArray(state.jobHistory) ? state.jobHistory : []).map(h => {
        const sf = String(h.status_final || '').toUpperCase();
        return {
          id: h.job_id || h.id,
          noLambung: h.no_lambung,
          typeUnit: h.type_unit,
          cat: h.cat,
          status: sf === 'ACHIEVED' ? 'ach' : (sf === 'BREAKDOWN' ? 'bd' : sf.toLowerCase()),
          status_final: h.status_final,
          tanggalRealisasi: h.tanggal_eksekusi,
          tanggal: h.tanggal_rencana,
          shift: h.shift_rencana || h.shift || '1',
          waktu: h.waktu_rencana || h.waktu || '08:00 s/d 09:00',
          cluster: h.cluster || '',
          lokasi: h.lokasi || '',
          keterangan: h.keterangan,
          mp1: h.mp1,
          mp2: h.mp2,
          opt_name: h.opt_name || h.nama_opt || h.opt || '',
          opt: h.opt_name || h.nama_opt || h.opt || '',
          armada_unit: h.armada_unit,
          fotos: h.fotos,
          serviceType: h.job_type === 'water' ? 'watertruck' : 'lubetruck',
          jamStart: h.jam_start || '',
          jamEnd: h.jam_end || '',
          durasi: h.durasi || '',
          hmStart: h.hm_start ?? h.hm_stop ?? null,
          hmEnd: h.hm_end ?? h.hm_ready ?? null,
          fromHistoryTable: true
        };
      });

      const rawCandidateJobs = [
        ...acHistoryJobs.map(h => {
          const sf = String(h.status_final || '').toUpperCase();
          return {
            id: h.id,
            noLambung: h.no_lambung,
            typeUnit: h.type_unit,
            cat: h.cat,
            status: sf === 'ACHIEVED' ? 'ach' : (sf === 'BREAKDOWN' ? 'bd' : sf.toLowerCase()),
            status_final: h.status_final,
            tanggalRealisasi: h.tanggal_eksekusi,
            tanggal: h.tanggal_rencana,
            shift: h.shift_rencana || h.shift || '1',
            waktu: h.waktu_rencana || h.waktu || '08:00 s/d 09:00',
            cluster: h.cluster || '',
            lokasi: h.lokasi || '',
            keterangan: h.keterangan,
            mp1: h.mp1,
            mp2: h.mp2,
            opt_name: h.opt_name || h.nama_opt || h.opt || '',
            opt: h.opt_name || h.nama_opt || h.opt || '',
            armada_unit: h.armada_unit,
            fotos: h.fotos,
            serviceType: 'lubetruck',
            jamStart: h.jam_start || '',
            jamEnd: h.jam_end || '',
            durasi: h.durasi || '',
            hmStart: h.hm_start ?? h.hm_stop ?? null,
            hmEnd: h.hm_end ?? h.hm_ready ?? null,
            fromHistoryTable: true
          };
        }),
        ...historyAsJobs,
        ...(state.lubetruckState?.jobs || []),
        ...(state.unscheduledLtJobs || [])
      ];

      // Deduplikasi berdasarkan ID job dengan mengutamakan record dari job_history_lt yang memiliki foto
      const uniqueJobMap = new Map();
      rawCandidateJobs.forEach(j => {
        if (!j || !j.noLambung) return;
        const jId = String(j.id || j.job_id || '').trim();
        if (!jId) return;
        if (!uniqueJobMap.has(jId)) {
          uniqueJobMap.set(jId, j);
        } else {
          const existing = uniqueJobMap.get(jId);
          const exPhotos = Array.isArray(existing.fotos) ? existing.fotos.length : 0;
          const newPhotos = Array.isArray(j.fotos) ? j.fotos.length : 0;
          if (newPhotos > exPhotos || (!existing.fromHistoryTable && j.fromHistoryTable)) {
            uniqueJobMap.set(jId, j);
          }
        }
      });

      const actualCompletedJobs = Array.from(uniqueJobMap.values()).filter(j => {
        if (!j || !j.noLambung) return false;
        // KHUSUS LT: Kecualikan Water Truck (WT)
        const targetId = String(j.id || '');
        const isWt = (targetId.startsWith('WT') || j.targetType === 'WT' || j.serviceType === 'watertruck' || ['coal', 'rom', 'non_coal'].includes(j.cat));
        if (isWt) return false;

        // ATURAN BAKU: Tolak mutlak Greasing & Top Up Oil (Hanya SCH Air Cleaner & Request Service LT yang masuk)
        if (targetId.includes('-GRS-') || targetId.includes('-TUO-') || ['small', 'big', 'topup', 'top_up'].includes(j.cat)) return false;

        const s = String(j.status || '').toLowerCase();
        const cond = String(j.kondisi || j.keadaan_unit || j.unitCondition || '').toLowerCase();
        const isBd = (s === 'bd' || s === 'breakdown');
        const isServiceStatus = (s === 'service' || cond === 'service' || String(j.status_final || '').toUpperCase() === 'SERVICE');
        const isFinished = ['ach', 'achieved', 'done'].includes(s) || j.status_final === 'ACHIEVED' || isServiceStatus;
        if (!isFinished) return false;
        if (!(j.tanggal || j.tanggalRealisasi)) return false;

        const reqJobStr = String(j.requestedJob || '').toLowerCase();
        const descStr = String(j.deskripsi || '').toLowerCase();
        const ketStr = String(j.keterangan || '').toLowerCase();
        const isAcReq = reqJobStr.includes('air cleaner') || descStr.includes('air cleaner') || ketStr.includes('air cleaner');
        const isJobReq = (typeof isJobAnOrderRequest === 'function') ? isJobAnOrderRequest(j) : (targetId.includes('-REQ-') || j.cat === 'unscheduled');

        // 1. Schedule Air Cleaner (Sumber Utama - breakdown tidak dihitung sebagai semprotan)
        const isAcCat = (j.cat === 'aircleaner' || j.cat === 'air_cleaner' || j.cat === 'cac' || targetId.includes('-CAC-')) && !isJobReq && !isBd;
        if (isAcCat) return true;

        // 2. Job Request LT: request air cleaner (ACH/Service) atau Service (wajib semprot air cleaner; BD tidak dihitung sebagai semprotan Air Cleaner)
        if (isJobReq && !isBd) {
          if (isAcReq) return true;
          if (isServiceStatus || reqJobStr.includes('service') || descStr.includes('service') || ketStr.includes('service')) return true;
        }
        return false;
      });

      // Map replacement terakhir per unit untuk reset otomatis siklus pekerjaan lama
      const lastReplacementMap = new Map();
      (state.airCleanerReplacements || []).forEach(rep => {
        const rUnit = String(rep.no_lambung || rep.noLambung || '').trim().toUpperCase();
        if (!rUnit) return;
        const rDate = String(rep.tanggal || (rep.created_at ? rep.created_at.slice(0, 10) : '')).trim();
        const rJam = String(rep.jam || '00:00').trim();
        const rTs = rep.created_at ? new Date(rep.created_at).getTime() : new Date((rDate || '') + 'T' + (rJam || '00:00') + ':00').getTime();
        if (!lastReplacementMap.has(rUnit) || rTs > lastReplacementMap.get(rUnit).timestamp) {
          lastReplacementMap.set(rUnit, {
            dateStr: rDate,
            jamStr: rJam,
            timestamp: rTs,
            evidenceUrl: rep.evidence_url || rep.evidenceUrl || '',
            pic: rep.pic || '',
            keterangan: rep.keterangan || ''
          });
        }
      });

      // Sinkronisasi Single Source of Truth untuk Replace
      const orphanReplaceUnitsToClean = [];
      supaMap.forEach((monItem, nl) => {
        if (lastReplacementMap.has(nl)) {
          const rInfo = lastReplacementMap.get(nl);
          monItem.lastReplacedAt = rInfo.dateStr;
          monItem.lastEvidenceUrl = rInfo.evidenceUrl;
          monItem.evidence_url = rInfo.evidenceUrl;
          monItem.lastReplacedBy = rInfo.pic;
          monItem.replaceNotes = rInfo.keterangan;
        } else {
          if (monItem.lastReplacedAt || monItem.evidence_url || monItem.lastEvidenceUrl || monItem.lastReplacedBy) {
            orphanReplaceUnitsToClean.push(nl);
          }
          monItem.lastReplacedAt = null;
          monItem.lastEvidenceUrl = null;
          monItem.evidence_url = null;
          monItem.lastReplacedBy = null;
          monItem.replaceNotes = null;
        }
      });

      // Bersihkan data orphan di Supabase air_cleaner_monitoring dalam 1 batch query (hemat Log Ingestion)
      if (orphanReplaceUnitsToClean.length > 0 && state.supabaseClient) {
        state.supabaseClient.from('air_cleaner_monitoring').update({
          last_replaced_at: null,
          evidence_url: null,
          last_replaced_by: null,
          replace_notes: null,
          updated_at: new Date().toISOString()
        }).in('no_lambung', orphanReplaceUnitsToClean).then(() => {
          console.log('[Supabase Cleaned Orphan Replace Batch]', orphanReplaceUnitsToClean.length);
        }).catch(e => console.warn('[Supabase Clean Error]', e));
      }

      // Kelompokkan pekerjaan per unit, deduplikasi per tanggal (1 hari = maks 1 entri), dan gabungkan sesi SERVICE lintas hari berurutan
      const jobsByUnitMap = new Map();
      actualCompletedJobs.forEach(job => {
        const uLambung = String(job.noLambung || '').toUpperCase().trim();
        if (!uLambung || isUnitFromRomCluster(uLambung, job)) return;
        if (!jobsByUnitMap.has(uLambung)) jobsByUnitMap.set(uLambung, []);
        jobsByUnitMap.get(uLambung).push(job);
      });

      jobsByUnitMap.forEach((uJobs, uLambung) => {
        if (isUnitFromRomCluster(uLambung)) return;
        let monItem = supaMap.get(uLambung);
        if (!monItem) {
          const sampleType = uJobs[0]?.typeUnit || 'Unit';
          const resolvedType = resolveAirCleanerUnitType(uLambung, sampleType);
          if (!isEligibleAirCleanerUnit(uLambung, resolvedType)) return;
          monItem = {
            id: 'AC-' + uLambung,
            noLambung: uLambung,
            type: resolvedType,
            cleans: [],
            cleanRecords: [],
            dbCleans: [],
            dbStatus: 'Baik',
            serviceCode: '',
            status: 'Baik'
          };
          supaMap.set(uLambung, monItem);
        }

        const repInfo = lastReplacementMap.get(uLambung);
        const monExcludedKeys = Array.isArray(monItem.excludedKeys) ? monItem.excludedKeys : [];
        // 1. Kelompokkan berdasarkan tanggal kerja (prioritaskan tanggal jadwal/waktu sesuai aturan)
        const byDateMap = new Map();
        uJobs.forEach(job => {
          const rawDate = String(job.tanggal || job.tanggalRealisasi || '').split('T')[0].trim();
          if (!rawDate) return;
          const isoDate = rawDate.includes('/') ? rawDate.split('/').reverse().join('-') : rawDate;
          if (repInfo && isoDate <= repInfo.dateStr) return;
          if (isJobExcludedFromAirCleaner(job, isoDate, monExcludedKeys)) return;

          const jId = String(job.id || '');
          const isCac = jId.includes('-CAC-') || job.cat === 'aircleaner' || job.cat === 'air_cleaner' || job.cat === 'cac';
          const sfUpper = String(job.status_final || job.status || '').toUpperCase();
          const textPool = `${job.psType || ''} ${job.kondisi || ''} ${job.deskripsi || ''} ${job.keterangan || ''} ${job.serviceNotes || ''}`;
          const isService = sfUpper === 'SERVICE' || String(job.kondisi || '').toLowerCase().includes('service') || (!isCac && textPool.toLowerCase().includes('service'));
          const hasPhotos = Array.isArray(job.fotos) && job.fotos.some(p => p && String(p).trim() !== '');
          const score = (isCac ? 10 : 5) + (hasPhotos ? 4 : 0) + (sfUpper === 'ACHIEVED' || sfUpper === 'ACH' ? 2 : 1);

          if (!byDateMap.has(isoDate)) {
            byDateMap.set(isoDate, { isoDate, job, isService, isCac, hasPhotos, score, allJobIds: jId ? [jId] : [], allIsoDates: [isoDate] });
          } else {
            const cur = byDateMap.get(isoDate);
            if (jId && !cur.allJobIds.includes(jId)) cur.allJobIds.push(jId);
            if (score > cur.score) {
              cur.job = job;
              cur.isService = isService;
              cur.isCac = isCac;
              cur.hasPhotos = hasPhotos;
              cur.score = score;
            }
          }
        });

        // 2. Urutkan secara kronologis berdasarkan tanggal ISO
        const sortedDays = Array.from(byDateMap.values()).sort((a, b) => a.isoDate.localeCompare(b.isoDate));

        // 3. Gabungkan sesi SERVICE yang berlangsung lintas hari berurutan (diffDays === 1 dan keduanya SERVICE)
        const mergedDays = [];
        for (const itemDay of sortedDays) {
          if (mergedDays.length > 0) {
            const prev = mergedDays[mergedDays.length - 1];
            const d1 = new Date(prev.isoDate + 'T00:00:00Z');
            const d2 = new Date(itemDay.isoDate + 'T00:00:00Z');
            const diffDays = Math.round((d2 - d1) / (1000 * 60 * 60 * 24));
            if (diffDays === 1 && prev.isService && itemDay.isService) {
              const combIds = Array.from(new Set([...(prev.allJobIds || []), ...(itemDay.allJobIds || [])]));
              const combDates = Array.from(new Set([...(prev.allIsoDates || [prev.isoDate]), ...(itemDay.allIsoDates || [itemDay.isoDate])]));
              if (itemDay.isCac) {
                itemDay.allJobIds = combIds;
                itemDay.allIsoDates = combDates;
                mergedDays[mergedDays.length - 1] = itemDay;
              } else {
                prev.allJobIds = combIds;
                prev.allIsoDates = combDates;
              }
              continue;
            }
          }
          mergedDays.push(itemDay);
        }

        // 4. Masukkan ke cleans dan cleanRecords
        mergedDays.forEach(itemDay => {
          const job = itemDay.job;
          const parts = itemDay.isoDate.split('-');
          const formattedDate = (parts.length === 3) ? `${parts[2]}/${parts[1]}/${parts[0]}` : itemDay.isoDate;
          const textPool = `${job.psType || ''} ${job.kondisi || ''} ${job.deskripsi || ''} ${job.keterangan || ''} ${job.serviceNotes || ''}`;
          const psMatch = textPool.match(/PS\s*(\d+)/i);
          let sCode = '';
          if (psMatch) {
            sCode = 'PS' + psMatch[1];
          } else if (itemDay.isService) {
            sCode = 'SERVICE';
          }
          const entryText = sCode ? `${formattedDate} (${sCode})` : formattedDate;
          if (!monItem.cleans.some(c => c.startsWith(formattedDate))) {
            monItem.cleans.push(entryText);
            if (!Array.isArray(monItem.cleanRecords)) monItem.cleanRecords = [];
            monItem.cleanRecords.push({
              dateStr: formattedDate,
              isoDate: itemDay.isoDate,
              entryText: entryText,
              isService: itemDay.isService,
              jobId: job.id,
              job: job,
              mergedJobIds: Array.isArray(itemDay.allJobIds) ? [...itemDay.allJobIds] : (job.id ? [String(job.id)] : []),
              mergedIsoDates: Array.isArray(itemDay.allIsoDates) ? [...itemDay.allIsoDates] : [itemDay.isoDate]
            });
          }
          if (sCode) monItem.serviceCode = sCode;
        });
      });

      // Evaluasi status untuk SELURUH unit di supaMap dan sinkronkan ke DB jika ada koreksi
      const unitsToSyncToDb = [];
      supaMap.forEach(monItem => {
        // Urutkan cleans secara kronologis berdasarkan tanggal DD/MM/YYYY
        if (Array.isArray(monItem.cleans) && monItem.cleans.length > 1) {
          monItem.cleans.sort((a, b) => {
            const parseIso = s => {
              const m = String(s).match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
              if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
              return s;
            };
            return parseIso(a).localeCompare(parseIso(b));
          });
        }

        const isCoal = isAirCleanerUnitCoal(monItem.noLambung, monItem.type);
        const count = Array.isArray(monItem.cleans) ? monItem.cleans.length : 0;
        if (isCoal) {
          if (count <= 1) monItem.status = 'Baik';
          else if (count === 2) monItem.status = 'Peringatan';
          else monItem.status = 'Di Ganti';
        } else {
          if (count <= 4) monItem.status = 'Baik';
          else if (count === 5) monItem.status = 'Peringatan';
          else monItem.status = 'Di Ganti';
        }
        if (count === 0) monItem.serviceCode = '';

        if (hasFullHistorySSOT && monItem.fromSupa) {
          const expectedDbCleans = encodeAcCleansForDb(monItem.cleans, monItem.excludedKeys);
          const cleansChanged = JSON.stringify(expectedDbCleans) !== JSON.stringify(monItem.rawDbCleans || []);
          const statusChanged = monItem.status !== monItem.dbStatus;
          if (cleansChanged || statusChanged || monItem._hadLegacyLokasiExcl) {
            unitsToSyncToDb.push(monItem);
          }
        }
        delete monItem.rawDbCleans;
        delete monItem.dbCleans;
        delete monItem.dbStatus;
      });

      if (unitsToSyncToDb.length > 0 && typeof syncAirCleanerToSupabase === 'function') {
        unitsToSyncToDb.forEach(itemToSync => {
          syncAirCleanerToSupabase(itemToSync, { preserveRemoteExcluded: false }).catch(() => { });
        });
      }

      // Urutkan daftar monitoring: Unit yang paling mendekati pergantian air cleaner di paling atas (HANYA PC/Exca PPA & Dozer PPA)
      state.airCleanerMonitor = Array.from(supaMap.values())
        .filter(item => isEligibleAirCleanerUnit(item.noLambung, item))
        .sort((a, b) => {
          const scoreA = getAirCleanerUrgencyScore(a);
          const scoreB = getAirCleanerUrgencyScore(b);
          if (scoreB !== scoreA) {
            return scoreB - scoreA;
          }
          return (a.noLambung || '').localeCompare(b.noLambung || '', undefined, { numeric: true });
        });

      // Update cache lokal yang bersih (tanpa menyimpan objek job besar di dalam cleanRecords ke localStorage)
      try {
        const slimMonitorForStorage = state.airCleanerMonitor.map(m => {
          const copy = { ...m };
          delete copy.cleanRecords;
          return copy;
        });
        const acSavedOk = safeStorage.setItem('SE_AIR_CLEANER', JSON.stringify(slimMonitorForStorage));
        safeStorage.setItem('SE_AIR_CLEANER_TS', String(Date.now()));
        safeStorage.setItem('SE_AIR_CLEANER_VER', '13');
        if (acSavedOk && pendingAcFp && unitsToSyncToDb.length === 0 && orphanReplaceUnitsToClean.length === 0 && romUnitsInSupa.length === 0) {
          saveSupabaseFingerprint('SE_AIR_CLEANER_FP', pendingAcFp);
        } else {
          safeStorage.removeItem('SE_AIR_CLEANER_FP');
        }
      } catch (eStore) { }
      window._acRealtimeDirty = false;
      window._acSyncedThisSession = true;
      window._acNeedsFingerprintVerify = false;
      window._hasLoadedAirCleaner = true;
      if (typeof markTabsDirty === 'function') markTabsDirty('air-cleaner-monitor');

      if (state.activeTab === 'air-cleaner-monitor' && typeof renderAirCleanerMonitorTable === 'function') {
        renderAirCleanerMonitorTable();
        if (typeof markTabRendered === 'function') markTabRendered('air-cleaner-monitor');
      }
    } catch (err) {
      console.warn('[loadAirCleanerFromSupabase Exception]', err);
    }
  })();
  _acMonInFlight = runTask.finally(() => {
    _acMonInFlight = null;
  });
  return _acMonInFlight;
}
window.loadAirCleanerFromSupabase = loadAirCleanerFromSupabase;

// B. INBOUND REALTIME HANDLERS (SUPABASE WEBSOCKET -> MEMORI WEB) - ZERO-REFETCH (0 KB EXTRA EGRESS)
function handleRealtimeJobChange(payload) {
  const event = payload.eventType || (payload.new ? 'UPDATE' : 'DELETE');
  const row = payload.new || payload.job;
  const oldRow = payload.old;

  if (event === 'DELETE' && (oldRow?.id || payload.deletedId)) {
    const id = String(oldRow?.id || payload.deletedId);
    if (window.globalDataCache) {
      window.globalDataCache.jobs?.delete(id);
      window.globalDataCache.orderRequests?.delete(id);
    }
    if (state.lubetruckState?.jobs) state.lubetruckState.jobs = state.lubetruckState.jobs.filter(j => String(j.id) !== id);
    if (state.watertruckState?.jobs) state.watertruckState.jobs = state.watertruckState.jobs.filter(j => String(j.id) !== id);
    if (state.unscheduledLtJobs) state.unscheduledLtJobs = state.unscheduledLtJobs.filter(j => String(j.id) !== id);
    if (state.unscheduledWtJobs) state.unscheduledWtJobs = state.unscheduledWtJobs.filter(j => String(j.id) !== id);
    safeSaveTrimmedJobsToStorage();
    debouncedRefreshUI();
    return;
  }

  if (!row || (!row.id && !row.no_lambung && !row.noLambung)) return;
  const targetId = String(row.id || '');
  const targetCat = String(row.cat || '').toLowerCase().trim();
  const targetLambung = (row.no_lambung || row.noLambung || '').trim().toUpperCase();
  const targetDate = String(row.tanggal || row.tanggal_rencana || '').trim().split('T')[0];
  const targetShift = String((typeof extractShiftFromJob === 'function') ? extractShiftFromJob(row) : (row.shift || 1));
  const isWtRow = (targetId.startsWith('WT') || row.job_type === 'sch_wt' || ['coal', 'rom', 'non_coal'].includes(targetCat));
  const targetRound = isWtRow
    ? ((typeof getJobWashingRound === 'function')
      ? getJobWashingRound(row)
      : ((typeof extractRoundFromJob === 'function') ? extractRoundFromJob(row) : (/(?:^|[-_])W2(?:[-_]|$)/i.test(targetId) ? 2 : (parseInt(row.washing_round || row.washingRound, 10) || 1))))
    : 1;
  let existingJob = findJobById(targetId);
  // Fallback hanya boleh mencocokkan job lokal ber-ID sementara (JOB-/TMP-) agar TIDAK PERNAH menimpa job lain yang punya ID kanonikal berbeda!
  if (!existingJob && targetLambung && targetCat && !targetId.includes('-REQ-') && !targetId.startsWith('UNS')) {
    const pool = isWtRow ? (state.watertruckState?.jobs || []) : (state.lubetruckState?.jobs || []);
    existingJob = pool.find(j => {
      const curId = String(j.id || '').trim();
      const isTempOrLegacyId = (!curId || curId.startsWith('JOB-') || curId.startsWith('TMP-'));
      if (!isTempOrLegacyId) return false;
      if ((j.noLambung || '').trim().toUpperCase() !== targetLambung) return false;
      const jDate = String(j.tanggal || j.tanggal_rencana || '').trim().split('T')[0];
      if (!targetDate || !jDate || jDate !== targetDate) return false;
      const jShift = String((typeof extractShiftFromJob === 'function') ? extractShiftFromJob(j) : (j.shift || 1));
      if (jShift !== targetShift) return false;
      if (!j.cat || j.cat.toLowerCase().trim() !== targetCat) return false;
      if (isWtRow) {
        const jRound = (typeof getJobWashingRound === 'function')
          ? getJobWashingRound(j)
          : ((typeof extractRoundFromJob === 'function') ? extractRoundFromJob(j) : (parseInt(j.washingRound || j.washing_round, 10) || 1));
        if (jRound !== targetRound) return false;
      }
      return true;
    });
    if (existingJob && targetId && existingJob.id !== targetId) {
      if (window.globalDataCache?.jobs && existingJob.id) {
        window.globalDataCache.jobs.delete(String(existingJob.id));
      }
      existingJob.id = targetId;
    }
  }

  if (existingJob) {
    const isLocLocked = (typeof isJobLockedOrFinished === 'function') ? isJobLockedOrFinished(existingJob) : false;
    const isExecutionLocked = isLocLocked || existingJob.isLocked || existingJob.is_locked || Boolean(window._bgJobQueue?.[existingJob.id]) || ['ach', 'achieved', 'done', 'service', 'bd', 'parkir'].includes(String(existingJob.status || '').toLowerCase());

    // Mutasikan seluruh properti yang dikirim dari Supabase payload.new secara aman
    if (row.cat && !isExecutionLocked) existingJob.cat = row.cat;
    if (row.status && !window._bgJobQueue?.[existingJob.id]) existingJob.status = row.status;
    if (!window._bgJobQueue?.[existingJob.id]) {
      existingJob.isPending = Boolean(row.is_pending !== undefined ? row.is_pending : row.isPending);
      existingJob.isLocked = ['ach', 'achieved', 'done', 'service', 'bd', 'non_ach', 'non-ach', 'cancel', 'cancelled'].includes(String(existingJob.status || '').toLowerCase());
    }

    if (row.shift !== undefined && row.shift !== null) existingJob.shift = parseInt(row.shift, 10) || existingJob.shift;
    if (row.washing_round !== undefined && row.washing_round !== null) {
      existingJob.washingRound = parseInt(row.washing_round, 10) || existingJob.washingRound;
      existingJob.washing_round = existingJob.washingRound;
    } else if (/(?:^|[-_])W2(?:[-_]|$)/i.test(targetId)) {
      existingJob.washingRound = 2;
      existingJob.washing_round = 2;
    }

    if (row.cluster && !isExecutionLocked) existingJob.cluster = row.cluster;
    if (row.lokasi && !isExecutionLocked) existingJob.lokasi = row.lokasi;
    if ((row.waktu_rencana || row.waktu) && !isExecutionLocked) existingJob.waktu = row.waktu_rencana || row.waktu;

    if (!isExecutionLocked) {
      if (row.jam_start !== undefined || row.jamStart !== undefined) existingJob.jamStart = row.jam_start || row.jamStart || '';
      if (row.jam_end !== undefined || row.jamEnd !== undefined) existingJob.jamEnd = row.jam_end || row.jamEnd || '';
      if (row.keterangan !== undefined) existingJob.keterangan = row.keterangan || '';
      if (row.durasi !== null && row.durasi !== undefined) existingJob.durasi = row.durasi;
      if (row.unit_condition || row.unitCondition) existingJob.unitCondition = row.unit_condition || row.unitCondition;
    }
    if (row.no_lambung || row.noLambung) existingJob.noLambung = row.no_lambung || row.noLambung;

    if (!isExecutionLocked) {
      if (row.opt_name !== undefined || row.opt !== undefined) {
        const optVal = String(row.opt_name ?? row.opt ?? '-').trim() || '-';
        existingJob.opt = optVal;
        existingJob.opt_name = optVal;
      }
      if (row.mp1 !== undefined) {
        existingJob.mp1 = String(row.mp1 ?? '-').trim() || '-';
      }
      if (row.mp2 !== undefined) {
        existingJob.mp2 = String(row.mp2 ?? '-').trim() || '-';
      }

      if (row.armada_unit !== undefined || row.armada !== undefined || row.ltUnit !== undefined || row.wtUnit !== undefined) {
        const rawArmada = String(row.armada_unit ?? row.armada ?? row.ltUnit ?? row.wtUnit ?? '').trim();
        if (!rawArmada || rawArmada === '-') {
          existingJob.armada = '-';
          existingJob.ltUnit = '-';
          existingJob.wtUnit = '-';
          existingJob.armadaUnit = '-';
          existingJob.armada_unit = '-';
        } else {
          existingJob.armada = rawArmada;
          existingJob.armadaUnit = rawArmada;
          existingJob.armada_unit = rawArmada;
          existingJob.ltUnit = rawArmada;
          if (existingJob.targetType === 'WT' || targetId.startsWith('WTJ') || targetId.startsWith('WT-SCH') || targetId.startsWith('WT-')) {
            existingJob.wtUnit = rawArmada;
          }
        }
      }
    }

    const dateVal = row.tanggal || row.tanggalRealisasi;
    if (dateVal) {
      existingJob.tanggal = dateVal;
      existingJob.tanggalRealisasi = dateVal;
    }

    if (Array.isArray(row.fotos) && row.fotos.length > 0) {
      existingJob.fotos = row.fotos;
    } else if (row.service_notes && row.service_notes.startsWith('PHOTOS:')) {
      try {
        const parsed = JSON.parse(row.service_notes.slice(7));
        if (Array.isArray(parsed) && parsed.length > 0) {
          existingJob.fotos = parsed;
          safeStorage.setItem('SE_JOB_FOTOS_' + targetId, JSON.stringify(parsed));
          if (!state.jobPhotosMap) state.jobPhotosMap = {};
          state.jobPhotosMap[targetId] = parsed;
        }
      } catch (e) { }
      existingJob.serviceNotes = '';
    }

    if (window.globalDataCache?.jobs) {
      window.globalDataCache.jobs.set(targetId, existingJob);
    }
  } else {
    const newObj = mapSupabaseJobRowToModel(row);
    if (newObj) {
      const isReq = (targetId.includes('-REQ-') || targetId.startsWith('UNS') || row.job_type === 'unsch_wt' || row.job_type === 'unsch_lt' || row.cat === 'unscheduled' || row.service_type === 'Job Request' || Boolean(row.pemesan || row.nama_pemesan));
      const isWt = (targetId.startsWith('WT') || row.job_type === 'sch_wt' || row.job_type === 'unsch_wt' || row.job_type === 'water' || ['coal', 'rom', 'non_coal'].includes(row.cat) || row.service_type === 'watertruck');

      const isUnschWt = isReq && isWt;
      const isUnschLt = isReq && !isWt;
      const isSchWt = !isReq && isWt;
      const isSchLt = !isReq && !isWt;

      if (!isReq && typeof isJobAlreadyClosedInHistory === 'function' && isJobAlreadyClosedInHistory(newObj, state.jobHistory)) {
        return;
      }
      const pushIfMissing = (arr, item, unshift = false) => {
        if (!Array.isArray(arr) || arr.some(j => String(j.id) === targetId)) return;
        if (unshift) arr.unshift(item);
        else arr.push(item);
      };

      if (isUnschWt) pushIfMissing(state.unscheduledWtJobs, newObj, true);
      else if (isUnschLt) pushIfMissing(state.unscheduledLtJobs, newObj, true);
      else if (isSchWt) pushIfMissing(state.watertruckState.jobs, newObj, false);
      else pushIfMissing(state.lubetruckState.jobs, newObj, false);

      if (window.globalDataCache?.jobs) {
        window.globalDataCache.jobs.set(targetId, newObj);
      }
    }
  }

  safeSaveTrimmedJobsToStorage();
  debouncedRefreshUI();
}

function handleRealtimeOrderChange(payload) {
  const event = payload.eventType;
  const row = payload.new;
  const oldRow = payload.old;

  if (event === 'DELETE' && oldRow?.id) {
    const id = String(oldRow.id);
    if (window.globalDataCache?.orderRequests) {
      window.globalDataCache.orderRequests.delete(id);
    }
    state.unscheduledLtJobs = state.unscheduledLtJobs.filter(j => j.id !== id);
    state.unscheduledWtJobs = state.unscheduledWtJobs.filter(j => j.id !== id);
    if (state.orderRequests) {
      state.orderRequests = state.orderRequests.filter(o => o.id !== id);
    }
    debouncedRefreshUI();
    return;
  }

  if (!row || !row.id) return;
  const orderId = String(row.id);
  const existing = findJobById(orderId);

  if (existing) {
    if (row.status && row.status !== 'Pending') existing.status = row.status;
    if (row.deskripsi) existing.deskripsi = row.deskripsi;
  } else {
    const isWt = (row.service_type === 'watertruck' || orderId.startsWith('UNS-WT'));
    const orderObj = {
      id: orderId,
      tanggal: row.tanggal || getEffectiveTodayString(),
      waktu: row.jam || '08:00',
      serviceType: isWt ? 'watertruck' : 'lubetruck',
      shift: 1,
      cluster: row.cluster || 'Selatan',
      kondisi: row.keadaan_unit || 'ADD',
      typeUnit: getUnitTypeFromMaster(row.no_lambung, 'HAUL TRUCK'),
      noLambung: row.no_lambung || '',
      lokasi: row.lokasi || '',
      deskripsi: row.deskripsi || '',
      keterangan: row.deskripsi || '',
      namaPemesan: row.nama_pemesan || 'Pemohon Lapangan',
      createdBy: row.role_pemesan || 'user',
      createdByNrp: row.nrp_pemesan || '',
      createdByRole: row.role_pemesan || 'user',
      ltUnit: '-',
      opt: '-',
      mp1: '-',
      mp2: '-',
      hmUnit: '-',
      jamStart: '',
      jamEnd: '',
      fotos: [],
      status: row.status || '-',
      isPending: (row.status === 'Pending' || row.status === '-')
    };
    if (isWt) state.unscheduledWtJobs.unshift(orderObj);
    else state.unscheduledLtJobs.unshift(orderObj);

    if (window.globalDataCache?.orderRequests) {
      window.globalDataCache.orderRequests.set(orderId, orderObj);
    }
  }

  debouncedRefreshUI();
}

function handleRealtimeUnitChange(payload) {
  const event = payload.eventType;
  const row = payload.new;
  const oldRow = payload.old;

  if (event === 'DELETE' && (oldRow?.id || oldRow?.no_lambung)) {
    state.masterUnits = state.masterUnits.filter(u =>
      (!oldRow.id || u.id !== oldRow.id) &&
      (!oldRow.no_lambung || u.lambung.toUpperCase() !== oldRow.no_lambung.toUpperCase())
    );
    if (typeof safeSaveMasterUnitsToStorage === 'function') {
      safeSaveMasterUnitsToStorage({ updateTs: true, invalidateFp: true });
    } else {
      safeStorage.setItem('SE_MASTER_UNITS', JSON.stringify(state.masterUnits));
    }
    debouncedRefreshUI();
    return;
  }

  if (!row) return;
  const idx = state.masterUnits.findIndex(u => (u.id === row.id) || (u.lambung && u.lambung.toUpperCase() === (row.no_lambung || '').toUpperCase()));
  const formatted = {
    id: row.id || ('U-' + row.no_lambung),
    lambung: row.no_lambung || row.lambung,
    type: row.type_model || row.type || 'Unit',
    kategori: row.kategori || 'coal',
    cluster: row.cluster || 'Selatan',
    lokasi: row.lokasi || 'Pit Area',
    statusAktif: (row.status_aktif !== false && row.status !== 'Breakdown'),
    updatedAt: row.updated_at || new Date().toISOString()
  };

  const prevCluster = (idx !== -1 && state.masterUnits[idx]) ? (state.masterUnits[idx].cluster || '') : '';
  if (idx !== -1) {
    state.masterUnits[idx] = formatted;
  } else {
    state.masterUnits.push(formatted);
  }

  if (typeof safeSaveMasterUnitsToStorage === 'function') {
    safeSaveMasterUnitsToStorage({ updateTs: true, invalidateFp: true });
  } else {
    safeStorage.setItem('SE_MASTER_UNITS', JSON.stringify(state.masterUnits));
    safeStorage.setItem('SE_MASTER_UNITS_TS', String(Date.now()));
  }
  if (typeof propagateUnitLocationAndCluster === 'function' && formatted.lambung) {
    const oldP = (typeof getParentCluster === 'function') ? getParentCluster(prevCluster) : String(prevCluster).trim();
    const newP = (typeof getParentCluster === 'function') ? getParentCluster(formatted.cluster) : String(formatted.cluster).trim();
    const movedCluster = Boolean(oldP && newP && oldP.toLowerCase() !== newP.toLowerCase());
    propagateUnitLocationAndCluster(formatted.lambung, formatted.cluster, formatted.lokasi, false, movedCluster);
  } else if (typeof alignJobsWithMasterUnits === 'function') {
    alignJobsWithMasterUnits();
  }
  debouncedRefreshUI();
}

function handleRealtimeOperatorChange(payload) {
  const event = payload.eventType;
  const row = payload.new;
  const oldRow = payload.old;

  if (event === 'DELETE' && (oldRow?.nrp || oldRow?.id)) {
    const nrp = (oldRow.nrp || '').toUpperCase();
    state.masterOperators = state.masterOperators.filter(o => o.nrp.toUpperCase() !== nrp && o.id !== oldRow.id);
    safeStorage.setItem('SE_MASTER_OPERATORS', JSON.stringify(state.masterOperators));
    debouncedRefreshUI();
    return;
  }

  if (!row || !row.nrp) return;
  const idx = state.masterOperators.findIndex(o => o.nrp.toUpperCase() === row.nrp.toUpperCase());
  const formatted = {
    id: row.id || ('OPT-' + row.nrp),
    nrp: row.nrp,
    nama: row.nama || row.nrp,
    noWa: row.no_wa || row.noWa || '',
    jabatan: row.jabatan || 'Operator',
    cluster: row.cluster || 'Selatan',
    statusAktif: (row.status_aktif !== false)
  };

  if (idx !== -1) {
    state.masterOperators[idx] = formatted;
  } else {
    state.masterOperators.push(formatted);
  }

  safeStorage.setItem('SE_MASTER_OPERATORS', JSON.stringify(state.masterOperators));
  debouncedRefreshUI();
}

function handleRealtimeArmadaChange(payload) {
  const event = payload.eventType;
  const row = payload.new;
  const oldRow = payload.old;

  if (event === 'DELETE' && (oldRow?.unit || oldRow?.id)) {
    const u = (oldRow.unit || '').toUpperCase();
    state.masterArmada = state.masterArmada.filter(a => a.unit.toUpperCase() !== u && a.id !== oldRow.id);
    safeStorage.setItem('SE_MASTER_ARMADA', JSON.stringify(state.masterArmada));
    debouncedRefreshUI();
    return;
  }

  if (!row || !row.unit) return;
  const idx = state.masterArmada.findIndex(a => a.unit.toUpperCase() === row.unit.toUpperCase());
  const formatted = {
    id: row.id || ('ARM-' + row.unit),
    unit: row.unit,
    typeUnit: row.type_unit || (String(row.unit).toUpperCase().startsWith('WT') ? 'Water Truck' : 'Lubetruck'),
    cluster: (row.cluster || 'Selatan').replace(/^KGU\s+/i, '').trim(),
    status: row.status || 'Aktif',
    keterangan: row.keterangan || ''
  };

  if (idx !== -1) {
    state.masterArmada[idx] = formatted;
  } else {
    state.masterArmada.push(formatted);
  }

  safeStorage.setItem('SE_MASTER_ARMADA', JSON.stringify(state.masterArmada));
  if (typeof syncClusterAssignedFromMasterArmada === 'function') {
    syncClusterAssignedFromMasterArmada();
  }
  if (typeof renderManpowerDashboard === 'function') {
    renderManpowerDashboard();
  }
  debouncedRefreshUI();
}

function handleRealtimeRosterChange(payload) {
  const event = payload.eventType;
  const row = payload.new;
  const oldRow = payload.old;

  if (!Array.isArray(state.masterRoster)) state.masterRoster = [];

  if (event === 'DELETE' && oldRow?.id) {
    state.masterRoster = state.masterRoster.filter(r => String(r.id) !== String(oldRow.id));
    if (typeof saveMasterRosterToCache === 'function') {
      saveMasterRosterToCache(state.masterRoster);
    } else {
      try { safeStorage.setItem('SE_MASTER_ROSTER', JSON.stringify(state.masterRoster.slice(0, 1000))); } catch (e) { }
    }
    if (typeof renderDatabaseRosterTable === 'function') renderDatabaseRosterTable();
    return;
  }

  if (!row || !row.id) return;
  const formatted = {
    id: row.id,
    jenis: row.jenis || 'OPT',
    nrp: row.nrp || row.nik || '',
    nama: row.nama || '',
    unit: row.unit || '-',
    unitEfektif: row.unit_efektif || row.unit || '-',
    cluster: 'Selatan',
    periode: row.periode || (row.tanggal ? row.tanggal.substring(0, 7) : ''),
    tanggal: row.tanggal,
    shift: row.shift,
    kodeShift: row.kode_shift,
    isSpare: Boolean(row.is_spare)
  };

  const idx = state.masterRoster.findIndex(r => String(r.id) === String(row.id));
  if (idx !== -1) {
    state.masterRoster[idx] = formatted;
  } else {
    state.masterRoster.push(formatted);
  }

  if (typeof saveMasterRosterToCache === 'function') {
    saveMasterRosterToCache(state.masterRoster);
  } else {
    try { safeStorage.setItem('SE_MASTER_ROSTER', JSON.stringify(state.masterRoster.slice(0, 1000))); } catch (e) { }
  }

  if (typeof renderDatabaseRosterTable === 'function') {
    renderDatabaseRosterTable();
  }
}

function handleRealtimeClusterChange(payload) {
  const row = payload.new;
  if (!row || !row.cluster_name) return;
  if (row.armada_type === 'LT') {
    state.clusterLtAssigned[row.cluster_name] = row.assigned_units;
    safeStorage.setItem('SE_CLUSTER_LT', JSON.stringify(state.clusterLtAssigned));
  } else if (row.armada_type === 'WT') {
    state.clusterWtAssigned[row.cluster_name] = row.assigned_units;
    safeStorage.setItem('SE_CLUSTER_WT', JSON.stringify(state.clusterWtAssigned));
  }
  debouncedRefreshUI();
}

function handleRealtimeUserChange(payload) {
  const event = payload.eventType;
  const row = payload.new;
  const oldRow = payload.old;

  if (event === 'DELETE' && (oldRow?.nrp || oldRow?.id)) {
    const nrp = (oldRow.nrp || '').toUpperCase();
    state.masterUsers = state.masterUsers.filter(u => u.nrp.toUpperCase() !== nrp && u.id !== oldRow.id);
    safeStorage.setItem('SE_MASTER_USERS', JSON.stringify(state.masterUsers));
    debouncedRefreshUI();
    return;
  }

  if (!row || !row.nrp) return;
  const idx = state.masterUsers.findIndex(u => u.nrp.toUpperCase() === row.nrp.toUpperCase());
  const formatted = {
    id: row.id,
    nrp: row.nrp,
    nama: row.nama,
    role: row.role,
    jabatan: row.jabatan || 'Staff Operasional',
    noWa: row.no_wa || '',
    statusAktif: (row.status_aktif !== false)
  };

  if (idx !== -1) {
    state.masterUsers[idx] = formatted;
  } else {
    state.masterUsers.push(formatted);
  }

  safeStorage.setItem('SE_MASTER_USERS', JSON.stringify(state.masterUsers));
  debouncedRefreshUI();
}

// ============================================================================
// SURGICAL SINGLE-UNIT AIR CLEANER REALTIME SYNC (< 2 KB vs 500 KB Full Reload)
// Menarik ulang HANYA 1 unit yang mengalami UPDATE/DELETE di job_history_lt atau
// air_cleaner_replacements agar UI langsung akurat instan tanpa boros egress!
// ============================================================================
const _acSingleUnitSyncTimers = new Map();
let _acRtRenderTimer = null;

function scheduleAirCleanerRealtimeRender() {
  if (typeof markTabsDirty === 'function') markTabsDirty('air-cleaner-monitor');
  if (state.activeTab !== 'air-cleaner-monitor') return;
  if (_acRtRenderTimer) clearTimeout(_acRtRenderTimer);
  _acRtRenderTimer = setTimeout(() => {
    _acRtRenderTimer = null;
    if (state.activeTab !== 'air-cleaner-monitor') return;
    if (state.airCleanerCategoryTab === 'replace' && typeof renderAirCleanerReplacementsTable === 'function') {
      renderAirCleanerReplacementsTable();
    } else if (typeof renderAirCleanerMonitorTable === 'function') {
      renderAirCleanerMonitorTable();
    }
    if (typeof markTabRendered === 'function') markTabRendered('air-cleaner-monitor');
  }, 120);
}

function scheduleSingleAirCleanerUnitSync(noLambung) {
  const uKey = String(noLambung || '').toUpperCase().trim();
  if (!uKey || !state.supabaseClient) return;
  if (_acSingleUnitSyncTimers.has(uKey)) {
    clearTimeout(_acSingleUnitSyncTimers.get(uKey));
  }
  const timer = setTimeout(() => {
    _acSingleUnitSyncTimers.delete(uKey);
    refreshSingleAirCleanerUnitFromSupabase(uKey).catch(err => console.warn('[AC Surgical Sync Warn]', uKey, err));
  }, 250);
  _acSingleUnitSyncTimers.set(uKey, timer);
}

async function refreshSingleAirCleanerUnitFromSupabase(noLambung) {
  const uLambung = String(noLambung || '').toUpperCase().trim();
  if (!uLambung || !state.supabaseClient) return false;
  if (!Array.isArray(state.airCleanerMonitor) || state.airCleanerMonitor.length === 0) {
    window._acRealtimeDirty = true;
    if (state.activeTab === 'air-cleaner-monitor' && typeof loadAirCleanerFromSupabase === 'function') {
      return loadAirCleanerFromSupabase(true);
    }
    return false;
  }

  const AC_HIST_LIST_COLS = 'id,no_lambung,type_unit,cat,job_type,tanggal_rencana,shift_rencana,waktu_rencana,cluster,lokasi,armada_unit,opt_name,mp1,mp2,tanggal_eksekusi,jam_start,jam_end,durasi,hm_start,hm_end,hm_stop,hm_ready,status_final,keterangan,created_at';
  const [histRes, monRes] = await Promise.all([
    state.supabaseClient
      .from('job_history_lt')
      .select(AC_HIST_LIST_COLS)
      .eq('no_lambung', uLambung)
      .order('tanggal_rencana', { ascending: true })
      .limit(200),
    state.supabaseClient
      .from('air_cleaner_monitoring')
      .select(SUPABASE_AC_COLS)
      .eq('no_lambung', uLambung)
      .limit(1)
  ]);

  if (histRes.error) {
    console.warn('[refreshSingleAirCleanerUnitFromSupabase] hist error:', histRes.error.message);
    return false;
  }

  const unitHistRows = Array.isArray(histRes.data) ? histRes.data : [];
  if (!state.airCleanerJobCache) state.airCleanerJobCache = new Map();
  state.airCleanerJobCache.set(uLambung, unitHistRows);

  const monRow = (Array.isArray(monRes?.data) && monRes.data[0]) ? monRes.data[0] : null;
  const monExcludedKeys = monRow
    ? extractAcExcludedKeys(monRow.cleans, monRow.lokasi)
    : (state.airCleanerMonitor.find(m => String(m.noLambung || '').toUpperCase() === uLambung)?.excludedKeys || []);

  // Temukan tanggal replace terakhir untuk unit ini dari state.airCleanerReplacements
  let latestRep = null;
  (state.airCleanerReplacements || []).forEach(rep => {
    const rU = String(rep.no_lambung || rep.noLambung || '').trim().toUpperCase();
    if (rU !== uLambung) return;
    const rDate = String(rep.tanggal || (rep.created_at ? rep.created_at.slice(0, 10) : '')).trim();
    const rJam = String(rep.jam || '00:00').trim();
    const rTs = rep.created_at ? new Date(rep.created_at).getTime() : new Date((rDate || '') + 'T' + (rJam || '00:00') + ':00').getTime();
    if (!latestRep || rTs > latestRep.timestamp) {
      latestRep = {
        dateStr: rDate,
        timestamp: rTs,
        evidenceUrl: rep.evidence_url || rep.evidenceUrl || '',
        pic: rep.pic || '',
        keterangan: rep.keterangan || ''
      };
    }
  });

  // Saring & kelompokkan per tanggal menggunakan aturan baku yang sama dengan loadAirCleanerFromSupabase
  const byDateMap = new Map();
  unitHistRows.forEach(h => {
    const jId = String(h.id || '').trim();
    if (!jId || jId.startsWith('WT') || jId.includes('-GRS-') || jId.includes('-TUO-')) return;
    const cat = String(h.cat || '').toLowerCase().trim();
    if (['small', 'big', 'topup', 'top_up', 'coal', 'rom', 'non_coal'].includes(cat)) return;
    const sf = String(h.status_final || '').toUpperCase().trim();
    if (sf === 'BREAKDOWN' || sf === 'BD' || sf === 'NON_ACH' || sf === 'NON-ACH' || sf === 'CANCEL' || sf === 'CANCELLED') return;
    const isSvc = (sf === 'SERVICE');
    const isDone = (sf === 'ACHIEVED' || sf === 'ACH' || sf === 'DONE' || isSvc);
    if (!isDone) return;
    const isCac = jId.includes('-CAC-') || cat === 'aircleaner' || cat === 'air_cleaner' || cat === 'cac';
    const isReq = jId.includes('-REQ-') || cat === 'unscheduled';
    const ketLow = String(h.keterangan || '').toLowerCase();
    if (!isCac && !(isReq && (isSvc || ketLow.includes('air cleaner') || ketLow.includes('service')))) return;

    const rawDate = String(h.tanggal_rencana || h.tanggal_eksekusi || '').split('T')[0].trim();
    if (!rawDate) return;
    const isoDate = rawDate.includes('/') ? rawDate.split('/').reverse().join('-') : rawDate;
    if (latestRep && isoDate <= latestRep.dateStr) return;
    if (typeof isJobExcludedFromAirCleaner === 'function' && isJobExcludedFromAirCleaner(h, isoDate, monExcludedKeys)) return;

    const score = (isCac ? 10 : 5) + (sf === 'ACHIEVED' || sf === 'ACH' ? 2 : 1);
    if (!byDateMap.has(isoDate) || score > byDateMap.get(isoDate).score) {
      byDateMap.set(isoDate, { isoDate, h, isService: isSvc || (!isCac && ketLow.includes('service')), isCac, score });
    }
  });

  const sortedDays = Array.from(byDateMap.values()).sort((a, b) => a.isoDate.localeCompare(b.isoDate));
  const mergedDays = [];
  for (const itemDay of sortedDays) {
    if (mergedDays.length > 0) {
      const prev = mergedDays[mergedDays.length - 1];
      const d1 = new Date(prev.isoDate + 'T00:00:00Z');
      const d2 = new Date(itemDay.isoDate + 'T00:00:00Z');
      const diffDays = Math.round((d2 - d1) / 86400000);
      if (diffDays === 1 && prev.isService && itemDay.isService) {
        if (itemDay.isCac) mergedDays[mergedDays.length - 1] = itemDay;
        continue;
      }
    }
    mergedDays.push(itemDay);
  }

  const newCleans = [];
  let lastSvcCode = '';
  mergedDays.forEach(({ isoDate, h, isService }) => {
    const p = isoDate.split('-');
    const disp = (p.length === 3) ? `${p[2]}/${p[1]}/${p[0]}` : isoDate;
    let code = '';
    const psM = String(h.keterangan || '').match(/PS\s*(\d+)/i);
    if (psM) code = 'PS' + psM[1];
    else if (isService) code = 'SERVICE';
    if (code) lastSvcCode = code;
    newCleans.push(code ? `${disp} (${code})` : disp);
  });

  let monItem = state.airCleanerMonitor.find(m => String(m.noLambung || '').toUpperCase() === uLambung);
  if (!monItem) {
    const resolvedType = resolveAirCleanerUnitType(uLambung, monRow || unitHistRows[0]?.type_unit || 'Unit');
    if (!isEligibleAirCleanerUnit(uLambung, resolvedType)) return false;
    monItem = { id: 'AC-' + uLambung, noLambung: uLambung, type: resolvedType, cleans: [], cleanRecords: [], excludedKeys: monExcludedKeys, serviceCode: '', status: 'Baik' };
    state.airCleanerMonitor.push(monItem);
  }

  monItem.cleans = newCleans;
  monItem.cleanRecords = [];
  monItem.excludedKeys = monExcludedKeys;
  monItem.serviceCode = lastSvcCode;
  if (latestRep) {
    monItem.lastReplacedAt = latestRep.dateStr;
    monItem.lastEvidenceUrl = latestRep.evidenceUrl;
    monItem.evidence_url = latestRep.evidenceUrl;
    monItem.lastReplacedBy = latestRep.pic;
    monItem.replaceNotes = latestRep.keterangan;
  } else {
    monItem.lastReplacedAt = null;
    monItem.lastEvidenceUrl = null;
    monItem.evidence_url = null;
    monItem.lastReplacedBy = null;
    monItem.replaceNotes = null;
  }

  const isCoal = isAirCleanerUnitCoal(uLambung, monItem.type);
  const cnt = newCleans.length;
  monItem.status = isCoal
    ? (cnt >= 3 ? 'Di Ganti' : (cnt === 2 ? 'Peringatan' : 'Baik'))
    : (cnt >= 6 ? 'Di Ganti' : (cnt === 5 ? 'Peringatan' : 'Baik'));

  // Urutkan ulang sesuai urgensi agar unit merah/peringatan langsung naik ke atas
  state.airCleanerMonitor.sort((a, b) => {
    const scoreA = getAirCleanerUrgencyScore(a);
    const scoreB = getAirCleanerUrgencyScore(b);
    if (scoreB !== scoreA) return scoreB - scoreA;
    return (a.noLambung || '').localeCompare(b.noLambung || '', undefined, { numeric: true });
  });

  try {
    const slim = state.airCleanerMonitor.map(m => { const c = { ...m }; delete c.cleanRecords; return c; });
    safeStorage.setItem('SE_AIR_CLEANER', JSON.stringify(slim));
    safeStorage.setItem('SE_AIR_CLEANER_TS', String(Date.now()));
  } catch (e) { }

  scheduleAirCleanerRealtimeRender();
  return true;
}
window.refreshSingleAirCleanerUnitFromSupabase = refreshSingleAirCleanerUnitFromSupabase;

function handleRealtimeAirCleanerChange(payload) {
  if (!payload) return;
  const eventType = payload.eventType || (payload.new ? 'UPDATE' : 'DELETE');

  if (eventType === 'DELETE') {
    const delLambung = String(payload.old?.no_lambung || '').toUpperCase().trim();
    const delId = String(payload.old?.id || '');
    if (Array.isArray(state.airCleanerMonitor) && (delLambung || delId)) {
      const prevLen = state.airCleanerMonitor.length;
      state.airCleanerMonitor = state.airCleanerMonitor.filter(m =>
        (!delLambung || String(m.noLambung || '').toUpperCase().trim() !== delLambung) &&
        (!delId || String(m.id || '') !== delId)
      );
      if (state.airCleanerMonitor.length !== prevLen) {
        try {
          const slim = state.airCleanerMonitor.map(m => { const c = { ...m }; delete c.cleanRecords; return c; });
          safeStorage.setItem('SE_AIR_CLEANER', JSON.stringify(slim));
          safeStorage.setItem('SE_AIR_CLEANER_TS', String(Date.now()));
        } catch (e) { }
        scheduleAirCleanerRealtimeRender();
      }
    }
    return;
  }

  const row = payload?.new;
  if (!row || !row.no_lambung) return;
  const lambung = String(row.no_lambung).toUpperCase().trim();
  if (!isEligibleAirCleanerUnit(lambung, row)) {
    if (Array.isArray(state.airCleanerMonitor)) {
      const prevLen = state.airCleanerMonitor.length;
      state.airCleanerMonitor = state.airCleanerMonitor.filter(m => String(m.noLambung || '').toUpperCase().trim() !== lambung);
      if (state.airCleanerMonitor.length !== prevLen) {
        scheduleAirCleanerRealtimeRender();
      }
    }
    return;
  }
  if (!Array.isArray(state.airCleanerMonitor)) state.airCleanerMonitor = [];
  const cleanOnlyRt = (typeof stripAcExcludedFromCleans === 'function')
    ? stripAcExcludedFromCleans(row.cleans)
    : (Array.isArray(row.cleans) ? row.cleans : []);
  const excludedRt = (typeof extractAcExcludedKeys === 'function')
    ? extractAcExcludedKeys(row.cleans, row.lokasi)
    : ((typeof parseAcExcludedKeys === 'function') ? parseAcExcludedKeys(row.lokasi) : []);

  let item = state.airCleanerMonitor.find(m => String(m.noLambung || '').toUpperCase() === lambung);
  if (!item) {
    item = {
      id: row.id || ('AC-' + lambung),
      noLambung: lambung,
      type: row.type_model || (typeof getUnitTypeFromMaster === 'function' ? getUnitTypeFromMaster(lambung, 'Unit') : 'Unit'),
      cleans: cleanOnlyRt,
      cleanRecords: [],
      excludedKeys: excludedRt,
      serviceCode: row.service_code || '',
      status: row.status || 'Baik',
      lastReplacedAt: row.last_replaced_at || null,
      evidence_url: row.evidence_url || null,
      lastEvidenceUrl: row.evidence_url || null,
      lastReplacedBy: row.last_replaced_by || null,
      replaceNotes: row.replace_notes || null
    };
    state.airCleanerMonitor.push(item);
  } else {
    if (Array.isArray(row.cleans)) {
      item.cleans = cleanOnlyRt;
      item.cleanRecords = [];
    }
    if (Array.isArray(row.cleans) || row.lokasi !== undefined) {
      item.excludedKeys = excludedRt;
    }
    if (row.service_code !== undefined) item.serviceCode = row.service_code || '';
    if (row.status) item.status = row.status;
    if (row.last_replaced_at !== undefined) item.lastReplacedAt = row.last_replaced_at || null;
    if (row.evidence_url !== undefined) {
      item.evidence_url = row.evidence_url || null;
      item.lastEvidenceUrl = row.evidence_url || null;
    }
    if (row.last_replaced_by !== undefined) item.lastReplacedBy = row.last_replaced_by || null;
    if (row.replace_notes !== undefined) item.replaceNotes = row.replace_notes || null;
  }

  // Evaluasi ulang status konsisten dengan jumlah cleans terbaru (Coal 3x / Non-Coal 6x)
  if (Array.isArray(item.cleans) && typeof isAirCleanerUnitCoal === 'function') {
    const isCoal = isAirCleanerUnitCoal(lambung, item.type);
    const cnt = item.cleans.length;
    item.status = isCoal
      ? (cnt >= 3 ? 'Di Ganti' : (cnt === 2 ? 'Peringatan' : 'Baik'))
      : (cnt >= 6 ? 'Di Ganti' : (cnt === 5 ? 'Peringatan' : 'Baik'));
  }

  try {
    const slim = state.airCleanerMonitor.map(m => { const c = { ...m }; delete c.cleanRecords; return c; });
    safeStorage.setItem('SE_AIR_CLEANER', JSON.stringify(slim));
    safeStorage.setItem('SE_AIR_CLEANER_TS', String(Date.now()));
  } catch (e) { }
  scheduleAirCleanerRealtimeRender();
}

function handleRealtimeAirCleanerReplacementChange(payload) {
  if (!payload) return;
  const eventType = payload.eventType || (payload.new ? 'INSERT' : 'DELETE');
  const newRow = payload.new;
  const oldRow = payload.old;
  if (!Array.isArray(state.airCleanerReplacements)) state.airCleanerReplacements = [];

  if (eventType === 'DELETE') {
    const delId = String(oldRow?.id || '');
    const existingRep = delId ? state.airCleanerReplacements.find(r => String(r.id) === delId) : null;
    const delUnit = String(oldRow?.no_lambung || existingRep?.no_lambung || existingRep?.noLambung || '').toUpperCase().trim();
    if (delId) {
      state.airCleanerReplacements = state.airCleanerReplacements.filter(r => String(r.id) !== delId);
    }
    if (delUnit) {
      // Surgical 1-unit sync (< 2 KB) agar siklus unit terkait langsung dihitung ulang otomatis tanpa full reload
      scheduleSingleAirCleanerUnitSync(delUnit);
    } else {
      window._acRealtimeDirty = true;
      try { safeStorage.setItem('SE_AIR_CLEANER_TS', '0'); safeStorage.removeItem('SE_AIR_CLEANER_FP'); } catch (e) { }
    }
  } else if (newRow && newRow.id) {
    const rid = String(newRow.id);
    const idx = state.airCleanerReplacements.findIndex(r => String(r.id) === rid);
    if (idx !== -1) state.airCleanerReplacements[idx] = newRow;
    else state.airCleanerReplacements.unshift(newRow);

    const rUnit = String(newRow.no_lambung || '').toUpperCase().trim();
    if (rUnit && Array.isArray(state.airCleanerMonitor)) {
      const monItem = state.airCleanerMonitor.find(m => String(m.noLambung || '').toUpperCase() === rUnit);
      if (monItem) {
        monItem.cleans = [];
        monItem.cleanRecords = [];
        monItem.serviceCode = '';
        monItem.status = 'Baik';
        monItem.lastReplacedAt = newRow.tanggal || (newRow.created_at ? newRow.created_at.slice(0, 10) : monItem.lastReplacedAt);
        monItem.evidence_url = newRow.evidence_url || monItem.evidence_url || null;
        monItem.lastEvidenceUrl = monItem.evidence_url;
        monItem.lastReplacedBy = newRow.pic || monItem.lastReplacedBy || null;
        monItem.replaceNotes = newRow.keterangan || monItem.replaceNotes || null;
        try {
          const slim = state.airCleanerMonitor.map(m => { const c = { ...m }; delete c.cleanRecords; return c; });
          safeStorage.setItem('SE_AIR_CLEANER', JSON.stringify(slim));
        } catch (e) { }
      }
    }
  }

  try {
    safeStorage.setItem('SE_AC_REPLACEMENTS', JSON.stringify(state.airCleanerReplacements));
    safeStorage.setItem('SE_AC_REPLACEMENTS_TS', String(Date.now()));
  } catch (e) {
    try { safeStorage.setItem('SE_AC_REPLACEMENTS', JSON.stringify(state.airCleanerReplacements.slice(0, 300))); } catch (e2) { }
  }

  if (typeof markTabsDirty === 'function') markTabsDirty('air-cleaner-monitor');
  if (typeof updateAirCleanerTabButtons === 'function') updateAirCleanerTabButtons();
  if (state.activeTab === 'air-cleaner-monitor') {
    if (state.airCleanerCategoryTab === 'replace' && typeof renderAirCleanerReplacementsTable === 'function') {
      renderAirCleanerReplacementsTable();
    } else if (eventType === 'DELETE' && window._acRealtimeDirty && typeof loadAirCleanerFromSupabase === 'function') {
      if (window._acRtDeleteTimer) clearTimeout(window._acRtDeleteTimer);
      window._acRtDeleteTimer = setTimeout(() => loadAirCleanerFromSupabase(true), 800);
    } else {
      scheduleAirCleanerRealtimeRender();
    }
  }
}

// C. SINKRONISASI REALTIME SENTRAL DARI CLOUD SUPABASE (SELURUH DATA TANPA BATAS 1.000 & TANPA CACHE LOKAL)

/**
 * =========================================================================
 * 1. STRATEGI HOT-WINDOW FETCH (PANGKAS EGRESS 98%)
 * Hanya menarik data 14 hari terakhir + seluruh tiket berstatus aktif/pending.
 * Mengeliminasi penarikan tabel penuh yang menyebabkan lonjakan egress.
 * =========================================================================
 */
/**
 * =========================================================================
 * 1. STRATEGI HOT-WINDOW FETCH TERFOKUS (ANTI-EMPTY, PANGKAS EGRESS 98%)
 * Menarik data dalam rentang aktif: 14 hari ke belakang s/d 7 hari ke depan (Mining Week Aktif)
 * + seluruh tiket berstatus aktif/pending di luar rentang.
 * Mencegah data hari ini terpotong oleh jadwal akhir bulan.
 * =========================================================================
 */
function getHotWindowRange() {
  const todayStr = getEffectiveTodayString();
  const userRole = state.currentUser?.role || 'user';
  const isFieldOperator = (userRole === 'mp_lt' || userRole === 'mp_wt' || userRole === 'oilman' || userRole === 'washingman' || userRole === 'operator' || userRole === 'user');

  // Operator lapangan: Tarik jadwal 7 hari ke belakang s/d H+1 (tiket pending/open >7 hari tetap ikut ditarik via query pending)
  if (isFieldOperator) {
    const dStart = new Date(todayStr);
    dStart.setDate(dStart.getDate() - 7);
    const startDate = dStart.toISOString().split('T')[0];

    const dEnd = new Date(todayStr);
    dEnd.setDate(dEnd.getDate() + 1);
    const endDate = dEnd.toISOString().split('T')[0];

    return { startDate, endDate, todayStr };
  }

  // Admin & Base Control: Dipersempit ke -7 s/d +7 hari (15 hari); tanggal lebih lama/jauh otomatis ditarik on-demand saat filter digeser
  const dStart = new Date(todayStr);
  dStart.setDate(dStart.getDate() - 7);
  const startDate = dStart.toISOString().split('T')[0];

  const dEnd = new Date(todayStr);
  dEnd.setDate(dEnd.getDate() + 7);
  const endDate = dEnd.toISOString().split('T')[0];

  return { startDate, endDate, todayStr };
}
window.getHotWindowRange = getHotWindowRange;

/**
 * =========================================================================
 * SINKRONISASI DATA SUPABASE (HOT-WINDOW + FULL RECONCILIATION)
 * 1. Zero Loading Time: Muat cache lokal seketika saat startup.
 * 2. Full Database Reconciliation: Sinkronisasi 100% data riil Supabase.
 *    - Menghapus tuntas data hantu yang sudah didelete di database cloud.
 *    - Menarik seluruh jadwal greasing (SCH) & air cleaner dalam rentang operasional.
 * 3. Egress Ultra-Hemat: Menggunakan kolom ringkas (Strict No SELECT *).
 * =========================================================================
 */
async function getJobsWithCache(force = false) {
  if (!state.supabaseClient) return;

  window.globalDataCache = window.globalDataCache || {
    jobs: new Map(),
    orderRequests: new Map(),
    loadedDates: new Set(),
    lastFetchTime: 0,
    isFetchingActiveJobs: false,
    isFetchingArchive: false
  };

  const now = Date.now();
  const lastFetch = window.globalDataCache.lastFetchTime || 0;
  // THROTTLE GUARD: Cegah query berulang dalam jeda 5 menit (300.000 ms) kecuali dipaksa (force)
  if (!force && lastFetch > 0 && (now - lastFetch < 300000)) {
    return Array.from(window.globalDataCache.jobs.values());
  }

  // CONCURRENCY GUARD: Mencegah multi-fetch berjalan bersamaan saat koneksi lambat
  if (window.globalDataCache.isFetchingActiveJobs && !force) {
    return Array.from(window.globalDataCache.jobs.values());
  }
  window.globalDataCache.isFetchingActiveJobs = true;
  window.globalDataCache.lastFetchTime = now;

  // 1. TAMPILAN INSTAN DARI CACHE LOKAL (Zero Loading Time)
  const cachedJobsJson = safeStorage.getItem('SE_TRIMMED_JOBS_CACHE') || safeStorage.getItem('SE_JOBS_CACHE');
  const cachedOrdersJson = safeStorage.getItem('SE_ORDERS_CACHE');

  if (cachedJobsJson && !force) {
    try {
      const parsedJobs = JSON.parse(cachedJobsJson);
      if (Array.isArray(parsedJobs) && parsedJobs.length > 0) {
        parsedJobs.forEach(j => {
          if (j && j.id) {
            window.globalDataCache.jobs.set(String(j.id), j);
            // Jangan tandai loadedDates di sini agar fetch Supabase tetap melengkapi seluruh baris
          }
        });
      }
    } catch (e) { }
  }

  if (cachedOrdersJson && !force) {
    try {
      const parsedOrders = JSON.parse(cachedOrdersJson);
      if (Array.isArray(parsedOrders) && parsedOrders.length > 0) {
        parsedOrders.forEach(o => {
          if (o && o.id) {
            window.globalDataCache.orderRequests.set(String(o.id), o);
            window.globalDataCache.jobs.set(String(o.id), o);
          }
        });
      }
    } catch (e) { }
  }

  // Render awal cepat dari storage lokal jika ada
  syncGlobalCacheToState(); if (typeof healCrossCategoryScheduleCollisions === 'function') healCrossCategoryScheduleCollisions();
  debouncedRefreshUI();

  // DELTA BOOT HEMAT KUOTA: jika cache lokal segar (< 20 menit), cukup delta catch-up (bukan full pull 14 hari)
  const _savedJobsSyncIso = safeStorage.getItem('SE_JOBS_LAST_SYNC_TS') || '';
  const _savedJobsSyncMs = _savedJobsSyncIso ? Date.parse(_savedJobsSyncIso) : 0;
  const _hasLocalCachedJobs = Boolean(window.globalDataCache?.jobs && window.globalDataCache.jobs.size > 0);
  if (!force && _hasLocalCachedJobs && _savedJobsSyncMs > 0 && (Date.now() - _savedJobsSyncMs < 1200000) && typeof syncDeltaSinceLastActive === 'function') {
    const { startDate: _hwS, endDate: _hwE } = (typeof getHotWindowRange === 'function')
      ? getHotWindowRange()
      : { startDate: '', endDate: '' };
    if (_hwS && _hwE) {
      let curD = new Date(_hwS);
      const endD = new Date(_hwE);
      let g = 0;
      while (!isNaN(curD.getTime()) && !isNaN(endD.getTime()) && curD <= endD && g < 60) {
        g++;
        window.globalDataCache.loadedDates.add(curD.toISOString().split('T')[0]);
        curD.setDate(curD.getDate() + 1);
      }
    }
    window._lastJobDeltaSyncIso = _savedJobsSyncIso;
    window.globalDataCache.isFetchingActiveJobs = false;
    window.globalDataCache.lastFetchTime = Date.now();
    state._initialJobsReconciled = true;
    await syncDeltaSinceLastActive('boot_delta', true);
    console.log('[Supabase Delta Boot OK] Cache lokal segar (< 20 mnt), skip full pull 14 hari.');
    return Array.from(window.globalDataCache.jobs.values());
  }

  try {
    const currentIso = new Date().toISOString();
    const { startDate, endDate, todayStr } = (typeof getHotWindowRange === 'function')
      ? getHotWindowRange()
      : { startDate: '2026-10-11', endDate: '2026-10-25', todayStr: getEffectiveTodayString() };

    console.log('[Supabase Data Sync] Mengambil data Hot-Window: ' + startDate + ' s/d ' + endDate + ' (Hari ini: ' + todayStr + ')...');

    let cloudLtJobs = [];
    let cloudWtJobs = [];
    let ltSuccess = false;
    let wtSuccess = false;

    // ROLE-SCOPED + GABUNG QUERY HOT-WINDOW & PENDING (hemat 50-75% HTTP Log Ingestion!)
    // - Operator LT (mp_lt/oilman): 1 query jobs_lt saja
    // - Operator WT (mp_wt/washingman): 1 query jobs_wt saja
    // - Admin/BaseControl/Track/Planner: 2 query (jobs_lt + jobs_wt) menggantikan 4 query terpisah
    const _syncRole = String(state.currentUser?.role || '').toLowerCase().trim();
    const _isLtOnlyRole = (_syncRole === 'mp_lt' || _syncRole === 'oilman');
    const _isWtOnlyRole = (_syncRole === 'mp_wt' || _syncRole === 'washingman');
    const _needLt = !_isWtOnlyRole;
    const _needWt = !_isLtOnlyRole;
    const _combinedActiveOrFilter = `and(tanggal.gte.${startDate},tanggal.lte.${endDate}),and(tanggal.lt.${startDate},is_pending.eq.true),and(tanggal.lt.${startDate},status.eq.scheduled),and(tanggal.lt.${startDate},status.eq.pending),and(tanggal.lt.${startDate},status.eq.open),and(tanggal.lt.${startDate},status.eq.in_progress),and(tanggal.lt.${startDate},status.eq.-)`;

    const [resLt, resWt] = await Promise.allSettled([
      _needLt
        ? fetchAllPagedSupabaseRows('jobs_lt', SUPABASE_JOB_LIST_COLS, q => q.or(_combinedActiveOrFilter), { orderCol: 'tanggal', ascending: true, maxRows: 5000 })
        : Promise.resolve({ skipped: true, data: [], error: null }),
      _needWt
        ? fetchAllPagedSupabaseRows('jobs_wt', SUPABASE_JOB_LIST_COLS, q => q.or(_combinedActiveOrFilter), { orderCol: 'tanggal', ascending: true, maxRows: 5000 })
        : Promise.resolve({ skipped: true, data: [], error: null })
    ]);

    if (_needLt) {
      if (resLt.status === 'fulfilled' && !resLt.value.error && Array.isArray(resLt.value.data)) {
        ltSuccess = true;
        cloudLtJobs = resLt.value.data;
      } else {
        console.warn('[Supabase Sync jobs_lt Error]:', resLt.value?.error || resLt.reason);
      }
    }

    if (_needWt) {
      if (resWt.status === 'fulfilled' && !resWt.value.error && Array.isArray(resWt.value.data)) {
        wtSuccess = true;
        cloudWtJobs = resWt.value.data;
      } else {
        console.warn('[Supabase Sync jobs_wt Error]:', resWt.value?.error || resWt.reason);
      }
    }

    // Fallback: Jika seluruh tabel fisik yang dibutuhkan gagal (misal skema belum termigrasi), gunakan view jobs
    if ((!_needLt || !ltSuccess) && (!_needWt || !wtSuccess) && (_needLt || _needWt)) {
      console.log('[Supabase Sync Fallback] Menggunakan view jobs...');
      const { data: viewData, error: viewError } = await fetchAllPagedSupabaseRows('jobs', SUPABASE_JOB_LIST_COLS, q => q.gte('tanggal', startDate).lte('tanggal', endDate), { orderCol: 'tanggal', ascending: true });

      if (!viewError && Array.isArray(viewData)) {
        ltSuccess = true;
        wtSuccess = true;
        viewData.forEach(j => {
          const uid = String(j.id || '').toUpperCase();
          const isLtPfx = /^(LT-|PLT-|UNS-LT|LTJ)/i.test(uid);
          const isWtPfx = /^(WT-|PWT-|UNS-WT|WTJ)/i.test(uid);
          const isWt = isLtPfx ? false : (isWtPfx || j.targetType === 'WT' || ['coal', 'rom', 'non_coal', 'noncoal'].includes(String(j.cat || '').toLowerCase().trim()));
          if (isWt) cloudWtJobs.push(j);
          else cloudLtJobs.push(j);
        });
      }
    }

    // =========================================================================
    // REKONSILIASI AKURAT ANTI-ZOMBIE (LT & WT INDEPENDEN, PREFIX-SAFE)
    // =========================================================================
    const isCachedJobWt = (jId, jObj) => {
      const uid = String(jId || '').toUpperCase();
      if (/^(LT-|PLT-|UNS-LT|LTJ)/i.test(uid)) return false;
      if (/^(WT-|PWT-|UNS-WT|WTJ)/i.test(uid)) return true;
      const cLow = String(jObj?.cat || '').toLowerCase().trim();
      return ['coal', 'rom', 'non_coal', 'noncoal'].includes(cLow) || jObj?.targetType === 'WT' || jObj?.job_type === 'sch_wt';
    };

    if (ltSuccess) {
      const cloudLtIds = new Set(cloudLtJobs.map(j => String(j.id)));
      for (const [jId, jObj] of Array.from(window.globalDataCache.jobs.entries())) {
        if (String(jId).startsWith('UNS-') || window.globalDataCache.orderRequests.has(jId)) continue;
        if (window._bgJobQueue && window._bgJobQueue[jId]) continue; // Jangan hapus jika sedang upload background
        if (typeof _jobSyncQueue !== 'undefined' && _jobSyncQueue.has(jId)) continue; // Jangan hapus jika ada di sync queue
        if (jObj?.actionTimestamp && (Date.now() - jObj.actionTimestamp < 60000)) continue; // Proteksi 60 detik untuk job lokal baru
        const jDate = jObj?.tanggal || '';
        const isLtJob = !isCachedJobWt(jId, jObj) && (
          ['small', 'digger', 'aircleaner', 'air_cleaner', 'topup', 'topup_oil'].includes(String(jObj?.cat || '').toLowerCase().trim()) ||
          /^(LT-|PLT-|LTJ)/i.test(String(jId)) ||
          jObj?.targetType === 'LT' ||
          jObj?.job_type === 'sch_lt'
        );
        if (isLtJob) {
          if (force || (jDate <= endDate) || !jDate || jObj.isPending) {
            if (!cloudLtIds.has(jId)) {
              // Job ini telah dihapus di tabel jobs_lt cloud
              window.globalDataCache.jobs.delete(jId);
            }
          }
        }
      }
      cloudLtJobs.forEach(row => {
        const jobObj = mapSupabaseJobRowToModel(row);
        if (jobObj && jobObj.id) {
          const jId = String(jobObj.id);
          const existing = window.globalDataCache?.jobs?.get(jId);
          if (existing) {
            const isLockedOrBg = existing.isLocked || existing.is_locked ||
              Boolean(window._bgJobQueue && window._bgJobQueue[jId]) ||
              ['ach', 'achieved', 'done', 'service', 'bd', 'parkir'].includes(String(existing.status || '').toLowerCase());
            if (isLockedOrBg) return;
          }
          window.globalDataCache.jobs.set(jId, jobObj);
        }
      });
    }

    if (wtSuccess) {
      const cloudWtIds = new Set(cloudWtJobs.map(j => String(j.id)));
      for (const [jId, jObj] of Array.from(window.globalDataCache.jobs.entries())) {
        if (String(jId).startsWith('UNS-') || window.globalDataCache.orderRequests.has(jId)) continue;
        if (window._bgJobQueue && window._bgJobQueue[jId]) continue; // Jangan hapus jika sedang upload background
        if (typeof _jobSyncQueue !== 'undefined' && _jobSyncQueue.has(jId)) continue; // Jangan hapus jika ada di sync queue
        if (jObj?.actionTimestamp && (Date.now() - jObj.actionTimestamp < 60000)) continue; // Proteksi 60 detik untuk job lokal baru
        const jDate = jObj?.tanggal || '';
        const isWtJob = isCachedJobWt(jId, jObj);
        if (isWtJob) {
          if (force || (jDate <= endDate) || !jDate || jObj.isPending) {
            if (!cloudWtIds.has(jId)) {
              // Job ini telah dihapus di tabel jobs_wt cloud
              window.globalDataCache.jobs.delete(jId);
            }
          }
        }
      }
      cloudWtJobs.forEach(row => {
        const jobObj = mapSupabaseJobRowToModel(row);
        if (jobObj && jobObj.id) {
          const jId = String(jobObj.id);
          const existing = window.globalDataCache?.jobs?.get(jId);
          if (existing) {
            const isLockedOrBg = existing.isLocked || existing.is_locked ||
              Boolean(window._bgJobQueue && window._bgJobQueue[jId]) ||
              ['ach', 'achieved', 'done', 'service', 'bd', 'parkir'].includes(String(existing.status || '').toLowerCase());
            if (isLockedOrBg) return;
          }
          window.globalDataCache.jobs.set(jId, jobObj);
        }
      });
    }

    // Tandai seluruh tanggal dalam rentang Hot-Window sebagai fully loaded sesuai tabel yang dibutuhkan role pengguna
    if ((!_needLt || ltSuccess) && (!_needWt || wtSuccess)) {
      let curD = new Date(startDate);
      const endD = new Date(endDate);
      while (curD <= endD) {
        window.globalDataCache.loadedDates.add(curD.toISOString().split('T')[0]);
        curD.setDate(curD.getDate() + 1);
      }
      window._lastJobDeltaSyncIso = currentIso;
      window._lastDeltaSyncAt = Date.now();
    }

    if (typeof reconcileActiveJobsAgainstHistory === 'function') {
      await reconcileActiveJobsAgainstHistory(false);
    }
    state._initialJobsReconciled = true;
    safeSaveTrimmedJobsToStorage();
    console.log(`[Supabase Jobs Sync OK] Cloud LT: ${cloudLtJobs.length}, Cloud WT: ${cloudWtJobs.length}. Total RAM: ${window.globalDataCache.jobs.size} jobs.`);

    safeStorage.setItem('SE_JOBS_LAST_SYNC_TS', currentIso);
    if (typeof alignJobsWithMasterUnits === 'function') alignJobsWithMasterUnits();
    syncGlobalCacheToState();
    if (typeof alignJobsWithMasterUnits === 'function') alignJobsWithMasterUnits();
    if (typeof healCrossCategoryScheduleCollisions === 'function') healCrossCategoryScheduleCollisions();
    refreshActiveTable();
    debouncedRefreshUI();
  } catch (err) {
    console.warn('[getJobsWithCache Exception]', err);
  } finally {
    if (window.globalDataCache) {
      window.globalDataCache.isFetchingActiveJobs = false;
      window.globalDataCache.lastFetchTime = Date.now();
    }
  }
}
window.getJobsWithCache = getJobsWithCache;
window.loadJobsFromSupabase = getJobsWithCache; // Kompatibilitas panggilan lama

/**
 * =========================================================================
 * 2. STRATEGI ON-DEMAND ARCHIVE FETCH
 * Menarik data historis di luar 14 hari atau berdasarkan pencarian keyword hanya saat dibutuhkan.
 * Mencegah egress berlebih dengan RAM caching dan paginasi bertahap .range(from, to).
 * =========================================================================
 */
async function fetchArchiveJobsOnDemand(startDate, endDate, keyword = '') {
  if (!state.supabaseClient) return [];
  if (window.globalDataCache?.isFetchingArchive) return [];

  const cleanKw = String(keyword || '').replace(/[,()%]/g, ' ').trim();

  // Periksa apakah rentang tanggal sudah ada di RAM cache; jika hanya sebagian tanggal yang kurang, sempitkan query ke sub-rentang yang kurang saja
  let effStartDate = startDate;
  let effEndDate = endDate;
  if (startDate && endDate && !cleanKw) {
    let missingMin = '';
    let missingMax = '';
    let cur = new Date(startDate);
    const endD = new Date(endDate);
    let guard = 0;
    while (!isNaN(cur.getTime()) && !isNaN(endD.getTime()) && cur <= endD && guard < 120) {
      guard++;
      const dStr = cur.toISOString().split('T')[0];
      if (!window.globalDataCache?.loadedDates?.has(dStr)) {
        if (!missingMin) missingMin = dStr;
        missingMax = dStr;
      }
      cur.setDate(cur.getDate() + 1);
    }
    if (!missingMin && guard > 0) {
      console.log(`[Archive Cache Hit] Rentang ${startDate} s/d ${endDate} sudah ada di RAM cache, 0 KB Egress!`);
      return Array.from(window.globalDataCache.jobs.values());
    }
    if (missingMin && missingMax) {
      effStartDate = missingMin;
      effEndDate = missingMax;
    }
  }

  window.globalDataCache.isFetchingArchive = true;
  const archiveLoadingIndicator = document.getElementById('archive-loading-indicator');
  if (archiveLoadingIndicator) archiveLoadingIndicator.classList.remove('hidden');

  try {
    console.log(`[On-Demand Archive Fetch] Menarik data arsip: ${effStartDate || 'all'} s/d ${effEndDate || 'all'}, keyword: "${cleanKw}"...`);
    const CHUNK_SIZE = 1000;

    async function fetchArchiveFromTable(tblName) {
      let currentOffset = 0;
      let keepFetching = true;
      let iteration = 0;
      let rows = [];
      let tableMissing = false;
      let hadError = false;

      while (keepFetching && iteration < 30) {
        iteration++;
        let query = state.supabaseClient
          .from(tblName)
          .select(SUPABASE_JOB_LIST_COLS);

        if (effStartDate) query = query.gte('tanggal', effStartDate);
        if (effEndDate) query = query.lte('tanggal', effEndDate);
        if (cleanKw) {
          query = query.or(`no_lambung.ilike.%${cleanKw}%,lokasi.ilike.%${cleanKw}%,opt_name.ilike.%${cleanKw}%,pemesan.ilike.%${cleanKw}%`);
        }

        query = query.order('tanggal', { ascending: false }).range(currentOffset, currentOffset + CHUNK_SIZE - 1);

        const { data, error } = await query;
        if (error) {
          const msg = String(error.message || '');
          if (error.code === 'PGRST205' || error.code === '42P01' || msg.includes('does not exist') || msg.includes('relation')) {
            tableMissing = true;
          } else {
            console.warn(`[Archive Fetch Error] ${tblName}:`, msg);
          }
          hadError = true;
          break;
        }

        if (Array.isArray(data) && data.length > 0) {
          rows = rows.concat(data);
          if (data.length < CHUNK_SIZE) {
            keepFetching = false;
          } else {
            currentOffset += data.length;
          }
        } else {
          keepFetching = false;
        }
      }
      return { rows, hadError, tableMissing };
    }

    const [ltRes, wtRes] = await Promise.all([
      fetchArchiveFromTable('jobs_lt'),
      fetchArchiveFromTable('jobs_wt')
    ]);

    let fetchedRows = [];
    let fetchHadError = false;

    if (ltRes.tableMissing && wtRes.tableMissing) {
      const fbRes = await fetchArchiveFromTable('jobs');
      fetchedRows = fbRes.rows;
      fetchHadError = fbRes.hadError;
    } else {
      if (!ltRes.tableMissing) fetchedRows = fetchedRows.concat(ltRes.rows);
      if (!wtRes.tableMissing) fetchedRows = fetchedRows.concat(wtRes.rows);
      fetchHadError = (!ltRes.tableMissing && ltRes.hadError) || (!wtRes.tableMissing && wtRes.hadError);
    }

    // Gabungkan ke RAM cache
    fetchedRows.forEach(row => {
      const jobObj = mapSupabaseJobRowToModel(row);
      if (jobObj && jobObj.id) {
        const jId = String(jobObj.id);
        const existing = window.globalDataCache?.jobs?.get(jId);
        if (existing) {
          const isLockedOrBg = existing.isLocked || existing.is_locked ||
            Boolean(window._bgJobQueue && window._bgJobQueue[jId]) ||
            ['ach', 'achieved', 'done', 'service', 'bd', 'parkir'].includes(String(existing.status || '').toLowerCase());
          if (isLockedOrBg) return;
        }
        window.globalDataCache.jobs.set(jId, jobObj);
        if (!cleanKw && !fetchHadError && jobObj.tanggal) window.globalDataCache.loadedDates.add(jobObj.tanggal);
      }
    });

    // Tandai rentang tanggal sebagai ter-load HANYA jika fetch utuh (tanpa keyword & tanpa error)
    if (!cleanKw && !fetchHadError && startDate && endDate) {
      let cur = new Date(startDate);
      const endD = new Date(endDate);
      let guard = 0;
      while (!isNaN(cur.getTime()) && !isNaN(endD.getTime()) && cur <= endD && guard < 120) {
        guard++;
        window.globalDataCache.loadedDates.add(cur.toISOString().split('T')[0]);
        cur.setDate(cur.getDate() + 1);
      }
    }

    // Sinkronkan ke state
    syncGlobalCacheToState(); if (typeof healCrossCategoryScheduleCollisions === 'function') healCrossCategoryScheduleCollisions();
    console.log(`[On-Demand Archive Fetch OK] Berhasil memuat ${fetchedRows.length} baris data arsip. Total RAM cache: ${window.globalDataCache.jobs.size} jobs.`);

    debouncedRefreshUI();
    return Array.from(window.globalDataCache.jobs.values());
  } catch (err) {
    console.warn('[On-Demand Archive Fetch Exception]', err);
    return [];
  } finally {
    window.globalDataCache.isFetchingArchive = false;
    if (archiveLoadingIndicator) archiveLoadingIndicator.classList.add('hidden');
  }
}
window.fetchArchiveJobsOnDemand = fetchArchiveJobsOnDemand;

// D. SINGLE WEBSOCKET CHANNEL SUBSCRIPTION & SINGLECHANNEL GUARD
let reconnectRealtimeTimeout = null;
let isRealtimeSubscribed = false;

function setupSupabaseRealtimeListener() {
  if (!state.supabaseClient) return;

  // SINGLE-CHANNEL GUARD: Cegah duplikasi koneksi WebSocket jika sudah aktif/menyambung
  if (realtimeChannel) {
    const chState = realtimeChannel.state;
    if (chState === 'joined' || chState === 'joining') {
      console.log('[Realtime SingleChannel Guard] Channel WebSocket sudah aktif (' + chState + '), melewati inisialisasi ulang.');
      return;
    }
    try {
      state.supabaseClient.removeChannel(realtimeChannel);
    } catch (e) { }
    realtimeChannel = null;
  }

  if (reconnectRealtimeTimeout) {
    clearTimeout(reconnectRealtimeTimeout);
    reconnectRealtimeTimeout = null;
  }

  // =========================================================================
  // REALTIME MINIMALIS (SIGNAL BROADCAST ONLY - ATURAN 4)
  // Menghilangkan replikasi berat postgres_changes pada tabel transaksi jobs
  // Hanya mendengarkan sinyal { id, action, table }, lalu fetch 1 baris spesifik via .single()
  // =========================================================================
  realtimeChannel = state.supabaseClient
    .channel('job-sync')
    .on('broadcast', { event: 'JOB_SIGNAL' }, async ({ payload }) => {
      const { id, action, table, data, sender } = payload || {};
      if (!id) return;
      // 0. Abaikan sinyal non-jobs (mis. master_operators / master_armada dari client versi lama) agar tidak memicu error HTTP 406 pada view jobs
      if (table && table !== 'jobs' && table !== 'jobs_lt' && table !== 'jobs_wt') return;
      // 1. Lewati pesan yang berasal dari sesi tab browser ini sendiri
      if (sender && sender === (typeof APP_CLIENT_ID !== 'undefined' ? APP_CLIENT_ID : '')) return;

      console.log('[Realtime Signal Received] Aksi:', action, 'ID:', id);

      // 2. JIKA AKSI DELETE: Hapus langsung dari memori & storage lokal tanpa fetch HTTP (0 KB Egress, 0 Log!)
      if (action === 'DELETE') {
        if (window.globalDataCache) {
          window.globalDataCache.jobs?.delete(String(id));
          window.globalDataCache.orderRequests?.delete(String(id));
        }
        if (state.lubetruckState?.jobs) state.lubetruckState.jobs = state.lubetruckState.jobs.filter(j => String(j.id) !== String(id));
        if (state.watertruckState?.jobs) state.watertruckState.jobs = state.watertruckState.jobs.filter(j => String(j.id) !== String(id));
        if (state.unscheduledLtJobs) state.unscheduledLtJobs = state.unscheduledLtJobs.filter(j => String(j.id) !== String(id));
        if (state.unscheduledWtJobs) state.unscheduledWtJobs = state.unscheduledWtJobs.filter(j => String(j.id) !== String(id));
        if (typeof safeSaveTrimmedJobsToStorage === 'function') safeSaveTrimmedJobsToStorage();
        debouncedRefreshUI();
        return;
      }

      // 3. JIKA BROADCAST MEMBAWA DATA OBJEK LENGKAP: LANGSUNG UPDATE TANPA HTTP QUERY KE SUPABASE (0 PostgREST Log!)
      if (data && (action === 'INSERT' || action === 'UPDATE')) {
        const mappedObj = mapSupabaseJobRowToModel(data);
        if (mappedObj && mappedObj.id) {
          const sid = String(mappedObj.id);
          const existing = window.globalDataCache?.jobs?.get(sid);
          if (existing) {
            const isLockedOrBg = existing.isLocked || existing.is_locked ||
              Boolean(window._bgJobQueue && window._bgJobQueue[sid]) ||
              ['ach', 'achieved', 'done', 'service', 'bd', 'parkir'].includes(String(existing.status || '').toLowerCase());
            if (isLockedOrBg) return;
          }
          if (window.globalDataCache) {
            window.globalDataCache.jobs?.set(sid, mappedObj);
            if (mappedObj.cat === 'unscheduled' || sid.includes('-REQ-') || sid.startsWith('UNS')) {
              window.globalDataCache.orderRequests?.set(sid, mappedObj);
            }
          }
          syncGlobalCacheToState(); if (typeof healCrossCategoryScheduleCollisions === 'function') healCrossCategoryScheduleCollisions();
          if (typeof safeSaveTrimmedJobsToStorage === 'function') safeSaveTrimmedJobsToStorage();
          debouncedRefreshUI();
          return;
        }
      }

      // 4. FALLBACK HANYA JIKA DATA TIDAK TERSEDIA: Fetch 1 baris spesifik via .single() dari view jobs
      try {
        const { data: fetchedData, error } = await state.supabaseClient
          .from('jobs')
          .select(SUPABASE_JOB_LIST_COLS)
          .eq('id', id)
          .single();

        if (!error && fetchedData) {
          const mappedObj = mapSupabaseJobRowToModel(fetchedData);
          if (mappedObj && mappedObj.id) {
            const sid = String(mappedObj.id);
            const existing = window.globalDataCache?.jobs?.get(sid);
            if (existing) {
              const isLockedOrBg = existing.isLocked || existing.is_locked ||
                Boolean(window._bgJobQueue && window._bgJobQueue[sid]) ||
                ['ach', 'achieved', 'done', 'service', 'bd', 'parkir'].includes(String(existing.status || '').toLowerCase());
              if (isLockedOrBg) return;
            }
            if (window.globalDataCache) {
              window.globalDataCache.jobs?.set(sid, mappedObj);
              if (mappedObj.cat === 'unscheduled' || sid.includes('-REQ-') || sid.startsWith('UNS')) {
                window.globalDataCache.orderRequests?.set(sid, mappedObj);
              }
            }
            syncGlobalCacheToState(); if (typeof healCrossCategoryScheduleCollisions === 'function') healCrossCategoryScheduleCollisions();
            if (typeof safeSaveTrimmedJobsToStorage === 'function') safeSaveTrimmedJobsToStorage();
            debouncedRefreshUI();
          }
        }
      } catch (fetchErr) {
        console.warn('[Realtime Single Fetch Error]', fetchErr);
      }
    })
    // Kompatibilitas sinyal lama: langsung perbarui memori tanpa emit loop
    .on('broadcast', { event: 'JOB_MUTATED' }, (p) => {
      if (p.payload?.job && p.payload.job.id) {
        const mapped = mapSupabaseJobRowToModel(p.payload.job);
        if (mapped && mapped.id && window.globalDataCache) {
          const sid = String(mapped.id);
          const existing = window.globalDataCache?.jobs?.get(sid);
          if (existing) {
            const isLockedOrBg = existing.isLocked || existing.is_locked ||
              Boolean(window._bgJobQueue && window._bgJobQueue[sid]) ||
              ['ach', 'achieved', 'done', 'service', 'bd', 'parkir'].includes(String(existing.status || '').toLowerCase());
            if (isLockedOrBg) return;
          }
          window.globalDataCache.jobs?.set(sid, mapped);
          syncGlobalCacheToState(); if (typeof healCrossCategoryScheduleCollisions === 'function') healCrossCategoryScheduleCollisions();
          debouncedRefreshUI();
        }
      }
    })
    .on('broadcast', { event: 'ORDER_MUTATED' }, (p) => {
      if (p.payload?.order && p.payload.order.id) {
        const mapped = mapSupabaseOrderRowToModel(p.payload.order);
        if (mapped && mapped.id && window.globalDataCache) {
          window.globalDataCache.orderRequests?.set(String(mapped.id), mapped);
          window.globalDataCache.jobs?.set(String(mapped.id), mapped);
          syncGlobalCacheToState(); if (typeof healCrossCategoryScheduleCollisions === 'function') healCrossCategoryScheduleCollisions();
          debouncedRefreshUI();
        }
      }
    })
    .on('broadcast', { event: 'JOB_DELETED' }, (p) => {
      if (p.payload?.id) {
        const delId = String(p.payload.id);
        if (window.globalDataCache) {
          window.globalDataCache.jobs?.delete(delId);
          window.globalDataCache.orderRequests?.delete(delId);
        }
        if (state.lubetruckState?.jobs) state.lubetruckState.jobs = state.lubetruckState.jobs.filter(j => String(j.id) !== delId);
        if (state.watertruckState?.jobs) state.watertruckState.jobs = state.watertruckState.jobs.filter(j => String(j.id) !== delId);
        debouncedRefreshUI();
      }
    })
    // Dual-Path Broadcast Listener: JOB_CLOSED (0 HTTP query saat rekan kerja close SCH + instant Air Cleaner sync)
    .on('broadcast', { event: 'JOB_CLOSED' }, ({ payload }) => {
      try {
        const { hist, deleteIds, isWt, sender } = payload || {};
        if (sender && sender === (typeof APP_CLIENT_ID !== 'undefined' ? APP_CLIENT_ID : '')) return;
        const _rRole = String(state.currentUser?.role || '').toLowerCase().trim();
        const _rIsLt = (_rRole === 'mp_lt' || _rRole === 'oilman');
        const _rIsWt = (_rRole === 'mp_wt' || _rRole === 'washingman');
        if (_rIsLt && isWt) return;
        if (_rIsWt && !isWt) return;
        if (!hist || (!hist.id && !hist.job_id)) return;
        const sfU = String(hist.status_final || hist.status || '').toUpperCase().trim();
        const isFreshNonAch = ['NON_ACH', 'NON-ACH', 'CANCEL', 'CANCELLED'].includes(sfU);
        const applied = _applyRealtimeHistoryRecord(hist, Boolean(isWt), isFreshNonAch, Array.isArray(deleteIds) ? deleteIds : null);
        if (applied) {
          if (typeof markTabsDirty === 'function') markTabsDirty(window.SCHEDULE_REALTIME_TABS || 'all');
          if (typeof safeSaveJobHistoryToStorage === 'function') safeSaveJobHistoryToStorage();
          if (typeof safeSaveTrimmedJobsToStorage === 'function') safeSaveTrimmedJobsToStorage();
          if (typeof debouncedRefreshUI === 'function') debouncedRefreshUI();
          if (state.activeTab === 'wash-checklist-monitor' && isWt && typeof renderWashChecklistMonitorTable === 'function') {
            if (window._washHistRtTimer) clearTimeout(window._washHistRtTimer);
            window._washHistRtTimer = setTimeout(() => renderWashChecklistMonitorTable(), 200);
          }
          // Dual-path instan untuk Monitoring Air Cleaner (0 HTTP query tambahan saat close job LT-CAC / service)
          if (!isWt) {
            const unitNo = String(applied.no_lambung || '').toUpperCase().trim();
            const rawDate = String(applied.tanggal_rencana || applied.tanggal_eksekusi || '').split('T')[0];
            const histCat = String(applied.cat || '').toLowerCase().trim();
            const newHistIdStr = String(applied.id || applied.job_id || '');
            const isExcludedNonAc = newHistIdStr.startsWith('WT') || newHistIdStr.includes('-GRS-') || newHistIdStr.includes('-TUO-') || ['small', 'big', 'topup', 'top_up', 'coal', 'rom', 'non_coal'].includes(histCat);
            const textPoolAc = `${applied.status_final || ''} ${applied.job_type || ''} ${applied.keterangan || ''}`.toLowerCase();
            const isAcHist = !isExcludedNonAc && (
              histCat === 'aircleaner' || histCat === 'air_cleaner' || histCat === 'cac' || newHistIdStr.includes('-CAC-') ||
              ((histCat === 'unscheduled' || newHistIdStr.includes('-REQ-')) && (textPoolAc.includes('air cleaner') || textPoolAc.includes('service')))
            );
            if (isAcHist && unitNo) {
              if (!state.airCleanerJobCache) state.airCleanerJobCache = new Map();
              const unitArr = state.airCleanerJobCache.get(unitNo) || [];
              const cIdx = unitArr.findIndex(r => String(r.id || r.job_id || '') === newHistIdStr);
              if (cIdx !== -1) unitArr[cIdx] = applied;
              else unitArr.push(applied);
              state.airCleanerJobCache.set(unitNo, unitArr);

              const isBd = (sfU === 'BREAKDOWN' || sfU === 'BD');
              const isSvc = (sfU === 'SERVICE');
              const isDoneAc = (sfU === 'ACHIEVED' || sfU === 'ACH' || sfU === 'DONE' || isSvc);
              if (isDoneAc && !isBd && typeof updateAirCleanerRecord === 'function') {
                const existingMon = (state.airCleanerMonitor || []).find(m => String(m.noLambung || '').toUpperCase().trim() === unitNo);
                const isRtExcluded = existingMon && typeof isJobExcludedFromAirCleaner === 'function'
                  && isJobExcludedFromAirCleaner(applied, rawDate, existingMon.excludedKeys);
                if (!isRtExcluded) {
                  const acPsMatch = String(applied.keterangan || '').match(/PS\s*(\d+)/i);
                  const acCodeArg = acPsMatch ? ('PS' + acPsMatch[1]) : (isSvc ? 'SERVICE' : 'clean');
                  updateAirCleanerRecord(unitNo, applied.type_unit || '', isSvc ? 'service' : 'clean', acCodeArg, rawDate || undefined, { skipCloudSync: true });
                  scheduleAirCleanerRealtimeRender();
                }
              }
            }
          }
        }
      } catch (eBcClose) { }
    })
    // Dual-Path Broadcast Listener: BATCH_SYNC (upload Excel massal / batch update queue)
    .on('broadcast', { event: 'BATCH_SYNC' }, ({ payload }) => {
      try {
        const { table, rows, sender } = payload || {};
        if (sender && sender === (typeof APP_CLIENT_ID !== 'undefined' ? APP_CLIENT_ID : '')) return;
        const _rRole = String(state.currentUser?.role || '').toLowerCase().trim();
        const _rIsLt = (_rRole === 'mp_lt' || _rRole === 'oilman');
        const _rIsWt = (_rRole === 'mp_wt' || _rRole === 'washingman');
        if (_rIsLt && table === 'jobs_wt') return;
        if (_rIsWt && table === 'jobs_lt') return;

        if (Array.isArray(rows) && rows.length > 0) {
          let changed = 0;
          for (let i = 0; i < rows.length; i++) {
            if (_upsertActiveJobRowFromCloud(rows[i])) changed++;
          }
          if (changed > 0) {
            syncGlobalCacheToState();
            if (typeof healCrossCategoryScheduleCollisions === 'function') healCrossCategoryScheduleCollisions();
            if (typeof safeSaveTrimmedJobsToStorage === 'function') safeSaveTrimmedJobsToStorage();
            debouncedRefreshUI();
          }
        } else {
          // Hemat Log Ingestion: bila WebSocket Realtime sehat, postgres_changes jobs_lt/jobs_wt sudah mengirim baris baru
          // Hindari thundering herd semua HP menembak syncDeltaSinceLastActive serentak saat upload Excel > 8 baris!
          if (typeof window.isSupabaseRealtimeHealthy === 'function' && window.isSupabaseRealtimeHealthy()) {
            return;
          }
          if (window._batchDeltaTimer) clearTimeout(window._batchDeltaTimer);
          window._batchDeltaTimer = setTimeout(() => {
            if (typeof syncDeltaSinceLastActive === 'function') {
              syncDeltaSinceLastActive('broadcast_batch', false, { tables: table ? [table] : null });
            }
          }, 1200);
        }
      } catch (eBcBatch) { }
    })
    // Dual-Path Broadcast Listener: MASTER_UNIT_CHANGE (sinkronisasi lokasi & cluster unit instan tanpa HTTP GET)
    .on('broadcast', { event: 'MASTER_UNIT_CHANGE' }, ({ payload }) => {
      if (typeof _applyMasterUnitChangeBroadcast === 'function') {
        _applyMasterUnitChangeBroadcast(payload);
      }
    })
    // ROLE-SCOPED & LOG-OPTIMIZED REALTIME SUBSCRIPTION (11 -> max 6 tabel WAL postgres_changes!)
    // - Schedule LT/WT & Air Cleaner: TETAP penuh postgres_changes + Broadcast (dual-path 100% realtime)
    // - schedule_info_notes, washing_checklists, inspeksi_*: dipindah ke Broadcast murni (0 overhead Postgres WAL)
    .on('broadcast', { event: 'SCHEDULE_INFO_UPDATED' }, ({ payload }) => {
      if (payload?.sender && payload.sender === (typeof APP_CLIENT_ID !== 'undefined' ? APP_CLIENT_ID : '')) return;
      if (payload?.row && typeof _applyScheduleInfoRows === 'function') {
        _applyScheduleInfoRows([payload.row]);
      }
    });

  const _rtUserRole = String(state.currentUser?.role || '').toLowerCase().trim();
  const _rtIsLtOnly = (_rtUserRole === 'mp_lt' || _rtUserRole === 'oilman');
  const _rtIsWtOnly = (_rtUserRole === 'mp_wt' || _rtUserRole === 'washingman');
  const _rtIsMgmtOrTrack = ['admin', 'basecontrol', 'base_control', 'bsc', 'track', 'tim_track', 'planner', 'gl', 'group_leader'].includes(_rtUserRole);

  if (!_rtIsWtOnly) {
    realtimeChannel
      .on('postgres_changes', { event: '*', schema: 'public', table: 'jobs_lt' }, (payload) => handleRealtimeJobChange(payload))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'job_history_lt' }, (payload) => handleRealtimeHistoryMutated(payload));
  }
  if (!_rtIsLtOnly) {
    realtimeChannel
      .on('postgres_changes', { event: '*', schema: 'public', table: 'jobs_wt' }, (payload) => handleRealtimeJobChange(payload))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'job_history_wt' }, (payload) => handleRealtimeHistoryMutated(payload));
  }
  // Subscribe Air Cleaner untuk Manajemen/Track DAN Oilman (mp_lt/oilman) — tetap WAL penuh + Broadcast
  const _rtCanSubAirCleaner = Boolean(_rtIsMgmtOrTrack || _rtIsLtOnly);
  window._rtSubscribedAirCleaner = _rtCanSubAirCleaner;
  if (_rtCanSubAirCleaner) {
    realtimeChannel
      .on('postgres_changes', { event: '*', schema: 'public', table: 'air_cleaner_monitoring' }, handleRealtimeAirCleanerChange)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'air_cleaner_replacements' }, (payload) => handleRealtimeAirCleanerReplacementChange(payload));
  }
  window._rtSubscribedWashChecklist = Boolean(_rtIsMgmtOrTrack);
  if (_rtIsMgmtOrTrack) {
    realtimeChannel
      .on('broadcast', { event: 'WASH_CHECKLIST_SYNC' }, ({ payload }) => {
        if (payload?.sender && payload.sender === (typeof APP_CLIENT_ID !== 'undefined' ? APP_CLIENT_ID : '')) return;
        if (typeof window.handleWashChecklistBroadcast === 'function') {
          window.handleWashChecklistBroadcast(payload);
        }
      })
      .on('broadcast', { event: 'INSPEKSI_SYNC' }, ({ payload }) => {
        if (payload?.sender && payload.sender === (typeof APP_CLIENT_ID !== 'undefined' ? APP_CLIENT_ID : '')) return;
        if (typeof window.applyInspeksiBroadcastPayload === 'function') {
          window.applyInspeksiBroadcastPayload(payload);
        } else if (typeof window.renderInspeksiTabByKey === 'function') {
          window.renderInspeksiTabByKey(state.activeTab);
        }
      });
  }

  realtimeChannel
    .subscribe((status) => {
      const statusEl = document.getElementById('header-db-status');
      if (status === 'SUBSCRIBED') {
        const wasSubscribedBefore = Boolean(window._supaHadSubscribedOnce);
        window._supaHadSubscribedOnce = true;
        isRealtimeSubscribed = true;
        window._supaRealtimeHealthy = true;
        window._supaReconnectAttempts = 0;
        console.log('[Realtime DB] WebSocket Terhubung & Realtime Aktif (Zero Polling, Event-Driven)!');
        if (statusEl) {
          statusEl.textContent = 'Realtime Aktif';
        }
        if (wasSubscribedBefore && !document.hidden && (Date.now() - (window._lastDeltaSyncAt || 0) >= 60000) && typeof syncDeltaSinceLastActive === 'function') {
          syncDeltaSinceLastActive('ws_reconnected', false);
        }
      } else if (status === 'CLOSED' || status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
        isRealtimeSubscribed = false;
        window._supaRealtimeHealthy = false;
        console.warn('[Realtime DB] Status WebSocket:', status, '- Menyiapkan auto-reconnect...');
        if (statusEl) {
          statusEl.textContent = 'Menghubungkan...';
        }
        if (document.hidden) {
          return; // Jangan spam reconnect saat tab di background / layar HP mati
        }
        if (!reconnectRealtimeTimeout) {
          window._supaReconnectAttempts = (window._supaReconnectAttempts || 0) + 1;
          const delay = Math.min(60000, window._supaReconnectAttempts <= 1 ? 5000 : (window._supaReconnectAttempts === 2 ? 15000 : 30000));
          reconnectRealtimeTimeout = setTimeout(() => {
            reconnectRealtimeTimeout = null;
            console.log('[Realtime DB] Melakukan reconnect WebSocket (delay ' + delay + 'ms)...');
            setupSupabaseRealtimeListener();
          }, delay);
        }
      }
    });

  // Handler Realtime Sinkronisasi Riwayat Baru / Selesai dari Rekan Kerja
  function handleRealtimeHistoryMutated(payload) {
    if (!payload) return;
    if (typeof markTabsDirty === 'function') markTabsDirty(window.SCHEDULE_REALTIME_TABS || 'all');
    console.log('[Realtime Postgres History]', payload.table, payload.eventType);
    if (payload.eventType === 'DELETE') {
      const delHistId = String(payload.old?.job_id || payload.old?.id || '');
      if (delHistId && Array.isArray(state.jobHistory)) {
        const removedItem = state.jobHistory.find(h => String(h.job_id || h.id) === delHistId);
        const removedCat = String(removedItem?.cat || payload.old?.cat || '').toLowerCase();
        state.jobHistory = state.jobHistory.filter(h => String(h.job_id || h.id) !== delHistId);
        if (typeof invalidateClosedHistoryIndex === 'function') invalidateClosedHistoryIndex();
        if (typeof safeSaveJobHistoryToStorage === 'function') safeSaveJobHistoryToStorage();
        if (typeof refreshActiveTable === 'function') refreshActiveTable();
        if (state.activeTab === 'wash-checklist-monitor' && payload.table === 'job_history_wt' && typeof renderWashChecklistMonitorTable === 'function') {
          if (window._washHistRtTimer) clearTimeout(window._washHistRtTimer);
          window._washHistRtTimer = setTimeout(() => renderWashChecklistMonitorTable(), 200);
        } else if (state.activeTab !== 'completed' && state.activeTab !== 'pica' && state.activeTab !== 'dashboard' && state.activeTab !== 'lt-schedule' && state.activeTab !== 'wt-schedule' && typeof debouncedRefreshUI === 'function') {
          debouncedRefreshUI();
        }

        // Sinkronisasi 1-entry cache Air Cleaner via surgical 1-unit sync (< 2 KB) tanpa full reload massal
        let removedFromAcCache = false;
        let delUnitNo = String(removedItem?.no_lambung || payload.old?.no_lambung || '').toUpperCase().trim();
        if (state.airCleanerJobCache && typeof state.airCleanerJobCache.forEach === 'function') {
          state.airCleanerJobCache.forEach((arr, uKey) => {
            if (Array.isArray(arr) && arr.some(r => String(r.id || r.job_id || '') === delHistId)) {
              removedFromAcCache = true;
              if (!delUnitNo) delUnitNo = String(uKey || '').toUpperCase().trim();
              state.airCleanerJobCache.set(uKey, arr.filter(r => String(r.id || r.job_id || '') !== delHistId));
            }
          });
        }
        const isDelAcRelated = removedFromAcCache || (
          !delHistId.startsWith('WT') && !delHistId.includes('-GRS-') && !delHistId.includes('-TUO-') &&
          (delHistId.includes('-CAC-') || delHistId.includes('-REQ-') || ['aircleaner', 'air_cleaner', 'cac', 'unscheduled'].includes(removedCat))
        );
        if (isDelAcRelated) {
          if (delUnitNo) {
            scheduleSingleAirCleanerUnitSync(delUnitNo);
          } else {
            window._acRealtimeDirty = true;
            try { safeStorage.setItem('SE_AIR_CLEANER_TS', '0'); safeStorage.removeItem('SE_AIR_CLEANER_FP'); } catch (e) { }
            if (state.activeTab === 'air-cleaner-monitor' && typeof loadAirCleanerFromSupabase === 'function') {
              if (window._acRtDeleteTimer) clearTimeout(window._acRtDeleteTimer);
              window._acRtDeleteTimer = setTimeout(() => loadAirCleanerFromSupabase(true), 800);
            }
          }
        }
      }
    } else if (payload.new) {
      const isWtHistTable = (payload.table === 'job_history_wt') || (!payload.table && typeof isJobWaterTruck === 'function' && isJobWaterTruck(payload.new));
      const newHist = _applyRealtimeHistoryRecord(payload.new, isWtHistTable, payload.eventType === 'INSERT');
      if (!newHist) return;
      if (typeof safeSaveJobHistoryToStorage === 'function') safeSaveJobHistoryToStorage();
      if (typeof safeSaveTrimmedJobsToStorage === 'function') safeSaveTrimmedJobsToStorage();
      if (typeof refreshActiveTable === 'function') refreshActiveTable();
      if (state.activeTab === 'wash-checklist-monitor' && isWtHistTable && typeof renderWashChecklistMonitorTable === 'function') {
        if (window._washHistRtTimer) clearTimeout(window._washHistRtTimer);
        window._washHistRtTimer = setTimeout(() => renderWashChecklistMonitorTable(), 200);
      }
      const unitNo = String(newHist.no_lambung || '').toUpperCase().trim();
      const rawDate = String(newHist.tanggal_rencana || newHist.tanggal_eksekusi || '').split('T')[0];
      const histCat = String(newHist.cat || '').toLowerCase().trim();
      const newHistIdStr = String(newHist.id || newHist.job_id || '');
      const isExcludedNonAc = newHistIdStr.startsWith('WT') || newHistIdStr.includes('-GRS-') || newHistIdStr.includes('-TUO-') || ['small', 'big', 'topup', 'top_up', 'coal', 'rom', 'non_coal'].includes(histCat);
      const textPoolAc = `${newHist.status_final || ''} ${newHist.job_type || ''} ${newHist.keterangan || ''}`.toLowerCase();
      const isAcHist = !isExcludedNonAc && (
        histCat === 'aircleaner' || histCat === 'air_cleaner' || histCat === 'cac' || newHistIdStr.includes('-CAC-') ||
        ((histCat === 'unscheduled' || newHistIdStr.includes('-REQ-')) && (textPoolAc.includes('air cleaner') || textPoolAc.includes('service')))
      );
      if (isAcHist && unitNo) {
        // Upsert 1 baris ke airCleanerJobCache di RAM
        if (!state.airCleanerJobCache) state.airCleanerJobCache = new Map();
        const unitArr = state.airCleanerJobCache.get(unitNo) || [];
        const cIdx = unitArr.findIndex(r => String(r.id || r.job_id || '') === newHistIdStr);
        if (cIdx !== -1) unitArr[cIdx] = newHist;
        else unitArr.push(newHist);
        state.airCleanerJobCache.set(unitNo, unitArr);

        const sfUpper = String(newHist.status_final || '').toUpperCase();
        const isBd = (sfUpper === 'BREAKDOWN' || sfUpper === 'BD');
        const isSvc = (sfUpper === 'SERVICE');
        const isDoneAc = (sfUpper === 'ACHIEVED' || sfUpper === 'ACH' || sfUpper === 'DONE' || isSvc);
        if (payload.eventType !== 'UPDATE' && isDoneAc && !isBd && typeof updateAirCleanerRecord === 'function') {
          const existingMon = (state.airCleanerMonitor || []).find(m => String(m.noLambung || '').toUpperCase().trim() === unitNo);
          const isRtExcluded = existingMon && typeof isJobExcludedFromAirCleaner === 'function'
            && isJobExcludedFromAirCleaner(newHist, rawDate, existingMon.excludedKeys);
          if (!isRtExcluded) {
            const acPsMatch = String(newHist.keterangan || '').match(/PS\s*(\d+)/i);
            const acCodeArg = acPsMatch ? ('PS' + acPsMatch[1]) : (isSvc ? 'SERVICE' : 'clean');
            // skipCloudSync: true -> cegah echo loop upsert massal dari semua perangkat penerima realtime
            updateAirCleanerRecord(unitNo, newHist.type_unit || '', isSvc ? 'service' : 'clean', acCodeArg, rawDate || undefined, { skipCloudSync: true });
            if (!window._acSyncedThisSession) {
              window._acNeedsFingerprintVerify = true;
            }
            scheduleAirCleanerRealtimeRender();
          }
        } else {
          // UPDATE/perubahan status di job_history_lt -> cukup surgical 1-unit sync (< 2 KB) alih-alih full reload
          scheduleSingleAirCleanerUnitSync(unitNo);
        }
      }
    }
  }
}

// RELAXED BACKGROUND POLLING (600 DETIK) & ZERO POLLING SAAT REALTIME AKTIF
let _relaxedPollingTimer = null;

function startRelaxedBackgroundPolling() {
  if (_relaxedPollingTimer) clearInterval(_relaxedPollingTimer);
  if (!state.currentUser) return;
  _relaxedPollingTimer = setInterval(async () => {
    try {
      if (!state.currentUser) return;
      if (document.hidden || document.visibilityState !== 'visible') return;
      if (document.querySelector('.modal:not(.hidden)')) return;
      if (!state.supabaseClient) return;

      // Jika WebSocket tersambung prima, biarkan Realtime murni bekerja tanpa REST Egress / Log Ingestion
      if (isRealtimeSubscribed && realtimeChannel && realtimeChannel.state === 'joined') {
        return;
      }

      const now = Date.now();
      const lastFetch = window.globalDataCache?.lastFetchTime || 0;
      if (now - lastFetch < 600000) return; // 10 menit cooldown

      console.log('[Relaxed Polling] Menjalankan Hot-Window sync cadangan saat WebSocket offline (600s)...');
      await loadJobsFromSupabase();
    } catch (e) {
      console.warn('[Relaxed Polling Error]', e);
    }
  }, 600000); // 10 menit
}
window.startRelaxedBackgroundPolling = startRelaxedBackgroundPolling;
window.isSupabaseRealtimeHealthy = () => Boolean(isRealtimeSubscribed && realtimeChannel && realtimeChannel.state === 'joined');
window.getActiveSupabaseRealtimeChannel = () => (realtimeChannel && isRealtimeSubscribed && realtimeChannel.state === 'joined') ? realtimeChannel : null;
window.isWashChecklistRealtimeSubscribed = () => Boolean(isRealtimeSubscribed && realtimeChannel && realtimeChannel.state === 'joined' && window._rtSubscribedWashChecklist);
window.isAirCleanerRealtimeSubscribed = () => Boolean(isRealtimeSubscribed && realtimeChannel && realtimeChannel.state === 'joined' && window._rtSubscribedAirCleaner);

function _upsertActiveJobRowFromCloud(row) {
  if (!row || !row.id) return false;
  const mappedObj = mapSupabaseJobRowToModel(row);
  if (!mappedObj || !mappedObj.id) return false;
  const sid = String(mappedObj.id);
  const existing = window.globalDataCache?.jobs?.get(sid);
  if (existing) {
    const isLockedOrBg = existing.isLocked || existing.is_locked ||
      Boolean(window._bgJobQueue && window._bgJobQueue[sid]) ||
      ['ach', 'achieved', 'done', 'service', 'bd', 'parkir'].includes(String(existing.status || '').toLowerCase());
    if (isLockedOrBg) return false;
  }
  const isReq = (sid.includes('-REQ-') || sid.startsWith('UNS') || row.job_type === 'unsch_wt' || row.job_type === 'unsch_lt' || row.cat === 'unscheduled' || row.service_type === 'Job Request' || Boolean(row.pemesan || row.nama_pemesan));
  if (!isReq && typeof isJobAlreadyClosedInHistory === 'function' && isJobAlreadyClosedInHistory(mappedObj, state.jobHistory)) {
    return false;
  }
  if (window.globalDataCache) {
    window.globalDataCache.jobs?.set(sid, mappedObj);
    if (isReq) {
      window.globalDataCache.orderRequests?.set(sid, mappedObj);
    }
  }
  const isWt = (/^(WT-|PWT-|UNS-WT|WTJ)/i.test(sid) || row.job_type === 'sch_wt' || row.job_type === 'unsch_wt' || row.job_type === 'water' || ['coal', 'rom', 'non_coal', 'noncoal'].includes(String(row.cat || '').toLowerCase().trim()) || row.service_type === 'watertruck');
  const targetArr = isReq
    ? (isWt ? (state.unscheduledWtJobs || (state.unscheduledWtJobs = [])) : (state.unscheduledLtJobs || (state.unscheduledLtJobs = [])))
    : (isWt ? (state.watertruckState?.jobs || ((state.watertruckState = state.watertruckState || { activeCategory: 'coal', jobs: [] }), state.watertruckState.jobs)) : (state.lubetruckState?.jobs || ((state.lubetruckState = state.lubetruckState || { activeCategory: 'small', jobs: [] }), state.lubetruckState.jobs)));
  const idx = targetArr.findIndex(j => j && String(j.id) === sid);
  if (idx !== -1) {
    targetArr[idx] = mappedObj;
  } else if (isReq) {
    targetArr.unshift(mappedObj);
  } else {
    targetArr.push(mappedObj);
  }
  return true;
}

function _applyRealtimeHistoryRecord(rawHist, isWtHistTable = false, isFreshNonAchInsert = false, explicitDeleteIds = null) {
  if (!rawHist || (!rawHist.id && !rawHist.job_id)) return null;
  const newHist = { ...rawHist };
  const resolvedId = String(newHist.id || newHist.job_id || '').trim();
  if (resolvedId) {
    newHist.id = resolvedId;
    newHist.job_id = newHist.job_id || resolvedId;
    newHist.no_id = newHist.no_id || resolvedId;
    newHist.noId = newHist.noId || resolvedId;
    newHist.base_job_id = (typeof stripHistoryTimeSuffix === 'function') ? stripHistoryTimeSuffix(resolvedId) : resolvedId.replace(/-\d{4}$/, '');
  }
  if (newHist.tanggal_rencana && !newHist.tanggal) newHist.tanggal = newHist.tanggal_rencana;
  newHist.washing_round = (typeof getJobWashingRound === 'function') ? getJobWashingRound(newHist) : (parseInt(newHist.washing_round || newHist.washingRound, 10) || 1);
  newHist.washingRound = newHist.washing_round;
  newHist.adaOperator = newHist.ada_operator || newHist.adaOperator || 'Ya';
  newHist.unitTurun = newHist.unit_turun || newHist.unitTurun || 'Ya';
  newHist.unitSwing = newHist.unit_swing || newHist.unitSwing || 'Ya';
  newHist.hmStart = newHist.hm_start || newHist.hm_stop || null;
  newHist.hmEnd = newHist.hm_end || newHist.hm_ready || null;
  newHist.hmStop = newHist.hm_stop || newHist.hm_start || null;
  newHist.hmReady = newHist.hm_ready || newHist.hm_end || null;

  if (!Array.isArray(state.jobHistory)) state.jobHistory = [];
  const exIdx = state.jobHistory.findIndex(h => String(h.job_id || h.id) === String(newHist.job_id || newHist.id));
  if (exIdx !== -1) {
    state.jobHistory[exIdx] = newHist;
  } else {
    state.jobHistory.unshift(newHist);
  }
  if (typeof invalidateClosedHistoryIndex === 'function') invalidateClosedHistoryIndex();

  const histIdStr = String(newHist.id || newHist.job_id || '').trim();
  const histBaseId = (typeof stripHistoryTimeSuffix === 'function') ? stripHistoryTimeSuffix(histIdStr) : histIdStr.replace(/-([01]\d|2[0-3])[0-5]\d$/, '');
  const histStatusUpper = String(newHist.status_final || newHist.status || '').toUpperCase().trim();
  const isRealClosedHist = ['ACHIEVED', 'ACH', 'DONE', 'SERVICE', 'BREAKDOWN', 'BD', 'WASHING REQUEST', 'WASHING', 'WASH', 'PARKIR'].includes(histStatusUpper) || Boolean(newHist.is_achieved);
  const delIdSet = Array.isArray(explicitDeleteIds) && explicitDeleteIds.length > 0 ? new Set(explicitDeleteIds.map(String)) : null;

  const shouldRemoveJobByHistId = (j) => {
    if (!j || !histIdStr) return false;
    if (delIdSet && (delIdSet.has(String(j.id || '')) || delIdSet.has(String(j.noId || '')) || delIdSet.has(String(j.no_id || '')))) {
      return true;
    }
    if (isRealClosedHist && typeof isJobAlreadyClosedInHistory === 'function') {
      return isJobAlreadyClosedInHistory(j, [newHist]);
    }
    if (isFreshNonAchInsert) {
      const jId = String(j.id || '').trim();
      const jBaseId = (typeof stripHistoryTimeSuffix === 'function') ? stripHistoryTimeSuffix(jId) : jId;
      if (!jId) return false;
      const jShift = (typeof extractShiftFromJob === 'function') ? extractShiftFromJob(j) : (parseInt(j.shift || 1, 10) || 1);
      const hShift = (typeof extractShiftFromJob === 'function') ? extractShiftFromJob(newHist) : (parseInt(newHist.shift_rencana || newHist.shift || 1, 10) || 1);
      if (jShift !== hShift) return false;
      if (isWtHistTable) {
        const jRound = (typeof getJobWashingRound === 'function') ? getJobWashingRound(j) : 1;
        const hRound = (typeof getJobWashingRound === 'function') ? getJobWashingRound(newHist) : 1;
        if (jRound !== hRound) return false;
      }
      return (jId === histIdStr || jId === histBaseId || (jBaseId && histBaseId && jBaseId === histBaseId));
    }
    return false;
  };

  if ((isRealClosedHist || isFreshNonAchInsert || delIdSet) && !isWtHistTable && state.lubetruckState?.jobs) {
    state.lubetruckState.jobs = state.lubetruckState.jobs.filter(j => {
      if (shouldRemoveJobByHistId(j)) {
        if (window.globalDataCache?.jobs && j?.id) window.globalDataCache.jobs.delete(String(j.id));
        return false;
      }
      return true;
    });
  }
  if ((isRealClosedHist || isFreshNonAchInsert || delIdSet) && isWtHistTable && state.watertruckState?.jobs) {
    state.watertruckState.jobs = state.watertruckState.jobs.filter(j => {
      if (shouldRemoveJobByHistId(j)) {
        if (window.globalDataCache?.jobs && j?.id) window.globalDataCache.jobs.delete(String(j.id));
        return false;
      }
      return true;
    });
  }
  return newHist;
}

async function syncDeltaSinceLastActive(reason = 'resume', force = false, options = {}) {
  if (!state.supabaseClient || !state.currentUser || (typeof document !== 'undefined' && document.hidden)) return false;
  if (window._isDeltaSyncing) return false;

  const now = Date.now();
  // Hemat Log Ingestion: naikkan cooldown delta sync non-force menjadi 60 detik
  if (!force && window._lastDeltaSyncAt && (now - window._lastDeltaSyncAt < 60000)) {
    return false;
  }

  window._isDeltaSyncing = true;
  const syncStartIso = new Date(now).toISOString();
  try {
    const _rRole = String(state.currentUser?.role || '').toLowerCase().trim();
    const _isLtOnly = (_rRole === 'mp_lt' || _rRole === 'oilman');
    const _isWtOnly = (_rRole === 'mp_wt' || _rRole === 'washingman');
    const _tblFilter = (options && Array.isArray(options.tables) && options.tables.length > 0) ? new Set(options.tables) : null;
    const _needLt = !_isWtOnly && (!_tblFilter || _tblFilter.has('jobs_lt') || _tblFilter.has('job_history_lt'));
    const _needWt = !_isLtOnly && (!_tblFilter || _tblFilter.has('jobs_wt') || _tblFilter.has('job_history_wt'));
    if (!_needLt && !_needWt) return false;
    const _needJobLt = _needLt && (!_tblFilter || _tblFilter.has('jobs_lt'));
    const _needJobWt = _needWt && (!_tblFilter || _tblFilter.has('jobs_wt'));
    const _needHistLt = _needLt && (!_tblFilter || _tblFilter.has('job_history_lt'));
    const _needHistWt = _needWt && (!_tblFilter || _tblFilter.has('job_history_wt'));

    const parsedJobMs = window._lastJobDeltaSyncIso ? Date.parse(window._lastJobDeltaSyncIso) : NaN;
    const parsedHistMs = window._lastHistDeltaSyncIso ? Date.parse(window._lastHistDeltaSyncIso) : NaN;
    const sinceJobIso = new Date((!isNaN(parsedJobMs) ? parsedJobMs : (now - 600000)) - 15000).toISOString();
    const sinceHistIso = new Date((!isNaN(parsedHistMs) ? parsedHistMs : (now - 600000)) - 15000).toISOString();

    const DELTA_HIST_COLS_LT = 'id,no_lambung,type_unit,cat,job_type,tanggal_rencana,shift_rencana,waktu_rencana,cluster,lokasi,armada_unit,opt_name,mp1,mp2,tanggal_eksekusi,jam_start,jam_end,durasi,hm_start,hm_end,hm_stop,hm_ready,status_final,keterangan,non_ach_category,non_ach_reason,created_at';
    const DELTA_HIST_COLS_WT = 'id,no_lambung,type_unit,cat,job_type,washing_round,tanggal_rencana,shift_rencana,waktu_rencana,cluster,lokasi,armada_unit,opt_name,mp1,mp2,ada_operator,unit_turun,unit_swing,tanggal_eksekusi,jam_start,jam_end,durasi,hm_start,hm_end,hm_stop,hm_ready,status_final,keterangan,non_ach_category,non_ach_reason,created_at';

    const fetchWtHistDelta = async () => {
      const cols = window._supaHistMissingWashingRound ? DELTA_HIST_COLS_LT : DELTA_HIST_COLS_WT;
      let res = await state.supabaseClient
        .from('job_history_wt')
        .select(cols)
        .gte('created_at', sinceHistIso)
        .order('created_at', { ascending: false })
        .limit(300);
      if (res?.error && (/washing_round/i.test(res.error.message || '') || res.error.code === '42703')) {
        window._supaHistMissingWashingRound = true;
        if (typeof savePersistedSchemaFlag === 'function') savePersistedSchemaFlag('NO_WASHING_ROUND');
        res = await state.supabaseClient
          .from('job_history_wt')
          .select(DELTA_HIST_COLS_LT)
          .gte('created_at', sinceHistIso)
          .order('created_at', { ascending: false })
          .limit(300);
      }
      return res;
    };

    let resJobLt, resJobWt, resHistLt, resHistWt;
    let usedDeltaRpc = false;

    // OPTIMASI 1-REQUEST RPC get_delta_sync (menggantikan 4 HTTP GET terpisah saat SQL sudah dijalankan)
    if (!window._supaMissingDeltaRpc && !_tblFilter && typeof state.supabaseClient.rpc === 'function') {
      try {
        const rpcScope = _isLtOnly ? 'lt' : (_isWtOnly ? 'wt' : 'all');
        const rpcRes = await state.supabaseClient.rpc('get_delta_sync', {
          p_since_job: sinceJobIso,
          p_since_hist: sinceHistIso,
          p_scope: rpcScope
        });
        if (!rpcRes?.error && rpcRes?.data && typeof rpcRes.data === 'object') {
          usedDeltaRpc = true;
          resJobLt = { status: 'fulfilled', value: { data: rpcRes.data.jobs_lt || [], error: null, skipped: !_needJobLt } };
          resJobWt = { status: 'fulfilled', value: { data: rpcRes.data.jobs_wt || [], error: null, skipped: !_needJobWt } };
          resHistLt = { status: 'fulfilled', value: { data: rpcRes.data.job_history_lt || [], error: null, skipped: !_needHistLt } };
          resHistWt = { status: 'fulfilled', value: { data: rpcRes.data.job_history_wt || [], error: null, skipped: !_needHistWt } };
        } else if (rpcRes?.error && (rpcRes.error.code === 'PGRST202' || rpcRes.error.code === '42883' || /get_delta_sync|could not find the function|does not exist/i.test(String(rpcRes.error.message || '')))) {
          window._supaMissingDeltaRpc = true;
        }
      } catch (eRpcDelta) {
        console.warn('[Delta RPC Fallback]', eRpcDelta?.message || eRpcDelta);
      }
    }

    if (!usedDeltaRpc) {
      [resJobLt, resJobWt, resHistLt, resHistWt] = await Promise.allSettled([
        _needJobLt
          ? state.supabaseClient.from('jobs_lt').select(SUPABASE_JOB_LIST_COLS).gte('updated_at', sinceJobIso).order('updated_at', { ascending: true }).limit(300)
          : Promise.resolve({ skipped: true, data: [], error: null }),
        _needJobWt
          ? state.supabaseClient.from('jobs_wt').select(SUPABASE_JOB_LIST_COLS).gte('updated_at', sinceJobIso).order('updated_at', { ascending: true }).limit(300)
          : Promise.resolve({ skipped: true, data: [], error: null }),
        _needHistLt
          ? state.supabaseClient.from('job_history_lt').select(DELTA_HIST_COLS_LT).gte('created_at', sinceHistIso).order('created_at', { ascending: false }).limit(300)
          : Promise.resolve({ skipped: true, data: [], error: null }),
        _needHistWt
          ? fetchWtHistDelta()
          : Promise.resolve({ skipped: true, data: [], error: null })
      ]);
    }

    let changedCount = 0;
    let jobsQueryOk = true;
    let histQueryOk = true;

    // 1. Terapkan riwayat selesai terlebih dahulu agar job yang sudah close langsung tersingkir dari antrean aktif
    const applyHistRes = (settled, isWtHist) => {
      if (settled.status !== 'fulfilled' || settled.value?.error) {
        if (!settled.value?.skipped) histQueryOk = false;
        return;
      }
      const rows = Array.isArray(settled.value?.data) ? settled.value.data : [];
      for (let i = 0; i < rows.length; i++) {
        if (_applyRealtimeHistoryRecord(rows[i], isWtHist, true)) changedCount++;
      }
    };
    if (_needLt) applyHistRes(resHistLt, false);
    if (_needWt) applyHistRes(resHistWt, true);

    // 2. Terapkan pembaruan/penambahan SCH aktif (yang belum closed)
    const applyJobRes = (settled) => {
      if (settled.status !== 'fulfilled' || settled.value?.error) {
        if (!settled.value?.skipped) jobsQueryOk = false;
        return;
      }
      const rows = Array.isArray(settled.value?.data) ? settled.value.data : [];
      for (let i = 0; i < rows.length; i++) {
        if (_upsertActiveJobRowFromCloud(rows[i])) changedCount++;
      }
    };
    if (_needLt) applyJobRes(resJobLt);
    if (_needWt) applyJobRes(resJobWt);

    if (jobsQueryOk) window._lastJobDeltaSyncIso = syncStartIso;
    if (histQueryOk) window._lastHistDeltaSyncIso = syncStartIso;
    window._lastDeltaSyncAt = Date.now();

    if (changedCount > 0) {
      if (typeof syncGlobalCacheToState === 'function') syncGlobalCacheToState();
      if (typeof safeSaveJobHistoryToStorage === 'function') safeSaveJobHistoryToStorage();
      if (typeof safeSaveTrimmedJobsToStorage === 'function') safeSaveTrimmedJobsToStorage();
      if (typeof markTabsDirty === 'function') markTabsDirty(window.SCHEDULE_REALTIME_TABS || 'all');
      if (typeof debouncedRefreshUI === 'function') debouncedRefreshUI();
      console.log(`[Delta Catch-Up Sync (${reason})] ${changedCount} perubahan disinkronkan (< 1 KB).`);
    }
    return changedCount > 0;
  } catch (eDelta) {
    console.warn('[Delta Catch-Up Sync Error]', eDelta);
    return false;
  } finally {
    window._isDeltaSyncing = false;
  }
}
window.syncDeltaSinceLastActive = syncDeltaSinceLastActive;

let _hiddenWsPauseTimer = null;
let _resumeWsDebounceTimer = null;

function scheduleResumeRealtimeAndSync(reason = 'resume') {
  if (!state.supabaseClient || !state.currentUser) return;
  if (_hiddenWsPauseTimer) {
    clearTimeout(_hiddenWsPauseTimer);
    _hiddenWsPauseTimer = null;
  }
  const wasHiddenMs = window._lastHiddenAt ? (Date.now() - window._lastHiddenAt) : 0;
  if (typeof document !== 'undefined' && !document.hidden) {
    window._lastHiddenAt = 0;
  }
  if (_resumeWsDebounceTimer) clearTimeout(_resumeWsDebounceTimer);
  _resumeWsDebounceTimer = setTimeout(() => {
    _resumeWsDebounceTimer = null;
    if (!state.supabaseClient || !state.currentUser || document.hidden) return;
    const isWsHealthy = isRealtimeSubscribed && realtimeChannel && realtimeChannel.state === 'joined';
    const now = Date.now();
    const lastFetch = window.globalDataCache?.lastFetchTime || 0;

    if (!isWsHealthy) {
      console.log('[Realtime DB] Menyambungkan ulang WebSocket (' + reason + ') + Delta Sync...');
      setupSupabaseRealtimeListener();
      if (wasHiddenMs >= 300000 || reason === 'online') {
        window._acNeedsFingerprintVerify = true;
        if (state.activeTab === 'air-cleaner-monitor' && typeof loadAirCleanerFromSupabase === 'function') {
          loadAirCleanerFromSupabase(false);
        }
      }
      // Reconcile ringan langsung via Delta Catch-Up Sync (hormati cooldown 60 dtk agar tidak bentrok dengan callback SUBSCRIBED)
      if (now - lastFetch >= 1800000 && typeof loadJobsFromSupabase === 'function') {
        loadJobsFromSupabase();
      } else {
        syncDeltaSinceLastActive(reason, false);
      }
      return;
    }

    // Hemat Log Ingestion saat WebSocket sehat ('joined'):
    // - Event 'focus' -> 0 HTTP request (sudah di-push Realtime)
    // - Event 'visible' -> hanya delta catch-up jika layar mati/hidden >= 5 menit & cooldown >= 5 menit
    // - Event 'online' -> tetap delta catch-up instan saat sinyal HP baru pulih
    if (reason === 'focus') return;
    if (reason === 'online') {
      syncDeltaSinceLastActive(reason, true);
      return;
    }
    if (reason === 'visible' && wasHiddenMs >= 300000 && (now - (window._lastDeltaSyncAt || 0) >= 300000)) {
      syncDeltaSinceLastActive(reason, false);
    }
  }, 800);
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      window._lastHiddenAt = Date.now();
      // Auto-pause WebSocket bila layar HP mati / background > 5 menit (kurangi siklus reconnect saat operator buka WA/kamera)
      if (_hiddenWsPauseTimer) clearTimeout(_hiddenWsPauseTimer);
      _hiddenWsPauseTimer = setTimeout(() => {
        _hiddenWsPauseTimer = null;
        if (document.hidden && realtimeChannel && state.supabaseClient) {
          try {
            state.supabaseClient.removeChannel(realtimeChannel);
          } catch (ePause) { }
          realtimeChannel = null;
          isRealtimeSubscribed = false;
          window._supaRealtimeHealthy = false;
          window._rtSubscribedWashChecklist = false;
          window._rtSubscribedAirCleaner = false;
          const statusEl = document.getElementById('header-db-status');
          if (statusEl) statusEl.textContent = 'Siaga (Hemat)';
          console.log('[Realtime DB] WebSocket di-pause otomatis saat background > 5 menit (Hemat Log & Baterai).');
        }
      }, 300000);
    } else {
      scheduleResumeRealtimeAndSync('visible');
    }
  });
  window.addEventListener('focus', () => {
    if (!document.hidden) scheduleResumeRealtimeAndSync('focus');
  });
  window.addEventListener('online', () => {
    if (!document.hidden) scheduleResumeRealtimeAndSync('online');
  });
}

// [Audit] PostgrestBuilder (supabase-js v2) hanya punya .then(), TIDAK punya .catch().
// Kode lama memanggil `supabaseClient.from(..).upsert(..).catch(..)` => TypeError sebelum request
// dikirim (builder bersifat lazy), sehingga simpan/hapus akun & update cluster armada tidak
// pernah sampai ke Supabase. Polyfill ini menambahkan .catch tanpa mengubah perilaku lainnya.
function patchPostgrestCatch(client) {
  try {
    let probe = client.from('__probe__').select(); // lazy: tidak mengirim request
    while (probe && !Object.prototype.hasOwnProperty.call(probe, 'then')) {
      probe = Object.getPrototypeOf(probe);
    }
    if (probe && typeof probe.catch !== 'function') {
      probe.catch = function (onRejected) {
        return this.then(function (res) {
          if (res && res.error && typeof onRejected === 'function') onRejected(res.error);
          return res;
        }, onRejected);
      };
      console.log('[Audit] Polyfill .catch() untuk Supabase query builder terpasang.');
    }
  } catch (e) {
    console.warn('[Audit] Gagal memasang polyfill .catch():', e);
  }
}

function ensureSupabaseClient(forceRecreate = false) {
  const supaUrl = SUPABASE_CONFIG.url || safeStorage.getItem('SE_SUPA_URL');
  const supaKey = SUPABASE_CONFIG.anonKey || safeStorage.getItem('SE_SUPA_KEY');
  if (!supaUrl || !supaKey || typeof supabase === 'undefined') return null;
  if (!forceRecreate && state.supabaseClient) return state.supabaseClient;
  try {
    state.supabaseClient = supabase.createClient(supaUrl, supaKey);
    patchPostgrestCatch(state.supabaseClient);
    state.isOnlineSupabase = true;
    return state.supabaseClient;
  } catch (e) {
    console.warn('[Supabase] Gagal inisialisasi client:', e);
    return null;
  }
}
window.ensureSupabaseClient = ensureSupabaseClient;

function teardownSupabaseSession() {
  try {
    if (_relaxedPollingTimer) {
      clearInterval(_relaxedPollingTimer);
      _relaxedPollingTimer = null;
    }
    if (reconnectRealtimeTimeout) {
      clearTimeout(reconnectRealtimeTimeout);
      reconnectRealtimeTimeout = null;
    }
    if (_hiddenWsPauseTimer) {
      clearTimeout(_hiddenWsPauseTimer);
      _hiddenWsPauseTimer = null;
    }
    if (_resumeWsDebounceTimer) {
      clearTimeout(_resumeWsDebounceTimer);
      _resumeWsDebounceTimer = null;
    }
    if (realtimeChannel && state.supabaseClient) {
      try { state.supabaseClient.removeChannel(realtimeChannel); } catch (eRm) { }
    }
    realtimeChannel = null;
    isRealtimeSubscribed = false;
    window._supaRealtimeHealthy = false;
    window._supaHadSubscribedOnce = false;
    window._isDeltaSyncing = false;
    window._lastJobDeltaSyncIso = '';
    window._lastHistDeltaSyncIso = '';
    window._lastDeltaSyncAt = 0;
    window._lastHiddenAt = 0;
    window._rtSubscribedWashChecklist = false;
    window._rtSubscribedAirCleaner = false;
    window._supabaseBootedForNrp = null;
    window._supabaseBootPromise = null;
    window._initialBootJobsPending = false;
    window._initialBootHistoryPending = false;
    window._initialBootHistoryPromise = null;
    window._unitsVerifiedThisBoot = false;
    window._unitsLastVerifiedAt = 0;
    const statusEl = document.getElementById('header-db-status');
    if (statusEl) statusEl.textContent = 'Siap';
  } catch (e) { }
}
window.teardownSupabaseSession = teardownSupabaseSession;

async function initSupabase(forceReinit = false) {
  const client = ensureSupabaseClient(false);
  if (!client) return;

  // AUTH GATE: Jangan lakukan fetch data massal atau buka WebSocket Realtime sebelum user benar-benar login
  if (!state.currentUser) {
    const statusEl = document.getElementById('header-db-status');
    if (statusEl) statusEl.textContent = 'Siap';
    console.log('[Supabase] Menunggu login pengguna sebelum sinkronisasi & Realtime aktif (0 request).');
    return;
  }

  const curUserKey = String(state.currentUser.nrp || state.currentUser.nama || state.currentUser.role || 'logged_in');
  if (!forceReinit && window._supabaseBootPromise) {
    return window._supabaseBootPromise;
  }
  if (!forceReinit && window._supabaseBootedForNrp === curUserKey) {
    if (typeof setupSupabaseRealtimeListener === 'function' && (!isRealtimeSubscribed || !realtimeChannel || realtimeChannel.state !== 'joined')) {
      setupSupabaseRealtimeListener();
    }
    return;
  }

  const statusEl = document.getElementById('header-db-status');
  if (statusEl) statusEl.textContent = 'Online';

  // Set flag sinkronisasi awal secara sinkron SEBELUM await agar refreshDashboardData() menampilkan 0/loading sampai data lengkap
  window._initialBootJobsPending = true;
  const _bootUserRole = String(state.currentUser?.role || 'user').toLowerCase().trim();
  const _isBootExecDashRole = ['admin', 'planner', 'basecontrol', 'base_control', 'bsc', 'track', 'tim_track', 'gl', 'group_leader'].includes(_bootUserRole);
  if (_isBootExecDashRole) {
    window._initialBootHistoryPending = true;
  }

  const bootPromise = (async () => {
    try {
      // Cek role pengguna: apakah operator lapangan?
      const userRole = _bootUserRole;
      const isFieldOp = (userRole === 'mp_lt' || userRole === 'mp_wt' || userRole === 'oilman' || userRole === 'washingman' || userRole === 'operator' || userRole === 'user');

      // Muat master data (Armada & Populasi Unit pakai Fingerprint Check; skip tabel user/kontak penuh untuk role lapangan)
      const masterLoadTasks = [];
      masterLoadTasks.push(typeof syncSupabaseMasterData === 'function' ? syncSupabaseMasterData(false, { skipHeavyMaster: isFieldOp }) : Promise.resolve());
      // Muat informasi pop-up jadwal schedule (2 baris ringan untuk Oilman & Washingman + editor Admin)
      masterLoadTasks.push(typeof loadScheduleInfoFromSupabase === 'function' ? loadScheduleInfoFromSupabase(false) : Promise.resolve());

      // Tarik roster ringan window ±3 hari (1 request, cache lokal utuh) agar auto-fill Personil Schedule selalu terisi tanpa download 6.540 baris
      const rosterBootTask = (typeof loadRosterFromSupabase === 'function'
        ? loadRosterFromSupabase('__SCHEDULE_WINDOW__', false)
        : Promise.resolve());

      // OPTIMASI BOOT AWAL (Hemat Egress & Anti Double-Fetch):
      // Untuk role Dashboard manajemen, tarik Jadwal Aktif + Riwayat Selesai periode Dashboard secara PARALEL sejak detik 0
      // sehingga begitu boot selesai, angka Dashboard langsung 100% lengkap sekaligus (bukan bertahap/setengah matang).
      const bootJobsPromise = (typeof loadJobsFromSupabase === 'function' ? loadJobsFromSupabase() : Promise.resolve())
        .finally(() => {
          window._initialBootJobsPending = false;
        });
      window._initialBootJobsPromise = bootJobsPromise;

      let bootHistoryPromise = Promise.resolve();
      if (_isBootExecDashRole && typeof loadJobHistoryFromSupabase === 'function') {
        const defWeek = (typeof getMiningWeekRange === 'function')
          ? getMiningWeekRange(new Date())
          : { startDate: getEffectiveTodayString(), endDate: getEffectiveTodayString() };
        const dashStartVal = document.getElementById('dash-filter-start')?.value || defWeek.startDate;
        const dashEndVal = document.getElementById('dash-filter-end')?.value || defWeek.endDate;
        const histStart = dashStartVal <= dashEndVal ? dashStartVal : dashEndVal;
        const histEnd = dashEndVal >= dashStartVal ? dashEndVal : dashStartVal;
        window._dashboardLoadedHistRanges = window._dashboardLoadedHistRanges || new Set();
        const histKey = `${histStart}_${histEnd}`;
        window._dashboardLoadedHistRanges.add(histKey);
        bootHistoryPromise = loadJobHistoryFromSupabase(false, histStart, histEnd)
          .catch(() => {
            window._dashboardLoadedHistRanges?.delete(histKey);
            window._dashHistAttemptedFailed = window._dashHistAttemptedFailed || new Set();
            window._dashHistAttemptedFailed.add(histKey);
          })
          .finally(() => {
            window._initialBootHistoryPending = false;
            const okNow = (typeof window.isHistoryRangeCovered === 'function')
              ? window.isHistoryRangeCovered(histStart, histEnd)
              : !window._lastHistoryFetchFailed;
            if (!okNow) {
              window._dashboardLoadedHistRanges?.delete(histKey);
              window._dashHistAttemptedFailed = window._dashHistAttemptedFailed || new Set();
              window._dashHistAttemptedFailed.add(histKey);
            }
          });
      } else {
        window._initialBootHistoryPending = false;
      }
      window._initialBootHistoryPromise = bootHistoryPromise;

      // Buka WebSocket Realtime sejak awal boot agar mutasi selama proses tarik data tidak terlewat
      if (state.currentUser && typeof setupSupabaseRealtimeListener === 'function') {
        setupSupabaseRealtimeListener();
      }

      const bootTasks = [
        bootJobsPromise,
        bootHistoryPromise,
        rosterBootTask,
        ...masterLoadTasks
      ];

      await Promise.allSettled(bootTasks);

      // Jika user keburu logout di tengah proses boot, hentikan sebelum membuka WebSocket
      if (!state.currentUser) {
        teardownSupabaseSession();
        return;
      }

      window._supabaseBootedForNrp = curUserKey;

      if (typeof alignJobsWithMasterUnits === 'function') {
        alignJobsWithMasterUnits();
      }

      // Bersihkan sisa interval polling jika ada di runtime
      if (window._highFreqPollingInterval) {
        clearInterval(window._highFreqPollingInterval);
        window._highFreqPollingInterval = null;
      }

      // Pastikan WebSocket Realtime tersambung
      if (typeof setupSupabaseRealtimeListener === 'function') {
        setupSupabaseRealtimeListener();
      }

      // Hanya render tabel database roster jika user memang sedang membuka tab Master Data -> Roster
      if (state.activeTab === 'master-data' && state.masterActiveSection === 'roster' && typeof renderDatabaseRosterTable === 'function') {
        renderDatabaseRosterTable();
      }
      // refreshActiveTable() sudah menangani render & cek role tab aktif (termasuk Dashboard tanpa double-call)
      refreshActiveTable();
    } catch (e) {
      window._initialBootJobsPending = false;
      window._initialBootHistoryPending = false;
      console.warn('[Supabase] Init gagal, menggunakan local fallback:', e);
    } finally {
      window._supabaseBootPromise = null;
    }
  })();

  window._supabaseBootPromise = bootPromise;
  return bootPromise;
}

// Bus Komunikasi Realtime Antar Tab (0 ms latency)
// Helper Pemancar Sinyal Broadcast Antar-Tab Lokal (0 Kuota) —
// Catatan Audit v254: 4 tabel WAL (jobs_lt/wt, job_history_lt/wt) tidak lagi mengirim Broadcast
// Supabase ganda karena sudah ditangani penuh oleh postgres_changes WAL.
function emitJobBroadcastSignal(id, action = 'UPDATE', table = 'jobs', jobData = null) {
  try {
    if (realtimeBroadcastBus) {
      realtimeBroadcastBus.postMessage({ type: 'JOB_SIGNAL', id: String(id), action, table, data: jobData, sender: (typeof APP_CLIENT_ID !== 'undefined' ? APP_CLIENT_ID : 'cli_web') });
    }
  } catch (e) { }
}
window.emitJobBroadcastSignal = emitJobBroadcastSignal;

function _applyMasterUnitChangeBroadcast(payload) {
  try {
    const { lambung, cluster, lokasi, clearArmada, updatedAt, sender } = payload || {};
    if (sender && sender === (typeof APP_CLIENT_ID !== 'undefined' ? APP_CLIENT_ID : '')) return false;
    const cleanLb = String(lambung || '').trim().toUpperCase();
    if (!cleanLb) return false;
    const unitTs = updatedAt || new Date().toISOString();
    if (!Array.isArray(state.masterUnits)) state.masterUnits = [];
    const muIdx = state.masterUnits.findIndex(u => (u.lambung || u.no_lambung || '').trim().toUpperCase() === cleanLb);
    if (muIdx !== -1) {
      if (cluster) state.masterUnits[muIdx].cluster = cluster;
      if (lokasi) state.masterUnits[muIdx].lokasi = lokasi;
      state.masterUnits[muIdx].updatedAt = unitTs;
    }
    if (typeof safeSaveMasterUnitsToStorage === 'function') {
      safeSaveMasterUnitsToStorage({ updateTs: true, invalidateFp: true });
    }
    if (typeof propagateUnitLocationAndCluster === 'function') {
      propagateUnitLocationAndCluster(cleanLb, cluster || '', lokasi || '', false, Boolean(clearArmada));
    }
    if (typeof debouncedRefreshUI === 'function') debouncedRefreshUI();
    return true;
  } catch (e) {
    return false;
  }
}
window._applyMasterUnitChangeBroadcast = _applyMasterUnitChangeBroadcast;

function emitMasterUnitBroadcastSignal(lambung, cluster, lokasi, clearArmada = false, updatedAt = '') {
  try {
    const cleanLb = String(lambung || '').trim().toUpperCase();
    if (!cleanLb) return;
    const payload = {
      lambung: cleanLb,
      cluster: cluster ? String(cluster).trim().replace(/^KGU\s+/i, '') : '',
      lokasi: lokasi ? String(lokasi).trim().toUpperCase() : '',
      clearArmada: Boolean(clearArmada),
      updatedAt: updatedAt || new Date().toISOString(),
      sender: (typeof APP_CLIENT_ID !== 'undefined' ? APP_CLIENT_ID : 'cli_web')
    };
    if (realtimeChannel && isRealtimeSubscribed) {
      realtimeChannel.send({ type: 'broadcast', event: 'MASTER_UNIT_CHANGE', payload }).catch(() => { });
    }
    if (realtimeBroadcastBus) {
      realtimeBroadcastBus.postMessage({ type: 'MASTER_UNIT_CHANGE', ...payload });
    }
  } catch (e) { }
}
window.emitMasterUnitBroadcastSignal = emitMasterUnitBroadcastSignal;

function emitJobClosedBroadcast(histRecord, deleteIds = [], isWt = false) {
  try {
    if (!histRecord || (!histRecord.id && !histRecord.job_id)) return;
    const cleanHist = {
      ...histRecord,
      fotos: (Array.isArray(histRecord.fotos) ? histRecord.fotos : [])
        .filter(f => typeof f === 'string' && (f.startsWith('http://') || f.startsWith('https://')))
    };
    const payload = {
      hist: cleanHist,
      deleteIds: Array.isArray(deleteIds) ? deleteIds.map(String) : [],
      isWt: Boolean(isWt),
      sender: (typeof APP_CLIENT_ID !== 'undefined' ? APP_CLIENT_ID : 'cli_web')
    };
    if (realtimeBroadcastBus) {
      realtimeBroadcastBus.postMessage({ type: 'JOB_CLOSED', ...payload });
    }
  } catch (e) { }
}
window.emitJobClosedBroadcast = emitJobClosedBroadcast;

function emitBatchSyncBroadcast(table = 'jobs_lt', rows = []) {
  try {
    if (!Array.isArray(rows) || rows.length === 0) return;
    const compactRows = (rows.length <= 8) ? rows.map(r => ({ ...r })) : null;
    const payload = {
      table: String(table || 'jobs_lt'),
      count: rows.length,
      rows: compactRows,
      sender: (typeof APP_CLIENT_ID !== 'undefined' ? APP_CLIENT_ID : 'cli_web')
    };
    if (realtimeBroadcastBus) {
      realtimeBroadcastBus.postMessage({ type: 'BATCH_SYNC', ...payload });
    }
  } catch (e) { }
}
window.emitBatchSyncBroadcast = emitBatchSyncBroadcast;

let realtimeBroadcastBus = null;
try {
  if (typeof BroadcastChannel !== 'undefined') {
    realtimeBroadcastBus = new BroadcastChannel('se_realtime_sync_bus');
    realtimeBroadcastBus.onmessage = (event) => {
      const data = event.data;
      if (data && data.type === 'SCHEDULE_INFO_UPDATED' && data.row) {
        if (typeof _applyScheduleInfoRows === 'function') {
          _applyScheduleInfoRows([data.row]);
        }
        return;
      }
      if (data && data.type === 'INSPEKSI_SYNC') {
        if (typeof window.applyInspeksiBroadcastPayload === 'function') {
          window.applyInspeksiBroadcastPayload(data);
        }
        return;
      }
      if (data && data.type === 'WASH_CHECKLIST_SYNC') {
        if (typeof window.handleWashChecklistBroadcast === 'function') {
          window.handleWashChecklistBroadcast(data);
        }
        return;
      }
      if (data && data.type === 'JOB_CLOSED' && data.hist) {
        const applied = _applyRealtimeHistoryRecord(data.hist, Boolean(data.isWt), true, Array.isArray(data.deleteIds) ? data.deleteIds : null);
        if (applied) {
          if (typeof markTabsDirty === 'function') markTabsDirty(window.SCHEDULE_REALTIME_TABS || 'all');
          debouncedRefreshUI();
        }
        return;
      }
      if (data && data.type === 'MASTER_UNIT_CHANGE' && data.lambung) {
        if (typeof _applyMasterUnitChangeBroadcast === 'function') {
          _applyMasterUnitChangeBroadcast(data);
        }
        return;
      }
      if (data && data.type === 'BATCH_SYNC') {
        if (Array.isArray(data.rows) && data.rows.length > 0) {
          let ch = 0;
          for (let i = 0; i < data.rows.length; i++) {
            if (_upsertActiveJobRowFromCloud(data.rows[i])) ch++;
          }
          if (ch > 0) {
            syncGlobalCacheToState();
            debouncedRefreshUI();
          }
        } else if (typeof syncDeltaSinceLastActive === 'function') {
          syncDeltaSinceLastActive('bc_bus_batch', true);
        }
        return;
      }
      if (data && data.type === 'DATA_MUTATED') {
        console.log('[BroadcastChannel Bus] Menerima sinyal pembaruan data instan:', data.source);
        if (data.lambung && (data.cluster || data.lokasi)) {
          if (typeof propagateUnitLocationAndCluster === 'function') {
            propagateUnitLocationAndCluster(data.lambung, data.cluster, data.lokasi, false);
          }
        }
        if (data.job) {
          const existing = findJobById(String(data.job.id));
          if (existing) {
            Object.assign(existing, data.job);
          } else {
            handleRealtimeJobChange({ eventType: 'INSERT', new: data.job });
          }
        }
        debouncedRefreshUI();
      }
    };
  }
} catch (e) { }

