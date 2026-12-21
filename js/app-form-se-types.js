/* =====================================================================
 * FORM SE TYPES — Pemilih Jenis Form, Builder, Pengisian, Penilaian Soal, & Rekap
 *   1. Form Pengambilan : Pengambilan barang + eviden foto (ditangani app-form-se.js)
 *   2. Form Pengisian   : Pengisian biodata, survei, dan pertanyaan kustom
 *   3. Form Soal        : Kuis / ujian pilihan ganda dengan kunci jawaban & nilai akhir
 * ===================================================================== */

let formSeDynBuilderDraft = null;
let _formSeDynSavingBuilder = false;
let _formSeDynSubmitting = false;

let formSeDynDetailTab = 'rekap'; // 'rekap' | 'preview'
let formSeDynDetailSearch = '';
let formSeDynDetailSort = 'newest'; // 'newest' | 'score_desc' | 'score_asc' | 'name_asc'
let _formSeDynUserMode = {}; // { [formId]: 'edit' | 'retake' | null }

function getFormSeDynThemePalette() {
    const isDark = typeof document !== 'undefined' && document.documentElement.getAttribute('data-pantau-theme') === 'obsidian-glass';
    return {
        isDark,
        cardBg: isDark ? 'linear-gradient(155deg, rgba(32, 32, 36, 0.99) 0%, rgba(20, 20, 24, 0.99) 100%)' : '#FFFFFF',
        cardBorder: isDark ? 'rgba(255, 255, 255, 0.14)' : '#E2E8F0',
        titleColor: isDark ? '#F5F5F7' : '#0F172A',
        subColor: isDark ? '#A1A1AA' : '#64748B',
        boxBg: isDark ? 'rgba(255, 255, 255, 0.045)' : '#F8FAFC',
        inputBg: isDark ? 'rgba(18, 18, 22, 0.92)' : '#FFFFFF',
        overlayBg: isDark ? 'rgba(8, 9, 12, 0.78)' : 'rgba(15, 23, 42, 0.5)'
    };
}

/* =====================================================================
 * 1. MODAL PEMILIH JENIS FORM SE (3 PILIHAN SEBELUM MASUK BUILDER)
 * ===================================================================== */

function closeFormSeTypePickerModal() {
    if (typeof document === 'undefined') return;
    const el = document.getElementById('modal-form-se-type-picker');
    if (el) {
        if (el._escHandler) document.removeEventListener('keydown', el._escHandler);
        el.remove();
    }
}
window.closeFormSeTypePickerModal = closeFormSeTypePickerModal;

function selectFormSeTypeAndOpenBuilder(typeKey) {
    closeFormSeTypePickerModal();
    if (typeof openFormSeBuilderModal === 'function') {
        openFormSeBuilderModal(null, normalizeFormSeType(typeKey));
    }
}
window.selectFormSeTypeAndOpenBuilder = selectFormSeTypeAndOpenBuilder;

function openFormSeTypePickerModal() {
    if (!isFormSeAdmin()) return;
    closeFormSeTypePickerModal();
    const p = getFormSeDynThemePalette();

    const cards = [
        {
            type: 'pengambilan',
            title: 'Form Pengambilan',
            subtitle: 'Barang & Seragam',
            icon: 'fa-box-open',
            iconWrapStyle: p.isDark ? 'background:rgba(20,184,166,0.18);color:#5EEAD4;' : 'background:#CCFBF1;color:#0F766E;'
        },
        {
            type: 'pengisian',
            title: 'Form Pengisian',
            subtitle: 'Biodata & Pertanyaan',
            icon: 'fa-clipboard-list',
            iconWrapStyle: p.isDark ? 'background:rgba(14,165,233,0.18);color:#7DD3FC;' : 'background:#E0F2FE;color:#0369A1;'
        },
        {
            type: 'soal',
            title: 'Form Soal',
            subtitle: 'Kuis & Nilai Akhir',
            icon: 'fa-list-check',
            iconWrapStyle: p.isDark ? 'background:rgba(99,102,241,0.20);color:#A5B4FC;' : 'background:#E0E7FF;color:#4338CA;'
        }
    ];

    const overlay = document.createElement('div');
    overlay.id = 'modal-form-se-type-picker';
    overlay.className = 'fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4';
    overlay.style.cssText = `position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;padding:12px;background:${p.overlayBg};backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);`;

    overlay.innerHTML = `
        <div role="dialog" aria-modal="true" class="w-full max-w-[440px] max-h-[90vh] flex flex-col rounded-2xl shadow-2xl overflow-hidden" style="width:100%;max-width:440px;max-height:90vh;display:flex;flex-direction:column;background:${p.cardBg};border:1px solid ${p.cardBorder};">
            <div class="px-5 py-3.5 flex items-center justify-between gap-3 shrink-0" style="border-bottom:1px solid ${p.cardBorder};">
                <h3 class="text-[15px] font-extrabold" style="color:${p.titleColor};">Pilih Jenis Form</h3>
                <button type="button" onclick="closeFormSeTypePickerModal()" class="w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer" style="background:${p.boxBg};color:${p.subColor};" aria-label="Tutup">
                    <i class="fa-solid fa-xmark text-xs"></i>
                </button>
            </div>
            <div class="p-4 space-y-2 overflow-y-auto">
                ${cards.map(c => `
                    <button type="button" onclick="selectFormSeTypeAndOpenBuilder('${c.type}')"
                        class="group w-full text-left rounded-xl px-3.5 py-3 flex items-center gap-3 transition-all hover:scale-[1.01] active:scale-[0.99] cursor-pointer"
                        style="background:${p.boxBg};border:1px solid ${p.cardBorder};">
                        <span class="w-9 h-9 rounded-lg flex items-center justify-center text-sm shrink-0" style="${c.iconWrapStyle}">
                            <i class="fa-solid ${c.icon}"></i>
                        </span>
                        <div class="min-w-0 flex-1">
                            <h4 class="text-[13.5px] font-bold leading-snug truncate" style="color:${p.titleColor};">${escapeHtml(c.title)}</h4>
                            <p class="text-[11px] truncate" style="color:${p.subColor};">${escapeHtml(c.subtitle)}</p>
                        </div>
                        <i class="fa-solid fa-chevron-right text-[11px] shrink-0 transition-transform group-hover:translate-x-0.5" style="color:${p.subColor};"></i>
                    </button>
                `).join('')}
            </div>
        </div>
    `;

    const onKey = (e) => { if (e.key === 'Escape') closeFormSeTypePickerModal(); };
    overlay._escHandler = onKey;
    overlay.addEventListener('click', (e) => { if (e.target === overlay) closeFormSeTypePickerModal(); });
    document.addEventListener('keydown', onKey);
    document.body.appendChild(overlay);
}
window.openFormSeTypePickerModal = openFormSeTypePickerModal;

/* =====================================================================
 * 2. NORMALISASI SCHEMA FIELD & SOAL
 * ===================================================================== */

function createDefaultDynFieldItem(typeKey, seed = null) {
    const id = String(seed?.id || generateFormSeId('fld'));
    if (typeKey === 'soal') {
        const rawOpts = Array.isArray(seed?.options) && seed.options.length >= 2
            ? seed.options.map(o => String(o ?? ''))
            : ['Opsi A', 'Opsi B', 'Opsi C', 'Opsi D'];
        let correctIdx = Number(seed?.correct_index ?? 0);
        if (!Number.isFinite(correctIdx) || correctIdx < 0 || correctIdx >= rawOpts.length) correctIdx = 0;
        const pts = Number(seed?.points ?? 10);
        return {
            id,
            kind: 'soal',
            label: String(seed?.label || seed?.question || ''),
            options: rawOpts,
            correct_index: correctIdx,
            points: (Number.isFinite(pts) && pts > 0) ? pts : 10,
            required: seed?.required !== false
        };
    }

    const fieldType = String(seed?.field_type || 'text').toLowerCase();
    const validTypes = ['text', 'textarea', 'number', 'date', 'radio', 'checkbox', 'select'];
    const cleanType = validTypes.includes(fieldType) ? fieldType : 'text';
    const needsOpts = cleanType === 'radio' || cleanType === 'checkbox' || cleanType === 'select';
    const rawOpts = needsOpts
        ? (Array.isArray(seed?.options) && seed.options.length ? seed.options.map(o => String(o ?? '')) : ['Pilihan 1', 'Pilihan 2'])
        : [];
    return {
        id,
        kind: 'field',
        label: String(seed?.label || ''),
        field_type: cleanType,
        placeholder: String(seed?.placeholder || ''),
        options: rawOpts,
        required: seed?.required !== false
    };
}

function getFormSeDynFields(formObj) {
    const formType = normalizeFormSeType(formObj?.form_type);
    const rawList = Array.isArray(formObj?.schema_json) ? formObj.schema_json : [];
    return rawList.map(item => createDefaultDynFieldItem(formType, item));
}

function getFormSeDynSettings(formObj) {
    const raw = (formObj?.settings_json && typeof formObj.settings_json === 'object') ? formObj.settings_json : {};
    const kkm = Number(raw.passing_score ?? 70);
    const audList = Array.isArray(raw.audience_jabatan)
        ? raw.audience_jabatan.map(s => String(s || '').trim()).filter(Boolean)
        : [];
    const audAll = raw.audience_all !== false;
    return {
        allow_edit: raw.allow_edit !== false,
        passing_score: Number.isFinite(kkm) ? Math.max(0, Math.min(100, kkm)) : 70,
        show_score_to_user: raw.show_score_to_user !== false,
        show_correct_answers: Boolean(raw.show_correct_answers),
        allow_retake: Boolean(raw.allow_retake),
        audience_all: audAll,
        audience_jabatan: audAll ? [] : audList
    };
}

function getFormSeMasterJabatanList(extraList = []) {
    const seen = new Set();
    const out = [];
    const addName = (val) => {
        const clean = String(val || '').trim();
        if (!clean) return;
        const key = clean.toLowerCase();
        if (seen.has(key)) return;
        seen.add(key);
        out.push(clean);
    };
    if (typeof masterJabatanState !== 'undefined' && Array.isArray(masterJabatanState) && masterJabatanState.length) {
        masterJabatanState.forEach(j => addName(j?.nama || j));
    } else {
        [
            'Section', 'Group Leader', 'Admin', 'Operator Crane',
            'Operator Telehandler', 'Operator Forklift', 'Operator Exca & Dozer',
            'Operator LT & WT', 'Driver Elf', 'Rigger & Helper Lowboy',
            'Oilman', 'Washingman'
        ].forEach(addName);
    }
    if (Array.isArray(extraList)) {
        extraList.forEach(addName);
    }
    return out;
}

function isFormSeVisibleToActor(formObj, actor = null) {
    if (!formObj) return false;
    const act = actor || (typeof getFormSeLoginActor === 'function' ? getFormSeLoginActor() : { role: 'karyawan', jabatan: '' });
    if (act.role === 'admin' || (typeof isFormSeAdmin === 'function' && isFormSeAdmin())) return true;
    const formType = normalizeFormSeType(formObj.form_type);
    if (formType === 'pengambilan') return true;
    const settings = getFormSeDynSettings(formObj);
    if (settings.audience_all) return true;
    if (!Array.isArray(settings.audience_jabatan) || settings.audience_jabatan.length === 0) return false;
    const actorJabatan = String(act.jabatan || '').trim();
    if (!actorJabatan) return false;
    return settings.audience_jabatan.some(aud =>
        typeof matchesMasterJabatan === 'function'
            ? matchesMasterJabatan(actorJabatan, aud)
            : String(aud || '').trim().toLowerCase() === actorJabatan.toLowerCase()
    );
}
window.isFormSeVisibleToActor = isFormSeVisibleToActor;

function getFormSeAudienceSummary(formObj) {
    const settings = getFormSeDynSettings(formObj);
    if (settings.audience_all) {
        return {
            all: true,
            list: [],
            fullLabel: 'Semua Karyawan',
            shortLabel: 'Semua Karyawan'
        };
    }
    const list = settings.audience_jabatan;
    if (!list.length) {
        return {
            all: false,
            list: [],
            fullLabel: 'Audiens Khusus',
            shortLabel: 'Audiens Khusus'
        };
    }
    const fullLabel = list.join(', ');
    const shortLabel = list.length <= 2
        ? fullLabel
        : `${list[0]}, ${list[1]} +${list.length - 2} lainnya`;
    return { all: false, list, fullLabel, shortLabel };
}
window.getFormSeAudienceSummary = getFormSeAudienceSummary;

function toggleFormSeDynAudienceAll(checked) {
    const isChecked = Boolean(checked);
    document.querySelectorAll('.fse-dyn-aud-cb').forEach(cb => {
        cb.checked = isChecked;
    });
    if (formSeDynBuilderDraft && formSeDynBuilderDraft.settings) {
        formSeDynBuilderDraft.settings.audience_all = isChecked;
        formSeDynBuilderDraft.settings.audience_jabatan = [];
    }
}
window.toggleFormSeDynAudienceAll = toggleFormSeDynAudienceAll;

function onFormSeDynAudienceSpecificChange() {
    const allCbs = Array.from(document.querySelectorAll('.fse-dyn-aud-cb'));
    const checkedVals = allCbs.filter(cb => cb.checked).map(cb => String(cb.value || '').trim()).filter(Boolean);
    const allChecked = allCbs.length > 0 && checkedVals.length === allCbs.length;
    const allEl = document.getElementById('fse-dyn-aud-all');
    if (allEl) allEl.checked = allChecked;
    if (formSeDynBuilderDraft && formSeDynBuilderDraft.settings) {
        formSeDynBuilderDraft.settings.audience_all = allChecked;
        formSeDynBuilderDraft.settings.audience_jabatan = allChecked ? [] : checkedVals;
    }
}
window.onFormSeDynAudienceSpecificChange = onFormSeDynAudienceSpecificChange;

/* =====================================================================
 * 3. BUILDER MODAL — FORM PENGISIAN & FORM SOAL
 * ===================================================================== */

function closeFormSeDynamicBuilderModal(force = false) {
    if (_formSeDynSavingBuilder && !force) return;
    const el = document.getElementById('modal-form-se-dyn-builder');
    if (el) {
        if (el._escHandler) document.removeEventListener('keydown', el._escHandler);
        el.remove();
    }
    formSeDynBuilderDraft = null;
}
window.closeFormSeDynamicBuilderModal = closeFormSeDynamicBuilderModal;

function openFormSeDynamicBuilderModal(existing = null, forcedType = 'pengisian') {
    if (!isFormSeAdmin()) return;
    ensureFormSeLoaded();
    closeFormSeDynamicBuilderModal(true);

    const formType = existing ? normalizeFormSeType(existing.form_type) : normalizeFormSeType(forcedType);
    const typeMeta = getFormSeTypeMeta(formType);
    const existingFields = existing ? getFormSeDynFields(existing) : [];
    const defaultFields = existing
        ? existingFields
        : [createDefaultDynFieldItem(formType, formType === 'soal' ? { label: '' } : { label: '', field_type: 'text' })];
    const settings = existing ? getFormSeDynSettings(existing) : {
        allow_edit: true,
        passing_score: 70,
        show_score_to_user: true,
        show_correct_answers: false,
        allow_retake: false,
        audience_all: true,
        audience_jabatan: []
    };

    formSeDynBuilderDraft = {
        isEdit: Boolean(existing),
        id: existing ? existing.id : generateFormSeId('fse'),
        form_type: formType,
        judul: existing ? existing.judul : '',
        nama_barang: existing ? existing.nama_barang : typeMeta.shortLabel,
        deskripsi: existing ? existing.deskripsi : '',
        status: existing ? existing.status : 'open',
        show_on_beranda: existing ? existing.show_on_beranda : true,
        photo_media_code: existing ? String(existing.photo_media_code || '') : '',
        photo_url: existing ? String(existing.photo_url || '') : '',
        photo_drive_file_id: existing ? String(existing.photo_drive_file_id || '') : '',
        photo_name: existing ? String(existing.photo_name || '') : '',
        pendingPhoto: null,
        removeExistingPhoto: false,
        settings,
        fields: defaultFields
    };

    renderFormSeDynamicBuilderModal();
    if (!existing && typeof window !== 'undefined' && window.innerWidth >= 1024) {
        setTimeout(() => document.getElementById('fse-dyn-judul')?.focus(), 30);
    }
}
window.openFormSeDynamicBuilderModal = openFormSeDynamicBuilderModal;

function syncFormSeDynBuilderFromDom() {
    const d = formSeDynBuilderDraft;
    if (!d) return;
    const judulEl = document.getElementById('fse-dyn-judul');
    const tagEl = document.getElementById('fse-dyn-tag');
    const statusEl = document.getElementById('fse-dyn-status');
    const deskEl = document.getElementById('fse-dyn-deskripsi');
    const berandaEl = document.getElementById('fse-dyn-beranda');

    if (judulEl) d.judul = judulEl.value;
    if (tagEl) d.nama_barang = tagEl.value;
    if (statusEl) d.status = statusEl.value === 'closed' ? 'closed' : 'open';
    if (deskEl) d.deskripsi = deskEl.value;
    if (berandaEl) d.show_on_beranda = Boolean(berandaEl.checked);

    const audAllEl = document.getElementById('fse-dyn-aud-all');
    const audCbs = Array.from(document.querySelectorAll('.fse-dyn-aud-cb'));
    if (audAllEl || audCbs.length) {
        const checkedAud = audCbs.filter(cb => cb.checked).map(cb => String(cb.value || '').trim()).filter(Boolean);
        const allChecked = Boolean(audAllEl?.checked) || (audCbs.length > 0 && checkedAud.length === audCbs.length);
        d.settings.audience_all = allChecked;
        d.settings.audience_jabatan = allChecked ? [] : checkedAud;
    }

    if (d.form_type === 'pengisian') {
        const allowEditEl = document.getElementById('fse-dyn-allow-edit');
        if (allowEditEl) d.settings.allow_edit = Boolean(allowEditEl.checked);
    } else if (d.form_type === 'soal') {
        const kkmEl = document.getElementById('fse-dyn-kkm');
        const showScoreEl = document.getElementById('fse-dyn-show-score');
        const showKeyEl = document.getElementById('fse-dyn-show-key');
        const retakeEl = document.getElementById('fse-dyn-allow-retake');
        if (kkmEl) d.settings.passing_score = Math.max(0, Math.min(100, Number(kkmEl.value) || 0));
        if (showScoreEl) d.settings.show_score_to_user = Boolean(showScoreEl.checked);
        if (showKeyEl) d.settings.show_correct_answers = Boolean(showKeyEl.checked);
        if (retakeEl) d.settings.allow_retake = Boolean(retakeEl.checked);
    }

    d.fields.forEach((f, idx) => {
        const lblEl = document.getElementById(`fse-dyn-f-label-${idx}`);
        if (lblEl) f.label = lblEl.value;
        if (d.form_type === 'pengisian') {
            const tpEl = document.getElementById(`fse-dyn-f-type-${idx}`);
            const phEl = document.getElementById(`fse-dyn-f-ph-${idx}`);
            const reqEl = document.getElementById(`fse-dyn-f-req-${idx}`);
            if (tpEl) f.field_type = tpEl.value;
            if (phEl) f.placeholder = phEl.value;
            if (reqEl) f.required = Boolean(reqEl.checked);
            if (['radio', 'checkbox', 'select'].includes(f.field_type)) {
                const optInputs = document.querySelectorAll(`[data-fse-dyn-opt="${idx}"]`);
                if (optInputs.length > 0) {
                    f.options = Array.from(optInputs).map(inp => inp.value);
                } else if (!Array.isArray(f.options) || f.options.length === 0) {
                    f.options = ['Pilihan 1', 'Pilihan 2'];
                }
            }
        } else {
            const ptsEl = document.getElementById(`fse-dyn-q-pts-${idx}`);
            if (ptsEl) f.points = Math.max(1, Number(ptsEl.value) || 10);
            const optInputs = document.querySelectorAll(`[data-fse-dyn-opt="${idx}"]`);
            if (optInputs.length > 0) {
                f.options = Array.from(optInputs).map(inp => inp.value);
            }
            const checkedKey = document.querySelector(`input[name="fse-dyn-key-${idx}"]:checked`);
            if (checkedKey) {
                f.correct_index = Number(checkedKey.value) || 0;
            }
        }
    });
}

async function handleFormSeDynBuilderPhotoChange(inputEl) {
    const file = inputEl?.files?.[0];
    if (!file || !formSeDynBuilderDraft) return;
    try {
        const compressed = await compressFormSeBannerPhoto(file, 1440, 0.84);
        syncFormSeDynBuilderFromDom();
        formSeDynBuilderDraft.pendingPhoto = compressed;
        formSeDynBuilderDraft.removeExistingPhoto = false;
        renderFormSeDynamicBuilderModal();
    } catch (err) {
        if (typeof showToast === 'function') showToast(err?.message || 'Gagal memproses foto.', 'error');
    } finally {
        if (inputEl) inputEl.value = '';
    }
}
window.handleFormSeDynBuilderPhotoChange = handleFormSeDynBuilderPhotoChange;

function removeFormSeDynBuilderPhoto() {
    if (!formSeDynBuilderDraft) return;
    syncFormSeDynBuilderFromDom();
    const performRemove = () => {
        if (!formSeDynBuilderDraft) return;
        formSeDynBuilderDraft.pendingPhoto = null;
        formSeDynBuilderDraft.removeExistingPhoto = true;
        renderFormSeDynamicBuilderModal();
    };
    if (typeof openFormSeConfirmDialog === 'function') {
        openFormSeConfirmDialog({
            title: 'Hapus Foto Header Form?',
            message: 'Foto yang terpasang pada form ini akan dihapus. Lanjutkan?',
            confirmLabel: 'Ya, Hapus',
            cancelLabel: 'Batal',
            danger: true,
            onConfirm: performRemove
        });
    } else if (window.confirm('Hapus foto yang terpasang pada form ini?')) {
        performRemove();
    }
}
window.removeFormSeDynBuilderPhoto = removeFormSeDynBuilderPhoto;

function addFormSeDynBuilderField() {
    if (!formSeDynBuilderDraft) return;
    syncFormSeDynBuilderFromDom();
    formSeDynBuilderDraft.fields.push(createDefaultDynFieldItem(formSeDynBuilderDraft.form_type));
    renderFormSeDynBuilderModal();
}
window.addFormSeDynBuilderField = addFormSeDynBuilderField;

function addFormSeBiodataTemplateFields() {
    if (!formSeDynBuilderDraft || formSeDynBuilderDraft.form_type !== 'pengisian') return;
    syncFormSeDynBuilderFromDom();
    const existingLabels = new Set(formSeDynBuilderDraft.fields.map(f => String(f.label || '').trim().toLowerCase()));
    const preset = [
        { label: 'No. HP / WhatsApp Aktif', field_type: 'text', placeholder: 'Contoh: 0812xxxxxxxx', required: true },
        { label: 'Alamat Domisili Saat Ini', field_type: 'textarea', placeholder: 'Nama Mess / Alamat lengkap', required: true },
        { label: 'Ukuran Baju / Seragam', field_type: 'select', options: ['S', 'M', 'L', 'XL', 'XXL', 'XXXL'], required: true },
        { label: 'Catatan Tambahan', field_type: 'textarea', placeholder: 'Opsional', required: false }
    ];
    // Hapus baris kosong awal jika belum diisi
    formSeDynBuilderDraft.fields = formSeDynBuilderDraft.fields.filter(f => String(f.label || '').trim() !== '');
    let added = 0;
    preset.forEach(item => {
        if (!existingLabels.has(item.label.toLowerCase())) {
            formSeDynBuilderDraft.fields.push(createDefaultDynFieldItem('pengisian', item));
            added++;
        }
    });
    renderFormSeDynamicBuilderModal();
    if (typeof showToast === 'function') {
        showToast(added > 0 ? `${added} pertanyaan template biodata ditambahkan.` : 'Semua template biodata sudah ada di daftar.', 'info');
    }
}
window.addFormSeBiodataTemplateFields = addFormSeBiodataTemplateFields;

function duplicateFormSeDynBuilderField(idx) {
    if (!formSeDynBuilderDraft || !formSeDynBuilderDraft.fields[idx]) return;
    syncFormSeDynBuilderFromDom();
    const src = formSeDynBuilderDraft.fields[idx];
    const cloned = createDefaultDynFieldItem(formSeDynBuilderDraft.form_type, {
        ...src,
        id: generateFormSeId('fld'),
        options: Array.isArray(src.options) ? [...src.options] : []
    });
    formSeDynBuilderDraft.fields.splice(idx + 1, 0, cloned);
    renderFormSeDynamicBuilderModal();
}
window.duplicateFormSeDynBuilderField = duplicateFormSeDynBuilderField;

function moveFormSeDynBuilderField(idx, delta) {
    if (!formSeDynBuilderDraft) return;
    syncFormSeDynBuilderFromDom();
    const nextIdx = idx + delta;
    if (nextIdx < 0 || nextIdx >= formSeDynBuilderDraft.fields.length) return;
    const fieldLabel = String(formSeDynBuilderDraft.fields[idx]?.label || '').trim() || `Item #${idx + 1}`;
    const dirLabel = delta < 0 ? 'ke atas' : 'ke bawah';
    const performMove = () => {
        if (!formSeDynBuilderDraft) return;
        const arr = formSeDynBuilderDraft.fields;
        if (idx < 0 || idx >= arr.length || nextIdx < 0 || nextIdx >= arr.length) return;
        const tmp = arr[idx];
        arr[idx] = arr[nextIdx];
        arr[nextIdx] = tmp;
        renderFormSeDynamicBuilderModal();
    };
    if (typeof openFormSeConfirmDialog === 'function') {
        openFormSeConfirmDialog({
            title: 'Pindahkan Urutan Pertanyaan?',
            message: `Pindahkan "${fieldLabel}" ${dirLabel} ke posisi #${nextIdx + 1}?`,
            confirmLabel: 'Ya, Pindahkan',
            cancelLabel: 'Batal',
            danger: false,
            onConfirm: performMove
        });
    } else if (window.confirm(`Pindahkan "${fieldLabel}" ${dirLabel} ke posisi #${nextIdx + 1}?`)) {
        performMove();
    }
}
window.moveFormSeDynBuilderField = moveFormSeDynBuilderField;

function removeFormSeDynBuilderField(idx) {
    if (!formSeDynBuilderDraft || !formSeDynBuilderDraft.fields[idx]) return;
    syncFormSeDynBuilderFromDom();
    const fieldLabel = String(formSeDynBuilderDraft.fields[idx]?.label || '').trim() || `Item #${idx + 1}`;
    const performRemove = () => {
        if (!formSeDynBuilderDraft || !formSeDynBuilderDraft.fields[idx]) return;
        formSeDynBuilderDraft.fields.splice(idx, 1);
        renderFormSeDynamicBuilderModal();
    };
    if (typeof openFormSeConfirmDialog === 'function') {
        openFormSeConfirmDialog({
            title: 'Hapus Pertanyaan?',
            message: `Hapus "${fieldLabel}" dari daftar pertanyaan form ini?`,
            confirmLabel: 'Ya, Hapus',
            cancelLabel: 'Batal',
            danger: true,
            onConfirm: performRemove
        });
    } else if (window.confirm(`Hapus "${fieldLabel}" dari daftar pertanyaan form ini?`)) {
        performRemove();
    }
}
window.removeFormSeDynBuilderField = removeFormSeDynBuilderField;

function onFormSeDynFieldTypeChange(idx, nextType) {
    if (!formSeDynBuilderDraft || !formSeDynBuilderDraft.fields[idx]) return;
    syncFormSeDynBuilderFromDom();
    const f = formSeDynBuilderDraft.fields[idx];
    f.field_type = nextType;
    if (['radio', 'checkbox', 'select'].includes(nextType) && (!Array.isArray(f.options) || f.options.length < 2)) {
        f.options = ['Pilihan 1', 'Pilihan 2'];
    }
    renderFormSeDynamicBuilderModal();
}
window.onFormSeDynFieldTypeChange = onFormSeDynFieldTypeChange;

function addFormSeDynFieldOption(idx) {
    if (!formSeDynBuilderDraft || !formSeDynBuilderDraft.fields[idx]) return;
    syncFormSeDynBuilderFromDom();
    const f = formSeDynBuilderDraft.fields[idx];
    if (!Array.isArray(f.options)) f.options = [];
    const nextNum = f.options.length + 1;
    const letter = String.fromCharCode(65 + Math.min(25, f.options.length));
    f.options.push(formSeDynBuilderDraft.form_type === 'soal' ? `Opsi ${letter}` : `Pilihan ${nextNum}`);
    renderFormSeDynamicBuilderModal();
}
window.addFormSeDynFieldOption = addFormSeDynFieldOption;

function removeFormSeDynFieldOption(idx, optIdx) {
    if (!formSeDynBuilderDraft || !formSeDynBuilderDraft.fields[idx]) return;
    syncFormSeDynBuilderFromDom();
    const f = formSeDynBuilderDraft.fields[idx];
    if (!Array.isArray(f.options) || f.options.length <= 2) {
        if (typeof showToast === 'function') showToast('Minimal harus ada 2 pilihan jawaban.', 'info');
        return;
    }
    const optLabel = String(f.options[optIdx] || `Pilihan ${optIdx + 1}`);
    const performRemoveOpt = () => {
        if (!formSeDynBuilderDraft || !formSeDynBuilderDraft.fields[idx]) return;
        const fld = formSeDynBuilderDraft.fields[idx];
        if (!Array.isArray(fld.options) || fld.options.length <= 2) return;
        fld.options.splice(optIdx, 1);
        if (formSeDynBuilderDraft.form_type === 'soal') {
            if (fld.correct_index === optIdx) fld.correct_index = 0;
            else if (fld.correct_index > optIdx) fld.correct_index--;
        }
        renderFormSeDynamicBuilderModal();
    };
    if (typeof openFormSeConfirmDialog === 'function') {
        openFormSeConfirmDialog({
            title: 'Hapus Pilihan Jawaban?',
            message: `Hapus pilihan "${optLabel}" dari pertanyaan ini?`,
            confirmLabel: 'Ya, Hapus',
            cancelLabel: 'Batal',
            danger: true,
            onConfirm: performRemoveOpt
        });
    } else if (window.confirm(`Hapus pilihan "${optLabel}" dari pertanyaan ini?`)) {
        performRemoveOpt();
    }
}
window.removeFormSeDynFieldOption = removeFormSeDynFieldOption;

function setFormSeDynCorrectKey(idx, oIdx) {
    if (!formSeDynBuilderDraft || !formSeDynBuilderDraft.fields[idx]) return;
    formSeDynBuilderDraft.fields[idx].correct_index = Number(oIdx) || 0;
    const p = getFormSeDynThemePalette();
    const rows = document.querySelectorAll(`[data-fse-dyn-opt-row="${idx}"]`);
    rows.forEach(row => {
        const rowOptIdx = Number(row.getAttribute('data-fse-dyn-opt-idx'));
        const isKey = rowOptIdx === Number(oIdx);
        row.style.background = isKey ? (p.isDark ? 'rgba(16,185,129,0.16)' : '#ECFDF5') : p.boxBg;
        row.style.border = `1px solid ${isKey ? 'rgba(16,185,129,0.45)' : p.cardBorder}`;
        const letterEl = row.querySelector('[data-fse-dyn-opt-letter]');
        if (letterEl) letterEl.style.color = isKey ? '#059669' : p.subColor;
        const badgeEl = row.querySelector('[data-fse-dyn-key-badge]');
        if (badgeEl) badgeEl.classList.toggle('hidden', !isKey);
    });
}
window.setFormSeDynCorrectKey = setFormSeDynCorrectKey;

function renderFormSeDynamicBuilderModal() {
    const d = formSeDynBuilderDraft;
    if (!d) return;
    const p = getFormSeDynThemePalette();
    const isSoal = d.form_type === 'soal';
    const typeMeta = getFormSeTypeMeta(d.form_type);
    const prevScrollTop = document.getElementById('fse-dyn-builder-scroll')?.scrollTop || 0;

    let overlay = document.getElementById('modal-form-se-dyn-builder');
    if (!overlay) {
        overlay = document.createElement('div');
        overlay.id = 'modal-form-se-dyn-builder';
        overlay.className = 'fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4';
        overlay.style.cssText = `position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;padding:12px;background:${p.overlayBg};backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);`;
        const onKey = (e) => { if (e.key === 'Escape') closeFormSeDynamicBuilderModal(); };
        overlay._escHandler = onKey;
        overlay.addEventListener('click', (e) => { if (e.target === overlay) closeFormSeDynamicBuilderModal(); });
        document.addEventListener('keydown', onKey);
        document.body.appendChild(overlay);
    }

    const previewSrc = d.pendingPhoto
        ? d.pendingPhoto.dataUrl
        : (!d.removeExistingPhoto ? resolveFormSeBannerDisplayUrl(d) : '');
    const previewName = d.pendingPhoto
        ? `${d.pendingPhoto.fileName} (${Math.max(1, Math.round(d.pendingPhoto.sizeBytes / 1024))} KB)`
        : (d.photo_name || 'Foto terlampir (Google Drive)');

    const photoSectionHtml = previewSrc ? `
        <div class="rounded-xl p-2.5 flex items-center gap-3" style="background:${p.boxBg};border:1px solid ${p.cardBorder};">
            <img src="${escapeHtml(previewSrc)}" alt="Preview Foto Form SE" referrerpolicy="no-referrer"
                class="w-16 h-16 rounded-lg object-cover shrink-0 bg-black/20 border" style="border-color:${p.cardBorder};">
            <div class="min-w-0 flex-1">
                <p class="text-[11px] font-bold truncate" style="color:${p.titleColor};">${escapeHtml(previewName)}</p>
                <p class="text-[10px] mt-0.5" style="color:${p.subColor};">${d.pendingPhoto ? 'Siap diunggah ke Google Drive (GAS) saat simpan' : 'Tersimpan di Google Drive'}</p>
                <div class="flex items-center gap-2 mt-1.5">
                    <button type="button" onclick="document.getElementById('fse-dyn-photo-file')?.click()"
                        class="px-2.5 py-1 rounded-lg text-[10px] font-semibold bg-teal-600 hover:bg-teal-700 text-white cursor-pointer">Ganti Foto</button>
                    <button type="button" onclick="removeFormSeDynBuilderPhoto()"
                        class="px-2.5 py-1 rounded-lg text-[10px] font-semibold bg-red-500/15 hover:bg-red-500/25 text-red-500 cursor-pointer">Hapus</button>
                </div>
            </div>
        </div>
    ` : `
        <button type="button" onclick="document.getElementById('fse-dyn-photo-file')?.click()"
            class="w-full px-3 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            style="background:${p.boxBg};border:1px dashed ${p.cardBorder};color:${p.titleColor};">
            <i class="fa-regular fa-image text-teal-600"></i>
            <span>Lampirkan Foto</span>
        </button>
    `;

    const jabList = getFormSeMasterJabatanList(d.settings.audience_jabatan);
    const isAudAll = Boolean(d.settings.audience_all);
    const audCheckedSet = new Set((d.settings.audience_jabatan || []).map(x => String(x || '').trim().toLowerCase()));
    const audienceHtml = `
        <div class="rounded-xl p-3.5 space-y-2.5" style="background:${p.boxBg};border:1px solid ${p.cardBorder};">
            <div class="flex flex-wrap items-center justify-between gap-2">
                <span class="inline-flex items-center gap-1.5 text-[11px] font-bold" style="color:${p.titleColor};">
                    <i class="fa-solid fa-users text-teal-600 text-[11px]"></i>
                    <span>Audiens yang Boleh Melihat *</span>
                </span>
                <label class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10.5px] font-semibold cursor-pointer select-none"
                    style="background:${p.inputBg};border:1px solid ${p.cardBorder};color:${p.titleColor};">
                    <input type="checkbox" id="fse-dyn-aud-all" ${isAudAll ? 'checked' : ''}
                        onchange="toggleFormSeDynAudienceAll(this.checked)"
                        class="w-3.5 h-3.5 rounded accent-teal-600">
                    <span>Semua Karyawan</span>
                </label>
            </div>
            <div class="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                ${jabList.map(jab => {
                    const isChecked = isAudAll || audCheckedSet.has(jab.toLowerCase());
                    return `
                        <label class="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[10.5px] cursor-pointer transition-colors"
                            style="background:${p.inputBg};border:1px solid ${p.cardBorder};color:${p.titleColor};">
                            <input type="checkbox" value="${escapeHtml(jab)}" ${isChecked ? 'checked' : ''}
                                onchange="onFormSeDynAudienceSpecificChange()"
                                class="fse-dyn-aud-cb w-3.5 h-3.5 rounded accent-teal-600 shrink-0">
                            <span class="truncate">${escapeHtml(jab)}</span>
                        </label>
                    `;
                }).join('')}
            </div>
        </div>
    `;

    const settingsHtml = isSoal ? `
        <div class="rounded-xl p-3.5 space-y-2.5" style="background:${p.boxBg};border:1px solid ${p.cardBorder};">
            <p class="text-[10.5px] font-extrabold uppercase tracking-wide" style="color:${p.titleColor};">Pengaturan Penilaian Soal</p>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                <div>
                    <label class="block text-[10px] font-bold uppercase mb-1" style="color:${p.subColor};">Nilai Minimal Lulus (KKM 0-100)</label>
                    <input type="number" id="fse-dyn-kkm" min="0" max="100" value="${Number(d.settings.passing_score ?? 70)}"
                        class="w-full px-3 py-1.5 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-teal-500"
                        style="background:${p.inputBg};border:1px solid ${p.cardBorder};color:${p.titleColor};">
                </div>
                <div class="space-y-1.5 pt-1">
                    <label class="flex items-center gap-2 cursor-pointer select-none">
                        <input type="checkbox" id="fse-dyn-show-score" ${d.settings.show_score_to_user ? 'checked' : ''} class="w-4 h-4 rounded accent-teal-600">
                        <span class="text-xs font-medium" style="color:${p.titleColor};">Tampilkan nilai akhir langsung setelah selesai</span>
                    </label>
                    <label class="flex items-center gap-2 cursor-pointer select-none">
                        <input type="checkbox" id="fse-dyn-show-key" ${d.settings.show_correct_answers ? 'checked' : ''} class="w-4 h-4 rounded accent-teal-600">
                        <span class="text-xs font-medium" style="color:${p.titleColor};">Tampilkan pembahasan kunci jawaban</span>
                    </label>
                    <label class="flex items-center gap-2 cursor-pointer select-none">
                        <input type="checkbox" id="fse-dyn-allow-retake" ${d.settings.allow_retake ? 'checked' : ''} class="w-4 h-4 rounded accent-teal-600">
                        <span class="text-xs font-medium" style="color:${p.titleColor};">Izinkan karyawan mengerjakan ulang</span>
                    </label>
                </div>
            </div>
        </div>
    ` : `
        <div class="rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2" style="background:${p.boxBg};border:1px solid ${p.cardBorder};">
            <label class="inline-flex items-center gap-2 cursor-pointer select-none">
                <input type="checkbox" id="fse-dyn-allow-edit" ${d.settings.allow_edit ? 'checked' : ''} class="w-4 h-4 rounded accent-teal-600">
                <span class="text-xs font-semibold" style="color:${p.titleColor};">Izinkan pengisi mengedit jawaban setelah dikirim</span>
            </label>
        </div>
    `;

    const fieldsHtml = d.fields.length ? d.fields.map((f, idx) => {
        const moveUpDisabled = idx === 0;
        const moveDownDisabled = idx === d.fields.length - 1;
        if (isSoal) {
            const opts = Array.isArray(f.options) && f.options.length ? f.options : ['Opsi A', 'Opsi B'];
            return `
                <div class="rounded-xl p-3.5 space-y-2.5" style="background:${p.inputBg};border:1px solid ${p.cardBorder};">
                    <div class="flex items-center justify-between gap-2">
                        <div class="flex items-center gap-2">
                            <span class="px-2 py-0.5 rounded-lg text-[10px] font-mono font-bold bg-indigo-500/15 text-indigo-600">Soal ${idx + 1}</span>
                            <div class="inline-flex items-center gap-1 text-[10.5px]" style="color:${p.subColor};">
                                <span>Bobot:</span>
                                <input type="number" id="fse-dyn-q-pts-${idx}" min="1" max="1000" value="${Number(f.points || 10)}"
                                    class="w-16 px-2 py-0.5 rounded-lg text-xs font-mono focus:outline-none"
                                    style="background:${p.boxBg};border:1px solid ${p.cardBorder};color:${p.titleColor};">
                            </div>
                        </div>
                        <div class="flex items-center gap-1">
                            <button type="button" ${moveUpDisabled ? 'disabled' : `onclick="moveFormSeDynBuilderField(${idx}, -1)"`} title="Naik"
                                class="w-7 h-7 rounded-lg flex items-center justify-center ${moveUpDisabled ? 'opacity-30' : 'cursor-pointer hover:bg-gray-500/10'}" style="color:${p.subColor};"><i class="fa-solid fa-arrow-up text-[10px]"></i></button>
                            <button type="button" ${moveDownDisabled ? 'disabled' : `onclick="moveFormSeDynBuilderField(${idx}, 1)"`} title="Turun"
                                class="w-7 h-7 rounded-lg flex items-center justify-center ${moveDownDisabled ? 'opacity-30' : 'cursor-pointer hover:bg-gray-500/10'}" style="color:${p.subColor};"><i class="fa-solid fa-arrow-down text-[10px]"></i></button>
                            <button type="button" onclick="duplicateFormSeDynBuilderField(${idx})" title="Duplikat Soal"
                                class="w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer hover:bg-gray-500/10" style="color:${p.subColor};"><i class="fa-regular fa-copy text-[10px]"></i></button>
                            <button type="button" onclick="removeFormSeDynBuilderField(${idx})" title="Hapus Soal"
                                class="w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer text-red-500 hover:bg-red-500/10"><i class="fa-solid fa-trash-can text-[10px]"></i></button>
                        </div>
                    </div>
                    <textarea id="fse-dyn-f-label-${idx}" rows="2" placeholder="Tulis pertanyaan soal di sini..."
                        class="w-full px-3 py-2 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-teal-500 resize-y"
                        style="background:${p.boxBg};border:1px solid ${p.cardBorder};color:${p.titleColor};">${escapeHtml(f.label)}</textarea>
                    <div class="space-y-1.5">
                        <div class="flex items-center justify-between">
                            <span class="text-[10px] font-bold uppercase tracking-wide" style="color:${p.subColor};">Pilihan Jawaban (pilih radio untuk Kunci Jawaban Benar)</span>
                            <button type="button" onclick="addFormSeDynFieldOption(${idx})" class="text-[10.5px] font-bold text-teal-600 hover:underline cursor-pointer">+ Tambah Opsi</button>
                        </div>
                        ${opts.map((optVal, oIdx) => {
                            const letter = String.fromCharCode(65 + Math.min(25, oIdx));
                            const isKey = Number(f.correct_index) === oIdx;
                            return `
                                <div data-fse-dyn-opt-row="${idx}" data-fse-dyn-opt-idx="${oIdx}" class="flex items-center gap-2 rounded-xl px-2.5 py-1.5" style="background:${isKey ? (p.isDark ? 'rgba(16,185,129,0.16)' : '#ECFDF5') : p.boxBg};border:1px solid ${isKey ? 'rgba(16,185,129,0.45)' : p.cardBorder};">
                                    <input type="radio" name="fse-dyn-key-${idx}" value="${oIdx}" ${isKey ? 'checked' : ''}
                                        onchange="setFormSeDynCorrectKey(${idx}, ${oIdx})"
                                        title="Tandai sebagai kunci jawaban benar" class="accent-emerald-600 cursor-pointer shrink-0">
                                    <span data-fse-dyn-opt-letter class="text-[10.5px] font-mono font-bold w-4 shrink-0" style="color:${isKey ? '#059669' : p.subColor};">${letter}.</span>
                                    <input type="text" data-fse-dyn-opt="${idx}" value="${escapeHtml(optVal)}" placeholder="Isi opsi ${letter}..."
                                        class="flex-1 bg-transparent text-xs focus:outline-none" style="color:${p.titleColor};">
                                    <span data-fse-dyn-key-badge class="${isKey ? '' : 'hidden '}text-[9px] font-bold text-emerald-600 shrink-0 px-1.5 py-0.5 rounded bg-emerald-500/10">Kunci</span>
                                    <button type="button" onclick="removeFormSeDynFieldOption(${idx}, ${oIdx})" title="Hapus Opsi"
                                        class="w-6 h-6 rounded flex items-center justify-center text-gray-400 hover:text-red-500 cursor-pointer shrink-0"><i class="fa-solid fa-xmark text-[10px]"></i></button>
                                </div>
                            `;
                        }).join('')}
                    </div>
                </div>
            `;
        }

        const showOpts = ['radio', 'checkbox', 'select'].includes(f.field_type);
        const opts = Array.isArray(f.options) && f.options.length ? f.options : ['Pilihan 1', 'Pilihan 2'];
        const fieldTypes = [
            { k: 'text', l: 'Teks Singkat' },
            { k: 'textarea', l: 'Paragraf / Alamat' },
            { k: 'number', l: 'Angka' },
            { k: 'date', l: 'Tanggal' },
            { k: 'radio', l: 'Pilihan Ganda (1 Pilih)' },
            { k: 'checkbox', l: 'Kotak Centang (Banyak)' },
            { k: 'select', l: 'Dropdown' }
        ];
        return `
            <div class="rounded-xl p-3.5 space-y-2.5" style="background:${p.inputBg};border:1px solid ${p.cardBorder};">
                <div class="flex flex-wrap items-center justify-between gap-2">
                    <span class="px-2 py-0.5 rounded-lg text-[10px] font-mono font-bold bg-sky-500/15 text-sky-600">Pertanyaan ${idx + 1}</span>
                    <div class="flex items-center gap-1">
                        <label class="inline-flex items-center gap-1.5 text-[10.5px] font-semibold mr-2 cursor-pointer" style="color:${p.subColor};">
                            <input type="checkbox" id="fse-dyn-f-req-${idx}" ${f.required ? 'checked' : ''} class="rounded accent-teal-600">
                            <span>Wajib diisi</span>
                        </label>
                        <button type="button" ${moveUpDisabled ? 'disabled' : `onclick="moveFormSeDynBuilderField(${idx}, -1)"`} title="Naik"
                            class="w-7 h-7 rounded-lg flex items-center justify-center ${moveUpDisabled ? 'opacity-30' : 'cursor-pointer hover:bg-gray-500/10'}" style="color:${p.subColor};"><i class="fa-solid fa-arrow-up text-[10px]"></i></button>
                        <button type="button" ${moveDownDisabled ? 'disabled' : `onclick="moveFormSeDynBuilderField(${idx}, 1)"`} title="Turun"
                            class="w-7 h-7 rounded-lg flex items-center justify-center ${moveDownDisabled ? 'opacity-30' : 'cursor-pointer hover:bg-gray-500/10'}" style="color:${p.subColor};"><i class="fa-solid fa-arrow-down text-[10px]"></i></button>
                        <button type="button" onclick="duplicateFormSeDynBuilderField(${idx})" title="Duplikat"
                            class="w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer hover:bg-gray-500/10" style="color:${p.subColor};"><i class="fa-regular fa-copy text-[10px]"></i></button>
                        <button type="button" onclick="removeFormSeDynBuilderField(${idx})" title="Hapus"
                            class="w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer text-red-500 hover:bg-red-500/10"><i class="fa-solid fa-trash-can text-[10px]"></i></button>
                    </div>
                </div>
                <div class="grid grid-cols-1 sm:grid-cols-12 gap-2">
                    <div class="sm:col-span-7">
                        <input type="text" id="fse-dyn-f-label-${idx}" value="${escapeHtml(f.label)}" placeholder="Tulis pertanyaan atau nama kolom (mis. Alamat Domisili)..."
                            class="w-full px-3 py-2 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-teal-500"
                            style="background:${p.boxBg};border:1px solid ${p.cardBorder};color:${p.titleColor};">
                    </div>
                    <div class="sm:col-span-5">
                        <select id="fse-dyn-f-type-${idx}" onchange="onFormSeDynFieldTypeChange(${idx}, this.value)"
                            class="w-full px-3 py-2 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-teal-500"
                            style="background:${p.boxBg};border:1px solid ${p.cardBorder};color:${p.titleColor};">
                            ${fieldTypes.map(ft => `<option value="${ft.k}" ${f.field_type === ft.k ? 'selected' : ''}>${ft.l}</option>`).join('')}
                        </select>
                    </div>
                </div>
                ${!showOpts ? `
                    <input type="text" id="fse-dyn-f-ph-${idx}" value="${escapeHtml(f.placeholder || '')}" placeholder="Teks petunjuk pengisian opsional (placeholder)..."
                        class="w-full px-3 py-1.5 rounded-xl text-[11px] focus:outline-none"
                        style="background:${p.boxBg};border:1px solid ${p.cardBorder};color:${p.titleColor};">
                ` : `
                    <div class="space-y-1.5 pt-1">
                        <div class="flex items-center justify-between">
                            <span class="text-[10px] font-bold uppercase tracking-wide" style="color:${p.subColor};">Daftar Pilihan</span>
                            <button type="button" onclick="addFormSeDynFieldOption(${idx})" class="text-[10.5px] font-bold text-teal-600 hover:underline cursor-pointer">+ Tambah Pilihan</button>
                        </div>
                        <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                            ${opts.map((optVal, oIdx) => `
                                <div class="flex items-center gap-1.5 rounded-xl px-2.5 py-1.5" style="background:${p.boxBg};border:1px solid ${p.cardBorder};">
                                    <span class="text-[10px] font-mono shrink-0" style="color:${p.subColor};">${oIdx + 1}.</span>
                                    <input type="text" data-fse-dyn-opt="${idx}" value="${escapeHtml(optVal)}" placeholder="Pilihan ${oIdx + 1}"
                                        class="flex-1 bg-transparent text-xs focus:outline-none min-w-0" style="color:${p.titleColor};">
                                    <button type="button" onclick="removeFormSeDynFieldOption(${idx}, ${oIdx})" title="Hapus Pilihan"
                                        class="w-5 h-5 rounded flex items-center justify-center text-gray-400 hover:text-red-500 cursor-pointer shrink-0"><i class="fa-solid fa-xmark text-[10px]"></i></button>
                                </div>
                            `).join('')}
                        </div>
                    </div>
                `}
            </div>
        `;
    }).join('') : `
        <div class="py-8 text-center text-xs" style="color:${p.subColor};">Belum ada ${isSoal ? 'soal' : 'pertanyaan'}. Klik tombol tambah di atas.</div>
    `;

    overlay.innerHTML = `
        <div role="dialog" aria-modal="true" class="w-full max-w-[760px] max-h-[90vh] flex flex-col rounded-2xl shadow-2xl overflow-hidden" style="width:100%;max-width:760px;max-height:90vh;display:flex;flex-direction:column;background:${p.cardBg};border:1px solid ${p.cardBorder};">
            <div class="px-5 py-3.5 flex items-center justify-between gap-3 shrink-0" style="border-bottom:1px solid ${p.cardBorder};">
                <div class="min-w-0">
                    <div class="flex flex-wrap items-center gap-2">
                        <h3 class="text-[15px] font-extrabold" style="color:${p.titleColor};">${d.isEdit ? `Edit ${typeMeta.label}` : `Buat ${typeMeta.label}`}</h3>
                        ${!d.isEdit ? `<button type="button" onclick="closeFormSeDynamicBuilderModal(true); openFormSeTypePickerModal();" class="px-2 py-0.5 rounded-lg text-[10px] font-semibold bg-teal-500/10 text-teal-600 hover:bg-teal-500/20 cursor-pointer">Ganti Jenis</button>` : ''}
                    </div>
                    <p class="text-[11px] mt-0.5" style="color:${p.subColor};">${escapeHtml(typeMeta.desc)}</p>
                </div>
                <button type="button" onclick="closeFormSeDynamicBuilderModal()" class="w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer shrink-0" style="background:${p.boxBg};color:${p.subColor};">
                    <i class="fa-solid fa-xmark text-xs"></i>
                </button>
            </div>

            <div id="fse-dyn-builder-scroll" class="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1">
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div class="sm:col-span-2">
                        <label class="block text-[10.5px] font-bold uppercase tracking-wide mb-1" style="color:${p.subColor};">Judul Form *</label>
                        <input type="text" id="fse-dyn-judul" value="${escapeHtml(d.judul)}"
                            placeholder="${isSoal ? 'Contoh: Post Test Keselamatan Kerja Support Equipment' : 'Contoh: Pendataan Biodata & Ukuran Seragam Karyawan SE'}"
                            class="w-full px-3 py-2 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-teal-500"
                            style="background:${p.inputBg};border:1px solid ${p.cardBorder};color:${p.titleColor};">
                    </div>
                    <div>
                        <label class="block text-[10.5px] font-bold uppercase tracking-wide mb-1" style="color:${p.subColor};">Label / Topik Singkat</label>
                        <input type="text" id="fse-dyn-tag" value="${escapeHtml(d.nama_barang)}"
                            placeholder="${isSoal ? 'Contoh: Safety / Evaluasi' : 'Contoh: Biodata / Survei'}"
                            class="w-full px-3 py-2 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-teal-500"
                            style="background:${p.inputBg};border:1px solid ${p.cardBorder};color:${p.titleColor};">
                    </div>
                    <div>
                        <label class="block text-[10.5px] font-bold uppercase tracking-wide mb-1" style="color:${p.subColor};">Status Form</label>
                        <select id="fse-dyn-status" class="w-full px-3 py-2 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-teal-500"
                            style="background:${p.inputBg};border:1px solid ${p.cardBorder};color:${p.titleColor};">
                            <option value="open" ${d.status === 'open' ? 'selected' : ''}>Aktif (Bisa Diisi Manpower)</option>
                            <option value="closed" ${d.status === 'closed' ? 'selected' : ''}>Ditutup</option>
                        </select>
                    </div>
                    <div class="sm:col-span-2">
                        <label class="block text-[10.5px] font-bold uppercase tracking-wide mb-1" style="color:${p.subColor};">Deskripsi / Petunjuk</label>
                        <textarea id="fse-dyn-deskripsi" rows="2"
                            placeholder="${isSoal ? 'Contoh: Kerjakan semua soal dengan teliti. Nilai akhir otomatis tampil setelah selesai.' : 'Contoh: Mohon isi seluruh data dengan benar sesuai data terbaru Anda.'}"
                            class="w-full px-3 py-2 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-teal-500 resize-none"
                            style="background:${p.inputBg};border:1px solid ${p.cardBorder};color:${p.titleColor};">${escapeHtml(d.deskripsi)}</textarea>
                    </div>
                    <div class="sm:col-span-2">
                        <label class="block text-[10.5px] font-bold uppercase tracking-wide mb-1.5" style="color:${p.subColor};">Foto Lampiran (Opsional)</label>
                        <input type="file" id="fse-dyn-photo-file" accept="image/*" class="hidden" onchange="handleFormSeDynBuilderPhotoChange(this)">
                        ${photoSectionHtml}
                    </div>
                    <div class="sm:col-span-2">
                        <label class="inline-flex items-center gap-2 cursor-pointer select-none">
                            <input type="checkbox" id="fse-dyn-beranda" ${d.show_on_beranda ? 'checked' : ''} class="w-4 h-4 rounded accent-teal-600">
                            <span class="text-xs font-semibold" style="color:${p.titleColor};">Tampilkan form ini di Beranda</span>
                        </label>
                    </div>
                </div>

                ${audienceHtml}
                ${settingsHtml}

                <div class="rounded-xl overflow-hidden" style="border:1px solid ${p.cardBorder};background:${p.boxBg};">
                    <div class="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2" style="border-bottom:1px solid ${p.cardBorder};">
                        <span class="text-[11px] font-extrabold uppercase tracking-wide" style="color:${p.titleColor};">
                            ${isSoal ? `Daftar Soal (${d.fields.length})` : `Daftar Pertanyaan / Kolom Isian (${d.fields.length})`}
                        </span>
                        <div class="flex flex-wrap items-center gap-1.5">
                            ${!isSoal ? `
                                <button type="button" onclick="addFormSeBiodataTemplateFields()"
                                    class="px-2.5 py-1.5 rounded-lg text-[10.5px] font-bold bg-sky-500/15 text-sky-600 hover:bg-sky-500/25 cursor-pointer">
                                    + Template Biodata
                                </button>
                            ` : ''}
                            <button type="button" onclick="addFormSeDynBuilderField()"
                                class="px-3 py-1.5 rounded-lg text-[10.5px] font-bold bg-teal-600 hover:bg-teal-700 text-white cursor-pointer">
                                ${isSoal ? '+ Tambah Soal' : '+ Tambah Pertanyaan'}
                            </button>
                        </div>
                    </div>
                    <div class="p-3 space-y-2.5">${fieldsHtml}</div>
                </div>
            </div>

            <div class="px-5 py-3 flex items-center justify-between gap-3 shrink-0" style="border-top:1px solid ${p.cardBorder};">
                <p class="text-[11px]" style="color:${p.subColor};">Total: <strong style="color:${p.titleColor};">${d.fields.length}</strong> ${isSoal ? 'soal' : 'pertanyaan'}</p>
                <div class="flex items-center gap-2">
                    <button type="button" id="btn-fse-dyn-builder-cancel" onclick="closeFormSeDynamicBuilderModal()" class="px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer" style="background:${p.boxBg};color:${p.subColor};">Batal</button>
                    <button type="button" id="btn-fse-dyn-builder-save" onclick="saveFormSeDynamicBuilderDraft()"
                        class="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer">
                        <span>${d.isEdit ? 'Simpan Perubahan' : `Publikasikan ${typeMeta.label}`}</span>
                    </button>
                </div>
            </div>
        </div>
    `;
    const nextScrollEl = document.getElementById('fse-dyn-builder-scroll');
    if (nextScrollEl && prevScrollTop > 0) {
        nextScrollEl.scrollTop = prevScrollTop;
    }
}

async function saveFormSeDynamicBuilderDraft() {
    if (_formSeDynSavingBuilder || !formSeDynBuilderDraft || !isFormSeAdmin()) return;
    syncFormSeDynBuilderFromDom();

    const d = formSeDynBuilderDraft;
    const isSoal = d.form_type === 'soal';
    const judul = String(d.judul || '').trim();
    if (!judul) {
        if (typeof showToast === 'function') showToast('Judul Form wajib diisi.', 'error');
        document.getElementById('fse-dyn-judul')?.focus();
        return;
    }

    if (!d.settings.audience_all && (!Array.isArray(d.settings.audience_jabatan) || d.settings.audience_jabatan.length === 0)) {
        if (typeof showToast === 'function') showToast('Pilih "Semua Karyawan" atau minimal satu jabatan audiens.', 'error');
        return;
    }

    const validFields = d.fields.filter(f => String(f.label || '').trim() !== '');
    if (!validFields.length) {
        if (typeof showToast === 'function') showToast(`Minimal isi 1 ${isSoal ? 'soal' : 'pertanyaan'}.`, 'error');
        return;
    }

    if (isSoal) {
        for (let i = 0; i < validFields.length; i++) {
            const q = validFields[i];
            const rawOpts = Array.isArray(q.options) ? q.options : [];
            const prevCorrectRaw = rawOpts[Number(q.correct_index)];
            const cleanOpts = [];
            let remappedCorrect = -1;
            rawOpts.forEach((o, rawIdx) => {
                const trimmed = String(o || '').trim();
                if (!trimmed) return;
                if (rawIdx === Number(q.correct_index)) remappedCorrect = cleanOpts.length;
                cleanOpts.push(trimmed);
            });
            if (cleanOpts.length < 2) {
                if (typeof showToast === 'function') showToast(`Soal ${i + 1} minimal harus memiliki 2 pilihan jawaban yang terisi.`, 'error');
                return;
            }
            if (remappedCorrect < 0 && prevCorrectRaw !== undefined) {
                const matchIdx = cleanOpts.findIndex(opt => opt === String(prevCorrectRaw).trim());
                remappedCorrect = matchIdx >= 0 ? matchIdx : 0;
            }
            q.options = cleanOpts;
            q.correct_index = (remappedCorrect >= 0 && remappedCorrect < cleanOpts.length) ? remappedCorrect : 0;
        }
    } else {
        for (let i = 0; i < validFields.length; i++) {
            const fld = validFields[i];
            if (['radio', 'checkbox', 'select'].includes(fld.field_type)) {
                const cleanOpts = (fld.options || []).map(o => String(o || '').trim()).filter(Boolean);
                if (cleanOpts.length < 2) {
                    if (typeof showToast === 'function') showToast(`Pertanyaan "${fld.label}" minimal butuh 2 pilihan.`, 'error');
                    return;
                }
                fld.options = cleanOpts;
            }
        }
    }

    const actor = getFormSeLoginActor();
    const nowIso = new Date().toISOString();
    const existing = formSeState.find(f => f.id === d.id);
    const typeMeta = getFormSeTypeMeta(d.form_type);

    const saveBtn = document.getElementById('btn-fse-dyn-builder-save');
    const cancelBtn = document.getElementById('btn-fse-dyn-builder-cancel');
    let nextPhotoCode = d.removeExistingPhoto ? '' : String(d.photo_media_code || '');
    let nextPhotoUrl = d.removeExistingPhoto ? '' : String(d.photo_url || '');
    let nextPhotoFileId = d.removeExistingPhoto ? '' : String(d.photo_drive_file_id || '');
    let nextPhotoName = d.removeExistingPhoto ? '' : String(d.photo_name || '');
    const oldPhotoFileId = existing ? String(existing.photo_drive_file_id || '') : '';
    const oldPhotoCode = existing ? String(existing.photo_media_code || '') : '';

    if (d.pendingPhoto) {
        _formSeDynSavingBuilder = true;
        if (saveBtn) {
            saveBtn.disabled = true;
            saveBtn.style.opacity = '0.75';
            saveBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin text-[11px]"></i><span>Mengunggah Foto ke Drive...</span>';
        }
        if (cancelBtn) cancelBtn.disabled = true;
        try {
            if (typeof isGasConfigured !== 'function' || !isGasConfigured() || typeof uploadMediaToGas !== 'function') {
                throw new Error('Konfigurasi Google Drive (GAS) belum tersedia.');
            }
            const safeSlug = String(judul || 'FormSE').replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 32);
            const uploadFileName = `Banner_${safeSlug}_${Date.now()}.jpg`;
            const gasRes = await uploadMediaToGas({
                module: 'FORM_SE',
                refId: d.id,
                nrp: actor.nrp || 'ADMIN',
                label: `Banner ${typeMeta.label} - ${judul}`,
                fileName: uploadFileName,
                mimeType: 'image/jpeg',
                dataUrl: d.pendingPhoto.dataUrl
            });
            if (!gasRes || (!gasRes.viewUrl && !gasRes.driveUrl && !gasRes.fileId)) {
                throw new Error('Upload foto ke Google Drive gagal.');
            }
            nextPhotoCode = String(gasRes.mediaCode || '').trim();
            nextPhotoUrl = String(gasRes.viewUrl || gasRes.driveUrl || '').trim();
            nextPhotoFileId = String(gasRes.fileId || '').trim();
            nextPhotoName = String(d.pendingPhoto.fileName || uploadFileName).trim();
            if ((oldPhotoFileId || oldPhotoCode) && typeof deleteMediaFromGas === 'function') {
                deleteMediaFromGas({ fileId: oldPhotoFileId, mediaCode: oldPhotoCode }).catch(() => { });
            }
        } catch (uploadErr) {
            _formSeDynSavingBuilder = false;
            if (saveBtn) {
                saveBtn.disabled = false;
                saveBtn.style.opacity = '1';
                saveBtn.innerHTML = d.isEdit ? 'Simpan Perubahan' : `Publikasikan ${typeMeta.label}`;
            }
            if (cancelBtn) cancelBtn.disabled = false;
            if (typeof showToast === 'function') showToast(uploadErr?.message || 'Gagal mengunggah foto ke Google Drive.', 'error');
            return;
        }
    } else if (d.removeExistingPhoto && (oldPhotoFileId || oldPhotoCode) && typeof deleteMediaFromGas === 'function') {
        deleteMediaFromGas({ fileId: oldPhotoFileId, mediaCode: oldPhotoCode }).catch(() => { });
    }

    const formObj = normalizeFormSeHeaderRow({
        id: d.id,
        judul,
        deskripsi: String(d.deskripsi || '').trim(),
        nama_barang: String(d.nama_barang || '').trim(),
        kategori: typeMeta.defaultKategori,
        form_type: d.form_type,
        schema_json: validFields,
        settings_json: d.settings,
        status: d.status === 'closed' ? 'closed' : 'open',
        show_on_beranda: Boolean(d.show_on_beranda),
        photo_media_code: nextPhotoCode,
        photo_url: nextPhotoUrl,
        photo_drive_file_id: nextPhotoFileId,
        photo_name: nextPhotoName,
        created_by: existing ? existing.created_by : actor.nama,
        created_by_nrp: existing ? existing.created_by_nrp : actor.nrp,
        updated_by: actor.nama,
        created_at: existing ? existing.created_at : nowIso,
        updated_at: nowIso
    });

    const fIdx = formSeState.findIndex(f => f.id === formObj.id);
    if (fIdx >= 0) formSeState[fIdx] = formObj;
    else formSeState.unshift(formObj);
    saveFormSeCacheLocal();

    _formSeDynSavingBuilder = true;
    if (saveBtn) {
        saveBtn.disabled = true;
        saveBtn.style.opacity = '0.75';
        saveBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin text-[11px]"></i><span>Menyimpan Form...</span>';
    }
    if (cancelBtn) cancelBtn.disabled = true;

    let res = { ok: false, localOnly: true };
    try {
        res = await pushFormSeHeaderAndItemsToSupabase(formObj, [], []);
    } finally {
        _formSeDynSavingBuilder = false;
    }

    const wasEdit = d.isEdit;
    const savedId = formObj.id;
    closeFormSeDynamicBuilderModal(true);
    formSeActiveId = savedId;
    formSeDynDetailTab = 'rekap';
    refreshAllFormSeViews();

    if (typeof showToast === 'function') {
        if (res.ok) {
            showToast(wasEdit ? `${typeMeta.label} "${judul}" diperbarui.` : `${typeMeta.label} "${judul}" berhasil dipublikasikan.`, 'success');
        } else if (res.localOnly) {
            showToast(wasEdit ? `${typeMeta.label} "${judul}" diperbarui lokal.` : `${typeMeta.label} "${judul}" dibuat secara lokal.`, 'success');
        } else {
            const msg = String(res?.error?.message || res?.error || '');
            showToast(msg || `Tersimpan lokal, namun sinkron cloud gagal. Jalankan supabase/setup_form_se.sql terlebih dahulu.`, 'error');
        }
    }
}
window.saveFormSeDynamicBuilderDraft = saveFormSeDynamicBuilderDraft;

/* =====================================================================
 * 4. TAMPILAN PENGISIAN & REKAP — FORM PENGISIAN & FORM SOAL
 * ===================================================================== */

function findMyFormSeDynResponse(formObj, actor) {
    const responses = getFormSeResponsesForForm(formObj.id);
    return responses.find(r =>
        isFormSeSamePerson(r.respondent_nrp, r.respondent_nama, actor.nrp, actor.nama)
    ) || null;
}

function formatFormSeDynAnswerDisplay(field, rawVal, formType) {
    if (formType === 'soal') {
        if (rawVal === undefined || rawVal === null || rawVal === '') return '-';
        const idx = Number(rawVal);
        if (Number.isFinite(idx) && Array.isArray(field.options) && field.options[idx] !== undefined) {
            const letter = String.fromCharCode(65 + Math.min(25, idx));
            return `${letter}. ${field.options[idx]}`;
        }
        return String(rawVal);
    }
    if (Array.isArray(rawVal)) {
        return rawVal.length ? rawVal.join(', ') : '-';
    }
    const str = String(rawVal ?? '').trim();
    return str || '-';
}

function renderFormSeDynamicUserRunnerHtml(formObj, actor, existingResp) {
    const formType = normalizeFormSeType(formObj.form_type);
    const isSoal = formType === 'soal';
    const isClosed = formObj.status === 'closed';
    const fields = getFormSeDynFields(formObj);
    const settings = getFormSeDynSettings(formObj);
    const mode = _formSeDynUserMode[formObj.id] || null;
    const isEditingOrRetaking = (mode === 'edit' && !isSoal && settings.allow_edit)
        || (mode === 'retake' && isSoal && settings.allow_retake);

    if (existingResp && !isEditingOrRetaking) {
        if (isSoal) {
            const pct = existingResp.score_pct !== null ? Math.round(Number(existingResp.score_pct)) : 0;
            const passed = Boolean(existingResp.passed);
            const answers = existingResp.answers_json || {};
            return `
                <div class="p-4 sm:p-5 space-y-4">
                    <div class="rounded-2xl border ${settings.show_score_to_user ? (passed ? 'border-emerald-200 bg-emerald-50/50' : 'border-amber-200 bg-amber-50/50') : 'border-teal-200 bg-teal-50/40'} p-4 sm:p-5 text-center space-y-2">
                        <p class="text-[10.5px] font-bold uppercase tracking-wider text-gray-500">Hasil Pengerjaan Anda</p>
                        ${settings.show_score_to_user ? `
                            <div class="flex items-baseline justify-center gap-1.5">
                                <span class="text-4xl font-extrabold font-mono ${passed ? 'text-emerald-700' : 'text-amber-700'}">${pct}</span>
                                <span class="text-sm font-bold text-gray-400">/ 100</span>
                            </div>
                            <div class="flex flex-wrap items-center justify-center gap-2">
                                <span class="px-3 py-0.5 rounded-full text-[11px] font-extrabold uppercase ${passed ? 'bg-emerald-600 text-white' : 'bg-amber-500 text-white'}">${passed ? 'LULUS' : 'BELUM LULUS'}</span>
                                <span class="text-xs font-semibold text-gray-700">Benar: <strong class="font-mono">${existingResp.correct_count}/${existingResp.total_questions}</strong> soal</span>
                                <span class="text-xs text-gray-500">(KKM: ${settings.passing_score})</span>
                            </div>
                        ` : `
                            <div class="w-11 h-11 rounded-full bg-teal-100 text-teal-700 flex items-center justify-center mx-auto">
                                <i class="fa-solid fa-circle-check text-lg"></i>
                            </div>
                            <p class="text-sm font-extrabold text-gray-900">Jawaban Soal Sudah Terkirim</p>
                        `}
                        <p class="text-[10.5px] text-gray-500 font-mono">Disubmit: ${escapeHtml(formatFormSeTimestampWita(existingResp.submitted_at))}</p>
                        ${settings.allow_retake && !isClosed ? `
                            <div class="pt-2">
                                <button type="button" onclick="setFormSeDynUserMode('${escapeJsString(formObj.id)}', 'retake')"
                                    class="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold cursor-pointer">
                                    Kerjakan Ulang
                                </button>
                            </div>
                        ` : ''}
                    </div>

                    ${settings.show_correct_answers ? `
                        <div class="space-y-2.5">
                            <p class="text-[11px] font-extrabold uppercase tracking-wide text-gray-500">Pembahasan Jawaban</p>
                            ${fields.map((q, idx) => {
                                const chosenRaw = answers[q.id];
                                const chosenIdx = (chosenRaw === '' || chosenRaw === null || chosenRaw === undefined) ? -1 : Number(chosenRaw);
                                const isRight = chosenIdx === Number(q.correct_index);
                                const chosenText = chosenIdx >= 0 && q.options[chosenIdx] !== undefined
                                    ? `${String.fromCharCode(65 + chosenIdx)}. ${q.options[chosenIdx]}`
                                    : 'Tidak dijawab';
                                const keyText = q.options[q.correct_index] !== undefined
                                    ? `${String.fromCharCode(65 + Number(q.correct_index))}. ${q.options[q.correct_index]}`
                                    : '-';
                                return `
                                    <div class="rounded-xl border ${isRight ? 'border-emerald-200 bg-emerald-50/35' : 'border-red-200 bg-red-50/35'} p-3.5 space-y-1.5">
                                        <div class="flex items-start justify-between gap-2">
                                            <p class="text-xs font-bold text-gray-900">${idx + 1}. ${escapeHtml(q.label)}</p>
                                            <span class="px-2 py-0.5 rounded-full text-[9.5px] font-bold shrink-0 ${isRight ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}">${isRight ? 'Benar' : 'Salah'}</span>
                                        </div>
                                        <p class="text-[11px] text-gray-700">Jawaban Anda: <strong>${escapeHtml(chosenText)}</strong></p>
                                        ${!isRight ? `<p class="text-[11px] text-emerald-700">Kunci Benar: <strong>${escapeHtml(keyText)}</strong></p>` : ''}
                                    </div>
                                `;
                            }).join('')}
                        </div>
                    ` : ''}
                </div>
            `;
        }

        const answers = existingResp.answers_json || {};
        return `
            <div class="p-4 sm:p-5 space-y-4">
                <div class="rounded-2xl border border-emerald-200 bg-emerald-50/45 p-4 flex flex-wrap items-center justify-between gap-3">
                    <div class="flex items-center gap-3 min-w-0">
                        <div class="w-10 h-10 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                            <i class="fa-solid fa-circle-check text-base"></i>
                        </div>
                        <div class="min-w-0">
                            <p class="text-xs font-extrabold text-gray-900">Terima kasih, jawaban Anda sudah tercatat</p>
                            <p class="text-[10.5px] text-gray-500 font-mono mt-0.5">${escapeHtml(formatFormSeTimestampWita(existingResp.submitted_at))}</p>
                        </div>
                    </div>
                    ${settings.allow_edit && !isClosed ? `
                        <button type="button" onclick="setFormSeDynUserMode('${escapeJsString(formObj.id)}', 'edit')"
                            class="px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold cursor-pointer shrink-0">
                            Edit Jawaban
                        </button>
                    ` : ''}
                </div>
                <div class="rounded-xl border border-gray-200 divide-y divide-gray-100">
                    ${fields.map((f, idx) => `
                        <div class="px-4 py-3 space-y-0.5">
                            <p class="text-[11px] font-semibold text-gray-500">${idx + 1}. ${escapeHtml(f.label)}</p>
                            <p class="text-xs font-bold text-gray-900 whitespace-pre-line break-words">${escapeHtml(formatFormSeDynAnswerDisplay(f, answers[f.id], 'pengisian'))}</p>
                        </div>
                    `).join('')}
                </div>
            </div>
        `;
    }

    if (isClosed) {
        return `
            <div class="py-12 px-5 text-center space-y-2">
                <div class="w-11 h-11 rounded-full bg-gray-100 text-gray-500 flex items-center justify-center mx-auto">
                    <i class="fa-solid fa-lock text-base"></i>
                </div>
                <p class="text-xs font-bold text-gray-800">Form sudah ditutup oleh Admin</p>
                <p class="text-[11px] text-gray-500">Pengisian jawaban baru tidak dapat dilakukan saat form berstatus ditutup.</p>
            </div>
        `;
    }

    const prefillAnswers = (existingResp && mode === 'edit' && !isSoal) ? (existingResp.answers_json || {}) : {};

    return `
        <form id="form-se-dyn-submit-form" onsubmit="submitFormSeDynamicResponse(event, '${escapeJsString(formObj.id)}')" class="p-4 sm:p-5 space-y-4">
            <div class="rounded-xl border border-gray-200 bg-gray-50/70 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span class="text-gray-600">Mengisi sebagai: <strong class="text-gray-900">${escapeHtml(actor.nama)}</strong>${actor.nrp ? ` <span class="font-mono text-gray-500">(${escapeHtml(actor.nrp)})</span>` : ''}</span>
                ${isSoal ? `<span id="fse-dyn-answered-counter" class="font-mono font-bold text-indigo-700">Terjawab: 0/${fields.length}</span>` : ''}
            </div>

            <div class="space-y-3">
                ${fields.map((f, idx) => {
                    if (isSoal) {
                        const opts = Array.isArray(f.options) ? f.options : [];
                        return `
                            <div class="rounded-xl border border-gray-200 bg-white p-3.5 sm:p-4 space-y-2.5">
                                <div class="flex items-start justify-between gap-2">
                                    <p class="text-[12.5px] font-bold text-gray-900 leading-snug">${idx + 1}. ${escapeHtml(f.label)} <span class="text-red-500">*</span></p>
                                    <span class="px-2 py-0.5 rounded-full text-[9.5px] font-mono font-bold bg-indigo-50 text-indigo-700 shrink-0">${Number(f.points || 10)} poin</span>
                                </div>
                                <div class="space-y-1.5">
                                    ${opts.map((optVal, oIdx) => {
                                        const letter = String.fromCharCode(65 + Math.min(25, oIdx));
                                        return `
                                            <label class="flex items-center gap-2.5 px-3 py-2.5 rounded-xl border border-gray-200 hover:border-teal-400 hover:bg-teal-50/40 cursor-pointer transition-colors">
                                                <input type="radio" name="fse-ans-${escapeHtml(f.id)}" value="${oIdx}"
                                                    onchange="updateFormSeDynSoalCounter('${escapeJsString(formObj.id)}')"
                                                    class="accent-teal-600 shrink-0">
                                                <span class="text-xs font-mono font-bold text-gray-500 shrink-0">${letter}.</span>
                                                <span class="text-xs font-medium text-gray-900">${escapeHtml(optVal)}</span>
                                            </label>
                                        `;
                                    }).join('')}
                                </div>
                            </div>
                        `;
                    }

                    const curVal = prefillAnswers[f.id];
                    const reqMark = f.required ? ' <span class="text-red-500">*</span>' : '';
                    let inputHtml = '';
                    if (f.field_type === 'textarea') {
                        inputHtml = `<textarea id="fse-ans-${escapeHtml(f.id)}" rows="3" placeholder="${escapeHtml(f.placeholder || 'Tulis jawaban...')}"
                            class="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white text-[15px] sm:text-xs focus:outline-none focus:border-teal-500">${escapeHtml(curVal ?? '')}</textarea>`;
                    } else if (f.field_type === 'number') {
                        inputHtml = `<input type="number" id="fse-ans-${escapeHtml(f.id)}" value="${escapeHtml(curVal ?? '')}" placeholder="${escapeHtml(f.placeholder || 'Masukkan angka...')}"
                            class="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white text-[15px] sm:text-xs focus:outline-none focus:border-teal-500">`;
                    } else if (f.field_type === 'date') {
                        inputHtml = `<input type="date" id="fse-ans-${escapeHtml(f.id)}" value="${escapeHtml(curVal ?? '')}"
                            class="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white text-[15px] sm:text-xs focus:outline-none focus:border-teal-500">`;
                    } else if (f.field_type === 'select') {
                        const opts = Array.isArray(f.options) ? f.options : [];
                        inputHtml = `
                            <select id="fse-ans-${escapeHtml(f.id)}" class="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white text-[15px] sm:text-xs focus:outline-none focus:border-teal-500">
                                <option value="">-- Pilih jawaban --</option>
                                ${opts.map(o => `<option value="${escapeHtml(o)}" ${String(curVal ?? '') === String(o) ? 'selected' : ''}>${escapeHtml(o)}</option>`).join('')}
                            </select>
                        `;
                    } else if (f.field_type === 'radio') {
                        const opts = Array.isArray(f.options) ? f.options : [];
                        inputHtml = `
                            <div class="space-y-1.5">
                                ${opts.map(o => `
                                    <label class="flex items-center gap-2.5 px-3 py-2 rounded-xl border border-gray-200 hover:border-teal-400 hover:bg-teal-50/40 cursor-pointer transition-colors">
                                        <input type="radio" name="fse-ans-${escapeHtml(f.id)}" value="${escapeHtml(o)}" ${String(curVal ?? '') === String(o) ? 'checked' : ''} class="accent-teal-600 shrink-0">
                                        <span class="text-xs font-medium text-gray-900">${escapeHtml(o)}</span>
                                    </label>
                                `).join('')}
                            </div>
                        `;
                    } else if (f.field_type === 'checkbox') {
                        const opts = Array.isArray(f.options) ? f.options : [];
                        const selectedSet = new Set(Array.isArray(curVal) ? curVal.map(String) : []);
                        inputHtml = `
                            <div class="space-y-1.5">
                                ${opts.map(o => `
                                    <label class="flex items-center gap-2.5 px-3 py-2 rounded-xl border border-gray-200 hover:border-teal-400 hover:bg-teal-50/40 cursor-pointer transition-colors">
                                        <input type="checkbox" name="fse-ans-${escapeHtml(f.id)}" value="${escapeHtml(o)}" ${selectedSet.has(String(o)) ? 'checked' : ''} class="rounded accent-teal-600 shrink-0">
                                        <span class="text-xs font-medium text-gray-900">${escapeHtml(o)}</span>
                                    </label>
                                `).join('')}
                            </div>
                        `;
                    } else {
                        inputHtml = `<input type="text" id="fse-ans-${escapeHtml(f.id)}" value="${escapeHtml(curVal ?? '')}" placeholder="${escapeHtml(f.placeholder || 'Tulis jawaban...')}"
                            class="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white text-[15px] sm:text-xs focus:outline-none focus:border-teal-500">`;
                    }

                    return `
                        <div class="rounded-xl border border-gray-200 bg-white p-3.5 space-y-2">
                            <label class="block text-xs font-bold text-gray-900">${idx + 1}. ${escapeHtml(f.label)}${reqMark}</label>
                            ${inputHtml}
                        </div>
                    `;
                }).join('')}
            </div>

            <div class="flex flex-wrap items-center justify-end gap-2 pt-2">
                ${isEditingOrRetaking ? `
                    <button type="button" onclick="setFormSeDynUserMode('${escapeJsString(formObj.id)}', null)"
                        class="px-4 py-2.5 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 text-xs font-semibold cursor-pointer">
                        Batal
                    </button>
                ` : ''}
                <button type="submit" id="btn-fse-dyn-submit"
                    class="px-5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold shadow-xs inline-flex items-center gap-1.5 cursor-pointer">
                    <i class="fa-solid fa-paper-plane text-[10.5px]"></i>
                    <span>${isSoal ? 'Selesai &amp; Lihat Nilai' : 'Kirim Jawaban'}</span>
                </button>
            </div>
        </form>
    `;
}

function setFormSeDynUserMode(formId, mode) {
    _formSeDynUserMode[String(formId)] = mode || null;
    renderFormSeSection();
}
window.setFormSeDynUserMode = setFormSeDynUserMode;

function updateFormSeDynSoalCounter(formId) {
    const formObj = formSeState.find(f => f.id === String(formId));
    const el = document.getElementById('fse-dyn-answered-counter');
    if (!formObj || !el) return;
    const fields = getFormSeDynFields(formObj);
    let answered = 0;
    fields.forEach(q => {
        if (document.querySelector(`input[name="fse-ans-${q.id}"]:checked`)) answered++;
    });
    el.textContent = `Terjawab: ${answered}/${fields.length}`;
}
window.updateFormSeDynSoalCounter = updateFormSeDynSoalCounter;

async function submitFormSeDynamicResponse(event, formId) {
    if (event) event.preventDefault();
    if (_formSeDynSubmitting) return;
    const formObj = formSeState.find(f => f.id === String(formId));
    if (!formObj) return;
    if (formObj.status === 'closed') {
        if (typeof showToast === 'function') showToast('Form ini sudah ditutup.', 'error');
        return;
    }

    const formType = normalizeFormSeType(formObj.form_type);
    const isSoal = formType === 'soal';
    const fields = getFormSeDynFields(formObj);
    const settings = getFormSeDynSettings(formObj);
    const actor = getFormSeLoginActor();
    const existingResp = findMyFormSeDynResponse(formObj, actor);

    const answers = {};
    let score = null;
    let maxScore = null;
    let scorePct = null;
    let correctCount = 0;
    let totalQuestions = fields.length;
    let passed = null;

    if (isSoal) {
        let earned = 0;
        let maxPts = 0;
        for (let i = 0; i < fields.length; i++) {
            const q = fields[i];
            const checked = document.querySelector(`input[name="fse-ans-${q.id}"]:checked`);
            if (!checked) {
                if (typeof showToast === 'function') showToast(`Soal nomor ${i + 1} belum dijawab.`, 'error');
                return;
            }
            const chosenIdx = Number(checked.value);
            answers[q.id] = chosenIdx;
            const pts = Number(q.points || 10);
            maxPts += pts;
            if (chosenIdx === Number(q.correct_index)) {
                earned += pts;
                correctCount++;
            }
        }
        score = earned;
        maxScore = maxPts;
        scorePct = maxPts > 0 ? Math.round((earned / maxPts) * 100) : 0;
        passed = scorePct >= settings.passing_score;
    } else {
        for (let i = 0; i < fields.length; i++) {
            const f = fields[i];
            let val = '';
            if (f.field_type === 'radio') {
                const checked = document.querySelector(`input[name="fse-ans-${f.id}"]:checked`);
                val = checked ? checked.value : '';
            } else if (f.field_type === 'checkbox') {
                const checkedAll = document.querySelectorAll(`input[name="fse-ans-${f.id}"]:checked`);
                val = Array.from(checkedAll).map(cb => cb.value);
            } else {
                const inp = document.getElementById(`fse-ans-${f.id}`);
                val = inp ? String(inp.value || '').trim() : '';
            }
            const isEmpty = Array.isArray(val) ? val.length === 0 : String(val || '').trim() === '';
            if (f.required && isEmpty) {
                if (typeof showToast === 'function') showToast(`Pertanyaan "${f.label}" wajib diisi.`, 'error');
                document.getElementById(`fse-ans-${f.id}`)?.focus?.();
                return;
            }
            answers[f.id] = val;
        }
    }

    const nowIso = new Date().toISOString();
    const mpMatch = lookupFormSeManpowerByNrp(actor.nrp);
    const respObj = normalizeFormSeResponseRow({
        id: existingResp ? existingResp.id : generateFormSeId('fser'),
        form_id: formObj.id,
        respondent_nrp: actor.nrp || '',
        respondent_nama: actor.nama || 'Manpower',
        respondent_jabatan: actor.jabatan || mpMatch?.jabatan || '',
        respondent_perusahaan: String(mpMatch?.perusahaan || '').trim(),
        answers_json: answers,
        score,
        max_score: maxScore,
        score_pct: scorePct,
        correct_count: correctCount,
        total_questions: totalQuestions,
        passed,
        submitted_at: nowIso,
        updated_at: nowIso
    });

    const submitBtn = document.getElementById('btn-fse-dyn-submit');
    _formSeDynSubmitting = true;
    if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.style.opacity = '0.7';
        submitBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin text-[10.5px]"></i><span>Menyimpan...</span>';
    }

    try {
        const res = await pushFormSeResponseToSupabase(respObj);
        if (!res.ok && !res.localOnly && !_formSeResponsesTableMissing) {
            throw new Error('Gagal menyimpan ke server. Periksa koneksi internet lalu coba lagi.');
        }

        const rIdx = formSeResponsesState.findIndex(r => r.id === respObj.id);
        if (rIdx >= 0) formSeResponsesState[rIdx] = respObj;
        else formSeResponsesState.unshift(respObj);
        _formSeDynUserMode[formObj.id] = null;
        saveFormSeCacheLocal();
        refreshAllFormSeViews();

        if (typeof showToast === 'function') {
            if (isSoal) {
                showToast(
                    settings.show_score_to_user
                        ? `Nilai akhir Anda: ${scorePct}/100 (${passed ? 'Lulus' : 'Belum Lulus'}).`
                        : 'Jawaban soal berhasil disimpan.',
                    'success'
                );
            } else {
                showToast('Jawaban Anda berhasil dikirim.', 'success');
            }
        }
    } catch (err) {
        if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.style.opacity = '1';
            submitBtn.innerHTML = `<i class="fa-solid fa-paper-plane text-[10.5px]"></i><span>${isSoal ? 'Selesai & Lihat Nilai' : 'Kirim Jawaban'}</span>`;
        }
        if (typeof showToast === 'function') showToast(err?.message || 'Gagal mengirim jawaban.', 'error');
    } finally {
        _formSeDynSubmitting = false;
    }
}
window.submitFormSeDynamicResponse = submitFormSeDynamicResponse;

function buildFormSeDynAdminDetailParts(formObj) {
    const formType = normalizeFormSeType(formObj.form_type);
    const isSoal = formType === 'soal';
    const fields = getFormSeDynFields(formObj);
    const settings = getFormSeDynSettings(formObj);
    const respStats = getFormSeResponseStats(formObj.id, formObj);
    const todayParts = getFormSeTodayWitaParts();
    const rosterIndex = buildFormSeRosterLookupIndex();
    const q = String(formSeDynDetailSearch || '').trim().toLowerCase();

    const getShiftInfo = (r) => resolveFormSeRosterShiftInfo(r.respondent_nrp, r.respondent_nama, todayParts, rosterIndex);

    let filtered = respStats.responses.filter(r => {
        if (!q) return true;
        const sh = getShiftInfo(r);
        const ansText = fields.map(f => formatFormSeDynAnswerDisplay(f, (r.answers_json || {})[f.id], formType)).join(' ');
        return `${r.respondent_nama} ${r.respondent_nrp} ${r.respondent_jabatan} ${sh.label} ${ansText}`.toLowerCase().includes(q);
    });

    if (formSeDynDetailSort === 'score_desc' && isSoal) {
        filtered = [...filtered].sort((a, b) => (Number(b.score_pct ?? 0) - Number(a.score_pct ?? 0)) || a.respondent_nama.localeCompare(b.respondent_nama, 'id'));
    } else if (formSeDynDetailSort === 'score_asc' && isSoal) {
        filtered = [...filtered].sort((a, b) => (Number(a.score_pct ?? 0) - Number(b.score_pct ?? 0)) || a.respondent_nama.localeCompare(b.respondent_nama, 'id'));
    } else if (formSeDynDetailSort === 'name_asc') {
        filtered = [...filtered].sort((a, b) => a.respondent_nama.localeCompare(b.respondent_nama, 'id', { sensitivity: 'base' }));
    } else {
        filtered = [...filtered].sort((a, b) => new Date(b.submitted_at || b.updated_at).getTime() - new Date(a.submitted_at || a.updated_at).getTime());
    }

    const adminStatsHtml = isSoal ? `
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div class="rounded-2xl border border-gray-200 bg-white p-3.5 shadow-2xs">
                <p class="text-[10px] font-bold uppercase tracking-wide text-gray-400">Total Peserta</p>
                <p class="text-[28px] leading-tight font-extrabold font-mono text-gray-900 mt-1">${respStats.total}</p>
            </div>
            <div class="rounded-2xl border border-indigo-200/80 bg-indigo-50/40 p-3.5 shadow-2xs">
                <p class="text-[10px] font-bold uppercase tracking-wide text-indigo-700">Rata-rata Nilai</p>
                <p class="text-[28px] leading-tight font-extrabold font-mono text-indigo-700 mt-1">${respStats.avgPct}</p>
            </div>
            <div class="rounded-2xl border border-emerald-200/80 bg-emerald-50/40 p-3.5 shadow-2xs">
                <p class="text-[10px] font-bold uppercase tracking-wide text-emerald-700">Lulus (&ge;${settings.passing_score})</p>
                <p class="text-[28px] leading-tight font-extrabold font-mono text-emerald-700 mt-1">${respStats.passedCount}</p>
            </div>
            <div class="rounded-2xl border border-teal-200/80 bg-teal-50/40 p-3.5 shadow-2xs">
                <p class="text-[10px] font-bold uppercase tracking-wide text-teal-700">Nilai Tertinggi</p>
                <p class="text-[28px] leading-tight font-extrabold font-mono text-teal-700 mt-1">${respStats.highestPct}</p>
            </div>
        </div>
    ` : `
        <div class="grid grid-cols-3 gap-2.5">
            <div class="rounded-2xl border border-gray-200 bg-white p-3.5 shadow-2xs">
                <p class="text-[10px] font-bold uppercase tracking-wide text-gray-400">Total Pengisi</p>
                <p class="text-[28px] leading-tight font-extrabold font-mono text-gray-900 mt-1">${respStats.total}</p>
            </div>
            <div class="rounded-2xl border border-sky-200/80 bg-sky-50/40 p-3.5 shadow-2xs">
                <p class="text-[10px] font-bold uppercase tracking-wide text-sky-700">Jumlah Pertanyaan</p>
                <p class="text-[28px] leading-tight font-extrabold font-mono text-sky-700 mt-1">${fields.length}</p>
            </div>
            <div class="rounded-2xl border border-emerald-200/80 bg-emerald-50/40 p-3.5 shadow-2xs">
                <p class="text-[10px] font-bold uppercase tracking-wide text-emerald-700">Terbaru</p>
                <p class="text-[11px] font-bold font-mono text-emerald-700 mt-1.5 truncate">${respStats.responses[0] ? escapeHtml(formatFormSeTimestampWita(respStats.responses[0].submitted_at)) : '-'}</p>
            </div>
        </div>
    `;

    let bodyHtml = '';
    if (formSeDynDetailTab === 'preview') {
        bodyHtml = `
            <div class="p-4 sm:p-5 space-y-2.5">
                ${fields.map((f, idx) => {
                    if (isSoal) {
                        const keyText = f.options[f.correct_index] !== undefined
                            ? `${String.fromCharCode(65 + Number(f.correct_index))}. ${f.options[f.correct_index]}`
                            : '-';
                        return `
                            <div class="rounded-xl border border-gray-200 bg-gray-50/50 p-3.5 space-y-1.5">
                                <div class="flex items-start justify-between gap-2">
                                    <p class="text-xs font-bold text-gray-900">${idx + 1}. ${escapeHtml(f.label)}</p>
                                    <span class="px-2 py-0.5 rounded-full text-[9.5px] font-mono font-bold bg-indigo-50 text-indigo-700 shrink-0">${Number(f.points || 10)} poin</span>
                                </div>
                                <div class="grid grid-cols-1 sm:grid-cols-2 gap-1 text-[11px]">
                                    ${(f.options || []).map((o, oIdx) => {
                                        const isKey = Number(f.correct_index) === oIdx;
                                        return `<p class="${isKey ? 'font-bold text-emerald-700' : 'text-gray-600'}">${String.fromCharCode(65 + oIdx)}. ${escapeHtml(o)} ${isKey ? '(Kunci)' : ''}</p>`;
                                    }).join('')}
                                </div>
                                <p class="text-[10px] text-emerald-700 font-semibold">Kunci: ${escapeHtml(keyText)}</p>
                            </div>
                        `;
                    }
                    return `
                        <div class="rounded-xl border border-gray-200 bg-gray-50/50 px-3.5 py-2.5 flex items-center justify-between gap-2">
                            <div>
                                <p class="text-xs font-bold text-gray-900">${idx + 1}. ${escapeHtml(f.label)}${f.required ? ' *' : ''}</p>
                                ${Array.isArray(f.options) && f.options.length ? `<p class="text-[10.5px] text-gray-500 mt-0.5">Pilihan: ${escapeHtml(f.options.join(', '))}</p>` : ''}
                            </div>
                            <span class="px-2 py-0.5 rounded-full text-[9.5px] font-semibold bg-white border border-gray-200 text-gray-600 shrink-0">${escapeHtml(f.field_type)}</span>
                        </div>
                    `;
                }).join('')}
            </div>
        `;
    } else if (!filtered.length) {
        bodyHtml = `
            <div class="py-12 px-5 text-center space-y-2">
                <div class="w-10 h-10 rounded-full bg-gray-100 text-gray-400 flex items-center justify-center mx-auto">
                    <i class="fa-solid ${q ? 'fa-magnifying-glass' : 'fa-inbox'}"></i>
                </div>
                <p class="text-xs font-bold text-gray-700">${q ? `Tidak ada data yang cocok untuk "${escapeHtml(formSeDynDetailSearch)}"` : (isSoal ? 'Belum ada peserta yang mengerjakan soal ini' : 'Belum ada jawaban yang masuk')}</p>
            </div>
        `;
    } else {
        const mobileCardsHtml = `
            <div class="md:hidden divide-y divide-gray-100">
                ${filtered.map(r => {
                    const rIdSafe = escapeJsString(r.id);
                    const sh = getShiftInfo(r);
                    const pct = r.score_pct !== null ? Math.round(Number(r.score_pct)) : 0;
                    const summaryText = fields.slice(0, 2).map(f => `${f.label}: ${formatFormSeDynAnswerDisplay(f, (r.answers_json || {})[f.id], formType)}`).join(' • ');
                    return `
                        <div class="px-4 py-3 flex items-start justify-between gap-3 hover:bg-gray-50/70 transition-colors">
                            <div class="min-w-0 flex-1 space-y-0.5">
                                <div class="flex flex-wrap items-center gap-1.5">
                                    <button type="button" onclick="openFormSeDynResponseDetailModal('${rIdSafe}')" class="text-[13px] font-bold text-gray-900 hover:text-teal-600 truncate text-left cursor-pointer">${escapeHtml(r.respondent_nama)}</button>
                                    ${!sh.isEmpty ? `<span class="text-[10.5px] font-bold ${sh.badgeClass}">• ${escapeHtml(sh.label)}</span>` : ''}
                                </div>
                                <p class="text-[10.5px] text-gray-500 font-mono">${escapeHtml(r.respondent_nrp || '-')}${r.respondent_jabatan ? ' • ' + escapeHtml(r.respondent_jabatan) : ''}</p>
                                ${isSoal ? `
                                    <div class="flex flex-wrap items-center gap-1.5 pt-0.5">
                                        <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${r.passed ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-amber-50 text-amber-700 border border-amber-200'}">Nilai ${pct}/100 (${r.passed ? 'Lulus' : 'Belum Lulus'})</span>
                                        <span class="text-[10px] text-gray-500 font-mono">Benar ${r.correct_count}/${r.total_questions}</span>
                                    </div>
                                ` : `
                                    <p class="text-[11px] text-gray-600 line-clamp-1">${escapeHtml(summaryText || '-')}</p>
                                `}
                                <p class="text-[9.5px] text-gray-400 font-mono">${escapeHtml(formatFormSeTimestampWita(r.submitted_at))}</p>
                            </div>
                            <div class="inline-flex items-center gap-1 shrink-0">
                                <button type="button" onclick="openFormSeDynRespKebabMenu(this, event, '${rIdSafe}')" title="Opsi Jawaban" aria-label="Opsi Jawaban"
                                    class="w-7 h-7 rounded-full hover:bg-gray-100 text-gray-400 hover:text-gray-700 inline-flex items-center justify-center cursor-pointer">
                                    <i class="fa-solid fa-ellipsis-vertical text-xs"></i>
                                </button>
                            </div>
                        </div>
                    `;
                }).join('')}
            </div>
        `;

        const previewCols = !isSoal ? fields.slice(0, 2) : [];
        const desktopTableHtml = `
            <div class="hidden md:block overflow-x-auto">
                <table class="w-full text-left border-collapse">
                    <thead>
                        <tr class="bg-gray-50 border-b border-gray-200 text-[10px] font-bold uppercase tracking-wide text-gray-500">
                            <th class="py-2.5 px-3 w-12 text-center">No</th>
                            <th class="py-2.5 px-3">${isSoal ? 'Peserta' : 'Pengisi'}</th>
                            <th class="py-2.5 px-3">Shift (${escapeHtml(todayParts.shortLabel)})</th>
                            ${isSoal ? `
                                <th class="py-2.5 px-3">Benar</th>
                                <th class="py-2.5 px-3">Nilai Akhir</th>
                                <th class="py-2.5 px-3">Status</th>
                            ` : previewCols.map(f => `<th class="py-2.5 px-3 max-w-[180px] truncate">${escapeHtml(f.label)}</th>`).join('')}
                            <th class="py-2.5 px-3">Waktu Kirim</th>
                            <th class="py-2.5 px-3 text-right">Aksi</th>
                        </tr>
                    </thead>
                    <tbody class="divide-y divide-gray-100 text-xs">
                        ${filtered.map((r, idx) => {
                            const rIdSafe = escapeJsString(r.id);
                            const sh = getShiftInfo(r);
                            const pct = r.score_pct !== null ? Math.round(Number(r.score_pct)) : 0;
                            const ans = r.answers_json || {};
                            return `
                                <tr class="hover:bg-gray-50/70 transition-colors">
                                    <td class="py-2.5 px-3 text-center font-mono text-[10.5px] text-gray-400">${idx + 1}</td>
                                    <td class="py-2.5 px-3">
                                        <button type="button" onclick="openFormSeDynResponseDetailModal('${rIdSafe}')" class="font-bold text-gray-900 hover:text-teal-600 hover:underline text-[12px] text-left cursor-pointer">${escapeHtml(r.respondent_nama)}</button>
                                        <p class="text-[10px] text-gray-500 font-mono">${escapeHtml(r.respondent_nrp || '-')}${r.respondent_jabatan ? ' • ' + escapeHtml(r.respondent_jabatan) : ''}</p>
                                    </td>
                                    <td class="py-2.5 px-3 whitespace-nowrap">${sh.isEmpty ? '<span class="text-[11px] text-gray-400">-</span>' : `<span class="text-[11px] font-bold ${sh.badgeClass}">${escapeHtml(sh.label)}</span>`}</td>
                                    ${isSoal ? `
                                        <td class="py-2.5 px-3 font-mono font-semibold text-gray-700">${r.correct_count}/${r.total_questions}</td>
                                        <td class="py-2.5 px-3 font-mono font-extrabold text-[13px] ${r.passed ? 'text-emerald-700' : 'text-amber-700'}">${pct}</td>
                                        <td class="py-2.5 px-3"><span class="px-2.5 py-1 rounded-full text-[10px] font-bold ${r.passed ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-amber-50 text-amber-700 border border-amber-200'}">${r.passed ? 'Lulus' : 'Belum Lulus'}</span></td>
                                    ` : previewCols.map(f => `<td class="py-2.5 px-3 text-[11px] text-gray-700 max-w-[180px] truncate">${escapeHtml(formatFormSeDynAnswerDisplay(f, ans[f.id], 'pengisian'))}</td>`).join('')}
                                    <td class="py-2.5 px-3 text-[10.5px] font-mono text-gray-500 whitespace-nowrap">${escapeHtml(formatFormSeTimestampWita(r.submitted_at))}</td>
                                    <td class="py-2.5 px-3 text-right whitespace-nowrap">
                                        <div class="inline-flex items-center justify-end">
                                            <button type="button" onclick="openFormSeDynRespKebabMenu(this, event, '${rIdSafe}')" title="Opsi Jawaban" aria-label="Opsi Jawaban"
                                                class="w-7 h-7 rounded-full hover:bg-gray-100 text-gray-400 hover:text-gray-700 inline-flex items-center justify-center cursor-pointer">
                                                <i class="fa-solid fa-ellipsis-vertical text-xs"></i>
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            `;
                        }).join('')}
                    </tbody>
                </table>
            </div>
        `;

        bodyHtml = `${mobileCardsHtml}${desktopTableHtml}`;
    }

    const tabsHtml = `
        <div class="fse-status-tab-bar inline-flex items-center p-1 rounded-xl bg-gray-100 shrink-0">
            <button type="button" onclick="setFormSeDynDetailTab('rekap')" class="px-3 py-1 rounded-lg text-[10.5px] transition-all cursor-pointer ${formSeDynDetailTab === 'rekap' ? 'bg-white text-teal-700 font-bold shadow-2xs' : 'text-gray-600 font-medium hover:text-gray-900'}">${isSoal ? `Rekap Nilai (${respStats.total})` : `Rekap Jawaban (${respStats.total})`}</button>
            <button type="button" onclick="setFormSeDynDetailTab('preview')" class="px-3 py-1 rounded-lg text-[10.5px] transition-all cursor-pointer ${formSeDynDetailTab === 'preview' ? 'bg-white text-teal-700 font-bold shadow-2xs' : 'text-gray-600 font-medium hover:text-gray-900'}">${isSoal ? `Daftar Soal (${fields.length})` : `Pertanyaan (${fields.length})`}</button>
        </div>
    `;

    return { adminStatsHtml, tabsHtml, bodyHtml };
}

function openFormSeDynRespKebabMenu(btn, event, respId) {
    if (typeof togglePantauKebabMenu !== 'function') return;
    togglePantauKebabMenu(btn, event, [
        {
            label: 'Lihat Detail',
            icon: 'fa-eye',
            onClick: () => openFormSeDynResponseDetailModal(respId)
        },
        {
            dividerBefore: true,
            danger: true,
            label: 'Hapus Jawaban',
            icon: 'fa-trash-can',
            onClick: () => confirmDeleteFormSeDynResponse(respId)
        }
    ]);
}
window.openFormSeDynRespKebabMenu = openFormSeDynRespKebabMenu;

function renderFormSeDynamicDetailView(host, formObj, isAdmin, actor) {
    const idSafe = escapeJsString(formObj.id);
    const formType = normalizeFormSeType(formObj.form_type);
    const typeMeta = getFormSeTypeMeta(formType);
    const isClosed = formObj.status === 'closed';
    const isSoal = formType === 'soal';
    const audSummary = getFormSeAudienceSummary(formObj);

    let mainBodySectionHtml = '';
    let statsHostHtml = '';

    if (isAdmin) {
        const parts = buildFormSeDynAdminDetailParts(formObj);
        statsHostHtml = `<div id="form-se-dyn-stats-host">${parts.adminStatsHtml}</div>`;
        mainBodySectionHtml = `
            <div class="rounded-2xl border border-gray-200 bg-white overflow-hidden shadow-2xs">
                <div class="p-3.5 border-b border-gray-100 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                    <div class="relative flex-1">
                        <i class="fa-solid fa-magnifying-glass absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-xs pointer-events-none"></i>
                        <input type="text" id="form-se-dyn-search" value="${escapeHtml(formSeDynDetailSearch)}"
                            oninput="onFormSeDynDetailSearchInput(this.value)"
                            autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"
                            placeholder="Cari nama, NRP, shift, atau isi jawaban..."
                            class="w-full pl-9 pr-8 py-2 rounded-xl border border-gray-200 text-[15px] sm:text-xs focus:outline-none focus:border-teal-500">
                        <button type="button" id="form-se-dyn-search-clear" onclick="onFormSeDynDetailSearchInput('', true)" class="${formSeDynDetailSearch ? '' : 'hidden '}absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 cursor-pointer"><i class="fa-solid fa-xmark text-xs"></i></button>
                    </div>
                    <select id="form-se-dyn-sort-sel" onchange="setFormSeDynDetailSort(this.value)"
                        class="px-2.5 py-2 rounded-xl border border-gray-200 bg-white text-xs text-gray-700 focus:outline-none focus:border-teal-500 shrink-0">
                        <option value="newest" ${formSeDynDetailSort === 'newest' ? 'selected' : ''}>Terbaru</option>
                        ${isSoal ? `<option value="score_desc" ${formSeDynDetailSort === 'score_desc' ? 'selected' : ''}>Nilai Tertinggi</option>` : ''}
                        ${isSoal ? `<option value="score_asc" ${formSeDynDetailSort === 'score_asc' ? 'selected' : ''}>Nilai Terendah</option>` : ''}
                        <option value="name_asc" ${formSeDynDetailSort === 'name_asc' ? 'selected' : ''}>Nama A-Z</option>
                    </select>
                    <div id="form-se-dyn-tabs-host" class="shrink-0">${parts.tabsHtml}</div>
                </div>
                <div id="form-se-dyn-list-body" class="min-h-[55vh] md:min-h-0">${parts.bodyHtml}</div>
            </div>
        `;
    } else if (!isFormSeVisibleToActor(formObj, actor)) {
        mainBodySectionHtml = `
            <div class="rounded-2xl border border-gray-200 bg-white p-6 text-center space-y-2.5 shadow-2xs">
                <div class="w-11 h-11 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mx-auto">
                    <i class="fa-solid fa-users-slash text-base"></i>
                </div>
                <h3 class="text-sm font-bold text-gray-900">Form Khusus Audiens Tertentu</h3>
                <p class="text-xs text-gray-500 max-w-md mx-auto leading-relaxed">Form ini ditujukan khusus untuk: <strong class="text-gray-700">${escapeHtml(audSummary.fullLabel)}</strong>.</p>
                <div class="pt-1">
                    <button type="button" onclick="navigateTo('informasi')"
                        class="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer">
                        Kembali ke Beranda
                    </button>
                </div>
            </div>
        `;
    } else {
        const existingResp = findMyFormSeDynResponse(formObj, actor);
        mainBodySectionHtml = `
            <div class="rounded-2xl border border-gray-200 bg-white overflow-hidden shadow-2xs">
                ${renderFormSeDynamicUserRunnerHtml(formObj, actor, existingResp)}
            </div>
        `;
    }

    host.innerHTML = `
        <div id="form-se-dyn-detail-root" data-form-id="${escapeHtml(formObj.id)}" class="space-y-3">
            <div class="hidden lg:flex items-center justify-between gap-2">
                <button type="button" onclick="${isAdmin ? 'closeFormSeDetailView()' : "navigateTo('informasi')"}"
                    class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 text-xs font-semibold transition-colors cursor-pointer">
                    <i class="fa-solid fa-arrow-left text-[10px]"></i>
                    <span>${isAdmin ? 'Daftar Form SE' : 'Beranda'}</span>
                </button>
            </div>

            <div class="rounded-2xl border border-gray-200 bg-white overflow-visible shadow-2xs">
                <div class="p-4 sm:p-5 space-y-2.5">
                    <div class="flex items-start justify-between gap-2.5">
                        <div class="min-w-0 flex-1 flex flex-col md:flex-row md:items-start gap-3 md:gap-5">
                            <div class="min-w-0 flex-1">
                                <div class="flex flex-wrap items-center gap-1.5 mb-1.5">
                                    <span class="px-2 py-0.5 rounded-full text-[9px] font-bold uppercase whitespace-nowrap ${isClosed ? 'bg-gray-100 text-gray-600' : 'bg-emerald-50 text-emerald-700 border border-emerald-200/80'}">${isClosed ? 'Form Ditutup' : 'Form Aktif'}</span>
                                    <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-bold whitespace-nowrap ${typeMeta.badgeCls}">
                                        <i class="fa-solid ${typeMeta.icon} text-[8.5px]"></i>
                                        <span>${escapeHtml(typeMeta.label)}</span>
                                    </span>
                                    <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-semibold whitespace-nowrap bg-gray-100 text-gray-600" title="${escapeHtml(audSummary.fullLabel)}">
                                        <i class="fa-solid fa-users text-[8px] text-gray-400"></i>
                                        <span>${escapeHtml(audSummary.shortLabel)}</span>
                                    </span>
                                    ${formObj.nama_barang ? `<span class="px-2 py-0.5 rounded-full text-[9px] font-semibold whitespace-nowrap bg-gray-100 text-gray-700">${escapeHtml(formObj.nama_barang)}</span>` : ''}
                                    ${isAdmin && formObj.show_on_beranda ? `<span class="px-2 py-0.5 rounded-full text-[9px] font-medium whitespace-nowrap bg-gray-100 text-gray-600">Terdaftar di Beranda</span>` : ''}
                                </div>
                                <h2 class="text-[16px] sm:text-[18px] font-extrabold text-gray-900 leading-snug break-words">${escapeHtml(formObj.judul)}</h2>
                                ${formObj.deskripsi ? `<p class="text-[13.8px] text-gray-600 mt-1.5 whitespace-pre-line leading-relaxed break-words">${escapeHtml(formObj.deskripsi)}</p>` : ''}
                            </div>
                            ${buildFormSeBannerPhotoHtml(formObj, true)}
                        </div>
                        ${isAdmin ? `
                            <div class="relative shrink-0" data-form-se-detail-menu-wrap>
                                <button type="button" onclick="toggleFormSeDetailAdminMenu('form-se-detail-admin-menu-${idSafe}', event)"
                                    class="w-8 h-8 rounded-full hover:bg-gray-100 text-gray-500 hover:text-gray-800 inline-flex items-center justify-center transition-colors cursor-pointer"
                                    title="Menu Opsi Form SE" aria-label="Menu Opsi Form SE">
                                    <i class="fa-solid fa-ellipsis-vertical text-sm"></i>
                                </button>
                                <div id="form-se-detail-admin-menu-${escapeHtml(formObj.id)}" data-form-se-detail-menu
                                    class="hidden absolute right-0 top-full mt-1 w-48 rounded-xl bg-white border border-gray-200 shadow-xl py-1 z-40">
                                    <button type="button" onclick="closeAllFormSeDetailAdminMenus(); openFormSeBuilderModal('${idSafe}')"
                                        class="w-full px-3.5 py-2.5 text-left text-xs font-semibold text-gray-700 hover:bg-gray-50 flex items-center gap-2.5 transition-colors cursor-pointer">
                                        <i class="fa-solid fa-pen-to-square text-[11px] w-4 text-center text-teal-600"></i>
                                        <span>${isSoal ? 'Edit Soal & Kunci' : 'Edit Pertanyaan'}</span>
                                    </button>
                                    <button type="button" onclick="closeAllFormSeDetailAdminMenus(); exportFormSeToCsv('${idSafe}')"
                                        class="w-full px-3.5 py-2.5 text-left text-xs font-semibold text-gray-700 hover:bg-gray-50 flex items-center gap-2.5 transition-colors cursor-pointer">
                                        <i class="fa-solid fa-file-excel text-[11px] w-4 text-center text-emerald-600"></i>
                                        <span>Export</span>
                                    </button>
                                    <button type="button" onclick="closeAllFormSeDetailAdminMenus(); toggleFormSeOpenStatus('${idSafe}')"
                                        class="w-full px-3.5 py-2.5 text-left text-xs font-semibold text-gray-700 hover:bg-gray-50 flex items-center gap-2.5 transition-colors cursor-pointer">
                                        <i class="fa-solid ${isClosed ? 'fa-lock-open' : 'fa-lock'} text-[11px] w-4 text-center text-amber-500"></i>
                                        <span>${isClosed ? 'Buka' : 'Tutup'}</span>
                                    </button>
                                    <div class="my-1 border-t border-gray-100"></div>
                                    <button type="button" onclick="closeAllFormSeDetailAdminMenus(); confirmDeleteFormSe('${idSafe}')"
                                        class="w-full px-3.5 py-2.5 text-left text-xs font-semibold text-red-600 hover:bg-red-50 flex items-center gap-2.5 transition-colors cursor-pointer">
                                        <i class="fa-solid fa-trash-can text-[11px] w-4 text-center"></i>
                                        <span>Hapus Form SE</span>
                                    </button>
                                </div>
                            </div>
                        ` : ''}
                    </div>
                </div>
            </div>

            ${statsHostHtml}
            ${mainBodySectionHtml}
        </div>
    `;
}
window.renderFormSeDynamicDetailView = renderFormSeDynamicDetailView;

function patchFormSeDynamicDetailInPlace(formObj) {
    if (!formObj || !isFormSeAdmin()) return false;
    const root = document.getElementById('form-se-dyn-detail-root');
    const listBody = document.getElementById('form-se-dyn-list-body');
    if (!root || !listBody) return false;
    if (root.getAttribute('data-form-id') !== String(formObj.id)) return false;

    const parts = buildFormSeDynAdminDetailParts(formObj);
    const statsHost = document.getElementById('form-se-dyn-stats-host');
    if (statsHost) statsHost.innerHTML = parts.adminStatsHtml;
    const tabsHost = document.getElementById('form-se-dyn-tabs-host');
    if (tabsHost) tabsHost.innerHTML = parts.tabsHtml;
    const clearBtn = document.getElementById('form-se-dyn-search-clear');
    if (clearBtn) clearBtn.classList.toggle('hidden', !formSeDynDetailSearch);
    listBody.innerHTML = parts.bodyHtml;
    return true;
}
window.patchFormSeDynamicDetailInPlace = patchFormSeDynamicDetailInPlace;

function onFormSeDynDetailSearchInput(val, syncInputEl = false) {
    formSeDynDetailSearch = String(val || '');
    if (syncInputEl) {
        const inp = document.getElementById('form-se-dyn-search');
        if (inp) inp.value = formSeDynDetailSearch;
    }
    const activeForm = formSeActiveId ? formSeState.find(f => f.id === formSeActiveId) : null;
    if (!activeForm || !patchFormSeDynamicDetailInPlace(activeForm)) {
        renderFormSeSection();
    }
}
window.onFormSeDynDetailSearchInput = onFormSeDynDetailSearchInput;

function setFormSeDynDetailTab(tabKey) {
    formSeDynDetailTab = tabKey === 'preview' ? 'preview' : 'rekap';
    const activeForm = formSeActiveId ? formSeState.find(f => f.id === formSeActiveId) : null;
    if (!activeForm || !patchFormSeDynamicDetailInPlace(activeForm)) {
        renderFormSeSection();
    }
}
window.setFormSeDynDetailTab = setFormSeDynDetailTab;

function setFormSeDynDetailSort(sortKey) {
    formSeDynDetailSort = sortKey || 'newest';
    const activeForm = formSeActiveId ? formSeState.find(f => f.id === formSeActiveId) : null;
    if (!activeForm || !patchFormSeDynamicDetailInPlace(activeForm)) {
        renderFormSeSection();
    }
}
window.setFormSeDynDetailSort = setFormSeDynDetailSort;

/* =====================================================================
 * 5. DETAIL JAWABAN ADMIN, HAPUS RESPONS, & EXPORT CSV
 * ===================================================================== */

function closeFormSeDynResponseDetailModal() {
    const el = document.getElementById('modal-form-se-dyn-resp-detail');
    if (el) {
        if (el._escHandler) document.removeEventListener('keydown', el._escHandler);
        el.remove();
    }
}
window.closeFormSeDynResponseDetailModal = closeFormSeDynResponseDetailModal;

function openFormSeDynResponseDetailModal(respId) {
    const resp = formSeResponsesState.find(r => r.id === String(respId));
    if (!resp) return;
    const formObj = formSeState.find(f => f.id === resp.form_id);
    if (!formObj) return;

    closeFormSeDynResponseDetailModal();
    const p = getFormSeDynThemePalette();
    const formType = normalizeFormSeType(formObj.form_type);
    const isSoal = formType === 'soal';
    const fields = getFormSeDynFields(formObj);
    const ans = resp.answers_json || {};
    const pct = resp.score_pct !== null ? Math.round(Number(resp.score_pct)) : 0;

    const overlay = document.createElement('div');
    overlay.id = 'modal-form-se-dyn-resp-detail';
    overlay.className = 'fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4';
    overlay.style.cssText = `position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;padding:12px;background:${p.overlayBg};backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);`;

    overlay.innerHTML = `
        <div role="dialog" aria-modal="true" class="w-full max-w-[560px] max-h-[88vh] flex flex-col rounded-2xl shadow-2xl overflow-hidden" style="width:100%;max-width:560px;max-height:88vh;display:flex;flex-direction:column;background:${p.cardBg};border:1px solid ${p.cardBorder};">
            <div class="px-5 py-3.5 flex items-center justify-between gap-3 shrink-0" style="border-bottom:1px solid ${p.cardBorder};">
                <div class="min-w-0">
                    <h3 class="text-[14.5px] font-extrabold truncate" style="color:${p.titleColor};">${escapeHtml(resp.respondent_nama)}</h3>
                    <p class="text-[11px] font-mono truncate" style="color:${p.subColor};">${escapeHtml(resp.respondent_nrp || '-')} • ${escapeHtml(formatFormSeTimestampWita(resp.submitted_at))}</p>
                </div>
                <button type="button" onclick="closeFormSeDynResponseDetailModal()" class="w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer" style="background:${p.boxBg};color:${p.subColor};">
                    <i class="fa-solid fa-xmark text-xs"></i>
                </button>
            </div>
            <div class="p-4 sm:p-5 space-y-3 overflow-y-auto flex-1">
                ${isSoal ? `
                    <div class="rounded-xl p-3 flex flex-wrap items-center justify-between gap-2" style="background:${p.boxBg};border:1px solid ${p.cardBorder};">
                        <span class="text-xs font-bold" style="color:${p.titleColor};">Nilai Akhir: <strong class="font-mono text-base ${resp.passed ? 'text-emerald-600' : 'text-amber-600'}">${pct}/100</strong></span>
                        <span class="text-xs font-mono" style="color:${p.subColor};">Benar ${resp.correct_count}/${resp.total_questions} • ${resp.passed ? 'Lulus' : 'Belum Lulus'}</span>
                    </div>
                ` : ''}
                <div class="space-y-2">
                    ${fields.map((f, idx) => {
                        const ansText = formatFormSeDynAnswerDisplay(f, ans[f.id], formType);
                        const rawAns = ans[f.id];
                        const hasAns = rawAns !== undefined && rawAns !== null && String(rawAns).trim() !== '';
                        const isRight = isSoal && hasAns && Number(rawAns) === Number(f.correct_index);
                        const keyText = isSoal && f.options[f.correct_index] !== undefined
                            ? `${String.fromCharCode(65 + Number(f.correct_index))}. ${f.options[f.correct_index]}`
                            : '';
                        return `
                            <div class="rounded-xl p-3 space-y-1" style="background:${p.boxBg};border:1px solid ${p.cardBorder};">
                                <div class="flex items-start justify-between gap-2">
                                    <p class="text-[11px] font-semibold" style="color:${p.subColor};">${idx + 1}. ${escapeHtml(f.label)}</p>
                                    ${isSoal ? `<span class="text-[9.5px] font-bold px-2 py-0.5 rounded-full shrink-0 ${isRight ? 'bg-emerald-500/15 text-emerald-600' : 'bg-red-500/15 text-red-500'}">${isRight ? 'Benar' : 'Salah'}</span>` : ''}
                                </div>
                                <p class="text-xs font-bold whitespace-pre-line break-words" style="color:${p.titleColor};">${escapeHtml(ansText)}</p>
                                ${isSoal && !isRight && keyText ? `<p class="text-[10.5px] text-emerald-600 font-semibold">Kunci: ${escapeHtml(keyText)}</p>` : ''}
                            </div>
                        `;
                    }).join('')}
                </div>
            </div>
            <div class="px-5 py-3 flex items-center justify-end gap-2 shrink-0" style="border-top:1px solid ${p.cardBorder};">
                <button type="button" onclick="closeFormSeDynResponseDetailModal()" class="px-4 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold cursor-pointer">Tutup</button>
            </div>
        </div>
    `;

    const onKey = (e) => { if (e.key === 'Escape') closeFormSeDynResponseDetailModal(); };
    overlay._escHandler = onKey;
    overlay.addEventListener('click', (e) => { if (e.target === overlay) closeFormSeDynResponseDetailModal(); });
    document.addEventListener('keydown', onKey);
    document.body.appendChild(overlay);
}
window.openFormSeDynResponseDetailModal = openFormSeDynResponseDetailModal;

function confirmDeleteFormSeDynResponse(respId) {
    if (!isFormSeAdmin()) return;
    const resp = formSeResponsesState.find(r => r.id === String(respId));
    if (!resp) return;
    openFormSeConfirmDialog({
        title: 'Hapus Jawaban Form',
        message: `Hapus jawaban milik "${resp.respondent_nama}"? Pengisi dapat mengisi/mengerjakan ulang setelah dihapus.`,
        confirmLabel: 'Hapus',
        danger: true,
        onConfirm: async () => {
            formSeResponsesState = formSeResponsesState.filter(r => r.id !== resp.id);
            saveFormSeCacheLocal();
            refreshAllFormSeViews();
            if (typeof showToast === 'function') showToast(`Jawaban ${resp.respondent_nama} dihapus.`, 'info');
            await deleteFormSeResponseFromSupabase(resp.id, resp.form_id);
        }
    });
}
window.confirmDeleteFormSeDynResponse = confirmDeleteFormSeDynResponse;

function exportFormSeDynamicToCsv(formObj) {
    if (!formObj) return;
    const formType = normalizeFormSeType(formObj.form_type);
    const isSoal = formType === 'soal';
    const fields = getFormSeDynFields(formObj);
    const responses = getFormSeResponsesForForm(formObj.id);
    const todayParts = getFormSeTodayWitaParts();
    const rosterIndex = buildFormSeRosterLookupIndex();
    const escCsv = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;

    const headers = [
        'No', 'NRP', 'Nama', 'Jabatan', `Shift (${todayParts.fullLabel})`,
        ...(isSoal ? ['Benar', 'Total Soal', 'Nilai Akhir', 'Status Lulus'] : []),
        'Waktu Kirim (WITA)',
        ...fields.map((f, idx) => `${idx + 1}. ${f.label}`)
    ];
    const lines = [headers.map(escCsv).join(',')];

    responses.forEach((r, idx) => {
        const sh = resolveFormSeRosterShiftInfo(r.respondent_nrp, r.respondent_nama, todayParts, rosterIndex);
        const ans = r.answers_json || {};
        const pct = r.score_pct !== null ? Math.round(Number(r.score_pct)) : 0;
        const row = [
            idx + 1,
            r.respondent_nrp || '-',
            r.respondent_nama,
            r.respondent_jabatan || '-',
            sh.label || '-',
            ...(isSoal ? [r.correct_count, r.total_questions, pct, r.passed ? 'Lulus' : 'Belum Lulus'] : []),
            formatFormSeTimestampWita(r.submitted_at),
            ...fields.map(f => formatFormSeDynAnswerDisplay(f, ans[f.id], formType))
        ];
        lines.push(row.map(escCsv).join(','));
    });

    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const safeName = String(formObj.judul || 'form_se').replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 50);
    a.download = `Form_SE_${formType}_${safeName}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}
window.exportFormSeDynamicToCsv = exportFormSeDynamicToCsv;
