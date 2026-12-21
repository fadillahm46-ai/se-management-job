/* =====================================================================
 * 3. FETCH DATA MANPOWER, SORTIR 3-KLIK, & RENDER TABEL MANPOWER
 * ===================================================================== */
/**
 * Memuat data Manpower dari Supabase lalu menyinkronkan seluruh tabel terkait.
 */
async function fetchManpowerData(showFeedback = false) {
    if (typeof syncAllFromSupabase === 'function' && typeof isSupabaseConfigured === 'function' && isSupabaseConfigured()) {
        return syncAllFromSupabase(showFeedback);
    }

    const syncIcon = document.getElementById('sync-icon');
    if (syncIcon && showFeedback) {
        syncIcon.classList.add('fa-spin');
    }

    try {
        const hasSupabaseCfg =
            APP_CONFIG.SUPABASE_URL &&
            !APP_CONFIG.SUPABASE_URL.includes('your-project-id') &&
            APP_CONFIG.SUPABASE_ANON_KEY &&
            !APP_CONFIG.SUPABASE_ANON_KEY.includes('YOUR_SUPABASE_ANON_KEY');

        if (hasSupabaseCfg) {
            const res = await fetch(`${APP_CONFIG.SUPABASE_URL}/rest/v1/manpower?select=*&order=id.asc`, {
                headers: {
                    apikey: APP_CONFIG.SUPABASE_ANON_KEY,
                    Authorization: `Bearer ${APP_CONFIG.SUPABASE_ANON_KEY}`
                }
            });
            if (res.ok) {
                const rows = await res.json();
                if (Array.isArray(rows)) {
                    manpowerState = rows;
                }
            }
        }

        if (!Array.isArray(manpowerState)) manpowerState = [];
        renderManpowerTable();

        if (showFeedback) {
            showToast(hasSupabaseCfg ? 'Data manpower & performa berhasil disinkronisasi.' : 'Konfigurasi Supabase belum diisi · menampilkan data sesi saat ini.', 'info');
        }
    } catch (err) {
        console.error('Gagal mengambil data manpower:', err);
        if (!Array.isArray(manpowerState)) manpowerState = [];
        renderManpowerTable();
        if (showFeedback) {
            showToast('Gagal mengambil data dari Supabase.', 'error');
        }
    } finally {
        if (syncIcon) {
            setTimeout(() => syncIcon.classList.remove('fa-spin'), 400);
        }
    }
}

function renderDocCellHtml(docKey, dateStr, isRequired = true) {
    if (!isRequired) {
        return '<td class="py-3 px-3 text-gray-300 text-center whitespace-nowrap">-</td>';
    }
    if (!dateStr) {
        return '<td class="py-3 px-3 text-amber-500 text-[9px] whitespace-nowrap">Belum diisi</td>';
    }
    const ev = evaluateDocumentStatus(docKey, dateStr);
    return `
                <td class="py-3 px-3 whitespace-nowrap">
                    <p class="font-mono ${ev.dateColor}">${formatDateID(dateStr)}</p>
                    <p class="text-[8.5px] mt-0.5 ${ev.subColor}">${escapeHtml(ev.subText)}</p>
                </td>
            `;
}

let manpowerTablePage = 1;
let manpowerTablePageSize = (typeof TABLE_PAGE_SIZE !== 'undefined') ? TABLE_PAGE_SIZE : 50;
let manpowerTableLastSig = '';

function onManpowerSearchInput(inputEl) {
    if (typeof scheduleDebouncedSearch === 'function') {
        scheduleDebouncedSearch('manpower-search', () => renderManpowerTable(true), inputEl, 140);
    } else {
        renderManpowerTable(true);
    }
}

function onAtrMonitoringSearchInput(inputEl) {
    if (typeof scheduleDebouncedSearch === 'function') {
        scheduleDebouncedSearch('atr-monitoring-search', () => renderPerformaManpower('atr-monitoring'), inputEl, 140);
    } else {
        renderPerformaManpower('atr-monitoring');
    }
}

function onAtrWeeklySearchInput(inputEl) {
    if (typeof scheduleDebouncedSearch === 'function') {
        scheduleDebouncedSearch('atr-weekly-search', () => renderAtrWeeklyTable(), inputEl, 140);
    } else {
        renderAtrWeeklyTable();
    }
}

function onAtrMonthlySearchInput(inputEl) {
    if (typeof scheduleDebouncedSearch === 'function') {
        scheduleDebouncedSearch('atr-monthly-search', () => renderAtrMonthlyTable(), inputEl, 140);
    } else {
        renderAtrMonthlyTable();
    }
}

function onAbsensiMonitoringSearchInput(inputEl) {
    if (typeof scheduleDebouncedSearch === 'function') {
        scheduleDebouncedSearch('absensi-monitoring-search', () => renderPerformaManpower('absensi-monitoring'), inputEl, 140);
    } else {
        renderPerformaManpower('absensi-monitoring');
    }
}

function onAbsensiMonthlySearchInput(inputEl) {
    if (typeof scheduleDebouncedSearch === 'function') {
        scheduleDebouncedSearch('absensi-monthly-search', () => renderAbsensiMonthlyTable(), inputEl, 140);
    } else {
        renderAbsensiMonthlyTable();
    }
}

function toggleManpowerSort(column) {
    if (manpowerSortState.column !== column) {
        manpowerSortState = { column, direction: 'desc' };
    } else if (manpowerSortState.direction === 'desc') {
        manpowerSortState.direction = 'asc';
    } else {
        manpowerSortState = { column: null, direction: 'none' };
    }
    updateManpowerSortIndicators();
    renderManpowerTable(true);
}

function updateManpowerSortIndicators() {
    document.querySelectorAll('[data-sort-icon]').forEach(icon => {
        const col = icon.getAttribute('data-sort-icon');
        icon.className = 'fa-solid text-[9px] transition-colors';
        if (manpowerSortState.column === col && manpowerSortState.direction === 'desc') {
            icon.classList.add('fa-sort-down', 'text-teal-600');
        } else if (manpowerSortState.column === col && manpowerSortState.direction === 'asc') {
            icon.classList.add('fa-sort-up', 'text-teal-600');
        } else {
            icon.classList.add('fa-sort', 'text-gray-300');
        }
    });
}

let activeManpowerReconcileTab = 'unregistered';

function updateManpowerSyncBadges() {
    const data = typeof getManpowerRosterReconcileData === 'function'
        ? getManpowerRosterReconcileData()
        : { unregistered: [], outList: [] };
    const unregCount = data.unregistered.length;
    const outCount = data.outList.length;

    const unregEl = document.getElementById('mp-badge-unregistered-count');
    const outEl = document.getElementById('mp-badge-out-count');
    if (unregEl) unregEl.textContent = String(unregCount);
    if (outEl) outEl.textContent = String(outCount);

    const btnUnreg = document.getElementById('btn-mp-badge-unregistered');
    const btnOut = document.getElementById('btn-mp-badge-out');
    const badgesWrap = document.getElementById('manpower-sync-badges');
    if (btnUnreg) {
        btnUnreg.classList.toggle('hidden', unregCount <= 0);
        btnUnreg.classList.toggle('inline-flex', unregCount > 0);
    }
    if (btnOut) {
        btnOut.classList.toggle('hidden', outCount <= 0);
        btnOut.classList.toggle('inline-flex', outCount > 0);
    }
    if (badgesWrap) {
        const hasAnyBadge = unregCount > 0 || outCount > 0;
        badgesWrap.classList.toggle('hidden', !hasAnyBadge);
        badgesWrap.classList.toggle('inline-flex', hasAnyBadge);
    }

    const tabUnregEl = document.getElementById('mp-rec-tab-unreg-count');
    const tabOutEl = document.getElementById('mp-rec-tab-out-count');
    if (tabUnregEl) tabUnregEl.textContent = String(unregCount);
    if (tabOutEl) tabOutEl.textContent = String(outCount);

    const modal = document.getElementById('modal-manpower-reconcile');
    if (modal && !modal.classList.contains('hidden')) {
        renderManpowerReconcileModalList();
    }
}

function openManpowerReconcileModal(initialTab = 'unregistered') {
    const modal = document.getElementById('modal-manpower-reconcile');
    if (!modal) return;
    const searchEl = document.getElementById('mp-reconcile-search');
    if (searchEl) searchEl.value = '';
    switchManpowerReconcileTab(initialTab === 'out' ? 'out' : 'unregistered');
    modal.classList.remove('hidden');
    modal.classList.add('flex');
}

function closeManpowerReconcileModal() {
    const modal = document.getElementById('modal-manpower-reconcile');
    if (!modal) return;
    modal.classList.add('hidden');
    modal.classList.remove('flex');
}

function switchManpowerReconcileTab(tab) {
    activeManpowerReconcileTab = tab === 'out' ? 'out' : 'unregistered';
    const btnUnreg = document.getElementById('btn-mp-rec-tab-unregistered');
    const btnOut = document.getElementById('btn-mp-rec-tab-out');
    const filterOutBtn = document.getElementById('btn-mp-rec-filter-out');

    const activeUnregCls = 'py-1.5 px-3 rounded-lg text-xs font-bold bg-white text-amber-700 shadow-sm transition-all flex items-center justify-center gap-1.5';
    const activeOutCls = 'py-1.5 px-3 rounded-lg text-xs font-bold bg-white text-red-700 shadow-sm transition-all flex items-center justify-center gap-1.5';
    const inactiveCls = 'py-1.5 px-3 rounded-lg text-xs font-semibold text-gray-600 hover:text-gray-900 transition-all flex items-center justify-center gap-1.5';

    if (btnUnreg) btnUnreg.className = activeManpowerReconcileTab === 'unregistered' ? activeUnregCls : inactiveCls;
    if (btnOut) btnOut.className = activeManpowerReconcileTab === 'out' ? activeOutCls : inactiveCls;
    if (filterOutBtn) filterOutBtn.classList.toggle('hidden', activeManpowerReconcileTab !== 'out');

    renderManpowerReconcileModalList();
}

function renderManpowerReconcileModalList() {
    const listEl = document.getElementById('mp-reconcile-list');
    if (!listEl) return;

    const data = typeof getManpowerRosterReconcileData === 'function'
        ? getManpowerRosterReconcileData()
        : { unregistered: [], outList: [] };

    const tabUnregEl = document.getElementById('mp-rec-tab-unreg-count');
    const tabOutEl = document.getElementById('mp-rec-tab-out-count');
    if (tabUnregEl) tabUnregEl.textContent = String(data.unregistered.length);
    if (tabOutEl) tabOutEl.textContent = String(data.outList.length);

    const subEl = document.getElementById('mp-reconcile-subtitle');
    if (subEl) {
        const mpTotal = Array.isArray(manpowerState) ? manpowerState.length : 0;
        const rbTotal = Array.isArray(rosterState) ? rosterState.length : 0;
        subEl.textContent = `Data Manpower: ${mpTotal} karyawan • Roster: ${rbTotal} karyawan`;
    }

    const q = (document.getElementById('mp-reconcile-search')?.value || '').trim().toLowerCase();
    const isUnreg = activeManpowerReconcileTab === 'unregistered';
    const sourceRows = isUnreg ? data.unregistered : data.outList;
    const filtered = sourceRows.filter(item => {
        if (!q) return true;
        return `${item.nrp || ''} ${item.nama || ''} ${item.jabatan || ''} ${item.unit || ''} ${item.perusahaan || ''}`.toLowerCase().includes(q);
    });

    if (filtered.length === 0) {
        const emptyMsg = sourceRows.length === 0
            ? (isUnreg
                ? 'Semua karyawan di Roster sudah terdaftar di Data Manpower.'
                : 'Tidak ada karyawan berstatus Sudah Out di Data Manpower.')
            : 'Tidak ada data yang cocok dengan pencarian.';
        listEl.innerHTML = `<div class="py-10 text-center text-xs text-gray-400">${escapeHtml(emptyMsg)}</div>`;
        return;
    }

    if (isUnreg) {
        const bulkBarHtml = data.unregistered.length > 0 ? `
            <div class="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-teal-50/70 border border-teal-200/80 mb-2">
                <span class="text-[11px] font-medium text-teal-800">${data.unregistered.length} karyawan di Roster belum terdaftar di Data Manpower</span>
                <button type="button" onclick="registerAllUnregisteredRosterToManpower()"
                    class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-[10.5px] font-bold shrink-0 transition-colors cursor-pointer">
                    <i class="fa-solid fa-users-gear text-[9.5px]"></i>
                    <span>Daftarkan Semua</span>
                </button>
            </div>
        ` : '';
        listEl.innerHTML = bulkBarHtml + filtered.map((r, idx) => {
            const cleanNama = typeof stripLegacyTiaSuffix === 'function' ? stripLegacyTiaSuffix(r.nama) : String(r.nama || '').trim();
            const nrpSafe = escapeHtml(String(r.nrp || '-').trim());
            const nrpJs = String(r.nrp || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
            const unitTxt = r.unit && r.unit !== '-' ? ` • Unit ${escapeHtml(r.unit)}` : '';
            return `
                <div class="flex items-center justify-between gap-2.5 p-2.5 rounded-xl bg-amber-50/50 border border-amber-200/70 hover:bg-amber-50 transition-colors">
                    <div class="flex items-center gap-2.5 min-w-0">
                        <span class="w-6 h-6 rounded-lg bg-amber-100 text-amber-800 text-[10px] font-mono font-bold flex items-center justify-center shrink-0">${idx + 1}</span>
                        <div class="min-w-0">
                            <p class="text-xs font-bold text-gray-800 truncate">${escapeHtml(cleanNama)}</p>
                            <p class="text-[10px] text-gray-500 truncate">
                                <span class="font-mono font-semibold text-teal-700">${nrpSafe}</span> • ${escapeHtml(r.jabatan || '-')}${unitTxt}
                            </p>
                        </div>
                    </div>
                    <button type="button" onclick="prefillManpowerFromRoster('${nrpJs}')"
                        class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-[10px] font-semibold shrink-0 transition-colors cursor-pointer">
                        <i class="fa-solid fa-plus text-[9px]"></i>
                        <span>Daftarkan</span>
                    </button>
                </div>
            `;
        }).join('');
    } else {
        listEl.innerHTML = filtered.map((mp, idx) => {
            return `
                <div class="flex items-center justify-between gap-2.5 p-2.5 rounded-xl bg-red-50/45 border border-red-200/70 hover:bg-red-50 transition-colors">
                    <div class="flex items-center gap-2.5 min-w-0">
                        <span class="w-6 h-6 rounded-lg bg-red-100 text-red-700 text-[10px] font-mono font-bold flex items-center justify-center shrink-0">${idx + 1}</span>
                        <div class="min-w-0">
                            <p class="text-xs font-bold text-gray-800 truncate">${escapeHtml(mp.nama)} <span class="text-red-600 font-semibold">(out)</span></p>
                            <p class="text-[10px] text-gray-500 truncate">
                                <span class="font-mono font-semibold text-teal-700">${escapeHtml(mp.nrp || '-')}</span> • ${escapeHtml(mp.jabatan || '-')} • ${escapeHtml(mp.perusahaan || '-')}
                            </p>
                        </div>
                    </div>
                    <button type="button" onclick="closeManpowerReconcileModal(); openManpowerDetailModal(${Number(mp.id)})"
                        class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white hover:bg-gray-100 border border-gray-200 text-gray-700 text-[10px] font-semibold shrink-0 transition-colors">
                        <i class="fa-solid fa-eye text-[9px]"></i>
                        <span>Detail</span>
                    </button>
                </div>
            `;
        }).join('');
    }
}

function inferDefaultPerusahaanForJabatan(jabatan) {
    const target = String(jabatan || '').trim().toLowerCase();
    if (!target || !Array.isArray(manpowerState)) return 'PPA';
    const counts = new Map();
    manpowerState.forEach(m => {
        if (String(m?.jabatan || '').trim().toLowerCase() !== target) return;
        const p = String(m?.perusahaan || '').trim();
        if (!p || p === '-') return;
        counts.set(p, (counts.get(p) || 0) + 1);
    });
    let best = '';
    let bestCount = 0;
    counts.forEach((cnt, comp) => {
        if (cnt > bestCount) { bestCount = cnt; best = comp; }
    });
    return best || 'PPA';
}

function prefillManpowerFromRoster(nrp) {
    const cleanNrp = String(nrp || '').trim().toLowerCase();
    const row = Array.isArray(rosterState)
        ? rosterState.find(r => String(r.nrp || '').trim().toLowerCase() === cleanNrp)
        : null;
    closeManpowerReconcileModal();
    openManpowerModal();
    if (!row) return;
    const nrpEl = document.getElementById('mp-nrp');
    const namaEl = document.getElementById('mp-nama');
    if (nrpEl) nrpEl.value = String(row.nrp || '').trim();
    if (namaEl) namaEl.value = typeof stripLegacyTiaSuffix === 'function' ? stripLegacyTiaSuffix(row.nama) : String(row.nama || '').trim();
    if (row.jabatan) {
        setManpowerSelectValueSmart('mp-jabatan', row.jabatan);
        const inferredComp = inferDefaultPerusahaanForJabatan(row.jabatan);
        if (inferredComp) setManpowerSelectValueSmart('mp-perusahaan', inferredComp);
    }
    if (typeof updateDocumentFieldsByRole === 'function') updateDocumentFieldsByRole();
}

async function registerAllUnregisteredRosterToManpower() {
    const data = typeof getManpowerRosterReconcileData === 'function'
        ? getManpowerRosterReconcileData()
        : { unregistered: [] };
    const list = Array.isArray(data.unregistered) ? data.unregistered.filter(r => {
        const nrp = String(r?.nrp || '').trim();
        return Boolean(nrp && nrp !== '-');
    }) : [];
    if (!list.length) {
        if (typeof showToast === 'function') showToast('Semua karyawan Roster sudah terdaftar di Data Manpower.', 'info');
        return;
    }

    let nextId = manpowerState.reduce((m, x) => Math.max(m, Number(x.id) || 0), 0) + 1;
    const createdRows = [];
    list.forEach(r => {
        const nrp = String(r.nrp || '').trim();
        const exists = manpowerState.some(m => String(m?.nrp || '').trim().toLowerCase() === nrp.toLowerCase());
        if (exists) return;
        const nama = typeof stripLegacyTiaSuffix === 'function' ? stripLegacyTiaSuffix(r.nama) : String(r.nama || '').trim();
        const jabatan = String(r.jabatan || 'Oilman').trim() || 'Oilman';
        const perusahaan = inferDefaultPerusahaanForJabatan(jabatan);
        const created = {
            id: nextId++,
            nrp,
            nama,
            jabatan,
            perusahaan,
            domisili: 'Mess',
            kontak: '',
            email: '',
            password: nrp,
            bapak_asuh: '',
            mcu_awal: '',
            mcu_ulang: '',
            atr: 100.0,
            docs: {
                PERMIT_BIB: '',
                PERMIT_TIA: '',
                PERMIT_TIA_JENIS: '',
                MCU: '',
                LOTOTO: '',
                SIMPOL: '',
                SIO: '',
                KETINGGIAN: ''
            },
            media_links: {}
        };
        manpowerState.push(created);
        createdRows.push(created);
    });

    if (!createdRows.length) return;
    if (typeof pushManpowerRowsToSupabase === 'function') {
        await pushManpowerRowsToSupabase(createdRows).catch(() => { });
    }
    if (typeof syncAllMasterConnections === 'function') syncAllMasterConnections(false);
    else renderManpowerTable();
    closeManpowerReconcileModal();
    if (typeof showToast === 'function') {
        showToast(`${createdRows.length} karyawan dari Roster berhasil didaftarkan ke Data Manpower.`, 'success');
    }
}
window.registerAllUnregisteredRosterToManpower = registerAllUnregisteredRosterToManpower;

function filterManpowerTableToOut() {
    closeManpowerReconcileModal();
    const searchEl = document.getElementById('manpower-search');
    if (searchEl) {
        searchEl.value = 'out';
        onManpowerSearchInput(searchEl);
        searchEl.focus();
    }
}

function renderManpowerTable(skipDependentViews = false) {
    updateManpowerSyncBadges();
    const tbody = document.getElementById('manpower-table-body');
    if (!tbody) return;
    const tableEl = tbody.closest('table');
    if (tableEl) tableEl.dataset.manualPagination = 'true';

    const rawQuery = (document.getElementById('manpower-search')?.value || '').trim();
    const query = rawQuery.toLowerCase();
    let rows = manpowerState.filter(mp => {
        if (!query) return true;
        if (typeof matchesManpowerSearchQuery === 'function') {
            return matchesManpowerSearchQuery(mp, rawQuery);
        }
        return `${mp.nrp} ${mp.nama} ${mp.jabatan} ${mp.perusahaan} ${mp.domisili} ${mp.kontak} ${mp.email}`.toLowerCase().includes(query);
    });

    if (manpowerSortState.column && manpowerSortState.direction !== 'none') {
        const col = manpowerSortState.column;
        const dir = manpowerSortState.direction === 'asc' ? 1 : -1;
        rows = [...rows].sort((a, b) => {
            if (ALL_DOC_KEYS.includes(col)) {
                const allowA = getAllowedDocsForRole(a.jabatan).includes(col);
                const allowB = getAllowedDocsForRole(b.jabatan).includes(col);
                const dateA = col === 'MCU' ? getEffectiveMcuDate(a) : a.docs?.[col];
                const dateB = col === 'MCU' ? getEffectiveMcuDate(b) : b.docs?.[col];
                const dA = allowA && dateA ? (getDiffDaysFromToday(dateA) ?? 999999) : 999999;
                const dB = allowB && dateB ? (getDiffDaysFromToday(dateB) ?? 999999) : 999999;
                return (dA - dB) * dir;
            }
            return String(a[col] || '').toLowerCase().localeCompare(String(b[col] || ''), 'id') * dir;
        });
    }

    window.manpowerFilteredIds = rows.map(mp => String(mp.id));

    if (rows.length === 0) {
        manpowerTablePage = 1;
        tbody.innerHTML = '<tr><td colspan="10" class="py-10 text-center text-xs text-gray-400">Data manpower tidak ditemukan.</td></tr>';
        if (tableEl && typeof renderSharedPaginationBar === 'function') {
            renderSharedPaginationBar(tableEl, 0, 1, manpowerTablePageSize, () => { });
        }
    } else {
        const pageSig = `${query}|${manpowerSortState.column || ''}|${manpowerSortState.direction || ''}|${rows.length}`;
        if (pageSig !== manpowerTableLastSig) {
            manpowerTablePage = 1;
            manpowerTableLastSig = pageSig;
        }
        const effSize = typeof resolveEffectivePageSize === 'function'
            ? resolveEffectivePageSize(manpowerTablePageSize, rows.length)
            : (manpowerTablePageSize === 'all' ? Math.max(1, rows.length) : (parseInt(manpowerTablePageSize, 10) || 50));
        const totalPages = Math.max(1, Math.ceil(rows.length / effSize));
        if (manpowerTablePage > totalPages) manpowerTablePage = totalPages;
        if (manpowerTablePage < 1) manpowerTablePage = 1;

        const startIdx = (manpowerTablePage - 1) * effSize;
        const pageRows = rows.slice(startIdx, startIdx + effSize);

        tbody.innerHTML = pageRows.map(mp => {
            const allowedDocs = getAllowedDocsForRole(mp.jabatan);
            const outBadge = isPersonOutOfRoster(mp) ? ' <span class="text-red-600 font-semibold">(out)</span>' : '';
            return `
                        <tr class="bg-white even:bg-gray-50/60 hover:bg-teal-50/30 transition-colors">
                            <td class="py-3 px-3 whitespace-nowrap">
                                <button type="button" onclick="openManpowerDetailModal(${Number(mp.id)})" class="text-left group focus:outline-none">
                                    <p class="text-gray-800 group-hover:text-teal-600 group-hover:underline font-medium">${escapeHtml(mp.nama)}${outBadge}</p>
                                    <p class="font-mono text-[9px] text-teal-600 mt-0.5">${escapeHtml(mp.nrp)}</p>
                                </button>
                            </td>
                            <td class="py-3 px-3 whitespace-nowrap">
                                <p class="text-gray-700">${escapeHtml(mp.jabatan || '-')}</p>
                                <p class="text-[9px] text-gray-400 mt-0.5">${escapeHtml(mp.perusahaan || '-')}${mp.domisili ? ` (${escapeHtml(mp.domisili)})` : ''}</p>
                            </td>
                            <td class="py-3 px-3 whitespace-nowrap">
                                <p class="font-mono text-gray-700">${escapeHtml(mp.kontak || '-')}</p>
                                <p class="text-[9px] text-gray-400 mt-0.5">${escapeHtml(mp.email || '-')}</p>
                            </td>
                            ${ALL_DOC_KEYS.map(docKey => renderDocCellHtml(docKey, docKey === 'MCU' ? getEffectiveMcuDate(mp) : mp.docs?.[docKey], allowedDocs.includes(docKey))).join('')}
                        </tr>
                    `;
        }).join('');

        if (tableEl && typeof renderSharedPaginationBar === 'function') {
            renderSharedPaginationBar(tableEl, rows.length, manpowerTablePage, manpowerTablePageSize, (nextPage) => {
                manpowerTablePage = nextPage;
                renderManpowerTable(true);
                if (typeof syncBulkCheckboxesState === 'function') syncBulkCheckboxesState(tableEl);
                if (typeof scrollTableContainerTop === 'function') scrollTableContainerTop(tableEl);
            }, (nextSize) => {
                manpowerTablePageSize = nextSize;
                manpowerTablePage = 1;
                renderManpowerTable(true);
                if (typeof syncBulkCheckboxesState === 'function') syncBulkCheckboxesState(tableEl);
                if (typeof scrollTableContainerTop === 'function') scrollTableContainerTop(tableEl);
            });
        }
    }

    if (skipDependentViews === true) return;

    // Tandai cache tampilan lain kotor (lazy re-render saat dibuka) & cukup perbarui tampilan yang sedang terlihat sekarang
    if (typeof window.invalidatePantauRenderCache === 'function') {
        window.invalidatePantauRenderCache();
    }
    if (typeof currentSection !== 'undefined') {
        if (currentSection === 'dashboard' && currentSubSection === 'dokumen-analisis') renderDokumenAnalisis();
        else if (currentSection === 'dashboard' && currentSubSection === 'kpi-pengawas') renderDashboardKpiPengawas();
        else if (currentSection === 'performa') {
            if (currentSubSection === 'input-kpi-pengawas') renderInputKpiPengawasTable();
            else if (currentSubSection === 'absensi') renderPerformaManpower('absensi-monitoring');
            else renderPerformaManpower('atr-monitoring');
        } else if (currentSection === 'profil' && typeof renderProfilSection === 'function') {
            renderProfilSection();
        }
    }
}

function renderDokumenAnalisis() {
    if (typeof renderDokumenAnalisisDashboard === 'function') {
        renderDokumenAnalisisDashboard(true);
        return;
    }
    const listEl = document.getElementById('dokumen-warning-list');
    const sidebarBadge = document.getElementById('sidebar-warning-badge');
    const overviewCount = document.getElementById('overview-warning-count');
    const warnings = [];

    manpowerState.forEach(mp => {
        const allowed = getAllowedDocsForRole(mp.jabatan);
        allowed.forEach(docKey => {
            const dateStr = docKey === 'MCU' ? getEffectiveMcuDate(mp) : mp.docs?.[docKey];
            if (!dateStr) return;
            const ev = evaluateDocumentStatus(docKey, dateStr);
            if (ev.level === 'mati' || ev.level === 'kritis' || ev.level === 'warning') {
                warnings.push({
                    source: 'Manpower',
                    id: mp.id,
                    title: mp.nama,
                    subtitle: `${mp.nrp} • ${mp.jabatan}`,
                    docLabel: DOC_RULES[docKey]?.label || docKey,
                    dateStr,
                    ev
                });
            }
        });
    });

    komisioningState.forEach(unit => {
        ['KOMISIONING_BIB', 'KOMISIONING_TIA', 'KOMISIONING_TMA'].forEach(docKey => {
            const dateStr = unit[docKey];
            if (!dateStr) return;
            const ev = evaluateDocumentStatus(docKey, dateStr);
            if (ev.level === 'mati' || ev.level === 'kritis' || ev.level === 'warning') {
                warnings.push({
                    source: 'Unit',
                    id: unit.id,
                    title: unit.no_unit,
                    subtitle: unit.model_tipe,
                    docLabel: DOC_RULES[docKey]?.label || docKey,
                    dateStr,
                    ev
                });
            }
        });
    });

    warnings.sort((a, b) => (a.ev.diffDays ?? 999) - (b.ev.diffDays ?? 999));

    if (sidebarBadge) sidebarBadge.textContent = String(warnings.length);
    if (overviewCount) {
        if (typeof animateNumericElement === 'function') {
            animateNumericElement(overviewCount, warnings.length, { decimals: 0, duration: 900 });
        } else {
            overviewCount.textContent = String(warnings.length);
        }
    }

    if (!listEl) return;

    if (warnings.length === 0) {
        listEl.innerHTML = `
                    <div class="p-6 text-center rounded-xl bg-emerald-50/60 border border-emerald-100">
                        <i class="fa-solid fa-circle-check text-2xl text-emerald-500 mb-2"></i>
                        <p class="text-xs font-bold text-emerald-800">Semua Dokumen Dalam Kondisi Aman</p>
                        <p class="text-[10px] text-emerald-600 mt-0.5">Tidak ada dokumen manpower maupun komisioning unit yang mendekati atau melewati batas masa berlaku.</p>
                    </div>
                `;
        return;
    }

    listEl.innerHTML = warnings.map(w => {
        const badgeCls = w.ev.level === 'mati'
            ? 'bg-gray-900 text-white'
            : (w.ev.level === 'kritis' ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700');
        const borderCls = w.ev.level === 'mati'
            ? 'border-gray-300 bg-gray-50/70'
            : (w.ev.level === 'kritis' ? 'border-red-200 bg-red-50/30' : 'border-amber-200 bg-amber-50/30');
        const actionFn = w.source === 'Manpower'
            ? `openManpowerDetailModal(${Number(w.id)})`
            : `openKomisioningDetailModal(${Number(w.id)})`;

        return `
                    <div class="p-3 rounded-xl border ${borderCls} flex flex-wrap items-center justify-between gap-2.5">
                        <div class="min-w-0">
                            <div class="flex flex-wrap items-center gap-2">
                                <span class="px-2 py-0.5 rounded-md text-[8px] font-bold uppercase ${w.source === 'Manpower' ? 'bg-teal-100 text-teal-700' : 'bg-indigo-100 text-indigo-700'}">${w.source}</span>
                                <p class="text-xs font-bold text-gray-800 truncate">${escapeHtml(w.title)}</p>
                                <span class="text-[10px] text-gray-500 truncate">${escapeHtml(w.subtitle)}</span>
                            </div>
                            <p class="text-[10px] text-gray-600 mt-1">
                                Dokumen: <strong>${escapeHtml(w.docLabel)}</strong> • Berlaku s/d <strong>${formatDateID(w.dateStr)}</strong>
                            </p>
                        </div>
                        <div class="flex items-center gap-2 shrink-0">
                            <span class="px-2.5 py-1 rounded-full text-[9px] font-bold ${badgeCls}">${escapeHtml(w.ev.subText)}</span>
                            <button type="button" onclick="${actionFn}" class="px-2.5 py-1 rounded-lg bg-white border border-gray-200 hover:border-teal-400 text-[10px] font-semibold text-gray-700 hover:text-teal-600 transition-colors">
                                Perbarui
                            </button>
                        </div>
                    </div>
                `;
    }).join('');
}

/* =====================================================================
 * 4A. PERFORMA MANPOWER (ATR WEEKLY/MONTHLY/UPLOAD & ABSENSI HARIAN/MONTHLY)
 * ===================================================================== */
const MONTH_NAMES_ID = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const MONTH_SHORT_ID = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

/**
 * Menghitung seluruh minggu kalender (Minggu–Sabtu) dari Januari hingga Desember pada tahun tertentu.
 * Week 1 dimulai dari 1 Jan hingga Sabtu pertama, Week berikutnya berjalan tiap Minggu–Sabtu.
 */
function getWeeksInYearSunSat(year) {
    const weeks = [];
    const jan1 = new Date(year, 0, 1);
    const dec31 = new Date(year, 11, 31);
    const firstSatOffset = 6 - jan1.getDay();

    let weekNum = 1;
    let start = new Date(year, 0, 1);
    let end = new Date(year, 0, 1 + firstSatOffset);
    if (end > dec31) end = new Date(dec31);

    const fmtShort = (d) => `${String(d.getDate()).padStart(2, '0')} ${MONTH_SHORT_ID[d.getMonth()]}`;

    while (start <= dec31) {
        const monthsCovered = [];
        const cursor = new Date(start);
        while (cursor <= end) {
            if (!monthsCovered.includes(cursor.getMonth())) {
                monthsCovered.push(cursor.getMonth());
            }
            cursor.setDate(cursor.getDate() + 1);
        }

        weeks.push({
            weekNum,
            year,
            key: `${year}-W${weekNum}`,
            label: `Week ${weekNum}`,
            shortRange: `${fmtShort(start)}–${fmtShort(end)}`,
            fullLabel: `Week ${weekNum} (${fmtShort(start)}–${fmtShort(end)} ${year})`,
            startDate: new Date(start),
            endDate: new Date(end),
            months: monthsCovered
        });

        weekNum++;
        start = new Date(end);
        start.setDate(start.getDate() + 1);
        end = new Date(start);
        end.setDate(end.getDate() + 6);
        if (end > dec31) end = new Date(dec31);
    }
    return weeks;
}

function getCurrentCalendarWeekInfo() {
    const today = new Date(getTodayISO() + 'T00:00:00');
    const weeks = getWeeksInYearSunSat(today.getFullYear());
    const found = weeks.find(w => today >= w.startDate && today <= w.endDate) || weeks[weeks.length - 1];
    return found;
}

function getPreviousCalendarWeekInfo() {
    const curr = getCurrentCalendarWeekInfo();
    const weeksThisYear = getWeeksInYearSunSat(curr.year);
    const idx = weeksThisYear.findIndex(w => w.key === curr.key);
    let prevWeek = null;
    if (idx > 0) {
        prevWeek = weeksThisYear[idx - 1];
    } else {
        const prevYearWeeks = getWeeksInYearSunSat(curr.year - 1);
        prevWeek = prevYearWeeks[prevYearWeeks.length - 1];
    }
    return { ...prevWeek, monthIdx: prevWeek.endDate.getMonth() };
}

function getAvailableCalendarWeeks(year = null) {
    const targetYear = year || new Date(getTodayISO() + 'T00:00:00').getFullYear();
    const allWeeks = getWeeksInYearSunSat(targetYear);
    const curr = getCurrentCalendarWeekInfo();
    if (targetYear === curr.year) {
        return allWeeks.filter(w => w.weekNum <= curr.weekNum);
    }
    return allWeeks;
}

function getAtrColorClass(atrVal) {
    if (atrVal === null || atrVal === undefined || isNaN(atrVal)) return 'text-gray-400';
    if (Number(atrVal) >= 100) return 'text-emerald-600';
    if (Number(atrVal) >= 98.5) return 'text-amber-500';
    return 'text-red-600';
}

/**
 * Mengisi riwayat awal Absensi & ATR (Weekly / Monthly) sekali saja agar tabel dapat langsung dieksplorasi.
 */
function seedInitialPerformaHistory() {
    performaHistorySeeded = true;
}

let activeAtrSubView = 'monitoring';

function resolveActiveAtrUploadMode() {
    if (activeAtrSubView === 'monthly') return 'monthly';
    if (activeAtrSubView === 'weekly') return 'weekly';
    if (activeAtrSubView === 'monitoring') {
        return document.getElementById('atr-monitoring-mode')?.value === 'monthly' ? 'monthly' : 'weekly';
    }
    return 'weekly';
}

function syncAtrUploadButtonLabel() {
    const btn = document.getElementById('btn-atr-open-upload');
    const lbl = document.getElementById('btn-atr-open-upload-label');
    if (btn) btn.classList.toggle('hidden', activeAtrSubView === 'punishment');
    if (lbl) {
        const mode = resolveActiveAtrUploadMode();
        lbl.textContent = mode === 'monthly' ? 'Upload ATR Monthly' : 'Upload ATR Weekly';
    }
    const dlLbl = document.getElementById('btn-atr-download-label');
    if (dlLbl) {
        if (activeAtrSubView === 'weekly') dlLbl.textContent = 'Download ATR Weekly';
        else if (activeAtrSubView === 'monthly') dlLbl.textContent = 'Download ATR Monthly';
        else if (activeAtrSubView === 'punishment') dlLbl.textContent = 'Download Punishment';
        else dlLbl.textContent = 'Download ATR';
    }
}

function switchAtrSubView(view) {
    if (view === 'upload') {
        openAtrUploadModal();
        return;
    }
    const views = ['monitoring', 'weekly', 'monthly', 'punishment'];
    activeAtrSubView = views.includes(view) ? view : 'monitoring';
    const activeBtn = 'px-3 py-1.5 rounded-lg text-xs font-semibold bg-white text-teal-600 shadow-sm transition-all inline-flex items-center gap-1.5';
    const inactiveBtn = 'px-3 py-1.5 rounded-lg text-xs font-medium text-gray-600 hover:text-gray-800 transition-all inline-flex items-center gap-1.5';

    views.forEach(v => {
        const panel = document.getElementById(`atr-view-${v}`);
        const btn = document.getElementById(`btn-atr-view-${v}`);
        if (panel) {
            if (v === activeAtrSubView) { panel.classList.remove('hidden'); panel.classList.add('flex'); }
            else { panel.classList.add('hidden'); panel.classList.remove('flex'); }
        }
        if (btn) btn.className = v === activeAtrSubView ? activeBtn : inactiveBtn;
    });

    syncAtrUploadButtonLabel();

    if (activeAtrSubView === 'monitoring') renderPerformaManpower('atr-monitoring');
    if (activeAtrSubView === 'weekly') renderAtrWeeklyTable();
    if (activeAtrSubView === 'monthly') renderAtrMonthlyTable();
    if (activeAtrSubView === 'punishment' && typeof renderPunishmentHistoryTable === 'function') renderPunishmentHistoryTable();
}

function openAtrUploadModal() {
    const mode = resolveActiveAtrUploadMode();
    const modeEl = document.getElementById('atr-upload-mode');
    if (modeEl) modeEl.value = mode;

    // Sinkronkan periode target: untuk weekly otomatis week - 1 (termasuk batas bulan/tahun)
    const uploadMonth = document.getElementById('atr-upload-month');
    const uploadYear = document.getElementById('atr-upload-year');
    let preferredWeekKey = '';
    if (mode === 'weekly') {
        const prevWeek = getPreviousCalendarWeekInfo();
        if (uploadYear && Array.from(uploadYear.options).some(o => o.value === String(prevWeek.year))) {
            uploadYear.value = String(prevWeek.year);
        }
        if (uploadMonth) uploadMonth.value = String(prevWeek.monthIdx);
        preferredWeekKey = prevWeek.key;
    } else if (activeAtrSubView === 'monthly') {
        const yVal = document.getElementById('atr-monthly-year')?.value;
        if (uploadYear && yVal) uploadYear.value = yVal;
    } else if (activeAtrSubView === 'monitoring') {
        const mVal = document.getElementById('atr-monitoring-month')?.value;
        const yVal = document.getElementById('atr-monitoring-year')?.value;
        if (uploadMonth && mVal) uploadMonth.value = mVal;
        if (uploadYear && yVal) uploadYear.value = yVal;
    }

    resetAtrUploadState();
    populateAtrUploadWeekOptions(preferredWeekKey);
    toggleAtrUploadTargetFields();
    const modal = document.getElementById('modal-atr-upload');
    if (modal) {
        modal.classList.remove('hidden');
        modal.classList.add('flex');
    }
}

function closeAtrUploadModal() {
    const modal = document.getElementById('modal-atr-upload');
    if (modal) {
        modal.classList.add('hidden');
        modal.classList.remove('flex');
    }
}

let activeAbsensiSubView = 'monitoring';

function ensureAbsensiDownloadButton() {
    if (typeof document === 'undefined') return null;
    let dlBtn = document.getElementById('btn-absensi-download');
    if (dlBtn) return dlBtn;

    const uploadBtn = document.getElementById('btn-absensi-open-upload');
    const totalEl = document.getElementById('absensi-count-total');
    if (!uploadBtn && !totalEl) return null;

    dlBtn = document.createElement('button');
    dlBtn.type = 'button';
    dlBtn.id = 'btn-absensi-download';
    dlBtn.setAttribute('onclick', 'downloadActiveAbsensiExcel()');
    dlBtn.title = 'Download data Absensi yang sedang tampil ke Excel (.xlsx)';
    dlBtn.className = 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 text-xs font-semibold transition-colors';
    dlBtn.innerHTML = '<i class="fa-solid fa-download text-teal-600"></i><span id="btn-absensi-download-label">Download Absensi</span>';

    if (uploadBtn && uploadBtn.parentNode) {
        uploadBtn.parentNode.insertBefore(dlBtn, uploadBtn);
    } else if (totalEl && totalEl.parentNode) {
        totalEl.parentNode.appendChild(dlBtn);
    }

    syncAbsensiDownloadButtonLabel();
    if (typeof syncMobileActionGroupVisibility === 'function') {
        syncMobileActionGroupVisibility();
    }
    return dlBtn;
}

function syncAbsensiDownloadButtonLabel() {
    const dlBtn = document.getElementById('btn-absensi-download');
    const dlLbl = document.getElementById('btn-absensi-download-label');
    const isMonthly = activeAbsensiSubView === 'monthly';
    if (dlLbl) {
        dlLbl.textContent = isMonthly ? 'Download Monthly' : 'Download Absensi';
    }
    if (dlBtn) {
        dlBtn.title = isMonthly
            ? 'Download data Absensi Monthly yang sedang tampil ke Excel (.xlsx)'
            : 'Download data Monitoring Absensi yang sedang tampil ke Excel (.xlsx)';
    }
}

function switchAbsensiSubView(view) {
    if (view === 'upload') {
        openAbsensiUploadModal();
        return;
    }
    const views = ['monitoring', 'monthly'];
    activeAbsensiSubView = views.includes(view) ? view : 'monitoring';
    const activeBtn = 'px-3 py-1.5 rounded-lg text-xs font-semibold bg-white text-teal-600 shadow-sm transition-all inline-flex items-center gap-1.5';
    const inactiveBtn = 'px-3 py-1.5 rounded-lg text-xs font-medium text-gray-600 hover:text-gray-800 transition-all inline-flex items-center gap-1.5';

    views.forEach(v => {
        const panel = document.getElementById(`absensi-view-${v}`);
        const btn = document.getElementById(`btn-absensi-view-${v}`);
        if (panel) {
            if (v === activeAbsensiSubView) { panel.classList.remove('hidden'); panel.classList.add('flex'); }
            else { panel.classList.add('hidden'); panel.classList.remove('flex'); }
        }
        if (btn) btn.className = v === activeAbsensiSubView ? activeBtn : inactiveBtn;
    });

    ensureAbsensiDownloadButton();
    ensureAbsensiReportSidePanel();
    syncAbsensiDownloadButtonLabel();

    // Sembunyikan tombol Upload Absensi & toggle Report Absensi saat berada di tab Absensi Monthly (Download tetap selalu tampil)
    const uploadBtn = document.getElementById('btn-absensi-open-upload');
    if (uploadBtn) {
        const showUpload = activeAbsensiSubView === 'monitoring';
        uploadBtn.classList.toggle('hidden', !showUpload);
        uploadBtn.classList.toggle('inline-flex', showUpload);
    }
    const reportToggleBtn = document.getElementById('btn-toggle-absensi-report');
    if (reportToggleBtn) {
        const showReportBtn = activeAbsensiSubView === 'monitoring';
        reportToggleBtn.classList.toggle('hidden', !showReportBtn);
        reportToggleBtn.classList.toggle('inline-flex', showReportBtn);
    }
    if (typeof syncMobileActionGroupVisibility === 'function') {
        syncMobileActionGroupVisibility();
    }

    if (activeAbsensiSubView === 'monitoring') renderPerformaManpower('absensi-monitoring');
    if (activeAbsensiSubView === 'monthly') renderAbsensiMonthlyTable();
}

function openAbsensiUploadModal() {
    resetAbsensiUploadState();
    const modal = document.getElementById('modal-absensi-upload');
    if (modal) {
        modal.classList.remove('hidden');
        modal.classList.add('flex');
    }
}

function closeAbsensiUploadModal() {
    const modal = document.getElementById('modal-absensi-upload');
    if (modal) {
        modal.classList.add('hidden');
        modal.classList.remove('flex');
    }
}

function toggleAtrSort(column) {
    if (atrSortState.column !== column) atrSortState = { column, direction: 'desc' };
    else if (atrSortState.direction === 'desc') atrSortState = { column, direction: 'asc' };
    else atrSortState = { column: null, direction: 'none' };

    document.querySelectorAll('[data-atr-sort-icon]').forEach(icon => {
        const col = icon.getAttribute('data-atr-sort-icon');
        icon.className = 'fa-solid text-[9px] transition-colors';
        if (atrSortState.column === col && atrSortState.direction === 'desc') icon.classList.add('fa-sort-down', 'text-teal-600');
        else if (atrSortState.column === col && atrSortState.direction === 'asc') icon.classList.add('fa-sort-up', 'text-teal-600');
        else icon.classList.add('fa-sort', 'text-gray-300');
    });
    renderPerformaManpower();
}

function toggleAbsensiSort(column) {
    if (absensiSortState.column !== column) absensiSortState = { column, direction: 'desc' };
    else if (absensiSortState.direction === 'desc') absensiSortState = { column, direction: 'asc' };
    else absensiSortState = { column: null, direction: 'none' };

    document.querySelectorAll('[data-absensi-sort-icon]').forEach(icon => {
        const col = icon.getAttribute('data-absensi-sort-icon');
        icon.className = 'fa-solid text-[9px] transition-colors';
        if (absensiSortState.column === col && absensiSortState.direction === 'desc') icon.classList.add('fa-sort-down', 'text-teal-600');
        else if (absensiSortState.column === col && absensiSortState.direction === 'asc') icon.classList.add('fa-sort-up', 'text-teal-600');
        else icon.classList.add('fa-sort', 'text-gray-300');
    });
    renderPerformaManpower();
}

function populateAtrMonitoringPeriodOptions() {
    const weekSel = document.getElementById('atr-monitoring-week');
    const yearVal = parseInt(document.getElementById('atr-monitoring-year')?.value || String(new Date().getFullYear()), 10);
    if (weekSel) {
        const weeks = getAvailableCalendarWeeks(yearVal).slice().reverse();
        const currWeek = getCurrentCalendarWeekInfo();
        const prev = weekSel.value;
        weekSel.innerHTML = weeks.map(w => `<option value="${w.key}">${w.label} (${w.shortRange})${w.key === currWeek.key ? ' • MTD' : ''}</option>`).join('');
        if (prev && weeks.some(w => w.key === prev)) weekSel.value = prev;
        else if (weeks.some(w => w.key === currWeek.key)) weekSel.value = currWeek.key;
    }
    const glList = document.getElementById('bapak-asuh-gl-list');
    if (glList) {
        glList.innerHTML = getGroupLeaderManpowerList()
            .map(gl => `<option value="${escapeHtml(gl.nama)}">`)
            .join('');
    }
}

function onAtrMonitoringModeChange() {
    const mode = document.getElementById('atr-monitoring-mode')?.value || 'weekly';
    const weekSel = document.getElementById('atr-monitoring-week');
    const monthSel = document.getElementById('atr-monitoring-month');
    const yearSel = document.getElementById('atr-monitoring-year');
    if (mode === 'monthly') {
        if (weekSel) weekSel.classList.add('hidden');
        if (monthSel) monthSel.classList.remove('hidden');
        if (yearSel) yearSel.classList.remove('hidden');
    } else {
        if (weekSel) weekSel.classList.remove('hidden');
        if (monthSel) monthSel.classList.add('hidden');
        if (yearSel) yearSel.classList.add('hidden');
    }
    syncAtrUploadButtonLabel();
    renderPerformaManpower();
}

function getBapakAsuhCellId(mpId, scope = 'monitoring') {
    const id = Number(mpId);
    if (scope === 'weekly') return `atr-weekly-bapak-asuh-cell-${id}`;
    if (scope === 'monthly') return `atr-monthly-bapak-asuh-cell-${id}`;
    return `atr-bapak-asuh-cell-${id}`;
}

function getBapakAsuhInputId(mpId, scope = 'monitoring') {
    const id = Number(mpId);
    if (scope === 'weekly') return `atr-weekly-bapak-asuh-input-${id}`;
    if (scope === 'monthly') return `atr-monthly-bapak-asuh-input-${id}`;
    return `atr-bapak-asuh-input-${id}`;
}

function syncAllBapakAsuhCellsForMp(mpId, val) {
    ['monitoring', 'weekly', 'monthly'].forEach(sc => {
        const el = document.getElementById(getBapakAsuhCellId(mpId, sc));
        if (el) el.innerHTML = renderBapakAsuhDisplayHtml(mpId, val, sc);
    });
}

function getBapakAsuhSupervisorOptions() {
    const list = typeof getGroupLeaderManpowerList === 'function'
        ? getGroupLeaderManpowerList(true)
        : (Array.isArray(manpowerState) ? manpowerState.filter(mp => {
            const role = String(mp.jabatan || '').trim().toLowerCase();
            return role === 'section' || role.includes('section head') || role.includes('group leader') || role === 'gl' || role.includes('pengawas');
        }) : []);
    const seen = new Set();
    const result = [];
    list.forEach(gl => {
        const nama = String(gl?.nama || '').trim();
        const key = nama.toLowerCase();
        if (!nama || seen.has(key)) return;
        seen.add(key);
        const jab = String(gl?.jabatan || '').trim();
        result.push({ nama, jabatan: jab });
    });
    return result;
}

function renderBapakAsuhDisplayHtml(mpId, val, scope = 'monitoring') {
    const clean = String(val || '').trim();
    const label = clean ? escapeHtml(clean) : '-';
    const cls = clean
        ? 'text-gray-800 hover:text-teal-700 hover:underline'
        : 'text-gray-400 hover:text-teal-600';
    return `
                <button
                    type="button"
                    onclick="startEditBapakAsuhCell(${Number(mpId)}, '${scope}')"
                    title="${clean ? 'Klik untuk pilih Bapak Asuh (GL / Section)' : 'Klik untuk pilih Bapak Asuh dari daftar GL / Section'}"
                    class="inline-flex items-center min-w-[44px] py-0.5 rounded px-1.5 -mx-1.5 hover:bg-teal-50 transition-colors cursor-pointer ${cls}"
                >${label}</button>
            `;
}

function startEditBapakAsuhCell(mpId, scope = 'monitoring') {
    const cellEl = document.getElementById(getBapakAsuhCellId(mpId, scope));
    const mp = manpowerState.find(m => Number(m.id) === Number(mpId));
    if (!cellEl || !mp) return;

    const prevVal = String(mp.bapak_asuh || '').trim();
    const prevKey = prevVal.toLowerCase();
    const inputId = getBapakAsuhInputId(mpId, scope);
    const options = getBapakAsuhSupervisorOptions();
    const hasPrevInList = prevVal && options.some(o => o.nama.toLowerCase() === prevKey);

    const optionsHtml = [
        `<option value="">Pilih Bapak Asuh</option>`,
        ...(prevVal && !hasPrevInList ? [`<option value="${escapeHtml(prevVal)}" selected>${escapeHtml(prevVal)}</option>`] : []),
        ...options.map(o => {
            const selectedAttr = (prevKey && o.nama.toLowerCase() === prevKey) ? ' selected' : '';
            const roleTag = o.jabatan ? ` (${o.jabatan})` : '';
            return `<option value="${escapeHtml(o.nama)}"${selectedAttr}>${escapeHtml(o.nama)}${escapeHtml(roleTag)}</option>`;
        })
    ].join('');

    cellEl.innerHTML = `
                <select
                    id="${inputId}"
                    data-prev-val="${escapeHtml(prevVal)}"
                    onchange="commitBapakAsuhEdit(${Number(mpId)}, '${scope}')"
                    onkeydown="handleBapakAsuhKeydown(event, ${Number(mpId)}, '${scope}')"
                    onblur="commitBapakAsuhEdit(${Number(mpId)}, '${scope}')"
                    class="w-44 max-w-[190px] px-2 py-0.5 rounded-lg border border-teal-400 bg-white text-[10px] text-gray-800 focus:outline-none focus:ring-2 focus:ring-teal-500 cursor-pointer"
                >${optionsHtml}</select>
            `;
    const inputEl = document.getElementById(inputId);
    if (inputEl) {
        inputEl.focus();
        try {
            if (typeof inputEl.showPicker === 'function') inputEl.showPicker();
        } catch (_) { /* abaikan bila browser tidak mengizinkan auto-open picker */ }
    }
}

function handleBapakAsuhKeydown(event, mpId, scope = 'monitoring') {
    const inputId = getBapakAsuhInputId(mpId, scope);
    if (event.key === 'Enter') {
        event.preventDefault();
        commitBapakAsuhEdit(mpId, scope);
    } else if (event.key === 'Escape') {
        event.preventDefault();
        const inputEl = document.getElementById(inputId);
        const prevVal = inputEl ? (inputEl.getAttribute('data-prev-val') || '') : '';
        if (inputEl) inputEl.dataset.cancelled = '1';
        const mp = manpowerState.find(m => Number(m.id) === Number(mpId));
        if (mp) mp.bapak_asuh = prevVal;
        syncAllBapakAsuhCellsForMp(mpId, prevVal);
    }
}

function commitBapakAsuhEdit(mpId, scope = 'monitoring') {
    const inputId = getBapakAsuhInputId(mpId, scope);
    const inputEl = document.getElementById(inputId);
    if (!inputEl || inputEl.dataset.cancelled === '1' || inputEl.dataset.committed === '1') return;
    inputEl.dataset.committed = '1';
    const nextVal = String(inputEl.value || '').trim();
    const mp = manpowerState.find(m => Number(m.id) === Number(mpId));
    let changed = false;
    if (mp) {
        changed = String(mp.bapak_asuh || '').trim() !== nextVal;
        mp.bapak_asuh = nextVal;
        if (changed && typeof pushManpowerRowsToSupabase === 'function') {
            pushManpowerRowsToSupabase([mp]).then((ok) => {
                if (ok === null && typeof showToast === 'function') {
                    showToast('Gagal menyimpan Bapak Asuh ke Supabase. Periksa koneksi internet.', 'error');
                }
            }).catch(() => { });
        }
    }
    syncAllBapakAsuhCellsForMp(mpId, nextVal);
    if (changed) {
        if (typeof renderInputKpiPengawasTable === 'function') renderInputKpiPengawasTable();
        if (typeof renderDashboardKpiPengawas === 'function') renderDashboardKpiPengawas();
    }
}

let absensiColorFilter = 'all';

function setAbsensiColorFilter(mode) {
    const next = (mode === 'green' || mode === 'red') ? mode : 'all';
    absensiColorFilter = next;
    syncAbsensiColorFilterButtons();
    renderPerformaManpower('absensi-monitoring');
    if (typeof updateMobileFilterActiveDots === 'function') {
        updateMobileFilterActiveDots();
    }
}

function syncAbsensiColorFilterButtons() {
    document.querySelectorAll('#absensi-color-filter .abs-color-filter-btn').forEach(btn => {
        const val = btn.getAttribute('data-abs-color');
        const active = val === absensiColorFilter;
        if (val === 'all') {
            btn.className = active
                ? 'abs-color-filter-btn px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-white text-gray-900 shadow-xs transition-all'
                : 'abs-color-filter-btn px-2.5 py-1 rounded-lg text-[11px] font-medium text-gray-600 hover:text-gray-900 transition-all';
        } else if (val === 'green') {
            btn.className = active
                ? 'abs-color-filter-btn inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-emerald-600 text-white shadow-xs transition-all'
                : 'abs-color-filter-btn inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold text-emerald-700 hover:bg-emerald-50 transition-all';
            const cnt = btn.querySelector('#absensi-count-green');
            if (cnt) {
                cnt.className = active
                    ? 'px-1.5 py-0.2 rounded-full bg-white/25 text-white text-[9.5px] font-mono font-bold leading-tight'
                    : 'px-1.5 py-0.2 rounded-full bg-emerald-100 text-emerald-700 text-[9.5px] font-mono font-bold leading-tight';
            }
        } else if (val === 'red') {
            btn.className = active
                ? 'abs-color-filter-btn inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-red-600 text-white shadow-xs transition-all'
                : 'abs-color-filter-btn inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold text-red-700 hover:bg-red-50 transition-all';
            const cnt = btn.querySelector('#absensi-count-red');
            if (cnt) {
                cnt.className = active
                    ? 'px-1.5 py-0.2 rounded-full bg-white/25 text-white text-[9.5px] font-mono font-bold leading-tight'
                    : 'px-1.5 py-0.2 rounded-full bg-red-100 text-red-700 text-[9.5px] font-mono font-bold leading-tight';
            }
        }
    });
}

function resolveMonitoringAbsensiStatus(rec) {
    const rawStatus = String(rec?.status || '-').trim();
    const shift = String(rec?.shift || '-').trim().toUpperCase();
    // Status khusus/manual (Sakit, Izin, Cuti, OFF, Induksi, MCU, Training, Alpha) atau ada catatan validasi -> pertahankan
    const specialManualStatuses = ['Sakit', 'Izin', 'Cuti', 'OFF', 'Induksi', 'MCU', 'Training', 'Alpha'];
    if (specialManualStatuses.includes(rawStatus)) return rawStatus;
    if (rec?.note && (rawStatus === 'Sesuai' || rawStatus === 'Telat Absensi' || rawStatus === 'NC')) {
        return rawStatus;
    }
    if (shift === 'S1' || shift === 'S2') {
        const ev = evaluateAbsensiByShiftAndTime(shift, rec?.cekin || '');
        return ev.status;
    }
    return rawStatus || '-';
}

/**
 * Merender Monitoring ATR (Weekly / Monthly dari atrWeeklyState & atrMonthlyState) dan Monitoring Absensi Harian.
 */
function renderPerformaManpower(targetScope = 'all') {
    seedInitialPerformaHistory();
    const shouldRenderAtr = targetScope === 'all' || targetScope === 'atr-monitoring';
    const shouldRenderAbsensi = targetScope === 'all' || targetScope === 'absensi-monitoring';
    const weekSel = document.getElementById('atr-monitoring-week');
    if (weekSel && weekSel.options.length === 0) populateAtrMonitoringPeriodOptions();
    const currWeek = getCurrentCalendarWeekInfo();

    // --- 1. RENDER MONITORING ATR ---
    if (shouldRenderAtr) {
        const atrTbody = document.getElementById('performa-atr-tbody');
        const atrCountEl = document.getElementById('atr-sync-count');
        const atrQuery = (document.getElementById('atr-monitoring-search')?.value || '').trim().toLowerCase();
        const atrRoleFilter = document.getElementById('atr-role-filter')?.value || 'all';
        const atrMode = document.getElementById('atr-monitoring-mode')?.value || 'weekly';
        const selectedWeekKey = weekSel?.value || currWeek.key;
        const selectedMonthIdx = parseInt(document.getElementById('atr-monitoring-month')?.value ?? String(new Date().getMonth()), 10);
        const selectedYear = parseInt(document.getElementById('atr-monitoring-year')?.value ?? String(new Date().getFullYear()), 10);
        const weekMeta = getWeeksInYearSunSat(selectedYear).find(w => w.key === selectedWeekKey) || currWeek;
        const periodLabelDefault = atrMode === 'monthly'
            ? `${MONTH_NAMES_ID[selectedMonthIdx]} ${selectedYear}`
            : weekMeta.fullLabel;

        if (typeof seedInitialPunishmentHistory === 'function') seedInitialPunishmentHistory();

        let atrRows = manpowerState.map(mp => {
            const rec = atrMode === 'monthly'
                ? atrMonthlyState[`${mp.id}::${selectedYear}-${selectedMonthIdx}`]
                : atrWeeklyState[`${mp.id}::${selectedWeekKey}`];
            const hasAtr = rec && rec.atr !== null && rec.atr !== undefined && !isNaN(Number(rec.atr));
            const atrVal = hasAtr ? Number(rec.atr) : null;
            let monthPunishInfo = null;
            if (atrMode === 'monthly' && typeof evaluateEmployeeAtrPunishmentTimeline === 'function') {
                monthPunishInfo = evaluateEmployeeAtrPunishmentTimeline(mp.id, selectedYear).months[selectedMonthIdx] || null;
            }
            let rek = hasAtr ? (atrVal >= 98.5 ? 'Layak Skill Up' : 'Pembinaan ATR') : '-';
            if (monthPunishInfo) {
                if (monthPunishInfo.status === 'PENDING') rek = `Belum ${monthPunishInfo.requiredCode}`;
                else if (monthPunishInfo.status === 'GIVEN' && monthPunishInfo.givenAtrRecord) rek = `${monthPunishInfo.givenAtrRecord.tingkat} Diberikan`;
                else if (monthPunishInfo.status === 'PEMUTIHAN') rek = `Pemutihan ${monthPunishInfo.expiredCode}`;
            }
            const periodeText = (rec && rec.periode) ? rec.periode : periodLabelDefault;
            return {
                mp,
                nrp: mp.nrp,
                nama: mp.nama,
                jabatan: mp.jabatan || '-',
                perusahaan: mp.perusahaan || '-',
                atr: atrVal,
                nc: rec?.nc || 0,
                s: rec?.s || 0,
                i: rec?.i || 0,
                a: rec?.a || 0,
                periode: periodeText,
                rekomendasi: rek,
                monthPunishInfo,
                bapak_asuh: String(mp.bapak_asuh || '').trim()
            };
        }).filter(r => {
            if (atrRoleFilter !== 'all') {
                const matchedRole = typeof matchesMasterJabatan === 'function'
                    ? matchesMasterJabatan(r.jabatan, atrRoleFilter)
                    : String(r.jabatan || '').trim().toLowerCase() === String(atrRoleFilter).trim().toLowerCase();
                if (!matchedRole) return false;
            }
            if (atrQuery) {
                if (typeof matchesManpowerSearchQuery === 'function') {
                    if (!matchesManpowerSearchQuery(r.mp, atrQuery, `${r.periode} ${r.rekomendasi} ${r.bapak_asuh}`)) return false;
                } else {
                    const hay = `${r.nrp} ${r.nama} ${r.jabatan} ${r.perusahaan} ${r.periode} ${r.rekomendasi} ${r.bapak_asuh}`.toLowerCase();
                    if (!hay.includes(atrQuery)) return false;
                }
            }
            return true;
        });

        if (atrCountEl) atrCountEl.textContent = `Total Manpower: ${atrRows.length}`;

        if (atrSortState.column && atrSortState.direction !== 'none') {
            const col = atrSortState.column;
            const dir = atrSortState.direction === 'asc' ? 1 : -1;
            atrRows.sort((a, b) => {
                if (col === 'atr') return ((a.atr ?? -1) - (b.atr ?? -1)) * dir;
                return String(a[col] || '').toLowerCase().localeCompare(String(b[col] || ''), 'id') * dir;
            });
        }

        if (atrTbody) {
            const atrTableEl = atrTbody.closest('table');
            if (atrTableEl) atrTableEl.dataset.manualPagination = 'true';
            if (typeof window._atrMonPage !== 'number') window._atrMonPage = 1;
            if (typeof window._atrMonPageSize === 'undefined') window._atrMonPageSize = (typeof TABLE_PAGE_SIZE !== 'undefined') ? TABLE_PAGE_SIZE : 50;

            if (atrRows.length === 0) {
                window._atrMonPage = 1;
                atrTbody.innerHTML = '<tr><td colspan="8" class="py-10 text-center text-xs text-gray-400">Tidak ada data ATR yang cocok.</td></tr>';
                if (atrTableEl && typeof renderSharedPaginationBar === 'function') {
                    renderSharedPaginationBar(atrTableEl, 0, 1, window._atrMonPageSize, () => { });
                }
            } else {
                const atrPageSig = `${atrMode}|${atrRoleFilter}|${atrQuery}|${selectedWeekKey}|${selectedMonthIdx}|${selectedYear}|${atrRows.length}`;
                if (window._atrMonLastSig !== atrPageSig) {
                    window._atrMonPage = 1;
                    window._atrMonLastSig = atrPageSig;
                }
                const effAtrSize = typeof resolveEffectivePageSize === 'function'
                    ? resolveEffectivePageSize(window._atrMonPageSize, atrRows.length)
                    : (window._atrMonPageSize === 'all' ? Math.max(1, atrRows.length) : (parseInt(window._atrMonPageSize, 10) || 50));
                const totalAtrPages = Math.max(1, Math.ceil(atrRows.length / effAtrSize));
                if (window._atrMonPage > totalAtrPages) window._atrMonPage = totalAtrPages;
                if (window._atrMonPage < 1) window._atrMonPage = 1;
                const atrStart = (window._atrMonPage - 1) * effAtrSize;
                const pageAtrRows = atrRows.slice(atrStart, atrStart + effAtrSize);

                atrTbody.innerHTML = pageAtrRows.map(r => {
                    const outBadge = isPersonOutOfRoster(r.mp) ? ' <span class="text-red-600 font-semibold">(out)</span>' : '';
                    const atrOnClick = atrMode === 'monthly' && typeof openAtrMonthlyCellDetail === 'function'
                        ? `openAtrMonthlyCellDetail(${Number(r.mp.id)}, ${selectedYear}, ${selectedMonthIdx})`
                        : `openAtrDetailModal(${Number(r.mp.id)}, '${escapeJsString(r.periode)}', ${r.atr}, ${r.nc}, ${r.s}, ${r.i}, ${r.a})`;
                    const pendingIconHtml = (r.monthPunishInfo && r.monthPunishInfo.status === 'PENDING')
                        ? `<i class="fa-solid fa-circle-exclamation text-red-600 ml-1" title="Belum diberi ${escapeHtml(r.monthPunishInfo.requiredCode)}"></i>`
                        : '';
                    const atrHtml = r.atr !== null
                        ? `<button
                                    type="button"
                                    onclick="${atrOnClick}"
                                    class="font-mono font-semibold ${getAtrColorClass(r.atr)} hover:underline cursor-pointer inline-flex items-center"
                                    title="Klik untuk melihat detail alasan (NC / S / I / A)"
                                >${r.atr.toFixed(1)}%${pendingIconHtml}</button>`
                        : '<span class="font-mono text-gray-400">-</span>';
                    let rekBadgeHtml = '<span class="text-gray-400">-</span>';
                    if (r.monthPunishInfo && r.monthPunishInfo.status === 'PENDING') {
                        rekBadgeHtml = `<button type="button" onclick="openAtrMonthlyCellDetail(${Number(r.mp.id)}, ${selectedYear}, ${selectedMonthIdx})" class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-red-100 text-red-700 font-bold hover:bg-red-200 transition-colors cursor-pointer"><i class="fa-solid fa-circle-exclamation text-[9px]"></i><span>${escapeHtml(r.rekomendasi)}</span></button>`;
                    } else if (r.monthPunishInfo && r.monthPunishInfo.status === 'GIVEN') {
                        rekBadgeHtml = `<span class="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700 font-semibold"><i class="fa-solid fa-circle-check text-[9px]"></i><span>${escapeHtml(r.rekomendasi)}</span></span>`;
                    } else if (r.atr !== null) {
                        rekBadgeHtml = `<span class="px-2.5 py-0.5 rounded-full ${r.atr >= 98.5 ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}">${escapeHtml(r.rekomendasi)}</span>`;
                    }
                    return `
                            <tr class="bg-white even:bg-gray-50/60 hover:bg-teal-50/30 transition-colors">
                                <td class="py-3 px-4 font-mono text-gray-600 whitespace-nowrap">${escapeHtml(r.nrp)}</td>
                                <td class="py-3 px-4 text-gray-800 whitespace-nowrap">${escapeHtml(r.nama)}${outBadge}</td>
                                <td class="py-3 px-4 text-gray-600 whitespace-nowrap">${escapeHtml(r.jabatan)}</td>
                                <td class="py-3 px-4 text-gray-600 whitespace-nowrap">${escapeHtml(r.perusahaan)}</td>
                                <td class="py-3 px-4 whitespace-nowrap">${atrHtml}</td>
                                <td class="py-3 px-4 text-gray-600 whitespace-nowrap">${escapeHtml(r.periode)}</td>
                                <td class="py-3 px-4 whitespace-nowrap">${rekBadgeHtml}</td>
                                <td id="atr-bapak-asuh-cell-${Number(r.mp.id)}" class="py-3 px-4 whitespace-nowrap">${renderBapakAsuhDisplayHtml(r.mp.id, r.bapak_asuh)}</td>
                            </tr>
                        `;
                }).join('');

                if (atrTableEl && typeof renderSharedPaginationBar === 'function') {
                    renderSharedPaginationBar(atrTableEl, atrRows.length, window._atrMonPage, window._atrMonPageSize, (nextPage) => {
                        window._atrMonPage = nextPage;
                        renderPerformaManpower('atr-monitoring');
                        if (typeof syncBulkCheckboxesState === 'function') syncBulkCheckboxesState(atrTableEl);
                        if (typeof scrollTableContainerTop === 'function') scrollTableContainerTop(atrTableEl);
                    }, (nextSize) => {
                        window._atrMonPageSize = nextSize;
                        window._atrMonPage = 1;
                        renderPerformaManpower('atr-monitoring');
                        if (typeof syncBulkCheckboxesState === 'function') syncBulkCheckboxesState(atrTableEl);
                        if (typeof scrollTableContainerTop === 'function') scrollTableContainerTop(atrTableEl);
                    });
                }
            }
        }
    }

    // --- 2. RENDER MONITORING ABSENSI HARIAN ---
    if (shouldRenderAbsensi) {
        ensureAbsensiDownloadButton();
        ensureAbsensiReportSidePanel();
        syncAbsensiColorFilterButtons();
        const dateInput = document.getElementById('absensi-monitoring-date');
        if (dateInput && !dateInput.value) {
            dateInput.value = getTodayISO();
        }
        const activeDateIso = dateInput?.value || getTodayISO();
        const activeDateText = formatDateID(activeDateIso);
        const dateLabelEl = document.getElementById('absensi-today-date');
        if (dateLabelEl) dateLabelEl.textContent = activeDateText;

        const absQuery = (document.getElementById('absensi-monitoring-search')?.value || '').trim().toLowerCase();
        const shiftFilter = document.getElementById('absensi-shift-filter')?.value || 'all';

        const baseAbsRows = manpowerState.map(mp => {
            const rec = absensiRecordsState[`${mp.id}::${activeDateIso}`] || {
                mpId: mp.id,
                date: activeDateIso,
                code: '-',
                shift: '-',
                cekin: '',
                status: '-',
                note: ''
            };
            const resolvedStatus = resolveMonitoringAbsensiStatus(rec);
            return {
                mp,
                nrp: mp.nrp,
                nama: mp.nama,
                jabatan: mp.jabatan || '-',
                perusahaan: mp.perusahaan || '-',
                tanggal: activeDateIso,
                tanggalText: activeDateText,
                shift: rec.shift || '-',
                cekin: rec.cekin || '-',
                absensi_status: resolvedStatus,
                note: rec.note || ''
            };
        }).filter(r => {
            if (shiftFilter !== 'all' && r.shift !== shiftFilter) return false;
            if (absQuery) {
                if (typeof matchesManpowerSearchQuery === 'function') {
                    if (!matchesManpowerSearchQuery(r.mp, absQuery, `${r.cekin} ${r.absensi_status} ${r.note}`)) return false;
                } else {
                    const hay = `${r.nrp} ${r.nama} ${r.jabatan} ${r.perusahaan} ${r.cekin} ${r.absensi_status} ${r.note}`.toLowerCase();
                    if (!hay.includes(absQuery)) return false;
                }
            }
            return true;
        });

        const greenCount = baseAbsRows.filter(r => r.absensi_status === 'Sesuai').length;
        const redCount = baseAbsRows.filter(r => r.absensi_status === 'NC' || r.absensi_status === 'Telat Absensi').length;
        const greenCountEl = document.getElementById('absensi-count-green');
        const redCountEl = document.getElementById('absensi-count-red');
        if (greenCountEl) greenCountEl.textContent = String(greenCount);
        if (redCountEl) redCountEl.textContent = String(redCount);

        let absRows = baseAbsRows.filter(r => {
            if (absensiColorFilter === 'green') return r.absensi_status === 'Sesuai';
            if (absensiColorFilter === 'red') return r.absensi_status === 'NC' || r.absensi_status === 'Telat Absensi';
            return true;
        });

        const totalMpEl = document.getElementById('absensi-count-total');
        if (totalMpEl) totalMpEl.textContent = `Total MP: ${absRows.length}`;

        if (absensiSortState.column && absensiSortState.direction !== 'none') {
            const col = absensiSortState.column;
            const dir = absensiSortState.direction === 'asc' ? 1 : -1;
            absRows.sort((a, b) => String(a[col] || '').toLowerCase().localeCompare(String(b[col] || '').toLowerCase(), 'id') * dir);
        }

        const absTbody = document.getElementById('performa-absensi-tbody');
        if (absTbody) {
            const absTableEl = absTbody.closest('table');
            if (absTableEl) absTableEl.dataset.manualPagination = 'true';
            if (typeof window._absMonPage !== 'number') window._absMonPage = 1;
            if (typeof window._absMonPageSize === 'undefined') window._absMonPageSize = (typeof TABLE_PAGE_SIZE !== 'undefined') ? TABLE_PAGE_SIZE : 50;

            if (absRows.length === 0) {
                window._absMonPage = 1;
                absTbody.innerHTML = '<tr><td colspan="7" class="py-10 text-center text-xs text-gray-400">Tidak ada data absensi yang cocok.</td></tr>';
                if (absTableEl && typeof renderSharedPaginationBar === 'function') {
                    renderSharedPaginationBar(absTableEl, 0, 1, window._absMonPageSize, () => { });
                }
            } else {
                const absPageSig = `${activeDateIso}|${shiftFilter}|${absensiColorFilter}|${absQuery}|${absRows.length}`;
                if (window._absMonLastSig !== absPageSig) {
                    window._absMonPage = 1;
                    window._absMonLastSig = absPageSig;
                }
                const effAbsSize = typeof resolveEffectivePageSize === 'function'
                    ? resolveEffectivePageSize(window._absMonPageSize, absRows.length)
                    : (window._absMonPageSize === 'all' ? Math.max(1, absRows.length) : (parseInt(window._absMonPageSize, 10) || 50));
                const totalAbsPages = Math.max(1, Math.ceil(absRows.length / effAbsSize));
                if (window._absMonPage > totalAbsPages) window._absMonPage = totalAbsPages;
                if (window._absMonPage < 1) window._absMonPage = 1;
                const absStart = (window._absMonPage - 1) * effAbsSize;
                const pageAbsRows = absRows.slice(absStart, absStart + effAbsSize);

                absTbody.innerHTML = pageAbsRows.map(r => {
                    const outBadge = isPersonOutOfRoster(r.mp) ? ' <span class="text-red-600 font-semibold">(out)</span>' : '';
                    const stBadgeCls = getAbsensiStatusBadgeClass(r.absensi_status);
                    const isRedAbs = r.absensi_status === 'Telat Absensi' || r.absensi_status === 'NC';
                    const cekinColor = r.absensi_status === 'Sesuai'
                        ? 'text-emerald-600 font-semibold'
                        : (isRedAbs ? 'text-red-600 font-semibold' : 'text-gray-500');
                    const shiftHint = r.shift === 'S1' ? ' (S1)' : (r.shift === 'S2' ? ' (S2)' : '');

                    return `
                            <tr class="bg-white even:bg-gray-50/60 hover:bg-teal-50/30 transition-colors">
                                <td class="py-3 px-4 font-mono text-gray-600 whitespace-nowrap">${escapeHtml(r.nrp)}</td>
                                <td class="py-3 px-4 text-gray-800 whitespace-nowrap">${escapeHtml(r.nama)}${outBadge}</td>
                                <td class="py-3 px-4 text-gray-600 whitespace-nowrap">${escapeHtml(r.jabatan)}</td>
                                <td class="py-3 px-4 text-gray-600 whitespace-nowrap">${escapeHtml(r.perusahaan)}</td>
                                <td class="py-3 px-4 text-gray-600 whitespace-nowrap">${escapeHtml(r.tanggalText)}</td>
                                <td class="py-3 px-4 font-mono ${cekinColor} whitespace-nowrap">${escapeHtml(r.cekin)}${shiftHint}</td>
                                <td class="py-3 px-4 whitespace-nowrap">
                                    <button
                                        type="button"
                                        onclick="openEditAbsensiModal(${Number(r.mp.id)}, '${activeDateIso}')"
                                        title="Klik status untuk validasi / edit"
                                        class="px-2.5 py-0.5 rounded-full ${stBadgeCls} hover:ring-2 hover:ring-teal-300 transition-all cursor-pointer"
                                    >${escapeHtml(r.absensi_status)}</button>
                                    ${r.note ? `<p class="text-[8.5px] text-gray-400 mt-0.5">${escapeHtml(r.note)}</p>` : ''}
                                </td>
                            </tr>
                        `;
                }).join('');

                if (absTableEl && typeof renderSharedPaginationBar === 'function') {
                    renderSharedPaginationBar(absTableEl, absRows.length, window._absMonPage, window._absMonPageSize, (nextPage) => {
                        window._absMonPage = nextPage;
                        renderPerformaManpower('absensi-monitoring');
                        if (typeof syncBulkCheckboxesState === 'function') syncBulkCheckboxesState(absTableEl);
                        if (typeof scrollTableContainerTop === 'function') scrollTableContainerTop(absTableEl);
                    }, (nextSize) => {
                        window._absMonPageSize = nextSize;
                        window._absMonPage = 1;
                        renderPerformaManpower('absensi-monitoring');
                        if (typeof syncBulkCheckboxesState === 'function') syncBulkCheckboxesState(absTableEl);
                        if (typeof scrollTableContainerTop === 'function') scrollTableContainerTop(absTableEl);
                    });
                }
            }
        }

        // Render Layar Report Absensi Kanan (Khusus Karyawan Abnormal: NC -> Izin -> Sakit -> Telat, lalu Jabatan A-Z, Nama A-Z)
        renderAbsensiReportPanel(baseAbsRows, activeDateIso, shiftFilter);
    }

    if (targetScope !== 'all') return;

    // Sinkronkan sub-tab weekly & monthly bila sedang terbuka
    renderAtrWeeklyTable();
    renderAtrMonthlyTable();
    renderAbsensiMonthlyTable();
}

/* =====================================================================
 * LAYAR KANAN REPORT ABSENSI HARIAN (SEPERTI PANEL KANAN ROSTER)
 * - Menampilkan khusus karyawan dengan absensi abnormal:
 *   Prioritas urutan: NC -> Izin -> Sakit -> Telat (-> Alpha), lalu Nama A-Z
 * - Format tabel rapi siap screenshot untuk laporan ke grup atasan
 * ===================================================================== */
let absensiReportPanelOpen = true;
const absensiReportSwipeState = { active: false, startX: 0, moved: false, suppressClick: false };

function formatReportDateLongID(isoDate, upperCase = false) {
    const clean = String(isoDate || '').trim();
    const m = clean.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) {
        const fallback = typeof formatDateID === 'function' ? formatDateID(clean) : clean;
        return upperCase ? String(fallback || '-').toUpperCase() : String(fallback || '-');
    }
    const day = m[3];
    const monthIdx = Math.max(0, Math.min(11, parseInt(m[2], 10) - 1));
    const year = m[1];
    const monthNames = (typeof MONTH_NAMES_ID !== 'undefined' && Array.isArray(MONTH_NAMES_ID))
        ? MONTH_NAMES_ID
        : ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
    const monthName = monthNames[monthIdx] || m[2];
    const text = `${day} ${monthName} ${year}`;
    return upperCase ? text.toUpperCase() : text;
}

function getAbsensiAbnormalPriority(status) {
    const clean = String(status || '').trim().toLowerCase();
    if (clean === 'nc') return 1;
    if (clean === 'izin') return 2;
    if (clean === 'sakit') return 3;
    if (clean === 'telat absensi' || clean === 'telat') return 4;
    if (clean === 'alpha') return 5;
    return 0;
}

function formatAbsensiReportStatusLabel(status) {
    const clean = String(status || '').trim();
    const low = clean.toLowerCase();
    if (low === 'nc') return 'NC';
    if (low === 'izin') return 'Izin';
    if (low === 'sakit') return 'Sakit';
    if (low === 'telat absensi' || low === 'telat') return 'Telat';
    if (low === 'alpha') return 'Alpha';
    return clean || '-';
}

function getAbsensiReportStatusClass(status) {
    const low = String(status || '').trim().toLowerCase();
    if (low === 'nc') return 'abs-rep-st-nc';
    if (low === 'izin') return 'abs-rep-st-izin';
    if (low === 'sakit') return 'abs-rep-st-sakit';
    if (low === 'telat absensi' || low === 'telat') return 'abs-rep-st-telat';
    if (low === 'alpha') return 'abs-rep-st-alpha';
    return '';
}

function ensureAbsensiReportSidePanel() {
    if (typeof document === 'undefined') return null;

    // 1. Pastikan tombol toggle di bar header Monitoring Absensi tersedia (langsung terlihat 1-tap di Desktop & HP)
    let toggleBtn = document.getElementById('btn-toggle-absensi-report');
    if (!toggleBtn) {
        const totalEl = document.getElementById('absensi-count-total');
        const uploadBtn = document.getElementById('btn-absensi-open-upload');
        const host = totalEl?.parentNode || uploadBtn?.parentNode;
        if (host) {
            toggleBtn = document.createElement('button');
            toggleBtn.type = 'button';
            toggleBtn.id = 'btn-toggle-absensi-report';
            toggleBtn.setAttribute('onclick', 'toggleAbsensiReportPanel()');
            toggleBtn.title = 'Tampilkan / Sembunyikan Layar Report Absensi Abnormal';
            toggleBtn.className = 'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-800 text-xs font-semibold transition-colors';
            toggleBtn.innerHTML = `
                <i class="fa-solid fa-table-list"></i>
                <span>Report Absensi</span>
                <span id="absensi-report-toggle-badge" class="px-1.5 py-0.2 rounded-full bg-red-500 text-white text-[9.5px] font-bold">0</span>
            `;
            host.appendChild(toggleBtn);
        }
    }

    // 2. Pastikan struktur split (kiri: tabel monitoring, kanan: drawer report) di #absensi-view-monitoring
    const monWrap = document.getElementById('absensi-view-monitoring');
    if (!monWrap) return null;

    let drawerWrap = document.getElementById('absensi-report-drawer-wrap');
    if (!drawerWrap) {
        const isHiddenNow = monWrap.classList.contains('hidden');
        // Ubah container #absensi-view-monitoring menjadi split layout seperti Roster
        monWrap.className = `${isHiddenNow ? 'hidden' : 'flex'} flex-1 flex-col xl:flex-row gap-3 min-h-0`;

        const leftCard = document.createElement('div');
        leftCard.id = 'absensi-monitoring-table-card';
        leftCard.className = 'flex-1 min-w-0 flex flex-col bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden';
        while (monWrap.firstChild) {
            leftCard.appendChild(monWrap.firstChild);
        }
        monWrap.appendChild(leftCard);

        drawerWrap = document.createElement('div');
        drawerWrap.id = 'absensi-report-drawer-wrap';
        drawerWrap.className = 'pantau-side-report-wrap pantau-abs-report-wrap relative xl:sticky xl:top-[58px] xl:self-start shrink-0 flex flex-col xl:flex-row items-stretch max-h-[82vh] xl:max-h-[calc(100vh-110px)]';
        drawerWrap.innerHTML = `
            <button type="button" id="absensi-report-slide-handle"
                onmousedown="handleAbsensiReportSlideStart(event)"
                ontouchstart="handleAbsensiReportSlideStart(event)"
                onclick="handleAbsensiReportSlideClick(event)"
                title="Klik atau geser ke kanan untuk menutup / ke kiri untuk membuka Layar Report Absensi"
                class="pantau-side-report-handle hidden xl:flex flex-col items-center justify-center gap-1.5 self-center -mr-px z-10 w-6 py-4 rounded-l-xl bg-white hover:bg-blue-50 border border-r-0 border-gray-200 hover:border-blue-300 shadow-sm text-gray-500 hover:text-blue-700 cursor-ew-resize transition-colors shrink-0">
                <i id="absensi-report-slide-icon" class="fa-solid fa-chevron-right text-[10px] transition-transform duration-300"></i>
                <span id="absensi-report-handle-badge" class="hidden px-1 py-0.5 rounded-full bg-red-500 text-white text-[8px] font-bold leading-none">0</span>
            </button>

            <div id="absensi-report-panel-clip"
                class="pantau-side-report-clip w-full xl:w-[465px] 2xl:w-[500px] max-h-[82vh] xl:max-h-[calc(100vh-110px)] opacity-100 overflow-hidden flex">
                <aside id="absensi-report-panel"
                    class="pantau-side-report-panel w-full xl:w-[465px] xl:min-w-[465px] 2xl:w-[500px] 2xl:min-w-[500px] shrink-0 flex flex-col bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden max-h-[82vh] xl:max-h-[calc(100vh-110px)] translate-x-0">
                    <div onmousedown="handleAbsensiReportSlideStart(event)"
                        ontouchstart="handleAbsensiReportSlideStart(event)"
                        class="pantau-side-report-chrome px-3.5 py-2 border-b border-gray-100 bg-gray-50/70 flex items-center justify-between gap-2 shrink-0 select-none cursor-grab active:cursor-grabbing">
                        <div class="min-w-0">
                            <h3 class="text-xs font-bold text-gray-800 flex items-center gap-1.5">
                                <i class="fa-solid fa-clipboard-list text-blue-600"></i>
                                <span class="truncate">Layar Report Absensi</span>
                            </h3>
                            <p id="absensi-report-meta-label" class="text-[9.5px] text-gray-500 truncate mt-0.5">
                                Khusus karyawan abnormal (NC, Izin, Sakit, Telat)
                            </p>
                        </div>
                        <div class="flex items-center gap-1.5 shrink-0">
                            <span id="absensi-report-total-badge"
                                class="px-2 py-0.5 rounded-full bg-red-100 text-red-700 text-[10px] font-bold shrink-0">0</span>
                            <button type="button" onclick="setAbsensiReportPanelOpen(false)"
                                title="Geser tutup ke kanan"
                                class="w-6 h-6 rounded-lg bg-white hover:bg-gray-200 border border-gray-200 text-gray-500 hover:text-gray-800 flex items-center justify-center transition-colors">
                                <i class="fa-solid fa-angles-right text-[10px]"></i>
                            </button>
                        </div>
                    </div>

                    <div class="flex-1 min-h-0 overflow-y-auto overflow-x-auto p-3">
                        <div id="absensi-report-capture-card" class="abs-report-capture-card">
                            <div id="absensi-report-title" class="abs-report-title">
                                REPORT ABSENSI -
                            </div>
                            <div class="abs-report-table-wrap">
                                <table id="table-absensi-report" data-manual-pagination="true" class="abs-report-table">
                                    <thead>
                                        <tr>
                                            <th class="col-no">NO</th>
                                            <th class="col-nama">NAMA</th>
                                            <th class="col-jabatan">JABATAN</th>
                                            <th class="col-cekin">CEKIN</th>
                                            <th class="col-status">STATUS</th>
                                        </tr>
                                    </thead>
                                    <tbody id="absensi-report-tbody"></tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                </aside>
            </div>
        `;
        monWrap.appendChild(drawerWrap);
        setAbsensiReportPanelOpen(absensiReportPanelOpen);
    }

    return drawerWrap;
}

function setAbsensiReportPanelOpen(isOpen) {
    absensiReportPanelOpen = Boolean(isOpen);
    const wrap = document.getElementById('absensi-report-drawer-wrap');
    const icon = document.getElementById('absensi-report-slide-icon');
    const handle = document.getElementById('absensi-report-slide-handle');
    const handleBadge = document.getElementById('absensi-report-handle-badge');
    const toggleBtn = document.getElementById('btn-toggle-absensi-report');

    if (wrap) wrap.classList.toggle('is-collapsed', !absensiReportPanelOpen);
    if (icon) icon.classList.toggle('rotate-180', !absensiReportPanelOpen);
    if (handle) {
        handle.title = absensiReportPanelOpen
            ? 'Klik atau geser ke kanan untuk menutup Layar Report Absensi'
            : 'Klik atau geser ke kiri untuk membuka Layar Report Absensi';
    }
    if (handleBadge) {
        const count = Number(handleBadge.textContent || '0') || 0;
        handleBadge.classList.toggle('hidden', absensiReportPanelOpen || count <= 0);
    }
    if (toggleBtn) {
        toggleBtn.classList.toggle('ring-2', absensiReportPanelOpen);
        toggleBtn.classList.toggle('ring-blue-300', absensiReportPanelOpen);
    }
}

function scrollMainContainerToElement(el) {
    if (!el) return;
    const scroller = el.closest('main') || document.querySelector('#app-main-shell > main') || document.querySelector('main');
    if (scroller) {
        const sRect = scroller.getBoundingClientRect();
        const eRect = el.getBoundingClientRect();
        const targetTop = Math.max(0, scroller.scrollTop + (eRect.top - sRect.top) - 10);
        scroller.scrollTo({ top: targetTop, behavior: 'smooth' });
    }
}

function toggleAbsensiReportPanel() {
    ensureAbsensiReportSidePanel();
    const isNarrow = typeof window !== 'undefined' && window.innerWidth < 1280;
    if (isNarrow && absensiReportPanelOpen) {
        const wrap = document.getElementById('absensi-report-drawer-wrap');
        if (wrap) {
            const rect = wrap.getBoundingClientRect();
            if (rect.top > window.innerHeight * 0.72 || rect.bottom < 0) {
                scrollMainContainerToElement(wrap);
                return;
            }
        }
    }
    setAbsensiReportPanelOpen(!absensiReportPanelOpen);
    if (isNarrow && absensiReportPanelOpen) {
        setTimeout(() => {
            scrollMainContainerToElement(document.getElementById('absensi-report-drawer-wrap'));
        }, 80);
    }
}

function handleAbsensiReportSlideStart(event) {
    if (event.target?.closest('button[onclick*="setAbsensiReportPanelOpen"]')) return;
    const pt = event.touches ? event.touches[0] : event;
    if (!pt) return;
    absensiReportSwipeState.active = true;
    absensiReportSwipeState.startX = pt.clientX;
    absensiReportSwipeState.moved = false;
}

function handleAbsensiReportSlideClick(event) {
    if (absensiReportSwipeState.suppressClick) {
        absensiReportSwipeState.suppressClick = false;
        event.preventDefault();
        return;
    }
    toggleAbsensiReportPanel();
}

function processAbsensiReportSwipeMove(clientX) {
    if (!absensiReportSwipeState.active) return;
    const dx = clientX - absensiReportSwipeState.startX;
    if (Math.abs(dx) < 30) return;
    absensiReportSwipeState.moved = true;
    absensiReportSwipeState.active = false;
    absensiReportSwipeState.suppressClick = true;
    setTimeout(() => { absensiReportSwipeState.suppressClick = false; }, 120);
    if (dx > 0 && absensiReportPanelOpen) setAbsensiReportPanelOpen(false);
    else if (dx < 0 && !absensiReportPanelOpen) setAbsensiReportPanelOpen(true);
}

document.addEventListener('mousemove', (event) => {
    if (!absensiReportSwipeState.active) return;
    if ((event.buttons & 1) === 0) { absensiReportSwipeState.active = false; return; }
    processAbsensiReportSwipeMove(event.clientX);
});
document.addEventListener('mouseup', () => { absensiReportSwipeState.active = false; });
document.addEventListener('touchmove', (event) => {
    if (!absensiReportSwipeState.active) return;
    const touch = event.touches && event.touches[0];
    if (touch) processAbsensiReportSwipeMove(touch.clientX);
}, { passive: true });
document.addEventListener('touchend', () => { absensiReportSwipeState.active = false; });

function renderAbsensiReportPanel(baseRows, activeDateIso, shiftFilter) {
    ensureAbsensiReportSidePanel();
    const titleEl = document.getElementById('absensi-report-title');
    const tbodyEl = document.getElementById('absensi-report-tbody');
    const totalBadge = document.getElementById('absensi-report-total-badge');
    const toggleBadge = document.getElementById('absensi-report-toggle-badge');
    const handleBadge = document.getElementById('absensi-report-handle-badge');
    const metaEl = document.getElementById('absensi-report-meta-label');
    if (!tbodyEl) return;

    const dateUpper = formatReportDateLongID(activeDateIso, true);
    let shiftTitlePart = '';
    if (shiftFilter === 'S1') shiftTitlePart = ' SHIFT 1';
    else if (shiftFilter === 'S2') shiftTitlePart = ' SHIFT 2';
    else if (shiftFilter === '-') shiftTitlePart = ' NON-SHIFT';

    if (titleEl) {
        titleEl.innerHTML = `<span class="block leading-tight">REPORT ABSENSI${escapeHtml(shiftTitlePart)}</span><span class="block leading-tight mt-0.5">${escapeHtml(dateUpper)}</span>`;
    }

    const abnormalRows = (Array.isArray(baseRows) ? baseRows : [])
        .filter(r => getAbsensiAbnormalPriority(r.absensi_status) > 0)
        .sort((a, b) => {
            const pa = getAbsensiAbnormalPriority(a.absensi_status);
            const pb = getAbsensiAbnormalPriority(b.absensi_status);
            if (pa !== pb) return pa - pb;
            const jabCmp = String(a.jabatan || '').trim().localeCompare(String(b.jabatan || '').trim(), 'id', { sensitivity: 'base' });
            if (jabCmp !== 0) return jabCmp;
            return String(a.nama || '').localeCompare(String(b.nama || ''), 'id', { sensitivity: 'base' });
        });

    const count = abnormalRows.length;
    [totalBadge, toggleBadge, handleBadge].forEach(el => {
        if (!el) return;
        el.textContent = String(count);
    });
    if (handleBadge) {
        handleBadge.classList.toggle('hidden', absensiReportPanelOpen || count <= 0);
    }
    if (totalBadge) {
        totalBadge.className = count > 0
            ? 'px-2 py-0.5 rounded-full bg-red-100 text-red-700 text-[10px] font-bold shrink-0'
            : 'px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-bold shrink-0';
    }
    if (toggleBadge) {
        toggleBadge.className = count > 0
            ? 'px-1.5 py-0.2 rounded-full bg-red-500 text-white text-[9.5px] font-bold'
            : 'px-1.5 py-0.2 rounded-full bg-emerald-500 text-white text-[9.5px] font-bold';
    }
    if (metaEl) {
        const ncCount = abnormalRows.filter(r => getAbsensiAbnormalPriority(r.absensi_status) === 1).length;
        const izinCount = abnormalRows.filter(r => getAbsensiAbnormalPriority(r.absensi_status) === 2).length;
        const sakitCount = abnormalRows.filter(r => getAbsensiAbnormalPriority(r.absensi_status) === 3).length;
        const telatCount = abnormalRows.filter(r => getAbsensiAbnormalPriority(r.absensi_status) === 4).length;
        metaEl.textContent = count > 0
            ? `NC: ${ncCount} • Izin: ${izinCount} • Sakit: ${sakitCount} • Telat: ${telatCount}`
            : 'Tidak ada karyawan abnormal pada filter aktif';
    }

    if (count === 0) {
        tbodyEl.innerHTML = `
            <tr>
                <td colspan="5" class="abs-report-empty-cell">
                    <i class="fa-solid fa-circle-check text-emerald-500 mr-1.5"></i>
                    <span>Seluruh karyawan hadir sesuai (0 abnormal)</span>
                </td>
            </tr>
        `;
        return;
    }

    tbodyEl.innerHTML = abnormalRows.map((r, idx) => {
        const cekinDisplay = (r.cekin && String(r.cekin).trim() !== '' && String(r.cekin).trim() !== '-')
            ? String(r.cekin).trim()
            : '-';
        const statusLabel = formatAbsensiReportStatusLabel(r.absensi_status);
        const statusCls = getAbsensiReportStatusClass(r.absensi_status);
        return `
            <tr>
                <td class="col-no">${idx + 1}</td>
                <td class="col-nama">${escapeHtml(r.nama)}</td>
                <td class="col-jabatan">${escapeHtml(r.jabatan || '-')}</td>
                <td class="col-cekin">${escapeHtml(cekinDisplay)}</td>
                <td class="col-status"><span class="abs-rep-status-pill ${statusCls}">${escapeHtml(statusLabel)}</span></td>
            </tr>
        `;
    }).join('');
}

function getAbsensiStatusBadgeClass(status) {
    switch (status) {
        case 'Sesuai': return 'bg-emerald-100 text-emerald-700';
        case 'Telat Absensi': return 'bg-red-100 text-red-700';
        case 'NC': return 'bg-red-100 text-red-700';
        case 'Sakit': return 'bg-amber-100 text-amber-700';
        case 'Izin': return 'bg-amber-100 text-amber-700';
        case 'Cuti': return 'bg-blue-100 text-blue-700';
        case 'Induksi': return 'bg-orange-100 text-orange-700';
        case 'MCU': return 'bg-purple-100 text-purple-700';
        case 'Training': return 'bg-yellow-100 text-yellow-800';
        case 'OFF': return 'bg-red-100 text-red-700';
        case 'Alpha': return 'bg-red-100 text-red-700';
        default: return 'bg-gray-100 text-gray-500';
    }
}

/* ----- ATR WEEKLY (WEEK TAHUNAN MINGGU–SABTU DARI JANUARI) ----- */
function toggleAtrWeeklySort(column) {
    if (atrWeeklySortState.column !== column) atrWeeklySortState = { column, direction: 'desc' };
    else if (atrWeeklySortState.direction === 'desc') atrWeeklySortState.direction = 'asc';
    else atrWeeklySortState = { column: null, direction: 'none' };
    renderAtrWeeklyTable();
}

function renderAtrWeeklyTable() {
    seedInitialPerformaHistory();
    const thead = document.getElementById('atr-weekly-thead');
    const tbody = document.getElementById('atr-weekly-tbody');
    if (!thead || !tbody) return;

    const query = (document.getElementById('atr-weekly-search')?.value || '').trim().toLowerCase();
    const monthFilter = document.getElementById('atr-weekly-month')?.value ?? '10';
    const year = parseInt(document.getElementById('atr-weekly-year')?.value || '2026', 10);

    const allWeeks = getWeeksInYearSunSat(year);
    const weeks = monthFilter === 'all'
        ? allWeeks
        : allWeeks.filter(w => w.months.includes(parseInt(monthFilter, 10)));

    const getIconCls = (col) => {
        if (atrWeeklySortState.column === col && atrWeeklySortState.direction === 'desc') return 'fa-sort-down text-teal-600';
        if (atrWeeklySortState.column === col && atrWeeklySortState.direction === 'asc') return 'fa-sort-up text-teal-600';
        return 'fa-sort text-gray-300';
    };

    thead.innerHTML = `
                <tr class="bg-gray-50 text-[10px] font-normal text-gray-600">
                    <th onclick="toggleAtrWeeklySort('nama')" class="py-3 px-3 font-normal cursor-pointer select-none hover:bg-gray-100 transition-colors whitespace-nowrap sticky left-0 bg-gray-50 z-20 w-[136px] min-w-[136px] max-w-[136px] border-b border-r border-gray-200/70">
                        <div class="flex items-center justify-between gap-2"><span>Nama / NRP</span><i class="fa-solid ${getIconCls('nama')} text-[9px]"></i></div>
                    </th>
                    <th onclick="toggleAtrWeeklySort('jabatan')" class="py-3 px-3 font-normal cursor-pointer select-none hover:bg-gray-100 transition-colors whitespace-nowrap sm:sticky sm:left-[136px] bg-gray-50 z-20 w-[148px] min-w-[148px] max-w-[148px] border-b border-r border-gray-200 shadow-[4px_0_8px_-4px_rgba(0,0,0,0.08)]">
                        <div class="flex items-center justify-between gap-2"><span>Jabatan / Perusahaan</span><i class="fa-solid ${getIconCls('jabatan')} text-[9px]"></i></div>
                    </th>
                    <th onclick="toggleAtrWeeklySort('bapak_asuh')" class="py-3 px-3 font-normal cursor-pointer select-none hover:bg-gray-100 transition-colors whitespace-nowrap bg-gray-50 min-w-[128px] border-b border-r border-gray-100">
                        <div class="flex items-center justify-between gap-2"><span>Bapak Asuh</span><i class="fa-solid ${getIconCls('bapak_asuh')} text-[9px]"></i></div>
                    </th>
                    ${weeks.map(w => `
                        <th onclick="toggleAtrWeeklySort('${w.key}')" class="py-2.5 px-3 text-center font-normal cursor-pointer select-none hover:bg-gray-100 whitespace-nowrap bg-gray-50 border-b border-gray-100">
                            <div class="flex items-center justify-center gap-1"><span>${w.label}</span><i class="fa-solid ${getIconCls(w.key)} text-[8px]"></i></div>
                            <div class="text-[8px] text-gray-400 mt-0.5">${w.shortRange}</div>
                        </th>
                    `).join('')}
                </tr>
            `;

    let rows = manpowerState.filter(mp => {
        if (!query) return true;
        if (typeof matchesManpowerSearchQuery === 'function') {
            return matchesManpowerSearchQuery(mp, query, String(mp.bapak_asuh || ''));
        }
        return `${mp.nrp} ${mp.nama} ${mp.jabatan} ${mp.perusahaan} ${mp.domisili} ${mp.bapak_asuh || ''}`.toLowerCase().includes(query);
    });

    if (atrWeeklySortState.column && atrWeeklySortState.direction !== 'none') {
        const col = atrWeeklySortState.column;
        const dir = atrWeeklySortState.direction === 'asc' ? 1 : -1;
        rows = [...rows].sort((a, b) => {
            if (col === 'nama') return a.nama.localeCompare(b.nama, 'id') * dir;
            if (col === 'jabatan') return `${a.jabatan} ${a.perusahaan}`.localeCompare(`${b.jabatan} ${b.perusahaan}`, 'id') * dir;
            if (col === 'bapak_asuh') return String(a.bapak_asuh || '').localeCompare(String(b.bapak_asuh || ''), 'id') * dir;
            const vA = atrWeeklyState[`${a.id}::${col}`]?.atr ?? -1;
            const vB = atrWeeklyState[`${b.id}::${col}`]?.atr ?? -1;
            return (vA - vB) * dir;
        });
    }

    if (rows.length === 0) {
        tbody.innerHTML = `<tr><td colspan="${weeks.length + 3}" class="py-10 text-center text-xs text-gray-400">Tidak ada data ATR Weekly yang cocok.</td></tr>`;
        return;
    }

    tbody.innerHTML = rows.map((mp, idx) => {
        const rowBg = idx % 2 === 1 ? 'bg-gray-50' : 'bg-white';
        const outBadge = isPersonOutOfRoster(mp) ? ' <span class="text-red-600 font-semibold">(out)</span>' : '';
        return `
                    <tr class="group ${rowBg} hover:bg-teal-50 transition-colors">
                        <td class="py-3 px-3 whitespace-nowrap sticky left-0 z-10 ${rowBg} group-hover:bg-teal-50 w-[136px] min-w-[136px] max-w-[136px] border-b border-r border-gray-100 transition-colors">
                            <p class="text-gray-800 truncate">${escapeHtml(mp.nama)}${outBadge}</p>
                            <p class="font-mono text-[9px] text-teal-600 mt-0.5 truncate">${escapeHtml(mp.nrp)}</p>
                        </td>
                        <td class="py-3 px-3 whitespace-nowrap sm:sticky sm:left-[136px] z-10 ${rowBg} group-hover:bg-teal-50 w-[148px] min-w-[148px] max-w-[148px] border-b border-r border-gray-200/80 shadow-[4px_0_8px_-4px_rgba(0,0,0,0.06)] transition-colors">
                            <p class="text-gray-700 truncate">${escapeHtml(mp.jabatan || '-')}</p>
                            <p class="text-[9px] text-gray-400 mt-0.5 truncate">${escapeHtml(mp.perusahaan || '-')}${mp.domisili ? ` (${escapeHtml(mp.domisili)})` : ''}</p>
                        </td>
                        <td id="atr-weekly-bapak-asuh-cell-${Number(mp.id)}" class="py-3 px-3 whitespace-nowrap border-b border-r border-gray-100 min-w-[128px]">
                            ${renderBapakAsuhDisplayHtml(mp.id, mp.bapak_asuh, 'weekly')}
                        </td>
                        ${weeks.map(w => {
            const rec = atrWeeklyState[`${mp.id}::${w.key}`];
            if (!rec) return `<td class="py-3 px-3 text-center text-gray-300 border-b border-gray-100">-</td>`;
            const cls = getAtrColorClass(rec.atr);
            return `
                                <td class="py-3 px-3 text-center border-b border-gray-100 whitespace-nowrap">
                                    <button
                                        type="button"
                                        onclick="openAtrDetailModal(${Number(mp.id)}, '${escapeJsString(w.fullLabel)}', ${rec.atr}, ${rec.nc || 0}, ${rec.s || 0}, ${rec.i || 0}, ${rec.a || 0})"
                                        class="font-mono font-semibold ${cls} hover:underline cursor-pointer"
                                    >${Number(rec.atr).toFixed(1)}%</button>
                                </td>
                            `;
        }).join('')}
                    </tr>
                `;
    }).join('');
}

/* ----- ATR MONTHLY (JANUARI–DESEMBER + RATA-RATA 1 TAHUN) ----- */
function toggleAtrMonthlySort(column) {
    if (atrMonthlySortState.column !== column) atrMonthlySortState = { column, direction: 'desc' };
    else if (atrMonthlySortState.direction === 'desc') atrMonthlySortState.direction = 'asc';
    else atrMonthlySortState = { column: null, direction: 'none' };

    document.querySelectorAll('[data-atr-monthly-sort-icon]').forEach(icon => {
        const col = icon.getAttribute('data-atr-monthly-sort-icon');
        icon.className = 'fa-solid text-[8px] transition-colors';
        if (atrMonthlySortState.column === col && atrMonthlySortState.direction === 'desc') icon.classList.add('fa-sort-down', 'text-teal-600');
        else if (atrMonthlySortState.column === col && atrMonthlySortState.direction === 'asc') icon.classList.add('fa-sort-up', 'text-teal-600');
        else icon.classList.add('fa-sort', 'text-gray-300');
    });
    renderAtrMonthlyTable();
}

function renderAtrMonthlyTable() {
    seedInitialPerformaHistory();
    if (typeof seedInitialPunishmentHistory === 'function') seedInitialPunishmentHistory();
    const tbody = document.getElementById('atr-monthly-tbody');
    const year = parseInt(document.getElementById('atr-monthly-year')?.value || '2026', 10);
    if (typeof updateAtrPunishmentBadges === 'function') updateAtrPunishmentBadges(year);
    if (!tbody) return;

    const query = (document.getElementById('atr-monthly-search')?.value || '').trim().toLowerCase();
    const punishFilter = document.getElementById('atr-monthly-punishment-filter')?.value || 'all';

    let rows = manpowerState.filter(mp => {
        if (!query) return true;
        if (typeof matchesManpowerSearchQuery === 'function') {
            return matchesManpowerSearchQuery(mp, query, String(mp.bapak_asuh || ''));
        }
        return `${mp.nrp} ${mp.nama} ${mp.jabatan} ${mp.perusahaan} ${mp.domisili} ${mp.bapak_asuh || ''}`.toLowerCase().includes(query);
    }).map(mp => {
        let sum = 0;
        let count = 0;
        const months = [];
        for (let m = 0; m < 12; m++) {
            const rec = atrMonthlyState[`${mp.id}::${year}-${m}`] || null;
            months.push(rec);
            if (rec && !isNaN(rec.atr)) {
                sum += Number(rec.atr);
                count++;
            }
        }
        const avg = count > 0 ? Number((sum / count).toFixed(1)) : null;
        const timeline = typeof evaluateEmployeeAtrPunishmentTimeline === 'function'
            ? evaluateEmployeeAtrPunishmentTimeline(mp.id, year)
            : { months: new Array(12).fill(null), pendingCount: 0, currentActiveLevel: 0, currentActiveCode: '', currentGreenStreak: 0, currentExpiryNeeded: 0 };
        return { mp, months, avg, timeline };
    }).filter(r => {
        if (punishFilter === 'pending') return r.timeline.pendingCount > 0;
        if (punishFilter === 'active') return r.timeline.currentActiveLevel > 0;
        if (punishFilter === 'safe') return r.timeline.currentActiveLevel === 0 && r.timeline.pendingCount === 0;
        return true;
    });

    if (atrMonthlySortState.column && atrMonthlySortState.direction !== 'none') {
        const col = atrMonthlySortState.column;
        const dir = atrMonthlySortState.direction === 'asc' ? 1 : -1;
        rows.sort((a, b) => {
            if (col === 'nama') return a.mp.nama.localeCompare(b.mp.nama, 'id') * dir;
            if (col === 'jabatan') return `${a.mp.jabatan} ${a.mp.perusahaan}`.localeCompare(`${b.mp.jabatan} ${b.mp.perusahaan}`, 'id') * dir;
            if (col === 'bapak_asuh') return String(a.mp.bapak_asuh || '').localeCompare(String(b.mp.bapak_asuh || ''), 'id') * dir;
            if (col === 'avg') return ((a.avg ?? -1) - (b.avg ?? -1)) * dir;
            if (col === 'pembinaan') {
                const scoreA = a.timeline.currentActiveLevel * 100 + a.timeline.pendingCount;
                const scoreB = b.timeline.currentActiveLevel * 100 + b.timeline.pendingCount;
                return (scoreA - scoreB) * dir;
            }
            if (/^m\d+$/.test(col)) {
                const mIdx = parseInt(col.slice(1), 10);
                return ((a.months[mIdx]?.atr ?? -1) - (b.months[mIdx]?.atr ?? -1)) * dir;
            }
            return 0;
        });
    }

    if (rows.length === 0) {
        tbody.innerHTML = '<tr><td colspan="17" class="py-10 text-center text-xs text-gray-400">Tidak ada data ATR Monthly yang cocok.</td></tr>';
        return;
    }

    tbody.innerHTML = rows.map((r, idx) => {
        const rowBg = idx % 2 === 1 ? 'bg-gray-50' : 'bg-white';
        const outBadge = isPersonOutOfRoster(r.mp) ? ' <span class="text-red-600 font-semibold">(out)</span>' : '';
        const avgCls = getAtrColorClass(r.avg);
        const tl = r.timeline;

        // Ringkasan status pembinaan aktif karyawan di akhir kolom
        let statusHtml = '<span class="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[9px] font-bold">Aman</span>';
        if (tl.currentActiveLevel > 0 || tl.pendingCount > 0) {
            const activeMeta = typeof getPunishmentMetaByLevel === 'function' ? getPunishmentMetaByLevel(tl.currentActiveLevel) : null;
            const activePill = tl.currentActiveCode
                ? `<span class="px-2 py-0.5 rounded-full text-[9px] font-bold ${activeMeta?.badgeCls || 'bg-amber-100 text-amber-800'}">${escapeHtml(tl.currentActiveCode)}</span>`
                : '';
            const pendingPill = tl.pendingCount > 0
                ? `<span class="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-red-100 border border-red-200 text-red-700 text-[8.5px] font-bold"><i class="fa-solid fa-circle-exclamation text-[8px]"></i>${tl.pendingCount} belum</span>`
                : '';
            const streakHint = (tl.currentActiveLevel > 0 && tl.currentGreenStreak > 0 && tl.currentExpiryNeeded > 0)
                ? `<span class="text-[8px] font-mono text-sky-600 font-semibold">Hijau ${tl.currentGreenStreak}/${tl.currentExpiryNeeded}</span>`
                : '';
            statusHtml = `<div class="flex flex-col items-center gap-0.5">${activePill}${pendingPill}${streakHint}</div>`;
        }

        return `
                    <tr class="group ${rowBg} hover:bg-teal-50 transition-colors">
                        <td class="py-2.5 px-3 whitespace-nowrap sticky left-0 z-10 ${rowBg} group-hover:bg-teal-50 w-[136px] min-w-[136px] max-w-[136px] border-b border-r border-gray-100 transition-colors">
                            <p class="text-gray-800 truncate">${escapeHtml(r.mp.nama)}${outBadge}</p>
                            <p class="font-mono text-[9px] text-teal-600 mt-0.5 truncate">${escapeHtml(r.mp.nrp)}</p>
                        </td>
                        <td class="py-2.5 px-3 whitespace-nowrap sm:sticky sm:left-[136px] z-10 ${rowBg} group-hover:bg-teal-50 w-[148px] min-w-[148px] max-w-[148px] border-b border-r border-gray-200/80 shadow-[4px_0_8px_-4px_rgba(0,0,0,0.06)] transition-colors">
                            <p class="text-gray-700 truncate">${escapeHtml(r.mp.jabatan || '-')}</p>
                            <p class="text-[9px] text-gray-400 mt-0.5 truncate">${escapeHtml(r.mp.perusahaan || '-')}${r.mp.domisili ? ` (${escapeHtml(r.mp.domisili)})` : ''}</p>
                        </td>
                        <td id="atr-monthly-bapak-asuh-cell-${Number(r.mp.id)}" class="py-2.5 px-3 whitespace-nowrap border-b border-r border-gray-100 min-w-[128px]">
                            ${renderBapakAsuhDisplayHtml(r.mp.id, r.mp.bapak_asuh, 'monthly')}
                        </td>
                        ${r.months.map((rec, mIdx) => {
            const mInfo = tl.months[mIdx];
            if (!rec) {
                // Jika tidak ada angka ATR namun ada riwayat punishment di bulan ini
                if (mInfo && (mInfo.givenAtrRecord || mInfo.nonAtrEscalatingRecord)) {
                    const tagRec = mInfo.givenAtrRecord || mInfo.nonAtrEscalatingRecord;
                    const tagText = mInfo.givenAtrRecord ? tagRec.tingkat : `${tagRec.tingkat} Non-ATR`;
                    return `<td class="py-2 px-1.5 text-center border-b border-gray-100 whitespace-nowrap"><span class="px-1.5 py-0.5 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-700 text-[8.5px] font-bold">${escapeHtml(tagText)}</span></td>`;
                }
                return `<td class="py-2.5 px-2 text-center text-gray-300 border-b border-gray-100">-</td>`;
            }
            const cls = getAtrColorClass(rec.atr);
            const clickFn = typeof openAtrMonthlyCellDetail === 'function'
                ? `openAtrMonthlyCellDetail(${Number(r.mp.id)}, ${year}, ${mIdx})`
                : `openAtrDetailModal(${Number(r.mp.id)}, '${escapeJsString(`${MONTH_NAMES_ID[mIdx]} ${year}`)}', ${rec.atr}, ${rec.nc || 0}, ${rec.s || 0}, ${rec.i || 0}, ${rec.a || 0})`;

            let badgeHtml = '';
            let cellTitle = 'Klik untuk detail NC/S/I/A & pembinaan';
            if (mInfo) {
                cellTitle = mInfo.reasonNote || cellTitle;
                if (mInfo.status === 'PENDING') {
                    const meta = typeof getPunishmentMetaByLevel === 'function' ? getPunishmentMetaByLevel(mInfo.requiredLevel) : null;
                    badgeHtml = `
                                        <span data-atr-punish-state="pending" data-atr-punish-level="${escapeHtml(mInfo.requiredCode)}"
                                            class="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded-full border text-[8px] font-extrabold leading-tight ${meta?.pillPending || 'bg-red-100 text-red-700 border-red-300'}">
                                            <i class="fa-solid fa-circle-exclamation text-[7.5px]"></i>
                                            <span>${escapeHtml(mInfo.requiredCode)}</span>
                                        </span>
                                    `;
                } else if (mInfo.status === 'GIVEN' && mInfo.givenAtrRecord) {
                    badgeHtml = `
                                        <span data-atr-punish-state="given" data-atr-punish-level="${escapeHtml(mInfo.givenAtrRecord.tingkat)}"
                                            class="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded-full border bg-emerald-50 text-emerald-700 border-emerald-200 text-[8px] font-bold leading-tight">
                                            <i class="fa-solid fa-circle-check text-[7.5px]"></i>
                                            <span>${escapeHtml(mInfo.givenAtrRecord.tingkat)}</span>
                                        </span>
                                    `;
                } else if (mInfo.status === 'NON_ATR_ESCALATED' && mInfo.nonAtrEscalatingRecord) {
                    badgeHtml = `
                                        <span data-atr-punish-state="non-atr" data-atr-punish-level="${escapeHtml(mInfo.nonAtrEscalatingRecord.tingkat)}"
                                            class="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded-full border bg-indigo-50 text-indigo-700 border-indigo-200 text-[8px] font-bold leading-tight">
                                            <span>${escapeHtml(mInfo.nonAtrEscalatingRecord.tingkat)} Non-ATR</span>
                                        </span>
                                    `;
                } else if (mInfo.status === 'PEMUTIHAN') {
                    badgeHtml = `
                                        <span data-atr-punish-state="pemutihan"
                                            class="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded-full border bg-teal-50 text-teal-700 border-teal-200 text-[7.5px] font-bold leading-tight">
                                            <i class="fa-solid fa-check text-[7px]"></i>
                                            <span>Putih</span>
                                        </span>
                                    `;
                }
            }

            return `
                                <td class="py-2 px-1.5 text-center border-b border-gray-100 whitespace-nowrap align-middle">
                                    <button
                                        type="button"
                                        onclick="${clickFn}"
                                        title="${escapeHtml(cellTitle)}"
                                        class="inline-flex flex-col items-center justify-center gap-0.5 px-1.5 py-0.5 rounded-lg hover:bg-gray-100/80 transition-colors cursor-pointer"
                                    >
                                        <span class="font-mono font-semibold ${cls} leading-tight">${Number(rec.atr).toFixed(1)}%</span>
                                        ${badgeHtml}
                                    </button>
                                </td>
                            `;
        }).join('')}
                        <td class="py-2.5 px-3 text-center border-b border-gray-100 bg-teal-50/40 whitespace-nowrap">
                            <span class="font-mono font-bold ${avgCls}">${r.avg !== null ? `${r.avg.toFixed(1)}%` : '-'}</span>
                        </td>
                        <td class="py-2 px-2.5 text-center border-b border-gray-100 whitespace-nowrap">
                            ${statusHtml}
                        </td>
                    </tr>
                `;
    }).join('');
}

function openAtrDetailModal(mpId, periodLabel, atr, nc, s, i, a) {
    const mp = manpowerState.find(m => Number(m.id) === Number(mpId));
    const subEl = document.getElementById('atr-detail-subtitle');
    const perEl = document.getElementById('atr-detail-period');
    const pctEl = document.getElementById('atr-detail-percent');
    const ncEl = document.getElementById('atr-detail-nc');
    const sEl = document.getElementById('atr-detail-s');
    const iEl = document.getElementById('atr-detail-i');
    const aEl = document.getElementById('atr-detail-a');
    const sumEl = document.getElementById('atr-detail-summary-box');

    if (subEl) subEl.textContent = mp ? `${mp.nama} (${mp.nrp}) • ${mp.jabatan}` : `NRP #${mpId}`;
    if (perEl) perEl.textContent = periodLabel || '-';
    const numAtr = Number(atr ?? 0);
    if (pctEl) {
        pctEl.textContent = `${numAtr.toFixed(1)}%`;
        pctEl.className = `text-lg font-extrabold font-mono mt-0.5 ${getAtrColorClass(numAtr)}`;
    }
    if (ncEl) ncEl.textContent = String(nc || 0);
    if (sEl) sEl.textContent = String(s || 0);
    if (iEl) iEl.textContent = String(i || 0);
    if (aEl) aEl.textContent = String(a || 0);

    const totalIssues = (Number(nc) || 0) + (Number(s) || 0) + (Number(i) || 0) + (Number(a) || 0);
    if (sumEl) {
        sumEl.textContent = numAtr >= 100 && totalIssues === 0
            ? 'Kehadiran sempurna 100% pada periode ini tanpa NC, Sakit, Izin, maupun Alpha.'
            : `Tercatat ${totalIssues} kejadian pengurang ATR (NC: ${nc || 0}, Sakit: ${s || 0}, Izin: ${i || 0}, Alpha: ${a || 0}).`;
    }

    const punishPanel = document.getElementById('atr-detail-punishment-section');
    if (punishPanel) {
        punishPanel.classList.add('hidden');
        punishPanel.innerHTML = '';
    }

    const modal = document.getElementById('modal-atr-detail');
    if (modal) { modal.classList.remove('hidden'); modal.classList.add('flex'); }
}

function closeAtrDetailModal() {
    const modal = document.getElementById('modal-atr-detail');
    if (modal) { modal.classList.add('hidden'); modal.classList.remove('flex'); }
}

function toggleAtrUploadTargetFields() {
    const mode = document.getElementById('atr-upload-mode')?.value || 'weekly';
    const isWeekly = mode === 'weekly';
    const weekWrap = document.getElementById('atr-upload-week-wrap');
    if (weekWrap) weekWrap.classList.toggle('hidden', !isWeekly);
    const periodRow = document.getElementById('atr-upload-period-row');
    if (periodRow) {
        periodRow.classList.toggle('grid-cols-3', isWeekly);
        periodRow.classList.toggle('grid-cols-2', !isWeekly);
    }
    const label = isWeekly ? 'ATR Weekly' : 'ATR Monthly';
    const titleEl = document.getElementById('modal-atr-upload-title');
    const btnTextEl = document.getElementById('btn-apply-atr-upload-text');
    if (titleEl) titleEl.textContent = `Upload ${label}`;
    if (btnTextEl) btnTextEl.textContent = `Update ${label}`;
    renderAtrUploadPreview();
}

function populateAtrUploadWeekOptions(preferredWeekKey = '') {
    const monthIdx = parseInt(document.getElementById('atr-upload-month')?.value ?? '10', 10);
    const year = parseInt(document.getElementById('atr-upload-year')?.value || '2026', 10);
    const weekSel = document.getElementById('atr-upload-week');
    if (!weekSel) return;

    const weeks = getWeeksInYearSunSat(year).filter(w => w.months.includes(monthIdx));
    weekSel.innerHTML = weeks.map(w => `<option value="${w.key}">${w.fullLabel}</option>`).join('');
    const prevWeek = getPreviousCalendarWeekInfo();
    if (preferredWeekKey && weeks.some(w => w.key === preferredWeekKey)) {
        weekSel.value = preferredWeekKey;
    } else if (prevWeek && weeks.some(w => w.key === prevWeek.key)) {
        weekSel.value = prevWeek.key;
    } else if (weeks.length) {
        weekSel.value = weeks[weeks.length - 1].key;
    }
    toggleAtrUploadTargetFields();
}

const ATR_TEMPLATE_HEADERS = [
    'NRP', 'Name', 'Dept', 'Jabatan', 'Posisi', 'Comp',
    'ATR', 'D', 'N', 'IO', 'NC', 'L', 'T', 'O', 'S', 'I', 'A', 'K', 'P', 'R', 'H', 'NR'
];

function downloadSampleRawAtrExcel() {
    if (typeof XLSX === 'undefined') {
        showToast('Library Excel (SheetJS) belum termuat.', 'error');
        return;
    }
    const headers = [ATR_TEMPLATE_HEADERS];
    const ws = XLSX.utils.aoa_to_sheet(headers);
    ws['!cols'] = [
        { wch: 13 }, { wch: 24 }, { wch: 14 }, { wch: 20 }, { wch: 20 }, { wch: 10 },
        { wch: 10 }, { wch: 7 }, { wch: 7 }, { wch: 7 }, { wch: 7 }, { wch: 7 },
        { wch: 7 }, { wch: 7 }, { wch: 7 }, { wch: 7 }, { wch: 7 }, { wch: 7 },
        { wch: 7 }, { wch: 7 }, { wch: 7 }, { wch: 7 }
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Template ATR');
    XLSX.writeFile(wb, 'Template_Upload_ATR_PANTAU_SE.xlsx');
    showToast('Template kosong ATR (22 kolom standar) berhasil diunduh.', 'success');
}

function downloadActiveAtrExcel() {
    if (typeof XLSX === 'undefined') {
        showToast('Library Excel (SheetJS) belum termuat.', 'error');
        return;
    }
    if (activeAtrSubView === 'weekly') {
        downloadAtrWeeklyExcel();
    } else if (activeAtrSubView === 'monthly') {
        downloadAtrMonthlyExcel();
    } else if (activeAtrSubView === 'punishment') {
        downloadAtrPunishmentExcel();
    } else {
        downloadAtrMonitoringExcel();
    }
}

function downloadAtrMonitoringExcel() {
    seedInitialPerformaHistory();
    if (typeof seedInitialPunishmentHistory === 'function') seedInitialPunishmentHistory();

    const weekSel = document.getElementById('atr-monitoring-week');
    if (weekSel && weekSel.options.length === 0) populateAtrMonitoringPeriodOptions();
    const currWeek = getCurrentCalendarWeekInfo();

    const atrQuery = (document.getElementById('atr-monitoring-search')?.value || '').trim().toLowerCase();
    const atrRoleFilter = document.getElementById('atr-role-filter')?.value || 'all';
    const atrMode = document.getElementById('atr-monitoring-mode')?.value || 'weekly';
    const selectedWeekKey = weekSel?.value || currWeek.key;
    const selectedMonthIdx = parseInt(document.getElementById('atr-monitoring-month')?.value ?? String(new Date().getMonth()), 10);
    const selectedYear = parseInt(document.getElementById('atr-monitoring-year')?.value ?? String(new Date().getFullYear()), 10);
    const weekMeta = getWeeksInYearSunSat(selectedYear).find(w => w.key === selectedWeekKey) || currWeek;
    const periodLabelDefault = atrMode === 'monthly'
        ? `${MONTH_NAMES_ID[selectedMonthIdx]} ${selectedYear}`
        : weekMeta.fullLabel;

    let atrRows = manpowerState.map(mp => {
        const rec = atrMode === 'monthly'
            ? atrMonthlyState[`${mp.id}::${selectedYear}-${selectedMonthIdx}`]
            : atrWeeklyState[`${mp.id}::${selectedWeekKey}`];
        const hasAtr = rec && rec.atr !== null && rec.atr !== undefined && !isNaN(Number(rec.atr));
        const atrVal = hasAtr ? Number(rec.atr) : null;
        let monthPunishInfo = null;
        if (atrMode === 'monthly' && typeof evaluateEmployeeAtrPunishmentTimeline === 'function') {
            monthPunishInfo = evaluateEmployeeAtrPunishmentTimeline(mp.id, selectedYear).months[selectedMonthIdx] || null;
        }
        let rek = hasAtr ? (atrVal >= 98.5 ? 'Layak Skill Up' : 'Pembinaan ATR') : '-';
        if (monthPunishInfo) {
            if (monthPunishInfo.status === 'PENDING') rek = `Belum ${monthPunishInfo.requiredCode}`;
            else if (monthPunishInfo.status === 'GIVEN' && monthPunishInfo.givenAtrRecord) rek = `${monthPunishInfo.givenAtrRecord.tingkat} Diberikan`;
            else if (monthPunishInfo.status === 'PEMUTIHAN') rek = `Pemutihan ${monthPunishInfo.expiredCode}`;
        }
        const periodeText = (rec && rec.periode) ? rec.periode : periodLabelDefault;
        return {
            mp,
            nrp: mp.nrp || '',
            nama: mp.nama || '',
            status: isPersonOutOfRoster(mp) ? 'Out' : 'Aktif',
            jabatan: mp.jabatan || '-',
            perusahaan: mp.perusahaan || '-',
            atr: atrVal,
            nc: rec?.nc || 0,
            s: rec?.s || 0,
            i: rec?.i || 0,
            a: rec?.a || 0,
            periode: periodeText,
            rekomendasi: rek,
            bapak_asuh: String(mp.bapak_asuh || '').trim() || '-'
        };
    }).filter(r => {
        if (atrRoleFilter !== 'all') {
            const matchedRole = typeof matchesMasterJabatan === 'function'
                ? matchesMasterJabatan(r.jabatan, atrRoleFilter)
                : String(r.jabatan || '').trim().toLowerCase() === String(atrRoleFilter).trim().toLowerCase();
            if (!matchedRole) return false;
        }
        if (atrQuery) {
            if (typeof matchesManpowerSearchQuery === 'function') {
                if (!matchesManpowerSearchQuery(r.mp, atrQuery, `${r.periode} ${r.rekomendasi} ${r.bapak_asuh}`)) return false;
            } else {
                const hay = `${r.nrp} ${r.nama} ${r.jabatan} ${r.perusahaan} ${r.periode} ${r.rekomendasi} ${r.bapak_asuh}`.toLowerCase();
                if (!hay.includes(atrQuery)) return false;
            }
        }
        return true;
    });

    if (atrSortState.column && atrSortState.direction !== 'none') {
        const col = atrSortState.column;
        const dir = atrSortState.direction === 'asc' ? 1 : -1;
        atrRows.sort((a, b) => {
            if (col === 'atr') return ((a.atr ?? -1) - (b.atr ?? -1)) * dir;
            return String(a[col] || '').toLowerCase().localeCompare(String(b[col] || ''), 'id') * dir;
        });
    }

    if (!atrRows.length) {
        showToast('Tidak ada data Monitoring ATR untuk diunduh.', 'info');
        return;
    }

    const headers = [
        'No', 'NRP', 'Nama', 'Status', 'Jabatan', 'Perusahaan',
        'ATR (%)', 'NC', 'S', 'I', 'A', 'Periode', 'Rekomendasi Grade', 'Bapak Asuh'
    ];
    const aoa = [
        headers,
        ...atrRows.map((r, idx) => [
            idx + 1,
            r.nrp,
            r.nama,
            r.status,
            r.jabatan,
            r.perusahaan,
            r.atr !== null ? Number(r.atr.toFixed(1)) : '-',
            r.nc,
            r.s,
            r.i,
            r.a,
            r.periode,
            r.rekomendasi,
            r.bapak_asuh
        ])
    ];

    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = [
        { wch: 5 }, { wch: 13 }, { wch: 24 }, { wch: 8 }, { wch: 22 }, { wch: 12 },
        { wch: 10 }, { wch: 6 }, { wch: 6 }, { wch: 6 }, { wch: 6 }, { wch: 24 }, { wch: 20 }, { wch: 20 }
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Monitoring ATR');
    const periodSlug = (atrMode === 'monthly' ? `${MONTH_NAMES_ID[selectedMonthIdx]}_${selectedYear}` : selectedWeekKey)
        .replace(/[^a-zA-Z0-9_-]+/g, '_');
    XLSX.writeFile(wb, `Data_ATR_Monitoring_${periodSlug}.xlsx`);
    showToast(`Berhasil mengunduh Monitoring ATR (${atrRows.length} personil • ${periodLabelDefault}).`, 'success');
}

function downloadAtrWeeklyExcel() {
    seedInitialPerformaHistory();
    const query = (document.getElementById('atr-weekly-search')?.value || '').trim().toLowerCase();
    const monthFilter = document.getElementById('atr-weekly-month')?.value ?? '10';
    const year = parseInt(document.getElementById('atr-weekly-year')?.value || '2026', 10);

    const allWeeks = getWeeksInYearSunSat(year);
    const weeks = monthFilter === 'all'
        ? allWeeks
        : allWeeks.filter(w => w.months.includes(parseInt(monthFilter, 10)));

    let rows = manpowerState.filter(mp => {
        if (!query) return true;
        if (typeof matchesManpowerSearchQuery === 'function') {
            return matchesManpowerSearchQuery(mp, query);
        }
        return `${mp.nrp} ${mp.nama} ${mp.jabatan} ${mp.perusahaan} ${mp.domisili}`.toLowerCase().includes(query);
    });

    if (atrWeeklySortState.column && atrWeeklySortState.direction !== 'none') {
        const col = atrWeeklySortState.column;
        const dir = atrWeeklySortState.direction === 'asc' ? 1 : -1;
        rows = [...rows].sort((a, b) => {
            if (col === 'nama') return a.nama.localeCompare(b.nama, 'id') * dir;
            if (col === 'jabatan') return `${a.jabatan} ${a.perusahaan}`.localeCompare(`${b.jabatan} ${b.perusahaan}`, 'id') * dir;
            const vA = atrWeeklyState[`${a.id}::${col}`]?.atr ?? -1;
            const vB = atrWeeklyState[`${b.id}::${col}`]?.atr ?? -1;
            return (vA - vB) * dir;
        });
    }

    if (!rows.length) {
        showToast('Tidak ada data ATR Weekly untuk diunduh.', 'info');
        return;
    }

    const headers = [
        'No', 'NRP', 'Nama', 'Jabatan', 'Perusahaan', 'Domisili',
        ...weeks.map(w => `${w.label} (${w.shortRange})`)
    ];
    const aoa = [
        headers,
        ...rows.map((mp, idx) => [
            idx + 1,
            mp.nrp || '',
            mp.nama || '',
            mp.jabatan || '-',
            mp.perusahaan || '-',
            mp.domisili || '-',
            ...weeks.map(w => {
                const rec = atrWeeklyState[`${mp.id}::${w.key}`];
                return rec && rec.atr !== null && rec.atr !== undefined && !isNaN(Number(rec.atr))
                    ? Number(Number(rec.atr).toFixed(1))
                    : '-';
            })
        ])
    ];

    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = [
        { wch: 5 }, { wch: 13 }, { wch: 24 }, { wch: 22 }, { wch: 12 }, { wch: 12 },
        ...weeks.map(() => ({ wch: 14 }))
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, `ATR Weekly ${year}`);
    const scopeLabel = monthFilter === 'all' ? `Full_${year}` : `${MONTH_NAMES_ID[parseInt(monthFilter, 10)]}_${year}`;
    XLSX.writeFile(wb, `Data_ATR_Weekly_${scopeLabel}.xlsx`);
    showToast(`Berhasil mengunduh Data ATR Weekly (${rows.length} personil • ${weeks.length} week).`, 'success');
}

function downloadAtrMonthlyExcel() {
    seedInitialPerformaHistory();
    if (typeof seedInitialPunishmentHistory === 'function') seedInitialPunishmentHistory();

    const year = parseInt(document.getElementById('atr-monthly-year')?.value || '2026', 10);
    const query = (document.getElementById('atr-monthly-search')?.value || '').trim().toLowerCase();
    const punishFilter = document.getElementById('atr-monthly-punishment-filter')?.value || 'all';

    let rows = manpowerState.filter(mp => {
        if (!query) return true;
        if (typeof matchesManpowerSearchQuery === 'function') {
            return matchesManpowerSearchQuery(mp, query, String(mp.bapak_asuh || ''));
        }
        return `${mp.nrp} ${mp.nama} ${mp.jabatan} ${mp.perusahaan} ${mp.domisili} ${mp.bapak_asuh || ''}`.toLowerCase().includes(query);
    }).map(mp => {
        let sum = 0;
        let count = 0;
        const months = [];
        for (let m = 0; m < 12; m++) {
            const rec = atrMonthlyState[`${mp.id}::${year}-${m}`] || null;
            months.push(rec);
            if (rec && !isNaN(rec.atr)) {
                sum += Number(rec.atr);
                count++;
            }
        }
        const avg = count > 0 ? Number((sum / count).toFixed(1)) : null;
        const timeline = typeof evaluateEmployeeAtrPunishmentTimeline === 'function'
            ? evaluateEmployeeAtrPunishmentTimeline(mp.id, year)
            : { months: new Array(12).fill(null), pendingCount: 0, currentActiveLevel: 0, currentActiveCode: '' };
        return { mp, months, avg, timeline };
    }).filter(r => {
        if (punishFilter === 'pending') return r.timeline.pendingCount > 0;
        if (punishFilter === 'active') return r.timeline.currentActiveLevel > 0;
        if (punishFilter === 'safe') return r.timeline.currentActiveLevel === 0 && r.timeline.pendingCount === 0;
        return true;
    });

    if (atrMonthlySortState.column && atrMonthlySortState.direction !== 'none') {
        const col = atrMonthlySortState.column;
        const dir = atrMonthlySortState.direction === 'asc' ? 1 : -1;
        rows.sort((a, b) => {
            if (col === 'nama') return a.mp.nama.localeCompare(b.mp.nama, 'id') * dir;
            if (col === 'jabatan') return `${a.mp.jabatan} ${a.mp.perusahaan}`.localeCompare(`${b.mp.jabatan} ${b.mp.perusahaan}`, 'id') * dir;
            if (col === 'bapak_asuh') return String(a.mp.bapak_asuh || '').localeCompare(String(b.mp.bapak_asuh || ''), 'id') * dir;
            if (col === 'avg') return ((a.avg ?? -1) - (b.avg ?? -1)) * dir;
            if (col === 'pembinaan') {
                const scoreA = a.timeline.currentActiveLevel * 100 + a.timeline.pendingCount;
                const scoreB = b.timeline.currentActiveLevel * 100 + b.timeline.pendingCount;
                return (scoreA - scoreB) * dir;
            }
            if (/^m\d+$/.test(col)) {
                const mIdx = parseInt(col.slice(1), 10);
                return ((a.months[mIdx]?.atr ?? -1) - (b.months[mIdx]?.atr ?? -1)) * dir;
            }
            return 0;
        });
    }

    if (!rows.length) {
        showToast('Tidak ada data ATR Monthly untuk diunduh.', 'info');
        return;
    }

    const monthShort = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
    const headers = [
        'No', 'NRP', 'Nama', 'Jabatan', 'Perusahaan', 'Domisili',
        ...monthShort.map(m => `${m} (%)`),
        'Rata-rata 1 Thn (%)', 'Status Pembinaan', 'Belum Punishment'
    ];
    const aoa = [
        headers,
        ...rows.map((r, idx) => {
            const tl = r.timeline;
            const statusPembinaan = tl.currentActiveCode
                ? tl.currentActiveCode
                : (tl.pendingCount > 0 ? 'Perlu Pembinaan' : 'Aman');
            return [
                idx + 1,
                r.mp.nrp || '',
                r.mp.nama || '',
                r.mp.jabatan || '-',
                r.mp.perusahaan || '-',
                r.mp.domisili || '-',
                ...r.months.map(rec => (rec && !isNaN(rec.atr) ? Number(Number(rec.atr).toFixed(1)) : '-')),
                r.avg !== null ? r.avg : '-',
                statusPembinaan,
                tl.pendingCount || 0
            ];
        })
    ];

    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = [
        { wch: 5 }, { wch: 13 }, { wch: 24 }, { wch: 22 }, { wch: 12 }, { wch: 12 },
        ...monthShort.map(() => ({ wch: 9 })),
        { wch: 17 }, { wch: 16 }, { wch: 15 }
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, `ATR Monthly ${year}`);
    XLSX.writeFile(wb, `Data_ATR_Monthly_${year}.xlsx`);
    showToast(`Berhasil mengunduh Data ATR Monthly ${year} (${rows.length} personil).`, 'success');
}

function downloadAtrPunishmentExcel() {
    if (typeof seedInitialPunishmentHistory === 'function') seedInitialPunishmentHistory();
    const query = (document.getElementById('punishment-history-search')?.value || '').trim().toLowerCase();
    const catFilter = document.getElementById('punishment-filter-category')?.value || 'all';
    const lvlFilter = document.getElementById('punishment-filter-level')?.value || 'all';
    const yearFilter = document.getElementById('punishment-filter-year')?.value || 'all';

    const list = (typeof punishmentHistoryState !== 'undefined' ? punishmentHistoryState : [])
        .filter(item => {
            const normCat = typeof normalizePunishmentCategory === 'function' ? normalizePunishmentCategory(item.kategori) : String(item.kategori || '').toUpperCase();
            const normLvl = typeof normalizePunishmentLevel === 'function' ? normalizePunishmentLevel(item.tingkat) : String(item.tingkat || '').toUpperCase();
            if (catFilter !== 'all' && normCat !== catFilter) return false;
            if (lvlFilter !== 'all' && normLvl !== lvlFilter) return false;
            if (yearFilter !== 'all' && String(item.year) !== String(yearFilter)) return false;
            if (query) {
                const mp = manpowerState.find(m => Number(m.id) === Number(item.mpId));
                const hay = `${item.nrp} ${item.nama} ${mp?.jabatan || ''} ${item.tingkat} ${item.kategori} ${item.noSurat || ''} ${item.keterangan || ''}`.toLowerCase();
                if (!hay.includes(query)) return false;
            }
            return true;
        })
        .sort((a, b) => {
            const ymDiff = (Number(b.year) * 12 + Number(b.monthIdx)) - (Number(a.year) * 12 + Number(a.monthIdx));
            if (ymDiff !== 0) return ymDiff;
            return String(b.tanggal || '').localeCompare(String(a.tanggal || ''));
        });

    if (!list.length) {
        showToast('Tidak ada data Riwayat Punishment untuk diunduh.', 'info');
        return;
    }

    const headers = [
        'No', 'NRP', 'Nama', 'Jabatan', 'Periode', 'Tanggal',
        'Kategori', 'Tingkat', 'No Surat', 'Keterangan', 'Eviden Foto'
    ];
    const aoa = [
        headers,
        ...list.map((item, idx) => {
            const mp = manpowerState.find(m => Number(m.id) === Number(item.mpId));
            const periodeLabel = typeof formatPunishmentPeriodLabel === 'function'
                ? formatPunishmentPeriodLabel(item.year, item.monthIdx)
                : `${MONTH_NAMES_ID[item.monthIdx] || ''} ${item.year || ''}`.trim();
            const normCat = typeof normalizePunishmentCategory === 'function' ? normalizePunishmentCategory(item.kategori) : item.kategori;
            return [
                idx + 1,
                item.nrp || mp?.nrp || '-',
                item.nama || mp?.nama || '-',
                mp?.jabatan || '-',
                periodeLabel,
                item.tanggal || '-',
                normCat === 'NON_ATR' ? 'Non-ATR' : 'ATR',
                item.tingkat || '-',
                item.noSurat || '-',
                item.keterangan || '-',
                item.evidenPhoto ? (item.evidenPhotoName || 'Ada Eviden') : 'Belum Ada'
            ];
        })
    ];

    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = [
        { wch: 5 }, { wch: 13 }, { wch: 24 }, { wch: 22 }, { wch: 16 }, { wch: 13 },
        { wch: 10 }, { wch: 10 }, { wch: 18 }, { wch: 36 }, { wch: 18 }
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Riwayat Punishment');
    XLSX.writeFile(wb, `Data_Punishment_ATR_${getTodayISO()}.xlsx`);
    showToast(`Berhasil mengunduh Riwayat Punishment (${list.length} data).`, 'success');
}

function parseAtrPercentCellValue(rawVal, formattedText = '', numFmt = '') {
    const wStr = String(formattedText || '').trim();
    const fmtStr = String(numFmt || '');

    // 1. Jika teks terformat dari Excel sudah mengandung '%', ambil angka langsung (mis. "98.5%" / "100%")
    if (wStr && wStr.includes('%')) {
        const parsedW = parseFloat(wStr.replace(/%/g, '').replace(/,/g, '.').trim());
        if (!isNaN(parsedW)) return Math.max(0, Math.min(100, parsedW));
    }

    if (rawVal === null || rawVal === undefined || rawVal === '') return NaN;

    // 2. Jika nilai numerik mentah dengan format persen Excel (0.985 -> 98.5, 1 -> 100) atau desimal murni (0 < v < 1)
    if (typeof rawVal === 'number' && Number.isFinite(rawVal)) {
        if (fmtStr.includes('%')) {
            return Math.max(0, Math.min(100, rawVal * 100));
        }
        if (rawVal > 0 && rawVal < 1) {
            return Math.max(0, Math.min(100, rawVal * 100));
        }
        return Math.max(0, Math.min(100, rawVal));
    }

    // 3. Fallback string angka biasa / koma desimal / persen
    const cleaned = String(rawVal).replace(/%/g, '').replace(/,/g, '.').trim();
    if (!cleaned || cleaned === '-') return NaN;
    const parsed = parseFloat(cleaned);
    if (isNaN(parsed)) return NaN;
    return Math.max(0, Math.min(100, parsed));
}

function parseAtrCountCellValue(rawVal) {
    if (rawVal === null || rawVal === undefined || rawVal === '' || String(rawVal).trim() === '-') return 0;
    if (typeof rawVal === 'number' && Number.isFinite(rawVal)) return Math.max(0, Math.round(rawVal));
    const parsed = parseInt(String(rawVal).replace(/,/g, '.').trim(), 10);
    return isNaN(parsed) ? 0 : Math.max(0, parsed);
}

function handleAtrRawFileUpload(event) {
    const file = event.target?.files?.[0];
    if (!file) return;
    if (typeof XLSX === 'undefined') {
        showToast('Library Excel (SheetJS) belum termuat.', 'error');
        return;
    }

    const fileNameEl = document.getElementById('atr-raw-filename');
    if (fileNameEl) fileNameEl.textContent = file.name;

    const reader = new FileReader();
    reader.onload = function (e) {
        try {
            const data = new Uint8Array(e.target.result);
            const workbook = XLSX.read(data, { type: 'array' });
            const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
            const aoa = XLSX.utils.sheet_to_json(firstSheet, { header: 1, defval: '', raw: true });
            const sheetRange = firstSheet['!ref'] ? XLSX.utils.decode_range(firstSheet['!ref']) : { s: { r: 0, c: 0 } };

            const normHdr = (v) => String(v ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
            const findColIdx = (hdrRow, aliases) => {
                const targets = aliases.map(a => normHdr(a));
                for (const t of targets) {
                    const idx = hdrRow.findIndex(cell => normHdr(cell) === t);
                    if (idx !== -1) return idx;
                }
                return -1;
            };

            // Pindai 15 baris awal untuk mendeteksi baris header standar (NRP + ATR)
            let headerRowIdx = -1;
            let colNrp = -1;
            let colAtr = -1;
            let colNc = -1;
            let colS = -1;
            let colI = -1;
            let colA = -1;

            const maxScan = Math.min(aoa.length, 15);
            for (let r = 0; r < maxScan; r++) {
                const rowArr = Array.isArray(aoa[r]) ? aoa[r] : [];
                const cNrp = findColIdx(rowArr, ['NRP', 'NIK']);
                const cAtr = findColIdx(rowArr, ['ATR', 'ATR (%)', 'ATR(%)', 'Persentase ATR', 'Persentase']);
                if (cNrp !== -1 && cAtr !== -1) {
                    headerRowIdx = r;
                    colNrp = cNrp;
                    colAtr = cAtr;
                    colNc = findColIdx(rowArr, ['NC', 'No Cekin']);
                    colS = findColIdx(rowArr, ['S', 'Sakit']);
                    colI = findColIdx(rowArr, ['I', 'Izin']);
                    colA = findColIdx(rowArr, ['A', 'Alpha']);
                    break;
                }
            }

            if (headerRowIdx === -1) {
                showToast('Header kolom NRP dan ATR tidak ditemukan pada file Excel.', 'error');
                return;
            }

            // Indeks manpowerState berdasarkan NRP agar pencocokan cepat & eksak
            const mpByNrp = new Map();
            manpowerState.forEach(m => {
                const k = String(m.nrp || '').trim().replace(/\.0+$/, '').toLowerCase();
                if (k) mpByNrp.set(k, m);
            });

            const matchedByMpId = new Map();
            let totalDataRows = 0;
            let ignoredCount = 0;

            for (let r = headerRowIdx + 1; r < aoa.length; r++) {
                const rowArr = Array.isArray(aoa[r]) ? aoa[r] : [];
                const hasAnyVal = rowArr.some(v => v !== '' && v !== null && v !== undefined);
                if (!hasAnyVal) continue;
                totalDataRows++;

                const rawNrpCell = colNrp >= 0 ? rowArr[colNrp] : '';
                const rawNrp = String(rawNrpCell ?? '').trim().replace(/\.0+$/, '');
                const nrpKey = rawNrp.toLowerCase();

                const rawAtr = colAtr >= 0 ? rowArr[colAtr] : '';
                const atrCellRef = XLSX.utils.encode_cell({ r: sheetRange.s.r + r, c: sheetRange.s.c + colAtr });
                const atrCellObj = firstSheet[atrCellRef];
                const numAtr = parseAtrPercentCellValue(rawAtr, atrCellObj?.w || '', atrCellObj?.z || '');

                const nc = colNc >= 0 ? parseAtrCountCellValue(rowArr[colNc]) : 0;
                const s = colS >= 0 ? parseAtrCountCellValue(rowArr[colS]) : 0;
                const i = colI >= 0 ? parseAtrCountCellValue(rowArr[colI]) : 0;
                const a = colA >= 0 ? parseAtrCountCellValue(rowArr[colA]) : 0;

                const mp = nrpKey ? mpByNrp.get(nrpKey) : null;

                if (mp && !isNaN(numAtr)) {
                    matchedByMpId.set(mp.id, {
                        mpId: mp.id,
                        nrp: mp.nrp,
                        nama: mp.nama,
                        jabatan: mp.jabatan,
                        atr: Number(numAtr.toFixed(1)),
                        nc, s, i, a
                    });
                } else {
                    ignoredCount++;
                }
            }

            pendingAtrUpload = Array.from(matchedByMpId.values());

            const statsWrap = document.getElementById('atr-upload-stats');
            if (statsWrap) { statsWrap.classList.remove('hidden'); statsWrap.classList.add('grid'); }
            const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = String(v); };
            setTxt('atr-stat-total', totalDataRows);
            setTxt('atr-stat-matched', pendingAtrUpload.length);
            setTxt('atr-stat-ignored', ignoredCount);

            renderAtrUploadPreview();
            if (pendingAtrUpload.length > 0) {
                showToast(`${pendingAtrUpload.length} data karyawan terdaftar disaring dari ${totalDataRows} baris mentah (NRP, ATR, NC, S, I, A).`, 'info');
            } else {
                showToast('Tidak ada NRP pada file yang cocok dengan Data Manpower.', 'error');
            }
        } catch (err) {
            console.error('Gagal membaca file mentah ATR:', err);
            showToast('Format file ATR tidak dapat dibaca.', 'error');
        }
    };
    reader.readAsArrayBuffer(file);
}

function renderAtrUploadPreview() {
    const tbody = document.getElementById('atr-upload-preview-tbody');
    const applyBtn = document.getElementById('btn-apply-atr-upload');
    delete genericTableSortState['table-atr-upload-preview'];
    if (applyBtn) applyBtn.disabled = pendingAtrUpload.length === 0;
    if (!tbody) return;

    if (!pendingAtrUpload.length) {
        tbody.innerHTML = '<tr><td colspan="9" class="py-10 text-center text-xs text-gray-400">Belum ada file mentah ATR yang diunggah. Pilih jenis upload &amp; file Excel/CSV untuk menyaring data karyawan terdaftar.</td></tr>';
        return;
    }

    const mode = document.getElementById('atr-upload-mode')?.value || 'weekly';
    const monthIdx = parseInt(document.getElementById('atr-upload-month')?.value ?? '10', 10);
    const year = document.getElementById('atr-upload-year')?.value || '2026';
    const weekSel = document.getElementById('atr-upload-week');
    const targetText = mode === 'weekly'
        ? (weekSel?.selectedOptions?.[0]?.textContent || weekSel?.value || 'Weekly')
        : `Monthly ${MONTH_NAMES_ID[monthIdx] || ''} ${year}`;

    tbody.innerHTML = pendingAtrUpload.map(item => `
                <tr class="bg-white even:bg-gray-50/60 hover:bg-teal-50/30 transition-colors">
                    <td class="py-3 px-3 font-mono text-gray-600 whitespace-nowrap">${escapeHtml(item.nrp)}</td>
                    <td class="py-3 px-3 text-gray-800 whitespace-nowrap">${escapeHtml(item.nama)}</td>
                    <td class="py-3 px-3 text-gray-600 whitespace-nowrap">${escapeHtml(item.jabatan)}</td>
                    <td class="py-3 px-3 font-mono font-semibold ${getAtrColorClass(item.atr)} whitespace-nowrap">${item.atr.toFixed(1)}%</td>
                    <td class="py-3 px-2 text-center font-mono text-gray-700">${item.nc}</td>
                    <td class="py-3 px-2 text-center font-mono text-gray-700">${item.s}</td>
                    <td class="py-3 px-2 text-center font-mono text-gray-700">${item.i}</td>
                    <td class="py-3 px-2 text-center font-mono text-gray-700">${item.a}</td>
                    <td class="py-3 px-3 text-teal-700 font-medium whitespace-nowrap">${escapeHtml(targetText)}</td>
                </tr>
            `).join('');
}

function resetAtrUploadState() {
    pendingAtrUpload = [];
    const fileInput = document.getElementById('atr-raw-file');
    const fileNameEl = document.getElementById('atr-raw-filename');
    const statsWrap = document.getElementById('atr-upload-stats');
    const atrMode = document.getElementById('atr-upload-mode')?.value || 'weekly';
    if (fileInput) fileInput.value = '';
    if (fileNameEl) fileNameEl.textContent = `Pilih File ${atrMode === 'monthly' ? 'ATR Monthly' : 'ATR Weekly'} (.xlsx, .xls, .csv)`;
    if (statsWrap) { statsWrap.classList.add('hidden'); statsWrap.classList.remove('grid'); }
    renderAtrUploadPreview();
}

async function applyPendingAtrUpload() {
    if (!pendingAtrUpload.length) return;
    seedInitialPerformaHistory();
    const mode = document.getElementById('atr-upload-mode')?.value || 'weekly';
    const saveMode = document.getElementById('atr-upload-save-mode')?.value || 'overwrite';
    const monthIdx = parseInt(document.getElementById('atr-upload-month')?.value ?? '10', 10);
    const year = parseInt(document.getElementById('atr-upload-year')?.value || '2026', 10);
    const weekKey = document.getElementById('atr-upload-week')?.value || '';
    const weekMeta = getWeeksInYearSunSat(year).find(w => w.key === weekKey);

    const task = async () => {
        let added = 0;
        let updated = 0;
        let skipped = 0;
        const rowsToSync = [];
        const updatedMps = [];

        pendingAtrUpload.forEach(item => {
            const mp = manpowerState.find(m => Number(m.id) === Number(item.mpId));
            if (mode === 'weekly' && weekKey) {
                const key = `${item.mpId}::${weekKey}`;
                const hasExisting = Boolean(atrWeeklyState[key]);
                if (saveMode === 'append' && hasExisting) { skipped++; return; }
                if (hasExisting) updated++; else added++;
                const rec = {
                    atr: item.atr,
                    nc: item.nc,
                    s: item.s,
                    i: item.i,
                    a: item.a,
                    periode: weekMeta?.fullLabel || weekKey
                };
                atrWeeklyState[key] = rec;
                rowsToSync.push({
                    recordKey: key,
                    mpId: item.mpId,
                    nrp: item.nrp || mp?.nrp || '',
                    weekKey,
                    ...rec
                });
            } else {
                const key = `${item.mpId}::${year}-${monthIdx}`;
                const hasExisting = Boolean(atrMonthlyState[key]);
                if (saveMode === 'append' && hasExisting) { skipped++; return; }
                if (hasExisting) updated++; else added++;
                const rec = {
                    atr: item.atr,
                    nc: item.nc,
                    s: item.s,
                    i: item.i,
                    a: item.a
                };
                atrMonthlyState[key] = rec;
                rowsToSync.push({
                    recordKey: key,
                    mpId: item.mpId,
                    nrp: item.nrp || mp?.nrp || '',
                    year,
                    monthIdx,
                    ...rec
                });
            }

            if (mp) {
                mp.atr = item.atr;
                updatedMps.push(mp);
            }
        });

        if (rowsToSync.length > 0) {
            let ok = true;
            if (mode === 'weekly' && weekKey && typeof pushAtrWeeklyToSupabase === 'function') {
                ok = await pushAtrWeeklyToSupabase(rowsToSync);
            } else if (typeof pushAtrMonthlyToSupabase === 'function') {
                ok = await pushAtrMonthlyToSupabase(rowsToSync);
            }
            if (updatedMps.length > 0 && typeof pushManpowerRowsToSupabase === 'function') {
                await pushManpowerRowsToSupabase(updatedMps).catch(() => { });
            }
            if (ok === null && typeof isSupabaseConfigured === 'function' && isSupabaseConfigured()) {
                alert(`Peringatan: Data ${mode === 'weekly' ? 'ATR Weekly' : 'ATR Monthly'} gagal tersimpan ke Supabase. Periksa koneksi internet Anda lalu coba upload ulang.`);
            }
        }

        if (typeof finishUploadProgressVisual === 'function') await finishUploadProgressVisual('Data ATR tersimpan!');
        resetAtrUploadState();
        closeAtrUploadModal();
        window._pantauDataRev = (window._pantauDataRev || 0) + 1;
        renderPerformaManpower();
        if (typeof renderAllKpiSeSubDashboards === 'function') renderAllKpiSeSubDashboards(true);
        switchAtrSubView(mode === 'weekly' ? 'weekly' : 'monthly');
        showToast(formatUploadResultToast(mode === 'weekly' ? 'ATR Weekly' : 'ATR Monthly', { added, updated, skipped }, saveMode), (added + updated) > 0 ? 'success' : 'info');
    };

    if (typeof runWithUploadButtonLoading === 'function') {
        await runWithUploadButtonLoading('btn-apply-atr-upload', task, 'Menyimpan ke Supabase...');
    } else {
        await task();
    }
}

function toggleAbsensiMonthlySort(column) {
    if (absensiMonthlySortState.column !== column) absensiMonthlySortState = { column, direction: 'desc' };
    else if (absensiMonthlySortState.direction === 'desc') absensiMonthlySortState.direction = 'asc';
    else absensiMonthlySortState = { column: null, direction: 'none' };
    renderAbsensiMonthlyTable();
}

function renderAbsensiMonthlyTable() {
    seedInitialPerformaHistory();
    ensureAbsensiDownloadButton();
    const thead = document.getElementById('absensi-monthly-thead');
    const tbody = document.getElementById('absensi-monthly-tbody');
    if (!thead || !tbody) return;

    const query = (document.getElementById('absensi-monthly-search')?.value || '').trim().toLowerCase();
    const monthIdx = parseInt(document.getElementById('absensi-monthly-month')?.value ?? '10', 10);
    const year = parseInt(document.getElementById('absensi-monthly-year')?.value || '2026', 10);
    const daysInMonth = new Date(year, monthIdx + 1, 0).getDate();
    const days = Array.from({ length: daysInMonth }, (_, i) => i + 1);

    const getIconCls = (col) => {
        if (absensiMonthlySortState.column === col && absensiMonthlySortState.direction === 'desc') return 'fa-sort-down text-teal-600';
        if (absensiMonthlySortState.column === col && absensiMonthlySortState.direction === 'asc') return 'fa-sort-up text-teal-600';
        return 'fa-sort text-gray-300';
    };

    thead.innerHTML = `
                <tr class="bg-gray-50 text-[10px] font-normal text-gray-600">
                    <th onclick="toggleAbsensiMonthlySort('nama')" class="py-3 px-3 font-normal cursor-pointer select-none hover:bg-gray-100 whitespace-nowrap sticky left-0 bg-gray-50 z-20 w-[136px] min-w-[136px] max-w-[136px] border-b border-r border-gray-200/70">
                        <div class="flex items-center justify-between gap-2"><span>Nama / NRP</span><i class="fa-solid ${getIconCls('nama')} text-[9px]"></i></div>
                    </th>
                    <th onclick="toggleAbsensiMonthlySort('jabatan')" class="py-3 px-3 font-normal cursor-pointer select-none hover:bg-gray-100 whitespace-nowrap sm:sticky sm:left-[136px] bg-gray-50 z-20 w-[148px] min-w-[148px] max-w-[148px] border-b border-r border-gray-200 shadow-[4px_0_8px_-4px_rgba(0,0,0,0.08)]">
                        <div class="flex items-center justify-between gap-2"><span>Jabatan / Perusahaan</span><i class="fa-solid ${getIconCls('jabatan')} text-[9px]"></i></div>
                    </th>
                    ${days.map(d => `<th class="py-2.5 px-2 text-center font-normal whitespace-nowrap bg-gray-50 border-b border-gray-100 min-w-[54px]">${d}</th>`).join('')}
                </tr>
            `;

    let rows = manpowerState.filter(mp => {
        if (!query) return true;
        if (typeof matchesManpowerSearchQuery === 'function') {
            return matchesManpowerSearchQuery(mp, query);
        }
        return `${mp.nrp} ${mp.nama} ${mp.jabatan} ${mp.perusahaan} ${mp.domisili}`.toLowerCase().includes(query);
    });

    if (absensiMonthlySortState.column && absensiMonthlySortState.direction !== 'none') {
        const col = absensiMonthlySortState.column;
        const dir = absensiMonthlySortState.direction === 'asc' ? 1 : -1;
        rows = [...rows].sort((a, b) => {
            if (col === 'nama') return a.nama.localeCompare(b.nama, 'id') * dir;
            if (col === 'jabatan') return `${a.jabatan} ${a.perusahaan}`.localeCompare(`${b.jabatan} ${b.perusahaan}`, 'id') * dir;
            return 0;
        });
    }

    if (!rows.length) {
        tbody.innerHTML = `<tr><td colspan="${days.length + 2}" class="py-10 text-center text-xs text-gray-400">Tidak ada data absensi bulanan yang cocok.</td></tr>`;
        return;
    }

    const ymPrefix = `${year}-${String(monthIdx + 1).padStart(2, '0')}`;
    tbody.innerHTML = rows.map((mp, idx) => {
        const rowBg = idx % 2 === 1 ? 'bg-gray-50' : 'bg-white';
        const outBadge = isPersonOutOfRoster(mp) ? ' <span class="text-red-600 font-semibold">(out)</span>' : '';

        return `
                    <tr class="group ${rowBg} hover:bg-teal-50 transition-colors">
                        <td class="py-2.5 px-3 whitespace-nowrap sticky left-0 z-10 ${rowBg} group-hover:bg-teal-50 w-[136px] min-w-[136px] max-w-[136px] border-b border-r border-gray-100 transition-colors">
                            <p class="text-gray-800 truncate">${escapeHtml(mp.nama)}${outBadge}</p>
                            <p class="font-mono text-[9px] text-teal-600 mt-0.5 truncate">${escapeHtml(mp.nrp)}</p>
                        </td>
                        <td class="py-2.5 px-3 whitespace-nowrap sm:sticky sm:left-[136px] z-10 ${rowBg} group-hover:bg-teal-50 w-[148px] min-w-[148px] max-w-[148px] border-b border-r border-gray-200/80 shadow-[4px_0_8px_-4px_rgba(0,0,0,0.06)] transition-colors">
                            <p class="text-gray-700 truncate">${escapeHtml(mp.jabatan || '-')}</p>
                            <p class="text-[9px] text-gray-400 mt-0.5 truncate">${escapeHtml(mp.perusahaan || '-')}</p>
                        </td>
                        ${days.map(d => {
            const dateIso = `${ymPrefix}-${String(d).padStart(2, '0')}`;
            const rec = absensiRecordsState[`${mp.id}::${dateIso}`];
            if (!rec) {
                return `<td class="py-2 px-1.5 text-center border-b border-gray-100"><button type="button" onclick="openEditAbsensiModal(${Number(mp.id)}, '${dateIso}')" class="text-gray-300 hover:text-teal-600 font-mono text-[9px] cursor-pointer">-</button></td>`;
            }
            const isOk = rec.status === 'Sesuai';
            const isRed = ['Telat Absensi', 'NC', 'Sakit', 'Izin', 'Alpha'].includes(rec.status);
            const cls = isOk ? 'text-emerald-600 font-semibold' : (isRed ? 'text-red-600 font-semibold' : 'text-gray-400');
            const label = rec.cekin ? rec.cekin.slice(0, 5) : (rec.status === 'OFF' || rec.status === '-' ? '-' : rec.status);
            return `<td class="py-2 px-1.5 text-center border-b border-gray-100 whitespace-nowrap"><button type="button" onclick="openEditAbsensiModal(${Number(mp.id)}, '${dateIso}')" title="${escapeHtml(rec.status)}" class="font-mono text-[9px] ${cls} hover:underline cursor-pointer">${escapeHtml(label)}</button></td>`;
        }).join('')}
                    </tr>
                `;
    }).join('');
}

function isAbsensiTelatOrNcStatus(status) {
    const s = String(status || '').trim().toLowerCase();
    return s === 'nc' || s === 'telat absensi' || s.includes('telat');
}

function downloadActiveAbsensiExcel() {
    if (typeof XLSX === 'undefined') {
        showToast('Library Excel (SheetJS) belum termuat.', 'error');
        return;
    }
    const monthlyPanel = document.getElementById('absensi-view-monthly');
    const isMonthlyVisible = activeAbsensiSubView === 'monthly' || (monthlyPanel && !monthlyPanel.classList.contains('hidden'));
    if (isMonthlyVisible) {
        downloadAbsensiMonthlyExcel();
    } else {
        downloadAbsensiMonitoringExcel();
    }
}

function downloadAbsensiMonitoringExcel() {
    seedInitialPerformaHistory();
    const dateInput = document.getElementById('absensi-monitoring-date');
    const activeDateIso = dateInput?.value || getTodayISO();
    const activeDateText = formatDateID(activeDateIso);
    const absQuery = (document.getElementById('absensi-monitoring-search')?.value || '').trim().toLowerCase();
    const shiftFilter = document.getElementById('absensi-shift-filter')?.value || 'all';

    const baseAbsRows = manpowerState.map(mp => {
        const rec = absensiRecordsState[`${mp.id}::${activeDateIso}`] || {
            mpId: mp.id,
            date: activeDateIso,
            code: '-',
            shift: '-',
            cekin: '',
            status: '-',
            note: ''
        };
        const resolvedStatus = resolveMonitoringAbsensiStatus(rec);
        return {
            mp,
            nrp: String(mp.nrp || ''),
            nama: `${mp.nama || ''}${isPersonOutOfRoster(mp) ? ' (out)' : ''}`,
            jabatan: mp.jabatan || '-',
            perusahaan: mp.perusahaan || '-',
            tanggal: activeDateIso,
            tanggalText: activeDateText,
            shift: rec.shift || '-',
            cekin: rec.cekin || '-',
            absensi_status: resolvedStatus,
            note: rec.note || ''
        };
    }).filter(r => {
        if (shiftFilter !== 'all' && r.shift !== shiftFilter) return false;
        if (absQuery) {
            if (typeof matchesManpowerSearchQuery === 'function') {
                if (!matchesManpowerSearchQuery(r.mp, absQuery, `${r.cekin} ${r.absensi_status} ${r.note}`)) return false;
            } else {
                const hay = `${r.nrp} ${r.nama} ${r.jabatan} ${r.perusahaan} ${r.cekin} ${r.absensi_status} ${r.note}`.toLowerCase();
                if (!hay.includes(absQuery)) return false;
            }
        }
        return true;
    });

    let absRows = baseAbsRows.filter(r => {
        if (absensiColorFilter === 'green') return r.absensi_status === 'Sesuai';
        if (absensiColorFilter === 'red') return r.absensi_status === 'NC' || r.absensi_status === 'Telat Absensi';
        return true;
    });

    if (absensiSortState.column && absensiSortState.direction !== 'none') {
        const col = absensiSortState.column;
        const dir = absensiSortState.direction === 'asc' ? 1 : -1;
        absRows.sort((a, b) => String(a[col] || '').toLowerCase().localeCompare(String(b[col] || '').toLowerCase(), 'id') * dir);
    }

    if (!absRows.length) {
        showToast('Tidak ada data Monitoring Absensi untuk diunduh.', 'info');
        return;
    }

    const headers = ['No', 'NRP', 'Nama', 'Jabatan', 'Perusahaan', 'Tanggal', 'Cekin', 'Status'];
    const dataRows = absRows.map((r, idx) => {
        const shiftHint = r.shift === 'S1' ? ' (S1)' : (r.shift === 'S2' ? ' (S2)' : '');
        const cekinDisplay = `${r.cekin}${shiftHint}`;
        const statusDisplay = r.note ? `${r.absensi_status} (${r.note})` : r.absensi_status;
        return [
            idx + 1,
            r.nrp,
            r.nama,
            r.jabatan,
            r.perusahaan,
            r.tanggalText,
            cekinDisplay,
            statusDisplay
        ];
    });

    const aoa = [headers, ...dataRows];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    const totalCols = headers.length;
    const thinBorder = {
        top: { style: 'thin', color: { rgb: 'D1D5DB' } },
        bottom: { style: 'thin', color: { rgb: 'D1D5DB' } },
        left: { style: 'thin', color: { rgb: 'D1D5DB' } },
        right: { style: 'thin', color: { rgb: 'D1D5DB' } }
    };

    const setStyledCell = (rIdx, cIdx, styleObj, forceString = false) => {
        const ref = XLSX.utils.encode_cell({ r: rIdx, c: cIdx });
        if (!ws[ref]) ws[ref] = { t: 's', v: '' };
        if (forceString) {
            ws[ref].t = 's';
            ws[ref].v = String(ws[ref].v ?? '');
        }
        ws[ref].s = styleObj;
    };

    // Styling Header (baris 0)
    for (let c = 0; c < totalCols; c++) {
        const isLeft = c === 2 || c === 3;
        setStyledCell(0, c, {
            font: { name: 'Calibri', sz: 10, bold: true, color: { rgb: '111827' } },
            fill: { patternType: 'solid', fgColor: { rgb: 'E5E7EB' } },
            alignment: { horizontal: isLeft ? 'left' : 'center', vertical: 'center' },
            border: thinBorder
        });
    }

    // Styling Data (baris 1..N): absensi benar HITAM, hanya Telat Absensi & NC yang MERAH
    absRows.forEach((r, i) => {
        const rIdx = i + 1;
        const rowFillHex = i % 2 === 1 ? 'F9FAFB' : 'FFFFFF';
        const isRed = isAbsensiTelatOrNcStatus(r.absensi_status);

        for (let c = 0; c < totalCols; c++) {
            const isLeft = c === 2 || c === 3;
            const forceStr = c === 1 || c === 5 || c === 6 || c === 7;
            const rawVal = String(dataRows[i][c] ?? '').trim();
            let fontHex = '000000';
            let isBold = false;

            if (c === 6 || c === 7) {
                if (isRed) {
                    fontHex = 'DC2626';
                    isBold = true;
                } else if (rawVal === '-' || rawVal === '') {
                    fontHex = '9CA3AF';
                } else {
                    fontHex = '000000';
                }
            }

            setStyledCell(rIdx, c, {
                font: { name: 'Calibri', sz: 10, bold: isBold, color: { rgb: fontHex } },
                fill: { patternType: 'solid', fgColor: { rgb: rowFillHex } },
                alignment: { horizontal: isLeft ? 'left' : 'center', vertical: 'center' },
                border: thinBorder
            }, forceStr);
        }
    });

    ws['!cols'] = [
        { wch: 5 },
        { wch: 13 },
        { wch: 24 },
        { wch: 22 },
        { wch: 13 },
        { wch: 16 },
        { wch: 16 },
        { wch: 18 }
    ];
    ws['!rows'] = Array.from({ length: aoa.length }, (_, idx) => ({ hpt: idx === 0 ? 22 : 19 }));

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Monitoring Absensi');
    XLSX.writeFile(wb, `Absensi_Monitoring_${activeDateIso}.xlsx`);
    showToast(`Berhasil mengunduh Monitoring Absensi (${absRows.length} personil • ${activeDateText}).`, 'success');
}

function downloadAbsensiMonthlyExcel() {
    seedInitialPerformaHistory();
    const query = (document.getElementById('absensi-monthly-search')?.value || '').trim().toLowerCase();
    const monthIdx = parseInt(document.getElementById('absensi-monthly-month')?.value ?? '10', 10);
    const year = parseInt(document.getElementById('absensi-monthly-year')?.value || '2026', 10);
    const daysInMonth = new Date(year, monthIdx + 1, 0).getDate();
    const days = Array.from({ length: daysInMonth }, (_, i) => i + 1);

    let rows = manpowerState.filter(mp => {
        if (!query) return true;
        if (typeof matchesManpowerSearchQuery === 'function') {
            return matchesManpowerSearchQuery(mp, query);
        }
        return `${mp.nrp} ${mp.nama} ${mp.jabatan} ${mp.perusahaan} ${mp.domisili}`.toLowerCase().includes(query);
    });

    if (absensiMonthlySortState.column && absensiMonthlySortState.direction !== 'none') {
        const col = absensiMonthlySortState.column;
        const dir = absensiMonthlySortState.direction === 'asc' ? 1 : -1;
        rows = [...rows].sort((a, b) => {
            if (col === 'nama') return a.nama.localeCompare(b.nama, 'id') * dir;
            if (col === 'jabatan') return `${a.jabatan} ${a.perusahaan}`.localeCompare(`${b.jabatan} ${b.perusahaan}`, 'id') * dir;
            return 0;
        });
    }

    if (!rows.length) {
        showToast('Tidak ada data Absensi Monthly untuk diunduh.', 'info');
        return;
    }

    const ymPrefix = `${year}-${String(monthIdx + 1).padStart(2, '0')}`;
    const headers = ['No', 'NRP', 'Nama', 'Jabatan', 'Perusahaan', ...days.map(d => String(d))];
    const cellMetaRows = [];

    const dataRows = rows.map((mp, idx) => {
        const namaDisplay = `${mp.nama || ''}${isPersonOutOfRoster(mp) ? ' (out)' : ''}`;
        const dayValues = [];
        const dayMeta = [];

        days.forEach(d => {
            const dateIso = `${ymPrefix}-${String(d).padStart(2, '0')}`;
            const rec = absensiRecordsState[`${mp.id}::${dateIso}`];
            if (!rec) {
                dayValues.push('-');
                dayMeta.push({ isRed: false, isEmpty: true });
                return;
            }
            const resolvedStatus = typeof resolveMonitoringAbsensiStatus === 'function'
                ? resolveMonitoringAbsensiStatus(rec)
                : String(rec.status || '-');
            const label = rec.cekin
                ? String(rec.cekin).slice(0, 5)
                : (resolvedStatus === 'OFF' || resolvedStatus === '-' ? '-' : resolvedStatus);
            const isRed = isAbsensiTelatOrNcStatus(resolvedStatus);
            const isEmpty = label === '-' || label === '';
            dayValues.push(label);
            dayMeta.push({ isRed, isEmpty });
        });

        cellMetaRows.push(dayMeta);
        return [
            idx + 1,
            String(mp.nrp || ''),
            namaDisplay,
            mp.jabatan || '-',
            mp.perusahaan || '-',
            ...dayValues
        ];
    });

    const aoa = [headers, ...dataRows];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    const totalCols = headers.length;
    const thinBorder = {
        top: { style: 'thin', color: { rgb: 'D1D5DB' } },
        bottom: { style: 'thin', color: { rgb: 'D1D5DB' } },
        left: { style: 'thin', color: { rgb: 'D1D5DB' } },
        right: { style: 'thin', color: { rgb: 'D1D5DB' } }
    };

    const setStyledCell = (rIdx, cIdx, styleObj, forceString = false) => {
        const ref = XLSX.utils.encode_cell({ r: rIdx, c: cIdx });
        if (!ws[ref]) ws[ref] = { t: 's', v: '' };
        if (forceString) {
            ws[ref].t = 's';
            ws[ref].v = String(ws[ref].v ?? '');
        }
        ws[ref].s = styleObj;
    };

    // Styling Header (baris 0) · seragam bersih seperti tabel web
    for (let c = 0; c < totalCols; c++) {
        const isLeft = c === 2 || c === 3;
        setStyledCell(0, c, {
            font: { name: 'Calibri', sz: 10, bold: true, color: { rgb: '111827' } },
            fill: { patternType: 'solid', fgColor: { rgb: 'E5E7EB' } },
            alignment: { horizontal: isLeft ? 'left' : 'center', vertical: 'center' },
            border: thinBorder
        });
    }

    // Styling Baris Data (baris 1..N) · absensi benar HITAM, hanya Telat & NC saja yang MERAH
    for (let i = 0; i < dataRows.length; i++) {
        const rIdx = i + 1;
        const rowFillHex = i % 2 === 1 ? 'F9FAFB' : 'FFFFFF';
        const dayMeta = cellMetaRows[i];

        for (let c = 0; c < totalCols; c++) {
            if (c < 5) {
                const isLeft = c === 2 || c === 3;
                setStyledCell(rIdx, c, {
                    font: { name: 'Calibri', sz: 10, bold: false, color: { rgb: '000000' } },
                    fill: { patternType: 'solid', fgColor: { rgb: rowFillHex } },
                    alignment: { horizontal: isLeft ? 'left' : 'center', vertical: 'center' },
                    border: thinBorder
                }, c === 1);
            } else {
                const meta = dayMeta[c - 5] || { isRed: false, isEmpty: true };
                const fontHex = meta.isRed ? 'DC2626' : (meta.isEmpty ? '9CA3AF' : '000000');
                setStyledCell(rIdx, c, {
                    font: { name: 'Calibri', sz: 10, bold: meta.isRed, color: { rgb: fontHex } },
                    fill: { patternType: 'solid', fgColor: { rgb: rowFillHex } },
                    alignment: { horizontal: 'center', vertical: 'center' },
                    border: thinBorder
                }, true);
            }
        }
    }

    ws['!cols'] = [
        { wch: 5 },
        { wch: 13 },
        { wch: 24 },
        { wch: 22 },
        { wch: 13 },
        ...days.map(() => ({ wch: 7.5 }))
    ];
    ws['!rows'] = Array.from({ length: aoa.length }, (_, idx) => ({ hpt: idx === 0 ? 22 : 19 }));

    const wb = XLSX.utils.book_new();
    const monthName = (typeof MONTH_NAMES_ID !== 'undefined' && MONTH_NAMES_ID[monthIdx]) ? MONTH_NAMES_ID[monthIdx] : String(monthIdx + 1);
    const safeSheetName = `Absensi ${monthName} ${year}`.slice(0, 31);
    XLSX.utils.book_append_sheet(wb, ws, safeSheetName);
    XLSX.writeFile(wb, `Absensi_Monthly_${monthName}_${year}.xlsx`);
    showToast(`Berhasil mengunduh Absensi Monthly (${rows.length} personil • ${monthName} ${year}).`, 'success');
}

function parseExcelTimeToHHMMSS(rawVal) {
    if (rawVal === null || rawVal === undefined || rawVal === '') return '';

    if (rawVal instanceof Date && !isNaN(rawVal.getTime())) {
        const hh = String(rawVal.getHours()).padStart(2, '0');
        const mm = String(rawVal.getMinutes()).padStart(2, '0');
        const ss = String(rawVal.getSeconds()).padStart(2, '0');
        return `${hh}:${mm}:${ss}`;
    }

    if (typeof rawVal === 'number' && !isNaN(rawVal)) {
        if (rawVal <= 0) return '';
        const frac = rawVal >= 1 ? (rawVal % 1) : rawVal;
        if (rawVal >= 1 && frac < 1e-6) return '';
        let totalSec = Math.round(frac * 86400);
        if (totalSec >= 86400) totalSec = totalSec % 86400;
        const hh = String(Math.floor(totalSec / 3600)).padStart(2, '0');
        const mm = String(Math.floor((totalSec % 3600) / 60)).padStart(2, '0');
        const ss = String(totalSec % 60).padStart(2, '0');
        return `${hh}:${mm}:${ss}`;
    }

    const str = String(rawVal).trim();
    if (!str || /^[-–—]+$/.test(str) || /^(null|undefined|n\/a|na|none|0)$/i.test(str)) return '';

    // Tangkap format jam (dengan/tanpa tanggal di depan & opsional AM/PM): 05:45:12, 5:45, 05.45.12, 2026-11-28 05:45:12
    const timeMatch = str.match(/(?:^|[\sT])(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?\s*(AM|PM)?(?:\s|$)/i);
    if (timeMatch) {
        let hh = parseInt(timeMatch[1], 10);
        const mm = parseInt(timeMatch[2], 10);
        const ss = timeMatch[3] !== undefined ? parseInt(timeMatch[3], 10) : 0;
        const mer = (timeMatch[4] || '').toUpperCase();
        if (mer === 'PM' && hh < 12) hh += 12;
        if (mer === 'AM' && hh === 12) hh = 0;
        if (hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59 && ss >= 0 && ss <= 59) {
            return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
        }
    }

    // Fallback bila angka disimpan sebagai string desimal Excel (mis. "0.2451388")
    if (/^0?\.\d+$/.test(str)) {
        return parseExcelTimeToHHMMSS(parseFloat(str));
    }

    return '';
}

function normalizeAbsensiExcelDate(rawVal) {
    if (rawVal === null || rawVal === undefined || rawVal === '') return '';
    if (rawVal instanceof Date && !isNaN(rawVal.getTime())) {
        return `${rawVal.getFullYear()}-${String(rawVal.getMonth() + 1).padStart(2, '0')}-${String(rawVal.getDate()).padStart(2, '0')}`;
    }
    if (typeof rawVal === 'number' && !isNaN(rawVal) && rawVal > 20000) {
        const utcDays = Math.floor(rawVal - 25569);
        const d = new Date(utcDays * 86400 * 1000);
        if (!isNaN(d.getTime())) {
            return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
        }
    }

    const str = String(rawVal).trim();
    if (!str || /^[-–—]+$/.test(str)) return '';

    // 1. YYYY-MM-DD atau YYYY/MM/DD (opsional diikuti jam)
    const ymd = str.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})(?:[\sT].*)?$/);
    if (ymd) {
        return `${ymd[1]}-${ymd[2].padStart(2, '0')}-${ymd[3].padStart(2, '0')}`;
    }

    // 2. DD/MM/YYYY, DD-MM-YYYY, atau MM/DD/YYYY (auto-deteksi jika angka tengah > 12)
    const dmy = str.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})(?:[\sT].*)?$/);
    if (dmy) {
        let p1 = parseInt(dmy[1], 10);
        let p2 = parseInt(dmy[2], 10);
        let yr = parseInt(dmy[3], 10);
        if (yr < 100) yr += 2000;
        let dd = p1;
        let mm = p2;
        if (p2 > 12 && p1 <= 12) {
            mm = p1;
            dd = p2;
        }
        if (mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31) {
            return `${yr}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
        }
    }

    // 3. DD MMM YYYY (ID / EN, mis. "28 Nov 2026" atau "28-Nov-26")
    const monMap = {
        jan: 1, feb: 2, mar: 3, apr: 4, mei: 5, may: 5, jun: 6,
        jul: 7, agu: 8, agt: 8, aug: 8, sep: 9, okt: 10, oct: 10, nov: 11, des: 12, dec: 12
    };
    const dMonY = str.match(/^(\d{1,2})[\s\-\/]([A-Za-z]{3,9})[\s\-\/](\d{2,4})/);
    if (dMonY) {
        const dd = parseInt(dMonY[1], 10);
        const mm = monMap[dMonY[2].slice(0, 3).toLowerCase()];
        let yr = parseInt(dMonY[3], 10);
        if (yr < 100) yr += 2000;
        if (mm && dd >= 1 && dd <= 31) {
            return `${yr}-${String(mm).padStart(2, '0')}-${String(dd).padStart(2, '0')}`;
        }
    }

    if (typeof normalizeExcelDate === 'function') {
        return normalizeExcelDate(rawVal);
    }
    return '';
}

function evaluateAbsensiByShiftAndTime(shiftCode, cekinStr) {
    const shift = String(shiftCode || '-').trim().toUpperCase();
    if (shift !== 'S1' && shift !== 'S2') {
        return { shift: '-', cekin: '', status: '-' };
    }
    const cleanCekin = parseExcelTimeToHHMMSS(cekinStr);
    if (!cleanCekin) {
        return { shift, cekin: '', status: 'NC' };
    }

    const parts = cleanCekin.split(':').map(x => parseInt(x, 10) || 0);
    const totalSeconds = (parts[0] * 3600) + (parts[1] * 60) + parts[2];

    if (shift === 'S1') {
        // Shift 1: toleransi maksimal 06:15:00 · di atas 06:15:00 (06:15:01+) dihitung Telat Absensi
        const limitS1 = (6 * 3600) + (15 * 60);
        return {
            shift,
            cekin: cleanCekin,
            status: totalSeconds > limitS1 ? 'Telat Absensi' : 'Sesuai'
        };
    }

    // Shift 2: toleransi maksimal 18:15:00 · di atas 18:15:00 (atau lewat tengah malam < 06:00) dihitung Telat Absensi
    const limitS2 = (18 * 3600) + (15 * 60);
    const isLateS2 = totalSeconds > limitS2 || totalSeconds < (6 * 3600);
    return {
        shift,
        cekin: cleanCekin,
        status: isLateS2 ? 'Telat Absensi' : 'Sesuai'
    };
}

function evaluateAbsensiRule(codeStr, cekinStr) {
    const code = String(codeStr || '').trim().toUpperCase();
    // Aturan acuan shift dari kolom Code:
    // - Awalan D -> Shift 1 (S1, toleransi cekin <= 06:15:00, di atas 06:15 -> Telat Absensi, tidak absensi -> NC)
    // - Awalan N -> Shift 2 (S2, toleransi cekin <= 18:15:00, di atas 18:15 -> Telat Absensi, tidak absensi -> NC)
    // - Selain itu -> strip (-)
    let shift = '-';
    if (code.startsWith('D')) {
        shift = 'S1';
    } else if (code.startsWith('N')) {
        shift = 'S2';
    } else {
        return { shift: '-', cekin: '', status: '-' };
    }
    return evaluateAbsensiByShiftAndTime(shift, cekinStr);
}

function downloadSampleRawAbsensiExcel() {
    if (typeof XLSX === 'undefined') {
        showToast('Library Excel (SheetJS) belum termuat.', 'error');
        return;
    }
    const headers = [[
        'NRP', 'Name', 'Position', 'Date', 'In', 'Out', 'Job',
        'Dept', 'Company', 'Code', 'Device', 'Owner', 'Device Count', 'Device ID'
    ]];
    const ws = XLSX.utils.aoa_to_sheet(headers);
    ws['!cols'] = [
        { wch: 12 }, { wch: 24 }, { wch: 22 }, { wch: 14 }, { wch: 12 }, { wch: 12 }, { wch: 16 },
        { wch: 14 }, { wch: 12 }, { wch: 10 }, { wch: 16 }, { wch: 14 }, { wch: 13 }, { wch: 14 }
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Template Absensi');
    XLSX.writeFile(wb, 'Template_Upload_Absensi_PANTAU_SE.xlsx');
    showToast('Template kosong Absensi (14 kolom standar) berhasil diunduh.', 'success');
}

function handleAbsensiRawFileUpload(event) {
    const file = event.target?.files?.[0];
    if (!file) return;
    if (typeof XLSX === 'undefined') {
        showToast('Library Excel (SheetJS) belum termuat.', 'error');
        return;
    }

    const fileNameEl = document.getElementById('absensi-raw-filename');
    if (fileNameEl) fileNameEl.textContent = file.name;

    const reader = new FileReader();
    reader.onload = function (e) {
        try {
            const data = new Uint8Array(e.target.result);
            const workbook = XLSX.read(data, { type: 'array', cellDates: false });
            const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
            const matrix = XLSX.utils.sheet_to_json(firstSheet, { header: 1, defval: '', raw: true });

            if (!Array.isArray(matrix) || matrix.length < 2) {
                pendingAbsensiUpload = [];
                renderAbsensiUploadPreview();
                showToast('File Absensi kosong atau tidak memiliki baris data.', 'error');
                return;
            }

            const normHeader = (h) => String(h || '').trim().toLowerCase().replace(/\s+/g, ' ');
            const findColIdx = (hdrs, aliases) => {
                for (const alias of aliases) {
                    const idx = hdrs.findIndex(h => h === alias);
                    if (idx !== -1) return idx;
                }
                return -1;
            };

            // Cari baris header (cek 10 baris pertama) yang memuat NRP dan minimal Date / In / Code
            let headerRowIdx = 0;
            let nrpIdx = -1;
            let dateIdx = -1;
            let inIdx = -1;
            let codeIdx = -1;

            const maxScan = Math.min(matrix.length, 10);
            for (let r = 0; r < maxScan; r++) {
                const hdrs = (matrix[r] || []).map(normHeader);
                const cNrp = findColIdx(hdrs, ['nrp', 'nik', 'no nrp', 'id karyawan']);
                const cDate = findColIdx(hdrs, ['date', 'tanggal', 'tgl', 'work date', 'att date']);
                const cIn = findColIdx(hdrs, ['in', 'cekin', 'check in', 'checkin', 'jam masuk', 'time in', 'clock in']);
                const cCode = findColIdx(hdrs, ['code', 'kode', 'shift', 'shift code', 'roster code']);
                if (cNrp !== -1 && (cDate !== -1 || cIn !== -1 || cCode !== -1)) {
                    headerRowIdx = r;
                    nrpIdx = cNrp;
                    dateIdx = cDate;
                    inIdx = cIn;
                    codeIdx = cCode;
                    break;
                }
            }

            if (nrpIdx === -1) {
                pendingAbsensiUpload = [];
                renderAbsensiUploadPreview();
                showToast('Kolom "NRP" tidak ditemukan. Pastikan header sesuai format (NRP, Date, In, Code).', 'error');
                return;
            }

            // Indeks cepat manpower berdasarkan NRP
            const normalizeNrp = (val) => String(val ?? '').trim().replace(/\.0+$/, '').toLowerCase();
            const stripLeadingZeros = (s) => (/^\d+$/.test(s) ? s.replace(/^0+/, '') : s);
            const mpByNrp = new Map();
            const mpByNumericNrp = new Map();
            (manpowerState || []).forEach(m => {
                const key = normalizeNrp(m.nrp);
                if (!key) return;
                mpByNrp.set(key, m);
                const stripped = stripLeadingZeros(key);
                if (stripped && !mpByNumericNrp.has(stripped)) mpByNumericNrp.set(stripped, m);
            });

            const todayIso = getTodayISO();
            const matchedByKey = new Map();
            let totalDataRows = 0;
            let ignoredCount = 0;

            for (let r = headerRowIdx + 1; r < matrix.length; r++) {
                const cols = matrix[r];
                if (!Array.isArray(cols) || cols.every(v => String(v ?? '').trim() === '')) continue;
                totalDataRows++;

                const rawNrp = normalizeNrp(cols[nrpIdx]);
                const rawDate = dateIdx !== -1 ? cols[dateIdx] : '';
                const rawIn = inIdx !== -1 ? cols[inIdx] : '';
                const rawCode = codeIdx !== -1 ? String(cols[codeIdx] ?? '').trim().toUpperCase() : '';

                const mp = rawNrp
                    ? (mpByNrp.get(rawNrp) || mpByNumericNrp.get(stripLeadingZeros(rawNrp)) || null)
                    : null;

                if (!mp) {
                    ignoredCount++;
                    continue;
                }

                const dateIso = normalizeAbsensiExcelDate(rawDate) || todayIso;
                const cekinRaw = parseExcelTimeToHHMMSS(rawIn);
                const ev = evaluateAbsensiRule(rawCode, cekinRaw);

                const itemKey = `${mp.id}::${dateIso}`;
                const nextItem = {
                    mpId: mp.id,
                    nrp: mp.nrp,
                    nama: mp.nama,
                    dateIso,
                    code: (ev.shift === 'S1' || ev.shift === 'S2') ? (rawCode || '-') : '-',
                    shift: ev.shift,
                    cekin: ev.cekin,
                    status: ev.status
                };

                // Jika 1 NRP + tanggal muncul >1 baris dalam file, prioritaskan shift valid (S1/S2) & cekin paling awal
                const prev = matchedByKey.get(itemKey);
                if (!prev) {
                    matchedByKey.set(itemKey, nextItem);
                } else {
                    const prevHasShift = prev.shift === 'S1' || prev.shift === 'S2';
                    const nextHasShift = nextItem.shift === 'S1' || nextItem.shift === 'S2';
                    if (!prevHasShift && nextHasShift) {
                        matchedByKey.set(itemKey, nextItem);
                    } else if (prevHasShift && nextHasShift) {
                        if (!prev.cekin && nextItem.cekin) {
                            matchedByKey.set(itemKey, nextItem);
                        } else if (prev.cekin && nextItem.cekin && nextItem.cekin < prev.cekin) {
                            matchedByKey.set(itemKey, nextItem);
                        }
                    }
                }
            }

            pendingAbsensiUpload = Array.from(matchedByKey.values());

            const statsWrap = document.getElementById('absensi-upload-stats');
            if (statsWrap) { statsWrap.classList.remove('hidden'); statsWrap.classList.add('grid'); }
            const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = String(v); };
            setTxt('absensi-stat-total', totalDataRows);
            setTxt('absensi-stat-matched', pendingAbsensiUpload.length);
            setTxt('absensi-stat-ignored', ignoredCount);

            renderAbsensiUploadPreview();

            if (pendingAbsensiUpload.length > 0) {
                showToast(`${pendingAbsensiUpload.length} data absensi cocok dari ${totalDataRows} baris file.`, 'info');
            } else {
                showToast('Tidak ada NRP pada file yang cocok dengan Data Manpower.', 'error');
            }
        } catch (err) {
            console.error('Gagal membaca file mentah Absensi:', err);
            showToast('Format file Absensi tidak dapat dibaca.', 'error');
        }
    };
    reader.readAsArrayBuffer(file);
}

function renderAbsensiUploadPreview() {
    const tbody = document.getElementById('absensi-upload-preview-tbody');
    const applyBtn = document.getElementById('btn-apply-absensi-upload');
    delete genericTableSortState['table-absensi-upload-preview'];

    if (applyBtn) applyBtn.disabled = pendingAbsensiUpload.length === 0;
    if (!tbody) return;

    if (pendingAbsensiUpload.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" class="py-10 text-center text-xs text-gray-400">Belum ada file mentah Absensi yang diunggah. Pilih file Excel/CSV untuk menyaring data karyawan terdaftar.</td></tr>';
        return;
    }

    tbody.innerHTML = pendingAbsensiUpload.map(item => `
                <tr class="bg-white even:bg-gray-50/60 hover:bg-teal-50/30 transition-colors">
                    <td class="py-3 px-4 font-mono text-gray-600 whitespace-nowrap">${escapeHtml(item.nrp)}</td>
                    <td class="py-3 px-4 text-gray-800 whitespace-nowrap">${escapeHtml(item.nama)}</td>
                    <td class="py-3 px-4 text-gray-600 whitespace-nowrap">${formatDateID(item.dateIso)}</td>
                    <td class="py-3 px-4 text-gray-600 whitespace-nowrap">${item.shift === 'S1' ? `${escapeHtml(item.code)} (Shift 1)` : (item.shift === 'S2' ? `${escapeHtml(item.code)} (Shift 2)` : '-')}</td>
                    <td class="py-3 px-4 font-mono text-gray-800 whitespace-nowrap">${escapeHtml(item.cekin || '-')}</td>
                    <td class="py-3 px-4 whitespace-nowrap"><span class="px-2.5 py-0.5 rounded-full ${getAbsensiStatusBadgeClass(item.status)}">${escapeHtml(item.status)}</span></td>
                </tr>
            `).join('');
}

function resetAbsensiUploadState() {
    pendingAbsensiUpload = [];
    const fileInput = document.getElementById('absensi-raw-file');
    const fileNameEl = document.getElementById('absensi-raw-filename');
    const statsWrap = document.getElementById('absensi-upload-stats');
    if (fileInput) fileInput.value = '';
    if (fileNameEl) fileNameEl.textContent = 'Pilih File Absensi (.xlsx, .xls, .csv)';
    if (statsWrap) { statsWrap.classList.add('hidden'); statsWrap.classList.remove('grid'); }
    renderAbsensiUploadPreview();
}

async function applyPendingAbsensiUpload() {
    if (!pendingAbsensiUpload.length) return;
    const saveMode = document.getElementById('absensi-upload-save-mode')?.value || 'overwrite';

    const task = async () => {
        let latestDate = '';
        let added = 0;
        let updated = 0;
        let skipped = 0;
        const rowsToSync = [];

        pendingAbsensiUpload.forEach(item => {
            const key = `${item.mpId}::${item.dateIso}`;
            const existing = absensiRecordsState[key];
            const hasExisting = Boolean(existing && existing.status && existing.status !== '-');

            if (saveMode === 'append' && hasExisting) {
                skipped++;
                return;
            }
            if (hasExisting) updated++;
            else added++;

            const rec = {
                mpId: item.mpId,
                nrp: item.nrp,
                date: item.dateIso,
                code: item.code,
                shift: item.shift,
                cekin: item.cekin,
                status: item.status,
                note: existing?.note || ''
            };
            absensiRecordsState[key] = rec;
            rowsToSync.push({ recordKey: key, ...rec });
            if (!latestDate || item.dateIso > latestDate) latestDate = item.dateIso;
        });

        if (latestDate) {
            const dateInput = document.getElementById('absensi-monitoring-date');
            if (dateInput) dateInput.value = latestDate;
        }

        if (rowsToSync.length > 0 && typeof pushAbsensiRecordsToSupabase === 'function') {
            const ok = await pushAbsensiRecordsToSupabase(rowsToSync);
            if (ok === null && typeof isSupabaseConfigured === 'function' && isSupabaseConfigured()) {
                alert('Peringatan: Data Absensi gagal tersimpan ke Supabase. Periksa koneksi internet Anda lalu coba upload ulang.');
            }
        }

        if (typeof finishUploadProgressVisual === 'function') await finishUploadProgressVisual('Data Absensi tersimpan!');
        resetAbsensiUploadState();
        closeAbsensiUploadModal();
        renderPerformaManpower();
        switchAbsensiSubView('monitoring');
        showToast(formatUploadResultToast('Data Absensi', { added, updated, skipped }, saveMode), (added + updated) > 0 ? 'success' : 'info');
    };

    if (typeof runWithUploadButtonLoading === 'function') {
        await runWithUploadButtonLoading('btn-apply-absensi-upload', task, 'Menyimpan ke Supabase...');
    } else {
        await task();
    }
}

/* ----- MODAL VALIDASI / EDIT ABSENSI ----- */
function openEditAbsensiModal(mpId, dateIso) {
    const mp = manpowerState.find(m => Number(m.id) === Number(mpId));
    if (!mp) return;

    const rec = absensiRecordsState[`${mpId}::${dateIso}`] || { shift: 'S1', cekin: '', status: 'NC', note: '' };
    const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
    setVal('edit-absensi-mp-id', String(mpId));
    setVal('edit-absensi-date', dateIso);
    setVal('edit-absensi-shift', rec.shift || '-');
    setVal('edit-absensi-cekin', rec.cekin || '');
    setVal('edit-absensi-status', rec.status || 'NC');
    setVal('edit-absensi-note', rec.note || '');

    const subEl = document.getElementById('edit-absensi-subtitle');
    if (subEl) subEl.textContent = `${mp.nama} (${mp.nrp}) • ${formatDateID(dateIso)}`;

    const modal = document.getElementById('modal-edit-absensi');
    if (modal) { modal.classList.remove('hidden'); modal.classList.add('flex'); }
}

function closeEditAbsensiModal() {
    const modal = document.getElementById('modal-edit-absensi');
    if (modal) { modal.classList.add('hidden'); modal.classList.remove('flex'); }
}

function handleEditAbsensiSubmit(event) {
    event.preventDefault();
    const mpId = document.getElementById('edit-absensi-mp-id')?.value;
    const dateIso = document.getElementById('edit-absensi-date')?.value;
    const shift = document.getElementById('edit-absensi-shift')?.value || '-';
    const cekin = (document.getElementById('edit-absensi-cekin')?.value || '').trim();
    const status = document.getElementById('edit-absensi-status')?.value || '-';
    const note = (document.getElementById('edit-absensi-note')?.value || '').trim();

    if (!mpId || !dateIso) return;
    const mp = manpowerState.find(m => Number(m.id) === Number(mpId));
    const key = `${mpId}::${dateIso}`;
    const rec = {
        mpId: Number(mpId),
        nrp: mp?.nrp || '',
        date: dateIso,
        code: shift === 'S1' ? 'DWS' : (shift === 'S2' ? 'NWS' : '-'),
        shift,
        cekin: (shift === 'S1' || shift === 'S2') ? (parseExcelTimeToHHMMSS(cekin) || cekin) : '',
        status,
        note
    };
    absensiRecordsState[key] = rec;

    if (typeof pushAbsensiRecordsToSupabase === 'function') {
        pushAbsensiRecordsToSupabase([{ recordKey: key, ...rec }]).catch(() => { });
    }

    closeEditAbsensiModal();
    renderPerformaManpower();
    showToast(`Status absensi tanggal ${formatDateID(dateIso)} berhasil diperbarui.`, 'success');
}

/* =====================================================================
 * 4B. INPUT KPI PENGAWAS & DASHBOARD KPI PENGAWAS (GL OTOMATIS & WEEK KALENDER)
 * ===================================================================== */
function getGroupLeaderManpowerList(includeHidden = false) {
    const base = manpowerState.filter(mp => {
        const role = String(mp.jabatan || '').trim().toLowerCase();
        return role === 'section' || role.includes('section head') || role === 'group leader' || role.includes('group leader') || role.includes('pengawas') || role === 'gl';
    });
    const boardMap = typeof getKpiPengawasBoardMap === 'function' ? getKpiPengawasBoardMap() : {};
    const filtered = includeHidden ? base : base.filter(mp => {
        const k = String(mp.nrp || mp.id || '').trim().toLowerCase();
        const cfg = boardMap[k];
        return !(cfg && cfg.is_visible === false);
    });
    filtered.sort((a, b) => {
        const ka = String(a.nrp || a.id || '').trim().toLowerCase();
        const kb = String(b.nrp || b.id || '').trim().toLowerCase();
        const oa = boardMap[ka]?.display_order;
        const ob = boardMap[kb]?.display_order;
        const hasOa = Number.isFinite(Number(oa));
        const hasOb = Number.isFinite(Number(ob));
        if (hasOa && hasOb && Number(oa) !== Number(ob)) return Number(oa) - Number(ob);
        if (hasOa && !hasOb) return -1;
        if (!hasOa && hasOb) return 1;
        const aSec = String(a.jabatan || '').toLowerCase().includes('section') ? 0 : 1;
        const bSec = String(b.jabatan || '').toLowerCase().includes('section') ? 0 : 1;
        if (aSec !== bSec) return aSec - bSec;
        return String(a.nama || '').localeCompare(String(b.nama || ''), 'id');
    });
    return filtered;
}

function normalizeKpiNameForMatch(raw) {
    const clean = (typeof stripLegacyTiaSuffix === 'function') ? stripLegacyTiaSuffix(raw) : String(raw || '');
    return clean.trim().toLowerCase().replace(/\s+/g, ' ');
}

function computeKpiPengawasAtrFromWeekly(mp, weekObj) {
    const result = { atrIndividu: null, atrAnakAsuh: null, totalAnakAsuh: 0, validAtrAnakCount: 0 };
    if (!mp || !weekObj || !weekObj.key) return result;
    const weeklyMap = (typeof atrWeeklyState !== 'undefined' && atrWeeklyState) ? atrWeeklyState : {};

    // 1. ATR Individu langsung dari atrWeeklyState pada weekObj.key
    const selfRec = weeklyMap[`${mp.id}::${weekObj.key}`];
    if (selfRec && selfRec.atr !== null && selfRec.atr !== undefined && selfRec.atr !== '' && !isNaN(Number(selfRec.atr))) {
        result.atrIndividu = Number(Number(selfRec.atr).toFixed(1));
    }

    // 2. ATR Anak Asuh = rata-rata ATR Weekly seluruh manpower dengan bapak_asuh = pengawas ini
    const mpNameNorm = normalizeKpiNameForMatch(mp.nama);
    const mpNrpNorm = String(mp.nrp || '').trim().toLowerCase();
    const list = Array.isArray(manpowerState) ? manpowerState : [];
    const anakAsuhVals = [];

    for (let i = 0; i < list.length; i++) {
        const child = list[i];
        if (!child || Number(child.id) === Number(mp.id)) continue;
        const baNorm = normalizeKpiNameForMatch(child.bapak_asuh);
        if (!baNorm) continue;
        const isMatch = (mpNameNorm && baNorm === mpNameNorm)
            || (mpNrpNorm && baNorm === mpNrpNorm)
            || (mpNameNorm.length >= 4 && baNorm.includes(mpNameNorm))
            || (baNorm.length >= 4 && mpNameNorm && mpNameNorm.includes(baNorm));
        if (!isMatch) continue;
        result.totalAnakAsuh += 1;
        const childRec = weeklyMap[`${child.id}::${weekObj.key}`];
        if (childRec && childRec.atr !== null && childRec.atr !== undefined && childRec.atr !== '' && !isNaN(Number(childRec.atr))) {
            anakAsuhVals.push(Number(childRec.atr));
        }
    }

    result.validAtrAnakCount = anakAsuhVals.length;
    if (anakAsuhVals.length > 0) {
        const sum = anakAsuhVals.reduce((acc, v) => acc + v, 0);
        result.atrAnakAsuh = Number((sum / anakAsuhVals.length).toFixed(1));
    }
    return result;
}

function formatKpiFreeNumber(val) {
    if (val === null || val === undefined || val === '' || isNaN(Number(val))) return '-';
    const rounded = Number(Number(val).toFixed(2));
    return Object.is(rounded, -0) ? '0' : String(rounded);
}

function getOrInitKpiRecord(mp, weekObj) {
    const key = `${mp.id}::${weekObj.key}`;
    if (!kpiPengawasStore[key]) {
        const currWeek = getCurrentCalendarWeekInfo();
        const isPastClosed = weekObj.weekNum < currWeek.weekNum;
        kpiPengawasStore[key] = {
            sap: null,
            closing_rate: null,
            sqi: null,
            atr_individu: null,
            atr_anak_asuh: null,
            status: isPastClosed ? 'Closed' : 'MTD Daily',
            updatedAt: '-'
        };
    }
    const rec = kpiPengawasStore[key];
    // Sinkronkan ATR Individu & ATR Anak Asuh otomatis dari ATR Weekly untuk weekObj ini
    const autoAtr = computeKpiPengawasAtrFromWeekly(mp, weekObj);
    if (autoAtr.atrIndividu !== null) rec.atr_individu = autoAtr.atrIndividu;
    if (autoAtr.atrAnakAsuh !== null) rec.atr_anak_asuh = autoAtr.atrAnakAsuh;
    rec._autoAtrMeta = autoAtr;
    return rec;
}

function populateKpiWeekFilters() {
    const weeks = getAvailableCalendarWeeks().slice().reverse(); // Minggu terbaru di atas
    const currWeek = getCurrentCalendarWeekInfo();
    const currIdxInDesc = weeks.findIndex(w => w.key === currWeek.key);
    const prevWeek = (currIdxInDesc >= 0 && weeks[currIdxInDesc + 1]) ? weeks[currIdxInDesc + 1] : currWeek;
    ['input-kpi-week-filter', 'dash-kpi-week-filter', 'filter-kpi-se-week'].forEach(selId => {
        const sel = document.getElementById(selId);
        if (!sel) return;
        const prev = sel.value;
        sel.innerHTML = weeks.map(w => `<option value="${w.key}">${w.label} (${w.shortRange})${w.key === currWeek.key ? ' • MTD' : ''}</option>`).join('');
        if (prev && weeks.some(w => w.key === prev)) {
            sel.value = prev;
        } else {
            // KPI SE default week minggu lalu (mis. hari ini W50 -> W49); KPI Pengawas default week sekarang
            sel.value = (selId === 'filter-kpi-se-week') ? prevWeek.key : currWeek.key;
        }
    });
}

function toggleInputKpiSort(column) {
    if (inputKpiSortState.column !== column) inputKpiSortState = { column, direction: 'desc' };
    else if (inputKpiSortState.direction === 'desc') inputKpiSortState.direction = 'asc';
    else inputKpiSortState = { column: null, direction: 'none' };

    document.querySelectorAll('[data-input-kpi-sort-icon]').forEach(icon => {
        const col = icon.getAttribute('data-input-kpi-sort-icon');
        icon.className = 'fa-solid text-[9px] transition-colors';
        if (inputKpiSortState.column === col && inputKpiSortState.direction === 'desc') icon.classList.add('fa-sort-down', 'text-teal-600');
        else if (inputKpiSortState.column === col && inputKpiSortState.direction === 'asc') icon.classList.add('fa-sort-up', 'text-teal-600');
        else icon.classList.add('fa-sort', 'text-gray-300');
    });
    renderInputKpiPengawasTable();
}

function toggleDashKpiSort(column) {
    if (dashKpiSortState.column !== column) dashKpiSortState = { column, direction: 'desc' };
    else if (dashKpiSortState.direction === 'desc') dashKpiSortState.direction = 'asc';
    else dashKpiSortState = { column: null, direction: 'none' };

    document.querySelectorAll('[data-dash-kpi-sort-icon]').forEach(icon => {
        const col = icon.getAttribute('data-dash-kpi-sort-icon');
        icon.className = 'fa-solid text-[9px] transition-colors';
        if (dashKpiSortState.column === col && dashKpiSortState.direction === 'desc') icon.classList.add('fa-sort-down', 'text-teal-600');
        else if (dashKpiSortState.column === col && dashKpiSortState.direction === 'asc') icon.classList.add('fa-sort-up', 'text-teal-600');
        else icon.classList.add('fa-sort', 'text-gray-300');
    });
    renderDashboardKpiPengawas();
}

function updateKpiField(mpId, weekKey, field, rawValue) {
    const weeks = getAvailableCalendarWeeks();
    const weekObj = weeks.find(w => w.key === weekKey) || getCurrentCalendarWeekInfo();
    const mp = manpowerState.find(m => Number(m.id) === Number(mpId));
    if (!mp) return;

    const rec = getOrInitKpiRecord(mp, weekObj);
    if (rec.status === 'Closed') return;

    const trimmed = String(rawValue ?? '').trim().replace(/,/g, '.');
    if (trimmed === '') {
        rec[field] = null;
    } else {
        const num = parseFloat(trimmed);
        if (!Number.isFinite(num)) {
            rec[field] = null;
        } else if (field === 'sap' || field === 'closing_rate' || field === 'sqi') {
            // Angka bebas tanpa batasan min/max & bukan persenan
            rec[field] = Number(num.toFixed(2));
        } else {
            rec[field] = Number(Math.max(0, Math.min(100, num)).toFixed(1));
        }
    }
    rec.updatedAt = formatDateID(getTodayISO());
    renderDashboardKpiPengawas();
}

function renderKpiCellDisplayHtml(mpId, weekKey, field, val, isClosed, cellUid, autoMeta = null) {
    const isFreeNumField = field === 'sap' || field === 'closing_rate' || field === 'sqi';
    const isAutoAtrField = field === 'atr_individu' || field === 'atr_anak_asuh';
    const hasVal = val !== null && val !== undefined && val !== '' && !isNaN(Number(val));
    const label = isFreeNumField
        ? formatKpiFreeNumber(val)
        : (hasVal ? `${Number(val).toFixed(1)}%` : '-');

    if (isAutoAtrField) {
        const subHint = field === 'atr_anak_asuh'
            ? (autoMeta && autoMeta.totalAnakAsuh > 0
                ? `${autoMeta.validAtrAnakCount}/${autoMeta.totalAnakAsuh} anak asuh`
                : 'Belum ada anak asuh')
            : 'Auto ATR Weekly';
        const valColor = hasVal
            ? (Number(val) >= 98.5 ? 'text-emerald-600 font-semibold' : 'text-amber-600 font-semibold')
            : 'text-gray-400';
        return `
            <div class="leading-tight" title="Otomatis dari ATR Weekly (${escapeHtml(subHint)})">
                <span class="font-mono ${valColor}">${label}</span>
                <p class="text-[8px] text-gray-400 mt-0.5">${escapeHtml(subHint)}</p>
            </div>
        `;
    }

    if (isClosed) {
        return `<span class="font-mono ${hasVal ? 'text-gray-500' : 'text-gray-400'}">${label}</span>`;
    }
    const cls = hasVal
        ? 'font-mono text-gray-800 hover:text-teal-700 hover:underline'
        : 'font-mono text-gray-400 hover:text-teal-600';
    return `
                <button
                    type="button"
                    onclick="startEditKpiCell(${Number(mpId)}, '${escapeJsString(weekKey)}', '${escapeJsString(field)}', '${cellUid}')"
                    title="${hasVal ? 'Klik angka untuk edit' : 'Klik untuk isi angka secara manual'}"
                    class="inline-flex items-center min-w-[36px] py-0.5 rounded px-1.5 -mx-1.5 hover:bg-teal-50 transition-colors cursor-pointer ${cls}"
                >${label}</button>
            `;
}

function startEditKpiCell(mpId, weekKey, field, cellUid) {
    if (field === 'atr_individu' || field === 'atr_anak_asuh') return;
    const cellEl = document.getElementById(`kpi-cell-${cellUid}`);
    if (!cellEl) return;

    const weeks = getAvailableCalendarWeeks();
    const weekObj = weeks.find(w => w.key === weekKey) || getCurrentCalendarWeekInfo();
    const mp = manpowerState.find(m => Number(m.id) === Number(mpId));
    if (!mp) return;
    const rec = getOrInitKpiRecord(mp, weekObj);
    if (rec.status === 'Closed') return;

    const curVal = rec[field];
    const prevAttr = (curVal !== null && curVal !== undefined && curVal !== '' && !isNaN(Number(curVal)))
        ? formatKpiFreeNumber(curVal)
        : '';

    cellEl.innerHTML = `
                <input
                    id="kpi-input-${cellUid}"
                    type="number"
                    step="any"
                    data-prev-val="${prevAttr}"
                    value="${prevAttr}"
                    placeholder="0"
                    oninput="updateKpiField(${Number(mpId)}, '${escapeJsString(weekKey)}', '${escapeJsString(field)}', this.value)"
                    onkeydown="handleKpiCellKeydown(event, ${Number(mpId)}, '${escapeJsString(weekKey)}', '${escapeJsString(field)}', '${cellUid}')"
                    onblur="commitKpiCellEdit(${Number(mpId)}, '${escapeJsString(weekKey)}', '${escapeJsString(field)}', '${cellUid}')"
                    class="w-20 px-2 py-0.5 rounded-lg border border-teal-400 bg-white font-mono text-[10px] text-gray-800 focus:outline-none focus:ring-2 focus:ring-teal-500"
                >
            `;
    const inputEl = document.getElementById(`kpi-input-${cellUid}`);
    if (inputEl) {
        inputEl.focus();
        inputEl.select();
    }
}

function restoreKpiCellDisplay(mpId, weekKey, field, cellUid) {
    const weeks = getAvailableCalendarWeeks();
    const weekObj = weeks.find(w => w.key === weekKey) || getCurrentCalendarWeekInfo();
    const mp = manpowerState.find(m => Number(m.id) === Number(mpId));
    const rec = mp ? getOrInitKpiRecord(mp, weekObj) : null;
    const cellEl = document.getElementById(`kpi-cell-${cellUid}`);
    if (cellEl && rec) {
        cellEl.innerHTML = renderKpiCellDisplayHtml(mpId, weekKey, field, rec[field], rec.status === 'Closed', cellUid);
    }
}

function handleKpiCellKeydown(event, mpId, weekKey, field, cellUid) {
    if (event.key === 'Enter') {
        event.preventDefault();
        event.target?.blur();
    } else if (event.key === 'Escape') {
        event.preventDefault();
        const inputEl = document.getElementById(`kpi-input-${cellUid}`);
        const prevVal = inputEl ? inputEl.getAttribute('data-prev-val') : '';
        if (inputEl) inputEl.dataset.cancelled = '1';
        updateKpiField(mpId, weekKey, field, prevVal);
        restoreKpiCellDisplay(mpId, weekKey, field, cellUid);
    }
}

function commitKpiCellEdit(mpId, weekKey, field, cellUid) {
    const inputEl = document.getElementById(`kpi-input-${cellUid}`);
    if (!inputEl || inputEl.dataset.cancelled === '1') return;
    updateKpiField(mpId, weekKey, field, inputEl.value);
    restoreKpiCellDisplay(mpId, weekKey, field, cellUid);

    const weeks = getAvailableCalendarWeeks();
    const weekObj = weeks.find(w => w.key === weekKey) || getCurrentCalendarWeekInfo();
    const mp = manpowerState.find(m => Number(m.id) === Number(mpId));
    if (mp && typeof pushKpiPengawasRecordToSupabase === 'function') {
        pushKpiPengawasRecordToSupabase(mp, weekKey, getOrInitKpiRecord(mp, weekObj));
    }
}

function toggleCloseKpiWeek(mpId, weekKey) {
    const weeks = getAvailableCalendarWeeks();
    const weekObj = weeks.find(w => w.key === weekKey) || getCurrentCalendarWeekInfo();
    const mp = manpowerState.find(m => Number(m.id) === Number(mpId));
    if (!mp) return;

    const rec = getOrInitKpiRecord(mp, weekObj);
    rec.status = rec.status === 'Closed' ? 'MTD Daily' : 'Closed';
    rec.updatedAt = formatDateID(getTodayISO());

    if (typeof pushKpiPengawasRecordToSupabase === 'function') {
        pushKpiPengawasRecordToSupabase(mp, weekKey, rec);
    }

    renderInputKpiPengawasTable();
    renderDashboardKpiPengawas();
    showToast(`${mp.nama} (${weekObj.label}) diubah ke status ${rec.status}.`, rec.status === 'Closed' ? 'success' : 'info');
}

function syncInputKpiHeaderLabels() {
    const tableEl = document.getElementById('input-kpi-pengawas-tbody')?.closest('table');
    if (!tableEl || tableEl.dataset.kpiHdrSynced === '1') return;
    tableEl.dataset.kpiHdrSynced = '1';
    tableEl.querySelectorAll('thead th span').forEach(sp => {
        const t = String(sp.textContent || '').trim();
        if (t === 'SAP (%)') sp.textContent = 'SAP';
        else if (t === 'Closing Rate (%)') sp.textContent = 'Closing Rate';
        else if (t === 'SQI (0-5)') sp.textContent = 'SQI';
    });
}

function renderInputKpiPengawasTable() {
    const tbody = document.getElementById('input-kpi-pengawas-tbody');
    const weekSel = document.getElementById('input-kpi-week-filter');
    if (!tbody) return;
    syncInputKpiHeaderLabels();
    if (weekSel && weekSel.options.length === 0) populateKpiWeekFilters();

    const selectedWeekKey = weekSel?.value || getCurrentCalendarWeekInfo().key;
    const weekObj = getAvailableCalendarWeeks().find(w => w.key === selectedWeekKey) || getCurrentCalendarWeekInfo();
    const query = (document.getElementById('input-kpi-search')?.value || '').trim().toLowerCase();

    const allGlList = getGroupLeaderManpowerList(true);
    const visibleGlList = getGroupLeaderManpowerList(false);
    const hiddenGlCount = Math.max(0, allGlList.length - visibleGlList.length);
    const restoreBtn = document.getElementById('btn-restore-kpi-pengawas');
    const restoreLbl = document.getElementById('btn-restore-kpi-pengawas-label');
    if (restoreBtn) restoreBtn.classList.toggle('hidden', hiddenGlCount <= 0);
    if (restoreLbl && hiddenGlCount > 0) restoreLbl.textContent = `Pulihkan (${hiddenGlCount})`;

    let rows = visibleGlList.map(mp => ({
        mp,
        rec: getOrInitKpiRecord(mp, weekObj)
    })).filter(({ mp }) => {
        if (!query) return true;
        return `${mp.nama} ${mp.nrp} ${mp.perusahaan}`.toLowerCase().includes(query);
    });

    if (inputKpiSortState.column && inputKpiSortState.direction !== 'none') {
        const col = inputKpiSortState.column;
        const dir = inputKpiSortState.direction === 'asc' ? 1 : -1;
        rows.sort((a, b) => {
            if (col === 'nama') return a.mp.nama.localeCompare(b.mp.nama, 'id') * dir;
            if (col === 'week') return 0;
            if (col === 'status') return a.rec.status.localeCompare(b.rec.status, 'id') * dir;
            return ((a.rec[col] ?? -1) - (b.rec[col] ?? -1)) * dir;
        });
    }

    if (rows.length === 0) {
        const emptyMsg = hiddenGlCount > 0 && !query
            ? `Semua pengawas (${hiddenGlCount}) sedang dihapus dari papan KPI. Klik tombol Pulihkan (${hiddenGlCount}) untuk menampilkan kembali.`
            : 'Belum ada personil berjabatan Group Leader / Section Head di Data Manpower.';
        tbody.innerHTML = `<tr><td colspan="8" class="py-10 text-center text-xs text-gray-400">${emptyMsg}</td></tr>`;
        return;
    }

    tbody.innerHTML = rows.map(({ mp, rec }) => {
        const isClosed = rec.status === 'Closed';
        const outBadge = isPersonOutOfRoster(mp) ? ' <span class="text-red-600 font-semibold">(out)</span>' : '';
        const statusBadge = isClosed
            ? '<span class="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 font-semibold">Closed</span>'
            : '<span class="px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 font-semibold">MTD Daily</span>';
        const toggleBtn = isClosed
            ? `<button type="button" onclick="toggleCloseKpiWeek(${Number(mp.id)}, '${weekObj.key}')" class="px-2 py-0.5 rounded-lg border border-gray-200 bg-white hover:bg-gray-100 text-gray-600 text-[9px] font-semibold">Buka</button>`
            : `<button type="button" onclick="toggleCloseKpiWeek(${Number(mp.id)}, '${weekObj.key}')" class="px-2 py-0.5 rounded-lg bg-teal-50 hover:bg-teal-500 text-teal-700 hover:text-white border border-teal-200 text-[9px] font-semibold transition-colors">Closing</button>`;

        return `
                    <tr data-kpi-mp-id="${Number(mp.id)}" class="bg-white even:bg-gray-50/60 hover:bg-teal-50/30 transition-colors">
                        <td class="py-3 px-3 whitespace-nowrap">
                            <p class="text-gray-800 font-medium">${escapeHtml(mp.nama)}${outBadge}</p>
                            <p class="text-[9px] text-gray-400 mt-0.5">${escapeHtml(mp.nrp)} • ${escapeHtml(mp.jabatan)} • ${escapeHtml(mp.perusahaan)}</p>
                        </td>
                        <td class="py-3 px-3 whitespace-nowrap">
                            <p class="text-gray-800 font-semibold">${weekObj.label}</p>
                            <p class="text-[8.5px] text-gray-400 mt-0.5">${weekObj.shortRange}</p>
                        </td>
                        <td id="kpi-cell-${Number(mp.id)}-sap" class="py-3 px-3 whitespace-nowrap">${renderKpiCellDisplayHtml(mp.id, weekObj.key, 'sap', rec.sap, isClosed, `${Number(mp.id)}-sap`)}</td>
                        <td id="kpi-cell-${Number(mp.id)}-closing_rate" class="py-3 px-3 whitespace-nowrap">${renderKpiCellDisplayHtml(mp.id, weekObj.key, 'closing_rate', rec.closing_rate, isClosed, `${Number(mp.id)}-closing_rate`)}</td>
                        <td id="kpi-cell-${Number(mp.id)}-sqi" class="py-3 px-3 whitespace-nowrap">${renderKpiCellDisplayHtml(mp.id, weekObj.key, 'sqi', rec.sqi, isClosed, `${Number(mp.id)}-sqi`)}</td>
                        <td id="kpi-cell-${Number(mp.id)}-atr_individu" class="py-3 px-3 whitespace-nowrap">${renderKpiCellDisplayHtml(mp.id, weekObj.key, 'atr_individu', rec.atr_individu, true, `${Number(mp.id)}-atr_individu`, rec._autoAtrMeta)}</td>
                        <td id="kpi-cell-${Number(mp.id)}-atr_anak_asuh" class="py-3 px-3 whitespace-nowrap">${renderKpiCellDisplayHtml(mp.id, weekObj.key, 'atr_anak_asuh', rec.atr_anak_asuh, true, `${Number(mp.id)}-atr_anak_asuh`, rec._autoAtrMeta)}</td>
                        <td class="py-3 px-3 whitespace-nowrap">
                            <div class="flex items-center gap-1.5">${statusBadge}${toggleBtn}</div>
                            <p class="text-[8px] text-gray-400 mt-1">Update: ${escapeHtml(rec.updatedAt)}</p>
                        </td>
                    </tr>
                `;
    }).join('');
}

function renderDashboardKpiPengawas() {
    const tbody = document.getElementById('dashboard-kpi-pengawas-tbody');
    const weekSel = document.getElementById('dash-kpi-week-filter');
    if (weekSel && weekSel.options.length === 0) populateKpiWeekFilters();

    const selectedWeekKey = weekSel?.value || getCurrentCalendarWeekInfo().key;
    const weekObj = getAvailableCalendarWeeks().find(w => w.key === selectedWeekKey) || getCurrentCalendarWeekInfo();

    const periodPill = document.getElementById('dash-kpi-period-pill');
    if (periodPill) periodPill.textContent = `${weekObj.fullLabel} • Sinkron GL Manpower`;

    let rows = getGroupLeaderManpowerList().map(mp => ({
        mp,
        rec: getOrInitKpiRecord(mp, weekObj)
    }));

    const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    if (rows.length > 0) {
        const avgFormatted = (fn, suffix) => {
            const vals = rows.map(fn).filter(v => v !== null && v !== undefined && !isNaN(Number(v)));
            if (vals.length === 0) return '-';
            const mean = vals.reduce((acc, v) => acc + Number(v), 0) / vals.length;
            return `${mean.toFixed(1)}${suffix}`;
        };
        setTxt('kpi-pengawas-avg-sap', avgFormatted(r => r.rec.sap, ''));
        setTxt('kpi-pengawas-avg-closing', avgFormatted(r => r.rec.closing_rate, ''));
        setTxt('kpi-pengawas-avg-sqi', avgFormatted(r => r.rec.sqi, ''));
        setTxt('kpi-pengawas-avg-atr-ind', avgFormatted(r => r.rec.atr_individu, '%'));
        setTxt('kpi-pengawas-avg-atr-anak', avgFormatted(r => r.rec.atr_anak_asuh, '%'));
    } else {
        setTxt('kpi-pengawas-avg-sap', '0');
        setTxt('kpi-pengawas-avg-closing', '0');
        setTxt('kpi-pengawas-avg-sqi', '0');
        setTxt('kpi-pengawas-avg-atr-ind', '0%');
        setTxt('kpi-pengawas-avg-atr-anak', '0%');
    }

    if (typeof renderKpiGlVisualBoard === 'function') {
        renderKpiGlVisualBoard(rows, weekObj);
    }

    if (!tbody) return;

    if (dashKpiSortState.column && dashKpiSortState.direction !== 'none') {
        const col = dashKpiSortState.column;
        const dir = dashKpiSortState.direction === 'asc' ? 1 : -1;
        rows.sort((a, b) => {
            if (col === 'nrp') return a.mp.nrp.localeCompare(b.mp.nrp, 'id') * dir;
            if (col === 'nama') return a.mp.nama.localeCompare(b.mp.nama, 'id') * dir;
            if (col === 'jabatan') return a.mp.jabatan.localeCompare(b.mp.jabatan, 'id') * dir;
            if (col === 'week') return a.rec.status.localeCompare(b.rec.status, 'id') * dir;
            return ((a.rec[col] ?? -1) - (b.rec[col] ?? -1)) * dir;
        });
    }

    if (rows.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" class="py-10 text-center text-xs text-gray-400">Belum ada personil berjabatan Group Leader di Data Manpower.</td></tr>';
        return;
    }

    const fmtVal = (v, suffix) => (v !== null && v !== undefined && !isNaN(Number(v))) ? `${Number(v).toFixed(1)}${suffix}` : '-';

    tbody.innerHTML = rows.map(({ mp, rec }) => {
        const outBadge = isPersonOutOfRoster(mp) ? ' <span class="text-red-600 font-semibold">(out)</span>' : '';
        const stBadge = rec.status === 'Closed'
            ? 'bg-emerald-100 text-emerald-700'
            : 'bg-amber-100 text-amber-700';

        return `
                    <tr data-kpi-mp-id="${Number(mp.id)}" class="bg-white even:bg-gray-50/60 hover:bg-teal-50/30 transition-colors">
                        <td class="py-3 px-4 font-mono text-gray-600 whitespace-nowrap">${escapeHtml(mp.nrp)}</td>
                        <td class="py-3 px-4 text-gray-800 whitespace-nowrap">${escapeHtml(mp.nama)}${outBadge}</td>
                        <td class="py-3 px-4 text-gray-600 whitespace-nowrap">${escapeHtml(mp.jabatan)} • ${escapeHtml(mp.perusahaan)}</td>
                        <td class="py-3 px-4 whitespace-nowrap">
                            <span class="text-gray-800 font-medium">${weekObj.label}</span>
                            <span class="ml-1.5 px-2 py-0.5 rounded-full text-[8.5px] ${stBadge}">${escapeHtml(rec.status)}</span>
                        </td>
                        <td class="py-3 px-4 font-mono whitespace-nowrap">
                            <p class="text-gray-800">SAP: ${formatKpiFreeNumber(rec.sap)}</p>
                            <p class="text-gray-500 text-[9px] mt-0.5">Closing: ${formatKpiFreeNumber(rec.closing_rate)}</p>
                        </td>
                        <td class="py-3 px-4 font-mono text-gray-800 whitespace-nowrap">${formatKpiFreeNumber(rec.sqi)}</td>
                        <td class="py-3 px-4 font-mono whitespace-nowrap">
                            <p class="text-emerald-600">Ind: ${fmtVal(rec.atr_individu, '%')}</p>
                            <p class="text-teal-600 text-[9px] mt-0.5">Anak Asuh: ${fmtVal(rec.atr_anak_asuh, '%')}</p>
                        </td>
                    </tr>
                `;
    }).join('');
}

/* =====================================================================
 * 6. MODAL MANPOWER (TAMBAH, DETAIL/EDIT, HAPUS, & IMPORT EXCEL)
 * ===================================================================== */
function switchManpowerModalMode(mode) {
    const formEl = document.getElementById('form-manpower');
    const excelEl = document.getElementById('manpower-excel-panel');
    const btnManual = document.getElementById('btn-mode-manual');
    const btnExcel = document.getElementById('btn-mode-excel');
    const activeCls = 'py-1.5 px-3 rounded-lg text-xs font-semibold bg-white text-teal-600 shadow-sm transition-all flex items-center justify-center gap-1.5';
    const inactiveCls = 'py-1.5 px-3 rounded-lg text-xs font-medium text-gray-600 hover:text-gray-800 transition-all flex items-center justify-center gap-1.5';

    if (mode === 'excel') {
        if (formEl) { formEl.classList.add('hidden'); formEl.classList.remove('flex'); }
        if (excelEl) { excelEl.classList.remove('hidden'); excelEl.classList.add('flex'); }
        if (btnManual) btnManual.className = inactiveCls;
        if (btnExcel) btnExcel.className = activeCls;
    } else {
        if (formEl) { formEl.classList.remove('hidden'); formEl.classList.add('flex'); }
        if (excelEl) { excelEl.classList.add('hidden'); excelEl.classList.remove('flex'); }
        if (btnManual) btnManual.className = activeCls;
        if (btnExcel) btnExcel.className = inactiveCls;
    }
}

function openManpowerModal() {
    const form = document.getElementById('form-manpower');
    if (form) form.reset();

    const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
    setVal('mp-edit-id', '');
    setVal('mp-password', '');
    ['mp-jabatan', 'mp-perusahaan', 'mp-domisili'].forEach(selId => {
        document.getElementById(selId)?.querySelectorAll('option[data-temp-opt="1"]').forEach(o => o.remove());
    });
    const showAllCb = document.getElementById('mp-docs-show-all');
    if (showAllCb) showAllCb.checked = false;
    const tiaJenisEl = document.getElementById('mp-tia-jenis');
    if (tiaJenisEl) {
        tiaJenisEl.value = 'TIA';
        tiaJenisEl.dataset.lastRole = '';
        tiaJenisEl.dataset.userPicked = '0';
        tiaJenisEl.dataset.hadActiveTia = '0';
    }
    const pwdInput = document.getElementById('mp-password');
    const pwdIcon = document.getElementById('mp-password-toggle-icon');
    if (pwdInput) {
        pwdInput.type = 'text';
        pwdInput.classList.add('pantau-masked-input');
    }
    if (pwdIcon) pwdIcon.className = 'fa-regular fa-eye text-xs';
    pendingExcelManpower = [];

    const fileEl = document.getElementById('mp-excel-file');
    const fnameEl = document.getElementById('mp-excel-filename');
    const sumEl = document.getElementById('mp-excel-summary');
    const impBtn = document.getElementById('btn-import-excel');
    if (fileEl) fileEl.value = '';
    if (fnameEl) fnameEl.textContent = 'Pilih file Excel (.xlsx / .xls)';
    if (sumEl) { sumEl.textContent = ''; sumEl.classList.add('hidden'); }
    if (impBtn) impBtn.disabled = true;

    const headerDefault = document.getElementById('mp-header-default');
    const headerProfile = document.getElementById('mp-header-profile');
    const detailTabSwitcher = document.getElementById('mp-detail-tab-switcher');
    const detailPanel = document.getElementById('manpower-detail-panel');
    const switcher = document.getElementById('mp-mode-switcher');
    const delBtn = document.getElementById('btn-delete-manpower');
    const titleEl = document.getElementById('modal-manpower-title');
    const subEl = document.getElementById('modal-manpower-subtitle');
    const submitTxt = document.getElementById('btn-submit-manpower-text');

    if (headerDefault) { headerDefault.classList.remove('hidden'); headerDefault.classList.add('flex'); }
    if (headerProfile) { headerProfile.classList.add('hidden'); headerProfile.classList.remove('flex'); }
    if (detailTabSwitcher) { detailTabSwitcher.classList.add('hidden'); detailTabSwitcher.classList.remove('flex'); }
    if (detailPanel) { detailPanel.classList.add('hidden'); detailPanel.classList.remove('flex'); }
    if (switcher) switcher.classList.remove('hidden');
    if (delBtn) { delBtn.classList.add('hidden'); delBtn.classList.remove('inline-flex'); }
    if (titleEl) titleEl.textContent = 'Tambah Data Manpower';
    if (subEl) subEl.textContent = 'Isi manual atau import massal dari Excel';
    if (submitTxt) submitTxt.textContent = 'Simpan';

    switchManpowerModalMode('manual');
    updateDocumentFieldsByRole();

    const modal = document.getElementById('modal-manpower');
    if (modal) { modal.classList.remove('hidden'); modal.classList.add('flex'); }
}

function toggleMpPasswordInputVisibility() {
    const inp = document.getElementById('mp-password');
    const icon = document.getElementById('mp-password-toggle-icon');
    if (!inp) return;
    inp.type = 'text';
    const isHidden = inp.classList.contains('pantau-masked-input');
    inp.classList.toggle('pantau-masked-input', !isHidden);
    if (icon) icon.className = isHidden ? 'fa-regular fa-eye-slash text-xs text-teal-600' : 'fa-regular fa-eye text-xs';
}

let activeManpowerDetailId = null;
let activeManpowerDetailDocKey = null;

function formatManpowerDetailStatus(docKey, dateStr) {
    if (!dateStr) return null;
    const ev = evaluateDocumentStatus(docKey, dateStr);
    const diff = ev ? ev.diffDays : null;
    if (diff === null || diff === undefined) {
        return { text: 'AKTIF', cls: 'text-emerald-600' };
    }
    if (diff < 0 || ev.level === 'mati') {
        return { text: `EXPIRED (LEWAT ${Math.abs(diff)} HR)`, cls: 'text-red-600' };
    }
    if (diff === 0) {
        return { text: 'EXPIRED HARI INI', cls: 'text-red-600' };
    }
    if (ev.level === 'kritis') {
        return { text: `KRITIS (SISA ${diff} HR)`, cls: 'text-red-600' };
    }
    if (ev.level === 'warning') {
        return { text: `SEGERA HABIS (SISA ${diff} HR)`, cls: 'text-amber-600' };
    }
    return { text: `AKTIF (SISA ${diff} HR)`, cls: 'text-emerald-600' };
}

function formatWaHref(kontak) {
    const digits = String(kontak || '').replace(/[^0-9]/g, '');
    if (!digits) return '';
    if (digits.startsWith('0')) return `https://wa.me/62${digits.slice(1)}`;
    if (digits.startsWith('62')) return `https://wa.me/${digits}`;
    return `https://wa.me/${digits}`;
}

function getDocMediaPhotosList(mediaObj) {
    if (!mediaObj || typeof mediaObj !== 'object') return [];
    const pickValid = (item) => {
        if (!item || typeof item !== 'object') return null;
        const src = item.viewUrl || item.driveUrl || item._localPreviewUrl || '';
        if (!src) return null;
        return item;
    };
    if (Array.isArray(mediaObj.photos) && mediaObj.photos.length > 0) {
        return mediaObj.photos.map(pickValid).filter(Boolean).slice(0, 3);
    }
    const single = pickValid(mediaObj);
    return single ? [single] : [];
}

function extractDriveFileIdFromUrl(url) {
    const s = String(url || '').trim();
    if (!s) return '';
    const m1 = s.match(/\/d\/([A-Za-z0-9_-]{10,})/);
    if (m1) return m1[1];
    const m2 = s.match(/[?&]id=([A-Za-z0-9_-]{10,})/);
    if (m2) return m2[1];
    return '';
}

function downloadManpowerDocPhoto(event, rawUrl, rawFileId = '', rawFileName = 'dokumen.jpg') {
    if (event) {
        event.preventDefault();
        event.stopPropagation();
    }
    const cleanUrl = String(rawUrl || '').trim();
    if (!cleanUrl) return;
    const fileId = String(rawFileId || '').trim() || extractDriveFileIdFromUrl(cleanUrl);
    const dlUrl = fileId
        ? `https://drive.google.com/uc?export=download&id=${encodeURIComponent(fileId)}`
        : cleanUrl;

    const a = document.createElement('a');
    a.href = dlUrl;
    a.download = String(rawFileName || 'dokumen.jpg');
    if (/^https?:\/\//i.test(dlUrl)) {
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
    }
    document.body.appendChild(a);
    a.click();
    a.remove();
}
window.downloadManpowerDocPhoto = downloadManpowerDocPhoto;

function buildDocPhotoAccordionContentHtml(mp, docKey, docLabel, docDate, contextScope = 'mp-detail') {
    const mediaObj = mp?.media_links && mp.media_links[docKey] ? mp.media_links[docKey] : null;
    const photos = getDocMediaPhotosList(mediaObj);
    const hasAny = photos.length > 0;
    const safeScope = String(contextScope || 'mp-detail').replace(/[^a-z0-9_-]/gi, '');
    const safeKey = String(docKey || '').replace(/[^a-z0-9_-]/gi, '');
    const inputId = `mp-doc-desktop-input-${safeScope}-${safeKey}`;
    const uploadKey = `${Number(mp?.id)}::${docKey}`;
    const uploadProg = (window.__mpDocUploadProgressMap && window.__mpDocUploadProgressMap[uploadKey]) || null;
    const isUploading = Boolean(uploadProg && uploadProg.active);

    const gridColsCls = photos.length === 1
        ? 'grid-cols-1'
        : (photos.length === 2 ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-3');

    const galleryHtml = hasAny
        ? `<div class="grid ${gridColsCls} gap-2">
            ${photos.map((ph, idx) => {
                const imgSrc = ph.viewUrl || ph.driveUrl || ph._localPreviewUrl || '';
                const driveUrl = ph.driveUrl || '';
                const fileId = ph.fileId || '';
                const fileName = ph.fileName || `${docLabel}_${idx + 1}.jpg`;
                const isPdfMedia = Boolean(imgSrc && (
                    /pdf/i.test(String(ph.mimeType || ''))
                    || /\.pdf$/i.test(fileName)
                    || /^data:application\/pdf/i.test(imgSrc)
                ));
                const dlTarget = driveUrl || imgSrc;
                if (isPdfMedia) {
                    return `
                        <div class="py-3 px-3 rounded-xl border border-gray-200 bg-white flex items-center justify-between gap-2 col-span-full">
                            <div class="flex items-center gap-2.5 min-w-0">
                                <div class="w-8 h-8 rounded-lg bg-red-100 text-red-600 flex items-center justify-center shrink-0">
                                    <i class="fa-solid fa-file-pdf text-sm"></i>
                                </div>
                                <div class="min-w-0">
                                    <p class="text-[11px] font-bold text-gray-800 truncate">${escapeHtml(fileName)}</p>
                                    <p class="text-[10px] text-gray-500">Dokumen PDF tersimpan</p>
                                </div>
                            </div>
                            <button type="button"
                                onclick="downloadManpowerDocPhoto(event, '${escapeJsString(dlTarget)}', '${escapeJsString(fileId)}', '${escapeJsString(fileName)}')"
                                title="Download dokumen"
                                class="w-8 h-8 rounded-lg bg-white border border-gray-200 hover:border-teal-300 text-teal-700 inline-flex items-center justify-center shrink-0 cursor-pointer transition-colors">
                                <i class="fa-solid fa-download text-xs"></i>
                            </button>
                        </div>
                    `;
                }
                const heightCls = photos.length === 1 ? 'max-h-52' : 'h-32 sm:h-36';
                return `
                    <div class="relative group rounded-xl overflow-hidden border border-gray-200 bg-white">
                        <img src="${escapeHtml(imgSrc)}" alt="${escapeHtml(docLabel)} ${idx + 1}"
                            onclick="if(typeof openPermitProofLightbox==='function') openPermitProofLightbox('${escapeJsString(imgSrc)}', '${escapeJsString(`${docLabel}${photos.length > 1 ? ` (${idx + 1}/${photos.length})` : ''}`)}')"
                            class="w-full ${heightCls} object-contain bg-white cursor-zoom-in">
                        <button type="button"
                            onclick="downloadManpowerDocPhoto(event, '${escapeJsString(dlTarget)}', '${escapeJsString(fileId)}', '${escapeJsString(fileName)}')"
                            title="Download foto"
                            class="absolute top-1.5 right-1.5 w-7 h-7 rounded-lg bg-black/65 hover:bg-black/85 text-white border border-white/25 inline-flex items-center justify-center shadow-xs cursor-pointer transition-colors">
                            <i class="fa-solid fa-download text-[11px]"></i>
                        </button>
                    </div>
                `;
            }).join('')}
        </div>`
        : `
            <div class="py-4 px-3 rounded-xl border border-dashed border-gray-200 bg-white text-center">
                <i class="fa-regular fa-image text-lg text-gray-300 mb-1"></i>
                <p class="text-[11px] text-gray-400">Foto dokumen ${escapeHtml(docLabel)} belum diunggah.</p>
            </div>
        `;

    const uploadingBannerHtml = isUploading ? `
        <div class="rounded-xl border border-teal-300/70 bg-teal-50/75 px-3 py-2.5 space-y-1.5">
            <div class="flex items-center justify-between gap-2 text-[11px] font-semibold text-teal-800">
                <span class="inline-flex items-center gap-2 min-w-0">
                    <i class="fa-solid fa-spinner fa-spin text-teal-600 shrink-0"></i>
                    <span class="truncate">${escapeHtml(uploadProg.label || 'Proses upload...')}</span>
                </span>
                <span class="font-mono text-[10.5px] font-bold shrink-0">${Math.max(5, Math.min(100, Number(uploadProg.percent || 15)))}%</span>
            </div>
            <div class="w-full h-1.5 rounded-full bg-teal-200/70 overflow-hidden">
                <div class="h-full rounded-full bg-teal-600 transition-all duration-300" style="width:${Math.max(5, Math.min(100, Number(uploadProg.percent || 15)))}%;"></div>
            </div>
        </div>
    ` : '';

    return `
        <div class="rounded-xl border border-teal-200/80 bg-gray-50/70 p-3 space-y-2.5">
            ${uploadingBannerHtml}
            ${galleryHtml}
            <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="flex flex-wrap items-center gap-1.5">
                    <button type="button" ${isUploading ? 'disabled' : ''}
                        onclick="triggerManpowerDocPhotoUpload(event, ${Number(mp.id)}, '${escapeHtml(docKey)}', '${escapeHtml(inputId)}')"
                        class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-65 disabled:cursor-wait text-white text-[11px] font-semibold cursor-pointer transition-colors">
                        <i class="fa-solid ${isUploading ? 'fa-spinner fa-spin' : 'fa-cloud-arrow-up'}"></i>
                        <span>${isUploading ? 'Proses upload...' : (hasAny ? 'Ganti Foto Dokumen' : 'Upload Foto Dokumen')}</span>
                    </button>
                    <span class="hidden lg:inline text-[10px] text-gray-400">atau <kbd class="px-1 py-0.5 rounded bg-gray-100 border border-gray-200 font-mono text-[9.5px] text-gray-600">Ctrl+V</kbd></span>
                    <input id="${escapeHtml(inputId)}" type="file" accept="image/*,application/pdf,.pdf" multiple class="hidden"
                        onchange="handleManpowerDocPhotoUpload(event, ${Number(mp.id)}, '${escapeHtml(docKey)}')">
                </div>
                <span class="text-[10px] text-gray-400 font-medium">${hasAny ? `${photos.length}/3 foto` : 'Maks. 3 foto'}</span>
            </div>
        </div>
    `;
}
window.buildDocPhotoAccordionContentHtml = buildDocPhotoAccordionContentHtml;

function buildMpDetailDocRowHtml(mp, label, docKey, dateStr, showStatus = true, badgeText = '') {
    const hasDate = Boolean(dateStr && String(dateStr).trim() && String(dateStr).trim() !== '-');
    const mediaObj = mp.media_links && mp.media_links[docKey] ? mp.media_links[docKey] : null;
    const hasPhoto = Boolean(mediaObj && (mediaObj.viewUrl || mediaObj.driveUrl || mediaObj._localPreviewUrl));
    const isOpen = activeManpowerDetailDocKey === docKey;
    const badgeHtml = badgeText
        ? `<span class="tia-badge-blue inline-flex items-center px-1.5 py-0.5 rounded bg-blue-600 text-white text-[9px] font-bold tracking-wide uppercase">${escapeHtml(badgeText)}</span>`
        : '';

    const st = (hasDate && showStatus) ? formatManpowerDetailStatus(docKey, dateStr) : null;
    const dateDisplay = hasDate ? formatDateID(dateStr) : 'Belum diisi';
    const eyeBtnCls = isOpen
        ? 'bg-teal-600 border-teal-600 text-white'
        : (hasPhoto
            ? 'bg-teal-100 border-teal-300 text-teal-800 hover:bg-teal-200'
            : 'bg-teal-50 hover:bg-teal-100 border-teal-200/90 text-teal-700');

    return `
        <div class="py-2.5" data-mp-detail-doc-row="${escapeHtml(docKey)}">
            <div class="flex items-center justify-between gap-2.5">
                <span class="text-[12.5px] font-semibold text-slate-600 inline-flex items-center gap-1.5 min-w-0">${escapeHtml(label)}${badgeHtml}</span>
                <div class="flex items-center gap-2 shrink-0">
                    <div class="text-right leading-tight">
                        <p class="text-[12.5px] font-bold font-mono ${hasDate ? 'text-slate-900' : 'text-slate-400'}">${escapeHtml(dateDisplay)}</p>
                        ${st ? `<p class="text-[10px] font-semibold mt-0.5 ${st.cls}">${escapeHtml(st.text)}</p>` : ''}
                    </div>
                    <button type="button" data-mp-detail-eye="${escapeHtml(docKey)}"
                        onclick="openManpowerDocPreview(${Number(mp.id)}, '${escapeHtml(docKey)}')"
                        title="${hasPhoto ? 'Lihat foto dokumen' : 'Lihat detail / unggah foto dokumen'}"
                        class="w-8 h-8 rounded-lg ${eyeBtnCls} border inline-flex items-center justify-center transition-colors shrink-0 cursor-pointer">
                        <i class="fa-regular fa-eye text-[12px]"></i>
                    </button>
                </div>
            </div>
            <div class="doc-photo-accordion-shell ${isOpen ? 'is-open' : ''}" data-mp-detail-accordion="${escapeHtml(docKey)}">
                <div class="doc-photo-accordion-inner">
                    ${buildDocPhotoAccordionContentHtml(mp, docKey, label, dateStr, 'mp-detail')}
                </div>
            </div>
        </div>
    `;
}

function renderManpowerDetailPanel(mp) {
    const panel = document.getElementById('manpower-detail-panel');
    if (!panel || !mp) return;

    // Update Dark Profile Header
    const nameEl = document.getElementById('mp-profile-name');
    const nrpEl = document.getElementById('mp-profile-nrp');
    const roleMetaEl = document.getElementById('mp-profile-role-meta');
    const waWrap = document.getElementById('mp-profile-wa-wrap');

    const cleanNama = typeof stripLegacyTiaSuffix === 'function' ? stripLegacyTiaSuffix(mp.nama) : (mp.nama || '');
    if (nameEl) nameEl.textContent = cleanNama || '-';
    if (nrpEl) nrpEl.textContent = `${mp.nrp || '-'}`;
    const metaParts = [mp.jabatan || '-', mp.perusahaan || '-', mp.domisili || ''].filter(Boolean);
    if (roleMetaEl) roleMetaEl.textContent = metaParts.join(' • ');
    if (waWrap) {
        const waHref = formatWaHref(mp.kontak);
        waWrap.innerHTML = mp.kontak
            ? `<a href="${escapeHtml(waHref || '#')}" ${waHref ? 'target="_blank" rel="noopener noreferrer"' : ''}
                   class="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-emerald-200 hover:text-white transition-colors">
                   <i class="fa-brands fa-whatsapp text-[13px]"></i>
                   <span class="font-mono">${escapeHtml(mp.kontak)}</span>
               </a>`
            : `<span class="text-[10.5px] text-teal-100/65 italic">Kontak belum diisi</span>`;
    }

    const reqDocs = typeof getAllowedDocsForRole === 'function' ? getAllowedDocsForRole(mp.jabatan) : ['PERMIT_BIB', 'MCU'];
    const docs = mp.docs || {};
    const effectiveMcu = typeof getEffectiveMcuDate === 'function' ? getEffectiveMcuDate(mp) : (mp.mcu_ulang || docs.MCU || '');

    const linkedRosterRow = Array.isArray(rosterState)
        ? rosterState.find(r => String(r.nrp || '').trim() === String(mp.nrp || '').trim())
        : null;
    const effectiveTiaRole = (typeof isDriverElfRole === 'function' && isDriverElfRole(linkedRosterRow?.jabatan || ''))
        ? linkedRosterRow.jabatan
        : (mp.jabatan || '');
    const tiaTypeBadge = typeof getManpowerTiaBadgeType === 'function' ? getManpowerTiaBadgeType(mp, effectiveTiaRole) : '';
    const showTiaJenisBadge = Boolean(tiaTypeBadge && ((typeof supportsTiaTypeSelection === 'function' && supportsTiaTypeSelection(effectiveTiaRole)) || tiaTypeBadge === 'TIA ELF'));

    const docOrder = [
        { key: 'PERMIT_BIB', label: 'Permit BIB', date: docs.PERMIT_BIB, badge: '' },
        { key: 'PERMIT_TIA', label: 'Permit TIA', date: docs.PERMIT_TIA, badge: showTiaJenisBadge ? tiaTypeBadge : '' },
        { key: 'MCU', label: 'Medical Check Up (MCU)', date: effectiveMcu, badge: '' },
        { key: 'LOTOTO', label: 'LOTOTO', date: docs.LOTOTO, badge: '' },
        { key: 'SIMPOL', label: 'SIMPOL', date: docs.SIMPOL, badge: '' },
        { key: 'SIO', label: 'SIO', date: docs.SIO, badge: '' },
        { key: 'KETINGGIAN', label: 'Sert. Ketinggian', date: docs.KETINGGIAN, badge: '' }
    ];

    const unifiedRows = docOrder
        .filter(d => reqDocs.includes(d.key))
        .map(d => buildMpDetailDocRowHtml(mp, d.label, d.key, d.date, true, d.badge));

    panel.innerHTML = `
        <div class="bg-white rounded-2xl border border-gray-200 shadow-2xs p-4 space-y-2">
            <div class="flex items-center justify-between gap-2 pb-1">
                <h4 class="text-xs font-bold text-gray-800">Status Dokumen &amp; Legalitas</h4>
            </div>
            <div class="divide-y divide-gray-100">
                ${unifiedRows.length ? unifiedRows.join('') : '<p class="text-xs text-gray-400 py-3">Belum ada dokumen wajib untuk jabatan ini.</p>'}
            </div>
        </div>
    `;
}

const MANPOWER_DOC_PREVIEW_LABELS = {
    PERMIT_BIB: 'Permit BIB',
    PERMIT_TIA: 'Permit TIA',
    SIMPOL: 'SIMPOL',
    SIO: 'SIO',
    MCU: 'Medical Check Up (MCU)',
    LOTOTO: 'LOTOTO',
    KETINGGIAN: 'Sert. Ketinggian'
};

function getManpowerDocLabel(docKey) {
    return MANPOWER_DOC_PREVIEW_LABELS[docKey] || String(docKey || '');
}

function isMobileUploadDevice() {
    const narrowScreen = typeof window !== 'undefined' && window.innerWidth < 1024;
    const touchMobileUa = typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
    const coarsePointer = typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
    return narrowScreen || touchMobileUa || coarsePointer;
}

function openManpowerDocSourceSheet(mpId, docKey) {
    const sheet = document.getElementById('modal-mp-doc-source');
    if (!sheet) return false;
    const labelEl = document.getElementById('mp-doc-source-label');
    if (labelEl) labelEl.textContent = getManpowerDocLabel(docKey);

    const bindInput = (id, allowMultiple = false) => {
        const inp = document.getElementById(id);
        if (!inp) return;
        inp.multiple = Boolean(allowMultiple);
        inp.value = '';
        inp.onchange = (ev) => {
            closeManpowerDocSourceSheet();
            handleManpowerDocPhotoUpload(ev, mpId, docKey);
        };
    };
    bindInput('mp-doc-mobile-camera-input', false);
    bindInput('mp-doc-mobile-doc-input', true);

    sheet.classList.remove('hidden');
    sheet.classList.add('flex');
    return true;
}

function closeManpowerDocSourceSheet() {
    const sheet = document.getElementById('modal-mp-doc-source');
    if (!sheet) return;
    sheet.classList.add('hidden');
    sheet.classList.remove('flex');
}

function triggerManpowerDocPhotoUpload(event, mpId, docKey, inputId = '') {
    if (event) event.preventDefault();
    const mp = manpowerState.find(m => Number(m.id) === Number(mpId));
    const hasExisting = mp ? getDocMediaPhotosList(mp.media_links?.[docKey]).length > 0 : false;
    if (isMobileUploadDevice() && openManpowerDocSourceSheet(mpId, docKey)) {
        return;
    }
    if (hasExisting) {
        openManpowerDocReviewModal(mpId, docKey, []);
        return;
    }
    const desktopInput = (inputId && document.getElementById(inputId))
        || document.getElementById(`mp-doc-desktop-input-mp-detail-${String(docKey || '').replace(/[^a-z0-9_-]/gi, '')}`)
        || document.getElementById('mp-doc-desktop-input');
    if (desktopInput) {
        desktopInput.value = '';
        desktopInput.click();
    }
}

function openManpowerDocPreview(mpId, docKey) {
    const mp = manpowerState.find(m => Number(m.id) === Number(mpId));
    if (!mp) return;
    const nextKey = activeManpowerDetailDocKey === docKey ? null : docKey;
    activeManpowerDetailDocKey = nextKey;

    const panel = document.getElementById('manpower-detail-panel');
    if (!panel) return;
    const accordions = panel.querySelectorAll('[data-mp-detail-accordion]');
    if (!accordions.length) {
        renderManpowerDetailPanel(mp);
        return;
    }
    accordions.forEach(acc => {
        const k = acc.getAttribute('data-mp-detail-accordion');
        acc.classList.toggle('is-open', Boolean(nextKey && k === nextKey));
    });
    panel.querySelectorAll('[data-mp-detail-eye]').forEach(btn => {
        const k = btn.getAttribute('data-mp-detail-eye');
        const mediaObj = mp.media_links && mp.media_links[k] ? mp.media_links[k] : null;
        const hasPhoto = Boolean(mediaObj && (mediaObj.viewUrl || mediaObj.driveUrl || mediaObj._localPreviewUrl));
        const isActive = Boolean(nextKey && k === nextKey);
        btn.className = `w-8 h-8 rounded-lg ${isActive ? 'bg-teal-600 border-teal-600 text-white' : (hasPhoto ? 'bg-teal-100 border-teal-300 text-teal-800 hover:bg-teal-200' : 'bg-teal-50 hover:bg-teal-100 border-teal-200/90 text-teal-700')} border inline-flex items-center justify-center transition-colors shrink-0 cursor-pointer`;
    });
}

function closeManpowerDocPreview() {
    activeManpowerDetailDocKey = null;
    const panel = document.getElementById('manpower-detail-panel');
    if (panel) {
        panel.querySelectorAll('[data-mp-detail-accordion]').forEach(acc => acc.classList.remove('is-open'));
    }
}

function readDocFileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (ev) => resolve(String(ev.target?.result || ''));
        reader.onerror = () => reject(new Error('Gagal membaca file.'));
        reader.readAsDataURL(file);
    });
}

let _mpDocReviewState = null;

function isValidManpowerDocFile(f) {
    if (!f) return false;
    const isImg = /^image\//i.test(f.type || '') || /\.(png|jpe?g|webp|gif|bmp|heic|heif)$/i.test(f.name || '');
    const isPdf = /^application\/pdf$/i.test(f.type || '') || /\.pdf$/i.test(f.name || '');
    return isImg || isPdf;
}

function closeManpowerDocReviewModal() {
    const el = document.getElementById('modal-mp-doc-review');
    if (el) {
        if (el._escHandler) document.removeEventListener('keydown', el._escHandler);
        el.remove();
    }
    _mpDocReviewState = null;
}
window.closeManpowerDocReviewModal = closeManpowerDocReviewModal;

function renderManpowerDocReviewModal() {
    if (!_mpDocReviewState) return;
    const { mpId, docKey, docLabel, prevList, stagedItems } = _mpDocReviewState;
    const mp = manpowerState.find(m => Number(m.id) === Number(mpId));
    const hasPrev = prevList.length > 0;
    const isDark = document.documentElement.getAttribute('data-pantau-theme') === 'obsidian-glass';
    const cardBg = isDark ? 'linear-gradient(155deg, rgba(34, 34, 38, 0.98) 0%, rgba(22, 22, 26, 0.99) 100%)' : '#FFFFFF';
    const cardBorder = isDark ? 'rgba(255, 255, 255, 0.14)' : '#E2E8F0';
    const titleColor = isDark ? '#F5F5F7' : '#0F172A';
    const subColor = isDark ? '#A1A1AA' : '#64748B';
    const boxBg = isDark ? 'rgba(255, 255, 255, 0.05)' : '#F8FAFC';

    let overlay = document.getElementById('modal-mp-doc-review');
    if (!overlay) {
        overlay = document.createElement('div');
        overlay.id = 'modal-mp-doc-review';
        overlay.style.cssText = `position:fixed;inset:0;z-index:95;display:flex;align-items:center;justify-content:center;padding:16px;background:${isDark ? 'rgba(8, 9, 12, 0.78)' : 'rgba(15, 23, 42, 0.55)'};backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);`;
        const onKey = (e) => { if (e.key === 'Escape') closeManpowerDocReviewModal(); };
        overlay._escHandler = onKey;
        overlay.addEventListener('click', (e) => { if (e.target === overlay) closeManpowerDocReviewModal(); });
        document.addEventListener('keydown', onKey);
        document.body.appendChild(overlay);
    }

    const oldPreviewHtml = hasPrev ? `
        <div class="rounded-xl p-2.5 space-y-1.5" style="background:${boxBg};border:1px solid ${cardBorder};">
            <div class="flex items-center justify-between gap-2">
                <span class="text-[10.5px] font-bold" style="color:${subColor};">Foto Lama Saat Ini (${prevList.length})</span>
                <span class="text-[10px]" style="color:${subColor};">Akan diganti jika disetujui</span>
            </div>
            <div class="flex items-center gap-2 overflow-x-auto pb-0.5">
                ${prevList.map((p, idx) => {
                    const url = p._localPreviewUrl || (typeof toDisplayableMediaUrl === 'function' ? (toDisplayableMediaUrl(p.viewUrl || p.driveUrl, p.fileId) || p.viewUrl || p.driveUrl) : (p.viewUrl || p.driveUrl || ''));
                    const isPdf = /pdf/i.test(p.mimeType || '') || /\.pdf$/i.test(p.fileName || '');
                    return isPdf
                        ? `<div class="w-16 h-16 rounded-lg flex flex-col items-center justify-center shrink-0 border text-red-600 bg-red-50/70" style="border-color:${cardBorder};"><i class="fa-solid fa-file-pdf text-base"></i><span class="text-[8px] font-bold mt-0.5">PDF ${idx + 1}</span></div>`
                        : `<img src="${escapeHtml(url)}" alt="Foto lama ${idx + 1}" referrerpolicy="no-referrer" class="w-16 h-16 rounded-lg object-cover shrink-0 border" style="border-color:${cardBorder};">`;
                }).join('')}
            </div>
        </div>
    ` : '';

    const stagedHtml = stagedItems.length > 0 ? `
        <div class="space-y-2">
            <div class="flex items-center justify-between gap-2">
                <span class="text-[11px] font-bold" style="color:${titleColor};">Pratinjau Foto Baru (${stagedItems.length}/3)</span>
                <div class="flex items-center gap-1.5">
                    ${stagedItems.length < 3 ? `
                        <button type="button" onclick="triggerManpowerDocReviewAddFile(false)"
                            class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-teal-600/15 hover:bg-teal-600/25 text-teal-600 text-[10.5px] font-bold cursor-pointer transition-colors">
                            <i class="fa-solid fa-plus text-[9px]"></i>
                            <span>Tambah</span>
                        </button>` : ''}
                    <button type="button" onclick="triggerManpowerDocReviewAddFile(true)"
                        class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10.5px] font-semibold cursor-pointer transition-colors" style="background:rgba(148,163,184,0.16);color:${titleColor};">
                        <span>Pilih Ulang</span>
                    </button>
                </div>
            </div>
            <div class="grid ${stagedItems.length === 1 ? 'grid-cols-1' : 'grid-cols-2 sm:grid-cols-3'} gap-2">
                ${stagedItems.map((it, idx) => `
                    <div class="relative rounded-xl overflow-hidden border" style="background:${boxBg};border-color:${cardBorder};">
                        ${it.isPdf
                            ? `<div class="h-44 flex flex-col items-center justify-center p-3 text-center gap-1.5"><i class="fa-solid fa-file-pdf text-3xl text-red-500"></i><span class="text-[10.5px] font-semibold break-all line-clamp-2" style="color:${titleColor};">${escapeHtml(it.file.name || 'Dokumen.pdf')}</span></div>`
                            : `<img src="${escapeHtml(it.dataUrl)}" alt="Preview foto baru ${idx + 1}" class="w-full ${stagedItems.length === 1 ? 'max-h-[300px] object-contain bg-black/5' : 'h-40 object-cover'} block mx-auto">`
                        }
                        <button type="button" onclick="removeManpowerDocReviewItem(${idx})" title="Hapus pilihan ini"
                            class="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-red-600 hover:bg-red-700 text-white inline-flex items-center justify-center shadow-sm cursor-pointer">
                            <i class="fa-solid fa-xmark text-[10px]"></i>
                        </button>
                    </div>
                `).join('')}
            </div>
            <p class="hidden lg:block text-[10px] text-center" style="color:${subColor};">Periksa foto di atas. Anda juga bisa menekan <kbd class="px-1 py-0.5 rounded border font-mono text-[9px]" style="border-color:${cardBorder};">Ctrl+V</kbd> untuk menambah screenshot lain.</p>
        </div>
    ` : `
        <div class="rounded-xl p-6 text-center space-y-2.5 border border-dashed" style="background:${boxBg};border-color:${cardBorder};">
            <div class="w-11 h-11 rounded-full bg-teal-500/15 text-teal-600 inline-flex items-center justify-center mx-auto">
                <i class="fa-solid fa-cloud-arrow-up text-base"></i>
            </div>
            <div class="space-y-0.5">
                <p class="text-xs font-bold" style="color:${titleColor};">Masukkan Foto Baru Terlebih Dahulu</p>
                <p class="text-[10.5px]" style="color:${subColor};">Foto lama belum akan berubah sebelum Anda me-review dan mengonfirmasi.</p>
            </div>
            <div class="flex flex-wrap items-center justify-center gap-2 pt-1">
                <button type="button" onclick="triggerManpowerDocReviewAddFile(true)"
                    class="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold cursor-pointer transition-colors">
                    <i class="fa-solid fa-image text-[11px]"></i>
                    <span>Pilih Foto / PDF</span>
                </button>
            </div>
            <p class="hidden lg:block text-[10.5px]" style="color:${subColor};">atau tekan <kbd class="px-1.5 py-0.5 rounded border font-mono text-[9.5px] font-bold" style="border-color:${cardBorder};">Ctrl+V</kbd> untuk tempel screenshot langsung</p>
        </div>
    `;

    const primaryLabel = hasPrev ? 'Ganti Foto Lama' : 'Simpan & Upload';
    overlay.innerHTML = `
        <div role="dialog" aria-modal="true" class="w-full max-w-[520px] max-h-[90vh] flex flex-col rounded-2xl shadow-2xl overflow-hidden" style="background:${cardBg};border:1px solid ${cardBorder};">
            <div class="px-4 py-3.5 flex items-start justify-between gap-2.5 shrink-0" style="border-bottom:1px solid ${cardBorder};">
                <div class="min-w-0">
                    <h3 class="text-[14px] font-extrabold truncate" style="color:${titleColor};">${hasPrev ? 'Review & Ganti Foto Dokumen' : 'Review Foto Dokumen'}</h3>
                    <p class="text-[11px] mt-0.5 truncate" style="color:${subColor};">${escapeHtml(docLabel)}${mp?.nama ? ' · ' + escapeHtml(mp.nama) : ''}</p>
                </div>
                <button type="button" onclick="closeManpowerDocReviewModal()"
                    class="w-7 h-7 rounded-lg inline-flex items-center justify-center cursor-pointer shrink-0" style="background:rgba(148,163,184,0.18);color:${titleColor};">
                    <i class="fa-solid fa-xmark text-xs"></i>
                </button>
            </div>
            <div class="p-4 space-y-3 overflow-y-auto flex-1">
                ${oldPreviewHtml}
                ${stagedHtml}
                <input id="mp-doc-review-file-input" type="file" accept="image/*,application/pdf,.pdf" multiple class="hidden">
            </div>
            <div class="px-4 py-3 flex items-center justify-end gap-2 shrink-0" style="border-top:1px solid ${cardBorder};">
                <button type="button" onclick="closeManpowerDocReviewModal()"
                    class="px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer transition-colors" style="background:rgba(148,163,184,0.16);color:${titleColor};">
                    Batal
                </button>
                <button type="button" onclick="confirmManpowerDocReviewUpload()" ${stagedItems.length === 0 ? 'disabled' : ''}
                    class="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs font-bold shadow-xs transition-colors cursor-pointer">
                    <i class="fa-solid fa-check text-[11px]"></i>
                    <span>${primaryLabel}</span>
                </button>
            </div>
        </div>
    `;
}

async function appendFilesToManpowerDocReviewModal(rawFiles, replaceExisting = false) {
    if (!_mpDocReviewState) return;
    const valid = Array.from(rawFiles || []).filter(isValidManpowerDocFile);
    if (!valid.length) {
        showToast('Harap pilih file foto (JPG, PNG, WEBP) atau dokumen PDF.', 'error');
        return;
    }
    const baseList = replaceExisting ? [] : _mpDocReviewState.stagedItems;
    const remain = Math.max(0, 3 - baseList.length);
    if (remain <= 0) {
        showToast('Maksimal 3 foto per dokumen. Hapus salah satu foto baru terlebih dahulu.', 'info');
        return;
    }
    if (valid.length > remain) {
        showToast(`Maksimal 3 foto · ${remain} file pertama yang ditambahkan.`, 'info');
    }
    const toRead = valid.slice(0, remain);
    const added = [];
    for (let i = 0; i < toRead.length; i++) {
        const file = toRead[i];
        const isPdf = /^application\/pdf$/i.test(file.type || '') || /\.pdf$/i.test(file.name || '');
        const mimeType = file.type || (isPdf ? 'application/pdf' : 'image/png');
        const dataUrl = await readDocFileAsDataUrl(file);
        if (dataUrl) added.push({ file, isPdf, mimeType, dataUrl });
    }
    if (!_mpDocReviewState) return;
    _mpDocReviewState.stagedItems = [...baseList, ...added].slice(0, 3);
    renderManpowerDocReviewModal();
}
window.appendFilesToManpowerDocReviewModal = appendFilesToManpowerDocReviewModal;

function triggerManpowerDocReviewAddFile(replaceExisting = false) {
    if (!_mpDocReviewState) return;
    const { mpId, docKey } = _mpDocReviewState;
    if (isMobileUploadDevice() && openManpowerDocSourceSheet(mpId, docKey)) {
        return;
    }
    const inp = document.getElementById('mp-doc-review-file-input');
    if (!inp) return;
    inp.value = '';
    inp.onchange = (ev) => {
        const files = Array.from(ev.target?.files || []);
        ev.target.value = '';
        if (files.length) appendFilesToManpowerDocReviewModal(files, replaceExisting);
    };
    inp.click();
}
window.triggerManpowerDocReviewAddFile = triggerManpowerDocReviewAddFile;

function removeManpowerDocReviewItem(idx) {
    if (!_mpDocReviewState) return;
    _mpDocReviewState.stagedItems.splice(idx, 1);
    renderManpowerDocReviewModal();
}
window.removeManpowerDocReviewItem = removeManpowerDocReviewItem;

async function openManpowerDocReviewModal(mpId, docKey, initialFiles = []) {
    const mp = manpowerState.find(m => Number(m.id) === Number(mpId));
    if (!mp) return;
    const prevList = getDocMediaPhotosList(mp.media_links?.[docKey]);
    _mpDocReviewState = {
        mpId: Number(mp.id),
        docKey,
        docLabel: getManpowerDocLabel(docKey),
        prevList,
        stagedItems: []
    };
    renderManpowerDocReviewModal();
    if (initialFiles && initialFiles.length) {
        await appendFilesToManpowerDocReviewModal(initialFiles, true);
    }
}
window.openManpowerDocReviewModal = openManpowerDocReviewModal;

async function confirmManpowerDocReviewUpload() {
    if (!_mpDocReviewState || !_mpDocReviewState.stagedItems.length) return;
    const { mpId, docKey, stagedItems } = _mpDocReviewState;
    const preparedCopy = [...stagedItems];
    closeManpowerDocReviewModal();
    await executeManpowerDocPhotoUpload(mpId, docKey, preparedCopy);
}
window.confirmManpowerDocReviewUpload = confirmManpowerDocReviewUpload;

async function handleManpowerDocPhotoUpload(event, mpId, docKey) {
    const rawFiles = Array.from(event.target?.files || []);
    const mp = manpowerState.find(m => Number(m.id) === Number(mpId));
    if (!rawFiles.length || !mp) return;

    const validFiles = rawFiles.filter(isValidManpowerDocFile);
    if (event.target) event.target.value = '';

    if (!validFiles.length) {
        showToast('Harap pilih file foto (JPG, PNG, WEBP) atau dokumen PDF.', 'error');
        return;
    }

    if (_mpDocReviewState && Number(_mpDocReviewState.mpId) === Number(mpId) && _mpDocReviewState.docKey === docKey) {
        await appendFilesToManpowerDocReviewModal(validFiles, false);
        return;
    }

    await openManpowerDocReviewModal(mpId, docKey, validFiles);
}

async function executeManpowerDocPhotoUpload(mpId, docKey, prepared) {
    const mp = manpowerState.find(m => Number(m.id) === Number(mpId));
    if (!mp || !Array.isArray(prepared) || !prepared.length) return;
    if (!mp.media_links || typeof mp.media_links !== 'object') mp.media_links = {};

    const prevList = getDocMediaPhotosList(mp.media_links[docKey]);
    const cleanUrl = (u) => (typeof sanitizeSafeMediaUrl === 'function' ? sanitizeSafeMediaUrl(u) : (/^https?:\/\//i.test(String(u || '').trim()) ? String(u).trim() : ''));

    const refreshDocViews = () => {
        activeManpowerDetailDocKey = docKey;
        renderManpowerDetailPanel(mp);
        if (typeof currentSection !== 'undefined' && currentSection === 'profil' && typeof renderProfilSection === 'function') {
            window.__activeProfilDocPhotoKey = docKey;
            renderProfilSection();
        }
    };

    const uploadKey = `${Number(mp.id)}::${docKey}`;
    const setUploadProgress = (label, percent) => {
        if (!window.__mpDocUploadProgressMap) window.__mpDocUploadProgressMap = {};
        window.__mpDocUploadProgressMap[uploadKey] = { active: true, label, percent };
        refreshDocViews();
    };
    const clearUploadProgress = () => {
        if (window.__mpDocUploadProgressMap) delete window.__mpDocUploadProgressMap[uploadKey];
    };

    try {
        if (typeof isGasConfigured !== 'function' || !isGasConfigured() || typeof uploadMediaToGas !== 'function') {
            // Replace total seluruh foto sebelumnya dengan foto baru
            const localPhotos = prepared.map(p => ({
                _localPreviewUrl: p.dataUrl,
                fileName: p.file.name,
                mimeType: p.mimeType
            }));
            mp.media_links[docKey] = {
                ...localPhotos[0],
                photos: localPhotos
            };
            clearUploadProgress();
            refreshDocViews();
            showToast('GAS Drive belum aktif · dokumen hanya tampil lokal sementara & TIDAK dikirim ke Supabase.', 'error');
            return;
        }

        const uploadedPhotos = [];
        for (let i = 0; i < prepared.length; i++) {
            const p = prepared[i];
            const stepPct = Math.round(18 + (i / prepared.length) * 68);
            setUploadProgress(`Proses upload foto ${i + 1}/${prepared.length}...`, stepPct);
            const gasRes = await uploadMediaToGas({
                dataUrl: p.dataUrl,
                mimeType: p.mimeType,
                fileName: `${docKey}_${mp.nrp}_${i + 1}_${p.file.name}`,
                module: 'MANPOWER_DOCS',
                refId: `${mp.nrp}_${docKey}_${i + 1}`,
                nrp: mp.nrp,
                label: `${docKey} (${i + 1}/${prepared.length}) - ${mp.nama}`,
                oldFileId: prevList[i]?.fileId || ''
            });
            const safeView = cleanUrl(gasRes?.viewUrl || gasRes?.driveUrl || '');
            const safeDrive = cleanUrl(gasRes?.driveUrl || '');
            if (!gasRes || !gasRes.ok || (!safeView && !safeDrive)) {
                throw new Error(gasRes?.error || 'Link Google Drive tidak diterima dari GAS.');
            }
            uploadedPhotos.push({
                mediaCode: String(gasRes.mediaCode || ''),
                fileId: String(gasRes.fileId || ''),
                viewUrl: p.isPdf ? (safeDrive || safeView) : (safeView || safeDrive),
                driveUrl: safeDrive || safeView,
                fileName: String(gasRes.fileName || p.file.name),
                mimeType: p.mimeType
            });
        }

        setUploadProgress('Menyimpan & menyinkronkan dokumen...', 92);

        // Replace total foto lama dengan foto baru (walau hanya 1 foto, foto sebelumnya terhapus & tergantikan)
        mp.media_links[docKey] = {
            ...uploadedPhotos[0],
            photos: uploadedPhotos
        };

        if (typeof patchManpowerMediaLinksToSupabase === 'function') {
            await patchManpowerMediaLinksToSupabase(mp.nrp, mp.media_links);
        } else if (typeof pushManpowerRowsToSupabase === 'function') {
            await pushManpowerRowsToSupabase([mp]);
        }

        clearUploadProgress();
        refreshDocViews();
        showToast(`${uploadedPhotos.length} dokumen ${docKey} tersimpan di Google Drive & tersinkron.`, 'success');
    } catch (err) {
        console.warn('Upload foto dokumen manpower ke GAS Drive gagal:', err);
        clearUploadProgress();
        refreshDocViews();
        showToast('Upload ke Google Drive gagal · coba lagi beberapa saat.', 'error');
    } finally {
        clearUploadProgress();
    }
}

function setManpowerSelectValueSmart(elId, rawVal) {
    const sel = document.getElementById(elId);
    if (!sel) return;
    sel.querySelectorAll('option[data-temp-opt="1"]').forEach(o => o.remove());
    const clean = String(rawVal ?? '').trim();
    if (!clean) {
        sel.value = '';
        return;
    }
    const normalizedClean = (elId === 'mp-jabatan' && typeof normalizeMasterJabatanName === 'function')
        ? normalizeMasterJabatanName(clean)
        : clean;
    const opts = Array.from(sel.options);
    const exact = opts.find(o => o.value === normalizedClean || o.value === clean);
    if (exact) {
        sel.value = exact.value;
        return;
    }
    const lower = normalizedClean.toLowerCase();
    const ci = opts.find(o => String(o.value || '').trim().toLowerCase() === lower);
    if (ci) {
        sel.value = ci.value;
        return;
    }
    const opt = document.createElement('option');
    opt.value = normalizedClean;
    opt.textContent = normalizedClean;
    opt.setAttribute('data-temp-opt', '1');
    sel.appendChild(opt);
    sel.value = clean;
}

function editManpowerDocExpiry(docKey) {
    const docInputMap = {
        PERMIT_BIB: 'mp-exp-permit-bib',
        PERMIT_TIA: 'mp-exp-permit-tia',
        MCU_AWAL: 'mp-mcu-awal',
        MCU: 'mp-mcu-ulang',
        LOTOTO: 'mp-exp-lototo',
        SIMPOL: 'mp-exp-simpol',
        SIO: 'mp-exp-sio',
        KETINGGIAN: 'mp-exp-ketinggian'
    };
    const inputId = docInputMap[docKey] || 'mp-exp-permit-bib';
    const targetInput = document.getElementById(inputId);
    const fieldWrap = targetInput?.closest('[data-doc-field]');
    if (fieldWrap && fieldWrap.classList.contains('hidden')) {
        const showAllCb = document.getElementById('mp-docs-show-all');
        if (showAllCb) showAllCb.checked = true;
    }

    switchManpowerDetailTab('edit');

    requestAnimationFrame(() => {
        const docsSec = document.getElementById('mp-docs-section');
        if (docsSec) docsSec.scrollIntoView({ behavior: 'smooth', block: 'center' });
        if (targetInput) {
            targetInput.focus({ preventScroll: true });
            targetInput.classList.add('ring-2', 'ring-teal-500');
            setTimeout(() => targetInput.classList.remove('ring-2', 'ring-teal-500'), 1400);
        }
    });
}

function isManpowerModalAdmin() {
    return typeof getActiveUserProfile === 'function' && getActiveUserProfile().type === 'admin';
}

function switchManpowerDetailTab(tab) {
    const isAdmin = isManpowerModalAdmin();
    if (tab === 'edit' && !isAdmin) {
        if (typeof showToast === 'function') showToast('Hanya Admin yang dapat mengubah data manpower.', 'warning');
        tab = 'detail';
    }
    const detailPanel = document.getElementById('manpower-detail-panel');
    const formEl = document.getElementById('form-manpower');
    const excelEl = document.getElementById('manpower-excel-panel');
    const btnDetail = document.getElementById('btn-mp-tab-detail');
    const btnEdit = document.getElementById('btn-mp-tab-edit');

    const activeCls = 'py-1.5 px-3 rounded-lg text-xs font-bold bg-white text-teal-700 shadow-sm transition-all flex items-center justify-center gap-1.5 focus:outline-none';
    const inactiveCls = 'py-1.5 px-3 rounded-lg text-xs font-semibold text-gray-600 hover:text-gray-900 transition-all flex items-center justify-center gap-1.5 focus:outline-none';

    if (excelEl) { excelEl.classList.add('hidden'); excelEl.classList.remove('flex'); }
    if (btnEdit) btnEdit.classList.toggle('hidden', !isAdmin);

    if (tab === 'edit') {
        if (detailPanel) { detailPanel.classList.add('hidden'); detailPanel.classList.remove('flex'); }
        if (formEl) { formEl.classList.remove('hidden'); formEl.classList.add('flex'); }
        if (btnDetail) btnDetail.className = inactiveCls;
        if (btnEdit) btnEdit.className = activeCls;
        if (typeof updateDocumentFieldsByRole === 'function') updateDocumentFieldsByRole();
    } else {
        if (formEl) { formEl.classList.add('hidden'); formEl.classList.remove('flex'); }
        if (detailPanel) { detailPanel.classList.remove('hidden'); detailPanel.classList.add('flex'); }
        if (btnDetail) btnDetail.className = activeCls;
        if (btnEdit) btnEdit.className = inactiveCls;
        const mp = manpowerState.find(m => Number(m.id) === Number(activeManpowerDetailId));
        if (mp) renderManpowerDetailPanel(mp);
    }
}

function openManpowerDetailModal(id, initialTab = 'detail') {
    const mp = manpowerState.find(m => Number(m.id) === Number(id));
    if (!mp) return;
    const isAdmin = isManpowerModalAdmin();

    activeManpowerDetailId = Number(mp.id);
    activeManpowerDetailDocKey = null;

    const showAllCb = document.getElementById('mp-docs-show-all');
    if (showAllCb) showAllCb.checked = false;

    const setVal = (elId, v) => { const el = document.getElementById(elId); if (el) el.value = v || ''; };
    setVal('mp-edit-id', String(mp.id));
    setVal('mp-nrp', mp.nrp);
    setVal('mp-nama', typeof stripLegacyTiaSuffix === 'function' ? stripLegacyTiaSuffix(mp.nama) : mp.nama);
    setManpowerSelectValueSmart('mp-jabatan', mp.jabatan);
    setManpowerSelectValueSmart('mp-perusahaan', mp.perusahaan || 'PPA');
    setManpowerSelectValueSmart('mp-domisili', mp.domisili || 'Mess');
    setVal('mp-kontak', mp.kontak);
    setVal('mp-email', mp.email);
    // Hanya Admin yang boleh melihat/mengisi field password manpower lain
    setVal('mp-password', isAdmin ? ((mp.password || '').trim() || mp.nrp || '') : '');
    const pwdInput = document.getElementById('mp-password');
    const pwdIcon = document.getElementById('mp-password-toggle-icon');
    if (pwdInput) {
        pwdInput.type = 'text';
        pwdInput.classList.add('pantau-masked-input');
    }
    if (pwdIcon) pwdIcon.className = 'fa-regular fa-eye text-xs';
    setVal('mp-exp-permit-bib', mp.docs?.PERMIT_BIB);
    setVal('mp-exp-permit-tia', mp.docs?.PERMIT_TIA);
    const tiaJenisEl = document.getElementById('mp-tia-jenis');
    if (tiaJenisEl) {
        const explicitTiaJenis = typeof normalizeTiaJenisValue === 'function'
            ? normalizeTiaJenisValue(mp.docs?.PERMIT_TIA_JENIS || mp.docs?.tia_jenis || '')
            : '';
        const linkedRosterRow = Array.isArray(rosterState)
            ? rosterState.find(r => String(r.nrp || '').trim() === String(mp.nrp || '').trim())
            : null;
        const matchedRosterRole = (typeof isDriverElfRole === 'function' && isDriverElfRole(linkedRosterRow?.jabatan || ''))
            ? linkedRosterRow.jabatan
            : '';
        const effectiveInitialRole = matchedRosterRole || mp.jabatan || '';
        const resolvedTiaJenis = explicitTiaJenis || (typeof getDefaultTiaJenisForRole === 'function' ? getDefaultTiaJenisForRole(effectiveInitialRole) : 'TIA');
        tiaJenisEl.value = resolvedTiaJenis;
        tiaJenisEl.dataset.lastRole = effectiveInitialRole;
        tiaJenisEl.dataset.userPicked = (explicitTiaJenis || Boolean(matchedRosterRole)) ? '1' : '0';
        tiaJenisEl.dataset.hadActiveTia = (typeof isActivePermitTiaDate === 'function' && isActivePermitTiaDate(mp.docs?.PERMIT_TIA)) ? '1' : '0';
    }
    setVal('mp-mcu-awal', mp.mcu_awal);
    setVal('mp-mcu-ulang', typeof getEffectiveMcuDate === 'function' ? getEffectiveMcuDate(mp) : (mp.mcu_ulang || mp.docs?.MCU));
    setVal('mp-exp-lototo', mp.docs?.LOTOTO);
    setVal('mp-exp-simpol', mp.docs?.SIMPOL);
    setVal('mp-exp-sio', mp.docs?.SIO);
    setVal('mp-exp-ketinggian', mp.docs?.KETINGGIAN);

    const headerDefault = document.getElementById('mp-header-default');
    const headerProfile = document.getElementById('mp-header-profile');
    const detailTabSwitcher = document.getElementById('mp-detail-tab-switcher');
    const switcher = document.getElementById('mp-mode-switcher');
    const delBtn = document.getElementById('btn-delete-manpower');
    const submitTxt = document.getElementById('btn-submit-manpower-text');

    if (headerDefault) { headerDefault.classList.add('hidden'); headerDefault.classList.remove('flex'); }
    if (headerProfile) { headerProfile.classList.remove('hidden'); headerProfile.classList.add('flex'); }
    if (detailTabSwitcher) {
        detailTabSwitcher.classList.toggle('hidden', !isAdmin);
        detailTabSwitcher.classList.toggle('flex', isAdmin);
    }
    if (switcher) switcher.classList.add('hidden');
    if (delBtn) {
        delBtn.classList.toggle('hidden', !isAdmin);
        delBtn.classList.toggle('inline-flex', isAdmin);
    }
    if (submitTxt) submitTxt.textContent = 'Simpan Perubahan';

    updateDocumentFieldsByRole();
    renderManpowerDetailPanel(mp);
    switchManpowerDetailTab((isAdmin && initialTab === 'edit') ? 'edit' : 'detail');

    const modal = document.getElementById('modal-manpower');
    if (modal) { modal.classList.remove('hidden'); modal.classList.add('flex'); }
}

function closeManpowerModal() {
    closeManpowerDocSourceSheet();
    const pwdInput = document.getElementById('mp-password');
    if (pwdInput) {
        pwdInput.value = '';
        pwdInput.type = 'text';
        pwdInput.classList.add('pantau-masked-input');
    }
    const modal = document.getElementById('modal-manpower');
    if (modal) { modal.classList.add('hidden'); modal.classList.remove('flex'); }
}

function refreshOpenManpowerDetailModal() {
    const modal = document.getElementById('modal-manpower');
    if (!modal || modal.classList.contains('hidden')) return;
    const panel = document.getElementById('manpower-detail-panel');
    if (!panel || panel.classList.contains('hidden')) return;
    if (!activeManpowerDetailId && activeManpowerDetailId !== 0) return;

    const nrpInModal = String(document.getElementById('mp-nrp')?.value || '').trim();
    const mp = (Array.isArray(manpowerState) ? manpowerState : []).find(m =>
        Number(m.id) === Number(activeManpowerDetailId)
        || (nrpInModal && String(m.nrp || '').trim() === nrpInModal)
    );
    if (!mp) {
        closeManpowerModal();
        return;
    }
    activeManpowerDetailId = Number(mp.id);
    renderManpowerDetailPanel(mp);
}

function autoFillMcuUlangFromAwal() {
    const awalEl = document.getElementById('mp-mcu-awal');
    const ulangEl = document.getElementById('mp-mcu-ulang');
    if (!awalEl || !ulangEl) return;
    const awalVal = String(awalEl.value || '').trim();
    if (!awalVal) return;
    if (typeof calculateMcuExpiryFromAwal === 'function') {
        ulangEl.value = calculateMcuExpiryFromAwal(awalVal, 9);
    }
}

function handleManpowerSubmit(event) {
    event.preventDefault();
    if (!isManpowerModalAdmin()) {
        showToast('Hanya Admin yang dapat mengubah atau menambahkan data manpower.', 'error');
        return;
    }
    const getVal = (id) => (document.getElementById(id)?.value || '').trim();
    const editId = getVal('mp-edit-id');
    const nrp = getVal('mp-nrp');
    const rawNama = getVal('mp-nama');
    const nama = typeof stripLegacyTiaSuffix === 'function' ? stripLegacyTiaSuffix(rawNama) : rawNama;
    const jabatan = getVal('mp-jabatan');

    if (!nrp || !nama || !jabatan) {
        showToast('NRP, Nama Lengkap, dan Jabatan wajib diisi.', 'error');
        return;
    }

    const permitTiaExp = getVal('mp-exp-permit-tia');
    const supportsTiaSelect = typeof supportsTiaTypeSelection === 'function' && supportsTiaTypeSelection(jabatan);
    const selectedTiaJenis = typeof normalizeTiaJenisValue === 'function'
        ? (normalizeTiaJenisValue(getVal('mp-tia-jenis')) || getDefaultTiaJenisForRole(jabatan))
        : (getVal('mp-tia-jenis') || 'TIA');
    const resolvedTiaJenis = (!permitTiaExp || !supportsTiaSelect) ? '' : selectedTiaJenis;

    const mcuAwal = getVal('mp-mcu-awal');
    const mcuUlangVal = getVal('mp-mcu-ulang') || (mcuAwal && typeof calculateMcuExpiryFromAwal === 'function' ? calculateMcuExpiryFromAwal(mcuAwal, 9) : '');

    const payload = {
        nrp,
        nama,
        jabatan,
        perusahaan: getVal('mp-perusahaan') || 'PPA',
        domisili: getVal('mp-domisili') || 'Mess',
        kontak: getVal('mp-kontak'),
        email: getVal('mp-email'),
        password: getVal('mp-password') || nrp,
        mcu_awal: mcuAwal,
        mcu_ulang: mcuUlangVal,
        docs: {
            PERMIT_BIB: getVal('mp-exp-permit-bib'),
            PERMIT_TIA: permitTiaExp,
            PERMIT_TIA_JENIS: resolvedTiaJenis,
            MCU: mcuUlangVal,
            LOTOTO: getVal('mp-exp-lototo'),
            SIMPOL: getVal('mp-exp-simpol'),
            SIO: getVal('mp-exp-sio'),
            KETINGGIAN: getVal('mp-exp-ketinggian')
        }
    };

    if (editId) {
        const idx = manpowerState.findIndex(m => Number(m.id) === Number(editId));
        if (idx !== -1) {
            const oldNrp = String(manpowerState[idx].nrp || '').trim();
            const duplicateOther = manpowerState.find((m, i) => i !== idx && String(m.nrp || '').trim().toLowerCase() === nrp.toLowerCase());
            if (duplicateOther) {
                showToast(`NRP ${nrp} sudah digunakan oleh ${duplicateOther.nama || 'personil lain'}.`, 'error');
                return;
            }
            manpowerState[idx] = {
                ...manpowerState[idx],
                ...payload,
                docs: { ...(manpowerState[idx].docs || {}), ...payload.docs }
            };
            if (typeof pushManpowerRowsToSupabase === 'function') pushManpowerRowsToSupabase([manpowerState[idx]]);
            if (oldNrp && oldNrp.toLowerCase() !== nrp.toLowerCase() && typeof deleteManpowerRowsFromSupabase === 'function') {
                deleteManpowerRowsFromSupabase([oldNrp]);
            }
            if (typeof autoClearUpdatedPermitSubmissions === 'function') {
                autoClearUpdatedPermitSubmissions([manpowerState[idx]]);
            }
        }
        closeManpowerModal();
        if (typeof syncAllMasterConnections === 'function') syncAllMasterConnections(false);
        else renderManpowerTable();
        showToast(`Data & exp dokumen ${nama} (${nrp}) berhasil diperbarui.`, 'success');
    } else {
        const dupNew = manpowerState.find(m => String(m.nrp || '').trim().toLowerCase() === nrp.toLowerCase());
        if (dupNew) {
            showToast(`NRP ${nrp} sudah terdaftar atas nama ${dupNew.nama || '-'}.`, 'error');
            return;
        }
        const nextId = manpowerState.reduce((m, x) => Math.max(m, Number(x.id) || 0), 0) + 1;
        const created = { id: nextId, atr: 100.0, ...payload };
        manpowerState.push(created);
        if (typeof pushManpowerRowsToSupabase === 'function') pushManpowerRowsToSupabase([created]);
        closeManpowerModal();
        if (typeof syncAllMasterConnections === 'function') syncAllMasterConnections(false);
        else renderManpowerTable();
        showToast(`Manpower ${nama} berhasil ditambahkan & tersinkron ke Performa.`, 'success');
    }
}

function deleteManpowerFromModal() {
    if (!isManpowerModalAdmin()) {
        showToast('Hanya Admin yang dapat menghapus data manpower.', 'error');
        return;
    }
    const editId = document.getElementById('mp-edit-id')?.value;
    const mp = manpowerState.find(m => Number(m.id) === Number(editId));
    if (!mp) return;

    openConfirmDeleteModal({
        title: 'Konfirmasi Hapus Data Manpower',
        message: `Apakah Anda yakin ingin menghapus <strong>${escapeHtml(mp.nama)}</strong> (NRP: ${escapeHtml(mp.nrp)})? Data juga akan otomatis terhapus dari menu <strong>Performa Manpower</strong>.`,
        confirmText: 'Ya, Hapus Data',
        onConfirm: () => {
            if (typeof pushItemsToRecycleBin === 'function') pushItemsToRecycleBin('manpower', [mp]);
            manpowerState = manpowerState.filter(m => Number(m.id) !== Number(editId));
            if (typeof deleteManpowerRowsFromSupabase === 'function' && mp.nrp) {
                deleteManpowerRowsFromSupabase([mp.nrp]);
            }
            closeManpowerModal();
            if (typeof syncAllMasterConnections === 'function') syncAllMasterConnections(false);
            else renderManpowerTable();
            showToast(`Data ${mp.nama} (${mp.nrp}) telah dihapus.`, 'info');
        }
    });
}

/**
 * Mengunduh Template Excel Manpower KOSONG (hanya judul kolom yang diperlukan).
 */
function downloadManpowerExcelTemplate() {
    if (typeof XLSX === 'undefined') {
        showToast('Library Excel (SheetJS) belum termuat.', 'error');
        return;
    }
    const headers = [[
        'NRP', 'Nama Lengkap', 'Jabatan / Role', 'Perusahaan', 'Domisili',
        'Password', 'Kontak', 'Email', 'Permit BIB', 'Permit TIA', 'Awal MCU',
        'MCU Ulang', 'LOTOTO', 'SIMPOL', 'SIO', 'Sert. Ketinggian'
    ]];
    const worksheet = XLSX.utils.aoa_to_sheet(headers);
    worksheet['!cols'] = headers[0].map(() => ({ wch: 16 }));
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Template Manpower');
    XLSX.writeFile(workbook, 'Template_Data_Manpower_PANTAU_SE.xlsx');
    showToast('Template kosong Data Manpower (judul kolom saja) berhasil diunduh.', 'success');
}

function downloadManpowerExcel() {
    if (typeof XLSX === 'undefined') {
        showToast('Library Excel (SheetJS) belum termuat.', 'error');
        return;
    }

    const rawQuery = (document.getElementById('manpower-search')?.value || '').trim();
    const query = rawQuery.toLowerCase();
    let rows = manpowerState.filter(mp => {
        if (!query) return true;
        if (typeof matchesManpowerSearchQuery === 'function') {
            return matchesManpowerSearchQuery(mp, rawQuery);
        }
        return `${mp.nrp} ${mp.nama} ${mp.jabatan} ${mp.perusahaan} ${mp.domisili} ${mp.kontak} ${mp.email}`.toLowerCase().includes(query);
    });

    if (manpowerSortState.column && manpowerSortState.direction !== 'none') {
        const col = manpowerSortState.column;
        const dir = manpowerSortState.direction === 'asc' ? 1 : -1;
        rows = [...rows].sort((a, b) => {
            if (ALL_DOC_KEYS.includes(col)) {
                const allowA = getAllowedDocsForRole(a.jabatan).includes(col);
                const allowB = getAllowedDocsForRole(b.jabatan).includes(col);
                const dateA = col === 'MCU' ? getEffectiveMcuDate(a) : a.docs?.[col];
                const dateB = col === 'MCU' ? getEffectiveMcuDate(b) : b.docs?.[col];
                const dA = allowA && dateA ? (getDiffDaysFromToday(dateA) ?? 999999) : 999999;
                const dB = allowB && dateB ? (getDiffDaysFromToday(dateB) ?? 999999) : 999999;
                return (dA - dB) * dir;
            }
            return String(a[col] || '').toLowerCase().localeCompare(String(b[col] || ''), 'id') * dir;
        });
    }

    if (!rows.length) {
        showToast('Tidak ada Data Manpower untuk diunduh.', 'info');
        return;
    }

    const headers = [
        'No', 'NRP', 'Nama Lengkap', 'Status', 'Jabatan / Role', 'Perusahaan', 'Domisili',
        'Bapak Asuh', 'Kontak', 'Email', 'Permit BIB', 'Permit TIA', 'Awal MCU',
        'MCU Ulang', 'LOTOTO', 'SIMPOL', 'SIO', 'Sert. Ketinggian'
    ];
    const aoa = [
        headers,
        ...rows.map((mp, idx) => {
            const allowedDocs = getAllowedDocsForRole(mp.jabatan);
            const docVal = (key) => {
                const val = mp.docs?.[key] || '';
                if (val) return val;
                return allowedDocs.includes(key) ? '' : '-';
            };
            const mcuUlangVal = (typeof getEffectiveMcuDate === 'function' ? getEffectiveMcuDate(mp) : '') || docVal('MCU');
            return [
                idx + 1,
                mp.nrp || '',
                mp.nama || '',
                isPersonOutOfRoster(mp) ? 'Out' : 'Aktif',
                mp.jabatan || '',
                mp.perusahaan || '',
                mp.domisili || '',
                String(mp.bapak_asuh || '').trim() || '-',
                mp.kontak || '',
                mp.email || '',
                docVal('PERMIT_BIB'),
                docVal('PERMIT_TIA'),
                mp.mcu_awal || '',
                mcuUlangVal,
                docVal('LOTOTO'),
                docVal('SIMPOL'),
                docVal('SIO'),
                docVal('KETINGGIAN')
            ];
        })
    ];

    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws['!cols'] = [
        { wch: 5 }, { wch: 13 }, { wch: 24 }, { wch: 8 }, { wch: 22 }, { wch: 12 }, { wch: 12 },
        { wch: 20 }, { wch: 16 }, { wch: 24 }, { wch: 13 }, { wch: 13 }, { wch: 13 },
        { wch: 13 }, { wch: 13 }, { wch: 13 }, { wch: 13 }, { wch: 16 }
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Data Manpower');
    XLSX.writeFile(wb, `Data_Manpower_PANTAU_SE_${getTodayISO()}.xlsx`);
    showToast(`Berhasil mengunduh Data Manpower (${rows.length} personil) ke Excel.`, 'success');
}

function handleManpowerExcelFileChange(event) {
    const file = event.target?.files?.[0];
    if (!file) return;
    if (typeof XLSX === 'undefined') {
        showToast('Library Excel (SheetJS) belum termuat.', 'error');
        return;
    }

    const nameEl = document.getElementById('mp-excel-filename');
    const sumEl = document.getElementById('mp-excel-summary');
    const importBtn = document.getElementById('btn-import-excel');
    if (nameEl) nameEl.textContent = file.name;

    const reader = new FileReader();
    reader.onload = function (e) {
        try {
            const data = new Uint8Array(e.target.result);
            const wb = XLSX.read(data, { type: 'array' });
            const ws = wb.Sheets[wb.SheetNames[0]];
            const rows = XLSX.utils.sheet_to_json(ws, { defval: '' });

            pendingExcelManpower = rows.map(row => {
                const nrp = String(findRowValueByAliases(row, ['NRP', 'NIK']) || '').trim();
                const rawNama = String(findRowValueByAliases(row, ['Nama Lengkap', 'Nama', 'Name']) || '').trim();
                const nama = typeof stripLegacyTiaSuffix === 'function' ? stripLegacyTiaSuffix(rawNama) : rawNama;
                const jabatan = String(findRowValueByAliases(row, ['Jabatan / Role', 'Jabatan', 'Role', 'Position']) || '').trim();
                if (!nrp || !nama) return null;
                const mcuAwal = normalizeExcelDate(findRowValueByAliases(row, ['Awal MCU', 'MCU Awal']));
                const rawMcuUlang = normalizeExcelDate(findRowValueByAliases(row, ['MCU Ulang']));
                const rawExpMcu = normalizeExcelDate(findRowValueByAliases(row, ['Exp MCU', 'MCU']));
                const explicitMcu = rawMcuUlang || rawExpMcu;
                const legacy12 = (mcuAwal && typeof calculateMcuExpiryFromAwal === 'function') ? calculateMcuExpiryFromAwal(mcuAwal, 12) : '';
                const auto9 = (mcuAwal && typeof calculateMcuExpiryFromAwal === 'function') ? calculateMcuExpiryFromAwal(mcuAwal, 9) : '';
                const effectiveMcu = (!explicitMcu || (legacy12 && explicitMcu === legacy12)) ? (auto9 || explicitMcu) : explicitMcu;
                return {
                    nrp,
                    nama,
                    jabatan: jabatan || 'Oilman',
                    perusahaan: String(findRowValueByAliases(row, ['Perusahaan', 'Comp', 'Company']) || 'PPA').trim(),
                    domisili: String(findRowValueByAliases(row, ['Domisili']) || 'Mess').trim(),
                    password: String(findRowValueByAliases(row, ['Password', 'Kata Sandi', 'Sandi', 'Pass']) || '').trim() || nrp,
                    kontak: String(findRowValueByAliases(row, ['Kontak', 'No HP', 'HP']) || '').trim(),
                    email: String(findRowValueByAliases(row, ['Email']) || '').trim(),
                    mcu_awal: mcuAwal,
                    mcu_ulang: effectiveMcu,
                    docs: {
                        PERMIT_BIB: normalizeExcelDate(findRowValueByAliases(row, ['Permit BIB'])),
                        PERMIT_TIA: normalizeExcelDate(findRowValueByAliases(row, ['Permit TIA'])),
                        MCU: effectiveMcu,
                        LOTOTO: normalizeExcelDate(findRowValueByAliases(row, ['LOTOTO'])),
                        SIMPOL: normalizeExcelDate(findRowValueByAliases(row, ['SIMPOL'])),
                        SIO: normalizeExcelDate(findRowValueByAliases(row, ['SIO'])),
                        KETINGGIAN: normalizeExcelDate(findRowValueByAliases(row, ['Sert. Ketinggian', 'Sertifikat Ketinggian', 'Ketinggian']))
                    }
                };
            }).filter(Boolean);

            if (sumEl) {
                sumEl.textContent = `${pendingExcelManpower.length} baris valid siap diimport`;
                sumEl.classList.remove('hidden');
            }
            if (importBtn) importBtn.disabled = pendingExcelManpower.length === 0;
        } catch (err) {
            console.error('Gagal membaca Excel Manpower:', err);
            showToast('File Excel Manpower gagal dibaca.', 'error');
        }
    };
    reader.readAsArrayBuffer(file);
}

async function handleManpowerExcelImport() {
    if (!pendingExcelManpower.length) return;
    if (!isManpowerModalAdmin()) {
        showToast('Hanya Admin yang dapat mengimpor Data Manpower.', 'error');
        return;
    }
    const saveMode = document.getElementById('mp-excel-save-mode')?.value || 'overwrite';

    const executeImport = async () => {
        let added = 0;
        let updated = 0;
        let skipped = 0;
        let removedNrps = [];
        const rowsToImport = [...pendingExcelManpower];
        pendingExcelManpower = [];

        const mergeManpowerOverwrite = (prev, item) => {
            const prevDocs = (prev && prev.docs && typeof prev.docs === 'object') ? prev.docs : {};
            const itemDocs = (item && item.docs && typeof item.docs === 'object') ? item.docs : {};
            const mergedDocs = { ...prevDocs };
            Object.keys(itemDocs).forEach((k) => {
                if (itemDocs[k]) mergedDocs[k] = itemDocs[k];
            });
            const hasExplicitExcelPass = Boolean(item.password && String(item.password).trim() !== String(item.nrp || '').trim());
            return {
                ...prev,
                ...item,
                jabatan: item.jabatan || prev.jabatan || 'Oilman',
                perusahaan: item.perusahaan || prev.perusahaan || 'PPA',
                domisili: item.domisili || prev.domisili || 'Mess',
                password: hasExplicitExcelPass ? item.password : (prev.password || item.password || item.nrp),
                kontak: item.kontak || prev.kontak || '',
                email: item.email || prev.email || '',
                mcu_awal: item.mcu_awal || prev.mcu_awal || '',
                mcu_ulang: item.mcu_ulang || prev.mcu_ulang || '',
                docs: mergedDocs
            };
        };

        if (saveMode === 'replace_all') {
            const prevMap = new Map();
            const prevNrps = [];
            manpowerState.forEach(m => {
                const cleanNrp = String(m.nrp || '').trim();
                if (!cleanNrp) return;
                prevMap.set(cleanNrp.toLowerCase(), m);
                prevNrps.push(cleanNrp);
            });

            const dedupNew = new Map();
            rowsToImport.forEach(item => {
                const k = String(item.nrp || '').trim().toLowerCase();
                if (k) dedupNew.set(k, item);
            });

            let nextId = manpowerState.reduce((m, x) => Math.max(m, Number(x.id) || 0), 0) + 1;
            const replacedList = [];
            dedupNew.forEach((item, key) => {
                const prev = prevMap.get(key);
                if (prev) {
                    replacedList.push(mergeManpowerOverwrite(prev, item));
                    updated++;
                } else {
                    replacedList.push({ id: nextId++, atr: 100.0, ...item });
                    added++;
                }
            });

            removedNrps = prevNrps.filter(n => !dedupNew.has(n.toLowerCase()));
            manpowerState = replacedList;

            if (removedNrps.length && typeof deleteManpowerRowsFromSupabase === 'function') {
                if (typeof reportUploadProgress === 'function') {
                    reportUploadProgress(15, `Menghapus ${removedNrps.length} NRP lama di Supabase...`);
                }
                await deleteManpowerRowsFromSupabase(removedNrps).catch(() => { });
            }
            if (typeof pushManpowerRowsToSupabase === 'function' && manpowerState.length) {
                const ok = await pushManpowerRowsToSupabase(manpowerState);
                if (ok === null && typeof isSupabaseConfigured === 'function' && isSupabaseConfigured()) {
                    alert('Peringatan: Data Manpower gagal tersimpan ke Supabase. Periksa koneksi internet Anda lalu coba upload ulang.');
                }
            }
        } else {
            const mutatedNrps = new Set();
            rowsToImport.forEach(item => {
                const normNrp = String(item.nrp || '').trim().toLowerCase();
                const existingIdx = manpowerState.findIndex(m => String(m.nrp).trim().toLowerCase() === normNrp);
                if (existingIdx !== -1) {
                    if (saveMode === 'append') {
                        skipped++;
                        return;
                    }
                    manpowerState[existingIdx] = mergeManpowerOverwrite(manpowerState[existingIdx], item);
                    mutatedNrps.add(normNrp);
                    updated++;
                } else {
                    const nextId = manpowerState.reduce((m, x) => Math.max(m, Number(x.id) || 0), 0) + 1;
                    manpowerState.push({ id: nextId, atr: 100.0, ...item });
                    if (normNrp) mutatedNrps.add(normNrp);
                    added++;
                }
            });

            if (typeof pushManpowerRowsToSupabase === 'function' && mutatedNrps.size > 0) {
                const affected = manpowerState.filter(m => mutatedNrps.has(String(m.nrp || '').trim().toLowerCase()));
                if (affected.length) {
                    const ok = await pushManpowerRowsToSupabase(affected);
                    if (ok === null && typeof isSupabaseConfigured === 'function' && isSupabaseConfigured()) {
                        showToast('Peringatan: Data Manpower gagal tersimpan ke Supabase. Periksa koneksi Anda.', 'error');
                    }
                }
            }
        }

        if (typeof autoClearUpdatedPermitSubmissions === 'function') {
            autoClearUpdatedPermitSubmissions();
        }
        if (typeof finishUploadProgressVisual === 'function') await finishUploadProgressVisual('Data Manpower tersimpan!');
        closeManpowerModal();
        if (typeof syncAllMasterConnections === 'function') syncAllMasterConnections(false);
        else renderManpowerTable();
        if (saveMode === 'replace_all') {
            showToast(`Data Manpower diganti penuh (${added} baru, ${updated} diperbarui, ${removedNrps.length} NRP lama dihapus).`, 'success');
        } else {
            showToast(formatUploadResultToast('Data Manpower', { added, updated, skipped }, saveMode), (added + updated) > 0 ? 'success' : 'info');
        }
    };

    const runImport = () => {
        if (typeof runWithUploadButtonLoading === 'function') {
            return runWithUploadButtonLoading('btn-import-excel', executeImport, 'Menyimpan ke Supabase...');
        }
        return executeImport();
    };

    if (saveMode === 'replace_all' && typeof openConfirmDeleteModal === 'function') {
        openConfirmDeleteModal({
            title: 'Ganti Seluruh Data Manpower?',
            message: `Mode <strong>Ganti Semua</strong> akan menghapus NRP lama yang tidak ada di file Excel (${pendingExcelManpower.length} baris impor) dari aplikasi &amp; Supabase. Lanjutkan?`,
            confirmText: 'Ya, Ganti Semua',
            confirmIcon: 'fa-triangle-exclamation',
            danger: true,
            onConfirm: runImport
        });
        return;
    }
    await runImport();
}

// Pasang tombol Download Absensi sejak awal agar ikut terbungkus rapi di toolbar desktop & mobile
if (typeof document !== 'undefined') {
    ensureAbsensiDownloadButton();
}
