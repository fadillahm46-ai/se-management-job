// ============================================================================
// MODUL 12: INSPEKSI UNIT COAL, RIWAYAT INSPEKSI & LOG PICA INSPEKSI
// ============================================================================
// Fitur:
// 1. Populasi khusus Excavator Coal (non-ROM, non-HD, non-Dozer) — tepat 17 unit.
// 2. Auto-Generate Schedule Mingguan (1 unit = 1x/minggu) membagi rata 7 hari,
//    memprioritaskan 1 kluster utama per hari terlebih dahulu sebelum kluster lain.
// 3. Plotting Nama GL oleh Admin/Planner (saat generate, per baris, atau massal).
// 4. Alur Action GL mirip Top Up Oil (Minggu-Jumat langsung ACH; Akhir Week ACH/NON-ACH).
// 5. Form 5 area tetap + Tambah Komponen (AREA LAINNYA); foto & keterangan HANYA
//    diminta apabila ada area berstatus KOTOR (tidak ada foto eviden terpisah).
// 6. Auto-masuk Riwayat Inspeksi & Log PICA Inspeksi (status OPEN) bila ada temuan.
// 7. Tim Track (dan Admin/Planner) menutup temuan (OPEN -> CLOSE) dengan bukti foto
//    & keterangan; klik CLOSE membuka detail lengkap job inspeksi.
// 8. Sinkronisasi Supabase hemat kuota (cache lokal + 1-row fingerprint + WebSocket).
// ============================================================================

(function () {
  const FIXED_INSPEKSI_AREAS = [
    { area: 'ENGINE ROOM', desc: 'Tidak terdapat tumpukan batu bara serta kebocoran oli dan fuel' },
    { area: 'HYDRAULIC PUMP ROOM', desc: 'Tidak terdapat tumpukan batu bara serta kebocoran oli' },
    { area: 'BATTERY ROOM', desc: 'Tidak terdapat tumpukan batu bara' },
    { area: 'AREA CONTROL VALVE', desc: 'Tidak terdapat tumpukan batu bara serta kebocoran oli' },
    { area: 'BOTTOM GUARD', desc: 'Apakah bottom guard sudah di lakukan modifikasi ? (Engine & Main Pump)' }
  ];
  const CUSTOM_AREA_DESC = 'Tidak terdapat tumpukan batu bara serta kebocoran oli, atau kebocoran fuel';

  const FIXED_AREA_DESC_MAP = new Map(
    FIXED_INSPEKSI_AREAS.map(a => [_normAreaKeyRaw(a.area), a.desc])
  );

  function _normAreaKeyRaw(name) {
    return String(name || '')
      .toUpperCase()
      .replace(/^KEBERSIHAN\s+/i, '')
      .replace(/^AREA\s+(?!CONTROL VALVE\b|LAINNYA\b)/i, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function _isBadStatus(st) {
    const v = String(st || '').toLowerCase().trim();
    return v === 'bad' || v === 'kotor';
  }

  function _getAreaDesc(areaName, fallbackCustom = false) {
    const key = _normAreaKeyRaw(areaName);
    if (FIXED_AREA_DESC_MAP.has(key)) return FIXED_AREA_DESC_MAP.get(key);
    return fallbackCustom ? CUSTOM_AREA_DESC : CUSTOM_AREA_DESC;
  }

  function _getWeekLabel(dateStr) {
    const clean = String(dateStr || '').split('T')[0];
    const d = new Date(`${clean}T12:00:00`);
    if (isNaN(d.getTime())) return 'W-';
    const startOfYear = new Date(d.getFullYear(), 0, 1);
    const pastDaysOfYear = (d - startOfYear) / 86400000;
    const weekNum = Math.ceil((pastDaysOfYear + startOfYear.getDay() + 1) / 7);
    return `W${weekNum || 1}`;
  }

  const STORAGE_KEYS = {
    SCHED: 'SE_INSPEKSI_SCHEDULES_V1',
    HIST: 'SE_INSPEKSI_HISTORY_V1',
    PICA: 'SE_INSPEKSI_PICA_V1'
  };

  const DAY_NAMES_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  const MONTH_NAMES_ID = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

  function _formatLongDateUpper(dateStr) {
    if (!dateStr) return '-';
    if (typeof formatIndonesianDateWithDay === 'function') {
      return String(formatIndonesianDateWithDay(dateStr) || '').toUpperCase();
    }
    const clean = String(dateStr).split('T')[0];
    const d = new Date(`${clean}T12:00:00`);
    if (isNaN(d.getTime())) return clean;
    return `${DAY_NAMES_ID[d.getDay()]}, ${d.getDate()} ${MONTH_NAMES_ID[d.getMonth()]} ${d.getFullYear()}`.toUpperCase();
  }

  let _missingTableWarned = false;
  let _inspeksiGenDraftPlan = [];
  let _inspeksiAchDraftItems = [];
  let _inspeksiPicaClosePhotos = [];
  let _pendingDecisionScheduleId = null;
  let _currentAchUnitNo = '';
  let _currentAchRefDate = '';
  let _isLoadingInspeksiCloud = false;
  let _lastInspeksiSyncTs = 0;

  function _esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function _clearIfBrowserAutofill(inputEl) {
    if (!inputEl) return false;
    try {
      if (inputEl.matches && inputEl.matches(':-webkit-autofill')) {
        inputEl.value = '';
        const btn = inputEl.parentElement?.querySelector('.search-clear-btn');
        if (btn) btn.classList.add('hidden');
        return true;
      }
    } catch (_) { }
    return false;
  }

  function _syncSearchInputWithState(inputEl, expectedVal) {
    if (!inputEl) return;
    const isAutofill = _clearIfBrowserAutofill(inputEl);
    const exp = isAutofill ? '' : String(expectedVal || '');
    if (String(inputEl.value || '') !== exp) {
      inputEl.value = exp;
    }
    const btn = inputEl.parentElement?.querySelector('.search-clear-btn');
    if (btn) {
      btn.classList.toggle('hidden', !String(inputEl.value || '').trim());
    }
    if (!String(inputEl.value || '').trim() && document.activeElement !== inputEl) {
      inputEl.setAttribute('readonly', 'readonly');
    }
  }

  function _todayStr() {
    if (typeof getEffectiveTodayString === 'function') return getEffectiveTodayString();
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function _nowTimeStr() {
    const d = new Date();
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }

  function _addDays(dateStr, delta) {
    const base = new Date(`${String(dateStr).split('T')[0]}T12:00:00`);
    if (isNaN(base.getTime())) return dateStr;
    base.setDate(base.getDate() + delta);
    return `${base.getFullYear()}-${String(base.getMonth() + 1).padStart(2, '0')}-${String(base.getDate()).padStart(2, '0')}`;
  }

  function _getWeekRange(refDateStr) {
    const dStr = refDateStr || _todayStr();
    if (typeof getMiningWeekRange === 'function') {
      const r = getMiningWeekRange(dStr);
      if (r && r.startDate && r.endDate) return { startDate: r.startDate, endDate: r.endDate };
    }
    const d = new Date(`${String(dStr).split('T')[0]}T12:00:00`);
    const dow = d.getDay();
    const startDate = _addDays(dStr, -dow);
    const endDate = _addDays(startDate, 6);
    return { startDate, endDate };
  }

  function _formatDateId(dateStr, withDay = false) {
    if (!dateStr) return '-';
    const clean = String(dateStr).split('T')[0];
    const p = clean.split('-');
    if (p.length !== 3) return clean;
    if (!withDay) return `${p[2]}/${p[1]}/${p[0]}`;
    const d = new Date(`${clean}T12:00:00`);
    const dayName = isNaN(d.getTime()) ? '' : DAY_NAMES_ID[d.getDay()];
    return dayName ? `${dayName}, ${p[2]}/${p[1]}/${p[0]}` : `${p[2]}/${p[1]}/${p[0]}`;
  }

  function _normCluster(raw) {
    const s = String(raw || '').trim();
    if (!s) return 'Tengah';
    const up = s.toUpperCase();
    if (up.includes('ROM')) return 'ROM';
    if (up.includes('SELATAN')) return 'Selatan';
    if (up.includes('UTARA')) return 'Utara';
    if (up.includes('TENGAH')) return 'Tengah';
    return s.replace(/^KGU\s+/i, '').trim() || 'Tengah';
  }

  function _naturalSortUnits(a, b) {
    return String(a.noLambung || '').localeCompare(String(b.noLambung || ''), 'en', { numeric: true });
  }

  function _isAdminOp() {
    if (typeof isAdminOrPlanner === 'function') return isAdminOrPlanner();
    const r = String(state.currentUser?.role || '').toLowerCase();
    return r === 'admin' || r === 'planner';
  }

  function _isGlRole() {
    const r = String(state.currentUser?.role || '').toLowerCase().trim();
    return r === 'gl' || r === 'group_leader';
  }

  function _isTrackRole() {
    const r = String(state.currentUser?.role || '').toLowerCase().trim();
    return r === 'track' || r === 'tim_track';
  }

  function _ensureInspeksiState() {
    if (!Array.isArray(state.inspeksiSchedules)) state.inspeksiSchedules = [];
    if (!Array.isArray(state.inspeksiHistory)) state.inspeksiHistory = [];
    if (!Array.isArray(state.inspeksiPica)) state.inspeksiPica = [];
    if (!state.inspeksiFilter) {
      state.inspeksiFilter = { viewMode: 'day', weekStart: '', date: '', cluster: 'all', gl: 'all', search: '' };
    }
    if (!state.inspeksiFilter.viewMode) state.inspeksiFilter.viewMode = 'day';
    if (!state.riwayatInspeksiFilter) {
      const wk = _getWeekRange(_todayStr());
      state.riwayatInspeksiFilter = {
        dateFrom: wk.startDate,
        dateTo: wk.endDate,
        cluster: 'all',
        status: 'all',
        search: '',
        _initialized: true
      };
    }
    if (!state.picaInspeksiFilter) {
      const wk = _getWeekRange(_todayStr());
      state.picaInspeksiFilter = {
        dateFrom: wk.startDate,
        dateTo: wk.endDate,
        cluster: 'all',
        status: 'all',
        search: '',
        _initialized: true
      };
    }
  }

  const INSPEKSI_SCHED_COLS = 'id,week_start,week_end,tanggal,no_lambung,type_unit,cluster,lokasi,gl_name,gl_nrp,status,has_temuan,temuan_count,pica_status,history_id,pica_id,created_by,created_at,updated_at';
  const INSPEKSI_HIST_COLS = 'id,schedule_id,week_start,week_end,tanggal_rencana,tanggal_eksekusi,waktu_eksekusi,no_lambung,type_unit,cluster,lokasi,gl_name,gl_nrp,executed_by,executed_by_nrp,status_final,non_ach_category,non_ach_reason,items,total_bersih,total_kotor,has_temuan,pica_id,pica_status,created_at,updated_at';
  const INSPEKSI_PICA_COLS = 'id,history_id,schedule_id,tanggal,waktu,no_lambung,type_unit,cluster,lokasi,gl_name,gl_nrp,temuan_items,temuan_count,status,close_notes,close_photos,closed_by,closed_by_nrp,closed_at,created_at,updated_at';

  function _filterHttpPhotosOnly(arr) {
    if (!Array.isArray(arr)) return [];
    return arr.filter(p => typeof p === 'string' && /^https?:\/\//i.test(p.trim()));
  }

  function _sanitizeInspeksiRecordForCloud(rec) {
    if (!rec || typeof rec !== 'object') return rec;
    const out = { ...rec };
    if (Array.isArray(out.items)) {
      out.items = out.items.map(it => it && typeof it === 'object'
        ? { ...it, photos: _filterHttpPhotosOnly(it.photos) }
        : it);
    }
    if (Array.isArray(out.temuan_items)) {
      out.temuan_items = out.temuan_items.map(it => it && typeof it === 'object'
        ? { ...it, photos: _filterHttpPhotosOnly(it.photos) }
        : it);
    }
    if (Array.isArray(out.close_photos)) {
      out.close_photos = _filterHttpPhotosOnly(out.close_photos);
    }
    return out;
  }

  function _saveLocalCache() {
    _ensureInspeksiState();
    try {
      if (typeof safeStorage !== 'undefined') {
        const trimmedSched = (state.inspeksiSchedules || []).slice(-300);
        const trimmedHist = (state.inspeksiHistory || []).slice(0, 150).map(_sanitizeInspeksiRecordForCloud);
        const trimmedPica = (state.inspeksiPica || []).slice(0, 150).map(_sanitizeInspeksiRecordForCloud);
        safeStorage.setItem(STORAGE_KEYS.SCHED, JSON.stringify(trimmedSched));
        safeStorage.setItem(STORAGE_KEYS.HIST, JSON.stringify(trimmedHist));
        safeStorage.setItem(STORAGE_KEYS.PICA, JSON.stringify(trimmedPica));
      }
    } catch (e) { }
  }

  function loadInspeksiLocalCache() {
    _ensureInspeksiState();
    try {
      if (typeof safeStorage !== 'undefined') {
        const s = safeStorage.getItem(STORAGE_KEYS.SCHED);
        const h = safeStorage.getItem(STORAGE_KEYS.HIST);
        const p = safeStorage.getItem(STORAGE_KEYS.PICA);
        if (s && state.inspeksiSchedules.length === 0) {
          const parsed = JSON.parse(s);
          if (Array.isArray(parsed)) state.inspeksiSchedules = parsed;
        }
        if (h && state.inspeksiHistory.length === 0) {
          const parsed = JSON.parse(h);
          if (Array.isArray(parsed)) state.inspeksiHistory = parsed;
        }
        if (p && state.inspeksiPica.length === 0) {
          const parsed = JSON.parse(p);
          if (Array.isArray(parsed)) state.inspeksiPica = parsed;
        }
      }
    } catch (e) { }
  }

  function _isTableMissingError(err) {
    if (!err) return false;
    const code = String(err.code || '').toUpperCase();
    const msg = String(err.message || err.details || '').toLowerCase();
    return code === 'PGRST205' || code === '42P01' || msg.includes('could not find the table') || msg.includes('does not exist');
  }

  function _warnMissingTableOnce(err) {
    if (_isTableMissingError(err) && !_missingTableWarned) {
      _missingTableWarned = true;
      if (typeof showToast === 'function') {
        showToast('Tabel Inspeksi belum tersedia di Supabase. Jalankan file supabase_inspeksi_setup.sql di SQL Editor.', 'warning');
      }
    }
  }

  // --------------------------------------------------------------------------
  // 1. POPULASI UNIT COAL EXCAVATOR SAJA (NON-ROM, NON-HD, NON-DOZER)
  // --------------------------------------------------------------------------
  function _ensureMasterUnitsLoadedSync() {
    if (!Array.isArray(state.masterUnits) || state.masterUnits.length === 0) {
      try {
        const raw = typeof safeStorage !== 'undefined' ? safeStorage.getItem('SE_MASTER_UNITS') : null;
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed) && parsed.length > 0) state.masterUnits = parsed;
        }
      } catch (e) { }
    }
  }

  function getEligibleCoalUnitsForInspeksi() {
    _ensureMasterUnitsLoadedSync();
    const rawUnits = Array.isArray(state.masterUnits) ? state.masterUnits : [];
    const seen = new Set();
    const result = [];

    rawUnits.forEach(u => {
      if (!u) return;
      if (u.statusAktif === false || u.status_aktif === false) return;
      const kat = String(u.kategori || '').trim().toLowerCase();
      if (kat !== 'coal') return;

      const noLambung = String(u.lambung || u.noLambung || u.no_lambung || '').trim().toUpperCase();
      if (!noLambung || seen.has(noLambung)) return;

      const lokasi = String(u.lokasi || '').trim();
      const rawCluster = String(u.cluster || '').trim();
      const normCl = _normCluster(rawCluster);
      const parentCl = (typeof getParentCluster === 'function') ? _normCluster(getParentCluster(rawCluster)) : normCl;

      if (parentCl.toUpperCase() === 'ROM' || lokasi.toUpperCase().includes('ROM')) return;
      if (/^(HD|D85|D15|WB|EB)/i.test(noLambung)) return;
      if (!/^E/i.test(noLambung)) return;

      seen.add(noLambung);
      result.push({
        noLambung,
        typeUnit: String(u.type || u.typeUnit || u.type_model || u.type_unit || 'Excavator Coal').trim(),
        cluster: parentCl,
        lokasi: lokasi || `COAL ${parentCl.toUpperCase()}`
      });
    });

    return result.sort(_naturalSortUnits);
  }
  window.getEligibleCoalUnitsForInspeksi = getEligibleCoalUnitsForInspeksi;

  // --------------------------------------------------------------------------
  // 2. DAFTAR GROUP LEADER (GL) TERSEDIA UNTUK PLOTTING
  // --------------------------------------------------------------------------
  function getAvailableGlUsers() {
    const mockGlPool = (typeof MOCK_USERS !== 'undefined' && Array.isArray(MOCK_USERS))
      ? MOCK_USERS.filter(u => u && String(u.role || '').toLowerCase() === 'gl' && /^\d+$/.test(String(u.nrp || '').trim()))
      : [];
    const pool = [
      ...mockGlPool,
      ...(Array.isArray(state.masterUsers) ? state.masterUsers : [])
    ];
    const seenNrps = new Set();
    const seenNames = new Set();
    const glList = [];

    pool.forEach(u => {
      if (!u || u.statusAktif === false || u.status_aktif === false) return;
      const r = String(u.role || '').toLowerCase().trim();
      if (r !== 'gl' && r !== 'group_leader') return;

      const nrp = String(u.nrp || '').trim();
      const nama = String(u.nama || '').trim();
      if (!nama) return;

      // Kecualikan akun contoh generik 'gl'
      if (nrp.toLowerCase() === 'gl' || nama.toLowerCase() === 'group leader' || nama.toLowerCase() === 'group leader coal') return;

      if (nrp && seenNrps.has(nrp.toUpperCase())) return;
      const nameKey = nama.toUpperCase();
      if (seenNames.has(nameKey)) return;

      if (nrp) seenNrps.add(nrp.toUpperCase());
      seenNames.add(nameKey);
      glList.push({ nrp, nama });
    });

    return glList.sort((a, b) => a.nama.localeCompare(b.nama));
  }
  window.getAvailableGlUsers = getAvailableGlUsers;

  function _refreshGlDatalistAndFilter() {
    const glList = getAvailableGlUsers();
    const dl = document.getElementById('inspeksi-gl-datalist');
    if (dl) {
      dl.innerHTML = glList.map(g => `<option value="${_esc(g.nama)}">${_esc(g.nrp ? g.nama + ' (' + g.nrp + ')' : g.nama)}</option>`).join('');
    }
    const sel = document.getElementById('inspeksi-filter-gl');
    if (sel) {
      const cur = sel.value || state.inspeksiFilter?.gl || 'all';
      let opts = '<option value="all">Semua GL</option>';
      if (_isGlRole() && state.currentUser?.nama) {
        opts += `<option value="MINE">Tugas Saya (${_esc(state.currentUser.nama)})</option>`;
      }
      glList.forEach(g => {
        opts += `<option value="${_esc(g.nama)}">${_esc(g.nama)}</option>`;
      });
      sel.innerHTML = opts;
      if ([...sel.options].some(o => o.value === cur)) sel.value = cur;
      else sel.value = 'all';
    }
  }

  // --------------------------------------------------------------------------
  // 3. ALGORITMA GENERATE MINGGUAN CLUSTER-FIRST 7 HARI (1 UNIT = 1X/MINGGU)
  // --------------------------------------------------------------------------
  function buildWeeklyInspeksiPlan(weekStartStr, existingWeekSchedules = null) {
    const range = _getWeekRange(weekStartStr || _todayStr());
    const units = getEligibleCoalUnitsForInspeksi();
    if (units.length === 0) return [];

    // Peta jadwal yang sudah ada pada minggu tersebut untuk mempertahankan status/GL jika ada
    const existingByUnit = new Map();
    const srcList = Array.isArray(existingWeekSchedules)
      ? existingWeekSchedules
      : (state.inspeksiSchedules || []).filter(s => String(s.week_start || '') === range.startDate);
    srcList.forEach(s => {
      if (s && s.no_lambung) existingByUnit.set(String(s.no_lambung).toUpperCase(), s);
    });

    // Kelompokkan unit berdasarkan cluster lalu urutkan cluster terbanyak -> tersedikit
    const byCluster = new Map();
    units.forEach(u => {
      const cl = u.cluster || 'Tengah';
      if (!byCluster.has(cl)) byCluster.set(cl, []);
      byCluster.get(cl).push(u);
    });

    const clusterGroups = Array.from(byCluster.entries())
      .map(([cluster, list]) => ({ cluster, units: list.sort(_naturalSortUnits) }))
      .sort((a, b) => b.units.length - a.units.length || a.cluster.localeCompare(b.cluster));

    const TOTAL_DAYS = 7;
    const planRows = [];

    if (clusterGroups.length <= TOTAL_DAYS) {
      // Alokasi hari proporsional berbasiskan terbesar-lebih-dulu agar setiap hari murni 1 kluster
      const alloc = clusterGroups.map(g => ({ ...g, days: 1 }));
      let remainingDays = TOTAL_DAYS - clusterGroups.length;
      while (remainingDays > 0) {
        let bestIdx = -1;
        let bestRatio = -1;
        for (let i = 0; i < alloc.length; i++) {
          if (alloc[i].days >= alloc[i].units.length) continue;
          const ratio = alloc[i].units.length / alloc[i].days;
          if (ratio > bestRatio) {
            bestRatio = ratio;
            bestIdx = i;
          }
        }
        if (bestIdx === -1) break;
        alloc[bestIdx].days += 1;
        remainingDays -= 1;
      }

      let dayCursor = 0;
      alloc.forEach(grp => {
        const dCount = grp.days;
        const base = Math.floor(grp.units.length / dCount);
        const rem = grp.units.length % dCount;
        let uIdx = 0;
        for (let d = 0; d < dCount; d++) {
          const take = base + (d < rem ? 1 : 0);
          const dateStr = _addDays(range.startDate, dayCursor);
          dayCursor += 1;
          for (let k = 0; k < take; k++) {
            const u = grp.units[uIdx++];
            if (!u) continue;
            const prev = existingByUnit.get(u.noLambung);
            planRows.push({
              id: prev?.id || `INSP-SCH-${range.startDate}-${u.noLambung}`,
              week_start: range.startDate,
              week_end: range.endDate,
              tanggal: prev && prev.status && prev.status !== 'scheduled' ? prev.tanggal : dateStr,
              no_lambung: u.noLambung,
              type_unit: u.typeUnit,
              cluster: u.cluster,
              lokasi: prev?.lokasi || u.lokasi,
              gl_name: prev?.gl_name || '',
              gl_nrp: prev?.gl_nrp || '',
              status: prev?.status || 'scheduled',
              has_temuan: Boolean(prev?.has_temuan),
              temuan_count: Number(prev?.temuan_count || 0),
              pica_status: prev?.pica_status || '-',
              history_id: prev?.history_id || null,
              pica_id: prev?.pica_id || null
            });
          }
        }
      });
    } else {
      // Fallback jika suatu saat jumlah cluster melebihi 7: tetap jaga urutan cluster & bagi merata per hari
      const ordered = [];
      clusterGroups.forEach(g => ordered.push(...g.units));
      const base = Math.floor(ordered.length / TOTAL_DAYS);
      const rem = ordered.length % TOTAL_DAYS;
      let idx = 0;
      for (let day = 0; day < TOTAL_DAYS; day++) {
        const take = base + (day < rem ? 1 : 0);
        const dateStr = _addDays(range.startDate, day);
        for (let k = 0; k < take; k++) {
          const u = ordered[idx++];
          if (!u) continue;
          const prev = existingByUnit.get(u.noLambung);
          planRows.push({
            id: prev?.id || `INSP-SCH-${range.startDate}-${u.noLambung}`,
            week_start: range.startDate,
            week_end: range.endDate,
            tanggal: prev && prev.status && prev.status !== 'scheduled' ? prev.tanggal : dateStr,
            no_lambung: u.noLambung,
            type_unit: u.typeUnit,
            cluster: u.cluster,
            lokasi: prev?.lokasi || u.lokasi,
            gl_name: prev?.gl_name || '',
            gl_nrp: prev?.gl_nrp || '',
            status: prev?.status || 'scheduled',
            has_temuan: Boolean(prev?.has_temuan),
            temuan_count: Number(prev?.temuan_count || 0),
            pica_status: prev?.pica_status || '-',
            history_id: prev?.history_id || null,
            pica_id: prev?.pica_id || null
          });
        }
      }
    }

    return planRows;
  }
  window.buildWeeklyInspeksiPlan = buildWeeklyInspeksiPlan;

  // --------------------------------------------------------------------------
  // 4. SINKRONISASI SUPABASE (HEMAT KUOTA: FINGERPRINT + REALTIME)
  // --------------------------------------------------------------------------
  const INSPEKSI_FP_CHECKS = [
    { table: 'inspeksi_schedules', tsCol: 'updated_at' },
    { table: 'inspeksi_history', tsCol: 'updated_at' },
    { table: 'inspeksi_pica', tsCol: 'updated_at' }
  ];

  async function loadInspeksiDataFromSupabase(force = false) {
    _ensureInspeksiState();
    loadInspeksiLocalCache();
    if (!state.supabaseClient) return false;
    if (_isLoadingInspeksiCloud) return false;
    const now = Date.now();
    const isWsHealthy = (typeof window.isSupabaseRealtimeHealthy === 'function')
      ? window.isSupabaseRealtimeHealthy()
      : Boolean(window._supaRealtimeHealthy);

    // Hemat Log Ingestion: bila sesi ini sudah sinkron & Broadcast Realtime aktif -> 0 HTTP request saat pindah tab!
    // Bila WebSocket sedang offline, gunakan cooldown 5 menit (sebelumnya 5 detik).
    if (!force && window._hasLoadedInspeksiCloud) {
      if (isWsHealthy || (now - _lastInspeksiSyncTs) < 300000) {
        return false;
      }
    }

    // Jika belum pernah load di sesi ini tetapi cache lokal sudah berisi data, cek Fingerprint 1x/tabel sebelum SELECT * penuh
    let pendingFpSig = null;
    const hasLocalInsp = (state.inspeksiSchedules.length > 0 || state.inspeksiHistory.length > 0 || state.inspeksiPica.length > 0);
    if (!force && !window._hasLoadedInspeksiCloud && typeof checkSupabaseTableFingerprint === 'function') {
      const fp = await checkSupabaseTableFingerprint('SE_INSPEKSI_FP', INSPEKSI_FP_CHECKS);
      if (fp.ok) pendingFpSig = fp.signature;
      if (hasLocalInsp && fp.ok && fp.match) {
        window._hasLoadedInspeksiCloud = true;
        _lastInspeksiSyncTs = Date.now();
        return false;
      }
    }

    _isLoadingInspeksiCloud = true;
    try {
      const [schedRes, histRes, picaRes] = await Promise.all([
        state.supabaseClient.from('inspeksi_schedules').select(INSPEKSI_SCHED_COLS).order('tanggal', { ascending: true }).order('cluster', { ascending: true }).limit(400),
        state.supabaseClient.from('inspeksi_history').select(INSPEKSI_HIST_COLS).order('tanggal_eksekusi', { ascending: false }).order('created_at', { ascending: false }).limit(300),
        state.supabaseClient.from('inspeksi_pica').select(INSPEKSI_PICA_COLS).order('tanggal', { ascending: false }).order('created_at', { ascending: false }).limit(300)
      ]);

      const anyErr = schedRes.error || histRes.error || picaRes.error;
      if (anyErr) {
        _warnMissingTableOnce(anyErr);
        return false;
      }

      if (Array.isArray(schedRes.data)) state.inspeksiSchedules = schedRes.data;
      if (Array.isArray(histRes.data)) state.inspeksiHistory = histRes.data;
      if (Array.isArray(picaRes.data)) state.inspeksiPica = picaRes.data;

      window._hasLoadedInspeksiCloud = true;
      _lastInspeksiSyncTs = Date.now();
      _saveLocalCache();
      if (pendingFpSig && typeof saveSupabaseFingerprint === 'function') {
        saveSupabaseFingerprint('SE_INSPEKSI_FP', pendingFpSig);
      } else if (force && typeof safeStorage !== 'undefined') {
        safeStorage.removeItem('SE_INSPEKSI_FP');
      }
      return true;
    } catch (e) {
      console.warn('[Inspeksi] Sync error:', e);
      return false;
    } finally {
      _isLoadingInspeksiCloud = false;
    }
  }
  window.loadInspeksiDataFromSupabase = loadInspeksiDataFromSupabase;

  function _emitInspeksiBroadcast(action, payloadObj) {
    try {
      const sender = (typeof APP_CLIENT_ID !== 'undefined' ? APP_CLIENT_ID : '');
      const cleanObj = { ...payloadObj };
      if (cleanObj.history) cleanObj.history = _sanitizeInspeksiRecordForCloud(cleanObj.history);
      if (cleanObj.pica) cleanObj.pica = _sanitizeInspeksiRecordForCloud(cleanObj.pica);
      if (Array.isArray(cleanObj.updatedPicas)) {
        cleanObj.updatedPicas = cleanObj.updatedPicas.map(_sanitizeInspeksiRecordForCloud);
      }
      const fullPayload = { action, ...cleanObj, sender };
      if (typeof realtimeBroadcastBus !== 'undefined' && realtimeBroadcastBus) {
        realtimeBroadcastBus.postMessage({ type: 'INSPEKSI_SYNC', ...fullPayload });
      }
      const ch = (typeof window.getActiveSupabaseRealtimeChannel === 'function' ? window.getActiveSupabaseRealtimeChannel() : null)
        || state.supabaseClient?.getChannels?.().find(c => c.state === 'joined' && c.topic && c.topic.includes('job-sync'));
      if (ch && ch.state === 'joined') {
        ch.send({
          type: 'broadcast',
          event: 'INSPEKSI_SYNC',
          payload: fullPayload
        }).catch(() => { });
      }
    } catch (e) { }
  }
  window._sanitizeInspeksiRecordForCloud = _sanitizeInspeksiRecordForCloud;

  function _upsertInspeksiLocalItem(listKey, row) {
    if (!row || !row.id) return false;
    const arr = Array.isArray(state[listKey]) ? state[listKey] : [];
    const sid = String(row.id);
    const idx = arr.findIndex(x => String(x?.id) === sid);
    if (idx !== -1) arr[idx] = { ...arr[idx], ...row };
    else arr.unshift(row);
    state[listKey] = arr;
    return true;
  }

  function applyInspeksiBroadcastPayload(payload) {
    if (!payload) return false;
    _ensureInspeksiState();
    const act = String(payload.action || '').toUpperCase();
    let changed = false;

    if (act === 'SCHEDULE_BATCH' && Array.isArray(payload.rows)) {
      payload.rows.forEach(r => { if (_upsertInspeksiLocalItem('inspeksiSchedules', r)) changed = true; });
    } else if (act === 'SCHEDULE_UPSERT' && payload.row) {
      changed = _upsertInspeksiLocalItem('inspeksiSchedules', payload.row) || changed;
    } else if (act === 'SCHEDULE_DELETE' && payload.id) {
      const delId = String(payload.id);
      const prevLen = state.inspeksiSchedules.length;
      state.inspeksiSchedules = state.inspeksiSchedules.filter(x => String(x?.id) !== delId);
      if (state.inspeksiSchedules.length !== prevLen) changed = true;
    } else if (act === 'ACH_SUBMITTED' || act === 'NON_ACH_SUBMITTED') {
      if (payload.schedule) changed = _upsertInspeksiLocalItem('inspeksiSchedules', payload.schedule) || changed;
      if (payload.history) changed = _upsertInspeksiLocalItem('inspeksiHistory', payload.history) || changed;
      if (payload.pica) changed = _upsertInspeksiLocalItem('inspeksiPica', payload.pica) || changed;
      if (Array.isArray(payload.updatedPicas)) {
        payload.updatedPicas.forEach(ep => { if (_upsertInspeksiLocalItem('inspeksiPica', ep)) changed = true; });
      }
    } else if (act === 'PICA_CLOSED') {
      if (payload.pica) changed = _upsertInspeksiLocalItem('inspeksiPica', payload.pica) || changed;
      if (payload.history) changed = _upsertInspeksiLocalItem('inspeksiHistory', payload.history) || changed;
      if (payload.schedule) changed = _upsertInspeksiLocalItem('inspeksiSchedules', payload.schedule) || changed;
    }

    if (changed) {
      _saveLocalCache();
      renderInspeksiTabByKey(state.activeTab);
    }
    return changed;
  }
  window.applyInspeksiBroadcastPayload = applyInspeksiBroadcastPayload;

  function handleInspeksiRealtimeEvent(tableName, payload) {
    _ensureInspeksiState();
    const ev = String(payload?.eventType || '').toUpperCase();
    const row = payload?.new || payload?.old;
    if (!row || !row.id) return;

    const listKey = tableName === 'inspeksi_schedules'
      ? 'inspeksiSchedules'
      : (tableName === 'inspeksi_history' ? 'inspeksiHistory' : 'inspeksiPica');
    const arr = state[listKey] || [];
    const sid = String(row.id);

    if (ev === 'DELETE') {
      state[listKey] = arr.filter(x => String(x.id) !== sid);
    } else {
      const idx = arr.findIndex(x => String(x.id) === sid);
      if (idx !== -1) arr[idx] = { ...arr[idx], ...row };
      else arr.unshift(row);
      state[listKey] = arr;
    }
    _saveLocalCache();
    renderInspeksiTabByKey(state.activeTab);
  }
  window.handleInspeksiRealtimeEvent = handleInspeksiRealtimeEvent;

  // --------------------------------------------------------------------------
  // 5. RENDER TAB 1: JADWAL INSPEKSI (#tab-inspeksi)
  // --------------------------------------------------------------------------
  function _syncInspeksiAdminVisibility() {
    const adminCtrl = document.getElementById('inspeksi-admin-controls');
    if (adminCtrl) {
      if (_isAdminOp()) {
        adminCtrl.classList.remove('hidden');
        adminCtrl.classList.add('flex');
      } else {
        adminCtrl.classList.add('hidden');
        adminCtrl.classList.remove('flex');
      }
    }
  }
  window.syncInspeksiRoleUI = function () {
    _syncInspeksiAdminVisibility();
    const c = document.getElementById('inspeksi-table-container');
    if (c) c.innerHTML = '';
  };

  function _syncInspeksiViewModeButtons() {
    _ensureInspeksiState();
    const vm = (state.inspeksiFilter.viewMode === 'week') ? 'week' : 'day';
    const bWeek = document.getElementById('btn-inspeksi-mode-week');
    const bDay = document.getElementById('btn-inspeksi-mode-day');
    if (bWeek && bDay) {
      const activeCls = 'flex-1 md:flex-none px-3 py-1.5 rounded-lg font-bold text-xs bg-white text-emerald-700 shadow-2xs transition cursor-pointer';
      const inactiveCls = 'flex-1 md:flex-none px-3 py-1.5 rounded-lg font-bold text-xs text-slate-600 hover:text-slate-900 transition cursor-pointer';
      bWeek.className = (vm === 'week') ? activeCls : inactiveCls;
      bDay.className = (vm === 'day') ? activeCls : inactiveCls;
    }
  }

  function setInspeksiViewMode(mode) {
    _ensureInspeksiState();
    state.inspeksiFilter.viewMode = (mode === 'week') ? 'week' : 'day';
    _syncInspeksiViewModeButtons();
    renderInspeksiScheduleTable();
    if (typeof updateFilterGroupVisualState === 'function') updateFilterGroupVisualState('inspeksi');
  }
  window.setInspeksiViewMode = setInspeksiViewMode;

  function jumpToInspeksiPendingDate(dateStr) {
    _ensureInspeksiState();
    if (!dateStr) return;
    state.inspeksiFilter.viewMode = 'day';
    state.inspeksiFilter.date = dateStr;
    const inp = document.getElementById('inspeksi-filter-date');
    if (inp) inp.value = dateStr;
    _syncInspeksiViewModeButtons();
    renderInspeksiScheduleTable();
    if (typeof updateFilterGroupVisualState === 'function') updateFilterGroupVisualState('inspeksi');
  }
  window.jumpToInspeksiPendingDate = jumpToInspeksiPendingDate;

  function renderInspeksiPendingBanner() {
    const container = document.getElementById('inspeksi-pending-banner-container');
    if (!container) return;
    _ensureInspeksiState();
    const todayStr = _todayStr();
    const minDateLimit = _addDays(todayStr, -7);
    const clusterFilter = String(state.inspeksiFilter.cluster || 'all').toLowerCase();
    const glFilter = String(state.inspeksiFilter.gl || 'all');

    // Bangun index riwayat yang sudah selesai agar bebas ghost pendingan
    const closedSchedIds = new Set();
    const closedUnitWeekKeys = new Set();
    (state.inspeksiHistory || []).forEach(h => {
      if (!h) return;
      const sf = String(h.status_final || '').toUpperCase().trim();
      if (sf !== 'ACHIEVED' && sf !== 'NON_ACH') return;
      if (h.schedule_id) closedSchedIds.add(String(h.schedule_id));
      const no = String(h.no_lambung || '').trim().toUpperCase();
      const ws = String(h.week_start || '').split('T')[0];
      if (no && ws) closedUnitWeekKeys.add(`${no}|${ws}`);
    });

    const pendingDatesSet = new Set();
    (state.inspeksiSchedules || []).forEach(s => {
      if (!s) return;
      const jDate = String(s.tanggal || '').split('T')[0];
      if (!jDate || jDate >= todayStr || jDate < minDateLimit) return;

      if (clusterFilter !== 'all' && _normCluster(s.cluster).toLowerCase() !== clusterFilter) return;
      if (glFilter === 'MINE') {
        const myName = String(state.currentUser?.nama || '').trim().toLowerCase();
        if (myName && String(s.gl_name || '').trim().toLowerCase() !== myName) return;
      } else if (glFilter !== 'all') {
        if (String(s.gl_name || '').trim().toLowerCase() !== glFilter.trim().toLowerCase()) return;
      }

      const st = String(s.status || 'scheduled').toLowerCase().trim();
      const isActioned = ['ach', 'achieved', 'done', 'non_ach', 'non-ach', 'cancel', 'cancelled'].includes(st)
        || closedSchedIds.has(String(s.id || ''))
        || closedUnitWeekKeys.has(`${String(s.no_lambung || '').trim().toUpperCase()}|${String(s.week_start || '').split('T')[0]}`);
      const isPending = (st === '' || st === 'scheduled' || st === 'pending') && !isActioned;
      if (isPending) pendingDatesSet.add(jDate);
    });

    const pendingDates = Array.from(pendingDatesSet).sort();
    if (pendingDates.length === 0) {
      container.innerHTML = '';
      container.classList.add('hidden');
      return;
    }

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
      return `<button type="button" onclick="jumpToInspeksiPendingDate('${_esc(dStr)}')" class="inline-flex items-center justify-center px-2 py-0.5 min-w-[24px] h-6 rounded-md bg-amber-300 hover:bg-amber-400 active:scale-95 text-amber-950 font-bold text-xs shadow-2xs border border-amber-400 transition cursor-pointer" title="Lihat pendingan tanggal ${_esc(dStr)}">${_esc(displayNum)}</button>`;
    });

    let badgesSentenceHtml = '';
    if (badgesList.length === 1) {
      badgesSentenceHtml = badgesList[0];
    } else if (badgesList.length === 2) {
      badgesSentenceHtml = `${badgesList[0]} <span class="text-amber-900 font-semibold mx-0.5">dan</span> ${badgesList[1]}`;
    } else {
      badgesSentenceHtml = `${badgesList.slice(0, -1).join(', ')} <span class="text-amber-900 font-semibold mx-0.5">dan</span> ${badgesList[badgesList.length - 1]}`;
    }

    container.innerHTML = `
      <div class="w-full bg-amber-50 border border-amber-300/80 rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-3 shadow-2xs text-amber-900">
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

  function shiftInspeksiDate(dir) {
    _ensureInspeksiState();
    const inp = document.getElementById('inspeksi-filter-date');
    const cur = (inp && inp.value) || state.inspeksiFilter.date || _todayStr();
    const step = state.inspeksiFilter.viewMode === 'day' ? dir : dir * 7;
    const next = _addDays(cur, step);
    if (inp) inp.value = next;
    state.inspeksiFilter.date = next;
    renderInspeksiScheduleTable();
  }
  window.shiftInspeksiDate = shiftInspeksiDate;

  function onInspeksiFilterChange() {
    _ensureInspeksiState();
    const dateInp = document.getElementById('inspeksi-filter-date');
    const clSel = document.getElementById('inspeksi-filter-cluster');
    const glSel = document.getElementById('inspeksi-filter-gl');
    const srchInp = document.getElementById('inspeksi-search-input');
    _clearIfBrowserAutofill(srchInp);

    state.inspeksiFilter.date = dateInp?.value || _todayStr();
    state.inspeksiFilter.cluster = clSel?.value || 'all';
    state.inspeksiFilter.gl = glSel?.value || 'all';
    state.inspeksiFilter.search = srchInp?.value || '';
    renderInspeksiScheduleTable();
    if (typeof updateFilterGroupVisualState === 'function') updateFilterGroupVisualState('inspeksi');
  }
  window.onInspeksiFilterChange = onInspeksiFilterChange;

  function renderInspeksiScheduleTable() {
    _ensureInspeksiState();
    _syncInspeksiAdminVisibility();
    _syncInspeksiViewModeButtons();
    _refreshGlDatalistAndFilter();
    _syncSearchInputWithState(document.getElementById('inspeksi-search-input'), state.inspeksiFilter.search || '');
    renderInspeksiPendingBanner();

    const dateInp = document.getElementById('inspeksi-filter-date');
    if (dateInp && !dateInp.value) {
      dateInp.value = state.inspeksiFilter.date || _todayStr();
    }
    const activeDate = dateInp?.value || state.inspeksiFilter.date || _todayStr();
    state.inspeksiFilter.date = activeDate;
    const range = _getWeekRange(activeDate);
    state.inspeksiFilter.weekStart = range.startDate;

    const weekLbl = document.getElementById('inspeksi-week-label');
    if (weekLbl) {
      weekLbl.textContent = `${_formatDateId(range.startDate)} – ${_formatDateId(range.endDate)}`;
    }

    const container = document.getElementById('inspeksi-table-container');
    const chipsEl = document.getElementById('inspeksi-summary-chips');
    if (!container) return;

    const viewMode = state.inspeksiFilter.viewMode || 'day';
    const clusterFilter = (state.inspeksiFilter.cluster || 'all').toLowerCase();
    const glFilter = (state.inspeksiFilter.gl || 'all');
    const search = (state.inspeksiFilter.search || '').trim().toLowerCase();

    let rows = (state.inspeksiSchedules || []).filter(s => {
      if (!s) return false;
      const tgl = String(s.tanggal || '').split('T')[0];
      if (viewMode === 'day') {
        if (tgl !== activeDate) return false;
      } else {
        if (tgl < range.startDate || tgl > range.endDate) return false;
      }
      if (clusterFilter !== 'all' && _normCluster(s.cluster).toLowerCase() !== clusterFilter) return false;
      if (glFilter === 'MINE') {
        const myName = String(state.currentUser?.nama || '').trim().toLowerCase();
        if (myName && String(s.gl_name || '').trim().toLowerCase() !== myName) return false;
      } else if (glFilter !== 'all') {
        if (String(s.gl_name || '').trim().toLowerCase() !== glFilter.trim().toLowerCase()) return false;
      }
      if (search) {
        const hay = `${s.no_lambung || ''} ${s.type_unit || ''} ${s.cluster || ''} ${s.lokasi || ''} ${s.gl_name || ''}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    });

    rows.sort((a, b) => {
      const da = String(a.tanggal || '');
      const db = String(b.tanggal || '');
      if (da !== db) return da.localeCompare(db);
      const ca = _normCluster(a.cluster);
      const cb = _normCluster(b.cluster);
      if (ca !== cb) return ca.localeCompare(cb);
      return String(a.no_lambung || '').localeCompare(String(b.no_lambung || ''), 'en', { numeric: true });
    });

    const total = rows.length;
    const doneAch = rows.filter(r => r.status === 'ach').length;
    const doneNonAch = rows.filter(r => r.status === 'non_ach').length;
    const activeRows = rows.filter(r => {
      const st = String(r.status || 'scheduled').toLowerCase();
      return st === 'scheduled' || st === '' || st === 'pending';
    });
    const pending = activeRows.length;

    if (chipsEl) {
      chipsEl.innerHTML = `
        <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">${total} Unit</span>
        <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">${doneAch} ACH</span>
        ${doneNonAch > 0 ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">${doneNonAch} NON-ACH</span>` : ''}
        <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">${pending} Sisa</span>
      `;
    }

    const isAdminOp = _isAdminOp();
    const canAction = isAdminOp || _isGlRole();
    const headerScopeLabel = viewMode === 'day'
      ? _formatLongDateUpper(activeDate)
      : `WEEK ${_formatDateId(range.startDate)} – ${_formatDateId(range.endDate)}`;
    const emptyTargetDesc = viewMode === 'day'
      ? `tanggal ${activeDate}`
      : `week ${_formatDateId(range.startDate)} s/d ${_formatDateId(range.endDate)}`;

    // Urutan kluster persis Top Up Oil tanpa ROM Area
    const baseClusters = ['Selatan', 'Tengah', 'Utara'];
    const targetClusters = (clusterFilter === 'all')
      ? baseClusters
      : baseClusters.filter(c => c.toLowerCase() === clusterFilter);
    const visibleClusters = targetClusters.length > 0 ? targetClusters : baseClusters;

    let sectionsHtml = '';
    visibleClusters.forEach(clusterName => {
      const clusterRows = activeRows.filter(r => _normCluster(r.cluster).toLowerCase() === clusterName.toLowerCase());
      const doneInCluster = rows.filter(r => {
        if (_normCluster(r.cluster).toLowerCase() !== clusterName.toLowerCase()) return false;
        const st = String(r.status || 'scheduled').toLowerCase();
        return st !== 'scheduled' && st !== '';
      }).length;
      const clusterDisplayName = `KGU ${clusterName.toUpperCase()}`;

      let tbodyHtml = '';
      if (clusterRows.length === 0) {
        const emptyLine = doneInCluster > 0
          ? `Semua jadwal di KGU ${clusterName} (${doneInCluster} unit) untuk ${emptyTargetDesc} sudah selesai di-action (cek menu Riwayat Inspeksi).`
          : (isAdminOp ? `Belum ada unit yang dijadwalkan untuk ${emptyTargetDesc}.` : `Tidak ada jadwal unit untuk ${emptyTargetDesc}.`);
        tbodyHtml = `
          <tr>
            <td colspan="5" class="py-5 text-center text-slate-400 italic text-[11px]">
              <div>${emptyLine}</div>
              ${isAdminOp && doneInCluster === 0 ? `<span class="mt-1 block">Klik <b>+ Tambah Unit</b> atau <b>Generate SCH Mingguan</b> untuk menambahkan jadwal.</span>` : ''}
            </td>
          </tr>`;
      } else {
        const todayStr = _todayStr();
        clusterRows.forEach(item => {
          const st = String(item.status || 'scheduled').toLowerCase();
          const glDisplay = String(item.gl_name || '').trim();
          const tglShort = _formatDateId(item.tanggal, true);
          const itemDateStr = String(item.tanggal || '').split('T')[0];
          const isPendingRow = (st === 'scheduled' || st === '' || st === 'pending') && Boolean(itemDateStr && itemDateStr < todayStr);

          let statusBadge = '';
          if (st === 'ach') {
            if (item.has_temuan || Number(item.temuan_count || 0) > 0) {
              const ps = String(item.pica_status || 'open').toUpperCase();
              statusBadge = ps === 'CLOSE'
                ? `<button type="button" onclick="openInspeksiDetailModalBySchedule('${_esc(item.id)}')" class="px-2 py-1 rounded-lg bg-emerald-100 text-emerald-800 border border-emerald-200 font-extrabold text-[9.5px] cursor-pointer">ACH • CLOSE</button>`
                : `<button type="button" onclick="openInspeksiDetailModalBySchedule('${_esc(item.id)}')" class="px-2 py-1 rounded-lg bg-amber-100 text-amber-800 border border-amber-300 font-extrabold text-[9.5px] cursor-pointer">ACH • ${item.temuan_count || 1} Temuan</button>`;
            } else {
              statusBadge = `<button type="button" onclick="openInspeksiDetailModalBySchedule('${_esc(item.id)}')" class="px-2 py-1 rounded-lg bg-emerald-100 text-emerald-800 border border-emerald-200 font-extrabold text-[9.5px] cursor-pointer">ACH • Bersih</button>`;
            }
          } else if (st === 'non_ach') {
            statusBadge = `<button type="button" onclick="openInspeksiDetailModalBySchedule('${_esc(item.id)}')" class="px-2 py-1 rounded-lg bg-rose-100 text-rose-800 border border-rose-200 font-extrabold text-[9.5px] cursor-pointer">NON-ACH</button>`;
          }

          let glCellHtml = '';
          if (glDisplay) {
            glCellHtml = isAdminOp
              ? `<button type="button" onclick="openInspeksiEditModal('${_esc(item.id)}')" class="inline-flex items-center px-2 py-0.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200 font-bold text-[10px] cursor-pointer" title="Klik untuk ubah Nama GL">${_esc(glDisplay)}</button>`
              : `<span class="inline-flex items-center px-2 py-0.5 rounded-lg bg-emerald-50 text-emerald-900 border border-emerald-200 font-bold text-[10px]">${_esc(glDisplay)}</span>`;
          } else {
            glCellHtml = isAdminOp
              ? `<button type="button" onclick="openInspeksiEditModal('${_esc(item.id)}')" class="inline-flex items-center px-2 py-0.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 font-bold text-[10px] cursor-pointer">+ Plot GL</button>`
              : `<span class="text-[10px] text-slate-400 italic">-</span>`;
          }

          let actionCellHtml = '';
          if (st === 'scheduled') {
            actionCellHtml = `
              <div class="inline-flex items-center justify-center gap-1 flex-wrap">
                ${canAction ? `<button type="button" onclick="handleInspeksiActionClick('${_esc(item.id)}')" class="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white text-[10px] font-extrabold tracking-wider uppercase shadow-2xs transition cursor-pointer">ACTION</button>` : `<span class="inline-block px-2 py-0.5 rounded text-[9.5px] font-bold bg-slate-100 text-slate-600 border border-slate-200">Terjadwal</span>`}
                ${isAdminOp ? `
                  <button type="button" onclick="openInspeksiEditModal('${_esc(item.id)}')" title="Edit Jadwal / GL" class="p-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 cursor-pointer">
                    <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z"></path></svg>
                  </button>
                  <button type="button" onclick="deleteInspeksiScheduleRow('${_esc(item.id)}')" title="Hapus Jadwal" class="p-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 cursor-pointer">
                    <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg>
                  </button>` : ''}
              </div>`;
          } else {
            actionCellHtml = `
              <div class="inline-flex items-center justify-center gap-1 flex-wrap">
                ${statusBadge}
                ${isAdminOp ? `
                  <button type="button" onclick="deleteInspeksiScheduleRow('${_esc(item.id)}')" title="Hapus Jadwal" class="p-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 cursor-pointer">
                    <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg>
                  </button>` : ''}
              </div>`;
          }

          tbodyHtml += `
            <tr class="hover:bg-slate-50/80 transition align-middle ${st === 'ach' ? 'bg-emerald-50/20' : (st === 'non_ach' ? 'bg-rose-50/20' : (isPendingRow ? 'bg-amber-50/70' : ''))}">
              <td class="py-1.5 px-2 font-mono text-[9.5px] md:text-[10px] font-semibold text-slate-700 break-words">
                <div>${_esc(tglShort)}</div>
                ${isPendingRow ? `<span class="inline-block mt-0.5 px-1.5 py-0.5 rounded bg-amber-200/80 text-amber-950 text-[8px] font-extrabold uppercase tracking-tight">PENDING</span>` : ''}
              </td>
              <td class="py-1.5 px-2 break-words">
                <button type="button" onclick="openInspeksiDetailModalBySchedule('${_esc(item.id)}')" class="font-black text-slate-950 font-mono hover:text-emerald-700 text-left cursor-pointer text-[11.5px] sm:text-[12px] leading-snug block">
                  ${_esc(item.no_lambung)}
                </button>
                <span class="text-[7.5px] sm:text-[8px] font-bold text-slate-400 block uppercase tracking-wider leading-tight mt-0.5">${_esc(item.type_unit || 'EXCAVATOR COAL')}</span>
              </td>
              <td class="py-1.5 px-2 font-bold text-slate-700 text-[10px] md:text-[11px] uppercase break-words">${_esc(item.lokasi || '-')}</td>
              <td class="py-1.5 px-2 text-center break-words">${glCellHtml}</td>
              <td class="py-1.5 px-2 text-center">${actionCellHtml}</td>
            </tr>`;
        });
      }

      sectionsHtml += `
        <div class="border-b border-slate-100 last:border-b-0">
          <div class="px-3 py-1.5 bg-emerald-50/70 border-b border-emerald-100/60 flex items-center justify-between text-xs">
            <div class="flex items-center space-x-2">
              <span class="font-extrabold text-emerald-950 text-[11px]">${clusterDisplayName}</span>
            </div>
            <div class="flex items-center space-x-2">
              <span class="text-[10px] text-emerald-800 font-bold">${clusterRows.length} Alat Berat</span>
              ${isAdminOp ? `
                <button type="button" onclick="openInspeksiBulkPlotModal('${_esc(clusterName)}')"
                  class="px-2 py-0.5 rounded-lg bg-emerald-100 hover:bg-emerald-200 text-emerald-900 border border-emerald-300 text-[10px] font-extrabold transition shadow-2xs flex items-center space-x-1 cursor-pointer">
                  <span>Nama GL</span>
                </button>` : ''}
            </div>
          </div>
          <div class="overflow-x-auto">
            <table class="w-full table-fixed text-left text-xs min-w-[640px]">
              <thead class="bg-slate-50/90 text-slate-500 uppercase text-[10.5px] md:text-[11px] tracking-wider border-b border-slate-100 font-extrabold select-none">
                <tr>
                  <th class="py-1.5 px-2 w-[17%] md:w-[16%]">TANGGAL</th>
                  <th class="py-1.5 px-2 w-[24%] md:w-[23%]">NO &amp; TYPE UNIT</th>
                  <th class="py-1.5 px-2 w-[23%] md:w-[24%]">LOKASI</th>
                  <th class="py-1.5 px-2 w-[20%] md:w-[21%] text-center">NAMA GL</th>
                  <th class="py-1.5 px-2 w-[16%] md:w-[16%] text-center">AKSI</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100 text-slate-700 font-medium">${tbodyHtml}</tbody>
            </table>
          </div>
        </div>`;
    });

    container.innerHTML = `
      <div class="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden mb-3">
        <div class="px-3.5 py-2.5 bg-emerald-800 text-white flex flex-wrap items-center justify-between gap-2 shadow-2xs">
          <div class="flex items-center space-x-2">
            <svg class="w-4 h-4 text-emerald-200 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"/></svg>
            <span class="font-black text-xs uppercase tracking-tight">INSPEKSI UNIT COAL \u2022 ${_esc(headerScopeLabel)}</span>
          </div>
          <div class="flex items-center space-x-2">
            <span class="text-[11px] font-bold text-emerald-100">Total: ${activeRows.length} Unit</span>
            ${isAdminOp ? `
              <button type="button" onclick="openInspeksiAddModal()"
                class="px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-white font-extrabold text-[11px] transition shadow-2xs flex items-center space-x-1 cursor-pointer">
                <span>+ Tambah Unit</span>
              </button>` : ''}
          </div>
        </div>
        ${sectionsHtml}
      </div>`;
  }
  window.renderInspeksiScheduleTable = renderInspeksiScheduleTable;

  // --------------------------------------------------------------------------
  // 6. ADMIN / PLANNER: GENERATE MINGGUAN, PLOT GL MASSAL, ADD/EDIT/DELETE
  // --------------------------------------------------------------------------
  function openInspeksiGenerateModal() {
    if (!_isAdminOp()) {
      showToast('Hanya Admin / Planner yang dapat mengenerate jadwal inspeksi.', 'warning');
      return;
    }
    _ensureInspeksiState();
    _refreshGlDatalistAndFilter();
    const dateInp = document.getElementById('inspeksi-gen-date');
    if (dateInp) dateInp.value = state.inspeksiFilter.date || _todayStr();
    if (getEligibleCoalUnitsForInspeksi().length === 0 && typeof loadUnitsFromSupabase === 'function' && state.supabaseClient) {
      loadUnitsFromSupabase(false, false).then(() => {
        refreshInspeksiGeneratePreview();
      }).catch(() => { });
    }
    refreshInspeksiGeneratePreview();
    toggleModal('modal-inspeksi-generate', true);
  }
  window.openInspeksiGenerateModal = openInspeksiGenerateModal;

  function refreshInspeksiGeneratePreview() {
    const dateVal = document.getElementById('inspeksi-gen-date')?.value || _todayStr();
    const range = _getWeekRange(dateVal);
    const rangeEl = document.getElementById('inspeksi-gen-week-range');
    if (rangeEl) rangeEl.textContent = `${_formatDateId(range.startDate)} s/d ${_formatDateId(range.endDate)}`;

    _inspeksiGenDraftPlan = buildWeeklyInspeksiPlan(range.startDate);
    _renderGeneratePreviewDOM();
  }
  window.refreshInspeksiGeneratePreview = refreshInspeksiGeneratePreview;

  function applyDefaultGlToGeneratePlan() {
    const glVal = String(document.getElementById('inspeksi-gen-default-gl')?.value || '').trim();
    if (!glVal) {
      showToast('Ketik atau pilih Nama GL terlebih dahulu.', 'warning');
      return;
    }
    const foundUser = getAvailableGlUsers().find(g => g.nama.toLowerCase() === glVal.toLowerCase());
    _inspeksiGenDraftPlan.forEach(r => {
      if (!r.gl_name) {
        r.gl_name = foundUser ? foundUser.nama : glVal;
        r.gl_nrp = foundUser ? foundUser.nrp : '';
      }
    });
    _renderGeneratePreviewDOM();
  }
  window.applyDefaultGlToGeneratePlan = applyDefaultGlToGeneratePlan;

  function applyClusterGlToGeneratePlan(clusterName) {
    const inp = document.getElementById(`gen-cluster-gl-${clusterName}`);
    const glVal = String(inp?.value || '').trim();
    const foundUser = getAvailableGlUsers().find(g => g.nama.toLowerCase() === glVal.toLowerCase());
    _inspeksiGenDraftPlan.forEach(r => {
      if (_normCluster(r.cluster) === clusterName) {
        r.gl_name = foundUser ? foundUser.nama : glVal;
        r.gl_nrp = foundUser ? foundUser.nrp : '';
      }
    });
    _renderGeneratePreviewDOM();
  }
  window.applyClusterGlToGeneratePlan = applyClusterGlToGeneratePlan;

  function updateGenDraftRowGl(idx, val) {
    if (_inspeksiGenDraftPlan[idx]) {
      const trimmed = String(val || '').trim();
      const foundUser = getAvailableGlUsers().find(g => g.nama.toLowerCase() === trimmed.toLowerCase());
      _inspeksiGenDraftPlan[idx].gl_name = foundUser ? foundUser.nama : trimmed;
      _inspeksiGenDraftPlan[idx].gl_nrp = foundUser ? foundUser.nrp : '';
    }
  }
  window.updateGenDraftRowGl = updateGenDraftRowGl;

  function _renderGeneratePreviewDOM() {
    const clusterBar = document.getElementById('inspeksi-gen-cluster-plot-bar');
    const previewEl = document.getElementById('inspeksi-gen-preview-container');
    const summaryEl = document.getElementById('inspeksi-gen-summary-text');
    if (!previewEl) return;

    if (_inspeksiGenDraftPlan.length === 0) {
      if (clusterBar) clusterBar.innerHTML = '';
      previewEl.innerHTML = '<div class="p-6 text-center text-rose-600 font-bold bg-rose-50 rounded-2xl border border-rose-200">Tidak ada unit Coal Excavator aktif ditemukan di Data Master Unit!</div>';
      if (summaryEl) summaryEl.textContent = '0 unit ditemukan';
      return;
    }

    const clusters = [...new Set(_inspeksiGenDraftPlan.map(r => _normCluster(r.cluster)))];
    if (clusterBar) {
      clusterBar.innerHTML = clusters.map(cl => {
        const cnt = _inspeksiGenDraftPlan.filter(r => _normCluster(r.cluster) === cl).length;
        return `
          <div class="inline-flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5">
            <span class="font-extrabold text-slate-700">KGU ${_esc(cl)} (${cnt})</span>
            <input type="text" id="gen-cluster-gl-${_esc(cl)}" list="inspeksi-gl-datalist" placeholder="Plot GL ${_esc(cl)}..."
              class="w-32 px-2 py-1 rounded-lg border border-slate-200 bg-white text-[11px] font-semibold">
            <button type="button" onclick="applyClusterGlToGeneratePlan('${_esc(cl)}')"
              class="px-2 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-[10px] cursor-pointer">Set</button>
          </div>`;
      }).join('');
    }

    const byDate = new Map();
    _inspeksiGenDraftPlan.forEach((r, idx) => {
      if (!byDate.has(r.tanggal)) byDate.set(r.tanggal, []);
      byDate.get(r.tanggal).push({ ...r, _idx: idx });
    });

    let html = '';
    byDate.forEach((items, tgl) => {
      const clLabel = [...new Set(items.map(x => `KGU ${_normCluster(x.cluster)}`))].join(', ');
      html += `
        <div class="border border-slate-200 rounded-2xl overflow-hidden">
          <div class="px-3.5 py-2 bg-slate-100 flex items-center justify-between font-bold text-slate-800">
            <span>${_esc(_formatDateId(tgl, true))}</span>
            <span class="text-[11px] text-emerald-700">${_esc(clLabel)} &bull; ${items.length} Unit</span>
          </div>
          <div class="divide-y divide-slate-100">
            ${items.map(it => `
              <div class="px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 bg-white">
                <div class="flex items-center gap-2.5">
                  <span class="font-mono font-extrabold text-slate-900">${_esc(it.no_lambung)}</span>
                  <span class="text-[10px] text-slate-400">${_esc(it.type_unit)}</span>
                  <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700">${_esc(it.lokasi)}</span>
                </div>
                <input type="text" list="inspeksi-gl-datalist" value="${_esc(it.gl_name)}"
                  onchange="updateGenDraftRowGl(${it._idx}, this.value)" placeholder="Nama GL..."
                  class="w-44 px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white font-bold text-slate-800 text-[11px]">
              </div>`).join('')}
          </div>
        </div>`;
    });

    previewEl.innerHTML = html;
    if (summaryEl) {
      summaryEl.textContent = `${_inspeksiGenDraftPlan.length} unit coal dibagi ke ${byDate.size} hari (1 kluster utama/hari)`;
    }
  }

  async function confirmGenerateWeeklyInspeksi() {
    if (!_isAdminOp()) {
      showToast('Akses ditolak: Hanya Admin / Planner.', 'error');
      return;
    }
    if (!Array.isArray(_inspeksiGenDraftPlan) || _inspeksiGenDraftPlan.length === 0) {
      showToast('Tidak ada data jadwal untuk disimpan.', 'warning');
      return;
    }

    const btn = document.getElementById('btn-inspeksi-gen-save');
    if (btn) { btn.disabled = true; btn.textContent = 'Menyimpan...'; }

    try {
      const nowIso = new Date().toISOString();
      const creator = state.currentUser?.nama || state.currentUser?.nrp || 'Planner';
      const rowsToSave = _inspeksiGenDraftPlan.map(r => ({
        ...r,
        created_by: creator,
        updated_at: nowIso
      }));

      // Update state lokal dahulu agar UI langsung responsif
      _ensureInspeksiState();
      const byId = new Map(state.inspeksiSchedules.map(s => [String(s.id), s]));
      rowsToSave.forEach(r => byId.set(String(r.id), r));
      state.inspeksiSchedules = Array.from(byId.values());
      _saveLocalCache();

      if (state.supabaseClient) {
        const { error } = await state.supabaseClient.from('inspeksi_schedules').upsert(rowsToSave, { onConflict: 'id' });
        if (error) {
          _warnMissingTableOnce(error);
        } else {
          _emitInspeksiBroadcast('SCHEDULE_BATCH', { rows: rowsToSave });
        }
      }

      toggleModal('modal-inspeksi-generate', false);
      state.inspeksiFilter.date = rowsToSave[0].week_start;
      const dateInp = document.getElementById('inspeksi-filter-date');
      if (dateInp) dateInp.value = rowsToSave[0].week_start;
      renderInspeksiScheduleTable();
      showToast(`Berhasil menjadwalkan ${rowsToSave.length} unit coal untuk minggu ini!`, 'success');
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = 'Simpan Jadwal Mingguan'; }
    }
  }
  window.confirmGenerateWeeklyInspeksi = confirmGenerateWeeklyInspeksi;

  function _getScheduledUnitsInWeekSet(refDateStr, excludeScheduleId = '') {
    _ensureInspeksiState();
    const range = _getWeekRange(refDateStr || _todayStr());
    const used = new Set();
    (state.inspeksiSchedules || []).forEach(s => {
      if (!s) return;
      if (excludeScheduleId && String(s.id) === String(excludeScheduleId)) return;
      const tgl = String(s.tanggal || '').split('T')[0];
      const wStart = String(s.week_start || '').split('T')[0];
      const inWeek = (wStart && wStart === range.startDate) || (tgl >= range.startDate && tgl <= range.endDate);
      if (inWeek && s.no_lambung) {
        used.add(String(s.no_lambung).trim().toUpperCase());
      }
    });
    return used;
  }

  function _populateFormUnitsSelect(selectedNo = '', refDateStr = '', excludeScheduleId = '') {
    const sel = document.getElementById('inspeksi-form-unit');
    if (!sel) return;
    const targetDate = refDateStr || document.getElementById('inspeksi-form-date')?.value || state.inspeksiFilter?.date || _todayStr();
    const allUnits = getEligibleCoalUnitsForInspeksi();
    const usedInWeek = _getScheduledUnitsInWeekSet(targetDate, excludeScheduleId);
    const selUpper = String(selectedNo || '').trim().toUpperCase();
    const availableUnits = allUnits.filter(u => !usedInWeek.has(u.noLambung) || (selUpper && u.noLambung === selUpper));

    const placeholderText = (allUnits.length > 0 && availableUnits.length === 0)
      ? `-- Semua Unit Coal (${allUnits.length}) Sudah Terjadwal di Week Ini --`
      : (allUnits.length > 0 && availableUnits.length < allUnits.length)
        ? `-- Pilih Unit Coal (Sisa ${availableUnits.length} dari ${allUnits.length} Unit) --`
        : '-- Pilih Unit Coal --';

    sel.innerHTML = `<option value="">${placeholderText}</option>` +
      availableUnits.map(u => `<option value="${_esc(u.noLambung)}" data-cluster="${_esc(u.cluster)}" data-lokasi="${_esc(u.lokasi)}" data-type="${_esc(u.typeUnit)}">${_esc(u.noLambung)} (${_esc(u.cluster)} - ${_esc(u.typeUnit)})</option>`).join('');

    if (selUpper && availableUnits.some(u => u.noLambung === selUpper)) {
      sel.value = selUpper;
    } else {
      sel.value = '';
      const clInp = document.getElementById('inspeksi-form-cluster');
      const lokInp = document.getElementById('inspeksi-form-lokasi');
      if (clInp) clInp.value = '';
      if (lokInp) lokInp.value = '';
    }
  }

  function onInspeksiFormDateChange() {
    const editId = document.getElementById('inspeksi-form-id')?.value || '';
    const curUnit = document.getElementById('inspeksi-form-unit')?.value || '';
    const dateVal = document.getElementById('inspeksi-form-date')?.value || _todayStr();
    _populateFormUnitsSelect(curUnit, dateVal, editId);
  }
  window.onInspeksiFormDateChange = onInspeksiFormDateChange;

  function onInspeksiFormUnitChange() {
    const sel = document.getElementById('inspeksi-form-unit');
    const opt = sel?.selectedOptions?.[0];
    const clInp = document.getElementById('inspeksi-form-cluster');
    const lokInp = document.getElementById('inspeksi-form-lokasi');
    if (opt && opt.value) {
      if (clInp) clInp.value = opt.dataset.cluster || 'Tengah';
      if (lokInp) lokInp.value = opt.dataset.lokasi || '';
    } else {
      if (clInp) clInp.value = '';
      if (lokInp) lokInp.value = '';
    }
  }
  window.onInspeksiFormUnitChange = onInspeksiFormUnitChange;

  function openInspeksiAddModal() {
    if (!_isAdminOp()) { showToast('Hanya Admin / Planner.', 'warning'); return; }
    _refreshGlDatalistAndFilter();
    const defaultDate = state.inspeksiFilter?.date || _todayStr();
    document.getElementById('inspeksi-add-modal-title').textContent = 'Tambah Jadwal Inspeksi Unit';
    document.getElementById('inspeksi-form-id').value = '';
    document.getElementById('inspeksi-form-date').value = defaultDate;
    document.getElementById('inspeksi-form-cluster').value = '';
    document.getElementById('inspeksi-form-lokasi').value = '';
    document.getElementById('inspeksi-form-gl').value = '';
    _populateFormUnitsSelect('', defaultDate, '');
    if (getEligibleCoalUnitsForInspeksi().length === 0 && typeof loadUnitsFromSupabase === 'function' && state.supabaseClient) {
      loadUnitsFromSupabase(false, false).then(() => {
        const curD = document.getElementById('inspeksi-form-date')?.value || defaultDate;
        _populateFormUnitsSelect('', curD, '');
      }).catch(() => { });
    }
    toggleModal('modal-inspeksi-add-edit', true);
  }
  window.openInspeksiAddModal = openInspeksiAddModal;

  function openInspeksiEditModal(id) {
    if (!_isAdminOp()) { showToast('Hanya Admin / Planner.', 'warning'); return; }
    const item = (state.inspeksiSchedules || []).find(s => String(s.id) === String(id));
    if (!item) return;
    _refreshGlDatalistAndFilter();
    const itemDate = String(item.tanggal || '').split('T')[0] || _todayStr();
    document.getElementById('inspeksi-add-modal-title').textContent = `Edit Jadwal & Plot GL (${item.no_lambung})`;
    document.getElementById('inspeksi-form-id').value = item.id;
    document.getElementById('inspeksi-form-date').value = itemDate;
    _populateFormUnitsSelect(item.no_lambung, itemDate, item.id);
    document.getElementById('inspeksi-form-cluster').value = _normCluster(item.cluster);
    document.getElementById('inspeksi-form-lokasi').value = item.lokasi || '';
    document.getElementById('inspeksi-form-gl').value = item.gl_name || '';
    toggleModal('modal-inspeksi-add-edit', true);
  }
  window.openInspeksiEditModal = openInspeksiEditModal;

  async function saveInspeksiScheduleForm(event) {
    if (event) event.preventDefault();
    if (!_isAdminOp()) return;

    const editId = document.getElementById('inspeksi-form-id')?.value || '';
    const tanggal = document.getElementById('inspeksi-form-date')?.value || _todayStr();
    const noLambung = document.getElementById('inspeksi-form-unit')?.value?.trim().toUpperCase();
    const selOpt = document.getElementById('inspeksi-form-unit')?.selectedOptions?.[0];
    const typeUnit = selOpt?.dataset?.type || 'Excavator Coal';
    const cluster = _normCluster(document.getElementById('inspeksi-form-cluster')?.value || selOpt?.dataset?.cluster || 'Tengah');
    const lokasi = document.getElementById('inspeksi-form-lokasi')?.value?.trim() || selOpt?.dataset?.lokasi || '';
    const glNameRaw = document.getElementById('inspeksi-form-gl')?.value?.trim() || '';

    if (!noLambung) {
      showToast('Pilih No Lambung Unit Coal.', 'warning');
      return;
    }

    const range = _getWeekRange(tanggal);
    const glFound = getAvailableGlUsers().find(g => g.nama.toLowerCase() === glNameRaw.toLowerCase());
    const existingSameWeek = (state.inspeksiSchedules || []).find(s =>
      String(s.id) !== String(editId) &&
      String(s.week_start || '') === range.startDate &&
      String(s.no_lambung || '').toUpperCase() === noLambung
    );
    if (existingSameWeek) {
      showToast(`Unit ${noLambung} sudah terjadwal 1x pada minggu ${_formatDateId(range.startDate)} – ${_formatDateId(range.endDate)}.`, 'warning');
      return;
    }

    const prev = editId ? (state.inspeksiSchedules || []).find(s => String(s.id) === String(editId)) : null;
    const record = {
      id: editId || `INSP-SCH-${range.startDate}-${noLambung}`,
      week_start: range.startDate,
      week_end: range.endDate,
      tanggal,
      no_lambung: noLambung,
      type_unit: prev?.type_unit || typeUnit,
      cluster,
      lokasi,
      gl_name: glFound ? glFound.nama : glNameRaw,
      gl_nrp: glFound ? glFound.nrp : (prev?.gl_nrp || ''),
      status: prev?.status || 'scheduled',
      has_temuan: Boolean(prev?.has_temuan),
      temuan_count: Number(prev?.temuan_count || 0),
      pica_status: prev?.pica_status || '-',
      history_id: prev?.history_id || null,
      pica_id: prev?.pica_id || null,
      created_by: prev?.created_by || state.currentUser?.nama || 'Planner',
      updated_at: new Date().toISOString()
    };

    const idx = state.inspeksiSchedules.findIndex(s => String(s.id) === String(record.id));
    if (idx !== -1) state.inspeksiSchedules[idx] = record;
    else state.inspeksiSchedules.push(record);
    _saveLocalCache();

    if (state.supabaseClient) {
      const { error } = await state.supabaseClient.from('inspeksi_schedules').upsert(record, { onConflict: 'id' });
      if (error) _warnMissingTableOnce(error);
      else _emitInspeksiBroadcast('SCHEDULE_UPSERT', { row: record });
    }

    toggleModal('modal-inspeksi-add-edit', false);
    renderInspeksiScheduleTable();
    showToast(`Jadwal inspeksi ${noLambung} berhasil disimpan.`, 'success');
  }
  window.saveInspeksiScheduleForm = saveInspeksiScheduleForm;

  async function deleteInspeksiScheduleRow(id) {
    if (!_isAdminOp()) { showToast('Hanya Admin / Planner.', 'warning'); return; }
    const item = (state.inspeksiSchedules || []).find(s => String(s.id) === String(id));
    if (!item) return;
    if (!confirm(`Hapus jadwal inspeksi unit ${item.no_lambung} tanggal ${_formatDateId(item.tanggal)}?`)) return;

    state.inspeksiSchedules = state.inspeksiSchedules.filter(s => String(s.id) !== String(id));
    _saveLocalCache();

    if (state.supabaseClient) {
      const { error } = await state.supabaseClient.from('inspeksi_schedules').delete().eq('id', id);
      if (error) _warnMissingTableOnce(error);
      else _emitInspeksiBroadcast('SCHEDULE_DELETE', { id });
    }

    renderInspeksiScheduleTable();
    showToast(`Jadwal inspeksi ${item.no_lambung} dihapus.`, 'info');
  }
  window.deleteInspeksiScheduleRow = deleteInspeksiScheduleRow;

  function applyInspeksiBulkPlotQuickGl() {
    const val = String(document.getElementById('inspeksi-bulk-quick-gl')?.value || '').trim();
    if (!val) {
      showToast('Ketik atau pilih Nama GL terlebih dahulu.', 'warning');
      return;
    }
    document.querySelectorAll('.bulk-plot-gl-input').forEach(inp => {
      inp.value = val;
    });
  }
  window.applyInspeksiBulkPlotQuickGl = applyInspeksiBulkPlotQuickGl;

  function openInspeksiBulkPlotModal(clusterFilter = null) {
    if (!_isAdminOp()) { showToast('Hanya Admin / Planner.', 'warning'); return; }
    _refreshGlDatalistAndFilter();
    const activeDate = state.inspeksiFilter?.date || _todayStr();
    const range = _getWeekRange(activeDate);
    const normClFilter = clusterFilter ? _normCluster(clusterFilter).toLowerCase() : '';
    const weekRows = (state.inspeksiSchedules || []).filter(s => {
      if (!s) return false;
      const st = String(s.status || 'scheduled').toLowerCase();
      if (st !== 'scheduled' && st !== '') return false;
      const tgl = String(s.tanggal || '').split('T')[0];
      if (tgl < range.startDate || tgl > range.endDate) return false;
      if (normClFilter && _normCluster(s.cluster).toLowerCase() !== normClFilter) return false;
      return true;
    }).sort((a, b) => String(a.tanggal).localeCompare(String(b.tanggal)) || String(a.no_lambung).localeCompare(String(b.no_lambung)));

    const subEl = document.getElementById('inspeksi-bulk-plot-sub');
    const bodyEl = document.getElementById('inspeksi-bulk-plot-body');
    const clTitle = clusterFilter ? `KGU ${_normCluster(clusterFilter).toUpperCase()} • ` : '';
    if (subEl) subEl.textContent = `${clTitle}Week ${_formatDateId(range.startDate)} – ${_formatDateId(range.endDate)} (${weekRows.length} Unit)`;

    if (!bodyEl) return;
    if (weekRows.length === 0) {
      bodyEl.innerHTML = `<p class="text-center text-slate-400 py-8 italic">Belum ada jadwal${clusterFilter ? ` di KGU ${_esc(_normCluster(clusterFilter))}` : ''} pada minggu ini. Jalankan <b>Generate SCH Mingguan</b> atau <b>+ Tambah Unit</b> terlebih dahulu.</p>`;
    } else {
      const quickBar = `
        <div class="p-3 rounded-2xl bg-emerald-50/70 border border-emerald-200/80 flex flex-wrap items-center justify-between gap-2 mb-1">
          <span class="text-[11px] font-extrabold text-emerald-900">Set Nama GL untuk semua ${weekRows.length} unit${clusterFilter ? ` (KGU ${_esc(_normCluster(clusterFilter))})` : ''}:</span>
          <div class="flex items-center gap-1.5">
            <input type="text" id="inspeksi-bulk-quick-gl" list="inspeksi-gl-datalist" placeholder="Ketik / pilih Nama GL..."
              class="w-44 px-2.5 py-1.5 rounded-lg border border-emerald-200 bg-white font-bold text-slate-800 text-xs">
            <button type="button" onclick="applyInspeksiBulkPlotQuickGl()"
              class="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs cursor-pointer">Terapkan</button>
          </div>
        </div>`;

      bodyEl.innerHTML = quickBar + weekRows.map(r => `
        <div class="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl border border-slate-200 bg-slate-50/70">
          <div>
            <span class="font-mono font-extrabold text-slate-900">${_esc(r.no_lambung)}</span>
            <span class="text-[11px] text-slate-500 ml-1.5">${_esc(_formatDateId(r.tanggal, true))} &bull; KGU ${_esc(_normCluster(r.cluster))}</span>
          </div>
          <input type="text" data-bulk-plot-id="${_esc(r.id)}" list="inspeksi-gl-datalist" value="${_esc(r.gl_name || '')}"
            placeholder="Ketik / pilih Nama GL..."
            class="bulk-plot-gl-input w-48 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-bold text-slate-800 text-xs">
        </div>`).join('');
    }
    toggleModal('modal-inspeksi-bulk-plot', true);
  }
  window.openInspeksiBulkPlotModal = openInspeksiBulkPlotModal;

  async function saveInspeksiBulkPlot() {
    if (!_isAdminOp()) return;
    const inputs = document.querySelectorAll('.bulk-plot-gl-input');
    const glUsers = getAvailableGlUsers();
    const updated = [];
    const nowIso = new Date().toISOString();

    inputs.forEach(inp => {
      const id = inp.dataset.bulkPlotId;
      const val = String(inp.value || '').trim();
      const row = (state.inspeksiSchedules || []).find(s => String(s.id) === String(id));
      if (row) {
        const found = glUsers.find(g => g.nama.toLowerCase() === val.toLowerCase());
        row.gl_name = found ? found.nama : val;
        row.gl_nrp = found ? found.nrp : '';
        row.updated_at = nowIso;
        updated.push(row);
      }
    });

    _saveLocalCache();
    if (state.supabaseClient && updated.length > 0) {
      const { error } = await state.supabaseClient.from('inspeksi_schedules').upsert(updated, { onConflict: 'id' });
      if (error) _warnMissingTableOnce(error);
    }

    toggleModal('modal-inspeksi-bulk-plot', false);
    renderInspeksiScheduleTable();
    showToast(`Plotting GL diperbarui untuk ${updated.length} unit!`, 'success');
  }
  window.saveInspeksiBulkPlot = saveInspeksiBulkPlot;

  // --------------------------------------------------------------------------
  // 7. ALUR ACTION INSPEKSI (SEPERTI TOP UP OIL: AKHIR WEEK -> ACH / NON-ACH)
  // --------------------------------------------------------------------------
  function isInspeksiEligibleForNonAch(item) {
    if (!item) return false;
    const today = _todayStr();
    const weekEnd = String(item.week_end || _getWeekRange(item.tanggal).endDate || '').split('T')[0];
    return Boolean(weekEnd && today >= weekEnd);
  }
  window.isInspeksiEligibleForNonAch = isInspeksiEligibleForNonAch;

  function handleInspeksiActionClick(scheduleId) {
    if (!_isGlRole() && !_isAdminOp()) {
      showToast('Akses ditolak: Hanya GL / Planner / Admin yang dapat mengeksekusi inspeksi.', 'error');
      return;
    }
    const item = (state.inspeksiSchedules || []).find(s => String(s.id) === String(scheduleId));
    if (!item) return;
    _pendingDecisionScheduleId = item.id;

    // Sama persis seperti Top Up Oil: sebelum akhir week langsung masuk ACH; akhir week muncul pilihan ACH / NON-ACH
    if (isInspeksiEligibleForNonAch(item)) {
      const subEl = document.getElementById('inspeksi-decision-subtitle');
      if (subEl) subEl.textContent = `${item.no_lambung} (${item.cluster} - ${item.lokasi})`;
      toggleModal('modal-inspeksi-decision', true);
    } else {
      openInspeksiAchFormModal(item.id);
    }
  }
  window.handleInspeksiActionClick = handleInspeksiActionClick;

  function chooseInspeksiDecision(choice) {
    toggleModal('modal-inspeksi-decision', false);
    if (!_pendingDecisionScheduleId) return;
    if (choice === 'non_ach') {
      openInspeksiNonAchFormModal(_pendingDecisionScheduleId);
    } else {
      openInspeksiAchFormModal(_pendingDecisionScheduleId);
    }
  }
  window.chooseInspeksiDecision = chooseInspeksiDecision;

  function _getOpenPicaMatchesForArea(unitNo, areaName) {
    _ensureInspeksiState();
    const uKey = String(unitNo || '').trim().toUpperCase();
    const aKey = _normAreaKeyRaw(areaName);
    if (!uKey || !aKey) return { totalCount: 0, entries: [] };

    const entries = [];
    (state.inspeksiPica || []).forEach(pica => {
      if (!pica) return;
      if (String(pica.status || 'open').toLowerCase() !== 'open') return;
      if (String(pica.no_lambung || '').trim().toUpperCase() !== uKey) return;
      const items = Array.isArray(pica.temuan_items) ? pica.temuan_items : [];
      items.forEach(item => {
        if (_normAreaKeyRaw(item.area) === aKey) {
          const repeatCount = Math.max(1, Number(item.repeat_count || 1));
          entries.push({ pica, item, repeatCount });
        }
      });
    });
    const totalCount = entries.reduce((sum, e) => sum + e.repeatCount, 0);
    return { totalCount, entries };
  }

  function _renderRepeatBadge(repeatCount) {
    const rep = Number(repeatCount || 1);
    if (rep <= 1) return '';
    return `<span class="inline-flex items-center px-1.5 py-0.5 rounded-full text-[9.5px] font-extrabold bg-amber-100 text-amber-800 border border-amber-300 ml-1" title="Temuan yang sama dilaporkan ${rep}x (belum di-close Tim Track)">${rep}x Sama</span>`;
  }

  function _renderInspeksiAchLast3Weeks(unitNo, refDateStr) {
    const el = document.getElementById('inspeksi-ach-last3weeks');
    if (!el) return;
    _ensureInspeksiState();

    const uKey = String(unitNo || '').trim().toUpperCase();
    const curRange = _getWeekRange(refDateStr || _todayStr());
    const unitHist = (state.inspeksiHistory || []).filter(h => h && String(h.no_lambung || '').trim().toUpperCase() === uKey);
    const unitSched = (state.inspeksiSchedules || []).filter(s => s && String(s.no_lambung || '').trim().toUpperCase() === uKey);

    const badges = [];
    for (let offset = -3; offset <= -1; offset++) {
      const ws = _addDays(curRange.startDate, offset * 7);
      const we = _addDays(ws, 6);
      const wLabel = _getWeekLabel(ws);

      const inWeek = unitHist.filter(h => {
        const hw = String(h.week_start || '').split('T')[0];
        const tgl = String(h.tanggal_eksekusi || '').split('T')[0];
        return (hw && hw === ws) || (tgl >= ws && tgl <= we);
      }).sort((a, b) => String(b.tanggal_eksekusi || '').localeCompare(String(a.tanggal_eksekusi || '')));

      const achievedRec = inWeek.find(h => String(h.status_final || '').toUpperCase() === 'ACHIEVED');
      const nonAchRec = !achievedRec ? inWeek.find(h => String(h.status_final || '').toUpperCase() === 'NON_ACH') : null;

      if (achievedRec) {
        const tglLabel = _formatDateId(achievedRec.tanggal_eksekusi);
        badges.push(`
          <button type="button" onclick="openInspeksiDetailModalByHistory('${_esc(achievedRec.id)}')"
            class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10.5px] font-extrabold bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 transition cursor-pointer"
            title="Klik untuk lihat detail inspeksi ${wLabel} (${tglLabel})">
            <span>✓ ${wLabel}</span>
            <span class="text-slate-400">•</span>
            <span>${_esc(tglLabel)}</span>
          </button>`);
      } else if (nonAchRec) {
        const tglLabel = _formatDateId(nonAchRec.tanggal_eksekusi);
        badges.push(`
          <button type="button" onclick="openInspeksiDetailModalByHistory('${_esc(nonAchRec.id)}')"
            class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10.5px] font-extrabold bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-300 transition cursor-pointer"
            title="Week ${wLabel} berstatus NON-ACH (${tglLabel}) — klik lihat kendala">
            <span>✕ ${wLabel}</span>
            <span class="text-slate-400">•</span>
            <span>${_esc(tglLabel)} (NON-ACH)</span>
          </button>`);
      } else {
        // Tampilkan tanda X merah HANYA apabila unit memang dijadwalkan pada week tersebut namun belum di-action
        const schedInWeek = unitSched.find(s => {
          const sw = String(s.week_start || '').split('T')[0];
          const stgl = String(s.tanggal || '').split('T')[0];
          return (sw && sw === ws) || (stgl >= ws && stgl <= we);
        });
        if (schedInWeek) {
          const tglSchLabel = _formatDateId(schedInWeek.tanggal || ws);
          badges.push(`
            <span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10.5px] font-extrabold bg-rose-50 text-rose-700 border border-rose-300"
              title="Dijadwalkan pada ${wLabel} (${tglSchLabel}) namun belum ada action inspeksi">
              <span>✕ ${wLabel}</span>
              <span class="text-slate-400">•</span>
              <span>${_esc(tglSchLabel)} (Tidak Action)</span>
            </span>`);
        }
      }
    }

    if (badges.length === 0) {
      el.classList.add('hidden');
      el.innerHTML = '';
      return;
    }

    el.classList.remove('hidden');
    el.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-2">
        <span class="text-[10px] font-extrabold text-slate-500 uppercase tracking-wider">Riwayat Inspeksi 3 Week Terakhir</span>
        <div class="flex flex-wrap items-center gap-1.5">${badges.join('')}</div>
      </div>`;
  }

  function openOpenPicaAreaDetail(unitNo, areaName) {
    const info = _getOpenPicaMatchesForArea(unitNo, areaName);
    if (!info || info.entries.length === 0) {
      showToast('Tidak ada temuan OPEN pada komponen ini.', 'info');
      return;
    }

    const firstPica = info.entries[0].pica;
    document.getElementById('inspeksi-detail-title').textContent = `Temuan OPEN Belum Close • ${unitNo}`;
    document.getElementById('inspeksi-detail-subtitle').textContent = `${_esc(areaName)} • KGU ${_normCluster(firstPica.cluster)} (${firstPica.lokasi || '-'})`;

    const bodyEl = document.getElementById('inspeksi-detail-body');
    if (!bodyEl) return;

    bodyEl.innerHTML = `
      <div class="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 font-semibold text-xs">
        Terdapat <b>${info.totalCount}</b> catatan temuan berstatus <b>OPEN</b> yang belum di-close oleh Tim Track pada komponen <b>${_esc(areaName)}</b>.
      </div>
      <div class="space-y-2.5">
        ${info.entries.map(({ pica, item, repeatCount }) => {
          const photos = Array.isArray(item.photos) ? item.photos : [];
          const logs = Array.isArray(item.repeat_logs) ? item.repeat_logs : [];
          return `
            <div class="p-3.5 rounded-2xl border border-rose-200 bg-rose-50/40 space-y-2">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="font-mono text-[10.5px] font-bold text-slate-600">${_esc(pica.id)} • ${_esc(_formatDateId(pica.tanggal))} ${pica.waktu ? _esc(pica.waktu) : ''}</div>
                <div class="flex items-center gap-1">
                  ${_renderRepeatBadge(repeatCount)}
                  <span style="min-width:56px;" class="inline-flex items-center justify-center px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-600 text-white">OPEN</span>
                </div>
              </div>
              <div class="text-[11px] font-bold text-emerald-800">GL Pelapor: ${_esc(pica.gl_name || '-')}</div>
              <p class="text-slate-800 font-semibold">${_esc(item.keterangan || '-')}</p>
              ${logs.length > 0 ? `
                <div class="text-[10.5px] text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-2.5 py-1.5">
                  <b>Dilaporkan ulang (Masih Sama):</b> ${logs.map(l => `${_formatDateId(l.tanggal)} (${l.gl_name || '-'})`).join(', ')}
                </div>` : ''}
              ${photos.length > 0 ? `
                <div class="grid grid-cols-3 gap-2">
                  ${photos.map(src => `<img src="${_esc(src)}" alt="Temuan OPEN" onclick="if(typeof openPhotoPreview==='function')openPhotoPreview(this.src)" class="w-full h-20 object-cover rounded-xl border border-rose-200 cursor-pointer hover:opacity-90">`).join('')}
                </div>` : ''}
            </div>`;
        }).join('')}
      </div>`;

    toggleModal('modal-inspeksi-detail', true);
  }
  window.openOpenPicaAreaDetail = openOpenPicaAreaDetail;

  // --------------------------------------------------------------------------
  // 8. FORM ACH INSPEKSI (5 AREA TETAP + TAMBAH KOMPONEN + EVIDEN BAD)
  // --------------------------------------------------------------------------
  function openInspeksiAchFormModal(scheduleId) {
    const item = (state.inspeksiSchedules || []).find(s => String(s.id) === String(scheduleId));
    if (!item) return;

    _currentAchUnitNo = String(item.no_lambung || '').trim().toUpperCase();
    _currentAchRefDate = item.week_start || item.tanggal || _todayStr();

    _refreshGlDatalistAndFilter();
    document.getElementById('inspeksi-ach-schedule-id').value = item.id;
    document.getElementById('inspeksi-ach-subtitle').textContent = `${item.no_lambung} • ${item.type_unit || ''} • KGU ${_normCluster(item.cluster)} (${item.lokasi || '-'})`;
    document.getElementById('inspeksi-ach-exec-date').value = _todayStr();
    document.getElementById('inspeksi-ach-exec-time').value = _nowTimeStr();

    const defaultGl = item.gl_name || (state.currentUser?.nama || '');
    document.getElementById('inspeksi-ach-gl-name').value = defaultGl;

    _inspeksiAchDraftItems = FIXED_INSPEKSI_AREAS.map(cfg => ({
      area: cfg.area,
      desc: cfg.desc,
      isCustom: false,
      status: 'good',
      sameAsOpen: null,
      matchedPicaId: null,
      keterangan: '',
      photos: []
    }));

    _renderInspeksiAchLast3Weeks(_currentAchUnitNo, _currentAchRefDate);
    renderInspeksiAchAreas();
    toggleModal('modal-inspeksi-ach', true);
  }
  window.openInspeksiAchFormModal = openInspeksiAchFormModal;

  function setInspeksiAreaStatus(idx, statusVal) {
    const row = _inspeksiAchDraftItems[idx];
    if (!row) return;
    const isBad = _isBadStatus(statusVal);
    row.status = isBad ? 'bad' : 'good';
    if (!isBad) {
      row.sameAsOpen = null;
      row.matchedPicaId = null;
      row.keterangan = '';
      row.photos = [];
    } else {
      const openInfo = _getOpenPicaMatchesForArea(_currentAchUnitNo, row.area);
      if (openInfo.entries.length > 0) {
        row.sameAsOpen = null;
        row.matchedPicaId = openInfo.entries[0].pica.id;
      } else {
        row.sameAsOpen = false;
        row.matchedPicaId = null;
      }
    }
    renderInspeksiAchAreas();
  }
  window.setInspeksiAreaStatus = setInspeksiAreaStatus;

  function setInspeksiSameAsOpen(idx, isSame) {
    const row = _inspeksiAchDraftItems[idx];
    if (!row) return;
    row.sameAsOpen = Boolean(isSame);
    const openInfo = _getOpenPicaMatchesForArea(_currentAchUnitNo, row.area);
    row.matchedPicaId = openInfo.entries[0]?.pica?.id || null;
    if (row.sameAsOpen) {
      row.keterangan = '';
      row.photos = [];
    }
    renderInspeksiAchAreas();
  }
  window.setInspeksiSameAsOpen = setInspeksiSameAsOpen;

  function markAllInspeksiAreasClean() {
    _inspeksiAchDraftItems.forEach(a => {
      a.status = 'good';
      a.sameAsOpen = null;
      a.matchedPicaId = null;
      a.keterangan = '';
      a.photos = [];
    });
    renderInspeksiAchAreas();
  }
  window.markAllInspeksiAreasClean = markAllInspeksiAreasClean;

  function addInspeksiCustomArea() {
    _inspeksiAchDraftItems.push({
      area: '',
      desc: CUSTOM_AREA_DESC,
      isCustom: true,
      status: 'good',
      sameAsOpen: null,
      matchedPicaId: null,
      keterangan: '',
      photos: []
    });
    renderInspeksiAchAreas();
  }
  window.addInspeksiCustomArea = addInspeksiCustomArea;

  function removeInspeksiCustomArea(idx) {
    if (_inspeksiAchDraftItems[idx]?.isCustom) {
      _inspeksiAchDraftItems.splice(idx, 1);
      renderInspeksiAchAreas();
    }
  }
  window.removeInspeksiCustomArea = removeInspeksiCustomArea;

  function updateInspeksiAreaField(idx, field, val) {
    if (_inspeksiAchDraftItems[idx]) {
      _inspeksiAchDraftItems[idx][field] = val;
    }
  }
  window.updateInspeksiAreaField = updateInspeksiAreaField;

  async function handleInspeksiAreaPhotoSelect(idx, event) {
    const files = Array.from(event?.target?.files || []);
    if (files.length === 0 || !_inspeksiAchDraftItems[idx]) return;

    const existing = Array.isArray(_inspeksiAchDraftItems[idx].photos) ? _inspeksiAchDraftItems[idx].photos : [];
    const remaining = Math.max(0, 3 - existing.length);
    const chosen = files.slice(0, remaining);
    if (chosen.length === 0) {
      showToast('Maksimal 3 foto per area temuan.', 'warning');
      return;
    }

    for (const file of chosen) {
      try {
        let compressed = '';
        if (typeof compressImageFile === 'function') {
          compressed = await compressImageFile(file, 960, 0.72);
        } else {
          compressed = await new Promise((res, rej) => {
            const r = new FileReader();
            r.onload = () => res(r.result);
            r.onerror = rej;
            r.readAsDataURL(file);
          });
        }
        existing.push(compressed);
      } catch (e) {
        showToast(`Gagal memproses foto ${file.name}`, 'error');
      }
    }
    _inspeksiAchDraftItems[idx].photos = existing;
    renderInspeksiAchAreas();
  }
  window.handleInspeksiAreaPhotoSelect = handleInspeksiAreaPhotoSelect;

  function removeInspeksiAreaPhoto(areaIdx, photoIdx) {
    if (_inspeksiAchDraftItems[areaIdx]?.photos) {
      _inspeksiAchDraftItems[areaIdx].photos.splice(photoIdx, 1);
      renderInspeksiAchAreas();
    }
  }
  window.removeInspeksiAreaPhoto = removeInspeksiAreaPhoto;

  function renderInspeksiAchAreas() {
    const container = document.getElementById('inspeksi-ach-areas-list');
    const summaryEl = document.getElementById('inspeksi-ach-status-summary');
    if (!container) return;

    const goodCount = _inspeksiAchDraftItems.filter(a => !_isBadStatus(a.status)).length;
    const badCount = _inspeksiAchDraftItems.filter(a => _isBadStatus(a.status)).length;
    if (summaryEl) {
      summaryEl.innerHTML = `<span class="text-emerald-700">${goodCount} Good</span> &bull; <span class="${badCount > 0 ? 'text-rose-600' : 'text-slate-500'}">${badCount} Bad (Temuan)</span>`;
    }

    container.innerHTML = _inspeksiAchDraftItems.map((it, idx) => {
      const isBad = _isBadStatus(it.status);
      const photos = Array.isArray(it.photos) ? it.photos : [];
      const openInfo = _getOpenPicaMatchesForArea(_currentAchUnitNo, it.area);
      const hasOpenPica = openInfo.totalCount > 0;
      const descText = it.desc || _getAreaDesc(it.area, it.isCustom);

      const openCountBtn = hasOpenPica
        ? `<button type="button" onclick="openOpenPicaAreaDetail('${_esc(_currentAchUnitNo)}', '${_esc(it.area)}')" style="min-width:20px;" class="inline-flex items-center justify-center h-5 px-1.5 rounded-full bg-rose-600 hover:bg-rose-700 text-white font-extrabold text-[10px] shadow-2xs transition cursor-pointer shrink-0" title="Ada ${openInfo.totalCount} temuan OPEN belum di-close Tim Track — klik lihat detail">${openInfo.totalCount}</button>`
        : '';

      let badSectionHtml = '';
      if (isBad) {
        const showNewInput = !hasOpenPica || it.sameAsOpen === false;
        const promptOpenHtml = hasOpenPica ? `
          <div class="p-2.5 rounded-xl bg-amber-50 border border-amber-300 space-y-2">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <p class="text-[11px] font-bold text-amber-900">
                Temuan pada komponen ini masih berstatus <b>OPEN</b> (belum di-close Tim Track). Apakah temuannya masih sama?
              </p>
              <button type="button" onclick="openOpenPicaAreaDetail('${_esc(_currentAchUnitNo)}', '${_esc(it.area)}')"
                class="text-[10.5px] font-extrabold text-rose-700 underline hover:text-rose-800 cursor-pointer shrink-0">
                Lihat Detail (${openInfo.totalCount})
              </button>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              <button type="button" onclick="setInspeksiSameAsOpen(${idx}, true)"
                class="px-3 py-1.5 rounded-lg font-extrabold text-[11px] border transition cursor-pointer ${it.sameAsOpen === true ? 'bg-amber-600 text-white border-amber-600 shadow-2xs' : 'bg-white text-amber-900 border-amber-300 hover:bg-amber-100'}">
                ✓ Ya, Masih Sama
              </button>
              <button type="button" onclick="setInspeksiSameAsOpen(${idx}, false)"
                class="px-3 py-1.5 rounded-lg font-extrabold text-[11px] border transition cursor-pointer ${it.sameAsOpen === false ? 'bg-rose-600 text-white border-rose-600 shadow-2xs' : 'bg-white text-rose-700 border-rose-300 hover:bg-rose-50'}">
                ✕ Tidak, Temuan Berbeda
              </button>
            </div>
            ${it.sameAsOpen === true ? `
              <p class="text-[10.5px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1.5">
                Tidak perlu mengisi deskripsi dan foto lagi. Angka pengulangan temuan akan otomatis bertambah di <b>Log PICA Inspeksi</b>.
              </p>` : ''}
          </div>` : '';

        const inputsHtml = showNewInput ? `
          <div>
            <label class="block text-[11px] font-bold text-rose-700 mb-1">Keterangan Temuan BAD (Wajib)</label>
            <input type="text" value="${_esc(it.keterangan)}" oninput="updateInspeksiAreaField(${idx}, 'keterangan', this.value)"
              placeholder="Contoh: Tumpukan batu bara / ceceran oli di area ini..."
              class="w-full px-2.5 py-1.5 rounded-xl border border-rose-200 bg-white font-medium text-slate-800 text-xs focus:outline-none focus:border-rose-400">
          </div>
          <div>
            <label class="block text-[11px] font-bold text-rose-700 mb-1">Foto Eviden Temuan (Wajib, maks 3 foto)</label>
            <input type="file" accept="image/*" multiple onchange="handleInspeksiAreaPhotoSelect(${idx}, event)"
              class="block w-full text-[11px] text-slate-600 file:mr-2.5 file:py-1.5 file:px-2.5 file:rounded-lg file:border-0 file:text-[11px] file:font-bold file:bg-rose-100 file:text-rose-700 hover:file:bg-rose-200 cursor-pointer">
            ${photos.length > 0 ? `
              <div class="mt-2 grid grid-cols-3 gap-2">
                ${photos.map((src, pIdx) => `
                  <div class="relative rounded-xl overflow-hidden border border-rose-200 bg-white aspect-video">
                    <img src="${_esc(src)}" alt="Temuan" class="w-full h-full object-cover">
                    <button type="button" onclick="removeInspeksiAreaPhoto(${idx}, ${pIdx})"
                      class="absolute top-1 right-1 w-5 h-5 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center cursor-pointer">✕</button>
                  </div>`).join('')}
              </div>` : ''}
          </div>` : '';

        badSectionHtml = `<div class="pt-2 border-t border-rose-200/80 space-y-2">${promptOpenHtml}${inputsHtml}</div>`;
      }

      return `
        <div class="rounded-2xl border ${isBad ? 'border-rose-300 bg-rose-50/40' : 'border-slate-200 bg-white'} p-3 space-y-2 transition">
          <div class="flex flex-wrap items-start justify-between gap-2">
            <div class="flex-1 min-w-[200px] flex items-start gap-2">
              <span class="w-5 h-5 mt-0.5 rounded-full bg-slate-100 text-slate-600 font-mono font-bold text-[10px] flex items-center justify-center shrink-0">${idx + 1}</span>
              ${openCountBtn}
              <div class="flex-1 min-w-0">
                ${it.isCustom ? `
                  <div class="flex items-center gap-1.5">
                    <input type="text" value="${_esc(it.area)}" oninput="updateInspeksiAreaField(${idx}, 'area', this.value.toUpperCase())"
                      placeholder="KEBERSIHAN AREA LAINNYA (isi nama area)..."
                      class="flex-1 px-2.5 py-1.5 rounded-lg border border-emerald-300 bg-white font-extrabold text-slate-900 text-xs uppercase focus:outline-none">
                    <button type="button" onclick="removeInspeksiCustomArea(${idx})" title="Hapus Komponen" class="p-1 rounded-lg text-rose-500 hover:bg-rose-100 cursor-pointer">✕</button>
                  </div>
                ` : `<div class="font-extrabold text-slate-900 text-xs tracking-wide leading-snug">${_esc(it.area)}</div>`}
                <p class="text-[10.5px] text-slate-500 font-medium leading-snug mt-0.5">${_esc(descText)}</p>
              </div>
            </div>
            <div class="inline-flex rounded-xl bg-slate-100 p-0.5 border border-slate-200/80 shrink-0">
              <button type="button" onclick="setInspeksiAreaStatus(${idx}, 'good')"
                class="px-3 py-1 rounded-lg font-extrabold text-[11px] transition cursor-pointer ${!isBad ? 'bg-emerald-600 text-white shadow-2xs' : 'text-slate-600 hover:bg-emerald-50'}">
                GOOD
              </button>
              <button type="button" onclick="setInspeksiAreaStatus(${idx}, 'bad')"
                class="px-3 py-1 rounded-lg font-extrabold text-[11px] transition cursor-pointer ${isBad ? 'bg-rose-600 text-white shadow-2xs' : 'text-slate-600 hover:bg-rose-50'}">
                BAD
              </button>
            </div>
          </div>
          ${badSectionHtml}
        </div>`;
    }).join('');
  }

  async function _uploadPhotosBatchWithFallback(rawPhotos, unitCode, categoryTag, refId) {
    const urls = [];
    let failedCount = 0;
    for (let i = 0; i < rawPhotos.length; i++) {
      const p = rawPhotos[i];
      if (!p) continue;
      if (/^https?:\/\//i.test(String(p).trim())) {
        urls.push(String(p).trim());
        continue;
      }
      if (typeof uploadBase64PhotoToDrive === 'function' && typeof window !== 'undefined' && window.location.protocol !== 'file:') {
        try {
          const uploadedUrl = await uploadBase64PhotoToDrive(p, unitCode, categoryTag, i, refId);
          if (uploadedUrl && /^https?:\/\//i.test(String(uploadedUrl).trim())) {
            urls.push(String(uploadedUrl).trim());
            continue;
          }
        } catch (e) {
          console.warn('[Inspeksi Photo Drive Fallback]', e);
        }
      }
      // ULTRA-LOW EGRESS GUARD: Jangan simpan string base64 (data:image/) ke JSONB Supabase!
      failedCount++;
    }
    if (failedCount > 0 && typeof showToast === 'function') {
      showToast(`${failedCount} foto gagal diunggah ke Drive sehingga tidak dikirim ke database (hemat kuota).`, 'warning');
    }
    return urls;
  }

  async function submitInspeksiAchForm() {
    const schedId = document.getElementById('inspeksi-ach-schedule-id')?.value;
    const item = (state.inspeksiSchedules || []).find(s => String(s.id) === String(schedId));
    if (!item) return;

    const execDate = document.getElementById('inspeksi-ach-exec-date')?.value || _todayStr();
    const execTime = document.getElementById('inspeksi-ach-exec-time')?.value || _nowTimeStr();
    const glName = String(document.getElementById('inspeksi-ach-gl-name')?.value || '').trim() || item.gl_name || state.currentUser?.nama || 'GL';

    // Validasi area custom & area BAD
    for (let i = 0; i < _inspeksiAchDraftItems.length; i++) {
      const row = _inspeksiAchDraftItems[i];
      if (row.isCustom && !String(row.area || '').trim()) {
        showToast(`Nama komponen tambahan ke-${i + 1} (KEBERSIHAN AREA LAINNYA) wajib diisi!`, 'warning');
        return;
      }
      if (_isBadStatus(row.status)) {
        const openInfo = _getOpenPicaMatchesForArea(item.no_lambung, row.area);
        if (openInfo.totalCount > 0 && row.sameAsOpen === null) {
          showToast(`Pilih apakah temuan pada "${row.area}" masih sama dengan temuan OPEN sebelumnya atau berbeda.`, 'warning');
          return;
        }
        if (row.sameAsOpen !== true) {
          if (!String(row.keterangan || '').trim()) {
            showToast(`Keterangan temuan untuk "${row.area}" wajib diisi karena status BAD!`, 'warning');
            return;
          }
          if (!Array.isArray(row.photos) || row.photos.length === 0) {
            showToast(`Foto eviden untuk "${row.area}" wajib diunggah karena status BAD!`, 'warning');
            return;
          }
        }
      }
    }

    const btn = document.getElementById('btn-inspeksi-ach-submit');
    if (btn) { btn.disabled = true; btn.textContent = 'Menyimpan...'; }

    try {
      const histId = `INSP-HIS-${execDate.replace(/-/g, '')}-${item.no_lambung}-${Date.now().toString().slice(-4)}`;
      const nowIso = new Date().toISOString();
      const uploadedItems = [];
      const newBadItems = [];
      const updatedExistingPicaMap = new Map();

      for (let i = 0; i < _inspeksiAchDraftItems.length; i++) {
        const row = _inspeksiAchDraftItems[i];
        const areaUpper = String(row.area || '').trim().toUpperCase();
        const isBad = _isBadStatus(row.status);

        if (!isBad) {
          uploadedItems.push({
            area: areaUpper,
            desc: row.desc || _getAreaDesc(areaUpper, row.isCustom),
            isCustom: Boolean(row.isCustom),
            status: 'good',
            keterangan: '',
            photos: []
          });
          continue;
        }

        if (row.sameAsOpen === true) {
          const openInfo = _getOpenPicaMatchesForArea(item.no_lambung, areaUpper);
          const matchedEntry = openInfo.entries.find(e => String(e.pica.id) === String(row.matchedPicaId)) || openInfo.entries[0];
          if (matchedEntry && matchedEntry.pica && matchedEntry.item) {
            const targetPica = matchedEntry.pica;
            const targetTi = matchedEntry.item;
            const newRepeat = Math.max(1, Number(targetTi.repeat_count || 1)) + 1;
            targetTi.repeat_count = newRepeat;
            if (!Array.isArray(targetTi.repeat_logs)) targetTi.repeat_logs = [];
            targetTi.repeat_logs.push({
              tanggal: execDate,
              waktu: execTime,
              gl_name: glName,
              history_id: histId
            });
            targetPica.updated_at = nowIso;
            updatedExistingPicaMap.set(String(targetPica.id), targetPica);

            uploadedItems.push({
              area: areaUpper,
              desc: row.desc || _getAreaDesc(areaUpper, row.isCustom),
              isCustom: Boolean(row.isCustom),
              status: 'bad',
              same_as_open: true,
              ref_pica_id: targetPica.id,
              repeat_count: newRepeat,
              keterangan: `[Masih sama dengan temuan OPEN] ${targetTi.keterangan || ''}`.trim(),
              photos: Array.isArray(targetTi.photos) ? targetTi.photos : []
            });
            continue;
          }
        }

        let finalPhotos = [];
        if (Array.isArray(row.photos) && row.photos.length > 0) {
          finalPhotos = await _uploadPhotosBatchWithFallback(row.photos, item.no_lambung, 'INSPEKSI', `${histId}-A${i + 1}`);
        }
        const badEntry = {
          area: areaUpper,
          desc: row.desc || _getAreaDesc(areaUpper, row.isCustom),
          isCustom: Boolean(row.isCustom),
          status: 'bad',
          keterangan: String(row.keterangan || '').trim(),
          photos: finalPhotos
        };
        uploadedItems.push(badEntry);
        newBadItems.push(badEntry);
      }

      const goodCount = uploadedItems.filter(a => !_isBadStatus(a.status)).length;
      const badCount = uploadedItems.filter(a => _isBadStatus(a.status)).length;
      const hasTemuan = badCount > 0;
      const hasNewPica = newBadItems.length > 0;
      const picaId = hasNewPica
        ? `INSP-PICA-${execDate.replace(/-/g, '')}-${item.no_lambung}-${Date.now().toString().slice(-4)}`
        : (Array.from(updatedExistingPicaMap.keys())[0] || null);

      const histRecord = {
        id: histId,
        schedule_id: item.id,
        week_start: item.week_start,
        week_end: item.week_end,
        tanggal_rencana: item.tanggal,
        tanggal_eksekusi: execDate,
        waktu_eksekusi: execTime,
        no_lambung: item.no_lambung,
        type_unit: item.type_unit,
        cluster: _normCluster(item.cluster),
        lokasi: item.lokasi,
        gl_name: glName,
        gl_nrp: item.gl_nrp || state.currentUser?.nrp || '',
        executed_by: state.currentUser?.nama || glName,
        executed_by_nrp: state.currentUser?.nrp || '',
        status_final: 'ACHIEVED',
        non_ach_category: '',
        non_ach_reason: '',
        items: uploadedItems,
        total_bersih: goodCount,
        total_kotor: badCount,
        has_temuan: hasTemuan,
        pica_id: picaId,
        pica_status: hasTemuan ? 'open' : '-',
        created_at: nowIso,
        updated_at: nowIso
      };

      let newPicaRecord = null;
      if (hasNewPica) {
        newPicaRecord = {
          id: picaId,
          history_id: histId,
          schedule_id: item.id,
          tanggal: execDate,
          waktu: execTime,
          no_lambung: item.no_lambung,
          type_unit: item.type_unit,
          cluster: _normCluster(item.cluster),
          lokasi: item.lokasi,
          gl_name: glName,
          gl_nrp: item.gl_nrp || state.currentUser?.nrp || '',
          temuan_items: newBadItems.map(d => ({
            area: d.area,
            keterangan: d.keterangan,
            photos: d.photos,
            repeat_count: 1,
            repeat_logs: []
          })),
          temuan_summary: newBadItems.map(d => `${d.area}: ${d.keterangan}`).join(' | '),
          temuan_count: newBadItems.length,
          status: 'open',
          close_notes: '',
          close_photos: [],
          closed_by: '',
          closed_by_nrp: '',
          closed_at: null,
          created_at: nowIso,
          updated_at: nowIso
        };
      }

      // Perbarui schedule row
      item.status = 'ach';
      item.gl_name = glName;
      item.has_temuan = hasTemuan;
      item.temuan_count = badCount;
      item.pica_status = hasTemuan ? 'open' : '-';
      item.history_id = histId;
      item.pica_id = picaId;
      item.updated_at = nowIso;

      _ensureInspeksiState();
      state.inspeksiHistory.unshift(histRecord);
      if (newPicaRecord) state.inspeksiPica.unshift(newPicaRecord);
      _saveLocalCache();

      const updatedExistingPicas = Array.from(updatedExistingPicaMap.values());
      if (state.supabaseClient) {
        const cleanHist = _sanitizeInspeksiRecordForCloud(histRecord);
        const ops = [
          state.supabaseClient.from('inspeksi_schedules').upsert(item, { onConflict: 'id' }),
          state.supabaseClient.from('inspeksi_history').upsert(cleanHist, { onConflict: 'id' })
        ];
        if (newPicaRecord) ops.push(state.supabaseClient.from('inspeksi_pica').upsert(_sanitizeInspeksiRecordForCloud(newPicaRecord), { onConflict: 'id' }));
        updatedExistingPicas.forEach(ep => {
          ops.push(state.supabaseClient.from('inspeksi_pica').upsert(_sanitizeInspeksiRecordForCloud(ep), { onConflict: 'id' }));
        });
        const results = await Promise.all(ops);
        const firstErr = results.find(r => r && r.error)?.error;
        if (firstErr) _warnMissingTableOnce(firstErr);
        else _emitInspeksiBroadcast('ACH_SUBMITTED', { schedule: item, history: cleanHist, pica: newPicaRecord ? _sanitizeInspeksiRecordForCloud(newPicaRecord) : (updatedExistingPicas[0] ? _sanitizeInspeksiRecordForCloud(updatedExistingPicas[0]) : null), updatedPicas: updatedExistingPicas.map(_sanitizeInspeksiRecordForCloud) });
      }

      toggleModal('modal-inspeksi-ach', false);
      renderInspeksiTabByKey(state.activeTab);
      showToast(hasTemuan
        ? (hasNewPica
          ? `Inspeksi ${item.no_lambung} selesai! ${newBadItems.length} temuan BAD masuk ke Log PICA Inspeksi (OPEN).`
          : `Inspeksi ${item.no_lambung} selesai! Pengulangan temuan sama tercatat di Log PICA Inspeksi.`)
        : `Inspeksi ${item.no_lambung} selesai (Semua Area GOOD)!`, 'success');
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = 'Submit Inspeksi'; }
    }
  }
  window.submitInspeksiAchForm = submitInspeksiAchForm;

  function openInspeksiNonAchFormModal(scheduleId) {
    const item = (state.inspeksiSchedules || []).find(s => String(s.id) === String(scheduleId));
    if (!item) return;
    document.getElementById('inspeksi-nonach-schedule-id').value = item.id;
    document.getElementById('inspeksi-nonach-subtitle').textContent = `${item.no_lambung} • KGU ${_normCluster(item.cluster)}`;
    document.getElementById('inspeksi-nonach-reason').value = '';
    toggleModal('modal-inspeksi-non-ach', true);
  }

  async function submitInspeksiNonAchForm(event) {
    if (event) event.preventDefault();
    const schedId = document.getElementById('inspeksi-nonach-schedule-id')?.value;
    const item = (state.inspeksiSchedules || []).find(s => String(s.id) === String(schedId));
    if (!item) return;

    const category = document.getElementById('inspeksi-nonach-category')?.value || 'Lainnya';
    const reason = String(document.getElementById('inspeksi-nonach-reason')?.value || '').trim();
    if (!reason) { showToast('Keterangan kendala wajib diisi.', 'warning'); return; }

    const today = _todayStr();
    const timeStr = _nowTimeStr();
    const nowIso = new Date().toISOString();
    const histId = `INSP-HIS-${today.replace(/-/g, '')}-${item.no_lambung}-${Date.now().toString().slice(-4)}`;

    const histRecord = {
      id: histId,
      schedule_id: item.id,
      week_start: item.week_start,
      week_end: item.week_end,
      tanggal_rencana: item.tanggal,
      tanggal_eksekusi: today,
      waktu_eksekusi: timeStr,
      no_lambung: item.no_lambung,
      type_unit: item.type_unit,
      cluster: _normCluster(item.cluster),
      lokasi: item.lokasi,
      gl_name: item.gl_name || state.currentUser?.nama || '-',
      gl_nrp: item.gl_nrp || state.currentUser?.nrp || '',
      executed_by: state.currentUser?.nama || '-',
      executed_by_nrp: state.currentUser?.nrp || '',
      status_final: 'NON_ACH',
      non_ach_category: category,
      non_ach_reason: reason,
      items: [],
      total_bersih: 0,
      total_kotor: 0,
      has_temuan: false,
      pica_id: null,
      pica_status: '-',
      created_at: nowIso,
      updated_at: nowIso
    };

    item.status = 'non_ach';
    item.has_temuan = false;
    item.temuan_count = 0;
    item.pica_status = '-';
    item.history_id = histId;
    item.updated_at = nowIso;

    _ensureInspeksiState();
    state.inspeksiHistory.unshift(histRecord);
    _saveLocalCache();

    if (state.supabaseClient) {
      const results = await Promise.all([
        state.supabaseClient.from('inspeksi_schedules').upsert(item, { onConflict: 'id' }),
        state.supabaseClient.from('inspeksi_history').upsert(histRecord, { onConflict: 'id' })
      ]);
      const firstErr = results.find(r => r && r.error)?.error;
      if (firstErr) _warnMissingTableOnce(firstErr);
      else _emitInspeksiBroadcast('NON_ACH_SUBMITTED', { schedule: item, history: histRecord });
    }

    toggleModal('modal-inspeksi-non-ach', false);
    renderInspeksiTabByKey(state.activeTab);
    showToast(`Laporan NON-ACH ${item.no_lambung} tercatat di Riwayat Inspeksi.`, 'info');
  }
  window.submitInspeksiNonAchForm = submitInspeksiNonAchForm;

  // --------------------------------------------------------------------------
  // 9. RENDER TAB 2: RIWAYAT INSPEKSI (#tab-riwayat-inspeksi)
  // --------------------------------------------------------------------------
  function _syncRiwayatInspeksiFilterInputs() {
    _ensureInspeksiState();
    const f = state.riwayatInspeksiFilter;
    if (!f._initialized) {
      const wk = _getWeekRange(_todayStr());
      f.dateFrom = f.dateFrom || wk.startDate;
      f.dateTo = f.dateTo || wk.endDate;
      f._initialized = true;
    }
    const fromEl = document.getElementById('riwayat-inspeksi-date-from');
    const toEl = document.getElementById('riwayat-inspeksi-date-to');
    if (fromEl && fromEl.value !== f.dateFrom) fromEl.value = f.dateFrom || '';
    if (toEl && toEl.value !== f.dateTo) toEl.value = f.dateTo || '';
    _syncSearchInputWithState(document.getElementById('riwayat-inspeksi-search'), f.search || '');
  }

  function resetRiwayatInspeksiFilter() {
    _ensureInspeksiState();
    const wk = _getWeekRange(_todayStr());
    state.riwayatInspeksiFilter = {
      dateFrom: wk.startDate,
      dateTo: wk.endDate,
      cluster: 'all',
      status: 'all',
      search: '',
      _initialized: true
    };
    const fromEl = document.getElementById('riwayat-inspeksi-date-from');
    const toEl = document.getElementById('riwayat-inspeksi-date-to');
    const clEl = document.getElementById('riwayat-inspeksi-filter-cluster');
    const stEl = document.getElementById('riwayat-inspeksi-filter-status');
    const srEl = document.getElementById('riwayat-inspeksi-search');
    if (fromEl) fromEl.value = wk.startDate;
    if (toEl) toEl.value = wk.endDate;
    if (clEl) clEl.value = 'all';
    if (stEl) stEl.value = 'all';
    if (srEl) srEl.value = '';
    renderRiwayatInspeksiTable();
    if (typeof updateFilterGroupVisualState === 'function') updateFilterGroupVisualState('riwayat-inspeksi');
  }
  window.resetRiwayatInspeksiFilter = resetRiwayatInspeksiFilter;

  function onRiwayatInspeksiFilterChange() {
    _ensureInspeksiState();
    const srEl = document.getElementById('riwayat-inspeksi-search');
    _clearIfBrowserAutofill(srEl);
    state.riwayatInspeksiFilter = {
      dateFrom: document.getElementById('riwayat-inspeksi-date-from')?.value || '',
      dateTo: document.getElementById('riwayat-inspeksi-date-to')?.value || '',
      cluster: document.getElementById('riwayat-inspeksi-filter-cluster')?.value || 'all',
      status: document.getElementById('riwayat-inspeksi-filter-status')?.value || 'all',
      search: srEl?.value || '',
      _initialized: true
    };
    renderRiwayatInspeksiTable();
    if (typeof updateFilterGroupVisualState === 'function') updateFilterGroupVisualState('riwayat-inspeksi');
  }
  window.onRiwayatInspeksiFilterChange = onRiwayatInspeksiFilterChange;

  function _getFilteredRiwayatInspeksi() {
    _ensureInspeksiState();
    const f = state.riwayatInspeksiFilter || {};
    const clF = String(f.cluster || 'all').toLowerCase();
    const stF = String(f.status || 'all').toLowerCase();
    const srch = String(f.search || '').trim().toLowerCase();

    return (state.inspeksiHistory || []).filter(h => {
      if (!h) return false;
      const tgl = String(h.tanggal_eksekusi || '').split('T')[0];
      if (f.dateFrom && tgl < f.dateFrom) return false;
      if (f.dateTo && tgl > f.dateTo) return false;
      if (clF !== 'all' && _normCluster(h.cluster).toLowerCase() !== clF) return false;
      if (stF === 'bersih' && !(h.status_final === 'ACHIEVED' && !h.has_temuan)) return false;
      if (stF === 'temuan' && !(h.status_final === 'ACHIEVED' && h.has_temuan)) return false;
      if (stF === 'non_ach' && h.status_final !== 'NON_ACH') return false;
      if (srch) {
        const hay = `${h.id || ''} ${h.no_lambung || ''} ${h.type_unit || ''} ${h.cluster || ''} ${h.lokasi || ''} ${h.gl_name || ''}`.toLowerCase();
        if (!hay.includes(srch)) return false;
      }
      return true;
    }).sort((a, b) => String(b.tanggal_eksekusi || '').localeCompare(String(a.tanggal_eksekusi || '')) || String(b.created_at || '').localeCompare(String(a.created_at || '')));
  }

  function renderRiwayatInspeksiTable() {
    _syncRiwayatInspeksiFilterInputs();
    const container = document.getElementById('riwayat-inspeksi-table-container');
    const chipsEl = document.getElementById('riwayat-inspeksi-summary-chips');
    if (!container) return;

    const list = _getFilteredRiwayatInspeksi();
    const cleanCnt = list.filter(h => h.status_final === 'ACHIEVED' && !h.has_temuan).length;
    const temuanCnt = list.filter(h => h.status_final === 'ACHIEVED' && h.has_temuan).length;
    const nonAchCnt = list.filter(h => h.status_final === 'NON_ACH').length;

    if (chipsEl) {
      chipsEl.innerHTML = `
        <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">${list.length} Total</span>
        <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">${cleanCnt} Good</span>
        <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">${temuanCnt} Ada Temuan</span>
        ${nonAchCnt > 0 ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">${nonAchCnt} NON-ACH</span>` : ''}
      `;
    }

    if (list.length === 0) {
      container.innerHTML = '<div class="p-10 text-center text-slate-400 text-xs italic">Belum ada data riwayat inspeksi pada filter ini.</div>';
      return;
    }

    let html = `
      <div class="overflow-x-auto">
        <table class="w-full text-left text-[11px] md:text-xs">
          <thead class="bg-slate-50 text-slate-500 uppercase text-[9.5px] md:text-[10px] font-bold border-b border-slate-200">
            <tr>
              <th class="hidden md:table-cell py-2.5 px-3">No ID</th>
              <th class="py-2 px-1.5 md:py-2.5 md:px-3"><span class="md:hidden">Tgl</span><span class="hidden md:inline">Tgl Eksekusi</span></th>
              <th class="py-2 px-1.5 md:py-2.5 md:px-3"><span class="md:hidden">Unit</span><span class="hidden md:inline">No &amp; Type Unit</span></th>
              <th class="py-2 px-1.5 md:py-2.5 md:px-3"><span class="md:hidden">Kluster</span><span class="hidden md:inline">Cluster &amp; Lokasi</span></th>
              <th class="py-2 px-1.5 md:py-2.5 md:px-3">Nama GL</th>
              <th class="py-2 px-1.5 md:py-2.5 md:px-3"><span class="md:hidden">Hasil</span><span class="hidden md:inline">Hasil Inspeksi</span></th>
              <th class="hidden md:table-cell py-2.5 px-3 text-center">Status PICA</th>
              <th class="hidden md:table-cell py-2.5 px-3 text-center">Detail</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">`;

    list.forEach(h => {
      const isNonAch = h.status_final === 'NON_ACH';
      const picaRec = h.pica_id ? (state.inspeksiPica || []).find(p => String(p.id) === String(h.pica_id)) : null;
      const picaStatus = picaRec ? picaRec.status : (h.pica_status || '-');

      const hasilHtml = isNonAch
        ? `<span class="inline-block px-2 py-0.5 rounded-full text-[9.5px] md:text-[10px] font-bold bg-rose-100 text-rose-800">NON-ACH (${_esc(h.non_ach_category || 'Kendala')})</span>`
        : (h.has_temuan
          ? `<span class="inline-block px-2 py-0.5 rounded-full text-[9.5px] md:text-[10px] font-bold bg-amber-100 text-amber-800">${h.total_bersih || 0} Good • ${h.total_kotor || 0} Bad</span>`
          : `<span class="inline-block px-2 py-0.5 rounded-full text-[9.5px] md:text-[10px] font-bold bg-emerald-100 text-emerald-800">${h.total_bersih || 5} Area Good</span>`);

      let picaBadge = '<span class="text-slate-400">-</span>';
      if (picaStatus === 'open') picaBadge = '<span class="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-100 text-rose-700 border border-rose-200">OPEN</span>';
      else if (picaStatus === 'close') picaBadge = '<span class="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-100 text-emerald-700 border border-emerald-200">CLOSE</span>';

      html += `
        <tr class="hover:bg-slate-50/70 transition align-middle">
          <td class="hidden md:table-cell py-2.5 px-3 font-mono text-[10px] font-bold text-slate-600">${_esc(h.id)}</td>
          <td class="py-2 px-1.5 md:py-2.5 md:px-3 font-semibold text-slate-800 whitespace-nowrap">${_esc(_formatDateId(h.tanggal_eksekusi))}<div class="text-[9.5px] md:text-[10px] text-slate-400">${_esc(h.waktu_eksekusi || '')}</div></td>
          <td class="py-2 px-1.5 md:py-2.5 md:px-3">
            <button type="button" onclick="openInspeksiDetailModalByHistory('${_esc(h.id)}')" class="text-left group cursor-pointer" title="Klik untuk lihat detail inspeksi">
              <div class="font-extrabold text-emerald-700 md:text-slate-900 group-hover:text-emerald-700 underline md:no-underline">${_esc(h.no_lambung)}</div>
              <div class="hidden md:block text-[10px] text-slate-400">${_esc(h.type_unit || '')}</div>
            </button>
          </td>
          <td class="py-2 px-1.5 md:py-2.5 md:px-3"><div class="font-bold text-slate-800">KGU ${_esc(_normCluster(h.cluster))}</div><div class="hidden md:block text-[10px] text-slate-400">${_esc(h.lokasi || '-')}</div></td>
          <td class="py-2 px-1.5 md:py-2.5 md:px-3 font-bold text-emerald-800">${_esc(h.gl_name || '-')}</td>
          <td class="py-2 px-1.5 md:py-2.5 md:px-3">${hasilHtml}</td>
          <td class="hidden md:table-cell py-2.5 px-3 text-center">${picaBadge}</td>
          <td class="hidden md:table-cell py-2.5 px-3 text-center">
            <button type="button" onclick="openInspeksiDetailModalByHistory('${_esc(h.id)}')" class="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[10px] cursor-pointer">Lihat Detail</button>
          </td>
        </tr>`;
    });

    html += '</tbody></table></div>';
    container.innerHTML = html;
  }
  window.renderRiwayatInspeksiTable = renderRiwayatInspeksiTable;

  // --------------------------------------------------------------------------
  // 10. RENDER TAB 3: LOG PICA INSPEKSI & TIM TRACK CLOSE (#tab-pica-inspeksi)
  // --------------------------------------------------------------------------
  function _syncPicaInspeksiFilterInputs() {
    _ensureInspeksiState();
    const f = state.picaInspeksiFilter;
    if (!f._initialized) {
      const wk = _getWeekRange(_todayStr());
      f.dateFrom = f.dateFrom || wk.startDate;
      f.dateTo = f.dateTo || wk.endDate;
      f._initialized = true;
    }
    const fromEl = document.getElementById('pica-inspeksi-date-from');
    const toEl = document.getElementById('pica-inspeksi-date-to');
    if (fromEl && fromEl.value !== f.dateFrom) fromEl.value = f.dateFrom || '';
    if (toEl && toEl.value !== f.dateTo) toEl.value = f.dateTo || '';
    _syncSearchInputWithState(document.getElementById('pica-inspeksi-search'), f.search || '');
  }

  function resetPicaInspeksiFilter() {
    _ensureInspeksiState();
    const wk = _getWeekRange(_todayStr());
    state.picaInspeksiFilter = {
      dateFrom: wk.startDate,
      dateTo: wk.endDate,
      cluster: 'all',
      status: 'all',
      search: '',
      _initialized: true
    };
    const fromEl = document.getElementById('pica-inspeksi-date-from');
    const toEl = document.getElementById('pica-inspeksi-date-to');
    const clEl = document.getElementById('pica-inspeksi-filter-cluster');
    const srEl = document.getElementById('pica-inspeksi-search');
    if (fromEl) fromEl.value = wk.startDate;
    if (toEl) toEl.value = wk.endDate;
    if (clEl) clEl.value = 'all';
    if (srEl) srEl.value = '';
    setPicaInspeksiStatusFilter('all');
    if (typeof updateFilterGroupVisualState === 'function') updateFilterGroupVisualState('pica-inspeksi');
  }
  window.resetPicaInspeksiFilter = resetPicaInspeksiFilter;

  function setPicaInspeksiStatusFilter(st) {
    _ensureInspeksiState();
    state.picaInspeksiFilter.status = st || 'all';
    ['all', 'open', 'close'].forEach(k => {
      const btn = document.getElementById(`btn-pica-insp-status-${k}`);
      if (!btn) return;
      if (state.picaInspeksiFilter.status === k) {
        btn.className = 'flex-1 md:flex-none justify-center px-2.5 py-1 rounded-full font-extrabold text-[11px] bg-white text-slate-900 shadow-2xs cursor-pointer inline-flex items-center';
      } else {
        const clr = k === 'open' ? 'text-rose-700 hover:bg-rose-50' : (k === 'close' ? 'text-emerald-700 hover:bg-emerald-50' : 'text-slate-600 hover:bg-slate-200/60');
        btn.className = `flex-1 md:flex-none justify-center px-2.5 py-1 rounded-full font-bold text-[11px] ${clr} cursor-pointer inline-flex items-center`;
      }
    });
    renderPicaInspeksiTable();
    if (typeof updateFilterGroupVisualState === 'function') updateFilterGroupVisualState('pica-inspeksi');
  }
  window.setPicaInspeksiStatusFilter = setPicaInspeksiStatusFilter;

  function onPicaInspeksiFilterChange() {
    _ensureInspeksiState();
    const srEl = document.getElementById('pica-inspeksi-search');
    _clearIfBrowserAutofill(srEl);
    state.picaInspeksiFilter = {
      ...state.picaInspeksiFilter,
      dateFrom: document.getElementById('pica-inspeksi-date-from')?.value || '',
      dateTo: document.getElementById('pica-inspeksi-date-to')?.value || '',
      cluster: document.getElementById('pica-inspeksi-filter-cluster')?.value || 'all',
      search: srEl?.value || '',
      _initialized: true
    };
    renderPicaInspeksiTable();
    if (typeof updateFilterGroupVisualState === 'function') updateFilterGroupVisualState('pica-inspeksi');
  }
  window.onPicaInspeksiFilterChange = onPicaInspeksiFilterChange;

  function _getFilteredPicaInspeksi(ignoreStatus = false) {
    _ensureInspeksiState();
    const f = state.picaInspeksiFilter || {};
    const clF = String(f.cluster || 'all').toLowerCase();
    const stF = ignoreStatus ? 'all' : String(f.status || 'all').toLowerCase();
    const srch = String(f.search || '').trim().toLowerCase();

    return (state.inspeksiPica || []).filter(p => {
      if (!p) return false;
      const tgl = String(p.tanggal || '').split('T')[0];
      let dateMatch = true;
      if (f.dateFrom && tgl < f.dateFrom) dateMatch = false;
      if (f.dateTo && tgl > f.dateTo) dateMatch = false;
      if (!dateMatch && String(p.status || 'open').toLowerCase() === 'open') {
        const items = Array.isArray(p.temuan_items) ? p.temuan_items : [];
        const hasRecentRepeat = items.some(it =>
          Array.isArray(it.repeat_logs) && it.repeat_logs.some(l => {
            const lt = String(l?.tanggal || '').split('T')[0];
            if (!lt) return false;
            if (f.dateFrom && lt < f.dateFrom) return false;
            if (f.dateTo && lt > f.dateTo) return false;
            return true;
          })
        );
        if (hasRecentRepeat) dateMatch = true;
      }
      if (!dateMatch) return false;
      if (clF !== 'all' && _normCluster(p.cluster).toLowerCase() !== clF) return false;
      if (stF !== 'all' && String(p.status || 'open').toLowerCase() !== stF) return false;
      if (srch) {
        const hay = `${p.id || ''} ${p.no_lambung || ''} ${p.cluster || ''} ${p.lokasi || ''} ${p.gl_name || ''} ${p.temuan_summary || ''}`.toLowerCase();
        if (!hay.includes(srch)) return false;
      }
      return true;
    }).sort((a, b) => {
      // OPEN di atas agar prioritas tindak lanjut Tim Track selalu paling depan
      if (a.status !== b.status) return a.status === 'open' ? -1 : 1;
      return String(b.tanggal || '').localeCompare(String(a.tanggal || '')) || String(b.created_at || '').localeCompare(String(a.created_at || ''));
    });
  }

  function renderPicaInspeksiTable() {
    _syncPicaInspeksiFilterInputs();
    const container = document.getElementById('pica-inspeksi-table-container');
    if (!container) return;

    const baseFiltered = _getFilteredPicaInspeksi(true);
    const totalOpen = baseFiltered.filter(p => String(p.status || 'open').toLowerCase() === 'open').length;
    const totalClose = baseFiltered.filter(p => String(p.status || '').toLowerCase() === 'close').length;
    const openCntEl = document.getElementById('pica-insp-count-open');
    const closeCntEl = document.getElementById('pica-insp-count-close');
    if (openCntEl) openCntEl.textContent = String(totalOpen);
    if (closeCntEl) closeCntEl.textContent = String(totalClose);

    const list = _getFilteredPicaInspeksi(false);
    if (list.length === 0) {
      container.innerHTML = '<div class="p-10 text-center text-slate-400 text-xs italic">Tidak ada data temuan pada Log PICA Inspeksi untuk filter ini.</div>';
      return;
    }

    const canClose = _isTrackRole() || _isAdminOp();
    let html = `
      <div class="overflow-x-auto">
        <table class="w-full text-left text-[11px] md:text-xs">
          <thead class="bg-slate-50 text-slate-500 uppercase text-[9.5px] md:text-[10px] font-bold border-b border-slate-200">
            <tr>
              <th class="hidden md:table-cell py-2.5 px-3">No ID</th>
              <th class="py-2 px-2 md:py-2.5 md:px-3"><span class="md:hidden">Tgl</span><span class="hidden md:inline">Tanggal</span></th>
              <th class="py-2 px-2 md:py-2.5 md:px-3"><span class="md:hidden">No Unit</span><span class="hidden md:inline">No &amp; Type Unit</span></th>
              <th class="py-2 px-2 md:py-2.5 md:px-3"><span class="md:hidden">Kluster</span><span class="hidden md:inline">Cluster &amp; Lokasi</span></th>
              <th class="hidden md:table-cell py-2.5 px-3">Nama GL</th>
              <th class="hidden md:table-cell py-2.5 px-3">Area Temuan &amp; Keterangan</th>
              <th class="hidden md:table-cell py-2.5 px-3">Eviden Temuan</th>
              <th class="py-2 px-2 md:py-2.5 md:px-3 text-center"><span class="md:hidden">Status</span><span class="hidden md:inline">Status / Aksi</span></th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">`;

    list.forEach(p => {
      const items = Array.isArray(p.temuan_items) ? p.temuan_items : [];
      const firstPhoto = items.flatMap(it => Array.isArray(it.photos) ? it.photos : []).find(Boolean) || '';
      const totalPhotos = items.reduce((acc, it) => acc + (Array.isArray(it.photos) ? it.photos.length : 0), 0);
      const isClosed = (String(p.status || 'open').toLowerCase() === 'close');
      const maxRep = items.reduce((mx, it) => Math.max(mx, Number(it.repeat_count || 1)), 1);

      const itemsSummaryHtml = items.length > 0
        ? items.map(it => `<div class="mb-1 last:mb-0"><span class="font-extrabold text-rose-700">${_esc(it.area)}:</span> <span class="text-slate-700">${_esc(it.keterangan)}</span>${_renderRepeatBadge(it.repeat_count)}</div>`).join('')
        : `<span class="text-slate-700">${_esc(p.temuan_summary || '-')}</span>`;

      const actionBtn = isClosed
        ? `<button type="button" onclick="openInspeksiDetailModalByPica('${_esc(p.id)}')" class="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white font-extrabold text-[10px] tracking-wider uppercase shadow-2xs transition cursor-pointer">CLOSE</button>`
        : `<button type="button" onclick="handlePicaInspeksiStatusClick('${_esc(p.id)}')" class="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 active:scale-95 text-white font-extrabold text-[10px] tracking-wider uppercase shadow-2xs transition cursor-pointer" title="${canClose ? 'Klik untuk Close & Upload Eviden (Tim Track)' : 'Lihat Detail Temuan'}">OPEN</button>`;

      html += `
        <tr class="hover:bg-slate-50/70 transition align-middle md:align-top">
          <td class="hidden md:table-cell py-2.5 px-3 font-mono text-[10px] font-bold text-slate-600">${_esc(p.id)}</td>
          <td class="py-2 px-2 md:py-2.5 md:px-3 font-semibold text-slate-800 whitespace-nowrap">${_esc(_formatDateId(p.tanggal))}<div class="text-[9.5px] md:text-[10px] text-slate-400">${_esc(p.waktu || '')}</div></td>
          <td class="py-2 px-2 md:py-2.5 md:px-3">
            <button type="button" onclick="openInspeksiDetailModalByPica('${_esc(p.id)}')" class="text-left group cursor-pointer" title="Klik untuk lihat detail temuan &amp; foto">
              <div class="font-extrabold text-emerald-700 md:text-slate-900 group-hover:text-emerald-700 underline md:no-underline">${_esc(p.no_lambung)}</div>
              <div class="hidden md:block text-[10px] text-slate-400">${_esc(p.type_unit || '')}</div>
            </button>
          </td>
          <td class="py-2 px-2 md:py-2.5 md:px-3"><div class="font-bold text-slate-800">KGU ${_esc(_normCluster(p.cluster))}</div><div class="hidden md:block text-[10px] text-slate-400">${_esc(p.lokasi || '-')}</div></td>
          <td class="hidden md:table-cell py-2.5 px-3 font-bold text-emerald-800">${_esc(p.gl_name || '-')}</td>
          <td class="hidden md:table-cell py-2.5 px-3 max-w-xs">${itemsSummaryHtml}</td>
          <td class="hidden md:table-cell py-2.5 px-3">
            ${firstPhoto ? `
              <button type="button" onclick="openInspeksiDetailModalByPica('${_esc(p.id)}')" class="inline-flex items-center gap-1.5 cursor-pointer group">
                <img src="${_esc(firstPhoto)}" alt="Temuan" class="w-12 h-9 rounded-lg object-cover border border-slate-200 group-hover:scale-105 transition">
                ${totalPhotos > 1 ? `<span class="text-[10px] font-bold text-slate-500">+${totalPhotos - 1}</span>` : ''}
              </button>` : '<span class="text-[10px] text-slate-400">-</span>'}
          </td>
          <td class="py-2 px-2 md:py-2.5 md:px-3 text-center whitespace-nowrap">
            ${actionBtn}
            ${maxRep > 1 ? `<div class="md:hidden mt-1">${_renderRepeatBadge(maxRep)}</div>` : ''}
          </td>
        </tr>`;
    });

    html += '</tbody></table></div>';
    container.innerHTML = html;
  }
  window.renderPicaInspeksiTable = renderPicaInspeksiTable;

  function handlePicaInspeksiStatusClick(picaId) {
    const pica = (state.inspeksiPica || []).find(p => String(p.id) === String(picaId));
    if (!pica) return;
    if (String(pica.status || 'open').toLowerCase() === 'close') {
      openInspeksiDetailModalByPica(pica.id);
      return;
    }
    // Status OPEN: Tim Track / Admin / Planner buka form Close Temuan; GL buka detail read-only
    if (_isTrackRole() || _isAdminOp()) {
      openInspeksiPicaCloseModal(pica.id);
    } else {
      openInspeksiDetailModalByPica(pica.id);
    }
  }
  window.handlePicaInspeksiStatusClick = handlePicaInspeksiStatusClick;

  function openInspeksiPicaCloseModal(picaId) {
    const pica = (state.inspeksiPica || []).find(p => String(p.id) === String(picaId));
    if (!pica) return;

    _inspeksiPicaClosePhotos = [];
    document.getElementById('inspeksi-pica-close-id').value = pica.id;
    document.getElementById('inspeksi-pica-close-subtitle').textContent = `${pica.no_lambung} • KGU ${_normCluster(pica.cluster)} (${pica.lokasi || '-'}) • GL: ${pica.gl_name || '-'}`;
    document.getElementById('inspeksi-pica-close-notes').value = '';
    const fileInp = document.getElementById('inspeksi-pica-close-photo-input');
    if (fileInp) fileInp.value = '';
    const previewEl = document.getElementById('inspeksi-pica-close-photo-preview');
    if (previewEl) previewEl.innerHTML = '';

    const findingsEl = document.getElementById('inspeksi-pica-close-findings');
    if (findingsEl) {
      const items = Array.isArray(pica.temuan_items) ? pica.temuan_items : [];
      findingsEl.innerHTML = items.map(it => `
        <div class="p-3 rounded-2xl bg-rose-50/70 border border-rose-200 space-y-2">
          <div class="flex items-center justify-between gap-2">
            <div class="font-extrabold text-rose-800 text-xs">${_esc(it.area)}</div>
            ${_renderRepeatBadge(it.repeat_count)}
          </div>
          <p class="text-slate-700 font-medium">${_esc(it.keterangan)}</p>
          ${Array.isArray(it.photos) && it.photos.length > 0 ? `
            <div class="grid grid-cols-3 gap-2">
              ${it.photos.map(src => `<img src="${_esc(src)}" alt="Temuan" onclick="if(typeof openPhotoPreview==='function')openPhotoPreview(this.src)" class="w-full h-16 object-cover rounded-xl border border-rose-200 cursor-pointer">`).join('')}
            </div>` : ''}
        </div>`).join('');
    }
    toggleModal('modal-inspeksi-pica-close', true);
  }
  window.openInspeksiPicaCloseModal = openInspeksiPicaCloseModal;

  async function handlePicaInspeksiClosePhotosSelect(event) {
    const files = Array.from(event?.target?.files || []);
    if (files.length === 0) return;

    const remaining = Math.max(0, 3 - _inspeksiPicaClosePhotos.length);
    for (const file of files.slice(0, remaining)) {
      try {
        const compressed = (typeof compressImageFile === 'function')
          ? await compressImageFile(file, 960, 0.72)
          : await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(file); });
        _inspeksiPicaClosePhotos.push(compressed);
      } catch (e) { }
    }
    _renderPicaClosePhotoPreview();
  }
  window.handlePicaInspeksiClosePhotosSelect = handlePicaInspeksiClosePhotosSelect;

  function _renderPicaClosePhotoPreview() {
    const el = document.getElementById('inspeksi-pica-close-photo-preview');
    if (!el) return;
    el.innerHTML = _inspeksiPicaClosePhotos.map((src, idx) => `
      <div class="relative rounded-xl overflow-hidden border border-emerald-200 aspect-video">
        <img src="${_esc(src)}" alt="Close" class="w-full h-full object-cover">
        <button type="button" onclick="window._removePicaClosePhoto(${idx})"
          class="absolute top-1 right-1 w-5 h-5 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center cursor-pointer">✕</button>
      </div>`).join('');
  }
  window._removePicaClosePhoto = function (idx) {
    _inspeksiPicaClosePhotos.splice(idx, 1);
    _renderPicaClosePhotoPreview();
  };

  async function submitInspeksiPicaClose() {
    if (!_isTrackRole() && !_isAdminOp()) {
      showToast('Hanya Tim Track / Admin / Planner yang dapat menutup temuan.', 'error');
      return;
    }
    const picaId = document.getElementById('inspeksi-pica-close-id')?.value;
    const pica = (state.inspeksiPica || []).find(p => String(p.id) === String(picaId));
    if (!pica) return;

    const notes = String(document.getElementById('inspeksi-pica-close-notes')?.value || '').trim();
    if (!notes) { showToast('Keterangan penanganan wajib diisi.', 'warning'); return; }
    if (!_inspeksiPicaClosePhotos || _inspeksiPicaClosePhotos.length === 0) {
      showToast('Foto eviden sesudah dibersihkan wajib diunggah.', 'warning');
      return;
    }

    const btn = document.getElementById('btn-inspeksi-pica-close-submit');
    if (btn) { btn.disabled = true; btn.textContent = 'Menyimpan...'; }

    try {
      const uploadedClosePhotos = await _uploadPhotosBatchWithFallback(_inspeksiPicaClosePhotos, pica.no_lambung, 'PICA_INSPEKSI_CLOSE', `${pica.id}-CLOSE`);
      const nowIso = new Date().toISOString();
      const closedBy = state.currentUser?.nama || 'Tim Track';
      const closedByNrp = state.currentUser?.nrp || '';

      pica.status = 'close';
      pica.close_notes = notes;
      pica.close_photos = uploadedClosePhotos;
      pica.closed_by = closedBy;
      pica.closed_by_nrp = closedByNrp;
      pica.closed_at = nowIso;
      pica.updated_at = nowIso;

      const linkedHist = (state.inspeksiHistory || []).find(h => String(h.id) === String(pica.history_id) || String(h.pica_id) === String(pica.id));
      if (linkedHist) {
        linkedHist.pica_status = 'close';
        linkedHist.updated_at = nowIso;
      }
      const linkedSched = (state.inspeksiSchedules || []).find(s => String(s.id) === String(pica.schedule_id) || String(s.pica_id) === String(pica.id));
      if (linkedSched) {
        linkedSched.pica_status = 'close';
        linkedSched.updated_at = nowIso;
      }

      _saveLocalCache();

      if (state.supabaseClient) {
        const cleanPica = _sanitizeInspeksiRecordForCloud(pica);
        const ops = [state.supabaseClient.from('inspeksi_pica').upsert(cleanPica, { onConflict: 'id' })];
        if (linkedHist) ops.push(state.supabaseClient.from('inspeksi_history').update({ pica_status: 'close', updated_at: nowIso }).eq('id', linkedHist.id));
        if (linkedSched) ops.push(state.supabaseClient.from('inspeksi_schedules').update({ pica_status: 'close', updated_at: nowIso }).eq('id', linkedSched.id));
        const res = await Promise.all(ops);
        const firstErr = res.find(r => r && r.error)?.error;
        if (firstErr) _warnMissingTableOnce(firstErr);
        else _emitInspeksiBroadcast('PICA_CLOSED', { pica: cleanPica, history: linkedHist, schedule: linkedSched });
      }

      toggleModal('modal-inspeksi-pica-close', false);
      renderInspeksiTabByKey(state.activeTab);
      showToast(`Temuan ${pica.no_lambung} berhasil di-CLOSE oleh ${closedBy}!`, 'success');
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = '✓ Close Temuan'; }
    }
  }
  window.submitInspeksiPicaClose = submitInspeksiPicaClose;

  // --------------------------------------------------------------------------
  // 11. MODAL DETAIL JOB INSPEKSI LENGKAP
  // --------------------------------------------------------------------------
  function openInspeksiDetailModalBySchedule(schedId) {
    const sched = (state.inspeksiSchedules || []).find(s => String(s.id) === String(schedId));
    if (!sched) return;
    const hist = sched.history_id ? (state.inspeksiHistory || []).find(h => String(h.id) === String(sched.history_id)) : null;
    const pica = sched.pica_id ? (state.inspeksiPica || []).find(p => String(p.id) === String(sched.pica_id)) : null;
    _openInspeksiDetailModal({ sched, hist, pica });
  }
  window.openInspeksiDetailModalBySchedule = openInspeksiDetailModalBySchedule;

  function openInspeksiDetailModalByHistory(histId) {
    const hist = (state.inspeksiHistory || []).find(h => String(h.id) === String(histId));
    if (!hist) return;
    const sched = hist.schedule_id ? (state.inspeksiSchedules || []).find(s => String(s.id) === String(hist.schedule_id)) : null;
    const pica = hist.pica_id ? (state.inspeksiPica || []).find(p => String(p.id) === String(hist.pica_id)) : null;
    _openInspeksiDetailModal({ sched, hist, pica });
  }
  window.openInspeksiDetailModalByHistory = openInspeksiDetailModalByHistory;

  function openInspeksiDetailModalByPica(picaId) {
    const pica = (state.inspeksiPica || []).find(p => String(p.id) === String(picaId));
    if (!pica) return;
    const hist = pica.history_id ? (state.inspeksiHistory || []).find(h => String(h.id) === String(pica.history_id)) : null;
    const sched = pica.schedule_id ? (state.inspeksiSchedules || []).find(s => String(s.id) === String(pica.schedule_id)) : null;
    _openInspeksiDetailModal({ sched, hist, pica });
  }
  window.openInspeksiDetailModalByPica = openInspeksiDetailModalByPica;

  function _openInspeksiDetailModal({ sched, hist, pica }) {
    const base = hist || pica || sched;
    if (!base) return;

    const unit = base.no_lambung || '-';
    const cluster = _normCluster(base.cluster);
    const lokasi = base.lokasi || '-';
    const glName = base.gl_name || '-';

    document.getElementById('inspeksi-detail-title').textContent = `Detail Job Inspeksi • ${unit}`;
    document.getElementById('inspeksi-detail-subtitle').textContent = `${base.type_unit || 'Excavator Coal'} • KGU ${cluster} (${lokasi})`;

    const bodyEl = document.getElementById('inspeksi-detail-body');
    if (!bodyEl) return;

    const items = (hist && Array.isArray(hist.items) && hist.items.length > 0)
      ? hist.items
      : (pica && Array.isArray(pica.temuan_items) ? pica.temuan_items.map(t => ({ ...t, status: 'kotor' })) : []);

    let html = `
      <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5 bg-slate-50 border border-slate-200 rounded-2xl p-3">
        <div><span class="block text-[10px] font-bold text-slate-400 uppercase">Unit Coal</span><span class="font-extrabold text-slate-900">${_esc(unit)}</span></div>
        <div><span class="block text-[10px] font-bold text-slate-400 uppercase">Nama GL</span><span class="font-extrabold text-emerald-700">${_esc(glName)}</span></div>
        <div><span class="block text-[10px] font-bold text-slate-400 uppercase">Tgl Rencana / Eksekusi</span><span class="font-bold text-slate-800">${_esc(_formatDateId(hist?.tanggal_eksekusi || pica?.tanggal || sched?.tanggal))}</span></div>
        <div><span class="block text-[10px] font-bold text-slate-400 uppercase">Status Job</span><span class="font-extrabold ${hist?.status_final === 'NON_ACH' ? 'text-rose-700' : 'text-emerald-700'}">${_esc(hist?.status_final || (sched?.status || 'SCHEDULED').toUpperCase())}</span></div>
      </div>`;

    if (hist?.status_final === 'NON_ACH') {
      html += `
        <div class="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 space-y-1">
          <div class="font-extrabold text-rose-800">Kendala NON-ACH: ${_esc(hist.non_ach_category || '-')}</div>
          <p class="text-slate-700">${_esc(hist.non_ach_reason || '-')}</p>
        </div>`;
    } else if (items.length > 0) {
      html += `
        <div class="space-y-2">
          <h4 class="font-extrabold text-slate-800 uppercase text-[11px] tracking-wide">Checklist Area Pemeriksaan</h4>
          <div class="space-y-2">
            ${items.map(it => {
              const dirty = _isBadStatus(it.status);
              const photos = Array.isArray(it.photos) ? it.photos : [];
              const descLine = it.desc || _getAreaDesc(it.area, it.isCustom);
              return `
                <div class="p-3 rounded-2xl border ${dirty ? 'border-rose-200 bg-rose-50/40' : 'border-slate-200 bg-white'} space-y-2">
                  <div class="flex items-start justify-between gap-2">
                    <div class="min-w-0">
                      <div class="flex flex-wrap items-center gap-1">
                        <span class="font-extrabold text-slate-900">${_esc(it.area)}</span>
                        ${_renderRepeatBadge(it.repeat_count)}
                      </div>
                      <p class="text-[10px] text-slate-500 mt-0.5">${_esc(descLine)}</p>
                    </div>
                    <span style="min-width:64px;" class="inline-flex items-center justify-center px-2.5 py-0.5 rounded-full text-[10px] font-extrabold shrink-0 ${dirty ? 'bg-rose-600 text-white' : 'bg-emerald-600 text-white'}">${dirty ? 'BAD' : 'GOOD'}</span>
                  </div>
                  ${dirty ? `
                    <p class="text-slate-700 font-medium">${_esc(it.keterangan || '-')}</p>
                    ${photos.length > 0 ? `
                      <div class="grid grid-cols-3 gap-2">
                        ${photos.map(src => `<img src="${_esc(src)}" alt="Temuan" onclick="if(typeof openPhotoPreview==='function')openPhotoPreview(this.src)" class="w-full h-20 object-cover rounded-xl border border-rose-200 cursor-pointer hover:opacity-90">`).join('')}
                      </div>` : ''}
                  ` : ''}
                </div>`;
            }).join('')}
          </div>
        </div>`;
    } else {
      html += '<div class="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-slate-500 italic text-center">Inspeksi belum dieksekusi oleh Group Leader.</div>';
    }

    if (pica) {
      const isClosed = String(pica.status || 'open').toLowerCase() === 'close';
      const closePhotos = Array.isArray(pica.close_photos) ? pica.close_photos : [];
      html += `
        <div class="border-t border-slate-200 pt-3.5 space-y-2.5">
          <div class="flex items-center justify-between gap-2 px-3 border border-transparent">
            <h4 class="font-extrabold text-slate-800 uppercase text-[11px] tracking-wide">Tindak Lanjut Tim Track (Log PICA Inspeksi)</h4>
            <span id="inspeksi-detail-pica-badge" style="min-width:64px;" class="inline-flex items-center justify-center px-2.5 py-0.5 rounded-full text-[10px] font-extrabold shrink-0 ${isClosed ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white'}">${isClosed ? 'CLOSE' : 'OPEN'}</span>
          </div>
          ${isClosed ? `
            <div class="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200 space-y-2">
              <div class="text-[11px] text-emerald-900 font-bold">Ditutup oleh: ${_esc(pica.closed_by || 'Tim Track')} &bull; ${_esc(_formatDateId(pica.closed_at))}</div>
              <p class="text-slate-800 font-medium">${_esc(pica.close_notes || '-')}</p>
              ${closePhotos.length > 0 ? `
                <div class="grid grid-cols-3 gap-2">
                  ${closePhotos.map(src => `<img src="${_esc(src)}" alt="Eviden Close" onclick="if(typeof openPhotoPreview==='function')openPhotoPreview(this.src)" class="w-full h-20 object-cover rounded-xl border border-emerald-200 cursor-pointer hover:opacity-90">`).join('')}
                </div>` : ''}
            </div>` : '<div class="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 font-semibold">Temuan berstatus <b>OPEN</b>, menunggu pembersihan &amp; upload eviden oleh Tim Track.</div>'}
        </div>`;
    }

    bodyEl.innerHTML = html;
    toggleModal('modal-inspeksi-detail', true);
  }

  // --------------------------------------------------------------------------
  // 12. EKSPOR EXCEL & HOOK NAVIGASI TAB
  // --------------------------------------------------------------------------
  function exportInspeksiScheduleExcel() {
    if (typeof XLSX === 'undefined') { showToast('Library Excel belum siap.', 'error'); return; }
    const range = _getWeekRange(state.inspeksiFilter?.date || _todayStr());
    const rows = (state.inspeksiSchedules || []).filter(s => String(s.tanggal) >= range.startDate && String(s.tanggal) <= range.endDate);
    if (rows.length === 0) { showToast('Tidak ada data jadwal untuk diekspor.', 'warning'); return; }
    const aoa = [
      ['Tanggal', 'No Lambung', 'Type Unit', 'Cluster', 'Lokasi', 'Nama GL', 'Status', 'Status PICA'],
      ...rows.map(r => [r.tanggal, r.no_lambung, r.type_unit, r.cluster, r.lokasi, r.gl_name || '-', (r.status || 'scheduled').toUpperCase(), (r.pica_status || '-').toUpperCase()])
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), 'Jadwal Inspeksi');
    XLSX.writeFile(wb, `Jadwal_Inspeksi_Coal_${range.startDate}.xlsx`);
  }
  window.exportInspeksiScheduleExcel = exportInspeksiScheduleExcel;

  function exportRiwayatInspeksiExcel() {
    if (typeof XLSX === 'undefined') { showToast('Library Excel belum siap.', 'error'); return; }
    const list = _getFilteredRiwayatInspeksi();
    if (list.length === 0) { showToast('Tidak ada data riwayat untuk diekspor.', 'warning'); return; }
    const aoa = [
      ['No ID', 'Tgl Eksekusi', 'Waktu', 'No Lambung', 'Type Unit', 'Cluster', 'Lokasi', 'Nama GL', 'Status Final', 'Good', 'Bad', 'Status PICA'],
      ...list.map(h => [h.id, h.tanggal_eksekusi, h.waktu_eksekusi, h.no_lambung, h.type_unit, h.cluster, h.lokasi, h.gl_name, h.status_final, h.total_bersih || 0, h.total_kotor || 0, (h.pica_status || '-').toUpperCase()])
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), 'Riwayat Inspeksi');
    XLSX.writeFile(wb, `Riwayat_Inspeksi_Coal_${_todayStr()}.xlsx`);
  }
  window.exportRiwayatInspeksiExcel = exportRiwayatInspeksiExcel;

  function exportPicaInspeksiExcel() {
    if (typeof XLSX === 'undefined') { showToast('Library Excel belum siap.', 'error'); return; }
    const list = _getFilteredPicaInspeksi();
    if (list.length === 0) { showToast('Tidak ada data Log PICA untuk diekspor.', 'warning'); return; }
    const aoa = [
      ['No ID', 'Tanggal', 'No Lambung', 'Cluster', 'Lokasi', 'Nama GL', 'Ringkasan Temuan', 'Status', 'PIC Close', 'Keterangan Close'],
      ...list.map(p => [p.id, p.tanggal, p.no_lambung, p.cluster, p.lokasi, p.gl_name, p.temuan_summary, (p.status || 'open').toUpperCase(), p.closed_by || '-', p.close_notes || '-'])
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), 'Log PICA Inspeksi');
    XLSX.writeFile(wb, `Log_PICA_Inspeksi_${_todayStr()}.xlsx`);
  }
  window.exportPicaInspeksiExcel = exportPicaInspeksiExcel;

  // --------------------------------------------------------------------------
  // 13. DASHBOARD INSPEKSI UNIT COAL (SUB-TAB DASHBOARD: LT/WT | INSPEKSI)
  // --------------------------------------------------------------------------
  let _dashInspUnitChart = null;
  let _dashInspTrendChart = null;
  let _dashInspParetoChart = null;

  function _ensureDashInspeksiFilter() {
    _ensureInspeksiState();
    if (!state.dashInspeksiFilter) {
      state.dashInspeksiFilter = {
        date: _getWeekRange(_todayStr()).startDate,
        cluster: 'all',
        trendMode: 'daily',
        paretoMode: 'point'
      };
    }
    if (!state.dashInspeksiFilter.date) state.dashInspeksiFilter.date = _getWeekRange(_todayStr()).startDate;
    if (!state.dashInspeksiFilter.cluster) state.dashInspeksiFilter.cluster = 'all';
    if (!state.dashInspeksiFilter.trendMode) state.dashInspeksiFilter.trendMode = 'daily';
    if (!state.dashInspeksiFilter.paretoMode) state.dashInspeksiFilter.paretoMode = 'point';
    return state.dashInspeksiFilter;
  }

  function _formatDashInspeksiWeekParts(dateStr) {
    const range = _getWeekRange(dateStr || _todayStr());
    const wNum = String(_getWeekLabel(range.startDate) || 'W-').replace(/^W/i, '');
    const sParts = String(range.startDate || '').split('-');
    const eParts = String(range.endDate || '').split('-');
    const ddStart = sParts[2] || '';
    const mmStart = sParts[1] || '';
    const yyyyStart = sParts[0] || '';
    const ddEnd = eParts[2] || '';
    const mmEnd = eParts[1] || '';
    const yyyyEnd = eParts[0] || '';
    const rangeText = (yyyyStart && yyyyStart === yyyyEnd)
      ? `${ddStart}/${mmStart} – ${ddEnd}/${mmEnd}/${yyyyEnd}`
      : `${ddStart}/${mmStart}/${yyyyStart} – ${ddEnd}/${mmEnd}/${yyyyEnd}`;
    return { range, wNum, rangeText };
  }

  function _formatDashInspeksiWeekOption(startDateStr) {
    const { wNum, rangeText } = _formatDashInspeksiWeekParts(startDateStr);
    return `Week ${wNum} (${rangeText})`;
  }

  function _getAvailableDashInspeksiWeeks() {
    _ensureInspeksiState();
    const weekStarts = new Set();
    const addDate = (raw) => {
      const clean = String(raw || '').split('T')[0].trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) return;
      const ws = _getWeekRange(clean).startDate;
      if (ws && /^\d{4}-\d{2}-\d{2}$/.test(ws)) weekStarts.add(ws);
    };

    (state.inspeksiSchedules || []).forEach(s => {
      if (!s) return;
      addDate(s.week_start || s.tanggal);
    });
    (state.inspeksiHistory || []).forEach(h => {
      if (!h) return;
      addDate(h.week_start || h.tanggal_eksekusi);
    });
    (state.inspeksiPica || []).forEach(p => {
      if (!p) return;
      addDate(p.tanggal);
      if (Array.isArray(p.temuan_items)) {
        p.temuan_items.forEach(it => {
          if (it && Array.isArray(it.repeat_logs)) {
            it.repeat_logs.forEach(l => addDate(l?.tanggal));
          }
        });
      }
    });

    if (weekStarts.size === 0) {
      weekStarts.add(_getWeekRange(_todayStr()).startDate);
    }
    return Array.from(weekStarts).filter(Boolean).sort((a, b) => b.localeCompare(a));
  }

  function _populateDashInspeksiWeekSelect(selectedDateStr) {
    const sel = document.getElementById('dash-insp-filter-week');
    const sorted = _getAvailableDashInspeksiWeeks();
    const selectedStart = _getWeekRange(selectedDateStr || _todayStr()).startDate;
    const effectiveStart = sorted.includes(selectedStart) ? selectedStart : (sorted[0] || selectedStart);
    if (!sel) return effectiveStart;

    const key = sorted.join('|');
    if (sel.dataset.weekKeys !== key) {
      sel.innerHTML = sorted
        .map(ws => `<option value="${_esc(ws)}">${_esc(_formatDashInspeksiWeekOption(ws))}</option>`)
        .join('');
      sel.dataset.weekKeys = key;
    }
    sel.value = effectiveStart;
    return effectiveStart;
  }

  function _formatParetoPointLabel(areaName) {
    const k = _normAreaKeyRaw(areaName);
    if (k === 'ENGINE ROOM') return 'Kebersihan Engine Room';
    if (k === 'HYDRAULIC PUMP ROOM') return 'Kebersihan Hydraulic Pump Room';
    if (k === 'BATTERY ROOM') return 'Kebersihan Battery Room';
    if (k === 'AREA CONTROL VALVE' || k === 'CONTROL VALVE') return 'Kebersihan Area Control Valve';
    if (k === 'BOTTOM GUARD') return 'Bottom Guard';
    const raw = String(areaName || '').trim();
    if (!raw) return 'Lainnya';
    return raw.toLowerCase().replace(/\b[a-z]/g, ch => ch.toUpperCase());
  }

  function switchDashboardSubtab(sub) {
    const role = String(state.currentUser?.role || '').toLowerCase().trim();
    const canInsp = ['admin', 'planner', 'gl', 'group_leader'].includes(role);
    const target = (sub === 'inspeksi' && canInsp) ? 'inspeksi' : 'ltwt';
    state.activeDashboardSubtab = target;

    const adminDash = document.getElementById('admin-dashboard-container');
    const inspDash = document.getElementById('inspeksi-dashboard-container');
    const btnLt = document.getElementById('btn-dash-sub-ltwt');
    const btnInsp = document.getElementById('btn-dash-sub-inspeksi');

    if (btnLt && btnInsp) {
      if (target === 'inspeksi') {
        btnInsp.className = 'px-4 py-1.5 rounded-xl text-xs font-extrabold tracking-wide bg-emerald-600 text-white shadow-2xs transition cursor-pointer';
        btnLt.className = 'px-4 py-1.5 rounded-xl text-xs font-extrabold tracking-wide text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition cursor-pointer';
      } else {
        btnLt.className = 'px-4 py-1.5 rounded-xl text-xs font-extrabold tracking-wide bg-emerald-600 text-white shadow-2xs transition cursor-pointer';
        btnInsp.className = 'px-4 py-1.5 rounded-xl text-xs font-extrabold tracking-wide text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition cursor-pointer';
      }
    }

    if (target === 'inspeksi') {
      if (adminDash) adminDash.classList.add('hidden');
      if (inspDash) inspDash.classList.remove('hidden');
      renderInspeksiDashboard();
      loadInspeksiDataFromSupabase(false).then(changed => {
        if (changed && state.activeTab === 'dashboard' && state.activeDashboardSubtab === 'inspeksi') {
          renderInspeksiDashboard();
        }
      });
    } else {
      if (inspDash) inspDash.classList.add('hidden');
      if (adminDash && (typeof isExecutiveDashboardRole !== 'function' || isExecutiveDashboardRole(state.currentUser?.role))) {
        adminDash.classList.remove('hidden');
      }
      if (typeof refreshDashboardData === 'function') refreshDashboardData();
    }
  }
  window.switchDashboardSubtab = switchDashboardSubtab;

  function shiftDashInspeksiWeek(dir) {
    const f = _ensureDashInspeksiFilter();
    const sorted = _getAvailableDashInspeksiWeeks();
    if (sorted.length === 0) return;
    const sel = document.getElementById('dash-insp-filter-week');
    const cur = (sel && sel.value) || f.date || sorted[0];
    const idx = sorted.indexOf(cur);
    const baseIdx = idx >= 0 ? idx : 0;
    const nextIdx = (Number(dir || 0) < 0)
      ? Math.min(sorted.length - 1, baseIdx + 1)
      : Math.max(0, baseIdx - 1);
    f.date = sorted[nextIdx];
    renderInspeksiDashboard();
  }
  window.shiftDashInspeksiWeek = shiftDashInspeksiWeek;

  function resetDashInspeksiFilter() {
    const f = _ensureDashInspeksiFilter();
    const sorted = _getAvailableDashInspeksiWeeks();
    const todayStart = _getWeekRange(_todayStr()).startDate;
    f.date = sorted.includes(todayStart) ? todayStart : (sorted[0] || todayStart);
    f.cluster = 'all';
    const cEl = document.getElementById('dash-insp-filter-cluster');
    if (cEl) cEl.value = 'all';
    renderInspeksiDashboard();
  }
  window.resetDashInspeksiFilter = resetDashInspeksiFilter;

  function onDashInspeksiFilterChange() {
    const f = _ensureDashInspeksiFilter();
    const wEl = document.getElementById('dash-insp-filter-week');
    const cEl = document.getElementById('dash-insp-filter-cluster');
    if (wEl && wEl.value) f.date = _getWeekRange(wEl.value).startDate;
    if (cEl) f.cluster = cEl.value || 'all';
    renderInspeksiDashboard();
  }
  window.onDashInspeksiFilterChange = onDashInspeksiFilterChange;

  function setDashInspeksiTrendMode(mode) {
    const f = _ensureDashInspeksiFilter();
    f.trendMode = ['daily', 'weekly', 'monthly'].includes(mode) ? mode : 'daily';
    ['daily', 'weekly', 'monthly'].forEach(k => {
      const b = document.getElementById(`btn-dash-insp-trend-${k}`);
      if (!b) return;
      b.className = (f.trendMode === k)
        ? 'px-3 py-1 rounded-lg font-extrabold text-[11px] bg-white text-emerald-700 shadow-2xs transition cursor-pointer'
        : 'px-3 py-1 rounded-lg font-bold text-[11px] text-slate-600 hover:text-slate-900 transition cursor-pointer';
    });
    renderInspeksiDashboard();
  }
  window.setDashInspeksiTrendMode = setDashInspeksiTrendMode;

  function setDashInspeksiParetoMode(mode) {
    const f = _ensureDashInspeksiFilter();
    f.paretoMode = (mode === 'unit') ? 'unit' : 'point';
    ['point', 'unit'].forEach(k => {
      const b = document.getElementById(`btn-dash-insp-pareto-${k}`);
      if (!b) return;
      b.className = (f.paretoMode === k)
        ? 'px-3 py-1 rounded-lg font-extrabold text-[11px] bg-white text-emerald-700 shadow-2xs transition cursor-pointer'
        : 'px-3 py-1 rounded-lg font-bold text-[11px] text-slate-600 hover:text-slate-900 transition cursor-pointer';
    });
    const subEl = document.getElementById('dash-insp-pareto-subtitle');
    if (subEl) {
      subEl.textContent = (f.paretoMode === 'unit')
        ? 'Distribusi temuan BAD dan persentase kumulatif per No Unit Coal'
        : 'Distribusi temuan BAD dan persentase kumulatif per poin inspeksi';
    }
    renderInspeksiDashboard();
  }
  window.setDashInspeksiParetoMode = setDashInspeksiParetoMode;

  function _inDateRange(dateStr, startStr, endStr) {
    const d = String(dateStr || '').split('T')[0];
    return Boolean(d && d >= startStr && d <= endStr);
  }

  function _collectPicaFindingsEntries(picaList) {
    const entries = [];
    (picaList || []).forEach(pica => {
      if (!pica) return;
      const stRaw = String(pica.status || 'open').toLowerCase().trim();
      const st = (stRaw === 'close') ? 'close' : ((stRaw === 'proses' || stRaw === 'in_progress') ? 'proses' : 'open');
      const items = Array.isArray(pica.temuan_items) ? pica.temuan_items : [];
      if (items.length > 0) {
        items.forEach(it => {
          const count = Math.max(1, Number(it.repeat_count || 1));
          entries.push({
            unit: String(pica.no_lambung || '-').trim().toUpperCase(),
            point: _formatParetoPointLabel(it.area),
            status: st,
            count
          });
        });
      } else {
        entries.push({
          unit: String(pica.no_lambung || '-').trim().toUpperCase(),
          point: 'Lainnya',
          status: st,
          count: Math.max(1, Number(pica.temuan_count || 1))
        });
      }
    });
    return entries;
  }

  function _renderDashInspUnitsChart(unitRows) {
    const canvas = document.getElementById('chart-dash-insp-units');
    if (!canvas || typeof Chart === 'undefined' || !canvas.getContext) return;
    if (_dashInspUnitChart) { _dashInspUnitChart.destroy(); _dashInspUnitChart = null; }

    const labels = unitRows.map(u => u.noLambung);
    const values = unitRows.map(u => u.pct);
    const bgColors = unitRows.map(u => u.pct >= 95 ? '#10B981' : '#EF4444');

    const target95Plugin = {
      id: 'inspDashTarget95Line',
      afterDatasetsDraw(chart) {
        const yScale = chart.scales && chart.scales.y;
        const area = chart.chartArea;
        if (!yScale || !area) return;
        const yPos = yScale.getPixelForValue(95);
        const ctx = chart.ctx;
        ctx.save();
        ctx.beginPath();
        ctx.setLineDash([5, 5]);
        ctx.strokeStyle = '#047857';
        ctx.lineWidth = 1.6;
        ctx.moveTo(area.left, yPos);
        ctx.lineTo(area.right, yPos);
        ctx.stroke();
        ctx.restore();
      }
    };

    _dashInspUnitChart = new Chart(canvas.getContext('2d'), {
      type: 'bar',
      data: {
        labels,
        datasets: [{
          label: 'Ketercapaian (%)',
          data: values,
          backgroundColor: bgColors,
          borderRadius: 999,
          borderSkipped: false,
          maxBarThickness: 18,
          minBarLength: 6
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 250 },
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label(ctx) {
                const row = unitRows[ctx.dataIndex];
                if (!row) return `${ctx.parsed.y}%`;
                return `${row.noLambung}: ${row.pct}% (${row.ach}/${row.total} job • ${row.statusText})`;
              }
            }
          }
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { font: { size: 10, weight: '700' }, color: '#334155', maxRotation: 40, minRotation: 0 }
          },
          y: {
            min: 0,
            max: 100,
            ticks: {
              stepSize: 10,
              callback: v => `${v}%`,
              font: { size: 10, weight: '600' },
              color: '#64748B'
            },
            grid: { color: '#F1F5F9' }
          }
        }
      },
      plugins: [target95Plugin]
    });
  }

  function _renderDashInspTrendChart(refDateStr, clusterFilter, trendMode) {
    const canvas = document.getElementById('chart-dash-insp-trend');
    if (!canvas || typeof Chart === 'undefined' || !canvas.getContext) return;
    if (_dashInspTrendChart) { _dashInspTrendChart.destroy(); _dashInspTrendChart = null; }

    const clLow = String(clusterFilter || 'all').toLowerCase();
    const matchCl = row => clLow === 'all' || _normCluster(row.cluster).toLowerCase() === clLow;
    const histAch = (state.inspeksiHistory || []).filter(h => h && matchCl(h) && String(h.status_final || '').toUpperCase() === 'ACHIEVED');
    const picaAll = (state.inspeksiPica || []).filter(p => p && matchCl(p));

    const buckets = [];
    const curRange = _getWeekRange(refDateStr || _todayStr());

    if (trendMode === 'weekly') {
      for (let off = -7; off <= 0; off++) {
        const ws = _addDays(curRange.startDate, off * 7);
        const we = _addDays(ws, 6);
        buckets.push({ label: _getWeekLabel(ws), start: ws, end: we });
      }
    } else if (trendMode === 'monthly') {
      const endDate = new Date(`${curRange.endDate}T12:00:00`);
      const mShort = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
      for (let off = -5; off <= 0; off++) {
        const d = new Date(endDate.getFullYear(), endDate.getMonth() + off, 1);
        const y = d.getFullYear();
        const m = d.getMonth();
        const start = `${y}-${String(m + 1).padStart(2, '0')}-01`;
        const lastDay = new Date(y, m + 1, 0).getDate();
        const end = `${y}-${String(m + 1).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
        buckets.push({ label: `${mShort[m]} ${String(y).slice(-2)}`, start, end });
      }
    } else {
      const dayShort = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
      for (let i = 0; i < 7; i++) {
        const ds = _addDays(curRange.startDate, i);
        const p = ds.split('-');
        buckets.push({ label: `${dayShort[i]} ${p[2]}/${p[1]}`, start: ds, end: ds });
      }
    }

    const inspSeries = [];
    const temuanSeries = [];
    const closeSeries = [];

    buckets.forEach(b => {
      const inspCnt = histAch.filter(h => _inDateRange(h.tanggal_eksekusi, b.start, b.end)).length;
      let temCnt = 0;
      let clsCnt = 0;

      picaAll.forEach(p => {
        const items = Array.isArray(p.temuan_items) ? p.temuan_items : [];
        const baseTglMatch = _inDateRange(p.tanggal, b.start, b.end);
        const closeDate = String(p.closed_at || p.tanggal || '').split('T')[0];
        const closeMatch = String(p.status || '').toLowerCase() === 'close' && _inDateRange(closeDate, b.start, b.end);

        if (items.length > 0) {
          items.forEach(it => {
            if (baseTglMatch) temCnt += 1;
            if (Array.isArray(it.repeat_logs)) {
              it.repeat_logs.forEach(lg => {
                if (_inDateRange(lg?.tanggal, b.start, b.end)) temCnt += 1;
              });
            }
            if (closeMatch) clsCnt += Math.max(1, Number(it.repeat_count || 1));
          });
        } else {
          const tc = Math.max(1, Number(p.temuan_count || 1));
          if (baseTglMatch) temCnt += tc;
          if (closeMatch) clsCnt += tc;
        }
      });

      inspSeries.push(inspCnt);
      temuanSeries.push(temCnt);
      closeSeries.push(clsCnt);
    });

    _dashInspTrendChart = new Chart(canvas.getContext('2d'), {
      type: 'line',
      data: {
        labels: buckets.map(b => b.label),
        datasets: [
          {
            label: 'Inspeksi Unit',
            data: inspSeries,
            borderColor: '#2563EB',
            backgroundColor: 'rgba(37, 99, 235, 0.12)',
            borderWidth: 2.5,
            pointRadius: 3.5,
            pointBackgroundColor: '#2563EB',
            tension: 0.32
          },
          {
            label: 'Temuan',
            data: temuanSeries,
            borderColor: '#EF4444',
            backgroundColor: 'rgba(239, 68, 68, 0.12)',
            borderWidth: 2.5,
            pointRadius: 3.5,
            pointBackgroundColor: '#EF4444',
            tension: 0.32
          },
          {
            label: 'Temuan Close',
            data: closeSeries,
            borderColor: '#10B981',
            backgroundColor: 'rgba(16, 185, 129, 0.12)',
            borderWidth: 2.5,
            pointRadius: 3.5,
            pointBackgroundColor: '#10B981',
            tension: 0.32
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 250 },
        plugins: {
          legend: { display: false },
          tooltip: { mode: 'index', intersect: false }
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { font: { size: 10, weight: '600' }, color: '#64748B' }
          },
          y: {
            beginAtZero: true,
            ticks: { precision: 0, font: { size: 10, weight: '600' }, color: '#64748B' },
            grid: { color: '#F1F5F9' }
          }
        }
      }
    });
  }

  function _renderDashInspParetoChartAndTable(weekPicas, paretoMode) {
    const entries = _collectPicaFindingsEntries(weekPicas);
    const groups = new Map();

    entries.forEach(e => {
      const key = (paretoMode === 'unit') ? e.unit : e.point;
      if (!groups.has(key)) {
        groups.set(key, { label: key, temuan: 0, closed: 0, proses: 0, open: 0 });
      }
      const g = groups.get(key);
      g.temuan += e.count;
      if (e.status === 'close') g.closed += e.count;
      else if (e.status === 'proses') g.proses += e.count;
      else g.open += e.count;
    });

    const sorted = Array.from(groups.values()).sort((a, b) => b.temuan - a.temuan || a.label.localeCompare(b.label));
    const grandTotal = sorted.reduce((sum, r) => sum + r.temuan, 0);
    let running = 0;
    sorted.forEach(r => {
      running += r.temuan;
      r.pencapaianPct = r.temuan > 0 ? Math.round((r.closed / r.temuan) * 100) : 0;
      r.kumulatifPct = grandTotal > 0 ? Math.round((running / grandTotal) * 100) : 0;
    });

    // Render Chart Pareto (Bar + Garis Kumulatif %)
    const canvas = document.getElementById('chart-dash-insp-pareto');
    if (canvas && typeof Chart !== 'undefined' && canvas.getContext) {
      if (_dashInspParetoChart) { _dashInspParetoChart.destroy(); _dashInspParetoChart = null; }
      _dashInspParetoChart = new Chart(canvas.getContext('2d'), {
        data: {
          labels: sorted.length > 0 ? sorted.map(r => r.label) : ['Belum Ada Temuan'],
          datasets: [
            {
              type: 'bar',
              label: 'Jumlah Temuan',
              data: sorted.length > 0 ? sorted.map(r => r.temuan) : [0],
              backgroundColor: '#EF4444',
              borderRadius: 6,
              maxBarThickness: 36,
              yAxisID: 'y'
            },
            {
              type: 'line',
              label: 'Kumulatif (%)',
              data: sorted.length > 0 ? sorted.map(r => r.kumulatifPct) : [0],
              borderColor: '#F59E0B',
              backgroundColor: '#F59E0B',
              borderWidth: 2.5,
              pointRadius: 4,
              tension: 0.2,
              yAxisID: 'y1'
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          animation: { duration: 250 },
          plugins: {
            legend: { position: 'top', labels: { boxWidth: 12, font: { size: 11, weight: '700' } } },
            tooltip: { mode: 'index', intersect: false }
          },
          scales: {
            x: { grid: { display: false }, ticks: { font: { size: 10, weight: '700' }, color: '#334155' } },
            y: {
              type: 'linear',
              position: 'left',
              beginAtZero: true,
              ticks: { precision: 0, font: { size: 10, weight: '600' }, color: '#64748B' },
              grid: { color: '#F1F5F9' }
            },
            y1: {
              type: 'linear',
              position: 'right',
              min: 0,
              max: 100,
              ticks: { callback: v => `${v}%`, font: { size: 10, weight: '600' }, color: '#D97706' },
              grid: { drawOnChartArea: false }
            }
          }
        }
      });
    }

    // Render Tabel Pareto (Persis Foto ke-3)
    const tableEl = document.getElementById('dash-insp-pareto-table');
    if (!tableEl) return;
    const colLabel = (paretoMode === 'unit') ? 'Unit' : 'Point';
    if (sorted.length === 0) {
      tableEl.innerHTML = '<div class="py-6 text-center text-xs text-slate-400 italic border border-slate-200/80 rounded-xl">Belum ada temuan inspeksi pada periode ini.</div>';
      return;
    }

    tableEl.innerHTML = `
      <div class="rounded-xl border border-slate-200/80 overflow-hidden">
        <table class="w-full text-left text-xs">
          <thead class="bg-slate-50/90 text-slate-500 font-bold border-b border-slate-200/80">
            <tr>
              <th class="py-2.5 px-3">${colLabel}</th>
              <th class="py-2.5 px-3 text-right">Temuan</th>
              <th class="py-2.5 px-3 text-right">Closed</th>
              <th class="py-2.5 px-3 text-right">Proses</th>
              <th class="py-2.5 px-3 text-right">Open</th>
              <th class="py-2.5 px-3 text-right">Pencapaian</th>
              <th class="py-2.5 px-3 text-right">Kumulatif</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100 text-slate-800 font-medium">
            ${sorted.map(r => `
              <tr class="hover:bg-slate-50/70 transition">
                <td class="py-2.5 px-3 font-semibold text-slate-800">${_esc(r.label)}</td>
                <td class="py-2.5 px-3 text-right font-bold">${r.temuan}</td>
                <td class="py-2.5 px-3 text-right">${r.closed}</td>
                <td class="py-2.5 px-3 text-right">${r.proses}</td>
                <td class="py-2.5 px-3 text-right">${r.open}</td>
                <td class="py-2.5 px-3">
                  <div class="flex items-center justify-end gap-2">
                    <div class="w-16 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                      <div class="h-full rounded-full ${r.pencapaianPct >= 80 ? 'bg-emerald-500' : (r.pencapaianPct >= 40 ? 'bg-amber-500' : 'bg-rose-500')}" style="width:${r.pencapaianPct}%"></div>
                    </div>
                    <span class="font-bold text-slate-700 w-8 text-right">${r.pencapaianPct}%</span>
                  </div>
                </td>
                <td class="py-2.5 px-3 text-right font-bold text-slate-700">${r.kumulatifPct}%</td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>`;
  }

  function renderInspeksiDashboard() {
    const f = _ensureDashInspeksiFilter();
    const effectiveStart = _populateDashInspeksiWeekSelect(f.date);
    if (effectiveStart) f.date = effectiveStart;
    const cEl = document.getElementById('dash-insp-filter-cluster');
    if (cEl && cEl.value !== f.cluster) cEl.value = f.cluster;

    const { range, wNum, rangeText } = _formatDashInspeksiWeekParts(f.date || _todayStr());
    const badgeEl = document.getElementById('dash-insp-week-badge');
    if (badgeEl) {
      badgeEl.textContent = `Week ${wNum} • ${rangeText}`;
    }

    const clLow = String(f.cluster || 'all').toLowerCase();
    const matchCluster = row => clLow === 'all' || _normCluster(row.cluster).toLowerCase() === clLow;

    const weekSchedules = (state.inspeksiSchedules || []).filter(s => {
      if (!s || !matchCluster(s)) return false;
      const ws = String(s.week_start || '').split('T')[0];
      return (ws && ws === range.startDate) || _inDateRange(s.tanggal, range.startDate, range.endDate);
    });
    const weekHistories = (state.inspeksiHistory || []).filter(h => {
      if (!h || !matchCluster(h)) return false;
      const ws = String(h.week_start || '').split('T')[0];
      return (ws && ws === range.startDate) || _inDateRange(h.tanggal_eksekusi, range.startDate, range.endDate);
    });
    const weekPicas = (state.inspeksiPica || []).filter(p => {
      if (!p || !matchCluster(p)) return false;
      if (_inDateRange(p.tanggal, range.startDate, range.endDate)) return true;
      if (String(p.status || 'open').toLowerCase() === 'open') {
        const items = Array.isArray(p.temuan_items) ? p.temuan_items : [];
        return items.some(it => Array.isArray(it.repeat_logs) && it.repeat_logs.some(l => _inDateRange(l?.tanggal, range.startDate, range.endDate)));
      }
      return false;
    });

    // Hitung KPI
    const schedAch = weekSchedules.filter(s => String(s.status || '').toLowerCase() === 'ach').length;
    const schedNonAch = weekSchedules.filter(s => String(s.status || '').toLowerCase() === 'non_ach').length;
    const schedPending = weekSchedules.filter(s => !s.status || String(s.status || '').toLowerCase() === 'scheduled').length;
    const histAch = weekHistories.filter(h => String(h.status_final || '').toUpperCase() === 'ACHIEVED').length;
    const histNonAch = weekHistories.filter(h => String(h.status_final || '').toUpperCase() === 'NON_ACH').length;

    const totalAch = Math.max(schedAch, histAch);
    const totalNonAch = Math.max(schedNonAch, histNonAch);
    const totalJob = Math.max(weekSchedules.length, totalAch + totalNonAch);
    const achPctNum = totalJob > 0 ? Math.round((totalAch / totalJob) * 100) : 0;
    const nonAchPctNum = totalJob > 0 ? Math.round((totalNonAch / totalJob) * 100) : 0;

    const picaEntries = _collectPicaFindingsEntries(weekPicas);
    const totalTemuan = picaEntries.reduce((sum, e) => sum + e.count, 0);
    const totalClosed = picaEntries.filter(e => e.status === 'close').reduce((sum, e) => sum + e.count, 0);
    const totalOpen = picaEntries.filter(e => e.status !== 'close').reduce((sum, e) => sum + e.count, 0);
    const closedPctNum = totalTemuan > 0 ? Math.round((totalClosed / totalTemuan) * 100) : 0;

    const setT = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = String(v); };
    setT('dash-insp-kpi-total', totalJob);
    setT('dash-insp-kpi-total-sub', `${getEligibleCoalUnitsForInspeksi().filter(u => clLow === 'all' || _normCluster(u.cluster).toLowerCase() === clLow).length} Unit Coal`);
    setT('dash-insp-kpi-ach', totalAch);
    setT('dash-insp-kpi-ach-pct', `${achPctNum}%`);
    setT('dash-insp-kpi-nonach', totalNonAch);
    setT('dash-insp-kpi-nonach-pct', `${nonAchPctNum}%`);
    setT('dash-insp-kpi-pending-sub', `${schedPending} Terjadwal`);
    setT('dash-insp-kpi-temuan', totalTemuan);
    setT('dash-insp-kpi-temuan-open-sub', `${totalOpen} Open`);
    setT('dash-insp-kpi-closed', totalClosed);
    setT('dash-insp-kpi-closed-pct', `${closedPctNum}% Close`);

    // Diagram Batang Unit Coal (Foto ke-2)
    const eligibleUnits = getEligibleCoalUnitsForInspeksi().filter(u => clLow === 'all' || _normCluster(u.cluster).toLowerCase() === clLow);
    const unitMap = new Map();
    eligibleUnits.forEach(u => unitMap.set(u.noLambung, { noLambung: u.noLambung, total: 0, ach: 0 }));
    weekSchedules.forEach(s => {
      const no = String(s.no_lambung || '').trim().toUpperCase();
      if (!no) return;
      if (!unitMap.has(no)) unitMap.set(no, { noLambung: no, total: 0, ach: 0 });
      const u = unitMap.get(no);
      u.total += 1;
      if (String(s.status || '').toLowerCase() === 'ach') u.ach += 1;
    });
    weekHistories.forEach(h => {
      const no = String(h.no_lambung || '').trim().toUpperCase();
      if (!no) return;
      if (!unitMap.has(no)) unitMap.set(no, { noLambung: no, total: 0, ach: 0 });
      const u = unitMap.get(no);
      if (u.total === 0) u.total = 1;
      if (String(h.status_final || '').toUpperCase() === 'ACHIEVED' && u.ach === 0) u.ach = 1;
    });
    const unitRows = Array.from(unitMap.values()).sort((a, b) => a.noLambung.localeCompare(b.noLambung, 'en', { numeric: true })).map(u => {
      const pct = u.total > 0 ? Math.min(100, Math.round((u.ach / u.total) * 100)) : 0;
      const statusText = u.ach > 0 ? 'Selesai (ACH)' : (u.total > 0 ? 'Belum Selesai' : 'Belum Dijadwalkan');
      return { ...u, pct, statusText };
    });

    const achRateStr = totalJob > 0 ? ((totalAch / totalJob) * 100).toFixed(1) : '0.0';
    const rateEl = document.getElementById('dash-insp-unit-ach-rate');
    const rateBadgeEl = document.getElementById('dash-insp-unit-ach-badge');
    const isTargetMet = Number(achRateStr) >= 95;
    if (rateEl) {
      rateEl.textContent = `${achRateStr}%`;
      rateEl.className = `text-xl font-black ${isTargetMet ? 'text-emerald-700' : 'text-rose-600'}`;
    }
    if (rateBadgeEl) {
      rateBadgeEl.textContent = isTargetMet ? 'Tercapai (>=95%)' : 'Di Bawah Target (<95%)';
      rateBadgeEl.className = isTargetMet
        ? 'px-2 py-0.5 rounded-lg text-[10.5px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200'
        : 'px-2 py-0.5 rounded-lg text-[10.5px] font-bold bg-rose-50 text-rose-700 border border-rose-200';
    }
    _renderDashInspUnitsChart(unitRows);

    // Kepatuhan GL (%)
    const glMap = new Map();
    getAvailableGlUsers().forEach(g => {
      const nm = String(g.nama || '').trim().toUpperCase();
      if (nm) glMap.set(nm, { nama: g.nama, total: 0, ach: 0 });
    });
    const seenSchedKeys = new Set();
    weekSchedules.forEach(s => {
      const gl = String(s.gl_name || '').trim();
      if (!gl) return;
      const key = gl.toUpperCase();
      if (!glMap.has(key)) glMap.set(key, { nama: gl, total: 0, ach: 0 });
      const row = glMap.get(key);
      row.total += 1;
      if (String(s.status || '').toLowerCase() === 'ach') row.ach += 1;
      seenSchedKeys.add(`${key}|${String(s.no_lambung || '').toUpperCase()}`);
    });
    weekHistories.forEach(h => {
      const gl = String(h.gl_name || '').trim();
      if (!gl) return;
      const key = gl.toUpperCase();
      const uk = `${key}|${String(h.no_lambung || '').toUpperCase()}`;
      if (seenSchedKeys.has(uk)) return;
      if (!glMap.has(key)) glMap.set(key, { nama: gl, total: 0, ach: 0 });
      const row = glMap.get(key);
      row.total += 1;
      if (String(h.status_final || '').toUpperCase() === 'ACHIEVED') row.ach += 1;
    });

    const glList = Array.from(glMap.values()).map(g => ({
      ...g,
      pct: g.total > 0 ? Math.round((g.ach / g.total) * 100) : 0
    })).sort((a, b) => {
      if ((a.total > 0) !== (b.total > 0)) return a.total > 0 ? -1 : 1;
      if (b.pct !== a.pct) return b.pct - a.pct;
      if (b.ach !== a.ach) return b.ach - a.ach;
      return a.nama.localeCompare(b.nama);
    });

    const glEl = document.getElementById('dash-insp-gl-compliance-list');
    if (glEl) {
      if (glList.length === 0) {
        glEl.innerHTML = '<div class="py-8 text-center text-xs text-slate-400 italic">Belum ada data GL.</div>';
      } else {
        glEl.innerHTML = glList.map((g, idx) => {
          const badgeCls = g.total === 0
            ? 'bg-slate-100 text-slate-500 border-slate-200'
            : (g.pct >= 95 ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : (g.pct >= 50 ? 'bg-amber-50 text-amber-800 border-amber-200' : 'bg-rose-50 text-rose-700 border-rose-200'));
          const barCls = g.pct >= 95 ? 'bg-emerald-500' : (g.pct >= 50 ? 'bg-amber-500' : 'bg-rose-500');
          return `
            <div class="p-2.5 rounded-xl border border-slate-100 bg-slate-50/70 space-y-1.5">
              <div class="flex items-center justify-between gap-2 text-xs">
                <div class="flex items-center gap-1.5 min-w-0">
                  <span class="text-[10px] font-mono font-bold text-slate-400">#${idx + 1}</span>
                  <span class="font-extrabold text-slate-800 truncate">${_esc(g.nama)}</span>
                </div>
                <div class="flex items-center gap-1.5 shrink-0">
                  <span class="text-[10.5px] font-bold text-slate-500">${g.ach}/${g.total} Job</span>
                  <span class="px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${badgeCls}">${g.pct}%</span>
                </div>
              </div>
              <div class="w-full h-1.5 rounded-full bg-slate-200/80 overflow-hidden">
                <div class="h-full rounded-full ${g.total > 0 ? barCls : 'bg-slate-300'}" style="width:${g.pct}%"></div>
              </div>
            </div>`;
        }).join('');
      }
    }

    // Trend Chart (Daily / Weekly / Monthly) & Pareto Chart + Table
    _renderDashInspTrendChart(f.date, f.cluster, f.trendMode);
    _renderDashInspParetoChartAndTable(weekPicas, f.paretoMode);
  }
  window.renderInspeksiDashboard = renderInspeksiDashboard;

  function renderInspeksiTabByKey(tabKey) {
    loadInspeksiLocalCache();
    if (tabKey === 'inspeksi') renderInspeksiScheduleTable();
    else if (tabKey === 'riwayat-inspeksi') renderRiwayatInspeksiTable();
    else if (tabKey === 'pica-inspeksi') renderPicaInspeksiTable();
    else if (tabKey === 'dashboard' && state.activeDashboardSubtab === 'inspeksi') renderInspeksiDashboard();
  }
  window.renderInspeksiTabByKey = renderInspeksiTabByKey;

  function onNavigateInspeksiTab(tabKey) {
    _syncInspeksiAdminVisibility();
    renderInspeksiTabByKey(tabKey);
    loadInspeksiDataFromSupabase(false).then(changed => {
      if (changed && state.activeTab === tabKey) {
        renderInspeksiTabByKey(tabKey);
      }
    });
  }
  window.onNavigateInspeksiTab = onNavigateInspeksiTab;

  // Muat cache lokal saat boot agar instan saat tab dibuka
  loadInspeksiLocalCache();
})();
