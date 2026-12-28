// ========================================================================
// ORDER LAPANGAN, MASTER UNITS, MASTER ACCOUNTS & SIMULASI CONTROLLERS
// ========================================================================
/**
 * Mengambil lookup komprehensif seluruh Unit Produksi dari Data Master, safeStorage, dan Schedule aktif
 */
function getAllMasterUnitsComprehensive() {
  const unitMap = new Map();

  // 1. Ambil dari memory state.masterUnits
  let sourceUnits = [];
  if (Array.isArray(state.masterUnits) && state.masterUnits.length > 0) {
    sourceUnits = state.masterUnits;
  } else {
    try {
      const saved = safeStorage.getItem('SE_MASTER_UNITS');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          sourceUnits = parsed;
          state.masterUnits = parsed;
        }
      }
    } catch (e) { }
    if (sourceUnits.length === 0 && Array.isArray(DEFAULT_MASTER_UNITS)) {
      sourceUnits = DEFAULT_MASTER_UNITS;
    }
  }

  // 2. Masukkan seluruh unit dari data master terlebih dahulu (prioritas utama)
  sourceUnits.forEach(u => {
    const lb = (u.lambung || u.no_lambung || u.unit || '').trim();
    if (!lb) return;
    const key = lb.toUpperCase();
    unitMap.set(key, {
      id: u.id || ('UNIT-' + lb),
      lambung: lb,
      type: u.type || u.type_model || u.typeUnit || '',
      kategori: u.kategori || 'coal',
      cluster: u.cluster || 'Selatan',
      lokasi: (u.lokasi && u.lokasi !== '-') ? u.lokasi : '',
      statusAktif: u.statusAktif !== false
    });
  });

  // 3. Fallback: masukkan juga unit yang tercantum di antrean schedule aktif jika belum ada di master
  const appendFromJobPool = (jobs) => {
    if (!Array.isArray(jobs)) return;
    jobs.forEach(j => {
      const lb = (j.noLambung || j.lambung || '').trim();
      if (!lb) return;
      const key = lb.toUpperCase();
      if (!unitMap.has(key)) {
        unitMap.set(key, {
          id: 'UNIT-' + lb,
          lambung: lb,
          type: j.typeUnit || j.type || '',
          kategori: j.kategori || 'coal',
          cluster: j.cluster || 'Selatan',
          lokasi: (j.lokasi && j.lokasi !== '-') ? j.lokasi : '',
          statusAktif: true
        });
      } else {
        // Lengkapi data lokasi/cluster jika di master masih kosong
        const existing = unitMap.get(key);
        if (!existing.lokasi && j.lokasi && j.lokasi !== '-') existing.lokasi = j.lokasi;
        if (!existing.cluster && j.cluster) existing.cluster = j.cluster;
        if (!existing.type && (j.typeUnit || j.type)) existing.type = j.typeUnit || j.type;
      }
    });
  };
  if (state.lubetruckState?.jobs) appendFromJobPool(state.lubetruckState.jobs);
  if (state.watertruckState?.jobs) appendFromJobPool(state.watertruckState.jobs);
  if (state.unscheduledLtJobs) appendFromJobPool(state.unscheduledLtJobs);
  if (state.unscheduledWtJobs) appendFromJobPool(state.unscheduledWtJobs);

  return Array.from(unitMap.values());
}
window.getAllMasterUnitsComprehensive = getAllMasterUnitsComprehensive;

/**
 * Populasi datalist unit produksi pada Form Permintaan Lapangan (Order)
 * Selalu sinkron dengan Data Master terbaru, diurutkan alfabetis A-Z
 */
function populateOrderUnitsDatalist() {
  const dl = document.getElementById('order-units-datalist');
  if (!dl) return;

  const units = getAllMasterUnitsComprehensive().sort((a, b) =>
    a.lambung.localeCompare(b.lambung, undefined, { numeric: true, sensitivity: 'base' })
  );

  dl.innerHTML = units.map(u => {
    const lb = u.lambung;
    const tp = u.type ? ` (${u.type})` : '';
    const cl = u.cluster ? ` • ${typeof formatClusterLabel === 'function' ? formatClusterLabel(u.cluster) : u.cluster}` : '';
    const loc = u.lokasi ? ` • ${u.lokasi}` : '';
    return `<option value="${lb}">${lb}${tp}${cl}${loc}</option>`;
  }).join('');
}
window.populateOrderUnitsDatalist = populateOrderUnitsDatalist;

/**
 * Otomatis isi Cluster dan Lokasi Pit saat memilih/mengetik unit produksi (tetap bisa diedit/diketik manual jika tidak sesuai)
 */
function triggerAutoFillForOrder(val) {
  if (!val) return;
  const rawVal = String(val).trim();
  if (!rawVal) return;

  const units = getAllMasterUnitsComprehensive();
  let matchedUnit = null;

  // 1. Coba exact match nomor lambung
  const upper = rawVal.toUpperCase();
  matchedUnit = units.find(u => (u.lambung || '').toUpperCase() === upper);

  // 2. Jika input berisi teks panjang dari datalist (contoh: "DZ155 (D155A-6) • KGU Selatan • BALANAI")
  if (!matchedUnit) {
    const token = upper.split(/[\s(•\-]/)[0].trim();
    if (token) {
      matchedUnit = units.find(u => (u.lambung || '').toUpperCase() === token);
    }
  }

  // 3. Cek apakah ada nomor lambung yang match di awal string
  if (!matchedUnit) {
    matchedUnit = units.find(u => {
      const lb = (u.lambung || '').toUpperCase();
      return lb && upper.startsWith(lb);
    });
  }

  if (!matchedUnit) return;

  // Rapikan input nomor lambung jika sebelumnya berisi teks panjang
  const lambungInp = document.getElementById('order-no-lambung');
  if (lambungInp && lambungInp.value !== matchedUnit.lambung) {
    lambungInp.value = matchedUnit.lambung;
  }

  // 1. Lokasi Pit otomatis terisi dari Master Unit (tetap bebas diedit manual jika berbeda)
  const lokasiInp = document.getElementById('order-lokasi');
  if (lokasiInp && matchedUnit.lokasi && matchedUnit.lokasi !== '-') {
    lokasiInp.value = matchedUnit.lokasi;
  }

  // 2. Cluster otomatis terisi dari Master Unit (tetap bebas diedit / dipilih manual jika berbeda)
  const clusterEl = document.getElementById('order-cluster');
  if (clusterEl && matchedUnit.cluster) {
    const clusterLabel = typeof formatClusterLabel === 'function' ? formatClusterLabel(matchedUnit.cluster) : matchedUnit.cluster;
    if (clusterEl.tagName === 'SELECT') {
      const rawCluster = String(matchedUnit.cluster).trim();
      const cleanCluster = rawCluster.replace(/^KGU\s+/i, '').trim().toLowerCase();
      let matched = false;
      for (let i = 0; i < clusterEl.options.length; i++) {
        const optVal = clusterEl.options[i].value.toLowerCase();
        const optText = clusterEl.options[i].text.toLowerCase();
        if (optVal === cleanCluster || optVal === rawCluster.toLowerCase() || optText.includes(cleanCluster)) {
          clusterEl.selectedIndex = i;
          matched = true;
          break;
        }
      }
      if (!matched) {
        const newOpt = new Option(clusterLabel, matchedUnit.cluster, true, true);
        clusterEl.add(newOpt);
      }
    } else {
      // Input text dengan datalist (bisa diketik manual)
      clusterEl.value = clusterLabel;
    }
  }
}
window.triggerAutoFillForOrder = triggerAutoFillForOrder;

function resetOrderForm() {
  const fields = ['order-nama-pemesan', 'order-no-lambung', 'order-lokasi', 'order-deskripsi'];
  fields.forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });
  const tglEl = document.getElementById('order-tanggal');
  if (tglEl) tglEl.value = (typeof getEffectiveTodayString === 'function') ? getEffectiveTodayString() : new Date().toISOString().split('T')[0];
  const jamEl = document.getElementById('order-jam');
  if (jamEl) jamEl.value = '';
  const ltRadio = document.querySelector('input[name="order-tipe-service"][value="lubetruck"]');
  if (ltRadio) {
    ltRadio.checked = true;
    if (typeof handleOrderServiceTypeChange === 'function') handleOrderServiceTypeChange('lubetruck');
  }
}
window.resetOrderForm = resetOrderForm;

async function handleOrderSubmit(event) {
  if (event) event.preventDefault();
  const nama = document.getElementById('order-nama-pemesan')?.value?.trim();
  const lambung = document.getElementById('order-no-lambung')?.value?.trim().toUpperCase();
  const cluster = document.getElementById('order-cluster')?.value || 'Selatan';
  const lokasi = document.getElementById('order-lokasi')?.value?.trim().toUpperCase();
  const tanggal = document.getElementById('order-tanggal')?.value || getEffectiveTodayString();
  const jam = document.getElementById('order-jam')?.value || '08:00';
  const serviceType = document.querySelector('input[name="order-tipe-service"]:checked')?.value || 'lubetruck';
  const keadaan = document.getElementById('order-keadaan-unit')?.value || 'ADD';
  const deskripsi = document.getElementById('order-deskripsi')?.value?.trim() || '';

  if (!lambung || !lokasi) {
    showToast('Nomor lambung dan lokasi pit wajib diisi!', 'warning');
    return;
  }
  if (!deskripsi) {
    showToast('Deskripsi pekerjaan wajib diisi!', 'warning');
    return;
  }

  const orderRole = state.currentUser ? state.currentUser.role : 'user';
  const orderNrp = state.currentUser ? state.currentUser.nrp : '';
  const orderNama = nama || (state.currentUser ? state.currentUser.nama : 'Pemohon Lapangan');

  // ID Baku Unik Job Request: LT/WT-{DDMMYYYY}-REQ-{SHIFT}-{NO_LAMBUNG}
  // Contoh: LT-24102026-REQ-1-E250 (atau WT-24102026-REQ-1-E250)
  // Jika di hari & shift yang sama ada 2 kali order untuk unit tersebut: LT-24102026-REQ-1-E250-02
  const isWtService = (serviceType === 'watertruck');
  const prefix = isWtService ? 'WT' : 'LT';
  const datePart = (typeof formatDateToDDMMYYYY === 'function') ? formatDateToDDMMYYYY(tanggal) : '24102026';
  const shiftPart = (typeof getEffectiveShift === 'function') ? getEffectiveShift(jam) : (parseInt(state.currentShift || 1, 10) || 1);
  const cleanLambung = String(lambung).trim().toUpperCase().replace(/[^A-Z0-9]/g, '') || 'UNIT';
  const baseReqId = `${prefix}-${datePart}-REQ-${shiftPart}-${cleanLambung}`;

  // Kumpulkan data antrean aktif & riwayat selesai untuk mendeteksi sequence order unit tersebut di hari & shift ini
  const checkPool = [
    ...(isWtService ? (state.unscheduledWtJobs || []) : (state.unscheduledLtJobs || [])),
    ...(state.jobHistory || []),
    ...(window.globalDataCache?.jobs ? Array.from(window.globalDataCache.jobs.values()) : [])
  ];

  let maxSeq = 0;
  let hasBaseOrder = false;
  checkPool.forEach(j => {
    const jId = String(j.id || j.job_id || j.noId || '').toUpperCase();
    if (jId === baseReqId || jId.startsWith(`${baseReqId}-`)) {
      hasBaseOrder = true;
      const mSeq = jId.match(new RegExp(`^${baseReqId}-(\\d{2})(?:-\\d+)?$`));
      if (mSeq) {
        const num = parseInt(mSeq[1], 10);
        if (!isNaN(num) && num > maxSeq) maxSeq = num;
      }
    }
  });

  let finalOrderId = baseReqId;
  let orderSequence = 1;
  if (hasBaseOrder) {
    orderSequence = (maxSeq >= 1 ? maxSeq : 1) + 1;
    finalOrderId = `${baseReqId}-${String(orderSequence).padStart(2, '0')}`;
  }

  const newOrder = {
    id: finalOrderId,
    job_id: finalOrderId,
    noId: finalOrderId,
    no_id: finalOrderId,
    kodeOrder: finalOrderId,
    kode_order: finalOrderId,
    orderSequence: orderSequence,
    tanggal,
    waktu: jam,
    serviceType,
    targetType: isWtService ? 'WT' : 'LT',
    job_type: isWtService ? 'unsch_wt' : 'unsch_lt',
    cat: 'unscheduled',
    shift: shiftPart,
    cluster,
    kondisi: keadaan,
    typeUnit: getUnitTypeFromMaster(lambung, 'HAUL TRUCK'),
    noLambung: lambung,
    lokasi,
    deskripsi,
    keterangan: deskripsi,
    namaPemesan: orderNama,
    pemesan: orderNama,
    createdBy: orderRole,
    createdByNrp: orderNrp,
    createdByRole: orderRole,
    ltUnit: '-',
    wtUnit: '-',
    opt: '-',
    mp1: '-',
    mp2: '-',
    hmUnit: '-',
    jamStart: '',
    jamEnd: '',
    fotos: [],
    status: 'unscheduled',
    isPending: false
  };

  if (serviceType === 'watertruck') {
    state.unscheduledWtJobs.unshift(newOrder);
  } else {
    state.unscheduledLtJobs.unshift(newOrder);
  }

  if (window.globalDataCache) {
    if (window.globalDataCache.orderRequests) window.globalDataCache.orderRequests.set(finalOrderId, newOrder);
    if (window.globalDataCache.jobs) window.globalDataCache.jobs.set(finalOrderId, newOrder);
  }

  // Pastikan unit produksi dari order tercatat di Populasi Unit
  if (typeof registerOrUpdateMasterUnit === 'function' && lambung) {
    registerOrUpdateMasterUnit({
      lambung: lambung,
      type: getUnitTypeFromMaster(lambung, 'HAUL TRUCK'),
      cluster: cluster,
      lokasi: lokasi
    });
  }

  // Reset form
  if (document.getElementById('order-nama-pemesan')) document.getElementById('order-nama-pemesan').value = '';
  if (document.getElementById('order-no-lambung')) document.getElementById('order-no-lambung').value = '';
  if (document.getElementById('order-cluster')) document.getElementById('order-cluster').value = '';
  if (document.getElementById('order-lokasi')) document.getElementById('order-lokasi').value = '';
  if (document.getElementById('order-deskripsi')) document.getElementById('order-deskripsi').value = '';

  // Update state lokal in-memory (tanpa residu cache localStorage)
  saveDatabaseSync();

  // SINKRONISASI SENTRAL: Simpan langsung ke Supabase (jobs_lt / jobs_wt)
  if (state.supabaseClient && typeof syncJobToSupabase === 'function') {
    try {
      await syncJobToSupabase(newOrder, true);
    } catch (errSync) {
      console.warn('[handleOrderSubmit Sync Error]', errSync);
    }
  }

  showToast(`Permintaan order unit ${lambung} berhasil dikirim!`, 'success');

  // Arahkan ke tab Job Request & pastikan subtab terpilih sesuai tipe service
  state.adminJobReqSubtab = (serviceType === 'watertruck') ? 'WT' : 'LT';
  navigateTab('job-requests');
  if (typeof renderAdminJobRequests === 'function') {
    renderAdminJobRequests();
  }
}

// ========================================================================
// CONTROLLER ORDER LAPANGAN & FORM PENYELESAIAN JOB (BANTU MP KHUSUS ADMIN)
// ========================================================================

let currentOrderSubtab = 'direct';

function initOrderSubtabView() {
  const switcherWrapper = document.getElementById('order-tab-switcher-wrapper');
  const formPane = document.getElementById('order-subpane-form');
  const directPane = document.getElementById('order-subpane-direct');
  const titleEl = document.getElementById('title-direct-completion');
  const lblLt = document.getElementById('label-direct-radio-lt');
  const lblWt = document.getElementById('label-direct-radio-wt');

  // Form Order Lapangan dihilangkan di semua akses; khusus Admin langsung tampil Penyelesaian Job
  if (switcherWrapper) switcherWrapper.classList.add('hidden');
  if (formPane) formPane.classList.add('hidden');
  currentOrderSubtab = 'direct';

  const userRole = String(state.currentUser?.role || '').toLowerCase();
  if (isAdminOrPlanner(userRole)) {
    if (directPane) directPane.classList.remove('hidden');
    if (lblLt) lblLt.classList.remove('hidden');
    if (lblWt) lblWt.classList.remove('hidden');
    if (titleEl) titleEl.textContent = 'Penyelesaian Job Lapangan';
    const curDirectSvc = document.querySelector('input[name="direct-tipe-service"]:checked')?.value || 'lubetruck';
    if (typeof handleDirectServiceTypeChange === 'function') handleDirectServiceTypeChange(curDirectSvc);
  } else {
    if (directPane) directPane.classList.add('hidden');
  }

  // Tanggal default diset ke hari ini jika belum terisi
  const tanggalEl = document.getElementById('direct-tanggal');
  if (tanggalEl && !tanggalEl.value) {
    tanggalEl.value = (typeof getEffectiveTodayString === 'function') ? getEffectiveTodayString() : new Date().toISOString().split('T')[0];
  }

  // Shift default diset ke shift aktif sistem jika belum dipilih
  const shiftEl = document.getElementById('direct-shift');
  if (shiftEl && !shiftEl.value) {
    shiftEl.value = String(state.currentShift || 1);
  }

  // Jam start & jam finish tetap kosong agar diisi manual oleh pengguna
  const jamStartEl = document.getElementById('direct-jam-start');
  const jamFinishEl = document.getElementById('direct-jam-finish');
  if (jamStartEl && !jamStartEl.value) jamStartEl.value = '';
  if (jamFinishEl && !jamFinishEl.value) jamFinishEl.value = '';

  populateDirectPersonnelDatalists();
  populateDirectArmadaOptions();
}
window.initOrderSubtabView = initOrderSubtabView;

function switchOrderSubtab(subtab) {
  // Form Order Lapangan sudah dihapus; selalu arahkan ke Penyelesaian Job (direct)
  currentOrderSubtab = 'direct';
  const formPane = document.getElementById('order-subpane-form');
  const directPane = document.getElementById('order-subpane-direct');
  const switcherWrapper = document.getElementById('order-tab-switcher-wrapper');
  if (switcherWrapper) switcherWrapper.classList.add('hidden');
  if (formPane) formPane.classList.add('hidden');
  if (directPane && isAdminOrPlanner()) {
    directPane.classList.remove('hidden');
    const curDirectSvc = document.querySelector('input[name="direct-tipe-service"]:checked')?.value || 'lubetruck';
    if (typeof handleDirectServiceTypeChange === 'function') handleDirectServiceTypeChange(curDirectSvc);
    populateDirectArmadaOptions();
    populateDirectPersonnelDatalists();
  }
}
window.switchOrderSubtab = switchOrderSubtab;

function handleOrderServiceTypeChange(svcType) {
  const isWt = (svcType === 'watertruck');
  const orderKeadaanSel = document.getElementById('order-keadaan-unit');
  if (orderKeadaanSel) {
    if (isWt) {
      orderKeadaanSel.innerHTML = `
        <option value="BREAKDOWN">Breakdown</option>
        <option value="SERVICE">Service / Maintenance</option>
        <option value="WASHING">Washing Request</option>
      `;
    } else {
      orderKeadaanSel.innerHTML = `
        <option value="BREAKDOWN">Breakdown</option>
        <option value="SERVICE">Service / Maintenance</option>
      `;
    }
  }
}
window.handleOrderServiceTypeChange = handleOrderServiceTypeChange;

function handleDirectServiceTypeChange(svcType) {
  const isWt = (svcType === 'watertruck');
  const statusSel = document.getElementById('direct-status');
  if (statusSel) {
    const prevVal = statusSel.value || '';
    if (isWt) {
      statusSel.innerHTML = `
        <option value="" selected disabled>-- Pilih Status --</option>
        <option value="SERVICE">SERVICE (Maintenance/PCR)</option>
        <option value="WASHING">WASHING REQUEST (Pencucian Unit)</option>
      `;
      if (prevVal === 'SERVICE' || prevVal === 'WASHING') statusSel.value = prevVal;
    } else {
      statusSel.innerHTML = `
        <option value="" selected disabled>-- Pilih Status --</option>
        <option value="BD_GREASING">BD (Greasing/Adjust Track)</option>
        <option value="BD_ADD_OIL">BD (Add Oil/Grease)</option>
        <option value="BD_AIR_CLEANER">BD (Clean Air Cleaner)</option>
        <option value="SERVICE">SERVICE (Maintenance/PCR)</option>
      `;
      if (['BD_GREASING', 'BD_ADD_OIL', 'BD_AIR_CLEANER', 'SERVICE'].includes(prevVal)) statusSel.value = prevVal;
    }
  }
  populateDirectArmadaOptions();
  populateDirectPersonnelDropdowns();
}
window.handleDirectServiceTypeChange = handleDirectServiceTypeChange;

function populateDirectPersonnelDropdowns(selectedOpt = '', selectedMp1 = '', selectedMp2 = '') {
  const svcType = document.querySelector('input[name="direct-tipe-service"]:checked')?.value || 'lubetruck';
  const isWt = (svcType === 'watertruck');

  // 1. Kumpulkan seluruh data nama Operator OPT dari Master Roster & Master Manpower
  const optNames = new Set();
  (state.masterRoster || []).filter(r => r.jenis === 'OPT' || r.tipe_karyawan === 'OPT').forEach(r => {
    if (r.nama && r.nama !== '-' && r.nama.trim() !== '') optNames.add(r.nama.trim().toUpperCase());
  });
  if (Array.isArray(state.masterManpower)) {
    state.masterManpower.forEach(m => {
      const nm = m.nama || m.name;
      const pos = (m.posisi || m.jabatan || m.role || '').toUpperCase();
      if (nm && nm !== '-' && !isDummyPersonnelName(nm) && (pos.includes('OPT') || pos.includes('OPERATOR'))) {
        optNames.add(nm.trim().toUpperCase());
      }
    });
  }
  if (selectedOpt && selectedOpt !== '-' && selectedOpt.trim() !== '') {
    optNames.add(selectedOpt.trim().toUpperCase());
  }
  const sortedOpt = Array.from(optNames).sort();

  const optSelect = document.getElementById('direct-opt-name');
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
  if (!window._searchablePersonnelData) window._searchablePersonnelData = {};
  window._searchablePersonnelData['direct-opt-name'] = [
    { value: '', label: '-- Pilih Operator (OPT) --' },
    ...sortedOpt.map(name => ({ value: name, label: name }))
  ];
  selectSearchableOption('direct-opt-name', selectedOpt || '');

  // 2. Kumpulkan seluruh data personil MP (Oilman / Washingman) dari Roster & Master Users
  const mpNames = new Set();
  const filterJenis = isWt ? 'WM' : 'OM';
  (state.masterRoster || []).filter(r => r.jenis === filterJenis || r.jenis === 'OM' || r.jenis === 'WM').forEach(r => {
    if (r.nama && r.nama !== '-' && r.nama.trim() !== '') mpNames.add(r.nama.trim().toUpperCase());
  });
  (state.masterUsers || []).filter(u => u.role === 'mp_lt' || u.role === 'mp_wt' || u.role === 'oilman' || u.role === 'washingman').forEach(u => {
    if (u.nama && u.nama !== '-' && u.nama.trim() !== '') mpNames.add(u.nama.trim().toUpperCase());
  });
  if (Array.isArray(state.masterManpower)) {
    state.masterManpower.forEach(m => {
      const nm = m.nama || m.name;
      const pos = (m.posisi || m.jabatan || m.role || '').toUpperCase();
      if (nm && nm !== '-' && !isDummyPersonnelName(nm) && !pos.includes('OPT') && !pos.includes('OPERATOR')) {
        mpNames.add(nm.trim().toUpperCase());
      }
    });
  }
  if (selectedMp1 && selectedMp1 !== '-' && selectedMp1.trim() !== '') mpNames.add(selectedMp1.trim().toUpperCase());
  if (selectedMp2 && selectedMp2 !== '-' && selectedMp2.trim() !== '') mpNames.add(selectedMp2.trim().toUpperCase());
  const sortedMp = Array.from(mpNames).sort();

  const mp1Select = document.getElementById('direct-mp1-name');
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
  window._searchablePersonnelData['direct-mp1-name'] = [
    { value: '', label: '-- Pilih MP 1 --' },
    ...sortedMp.map(name => ({ value: name, label: name }))
  ];
  selectSearchableOption('direct-mp1-name', selectedMp1 || '');

  const mp2Select = document.getElementById('direct-mp2-name');
  let finalSelectedMp2 = (selectedMp2 || '').trim();
  if (finalSelectedMp2 === '- (Tidak Ada)' || finalSelectedMp2 === 'Tidak Ada') finalSelectedMp2 = '-';
  if (mp2Select) {
    mp2Select.innerHTML = '<option value="">-- Pilih MP 2 --</option><option value="-">- (Tidak Ada)</option>';
    sortedMp.forEach(name => {
      const opt = document.createElement('option');
      opt.value = name;
      opt.textContent = name;
      mp2Select.appendChild(opt);
    });
    mp2Select.value = finalSelectedMp2;
  }
  window._searchablePersonnelData['direct-mp2-name'] = [
    { value: '', label: '-- Pilih MP 2 --' },
    { value: '-', label: '- (Tidak Ada)' },
    ...sortedMp.map(name => ({ value: name, label: name }))
  ];
  selectSearchableOption('direct-mp2-name', finalSelectedMp2);
  if (finalSelectedMp2 === '-') {
    if (typeof clearDirectFieldError === 'function') clearDirectFieldError('direct-mp2-name');
  }
}
window.populateDirectPersonnelDropdowns = populateDirectPersonnelDropdowns;

function populateDirectPersonnelDatalists() {
  populateDirectPersonnelDropdowns();
}
window.populateDirectPersonnelDatalists = populateDirectPersonnelDatalists;

function clearDirectFieldError(fieldId) {
  const errEl = document.getElementById(`err-${fieldId}`);
  if (errEl) {
    errEl.classList.add('hidden');
    if (errEl.dataset.defaultText) errEl.textContent = errEl.dataset.defaultText;
    else errEl.textContent = 'Wajib diisi';
  }
  const inputEl = document.getElementById(fieldId);
  if (inputEl) {
    inputEl.classList.remove('border-rose-500', 'bg-rose-50/20');
  }
  const searchEl = document.getElementById(`search-${fieldId}`);
  if (searchEl) {
    searchEl.classList.remove('border-rose-500', 'bg-rose-50/20');
  }
}
window.clearDirectFieldError = clearDirectFieldError;

function setDirectFieldError(fieldId, customMsg = null) {
  const errEl = document.getElementById(`err-${fieldId}`);
  if (errEl) {
    if (customMsg) errEl.textContent = customMsg;
    else if (errEl.dataset.defaultText) errEl.textContent = errEl.dataset.defaultText;
    else errEl.textContent = 'Wajib diisi';
    errEl.classList.remove('hidden');
  }
  const inputEl = document.getElementById(fieldId);
  if (inputEl) {
    inputEl.classList.add('border-rose-500', 'bg-rose-50/20');
  }
  const searchEl = document.getElementById(`search-${fieldId}`);
  if (searchEl) {
    searchEl.classList.add('border-rose-500', 'bg-rose-50/20');
  }
}
window.setDirectFieldError = setDirectFieldError;

window._directArmadaData = [];

function populateDirectArmadaOptions() {
  const armadaSelect = document.getElementById('direct-armada');
  const searchInput = document.getElementById('search-direct-armada');
  const clearBtn = document.getElementById('clear-direct-armada');
  if (!armadaSelect) return;

  const svcType = document.querySelector('input[name="direct-tipe-service"]:checked')?.value || 'lubetruck';
  const isWt = (svcType === 'watertruck');

  armadaSelect.innerHTML = '<option value="">-- Pilih Armada --</option>';

  const armadaList = (state.masterArmada && state.masterArmada.length > 0)
    ? state.masterArmada.filter(a => {
      const jenis = (a.jenis || a.tipe || '').toUpperCase();
      const nomor = (a.nomor || a.unit || '').toUpperCase();
      const isActive = (a.status === 'Aktif' || !a.status || a.status === 'Operasional') && (a.statusAktif !== false);
      if (!isActive) return false;
      return isWt
        ? (jenis.includes('WT') || jenis.includes('WATER') || nomor.startsWith('WT'))
        : (jenis.includes('LT') || jenis.includes('LUBE') || nomor.startsWith('LT'));
    })
    : [];

  // Kelompokkan armada per cluster
  const clusterGroups = {};
  armadaList.forEach(arm => {
    let cName = (arm.cluster || 'SELATAN').toUpperCase();
    if (cName.startsWith('KGU ')) cName = cName.replace('KGU ', '');
    if (!clusterGroups[cName]) clusterGroups[cName] = [];
    const noArmada = arm.nomor || arm.unit;
    if (noArmada && !clusterGroups[cName].includes(noArmada)) {
      clusterGroups[cName].push(noArmada);
    }
  });

  window._directArmadaData = [];

  Object.keys(clusterGroups).forEach(cName => {
    const grp = document.createElement('optgroup');
    grp.label = cName;
    clusterGroups[cName].forEach(u => {
      const opt = document.createElement('option');
      opt.value = u;
      opt.textContent = `${u} (${cName})`;
      grp.appendChild(opt);

      window._directArmadaData.push({
        value: u,
        label: `${u} (${cName})`,
        cluster: cName
      });
    });
    armadaSelect.appendChild(grp);
  });

  // Armada dikosongkan secara default agar diisi manual oleh pengguna
  armadaSelect.value = '';
  if (searchInput) searchInput.value = '';
  if (clearBtn) clearBtn.classList.add('hidden');
}
window.populateDirectArmadaOptions = populateDirectArmadaOptions;

function openDirectArmadaDropdown() {
  const dropdownEl = document.getElementById('dropdown-direct-armada');
  if (!dropdownEl) return;
  dropdownEl.classList.remove('hidden');
  const curQuery = document.getElementById('search-direct-armada')?.value || '';
  const curArmada = document.getElementById('direct-armada')?.value || '';
  const isExactLabel = (window._directArmadaData || []).some(item => item.value === curArmada && item.label === curQuery);
  filterDirectArmadaDropdown(isExactLabel ? '' : curQuery);
}
window.openDirectArmadaDropdown = openDirectArmadaDropdown;

function closeDirectArmadaDropdown() {
  const dropdownEl = document.getElementById('dropdown-direct-armada');
  if (dropdownEl) dropdownEl.classList.add('hidden');
}
window.closeDirectArmadaDropdown = closeDirectArmadaDropdown;

function filterDirectArmadaDropdown(query) {
  const dropdownEl = document.getElementById('dropdown-direct-armada');
  const clearBtn = document.getElementById('clear-direct-armada');
  if (!dropdownEl) return;

  const cleanQ = String(query || '').trim().toLowerCase();
  if (clearBtn) {
    if (cleanQ !== '') clearBtn.classList.remove('hidden');
    else clearBtn.classList.add('hidden');
  }

  const list = window._directArmadaData || [];
  const filtered = (cleanQ === '')
    ? list
    : list.filter(item => item.value.toLowerCase().includes(cleanQ) || item.label.toLowerCase().includes(cleanQ) || item.cluster.toLowerCase().includes(cleanQ));

  dropdownEl.innerHTML = '';
  if (filtered.length === 0) {
    dropdownEl.innerHTML = `
      <div class="px-3 py-3 text-center text-slate-400 italic">
        <span>Armada tidak ditemukan</span>
      </div>
    `;
    return;
  }

  const grouped = {};
  filtered.forEach(item => {
    if (!grouped[item.cluster]) grouped[item.cluster] = [];
    grouped[item.cluster].push(item);
  });

  const currentVal = document.getElementById('direct-armada')?.value || '';

  Object.keys(grouped).forEach(cName => {
    const header = document.createElement('div');
    header.className = 'px-3 py-1.5 bg-slate-100 font-black text-slate-900 text-[10px] uppercase tracking-wider sticky top-0';
    header.textContent = cName;
    dropdownEl.appendChild(header);

    grouped[cName].forEach(item => {
      const isSelected = (item.value === currentVal);
      const row = document.createElement('div');
      row.className = `px-3.5 py-2 text-left cursor-pointer transition flex items-center justify-between ${isSelected ? 'bg-emerald-50 text-emerald-800 font-black' : 'hover:bg-slate-50 text-slate-800 font-bold'}`;

      let labelHtml = item.label;
      if (cleanQ !== '') {
        const idx = item.label.toLowerCase().indexOf(cleanQ);
        if (idx !== -1) {
          const before = item.label.slice(0, idx);
          const match = item.label.slice(idx, idx + cleanQ.length);
          const after = item.label.slice(idx + cleanQ.length);
          labelHtml = `${before}<span class="text-emerald-700 bg-emerald-100 underline">${match}</span>${after}`;
        }
      }

      row.innerHTML = `
        <span class="truncate">${labelHtml}</span>
        ${isSelected ? '<svg class="w-4 h-4 text-emerald-600 flex-shrink-0 ml-1.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M5 13l4 4L19 7"></path></svg>' : ''}
      `;
      row.onmousedown = (e) => {
        e.preventDefault();
        selectDirectArmadaOption(item.value, item.label);
      };
      dropdownEl.appendChild(row);
    });
  });
}
window.filterDirectArmadaDropdown = filterDirectArmadaDropdown;

function selectDirectArmadaOption(val, label) {
  const armadaSelect = document.getElementById('direct-armada');
  const searchInput = document.getElementById('search-direct-armada');
  const clearBtn = document.getElementById('clear-direct-armada');

  if (armadaSelect) {
    armadaSelect.value = val || '';
  }
  if (searchInput) {
    searchInput.value = label || val || '';
  }
  if (clearBtn) {
    if (val) clearBtn.classList.remove('hidden');
    else clearBtn.classList.add('hidden');
  }

  closeDirectArmadaDropdown();
  handleDirectArmadaChange(val);
}
window.selectDirectArmadaOption = selectDirectArmadaOption;

function clearDirectArmadaSelect() {
  const armadaSelect = document.getElementById('direct-armada');
  const searchInput = document.getElementById('search-direct-armada');
  const clearBtn = document.getElementById('clear-direct-armada');

  if (armadaSelect) armadaSelect.value = '';
  if (searchInput) {
    searchInput.value = '';
    searchInput.focus();
  }
  if (clearBtn) clearBtn.classList.add('hidden');

  openDirectArmadaDropdown();
}
window.clearDirectArmadaSelect = clearDirectArmadaSelect;

function handleDirectArmadaKeydown(e) {
  if (e.key === 'Enter') {
    e.preventDefault();
    const dropdownEl = document.getElementById('dropdown-direct-armada');
    const firstRow = dropdownEl?.querySelector('div[class*="cursor-pointer"]');
    if (firstRow) {
      firstRow.dispatchEvent(new MouseEvent('mousedown'));
    }
  } else if (e.key === 'Escape') {
    closeDirectArmadaDropdown();
  }
}
window.handleDirectArmadaKeydown = handleDirectArmadaKeydown;

// Listener click outside untuk menutup popup pencarian armada
if (!window._directArmadaListenerAttached) {
  document.addEventListener('click', (e) => {
    const unitDd = document.getElementById('dropdown-direct-kode-unit');
    if (unitDd && !unitDd.classList.contains('hidden')) {
      const unitContainer = document.getElementById('container-direct-kode-unit');
      if (unitContainer && !unitContainer.contains(e.target)) {
        if (typeof closeDirectKodeUnitDropdown === 'function') closeDirectKodeUnitDropdown();
      }
    }
  });

  document.addEventListener('click', (e) => {
    const armadaDd = document.getElementById('dropdown-direct-armada');
    if (!armadaDd || armadaDd.classList.contains('hidden')) return;
    const container = document.getElementById('container-direct-armada');
    if (container && !container.contains(e.target)) {
      closeDirectArmadaDropdown();
      const armadaSelect = document.getElementById('direct-armada');
      const searchInput = document.getElementById('search-direct-armada');
      if (armadaSelect && searchInput) {
        const curVal = armadaSelect.value;
        const match = (window._directArmadaData || []).find(item => item.value === curVal);
        if (match) searchInput.value = match.label;
        else if (curVal) searchInput.value = curVal;
        else searchInput.value = '';
      }
    }
  });
  window._directArmadaListenerAttached = true;
}

function handleDirectArmadaChange(armadaUnit) {
  if (!armadaUnit) return;
  const cleanArmada = String(armadaUnit).trim().toUpperCase();
  const cluster = document.getElementById('direct-cluster')?.value || 'Selatan';
  const shiftVal = document.getElementById('direct-shift')?.value;
  const jamStart = document.getElementById('direct-jam-start')?.value || '';
  const shift = shiftVal ? parseInt(shiftVal, 10) : ((typeof getEffectiveShift === 'function') ? getEffectiveShift(jamStart) : (state.currentShift || 1));
  const tanggalInput = document.getElementById('direct-tanggal')?.value;
  const tanggal = tanggalInput || (typeof getEffectiveTodayString === 'function' ? getEffectiveTodayString() : '');

  // Panggil fungsi getPersonnelForArmada yang sinkron dengan master roster
  if (typeof getPersonnelForArmada === 'function') {
    const pers = getPersonnelForArmada(cleanArmada, cluster, shift, tanggal);
    const targetOpt = (pers.opt && pers.opt !== '-') ? pers.opt : '';
    const targetMp1 = (pers.mp1 && pers.mp1 !== '-') ? pers.mp1 : '';
    const targetMp2 = (pers.mp2 && pers.mp2 !== '-') ? pers.mp2 : '-';

    populateDirectPersonnelDropdowns(targetOpt, targetMp1, targetMp2);

    // Jika data roster belum sempat terambil lengkap di HP, tarik di background dan update otomatis
    if (tanggal && typeof ensureRosterForDate === 'function') {
      ensureRosterForDate(tanggal).then(hasNewRoster => {
        if (hasNewRoster) {
          const shiftVal = document.getElementById('direct-shift')?.value;
          const curShift = shiftVal ? parseInt(shiftVal, 10) : shift;
          const updatedPers = getPersonnelForArmada(cleanArmada, cluster, curShift, tanggal);
          const userOpt = (document.getElementById('direct-opt-name')?.value || document.getElementById('search-direct-opt-name')?.value || '').trim();
          const userMp1 = (document.getElementById('direct-mp1-name')?.value || document.getElementById('search-direct-mp1-name')?.value || '').trim();
          const userMp2 = (document.getElementById('direct-mp2-name')?.value || document.getElementById('search-direct-mp2-name')?.value || '').trim();

          const freshOpt = (!isDummyPersonnelName(updatedPers.opt) && updatedPers.opt !== '-') ? updatedPers.opt : (userOpt || targetOpt);
          const freshMp1 = (!isDummyPersonnelName(updatedPers.mp1) && updatedPers.mp1 !== '-') ? updatedPers.mp1 : (userMp1 || targetMp1);
          const freshMp2 = (!isDummyPersonnelName(updatedPers.mp2) && updatedPers.mp2 !== '-') ? updatedPers.mp2 : (userMp2 || targetMp2);
          populateDirectPersonnelDropdowns(freshOpt, freshMp1, freshMp2);
        }
      });
    }
  }
}
window.handleDirectArmadaChange = handleDirectArmadaChange;

function handleDirectJamStartChange(val) {
  if (val) {
    // Otomatis deteksi shift dari angka depan Jam Start (misal 12:00 -> Shift 1, 08:00 -> Shift 1, 20:00 -> Shift 2)
    const detectedShift = (typeof detectShiftFromTimeString === 'function')
      ? detectShiftFromTimeString(val)
      : ((typeof getEffectiveShift === 'function') ? getEffectiveShift(val) : null);
    if (detectedShift) {
      const shiftSel = document.getElementById('direct-shift');
      if (shiftSel) shiftSel.value = String(detectedShift);
    }
  }
  const armada = document.getElementById('direct-armada')?.value;
  if (armada) {
    handleDirectArmadaChange(armada);
  }
}
window.handleDirectJamStartChange = handleDirectJamStartChange;

function handleDirectDateOrShiftChange() {
  const armada = document.getElementById('direct-armada')?.value;
  if (armada) {
    handleDirectArmadaChange(armada);
  }
}
window.handleDirectDateOrShiftChange = handleDirectDateOrShiftChange;

function triggerAutoFillForDirectOrder(val) {
  if (!val) return;
  const rawVal = String(val).trim();
  if (!rawVal) return;

  const units = getAllMasterUnitsComprehensive();
  let matchedUnit = null;

  const upper = rawVal.toUpperCase();
  matchedUnit = units.find(u => (u.lambung || '').toUpperCase() === upper);

  if (!matchedUnit) {
    const token = upper.split(/[\s(•\-]/)[0].trim();
    if (token) {
      matchedUnit = units.find(u => (u.lambung || '').toUpperCase() === token);
    }
  }

  if (!matchedUnit) {
    matchedUnit = units.find(u => {
      const lb = (u.lambung || '').toUpperCase();
      return lb && upper.startsWith(lb);
    });
  }

  if (!matchedUnit) return;

  const lambungInp = document.getElementById('direct-kode-unit');
  if (lambungInp && lambungInp.value !== matchedUnit.lambung) {
    lambungInp.value = matchedUnit.lambung;
  }

  const lokasiInp = document.getElementById('direct-lokasi');
  if (lokasiInp && matchedUnit.lokasi && matchedUnit.lokasi !== '-') {
    lokasiInp.value = matchedUnit.lokasi;
  }

  const clusterInp = document.getElementById('direct-cluster');
  if (clusterInp && matchedUnit.cluster) {
    clusterInp.value = typeof formatClusterLabel === 'function' ? formatClusterLabel(matchedUnit.cluster) : matchedUnit.cluster;
  }

  // Re-trigger personil armada jika armada sudah terpilih
  const selectedArmada = document.getElementById('direct-armada')?.value;
  if (selectedArmada) {
    handleDirectArmadaChange(selectedArmada);
  }
}
window.triggerAutoFillForDirectOrder = triggerAutoFillForDirectOrder;

function isDirectUnitValid(lambung) {
  if (!lambung) return false;
  const clean = String(lambung).trim().toUpperCase();
  if (!clean) return false;
  const units = (typeof getAllMasterUnitsComprehensive === 'function')
    ? getAllMasterUnitsComprehensive()
    : (state.masterUnits || []);
  return units.some(u => (u.lambung || '').trim().toUpperCase() === clean);
}
window.isDirectUnitValid = isDirectUnitValid;

function closeDirectKodeUnitDropdown() {
  const drop = document.getElementById('dropdown-direct-kode-unit');
  if (drop) drop.classList.add('hidden');
}
window.closeDirectKodeUnitDropdown = closeDirectKodeUnitDropdown;

function handleDirectKodeUnitFocus() {
  const inp = document.getElementById('direct-kode-unit');
  const val = (inp?.value || '').trim();
  // Saat awal kosongan: TIDAK MEMBUKA DROPDOWN (tetap kosongan)
  // Memberi kebebasan user untuk langsung paste atau mengetik
  if (!val) {
    closeDirectKodeUnitDropdown();
    return;
  }
  renderDirectKodeUnitDropdown(val);
}
window.handleDirectKodeUnitFocus = handleDirectKodeUnitFocus;

function handleDirectKodeUnitInput(val) {
  const cleanVal = String(val || '').trim();
  const clearBtn = document.getElementById('clear-direct-kode-unit');
  if (clearBtn) {
    if (cleanVal) clearBtn.classList.remove('hidden');
    else clearBtn.classList.add('hidden');
  }

  if (!cleanVal) {
    closeDirectKodeUnitDropdown();
    clearDirectFieldError('direct-kode-unit');
    return;
  }

  renderDirectKodeUnitDropdown(cleanVal);

  // Cek apakah langsung exact match (misal di-ketik lengkap atau paste)
  const upper = cleanVal.toUpperCase();
  const units = (typeof getAllMasterUnitsComprehensive === 'function') ? getAllMasterUnitsComprehensive() : (state.masterUnits || []);
  const exact = units.find(u => (u.lambung || '').toUpperCase() === upper);
  if (exact) {
    triggerAutoFillForDirectOrder(exact.lambung);
    clearDirectFieldError('direct-kode-unit');
  }
}
window.handleDirectKodeUnitInput = handleDirectKodeUnitInput;

function handleDirectKodeUnitChange(val) {
  const cleanVal = String(val || '').trim();
  if (!cleanVal) {
    clearDirectFieldError('direct-kode-unit');
    return;
  }
  const upper = cleanVal.toUpperCase();
  const units = (typeof getAllMasterUnitsComprehensive === 'function') ? getAllMasterUnitsComprehensive() : (state.masterUnits || []);
  const exact = units.find(u => (u.lambung || '').toUpperCase() === upper);
  if (exact) {
    triggerAutoFillForDirectOrder(exact.lambung);
    clearDirectFieldError('direct-kode-unit');
  } else {
    // Jika tidak sesuai dengan yang ada di list, tampilkan error
    setDirectFieldError('direct-kode-unit', `Unit "${cleanVal}" tidak terdaftar di Data Master!`);
  }
}
window.handleDirectKodeUnitChange = handleDirectKodeUnitChange;

function handleDirectKodeUnitPaste(e) {
  setTimeout(() => {
    const inp = document.getElementById('direct-kode-unit');
    if (!inp) return;
    let pastedVal = (inp.value || '').trim();
    if (!pastedVal) return;

    // Ekstrak token lambung jika yang di-paste format panjang seperti "D1505 (RMC...)"
    let token = pastedVal.toUpperCase().split(/[\s(•\-]/)[0].trim();
    const units = (typeof getAllMasterUnitsComprehensive === 'function') ? getAllMasterUnitsComprehensive() : (state.masterUnits || []);

    let matched = units.find(u => (u.lambung || '').toUpperCase() === pastedVal.toUpperCase()) ||
      units.find(u => (u.lambung || '').toUpperCase() === token);

    if (matched) {
      inp.value = matched.lambung;
      triggerAutoFillForDirectOrder(matched.lambung);
      closeDirectKodeUnitDropdown();
      clearDirectFieldError('direct-kode-unit');
      const clearBtn = document.getElementById('clear-direct-kode-unit');
      if (clearBtn) clearBtn.classList.remove('hidden');
    } else {
      // Tidak ada di list: beri peringatan error
      setDirectFieldError('direct-kode-unit', `Unit "${pastedVal}" tidak terdaftar di Data Master!`);
      renderDirectKodeUnitDropdown(pastedVal);
    }
  }, 0);
}
window.handleDirectKodeUnitPaste = handleDirectKodeUnitPaste;

function handleDirectKodeUnitBlur() {
  // Delay sedikit agar onmousedown / click di dropdown sempat dieksekusi
  setTimeout(() => {
    closeDirectKodeUnitDropdown();
    const inp = document.getElementById('direct-kode-unit');
    const val = (inp?.value || '').trim();
    if (val) {
      if (!isDirectUnitValid(val)) {
        setDirectFieldError('direct-kode-unit', `Unit "${val}" tidak terdaftar di Data Master!`);
      } else {
        clearDirectFieldError('direct-kode-unit');
      }
    }
  }, 200);
}
window.handleDirectKodeUnitBlur = handleDirectKodeUnitBlur;

function clearDirectKodeUnit() {
  const inp = document.getElementById('direct-kode-unit');
  if (inp) {
    inp.value = '';
    inp.focus();
  }
  const clearBtn = document.getElementById('clear-direct-kode-unit');
  if (clearBtn) clearBtn.classList.add('hidden');
  closeDirectKodeUnitDropdown();
  clearDirectFieldError('direct-kode-unit');
}
window.clearDirectKodeUnit = clearDirectKodeUnit;

function renderDirectKodeUnitDropdown(filterText) {
  const drop = document.getElementById('dropdown-direct-kode-unit');
  if (!drop) return;

  const q = String(filterText || '').toUpperCase().trim();
  if (!q) {
    drop.classList.add('hidden');
    return;
  }

  const allUnits = (typeof getAllMasterUnitsComprehensive === 'function')
    ? getAllMasterUnitsComprehensive()
    : (state.masterUnits || []);

  // Urutkan & Filter
  const prefixMatch = [];
  const containsMatch = [];
  const otherMatch = [];

  allUnits.forEach(u => {
    const lb = (u.lambung || '').toUpperCase();
    const tp = (u.type || '').toUpperCase();
    const cl = (u.cluster || '').toUpperCase();
    const loc = (u.lokasi || '').toUpperCase();

    if (lb.startsWith(q)) {
      prefixMatch.push(u);
    } else if (lb.includes(q)) {
      containsMatch.push(u);
    } else if (tp.includes(q) || cl.includes(q) || loc.includes(q)) {
      otherMatch.push(u);
    }
  });

  const combined = [...prefixMatch, ...containsMatch, ...otherMatch].slice(0, 30);

  if (combined.length === 0) {
    drop.innerHTML = `
      <div class="px-4 py-3 text-center text-rose-500 font-semibold bg-rose-50/40">
        <span>❌ Unit "${escapeHtml(filterText)}" tidak ditemukan di Data Master</span>
      </div>`;
    drop.classList.remove('hidden');
    return;
  }

  drop.innerHTML = combined.map(u => {
    const lb = u.lambung || '';
    const tp = u.type ? ` (${u.type})` : '';
    const cl = u.cluster ? ` • ${typeof formatClusterLabel === 'function' ? formatClusterLabel(u.cluster) : u.cluster}` : '';
    const loc = (u.lokasi && u.lokasi !== '-') ? ` • ${u.lokasi}` : '';

    return `
      <div class="px-3.5 py-2.5 hover:bg-emerald-50 cursor-pointer transition flex flex-col gap-0.5 border-b border-slate-100 last:border-b-0"
           onmousedown="selectDirectKodeUnit('${escapeHtml(lb)}')">
        <div class="flex items-center justify-between">
          <span class="font-mono font-bold text-slate-800 text-sm text-emerald-700">${escapeHtml(lb)}</span>
          <span class="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-semibold">${escapeHtml(u.type || 'Unit')}</span>
        </div>
        <div class="text-[11px] text-slate-500 font-medium truncate">
          ${escapeHtml(lb + tp + cl + loc)}
        </div>
      </div>
    `;
  }).join('');

  drop.classList.remove('hidden');
}
window.renderDirectKodeUnitDropdown = renderDirectKodeUnitDropdown;

function selectDirectKodeUnit(lambung) {
  const inp = document.getElementById('direct-kode-unit');
  if (inp) {
    inp.value = lambung;
  }
  const clearBtn = document.getElementById('clear-direct-kode-unit');
  if (clearBtn) clearBtn.classList.remove('hidden');

  closeDirectKodeUnitDropdown();
  clearDirectFieldError('direct-kode-unit');
  triggerAutoFillForDirectOrder(lambung);
}
window.selectDirectKodeUnit = selectDirectKodeUnit;

function handleDirectKodeUnitKeydown(e) {
  const drop = document.getElementById('dropdown-direct-kode-unit');
  if (!drop || drop.classList.contains('hidden')) return;

  if (e.key === 'Escape') {
    closeDirectKodeUnitDropdown();
  } else if (e.key === 'Enter') {
    const firstItem = drop.querySelector('[onmousedown]');
    if (firstItem) {
      e.preventDefault();
      firstItem.dispatchEvent(new MouseEvent('mousedown'));
    }
  }
}
window.handleDirectKodeUnitKeydown = handleDirectKodeUnitKeydown;

async function handleDirectCompletionSubmit(event) {
  if (event) event.preventDefault();

  const svcType = document.querySelector('input[name="direct-tipe-service"]:checked')?.value || 'lubetruck';
  const lambung = (document.getElementById('direct-kode-unit')?.value || '').trim().toUpperCase();
  const cluster = (document.getElementById('direct-cluster')?.value || '').trim();
  const lokasi = (document.getElementById('direct-lokasi')?.value || '').trim().toUpperCase();
  const deskripsi = (document.getElementById('direct-deskripsi')?.value || '').trim();
  const hmStart = (document.getElementById('direct-hm-start')?.value || '').trim();
  const hmFinish = (document.getElementById('direct-hm-finish')?.value || '').trim();
  const jamStart = (document.getElementById('direct-jam-start')?.value || '').trim();
  const jamFinish = (document.getElementById('direct-jam-finish')?.value || '').trim();
  const statusChoice = (document.getElementById('direct-status')?.value || '').trim();
  const armada = (document.getElementById('direct-armada')?.value || '').trim().toUpperCase();

  // Sinkronisasi pembacaan personil dari select & input pencarian
  const rawOptSelect = (document.getElementById('direct-opt-name')?.value || '').trim();
  const rawOptSearch = (document.getElementById('search-direct-opt-name')?.value || '').trim();
  const opt = (rawOptSelect && rawOptSelect !== '-' && !rawOptSelect.startsWith('--'))
    ? rawOptSelect
    : (rawOptSearch && !rawOptSearch.startsWith('--') ? rawOptSearch : rawOptSelect);

  const rawMp1Select = (document.getElementById('direct-mp1-name')?.value || '').trim();
  const rawMp1Search = (document.getElementById('search-direct-mp1-name')?.value || '').trim();
  const mp1 = (rawMp1Select && rawMp1Select !== '-' && !rawMp1Select.startsWith('--'))
    ? rawMp1Select
    : (rawMp1Search && !rawMp1Search.startsWith('--') ? rawMp1Search : rawMp1Select);

  const rawMp2Select = (document.getElementById('direct-mp2-name')?.value || '').trim();
  const rawMp2Search = (document.getElementById('search-direct-mp2-name')?.value || '').trim();
  let mp2 = rawMp2Select;
  if (!mp2 || mp2 === '' || mp2 === '-' || mp2.startsWith('--')) {
    if (rawMp2Search === '- (Tidak Ada)' || rawMp2Search === '-' || rawMp2Search === 'Tidak Ada' || rawMp2Select === '-') {
      mp2 = '-';
    } else if (rawMp2Search && !rawMp2Search.startsWith('--')) {
      mp2 = rawMp2Search;
    } else if (rawMp2Select === '-') {
      mp2 = '-';
    }
  }
  if (mp2 === '- (Tidak Ada)' || mp2 === 'Tidak Ada') {
    mp2 = '-';
  }
  if (document.getElementById('direct-mp2-name')) {
    document.getElementById('direct-mp2-name').value = mp2;
  }

  const keterangan = (document.getElementById('direct-keterangan')?.value || '').trim();

  // Validasi semua kolom wajib isi (keterangan error di bawah masing-masing kolom)
  const tanggalInputVal = (document.getElementById('direct-tanggal')?.value || '').trim();
  const shiftInputVal = (document.getElementById('direct-shift')?.value || '').trim();
  const fieldsToCheck = [
    { id: 'direct-kode-unit', val: lambung, isSearchable: false },
    { id: 'direct-cluster', val: cluster, isSearchable: false },
    { id: 'direct-lokasi', val: lokasi, isSearchable: false },
    { id: 'direct-deskripsi', val: deskripsi, isSearchable: false },
    { id: 'direct-tanggal', val: tanggalInputVal, isSearchable: false },
    { id: 'direct-shift', val: shiftInputVal, isSearchable: false },
    { id: 'direct-hm-start', val: hmStart, isSearchable: false },
    { id: 'direct-hm-finish', val: hmFinish, isSearchable: false },
    { id: 'direct-jam-start', val: jamStart, isSearchable: false },
    { id: 'direct-jam-finish', val: jamFinish, isSearchable: false },
    { id: 'direct-status', val: statusChoice, isSearchable: false },
    { id: 'direct-armada', val: armada, isSearchable: true, searchId: 'search-direct-armada' },
    { id: 'direct-opt-name', val: opt, isSearchable: true, searchId: 'search-direct-opt-name' },
    { id: 'direct-mp1-name', val: mp1, isSearchable: true, searchId: 'search-direct-mp1-name' },
    { id: 'direct-mp2-name', val: mp2, isSearchable: true, searchId: 'search-direct-mp2-name', allowDash: true }
  ];

  let hasError = false;
  let firstErrorEl = null;

  fieldsToCheck.forEach(f => {
    const strVal = String(f.val || '').trim();
    let isInvalid = false;
    if (f.id === 'direct-mp2-name' || f.allowDash) {
      // Khusus MP 2: Nilai '-' (- Tidak Ada) adalah SAH dan AMAN!
      // Hanya error jika benar-benar belum dipilih (kosong "" atau placeholder "--")
      isInvalid = (!strVal || strVal === '' || strVal.startsWith('--'));
    } else {
      isInvalid = (!strVal || strVal === '-' || strVal.startsWith('--'));
    }

    if (isInvalid) {
      setDirectFieldError(f.id);
      hasError = true;
      if (!firstErrorEl) {
        firstErrorEl = f.isSearchable
          ? document.getElementById(f.searchId)
          : document.getElementById(f.id);
      }
    } else {
      clearDirectFieldError(f.id);
    }
  });

  if (hasError) {
    if (typeof closeAllSearchableDropdowns === 'function') {
      closeAllSearchableDropdowns();
    }
    if (typeof showToast === 'function') {
      showToast('Harap lengkapi semua data wajib pada formulir!', 'error');
    }
    if (firstErrorEl) {
      try { firstErrorEl.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) { }
      window._suppressSearchableOpen = true;
      try { firstErrorEl.focus(); } catch (e) { }
      setTimeout(() => { window._suppressSearchableOpen = false; }, 350);
    }
    return;
  }

  // VALIDASI STRICT: Jika nomor unit tidak sesuai dengan yang ada di list Data Master, tidak akan bisa submit!
  if (!isDirectUnitValid(lambung)) {
    setDirectFieldError('direct-kode-unit', `Unit "${lambung}" tidak terdaftar di Data Master!`);
    if (typeof showToast === 'function') {
      showToast(`Unit "${lambung}" tidak terdaftar di Data Master! Harap pilih unit yang sesuai dari daftar.`, 'error');
    }
    const unitEl = document.getElementById('direct-kode-unit');
    if (unitEl) {
      try { unitEl.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) { }
      try { unitEl.focus(); } catch (e) { }
    }
    return;
  }

  const submitBtn = document.getElementById('btn-direct-submit');
  const origBtnHtml = submitBtn ? submitBtn.innerHTML : '<span>SUBMIT</span>';
  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.innerHTML = `
      <span class="inline-flex items-center justify-center space-x-2">
        <svg class="animate-spin h-4 w-4 text-brand-800" fill="none" viewBox="0 0 24 24">
          <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
          <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
        </svg>
        <span>Menyimpan ke Riwayat...</span>
      </span>
    `;
  }

  try {
    const isWt = (svcType === 'watertruck');
    const prefix = isWt ? 'WT' : 'LT';
    const tanggalStr = tanggalInputVal || getEffectiveTodayString();
    const datePart = (typeof formatDateToDDMMYYYY === 'function') ? formatDateToDDMMYYYY(tanggalStr) : '24102026';
    const shiftPart = shiftInputVal ? parseInt(shiftInputVal, 10) : ((typeof getEffectiveShift === 'function') ? getEffectiveShift(jamStart) : (parseInt(state.currentShift || 1, 10) || 1));
    const cleanLambung = String(lambung).trim().toUpperCase().replace(/[^A-Z0-9]/g, '') || 'UNIT';
    const randId = Math.random().toString(36).substring(2, 6).toUpperCase();
    const finalJobId = `${prefix}-${datePart}-REQ-${shiftPart}-${cleanLambung}-${randId}`;

    const durasi = (typeof calculateDurationRaw === 'function') ? calculateDurationRaw(jamStart, jamFinish) : null;
    let hmUnit = '-';
    if (hmStart && hmFinish) hmUnit = `${hmStart} s/d ${hmFinish}`;
    else if (hmStart || hmFinish) hmUnit = hmStart || hmFinish;

    // Map status:
    // LT: BD_GREASING, BD_ADD_OIL, BD_AIR_CLEANER, SERVICE
    // WT: SERVICE, WASHING
    let finalStatus = 'service';
    let unitCond = 'service';
    let histStatus = 'SERVICE';
    let bdPrefixLabel = '';
    let reqJobLabel = '';

    const isBdChoice = (statusChoice === 'BD_GREASING' || statusChoice === 'BD_ADD_OIL' || statusChoice === 'BD_AIR_CLEANER' || statusChoice === 'BREAKDOWN');
    if (isBdChoice) {
      finalStatus = 'bd';
      unitCond = 'breakdown';
      histStatus = 'BREAKDOWN';
      if (statusChoice === 'BD_GREASING') {
        bdPrefixLabel = 'BD (Greasing/Adjust Track)';
        reqJobLabel = 'Greasing/Adjust Track';
      } else if (statusChoice === 'BD_ADD_OIL') {
        bdPrefixLabel = 'BD (Add Oil/Grease)';
        reqJobLabel = 'Add Oil/Grease';
      } else if (statusChoice === 'BD_AIR_CLEANER') {
        bdPrefixLabel = 'BD (Clean Air Cleaner)';
        reqJobLabel = 'Clean Air Cleaner';
      } else {
        reqJobLabel = 'Breakdown';
      }
    } else if (statusChoice === 'WASHING') {
      finalStatus = 'washing';
      unitCond = 'washing';
      histStatus = 'WASHING REQUEST';
      reqJobLabel = 'Washing Request';
    } else {
      finalStatus = 'service';
      unitCond = 'service';
      histStatus = 'SERVICE';
      reqJobLabel = 'Service / Maintenance';
    }

    // Format keterangan: jika memilih BD bersyarat, sisipkan prefix detail BD (misal: "BD (Greasing/Adjust Track) : greasing bucket")
    let finalKeterangan = keterangan;
    if (bdPrefixLabel) {
      const cleanKet = String(keterangan || '').trim();
      if (!cleanKet || cleanKet === '-') {
        finalKeterangan = bdPrefixLabel;
      } else if (cleanKet.toLowerCase().startsWith(bdPrefixLabel.toLowerCase())) {
        finalKeterangan = cleanKet;
      } else {
        finalKeterangan = `${bdPrefixLabel} : ${cleanKet}`;
      }
    }

    const directJob = {
      id: finalJobId,
      job_id: finalJobId,
      noId: finalJobId,
      no_id: finalJobId,
      kodeOrder: finalJobId,
      kode_order: finalJobId,
      serviceType: svcType,
      targetType: isWt ? 'WT' : 'LT',
      job_type: isWt ? 'unsch_wt' : 'unsch_lt',
      cat: 'unscheduled',
      isRequest: true,
      is_request: true,
      isUnscheduled: true,
      shift: shiftPart,
      tanggal: tanggalStr,
      tanggalRealisasi: tanggalStr,
      waktu: jamStart,
      jamStart: jamStart,
      jamEnd: jamFinish,
      durasi: durasi,
      durasiMins: durasi,
      cluster: cluster,
      lokasi: lokasi,
      noLambung: lambung,
      typeUnit: getUnitTypeFromMaster(lambung, 'HAUL TRUCK'),
      deskripsi: deskripsi,
      keterangan: finalKeterangan,
      bdNotes: isBdChoice ? finalKeterangan : '',
      requestedJob: reqJobLabel,
      requested_job: reqJobLabel,
      hmStart: hmStart || '',
      hmEnd: hmFinish || '',
      hmStop: hmStart || '',
      hmReady: hmFinish || '',
      hmUnit: hmUnit,
      status: finalStatus,
      status_final: histStatus,
      unitCondition: unitCond,
      kondisi: isBdChoice ? 'BREAKDOWN' : ((statusChoice === 'SERVICE' || statusChoice === 'WASHING') ? statusChoice : 'NORMAL'),
      armada: armada,
      armadaUnit: armada,
      armada_unit: armada,
      ltUnit: isWt ? '-' : armada,
      wtUnit: isWt ? armada : '-',
      opt: opt,
      mp1: mp1,
      mp2: mp2,
      namaPemesan: state.currentUser?.nama || 'Admin Operasional',
      pemesan: state.currentUser?.nama || 'Admin Operasional',
      createdBy: 'admin',
      createdByRole: 'admin',
      createdByNrp: state.currentUser?.nrp || '',
      isPending: false,
      isLocked: true,
      is_locked: true,
      actionTimestamp: Date.now(),
      created_at: new Date().toISOString()
    };

    // Kunci snapshot ke riwayat selesai (lockJobHistorySnapshot sudah menambahkan record ber-suffix -HHMM ke state.jobHistory, membersihkan globalDataCache, dan meng-upsert ke job_history_lt/wt Supabase)
    if (typeof lockJobHistorySnapshot === 'function') {
      await lockJobHistorySnapshot(directJob, histStatus, finalKeterangan);
    } else {
      if (!state.jobHistory) state.jobHistory = [];
      state.jobHistory.unshift(directJob);
      if (typeof invalidateClosedHistoryIndex === 'function') invalidateClosedHistoryIndex();
    }

    // Khusus status SERVICE pada LT: perbarui rekapan Air Cleaner (BD Clean Air Cleaner TIDAK masuk Monitoring Air Cleaner sesuai aturan pengguna)
    if (!isWt && statusChoice === 'SERVICE' && typeof updateAirCleanerRecord === 'function') {
      updateAirCleanerRecord(lambung, getUnitTypeFromMaster(lambung, 'HAUL TRUCK'), 'service', finalKeterangan);
    }

    // Update master unit lokasi & populasi
    if (typeof registerOrUpdateMasterUnit === 'function' && lambung) {
      registerOrUpdateMasterUnit({
        lambung: lambung,
        type: getUnitTypeFromMaster(lambung, 'HAUL TRUCK'),
        cluster: cluster,
        lokasi: lokasi
      });
    }

    saveDatabaseSync();

    showToast(`Pekerjaan unit ${lambung} berhasil diselesaikan & langsung masuk ke Riwayat Selesai!`, 'success');

    // Reset form sepenuhnya ke kondisi bersih
    resetDirectCompletionForm();

    // Otomatis refresh render riwayat selesai & notifikasi data changed
    if (typeof renderCompletedTable === 'function') {
      renderCompletedTable();
    }
    if (typeof notifyDataChanged === 'function') {
      notifyDataChanged({ source: 'direct_admin_completion', jobId: finalJobId });
    }

  } catch (err) {
    console.error('[handleDirectCompletionSubmit Error]', err);
    showToast('Gagal memproses penyelesaian job: ' + (err.message || 'Error'), 'error');
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.innerHTML = origBtnHtml;
    }
  }
}
window.handleDirectCompletionSubmit = handleDirectCompletionSubmit;

function resetDirectCompletionForm() {
  if (typeof closeAllSearchableDropdowns === 'function') {
    closeAllSearchableDropdowns();
  }
  if (document.getElementById('direct-kode-unit')) document.getElementById('direct-kode-unit').value = '';
  const clearUnitBtn = document.getElementById('clear-direct-kode-unit');
  if (clearUnitBtn) clearUnitBtn.classList.add('hidden');
  if (typeof closeDirectKodeUnitDropdown === 'function') closeDirectKodeUnitDropdown();
  if (document.getElementById('direct-cluster')) document.getElementById('direct-cluster').value = '';
  if (document.getElementById('direct-lokasi')) document.getElementById('direct-lokasi').value = '';
  if (document.getElementById('direct-deskripsi')) document.getElementById('direct-deskripsi').value = '';
  const tanggalEl = document.getElementById('direct-tanggal');
  if (tanggalEl) tanggalEl.value = (typeof getEffectiveTodayString === 'function') ? getEffectiveTodayString() : new Date().toISOString().split('T')[0];

  const uRole = String(state.currentUser?.role || '').toLowerCase();
  if (uRole === 'mp_wt' || uRole === 'washingman') {
    const rWt = document.querySelector('input[name="direct-tipe-service"][value="watertruck"]');
    if (rWt) rWt.checked = true;
    if (typeof handleDirectServiceTypeChange === 'function') handleDirectServiceTypeChange('watertruck');
  } else if (uRole === 'mp_lt' || uRole === 'oilman') {
    const rLt = document.querySelector('input[name="direct-tipe-service"][value="lubetruck"]');
    if (rLt) rLt.checked = true;
    if (typeof handleDirectServiceTypeChange === 'function') handleDirectServiceTypeChange('lubetruck');
  } else {
    const curSvc = document.querySelector('input[name="direct-tipe-service"]:checked')?.value || 'lubetruck';
    if (typeof handleDirectServiceTypeChange === 'function') handleDirectServiceTypeChange(curSvc);
  }
  const shiftEl = document.getElementById('direct-shift');
  if (shiftEl) shiftEl.value = String(state.currentShift || 1);
  if (document.getElementById('direct-hm-start')) document.getElementById('direct-hm-start').value = '';
  if (document.getElementById('direct-hm-finish')) document.getElementById('direct-hm-finish').value = '';
  if (document.getElementById('direct-jam-start')) document.getElementById('direct-jam-start').value = '';
  if (document.getElementById('direct-jam-finish')) document.getElementById('direct-jam-finish').value = '';
  if (document.getElementById('direct-status')) document.getElementById('direct-status').value = '';
  if (document.getElementById('search-direct-armada')) document.getElementById('search-direct-armada').value = '';
  if (document.getElementById('direct-armada')) document.getElementById('direct-armada').value = '';
  clearSearchableSelect('direct-opt-name', false);
  clearSearchableSelect('direct-mp1-name', false);
  clearSearchableSelect('direct-mp2-name', false);
  if (document.getElementById('direct-keterangan')) document.getElementById('direct-keterangan').value = '';
  const clearBtn = document.getElementById('clear-direct-armada');
  if (clearBtn) clearBtn.classList.add('hidden');

  const allFields = [
    'direct-kode-unit', 'direct-cluster', 'direct-lokasi', 'direct-deskripsi',
    'direct-tanggal', 'direct-shift', 'direct-hm-start', 'direct-hm-finish',
    'direct-jam-start', 'direct-jam-finish', 'direct-status', 'direct-armada',
    'direct-opt-name', 'direct-mp1-name', 'direct-mp2-name', 'direct-keterangan'
  ];
  allFields.forEach(fId => {
    if (typeof clearDirectFieldError === 'function') clearDirectFieldError(fId);
  });

  if (typeof closeAllSearchableDropdowns === 'function') {
    closeAllSearchableDropdowns();
  }
  if (document.activeElement && typeof document.activeElement.blur === 'function') {
    document.activeElement.blur();
  }
}
window.resetDirectCompletionForm = resetDirectCompletionForm;


async function fetchEntireSupabaseTable(tableName, selectCols = '*', orderCol = null, ascending = true) {
  if (!state.supabaseClient) return [];
  const CHUNK_SIZE = 1000;
  let allResults = [];
  let currentOffset = 0;
  let keepFetching = true;
  let iteration = 0;
  const MAX_ITERATIONS = 100; // Kapasitas hingga 100.000 baris
  let hadError = false;

  while (keepFetching && iteration < MAX_ITERATIONS) {
    iteration++;
    let query = state.supabaseClient
      .from(tableName)
      .select(selectCols);

    if (orderCol) {
      query = query.order(orderCol, { ascending });
      if (orderCol !== 'id') {
        query = query.order('id', { ascending: true });
      }
    } else {
      query = query.order('id', { ascending: true });
    }

    query = query.range(currentOffset, currentOffset + CHUNK_SIZE - 1);

    const { data, error } = await query;
    if (error) {
      // Tangani kode error tabel tidak ditemukan dengan komprehensif
      if (error.code === 'PGRST205' || error.code === '42P01' || (error.message && (error.message.includes('does not exist') || error.message.includes('not find the table') || error.message.includes('relation')))) {
        return null;
      }
      console.warn(`[fetchEntireSupabaseTable Warning] ${tableName} offset ${currentOffset}:`, error.message);
      hadError = true;
      break;
    }

    if (Array.isArray(data) && data.length > 0) {
      allResults = allResults.concat(data);
      if (data.length < CHUNK_SIZE) {
        keepFetching = false;
      } else {
        currentOffset += data.length;
      }
    } else {
      keepFetching = false;
    }
  }

  if (hadError) {
    // Jangan kembalikan array kosong/parsial sebagai data valid agar cache lokal tidak terhapus saat jaringan terputus
    return null;
  }

  console.log(`[Supabase Sync] ${tableName}: ${allResults.length} baris dimuat.`);
  return allResults;
}
window.fetchEntireSupabaseTable = fetchEntireSupabaseTable;

async function syncMasterOperatorsFromSupabase(force = false) {
  if (!state.supabaseClient) return (state.masterOperators || []).length;

  let supaOps = null;
  try {
    // Baca seluruh data kontak dari master_operators (tabel utama di Supabase)
    const opsData = await fetchEntireSupabaseTable("master_operators", "id, nrp, nama, no_wa, cluster, jabatan, status_aktif", "nama");
    if (Array.isArray(opsData)) {
      supaOps = opsData;
    }
  } catch (fetchErr) {
    console.warn("[Supabase Sync Kontak Pro Error]", fetchErr);
  }

  if (Array.isArray(supaOps)) {
    if (supaOps.length === 0) {
      state.masterOperators = [];
      safeStorage.setItem("SE_MASTER_OPERATORS", "[]");
      safeStorage.setItem("SE_MASTER_DATA_TS", String(Date.now()));
      if (typeof renderMasterOperatorsTable === "function") renderMasterOperatorsTable();
      if (typeof renderMpKontakProTable === "function") renderMpKontakProTable();
      console.log("[Supabase Sync] Kontak Produksi di Supabase kosong. Cache lokal dibersihkan.");
    } else {
      state.masterOperators = supaOps.map(o => ({
        id: String(o.id || ("OPT-" + o.nrp)),
        nrp: String(o.nrp || "").trim(),
        nama: String(o.nama || "").trim(),
        noWa: o.no_wa || o.noWa || "",
        cluster: o.cluster || "Selatan",
        statusAktif: (o.status_aktif !== false)
      }));
      safeStorage.setItem("SE_MASTER_OPERATORS", JSON.stringify(state.masterOperators));
      safeStorage.setItem("SE_MASTER_DATA_TS", String(Date.now()));
      if (typeof renderMasterOperatorsTable === "function") renderMasterOperatorsTable();
      if (typeof renderMpKontakProTable === "function") renderMpKontakProTable();
      console.log("[Supabase Sync] Kontak Produksi tersinkronisasi lengkap:", state.masterOperators.length, "kontak");
    }
  }
  return (state.masterOperators || []).length;
}
window.syncMasterOperatorsFromSupabase = syncMasterOperatorsFromSupabase;

async function syncMasterOperatorsManual(event) {
  if (event) event.preventDefault();
  if (!state.supabaseClient) {
    showToast("Koneksi Supabase belum aktif!", "error");
    return;
  }
  showToast("Menyinkronkan Kontak Produksi dari Cloud...", "info");
  try {
    const total = await syncMasterOperatorsFromSupabase(true);
    showToast(`Sinkron berhasil! Total ${total} Kontak Produksi aktif dari Supabase.`, "success");
  } catch (err) {
    console.error("[Manual Sync Kontak Pro Error]", err);
    showToast("Gagal menyinkronkan Kontak Produksi: " + (err.message || "Error"), "error");
  }
}
window.syncMasterOperatorsManual = syncMasterOperatorsManual;

// [Audit] Akun Pengguna punya TTL TERPISAH (12 Jam). Login & Lupa Password sudah memakai query 1-baris on-demand jika belum di cache.
const MASTER_USERS_TTL_MS = 12 * 60 * 60 * 1000; // 12 jam (hemat egress saat buka ulang aplikasi)
async function refreshMasterUsersFromSupabase(force = false, minIntervalMs = MASTER_USERS_TTL_MS) {
  if (!state.supabaseClient) return false;
  const lastTs = Number(safeStorage.getItem('SE_MASTER_USERS_TS') || 0);
  const hasUsers = Array.isArray(state.masterUsers) && state.masterUsers.length > 0;
  if (!force && hasUsers && (Date.now() - lastTs) < minIntervalMs) return false;
  if (window._usersRefreshInFlight) return window._usersRefreshInFlight; // cegah request dobel

  window._usersRefreshInFlight = (async () => {
    try {
      const supaUsers = await fetchEntireSupabaseTable('users', SUPABASE_USER_COLS, 'nrp');
      if (!Array.isArray(supaUsers)) return false;
      if (supaUsers.length === 0) {
        state.masterUsers = [];
        safeStorage.setItem('SE_MASTER_USERS', '[]');
      } else {
        state.masterUsers = supaUsers.map(su => ({
          id: su.id,
          nrp: su.nrp,
          nama: su.nama,
          role: su.role,
          jabatan: su.jabatan || 'Staff Operasional',
          noWa: su.no_wa || '',
          statusAktif: (su.status_aktif !== false)
        }));
        safeStorage.setItem('SE_MASTER_USERS', JSON.stringify(state.masterUsers));
      }
      safeStorage.setItem('SE_MASTER_USERS_TS', String(Date.now()));

      // Otomatis sinkronkan profil user aktif jika ada pembaruan data di Master Users
      if (state.currentUser && state.currentUser.nrp) {
        const curNrp = String(state.currentUser.nrp).trim().toUpperCase();
        const updatedProfile = state.masterUsers.find(u => String(u.nrp || '').trim().toUpperCase() === curNrp);
        if (updatedProfile) {
          state.currentUser.nama = updatedProfile.nama || state.currentUser.nama;
          state.currentUser.jabatan = updatedProfile.jabatan || state.currentUser.jabatan;
          state.currentUser.role = updatedProfile.role || state.currentUser.role;
          if (state.currentUser.jabatan) {
            const jLower = String(state.currentUser.jabatan).toLowerCase();
            if (jLower.includes('wash') || jLower.includes('cuci')) state.currentUser.role = 'washingman';
            else if (jLower.includes('oil') || jLower.includes('lube')) state.currentUser.role = 'oilman';
          }
          safeStorage.setItem('SE_SESSION_USER', JSON.stringify(state.currentUser));
          if (state.activeTab === 'dashboard' && typeof renderManpowerDashboard === 'function') {
            renderManpowerDashboard();
          }
        }
      }

      if (state.masterActiveSection === 'accounts' && typeof renderMasterAccountsTable === 'function') {
        renderMasterAccountsTable();
      }
      console.log('[Supabase Sync] Users tersinkronisasi lengkap:', state.masterUsers.length, 'pengguna');
      return true;
    } catch (e) {
      console.warn('[refreshMasterUsersFromSupabase Error]', e);
      return false;
    } finally {
      window._usersRefreshInFlight = null;
    }
  })();
  return window._usersRefreshInFlight;
}
window.refreshMasterUsersFromSupabase = refreshMasterUsersFromSupabase;

async function syncSupabaseMasterData(force = false, options = {}) {
  if (!state.supabaseClient) return;
  const skipHeavyMaster = Boolean(options && options.skipHeavyMaster);

  // A. Master Armada: TTL Cache 6 Jam Murni (0 HTTP request saat reload normal; force=true untuk Sync Manual)
  const MASTER_ARMADA_TTL_MS = 6 * 60 * 60 * 1000;
  const lastArmadaTs = Number(safeStorage.getItem('SE_MASTER_ARMADA_TS') || 0);
  let skipArmadaFetch = false;
  let pendingArmadaFp = null;
  if (!force && Array.isArray(state.masterArmada) && state.masterArmada.length > 0 && lastArmadaTs > 0 && (Date.now() - lastArmadaTs < MASTER_ARMADA_TTL_MS)) {
    skipArmadaFetch = true;
    console.log('[Supabase TTL OK] Master Armada fresh di lokal (0 request):', state.masterArmada.length, 'unit');
  } else if (!force && typeof checkSupabaseTableFingerprint === 'function') {
    const fpArm = await checkSupabaseTableFingerprint('SE_MASTER_ARMADA_FP', [{ table: 'master_armada', tsCol: 'updated_at' }]);
    if (fpArm.ok) pendingArmadaFp = fpArm.signature;
    if (Array.isArray(state.masterArmada) && state.masterArmada.length > 0 && fpArm.ok && fpArm.match) {
      try { safeStorage.setItem('SE_MASTER_ARMADA_TS', String(Date.now())); } catch (eTs) { }
      skipArmadaFetch = true;
      console.log('[Supabase Fingerprint OK] Master Armada identik dengan server:', state.masterArmada.length, 'unit');
    }
  }
  if (skipArmadaFetch) {
    // Cache lokal valid & identik dengan server
  } else if (state.supabaseClient) {
    try {
      const supaArmada = await fetchEntireSupabaseTable('master_armada', SUPABASE_ARMADA_COLS, 'unit');
      if (Array.isArray(supaArmada)) {
        if (supaArmada.length === 0) {
          state.masterArmada = [];
          const armSaved = safeStorage.setItem('SE_MASTER_ARMADA', '[]');
          safeStorage.setItem('SE_MASTER_ARMADA_TS', String(Date.now()));
          if (armSaved && pendingArmadaFp) saveSupabaseFingerprint('SE_MASTER_ARMADA_FP', pendingArmadaFp);
          if (typeof syncClusterAssignedFromMasterArmada === 'function') {
            await syncClusterAssignedFromMasterArmada(true);
          }
          if (state.masterActiveSection === 'armada' && typeof renderMasterArmadaTable === 'function') {
            renderMasterArmadaTable();
          }
          if (typeof debouncedRefreshUI === 'function') {
            debouncedRefreshUI();
          }
          console.log('[Supabase Sync] Master Armada di Supabase kosong. Cache lokal dibersihkan.');
        } else {
          state.masterArmada = supaArmada.map(a => ({
            id: a.id || ('ARM-' + a.unit),
            unit: a.unit,
            typeUnit: a.type_unit || a.typeUnit || (String(a.unit).toUpperCase().startsWith('WT') ? 'Water Truck' : 'Lubetruck'),
            cluster: (a.cluster || 'Selatan').replace(/^KGU\s+/i, '').trim(),
            status: a.status || 'Aktif',
            keterangan: a.keterangan || ''
          }));
          const armSaved = safeStorage.setItem('SE_MASTER_ARMADA', JSON.stringify(state.masterArmada));
          safeStorage.setItem('SE_MASTER_ARMADA_TS', String(Date.now()));
          if (armSaved && pendingArmadaFp) saveSupabaseFingerprint('SE_MASTER_ARMADA_FP', pendingArmadaFp);
          else if (!armSaved) safeStorage.removeItem('SE_MASTER_ARMADA_FP');
          if (typeof syncClusterAssignedFromMasterArmada === 'function') {
            await syncClusterAssignedFromMasterArmada(true); // PENTING: skipSupabaseUpsert = true!
          }
          if (state.masterActiveSection === 'armada' && typeof renderMasterArmadaTable === 'function') {
            renderMasterArmadaTable();
          }
          if (typeof renderManpowerDashboard === 'function') {
            renderManpowerDashboard();
          }
          if (state.activeTab === 'lt-schedule' && typeof renderLtScheduleTable === 'function') {
            renderLtScheduleTable();
          }
          if (state.activeTab === 'wt-schedule' && typeof renderWtScheduleTable === 'function') {
            renderWtScheduleTable();
          }
          if (typeof debouncedRefreshUI === 'function') {
            debouncedRefreshUI();
          }
          console.log('[Supabase Sync] Master Armada & Clusters tersinkronisasi lengkap:', supaArmada.length, 'unit');
        }
      }
    } catch (armErr) {
      console.warn('[Supabase Sync Master Armada Warning]', armErr);
    }
  }

  // B. Sinkronisasi Data Master Populasi Unit Lapangan (delegasikan ke Cek Fingerprint di loadUnitsFromSupabase)
  if (typeof loadUnitsFromSupabase === 'function') {
    await loadUnitsFromSupabase(force, false);
  }

  // Hemat Egress Boot Operator Lapangan: lewati sync users & ribuan master_operators saat auto-boot
  if (skipHeavyMaster && !force) {
    console.log('[Supabase Sync] Role lapangan melewati sync users & master_operators saat auto-boot.');
    return;
  }

  // E. Akun Pengguna: TTL terpisah (15 menit), dijalankan SEBELUM cek TTL Kontak agar tidak ikut tertahan
  try { await refreshMasterUsersFromSupabase(force); } catch (usrErr) { console.warn('[Users Sync Warning]', usrErr); }

  // Master Data TTL Cache (24 Jam) khusus untuk Kontak (ribuan baris)
  const savedMasterTs = Number(safeStorage.getItem('SE_MASTER_DATA_TS') || 0);
  const isMasterFresh = (Date.now() - savedMasterTs) < MASTER_DATA_TTL_MS;
  if (!force && isMasterFresh && Array.isArray(state.masterOperators) && state.masterOperators.length > 0) {
    console.log('[Supabase Cache TTL] Master Kontak & Users fresh dari cache lokal (TTL 12 Jam).');
    return;
  }

  try {
    // C. Sinkronisasi Data Master Kontak Produksi (Seluruh ribuan baris tanpa batas 1.000)
    await syncMasterOperatorsFromSupabase(force);
    // D. Sinkronisasi Armada Clusters (Terkoneksi langsung ke Master Data Armada)
    if (typeof syncClusterAssignedFromMasterArmada === 'function') {
      await syncClusterAssignedFromMasterArmada(true); // PENTING: skipSupabaseUpsert = true!
      console.log('[Supabase Sync] Armada Clusters tersinkronisasi murni dari Master Data Armada');
    }

    // E. Sinkronisasi Akun Pengguna (Users - Seluruh data tanpa batas 1.000)
    const supaUsers = null; // [Audit] users kini disinkronkan oleh refreshMasterUsersFromSupabase() di atas
    if (Array.isArray(supaUsers)) {
      if (supaUsers.length === 0) {
        state.masterUsers = [];
        safeStorage.setItem('SE_MASTER_USERS', '[]');
      } else {
        state.masterUsers = supaUsers.map(su => ({
          id: su.id,
          nrp: su.nrp,
          nama: su.nama,
          role: su.role,
          jabatan: su.jabatan || 'Staff Operasional',
          noWa: su.no_wa || '',
          statusAktif: (su.status_aktif !== false)
        }));
        safeStorage.setItem('SE_MASTER_USERS', JSON.stringify(state.masterUsers));
      }
      if (state.masterActiveSection === 'accounts' && typeof renderMasterAccountsTable === 'function') {
        renderMasterAccountsTable();
      }
      console.log('[Supabase Sync] Users tersinkronisasi lengkap:', state.masterUsers.length, 'pengguna');
    }

    safeStorage.setItem('SE_MASTER_DATA_TS', String(Date.now()));

    // F. Sinkronisasi Master Roster langsung dari Supabase HANYA jika force
    if (force) {
      await loadRosterFromSupabase(null, true);
    }
  } catch (err) {
    console.warn('[Supabase Master Data Sync Exception]', err);
  }
}

function saveSupabaseConfig() {
  const url = document.getElementById('cfg-supa-url')?.value?.trim();
  const key = document.getElementById('cfg-supa-key')?.value?.trim();
  if (!url || !key) {
    showToast('URL dan Public Key wajib diisi!', 'warning');
    return;
  }
  safeStorage.setItem('SE_SUPA_URL', url);
  safeStorage.setItem('SE_SUPA_KEY', key);
  if (typeof ensureSupabaseClient === 'function') ensureSupabaseClient(true);
  if (state.currentUser) initSupabase(true);
  toggleModal('settings-modal', false);
  showToast('Konfigurasi Supabase berhasil disimpan!', 'success');
}

function runAutoFillTest() {
  const unitNo = (document.getElementById('test-unit-no')?.value || '').trim().toUpperCase();
  const date = document.getElementById('test-date')?.value || '2026-09-27';
  const shift = parseInt(document.getElementById('test-shift')?.value || '1', 10);

  const resOpt = document.getElementById('test-res-opt');
  const resMp1 = document.getElementById('test-res-mp1');
  const resMp2 = document.getElementById('test-res-mp2');

  const masterUnit = state.masterUnits.find(u => u.lambung.toUpperCase() === unitNo);
  const cluster = masterUnit ? masterUnit.cluster : 'Selatan';

  const optMatches = state.masterRoster.filter(r => r.jenis === 'OPT' && r.tanggal === date && Number(r.shift) === shift);
  let optName = '-';
  const batanganOpt = optMatches.find(r => r.unit?.toUpperCase() === unitNo);

  if (batanganOpt && batanganOpt.kodeShift !== 'OOFF' && batanganOpt.kodeShift !== 'CCUTI') {
    optName = `${batanganOpt.nama} (Batangan)`;
  } else {
    const spareOpt = optMatches.find(r => r.isSpare && (r.unitEfektif?.toUpperCase() === unitNo || (r.kodeShift && r.kodeShift.includes(unitNo.slice(-3)))));
    if (spareOpt) {
      optName = `${spareOpt.nama} (Spare ${spareOpt.kodeShift})`;
    } else if (batanganOpt) {
      optName = `${batanganOpt.nama} (${batanganOpt.kodeShift} - Belum ada spare)`;
    }
  }

  const assignedArmada = (state.clusterLtAssigned && (state.clusterLtAssigned[cluster] || state.clusterLtAssigned[getParentCluster(cluster)])?.split(',')[0]?.trim()) || '-';
  const crew = getPersonnelForArmada(assignedArmada, cluster, shift, date);

  if (resOpt) resOpt.innerHTML = `<span class="font-bold">Nama OPT:</span> ${optName}`;
  if (resMp1) resMp1.innerHTML = `<span class="font-bold">Nama MP 1:</span> ${crew.mp1}`;
  if (resMp2) resMp2.innerHTML = `<span class="font-bold">Nama MP 2:</span> ${crew.mp2}`;

  showToast('Simulasi pencarian roster selesai dijalankan!', 'info');
}

function ensureUnitFormTypeOptions(selectedType = '') {
  const sel = document.getElementById('unit-form-type');
  if (!sel) return;
  const existingValues = new Set(Array.from(sel.querySelectorAll('option')).map(o => (o.value || '').toUpperCase()));
  const allTypes = [...new Set((state.masterUnits || []).map(u => (u.type || '').trim()).filter(Boolean))].sort();
  let dynGroup = document.getElementById('unit-form-type-dynamic-group');
  if (!dynGroup) {
    dynGroup = document.createElement('optgroup');
    dynGroup.id = 'unit-form-type-dynamic-group';
    dynGroup.label = 'Tipe Unit Master Lainnya';
    sel.appendChild(dynGroup);
  }
  allTypes.forEach(t => {
    if (!existingValues.has(t.toUpperCase())) {
      const opt = document.createElement('option');
      opt.value = t;
      opt.textContent = t;
      dynGroup.appendChild(opt);
      existingValues.add(t.toUpperCase());
    }
  });
  if (selectedType && !existingValues.has(selectedType.toUpperCase())) {
    const opt = document.createElement('option');
    opt.value = selectedType;
    opt.textContent = selectedType;
    dynGroup.appendChild(opt);
    existingValues.add(selectedType.toUpperCase());
  }
}

function openAddUnitModal() {
  const modal = document.getElementById('modal-unit-form');
  if (!modal) return;
  ensureUnitFormTypeOptions('');
  document.getElementById('unit-form-id').value = '';
  document.getElementById('unit-modal-title').textContent = 'Tambah Unit Baru';
  document.getElementById('unit-form-type').value = 'PC210-10M0';
  document.getElementById('unit-form-lambung').value = '';
  document.getElementById('unit-form-kategori').value = 'coal';
  document.getElementById('unit-form-cluster').value = 'Selatan';
  document.getElementById('unit-form-lokasi').value = '';
  document.getElementById('unit-form-status').value = 'true';
  toggleModal('modal-unit-form', true);
}

function openEditUnitModal(id) {
  const unit = (state.masterUnits || []).find(u => String(u.id) === String(id));
  if (!unit) return;
  ensureUnitFormTypeOptions(unit.type || '');
  document.getElementById('unit-form-id').value = unit.id;
  document.getElementById('unit-modal-title').textContent = 'Edit Unit Lapangan';
  document.getElementById('unit-form-type').value = unit.type;
  document.getElementById('unit-form-lambung').value = unit.lambung;
  document.getElementById('unit-form-kategori').value = String(unit.kategori || 'coal').toLowerCase();
  const clusterSel = document.getElementById('unit-form-cluster');
  if (clusterSel) {
    const cleanCluster = String(unit.cluster || 'Selatan').replace(/^KGU\s+/i, '').trim() || 'Selatan';
    clusterSel.value = cleanCluster;
    if (!clusterSel.value && typeof getParentCluster === 'function') {
      clusterSel.value = getParentCluster(cleanCluster) || 'Selatan';
    }
  }
  document.getElementById('unit-form-lokasi').value = unit.lokasi || '';
  document.getElementById('unit-form-status').value = String(unit.statusAktif !== false);
  toggleModal('modal-unit-form', true);
}

async function handleSaveUnit(event) {
  if (event) event.preventDefault();
  if (state.currentUser?.role !== 'admin') {
    showToast('Akses ditolak: Hanya Admin yang dapat mengelola Data Master Populasi Unit!', 'error');
    return;
  }
  const id = document.getElementById('unit-form-id')?.value;
  const type = document.getElementById('unit-form-type')?.value;
  const lambung = document.getElementById('unit-form-lambung')?.value?.trim().toUpperCase();
  const kategori = document.getElementById('unit-form-kategori')?.value;
  const cluster = document.getElementById('unit-form-cluster')?.value;
  const lokasi = document.getElementById('unit-form-lokasi')?.value?.trim().toUpperCase() || '-';
  const statusAktif = (document.getElementById('unit-form-status')?.value === 'true');

  if (!lambung) {
    showToast('Nomor lambung unit wajib diisi!', 'warning');
    return;
  }

  if (!state.masterUnits) state.masterUnits = [];
  let targetUnit = null;

  // Cari berdasarkan ID atau nomor lambung yang sama
  const existingById = id ? state.masterUnits.find(item => String(item.id) === String(id)) : null;
  const existingByLambung = state.masterUnits.find(item => (item.lambung || '').toUpperCase() === lambung);
  const existing = existingById || existingByLambung;
  const oldCluster = existing ? (existing.cluster || '') : '';
  const normP = (c) => String((typeof getParentCluster === 'function') ? getParentCluster(c) : String(c || '').replace(/^KGU\s+/i, '').trim()).trim().toLowerCase();
  const isClusterMoved = Boolean(oldCluster && cluster && normP(oldCluster) !== normP(cluster));
  const nowIso = new Date().toISOString();

  if (existing) {
    existing.type = type;
    existing.lambung = lambung;
    existing.kategori = kategori;
    existing.cluster = cluster;
    existing.lokasi = lokasi;
    existing.statusAktif = statusAktif;
    existing.updatedAt = nowIso;
    targetUnit = existing;
    showToast(`Unit ${lambung} berhasil diperbarui di populasi!`, 'success');
  } else {
    const newUnit = {
      id: 'UNIT-' + lambung,
      type,
      lambung,
      kategori,
      cluster,
      lokasi,
      statusAktif,
      updatedAt: nowIso
    };
    state.masterUnits.push(newUnit);
    targetUnit = newUnit;
    showToast(`Unit baru ${lambung} berhasil ditambahkan ke populasi!`, 'success');
  }

  // Simpan langsung ke Local Storage browser
  if (typeof safeSaveMasterUnitsToStorage === 'function') {
    safeSaveMasterUnitsToStorage({ updateTs: true, invalidateFp: true });
  } else {
    safeStorage.setItem('SE_MASTER_UNITS', JSON.stringify(state.masterUnits));
  }

  // Sinkronisasi Supabase tabel master_units
  if (state.supabaseClient && targetUnit) {
    try {
      const payload = {
        no_lambung: targetUnit.lambung,
        type_model: targetUnit.type,
        kategori: targetUnit.kategori,
        cluster: targetUnit.cluster,
        lokasi: targetUnit.lokasi,
        status: targetUnit.statusAktif ? 'Operasi' : 'Breakdown',
        status_aktif: targetUnit.statusAktif,
        updated_at: nowIso
      };
      if (targetUnit.id && !String(targetUnit.id).startsWith('U-') && !String(targetUnit.id).startsWith('UNIT-')) {
        payload.id = targetUnit.id;
      }
      const { data, error } = await state.supabaseClient
        .from('master_units')
        .upsert(payload, { onConflict: 'no_lambung' })
        .select('id, no_lambung, updated_at');

      if (error) {
        console.error('[Supabase Unit Upsert Error]', error);
        showToast('Peringatan: Gagal simpan ke Supabase (' + error.message + ')', 'warning');
      } else {
        if (data && data[0]) {
          if (data[0].id) targetUnit.id = data[0].id;
          targetUnit.updatedAt = data[0].updated_at || nowIso;
          if (typeof safeSaveMasterUnitsToStorage === 'function') {
            safeSaveMasterUnitsToStorage({ updateTs: true, invalidateFp: true });
          } else {
            safeStorage.setItem('SE_MASTER_UNITS', JSON.stringify(state.masterUnits));
          }
        }
        console.log('[Supabase Unit Upsert OK]', targetUnit.lambung);
        showToast(`Unit ${lambung} tersimpan di Cloud Supabase!`, 'success');
      }
    } catch (supaErr) {
      console.warn('[Supabase Unit Upsert Exception]', supaErr);
    }
  }

  // Propagasi otomatis ke seluruh jadwal aktif unit ini (Shift 1, Shift 2, dll)
  if (typeof propagateUnitLocationAndCluster === 'function' && lambung) {
    await propagateUnitLocationAndCluster(lambung, cluster, lokasi, true, isClusterMoved);
  }

  toggleModal('modal-unit-form', false);
  if (typeof populateOrderUnitsDatalist === 'function') populateOrderUnitsDatalist();
  if (typeof notifyDataChanged === 'function') notifyDataChanged();
  if (typeof renderMasterUnitsTable === 'function') renderMasterUnitsTable();
}

function downloadMasterUnitsTemplate() {
  showToast('Membuat template Excel Populasi Unit...', 'info');
  const headers = ['NO', 'TIPE UNIT', 'NO LAMBUNG', 'KATEGORI', 'CLUSTER', 'LOKASI', 'STATUS OPERASIONAL'];
  const sampleData = [
    ['1', 'PC210-10M0', 'EX001', 'coal', 'Selatan', 'BALANAI', 'Aktif'],
    ['2', 'D85ESS-2', 'DZ001', 'non_coal', 'Tengah', 'FRONT RAJAWALI', 'Aktif'],
    ['3', 'PC300-8', 'EX002', 'coal', 'Utara', 'PIT 1 UTARA', 'Aktif'],
    ['4', 'GD705-5', 'GR001', 'non_coal', 'Selatan', 'JALAN HAULING', 'Aktif']
  ];

  let excelBlob = null;
  if (typeof XLSX !== 'undefined') {
    try {
      const ws = XLSX.utils.aoa_to_sheet([headers, ...sampleData]);
      ws['!cols'] = [{ wch: 6 }, { wch: 16 }, { wch: 14 }, { wch: 14 }, { wch: 14 }, { wch: 20 }, { wch: 20 }];
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'POPULASI_UNIT');
      const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
      excelBlob = new Blob([wbout], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    } catch (err) {
      console.warn('[Units Template] SheetJS build error:', err);
    }
  }

  const csvContent = [headers, ...sampleData].map(row => row.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
  triggerUniversalDownload({
    fileName: 'TEMPLATE_POPULASI_UNIT_SE_MANAGEMENT.xlsx',
    staticPath: './TEMPLATE_POPULASI_UNIT_SE_MANAGEMENT.xlsx',
    blobData: excelBlob,
    csvContent: csvContent
  });
  showToast('Template Excel Populasi Unit berhasil diunduh!', 'success');
}

function handleUnitsImportFile(e) {
  const files = e.target.files;
  if (files && files.length > 0) {
    processUnitsFile(files[0]);
  }
}

function processUnitsFile(file) {
  const fileLabel = document.getElementById('units-import-file-label');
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
      let colType = -1;
      let colLambung = -1;
      let colKat = -1;
      let colCluster = -1;
      let colLokasi = -1;
      let colStatus = -1;

      for (let r = 0; r < Math.min(rawRows.length, 5); r++) {
        const rowUpper = rawRows[r].map(c => String(c).trim().toUpperCase());
        const lambungIdx = rowUpper.findIndex(c => c.includes('LAMBUNG') || c.includes('UNIT NO') || c.includes('NO UNIT'));
        if (lambungIdx !== -1) {
          headerRowIdx = r;
          colLambung = lambungIdx;
          colType = rowUpper.findIndex(c => c.includes('TIPE') || c.includes('TYPE') || c.includes('MODEL'));
          colKat = rowUpper.findIndex(c => c.includes('KATEGORI') || c.includes('CATEGORY'));
          colCluster = rowUpper.findIndex(c => c.includes('CLUSTER') || c.includes('AREA'));
          colLokasi = rowUpper.findIndex(c => c.includes('LOKASI') || c.includes('LOCATION') || c.includes('PIT'));
          colStatus = rowUpper.findIndex(c => c.includes('STATUS'));
          break;
        }
      }

      if (headerRowIdx === -1) {
        headerRowIdx = 0;
        colType = 1;
        colLambung = 2;
        colKat = 3;
        colCluster = 4;
        colLokasi = 5;
        colStatus = 6;
      }

      const parsedList = [];
      for (let r = headerRowIdx + 1; r < rawRows.length; r++) {
        const row = rawRows[r];
        if (!row || row.length === 0) continue;

        const lambung = String(row[colLambung] || '').trim().toUpperCase();
        if (!lambung || lambung === '-' || lambung.startsWith('NO')) continue;

        const type = String(row[colType] || 'PC210-10M0').trim().toUpperCase();
        let kategori = String(row[colKat] || 'coal').trim().toLowerCase();
        if (kategori.includes('non')) kategori = 'non_coal';
        else if (kategori.includes('coal')) kategori = 'coal';
        else kategori = 'non_coal';

        let cluster = String(row[colCluster] || 'Selatan').trim();
        const cUpper = cluster.toUpperCase();
        if (cUpper.includes('WORKSHOP')) cluster = 'Workshop';
        else if (cUpper.includes('HRM') && cUpper.includes('UTARA')) cluster = 'HRM Utara';
        else if (cUpper.includes('HRM')) cluster = 'HRM Selatan';
        else if (cUpper.includes('OUTPIT') && cUpper.includes('TENGAH')) cluster = 'Outpit Tengah';
        else if (cUpper.includes('OUTPIT') && cUpper.includes('UTARA')) cluster = 'Outpit Utara';
        else if (cUpper.includes('OUTPIT')) cluster = 'Outpit Selatan';
        else if (cUpper.includes('SELATAN')) cluster = 'Selatan';
        else if (cUpper.includes('TENGAH')) cluster = 'Tengah';
        else if (cUpper.includes('UTARA')) cluster = 'Utara';
        else if (cUpper.includes('ROM')) cluster = 'ROM';
        else cluster = 'Selatan';

        const lokasi = (colLokasi !== -1 && row[colLokasi]) ? String(row[colLokasi]).trim().toUpperCase() : '-';

        const statusStr = String(row[colStatus] || 'Aktif').trim().toUpperCase();
        const statusAktif = !statusStr.includes('NON') && !statusStr.includes('STANDBY');

        const isExisting = (state.masterUnits || []).some(u => String(u.lambung || '').toUpperCase() === lambung);

        parsedList.push({
          id: 'U-' + String(Date.now()).slice(-5) + r,
          type: type || 'PC210-10M0',
          lambung,
          kategori,
          cluster,
          lokasi: lokasi || '-',
          statusAktif,
          isUpdate: isExisting
        });
      }

      if (parsedList.length === 0) {
        showToast('Tidak ada data nomor lambung unit yang valid dalam file!', 'warning');
        return;
      }

      state.parsedUnitsImportData = parsedList;
      renderUnitsImportPreview();
      showToast(`Berhasil membaca ${parsedList.length} data unit dari file Excel!`, 'success');
    } catch (err) {
      console.error(err);
      showToast('Gagal memproses file Excel!', 'error');
    }
  };
  reader.readAsBinaryString(file);
}

function renderUnitsImportPreview() {
  const previewBox = document.getElementById('units-import-preview-box');
  const countEl = document.getElementById('units-import-preview-count');
  const tbody = document.getElementById('units-import-preview-tbody');
  const saveBtn = document.getElementById('btn-save-imported-units');

  if (!previewBox || !tbody) return;

  const list = state.parsedUnitsImportData;
  if (countEl) countEl.textContent = `Pratinjau Data Unit (${list.length} unit siap disimpan):`;

  tbody.innerHTML = '';
  list.forEach((u, idx) => {
    const tr = document.createElement('tr');
    tr.className = 'hover:bg-slate-50 transition font-medium';
    tr.innerHTML = `
      <td class="py-2 px-3 text-center font-mono text-[11px] text-slate-400">${idx + 1}</td>
      <td class="py-2 px-3 font-bold text-slate-900">${escapeHtml(u.type)}</td>
      <td class="py-2 px-3 font-mono font-black text-slate-900">${escapeHtml(u.lambung)}</td>
      <td class="py-2 px-3">
        <span class="inline-block px-2 py-0.2 rounded-full text-[9px] font-bold ${u.kategori === 'coal' ? 'bg-amber-100 text-amber-900' : 'bg-slate-100 text-slate-700'}">
          ${escapeHtml(u.kategori.toUpperCase())}
        </span>
      </td>
      <td class="py-2 px-3">${formatClusterLabel(u.cluster)}</td>
      <td class="py-2 px-3 font-mono font-bold text-slate-800">${escapeHtml(u.lokasi || '-')}</td>
      <td class="py-2 px-3 text-center">
        <span class="inline-block px-2 py-0.2 rounded-full text-[9px] font-bold ${u.isUpdate ? 'bg-blue-100 text-blue-800' : 'bg-emerald-100 text-emerald-800'}">
          ${u.isUpdate ? 'Update Data' : '+ Unit Baru'}
        </span>
      </td>
    `;
    tbody.appendChild(tr);
  });

  previewBox.classList.remove('hidden');
  if (saveBtn) saveBtn.disabled = (list.length === 0);
}

// Duplicate saveImportedUnits dihapus (menggunakan versi utama di atas)

function promptDeleteMasterUnit(id) {
  const idStr = String(id);
  state.currentDeletingUnitId = idStr;
  const u = (state.masterUnits || []).find(item => String(item.id) === idStr || (item.lambung && String(item.lambung).toUpperCase() === idStr.toUpperCase()));
  const descEl = document.getElementById('delete-unit-confirm-desc');
  if (descEl && u) {
    descEl.textContent = `Apakah Anda yakin ingin menghapus unit ${u.lambung} (${u.type}) dari database populasi unit?`;
  }
  toggleModal('modal-confirm-delete-unit', true);
}

async function executeDeleteMasterUnit() {
  const idStr = String(state.currentDeletingUnitId || '');
  if (!idStr) return;
  const targetUnit = (state.masterUnits || []).find(u => String(u.id) === idStr || (u.lambung && String(u.lambung).toUpperCase() === idStr.toUpperCase()));
  const targetId = targetUnit ? targetUnit.id : idStr;
  const targetLambung = targetUnit ? targetUnit.lambung : idStr;

  state.masterUnits = (state.masterUnits || []).filter(u => String(u.id) !== idStr && (!targetLambung || String(u.lambung).toUpperCase() !== String(targetLambung).toUpperCase()));
  if (typeof safeSaveMasterUnitsToStorage === 'function') {
    safeSaveMasterUnitsToStorage({ updateTs: true, invalidateFp: true });
  } else {
    safeStorage.setItem('SE_MASTER_UNITS', JSON.stringify(state.masterUnits));
    safeStorage.removeItem('SE_MASTER_UNITS_FP');
  }

  if (state.supabaseClient) {
    try {
      if (targetId) {
        await state.supabaseClient.from('master_units').delete().eq('id', targetId);
      }
      if (targetLambung) {
        await state.supabaseClient.from('master_units').delete().eq('no_lambung', targetLambung);
      }
      console.log('[Supabase Delete Master Unit OK]', targetId, targetLambung);
    } catch (supaErr) {
      console.error('[Supabase Delete Master Unit Error]', supaErr);
    }
  }

  state.currentDeletingUnitId = null;
  toggleModal('modal-confirm-delete-unit', false);
  showToast(`Unit ${targetLambung || ''} berhasil dihapus dari populasi!`, 'info');

  renderMasterUnitsTable();
  if (typeof notifyDataChanged === 'function') notifyDataChanged();
}

function deleteMasterUnit(id) {
  promptDeleteMasterUnit(id);
}


// ========================================================================
// LOGIKA IMPORT AKUN PENGGUNA VIA EXCEL
// ========================================================================
function openImportAccountsModal() {
  if (state.currentUser?.role !== 'admin') {
    showToast('Akses ditolak: Hanya Admin yang dapat mengimpor Akun Pengguna!', 'error');
    return;
  }
  state.parsedAccountsImportData = [];
  const fileInput = document.getElementById('input-accounts-import-file');
  if (fileInput) fileInput.value = '';
  const fileLabel = document.getElementById('accounts-import-file-label');
  if (fileLabel) fileLabel.textContent = 'Mendukung format .xlsx, .xls, atau .csv (Maksimal 10MB)';
  const previewBox = document.getElementById('accounts-import-preview-box');
  if (previewBox) previewBox.classList.add('hidden');
  const saveBtn = document.getElementById('btn-save-imported-accounts');
  if (saveBtn) saveBtn.disabled = true;

  toggleModal('modal-import-accounts', true);
}

function downloadMasterAccountsTemplate() {
  showToast('Membuat template Excel Akun Pengguna...', 'info');
  const headers = ['NO', 'NRP', 'NAMA', 'ROLE', 'JABATAN', 'PASSWORD', 'NO WA'];
  const sampleData = [
    ['1', 'ADMIN01', 'Admin Operasional', 'admin', 'Admin / Planner', 'admin123', '081234567891'],
    ['2', 'BC01', 'Operator Base Control', 'basecontrol', 'Radio Room / Dispatcher', 'bsc123', '081234567892'],
    ['3', 'USER01', 'User Lapangan', 'user', 'Foreman / Pengawas Plant', 'user123', '081234567893'],
    ['4', 'OM1001', 'Budi Santoso', 'oilman', 'Crew Lube Truck', 'om123', '081234567894'],
    ['5', 'WM2001', 'Dedi Prasetyo', 'washingman', 'Crew Water Truck', 'wm123', '081234567895']
  ];

  let excelBlob = null;
  if (typeof XLSX !== 'undefined') {
    try {
      const ws = XLSX.utils.aoa_to_sheet([headers, ...sampleData]);
      ws['!cols'] = [{ wch: 6 }, { wch: 14 }, { wch: 24 }, { wch: 16 }, { wch: 26 }, { wch: 16 }, { wch: 18 }];
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'AKUN_PENGGUNA');
      const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
      excelBlob = new Blob([wbout], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    } catch (err) {
      console.warn('[Accounts Template] SheetJS build error:', err);
    }
  }

  const csvContent = [headers, ...sampleData].map(row => row.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
  triggerUniversalDownload({
    fileName: 'TEMPLATE_AKUN_PEGAWAI_SE_MANAGEMENT.xlsx',
    staticPath: './TEMPLATE_AKUN_PEGAWAI_SE_MANAGEMENT.xlsx',
    blobData: excelBlob,
    csvContent: csvContent
  });
  showToast('Template Excel Akun Pengguna berhasil diunduh!', 'success');
}

function handleAccountsDragOver(e) {
  if (e && e.preventDefault) e.preventDefault();
  const dropZone = document.getElementById('accounts-import-drop-zone');
  if (dropZone) dropZone.classList.add('border-emerald-500', 'bg-emerald-50/50');
}

function handleAccountsDragLeave(e) {
  if (e && e.preventDefault) e.preventDefault();
  const dropZone = document.getElementById('accounts-import-drop-zone');
  if (dropZone) dropZone.classList.remove('border-emerald-500', 'bg-emerald-50/50');
}

function handleAccountsDropFile(e) {
  if (e && e.preventDefault) e.preventDefault();
  const dropZone = document.getElementById('accounts-import-drop-zone');
  if (dropZone) dropZone.classList.remove('border-emerald-500', 'bg-emerald-50/50');
  const files = e.dataTransfer?.files;
  if (files && files.length > 0) processAccountsFile(files[0]);
}

function handleAccountsImportFile(e) {
  const files = e.target.files;
  if (files && files.length > 0) processAccountsFile(files[0]);
}

function processAccountsFile(file) {
  const fileLabel = document.getElementById('accounts-import-file-label');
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
      let colRole = -1;
      let colJabatan = -1;
      let colPass = -1;
      let colWa = -1;

      for (let r = 0; r < Math.min(rawRows.length, 5); r++) {
        const rowUpper = rawRows[r].map(c => String(c).trim().toUpperCase());
        const nrpIdx = rowUpper.findIndex(c => c.includes('NRP') || c.includes('NIK') || c.includes('USERNAME'));
        const namaIdx = rowUpper.findIndex(c => c.includes('NAMA'));
        if (nrpIdx !== -1 && namaIdx !== -1) {
          headerRowIdx = r;
          colNrp = nrpIdx;
          colNama = namaIdx;
          colRole = rowUpper.findIndex(c => c.includes('ROLE') || c.includes('HAK AKSES') || c.includes('AKSES'));
          colJabatan = rowUpper.findIndex(c => c.includes('JABATAN') || c.includes('POSISI'));
          colPass = rowUpper.findIndex(c => c.includes('PASSWORD') || c.includes('PASS') || c.includes('PIN') || c.includes('SANDI'));
          colWa = rowUpper.findIndex((c, idx) => {
            if (idx === colNrp || idx === colNama || idx === colRole || idx === colJabatan || idx === colPass) return false;
            if (c === 'NO' || c === 'NO.' || c === 'NOMOR' || c === '#' || c === 'NO URUT') return false;
            return c.includes('WA') || c.includes('WHATSAPP') || c.includes('TELP') || c.includes('HP') || c.includes('KONTAK');
          });
          break;
        }
      }

      if (headerRowIdx === -1) {
        headerRowIdx = 0;
        colNrp = 1;
        colNama = 2;
        colRole = 3;
        colJabatan = 4;
        colPass = 5;
        colWa = 6;
      }

      const parsedList = [];
      for (let r = headerRowIdx + 1; r < rawRows.length; r++) {
        const row = rawRows[r];
        if (!row || row.length === 0) continue;

        const nrp = String(row[colNrp] || '').trim().toUpperCase();
        const nama = String(row[colNama] || '').trim();
        if (!nrp || !nama || nrp === '-' || nrp.startsWith('NO')) continue;

        let rawRole = (colRole !== -1 && row[colRole]) ? String(row[colRole]).trim().toLowerCase() : 'user';
        let role = 'user';
        if (rawRole.includes('admin')) role = 'admin';
        else if (rawRole.includes('planner')) role = 'planner';
        else if (rawRole === 'gl' || rawRole.includes('group leader') || rawRole.includes('group_leader')) role = 'gl';
        else if (rawRole.includes('base') || rawRole.includes('bc') || rawRole.includes('dispatcher')) role = 'basecontrol';
        else if (rawRole.includes('track')) role = 'track';
        else if (rawRole.includes('oil') || rawRole.includes('lube') || rawRole.includes('lt')) role = 'oilman';
        else if (rawRole.includes('wash') || rawRole.includes('cuci') || rawRole.includes('wt')) role = 'washingman';
        else role = 'user';

        let jabatan = (colJabatan !== -1 && row[colJabatan]) ? String(row[colJabatan]).trim() : '';
        if (!jabatan) {
          if (role === 'admin') jabatan = 'Admin / Planner';
          else if (role === 'planner') jabatan = 'Planner';
          else if (role === 'gl') jabatan = 'Group Leader (GL)';
          else if (role === 'basecontrol') role = 'basecontrol', jabatan = 'Radio Room / Dispatcher';
          else if (role === 'oilman') jabatan = 'Crew Lube Truck';
          else if (role === 'washingman') jabatan = 'Crew Water Truck';
          else jabatan = 'User Pemohon / Driver';
        }

        let password = (colPass !== -1 && row[colPass]) ? String(row[colPass]).trim() : '';
        if (!password) password = '123456';

        let noWa = (colWa !== -1 && row[colWa] !== undefined && row[colWa] !== null) ? String(row[colWa]).trim() : '';
        if (/^8\d{8,12}$/.test(noWa)) noWa = '0' + noWa;

        const isExisting = (state.masterUsers || []).some(u => (u.nrp || '').toUpperCase() === nrp);

        parsedList.push({
          nrp,
          nama,
          role,
          jabatan,
          password,
          noWa,
          statusAktif: true,
          isUpdate: isExisting
        });
      }

      if (parsedList.length === 0) {
        showToast('Tidak ada data akun yang valid dalam file!', 'warning');
        return;
      }

      state.parsedAccountsImportData = parsedList;
      renderAccountsImportPreview();
      showToast(`Berhasil membaca ${parsedList.length} data akun dari file Excel!`, 'success');
    } catch (err) {
      console.error(err);
      showToast('Gagal memproses file Excel!', 'error');
    }
  };
  reader.readAsBinaryString(file);
}

function renderAccountsImportPreview() {
  const previewBox = document.getElementById('accounts-import-preview-box');
  const countEl = document.getElementById('accounts-import-preview-count');
  const tbody = document.getElementById('accounts-import-preview-tbody');
  const saveBtn = document.getElementById('btn-save-imported-accounts');

  if (!previewBox || !tbody) return;

  const list = state.parsedAccountsImportData || [];
  if (countEl) countEl.textContent = `Pratinjau Data Akun (${list.length} akun siap disimpan):`;

  tbody.innerHTML = '';
  list.forEach((acc, idx) => {
    const tr = document.createElement('tr');
    tr.className = 'hover:bg-slate-50 transition font-medium';
    tr.innerHTML = `
      <td class="py-2 px-3 text-center font-mono text-[11px] text-slate-400">${idx + 1}</td>
      <td class="py-2 px-3 font-mono font-black text-slate-900">${acc.nrp}</td>
      <td class="py-2 px-3 font-bold text-slate-900">${acc.nama}</td>
      <td class="py-2 px-3">
        <span class="px-2 py-0.5 rounded-full text-[9px] font-bold ${acc.role === 'admin' ? 'bg-purple-100 text-purple-800' :
        acc.role === 'planner' ? 'bg-indigo-100 text-indigo-800' :
          acc.role === 'gl' ? 'bg-violet-100 text-violet-800' :
          acc.role === 'basecontrol' ? 'bg-amber-100 text-amber-800' :
            acc.role === 'track' ? 'bg-teal-100 text-teal-800' :
              acc.role === 'oilman' ? 'bg-emerald-100 text-emerald-800' :
                acc.role === 'washingman' ? 'bg-cyan-100 text-cyan-800' : 'bg-slate-100 text-slate-800'
      }">${acc.role}</span>
      </td>
      <td class="py-2 px-3 text-slate-600">${acc.jabatan}</td>
      <td class="py-2 px-3 font-mono text-slate-500 text-[11px]">${acc.password}</td>
      <td class="py-2 px-3 text-center">
        <span class="inline-block px-2 py-0.2 rounded-full text-[9px] font-bold ${acc.isUpdate ? 'bg-blue-100 text-blue-800' : 'bg-emerald-100 text-emerald-800'}">
          ${acc.isUpdate ? 'Update Akun' : '+ Akun Baru'}
        </span>
      </td>
    `;
    tbody.appendChild(tr);
  });

  previewBox.classList.remove('hidden');
  if (saveBtn) saveBtn.disabled = (list.length === 0);
}

async function saveImportedAccounts() {
  const list = state.parsedAccountsImportData;
  if (!list || list.length === 0) return;

  let newCount = 0;
  let updateCount = 0;
  const supaUpsertPayload = [];

  list.forEach(item => {
    const existingIdx = (state.masterUsers || []).findIndex(u => (u.nrp || '').toUpperCase() === item.nrp.toUpperCase());
    if (existingIdx !== -1) {
      state.masterUsers[existingIdx].nama = item.nama;
      state.masterUsers[existingIdx].role = item.role;
      state.masterUsers[existingIdx].jabatan = item.jabatan;
      state.masterUsers[existingIdx].password = item.password;
      if (item.noWa) state.masterUsers[existingIdx].noWa = item.noWa;
      state.masterUsers[existingIdx].statusAktif = true;
      updateCount++;
    } else {
      state.masterUsers.push({
        id: 'USR-' + item.nrp,
        nrp: item.nrp,
        nama: item.nama,
        role: item.role,
        jabatan: item.jabatan,
        password: item.password,
        noWa: item.noWa,
        statusAktif: true
      });
      newCount++;
    }

    supaUpsertPayload.push({
      nrp: item.nrp,
      nama: item.nama,
      role: item.role,
      jabatan: item.jabatan,
      password: item.password,
      no_wa: item.noWa || null,
      status_aktif: true,
      updated_at: new Date().toISOString()
    });
  });

  // Simpan ke local storage
  safeStorage.setItem('SE_MASTER_USERS', JSON.stringify(state.masterUsers));

  // Simpan langsung ke Supabase tabel users jika online
  if (state.supabaseClient && supaUpsertPayload.length > 0) {
    try {
      const chunkSize = 100;
      for (let i = 0; i < supaUpsertPayload.length; i += chunkSize) {
        const chunk = supaUpsertPayload.slice(i, i + chunkSize);
        await state.supabaseClient.from('users').upsert(chunk, { onConflict: 'nrp' });
      }
      console.log('[Supabase Sync] Akun Pengguna berhasil diupsert ke Supabase:', supaUpsertPayload.length);
    } catch (supaErr) {
      console.error('[Supabase Sync Users Error]', supaErr);
    }
  }

  toggleModal('modal-import-accounts', false);
  showToast(`Sukses import: ${newCount} akun baru dibuat, ${updateCount} akun diperbarui!`, 'success');
  if (typeof notifyDataChanged === 'function') notifyDataChanged();
  renderMasterAccountsTable();
}

// ========================================================================
// MANAJEMEN AKUN PEGAWAI: PENCARIAN, EDIT, HAPUS & BULK ACTIONS
// ========================================================================
function findMasterUser(identifier) {
  if (!identifier) return null;
  const str = String(identifier).trim().toLowerCase();
  return (state.masterUsers || []).find(u =>
    (u.nrp && String(u.nrp).toLowerCase() === str) ||
    (u.id !== undefined && u.id !== null && String(u.id).toLowerCase() === str)
  );
}

function updateBulkAccountToolbar(count) {
  const bar = document.getElementById('bulk-account-bar');
  const countEl = document.getElementById('selected-account-count');
  if (countEl) countEl.textContent = count;
  if (bar) {
    if (count > 0) bar.classList.remove('hidden');
    else bar.classList.add('hidden');
  }
}

function handleAccountRowCheck(userKey, isChecked) {
  if (!state.selectedAccountNrps) state.selectedAccountNrps = new Set();
  if (isChecked) state.selectedAccountNrps.add(String(userKey));
  else state.selectedAccountNrps.delete(String(userKey));
  renderMasterAccountsTable();
}

function toggleSelectAllAccounts(checked) {
  if (!state.selectedAccountNrps) state.selectedAccountNrps = new Set();
  const roleFilter = (typeof getEffectiveFilterValue === 'function')
    ? getEffectiveFilterValue('master-accounts', 'filter-account-role', 'ALL')
    : (document.getElementById('filter-account-role')?.value || 'ALL');
  const search = (document.getElementById('search-account-input')?.value || '').toLowerCase().trim();
  let list = Array.isArray(state.masterUsers) ? [...state.masterUsers] : [];
  if (roleFilter !== 'ALL') list = list.filter(u => u.role === roleFilter);
  if (search) list = list.filter(u => (u.nrp && u.nrp.toLowerCase().includes(search)) || (u.nama && u.nama.toLowerCase().includes(search)));

  if (checked) {
    list.forEach(u => state.selectedAccountNrps.add(String(u.nrp || u.id)));
  } else {
    list.forEach(u => state.selectedAccountNrps.delete(String(u.nrp || u.id)));
  }
  renderMasterAccountsTable();
}

function clearAccountSelection() {
  if (state.selectedAccountNrps) state.selectedAccountNrps.clear();
  const masterCheckbox = document.getElementById('check-all-accounts');
  if (masterCheckbox) masterCheckbox.checked = false;
  updateBulkAccountToolbar(0);
  renderMasterAccountsTable();
}

const ACCOUNT_ROLE_OPTIONS = [
  { value: 'admin', label: 'Administrasi' },
  { value: 'planner', label: 'Planner' },
  { value: 'gl', label: 'GL (Group Leader)' },
  { value: 'basecontrol', label: 'Base Control' },
  { value: 'cmc', label: 'CMC' },
  { value: 'track', label: 'Track' },
  { value: 'user', label: 'User' },
  { value: 'oilman', label: 'Oilman' },
  { value: 'washingman', label: 'Washingman' }
];

function _syncSingleRoleSelect(el, prefixOption) {
  if (!el) return;
  const prevVal = el.value;
  const options = prefixOption ? [prefixOption, ...ACCOUNT_ROLE_OPTIONS] : ACCOUNT_ROLE_OPTIONS;
  el.innerHTML = options.map(o => `<option value="${o.value}">${o.label}</option>`).join('');
  if (prevVal && options.some(o => o.value === prevVal)) {
    el.value = prevVal;
  }
}

function syncAccountRoleSelectOptions() {
  _syncSingleRoleSelect(document.getElementById('filter-account-role'), { value: 'ALL', label: 'All Role' });
  _syncSingleRoleSelect(document.getElementById('account-form-role'), null);
  _syncSingleRoleSelect(document.getElementById('bulk-edit-account-role'), { value: 'NO_CHANGE', label: '-- Jangan Ubah Role --' });
}

function renderMasterAccountsTable() {
  syncAccountRoleSelectOptions();
  const tbody = document.getElementById('master-accounts-tbody');
  if (!tbody) return;

  if (!state.selectedAccountNrps) {
    state.selectedAccountNrps = new Set();
  }

  const roleFilter = (typeof getEffectiveFilterValue === 'function')
    ? getEffectiveFilterValue('master-accounts', 'filter-account-role', 'ALL')
    : (document.getElementById('filter-account-role')?.value || 'ALL');
  const search = (document.getElementById('search-account-input')?.value || '').toLowerCase().trim();

  let list = Array.isArray(state.masterUsers) ? [...state.masterUsers] : [];
  if (roleFilter !== 'ALL') {
    list = list.filter(u => {
      const r = String(u.role || '').toLowerCase();
      if (roleFilter === 'oilman' || roleFilter === 'mp_lt') return r === 'oilman' || r === 'mp_lt';
      if (roleFilter === 'washingman' || roleFilter === 'mp_wt') return r === 'washingman' || r === 'mp_wt';
      if (roleFilter === 'track') return r === 'track' || r === 'tim_track';
      if (roleFilter === 'gl') return r === 'gl' || r === 'group_leader';
      if (roleFilter === 'basecontrol') return r === 'basecontrol' || r === 'base_control';
      if (roleFilter === 'admin') return r === 'admin';
      if (roleFilter === 'planner') return r === 'planner';
      if (roleFilter === 'user') return r === 'user';
      return r === roleFilter.toLowerCase();
    });
  }
  if (search) {
    list = list.filter(u =>
      (u.nrp && u.nrp.toLowerCase().includes(search)) ||
      (u.nama && u.nama.toLowerCase().includes(search))
    );
  }

  tbody.innerHTML = '';
  if (list.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" class="py-8 text-center text-slate-400 italic text-[11px]">Tidak ada data akun pegawai yang sesuai</td></tr>`;
    updateBulkAccountToolbar(0);
    return;
  }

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

  const roleColors = {
    admin: 'bg-purple-100 text-purple-800 border-purple-200/80',
    planner: 'bg-indigo-100 text-indigo-800 border-indigo-200/80',
    gl: 'bg-teal-100 text-teal-800 border-teal-200',
    basecontrol: 'bg-indigo-100 text-indigo-800 border-indigo-200/80',
    cmc: 'bg-slate-100 text-slate-800 border-slate-200',
    track: 'bg-amber-100 text-amber-800 border-amber-200/80',
    user: 'bg-sky-100 text-sky-800 border-sky-200/80',
    oilman: 'bg-emerald-100 text-emerald-800 border-emerald-200/80',
    washingman: 'bg-cyan-100 text-cyan-800 border-cyan-200/80',
    mp_lt: 'bg-emerald-100 text-emerald-800 border-emerald-200/80',
    mp_wt: 'bg-cyan-100 text-cyan-800 border-cyan-200/80'
  };

  let allVisibleChecked = list.length > 0;

  list.forEach(u => {
    const userKey = String(u.nrp || u.id);
    const isChecked = state.selectedAccountNrps.has(userKey);
    if (!isChecked) allVisibleChecked = false;

    const tr = document.createElement('tr');
    tr.className = 'hover:bg-slate-50 transition align-middle font-medium text-[11px] ' + (isChecked ? 'bg-emerald-50/50' : '');
    tr.innerHTML = `
      <td class="py-2.5 px-3 text-center">
        <input type="checkbox" 
          value="${userKey}" 
          class="rounded border-slate-300 text-brand-600 focus:ring-brand-500 cursor-pointer"
          onchange="handleAccountRowCheck('${userKey}', this.checked)"
          ${isChecked ? 'checked' : ''}>
      </td>
      <td class="py-2 px-4 font-mono font-medium text-slate-800 text-[8.5px] md:text-[9.5px]">${u.nrp || '-'}</td>
      <td class="py-2 px-4 font-medium text-slate-900 text-[8.5px] md:text-[9.5px]">${u.nama || '-'}</td>
      <td class="py-2.5 px-4">
        <span class="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${roleColors[u.role] || 'bg-slate-100 text-slate-700 border-slate-200'}">
          ${roleLabels[u.role] || u.role}
        </span>
      </td>
      <td class="py-2.5 px-4 text-slate-600">${u.jabatan || '-'}</td>
      <td class="py-2.5 px-4 text-center">
        <span class="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${u.statusAktif !== false ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-rose-50 text-rose-700 border border-rose-200'}">
          ${u.statusAktif !== false ? '● Aktif' : '● Non-Aktif'}
        </span>
      </td>
      <td class="py-2.5 px-4 text-center space-x-1.5">
        <button type="button" onclick="openEditAccountModal('${userKey}')" class="p-1 rounded-lg text-slate-500 hover:text-brand-800 hover:bg-slate-100 transition inline-flex items-center justify-center cursor-pointer active:scale-95" title="Edit Akun">
          <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z"></path></svg>
        </button>
        <button type="button" onclick="promptDeleteMasterAccount('${userKey}')" class="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition inline-flex items-center justify-center cursor-pointer active:scale-95" title="Hapus Akun">
          <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg>
        </button>
      </td>
    `;
    tbody.appendChild(tr);
  });

  const masterCheckbox = document.getElementById('check-all-accounts');
  if (masterCheckbox) {
    masterCheckbox.checked = allVisibleChecked && list.length > 0;
  }

  updateBulkAccountToolbar(state.selectedAccountNrps.size);
}

function openAddAccountModal() {
  syncAccountRoleSelectOptions();
  document.getElementById('account-form-id').value = '';
  document.getElementById('account-modal-title').textContent = 'Tambah Akun Baru';
  document.getElementById('account-form-nrp').value = '';
  document.getElementById('account-form-nama').value = '';
  document.getElementById('account-form-role').value = 'admin';
  document.getElementById('account-form-jabatan').value = '';
  document.getElementById('account-form-password').value = '';
  document.getElementById('account-form-status').value = 'true';
  toggleModal('modal-account-form', true);
}

function openEditAccountModal(identifier) {
  syncAccountRoleSelectOptions();
  const u = findMasterUser(identifier);
  if (!u) {
    showToast('Data akun pengguna tidak ditemukan!', 'error');
    return;
  }
  document.getElementById('account-form-id').value = u.nrp || u.id;
  document.getElementById('account-modal-title').textContent = 'Edit Akun Pegawai';
  document.getElementById('account-form-nrp').value = u.nrp || '';
  document.getElementById('account-form-nama').value = u.nama || '';
  let r = (u.role || 'user').toLowerCase();
  if (r === 'mp_lt') r = 'oilman';
  if (r === 'mp_wt') r = 'washingman';
  if (r === 'tim_track') r = 'track';
  if (r === 'base_control') r = 'basecontrol';
  if (r === 'group_leader' || r === 'group leader') r = 'gl';
  document.getElementById('account-form-role').value = r;
  document.getElementById('account-form-jabatan').value = u.jabatan || '';
  const passInputEl = document.getElementById('account-form-password');
  if (passInputEl) {
    passInputEl.value = '';
    passInputEl.placeholder = 'Kosongkan jika tidak ubah password';
  }
  document.getElementById('account-form-status').value = String(u.statusAktif !== false);
  toggleModal('modal-account-form', true);
}

function handleSaveAccount(event) {
  if (event) event.preventDefault();
  if (state.currentUser?.role !== 'admin') {
    showToast('Akses ditolak: Hanya Admin yang dapat mengelola Akun Pengguna!', 'error');
    return;
  }
  const origId = document.getElementById('account-form-id')?.value;
  const nrp = document.getElementById('account-form-nrp')?.value?.trim().toUpperCase();
  const nama = document.getElementById('account-form-nama')?.value?.trim();
  const role = document.getElementById('account-form-role')?.value;
  const jabatan = document.getElementById('account-form-jabatan')?.value?.trim();
  const pass = document.getElementById('account-form-password')?.value?.trim();
  const statusAktif = (document.getElementById('account-form-status')?.value === 'true');

  if (!nrp || !nama) {
    showToast('NRP dan Nama Lengkap wajib diisi!', 'warning');
    return;
  }

  let targetAccount = null;
  let passwordToSend = null;
  if (origId) {
    const target = findMasterUser(origId);
    if (target) {
      const defaultJabatan = role === 'gl' ? 'Group Leader (GL)' : (role === 'planner' ? 'Planner' : 'Staff Operasional');
      target.nrp = nrp;
      target.nama = nama;
      target.role = role;
      target.jabatan = jabatan || target.jabatan || defaultJabatan;
      delete target.password;
      target.statusAktif = statusAktif;
      targetAccount = target;
      if (pass) passwordToSend = pass;
    }
    showToast(`Akun ${nrp} berhasil diperbarui!`, 'success');
  } else {
    const defaultJabatan = role === 'gl' ? 'Group Leader (GL)' : (role === 'planner' ? 'Planner' : 'Staff Operasional');
    const newAcc = {
      id: String(Date.now()),
      nrp,
      nama,
      role,
      jabatan: jabatan || defaultJabatan,
      statusAktif
    };
    state.masterUsers.push(newAcc);
    targetAccount = newAcc;
    passwordToSend = pass || nrp;
    showToast(`Akun baru ${nrp} berhasil dibuat!`, 'success');
  }

  safeStorage.setItem('SE_MASTER_USERS', JSON.stringify(state.masterUsers));

  // Sinkronisasi Supabase jika online (kirim field password HANYA saat buat baru atau diisi ulang)
  if (state.supabaseClient && targetAccount) {
    const upsertPayload = {
      nrp: targetAccount.nrp,
      nama: targetAccount.nama,
      role: targetAccount.role,
      jabatan: targetAccount.jabatan || 'Staff Operasional',
      status_aktif: targetAccount.statusAktif
    };
    if (passwordToSend) upsertPayload.password = passwordToSend;
    state.supabaseClient.from('users').upsert(upsertPayload, { onConflict: 'nrp' }).catch(err => console.warn('[Supabase User Upsert]', err));
  }

  toggleModal('modal-account-form', false);
  renderMasterAccountsTable();
  if (typeof notifyDataChanged === 'function') notifyDataChanged();
}

let pendingDeleteAccountNrp = null;
let isBulkDeleteAccountMode = false;

function promptDeleteMasterAccount(identifier) {
  const u = findMasterUser(identifier);
  if (!u) {
    showToast('Data akun tidak ditemukan!', 'error');
    return;
  }
  if (state.masterUsers.length <= 1) {
    showToast('Tidak dapat menghapus akun terakhir di sistem!', 'warning');
    return;
  }
  if (state.currentUser && (String(state.currentUser.nrp).toLowerCase() === String(u.nrp).toLowerCase())) {
    showToast('Anda tidak dapat menghapus akun yang sedang Anda gunakan!', 'warning');
    return;
  }

  isBulkDeleteAccountMode = false;
  pendingDeleteAccountNrp = u.nrp;
  const titleEl = document.getElementById('confirm-delete-account-title');
  const descEl = document.getElementById('confirm-delete-account-desc');
  if (titleEl) titleEl.textContent = `Hapus Akun: ${u.nama}`;
  if (descEl) descEl.textContent = `Apakah Anda yakin ingin menghapus akun ${u.nama} (${u.nrp})? Data akun ini akan dihapus permanen.`;
  toggleModal('modal-confirm-delete-account', true);
}

function openBulkDeleteAccountsModal() {
  if (!state.selectedAccountNrps || state.selectedAccountNrps.size === 0) {
    showToast('Pilih minimal 1 akun terlebih dahulu!', 'warning');
    return;
  }
  const count = state.selectedAccountNrps.size;
  if (count >= state.masterUsers.length) {
    showToast('Tidak dapat menghapus seluruh akun di sistem! Minimal harus tersisa 1 akun.', 'warning');
    return;
  }
  isBulkDeleteAccountMode = true;
  const titleEl = document.getElementById('confirm-delete-account-title');
  const descEl = document.getElementById('confirm-delete-account-desc');
  if (titleEl) titleEl.textContent = `Hapus Massal ${count} Akun Pegawai`;
  if (descEl) descEl.textContent = `Apakah Anda yakin ingin menghapus ${count} akun pegawai terpilih secara permanen dari sistem?`;
  toggleModal('modal-confirm-delete-account', true);
}

function executeDeleteAccountConfirmed() {
  if (isBulkDeleteAccountMode) {
    const toDeleteNrps = Array.from(state.selectedAccountNrps || []);
    if (toDeleteNrps.length === 0) {
      toggleModal('modal-confirm-delete-account', false);
      return;
    }
    const currentNrp = state.currentUser?.nrp ? String(state.currentUser.nrp).toLowerCase() : '';
    const filteredToDelete = toDeleteNrps.filter(nrp => String(nrp).toLowerCase() !== currentNrp);

    state.masterUsers = (state.masterUsers || []).filter(u => !filteredToDelete.some(n => String(n).toLowerCase() === String(u.nrp).toLowerCase()));
    safeStorage.setItem('SE_MASTER_USERS', JSON.stringify(state.masterUsers));

    if (state.supabaseClient) {
      state.supabaseClient.from('users').delete().in('nrp', filteredToDelete).catch(() => { });
    }

    toggleModal('modal-confirm-delete-account', false);
    showToast(`Berhasil menghapus ${filteredToDelete.length} akun secara massal!`, 'success');
    clearAccountSelection();
    if (typeof notifyDataChanged === 'function') notifyDataChanged();
    return;
  }

  if (!pendingDeleteAccountNrp) {
    toggleModal('modal-confirm-delete-account', false);
    return;
  }
  const u = findMasterUser(pendingDeleteAccountNrp);
  if (!u) {
    toggleModal('modal-confirm-delete-account', false);
    return;
  }

  const targetNrp = u.nrp;
  state.masterUsers = (state.masterUsers || []).filter(item => String(item.nrp).toLowerCase() !== String(targetNrp).toLowerCase());
  safeStorage.setItem('SE_MASTER_USERS', JSON.stringify(state.masterUsers));

  if (state.supabaseClient && targetNrp) {
    state.supabaseClient.from('users').delete().eq('nrp', targetNrp).catch(() => { });
  }

  if (state.selectedAccountNrps) {
    state.selectedAccountNrps.delete(targetNrp);
  }

  toggleModal('modal-confirm-delete-account', false);
  showToast(`Akun ${u.nama} (${targetNrp}) berhasil dihapus!`, 'info');
  pendingDeleteAccountNrp = null;
  renderMasterAccountsTable();
  if (typeof notifyDataChanged === 'function') notifyDataChanged();
}

function openBulkEditAccountsModal() {
  if (!state.selectedAccountNrps || state.selectedAccountNrps.size === 0) {
    showToast('Pilih minimal 1 akun terlebih dahulu!', 'warning');
    return;
  }
  syncAccountRoleSelectOptions();
  const count = state.selectedAccountNrps.size;
  const descEl = document.getElementById('bulk-edit-account-count-desc');
  if (descEl) descEl.textContent = `${count} akun terpilih`;
  const roleSelect = document.getElementById('bulk-edit-account-role');
  const statusSelect = document.getElementById('bulk-edit-account-status');
  if (roleSelect) roleSelect.value = 'NO_CHANGE';
  if (statusSelect) statusSelect.value = 'NO_CHANGE';
  toggleModal('modal-bulk-edit-accounts', true);
}

function executeBulkEditAccounts(event) {
  if (event) event.preventDefault();
  if (!state.selectedAccountNrps || state.selectedAccountNrps.size === 0) {
    toggleModal('modal-bulk-edit-accounts', false);
    return;
  }

  const roleVal = document.getElementById('bulk-edit-account-role')?.value;
  const statusVal = document.getElementById('bulk-edit-account-status')?.value;

  if (roleVal === 'NO_CHANGE' && statusVal === 'NO_CHANGE') {
    showToast('Tidak ada perubahan yang dipilih!', 'info');
    toggleModal('modal-bulk-edit-accounts', false);
    return;
  }

  let editedCount = 0;
  const updatedUsers = [];

  state.selectedAccountNrps.forEach(key => {
    const u = findMasterUser(key);
    if (u) {
      if (roleVal !== 'NO_CHANGE') u.role = roleVal;
      if (statusVal !== 'NO_CHANGE') u.statusAktif = (statusVal === 'true');
      editedCount++;
      updatedUsers.push(u);
    }
  });

  safeStorage.setItem('SE_MASTER_USERS', JSON.stringify(state.masterUsers));

  // Sinkronisasi Supabase jika online
  if (state.supabaseClient && updatedUsers.length > 0) {
    const batchRows = updatedUsers.map(u => ({
      nrp: u.nrp,
      nama: u.nama,
      role: u.role,
      jabatan: u.jabatan || 'Staff Operasional',
      password: u.password,
      status_aktif: u.statusAktif
    }));
    state.supabaseClient.from('users').upsert(batchRows, { onConflict: 'nrp' }).catch(() => { });
  }

  toggleModal('modal-bulk-edit-accounts', false);
  showToast(`Berhasil memperbarui ${editedCount} akun secara massal!`, 'success');
  clearAccountSelection();
  if (typeof notifyDataChanged === 'function') notifyDataChanged();
}

window.renderAirCleanerMonitorTable = renderAirCleanerMonitorTable;
window.resetAirCleanerWeeklyCycle = resetAirCleanerWeeklyCycle;
window.updateAirCleanerRecord = updateAirCleanerRecord;
window.handleLoginSubmit = handleLoginSubmit;
window.fillQuickAuth = fillQuickAuth;
window.handleLogout = handleLogout;
window.navigateTab = navigateTab;
window.toggleSubmenu = toggleSubmenu;
window.toggleModal = toggleModal;
window.showToast = showToast;
window.switchLtCategory = switchLtCategory;
window.renderLtScheduleTable = renderLtScheduleTable;
window.switchWtCategory = switchWtCategory;
window.renderWtScheduleTable = renderWtScheduleTable;
window.renderLtUnscheduleTable = renderLtUnscheduleTable;
window.renderWtUnscheduleTable = renderWtUnscheduleTable;
window.getJobRequestStatusBadge = getJobRequestStatusBadge;
window.handleDecisionLeftClick = handleDecisionLeftClick;
window.handleDecisionRightClick = handleDecisionRightClick;
window.openJobReqCancelModal = openJobReqCancelModal;
window.submitJobReqCancel = submitJobReqCancel;
window.renderDashboardPicaMatrix = renderDashboardPicaMatrix;
window.renderPicaTable = renderPicaTable;
window.openAchForm = openAchForm;
window.submitAchAction = submitAchAction;
window.renderAchPhotoSlots = renderAchPhotoSlots;
window.handleAchPhotoUpload = handleAchPhotoUpload;
window.removeAchPhoto = removeAchPhoto;
window.populateAchPersonnelSelects = populateAchPersonnelSelects;
window.handleOilmanConditionChange = handleOilmanConditionChange;
window.handleAchArmadaInput = handleAchArmadaInput;
window.openNonAchForm = openNonAchForm;
window.submitNonAchAction = submitNonAchAction;
window.openAdminEditModal = openAdminEditModal;
window.saveAdminJobEdit = saveAdminJobEdit;
window.handleDragOver = handleDragOver;
window.handleDragLeave = handleDragLeave;
window.handleDropFile = handleDropFile;
window.handleFileSelect = handleFileSelect;
window.triggerParseRoster = triggerParseRoster;
window.loadSampleRosterTemplate = loadSampleRosterTemplate;
window.saveParsedRoster = saveParsedRoster;
/**
 * =========================================================================
 * MODUL SINKRONISASI DUA ARAH SUPABASE: JOBS, JOB HISTORY, & PICA RECORDS
 * =========================================================================
 */

// 1. DINONAKTIFKAN TOTAL: PUSH MASSAL CACHE LOKAL DIHAPUS DEMI KEAMANAN DATA SUPABASE
// Sesuai aturan arsitektur data: Sinkronisasi dari Web murni bersifat PULL (menarik data dari Supabase).
// Data di Cloud Supabase HANYA BOLEH bertambah/berubah saat User/Admin resmi mengisi form jadwal
// atau Tim Lapangan (Oilman/Washingman) mengeksekusi aksi pekerjaan (Action Job).
async function pushAllJobsToSupabase(showAlert = false) {
  console.log('[Supabase Guard] pushAllJobsToSupabase diblokir: Cache lokal dilarang mengotori database Cloud.');
  if (showAlert) showToast('Data Supabase hanya diperbarui saat ada input jadwal resmi atau aksi lapangan.', 'info');
  return;
}
window.pushAllJobsToSupabase = pushAllJobsToSupabase;

// 2. DINONAKTIFKAN TOTAL: PUSH MASSAL RIWAYAT DIHAPUS DEMI KEAMANAN DATA
async function pushAllJobHistoryToSupabase(showAlert = false) {
  console.log('[Supabase Guard] pushAllJobHistoryToSupabase diblokir: Riwayat di cloud hanya disimpan saat eksekusi selesai.');
  return;
}
window.pushAllJobHistoryToSupabase = pushAllJobHistoryToSupabase;

function stripHistoryTimeSuffix(rawId) {
  const s = String(rawId || '').trim();
  const m = s.match(/^(.*)-([01]\d|2[0-3])([0-5]\d)$/);
  if (!m) return s;
  const candidate = m[1];
  // Jangan potong jika segmen -4digit adalah nomor lambung unit itu sendiri (bukan suffix waktu eksekusi -HHMM)
  if (/^[A-Z]{2}-[A-Z0-9]+-\d{8}-[12]$/i.test(candidate)) return s;
  if (!candidate || candidate.split('-').length < 4) return s;
  return candidate;
}
window.stripHistoryTimeSuffix = stripHistoryTimeSuffix;

/**
 * Helper Ekstraksi Shift dari Objek Job atau ID Job secara Presisi
 */
function extractShiftFromJob(job) {
  if (!job) return 1;
  const rawId = String(job.id || job.job_id || job.noId || job.no_id || '').trim();
  const m = rawId.match(/^[A-Z]{2}-[A-Z0-9]+-\d{8}-([12])-/i);
  if (m) return parseInt(m[1], 10);
  const m2 = rawId.match(/[-_]S([12])[-_]/i);
  if (m2) return parseInt(m2[1], 10);
  const s = parseInt(job.shift_rencana !== undefined ? job.shift_rencana : job.shift, 10);
  return isNaN(s) ? 1 : s;
}
window.extractShiftFromJob = extractShiftFromJob;

/**
 * Helper Ekstraksi Washing Round dari Objek Job atau ID Job secara Presisi
 */
function extractRoundFromJob(job) {
  if (!job) return 1;
  const rawId = String(job.id || job.job_id || job.noId || job.no_id || '').trim();
  if (/(?:^|[-_])W2(?:[-_]|$)/i.test(rawId)) return 2;
  if (/(?:^|[-_])W1(?:[-_]|$)/i.test(rawId)) return 1;
  const r = parseInt(job.washing_round !== undefined ? job.washing_round : job.washingRound, 10);
  if (!isNaN(r) && (r === 1 || r === 2)) return r;
  // Jangan gunakan jamStart eksekusi aktual untuk menebak round karena jadwal W2 bisa saja dikerjakan pagi hari
  const waktuStr = String(job.waktu || job.waktu_rencana || '');
  if (/(?:11:[2-5]\d|12:\d\d|13:\d\d|14:\d\d|23:[3-5]\d|00:\d\d|01:\d\d|02:\d\d)/.test(waktuStr)) return 2;
  return 1;
}
window.extractRoundFromJob = extractRoundFromJob;

const _closedHistoryIdxSlots = { normal: null, withNonAch: null };
function invalidateClosedHistoryIndex() {
  window._jobHistoryMutationSeq = (window._jobHistoryMutationSeq || 0) + 1;
  _closedHistoryIdxSlots.normal = null;
  _closedHistoryIdxSlots.withNonAch = null;
}
window.invalidateClosedHistoryIndex = invalidateClosedHistoryIndex;

function _buildClosedHistoryRowSig(h) {
  if (!h) return '';
  return `${h.id || ''}|${h.job_id || ''}|${h.status_final || ''}|${h.status || ''}|${h.is_achieved ? 1 : 0}`;
}

function getClosedHistoryIndex(historyList, includeNonAch) {
  const len = historyList.length;
  const seq = window._jobHistoryMutationSeq || 0;
  const firstSig = _buildClosedHistoryRowSig(historyList[0]);
  const midSig = _buildClosedHistoryRowSig(historyList[len >> 1]);
  const lastSig = _buildClosedHistoryRowSig(historyList[len - 1]);
  const slotKey = includeNonAch ? 'withNonAch' : 'normal';
  const cached = _closedHistoryIdxSlots[slotKey];

  if (
    cached &&
    cached.ref === historyList &&
    cached.len === len &&
    cached.seq === seq &&
    cached.firstSig === firstSig &&
    cached.midSig === midSig &&
    cached.lastSig === lastSig
  ) {
    return cached.keys;
  }

  const keys = new Set();
  const timeSuffixRe = /^(.+)-([01]\d|2[0-3])[0-5]\d$/;
  const hasIsWtFn = (typeof isJobWaterTruck === 'function');
  const hasShiftFn = (typeof extractShiftFromJob === 'function');
  const hasRoundFn = (typeof getJobWashingRound === 'function');
  const hasStripFn = (typeof stripHistoryTimeSuffix === 'function');

  for (let i = 0; i < len; i++) {
    const h = historyList[i];
    if (!h) continue;
    const hFinal = String(h.status_final || h.status || '').toUpperCase().trim();
    const isClosedStatus = ['ACHIEVED', 'ACH', 'DONE', 'SERVICE', 'BREAKDOWN', 'BD', 'WASHING REQUEST', 'WASHING', 'WASH', 'PARKIR'].includes(hFinal)
      || (includeNonAch && ['NON_ACH', 'NON-ACH', 'CANCEL', 'CANCELLED'].includes(hFinal))
      || Boolean(h.is_achieved);
    if (!isClosedStatus) continue;

    const hId = String(h.id || '').trim();
    const hJobId = String(h.job_id || '').trim();
    const hRefId = hJobId || hId;
    const hIsWt = hasIsWtFn
      ? isJobWaterTruck(h)
      : (/^(WT-|PWT-|UNS-WT|WTJ)/i.test(hRefId) || (!/^(LT-|PLT-|UNS-LT|LTJ)/i.test(hRefId) && String(h.job_type || '').toLowerCase() === 'water'));
    const hShift = hasShiftFn ? extractShiftFromJob(h) : (parseInt(h.shift_rencana || h.shift, 10) || 1);
    const hRound = hIsWt ? (hasRoundFn ? getJobWashingRound(h) : extractRoundFromJob(h)) : 1;
    const prefix = `${hIsWt ? 'WT' : 'LT'}|${hShift}|${hRound}|`;
    const hBaseId = hasStripFn ? stripHistoryTimeSuffix(hRefId) : hRefId;

    if (hId) {
      keys.add(prefix + hId);
      const m1 = hId.match(timeSuffixRe);
      if (m1) keys.add(prefix + m1[1]);
    }
    if (hJobId) {
      keys.add(prefix + hJobId);
      const m2 = hJobId.match(timeSuffixRe);
      if (m2) keys.add(prefix + m2[1]);
    }
    if (hBaseId) {
      keys.add(prefix + hBaseId);
    }
  }

  _closedHistoryIdxSlots[slotKey] = {
    ref: historyList,
    len,
    seq,
    firstSig,
    midSig,
    lastSig,
    keys
  };
  return keys;
}

function isJobAlreadyClosedInHistory(job, historyList = state.jobHistory, options = {}) {
  if (!job || !Array.isArray(historyList) || historyList.length === 0) return false;
  const rawId = String(job.id || job.job_id || job.noId || job.no_id || '').trim();
  if (!rawId) return false;
  const baseId = (typeof stripHistoryTimeSuffix === 'function') ? stripHistoryTimeSuffix(rawId) : rawId;
  const includeNonAch = Boolean(options && options.includeNonAch);

  const isWt = (typeof isJobWaterTruck === 'function')
    ? isJobWaterTruck(job)
    : (/^(WT-|PWT-|UNS-WT|WTJ)/i.test(rawId) || (!/^(LT-|PLT-|UNS-LT|LTJ)/i.test(rawId) && (job.targetType === 'WT' || ['coal', 'rom', 'non_coal', 'noncoal'].includes(String(job.cat || '').toLowerCase()))));
  const jShift = (typeof extractShiftFromJob === 'function') ? extractShiftFromJob(job) : (parseInt(job.shift || job.shift_rencana, 10) || 1);
  const jRound = isWt ? ((typeof getJobWashingRound === 'function') ? getJobWashingRound(job) : extractRoundFromJob(job)) : 1;

  // Fast O(1) indexed lookup untuk array history standar
  if (historyList.length > 5) {
    const idxSet = getClosedHistoryIndex(historyList, includeNonAch);
    const prefix = `${isWt ? 'WT' : 'LT'}|${jShift}|${jRound}|`;
    if (idxSet.has(prefix + rawId)) return true;
    if (baseId && baseId !== rawId && idxSet.has(prefix + baseId)) return true;
    return false;
  }

  return historyList.some(h => {
    if (!h) return false;
    const hFinal = String(h.status_final || h.status || '').toUpperCase().trim();
    const isClosedStatus = ['ACHIEVED', 'ACH', 'DONE', 'SERVICE', 'BREAKDOWN', 'BD', 'WASHING REQUEST', 'WASHING', 'WASH', 'PARKIR'].includes(hFinal)
      || (includeNonAch && ['NON_ACH', 'NON-ACH', 'CANCEL', 'CANCELLED'].includes(hFinal))
      || Boolean(h.is_achieved);
    if (!isClosedStatus) return false;

    const hId = String(h.id || '').trim();
    const hJobId = String(h.job_id || '').trim();
    const hRefId = hJobId || hId;
    const hIsWt = (typeof isJobWaterTruck === 'function')
      ? isJobWaterTruck(h)
      : (/^(WT-|PWT-|UNS-WT|WTJ)/i.test(hRefId) || (!/^(LT-|PLT-|UNS-LT|LTJ)/i.test(hRefId) && String(h.job_type || '').toLowerCase() === 'water'));
    if (hIsWt !== isWt) return false;

    const hShift = (typeof extractShiftFromJob === 'function') ? extractShiftFromJob(h) : (parseInt(h.shift_rencana || h.shift, 10) || 1);
    if (jShift !== hShift) return false;

    if (isWt) {
      const hRound = (typeof getJobWashingRound === 'function') ? getJobWashingRound(h) : extractRoundFromJob(h);
      if (jRound !== hRound) return false;
    }

    const hBaseId = (typeof stripHistoryTimeSuffix === 'function') ? stripHistoryTimeSuffix(hRefId) : hRefId;

    // ATURAN KERAS PENGGUNA: Utamakan membaca No ID (ID adalah penentu mutlak #1)!
    if (hId === rawId || hJobId === rawId) return true;
    if (baseId && hBaseId && baseId === hBaseId) return true;
    if (baseId && hId.startsWith(baseId + '-') && /^-([01]\d|2[0-3])[0-5]\d$/.test(hId.slice(baseId.length))) return true;
    if (baseId && hJobId.startsWith(baseId + '-') && /^-([01]\d|2[0-3])[0-5]\d$/.test(hJobId.slice(baseId.length))) return true;

    return false;
  });
}
window.isJobAlreadyClosedInHistory = isJobAlreadyClosedInHistory;

async function reconcileActiveJobsAgainstHistory(deleteFromCloud = false) {
  if (!Array.isArray(state.jobHistory) || state.jobHistory.length === 0) return 0;
  const zombieIdsToDelete = new Set();

  if (window.globalDataCache && window.globalDataCache.jobs instanceof Map) {
    for (const [jId, jObj] of Array.from(window.globalDataCache.jobs.entries())) {
      if (!jObj || String(jId).startsWith('UNS-') || window.globalDataCache.orderRequests?.has(jId)) continue;
      if (isJobAlreadyClosedInHistory(jObj, state.jobHistory)) {
        window.globalDataCache.jobs.delete(jId);
        zombieIdsToDelete.add(String(jId));
      }
    }
  }

  if (state.lubetruckState && Array.isArray(state.lubetruckState.jobs)) {
    state.lubetruckState.jobs = state.lubetruckState.jobs.filter(j => {
      if (j && isJobAlreadyClosedInHistory(j, state.jobHistory)) {
        if (j.id) zombieIdsToDelete.add(String(j.id));
        return false;
      }
      return true;
    });
  }

  if (state.watertruckState && Array.isArray(state.watertruckState.jobs)) {
    state.watertruckState.jobs = state.watertruckState.jobs.filter(j => {
      if (j && isJobAlreadyClosedInHistory(j, state.jobHistory)) {
        if (j.id) zombieIdsToDelete.add(String(j.id));
        return false;
      }
      return true;
    });
  }

  if (zombieIdsToDelete.size > 0) {
    if (typeof _jobSyncQueue !== 'undefined') {
      zombieIdsToDelete.forEach(id => _jobSyncQueue.delete(id));
    }
    if (typeof safeSaveTrimmedJobsToStorage === 'function') {
      safeSaveTrimmedJobsToStorage();
    }
    // PROTEKSI DATA: Dilarang keras melakukan DELETE massal otomatis ke Supabase dari rekonsiliasi background!
    // Penghapusan cloud hanya boleh dilakukan saat job di-action secara langsung di UI.
  }
  return zombieIdsToDelete.size;
}
window.reconcileActiveJobsAgainstHistory = reconcileActiveJobsAgainstHistory;

// 2B. AUTO-SANITIZER DATA SELESAI/KENDALA YANG MASIH TERTINGGAL DI TABEL AKTIF JOBS_WT
async function sanitizeCompletedJobsInActiveTables() {
  if (!state.supabaseClient) return;
  try {
    const today = getEffectiveTodayString();
    const { data: zombieWt, error: zErr } = await state.supabaseClient
      .from('jobs_wt')
      .select(SUPABASE_JOB_LIST_COLS)
      .lte('tanggal', today)
      .neq('keterangan', '')
      .neq('keterangan', 'EMPTY')
      .not('keterangan', 'is', null)
      .limit(500);

    if (!zErr && Array.isArray(zombieWt) && zombieWt.length > 0) {
      const toMove = zombieWt.filter(j => {
        const s = String(j.status || '').toLowerCase().trim();
        // PROTEKSI MUTLAK: Jangan pernah memindahkan/menghapus jadwal aktif ('scheduled'/'pending'/'open') hanya karena teks keterangan!
        return ['non_ach', 'non-ach', 'service', 'bd', 'breakdown', 'parkir', 'ach', 'achieved', 'done', 'cancel', 'cancelled'].includes(s);
      });

      if (toMove.length > 0) {
        console.log(`[Auto Sanitizer] Menemukan ${toMove.length} baris selesai di jobs_wt yang perlu dipindahkan ke job_history_wt...`);
        const idsToDelete = [];
        for (const zJob of toMove) {
          const mapped = (typeof mapSupabaseJobRowToModel === 'function') ? mapSupabaseJobRowToModel(zJob) : zJob;
          if (mapped) {
            let finalStatus = 'NON_ACH';
            const ket = String(zJob.keterangan || '');
            if (ket.startsWith('[SERVICE]')) finalStatus = 'SERVICE';
            else if (ket.startsWith('[BREAKDOWN]')) finalStatus = 'BREAKDOWN';
            else if (ket.startsWith('[PARKIR]')) finalStatus = 'PARKIR';
            else if (zJob.status === 'ach' || zJob.status === 'done') finalStatus = 'ACHIEVED';

            if (typeof lockJobHistorySnapshot === 'function') {
              await lockJobHistorySnapshot(mapped, finalStatus, zJob.keterangan);
            }
            idsToDelete.push(String(zJob.id));
          }
        }

        if (idsToDelete.length > 0) {
          await state.supabaseClient.from('jobs_wt').delete().in('id', idsToDelete);
          console.log(`[Auto Sanitizer] Berhasil membersihkan ${idsToDelete.length} baris dari jobs_wt.`);
        }
      }
    }
  } catch (err) {
    console.warn('[Auto Sanitizer Exception]', err);
  }
}
window.sanitizeCompletedJobsInActiveTables = sanitizeCompletedJobsInActiveTables;

// 3. TARIK RIWAYAT SELESAI DARI TABEL job_history_lt & job_history_wt SUPABASE (Hot-Window 7 Hari & On-Demand Archive)
let _lastJobHistoryFetchTs = 0;
async function loadJobHistoryFromSupabase(force = false, customStartDate = null, customEndDate = null, options = {}) {
  if (!state.supabaseClient) return;

  const scope = (options && (options.scope === 'lt' || options.scope === 'wt')) ? options.scope : 'all';
  const normD = (d) => (typeof normalizeDateStr === 'function' ? normalizeDateStr(d) : String(d || '').split('T')[0]);
  const reqStart = customStartDate ? normD(customStartDate) : '';
  const reqEnd = customEndDate ? normD(customEndDate) : (reqStart ? reqStart : '');
  const hasSpecificRange = Boolean(reqStart);

  const APP_START_DATE = '2026-10-25';
  const todayStr = (typeof getEffectiveTodayString === 'function') ? getEffectiveTodayString() : new Date().toISOString().split('T')[0];
  const dStart = new Date(todayStr);
  dStart.setDate(dStart.getDate() - 7);
  let hotWindowStartStr = dStart.toISOString().split('T')[0];
  // Aktifkan batas 7 hari Hot-Window (hanya gunakan APP_START_DATE sebagai batas bawah paling awal)
  if (hotWindowStartStr < APP_START_DATE) {
    hotWindowStartStr = APP_START_DATE;
  }

  const effStart = hasSpecificRange ? reqStart : hotWindowStartStr;
  const effEnd = hasSpecificRange ? (reqEnd >= effStart ? reqEnd : effStart) : '';
  const rangeKey = hasSpecificRange ? `${effStart}_${effEnd}_${scope}` : `hot_window_${scope}`;

  window._loadedHistRanges = window._loadedHistRanges || new Set();
  window._inFlightHistFetches = window._inFlightHistFetches || new Map();

  const now = Date.now();
  const isWsHealthy = (typeof window.isSupabaseRealtimeHealthy === 'function')
    ? window.isSupabaseRealtimeHealthy()
    : Boolean(window._supaRealtimeHealthy);
  const targetCovEnd = hasSpecificRange ? effEnd : todayStr;
  const isCovered = (typeof window.isHistoryRangeCovered === 'function')
    ? window.isHistoryRangeCovered(effStart, targetCovEnd, scope)
    : (window._loadedHistRanges.has(rangeKey) && window._hasLoadedJobHistory);

  // Hemat Egress: jika rentang sudah ada di RAM & Realtime sehat (atau baru sync < 60 dtk), lewati GET ulang
  if (!force && isCovered && Array.isArray(state.jobHistory)) {
    if (isWsHealthy || (now - _lastJobHistoryFetchTs < 60000)) {
      return state.jobHistory;
    }
  }

  if (!force && window._inFlightHistFetches.has(rangeKey)) {
    return window._inFlightHistFetches.get(rangeKey);
  }

  const fetchTask = (async () => {
    try {
      _lastJobHistoryFetchTs = Date.now();
      const curHistRole = String(state.currentUser?.role || '').toLowerCase().trim();
      const lastSanitizeTs = Number(safeStorage.getItem('SE_LAST_WT_SANITIZE_TS') || 0);
      const canRunSanitizer = (curHistRole === 'admin') && (force || (Date.now() - lastSanitizeTs) >= 6 * 60 * 60 * 1000);
      if (canRunSanitizer && scope === 'all' && !hasSpecificRange && !window._hasSanitizedActiveOnce && typeof sanitizeCompletedJobsInActiveTables === 'function') {
        window._hasSanitizedActiveOnce = true;
        safeStorage.setItem('SE_LAST_WT_SANITIZE_TS', String(Date.now()));
        sanitizeCompletedJobsInActiveTables().catch(err => console.warn('[Sanitize Background]', err));
      }

      // Hemat Egress: kolom fotos (base64/URL panjang) dilewati pada tarikan massal dan dimuat on-demand saat modal detail dibuka
      const HIST_COLS_LT = 'id,no_lambung,type_unit,cat,job_type,tanggal_rencana,shift_rencana,waktu_rencana,cluster,lokasi,armada_unit,opt_name,mp1,mp2,tanggal_eksekusi,jam_start,jam_end,durasi,hm_start,hm_end,hm_stop,hm_ready,status_final,keterangan,non_ach_category,non_ach_reason,created_at';
      const HIST_COLS_WT = 'id,no_lambung,type_unit,cat,job_type,washing_round,tanggal_rencana,shift_rencana,waktu_rencana,cluster,lokasi,armada_unit,opt_name,mp1,mp2,ada_operator,unit_turun,unit_swing,tanggal_eksekusi,jam_start,jam_end,durasi,hm_start,hm_end,hm_stop,hm_ready,status_final,keterangan,non_ach_category,non_ach_reason,created_at';

      const applyHistDateFilter = (queryBuilder) => {
        if (hasSpecificRange && effEnd) {
          if (effStart === effEnd) {
            return queryBuilder.or(`tanggal_rencana.eq.${effStart},tanggal_eksekusi.eq.${effStart}`);
          }
          return queryBuilder.or(`and(tanggal_rencana.gte.${effStart},tanggal_rencana.lte.${effEnd}),and(tanggal_eksekusi.gte.${effStart},tanggal_eksekusi.lte.${effEnd})`);
        }
        return queryBuilder.or(`tanggal_rencana.gte.${effStart},tanggal_eksekusi.gte.${effStart}`);
      };

      // Helper fetching paginasi bertahap (chunk 1000 baris) agar data historis tidak terpotong (Aturan #2)
      async function fetchAllHistoryFromTable(tableName, selectCols) {
        const CHUNK = 1000;
        let offset = 0;
        let keep = true;
        let allRows = [];
        let hadError = false;
        while (keep && offset < 50000) {
          const effSelectCols = (tableName === 'job_history_wt' && window._supaHistMissingWashingRound) ? HIST_COLS_LT : selectCols;
          let q = applyHistDateFilter(
            state.supabaseClient
              .from(tableName)
              .select(effSelectCols)
          );

          let res = await q
            .order('created_at', { ascending: false })
            .range(offset, offset + CHUNK - 1);

          if (res.error && tableName === 'job_history_wt' && (/washing_round/i.test(res.error.message || '') || res.error.code === '42703')) {
            window._supaHistMissingWashingRound = true;
            if (typeof savePersistedSchemaFlag === 'function') savePersistedSchemaFlag('NO_WASHING_ROUND');
            let qFallback = applyHistDateFilter(
              state.supabaseClient
                .from(tableName)
                .select(HIST_COLS_LT)
            );
            res = await qFallback
              .order('created_at', { ascending: false })
              .range(offset, offset + CHUNK - 1);
          }

          if (res.error) {
            console.warn(`[fetchAllHistoryFromTable Error] ${tableName} offset ${offset}:`, res.error.message || res.error);
            hadError = true;
            keep = false;
          } else if (Array.isArray(res.data) && res.data.length > 0) {
            allRows = allRows.concat(res.data);
            if (res.data.length < CHUNK) {
              keep = false;
            } else {
              offset += CHUNK;
            }
          } else {
            keep = false;
          }
        }
        return { rows: allRows, hadError };
      }

      const fetchLt = (scope === 'all' || scope === 'lt');
      const fetchWt = (scope === 'all' || scope === 'wt');
      console.log(`[Supabase History Fetch] Menarik ${hasSpecificRange ? `arsip ${effStart} s/d ${effEnd}` : `Hot-Window >= ${effStart}`} (scope: ${scope})...`);
      const [resLt, resWt] = await Promise.all([
        fetchLt ? fetchAllHistoryFromTable('job_history_lt', HIST_COLS_LT) : Promise.resolve({ rows: [], hadError: false, skipped: true }),
        fetchWt ? fetchAllHistoryFromTable('job_history_wt', HIST_COLS_WT) : Promise.resolve({ rows: [], hadError: false, skipped: true })
      ]);

      const listLt = resLt?.rows || [];
      const listWt = resWt?.rows || [];
      const fetchFullyOk = (!fetchLt || !resLt?.hadError) && (!fetchWt || !resWt?.hadError);
      window._lastHistoryFetchFailed = !fetchFullyOk;
      if (!fetchFullyOk) {
        _lastJobHistoryFetchTs = 0; // Izinkan retry setelah cooldown caller jika jaringan sempat putus
      }

      const data = [...listLt, ...listWt].sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));

      if (Array.isArray(data)) {
        data.forEach(item => {
          if (item) {
            item.job_id = item.id;
            item.no_id = item.id;
            item.noId = item.id;
            item.base_job_id = stripHistoryTimeSuffix(item.id);
            if (item.tanggal_rencana) {
              item.tanggal = item.tanggal_rencana;
            }
            item.washing_round = typeof getJobWashingRound === 'function' ? getJobWashingRound(item) : (parseInt(item.washing_round, 10) || 1);
            item.washingRound = item.washing_round;
            item.adaOperator = item.ada_operator || item.adaOperator || 'Ya';
            item.unitTurun = item.unit_turun || item.unitTurun || 'Ya';
            item.unitSwing = item.unit_swing || item.unitSwing || 'Ya';
            item.hmStart = item.hm_start || item.hm_stop || null;
            item.hmEnd = item.hm_end || item.hm_ready || null;
            item.hmStop = item.hm_stop || item.hm_start || null;
            item.hmReady = item.hm_ready || item.hm_end || null;
            // Simpan key foto individual ke localStorage HANYA untuk Hot-Window agar tidak memenuhi kuota 5MB saat buka arsip lama
            const itemRefDate = String(item.tanggal_eksekusi || item.tanggal_rencana || '').split('T')[0];
            if (!hasSpecificRange && itemRefDate >= hotWindowStartStr && Array.isArray(item.fotos) && item.fotos.length > 0) {
              try {
                safeStorage.setItem('SE_JOB_FOTOS_' + item.id, JSON.stringify(item.fotos));
                const cleanBase = String(item.id).replace(/-\d{4}$/, '');
                if (cleanBase !== item.id) safeStorage.setItem('SE_JOB_FOTOS_' + cleanBase, JSON.stringify(item.fotos));
              } catch (eF) { }
            }
          }
        });
        // MERGE & DEDUPLIKASI KE state.jobHistory RAM CACHE
        const existingMap = new Map();
        (state.jobHistory || []).forEach(h => {
          const hid = String(h.id || h.job_id || '');
          if (hid) existingMap.set(hid, h);
        });
        data.forEach(item => {
          if (item && item.id) {
            const prev = existingMap.get(String(item.id));
            if (prev) {
              if (!Array.isArray(item.fotos) && Array.isArray(prev.fotos)) item.fotos = prev.fotos;
              if (prev._detailPayloadFetched && !item._detailPayloadFetched) item._detailPayloadFetched = true;
            }
            existingMap.set(String(item.id), item);
          }
        });
        state.jobHistory = Array.from(existingMap.values()).sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));
        if (typeof invalidateClosedHistoryIndex === 'function') invalidateClosedHistoryIndex();
        window._lastHistDeltaSyncIso = new Date().toISOString();
        if (fetchFullyOk) {
          if (fetchLt) window._hasLoadedJobHistoryLt = true;
          if (fetchWt) window._hasLoadedJobHistoryWt = true;
          if (scope === 'all' || (window._hasLoadedJobHistoryLt && window._hasLoadedJobHistoryWt)) {
            window._hasLoadedJobHistory = true;
          }
          window._loadedHistRanges.add(rangeKey);
          if (typeof window.markHistoryIntervalLoaded === 'function') {
            window.markHistoryIntervalLoaded(effStart, hasSpecificRange ? effEnd : '9999-12-31', scope);
          }
        }
        if (typeof safeSaveJobHistoryToStorage === 'function') {
          safeSaveJobHistoryToStorage();
        } else {
          try { safeStorage.setItem('SE_JOB_HISTORY', JSON.stringify(state.jobHistory.slice(0, 300))); } catch (e) { }
        }
        const cleanedZombies = await reconcileActiveJobsAgainstHistory(false);
        console.log(`[Supabase History Sync ${fetchFullyOk ? 'OK' : 'PARTIAL'}] Total ${state.jobHistory.length} riwayat selesai di RAM (tarikan baru: ${data.length} baris).`);
        if (cleanedZombies > 0 && typeof markTabsDirty === 'function') {
          markTabsDirty(['lt-schedule', 'wt-schedule']);
        }
        if (state.activeTab === 'wt-schedule' && (cleanedZombies > 0 || window._hasLoadedJobHistoryWt) && typeof renderWtScheduleTable === 'function') {
          renderWtScheduleTable();
        }
        if (state.activeTab === 'lt-schedule' && (cleanedZombies > 0 || window._hasLoadedJobHistoryLt) && typeof renderLtScheduleTable === 'function') {
          renderLtScheduleTable();
        }
        if (state.activeTab === 'completed' && typeof renderCompletedTable === 'function') renderCompletedTable();
        if (typeof window.renderHistoryTable === 'function') window.renderHistoryTable();
        if (state.activeTab === 'pica' && typeof renderPicaTable === 'function') renderPicaTable();
        if (state.activeTab === 'wash-checklist-monitor' && typeof renderWashChecklistMonitorTable === 'function') renderWashChecklistMonitorTable();
        if (state.activeTab === 'dashboard') {
          const _hDashRole = String(state.currentUser?.role || '').toLowerCase();
          const _isMgmtDash = ['admin', 'planner', 'basecontrol', 'base_control', 'bsc', 'track', 'tim_track', 'gl', 'group_leader'].includes(_hDashRole);
          if (_isMgmtDash) {
            if (typeof refreshDashboardData === 'function') refreshDashboardData();
            else if (typeof initKpiSchedulePicaCharts === 'function') initKpiSchedulePicaCharts();
            if (typeof renderDashboardPicaMatrix === 'function') renderDashboardPicaMatrix();
          } else if (typeof renderManpowerDashboard === 'function') {
            renderManpowerDashboard();
          }
        }
      }
      return state.jobHistory;
    } catch (e) {
      _lastJobHistoryFetchTs = 0;
      window._lastHistoryFetchFailed = true;
      console.warn('[loadJobHistoryFromSupabase Error]', e);
      return state.jobHistory;
    } finally {
      window._inFlightHistFetches.delete(rangeKey);
    }
  })();

  window._inFlightHistFetches.set(rangeKey, fetchTask);
  return fetchTask;
}
window.loadJobHistoryFromSupabase = loadJobHistoryFromSupabase;

// 4. SINKRONISASI TUNGGAL PICA KE TABEL pica_records DI SUPABASE (HANYA UNTUK JOB SCHEDULE)
async function syncPicaToSupabase(job, kategori = '', alasan = '') {
  if (!state.supabaseClient || !job) return;
  // Guard: Unit Request / Unscheduled Job TIDAK BOLEH disimpan ke tabel pica_records
  if (typeof isUnitReqJob === 'function' && isUnitReqJob(job)) {
    console.log('[Supabase PICA Guard] Unit request dikecualikan dari pica_records:', job.id);
    return;
  }
  if (typeof isScheduleJob === 'function' && !isScheduleJob(job)) {
    console.log('[Supabase PICA Guard] Pekerjaan non-schedule dikecualikan dari pica_records:', job.id);
    return;
  }
  try {
    const cleanId = String(job.id || Date.now());
    const picaId = 'PICA-' + cleanId;
    const picaRow = {
      id: picaId,
      job_id: cleanId,
      no_lambung: job.noLambung || job.no_lambung || 'UNIT',
      tanggal: job.tanggal_rencana || job.tanggal || job.tanggalRealisasi || getEffectiveTodayString(),
      shift: parseInt(job.shift || job.shift_rencana || 1, 10),
      cluster: job.cluster || 'Selatan',
      kategori: kategori || job.nonAchCategory || job.non_ach_category || 'Operasional',
      problem_description: alasan || job.alasanNonAch || job.non_ach_reason || job.keterangan || 'Kendala Operasional Non-ACH',
      root_cause: job.keterangan || alasan || '-',
      corrective_action: 'Unit dialihkan / penjadwalan ulang sesuai SOP',
      preventive_action: 'Monitoring kesiapan jalur kerja & kesiapan unit',
      pic: job.opt || job.opt_name || job.mp1 || 'Pengawas Lapangan',
      status: 'Open',
      updated_at: new Date().toISOString()
    };
    const { error } = await state.supabaseClient.from('pica_records').upsert(picaRow, { onConflict: 'id' });
    if (!error) {
      console.log('[Supabase PICA Single Sync OK]', picaId);
    }
  } catch (e) {
    console.warn('[syncPicaToSupabase Error]', e);
  }
}
window.syncPicaToSupabase = syncPicaToSupabase;

// 5. DINONAKTIFKAN TOTAL: PUSH MASSAL PICA DIHAPUS DEMI KEAMANAN DATA
async function pushAllPicaToSupabase(showAlert = false) {
  console.log('[Supabase Guard] pushAllPicaToSupabase diblokir: PICA di cloud hanya disimpan saat ada aksi Non-ACH lapangan.');
  return;
}
window.pushAllPicaToSupabase = pushAllPicaToSupabase;

// 6. TARIK RECORD PICA DARI TABEL pica_records SUPABASE (On-Demand & Throttled)
let _lastPicaFetchTs = 0;
async function loadPicaFromSupabase(force = false) {
  if (!state.supabaseClient) return;
  const now = Date.now();
  if (!force && window._hasLoadedPica && (now - _lastPicaFetchTs < 300000) && Array.isArray(state.picaCloudRecords) && state.picaCloudRecords.length > 0) {
    return;
  }
  try {
    _lastPicaFetchTs = now;
    const { data, error } = await state.supabaseClient.from('pica_records').select(SUPABASE_PICA_COLS).order('tanggal', { ascending: false }).limit(150);
    if (!error && Array.isArray(data)) {
      state.picaCloudRecords = data;
      window._hasLoadedPica = true;
      console.log('[Supabase PICA Load OK] ' + data.length + ' records PICA termuat dari Cloud.');
    }
  } catch (e) {
    console.warn('[loadPicaFromSupabase Error]', e);
  }
}
window.loadPicaFromSupabase = loadPicaFromSupabase;

// 7. SINKRONISASI MURNI DARI CLOUD SUPABASE (PULL DATA SAJA DENGAN OPTIMASI ROLE-BASED)
let _isForceSyncInProgress = false;
async function forceSyncAllDataFromSupabase() {
  if (!state.supabaseClient) {
    showToast('Koneksi Supabase belum aktif! Periksa koneksi internet Anda.', 'error');
    return;
  }
  if (_isForceSyncInProgress) {
    showToast('Sinkronisasi sedang berlangsung, mohon tunggu...', 'info');
    return;
  }
  _isForceSyncInProgress = true;
  showToast('Update data...', 'info');
  try {
    if (typeof resetHistoryCoverageTracker === 'function') resetHistoryCoverageTracker();
    window._hasSanitizedActiveOnce = false;
    window._hasLoadedAcReplacements = false;
    window._hasLoadedAirCleanerReplacements = false;
    window._acRealtimeDirty = true;
    window._acRepRealtimeDirty = true;
    if (window._checkedRosterDates && typeof window._checkedRosterDates.clear === 'function') {
      window._checkedRosterDates.clear();
    }
    window._lastOptRosterFallbackTs = 0;

    const userRole = state.currentUser?.role || 'user';
    const isFieldOp = (userRole === 'mp_lt' || userRole === 'mp_wt' || userRole === 'oilman' || userRole === 'washingman' || userRole === 'operator' || userRole === 'user');

    // OPTIMASI KUOTA EGRESS (Hemat 90%):
    // Operator lapangan HANYA butuh jadwal operasional aktif (jobs) & riwayat hari ini (~15-20 KB).
    // JANGAN bebani kuota dengan mendownload ribuan baris roster dan kontak ke ponsel operator lapangan!
    // Sinkronisasi data master lengkap (Roster, Kontak, Users) khusus dijalankan jika role Admin / Base Control.
    // Tentukan rentang riwayat 1x saja agar tidak terjadi double-fetch job_history saat Sync Manual
    let histStartArg = null;
    let histEndArg = null;
    if (state.activeTab === 'dashboard') {
      const dStart = document.getElementById('dash-filter-start')?.value;
      const dEnd = document.getElementById('dash-filter-end')?.value;
      if (dStart) { histStartArg = dStart; histEndArg = dEnd || dStart; }
    } else if (state.activeTab === 'completed') {
      const cStart = document.getElementById('comp-filter-start-date')?.value || state.completedFilterStartDate;
      const cEnd = document.getElementById('comp-filter-end-date')?.value || state.completedFilterEndDate;
      if (cStart) { histStartArg = cStart; histEndArg = cEnd || cStart; }
    }

    const syncTasks = [
      (typeof loadJobsFromSupabase === 'function' ? loadJobsFromSupabase(true) : Promise.resolve()),
      (typeof loadJobHistoryFromSupabase === 'function' ? loadJobHistoryFromSupabase(true, histStartArg, histEndArg) : Promise.resolve()),
      (typeof loadPicaFromSupabase === 'function' ? loadPicaFromSupabase(true) : Promise.resolve())
    ];
    if ((!isFieldOp || state.activeTab === 'air-cleaner-monitor') && typeof loadAirCleanerFromSupabase === 'function') {
      syncTasks.push(loadAirCleanerFromSupabase(true));
    }

    const effToday = (typeof getEffectiveTodayString === 'function') ? getEffectiveTodayString() : new Date().toISOString().split('T')[0];
    if (!isFieldOp && typeof syncSupabaseMasterData === 'function') {
      syncTasks.unshift(syncSupabaseMasterData(true));
    } else {
      if (typeof loadUnitsFromSupabase === 'function') syncTasks.unshift(loadUnitsFromSupabase(true, false));
      if (typeof loadArmadaFromSupabase === 'function') syncTasks.unshift(loadArmadaFromSupabase(true));
      // Tarik Roster hari ini ke HP personil lapangan (~200 baris, < 20 KB)
      if (typeof ensureRosterForDate === 'function') {
        syncTasks.push(ensureRosterForDate(effToday));
      }
      if (state.currentUser?.nrp && state.supabaseClient) {
        const _rBase = new Date(effToday + 'T00:00:00Z');
        const _rMin = new Date(_rBase); _rMin.setUTCDate(_rMin.getUTCDate() - 7);
        const _rMax = new Date(_rBase); _rMax.setUTCDate(_rMax.getUTCDate() + 7);
        syncTasks.push(
          state.supabaseClient
            .from('master_roster')
            .select(SUPABASE_ROSTER_COLS)
            .eq('nrp', String(state.currentUser.nrp).trim())
            .gte('tanggal', _rMin.toISOString().split('T')[0])
            .lte('tanggal', _rMax.toISOString().split('T')[0])
            .limit(30)
            .then(({ data, error }) => {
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
                  if (matchSpare && typeof resolveArmadaFromShiftCode === 'function') {
                    const resUnit = resolveArmadaFromShiftCode(shiftCode, baseUnit, r.jenis || r.tipe_karyawan);
                    if (resUnit && resUnit !== '-') unitEfektif = resUnit;
                  }
                  const sNum = r.shift || ((shiftCode.toUpperCase().startsWith('N')) ? 2 : 1);
                  return {
                    id: r.id || ('ROSTER-SYNC-' + idx),
                    jenis: r.jenis || r.tipe_karyawan || 'WM',
                    nrp: r.nrp,
                    nik: r.nik || r.nrp,
                    nama: r.nama || opInfo.nama || '-',
                    unit: baseUnit,
                    unitEfektif: unitEfektif,
                    cluster: opInfo.cluster || 'Selatan',
                    periode: r.periode,
                    tanggal: r.tanggal,
                    shift: sNum,
                    kodeShift: shiftCode,
                    isSpare: Boolean(r.is_spare)
                  };
                });
                const curNrp = String(state.currentUser.nrp).trim();
                state.masterRoster = (state.masterRoster || []).filter(r => String(r.nrp).trim() !== curNrp).concat(mapped);
                if (typeof saveMasterRosterToCache === 'function') saveMasterRosterToCache(state.masterRoster);
              }
            })
        );
      }
    }

    const results = await Promise.allSettled(syncTasks);
    if (typeof alignJobsWithMasterUnits === 'function') {
      alignJobsWithMasterUnits();
    }

    // Catatan Anti-Zombie: JANGAN otomatis push cache lokal saat sinkronisasi tarik cloud.
    // Sinkronisasi tombol ini murni menarik (PULL) kondisi terkini dari database Supabase ke web.

    renderDatabaseRosterTable();
    if (typeof renderMasterUnitsTable === 'function') renderMasterUnitsTable();
    if (typeof renderMasterArmadaTable === 'function') renderMasterArmadaTable();
    if (typeof renderMasterOperatorsTable === 'function') renderMasterOperatorsTable();
    if (typeof populateOrderUnitsDatalist === 'function') populateOrderUnitsDatalist();
    if (typeof renderHistoryTable === 'function') renderHistoryTable();
    if (typeof renderPicaTable === 'function') renderPicaTable();
    if (state.activeTab === 'dashboard' && typeof refreshDashboardData === 'function') {
      refreshDashboardData();
    }
    if (typeof renderManpowerDashboard === 'function') {
      renderManpowerDashboard();
    }

    // Render seketika tabel jadwal aktif yang sedang dilihat pengguna
    if (typeof refreshActiveTable === 'function') refreshActiveTable();
    if (state.activeTab === 'lt-schedule' && typeof renderLtScheduleTable === 'function') renderLtScheduleTable();
    else if (state.activeTab === 'wt-schedule' && typeof renderWtScheduleTable === 'function') renderWtScheduleTable();
    else if (state.activeTab === 'lt-unschedule' && typeof renderLtUnscheduleTable === 'function') renderLtUnscheduleTable();
    else if (state.activeTab === 'wt-unschedule' && typeof renderWtUnscheduleTable === 'function') renderWtUnscheduleTable();
    else if (state.activeTab === 'job-requests' && typeof renderAdminJobRequests === 'function') renderAdminJobRequests();
    showToast('Berhasil', 'success');
  } catch (e) {
    console.error('Error saat force sync dari Supabase:', e);
    showToast('Gagal sinkronisasi data dari Supabase: ' + e.message, 'error');
  } finally {
    _isForceSyncInProgress = false;
  }
} window.forceSyncAllDataFromSupabase = forceSyncAllDataFromSupabase;
window.loadRosterFromSupabase = loadRosterFromSupabase;
window.renderDatabaseRosterTable = renderDatabaseRosterTable;
window.runAutoFillTest = runAutoFillTest;
window.downloadOfficialRosterTemplate = downloadOfficialRosterTemplate;
window.handleOrderSubmit = handleOrderSubmit;
window.saveSupabaseConfig = saveSupabaseConfig;
window.renderMasterArmadaTable = renderMasterArmadaTable;
window.openAddArmadaModal = openAddArmadaModal;
window.openEditArmadaModal = openEditArmadaModal;
window.handleSaveArmada = handleSaveArmada;
window.promptDeleteMasterArmada = promptDeleteMasterArmada;
window.executeDeleteMasterArmada = executeDeleteMasterArmada;
window.toggleArmadaSelectMode = toggleArmadaSelectMode;
window.toggleSelectArmadaRow = toggleSelectArmadaRow;
window.toggleSelectAllArmada = toggleSelectAllArmada;
window.promptBulkDeleteArmada = promptBulkDeleteArmada;
window.executeBulkDeleteArmada = executeBulkDeleteArmada;
window.cancelArmadaSelectMode = cancelArmadaSelectMode;
window.openImportArmadaModal = openImportArmadaModal;
window.downloadMasterArmadaTemplate = downloadMasterArmadaTemplate;
window.handleArmadaImportFile = handleArmadaImportFile;
window.processArmadaFile = processArmadaFile;
window.openClusterArmadaModal = openClusterArmadaModal;
window.goToMasterArmadaFromCluster = goToMasterArmadaFromCluster;
window.renderMasterUnitsTable = renderMasterUnitsTable;
window.openAddUnitModal = openAddUnitModal;
window.openEditUnitModal = openEditUnitModal;
window.handleSaveUnit = handleSaveUnit;
window.deleteMasterUnit = deleteMasterUnit;
window.getPersonnelForArmada = getPersonnelForArmada;
window.copyContactNumber = copyContactNumber;
window.formatWaClean = formatWaClean;
window.renderMpKontakProTable = renderMpKontakProTable;
window.renderMpKontakPagination = renderMpKontakPagination;
window.goToMpKontakPage = goToMpKontakPage;
window.changeMpKontakPageSize = changeMpKontakPageSize;
window.handleMpKontakSearchChange = handleMpKontakSearchChange;
window.renderMasterOperatorsPagination = renderMasterOperatorsPagination;
window.goToMasterOperatorsPage = goToMasterOperatorsPage;
window.changeMasterOperatorsPageSize = changeMasterOperatorsPageSize;
window.handleMasterOperatorsSearchChange = handleMasterOperatorsSearchChange;
window.renderMasterOperatorsTable = renderMasterOperatorsTable;
window.promptBulkDeleteOperators = promptBulkDeleteOperators;
window.executeBulkDeleteOperators = executeBulkDeleteOperators;
window.openAddOperatorModal = openAddOperatorModal;
window.openEditOperatorModal = openEditOperatorModal;
window.handleSaveOperator = handleSaveOperator;
window.promptDeleteMasterOperator = promptDeleteMasterOperator;
window.executeDeleteMasterOperator = executeDeleteMasterOperator;
window.openImportOperatorsModal = openImportOperatorsModal;
window.downloadMasterOperatorsTemplate = downloadMasterOperatorsTemplate;
window.handleOperatorsDragOver = handleOperatorsDragOver;
window.handleOperatorsDragLeave = handleOperatorsDragLeave;
window.handleOperatorsDropFile = handleOperatorsDropFile;
window.handleOperatorsImportFile = handleOperatorsImportFile;
window.processOperatorsFile = processOperatorsFile;
window.renderOperatorsImportPreview = renderOperatorsImportPreview;
window.saveImportedOperators = saveImportedOperators;
window.renderMasterAccountsTable = renderMasterAccountsTable;
window.openImportAccountsModal = openImportAccountsModal;
window.downloadMasterAccountsTemplate = downloadMasterAccountsTemplate;
window.handleAccountsDragOver = handleAccountsDragOver;
window.handleAccountsDragLeave = handleAccountsDragLeave;
window.handleAccountsDropFile = handleAccountsDropFile;
window.handleAccountsImportFile = handleAccountsImportFile;
window.saveImportedAccounts = saveImportedAccounts;
window.openAddAccountModal = openAddAccountModal;
window.openEditAccountModal = openEditAccountModal;
window.handleSaveAccount = handleSaveAccount;
window.deleteMasterAccount = promptDeleteMasterAccount;
window.promptDeleteMasterAccount = promptDeleteMasterAccount;
window.executeDeleteAccountConfirmed = executeDeleteAccountConfirmed;
window.openBulkDeleteAccountsModal = openBulkDeleteAccountsModal;
window.openBulkEditAccountsModal = openBulkEditAccountsModal;
window.executeBulkEditAccounts = executeBulkEditAccounts;
window.toggleSelectAllAccounts = toggleSelectAllAccounts;
window.handleAccountRowCheck = handleAccountRowCheck;
window.clearAccountSelection = clearAccountSelection;
window.openEditClusterLtModal = openEditClusterLtModal;
window.appendLtToInput = appendLtToInput;
window.saveClusterLtAssignment = saveClusterLtAssignment;
window.openEditClusterWtModal = openEditClusterWtModal;
window.appendWtToInput = appendWtToInput;
window.saveClusterWtAssignment = saveClusterWtAssignment;
window.promptDeleteMasterUnit = promptDeleteMasterUnit;
window.executeDeleteMasterUnit = executeDeleteMasterUnit;
window.handleMpScheduleClick = handleMpScheduleClick;
window.handleMpUnscheduleClick = handleMpUnscheduleClick;
window.getJobStatusBadge = getJobStatusBadge;
window.openJobDetailModal = openJobDetailModal;
window.promptDeleteJob = promptDeleteJob;
window.executeDeleteJob = executeDeleteJob;
/**
 * Modal Hapus Massal Jadwal (Hapus Tanggal Ini Saja atau Hapus Tanggal Terpilih s/d Akhir Bulan)
 */
function openBulkDeleteScheduleModal(type = 'LT') {
  const isAdmin = isAdminOrPlanner();
  if (!isAdmin) {
    showToast('Akses ditolak: Hanya Admin yang dapat menghapus jadwal massal!', 'error');
    return;
  }
  const isWt = (type === 'WT');
  const targetTypeEl = document.getElementById('bulk-delete-sch-type');
  if (targetTypeEl) targetTypeEl.value = type;

  const filterDate = isWt
    ? (document.getElementById('wt-filter-date')?.value || state.watertruckState?.filterDate || getEffectiveTodayString())
    : (document.getElementById('lt-filter-date')?.value || state.lubetruckState?.filterDate || getEffectiveTodayString());

  const monthKey = filterDate.slice(0, 7);
  const [yearNum, monthNum] = monthKey.split('-').map(Number);
  const lastDay = new Date(yearNum, monthNum, 0).getDate();
  const endOfMonthStr = `${monthKey}-${String(lastDay).padStart(2, '0')}`;

  const formatD = (dStr) => {
    if (!dStr) return '-';
    const p = dStr.split('-');
    return p.length === 3 ? `${p[2]}/${p[1]}/${p[0]}` : dStr;
  };

  const activeCat = isWt ? (state.watertruckState?.activeCategory || 'coal') : (state.lubetruckState?.activeCategory || 'small');

  const catNames = {
    small: 'Small Track', digger: 'Big Digger', aircleaner: 'Air Cleaner', topup: 'Top Up Oil',
    coal: 'Washing Coal', rom: 'Washing ROM', non_coal: 'Washing Non-Coal'
  };

  const subEl = document.getElementById('bulk-delete-sch-subtitle');
  const dateLbl = document.getElementById('bulk-delete-date-label');
  const monthLbl = document.getElementById('bulk-delete-month-label');
  const monthDesc = document.getElementById('bulk-delete-month-desc');

  if (subEl) subEl.textContent = `Kategori: ${catNames[activeCat] || activeCat}`;
  if (dateLbl) dateLbl.textContent = formatD(filterDate);
  if (monthLbl) monthLbl.textContent = `${formatD(filterDate)} s/d ${formatD(endOfMonthStr)}`;
  if (monthDesc) {
    monthDesc.textContent = `Menghapus jadwal kategori ini mulai dari tanggal yang dipilih (${formatD(filterDate)}) hingga akhir bulan (${formatD(endOfMonthStr)}). Jadwal tanggal sebelum ${formatD(filterDate)} tetap aman dan tidak ikut terhapus.`;
  }

  toggleModal('modal-bulk-delete-schedule', true);
}
window.openBulkDeleteScheduleModal = openBulkDeleteScheduleModal;

async function executeBulkDeleteSchedule() {
  const type = document.getElementById('bulk-delete-sch-type')?.value || 'LT';
  const isWt = (type === 'WT');
  const scopeEl = document.querySelector('input[name="bulk-delete-scope"]:checked');
  const scope = scopeEl ? scopeEl.value : 'date';

  const filterDate = isWt
    ? (document.getElementById('wt-filter-date')?.value || state.watertruckState?.filterDate || getEffectiveTodayString())
    : (document.getElementById('lt-filter-date')?.value || state.lubetruckState?.filterDate || getEffectiveTodayString());

  const monthKey = filterDate.slice(0, 7);
  const [yearNum, monthNum] = monthKey.split('-').map(Number);
  const lastDay = new Date(yearNum, monthNum, 0).getDate();
  const endOfMonthStr = `${monthKey}-${String(lastDay).padStart(2, '0')}`;

  const activeCat = isWt ? (state.watertruckState?.activeCategory || 'coal') : (state.lubetruckState?.activeCategory || 'small');

  const targetArray = isWt ? (state.watertruckState?.jobs || []) : (state.lubetruckState?.jobs || []);
  const toDelete = [];
  const toKeep = [];

  targetArray.forEach(j => {
    const jDate = j.tanggal || '';
    const matchCat = (j.cat === activeCat);
    let matchScope = false;

    if (scope === 'date') {
      matchScope = (jDate === filterDate);
    } else {
      // Logika baru sesuai permintaan pengguna:
      // Menghapus mulai dari tanggal yang dipilih (filterDate) dan ke depannya sampai akhir bulan (tgl 30/31).
      // Tanggal sebelum filterDate TIDAK IKUT TERHAPUS (jadwal sebelum tanggal tersebut tetap aman).
      matchScope = (jDate.slice(0, 7) === monthKey && jDate >= filterDate);
    }

    if (matchCat && matchScope) {
      toDelete.push(j);
    } else {
      toKeep.push(j);
    }
  });

  if (toDelete.length === 0) {
    showToast('Tidak ada jadwal yang cocok untuk dihapus!', 'warning');
    toggleModal('modal-bulk-delete-schedule', false);
    return;
  }

  // Update state in-memory murni (tanpa residu cache lokal)
  if (isWt) {
    state.watertruckState.jobs = toKeep;
  } else {
    state.lubetruckState.jobs = toKeep;
  }

  // Hapus dari Supabase secara batch dan bersihkan cache RAM & LocalStorage
  if (window.globalDataCache?.jobs) {
    toDelete.forEach(j => {
      window.globalDataCache.jobs.delete(String(j.id));
    });
  }
  safeSaveTrimmedJobsToStorage();

  if (state.supabaseClient) {
    const ids = toDelete.map(j => String(j.id));
    const targetTable = isWt ? 'jobs_wt' : 'jobs_lt';
    try {
      for (let i = 0; i < ids.length; i += 50) {
        const chunk = ids.slice(i, i + 50);
        await Promise.allSettled([
          state.supabaseClient.from(targetTable).delete().in('id', chunk),
          state.supabaseClient.from('jobs_lt').delete().in('id', chunk),
          state.supabaseClient.from('jobs_wt').delete().in('id', chunk)
        ]);
      }
      console.log(`[Supabase Bulk Delete] ${ids.length} jadwal dihapus dari cloud.`);
    } catch (e) {
      console.warn('[Supabase Bulk Delete Error]', e);
    }
  }

  toggleModal('modal-bulk-delete-schedule', false);
  const formatD = (dStr) => {
    if (!dStr) return '-';
    const p = dStr.split('-');
    return p.length === 3 ? `${p[2]}/${p[1]}/${p[0]}` : dStr;
  };
  const scopeText = (scope === 'date')
    ? `tanggal ${formatD(filterDate)}`
    : `tanggal ${formatD(filterDate)} s/d ${formatD(endOfMonthStr)}`;
  showToast(`Berhasil menghapus ${toDelete.length} jadwal (${scopeText})!`, 'success');

  if (isWt) renderWtScheduleTable();
  else renderLtScheduleTable();
}
window.executeBulkDeleteSchedule = executeBulkDeleteSchedule;

// CONTROLLER MODE PILIH / HAPUS MASAL JADWAL (LT & WT)
// ========================================================================
function toggleLtScheduleSelectMode() {
  if (!isAdminOrPlanner()) {
    if (typeof showToast === 'function') showToast('Fitur ini hanya dapat diakses oleh Administrator.', 'warning');
    return;
  }
  state.isLtSchedSelectMode = !state.isLtSchedSelectMode;
  const btnText = document.getElementById('btn-toggle-select-lt-sched-text');
  const btn = document.getElementById('btn-toggle-select-lt-sched');
  const bar = document.getElementById('lt-sched-bulk-actions-bar');

  if (state.isLtSchedSelectMode) {
    if (btnText) btnText.textContent = 'Keluar Mode Pilih';
    if (btn) btn.className = 'px-3.5 py-1.5 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-900 font-bold text-xs flex items-center space-x-1.5 transition cursor-pointer shadow-2xs border border-amber-300';
    if (bar) bar.classList.remove('hidden');
  } else {
    if (btnText) btnText.textContent = 'Edit / Hapus Masal';
    if (btn) btn.className = 'px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs flex items-center space-x-1.5 transition shadow-2xs cursor-pointer';
    if (bar) bar.classList.add('hidden');
    state.selectedSchedJobIds.clear();
  }
  updateSchedBulkActionBar('LT');
  renderLtScheduleTable();
}
window.toggleLtScheduleSelectMode = toggleLtScheduleSelectMode;

function cancelLtScheduleSelectMode() {
  state.isLtSchedSelectMode = false;
  state.selectedSchedJobIds.clear();
  const btnText = document.getElementById('btn-toggle-select-lt-sched-text');
  const btn = document.getElementById('btn-toggle-select-lt-sched');
  const bar = document.getElementById('lt-sched-bulk-actions-bar');
  if (btnText) btnText.textContent = 'Edit / Hapus Masal';
  if (btn) btn.className = 'px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs flex items-center space-x-1.5 transition shadow-2xs cursor-pointer';
  if (bar) bar.classList.add('hidden');
  updateSchedBulkActionBar('LT');
  renderLtScheduleTable();
}
window.cancelLtScheduleSelectMode = cancelLtScheduleSelectMode;

function toggleWtScheduleSelectMode() {
  if (!isAdminOrPlanner()) {
    if (typeof showToast === 'function') showToast('Fitur ini hanya dapat diakses oleh Administrator.', 'warning');
    return;
  }
  state.isWtSchedSelectMode = !state.isWtSchedSelectMode;
  const btnText = document.getElementById('btn-toggle-select-wt-sched-text');
  const btn = document.getElementById('btn-toggle-select-wt-sched');
  const bar = document.getElementById('wt-sched-bulk-actions-bar');

  if (state.isWtSchedSelectMode) {
    if (btnText) btnText.textContent = 'Keluar Mode Pilih';
    if (btn) btn.className = 'px-3.5 py-1.5 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-900 font-bold text-xs flex items-center space-x-1.5 transition cursor-pointer shadow-2xs border border-amber-300';
    if (bar) bar.classList.remove('hidden');
  } else {
    if (btnText) btnText.textContent = 'Edit / Hapus Masal';
    if (btn) btn.className = 'px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs flex items-center space-x-1.5 transition shadow-2xs cursor-pointer';
    if (bar) bar.classList.add('hidden');
    state.selectedSchedJobIds.clear();
  }
  updateSchedBulkActionBar('WT');
  renderWtScheduleTable();
}
window.toggleWtScheduleSelectMode = toggleWtScheduleSelectMode;

function cancelWtScheduleSelectMode() {
  state.isWtSchedSelectMode = false;
  state.selectedSchedJobIds.clear();
  const btnText = document.getElementById('btn-toggle-select-wt-sched-text');
  const btn = document.getElementById('btn-toggle-select-wt-sched');
  const bar = document.getElementById('wt-sched-bulk-actions-bar');
  if (btnText) btnText.textContent = 'Edit / Hapus Masal';
  if (btn) btn.className = 'px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs flex items-center space-x-1.5 transition shadow-2xs cursor-pointer';
  if (bar) bar.classList.add('hidden');
  updateSchedBulkActionBar('WT');
  renderWtScheduleTable();
}
window.cancelWtScheduleSelectMode = cancelWtScheduleSelectMode;

function toggleSelectSchedJobRow(jobId, checked, type = 'LT') {
  if (checked) state.selectedSchedJobIds.add(jobId);
  else state.selectedSchedJobIds.delete(jobId);
  updateSchedBulkActionBar(type);
}
window.toggleSelectSchedJobRow = toggleSelectSchedJobRow;

function toggleSelectAllClusterSchedJobs(checked, clusterName, type = 'LT', shiftNum = null) {
  const isWt = (type === 'WT');
  const targetArray = isWt ? (state.watertruckState?.jobs || []) : (state.lubetruckState?.jobs || []);
  const activeCat = isWt ? (state.watertruckState?.activeCategory || 'coal') : (state.lubetruckState?.activeCategory || 'small');
  const selectedDate = isWt
    ? (document.getElementById('wt-filter-date')?.value || state.watertruckState?.filterDate || getEffectiveTodayString())
    : (document.getElementById('lt-filter-date')?.value || state.lubetruckState?.filterDate || getEffectiveTodayString());

  targetArray.forEach(j => {
    const matchCat = (j.cat === activeCat);
    const matchDate = (j.tanggal === selectedDate);
    const matchCluster = !clusterName || (getParentCluster(j.cluster).toLowerCase() === clusterName.toLowerCase());
    const matchShift = (shiftNum === null) || (Number(j.shift) === Number(shiftNum));

    if (matchCat && matchDate && matchCluster && matchShift) {
      if (checked) state.selectedSchedJobIds.add(j.id);
      else state.selectedSchedJobIds.delete(j.id);
    }
  });

  updateSchedBulkActionBar(type);
  if (isWt) renderWtScheduleTable();
  else renderLtScheduleTable();
}
window.toggleSelectAllClusterSchedJobs = toggleSelectAllClusterSchedJobs;

function updateSchedBulkActionBar(type = 'LT') {
  const countEl = (type === 'WT')
    ? document.getElementById('wt-sched-selected-count')
    : document.getElementById('lt-sched-selected-count');
  if (countEl) countEl.textContent = `${state.selectedSchedJobIds.size} Job Terpilih`;
}
window.updateSchedBulkActionBar = updateSchedBulkActionBar;

let pendingBulkDeleteSchedType = 'LT';
function _getSelectedSchedAnchorDateAndEndOfMonth(type = 'LT', selectedJobs = []) {
  const isWt = (type === 'WT');
  const filterDate = isWt
    ? (document.getElementById('wt-filter-date')?.value || state.watertruckState?.filterDate || '')
    : (document.getElementById('lt-filter-date')?.value || state.lubetruckState?.filterDate || '');
  const firstSelectedDate = (Array.isArray(selectedJobs) && selectedJobs.length > 0 && selectedJobs[0]?.tanggal)
    ? String(selectedJobs[0].tanggal).split('T')[0]
    : '';
  const rawAnchor = filterDate || firstSelectedDate || ((typeof getEffectiveTodayString === 'function') ? getEffectiveTodayString() : new Date().toISOString().split('T')[0]);
  const anchorDate = (typeof normalizeDateStr === 'function') ? normalizeDateStr(rawAnchor) : String(rawAnchor).split('T')[0];

  const monthKey = anchorDate.slice(0, 7);
  const [yearNum, monthNum] = monthKey.split('-').map(Number);
  const lastDay = (yearNum && monthNum) ? new Date(yearNum, monthNum, 0).getDate() : 31;
  const endOfMonthStr = `${monthKey}-${String(lastDay).padStart(2, '0')}`;
  return { anchorDate, monthKey, endOfMonthStr };
}

function _buildSelectedJobMatchSignature(job, isWt) {
  const noLambung = String(job.noLambung || job.no_lambung || '').trim().toUpperCase();
  const cat = String(job.cat || '').trim().toLowerCase();
  const shiftNum = parseInt(job.shift || job.shift_rencana || 1, 10) || 1;
  const isDailyCategory = ['digger', 'aircleaner', 'air_cleaner', 'topup', 'topup_oil', 'non_coal', 'noncoal'].includes(cat);
  const usesShift = !isDailyCategory;
  const usesRound = isWt && (cat === 'coal' || cat === 'rom');
  const roundNum = usesRound
    ? ((typeof getJobWashingRound === 'function') ? getJobWashingRound(job) : (parseInt(job.washingRound || job.washing_round || (String(job.id || '').toUpperCase().includes('-W2') ? 2 : 1), 10) || 1))
    : 0;
  return {
    noLambung,
    cat,
    usesShift,
    shift: usesShift ? shiftNum : null,
    usesRound,
    round: usesRound ? roundNum : null,
    key: `${noLambung}|${cat}|${usesShift ? shiftNum : '*'}|${usesRound ? roundNum : '*'}`
  };
}

function _doesJobMatchSelectedSignatures(job, sigMap, isWt) {
  if (!job || !sigMap || sigMap.size === 0) return false;
  const sig = _buildSelectedJobMatchSignature(job, isWt);
  return sigMap.has(sig.key);
}

function promptBulkDeleteSelectedJobs(type = 'LT') {
  if (state.selectedSchedJobIds.size === 0) {
    showToast('Pilih setidaknya satu jadwal untuk dihapus!', 'warning');
    return;
  }
  pendingBulkDeleteSchedType = type;
  const isWt = (type === 'WT');
  const targetArray = isWt ? (state.watertruckState?.jobs || []) : (state.lubetruckState?.jobs || []);
  const selectedIdSet = new Set(Array.from(state.selectedSchedJobIds).map(id => String(id)));
  const selectedJobs = targetArray.filter(j => j && selectedIdSet.has(String(j.id)));

  const { anchorDate, endOfMonthStr } = _getSelectedSchedAnchorDateAndEndOfMonth(type, selectedJobs);
  const formatD = (dStr) => {
    if (!dStr) return '-';
    const p = String(dStr).split('-');
    return p.length === 3 ? `${p[2]}/${p[1]}/${p[0]}` : dStr;
  };

  const uniqueUnits = Array.from(new Set(selectedJobs.map(j => String(j.noLambung || j.no_lambung || '').trim().toUpperCase()).filter(Boolean)));
  const unitPreview = uniqueUnits.length > 0 && uniqueUnits.length <= 3
    ? ` (${uniqueUnits.join(', ')})`
    : '';

  const descEl = document.getElementById('bulk-sched-delete-desc');
  if (descEl) {
    descEl.textContent = `Pilih cakupan penghapusan untuk ${state.selectedSchedJobIds.size} jadwal terpilih${unitPreview}.`;
  }
  const dateLbl = document.getElementById('bulk-selected-delete-date-label');
  const monthLbl = document.getElementById('bulk-selected-delete-month-label');
  if (dateLbl) dateLbl.textContent = formatD(anchorDate);
  if (monthLbl) monthLbl.textContent = `${formatD(anchorDate)} s/d ${formatD(endOfMonthStr)}`;

  // Selalu reset pilihan ke "Hapus di tanggal ini saja" sebagai default aman
  const radioDate = document.getElementById('bulk-selected-scope-date');
  if (radioDate) radioDate.checked = true;

  toggleModal('modal-confirm-bulk-delete-selected-jobs', true);
}
window.promptBulkDeleteSelectedJobs = promptBulkDeleteSelectedJobs;

async function executeBulkDeleteSelectedJobs() {
  const type = pendingBulkDeleteSchedType;
  const isWt = (type === 'WT');
  const targetArray = isWt ? (state.watertruckState?.jobs || []) : (state.lubetruckState?.jobs || []);
  const selectedIds = Array.from(state.selectedSchedJobIds).map(id => String(id));

  if (selectedIds.length === 0) {
    toggleModal('modal-confirm-bulk-delete-selected-jobs', false);
    return;
  }

  const scopeEl = document.querySelector('input[name="bulk-selected-delete-scope"]:checked');
  const scope = scopeEl ? scopeEl.value : 'date';

  const confirmBtn = document.getElementById('btn-confirm-bulk-delete-selected-jobs');
  const origBtnText = confirmBtn ? confirmBtn.textContent : 'Ya, Hapus Jadwal';
  if (confirmBtn) {
    confirmBtn.disabled = true;
    confirmBtn.textContent = 'Menghapus...';
  }

  try {
    const selectedIdSet = new Set(selectedIds);
    const selectedJobs = targetArray.filter(j => j && selectedIdSet.has(String(j.id)));
    const { anchorDate, monthKey, endOfMonthStr } = _getSelectedSchedAnchorDateAndEndOfMonth(type, selectedJobs);

    const sigMap = new Map();
    const selectedUnitsSet = new Set();
    const selectedCatsSet = new Set();
    selectedJobs.forEach(j => {
      const sig = _buildSelectedJobMatchSignature(j, isWt);
      if (sig.noLambung) {
        sigMap.set(sig.key, sig);
        selectedUnitsSet.add(sig.noLambung);
      }
      if (sig.cat) selectedCatsSet.add(sig.cat);
    });

    const deleteIdSet = new Set(selectedIds);
    let toKeep = [];

    if (scope === 'month' && sigMap.size > 0) {
      targetArray.forEach(j => {
        if (!j) return;
        const jId = String(j.id);
        if (selectedIdSet.has(jId)) {
          deleteIdSet.add(jId);
          return;
        }
        const rawJDate = String(j.tanggal || '').split('T')[0];
        const jDate = (typeof normalizeDateStr === 'function' && rawJDate) ? normalizeDateStr(rawJDate) : rawJDate;
        const inRange = Boolean(jDate && jDate.slice(0, 7) === monthKey && jDate >= anchorDate && jDate <= endOfMonthStr);
        const jStatus = String(j.status || '').toLowerCase().trim();
        const isAlreadyFinished = ['ach', 'achieved', 'done', 'service', 'bd', 'breakdown', 'non_ach', 'non-ach'].includes(jStatus);
        if (inRange && !isAlreadyFinished && _doesJobMatchSelectedSignatures(j, sigMap, isWt)) {
          deleteIdSet.add(jId);
          return;
        }
        toKeep.push(j);
      });
    } else {
      toKeep = targetArray.filter(j => !j || !selectedIdSet.has(String(j.id)));
    }

    // Update state in-memory murni (tanpa residu cache lokal)
    if (isWt) {
      state.watertruckState.jobs = toKeep;
    } else {
      state.lubetruckState.jobs = toKeep;
    }

    // Sinkronisasi hapus ke Supabase langsung ke tabel fisik
    if (state.supabaseClient) {
      const targetTable = isWt ? 'jobs_wt' : 'jobs_lt';
      try {
        // Jika opsi "Dari tanggal ini s/d akhir bulan", cari juga ID jadwal mendatang di Supabase yang mungkin belum dimuat ke RAM lokal
        if (scope === 'month' && selectedUnitsSet.size > 0) {
          const selectCols = isWt
            ? 'id, cat, tanggal, shift, washing_round, no_lambung, status'
            : 'id, cat, tanggal, shift, no_lambung, status';
          const unitList = Array.from(selectedUnitsSet);
          for (let u = 0; u < unitList.length; u += 40) {
            const unitChunk = unitList.slice(u, u + 40);
            let q = state.supabaseClient
              .from(targetTable)
              .select(selectCols)
              .gte('tanggal', anchorDate)
              .lte('tanggal', endOfMonthStr)
              .in('no_lambung', unitChunk);
            if (selectedCatsSet.size > 0) {
              q = q.in('cat', Array.from(selectedCatsSet));
            }
            const { data: cloudRows, error: cloudErr } = await q;
            if (!cloudErr && Array.isArray(cloudRows)) {
              cloudRows.forEach(row => {
                if (!row || !row.id) return;
                const rId = String(row.id);
                if (selectedIdSet.has(rId)) {
                  deleteIdSet.add(rId);
                  return;
                }
                const rStatus = String(row.status || '').toLowerCase().trim();
                const isRowFinished = ['ach', 'achieved', 'done', 'service', 'bd', 'breakdown', 'non_ach', 'non-ach'].includes(rStatus);
                if (!isRowFinished && _doesJobMatchSelectedSignatures(row, sigMap, isWt)) {
                  deleteIdSet.add(rId);
                }
              });
            }
          }
        }

        const finalDeleteIds = Array.from(deleteIdSet);
        // Bersihkan dari cache RAM & LocalStorage agar saat F5 tidak kembali
        if (window.globalDataCache?.jobs) {
          finalDeleteIds.forEach(id => {
            window.globalDataCache.jobs.delete(String(id));
          });
        }
        safeSaveTrimmedJobsToStorage();

        for (let i = 0; i < finalDeleteIds.length; i += 50) {
          const chunk = finalDeleteIds.slice(i, i + 50);
          await Promise.allSettled([
            state.supabaseClient.from(targetTable).delete().in('id', chunk),
            state.supabaseClient.from('jobs_lt').delete().in('id', chunk),
            state.supabaseClient.from('jobs_wt').delete().in('id', chunk)
          ]);
        }
        console.log(`[Supabase Delete Selected (${scope})] ${finalDeleteIds.length} jadwal berhasil dihapus.`);
      } catch (e) {
        console.warn('[Supabase Delete Selected Error]', e);
      }
    } else {
      if (window.globalDataCache?.jobs) {
        deleteIdSet.forEach(id => {
          window.globalDataCache.jobs.delete(String(id));
        });
      }
      safeSaveTrimmedJobsToStorage();
    }

    const totalDeleted = deleteIdSet.size;
    const formatD = (dStr) => {
      if (!dStr) return '-';
      const p = String(dStr).split('-');
      return p.length === 3 ? `${p[2]}/${p[1]}/${p[0]}` : dStr;
    };
    const scopeText = (scope === 'month')
      ? `tanggal ${formatD(anchorDate)} s/d ${formatD(endOfMonthStr)}`
      : `tanggal ${formatD(anchorDate)}`;

    toggleModal('modal-confirm-bulk-delete-selected-jobs', false);
    showToast(`Berhasil menghapus ${totalDeleted} jadwal terpilih (${scopeText})!`, 'success');

    if (isWt) {
      cancelWtScheduleSelectMode();
    } else {
      cancelLtScheduleSelectMode();
    }
  } finally {
    if (confirmBtn) {
      confirmBtn.disabled = false;
      confirmBtn.textContent = origBtnText;
    }
  }
}
window.executeBulkDeleteSelectedJobs = executeBulkDeleteSelectedJobs;

window.findJobById = findJobById;
window.refreshActiveTable = refreshActiveTable;
window.getUnitTypeFromMaster = getUnitTypeFromMaster;
window.openProfileIdentityModal = openProfileIdentityModal;
window.openProfileSettingsModal = openProfileSettingsModal;
window.closeProfileSettingsModal = closeProfileSettingsModal;
window.confirmFontStepChange = confirmFontStepChange;
window.applyFontStep = applyFontStep;
window.getSavedFontStep = getSavedFontStep;
window.setTextScale = setTextScale;
window.setFontStep = setFontStep;
window.openQuickArmadaSelector = openQuickArmadaSelector;
window.filterQuickArmadaList = filterQuickArmadaList;
window.handleQuickArmadaKeydown = handleQuickArmadaKeydown;
window.applyCustomQuickArmada = applyCustomQuickArmada;
window.selectQuickArmada = selectQuickArmada;
window.toggleMobileDrawer = toggleMobileDrawer;
window.openMobileScheduleContext = openMobileScheduleContext;
window.openMobileUnscheduleContext = openMobileUnscheduleContext;
window.updateMobileHamburgerVisibility = function () { };
window.toggleMobileMoreMenu = toggleMobileMoreMenu;
window.selectMoreMenuTab = selectMoreMenuTab;
window.formatIndonesianDateWithDay = formatIndonesianDateWithDay;
window.getEffectiveTodayString = getEffectiveTodayString;
window.enforceDateRestrictions = enforceDateRestrictions;
window.handleDateFilterChange = handleDateFilterChange;
window.handleLtShiftFilterChange = handleLtShiftFilterChange;
window.handleWtShiftFilterChange = handleWtShiftFilterChange;
window.syncAllDateFiltersToToday = syncAllDateFiltersToToday;
window.openProfileLogoutModal = openProfileLogoutModal;
window.confirmProfileLogout = confirmProfileLogout;
window.renderPersonnelCell = renderPersonnelCell;
window.getMiningWeekRange = getMiningWeekRange;
window.setMiningWeekFilter = setMiningWeekFilter;
window.initDashboardFilters = initDashboardFilters;
window.refreshDashboardData = refreshDashboardData;
window.filterDashboardCategory = filterDashboardCategory;
window.renderDashboardAchievementChart = renderDashboardAchievementChart;
window.renderArmadaJobChart = renderArmadaJobChart;
window.openCategoryAchDetail = openCategoryAchDetail;
window.renderManpowerDashboard = renderManpowerDashboard;
window.switchAdminJobReqSubtab = switchAdminJobReqSubtab;
window.renderAdminJobRequests = renderAdminJobRequests;
window.switchMasterSection = switchMasterSection;
window.openPhotoPreview = openPhotoPreview;
window.closePhotoPreview = closePhotoPreview;
window.zoomPhoto = zoomPhoto;
window.resetPhotoZoom = resetPhotoZoom;
window.handlePhotoWheel = handlePhotoWheel;
window.handlePhotoMouseDown = handlePhotoMouseDown;
window.handlePhotoTouchStart = handlePhotoTouchStart;
window.handlePhotoTouchMove = handlePhotoTouchMove;
window.handlePhotoTouchEnd = handlePhotoTouchEnd;
window.toggleRosterSelectMode = toggleRosterSelectMode;
window.cancelRosterSelectMode = cancelRosterSelectMode;
window.toggleSelectRosterRow = toggleSelectRosterRow;
window.toggleSelectAllRoster = toggleSelectAllRoster;
window.toggleUnitsSelectMode = toggleUnitsSelectMode;
window.cancelUnitsSelectMode = cancelUnitsSelectMode;
window.toggleSelectUnitRow = toggleSelectUnitRow;
window.toggleSelectAllUnits = toggleSelectAllUnits;
window.promptBulkDeleteUnits = promptBulkDeleteUnits;
window.executeBulkDeleteUnits = executeBulkDeleteUnits;
window.openImportUnitsModal = openImportUnitsModal;
window.downloadMasterUnitsTemplate = downloadMasterUnitsTemplate;
window.handleUnitsDragOver = handleUnitsDragOver;
window.handleUnitsDragLeave = handleUnitsDragLeave;
window.handleUnitsDropFile = handleUnitsDropFile;
window.handleUnitsImportFile = handleUnitsImportFile;
window.processUnitsFile = processUnitsFile;
window.renderUnitsImportPreview = renderUnitsImportPreview;
window.handleMpProfilePhotoUpload = handleMpProfilePhotoUpload;
window.handleMpCardBgUpload = handleMpCardBgUpload;
window.applyMpCardTheme = applyMpCardTheme;

