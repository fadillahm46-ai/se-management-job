function openJobDetailModal(jobId, isBackgroundUpdate = false) {
  const modalEl = document.getElementById('modal-job-detail');
  // Jika dipanggil dari sinkronisasi background tapi modal sedang tertutup / user sudah menutup, batalkan dan jangan buka modal
  if (isBackgroundUpdate && modalEl && modalEl.classList.contains('hidden')) {
    return;
  }
  // Jangan timpa form edit inline ketika pengguna sedang mengedit di dalam modal
  if (isBackgroundUpdate && state.isDetailModalEditing) {
    return;
  }
  const job = findJobById(jobId);
  if (!job) return;
  if (!isBackgroundUpdate && typeof exitDetailJobEditMode === 'function') {
    exitDetailJobEditMode(false);
  }
  state.currentDetailJobId = jobId;

  // Pemicu on-demand fetch data berat secara asinkron tanpa memblokir pembukaan modal
  // PENGAMAN MUTLAK: Jangan pernah trigger fetch dari pemanggilan background update agar tidak terjadi infinite recursion / flickering
  if (!isBackgroundUpdate && !job._detailPayloadFetched && typeof fetchJobDetailPayload === 'function') {
    fetchJobDetailPayload(jobId);
  }

  // 1. Header No ID Job (Sesuai Referensi #AT456BB)
  const jobTagEl = document.getElementById('detail-modal-job-tag');
  const standardNoId = (typeof getJobNoId === 'function') ? getJobNoId(job) : (job.noId || job.no_id);
  if (jobTagEl) {
    jobTagEl.textContent = '#' + (standardNoId && standardNoId !== '-' ? standardNoId : (job.id || 'JOB'));
  }

  // 1B. Informasi Unit: No Lambung di atas, Type Unit di bawah (Sesuai Permintaan Foto 4)
  const titleEl = document.getElementById('detail-modal-unit-title');
  if (titleEl) {
    const isAc = (job.cat === 'aircleaner' || job.cat === 'air_cleaner');
    const hasGrs = isAc && (typeof isUnitConcurrentWithGreasing === 'function') && isUnitConcurrentWithGreasing(job.noLambung, job.tanggal);
    titleEl.textContent = (job.noLambung || 'UNIT') + (hasGrs ? ' + GRS' : '');
  }

  // Deteksi apakah Job Request (Form Order) atau Job Terjadwal (SCH)
  const isJobRequest = isJobAnOrderRequest(job);

  // 2. Subtitle / Label Kategori (Sudah memuat Kategori & Keterangan Shift)
  const categoryEl = document.getElementById('detail-modal-category');
  if (categoryEl) {
    if (isJobRequest) {
      categoryEl.textContent = `Job Request (${job.kondisi || 'Permintaan Lapangan'}) • Shift ${job.shift || '1'}`;
    } else {
      const schName = (typeof getJobSchLabel === 'function') ? getJobSchLabel(job) : (job.cat || 'Scheduled');
      categoryEl.textContent = `${schName} • Shift ${job.shift || '1'}`;
    }
  }

  const subLabelEl = document.getElementById('detail-modal-sub-label');
  if (subLabelEl) {
    // Cukup Type Unit di bawah No Lambung
    subLabelEl.textContent = job.typeUnit || job.tipeUnit || 'Unit';
  }

  // 3. Status Badge (Jika pending cukup tampil PENDING di status badge, tanpa label lempok)
  const badgeEl = document.getElementById('detail-modal-status-badge');
  if (badgeEl) {
    badgeEl.innerHTML = (typeof getJobStatusBadge === 'function') ? getJobStatusBadge(job) : (job.status || 'SCHEDULED');
  }
  const pendingBadgeEl = document.getElementById('detail-modal-pending-badge');
  if (pendingBadgeEl) {
    pendingBadgeEl.classList.add('hidden');
  }

  // Tampilan Baris List: Tanggal Waktu & Lokasi
  const waktuDisplayEl = document.getElementById('detail-modal-waktu-display');
  if (waktuDisplayEl) {
    const dateRaw = job.tanggal || job.tanggal_rencana || job.tanggalRealisasi || job.tanggal_eksekusi || '';
    const tglStr = (typeof formatDisplayDate === 'function') ? formatDisplayDate(dateRaw) : (dateRaw || '-');
    waktuDisplayEl.textContent = `${tglStr} \u2022 ${job.waktu || '-'}`;
  }
  const lokasiDisplayEl = document.getElementById('detail-modal-lokasi-display');
  if (lokasiDisplayEl) {
    lokasiDisplayEl.textContent = `${job.lokasi || '-'} (${job.cluster || 'Selatan'})`;
  }

  // 4. Cluster & Lokasi Pit
  const clusterSel = document.getElementById('detail-modal-cluster-select');
  if (clusterSel) {
    if (job.cluster) {
      const cClean = job.cluster.replace(/^KGU\s+/i, '').trim();
      clusterSel.value = cClean;
      if (!clusterSel.value) clusterSel.value = job.cluster;
      if (!clusterSel.value) clusterSel.value = getParentCluster(job.cluster);
    } else {
      clusterSel.value = 'Selatan';
    }
  }
  const feedbackPill = document.getElementById('detail-modal-save-feedback');
  if (feedbackPill) feedbackPill.classList.add('hidden');

  const lokasiInp = document.getElementById('detail-modal-lokasi-input');
  if (lokasiInp) {
    lokasiInp.value = job.lokasi || '';
  }

  // Kontrol Hak Edit Lokasi Pit & Aksi (Aturan keras di menu riwayat: dilarang merubah/mengedit data, hanya fitur hapus untuk admin)
  const inHistoryArray = Array.isArray(state.jobHistory) && state.jobHistory.some(h => {
    if (!h) return false;
    const cId = String(job.id || '');
    return (String(h.job_id) === cId || String(h.id) === cId);
  });
  const isHistoryJob = (state.activeTab === 'completed') || inHistoryArray || (typeof isJobLockedOrFinished === 'function' && isJobLockedOrFinished(job));
  const canEditLoc = !isHistoryJob && (state.currentUser?.role === 'admin' || state.currentUser?.role === 'planner' || state.currentUser?.role === 'mp_lt' || state.currentUser?.role === 'mp_wt' || state.currentUser?.role === 'oilman' || state.currentUser?.role === 'washingman');
  const btnSaveLoc = document.getElementById('detail-modal-btn-save-loc');
  if (btnSaveLoc) {
    if (canEditLoc) btnSaveLoc.classList.remove('hidden');
    else btnSaveLoc.classList.add('hidden');
  }

  // Aturan Pengguna: Pembaruan kluster dan lokasi dihilangkan untuk sch/request yang sudah masuk ke dalam riwayat
  const locCardEl = document.getElementById('detail-modal-loc-card');
  if (locCardEl) {
    if (isHistoryJob) {
      locCardEl.classList.add('hidden');
    } else {
      locCardEl.classList.remove('hidden');
    }
  }
  if (clusterSel) {
    clusterSel.disabled = !canEditLoc;
    clusterSel.title = isHistoryJob ? 'Aturan Keras: Data riwayat pekerjaan tidak dapat dirubah atau diedit' : '';
  }
  if (lokasiInp) {
    lokasiInp.disabled = !canEditLoc;
    lokasiInp.title = isHistoryJob ? 'Aturan Keras: Data riwayat pekerjaan tidak dapat dirubah atau diedit' : '';
  }

  // 5. Waktu Schedule Ditentukan & Akses Edit Waktu (Sesuai Foto 4)
  const waktuSchEl = document.getElementById('detail-modal-waktu-sch');
  if (waktuSchEl) {
    const schDateRaw = job.tanggal || job.tanggal_rencana || job.tanggalRealisasi || job.tanggal_eksekusi || '2026-10-05';
    waktuSchEl.textContent = job.waktu ? `${job.waktu} (${formatDisplayDate(schDateRaw)})` : '-';
  }
  const waktuInp = document.getElementById('detail-modal-waktu-input');
  if (waktuInp) {
    waktuInp.value = job.waktu || '';
    waktuInp.disabled = !canEditLoc;
    waktuInp.title = isHistoryJob ? 'Aturan Keras: Data riwayat pekerjaan tidak dapat dirubah atau diedit' : '';
  }

  const isWt = (job.cat === 'coal' || job.cat === 'rom' || job.cat === 'non_coal' || (job.id && String(job.id).includes('WT')) || job.serviceType === 'watertruck');
  const cleanArmadaDisplay = String(job.armada || job.armada_unit || job.armadaUnit || job.ltUnit || job.wtUnit || (isWt ? 'Water Truck' : 'Lubetruck') || '-').replace(/\s*\(.*?\)/g, '').trim().toUpperCase();
  const ltEl = document.getElementById('detail-modal-lt');
  if (ltEl) ltEl.textContent = cleanArmadaDisplay || '-';

  let modalOpt = job.opt || job.opt_name || job.operator || '-';
  let modalMp1 = job.mp1 || job.personil1 || '-';
  let modalMp2 = job.mp2 || job.personil2 || '-';
  const modalArmada = (cleanArmadaDisplay !== '-' && !cleanArmadaDisplay.startsWith('--')) ? cleanArmadaDisplay : '';

  if ((isDummyPersonnelName(modalOpt) || isDummyPersonnelName(modalMp1) || isDummyPersonnelName(modalMp2)) && modalArmada) {
    const crewShift = (job.jamStart && typeof detectShiftFromTimeString === 'function' ? detectShiftFromTimeString(job.jamStart) : null) || job.shift || 1;
    const crewDate = job.tanggalRealisasi || job.tanggal_eksekusi || job.tanggal || job.tanggal_rencana || '';
    const cFallback = (typeof resolvePersonnelForArmadaExactDate === 'function')
      ? resolvePersonnelForArmadaExactDate(modalArmada, job.cluster, crewShift, crewDate)
      : (typeof getPersonnelForArmada === 'function' ? getPersonnelForArmada(modalArmada, job.cluster, crewShift, crewDate) : null);
    if (cFallback) {
      if (isDummyPersonnelName(modalOpt) && !isDummyPersonnelName(cFallback.opt)) modalOpt = cFallback.opt;
      if (isDummyPersonnelName(modalMp1) && !isDummyPersonnelName(cFallback.mp1)) modalMp1 = cFallback.mp1;
      if (isDummyPersonnelName(modalMp2) && !isDummyPersonnelName(cFallback.mp2)) modalMp2 = cFallback.mp2;
    }
  }

  const optEl = document.getElementById('detail-modal-opt');
  if (optEl) optEl.textContent = modalOpt;

  if (typeof updateDetailModalMpDisplay === 'function') {
    updateDetailModalMpDisplay(modalMp1, modalMp2);
  } else {
    const mp1El = document.getElementById('detail-modal-mp1');
    if (mp1El) mp1El.textContent = modalMp1;
    const mp2El = document.getElementById('detail-modal-mp2');
    if (mp2El) mp2El.textContent = modalMp2;
  }

  // 7. Pelaksanaan: Jam Start, Jam End, Durasi, Tanggal Realisasi
  const tglRealEl = document.getElementById('detail-modal-tgl');
  const rawDate = job.tanggalRealisasi || job.tanggal_eksekusi || job.actionDate || job.tanggal || '';
  let displayDate = '';
  if (rawDate) {
    const parts = String(rawDate).split('T')[0].split('-');
    displayDate = (parts.length === 3) ? `${parts[2]}/${parts[1]}/${parts[0]}` : rawDate;
  }
  if (tglRealEl) {
    if (displayDate && (job.jamStart || job.jamEnd || ['ach', 'achieved', 'done', 'service'].includes(String(job.status || '').toLowerCase()))) {
      tglRealEl.textContent = displayDate;
      tglRealEl.classList.remove('hidden');
    } else {
      tglRealEl.classList.add('hidden');
    }
  }

  const startEl = document.getElementById('detail-modal-start');
  if (startEl) startEl.textContent = job.jamStart || '-';

  const endEl = document.getElementById('detail-modal-end');
  if (endEl) endEl.textContent = job.jamEnd || '-';

  const durasiEl = document.getElementById('detail-modal-durasi');
  if (durasiEl) {
    let durasiHtml = '-';
    if (job.jamStart && job.jamEnd && job.jamStart !== '-' && job.jamEnd !== '-') {
      durasiHtml = calculateDuration(job.jamStart, job.jamEnd, job.durasi);
    } else if (job.durasi) {
      durasiHtml = formatDurationBadge(job.durasi);
    }
    durasiEl.innerHTML = durasiHtml; // innerHTML agar tag badge ditampilkan sebagai badge, bukan teks mentah
  }

  // 8. Evaluasi Kotak HM Unit di Modal Detail:
  // Tampilkan untuk Job Request (LT maupun WT), Job Washing (WT), dan pekerjaan yang memiliki HM tercatat
  const startVal = (job.hmStart !== null && job.hmStart !== undefined && job.hmStart !== '') ? job.hmStart : ((job.hm_start !== null && job.hm_start !== undefined && job.hm_start !== '') ? job.hm_start : ((job.hmStop !== null && job.hmStop !== undefined && job.hmStop !== '') ? job.hmStop : (job.hm_stop || '-')));
  const endVal = (job.hmEnd !== null && job.hmEnd !== undefined && job.hmEnd !== '') ? job.hmEnd : ((job.hm_end !== null && job.hm_end !== undefined && job.hm_end !== '') ? job.hm_end : ((job.hmReady !== null && job.hmReady !== undefined && job.hmReady !== '') ? job.hmReady : (job.hm_ready || '-')));
  const hasValidHm = (startVal !== '-' && startVal !== null && startVal !== undefined && startVal !== '') || (endVal !== '-' && endVal !== null && endVal !== undefined && endVal !== '');

  const hmDetailBox = document.getElementById('detail-modal-hm-box');
  if (hmDetailBox) {
    if (hasValidHm || isJobRequest) {
      hmDetailBox.classList.remove('hidden');
      const hmsEl = document.getElementById('detail-modal-hm-start');
      const hmeEl = document.getElementById('detail-modal-hm-end');
      if (hmsEl) hmsEl.textContent = (startVal !== '-' && startVal !== null && startVal !== undefined) ? startVal : '-';
      if (hmeEl) hmeEl.textContent = (endVal !== '-' && endVal !== null && endVal !== undefined) ? endVal : '-';
    } else {
      hmDetailBox.classList.add('hidden');
    }
  }

  // 8B. Kondisi Lapangan Khusus Washing (WT) - Polosan & hanya tampil ketika unit status ACHIEVED
  const washBox = document.getElementById('detail-modal-washing-box');
  if (washBox) {
    const sStatus = String(job.status || '').toLowerCase().trim();
    const isAch = (sStatus === 'ach' || sStatus === 'achieved' || sStatus === 'done');
    if (isWt && !isJobRequest && isAch) {
      washBox.classList.remove('hidden');
      const wOpt = document.getElementById('detail-modal-wash-opt');
      const wTurun = document.getElementById('detail-modal-wash-turun');
      const wSwing = document.getElementById('detail-modal-wash-swing');
      if (wOpt) wOpt.textContent = job.adaOperator || 'Ya';
      if (wTurun) wTurun.textContent = job.unitTurun || 'Ya';
      if (wSwing) wSwing.textContent = job.unitSwing || 'Ya';
    } else {
      washBox.classList.add('hidden');
    }
  }

  // 9. NAMA PEMESAN & DESKRIPSI PERMINTAAN (KHUSUS JOB REQUEST: DI ATAS TANGGAL & WAKTU):
  const reqPemesanRow = document.getElementById('detail-modal-req-pemesan-row');
  const reqDescRow = document.getElementById('detail-modal-req-desc-row');
  const reqPemesanEl = document.getElementById('detail-modal-req-pemesan');
  const reqDescEl = document.getElementById('detail-modal-req-desc');

  if (isJobRequest) {
    if (reqPemesanRow) reqPemesanRow.classList.remove('hidden');
    if (reqDescRow) reqDescRow.classList.remove('hidden');
    if (reqPemesanEl) reqPemesanEl.textContent = job.namaPemesan || job.pemesan || '-';
    if (reqDescEl) {
      const cleanReqDesc = (job.deskripsi && !job.deskripsi.startsWith('[SERVICE]') && !job.deskripsi.includes('oli Engine') && job.deskripsi !== job.keterangan)
        ? job.deskripsi
        : (job.deskripsiAwal || job.requestedJob || (job.status === 'service' ? 'Service / Maintenance' : (job.kondisi || 'Job Request Lapangan')));
      reqDescEl.textContent = cleanReqDesc || '-';
    }
  } else {
    if (reqPemesanRow) reqPemesanRow.classList.add('hidden');
    if (reqDescRow) reqDescRow.classList.add('hidden');
  }

  // EVIDENCE FOTO (4 FOTO):
  // Hanya untuk job SCH jika ada foto, disembunyikan untuk Job Request
  const evidenceContainer = document.getElementById('detail-modal-evidence-container');
  const fotosEl = document.getElementById('detail-modal-fotos');
  const deskripsiContainer = document.getElementById('detail-modal-deskripsi-container');
  if (deskripsiContainer) deskripsiContainer.classList.add('hidden');

  const isUnexecutedScheduled = (String(job.status || '').toLowerCase().trim() === 'scheduled' && !job.tanggalRealisasi && !job.jamStart && !job.jamEnd);
  const jobStatusLower = String(job.status || '').toLowerCase().trim();
  const isAchievedJob = (jobStatusLower === 'ach' || jobStatusLower === 'achieved' || jobStatusLower === 'done' || String(job.status_final || '').toUpperCase() === 'ACHIEVED');

  if (isJobRequest || !isAchievedJob || isUnexecutedScheduled) {
    // Job request, pekerjaan belum selesai, atau non-ach/service/breakdown/parkir TIDAK MEMILIKI FOTO
    if (evidenceContainer) evidenceContainer.classList.add('hidden');
    if (fotosEl) fotosEl.innerHTML = '';
    job.fotos = [];
    window.__currentDetailJobFotos = [];
  } else {
    // HANYA UNTUK PEKERJAAN BERSTATUS ACHIEVED:
    if (evidenceContainer) {
      evidenceContainer.classList.remove('hidden');
      if (fotosEl) {
        let fotosArray = (Array.isArray(job.fotos) && job.fotos.some(p => p && p.trim())) ? job.fotos : [];
        const standardNoId = (typeof getJobNoId === 'function') ? getJobNoId(job) : (job.noId || job.no_id);
        if (fotosArray.length === 0 && standardNoId && standardNoId !== '-') {
          try {
            const savedNoId = safeStorage.getItem('SE_JOB_FOTOS_' + standardNoId);
            if (savedNoId) {
              const parsed = JSON.parse(savedNoId);
              if (Array.isArray(parsed) && parsed.some(p => p && p.trim())) {
                fotosArray = parsed;
                job.fotos = parsed;
              }
            }
          } catch (e) { }
        }
        if (fotosArray.length === 0 && job.id) {
          try {
            const savedFotos = safeStorage.getItem('SE_JOB_FOTOS_' + job.id);
            if (savedFotos) {
              const parsed = JSON.parse(savedFotos);
              if (Array.isArray(parsed) && parsed.some(p => p && p.trim())) {
                fotosArray = parsed;
                job.fotos = parsed;
              }
            }
          } catch (e) { }
        }
        // Pencarian cerdas ke cleanBaseId (jika di spreadsheet atau cache tersimpan tanpa -HHMM)
        const cleanBaseId = String(standardNoId || job.id || '').replace(/-\d{4}$/, '');
        if (fotosArray.length === 0 && cleanBaseId) {
          try {
            const savedBase = safeStorage.getItem('SE_JOB_FOTOS_' + cleanBaseId);
            if (savedBase) {
              const parsed = JSON.parse(savedBase);
              if (Array.isArray(parsed) && parsed.some(p => p && p.trim())) {
                fotosArray = parsed;
                job.fotos = parsed;
              }
            }
          } catch (e) { }
        }
        if (fotosArray.length === 0 && state.jobPhotosMap) {
          if (standardNoId && state.jobPhotosMap[standardNoId]) {
            fotosArray = state.jobPhotosMap[standardNoId];
            job.fotos = fotosArray;
          } else if (job.id && state.jobPhotosMap[job.id]) {
            fotosArray = state.jobPhotosMap[job.id];
            job.fotos = fotosArray;
          } else if (cleanBaseId && state.jobPhotosMap[cleanBaseId]) {
            fotosArray = state.jobPhotosMap[cleanBaseId];
            job.fotos = fotosArray;
          }
        }
        if (fotosArray.length === 0 && job.serviceNotes && job.serviceNotes.includes('PHOTOS:')) {
          try {
            const raw = job.serviceNotes.slice(job.serviceNotes.indexOf('PHOTOS:') + 7);
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed) && parsed.some(p => p && p.trim())) {
              fotosArray = parsed;
              job.fotos = parsed;
            }
          } catch (e) { }
        }

        const hasLocalBase64 = fotosArray.some(f => f && typeof f === 'string' && f.startsWith('data:image/'));
        const syncCont = document.getElementById('detail-modal-sync-container');
        if (syncCont) {
          syncCont.innerHTML = '';
        }

        // Jalankan sinkronisasi upload Google Drive otomatis di background tanpa tombol
        if (hasLocalBase64) {
          setTimeout(() => {
            if (state.currentDetailJobId === job.id && typeof syncDetailJobPhotosToGoogleDrive === 'function') {
              syncDetailJobPhotosToGoogleDrive(job.id);
            }
          }, 400);
        }

        const validDetailPhotos = fotosArray.filter(p => p && typeof p === 'string' && p.trim() !== '');
        if (validDetailPhotos.length === 0) {
          if (state.supabaseClient && !job._photosChecked) {
            // Tampilan Lazy Loading Wireframe Skeleton Boxes (Sesuai Foto 3, tanpa spinner spiral dan tanpa teks)
            if (evidenceContainer) evidenceContainer.classList.remove('hidden');
            if (fotosEl) {
              fotosEl.innerHTML = `
                <div class="col-span-full grid grid-cols-2 sm:grid-cols-4 gap-2 w-full animate-pulse select-none">
                  <div class="h-28 sm:h-32 rounded-xl bg-slate-200"></div>
                  <div class="h-28 sm:h-32 rounded-xl bg-slate-200"></div>
                  <div class="h-28 sm:h-32 rounded-xl bg-slate-200"></div>
                  <div class="h-28 sm:h-32 rounded-xl bg-slate-200"></div>
                </div>
              `;
            }
          } else {
            if (evidenceContainer) {
              evidenceContainer.classList.add('hidden');
            }
            if (fotosEl) {
              fotosEl.innerHTML = '';
            }
          }
        } else {
          // Jika ada foto: otomatis muncul sendiri foto-fotonya
          if (evidenceContainer) {
            evidenceContainer.classList.remove('hidden');
          }
          window.__currentDetailJobFotos = validDetailPhotos;
          fotosEl.innerHTML = validDetailPhotos.map((src, i) => {
            const label = `Foto ${i + 1}`;
            const directImgSrc = (typeof formatDriveImageUrl === 'function') ? formatDriveImageUrl(src) : src;

            return `
              <div onclick="previewCurrentDetailPhoto(${i})" role="button" tabindex="0"
                onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();previewCurrentDetailPhoto(${i})}"
                class="group relative rounded-xl overflow-hidden border border-slate-200 bg-slate-100 cursor-pointer shadow-xs hover:shadow-md transition duration-150 select-none transform-gpu"
                style="transform: translateZ(0); backface-visibility: hidden;">
                <div class="h-28 sm:h-32 w-full overflow-hidden bg-slate-100 flex items-center justify-center pointer-events-none relative">
                  <div class="absolute inset-0 bg-slate-200 animate-pulse"></div>
                  <img src="${directImgSrc}" alt="${label}" class="w-full h-full object-cover group-hover:scale-105 transition-all duration-300 pointer-events-none select-none transform-gpu will-change-transform opacity-0" loading="lazy" onload="this.classList.remove('opacity-0'); this.previousElementSibling?.remove();" onerror="this.onerror=null;this.parentElement.innerHTML='<div class=\\'text-slate-400 text-xs p-3 text-center\\'>Gagal memuat foto</div>';">
                </div>
                <div class="pointer-events-none select-none absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 flex flex-col items-center justify-center transition-opacity duration-150 p-1.5 text-center">
                  <svg class="w-5 h-5 text-white mb-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0zM10 7v3m0 0v3m0-3h3m-3 0H7"></path>
                  </svg>
                  <span class="text-[9px] text-white font-bold leading-tight">Klik Perbesar Foto</span>
                </div>
                <div class="pointer-events-none select-none absolute bottom-0 inset-x-0 bg-slate-950/80 backdrop-blur-xs py-0.5 px-2 flex items-center justify-between">
                  <span class="text-[9px] font-bold text-white truncate">${label}</span>
                  <span class="text-[8px] font-medium text-emerald-400">Lihat Full</span>
                </div>
              </div>
            `;
          }).join('');
        }
      }
    }
  }

  // 11. Keterangan / Kendala / Keterangan Oilman (Format baris di bawah Hour Meter)
  const ketLabelEl = document.getElementById('detail-modal-keterangan-label');
  const ketEl = document.getElementById('detail-modal-keterangan');
  if (ketLabelEl) {
    if (isJobRequest) {
      ketLabelEl.textContent = isWt ? 'Keterangan Washingman' : 'Keterangan Oilman';
    } else {
      ketLabelEl.textContent = 'Catatan / Kendala';
    }
  }
  if (ketEl) {
    const rawJobKet = job.alasanNonAch || job.keterangan || job.kendala || 'Nihil / Tidak ada kendala';
    const formattedKet = (typeof formatTopUpAchKeterangan === 'function') ? formatTopUpAchKeterangan(job, rawJobKet) : rawJobKet;
    ketEl.textContent = formatKendalaText(formattedKet);
  }



  // 12. Akses Hapus & Edit Penugasan / Riwayat (KHUSUS AKSES ADMIN SAJA) - Tampilan Ikon Ringkas
  const isAdminUser = isAdminOrPlanner();
  const delBtnFooter = document.getElementById('detail-modal-btn-delete-footer');
  if (delBtnFooter) {
    if (isAdminUser) {
      const delTitle = isHistoryJob ? 'Hapus Riwayat' : 'Hapus Jadwal Unit';
      delBtnFooter.setAttribute('title', delTitle);
      delBtnFooter.setAttribute('aria-label', delTitle);
      delBtnFooter.innerHTML = `
        <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path>
        </svg>
      `;
      delBtnFooter.className = 'w-9 h-9 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 transition cursor-pointer flex items-center justify-center';
      delBtnFooter.style.display = '';
    } else {
      delBtnFooter.classList.add('hidden');
      delBtnFooter.classList.remove('flex');
      delBtnFooter.style.display = 'none';
    }
  }

  // Tombol Edit Detail (Ikon Pensil): KHUSUS untuk data Riwayat & HANYA untuk role Admin
  const editBtnFooter = document.getElementById('detail-modal-btn-edit');
  if (editBtnFooter) {
    if (isAdminUser && isHistoryJob) {
      editBtnFooter.classList.remove('hidden');
      editBtnFooter.classList.add('flex');
      editBtnFooter.style.display = '';
    } else {
      editBtnFooter.classList.add('hidden');
      editBtnFooter.classList.remove('flex');
      editBtnFooter.style.display = 'none';
    }
  }

  toggleModal('modal-job-detail', true);
}

// ============================================================================
// EDIT INLINE MODAL DETAIL JOB (KHUSUS REALISASI JAM & ARMADA + AUTO PERSONIL)
// ============================================================================
function normalizeTimeToHHMM(rawTime) {
  if (!rawTime || typeof rawTime !== 'string') return '';
  const clean = rawTime.trim().replace('.', ':');
  if (!clean || clean === '-') return '';
  const m = clean.match(/^(\d{1,2}):(\d{2})/);
  if (!m) return '';
  const hh = parseInt(m[1], 10);
  const mm = parseInt(m[2], 10);
  if (isNaN(hh) || isNaN(mm) || hh < 0 || hh > 23 || mm < 0 || mm > 59) return '';
  return String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0');
}
window.normalizeTimeToHHMM = normalizeTimeToHHMM;

function updateDetailModalMpDisplay(mp1Val, mp2Val) {
  const mp1El = document.getElementById('detail-modal-mp1');
  const mp2El = document.getElementById('detail-modal-mp2');
  const sepEl = document.getElementById('detail-modal-mp-sep');
  const clean1 = (mp1Val && String(mp1Val).trim() !== '') ? String(mp1Val).trim() : '-';
  const clean2 = (mp2Val && String(mp2Val).trim() !== '') ? String(mp2Val).trim() : '-';
  const has1 = clean1 !== '-' && clean1 !== '--';
  const has2 = clean2 !== '-' && clean2 !== '--';

  if (has1 && has2) {
    if (mp1El) mp1El.textContent = clean1;
    if (sepEl) sepEl.classList.remove('hidden');
    if (mp2El) {
      mp2El.textContent = clean2;
      mp2El.classList.remove('hidden');
    }
  } else if (has1) {
    if (mp1El) mp1El.textContent = clean1;
    if (sepEl) sepEl.classList.add('hidden');
    if (mp2El) {
      mp2El.textContent = '';
      mp2El.classList.add('hidden');
    }
  } else if (has2) {
    if (mp1El) mp1El.textContent = clean2;
    if (sepEl) sepEl.classList.add('hidden');
    if (mp2El) {
      mp2El.textContent = '';
      mp2El.classList.add('hidden');
    }
  } else {
    if (mp1El) mp1El.textContent = '-';
    if (sepEl) sepEl.classList.add('hidden');
    if (mp2El) {
      mp2El.textContent = '';
      mp2El.classList.add('hidden');
    }
  }
}
window.updateDetailModalMpDisplay = updateDetailModalMpDisplay;

async function ensureCompleteRosterForJobDate(targetDate) {
  if (!targetDate || !state.supabaseClient) return false;
  const normDate = (typeof normalizeDateStr === 'function')
    ? normalizeDateStr(targetDate)
    : String(targetDate).trim().split('T')[0];
  if (!normDate) return false;

  const roster = Array.isArray(state.masterRoster) ? state.masterRoster : [];
  const rowsForDate = roster.filter(r => {
    const rNorm = (typeof normalizeDateStr === 'function') ? normalizeDateStr(r.tanggal) : String(r.tanggal || '').split('T')[0];
    return rNorm === normDate;
  });
  const hasOpt = rowsForDate.some(r => String(r.jenis || '').toUpperCase() === 'OPT');
  const hasMp = rowsForDate.some(r => {
    const j = String(r.jenis || '').toUpperCase();
    return j === 'OM' || j === 'WM';
  });
  if (hasOpt && hasMp) return false;

  window._completeRosterDateChecks = window._completeRosterDateChecks || new Map();
  const prevTs = window._completeRosterDateChecks.get(normDate) || 0;
  if (Date.now() - prevTs < 5 * 60 * 1000) return false;

  window._inFlightCompleteRosterDate = window._inFlightCompleteRosterDate || new Map();
  if (window._inFlightCompleteRosterDate.has(normDate)) {
    return window._inFlightCompleteRosterDate.get(normDate);
  }

  const task = (async () => {
    try {
      const cols = (typeof SUPABASE_ROSTER_COLS !== 'undefined')
        ? SUPABASE_ROSTER_COLS
        : 'id,nrp,nama,tanggal,shift,jenis,unit,unit_efektif,kode_shift,periode,is_spare';
      let query = state.supabaseClient.from('master_roster').select(cols);
      if (targetDate !== normDate) {
        query = query.or(`tanggal.eq.${normDate},tanggal.eq.${targetDate}`);
      } else {
        query = query.eq('tanggal', normDate);
      }
      const { data, error } = await query;
      if (error) return false;

      const existingRoster = Array.isArray(state.masterRoster) ? state.masterRoster : [];
      const existingKeys = new Set(existingRoster.map(r => r.id || `${r.nrp}_${r.tanggal}_${r.shift}`));
      const opMap = {};
      if (Array.isArray(state.masterOperators)) {
        state.masterOperators.forEach(o => { if (o.nrp) opMap[String(o.nrp).trim()] = o; });
      }

      let addedCount = 0;
      if (Array.isArray(data) && data.length > 0) {
        data.forEach((r, idx) => {
          const opInfo = opMap[String(r.nrp || '').trim()] || {};
          const baseUnit = r.unit || opInfo.unit || '-';
          let unitEfektif = r.unit_efektif || baseUnit;
          const shiftCode = String(r.kode_shift || r.shift_code || 'DWS').trim();
          const matchSpare = shiftCode.match(/^[DN](\d{2,5})$/i);
          if (matchSpare && typeof resolveArmadaFromShiftCode === 'function') {
            const resolvedUnit = resolveArmadaFromShiftCode(shiftCode, baseUnit, r.jenis || r.tipe_karyawan);
            if (resolvedUnit && resolvedUnit !== '-') unitEfektif = resolvedUnit;
          }
          if (String(unitEfektif).trim().toUpperCase() === 'LT2520') unitEfektif = 'WT2520';
          const shiftNum = r.shift || (shiftCode.toUpperCase().startsWith('N') ? 2 : 1);
          const armMatch = (state.masterArmada || []).find(a => (a.unit || '').toUpperCase() === String(unitEfektif || baseUnit).toUpperCase());
          const row = {
            id: r.id || (`ROSTER-EDIT-${normDate}-${idx}`),
            jenis: r.jenis || r.tipe_karyawan || 'OPT',
            nrp: r.nrp,
            nik: r.nrp,
            nama: r.nama || opInfo.nama || '-',
            unit: baseUnit,
            unitEfektif: unitEfektif,
            cluster: armMatch?.cluster || opInfo.cluster || 'Selatan',
            periode: r.periode,
            tanggal: r.tanggal,
            shift: shiftNum,
            kodeShift: shiftCode,
            isSpare: r.is_spare !== undefined ? Boolean(r.is_spare) : Boolean(matchSpare)
          };
          const k = row.id || `${row.nrp}_${row.tanggal}_${row.shift}`;
          if (!existingKeys.has(k)) {
            existingRoster.push(row);
            existingKeys.add(k);
            addedCount++;
          }
        });
      }

      window._completeRosterDateChecks.set(normDate, Date.now());
      if (addedCount > 0) {
        state.masterRoster = existingRoster;
        if (typeof saveMasterRosterToCache === 'function') {
          saveMasterRosterToCache(existingRoster);
        }
      }
      return addedCount > 0;
    } catch (err) {
      console.warn('[ensureCompleteRosterForJobDate Warn]', err);
      return false;
    } finally {
      window._inFlightCompleteRosterDate.delete(normDate);
    }
  })();

  window._inFlightCompleteRosterDate.set(normDate, task);
  return task;
}
window.ensureCompleteRosterForJobDate = ensureCompleteRosterForJobDate;

function resolvePersonnelForArmadaExactDate(armadaUnit, cluster = 'Selatan', shiftNum = 1, targetDate = '') {
  const cleanArmada = String(armadaUnit || '').replace(/\s*\(.*?\)/g, '').trim().toUpperCase();
  if (!cleanArmada || cleanArmada === '-' || cleanArmada.startsWith('--')) {
    return { opt: '-', mp1: '-', mp2: '-', matchedExactDate: false };
  }

  const normTargetDate = (typeof normalizeDateStr === 'function' && targetDate)
    ? normalizeDateStr(targetDate)
    : String(targetDate || '').trim().split('T')[0];
  const targetShift = Number(shiftNum) || 1;
  const isWt = cleanArmada.startsWith('WT');
  const targetJenis = isWt ? 'WM' : 'OM';
  const cleanArmadaNorm = cleanArmada.replace(/[^A-Z0-9]/g, '');

  const roster = Array.isArray(state.masterRoster) ? state.masterRoster : [];
  const rowsForExactDate = normTargetDate
    ? roster.filter(r => {
      const rNorm = (typeof normalizeDateStr === 'function') ? normalizeDateStr(r.tanggal) : String(r.tanggal || '').split('T')[0];
      return rNorm === normTargetDate;
    })
    : [];

  // Jika roster untuk tanggal tersebut belum ada sama sekali di memori, fallback ke helper standar
  if (rowsForExactDate.length === 0) {
    const fb = (typeof getPersonnelForArmada === 'function')
      ? getPersonnelForArmada(cleanArmada, cluster, targetShift, normTargetDate || targetDate)
      : { opt: '-', mp1: '-', mp2: '-' };
    return { opt: fb.opt || '-', mp1: fb.mp1 || '-', mp2: fb.mp2 || '-', matchedExactDate: false };
  }

  const isOffOrCuti = (r) => {
    if (r.isOff === true) return true;
    const k = String(r.kodeShift || r.kode_shift || '').trim().toUpperCase();
    return ['OOFF', 'OFF', 'CCUTI', 'CUTI', 'INDK', 'INDR', 'TR', 'HR'].includes(k) || k.includes('OFF') || k.includes('CUTI');
  };

  const shiftMatch = (r) => {
    let sNum = Number(r.shift);
    const rawCode = String(r.kodeShift || r.kode_shift || '').trim().toUpperCase();
    if (rawCode.startsWith('N') || rawCode === 'NS' || rawCode === 'NIGHT') sNum = 2;
    else if (rawCode.startsWith('D') || rawCode === 'DS' || rawCode === 'DAY') sNum = 1;
    if (!sNum) return true;
    return sNum === targetShift;
  };

  const getEffectiveUnitNorm = (r) => {
    let eff = String(r.unitEfektif || r.unit_efektif || '').trim().toUpperCase();
    if (!eff || eff === '-' || eff === 'SPARE') {
      eff = String(r.unit || '').trim().toUpperCase();
    }
    if (eff === 'LT2520') eff = 'WT2520';
    return eff.replace(/[^A-Z0-9]/g, '');
  };

  const activeDateRows = rowsForExactDate.filter(r => !isOffOrCuti(r) && shiftMatch(r));

  // 1. Cari MP (OM untuk LT, WM untuk WT) khusus pada tanggal & shift tersebut
  const matchedMp = [];
  activeDateRows.forEach(r => {
    const j = String(r.jenis || r.tipe_karyawan || '').trim().toUpperCase();
    if (j !== targetJenis) return;
    if (getEffectiveUnitNorm(r) !== cleanArmadaNorm) return;
    const nm = String(r.nama || '').trim();
    if (nm && nm !== '-' && !matchedMp.some(m => m.toUpperCase() === nm.toUpperCase())) {
      matchedMp.push(nm);
    }
  });

  // 2. Cari OPT khusus pada tanggal & shift tersebut (prioritaskan spare pengganti aktif jika ada)
  const optCandidates = activeDateRows.filter(r => {
    const j = String(r.jenis || r.tipe_karyawan || '').trim().toUpperCase();
    return j === 'OPT' && getEffectiveUnitNorm(r) === cleanArmadaNorm;
  });
  const matchedOptRow = optCandidates.find(r => Boolean(r.isSpare || r.is_spare)) || optCandidates[0] || null;

  return {
    opt: (matchedOptRow && matchedOptRow.nama && matchedOptRow.nama !== '-') ? String(matchedOptRow.nama).trim() : '-',
    mp1: matchedMp[0] || '-',
    mp2: matchedMp[1] || '-',
    matchedExactDate: true
  };
}
window.resolvePersonnelForArmadaExactDate = resolvePersonnelForArmadaExactDate;

function getEditableArmadaOptionsForJob(job, currentArmada) {
  const isWt = (typeof isJobWaterTruck === 'function')
    ? isJobWaterTruck(job)
    : (['coal', 'rom', 'non_coal'].includes(job?.cat) || String(job?.id || '').toUpperCase().startsWith('WT') || job?.serviceType === 'watertruck');

  const allMaster = (Array.isArray(state.masterArmada) && state.masterArmada.length > 0)
    ? state.masterArmada
    : (typeof DEFAULT_MASTER_ARMADA !== 'undefined' ? DEFAULT_MASTER_ARMADA : []);

  const jobParentCluster = (typeof getParentCluster === 'function' ? getParentCluster(job?.cluster || 'Selatan') : (job?.cluster || 'Selatan')).toUpperCase();
  const groupMap = new Map();
  const seenUnits = new Set();

  const addUnit = (unitCode, clusterName, statusLabel = '') => {
    const cleanU = String(unitCode || '').replace(/\s*\(.*?\)/g, '').trim().toUpperCase();
    if (!cleanU || cleanU === '-' || cleanU.startsWith('--') || seenUnits.has(cleanU)) return;
    seenUnits.add(cleanU);
    const cleanC = String(clusterName || 'LAINNYA').replace(/^KGU\s+/i, '').trim().toUpperCase() || 'LAINNYA';
    if (!groupMap.has(cleanC)) groupMap.set(cleanC, []);
    groupMap.get(cleanC).push({ unit: cleanU, cluster: cleanC, status: statusLabel });
  };

  // 1. Dari Master Armada (ikut sertakan semua unit bertipe sesuai agar armada historis tetap bisa dipilih)
  allMaster.forEach(a => {
    const u = String(a.unit || a.nomor || '').trim().toUpperCase();
    const t = String(a.typeUnit || a.tipe || a.jenis || '').toLowerCase();
    const matchType = isWt
      ? (t.includes('water') || t.includes('wt') || u.startsWith('WT'))
      : (t.includes('lube') || t.includes('lt') || u.startsWith('LT'));
    if (!matchType || !u) return;
    const st = String(a.status || 'Aktif').trim();
    const isNonActive = (a.statusAktif === false) || (st && !['Aktif', 'Operasi', 'Operasional'].includes(st));
    addUnit(u, a.cluster || 'Selatan', isNonActive ? st : '');
  });

  // 2. Dari assignment cluster (jika ada armada tambahan yang tidak di master)
  const assignedObj = isWt ? state.clusterWtAssigned : state.clusterLtAssigned;
  if (assignedObj && typeof assignedObj === 'object') {
    Object.entries(assignedObj).forEach(([cKey, valStr]) => {
      String(valStr || '').split(',').map(s => s.trim()).filter(Boolean).forEach(u => {
        addUnit(u, cKey, '');
      });
    });
  }

  // 3. Pastikan armada saat ini selalu tersedia di dropdown
  const cleanCurr = String(currentArmada || '').replace(/\s*\(.*?\)/g, '').trim().toUpperCase();
  if (cleanCurr && cleanCurr !== '-' && !cleanCurr.startsWith('--') && !['WATER TRUCK', 'LUBETRUCK'].includes(cleanCurr)) {
    addUnit(cleanCurr, job?.cluster || 'LAINNYA', '');
  }

  // Urutkan grup: cluster job paling atas, sisanya alfabetis
  const sortedGroups = Array.from(groupMap.entries()).sort(([a], [b]) => {
    const aMatch = (a === jobParentCluster);
    const bMatch = (b === jobParentCluster);
    if (aMatch && !bMatch) return -1;
    if (!aMatch && bMatch) return 1;
    return a.localeCompare(b);
  });
  sortedGroups.forEach(([, list]) => list.sort((x, y) => x.unit.localeCompare(y.unit)));
  return sortedGroups;
}

function enterDetailJobEditMode() {
  if (!isAdminOrPlanner()) {
    showToast('Akses ditolak: Hanya Admin yang dapat mengedit data riwayat!', 'error');
    return;
  }
  const jobId = state.currentDetailJobId;
  const job = findJobById(jobId);
  if (!job) {
    showToast('Data job tidak ditemukan.', 'error');
    return;
  }
  const checkIdStr = String(job.id || jobId || '');
  const inHistoryArr = Array.isArray(state.jobHistory) && state.jobHistory.some(h => h && (
    String(h.id || '') === checkIdStr ||
    String(h.job_id || '') === checkIdStr ||
    String(h.no_id || '') === checkIdStr
  ));
  const isHistoryJob = (state.activeTab === 'completed') || inHistoryArr || (typeof isJobLockedOrFinished === 'function' && isJobLockedOrFinished(job));
  if (!isHistoryJob) {
    showToast('Edit detail hanya tersedia untuk data di menu Riwayat (khusus Admin)!', 'warning');
    return;
  }

  const rawArmada = String(job.armada || job.armada_unit || job.armadaUnit || job.ltUnit || job.wtUnit || '').replace(/\s*\(.*?\)/g, '').trim().toUpperCase();
  const cleanOriginalArmada = (rawArmada && rawArmada !== '-' && !rawArmada.startsWith('--') && !['WATER TRUCK', 'LUBETRUCK'].includes(rawArmada)) ? rawArmada : '';
  const rawDate = job.tanggalRealisasi || job.tanggal_eksekusi || job.actionDate || job.tanggal || job.tanggal_rencana || '';
  const normJobDate = (typeof normalizeDateStr === 'function' && rawDate)
    ? normalizeDateStr(rawDate)
    : String(rawDate || '').split('T')[0];

  const origOpt = (document.getElementById('detail-modal-opt')?.textContent || job.opt || job.opt_name || '-').trim() || '-';
  const origMp1 = (job.mp1 && job.mp1 !== '-') ? String(job.mp1).trim() : ((document.getElementById('detail-modal-mp1')?.textContent || '-').trim() || '-');
  const origMp2 = (job.mp2 && job.mp2 !== '-') ? String(job.mp2).trim() : ((document.getElementById('detail-modal-mp2')?.textContent || '-').trim() || '-');

  const origStartHHMM = normalizeTimeToHHMM(job.jamStart || job.jam_start || '');
  const origEndHHMM = normalizeTimeToHHMM(job.jamEnd || job.jam_end || '');
  const baseShift = (origStartHHMM && typeof detectShiftFromTimeString === 'function' ? detectShiftFromTimeString(origStartHHMM) : null)
    || Number(job.shift || job.shift_rencana) || 1;

  state.isDetailModalEditing = true;
  state._detailEditContext = {
    jobId: String(jobId),
    jobDate: normJobDate,
    originalJobDate: normJobDate,
    jobCluster: job.cluster || 'Selatan',
    baseShift: baseShift,
    originalArmada: cleanOriginalArmada,
    originalOpt: origOpt,
    originalMp1: origMp1,
    originalMp2: origMp2,
    resolvedOpt: origOpt,
    resolvedMp1: origMp1,
    resolvedMp2: origMp2,
    armadaChanged: false
  };

  // 1. Populate dropdown Armada
  const armadaSel = document.getElementById('detail-modal-edit-armada');
  if (armadaSel) {
    const groups = getEditableArmadaOptionsForJob(job, cleanOriginalArmada);
    let html = '<option value="">-- Pilih Armada --</option>';
    groups.forEach(([clusterLabel, items]) => {
      html += `<optgroup label="${clusterLabel}">`;
      items.forEach(item => {
        const label = item.status ? `${item.unit} (${item.status})` : item.unit;
        const selAttr = (item.unit === cleanOriginalArmada) ? ' selected' : '';
        html += `<option value="${item.unit}"${selAttr}>${label}</option>`;
      });
      html += '</optgroup>';
    });
    armadaSel.innerHTML = html;
    armadaSel.value = cleanOriginalArmada || '';
  }

  // 2. Isi input Realisasi Tanggal & Jam (Tanggal, Jam Mulai & Jam Selesai) + durasi live
  const startInp = document.getElementById('detail-modal-edit-jam-start');
  const endInp = document.getElementById('detail-modal-edit-jam-end');
  const editTglEl = document.getElementById('detail-modal-edit-real-tgl');
  if (startInp) startInp.value = origStartHHMM;
  if (endInp) endInp.value = origEndHHMM;
  if (editTglEl) {
    editTglEl.value = normJobDate || '';
  }
  handleDetailEditTimeChange();

  // 3. Toggle visibilitas tampilan View -> Edit (HANYA Armada & Realisasi Tanggal/Jam)
  document.getElementById('detail-modal-lt')?.classList.add('hidden');
  document.getElementById('detail-modal-edit-armada-wrap')?.classList.remove('hidden');
  document.getElementById('detail-modal-realisasi-view')?.classList.add('hidden');
  document.getElementById('detail-modal-edit-realisasi-wrap')?.classList.remove('hidden');
  const footerViewEl = document.getElementById('detail-modal-footer-view');
  const footerEditEl = document.getElementById('detail-modal-footer-edit');
  if (footerViewEl) {
    footerViewEl.classList.add('hidden');
    footerViewEl.classList.remove('flex');
    footerViewEl.style.display = 'none';
  }
  if (footerEditEl) {
    footerEditEl.classList.remove('hidden');
    footerEditEl.classList.add('flex');
    footerEditEl.style.display = '';
  }

  const crewStatusEl = document.getElementById('detail-modal-edit-crew-status');
  if (crewStatusEl) {
    crewStatusEl.textContent = '';
    crewStatusEl.classList.add('hidden');
  }

  // 4. Prefetch roster lengkap untuk tanggal job di background agar pergantian armada instan & akurat
  if (normJobDate && typeof ensureCompleteRosterForJobDate === 'function') {
    ensureCompleteRosterForJobDate(normJobDate);
  }
}
window.enterDetailJobEditMode = enterDetailJobEditMode;

function exitDetailJobEditMode(restoreView = true) {
  const ctx = state._detailEditContext;
  state.isDetailModalEditing = false;
  window._detailEditCrewReqToken = (window._detailEditCrewReqToken || 0) + 1;

  document.getElementById('detail-modal-lt')?.classList.remove('hidden');
  document.getElementById('detail-modal-edit-armada-wrap')?.classList.add('hidden');
  document.getElementById('detail-modal-realisasi-view')?.classList.remove('hidden');
  document.getElementById('detail-modal-edit-realisasi-wrap')?.classList.add('hidden');
  const footerViewEl = document.getElementById('detail-modal-footer-view');
  const footerEditEl = document.getElementById('detail-modal-footer-edit');
  if (footerViewEl) {
    footerViewEl.classList.remove('hidden');
    footerViewEl.classList.add('flex');
    footerViewEl.style.display = '';
  }
  if (footerEditEl) {
    footerEditEl.classList.add('hidden');
    footerEditEl.classList.remove('flex');
    footerEditEl.style.display = 'none';
  }

  const crewStatusEl = document.getElementById('detail-modal-edit-crew-status');
  if (crewStatusEl) {
    crewStatusEl.textContent = '';
    crewStatusEl.classList.add('hidden');
  }

  const optEl = document.getElementById('detail-modal-opt');
  const mpWrapEl = document.getElementById('detail-modal-mp-wrap');
  if (optEl) optEl.classList.remove('text-blue-700');
  if (mpWrapEl) mpWrapEl.classList.remove('text-blue-700');

  if (restoreView && ctx) {
    if (optEl) optEl.textContent = ctx.originalOpt || '-';
    updateDetailModalMpDisplay(ctx.originalMp1, ctx.originalMp2);
  }
  state._detailEditContext = null;
}
window.exitDetailJobEditMode = exitDetailJobEditMode;

function handleDetailEditDateChange(rawDateVal) {
  const ctx = state._detailEditContext;
  if (!ctx || !state.isDetailModalEditing) return;
  const normNewDate = (typeof normalizeDateStr === 'function' && rawDateVal)
    ? normalizeDateStr(rawDateVal)
    : String(rawDateVal || '').trim().split('T')[0];
  ctx.jobDate = normNewDate || ctx.originalJobDate || '';

  if (ctx.jobDate && typeof ensureCompleteRosterForJobDate === 'function') {
    ensureCompleteRosterForJobDate(ctx.jobDate);
  }
  // Jika armada sudah diubah, sesuaikan otomatis personil mengikuti roster tanggal realisasi yang baru
  if (ctx.armadaChanged) {
    const selArmada = document.getElementById('detail-modal-edit-armada')?.value || '';
    if (selArmada) handleDetailEditArmadaChange(selArmada);
  }
}
window.handleDetailEditDateChange = handleDetailEditDateChange;

function handleDetailEditTimeChange() {
  const startVal = normalizeTimeToHHMM(document.getElementById('detail-modal-edit-jam-start')?.value || '');
  const endVal = normalizeTimeToHHMM(document.getElementById('detail-modal-edit-jam-end')?.value || '');
  const durasiEl = document.getElementById('detail-modal-edit-durasi');
  if (durasiEl) {
    if (startVal && endVal && typeof calculateDuration === 'function') {
      durasiEl.innerHTML = calculateDuration(startVal, endVal);
    } else {
      durasiEl.innerHTML = '';
    }
  }

  // Jika armada sudah diubah dan jam mulai melewati batas shift, perbarui personil sesuai shift baru & tanggal job
  const ctx = state._detailEditContext;
  if (ctx && ctx.armadaChanged && startVal) {
    const newShift = (typeof detectShiftFromTimeString === 'function') ? detectShiftFromTimeString(startVal) : null;
    if (newShift && newShift !== ctx.activeLookupShift) {
      const selArmada = document.getElementById('detail-modal-edit-armada')?.value || '';
      if (selArmada) handleDetailEditArmadaChange(selArmada);
    }
  }
}
window.handleDetailEditTimeChange = handleDetailEditTimeChange;

async function handleDetailEditArmadaChange(selectedArmada) {
  const ctx = state._detailEditContext;
  if (!ctx || !state.isDetailModalEditing) return;

  const cleanArmada = String(selectedArmada || '').trim().toUpperCase();
  const optEl = document.getElementById('detail-modal-opt');
  const mpWrapEl = document.getElementById('detail-modal-mp-wrap');
  const crewStatusEl = document.getElementById('detail-modal-edit-crew-status');

  if (!cleanArmada) {
    ctx.armadaChanged = (cleanArmada !== ctx.originalArmada);
    ctx.resolvedOpt = '-';
    ctx.resolvedMp1 = '-';
    ctx.resolvedMp2 = '-';
    if (optEl) optEl.textContent = '-';
    updateDetailModalMpDisplay('-', '-');
    if (crewStatusEl) crewStatusEl.classList.add('hidden');
    return;
  }

  // Jika kembali ke armada awal dan personil awal valid, kembalikan personil awal
  if (cleanArmada === ctx.originalArmada && (!isDummyPersonnelName(ctx.originalOpt) || !isDummyPersonnelName(ctx.originalMp1))) {
    ctx.armadaChanged = false;
    ctx.resolvedOpt = ctx.originalOpt;
    ctx.resolvedMp1 = ctx.originalMp1;
    ctx.resolvedMp2 = ctx.originalMp2;
    if (optEl) {
      optEl.textContent = ctx.originalOpt;
      optEl.classList.remove('text-blue-700');
    }
    updateDetailModalMpDisplay(ctx.originalMp1, ctx.originalMp2);
    if (mpWrapEl) mpWrapEl.classList.remove('text-blue-700');
    if (crewStatusEl) {
      crewStatusEl.textContent = '';
      crewStatusEl.classList.add('hidden');
    }
    return;
  }

  ctx.armadaChanged = true;
  const editStartVal = normalizeTimeToHHMM(document.getElementById('detail-modal-edit-jam-start')?.value || '');
  const detectedShift = (editStartVal && typeof detectShiftFromTimeString === 'function')
    ? detectShiftFromTimeString(editStartVal)
    : null;
  const effectiveShift = detectedShift || ctx.baseShift || 1;
  ctx.activeLookupShift = effectiveShift;

  const reqToken = (window._detailEditCrewReqToken = (window._detailEditCrewReqToken || 0) + 1);

  const applyCrewToUI = (crew, isLoading = false) => {
    ctx.resolvedOpt = crew.opt || '-';
    ctx.resolvedMp1 = crew.mp1 || '-';
    ctx.resolvedMp2 = crew.mp2 || '-';
    if (optEl) {
      optEl.textContent = ctx.resolvedOpt;
      optEl.classList.add('text-blue-700');
    }
    updateDetailModalMpDisplay(ctx.resolvedMp1, ctx.resolvedMp2);
    if (mpWrapEl) mpWrapEl.classList.add('text-blue-700');
    if (crewStatusEl) {
      const tglLabel = (typeof formatDisplayDate === 'function' && ctx.jobDate) ? formatDisplayDate(ctx.jobDate) : (ctx.jobDate || '');
      if (isLoading) {
        crewStatusEl.textContent = `Memuat roster ${tglLabel} (Shift ${effectiveShift})...`;
        crewStatusEl.classList.remove('hidden');
      } else {
        crewStatusEl.textContent = crew.matchedExactDate
          ? `Personil otomatis sesuai roster ${tglLabel} • Shift ${effectiveShift}`
          : `Roster ${tglLabel} belum lengkap, menggunakan data terdekat (Shift ${effectiveShift})`;
        crewStatusEl.classList.remove('hidden');
      }
    }
  };

  // Tampilkan hasil cepat dari memori terlebih dahulu
  const initialCrew = resolvePersonnelForArmadaExactDate(cleanArmada, ctx.jobCluster, effectiveShift, ctx.jobDate);
  applyCrewToUI(initialCrew, !initialCrew.matchedExactDate && Boolean(state.supabaseClient));

  // Pastikan data master_roster tanggal tersebut sudah ditarik penuh dari Supabase
  if (ctx.jobDate && state.supabaseClient) {
    await ensureCompleteRosterForJobDate(ctx.jobDate);
    if (reqToken !== window._detailEditCrewReqToken || !state.isDetailModalEditing) return;
    const freshCrew = resolvePersonnelForArmadaExactDate(cleanArmada, ctx.jobCluster, effectiveShift, ctx.jobDate);
    applyCrewToUI(freshCrew, false);
  }
}
window.handleDetailEditArmadaChange = handleDetailEditArmadaChange;

async function saveDetailJobEdit() {
  if (!isAdminOrPlanner()) {
    showToast('Akses ditolak: Hanya Admin yang dapat menyimpan perubahan!', 'error');
    return;
  }
  const ctx = state._detailEditContext;
  const jobId = ctx?.jobId || state.currentDetailJobId;
  const job = findJobById(jobId);
  if (!job || !ctx) {
    showToast('Data job tidak ditemukan.', 'error');
    return;
  }

  const newArmada = String(document.getElementById('detail-modal-edit-armada')?.value || '').trim().toUpperCase();
  const rawNewRealDate = String(document.getElementById('detail-modal-edit-real-tgl')?.value || '').trim();
  const newRealDate = (typeof normalizeDateStr === 'function' && rawNewRealDate)
    ? normalizeDateStr(rawNewRealDate)
    : (rawNewRealDate.split('T')[0] || ctx.originalJobDate || '');
  const newJamStart = normalizeTimeToHHMM(document.getElementById('detail-modal-edit-jam-start')?.value || '');
  const newJamEnd = normalizeTimeToHHMM(document.getElementById('detail-modal-edit-jam-end')?.value || '');

  if (!newArmada) {
    showToast('Pilih Penugasan Armada terlebih dahulu!', 'warning');
    return;
  }
  if (!newRealDate && (newJamStart || newJamEnd)) {
    showToast('Lengkapi Tanggal Realisasi terlebih dahulu!', 'warning');
    return;
  }
  if ((newJamStart && !newJamEnd) || (!newJamStart && newJamEnd)) {
    showToast('Lengkapi Jam Mulai dan Jam Selesai Realisasi!', 'warning');
    return;
  }

  ctx.jobDate = newRealDate || ctx.jobDate;

  const saveBtn = document.getElementById('detail-modal-btn-save-edit');
  const originalBtnHtml = saveBtn ? saveBtn.innerHTML : '';
  if (saveBtn) {
    saveBtn.disabled = true;
    saveBtn.innerHTML = '<svg class="w-3.5 h-3.5 animate-spin" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"></path></svg><span>Menyimpan...</span>';
  }

  try {
    // Pastikan personil terbaru sudah final jika armada berubah
    let finalOpt = ctx.originalOpt || '-';
    let finalMp1 = ctx.originalMp1 || '-';
    let finalMp2 = ctx.originalMp2 || '-';

    if (newArmada !== ctx.originalArmada) {
      if (ctx.jobDate && state.supabaseClient) {
        await ensureCompleteRosterForJobDate(ctx.jobDate);
      }
      const detectedShift = (newJamStart && typeof detectShiftFromTimeString === 'function')
        ? detectShiftFromTimeString(newJamStart)
        : null;
      const effShift = detectedShift || ctx.baseShift || 1;
      const freshCrew = resolvePersonnelForArmadaExactDate(newArmada, ctx.jobCluster, effShift, ctx.jobDate);
      finalOpt = freshCrew.opt || '-';
      finalMp1 = freshCrew.mp1 || '-';
      finalMp2 = freshCrew.mp2 || '-';
    }

    const newDurasi = (newJamStart && newJamEnd && typeof calculateDurationRaw === 'function')
      ? calculateDurationRaw(newJamStart, newJamEnd)
      : null;

    const targetIdStr = String(job.id || jobId);
    const histMatches = Array.isArray(state.jobHistory)
      ? state.jobHistory.filter(h => h && (
        String(h.id || '') === targetIdStr ||
        String(h.job_id || '') === targetIdStr ||
        String(h.no_id || '') === targetIdStr
      ))
      : [];
    const isHistoryJob = (state.activeTab === 'completed') || histMatches.length > 0 || (typeof isJobLockedOrFinished === 'function' && isJobLockedOrFinished(job));
    if (!isHistoryJob) {
      showToast('Edit detail hanya diperbolehkan untuk data Riwayat (khusus Admin)!', 'warning');
      return;
    }

    const isExplicitLt = /^(LT-|PLT-|UNS-LT|LTJ)/i.test(targetIdStr);
    const isWt = isExplicitLt
      ? false
      : ((typeof isJobWaterTruck === 'function') ? isJobWaterTruck(job) : (['coal', 'rom', 'non_coal'].includes(job.cat) || targetIdStr.startsWith('WT')));

    // 1. Sinkronkan ke Supabase Cloud terlebih dahulu
    let supaError = null;
    if (state.supabaseClient) {
      if (isHistoryJob) {
        const dbId = String(histMatches[0]?.id || job.id || jobId);
        const targetHistTable = isWt ? 'job_history_wt' : 'job_history_lt';
        const histPayload = {
          armada_unit: newArmada,
          opt_name: finalOpt,
          mp1: finalMp1,
          mp2: finalMp2,
          tanggal_eksekusi: newRealDate || null,
          jam_start: newJamStart || null,
          jam_end: newJamEnd || null,
          durasi: (newDurasi !== null && !isNaN(newDurasi)) ? newDurasi : null
        };

        let res = await state.supabaseClient
          .from(targetHistTable)
          .update(histPayload)
          .eq('id', dbId)
          .select('id');

        if (res.error && (res.error.code === 'PGRST205' || res.error.code === '42P01')) {
          res = await state.supabaseClient
            .from('job_history')
            .update(histPayload)
            .or(`id.eq.${dbId},job_id.eq.${dbId}`)
            .select('id');
        } else if (!res.error && Array.isArray(res.data) && res.data.length === 0) {
          // Coba cocokkan di tabel aktif apabila job selesai belum pindah dari tabel aktif
          const activeTbl = isWt ? 'jobs_wt' : 'jobs_lt';
          await state.supabaseClient
            .from(activeTbl)
            .update({ ...histPayload, updated_at: new Date().toISOString() })
            .eq('id', dbId);
        }
        if (res.error) supaError = res.error;
      } else {
        const targetActiveTable = isWt ? 'jobs_wt' : 'jobs_lt';
        const activePayload = {
          armada_unit: newArmada,
          opt_name: finalOpt,
          mp1: finalMp1,
          mp2: finalMp2,
          updated_at: new Date().toISOString()
        };
        if (newJamStart && newJamEnd) {
          activePayload.jam_start = newJamStart;
          activePayload.jam_end = newJamEnd;
          activePayload.durasi = (newDurasi !== null && !isNaN(newDurasi)) ? newDurasi : null;
        } else if (!newJamStart && !newJamEnd) {
          activePayload.jam_start = '';
          activePayload.jam_end = '';
          activePayload.durasi = null;
        }
        const res = await state.supabaseClient
          .from(targetActiveTable)
          .update(activePayload)
          .eq('id', targetIdStr);
        if (res.error) supaError = res.error;
      }
    }

    // 2. Perbarui seluruh salinan data di state memori lokal (History, Active, GlobalCache, AirCleanerCache)
    const patchJobObj = (obj) => {
      if (!obj) return;
      obj.armada = newArmada;
      obj.armada_unit = newArmada;
      obj.armadaUnit = newArmada;
      if (isWt) {
        obj.wtUnit = newArmada;
        obj.unitWt = newArmada;
        obj.ltUnit = '-';
      } else {
        obj.ltUnit = newArmada;
        obj.wtUnit = '-';
        obj.unitWt = '-';
      }
      obj.opt = finalOpt;
      obj.opt_name = finalOpt;
      obj.optName = finalOpt;
      obj.mp1 = finalMp1;
      obj.mp2 = finalMp2;
      if (newRealDate) {
        obj.tanggalRealisasi = newRealDate;
        obj.tanggal_eksekusi = newRealDate;
        obj.actionDate = newRealDate;
      }
      obj.jamStart = newJamStart;
      obj.jam_start = newJamStart;
      obj.jamEnd = newJamEnd;
      obj.jam_end = newJamEnd;
      obj.durasi = (newDurasi !== null && !isNaN(newDurasi)) ? newDurasi : null;
      if (obj.snapshot_data && typeof obj.snapshot_data === 'object') {
        obj.snapshot_data.armada = newArmada;
        obj.snapshot_data.armada_unit = newArmada;
        obj.snapshot_data.opt = finalOpt;
        obj.snapshot_data.opt_name = finalOpt;
        obj.snapshot_data.mp1 = finalMp1;
        obj.snapshot_data.mp2 = finalMp2;
        if (newRealDate) {
          obj.snapshot_data.tanggalRealisasi = newRealDate;
          obj.snapshot_data.tanggal_eksekusi = newRealDate;
          obj.snapshot_data.actionDate = newRealDate;
        }
        obj.snapshot_data.jamStart = newJamStart;
        obj.snapshot_data.jam_start = newJamStart;
        obj.snapshot_data.jamEnd = newJamEnd;
        obj.snapshot_data.jam_end = newJamEnd;
        obj.snapshot_data.durasi = obj.durasi;
      }
    };

    const isSameJob = (item) => {
      if (!item) return false;
      return String(item.id || '') === targetIdStr ||
        String(item.job_id || '') === targetIdStr ||
        String(item.no_id || '') === targetIdStr ||
        String(item.noId || '') === targetIdStr;
    };

    histMatches.forEach(h => patchJobObj(h));
    [
      state.lubetruckState?.jobs,
      state.watertruckState?.jobs,
      state.unscheduledLtJobs,
      state.unscheduledWtJobs
    ].forEach(list => {
      if (Array.isArray(list)) {
        list.forEach(item => { if (isSameJob(item)) patchJobObj(item); });
      }
    });
    if (window.globalDataCache?.jobs) {
      const cached = window.globalDataCache.jobs.get(targetIdStr);
      if (cached) patchJobObj(cached);
    }
    if (state.airCleanerJobCache && typeof state.airCleanerJobCache.forEach === 'function') {
      state.airCleanerJobCache.forEach(arr => {
        if (Array.isArray(arr)) {
          arr.forEach(item => { if (isSameJob(item)) patchJobObj(item); });
        }
      });
    }

    // 3. Simpan cache lokal (sinkronisasi cloud realtime sudah ditangani postgres_changes;
    //    kirim broadcast hanya untuk job aktif dengan objek payload agar 0 HTTP GET ekstra di perangkat lain)
    if (typeof safeSaveJobHistoryToStorage === 'function') safeSaveJobHistoryToStorage();
    if (typeof safeSaveTrimmedJobsToStorage === 'function') safeSaveTrimmedJobsToStorage();
    if (typeof saveDatabaseSync === 'function') saveDatabaseSync();
    if (!isHistoryJob && typeof emitJobBroadcastSignal === 'function') {
      const updatedActive = window.globalDataCache?.jobs?.get(targetIdStr) || null;
      if (updatedActive) {
        emitJobBroadcastSignal(targetIdStr, 'UPDATE', isWt ? 'jobs_wt' : 'jobs_lt', updatedActive);
      }
    }

    // 4. Keluar dari mode edit dan muat ulang modal + tabel
    exitDetailJobEditMode(false);
    openJobDetailModal(targetIdStr, false);

    if (state.activeTab === 'completed' && typeof renderCompletedTable === 'function') {
      renderCompletedTable();
    } else if (typeof refreshActiveTable === 'function') {
      refreshActiveTable();
    }
    if (typeof debouncedRefreshUI === 'function') debouncedRefreshUI();

    if (supaError) {
      console.warn('[saveDetailJobEdit Supabase Warn]', supaError);
      showToast('Diperbarui secara lokal, namun sinkronisasi cloud gagal: ' + (supaError.message || 'Error'), 'warning');
    } else {
      showToast('Realisasi jam & armada berhasil diperbarui!', 'success');
    }
  } catch (err) {
    console.error('[saveDetailJobEdit Error]', err);
    showToast('Gagal menyimpan perubahan: ' + (err?.message || 'Error'), 'error');
  } finally {
    if (saveBtn) {
      saveBtn.disabled = false;
      saveBtn.innerHTML = originalBtnHtml;
    }
  }
}
window.saveDetailJobEdit = saveDetailJobEdit;

function deriveClusterFromLocation(lokasiStr, fallbackCluster = '') {
  // Hanya kembalikan cluster jika lokasi mengandung kata kunci wilayah yang eksplisit.
  // Jika tidak ada, kembalikan fallbackCluster apa adanya (bisa kosong) agar pilihan Cluster manual user TIDAK ter-reset ke 'Selatan'.
  if (!lokasiStr) return fallbackCluster || '';
  const loc = String(lokasiStr).trim().toLowerCase();
  if (loc.includes('tengah')) return 'Tengah';
  if (loc.includes('utara')) return 'Utara';
  if (loc.includes('selatan') || loc.includes('balanai')) return 'Selatan';
  if (/\brom\b/.test(loc)) return 'ROM';
  if (loc.includes('sim e') || loc.includes('rajawali')) return 'Tengah';
  if (loc.includes('workshop')) return 'Selatan';
  if (loc.includes('hrm')) {
    if (loc.includes('utara')) return 'Utara';
    return 'Selatan';
  }
  return fallbackCluster || '';
}
window.deriveClusterFromLocation = deriveClusterFromLocation;

function handleDetailModalLokasiInput(val) {
  if (!val) return;
  const clusterSel = document.getElementById('detail-modal-cluster-select');
  if (!clusterSel) return;
  const derived = deriveClusterFromLocation(val, '');
  if (derived) {
    clusterSel.value = derived;
  }
}
window.handleDetailModalLokasiInput = handleDetailModalLokasiInput;

function handleAdminEditLokasiInput(val) {
  if (!val) return;
  const clusterSel = document.getElementById('edit-cluster');
  if (!clusterSel) return;
  const derived = deriveClusterFromLocation(val, '');
  if (derived) {
    clusterSel.value = derived;
  }
}
window.handleAdminEditLokasiInput = handleAdminEditLokasiInput;

// excludeJobId (opsional): job yang sedang di-Action. Cluster/lokasinya ikut diperbarui, tetapi armada & personil pilihan user TIDAK dikosongkan.
async function propagateUnitLocationAndCluster(noLambung, newCluster, newLokasi, updateSupabase = true, forceClearArmada = false, excludeJobId = null) {
  if (!noLambung) return 0;
  const cleanLambung = String(noLambung).trim().toUpperCase();
  if (!cleanLambung) return 0;

  // Normalisasi cluster & lokasi pit
  const nowIso = new Date().toISOString();
  let targetCluster = newCluster ? String(newCluster).trim().replace(/^KGU\s+/i, '') : '';
  const targetLokasi = newLokasi ? String(newLokasi).trim().toUpperCase() : '';

  // Turunkan cluster secara cerdas dari nama lokasi jika belum ditentukan
  if (!targetCluster && targetLokasi) {
    targetCluster = deriveClusterFromLocation(targetLokasi, '');
  }

  const normClusterKey = (c) => {
    if (!c) return '';
    const base = (typeof getParentCluster === 'function') ? getParentCluster(c) : String(c).replace(/^KGU\s+/i, '').trim();
    return String(base || '').trim().toLowerCase();
  };

  // 1. Perbarui Data Master Populasi Unit di local state & localStorage secara aktual
  if (!Array.isArray(state.masterUnits)) state.masterUnits = [];
  const unitIdx = state.masterUnits.findIndex(u => (u.lambung || u.no_lambung || '').trim().toUpperCase() === cleanLambung);
  const oldMasterCluster = (unitIdx !== -1 && state.masterUnits[unitIdx]) ? (state.masterUnits[unitIdx].cluster || '') : '';
  const isMasterClusterChanged = Boolean(targetCluster && oldMasterCluster && normClusterKey(oldMasterCluster) !== normClusterKey(targetCluster));
  const detectedType = (typeof getUnitTypeFromMaster === 'function') ? getUnitTypeFromMaster(cleanLambung, 'Unit') : 'Unit';

  if (unitIdx !== -1) {
    if (targetCluster) state.masterUnits[unitIdx].cluster = targetCluster;
    if (targetLokasi) state.masterUnits[unitIdx].lokasi = targetLokasi;
    state.masterUnits[unitIdx].lambung = cleanLambung;
    state.masterUnits[unitIdx].no_lambung = cleanLambung;
    state.masterUnits[unitIdx].updatedAt = nowIso;
    if (!state.masterUnits[unitIdx].type || state.masterUnits[unitIdx].type === 'Unit') {
      state.masterUnits[unitIdx].type = detectedType;
      state.masterUnits[unitIdx].type_model = detectedType;
    }
  } else {
    // Jika belum ada di master populasi, daftarkan otomatis agar data master selalu update secara aktual
    state.masterUnits.push({
      id: 'UNIT-' + cleanLambung,
      lambung: cleanLambung,
      no_lambung: cleanLambung,
      type: detectedType,
      type_model: detectedType,
      kategori: 'coal',
      cluster: targetCluster || 'Selatan',
      lokasi: targetLokasi || 'Pit Area',
      statusAktif: true,
      updatedAt: nowIso
    });
  }
  if (typeof safeSaveMasterUnitsToStorage === 'function') {
    safeSaveMasterUnitsToStorage({ updateTs: true, invalidateFp: Boolean(updateSupabase) });
  } else {
    safeStorage.setItem('SE_MASTER_UNITS', JSON.stringify(state.masterUnits));
    safeStorage.setItem('SE_MASTER_UNITS_TS', String(Date.now()));
    safeStorage.setItem('SE_MASTER_UNITS_VER', 'v4_cluster_sync');
    if (updateSupabase) safeStorage.removeItem('SE_MASTER_UNITS_FP');
  }

  // 2. Propagasi serentak ke SEMUA job aktif di memori (globalDataCache, Shift 1, Shift 2, Washing 1 & 2, LT, WT, Unscheduled)
  let updatedJobCount = 0;
  let anyArmadaCleared = Boolean(forceClearArmada || isMasterClusterChanged);
  const affectedJobsMap = new Map();

  const clearJobArmadaAndCrew = (j) => {
    // ATURAN PENGGUNA: HANYA armada dan personil saja yang dikosongkan! Unit (noLambung & typeUnit) TETAP UTUH!
    j.armada = '-';
    j.ltUnit = '-';
    j.wtUnit = '-';
    j.armadaUnit = '-';
    j.armada_unit = '-';
    j.opt = '-';
    j.opt_name = '-';
    j.mp1 = '-';
    j.mp2 = '-';
    j.noLambung = cleanLambung;
    j.no_lambung = cleanLambung;
  };

  const updateList = (list) => {
    if (!Array.isArray(list)) return;
    list.forEach(j => {
      if (!j) return;
      const jLambung = (j.noLambung || j.lambung || j.no_lambung || (typeof extractLambungFromId === 'function' ? extractLambungFromId(j.id) : '') || '').trim().toUpperCase();
      if (jLambung === cleanLambung) {
        // JAMINAN KEUTUHAN UNIT: No Lambung & Type Unit tidak pernah boleh kosong
        j.noLambung = cleanLambung;
        j.no_lambung = cleanLambung;
        if (!j.typeUnit || j.typeUnit === 'Unit') {
          j.typeUnit = detectedType;
        }

        // Jangan ubah kluster & lokasi jika job sudah ach, non-ach, atau sudah dikerjakan
        if (typeof isJobLockedOrFinished === 'function' && isJobLockedOrFinished(j)) return;

        const isRomJob = (String(j.cat || '').toLowerCase().trim() === 'rom');
        const isTargetRom = Boolean(targetCluster && normClusterKey(targetCluster) === 'rom');
        const effectiveTargetCluster = (isRomJob && !isTargetRom) ? '' : targetCluster;

        const oldJobCluster = j.cluster || '';
        const isJobClusterChanged = Boolean(effectiveTargetCluster && oldJobCluster && normClusterKey(oldJobCluster) !== normClusterKey(effectiveTargetCluster));

        // Cek juga apakah armada yang terpasang pada job berasal dari cluster lama yang berbeda dengan effectiveTargetCluster
        const currentArmada = (typeof getJobArmadaName === 'function') ? getJobArmadaName(j) : (j.armada || j.ltUnit || j.wtUnit || '-');
        const armCluster = (currentArmada && currentArmada !== '-' && typeof getArmadaRegisteredCluster === 'function')
          ? getArmadaRegisteredCluster(currentArmada)
          : '';
        const isCrossClusterArmada = Boolean(
          effectiveTargetCluster &&
          armCluster &&
          armCluster !== 'Workshop' &&
          normClusterKey(armCluster) !== normClusterKey(effectiveTargetCluster)
        );

        // ATURAN PENGGUNA: Jika cluster unit berpindah, HANYA armada & personil yang dikosongkan otomatis! Unit tetap utuh.
        const isExcludedJob = Boolean(excludeJobId && String(j.id) === String(excludeJobId));
        const allowClusterSyncForJob = (!isRomJob || isTargetRom);
        if (!isExcludedJob && allowClusterSyncForJob && (forceClearArmada || isMasterClusterChanged || isJobClusterChanged || (updateSupabase && isCrossClusterArmada))) {
          clearJobArmadaAndCrew(j);
          anyArmadaCleared = true;
        }

        if (effectiveTargetCluster) j.cluster = effectiveTargetCluster;
        if (targetLokasi) j.lokasi = targetLokasi;
        j.updatedAt = nowIso;
        j.updated_at = nowIso;
        if (j.id) affectedJobsMap.set(String(j.id), j);
        updatedJobCount++;
      }
    });
  };

  if (window.globalDataCache && window.globalDataCache.jobs) {
    updateList(Array.from(window.globalDataCache.jobs.values()));
  }
  updateList(state.lubetruckState?.jobs);
  updateList(state.watertruckState?.jobs);
  updateList(state.unscheduledLtJobs);
  updateList(state.unscheduledWtJobs);

  if (window.globalDataCache && window.globalDataCache.jobs) {
    for (const [jid, jObj] of affectedJobsMap.entries()) {
      window.globalDataCache.jobs.set(jid, jObj);
    }
  }

  // Simpan perubahan ke penyimpanan lokal browser
  if (typeof safeSaveTrimmedJobsToStorage === 'function') {
    safeSaveTrimmedJobsToStorage();
  }
  if (typeof saveDatabaseSync === 'function') {
    saveDatabaseSync();
  }

  // 3. Sinkronkan ke Supabase Cloud (tabel master_units & tabel fisik jobs_lt / jobs_wt untuk unit tersebut)
  if (updateSupabase && state.supabaseClient) {
    try {
      const unitUpdateData = { updated_at: nowIso };
      if (targetCluster) unitUpdateData.cluster = targetCluster;
      if (targetLokasi) unitUpdateData.lokasi = targetLokasi;

      const jobUpdateData = { updated_at: nowIso };
      if (targetCluster) jobUpdateData.cluster = targetCluster;
      if (targetLokasi) jobUpdateData.lokasi = targetLokasi;
      if (anyArmadaCleared) {
        jobUpdateData.armada_unit = '-';
        jobUpdateData.opt_name = '-';
        jobUpdateData.mp1 = '-';
        jobUpdateData.mp2 = '-';
      }

      // Sinkronisasi master_units: UPSERT atomic agar data master selalu update secara aktual di Cloud Supabase
      const syncMasterUnitRow = async () => {
        const mu = (state.masterUnits || []).find(u => (u.lambung || u.no_lambung || '').trim().toUpperCase() === cleanLambung);
        const fullPayload = {
          no_lambung: cleanLambung,
          type_model: (mu && (mu.type || mu.type_model)) || (typeof getUnitTypeFromMaster === 'function' ? getUnitTypeFromMaster(cleanLambung, 'Unit') : 'Unit'),
          kategori: (mu && mu.kategori) || 'coal',
          cluster: targetCluster || (mu && mu.cluster) || 'Selatan',
          lokasi: targetLokasi || (mu && mu.lokasi) || 'Pit Area',
          status: (mu && mu.statusAktif === false) ? 'Breakdown' : 'Operasi',
          status_aktif: !(mu && mu.statusAktif === false),
          updated_at: nowIso
        };
        const { data: upRows, error: upErr } = await state.supabaseClient
          .from('master_units')
          .upsert(fullPayload, { onConflict: 'no_lambung' })
          .select('id, no_lambung, updated_at');
        if (upErr) {
          console.warn('[propagateUnitLocationAndCluster master_units upsert error]', upErr.message || upErr);
        } else if (mu && Array.isArray(upRows) && upRows[0]) {
          if (upRows[0].id) mu.id = upRows[0].id;
          mu.updatedAt = upRows[0].updated_at || nowIso;
          if (typeof safeSaveMasterUnitsToStorage === 'function') {
            safeSaveMasterUnitsToStorage({ updateTs: true, invalidateFp: true });
          } else {
            safeStorage.setItem('SE_MASTER_UNITS', JSON.stringify(state.masterUnits));
          }
        }
      };

      const activeStatuses = ['scheduled', 'plan', 'pending', 'open', 'in_progress', '-', 'unscheduled'];
      const isNonRomClusterTarget = Boolean(targetCluster && normClusterKey(targetCluster) !== 'rom');
      const wtSyncPromises = [];
      if (isNonRomClusterTarget) {
        wtSyncPromises.push(
          state.supabaseClient
            .from('jobs_wt')
            .update(jobUpdateData)
            .ilike('no_lambung', cleanLambung)
            .in('status', activeStatuses)
            .neq('cat', 'rom')
            .neq('id', excludeJobId ? String(excludeJobId) : '__NO_EXCLUDE__')
        );
        if (targetLokasi) {
          wtSyncPromises.push(
            state.supabaseClient
              .from('jobs_wt')
              .update({ lokasi: targetLokasi, updated_at: nowIso })
              .ilike('no_lambung', cleanLambung)
              .in('status', activeStatuses)
              .eq('cat', 'rom')
              .neq('id', excludeJobId ? String(excludeJobId) : '__NO_EXCLUDE__')
          );
        }
      } else {
        wtSyncPromises.push(
          state.supabaseClient
            .from('jobs_wt')
            .update(jobUpdateData)
            .ilike('no_lambung', cleanLambung)
            .in('status', activeStatuses)
            .neq('id', excludeJobId ? String(excludeJobId) : '__NO_EXCLUDE__')
        );
      }

      const settledRes = await Promise.allSettled([
        // Perbarui tabel master_units di cloud
        syncMasterUnitRow(),
        // Perbarui seluruh jadwal aktif unit ini di tabel fisik jobs_lt & jobs_wt (HANYA job yang BELUM selesai)
        state.supabaseClient
          .from('jobs_lt')
          .update(jobUpdateData)
          .ilike('no_lambung', cleanLambung)
          .in('status', activeStatuses)
          .neq('id', excludeJobId ? String(excludeJobId) : '__NO_EXCLUDE__'),
        ...wtSyncPromises
      ]);
      settledRes.forEach((res, idx) => {
        if (res.status === 'rejected') {
          console.warn(`[propagateUnitLocationAndCluster query #${idx} rejected]`, res.reason);
        } else if (res.value && res.value.error) {
          console.warn(`[propagateUnitLocationAndCluster query #${idx} error]`, res.value.error.message || res.value.error);
        }
      });

      if (typeof emitMasterUnitBroadcastSignal === 'function') {
        emitMasterUnitBroadcastSignal(cleanLambung, targetCluster, targetLokasi, anyArmadaCleared, nowIso);
      }

      // Pancarkan sinyal realtime untuk setiap job aktif yang berubah agar HP/Komputer lain langsung sinkron
      for (const [jid, jObj] of affectedJobsMap.entries()) {
        if (typeof emitJobBroadcastSignal === 'function') {
          // Kirim payload format snake_case lengkap agar No Lambung & Type Unit tidak hilang di perangkat penerima
          const isWtSig = (jObj.targetType === 'WT' || String(jid).startsWith('WT') || ['coal', 'rom', 'non_coal'].includes(jObj.cat));
          emitJobBroadcastSignal(jid, 'UPDATE', 'jobs', Object.assign({}, jObj, {
            id: jid,
            no_lambung: jObj.noLambung || cleanLambung,
            type_unit: jObj.typeUnit || (typeof getUnitTypeFromMaster === 'function' ? getUnitTypeFromMaster(cleanLambung, 'Unit') : 'Unit'),
            cluster: jObj.cluster,
            lokasi: jObj.lokasi,
            waktu_rencana: jObj.waktu || jObj.waktu_rencana,
            armada_unit: isWtSig ? (jObj.wtUnit || jObj.armada || '-') : (jObj.ltUnit || jObj.armada || '-'),
            opt_name: jObj.opt || '-',
            jam_start: jObj.jamStart || '',
            jam_end: jObj.jamEnd || '',
            is_pending: Boolean(jObj.isPending),
            service_type: jObj.serviceType || undefined
          }));
        }
      }

      console.log(`[propagateUnitLocationAndCluster OK] Unit ${cleanLambung} -> Cluster: ${targetCluster}, Lokasi: ${targetLokasi}, ArmadaCleared: ${anyArmadaCleared} (${updatedJobCount} job aktif disinkronkan)`);
    } catch (err) {
      console.warn('[propagateUnitLocationAndCluster Supabase Error]', err);
    }
  }

  // 4. Siarkan notifikasi realtime ke seluruh tab & window browser
  try {
    if (typeof realtimeBroadcastBus !== 'undefined' && realtimeBroadcastBus) {
      realtimeBroadcastBus.postMessage({
        type: 'DATA_MUTATED',
        source: 'unit_location_sync',
        lambung: cleanLambung,
        cluster: targetCluster,
        lokasi: targetLokasi,
        clearArmada: anyArmadaCleared
      });
    }
    if (typeof notifyDataChanged === 'function') {
      notifyDataChanged({ source: 'master_unit_location_sync', lambung: cleanLambung, cluster: targetCluster, lokasi: targetLokasi });
    }
  } catch (e) { }

  // 5. Re-render tampilan antarmuka (tabel jadwal aktif & data master unit)
  if (typeof refreshActiveTable === 'function') {
    refreshActiveTable();
  }
  if (typeof renderMasterUnitsTable === 'function') {
    renderMasterUnitsTable();
  }
  if (typeof populateOrderUnitsDatalist === 'function') {
    try { populateOrderUnitsDatalist(); } catch (e) { }
  }

  return updatedJobCount;
}
window.propagateUnitLocationAndCluster = propagateUnitLocationAndCluster;

async function syncMasterUnitLocation(noLambung, newCluster, newLokasi) {
  return await propagateUnitLocationAndCluster(noLambung, newCluster, newLokasi, true);
}
window.syncMasterUnitLocation = syncMasterUnitLocation;

function alignJobsWithMasterUnits() {
  if (state.supabaseClient && !window._unitsVerifiedThisBoot) return 0;
  if (!Array.isArray(state.masterUnits) || state.masterUnits.length === 0) return 0;
  const masterMap = new Map();
  state.masterUnits.forEach(u => {
    if (!u) return;
    const lb = (u.lambung || u.no_lambung || '').trim().toUpperCase();
    if (lb && (u.cluster || u.lokasi)) {
      masterMap.set(lb, {
        cluster: u.cluster ? String(u.cluster).trim().replace(/^KGU\s+/i, '') : '',
        lokasi: u.lokasi && u.lokasi !== '-' ? String(u.lokasi).trim().toUpperCase() : '',
        type: u.type || u.type_model || '',
        updatedAt: u.updatedAt || u.updated_at || ''
      });
    }
  });

  const normClusterKey = (c) => {
    if (!c) return '';
    const base = (typeof getParentCluster === 'function') ? getParentCluster(c) : String(c).replace(/^KGU\s+/i, '').trim();
    return String(base || '').trim().toLowerCase();
  };

  let alignedCount = 0;
  const alignList = (list) => {
    if (!Array.isArray(list)) return;
    list.forEach(j => {
      if (!j) return;
      // Kunci kluster & lokasi job yang sudah ach, non-ach, atau sudah dikerjakan
      if (typeof isJobLockedOrFinished === 'function' && isJobLockedOrFinished(j)) return;
      const lb = (j.noLambung || j.lambung || '').trim().toUpperCase();
      if (!lb) return;
      const m = masterMap.get(lb);
      if (m) {
        // Jangan timpa job cloud yang lebih baru (> 2 detik) daripada timestamp Master Unit lokal
        const jobTs = Date.parse(j.updatedAt || j.updated_at || '');
        const masterTs = Date.parse(m.updatedAt || '');
        const isJobNewer = Number.isFinite(jobTs) && Number.isFinite(masterTs) && (jobTs > masterTs + 2000);
        if (isJobNewer) {
          if (m.type && (!j.typeUnit || j.typeUnit === 'Unit')) {
            j.typeUnit = m.type;
            alignedCount++;
          }
          return;
        }
        let changed = false;
        const isRomJob = (String(j.cat || '').toLowerCase().trim() === 'rom');
        if (!isRomJob && m.cluster && j.cluster !== m.cluster) {
          const isClusterMoved = Boolean(j.cluster && normClusterKey(j.cluster) !== normClusterKey(m.cluster));
          j.cluster = m.cluster;
          if (isClusterMoved) {
            j.armada = '-';
            j.ltUnit = '-';
            j.wtUnit = '-';
            j.armadaUnit = '-';
            j.armada_unit = '-';
            j.opt = '-';
            j.opt_name = '-';
            j.mp1 = '-';
            j.mp2 = '-';
          }
          changed = true;
        }
        if (m.lokasi && j.lokasi !== m.lokasi) {
          j.lokasi = m.lokasi;
          changed = true;
        }
        if (m.type && (!j.typeUnit || j.typeUnit === 'Unit')) {
          j.typeUnit = m.type;
          changed = true;
        }
        if (changed) alignedCount++;
      }
    });
  };

  if (window.globalDataCache && window.globalDataCache.jobs) {
    alignList(Array.from(window.globalDataCache.jobs.values()));
  }
  alignList(state.lubetruckState?.jobs);
  alignList(state.watertruckState?.jobs);
  alignList(state.unscheduledLtJobs);
  alignList(state.unscheduledWtJobs);

  if (alignedCount > 0) {
    console.log(`[alignJobsWithMasterUnits] ${alignedCount} job otomatis diselaraskan dengan Data Master.`);
    if (typeof safeSaveTrimmedJobsToStorage === 'function') safeSaveTrimmedJobsToStorage();
  }
  return alignedCount;
}
window.alignJobsWithMasterUnits = alignJobsWithMasterUnits;

async function saveMpLocationUpdate(e) {
  if (e && e.preventDefault) e.preventDefault();
  const jobId = state.currentDetailJobId;
  if (!jobId) {
    showToast('Peringatan: Job ID tidak ditemukan!', 'error');
    return;
  }
  const job = findJobById(jobId);
  if (!job) {
    showToast('Peringatan: Data penugasan tidak ditemukan!', 'error');
    return;
  }

  // Pastikan noLambung selalu ada dan tidak pernah kosong/hilang
  if (!job.noLambung) {
    job.noLambung = job.no_lambung || job.lambung || '';
  }
  if (!job.noLambung) {
    const titleEl = document.getElementById('detail-modal-unit-title');
    const titleText = titleEl ? titleEl.textContent.split('+')[0].trim().toUpperCase() : '';
    if (titleText && titleText !== 'UNIT' && titleText !== '-') {
      job.noLambung = titleText;
    }
  }
  if (!job.noLambung) {
    const extracted = (typeof extractLambungFromId === 'function') ? extractLambungFromId(job.id) : '';
    if (extracted) job.noLambung = extracted;
  }
  job.no_lambung = job.noLambung;

  const clusterSel = document.getElementById('detail-modal-cluster-select');
  const feedbackPill = document.getElementById('detail-modal-save-feedback');
  if (feedbackPill) feedbackPill.classList.add('hidden');

  const lokasiInp = document.getElementById('detail-modal-lokasi-input');
  const waktuInp = document.getElementById('detail-modal-waktu-input');
  const btn = document.getElementById('detail-modal-btn-save-loc');
  const feedback = document.getElementById('detail-modal-save-feedback');
  const waktuSchEl = document.getElementById('detail-modal-waktu-sch');

  const originalBtnHtml = '<svg class="w-3 h-3 text-brand-900 inline shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-3m-1 4l-3 3m0 0l-3-3m3 3V4"></path></svg><span>Simpan Lokasi & Waktu</span>';
  const originalBtnClass = btn ? btn.className : '';

  // 1. Tampilkan status proses langsung pada tombol (tetap rata kanan tanpa berpindah ke kiri)
  if (btn) {
    btn.disabled = true;
    btn.className = 'ml-auto px-3 py-1.5 rounded-xl bg-amber-100 text-amber-900 border border-amber-300 text-[11px] font-semibold transition shadow-2xs flex items-center gap-1.5 cursor-wait';
    btn.innerHTML = '<svg class="animate-spin w-3.5 h-3.5 text-amber-900 inline shrink-0" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"></path></svg><span>Menyimpan...</span>';
  }

  try {
    if (state.activeTab === 'completed' || (typeof isJobLockedOrFinished === 'function' && isJobLockedOrFinished(job))) {
      showToast('Aturan Keras: Data di menu riwayat tidak dapat dirubah atau diedit! Hanya fitur hapus yang diizinkan untuk Admin.', 'error');
      if (btn) {
        btn.disabled = false;
        btn.className = originalBtnClass;
        btn.innerHTML = originalBtnHtml;
      }
      return;
    }

    const oldCluster = job.cluster || '';
    let newCluster = clusterSel ? clusterSel.value : job.cluster;
    const newLokasi = lokasiInp ? lokasiInp.value.trim().toUpperCase() : job.lokasi;
    const newWaktu = waktuInp && waktuInp.value ? waktuInp.value.trim() : (job.waktu || '-');

    // Hormati pilihan Cluster dari dropdown user. Hanya turunkan dari lokasi jika dropdown kosong.
    if (!newCluster) {
      newCluster = deriveClusterFromLocation(newLokasi, job.cluster || '') || job.cluster || 'Selatan';
    }

    const oldParent = (typeof getParentCluster === 'function') ? getParentCluster(oldCluster) : String(oldCluster || '').replace(/^KGU\s+/i, '').trim();
    const newParent = (typeof getParentCluster === 'function') ? getParentCluster(newCluster) : String(newCluster || '').replace(/^KGU\s+/i, '').trim();
    const isClusterChanged = Boolean(oldParent && newParent && oldParent.toLowerCase() !== newParent.toLowerCase());

    // 2. Terapkan pembaruan lokal secara instan (Optimistic UI) pada job saat ini
    const nowIso = new Date().toISOString();
    job.cluster = newCluster;
    job.lokasi = newLokasi;
    job.waktu = newWaktu;
    job.waktu_rencana = newWaktu;
    job.updatedAt = nowIso;
    job.updated_at = nowIso;
    if (isClusterChanged) {
      job.armada = '-';
      job.ltUnit = '-';
      job.wtUnit = '-';
      job.armadaUnit = '-';
      job.armada_unit = '-';
      job.opt = '-';
      job.opt_name = '-';
      job.mp1 = '-';
      job.mp2 = '-';
      const armModalEl = document.getElementById('detail-modal-lt');
      const optModalEl = document.getElementById('detail-modal-opt');
      const mpModalEl = document.getElementById('detail-modal-mp1');
      const mp2ModalEl = document.getElementById('detail-modal-mp2');
      if (mp2ModalEl) mp2ModalEl.textContent = '-';
      if (armModalEl) armModalEl.textContent = '-';
      if (optModalEl) optModalEl.textContent = '-';
      if (mpModalEl) mpModalEl.textContent = '-';
    }
    if (window.globalDataCache && window.globalDataCache.jobs && job.id) {
      window.globalDataCache.jobs.set(String(job.id), job);
    }
    if (typeof safeSaveTrimmedJobsToStorage === 'function') {
      safeSaveTrimmedJobsToStorage();
    }

    // Perbarui teks "Waktu Sebelumnya" di dalam modal langsung
    if (waktuSchEl) {
      const dateStr = typeof formatDisplayDate === 'function' ? formatDisplayDate(job.tanggal || (typeof getEffectiveTodayString === 'function' ? getEffectiveTodayString() : '2026-10-16')) : (job.tanggal || '');
      waktuSchEl.textContent = newWaktu ? `${newWaktu} (${dateStr})` : '-';
    }

    // Sesuai instruksi pengguna: Keterangan ganda di sebelah kiri dihilangkan, cukup tombol di kanan ("Berhasil Diterapkan")
    if (feedback) {
      feedback.classList.add('hidden');
    }

    // 3. Sinkronkan waktu & lokasi penugasan khusus job ini ke tabel fisik jobs_lt / jobs_wt di Supabase
    let jobUpErr = null;
    if (state.supabaseClient) {
      try {
        const isWtJob = String(job.id || '').startsWith('WT') || job.targetType === 'WT' || ['coal', 'rom', 'non_coal'].includes(job.cat);
        const targetTable = isWtJob ? 'jobs_wt' : 'jobs_lt';
        const jobRowUpdate = {
          cluster: newCluster,
          lokasi: newLokasi,
          waktu_rencana: newWaktu,
          updated_at: nowIso
        };
        if (isClusterChanged) {
          jobRowUpdate.armada_unit = '-';
          jobRowUpdate.opt_name = '-';
          jobRowUpdate.mp1 = '-';
          jobRowUpdate.mp2 = '-';
        }
        const { error: upErr } = await state.supabaseClient
          .from(targetTable)
          .update(jobRowUpdate)
          .eq('id', job.id);
        if (upErr) {
          jobUpErr = upErr;
          console.warn('[Supabase saveMpLocationUpdate update error]', upErr.message || upErr);
        } else {
          console.log(`[Supabase Job Update OK] Table ${targetTable} Job ${job.id} waktu: ${newWaktu}, cluster: ${newCluster}`);
        }
      } catch (err) {
        jobUpErr = err;
        console.warn('[Supabase saveMpLocationUpdate error]', err);
      }
    }

    // 4. Sinkronkan serentak ke Data Master Populasi Unit & SELURUH penugasan job unit ini (Shift 1, Shift 2, dll)
    const targetLambung = job.noLambung || job.no_lambung || job.lambung || (typeof extractLambungFromId === 'function' ? extractLambungFromId(job.id) : '');
    if (targetLambung) {
      job.noLambung = targetLambung;
      job.no_lambung = targetLambung;
      try {
        await propagateUnitLocationAndCluster(targetLambung, newCluster, newLokasi, true, isClusterChanged, jobUpErr ? null : job.id);
      } catch (mErr) {
        console.warn('[propagateUnitLocationAndCluster error]', mErr);
      }
    }

    // 5. Tampilkan pemberitahuan melayang (Toast Alert) yang jelas
    showToast(`Lokasi (${newLokasi}) & Cluster (${newCluster}) unit ${job.noLambung || ''} serentak tersinkron ke semua Shift & Data Master!`, 'success');

    // 6. Berikan efek sukses pada tombol (tetap rata kanan)
    if (btn) {
      btn.className = 'ml-auto px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-[11px] font-semibold transition shadow-xs flex items-center gap-1.5 cursor-default';
      btn.innerHTML = '<svg class="w-3.5 h-3.5 text-white inline shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M5 13l4 4L19 7"></path></svg><span>Berhasil Diterapkan</span>';
      setTimeout(() => {
        if (btn) {
          btn.disabled = false;
          btn.className = originalBtnClass;
          btn.innerHTML = originalBtnHtml;
        }
      }, 2500);
    }
  } catch (err) {
    console.error('[saveMpLocationUpdate Exception]', err);
    showToast('Gagal menyimpan lokasi: ' + err.message, 'error');
    if (btn) {
      btn.disabled = false;
      btn.className = originalBtnClass;
      btn.innerHTML = originalBtnHtml;
    }
  }
}
window.saveMpLocationUpdate = saveMpLocationUpdate;
function promptDeleteCurrentDetailJob() {
  if (!isAdminOrPlanner()) {
    showToast('Akses ditolak: Hanya Admin yang dapat menghapus jadwal / order!', 'error');
    return;
  }
  if (!state.currentDetailJobId) return;
  promptDeleteJob(state.currentDetailJobId);
}
window.promptDeleteCurrentDetailJob = promptDeleteCurrentDetailJob;

function promptDeleteJob(jobId) {
  if (!isAdminOrPlanner()) {
    showToast('Akses ditolak: Hanya Admin yang berhak menghapus data penugasan atau riwayat!', 'error');
    return;
  }
  state.jobToDeleteId = jobId;
  const job = findJobById(jobId);
  const isHistory = (state.activeTab === 'completed') || (job && (typeof isJobLockedOrFinished === 'function' ? isJobLockedOrFinished(job) : false));
  const descEl = document.getElementById('delete-job-confirm-desc');
  if (descEl && job) {
    const jobKind = (job.serviceType === 'watertruck' || job.service_type === 'watertruck' || ['coal', 'rom', 'non_coal'].includes(job.cat)) ? 'Washing' : (job.cat === 'aircleaner' || job.category === 'aircleaner' ? 'Air Cleaner' : 'Greasing');
    if (isHistory) {
      descEl.innerHTML = `Apakah Anda yakin ingin menghapus data riwayat <b>${jobKind}</b> unit <b class="font-mono text-slate-900">${job.noLambung}</b> (${job.tanggal || ""}) secara permanen? Hanya baris pekerjaan ini yang akan dihapus.`;
    } else {
      descEl.innerHTML = `Apakah Anda yakin ingin menghapus jadwal <b>${jobKind}</b> unit <b class="font-mono text-slate-900">${job.noLambung}</b> (${job.tanggal || ""})? Hanya jadwal pekerjaan ini yang akan dihapus.`;
    }
  }
  toggleModal('modal-confirm-delete-job', true);
}

async function executeDeleteJob() {
  if (!state.jobToDeleteId) return;
  if (!isAdminOrPlanner()) {
    showToast('Akses ditolak: Hanya Admin yang berhak menghapus data!', 'error');
    return;
  }

  const deletedId = String(state.jobToDeleteId);
  const job = findJobById(deletedId);
  const noLambung = job ? job.noLambung : '';

  // Kumpulkan seluruh alias identifier dari job ini (id, job_id, noId, no_id, snapshot_data.id)
  const targetIds = new Set();
  targetIds.add(deletedId);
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

  // Helper kecocokan baris untuk SEMUA variasi ID yang bersangkutan
  const isTargetMatch = (j) => {
    if (!j) return false;
    const jId = String(j.id || '');
    const jJobId = String(j.job_id || '');
    const jNoId = String(j.noId || j.no_id || '');
    const jCode = String(j.kode_order || '');
    return targetIds.has(jId) || targetIds.has(jJobId) || targetIds.has(jNoId) || targetIds.has(jCode);
  };

  // 1. Hapus item spesifik dari seluruh state lokal (Lubetruck, Watertruck, Job Requests, dan Job History)
  ['unscheduledLtJobs', 'unscheduledWtJobs'].forEach(k => {
    if (state[k]) state[k] = state[k].filter(j => !isTargetMatch(j));
  });
  if (state.lubetruckState?.jobs) {
    state.lubetruckState.jobs = state.lubetruckState.jobs.filter(j => !isTargetMatch(j));
  }
  if (state.watertruckState?.jobs) {
    state.watertruckState.jobs = state.watertruckState.jobs.filter(j => !isTargetMatch(j));
  }
  if (Array.isArray(state.jobHistory)) {
    state.jobHistory = state.jobHistory.filter(h => !isTargetMatch(h));
  }
  if (Array.isArray(state.picaCloudRecords)) {
    state.picaCloudRecords = state.picaCloudRecords.filter(p => !isTargetMatch(p) && !targetIds.has(String(p.id)) && !targetIds.has(String(p.job_id)));
  }

  // 2. Hapus bersih dari RAM cache untuk SEMUA ID yang bersangkutan
  if (window.globalDataCache) {
    targetIds.forEach(tId => {
      if (window.globalDataCache.jobs) window.globalDataCache.jobs.delete(tId);
      if (window.globalDataCache.orderRequests) window.globalDataCache.orderRequests.delete(tId);
    });
  }

  // 3. Tutup modal konfirmasi dan modal detail job
  toggleModal('modal-confirm-delete-job', false);
  toggleModal('modal-job-detail', false);

  // 4. Simpan state lokal dan perbarui LocalStorage anti QuotaExceededError
  saveDatabaseSync();
  if (typeof safeSaveTrimmedJobsToStorage === 'function') {
    safeSaveTrimmedJobsToStorage();
  }
  if (window.globalDataCache?.orderRequests) {
    safeStorage.setItem('SE_ORDERS_CACHE', JSON.stringify(Array.from(window.globalDataCache.orderRequests.values())));
  }

  // 5. Hapus secara tuntas dari Supabase Cloud
  if (typeof deleteJobFromSupabase === 'function') {
    await deleteJobFromSupabase(deletedId, job);
  }

  // Pancarkan sinyal realtime ke seluruh tab & perangkat
  if (typeof emitJobBroadcastSignal === 'function') {
    emitJobBroadcastSignal(deletedId, 'DELETE', 'jobs');
  }

  if (typeof notifyDataChanged === 'function') {
    notifyDataChanged({ source: 'delete_job', deletedJobId: deletedId });
  }

  const isHistoryContext = (state.activeTab === 'completed');
  const itemLabel = isHistoryContext ? 'Riwayat pekerjaan unit' : 'Penugasan unit';
  showToast(`${itemLabel} ${noLambung || ''} berhasil dihapus permanen!`, 'success');
  state.jobToDeleteId = null;
  state.currentDetailJobId = null;

  if (state.activeTab === 'completed') {
    renderCompletedTable();
  } else if (typeof refreshActiveTable === 'function') {
    refreshActiveTable();
  }
  if (typeof debouncedRefreshUI === 'function') debouncedRefreshUI();
}

// Helper pendaftaran & sinkronisasi unit otomatis ke Master Populasi (Lokal & Supabase)
async function registerOrUpdateMasterUnit(unitData) {
  if (!unitData || !unitData.lambung) return;
  const cleanLambung = unitData.lambung.trim().toUpperCase();
  if (!state.masterUnits) state.masterUnits = [];

  const nowUnitIso = new Date().toISOString();
  let u = state.masterUnits.find(item => (item.lambung || '').toUpperCase() === cleanLambung);
  if (u) {
    if (unitData.type && unitData.type !== 'Unit') u.type = unitData.type;
    if (unitData.cluster) u.cluster = unitData.cluster;
    if (unitData.lokasi && unitData.lokasi !== '-') u.lokasi = unitData.lokasi;
    u.updatedAt = nowUnitIso;
    // Kategori master unit adalah atribut permanen (Coal/Non-Coal) yang tidak boleh ditimpa dari transaksi jadwal harian/order
    if (unitData.forceUpdateCategory && unitData.kategori) {
      u.kategori = unitData.kategori;
    }
  } else {
    u = {
      id: 'UNIT-' + cleanLambung,
      lambung: cleanLambung,
      type: unitData.type || (typeof getUnitTypeFromMaster === 'function' ? getUnitTypeFromMaster(cleanLambung, 'PC210-10M0') : 'PC210-10M0'),
      kategori: unitData.kategori || 'coal',
      cluster: unitData.cluster || 'Selatan',
      lokasi: unitData.lokasi || 'Pit Area',
      statusAktif: true,
      updatedAt: nowUnitIso
    };
    state.masterUnits.push(u);
  }
  if (typeof safeSaveMasterUnitsToStorage === 'function') {
    safeSaveMasterUnitsToStorage({ updateTs: true, invalidateFp: true });
  } else {
    safeStorage.setItem('SE_MASTER_UNITS', JSON.stringify(state.masterUnits));
  }

  // Sinkronkan ke Supabase tabel master_units jika online
  if (state.supabaseClient) {
    try {
      const payload = {
        no_lambung: u.lambung,
        type_model: u.type || 'PC210-10M0',
        kategori: u.kategori || 'coal',
        cluster: u.cluster || 'Selatan',
        lokasi: u.lokasi || 'Pit Area',
        status: u.statusAktif ? 'Operasi' : 'Breakdown',
        status_aktif: u.statusAktif !== false,
        updated_at: nowUnitIso
      };
      if (u.id && !String(u.id).startsWith('U-') && !String(u.id).startsWith('UNIT-')) {
        payload.id = u.id;
      }
      const { data, error } = await state.supabaseClient
        .from('master_units')
        .upsert(payload, { onConflict: 'no_lambung' })
        .select('id, no_lambung, updated_at');
      if (!error && Array.isArray(data) && data[0]) {
        if (data[0].id) u.id = data[0].id;
        u.updatedAt = data[0].updated_at || nowUnitIso;
        if (typeof safeSaveMasterUnitsToStorage === 'function') {
          safeSaveMasterUnitsToStorage({ updateTs: true, invalidateFp: true });
        } else {
          safeStorage.setItem('SE_MASTER_UNITS', JSON.stringify(state.masterUnits));
        }
      }
      console.log('[registerOrUpdateMasterUnit OK]', cleanLambung);
    } catch (err) {
      console.warn('[registerOrUpdateMasterUnit Supabase Error]', err);
    }
  }
  if (typeof renderMasterUnitsTable === 'function' && state.masterActiveSection === 'units') {
    renderMasterUnitsTable();
  }
}
window.registerOrUpdateMasterUnit = registerOrUpdateMasterUnit;

function openAddJobModal(shift = 1, cluster = '', targetType = 'LT', washingRound = 1) {
  const shiftInp = document.getElementById('add-job-shift');
  const clusterInp = document.getElementById('add-job-cluster');
  const targetTypeInp = document.getElementById('add-job-target-type');
  const washingRoundInp = document.getElementById('add-job-washing-round');
  const titleEl = document.getElementById('add-job-modal-title');
  const subtitleEl = document.getElementById('add-job-modal-subtitle');
  const armadaLabelEl = document.getElementById('add-job-armada-label');
  const catLabelEl = document.getElementById('add-job-cat-label');
  const catSelect = document.getElementById('add-job-cat');

  const isWt = (targetType === 'WT');
  // Otomatis tentukan kategori sesuai menu tab yang sedang aktif (Foto 3)
  const currentActiveCat = isWt
    ? (state.watertruckState?.activeCategory || 'coal')
    : (state.lubetruckState?.activeCategory || 'small');
  const defaultClusterFallback = (isWt && currentActiveCat === 'rom') ? 'ROM' : 'Selatan';
  const effectiveCluster = cluster || (isWt
    ? ((currentActiveCat === 'rom') ? 'ROM' : (state.watertruckState?.filterCluster !== 'ALL' ? state.watertruckState.filterCluster : defaultClusterFallback))
    : (state.lubetruckState?.filterCluster !== 'ALL' ? state.lubetruckState.filterCluster : 'Selatan'));

  if (shiftInp) shiftInp.value = shift;
  if (clusterInp) clusterInp.value = effectiveCluster;
  if (targetTypeInp) targetTypeInp.value = targetType;
  if (washingRoundInp) washingRoundInp.value = washingRound;

  if (titleEl) titleEl.textContent = isWt ? 'Tambah Unit ke Jadwal Washing' : 'Tambah Unit ke Jadwal Lubetruck';
  const isRomCluster = (typeof getParentCluster === 'function' ? getParentCluster(effectiveCluster) === 'ROM' : (effectiveCluster || '').toUpperCase() === 'ROM');
  const effectiveClusterLabel = isRomCluster ? 'ROM Area' : (effectiveCluster ? 'KGU ' + effectiveCluster : 'Semua Cluster');
  if (subtitleEl) subtitleEl.textContent = `Shift ${shift}   ${effectiveClusterLabel}${isWt ? `   Washing Ke ${washingRound}` : ''}`;
  if (armadaLabelEl) armadaLabelEl.textContent = isWt ? 'No WT Bertugas' : 'No LT Bertugas';

  // Otomatis inisialisasi tanggal yang ditentukan dari filter toolbar aktif (bebas tanggal masa lalu / mendatang)
  const today = getEffectiveTodayString();
  const activeFilterDate = isWt ? state.watertruckState?.filterDate : state.lubetruckState?.filterDate;
  const effectiveDate = activeFilterDate || today;
  const dateInp = document.getElementById('add-job-tanggal');
  if (dateInp) {
    dateInp.value = effectiveDate;
    dateInp.removeAttribute('min'); // Bebaskan admin memilih tanggal mana pun
  }

  if (catSelect) {
    if (isWt) {
      if (catLabelEl) catLabelEl.textContent = 'Kategori Washing';
      catSelect.innerHTML = `
        <option value="coal">Washing Coal</option>
        <option value="rom">Washing ROM</option>
        <option value="non_coal">Non Coal / Lainnya</option>
      `;
    } else {
      if (catLabelEl) catLabelEl.textContent = 'Kategori Jadwal';
      catSelect.innerHTML = `
        <option value="small">Small Track</option>
        <option value="digger">Big Digger</option>
        <option value="aircleaner">Air Cleaner</option>
        <option value="topup">Top Up Oil</option>
      `;
    }
    // Otomatis terpilih sesuai menu aktif tanpa perlu input manual (Foto 3)
    catSelect.value = currentActiveCat;
    if (typeof handleCatChangeInAddModal === 'function') {
      handleCatChangeInAddModal(currentActiveCat);
    }
  }

  if (currentActiveCat === 'digger' && typeof updateDiggerCycleInAddModal === 'function') {
    updateDiggerCycleInAddModal(effectiveDate);
  }

  // Reset field input
  const noUnitInp = document.getElementById('add-job-no-unit');
  const lokasiInp = document.getElementById('add-job-lokasi');
  const waktuInp = document.getElementById('add-job-waktu');
  const optInp = document.getElementById('add-job-opt');
  const mp1Inp = document.getElementById('add-job-mp1');
  const mp2Inp = document.getElementById('add-job-mp2');
  const ketInp = document.getElementById('add-job-keterangan');
  const trigText = document.getElementById('add-job-unit-trigger-text');

  if (noUnitInp) noUnitInp.value = '';
  if (lokasiInp) lokasiInp.value = '';
  if (waktuInp) waktuInp.value = '';
  if (typeof updateAddJobTimePresets === 'function') {
    updateAddJobTimePresets(currentActiveCat, shift, washingRound);
  }
  if (currentActiveCat === 'digger') {
    if (waktuInp) waktuInp.value = '12:00 s/d 13:00';
    const waktuSelect = document.getElementById('add-job-waktu-select');
    if (waktuSelect) waktuSelect.value = '12:00 s/d 13:00';
    if (typeof syncShiftAndPersonnelFromWaktu === 'function') {
      syncShiftAndPersonnelFromWaktu('12:00 s/d 13:00');
    }
  }
  if (optInp) optInp.value = '';
  if (mp1Inp) mp1Inp.value = '';
  if (mp2Inp) mp2Inp.value = '';
  ['opt', 'mp1', 'mp2'].forEach(t => {
    const clr = document.getElementById(`clear-add-job-${t}`);
    if (clr) clr.classList.add('hidden');
    if (typeof closeAddJobPersonnelDropdown === 'function') closeAddJobPersonnelDropdown(t);
  });
  if (ketInp) ketInp.value = '';
  if (trigText) {
    trigText.textContent = '-- Pilih dari Populasi Unit --';
    trigText.className = 'truncate font-medium text-slate-500';
  }

  // Khusus Kategori Air Cleaner: Inisialisasi info status pergantian & sisa kuota cleaning (Foto 1)
  if (typeof renderAddJobAirCleanerInfo === 'function') {
    renderAddJobAirCleanerInfo('');
  }

  // Populasi opsi armada & unit dari Data Master
  const armadaSearchInp = document.getElementById('add-job-armada-search'); if (armadaSearchInp) armadaSearchInp.value = ''; if (typeof closeAddJobArmadaDropdown === 'function') closeAddJobArmadaDropdown();
  populateAddJobArmadaOptions(targetType, (clusterInp?.value || effectiveCluster), shift);
  renderAddJobUnitOptions('');
  // Proaktif sinkronkan seluruh Data Master Populasi Unit dari Cloud Supabase jika cache lokal belum lengkap (> 25 unit)
  if (!state._unitsLoadedFromSupabase && state.supabaseClient) {
    loadUnitsFromSupabase(false, false).then(() => {
      const curSearch = (document.getElementById('add-job-unit-search')?.value || '').toLowerCase().trim();
      renderAddJobUnitOptions(curSearch);
      if (typeof populateOrderUnitsDatalist === 'function') populateOrderUnitsDatalist();
    });
  }

  // Khusus Hak Akses Admin & Planner: Siklus & Auto-Generate 1 Bulan
  const isAdmin = isAdminOrPlanner();
  const adminControls = document.getElementById('add-job-admin-controls');
  const monthContainer = document.getElementById('add-job-generate-month-container');
  const chkMonth = document.getElementById('add-job-generate-month');
  const normActiveCat = String(currentActiveCat || '').toLowerCase().trim();
  const isTopUp = (normActiveCat === 'topup' || normActiveCat === 'top up oil' || normActiveCat === 'topup_oil');
  const isAirCleaner = (normActiveCat === 'aircleaner' || normActiveCat === 'air_cleaner' || normActiveCat === 'air cleaner');
  const isManualSingleDate = isTopUp || isAirCleaner;

  if (adminControls) {
    if (isAdmin) {
      adminControls.classList.remove('hidden');
    } else {
      adminControls.classList.add('hidden');
    }
  }

  if (monthContainer) {
    if (isAdmin && !isManualSingleDate) {
      monthContainer.classList.remove('hidden');
      if (chkMonth) chkMonth.checked = true;
    } else {
      monthContainer.classList.add('hidden');
      if (chkMonth) chkMonth.checked = false;
    }
  }
  toggleModal('modal-add-job', true);
}
window.openAddJobModal = openAddJobModal;

function getStandardArmadaCluster(rawCluster) {
  if (!rawCluster) return 'KGU Selatan';
  const c = String(rawCluster).replace(/^KGU\s+/i, '').trim().toLowerCase();
  if (c === 'workshop' || c === 'ws') return 'Workshop';
  if (c === 'rom') return 'ROM Area';
  const parent = getParentCluster(rawCluster);
  if (parent === 'Selatan') return 'KGU Selatan';
  if (parent === 'Tengah') return 'KGU Tengah';
  if (parent === 'Utara') return 'KGU Utara';
  if (parent === 'ROM') return 'ROM Area';
  return 'KGU ' + parent;
}
window.getStandardArmadaCluster = getStandardArmadaCluster;

function populateAddJobArmadaOptions(targetType = 'LT', cluster = 'Selatan', shift = 1) {
  const selectEl = document.getElementById('add-job-lt');

  // Normalisasi jika caller lama mempassing nama cluster di argumen pertama (misal populateAddJobArmadaOptions('Selatan'))
  const validClusters = ['selatan', 'tengah', 'utara', 'workshop', 'rom', 'kgu selatan', 'kgu tengah', 'kgu utara', 'rom area'];
  if (typeof targetType === 'string' && validClusters.includes(targetType.trim().toLowerCase())) {
    if (!cluster || cluster === 'Selatan') cluster = targetType;
    targetType = '';
  }

  if (!cluster) {
    cluster = document.getElementById('add-job-cluster')?.value || 'Selatan';
  }

  const catVal = (document.getElementById('add-job-cat')?.value || '').toLowerCase();
  const domTargetType = (document.getElementById('add-job-target-type')?.value || '').toUpperCase();
  const armadaLabelText = (document.getElementById('add-job-armada-label')?.textContent || '').toUpperCase();
  const modalTitleText = (document.getElementById('add-job-modal-title')?.textContent || '').toLowerCase();

  // Deteksi bulletproof untuk memastikan mode Washing selalu mengenali Water Truck
  const isWt = (
    targetType === 'WT' ||
    domTargetType === 'WT' ||
    ['coal', 'rom', 'non_coal'].includes(catVal) ||
    armadaLabelText.includes('WT') ||
    modalTitleText.includes('washing')
  );

  // Sinkronkan hidden targetType & label
  const targetTypeInp = document.getElementById('add-job-target-type');
  if (targetTypeInp) targetTypeInp.value = isWt ? 'WT' : 'LT';
  const armadaLabelEl = document.getElementById('add-job-armada-label');
  if (armadaLabelEl) armadaLabelEl.textContent = isWt ? 'No WT Bertugas' : 'No LT Bertugas';

  // Ambil daftar armada langsung dari Data Master Armada
  const allArmadas = (Array.isArray(state.masterArmada) && state.masterArmada.length > 0)
    ? state.masterArmada
    : (typeof DEFAULT_MASTER_ARMADA !== 'undefined' ? DEFAULT_MASTER_ARMADA : []);

  const filtered = allArmadas.filter(a => {
    const jenis = String(a.typeUnit || a.tipe || a.jenis || '').toLowerCase();
    const nomor = String(a.unit || a.nomor || '').toLowerCase();
    const isWaterArmada = (jenis.includes('water') || jenis.includes('wt') || nomor.startsWith('wt'));
    return isWt ? isWaterArmada : (!isWaterArmada);
  });

  state._currentAddJobArmadas = filtered;

  // Kelompokkan armada per cluster: KGU Selatan, KGU Tengah, KGU Utara, Workshop, ROM Area, dll
  const groups = {};
  filtered.forEach(a => {
    const grp = getStandardArmadaCluster(a.cluster);
    if (!groups[grp]) groups[grp] = [];
    groups[grp].push(a);
  });

  // Tentukan urutan cluster, prioritaskan cluster yang sedang aktif
  const activeStd = getStandardArmadaCluster(cluster);
  const baseOrder = ['KGU Selatan', 'KGU Tengah', 'KGU Utara', 'Workshop', 'ROM Area', 'Lainnya'];
  const clusterOrder = [activeStd];
  baseOrder.forEach(c => { if (!clusterOrder.includes(c)) clusterOrder.push(c); });
  Object.keys(groups).forEach(c => { if (!clusterOrder.includes(c)) clusterOrder.push(c); });

  // Isi native <select id="add-job-lt"> dengan <optgroup> per cluster terpisah
  let html = `<option value="">-- Pilih Armada ${isWt ? 'WT' : 'LT'} --</option>`;
  clusterOrder.forEach(grpName => {
    const list = groups[grpName];
    if (list && list.length > 0) {
      html += `<optgroup label="Armada ${grpName.toUpperCase()}">`;
      list.forEach(a => {
        const statusText = (a.status && a.status !== 'Aktif') ? ` (${a.status})` : '';
        html += `<option value="${a.unit}">${a.unit} (${grpName}${statusText})</option>`;
      });
      html += '</optgroup>';
    }
  });

  if (!html || html === `<option value="">-- Pilih Armada ${isWt ? 'WT' : 'LT'} --</option>`) {
    html = `<option value="">-- Belum ada armada di Data Master --</option>`;
  }

  if (selectEl) {
    selectEl.innerHTML = html;
    selectEl.value = '';
  }

  // Render panel pencarian dropdown yang bisa diketik
  renderAddJobArmadaDropdown('');

  const searchInp = document.getElementById('add-job-armada-search');
  if (searchInp) searchInp.value = '';

  // Kosongkan personel saat reset
  const optInp = document.getElementById('add-job-opt');
  const mp1Inp = document.getElementById('add-job-mp1');
  const mp2Inp = document.getElementById('add-job-mp2');
  if (optInp) optInp.value = '';
  if (mp1Inp) mp1Inp.value = '';
  if (mp2Inp) mp2Inp.value = '';
  ['opt', 'mp1', 'mp2'].forEach(t => {
    const clr = document.getElementById(`clear-add-job-${t}`);
    if (clr) clr.classList.add('hidden');
    if (typeof closeAddJobPersonnelDropdown === 'function') closeAddJobPersonnelDropdown(t);
  });
}
window.populateAddJobArmadaOptions = populateAddJobArmadaOptions;

function renderAddJobArmadaDropdown(filterKeyword = '') {
  const container = document.getElementById('add-job-armada-dropdown-menu');
  if (!container) return;

  const armadas = state._currentAddJobArmadas || [];
  const kw = String(filterKeyword || '').trim().toLowerCase();

  const filtered = kw ? armadas.filter(a => {
    const u = String(a.unit || '').toLowerCase();
    const c = String(a.cluster || '').toLowerCase();
    return u.includes(kw) || c.includes(kw);
  }) : armadas;

  state._filteredAddJobArmadas = filtered;

  if (filtered.length === 0) {
    container.innerHTML = `<div class="py-3 text-center text-slate-400 text-xs italic">Armada tidak ditemukan untuk pencarian "${filterKeyword}"</div>`;
    return;
  }

  // Kelompokkan hasil per cluster: KGU Selatan, KGU Tengah, KGU Utara, Workshop, dll
  const groups = {};
  filtered.forEach(a => {
    const grp = getStandardArmadaCluster(a.cluster);
    if (!groups[grp]) groups[grp] = [];
    groups[grp].push(a);
  });

  const targetCluster = document.getElementById('add-job-cluster') ? document.getElementById('add-job-cluster').value : 'Selatan';
  const activeStd = getStandardArmadaCluster(targetCluster);
  const baseOrder = ['KGU Selatan', 'KGU Tengah', 'KGU Utara', 'Workshop', 'ROM Area', 'Lainnya'];
  const clusterOrder = [activeStd];
  baseOrder.forEach(c => { if (!clusterOrder.includes(c)) clusterOrder.push(c); });
  Object.keys(groups).forEach(c => { if (!clusterOrder.includes(c)) clusterOrder.push(c); });

  let itemsHtml = '';
  clusterOrder.forEach(grpName => {
    const list = groups[grpName];
    if (list && list.length > 0) {
      itemsHtml += `
        <div class="armada-cluster-group pb-1 mb-1 border-b border-slate-100 last:border-b-0 last:mb-0">
          <div class="px-2 py-1 bg-slate-50 rounded-md text-[10px] font-black uppercase text-slate-600 tracking-wider flex items-center justify-between mb-1">
            <span>${grpName}</span>
            <span class="text-[9px] text-slate-400 font-bold">${list.length} Armada</span>
          </div>
          <div class="grid grid-cols-2 gap-1 px-0.5">
      `;
      list.forEach(a => {
        const statusText = (a.status && a.status !== 'Aktif') ? `<span class="text-[8px] text-amber-600 font-bold ml-1">${a.status}</span>` : '';
        itemsHtml += `
          <div onclick="selectAddJobArmada('${a.unit}')" class="px-2 py-1.5 rounded-lg border border-slate-200/70 hover:border-brand-500 hover:bg-brand-50/60 text-slate-800 cursor-pointer transition flex items-center justify-between shadow-2xs group">
            <span class="font-mono font-black text-xs group-hover:text-brand-900">${a.unit}</span>
            <span class="text-[9px] text-slate-400 group-hover:text-brand-700 font-semibold">${a.cluster || ''}${statusText}</span>
          </div>
        `;
      });
      itemsHtml += `
          </div>
        </div>
      `;
    }
  });

  container.innerHTML = itemsHtml || `<div class="py-3 text-center text-slate-400 text-xs italic">Armada tidak ditemukan</div>`;
}
window.renderAddJobArmadaDropdown = renderAddJobArmadaDropdown;

function selectAddJobArmada(unit) {
  const searchInp = document.getElementById('add-job-armada-search');
  const selectEl = document.getElementById('add-job-lt');
  if (searchInp) searchInp.value = unit;
  if (selectEl) selectEl.value = unit;
  handleArmadaSelectChange(unit);
  closeAddJobArmadaDropdown();
}
window.selectAddJobArmada = selectAddJobArmada;

function filterAddJobArmadaSearch(keyword = '') {
  openAddJobArmadaDropdown();
  renderAddJobArmadaDropdown(keyword);
  const clean = String(keyword || '').trim().toUpperCase();
  const armadas = state._currentAddJobArmadas || [];
  const matched = armadas.find(a => (a.unit || '').toUpperCase() === clean);
  if (matched) {
    const selectEl = document.getElementById('add-job-lt');
    if (selectEl) selectEl.value = matched.unit;
    handleArmadaSelectChange(matched.unit);
  }
}
window.filterAddJobArmadaSearch = filterAddJobArmadaSearch;

function handleArmadaSearchKeyDown(e) {
  if (e.key === 'Enter') {
    e.preventDefault();
    const list = state._filteredAddJobArmadas || [];
    if (list.length > 0) {
      selectAddJobArmada(list[0].unit);
    }
  } else if (e.key === 'Escape') {
    closeAddJobArmadaDropdown();
  }
}
window.handleArmadaSearchKeyDown = handleArmadaSearchKeyDown;

function toggleAddJobArmadaDropdown(e) {
  if (e && e.stopPropagation) e.stopPropagation();
  const menu = document.getElementById('add-job-armada-dropdown-menu');
  if (menu) {
    if (menu.classList.contains('hidden')) openAddJobArmadaDropdown();
    else closeAddJobArmadaDropdown();
  }
}
window.toggleAddJobArmadaDropdown = toggleAddJobArmadaDropdown;

function openAddJobArmadaDropdown() {
  const menu = document.getElementById('add-job-armada-dropdown-menu');
  const chevron = document.getElementById('add-job-armada-chevron');
  if (menu) menu.classList.remove('hidden');
  if (chevron) chevron.classList.add('rotate-180');
}
window.openAddJobArmadaDropdown = openAddJobArmadaDropdown;

function closeAddJobArmadaDropdown() {
  const menu = document.getElementById('add-job-armada-dropdown-menu');
  const chevron = document.getElementById('add-job-armada-chevron');
  if (menu) menu.classList.add('hidden');
  if (chevron) chevron.classList.remove('rotate-180');
}
window.closeAddJobArmadaDropdown = closeAddJobArmadaDropdown;

// =========================================================================
// SEARCHABLE DROPDOWN PERSONEL (NAMA OPT, MP 1, MP 2) ALA FOTO 2
// =========================================================================
function getAddJobPersonnelPool(type) {
  const isWashing = (document.getElementById('add-job-target-type')?.value === 'WT' || ['coal', 'rom', 'non_coal'].includes(document.getElementById('add-job-cat')?.value));
  const pool = [];
  const seen = new Set();

  function addPerson(nama, cluster, role, shift) {
    if (!nama || typeof nama !== 'string') return;
    const cleanName = nama.trim().toUpperCase();
    if (!cleanName || cleanName === '-' || cleanName.startsWith('--') || seen.has(cleanName)) return;
    seen.add(cleanName);
    pool.push({
      nama: cleanName,
      cluster: (typeof getStandardArmadaCluster === 'function') ? getStandardArmadaCluster(cluster) : (cluster || 'KGU Selatan'),
      role: role || (type === 'opt' ? 'OPT' : 'MP'),
      shift: shift || ''
    });
  }

  if (type === 'opt') {
    // 1. Dari masterRoster yang memiliki jenis OPT
    if (Array.isArray(state.masterRoster)) {
      state.masterRoster.forEach(r => {
        if (r.jenis === 'OPT' || r.tipe_karyawan === 'OPT') {
          addPerson(r.nama, r.cluster || r.kgu, 'OPT', r.shift);
        }
      });
    }
    // 2. Dari masterOperators (Kontak Produksi)
    if (Array.isArray(state.masterOperators)) {
      state.masterOperators.forEach(o => {
        addPerson(o.nama, o.cluster, 'OPT', '');
      });
    }
    // 3. Dari masterUsers dengan role operator
    if (Array.isArray(state.masterUsers)) {
      state.masterUsers.forEach(u => {
        if (u.role === 'operator') {
          addPerson(u.nama, u.cluster, 'OPT', '');
        }
      });
    }
    // 4. Default operator populer jika pool masih sedikit
    if (pool.length === 0) {
      ['NASRUDIN', 'BUDI UTOMO', 'AHMAD RIFAI', 'ZAENAL', 'HERI', 'HAIRUL', 'NUR', 'PUTRA', 'EVAN'].forEach(name => {
        addPerson(name, 'KGU Selatan', 'OPT', '');
      });
    }
  } else {
    // type === 'mp1' atau 'mp2'
    const filterJenis = isWashing ? 'WM' : 'OM';
    if (Array.isArray(state.masterRoster)) {
      state.masterRoster.forEach(r => {
        if (r.jenis === filterJenis || r.jenis === 'OM' || r.jenis === 'WM' || r.jenis === 'MP' || r.tipe_karyawan === 'MP') {
          addPerson(r.nama, r.cluster || r.kgu, r.jenis || 'MP', r.shift);
        }
      });
    }
    if (Array.isArray(state.masterUsers)) {
      state.masterUsers.forEach(u => {
        if (u.role === 'mp_lt' || u.role === 'mp_wt' || u.role === 'oilman' || u.role === 'washingman' || u.role === 'mp') {
          addPerson(u.nama, u.cluster, u.role.toUpperCase(), '');
        }
      });
    }
    if (pool.length === 0) {
      ['I MADE ARYE', 'FEBRIANSYAH', 'AHMAD FAUZI', 'ZAENAL ABIDIN', 'HERI PRASETYO', 'HAIRULLAH', 'NUR HASAN'].forEach(name => {
        addPerson(name, 'KGU Selatan', 'MP', '');
      });
    }
  }

  // Sertakan nilai yang saat ini tertulis di form jika belum ada di list
  const curInpVal = (document.getElementById(`add-job-${type}`)?.value || '').trim();
  if (curInpVal && curInpVal !== '-') {
    addPerson(curInpVal, 'Aktif', type.toUpperCase(), '');
  }

  return pool;
}
window.getAddJobPersonnelPool = getAddJobPersonnelPool;

function renderAddJobPersonnelDropdown(type, filterKeyword = '') {
  const menu = document.getElementById(`add-job-${type}-dropdown-menu`);
  if (!menu) return;

  const rawList = getAddJobPersonnelPool(type);
  const kw = String(filterKeyword || '').trim().toLowerCase();

  const filtered = kw ? rawList.filter(p => {
    const n = String(p.nama || '').toLowerCase();
    const c = String(p.cluster || '').toLowerCase();
    return n.includes(kw) || c.includes(kw);
  }) : rawList;

  state[`_filteredAddJobPersonnel_${type}`] = filtered;

  let itemsHtml = '';

  // Opsi Khusus MP 2: Nihil / Tidak Ada
  if (type === 'mp2' && (!kw || '-'.includes(kw) || 'tidak ada'.includes(kw) || 'nihil'.includes(kw))) {
    itemsHtml += `
      <div class="pb-1 mb-1 border-b border-slate-100">
        <div onclick="selectAddJobPersonnel('mp2', '-')" class="px-2.5 py-1.5 rounded-lg border border-slate-200 hover:border-brand-500 hover:bg-slate-50 text-slate-600 cursor-pointer transition flex items-center justify-between shadow-2xs group">
          <span class="font-bold text-xs text-slate-600 group-hover:text-brand-900">- (Tidak Ada MP 2)</span>
          <span class="text-[9px] text-slate-400 font-semibold">Nihil</span>
        </div>
      </div>
    `;
  }

  if (filtered.length === 0) {
    itemsHtml += `<div class="py-3 text-center text-slate-400 text-xs italic">Personil tidak ditemukan untuk "${escapeHtml(filterKeyword)}"</div>`;
    menu.innerHTML = itemsHtml;
    return;
  }

  // Kelompokkan hasil per cluster: KGU Selatan, KGU Tengah, KGU Utara, Workshop, dll
  const groups = {};
  filtered.forEach(p => {
    const grp = (typeof getStandardArmadaCluster === 'function') ? getStandardArmadaCluster(p.cluster) : (p.cluster || 'KGU Selatan');
    if (!groups[grp]) groups[grp] = [];
    groups[grp].push(p);
  });

  const targetCluster = document.getElementById('add-job-cluster')?.value || 'Selatan';
  const activeStd = (typeof getStandardArmadaCluster === 'function') ? getStandardArmadaCluster(targetCluster) : 'KGU Selatan';
  const baseOrder = ['KGU Selatan', 'KGU Tengah', 'KGU Utara', 'Workshop', 'ROM Area', 'Lainnya'];
  const clusterOrder = [activeStd];
  baseOrder.forEach(c => { if (!clusterOrder.includes(c)) clusterOrder.push(c); });
  Object.keys(groups).forEach(c => { if (!clusterOrder.includes(c)) clusterOrder.push(c); });

  clusterOrder.forEach(grpName => {
    const list = groups[grpName];
    if (list && list.length > 0) {
      itemsHtml += `
        <div class="personnel-cluster-group pb-1 mb-1 border-b border-slate-100 last:border-b-0 last:mb-0">
          <div class="px-2 py-1 bg-slate-50 rounded-md text-[10px] font-black uppercase text-slate-600 tracking-wider flex items-center justify-between mb-1">
            <span>${grpName}</span>
            <span class="text-[9px] text-slate-400 font-bold">${list.length} Personil</span>
          </div>
          <div class="grid grid-cols-1 gap-1 px-0.5">
      `;
      list.forEach(p => {
        const shortCluster = (p.cluster || '').replace(/^KGU\s+/i, '');
        itemsHtml += `
          <div onclick="selectAddJobPersonnel('${type}', '${escapeHtml(p.nama)}')" class="px-2.5 py-1.5 rounded-lg border border-slate-200/70 hover:border-brand-500 hover:bg-brand-50/60 text-slate-800 cursor-pointer transition flex items-center justify-between shadow-2xs group">
            <span class="font-mono font-bold text-xs group-hover:text-brand-900 truncate">${escapeHtml(p.nama)}</span>
            <span class="text-[9px] text-slate-400 group-hover:text-brand-700 font-semibold shrink-0 ml-1.5">${escapeHtml(shortCluster)}</span>
          </div>
        `;
      });
      itemsHtml += `
          </div>
        </div>
      `;
    }
  });

  menu.innerHTML = itemsHtml;
}
window.renderAddJobPersonnelDropdown = renderAddJobPersonnelDropdown;

function openAddJobPersonnelDropdown(type) {
  ['opt', 'mp1', 'mp2'].forEach(t => {
    if (t !== type) closeAddJobPersonnelDropdown(t);
  });
  if (typeof closeAddJobArmadaDropdown === 'function') closeAddJobArmadaDropdown();

  const menu = document.getElementById(`add-job-${type}-dropdown-menu`);
  const chevron = document.getElementById(`add-job-${type}-chevron`);
  const input = document.getElementById(`add-job-${type}`);
  if (menu) {
    menu.classList.remove('hidden');
    renderAddJobPersonnelDropdown(type, input?.value || '');
  }
  if (chevron) chevron.classList.add('rotate-180');
}
window.openAddJobPersonnelDropdown = openAddJobPersonnelDropdown;

function closeAddJobPersonnelDropdown(type) {
  const menu = document.getElementById(`add-job-${type}-dropdown-menu`);
  const chevron = document.getElementById(`add-job-${type}-chevron`);
  if (menu) menu.classList.add('hidden');
  if (chevron) chevron.classList.remove('rotate-180');
}
window.closeAddJobPersonnelDropdown = closeAddJobPersonnelDropdown;

function toggleAddJobPersonnelDropdown(e, type) {
  if (e && e.stopPropagation) e.stopPropagation();
  const menu = document.getElementById(`add-job-${type}-dropdown-menu`);
  if (menu && !menu.classList.contains('hidden')) {
    closeAddJobPersonnelDropdown(type);
  } else {
    openAddJobPersonnelDropdown(type);
  }
}
window.toggleAddJobPersonnelDropdown = toggleAddJobPersonnelDropdown;

function filterAddJobPersonnelDropdown(type, kw) {
  const clearBtn = document.getElementById(`clear-add-job-${type}`);
  if (clearBtn) {
    if (kw && kw.trim()) clearBtn.classList.remove('hidden');
    else clearBtn.classList.add('hidden');
  }
  openAddJobPersonnelDropdown(type);
  renderAddJobPersonnelDropdown(type, kw);
}
window.filterAddJobPersonnelDropdown = filterAddJobPersonnelDropdown;

function selectAddJobPersonnel(type, nama) {
  const input = document.getElementById(`add-job-${type}`);
  const clearBtn = document.getElementById(`clear-add-job-${type}`);
  if (input) {
    input.value = nama;
  }
  if (clearBtn) {
    if (nama && nama !== '-') clearBtn.classList.remove('hidden');
    else clearBtn.classList.add('hidden');
  }
  closeAddJobPersonnelDropdown(type);
}
window.selectAddJobPersonnel = selectAddJobPersonnel;

function clearAddJobPersonnelInput(type) {
  const input = document.getElementById(`add-job-${type}`);
  const clearBtn = document.getElementById(`clear-add-job-${type}`);
  if (input) {
    input.value = '';
    input.focus();
  }
  if (clearBtn) clearBtn.classList.add('hidden');
  renderAddJobPersonnelDropdown(type, '');
}
window.clearAddJobPersonnelInput = clearAddJobPersonnelInput;

function handleAddJobPersonnelKeyDown(e, type) {
  if (e.key === 'Enter') {
    e.preventDefault();
    const list = state[`_filteredAddJobPersonnel_${type}`] || [];
    if (list.length > 0) {
      selectAddJobPersonnel(type, list[0].nama);
    } else if (type === 'mp2' && e.target.value === '-') {
      selectAddJobPersonnel('mp2', '-');
    }
  } else if (e.key === 'Escape') {
    closeAddJobPersonnelDropdown(type);
  }
}
window.handleAddJobPersonnelKeyDown = handleAddJobPersonnelKeyDown;

document.addEventListener('click', function (e) {
  const addModal = document.getElementById('modal-add-job');
  if (!addModal || addModal.classList.contains('hidden')) return;

  const armadaMenu = document.getElementById('add-job-armada-dropdown-menu');
  if (armadaMenu && !armadaMenu.classList.contains('hidden')) {
    const wrapper = document.getElementById('add-job-armada-wrapper');
    if (wrapper && !wrapper.contains(e.target)) {
      closeAddJobArmadaDropdown();
    }
  }
  ['opt', 'mp1', 'mp2'].forEach(t => {
    const pMenu = document.getElementById(`add-job-${t}-dropdown-menu`);
    if (pMenu && !pMenu.classList.contains('hidden')) {
      const wrap = document.getElementById(`add-job-${t}-wrapper`);
      if (wrap && !wrap.contains(e.target)) {
        closeAddJobPersonnelDropdown(t);
      }
    }
  });
  const unitMenu = document.getElementById('add-job-unit-menu');
  if (unitMenu && !unitMenu.classList.contains('hidden')) {
    const unitContainer = document.getElementById('add-job-unit-dropdown-container');
    if (unitContainer && !unitContainer.contains(e.target)) {
      unitMenu.classList.add('hidden');
      const arrow = document.getElementById('add-job-unit-arrow');
      if (arrow) arrow.classList.remove('rotate-180');
    }
  }
});

document.addEventListener('keydown', function (e) {
  if (e.key === 'Escape') {
    ['opt', 'mp1', 'mp2'].forEach(t => {
      closeAddJobPersonnelDropdown(t);
    });
    const unitMenu = document.getElementById('add-job-unit-menu');
    if (unitMenu && !unitMenu.classList.contains('hidden')) {
      unitMenu.classList.add('hidden');
      const arrow = document.getElementById('add-job-unit-arrow');
      if (arrow) arrow.classList.remove('rotate-180');
    }
    if (typeof closeAddJobArmadaDropdown === 'function') {
      closeAddJobArmadaDropdown();
    }
    const mobFilterDrawer = document.getElementById('mobile-filter-drawer');
    if (mobFilterDrawer && mobFilterDrawer.classList.contains('is-open') && typeof closeMobileFilterDrawer === 'function') {
      closeMobileFilterDrawer(false);
      return;
    }
    const detailModal = document.getElementById('modal-job-detail');
    if (detailModal && !detailModal.classList.contains('hidden')) {
      if (state.isDetailModalEditing && typeof exitDetailJobEditMode === 'function') {
        exitDetailJobEditMode(true);
      } else {
        closeJobDetailModal(e);
      }
    }
  }
});
function handleArmadaSelectChange(armada) {
  const optInp = document.getElementById('add-job-opt');
  const mp1Inp = document.getElementById('add-job-mp1');
  const mp2Inp = document.getElementById('add-job-mp2');

  if (!armada) {
    if (optInp) optInp.value = '';
    if (mp1Inp) mp1Inp.value = '';
    if (mp2Inp) mp2Inp.value = '';
    ['opt', 'mp1', 'mp2'].forEach(t => {
      const clr = document.getElementById(`clear-add-job-${t}`);
      if (clr) clr.classList.add('hidden');
    });
    return;
  }

  // Deteksi shift otomatis dari waktu jika sudah ditentukan, fallback ke hidden shift input
  const waktuVal = document.getElementById('add-job-waktu')?.value;
  const detectedShift = (typeof detectShiftFromTimeString === 'function') ? detectShiftFromTimeString(waktuVal) : null;
  const shift = detectedShift || parseInt(document.getElementById('add-job-shift')?.value || '1', 10);
  const cluster = document.getElementById('add-job-cluster')?.value || 'Selatan';
  const catVal = (document.getElementById('add-job-cat')?.value || '').toLowerCase();
  const targetTypeInp = (document.getElementById('add-job-target-type')?.value || '').toUpperCase();
  const isWt = (targetTypeInp === 'WT' || ['coal', 'rom', 'non_coal'].includes(catVal));
  const dateInModal = document.getElementById('add-job-tanggal')?.value;
  const today = dateInModal || (isWt ? state.watertruckState?.filterDate : state.lubetruckState?.filterDate) || getEffectiveTodayString();

  const crew = getPersonnelForArmada(armada, cluster, shift, today);

  if (optInp) optInp.value = crew.opt || '-';
  if (mp1Inp) mp1Inp.value = crew.mp1 || '-';
  if (mp2Inp) mp2Inp.value = crew.mp2 || '-';

  ['opt', 'mp1', 'mp2'].forEach(t => {
    const inp = document.getElementById(`add-job-${t}`);
    const clr = document.getElementById(`clear-add-job-${t}`);
    if (clr) {
      if (inp && inp.value && inp.value !== '-') clr.classList.remove('hidden');
      else clr.classList.add('hidden');
    }
  });
}
window.handleArmadaSelectChange = handleArmadaSelectChange;

// =========================================================================
// MODUL UPLOAD EXCEL SCH AIR CLEANER (KHUSUS ADMIN - CUKUP NO UNIT SAJA)
// =========================================================================
let _acSchUploadRawUnits = [];
let _acSchUploadPreviewRows = [];
let _schUploadActiveCat = 'aircleaner';

const SCH_UPLOAD_CAT_META = {
  aircleaner: {
    cat: 'aircleaner',
    targetType: 'LT',
    jobType: 'sch_lt',
    label: 'SCH Air Cleaner',
    templateFile: 'Template_Upload_SCH_AirCleaner.xlsx',
    sheetName: 'SCH_AIR_CLEANER',
    idPrefix: 'LT-CAC',
    defaultWaktu: '08:00 s/d 09:00',
    allowRomCluster: false
  },
  topup: {
    cat: 'topup',
    targetType: 'LT',
    jobType: 'sch_lt',
    label: 'SCH Top Up Oil',
    templateFile: 'Template_Upload_SCH_TopUpOil.xlsx',
    sheetName: 'SCH_TOP_UP_OIL',
    idPrefix: 'LT-TUO',
    defaultWaktu: '08:00 s/d 09:00',
    allowRomCluster: true
  },
  non_coal: {
    cat: 'non_coal',
    targetType: 'WT',
    jobType: 'sch_wt',
    label: 'SCH Washing Non-Coal',
    templateFile: 'Template_Upload_SCH_WashingNonCoal.xlsx',
    sheetName: 'SCH_WASHING_NON_COAL',
    idPrefix: 'WT-WNC',
    defaultWaktu: '05:00 s/d 16:45',
    allowRomCluster: false
  }
};

function _getSchUploadMeta(cat = _schUploadActiveCat) {
  const clean = String(cat || '').toLowerCase().trim();
  if (clean === 'topup' || clean === 'topup_oil' || clean === 'top_up') return SCH_UPLOAD_CAT_META.topup;
  if (clean === 'non_coal' || clean === 'noncoal' || clean === 'wnc') return SCH_UPLOAD_CAT_META.non_coal;
  return SCH_UPLOAD_CAT_META.aircleaner;
}

function getWncMiningWeekBounds(dateStr) {
  const clean = String(dateStr || '').split('T')[0];
  const dObj = clean ? new Date(clean + 'T00:00:00') : new Date();
  if (typeof getMiningWeekRange === 'function') {
    return getMiningWeekRange(isNaN(dObj.getTime()) ? new Date() : dObj);
  }
  const d = isNaN(dObj.getTime()) ? new Date() : dObj;
  const day = d.getDay();
  const sun = new Date(d.getFullYear(), d.getMonth(), d.getDate() - day);
  const sat = new Date(d.getFullYear(), d.getMonth(), d.getDate() - day + 6);
  const fmt = (dt) => `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
  return { startDate: fmt(sun), endDate: fmt(sat) };
}

function formatWncShortDate(dateStr, omitYear = false) {
  const clean = String(dateStr || '').split('T')[0];
  const m = clean.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return clean || '-';
  return omitYear ? `${m[3]}/${m[2]}` : `${m[3]}/${m[2]}/${m[1]}`;
}

function _pickBetterWncConflict(cur, cand) {
  if (!cur) return cand;
  if (cand.isSameDay && !cur.isSameDay) return cand;
  if (!cand.isSameDay && cur.isSameDay) return cur;
  if (cand.isHistory && !cur.isHistory) return cand;
  if (!cand.isHistory && cur.isHistory) return cur;
  return cand.date < cur.date ? cand : cur;
}

function findWashingNonCoalConflictInWeek(noLambung, targetDateStr, options = {}) {
  const cleanUnit = String(noLambung || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const cleanDate = String(targetDateStr || '').split('T')[0];
  if (!cleanUnit || !cleanDate) return null;

  const { startDate, endDate } = getWncMiningWeekBounds(cleanDate);
  const excludeId = options && options.excludeId ? String(options.excludeId) : '';
  let best = null;

  const checkRecord = (j, isHistory) => {
    if (!j) return;
    const jidRaw = String(j.id || j.job_id || '');
    if (excludeId && jidRaw === excludeId) return;
    const c = String(j.cat || '').toLowerCase().trim();
    const jidUp = jidRaw.toUpperCase();
    if (!(c === 'non_coal' || c === 'noncoal' || c === 'wnc' || jidUp.includes('-WNC-'))) return;

    const rawStatus = String(j.status_final || j.status || '').toUpperCase().trim();
    if (rawStatus === 'CANCEL' || rawStatus === 'CANCELLED') return;

    const jDate = String(j.tanggal_rencana || j.tanggal || j.tanggal_eksekusi || '').split('T')[0];
    if (!jDate || jDate < startDate || jDate > endDate) return;

    const nl = String(j.noLambung || j.no_lambung || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (nl !== cleanUnit) return;

    const cand = {
      date: jDate,
      status: rawStatus || 'scheduled',
      isHistory: Boolean(isHistory),
      isSameDay: jDate === cleanDate,
      id: jidRaw
    };
    best = _pickBetterWncConflict(best, cand);
  };

  (state.watertruckState?.jobs || []).forEach((j) => checkRecord(j, false));
  if (window.globalDataCache && window.globalDataCache.jobs) {
    window.globalDataCache.jobs.forEach((j) => checkRecord(j, false));
  }
  (state.jobHistory || []).forEach((j) => checkRecord(j, true));

  return best;
}
window.findWashingNonCoalConflictInWeek = findWashingNonCoalConflictInWeek;

function syncAcSchUploadButtonVisibility() {
  const isAdmin = isAdminOrPlanner();

  const btnLt = document.getElementById('btn-upload-sch-aircleaner');
  if (btnLt) {
    const ltCat = state.lubetruckState?.activeCategory;
    const showLt = isAdmin && (ltCat === 'aircleaner' || ltCat === 'topup');
    if (showLt) {
      btnLt.classList.remove('hidden');
      btnLt.classList.add('flex');
      btnLt.title = ltCat === 'topup'
        ? 'Upload Excel daftar No Unit untuk didaftarkan otomatis ke SCH Top Up Oil (Admin)'
        : 'Upload Excel daftar No Unit untuk didaftarkan otomatis ke SCH Air Cleaner (Admin)';
    } else {
      btnLt.classList.add('hidden');
      btnLt.classList.remove('flex');
    }
  }

  const btnWt = document.getElementById('btn-upload-sch-wt');
  if (btnWt) {
    const wtCat = state.watertruckState?.activeCategory;
    const showWt = isAdmin && (wtCat === 'non_coal');
    if (showWt) {
      btnWt.classList.remove('hidden');
      btnWt.classList.add('flex');
    } else {
      btnWt.classList.add('hidden');
      btnWt.classList.remove('flex');
    }
  }
}
window.syncAcSchUploadButtonVisibility = syncAcSchUploadButtonVisibility;

function openUploadSchAirCleanerModal(explicitCat = null) {
  if (!isAdminOrPlanner()) {
    showToast('Akses ditolak: Hanya Admin yang dapat mengupload jadwal SCH.', 'warning');
    return;
  }

  let resolvedCat = explicitCat;
  if (!resolvedCat || !['aircleaner', 'topup', 'non_coal'].includes(String(resolvedCat))) {
    if (state.activeTab === 'wt-schedule') {
      resolvedCat = 'non_coal';
    } else {
      resolvedCat = (state.lubetruckState?.activeCategory === 'topup') ? 'topup' : 'aircleaner';
    }
  }
  const meta = _getSchUploadMeta(resolvedCat);
  _schUploadActiveCat = meta.cat;

  _acSchUploadRawUnits = [];
  _acSchUploadPreviewRows = [];

  const titleEl = document.getElementById('sch-upload-modal-title');
  const dateInp = document.getElementById('ac-upload-target-date');
  const fileInp = document.getElementById('ac-sch-excel-file-input');
  const fnameEl = document.getElementById('ac-sch-upload-filename');
  const sumEl = document.getElementById('ac-sch-upload-summary');
  const wrapEl = document.getElementById('ac-sch-upload-preview-wrap');
  const tbodyEl = document.getElementById('ac-sch-upload-preview-tbody');
  const btnConfirm = document.getElementById('btn-confirm-upload-sch-ac');
  const noteEl = document.getElementById('ac-sch-upload-footer-note');

  const curDate = (meta.targetType === 'WT')
    ? (document.getElementById('wt-filter-date')?.value || state.watertruckState?.filterDate || getEffectiveTodayString())
    : (document.getElementById('lt-filter-date')?.value || state.lubetruckState?.filterDate || getEffectiveTodayString());

  if (titleEl) titleEl.textContent = `Upload Excel ${meta.label}`;
  if (dateInp) dateInp.value = curDate;
  if (fileInp) fileInp.value = '';
  if (fnameEl) fnameEl.textContent = 'Belum ada file dipilih (.xlsx / .xls / .csv)';
  if (sumEl) { sumEl.classList.add('hidden'); sumEl.innerHTML = ''; }
  if (wrapEl) wrapEl.classList.add('hidden');
  if (tbodyEl) tbodyEl.innerHTML = '';
  if (btnConfirm) { btnConfirm.disabled = true; btnConfirm.textContent = 'Daftarkan ke SCH'; }
  if (noteEl) noteEl.textContent = 'Pilih file Excel berisi tabel Waktu & Unit.';

  toggleModal('modal-upload-sch-aircleaner', true);
}
window.openUploadSchAirCleanerModal = openUploadSchAirCleanerModal;

function closeUploadSchAirCleanerModal() {
  toggleModal('modal-upload-sch-aircleaner', false);
}
window.closeUploadSchAirCleanerModal = closeUploadSchAirCleanerModal;

function _getSchUploadTimePresets(cat = _schUploadActiveCat) {
  const meta = _getSchUploadMeta(cat);
  const raw = (typeof SCHEDULED_TIME_PRESETS !== 'undefined' && SCHEDULED_TIME_PRESETS[meta.cat])
    ? SCHEDULED_TIME_PRESETS[meta.cat]
    : null;
  const shift1 = Array.isArray(raw?.shift1) ? raw.shift1 : (meta.cat === 'non_coal' ? ['05:00 s/d 16:45'] : ['08:00 s/d 09:00', '12:00 s/d 13:00', '16:00 s/d 16:12']);
  const shift2 = Array.isArray(raw?.shift2) ? raw.shift2 : (meta.cat === 'non_coal' ? ['17:00 s/d 04:45'] : ['20:00 s/d 21:00', '00:00 s/d 01:00']);
  const all = Array.isArray(raw?.all) ? raw.all : [...new Set([...shift1, ...shift2])];
  return { shift1, shift2, all };
}

function downloadAcSchUploadTemplate() {
  if (typeof XLSX === 'undefined') {
    showToast('Library Excel belum siap.', 'error');
    return;
  }
  const meta = _getSchUploadMeta(_schUploadActiveCat);
  const presets = _getSchUploadTimePresets(meta.cat);

  // Sheet 1: Format Tabel WAKTU & UNIT
  const sampleRows = (meta.cat === 'non_coal')
    ? [
        ['WAKTU', 'UNIT'],
        [presets.shift1[0] || '05:00 s/d 16:45', 'EX2168'],
        [presets.shift1[0] || '05:00 s/d 16:45', 'D85185'],
        [presets.shift2[0] || '17:00 s/d 04:45', 'CT2514']
      ]
    : [
        ['WAKTU', 'UNIT'],
        [presets.shift1[0] || '08:00 s/d 09:00', 'EX2168'],
        [presets.shift1[1] || presets.shift1[0] || '12:00 s/d 13:00', 'D85185'],
        [presets.shift2[0] || '20:00 s/d 21:00', 'CT2514']
      ];
  const wsMain = XLSX.utils.aoa_to_sheet(sampleRows);
  wsMain['!cols'] = [{ wch: 22 }, { wch: 18 }];

  // Sheet 2: Daftar Waktu Rencana (Referensi)
  const refRows = [['WAKTU RENCANA', 'SHIFT', 'KETERANGAN']];
  presets.shift1.forEach((w, idx) => {
    refRows.push([w, 'Shift 1', idx === 0 ? `Copy-paste nilai waktu ini ke kolom WAKTU di Sheet ${meta.sheetName}` : '']);
  });
  presets.shift2.forEach((w) => {
    refRows.push([w, 'Shift 2', '']);
  });
  const wsRef = XLSX.utils.aoa_to_sheet(refRows);
  wsRef['!cols'] = [{ wch: 22 }, { wch: 12 }, { wch: 58 }];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, wsMain, meta.sheetName);
  XLSX.utils.book_append_sheet(wb, wsRef, 'DAFTAR_WAKTU_RENCANA');
  XLSX.writeFile(wb, meta.templateFile);
}
window.downloadAcSchUploadTemplate = downloadAcSchUploadTemplate;

function _normalizeAcScheduleWaktu(rawVal, cat = _schUploadActiveCat) {
  let s = String(rawVal ?? '').trim();
  if (!s) return '';
  // Hapus embel-embel "(Shift 1)" / "(Shift 2)" jika user menyalin beserta keterangan shift
  s = s.replace(/\s*\(?\s*shift\s*[12]\s*\)?/ig, '').trim();
  // Normalisasi pemisah titik jam (08.00 -> 08:00) dan strip (08:00 - 09:00 -> 08:00 s/d 09:00)
  const cleaned = s.replace(/(\d{1,2})\.(\d{2})/g, '$1:$2').replace(/\s*(?:-|–|—|sd|s\.d\.?|sampai)\s*/ig, ' s/d ').replace(/\s+/g, ' ').trim();
  const presets = _getSchUploadTimePresets(cat).all;

  const exact = presets.find(p => p.toLowerCase() === cleaned.toLowerCase());
  if (exact) return exact;

  // Cocokkan berdasarkan jam awal (misal "08:00" atau "8:00" -> "08:00 s/d 09:00")
  const hmMatch = cleaned.match(/^(\d{1,2}):(\d{2})/);
  if (hmMatch) {
    const hh = hmMatch[1].padStart(2, '0');
    const mm = hmMatch[2];
    const prefix = `${hh}:${mm}`;
    const byStart = presets.find(p => p.startsWith(prefix));
    if (byStart && !cleaned.includes('s/d')) return byStart;
    if (byStart && cleaned.replace(/^0/, '') === byStart.replace(/^0/, '')) return byStart;
  }
  return cleaned;
}

function _extractUnitCodesFromAcSheet(rows2d, cat = _schUploadActiveCat) {
  if (!Array.isArray(rows2d) || rows2d.length === 0) return [];
  const meta = _getSchUploadMeta(cat);
  const UNIT_HEADER_PAT = /^(no\.?\s*unit|unit|no\.?\s*lambung|lambung|cn|code\s*number|eq|equipment|kode\s*unit|alat\s*berat)$/i;
  const WAKTU_HEADER_PAT = /^(waktu|waktu\s*rencana|jam|jam\s*rencana|time|jadwal\s*waktu|rencana\s*waktu)$/i;
  const IGNORE_PAT = /^(no\.?|nomor|#|no\s*unit|unit|no\s*lambung|lambung|cn|code\s*number|eq|equipment|waktu|waktu\s*rencana|jam|daftar.*|schedule.*|sch.*|air\s*cleaner.*|top\s*up.*|washing.*|tanggal.*|shift.*|cluster.*|lokasi.*|total.*|-)$/i;
  const TIME_CELL_PAT = /\b\d{1,2}[:.]\d{2}\b/;

  let unitCol = -1;
  let waktuCol = -1;
  let startRow = 0;
  const maxHeaderScan = Math.min(rows2d.length, 6);
  for (let r = 0; r < maxHeaderScan; r++) {
    const row = Array.isArray(rows2d[r]) ? rows2d[r] : [];
    let foundInRow = false;
    for (let c = 0; c < row.length; c++) {
      const val = String(row[c] ?? '').trim();
      if (!val) continue;
      if (unitCol < 0 && UNIT_HEADER_PAT.test(val)) {
        unitCol = c;
        foundInRow = true;
      } else if (waktuCol < 0 && WAKTU_HEADER_PAT.test(val)) {
        waktuCol = c;
        foundInRow = true;
      }
    }
    if (foundInRow) {
      startRow = r + 1;
      break;
    }
  }

  // Jika header tidak ditemukan, deteksi otomatis kolom waktu & kolom unit dari pola isi sel
  if (unitCol < 0 || waktuCol < 0) {
    for (let r = startRow; r < Math.min(rows2d.length, 12); r++) {
      const row = Array.isArray(rows2d[r]) ? rows2d[r] : [];
      for (let c = 0; c < row.length; c++) {
        const val = String(row[c] ?? '').trim();
        if (!val || IGNORE_PAT.test(val) || /^\d{1,3}$/.test(val)) continue;
        if (waktuCol < 0 && TIME_CELL_PAT.test(val)) {
          waktuCol = c;
          continue;
        }
        if (unitCol < 0 && c !== waktuCol && /[A-Za-z]/.test(val) && /\d/.test(val) && !TIME_CELL_PAT.test(val)) {
          unitCol = c;
          if (startRow === 0) startRow = r;
        }
      }
      if (unitCol >= 0 && waktuCol >= 0) break;
    }
  }
  if (unitCol < 0) unitCol = (waktuCol === 0) ? 1 : 0;

  const seen = new Set();
  const result = [];
  let lastWaktu = meta.defaultWaktu;

  for (let r = startRow; r < rows2d.length; r++) {
    const row = Array.isArray(rows2d[r]) ? rows2d[r] : [];
    if (waktuCol >= 0) {
      const parsedWaktu = _normalizeAcScheduleWaktu(row[waktuCol], meta.cat);
      if (parsedWaktu) lastWaktu = parsedWaktu;
    }
    const rawCell = String(row[unitCol] ?? '').trim();
    if (!rawCell) continue;
    // Dukung pemisahan koma / titik koma / baris baru jika user menaruh beberapa unit di 1 sel
    const tokens = rawCell.split(/[,;\n\r]+/).map(t => t.trim()).filter(Boolean);
    tokens.forEach(tok => {
      if (!tok || IGNORE_PAT.test(tok) || /^\d{1,3}$/.test(tok) || TIME_CELL_PAT.test(tok)) return;
      const cleanCode = tok.toUpperCase().replace(/\s+/g, '');
      if (cleanCode.length < 2) return;
      if (!seen.has(cleanCode)) {
        seen.add(cleanCode);
        result.push({
          unit: tok.toUpperCase().trim(),
          waktu: lastWaktu || meta.defaultWaktu
        });
      }
    });
  }
  return result;
}

function _getClusterActiveLtArmadas(clusterName) {
  const normCluster = String(clusterName || 'Selatan').replace(/^KGU\s+/i, '').trim() || 'Selatan';
  const normLower = normCluster.toLowerCase();
  const armadaList = (Array.isArray(state.masterArmada) && state.masterArmada.length > 0)
    ? state.masterArmada
    : (typeof DEFAULT_MASTER_ARMADA !== 'undefined' ? DEFAULT_MASTER_ARMADA : []);

  // Helper cek apakah armada termasuk daerah Workshop (tidak boleh masuk pembagian SCH upload Excel)
  const isWorkshopArmada = (unitCode) => {
    const uUp = String(unitCode || '').toUpperCase().trim();
    if (!uUp) return false;
    const rec = armadaList.find(a => String(a?.unit || '').toUpperCase().trim() === uUp);
    if (rec) {
      const cl = String(rec.cluster || '').toLowerCase();
      const lok = String(rec.lokasi || '').toLowerCase();
      if (cl.includes('workshop') || lok.includes('workshop')) return true;
    }
    return false;
  };

  // Khusus Cluster Selatan: hanya 3 LT lapangan (LT2622, LT2530, LT2535), tanpa LT Workshop
  if (normLower === 'selatan') {
    const selatanAllowed = ['LT2622', 'LT2530', 'LT2535'];
    const activeSelatan = selatanAllowed.filter(u => {
      const rec = armadaList.find(a => String(a?.unit || '').toUpperCase().trim() === u);
      if (!rec) return true;
      return rec.status !== 'Breakdown' && rec.status !== 'Non-Aktif' && rec.statusAktif !== false;
    });
    return activeSelatan.length > 0 ? activeSelatan : selatanAllowed;
  }

  const result = [];
  const seen = new Set();
  const pushUnique = (u) => {
    const clean = String(u || '').toUpperCase().trim();
    if (!clean || clean === '-' || clean === 'UNASSIGNED' || seen.has(clean)) return;
    if (isWorkshopArmada(clean)) return;
    seen.add(clean);
    result.push(clean);
  };

  // 1. Prioritas urutan dari setting Armada per Cluster (state.clusterLtAssigned)
  const assignedObj = state.clusterLtAssigned || {};
  const assignedStr = assignedObj[normCluster]
    || assignedObj[`KGU ${normCluster}`]
    || assignedObj[normCluster.toUpperCase()]
    || '';
  if (assignedStr) {
    assignedStr.split(',').forEach(s => pushUnique(s));
  }

  // 2. Lengkapi dari Master Armada LT yang aktif di cluster ini (kecualikan daerah Workshop)
  armadaList.forEach(a => {
    if (!a) return;
    const isLt = (String(a.typeUnit || a.tipe || '').toLowerCase().includes('lube') || String(a.unit || '').toUpperCase().startsWith('LT'));
    const isActive = (a.status !== 'Breakdown' && a.status !== 'Non-Aktif' && a.statusAktif !== false);
    if (!isLt || !isActive) return;
    const aCluster = String(a.cluster || '').replace(/^KGU\s+/i, '').trim().toLowerCase();
    const aLokasi = String(a.lokasi || '').toLowerCase();
    if (aCluster.includes('workshop') || aLokasi.includes('workshop')) return;
    const aParent = (typeof getParentCluster === 'function') ? String(getParentCluster(a.cluster) || '').toLowerCase() : aCluster;
    if (aCluster === normLower || aParent === normLower) {
      pushUnique(a.unit);
    }
  });

  // 3. Fallback jika cluster belum punya armada LT aktif (tetap kecualikan daerah Workshop)
  if (result.length === 0) {
    armadaList.forEach(a => {
      if (!a) return;
      const isLt = (String(a.typeUnit || a.tipe || '').toLowerCase().includes('lube') || String(a.unit || '').toUpperCase().startsWith('LT'));
      const isActive = (a.status !== 'Breakdown' && a.status !== 'Non-Aktif' && a.statusAktif !== false);
      if (isLt && isActive) pushUnique(a.unit);
    });
  }
  return result.length > 0 ? result : ['LT2622', 'LT2530', 'LT2535'];
}

function _getClusterActiveWtArmadas(clusterName) {
  const normCluster = String(clusterName || 'Selatan').replace(/^KGU\s+/i, '').trim() || 'Selatan';
  const normLower = normCluster.toLowerCase();
  const armadaList = (Array.isArray(state.masterArmada) && state.masterArmada.length > 0)
    ? state.masterArmada
    : (typeof DEFAULT_MASTER_ARMADA !== 'undefined' ? DEFAULT_MASTER_ARMADA : []);

  const isWorkshopArmada = (unitCode) => {
    const uUp = String(unitCode || '').toUpperCase().trim();
    if (!uUp) return false;
    const rec = armadaList.find(a => String(a?.unit || '').toUpperCase().trim() === uUp);
    if (rec) {
      const cl = String(rec.cluster || '').toLowerCase();
      const lok = String(rec.lokasi || '').toLowerCase();
      if (cl.includes('workshop') || lok.includes('workshop')) return true;
    }
    return false;
  };

  const result = [];
  const seen = new Set();
  const pushUnique = (u) => {
    const clean = String(u || '').toUpperCase().trim();
    if (!clean || clean === '-' || clean === 'UNASSIGNED' || seen.has(clean)) return;
    if (isWorkshopArmada(clean)) return;
    seen.add(clean);
    result.push(clean);
  };

  // 1. Prioritas urutan dari setting Armada WT per Cluster (state.clusterWtAssigned)
  const assignedObj = state.clusterWtAssigned || {};
  const assignedStr = assignedObj[normCluster]
    || assignedObj[`KGU ${normCluster}`]
    || assignedObj[normCluster.toUpperCase()]
    || '';
  if (assignedStr) {
    assignedStr.split(',').forEach(s => pushUnique(s));
  }

  // 2. Lengkapi dari Master Armada WT yang aktif di cluster ini (kecualikan daerah Workshop)
  armadaList.forEach(a => {
    if (!a) return;
    const tipeLow = String(a.typeUnit || a.tipe || '').toLowerCase();
    const isWt = (tipeLow.includes('water') || tipeLow.includes('wt') || String(a.unit || '').toUpperCase().startsWith('WT'));
    const isActive = (a.status !== 'Breakdown' && a.status !== 'Non-Aktif' && a.statusAktif !== false);
    if (!isWt || !isActive) return;
    const aCluster = String(a.cluster || '').replace(/^KGU\s+/i, '').trim().toLowerCase();
    const aLokasi = String(a.lokasi || '').toLowerCase();
    if (aCluster.includes('workshop') || aLokasi.includes('workshop')) return;
    const aParent = (typeof getParentCluster === 'function') ? String(getParentCluster(a.cluster) || '').toLowerCase() : aCluster;
    if (aCluster === normLower || aParent === normLower) {
      pushUnique(a.unit);
    }
  });

  // 3. Fallback jika cluster belum punya armada WT aktif
  if (result.length === 0) {
    armadaList.forEach(a => {
      if (!a) return;
      const tipeLow = String(a.typeUnit || a.tipe || '').toLowerCase();
      const isWt = (tipeLow.includes('water') || tipeLow.includes('wt') || String(a.unit || '').toUpperCase().startsWith('WT'));
      const isActive = (a.status !== 'Breakdown' && a.status !== 'Non-Aktif' && a.statusAktif !== false);
      if (isWt && isActive) pushUnique(a.unit);
    });
  }
  return result.length > 0 ? result : ['WT2610', 'WT2640', 'WT2644'];
}

function _resolveClusterLtDefaultArmada(clusterName) {
  return _getClusterActiveLtArmadas(clusterName)[0] || 'LT2535';
}

function _getSpecialLt2541Reason(noLambung, typeUnit, clusterName) {
  const compactNo = String(noLambung || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const typeStr = String(typeUnit || '').toUpperCase().trim();
  const normCluster = String(clusterName || '').replace(/^KGU\s+/i, '').trim().toLowerCase();

  // 1. PC3000 semua cluster -> selalu LT2541
  if (/PC\s*3000|PC3000/i.test(typeStr) || /^E30\d/i.test(compactNo) || /^EX30\d/i.test(compactNo) || /PC3000/i.test(compactNo)) {
    return 'Khusus LT2541 (PC3000)';
  }

  // 2. Khusus Cluster Utara: PC500, GD, dan D15 -> selalu LT2541
  if (normCluster === 'utara') {
    if (/PC\s*500|PC500/i.test(typeStr) || /^E5\d/i.test(compactNo) || /^EX5\d/i.test(compactNo)) {
      return 'Khusus LT2541 (PC500 Utara)';
    }
    if (/\bGD\b|GD\s*\d|GRADER/i.test(typeStr) || /^GD/i.test(compactNo) || /^G\d/i.test(compactNo)) {
      return 'Khusus LT2541 (GD Utara)';
    }
    if (/D\s*155|D155|D\s*15(?!\d)|D15(?!\d)/i.test(typeStr) || /^D15|^DZ15/i.test(compactNo)) {
      return 'Khusus LT2541 (D15 Utara)';
    }
  }
  return '';
}

function handleAcSchExcelFileChange(event) {
  const file = event?.target?.files?.[0];
  if (!file) return;
  if (typeof XLSX === 'undefined') {
    showToast('Library Excel (XLSX) belum termuat.', 'error');
    return;
  }
  const fnameEl = document.getElementById('ac-sch-upload-filename');
  if (fnameEl) fnameEl.textContent = `${file.name} (${Math.max(1, Math.round(file.size / 1024))} KB)`;

  const reader = new FileReader();
  reader.onload = (ev) => {
    try {
      const data = new Uint8Array(ev.target.result);
      const wb = XLSX.read(data, { type: 'array' });
      const firstSheet = wb.SheetNames[0];
      const ws = wb.Sheets[firstSheet];
      const rows2d = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
      const unitCodes = _extractUnitCodesFromAcSheet(rows2d, _schUploadActiveCat);
      if (unitCodes.length === 0) {
        showToast('Tidak ditemukan nomor unit yang valid di file Excel tersebut.', 'warning');
        _acSchUploadRawUnits = [];
        recomputeAcSchUploadPreview();
        return;
      }
      _acSchUploadRawUnits = unitCodes;
      recomputeAcSchUploadPreview();
    } catch (err) {
      console.error('[Upload SCH Parse Error]', err);
      showToast('Gagal membaca file Excel: ' + (err.message || err), 'error');
    }
  };
  reader.readAsArrayBuffer(file);
}
window.handleAcSchExcelFileChange = handleAcSchExcelFileChange;

function recomputeAcSchUploadPreview() {
  const meta = _getSchUploadMeta(_schUploadActiveCat);
  const fallbackDate = (meta.targetType === 'WT')
    ? (state.watertruckState?.filterDate || getEffectiveTodayString())
    : (state.lubetruckState?.filterDate || getEffectiveTodayString());
  const targetDate = document.getElementById('ac-upload-target-date')?.value || fallbackDate;

  const masterRaw = (typeof getAllMasterUnitsComprehensive === 'function') ? getAllMasterUnitsComprehensive() : [];
  const masterMap = new Map();
  const masterCompactMap = new Map();
  const masterList = Array.isArray(masterRaw)
    ? masterRaw
    : (masterRaw instanceof Map ? Array.from(masterRaw.values()) : []);
  masterList.forEach((uObj) => {
    if (!uObj) return;
    const lb = String(uObj.lambung || uObj.no_lambung || uObj.unit || '').toUpperCase().trim();
    if (!lb) return;
    masterMap.set(lb, uObj);
    masterCompactMap.set(lb.replace(/[^A-Z0-9]/g, ''), uObj);
  });

  // Cek unit yang sudah ada di kategori target & lookup SCH Big Digger (untuk LT) pada tanggal yang sama
  const existingCatUnitsOnDate = new Set();
  const existingNonCoalWeekMap = new Map();
  const weekBounds = (meta.cat === 'non_coal') ? getWncMiningWeekBounds(targetDate) : null;
  const bigDiggerArmadaMap = new Map();
  const existingLoadMap = new Map();
  const bumpLoad = (loadMap, cluster, shift, armada) => {
    const k = `${String(cluster || '').toLowerCase()}__${shift}__${String(armada || '').toUpperCase()}`;
    loadMap.set(k, (loadMap.get(k) || 0) + 1);
  };
  const getLoad = (loadMap, cluster, shift, armada) => {
    const k = `${String(cluster || '').toLowerCase()}__${shift}__${String(armada || '').toUpperCase()}`;
    return loadMap.get(k) || 0;
  };

  const isTargetCatJob = (c, jid) => {
    if (meta.cat === 'aircleaner') return (c === 'aircleaner' || c === 'air_cleaner' || c === 'cac' || jid.includes('-CAC-'));
    if (meta.cat === 'topup') return (c === 'topup' || c === 'topup_oil' || c === 'top_up' || c === 'tuo' || jid.includes('-TUO-'));
    return (c === 'non_coal' || c === 'noncoal' || c === 'wnc' || jid.includes('-WNC-'));
  };

  const scanExistingJobs = (j, isHistorySource = false) => {
    if (!j) return;
    const jDate = String(j.tanggal_rencana || j.tanggal || j.tanggal_eksekusi || '').split('T')[0];
    const c = String(j.cat || '').toLowerCase().trim();
    const jid = String(j.id || j.job_id || '').toUpperCase();
    const nl = String(j.noLambung || j.no_lambung || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!nl) return;

    // Khusus Washing Non-Coal: deteksi duplikat dalam 1 Mining Week (Minggu–Sabtu)
    if (meta.cat === 'non_coal' && weekBounds && isTargetCatJob(c, jid) && jDate >= weekBounds.startDate && jDate <= weekBounds.endDate) {
      const rawStatus = String(j.status_final || j.status || '').toUpperCase().trim();
      if (rawStatus !== 'CANCEL' && rawStatus !== 'CANCELLED') {
        const cand = {
          date: jDate,
          status: rawStatus || 'scheduled',
          isHistory: Boolean(isHistorySource),
          isSameDay: jDate === targetDate
        };
        existingNonCoalWeekMap.set(nl, _pickBetterWncConflict(existingNonCoalWeekMap.get(nl), cand));
      }
    }

    if (jDate !== targetDate) return;

    // A. Catat unit kategori target yang sudah terdaftar + beban armada eksisting
    if (isTargetCatJob(c, jid)) {
      existingCatUnitsOnDate.add(nl);
      const arm = String(j.armada || j.wtUnit || j.ltUnit || j.armada_unit || '').toUpperCase().trim();
      const cl = String(j.cluster || 'Selatan').replace(/^KGU\s+/i, '').trim() || 'Selatan';
      const sh = parseInt(j.shift, 10) || 1;
      if (arm && arm !== '-' && arm !== 'UNASSIGNED') {
        bumpLoad(existingLoadMap, cl, sh, arm);
      }
      return;
    }

    // B. Khusus LT: catat armada LT dari SCH Big Digger pada tanggal yang sama
    if (meta.targetType === 'LT' && (c === 'digger' || c === 'big_digger' || c === 'bigdigger' || jid.includes('-BD-') || jid.includes('-DIG-'))) {
      const arm = String(j.armada || j.ltUnit || j.armada_unit || '').toUpperCase().trim();
      if (arm && arm !== '-' && arm !== 'UNASSIGNED') {
        const sh = parseInt(j.shift, 10) || 1;
        bigDiggerArmadaMap.set(`${nl}__S${sh}`, arm);
        if (!bigDiggerArmadaMap.has(nl)) bigDiggerArmadaMap.set(nl, arm);
      }
    }
  };
  if (meta.targetType === 'WT') {
    (state.watertruckState?.jobs || []).forEach((j) => scanExistingJobs(j, false));
  } else {
    (state.lubetruckState?.jobs || []).forEach((j) => scanExistingJobs(j, false));
  }
  (state.jobHistory || []).forEach((j) => scanExistingJobs(j, true));

  // Tahap 1: Resolve metadata unit & aturan prioritas (LT: LT2541 & Big Digger; WT: langsung ke bagi rata WT)
  const draftRows = _acSchUploadRawUnits.map((rawItem, idx) => {
    const rawCode = (typeof rawItem === 'object' && rawItem !== null) ? rawItem.unit : rawItem;
    const rowWaktu = ((typeof rawItem === 'object' && rawItem !== null && rawItem.waktu) ? rawItem.waktu : meta.defaultWaktu);
    let shiftNum = (typeof detectShiftFromTimeString === 'function') ? detectShiftFromTimeString(rowWaktu) : null;
    if (!shiftNum) {
      const hm = String(rowWaktu).match(/^(\d{1,2})[:.]/);
      const hVal = hm ? parseInt(hm[1], 10) : 8;
      shiftNum = (hVal >= 17 || hVal < 5) ? 2 : 1;
    }

    const upperKey = String(rawCode).toUpperCase().trim();
    const compactKey = upperKey.replace(/[^A-Z0-9]/g, '');
    const matchedMaster = masterMap.get(upperKey) || masterCompactMap.get(compactKey) || null;

    const finalUnit = matchedMaster ? String(matchedMaster.lambung).toUpperCase().trim() : upperKey;
    const finalCompact = finalUnit.replace(/[^A-Z0-9]/g, '');
    const finalType = matchedMaster?.type || (typeof getUnitTypeFromMaster === 'function' ? getUnitTypeFromMaster(finalUnit, 'Unit') : 'Unit');
    let finalCluster = String(matchedMaster?.cluster || 'Selatan').replace(/^KGU\s+/i, '').trim() || 'Selatan';
    if (finalCluster.toUpperCase() === 'ROM' || finalCluster.toUpperCase() === 'ROM AREA') {
      finalCluster = meta.allowRomCluster ? 'ROM' : 'Selatan';
    }
    const finalLokasi = matchedMaster?.lokasi || 'Pit Area';
    const sameDayDup = existingCatUnitsOnDate.has(finalCompact);
    const weekConflict = (meta.cat === 'non_coal' && !sameDayDup) ? (existingNonCoalWeekMap.get(finalCompact) || null) : null;
    const isDuplicate = sameDayDup || Boolean(weekConflict);
    const duplicateReason = sameDayDup
      ? 'Sudah di SCH'
      : (weekConflict ? `Double Week (${formatWncShortDate(weekConflict.date, true)})` : '');

    let assignedArmada = '';
    let assignRule = '';
    let assignRuleType = 'balance';

    if (meta.targetType === 'LT') {
      // Prioritas 1 (LT): Aturan khusus LT2541 (PC3000 all cluster; PC500, GD, D15 cluster Utara)
      const lt2541Reason = _getSpecialLt2541Reason(finalUnit, finalType, finalCluster);
      if (lt2541Reason) {
        assignedArmada = 'LT2541';
        assignRule = lt2541Reason;
        assignRuleType = 'lt2541';
      } else {
        // Prioritas 2 (LT): Jika unit yang sama ada di SCH Big Digger pada tanggal yang sama -> ikut LT Big Digger
        const diggerArmada = bigDiggerArmadaMap.get(`${finalCompact}__S${shiftNum}`) || bigDiggerArmadaMap.get(finalCompact) || '';
        if (diggerArmada) {
          assignedArmada = diggerArmada;
          assignRule = 'Ikut SCH Big Digger';
          assignRuleType = 'digger';
        }
      }
    }

    if (assignedArmada && !isDuplicate) {
      bumpLoad(existingLoadMap, finalCluster, shiftNum, assignedArmada);
    }

    return {
      idx,
      noLambung: finalUnit,
      typeUnit: finalType,
      cluster: finalCluster,
      lokasi: finalLokasi,
      armada: assignedArmada,
      assignRule,
      assignRuleType,
      opt: '-',
      mp1: '-',
      mp2: '-',
      shift: shiftNum,
      waktu: rowWaktu,
      tanggal: targetDate,
      inMaster: Boolean(matchedMaster),
      isDuplicate,
      duplicateReason,
      selected: !isDuplicate
    };
  });

  // Tahap 2: Bagi rata sisa unit ke armada aktif di masing-masing cluster (LT atau WT sesuai kategori)
  _acSchUploadPreviewRows = draftRows.map((row) => {
    if (!row.armada) {
      if (meta.targetType === 'WT') {
        const wtPool = _getClusterActiveWtArmadas(row.cluster);
        let chosenWt = wtPool[0] || 'WT2610';
        let minLoad = Infinity;
        wtPool.forEach((wt) => {
          const curLoad = getLoad(existingLoadMap, row.cluster, row.shift, wt);
          if (curLoad < minLoad) {
            minLoad = curLoad;
            chosenWt = wt;
          }
        });
        row.armada = chosenWt;
        row.assignRule = 'Bagi Rata WT';
        row.assignRuleType = 'balance';
        if (!row.isDuplicate) {
          bumpLoad(existingLoadMap, row.cluster, row.shift, chosenWt);
        }
      } else {
        const clusterPool = _getClusterActiveLtArmadas(row.cluster);
        let candidatePool = clusterPool;
        if (row.cluster.toLowerCase() === 'utara') {
          const utaraNon2541 = clusterPool.filter(lt => lt !== 'LT2541');
          if (utaraNon2541.length > 0) candidatePool = utaraNon2541;
        }

        let chosenLt = candidatePool[0] || 'LT2535';
        let minLoad = Infinity;
        candidatePool.forEach((lt) => {
          const curLoad = getLoad(existingLoadMap, row.cluster, row.shift, lt);
          if (curLoad < minLoad) {
            minLoad = curLoad;
            chosenLt = lt;
          }
        });

        row.armada = chosenLt;
        row.assignRule = (row.cluster.toLowerCase() === 'utara' && candidatePool.length < clusterPool.length)
          ? 'Bagi Rata LT Utara'
          : 'Bagi Rata LT';
        row.assignRuleType = 'balance';
        if (!row.isDuplicate) {
          bumpLoad(existingLoadMap, row.cluster, row.shift, chosenLt);
        }
      }
    }

    const crew = (typeof getPersonnelForArmada === 'function')
      ? getPersonnelForArmada(row.armada, row.cluster, row.shift, targetDate)
      : { opt: '-', mp1: '-', mp2: '-' };
    row.opt = crew?.opt || '-';
    row.mp1 = crew?.mp1 || '-';
    row.mp2 = crew?.mp2 || '-';
    return row;
  });

  renderAcSchUploadPreviewTable();
}
window.recomputeAcSchUploadPreview = recomputeAcSchUploadPreview;

function toggleAcSchUploadRow(idx, checked) {
  if (_acSchUploadPreviewRows[idx]) {
    _acSchUploadPreviewRows[idx].selected = Boolean(checked);
    updateAcSchUploadFooter();
  }
}
window.toggleAcSchUploadRow = toggleAcSchUploadRow;

function toggleAllAcSchUploadRows(checked) {
  _acSchUploadPreviewRows.forEach(r => {
    if (!r.isDuplicate) r.selected = Boolean(checked);
  });
  renderAcSchUploadPreviewTable();
}
window.toggleAllAcSchUploadRows = toggleAllAcSchUploadRows;

function updateAcSchUploadFooter() {
  const meta = _getSchUploadMeta(_schUploadActiveCat);
  const selectedCount = _acSchUploadPreviewRows.filter(r => r.selected && !r.isDuplicate).length;
  const btnConfirm = document.getElementById('btn-confirm-upload-sch-ac');
  const noteEl = document.getElementById('ac-sch-upload-footer-note');
  if (btnConfirm) {
    btnConfirm.disabled = selectedCount === 0;
    btnConfirm.textContent = selectedCount > 0 ? `Daftarkan ${selectedCount} Unit ke SCH` : 'Daftarkan ke SCH';
  }
  if (noteEl) {
    noteEl.textContent = selectedCount > 0
      ? `${selectedCount} unit siap didaftarkan ke ${meta.label} (${document.getElementById('ac-upload-target-date')?.value || ''}).`
      : (_acSchUploadPreviewRows.length > 0 ? 'Semua unit sudah terdaftar di SCH atau tidak dipilih.' : 'Pilih file Excel berisi tabel Waktu & Unit.');
  }
}

function renderAcSchUploadPreviewTable() {
  const sumEl = document.getElementById('ac-sch-upload-summary');
  const wrapEl = document.getElementById('ac-sch-upload-preview-wrap');
  const tbodyEl = document.getElementById('ac-sch-upload-preview-tbody');
  const selAllEl = document.getElementById('ac-sch-upload-select-all');

  if (!_acSchUploadPreviewRows.length) {
    if (sumEl) { sumEl.classList.add('hidden'); sumEl.innerHTML = ''; }
    if (wrapEl) wrapEl.classList.add('hidden');
    if (tbodyEl) tbodyEl.innerHTML = '';
    updateAcSchUploadFooter();
    return;
  }

  const totalCount = _acSchUploadPreviewRows.length;
  const readyCount = _acSchUploadPreviewRows.filter(r => !r.isDuplicate).length;
  const dupCount = _acSchUploadPreviewRows.filter(r => r.isDuplicate).length;
  const unknownCount = _acSchUploadPreviewRows.filter(r => !r.inMaster && !r.isDuplicate).length;

  if (sumEl) {
    sumEl.classList.remove('hidden');
    sumEl.innerHTML = `
      <span class="px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 border border-slate-200">Total: ${totalCount} Unit</span>
      <span class="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">Siap Daftar: ${readyCount}</span>
      ${dupCount > 0 ? `<span class="px-2.5 py-1 rounded-full bg-amber-50 text-amber-700 border border-amber-200">Sudah di SCH: ${dupCount}</span>` : ''}
      ${unknownCount > 0 ? `<span class="px-2.5 py-1 rounded-full bg-orange-50 text-orange-700 border border-orange-200">Belum di Master: ${unknownCount}</span>` : ''}
    `;
  }

  if (wrapEl) wrapEl.classList.remove('hidden');
  if (selAllEl) {
    const selectable = _acSchUploadPreviewRows.filter(r => !r.isDuplicate);
    selAllEl.checked = selectable.length > 0 && selectable.every(r => r.selected);
  }

  if (tbodyEl) {
    tbodyEl.innerHTML = _acSchUploadPreviewRows.map((r, i) => {
      const statusBadge = r.isDuplicate
        ? `<span class="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">${escapeHtml(r.duplicateReason || 'Sudah di SCH')}</span>`
        : (r.inMaster
          ? '<span class="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">Siap (Master)</span>'
          : '<span class="px-2 py-0.5 rounded-full bg-orange-100 text-orange-800 text-[10px] font-bold">Baru (Non-Master)</span>');
      const crewLabel = [r.mp1, r.mp2].filter(x => x && x !== '-').join(', ') || r.opt || '-';
      const clusterLabel = String(r.cluster || '').toUpperCase() === 'ROM' ? 'ROM AREA' : `KGU ${escapeHtml(r.cluster)}`;
      return `
        <tr class="${r.isDuplicate ? 'bg-amber-50/40 opacity-65' : 'hover:bg-slate-50'}">
          <td class="py-2 px-2.5 text-center">
            <input type="checkbox" ${r.selected ? 'checked' : ''} ${r.isDuplicate ? 'disabled' : ''}
              onchange="toggleAcSchUploadRow(${i}, this.checked)"
              class="rounded border-slate-300 text-sky-600 cursor-pointer disabled:cursor-not-allowed">
          </td>
          <td class="py-2 px-2.5 whitespace-nowrap">
            <span class="font-bold text-slate-800">${escapeHtml(r.waktu)}</span>
            <span class="block text-[10px] font-bold ${r.shift === 2 ? 'text-indigo-600' : 'text-sky-600'}">Shift ${r.shift}</span>
          </td>
          <td class="py-2 px-2.5 font-mono font-extrabold text-slate-900 whitespace-nowrap">${escapeHtml(r.noLambung)}</td>
          <td class="py-2 px-2.5 text-slate-700 whitespace-nowrap">${escapeHtml(r.typeUnit)}</td>
          <td class="py-2 px-2.5">
            <span class="font-bold text-slate-800">${clusterLabel}</span>
            <span class="block text-[10px] text-slate-400 truncate max-w-[140px]">${escapeHtml(r.lokasi)}</span>
          </td>
          <td class="py-2 px-2.5">
            <div class="flex items-center flex-wrap gap-1">
              <span class="font-mono font-bold text-teal-700">${escapeHtml(r.armada)}</span>
              ${r.assignRule ? `<span class="px-1.5 py-0.2 rounded text-[9px] font-bold ${r.assignRuleType === 'lt2541' ? 'bg-violet-100 text-violet-700' : (r.assignRuleType === 'digger' ? 'bg-amber-100 text-amber-800' : 'bg-sky-50 text-sky-700')}">${escapeHtml(r.assignRule)}</span>` : ''}
            </div>
            <span class="block text-[10px] text-slate-400 truncate max-w-[160px]">${escapeHtml(crewLabel)}</span>
          </td>
          <td class="py-2 px-2.5 text-center whitespace-nowrap">${statusBadge}</td>
        </tr>
      `;
    }).join('');
  }
  updateAcSchUploadFooter();
}

async function confirmUploadSchAirCleaner() {
  const meta = _getSchUploadMeta(_schUploadActiveCat);
  if (!isAdminOrPlanner()) {
    showToast(`Akses ditolak: Hanya Admin yang dapat mendaftarkan ${meta.label}.`, 'warning');
    return;
  }
  const chosen = _acSchUploadPreviewRows.filter(r => r.selected && !r.isDuplicate);
  if (chosen.length === 0) {
    showToast('Tidak ada unit terpilih untuk didaftarkan.', 'warning');
    return;
  }

  const btnConfirm = document.getElementById('btn-confirm-upload-sch-ac');
  if (btnConfirm) {
    btnConfirm.disabled = true;
    btnConfirm.textContent = `Mendaftarkan ${chosen.length} unit...`;
  }

  try {
    const isWtTarget = (meta.targetType === 'WT');
    let finalChosen = chosen;
    let skippedWeekDupCount = 0;
    if (meta.cat === 'non_coal') {
      const seenUnits = new Set();
      finalChosen = chosen.filter((row) => {
        const cleanU = String(row.noLambung || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
        if (!cleanU || seenUnits.has(cleanU)) {
          skippedWeekDupCount++;
          return false;
        }
        const conflict = findWashingNonCoalConflictInWeek(row.noLambung, row.tanggal);
        if (conflict) {
          skippedWeekDupCount++;
          return false;
        }
        seenUnits.add(cleanU);
        return true;
      });
      if (finalChosen.length === 0) {
        showToast('Semua unit terpilih sudah terdaftar di SCH Washing Non-Coal pada minggu yang sama.', 'warning', 6000);
        updateAcSchUploadFooter();
        return;
      }
    }
    const targetDate = finalChosen[0].tanggal;
    const batchRows = [];
    const newJobs = [];
    const nowIso = new Date().toISOString();

    finalChosen.forEach((row) => {
      const baseObj = {
        cat: meta.cat,
        targetType: meta.targetType,
        noLambung: row.noLambung,
        typeUnit: row.typeUnit,
        cluster: row.cluster,
        lokasi: row.lokasi,
        armada: row.armada,
        opt: row.opt,
        mp1: row.mp1,
        mp2: row.mp2,
        tanggal: row.tanggal,
        shift: row.shift,
        waktu: row.waktu,
        status: 'scheduled',
        isPending: false,
        jamStart: '',
        jamEnd: '',
        durasi: null,
        fotos: [],
        keterangan: ''
      };
      if (isWtTarget) {
        baseObj.wtUnit = row.armada;
        baseObj.washingRound = 1;
        baseObj.washing_round = 1;
      } else {
        baseObj.ltUnit = row.armada;
      }

      const newId = (typeof generateScheduleJobId === 'function')
        ? generateScheduleJobId(baseObj, row.tanggal, row.shift, isWtTarget ? 1 : undefined)
        : `${meta.idPrefix}-${row.tanggal.split('-').reverse().join('')}-${row.shift}-${row.noLambung.replace(/[^A-Z0-9]/g, '')}`;
      baseObj.id = newId;
      newJobs.push(baseObj);

      const batchRow = {
        id: String(newId),
        job_type: meta.jobType,
        cat: meta.cat,
        tanggal: row.tanggal,
        shift: parseInt(row.shift, 10) || 1,
        cluster: row.cluster,
        waktu_rencana: row.waktu,
        type_unit: row.typeUnit,
        no_lambung: row.noLambung,
        lokasi: row.lokasi,
        armada_unit: row.armada,
        opt_name: row.opt || '-',
        mp1: row.mp1 || '-',
        mp2: row.mp2 || '-',
        status: 'scheduled',
        is_pending: false,
        keterangan: '',
        updated_at: nowIso
      };
      if (isWtTarget) {
        batchRow.washing_round = 1;
      }
      batchRows.push(batchRow);
    });

    if (isWtTarget) {
      if (!state.watertruckState) state.watertruckState = { activeCategory: 'non_coal', jobs: [] };
      if (!Array.isArray(state.watertruckState.jobs)) state.watertruckState.jobs = [];
      newJobs.forEach((job) => {
        state.watertruckState.jobs.push(job);
        if (typeof registerJobToGlobalCache === 'function') registerJobToGlobalCache(job);
      });
    } else {
      if (!state.lubetruckState) state.lubetruckState = { activeCategory: meta.cat, jobs: [] };
      if (!Array.isArray(state.lubetruckState.jobs)) state.lubetruckState.jobs = [];
      newJobs.forEach((job) => {
        state.lubetruckState.jobs.push(job);
        if (typeof registerJobToGlobalCache === 'function') registerJobToGlobalCache(job);
      });
    }

    if (typeof saveDatabaseSync === 'function') saveDatabaseSync();

    const skipWeekNote = skippedWeekDupCount > 0 ? ` (${skippedWeekDupCount} dilewati karena sudah ada di minggu yang sama)` : '';
    // Kirim 1 BATCH UPSERT ke tabel fisik jobs_lt / jobs_wt (hemat Log Ingestion!)
    if (state.supabaseClient && typeof batchUpsertJobsToSupabase === 'function') {
      const { error } = await batchUpsertJobsToSupabase(batchRows);
      if (error) {
        console.warn(`[Upload ${meta.label} Supabase Warn]`, error);
        showToast(`${newJobs.length} unit ditambahkan lokal${skipWeekNote}, namun sinkron Supabase terkendala: ${error.message}`, 'warning');
      } else {
        showToast(`Berhasil mendaftarkan ${newJobs.length} unit ke ${meta.label} (${targetDate})!${skipWeekNote}`, skippedWeekDupCount > 0 ? 'warning' : 'success');
      }
    } else {
      showToast(`Berhasil mendaftarkan ${newJobs.length} unit ke ${meta.label} (${targetDate})!${skipWeekNote}`, skippedWeekDupCount > 0 ? 'warning' : 'success');
    }

    if (isWtTarget) {
      state.watertruckState.filterDate = targetDate;
      const wtDateInp = document.getElementById('wt-filter-date');
      if (wtDateInp) wtDateInp.value = targetDate;
    } else {
      state.lubetruckState.filterDate = targetDate;
      const ltDateInp = document.getElementById('lt-filter-date');
      if (ltDateInp) ltDateInp.value = targetDate;
    }

    closeUploadSchAirCleanerModal();
    if (typeof notifyDataChanged === 'function') notifyDataChanged('jobs_updated');
    if (isWtTarget) renderWtScheduleTable();
    else renderLtScheduleTable();
  } catch (err) {
    console.error('[confirmUploadSchAirCleaner Error]', err);
    showToast('Gagal mendaftarkan unit: ' + (err.message || err), 'error');
    updateAcSchUploadFooter();
  }
}
window.confirmUploadSchAirCleaner = confirmUploadSchAirCleaner;

// Mekanisme Jadwal Waktu Operasional (Preset & Dropdown Pilihan)
const SCHEDULED_TIME_PRESETS = {
  // 1. Washing Coal & ROM
  coal: {
    shift1: {
      round1: ['06:25 s/d 06:44', '08:00 s/d 09:00'],
      round2: ['11:55 s/d 12:10', '12:55 s/d 14:00', '16:00 s/d 16:12']
    },
    shift2: {
      round1: ['18:25 s/d 18:44', '20:00 s/d 21:00'],
      round2: ['00:55 s/d 01:10', '01:00 s/d 02:00', '00:55 s/d 14:00']
    }
  },
  rom: {
    shift1: {
      round1: ['06:25 s/d 06:44', '08:00 s/d 09:00'],
      round2: ['11:55 s/d 12:10', '12:55 s/d 14:00', '16:00 s/d 16:12']
    },
    shift2: {
      round1: ['18:25 s/d 18:44', '20:00 s/d 21:00'],
      round2: ['00:55 s/d 01:10', '01:00 s/d 02:00', '00:55 s/d 14:00']
    }
  },
  // 2. Washing Non Coal
  non_coal: {
    shift1: ['05:00 s/d 16:45'],
    shift2: ['17:00 s/d 04:45']
  },
  // 3. Greasing Small Track
  small: {
    shift1: ['05:00 s/d 16:45'],
    shift2: ['17:00 s/d 04:45']
  },
  // 4. Greasing Big Digger (Otomatis memakai opsi utama 12:00 s/d 13:00)
  digger: {
    shift1: ['12:00 s/d 13:00', '08:00 s/d 09:00', '16:00 s/d 16:12'],
    shift2: ['20:00 s/d 21:00', '00:00 s/d 01:00'],
    all: ['12:00 s/d 13:00', '08:00 s/d 09:00', '16:00 s/d 16:12', '20:00 s/d 21:00', '00:00 s/d 01:00']
  },
  // 5. Air Cleaner
  aircleaner: {
    shift1: ['08:00 s/d 09:00', '12:00 s/d 13:00', '16:00 s/d 16:12'],
    shift2: ['20:00 s/d 21:00', '00:00 s/d 01:00'],
    all: ['08:00 s/d 09:00', '12:00 s/d 13:00', '16:00 s/d 16:12', '20:00 s/d 21:00', '00:00 s/d 01:00']
  },
  // 6. Top Up Oil
  topup: {
    shift1: ['08:00 s/d 09:00', '12:00 s/d 13:00', '16:00 s/d 16:12'],
    shift2: ['20:00 s/d 21:00', '00:00 s/d 01:00'],
    all: ['08:00 s/d 09:00', '12:00 s/d 13:00', '16:00 s/d 16:12', '20:00 s/d 21:00', '00:00 s/d 01:00']
  }
};
window.SCHEDULED_TIME_PRESETS = SCHEDULED_TIME_PRESETS;

function getScheduledTimeOptions(cat, shift = 1, round = 1) {
  const sKey = parseInt(shift, 10) === 2 ? 'shift2' : 'shift1';
  const rKey = parseInt(round, 10) === 2 ? 'round2' : 'round1';
  const cleanCat = String(cat || 'small').toLowerCase().trim();

  if (cleanCat === 'coal' || cleanCat === 'rom') {
    const roundTimes = SCHEDULED_TIME_PRESETS[cleanCat]?.[sKey]?.[rKey] || [];
    const otherRKey = (rKey === 'round1') ? 'round2' : 'round1';
    const otherTimes = SCHEDULED_TIME_PRESETS[cleanCat]?.[sKey]?.[otherRKey] || [];
    return {
      primary: roundTimes,
      secondary: otherTimes,
      all: [...new Set([...roundTimes, ...otherTimes])]
    };
  }

  if (cleanCat === 'non_coal' || cleanCat === 'small') {
    const times = SCHEDULED_TIME_PRESETS[cleanCat]?.[sKey] || [];
    const otherTimes = SCHEDULED_TIME_PRESETS[cleanCat]?.[sKey === 'shift1' ? 'shift2' : 'shift1'] || [];
    return {
      primary: times,
      secondary: otherTimes,
      all: [...new Set([...times, ...otherTimes])]
    };
  }

  if (cleanCat === 'digger' || cleanCat === 'aircleaner' || cleanCat === 'topup') {
    const times = SCHEDULED_TIME_PRESETS[cleanCat]?.[sKey] || [];
    const allTimes = SCHEDULED_TIME_PRESETS[cleanCat]?.all || [];
    return {
      primary: times,
      secondary: allTimes.filter(t => !times.includes(t)),
      all: allTimes
    };
  }

  return {
    primary: ['07:00 s/d 07:15', '08:00 s/d 09:00', '12:00 s/d 13:00'],
    secondary: [],
    all: ['07:00 s/d 07:15', '08:00 s/d 09:00', '12:00 s/d 13:00']
  };
}
window.getScheduledTimeOptions = getScheduledTimeOptions;

/**
 * Scan angka depan waktu untuk mendeteksi siklus Shift 1 atau Shift 2
 * Contoh:
 * - '12:00 s/d 13:00' -> angka depan 12 -> Shift 1
 * - '08:00 s/d 09:00' -> angka depan 08 -> Shift 1
 * - '16:00 s/d 16:12' -> angka depan 16 -> Shift 1
 * - '20:00 s/d 21:00' -> angka depan 20 -> Shift 2
 * - '00:00 s/d 01:00' -> angka depan 00 -> Shift 2
 */
function detectShiftFromTimeString(timeStr) {
  if (!timeStr || typeof timeStr !== 'string') return null;
  const match = timeStr.trim().match(/^(\d{1,2})/);
  if (!match) return null;
  const hour = parseInt(match[1], 10);
  if (isNaN(hour)) return null;
  // Shift 1: Jam 05.00 - 16.59 (angka depan 05 s/d 16)
  // Shift 2: Jam 17.00 - 04.59 (angka depan 17 s/d 23 atau 00 s/d 04)
  return (hour >= 5 && hour < 17) ? 1 : 2;
}
window.detectShiftFromTimeString = detectShiftFromTimeString;

/**
 * Sinkronkan shift pada sistem dan otomatis perbarui personil armada sesuai waktu yang ditentukan
 */
function syncShiftAndPersonnelFromWaktu(timeVal) {
  const detectedShift = detectShiftFromTimeString(timeVal);
  if (!detectedShift) return;

  const shiftInp = document.getElementById('add-job-shift');
  if (shiftInp) shiftInp.value = detectedShift;

  // Update subtitle modal agar menampilkan shift yang sesuai (Shift 1 / Shift 2)
  const subtitleEl = document.getElementById('add-job-modal-subtitle');
  if (subtitleEl) {
    const clusterInp = document.getElementById('add-job-cluster');
    const targetTypeInp = document.getElementById('add-job-target-type');
    const washingRoundInp = document.getElementById('add-job-washing-round');
    const effectiveCluster = clusterInp ? clusterInp.value : '';
    const isWt = (targetTypeInp?.value === 'WT');
    const washingRound = washingRoundInp ? washingRoundInp.value : 1;
    const isRomCl = effectiveCluster && (typeof getParentCluster === 'function' ? getParentCluster(effectiveCluster) === 'ROM' : effectiveCluster.toUpperCase() === 'ROM');
    const effectiveClusterLabel = isRomCl ? 'ROM Area' : (effectiveCluster ? 'KGU ' + effectiveCluster : 'Semua Cluster');
    subtitleEl.textContent = `Shift ${detectedShift}   ${effectiveClusterLabel}${isWt ? `   Washing Ke ${washingRound}` : ''}`;
  }

  // Otomatis perbarui personil armada (OPT, MP1, MP2) mengikuti shift dari waktu yang dipilih
  const curArmada = document.getElementById('add-job-lt')?.value || document.getElementById('add-job-armada-search')?.value || '';
  if (curArmada && typeof handleArmadaSelectChange === 'function') {
    handleArmadaSelectChange(curArmada);
  }
}
window.syncShiftAndPersonnelFromWaktu = syncShiftAndPersonnelFromWaktu;

function updateAddJobTimePresets(cat, shift, round) {
  const waktuInp = document.getElementById('add-job-waktu');
  const datalist = document.getElementById('add-job-waktu-list');
  const select = document.getElementById('add-job-waktu-select');

  const s = parseInt(shift || document.getElementById('add-job-shift')?.value || '1', 10);
  const r = parseInt(round || document.getElementById('add-job-washing-round')?.value || '1', 10);
  const c = String(cat || document.getElementById('add-job-cat')?.value || 'small').toLowerCase().trim();

  const options = getScheduledTimeOptions(c, s, r);

  // 1. Datalist untuk autocomplete input teks
  if (datalist) {
    datalist.innerHTML = options.all.map(t => `<option value="${t}"></option>`).join('');
  }

  // 2. Select dropdown untuk pilihan langsung
  if (select) {
    let html = '<option value="">-- Pilih Jam Terjadwal --</option>';
    if (options.primary.length > 0) {
      let primaryLabel = `Jam Terjadwal (Shift ${s})`;
      if (c === 'coal' || c === 'rom') {
        primaryLabel = `Jam Washing Ke ${r} (Shift ${s})`;
      }
      html += `<optgroup label="${primaryLabel}">`;
      options.primary.forEach(t => {
        html += `<option value="${t}">${t}</option>`;
      });
      html += '</optgroup>';
    }
    if (options.secondary.length > 0) {
      let secLabel = 'Opsi Jam Lainnya';
      if (c === 'coal' || c === 'rom') {
        secLabel = `Jam Washing Ke ${r === 1 ? 2 : 1} (Shift ${s})`;
      } else if (c === 'small' || c === 'non_coal') {
        secLabel = `Jam Shift ${s === 1 ? 2 : 1}`;
      }
      html += `<optgroup label="${secLabel}">`;
      options.secondary.forEach(t => {
        html += `<option value="${t}">${t}</option>`;
      });
      html += '</optgroup>';
    }
    select.innerHTML = html;
    select.value = waktuInp?.value || '';
  }

  // Prefill default jika input waktu masih kosong
  if (waktuInp && !waktuInp.value && options.primary.length > 0) {
    waktuInp.value = options.primary[0];
    if (select) select.value = options.primary[0];
    updateAddJobTimePillsHighlight(options.primary[0]);
    syncShiftAndPersonnelFromWaktu(options.primary[0]);
  }
  if (waktuInp && options.primary.length > 0) {
    waktuInp.placeholder = `Contoh: ${options.primary[0]}`;
  }
}
window.updateAddJobTimePresets = updateAddJobTimePresets;

function handlePredefinedWaktuSelect(val) {
  if (!val) return;
  const waktuInp = document.getElementById('add-job-waktu');
  if (waktuInp) waktuInp.value = val;
  updateAddJobTimePillsHighlight(val);
  syncShiftAndPersonnelFromWaktu(val);
}
window.handlePredefinedWaktuSelect = handlePredefinedWaktuSelect;

function handleWaktuInputChanged(val) {
  updateAddJobTimePillsHighlight(val);
  syncShiftAndPersonnelFromWaktu(val);
}
window.handleWaktuInputChanged = handleWaktuInputChanged;

function updateAddJobTimePillsHighlight(val) {
  const clean = (val || '').trim();
  const select = document.getElementById('add-job-waktu-select');
  if (select) {
    const hasOpt = Array.from(select.options).some(o => o.value === clean);
    select.value = hasOpt ? clean : '';
  }
}
window.updateAddJobTimePillsHighlight = updateAddJobTimePillsHighlight;

function updateEditJobTimePresets(cat, shift = 1, round = 1) {
  const waktuEl = document.getElementById('edit-waktu');
  const datalist = document.getElementById('edit-waktu-list');
  const select = document.getElementById('edit-waktu-select');

  const options = getScheduledTimeOptions(cat, shift, round);

  if (datalist) {
    datalist.innerHTML = options.all.map(t => `<option value="${t}"></option>`).join('');
  }

  if (select) {
    let html = '<option value="">-- Pilih Jam Terjadwal --</option>';
    if (options.primary.length > 0) {
      html += `<optgroup label="Jam Rekomendasi (Shift ${shift})">`;
      options.primary.forEach(t => {
        html += `<option value="${t}">${t}</option>`;
      });
      html += '</optgroup>';
    }
    if (options.secondary.length > 0) {
      html += '<optgroup label="Opsi Jam Lainnya">';
      options.secondary.forEach(t => {
        html += `<option value="${t}">${t}</option>`;
      });
      html += '</optgroup>';
    }
    select.innerHTML = html;
    select.value = waktuEl?.value || '';
  }
}
window.updateEditJobTimePresets = updateEditJobTimePresets;

function handleEditJobWaktuSelect(val) {
  if (!val) return;
  const waktuEl = document.getElementById('edit-waktu');
  if (waktuEl) waktuEl.value = val;
  updateEditJobTimePillsHighlight(val);
}
window.handleEditJobWaktuSelect = handleEditJobWaktuSelect;

function updateEditJobTimePillsHighlight(val) {
  const clean = (val || '').trim();
  const select = document.getElementById('edit-waktu-select');
  if (select) {
    const hasOpt = Array.from(select.options).some(o => o.value === clean);
    select.value = hasOpt ? clean : '';
  }
}
window.updateEditJobTimePillsHighlight = updateEditJobTimePillsHighlight;

function handleCatChangeInAddModal(val) {
  const isWashingCat = ['coal', 'rom', 'non_coal'].includes(val);
  const targetTypeInp = document.getElementById('add-job-target-type');
  if (targetTypeInp) {
    targetTypeInp.value = isWashingCat ? 'WT' : 'LT';
  }
  const armadaLabelEl = document.getElementById('add-job-armada-label');
  if (armadaLabelEl) {
    armadaLabelEl.textContent = isWashingCat ? 'No WT Bertugas' : 'No LT Bertugas';
  }

  const patternContainer = document.getElementById('add-job-pattern-container');

  // Tampilkan pilihan pola 3 hari jika kategori Big Digger dan update siklus otomatis
  if (patternContainer) {
    const isAdmin = isAdminOrPlanner();
    if (val === 'digger' && isAdmin) {
      patternContainer.classList.remove('hidden');
      const dVal = document.getElementById('add-job-tanggal')?.value;
      if (typeof updateDiggerCycleInAddModal === 'function') {
        updateDiggerCycleInAddModal(dVal);
      }
    } else {
      patternContainer.classList.add('hidden');
    }
  }

  // Atur visibilitas Auto-Generate 1 Bulan: hilangkan untuk Top Up Oil & Air Cleaner (pengisian manual per tanggal)
  const monthContainer = document.getElementById('add-job-generate-month-container');
  const chkMonth = document.getElementById('add-job-generate-month');
  const isAdmin = isAdminOrPlanner();
  const normCatVal = String(val || '').toLowerCase().trim();
  const isTopUp = (normCatVal === 'topup' || normCatVal === 'top up oil' || normCatVal === 'topup_oil');
  const isAirCleaner = (normCatVal === 'aircleaner' || normCatVal === 'air_cleaner' || normCatVal === 'air cleaner');
  const isManualSingleDate = isTopUp || isAirCleaner;

  if (monthContainer) {
    if (isAdmin && !isManualSingleDate) {
      monthContainer.classList.remove('hidden');
      if (chkMonth) chkMonth.checked = true;
    } else {
      monthContainer.classList.add('hidden');
      if (chkMonth) chkMonth.checked = false;
    }
  }

  // Update preset jam secara otomatis sesuai kategori yang dipilih
  if (typeof updateAddJobTimePresets === 'function') {
    const shift = document.getElementById('add-job-shift')?.value || 1;
    const round = document.getElementById('add-job-washing-round')?.value || 1;
    updateAddJobTimePresets(val, shift, round);
  }
  if (val === 'digger') {
    const waktuInp = document.getElementById('add-job-waktu');
    if (waktuInp) waktuInp.value = '12:00 s/d 13:00';
    const waktuSelect = document.getElementById('add-job-waktu-select');
    if (waktuSelect) waktuSelect.value = '12:00 s/d 13:00';
    if (typeof syncShiftAndPersonnelFromWaktu === 'function') {
      syncShiftAndPersonnelFromWaktu('12:00 s/d 13:00');
    }
  }

  // Selalu sinkronkan cluster untuk Washing ROM agar tidak ter-default ke Selatan
  const clusterInp = document.getElementById('add-job-cluster');
  const currentShift = parseInt(document.getElementById('add-job-shift')?.value || '1', 10);
  const currentRound = document.getElementById('add-job-washing-round')?.value || '1';
  let currentCluster = clusterInp?.value || 'Selatan';
  if (val === 'rom') {
    currentCluster = 'ROM';
    if (clusterInp) clusterInp.value = 'ROM';
  } else if (typeof getParentCluster === 'function' ? getParentCluster(currentCluster) === 'ROM' : String(currentCluster).toUpperCase().trim() === 'ROM') {
    const curLambung = (document.getElementById('add-job-no-unit')?.value || '').trim().toUpperCase();
    const unitMaster = curLambung ? (state.masterUnits || []).find(item => (item.lambung || '').toUpperCase() === curLambung) : null;
    const unitCluster = (unitMaster?.cluster && (typeof getParentCluster !== 'function' || getParentCluster(unitMaster.cluster) !== 'ROM')) ? unitMaster.cluster : '';
    const filterCl = isWashingCat ? state.watertruckState?.filterCluster : state.lubetruckState?.filterCluster;
    const fallbackCl = (filterCl && filterCl !== 'ALL' && (typeof getParentCluster !== 'function' || getParentCluster(filterCl) !== 'ROM')) ? filterCl : 'Selatan';
    currentCluster = unitCluster || fallbackCl;
    if (clusterInp) clusterInp.value = currentCluster;
  }
  const subEl = document.getElementById('add-job-modal-subtitle');
  if (subEl) {
    const isRomCl = (typeof getParentCluster === 'function' ? getParentCluster(currentCluster) === 'ROM' : String(currentCluster).toUpperCase().trim() === 'ROM');
    const clLabel = isRomCl ? 'ROM Area' : (currentCluster ? 'KGU ' + currentCluster : 'Semua Cluster');
    subEl.textContent = `Shift ${currentShift}   ${clLabel}${isWashingCat ? `   Washing Ke ${currentRound}` : ''}`;
  }

  // Selalu refresh armada sesuai kategori (WT untuk washing, LT untuk lubetruck)
  if (typeof populateAddJobArmadaOptions === 'function') {
    populateAddJobArmadaOptions(isWashingCat ? 'WT' : 'LT', currentCluster, currentShift);
  }

  // Khusus SCH Air Cleaner: Tampilkan atau sembunyikan info status pergantian & sisa kuota cleaning (Foto 1)
  if (typeof renderAddJobAirCleanerInfo === 'function') {
    renderAddJobAirCleanerInfo(document.getElementById('add-job-no-unit')?.value || '');
  }
}
window.handleCatChangeInAddModal = handleCatChangeInAddModal;

function triggerAutoFillForAddJob(val) {
  if (!val) return;
  const clean = val.trim().toUpperCase();
  const u = (state.masterUnits || []).find(item => (item.lambung || '').toUpperCase() === clean);
  const typeInp = document.getElementById('add-job-type');
  const lokasiInp = document.getElementById('add-job-lokasi');
  const clusterSel = document.getElementById('add-job-cluster');

  if (typeInp) {
    typeInp.value = u ? u.type : getUnitTypeFromMaster(clean, 'Unit');
  }
  // Otomatis terisi Lokasi Pit dari Master Populasi Unit jika belum diubah manual (Foto 3)
  if (u) {
    if (lokasiInp && (!lokasiInp.value || lokasiInp.value.trim() === '') && u.lokasi && u.lokasi !== '-') {
      lokasiInp.value = u.lokasi;
    }
    const catVal = (document.getElementById('add-job-cat')?.value || '').toLowerCase().trim();
    if (clusterSel && (catVal === 'rom' || u.cluster)) {
      const resolvedCluster = (catVal === 'rom') ? 'ROM' : u.cluster;
      clusterSel.value = resolvedCluster;
      const subEl = document.getElementById('add-job-modal-subtitle');
      const sVal = document.getElementById('add-job-shift')?.value || '1';
      const rVal = document.getElementById('add-job-washing-round')?.value || '1';
      const tTypeInp = (document.getElementById('add-job-target-type')?.value || '').toUpperCase();
      const curTargetType = (tTypeInp === 'WT' || ['coal', 'rom', 'non_coal'].includes(catVal)) ? 'WT' : 'LT';
      const isRomCl = (typeof getParentCluster === 'function' ? getParentCluster(resolvedCluster) === 'ROM' : String(resolvedCluster).toUpperCase().trim() === 'ROM');
      const clLabel = isRomCl ? 'ROM Area' : ('KGU ' + resolvedCluster);
      if (subEl) {
        subEl.textContent = 'Shift ' + sVal + '   ' + clLabel + (curTargetType === 'WT' ? ('   Washing Ke ' + rVal) : '');
      }
      if (typeof populateAddJobArmadaOptions === 'function') {
        populateAddJobArmadaOptions(curTargetType, resolvedCluster, parseInt(sVal, 10));
      }
    }
  }

  // Khusus SCH Air Cleaner: Perbarui info status pergantian & sisa kuota cleaning saat unit diketik manual
  if (typeof renderAddJobAirCleanerInfo === 'function') {
    renderAddJobAirCleanerInfo(clean);
  }
}
window.triggerAutoFillForAddJob = triggerAutoFillForAddJob;

function toggleUnitSearchDropdown(e) {
  if (e && e.stopPropagation) e.stopPropagation();
  const el = document.getElementById('add-job-unit-menu');
  if (el) {
    const isOpening = el.classList.contains('hidden');
    el.classList.toggle('hidden');
    const arrow = document.getElementById('add-job-unit-arrow');
    if (arrow) arrow.classList.toggle('rotate-180', isOpening);
    if (isOpening) {
      const searchInp = document.getElementById('add-job-unit-search');
      if (searchInp) {
        searchInp.value = '';
        searchInp.focus();
      }
      renderAddJobUnitOptions('');
      // Jika data unit di memori masih belum lengkap (<= 25 unit), muat langsung dari Supabase
      if (!state._unitsLoadedFromSupabase && state.supabaseClient) {
        loadUnitsFromSupabase(false, false).then(() => {
          const cur = (document.getElementById('add-job-unit-search')?.value || '').toLowerCase().trim();
          renderAddJobUnitOptions(cur);
          if (typeof populateOrderUnitsDatalist === 'function') populateOrderUnitsDatalist();
        });
      }
    }
  }
}
window.toggleUnitSearchDropdown = toggleUnitSearchDropdown;

function filterAddJobUnitOptions() {
  const search = (document.getElementById('add-job-unit-search')?.value || '').toLowerCase().trim();
  renderAddJobUnitOptions(search);
}
window.filterAddJobUnitOptions = filterAddJobUnitOptions;

function renderAddJobUnitOptions(filter = '') {
  const container = document.getElementById('add-job-unit-options-list');
  if (!container) return;

  // Ambil seluruh populasi unit komprehensif dari data master & jadwal aktif
  const units = (typeof getAllMasterUnitsComprehensive === 'function')
    ? getAllMasterUnitsComprehensive()
    : (state.masterUnits || []);

  // Urutkan secara alfabetis A-Z natural
  units.sort((a, b) => (a.lambung || '').localeCompare(b.lambung || '', undefined, { numeric: true, sensitivity: 'base' }));

  const kw = String(filter || '').toLowerCase().trim();
  const filtered = kw
    ? units.filter(u => {
      const lb = String(u.lambung || '').toLowerCase();
      const tp = String(u.type || '').toLowerCase();
      const loc = String(u.lokasi || '').toLowerCase();
      const cl = String(u.cluster || '').toLowerCase();
      return lb.includes(kw) || tp.includes(kw) || loc.includes(kw) || cl.includes(kw);
    })
    : units;

  const displayLimit = kw ? 300 : 120;
  const sliced = filtered.slice(0, displayLimit);

  let headerHtml = '';
  if (!kw) {
    headerHtml = `<div class="px-2.5 py-1.5 bg-slate-50 text-[10px] text-slate-500 font-bold rounded-lg mb-1 flex items-center justify-between border border-slate-100">
      <span>Total Populasi: ${units.length} Unit</span>
      <span class="text-[9px] text-brand-600 font-semibold">Ketik cari cepat</span>
    </div>`;
  } else {
    headerHtml = `<div class="px-2.5 py-1.5 bg-brand-50 text-[10px] text-brand-800 font-bold rounded-lg mb-1 flex items-center justify-between border border-brand-100">
      <span>Ditemukan: ${filtered.length} Unit</span>
      <span class="text-[9px] text-slate-400">Total Database: ${units.length}</span>
    </div>`;
  }

  const rowsHtml = sliced.map(u => `
    <div onclick="selectAddJobUnit('${escapeHtml(u.lambung)}', '${escapeHtml(u.type || '')}')" class="p-2 rounded-xl hover:bg-brand-50 hover:border-brand-300 border border-transparent flex items-center justify-between cursor-pointer transition group">
      <div>
        <span class="font-bold font-mono text-slate-800 group-hover:text-brand-900">${escapeHtml(u.lambung)}</span>
        ${u.cluster ? `<span class="ml-1.5 text-[9px] font-semibold text-slate-400">(${escapeHtml(u.cluster)})</span>` : ''}
      </div>
      <div class="text-right">
        <span class="text-[10px] text-slate-500 font-semibold group-hover:text-brand-700">${escapeHtml(u.type || '')}</span>
        ${u.lokasi ? `<span class="block text-[8px] text-slate-400 font-medium">${escapeHtml(u.lokasi)}</span>` : ''}
      </div>
    </div>
  `).join('');

  if (filtered.length === 0) {
    container.innerHTML = headerHtml + '<div class="py-4 text-center text-slate-400 text-xs italic">Unit tidak ditemukan di database master</div>';
  } else {
    container.innerHTML = headerHtml + rowsHtml;
  }
}
window.renderAddJobUnitOptions = renderAddJobUnitOptions;

function selectAddJobUnit(lambung, type) {
  const noUnitInp = document.getElementById('add-job-no-unit');
  const trigText = document.getElementById('add-job-unit-trigger-text');
  const typeInp = document.getElementById('add-job-type');
  const lokasiInp = document.getElementById('add-job-lokasi');
  const clusterSel = document.getElementById('add-job-cluster');

  if (noUnitInp) noUnitInp.value = lambung;
  if (trigText) {
    trigText.textContent = `${lambung} (${type || 'Unit'})`;
    trigText.className = 'truncate font-bold font-mono text-slate-900';
  }
  if (typeInp) typeInp.value = type || '';

  // Tutup menu dropdown unit setelah user memilih unit
  const unitMenuEl = document.getElementById('add-job-unit-menu');
  if (unitMenuEl) unitMenuEl.classList.add('hidden');

  // Otomatis terisi Lokasi Pit & Cluster dari Data Master Populasi Unit (sesuai Foto 3, tapi tetap bisa diedit manual)
  const cleanLambung = (lambung || '').trim().toUpperCase();
  const allUnits = (typeof getAllMasterUnitsComprehensive === 'function') ? getAllMasterUnitsComprehensive() : (state.masterUnits || []);
  const u = allUnits.find(item => (item.lambung || '').toUpperCase() === cleanLambung);
  if (u) {
    if (lokasiInp && u.lokasi && u.lokasi !== '-') {
      lokasiInp.value = u.lokasi;
    }
    const catVal = (document.getElementById('add-job-cat')?.value || '').toLowerCase().trim();
    if (clusterSel && (catVal === 'rom' || u.cluster)) {
      const resolvedCluster = (catVal === 'rom') ? 'ROM' : u.cluster;
      clusterSel.value = resolvedCluster;
      const subEl = document.getElementById('add-job-modal-subtitle');
      const sVal = document.getElementById('add-job-shift')?.value || '1';
      const rVal = document.getElementById('add-job-washing-round')?.value || '1';
      const tTypeInp = (document.getElementById('add-job-target-type')?.value || '').toUpperCase();
      const curTargetType = (tTypeInp === 'WT' || ['coal', 'rom', 'non_coal'].includes(catVal)) ? 'WT' : 'LT';
      const isRomCl = (typeof getParentCluster === 'function' ? getParentCluster(resolvedCluster) === 'ROM' : String(resolvedCluster).toUpperCase().trim() === 'ROM');
      const clLabel = isRomCl ? 'ROM Area' : ('KGU ' + resolvedCluster);
      if (subEl) {
        subEl.textContent = 'Shift ' + sVal + '   ' + clLabel + (curTargetType === 'WT' ? ('   Washing Ke ' + rVal) : '');
      }
      if (typeof populateAddJobArmadaOptions === 'function') {
        populateAddJobArmadaOptions(curTargetType, resolvedCluster, parseInt(sVal, 10));
      }
    }
  }

  const menu = document.getElementById('add-job-unit-menu');
  if (menu) menu.classList.add('hidden');

  // Khusus SCH Air Cleaner: Perbarui info status pergantian & sisa kuota cleaning saat unit dipilih dari dropdown
  if (typeof renderAddJobAirCleanerInfo === 'function') {
    renderAddJobAirCleanerInfo(cleanLambung);
  }
}
window.selectAddJobUnit = selectAddJobUnit;

function handleSaveNewJob(e) {
  if (e && e.preventDefault) e.preventDefault();
  if (typeof isAdminOrPlanner === 'function' && !isAdminOrPlanner()) {
    showToast('Akses ditolak: Hanya Admin/Planner yang dapat menambah jadwal.', 'warning');
    return;
  }

  const waktuInpVal = document.getElementById('add-job-waktu')?.value?.trim();
  const detectedShift = (typeof detectShiftFromTimeString === 'function') ? detectShiftFromTimeString(waktuInpVal) : null;
  const shift = detectedShift || parseInt(document.getElementById('add-job-shift')?.value || '1', 10);
  const rawCluster = document.getElementById('add-job-cluster')?.value || 'Selatan';
  const targetTypeInp = (document.getElementById('add-job-target-type')?.value || '').toUpperCase();
  const rawCat = document.getElementById('add-job-cat')?.value || '';
  const isWtJob = (targetTypeInp === 'WT' || ['coal', 'rom', 'non_coal'].includes(rawCat.toLowerCase()));
  const targetType = isWtJob ? 'WT' : 'LT';
  const cat = rawCat || (isWtJob ? 'non_coal' : 'small');
  const cluster = (isWtJob && String(cat).toLowerCase().trim() === 'rom') ? 'ROM' : rawCluster;
  const waktu = waktuInpVal || '-';
  const noLambung = document.getElementById('add-job-no-unit')?.value?.trim().toUpperCase();
  const lokasi = document.getElementById('add-job-lokasi')?.value?.trim().toUpperCase();
  const ltUnit = document.getElementById('add-job-lt')?.value || '-';
  const opt = document.getElementById('add-job-opt')?.value?.trim() || '-';
  const mp1 = document.getElementById('add-job-mp1')?.value?.trim() || '-';
  const mp2 = document.getElementById('add-job-mp2')?.value?.trim() || '-';
  const keterangan = document.getElementById('add-job-keterangan')?.value?.trim() || '';
  const typeUnit = document.getElementById('add-job-type')?.value || getUnitTypeFromMaster(noLambung, 'Unit');
  const washingRound = parseInt(document.getElementById('add-job-washing-round')?.value || '1', 10);
  const isAdmin = isAdminOrPlanner();
  const normCatForGen = String(cat || '').toLowerCase().trim();
  const isTopUp = (normCatForGen === 'topup' || normCatForGen === 'top up oil' || normCatForGen === 'topup_oil');
  const isAirCleaner = (normCatForGen === 'aircleaner' || normCatForGen === 'air_cleaner' || normCatForGen === 'air cleaner');
  const shouldGenerateMonth = isAdmin && !isTopUp && !isAirCleaner && (document.getElementById('add-job-generate-month')?.checked !== false);
  const selectedPattern = document.getElementById('add-job-pattern')?.value || 'AUTO';

  if (!noLambung || !lokasi) {
    showToast('Nomor lambung dan lokasi pit wajib diisi!', 'warning');
    return;
  }

  const isWt = (targetType === 'WT');
  const today = getEffectiveTodayString();
  const rawTargetDate = document.getElementById('add-job-tanggal')?.value;
  const activeFilterDate = isWt ? state.watertruckState?.filterDate : state.lubetruckState?.filterDate;
  const targetDate = rawTargetDate || activeFilterDate || today;

  // Siklus Big Digger otomatis terhitung jika masih default AUTO
  let finalPattern = selectedPattern;
  if (cat === 'digger' && (selectedPattern === 'AUTO' || !selectedPattern)) {
    const cInfo = (typeof getDiggerCycleFromDate === 'function') ? getDiggerCycleFromDate(targetDate) : { pattern: 'POLA_C' };
    finalPattern = cInfo.pattern;
  }

  const baseJob = {
    shift,
    tanggal: targetDate,
    tanggalRealisasi: targetDate,
    cluster,
    cat,
    waktu,
    noLambung,
    typeUnit,
    lokasi,
    ltUnit,
    armada: ltUnit,
    opt,
    mp1,
    mp2,
    status: 'scheduled',
    keterangan,
    isPending: false,
    pattern: finalPattern,
    targetType: isWt ? 'WT' : 'LT',
    jamStart: '',
    jamEnd: '',
    fotos: []
  };

  if (isWt) {
    baseJob.washingRound = washingRound;
    baseJob.adaOperator = 'Ya';
    baseJob.unitTurun = 'Ya';
    baseJob.unitSwing = 'Ya';
  }

  // Pastikan unit produksi otomatis terdaftar & sinkron ke Supabase master_units jika belum ada
  if (typeof registerOrUpdateMasterUnit === 'function' && noLambung) {
    const existingMaster = (state.masterUnits || []).find(item => (item.lambung || '').toUpperCase() === noLambung);
    registerOrUpdateMasterUnit({
      lambung: noLambung,
      type: typeUnit,
      // Pertahankan cluster permanen unit di master saat dijadwalkan sementara ke Washing ROM
      cluster: (String(cat).toLowerCase().trim() === 'rom' && existingMaster && existingMaster.cluster) ? existingMaster.cluster : cluster,
      lokasi: lokasi,
      // Pertahankan kategori unit yang sudah terdaftar di master; jangan menimpa dengan kategori jadwal harian
      kategori: existingMaster ? existingMaster.kategori : (isWt ? ((cat === 'coal' || cat === 'rom') ? 'coal' : 'non_coal') : 'coal')
    });
  }

  // 1. Auto-Generate Jadwal 1 Bulan Penuh jika toggle aktif
  const isNonCoalAdd = isWt && ['non_coal', 'noncoal', 'wnc'].includes(normCatForGen);
  if (shouldGenerateMonth && typeof generateMonthlySchedule === 'function') {
    const monthKey = targetDate.slice(0, 7);
    const monthlyJobs = generateMonthlySchedule(baseJob, monthKey, state.masterUnits);

    if (monthlyJobs.length > 0) {
      const targetArray = isWt ? state.watertruckState.jobs : state.lubetruckState.jobs;
      const normCatForConflict = (cVal) => {
        const c = String(cVal || '').toLowerCase().trim();
        if (c === 'air_cleaner' || c === 'cac') return 'aircleaner';
        if (c === 'topup_oil' || c === 'top_up' || c === 'top up oil' || c === 'tuo') return 'topup';
        if (c === 'noncoal' || c === 'wnc') return 'non_coal';
        return c;
      };
      const newCatNorm = normCatForConflict(baseJob.cat);
      // Filter out existing job with same id to prevent duplicate / cross-category overwrite
      const existingIds = new Set(targetArray.map(j => j.id));
      let addedOrUpdatedCount = 0;
      let skippedCrossCatCount = 0;
      const skippedCrossCatIds = new Set();
      let skippedWeeklyDupCount = 0;
      const skippedWeeklyDupIds = new Set();
      const skippedWeeklyDupDates = [];
      monthlyJobs.forEach(nj => {
        if (typeof isJobAlreadyClosedInHistory === 'function' && isJobAlreadyClosedInHistory(nj, state.jobHistory)) {
          return; // Jangan buat ulang job untuk tanggal yang sudah berstatus selesai di Riwayat
        }
        if (isNonCoalAdd && typeof findWashingNonCoalConflictInWeek === 'function') {
          const weekConflict = findWashingNonCoalConflictInWeek(nj.noLambung, nj.tanggal, { excludeId: nj.id });
          if (weekConflict && !weekConflict.isSameDay) {
            skippedWeeklyDupCount++;
            skippedWeeklyDupIds.add(String(nj.id));
            skippedWeeklyDupDates.push(formatWncShortDate(weekConflict.date, true));
            return; // Cegah double SCH Washing Non-Coal di hari lain pada Mining Week yang sama
          }
        }
        const existingCached = existingIds.has(nj.id)
          ? targetArray.find(item => item.id === nj.id)
          : window.globalDataCache?.jobs?.get(String(nj.id));
        if (existingCached) {
          const s = String(existingCached?.status || '').toLowerCase();
          const isRealDone = ['ach', 'achieved', 'done', 'service'].includes(s);
          if (isRealDone) {
            return; // JANGAN timpa job yang sudah selesai/dikerjakan di lapangan
          }
          const exCatNorm = normCatForConflict(existingCached?.cat);
          if (exCatNorm && newCatNorm && exCatNorm !== newCatNorm) {
            // PROTEKSI ANTI-TIMPA LINTAS KATEGORI (Coal vs ROM / Small vs Big Digger)
            skippedCrossCatCount++;
            skippedCrossCatIds.add(String(nj.id));
            return;
          }
        }
        if (typeof registerJobToGlobalCache === 'function') {
          registerJobToGlobalCache(nj);
        }
        if (existingIds.has(nj.id)) {
          const idx = targetArray.findIndex(item => item.id === nj.id);
          if (idx !== -1) {
            // Jika sebelumnya berstatus non_ach (false auto-close) atau scheduled, pulihkan ke scheduled baru
            targetArray[idx] = nj;
            addedOrUpdatedCount++;
          }
        } else {
          targetArray.push(nj);
          existingIds.add(nj.id);
          addedOrUpdatedCount++;
        }
      });

      if (typeof syncGlobalCacheToState === 'function') syncGlobalCacheToState();
      if (typeof safeSaveTrimmedJobsToStorage === 'function') safeSaveTrimmedJobsToStorage();
      saveDatabaseSync();

      // Kirim batch sekaligus ke Supabase (1 request atomic) agar tidak gagal/drop di perangkat lain
      if (state.supabaseClient && monthlyJobs.length > 0) {
        const batchRows = [];
        monthlyJobs.forEach(job => {
          const targetId = String(job.id);
          if (skippedCrossCatIds.has(targetId) || skippedWeeklyDupIds.has(targetId)) {
            return; // Jangan timpa jadwal kategori lain atau buat double SCH 1 week di Supabase
          }
          if (typeof isJobAlreadyClosedInHistory === 'function' && isJobAlreadyClosedInHistory(job, state.jobHistory)) {
            return; // Cegah insert baris zombie untuk tanggal/shift/putaran yang sudah ditutup di Riwayat
          }
          const existingJob = targetArray.find(item => String(item.id) === targetId);
          if (existingJob) {
            const s = String(existingJob.status || '').toLowerCase();
            const isRealDone = ['ach', 'achieved', 'done', 'service'].includes(s);
            if (isRealDone) {
              return; // Lewati dari batch scheduled agar status selesai asli tidak tertimpa
            }
          }
          const isSchWt = (targetId.startsWith('WT-SCH') || targetId.startsWith('WTJ') || job.targetType === 'WT' || (job.wtUnit && job.wtUnit !== '-') || ['coal', 'rom', 'non_coal', 'noncoal'].includes(job.cat));
          const isSchLt = (targetId.startsWith('LT-SCH') || targetId.startsWith('LTJ') || job.targetType === 'LT' || ['small', 'digger', 'aircleaner', 'air_cleaner', 'topup', 'top up oil', 'topup_oil'].includes(job.cat));
          const isUnschWt = !isSchWt && !isSchLt && (targetId.startsWith('UNS-WT') || ((targetId.startsWith('UNS-') || targetId.startsWith('UNS_') || job.cat === 'unscheduled') && (job.serviceType === 'watertruck' || job.targetType === 'WT')));
          const isUnschLt = !isSchWt && !isSchLt && (targetId.startsWith('UNS-LT') || ((targetId.startsWith('UNS-') || targetId.startsWith('UNS_') || job.cat === 'unscheduled') && (job.serviceType === 'lubetruck' || job.targetType === 'LT')));
          const isWtRow = isSchWt || isUnschWt;
          batchRows.push({
            id: targetId,
            job_type: isSchWt ? 'sch_wt' : isSchLt ? 'sch_lt' : isUnschWt ? 'unsch_wt' : isUnschLt ? 'unsch_lt' : (isWtRow ? 'sch_wt' : 'sch_lt'),
            cat: job.cat || (isUnschWt || isUnschLt ? 'unscheduled' : (isWtRow ? 'coal' : 'small')),
            tanggal: job.tanggal || getEffectiveTodayString(),
            shift: parseInt(job.shift, 10) || 1,
            washing_round: typeof getJobWashingRound === 'function' ? getJobWashingRound(job) : (parseInt(job.washingRound, 10) || 1),
            cluster: job.cluster || 'Selatan',
            waktu_rencana: job.waktu || '07:00 s/d 07:15',
            type_unit: job.typeUnit || 'Unit',
            no_lambung: job.noLambung || '',
            lokasi: job.lokasi || '',
            armada_unit: (isWtRow || isUnschWt) ? (job.wtUnit || job.armadaUnit || '-') : (job.ltUnit || job.armadaUnit || '-'),
            opt_name: job.opt || job.optName || '-',
            mp1: job.mp1 || '-',
            mp2: job.mp2 || '-',
            jam_start: job.jamStart || '',
            jam_end: job.jamEnd || '',
            durasi: job.durasi ? parseFloat(job.durasi) : null,
            status: job.status || 'scheduled',
            keterangan: job.keterangan || '',
            is_pending: Boolean(job.isPending),
            pemesan: job.namaPemesan || job.pemesan || '',
            kondisi: job.kondisi || job.unitCondition || '',
            updated_at: new Date().toISOString()
          });
        });
        if (batchRows.length > 0) {
          batchUpsertJobsToSupabase(batchRows).then(({ error }) => {
            if (error) console.warn('[Supabase Batch Schedule Error]', error.message);
            else console.log(`[Supabase Batch Schedule OK] ${batchRows.length} jobs tersinkronisasi.`);
          });
        }
      }
      toggleModal('modal-add-job', false);
      const uniqueDupDates = Array.from(new Set(skippedWeeklyDupDates));
      const weeklyDupNote = skippedWeeklyDupCount > 0
        ? ` (${skippedWeeklyDupCount} minggu dilewati karena unit sudah terjadwal Washing Non-Coal pada minggu yang sama: ${uniqueDupDates.join(', ')})`
        : '';
      if (addedOrUpdatedCount > 0) {
        const conflictNote = skippedCrossCatCount > 0 ? ` (${skippedCrossCatCount} hari dilewati karena bentrok ID dengan kategori lain)` : '';
        const hasWarn = (skippedCrossCatCount > 0 || skippedWeeklyDupCount > 0);
        showToast(`Jadwal 1 bulan penuh (${addedOrUpdatedCount} hari penugasan) berhasil dibentuk untuk unit ${noLambung}!${conflictNote}${weeklyDupNote}`, hasWarn ? 'warning' : 'success', hasWarn ? 6500 : undefined);
      } else if (skippedWeeklyDupCount > 0) {
        showToast(`Unit ${noLambung} dilewati (${skippedWeeklyDupCount} minggu) karena sudah terjadwal Washing Non-Coal pada minggu yang sama (${uniqueDupDates.join(', ')}). Hapus jadwal lama terlebih dahulu jika ingin memindahkan harinya.`, 'warning', 6500);
      } else if (skippedCrossCatCount > 0) {
        showToast(`Unit ${noLambung} dilewati (${skippedCrossCatCount} hari) karena sudah terdaftar pada kategori jadwal lain dengan ID yang sama. Hapus dari kategori lama terlebih dahulu agar tidak saling menimpa.`, 'warning', 6000);
      } else {
        showToast(`Unit ${noLambung} pada tanggal tersebut sudah selesai tercatat di Riwayat.`, 'info');
      }
      refreshActiveTable();
      return;
    }
  }

  // 2. Single Day Job (Fallback jika toggle dimatikan)
  if (isNonCoalAdd && typeof findWashingNonCoalConflictInWeek === 'function') {
    const weekConflict = findWashingNonCoalConflictInWeek(noLambung, targetDate);
    if (weekConflict) {
      showToast(`Unit ${noLambung} sudah terdaftar di SCH Washing Non-Coal pada minggu ini (${formatWncShortDate(weekConflict.date)}). Hapus jadwal lama terlebih dahulu jika ingin memindahkan harinya!`, 'warning', 6500);
      return;
    }
  }
  const catKey = (typeof getScheduleCategoryKey === 'function') ? getScheduleCategoryKey(baseJob.cat, isWt) : (isWt ? 'coal' : 'small');
  baseJob.id = (typeof generateScheduleJobId === 'function') ? generateScheduleJobId(baseJob, baseJob.tanggal, baseJob.shift, baseJob.washingRound) : (isWt ? ('WT-SCH-' + (baseJob.tanggal || '').replace(/-/g, '') + '-' + noLambung + '-' + catKey + '-S' + baseJob.shift) : ('LT-SCH-' + (baseJob.tanggal || '').replace(/-/g, '') + '-' + noLambung + '-' + catKey + '-S' + baseJob.shift));

  // PROTEKSI ANTI-TIMPA LINTAS KATEGORI (Coal vs ROM / Small Track vs Big Digger)
  const targetListCheck = isWt ? (state.watertruckState?.jobs || []) : (state.lubetruckState?.jobs || []);
  const existingSameId = targetListCheck.find(item => String(item.id) === String(baseJob.id)) || window.globalDataCache?.jobs?.get(String(baseJob.id));
  if (existingSameId && String(existingSameId.cat || '').toLowerCase().trim() !== String(baseJob.cat || '').toLowerCase().trim()) {
    const exCatLabel = String(existingSameId.cat || '').toUpperCase();
    showToast(`Unit ${noLambung} (${targetDate}, Shift ${shift}${isWt ? ', W' + washingRound : ''}) sudah terdaftar di kategori ${exCatLabel} dengan ID ${baseJob.id}. Hapus dari ${exCatLabel} terlebih dahulu agar tidak saling menimpa!`, 'warning', 6500);
    return;
  }

  if (typeof isJobAlreadyClosedInHistory === 'function' && isJobAlreadyClosedInHistory(baseJob, state.jobHistory)) {
    showToast(`Unit ${noLambung} pada tanggal, shift & putaran tersebut sudah selesai tercatat di Riwayat!`, 'warning');
    return;
  }

  // PEMBERSIHAN RESIDU KENDALA LAMA: Hanya bersihkan sisa NON_ACH/CANCEL untuk ID/slot yang PERSIS SAMA (bukan kategori/putaran lain!)
  const newBaseId = (typeof stripHistoryTimeSuffix === 'function') ? stripHistoryTimeSuffix(baseJob.id) : String(baseJob.id || '');
  const newCatLow = String(baseJob.cat || '').toLowerCase().trim();
  const newRoundNum = isWt ? (parseInt(baseJob.washingRound || 1, 10) || 1) : 1;
  if (Array.isArray(state.jobHistory)) {
    state.jobHistory = state.jobHistory.filter(h => {
      if (!h) return false;
      const hStatus = String(h.status_final || h.status || '').toUpperCase().trim();
      if (!['NON_ACH', 'NON-ACH', 'CANCEL', 'CANCELLED'].includes(hStatus)) return true;
      const hId = String(h.job_id || h.id || '').trim();
      const hBaseId = (typeof stripHistoryTimeSuffix === 'function') ? stripHistoryTimeSuffix(hId) : hId;
      if (newBaseId && hBaseId && hBaseId === newBaseId) return false;
      const hUnit = String(h.no_lambung || h.noLambung || '').trim().toUpperCase();
      const hDate = String(h.tanggal_rencana || h.tanggal || h.tanggal_eksekusi || '').split('T')[0];
      const hShift = (typeof extractShiftFromJob === 'function') ? extractShiftFromJob(h) : (parseInt(h.shift_rencana || h.shift || 1, 10) || 1);
      const hCatLow = String(h.cat || '').toLowerCase().trim();
      const hRoundNum = isWt ? ((typeof getJobWashingRound === 'function') ? getJobWashingRound(h) : 1) : 1;
      const isSameExactSlot = (hUnit === noLambung && hDate === targetDate && hShift === Number(shift) && hCatLow === newCatLow && (!isWt || hRoundNum === newRoundNum));
      return !isSameExactSlot;
    });
  }
  if (Array.isArray(state.picaCloudRecords)) {
    state.picaCloudRecords = state.picaCloudRecords.filter(p => {
      const pJobId = String(p.job_id || p.id || '').replace(/^PICA-/, '');
      const pBaseId = (typeof stripHistoryTimeSuffix === 'function') ? stripHistoryTimeSuffix(pJobId) : pJobId;
      return !(newBaseId && pBaseId && pBaseId === newBaseId);
    });
  }
  if (state.supabaseClient && baseJob.id) {
    state.supabaseClient.from('pica_records').delete().in('job_id', [String(baseJob.id), String(newBaseId)]).then(() => { });
  }

  if (typeof registerJobToGlobalCache === 'function') {
    registerJobToGlobalCache(baseJob);
  }
  if (isWt) {
    state.watertruckState.jobs.push(baseJob);
  } else {
    state.lubetruckState.jobs.push(baseJob);
  }
  if (typeof syncGlobalCacheToState === 'function') syncGlobalCacheToState();
  if (typeof safeSaveTrimmedJobsToStorage === 'function') safeSaveTrimmedJobsToStorage();

  if (state.supabaseClient && typeof syncJobToSupabase === 'function') {
    syncJobToSupabase(baseJob);
  }

  saveDatabaseSync();
  toggleModal('modal-add-job', false);
  showToast(`Unit ${noLambung} berhasil ditambahkan ke jadwal ${targetType}!`, 'success');
  refreshActiveTable();
}
window.handleSaveNewJob = handleSaveNewJob;

function handleUnitsDragOver(e) { if (e && e.preventDefault) e.preventDefault(); }
function handleUnitsDragLeave(e) { if (e && e.preventDefault) e.preventDefault(); }
function handleUnitsDropFile(e) { if (e && e.preventDefault) e.preventDefault(); showToast('File unit diproses', 'info'); }

function downloadOfficialRosterTemplate() {
  showToast('Membuat & mengunduh template Excel Roster Matriks...', 'info');

  try {
    const periodVal = document.getElementById('roster-upload-period')?.value || '2026-10';
    const [yearStr, monthStr] = periodVal.split('-');
    const year = parseInt(yearStr, 10) || 2026;
    const month = parseInt(monthStr, 10) || 10;
    const daysInMonth = new Date(year, month, 0).getDate();
    const fileName = `TEMPLATE_ROSTER_${periodVal.replace('-', '_')}_SE_MANAGEMENT.xlsx`;

    // Baris 1: Judul Tabel (Persis Foto 2)
    const row1 = ['ROSTER OPERATOR LT & WT'];

    // Baris 2: Header Kolom Utama + Angka Hari 1 .. daysInMonth (Persis Foto 2: NO, NIK, NAMA, UNIT, CLSUTER, 1, 2, 3...)
    const row2 = ['NO', 'NIK', 'NAMA', 'UNIT', 'CLSUTER'];
    for (let d = 1; d <= daysInMonth; d++) {
      row2.push(d);
    }

    // Baris-baris template kosong bernomor 1 .. 20 untuk mempermudah pengguna langsung menginput data
    // (Sesuai Foto 2: Tanpa baris singkatan hari KM/JU/SA dan tanpa data dummy terisi)
    const allRows = [row1, row2];
    for (let i = 1; i <= 20; i++) {
      const emptyRow = [i, '', '', '', ''];
      for (let d = 1; d <= daysInMonth; d++) emptyRow.push('');
      allRows.push(emptyRow);
    }

    let excelBlob = null;
    if (typeof XLSX !== 'undefined') {
      try {
        const wb = XLSX.utils.book_new();
        const ws = XLSX.utils.aoa_to_sheet(allRows);

        const colWidths = [{ wch: 6 }, { wch: 15 }, { wch: 28 }, { wch: 14 }, { wch: 20 }];
        for (let d = 1; d <= daysInMonth; d++) colWidths.push({ wch: 7 });
        ws['!cols'] = colWidths;
        ws['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 4 } }];

        XLSX.utils.book_append_sheet(wb, ws, 'ROSTER_LT_WT');

        // Sheet 2: Panduan Kode Shift
        const guideRows = [
          ['PANDUAN KODE SHIFT & STATUS OPERASIONAL'],
          ['KODE SHIFT', 'ARTI STATUS', 'KETERANGAN SISTEM'],
          ['DWS', 'Day Work Shift (Siang)', 'Bertugas pada shift siang (Shift 1) pada unit batangan'],
          ['NWS', 'Night Work Shift (Malam)', 'Bertugas pada shift malam (Shift 2) pada unit batangan'],
          ['D + 3 Digit Unit (cth: D514)', 'Spare Day Shift (Siang)', 'Operator spare yang membawa unit LT 2514 di shift siang'],
          ['N + 3 Digit Unit (cth: N514)', 'Spare Night Shift (Malam)', 'Operator spare yang membawa unit LT 2514 di shift malam'],
          ['OOFF', 'Off Kerja / Libur', 'Operator libur berkala terjadwal'],
          ['CCUTI', 'Cuti Tahunan / Lapangan', 'Operator sedang dalam masa cuti kerja'],
          ['INDK / INDR', 'Induksi / Training / Izin', 'Personil dalam masa induksi K3 atau izin resmi'],
          ['TR', 'Training Lapangan', 'Personil sedang pelatihan unit lapangan']
        ];
        const wsGuide = XLSX.utils.aoa_to_sheet(guideRows);
        wsGuide['!cols'] = [{ wch: 26 }, { wch: 30 }, { wch: 65 }];
        wsGuide['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 2 } }];
        XLSX.utils.book_append_sheet(wb, wsGuide, 'PANDUAN_KODE_SHIFT');

        const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
        excelBlob = new Blob([wbout], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      } catch (wbErr) {
        console.warn('[Roster Template] SheetJS build error, fallback to static file:', wbErr);
      }
    }

    const csvContent = allRows.slice(1).map(row => row.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');

    const success = triggerUniversalDownload({
      fileName: fileName,
      staticPath: './TEMPLATE_ROSTER_SE_MANAGEMENT.xlsx',
      blobData: excelBlob,
      csvContent: csvContent
    });

    if (success) {
      showToast('Template Excel Roster Matriks berhasil diunduh!', 'success');
    } else {
      showToast('Gagal mengunduh template, silakan cek pengaturan browser.', 'error');
    }
  } catch (err) {
    console.error('[Download Roster Error]', err);
    triggerUniversalDownload({
      fileName: 'TEMPLATE_ROSTER_SE_MANAGEMENT.xlsx',
      staticPath: './TEMPLATE_ROSTER_SE_MANAGEMENT.xlsx'
    });
    showToast('Template Excel Roster diunduh melalui mode berkas cadangan!', 'info');
  }
}


function copyContactNumber(num) {
  if (!num || num === '-') {
    showToast('Nomor kontak tidak tersedia untuk disalin!', 'warning');
    return;
  }
  const clean = String(num).trim();
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(clean).then(() => {
      showToast(`Nomor kontak ${clean} berhasil disalin ke clipboard!`, 'success');
    }).catch(() => {
      fallbackCopyContactNumber(clean);
    });
  } else {
    fallbackCopyContactNumber(clean);
  }
}

function fallbackCopyContactNumber(text) {
  try {
    const textArea = document.createElement('textarea');
    textArea.value = text;
    textArea.style.position = 'fixed';
    textArea.style.left = '-9999px';
    textArea.style.top = '-9999px';
    document.body.appendChild(textArea);
    textArea.focus();
    textArea.select();
    document.execCommand('copy');
    document.body.removeChild(textArea);
    showToast(`Nomor kontak ${text} berhasil disalin!`, 'success');
  } catch (err) {
    showToast(`Nomor kontak: ${text}`, 'info');
  }
}

function formatWaClean(num) {
  if (!num) return '';
  // Jika nomor telepon ganda (contoh: 08115133611/081251055505), ambil nomor pertama untuk link Chat WA
  const firstNum = String(num).split(/[/,;]/)[0].trim();
  let digits = firstNum.replace(/[^0-9]/g, '');
  if (!digits) return '';
  if (digits.startsWith('08')) {
    digits = '62' + digits.slice(1);
  } else if (digits.startsWith('8')) {
    digits = '62' + digits;
  }
  return digits;
}

function renderMpKontakProTable() {
  const tbody = document.getElementById('mp-kontak-pro-tbody');
  if (!tbody) return;

  syncMasterOperatorsWithUsers();

  if (!state.mpKontakPagination) {
    state.mpKontakPagination = { page: 1, pageSize: 50 };
  }

  const search = (document.getElementById('search-mp-kontak-input')?.value || '').toLowerCase().trim();
  let list = [...(state.masterOperators || [])];

  if (search) {
    list = list.filter(o =>
      (o.nrp && o.nrp.toLowerCase().includes(search)) ||
      (o.nama && o.nama.toLowerCase().includes(search)) ||
      (o.noWa && o.noWa.toLowerCase().includes(search))
    );
  }

  const totalItems = list.length;

  const pageSizeSelect = document.getElementById('mp-kontak-page-size');
  let pageSizeVal = state.mpKontakPagination.pageSize;
  if (pageSizeSelect && pageSizeSelect.value) {
    pageSizeVal = pageSizeSelect.value === 'ALL' ? 'ALL' : (parseInt(pageSizeSelect.value) || 50);
    state.mpKontakPagination.pageSize = pageSizeVal;
  }

  let pageSize = pageSizeVal === 'ALL' ? totalItems : (parseInt(pageSizeVal) || 50);
  if (pageSize <= 0) pageSize = 50;

  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  if (state.mpKontakPagination.page > totalPages) state.mpKontakPagination.page = totalPages;
  if (state.mpKontakPagination.page < 1) state.mpKontakPagination.page = 1;
  const currentPage = state.mpKontakPagination.page;

  const startIndex = (currentPage - 1) * pageSize;
  const endIndex = Math.min(startIndex + pageSize, totalItems);
  const pageList = pageSizeVal === 'ALL' ? list : list.slice(startIndex, endIndex);

  tbody.innerHTML = '';
  if (totalItems === 0) {
    tbody.innerHTML = '<tr><td colspan="5" class="py-6 text-center text-slate-400 italic text-[11px]">Tidak ada data kontak produksi yang sesuai kriteria pencarian.</td></tr>';
    const footerCount = document.getElementById('mp-kontak-footer-count');
    if (footerCount) footerCount.innerHTML = 'Menampilkan <strong class="text-slate-800">0</strong> data dari total <strong class="text-slate-800">' + (state.masterOperators || []).length + '</strong>';
    renderMpKontakPagination(1, 1);
    return;
  }

  const footerCount = document.getElementById('mp-kontak-footer-count');
  if (footerCount) {
    if (pageSizeVal === 'ALL') {
      footerCount.innerHTML = 'Menampilkan seluruh <strong class="text-slate-800">' + totalItems + ' data</strong> yang tersimpan di sistem';
    } else {
      footerCount.innerHTML = 'Menampilkan data <strong class="text-slate-800">' + (startIndex + 1) + ' - ' + endIndex + '</strong> dari total <strong class="text-slate-800">' + totalItems + '</strong> (Halaman ' + currentPage + ' dari ' + totalPages + ')';
    }
  }

  pageList.forEach((op, idx) => {
    const rowNumber = startIndex + idx + 1;
    const cleanWa = (op.noWa || '').replace(/[^0-9]/g, '');
    const waLink = cleanWa ? (cleanWa.startsWith('0') ? '62' + cleanWa.slice(1) : cleanWa) : '';
    const tr = document.createElement('tr');
    tr.className = 'hover:bg-slate-50 transition border-b border-slate-100 text-xs';
    tr.innerHTML = `
      <td class="py-2.5 md:py-3 px-1 md:px-3 text-center font-mono text-slate-400 text-xs sm:text-[12px] font-semibold hidden md:table-cell">${rowNumber}</td>
      <td class="py-2.5 md:py-3 px-1.5 sm:px-2 md:px-4 font-bold text-slate-900 font-mono text-xs sm:text-[13px] tracking-tight truncate" title="${op.nrp || ''}">${op.nrp || '-'}</td>
      <td class="py-2.5 md:py-3 px-1.5 sm:px-2 md:px-4 font-bold text-slate-800 text-xs sm:text-[13px] leading-tight break-words" title="${op.nama || ''}">${op.nama || '-'}</td>
      <td class="py-2.5 md:py-3 px-1 sm:px-2 md:px-4 font-mono text-slate-700 font-medium">
        <div class="flex items-center justify-between gap-0.5 sm:gap-2">
          <span class="font-bold text-slate-900 font-mono text-xs sm:text-[13px] tracking-tight truncate">${op.noWa || '-'}</span>
          ${op.noWa ? `
            <button type="button" onclick="copyContactNumber('${op.noWa}')" class="p-1 rounded-md bg-emerald-50 hover:bg-emerald-100 text-emerald-700 hover:text-emerald-900 border border-emerald-200/80 transition shadow-2xs inline-flex items-center justify-center cursor-pointer shrink-0 hover:scale-110 active:scale-95" title="Salin Nomor Kontak">
              <svg class="w-3 h-3 sm:w-3.5 sm:h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"></path>
              </svg>
            </button>
          ` : ''}
        </div>
      </td>
      <td class="py-2.5 md:py-3 px-1 sm:px-2 md:px-4 text-center">
        ${waLink ? `
          <a href="https://wa.me/${waLink}" target="_blank" rel="noopener noreferrer"
            class="inline-flex items-center justify-center space-x-1.5 w-full max-w-[76px] sm:max-w-none px-1 py-1 sm:px-3 sm:py-1.5 rounded-lg sm:rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold text-[10px] sm:text-xs transition shadow-2xs mx-auto">
            <svg class="w-3.5 h-3.5 text-emerald-600 shrink-0" fill="currentColor" viewBox="0 0 24 24">
              <path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981z"/>
            </svg>
            <span class="inline sm:hidden">WA</span>
            <span class="hidden sm:inline">Chat WA</span>
          </a>
        ` : '<span class="text-slate-400 italic text-[10px] sm:text-[11px]">-</span>'}
      </td>
    `;
    tbody.appendChild(tr);
  });

  renderMpKontakPagination(totalPages, currentPage);
}

function renderMpKontakPagination(totalPages, currentPage) {
  const container = document.getElementById('mp-kontak-pagination-controls');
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
      onclick="${!isPrevDisabled ? `goToMpKontakPage(${currentPage - 1})` : ''}"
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
          onclick="goToMpKontakPage(${p})"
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
      onclick="${!isNextDisabled ? `goToMpKontakPage(${currentPage + 1})` : ''}"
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

function goToMpKontakPage(page) {
  if (!state.mpKontakPagination) {
    state.mpKontakPagination = { page: 1, pageSize: 50 };
  }
  state.mpKontakPagination.page = parseInt(page) || 1;
  renderMpKontakProTable();

  const tableWrapper = document.getElementById('mp-kontak-pro-tbody')?.closest('.overflow-x-auto');
  if (tableWrapper) {
    tableWrapper.scrollTo({ top: 0, behavior: 'smooth' });
  }
}

function changeMpKontakPageSize(newSize) {
  if (!state.mpKontakPagination) {
    state.mpKontakPagination = { page: 1, pageSize: 50 };
  }
  state.mpKontakPagination.pageSize = newSize === 'ALL' ? 'ALL' : (parseInt(newSize) || 50);
  state.mpKontakPagination.page = 1;
  renderMpKontakProTable();
}

function handleMpKontakSearchChange() {
  if (state.mpKontakPagination) state.mpKontakPagination.page = 1;
  renderMpKontakProTable();
}

function formatDisplayDate(dStr) {
  if (!dStr) return '-';
  dStr = String(dStr).trim();
  if (dStr.includes('/')) return dStr;
  const parts = dStr.split('-');
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return dStr;
}

function normalizeDateStr(d) {
  if (!d) return '';
  d = String(d).trim();
  if (d.includes('T')) d = d.split('T')[0].trim();
  if (d.includes(' ')) d = d.split(' ')[0].trim();
  if (d.includes('/')) {
    const p = d.split('/');
    if (p.length === 3) {
      if (p[0].length === 4) return `${p[0]}-${String(p[1]).padStart(2, '0')}-${String(p[2]).padStart(2, '0')}`;
      return `${p[2]}-${String(p[1]).padStart(2, '0')}-${String(p[0]).padStart(2, '0')}`;
    }
  }
  return d;
}
window.normalizeDateStr = normalizeDateStr;


/**
 * Mengidentifikasi dan menormalkan kategori resmi job (Type Job) secara akurat dan saling bebas:
 * - 'unscheduled' : Job Request / Order Lapangan
 * - 'topup'       : Top Up Oil (Lubetruck)
 * - 'aircleaner'  : Clean Air Cleaner (Lubetruck)
 * - 'digger'      : Greasing Big Digger (Lubetruck)
 * - 'small'       : Greasing Small Track (Lubetruck)
 * - 'rom'         : Washing ROM (Water Truck - khusus cuci area ROM / armada WT2620)
 * - 'coal'        : Washing Coal (Water Truck)
 * - 'non_coal'    : Washing Non-Coal (Water Truck)
 * PENTING: Mencegah kesalahan klasifikasi di mana job Lubetruck (seperti Top Up Oil atau Greasing)
 * yang berlokasi di area ROM keliru dianggap sebagai Washing ROM.
 */
function getJobNormalizedCategory(j) {
  if (!j) return '';
  if (typeof isJobAnOrderRequest === 'function' && isJobAnOrderRequest(j)) {
    return 'unscheduled';
  }

  const rawId = String(j.id || j.job_id || j.noId || j.no_id || '').toUpperCase();
  const cat = String(j.cat || j.category || '').toLowerCase().trim();
  const armada = String(j.armada || j.armada_unit || j.wtUnit || j.ltUnit || '').toUpperCase().trim();
  const jobType = String(j.typeJob || j.job_type || j.jenis_pekerjaan || '').toUpperCase().trim();
  const lok = String(j.lokasi || j.cluster || '').toLowerCase();

  // 1. ORDER REQUEST / UNSCHEDULED
  if (cat === 'unscheduled' || cat === 'request' || j.isUnscheduled || rawId.includes('-REQ-') || rawId.startsWith('REQ-')) {
    return 'unscheduled';
  }

  // 2. TOP UP OIL (TUO)
  // Wajib dievaluasi sebelum Water Truck agar unit TUO di lokasi ROM tidak pernah tertukar
  if (rawId.includes('-TUO-') || rawId.startsWith('LT-TUO') ||
    cat === 'topup' || cat.includes('topup') || cat.includes('top_up') || cat === 'tuo' ||
    jobType === 'TUO' || jobType.includes('TOP UP')) {
    return 'topup';
  }

  // 3. CLEAN AIR CLEANER (CAC)
  if (rawId.includes('-CAC-') || rawId.startsWith('LT-CAC') ||
    cat === 'aircleaner' || cat.includes('aircleaner') || cat.includes('air_cleaner') || cat === 'cac' ||
    jobType === 'CAC' || jobType.includes('AIR CLEANER')) {
    return 'aircleaner';
  }

  // 4. GREASING (Small Track & Big Digger)
  const isLtGreasing = rawId.includes('-GRS-') || rawId.startsWith('LT-GRS') ||
    rawId.includes('-DIG-') || rawId.startsWith('LT-DIG') ||
    cat === 'small' || cat === 'digger' || cat === 'big_digger' || cat.includes('greas') ||
    jobType === 'GRS' || jobType === 'DIG' || jobType.includes('GREASING') || jobType.includes('DIGGER');

  if (isLtGreasing) {
    const isExplicitDigger = cat === 'digger' || cat === 'big_digger' || cat === 'big digger' ||
      rawId.includes('-DIG-') || jobType.includes('BIG DIGGER') || jobType === 'DIG';
    if (isExplicitDigger) return 'digger';

    // Deteksi tipe unit Big Digger (PC2000, PC1250, PC850, CAT395, EX1200, dll.)
    const unitType = String(j.typeUnit || j.type_unit || (typeof getUnitTypeFromMaster === 'function' ? getUnitTypeFromMaster(j.noLambung, '') : '')).toUpperCase();
    const lambung = String(j.noLambung || j.no_lambung || j.unit || '').toUpperCase();
    const isBigDiggerUnit = /(PC\s*3000|PC3000|PC\s*2000|PC2000|PC\s*1250|PC1250|PC\s*3400|PC3400|PC\s*850|PC850|PC\s*800|PC800|CAT\s*395|CAT395|EX\s*1200|EX\s*2000|EX\s*2600|EX\s*3600|BIG\s*DIGGER)/i.test(unitType) ||
      /^(E20|E12|E85|EX85|EX12|EX20)/i.test(lambung);
    if (isBigDiggerUnit && cat !== 'small') {
      return 'digger';
    }
    return 'small';
  }

  // 5. WATER TRUCK (Washing Coal, Washing ROM, Washing Non-Coal)
  const isWt = (typeof isJobWaterTruck === 'function')
    ? isJobWaterTruck(j)
    : (rawId.startsWith('WT') || rawId.includes('-WT') || armada.startsWith('WT') || ['coal', 'rom', 'non_coal', 'wsc', 'wsr', 'wnc'].includes(cat));

  if (isWt) {
    // 5a. Utamakan membaca No ID terlebih dahulu (WT-WNC vs WT-WSC)
    if (rawId.startsWith('WT-WNC') || rawId.includes('-WNC-')) {
      return 'non_coal';
    }
    if (rawId.startsWith('WT-WSC') || rawId.includes('-WSC-')) {
      const isRomByCatOrLoc = cat === 'rom' || cat === 'wsr' || rawId.includes('-ROM-') || lok.includes('rom');
      return isRomByCatOrLoc ? 'rom' : 'coal';
    }

    // 5b. Fallback berdasarkan atribut kategori jika No ID belum memiliki prefix baku
    if (cat === 'non_coal' || cat === 'noncoal' || cat === 'wnc' || jobType === 'WNC' || jobType.includes('NON COAL') || jobType.includes('NON-COAL')) {
      return 'non_coal';
    }

    // 5c. Washing ROM (HANYA jika memang kategori ROM / WSR / lokasi ROM, dan bukan washing coal)
    const isRomWashing = cat === 'rom' || cat === 'wsr' || rawId.includes('-WSR-') || rawId.includes('-ROM-') ||
      jobType === 'WSR' || jobType.includes('ROM') ||
      (lok.includes('rom') && cat !== 'coal');
    if (isRomWashing) {
      return 'rom';
    }

    // 5d. Washing Coal (default Washing Pit)
    return 'coal';
  }

  // 6. Fallback pemetaan string kategori jika ada yang belum tercover
  if (['small', 'digger', 'aircleaner', 'topup', 'coal', 'rom', 'non_coal'].includes(cat)) {
    return cat;
  }

  // Fallback indikator awal ID
  if (rawId.startsWith('WT') || rawId.includes('-WSC-')) return 'coal';
  if (rawId.startsWith('LT')) return 'small';

  return 'small';
}
window.getJobNormalizedCategory = getJobNormalizedCategory;

/**
 * Mengembalikan label jenis schedule tanpa awalan kata "SCH" (misal: Small Track, Big Digger, Air Cleaner, Top Up Oil, Washing Coal, Washing ROM, Washing Non-Coal, atau Job Request)
 */
function getJobSchLabel(j) {
  if (!j) return '-';
  const normCat = (typeof getJobNormalizedCategory === 'function') ? getJobNormalizedCategory(j) : (j.cat || '').toLowerCase().trim();
  switch (normCat) {
    case 'unscheduled':
    case 'request':
      return 'Job Request';
    case 'topup':
      return 'Top Up Oil';
    case 'aircleaner':
      return 'Clean Air Cleaner';
    case 'digger':
      return 'Big Digger';
    case 'small':
      return 'Small Track';
    case 'rom':
      return 'Washing ROM';
    case 'coal':
      return 'Washing Coal';
    case 'non_coal':
      return 'Washing Non-Coal';
    default:
      if (typeof isJobAnOrderRequest === 'function' && isJobAnOrderRequest(j)) return 'Job Request';
      if (typeof isJobWaterTruck === 'function' && isJobWaterTruck(j)) return 'Washing';
      return 'Greasing';
  }
}
window.getJobSchLabel = getJobSchLabel;

/**
 * Mengembalikan singkatan kode resmi Type Job:
 * - GRS: Greasing Small maupun Big Digger
 * - CAC: Clean Air Cleaner
 * - TUO: Top Up Oil
 * - WSR: Washing ROM
 * - WSC: Washing Coal
 * - WNC: Washing Non-Coal
 * - REQ: Job Request (Form Order Lapangan)
 */
function getJobTypeCode(j) {
  if (!j) return '-';
  const normCat = (typeof getJobNormalizedCategory === 'function') ? getJobNormalizedCategory(j) : (j.cat || '').toLowerCase().trim();
  switch (normCat) {
    case 'unscheduled':
    case 'request':
      return 'REQ';
    case 'topup':
      return 'TUO';
    case 'aircleaner':
      return 'CAC';
    case 'small':
    case 'digger':
      return 'GRS';
    case 'rom':
    case 'coal':
      return 'WSC';
    case 'non_coal':
      return 'WNC';
    default:
      if (typeof isJobAnOrderRequest === 'function' && isJobAnOrderRequest(j)) return 'REQ';
      if (typeof isJobWaterTruck === 'function' && isJobWaterTruck(j)) return 'WSC';
      return 'GRS';
  }
}
window.getJobTypeCode = getJobTypeCode;

/**
 * Mengembalikan tag HTML Badge Type Job dengan kode resmi & palet warna harmonis
 */
function getJobSchBadgeHtml(j) {
  const code = getJobTypeCode(j);
  const fullLabel = getJobSchLabel(j);

  switch (code) {
    case 'GRS':
      return `<span class="inline-flex items-center justify-center px-2 py-0.5 rounded-md text-[10px] font-black font-mono tracking-wider bg-emerald-50 text-emerald-800 border border-emerald-300 shadow-2xs" title="${fullLabel} (Greasing)">GRS</span>`;
    case 'CAC':
      return `<span class="inline-flex items-center justify-center px-2 py-0.5 rounded-md text-[10px] font-black font-mono tracking-wider bg-sky-50 text-sky-800 border border-sky-300 shadow-2xs" title="${fullLabel} (Clean Air Cleaner)">CAC</span>`;
    case 'TUO':
      return `<span class="inline-flex items-center justify-center px-2 py-0.5 rounded-md text-[10px] font-black font-mono tracking-wider bg-amber-50 text-amber-900 border border-amber-300 shadow-2xs" title="${fullLabel} (Top Up Oil)">TUO</span>`;
    case 'WSR':
      return `<span class="inline-flex items-center justify-center px-2 py-0.5 rounded-md text-[10px] font-black font-mono tracking-wider bg-purple-50 text-purple-800 border border-purple-300 shadow-2xs" title="${fullLabel} (Washing ROM)">WSR</span>`;
    case 'WSC':
      return `<span class="inline-flex items-center justify-center px-2 py-0.5 rounded-md text-[10px] font-black font-mono tracking-wider bg-indigo-50 text-indigo-800 border border-indigo-300 shadow-2xs" title="${fullLabel} (Washing Coal)">WSC</span>`;
    case 'WNC':
      return `<span class="inline-flex items-center justify-center px-2 py-0.5 rounded-md text-[10px] font-black font-mono tracking-wider bg-teal-50 text-teal-800 border border-teal-300 shadow-2xs" title="${fullLabel} (Washing Non-Coal)">WNC</span>`;
    case 'REQ':
      return `<span class="inline-flex items-center justify-center px-2 py-0.5 rounded-md text-[10px] font-black font-mono tracking-wider bg-rose-50 text-rose-800 border border-rose-300 shadow-2xs" title="${fullLabel} (Job Request)">REQ</span>`;
    default:
      return `<span class="inline-flex items-center justify-center px-2 py-0.5 rounded-md text-[10px] font-black font-mono tracking-wider bg-slate-100 text-slate-800 border border-slate-300 shadow-2xs" title="${fullLabel}">${code}</span>`;
  }
}
window.getJobSchBadgeHtml = getJobSchBadgeHtml;

/**
 * Mengembalikan tampilan teks Type Job polosan (tanpa kotak background) khusus mode desktop
 */
function getJobSchPlainHtml(j) {
  const code = getJobTypeCode(j);
  const fullLabel = getJobSchLabel(j);
  return `<span class="font-bold text-[9.5px] md:text-[10px] text-slate-800 tracking-wider inline-block break-words leading-tight select-none" title="${fullLabel}">${code}</span>`;
}
window.getJobSchPlainHtml = getJobSchPlainHtml;

/**
 * Mengubah tanggal ke format baku DDMMYYYY (contoh: 2026-10-22 -> 22102026)
 */
function formatDateToDDMMYYYY(dateStr) {
  if (!dateStr) {
    const now = new Date();
    const d = String(now.getDate()).padStart(2, '0');
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const y = String(now.getFullYear());
    return `${d}${m}${y}`;
  }
  const s = String(dateStr).trim();
  const mIso = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (mIso) {
    return `${mIso[3].padStart(2, '0')}${mIso[2].padStart(2, '0')}${mIso[1]}`;
  }
  const mDmy = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  if (mDmy) {
    return `${mDmy[1].padStart(2, '0')}${mDmy[2].padStart(2, '0')}${mDmy[3]}`;
  }
  const mDigits = s.replace(/\D/g, '');
  if (mDigits.length === 8) {
    if (mDigits.startsWith('20')) {
      return `${mDigits.slice(6, 8)}${mDigits.slice(4, 6)}${mDigits.slice(0, 4)}`;
    }
    return mDigits;
  }
  return '22102026';
}
window.formatDateToDDMMYYYY = formatDateToDDMMYYYY;

/**
 * Mengambil format jam dan menit hh.mm (Contoh: 06.28) dari jam pengerjaan atau jam saat ini
 * (Sesuai instruksi: jam eksekusi riwayat memakai format titik hh.mm)
 */
/**
 * Mengembalikan waktu eksekusi dalam format 4 digit kompak tanpa pemisah: HHMM (contoh: 0628, 1440, 0655)
 * Format No ID Riwayat Selesai: LT/WT-{TYPE}-{DDMMYYYY}-{SHIFT}-{NO_LAMBUNG}-{HHMM}
 * Contoh: LT-CAC-24102026-1-D85185-0628
 */
function getJobTimeHHmm(j) {
  if (j) {
    // 1. Cek jam_end / jamEnd pengerjaan aktual yang selesai
    const rawEnd = String(j.jamEnd || j.jam_end || '').trim();
    const mEnd = rawEnd.match(/(\d{1,2})[:.](\d{2})/);
    if (mEnd) {
      const hh = parseInt(mEnd[1], 10);
      const mm = parseInt(mEnd[2], 10);
      if (!isNaN(hh) && !isNaN(mm) && hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59) {
        return `${String(hh).padStart(2, '0')}${String(mm).padStart(2, '0')}`;
      }
    }
    // 2. Cek jamStart pengerjaan aktual
    const rawStart = String(j.jamStart || j.jam_start || '').trim();
    const mStart = rawStart.match(/(\d{1,2})[:.](\d{2})/);
    if (mStart) {
      const hh = parseInt(mStart[1], 10);
      const mm = parseInt(mStart[2], 10);
      if (!isNaN(hh) && !isNaN(mm) && hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59) {
        return `${String(hh).padStart(2, '0')}${String(mm).padStart(2, '0')}`;
      }
    }
    // 3. Cek waktu pencatatan created_at saat job dibuat di sistem
    if (j.created_at) {
      try {
        const dCreated = new Date(j.created_at);
        if (!isNaN(dCreated.getTime())) {
          return `${String(dCreated.getHours()).padStart(2, '0')}${String(dCreated.getMinutes()).padStart(2, '0')}`;
        }
      } catch (e) { }
    }
  }

  // 4. Jam saat ini atau jam yang sedang berjalan secara real-time
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}`;
}
window.getJobTimeHHmm = getJobTimeHHmm;

/**
 * Mengecek apakah pekerjaan ditujukan untuk armada/kategori Water Truck (WT)
 */
function isJobWaterTruck(j) {
  if (!j) return false;
  const rawId = String(j.id || j.job_id || j.noId || j.no_id || '').toUpperCase().trim();
  // PRIORITAS MUTLAK PREFIX ID: ID LT-* / PLT-* / UNS-LT / LTJ selalu LT (cegah salah rute saat lambung/armada mengandung 'WT')
  if (/^(LT-|PLT-|UNS-LT|LTJ)/i.test(rawId)) return false;
  if (/^(WT-|PWT-|UNS-WT|WTJ)/i.test(rawId)) return true;
  if (j.targetType === 'WT') return true;
  if (j.targetType === 'LT') return false;
  const sType = String(j.serviceType || j.service_type || '').toLowerCase();
  if (sType === 'watertruck' || sType === 'washing' || sType === 'water') return true;
  if (sType === 'lubetruck' || sType === 'lube') return false;
  const cat = String(j.cat || '').toLowerCase().trim();
  if (['small', 'digger', 'aircleaner', 'air_cleaner', 'cac', 'topup', 'topup_oil', 'top_up', 'tuo'].includes(cat)) return false;
  if (['coal', 'rom', 'non_coal', 'noncoal', 'washing', 'wsc', 'wnc'].includes(cat) || cat.includes('coal') || cat.includes('rom') || cat.includes('wash')) return true;
  const jType = String(j.job_type || '').toLowerCase();
  if (jType === 'sch_lt' || jType === 'unsch_lt' || jType === 'lube') return false;
  if (jType === 'sch_wt' || jType === 'unsch_wt' || jType === 'washing' || jType === 'water') return true;
  const armada = String(j.armada || j.armada_unit || j.wtUnit || '').toUpperCase();
  if (armada.startsWith('WT')) return true;
  return false;
}
window.isJobWaterTruck = isJobWaterTruck;

