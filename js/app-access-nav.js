/* =====================================================================
 * PANTAU SE — KONTROL AKSES 4 ROLE, NAVIGASI HP, DRAWER SUB-MENU,
 *             GLOBAL SEARCHING, & HALAMAN PROFIL
 *
 * 4 Role Akses:
 *   1. admin    : Full akses (termasuk Master Data & Atur PIC Roster)
 *   2. gl       : Semua menu operasional KECUALI Master Data; Roster ikut PIC
 *   3. section  : Sama seperti GL (tanpa Master Data; Roster ikut PIC)
 *   4. karyawan : Manpower (hanya Beranda, KPI SE, Roster, & Profil — desktop & HP)
 * ===================================================================== */

const profilMenuOpenState = {}; // { [menuKey]: boolean }

function getNormalizedAccessRole() {
    const actor = (typeof getCurrentRosterActor === 'function')
        ? getCurrentRosterActor()
        : null;
    if (actor && actor.type) {
        const t = String(actor.type).toLowerCase();
        if (t === 'admin' || t === 'gl' || t === 'section') return t;
        return 'karyawan';
    }
    const prof = (typeof getActiveUserProfile === 'function') ? getActiveUserProfile() : null;
    const t = String(prof?.type || 'karyawan').toLowerCase();
    if (t === 'admin' || t === 'gl' || t === 'section') return t;
    return 'karyawan';
}

function getAccessRoleMeta(role = getNormalizedAccessRole()) {
    switch (role) {
        case 'admin':
            return {
                key: 'admin',
                label: 'Admin',
                fullLabel: 'Admin · Full Akses',
                badgeCls: 'bg-teal-50 text-teal-700 border-teal-200',
                heroBadgeCls: 'bg-white/15 text-emerald-100 border-white/25',
                icon: 'fa-shield-halved'
            };
        case 'gl':
            return {
                key: 'gl',
                label: 'Group Leader (GL)',
                fullLabel: 'Group Leader (GL)',
                badgeCls: 'bg-indigo-50 text-indigo-700 border-indigo-200',
                heroBadgeCls: 'bg-indigo-400/25 text-indigo-100 border-indigo-300/35',
                icon: 'fa-user-tie'
            };
        case 'section':
            return {
                key: 'section',
                label: 'Section',
                fullLabel: 'Section Head',
                badgeCls: 'bg-purple-50 text-purple-700 border-purple-200',
                heroBadgeCls: 'bg-purple-400/25 text-purple-100 border-purple-300/35',
                icon: 'fa-user-shield'
            };
        default:
            return {
                key: 'karyawan',
                label: 'Manpower',
                fullLabel: 'Manpower SE',
                badgeCls: 'bg-sky-50 text-sky-700 border-sky-200',
                heroBadgeCls: 'bg-sky-400/25 text-sky-100 border-sky-300/35',
                icon: 'fa-hard-hat'
            };
    }
}

function isManpowerViewOnlyUser() {
    return getNormalizedAccessRole() === 'karyawan';
}

function getManpowerTeamInfo() {
    const role = getNormalizedAccessRole();
    if (role !== 'karyawan') {
        return {
            isManpower: false,
            viewOnly: false,
            team: null,
            jabatan: '',
            nrp: '',
            canAccessKpi: true,
            allowedKpiTabs: ['lifting', 'ltwt', 'uahm', 'atr'],
            defaultKpiTab: 'lifting',
            allowedRosterSubTabs: null,
            defaultRosterSubTab: 'all',
            allowedDailyFormats: ['ltwt', 'lifting', 'driver'],
            defaultDailyFormat: 'ltwt'
        };
    }

    const actor = (typeof getCurrentRosterActor === 'function') ? getCurrentRosterActor() : null;
    const prof = (typeof getActiveUserProfile === 'function') ? getActiveUserProfile() : null;
    const nrp = String(actor?.nrp || prof?.nrp || '').trim();
    let jabatan = String(actor?.jabatan || prof?.jabatan || '').trim();
    if (!jabatan && nrp) {
        const nrpLow = nrp.toLowerCase();
        const mpRec = (typeof manpowerState !== 'undefined' && Array.isArray(manpowerState))
            ? manpowerState.find(m => String(m.nrp || '').trim().toLowerCase() === nrpLow)
            : null;
        const rosRec = (!mpRec && typeof rosterState !== 'undefined' && Array.isArray(rosterState))
            ? rosterState.find(r => String(r.nrp || '').trim().toLowerCase() === nrpLow)
            : null;
        jabatan = String(mpRec?.jabatan || rosRec?.jabatan || '').trim();
    }
    const canon = (typeof normalizeJabatanCanonicalKey === 'function')
        ? normalizeJabatanCanonicalKey(jabatan)
        : jabatan.toLowerCase();

    if (canon === 'driver_elf' || canon === 'driver_truck') {
        return {
            isManpower: true,
            viewOnly: true,
            team: 'driver',
            jabatan,
            nrp,
            canAccessKpi: false,
            allowedKpiTabs: [],
            defaultKpiTab: 'lifting',
            allowedRosterSubTabs: ['driver-elf'],
            defaultRosterSubTab: 'driver-elf',
            allowedDailyFormats: ['driver'],
            defaultDailyFormat: 'driver'
        };
    }

    if (canon === 'operator_lt_wt' || canon === 'oilman' || canon === 'washingman') {
        const defaultRosterSubTab = canon === 'oilman'
            ? 'oilman'
            : (canon === 'washingman' ? 'washingman' : 'operator-lt-wt');
        return {
            isManpower: true,
            viewOnly: true,
            team: 'ltwt',
            jabatan,
            nrp,
            canAccessKpi: true,
            allowedKpiTabs: ['ltwt', 'lifting', 'uahm', 'atr'],
            defaultKpiTab: 'ltwt',
            allowedRosterSubTabs: ['operator-lt-wt', 'oilman', 'washingman'],
            defaultRosterSubTab,
            allowedDailyFormats: ['ltwt'],
            defaultDailyFormat: 'ltwt'
        };
    }

    const liftingSubTabs = ['operator-crane', 'operator-telehandler', 'operator-forklift', 'rigger-lowboy'];
    const hasExcaRows = (typeof rosterState !== 'undefined' && Array.isArray(rosterState) && typeof matchesRosterSubMenu === 'function')
        ? rosterState.some(r => matchesRosterSubMenu(r.jabatan, 'operator-exca-dozer'))
        : false;
    if (canon === 'operator_exca_dozer' || hasExcaRows) {
        liftingSubTabs.splice(3, 0, 'operator-exca-dozer');
    }

    const liftingDefaultMap = {
        operator_crane: 'operator-crane',
        operator_telehandler: 'operator-telehandler',
        operator_forklift: 'operator-forklift',
        operator_exca_dozer: 'operator-exca-dozer',
        rigger_helper_lowboy: 'rigger-lowboy'
    };

    return {
        isManpower: true,
        viewOnly: true,
        team: 'lifting',
        jabatan,
        nrp,
        canAccessKpi: true,
        allowedKpiTabs: ['lifting', 'ltwt', 'uahm', 'atr'],
        defaultKpiTab: 'lifting',
        allowedRosterSubTabs: liftingSubTabs,
        defaultRosterSubTab: liftingDefaultMap[canon] || 'operator-crane',
        allowedDailyFormats: ['lifting'],
        defaultDailyFormat: 'lifting'
    };
}

function isRealAdminLoggedIn() {
    const authSess = (typeof getPantauAuthSession === 'function') ? getPantauAuthSession() : null;
    if (authSess && authSess.loggedIn) {
        return String(authSess.type || '').toLowerCase() === 'admin';
    }
    return getNormalizedAccessRole() === 'admin';
}

function isDesktopViewport() {
    return typeof window !== 'undefined' && window.innerWidth >= 1024;
}

function resolveAllowedNavigationTarget(section, subSection = null) {
    const role = getNormalizedAccessRole();
    const teamInfo = getManpowerTeamInfo();
    const sec = String(section || 'informasi');
    const sub = subSection ? String(subSection) : '';

    // Menu Profil di desktop disembunyikan untuk Admin/GL/Section, tetapi dibuka untuk akun Manpower
    if (sec === 'profil' && isDesktopViewport() && role !== 'karyawan') {
        return { section: 'informasi', subSection: '', redirected: true, reason: '' };
    }

    if (role === 'admin') {
        return { section: sec, subSection: sub, redirected: false };
    }

    if (role === 'gl' || role === 'section') {
        if (sec === 'master') {
            return { section: 'informasi', subSection: '', redirected: true, reason: 'Menu Master Data khusus untuk akses Admin.' };
        }
        if (sec === 'recycle') {
            return { section: 'informasi', subSection: '', redirected: true, reason: 'Menu Tong Sampah khusus untuk akses Admin.' };
        }
        if (sec === 'form-se' && !sub) {
            return { section: 'informasi', subSection: '', redirected: true, reason: '' };
        }
        return { section: sec, subSection: sub, redirected: false };
    }

    // Manpower (karyawan): tidak ada menu Form SE terpisah; hanya bisa membuka form pengisian langsung dari Beranda
    if (sec === 'form-se' && !sub) {
        return { section: 'informasi', subSection: '', redirected: true, reason: '' };
    }

    // Manpower (karyawan): Driver Elf Beranda, Roster, Cari, Profil; tim lain tambah KPI SE (+ buka form pengisian dari Beranda)
    const allowedManpowerSections = teamInfo.canAccessKpi
        ? ['informasi', 'dashboard', 'roster', 'form-se', 'searching', 'profil']
        : ['informasi', 'roster', 'form-se', 'searching', 'profil'];
    if (!allowedManpowerSections.includes(sec)) {
        const msg = teamInfo.canAccessKpi
            ? 'Akses Manpower hanya mencakup Beranda, KPI SE, Roster, Cari, dan Profil.'
            : 'Akses Driver Elf hanya mencakup Beranda, Roster, Cari, dan Profil.';
        return { section: 'informasi', subSection: '', redirected: true, reason: msg };
    }
    if (sec === 'dashboard' && sub && sub !== 'kpi-se') {
        return { section: 'dashboard', subSection: 'kpi-se', redirected: true, reason: 'Pada akses Manpower, Dashboard yang tersedia adalah KPI SE.' };
    }
    if (sec === 'roster' && sub && !['roster-all', 'roster-personal', 'roster-daily'].includes(sub)) {
        const normSub = (typeof normalizeRosterSubMenuKey === 'function') ? normalizeRosterSubMenuKey(sub) : (sub === 'driver-truck' ? 'driver-elf' : sub);
        if (Array.isArray(teamInfo.allowedRosterSubTabs) && !teamInfo.allowedRosterSubTabs.includes(normSub)) {
            return { section: 'roster', subSection: teamInfo.defaultRosterSubTab, redirected: normSub !== 'all', reason: '' };
        }
        return { section: sec, subSection: normSub, redirected: false };
    }
    return { section: sec, subSection: sub, redirected: false };
}

function getSectionSubMenusForRole(section, role = getNormalizedAccessRole()) {
    const map = {
        dashboard: role === 'karyawan'
            ? []
            : [
                { key: 'kpi-se', label: 'KPI SE', icon: 'fa-gauge-high' },
                { key: 'kpi-pengawas', label: 'KPI Pengawas', icon: 'fa-user-tie' },
                { key: 'dokumen-analisis', label: 'Dokumen Analisis', icon: 'fa-file-shield', badgeId: 'sidebar-warning-badge' }
            ],
        manpower: role === 'karyawan'
            ? []
            : [
                { key: 'dokumen', label: 'Dokumen Manpower', icon: 'fa-id-card-clip' },
                { key: 'pengajuan-permit', label: 'Pengajuan Permit', icon: 'fa-file-signature', badgeId: 'sidebar-permit-sub-badge' }
            ],
        performa: role === 'karyawan'
            ? []
            : [
                { key: 'atr', label: 'Data ATR', icon: 'fa-clipboard-check' },
                { key: 'absensi', label: 'Data Absensi Harian', icon: 'fa-user-clock' },
                { key: 'input-kpi-pengawas', label: 'Input KPI Pengawas', icon: 'fa-pen-to-square' }
            ],
        utilitas: role === 'karyawan'
            ? []
            : [
                { key: 'hm', label: 'HM & UA', icon: 'fa-stopwatch' },
                { key: 'rental', label: 'Rental BIB', icon: 'fa-file-invoice-dollar' },
                { key: 'crane', label: 'Time Frame Big Crane', icon: 'fa-tower-observation' },
                { key: 'komisioning', label: 'Data Komisioning Unit', icon: 'fa-truck-monster' },
                { key: 'p2h', label: 'Approval P2H Siaga', icon: 'fa-clipboard-check', badgeId: 'sidebar-utilitas-p2h-badge' }
            ],
        operasional: role === 'karyawan'
            ? []
            : [
                { key: 'lt-wt', label: 'Lubetruck / Watertruck', icon: 'fa-oil-can' },
                { key: 'lifting', label: 'Lifting', icon: 'fa-dolly' }
            ],
        roster: [
            { key: 'roster-personal', label: 'Roster Personal', icon: 'fa-calendar-day' },
            { key: 'roster-all', label: 'Roster ALL', icon: 'fa-table-cells' },
            { key: 'roster-daily', label: 'Roster Daily', icon: 'fa-clipboard-list' }
        ],
        master: role === 'admin'
            ? [
                { key: 'manpower', label: 'Nama Manpower', icon: 'fa-users' },
                { key: 'jabatan', label: 'Jabatan', icon: 'fa-briefcase' },
                { key: 'perusahaan', label: 'Perusahaan', icon: 'fa-building' },
                { key: 'unit', label: 'Unit, HM & Rental Rate', icon: 'fa-truck-monster' },
                { key: 'kode-roster', label: 'Kode Roster', icon: 'fa-calendar-check' },
                { key: 'kode-spi', label: 'Kode SPI', icon: 'fa-shield' },
                { key: 'tgl-merah', label: 'Tgl Merah', icon: 'fa-calendar-xmark' },
                { key: 'link-dokumen', label: 'Link Tautan Dokumen', icon: 'fa-link' }
            ]
            : []
    };
    return map[section] || [];
}

function getSectionDisplayMeta(section, role = getNormalizedAccessRole()) {
    const meta = {
        informasi: { title: 'Beranda', icon: 'fa-house' },
        dashboard: { title: role === 'karyawan' ? 'KPI SE' : 'Dashboard', icon: 'fa-chart-pie' },
        manpower: { title: 'Data Manpower', icon: 'fa-id-card-clip' },
        performa: { title: 'Performa Manpower', icon: 'fa-chart-line' },
        utilitas: { title: 'Utilitas & Operasi Unit', icon: 'fa-gears' },
        operasional: { title: 'Operasional SE', icon: 'fa-truck-fast' },
        roster: { title: 'Roster SE', icon: 'fa-calendar-days' },
        'form-se': { title: 'Form SE', icon: 'fa-file-signature' },
        master: { title: 'Master Data', icon: 'fa-database' },
        recycle: { title: 'Tong Sampah', icon: 'fa-trash-can-arrow-up' },
        searching: { title: 'Cari', icon: 'fa-magnifying-glass' },
        profil: { title: 'Profil', icon: 'fa-user' }
    };
    return meta[section] || { title: 'Menu', icon: 'fa-bars' };
}

function handleDesktopDashboardClick() {
    const role = getNormalizedAccessRole();
    if (role === 'karyawan') {
        navigateTo('dashboard', 'kpi-se');
        return;
    }
    toggleSidebarDropdown('dashboard');
}

/* =====================================================================
 * 1. SINKRONISASI SIDEBAR DESKTOP & HEADER SESUAI 4 ROLE
 * ===================================================================== */

function syncDesktopSidebarForRole(role = getNormalizedAccessRole()) {
    const isAdmin = role === 'admin';
    const isManpower = role === 'karyawan';
    const teamInfo = getManpowerTeamInfo();
    const isDriver = isManpower && !teamInfo.canAccessKpi;

    const setVis = (id, show) => {
        const el = document.getElementById(id);
        if (el) el.classList.toggle('hidden', !show);
    };

    // Menu utama desktop (Driver Elf hanya Beranda, Roster, & Profil; LTWT/Lifting tambah KPI SE & Tema)
    setVis('sidebar-btn-informasi', true);
    setVis('sidebar-group-dashboard', !isDriver);
    setVis('sidebar-btn-manpower', !isManpower);
    setVis('sidebar-group-performa', !isManpower);
    setVis('sidebar-group-utilitas', !isManpower);
    setVis('sidebar-group-operasional', !isManpower);
    if (typeof ensureFormSeSidebarMenuDom === 'function') ensureFormSeSidebarMenuDom();
    setVis('sidebar-group-roster', true);
    setVis('sidebar-btn-form-se', isAdmin);
    setVis('sidebar-btn-master', isAdmin);
    setVis('sidebar-btn-recycle', isAdmin);
    if (typeof updateRecycleBinSidebarBadge === 'function') updateRecycleBinSidebarBadge();
    setVis('sidebar-btn-profil', isManpower);
    setVis('sidebar-group-tema', !isDriver);
    if (typeof updateFormSeSidebarBadge === 'function') updateFormSeSidebarBadge();

    const footerCard = document.getElementById('sidebar-footer-card');
    if (footerCard) {
        footerCard.classList.toggle('cursor-pointer', isManpower);
        footerCard.classList.toggle('hover:bg-gray-100/70', isManpower);
        footerCard.title = isManpower ? 'Buka Profil Akun (Foto, Kontak, Email & Tema)' : '';
    }

    // Dashboard pada akses Manpower langsung menjadi KPI SE tanpa submenu
    const dashLabel = document.getElementById('sidebar-dashboard-label');
    const dashChev = document.getElementById('dashboard-chevron');
    const dashSub = document.getElementById('dashboard-submenu');
    if (dashLabel) dashLabel.textContent = isManpower ? 'KPI SE' : 'Dashboard';
    if (dashChev) dashChev.classList.toggle('hidden', isManpower);
    if (dashSub && isManpower) dashSub.classList.add('hidden');
    if (typeof updateP2hApprovalBadges === 'function') updateP2hApprovalBadges();
    if (typeof trackPantauRealtimePresence === 'function') trackPantauRealtimePresence();
    if (typeof syncPureAdminOnlineUsersUi === 'function') syncPureAdminOnlineUsersUi();
}

/* =====================================================================
 * 2. MOBILE BOTTOM NAVIGATION BAR & TOP-RIGHT SUB-MENU SIDEBAR DRAWER
 * ===================================================================== */

function getMobileDockItemsForRole(role = getNormalizedAccessRole()) {
    if (role === 'karyawan') {
        const teamInfo = getManpowerTeamInfo();
        if (!teamInfo.canAccessKpi) {
            return [
                { id: 'informasi', label: 'Beranda', icon: 'fa-house', section: 'informasi', sub: '' },
                { id: 'roster', label: 'Roster', icon: 'fa-calendar-days', section: 'roster', sub: 'roster-personal' },
                { id: 'searching', label: 'Cari', icon: 'fa-magnifying-glass', section: 'searching', sub: '' },
                { id: 'profil', label: 'Profil', icon: 'fa-user', section: 'profil', sub: '' }
            ];
        }
        return [
            { id: 'informasi', label: 'Beranda', icon: 'fa-house', section: 'informasi', sub: '' },
            { id: 'dashboard', label: 'KPI SE', icon: 'fa-chart-pie', section: 'dashboard', sub: 'kpi-se' },
            { id: 'roster', label: 'Roster', icon: 'fa-calendar-days', section: 'roster', sub: 'roster-personal' },
            { id: 'searching', label: 'Cari', icon: 'fa-magnifying-glass', section: 'searching', sub: '' },
            { id: 'profil', label: 'Profil', icon: 'fa-user', section: 'profil', sub: '' }
        ];
    }
    const defaultDashSub = (role === 'gl' || role === 'section') ? 'kpi-pengawas' : 'kpi-se';
    return [
        { id: 'informasi', label: 'Beranda', icon: 'fa-house', section: 'informasi', sub: '' },
        { id: 'dashboard', label: 'KPI', icon: 'fa-chart-pie', section: 'dashboard', sub: defaultDashSub },
        { id: 'roster', label: 'Roster', icon: 'fa-calendar-days', section: 'roster', sub: 'roster-personal' },
        { id: 'searching', label: 'Cari', icon: 'fa-magnifying-glass', section: 'searching', sub: '' },
        { id: 'profil', label: 'Profil', icon: 'fa-user', section: 'profil', sub: '' }
    ];
}

let _mobDockRenderedSignature = '';
let _mobDockSlidingTimer = null;

function positionMobileNavActivePill(animate = true) {
    const grid = document.getElementById('mobile-bottom-nav-grid');
    if (!grid) return;
    const pill = document.getElementById('mobile-nav-active-pill');
    const navWrap = document.getElementById('mobile-bottom-nav');
    const activeBtn = grid.querySelector('.mob-nav-btn[data-mob-active="1"], .mob-nav-btn.is-active');
    if (!pill || !activeBtn) {
        if (pill) pill.style.opacity = '0';
        return;
    }

    const w = activeBtn.offsetWidth;
    const x = activeBtn.offsetLeft;
    if (!w) return;
    if (pill.style.opacity) pill.style.opacity = '';

    const wasReady = pill.dataset.pillReady === '1';
    if (!animate || !wasReady) {
        pill.dataset.pillSliding = '0';
        pill.style.transition = 'none';
        pill.style.width = `${w}px`;
        pill.style.transform = `translate3d(${x}px, 0, 0)`;
        pill.dataset.pillReady = '1';
        if (navWrap) navWrap.dataset.pillReady = '1';
        requestAnimationFrame(() => {
            pill.style.transition = '';
        });
        return;
    }

    pill.dataset.pillSliding = '1';
    pill.style.width = `${w}px`;
    pill.style.transform = `translate3d(${x}px, 0, 0)`;
    if (_mobDockSlidingTimer) clearTimeout(_mobDockSlidingTimer);
    _mobDockSlidingTimer = setTimeout(() => {
        pill.dataset.pillSliding = '0';
        _mobDockSlidingTimer = null;
    }, 280);
}

function isMobileSubMenuPage(activeSection, activeSub, role = getNormalizedAccessRole()) {
    if (activeSection === 'informasi' && typeof activeInfoChatId !== 'undefined' && activeInfoChatId !== null) {
        return true;
    }
    if (activeSection === 'form-se') {
        return true;
    }
    if (activeSection === 'dashboard' && activeSub && activeSub !== 'kpi-se') {
        return true;
    }
    if (activeSection === 'roster' && activeSub && activeSub !== 'roster-personal') {
        return true;
    }
    const overflowSections = ['manpower', 'performa', 'utilitas', 'operasional', 'master'];
    if (role !== 'karyawan' && overflowSections.includes(activeSection)) {
        return true;
    }
    return false;
}

const PANTAU_BRAND_LOGO_LIGHT = 'icons/brand-logo-light.png';
const PANTAU_BRAND_LOGO_DARK = 'icons/brand-logo-dark.png';

function buildPantauBrandWordmarkHtml(extraClass = '') {
    return `
        <span class="pantau-brand-wordmark ${extraClass} select-none" aria-label="PANTAU SE">
            <img src="${PANTAU_BRAND_LOGO_LIGHT}"
                alt="PANTAU SE" class="pantau-brand-img pantau-brand-img-light select-none" draggable="false" decoding="async">
            <img src="${PANTAU_BRAND_LOGO_DARK}"
                alt="PANTAU SE" class="pantau-brand-img pantau-brand-img-dark select-none" draggable="false" decoding="async">
        </span>
    `;
}

function ensureUnifiedLocalBrandLogos() {
    // 1. Desktop sidebar full wordmark: gunakan aset logo lokal resmi adaptif tema (terang & dark glass)
    const sidebarFull = document.getElementById('sidebar-brand-full');
    if (sidebarFull && (sidebarFull.tagName === 'IMG' || !sidebarFull.querySelector('.pantau-brand-img-light'))) {
        const span = document.createElement('span');
        span.id = 'sidebar-brand-full';
        span.className = 'sidebar-brand-full pantau-brand-wordmark select-none';
        span.setAttribute('aria-label', 'PANTAU SE · Support Equipment Hub');
        span.innerHTML = `
            <img src="${PANTAU_BRAND_LOGO_LIGHT}"
                alt="PANTAU SE" class="pantau-brand-img pantau-brand-img-light select-none" draggable="false" decoding="async">
            <img src="${PANTAU_BRAND_LOGO_DARK}"
                alt="PANTAU SE" class="pantau-brand-img pantau-brand-img-dark select-none" draggable="false" decoding="async">
        `;
        sidebarFull.replaceWith(span);
    }

    // 2. Desktop sidebar compact icon: gunakan ikon lokal transparan langsung (tanpa Google Drive)
    const compactImg = document.querySelector('#sidebar-brand-compact img');
    if (compactImg && compactImg.getAttribute('src') !== 'icons/icon-192.png') {
        compactImg.src = 'icons/icon-192.png';
        compactImg.onerror = function () {
            if (!this.dataset.fb) {
                this.dataset.fb = '1';
                this.src = 'icons/favicon.png';
            }
        };
    }

    // 3. Mobile header fallback icon kiri (hidden di glass theme): arahkan ke aset lokal
    const headerLeftImg = document.querySelector('#app-main-shell > header > div:first-child > img');
    if (headerLeftImg && /googleusercontent\.com|drive\.google\.com/i.test(headerLeftImg.getAttribute('src') || '')) {
        headerLeftImg.src = 'icons/icon-192.png';
    }
}

function ensureMobileHeaderBrandLogo() {
    ensureUnifiedLocalBrandLogos();
    const header = document.querySelector('#app-main-shell > header');
    if (!header) return;
    let brandWrap = header.querySelector('#mobile-header-brand-center');
    if (!brandWrap) {
        brandWrap = document.createElement('div');
        brandWrap.id = 'mobile-header-brand-center';
        brandWrap.className = 'mobile-header-brand-center lg:hidden';
        brandWrap.setAttribute('aria-label', 'PANTAU SE');
        header.appendChild(brandWrap);
    }
    if (!brandWrap.querySelector('.pantau-brand-img-light')) {
        brandWrap.innerHTML = buildPantauBrandWordmarkHtml('pantau-brand-wordmark-mobile');
    }
}

// Jalankan secepat mungkin agar logo sidebar tidak sempat menampilkan fallback Google Drive berlatar hitam
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', ensureMobileHeaderBrandLogo, { once: true });
} else {
    ensureMobileHeaderBrandLogo();
}

function updateMobileNavigationUi(activeSection = currentSection, activeSub = currentSubSection) {
    ensureMobileHeaderBrandLogo();
    const role = getNormalizedAccessRole();
    const grid = document.getElementById('mobile-bottom-nav-grid');
    const dockEl = document.getElementById('mobile-bottom-nav-dock');
    if (typeof window.__pantauMobDockSetHidden === 'function') {
        window.__pantauMobDockSetHidden(false);
    }
    const backBtnEl = document.getElementById('mobile-subpage-back-btn');
    const isSubMenu = isMobileSubMenuPage(activeSection, activeSub, role);
    const isDesktopNow = typeof window !== 'undefined' && window.innerWidth >= 1024;
    const wasDockHidden = dockEl ? (dockEl.dataset.mobHidden === '1' || dockEl.style.display === 'none' || dockEl.classList.contains('hidden')) : false;

    if (dockEl && dockEl.dataset.mobHidden !== (isSubMenu ? '1' : '0')) {
        dockEl.dataset.mobHidden = isSubMenu ? '1' : '0';
        if (dockEl.classList.contains('hidden')) dockEl.classList.remove('hidden');
        dockEl.style.display = isSubMenu ? 'none' : '';
    }
    if (backBtnEl && backBtnEl.dataset.mobShow !== (isSubMenu ? '1' : '0')) {
        backBtnEl.dataset.mobShow = isSubMenu ? '1' : '0';
        if (backBtnEl.classList.contains('hidden')) backBtnEl.classList.remove('hidden');
        if (!backBtnEl.classList.contains('flex')) backBtnEl.classList.add('flex');
        backBtnEl.style.display = isSubMenu ? 'flex' : 'none';
    }
    // Hindari mutasi class/atribut pada <body> atau <main> (agar browser tidak me-recalc style 15.000 node tabel)
    if (!isDesktopNow) {
        const mainEl = document.querySelector('#app-main-shell > main');
        if (mainEl) {
            const nextPb = isSubMenu ? 'calc(0.65rem + env(safe-area-inset-bottom, 0px))' : '';
            if (mainEl.style.paddingBottom !== nextPb) {
                mainEl.style.paddingBottom = nextPb;
            }
        }
    }

    if (grid) {
        const items = getMobileDockItemsForRole(role);
        const teamInfo = getManpowerTeamInfo();
        const overflowSections = ['manpower', 'performa', 'utilitas', 'operasional', 'master', 'form-se'];
        const highlightedTab = (role !== 'karyawan' && overflowSections.includes(activeSection))
            ? 'profil'
            : activeSection;

        const signature = `${role}:${teamInfo.team || 'all'}:${items.map(i => i.id).join(',')}`;
        const needsRebuild = _mobDockRenderedSignature !== signature || !grid.querySelector('#mobile-nav-active-pill');
        const unreadInfoCount = typeof getUnreadInformasiCount === 'function' ? getUnreadInformasiCount() : 0;

        if (needsRebuild) {
            _mobDockRenderedSignature = signature;
            const gridColsCls = items.length === 3 ? 'grid-cols-3' : (items.length === 4 ? 'grid-cols-4' : 'grid-cols-5');
            grid.className = `relative z-[1] grid ${gridColsCls} items-center gap-0.5`;
            if (dockEl) {
                dockEl.classList.toggle('is-3-cols', items.length === 3);
                dockEl.classList.toggle('is-4-cols', items.length === 4);
            }
            const buttonsHtml = items.map(item => {
                const isAct = highlightedTab === item.id;
                const onclickCall = item.sub
                    ? `navigateTo('${item.section}', '${item.sub}')`
                    : `navigateTo('${item.section}')`;

                const mobBadgeHtml = item.id === 'informasi'
                    ? `<span id="mobile-informasi-badge" data-badge-active="${isAct ? '1' : '0'}" style="display:${unreadInfoCount > 0 ? 'inline-flex' : 'none'}" class="items-center justify-center min-w-[14px] h-[14px] px-1 rounded-full text-[8px] font-bold leading-none absolute -top-1.5 -right-2.5 shadow-xs transition-colors duration-200">${unreadInfoCount > 99 ? '99+' : (unreadInfoCount > 0 ? unreadInfoCount : '')}</span>`
                    : '';

                return `
                    <button type="button" onclick="${onclickCall}" data-mobnav="${item.id}" data-mob-active="${isAct ? '1' : '0'}"
                        class="mob-nav-btn flex flex-col items-center justify-center py-1.5 px-0.5 rounded-full bg-transparent focus:outline-none">
                        <span class="mob-nav-icon flex items-center justify-center relative">
                            <i class="fa-solid ${item.icon} text-[15.5px]"></i>
                            ${mobBadgeHtml}
                        </span>
                        <span class="mob-nav-label text-[10.5px] font-semibold leading-none mt-1 truncate max-w-full">${escapeHtml(item.label)}</span>
                    </button>
                `;
            }).join('');

            grid.innerHTML = `<div id="mobile-nav-active-pill" aria-hidden="true"></div>${buttonsHtml}`;
            if (!isDesktopNow) {
                positionMobileNavActivePill(false);
                setTimeout(() => positionMobileNavActivePill(false), 120);
            }
        } else {
            // Update data-mob-active in-place (ZERO mutasi classList -> bebas trigger cdn.tailwindcss.com!)
            grid.querySelectorAll('.mob-nav-btn[data-mobnav]').forEach(btn => {
                const nextAct = btn.getAttribute('data-mobnav') === highlightedTab ? '1' : '0';
                if (btn.dataset.mobActive !== nextAct) {
                    btn.dataset.mobActive = nextAct;
                }
            });

            const badgeEl = document.getElementById('mobile-informasi-badge');
            if (badgeEl) {
                const nextDisp = unreadInfoCount > 0 ? 'inline-flex' : 'none';
                if (badgeEl.style.display !== nextDisp) badgeEl.style.display = nextDisp;
                const nextTxt = unreadInfoCount > 99 ? '99+' : (unreadInfoCount > 0 ? String(unreadInfoCount) : '');
                if (badgeEl.textContent !== nextTxt) badgeEl.textContent = nextTxt;
                const nextBA = highlightedTab === 'informasi' ? '1' : '0';
                if (badgeEl.dataset.badgeActive !== nextBA) badgeEl.dataset.badgeActive = nextBA;
            }

            if (!isSubMenu && !isDesktopNow) {
                positionMobileNavActivePill(!wasDockHidden);
            }
        }
    }

    // Tombol Sidebar Sub-Menu di Pojok Kanan Atas HP via style.display (ZERO classList mutation!)
    const subMenus = getSectionSubMenusForRole(activeSection, role);
    const subBtn = document.getElementById('btn-mobile-submenu-drawer');
    if (subBtn) {
        const subIcon = subBtn.querySelector('i.fa-bars-staggered');
        if (subIcon) {
            subIcon.classList.remove('fa-bars-staggered');
            subIcon.classList.add('fa-bars');
        }
        const showBtn = subMenus.length > 0;
        const nextSubShow = showBtn ? '1' : '0';
        if (subBtn.dataset.subBtnShow !== nextSubShow) {
            subBtn.dataset.subBtnShow = nextSubShow;
            if (subBtn.classList.contains('hidden')) subBtn.classList.remove('hidden');
            if (!subBtn.classList.contains('flex')) subBtn.classList.add('flex');
            subBtn.style.display = showBtn ? '' : 'none';
        }
        if (showBtn) {
            const secMeta = getSectionDisplayMeta(activeSection, role);
            const nextTitle = `Sub-menu ${secMeta.title}`;
            if (subBtn.title !== nextTitle) subBtn.title = nextTitle;
        }
    }

    // Jika drawer sub-menu sedang terbuka, perbarui isinya agar selalu sinkron
    const drawer = document.getElementById('mobile-submenu-drawer');
    if (drawer && !drawer.classList.contains('hidden')) {
        if (subMenus.length === 0) closeMobileSubmenuDrawer();
        else renderMobileSubmenuDrawerContent(activeSection, activeSub);
    }

    // Tutup tray aksi & filter slide HANYA jika benar-benar sedang terbuka (cegah mutasi class sia-sia yang memicu cdn.tailwindcss.com!)
    if (!isDesktopNow) {
        if (typeof closeAllMobileActionGroups === 'function' && document.querySelector('.mob-act-wrap.is-open')) {
            closeAllMobileActionGroups();
        }
        if (typeof closeMobileFilterDrawer === 'function' && activeMobileFilterDrawerState) {
            closeMobileFilterDrawer(true);
        }
        if (typeof syncMobileActionGroupVisibility === 'function') {
            syncMobileActionGroupVisibility();
        }
        if (typeof syncMobileDockScrollState === 'function') {
            syncMobileDockScrollState();
        }
    } else if (typeof closeMobileFilterDrawer === 'function' && activeMobileFilterDrawerState) {
        closeMobileFilterDrawer(true);
    }
}

function renderMobileSubmenuDrawerContent(section = currentSection, subSection = currentSubSection) {
    const role = getNormalizedAccessRole();
    const subMenus = getSectionSubMenusForRole(section, role);
    const secMeta = getSectionDisplayMeta(section, role);

    const titleEl = document.getElementById('mobile-submenu-drawer-title');
    const iconEl = document.getElementById('mobile-submenu-drawer-icon');
    const listEl = document.getElementById('mobile-submenu-drawer-list');
    if (!listEl) return;

    if (titleEl) titleEl.textContent = secMeta.title;
    if (iconEl) iconEl.className = `fa-solid ${secMeta.icon} text-teal-600 text-sm`;

    const activeSubKey = section === 'roster' ? activeRosterViewMode : subSection;
    listEl.innerHTML = subMenus.map(sm => {
        const isAct = sm.key === activeSubKey;
        const badgeCount = sm.badgeId ? (document.getElementById(sm.badgeId)?.textContent || '').trim() : '';
        const badgeHtml = (badgeCount && Number(badgeCount) > 0)
            ? `<span class="px-1.5 py-0.5 rounded-full bg-red-100 text-red-600 text-[11px] lg:text-[9px] font-bold">${escapeHtml(badgeCount)}</span>`
            : '';

        return `
            <button type="button" onclick="navigateTo('${section}', '${sm.key}'); closeMobileSubmenuDrawer();"
                class="w-full flex items-center justify-between gap-2.5 px-3.5 py-3 lg:py-2.5 rounded-xl text-[14px] lg:text-xs transition-all text-left ${isAct ? 'bg-teal-50 text-teal-700 font-bold border border-teal-200/80 shadow-2xs' : 'text-gray-700 hover:bg-gray-100 font-medium border border-transparent'}">
                <span class="flex items-center gap-2.5 min-w-0">
                    <span class="w-2 h-2 rounded-full shrink-0 ${isAct ? 'bg-teal-500' : 'bg-gray-300'}"></span>
                    <i class="fa-solid ${sm.icon || 'fa-circle'} w-4 text-center text-[14px] lg:text-[11px] ${isAct ? 'text-teal-600' : 'text-gray-400'} shrink-0"></i>
                    <span class="truncate">${escapeHtml(sm.label)}</span>
                </span>
                ${badgeHtml}
            </button>
        `;
    }).join('');
}

function openMobileSubmenuDrawer() {
    const role = getNormalizedAccessRole();
    const subMenus = getSectionSubMenusForRole(currentSection, role);
    if (!subMenus.length) return;

    renderMobileSubmenuDrawerContent(currentSection, currentSubSection);
    const drawer = document.getElementById('mobile-submenu-drawer');
    const panel = document.getElementById('mobile-submenu-drawer-panel');
    if (drawer) {
        drawer.classList.remove('hidden');
        drawer.classList.add('flex');
        requestAnimationFrame(() => {
            if (panel) panel.classList.remove('translate-x-full');
        });
    }
}

function closeMobileSubmenuDrawer() {
    const drawer = document.getElementById('mobile-submenu-drawer');
    const panel = document.getElementById('mobile-submenu-drawer-panel');
    if (!drawer) return;
    if (panel) panel.classList.add('translate-x-full');
    setTimeout(() => {
        drawer.classList.add('hidden');
        drawer.classList.remove('flex');
    }, 180);
}

/* =====================================================================
 * 3. HALAMAN GLOBAL SEARCHING (MENU, SUB-MENU, & KARYAWAN LINTAS MENU)
 * ===================================================================== */

function getSearchableMenuCatalog(role = getNormalizedAccessRole()) {
    const teamInfo = getManpowerTeamInfo();
    const items = [
        { title: 'Beranda', parent: 'Menu Utama', keywords: 'beranda informasi pengumuman safety alert obrolan chat', icon: 'fa-house', action: () => navigateTo('informasi') }
    ];
    if (teamInfo.canAccessKpi) {
        items.push(
            { title: 'KPI SE', parent: 'Dashboard', keywords: 'dashboard kpi se performa unit lubetruck watertruck washing ua', icon: 'fa-gauge-high', action: () => navigateTo('dashboard', 'kpi-se') }
        );
    }

    if (role !== 'karyawan') {
        items.push(
            { title: 'KPI Pengawas', parent: 'Dashboard', keywords: 'dashboard kpi pengawas gl group leader sap closing sqi', icon: 'fa-user-tie', action: () => navigateTo('dashboard', 'kpi-pengawas') },
            { title: 'Dokumen Analisis', parent: 'Dashboard', keywords: 'dashboard dokumen analisis early warning expired permit bib tia mcu sio', icon: 'fa-file-shield', action: () => navigateTo('dashboard', 'dokumen-analisis') },
            { title: 'Dokumen Manpower', parent: 'Data Manpower', keywords: 'data manpower dokumen karyawan pegawai permit bib tia mcu lototo simpol sio ketinggian', icon: 'fa-id-card-clip', action: () => navigateTo('manpower', 'dokumen') },
            { title: 'Pengajuan Permit', parent: 'Data Manpower', keywords: 'data manpower pengajuan permit bib tia bukti ppd tracking karyawan', icon: 'fa-file-signature', action: () => navigateTo('manpower', 'pengajuan-permit') },
            { title: 'Data ATR (Monitoring)', parent: 'Performa Manpower', keywords: 'performa data atr monitoring bapak asuh grade', icon: 'fa-clipboard-check', action: () => { navigateTo('performa', 'atr'); if (typeof switchAtrSubView === 'function') switchAtrSubView('monitoring'); } },
            { title: 'ATR Weekly', parent: 'Performa Manpower → Data ATR', keywords: 'atr weekly mingguan week', icon: 'fa-calendar-week', action: () => { navigateTo('performa', 'atr'); if (typeof switchAtrSubView === 'function') switchAtrSubView('weekly'); } },
            { title: 'ATR Monthly', parent: 'Performa Manpower → Data ATR', keywords: 'atr monthly bulanan tahunan pembinaan', icon: 'fa-calendar-days', action: () => { navigateTo('performa', 'atr'); if (typeof switchAtrSubView === 'function') switchAtrSubView('monthly'); } },
            { title: 'Riwayat Punishment', parent: 'Performa Manpower → Data ATR', keywords: 'punishment cc st sp1 sp2 sp3 phk pembinaan eviden foto', icon: 'fa-gavel', action: () => { navigateTo('performa', 'atr'); if (typeof switchAtrSubView === 'function') switchAtrSubView('punishment'); } },
            { title: 'Data Absensi Harian', parent: 'Performa Manpower', keywords: 'absensi harian cekin telat nc sakit izin cuti', icon: 'fa-user-clock', action: () => navigateTo('performa', 'absensi') },
            { title: 'Input KPI Pengawas', parent: 'Performa Manpower', keywords: 'input kpi pengawas gl sap sqi closing rate', icon: 'fa-pen-to-square', action: () => navigateTo('performa', 'input-kpi-pengawas') },
            { title: 'HM & UA', parent: 'Utilitas & Operasi Unit', keywords: 'hm ua hour meter utilitas availability daily weekly mtd', icon: 'fa-stopwatch', action: () => navigateTo('utilitas', 'hm') },
            { title: 'Rental BIB', parent: 'Utilitas & Operasi Unit', keywords: 'rental bib tagihan hm charge rate', icon: 'fa-file-invoice-dollar', action: () => navigateTo('utilitas', 'rental') },
            { title: 'Time Frame Big Crane', parent: 'Utilitas & Operasi Unit', keywords: 'time frame big crane schedule aktual', icon: 'fa-tower-observation', action: () => navigateTo('utilitas', 'crane') },
            { title: 'Data Komisioning Unit', parent: 'Utilitas & Operasi Unit', keywords: 'komisioning unit bib tia tma alat berat', icon: 'fa-truck-monster', action: () => navigateTo('utilitas', 'komisioning') },
            { title: 'Approval P2H Siaga', parent: 'Utilitas & Operasi Unit', keywords: 'p2h siaga approval pemeriksaan harian operator approve gl unit', icon: 'fa-clipboard-check', action: () => navigateTo('utilitas', 'p2h') },
            { title: 'Lubetruck / Watertruck', parent: 'Operasional SE', keywords: 'operasional lubetruck watertruck lt wt washing greasing', icon: 'fa-oil-can', action: () => navigateTo('operasional', 'lt-wt') },
            { title: 'Lifting', parent: 'Operasional SE', keywords: 'operasional lifting wo crane rigger lowboy', icon: 'fa-dolly', action: () => navigateTo('operasional', 'lifting') }
        );
    }

    // Roster SE (semua role)
    items.push(
        { title: 'Roster ALL', parent: 'Roster SE', keywords: 'roster all jadwal bulanan shift dws nws off pic', icon: 'fa-table-cells', action: () => navigateTo('roster', 'roster-all') },
        { title: 'Roster Personal', parent: 'Roster SE', keywords: 'roster personal kalender bulanan individu', icon: 'fa-calendar-day', action: () => navigateTo('roster', 'roster-personal') },
        { title: 'Roster Daily', parent: 'Roster SE', keywords: 'roster daily harian settingan ltwt lifting driver spi', icon: 'fa-clipboard-list', action: () => navigateTo('roster', 'roster-daily') }
    );

    // Sub-tab kategori di Roster ALL
    if (typeof ROSTER_SUBMENU_CONFIG !== 'undefined') {
        Object.entries(ROSTER_SUBMENU_CONFIG).forEach(([key, cfg]) => {
            if (key === 'all') return;
            if (teamInfo.isManpower && Array.isArray(teamInfo.allowedRosterSubTabs) && !teamInfo.allowedRosterSubTabs.includes(key)) return;
            items.push({
                title: `Roster ${cfg.label}`,
                parent: 'Roster SE → Roster ALL',
                keywords: `roster ${cfg.label.toLowerCase()} ${key}`,
                icon: 'fa-calendar-check',
                action: () => navigateTo('roster', key)
            });
        });
    }

    // Form SE & Master Data (Khusus Admin)
    if (role === 'admin') {
        items.push(
            { title: 'Form SE', parent: 'Menu Utama', keywords: 'form se pengambilan barang sepatu helm seragam formulir google form', icon: 'fa-file-signature', action: () => navigateTo('form-se') },
            { title: 'Master Nama Manpower', parent: 'Master Data', keywords: 'master data manpower karyawan password', icon: 'fa-users', action: () => navigateTo('master', 'manpower') },
            { title: 'Master Jabatan', parent: 'Master Data', keywords: 'master data jabatan role posisi', icon: 'fa-briefcase', action: () => navigateTo('master', 'jabatan') },
            { title: 'Master Perusahaan', parent: 'Master Data', keywords: 'master data perusahaan kontraktor ppa bjm srj', icon: 'fa-building', action: () => navigateTo('master', 'perusahaan') },
            { title: 'Master Unit, HM Charge & Rental Rate', parent: 'Master Data', keywords: 'master data unit hm charge rate rental', icon: 'fa-truck-monster', action: () => navigateTo('master', 'unit') },
            { title: 'Master Kode Roster', parent: 'Master Data', keywords: 'master data kode roster dws nws off cuti mcu', icon: 'fa-calendar-check', action: () => navigateTo('master', 'kode-roster') },
            { title: 'Master Kode SPI', parent: 'Master Data', keywords: 'master data kode spi pengawas operator', icon: 'fa-shield', action: () => navigateTo('master', 'kode-spi') },
            { title: 'Master Tanggal Merah', parent: 'Master Data', keywords: 'master data tanggal merah tgl merah libur nasional lembur indeks 25', icon: 'fa-calendar-xmark', action: () => navigateTo('master', 'tgl-merah') },
            { title: 'Master Link Tautan Dokumen', parent: 'Master Data', keywords: 'master data link tautan dokumen pengajuan permit bib tia ppd bukti', icon: 'fa-link', action: () => navigateTo('master', 'link-dokumen') },
            { title: 'Tong Sampah (Recycle Bin)', parent: 'Menu Utama', keywords: 'recycle bin tong sampah pulihkan restore data terhapus 15 hari', icon: 'fa-trash-can-arrow-up', action: () => navigateTo('recycle') }
        );
    }

    if (!isDesktopViewport() || role === 'karyawan') {
        items.push(
            { title: 'Profil Akun', parent: 'Menu Utama', keywords: 'profil akun keluar logout menu lainnya', icon: 'fa-user', action: () => navigateTo('profil') }
        );
    }

    return items;
}

let lastGlobalSearchMenuActions = [];

function triggerGlobalSearchMenuAction(idx) {
    const fn = lastGlobalSearchMenuActions[idx];
    if (typeof fn === 'function') fn();
}

function jumpSearchToManpower(nrp) {
    navigateTo('manpower');
    const inp = document.getElementById('manpower-search');
    if (inp) { inp.value = nrp || ''; renderManpowerTable(true); }
}

function jumpSearchToAtr(nrp, subView = 'monitoring') {
    navigateTo('performa', 'atr');
    if (typeof switchAtrSubView === 'function') switchAtrSubView(subView);
    const inputId = subView === 'weekly'
        ? 'atr-weekly-search'
        : (subView === 'monthly'
            ? 'atr-monthly-search'
            : (subView === 'punishment' ? 'punishment-history-search' : 'atr-monitoring-search'));
    const inp = document.getElementById(inputId);
    if (inp) {
        inp.value = nrp || '';
        if (subView === 'weekly' && typeof renderAtrWeeklyTable === 'function') renderAtrWeeklyTable();
        else if (subView === 'monthly' && typeof renderAtrMonthlyTable === 'function') renderAtrMonthlyTable();
        else if (subView === 'punishment' && typeof renderPunishmentHistoryTable === 'function') renderPunishmentHistoryTable();
        else if (typeof renderPerformaManpower === 'function') renderPerformaManpower('atr-monitoring');
    }
}

function jumpSearchToAbsensi(nrp) {
    navigateTo('performa', 'absensi');
    const inp = document.getElementById('absensi-monitoring-search');
    if (inp) { inp.value = nrp || ''; inp.dispatchEvent(new Event('input', { bubbles: true })); }
}

function jumpSearchToRosterAll(nrp) {
    navigateTo('roster', 'all');
    const inp = document.getElementById('roster-search');
    if (inp) { inp.value = nrp || ''; inp.dispatchEvent(new Event('input', { bubbles: true })); }
}

function jumpSearchToRosterPersonal(mpId) {
    const mp = manpowerState.find(m => Number(m.id) === Number(mpId));
    navigateTo('roster', 'roster-personal', { preservePerson: true, syncRender: true });
    const searchEl = document.getElementById('roster-personal-search');
    if (searchEl) searchEl.value = '';
    const matchRow = mp
        ? rosterState.find(r => String(r.nrp).trim().toLowerCase() === String(mp.nrp).trim().toLowerCase())
        : null;
    if (matchRow && typeof markRosterPersonalAdminSelected === 'function') {
        markRosterPersonalAdminSelected();
    }
    if (matchRow && typeof isRosterRowInMonth === 'function' && typeof getLatestRosterMonthForRow === 'function') {
        const mSel = document.getElementById('roster-personal-month');
        const ySel = document.getElementById('roster-personal-year');
        const curYm = `${ySel?.value || '2026'}-${mSel?.value ?? '10'}`;
        if (!isRosterRowInMonth(matchRow, curYm)) {
            const latest = getLatestRosterMonthForRow(matchRow);
            if (latest && mSel && ySel) {
                if (!Array.from(ySel.options).some(o => Number(o.value) === latest.year)) {
                    const opt = document.createElement('option');
                    opt.value = String(latest.year);
                    opt.textContent = String(latest.year);
                    ySel.appendChild(opt);
                }
                mSel.value = String(latest.monthIdx);
                ySel.value = String(latest.year);
            }
        }
    }
    if (typeof populateRosterPersonalSelect === 'function') populateRosterPersonalSelect(false);
    const sel = document.getElementById('roster-personal-person');
    if (sel && matchRow) {
        sel.value = String(matchRow.id);
    }
    if (typeof renderRosterPersonalCalendar === 'function') renderRosterPersonalCalendar();
}

function onGlobalSearchInput(inputEl) {
    const clearBtn = document.getElementById('btn-global-search-clear');
    const rawVal = String(inputEl?.value ?? document.getElementById('global-search-input')?.value ?? '').trim();
    if (clearBtn) clearBtn.classList.toggle('hidden', !rawVal);
    if (typeof scheduleDebouncedSearch === 'function') {
        scheduleDebouncedSearch('global-search', () => renderGlobalSearchResults(), inputEl, 140);
    } else {
        renderGlobalSearchResults();
    }
}

function clearGlobalSearchInput() {
    const inp = document.getElementById('global-search-input');
    if (inp) {
        inp.value = '';
        inp.focus();
    }
    renderGlobalSearchResults();
}

function renderGlobalSearchSection() {
    renderGlobalSearchResults();
    setTimeout(() => {
        const inp = document.getElementById('global-search-input');
        if (inp && window.innerWidth >= 1024) inp.focus();
    }, 30);
}

function renderGlobalSearchResults() {
    const container = document.getElementById('global-search-results');
    const clearBtn = document.getElementById('btn-global-search-clear');
    const inputEl = document.getElementById('global-search-input');
    const rawQuery = String(inputEl?.value || '').trim();
    const query = rawQuery.toLowerCase();
    if (clearBtn) clearBtn.classList.toggle('hidden', !rawQuery);
    if (!container) return;

    const role = getNormalizedAccessRole();
    if (inputEl) {
        inputEl.placeholder = role === 'karyawan'
            ? 'Cari menu tautan...'
            : 'Cari menu, sub-menu, nama / NRP, atau out...';
    }

    // Khusus non-Admin, GL, & Section (karyawan): tampilkan menu P2H Siaga (khusus operator) + link tautan dari Master Data
    if (role === 'karyawan') {
        if (typeof p2hSiagaViewActive !== 'undefined' && p2hSiagaViewActive && typeof renderP2hSiagaOperatorPage === 'function') {
            renderP2hSiagaOperatorPage();
            return;
        }
        const searchWrap = inputEl?.closest('.bg-white');
        if (searchWrap) searchWrap.classList.remove('hidden');

        const isOpP2h = typeof isOperatorEligibleForP2hSiaga === 'function' && isOperatorEligibleForP2hSiaga();
        const showP2hCard = isOpP2h && (!query || 'p2h siaga pemeriksaan harian unit checklist'.includes(query));
        const p2hCardHtml = showP2hCard ? `
            <button type="button" onclick="openP2hSiagaPage()"
                class="w-full flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-white hover:bg-teal-50/60 active:scale-[0.99] border border-gray-200 hover:border-teal-300 text-left transition-all shadow-2xs cursor-pointer">
                <div class="flex items-center gap-3 min-w-0 flex-1">
                    <span class="w-10 h-10 rounded-xl bg-teal-50 text-teal-600 border border-teal-200/80 flex items-center justify-center shrink-0">
                        <i class="fa-solid fa-clipboard-check text-sm"></i>
                    </span>
                    <div class="min-w-0 flex-1">
                        <p class="text-xs font-bold text-gray-800 truncate">P2H Siaga</p>
                        <p class="text-[10px] text-gray-500 truncate mt-0.5">Pemeriksaan Perawatan Harian Unit &amp; Approval GL</p>
                    </div>
                </div>
                <span class="w-7 h-7 rounded-lg bg-gray-50 text-gray-400 flex items-center justify-center shrink-0">
                    <i class="fa-solid fa-chevron-right text-[10px]"></i>
                </span>
            </button>
        ` : '';

        const rawLinks = (typeof getQuickMenuLinks === 'function') ? getQuickMenuLinks() : [];
        const activeCtx = typeof getActiveProfileDataContext === 'function' ? getActiveProfileDataContext() : null;
        const hidePermitQuickLinks = isSrjManpower(activeCtx?.matchedMp || activeCtx);
        const allLinks = hidePermitQuickLinks ? rawLinks.filter(item => !item.isPermitKey) : rawLinks;
        const filtered = query
            ? allLinks.filter(item => `${item.title || ''} ${item.note || ''} ${item.url || ''}`.toLowerCase().includes(query))
            : allLinks;

        if (!allLinks.length && !showP2hCard) {
            container.innerHTML = `
                <div class="py-12 px-5 text-center space-y-2 bg-white rounded-2xl border border-gray-200 shadow-2xs">
                    <div class="w-11 h-11 rounded-2xl bg-teal-50 text-teal-600 flex items-center justify-center mx-auto">
                        <i class="fa-solid fa-link text-base"></i>
                    </div>
                    <p class="text-xs font-bold text-gray-700">Belum ada menu tautan tersedia</p>
                    <p class="text-[10.5px] text-gray-400">Admin dapat menambahkan daftar link tautan melalui Master Data.</p>
                </div>
            `;
            return;
        }

        if (!filtered.length && !showP2hCard) {
            container.innerHTML = `
                <div class="py-12 px-5 text-center space-y-2 bg-white rounded-2xl border border-gray-200 shadow-2xs">
                    <div class="w-10 h-10 rounded-full bg-gray-100 text-gray-400 flex items-center justify-center mx-auto">
                        <i class="fa-solid fa-magnifying-glass text-sm"></i>
                    </div>
                    <p class="text-xs font-bold text-gray-700">Tidak ada tautan yang cocok untuk "${escapeHtml(rawQuery)}"</p>
                    <p class="text-[10px] text-gray-400">Coba kata kunci lain atau hapus teks pencarian.</p>
                </div>
            `;
            return;
        }

        const cardsHtml = filtered.map(item => {
            const meta = (typeof resolveQuickLinkIconMeta === 'function')
                ? resolveQuickLinkIconMeta(item.title)
                : { icon: 'fa-arrow-up-right-from-square', bg: 'bg-teal-50', text: 'text-teal-600', border: 'border-teal-200/80' };
            const idSafe = escapeJsString(item.id);
            return `
                <button type="button" onclick="openQuickMenuLinkUrl('${idSafe}', true)"
                    class="w-full flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-white hover:bg-teal-50/60 active:scale-[0.99] border border-gray-200 hover:border-teal-300 text-left transition-all shadow-2xs">
                    <div class="flex items-center gap-3 min-w-0 flex-1">
                        <span class="w-10 h-10 rounded-xl ${meta.bg} ${meta.text} border ${meta.border} flex items-center justify-center shrink-0">
                            <i class="fa-solid ${meta.icon} text-sm"></i>
                        </span>
                        <div class="min-w-0 flex-1">
                            <p class="text-xs font-bold text-gray-800 truncate">${escapeHtml(item.title)}</p>
                            ${item.note ? `<p class="text-[10px] text-gray-500 truncate mt-0.5">${escapeHtml(item.note)}</p>` : ''}
                        </div>
                    </div>
                    <span class="w-7 h-7 rounded-lg bg-gray-50 text-gray-400 flex items-center justify-center shrink-0">
                        <i class="fa-solid fa-arrow-up-right-from-square text-[10px]"></i>
                    </span>
                </button>
            `;
        }).join('');

        const totalMenuCount = filtered.length + (showP2hCard ? 1 : 0);
        container.innerHTML = `
            <div class="space-y-2.5">
                <div class="flex items-center justify-between px-0.5">
                    <p class="text-[10px] font-bold uppercase tracking-wider text-gray-400">Menu &amp; Tautan (${totalMenuCount})</p>
                </div>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    ${p2hCardHtml}
                    ${cardsHtml}
                </div>
            </div>
        `;
        return;
    }

    const catalog = getSearchableMenuCatalog(role);
    lastGlobalSearchMenuActions = [];

    // Jika belum mengetik -> tampilkan pintasan cepat menu & panduan pencarian
    if (!query) {
        const quickMenu = catalog.slice(0, 12);
        const quickChipsHtml = quickMenu.map(item => {
            const idx = lastGlobalSearchMenuActions.push(item.action) - 1;
            return `
                <button type="button" onclick="triggerGlobalSearchMenuAction(${idx})"
                    class="flex items-center gap-2.5 p-2.5 rounded-xl bg-white hover:bg-teal-50/70 border border-gray-200 hover:border-teal-300 text-left transition-all shadow-2xs">
                    <span class="w-8 h-8 rounded-xl bg-teal-50 text-teal-600 flex items-center justify-center shrink-0">
                        <i class="fa-solid ${item.icon} text-xs"></i>
                    </span>
                    <div class="min-w-0">
                        <p class="text-[11px] font-bold text-gray-800 truncate">${escapeHtml(item.title)}</p>
                        <p class="text-[9px] text-gray-400 truncate">${escapeHtml(item.parent)}</p>
                    </div>
                </button>
            `;
        }).join('');

        container.innerHTML = `
            <div class="space-y-3">
                <div class="p-3 rounded-xl bg-teal-50/70 border border-teal-200/80 flex items-start gap-2.5">
                    <i class="fa-solid fa-lightbulb text-teal-600 mt-0.5 text-xs shrink-0"></i>
                    <p class="text-[10.5px] text-teal-900 leading-relaxed">
                        Ketik <strong>nama menu / sub-menu</strong> (mis. <em>ATR</em>, <em>Lifting</em>, <em>Roster Daily</em>, <em>HM</em>) atau ketik <strong>nama / NRP karyawan</strong> untuk langsung melihat data karyawan di masing-masing menu.
                    </p>
                </div>
                <div>
                    <p class="text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-2">Pintasan Menu Cepat</p>
                    <div class="grid grid-cols-2 sm:grid-cols-3 gap-2">
                        ${quickChipsHtml}
                    </div>
                </div>
            </div>
        `;
        return;
    }

    // 1. Cari Menu & Sub-Menu
    const matchedMenus = catalog.filter(item =>
        `${item.title} ${item.parent} ${item.keywords}`.toLowerCase().includes(query)
    );

    // 2. Cari Karyawan di Masing-Masing Menu
    const mpList = (typeof manpowerState !== 'undefined' && Array.isArray(manpowerState)) ? manpowerState : [];
    const matchedEmployees = mpList.filter(mp =>
        typeof matchesManpowerSearchQuery === 'function'
            ? matchesManpowerSearchQuery(mp, rawQuery)
            : `${mp.nrp || ''} ${mp.nama || ''} ${mp.jabatan || ''} ${mp.perusahaan || ''} ${mp.domisili || ''}`.toLowerCase().includes(query)
    ).slice(0, 40);

    if (!matchedMenus.length && !matchedEmployees.length) {
        container.innerHTML = `
            <div class="py-12 px-4 text-center space-y-2 bg-white rounded-xl border border-gray-200">
                <div class="w-10 h-10 rounded-full bg-gray-100 text-gray-400 flex items-center justify-center mx-auto">
                    <i class="fa-solid fa-magnifying-glass text-sm"></i>
                </div>
                <p class="text-xs font-bold text-gray-700">Tidak ada hasil untuk "${escapeHtml(rawQuery)}"</p>
                <p class="text-[10px] text-gray-400">Coba kata kunci menu lain atau masukkan nama / NRP karyawan.</p>
            </div>
        `;
        return;
    }

    let html = '';

    if (matchedMenus.length > 0) {
        const menuCards = matchedMenus.map(item => {
            const idx = lastGlobalSearchMenuActions.push(item.action) - 1;
            return `
                <button type="button" onclick="triggerGlobalSearchMenuAction(${idx})"
                    class="w-full flex items-center justify-between gap-3 p-3 rounded-xl bg-white hover:bg-teal-50/60 border border-gray-200 hover:border-teal-300 text-left transition-all shadow-2xs">
                    <div class="flex items-center gap-3 min-w-0">
                        <span class="w-8 h-8 rounded-xl bg-teal-50 text-teal-600 flex items-center justify-center shrink-0">
                            <i class="fa-solid ${item.icon} text-xs"></i>
                        </span>
                        <div class="min-w-0">
                            <p class="text-xs font-bold text-gray-800 truncate">${escapeHtml(item.title)}</p>
                            <p class="text-[9.5px] text-gray-400 truncate">${escapeHtml(item.parent)}</p>
                        </div>
                    </div>
                    <i class="fa-solid fa-chevron-right text-[10px] text-gray-300 shrink-0"></i>
                </button>
            `;
        }).join('');

        html += `
            <div class="space-y-2">
                <div class="flex items-center justify-between">
                    <p class="text-[10px] font-bold uppercase tracking-wider text-gray-500">Menu &amp; Sub-Menu (${matchedMenus.length})</p>
                </div>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    ${menuCards}
                </div>
            </div>
        `;
    }

    if (matchedEmployees.length > 0) {
        const empCards = matchedEmployees.map(mp => {
            const nrpSafe = escapeJsString(mp.nrp || '');
            const rosterRow = (typeof rosterState !== 'undefined' && Array.isArray(rosterState))
                ? rosterState.find(r => String(r.nrp || '').trim().toLowerCase() === String(mp.nrp || '').trim().toLowerCase())
                : null;
            const punishCount = (typeof punishmentHistoryState !== 'undefined' && Array.isArray(punishmentHistoryState))
                ? punishmentHistoryState.filter(p => Number(p.mpId) === Number(mp.id) || String(p.nrp || '').trim().toLowerCase() === String(mp.nrp || '').trim().toLowerCase()).length
                : 0;
            const empRoleLower = String(mp.jabatan || '').trim().toLowerCase();
            const isGlEmp = empRoleLower.includes('group leader') || empRoleLower === 'gl' || empRoleLower.startsWith('gl ') || empRoleLower.includes('pengawas') || empRoleLower.includes('section') || /\bsec\.?\s*head\b/.test(empRoleLower);
            const outTag = (typeof isPersonOutOfRoster === 'function' && isPersonOutOfRoster(mp))
                ? ' <span class="text-red-600 font-bold">(out)</span>'
                : '';

            const menuPills = [];
            if (role !== 'karyawan') {
                menuPills.push(`
                    <button type="button" onclick="openManpowerDetailModal(${Number(mp.id)})"
                        class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-teal-50 hover:bg-teal-600 text-teal-700 hover:text-white border border-teal-200 text-[10px] font-semibold transition-colors">
                        <i class="fa-solid fa-id-card text-[9px]"></i>
                        <span>Detail Manpower</span>
                    </button>
                    <button type="button" onclick="jumpSearchToManpower('${nrpSafe}')"
                        class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-gray-100 text-gray-700 border border-gray-200 text-[10px] font-semibold transition-colors">
                        <i class="fa-solid fa-id-card-clip text-teal-600 text-[9px]"></i>
                        <span>Data Manpower</span>
                    </button>
                    <button type="button" onclick="jumpSearchToAtr('${nrpSafe}', 'monitoring')"
                        class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-gray-100 text-gray-700 border border-gray-200 text-[10px] font-semibold transition-colors">
                        <i class="fa-solid fa-clipboard-check text-emerald-600 text-[9px]"></i>
                        <span>Data ATR</span>
                    </button>
                    <button type="button" onclick="jumpSearchToAtr('${nrpSafe}', 'monthly')"
                        class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-gray-100 text-gray-700 border border-gray-200 text-[10px] font-semibold transition-colors">
                        <i class="fa-solid fa-calendar-days text-indigo-600 text-[9px]"></i>
                        <span>ATR Monthly</span>
                    </button>
                    <button type="button" onclick="jumpSearchToAbsensi('${nrpSafe}')"
                        class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-gray-100 text-gray-700 border border-gray-200 text-[10px] font-semibold transition-colors">
                        <i class="fa-solid fa-user-clock text-sky-600 text-[9px]"></i>
                        <span>Absensi</span>
                    </button>
                `);
            }

            if (rosterRow) {
                const unitNote = rosterRow.unit && rosterRow.unit !== '-' ? ` · ${rosterRow.unit}` : '';
                menuPills.push(`
                    <button type="button" onclick="jumpSearchToRosterAll('${nrpSafe}')"
                        class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-gray-100 text-gray-700 border border-gray-200 text-[10px] font-semibold transition-colors">
                        <i class="fa-solid fa-table-cells text-teal-600 text-[9px]"></i>
                        <span>Roster ALL${escapeHtml(unitNote)}</span>
                    </button>
                    <button type="button" onclick="jumpSearchToRosterPersonal(${Number(mp.id)})"
                        class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-gray-100 text-gray-700 border border-gray-200 text-[10px] font-semibold transition-colors">
                        <i class="fa-solid fa-calendar-day text-emerald-600 text-[9px]"></i>
                        <span>Roster Personal</span>
                    </button>
                `);
            }

            if (role !== 'karyawan' && isGlEmp) {
                menuPills.push(`
                    <button type="button" onclick="navigateTo('dashboard', 'kpi-pengawas')"
                        class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-[10px] font-semibold transition-colors">
                        <i class="fa-solid fa-chart-line text-[9px]"></i>
                        <span>KPI Pengawas</span>
                    </button>
                `);
            }

            if (role !== 'karyawan' && punishCount > 0) {
                menuPills.push(`
                    <button type="button" onclick="jumpSearchToAtr('${nrpSafe}', 'punishment')"
                        class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-[10px] font-semibold transition-colors">
                        <i class="fa-solid fa-gavel text-[9px]"></i>
                        <span>Punishment (${punishCount})</span>
                    </button>
                `);
            }

            if (role === 'admin') {
                menuPills.push(`
                    <button type="button" onclick="navigateTo('master', 'manpower')"
                        class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-gray-50 hover:bg-gray-100 text-gray-600 border border-gray-200 text-[10px] font-semibold transition-colors">
                        <i class="fa-solid fa-database text-[9px]"></i>
                        <span>Master Data</span>
                    </button>
                `);
            }

            return `
                <div class="p-3.5 rounded-xl bg-white border border-gray-200 shadow-2xs space-y-2.5">
                    <div class="flex items-start justify-between gap-2">
                        <div class="flex items-center gap-2.5 min-w-0">
                            <div class="w-9 h-9 rounded-full bg-teal-600 text-white font-bold text-xs flex items-center justify-center shrink-0">
                                ${escapeHtml(typeof buildInitialsFromName === 'function' ? buildInitialsFromName(mp.nama) : String(mp.nama || 'SE').slice(0, 2).toUpperCase())}
                            </div>
                            <div class="min-w-0">
                                <p class="text-xs font-bold text-gray-900 truncate">${escapeHtml(mp.nama)}${outTag}</p>
                                <p class="text-[10px] text-gray-500 truncate">
                                    <span class="font-mono text-teal-700 font-semibold">${escapeHtml(mp.nrp)}</span>
                                    · ${escapeHtml(mp.jabatan || '-')} · ${escapeHtml(mp.perusahaan || '-')}
                                </p>
                            </div>
                        </div>
                        ${rosterRow ? `<span class="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[9px] font-bold shrink-0">Di Roster</span>` : ''}
                    </div>
                    <div>
                        <p class="text-[9px] font-semibold uppercase tracking-wider text-gray-400 mb-1.5">Buka di Menu:</p>
                        <div class="flex flex-wrap gap-1.5">
                            ${menuPills.join('')}
                        </div>
                    </div>
                </div>
            `;
        }).join('');

        html += `
            <div class="space-y-2">
                <p class="text-[10px] font-bold uppercase tracking-wider text-gray-500">Karyawan Ditemukan (${matchedEmployees.length})</p>
                <div class="space-y-2">
                    ${empCards}
                </div>
            </div>
        `;
    }

    container.innerHTML = `<div class="space-y-4">${html}</div>`;
}

/* =====================================================================
 * 4. HALAMAN PROFIL (AKUN + MENU SISA BER-DROPDOWN UNTUK ADMIN/GL/SECTION)
 * ===================================================================== */

function toggleProfilMenuDropdown(menuKey) {
    const nextOpen = !profilMenuOpenState[menuKey];
    if (nextOpen) {
        Object.keys(profilMenuOpenState).forEach((otherKey) => {
            if (otherKey === menuKey || !profilMenuOpenState[otherKey]) return;
            profilMenuOpenState[otherKey] = false;
            const otherSub = document.getElementById(`profil-submenu-${otherKey}`);
            const otherChev = document.getElementById(`profil-chevron-${otherKey}`);
            if (otherSub) otherSub.classList.add('hidden');
            if (otherChev) otherChev.classList.remove('rotate-90');
        });
    }
    profilMenuOpenState[menuKey] = nextOpen;
    const subEl = document.getElementById(`profil-submenu-${menuKey}`);
    const chevEl = document.getElementById(`profil-chevron-${menuKey}`);
    if (subEl) subEl.classList.toggle('hidden', !nextOpen);
    if (chevEl) chevEl.classList.toggle('rotate-90', nextOpen);
}

function getProfilOverflowMenuGroups(role = getNormalizedAccessRole()) {
    if (role === 'karyawan') return [];

    const groups = [
        {
            key: 'manpower',
            title: 'Data Manpower',
            icon: 'fa-id-card-clip',
            iconBg: 'bg-teal-50 text-teal-600',
            subMenus: getSectionSubMenusForRole('manpower', role)
        },
        {
            key: 'performa',
            title: 'Performa Manpower',
            icon: 'fa-chart-line',
            iconBg: 'bg-emerald-50 text-emerald-600',
            subMenus: getSectionSubMenusForRole('performa', role)
        },
        {
            key: 'utilitas',
            title: 'Utilitas & Operasi Unit',
            icon: 'fa-gears',
            iconBg: 'bg-sky-50 text-sky-600',
            subMenus: getSectionSubMenusForRole('utilitas', role)
        },
        {
            key: 'operasional',
            title: 'Operasional SE',
            icon: 'fa-truck-fast',
            iconBg: 'bg-amber-50 text-amber-600',
            subMenus: getSectionSubMenusForRole('operasional', role)
        }
    ];

    if (role === 'admin') {
        groups.push({
            key: 'form-se',
            title: 'Form SE',
            icon: 'fa-file-signature',
            iconBg: 'bg-teal-50 text-teal-600',
            subMenus: []
        });
        groups.push({
            key: 'master',
            title: 'Master Data',
            icon: 'fa-database',
            iconBg: 'bg-purple-50 text-purple-600',
            subMenus: getSectionSubMenusForRole('master', role)
        });
    }

    return groups;
}

/* =====================================================================
 * 4A. PENYIMPANAN FOTO PROFIL LOKAL PERMANEN (KHUSUS PERANGKAT KARYAWAN)
 *     - Dual-layer: localStorage (instan) + IndexedDB (tahan lama)
 *     - Tidak di-upload ke server; tetap ada sampai diganti / uninstall app
 * ===================================================================== */

const PANTAU_PROFILE_PHOTO_LS_KEY = 'pantau_se_profile_photos_v1';
const PANTAU_PROFILE_PHOTO_IDB_NAME = 'PantauSE_ProfilePhotoDB';
const PANTAU_PROFILE_PHOTO_IDB_STORE = 'photos';
const _pantauProfilePhotoMemCache = new Map();

function getProfilePhotoStorageKey(actor = null) {
    const a = actor || (typeof getCurrentRosterActor === 'function' ? getCurrentRosterActor() : null);
    const session = typeof getPantauAuthSession === 'function' ? getPantauAuthSession() : null;
    const nrp = String(a?.nrp || session?.nrp || '').trim().toLowerCase();
    if (nrp && nrp !== 'admin') return `nrp:${nrp}`;
    const pKey = String(session?.profileKey || a?.profileKey || 'admin').trim().toLowerCase();
    return `key:${pKey || 'admin'}`;
}

function readLocalProfilePhotoMap() {
    try {
        const raw = localStorage.getItem(PANTAU_PROFILE_PHOTO_LS_KEY);
        const parsed = raw ? JSON.parse(raw) : {};
        return (parsed && typeof parsed === 'object') ? parsed : {};
    } catch (_) {
        return {};
    }
}

function readLocalProfilePhotoSync(storageKey) {
    if (!storageKey) return '';
    if (_pantauProfilePhotoMemCache.has(storageKey)) {
        return _pantauProfilePhotoMemCache.get(storageKey) || '';
    }
    const map = readLocalProfilePhotoMap();
    const val = typeof map[storageKey] === 'string' ? map[storageKey] : '';
    if (val) _pantauProfilePhotoMemCache.set(storageKey, val);
    return val;
}

function writeLocalProfilePhotoLS(storageKey, dataUrl) {
    try {
        const map = readLocalProfilePhotoMap();
        if (dataUrl) map[storageKey] = dataUrl;
        else delete map[storageKey];
        localStorage.setItem(PANTAU_PROFILE_PHOTO_LS_KEY, JSON.stringify(map));
    } catch (_) {
        /* fallback tetap tersimpan di IndexedDB */
    }
}

function openProfilePhotoIdb() {
    return new Promise((resolve, reject) => {
        if (typeof indexedDB === 'undefined') {
            reject(new Error('IndexedDB tidak tersedia'));
            return;
        }
        const req = indexedDB.open(PANTAU_PROFILE_PHOTO_IDB_NAME, 1);
        req.onupgradeneeded = (e) => {
            const db = e.target.result;
            if (!db.objectStoreNames.contains(PANTAU_PROFILE_PHOTO_IDB_STORE)) {
                db.createObjectStore(PANTAU_PROFILE_PHOTO_IDB_STORE);
            }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error || new Error('Gagal membuka IndexedDB foto profil'));
    });
}

async function readLocalProfilePhotoFromIdb(storageKey) {
    if (!storageKey) return '';
    try {
        const db = await openProfilePhotoIdb();
        return await new Promise((resolve) => {
            const tx = db.transaction(PANTAU_PROFILE_PHOTO_IDB_STORE, 'readonly');
            const req = tx.objectStore(PANTAU_PROFILE_PHOTO_IDB_STORE).get(storageKey);
            req.onsuccess = () => resolve(typeof req.result === 'string' ? req.result : '');
            req.onerror = () => resolve('');
        });
    } catch (_) {
        return '';
    }
}

async function saveLocalProfilePhoto(storageKey, dataUrl) {
    if (!storageKey) return;
    _pantauProfilePhotoMemCache.set(storageKey, dataUrl || '');
    writeLocalProfilePhotoLS(storageKey, dataUrl);
    try {
        const db = await openProfilePhotoIdb();
        await new Promise((resolve) => {
            const tx = db.transaction(PANTAU_PROFILE_PHOTO_IDB_STORE, 'readwrite');
            const store = tx.objectStore(PANTAU_PROFILE_PHOTO_IDB_STORE);
            if (dataUrl) store.put(dataUrl, storageKey);
            else store.delete(storageKey);
            tx.oncomplete = () => resolve();
            tx.onerror = () => resolve();
        });
    } catch (_) {
        /* localStorage tetap menyimpan salinan */
    }
    try {
        if (navigator.storage && typeof navigator.storage.persist === 'function') {
            navigator.storage.persist().catch(() => { });
        }
    } catch (_) { /* ignore */ }
}

function compressProfileImageFile(file, maxSize = 360, quality = 0.84) {
    return new Promise((resolve, reject) => {
        if (!file || !file.type || !file.type.startsWith('image/')) {
            reject(new Error('File harus berupa gambar (JPG, PNG, atau WEBP).'));
            return;
        }
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
        reader.onload = () => {
            const img = new Image();
            img.onerror = () => reject(new Error('Format gambar tidak dapat diproses.'));
            img.onload = () => {
                try {
                    const side = Math.min(img.width, img.height);
                    const sx = Math.max(0, (img.width - side) / 2);
                    const sy = Math.max(0, (img.height - side) / 2);
                    const outSize = Math.min(maxSize, side || maxSize);
                    const canvas = document.createElement('canvas');
                    canvas.width = outSize;
                    canvas.height = outSize;
                    const ctx = canvas.getContext('2d');
                    ctx.imageSmoothingEnabled = true;
                    ctx.imageSmoothingQuality = 'high';
                    ctx.drawImage(img, sx, sy, side, side, 0, 0, outSize, outSize);
                    const dataUrl = canvas.toDataURL('image/jpeg', quality);
                    resolve(dataUrl);
                } catch (err) {
                    reject(err);
                }
            };
            img.src = reader.result;
        };
        reader.readAsDataURL(file);
    });
}

function syncSidebarUserAvatarPhoto() {
    const sideAvatar = document.getElementById('sidebar-user-avatar');
    if (!sideAvatar) return;
    const session = typeof getPantauAuthSession === 'function' ? getPantauAuthSession() : null;
    const storageKey = getProfilePhotoStorageKey();
    const applyPhoto = (photoUrl) => {
        if (photoUrl) {
            sideAvatar.innerHTML = `<img src="${photoUrl}" alt="Foto Profil" class="w-full h-full object-cover rounded-full">`;
            sideAvatar.classList.add('overflow-hidden', 'p-0');
        } else {
            const initials = session?.avatar || (typeof buildInitialsFromName === 'function' ? buildInitialsFromName(session?.nama || 'SE') : 'SE');
            sideAvatar.textContent = initials;
            sideAvatar.classList.remove('overflow-hidden', 'p-0');
        }
    };
    const syncPhoto = readLocalProfilePhotoSync(storageKey);
    applyPhoto(syncPhoto);
    if (!syncPhoto) {
        readLocalProfilePhotoFromIdb(storageKey).then((idbPhoto) => {
            if (idbPhoto) {
                _pantauProfilePhotoMemCache.set(storageKey, idbPhoto);
                writeLocalProfilePhotoLS(storageKey, idbPhoto);
                applyPhoto(idbPhoto);
            }
        });
    }
}

function getActiveProfileDataContext() {
    const actor = (typeof getCurrentRosterActor === 'function')
        ? getCurrentRosterActor()
        : { type: 'karyawan', nrp: '', nama: 'Pengguna', jabatan: '' };
    const session = typeof getPantauAuthSession === 'function' ? getPantauAuthSession() : null;
    const nrpRaw = String(actor.nrp || session?.nrp || '').trim();
    const matchedMp = (typeof manpowerState !== 'undefined' && Array.isArray(manpowerState) && nrpRaw && nrpRaw.toUpperCase() !== 'ADMIN')
        ? manpowerState.find(m => String(m.nrp || '').trim().toLowerCase() === nrpRaw.toLowerCase())
        : null;

    const isMpAccount = Boolean(matchedMp) || Boolean(nrpRaw && nrpRaw.toUpperCase() !== 'ADMIN');
    const nama = String(matchedMp?.nama || actor.nama || session?.nama || 'Pengguna').trim();
    const jabatan = String(matchedMp?.jabatan || actor.jabatan || session?.jabatan || '').trim();
    const perusahaan = String(matchedMp?.perusahaan || session?.perusahaan || '').trim();
    const domisili = String(matchedMp?.domisili || session?.domisili || '').trim();
    const kontak = String(matchedMp?.kontak || session?.kontak || '').trim();
    const email = String(matchedMp?.email || session?.email || '').trim();
    const storageKey = getProfilePhotoStorageKey(actor);

    return {
        actor,
        session,
        matchedMp,
        isMpAccount,
        nrp: nrpRaw,
        nama,
        jabatan,
        perusahaan,
        domisili,
        kontak,
        email,
        storageKey
    };
}

function triggerProfilPhotoPicker() {
    const input = document.getElementById('profil-photo-file-input');
    if (!input) return;
    input.value = '';
    input.click();
}

function updateProfilModalPhotoPreview(photoUrl) {
    const prevEl = document.getElementById('profil-modal-avatar-preview');
    const removeBtn = document.getElementById('btn-profil-remove-photo');
    if (prevEl) {
        if (photoUrl) {
            prevEl.innerHTML = `<img src="${photoUrl}" alt="Foto Profil" class="w-full h-full object-cover rounded-full">`;
        } else {
            prevEl.innerHTML = `<i class="fa-solid fa-user-tie text-2xl"></i>`;
        }
    }
    if (removeBtn) {
        removeBtn.classList.toggle('hidden', !photoUrl);
    }
}

async function handleProfilPhotoSelected(event) {
    const file = event?.target?.files?.[0];
    if (!file) return;
    try {
        const compressedDataUrl = await compressProfileImageFile(file, 360, 0.85);
        const ctx = getActiveProfileDataContext();
        await saveLocalProfilePhoto(ctx.storageKey, compressedDataUrl);
        updateProfilModalPhotoPreview(compressedDataUrl);
        syncSidebarUserAvatarPhoto();
        if (currentSection === 'profil') renderProfilSection();
        if (typeof showToast === 'function') {
            showToast('Foto profil berhasil diperbarui & disimpan di cache lokal perangkat.', 'success');
        }
    } catch (err) {
        console.error('Gagal memproses foto profil:', err);
        if (typeof showToast === 'function') {
            showToast(err?.message || 'Gagal memproses foto profil. Coba pilih gambar lain.', 'error');
        }
    } finally {
        if (event?.target) event.target.value = '';
    }
}

async function handleRemoveProfilPhoto() {
    const performRemove = async () => {
        const ctx = getActiveProfileDataContext();
        await saveLocalProfilePhoto(ctx.storageKey, '');
        updateProfilModalPhotoPreview('');
        syncSidebarUserAvatarPhoto();
        if (currentSection === 'profil') renderProfilSection();
        if (typeof showToast === 'function') {
            showToast('Foto profil lokal dihapus.', 'info');
        }
    };
    if (typeof openConfirmDeleteModal === 'function') {
        openConfirmDeleteModal({
            title: 'Hapus Foto Profil?',
            message: 'Apakah Anda yakin ingin menghapus foto profil lokal Anda?',
            confirmText: 'Ya, Hapus',
            confirmIcon: 'fa-trash-can',
            onConfirm: performRemove
        });
    } else if (window.confirm('Apakah Anda yakin ingin menghapus foto profil lokal Anda?')) {
        await performRemove();
    }
}

function setProfilEditError(msg = '') {
    const box = document.getElementById('profil-edit-error-box');
    const txt = document.getElementById('profil-edit-error-text');
    if (!box || !txt) return;
    if (msg) {
        txt.textContent = msg;
        box.classList.remove('hidden');
    } else {
        txt.textContent = '';
        box.classList.add('hidden');
    }
}

function openProfilEditContactModal() {
    const modal = document.getElementById('modal-profil-edit-contact');
    if (!modal) return;
    const ctx = getActiveProfileDataContext();
    setProfilEditError('');

    const nameEl = document.getElementById('profil-edit-readonly-name');
    const metaEl = document.getElementById('profil-edit-readonly-meta');
    const kontakInp = document.getElementById('profil-edit-kontak');
    const emailInp = document.getElementById('profil-edit-email');
    const fieldsWrap = document.getElementById('profil-edit-contact-fields');
    const saveBtn = document.getElementById('btn-save-profil-contact');

    if (nameEl) nameEl.textContent = ctx.nama || 'Pengguna';
    const metaParts = [];
    if (ctx.nrp && ctx.nrp.toUpperCase() !== 'ADMIN') metaParts.push(`NRP: ${ctx.nrp}`);
    if (ctx.jabatan) metaParts.push(ctx.jabatan);
    if (ctx.perusahaan) metaParts.push(ctx.perusahaan);
    if (ctx.domisili) metaParts.push(ctx.domisili);
    if (metaEl) metaEl.textContent = metaParts.join(' • ') || 'Support Equipment';

    if (kontakInp) kontakInp.value = ctx.kontak || '';
    if (emailInp) emailInp.value = ctx.email || '';

    // Untuk akun Admin bawaan tanpa record MP, tetap tampilkan edit foto & kontak lokal; untuk MP simpan juga ke Supabase
    if (fieldsWrap) fieldsWrap.classList.remove('hidden');
    if (saveBtn) saveBtn.disabled = false;

    const currentPhoto = readLocalProfilePhotoSync(ctx.storageKey);
    updateProfilModalPhotoPreview(currentPhoto);
    if (!currentPhoto) {
        readLocalProfilePhotoFromIdb(ctx.storageKey).then((idbPhoto) => {
            if (idbPhoto) {
                _pantauProfilePhotoMemCache.set(ctx.storageKey, idbPhoto);
                writeLocalProfilePhotoLS(ctx.storageKey, idbPhoto);
                updateProfilModalPhotoPreview(idbPhoto);
            }
        });
    }

    modal.classList.remove('hidden');
    modal.classList.add('flex');
}

function closeProfilEditContactModal() {
    const modal = document.getElementById('modal-profil-edit-contact');
    if (!modal) return;
    modal.classList.add('hidden');
    modal.classList.remove('flex');
    setProfilEditError('');
}

async function handleSaveProfilContact(event) {
    if (event) event.preventDefault();
    setProfilEditError('');

    const kontakRaw = String(document.getElementById('profil-edit-kontak')?.value || '').trim();
    const emailRaw = String(document.getElementById('profil-edit-email')?.value || '').trim();

    if (kontakRaw && !/^[0-9+\-\s()]{6,20}$/.test(kontakRaw)) {
        setProfilEditError('Format No HP tidak valid. Gunakan angka (contoh: 085828006588).');
        return;
    }
    if (emailRaw && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailRaw)) {
        setProfilEditError('Format email tidak valid. Contoh: nama@perusahaan.com');
        return;
    }

    const saveBtn = document.getElementById('btn-save-profil-contact');
    const saveLbl = document.getElementById('btn-save-profil-contact-label');
    if (saveBtn) saveBtn.disabled = true;
    if (saveLbl) saveLbl.innerHTML = '<i class="fa-solid fa-circle-notch fa-spin mr-1"></i>Menyimpan...';

    try {
        const ctx = getActiveProfileDataContext();

        // 1. Update di state manpowerState bila akun terdaftar sebagai MP
        if (ctx.matchedMp) {
            ctx.matchedMp.kontak = kontakRaw;
            ctx.matchedMp.email = emailRaw;
        }

        // 2. Update sesi login permanen (localStorage + IndexedDB)
        if (ctx.session) {
            ctx.session.kontak = kontakRaw;
            ctx.session.email = emailRaw;
            if (typeof persistAuthSession === 'function') {
                await persistAuthSession(ctx.session);
            }
        }

        // 3. Sinkronkan HANYA kolom kontak & email ke Supabase untuk akun MP
        if (ctx.isMpAccount && ctx.nrp && typeof isSupabaseConfigured === 'function' && isSupabaseConfigured() && typeof getPantauSeConfig === 'function') {
            try {
                const cfg = getPantauSeConfig();
                const res = await fetch(`${cfg.SUPABASE_URL}/rest/v1/manpower?nrp=eq.${encodeURIComponent(ctx.nrp)}`, {
                    method: 'PATCH',
                    headers: {
                        apikey: cfg.SUPABASE_ANON_KEY,
                        Authorization: `Bearer ${cfg.SUPABASE_ANON_KEY}`,
                        'Content-Type': 'application/json',
                        Prefer: 'return=minimal'
                    },
                    body: JSON.stringify({
                        kontak: kontakRaw,
                        email: emailRaw,
                        updated_at: new Date().toISOString()
                    })
                });
                if (!res.ok) {
                    console.warn('PATCH kontak/email ke Supabase merespons:', res.status);
                }
            } catch (err) {
                console.warn('Update kontak/email ke Supabase gagal (tersimpan lokal):', err);
            }
        }

        // 4. Perbarui cache lokal & tampilan terkait
        try {
            if (typeof persistLocalCacheNow === 'function') persistLocalCacheNow();
            if (typeof renderManpowerTable === 'function') renderManpowerTable();
            if (typeof renderMasterDataSection === 'function') renderMasterDataSection();
        } catch (_) { /* ignore */ }

        renderProfilSection();
        closeProfilEditContactModal();

        if (typeof showToast === 'function') {
            showToast('No HP & Email berhasil diperbarui.', 'success');
        }
    } finally {
        if (saveBtn) saveBtn.disabled = false;
        if (saveLbl) saveLbl.textContent = 'Simpan Perubahan';
    }
}

function toggleProfilHeroMenu(event) {
    if (event) event.stopPropagation();
    const menu = document.getElementById('profil-hero-action-menu');
    const btn = document.getElementById('btn-profil-hero-menu');
    if (!menu) return;
    const willOpen = menu.classList.contains('hidden');
    menu.classList.toggle('hidden', !willOpen);
    if (btn) btn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
}

function closeProfilHeroMenu() {
    const menu = document.getElementById('profil-hero-action-menu');
    const btn = document.getElementById('btn-profil-hero-menu');
    if (menu) menu.classList.add('hidden');
    if (btn) btn.setAttribute('aria-expanded', 'false');
}

document.addEventListener('click', (e) => {
    const menu = document.getElementById('profil-hero-action-menu');
    if (!menu || menu.classList.contains('hidden')) return;
    if (!e.target.closest('#profil-hero-action-menu') && !e.target.closest('#btn-profil-hero-menu')) {
        closeProfilHeroMenu();
    }
});

function renderProfilSection() {
    const host = document.getElementById('profil-content-host');
    if (!host) return;

    const ctx = getActiveProfileDataContext();
    const role = getNormalizedAccessRole();
    const roleMeta = getAccessRoleMeta(role);
    const matchedMp = ctx.matchedMp;

    const savedPhoto = readLocalProfilePhotoSync(ctx.storageKey);
    const avatarInnerHtml = savedPhoto
        ? `<img src="${savedPhoto}" alt="Foto Profil" class="w-full h-full object-cover rounded-full">`
        : `<i class="fa-solid fa-user-tie text-[44px] lg:text-[34px] text-zinc-100"></i>`;

    const metaTokens = [ctx.jabatan || roleMeta.label, ctx.perusahaan, ctx.domisili].filter(Boolean);
    const roleMetaLine = metaTokens.join(' • ');
    const nrpLineHtml = (ctx.nrp && ctx.nrp.toUpperCase() !== 'ADMIN')
        ? `<p class="text-[13px] lg:text-[12.5px] font-bold text-zinc-300 mt-0.5 font-mono truncate">${escapeHtml(ctx.nrp)}</p>`
        : '';

    const kontakDisplay = ctx.kontak ? escapeHtml(ctx.kontak) : '<span class="italic text-zinc-400 font-normal">Belum diisi</span>';
    const emailDisplay = ctx.email ? escapeHtml(ctx.email) : '<span class="italic text-zinc-400 font-normal">Belum diisi</span>';

    const contactLinesHtml = (ctx.isMpAccount || ctx.kontak || ctx.email)
        ? `
            <div class="mt-1 space-y-0.5">
                <p class="flex items-center gap-1.5 text-[10.5px] lg:text-[11.5px] font-semibold text-emerald-300 font-mono truncate">
                    <i class="fa-brands fa-whatsapp text-[11.5px] lg:text-[13px] text-emerald-400 shrink-0"></i>
                    <span class="truncate pr-1">${kontakDisplay}</span>
                </p>
                <p class="flex items-center gap-1.5 text-[10px] lg:text-[11px] font-medium text-zinc-200 truncate">
                    <i class="fa-regular fa-envelope text-[10.5px] lg:text-[11px] text-zinc-400 shrink-0"></i>
                    <span class="truncate pr-1">${emailDisplay}</span>
                </p>
            </div>
        `
        : '';

    const isManpowerOnly = role === 'karyawan';
    const heroThemeMenuItemHtml = isManpowerOnly
        ? `
                        <button type="button" onclick="closeProfilHeroMenu(); openPantauThemeModal();"
                            class="w-full px-3.5 py-2.5 text-left text-[13px] lg:text-xs font-semibold text-gray-700 hover:bg-gray-100 flex items-center gap-2.5 transition-colors">
                            <i class="fa-solid fa-palette text-[12px] text-teal-600 w-4 text-center shrink-0"></i>
                            <span>Tema</span>
                        </button>
        `
        : '';

    // 1. Kartu Hero Akun Pengguna (Bersih tanpa role badge + Menu Garis 3 Simetris di pojok kanan atas)
    const heroHtml = `
        <div class="pantau-profil-hero relative rounded-2xl bg-gradient-to-r from-[#141418] via-[#1E2026] to-[#2B2D35] text-white p-4 sm:p-5 shadow-md">
            <!-- Pojok Kanan Atas: Menu Garis 3 Simetris (Edit Profil, [Tema utk Manpower], & Keluar) -->
            <div class="absolute top-3 right-3 z-30">
                <div class="relative">
                    <button type="button" id="btn-profil-hero-menu" onclick="toggleProfilHeroMenu(event)"
                        title="Menu Profil"
                        aria-label="Menu Profil"
                        aria-expanded="false"
                        class="w-9 h-9 lg:w-8 lg:h-8 rounded-xl bg-transparent border-0 shadow-none text-white/90 hover:text-white inline-flex items-center justify-center transition-opacity focus:outline-none">
                        <i class="fa-solid fa-bars text-[18px] lg:text-[15px]"></i>
                    </button>
                    <div id="profil-hero-action-menu"
                        class="hidden absolute right-0 top-full mt-1.5 w-44 rounded-xl bg-white text-gray-800 border border-gray-200/90 shadow-xl py-1.5 z-40">
                        <button type="button" onclick="closeProfilHeroMenu(); openProfilEditContactModal();"
                            class="w-full px-3.5 py-2.5 text-left text-[13px] lg:text-xs font-semibold text-gray-700 hover:bg-gray-100 flex items-center gap-2.5 transition-colors">
                            <i class="fa-solid fa-pen text-[12px] text-teal-600 w-4 text-center shrink-0"></i>
                            <span>Edit Profil</span>
                        </button>
                        ${heroThemeMenuItemHtml}
                        <div class="my-1 border-t border-gray-100"></div>
                        <button type="button" onclick="closeProfilHeroMenu(); confirmPantauLogout();"
                            class="w-full px-3.5 py-2.5 text-left text-[13px] lg:text-xs font-semibold text-red-600 hover:bg-red-50 flex items-center gap-2.5 transition-colors">
                            <i class="fa-solid fa-right-from-bracket text-[12px] w-4 text-center shrink-0"></i>
                            <span>Keluar</span>
                        </button>
                    </div>
                </div>
            </div>

            <!-- Baris Identitas Detail MP (Avatar Bulat Lebih Besar Tanpa Kamera + Nama, NRP, Jabatan•Perusahaan•Domisili, WA, Email) -->
            <div class="flex items-center gap-3.5 sm:gap-4 min-w-0 pr-8">
                <div class="relative w-[108px] h-[108px] sm:w-[114px] sm:h-[114px] lg:w-[88px] lg:h-[88px] rounded-full bg-white/12 border-2 border-white/35 text-zinc-100 flex items-center justify-center shrink-0 shadow-inner">
                    <span id="profil-hero-avatar-media" class="w-full h-full rounded-full overflow-hidden flex items-center justify-center">
                        ${avatarInnerHtml}
                    </span>
                </div>
                <div class="min-w-0 flex-1">
                    <h3 class="text-[17.5px] sm:text-[18.5px] lg:text-[18px] font-extrabold tracking-wide text-white uppercase truncate leading-tight">
                        ${escapeHtml(ctx.nama || 'Pengguna')}
                    </h3>
                    ${nrpLineHtml}
                    <p class="text-[10px] lg:text-[10.5px] font-medium text-zinc-300 uppercase tracking-wide mt-0.5 truncate">
                        ${escapeHtml(roleMetaLine)}
                    </p>
                    ${contactLinesHtml}
                </div>
            </div>
        </div>
    `;

    const activeThemeMeta = typeof getActivePantauThemeMeta === 'function'
        ? getActivePantauThemeMeta()
        : { id: 'porcelain-obsidian', name: 'Porcelain Glossy', swatches: ['#F3F4F6', '#FFFFFF', '#18181B'] };

    const themeItemCardHtml = `
        <div class="rounded-xl bg-white border border-gray-200/90 p-2 shadow-2xs">
            <button type="button" onclick="openPantauThemeModal()"
                class="w-full flex items-center justify-between gap-3 px-3 py-3 lg:px-2.5 lg:py-2 rounded-xl hover:bg-gray-50 transition-colors text-left focus:outline-none">
                <span class="min-w-0">
                    <span class="block text-[14.5px] lg:text-xs font-bold text-gray-800 truncate">Tema</span>
                    <span id="profil-theme-active-name" class="block text-[13px] lg:text-[10px] text-gray-500 truncate mt-0.5">${escapeHtml(activeThemeMeta.name)}</span>
                </span>
                <span class="flex items-center gap-2 shrink-0">
                    <span id="profil-theme-active-dots" class="inline-flex items-center -space-x-1">
                        ${(activeThemeMeta.swatches || []).slice(0, 3).map(c => `<span class="w-4 h-4 lg:w-3.5 lg:h-3.5 rounded-full border border-white shadow-2xs" style="background:${c};"></span>`).join('')}
                    </span>
                    <i class="fa-solid fa-chevron-right text-[13px] lg:text-[10px] text-gray-300 shrink-0"></i>
                </span>
            </button>
        </div>
    `;

    // 2. Daftar Menu (Admin, GL, Section + Tema tepat di bawah Master Data, tanpa caption "Menu Lainnya" / "Tampilan")
    const overflowGroups = getProfilOverflowMenuGroups(role);
    const cardsHtml = overflowGroups.map(grp => {
        const hasSub = grp.subMenus && grp.subMenus.length > 0;
        const isOpen = Boolean(profilMenuOpenState[grp.key]);
        const subHtml = hasSub
            ? `
                <div id="profil-submenu-${grp.key}" class="${isOpen ? '' : 'hidden'} mt-1.5 ml-3 pl-3 border-l-2 border-teal-100 space-y-1 pb-1">
                    ${grp.subMenus.map(sm => {
                const rawBadge = sm.badgeId ? (document.getElementById(sm.badgeId)?.textContent || '').trim() : '';
                const badgeNum = Number(String(rawBadge).replace('+', '')) || 0;
                const smBadgeHtml = (rawBadge && badgeNum > 0)
                    ? `<span class="px-1.5 py-0.5 rounded-full bg-red-500 text-white text-[10px] font-bold leading-none shrink-0">${escapeHtml(rawBadge)}</span>`
                    : '';
                return `
                        <button type="button" onclick="navigateTo('${grp.key}', '${sm.key}')"
                            class="w-full flex items-center justify-between gap-2 px-3 py-2.5 lg:py-2 rounded-xl text-[13.5px] lg:text-xs font-medium text-gray-700 hover:bg-teal-50 hover:text-teal-700 text-left transition-colors">
                            <span class="truncate">${escapeHtml(sm.label)}</span>
                            <span class="inline-flex items-center gap-1.5 shrink-0">${smBadgeHtml}<i class="fa-solid fa-chevron-right text-[12px] lg:text-[9px] text-gray-300 shrink-0"></i></span>
                        </button>
                    `;
            }).join('')}
                </div>
            `
            : '';

        const grpPendingSum = hasSub
            ? grp.subMenus.reduce((acc, sm) => {
                if (sm.key !== 'p2h' || !sm.badgeId) return acc;
                const rawB = (document.getElementById(sm.badgeId)?.textContent || '').trim();
                return acc + (Number(String(rawB).replace('+', '')) || 0);
            }, 0)
            : 0;
        const grpBadgeHtml = grpPendingSum > 0
            ? `<span class="px-1.5 py-0.5 rounded-full bg-red-500 text-white text-[10px] font-bold leading-none shrink-0">${grpPendingSum > 99 ? '99+' : grpPendingSum}</span>`
            : '';

        return `
            <div class="rounded-xl bg-white border border-gray-200/90 p-2 shadow-2xs">
                <button type="button" onclick="${hasSub ? `toggleProfilMenuDropdown('${grp.key}')` : `navigateTo('${grp.key}')`}"
                    class="w-full flex items-center justify-between gap-3 px-3 py-3 lg:px-2.5 lg:py-2 rounded-xl hover:bg-gray-50 transition-colors text-left focus:outline-none">
                    <span class="text-[14.5px] lg:text-xs font-bold text-gray-800 truncate min-w-0">${escapeHtml(grp.title)}</span>
                    <span class="inline-flex items-center gap-2 shrink-0">${grpBadgeHtml}${hasSub ? `<i id="profil-chevron-${grp.key}" class="fa-solid fa-chevron-right text-[14px] lg:text-xs text-gray-400 transition-transform duration-200 shrink-0 ${isOpen ? 'rotate-90' : ''}"></i>` : `<i class="fa-solid fa-chevron-right text-[13px] lg:text-[10px] text-gray-300 shrink-0"></i>`}</span>
                </button>
                ${subHtml}
            </div>
        `;
    }).join('');

    const overflowMenuHtml = isManpowerOnly
        ? ''
        : `
        <div class="space-y-2">
            ${cardsHtml}
            ${themeItemCardHtml}
        </div>
    `;

    // 3. Info Legalitas Pribadi & Pintasan Roster Personal (jika akun terdaftar di Data Manpower)
    let personalCardHtml = '';
    if (matchedMp) {
        const allowedDocs = typeof getAllowedDocsForRole === 'function' ? getAllowedDocsForRole(matchedMp.jabatan) : [];
        const docLabels = {
            PERMIT_BIB: 'Permit BIB',
            PERMIT_TIA: 'Permit TIA',
            MCU: 'Medical Check Up (MCU)',
            LOTOTO: 'LOTOTO',
            SIMPOL: 'SIMPOL',
            SIO: 'SIO',
            KETINGGIAN: 'Sert. Ketinggian'
        };
        const activeDocPhotoKey = String(window.__activeProfilDocPhotoKey || '');
        const docItemsHtml = allowedDocs.map(docKey => {
            const dt = docKey === 'MCU'
                ? (typeof getEffectiveMcuDate === 'function' ? getEffectiveMcuDate(matchedMp) : (matchedMp.docs?.MCU || ''))
                : (matchedMp.docs?.[docKey] || '');
            const ev = typeof evaluateDocumentStatus === 'function' ? evaluateDocumentStatus(docKey, dt) : null;
            const dateDisplay = dt ? (typeof formatDateID === 'function' ? formatDateID(dt) : dt) : 'Belum diisi';
            const statusText = ev ? ev.subText : '-';
            const statusCls = ev ? ev.subColor : 'text-gray-400';
            const docLabel = docLabels[docKey] || docKey;
            const extraWorkflowHtml = buildProfilDocumentWorkflowHtml(matchedMp, docKey, docLabel, dt, ev);
            const isTiaToggleable = docKey === 'PERMIT_TIA' && !dt && !isSrjManpower(matchedMp);
            const tiaSubKey = isTiaToggleable
                ? (typeof normalizePermitSubKey === 'function' ? normalizePermitSubKey(matchedMp.nrp, 'PERMIT_TIA') : `${String(matchedMp.nrp || '').trim().toUpperCase()}::PERMIT_TIA`)
                : '';
            const isTiaOpen = isTiaToggleable && Boolean(window.__profilPermitTiaExpandedMap && window.__profilPermitTiaExpandedMap[tiaSubKey]);
            const docLabelHtml = isTiaToggleable
                ? `<button type="button" onclick="toggleProfilPermitTiaWorkflow('${escapeJsString(tiaSubKey)}')" title="Klik untuk menampilkan / menyembunyikan pengajuan Permit TIA" class="inline-flex items-center gap-1.5 text-[14.5px] lg:text-[11px] font-semibold text-gray-600 hover:text-teal-600 transition-colors cursor-pointer min-w-0 text-left"><span>${escapeHtml(docLabel)}</span><i class="fa-solid fa-chevron-down text-[9px] text-gray-400 transition-transform duration-200 ${isTiaOpen ? 'rotate-180' : ''}"></i></button>`
                : `<span class="text-[14.5px] lg:text-[11px] font-semibold text-gray-600 min-w-0">${escapeHtml(docLabel)}</span>`;
            const mediaObj = matchedMp.media_links && matchedMp.media_links[docKey] ? matchedMp.media_links[docKey] : null;
            const hasPhoto = Boolean(mediaObj && (mediaObj.viewUrl || mediaObj.driveUrl || mediaObj._localPreviewUrl));
            const isPhotoOpen = activeDocPhotoKey === docKey;
            const eyeBtnCls = isPhotoOpen
                ? 'bg-teal-600 border-teal-600 text-white'
                : (hasPhoto
                    ? 'bg-teal-100 border-teal-300 text-teal-800 hover:bg-teal-200'
                    : 'bg-teal-50 hover:bg-teal-100 border-teal-200/90 text-teal-700');
            const accordionBodyHtml = typeof buildDocPhotoAccordionContentHtml === 'function'
                ? buildDocPhotoAccordionContentHtml(matchedMp, docKey, docLabel, dt, 'profil')
                : '';
            return `
                <div class="py-2.5 lg:py-2" data-profil-doc-key="${escapeHtml(docKey)}">
                    <div class="flex items-center justify-between gap-2.5">
                        ${docLabelHtml}
                        <div class="flex items-center gap-2 shrink-0">
                            <div class="text-right">
                                <p class="text-[14.5px] lg:text-[11px] font-bold text-gray-800 font-mono">${escapeHtml(dateDisplay)}</p>
                                ${dt ? `<p class="text-[12px] lg:text-[9px] ${statusCls}">${escapeHtml(statusText)}</p>` : ''}
                            </div>
                            <button type="button" data-profil-doc-eye="${escapeHtml(docKey)}"
                                onclick="toggleProfilDocPhotoAccordion(${Number(matchedMp.id)}, '${escapeHtml(docKey)}')"
                                title="${hasPhoto ? 'Lihat / ganti foto dokumen' : 'Upload foto dokumen'}"
                                class="w-8 h-8 rounded-lg ${eyeBtnCls} border inline-flex items-center justify-center transition-colors shrink-0 cursor-pointer">
                                <i class="fa-regular fa-eye text-[12px]"></i>
                            </button>
                        </div>
                    </div>
                    <div class="doc-photo-accordion-shell ${isPhotoOpen ? 'is-open' : ''}" data-profil-doc-accordion="${escapeHtml(docKey)}">
                        <div class="doc-photo-accordion-inner">
                            ${accordionBodyHtml}
                        </div>
                    </div>
                    ${extraWorkflowHtml}
                </div>
            `;
        }).join('');

        personalCardHtml = `
            <div class="bg-white rounded-2xl border border-gray-200 shadow-2xs p-4 space-y-3">
                <div class="flex items-center justify-between gap-2">
                    <h4 class="text-[14.5px] lg:text-xs font-bold text-gray-800 flex items-center gap-2">
                        <span>Status Dokumen &amp; Legalitas Saya</span>
                    </h4>
                    <button type="button" onclick="jumpSearchToRosterPersonal(${Number(matchedMp.id)})"
                        class="inline-flex items-center gap-1 px-3 py-1.5 lg:px-2.5 lg:py-1 rounded-lg bg-teal-50 hover:bg-teal-600 text-teal-700 hover:text-white border border-teal-200 text-[13px] lg:text-[10px] font-semibold transition-colors shrink-0">
                        <span>Roster Saya</span>
                    </button>
                </div>
                <div class="divide-y divide-gray-100">
                    ${docItemsHtml || '<p class="text-[14px] lg:text-xs text-gray-400 py-2">Belum ada data dokumen.</p>'}
                </div>
            </div>
        `;
    }

    host.innerHTML = `
        <div class="max-w-2xl mx-auto w-full space-y-4">
            ${heroHtml}
            ${overflowMenuHtml}
            ${personalCardHtml}
            <div class="lg:hidden text-center text-[12px] leading-relaxed font-normal text-[#B8B0A4] pt-4 pb-2 select-none tracking-wide">
                <p>&copy; 2026 PANTAU SE</p>
                <p>Developed by Fadillahm.</p>
            </div>
        </div>
    `;

    // Pulihkan foto profil dari IndexedDB jika localStorage belum memuatnya
    if (!savedPhoto) {
        readLocalProfilePhotoFromIdb(ctx.storageKey).then((idbPhoto) => {
            if (!idbPhoto) return;
            _pantauProfilePhotoMemCache.set(ctx.storageKey, idbPhoto);
            writeLocalProfilePhotoLS(ctx.storageKey, idbPhoto);
            const mediaHost = document.getElementById('profil-hero-avatar-media');
            if (mediaHost) {
                mediaHost.innerHTML = `<img src="${idbPhoto}" alt="Foto Profil" class="w-full h-full object-cover rounded-full">`;
            }
            syncSidebarUserAvatarPhoto();
        });
    }
}

function toggleProfilDocPhotoAccordion(mpId, docKey) {
    const nextKey = window.__activeProfilDocPhotoKey === docKey ? null : docKey;
    window.__activeProfilDocPhotoKey = nextKey;

    const host = document.getElementById('profil-content-host') || document.getElementById('profil-host');
    if (!host) return;
    const mp = (typeof manpowerState !== 'undefined' && Array.isArray(manpowerState))
        ? manpowerState.find(m => Number(m.id) === Number(mpId))
        : null;

    host.querySelectorAll('[data-profil-doc-accordion]').forEach(acc => {
        const k = acc.getAttribute('data-profil-doc-accordion');
        acc.classList.toggle('is-open', Boolean(nextKey && k === nextKey));
    });
    host.querySelectorAll('[data-profil-doc-eye]').forEach(btn => {
        const k = btn.getAttribute('data-profil-doc-eye');
        const mediaObj = mp?.media_links && mp.media_links[k] ? mp.media_links[k] : null;
        const hasPhoto = Boolean(mediaObj && (mediaObj.viewUrl || mediaObj.driveUrl || mediaObj._localPreviewUrl));
        const isActive = Boolean(nextKey && k === nextKey);
        btn.className = `w-8 h-8 rounded-lg ${isActive ? 'bg-teal-600 border-teal-600 text-white' : (hasPhoto ? 'bg-teal-100 border-teal-300 text-teal-800 hover:bg-teal-200' : 'bg-teal-50 hover:bg-teal-100 border-teal-200/90 text-teal-700')} border inline-flex items-center justify-center transition-colors shrink-0 cursor-pointer`;
    });
}
window.toggleProfilDocPhotoAccordion = toggleProfilDocPhotoAccordion;

/* =====================================================================
 * 5. MOBILE MINIMALIST TOOLBARS:
 *    - TOMBOL PANAH '>' ANIMASI KELUAR MENU DOWNLOAD/UPLOAD/TAMBAH (ICON-ONLY DI HP)
 *    - LOGO FILTER -> SLIDE DRAWER KANAN KE KIRI UNTUK SEMUA HALAMAN
 * ===================================================================== */

let mobileMinimalToolbarsInitialized = false;
const mobileFilterGroupRegistry = new Map();
let activeMobileFilterDrawerState = null; // { key, title, restores: [{ el, parent, nextSibling }] }
let _mobFilterCloseTimer = 0;

const MOBILE_ACTION_GROUP_SPECS = [
    { key: 'manpower-actions', selectors: ['#section-manpower button[onclick="downloadManpowerExcel()"]', '#section-manpower button[onclick="openManpowerModal()"]'] },
    { key: 'atr-top-actions', selectors: ['#btn-atr-download', '#btn-atr-open-upload'] },
    { key: 'atr-monthly-actions', selectors: ['#atr-view-monthly button[onclick="openPunishmentModal()"]'] },
    { key: 'atr-punishment-actions', selectors: ['#atr-view-punishment button[onclick="openPunishmentModal()"]'] },
    { key: 'absensi-actions', selectors: ['#btn-absensi-download', '#btn-absensi-open-upload'] },
    { key: 'hmua-actions', selectors: ['#btn-hmua-open-upload'] },
    { key: 'rental-actions', selectors: ['#utilitas-tab-rental button[onclick="openRentalModal()"]'] },
    { key: 'crane-actions', selectors: ['#utilitas-tab-crane button[onclick="openCraneScheduleModal()"]'] },
    { key: 'komisioning-actions', selectors: ['#utilitas-tab-komisioning button[onclick="downloadKomisioningExcel()"]', '#utilitas-tab-komisioning button[onclick="openKomisioningModal()"]'] },
    { key: 'ops-ltwt-actions', selectors: ['#operasional-tab-lt-wt button[onclick="exportOpsLtWtExcel()"]', '#operasional-tab-lt-wt button[onclick="openOpsLtWtUploadModal()"]'] },
    { key: 'ops-lifting-actions', selectors: ['#operasional-tab-lifting button[onclick="exportOpsLiftingExcel()"]', '#operasional-tab-lifting button[onclick="openOpsLiftingUploadModal()"]'] },
    { key: 'roster-all-actions', selectors: ['#roster-view-all button[onclick="downloadRosterAllExcel()"]', '#btn-roster-upload', '#btn-roster-add-person', '#btn-toggle-roster-info'] },
    { key: 'roster-daily-actions', mobileToggleHostSelector: '#roster-daily-mob-tools-host', selectors: ['#btn-roster-daily-save-default', '#btn-roster-daily-save-daily', '#roster-view-daily button[onclick="resetRosterDailyTemplate()"]', '#btn-copy-roster-daily'] },
    { key: 'master-mp-actions', selectors: ['#master-tab-manpower button[onclick="openManpowerModal()"]'] },
    { key: 'master-jab-actions', selectors: ['#master-tab-jabatan button[onclick="openMasterItemModal(\'jabatan\')"]'] },
    { key: 'master-comp-actions', selectors: ['#master-tab-perusahaan button[onclick="openMasterItemModal(\'perusahaan\')"]'] },
    { key: 'master-unit-actions', selectors: ['#master-tab-unit button[onclick="openMasterItemModal(\'unit\')"]'] },
    { key: 'master-koderoster-actions', selectors: ['#master-tab-kode-roster button[onclick="downloadMasterKodeRosterExcel()"]', '#master-tab-kode-roster button[onclick="openMasterItemModal(\'kode-roster\')"]'] },
    { key: 'master-kodespi-actions', selectors: ['#master-tab-kode-spi button[onclick="downloadMasterKodeSpiExcel()"]', '#master-tab-kode-spi button[onclick="openMasterItemModal(\'kode-spi\')"]'] },
    { key: 'master-tglmerah-actions', selectors: ['#master-tab-tgl-merah button[onclick="openMasterItemModal(\'tgl-merah\')"]'] }
];

const MOBILE_FILTER_GROUP_SPECS = [
    {
        key: 'beranda-filter',
        title: 'Filter Beranda',
        items: [
            { selector: '#info-category-filter', label: 'Kategori Informasi' },
            { selector: '#info-date-filter', label: 'Tanggal Posting' }
        ]
    },
    {
        key: 'kpi-se-filter',
        title: 'Filter KPI SE',
        items: [
            { selector: '#kpi-se-barmenu', label: 'Menu KPI SE', isBarMenu: true },
            { selector: '#filter-kpi-se-week', label: 'Periode Weekly' },
            { selector: '#sub-kpi-se button[onclick="resetDashboardFilters()"]', label: 'Pintasan Periode', isInlineBtn: true }
        ]
    },
    {
        key: 'kpi-pengawas-filter',
        title: 'Filter KPI Pengawas',
        items: [
            { selector: '#dash-kpi-week-filter', label: 'Periode Week' }
        ]
    },
    {
        key: 'doc-analisis-filter',
        title: 'Filter Dokumen Analisis',
        items: [
            { selector: '#doc-analisis-view-barmenu', label: 'Tampilan', isBarMenu: true },
            { selector: '#doc-analisis-scope-tabs', label: 'Sumber Dokumen', isBarMenu: true },
            { selector: '#doc-analisis-type-filter', label: 'Jenis Dokumen' },
            { selector: '#doc-analisis-priority-filter', label: 'Prioritas' }
        ]
    },
    {
        key: 'atr-monitoring-filter',
        title: 'Filter Monitoring ATR',
        items: [
            { selector: '#atr-bar-menu', label: 'Menu Data ATR', isBarMenu: true },
            { selector: '#atr-role-filter', label: 'Jabatan' },
            { selector: '#atr-monitoring-mode', label: 'Mode Periode' },
            { selector: '#atr-monitoring-week', label: 'Periode Week' },
            { selector: '#atr-monitoring-month', label: 'Bulan' },
            { selector: '#atr-monitoring-year', label: 'Tahun' }
        ]
    },
    {
        key: 'atr-weekly-filter',
        title: 'Filter ATR Weekly',
        items: [
            { selector: '#atr-bar-menu', label: 'Menu Data ATR', isBarMenu: true },
            { selector: '#atr-weekly-month', label: 'Bulan' },
            { selector: '#atr-weekly-year', label: 'Tahun' }
        ]
    },
    {
        key: 'atr-monthly-filter',
        title: 'Filter ATR Monthly',
        items: [
            { selector: '#atr-bar-menu', label: 'Menu Data ATR', isBarMenu: true },
            { selector: '#atr-monthly-year', label: 'Tahun', companionLabelFor: 'atr-monthly-year' },
            { selector: '#atr-monthly-punishment-filter', label: 'Status Pembinaan' }
        ]
    },
    {
        key: 'punishment-filter',
        title: 'Filter Riwayat Punishment',
        items: [
            { selector: '#atr-bar-menu', label: 'Menu Data ATR', isBarMenu: true },
            { selector: '#punishment-filter-category', label: 'Kategori' },
            { selector: '#punishment-filter-level', label: 'Tingkat Punishment' },
            { selector: '#punishment-filter-year', label: 'Tahun' }
        ]
    },
    {
        key: 'absensi-monitoring-filter',
        title: 'Filter Monitoring Absensi',
        items: [
            { selector: '#absensi-bar-menu', label: 'Menu Absensi', isBarMenu: true },
            { selector: '#absensi-monitoring-date', label: 'Tanggal Absensi' },
            { selector: '#absensi-shift-filter', label: 'Shift Kerja' },
            { selector: '#absensi-color-filter', label: 'Status (Hijau / Merah)', isBarMenu: true }
        ]
    },
    {
        key: 'absensi-monthly-filter',
        title: 'Filter Absensi Monthly',
        items: [
            { selector: '#absensi-bar-menu', label: 'Menu Absensi', isBarMenu: true },
            { selector: '#absensi-monthly-month', label: 'Bulan' },
            { selector: '#absensi-monthly-year', label: 'Tahun' }
        ]
    },
    {
        key: 'input-kpi-filter',
        title: 'Filter Input KPI Pengawas',
        items: [
            { selector: '#input-kpi-week-filter', label: 'Periode Week' }
        ]
    },
    {
        key: 'hm-unit-filter',
        title: 'Filter HM Unit',
        items: [
            { selector: '#hmua-bar-menu', label: 'Menu HM & UA', isBarMenu: true },
            { selector: '#hmua-filter-date', label: 'Tanggal Monitoring' },
            { selector: '#hm-unit-shift-filter', label: 'Shift Kerja' },
            { selector: '#hm-unit-category-filter', label: 'Kategori Unit' }
        ]
    },
    {
        key: 'ua-unit-filter',
        title: 'Filter UA Unit',
        items: [
            { selector: '#hmua-bar-menu', label: 'Menu HM & UA', isBarMenu: true },
            { selector: '#ua-unit-filter-date', label: 'Tanggal Monitoring' },
            { selector: '#ua-unit-category-filter', label: 'Kategori Unit' }
        ]
    },
    {
        key: 'ua-weekly-filter',
        title: 'Filter UA Weekly',
        items: [
            { selector: '#hmua-bar-menu', label: 'Menu HM & UA', isBarMenu: true },
            { selector: '#ua-weekly-month', label: 'Bulan' },
            { selector: '#ua-weekly-year', label: 'Tahun' },
            { selector: '#ua-weekly-category-filter', label: 'Kategori Unit' }
        ]
    },
    {
        key: 'ua-mtd-filter',
        title: 'Filter UA MTD',
        items: [
            { selector: '#hmua-bar-menu', label: 'Menu HM & UA', isBarMenu: true },
            { selector: '#ua-mtd-month', label: 'Bulan' },
            { selector: '#ua-mtd-year', label: 'Tahun' },
            { selector: '#ua-mtd-category-filter', label: 'Kategori Unit' }
        ]
    },
    {
        key: 'rental-filter',
        title: 'Filter Rental BIB',
        items: [
            { selector: '#rental-filter-month', label: 'Bulan' },
            { selector: '#rental-filter-year', label: 'Tahun' }
        ]
    },
    {
        key: 'crane-filter',
        title: 'Filter Big Crane',
        items: [
            { selector: '#crane-filter-month', label: 'Bulan' },
            { selector: '#crane-filter-year', label: 'Tahun' }
        ]
    },
    {
        key: 'ops-ltwt-filter',
        title: 'Filter Lubetruck / Watertruck',
        items: [
            { selector: '#ops-mob-switcher-track', label: 'Menu Operasional SE', isBarMenu: true },
            { selector: '#ops-ltwt-filter-week', label: 'Week (Tanggal)' },
            { selector: '#ops-ltwt-filter-job', label: 'Jenis Job' },
            { selector: '#ops-ltwt-filter-shift', label: 'Shift' },
            { selector: '#ops-ltwt-filter-status', label: 'Status' }
        ]
    },
    {
        key: 'ops-lifting-filter',
        title: 'Filter Operasional Lifting',
        items: [
            { selector: '#ops-mob-switcher-track', label: 'Menu Operasional SE', isBarMenu: true },
            { selector: '#ops-lifting-filter-week', label: 'Week (Tanggal)' },
            { selector: '#ops-lifting-filter-kategori', label: 'Kategori' },
            { selector: '#ops-lifting-filter-shift', label: 'Shift' },
            { selector: '#ops-lifting-filter-status', label: 'Status' }
        ]
    },
    {
        key: 'roster-all-filter',
        title: 'Filter Roster ALL',
        items: [
            { selector: '#roster-all-barmenu', label: 'Kategori Jabatan', isBarMenu: true },
            { selector: '#roster-filter-month', label: 'Bulan' },
            { selector: '#roster-filter-year', label: 'Tahun' }
        ]
    },
    {
        key: 'roster-personal-filter',
        title: 'Filter Roster Personal',
        items: [
            { selector: '#roster-personal-person', label: 'Pilih Personil' },
            { selector: '#roster-view-personal .inline-flex.items-center.gap-1.bg-gray-50', label: 'Bulan & Tahun', isPeriodBox: true }
        ]
    },
    {
        key: 'roster-daily-filter',
        title: 'Filter Roster Daily',
        triggerInsideStartSelector: '#roster-daily-mob-tools-host',
        items: [
            { selector: '#roster-daily-barmenu', label: 'Format Settingan', isBarMenu: true },
            { selector: '#roster-daily-date', label: 'Tanggal', wrapParent: true },
            { selector: '#roster-daily-shift', label: 'Shift Kerja', wrapParent: true }
        ]
    },
    {
        key: 'master-mp-filter',
        title: 'Filter Master Manpower',
        items: [
            { selector: '#master-subtab-bar', label: 'Menu Master Data', isBarMenu: true },
            { selector: '#master-mp-role-filter', label: 'Jabatan' },
            { selector: '#master-mp-company-filter', label: 'Perusahaan' }
        ]
    },
    {
        key: 'master-jabatan-filter',
        title: 'Menu & Filter Jabatan',
        triggerInsideEndSelector: '#master-jabatan-search-wrap',
        items: [
            { selector: '#master-subtab-bar', label: 'Menu Master Data', isBarMenu: true }
        ]
    },
    {
        key: 'master-perusahaan-filter',
        title: 'Menu & Filter Perusahaan',
        triggerInsideEndSelector: '#master-perusahaan-search-wrap',
        items: [
            { selector: '#master-subtab-bar', label: 'Menu Master Data', isBarMenu: true }
        ]
    },
    {
        key: 'master-unit-filter',
        title: 'Filter Master Unit',
        items: [
            { selector: '#master-subtab-bar', label: 'Menu Master Data', isBarMenu: true },
            { selector: '#master-unit-cat-filter', label: 'Kategori Unit' }
        ]
    },
    {
        key: 'master-koderoster-filter',
        title: 'Menu & Filter Kode Roster',
        triggerInsideEndSelector: '#master-kode-search-wrap',
        items: [
            { selector: '#master-subtab-bar', label: 'Menu Master Data', isBarMenu: true }
        ]
    },
    {
        key: 'master-kodespi-filter',
        title: 'Menu & Filter Kode SPI',
        triggerInsideEndSelector: '#master-spi-search-wrap',
        items: [
            { selector: '#master-subtab-bar', label: 'Menu Master Data', isBarMenu: true }
        ]
    },
    {
        key: 'master-tglmerah-filter',
        title: 'Menu & Filter Tanggal Merah',
        triggerInsideEndSelector: '#master-tgl-merah-search-wrap',
        items: [
            { selector: '#master-subtab-bar', label: 'Menu Master Data', isBarMenu: true },
            { selector: '#master-tgl-merah-year-filter', label: 'Tahun' }
        ]
    }
];

let activeFloatingActionState = null; // { wrap, tray, toggleBtn }

function positionFloatingActionTray(tray, toggleBtn) {
    if (!tray || !toggleBtn) return;
    const rect = toggleBtn.getBoundingClientRect();
    const vw = window.innerWidth || document.documentElement.clientWidth || 390;
    const vh = window.innerHeight || document.documentElement.clientHeight || 800;

    if (rect.width === 0 || rect.bottom < 40 || rect.top > vh) {
        closeAllMobileActionGroups(null);
        return;
    }

    // Ukur lebar/tinggi tray setelah terpasang di body
    const trayRect = tray.getBoundingClientRect();
    const trayW = trayRect.width || 96;
    const trayH = trayRect.height || 48;

    // Default: rata kanan terhadap tombol titik 3, jatuh tepat di bawahnya
    let left = rect.right - trayW;
    if (left < 10) left = Math.max(10, rect.left);
    if (left + trayW > vw - 10) left = Math.max(10, vw - trayW - 10);

    let top = rect.bottom + 8;
    const bottomSafe = vh - 86; // ruang aman di atas floating bottom nav
    if (top + trayH > bottomSafe && rect.top - trayH - 8 >= 54) {
        top = rect.top - trayH - 8;
    }

    tray.style.left = `${Math.round(left)}px`;
    tray.style.top = `${Math.round(top)}px`;
}

function closeAllMobileActionGroups(exceptWrap = null) {
    if (activeFloatingActionState && activeFloatingActionState.wrap !== exceptWrap) {
        const { wrap, tray, toggleBtn } = activeFloatingActionState;
        activeFloatingActionState = null;
        if (wrap) wrap.classList.remove('is-open');
        if (toggleBtn) {
            toggleBtn.classList.remove('is-open');
            toggleBtn.setAttribute('aria-expanded', 'false');
        }
        if (tray) {
            tray.classList.remove('is-floating-open', 'is-floating-visible');
            tray.style.left = '';
            tray.style.top = '';
            if (wrap && tray.parentNode !== wrap) {
                wrap.appendChild(tray);
            }
        }
    }
    document.querySelectorAll('.mob-act-wrap.is-open').forEach(w => {
        if (w === exceptWrap) return;
        w.classList.remove('is-open');
        const t = w._mobActToggle || w.querySelector('.mob-act-toggle');
        if (t) {
            t.classList.remove('is-open');
            t.setAttribute('aria-expanded', 'false');
        }
    });
}

function toggleMobileActionGroup(wrapEl) {
    if (!wrapEl) return;
    const tray = wrapEl._mobActTray || wrapEl.querySelector('.mob-act-tray');
    const toggleBtn = wrapEl._mobActToggle || wrapEl.querySelector('.mob-act-toggle');
    if (!tray || !toggleBtn) return;

    const willOpen = !wrapEl.classList.contains('is-open');
    closeAllMobileActionGroups(willOpen ? wrapEl : null);

    if (!willOpen) {
        closeAllMobileActionGroups(null);
        return;
    }

    wrapEl.classList.add('is-open');
    toggleBtn.classList.add('is-open');
    toggleBtn.setAttribute('aria-expanded', 'true');

    // Portal ke document.body agar menu ngambang bebas dari clipping overflow/backdrop-filter kartu
    document.body.appendChild(tray);
    tray.classList.add('is-floating-open');
    positionFloatingActionTray(tray, toggleBtn);
    activeFloatingActionState = { wrap: wrapEl, tray, toggleBtn };

    requestAnimationFrame(() => {
        if (activeFloatingActionState && activeFloatingActionState.tray === tray) {
            positionFloatingActionTray(tray, toggleBtn);
            tray.classList.add('is-floating-visible');
        }
    });
}

function syncMobileActionGroupVisibility() {
    document.querySelectorAll('.mob-act-wrap').forEach(wrap => {
        const tray = wrap._mobActTray || wrap.querySelector('.mob-act-tray');
        const toggleBtn = wrap._mobActToggle || wrap.querySelector('.mob-act-toggle');
        if (!tray) return;
        const buttons = Array.from(tray.children).filter(el => el.tagName === 'BUTTON');
        const hasVisibleBtn = buttons.some(btn => !btn.classList.contains('hidden'));
        wrap.classList.toggle('mob-act-empty', !hasVisibleBtn);
        if (toggleBtn && toggleBtn.parentNode !== wrap) {
            toggleBtn.classList.toggle('mob-act-empty', !hasVisibleBtn);
            toggleBtn.classList.toggle('hidden', !hasVisibleBtn);
        }
        if (!hasVisibleBtn && wrap.classList.contains('is-open')) {
            closeAllMobileActionGroups(null);
        }
    });
}

function isFilterItemNonDefault(el) {
    if (!el) return false;
    if (el.tagName === 'SELECT') {
        const val = String(el.value || '').trim().toLowerCase();
        return val !== '' && val !== 'all' && el.selectedIndex > 0;
    }
    return false;
}

function updateMobileFilterActiveDots() {
    mobileFilterGroupRegistry.forEach((entry, key) => {
        const dot = entry.triggerBtn?.querySelector('.mob-flt-dot');
        if (!dot) return;
        const hasActive = entry.items.some(it => {
            if (it.controlEl && it.controlEl.id === 'absensi-color-filter') {
                return typeof absensiColorFilter !== 'undefined' && absensiColorFilter !== 'all';
            }
            if (it.isBarMenu) return false;
            const target = it.controlEl || it.el;
            if (!target || target.classList.contains('hidden')) return false;
            return isFilterItemNonDefault(target);
        });
        dot.classList.toggle('hidden', !hasActive);
    });
}

function syncMobileFilterFieldVisibility() {
    const body = document.getElementById('mob-filter-sheet-body');
    if (!body) return;
    body.querySelectorAll('.mob-flt-field').forEach(field => {
        if (field.dataset.isBarMenu === '1') {
            const btns = Array.from(field.querySelectorAll('button'));
            const hasVisible = btns.some(b => !b.classList.contains('hidden'));
            field.classList.toggle('is-hidden-ctrl', btns.length > 0 && !hasVisible);
            return;
        }
        const ctrlId = field.dataset.ctrlId;
        const ctrl = ctrlId ? document.getElementById(ctrlId) : field.querySelector('select, input, button');
        const isHidden = Boolean(ctrl && ctrl.classList.contains('hidden'));
        field.classList.toggle('is-hidden-ctrl', isHidden);
    });
}

function openMobileFilterDrawer(groupKey) {
    const entry = mobileFilterGroupRegistry.get(groupKey);
    const portal = document.getElementById('mob-filter-sheet-portal');
    const panel = document.getElementById('mob-filter-sheet-panel');
    const titleEl = document.getElementById('mob-filter-sheet-title');
    const bodyEl = document.getElementById('mob-filter-sheet-body');
    if (!entry || !portal || !panel || !bodyEl) return;

    // Tutup drawer lain yang mungkin terbuka terlebih dahulu
    if (activeMobileFilterDrawerState || _mobFilterCloseTimer) {
        closeMobileFilterDrawer(true);
    }
    closeAllMobileActionGroups();
    if (typeof closeMobileSubmenuDrawer === 'function') closeMobileSubmenuDrawer();

    if (titleEl) titleEl.textContent = entry.title || 'Filter';
    bodyEl.innerHTML = '';

    const restores = [];
    entry.items.forEach(item => {
        const el = item.el;
        if (!el || !el.parentNode) return;
        restores.push({ el, parent: el.parentNode, nextSibling: el.nextSibling });

        const fieldWrap = document.createElement('div');
        fieldWrap.className = 'mob-flt-field space-y-1.5';
        if (item.isBarMenu) fieldWrap.dataset.isBarMenu = '1';
        const ctrlEl = item.controlEl || el;
        if (ctrlEl && ctrlEl.id) fieldWrap.dataset.ctrlId = ctrlEl.id;

        const lbl = document.createElement('label');
        lbl.className = 'block text-[10.5px] font-bold uppercase tracking-wider text-gray-500';
        lbl.textContent = item.label || 'Filter';
        if (ctrlEl && ctrlEl.id && !item.isBarMenu) lbl.setAttribute('for', ctrlEl.id);

        fieldWrap.appendChild(lbl);
        fieldWrap.appendChild(el);
        bodyEl.appendChild(fieldWrap);
    });

    activeMobileFilterDrawerState = { key: groupKey, title: entry.title, restores };
    syncMobileFilterFieldVisibility();

    portal.classList.remove('hidden');
    portal.classList.add('flex');
    requestAnimationFrame(() => {
        panel.classList.remove('translate-x-full');
    });
}

function closeMobileFilterDrawer(immediate = false) {
    const portal = document.getElementById('mob-filter-sheet-portal');
    const panel = document.getElementById('mob-filter-sheet-panel');
    if (!portal || !panel) return;
    if (!activeMobileFilterDrawerState && !_mobFilterCloseTimer && portal.classList.contains('hidden')) return;

    if (_mobFilterCloseTimer) {
        clearTimeout(_mobFilterCloseTimer);
        _mobFilterCloseTimer = 0;
    }

    const restoreNow = () => {
        if (activeMobileFilterDrawerState && Array.isArray(activeMobileFilterDrawerState.restores)) {
            activeMobileFilterDrawerState.restores.forEach(r => {
                if (r.parent && r.el) {
                    if (r.nextSibling && r.nextSibling.parentNode === r.parent) {
                        r.parent.insertBefore(r.el, r.nextSibling);
                    } else {
                        r.parent.appendChild(r.el);
                    }
                }
            });
            activeMobileFilterDrawerState = null;
        }
        portal.classList.add('hidden');
        portal.classList.remove('flex');
        updateMobileFilterActiveDots();
    };

    panel.classList.add('translate-x-full');
    if (immediate) {
        restoreNow();
    } else {
        _mobFilterCloseTimer = setTimeout(() => {
            _mobFilterCloseTimer = 0;
            restoreNow();
        }, 190);
    }
}

function initMobileMinimalToolbars() {
    if (mobileMinimalToolbarsInitialized || typeof document === 'undefined') return;
    mobileMinimalToolbarsInitialized = true;

    // Tandai badge angka pada Info Settingan agar tetap tampak mungil di pojok ikon pada mode HP
    const rosterInfoBadge = document.getElementById('roster-info-toggle-badge');
    if (rosterInfoBadge) rosterInfoBadge.setAttribute('data-mob-keep-badge', '1');

    // 2. Bangun Grup Tombol Pill Titik 3 (Menu Ngambang Icon-Only di HP)
    MOBILE_ACTION_GROUP_SPECS.forEach(spec => {
        const foundBtns = spec.selectors
            .map(sel => document.querySelector(sel))
            .filter(Boolean);
        if (!foundBtns.length) return;

        const firstBtn = foundBtns[0];
        const parent = firstBtn.parentNode;
        if (!parent || firstBtn.closest('.mob-act-wrap')) return;

        const wrap = document.createElement('div');
        wrap.className = 'mob-act-wrap inline-flex items-center';
        wrap.dataset.mobActKey = spec.key;

        const toggleBtn = document.createElement('button');
        toggleBtn.type = 'button';
        toggleBtn.className = 'mob-act-toggle lg:hidden';
        toggleBtn.setAttribute('aria-expanded', 'false');
        toggleBtn.setAttribute('aria-haspopup', 'menu');
        toggleBtn.title = 'Menu Aksi';
        toggleBtn.innerHTML = '<i class="fa-solid fa-ellipsis-vertical mob-act-dots text-[13px]"></i>';
        toggleBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            toggleMobileActionGroup(wrap);
        });

        const tray = document.createElement('div');
        tray.className = 'mob-act-tray';
        tray.setAttribute('role', 'menu');
        wrap._mobActTray = tray;
        wrap._mobActToggle = toggleBtn;
        toggleBtn._mobActWrap = wrap;
        tray._mobActWrap = wrap;

        // Tutup menu ngambang otomatis setelah tombol aksi di dalamnya diklik
        tray.addEventListener('click', (e) => {
            if (e.target.closest('button') && !isDesktopViewport()) {
                setTimeout(() => closeAllMobileActionGroups(null), 0);
            }
        });

        parent.insertBefore(wrap, firstBtn);
        const toggleHost = spec.mobileToggleHostSelector ? document.querySelector(spec.mobileToggleHostSelector) : null;
        if (toggleHost) {
            toggleHost.appendChild(toggleBtn);
        } else {
            wrap.appendChild(toggleBtn);
        }
        wrap.appendChild(tray);

        foundBtns.forEach(btn => {
            // Pastikan tombol punya tooltip informatif saat menjadi icon-only di HP
            if (!btn.getAttribute('title')) {
                const txt = (btn.textContent || '').replace(/\s+/g, ' ').trim();
                if (txt) btn.setAttribute('title', txt);
            }
            tray.appendChild(btn);
        });
    });

    // 3. Bangun Grup Logo Filter -> Slide Drawer dari Kanan ke Kiri
    if (typeof ensureBerandaDateFilterInput === 'function') ensureBerandaDateFilterInput();
    MOBILE_FILTER_GROUP_SPECS.forEach(spec => {
        const resolvedItems = [];
        spec.items.forEach(it => {
            const rawEl = document.querySelector(it.selector);
            if (!rawEl) return;
            const moveEl = it.wrapParent && rawEl.parentElement ? rawEl.parentElement : rawEl;
            if (it.isPeriodBox) moveEl.classList.add('mob-flt-period-box');
            if (it.isInlineBtn) moveEl.classList.add('mob-flt-inline-btn');
            if (it.isBarMenu) moveEl.classList.add('mob-flt-bar-menu');
            if (it.companionLabelFor) {
                const compLbl = document.querySelector(`label[for="${it.companionLabelFor}"]`);
                if (compLbl) compLbl.classList.add('hidden', 'lg:inline');
            }
            // Pada Roster Daily, label desktop di dalam wrapper ikut tersembunyi di dalam drawer karena drawer punya label seragam
            if (it.wrapParent) {
                const innerLbl = moveEl.querySelector('label');
                if (innerLbl) innerLbl.classList.add('hidden', 'lg:inline');
            }
            resolvedItems.push({
                el: moveEl,
                controlEl: rawEl,
                label: it.label,
                isBarMenu: Boolean(it.isBarMenu)
            });
        });

        if (!resolvedItems.length) return;

        // Buat tombol Logo Filter khusus mode HP (ikon 2 garis slider vertikal)
        const triggerBtn = document.createElement('button');
        triggerBtn.type = 'button';
        triggerBtn.className = 'mob-flt-trigger lg:hidden inline-flex items-center justify-center relative w-8 h-8 rounded-full border border-gray-200 bg-white hover:bg-teal-50 text-gray-600 hover:text-teal-700 shadow-2xs transition-colors shrink-0';
        triggerBtn.dataset.mobFltKey = spec.key;
        triggerBtn.title = spec.title || 'Filter';
        triggerBtn.innerHTML = `
            <svg viewBox="0 0 24 24" class="w-[16px] h-[16px]" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <line x1="7" y1="4" x2="7" y2="14"></line>
                <circle cx="7" cy="17.5" r="3.2"></circle>
                <circle cx="17" cy="6.5" r="3.2"></circle>
                <line x1="17" y1="10" x2="17" y2="20"></line>
            </svg>
            <span class="mob-flt-dot hidden absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-teal-500 ring-2 ring-white"></span>
        `;
        triggerBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            openMobileFilterDrawer(spec.key);
        });

        const insideStartHost = spec.triggerInsideStartSelector ? document.querySelector(spec.triggerInsideStartSelector) : null;
        const insideHost = spec.triggerInsideEndSelector ? document.querySelector(spec.triggerInsideEndSelector) : null;
        if (insideStartHost) {
            insideStartHost.insertBefore(triggerBtn, insideStartHost.firstChild);
        } else if (insideHost) {
            insideHost.appendChild(triggerBtn);
        } else {
            const firstNonBar = resolvedItems.find(it => !it.isBarMenu) || resolvedItems[0];
            const anchorEl = firstNonBar.el;
            const parent = anchorEl?.parentNode;
            if (!parent) return;
            parent.insertBefore(triggerBtn, anchorEl);
        }

        // Tandai setiap kontrol filter agar di HP tersembunyi (masuk drawer) tanpa mengubah posisi DOM di Desktop
        resolvedItems.forEach(item => {
            item.el.classList.add('mob-flt-hidden-mobile');
        });

        mobileFilterGroupRegistry.set(spec.key, {
            key: spec.key,
            title: spec.title,
            triggerBtn,
            items: resolvedItems
        });
    });

    // Listener global: sinkronisasi field dinamis (mis. ATR mode Weekly <-> Monthly) saat berubah di dalam drawer,
    // dan otomatis tutup drawer ketika user memilih tab Bar Menu di dalam Filter
    const sheetBody = document.getElementById('mob-filter-sheet-body');
    if (sheetBody) {
        sheetBody.addEventListener('change', () => {
            setTimeout(() => {
                syncMobileFilterFieldVisibility();
                updateMobileFilterActiveDots();
            }, 0);
        });
        sheetBody.addEventListener('click', (e) => {
            if (e.target.closest('.mob-flt-bar-menu button') && !isDesktopViewport()) {
                setTimeout(() => closeMobileFilterDrawer(), 60);
            }
        });
    }

    // Tutup menu ngambang titik 3 ketika klik di luar atau saat halaman di-scroll
    document.addEventListener('click', (e) => {
        if (!e.target.closest('.mob-act-wrap') && !e.target.closest('.mob-act-toggle') && !e.target.closest('.mob-act-tray.is-floating-open')) {
            closeAllMobileActionGroups();
        }
    });

    window.addEventListener('scroll', () => {
        if (activeFloatingActionState) {
            positionFloatingActionTray(activeFloatingActionState.tray, activeFloatingActionState.toggleBtn);
        }
    }, { passive: true });

    // Tutup drawer & tray saat tekan Escape
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            closeMobileFilterDrawer();
            closeAllMobileActionGroups();
        }
    });

    syncMobileActionGroupVisibility();
    updateMobileFilterActiveDots();
}

/* =====================================================================
 * 5B. EFEK TRANSPARAN GLOSSY MOBILE BOTTOM BAR SAAT MENU DI-SCROLL
 * ===================================================================== */

let _mobDockScrollRaf = 0;

function hasActiveSectionScrolledContent() {
    if (window.innerWidth >= 1024) return false;
    const winY = window.scrollY || document.documentElement.scrollTop || document.body.scrollTop || 0;
    if (winY > 4) return true;

    const activeSec = (typeof currentSection !== 'undefined' && document.getElementById(`section-${currentSection}`))
        || document.querySelector('main section.spa-section:not(.hidden)');
    if (!activeSec) return false;

    const scrollables = activeSec.querySelectorAll('.overflow-y-auto, .overflow-auto');
    for (let i = 0; i < scrollables.length; i++) {
        if (scrollables[i].scrollTop > 4) {
            return true;
        }
    }
    return false;
}

function syncHeaderScrollGlassState() {
    const header = document.querySelector('#app-main-shell > header');
    if (!header) return;
    let scrolled = false;
    if ((window.scrollY || window.pageYOffset || document.documentElement?.scrollTop || 0) > 8) {
        scrolled = true;
    } else {
        const mainEl = document.querySelector('#app-main-shell > main');
        if (mainEl && mainEl.scrollTop > 8) {
            scrolled = true;
        } else if (typeof hasActiveSectionScrolledContent === 'function' && hasActiveSectionScrolledContent()) {
            scrolled = true;
        }
    }
    if (header.classList.contains('is-header-scrolled') !== scrolled) {
        header.classList.toggle('is-header-scrolled', scrolled);
    }
}
window.syncHeaderScrollGlassState = syncHeaderScrollGlassState;

function syncMobileDockScrollState() {
    syncHeaderScrollGlassState();
    if (window.innerWidth >= 1024) return;
    const nav = document.getElementById('mobile-bottom-nav');
    if (!nav) return;
    const nextScrolled = hasActiveSectionScrolledContent();
    if (nav.classList.contains('is-scrolled') !== nextScrolled) {
        nav.classList.toggle('is-scrolled', nextScrolled);
    }
}

function initMobileDockScrollGlass() {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    if (window.__pantauMobDockScrollReady) return;
    window.__pantauMobDockScrollReady = true;

    const scheduleSync = (ev) => {
        const target = ev && ev.target;
        if (target && target !== document && target !== window) {
            // Abaikan scroll murni horizontal pada tabel agar geser tabel tetap 60fps tanpa memicu blur
            if (target.scrollTop === 0 && target.classList && target.classList.contains('overflow-x-auto')) {
                return;
            }
            if (target.closest && target.closest('div[id^="modal-"], #mobile-submenu-drawer, #mob-filter-sheet-portal')) {
                return;
            }
        }
        if (_mobDockScrollRaf) return;
        _mobDockScrollRaf = requestAnimationFrame(() => {
            _mobDockScrollRaf = 0;
            syncMobileDockScrollState();
        });
    };

    window.addEventListener('scroll', scheduleSync, { passive: true });
    document.addEventListener('scroll', scheduleSync, { capture: true, passive: true });
    syncMobileDockScrollState();
}

/* =====================================================================
 * 5B. DESKTOP HOVER AUTO-EXPAND ICON RAIL SIDEBAR (ZERO-DELAY + ON/OFF)
 * ===================================================================== */

const PANTAU_SIDEBAR_AUTOHOVER_LS_KEY = 'pantau_se_sidebar_auto_hover_v1';
let _desktopSidebarAutoHover = true;

function readDesktopSidebarAutoHoverPref() {
    try {
        const saved = localStorage.getItem(PANTAU_SIDEBAR_AUTOHOVER_LS_KEY);
        if (saved === '0' || saved === 'false') return false;
        return true;
    } catch (_) {
        return true;
    }
}

function applyDesktopSidebarAutoHoverUi(enabled) {
    _desktopSidebarAutoHover = Boolean(enabled);
    const sidebar = document.getElementById('desktop-sidebar');
    const toggleBtn = document.getElementById('btn-sidebar-autohide-toggle');
    const labelEl = document.getElementById('sidebar-autohide-switch-text');

    if (toggleBtn) {
        toggleBtn.classList.toggle('is-on', _desktopSidebarAutoHover);
        toggleBtn.setAttribute('aria-checked', _desktopSidebarAutoHover ? 'true' : 'false');
        toggleBtn.title = _desktopSidebarAutoHover
            ? 'Auto Buka/Tutup Sidebar: ON (klik untuk menonaktifkan & kunci sidebar terbuka)'
            : 'Auto Buka/Tutup Sidebar: OFF (sidebar terkunci terbuka · klik untuk aktifkan animasi hover)';
    }
    if (labelEl) {
        labelEl.textContent = _desktopSidebarAutoHover ? 'ON' : 'OFF';
    }

    if (typeof document !== 'undefined' && document.body) {
        document.body.classList.toggle('sidebar-pinned-open', !_desktopSidebarAutoHover);
    }
    if (sidebar) {
        if (!_desktopSidebarAutoHover) {
            sidebar.classList.add('is-sidebar-expanded');
        }
    }
}

function toggleDesktopSidebarAutoHover() {
    const nextVal = !_desktopSidebarAutoHover;
    try {
        localStorage.setItem(PANTAU_SIDEBAR_AUTOHOVER_LS_KEY, nextVal ? '1' : '0');
    } catch (_) { /* ignore */ }
    applyDesktopSidebarAutoHoverUi(nextVal);
}

function initDesktopHoverSidebar() {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    if (window.__pantauHoverSidebarReady) return;
    window.__pantauHoverSidebarReady = true;

    const sidebar = document.getElementById('desktop-sidebar');
    if (!sidebar) return;

    applyDesktopSidebarAutoHoverUi(readDesktopSidebarAutoHoverPref());

    let isPointerInside = false;
    let suppressExpandUntil = 0;

    const expandSidebar = () => {
        if (!isDesktopViewport()) return;
        if (Date.now() < suppressExpandUntil) return;
        if (!sidebar.classList.contains('is-sidebar-expanded')) {
            sidebar.classList.add('is-sidebar-expanded');
        }
    };

    const collapseSidebar = () => {
        if (!_desktopSidebarAutoHover) return;
        if (sidebar.classList.contains('is-sidebar-expanded')) {
            sidebar.classList.remove('is-sidebar-expanded');
        }
    };

    const forceResetClosedOnReturn = () => {
        isPointerInside = false;
        suppressExpandUntil = Date.now() + 400;
        if (!_desktopSidebarAutoHover) return;
        if (sidebar.contains(document.activeElement) && document.activeElement?.id !== 'desktop-sidebar-menu-search') {
            try { document.activeElement.blur(); } catch (_) { /* ignore */ }
        }
        collapseSidebar();
    };

    sidebar.addEventListener('mouseenter', () => {
        if (Date.now() < suppressExpandUntil) return;
        isPointerInside = true;
        if (!_desktopSidebarAutoHover) return;
        expandSidebar();
    });

    sidebar.addEventListener('mouseleave', () => {
        isPointerInside = false;
        if (!_desktopSidebarAutoHover) return;
        collapseSidebar();
    });

    document.addEventListener('mouseleave', () => {
        isPointerInside = false;
        if (!_desktopSidebarAutoHover) return;
        collapseSidebar();
    });

    // Proximity trigger instan tanpa delay: langsung buka saat mendekat & langsung tutup saat menjauh
    document.addEventListener('mousemove', (e) => {
        if (!isDesktopViewport() || !_desktopSidebarAutoHover) return;
        if (document.body.classList.contains('table-drag-panning')) return;
        if (Date.now() < suppressExpandUntil) return;
        if ((e.clientX === 0 && e.clientY === 0) || e.clientY < 8) return;
        const expanded = sidebar.classList.contains('is-sidebar-expanded');
        if (!expanded) {
            if (e.clientX <= 76 || (e.clientX <= 92 && e.movementX < 0)) {
                expandSidebar();
            }
        } else if (!isPointerInside) {
            const rightEdge = sidebar.getBoundingClientRect().right;
            if (e.clientX > rightEdge) {
                collapseSidebar();
            }
        }
    }, { passive: true });

    // Aksesibilitas keyboard (hanya untuk Tab keyboard :focus-visible agar klik mouse tidak menahan close)
    sidebar.addEventListener('focusin', (e) => {
        if (!_desktopSidebarAutoHover) return;
        if (Date.now() < suppressExpandUntil) return;
        if (e.target && typeof e.target.matches === 'function' && e.target.matches(':focus-visible')) {
            expandSidebar();
        }
    });
    sidebar.addEventListener('focusout', () => {
        if (!_desktopSidebarAutoHover) return;
        requestAnimationFrame(() => {
            if (!isPointerInside && !sidebar.contains(document.activeElement)) {
                collapseSidebar();
            }
        });
    });

    window.addEventListener('blur', () => {
        forceResetClosedOnReturn();
    });

    window.addEventListener('focus', () => {
        forceResetClosedOnReturn();
    });

    document.addEventListener('visibilitychange', () => {
        forceResetClosedOnReturn();
    });
}

function initMobileBottomNavScrollAutoHide() {
    if (typeof window === 'undefined' || window.__pantauMobDockScrollInit) return;
    window.__pantauMobDockScrollInit = true;

    let lastY = window.scrollY || window.pageYOffset || 0;
    let rafId = 0;
    let isHidden = false;

    const setHidden = (nextHidden) => {
        if (isHidden === nextHidden) return;
        isHidden = nextHidden;
        const nav = document.getElementById('mobile-bottom-nav');
        if (nav) nav.classList.toggle('mob-dock-scroll-hidden', nextHidden);
        document.body.classList.toggle('mob-dock-is-hidden', nextHidden);
        if (typeof syncMobileInfoAddFab === 'function') syncMobileInfoAddFab();
    };
    window.__pantauMobDockSetHidden = setHidden;

    const onScrollTick = () => {
        rafId = 0;
        if (window.innerWidth >= 1024) {
            setHidden(false);
            lastY = window.scrollY || 0;
            return;
        }
        const currY = Math.max(0, window.scrollY || window.pageYOffset || 0);
        const delta = currY - lastY;

        if (currY <= 24) {
            setHidden(false);
        } else if (delta > 10 && currY > 48) {
            setHidden(true);
        } else if (delta < -3) {
            setHidden(false);
        }
        lastY = currY;
    };

    window.addEventListener('scroll', () => {
        if (!rafId) rafId = window.requestAnimationFrame(onScrollTick);
    }, { passive: true });
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initMobileBottomNavScrollAutoHide);
} else {
    initMobileBottomNavScrollAutoHide();
}

/* =====================================================================
 * 5C. SISTEM 6 TEMA TAMPILAN (KLASIK COKLAT, EMERALD GLASS, PORCELAIN, CLOUD ICE, DARK GLASS, SOFT PASTEL)
 * ===================================================================== */

const PANTAU_THEME_LS_KEY = 'pantau_se_theme_v1';

const PANTAU_THEME_CATALOG = [
    {
        id: 'warm-linen',
        name: 'Klasik Coklat',
        desc: 'Dominan coklat espresso & krem linen hangat yang nyaman di mata',
        themeColor: '#F2EEE7',
        swatches: ['#F2EEE7', '#FCFAF7', '#6B4B34', '#CBB69D'],
        preview: {
            canvas: 'linear-gradient(135deg, #EFE9DE 0%, #F7F3EC 55%, #E8DFD2 100%)',
            rail: '#ECE4D8',
            card: '#FCFAF7',
            border: 'rgba(107, 75, 52, 0.16)',
            accent: '#5C3D28',
            pillSoft: '#EADFD1',
            dot2: '#B08968'
        }
    },
    {
        id: 'emerald-glass',
        name: 'Glassmorphism Hijau',
        desc: 'Kaca buram transparan bernuansa hijau emerald & aqua lembut',
        themeColor: '#F3F9F7',
        swatches: ['#E7F2EF', '#FFFFFF', '#1B7361', '#7BB8A4'],
        preview: {
            canvas: 'radial-gradient(circle at 18% 20%, rgba(27,115,97,0.24), transparent 60%), radial-gradient(circle at 86% 24%, rgba(56,189,248,0.22), transparent 60%), linear-gradient(135deg, #E8F2EF 0%, #F3F8F6 100%)',
            rail: 'rgba(250, 253, 252, 0.80)',
            card: 'rgba(255, 255, 255, 0.82)',
            border: 'rgba(27, 115, 97, 0.18)',
            accent: '#1B7361',
            pillSoft: '#D5E9E1',
            dot2: '#3D967E'
        }
    },
    {
        id: 'porcelain-obsidian',
        name: 'Porcelain Glossy',
        desc: 'Putih porselen bersih dengan aksen obsidian charcoal modern',
        themeColor: '#F4F4F5',
        swatches: ['#F2F3F5', '#FFFFFF', '#18181B', '#D4D6DC'],
        preview: {
            canvas: 'linear-gradient(145deg, #F1F2F4 0%, #F8F9FB 50%, #ECEEF1 100%)',
            rail: 'rgba(247, 248, 250, 0.90)',
            card: 'rgba(255, 255, 255, 0.96)',
            border: 'rgba(24, 24, 27, 0.09)',
            accent: '#18181B',
            pillSoft: '#E8EAEE',
            dot2: '#71717A'
        }
    },
    {
        id: 'cloud-ice',
        name: 'Cloud Ice Mist',
        desc: 'Nuansa biru es sejuk, kartu putih salju & aksen hitam tajam',
        themeColor: '#E8EEF7',
        swatches: ['#DDE7F6', '#FFFFFF', '#0E1117', '#6E95DB'],
        preview: {
            canvas: 'linear-gradient(160deg, #F0F3F8 0%, #E7EEF8 48%, #D8E4F5 100%)',
            rail: 'rgba(243, 246, 252, 0.88)',
            card: 'rgba(255, 255, 255, 0.92)',
            border: 'rgba(92, 126, 188, 0.18)',
            accent: '#0E1117',
            pillSoft: '#DCE7F9',
            dot2: '#DF6B6B'
        }
    },
    {
        id: 'obsidian-glass',
        name: 'Dark Glassmorphism',
        desc: 'Kaca buram gelap smoked charcoal dengan aura hangat, aksen monokrom & tombol putih kontras',
        themeColor: '#1E1D20',
        isDark: true,
        swatches: ['#232124', '#3E3C42', '#9CA3AF', '#FFFFFF'],
        preview: {
            canvas: 'radial-gradient(circle at 26% 24%, rgba(224, 118, 58, 0.32), transparent 58%), radial-gradient(circle at 82% 76%, rgba(255, 255, 255, 0.12), transparent 56%), linear-gradient(150deg, #2D2729 0%, #1F1E22 52%, #171619 100%)',
            rail: 'rgba(62, 60, 66, 0.72)',
            card: 'rgba(72, 70, 76, 0.58)',
            border: 'rgba(255, 255, 255, 0.18)',
            accent: '#FFFFFF',
            ctaText: '#18181B',
            pillSoft: 'rgba(255, 255, 255, 0.16)',
            dot2: '#D4D4D8'
        }
    },
    {
        id: 'soft-pastel',
        name: 'Soft Pastel UI',
        desc: 'Desain matte flat modern tanpa blur dengan palet mint, pink, krem, lilac & aksen hitam tegas',
        themeColor: '#F5F5F7',
        swatches: ['#D1E6E2', '#FFD4EA', '#FEE7A6', '#E2CEF4'],
        preview: {
            canvas: '#F5F5F7',
            rail: '#FFFFFF',
            card: '#FFFFFF',
            card2: '#D1E6E2',
            card3: '#FFD4EA',
            border: '#EAEAEF',
            accent: '#111114',
            pillSoft: '#FEE7A6',
            dot2: '#E2CEF4'
        }
    }
];

function getSavedPantauThemeId() {
    try {
        const saved = localStorage.getItem(PANTAU_THEME_LS_KEY);
        if (PANTAU_THEME_CATALOG.some(t => t.id === saved)) return saved;
    } catch (_) { /* ignore */ }
    return 'porcelain-obsidian';
}

function getActivePantauThemeMeta() {
    const cur = document.documentElement.getAttribute('data-pantau-theme') || getSavedPantauThemeId();
    return PANTAU_THEME_CATALOG.find(t => t.id === cur) || PANTAU_THEME_CATALOG[2];
}

function applyPantauTheme(themeId, persist = true) {
    const meta = PANTAU_THEME_CATALOG.find(t => t.id === themeId) || PANTAU_THEME_CATALOG[2];
    document.documentElement.setAttribute('data-pantau-theme', meta.id);
    if (document.body) {
        document.body.setAttribute('data-pantau-theme', meta.id);
    }

    if (persist) {
        try {
            localStorage.setItem(PANTAU_THEME_LS_KEY, meta.id);
        } catch (_) { /* ignore */ }
    }

    const themeMetaEl = document.getElementById('pantau-theme-color-meta');
    if (themeMetaEl) themeMetaEl.setAttribute('content', meta.themeColor);
    const msNavEl = document.querySelector('meta[name="msapplication-navbutton-color"]');
    if (msNavEl) msNavEl.setAttribute('content', meta.themeColor);
    const colorSchemeEl = document.querySelector('meta[name="color-scheme"]');
    if (colorSchemeEl) colorSchemeEl.setAttribute('content', meta.isDark ? 'dark' : 'light');
    document.documentElement.style.backgroundColor = meta.themeColor;
    if (typeof syncMobileThemeColor === 'function') syncMobileThemeColor('app');
    if (typeof syncChartJsColorsForTheme === 'function') syncChartJsColorsForTheme(Boolean(meta.isDark));
    if (persist && typeof window.invalidatePantauRenderCache === 'function') {
        window.invalidatePantauRenderCache();
    }
    if (document.getElementById('kpi-ltwt-pica-pareto') && typeof isFastPanelVisible === 'function' && isFastPanelVisible(document.getElementById('sub-kpi-se')) && isFastPanelVisible(document.getElementById('section-dashboard')) && typeof renderKpiSeLtWtDashboard === 'function') {
        renderKpiSeLtWtDashboard();
    }

    const profName = document.getElementById('profil-theme-active-name');
    if (profName) profName.textContent = meta.name;
    const profDots = document.getElementById('profil-theme-active-dots');
    if (profDots) {
        profDots.innerHTML = meta.swatches.slice(0, 3)
            .map(c => `<span class="w-3.5 h-3.5 rounded-full border border-white shadow-2xs" style="background:${c};"></span>`)
            .join('');
    }

    renderPantauThemeModalOptions();
}

function renderPantauThemeModalOptions() {
    const grid = document.getElementById('pantau-theme-options-grid');
    if (!grid) return;
    const activeId = getActivePantauThemeMeta().id;

    grid.innerHTML = PANTAU_THEME_CATALOG.map((t, idx) => {
        const isActive = t.id === activeId;
        const p = t.preview;
        const ctaColor = p.ctaText || '#FFFFFF';
        const miniDotBg = t.isDark ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.90)';
        return `
            <button type="button" onclick="applyPantauTheme('${t.id}', true)"
                class="pantau-theme-option-card ${isActive ? 'is-selected' : ''} group text-left rounded-2xl p-3 border transition-all focus:outline-none">
                <!-- Mini Visual Preview -->
                <div class="relative h-24 rounded-xl overflow-hidden border mb-2.5 p-2 flex gap-1.5"
                    style="background: ${p.canvas}; border-color: ${p.border};">
                    <!-- Mini Rail -->
                    <div class="w-5 h-full rounded-lg flex flex-col items-center py-1.5 gap-1.5 shrink-0"
                        style="background: ${p.rail}; border: 1px solid ${p.border};">
                        <span class="w-2.5 h-2.5 rounded-full" style="background: ${p.accent};"></span>
                        <span class="w-2.5 h-2.5 rounded-full border" style="background: ${miniDotBg}; border-color: ${p.border};"></span>
                        <span class="w-2.5 h-2.5 rounded-full border" style="background: ${miniDotBg}; border-color: ${p.border};"></span>
                    </div>
                    <!-- Mini Canvas Content -->
                    <div class="flex-1 flex flex-col gap-1.5 min-w-0">
                        <div class="h-4 rounded-md px-1.5 flex items-center justify-between"
                            style="background: ${p.card}; border: 1px solid ${p.border};">
                            <span class="w-10 h-1.5 rounded-full opacity-75" style="background: ${p.accent};"></span>
                            <span class="px-1.5 py-0.5 rounded-full text-[6px] font-bold leading-none" style="background: ${p.accent}; color: ${ctaColor};">CTA</span>
                        </div>
                        <div class="flex-1 grid grid-cols-2 gap-1.5">
                            <div class="rounded-lg p-1.5 flex flex-col justify-between"
                                style="background: ${p.card2 || p.card}; border: 1px solid ${p.border};">
                                <span class="w-8 h-1 rounded-full" style="background: ${p.pillSoft};"></span>
                                <div class="flex items-end gap-1 h-6">
                                    <span class="flex-1 h-3 rounded-t-xs" style="background: ${p.pillSoft};"></span>
                                    <span class="flex-1 h-5 rounded-t-xs" style="background: ${p.accent};"></span>
                                    <span class="flex-1 h-4 rounded-t-xs" style="background: ${p.dot2};"></span>
                                </div>
                            </div>
                            <div class="rounded-lg p-1.5 flex flex-col justify-between"
                                style="background: ${p.card3 || p.card}; border: 1px solid ${p.border};">
                                <span class="w-9 h-1.5 rounded-full" style="background: ${p.pillSoft};"></span>
                                <span class="w-full h-2.5 rounded-md" style="background: ${p.pillSoft};"></span>
                                <span class="w-7 h-1.5 rounded-full" style="background: ${p.dot2}; opacity: 0.90;"></span>
                            </div>
                        </div>
                    </div>
                    ${isActive ? `
                        <span class="absolute top-1.5 right-1.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[8.5px] font-extrabold shadow-sm"
                            style="background: ${p.accent}; color: ${ctaColor};">
                            <i class="fa-solid fa-check text-[7.5px]"></i>
                            <span>Aktif</span>
                        </span>
                    ` : ''}
                </div>

                <!-- Nama & Deskripsi Tema -->
                <div class="flex items-start justify-between gap-2">
                    <div class="min-w-0">
                        <p class="text-xs font-extrabold text-gray-900 leading-tight truncate">${idx + 1}. ${escapeHtml(t.name)}</p>
                        <p class="text-[10px] text-gray-500 mt-0.5 leading-snug">${escapeHtml(t.desc)}</p>
                    </div>
                    <div class="flex items-center -space-x-1 shrink-0 pt-0.5">
                        ${t.swatches.map(c => `<span class="w-3.5 h-3.5 rounded-full border border-white shadow-2xs" style="background:${c};"></span>`).join('')}
                    </div>
                </div>
            </button>
        `;
    }).join('');
}

function openPantauThemeModal() {
    const modal = document.getElementById('modal-pantau-theme');
    if (!modal) return;
    renderPantauThemeModalOptions();
    modal.classList.remove('hidden');
    modal.classList.add('flex');
}

function closePantauThemeModal() {
    const modal = document.getElementById('modal-pantau-theme');
    if (!modal) return;
    modal.classList.add('hidden');
    modal.classList.remove('flex');
}

function initMobileKeyboardChatGuard() {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    if (window.__pantauMobKeyboardGuardReady) return;
    window.__pantauMobKeyboardGuardReady = true;

    let baseHeight = Math.max(window.innerHeight || 0, window.visualViewport?.height || 0);
    let blurTimer = null;

    const isEditableTextEl = (el) => {
        if (!el || el === document.body) return false;
        const tag = String(el.tagName || '').toUpperCase();
        if (tag === 'TEXTAREA') return !el.readOnly && !el.disabled;
        if (tag === 'INPUT') {
            const tp = String(el.type || 'text').toLowerCase();
            if (['checkbox', 'radio', 'button', 'submit', 'reset', 'file', 'range', 'color', 'hidden'].includes(tp)) return false;
            return !el.readOnly && !el.disabled;
        }
        return Boolean(el.isContentEditable);
    };

    const isChatInputEl = (el) => {
        if (!el) return false;
        if (el.getAttribute && el.getAttribute('data-info-chat-input') === '1') return true;
        return Boolean(el.closest && el.closest('#info-chat-composer-bar'));
    };

    const clearChatViewFit = (chatView) => {
        if (!chatView || chatView.dataset.kbFit !== '1') return;
        chatView.style.removeProperty('flex');
        chatView.style.removeProperty('height');
        chatView.style.removeProperty('max-height');
        chatView.style.removeProperty('min-height');
        delete chatView.dataset.kbFit;
    };

    const syncKeyboardState = () => {
        const isMobile = !isDesktopViewport();
        const chatView = document.getElementById('informasi-chat-view');
        if (!isMobile) {
            document.body.classList.remove('is-mobile-keyboard-open', 'is-mobile-chat-typing', 'is-mobile-chat-overlay-kb');
            document.documentElement.style.removeProperty('--mobile-kb-inset');
            document.documentElement.style.removeProperty('--mobile-vv-height');
            document.documentElement.style.removeProperty('--mobile-chat-top');
            clearChatViewFit(chatView);
            return;
        }

        const activeEl = document.activeElement;
        const textFocused = isEditableTextEl(activeEl);
        const chatFocused = textFocused && isChatInputEl(activeEl);
        const vv = window.visualViewport;
        const winH = window.innerHeight || 0;
        const vvH = vv ? vv.height : winH;
        const vvTop = vv ? vv.offsetTop : 0;

        if (!textFocused) {
            baseHeight = Math.max(winH, vvH);
        }

        const visibleBottom = winH > 0
            ? Math.min(vv ? Math.round(vvH + vvTop) : winH, winH)
            : Math.round(vvH + vvTop);
        const kbInset = Math.max(0, Math.round(winH - vvH - vvTop));
        const shrinkDelta = Math.max(0, Math.round(baseHeight - Math.min(vvH, winH || vvH)));
        // Hanya anggap keyboard terbuka jika ada input teks aktif DAN viewport menyusut nyata (> 120px)
        // Mencegah animasi address bar saat scroll ke bawah menyembunyikan tombol Kembali (<)
        const kbVisible = textFocused && (kbInset > 120 || shrinkDelta > 140);
        const hideBottomNav = chatFocused || kbVisible;
        const overlayMode = chatFocused && kbInset > 50;

        document.documentElement.style.setProperty('--mobile-kb-inset', `${kbInset}px`);
        document.documentElement.style.setProperty('--mobile-vv-height', `${visibleBottom}px`);
        document.body.classList.toggle('is-mobile-keyboard-open', hideBottomNav);
        document.body.classList.toggle('is-mobile-chat-typing', chatFocused);
        document.body.classList.toggle('is-mobile-chat-overlay-kb', overlayMode);

        // Kolom chat ikut naik mengikuti keyboard: matikan flex-1 & kunci tinggi kartu obrolan di atas keyboard
        if (chatView) {
            const kbActiveForChat = kbInset > 50 || shrinkDelta > 80 || vvH < baseHeight - 80 || winH < baseHeight - 80;
            if (chatFocused && kbActiveForChat && !chatView.classList.contains('hidden')) {
                if (window.scrollY > 0) window.scrollTo(0, 0);
                const top = Math.max(0, Math.round(chatView.getBoundingClientRect().top));
                document.documentElement.style.setProperty('--mobile-chat-top', `${top}px`);
                const targetH = Math.max(140, Math.round(visibleBottom - top - 6));
                chatView.style.setProperty('flex', '0 0 auto', 'important');
                chatView.style.setProperty('height', `${targetH}px`, 'important');
                chatView.style.setProperty('max-height', `${targetH}px`, 'important');
                chatView.style.setProperty('min-height', '0px', 'important');
                chatView.dataset.kbFit = '1';
            } else {
                clearChatViewFit(chatView);
                if (!chatFocused) {
                    document.documentElement.style.removeProperty('--mobile-chat-top');
                }
            }
        }

        if (chatFocused) {
            // Jaga layar chat tetap diam (tidak ikut terdorong naik keluar layar atas)
            if (window.scrollY > 0) window.scrollTo(0, 0);
            const msgBox = document.getElementById('info-chat-scroll-body') || document.getElementById('info-chat-messages');
            if (msgBox) {
                requestAnimationFrame(() => {
                    msgBox.scrollTop = msgBox.scrollHeight;
                });
            }
        }
    };

    window.syncMobileKeyboardChatGuard = syncKeyboardState;

    document.addEventListener('focusin', (e) => {
        if (blurTimer) { clearTimeout(blurTimer); blurTimer = null; }
        if (!isDesktopViewport() && isEditableTextEl(e.target)) {
            syncKeyboardState();
            if (isChatInputEl(e.target)) {
                // Cegah browser mendorong seluruh dokumen ke atas saat keyboard beranimasi muncul
                [30, 120, 260, 450, 700].forEach((delay) => {
                    setTimeout(() => {
                        if (window.scrollY > 0) window.scrollTo(0, 0);
                        syncKeyboardState();
                    }, delay);
                });
            }
        }
    }, true);

    document.addEventListener('focusout', () => {
        if (blurTimer) clearTimeout(blurTimer);
        blurTimer = setTimeout(() => {
            blurTimer = null;
            syncKeyboardState();
        }, 120);
    }, true);

    if (window.visualViewport) {
        window.visualViewport.addEventListener('resize', syncKeyboardState, { passive: true });
        window.visualViewport.addEventListener('scroll', syncKeyboardState, { passive: true });
    }
    window.addEventListener('resize', syncKeyboardState, { passive: true });
    window.addEventListener('orientationchange', () => {
        setTimeout(() => {
            baseHeight = Math.max(window.innerHeight || 0, window.visualViewport?.height || 0);
            syncKeyboardState();
        }, 250);
    });
}

function initPantauThemeSystem() {
    applyPantauTheme(getSavedPantauThemeId(), false);
}

/* =====================================================================
 * 5B. TOMBOL CLEAR (X) UNIVERSAL PADA SEMUA KOLOM SEARCHING
 * ===================================================================== */

function attachClearButtonToSearchInput(inputEl) {
    if (!inputEl || inputEl.dataset.clearBtnAttached === '1') return;
    const parent = inputEl.parentElement;
    if (!parent) return;
    // Lewati input yang sudah memiliki tombol clear khusus (mis. roster-daily-search, global-search-input)
    if (parent.querySelector('button[id*="clear"], .pantau-search-clear-btn')) {
        inputEl.dataset.clearBtnAttached = '1';
        return;
    }

    inputEl.dataset.clearBtnAttached = '1';
    if (getComputedStyle(parent).position === 'static') {
        parent.classList.add('relative');
    }
    inputEl.classList.add('has-search-clear-btn');

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'pantau-search-clear-btn hidden';
    btn.title = 'Hapus teks pencarian';
    btn.setAttribute('aria-label', 'Hapus teks pencarian');
    btn.innerHTML = '<i class="fa-solid fa-xmark text-[10px]"></i>';

    const syncVisibility = () => {
        const hasVal = String(inputEl.value || '').length > 0;
        btn.classList.toggle('hidden', !hasVal);
    };

    btn.addEventListener('mousedown', (e) => {
        e.preventDefault();
    });
    btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!inputEl.value) return;
        inputEl.value = '';
        syncVisibility();
        inputEl.dispatchEvent(new Event('input', { bubbles: true }));
        inputEl.dispatchEvent(new Event('change', { bubbles: true }));
        inputEl.focus();
    });

    inputEl.addEventListener('input', syncVisibility);
    inputEl.addEventListener('change', syncVisibility);
    inputEl.addEventListener('focus', syncVisibility);
    inputEl.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && inputEl.value) {
            e.preventDefault();
            inputEl.value = '';
            syncVisibility();
            inputEl.dispatchEvent(new Event('input', { bubbles: true }));
        }
    });

    parent.appendChild(btn);
    syncVisibility();
}

function initUniversalSearchClearButtons(root = document) {
    if (!root || typeof root.querySelectorAll !== 'function') return;
    const selector = 'input[type="text"][id*="search"], input[type="search"], input[type="text"][placeholder^="Cari "]';
    root.querySelectorAll(selector).forEach(attachClearButtonToSearchInput);
}

/* =====================================================================
 * 6. APPLY ROLE & NAVIGASI TERPADU (DIPANGGIL SAAT LOGIN / GANTI ROLE / INIT)
 * ===================================================================== */

let _lastAppliedAccessUserSig = '';

function applyRoleAccessAndNavigationUi() {
    const role = getNormalizedAccessRole();
    const teamInfo = getManpowerTeamInfo();
    const userSig = `${role}|${teamInfo.team || 'staff'}|${teamInfo.jabatan}|${teamInfo.nrp}`;
    const isUserChanged = _lastAppliedAccessUserSig !== userSig;
    _lastAppliedAccessUserSig = userSig;

    syncDesktopSidebarForRole(role);

    if (isUserChanged) {
        if (typeof window.invalidatePantauRenderCache === 'function') {
            window.invalidatePantauRenderCache();
        }
        if (typeof activeRosterSubMenu !== 'undefined') {
            activeRosterSubMenu = teamInfo.isManpower ? teamInfo.defaultRosterSubTab : 'all';
        }
        if (typeof resetRosterPersonalDefaultToSelf === 'function') {
            resetRosterPersonalDefaultToSelf();
        }
    }

    if (isUserChanged && typeof syncKpiSeTabsForUser === 'function' && typeof isFastPanelVisible === 'function' && isFastPanelVisible(document.getElementById('sub-kpi-se'))) {
        syncKpiSeTabsForUser(true);
    }
    if (typeof syncRosterCategoryBarForUser === 'function') {
        syncRosterCategoryBarForUser();
    }
    if (isUserChanged && typeof syncRosterDailyFormatsForUser === 'function') {
        syncRosterDailyFormatsForUser(true);
    }
    if (isUserChanged && typeof refreshAllBulkSelectTablesForRole === 'function') {
        refreshAllBulkSelectTablesForRole();
    }

    const check = resolveAllowedNavigationTarget(currentSection, currentSubSection);
    if (check.redirected) {
        navigateTo(check.section, check.subSection || null);
        return;
    }

    updateMobileNavigationUi(currentSection, currentSubSection);
    syncMobileActionGroupVisibility();
    if (currentSection === 'profil') renderProfilSection();
    if (currentSection === 'searching') renderGlobalSearchResults();
}

let _lastMobileHapticAt = 0;
let _mobileMenuHapticInitialized = false;

const MOBILE_HAPTIC_MENU_SELECTOR = [
    '#mobile-bottom-nav button',
    '.mobile-nav-item',
    '#btn-mobile-submenu-drawer',
    '#mobile-submenu-drawer button',
    '#desktop-sidebar .nav-sidebar-item',
    '#desktop-sidebar .subnav-item',
    '#desktop-sidebar .subnav-manpower-item',
    '#desktop-sidebar .subnav-performa-item',
    '#desktop-sidebar .subnav-utilitas-item',
    '#desktop-sidebar .subnav-operasional-item',
    '#desktop-sidebar .subnav-roster-item',
    '#app-main-shell > header button',
    '.kpi-se-tab-btn',
    '.roster-subtab-btn',
    '#doc-analisis-scope-tabs button',
    '#master-subtab-bar button',
    '#mp-detail-tab-switcher button',
    '#absensi-bar-menu button',
    '#atr-bar-menu button',
    '#absensi-color-filter button',
    '.mob-act-toggle',
    '.mob-act-tray button',
    '.mob-flt-trigger',
    '.mob-flt-bar-menu button',
    '.inline-flex.rounded-xl.bg-gray-100 > button',
    '.grid.rounded-xl.bg-gray-100 > button',
    '[role="tab"]',
    '[role="menuitem"]'
].join(', ');

function triggerMobileMenuHaptic(durationMs = 10) {
    if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
    if (isDesktopViewport()) return false;
    if (typeof navigator.vibrate !== 'function') return false;
    const now = Date.now();
    if (now - _lastMobileHapticAt < 45) return false;
    _lastMobileHapticAt = now;
    try {
        return Boolean(navigator.vibrate(durationMs));
    } catch (_) {
        return false;
    }
}

function initMobileMenuHapticFeedback() {
    if (_mobileMenuHapticInitialized || typeof document === 'undefined') return;
    _mobileMenuHapticInitialized = true;

    document.addEventListener('click', (e) => {
        if (isDesktopViewport()) return;
        const target = e.target;
        if (!target || typeof target.closest !== 'function') return;
        const menuEl = target.closest(MOBILE_HAPTIC_MENU_SELECTOR);
        if (!menuEl || menuEl.disabled || menuEl.getAttribute('aria-disabled') === 'true') return;
        triggerMobileMenuHaptic(10);
    }, true);
}

function ensureManpowerSidebarDropdownDom() {
    if (typeof document === 'undefined') return;
    if (document.getElementById('sidebar-group-manpower')) return;
    const oldBtn = document.getElementById('sidebar-btn-manpower');
    if (!oldBtn || !oldBtn.parentNode) return;

    const group = document.createElement('div');
    group.id = 'sidebar-group-manpower';
    group.innerHTML = `
        <button type="button" id="sidebar-btn-manpower" onclick="toggleSidebarDropdown('manpower')"
            class="nav-sidebar-item w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-sm font-medium text-gray-600 hover:bg-gray-100 hover:text-gray-900 focus:outline-none transition-all duration-200">
            <span class="flex items-center gap-2.5 min-w-0">
                <i class="fa-solid fa-id-card-clip w-4 text-center shrink-0"></i>
                <span class="truncate">Data Manpower</span>
            </span>
            <i id="manpower-chevron" class="fa-solid fa-chevron-right text-xs transition-transform duration-200 shrink-0"></i>
        </button>
        <div id="manpower-submenu" class="hidden mt-1 ml-3 pl-2.5 border-l-2 border-teal-100 space-y-1">
            <button type="button" onclick="navigateTo('manpower', 'dokumen')" data-subnav-manpower="dokumen"
                class="subnav-manpower-item w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-medium text-gray-600 hover:bg-gray-100 hover:text-gray-900 text-left focus:outline-none transition-colors">
                <span class="flex items-center gap-2">
                    <span class="w-1.5 h-1.5 rounded-full bg-gray-300 shrink-0"></span>
                    <span>Dokumen Manpower</span>
                </span>
            </button>
            <button type="button" onclick="navigateTo('manpower', 'pengajuan-permit')" data-subnav-manpower="pengajuan-permit"
                class="subnav-manpower-item w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-medium text-gray-600 hover:bg-gray-100 hover:text-gray-900 text-left focus:outline-none transition-colors">
                <span class="flex items-center gap-2">
                    <span class="w-1.5 h-1.5 rounded-full bg-gray-300 shrink-0"></span>
                    <span>Pengajuan Permit</span>
                </span>
                <span id="sidebar-permit-sub-badge" class="hidden px-1.5 py-0.5 rounded-full bg-teal-500 text-white text-[9px] font-bold leading-none">0</span>
            </button>
        </div>
    `;
    oldBtn.parentNode.replaceChild(group, oldBtn);
    if (typeof updateSidebarPermitBadge === 'function') updateSidebarPermitBadge();
}

if (typeof document !== 'undefined') {
    document.addEventListener('DOMContentLoaded', () => {
        initPantauThemeSystem();
        ensureMobileHeaderBrandLogo();
        ensureManpowerSidebarDropdownDom();
        if (typeof ensureManpowerSubViewsDom === 'function') ensureManpowerSubViewsDom();
        if (typeof ensureMasterDocLinksTabDom === 'function') ensureMasterDocLinksTabDom();
        ensureMobileNotifBellButton();
        initUniversalSearchClearButtons();
        initMobileMinimalToolbars();
        initMobileDockScrollGlass();
        initMobileKeyboardChatGuard();
        initMobileMenuHapticFeedback();
        initDesktopHoverSidebar();
        initPantauMobileNotificationsSystem();
        setTimeout(() => {
            initUniversalSearchClearButtons();
            applyRoleAccessAndNavigationUi();
            refreshPantauNotificationBell();
            scheduleMobileUserNotificationCheck(1200);
            syncWebPushSubscriptionToSupabase();
        }, 40);
    });
}

/* =====================================================================
 * STEPPER GARIS BERTAHAP PERMIT (BIB & TIA) + WATERMARK TIMESTAMP FOTO
 * ===================================================================== */
const _permitStepperExpandedStep = {};
const _permitStepperUploadingKeys = new Set();

function formatIndonesianTimestampNow(dateObj = new Date()) {
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
    const dd = String(dateObj.getDate()).padStart(2, '0');
    const mon = months[dateObj.getMonth()] || 'Jan';
    const yyyy = dateObj.getFullYear();
    const hh = String(dateObj.getHours()).padStart(2, '0');
    const mm = String(dateObj.getMinutes()).padStart(2, '0');
    const ss = String(dateObj.getSeconds()).padStart(2, '0');
    return `${dd} ${mon} ${yyyy} • ${hh}:${mm}:${ss}`;
}

function isSrjManpower(mp) {
    if (!mp) return false;
    const comp = String(mp.perusahaan || mp.company || '').trim().toUpperCase();
    const jab = String(mp.jabatan || '').trim().toUpperCase();
    return /\bSRJ\b/.test(comp) || /\bSRJ\b/.test(jab);
}

function getDocExpiryAdminHintText(docKey, docLabel, dt, ev, mp = null) {
    const k = String(docKey || '').toUpperCase();
    if ((k === 'PERMIT_BIB' || k === 'PERMIT_TIA') && isSrjManpower(mp)) {
        return 'Segera informasikan ke admin SRJ untuk perpanjangan permit';
    }
    if (!dt) return 'Informasi ke admin';
    if (k === 'LOTOTO') return 'Informasi ke admin · segera lakukan training LOTOTO';
    if (k === 'MCU') return 'Informasi ke admin · segera jadwalkan MCU ulang';
    return 'Informasi ke admin';
}

function getDocExpiryNotifMessage(docKey, docLabel, dt, ev, mp = null) {
    const isPermit = docKey === 'PERMIT_BIB' || docKey === 'PERMIT_TIA';
    const isExpired = ev && ev.level === 'mati';
    const remainLabel = ev && ev.diffDays !== null
        ? (ev.diffDays < 0 ? `Lewat ${Math.abs(ev.diffDays)} hr` : `Sisa ${ev.diffDays} hr`)
        : '';
    const timingPhrase = isExpired
        ? `sudah expired (${remainLabel})`
        : `sebentar lagi expired (${remainLabel})`;

    if (isPermit) {
        if (isSrjManpower(mp)) {
            return `${docLabel} Anda ${timingPhrase}. Segera informasikan ke admin SRJ untuk perpanjangan permit.`;
        }
        return `${docLabel} Anda ${timingPhrase}. Segera ajukan melalui Link Pengajuan di menu Profil.`;
    }
    if (docKey === 'LOTOTO') {
        return `LOTOTO Anda ${timingPhrase}. Segera informasi ke admin untuk melakukan training.`;
    }
    if (docKey === 'MCU') {
        return `Medical Check Up (MCU) Anda ${timingPhrase}. Segera informasi ke admin untuk penjadwalan MCU.`;
    }
    return `${docLabel} Anda ${timingPhrase}. Segera informasi ke admin untuk melakukan perpanjangan / training.`;
}

function buildPermitStepperInnerHtml(mp, docKey, docLabel, dt, ev) {
    const subKey = typeof normalizePermitSubKey === 'function'
        ? normalizePermitSubKey(mp?.nrp, docKey)
        : `${String(mp?.nrp || '').trim().toUpperCase()}::${docKey}`;
    const subRec = typeof getPermitSubmissionRecord === 'function'
        ? getPermitSubmissionRecord(mp?.nrp, docKey)
        : null;
    const linkCfg = typeof getPermitDocLinkConfig === 'function'
        ? getPermitDocLinkConfig(docKey)
        : { url: '', label: `Pengajuan ${docLabel}`, note: '' };

    const proofDisplayUrl = typeof resolvePermitProofDisplayUrl === 'function'
        ? resolvePermitProofDisplayUrl(subRec)
        : String(subRec?.proofUrl || subRec?._localProofPreview || '').trim();
    const proofDriveId = String(subRec?.proofDriveFileId || '').trim()
        || (typeof extractGoogleDriveFileIdFromUrl === 'function' ? extractGoogleDriveFileIdFromUrl(proofDisplayUrl) : '');
    const proofThumbFallbackAttr = proofDriveId
        ? `onerror="if(!this.dataset.fb){this.dataset.fb='1';this.src='https://drive.google.com/thumbnail?id=${encodeURIComponent(proofDriveId)}&sz=w1200';}"`
        : '';

    const progressStep = (subRec && (Number(subRec.step) >= 3 || subRec.proofUploadedAt || proofDisplayUrl))
        ? 3
        : ((subRec && (Number(subRec.step) >= 2 || subRec.linkClickedAt)) ? 2 : 1);

    if (_permitStepperExpandedStep[subKey] === undefined) {
        _permitStepperExpandedStep[subKey] = progressStep;
    }
    const expandedStep = Number(_permitStepperExpandedStep[subKey] || 0);
    const showStep3Node = progressStep >= 3;
    const isUploading = _permitStepperUploadingKeys.has(subKey);

    // Progres garis horizontal: 2 titik (0% di step 1, 100% di step 2), 3 titik (100% di step 3)
    const trackFillPct = progressStep >= 2 ? 100 : 0;

    const buildNodeBtn = (stepNum, shortLabel) => {
        const isDone = stepNum < progressStep || (stepNum === 3 && progressStep >= 3);
        const isCurrent = stepNum === progressStep && stepNum < 3;
        const isUnlocked = stepNum <= progressStep;
        const isSelected = expandedStep === stepNum;
        const stateCls = [
            'permit-step-node',
            isDone ? 'is-done' : '',
            isCurrent ? 'is-current' : '',
            isSelected ? 'is-selected' : ''
        ].filter(Boolean).join(' ');
        const dotInner = isDone
            ? '<i class="fa-solid fa-check text-[9.5px]"></i>'
            : (isCurrent ? '<span class="w-2 h-2 rounded-full bg-current"></span>' : `<span>${stepNum}</span>`);
        return `
            <button type="button"
                class="${stateCls}"
                ${isUnlocked ? '' : 'disabled'}
                onclick="togglePermitStepperNode('${escapeJsString(subKey)}', ${stepNum}, ${Number(mp.id)}, '${escapeJsString(docKey)}')"
                title="${escapeHtml(shortLabel)}">
                <span class="permit-step-dot">${dotInner}</span>
                <span class="permit-step-label">${escapeHtml(shortLabel)}</span>
            </button>
        `;
    };

    const nodesHtml = [
        buildNodeBtn(1, 'Pengajuan'),
        buildNodeBtn(2, 'Upload Bukti'),
        ...(showStep3Node ? [buildNodeBtn(3, 'Terima PPD')] : [])
    ].join('');

    const hasLinkUrl = Boolean(linkCfg.url);
    const inputId = `permit-proof-input-${subKey.replace(/[^a-zA-Z0-9_-]/g, '_')}`;

    let panelBodyHtml = '';
    if (expandedStep === 1) {
        panelBodyHtml = `
            <div class="permit-step-panel-card space-y-2">
                <div class="flex items-start justify-between gap-2">
                    <div class="min-w-0">
                        <p class="text-[12.5px] lg:text-[10.5px] font-bold text-gray-800">Tahap 1 · Pengajuan ${escapeHtml(docLabel)}</p>
                        <p class="text-[11px] lg:text-[9.5px] text-gray-500 mt-0.5 leading-snug">
                            ${hasLinkUrl
                ? (linkCfg.note ? escapeHtml(linkCfg.note) : `Klik tombol di bawah untuk mengajukan ${escapeHtml(docLabel)}, lalu lanjutkan upload bukti.`)
                : `Tautan pengajuan ${escapeHtml(docLabel)} belum diatur admin di Master Data.`}
                        </p>
                    </div>
                </div>
                <button type="button"
                    onclick="handlePermitStepLinkClick(${Number(mp.id)}, '${escapeJsString(docKey)}')"
                    class="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl ${hasLinkUrl ? 'bg-teal-500 hover:bg-teal-600 text-white shadow-xs' : 'bg-gray-100 text-gray-500 border border-gray-200'} text-[12px] lg:text-[10.5px] font-bold transition-all">
                    <i class="fa-solid fa-arrow-up-right-from-square text-[11px]"></i>
                    <span>${hasLinkUrl ? `Pengajuan ${escapeHtml(docLabel)}` : 'Tautan Belum Tersedia · Info ke Admin'}</span>
                </button>
                ${subRec?.linkClickedAt ? `<p class="text-[10px] text-emerald-600 font-medium"><i class="fa-solid fa-circle-check mr-1"></i>Tautan pengajuan sudah pernah dibuka. Anda dapat klik titik ke-2 untuk upload bukti.</p>` : ''}
            </div>
        `;
    } else if (expandedStep === 2) {
        const hasProof = Boolean(proofDisplayUrl);
        panelBodyHtml = `
            <div class="permit-step-panel-card space-y-2.5">
                <div>
                    <p class="text-[12.5px] lg:text-[10.5px] font-bold text-gray-800">Tahap 2 · Upload Bukti Pengajuan</p>
                    <p class="text-[11px] lg:text-[9.5px] text-gray-500 mt-0.5 leading-snug">
                        Unggah foto bukti pengajuan ${escapeHtml(docLabel)}. Sistem otomatis menempelkan <strong>timestamp</strong> waktu upload pada foto.
                    </p>
                </div>
                ${hasProof ? `
                <div class="flex items-center gap-2.5 p-2 rounded-xl bg-gray-50 border border-gray-200/80">
                    <img src="${escapeHtml(proofDisplayUrl)}" ${proofThumbFallbackAttr} alt="Bukti Pengajuan"
                        onclick="openPermitProofLightbox('${escapeJsString(proofDisplayUrl)}', '${escapeJsString(`${docLabel} · ${mp.nama} (${subRec?.proofTimestampText || ''})`)}')"
                        class="w-14 h-14 rounded-lg object-cover border border-gray-200 cursor-pointer shrink-0">
                    <div class="min-w-0 flex-1">
                        <p class="text-[11px] font-bold text-emerald-700 truncate">Bukti Terunggah</p>
                        <p class="text-[10px] text-gray-500 font-mono truncate">${escapeHtml(subRec?.proofTimestampText || '')}</p>
                        <button type="button"
                            onclick="openPermitProofLightbox('${escapeJsString(proofDisplayUrl)}', '${escapeJsString(`${docLabel} · ${mp.nama} (${subRec?.proofTimestampText || ''})`)}')"
                            class="mt-1 inline-flex items-center gap-1 text-[10.5px] font-semibold text-teal-600 hover:underline">
                            <i class="fa-solid fa-magnifying-glass-plus text-[9.5px]"></i><span>Lihat Foto</span>
                        </button>
                    </div>
                </div>` : ''}
                <input type="file" id="${inputId}" accept="image/*" class="hidden"
                    onchange="handlePermitProofFileSelected(event, ${Number(mp.id)}, '${escapeJsString(docKey)}')">
                <label for="${inputId}"
                    class="w-full cursor-pointer inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-teal-500 hover:bg-teal-600 text-white text-[12px] lg:text-[10.5px] font-bold shadow-xs transition-all ${isUploading ? 'opacity-70 pointer-events-none' : ''}">
                    <i class="fa-solid ${isUploading ? 'fa-spinner fa-spin' : 'fa-camera'} text-[11px]"></i>
                    <span>${isUploading ? 'Menambahkan Timestamp & Mengunggah...' : (hasProof ? 'Ganti Foto Bukti Pengajuan' : 'Upload Foto Bukti Pengajuan')}</span>
                </label>
            </div>
        `;
    } else if (expandedStep === 3 && showStep3Node) {
        const hasProof = Boolean(proofDisplayUrl);
        const reuploadInputId = `${inputId}-reupload`;
        panelBodyHtml = `
            <div class="permit-step-panel-card space-y-2">
                <div class="flex items-start gap-2.5">
                    <div class="w-8 h-8 rounded-xl ${hasProof ? 'bg-emerald-500/15 text-emerald-600 border-emerald-400/30' : 'bg-amber-500/15 text-amber-600 border-amber-400/30'} border flex items-center justify-center shrink-0 mt-0.5">
                        <i class="fa-solid ${hasProof ? 'fa-file-circle-check' : 'fa-triangle-exclamation'} text-xs"></i>
                    </div>
                    <div class="min-w-0 flex-1">
                        <p class="text-[12.5px] lg:text-[10.5px] font-bold ${hasProof ? 'text-emerald-700' : 'text-amber-700'} leading-snug">
                            ${hasProof
                                ? 'Berkas diterima PPD. Admin akan menginfokan jika permit sudah terbit.'
                                : 'Foto bukti pengajuan belum tersimpan di server. Silakan upload ulang foto bukti agar berkas lengkap.'}
                        </p>
                        ${subRec?.proofTimestampText ? `<p class="text-[10.5px] lg:text-[9px] text-gray-500 font-mono mt-1"><i class="fa-regular fa-clock mr-1"></i>Diunggah: ${escapeHtml(subRec.proofTimestampText)}</p>` : ''}
                    </div>
                </div>
                ${hasProof ? `
                <div class="flex items-center justify-between gap-2 pt-1.5 border-t border-gray-100/80">
                    <span class="text-[10px] text-gray-400">Ketuk titik 1 atau 2 untuk melihat ulang</span>
                    <button type="button"
                        onclick="openPermitProofLightbox('${escapeJsString(proofDisplayUrl)}', '${escapeJsString(`${docLabel} · ${mp.nama} (${subRec?.proofTimestampText || ''})`)}')"
                        class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-teal-50 hover:bg-teal-600 text-teal-700 hover:text-white border border-teal-200 text-[10.5px] font-semibold transition-colors shrink-0">
                        <i class="fa-solid fa-image text-[9.5px]"></i><span>Lihat Bukti</span>
                    </button>
                </div>` : `
                <div class="pt-1.5 border-t border-gray-100/80">
                    <input type="file" id="${reuploadInputId}" accept="image/*" class="hidden"
                        onchange="handlePermitProofFileSelected(event, ${Number(mp.id)}, '${escapeJsString(docKey)}')">
                    <label for="${reuploadInputId}"
                        class="w-full cursor-pointer inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-[12px] lg:text-[10.5px] font-bold shadow-xs transition-all ${isUploading ? 'opacity-70 pointer-events-none' : ''}">
                        <i class="fa-solid ${isUploading ? 'fa-spinner fa-spin' : 'fa-camera'} text-[11px]"></i>
                        <span>${isUploading ? 'Mengunggah Ulang Foto...' : 'Upload Ulang Foto Bukti'}</span>
                    </label>
                </div>`}
            </div>
        `;
    }

    return `
        <div class="permit-stepper-rail" data-stepper-nodes="${showStep3Node ? 3 : 2}">
            <div class="permit-stepper-track">
                <div class="permit-stepper-track-fill" style="width:${trackFillPct}%;"></div>
            </div>
            ${nodesHtml}
        </div>
        <div class="permit-step-panel-shell ${expandedStep > 0 ? 'is-open' : ''}">
            <div class="permit-step-panel-inner">
                ${panelBodyHtml}
            </div>
        </div>
    `;
}

function toggleProfilPermitTiaWorkflow(subKey) {
    if (!subKey) return;
    if (!window.__profilPermitTiaExpandedMap) window.__profilPermitTiaExpandedMap = {};
    window.__profilPermitTiaExpandedMap[subKey] = !window.__profilPermitTiaExpandedMap[subKey];
    if (typeof renderProfilSection === 'function') renderProfilSection();
}
window.toggleProfilPermitTiaWorkflow = toggleProfilPermitTiaWorkflow;

function buildProfilDocumentWorkflowHtml(mp, docKey, docLabel, dt, ev) {
    if (!mp) return '';
    const isPermitLinkDoc = docKey === 'PERMIT_BIB' || docKey === 'PERMIT_TIA';
    const isExpiringOrExpired = Boolean(ev && (ev.level === 'warning' || ev.level === 'kritis' || ev.level === 'mati'));
    const isEmpty = !dt;
    const isSrj = isSrjManpower(mp);

    if (isPermitLinkDoc) {
        if (isSrj) {
            if (docKey === 'PERMIT_TIA' && isEmpty) return '';
            if (!isEmpty && !isExpiringOrExpired) return '';
            const srjHintText = getDocExpiryAdminHintText(docKey, docLabel, dt, ev, mp);
            return `
                <div class="doc-admin-hint-pill">
                    <i class="fa-solid fa-circle-info text-[11px] shrink-0"></i>
                    <span>${escapeHtml(srjHintText)}</span>
                </div>
            `;
        }

        const subRec = typeof getPermitSubmissionRecord === 'function'
            ? getPermitSubmissionRecord(mp.nrp, docKey)
            : null;
        // Jika tanggal dokumen sekarang sudah AMAN (tidak mendekati expired), stepper disembunyikan
        // (kecuali ada progres aktif untuk tanggal dokumen yang sama persis dan belum selesai)
        const hasActiveSubmission = Boolean(
            subRec && (isEmpty || isExpiringOrExpired || (subRec.docDateAtSubmit && subRec.docDateAtSubmit === dt))
        );
        if (!isEmpty && !isExpiringOrExpired && !hasActiveSubmission) return '';

        const subKey = typeof normalizePermitSubKey === 'function'
            ? normalizePermitSubKey(mp.nrp, docKey)
            : `${String(mp.nrp || '').trim().toUpperCase()}::${docKey}`;

        // Permit TIA bersifat opsional: jika belum punya (!dt), selalu tertutup secara default hingga teks/panah "Permit TIA" diklik
        if (docKey === 'PERMIT_TIA' && isEmpty) {
            const expandedMap = window.__profilPermitTiaExpandedMap || {};
            const isManuallyOpened = Boolean(expandedMap[subKey]);
            if (!isManuallyOpened) return '';
        }

        return `
            <div class="permit-stepper-wrap" data-permit-stepper-key="${escapeHtml(subKey)}">
                ${buildPermitStepperInnerHtml(mp, docKey, docLabel, dt, ev)}
            </div>
        `;
    }

    // Dokumen lain (MCU, LOTOTO, SIMPOL, SIO, Sert. Ketinggian): cukup keterangan "Informasi ke admin" saat belum diisi atau mendekati/sudah expired
    if (!isEmpty && !isExpiringOrExpired) return '';
    const hintText = getDocExpiryAdminHintText(docKey, docLabel, dt, ev, mp);
    return `
        <div class="doc-admin-hint-pill">
            <i class="fa-solid fa-circle-info text-[11px] shrink-0"></i>
            <span>${escapeHtml(hintText)}</span>
        </div>
    `;
}

function refreshPermitStepperDomByKey(mpId, docKey) {
    const mp = (typeof manpowerState !== 'undefined' && Array.isArray(manpowerState))
        ? manpowerState.find(m => Number(m.id) === Number(mpId))
        : null;
    if (!mp) {
        if (typeof renderProfilSection === 'function') renderProfilSection();
        return;
    }
    const subKey = typeof normalizePermitSubKey === 'function'
        ? normalizePermitSubKey(mp.nrp, docKey)
        : `${String(mp.nrp || '').trim().toUpperCase()}::${docKey}`;
    const wrap = document.querySelector(`.permit-stepper-wrap[data-permit-stepper-key="${CSS.escape(subKey)}"]`);
    if (!wrap) {
        if (typeof renderProfilSection === 'function') renderProfilSection();
        return;
    }
    const docLabel = docKey === 'PERMIT_BIB' ? 'Permit BIB' : (docKey === 'PERMIT_TIA' ? 'Permit TIA' : docKey);
    const dt = mp.docs?.[docKey] || '';
    const ev = typeof evaluateDocumentStatus === 'function' ? evaluateDocumentStatus(docKey, dt) : null;
    wrap.innerHTML = buildPermitStepperInnerHtml(mp, docKey, docLabel, dt, ev);
}

function togglePermitStepperNode(subKey, stepNum, mpId, docKey) {
    if (typeof triggerMobileMenuHaptic === 'function') triggerMobileMenuHaptic(10);
    const curr = Number(_permitStepperExpandedStep[subKey] || 0);
    _permitStepperExpandedStep[subKey] = (curr === stepNum) ? 0 : stepNum;
    refreshPermitStepperDomByKey(mpId, docKey);
}

function handlePermitStepLinkClick(mpId, docKey) {
    if (typeof triggerMobileMenuHaptic === 'function') triggerMobileMenuHaptic(12);
    const mp = (typeof manpowerState !== 'undefined' && Array.isArray(manpowerState))
        ? manpowerState.find(m => Number(m.id) === Number(mpId))
        : null;
    if (!mp) return;

    if (isSrjManpower(mp)) {
        if (typeof showToast === 'function') {
            showToast('Segera informasikan ke admin SRJ untuk perpanjangan permit.', 'info');
        }
        return;
    }

    const docLabel = docKey === 'PERMIT_BIB' ? 'Permit BIB' : 'Permit TIA';
    const linkCfg = typeof getPermitDocLinkConfig === 'function' ? getPermitDocLinkConfig(docKey) : { url: '' };
    if (!linkCfg.url) {
        if (typeof showToast === 'function') {
            showToast(`Link pengajuan ${docLabel} belum diatur oleh admin. Silakan informasi ke admin.`, 'info');
        }
        return;
    }

    // Buka link pengajuan di tab baru
    try {
        window.open(linkCfg.url, '_blank', 'noopener,noreferrer');
    } catch (_) { /* abaikan */ }

    const subKey = typeof normalizePermitSubKey === 'function'
        ? normalizePermitSubKey(mp.nrp, docKey)
        : `${String(mp.nrp || '').trim().toUpperCase()}::${docKey}`;
    const prevRec = typeof getPermitSubmissionRecord === 'function' ? getPermitSubmissionRecord(mp.nrp, docKey) : null;
    const nextStep = Math.max(2, Number(prevRec?.step) || 1);

    if (typeof upsertPermitSubmissionRecord === 'function') {
        upsertPermitSubmissionRecord(mp.nrp, docKey, {
            mpId: mp.id,
            nama: mp.nama || '',
            docDateAtSubmit: mp.docs?.[docKey] || '',
            step: nextStep,
            linkClickedAt: prevRec?.linkClickedAt || new Date().toISOString()
        });
    }

    // Otomatis sembunyikan teks titik 1 & munculkan titik 2 (Upload Bukti) dengan animasi
    _permitStepperExpandedStep[subKey] = nextStep >= 3 ? 3 : 2;
    refreshPermitStepperDomByKey(mp.id, docKey);
}

function stampPermitProofPhotoWithTimestamp(file, meta = {}) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('Gagal membaca file foto.'));
        reader.onload = () => {
            const img = new Image();
            img.onerror = () => reject(new Error('Format gambar tidak dapat dimuat.'));
            img.onload = () => {
                try {
                    const maxSide = 1280;
                    let w = img.naturalWidth || img.width || 800;
                    let h = img.naturalHeight || img.height || 600;
                    const scale = Math.min(1, maxSide / Math.max(w, h));
                    w = Math.max(320, Math.round(w * scale));
                    h = Math.max(240, Math.round(h * scale));

                    const canvas = document.createElement('canvas');
                    canvas.width = w;
                    canvas.height = h;
                    const ctx = canvas.getContext('2d');
                    ctx.drawImage(img, 0, 0, w, h);

                    const tsText = meta.timestampText || formatIndonesianTimestampNow(new Date());
                    const docLabel = String(meta.docLabel || 'PERMIT').toUpperCase();
                    const identityLine = `BUKTI ${docLabel} • ${meta.nrp || '-'} · ${String(meta.nama || '').toUpperCase()}`;

                    const padX = Math.max(14, Math.round(w * 0.022));
                    const padY = Math.max(10, Math.round(h * 0.018));
                    const fontSize1 = Math.max(15, Math.min(28, Math.round(w * 0.026)));
                    const fontSize2 = Math.max(12, Math.min(20, Math.round(w * 0.018)));

                    ctx.font = `700 ${fontSize1}px Inter, system-ui, -apple-system, sans-serif`;
                    const w1 = ctx.measureText(tsText).width;
                    ctx.font = `600 ${fontSize2}px Inter, system-ui, -apple-system, sans-serif`;
                    const w2 = ctx.measureText(identityLine).width;

                    const boxW = Math.min(w - padX * 2, Math.max(w1, w2) + padX * 2 + 12);
                    const boxH = fontSize1 + fontSize2 + padY * 2 + 8;
                    const boxX = padX;
                    const boxY = h - boxH - padY;

                    // Latar stamp gelap semi-transparan dengan sudut membulat & aksen teal
                    const r = 10;
                    ctx.save();
                    ctx.fillStyle = 'rgba(15, 23, 42, 0.80)';
                    ctx.beginPath();
                    ctx.moveTo(boxX + r, boxY);
                    ctx.lineTo(boxX + boxW - r, boxY);
                    ctx.quadraticCurveTo(boxX + boxW, boxY, boxX + boxW, boxY + r);
                    ctx.lineTo(boxX + boxW, boxY + boxH - r);
                    ctx.quadraticCurveTo(boxX + boxW, boxY + boxH, boxX + boxW - r, boxY + boxH);
                    ctx.lineTo(boxX + r, boxY + boxH);
                    ctx.quadraticCurveTo(boxX, boxY + boxH, boxX, boxY + boxH - r);
                    ctx.lineTo(boxX, boxY + r);
                    ctx.quadraticCurveTo(boxX, boxY, boxX + r, boxY);
                    ctx.closePath();
                    ctx.fill();

                    // Garis aksen kiri emerald/teal
                    ctx.fillStyle = '#14B8A6';
                    ctx.fillRect(boxX + 4, boxY + 6, 4, boxH - 12);

                    ctx.textBaseline = 'top';
                    ctx.fillStyle = '#FFFFFF';
                    ctx.font = `700 ${fontSize1}px Inter, system-ui, -apple-system, sans-serif`;
                    ctx.fillText(tsText, boxX + padX + 4, boxY + padY, boxW - padX * 2);

                    ctx.fillStyle = '#99F6E4';
                    ctx.font = `600 ${fontSize2}px Inter, system-ui, -apple-system, sans-serif`;
                    ctx.fillText(identityLine, boxX + padX + 4, boxY + padY + fontSize1 + 6, boxW - padX * 2);
                    ctx.restore();

                    const stampedDataUrl = canvas.toDataURL('image/jpeg', 0.84);

                    // Versi ringan untuk fallback lokal bila upload Drive gagal / offline
                    const thumbCanvas = document.createElement('canvas');
                    const tScale = Math.min(1, 640 / Math.max(w, h));
                    thumbCanvas.width = Math.max(240, Math.round(w * tScale));
                    thumbCanvas.height = Math.max(180, Math.round(h * tScale));
                    thumbCanvas.getContext('2d').drawImage(canvas, 0, 0, thumbCanvas.width, thumbCanvas.height);
                    const localFallbackDataUrl = thumbCanvas.toDataURL('image/jpeg', 0.68);

                    resolve({ stampedDataUrl, localFallbackDataUrl, timestampText: tsText });
                } catch (err) {
                    reject(err);
                }
            };
            img.src = String(reader.result || '');
        };
        reader.readAsDataURL(file);
    });
}

async function handlePermitProofFileSelected(event, mpId, docKey) {
    const file = event?.target?.files?.[0];
    if (!file) return;
    if (event?.target) event.target.value = '';

    const mp = (typeof manpowerState !== 'undefined' && Array.isArray(manpowerState))
        ? manpowerState.find(m => Number(m.id) === Number(mpId))
        : null;
    if (!mp) return;

    const docLabel = docKey === 'PERMIT_BIB' ? 'Permit BIB' : 'Permit TIA';
    const subKey = typeof normalizePermitSubKey === 'function'
        ? normalizePermitSubKey(mp.nrp, docKey)
        : `${String(mp.nrp || '').trim().toUpperCase()}::${docKey}`;

    _permitStepperUploadingKeys.add(subKey);
    refreshPermitStepperDomByKey(mp.id, docKey);

    try {
        if (typeof isGasConfigured !== 'function' || !isGasConfigured() || typeof uploadMediaToGas !== 'function') {
            if (typeof showToast === 'function') {
                showToast('Server penyimpanan foto (GAS Drive) belum aktif. Hubungi Admin.', 'error');
            }
            return;
        }

        const now = new Date();
        const tsText = formatIndonesianTimestampNow(now);
        const { stampedDataUrl, timestampText } = await stampPermitProofPhotoWithTimestamp(file, {
            docLabel,
            nrp: mp.nrp,
            nama: mp.nama,
            timestampText: tsText
        });

        const prevRec = typeof getPermitSubmissionRecord === 'function' ? getPermitSubmissionRecord(mp.nrp, docKey) : null;
        let finalProofUrl = '';
        let driveFileId = '';
        let mediaCode = '';
        let lastUploadErr = '';

        const attemptUpload = async () => {
            const safeSlug = `${docKey}_${String(mp.nrp || '').replace(/[^a-zA-Z0-9]/g, '')}_${Date.now()}.jpg`;
            return await uploadMediaToGas({
                module: 'PERMIT_PENGAJUAN',
                refId: subKey,
                nrp: String(mp.nrp || ''),
                label: `Bukti Pengajuan ${docLabel} (${timestampText})`,
                fileName: safeSlug,
                mimeType: 'image/jpeg',
                dataUrl: stampedDataUrl,
                uploadedBy: mp.nama || mp.nrp || 'Karyawan',
                oldFileId: prevRec?.proofDriveFileId || ''
            });
        };

        for (let attempt = 1; attempt <= 2; attempt++) {
            try {
                const upRes = await attemptUpload();
                driveFileId = String(upRes?.fileId || '').trim();
                mediaCode = String(upRes?.mediaCode || '').trim();
                const rawLink = String(upRes?.viewUrl || upRes?.driveUrl || '').trim();
                finalProofUrl = (rawLink && /^https?:\/\//i.test(rawLink))
                    ? rawLink
                    : (driveFileId ? `https://lh3.googleusercontent.com/d/${encodeURIComponent(driveFileId)}=w1600` : '');
                if (finalProofUrl) break;
                lastUploadErr = 'Server Drive tidak mengembalikan link foto.';
            } catch (uploadErr) {
                lastUploadErr = String(uploadErr?.message || uploadErr || 'Koneksi gagal');
                console.warn(`Upload Drive bukti pengajuan (percobaan ${attempt}) gagal:`, uploadErr);
                if (attempt === 1) {
                    await new Promise(r => setTimeout(r, 800));
                }
            }
        }

        if (!finalProofUrl || !/^https?:\/\//i.test(finalProofUrl)) {
            if (!prevRec || Number(prevRec.step || 1) < 3) {
                _permitStepperExpandedStep[subKey] = 2;
            }
            if (typeof showToast === 'function') {
                showToast(`Upload foto bukti ${docLabel} ke Google Drive gagal (${lastUploadErr || 'periksa koneksi'}). Status belum diubah ke Terima PPD, silakan upload ulang.`, 'error');
            }
            return;
        }

        if (typeof upsertPermitSubmissionRecord === 'function') {
            upsertPermitSubmissionRecord(mp.nrp, docKey, {
                mpId: mp.id,
                nama: mp.nama || '',
                docDateAtSubmit: mp.docs?.[docKey] || '',
                step: 3,
                linkClickedAt: prevRec?.linkClickedAt || now.toISOString(),
                proofUploadedAt: now.toISOString(),
                proofTimestampText: timestampText,
                proofUrl: finalProofUrl,
                _localProofPreview: '',
                proofDriveFileId: driveFileId,
                proofMediaCode: mediaCode
            });
        }

        // Otomatis sembunyikan titik 1 & 2, lalu munculkan titik 3 (Berkas terima PPD...)
        _permitStepperExpandedStep[subKey] = 3;
        if (typeof triggerMobileMenuHaptic === 'function') triggerMobileMenuHaptic(15);
        if (typeof showToast === 'function') {
            showToast(`Bukti pengajuan ${docLabel} ber-timestamp berhasil diunggah.`, 'success');
        }
    } catch (err) {
        console.error('Gagal memproses bukti pengajuan:', err);
        if (typeof showToast === 'function') showToast('Gagal memproses foto bukti pengajuan.', 'error');
    } finally {
        _permitStepperUploadingKeys.delete(subKey);
        refreshPermitStepperDomByKey(mp.id, docKey);
    }
}

/* =====================================================================
 * SISTEM NOTIFIKASI HP (BERANDA BARU + DOKUMEN AKAN/SUDAH EXPIRED)
 * ===================================================================== */
const PANTAU_NOTIF_SEEN_INFO_KEY = 'pantau_se_notif_seen_info_v1';
const PANTAU_NOTIF_SENT_DOC_KEY = 'pantau_se_notif_sent_doc_v2';
const PANTAU_NOTIF_READ_KEY = 'pantau_se_notif_read_ids_v1';
const PANTAU_NOTIF_DISMISSED_KEY = 'pantau_se_notif_dismissed_ids_v1';
let _pantauNotifCheckTimer = 0;
let _pantauNotifInitDone = false;

function getActiveRegisteredManpowerForNotif() {
    if (typeof getActiveProfileDataContext === 'function') {
        const ctx = getActiveProfileDataContext();
        if (ctx && ctx.matchedMp) return ctx.matchedMp;
    }
    const sess = typeof getPantauAuthSession === 'function' ? getPantauAuthSession() : null;
    const nrp = String(sess?.nrp || '').trim().toLowerCase();
    if (!nrp || typeof manpowerState === 'undefined' || !Array.isArray(manpowerState)) return null;
    return manpowerState.find(m => String(m.nrp || '').trim().toLowerCase() === nrp) || null;
}

function getNotifUserStorageSuffix() {
    const mp = getActiveRegisteredManpowerForNotif();
    if (mp?.nrp) return String(mp.nrp).trim().toUpperCase();
    const sess = typeof getPantauAuthSession === 'function' ? getPantauAuthSession() : null;
    return String(sess?.nrp || sess?.profileKey || 'GUEST').trim().toUpperCase();
}

function readJsonStorageSafe(key, fallback) {
    try {
        const raw = localStorage.getItem(key);
        if (!raw) return fallback;
        const parsed = JSON.parse(raw);
        return (parsed && typeof parsed === 'object') ? parsed : fallback;
    } catch (_) {
        return fallback;
    }
}

function writeJsonStorageSafe(key, obj) {
    try { localStorage.setItem(key, JSON.stringify(obj)); } catch (_) { /* abaikan */ }
}

function buildActiveNotificationsListForUser() {
    const items = [];
    const mp = getActiveRegisteredManpowerForNotif();
    const userKey = getNotifUserStorageSuffix();
    const readMap = readJsonStorageSafe(PANTAU_NOTIF_READ_KEY, {});
    const userReadIds = new Set(Array.isArray(readMap[userKey]) ? readMap[userKey] : []);
    const dismissedMap = readJsonStorageSafe(PANTAU_NOTIF_DISMISSED_KEY, {});
    const userDismissedIds = new Set(Array.isArray(dismissedMap[userKey]) ? dismissedMap[userKey] : []);

    // 0. Notifikasi Permintaan Approval P2H Siaga (khusus GL yang dituju oleh operator)
    const pendingP2hList = typeof getPendingP2hRecordsForCurrentGl === 'function'
        ? getPendingP2hRecordsForCurrentGl()
        : [];
    pendingP2hList.forEach(rec => {
        if (!rec || !rec.id) return;
        const notifId = `p2h::${rec.id}`;
        if (userDismissedIds.has(notifId)) return;
        const tglDisp = typeof formatP2hDateDisplay === 'function'
            ? formatP2hDateDisplay(rec.tanggal)
            : String(rec.tanggal || '');
        const shiftDisp = Number(rec.shift) === 2 ? 'Shift II' : 'Shift I';
        items.push({
            id: notifId,
            type: 'p2h',
            p2hId: String(rec.id),
            severity: rec.readinessStatus === 'TIDAK SIAP OPERASI' ? 'mati' : 'warning',
            title: `Approval P2H Siaga · ${rec.unitCode}`,
            body: `${rec.operatorNama || 'Operator'} meminta approval P2H unit ${rec.unitCode} (${rec.readinessStatus || 'Siap Operasi'}).`,
            timeLabel: `${tglDisp} • ${shiftDisp}`,
            unread: !userReadIds.has(notifId)
        });
    });

    // 1. Notifikasi Masa Berlaku Dokumen milik NRP terdaftar (muncul saat sudah mulai kuning / peringatan)
    if (mp) {
        const allowedDocs = typeof getAllowedDocsForRole === 'function' ? getAllowedDocsForRole(mp.jabatan) : [];
        const docLabels = {
            PERMIT_BIB: 'Permit BIB',
            PERMIT_TIA: 'Permit TIA',
            MCU: 'Medical Check Up (MCU)',
            LOTOTO: 'LOTOTO',
            SIMPOL: 'SIMPOL',
            SIO: 'SIO',
            KETINGGIAN: 'Sert. Ketinggian'
        };
        const todayIso = typeof getTodayISO === 'function' ? getTodayISO() : new Date().toISOString().slice(0, 10);

        allowedDocs.forEach(docKey => {
            const dt = docKey === 'MCU'
                ? (typeof getEffectiveMcuDate === 'function' ? getEffectiveMcuDate(mp) : (mp.docs?.MCU || ''))
                : (mp.docs?.[docKey] || '');
            if (!dt) return;
            const ev = typeof evaluateDocumentStatus === 'function' ? evaluateDocumentStatus(docKey, dt) : null;
            if (!ev || !['warning', 'kritis', 'mati'].includes(ev.level)) return;

            const isPermitLink = (docKey === 'PERMIT_BIB' || docKey === 'PERMIT_TIA') && !isSrjManpower(mp);
            if (isPermitLink && typeof getPermitSubmissionRecord === 'function') {
                const sub = getPermitSubmissionRecord(mp.nrp, docKey);
                if (sub && Number(sub.step) >= 3 && (!sub.docDateAtSubmit || sub.docDateAtSubmit === dt)) return;
            }

            const label = docLabels[docKey] || docKey;
            const notifId = isPermitLink
                ? `doc::${mp.nrp}::${docKey}::${dt}::${todayIso}`
                : `doc::${mp.nrp}::${docKey}::${dt}::${(ev.diffDays !== null && ev.diffDays <= 10) ? 'h10' : 'warn'}`;
            if (userDismissedIds.has(notifId)) return;

            const body = getDocExpiryNotifMessage(docKey, label, dt, ev, mp);
            items.push({
                id: notifId,
                type: 'doc',
                docKey,
                severity: ev.level,
                title: ev.level === 'mati' ? `${label} Expired` : `${label} Akan Expired`,
                body,
                timeLabel: ev.subText || '',
                unread: !userReadIds.has(notifId)
            });
        });
    }

    // 2. Notifikasi Informasi Terbaru dari Beranda
    const posts = (typeof informasiState !== 'undefined' && Array.isArray(informasiState)) ? informasiState : [];
    const activeProf = typeof getActiveUserProfile === 'function' ? getActiveUserProfile() : null;
    const visiblePosts = posts
        .filter(p => p && p.id && (!activeProf || typeof isInfoVisibleToProfile !== 'function' || isInfoVisibleToProfile(p, activeProf)))
        .slice(0, 8);

    visiblePosts.forEach(p => {
        const notifId = `info::${p.id}`;
        if (userDismissedIds.has(notifId)) return;
        items.push({
            id: notifId,
            type: 'info',
            infoId: Number(p.id),
            severity: 'info',
            title: `Info Beranda [${p.kategori || 'Umum'}]`,
            body: String(p.judul || '').trim() || 'Ada informasi baru di Beranda.',
            timeLabel: p.tanggal ? (typeof formatDateID === 'function' ? formatDateID(p.tanggal) : p.tanggal) : '',
            unread: !userReadIds.has(notifId)
        });
    });

    return items;
}

async function dispatchSystemMobileNotification(title, body, dataPayload = {}) {
    if (typeof window === 'undefined' || typeof Notification === 'undefined') return false;
    if (Notification.permission !== 'granted') return false;

    const options = {
        body: String(body || ''),
        icon: './icons/icon-192.png',
        badge: './icons/icon-192.png',
        tag: String(dataPayload.tag || `pantau-se-${Date.now()}`),
        renotify: false,
        vibrate: [80, 40, 80],
        data: dataPayload
    };

    try {
        if ('serviceWorker' in navigator) {
            const reg = await navigator.serviceWorker.getRegistration();
            if (reg && typeof reg.showNotification === 'function') {
                await reg.showNotification(title, options);
                return true;
            }
        }
    } catch (_) { /* fallback ke new Notification */ }

    try {
        const n = new Notification(title, options);
        n.onclick = () => {
            try { window.focus(); } catch (_) { }
            handlePantauNotificationNavigation(dataPayload);
            n.close();
        };
        return true;
    } catch (_) {
        return false;
    }
}

function handlePantauNotificationNavigation(dataPayload = {}) {
    if (!dataPayload || typeof navigateTo !== 'function') return;
    if (dataPayload.targetSection === 'profil') {
        navigateTo('profil');
    } else if (dataPayload.targetSection === 'utilitas-p2h') {
        navigateTo('utilitas', 'p2h');
    } else if (dataPayload.targetSection === 'informasi') {
        navigateTo('informasi');
        if (dataPayload.infoId && typeof openInformasiChatView === 'function') {
            setTimeout(() => openInformasiChatView(Number(dataPayload.infoId)), 150);
        }
    }
}

function notifyMobileNewBerandaPost(post) {
    if (!post || !post.id) return;
    const mp = getActiveRegisteredManpowerForNotif();
    const userKey = getNotifUserStorageSuffix();
    const seenMap = readJsonStorageSafe(PANTAU_NOTIF_SEEN_INFO_KEY, {});
    const lastSeenId = Number(seenMap[userKey] || 0);
    const numId = Number(post.id) || 0;

    if (numId > lastSeenId) {
        seenMap[userKey] = numId;
        writeJsonStorageSafe(PANTAU_NOTIF_SEEN_INFO_KEY, seenMap);
        if (mp) {
            dispatchSystemMobileNotification(
                `PANTAU SE · Info Baru [${post.kategori || 'Beranda'}]`,
                post.judul || 'Ada informasi baru di Beranda.',
                { targetSection: 'informasi', infoId: numId, tag: `info-${numId}` }
            );
        }
    }
    refreshPantauNotificationBell();
}

function runMobileUserNotificationCheck() {
    refreshPantauNotificationBell();
    const mp = getActiveRegisteredManpowerForNotif();
    if (!mp) return;

    const userKey = getNotifUserStorageSuffix();
    const todayIso = typeof getTodayISO === 'function' ? getTodayISO() : new Date().toISOString().slice(0, 10);

    // 1. Cek informasi baru di Beranda dibanding terakhir dilihat user
    const posts = (typeof informasiState !== 'undefined' && Array.isArray(informasiState)) ? informasiState : [];
    const activeProf = typeof getActiveUserProfile === 'function' ? getActiveUserProfile() : null;
    const visiblePosts = posts.filter(p => p && Number(p.id) > 0 && Number(p.id) < 1e12 && (!activeProf || typeof isInfoVisibleToProfile !== 'function' || isInfoVisibleToProfile(p, activeProf)));
    if (visiblePosts.length > 0) {
        const maxPostId = Math.max(...visiblePosts.map(p => Number(p.id) || 0));
        const seenMap = readJsonStorageSafe(PANTAU_NOTIF_SEEN_INFO_KEY, {});
        const prevMaxId = Number(seenMap[userKey] || 0);
        if (prevMaxId === 0) {
            // Baseline pertama kali login agar tidak spam riwayat lama
            seenMap[userKey] = maxPostId;
            writeJsonStorageSafe(PANTAU_NOTIF_SEEN_INFO_KEY, seenMap);
        } else if (maxPostId > prevMaxId) {
            const newest = visiblePosts.find(p => Number(p.id) === maxPostId) || visiblePosts[0];
            seenMap[userKey] = maxPostId;
            writeJsonStorageSafe(PANTAU_NOTIF_SEEN_INFO_KEY, seenMap);
            dispatchSystemMobileNotification(
                `PANTAU SE · Info Baru [${newest.kategori || 'Beranda'}]`,
                newest.judul || 'Ada pengumuman baru di Beranda.',
                { targetSection: 'informasi', infoId: maxPostId, tag: `info-${maxPostId}` }
            );
        }
    }

    // 2. Cek dokumen milik NRP terdaftar yang sudah mulai kuning / peringatan (<= warn):
    //    - Permit BIB & Permit TIA (ada pengajuan link): jika belum mengajukan (step < 3), muncul kembali besoknya (jeda 1 hari).
    //    - Dokumen tanpa link pengajuan (MCU, LOTOTO, SIMPOL, SIO, Ketinggian): cukup 1x saat masuk kuning, lalu 1x lagi saat <= 10 hari sebelum exp.
    const allowedDocs = typeof getAllowedDocsForRole === 'function' ? getAllowedDocsForRole(mp.jabatan) : [];
    const docLabels = {
        PERMIT_BIB: 'Permit BIB',
        PERMIT_TIA: 'Permit TIA',
        MCU: 'Medical Check Up (MCU)',
        LOTOTO: 'LOTOTO',
        SIMPOL: 'SIMPOL',
        SIO: 'SIO',
        KETINGGIAN: 'Sert. Ketinggian'
    };
    const sentMap = readJsonStorageSafe(PANTAU_NOTIF_SENT_DOC_KEY, {});
    let sentChanged = false;

    const diffIsoDays = (aIso, bIso) => {
        if (!aIso || !bIso) return null;
        const da = new Date(`${aIso}T00:00:00`);
        const db = new Date(`${bIso}T00:00:00`);
        if (isNaN(da.getTime()) || isNaN(db.getTime())) return null;
        return Math.round((da - db) / 86400000);
    };

    allowedDocs.forEach(docKey => {
        const dt = docKey === 'MCU'
            ? (typeof getEffectiveMcuDate === 'function' ? getEffectiveMcuDate(mp) : (mp.docs?.MCU || ''))
            : (mp.docs?.[docKey] || '');
        if (!dt) return;
        const ev = typeof evaluateDocumentStatus === 'function' ? evaluateDocumentStatus(docKey, dt) : null;
        if (!ev || !['warning', 'kritis', 'mati'].includes(ev.level)) return;

        const isPermitLink = (docKey === 'PERMIT_BIB' || docKey === 'PERMIT_TIA') && !isSrjManpower(mp);
        const logKey = `${userKey}::${docKey}::${dt}`;
        const prevLog = (sentMap[logKey] && typeof sentMap[logKey] === 'object') ? sentMap[logKey] : {};

        let shouldSend = false;
        let mark10d = false;

        if (isPermitLink) {
            const sub = typeof getPermitSubmissionRecord === 'function' ? getPermitSubmissionRecord(mp.nrp, docKey) : null;
            const alreadySubmitted = Boolean(sub && Number(sub.step) >= 3 && (!sub.docDateAtSubmit || sub.docDateAtSubmit === dt));
            if (!alreadySubmitted) {
                if (!prevLog.lastSentDate) {
                    shouldSend = true;
                } else {
                    const gapDays = diffIsoDays(todayIso, prevLog.lastSentDate);
                    if (gapDays !== null && gapDays >= 1) shouldSend = true;
                }
            }
        } else {
            const isWithin10d = ev.diffDays !== null && ev.diffDays <= 10;
            if (!prevLog.firstSentDate) {
                shouldSend = true;
                if (isWithin10d) mark10d = true;
            } else if (isWithin10d && !prevLog.sent10dDate) {
                shouldSend = true;
                mark10d = true;
            }
        }

        if (!shouldSend) return;

        const label = docLabels[docKey] || docKey;
        const msg = getDocExpiryNotifMessage(docKey, label, dt, ev, mp);
        sentMap[logKey] = {
            firstSentDate: prevLog.firstSentDate || todayIso,
            lastSentDate: todayIso,
            sent10dDate: mark10d ? todayIso : (prevLog.sent10dDate || '')
        };
        sentChanged = true;
        dispatchSystemMobileNotification(
            ev.level === 'mati' ? `PANTAU SE · ${label} Expired` : `PANTAU SE · Pengingat ${label}`,
            msg,
            { targetSection: 'profil', docKey, tag: `doc-${userKey}-${docKey}-${todayIso}` }
        );
    });

    if (sentChanged) writeJsonStorageSafe(PANTAU_NOTIF_SENT_DOC_KEY, sentMap);
}

function urlBase64ToUint8Array(base64String) {
    const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    const rawData = window.atob(base64);
    const outputArray = new Uint8Array(rawData.length);
    for (let i = 0; i < rawData.length; ++i) outputArray[i] = rawData.charCodeAt(i);
    return outputArray;
}

async function syncWebPushSubscriptionToSupabase() {
    if (typeof window === 'undefined' || typeof Notification === 'undefined') return null;
    if (Notification.permission !== 'granted') return null;
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) return null;

    const mp = getActiveRegisteredManpowerForNotif();
    const sess = typeof getPantauAuthSession === 'function' ? getPantauAuthSession() : null;
    const nrp = String(mp?.nrp || sess?.nrp || '').trim().toUpperCase();
    if (!nrp) return null;

    const cfg = typeof getPantauSeConfig === 'function' ? getPantauSeConfig() : (window.PANTAU_SE_CONFIG || {});
    const vapidPublicKey = String(cfg.VAPID_PUBLIC_KEY || localStorage.getItem('pantau_se_vapid_public_key_v1') || '').trim();
    if (!vapidPublicKey) return null;

    try {
        const reg = await navigator.serviceWorker.ready;
        let sub = await reg.pushManager.getSubscription();
        if (!sub) {
            sub = await reg.pushManager.subscribe({
                userVisibleOnly: true,
                applicationServerKey: urlBase64ToUint8Array(vapidPublicKey)
            });
        }
        const json = sub.toJSON ? sub.toJSON() : null;
        if (!json || !json.endpoint || !json.keys?.p256dh || !json.keys?.auth) return null;
        if (typeof pushWebPushSubscriptionToSupabase === 'function') {
            await pushWebPushSubscriptionToSupabase({
                endpoint: json.endpoint,
                nrp,
                nama: mp?.nama || sess?.nama || '',
                role: typeof getNormalizedAccessRole === 'function' ? getNormalizedAccessRole() : 'karyawan',
                p256dh: json.keys.p256dh,
                auth: json.keys.auth,
                userAgent: navigator.userAgent || ''
            });
        }
        return json;
    } catch (err) {
        console.warn('Info registrasi Web Push:', err);
        return null;
    }
}

function scheduleMobileUserNotificationCheck(delayMs = 900) {
    if (_pantauNotifCheckTimer) clearTimeout(_pantauNotifCheckTimer);
    _pantauNotifCheckTimer = setTimeout(() => {
        _pantauNotifCheckTimer = 0;
        runMobileUserNotificationCheck();
    }, delayMs);
}

async function requestPantauMobileNotifPermission() {
    if (typeof triggerMobileMenuHaptic === 'function') triggerMobileMenuHaptic(12);
    if (typeof Notification === 'undefined') {
        if (typeof showToast === 'function') showToast('Perangkat/browser ini belum mendukung notifikasi web.', 'info');
        return 'unsupported';
    }
    try {
        const perm = await Notification.requestPermission();
        if (perm === 'granted') {
            if (typeof showToast === 'function') showToast('Notifikasi HP berhasil diaktifkan!', 'success');
            syncWebPushSubscriptionToSupabase();
            runMobileUserNotificationCheck();
        } else if (perm === 'denied') {
            if (typeof showToast === 'function') showToast('Izin notifikasi diblokir. Aktifkan melalui pengaturan situs di browser HP.', 'info');
        }
        refreshPantauNotificationBell();
        if (typeof currentSection !== 'undefined' && currentSection === 'profil' && typeof renderProfilSection === 'function') {
            renderProfilSection();
        }
        renderPantauNotifDrawerContent();
        return perm;
    } catch (_) {
        return 'default';
    }
}

function ensureMobileNotifBellButton() {
    if (typeof document === 'undefined') return null;
    let btn = document.getElementById('btn-mobile-notif-bell');
    const header = document.querySelector('#app-main-shell > header');
    const submenuBtn = document.getElementById('btn-mobile-submenu-drawer');
    const syncIcon = document.getElementById('sync-icon');
    const syncBtn = syncIcon?.closest('button') || document.getElementById('btn-sync-cloud');
    const datePill = document.getElementById('current-date-pill');
    const rightActions = submenuBtn?.parentElement
        || syncBtn?.parentElement
        || datePill?.parentElement
        || (header ? Array.from(header.children).find(el => el.id !== 'mobile-header-brand-center' && el !== header.firstElementChild) : null);
    if (!rightActions) return null;

    if (!btn) {
        btn = document.createElement('button');
        btn.type = 'button';
        btn.id = 'btn-mobile-notif-bell';
        btn.title = 'Notifikasi Informasi & Masa Berlaku Dokumen';
        btn.setAttribute('onclick', 'togglePantauNotifDrawer()');
        btn.className = 'w-8 h-8 rounded-xl bg-transparent border-0 text-gray-700 inline-flex items-center justify-center transition-colors shrink-0';
        btn.innerHTML = '<i class="fa-regular fa-bell text-xs"></i><span id="mobile-notif-badge" class="hidden">0</span>';
    }

    // Pastikan tombol lonceng selalu berada tepat sebelum tombol garis 3 (#btn-mobile-submenu-drawer)
    if (submenuBtn && submenuBtn.parentNode === rightActions) {
        if (btn.parentElement !== rightActions || btn.nextElementSibling !== submenuBtn) {
            rightActions.insertBefore(btn, submenuBtn);
        }
    } else if (btn.parentElement !== rightActions) {
        rightActions.appendChild(btn);
    }
    return btn;
}

function ensurePureAdminOnlineButton() {
    if (typeof document === 'undefined') return null;
    const isPureAdmin = typeof isPureBuiltInAdminSession === 'function' && isPureBuiltInAdminSession();
    let btn = document.getElementById('btn-pure-admin-online');
    if (!isPureAdmin) {
        if (btn) btn.remove();
        closePureAdminOnlineDropdown();
        closePureAdminOnlineModal();
        return null;
    }

    const bellBtn = document.getElementById('btn-mobile-notif-bell');
    const rightActions = bellBtn?.parentElement
        || document.getElementById('btn-mobile-submenu-drawer')?.parentElement
        || document.getElementById('sync-icon')?.closest('button')?.parentElement
        || document.getElementById('current-date-pill')?.parentElement;
    if (!rightActions) return null;

    if (!btn) {
        btn = document.createElement('button');
        btn.type = 'button';
        btn.id = 'btn-pure-admin-online';
        btn.title = 'Pengguna yang sedang membuka aplikasi';
        btn.setAttribute('onclick', 'togglePureAdminOnlineDropdown(event)');
        btn.className = 'h-8 px-2.5 rounded-xl bg-emerald-500/12 hover:bg-emerald-500/20 border border-emerald-500/30 text-emerald-600 inline-flex items-center gap-1.5 text-[11px] font-bold transition-colors shrink-0 cursor-pointer';
        btn.innerHTML = '<span class="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0"></span><span id="pure-admin-online-count" class="font-mono leading-none">0</span>';
    }

    if (bellBtn && bellBtn.parentNode === rightActions) {
        if (btn.parentElement !== rightActions || btn.nextElementSibling !== bellBtn) {
            rightActions.insertBefore(btn, bellBtn);
        }
    } else if (btn.parentElement !== rightActions) {
        rightActions.appendChild(btn);
    }
    return btn;
}

function renderPureAdminOnlineDropdownContent() {
    const dd = document.getElementById('pure-admin-online-dropdown');
    if (!dd) return;
    const names = typeof getPantauLiveOnlineNames === 'function' ? getPantauLiveOnlineNames() : [];
    const topTen = names.slice(0, 10);
    const hasMore = names.length > 10;
    const isDark = document.documentElement.getAttribute('data-pantau-theme') === 'obsidian-glass';
    const titleColor = isDark ? '#F5F5F7' : '#0F172A';
    const itemColor = isDark ? '#F4F4F5' : '#1E293B';
    const dividerColor = isDark ? 'rgba(255, 255, 255, 0.10)' : '#E2E8F0';
    const emptyColor = isDark ? '#9CA3AF' : '#64748B';
    const moreBg = isDark ? 'rgba(255, 255, 255, 0.08)' : '#F1F5F9';
    const moreColor = isDark ? '#E4E4E7' : '#0F172A';

    const rowsHtml = topTen.length
        ? topTen.map((nm) => `
            <div class="flex items-center gap-2 px-2.5 py-1.5 rounded-lg">
                <span class="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0"></span>
                <span class="text-[12px] font-medium truncate" style="color:${itemColor};">${escapeHtml(nm)}</span>
            </div>
        `).join('')
        : `<p class="py-4 text-center text-[11.5px]" style="color:${emptyColor};">Belum ada pengguna online.</p>`;

    const moreBtnHtml = hasMore
        ? `<div class="pt-1.5 mt-1" style="border-top:1px solid ${dividerColor};">
            <button type="button" onclick="closePureAdminOnlineDropdown(); openPureAdminOnlineModal();"
                class="w-full py-1.5 px-2.5 rounded-lg text-[11.5px] font-semibold text-center transition cursor-pointer"
                style="background:${moreBg};color:${moreColor};">
                Lihat selengkapnya (+${names.length - 10})
            </button>
        </div>`
        : '';

    dd.innerHTML = `
        <div class="px-3 py-2 flex items-center justify-between gap-2" style="border-bottom:1px solid ${dividerColor};">
            <span class="text-[11.5px] font-bold" style="color:${titleColor};">Sedang Online (${names.length})</span>
        </div>
        <div class="p-1.5 space-y-0.5">${rowsHtml}${moreBtnHtml}</div>
    `;
}

function closePureAdminOnlineDropdown() {
    const dd = document.getElementById('pure-admin-online-dropdown');
    if (dd) dd.remove();
    if (window._pureAdminOnlineDocClickBound) {
        document.removeEventListener('click', window._pureAdminOnlineDocClickBound);
        window._pureAdminOnlineDocClickBound = null;
    }
}
window.closePureAdminOnlineDropdown = closePureAdminOnlineDropdown;

function togglePureAdminOnlineDropdown(ev) {
    if (ev && typeof ev.stopPropagation === 'function') ev.stopPropagation();
    if (typeof isPureBuiltInAdminSession !== 'function' || !isPureBuiltInAdminSession()) return;
    const existing = document.getElementById('pure-admin-online-dropdown');
    if (existing) {
        closePureAdminOnlineDropdown();
        return;
    }

    const btn = document.getElementById('btn-pure-admin-online');
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const isDark = document.documentElement.getAttribute('data-pantau-theme') === 'obsidian-glass';
    const cardBg = isDark
        ? 'linear-gradient(155deg, rgba(36, 36, 40, 0.97) 0%, rgba(24, 24, 27, 0.98) 100%)'
        : '#FFFFFF';
    const cardBorder = isDark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(226, 232, 240, 0.95)';

    const dd = document.createElement('div');
    dd.id = 'pure-admin-online-dropdown';
    dd.className = 'fixed z-[9990] w-[240px] max-w-[calc(100vw-24px)] rounded-2xl shadow-2xl overflow-hidden';
    dd.style.background = cardBg;
    dd.style.border = `1px solid ${cardBorder}`;
    dd.style.top = `${Math.round(rect.bottom + 8)}px`;
    const rightOffset = Math.max(12, Math.round(window.innerWidth - rect.right));
    dd.style.right = `${rightOffset}px`;
    dd.addEventListener('click', (e) => e.stopPropagation());

    document.body.appendChild(dd);
    renderPureAdminOnlineDropdownContent();
    if (typeof requestPantauPresencePing === 'function') requestPantauPresencePing();

    window._pureAdminOnlineDocClickBound = () => closePureAdminOnlineDropdown();
    setTimeout(() => {
        if (window._pureAdminOnlineDocClickBound) {
            document.addEventListener('click', window._pureAdminOnlineDocClickBound);
        }
    }, 0);
}
window.togglePureAdminOnlineDropdown = togglePureAdminOnlineDropdown;

function renderPureAdminOnlineModalList() {
    const bodyEl = document.getElementById('pure-admin-online-modal-list');
    const titleEl = document.getElementById('pure-admin-online-modal-title');
    if (!bodyEl) return;
    const names = typeof getPantauLiveOnlineNames === 'function' ? getPantauLiveOnlineNames() : [];
    const isDark = document.documentElement.getAttribute('data-pantau-theme') === 'obsidian-glass';
    const itemColor = isDark ? '#F4F4F5' : '#1E293B';
    const itemBg = isDark ? 'rgba(255, 255, 255, 0.05)' : '#F8FAFC';
    const itemBorder = isDark ? 'rgba(255, 255, 255, 0.09)' : '#E2E8F0';
    const emptyColor = isDark ? '#9CA3AF' : '#64748B';

    if (titleEl) titleEl.textContent = `Sedang Online (${names.length})`;
    bodyEl.innerHTML = names.length
        ? names.map((nm) => `
            <div class="flex items-center gap-2.5 px-3 py-2 rounded-xl" style="background:${itemBg};border:1px solid ${itemBorder};">
                <span class="w-2 h-2 rounded-full bg-emerald-500 shrink-0"></span>
                <span class="text-[12.5px] font-semibold truncate" style="color:${itemColor};">${escapeHtml(nm)}</span>
            </div>
        `).join('')
        : `<p class="py-6 text-center text-xs" style="color:${emptyColor};">Belum ada pengguna terdeteksi online.</p>`;
}

function openPureAdminOnlineModal() {
    if (typeof isPureBuiltInAdminSession !== 'function' || !isPureBuiltInAdminSession()) return;
    let overlay = document.getElementById('modal-pure-admin-online-list');
    const isDark = document.documentElement.getAttribute('data-pantau-theme') === 'obsidian-glass';
    if (overlay) overlay.remove();

    overlay = document.createElement('div');
    overlay.id = 'modal-pure-admin-online-list';
    overlay.className = 'fixed inset-0 z-[9999] flex items-center justify-center p-4';
    overlay.style.background = isDark ? 'rgba(8, 9, 12, 0.72)' : 'rgba(15, 23, 42, 0.45)';
    overlay.style.backdropFilter = 'blur(8px)';
    overlay.style.webkitBackdropFilter = 'blur(8px)';

    const cardBg = isDark
        ? 'linear-gradient(155deg, rgba(36, 36, 40, 0.96) 0%, rgba(24, 24, 27, 0.98) 100%)'
        : '#FFFFFF';
    const cardBorder = isDark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(226, 232, 240, 0.95)';
    const titleColor = isDark ? '#F5F5F7' : '#0F172A';
    const closeBg = isDark ? 'rgba(255, 255, 255, 0.08)' : '#F1F5F9';
    const closeColor = isDark ? '#E4E4E7' : '#475569';

    overlay.innerHTML = `
        <div role="dialog" aria-modal="true" class="w-full max-w-[340px] max-h-[75vh] flex flex-col rounded-2xl shadow-2xl overflow-hidden" style="background:${cardBg};border:1px solid ${cardBorder};">
            <div class="px-4 py-3 flex items-center justify-between gap-2 shrink-0" style="border-bottom:1px solid ${cardBorder};">
                <div class="flex items-center gap-2 min-w-0">
                    <span class="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse shrink-0"></span>
                    <h3 id="pure-admin-online-modal-title" class="text-[13.5px] font-bold truncate" style="color:${titleColor};">Sedang Online (0)</h3>
                </div>
                <button type="button" onclick="closePureAdminOnlineModal()" class="w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer" style="background:${closeBg};color:${closeColor};">
                    <i class="fa-solid fa-xmark text-xs"></i>
                </button>
            </div>
            <div id="pure-admin-online-modal-list" class="p-3 space-y-1.5 overflow-y-auto flex-1"></div>
        </div>
    `;
    overlay.addEventListener('click', (e) => {
        if (e.target === overlay) closePureAdminOnlineModal();
    });
    document.body.appendChild(overlay);
    renderPureAdminOnlineModalList();
}
window.openPureAdminOnlineModal = openPureAdminOnlineModal;

function closePureAdminOnlineModal() {
    const overlay = document.getElementById('modal-pure-admin-online-list');
    if (overlay) overlay.remove();
}
window.closePureAdminOnlineModal = closePureAdminOnlineModal;

function syncPureAdminOnlineUsersUi() {
    const btn = ensurePureAdminOnlineButton();
    if (!btn) return;
    const names = typeof getPantauLiveOnlineNames === 'function' ? getPantauLiveOnlineNames() : [];
    const countEl = document.getElementById('pure-admin-online-count');
    if (countEl) countEl.textContent = String(names.length);
    if (document.getElementById('pure-admin-online-dropdown')) {
        renderPureAdminOnlineDropdownContent();
    }
    if (document.getElementById('modal-pure-admin-online-list')) {
        renderPureAdminOnlineModalList();
    }
}
window.syncPureAdminOnlineUsersUi = syncPureAdminOnlineUsersUi;

function refreshPantauNotificationBell() {
    if (typeof updateP2hApprovalBadges === 'function') updateP2hApprovalBadges();
    const btn = ensureMobileNotifBellButton();
    syncPureAdminOnlineUsersUi();
    if (!btn) return;
    const badge = document.getElementById('mobile-notif-badge');
    const items = buildActiveNotificationsListForUser();
    const unreadCount = items.filter(it => it.unread).length;
    if (badge) {
        if (unreadCount > 0) {
            badge.textContent = unreadCount > 99 ? '99+' : String(unreadCount);
            badge.classList.remove('hidden');
        } else {
            badge.classList.add('hidden');
        }
    }
}

function markAllPantauNotificationsRead() {
    const items = buildActiveNotificationsListForUser();
    const userKey = getNotifUserStorageSuffix();
    const readMap = readJsonStorageSafe(PANTAU_NOTIF_READ_KEY, {});
    const set = new Set(Array.isArray(readMap[userKey]) ? readMap[userKey] : []);
    items.forEach(it => set.add(it.id));
    readMap[userKey] = Array.from(set).slice(-120);
    writeJsonStorageSafe(PANTAU_NOTIF_READ_KEY, readMap);
    refreshPantauNotificationBell();
    renderPantauNotifDrawerContent();
}

function clickPantauNotifItem(notifId, targetSection, infoId = 0) {
    const userKey = getNotifUserStorageSuffix();
    const readMap = readJsonStorageSafe(PANTAU_NOTIF_READ_KEY, {});
    const set = new Set(Array.isArray(readMap[userKey]) ? readMap[userKey] : []);
    if (notifId) set.add(notifId);
    readMap[userKey] = Array.from(set).slice(-120);
    writeJsonStorageSafe(PANTAU_NOTIF_READ_KEY, readMap);
    refreshPantauNotificationBell();
    closePantauNotifDrawer();
    handlePantauNotificationNavigation({ targetSection, infoId });
}

function deletePantauNotifItem(notifId, ev) {
    if (ev && typeof ev.stopPropagation === 'function') ev.stopPropagation();
    if (!notifId) return;
    const performDismiss = () => {
        if (typeof triggerMobileMenuHaptic === 'function') triggerMobileMenuHaptic(10);
        const userKey = getNotifUserStorageSuffix();
        const dismissedMap = readJsonStorageSafe(PANTAU_NOTIF_DISMISSED_KEY, {});
        const set = new Set(Array.isArray(dismissedMap[userKey]) ? dismissedMap[userKey] : []);
        set.add(notifId);
        dismissedMap[userKey] = Array.from(set).slice(-200);
        writeJsonStorageSafe(PANTAU_NOTIF_DISMISSED_KEY, dismissedMap);
        refreshPantauNotificationBell();
        renderPantauNotifDrawerContent();
    };
    if (typeof openConfirmDeleteModal === 'function') {
        openConfirmDeleteModal({
            title: 'Hilangkan Notifikasi?',
            message: 'Notifikasi ini akan dihilangkan dari daftar notifikasi Anda. Lanjutkan?',
            confirmText: 'Ya, Hilangkan',
            confirmIcon: 'fa-trash-can',
            onConfirm: performDismiss
        });
    } else if (window.confirm('Hilangkan notifikasi ini dari daftar notifikasi Anda?')) {
        performDismiss();
    }
}

function clearAllPantauNotifications() {
    const items = buildActiveNotificationsListForUser();
    if (!items.length) return;
    const performClearAll = () => {
        if (typeof triggerMobileMenuHaptic === 'function') triggerMobileMenuHaptic(10);
        const userKey = getNotifUserStorageSuffix();
        const dismissedMap = readJsonStorageSafe(PANTAU_NOTIF_DISMISSED_KEY, {});
        const set = new Set(Array.isArray(dismissedMap[userKey]) ? dismissedMap[userKey] : []);
        items.forEach(it => set.add(it.id));
        dismissedMap[userKey] = Array.from(set).slice(-200);
        writeJsonStorageSafe(PANTAU_NOTIF_DISMISSED_KEY, dismissedMap);
        refreshPantauNotificationBell();
        renderPantauNotifDrawerContent();
    };
    if (typeof openConfirmDeleteModal === 'function') {
        openConfirmDeleteModal({
            title: 'Hilangkan Semua Notifikasi?',
            message: `Apakah Anda yakin ingin menghilangkan semua <strong>${items.length} notifikasi</strong> dari daftar?`,
            confirmText: 'Ya, Hilangkan Semua',
            confirmIcon: 'fa-trash-can',
            onConfirm: performClearAll
        });
    } else if (window.confirm(`Hilangkan semua ${items.length} notifikasi dari daftar?`)) {
        performClearAll();
    }
}

function ensurePantauNotifDrawerDom() {
    let overlay = document.getElementById('pantau-notif-drawer');
    if (overlay) return overlay;
    overlay = document.createElement('div');
    overlay.id = 'pantau-notif-drawer';
    overlay.className = 'fixed inset-0 z-[90] hidden items-start justify-center sm:justify-end bg-black/50 backdrop-blur-xs p-3 sm:p-4';
    overlay.addEventListener('click', (e) => {
        if (e.target === overlay) closePantauNotifDrawer();
    });
    overlay.innerHTML = `
        <div id="pantau-notif-drawer-panel" class="w-full max-w-[calc(100vw-24px)] sm:max-w-md bg-white rounded-2xl border border-gray-200 shadow-2xl overflow-hidden flex flex-col max-h-[82vh] mt-12">
            <div class="px-4 py-3 border-b border-gray-100 flex items-center justify-between gap-2">
                <div class="flex items-center gap-2 min-w-0">
                    <i class="fa-solid fa-bell text-teal-600 text-sm"></i>
                    <h4 class="text-xs font-bold text-gray-800 truncate">Notifikasi Saya</h4>
                </div>
                <div class="flex items-center gap-1">
                    <button type="button" onclick="markAllPantauNotificationsRead()"
                        class="px-2 py-1 rounded-lg text-[10px] font-semibold text-teal-600 hover:bg-teal-50 transition-colors">Dibaca</button>
                    <button type="button" onclick="clearAllPantauNotifications()"
                        class="px-2 py-1 rounded-lg text-[10px] font-semibold text-red-600 hover:bg-red-50 transition-colors">Hapus Semua</button>
                    <button type="button" onclick="closePantauNotifDrawer()"
                        class="w-7 h-7 rounded-xl bg-white/80 hover:bg-gray-100 border border-gray-200 text-gray-500 flex items-center justify-center shrink-0">
                        <i class="fa-solid fa-xmark text-xs"></i>
                    </button>
                </div>
            </div>
            <div id="pantau-notif-drawer-body" class="p-3 overflow-y-auto space-y-2.5 flex-1"></div>
        </div>
    `;
    document.body.appendChild(overlay);
    return overlay;
}

function renderPantauNotifDrawerContent() {
    const body = document.getElementById('pantau-notif-drawer-body');
    if (!body) return;

    const notifSupported = typeof Notification !== 'undefined';
    const perm = notifSupported ? Notification.permission : 'unsupported';
    let permBannerHtml = '';
    if (perm === 'default') {
        permBannerHtml = `
            <div class="p-3 rounded-xl bg-teal-50/70 border border-teal-200/80 flex items-center justify-between gap-2.5">
                <div class="min-w-0">
                    <p class="text-[11.5px] font-bold text-gray-800">Aktifkan Notifikasi HP</p>
                    <p class="text-[10px] text-gray-600 mt-0.5">Terima pengingat info Beranda &amp; masa berlaku dokumen langsung di HP.</p>
                </div>
                <button type="button" onclick="requestPantauMobileNotifPermission()"
                    class="px-3 py-1.5 rounded-xl bg-teal-500 hover:bg-teal-600 text-white text-[11px] font-bold shadow-xs shrink-0">
                    Aktifkan
                </button>
            </div>
        `;
    } else if (perm === 'denied') {
        permBannerHtml = `
            <div class="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[10.5px] text-amber-800">
                <i class="fa-solid fa-triangle-exclamation mr-1"></i>Notifikasi HP diblokir browser. Aktifkan izin notifikasi di pengaturan browser HP Anda.
            </div>
        `;
    }

    const items = buildActiveNotificationsListForUser();
    const listHtml = items.length
        ? items.map(it => {
            const isDoc = it.type === 'doc';
            const isP2h = it.type === 'p2h';
            const iconCls = isP2h
                ? (it.severity === 'mati' ? 'fa-clipboard-check text-red-600 bg-red-50' : 'fa-clipboard-check text-amber-600 bg-amber-50')
                : (isDoc
                    ? (it.severity === 'mati' ? 'fa-circle-exclamation text-red-600 bg-red-50' : 'fa-clock text-amber-600 bg-amber-50')
                    : 'fa-bullhorn text-teal-600 bg-teal-50');
            const targetSec = isP2h ? 'utilitas-p2h' : (isDoc ? 'profil' : 'informasi');
            return `
                <div class="pantau-notif-item ${it.unread ? 'is-unread border-teal-200/90 bg-teal-50/35' : 'border-gray-100 bg-white'} w-full rounded-xl border hover:bg-gray-50 transition-colors flex items-start gap-2 p-2.5">
                    <button type="button"
                        onclick="clickPantauNotifItem('${escapeJsString(it.id)}', '${targetSec}', ${Number(it.infoId || 0)})"
                        class="flex-1 min-w-0 text-left flex items-start gap-2.5 focus:outline-none">
                        <div class="w-8 h-8 rounded-xl ${iconCls} flex items-center justify-center shrink-0 mt-0.5">
                            <i class="fa-solid ${iconCls.split(' ')[0]} text-xs"></i>
                        </div>
                        <div class="min-w-0 flex-1">
                            <div class="flex items-center gap-1.5">
                                <p class="text-[11.5px] font-bold text-gray-800 truncate">${escapeHtml(it.title)}</p>
                                ${it.unread ? '<span class="w-2 h-2 rounded-full bg-teal-500 shrink-0"></span>' : ''}
                            </div>
                            <p class="text-[11px] text-gray-600 leading-snug mt-0.5">${escapeHtml(it.body)}</p>
                            ${it.timeLabel ? `<p class="text-[9.5px] text-gray-400 font-mono mt-1">${escapeHtml(it.timeLabel)}</p>` : ''}
                        </div>
                    </button>
                    <button type="button"
                        onclick="deletePantauNotifItem('${escapeJsString(it.id)}', event)"
                        title="Hapus notifikasi ini"
                        class="w-7 h-7 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 flex items-center justify-center shrink-0 transition-colors">
                        <i class="fa-solid fa-trash-can text-[11px]"></i>
                    </button>
                </div>
            `;
        }).join('')
        : '<p class="py-8 text-center text-xs text-gray-400">Belum ada notifikasi baru.</p>';

    body.innerHTML = `${permBannerHtml}${listHtml}`;
}

function togglePantauNotifDrawer() {
    if (typeof triggerMobileMenuHaptic === 'function') triggerMobileMenuHaptic(10);
    const overlay = ensurePantauNotifDrawerDom();
    const isHidden = overlay.classList.contains('hidden');
    if (isHidden) {
        renderPantauNotifDrawerContent();
        overlay.classList.remove('hidden');
        overlay.classList.add('flex');
    } else {
        closePantauNotifDrawer();
    }
}

function closePantauNotifDrawer() {
    const overlay = document.getElementById('pantau-notif-drawer');
    if (overlay) {
        overlay.classList.add('hidden');
        overlay.classList.remove('flex');
    }
}

function buildProfilMobileNotifCardHtml(matchedMp) {
    if (!matchedMp) return '';
    const supported = typeof Notification !== 'undefined';
    const perm = supported ? Notification.permission : 'unsupported';
    const statusLabel = perm === 'granted'
        ? 'Aktif di HP'
        : (perm === 'denied' ? 'Diblokir Browser' : (supported ? 'Belum Aktif' : 'In-App Saja'));
    const badgeCls = perm === 'granted'
        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
        : (perm === 'denied' ? 'bg-red-50 text-red-700 border-red-200' : 'bg-amber-50 text-amber-700 border-amber-200');

    return `
        <div class="space-y-2.5 lg:space-y-2">
            <p class="px-1 text-[13.5px] lg:text-[10px] font-bold uppercase tracking-wider text-gray-400">Notifikasi HP</p>
            <div class="rounded-xl bg-white border border-gray-200/90 p-3 shadow-2xs flex items-center justify-between gap-3">
                <div class="min-w-0">
                    <p class="text-[14px] lg:text-xs font-bold text-gray-800 truncate">Info Beranda &amp; Masa Expired Dokumen</p>
                    <p class="text-[12px] lg:text-[10px] text-gray-500 mt-0.5">Pengingat otomatis untuk NRP ${escapeHtml(matchedMp.nrp)}</p>
                </div>
                <div class="flex items-center gap-2 shrink-0">
                    <span class="px-2 py-0.5 rounded-full border text-[10.5px] lg:text-[9.5px] font-bold ${badgeCls}">${statusLabel}</span>
                    ${perm === 'default' ? `
                    <button type="button" onclick="requestPantauMobileNotifPermission()"
                        class="px-3 py-1.5 rounded-xl bg-teal-500 hover:bg-teal-600 text-white text-[12px] lg:text-[10.5px] font-bold shadow-xs transition-colors">
                        Aktifkan
                    </button>` : `
                    <button type="button" onclick="togglePantauNotifDrawer()"
                        class="px-2.5 py-1.5 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 text-[12px] lg:text-[10.5px] font-semibold transition-colors">
                        Lihat
                    </button>`}
                </div>
            </div>
        </div>
    `;
}

function initPantauMobileNotificationsSystem() {
    if (_pantauNotifInitDone || typeof window === 'undefined') return;
    _pantauNotifInitDone = true;

    if ('serviceWorker' in navigator) {
        navigator.serviceWorker.addEventListener('message', (ev) => {
            const msg = ev?.data;
            if (msg && msg.type === 'PANTAU_NOTIF_CLICK') {
                handlePantauNotificationNavigation(msg);
            }
        });
    }

    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
            scheduleMobileUserNotificationCheck(600);
        }
    });
}

if (typeof window !== 'undefined') {
    let _lastDesktopState = isDesktopViewport();
    window.addEventListener('resize', () => {
        const nowDesktop = isDesktopViewport();
        if (nowDesktop !== _lastDesktopState) {
            _lastDesktopState = nowDesktop;
            if (nowDesktop) {
                closeMobileFilterDrawer(true);
                closeAllMobileActionGroups();
                if (currentSection === 'profil' && getNormalizedAccessRole() !== 'karyawan') {
                    navigateTo('informasi');
                }
            }
        }
        if (!nowDesktop && typeof positionMobileNavActivePill === 'function') {
            positionMobileNavActivePill(false);
        }
    });

    /* =====================================================================
     * MODE HP: GESER JARI KIRI / KANAN ANTAR HALAMAN UTAMA (DOCK BAWAH)
     * ===================================================================== */
    let _mobMainSwipeBound = false;
    function initMobileMainTabSwipeNavigation() {
        if (_mobMainSwipeBound || typeof document === 'undefined') return;
        _mobMainSwipeBound = true;

        const swipe = {
            tracking: false,
            startX: 0,
            startY: 0,
            startTime: 0,
            canceled: false
        };

        const isBlockingOverlayOpen = () => {
            const auth = document.getElementById('pantau-auth-screen');
            if (auth && !auth.classList.contains('hidden')) return true;
            const modalOpen = document.querySelector('div[id^="modal-"]:not(.hidden)');
            if (modalOpen) return true;
            const overlays = [
                'mobile-submenu-drawer-overlay',
                'mob-filter-sheet-overlay',
                'pantau-notif-drawer'
            ];
            for (let i = 0; i < overlays.length; i++) {
                const el = document.getElementById(overlays[i]);
                if (el && !el.classList.contains('hidden') && el.style.display !== 'none') return true;
            }
            return false;
        };

        const isInsideHorizontalScrollerOrControl = (target) => {
            if (!target || typeof target.closest !== 'function') return true;
            if (target.closest('input, textarea, select, [contenteditable="true"], canvas, #mobile-bottom-nav')) {
                return true;
            }
            let node = target;
            while (node && node !== document.body && node !== document.documentElement) {
                if (node.tagName === 'MAIN' || node.id === 'app-main-shell') break;
                const style = window.getComputedStyle(node);
                const ox = style ? style.overflowX : '';
                if ((ox === 'auto' || ox === 'scroll') && node.scrollWidth > node.clientWidth + 6) {
                    return true;
                }
                node = node.parentElement;
            }
            return false;
        };

        const getSwipeableMainTabs = () => {
            const role = typeof getNormalizedAccessRole === 'function' ? getNormalizedAccessRole() : 'admin';
            if (typeof isMobileSubMenuPage === 'function' && isMobileSubMenuPage(currentSection, currentSubSection, role)) {
                return null;
            }
            const items = typeof getMobileDockItemsForRole === 'function' ? getMobileDockItemsForRole(role) : [];
            if (!items || items.length < 2) return null;
            const curIdx = items.findIndex(it => it.id === currentSection);
            if (curIdx < 0) return null;
            return { items, curIdx };
        };

        document.addEventListener('touchstart', (ev) => {
            swipe.tracking = false;
            swipe.canceled = false;
            if (window.innerWidth >= 1024) return;
            if (!ev.touches || ev.touches.length !== 1) return;
            if (isBlockingOverlayOpen()) return;
            if (!getSwipeableMainTabs()) return;
            if (isInsideHorizontalScrollerOrControl(ev.target)) return;

            const t = ev.touches[0];
            // Abaikan edge swipe paling pinggir (<= 16px) agar tidak bentrok dengan gestur Back OS HP
            if (t.clientX <= 16 || t.clientX >= window.innerWidth - 16) return;

            swipe.tracking = true;
            swipe.startX = t.clientX;
            swipe.startY = t.clientY;
            swipe.startTime = Date.now();
        }, { passive: true });

        document.addEventListener('touchmove', (ev) => {
            if (!swipe.tracking || swipe.canceled) return;
            if (!ev.touches || ev.touches.length !== 1) {
                swipe.canceled = true;
                return;
            }
            const t = ev.touches[0];
            const dx = t.clientX - swipe.startX;
            const dy = t.clientY - swipe.startY;
            // Jika gerakan dominan vertikal (user sedang scroll ke atas/bawah), batalkan swipe horizontal
            if (Math.abs(dy) > 28 && Math.abs(dy) > Math.abs(dx)) {
                swipe.canceled = true;
            }
        }, { passive: true });

        document.addEventListener('touchend', (ev) => {
            if (!swipe.tracking || swipe.canceled) {
                swipe.tracking = false;
                return;
            }
            swipe.tracking = false;
            if (window.innerWidth >= 1024) return;
            const t = ev.changedTouches && ev.changedTouches[0];
            if (!t) return;

            const elapsed = Date.now() - swipe.startTime;
            const dx = t.clientX - swipe.startX;
            const dy = t.clientY - swipe.startY;
            if (elapsed > 580) return;
            if (Math.abs(dx) < 62) return;
            if (Math.abs(dx) < Math.abs(dy) * 1.55) return;

            const ctx = getSwipeableMainTabs();
            if (!ctx) return;

            // Geser jari ke kiri (dx < 0) -> menu sebelah kanan; geser jari ke kanan (dx > 0) -> menu sebelah kiri
            const nextIdx = dx < 0 ? (ctx.curIdx + 1) : (ctx.curIdx - 1);
            if (nextIdx < 0 || nextIdx >= ctx.items.length) return;

            const target = ctx.items[nextIdx];
            if (!target) return;
            if (typeof navigateTo === 'function') {
                if (target.sub) navigateTo(target.section, target.sub);
                else navigateTo(target.section);
            }
        }, { passive: true });

        document.addEventListener('touchcancel', () => {
            swipe.tracking = false;
            swipe.canceled = true;
        }, { passive: true });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initMobileMainTabSwipeNavigation, { once: true });
    } else {
        initMobileMainTabSwipeNavigation();
    }
}
