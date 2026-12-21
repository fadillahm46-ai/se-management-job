/* =====================================================================
 * MODUL UNIVERSAL TABLE SELECT & QUICK BULK DELETE
 * - Menambahkan kolom checkbox Select (header Select All + per baris)
 *   di paling kiri SEMUA tabel data pada aplikasi PANTAU SE
 * - Otomatis menggeser offset sticky-left (+36px) & mendukung rowspan/colspan
 * - Menampilkan Bulk Action Bar dengan tombol Delete cepat begitu >= 1 baris dipilih
 * - Mendukung Shift+Click range select & Pilih Semua lintas halaman pagination
 * ===================================================================== */

const BULK_COL_WIDTH_PX = 36;
const bulkTableStateMap = new WeakMap();
let bulkSelectInitialized = false;

function getBulkTbodyId(tableEl) {
    return tableEl?.querySelector('tbody')?.id || tableEl?.id || '';
}

function getBulkTableState(tableEl) {
    let st = bulkTableStateMap.get(tableEl);
    if (!st) {
        st = { selected: new Set(), lastClickedKey: null };
        bulkTableStateMap.set(tableEl, st);
    }
    return st;
}

function shiftStickyLeftOffset(cellEl) {
    if (!cellEl || cellEl.dataset.bulkStickyShifted === '1') return;
    const cls = cellEl.className || '';
    if (!/\b(?:sm:)?sticky\b/.test(cls)) return;

    if (/\b(?:sm:)?left-0\b/.test(cls)) {
        cellEl.style.left = `${BULK_COL_WIDTH_PX}px`;
        cellEl.dataset.bulkStickyShifted = '1';
        return;
    }
    const m = cls.match(/\b(?:sm:)?left-\[(\d+)px\]/);
    if (m) {
        const origPx = parseInt(m[1], 10);
        if (!isNaN(origPx)) {
            cellEl.style.left = `${origPx + BULK_COL_WIDTH_PX}px`;
            cellEl.dataset.bulkStickyShifted = '1';
        }
    }
}

function hasAnyStickyLeftCol(tableEl) {
    if (!tableEl) return false;
    return Boolean(tableEl.querySelector('th.sticky, td.sticky, [class*="left-0"], [class*="sm:sticky"]'));
}

function extractBulkRowKey(tbodyId, tr, groupIndex) {
    if (!tr) return '';
    if (tr.dataset.rowId) return String(tr.dataset.rowId);

    // Hindari tr.innerHTML pada tabel 30+ kolom — baca atribut onclick/id secara ringan & lazy
    let _cachedActStr = null;
    const getActionStr = () => {
        if (_cachedActStr !== null) return _cachedActStr;
        const parts = [];
        const nodes = tr.querySelectorAll('[onclick], [id^="roster-nrp-cell-"]');
        for (let i = 0; i < nodes.length; i++) {
            const oc = nodes[i].getAttribute('onclick');
            if (oc) parts.push(oc);
            if (nodes[i].id) parts.push(nodes[i].id);
        }
        _cachedActStr = parts.join(' ');
        return _cachedActStr;
    };
    const firstTd = tr.querySelector('td:not([data-bulk-col])');
    const getCellText = (idx) => {
        const cells = Array.from(tr.children).filter(el => el.tagName === 'TD' && !el.hasAttribute('data-bulk-col'));
        return (cells[idx]?.textContent || '').trim();
    };
    const findMpIdByNrpText = (txt) => {
        const m = String(txt || '').match(/\b\d{5,}\b/);
        if (!m || !Array.isArray(manpowerState)) return '';
        const found = manpowerState.find(p => String(p.nrp || '').trim() === m[0]);
        return found ? String(found.id) : '';
    };

    switch (tbodyId) {
        case 'manpower-table-body': {
            const m = getActionStr().match(/openManpowerDetailModal\((\d+)\)/);
            return m ? m[1] : '';
        }
        case 'komisioning-table-body': {
            const m = getActionStr().match(/openKomisioningDetailModal\((\d+)\)/);
            return m ? m[1] : '';
        }
        case 'rental-bib-tbody': {
            const m = getActionStr().match(/openRentalDetailModal\((?:'([^']+)'|"([^"]+)"|(\d+))\)/);
            return m ? (m[1] || m[2] || m[3] || '') : '';
        }
        case 'crane-timeframe-tbody': {
            const m = getActionStr().match(/openCraneScheduleDetailModal\((\d+)\)/);
            return m ? m[1] : '';
        }
        case 'punishment-history-tbody': {
            const m = getActionStr().match(/confirmDeletePunishmentRecord\((\d+)\)/);
            return m ? m[1] : '';
        }
        case 'roster-table-body': {
            const nrpEl = tr.querySelector('[id^="roster-nrp-cell-"]');
            if (nrpEl) return nrpEl.id.replace('roster-nrp-cell-', '');
            const m = getActionStr().match(/openRosterPersonInlineEdit\((\d+)\)/);
            return m ? m[1] : '';
        }
        case 'master-manpower-tbody': {
            const s = getActionStr();
            const m = s.match(/confirmDeleteMasterManpower\((\d+)\)/) || s.match(/openManpowerDetailModal\((\d+)\)/);
            return m ? m[1] : '';
        }
        case 'master-jabatan-tbody':
        case 'master-perusahaan-tbody':
        case 'master-unit-tbody':
        case 'master-kode-roster-tbody':
        case 'master-kode-spi-tbody':
        case 'master-tgl-merah-tbody': {
            const s = getActionStr();
            const m = s.match(/confirmDeleteMasterItem\([^,]+,\s*(\d+)\)/) || s.match(/openMasterItemModal\([^,]+,\s*(\d+)\)/);
            return m ? m[1] : '';
        }
        case 'performa-atr-tbody': {
            const s = getActionStr();
            const m = s.match(/startEditBapakAsuhCell\((\d+)\)/) || s.match(/openAtrDetailModal\((\d+)/);
            return m ? m[1] : findMpIdByNrpText(getCellText(0));
        }
        case 'atr-weekly-tbody':
        case 'atr-monthly-tbody': {
            const s = getActionStr();
            const m = s.match(/openAtrDetailModal\((\d+)/) || s.match(/openAtrMonthlyCellDetail\((\d+)/);
            return m ? m[1] : findMpIdByNrpText(getCellText(0));
        }
        case 'performa-absensi-tbody':
        case 'absensi-monthly-tbody': {
            const m = getActionStr().match(/openEditAbsensiModal\((\d+)/);
            return m ? m[1] : findMpIdByNrpText(getCellText(0));
        }
        case 'input-kpi-pengawas-tbody': {
            const attrId = tr.getAttribute('data-kpi-mp-id');
            if (attrId) return attrId;
            const m = getActionStr().match(/(?:toggleCloseKpiWeek|startEditKpiCell|updateKpiField)\((\d+)/);
            return m ? m[1] : findMpIdByNrpText(getCellText(0));
        }
        case 'dashboard-kpi-pengawas-tbody': {
            const attrId = tr.getAttribute('data-kpi-mp-id');
            if (attrId) return attrId;
            return findMpIdByNrpText(getCellText(0));
        }
        case 'hm-unit-tbody': {
            const m = getActionStr().match(/startEditHmAktualCell\('([^']+)'/);
            if (m) return m[1];
            const unitTxt = getCellText(0);
            return unitTxt ? `unit::${unitTxt}` : '';
        }
        case 'ua-unit-tbody':
        case 'ua-weekly-tbody':
        case 'ua-mtd-tbody': {
            const unitTxt = getCellText(0);
            return unitTxt ? unitTxt : '';
        }
        default:
            return firstTd ? `row-${groupIndex}` : '';
    }
}

function getAllSelectableKeysForTable(tableEl) {
    const tbodyId = getBulkTbodyId(tableEl);
    if (tbodyId === 'ops-ltwt-tbody' && Array.isArray(window.opsLtWtFilteredIds)) {
        return window.opsLtWtFilteredIds;
    }
    if (tbodyId === 'ops-lifting-tbody' && Array.isArray(window.opsLiftingFilteredIds)) {
        return window.opsLiftingFilteredIds;
    }
    if (tbodyId === 'roster-table-body' && Array.isArray(window.rosterFilteredIds)) {
        return window.rosterFilteredIds;
    }
    if (tbodyId === 'manpower-table-body' && Array.isArray(window.manpowerFilteredIds)) {
        return window.manpowerFilteredIds;
    }
    if (tbodyId === 'master-manpower-tbody' && Array.isArray(window.masterManpowerFilteredIds)) {
        return window.masterManpowerFilteredIds;
    }
    const tbody = tableEl?.querySelector('tbody');
    if (!tbody) return [];
    return Array.from(tbody.querySelectorAll('input.bulk-row-cb'))
        .map(cb => cb.dataset.bulkKey)
        .filter(Boolean);
}

function getOrCreateBulkActionBar(tableEl) {
    const scrollWrap = tableEl.closest('.overflow-auto, .overflow-x-auto') || tableEl.parentElement;
    if (!scrollWrap || !scrollWrap.parentElement) return null;

    if (scrollWrap.previousElementSibling && scrollWrap.previousElementSibling.classList.contains('table-bulk-action-bar')) {
        return scrollWrap.previousElementSibling;
    }
    const bar = document.createElement('div');
    bar.className = 'table-bulk-action-bar hidden px-3.5 py-2 bg-red-50/95 border-b border-red-200 flex-wrap items-center justify-between gap-2 text-xs shrink-0';
    scrollWrap.insertAdjacentElement('beforebegin', bar);
    return bar;
}

function getBulkDeleteLabel(tbodyId) {
    const labels = {
        'ops-ltwt-tbody': 'data Lubetruck / Watertruck',
        'ops-lifting-tbody': 'data WO Lifting',
        'manpower-table-body': 'data Manpower',
        'master-manpower-tbody': 'data Manpower',
        'komisioning-table-body': 'data Unit Komisioning',
        'master-unit-tbody': 'data Master Unit',
        'rental-bib-tbody': 'data Rental BIB',
        'crane-timeframe-tbody': 'jadwal Time Frame Big Crane',
        'punishment-history-tbody': 'riwayat Punishment',
        'roster-table-body': (() => {
            if (typeof getRosterActiveMonthYear === 'function' && typeof MONTH_NAMES_ID !== 'undefined') {
                const { monthIdx, year } = getRosterActiveMonthYear();
                const period = `${MONTH_NAMES_ID[monthIdx] || ''} ${year}`.trim();
                return `baris Roster bulan ${period} (bulan lain tetap aman)`;
            }
            return 'baris Roster SE bulan aktif';
        })(),
        'master-jabatan-tbody': 'Master Jabatan',
        'master-perusahaan-tbody': 'Master Perusahaan',
        'master-kode-roster-tbody': 'Master Kode Roster',
        'master-kode-spi-tbody': 'Master Kode SPI',
        'master-tgl-merah-tbody': 'Master Tanggal Merah',
        'performa-atr-tbody': 'data ATR periode aktif',
        'atr-weekly-tbody': 'data ATR Weekly periode tampil',
        'atr-monthly-tbody': 'data ATR Monthly tahun aktif',
        'performa-absensi-tbody': 'data Absensi tanggal aktif',
        'absensi-monthly-tbody': 'data Absensi bulan aktif',
        'input-kpi-pengawas-tbody': 'data KPI Pengawas week aktif',
        'dashboard-kpi-pengawas-tbody': 'data KPI Pengawas week aktif',
        'hm-unit-tbody': 'data HM Daily tanggal aktif',
        'ua-unit-tbody': 'data UA Unit tanggal aktif',
        'ua-weekly-tbody': 'data UA Weekly periode tampil',
        'ua-mtd-tbody': 'data UA MTD bulan aktif'
    };
    return labels[tbodyId] || 'baris data';
}

function executeBulkDeleteForTable(tableEl, selectedKeys) {
    const tbodyId = getBulkTbodyId(tableEl);
    const keySet = new Set(selectedKeys.map(String));
    const numSet = new Set(selectedKeys.map(k => Number(k)).filter(n => !isNaN(n)));
    let deletedCount = 0;

    switch (tbodyId) {
        case 'ops-ltwt-tbody': {
            const removed = opsLtWtState.filter(r => keySet.has(String(r.id)));
            if (removed.length && typeof pushItemsToRecycleBin === 'function') pushItemsToRecycleBin('ops_ltwt', removed);
            const before = opsLtWtState.length;
            opsLtWtState = opsLtWtState.filter(r => !keySet.has(String(r.id)));
            deletedCount = before - opsLtWtState.length;
            persistOpsLtWtState();
            if (removed.length && typeof deleteOpsLtWtFromSupabase === 'function') {
                deleteOpsLtWtFromSupabase(removed);
            }
            renderOpsLtWtTable();
            if (typeof renderAllKpiSeSubDashboards === 'function') renderAllKpiSeSubDashboards();
            break;
        }
        case 'ops-lifting-tbody': {
            const removed = opsLiftingState.filter(r => keySet.has(String(r.id)));
            if (removed.length && typeof pushItemsToRecycleBin === 'function') pushItemsToRecycleBin('ops_lifting', removed);
            const before = opsLiftingState.length;
            opsLiftingState = opsLiftingState.filter(r => !keySet.has(String(r.id)));
            deletedCount = before - opsLiftingState.length;
            persistOpsLiftingState();
            if (removed.length && typeof deleteOpsLiftingFromSupabase === 'function') {
                deleteOpsLiftingFromSupabase(removed);
            }
            renderOpsLiftingTable();
            if (typeof renderAllKpiSeSubDashboards === 'function') renderAllKpiSeSubDashboards();
            break;
        }
        case 'manpower-table-body':
        case 'master-manpower-tbody': {
            const removedItems = manpowerState.filter(m => numSet.has(Number(m.id)));
            if (removedItems.length && typeof pushItemsToRecycleBin === 'function') pushItemsToRecycleBin('manpower', removedItems);
            const removedNrps = removedItems.map(m => m.nrp).filter(Boolean);
            const before = manpowerState.length;
            manpowerState = manpowerState.filter(m => !numSet.has(Number(m.id)));
            deletedCount = before - manpowerState.length;
            if (removedNrps.length && typeof deleteManpowerRowsFromSupabase === 'function') {
                deleteManpowerRowsFromSupabase(removedNrps);
            }
            if (typeof syncAllMasterConnections === 'function') syncAllMasterConnections(false);
            else {
                renderManpowerTable();
                renderPerformaManpower();
                renderDokumenAnalisis();
            }
            break;
        }
        case 'komisioning-table-body':
        case 'master-unit-tbody': {
            const removedItems = komisioningState.filter(u => numSet.has(Number(u.id)));
            if (removedItems.length && typeof pushItemsToRecycleBin === 'function') pushItemsToRecycleBin('komisioning', removedItems);
            const removedUnits = removedItems.map(u => u.no_unit).filter(Boolean);
            const before = komisioningState.length;
            komisioningState = komisioningState.filter(u => !numSet.has(Number(u.id)));
            deletedCount = before - komisioningState.length;
            if (removedUnits.length && typeof deleteKomisioningRowsFromSupabase === 'function') {
                deleteKomisioningRowsFromSupabase(removedUnits);
            }
            if (typeof syncAllMasterConnections === 'function') syncAllMasterConnections(false);
            else renderKomisioningTable();
            break;
        }
        case 'rental-bib-tbody': {
            let removed = 0;
            const manualIdsToRemove = new Set();
            keySet.forEach(k => {
                if (k.startsWith('lift::')) {
                    if (typeof addRentalLiftingDismissed === 'function') addRentalLiftingDismissed(k.slice(6));
                    removed++;
                } else {
                    const num = Number(k);
                    if (!isNaN(num)) manualIdsToRemove.add(num);
                }
            });
            if (manualIdsToRemove.size > 0) {
                const links = typeof getRentalLiftingLinks === 'function' ? getRentalLiftingLinks() : {};
                Object.entries(links).forEach(([lk, rid]) => {
                    if (manualIdsToRemove.has(Number(rid))) {
                        if (typeof setRentalLiftingLink === 'function') setRentalLiftingLink(lk, null);
                        if (typeof addRentalLiftingDismissed === 'function') addRentalLiftingDismissed(lk);
                    }
                });
                const removedManual = rentalBibState.filter(r => manualIdsToRemove.has(Number(r.id)));
                if (removedManual.length && typeof pushItemsToRecycleBin === 'function') pushItemsToRecycleBin('rental_bib', removedManual);
                const before = rentalBibState.length;
                rentalBibState = rentalBibState.filter(r => !manualIdsToRemove.has(Number(r.id)));
                removed += (before - rentalBibState.length);
                manualIdsToRemove.forEach(id => {
                    if (typeof deleteRentalBibRowFromSupabase === 'function') deleteRentalBibRowFromSupabase(id);
                });
            }
            deletedCount = removed;
            renderRentalBibTable();
            break;
        }
        case 'crane-timeframe-tbody': {
            const removedItems = bigCraneTimeframeState.filter(c => numSet.has(Number(c.id)));
            if (removedItems.length && typeof pushItemsToRecycleBin === 'function') pushItemsToRecycleBin('crane_timeframe', removedItems);
            const removedCloudIds = removedItems
                .filter(c => c._persistedToCloud && Number(c.id) > 0)
                .map(c => Number(c.id));
            const before = bigCraneTimeframeState.length;
            bigCraneTimeframeState = bigCraneTimeframeState.filter(c => !numSet.has(Number(c.id)));
            deletedCount = before - bigCraneTimeframeState.length;
            if (removedCloudIds.length && typeof deleteBigCraneRowsFromSupabase === 'function') {
                deleteBigCraneRowsFromSupabase(removedCloudIds);
            } else if (typeof schedulePersistLocalCache === 'function') {
                schedulePersistLocalCache();
            }
            renderBigCraneTimeframeTable();
            break;
        }
        case 'punishment-history-tbody': {
            const removedItems = punishmentHistoryState.filter(p => numSet.has(Number(p.id)));
            if (removedItems.length && typeof pushItemsToRecycleBin === 'function') pushItemsToRecycleBin('punishment', removedItems);
            const removedIds = removedItems.map(p => Number(p.id));
            const before = punishmentHistoryState.length;
            punishmentHistoryState = punishmentHistoryState.filter(p => !numSet.has(Number(p.id)));
            deletedCount = before - punishmentHistoryState.length;
            if (removedIds.length && typeof deletePunishmentRecordFromSupabase === 'function') {
                removedIds.forEach(id => deletePunishmentRecordFromSupabase(id));
            }
            renderPunishmentHistoryTable();
            renderAtrMonthlyTable();
            renderPerformaManpower();
            break;
        }
        case 'roster-table-body': {
            if (typeof verifyRosterBulkDeleteAccess === 'function') {
                const canDel = verifyRosterBulkDeleteAccess(numSet, () => executeBulkDeleteForTable(tableEl, selectedKeys));
                if (!canDel) return;
            }
            const activeInfo = typeof getRosterActiveMonthYear === 'function' ? getRosterActiveMonthYear() : null;
            if (activeInfo && typeof deleteRosterRowsForMonth === 'function') {
                const res = deleteRosterRowsForMonth(Array.from(numSet), activeInfo.ymKey);
                deletedCount = res.deletedCount;
            } else {
                const removedItems = rosterState.filter(r => numSet.has(Number(r.id)));
                if (removedItems.length && typeof pushItemsToRecycleBin === 'function') pushItemsToRecycleBin('roster', removedItems);
                const removedNrps = removedItems.map(r => r.nrp);
                const before = rosterState.length;
                rosterState = rosterState.filter(r => !numSet.has(Number(r.id)));
                deletedCount = before - rosterState.length;
                if (removedNrps.length && typeof deleteRosterRowsFromSupabase === 'function') {
                    deleteRosterRowsFromSupabase(removedNrps);
                }
            }
            renderRosterTable();
            renderManpowerTable();
            if (typeof renderRosterPersonalCalendar === 'function') renderRosterPersonalCalendar();
            if (typeof renderRosterDailyView === 'function') renderRosterDailyView();
            break;
        }
        case 'master-jabatan-tbody': {
            const deletedItems = masterJabatanState.filter(j => numSet.has(Number(j.id)));
            if (deletedItems.length && typeof pushItemsToRecycleBin === 'function') pushItemsToRecycleBin('master_jabatan', deletedItems);
            const deletedNames = deletedItems
                .map(j => j.nama)
                .filter(Boolean);
            const before = masterJabatanState.length;
            masterJabatanState = masterJabatanState.filter(j => !numSet.has(Number(j.id)));
            deletedCount = before - masterJabatanState.length;
            if (deletedNames.length && typeof deleteMasterJabatanFromSupabase === 'function') {
                deleteMasterJabatanFromSupabase(deletedNames);
            }
            syncAllMasterConnections(false);
            break;
        }
        case 'master-perusahaan-tbody': {
            const deletedItems = masterPerusahaanState.filter(p => numSet.has(Number(p.id)));
            if (deletedItems.length && typeof pushItemsToRecycleBin === 'function') pushItemsToRecycleBin('master_perusahaan', deletedItems);
            const deletedCodes = deletedItems
                .map(p => p.kode)
                .filter(Boolean);
            const before = masterPerusahaanState.length;
            masterPerusahaanState = masterPerusahaanState.filter(p => !numSet.has(Number(p.id)));
            deletedCount = before - masterPerusahaanState.length;
            if (deletedCodes.length && typeof deleteMasterPerusahaanFromSupabase === 'function') {
                deleteMasterPerusahaanFromSupabase(deletedCodes);
            }
            syncAllMasterConnections(false);
            break;
        }
        case 'master-kode-roster-tbody': {
            const before = masterKodeRosterState.length;
            const deletedItems = masterKodeRosterState.filter(k => numSet.has(Number(k.id)));
            if (deletedItems.length && typeof pushItemsToRecycleBin === 'function') pushItemsToRecycleBin('master_kode_roster', deletedItems);
            const deletedKodes = deletedItems
                .map(k => k.kode)
                .filter(Boolean);
            masterKodeRosterState = masterKodeRosterState.filter(k => !numSet.has(Number(k.id)));
            deletedCount = before - masterKodeRosterState.length;
            if (deletedKodes.length && typeof deleteMasterKodeRosterFromSupabase === 'function') {
                deleteMasterKodeRosterFromSupabase(deletedKodes);
            }
            syncAllMasterConnections(false);
            break;
        }
        case 'master-kode-spi-tbody': {
            const before = masterKodeSpiState.length;
            const deletedItems = masterKodeSpiState.filter(s => numSet.has(Number(s.id)));
            if (deletedItems.length && typeof pushItemsToRecycleBin === 'function') pushItemsToRecycleBin('master_kode_spi', deletedItems);
            masterKodeSpiState = masterKodeSpiState.filter(s => !numSet.has(Number(s.id)));
            deletedCount = before - masterKodeSpiState.length;
            if (deletedItems.length && typeof deleteMasterKodeSpiFromSupabase === 'function') {
                deleteMasterKodeSpiFromSupabase(deletedItems);
            }
            syncAllMasterConnections(false);
            break;
        }
        case 'master-tgl-merah-tbody': {
            const list = Array.isArray(masterTglMerahState) ? masterTglMerahState : [];
            const before = list.length;
            const deletedItems = list.filter(x => numSet.has(Number(x.id)));
            if (deletedItems.length && typeof pushItemsToRecycleBin === 'function') pushItemsToRecycleBin('master_tgl_merah', deletedItems);
            const deletedDates = deletedItems.map(x => x.tanggal).filter(Boolean);
            masterTglMerahState = list.filter(x => !numSet.has(Number(x.id)));
            deletedCount = before - masterTglMerahState.length;
            if (typeof saveMasterTglMerahLocal === 'function') saveMasterTglMerahLocal();
            if (deletedDates.length && typeof deleteMasterTglMerahFromSupabase === 'function') {
                deleteMasterTglMerahFromSupabase(deletedDates);
            }
            syncAllMasterConnections(false);
            break;
        }
        case 'performa-atr-tbody': {
            const mode = document.getElementById('atr-monitoring-mode')?.value || 'weekly';
            const delWeeklyKeys = [];
            const delMonthlyKeys = [];
            if (mode === 'monthly') {
                const mIdx = parseInt(document.getElementById('atr-monitoring-month')?.value ?? String(new Date().getMonth()), 10);
                const yr = parseInt(document.getElementById('atr-monitoring-year')?.value || String(new Date().getFullYear()), 10);
                numSet.forEach(mpId => {
                    const k = `${mpId}::${yr}-${mIdx}`;
                    if (atrMonthlyState[k]) { delete atrMonthlyState[k]; delMonthlyKeys.push(k); deletedCount++; }
                });
            } else {
                const wkKey = document.getElementById('atr-monitoring-week')?.value || getCurrentCalendarWeekInfo().key;
                numSet.forEach(mpId => {
                    const k = `${mpId}::${wkKey}`;
                    if (atrWeeklyState[k]) { delete atrWeeklyState[k]; delWeeklyKeys.push(k); deletedCount++; }
                });
            }
            if (delWeeklyKeys.length && typeof deleteAtrWeeklyFromSupabase === 'function') deleteAtrWeeklyFromSupabase(delWeeklyKeys);
            if (delMonthlyKeys.length && typeof deleteAtrMonthlyFromSupabase === 'function') deleteAtrMonthlyFromSupabase(delMonthlyKeys);
            if (deletedCount === 0) deletedCount = numSet.size;
            renderPerformaManpower();
            renderAtrWeeklyTable();
            renderAtrMonthlyTable();
            break;
        }
        case 'atr-weekly-tbody': {
            const yr = parseInt(document.getElementById('atr-weekly-year')?.value || '2026', 10);
            const mFilter = document.getElementById('atr-weekly-month')?.value ?? 'all';
            const allWks = getWeeksInYearSunSat(yr);
            const targetWks = mFilter === 'all' ? allWks : allWks.filter(w => w.months.includes(parseInt(mFilter, 10)));
            const delWeeklyKeys = [];
            numSet.forEach(mpId => {
                targetWks.forEach(w => {
                    const k = `${mpId}::${w.key}`;
                    if (atrWeeklyState[k]) { delete atrWeeklyState[k]; delWeeklyKeys.push(k); deletedCount++; }
                });
            });
            if (delWeeklyKeys.length && typeof deleteAtrWeeklyFromSupabase === 'function') deleteAtrWeeklyFromSupabase(delWeeklyKeys);
            if (deletedCount === 0) deletedCount = numSet.size;
            renderAtrWeeklyTable();
            renderPerformaManpower();
            break;
        }
        case 'atr-monthly-tbody': {
            const yr = parseInt(document.getElementById('atr-monthly-year')?.value || '2026', 10);
            const delMonthlyKeys = [];
            numSet.forEach(mpId => {
                for (let m = 0; m < 12; m++) {
                    const k = `${mpId}::${yr}-${m}`;
                    if (atrMonthlyState[k]) { delete atrMonthlyState[k]; delMonthlyKeys.push(k); deletedCount++; }
                }
            });
            if (delMonthlyKeys.length && typeof deleteAtrMonthlyFromSupabase === 'function') deleteAtrMonthlyFromSupabase(delMonthlyKeys);
            if (deletedCount === 0) deletedCount = numSet.size;
            renderAtrMonthlyTable();
            renderPerformaManpower();
            break;
        }
        case 'performa-absensi-tbody': {
            const dateIso = document.getElementById('absensi-monitoring-date')?.value || getTodayISO();
            const deletedKeys = [];
            numSet.forEach(mpId => {
                const k = `${mpId}::${dateIso}`;
                if (absensiRecordsState[k]) {
                    delete absensiRecordsState[k];
                    deletedKeys.push(k);
                    deletedCount++;
                }
            });
            if (deletedKeys.length > 0 && typeof deleteAbsensiRecordsFromSupabase === 'function') {
                deleteAbsensiRecordsFromSupabase(deletedKeys);
            }
            if (deletedCount === 0) deletedCount = numSet.size;
            renderPerformaManpower();
            renderAbsensiMonthlyTable();
            break;
        }
        case 'absensi-monthly-tbody': {
            const mIdx = parseInt(document.getElementById('absensi-monthly-month')?.value ?? String(new Date().getMonth()), 10);
            const yr = parseInt(document.getElementById('absensi-monthly-year')?.value || String(new Date().getFullYear()), 10);
            const ymPrefix = `${yr}-${String(mIdx + 1).padStart(2, '0')}-`;
            const deletedKeys = [];
            Object.keys(absensiRecordsState).forEach(k => {
                const [idPart, dtPart] = k.split('::');
                if (numSet.has(Number(idPart)) && dtPart && dtPart.startsWith(ymPrefix)) {
                    delete absensiRecordsState[k];
                    deletedKeys.push(k);
                    deletedCount++;
                }
            });
            if (deletedKeys.length > 0 && typeof deleteAbsensiRecordsFromSupabase === 'function') {
                deleteAbsensiRecordsFromSupabase(deletedKeys);
            }
            if (deletedCount === 0) deletedCount = numSet.size;
            renderAbsensiMonthlyTable();
            renderPerformaManpower();
            break;
        }
        case 'input-kpi-pengawas-tbody':
        case 'dashboard-kpi-pengawas-tbody': {
            const selId = tbodyId === 'input-kpi-pengawas-tbody' ? 'input-kpi-week-filter' : 'dash-kpi-week-filter';
            const wkKey = document.getElementById(selId)?.value || getCurrentCalendarWeekInfo().key;
            const deletedRecordKeys = [];
            const removedMps = [];
            numSet.forEach(mpId => {
                const k = `${mpId}::${wkKey}`;
                delete kpiPengawasStore[k];
                deletedRecordKeys.push(k);
                const mp = manpowerState.find(m => Number(m.id) === Number(mpId));
                if (mp) removedMps.push(mp);
                deletedCount++;
            });
            if (removedMps.length && typeof hideKpiPengawasFromBoard === 'function') {
                hideKpiPengawasFromBoard(removedMps);
            }
            if (deletedRecordKeys.length && typeof deleteKpiPengawasRecordsFromSupabase === 'function') {
                deleteKpiPengawasRecordsFromSupabase(deletedRecordKeys);
            }
            renderInputKpiPengawasTable();
            renderDashboardKpiPengawas();
            break;
        }
        case 'hm-unit-tbody': {
            const activeDate = document.getElementById('hmua-filter-date')?.value || getTodayISO();
            const delDailyKeys = [];
            keySet.forEach(k => {
                if (hmUaRecordsState[k]) {
                    delete hmUaRecordsState[k];
                    delDailyKeys.push(k);
                    deletedCount++;
                } else if (k.startsWith('unit::')) {
                    const uKey = normalizeUnitKey(k.slice(6));
                    Object.keys(hmUaRecordsState).forEach(rk => {
                        const rec = hmUaRecordsState[rk];
                        if (rec && normalizeUnitKey(rec.unit) === uKey && rec.date === activeDate) {
                            delete hmUaRecordsState[rk];
                            delDailyKeys.push(rk);
                            deletedCount++;
                        }
                    });
                }
            });
            if (delDailyKeys.length && typeof deleteHmUaDailyFromSupabase === 'function') deleteHmUaDailyFromSupabase(delDailyKeys);
            if (deletedCount === 0) deletedCount = keySet.size;
            renderHmUaTables();
            break;
        }
        case 'ua-unit-tbody': {
            const activeDate = document.getElementById('hmua-filter-date')?.value || getTodayISO();
            const delDailyKeys = [];
            keySet.forEach(unitStr => {
                const uKey = normalizeUnitKey(unitStr);
                Object.keys(hmUaRecordsState).forEach(rk => {
                    const rec = hmUaRecordsState[rk];
                    if (rec && normalizeUnitKey(rec.unit) === uKey && rec.date === activeDate) {
                        delete hmUaRecordsState[rk];
                        delDailyKeys.push(rk);
                        deletedCount++;
                    }
                });
            });
            if (delDailyKeys.length && typeof deleteHmUaDailyFromSupabase === 'function') deleteHmUaDailyFromSupabase(delDailyKeys);
            if (deletedCount === 0) deletedCount = keySet.size;
            renderHmUaTables();
            break;
        }
        case 'ua-weekly-tbody': {
            const yr = parseInt(document.getElementById('ua-weekly-year')?.value || '2026', 10);
            const mFilter = document.getElementById('ua-weekly-month')?.value ?? '10';
            const allWks = getWeeksInYearSunSat(yr);
            const targetWks = mFilter === 'all' ? allWks : allWks.filter(w => w.months.includes(parseInt(mFilter, 10)));
            const wkKeys = new Set(targetWks.map(w => w.key));
            const delWeeklyKeys = [];
            const delDailyKeys = [];
            keySet.forEach(unitStr => {
                const uKey = normalizeUnitKey(unitStr);
                wkKeys.forEach(wk => {
                    const aggKey = `${uKey}::${wk}`;
                    if (uaWeeklyUploadState[aggKey]) { delete uaWeeklyUploadState[aggKey]; delWeeklyKeys.push(aggKey); deletedCount++; }
                });
                Object.keys(hmUaRecordsState).forEach(rk => {
                    const rec = hmUaRecordsState[rk];
                    if (!rec || normalizeUnitKey(rec.unit) !== uKey || !rec.date) return;
                    const dt = new Date(rec.date + 'T00:00:00');
                    if (!isNaN(dt.getTime()) && targetWks.some(w => dt >= w.startDate && dt <= w.endDate)) {
                        delete hmUaRecordsState[rk];
                        delDailyKeys.push(rk);
                        deletedCount++;
                    }
                });
            });
            if (delWeeklyKeys.length && typeof deleteUaWeeklyUploadFromSupabase === 'function') deleteUaWeeklyUploadFromSupabase(delWeeklyKeys);
            if (delDailyKeys.length && typeof deleteHmUaDailyFromSupabase === 'function') deleteHmUaDailyFromSupabase(delDailyKeys);
            if (deletedCount === 0) deletedCount = keySet.size;
            renderUaWeeklyTable();
            renderHmUaTables();
            break;
        }
        case 'ua-mtd-tbody': {
            const yr = parseInt(document.getElementById('ua-mtd-year')?.value || '2026', 10);
            const mIdx = parseInt(document.getElementById('ua-mtd-month')?.value ?? '10', 10);
            const ymPrefix = `${yr}-${String(mIdx + 1).padStart(2, '0')}-`;
            const delMtdKeys = [];
            const delDailyKeys = [];
            keySet.forEach(unitStr => {
                const uKey = normalizeUnitKey(unitStr);
                const mtdKey = `${uKey}::${yr}-${mIdx}`;
                if (uaMtdUploadState[mtdKey]) { delete uaMtdUploadState[mtdKey]; delMtdKeys.push(mtdKey); deletedCount++; }
                Object.keys(hmUaRecordsState).forEach(rk => {
                    const rec = hmUaRecordsState[rk];
                    if (rec && normalizeUnitKey(rec.unit) === uKey && String(rec.date || '').startsWith(ymPrefix)) {
                        delete hmUaRecordsState[rk];
                        delDailyKeys.push(rk);
                        deletedCount++;
                    }
                });
            });
            if (delMtdKeys.length && typeof deleteUaMtdUploadFromSupabase === 'function') deleteUaMtdUploadFromSupabase(delMtdKeys);
            if (delDailyKeys.length && typeof deleteHmUaDailyFromSupabase === 'function') deleteHmUaDailyFromSupabase(delDailyKeys);
            if (deletedCount === 0) deletedCount = keySet.size;
            renderUaMtdTable();
            renderHmUaTables();
            break;
        }
        default: {
            deletedCount = keySet.size;
            break;
        }
    }

    const st = getBulkTableState(tableEl);
    st.selected.clear();
    st.lastClickedKey = null;
    refreshBulkSelectForTable(tableEl);
    showToast(`${deletedCount.toLocaleString('id-ID')} ${getBulkDeleteLabel(tbodyId)} berhasil dihapus.`, 'success');
}

function updateBulkActionBarUi(tableEl) {
    const bar = getOrCreateBulkActionBar(tableEl);
    if (!bar) return;
    const st = getBulkTableState(tableEl);
    const tbodyId = getBulkTbodyId(tableEl);
    const count = st.selected.size;

    if (count === 0) {
        bar.classList.add('hidden');
        bar.classList.remove('flex');
        bar.innerHTML = '';
        return;
    }

    const allKeys = getAllSelectableKeysForTable(tableEl);
    const canSelectAllFiltered = allKeys.length > count && allKeys.length > TABLE_PAGE_SIZE;
    const selectAllBtnHtml = canSelectAllFiltered
        ? `<button type="button" data-bulk-select-all-filtered="1" class="text-[11px] font-semibold text-teal-700 hover:underline ml-1">Pilih semua ${allKeys.length.toLocaleString('id-ID')} data</button>`
        : '';

    bar.classList.remove('hidden');
    bar.classList.add('flex');
    bar.innerHTML = `
        <div class="flex flex-wrap items-center gap-2 text-red-800">
            <span class="inline-flex items-center justify-center w-5 h-5 rounded-full bg-red-100 text-red-600 text-[10px]">
                <i class="fa-solid fa-check"></i>
            </span>
            <span class="font-semibold"><strong class="font-mono">${count.toLocaleString('id-ID')}</strong> baris dipilih</span>
            ${selectAllBtnHtml}
        </div>
        <div class="flex items-center gap-2">
            <button type="button" data-bulk-clear="1"
                class="px-2.5 py-1 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-gray-600 text-[11px] font-semibold transition-colors">
                Batal
            </button>
            <button type="button" data-bulk-delete="1"
                class="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[11px] font-semibold shadow-sm transition-colors">
                <i class="fa-solid fa-trash-can text-[10px]"></i>
                <span>Delete (${count.toLocaleString('id-ID')})</span>
            </button>
        </div>
    `;

    const selAllBtn = bar.querySelector('[data-bulk-select-all-filtered]');
    if (selAllBtn) {
        selAllBtn.addEventListener('click', () => {
            allKeys.forEach(k => st.selected.add(String(k)));
            syncBulkCheckboxesState(tableEl);
        });
    }

    const clearBtn = bar.querySelector('[data-bulk-clear]');
    if (clearBtn) {
        clearBtn.addEventListener('click', () => {
            st.selected.clear();
            st.lastClickedKey = null;
            syncBulkCheckboxesState(tableEl);
        });
    }

    const delBtn = bar.querySelector('[data-bulk-delete]');
    if (delBtn) {
        delBtn.addEventListener('click', () => {
            const keysToDelete = Array.from(st.selected);
            if (!keysToDelete.length) return;
            const targetLabel = getBulkDeleteLabel(tbodyId);
            if (typeof openConfirmDeleteModal === 'function') {
                openConfirmDeleteModal({
                    title: `Hapus ${keysToDelete.length.toLocaleString('id-ID')} Data Terpilih?`,
                    message: `Anda akan menghapus cepat <strong>${keysToDelete.length.toLocaleString('id-ID')} ${escapeHtml(targetLabel)}</strong> yang dipilih tanpa perlu membuka detail satu per satu.`,
                    confirmText: `Ya, Delete (${keysToDelete.length.toLocaleString('id-ID')})`,
                    onConfirm: () => executeBulkDeleteForTable(tableEl, keysToDelete)
                });
            } else if (window.confirm(`Hapus ${keysToDelete.length.toLocaleString('id-ID')} ${targetLabel} terpilih?`)) {
                executeBulkDeleteForTable(tableEl, keysToDelete);
            }
        });
    }
}

function getVisibleRowCheckboxes(tableEl) {
    const tbody = tableEl?.querySelector('tbody');
    if (!tbody) return [];
    return Array.from(tbody.querySelectorAll('input.bulk-row-cb')).filter(cb => {
        const tr = cb.closest('tr');
        return tr && !tr.classList.contains('hidden');
    });
}

function syncBulkCheckboxesState(tableEl) {
    const st = getBulkTableState(tableEl);
    const tbody = tableEl?.querySelector('tbody');
    if (!tbody) return;

    tbody.querySelectorAll('input.bulk-row-cb').forEach(cb => {
        const key = cb.dataset.bulkKey || '';
        const checked = st.selected.has(key);
        cb.checked = checked;
        const tr = cb.closest('tr');
        if (tr) {
            tr.classList.toggle('!bg-teal-50/70', checked);
            const span = parseInt(cb.closest('td')?.getAttribute('rowspan') || '1', 10);
            let sib = tr.nextElementSibling;
            for (let i = 1; i < span && sib; i++, sib = sib.nextElementSibling) {
                sib.classList.toggle('!bg-teal-50/70', checked);
            }
        }
    });

    const headerCb = tableEl.querySelector('thead input.bulk-select-all-cb');
    if (headerCb) {
        const visibleCbs = getVisibleRowCheckboxes(tableEl);
        const visSelected = visibleCbs.filter(cb => st.selected.has(cb.dataset.bulkKey || '')).length;
        headerCb.checked = visibleCbs.length > 0 && visSelected === visibleCbs.length;
        headerCb.indeterminate = visSelected > 0 && visSelected < visibleCbs.length;
    }

    updateBulkActionBarUi(tableEl);
}

function decorateTableHeaderWithBulkSelect(tableEl) {
    const thead = tableEl?.querySelector('thead');
    if (!thead) return;
    const trs = Array.from(thead.children).filter(el => el.tagName === 'TR');
    if (!trs.length) return;
    const firstTr = trs[0];
    if (firstTr.querySelector('th[data-bulk-col="1"]')) return;

    const isSticky = hasAnyStickyLeftCol(tableEl);
    Array.from(firstTr.children).forEach(th => shiftStickyLeftOffset(th));

    const th = document.createElement('th');
    th.setAttribute('data-bulk-col', '1');
    if (trs.length > 1) th.setAttribute('rowspan', String(trs.length));
    th.className = `py-2.5 px-2 text-center w-[36px] min-w-[36px] max-w-[36px] border-b border-r border-gray-200/80 select-none ${isSticky ? 'sticky left-0 z-30 bg-gray-50' : ''}`;
    th.innerHTML = '<input type="checkbox" class="bulk-select-all-cb w-4 h-4 rounded border-gray-300 text-teal-600 focus:ring-teal-500 cursor-pointer accent-teal-600 align-middle" title="Pilih semua baris pada halaman ini">';
    firstTr.insertBefore(th, firstTr.firstChild);

    const headerCb = th.querySelector('input.bulk-select-all-cb');
    headerCb.addEventListener('click', (e) => e.stopPropagation());
    headerCb.addEventListener('change', () => {
        const st = getBulkTableState(tableEl);
        const visibleCbs = getVisibleRowCheckboxes(tableEl);
        visibleCbs.forEach(cb => {
            const key = cb.dataset.bulkKey;
            if (!key) return;
            if (headerCb.checked) st.selected.add(key);
            else st.selected.delete(key);
        });
        syncBulkCheckboxesState(tableEl);
    });
}

function ensureBulkTbodyDelegation(tableEl, tbody) {
    if (!tbody || tbody.dataset.bulkDelegated === '1') return;
    tbody.dataset.bulkDelegated = '1';

    tbody.addEventListener('click', (e) => {
        const td = e.target.closest('td[data-bulk-col="1"]');
        if (!td || !tbody.contains(td)) return;
        e.stopPropagation();
        const rowCb = td.querySelector('input.bulk-row-cb');
        if (!rowCb) return;

        if (e.target !== rowCb) {
            rowCb.checked = !rowCb.checked;
            rowCb.dispatchEvent(new Event('change', { bubbles: true }));
            return;
        }

        const rowKey = rowCb.dataset.bulkKey || '';
        const st = getBulkTableState(tableEl);
        if (e.shiftKey && st.lastClickedKey) {
            const visibleCbs = getVisibleRowCheckboxes(tableEl);
            const idxA = visibleCbs.findIndex(c => c.dataset.bulkKey === st.lastClickedKey);
            const idxB = visibleCbs.findIndex(c => c === rowCb);
            if (idxA >= 0 && idxB >= 0) {
                const [lo, hi] = idxA < idxB ? [idxA, idxB] : [idxB, idxA];
                for (let i = lo; i <= hi; i++) {
                    const k = visibleCbs[i].dataset.bulkKey;
                    if (!k) continue;
                    if (rowCb.checked) st.selected.add(k);
                    else st.selected.delete(k);
                }
                st.lastClickedKey = rowKey;
                syncBulkCheckboxesState(tableEl);
            }
        }
    });

    tbody.addEventListener('change', (e) => {
        const rowCb = e.target;
        if (!rowCb || !rowCb.classList || !rowCb.classList.contains('bulk-row-cb')) return;
        const rowKey = rowCb.dataset.bulkKey || '';
        if (!rowKey) return;
        const st = getBulkTableState(tableEl);
        if (rowCb.checked) st.selected.add(rowKey);
        else st.selected.delete(rowKey);
        st.lastClickedKey = rowKey;
        syncBulkCheckboxesState(tableEl);
    });
}

function decorateTableBodyWithBulkSelect(tableEl) {
    const tbody = tableEl?.querySelector('tbody');
    if (!tbody) return;
    ensureBulkTbodyDelegation(tableEl, tbody);
    const tbodyId = getBulkTbodyId(tableEl);
    const isSticky = hasAnyStickyLeftCol(tableEl);
    const allTrs = Array.from(tbody.children).filter(el => el.tagName === 'TR');
    if (!allTrs.length) {
        syncBulkCheckboxesState(tableEl);
        return;
    }

    // Empty state row: tambahkan colspan + 1 jika belum disesuaikan
    if (allTrs.length === 1) {
        const tds = Array.from(allTrs[0].children).filter(el => el.tagName === 'TD');
        if (tds.length === 1 && Number(tds[0].getAttribute('colspan') || '1') > 1) {
            if (!tds[0].dataset.bulkColspanAdjusted) {
                tds[0].setAttribute('colspan', String(Number(tds[0].getAttribute('colspan')) + 1));
                tds[0].dataset.bulkColspanAdjusted = '1';
            }
            syncBulkCheckboxesState(tableEl);
            return;
        }
    }

    const groups = typeof groupTbodyRowsForPagination === 'function'
        ? groupTbodyRowsForPagination(tbody)
        : allTrs.map(tr => [tr]);

    groups.forEach((chunk, gIdx) => {
        const firstTr = chunk[0];
        if (!firstTr || firstTr.querySelector('td[data-bulk-col="1"]')) return;

        // Geser kolom sticky pada baris pertama (dan baris pasangan jika ada)
        chunk.forEach(trRow => {
            Array.from(trRow.children).forEach(tdEl => shiftStickyLeftOffset(tdEl));
        });

        const rowKey = extractBulkRowKey(tbodyId, firstTr, gIdx);
        const td = document.createElement('td');
        td.setAttribute('data-bulk-col', '1');
        if (chunk.length > 1) td.setAttribute('rowspan', String(chunk.length));

        const isAlt = gIdx % 2 === 1;
        const stickyBg = isSticky ? (isAlt ? 'bg-gray-50' : 'bg-white') : '';
        td.className = `py-2 px-2 text-center align-middle w-[36px] min-w-[36px] max-w-[36px] border-b border-r border-gray-100 select-none ${isSticky ? `sticky left-0 z-10 ${stickyBg} group-hover:bg-teal-50 transition-colors` : ''}`;
        td.innerHTML = `<input type="checkbox" class="bulk-row-cb w-4 h-4 rounded border-gray-300 text-teal-600 focus:ring-teal-500 cursor-pointer accent-teal-600 align-middle" data-bulk-key="${escapeHtml(rowKey)}" title="Pilih baris ini">`;
        firstTr.insertBefore(td, firstTr.firstChild);
    });

    // Bersihkan selected key yang sudah tidak ada di daftar data aktif
    const st = getBulkTableState(tableEl);
    if (st.selected.size > 0) {
        const validSet = new Set(getAllSelectableKeysForTable(tableEl).map(String));
        Array.from(st.selected).forEach(k => {
            if (!validSet.has(String(k))) st.selected.delete(k);
        });
    }

    syncBulkCheckboxesState(tableEl);
}

function decorateTableFooterWithBulkSelect(tableEl) {
    const tfoot = tableEl?.querySelector('tfoot');
    if (!tfoot) return;
    if (!tableEl.querySelector('thead th[data-bulk-col="1"]')) return;

    const isSticky = hasAnyStickyLeftCol(tableEl);
    const trs = Array.from(tfoot.children).filter(el => el.tagName === 'TR');
    trs.forEach(tr => {
        if (tr.dataset.bulkColHandled === '1') return;
        const cells = Array.from(tr.children).filter(el => el.tagName === 'TD' || el.tagName === 'TH');
        if (!cells.length) return;

        const firstCell = cells[0];
        if (firstCell.dataset.bulkMergeCol === '1') {
            const origSpan = Math.max(1, parseInt(firstCell.getAttribute('colspan') || '1', 10) || 1);
            firstCell.setAttribute('colspan', String(origSpan + 1));
            cells.slice(1).forEach(cellEl => shiftStickyLeftOffset(cellEl));
            tr.dataset.bulkColHandled = '1';
            return;
        }

        if (cells.length === 1 && Number(firstCell.getAttribute('colspan') || '1') > 1) {
            firstCell.setAttribute('colspan', String(Number(firstCell.getAttribute('colspan')) + 1));
            tr.dataset.bulkColHandled = '1';
            return;
        }

        if (tr.querySelector('td[data-bulk-col="1"], th[data-bulk-col="1"]')) {
            tr.dataset.bulkColHandled = '1';
            return;
        }

        cells.forEach(cellEl => shiftStickyLeftOffset(cellEl));
        const spacer = document.createElement('td');
        spacer.setAttribute('data-bulk-col', '1');
        spacer.className = `py-2 px-2 w-[36px] min-w-[36px] max-w-[36px] select-none ${isSticky ? 'sticky left-0 z-10' : ''}`;
        tr.insertBefore(spacer, tr.firstChild);
        tr.dataset.bulkColHandled = '1';
    });
}

function stripBulkSelectFromTable(tableEl) {
    if (!tableEl) return;
    const st = getBulkTableState(tableEl);
    st.selected.clear();
    st.lastClickedKey = null;

    tableEl.querySelectorAll('[data-bulk-col="1"]').forEach(el => el.remove());
    tableEl.querySelectorAll('[data-bulk-sticky-shifted="1"]').forEach(el => {
        el.style.left = '';
        delete el.dataset.bulkStickyShifted;
    });
    tableEl.querySelectorAll('[data-bulk-colspan-adjusted="1"]').forEach(el => {
        const cur = Number(el.getAttribute('colspan') || '1');
        if (cur > 1) el.setAttribute('colspan', String(cur - 1));
        delete el.dataset.bulkColspanAdjusted;
    });
    tableEl.querySelectorAll('tfoot tr[data-bulk-col-handled="1"]').forEach(tr => {
        const mergeCell = tr.querySelector('[data-bulk-merge-col="1"]');
        if (mergeCell) {
            const cur = Number(mergeCell.getAttribute('colspan') || '1');
            if (cur > 1) mergeCell.setAttribute('colspan', String(cur - 1));
        } else {
            const onlyCell = tr.children.length === 1 ? tr.children[0] : null;
            if (onlyCell && Number(onlyCell.getAttribute('colspan') || '1') > 1) {
                onlyCell.setAttribute('colspan', String(Number(onlyCell.getAttribute('colspan')) - 1));
            }
        }
        delete tr.dataset.bulkColHandled;
    });
    updateBulkActionBarUi(tableEl);
}

function refreshAllBulkSelectTablesForRole() {
    if (!bulkSelectInitialized) {
        initUniversalTableBulkSelect();
    }
    document.querySelectorAll('table').forEach(tableEl => {
        refreshBulkSelectForTable(tableEl);
    });
}

const BULK_EXCLUDED_TABLE_IDS = new Set(['table-hm-report', 'table-ua-report', 'table-absensi-report']);

function shouldExcludeTableFromBulkSelect(tableEl) {
    if (!tableEl) return true;
    if (tableEl.dataset.noBulkSelect === '1' || tableEl.dataset.noBulkSelect === 'true') return true;
    if (tableEl.id && BULK_EXCLUDED_TABLE_IDS.has(tableEl.id)) return true;
    if (
        tableEl.classList.contains('kpi-red-table') ||
        tableEl.classList.contains('pica-pareto-table') ||
        tableEl.classList.contains('hm-report-table') ||
        tableEl.classList.contains('ua-report-table') ||
        tableEl.classList.contains('abs-report-table') ||
        tableEl.classList.contains('p2h-doc-grid')
    ) return true;
    if (tableEl.closest('.pantau-side-report-panel, .p2h-doc-sheet, div[id^="modal-"]')) return true;
    if (!getBulkTbodyId(tableEl)) return true;
    return false;
}

function refreshBulkSelectForTable(tableEl) {
    if (!tableEl) return;
    if (shouldExcludeTableFromBulkSelect(tableEl) || (typeof isManpowerViewOnlyUser === 'function' && isManpowerViewOnlyUser())) {
        stripBulkSelectFromTable(tableEl);
        return;
    }
    decorateTableHeaderWithBulkSelect(tableEl);
    decorateTableBodyWithBulkSelect(tableEl);
    decorateTableFooterWithBulkSelect(tableEl);
}

function initUniversalTableBulkSelect() {
    if (bulkSelectInitialized) return;
    bulkSelectInitialized = true;

    const attachTable = (tableEl) => {
        if (!tableEl || tableEl.dataset.bulkSelectAttached === '1') return;
        if (shouldExcludeTableFromBulkSelect(tableEl)) {
            stripBulkSelectFromTable(tableEl);
            return;
        }
        const thead = tableEl.querySelector('thead');
        const tbody = tableEl.querySelector('tbody');
        const tfoot = tableEl.querySelector('tfoot');
        if (!thead || !tbody) return;

        tableEl.dataset.bulkSelectAttached = '1';
        let scheduled = false;
        const scheduleRefresh = () => {
            if (scheduled) return;
            scheduled = true;
            queueMicrotask(() => {
                scheduled = false;
                refreshBulkSelectForTable(tableEl);
            });
        };

        const thObs = new MutationObserver(scheduleRefresh);
        thObs.observe(thead, { childList: true });
        const tbObs = new MutationObserver(scheduleRefresh);
        tbObs.observe(tbody, { childList: true });
        if (tfoot) {
            const tfObs = new MutationObserver(scheduleRefresh);
            tfObs.observe(tfoot, { childList: true });
        }

        refreshBulkSelectForTable(tableEl);
    };

    document.querySelectorAll('table').forEach(attachTable);
}
