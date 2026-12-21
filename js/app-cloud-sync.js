/* =====================================================================
 * PANTAU SE — CLOUD SYNC BRIDGE (HEMAT EGRESS + REALTIME + ZERO PHOTO LEAK)
 * Arsitektur Penyimpanan Hybrid:
 *   1. Supabase (PostgreSQL REST API + Native Realtime WebSocket)
 *      -> Seluruh data teks/tabel dengan:
 *         - Hard Guard Anti-Foto/Base64 (ZERO data:image / blob / base64 ke Supabase)
 *         - Prefer: return=minimal pada write/upsert/patch (hemat egress 50-90%)
 *         - Local Snapshot Cache + Delta Sync (updated_at > watermark)
 *         - Lazy Per-Section & Role-Scoped Loading (hemat Log Query & Egress)
 *         - Dual-Channel Realtime WebSocket (Broadcast + Postgres Changes)
 *           dengan prioritas utama Beranda (pusat_informasi & komentar)
 *   2. Google Apps Script (code.gs) -> Upload foto/media ke Google Drive
 *   3. Google Spreadsheet           -> Pencatatan otomatis kode link media (PSE-...)
 * ===================================================================== */

const DEFAULT_PANTAU_VAPID_PUBLIC_KEY = 'BOsE7MFo2PuMyMzT82V0sThUqYdoLOhjp6kr6QGGAphvuJsu3_fAiCO-YijKSaMc3QkSjMQFZKwtgjmfzNth_A0';

function getPantauSeConfig() {
    const winCfg = (typeof window !== 'undefined' && window.PANTAU_SE_CONFIG) ? window.PANTAU_SE_CONFIG : {};
    const appCfg = (typeof APP_CONFIG !== 'undefined' && APP_CONFIG) ? APP_CONFIG : {};
    return {
        SUPABASE_URL: String(winCfg.SUPABASE_URL || appCfg.SUPABASE_URL || '').trim().replace(/\/+$/, ''),
        SUPABASE_ANON_KEY: String(winCfg.SUPABASE_ANON_KEY || appCfg.SUPABASE_ANON_KEY || '').trim(),
        GAS_UPLOAD_URL: String(winCfg.GAS_UPLOAD_URL || appCfg.GAS_UPLOAD_URL || '').trim(),
        GAS_API_TOKEN: String(winCfg.GAS_API_TOKEN || appCfg.GAS_API_TOKEN || '').trim(),
        VAPID_PUBLIC_KEY: String(winCfg.VAPID_PUBLIC_KEY || appCfg.VAPID_PUBLIC_KEY || DEFAULT_PANTAU_VAPID_PUBLIC_KEY).trim()
    };
}

function isSupabaseConfigured() {
    const cfg = getPantauSeConfig();
    return Boolean(
        cfg.SUPABASE_URL &&
        /^https?:\/\//i.test(cfg.SUPABASE_URL) &&
        !cfg.SUPABASE_URL.includes('your-project-id') &&
        cfg.SUPABASE_ANON_KEY &&
        !cfg.SUPABASE_ANON_KEY.includes('YOUR_SUPABASE_ANON_KEY') &&
        cfg.SUPABASE_ANON_KEY.length >= 20
    );
}

function isGasConfigured() {
    const cfg = getPantauSeConfig();
    return Boolean(
        cfg.GAS_UPLOAD_URL &&
        /^https?:\/\//i.test(cfg.GAS_UPLOAD_URL) &&
        !cfg.GAS_UPLOAD_URL.includes('YOUR_DEPLOYED_GAS_ID')
    );
}

/* =====================================================================
 * 0. HARD GUARD ANTI-BOCOR FOTO / BASE64 KE SUPABASE
 *    Semua foto WAJIB masuk Google Drive via GAS & link dicatat Spreadsheet.
 *    Supabase HANYA boleh menerima teks URL https://... atau kode PSE-...
 * ===================================================================== */

const PANTAU_FORBIDDEN_MEDIA_KEYS = new Set([
    'dataUrl', 'data_url', 'base64Data', 'base64_data',
    '_localPreviewUrl', '_localEvidenPreview', 'localPreviewUrl', 'rawFile'
]);

function isForbiddenInlineMediaString(val) {
    if (typeof val !== 'string') return false;
    const s = val.trim();
    if (!s) return false;
    if (/^data:(?:image|audio|video|application\/octet-stream|application\/pdf)/i.test(s)) return true;
    if (/^data:[^;]{0,60};base64,/i.test(s)) return true;
    if (/^blob:/i.test(s)) return true;
    // Blokir string base64 mentah berukuran besar (>= 4 KB tanpa spasi)
    if (s.length >= 4000 && /^[A-Za-z0-9+/=\r\n]+$/.test(s.slice(0, 512))) return true;
    return false;
}

function sanitizeSafeMediaUrl(url) {
    const s = String(url || '').trim();
    if (!s) return '';
    if (isForbiddenInlineMediaString(s)) {
        console.warn('[PANTAU SE GUARD] Memblokir URL foto inline/base64 agar tidak masuk ke Supabase.');
        return '';
    }
    if (/^https?:\/\//i.test(s)) return s;
    return '';
}

function sanitizeMediaLinksMap(rawMap) {
    if (!rawMap || typeof rawMap !== 'object' || Array.isArray(rawMap)) return {};
    const sanitizeSingle = (item) => {
        if (!item || typeof item !== 'object') return null;
        const viewUrl = sanitizeSafeMediaUrl(item.viewUrl || item.view_url || '');
        const driveUrl = sanitizeSafeMediaUrl(item.driveUrl || item.drive_url || '');
        const mediaCode = String(item.mediaCode || item.media_code || '').trim();
        const fileId = String(item.fileId || item.file_id || '').trim();
        const fileName = String(item.fileName || item.file_name || '').trim();
        const mimeType = String(item.mimeType || item.mime_type || '').trim();
        if (!viewUrl && !driveUrl && !mediaCode && !fileId) return null;
        return {
            mediaCode,
            fileId,
            viewUrl: viewUrl || driveUrl,
            driveUrl: driveUrl || viewUrl,
            fileName,
            ...(mimeType ? { mimeType } : {})
        };
    };

    const clean = {};
    Object.keys(rawMap).forEach((docKey) => {
        const entry = rawMap[docKey];
        if (!entry || typeof entry !== 'object') return;
        const rawPhotos = Array.isArray(entry.photos) ? entry.photos : [];
        const cleanPhotos = rawPhotos.map(sanitizeSingle).filter(Boolean).slice(0, 3);
        const primary = cleanPhotos[0] || sanitizeSingle(entry);
        if (!primary) return;
        clean[docKey] = {
            ...primary,
            ...(cleanPhotos.length > 0 ? { photos: cleanPhotos } : {})
        };
    });
    return clean;
}

function sanitizeSupabasePayloadNoPhotos(value, contextLabel = 'payload', depth = 0) {
    if (depth > 8 || value === null || value === undefined) return value;
    if (typeof value === 'string') {
        if (isForbiddenInlineMediaString(value)) {
            console.warn(`[PANTAU SE GUARD] Data foto/base64 diblokir sebelum dikirim ke Supabase (${contextLabel}).`);
            return '';
        }
        return value;
    }
    if (Array.isArray(value)) {
        return value.map((item, idx) => sanitizeSupabasePayloadNoPhotos(item, `${contextLabel}[${idx}]`, depth + 1));
    }
    if (typeof value === 'object') {
        const out = {};
        Object.keys(value).forEach((k) => {
            if (PANTAU_FORBIDDEN_MEDIA_KEYS.has(k)) return;
            if (k === 'media_links') {
                out[k] = sanitizeMediaLinksMap(value[k]);
                return;
            }
            if (k === 'eviden_photo_url' || k === 'media_url' || k === 'view_url' || k === 'drive_url' || k === 'thumbnail_url') {
                const v = String(value[k] || '').trim();
                out[k] = v === '-' ? '-' : sanitizeSafeMediaUrl(v);
                return;
            }
            out[k] = sanitizeSupabasePayloadNoPhotos(value[k], `${contextLabel}.${k}`, depth + 1);
        });
        return out;
    }
    return value;
}

/* =====================================================================
 * 1. HELPER REST API SUPABASE (MODE HEMAT EGRESS: return=minimal DEFAULT)
 * ===================================================================== */

function buildSupabaseHeaders(extra = {}) {
    const cfg = getPantauSeConfig();
    return {
        apikey: cfg.SUPABASE_ANON_KEY,
        Authorization: `Bearer ${cfg.SUPABASE_ANON_KEY}`,
        'Content-Type': 'application/json',
        ...extra
    };
}

async function supabaseSelect(table, query = 'select=*') {
    if (!isSupabaseConfigured()) return null;
    const cfg = getPantauSeConfig();
    const baseUrl = `${cfg.SUPABASE_URL}/rest/v1/${encodeURIComponent(table)}`;
    const rawQuery = String(query || 'select=*');

    // Supabase PostgREST membatasi maksimal 1.000 baris per 1 HTTP GET (server max_rows).
    // Jika query meminta limit > 1000 (dan tidak menetapkan offset manual), otomatis lakukan pagination per 1.000 baris
    // agar tabel besar seperti operasional_lt_wt (1.778+ baris) tidak terpotong saat refresh!
    const hasManualOffset = /(?:^|&)offset=\d+/i.test(rawQuery);
    const limitMatch = rawQuery.match(/(?:^|&)limit=(\d+)/i);
    const requestedLimit = limitMatch ? parseInt(limitMatch[1], 10) : null;
    const pageSize = 1000;

    if (!hasManualOffset && requestedLimit && requestedLimit > pageSize) {
        const cleanQuery = rawQuery
            .replace(/(^|&)limit=\d+/gi, '$1')
            .replace(/^&+|&+$/g, '')
            .replace(/&{2,}/g, '&');
        const allRows = [];
        let offset = 0;

        while (allRows.length < requestedLimit) {
            const chunkLimit = Math.min(pageSize, requestedLimit - allRows.length);
            const pagedQuery = `${cleanQuery ? `${cleanQuery}&` : ''}limit=${chunkLimit}&offset=${offset}`;
            const res = await fetch(`${baseUrl}?${pagedQuery}`, {
                method: 'GET',
                headers: buildSupabaseHeaders()
            });
            if (!res.ok) {
                const errText = await res.text().catch(() => '');
                throw new Error(`Supabase SELECT ${table} gagal (${res.status}): ${errText}`);
            }
            const batch = await res.json();
            if (!Array.isArray(batch) || batch.length === 0) break;
            allRows.push(...batch);
            if (batch.length < chunkLimit) break;
            offset += batch.length;
        }
        return allRows;
    }

    const res = await fetch(`${baseUrl}?${rawQuery}`, {
        method: 'GET',
        headers: buildSupabaseHeaders()
    });
    if (!res.ok) {
        const errText = await res.text().catch(() => '');
        throw new Error(`Supabase SELECT ${table} gagal (${res.status}): ${errText}`);
    }
    return res.json();
}

/**
 * Default: Prefer `return=minimal` agar Supabase tidak mengirim balik payload penuh (hemat egress 50-90%).
 * Isi `{ returnData: true }` HANYA bila pemanggil membutuhkan `id` baru dari database.
 * Opsional `returnCols: 'id,dedup_key'` membatasi kolom respons agar hemat egress ~90% pada batch upload besar.
 */
async function supabaseUpsert(table, rows, onConflict = '', options = {}) {
    if (!isSupabaseConfigured()) return null;
    const rawList = Array.isArray(rows) ? rows : [rows];
    if (rawList.length === 0) return [];
    const safePayload = sanitizeSupabasePayloadNoPhotos(rawList, table);
    const returnData = Boolean(options && options.returnData);
    const returnCols = (returnData && options && options.returnCols) ? String(options.returnCols).trim() : '';
    const cfg = getPantauSeConfig();
    const qsParts = [];
    if (onConflict) qsParts.push(`on_conflict=${encodeURIComponent(onConflict)}`);
    if (returnCols) qsParts.push(`select=${encodeURIComponent(returnCols)}`);
    const qs = qsParts.length ? `?${qsParts.join('&')}` : '';
    const prefer = onConflict
        ? `resolution=merge-duplicates,return=${returnData ? 'representation' : 'minimal'}`
        : `return=${returnData ? 'representation' : 'minimal'}`;
    const bodyStr = JSON.stringify(safePayload);
    const fetchOpts = {
        method: 'POST',
        headers: buildSupabaseHeaders({ Prefer: prefer }),
        body: bodyStr
    };
    if (options && options.keepalive && bodyStr.length < 60000) {
        fetchOpts.keepalive = true;
    }
    const res = await fetch(`${cfg.SUPABASE_URL}/rest/v1/${encodeURIComponent(table)}${qs}`, fetchOpts);
    if (!res.ok) {
        const errText = await res.text().catch(() => '');
        throw new Error(`Supabase UPSERT ${table} gagal (${res.status}): ${errText}`);
    }
    if (!returnData || res.status === 204) return true;
    return res.json().catch(() => true);
}

async function supabasePatch(table, filterQuery, patchObj, options = {}) {
    if (!isSupabaseConfigured() || !filterQuery || !patchObj || typeof patchObj !== 'object') return null;
    const safePatch = sanitizeSupabasePayloadNoPhotos(patchObj, table);
    const returnData = Boolean(options && options.returnData);
    const cfg = getPantauSeConfig();
    const bodyStr = JSON.stringify(safePatch);
    const fetchOpts = {
        method: 'PATCH',
        headers: buildSupabaseHeaders({
            Prefer: returnData ? 'return=representation' : 'return=minimal'
        }),
        body: bodyStr
    };
    if (options && options.keepalive && bodyStr.length < 60000) {
        fetchOpts.keepalive = true;
    }
    const res = await fetch(`${cfg.SUPABASE_URL}/rest/v1/${encodeURIComponent(table)}?${filterQuery}`, fetchOpts);
    if (!res.ok) {
        const errText = await res.text().catch(() => '');
        throw new Error(`Supabase PATCH ${table} gagal (${res.status}): ${errText}`);
    }
    if (!returnData || res.status === 204) return true;
    return res.json().catch(() => true);
}

async function supabaseDelete(table, filterQuery) {
    if (!isSupabaseConfigured() || !filterQuery) return null;
    const cfg = getPantauSeConfig();
    const res = await fetch(`${cfg.SUPABASE_URL}/rest/v1/${encodeURIComponent(table)}?${filterQuery}`, {
        method: 'DELETE',
        headers: buildSupabaseHeaders({ Prefer: 'return=minimal' })
    });
    if (!res.ok) {
        const errText = await res.text().catch(() => '');
        throw new Error(`Supabase DELETE ${table} gagal (${res.status}): ${errText}`);
    }
    return true;
}

/* =====================================================================
 * 2. UPLOAD, LOOKUP, & DELETE MEDIA KE GOOGLE DRIVE + SPREADSHEET (GAS)
 * ===================================================================== */

async function uploadMediaToGas(options = {}) {
    if (!isGasConfigured()) {
        throw new Error('URL Google Apps Script (GAS_UPLOAD_URL) belum dikonfigurasi di index.html.');
    }
    const cfg = getPantauSeConfig();
    const activeProfile = (typeof USER_ACCESS_PROFILES !== 'undefined' && typeof activeUserProfileKey !== 'undefined')
        ? USER_ACCESS_PROFILES[activeUserProfileKey]
        : null;

    const payload = {
        action: 'upload',
        token: cfg.GAS_API_TOKEN || '',
        module: String(options.module || 'GENERAL').toUpperCase(),
        refId: String(options.refId || ''),
        nrp: String(options.nrp || ''),
        label: String(options.label || ''),
        fileName: String(options.fileName || `media_${Date.now()}.jpg`),
        mimeType: String(options.mimeType || ''),
        dataUrl: String(options.dataUrl || ''),
        base64Data: String(options.base64Data || ''),
        uploadedBy: String(options.uploadedBy || activeProfile?.nama || 'Admin SE'),
        oldFileId: String(options.oldFileId || '')
    };

    const res = await fetch(cfg.GAS_UPLOAD_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload)
    });

    const json = await res.json().catch(() => ({ ok: false, error: `Respons GAS tidak valid (HTTP ${res.status})` }));
    if (!res.ok || !json || !json.ok) {
        throw new Error(json?.error || `Gagal upload media ke Google Drive (HTTP ${res.status})`);
    }

    // Validasi ketat link hasil Google Drive (ZERO base64/foto dikirim ke Supabase)
    const safeDriveUrl = sanitizeSafeMediaUrl(json.driveUrl || '');
    const safeViewUrl = sanitizeSafeMediaUrl(json.viewUrl || '') || safeDriveUrl;
    const safeThumbUrl = sanitizeSafeMediaUrl(json.thumbnailUrl || '');
    json.driveUrl = safeDriveUrl;
    json.viewUrl = safeViewUrl;
    json.thumbnailUrl = safeThumbUrl;

    // Hanya indeks kode & link teks ringan (return=minimal, tanpa bytes foto)
    if (isSupabaseConfigured() && json.mediaCode && json.fileId && safeViewUrl) {
        supabaseUpsert('media_registry', {
            media_code: String(json.mediaCode),
            module: String(json.module || payload.module),
            ref_id: payload.refId,
            nrp: payload.nrp,
            label: payload.label,
            file_name: String(json.fileName || payload.fileName),
            mime_type: String(json.mimeType || payload.mimeType),
            size_bytes: Number(json.sizeBytes) || 0,
            drive_file_id: String(json.fileId),
            drive_url: safeDriveUrl || safeViewUrl,
            view_url: safeViewUrl,
            thumbnail_url: safeThumbUrl,
            spreadsheet_row: Number(json.sheetRow) || null,
            uploaded_by: payload.uploadedBy,
            status: 'ACTIVE'
        }, 'media_code', { returnData: false }).catch((err) => console.warn('Info media_registry:', err));
    }

    return json;
}

async function lookupMediaFromGas(mediaCode) {
    if (!isGasConfigured()) {
        throw new Error('GAS_UPLOAD_URL belum dikonfigurasi.');
    }
    const cfg = getPantauSeConfig();
    const qs = new URLSearchParams({ action: 'lookup', code: String(mediaCode || '').trim() });
    if (cfg.GAS_API_TOKEN) qs.set('token', cfg.GAS_API_TOKEN);

    const res = await fetch(`${cfg.GAS_UPLOAD_URL}?${qs.toString()}`, { method: 'GET' });
    const json = await res.json().catch(() => ({ ok: false, error: 'Respons GAS tidak valid.' }));
    if (!res.ok || !json.ok) {
        throw new Error(json?.error || 'Kode media tidak ditemukan di Spreadsheet GAS.');
    }
    return json;
}

async function deleteMediaFromGas({ fileId = '', mediaCode = '' } = {}) {
    if (!isGasConfigured()) return null;
    const cfg = getPantauSeConfig();
    const res = await fetch(cfg.GAS_UPLOAD_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
            action: 'delete',
            token: cfg.GAS_API_TOKEN || '',
            fileId: String(fileId || ''),
            mediaCode: String(mediaCode || '')
        })
    });
    const json = await res.json().catch(() => ({ ok: false }));
    if (json?.ok && mediaCode && isSupabaseConfigured()) {
        supabasePatch('media_registry', `media_code=eq.${encodeURIComponent(mediaCode)}`, {
            status: 'DELETED'
        }).catch(() => { });
    }
    return json;
}

async function deleteMediaBatchFromGas(items = []) {
    const cleanItems = (Array.isArray(items) ? items : [])
        .map(it => ({
            fileId: String(it?.fileId || it?.photoDriveFileId || '').trim(),
            mediaCode: String(it?.mediaCode || it?.photoMediaCode || '').trim()
        }))
        .filter(it => it.fileId || it.mediaCode);
    if (!cleanItems.length || !isGasConfigured()) return null;

    const cfg = getPantauSeConfig();
    try {
        const res = await fetch(cfg.GAS_UPLOAD_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({
                action: 'deleteBatch',
                token: cfg.GAS_API_TOKEN || '',
                items: cleanItems
            })
        });
        const json = await res.json().catch(() => ({ ok: false }));
        if (json?.ok) {
            if (isSupabaseConfigured()) {
                cleanItems.forEach((it) => {
                    if (it.mediaCode) {
                        supabasePatch('media_registry', `media_code=eq.${encodeURIComponent(it.mediaCode)}`, {
                            status: 'DELETED'
                        }).catch(() => { });
                    }
                });
            }
            return json;
        }
    } catch (_) {
        // Fallback ke hapus satu per satu bila GAS deployment masih versi lama
    }

    const results = [];
    for (const it of cleanItems) {
        try {
            const r = await deleteMediaFromGas(it);
            results.push(r);
        } catch (_) { /* ignore */ }
    }
    return { ok: true, fallback: true, results };
}

async function testCloudConnections() {
    const result = {
        supabase: { configured: isSupabaseConfigured(), ok: false, message: 'Belum dikonfigurasi' },
        gas: { configured: isGasConfigured(), ok: false, message: 'Belum dikonfigurasi' }
    };

    if (result.supabase.configured) {
        try {
            await supabaseSelect('master_jabatan', 'select=id&limit=1');
            result.supabase.ok = true;
            result.supabase.message = 'Terhubung ke Supabase';
        } catch (err) {
            result.supabase.message = err.message || 'Gagal terhubung ke Supabase';
        }
    }

    if (result.gas.configured) {
        try {
            const cfg = getPantauSeConfig();
            const qs = new URLSearchParams({ action: 'ping' });
            if (cfg.GAS_API_TOKEN) qs.set('token', cfg.GAS_API_TOKEN);
            const res = await fetch(`${cfg.GAS_UPLOAD_URL}?${qs.toString()}`);
            const json = await res.json();
            result.gas.ok = Boolean(json && json.ok);
            result.gas.message = result.gas.ok ? 'Terhubung ke GAS Drive & Spreadsheet' : (json?.error || 'GAS gagal merespons');
        } catch (err) {
            result.gas.message = err.message || 'Gagal terhubung ke GAS';
        }
    }

    return result;
}

/* =====================================================================
 * 3. ROW MAPPERS (REST & REALTIME) + PUSH HELPERS HEMAT EGRESS
 * ===================================================================== */

function parseMaybeJson(val, fallback) {
    if (val === null || val === undefined) return fallback;
    if (typeof val === 'object') return val;
    if (typeof val === 'string') {
        try {
            const parsed = JSON.parse(val);
            return parsed !== null && parsed !== undefined ? parsed : fallback;
        } catch (_) {
            return fallback;
        }
    }
    return fallback;
}

function mapSupabaseToManpower(r) {
    const docs = parseMaybeJson(r.docs, {});
    const mediaLinks = sanitizeMediaLinksMap(parseMaybeJson(r.media_links, {}));
    const cleanNama = typeof stripLegacyTiaSuffix === 'function'
        ? stripLegacyTiaSuffix(r.nama)
        : String(r.nama || '');
    return {
        id: Number(r.id), nrp: String(r.nrp || ''), nama: cleanNama,
        jabatan: String(r.jabatan || ''), perusahaan: String(r.perusahaan || 'PPA'),
        domisili: String(r.domisili || 'Mess'), kontak: String(r.kontak || ''),
        email: String(r.email || ''), password: String(r.password || r.nrp || ''),
        bapak_asuh: String(r.bapak_asuh || ''),
        mcu_awal: r.mcu_awal || '', mcu_ulang: r.mcu_ulang || '',
        atr: Number(r.atr ?? 100),
        docs: (docs && typeof docs === 'object' && !Array.isArray(docs)) ? docs : {},
        media_links: mediaLinks
    };
}

let _pantauKomisioningHmTambahanSupported = true;
let _pantauHmUaDailyStatusNoteSupported = true;

function mapSupabaseToKomisioning(r) {
    const hasHmTambahanCol = r.hm_tambahan !== undefined && r.hm_tambahan !== null && !isNaN(Number(r.hm_tambahan));
    const hmTambahanVal = hasHmTambahanCol ? Number(Number(r.hm_tambahan).toFixed(2)) : 0;
    if (hasHmTambahanCol && r.no_unit) {
        try {
            const localMap = typeof readLocalHmTambahanMap === 'function' ? readLocalHmTambahanMap() : {};
            const uKey = typeof normalizeUnitKey === 'function' ? normalizeUnitKey(r.no_unit) : String(r.no_unit).trim().toUpperCase();
            if (uKey) {
                if (hmTambahanVal > 0 && localMap[uKey] !== hmTambahanVal) {
                    localMap[uKey] = hmTambahanVal;
                    if (typeof writeLocalHmTambahanMap === 'function') writeLocalHmTambahanMap(localMap);
                } else if (hmTambahanVal <= 0 && localMap[uKey]) {
                    delete localMap[uKey];
                    if (typeof writeLocalHmTambahanMap === 'function') writeLocalHmTambahanMap(localMap);
                }
            }
        } catch (_) { /* abaikan */ }
    }
    return {
        id: Number(r.id), no_unit: String(r.no_unit || ''), model_tipe: String(r.model_tipe || ''),
        kategori_unit: String(r.kategori_unit || 'lifting'),
        hm_rate: Number(r.hm_rate ?? 10), rental_rate: Number(r.rental_rate ?? 0),
        hm_tambahan: hmTambahanVal,
        KOMISIONING_BIB: r.komisioning_bib || '',
        KOMISIONING_TIA: r.komisioning_tia || '',
        KOMISIONING_TMA: r.komisioning_tma || '',
        media_links: sanitizeMediaLinksMap(parseMaybeJson(r.media_links, {}))
    };
}

let _pantauRosterLokasiSupported = true;
let _pantauMasterKodeUnitTargetSupported = true;

function mapMasterKodeRosterToSupabase(k, includeUnitTarget = _pantauMasterKodeUnitTargetSupported) {
    const cleanUnit = String(k.unitTarget ?? k.unit_target ?? '').trim().toUpperCase();
    let ket = String(k.keterangan || '').trim();
    if (!includeUnitTarget && cleanUnit && cleanUnit !== '-') {
        const hasUnitTag = /\[Unit:\s*[^\]]+\]/i.test(ket) || /\bUnit:\s*[A-Z0-9]/i.test(ket);
        if (!hasUnitTag) {
            ket = ket ? `${ket} [Unit: ${cleanUnit}]` : `[Unit: ${cleanUnit}]`;
        } else if (/\[Unit:\s*[^\]]+\]/i.test(ket)) {
            ket = ket.replace(/\[Unit:\s*[^\]]+\]/i, `[Unit: ${cleanUnit}]`);
        }
    }
    const row = {
        kode: String(k.kode || '').trim().toUpperCase(),
        arti_sistem: String(k.artiSistem || k.arti_sistem || 'SHIFT_1').trim().toUpperCase(),
        keterangan: ket
    };
    if (includeUnitTarget) {
        row.unit_target = cleanUnit;
    }
    return row;
}

async function pushMasterJabatanToSupabase(rows = null) {
    if (!isSupabaseConfigured()) return null;
    try {
        const src = Array.isArray(rows) ? rows : (rows ? [rows] : (typeof masterJabatanState !== 'undefined' ? masterJabatanState : []));
        const payload = dedupSupabaseRowsByKey(
            src.map(j => ({ nama: String(j?.nama || j || '').trim() })).filter(x => x.nama),
            'nama'
        );
        if (!payload.length) return [];
        await supabaseUpsert('master_jabatan', payload, 'nama', { returnData: false });
        _pantauWatermarks._masterSavedAt = Date.now();
        saveSyncWatermarks();
        emitPantauRealtimeBroadcast('master_jabatan', 'REFRESH', { count: payload.length });
        schedulePersistLocalCache();
        return true;
    } catch (err) {
        console.warn('Gagal menyinkronkan master_jabatan ke Supabase:', err);
        return null;
    }
}

async function deleteMasterJabatanFromSupabase(nameList = []) {
    if (!isSupabaseConfigured()) return null;
    const cleanNames = Array.from(new Set(
        (Array.isArray(nameList) ? nameList : [nameList]).map(n => String(n || '').trim()).filter(Boolean)
    ));
    if (!cleanNames.length) return true;
    try {
        for (let i = 0; i < cleanNames.length; i += 50) {
            const chunk = cleanNames.slice(i, i + 50);
            const inExpr = chunk.map(n => `"${n.replace(/"/g, '\\"')}"`).join(',');
            await supabaseDelete('master_jabatan', `nama=in.(${encodeURIComponent(inExpr)})`);
        }
        _pantauWatermarks._masterSavedAt = Date.now();
        saveSyncWatermarks();
        emitPantauRealtimeBroadcast('master_jabatan', 'REFRESH', { count: cleanNames.length });
        schedulePersistLocalCache();
        return true;
    } catch (err) {
        console.warn('Gagal menghapus master_jabatan di Supabase:', err);
        return null;
    }
}

async function pushMasterPerusahaanToSupabase(rows = null) {
    if (!isSupabaseConfigured()) return null;
    try {
        const src = Array.isArray(rows) ? rows : (rows ? [rows] : (typeof masterPerusahaanState !== 'undefined' ? masterPerusahaanState : []));
        const payload = dedupSupabaseRowsByKey(
            src.map(p => ({
                kode: String(p?.kode || '').trim().toUpperCase(),
                keterangan: String(p?.keterangan || '').trim()
            })).filter(x => x.kode),
            'kode'
        );
        if (!payload.length) return [];
        await supabaseUpsert('master_perusahaan', payload, 'kode', { returnData: false });
        _pantauWatermarks._masterSavedAt = Date.now();
        saveSyncWatermarks();
        emitPantauRealtimeBroadcast('master_perusahaan', 'REFRESH', { count: payload.length });
        schedulePersistLocalCache();
        return true;
    } catch (err) {
        console.warn('Gagal menyinkronkan master_perusahaan ke Supabase:', err);
        return null;
    }
}

async function deleteMasterPerusahaanFromSupabase(kodeList = []) {
    if (!isSupabaseConfigured()) return null;
    const cleanCodes = Array.from(new Set(
        (Array.isArray(kodeList) ? kodeList : [kodeList]).map(c => String(c || '').trim().toUpperCase()).filter(Boolean)
    ));
    if (!cleanCodes.length) return true;
    try {
        for (let i = 0; i < cleanCodes.length; i += 50) {
            const chunk = cleanCodes.slice(i, i + 50);
            const inExpr = chunk.map(c => `"${c.replace(/"/g, '\\"')}"`).join(',');
            await supabaseDelete('master_perusahaan', `kode=in.(${encodeURIComponent(inExpr)})`);
        }
        _pantauWatermarks._masterSavedAt = Date.now();
        saveSyncWatermarks();
        emitPantauRealtimeBroadcast('master_perusahaan', 'REFRESH', { count: cleanCodes.length });
        schedulePersistLocalCache();
        return true;
    } catch (err) {
        console.warn('Gagal menghapus master_perusahaan di Supabase:', err);
        return null;
    }
}

async function pushMasterKodeRosterToSupabase(rows = null) {
    if (!isSupabaseConfigured()) return null;
    try {
        const src = Array.isArray(rows) ? rows : (rows ? [rows] : (typeof masterKodeRosterState !== 'undefined' ? masterKodeRosterState : []));
        let payload = dedupSupabaseRowsByKey(
            src.map(k => mapMasterKodeRosterToSupabase(k, _pantauMasterKodeUnitTargetSupported)).filter(x => x.kode),
            'kode'
        );
        if (!payload.length) return [];
        for (let i = 0; i < payload.length; i += 100) {
            const batch = payload.slice(i, i + 100);
            try {
                await supabaseUpsert('master_kode_roster', batch, 'kode', { returnData: false });
            } catch (upsertErr) {
                const msg = String(upsertErr?.message || '');
                if (_pantauMasterKodeUnitTargetSupported && (msg.includes('unit_target') || msg.includes('PGRST204') || msg.includes('42703'))) {
                    _pantauMasterKodeUnitTargetSupported = false;
                    payload = dedupSupabaseRowsByKey(
                        src.map(k => mapMasterKodeRosterToSupabase(k, false)).filter(x => x.kode),
                        'kode'
                    );
                    await supabaseUpsert('master_kode_roster', payload.slice(i, i + 100), 'kode', { returnData: false });
                } else {
                    throw upsertErr;
                }
            }
            const doneCount = Math.min(payload.length, i + batch.length);
            reportUploadProgress(Math.round(5 + (doneCount / payload.length) * 90), `Menyimpan Kode Roster (${doneCount}/${payload.length})...`);
        }
        _pantauWatermarks._masterSavedAt = Date.now();
        saveSyncWatermarks();
        emitPantauRealtimeBroadcast('master_kode_roster', 'REFRESH', { count: payload.length });
        schedulePersistLocalCache();
        return true;
    } catch (err) {
        console.warn('Gagal menyinkronkan master_kode_roster ke Supabase:', err);
        return null;
    }
}

async function deleteMasterKodeRosterFromSupabase(kodeList = []) {
    if (!isSupabaseConfigured()) return null;
    const cleanKodes = Array.from(new Set(
        (Array.isArray(kodeList) ? kodeList : [kodeList])
            .map(k => String(k || '').trim().toUpperCase())
            .filter(Boolean)
    ));
    if (!cleanKodes.length) return true;
    try {
        for (let i = 0; i < cleanKodes.length; i += 50) {
            const chunk = cleanKodes.slice(i, i + 50);
            const inExpr = chunk.map(k => `"${k.replace(/"/g, '\\"')}"`).join(',');
            await supabaseDelete('master_kode_roster', `kode=in.(${encodeURIComponent(inExpr)})`);
        }
        _pantauWatermarks._masterSavedAt = Date.now();
        saveSyncWatermarks();
        emitPantauRealtimeBroadcast('master_kode_roster', 'REFRESH', { count: cleanKodes.length });
        schedulePersistLocalCache();
        return true;
    } catch (err) {
        console.warn('Gagal menghapus master_kode_roster di Supabase:', err);
        return null;
    }
}

async function pushMasterKodeSpiToSupabase(rows = null) {
    if (!isSupabaseConfigured()) return null;
    try {
        const src = Array.isArray(rows) ? rows : (rows ? [rows] : (typeof masterKodeSpiState !== 'undefined' ? masterKodeSpiState : []));
        const fullState = Array.isArray(masterKodeSpiState) ? masterKodeSpiState : [];
        const touchedMonthKeys = new Set();
        src.forEach((s) => {
            if (!s) return;
            const iso = typeof normalizeMasterSpiDateIso === 'function' ? normalizeMasterSpiDateIso(s.tanggal) : '';
            const tahun = iso ? Number(iso.slice(0, 4)) : parseInt(s.tahun, 10);
            const bulan = iso ? (Number(iso.slice(5, 7)) - 1) : parseInt(s.bulan, 10);
            if (!isNaN(tahun) && !isNaN(bulan) && bulan >= 0 && bulan <= 11) {
                touchedMonthKeys.add(`${tahun}-${bulan}`);
            }
        });
        if (!touchedMonthKeys.size) return [];

        const mapped = [];
        touchedMonthKeys.forEach((mk) => {
            const [yStr, mStr] = mk.split('-');
            const tahun = Number(yStr);
            const bulan = Number(mStr);
            const monthItems = fullState.filter((s) => {
                if (!s) return false;
                const iso = typeof normalizeMasterSpiDateIso === 'function' ? normalizeMasterSpiDateIso(s.tanggal) : '';
                const sy = iso ? Number(iso.slice(0, 4)) : parseInt(s.tahun, 10);
                const sm = iso ? (Number(iso.slice(5, 7)) - 1) : parseInt(s.bulan, 10);
                return sy === tahun && sm === bulan;
            });
            const srcItemsForMonth = monthItems.length
                ? monthItems
                : src.filter((s) => {
                    const iso = typeof normalizeMasterSpiDateIso === 'function' ? normalizeMasterSpiDateIso(s?.tanggal) : '';
                    const sy = iso ? Number(iso.slice(0, 4)) : parseInt(s?.tahun, 10);
                    const sm = iso ? (Number(iso.slice(5, 7)) - 1) : parseInt(s?.bulan, 10);
                    return sy === tahun && sm === bulan;
                });

            const dailyItems = [];
            let legacyFallback = null;
            srcItemsForMonth.forEach((s) => {
                if (!s) return;
                const iso = typeof normalizeMasterSpiDateIso === 'function' ? normalizeMasterSpiDateIso(s.tanggal) : '';
                const p = String(s.kodePengawas ?? s.kode_pengawas ?? '').trim().toUpperCase();
                const o = String(s.kodeOperator ?? s.kode_operator ?? '').trim().toUpperCase();
                const k = typeof stripSpiDailyMetadata === 'function' ? stripSpiDailyMetadata(s.keterangan) : String(s.keterangan || '').trim();
                if (!p && !o) return;
                if (iso) {
                    dailyItems.push({ iso, p: p || '-', o: o || '-', k });
                } else {
                    legacyFallback = { p: p || '-', o: o || '-', k };
                }
            });

            if (dailyItems.length) {
                dailyItems.sort((a, b) => a.iso.localeCompare(b.iso));
                const dailyMap = {};
                dailyItems.forEach((d) => { dailyMap[d.iso] = { p: d.p, o: d.o, k: d.k }; });
                const latest = dailyItems[dailyItems.length - 1];
                const monthName = (typeof MONTH_NAMES_ID !== 'undefined' && MONTH_NAMES_ID[bulan]) ? MONTH_NAMES_ID[bulan] : String(bulan + 1);
                mapped.push({
                    tahun,
                    bulan,
                    kode_pengawas: latest.p,
                    kode_operator: latest.o,
                    keterangan: `Kode SPI Harian ${monthName} ${tahun} (${dailyItems.length} tgl) [SPI_DAILY:${JSON.stringify(dailyMap)}]`
                });
            } else if (legacyFallback) {
                mapped.push({
                    tahun,
                    bulan,
                    kode_pengawas: legacyFallback.p,
                    kode_operator: legacyFallback.o,
                    keterangan: legacyFallback.k
                });
            }
        });

        if (!mapped.length) return [];
        for (let i = 0; i < mapped.length; i += 100) {
            const batch = mapped.slice(i, i + 100);
            await supabaseUpsert('master_kode_spi', batch, 'tahun,bulan', { returnData: false });
            const doneCount = Math.min(mapped.length, i + batch.length);
            reportUploadProgress(Math.round(5 + (doneCount / mapped.length) * 90), `Menyimpan Kode SPI (${doneCount}/${mapped.length})...`);
        }
        _pantauWatermarks._masterSavedAt = Date.now();
        saveSyncWatermarks();
        emitPantauRealtimeBroadcast('master_kode_spi', 'REFRESH', { count: mapped.length });
        schedulePersistLocalCache();
        return true;
    } catch (err) {
        console.warn('Gagal menyinkronkan master_kode_spi ke Supabase:', err);
        return null;
    }
}

async function deleteMasterKodeSpiFromSupabase(items = []) {
    if (!isSupabaseConfigured()) return null;
    const list = (Array.isArray(items) ? items : [items]).filter(Boolean);
    if (!list.length) return true;
    try {
        const remainingAll = Array.isArray(masterKodeSpiState) ? masterKodeSpiState : [];
        const touchedMonths = new Set();
        const directIds = [];
        list.forEach((item) => {
            const iso = typeof normalizeMasterSpiDateIso === 'function' ? normalizeMasterSpiDateIso(item.tanggal) : '';
            const tahun = iso ? Number(iso.slice(0, 4)) : parseInt(item.tahun, 10);
            const bulan = iso ? (Number(iso.slice(5, 7)) - 1) : parseInt(item.bulan, 10);
            if (!isNaN(tahun) && !isNaN(bulan) && bulan >= 0 && bulan <= 11) {
                touchedMonths.add(`${tahun}-${bulan}`);
            } else if (Number(item.id) > 0 && Number(item.id) < 1e12) {
                directIds.push(Number(item.id));
            }
        });

        const monthsToUpdate = [];
        for (const mk of touchedMonths) {
            const [yStr, mStr] = mk.split('-');
            const tahun = Number(yStr);
            const bulan = Number(mStr);
            const stillInMonth = remainingAll.filter((s) => {
                const iso = typeof normalizeMasterSpiDateIso === 'function' ? normalizeMasterSpiDateIso(s?.tanggal) : '';
                const sy = iso ? Number(iso.slice(0, 4)) : parseInt(s?.tahun, 10);
                const sm = iso ? (Number(iso.slice(5, 7)) - 1) : parseInt(s?.bulan, 10);
                return sy === tahun && sm === bulan;
            });
            if (stillInMonth.length > 0) {
                monthsToUpdate.push(...stillInMonth);
            } else {
                await supabaseDelete('master_kode_spi', `tahun=eq.${tahun}&bulan=eq.${bulan}`);
            }
        }
        for (const delId of directIds) {
            await supabaseDelete('master_kode_spi', `id=eq.${delId}`);
        }
        if (monthsToUpdate.length > 0) {
            await pushMasterKodeSpiToSupabase(monthsToUpdate);
        } else {
            _pantauWatermarks._masterSavedAt = Date.now();
            saveSyncWatermarks();
            emitPantauRealtimeBroadcast('master_kode_spi', 'REFRESH', { count: list.length });
            schedulePersistLocalCache();
        }
        return true;
    } catch (err) {
        console.warn('Gagal menghapus master_kode_spi di Supabase:', err);
        return null;
    }
}

async function pushMasterTglMerahToSupabase(rows = null) {
    if (typeof saveMasterTglMerahLocal === 'function') saveMasterTglMerahLocal();
    if (!isSupabaseConfigured()) return null;
    try {
        const src = Array.isArray(rows) ? rows : (rows ? [rows] : (typeof masterTglMerahState !== 'undefined' ? masterTglMerahState : []));
        const payload = dedupSupabaseRowsByKey(
            src.map(item => {
                const raw = typeof item === 'object' ? (item?.tanggal || '') : item;
                const iso = typeof normalizeMasterTglMerahDateIso === 'function' ? normalizeMasterTglMerahDateIso(raw) : String(raw || '').trim();
                return iso ? { tanggal: iso } : null;
            }).filter(Boolean),
            'tanggal'
        );
        if (!payload.length) return [];
        for (let i = 0; i < payload.length; i += 100) {
            await supabaseUpsert('master_tgl_merah', payload.slice(i, i + 100), 'tanggal', { returnData: false });
        }
        _pantauWatermarks._masterSavedAt = Date.now();
        saveSyncWatermarks();
        emitPantauRealtimeBroadcast('master_tgl_merah', 'REFRESH', { count: payload.length });
        schedulePersistLocalCache();
        return true;
    } catch (err) {
        console.warn('Gagal menyinkronkan master_tgl_merah ke Supabase:', err);
        return null;
    }
}

async function deleteMasterTglMerahFromSupabase(dateList = []) {
    if (typeof saveMasterTglMerahLocal === 'function') saveMasterTglMerahLocal();
    if (!isSupabaseConfigured()) return null;
    const cleanDates = Array.from(new Set(
        (Array.isArray(dateList) ? dateList : [dateList])
            .map(d => {
                const raw = typeof d === 'object' ? (d?.tanggal || '') : d;
                return typeof normalizeMasterTglMerahDateIso === 'function' ? normalizeMasterTglMerahDateIso(raw) : String(raw || '').trim();
            })
            .filter(Boolean)
    ));
    if (!cleanDates.length) return true;
    try {
        for (let i = 0; i < cleanDates.length; i += 50) {
            const chunk = cleanDates.slice(i, i + 50);
            const inExpr = chunk.map(dt => `"${dt}"`).join(',');
            await supabaseDelete('master_tgl_merah', `tanggal=in.(${encodeURIComponent(inExpr)})`);
        }
        _pantauWatermarks._masterSavedAt = Date.now();
        saveSyncWatermarks();
        emitPantauRealtimeBroadcast('master_tgl_merah', 'REFRESH', { count: cleanDates.length });
        schedulePersistLocalCache();
        return true;
    } catch (err) {
        console.warn('Gagal menghapus master_tgl_merah di Supabase:', err);
        return null;
    }
}

function mapSupabaseToRoster(r) {
    const sched = parseMaybeJson(r.schedule_by_month, {});
    const units = parseMaybeJson(r.unit_by_month, {});
    const cleanNama = typeof stripLegacyTiaSuffix === 'function'
        ? stripLegacyTiaSuffix(r.nama)
        : String(r.nama || '');
    return {
        id: Number(r.id), nrp: String(r.nrp || ''), nama: cleanNama,
        jabatan: String(r.jabatan || ''), unit: String(r.unit || '-'),
        lokasi: String(r.lokasi || '-'),
        offDay: String(r.off_day || '-'),
        scheduleByMonth: (sched && typeof sched === 'object') ? sched : {},
        unitByMonth: (units && typeof units === 'object') ? units : {}
    };
}

function mapSupabaseToPunishment(r) {
    return {
        id: Number(r.id), mpId: Number(r.mp_id), nrp: String(r.nrp || ''), nama: String(r.nama || ''),
        year: Number(r.year), monthIdx: Number(r.month_idx),
        tanggal: String(r.tanggal || ''), kategori: String(r.kategori || 'ATR'),
        tingkat: String(r.tingkat || 'CC'), noSurat: String(r.no_surat || ''),
        keterangan: String(r.keterangan || ''),
        evidenMediaCode: String(r.eviden_media_code || ''),
        evidenPhoto: sanitizeSafeMediaUrl(r.eviden_photo_url || ''),
        evidenDriveFileId: String(r.eviden_drive_file_id || ''),
        evidenPhotoName: String(r.eviden_photo_name || '')
    };
}

function normalizeInformasiPhotosList(rawPhotos, primaryFallback = null) {
    const out = [];
    const seen = new Set();
    const pushItem = (entry) => {
        if (!entry || typeof entry !== 'object') return;
        const safeUrl = sanitizeSafeMediaUrl(entry.url || entry.viewUrl || entry.photoUrl || entry.driveUrl || '');
        const safeDriveUrl = sanitizeSafeMediaUrl(entry.driveUrl || '') || safeUrl;
        const mediaCode = String(entry.mediaCode || entry.media_code || '').trim();
        const fileId = String(entry.fileId || entry.file_id || entry.driveFileId || '').trim();
        const fileName = String(entry.fileName || entry.file_name || entry.name || '').trim();
        if (!safeUrl) return;
        const dedupKey = fileId || mediaCode || safeUrl;
        if (seen.has(dedupKey)) return;
        seen.add(dedupKey);
        out.push({
            mediaCode,
            url: safeUrl,
            driveUrl: safeDriveUrl,
            fileId,
            fileName
        });
    };

    const parsed = Array.isArray(rawPhotos) ? rawPhotos : parseMaybeJson(rawPhotos, []);
    if (Array.isArray(parsed)) parsed.forEach(pushItem);
    if (primaryFallback && typeof primaryFallback === 'object') {
        pushItem(primaryFallback);
    }
    return out.slice(0, 20);
}

function formatWitaDateTimeFromIso(isoStr) {
    if (!isoStr) return '';
    const dt = new Date(isoStr);
    if (isNaN(dt.getTime())) return '';
    const wita = new Date(dt.getTime() + (8 * 3600 * 1000));
    const months = (typeof MONTH_SHORT_ID !== 'undefined' && Array.isArray(MONTH_SHORT_ID))
        ? MONTH_SHORT_ID
        : ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
    const dd = String(wita.getUTCDate()).padStart(2, '0');
    const mon = months[wita.getUTCMonth()] || '';
    const yyyy = wita.getUTCFullYear();
    const hh = String(wita.getUTCHours()).padStart(2, '0');
    const mm = String(wita.getUTCMinutes()).padStart(2, '0');
    return `${dd} ${mon} ${yyyy}, ${hh}:${mm} WITA`;
}

function mapSupabaseToInformasi(r, existingComments = []) {
    const audiens = parseMaybeJson(r.audiens, []);
    const links = parseMaybeJson(r.links, []);
    const likes = parseMaybeJson(r.likes, []);
    const reactions = parseMaybeJson(r.reactions, {});
    const primaryUrl = sanitizeSafeMediaUrl(r.photo_url || '');
    const photos = normalizeInformasiPhotosList(r.photos, primaryUrl ? {
        mediaCode: r.photo_media_code || '',
        url: primaryUrl,
        driveUrl: primaryUrl,
        fileId: r.photo_drive_file_id || '',
        fileName: r.photo_name || ''
    } : null);
    const firstPhoto = photos[0] || null;
    return {
        id: Number(r.id),
        kategori: String(r.kategori || 'OPERASIONAL'),
        judul: String(r.judul || ''),
        deskripsi: String(r.deskripsi || ''),
        audiensAll: Boolean(r.audiens_all),
        audiens: Array.isArray(audiens) ? audiens : [],
        links: Array.isArray(links) ? links : [],
        photoMediaCode: String(r.photo_media_code || firstPhoto?.mediaCode || ''),
        photoUrl: primaryUrl || firstPhoto?.url || '',
        photoDriveFileId: String(r.photo_drive_file_id || firstPhoto?.fileId || ''),
        photoName: String(r.photo_name || firstPhoto?.fileName || ''),
        photos,
        chatEnabled: r.chat_enabled !== undefined ? Boolean(r.chat_enabled) : true,
        chatCooldownValue: Number(r.chat_cooldown_value ?? 0),
        chatCooldownUnit: String(r.chat_cooldown_unit || 'minutes'),
        createdBy: String(r.created_by || 'Admin SE'),
        createdAt: String(r.created_at || ''),
        createdAtLabel: formatWitaDateTimeFromIso(r.created_at) || String(r.created_at_label || ''),
        editedBy: String(r.edited_by || ''),
        likes: Array.isArray(likes) ? likes : [],
        reactions: (reactions && typeof reactions === 'object' && !Array.isArray(reactions)) ? reactions : {},
        shares: Number(r.shares ?? 0) || 0,
        comments: Array.isArray(existingComments) ? existingComments : []
    };
}

function mapSupabaseToInformasiComment(c) {
    return {
        id: Number(c.id),
        informasiId: Number(c.informasi_id),
        authorKey: String(c.author_key || ''),
        authorName: String(c.author_name || ''),
        authorRole: String(c.author_role || ''),
        authorType: String(c.author_type || 'karyawan'),
        text: String(c.text || ''),
        timeLabel: String(c.time_label || ''),
        mediaCode: String(c.media_code || ''),
        mediaUrl: sanitizeSafeMediaUrl(c.media_url || '')
    };
}

function mapPunishmentToSupabaseRow(rec) {
    return {
        mp_id: Number(rec.mpId) || null,
        nrp: String(rec.nrp || ''),
        nama: String(rec.nama || ''),
        year: Number(rec.year) || new Date().getFullYear(),
        month_idx: Number(rec.monthIdx) || 0,
        tanggal: rec.tanggal || new Date().toISOString().slice(0, 10),
        kategori: String(rec.kategori || 'ATR'),
        tingkat: String(rec.tingkat || 'CC'),
        no_surat: String(rec.noSurat || ''),
        keterangan: String(rec.keterangan || ''),
        eviden_media_code: String(rec.evidenMediaCode || ''),
        eviden_photo_url: sanitizeSafeMediaUrl(rec.evidenPhoto || ''),
        eviden_drive_file_id: String(rec.evidenDriveFileId || ''),
        eviden_photo_name: String(rec.evidenPhotoName || '')
    };
}

function mapRosterRowToSupabase(r, includeLokasi = _pantauRosterLokasiSupported) {
    const cleanNama = typeof stripLegacyTiaSuffix === 'function'
        ? stripLegacyTiaSuffix(r.nama)
        : String(r.nama || '').trim();
    const row = {
        nrp: String(r.nrp || '').trim(),
        nama: cleanNama,
        jabatan: r.jabatan || '',
        unit: r.unit || '-',
        off_day: r.offDay || '-',
        schedule_by_month: r.scheduleByMonth || {},
        unit_by_month: r.unitByMonth || {}
    };
    if (includeLokasi) {
        row.lokasi = String(r.lokasi || '-').trim() || '-';
    }
    return row;
}

function mapManpowerRowToSupabase(m) {
    const effectiveMcu = (typeof getEffectiveMcuDate === 'function')
        ? getEffectiveMcuDate(m)
        : (m.mcu_ulang || m.docs?.MCU || '');
    const docsCopy = { ...(m.docs || {}) };
    if (effectiveMcu) docsCopy.MCU = effectiveMcu;
    const cleanNama = typeof stripLegacyTiaSuffix === 'function'
        ? stripLegacyTiaSuffix(m.nama)
        : String(m.nama || '').trim();
    return {
        nrp: String(m.nrp || '').trim(),
        nama: cleanNama,
        jabatan: m.jabatan || '',
        perusahaan: m.perusahaan || 'PPA',
        domisili: m.domisili || 'Mess',
        kontak: m.kontak || '',
        email: m.email || '',
        password: m.password || m.nrp || '',
        bapak_asuh: m.bapak_asuh || '',
        mcu_awal: m.mcu_awal || null,
        mcu_ulang: effectiveMcu || null,
        atr: Number(m.atr ?? 100),
        docs: docsCopy,
        media_links: sanitizeMediaLinksMap(m.media_links || {})
    };
}

async function pushRosterPicToSupabase(entries = null) {
    if (!isSupabaseConfigured()) return null;
    try {
        const list = Array.isArray(entries)
            ? entries
            : (typeof getRosterPicSupabasePayload === 'function' ? getRosterPicSupabasePayload() : []);
        if (!list.length) return [];
        const res = await supabaseUpsert('roster_pic', list, 'submenu_key', { returnData: false });
        list.forEach((row) => emitPantauRealtimeBroadcast('roster_pic', 'UPSERT', row));
        schedulePersistLocalCache();
        return res;
    } catch (err) {
        console.warn('Gagal menyinkronkan roster_pic ke Supabase:', err);
        return null;
    }
}

async function pushDocLinksConfigToSupabase(configObj) {
    if (!isSupabaseConfigured() || !configObj) return { ok: false, reason: 'not_configured' };
    const actorName = (typeof getCurrentRosterActor === 'function' ? getCurrentRosterActor()?.nama : '') || 'Admin SE';
    const nowIso = new Date().toISOString();
    const customLinks = Array.isArray(configObj.customLinks) ? configObj.customLinks : [];
    const customLinksUpdatedAt = configObj.customLinksUpdatedAt || nowIso;
    const dedicatedRows = [
        ...['PERMIT_BIB', 'PERMIT_TIA'].map(k => ({
            doc_key: k,
            label: String(configObj[k]?.label || (k === 'PERMIT_BIB' ? 'Pengajuan Permit BIB' : 'Pengajuan Permit TIA')),
            url: String(configObj[k]?.url || '').trim(),
            note: String(configObj[k]?.note || '').trim(),
            updated_by: actorName
        })),
        {
            doc_key: 'MENU_CARI_LINKS',
            label: 'Daftar Link Menu Cari',
            url: '',
            note: JSON.stringify(customLinks),
            updated_by: actorName
        }
    ];
    const mirrorPayload = {
        PERMIT_BIB: { ...dedicatedRows[0], updatedAt: configObj.PERMIT_BIB?.updatedAt || nowIso },
        PERMIT_TIA: { ...dedicatedRows[1], updatedAt: configObj.PERMIT_TIA?.updatedAt || nowIso },
        customLinks,
        customLinksUpdatedAt
    };
    const mirrorRow = {
        submenu_key: '__cfg_doc_links_v1',
        pic_nrp: 'v1',
        pic_nama: JSON.stringify(mirrorPayload),
        updated_by: actorName
    };

    let savedDedicated = false;
    let savedMirror = false;
    let lastErr = null;

    try {
        await supabaseUpsert('master_link_dokumen', dedicatedRows, 'doc_key', { returnData: false, keepalive: true });
        dedicatedRows.forEach((r) => emitPantauRealtimeBroadcast('master_link_dokumen', 'UPSERT', r));
        savedDedicated = true;
    } catch (err) {
        lastErr = err;
        console.warn('Upsert master_link_dokumen gagal, lanjut fallback roster_pic:', err);
    }

    // Selalu sinkronkan juga baris mirror di roster_pic agar data lama di roster_pic tidak pernah menimpa link baru saat refresh
    try {
        await supabaseUpsert('roster_pic', [mirrorRow], 'submenu_key', { returnData: false, keepalive: true });
        emitPantauRealtimeBroadcast('roster_pic', 'UPSERT', mirrorRow);
        savedMirror = true;
    } catch (err2) {
        if (!lastErr) lastErr = err2;
        console.warn('Upsert mirror __cfg_doc_links_v1 di roster_pic gagal:', err2);
    }

    if (savedDedicated || savedMirror) {
        if (typeof persistLocalCacheNow === 'function') {
            try { persistLocalCacheNow(); } catch (_) { schedulePersistLocalCache(); }
        } else {
            schedulePersistLocalCache();
        }
        return { ok: true, savedDedicated, savedMirror };
    }
    return { ok: false, error: lastErr };
}

async function pushBerandaPinsToSupabase(pinsArray) {
    if (!isSupabaseConfigured()) return null;
    const actorName = (typeof getCurrentRosterActor === 'function' ? getCurrentRosterActor()?.nama : '') || 'Admin SE';
    const row = {
        submenu_key: '__cfg_beranda_pins_v1',
        pic_nrp: 'v1',
        pic_nama: JSON.stringify(Array.isArray(pinsArray) ? pinsArray : []),
        updated_by: actorName,
        updated_at: new Date().toISOString()
    };
    try {
        await supabaseUpsert('roster_pic', [row], 'submenu_key', { returnData: false });
        emitPantauRealtimeBroadcast('roster_pic', 'UPSERT', row);
        schedulePersistLocalCache();
        return true;
    } catch (err) {
        console.warn('Gagal menyinkronkan PIN Beranda ke Supabase:', err);
        return null;
    }
}
window.pushBerandaPinsToSupabase = pushBerandaPinsToSupabase;

async function pushPermitSubmissionToSupabase(subKey, subObj) {
    if (!isSupabaseConfigured() || !subKey || !subObj) return null;
    const cleanObj = { ...subObj };
    if (cleanObj.proofUrl && String(cleanObj.proofUrl).startsWith('data:')) {
        cleanObj.proofUrl = '';
    }
    const dedicatedRow = {
        sub_key: String(subKey),
        mp_id: Number(cleanObj.mpId) || null,
        nrp: String(cleanObj.nrp || '').trim(),
        nama: String(cleanObj.nama || '').trim(),
        doc_key: String(cleanObj.docKey || '').trim().toUpperCase(),
        doc_date_at_submit: String(cleanObj.docDateAtSubmit || '').trim(),
        step: Number(cleanObj.step) || 1,
        link_clicked_at: cleanObj.linkClickedAt || null,
        proof_uploaded_at: cleanObj.proofUploadedAt || null,
        proof_timestamp_text: String(cleanObj.proofTimestampText || ''),
        proof_url: String(cleanObj.proofUrl || ''),
        proof_drive_file_id: String(cleanObj.proofDriveFileId || ''),
        proof_media_code: String(cleanObj.proofMediaCode || '')
    };
    try {
        const res = await supabaseUpsert('pengajuan_permit', [dedicatedRow], 'sub_key', { returnData: false });
        emitPantauRealtimeBroadcast('pengajuan_permit', 'UPSERT', dedicatedRow);
        schedulePersistLocalCache();
        return res;
    } catch (err) {
        try {
            const row = {
                submenu_key: `__cfg_permit_sub_::${subKey}`,
                pic_nrp: String(cleanObj.nrp || '').trim(),
                pic_nama: JSON.stringify(cleanObj),
                updated_by: String(cleanObj.nama || cleanObj.nrp || 'Karyawan').trim()
            };
            const resFb = await supabaseUpsert('roster_pic', [row], 'submenu_key', { returnData: false });
            emitPantauRealtimeBroadcast('roster_pic', 'UPSERT', row);
            schedulePersistLocalCache();
            return resFb;
        } catch (err2) {
            console.warn('Gagal menyinkronkan progres pengajuan permit ke Supabase:', err2);
            return null;
        }
    }
}

async function deletePermitSubmissionFromSupabase(subKey) {
    if (!isSupabaseConfigured() || !subKey) return null;
    let ok = false;
    try {
        await supabaseDelete('pengajuan_permit', `sub_key=eq.${encodeURIComponent(subKey)}`);
        emitPantauRealtimeBroadcast('pengajuan_permit', 'DELETE', { sub_key: subKey });
        ok = true;
    } catch (_) { /* abaikan bila tabel belum dibuat */ }
    try {
        const fullKey = `__cfg_permit_sub_::${subKey}`;
        await supabaseDelete('roster_pic', `submenu_key=eq.${encodeURIComponent(fullKey)}`);
        emitPantauRealtimeBroadcast('roster_pic', 'DELETE', { submenu_key: fullKey });
        ok = true;
    } catch (_) { /* abaikan */ }
    if (ok) schedulePersistLocalCache();
    return ok ? true : null;
}

async function pushWebPushSubscriptionToSupabase(subPayload) {
    if (!isSupabaseConfigured() || !subPayload || !subPayload.endpoint) return null;
    try {
        const row = {
            endpoint: String(subPayload.endpoint).trim(),
            nrp: String(subPayload.nrp || '').trim().toUpperCase(),
            nama: String(subPayload.nama || '').trim(),
            role: String(subPayload.role || 'karyawan').trim().toLowerCase(),
            p256dh: String(subPayload.p256dh || '').trim(),
            auth: String(subPayload.auth || '').trim(),
            user_agent: String(subPayload.userAgent || navigator.userAgent || '').slice(0, 260),
            is_active: true
        };
        return await supabaseUpsert('push_subscriptions', [row], 'endpoint', { returnData: false });
    } catch (err) {
        console.warn('Info sinkronisasi push_subscriptions:', err);
        return null;
    }
}

function dedupSupabaseRowsByKey(rows, keyField) {
    if (!Array.isArray(rows) || !keyField) return Array.isArray(rows) ? rows : [];
    const map = new Map();
    rows.forEach((row) => {
        if (!row || typeof row !== 'object') return;
        const k = String(row[keyField] ?? '').trim();
        if (!k) return;
        map.set(k, row);
    });
    return Array.from(map.values());
}

let _pantauUploadProgressController = null;

function reportUploadProgress(pct, label = null) {
    if (_pantauUploadProgressController && typeof _pantauUploadProgressController.update === 'function') {
        _pantauUploadProgressController.update(pct, label);
    }
}

async function finishUploadProgressVisual(doneLabel = 'Selesai tersimpan!') {
    if (_pantauUploadProgressController && typeof _pantauUploadProgressController.complete === 'function') {
        await _pantauUploadProgressController.complete(doneLabel);
    }
}

async function runWithUploadButtonLoading(btnId, asyncTask, loadingLabel = 'Menyimpan ke Supabase...') {
    const btn = btnId ? document.getElementById(btnId) : null;
    const prevDisabled = btn ? btn.disabled : false;
    const footerEl = btn ? (btn.closest('.border-t') || btn.parentElement) : null;
    const hiddenChildren = [];
    let progressWrap = null;
    let fillEl = null;
    let pctEl = null;
    let labelEl = null;

    let displayPct = 0;
    let targetPct = 0;
    let softCapPct = 4;
    let lastShownInt = -1;
    let hasRealProgress = false;
    let lastBatchStep = 8;
    let rafId = null;
    let lastTickTs = 0;
    let completedVisually = false;
    let isCompleting = false;
    let completeResolve = null;
    let succeeded = false;

    const renderBarFrame = (forceLabel = null) => {
        const pctInt = Math.max(0, Math.min(100, Math.round(displayPct)));
        if (fillEl) fillEl.style.width = `${displayPct.toFixed(2)}%`;
        if (pctEl && pctInt !== lastShownInt) {
            lastShownInt = pctInt;
            pctEl.textContent = `${pctInt}%`;
        }
        if (forceLabel && labelEl) labelEl.textContent = String(forceLabel);
    };

    const tickAnimation = (ts) => {
        if (!lastTickTs) lastTickTs = ts;
        const dtSec = Math.min(0.06, Math.max(0.004, (ts - lastTickTs) / 1000));
        lastTickTs = ts;

        if (isCompleting) {
            // Luncurkan mulus 1-per-1 sampai tepat 100%
            const remaining = 100 - displayPct;
            const speed = Math.max(45, remaining * 8.5);
            displayPct = Math.min(100, displayPct + speed * dtSec);
            renderBarFrame();
            if (displayPct >= 99.92) {
                displayPct = 100;
                renderBarFrame();
                rafId = null;
                if (completeResolve) {
                    const resolveFn = completeResolve;
                    completeResolve = null;
                    resolveFn();
                }
                return;
            }
            rafId = requestAnimationFrame(tickAnimation);
            return;
        }

        if (displayPct < targetPct) {
            // Kejar angka target riil dengan kecepatan terukur agar angka 1, 2, 3... terbaca berurutan
            const gap = targetPct - displayPct;
            const stepPerSec = Math.max(18, Math.min(72, gap * 3.8));
            displayPct = Math.min(targetPct, displayPct + stepPerSec * dtSec);
        } else {
            // Saat menunggu batch berikutnya di jaringan, rayapkan perlahan tanpa melebihi batas aman
            const cap = hasRealProgress ? softCapPct : 85;
            if (displayPct < cap) {
                const remain = cap - displayPct;
                const creepPerSec = hasRealProgress
                    ? Math.max(0.6, Math.min(3.5, remain * 0.45))
                    : Math.max(1.2, Math.min(14, remain * 0.25));
                displayPct = Math.min(cap, displayPct + creepPerSec * dtSec);
            }
        }

        renderBarFrame();
        rafId = requestAnimationFrame(tickAnimation);
    };

    const applyRealUpdate = (rawPct, nextLabel = null) => {
        const clamped = Math.max(0, Math.min(99, Math.round(Number(rawPct) || 0)));
        if (clamped > targetPct) {
            lastBatchStep = Math.max(2, clamped - targetPct);
            targetPct = clamped;
        }
        hasRealProgress = true;
        softCapPct = Math.min(97, targetPct + Math.min(8, Math.max(2, lastBatchStep * 0.65)));
        if (nextLabel && labelEl) labelEl.textContent = String(nextLabel);
    };

    if (btn) btn.disabled = true;

    if (footerEl) {
        Array.from(footerEl.children).forEach(child => {
            hiddenChildren.push({ el: child, prevDisplay: child.style.display });
            child.style.display = 'none';
        });

        progressWrap = document.createElement('div');
        progressWrap.className = 'pantau-upload-progress-wrap';
        progressWrap.innerHTML = `
            <div class="pantau-upload-progress-head">
                <span class="pantau-upload-progress-label"></span>
                <span class="pantau-upload-progress-pct">0%</span>
            </div>
            <div class="pantau-upload-progress-track">
                <div class="pantau-upload-progress-fill"></div>
            </div>
        `;
        labelEl = progressWrap.querySelector('.pantau-upload-progress-label');
        pctEl = progressWrap.querySelector('.pantau-upload-progress-pct');
        fillEl = progressWrap.querySelector('.pantau-upload-progress-fill');
        footerEl.appendChild(progressWrap);

        displayPct = 0;
        targetPct = 2;
        renderBarFrame(loadingLabel);
        if (typeof requestAnimationFrame === 'function') {
            rafId = requestAnimationFrame(tickAnimation);
        }
    }

    const prevController = _pantauUploadProgressController;
    _pantauUploadProgressController = {
        update: (pct, lbl) => applyRealUpdate(pct, lbl),
        complete: async (doneLabel = 'Selesai tersimpan!') => {
            if (completedVisually) return;
            completedVisually = true;
            isCompleting = true;
            targetPct = 100;
            if (doneLabel && labelEl) labelEl.textContent = String(doneLabel);

            if (typeof requestAnimationFrame === 'function' && progressWrap) {
                await new Promise(resolve => {
                    let done = false;
                    const finishNow = () => {
                        if (done) return;
                        done = true;
                        displayPct = 100;
                        renderBarFrame(doneLabel);
                        resolve();
                    };
                    completeResolve = finishNow;
                    if (!rafId) rafId = requestAnimationFrame(tickAnimation);
                    setTimeout(finishNow, 480);
                });
            } else {
                displayPct = 100;
                renderBarFrame(doneLabel);
            }
            await new Promise(resolve => setTimeout(resolve, 180));
        }
    };

    try {
        const res = await asyncTask();
        succeeded = true;
        if (!completedVisually && progressWrap && document.body.contains(progressWrap)) {
            await _pantauUploadProgressController.complete('Selesai tersimpan!');
        }
        return res;
    } finally {
        if (rafId && typeof cancelAnimationFrame === 'function') {
            cancelAnimationFrame(rafId);
            rafId = null;
        }
        completeResolve = null;
        _pantauUploadProgressController = prevController;
        if (progressWrap && progressWrap.parentNode) {
            progressWrap.parentNode.removeChild(progressWrap);
        }
        hiddenChildren.forEach(({ el, prevDisplay }) => {
            el.style.display = prevDisplay;
        });
        if (btn && !succeeded) {
            btn.disabled = prevDisabled;
        }
    }
}

async function pushRosterRowsToSupabase(rows = null) {
    if (!isSupabaseConfigured()) return null;
    let bulkMarked = false;
    try {
        const src = Array.isArray(rows) ? rows : (rows ? [rows] : (typeof rosterState !== 'undefined' ? rosterState : []));
        let payload = dedupSupabaseRowsByKey(
            src.map(r => mapRosterRowToSupabase(r, _pantauRosterLokasiSupported)).filter(x => x.nrp && x.nrp !== '-'),
            'nrp'
        );
        if (!payload.length) return [];
        if (payload.length > 5) {
            markLocalBulkWriteActive('roster_bulanan', true);
            bulkMarked = true;
        }
        // Chunk per 100 baris agar payload hemat & tidak timeout
        for (let i = 0; i < payload.length; i += 100) {
            const batch = payload.slice(i, i + 100);
            try {
                await supabaseUpsert('roster_bulanan', batch, 'nrp', { returnData: false });
            } catch (upsertErr) {
                const msg = String(upsertErr?.message || '');
                if (_pantauRosterLokasiSupported && (msg.includes('lokasi') || msg.includes('PGRST204') || msg.includes('42703'))) {
                    _pantauRosterLokasiSupported = false;
                    payload = dedupSupabaseRowsByKey(
                        src.map(r => mapRosterRowToSupabase(r, false)).filter(x => x.nrp && x.nrp !== '-'),
                        'nrp'
                    );
                    await supabaseUpsert('roster_bulanan', payload.slice(i, i + 100), 'nrp', { returnData: false });
                } else {
                    throw upsertErr;
                }
            }
            const doneCount = Math.min(payload.length, i + batch.length);
            reportUploadProgress(Math.round(5 + (doneCount / payload.length) * 90), `Menyimpan Roster (${doneCount}/${payload.length} personil)...`);
        }
        if (payload.length <= 20) {
            payload.forEach((row) => emitPantauRealtimeBroadcast('roster_bulanan', 'UPSERT', row));
        } else {
            emitPantauRealtimeBroadcast('roster_bulanan', 'REFRESH', { count: payload.length });
        }
        schedulePersistLocalCache();
        return true;
    } catch (err) {
        console.warn('Gagal menyinkronkan roster_bulanan ke Supabase:', err);
        return null;
    } finally {
        if (bulkMarked) markLocalBulkWriteActive('roster_bulanan', false, 12000);
    }
}

async function deleteRosterRowsFromSupabase(nrpList = []) {
    if (!isSupabaseConfigured() || !Array.isArray(nrpList) || !nrpList.length) return null;
    try {
        const cleanNrps = Array.from(new Set(nrpList.map(n => String(n || '').trim()).filter(n => n && n !== '-')));
        if (!cleanNrps.length) return null;
        for (let i = 0; i < cleanNrps.length; i += 50) {
            const chunk = cleanNrps.slice(i, i + 50);
            const inExpr = chunk.map(n => `"${n.replace(/"/g, '')}"`).join(',');
            await supabaseDelete('roster_bulanan', `nrp=in.(${encodeURIComponent(inExpr)})`);
        }
        if (cleanNrps.length <= 20) {
            cleanNrps.forEach((nrp) => emitPantauRealtimeBroadcast('roster_bulanan', 'DELETE', { nrp }));
        } else {
            emitPantauRealtimeBroadcast('roster_bulanan', 'REFRESH', { count: cleanNrps.length });
        }
        schedulePersistLocalCache();
        return true;
    } catch (err) {
        console.warn('Gagal menghapus baris roster_bulanan di Supabase:', err);
        return null;
    }
}

async function pushManpowerRowsToSupabase(rows = null) {
    if (!isSupabaseConfigured()) return null;
    let bulkMarked = false;
    try {
        const src = Array.isArray(rows) ? rows : (rows ? [rows] : (typeof manpowerState !== 'undefined' ? manpowerState : []));
        const payload = dedupSupabaseRowsByKey(
            src.map(mapManpowerRowToSupabase).filter(x => x.nrp),
            'nrp'
        );
        if (!payload.length) return [];
        if (payload.length > 5) {
            markLocalBulkWriteActive('manpower', true);
            bulkMarked = true;
        }
        const idByNrp = new Map();
        for (let i = 0; i < payload.length; i += 100) {
            const batch = payload.slice(i, i + 100);
            const saved = await supabaseUpsert('manpower', batch, 'nrp', { returnData: true, returnCols: 'id,nrp' });
            if (Array.isArray(saved)) {
                saved.forEach((r) => {
                    if (r && r.nrp && r.id) idByNrp.set(String(r.nrp).trim().toLowerCase(), Number(r.id));
                });
            }
            const doneCount = Math.min(payload.length, i + batch.length);
            reportUploadProgress(Math.round(5 + (doneCount / payload.length) * 90), `Menyimpan Manpower (${doneCount}/${payload.length} orang)...`);
        }
        if (idByNrp.size > 0 && typeof manpowerState !== 'undefined' && Array.isArray(manpowerState)) {
            manpowerState.forEach((mp) => {
                const dbId = idByNrp.get(String(mp.nrp || '').trim().toLowerCase());
                if (dbId) mp.id = dbId;
            });
        }
        if (payload.length <= 15) {
            payload.forEach((row) => emitPantauRealtimeBroadcast('manpower', 'UPSERT', row));
        } else {
            emitPantauRealtimeBroadcast('manpower', 'REFRESH', { count: payload.length });
        }
        schedulePersistLocalCache();
        return true;
    } catch (err) {
        console.warn('Gagal menyinkronkan manpower ke Supabase:', err);
        return null;
    } finally {
        if (bulkMarked) markLocalBulkWriteActive('manpower', false, 12000);
    }
}

async function deleteManpowerRowsFromSupabase(nrpList = []) {
    if (!isSupabaseConfigured()) return null;
    const cleanNrps = Array.from(new Set(
        (Array.isArray(nrpList) ? nrpList : [nrpList]).map(n => String(n || '').trim()).filter(Boolean)
    ));
    if (!cleanNrps.length) return true;
    try {
        for (let i = 0; i < cleanNrps.length; i += 50) {
            const chunk = cleanNrps.slice(i, i + 50);
            const inExpr = chunk.map(n => `"${n.replace(/"/g, '\\"')}"`).join(',');
            await supabaseDelete('manpower', `nrp=in.(${encodeURIComponent(inExpr)})`);
        }
        if (cleanNrps.length <= 15) {
            cleanNrps.forEach((nrp) => emitPantauRealtimeBroadcast('manpower', 'DELETE', { nrp }));
        } else {
            emitPantauRealtimeBroadcast('manpower', 'REFRESH', { count: cleanNrps.length });
        }
        schedulePersistLocalCache();
        return true;
    } catch (err) {
        console.warn('Gagal menghapus manpower di Supabase:', err);
        return null;
    }
}

async function patchManpowerMediaLinksToSupabase(nrp, mediaLinks) {
    if (!isSupabaseConfigured() || !nrp) return null;
    try {
        const cleanLinks = sanitizeMediaLinksMap(mediaLinks || {});
        await supabasePatch('manpower', `nrp=eq.${encodeURIComponent(String(nrp).trim())}`, {
            media_links: cleanLinks
        });
        emitPantauRealtimeBroadcast('manpower', 'PATCH_MEDIA', { nrp: String(nrp).trim(), media_links: cleanLinks });
        schedulePersistLocalCache();
        return true;
    } catch (err) {
        console.warn('Gagal menyinkronkan link dokumen manpower ke Supabase:', err);
        return null;
    }
}

function mapKomisioningRowToSupabase(u, includeHmTambahan = _pantauKomisioningHmTambahanSupported) {
    const cleanDate = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || '').trim()) ? String(v).trim() : null);
    const row = {
        no_unit: String(u.no_unit || '').trim().toUpperCase(),
        model_tipe: String(u.model_tipe || '').trim(),
        kategori_unit: String(u.kategori_unit || 'lifting').trim() || 'lifting',
        hm_rate: Number.isFinite(Number(u.hm_rate)) ? Number(u.hm_rate) : 10,
        rental_rate: Number.isFinite(Number(u.rental_rate)) ? Number(u.rental_rate) : 0,
        komisioning_bib: cleanDate(u.KOMISIONING_BIB),
        komisioning_tia: cleanDate(u.KOMISIONING_TIA),
        komisioning_tma: cleanDate(u.KOMISIONING_TMA),
        media_links: sanitizeMediaLinksMap(u.media_links || {})
    };
    if (includeHmTambahan) {
        row.hm_tambahan = (Number.isFinite(Number(u.hm_tambahan)) && Number(u.hm_tambahan) > 0)
            ? Number(Number(u.hm_tambahan).toFixed(2))
            : 0;
    }
    return row;
}

async function pushKomisioningRowsToSupabase(rows = null) {
    if (!isSupabaseConfigured()) return null;
    try {
        const src = Array.isArray(rows) ? rows : (rows ? [rows] : (typeof komisioningState !== 'undefined' ? komisioningState : []));
        let payload = dedupSupabaseRowsByKey(
            src.map(u => mapKomisioningRowToSupabase(u, _pantauKomisioningHmTambahanSupported)).filter(x => x.no_unit),
            'no_unit'
        );
        if (!payload.length) return [];
        try {
            for (let i = 0; i < payload.length; i += 100) {
                await supabaseUpsert('komisioning_unit', payload.slice(i, i + 100), 'no_unit', { returnData: false });
            }
        } catch (upErr) {
            const msg = String(upErr?.message || '');
            if (_pantauKomisioningHmTambahanSupported && (msg.includes('hm_tambahan') || msg.includes('PGRST204') || msg.includes('42703'))) {
                _pantauKomisioningHmTambahanSupported = false;
                payload = dedupSupabaseRowsByKey(
                    src.map(u => mapKomisioningRowToSupabase(u, false)).filter(x => x.no_unit),
                    'no_unit'
                );
                for (let i = 0; i < payload.length; i += 100) {
                    await supabaseUpsert('komisioning_unit', payload.slice(i, i + 100), 'no_unit', { returnData: false });
                }
            } else {
                throw upErr;
            }
        }
        if (payload.length <= 15) {
            payload.forEach((row) => emitPantauRealtimeBroadcast('komisioning_unit', 'UPSERT', row));
        } else {
            emitPantauRealtimeBroadcast('komisioning_unit', 'REFRESH', { count: payload.length });
        }
        schedulePersistLocalCache();
        return true;
    } catch (err) {
        console.warn('Gagal menyinkronkan komisioning_unit ke Supabase:', err);
        return null;
    }
}

async function deleteKomisioningFromSupabase(noUnit) {
    return deleteKomisioningRowsFromSupabase(noUnit ? [noUnit] : []);
}

async function deleteKomisioningRowsFromSupabase(noUnitList = []) {
    if (!isSupabaseConfigured()) return null;
    const cleanUnits = Array.from(new Set(
        (Array.isArray(noUnitList) ? noUnitList : [noUnitList])
            .map(u => String(u || '').trim().toUpperCase())
            .filter(Boolean)
    ));
    if (!cleanUnits.length) return true;
    try {
        for (let i = 0; i < cleanUnits.length; i += 50) {
            const chunk = cleanUnits.slice(i, i + 50);
            const inExpr = chunk.map(u => `"${u.replace(/"/g, '\\"')}"`).join(',');
            await supabaseDelete('komisioning_unit', `no_unit=in.(${encodeURIComponent(inExpr)})`);
        }
        if (cleanUnits.length <= 15) {
            cleanUnits.forEach((no_unit) => emitPantauRealtimeBroadcast('komisioning_unit', 'DELETE', { no_unit }));
        } else {
            emitPantauRealtimeBroadcast('komisioning_unit', 'REFRESH', { count: cleanUnits.length });
        }
        schedulePersistLocalCache();
        return true;
    } catch (err) {
        console.warn('Gagal menghapus komisioning_unit di Supabase:', err);
        return null;
    }
}

async function pushPunishmentRecordToSupabase(rec) {
    if (!isSupabaseConfigured() || !rec) return null;
    try {
        const row = mapPunishmentToSupabaseRow(rec);
        const existingDbId = (Number(rec.id) > 0 && Number(rec.id) < 1e12) ? Number(rec.id) : 0;
        let savedRow = null;
        if (existingDbId) {
            await supabasePatch('atr_punishment_history', `id=eq.${existingDbId}`, row);
            savedRow = { ...row, id: existingDbId };
        } else {
            const res = await supabaseUpsert('atr_punishment_history', row, '', { returnData: true });
            savedRow = (Array.isArray(res) && res[0]) ? res[0] : null;
        }
        if (savedRow) {
            markLocalRecentWrite('atr_punishment_history', savedRow.id);
            emitPantauRealtimeBroadcast('atr_punishment_history', existingDbId ? 'UPDATE' : 'INSERT', savedRow);
            schedulePersistLocalCache();
        }
        return savedRow;
    } catch (err) {
        console.warn('Gagal menyinkronkan punishment ke Supabase:', err);
        return null;
    }
}

async function deletePunishmentRecordFromSupabase(recordId) {
    if (!isSupabaseConfigured() || !recordId) return null;
    const numId = Number(recordId);
    if (!numId || numId >= 1e12) return null;
    try {
        await supabaseDelete('atr_punishment_history', `id=eq.${numId}`);
        markLocalRecentWrite('atr_punishment_history', numId);
        emitPantauRealtimeBroadcast('atr_punishment_history', 'DELETE', { id: numId });
        schedulePersistLocalCache();
        return true;
    } catch (err) {
        console.warn('Gagal menghapus punishment di Supabase:', err);
        return null;
    }
}

async function upsertBatchWithMpIdFkFallback(table, batch, onConflict = 'record_key', options = {}) {
    try {
        return await supabaseUpsert(table, batch, onConflict, options);
    } catch (err) {
        const msg = String(err?.message || '');
        // Jika mp_id lokal belum cocok dengan foreign key manpower(id), ulangi batch dengan mp_id = null
        if (msg.includes('23503') || msg.toLowerCase().includes('foreign key')) {
            const safeBatch = batch.map((row) => ({ ...row, mp_id: null }));
            return await supabaseUpsert(table, safeBatch, onConflict, options);
        }
        throw err;
    }
}

async function pushAbsensiRecordsToSupabase(entries = null) {
    if (!isSupabaseConfigured()) return null;
    const sourceList = Array.isArray(entries)
        ? entries
        : Object.entries(typeof absensiRecordsState !== 'undefined' ? absensiRecordsState : {}).map(([k, v]) => ({ recordKey: k, ...v }));
    const payload = dedupSupabaseRowsByKey(
        sourceList
            .map((rec) => {
                const mpNum = Number(rec.mpId ?? rec.mp_id);
                const dateStr = String(rec.date || rec.tanggal || '').trim();
                const rKey = String(rec.recordKey || rec.record_key || (mpNum && dateStr ? `${mpNum}::${dateStr}` : '')).trim();
                if (!rKey || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
                return {
                    record_key: rKey,
                    mp_id: (mpNum > 0 && mpNum < 1e12) ? mpNum : null,
                    nrp: String(rec.nrp || '').trim(),
                    tanggal: dateStr,
                    code: String(rec.code || '-'),
                    shift: String(rec.shift || '-'),
                    cekin: String(rec.cekin || ''),
                    status: String(rec.status || '-'),
                    note: String(rec.note || '')
                };
            })
            .filter(Boolean),
        'record_key'
    );
    if (!payload.length) return [];

    try {
        for (let i = 0; i < payload.length; i += 100) {
            const batch = payload.slice(i, i + 100);
            await upsertBatchWithMpIdFkFallback('absensi_harian', batch, 'record_key', {
                returnData: false,
                keepalive: payload.length <= 20
            });
        }
        if (payload.length <= 15) {
            payload.forEach((row) => emitPantauRealtimeBroadcast('absensi_harian', 'UPSERT', row));
        } else {
            emitPantauRealtimeBroadcast('absensi_harian', 'REFRESH', { count: payload.length });
        }
        schedulePersistLocalCache();
        return true;
    } catch (err) {
        console.warn('Gagal menyinkronkan data absensi ke Supabase:', err);
        return null;
    }
}

async function deleteAbsensiRecordsFromSupabase(recordKeys = []) {
    if (!isSupabaseConfigured()) return null;
    const cleanKeys = Array.from(new Set(
        (Array.isArray(recordKeys) ? recordKeys : [recordKeys])
            .map(k => String(k || '').trim())
            .filter(Boolean)
    ));
    if (!cleanKeys.length) return true;
    try {
        for (let i = 0; i < cleanKeys.length; i += 50) {
            const chunk = cleanKeys.slice(i, i + 50);
            const inExpr = chunk.map(k => `"${k.replace(/"/g, '\\"')}"`).join(',');
            await supabaseDelete('absensi_harian', `record_key=in.(${encodeURIComponent(inExpr)})`);
        }
        if (cleanKeys.length <= 15) {
            cleanKeys.forEach((k) => emitPantauRealtimeBroadcast('absensi_harian', 'DELETE', { record_key: k }));
        } else {
            emitPantauRealtimeBroadcast('absensi_harian', 'REFRESH', { count: cleanKeys.length });
        }
        schedulePersistLocalCache();
        return true;
    } catch (err) {
        console.warn('Gagal menghapus data absensi di Supabase:', err);
        return null;
    }
}

/* =====================================================================
 * 3A1. PUSH & DELETE ATR WEEKLY/MONTHLY, HM/UA DAILY/WEEKLY/MTD, & OPERASIONAL SE
 * ===================================================================== */

async function pushAtrWeeklyToSupabase(entries = null) {
    if (!isSupabaseConfigured()) return null;
    const sourceList = Array.isArray(entries)
        ? entries
        : Object.entries(typeof atrWeeklyState !== 'undefined' ? atrWeeklyState : {}).map(([k, v]) => ({ recordKey: k, ...v }));
    const payload = dedupSupabaseRowsByKey(
        sourceList.map((rec) => {
            const rKey = String(rec.recordKey || rec.record_key || '').trim();
            const parts = rKey.split('::');
            const mpNum = Number(rec.mpId ?? rec.mp_id ?? parts[0]);
            const weekKey = String(rec.weekKey || rec.week_key || parts[1] || '').trim();
            if (!rKey || !weekKey) return null;
            const mpObj = (typeof manpowerState !== 'undefined' && Array.isArray(manpowerState))
                ? manpowerState.find(m => Number(m.id) === mpNum)
                : null;
            return {
                record_key: rKey,
                mp_id: (mpNum > 0 && mpNum < 1e12) ? mpNum : null,
                nrp: String(rec.nrp || mpObj?.nrp || '').trim(),
                week_key: weekKey,
                periode: String(rec.periode || weekKey),
                atr: Number.isFinite(Number(rec.atr)) ? Number(rec.atr) : 100,
                nc: parseInt(rec.nc ?? 0, 10) || 0,
                s: parseInt(rec.s ?? 0, 10) || 0,
                i: parseInt(rec.i ?? 0, 10) || 0,
                a: parseInt(rec.a ?? 0, 10) || 0
            };
        }).filter(Boolean),
        'record_key'
    );
    if (!payload.length) return [];
    try {
        for (let i = 0; i < payload.length; i += 100) {
            await upsertBatchWithMpIdFkFallback('atr_weekly', payload.slice(i, i + 100), 'record_key', { returnData: false });
        }
        emitPantauRealtimeBroadcast('atr_weekly', 'REFRESH', { count: payload.length });
        schedulePersistLocalCache();
        return true;
    } catch (err) {
        console.warn('Gagal menyinkronkan atr_weekly ke Supabase:', err);
        return null;
    }
}

async function deleteAtrWeeklyFromSupabase(recordKeys = []) {
    if (!isSupabaseConfigured()) return null;
    const cleanKeys = Array.from(new Set((Array.isArray(recordKeys) ? recordKeys : [recordKeys]).map(k => String(k || '').trim()).filter(Boolean)));
    if (!cleanKeys.length) return true;
    try {
        for (let i = 0; i < cleanKeys.length; i += 50) {
            const inExpr = cleanKeys.slice(i, i + 50).map(k => `"${k.replace(/"/g, '\\"')}"`).join(',');
            await supabaseDelete('atr_weekly', `record_key=in.(${encodeURIComponent(inExpr)})`);
        }
        emitPantauRealtimeBroadcast('atr_weekly', 'REFRESH', { count: cleanKeys.length });
        schedulePersistLocalCache();
        return true;
    } catch (err) {
        console.warn('Gagal menghapus atr_weekly di Supabase:', err);
        return null;
    }
}

async function pushAtrMonthlyToSupabase(entries = null) {
    if (!isSupabaseConfigured()) return null;
    const sourceList = Array.isArray(entries)
        ? entries
        : Object.entries(typeof atrMonthlyState !== 'undefined' ? atrMonthlyState : {}).map(([k, v]) => ({ recordKey: k, ...v }));
    const payload = dedupSupabaseRowsByKey(
        sourceList.map((rec) => {
            const rKey = String(rec.recordKey || rec.record_key || '').trim();
            const parts = rKey.split('::');
            const mpNum = Number(rec.mpId ?? rec.mp_id ?? parts[0]);
            const ymParts = String(parts[1] || '').split('-');
            const yr = parseInt(rec.year ?? ymParts[0], 10);
            const mIdx = parseInt(rec.monthIdx ?? rec.month_idx ?? ymParts[1], 10);
            if (!rKey || isNaN(yr) || isNaN(mIdx) || mIdx < 0 || mIdx > 11) return null;
            const mpObj = (typeof manpowerState !== 'undefined' && Array.isArray(manpowerState))
                ? manpowerState.find(m => Number(m.id) === mpNum)
                : null;
            return {
                record_key: rKey,
                mp_id: (mpNum > 0 && mpNum < 1e12) ? mpNum : null,
                nrp: String(rec.nrp || mpObj?.nrp || '').trim(),
                year: yr,
                month_idx: mIdx,
                atr: Number.isFinite(Number(rec.atr)) ? Number(rec.atr) : 100,
                nc: parseInt(rec.nc ?? 0, 10) || 0,
                s: parseInt(rec.s ?? 0, 10) || 0,
                i: parseInt(rec.i ?? 0, 10) || 0,
                a: parseInt(rec.a ?? 0, 10) || 0
            };
        }).filter(Boolean),
        'record_key'
    );
    if (!payload.length) return [];
    try {
        for (let i = 0; i < payload.length; i += 100) {
            await upsertBatchWithMpIdFkFallback('atr_monthly', payload.slice(i, i + 100), 'record_key', { returnData: false });
        }
        emitPantauRealtimeBroadcast('atr_monthly', 'REFRESH', { count: payload.length });
        schedulePersistLocalCache();
        return true;
    } catch (err) {
        console.warn('Gagal menyinkronkan atr_monthly ke Supabase:', err);
        return null;
    }
}

async function deleteAtrMonthlyFromSupabase(recordKeys = []) {
    if (!isSupabaseConfigured()) return null;
    const cleanKeys = Array.from(new Set((Array.isArray(recordKeys) ? recordKeys : [recordKeys]).map(k => String(k || '').trim()).filter(Boolean)));
    if (!cleanKeys.length) return true;
    try {
        for (let i = 0; i < cleanKeys.length; i += 50) {
            const inExpr = cleanKeys.slice(i, i + 50).map(k => `"${k.replace(/"/g, '\\"')}"`).join(',');
            await supabaseDelete('atr_monthly', `record_key=in.(${encodeURIComponent(inExpr)})`);
        }
        emitPantauRealtimeBroadcast('atr_monthly', 'REFRESH', { count: cleanKeys.length });
        schedulePersistLocalCache();
        return true;
    } catch (err) {
        console.warn('Gagal menghapus atr_monthly di Supabase:', err);
        return null;
    }
}

async function pushHmUaDailyToSupabase(entries = null) {
    if (!isSupabaseConfigured()) return null;
    const rawList = Array.isArray(entries)
        ? entries
        : Object.entries(typeof hmUaRecordsState !== 'undefined' ? hmUaRecordsState : {}).map(([k, v]) => ({ recordKey: k, ...v }));
    const sourceList = rawList.map((entry) => {
        if (Array.isArray(entry) && entry.length >= 2 && entry[1] && typeof entry[1] === 'object') {
            return { recordKey: entry[0], ...entry[1] };
        }
        return entry;
    }).filter(Boolean);
    const toNumOrNull = (v) => (v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v)) ? Number(v) : null);
    const buildPayload = (includeStatusNote) => dedupSupabaseRowsByKey(
        sourceList.map((rec) => {
            const rKey = String(rec.recordKey || rec.record_key || '').trim();
            const parts = rKey.split('::');
            const unitKey = String(rec.unitKey || rec.unit_key || parts[0] || '').trim();
            const dateStr = String(rec.date || rec.tanggal || parts[1] || '').trim();
            const shift = String(rec.shift || parts[2] || 'D').trim() || 'D';
            const unit = String(rec.unit || unitKey).trim();
            if (!rKey || !unitKey || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
            const row = {
                record_key: rKey,
                unit_key: unitKey,
                unit,
                tanggal: dateStr,
                shift,
                nrp: String(rec.nrp || '').trim(),
                hm_start: toNumOrNull(rec.hm_start),
                hm_stop: toNumOrNull(rec.hm_stop),
                hm_diff: toNumOrNull(rec.hm_diff),
                hm_aktual: toNumOrNull(rec.hm_aktual)
            };
            if (includeStatusNote) {
                row.status_note = String(rec.status_note || '').trim().toUpperCase();
            }
            return row;
        }).filter(Boolean),
        'record_key'
    );
    let payload = buildPayload(_pantauHmUaDailyStatusNoteSupported);
    if (!payload.length) return [];
    let bulkMarked = false;
    try {
        if (payload.length > 5) {
            markLocalBulkWriteActive('hm_ua_daily', true);
            bulkMarked = true;
        }
        const pushBatches = async (rowsPayload) => {
            for (let i = 0; i < rowsPayload.length; i += 100) {
                const batch = rowsPayload.slice(i, i + 100);
                await supabaseUpsert('hm_ua_daily', batch, 'record_key', { returnData: false });
                const doneCount = Math.min(rowsPayload.length, i + batch.length);
                reportUploadProgress(Math.round(5 + (doneCount / rowsPayload.length) * 90), `Menyimpan HM/UA (${doneCount}/${rowsPayload.length} data)...`);
            }
        };
        try {
            await pushBatches(payload);
        } catch (err) {
            const msg = String(err?.message || '');
            if (_pantauHmUaDailyStatusNoteSupported && (msg.includes('status_note') || msg.includes('42703') || msg.includes('PGRST204') || msg.includes('(400)'))) {
                _pantauHmUaDailyStatusNoteSupported = false;
                payload = buildPayload(false);
                await pushBatches(payload);
            } else {
                throw err;
            }
        }
        emitPantauRealtimeBroadcast('hm_ua_daily', 'REFRESH', { count: payload.length });
        schedulePersistLocalCache();
        return true;
    } catch (err) {
        console.warn('Gagal menyinkronkan hm_ua_daily ke Supabase:', err);
        return null;
    } finally {
        if (bulkMarked) markLocalBulkWriteActive('hm_ua_daily', false, 12000);
    }
}

async function deleteHmUaDailyFromSupabase(recordKeys = []) {
    if (!isSupabaseConfigured()) return null;
    const cleanKeys = Array.from(new Set((Array.isArray(recordKeys) ? recordKeys : [recordKeys]).map(k => String(k || '').trim()).filter(Boolean)));
    if (!cleanKeys.length) return true;
    try {
        for (let i = 0; i < cleanKeys.length; i += 50) {
            const inExpr = cleanKeys.slice(i, i + 50).map(k => `"${k.replace(/"/g, '\\"')}"`).join(',');
            await supabaseDelete('hm_ua_daily', `record_key=in.(${encodeURIComponent(inExpr)})`);
        }
        emitPantauRealtimeBroadcast('hm_ua_daily', 'REFRESH', { count: cleanKeys.length });
        schedulePersistLocalCache();
        return true;
    } catch (err) {
        console.warn('Gagal menghapus hm_ua_daily di Supabase:', err);
        return null;
    }
}

let _pantauUaWeeklyShiftColsSupported = true;

async function pushUaWeeklyUploadToSupabase(entries = null) {
    if (!isSupabaseConfigured()) return null;
    const sourceList = Array.isArray(entries)
        ? entries
        : Object.entries(typeof uaWeeklyUploadState !== 'undefined' ? uaWeeklyUploadState : {}).map(([k, v]) => ({ recordKey: k, ...v }));
    const buildPayload = (includeShiftCols) => dedupSupabaseRowsByKey(
        sourceList.map((rec) => {
            const rKey = String(rec.recordKey || rec.record_key || '').trim();
            const parts = rKey.split('::');
            const unitKey = String(rec.unitKey || rec.unit_key || parts[0] || '').trim();
            const weekKey = String(rec.weekKey || rec.week_key || parts[1] || '').trim();
            if (!rKey || !unitKey || !weekKey) return null;
            const row = {
                record_key: rKey,
                unit_key: unitKey,
                unit: String(rec.unit || unitKey).trim(),
                week_key: weekKey,
                total: Number.isFinite(Number(rec.total)) ? Number(rec.total) : 0,
                shift_count: parseInt(rec.count ?? rec.shift_count ?? 1, 10) || 1
            };
            if (includeShiftCols) {
                if (rec.day_hm !== undefined && rec.day_hm !== null && Number.isFinite(Number(rec.day_hm))) {
                    row.day_hm = Number(rec.day_hm);
                }
                if (rec.night_hm !== undefined && rec.night_hm !== null && Number.isFinite(Number(rec.night_hm))) {
                    row.night_hm = Number(rec.night_hm);
                }
            }
            return row;
        }).filter(Boolean),
        'record_key'
    );

    const payload = buildPayload(_pantauUaWeeklyShiftColsSupported);
    if (!payload.length) return [];
    try {
        for (let i = 0; i < payload.length; i += 100) {
            await supabaseUpsert('ua_weekly_upload', payload.slice(i, i + 100), 'record_key', { returnData: false });
        }
        emitPantauRealtimeBroadcast('ua_weekly_upload', 'REFRESH', { count: payload.length });
        schedulePersistLocalCache();
        return true;
    } catch (err) {
        const msg = String(err?.message || '');
        if (_pantauUaWeeklyShiftColsSupported && (msg.includes('day_hm') || msg.includes('night_hm') || msg.includes('42703') || msg.includes('PGRST204') || msg.includes('(400)'))) {
            _pantauUaWeeklyShiftColsSupported = false;
            try {
                const fbPayload = buildPayload(false);
                for (let i = 0; i < fbPayload.length; i += 100) {
                    await supabaseUpsert('ua_weekly_upload', fbPayload.slice(i, i + 100), 'record_key', { returnData: false });
                }
                emitPantauRealtimeBroadcast('ua_weekly_upload', 'REFRESH', { count: fbPayload.length });
                schedulePersistLocalCache();
                return true;
            } catch (err2) {
                console.warn('Gagal menyinkronkan ua_weekly_upload (fallback) ke Supabase:', err2);
                return null;
            }
        }
        console.warn('Gagal menyinkronkan ua_weekly_upload ke Supabase:', err);
        return null;
    }
}

async function deleteUaWeeklyUploadFromSupabase(recordKeys = []) {
    if (!isSupabaseConfigured()) return null;
    const cleanKeys = Array.from(new Set((Array.isArray(recordKeys) ? recordKeys : [recordKeys]).map(k => String(k || '').trim()).filter(Boolean)));
    if (!cleanKeys.length) return true;
    try {
        for (let i = 0; i < cleanKeys.length; i += 50) {
            const inExpr = cleanKeys.slice(i, i + 50).map(k => `"${k.replace(/"/g, '\\"')}"`).join(',');
            await supabaseDelete('ua_weekly_upload', `record_key=in.(${encodeURIComponent(inExpr)})`);
        }
        emitPantauRealtimeBroadcast('ua_weekly_upload', 'REFRESH', { count: cleanKeys.length });
        schedulePersistLocalCache();
        return true;
    } catch (err) {
        console.warn('Gagal menghapus ua_weekly_upload di Supabase:', err);
        return null;
    }
}

async function pushUaMtdUploadToSupabase(entries = null) {
    if (!isSupabaseConfigured()) return null;
    const sourceList = Array.isArray(entries)
        ? entries
        : Object.entries(typeof uaMtdUploadState !== 'undefined' ? uaMtdUploadState : {}).map(([k, v]) => ({ recordKey: k, ...v }));
    const payload = dedupSupabaseRowsByKey(
        sourceList.map((rec) => {
            const rKey = String(rec.recordKey || rec.record_key || '').trim();
            const parts = rKey.split('::');
            const unitKey = String(rec.unitKey || rec.unit_key || parts[0] || '').trim();
            const ymParts = String(parts[1] || '').split('-');
            const yr = parseInt(rec.year ?? ymParts[0], 10);
            const mIdx = parseInt(rec.monthIdx ?? rec.month_idx ?? ymParts[1], 10);
            if (!rKey || !unitKey || isNaN(yr) || isNaN(mIdx) || mIdx < 0 || mIdx > 11) return null;
            return {
                record_key: rKey,
                unit_key: unitKey,
                unit: String(rec.unit || unitKey).trim(),
                year: yr,
                month_idx: mIdx,
                total: Number.isFinite(Number(rec.total)) ? Number(rec.total) : 0,
                days: parseInt(rec.days ?? 1, 10) || 0,
                shifts: parseInt(rec.shifts ?? 1, 10) || 0
            };
        }).filter(Boolean),
        'record_key'
    );
    if (!payload.length) return [];
    try {
        for (let i = 0; i < payload.length; i += 100) {
            await supabaseUpsert('ua_mtd_upload', payload.slice(i, i + 100), 'record_key', { returnData: false });
        }
        emitPantauRealtimeBroadcast('ua_mtd_upload', 'REFRESH', { count: payload.length });
        schedulePersistLocalCache();
        return true;
    } catch (err) {
        console.warn('Gagal menyinkronkan ua_mtd_upload ke Supabase:', err);
        return null;
    }
}

async function deleteUaMtdUploadFromSupabase(recordKeys = []) {
    if (!isSupabaseConfigured()) return null;
    const cleanKeys = Array.from(new Set((Array.isArray(recordKeys) ? recordKeys : [recordKeys]).map(k => String(k || '').trim()).filter(Boolean)));
    if (!cleanKeys.length) return true;
    try {
        for (let i = 0; i < cleanKeys.length; i += 50) {
            const inExpr = cleanKeys.slice(i, i + 50).map(k => `"${k.replace(/"/g, '\\"')}"`).join(',');
            await supabaseDelete('ua_mtd_upload', `record_key=in.(${encodeURIComponent(inExpr)})`);
        }
        emitPantauRealtimeBroadcast('ua_mtd_upload', 'REFRESH', { count: cleanKeys.length });
        schedulePersistLocalCache();
        return true;
    } catch (err) {
        console.warn('Gagal menghapus ua_mtd_upload di Supabase:', err);
        return null;
    }
}

function buildOpsLtWtSupabaseRow(r, fallbackIdx = 0) {
    const rawDedup = String(
        r.dedupKey ||
        (typeof getOpsLtWtDedupKey === 'function' ? getOpsLtWtDedupKey(r) : '') ||
        `${r.noId || fallbackIdx}|${r.tglAction || ''}|${r.noUnit || ''}|${r.jenisJob || ''}`
    ).trim();
    return {
        dedup_key: rawDedup,
        no_id: String(r.noId || ''),
        timestamp_raw: String(r.timestamp || ''),
        jenis_job: String(r.jenisJob || ''),
        plan: String(r.plan || ''),
        waktu: String(r.waktu || ''),
        shift: String(r.shift || ''),
        type_unit: String(r.typeUnit || ''),
        no_unit: String(r.noUnit || ''),
        cluster: String(r.cluster || ''),
        lokasi: String(r.lokasi || ''),
        hm_start: String(r.hmStart || ''),
        hm_end: String(r.hmEnd || ''),
        tgl_action: String(r.tglAction || ''),
        start_time: String(r.start || ''),
        end_time: String(r.end || ''),
        durasi: String(r.durasi || ''),
        status: String(r.status || ''),
        temuan_kendala: String(r.temuanKendala || ''),
        armada: String(r.armada || ''),
        opt: String(r.opt || ''),
        mp_1: String(r.mp1 || ''),
        mp_2: String(r.mp2 || ''),
        source_sheet: String(r.sourceSheet || '')
    };
}

async function pushOpsLtWtRowsToSupabase(rows = null, { replaceAll = false } = {}) {
    if (!isSupabaseConfigured()) return null;
    let bulkMarked = false;
    try {
        const src = Array.isArray(rows) ? rows : (typeof opsLtWtState !== 'undefined' ? opsLtWtState : []);
        const usedKeys = new Set();
        const mappedList = [];
        src.forEach((r, idx) => {
            if (!r) return;
            const row = buildOpsLtWtSupabaseRow(r, idx);
            if (!row.dedup_key) return;
            // Hanya tambahkan akhiran unik bila baris tidak memiliki No ID agar event dengan No ID sama tidak terduplikasi
            const hasNoId = Boolean(String(r.noId || '').trim() && String(r.noId || '').trim() !== '-');
            if (replaceAll && !hasNoId && usedKeys.has(row.dedup_key)) {
                let seq = 2;
                let candidate = `${row.dedup_key}#${seq}`;
                while (usedKeys.has(candidate)) {
                    seq++;
                    candidate = `${row.dedup_key}#${seq}`;
                }
                row.dedup_key = candidate;
            }
            usedKeys.add(row.dedup_key);
            r.dedupKey = row.dedup_key;
            mappedList.push(row);
        });
        const payload = dedupSupabaseRowsByKey(mappedList, 'dedup_key');

        if (replaceAll || payload.length > 5) {
            markLocalBulkWriteActive('operasional_lt_wt', true);
            bulkMarked = true;
        }
        if (replaceAll) {
            reportUploadProgress(2, 'Menyiapkan database LT/WT...');
            await supabaseDelete('operasional_lt_wt', 'id=gt.0');
        }
        if (!payload.length) {
            emitPantauRealtimeBroadcast('operasional_lt_wt', 'REFRESH', { count: 0 });
            return true;
        }

        reportUploadProgress(5, `Menyimpan LT/WT (0/${payload.length} data)...`);
        const idByDedup = new Map();
        for (let i = 0; i < payload.length; i += 200) {
            const batch = payload.slice(i, i + 200);
            const saved = await supabaseUpsert('operasional_lt_wt', batch, 'dedup_key', { returnData: true, returnCols: 'id,dedup_key' });
            if (Array.isArray(saved)) {
                saved.forEach((s) => {
                    if (s && s.dedup_key && s.id) idByDedup.set(String(s.dedup_key), Number(s.id));
                });
            }
            const doneCount = Math.min(payload.length, i + batch.length);
            reportUploadProgress(Math.round(5 + (doneCount / payload.length) * 90), `Menyimpan LT/WT (${doneCount}/${payload.length} data)...`);
        }
        if (idByDedup.size > 0 && typeof opsLtWtState !== 'undefined' && Array.isArray(opsLtWtState)) {
            opsLtWtState.forEach((item) => {
                const k = String(item.dedupKey || (typeof getOpsLtWtDedupKey === 'function' ? getOpsLtWtDedupKey(item) : ''));
                const dbId = idByDedup.get(k);
                if (dbId) {
                    item.id = `sb-lt-${dbId}`;
                    item.dedupKey = k;
                }
            });
            if (typeof persistOpsLtWtState === 'function') persistOpsLtWtState();
        }
        _pantauSyncedGroups.add('operasional');
        updateTableWatermark('operasional_lt_wt', new Date().toISOString());
        emitPantauRealtimeBroadcast('operasional_lt_wt', 'REFRESH', { count: payload.length });
        schedulePersistLocalCache();
        return true;
    } catch (err) {
        console.error('Gagal menyinkronkan operasional_lt_wt ke Supabase:', err);
        return null;
    } finally {
        if (bulkMarked) markLocalBulkWriteActive('operasional_lt_wt', false, 12000);
    }
}

async function deleteOpsLtWtFromSupabase(removedRows = []) {
    if (!isSupabaseConfigured()) return null;
    const list = Array.isArray(removedRows) ? removedRows : [removedRows];
    const numIds = [];
    const dedupKeys = [];
    list.forEach((item) => {
        if (!item) return;
        const idStr = typeof item === 'string' ? item : String(item.id || '');
        const m = idStr.match(/^sb-lt-(\d+)$/);
        if (m) numIds.push(Number(m[1]));
        else if (typeof item === 'object') {
            const dk = String(item.dedupKey || (typeof getOpsLtWtDedupKey === 'function' ? getOpsLtWtDedupKey(item) : '')).trim();
            if (dk) dedupKeys.push(dk);
        }
    });
    try {
        for (let i = 0; i < numIds.length; i += 50) {
            await supabaseDelete('operasional_lt_wt', `id=in.(${numIds.slice(i, i + 50).join(',')})`);
        }
        for (let i = 0; i < dedupKeys.length; i += 40) {
            const inExpr = dedupKeys.slice(i, i + 40).map(k => `"${k.replace(/"/g, '\\"')}"`).join(',');
            await supabaseDelete('operasional_lt_wt', `dedup_key=in.(${encodeURIComponent(inExpr)})`);
        }
        emitPantauRealtimeBroadcast('operasional_lt_wt', 'REFRESH', { count: numIds.length + dedupKeys.length });
        schedulePersistLocalCache();
        return true;
    } catch (err) {
        console.warn('Gagal menghapus operasional_lt_wt di Supabase:', err);
        return null;
    }
}

function buildOpsLiftingSupabaseRow(r, fallbackIdx = 0) {
    const rawDedup = String(
        r.dedupKey ||
        (typeof getOpsLiftingDedupKey === 'function' ? getOpsLiftingDedupKey(r) : '') ||
        `${r.noWo || fallbackIdx}|${r.tglPelaksanaan || ''}|${r.unit || ''}`
    ).trim();
    return {
        dedup_key: rawDedup,
        no_wo: String(r.noWo || ''),
        timestamp_raw: String(r.timestamp || ''),
        kategori: String(r.kategori || ''),
        nrp_pemohon: String(r.nrpPemohon || ''),
        nama_pemohon: String(r.namaPemohon || ''),
        perusahaan: String(r.perusahaan || ''),
        departemen: String(r.departemen || ''),
        section: String(r.section || ''),
        no_wa: String(r.noWa || ''),
        tgl_pelaksanaan: String(r.tglPelaksanaan || ''),
        jam_pelaksanaan: String(r.jamPelaksanaan || ''),
        shift: String(r.shift || ''),
        durasi_request: String(r.durasiRequest || ''),
        lokasi_asal: String(r.lokasiAsal || ''),
        lokasi_tujuan: String(r.lokasiTujuan || ''),
        deskripsi: String(r.deskripsi || ''),
        status: String(r.status || ''),
        gl: String(r.gl || ''),
        unit: String(r.unit || ''),
        operator: String(r.operator || ''),
        rigger_1: String(r.rigger1 || ''),
        rigger_2: String(r.rigger2 || ''),
        jam_start_aktual: String(r.jamStartAktual || ''),
        jam_end_aktual: String(r.jamEndAktual || ''),
        durasi_aktual: String(r.durasiAktual || ''),
        final_inspeksi: String(r.finalInspeksi || ''),
        kendala_lapangan: String(r.kendalaLapangan || '')
    };
}

async function pushOpsLiftingRowsToSupabase(rows = null, { replaceAll = false } = {}) {
    if (!isSupabaseConfigured()) return null;
    let bulkMarked = false;
    try {
        const src = Array.isArray(rows) ? rows : (typeof opsLiftingState !== 'undefined' ? opsLiftingState : []);
        const usedKeys = new Set();
        const mappedList = [];
        src.forEach((r, idx) => {
            if (!r) return;
            const row = buildOpsLiftingSupabaseRow(r, idx);
            if (!row.dedup_key) return;
            if (replaceAll && usedKeys.has(row.dedup_key)) {
                let seq = 2;
                let candidate = `${row.dedup_key}#${seq}`;
                while (usedKeys.has(candidate)) {
                    seq++;
                    candidate = `${row.dedup_key}#${seq}`;
                }
                row.dedup_key = candidate;
            }
            usedKeys.add(row.dedup_key);
            r.dedupKey = row.dedup_key;
            mappedList.push(row);
        });
        const payload = dedupSupabaseRowsByKey(mappedList, 'dedup_key');

        if (replaceAll || payload.length > 5) {
            markLocalBulkWriteActive('operasional_lifting', true);
            bulkMarked = true;
        }
        if (replaceAll) {
            await supabaseDelete('operasional_lifting', 'id=gt.0');
        }
        if (!payload.length) {
            emitPantauRealtimeBroadcast('operasional_lifting', 'REFRESH', { count: 0 });
            return true;
        }

        reportUploadProgress(5, `Menyimpan Lifting (0/${payload.length} data)...`);
        const idByDedup = new Map();
        for (let i = 0; i < payload.length; i += 200) {
            const batch = payload.slice(i, i + 200);
            const saved = await supabaseUpsert('operasional_lifting', batch, 'dedup_key', { returnData: true, returnCols: 'id,dedup_key' });
            if (Array.isArray(saved)) {
                saved.forEach((s) => {
                    if (s && s.dedup_key && s.id) idByDedup.set(String(s.dedup_key), Number(s.id));
                });
            }
            const doneCount = Math.min(payload.length, i + batch.length);
            reportUploadProgress(Math.round(5 + (doneCount / payload.length) * 90), `Menyimpan Lifting (${doneCount}/${payload.length} data)...`);
        }
        if (idByDedup.size > 0 && typeof opsLiftingState !== 'undefined' && Array.isArray(opsLiftingState)) {
            opsLiftingState.forEach((item) => {
                const k = String(item.dedupKey || (typeof getOpsLiftingDedupKey === 'function' ? getOpsLiftingDedupKey(item) : ''));
                const dbId = idByDedup.get(k);
                if (dbId) {
                    item.id = `sb-lf-${dbId}`;
                    item.dedupKey = k;
                }
            });
            if (typeof persistOpsLiftingState === 'function') persistOpsLiftingState();
        }
        _pantauSyncedGroups.add('operasional');
        updateTableWatermark('operasional_lifting', new Date().toISOString());
        emitPantauRealtimeBroadcast('operasional_lifting', 'REFRESH', { count: payload.length });
        schedulePersistLocalCache();
        return true;
    } catch (err) {
        console.error('Gagal menyinkronkan operasional_lifting ke Supabase:', err);
        return null;
    } finally {
        if (bulkMarked) markLocalBulkWriteActive('operasional_lifting', false, 12000);
    }
}

async function deleteOpsLiftingFromSupabase(removedRows = []) {
    if (!isSupabaseConfigured()) return null;
    const list = Array.isArray(removedRows) ? removedRows : [removedRows];
    const numIds = [];
    const dedupKeys = [];
    list.forEach((item) => {
        if (!item) return;
        const idStr = typeof item === 'string' ? item : String(item.id || '');
        const m = idStr.match(/^sb-lf-(\d+)$/);
        if (m) numIds.push(Number(m[1]));
        else if (typeof item === 'object') {
            const dk = String(item.dedupKey || (typeof getOpsLiftingDedupKey === 'function' ? getOpsLiftingDedupKey(item) : '')).trim();
            if (dk) dedupKeys.push(dk);
        }
    });
    try {
        for (let i = 0; i < numIds.length; i += 50) {
            await supabaseDelete('operasional_lifting', `id=in.(${numIds.slice(i, i + 50).join(',')})`);
        }
        for (let i = 0; i < dedupKeys.length; i += 40) {
            const inExpr = dedupKeys.slice(i, i + 40).map(k => `"${k.replace(/"/g, '\\"')}"`).join(',');
            await supabaseDelete('operasional_lifting', `dedup_key=in.(${encodeURIComponent(inExpr)})`);
        }
        emitPantauRealtimeBroadcast('operasional_lifting', 'REFRESH', { count: numIds.length + dedupKeys.length });
        schedulePersistLocalCache();
        return true;
    } catch (err) {
        console.warn('Gagal menghapus operasional_lifting di Supabase:', err);
        return null;
    }
}

/* =====================================================================
 * 3A2. PUSH & DELETE KPI PENGAWAS & PAPAN GL (URUTAN, VISIBILITAS, FOTO DRIVE)
 * ===================================================================== */

async function pushKpiPengawasRecordToSupabase(mp, weekKey, rec) {
    if (!mp || !weekKey || !rec) return null;
    const recordKey = `${mp.id}::${weekKey}`;
    schedulePersistLocalCache();
    if (!isSupabaseConfigured()) return null;
    try {
        const payload = {
            record_key: recordKey,
            mp_id: Number(mp.id) || null,
            nrp: String(mp.nrp || ''),
            week_key: String(weekKey),
            sap: (rec.sap !== null && rec.sap !== undefined && rec.sap !== '') ? Number(rec.sap) : null,
            closing_rate: (rec.closing_rate !== null && rec.closing_rate !== undefined && rec.closing_rate !== '') ? Number(rec.closing_rate) : null,
            sqi: (rec.sqi !== null && rec.sqi !== undefined && rec.sqi !== '') ? Number(rec.sqi) : null,
            atr_individu: (rec.atr_individu !== null && rec.atr_individu !== undefined && rec.atr_individu !== '') ? Number(rec.atr_individu) : null,
            atr_anak_asuh: (rec.atr_anak_asuh !== null && rec.atr_anak_asuh !== undefined && rec.atr_anak_asuh !== '') ? Number(rec.atr_anak_asuh) : null,
            status: String(rec.status || 'MTD Daily'),
            updated_at_label: String(rec.updatedAt || '')
        };
        await supabaseUpsert('kpi_pengawas', payload, 'record_key', { returnData: false });
        emitPantauRealtimeBroadcast('kpi_pengawas', 'UPSERT', payload);
        return true;
    } catch (err) {
        console.warn('Gagal sinkron kpi_pengawas ke Supabase:', err);
        return null;
    }
}

async function deleteKpiPengawasRecordsFromSupabase(recordKeys) {
    schedulePersistLocalCache();
    if (!isSupabaseConfigured()) return null;
    const cleanKeys = (Array.isArray(recordKeys) ? recordKeys : [recordKeys])
        .map(k => String(k || '').trim())
        .filter(Boolean);
    if (!cleanKeys.length) return true;
    try {
        for (let i = 0; i < cleanKeys.length; i += 40) {
            const chunk = cleanKeys.slice(i, i + 40);
            const inExpr = chunk.map(k => `"${k.replace(/"/g, '\\"')}"`).join(',');
            await supabaseDelete('kpi_pengawas', `record_key=in.(${encodeURIComponent(inExpr)})`);
        }
        cleanKeys.forEach(k => emitPantauRealtimeBroadcast('kpi_pengawas', 'DELETE', { record_key: k }));
        return true;
    } catch (err) {
        console.warn('Gagal menghapus kpi_pengawas di Supabase:', err);
        return null;
    }
}

async function pushKpiPengawasBoardToSupabase(entries) {
    schedulePersistLocalCache();
    if (!isSupabaseConfigured()) return null;
    const list = (Array.isArray(entries) ? entries : [entries]).filter(Boolean);
    if (!list.length) return true;
    const activeActor = typeof getCurrentRosterActor === 'function' ? getCurrentRosterActor() : null;
    const updatedBy = String(activeActor?.nama || 'Admin SE');
    try {
        const rows = list.map((item) => {
            // HARD GUARD: Hanya URL Google Drive/https yang boleh masuk Supabase (ZERO base64)
            const safePhotoUrl = sanitizeSafeMediaUrl(item.photo_url || '');
            return {
                mp_id: Number(item.mp_id) || null,
                nrp: String(item.nrp || '').trim(),
                nama: String(item.nama || '').trim(),
                display_order: Number.isFinite(Number(item.display_order)) ? Number(item.display_order) : 999,
                is_visible: item.is_visible !== false,
                photo_media_code: String(item.photo_media_code || ''),
                photo_url: safePhotoUrl,
                photo_drive_file_id: String(item.photo_drive_file_id || ''),
                updated_by: updatedBy
            };
        }).filter(r => r.nrp);

        if (!rows.length) return true;
        markLocalRecentWrite('kpi_pengawas_board', 'batch');
        rows.forEach((r) => markLocalRecentWrite('kpi_pengawas_board', String(r.nrp || r.mp_id || '').trim().toLowerCase()));
        await supabaseUpsert('kpi_pengawas_board', rows, 'nrp', { returnData: false });
        if (rows.length <= 5) {
            rows.forEach(r => emitPantauRealtimeBroadcast('kpi_pengawas_board', 'UPSERT', r));
        } else {
            emitPantauRealtimeBroadcast('kpi_pengawas_board', 'REFRESH', { count: rows.length });
        }
        return true;
    } catch (err) {
        console.warn('Gagal sinkron kpi_pengawas_board ke Supabase:', err);
        return null;
    }
}

/* =====================================================================
 * 3B. PRIORITAS UTAMA: PUSH & REALTIME BERANDA (PUSAT INFORMASI & CHAT)
 * ===================================================================== */

let _pantauInfoSocialColsSupported = true;
let _pantauInfoPhotoColsSupported = true;
const _pantauInfoSocialDebounceTimers = {};
const _pantauLocalRecentWrites = new Map(); // key -> timestamp

function markLocalRecentWrite(table, id) {
    if (!table || id === undefined || id === null) return;
    _pantauLocalRecentWrites.set(`${table}:${id}`, Date.now());
    // Bersihkan entri > 30 detik
    if (_pantauLocalRecentWrites.size > 150) {
        const now = Date.now();
        _pantauLocalRecentWrites.forEach((ts, k) => {
            if (now - ts > 30000) _pantauLocalRecentWrites.delete(k);
        });
    }
}

function isLocalRecentWrite(table, id, windowMs = 15000) {
    const ts = _pantauLocalRecentWrites.get(`${table}:${id}`);
    return Boolean(ts && (Date.now() - ts) < windowMs);
}

const _pantauLocalBulkWriteMute = new Map(); // table -> { activeCount, muteUntil }

function markLocalBulkWriteActive(table, active, cooldownMs = 12000) {
    if (!table) return;
    const prev = _pantauLocalBulkWriteMute.get(table) || { activeCount: 0, muteUntil: 0 };
    if (active) {
        prev.activeCount += 1;
        prev.muteUntil = Math.max(prev.muteUntil, Date.now() + 60000);
    } else {
        prev.activeCount = Math.max(0, prev.activeCount - 1);
        prev.muteUntil = Date.now() + Math.max(2000, Number(cooldownMs) || 12000);
    }
    _pantauLocalBulkWriteMute.set(table, prev);
}

function isLocalBulkWriteMuted(table) {
    const rec = _pantauLocalBulkWriteMute.get(table);
    if (!rec) return false;
    if (rec.activeCount > 0) return true;
    return Date.now() < rec.muteUntil;
}

function buildInformasiSupabaseRow(item, includeSocial = true, includePhotos = true) {
    const row = {
        kategori: String(item.kategori || 'OPERASIONAL'),
        judul: String(item.judul || ''),
        deskripsi: String(item.deskripsi || ''),
        audiens_all: Boolean(item.audiensAll),
        audiens: Array.isArray(item.audiens) ? item.audiens : [],
        links: Array.isArray(item.links) ? item.links : [],
        chat_enabled: Boolean(item.chatEnabled),
        chat_cooldown_value: Number(item.chatCooldownValue ?? 0),
        chat_cooldown_unit: String(item.chatCooldownUnit || 'minutes'),
        created_by: String(item.createdBy || 'Admin SE'),
        created_at_label: String(item.createdAtLabel || ''),
        edited_by: String(item.editedBy || '')
    };
    if (includePhotos && _pantauInfoPhotoColsSupported) {
        // HARD GUARD: ZERO base64/blob masuk Supabase — hanya kode link & URL Google Drive dari GAS
        const cleanPhotos = normalizeInformasiPhotosList(item.photos, item.photoUrl ? {
            mediaCode: item.photoMediaCode || '',
            url: item.photoUrl || '',
            driveUrl: item.photoUrl || '',
            fileId: item.photoDriveFileId || '',
            fileName: item.photoName || ''
        } : null);
        const primary = cleanPhotos[0] || null;
        row.photo_media_code = String(primary?.mediaCode || '');
        row.photo_url = sanitizeSafeMediaUrl(primary?.url || '');
        row.photo_drive_file_id = String(primary?.fileId || '');
        row.photo_name = String(primary?.fileName || '');
        row.photos = cleanPhotos;
    }
    if (includeSocial && _pantauInfoSocialColsSupported) {
        row.likes = Array.isArray(item.likes) ? item.likes : [];
        row.reactions = (item.reactions && typeof item.reactions === 'object') ? item.reactions : {};
        row.shares = Number(item.shares ?? 0) || 0;
    }
    return row;
}

async function pushInformasiPostToSupabase(item, isNew = false, options = {}) {
    if (!item) return null;
    const tempId = Number(item.id);
    const shouldInsert = Boolean(isNew || !tempId || tempId >= 1e12);
    const throwOnError = Boolean(options && options.throwOnError);

    if (!isSupabaseConfigured()) {
        item._pendingSync = true;
        item._pendingAction = shouldInsert ? 'insert' : 'update';
        persistBerandaCacheNow();
        return null;
    }

    const tryWrite = async (withSocial, withPhotos) => {
        const row = buildInformasiSupabaseRow(item, withSocial, withPhotos);
        if (shouldInsert) {
            const res = await supabaseUpsert('pusat_informasi', row, '', { returnData: true, keepalive: true });
            return (Array.isArray(res) && res[0]) ? res[0] : null;
        }
        await supabasePatch('pusat_informasi', `id=eq.${tempId}`, row, { keepalive: true });
        return { ...row, id: tempId, updated_at: new Date().toISOString() };
    };

    try {
        let saved = null;
        try {
            saved = await tryWrite(true, true);
        } catch (err) {
            const msg = String(err?.message || '');
            if (msg.includes('PGRST204') || msg.includes('column')) {
                if (/photo_media_code|photo_url|photo_drive_file_id|photo_name|photos/i.test(msg)) {
                    _pantauInfoPhotoColsSupported = false;
                    try {
                        saved = await tryWrite(true, false);
                    } catch (err2) {
                        const msg2 = String(err2?.message || '');
                        if (msg2.includes('PGRST204') || msg2.includes('column')) {
                            _pantauInfoSocialColsSupported = false;
                            saved = await tryWrite(false, false);
                        } else {
                            throw err2;
                        }
                    }
                } else {
                    _pantauInfoSocialColsSupported = false;
                    try {
                        saved = await tryWrite(false, true);
                    } catch (err3) {
                        const msg3 = String(err3?.message || '');
                        if (msg3.includes('PGRST204') || msg3.includes('column')) {
                            _pantauInfoPhotoColsSupported = false;
                            saved = await tryWrite(false, false);
                        } else {
                            throw err3;
                        }
                    }
                }
            } else {
                throw err;
            }
        }
        if (saved && saved.id) {
            const realId = Number(saved.id);
            item.id = realId;
            delete item._pendingSync;
            delete item._pendingAction;
            delete item._syncError;

            // Sinkronkan state & hapus duplikat bila event Realtime sudah lebih dulu memasukkan realId
            if (typeof informasiState !== 'undefined' && Array.isArray(informasiState)) {
                const seenReal = [];
                informasiState = informasiState.filter((it) => {
                    if (Number(it.id) !== realId) return true;
                    if (seenReal.length === 0) {
                        seenReal.push(it);
                        return true;
                    }
                    if (Array.isArray(it.comments) && it.comments.length) {
                        const dst = seenReal[0];
                        if (!Array.isArray(dst.comments)) dst.comments = [];
                        it.comments.forEach((c) => {
                            if (!dst.comments.some(x => Number(x.id) === Number(c.id))) dst.comments.push(c);
                        });
                    }
                    return false;
                });
            }
            if (typeof expandedInfoCommentIds !== 'undefined' && tempId && tempId !== realId && expandedInfoCommentIds.has(tempId)) {
                expandedInfoCommentIds.delete(tempId);
                expandedInfoCommentIds.add(realId);
            }
            if (typeof activeInfoChatId !== 'undefined' && tempId && Number(activeInfoChatId) === tempId) {
                activeInfoChatId = realId;
            }

            markLocalRecentWrite('pusat_informasi', realId);
            // Simpan cache lokal Beranda SECARA SINKRON terlebih dahulu agar watermark tidak pernah lebih maju dari cache
            persistBerandaCacheNow();
            updateTableWatermark('pusat_informasi', saved.updated_at || saved.created_at || new Date().toISOString());
            emitPantauRealtimeBroadcast('pusat_informasi', shouldInsert ? 'INSERT' : 'UPDATE', saved);
            schedulePersistLocalCache();
        }
        return saved;
    } catch (err) {
        item._pendingSync = true;
        item._pendingAction = shouldInsert ? 'insert' : 'update';
        item._syncError = String(err?.message || 'Gagal terhubung ke server');
        persistBerandaCacheNow();
        console.error('Gagal menyinkronkan informasi Beranda ke Supabase:', err);
        if (throwOnError) throw err;
        return null;
    }
}

async function deleteInformasiPostFromSupabase(infoId) {
    persistBerandaCacheNow();
    if (!isSupabaseConfigured() || !infoId) return null;
    const numId = Number(infoId);
    if (!numId || numId >= 1e12) return true;
    try {
        await supabaseDelete('pusat_informasi', `id=eq.${numId}`);
        markLocalRecentWrite('pusat_informasi', numId);
        emitPantauRealtimeBroadcast('pusat_informasi', 'DELETE', { id: numId });
        persistBerandaCacheNow();
        schedulePersistLocalCache();
        return true;
    } catch (err) {
        console.warn('Gagal menghapus informasi Beranda di Supabase:', err);
        return null;
    }
}

async function pushInformasiCommentToSupabase(infoId, commentObj) {
    if (!infoId || !commentObj) return null;
    persistBerandaCacheNow();
    if (!isSupabaseConfigured()) {
        commentObj._pendingSync = true;
        persistBerandaCacheNow();
        return null;
    }
    const numInfoId = Number(infoId);
    if (!numInfoId || numInfoId >= 1e12) {
        commentObj._pendingSync = true;
        persistBerandaCacheNow();
        return null;
    }
    try {
        const row = {
            informasi_id: numInfoId,
            author_key: String(commentObj.authorKey || ''),
            author_name: String(commentObj.authorName || ''),
            author_role: String(commentObj.authorRole || ''),
            author_type: String(commentObj.authorType || 'karyawan'),
            text: String(commentObj.text || ''),
            time_label: String(commentObj.timeLabel || ''),
            media_code: String(commentObj.mediaCode || ''),
            media_url: sanitizeSafeMediaUrl(commentObj.mediaUrl || '')
        };
        const res = await supabaseUpsert('pusat_informasi_komentar', row, '', { returnData: true, keepalive: true });
        const saved = (Array.isArray(res) && res[0]) ? res[0] : null;
        if (saved && saved.id) {
            commentObj.id = Number(saved.id);
            delete commentObj._pendingSync;
            markLocalRecentWrite('pusat_informasi_komentar', saved.id);
            persistBerandaCacheNow();
            updateTableWatermark('pusat_informasi_komentar', saved.id);
            emitPantauRealtimeBroadcast('pusat_informasi_komentar', 'INSERT', saved);
            schedulePersistLocalCache();
        }
        return saved;
    } catch (err) {
        commentObj._pendingSync = true;
        persistBerandaCacheNow();
        console.warn('Gagal menyinkronkan komentar Beranda ke Supabase:', err);
        return null;
    }
}

async function flushPendingInformasiToSupabase() {
    if (!isSupabaseConfigured() || typeof informasiState === 'undefined' || !Array.isArray(informasiState)) return 0;
    let flushed = 0;

    // 1. Kirim ulang postingan Beranda yang masih pending / punya tempId
    const pendingPosts = informasiState.filter(it => it && (it._pendingSync || Number(it.id) >= 1e12));
    for (const post of pendingPosts) {
        const isInsert = post._pendingAction === 'insert' || Number(post.id) >= 1e12;
        const saved = await pushInformasiPostToSupabase(post, isInsert);
        if (saved && saved.id) flushed++;
    }

    // 2. Kirim ulang komentar yang masih pending pada postingan yang sudah punya ID valid
    for (const post of informasiState) {
        if (!post || Number(post.id) >= 1e12 || !Array.isArray(post.comments)) continue;
        const pendingComments = post.comments.filter(c => c && (c._pendingSync || Number(c.id) >= 1e12));
        for (const c of pendingComments) {
            const savedC = await pushInformasiCommentToSupabase(post.id, c);
            if (savedC && savedC.id) flushed++;
        }
    }

    if (flushed > 0) {
        persistBerandaCacheNow();
    }
    return flushed;
}

async function deleteInformasiCommentFromSupabase(infoId, commentId) {
    persistBerandaCacheNow();
    if (!isSupabaseConfigured() || !commentId) return null;
    const numCommentId = Number(commentId);
    if (!numCommentId || numCommentId >= 1e12) return true;
    try {
        await supabaseDelete('pusat_informasi_komentar', `id=eq.${numCommentId}`);
        markLocalRecentWrite('pusat_informasi_komentar', numCommentId);
        emitPantauRealtimeBroadcast('pusat_informasi_komentar', 'DELETE', { id: numCommentId, informasi_id: Number(infoId) });
        persistBerandaCacheNow();
        schedulePersistLocalCache();
        return true;
    } catch (err) {
        console.warn('Gagal menghapus komentar Beranda di Supabase:', err);
        return null;
    }
}

/**
 * Debounced 700ms per infoId agar klik like/emoji beruntun hanya mengirim 1 PATCH kecil (`return=minimal`).
 */
function schedulePatchInformasiSocial(item) {
    if (!item || !item.id || Number(item.id) >= 1e12) return;
    const idKey = String(item.id);
    if (_pantauInfoSocialDebounceTimers[idKey]) {
        clearTimeout(_pantauInfoSocialDebounceTimers[idKey]);
    }
    _pantauInfoSocialDebounceTimers[idKey] = setTimeout(async () => {
        delete _pantauInfoSocialDebounceTimers[idKey];
        const latest = (typeof informasiState !== 'undefined' && Array.isArray(informasiState))
            ? informasiState.find(i => Number(i.id) === Number(item.id))
            : item;
        if (!latest) return;
        const socialPayload = {
            id: Number(latest.id),
            likes: Array.isArray(latest.likes) ? latest.likes : [],
            reactions: (latest.reactions && typeof latest.reactions === 'object') ? latest.reactions : {},
            shares: Number(latest.shares ?? 0) || 0
        };
        // Broadcast realtime tetap berjalan seketika ke perangkat lain
        markLocalRecentWrite('pusat_informasi', latest.id);
        emitPantauRealtimeBroadcast('pusat_informasi', 'PATCH_SOCIAL', socialPayload);
        schedulePersistLocalCache();

        if (!isSupabaseConfigured() || !_pantauInfoSocialColsSupported) return;
        try {
            await supabasePatch('pusat_informasi', `id=eq.${Number(latest.id)}`, {
                likes: socialPayload.likes,
                reactions: socialPayload.reactions,
                shares: socialPayload.shares
            });
        } catch (err) {
            if (String(err?.message || '').includes('PGRST204') || String(err?.message || '').includes('column')) {
                _pantauInfoSocialColsSupported = false;
            }
        }
    }, 700);
}

/* =====================================================================
 * 4. CACHE SNAPSHOT LOKAL + WATERMARK DELTA SYNC + LAZY SECTION SYNC
 * ===================================================================== */

const PANTAU_CLOUD_CACHE_KEY = 'pantau_se_cloud_cache_v3';
const PANTAU_BERANDA_CACHE_KEY = 'pantau_se_beranda_cache_v1';
const PANTAU_WATERMARK_KEY = 'pantau_se_sync_watermarks_v4';
const PANTAU_MASTER_TTL_MS = 6 * 60 * 60 * 1000; // Master data jarang berubah: cache 6 jam (update instan tetap masuk via Realtime)
const PANTAU_FULL_RECONCILE_TTL_MS = 12 * 60 * 60 * 1000; // Rekonsiliasi penuh ringan maks 1x per 12 jam
const PANTAU_REFRESH_COOLDOWN_MS = 8000;

let _pantauWatermarks = {};
let _pantauCacheSaveTimer = null;
let _pantauSyncedGroups = new Set();
let _pantauStaleGroups = new Set();
let _pantauInFlightGroups = new Map();
let _pantauLastManualSyncAt = 0;
let _pantauBootstrapped = false;
let _pantauCoreBurstCounts = { roster_bulanan: 0, manpower: 0 };
let _pantauCoreBurstTimers = { roster_bulanan: null, manpower: null };

function loadSyncWatermarks() {
    try {
        // Bersihkan cache lama (v2/v3) agar tidak ada snapshot parsial akibat delta-watermark realtime lama
        localStorage.removeItem('pantau_se_cloud_cache_v2');
        localStorage.removeItem('pantau_se_sync_watermarks_v3');
    } catch (_) { /* ignore */ }
    try {
        const raw = localStorage.getItem(PANTAU_WATERMARK_KEY);
        const parsed = raw ? JSON.parse(raw) : {};
        _pantauWatermarks = (parsed && typeof parsed === 'object') ? parsed : {};
    } catch (_) {
        _pantauWatermarks = {};
    }
    return _pantauWatermarks;
}

function saveSyncWatermarks() {
    try {
        localStorage.setItem(PANTAU_WATERMARK_KEY, JSON.stringify(_pantauWatermarks));
    } catch (_) { /* ignore quota */ }
}

function updateTableWatermark(table, val) {
    if (!table || val === undefined || val === null || val === '') return;
    if (table === 'pusat_informasi_komentar') {
        const num = Number(val);
        if (!Number.isNaN(num) && num > (Number(_pantauWatermarks[table]) || 0)) {
            _pantauWatermarks[table] = num;
            saveSyncWatermarks();
        }
        return;
    }
    const str = String(val);
    if (!_pantauWatermarks[table] || str > String(_pantauWatermarks[table])) {
        _pantauWatermarks[table] = str;
        saveSyncWatermarks();
    }
}

function advanceWatermarkFromRows(table, rows) {
    if (!Array.isArray(rows)) return;
    if (table === 'pusat_informasi_komentar') {
        let maxId = Number(_pantauWatermarks[table]) || 0;
        rows.forEach((r) => {
            const id = Number(r.id) || 0;
            if (id > maxId) maxId = id;
        });
        _pantauWatermarks[table] = maxId;
        saveSyncWatermarks();
        return;
    }
    if (!rows.length) return;
    let maxTs = String(_pantauWatermarks[table] || '');
    rows.forEach((r) => {
        const ts = String(r.updated_at || r.created_at || '');
        if (ts && ts > maxTs) maxTs = ts;
    });
    if (maxTs) {
        _pantauWatermarks[table] = maxTs;
        saveSyncWatermarks();
    }
}

function stripTransientFromArray(arr, type) {
    if (!Array.isArray(arr)) return [];
    if (type === 'manpower') {
        return arr.map((m) => ({
            ...m,
            media_links: sanitizeMediaLinksMap(m.media_links || {})
        }));
    }
    if (type === 'punishment') {
        return arr.map((p) => {
            const copy = { ...p };
            delete copy._localEvidenPreview;
            copy.evidenPhoto = sanitizeSafeMediaUrl(copy.evidenPhoto || '');
            return copy;
        });
    }
    return arr;
}

function persistBerandaCacheNow() {
    try {
        if (typeof informasiState === 'undefined' || !Array.isArray(informasiState)) return;
        const payload = {
            savedAt: Date.now(),
            informasiState: informasiState.slice(0, 120)
        };
        localStorage.setItem(PANTAU_BERANDA_CACHE_KEY, JSON.stringify(payload));
    } catch (_) {
        /* abaikan bila storage penuh/privat */
    }
}

function readBerandaCacheFromStorage() {
    try {
        const raw = localStorage.getItem(PANTAU_BERANDA_CACHE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.informasiState)) return parsed.informasiState;
    } catch (_) { /* ignore */ }
    return null;
}

const PANTAU_IDB_CACHE_NAME = 'pantau_se_cache_db';
const PANTAU_IDB_CACHE_STORE = 'snapshots';
const PANTAU_IDB_CACHE_KEY = 'main_snapshot_v1';
let _pantauIdbHydratedOnce = false;

function openPantauCacheIdb() {
    return new Promise((resolve) => {
        if (typeof indexedDB === 'undefined') {
            resolve(null);
            return;
        }
        try {
            const req = indexedDB.open(PANTAU_IDB_CACHE_NAME, 1);
            req.onupgradeneeded = () => {
                const db = req.result;
                if (!db.objectStoreNames.contains(PANTAU_IDB_CACHE_STORE)) {
                    db.createObjectStore(PANTAU_IDB_CACHE_STORE);
                }
            };
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => resolve(null);
        } catch (_) {
            resolve(null);
        }
    });
}

async function writePantauCacheIdb(key, value) {
    try {
        const db = await openPantauCacheIdb();
        if (!db) return false;
        return await new Promise((resolve) => {
            const tx = db.transaction(PANTAU_IDB_CACHE_STORE, 'readwrite');
            tx.objectStore(PANTAU_IDB_CACHE_STORE).put(value, key);
            tx.oncomplete = () => resolve(true);
            tx.onerror = () => resolve(false);
        });
    } catch (_) {
        return false;
    }
}

async function readPantauCacheIdb(key) {
    try {
        const db = await openPantauCacheIdb();
        if (!db) return null;
        return await new Promise((resolve) => {
            const tx = db.transaction(PANTAU_IDB_CACHE_STORE, 'readonly');
            const req = tx.objectStore(PANTAU_IDB_CACHE_STORE).get(key);
            req.onsuccess = () => resolve(req.result || null);
            req.onerror = () => resolve(null);
        });
    } catch (_) {
        return null;
    }
}

function applySnapshotToClientState(snap, { allowOverwriteCore = true } = {}) {
    if (!snap || typeof snap !== 'object') return false;
    let hydratedAny = false;

    if ((allowOverwriteCore || !masterJabatanState?.length) && Array.isArray(snap.masterJabatanState) && snap.masterJabatanState.length) {
        masterJabatanState = typeof normalizeMasterJabatanList === 'function'
            ? normalizeMasterJabatanList(snap.masterJabatanState)
            : snap.masterJabatanState;
        hydratedAny = true;
    }
    if ((allowOverwriteCore || !masterPerusahaanState?.length) && Array.isArray(snap.masterPerusahaanState) && snap.masterPerusahaanState.length) {
        masterPerusahaanState = snap.masterPerusahaanState;
        hydratedAny = true;
    }
    if ((allowOverwriteCore || !masterKodeRosterState?.length) && Array.isArray(snap.masterKodeRosterState) && snap.masterKodeRosterState.length) {
        masterKodeRosterState = snap.masterKodeRosterState;
        hydratedAny = true;
    }
    if ((allowOverwriteCore || !masterKodeSpiState?.length) && Array.isArray(snap.masterKodeSpiState) && snap.masterKodeSpiState.length) {
        masterKodeSpiState = typeof unpackSupabaseMasterKodeSpiRows === 'function'
            ? unpackSupabaseMasterKodeSpiRows(snap.masterKodeSpiState)
            : snap.masterKodeSpiState;
        hydratedAny = true;
    }
    if ((allowOverwriteCore || !masterTglMerahState?.length) && Array.isArray(snap.masterTglMerahState) && snap.masterTglMerahState.length) {
        masterTglMerahState = typeof normalizeMasterTglMerahList === 'function'
            ? normalizeMasterTglMerahList(snap.masterTglMerahState)
            : snap.masterTglMerahState;
        hydratedAny = true;
    }
    if ((allowOverwriteCore || !manpowerState?.length) && Array.isArray(snap.manpowerState) && snap.manpowerState.length) {
        manpowerState = snap.manpowerState;
        hydratedAny = true;
    }
    if ((allowOverwriteCore || !rosterState?.length) && Array.isArray(snap.rosterState) && snap.rosterState.length) {
        rosterState = typeof applySavedRosterCustomOrder === 'function'
            ? applySavedRosterCustomOrder(snap.rosterState)
            : snap.rosterState;
        hydratedAny = true;
    }
    if ((allowOverwriteCore || !komisioningState?.length) && Array.isArray(snap.komisioningState) && snap.komisioningState.length && typeof komisioningState !== 'undefined') {
        komisioningState = snap.komisioningState;
        hydratedAny = true;
    }
    if (snap.kpiPengawasStore && typeof snap.kpiPengawasStore === 'object' && Object.keys(snap.kpiPengawasStore).length && typeof kpiPengawasStore !== 'undefined') {
        if (allowOverwriteCore || !Object.keys(kpiPengawasStore).length) {
            Object.assign(kpiPengawasStore, snap.kpiPengawasStore);
            hydratedAny = true;
        }
    }
    if (snap.kpiPengawasBoardState && typeof snap.kpiPengawasBoardState === 'object' && Object.keys(snap.kpiPengawasBoardState).length && typeof hydrateKpiPengawasBoardFromSupabase === 'function') {
        if (allowOverwriteCore || (typeof getKpiPengawasBoardMap === 'function' && !Object.keys(getKpiPengawasBoardMap()).length)) {
            hydrateKpiPengawasBoardFromSupabase(Object.values(snap.kpiPengawasBoardState), false);
            hydratedAny = true;
        }
    }
    if ((!Array.isArray(informasiState) || !informasiState.length) && Array.isArray(snap.informasiState) && snap.informasiState.length) {
        informasiState = snap.informasiState;
        hydratedAny = true;
    }

    // Hydrate grup lazy dari IndexedDB bila masih kosong di memori
    let lazyHydrated = false;
    if (typeof absensiRecordsState !== 'undefined' && Array.isArray(snap.absensiRecordsState) && snap.absensiRecordsState.length && !Object.keys(absensiRecordsState || {}).length) {
        absensiRecordsState = snap.absensiRecordsState;
        lazyHydrated = true;
    } else if (typeof absensiRecordsState !== 'undefined' && snap.absensiRecordsState && typeof snap.absensiRecordsState === 'object' && !Array.isArray(snap.absensiRecordsState) && Object.keys(snap.absensiRecordsState).length && !Object.keys(absensiRecordsState || {}).length) {
        Object.assign(absensiRecordsState, snap.absensiRecordsState);
        lazyHydrated = true;
    }
    if (typeof atrWeeklyState !== 'undefined' && snap.atrWeeklyState && typeof snap.atrWeeklyState === 'object' && Object.keys(snap.atrWeeklyState).length && !Object.keys(atrWeeklyState || {}).length) {
        Object.assign(atrWeeklyState, snap.atrWeeklyState);
        lazyHydrated = true;
    }
    if (typeof atrMonthlyState !== 'undefined' && snap.atrMonthlyState && typeof snap.atrMonthlyState === 'object' && Object.keys(snap.atrMonthlyState).length && !Object.keys(atrMonthlyState || {}).length) {
        Object.assign(atrMonthlyState, snap.atrMonthlyState);
        lazyHydrated = true;
    }
    if (typeof punishmentHistoryState !== 'undefined' && Array.isArray(snap.punishmentHistoryState) && snap.punishmentHistoryState.length && !punishmentHistoryState.length) {
        punishmentHistoryState = snap.punishmentHistoryState;
        lazyHydrated = true;
    }
    if (typeof hmUaRecordsState !== 'undefined' && Array.isArray(snap.hmUaRecordsState) && snap.hmUaRecordsState.length && !hmUaRecordsState.length) {
        hmUaRecordsState = snap.hmUaRecordsState;
        lazyHydrated = true;
    }
    if (typeof uaWeeklyUploadState !== 'undefined' && snap.uaWeeklyUploadState && typeof snap.uaWeeklyUploadState === 'object' && Object.keys(snap.uaWeeklyUploadState).length && !Object.keys(uaWeeklyUploadState || {}).length) {
        Object.assign(uaWeeklyUploadState, snap.uaWeeklyUploadState);
        lazyHydrated = true;
    }
    if (typeof uaMtdUploadState !== 'undefined' && snap.uaMtdUploadState && typeof snap.uaMtdUploadState === 'object' && Object.keys(snap.uaMtdUploadState).length && !Object.keys(uaMtdUploadState || {}).length) {
        Object.assign(uaMtdUploadState, snap.uaMtdUploadState);
        lazyHydrated = true;
    }
    if (typeof rentalBibState !== 'undefined' && Array.isArray(snap.rentalBibState) && snap.rentalBibState.length && !rentalBibState.length) {
        rentalBibState = snap.rentalBibState;
        lazyHydrated = true;
    }
    if (typeof bigCraneTimeframeState !== 'undefined' && Array.isArray(snap.bigCraneTimeframeState) && snap.bigCraneTimeframeState.length && !bigCraneTimeframeState.length) {
        bigCraneTimeframeState = snap.bigCraneTimeframeState;
        lazyHydrated = true;
    }

    if (lazyHydrated) {
        refreshViewsForGroup('performa');
        refreshViewsForGroup('utilitas');
    }
    return hydratedAny || lazyHydrated;
}

async function hydrateLazyCacheFromIdb() {
    if (_pantauIdbHydratedOnce) return false;
    _pantauIdbHydratedOnce = true;
    const snap = await readPantauCacheIdb(PANTAU_IDB_CACHE_KEY);
    if (!snap) return false;
    const applied = applySnapshotToClientState(snap, { allowOverwriteCore: false });
    if (applied) {
        if (typeof syncMasterDropdownOptions === 'function') syncMasterDropdownOptions();
        refreshViewsForGroup('beranda');
        refreshViewsForGroup('core');
    }
    return applied;
}

function persistLocalCacheNow() {
    persistBerandaCacheNow();
    try {
        const snapshot = {
            savedAt: Date.now(),
            masterSavedAt: _pantauWatermarks._masterSavedAt || 0,
            masterJabatanState: typeof masterJabatanState !== 'undefined' ? masterJabatanState : [],
            masterPerusahaanState: typeof masterPerusahaanState !== 'undefined' ? masterPerusahaanState : [],
            masterKodeRosterState: typeof masterKodeRosterState !== 'undefined' ? masterKodeRosterState : [],
            masterKodeSpiState: typeof masterKodeSpiState !== 'undefined' ? masterKodeSpiState : [],
            masterTglMerahState: typeof masterTglMerahState !== 'undefined' ? masterTglMerahState : [],
            manpowerState: typeof manpowerState !== 'undefined' ? stripTransientFromArray(manpowerState, 'manpower') : [],
            rosterState: typeof rosterState !== 'undefined' ? rosterState : [],
            komisioningState: typeof komisioningState !== 'undefined' ? komisioningState : [],
            kpiPengawasStore: typeof kpiPengawasStore !== 'undefined' ? kpiPengawasStore : {},
            kpiPengawasBoardState: typeof getKpiPengawasBoardMap === 'function' ? getKpiPengawasBoardMap() : {},
            informasiState: typeof informasiState !== 'undefined' ? informasiState.slice(0, 120) : []
        };
        const serialized = JSON.stringify(snapshot);
        // Batasi cache snapshot localStorage <= 2.5 MB, namun selalu simpan versi lengkap (+ grup lazy) ke IndexedDB
        if (serialized.length < 2600000) {
            localStorage.setItem(PANTAU_CLOUD_CACHE_KEY, serialized);
        }
        const fullSnapshot = {
            ...snapshot,
            absensiRecordsState: typeof absensiRecordsState !== 'undefined' ? absensiRecordsState : {},
            atrWeeklyState: typeof atrWeeklyState !== 'undefined' ? atrWeeklyState : {},
            atrMonthlyState: typeof atrMonthlyState !== 'undefined' ? atrMonthlyState : {},
            punishmentHistoryState: typeof punishmentHistoryState !== 'undefined' ? punishmentHistoryState : [],
            hmUaRecordsState: typeof hmUaRecordsState !== 'undefined' ? hmUaRecordsState : [],
            uaWeeklyUploadState: typeof uaWeeklyUploadState !== 'undefined' ? uaWeeklyUploadState : {},
            uaMtdUploadState: typeof uaMtdUploadState !== 'undefined' ? uaMtdUploadState : {},
            rentalBibState: typeof rentalBibState !== 'undefined' ? rentalBibState : [],
            bigCraneTimeframeState: typeof bigCraneTimeframeState !== 'undefined' ? bigCraneTimeframeState : []
        };
        writePantauCacheIdb(PANTAU_IDB_CACHE_KEY, fullSnapshot);
    } catch (_) {
        /* abaikan bila storage penuh/privat */
    }
}

function schedulePersistLocalCache() {
    if (typeof window.invalidatePantauRenderCache === 'function') {
        window.invalidatePantauRenderCache();
    }
    persistBerandaCacheNow();
    if (_pantauCacheSaveTimer) clearTimeout(_pantauCacheSaveTimer);
    _pantauCacheSaveTimer = setTimeout(() => {
        _pantauCacheSaveTimer = null;
        persistLocalCacheNow();
    }, 1500);
}

function hydrateStateFromLocalCache() {
    loadSyncWatermarks();
    let hydratedAny = false;

    // 1. Prioritas #1: Muat cache khusus Beranda (ringan & terpisah dari snapshot besar)
    const cachedBeranda = readBerandaCacheFromStorage();
    if (Array.isArray(cachedBeranda) && cachedBeranda.length) {
        informasiState = cachedBeranda;
        hydratedAny = true;
    }

    try {
        const raw = localStorage.getItem(PANTAU_CLOUD_CACHE_KEY);
        if (raw) {
            const snap = JSON.parse(raw);
            if (applySnapshotToClientState(snap, { allowOverwriteCore: true })) {
                hydratedAny = true;
            }
        }
    } catch (_) {
        /* abaikan bila cache snapshot corrupt */
    }

    // 2. Selalu coba isi state besar/lazy dari IndexedDB (mengatasi batas 2,6 MB localStorage)
    hydrateLazyCacheFromIdb();

    if (hydratedAny) {
        if (typeof syncMasterDropdownOptions === 'function') syncMasterDropdownOptions();
        refreshViewsForGroup('beranda');
        refreshViewsForGroup('core');
    }
    return hydratedAny;
}

/* =====================================================================
 * 4B. PROYEKSI KOLOM EKPLISIT & MERGE DELTA PER TABEL
 * ===================================================================== */

const TABLE_SELECT_QUERIES = {
    // Master (TTL 15 menit)
    master_jabatan: 'select=id,nama,updated_at&order=id.asc',
    master_perusahaan: 'select=id,kode,keterangan,updated_at&order=id.asc',
    master_kode_roster: 'select=id,kode,arti_sistem,unit_target,keterangan,updated_at&order=id.asc',
    master_kode_roster_fallback: 'select=id,kode,arti_sistem,keterangan,updated_at&order=id.asc',
    master_kode_spi: 'select=id,tahun,bulan,kode_pengawas,kode_operator,keterangan,updated_at&order=tahun.asc,bulan.asc',
    master_tgl_merah: 'select=id,tanggal,updated_at&order=tanggal.asc',
    // Priority #1: Beranda
    pusat_informasi: 'select=id,kategori,judul,deskripsi,audiens_all,audiens,links,photo_media_code,photo_url,photo_drive_file_id,photo_name,photos,chat_enabled,chat_cooldown_value,chat_cooldown_unit,created_by,created_at,created_at_label,edited_by,likes,reactions,shares,updated_at&order=id.desc&limit=120',
    pusat_informasi_no_photo: 'select=id,kategori,judul,deskripsi,audiens_all,audiens,links,chat_enabled,chat_cooldown_value,chat_cooldown_unit,created_by,created_at,created_at_label,edited_by,likes,reactions,shares,updated_at&order=id.desc&limit=120',
    pusat_informasi_fallback: 'select=id,kategori,judul,deskripsi,audiens_all,audiens,links,chat_enabled,chat_cooldown_value,chat_cooldown_unit,created_by,created_at,created_at_label,edited_by,updated_at&order=id.desc&limit=120',
    pusat_informasi_komentar: 'select=id,informasi_id,author_key,author_name,author_role,author_type,text,time_label,media_code,media_url&order=id.asc&limit=500',
    // Core (Semua role)
    manpower: 'select=id,nrp,nama,jabatan,perusahaan,domisili,kontak,email,password,bapak_asuh,mcu_awal,mcu_ulang,atr,docs,media_links,updated_at&order=id.asc&limit=2000',
    manpower_public: 'select=id,nrp,nama,jabatan,perusahaan,domisili,kontak,email,bapak_asuh,mcu_awal,mcu_ulang,atr,docs,media_links,updated_at&order=id.asc&limit=2000',
    roster_bulanan: 'select=id,nrp,nama,jabatan,unit,lokasi,off_day,schedule_by_month,unit_by_month,updated_at&order=id.asc&limit=2000',
    roster_bulanan_fallback: 'select=id,nrp,nama,jabatan,unit,off_day,schedule_by_month,unit_by_month,updated_at&order=id.asc&limit=2000',
    roster_pic: 'select=id,submenu_key,pic_nrp,pic_nama,updated_by,updated_at&order=id.asc',
    master_link_dokumen: 'select=id,doc_key,label,url,note,updated_by,updated_at&order=id.asc',
    pengajuan_permit: 'select=id,sub_key,mp_id,nrp,nama,doc_key,doc_date_at_submit,step,link_clicked_at,proof_uploaded_at,proof_timestamp_text,proof_url,proof_drive_file_id,proof_media_code,updated_at&order=updated_at.desc&limit=500',
    // Lazy Group: Performa
    absensi_harian: 'select=record_key,mp_id,tanggal,code,shift,cekin,status,note,updated_at&order=tanggal.desc,record_key.asc&limit=5000',
    atr_weekly: 'select=record_key,atr,nc,s,i,a,periode,updated_at&order=record_key.asc&limit=3000',
    atr_monthly: 'select=record_key,atr,nc,s,i,a,updated_at&order=record_key.asc&limit=3000',
    atr_punishment_history: 'select=id,mp_id,nrp,nama,year,month_idx,tanggal,kategori,tingkat,no_surat,keterangan,eviden_media_code,eviden_photo_url,eviden_drive_file_id,eviden_photo_name,updated_at&order=id.desc&limit=500',
    kpi_pengawas: 'select=record_key,sap,closing_rate,sqi,atr_individu,atr_anak_asuh,status,updated_at_label,updated_at&limit=800',
    kpi_pengawas_board: 'select=id,mp_id,nrp,nama,display_order,is_visible,photo_media_code,photo_url,photo_drive_file_id,updated_by,updated_at&order=display_order.asc,id.asc',
    // Lazy Group: Utilitas
    komisioning_unit: 'select=id,no_unit,model_tipe,kategori_unit,hm_rate,rental_rate,hm_tambahan,komisioning_bib,komisioning_tia,komisioning_tma,media_links,updated_at&order=id.asc',
    komisioning_unit_fallback: 'select=id,no_unit,model_tipe,kategori_unit,hm_rate,rental_rate,komisioning_bib,komisioning_tia,komisioning_tma,media_links,updated_at&order=id.asc',
    hm_ua_daily: 'select=record_key,unit,tanggal,shift,nrp,hm_start,hm_stop,hm_diff,hm_aktual,status_note,updated_at&order=tanggal.desc,record_key.asc&limit=5000',
    hm_ua_daily_fallback: 'select=record_key,unit,tanggal,shift,nrp,hm_start,hm_stop,hm_diff,hm_aktual,updated_at&order=tanggal.desc,record_key.asc&limit=5000',
    ua_weekly_upload: 'select=record_key,total,shift_count,day_hm,night_hm,updated_at&order=record_key.asc&limit=3000',
    ua_weekly_upload_fallback: 'select=record_key,total,shift_count,updated_at&order=record_key.asc&limit=3000',
    ua_mtd_upload: 'select=record_key,total,days,shifts,updated_at&order=record_key.asc&limit=3000',
    rental_bib: 'select=id,tanggal,no_unit,shift,hm_awal,hm_akhir,total_hm,hm_charge,rental_rate,total,job,operator,pic_dept,updated_at&order=tanggal.desc,id.desc&limit=500',
    big_crane_timeframe: 'select=id,no_unit,user_dept,pekerjaan,lokasi,status,month_idx,year,planning,aktual,updated_at&order=id.asc&limit=400',
    // Lazy Group: Operasional
    operasional_lt_wt: 'select=id,dedup_key,no_id,timestamp_raw,jenis_job,plan,waktu,shift,type_unit,no_unit,cluster,lokasi,hm_start,hm_end,tgl_action,start_time,end_time,durasi,status,temuan_kendala,armada,opt,mp_1,mp_2,source_sheet,updated_at&order=id.desc&limit=10000',
    operasional_lifting: 'select=id,dedup_key,no_wo,timestamp_raw,kategori,nrp_pemohon,nama_pemohon,perusahaan,departemen,section,no_wa,tgl_pelaksanaan,jam_pelaksanaan,shift,durasi_request,lokasi_asal,lokasi_tujuan,deskripsi,status,gl,unit,operator,rigger_1,rigger_2,jam_start_aktual,jam_end_aktual,durasi_aktual,final_inspeksi,kendala_lapangan,updated_at&order=id.desc&limit=10000'
};

function getActiveRoleTypeForSync() {
    try {
        if (typeof getPantauAuthSession === 'function') {
            const sess = getPantauAuthSession();
            if (sess?.type) return String(sess.type).toLowerCase();
        }
        if (typeof getActiveUserProfile === 'function') {
            const prof = getActiveUserProfile();
            if (prof?.type) return String(prof.type).toLowerCase();
        }
    } catch (_) { /* ignore */ }
    return 'karyawan';
}

function isRoleAllowedForSyncGroup(group) {
    const role = getActiveRoleTypeForSync();
    if (group === 'beranda' || group === 'core' || group === 'operasional') return true;
    if (role === 'karyawan') {
        try {
            if (typeof getManpowerTeamInfo === 'function') {
                return Boolean(getManpowerTeamInfo()?.canAccessKpi);
            }
        } catch (_) { /* ignore */ }
        return false;
    }
    return true;
}

function buildDeltaQuery(table, baseQuery, useDelta) {
    if (!useDelta) return baseQuery;
    const wm = _pantauWatermarks[table];
    if (table === 'pusat_informasi_komentar') {
        if (wm === undefined || wm === null || wm === '') return baseQuery;
        return `${baseQuery}&id=gt.${encodeURIComponent(String(wm))}`;
    }
    if (!wm) return baseQuery;
    return `${baseQuery}&updated_at=gt.${encodeURIComponent(String(wm))}`;
}

function mergeArrayByKey(targetArr, incomingItems, keyFn, prependNew = false) {
    const map = new Map();
    const result = Array.isArray(targetArr) ? [...targetArr] : [];
    result.forEach((item, idx) => map.set(String(keyFn(item)), idx));
    incomingItems.forEach((item) => {
        const k = String(keyFn(item));
        if (map.has(k)) {
            result[map.get(k)] = item;
        } else if (prependNew) {
            result.unshift(item);
            // Re-index map
            map.clear();
            result.forEach((it, idx) => map.set(String(keyFn(it)), idx));
        } else {
            map.set(k, result.length);
            result.push(item);
        }
    });
    return result;
}

function applyFetchedTableRows(table, rows, isDelta = false) {
    if (!Array.isArray(rows)) return false;
    advanceWatermarkFromRows(table, rows);
    if (isDelta && rows.length === 0) return false;

    switch (table) {
        case 'master_jabatan':
            if (rows.length || !isDelta) {
                const mapped = rows.map(r => ({ id: r.id, nama: r.nama }));
                const merged = isDelta ? mergeArrayByKey(masterJabatanState, mapped, x => x.id) : mapped;
                masterJabatanState = typeof normalizeMasterJabatanList === 'function'
                    ? normalizeMasterJabatanList(merged)
                    : merged;
            }
            return true;
        case 'master_perusahaan':
            if (rows.length || !isDelta) {
                const mapped = rows.map(r => ({ id: r.id, kode: r.kode, keterangan: r.keterangan || '' }));
                masterPerusahaanState = isDelta ? mergeArrayByKey(masterPerusahaanState, mapped, x => x.id) : mapped;
            }
            return true;
        case 'master_kode_roster':
            if (rows.length || !isDelta) {
                const mapped = rows.map(r => {
                    const cleanKode = String(r.kode || '').trim().toUpperCase();
                    const ket = r.keterangan || '';
                    let resolvedTarget = String(r.unit_target || '').trim().toUpperCase();
                    if (!resolvedTarget && typeof extractUnitTargetFromKeterangan === 'function') {
                        resolvedTarget = extractUnitTargetFromKeterangan(ket, cleanKode);
                    }
                    return {
                        id: r.id,
                        kode: cleanKode,
                        artiSistem: r.arti_sistem || 'SHIFT_1',
                        unitTarget: resolvedTarget,
                        keterangan: ket
                    };
                });
                masterKodeRosterState = isDelta ? mergeArrayByKey(masterKodeRosterState, mapped, x => x.id) : mapped;
            }
            return true;
        case 'master_kode_spi':
            if (rows.length || !isDelta) {
                const unpacked = typeof unpackSupabaseMasterKodeSpiRows === 'function'
                    ? unpackSupabaseMasterKodeSpiRows(rows)
                    : rows.map(r => ({
                        id: r.id, tahun: r.tahun, bulan: r.bulan, tanggal: r.tanggal || '',
                        kodePengawas: r.kode_pengawas || '', kodeOperator: r.kode_operator || '',
                        keterangan: r.keterangan || ''
                    }));
                if (isDelta) {
                    const touchedMonths = new Set(rows.map(r => `${Number(r.tahun)}-${Number(r.bulan)}`));
                    const kept = (Array.isArray(masterKodeSpiState) ? masterKodeSpiState : []).filter(item => !touchedMonths.has(`${Number(item.tahun)}-${Number(item.bulan)}`));
                    masterKodeSpiState = mergeArrayByKey(kept, unpacked, x => x.tanggal || x.id);
                } else {
                    masterKodeSpiState = unpacked;
                }
            }
            return true;
        case 'master_tgl_merah':
            if (rows.length || !isDelta) {
                const mapped = rows
                    .map(r => {
                        const iso = typeof normalizeMasterTglMerahDateIso === 'function'
                            ? normalizeMasterTglMerahDateIso(r.tanggal)
                            : String(r.tanggal || '').trim();
                        return iso ? { id: r.id || (typeof makeMasterTglMerahId === 'function' ? makeMasterTglMerahId(iso) : iso), tanggal: iso } : null;
                    })
                    .filter(Boolean);
                const merged = isDelta ? mergeArrayByKey(masterTglMerahState, mapped, x => x.tanggal) : mapped;
                masterTglMerahState = typeof normalizeMasterTglMerahList === 'function'
                    ? normalizeMasterTglMerahList(merged)
                    : merged;
                if (typeof saveMasterTglMerahLocal === 'function') saveMasterTglMerahLocal();
            }
            return true;
        case 'manpower':
            if (rows.length || !isDelta) {
                const mapped = rows.map(mapSupabaseToManpower);
                manpowerState = isDelta ? mergeArrayByKey(manpowerState, mapped, x => String(x.nrp || x.id)) : mapped;
            }
            return true;
        case 'komisioning_unit':
            if (rows.length || !isDelta) {
                const mapped = rows.map(mapSupabaseToKomisioning);
                komisioningState = isDelta ? mergeArrayByKey(komisioningState, mapped, x => String(x.no_unit || x.id)) : mapped;
            }
            return true;
        case 'roster_bulanan':
            if (rows.length || !isDelta) {
                const mapped = rows.map(mapSupabaseToRoster);
                rosterState = isDelta ? mergeArrayByKey(rosterState, mapped, x => String(x.nrp || x.id)) : mapped;
                if (typeof applySavedRosterCustomOrder === 'function') {
                    rosterState = applySavedRosterCustomOrder(rosterState);
                }
            }
            return true;
        case 'roster_pic':
            if (rows.length && typeof hydrateRosterPicFromSupabase === 'function') {
                hydrateRosterPicFromSupabase(rows);
            }
            return rows.length > 0;
        case 'master_link_dokumen':
            if (rows.length && typeof hydrateMasterDocLinksFromTable === 'function') {
                hydrateMasterDocLinksFromTable(rows);
            }
            return rows.length > 0;
        case 'pengajuan_permit':
            if (typeof hydratePengajuanPermitFromTable === 'function') {
                hydratePengajuanPermitFromTable(rows, !isDelta);
            }
            return rows.length > 0;
        case 'absensi_harian':
            rows.forEach((r) => {
                if (!r.record_key) return;
                absensiRecordsState[r.record_key] = {
                    mpId: r.mp_id, date: r.tanggal, code: r.code || '-',
                    shift: r.shift || '-', cekin: r.cekin || '', status: r.status || '-', note: r.note || ''
                };
            });
            return rows.length > 0;
        case 'atr_weekly':
            rows.forEach((r) => {
                if (!r.record_key) return;
                atrWeeklyState[r.record_key] = {
                    atr: Number(r.atr ?? 100), nc: Number(r.nc ?? 0),
                    s: Number(r.s ?? 0), i: Number(r.i ?? 0), a: Number(r.a ?? 0),
                    periode: r.periode || ''
                };
            });
            return rows.length > 0;
        case 'atr_monthly':
            rows.forEach((r) => {
                if (!r.record_key) return;
                atrMonthlyState[r.record_key] = {
                    atr: Number(r.atr ?? 100), nc: Number(r.nc ?? 0),
                    s: Number(r.s ?? 0), i: Number(r.i ?? 0), a: Number(r.a ?? 0)
                };
            });
            return rows.length > 0;
        case 'atr_punishment_history':
            if (rows.length || !isDelta) {
                const mapped = rows.map(mapSupabaseToPunishment);
                punishmentHistoryState = isDelta ? mergeArrayByKey(punishmentHistoryState, mapped, x => x.id, true) : mapped;
                if (typeof punishmentHistorySeeded !== 'undefined') punishmentHistorySeeded = true;
            }
            return true;
        case 'kpi_pengawas':
            rows.forEach((r) => {
                if (!r.record_key) return;
                kpiPengawasStore[r.record_key] = {
                    sap: r.sap !== null ? Number(r.sap) : null,
                    closing_rate: r.closing_rate !== null ? Number(r.closing_rate) : null,
                    sqi: r.sqi !== null ? Number(r.sqi) : null,
                    atr_individu: r.atr_individu !== null ? Number(r.atr_individu) : null,
                    atr_anak_asuh: r.atr_anak_asuh !== null ? Number(r.atr_anak_asuh) : null,
                    status: r.status || 'MTD Daily',
                    updatedAt: r.updated_at_label || ''
                };
            });
            return rows.length > 0;
        case 'kpi_pengawas_board':
            if (typeof hydrateKpiPengawasBoardFromSupabase === 'function') {
                hydrateKpiPengawasBoardFromSupabase(rows, !isDelta);
            }
            return rows.length > 0;
        case 'hm_ua_daily':
            rows.forEach((r) => {
                if (!r.record_key) return;
                const prev = hmUaRecordsState[r.record_key];
                const rawNote = r.status_note !== undefined
                    ? String(r.status_note || '').trim().toUpperCase()
                    : String(prev?.status_note || (typeof getLocalHmStatusNote === 'function' ? getLocalHmStatusNote(r.record_key) : '') || '').trim().toUpperCase();
                if (r.status_note !== undefined && typeof writeLocalHmStatusNoteEntry === 'function') {
                    writeLocalHmStatusNoteEntry(r.record_key, rawNote);
                }
                hmUaRecordsState[r.record_key] = {
                    unit: r.unit,
                    date: r.tanggal,
                    shift: r.shift,
                    nrp: r.nrp || '',
                    operator: r.operator_name || prev?.operator || '',
                    hm_start: r.hm_start !== null ? Number(r.hm_start) : null,
                    hm_stop: r.hm_stop !== null ? Number(r.hm_stop) : null,
                    hm_diff: r.hm_diff !== null ? Number(r.hm_diff) : null,
                    hm_aktual: r.hm_aktual !== null ? Number(r.hm_aktual) : null,
                    status_note: rawNote
                };
            });
            return rows.length > 0;
        case 'ua_weekly_upload':
            rows.forEach((r) => {
                if (!r.record_key) return;
                const prev = uaWeeklyUploadState[r.record_key];
                const nextTotal = Number(r.total ?? 0);
                const hasServerDay = r.day_hm !== null && r.day_hm !== undefined && Number.isFinite(Number(r.day_hm));
                const hasServerNight = r.night_hm !== null && r.night_hm !== undefined && Number.isFinite(Number(r.night_hm));
                const keepLocalSplit = !hasServerDay && !hasServerNight && prev && Number(prev.total) === nextTotal && (prev.day_hm !== undefined || prev.night_hm !== undefined);
                uaWeeklyUploadState[r.record_key] = {
                    total: nextTotal,
                    count: Number(r.shift_count ?? 0),
                    ...(hasServerDay || hasServerNight
                        ? { day_hm: hasServerDay ? Number(r.day_hm) : 0, night_hm: hasServerNight ? Number(r.night_hm) : 0 }
                        : (keepLocalSplit ? { day_hm: Number(prev.day_hm || 0), night_hm: Number(prev.night_hm || 0) } : {}))
                };
            });
            return rows.length > 0;
        case 'ua_mtd_upload':
            rows.forEach((r) => {
                if (!r.record_key) return;
                uaMtdUploadState[r.record_key] = {
                    total: Number(r.total ?? 0),
                    days: Number(r.days ?? 0),
                    shifts: Number(r.shifts ?? 0)
                };
            });
            return rows.length > 0;
        case 'rental_bib':
            if (rows.length || !isDelta) {
                const mapped = rows.map((r) => ({
                    id: r.id, _persistedToCloud: true, tanggal: r.tanggal, no_unit: r.no_unit, shift: r.shift || 'Shift 1',
                    hm_awal: Number(r.hm_awal ?? 0), hm_akhir: Number(r.hm_akhir ?? 0),
                    total_hm: Number(r.total_hm ?? 0), hm_charge: Number(r.hm_charge ?? 0),
                    rental_rate: Number(r.rental_rate ?? 0), total: Number(r.total ?? 0),
                    job: r.job || '', operator: r.operator || '', pic_dept: r.pic_dept || ''
                }));
                rentalBibState = isDelta ? mergeArrayByKey(rentalBibState, mapped, x => x.id, true) : mapped;
            }
            return true;
        case 'big_crane_timeframe':
            if (rows.length || !isDelta) {
                const mapped = rows.map((r) => ({
                    id: r.id, no_unit: r.no_unit, user: r.user_dept || '',
                    pekerjaan: r.pekerjaan || '', lokasi: r.lokasi || '',
                    status: r.status || 'Schedule', month: Number(r.month_idx), year: Number(r.year),
                    planning: parseMaybeJson(r.planning, {}),
                    aktual: parseMaybeJson(r.aktual, {})
                }));
                bigCraneTimeframeState = isDelta ? mergeArrayByKey(bigCraneTimeframeState, mapped, x => x.id) : mapped;
            }
            return true;
        case 'operasional_lt_wt':
            if (typeof opsLtWtState !== 'undefined' && (rows.length || !isDelta)) {
                const mapped = rows.map((r, idx) => ({
                    id: `sb-lt-${r.id}`, dedupKey: r.dedup_key || '', no: String(idx + 1), noId: r.no_id || '',
                    timestamp: r.timestamp_raw || '', jenisJob: r.jenis_job || '',
                    plan: r.plan || '', waktu: r.waktu || '', shift: r.shift || '',
                    typeUnit: r.type_unit || '', noUnit: r.no_unit || '',
                    cluster: r.cluster || '', lokasi: r.lokasi || '',
                    hmStart: r.hm_start || '', hmEnd: r.hm_end || '',
                    tglAction: r.tgl_action || '', start: r.start_time || '',
                    end: r.end_time || '', durasi: r.durasi || '', status: r.status || '',
                    temuanKendala: r.temuan_kendala || '', armada: r.armada || '',
                    opt: r.opt || '', mp1: r.mp_1 || '', mp2: r.mp_2 || '',
                    sourceSheet: r.source_sheet || ''
                }));
                const mergedLtWt = isDelta ? mergeArrayByKey(opsLtWtState, mapped, x => x.id, true) : mapped;
                opsLtWtState = typeof dedupOpsLtWtRows === 'function' ? dedupOpsLtWtRows(mergedLtWt) : mergedLtWt;
                window.opsLtWtState = opsLtWtState;
                if (typeof opsStateInitialized !== 'undefined') opsStateInitialized = true;
                if (typeof persistOpsLtWtState === 'function') persistOpsLtWtState();
            }
            return true;
        case 'operasional_lifting':
            if (typeof opsLiftingState !== 'undefined' && (rows.length || !isDelta)) {
                const mapped = rows.map((r, idx) => ({
                    id: `sb-lf-${r.id}`, dedupKey: r.dedup_key || '', no: String(idx + 1), noWo: r.no_wo || '',
                    timestamp: r.timestamp_raw || '', kategori: r.kategori || '',
                    nrpPemohon: r.nrp_pemohon || '', namaPemohon: r.nama_pemohon || '',
                    perusahaan: r.perusahaan || '', departemen: r.departemen || '',
                    section: r.section || '', noWa: r.no_wa || '',
                    tglPelaksanaan: r.tgl_pelaksanaan || '', jamPelaksanaan: r.jam_pelaksanaan || '',
                    shift: r.shift || '', durasiRequest: r.durasi_request || '',
                    lokasiAsal: r.lokasi_asal || '', lokasiTujuan: r.lokasi_tujuan || '',
                    deskripsi: r.deskripsi || '', status: r.status || '',
                    gl: r.gl || '', unit: r.unit || '', operator: r.operator || '',
                    rigger1: r.rigger_1 || '', rigger2: r.rigger_2 || '',
                    jamStartAktual: r.jam_start_aktual || '', jamEndAktual: r.jam_end_aktual || '',
                    durasiAktual: r.durasi_aktual || '', finalInspeksi: r.final_inspeksi || '',
                    kendalaLapangan: r.kendala_lapangan || ''
                }));
                opsLiftingState = isDelta ? mergeArrayByKey(opsLiftingState, mapped, x => x.id, true) : mapped;
                window.opsLiftingState = opsLiftingState;
                if (typeof opsStateInitialized !== 'undefined') opsStateInitialized = true;
                if (typeof persistOpsLiftingState === 'function') persistOpsLiftingState();
            }
            return true;
        default:
            return false;
    }
}

function safeCallView(fnName) {
    try {
        if (typeof window[fnName] === 'function') window[fnName]();
    } catch (_) { /* lewati view yang belum siap */ }
}

function refreshViewsForGroup(group) {
    // Tandai seluruh cache render modul lain agar otomatis diperbarui saat nanti dibuka (lazy render)
    if (typeof window.invalidatePantauRenderCache === 'function') {
        window.invalidatePantauRenderCache();
    }

    const activeSec = typeof currentSection !== 'undefined' ? currentSection : 'informasi';
    const activeSub = typeof currentSubSection !== 'undefined' ? currentSubSection : '';

    if (group === 'beranda') {
        if (activeSec === 'informasi') {
            renderInformasiPreservingComposer();
        } else if (typeof updateInformasiUnreadBadges === 'function') {
            safeCallView('updateInformasiUnreadBadges');
        }
        safeCallView('scheduleMobileUserNotificationCheck');
        return;
    }

    // Pembaruan ringan untuk dropdown master, modal terbuka, & badge sidebar
    if (group === 'core' || group === 'utilitas') {
        safeCallView('syncMasterDropdownOptions');
    }
    if (group === 'core') {
        safeCallView('updateManpowerSyncBadges');
        safeCallView('updateSidebarPermitBadge');
        safeCallView('refreshOpenManpowerDetailModal');
        safeCallView('scheduleMobileUserNotificationCheck');
    }

    // HANYA render ulang 1 halaman yang sedang dilihat pengguna saat ini (bukan 15 halaman tersembunyi sekaligus!)
    if (activeSec === 'informasi') {
        if (group === 'core') renderInformasiPreservingComposer();
    } else if (typeof navigateTo === 'function') {
        navigateTo(activeSec, activeSub || null, {
            skipHistory: true,
            forceRender: true,
            preservePerson: true,
            preserveSidebarDropdowns: true
        });
    }
}

const _pantauRtViewRefreshTimers = new Map();

function scheduleRealtimeViewRefresh(group, delayMs = 220) {
    if (!group) return;
    if (_pantauRtViewRefreshTimers.has(group)) {
        clearTimeout(_pantauRtViewRefreshTimers.get(group));
    }
    const timer = setTimeout(() => {
        _pantauRtViewRefreshTimers.delete(group);
        refreshViewsForGroup(group);
    }, Math.max(80, Number(delayMs) || 220));
    _pantauRtViewRefreshTimers.set(group, timer);
}

function safeRefreshAllPantauViews() {
    ['beranda', 'core', 'performa', 'utilitas', 'operasional'].forEach(refreshViewsForGroup);
}

/**
 * PRIORITAS #1: Sync Beranda (`pusat_informasi` + `pusat_informasi_komentar`) secara super cepat.
 */
async function syncBerandaFromSupabase({ deltaOnly = true, silent = true } = {}) {
    if (!isSupabaseConfigured()) return { ok: false, changed: false };
    const inflightKey = `beranda:${deltaOnly ? 'delta' : 'full'}`;
    if (_pantauInFlightGroups.has(inflightKey)) return _pantauInFlightGroups.get(inflightKey);

    const run = (async () => {
        loadSyncWatermarks();
        // Flush antrean lokal terlebih dahulu agar informasi yang baru dibuat/offline langsung tersimpan ke Supabase
        await flushPendingInformasiToSupabase().catch(() => { });

        const hasLocalInfo = Array.isArray(informasiState) && informasiState.some(it => it && Number(it.id) < 1e12);
        const hasCommentWm = _pantauWatermarks.pusat_informasi_komentar !== undefined && _pantauWatermarks.pusat_informasi_komentar !== null;
        const useDeltaInfo = Boolean(deltaOnly && hasLocalInfo && _pantauWatermarks.pusat_informasi);
        const useDeltaComment = Boolean(deltaOnly && hasLocalInfo && hasCommentWm);

        const fetchPosts = async () => {
            const pickQuery = () => {
                if (_pantauInfoSocialColsSupported && _pantauInfoPhotoColsSupported) return TABLE_SELECT_QUERIES.pusat_informasi;
                if (_pantauInfoSocialColsSupported) return TABLE_SELECT_QUERIES.pusat_informasi_no_photo;
                return TABLE_SELECT_QUERIES.pusat_informasi_fallback;
            };
            try {
                return await supabaseSelect('pusat_informasi', buildDeltaQuery('pusat_informasi', pickQuery(), useDeltaInfo));
            } catch (err) {
                const msg = String(err?.message || '');
                if (msg.includes('column') || msg.includes('42703')) {
                    if (/photo_media_code|photo_url|photo_drive_file_id|photo_name|photos/i.test(msg)) {
                        _pantauInfoPhotoColsSupported = false;
                        try {
                            return await supabaseSelect(
                                'pusat_informasi',
                                buildDeltaQuery('pusat_informasi', TABLE_SELECT_QUERIES.pusat_informasi_no_photo, useDeltaInfo)
                            );
                        } catch (err2) {
                            const msg2 = String(err2?.message || '');
                            if (msg2.includes('column') || msg2.includes('42703')) {
                                _pantauInfoSocialColsSupported = false;
                                return await supabaseSelect(
                                    'pusat_informasi',
                                    buildDeltaQuery('pusat_informasi', TABLE_SELECT_QUERIES.pusat_informasi_fallback, useDeltaInfo)
                                );
                            }
                            throw err2;
                        }
                    }
                    _pantauInfoSocialColsSupported = false;
                    _pantauInfoPhotoColsSupported = false;
                    return await supabaseSelect(
                        'pusat_informasi',
                        buildDeltaQuery('pusat_informasi', TABLE_SELECT_QUERIES.pusat_informasi_fallback, useDeltaInfo)
                    );
                }
                throw err;
            }
        };

        const [postRes, commentRes] = await Promise.allSettled([
            fetchPosts(),
            supabaseSelect(
                'pusat_informasi_komentar',
                buildDeltaQuery('pusat_informasi_komentar', TABLE_SELECT_QUERIES.pusat_informasi_komentar, useDeltaComment)
            )
        ]);

        const posts = (postRes.status === 'fulfilled' && Array.isArray(postRes.value)) ? postRes.value : null;
        const comments = (commentRes.status === 'fulfilled' && Array.isArray(commentRes.value)) ? commentRes.value : null;

        let changed = false;

        if (posts) {
            advanceWatermarkFromRows('pusat_informasi', posts);
            if (!useDeltaInfo) {
                const existingCommentsById = {};
                const pendingLocalPosts = [];
                (informasiState || []).forEach((it) => {
                    if (!it) return;
                    existingCommentsById[it.id] = it.comments || [];
                    if (it._pendingSync || Number(it.id) >= 1e12) {
                        pendingLocalPosts.push(it);
                    }
                });
                const newCommentsByInfo = {};
                (comments || []).forEach((c) => {
                    const mapped = mapSupabaseToInformasiComment(c);
                    if (!newCommentsByInfo[mapped.informasiId]) newCommentsByInfo[mapped.informasiId] = [];
                    newCommentsByInfo[mapped.informasiId].push(mapped);
                });
                const remoteMapped = posts.map((r) => mapSupabaseToInformasi(
                    r,
                    comments ? (newCommentsByInfo[r.id] || []) : (existingCommentsById[r.id] || [])
                ));
                // Pertahankan postingan lokal yang masih pending (belum masuk ke Supabase karena offline/error)
                const stillPending = pendingLocalPosts.filter((lp) => {
                    return !remoteMapped.some((rm) =>
                        Number(rm.id) === Number(lp.id) ||
                        (rm.judul === lp.judul && rm.createdBy === lp.createdBy && rm.createdAtLabel === lp.createdAtLabel)
                    );
                });
                informasiState = [...stillPending, ...remoteMapped];
                changed = true;
            } else if (posts.length > 0) {
                posts.forEach((r) => {
                    const idx = informasiState.findIndex(i => Number(i.id) === Number(r.id));
                    if (idx >= 0) {
                        informasiState[idx] = mapSupabaseToInformasi(r, informasiState[idx].comments || []);
                    } else {
                        const optIdx = informasiState.findIndex(i => Number(i.id) >= 1e12 && i.judul === String(r.judul || '') && i.createdBy === String(r.created_by || ''));
                        if (optIdx >= 0) {
                            informasiState[optIdx] = mapSupabaseToInformasi(r, informasiState[optIdx].comments || []);
                        } else {
                            informasiState.unshift(mapSupabaseToInformasi(r, []));
                        }
                    }
                });
                informasiState.sort((a, b) => Number(b.id) - Number(a.id));
                changed = true;
            }
        }

        if (comments) {
            advanceWatermarkFromRows('pusat_informasi_komentar', comments);
            if (useDeltaComment && comments.length > 0) {
                comments.forEach((c) => {
                    const mapped = mapSupabaseToInformasiComment(c);
                    const target = informasiState.find(i => Number(i.id) === Number(mapped.informasiId));
                    if (!target) return;
                    if (!Array.isArray(target.comments)) target.comments = [];
                    if (!target.comments.some(x => Number(x.id) === Number(mapped.id))) {
                        target.comments.push(mapped);
                        changed = true;
                    }
                });
            }
        }

        _pantauSyncedGroups.add('beranda');
        if (!useDeltaInfo) {
            _pantauWatermarks._berandaFullAt = Date.now();
            saveSyncWatermarks();
        }
        if (changed) {
            persistBerandaCacheNow();
            refreshViewsForGroup('beranda');
            schedulePersistLocalCache();
        } else {
            safeCallView('syncInformasiUnreadBadges');
        }
        return { ok: true, changed };
    })();

    _pantauInFlightGroups.set(inflightKey, run);
    try {
        return await run;
    } finally {
        _pantauInFlightGroups.delete(inflightKey);
    }
}

async function syncTableGroupFromSupabase(group, { deltaOnly = true, forceMaster = false } = {}) {
    if (!isSupabaseConfigured()) return { ok: false, updated: 0 };
    if (!isRoleAllowedForSyncGroup(group)) return { ok: true, updated: 0, skipped: true };
    if (group === 'beranda') return syncBerandaFromSupabase({ deltaOnly });

    const inflightKey = `${group}:${deltaOnly ? 'delta' : 'full'}:${forceMaster ? 'fm' : 'nm'}`;
    if (_pantauInFlightGroups.has(inflightKey)) return _pantauInFlightGroups.get(inflightKey);

    const run = (async () => {
        loadSyncWatermarks();
        const now = Date.now();
        let tables = [];

        if (group === 'core') {
            const masterFresh = !forceMaster &&
                deltaOnly &&
                _pantauWatermarks._masterSavedAt &&
                (now - Number(_pantauWatermarks._masterSavedAt) < PANTAU_MASTER_TTL_MS) &&
                Array.isArray(masterJabatanState) && masterJabatanState.length > 0;
            if (!masterFresh) {
                tables.push('master_jabatan', 'master_perusahaan', 'master_kode_roster', 'master_kode_spi', 'master_tgl_merah');
            }
            tables.push('master_link_dokumen', 'manpower', 'roster_bulanan', 'roster_pic', 'pengajuan_permit', 'kpi_pengawas_board', 'kpi_pengawas');
        } else if (group === 'performa') {
            tables = ['absensi_harian', 'atr_weekly', 'atr_monthly', 'atr_punishment_history'];
        } else if (group === 'utilitas') {
            tables = ['komisioning_unit', 'hm_ua_daily', 'ua_weekly_upload', 'ua_mtd_upload', 'rental_bib', 'big_crane_timeframe', 'operasional_lifting'];
        } else if (group === 'operasional') {
            tables = ['operasional_lt_wt', 'operasional_lifting'];
        }

        if ((group === 'operasional' || group === 'utilitas') && typeof initOperasionalSeState === 'function') {
            initOperasionalSeState();
        }
        if (group === 'core' && typeof ensureDocLinksAndPermitLoaded === 'function') {
            ensureDocLinksAndPermitLoaded();
        }

        const needPeriodicFullCore = group === 'core' && (
            !deltaOnly ||
            !_pantauWatermarks._coreFullAt ||
            (now - Number(_pantauWatermarks._coreFullAt) >= PANTAU_FULL_RECONCILE_TTL_MS)
        );

        const hasLocalDataForTable = (tbl) => {
            if (tbl === 'master_jabatan') return Array.isArray(masterJabatanState) && masterJabatanState.length > 0;
            if (tbl === 'master_perusahaan') return Array.isArray(masterPerusahaanState) && masterPerusahaanState.length > 0;
            if (tbl === 'master_kode_roster') return Array.isArray(masterKodeRosterState) && masterKodeRosterState.length > 0;
            if (tbl === 'master_kode_spi') return Array.isArray(masterKodeSpiState) && masterKodeSpiState.length > 0;
            if (tbl === 'master_tgl_merah') return Array.isArray(masterTglMerahState) && masterTglMerahState.length > 0;
            if (tbl === 'manpower') return Array.isArray(manpowerState) && manpowerState.length > 0;
            if (tbl === 'roster_bulanan') return Array.isArray(rosterState) && rosterState.length > 0;
            if (tbl === 'roster_pic') return typeof rosterPicState !== 'undefined' && Object.keys(rosterPicState || {}).length > 0;
            if (tbl === 'master_link_dokumen') return typeof docLinksConfigState !== 'undefined' && Object.keys(docLinksConfigState || {}).length > 0;
            if (tbl === 'pengajuan_permit') return typeof permitSubmissionsState !== 'undefined' && permitSubmissionsState !== null;
            if (tbl === 'kpi_pengawas_board') return typeof getKpiPengawasBoardMap === 'function' && Object.keys(getKpiPengawasBoardMap()).length > 0;
            if (tbl === 'kpi_pengawas') return typeof kpiPengawasStore !== 'undefined' && Object.keys(kpiPengawasStore).length > 0;
            if (tbl === 'komisioning_unit') return Array.isArray(komisioningState) && komisioningState.length > 0;
            if (tbl === 'atr_punishment_history') return Array.isArray(punishmentHistoryState) && punishmentHistoryState.length > 0;
            if (tbl === 'rental_bib') return Array.isArray(rentalBibState) && rentalBibState.length > 0;
            if (tbl === 'big_crane_timeframe') return Array.isArray(bigCraneTimeframeState) && bigCraneTimeframeState.length > 0;
            if (tbl === 'operasional_lt_wt') return typeof opsLtWtState !== 'undefined' && opsLtWtState.length > 0;
            if (tbl === 'operasional_lifting') return typeof opsLiftingState !== 'undefined' && opsLiftingState.length > 0;
            return _pantauSyncedGroups.has(group);
        };

        const jobs = tables.map((tbl) => {
            const isMaster = tbl.startsWith('master_');
            // True Delta Sync: selama snapshot lokal & watermark sudah ada (dan belum melewati 12 jam rekonsiliasi penuh),
            // hanya tarik baris yang berubah (updated_at > watermark) -> hemat Egress & Log Ingestion 80%+.
            const forceFullTable = !deltaOnly || (isMaster ? forceMaster : needPeriodicFullCore);
            const useDelta = Boolean(!forceFullTable && hasLocalDataForTable(tbl) && _pantauWatermarks[tbl]);
            const isManpowerNonAdmin = tbl === 'manpower' && getActiveRoleTypeForSync() !== 'admin';
            const baseQuery = isManpowerNonAdmin
                ? TABLE_SELECT_QUERIES.manpower_public
                : (tbl === 'roster_bulanan' && !_pantauRosterLokasiSupported)
                    ? TABLE_SELECT_QUERIES.roster_bulanan_fallback
                    : (tbl === 'master_kode_roster' && !_pantauMasterKodeUnitTargetSupported)
                        ? TABLE_SELECT_QUERIES.master_kode_roster_fallback
                        : (tbl === 'komisioning_unit' && !_pantauKomisioningHmTambahanSupported)
                            ? TABLE_SELECT_QUERIES.komisioning_unit_fallback
                            : (tbl === 'ua_weekly_upload' && !_pantauUaWeeklyShiftColsSupported)
                                ? TABLE_SELECT_QUERIES.ua_weekly_upload_fallback
                                : (tbl === 'hm_ua_daily' && !_pantauHmUaDailyStatusNoteSupported)
                                    ? TABLE_SELECT_QUERIES.hm_ua_daily_fallback
                                    : (TABLE_SELECT_QUERIES[tbl] || 'select=*');
            const qs = buildDeltaQuery(tbl, baseQuery, useDelta);
            return supabaseSelect(tbl, qs)
                .catch(async (err) => {
                    const msg = String(err?.message || '');
                    if (tbl === 'roster_bulanan' && _pantauRosterLokasiSupported && (msg.includes('lokasi') || msg.includes('42703') || msg.includes('(400)'))) {
                        _pantauRosterLokasiSupported = false;
                        const fbQs = buildDeltaQuery(tbl, TABLE_SELECT_QUERIES.roster_bulanan_fallback, useDelta);
                        return supabaseSelect(tbl, fbQs);
                    }
                    if (tbl === 'master_kode_roster' && _pantauMasterKodeUnitTargetSupported && (msg.includes('unit_target') || msg.includes('42703') || msg.includes('(400)'))) {
                        _pantauMasterKodeUnitTargetSupported = false;
                        const fbQs = buildDeltaQuery(tbl, TABLE_SELECT_QUERIES.master_kode_roster_fallback, useDelta);
                        return supabaseSelect(tbl, fbQs);
                    }
                    if (tbl === 'komisioning_unit' && _pantauKomisioningHmTambahanSupported && (msg.includes('hm_tambahan') || msg.includes('42703') || msg.includes('(400)'))) {
                        _pantauKomisioningHmTambahanSupported = false;
                        const fbQs = buildDeltaQuery(tbl, TABLE_SELECT_QUERIES.komisioning_unit_fallback, useDelta);
                        return supabaseSelect(tbl, fbQs);
                    }
                    if (tbl === 'ua_weekly_upload' && _pantauUaWeeklyShiftColsSupported && (msg.includes('day_hm') || msg.includes('night_hm') || msg.includes('42703') || msg.includes('(400)'))) {
                        _pantauUaWeeklyShiftColsSupported = false;
                        const fbQs = buildDeltaQuery(tbl, TABLE_SELECT_QUERIES.ua_weekly_upload_fallback, useDelta);
                        return supabaseSelect(tbl, fbQs);
                    }
                    if (tbl === 'hm_ua_daily' && _pantauHmUaDailyStatusNoteSupported && (msg.includes('status_note') || msg.includes('42703') || msg.includes('(400)'))) {
                        _pantauHmUaDailyStatusNoteSupported = false;
                        const fbQs = buildDeltaQuery(tbl, TABLE_SELECT_QUERIES.hm_ua_daily_fallback, useDelta);
                        return supabaseSelect(tbl, fbQs);
                    }
                    throw err;
                })
                .then((rows) => ({ tbl, rows, useDelta }));
        });

        const settled = await Promise.allSettled(jobs);
        let updated = 0;
        let masterSynced = false;

        settled.forEach((st) => {
            if (st.status !== 'fulfilled') return;
            const { tbl, rows, useDelta } = st.value;
            if (applyFetchedTableRows(tbl, rows, useDelta)) updated++;
            if (tbl.startsWith('master_') && Array.isArray(rows)) masterSynced = true;
        });

        if (masterSynced) {
            _pantauWatermarks._masterSavedAt = Date.now();
            saveSyncWatermarks();
        }
        if (group === 'core' && needPeriodicFullCore) {
            _pantauWatermarks._coreFullAt = Date.now();
            saveSyncWatermarks();
        }
        _pantauSyncedGroups.add(group);
        _pantauStaleGroups.delete(group);
        if (updated > 0 || !deltaOnly) {
            refreshViewsForGroup(group);
            if (group === 'core') schedulePersistLocalCache();
        }
        return { ok: true, updated };
    })();

    _pantauInFlightGroups.set(inflightKey, run);
    try {
        return await run;
    } finally {
        _pantauInFlightGroups.delete(inflightKey);
    }
}

function getGroupsNeededForSection(section, subSection = '') {
    const sec = String(section || '').toLowerCase();
    const sub = String(subSection || '').toLowerCase();
    if (sec === 'informasi') return ['beranda'];
    if (sec === 'performa') return ['performa'];
    if (sec === 'utilitas') return ['utilitas'];
    if (sec === 'operasional') return ['operasional'];
    if (sec === 'master') return sub === 'unit' ? ['utilitas'] : [];
    if (sec === 'dashboard') {
        if (sub === 'kpi-pengawas') return ['performa'];
        if (sub === 'dokumen-analisis') return ['utilitas'];
        if (sub === 'big-crane') return ['utilitas'];
        return ['operasional', 'utilitas', 'performa'];
    }
    if (sec === 'searching') return [];
    return [];
}

/**
 * Dipanggil otomatis dari `navigateTo()` di `app-core.js`:
 * memuat grup data modul saat user membuka menu atau bila grup ditandai stale oleh Realtime.
 */
async function ensureSectionSyncedFromSupabase(section, subSection = '') {
    if (!isSupabaseConfigured()) return;
    if (section === 'informasi' || section === 'form-se') {
        if (typeof pullFormSeDeltaFromSupabase === 'function') {
            pullFormSeDeltaFromSupabase({ respectRealtimeCooldown: true }).catch(() => { });
        } else if (typeof pullFormSeFromSupabase === 'function') {
            pullFormSeFromSupabase(false, true).catch(() => { });
        }
    }
    const groups = getGroupsNeededForSection(section, subSection);
    for (const grp of groups) {
        if (!isRoleAllowedForSyncGroup(grp)) continue;
        if (grp === 'beranda') {
            if (!_pantauRtConnected || _pantauStaleGroups.has('beranda')) {
                _pantauStaleGroups.delete('beranda');
                syncBerandaFromSupabase({ deltaOnly: true }).catch(() => { });
            }
            continue;
        }
        if (!_pantauSyncedGroups.has(grp) || _pantauStaleGroups.has(grp)) {
            syncTableGroupFromSupabase(grp, { deltaOnly: true }).catch(() => { });
        }
    }
}

/**
 * Startup Hemat Egress:
 *   1. Hydrate instan dari cache lokal (0 ms)
 *   2. Sambungkan 1 WebSocket Realtime (prioritas Beranda)
 *   3. Sync Beranda (prioritas #1) -> Core (delta) -> Section aktif saat ini saja
 */
async function syncCoreFromSupabase({ forceFull = false } = {}) {
    if (!isSupabaseConfigured()) return { ok: false, source: 'local' };
    try {
        loadSyncWatermarks();
        const now = Date.now();
        const hasCachedBeranda = Array.isArray(informasiState) && informasiState.some(it => it && Number(it.id) < 1e12);
        const berandaFresh = !forceFull &&
            hasCachedBeranda &&
            _pantauWatermarks._berandaFullAt &&
            (now - Number(_pantauWatermarks._berandaFullAt) < PANTAU_FULL_RECONCILE_TTL_MS);
        // Prioritas #1: Beranda (delta bila cache masih segar < 12 jam, full bila pertama kali / lewat TTL)
        await syncBerandaFromSupabase({ deltaOnly: Boolean(berandaFresh) });
        // Prioritas #2: Core (True Delta Sync untuk Manpower, Roster, Permit, KPI Pengawas)
        await syncTableGroupFromSupabase('core', { deltaOnly: !forceFull, forceMaster: forceFull });
        // Prioritas #3: Modul yang sedang terbuka sekarang saja
        if (typeof currentSection !== 'undefined') {
            await ensureSectionSyncedFromSupabase(currentSection, typeof currentSubSection !== 'undefined' ? currentSubSection : '');
        }
        return { ok: true, source: 'supabase' };
    } catch (err) {
        console.warn('Sync core Supabase terkendala:', err);
        return { ok: false, error: err.message };
    }
}

async function bootstrapPantauCloudSync() {
    if (!isSupabaseConfigured()) return;
    const alreadyBootstrapped = _pantauBootstrapped;
    if (!_pantauBootstrapped) {
        _pantauBootstrapped = true;
        hydrateStateFromLocalCache();
    }
    initPantauSupabaseRealtime(alreadyBootstrapped);
    await syncCoreFromSupabase({ forceFull: false });
}

/**
 * Backward-compatible entry point (tombol Refresh header & pemanggil lama).
 * - showFeedback=false: sync hemat (Beranda + Core + section aktif, delta).
 * - showFeedback=true : tombol Refresh manual (cooldown 5 detik, delta sync grup aktif + reconnect Realtime).
 */
async function syncAllFromSupabase(showFeedback = false, options = {}) {
    const syncIcon = document.getElementById('sync-icon');

    if (!isSupabaseConfigured()) {
        if (syncIcon) setTimeout(() => syncIcon.classList.remove('fa-spin'), 300);
        if (showFeedback && typeof showToast === 'function') {
            showToast('Kredensial Supabase belum diisi di index.html · menggunakan data lokal.', 'info');
        }
        return { ok: false, source: 'local' };
    }

    const now = Date.now();
    const forceFull = Boolean(options && options.forceFull);
    if (showFeedback && !forceFull && (now - _pantauLastManualSyncAt) < PANTAU_REFRESH_COOLDOWN_MS) {
        const waitSec = Math.ceil((PANTAU_REFRESH_COOLDOWN_MS - (now - _pantauLastManualSyncAt)) / 1000);
        if (typeof showToast === 'function') {
            showToast(`Data sudah paling mutakhir (Realtime aktif). Tunggu ${waitSec} dtk untuk refresh ulang.`, 'info');
        }
        return { ok: true, throttled: true };
    }
    if (showFeedback) _pantauLastManualSyncAt = now;

    if (syncIcon && showFeedback) syncIcon.classList.add('fa-spin');

    try {
        // Pastikan WebSocket Realtime tersambung
        if (!_pantauRtConnected) initPantauSupabaseRealtime();

        if (!showFeedback && !forceFull) {
            return await syncCoreFromSupabase({ forceFull: false });
        }

        // Refresh manual: sinkron Beranda (full check agar penghapusan tersinkron) + Core delta + grup aktif
        const groupsToSync = new Set(['beranda', 'core']);
        if (typeof currentSection !== 'undefined') {
            getGroupsNeededForSection(currentSection, typeof currentSubSection !== 'undefined' ? currentSubSection : '')
                .forEach(g => groupsToSync.add(g));
        }
        // Tambahkan grup yang memang sudah pernah dibuka user di sesi ini
        _pantauSyncedGroups.forEach(g => groupsToSync.add(g));

        let syncedCount = 0;
        await syncBerandaFromSupabase({ deltaOnly: false });
        if (typeof pullFormSeFromSupabase === 'function') {
            pullFormSeFromSupabase(true, true).catch(() => { });
        }
        syncedCount++;

        const otherGroups = Array.from(groupsToSync).filter(g => g !== 'beranda' && isRoleAllowedForSyncGroup(g));
        const resList = await Promise.allSettled(
            otherGroups.map(g => syncTableGroupFromSupabase(g, { deltaOnly: !forceFull }))
        );
        resList.forEach((r) => {
            if (r.status === 'fulfilled' && r.value?.ok && !r.value?.skipped) syncedCount++;
        });

        if (showFeedback && typeof showToast === 'function') {
            showToast(`Sinkronisasi hemat berhasil (${syncedCount} modul · Realtime ${_pantauRtConnected ? 'ON' : 'Reconnecting'}).`, 'success');
        }
        return { ok: true, source: 'supabase', syncedTables: syncedCount };
    } catch (err) {
        console.error('Sinkronisasi Supabase gagal:', err);
        if (showFeedback && typeof showToast === 'function') {
            showToast('Gagal sinkronisasi ke Supabase · menggunakan data lokal.', 'error');
        }
        return { ok: false, source: 'local', error: err.message };
    } finally {
        if (syncIcon) setTimeout(() => syncIcon.classList.remove('fa-spin'), 400);
    }
}

/* =====================================================================
 * 5. NATIVE SUPABASE REALTIME WEBSOCKET (DUAL-CHANNEL: BROADCAST + PG WAL)
 *    - 1 Koneksi WebSocket ringan (tanpa library eksternal, tanpa polling REST)
 *    - Prioritas utama: Beranda (pusat_informasi & pusat_informasi_komentar)
 *    - Hemat baterai & koneksi: pause otomatis bila tab hidden > 90 detik,
 *      langsung reconnect + delta catch-up Beranda saat tab dibuka kembali.
 * ===================================================================== */

const PANTAU_RT_BROADCAST_TOPIC = 'realtime:pantau-se-broadcast';
const PANTAU_RT_DB_TOPIC = 'realtime:pantau-se-db';
const PANTAU_RT_FORM_SE_DB_TOPIC = 'realtime:pantau-se-form-db';
const PANTAU_RT_HEARTBEAT_MS = 30000;
const PANTAU_RT_ZOMBIE_TIMEOUT_MS = 65000;
const PANTAU_RT_HIDDEN_PAUSE_MS = 5 * 60 * 1000; // Jaga WebSocket tetap hidup hingga 5 menit saat pindah aplikasi sebentar
const PANTAU_RT_FALLBACK_POLL_MS = 60000;
const PANTAU_RT_CATCHUP_MIN_INTERVAL_MS = 5 * 60 * 1000; // Selama WS sehat, tidak perlu tembak REST API < 5 menit

const PANTAU_RT_LEGACY_DB_TABLES = [
    'pusat_informasi', 'pusat_informasi_komentar', 'roster_bulanan', 'roster_pic', 'manpower',
    'komisioning_unit', 'atr_punishment_history', 'kpi_pengawas', 'kpi_pengawas_board',
    'operasional_lt_wt', 'operasional_lifting', 'rental_bib', 'big_crane_timeframe'
];
const PANTAU_RT_EXTRA_DB_TABLES = [
    'master_jabatan', 'master_perusahaan', 'master_kode_roster', 'master_kode_spi', 'master_tgl_merah',
    'master_link_dokumen', 'pengajuan_permit', 'p2h_siaga',
    'roster_daily_log', 'absensi_harian', 'atr_weekly', 'atr_monthly',
    'hm_ua_daily', 'ua_weekly_upload', 'ua_mtd_upload'
];
const PANTAU_RT_DRIVER_TABLES = new Set([
    'pusat_informasi', 'pusat_informasi_komentar', 'roster_bulanan', 'roster_pic',
    'roster_daily_log', 'manpower', 'komisioning_unit', 'p2h_siaga', 'form_se', 'form_se_items', 'form_se_responses',
    'master_jabatan', 'master_perusahaan', 'master_kode_roster', 'master_kode_spi', 'master_tgl_merah'
]);

let _pantauRtSocket = null;
let _pantauRtConnected = false;
let _pantauRtBroadcastJoined = false;
let _pantauRtFormSeDbJoined = false;
let _pantauRtFormSeIncludeResponses = true;
let _pantauRtPgEnabled = true;
let _pantauRtPgSchemaTier = 'full'; // 'full' | 'legacy' | 'off'
let _pantauRtRefSeq = 1;
let _pantauRtHeartbeatTimer = null;
let _pantauRtReconnectTimer = null;
let _pantauRtFallbackTimer = null;
let _pantauRtReconnectAttempt = 0;
let _pantauRtHiddenTimer = null;
let _pantauRtHiddenAt = 0;
let _pantauRtLastMsgAt = 0;
let _pantauRtHasJoinedOnce = false;
let _pantauRtWasDisconnected = false;
let _pantauRtLastCatchupAt = 0;
let _pantauRtStoppedManually = false;
let _pantauRtLifecycleBound = false;
let _pantauPresenceState = {};
const _pantauRtPullTimers = new Map();
const _pantauRtClientId = `pse_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

function isPantauFormSeRealtimeHealthy() {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
    const now = Date.now();
    const wsOpen = Boolean(_pantauRtConnected && _pantauRtSocket && _pantauRtSocket.readyState === WebSocket.OPEN);
    if (!wsOpen) return false;
    const pongFresh = Boolean(_pantauRtLastMsgAt && (now - _pantauRtLastMsgAt) < PANTAU_RT_ZOMBIE_TIMEOUT_MS);
    if (!pongFresh) return false;
    return Boolean(_pantauRtFormSeDbJoined || _pantauRtBroadcastJoined);
}
if (typeof window !== 'undefined') window.isPantauFormSeRealtimeHealthy = isPantauFormSeRealtimeHealthy;

function isPureBuiltInAdminSession() {
    try {
        const session = (typeof getPantauAuthSession === 'function') ? getPantauAuthSession() : null;
        if (!session) return false;
        const type = String(session.type || '').trim().toLowerCase();
        const uname = String(session.username || '').trim().toLowerCase();
        const nrp = String(session.nrp || '').trim().toUpperCase();
        // Akun manpower yang login pakai NRP (walaupun jabatannya Admin/Administrasi) BUKAN pure admin
        if (type === 'manpower' || Boolean(session.mpId)) return false;
        if (nrp && nrp !== 'ADMIN' && /\d/.test(nrp)) return false;
        return type === 'admin' || uname === 'admin' || nrp === 'ADMIN';
    } catch (_) {
        return false;
    }
}
window.isPureBuiltInAdminSession = isPureBuiltInAdminSession;

function getPantauPresenceTrackPayload() {
    try {
        const session = (typeof getPantauAuthSession === 'function') ? getPantauAuthSession() : null;
        if (!session) return null;
        const prof = (typeof getActiveUserProfile === 'function') ? getActiveUserProfile() : null;
        const rawName = String(session.nama || prof?.nama || session.username || '').trim();
        if (!rawName) return null;
        return {
            nama: rawName,
            clientId: _pantauRtClientId
        };
    } catch (_) {
        return null;
    }
}

let _pantauPresenceLastTracked = '';
let _pantauPresenceRetryTimer = null;
const _pantauBroadcastPeers = new Map(); // clientId -> { nama, ts }
const PANTAU_BROADCAST_PEER_TTL_MS = 75000;

function emitPresenceBroadcast(evName, extra = {}) {
    if (!_pantauRtBroadcastJoined || !_pantauRtSocket || _pantauRtSocket.readyState !== WebSocket.OPEN) return false;
    return sendRtFrame({
        topic: PANTAU_RT_BROADCAST_TOPIC,
        event: 'broadcast',
        payload: {
            type: 'broadcast',
            event: evName,
            payload: {
                senderId: _pantauRtClientId,
                ts: Date.now(),
                ...extra
            }
        },
        ref: nextRtRef()
    });
}

function requestPantauPresencePing() {
    const me = getPantauPresenceTrackPayload();
    if (me && me.nama) {
        _pantauBroadcastPeers.set(_pantauRtClientId, { nama: me.nama, ts: Date.now() });
    }
    emitPresenceBroadcast('pantau_presence_ping', { nama: me?.nama || '' });
}
window.requestPantauPresencePing = requestPantauPresencePing;

function trackPantauRealtimePresence(force = false) {
    if (!_pantauRtBroadcastJoined || !_pantauRtSocket || _pantauRtSocket.readyState !== WebSocket.OPEN) return false;
    const payload = getPantauPresenceTrackPayload();
    if (!payload) {
        if (!_pantauPresenceRetryTimer) {
            _pantauPresenceRetryTimer = setTimeout(() => {
                _pantauPresenceRetryTimer = null;
                trackPantauRealtimePresence(true);
            }, 1500);
        }
        return false;
    }
    const sig = `${payload.nama}|${payload.clientId}`;
    _pantauBroadcastPeers.set(_pantauRtClientId, { nama: payload.nama, ts: Date.now() });
    if (!force && _pantauPresenceLastTracked === sig) return true;
    _pantauPresenceLastTracked = sig;

    // Layer 1: Native Supabase Realtime Presence track
    sendRtFrame({
        topic: PANTAU_RT_BROADCAST_TOPIC,
        event: 'presence',
        payload: {
            type: 'presence',
            event: 'track',
            payload
        },
        ref: nextRtRef()
    });

    // Layer 2: Broadcast hello (instan ke seluruh perangkat online & Pure Admin)
    emitPresenceBroadcast('pantau_presence_hello', {
        nama: payload.nama,
        wantReply: isPureBuiltInAdminSession()
    });
    if (typeof syncPureAdminOnlineUsersUi === 'function') syncPureAdminOnlineUsersUi();
    return true;
}
window.trackPantauRealtimePresence = trackPantauRealtimePresence;

function untrackPantauRealtimePresence() {
    if (!_pantauRtBroadcastJoined || !_pantauRtSocket || _pantauRtSocket.readyState !== WebSocket.OPEN) return false;
    return sendRtFrame({
        topic: PANTAU_RT_BROADCAST_TOPIC,
        event: 'presence',
        payload: {
            type: 'presence',
            event: 'untrack'
        },
        ref: nextRtRef()
    });
}
window.untrackPantauRealtimePresence = untrackPantauRealtimePresence;

function getPantauLiveOnlineNames() {
    const namesMap = new Map();
    const now = Date.now();

    // 1. Dari Native Supabase Presence
    Object.values(_pantauPresenceState || {}).forEach((entry) => {
        const metas = Array.isArray(entry?.metas) ? entry.metas : (Array.isArray(entry) ? entry : []);
        metas.forEach((m) => {
            const raw = String(m?.nama || '').trim();
            if (!raw) return;
            const normKey = raw.toUpperCase().replace(/\s+/g, ' ');
            if (!namesMap.has(normKey)) namesMap.set(normKey, raw);
        });
    });

    // 2. Gabungkan dengan Broadcast Live Peers (bersihkan yang sudah kedaluwarsa)
    _pantauBroadcastPeers.forEach((val, cid) => {
        if (cid !== _pantauRtClientId && (now - Number(val?.ts || 0)) > PANTAU_BROADCAST_PEER_TTL_MS) {
            _pantauBroadcastPeers.delete(cid);
            return;
        }
        const raw = String(val?.nama || '').trim();
        if (!raw) return;
        const normKey = raw.toUpperCase().replace(/\s+/g, ' ');
        if (!namesMap.has(normKey)) namesMap.set(normKey, raw);
    });

    // Pastikan diri sendiri yang sedang login selalu tercatat saat socket terbuka
    if (_pantauRtConnected) {
        const me = getPantauPresenceTrackPayload();
        if (me?.nama) {
            const normKey = me.nama.toUpperCase().replace(/\s+/g, ' ');
            if (!namesMap.has(normKey)) namesMap.set(normKey, me.nama);
        }
    }

    return Array.from(namesMap.values()).sort((a, b) => a.localeCompare(b, 'id'));
}
window.getPantauLiveOnlineNames = getPantauLiveOnlineNames;

function applyPantauPresenceState(rawState) {
    _pantauPresenceState = (rawState && typeof rawState === 'object') ? { ...rawState } : {};
    if (typeof syncPureAdminOnlineUsersUi === 'function') syncPureAdminOnlineUsersUi();
}

function applyPantauPresenceDiff(diff) {
    if (!diff || typeof diff !== 'object') return;
    const next = { ...(_pantauPresenceState || {}) };
    if (diff.joins && typeof diff.joins === 'object') {
        Object.keys(diff.joins).forEach((k) => {
            const joinMetas = Array.isArray(diff.joins[k]?.metas) ? diff.joins[k].metas : [];
            const prevMetas = Array.isArray(next[k]?.metas) ? next[k].metas : [];
            const byRef = new Map();
            prevMetas.forEach((m, idx) => byRef.set(m?.phx_ref || `p_${idx}`, m));
            joinMetas.forEach((m, idx) => byRef.set(m?.phx_ref || `j_${idx}`, m));
            next[k] = { metas: Array.from(byRef.values()) };
        });
    }
    if (diff.leaves && typeof diff.leaves === 'object') {
        Object.keys(diff.leaves).forEach((k) => {
            const leaveMetas = Array.isArray(diff.leaves[k]?.metas) ? diff.leaves[k].metas : [];
            const leaveRefs = new Set(leaveMetas.map(m => m?.phx_ref).filter(Boolean));
            const prevMetas = Array.isArray(next[k]?.metas) ? next[k].metas : [];
            if (!leaveRefs.size) {
                delete next[k];
            } else {
                const kept = prevMetas.filter(m => !leaveRefs.has(m?.phx_ref));
                if (kept.length) next[k] = { metas: kept };
                else delete next[k];
            }
        });
    }
    _pantauPresenceState = next;
    if (typeof syncPureAdminOnlineUsersUi === 'function') syncPureAdminOnlineUsersUi();
}

function nextRtRef() {
    _pantauRtRefSeq += 1;
    return String(_pantauRtRefSeq);
}

function getRealtimeWatchTables() {
    const role = getActiveRoleTypeForSync();
    let canAccessKpi = role !== 'karyawan';
    if (!canAccessKpi && typeof getManpowerTeamInfo === 'function') {
        try {
            canAccessKpi = Boolean(getManpowerTeamInfo()?.canAccessKpi);
        } catch (_) { /* ignore */ }
    }
    const pool = _pantauRtPgSchemaTier === 'legacy'
        ? PANTAU_RT_LEGACY_DB_TABLES
        : [...PANTAU_RT_LEGACY_DB_TABLES, ...PANTAU_RT_EXTRA_DB_TABLES];
    if (role === 'karyawan' && !canAccessKpi) {
        return pool.filter(tbl => PANTAU_RT_DRIVER_TABLES.has(tbl));
    }
    return pool;
}

function buildRealtimeWsUrl() {
    const cfg = getPantauSeConfig();
    if (!cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY) return '';
    const wsBase = cfg.SUPABASE_URL.replace(/^https:\/\//i, 'wss://').replace(/^http:\/\//i, 'ws://');
    return `${wsBase}/realtime/v1/websocket?apikey=${encodeURIComponent(cfg.SUPABASE_ANON_KEY)}&vsn=1.0.0`;
}

function sendRtFrame(obj) {
    if (!_pantauRtSocket || _pantauRtSocket.readyState !== WebSocket.OPEN) return false;
    try {
        _pantauRtSocket.send(JSON.stringify(obj));
        return true;
    } catch (_) {
        return false;
    }
}

function extractRealtimeRecordKey(record) {
    if (!record || typeof record !== 'object') return '';
    const key = record.id ?? record.nrp ?? record.no_unit ?? record.record_key ?? record.submenu_key ?? record.kode ?? record.nama ?? '';
    return String(key || '').trim();
}

/**
 * Kirim event perubahan ringan via Supabase Broadcast (<100ms ke semua user online)
 * sekaligus menandai local write agar tab pengirim tidak melakukan double-pull dari WAL.
 */
function emitPantauRealtimeBroadcast(table, op, data) {
    const cleanTable = String(table || '');
    const cleanOp = String(op || 'UPDATE').toUpperCase();
    const recKey = cleanOp === 'REFRESH' ? '*' : (extractRealtimeRecordKey(data) || '*');
    if (cleanTable) markLocalRecentWrite(cleanTable, recKey);

    if (!_pantauRtBroadcastJoined || !_pantauRtSocket || _pantauRtSocket.readyState !== WebSocket.OPEN) return false;
    let payloadData = data;
    if (cleanTable === 'manpower' && payloadData && typeof payloadData === 'object' && !Array.isArray(payloadData) && Object.prototype.hasOwnProperty.call(payloadData, 'password')) {
        payloadData = { ...payloadData };
        delete payloadData.password;
    }
    const safeData = sanitizeSupabasePayloadNoPhotos(payloadData, `rt:${cleanTable}`);
    return sendRtFrame({
        topic: PANTAU_RT_BROADCAST_TOPIC,
        event: 'broadcast',
        payload: {
            type: 'broadcast',
            event: 'pantau_change',
            payload: {
                senderId: _pantauRtClientId,
                table: cleanTable,
                op: cleanOp,
                data: safeData,
                ts: Date.now()
            }
        },
        ref: nextRtRef()
    });
}

function getRealtimeTableGroup(table) {
    if (table === 'pusat_informasi' || table === 'pusat_informasi_komentar') return 'beranda';
    if (table.startsWith('master_') || table === 'manpower' || table === 'roster_bulanan' || table === 'roster_pic' || table === 'pengajuan_permit' || table === 'kpi_pengawas' || table === 'kpi_pengawas_board') return 'core';
    if (table === 'absensi_harian' || table === 'atr_weekly' || table === 'atr_monthly' || table === 'atr_punishment_history') return 'performa';
    if (table === 'komisioning_unit' || table === 'hm_ua_daily' || table === 'ua_weekly_upload' || table === 'ua_mtd_upload' || table === 'rental_bib' || table === 'big_crane_timeframe') return 'utilitas';
    if (table === 'operasional_lt_wt' || table === 'operasional_lifting') return 'operasional';
    return '';
}

function isSyncGroupCurrentlyViewed(group) {
    if (!group || typeof currentSection === 'undefined') return false;
    const needed = getGroupsNeededForSection(currentSection, typeof currentSubSection !== 'undefined' ? currentSubSection : '');
    if (needed.includes(group)) return true;
    if (group === 'core' && (currentSection === 'manpower' || currentSection === 'roster' || currentSection === 'master')) return true;
    return false;
}

async function syncKomisioningUnitQuickFromSupabase() {
    if (!isSupabaseConfigured()) return false;
    try {
        loadSyncWatermarks();
        const hasLocal = Array.isArray(komisioningState) && komisioningState.length > 0 && Boolean(_pantauWatermarks.komisioning_unit);
        const qs = buildDeltaQuery('komisioning_unit', TABLE_SELECT_QUERIES.komisioning_unit, hasLocal);
        const rows = await supabaseSelect('komisioning_unit', qs);
        if (Array.isArray(rows) && applyFetchedTableRows('komisioning_unit', rows, hasLocal)) {
            safeCallView('syncMasterDropdownOptions');
            safeCallView('renderMasterUnitTable');
            safeCallView('renderMasterDataAll');
            safeCallView('renderMasterDataSection');
            safeCallView('renderKomisioningTable');
            safeCallView('renderHmUaTables');
            safeCallView('renderDokumenAnalisis');
            safeCallView('renderRosterTable');
            safeCallView('renderRosterDailyView');
            safeCallView('renderAllKpiSeSubDashboards');
            schedulePersistLocalCache();
            return true;
        }
    } catch (_) { /* ignore */ }
    return false;
}

/**
 * Trigger penarikan data otoritatif ter-debounce saat Supabase Realtime / Broadcast memberi sinyal perubahan.
 */
function scheduleRealtimeTablePull(table, needFullCheck = false) {
    if (!table || !isSupabaseConfigured()) return;
    let bucket = table;
    if (table === 'pusat_informasi' || table === 'pusat_informasi_komentar') bucket = needFullCheck ? 'beranda_full' : 'beranda';
    else if (table.startsWith('master_')) bucket = 'core_master';
    else if (table === 'manpower' || table === 'roster_bulanan' || table === 'roster_pic' || table === 'pengajuan_permit' || table === 'kpi_pengawas' || table === 'kpi_pengawas_board') bucket = 'core';
    else if (table === 'komisioning_unit') bucket = 'komisioning_unit';
    else if (table === 'roster_daily_log') bucket = 'roster_daily_log';
    else {
        const grp = getRealtimeTableGroup(table);
        if (!grp) return;
        if (!_pantauSyncedGroups.has(grp) && !isSyncGroupCurrentlyViewed(grp)) {
            _pantauStaleGroups.add(grp);
            return;
        }
        bucket = grp;
    }

    if (_pantauRtPullTimers.has(bucket)) {
        clearTimeout(_pantauRtPullTimers.get(bucket));
    }
    const timer = setTimeout(() => {
        _pantauRtPullTimers.delete(bucket);
        if (bucket === 'beranda' || bucket === 'beranda_full') {
            syncBerandaFromSupabase({ deltaOnly: bucket !== 'beranda_full' }).catch(() => { });
        } else if (bucket === 'core_master') {
            _pantauWatermarks._masterSavedAt = 0;
            syncTableGroupFromSupabase('core', { deltaOnly: true, forceMaster: true }).catch(() => { });
        } else if (bucket === 'core') {
            syncTableGroupFromSupabase('core', { deltaOnly: true, forceMaster: false }).catch(() => { });
        } else if (bucket === 'komisioning_unit') {
            if (_pantauSyncedGroups.has('utilitas')) {
                syncTableGroupFromSupabase('utilitas', { deltaOnly: true }).catch(() => { });
            } else {
                syncKomisioningUnitQuickFromSupabase().catch(() => { });
            }
        } else if (bucket === 'roster_daily_log') {
            if (typeof ensureRosterDailyCloudHydrated === 'function') {
                ensureRosterDailyCloudHydrated(true).catch(() => { });
            }
        } else {
            syncTableGroupFromSupabase(bucket, { deltaOnly: !needFullCheck }).catch(() => { });
        }
    }, 320);
    _pantauRtPullTimers.set(bucket, timer);
}

/**
 * Catch-up otomatis saat HP dibuka kembali dari sleep/background, saat jaringan pulih, atau saat WebSocket reconnect.
 */
async function syncForegroundCatchupFromSupabase(reason = 'resume', forceFullCheck = false) {
    if (!isSupabaseConfigured()) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

    const now = Date.now();
    const bypassCooldown = reason === 'online' || reason === 'ws_reconnect';
    if (!bypassCooldown && (now - _pantauRtLastCatchupAt) < 15000) return;
    _pantauRtLastCatchupAt = now;

    const tasks = [];
    tasks.push(syncBerandaFromSupabase({ deltaOnly: !forceFullCheck }).catch(() => { }));
    tasks.push(syncTableGroupFromSupabase('core', { deltaOnly: !forceFullCheck, forceMaster: forceFullCheck }).catch(() => { }));
    if (forceFullCheck) {
        if (typeof pullFormSeFromSupabase === 'function') {
            tasks.push(pullFormSeFromSupabase(true, true).catch(() => { }));
        }
    } else if (typeof pullFormSeDeltaFromSupabase === 'function') {
        tasks.push(pullFormSeDeltaFromSupabase({
            bypassCooldown: reason === 'online' || reason === 'ws_reconnect',
            respectRealtimeCooldown: reason !== 'online' && reason !== 'ws_reconnect'
        }).catch(() => { }));
    } else if (typeof pullFormSeFromSupabase === 'function') {
        tasks.push(pullFormSeFromSupabase(false, true).catch(() => { }));
    }

    // Hanya sinkronkan grup dari halaman yang SEDANG DILIHAT; grup lain yang pernah dibuka cukup ditandai stale
    const activeViewedGroups = new Set();
    if (typeof currentSection !== 'undefined') {
        getGroupsNeededForSection(currentSection, typeof currentSubSection !== 'undefined' ? currentSubSection : '')
            .forEach(g => activeViewedGroups.add(g));
    }
    _pantauSyncedGroups.forEach((g) => {
        if (g !== 'beranda' && g !== 'core' && !activeViewedGroups.has(g)) {
            _pantauStaleGroups.add(g);
        }
    });

    activeViewedGroups.forEach((g) => {
        if (g === 'beranda' || g === 'core' || !isRoleAllowedForSyncGroup(g)) return;
        tasks.push(syncTableGroupFromSupabase(g, { deltaOnly: !forceFullCheck }).catch(() => { }));
    });

    if (typeof ensureRosterDailyCloudHydrated === 'function' && typeof currentSection !== 'undefined' && currentSection === 'roster') {
        tasks.push(ensureRosterDailyCloudHydrated(true).catch(() => { }));
    }

    await Promise.allSettled(tasks);
}

function renderInformasiPreservingComposer() {
    let activeInputId = '';
    let activeInputVal = '';
    let selStart = null;
    let selEnd = null;
    const prevScrollEl = document.getElementById('info-chat-scroll-body');
    const prevScrollTop = prevScrollEl ? prevScrollEl.scrollTop : null;
    const wasNearBottom = prevScrollEl
        ? (prevScrollEl.scrollHeight - prevScrollEl.scrollTop - prevScrollEl.clientHeight) < 80
        : false;
    const activeEl = document.activeElement;
    if (activeEl && activeEl.id && activeEl.id.startsWith('info-comment-input-')) {
        activeInputId = activeEl.id;
        activeInputVal = activeEl.value;
        selStart = activeEl.selectionStart;
        selEnd = activeEl.selectionEnd;
    }
    safeCallView('renderInformasiSection');
    safeCallView('syncInformasiUnreadBadges');
    const nextScrollEl = document.getElementById('info-chat-scroll-body');
    if (nextScrollEl && prevScrollTop !== null) {
        nextScrollEl.scrollTop = wasNearBottom ? nextScrollEl.scrollHeight : prevScrollTop;
    }
    if (activeInputId) {
        const nextEl = document.getElementById(activeInputId);
        if (nextEl) {
            nextEl.value = activeInputVal;
            nextEl.focus();
            try {
                if (selStart !== null && selEnd !== null) nextEl.setSelectionRange(selStart, selEnd);
            } catch (_) { /* ignore */ }
        }
    }
}

function applyRealtimeTableEvent(table, op, record, oldRecord = null, sourceChannel = 'broadcast') {
    const cleanOp = String(op || '').toUpperCase();
    const recKey = extractRealtimeRecordKey(record) || extractRealtimeRecordKey(oldRecord);
    if (sourceChannel === 'postgres_changes' && (isLocalBulkWriteMuted(table) || (recKey && isLocalRecentWrite(table, recKey, 5000)) || isLocalRecentWrite(table, '*', 2500))) {
        return;
    }

    // 1. PRIORITAS UTAMA: BERANDA — POSTINGAN INFORMASI
    if (table === 'pusat_informasi') {
        if (cleanOp === 'DELETE') {
            const delId = Number(record?.id || oldRecord?.id);
            if (!delId) return;
            const beforeLen = informasiState.length;
            informasiState = informasiState.filter(i => Number(i.id) !== delId);
            if (typeof activeInfoChatId !== 'undefined' && Number(activeInfoChatId) === delId) {
                activeInfoChatId = null;
            }
            if (informasiState.length !== beforeLen) {
                renderInformasiPreservingComposer();
                schedulePersistLocalCache();
            }
            return;
        }
        if (cleanOp === 'PATCH_SOCIAL' && record?.id) {
            const target = informasiState.find(i => Number(i.id) === Number(record.id));
            if (!target) return;
            if (Array.isArray(record.likes)) target.likes = record.likes;
            if (record.reactions && typeof record.reactions === 'object') target.reactions = record.reactions;
            if (record.shares !== undefined) target.shares = Number(record.shares) || 0;
            renderInformasiPreservingComposer();
            schedulePersistLocalCache();
            return;
        }
        if (!record || !record.id) return;
        const numId = Number(record.id);
        updateTableWatermark('pusat_informasi', record.updated_at || record.created_at || new Date().toISOString());

        const existingIdx = informasiState.findIndex(i => Number(i.id) === numId);
        if (existingIdx >= 0) {
            informasiState[existingIdx] = mapSupabaseToInformasi(record, informasiState[existingIdx].comments || []);
            renderInformasiPreservingComposer();
            schedulePersistLocalCache();
            return;
        }

        // Cek apakah ada post optimistic sementara (id >= 1e12) milik author ini dengan judul sama
        const optIdx = informasiState.findIndex(i => Number(i.id) >= 1e12 && i.judul === String(record.judul || '') && i.createdBy === String(record.created_by || ''));
        if (optIdx >= 0) {
            informasiState[optIdx] = mapSupabaseToInformasi(record, informasiState[optIdx].comments || []);
        } else {
            const mapped = mapSupabaseToInformasi(record, []);
            informasiState.unshift(mapped);
            informasiState.sort((a, b) => Number(b.id) - Number(a.id));

            // Notifikasi real-time cepat untuk audiens bila bukan dibuat oleh tab ini sendiri
            if (!isLocalRecentWrite('pusat_informasi', numId)) {
                try {
                    const prof = typeof getActiveUserProfile === 'function' ? getActiveUserProfile() : null;
                    const visible = !prof || typeof isInfoVisibleToProfile !== 'function' || isInfoVisibleToProfile(mapped, prof);
                    if (visible) {
                        if (typeof showToast === 'function') {
                            const shortTitle = mapped.judul.length > 52 ? `${mapped.judul.slice(0, 52)}...` : mapped.judul;
                            showToast(`Info baru [${mapped.kategori}]: ${shortTitle}`, 'info');
                        }
                        if (typeof notifyMobileNewBerandaPost === 'function') {
                            notifyMobileNewBerandaPost(mapped);
                        }
                    }
                } catch (_) { /* ignore */ }
            }
        }
        renderInformasiPreservingComposer();
        schedulePersistLocalCache();
        return;
    }

    // 2. PRIORITAS UTAMA: BERANDA — KOMENTAR / CHAT OBROLAN
    if (table === 'pusat_informasi_komentar') {
        if (cleanOp === 'DELETE') {
            const delId = Number(record?.id || oldRecord?.id);
            const infoId = Number(record?.informasi_id || oldRecord?.informasi_id);
            if (!delId) return;
            const target = infoId
                ? informasiState.find(i => Number(i.id) === infoId)
                : informasiState.find(i => Array.isArray(i.comments) && i.comments.some(c => Number(c.id) === delId));
            if (target && Array.isArray(target.comments)) {
                target.comments = target.comments.filter(c => Number(c.id) !== delId);
                renderInformasiPreservingComposer();
                schedulePersistLocalCache();
            }
            return;
        }
        if (!record || !record.id) return;
        const mapped = mapSupabaseToInformasiComment(record);
        updateTableWatermark('pusat_informasi_komentar', mapped.id);
        const target = informasiState.find(i => Number(i.id) === Number(mapped.informasiId));
        if (!target) {
            scheduleRealtimeTablePull('pusat_informasi_komentar', true);
            return;
        }
        if (!Array.isArray(target.comments)) target.comments = [];
        const dupIdx = target.comments.findIndex(c => Number(c.id) === Number(mapped.id));
        if (dupIdx >= 0) {
            target.comments[dupIdx] = mapped;
        } else {
            const optIdx = target.comments.findIndex(c => Number(c.id) >= 1e12 && c.authorKey === mapped.authorKey && c.text === mapped.text);
            if (optIdx >= 0) target.comments[optIdx] = mapped;
            else target.comments.push(mapped);
        }
        renderInformasiPreservingComposer();
        schedulePersistLocalCache();
        return;
    }

    // 3. MASTER DATA, ROSTER BULANAN, ROSTER PIC, & ROSTER DAILY LOG
    if (table === 'master_jabatan' || table === 'master_perusahaan' || table === 'master_kode_roster' || table === 'master_kode_spi' || table === 'master_tgl_merah') {
        _pantauWatermarks._masterSavedAt = 0;
        scheduleRealtimeTablePull(table, true);
        return;
    }

    if (table === 'roster_daily_log') {
        if (typeof applyRealtimeRosterDailyLogEvent === 'function' && record) {
            applyRealtimeRosterDailyLogEvent(cleanOp, record || oldRecord);
        } else if (cleanOp === 'REFRESH' || !record) {
            scheduleRealtimeTablePull('roster_daily_log', true);
        }
        return;
    }

    if (table === 'roster_bulanan') {
        if (cleanOp === 'REFRESH') {
            scheduleRealtimeTablePull('roster_bulanan', true);
            return;
        }
        if (cleanOp === 'DELETE') {
            const nrp = String(record?.nrp || oldRecord?.nrp || '').trim();
            const delId = Number(record?.id || oldRecord?.id);
            if (nrp || delId) {
                rosterState = rosterState.filter(r => nrp ? String(r.nrp || '').trim() !== nrp : Number(r.id) !== delId);
                safeCallView('renderRosterTable');
                safeCallView('renderRosterPersonalCalendar');
                safeCallView('renderRosterDailyView');
                if (typeof currentSection !== 'undefined' && currentSection === 'form-se') safeCallView('renderFormSeSection');
                schedulePersistLocalCache();
            } else if (sourceChannel === 'postgres_changes') {
                scheduleRealtimeTablePull('roster_bulanan', true);
            }
            return;
        }
        if (record && record.nrp) {
            advanceWatermarkFromRows('roster_bulanan', [record]);
            const mapped = mapSupabaseToRoster(record);
            rosterState = mergeArrayByKey(rosterState, [mapped], x => String(x.nrp || x.id));
            if (typeof applySavedRosterCustomOrder === 'function') {
                rosterState = applySavedRosterCustomOrder(rosterState);
            }
            _pantauCoreBurstCounts.roster_bulanan = (_pantauCoreBurstCounts.roster_bulanan || 0) + 1;
            if (_pantauCoreBurstTimers.roster_bulanan) clearTimeout(_pantauCoreBurstTimers.roster_bulanan);
            if (_pantauCoreBurstCounts.roster_bulanan <= 5) {
                safeCallView('renderRosterTable');
                safeCallView('renderRosterPersonalCalendar');
                safeCallView('renderRosterDailyView');
                if (typeof currentSection !== 'undefined' && currentSection === 'form-se') safeCallView('renderFormSeSection');
                schedulePersistLocalCache();
            }
            _pantauCoreBurstTimers.roster_bulanan = setTimeout(() => {
                const count = _pantauCoreBurstCounts.roster_bulanan || 0;
                _pantauCoreBurstCounts.roster_bulanan = 0;
                _pantauCoreBurstTimers.roster_bulanan = null;
                if (count > 5) {
                    safeCallView('renderRosterTable');
                    safeCallView('renderRosterPersonalCalendar');
                    safeCallView('renderRosterDailyView');
                    if (typeof currentSection !== 'undefined' && currentSection === 'form-se') safeCallView('renderFormSeSection');
                    schedulePersistLocalCache();
                }
            }, 600);
        } else if (sourceChannel === 'postgres_changes') {
            scheduleRealtimeTablePull('roster_bulanan');
        }
        return;
    }

    if (table === 'p2h_siaga') {
        if (typeof hydrateP2hRealtimeEvent === 'function') {
            hydrateP2hRealtimeEvent(cleanOp, record, oldRecord);
        }
        return;
    }

    if (table === 'form_se' || table === 'form_se_items' || table === 'form_se_responses') {
        if (typeof hydrateFormSeRealtimeEvent === 'function') {
            hydrateFormSeRealtimeEvent(table, cleanOp, record, oldRecord);
        }
        return;
    }

    if (table === 'master_link_dokumen') {
        if (record && record.doc_key && typeof hydrateMasterDocLinksFromTable === 'function') {
            hydrateMasterDocLinksFromTable([record]);
            safeCallView('renderMasterDocLinksTab');
            safeCallView('renderProfilSection');
            safeCallView('renderGlobalSearchResults');
        } else if (sourceChannel === 'postgres_changes') {
            scheduleRealtimeTablePull('master_link_dokumen', true);
        }
        return;
    }

    if (table === 'pengajuan_permit') {
        if (cleanOp === 'DELETE') {
            const delKey = String(record?.sub_key || oldRecord?.sub_key || '').trim();
            if (delKey && typeof removePermitSubmissionLocalByFullKey === 'function') {
                removePermitSubmissionLocalByFullKey(delKey);
            }
        } else if (record && record.sub_key && typeof hydratePengajuanPermitFromTable === 'function') {
            hydratePengajuanPermitFromTable([record], false);
        }
        safeCallView('renderManpowerPengajuanPermitTab');
        safeCallView('renderProfilSection');
        return;
    }

    if (table === 'roster_pic') {
        const subKey = String(record?.submenu_key || oldRecord?.submenu_key || '').trim();
        if (subKey.startsWith('__cfg_')) {
            if (cleanOp === 'DELETE') {
                if (typeof removePermitSubmissionLocalByFullKey === 'function') {
                    removePermitSubmissionLocalByFullKey(subKey);
                }
            } else if (record && typeof hydrateDocumentLinkAndPermitRecords === 'function') {
                hydrateDocumentLinkAndPermitRecords([record]);
            }
            safeCallView('renderMasterDocLinksTab');
            safeCallView('renderManpowerPengajuanPermitTab');
            safeCallView('renderProfilSection');
            safeCallView('renderGlobalSearchResults');
            return;
        }
        if (record && record.submenu_key && typeof hydrateRosterPicFromSupabase === 'function') {
            advanceWatermarkFromRows('roster_pic', [record]);
            hydrateRosterPicFromSupabase([record]);
            safeCallView('renderRosterLegend');
            safeCallView('renderRosterTable');
        } else if (cleanOp === 'REFRESH' || !record) {
            scheduleRealtimeTablePull('roster_pic', true);
        }
        return;
    }

    // 4. MANPOWER (termasuk live refresh modal Detail Data & Profil)
    if (table === 'manpower') {
        if (cleanOp === 'REFRESH') {
            scheduleRealtimeTablePull('manpower', true);
            return;
        }
        if (cleanOp === 'PATCH_MEDIA' && record?.nrp) {
            const mp = manpowerState.find(m => String(m.nrp || '').trim() === String(record.nrp).trim());
            if (mp) {
                mp.media_links = sanitizeMediaLinksMap(record.media_links || {});
                safeCallView('renderManpowerTable');
                safeCallView('refreshOpenManpowerDetailModal');
                safeCallView('renderDokumenAnalisis');
                safeCallView('renderProfilSection');
                schedulePersistLocalCache();
            } else {
                scheduleRealtimeTablePull('manpower');
            }
            return;
        }
        if (cleanOp === 'DELETE') {
            const nrp = String(record?.nrp || oldRecord?.nrp || '').trim();
            const delId = Number(record?.id || oldRecord?.id);
            if (nrp || delId) {
                manpowerState = manpowerState.filter(m => (nrp ? String(m.nrp) !== nrp : Number(m.id) !== delId));
                scheduleRealtimeViewRefresh('core');
                schedulePersistLocalCache();
            } else if (sourceChannel === 'postgres_changes') {
                scheduleRealtimeTablePull('manpower', true);
            }
            return;
        }
        if (record && record.nrp) {
            advanceWatermarkFromRows('manpower', [record]);
            const mapped = mapSupabaseToManpower(record);
            manpowerState = mergeArrayByKey(manpowerState, [mapped], x => String(x.nrp || x.id));
            _pantauCoreBurstCounts.manpower = (_pantauCoreBurstCounts.manpower || 0) + 1;
            if (_pantauCoreBurstTimers.manpower) clearTimeout(_pantauCoreBurstTimers.manpower);
            if (_pantauCoreBurstCounts.manpower <= 5) {
                scheduleRealtimeViewRefresh('core');
                schedulePersistLocalCache();
            }
            _pantauCoreBurstTimers.manpower = setTimeout(() => {
                const count = _pantauCoreBurstCounts.manpower || 0;
                _pantauCoreBurstCounts.manpower = 0;
                _pantauCoreBurstTimers.manpower = null;
                if (count > 5) {
                    scheduleRealtimeViewRefresh('core');
                    schedulePersistLocalCache();
                }
            }, 600);
        } else if (sourceChannel === 'postgres_changes') {
            scheduleRealtimeTablePull('manpower');
        }
        return;
    }

    // 4B. KPI PENGAWAS & PAPAN GL
    if (table === 'kpi_pengawas') {
        if (cleanOp === 'REFRESH') {
            scheduleRealtimeTablePull('kpi_pengawas', true);
            return;
        }
        if (cleanOp === 'DELETE') {
            const delKey = String(record?.record_key || oldRecord?.record_key || '').trim();
            if (delKey && typeof kpiPengawasStore !== 'undefined' && kpiPengawasStore[delKey]) {
                delete kpiPengawasStore[delKey];
            }
            safeCallView('renderInputKpiPengawasTable');
            safeCallView('renderDashboardKpiPengawas');
            schedulePersistLocalCache();
            return;
        }
        if (record && record.record_key) {
            applyFetchedTableRows('kpi_pengawas', [record], true);
            safeCallView('renderInputKpiPengawasTable');
            safeCallView('renderDashboardKpiPengawas');
            schedulePersistLocalCache();
        } else if (sourceChannel === 'postgres_changes') {
            scheduleRealtimeTablePull('kpi_pengawas');
        }
        return;
    }

    if (table === 'kpi_pengawas_board') {
        if (window._kpiGlCardDragActive || isLocalRecentWrite('kpi_pengawas_board', 'batch', 6000)) {
            return;
        }
        if (cleanOp === 'REFRESH') {
            scheduleRealtimeTablePull('kpi_pengawas_board', true);
            return;
        }
        if (record && (record.nrp || record.mp_id)) {
            const recKey = String(record.nrp || record.mp_id || '').trim().toLowerCase();
            if (recKey && isLocalRecentWrite('kpi_pengawas_board', recKey, 6000)) {
                return;
            }
            applyFetchedTableRows('kpi_pengawas_board', [record], true);
            safeCallView('renderInputKpiPengawasTable');
            safeCallView('renderDashboardKpiPengawas');
            schedulePersistLocalCache();
        } else if (sourceChannel === 'postgres_changes') {
            scheduleRealtimeTablePull('kpi_pengawas_board');
        }
        return;
    }

    // 4C. MASTER UNIT & KOMISIONING UNIT (SELALU AKTIF AGAR MASTER UNIT & ROSTER TETAP REALTIME)
    if (table === 'komisioning_unit') {
        if (cleanOp === 'REFRESH') {
            scheduleRealtimeTablePull('komisioning_unit', true);
            return;
        }
        const unitCode = String(record?.no_unit || oldRecord?.no_unit || '').trim();
        const delId = Number(record?.id || oldRecord?.id);
        if (cleanOp === 'DELETE' && (unitCode || delId)) {
            komisioningState = komisioningState.filter(u => unitCode ? String(u.no_unit) !== unitCode : Number(u.id) !== delId);
        } else if (record && record.no_unit) {
            advanceWatermarkFromRows('komisioning_unit', [record]);
            komisioningState = mergeArrayByKey(komisioningState, [mapSupabaseToKomisioning(record)], x => String(x.no_unit));
        } else if (sourceChannel === 'postgres_changes') {
            scheduleRealtimeTablePull('komisioning_unit');
            return;
        }
        scheduleRealtimeViewRefresh('utilitas');
        schedulePersistLocalCache();
        return;
    }

    // 5. MODUL LAZY (langsung terupdate bila aktif / pernah dimuat; tandai stale bila belum pernah dibuka)
    const lazyGrp = getRealtimeTableGroup(table);
    if (!lazyGrp) return;
    const isLazyActive = _pantauSyncedGroups.has(lazyGrp) || isSyncGroupCurrentlyViewed(lazyGrp);
    if (!isLazyActive) {
        _pantauStaleGroups.add(lazyGrp);
        return;
    }

    if (table === 'absensi_harian') {
        if (cleanOp === 'REFRESH') {
            scheduleRealtimeTablePull(table, true);
            return;
        }
        if (cleanOp === 'DELETE') {
            const delKey = String(record?.record_key || oldRecord?.record_key || '').trim();
            if (delKey && typeof absensiRecordsState !== 'undefined' && absensiRecordsState[delKey]) {
                delete absensiRecordsState[delKey];
                scheduleRealtimeViewRefresh('performa');
            }
            return;
        }
        if (record && record.record_key) {
            applyFetchedTableRows('absensi_harian', [record], true);
            scheduleRealtimeViewRefresh('performa');
        } else if (sourceChannel === 'postgres_changes') {
            scheduleRealtimeTablePull(table);
        }
        return;
    }

    if (table === 'atr_punishment_history') {
        if (cleanOp === 'DELETE') {
            const delId = Number(record?.id || oldRecord?.id);
            if (delId) {
                punishmentHistoryState = punishmentHistoryState.filter(p => Number(p.id) !== delId);
                scheduleRealtimeViewRefresh('performa');
            }
            return;
        }
        if (record && record.id) {
            advanceWatermarkFromRows('atr_punishment_history', [record]);
            const mapped = mapSupabaseToPunishment(record);
            punishmentHistoryState = mergeArrayByKey(punishmentHistoryState, [mapped], x => x.id, true);
            scheduleRealtimeViewRefresh('performa');
        } else if (cleanOp === 'REFRESH' || sourceChannel === 'postgres_changes') {
            scheduleRealtimeTablePull(table);
        }
        return;
    }

    if (table === 'atr_weekly' || table === 'atr_monthly') {
        if (cleanOp === 'REFRESH') {
            scheduleRealtimeTablePull(table, true);
            return;
        }
        if (record && record.record_key) {
            applyFetchedTableRows(table, [record], true);
            scheduleRealtimeViewRefresh('performa');
        } else if (sourceChannel === 'postgres_changes') {
            scheduleRealtimeTablePull(table);
        }
        return;
    }

    if (table === 'hm_ua_daily' || table === 'ua_weekly_upload' || table === 'ua_mtd_upload') {
        if (cleanOp === 'REFRESH') {
            scheduleRealtimeTablePull(table, true);
            return;
        }
        if (record && record.record_key) {
            applyFetchedTableRows(table, [record], true);
            scheduleRealtimeViewRefresh('utilitas');
        } else if (sourceChannel === 'postgres_changes') {
            scheduleRealtimeTablePull(table);
        }
        return;
    }

    if (table === 'operasional_lt_wt' || table === 'operasional_lifting') {
        if (cleanOp === 'REFRESH') {
            scheduleRealtimeTablePull(table, true);
            return;
        }
        if (cleanOp === 'DELETE') {
            const prefix = table === 'operasional_lt_wt' ? 'sb-lt-' : 'sb-lf-';
            const delId = `${prefix}${record?.id || oldRecord?.id}`;
            if (table === 'operasional_lt_wt' && typeof opsLtWtState !== 'undefined') {
                opsLtWtState = opsLtWtState.filter(r => r.id !== delId);
                schedulePersistLocalCache();
            } else if (table === 'operasional_lifting' && typeof opsLiftingState !== 'undefined') {
                opsLiftingState = opsLiftingState.filter(r => r.id !== delId);
                schedulePersistLocalCache();
            }
            scheduleRealtimeViewRefresh('operasional');
            if (table === 'operasional_lifting') scheduleRealtimeViewRefresh('utilitas');
        } else if (record && record.id) {
            applyFetchedTableRows(table, [record], true);
            scheduleRealtimeViewRefresh('operasional');
            if (table === 'operasional_lifting') scheduleRealtimeViewRefresh('utilitas');
        } else if (sourceChannel === 'postgres_changes') {
            scheduleRealtimeTablePull(table);
        }
        return;
    }

    if (table === 'rental_bib' || table === 'big_crane_timeframe') {
        if (cleanOp === 'REFRESH') {
            scheduleRealtimeTablePull(table, true);
            return;
        }
        if (record) {
            if (cleanOp === 'DELETE') {
                const delId = Number(record?.id || oldRecord?.id);
                if (table === 'rental_bib') rentalBibState = rentalBibState.filter(x => Number(x.id) !== delId);
                else bigCraneTimeframeState = bigCraneTimeframeState.filter(x => Number(x.id) !== delId);
            } else {
                applyFetchedTableRows(table, [record], true);
            }
            scheduleRealtimeViewRefresh('utilitas');
        } else if (sourceChannel === 'postgres_changes') {
            scheduleRealtimeTablePull(table);
        }
    }
}

function joinRealtimeDbTopic() {
    if (!_pantauRtPgEnabled || _pantauRtPgSchemaTier === 'off') return false;
    if (!_pantauRtSocket || _pantauRtSocket.readyState !== WebSocket.OPEN) return false;
    const cfg = getPantauSeConfig();
    const watchTables = getRealtimeWatchTables();
    if (!watchTables.length) return false;
    return sendRtFrame({
        topic: PANTAU_RT_DB_TOPIC,
        event: 'phx_join',
        payload: {
            config: {
                broadcast: { ack: false, self: false },
                presence: { key: '' },
                postgres_changes: watchTables.map(tbl => ({
                    event: '*',
                    schema: 'public',
                    table: tbl
                }))
            },
            access_token: cfg.SUPABASE_ANON_KEY
        },
        ref: nextRtRef()
    });
}

function joinRealtimeFormSeDbTopic() {
    if (!_pantauRtSocket || _pantauRtSocket.readyState !== WebSocket.OPEN) return false;
    const cfg = getPantauSeConfig();
    const pgChanges = [
        { event: '*', schema: 'public', table: 'form_se' },
        { event: '*', schema: 'public', table: 'form_se_items' }
    ];
    if (_pantauRtFormSeIncludeResponses) {
        pgChanges.push({ event: '*', schema: 'public', table: 'form_se_responses' });
    }
    return sendRtFrame({
        topic: PANTAU_RT_FORM_SE_DB_TOPIC,
        event: 'phx_join',
        payload: {
            config: {
                broadcast: { ack: false, self: false },
                presence: { key: '' },
                postgres_changes: pgChanges
            },
            access_token: cfg.SUPABASE_ANON_KEY
        },
        ref: nextRtRef()
    });
}

function downgradeRealtimeDbTierAndRejoin() {
    if (_pantauRtPgSchemaTier === 'full') {
        _pantauRtPgSchemaTier = 'legacy';
        console.info('[PANTAU SE Realtime] Fallback ke daftar tabel publikasi SQL standar (legacy tier).');
        joinRealtimeDbTopic();
        return;
    }
    if (_pantauRtPgSchemaTier === 'legacy') {
        _pantauRtPgSchemaTier = 'off';
        _pantauRtPgEnabled = false;
        console.info('[PANTAU SE Realtime] Postgres WAL publication belum aktif · menggunakan saluran Broadcast Realtime + catch-up aktif.');
    }
}

function handleRealtimeMessage(rawData) {
    _pantauRtLastMsgAt = Date.now();
    let msg;
    try {
        msg = JSON.parse(rawData);
    } catch (_) {
        return;
    }
    if (!msg || typeof msg !== 'object') return;

    // 1. Konfirmasi join channel
    if (msg.event === 'phx_reply') {
        if (msg.topic === PANTAU_RT_BROADCAST_TOPIC && msg.payload?.status === 'ok') {
            _pantauRtBroadcastJoined = true;
            _pantauPresenceLastTracked = '';
            trackPantauRealtimePresence(true);
        } else if (msg.topic === PANTAU_RT_FORM_SE_DB_TOPIC) {
            if (msg.payload?.status === 'ok') {
                _pantauRtFormSeDbJoined = true;
            } else {
                _pantauRtFormSeDbJoined = false;
                if (msg.payload?.status === 'error' && _pantauRtFormSeIncludeResponses) {
                    _pantauRtFormSeIncludeResponses = false;
                    joinRealtimeFormSeDbTopic();
                }
            }
        } else if (msg.topic === PANTAU_RT_DB_TOPIC && msg.payload?.status === 'error') {
            downgradeRealtimeDbTierAndRejoin();
        }
        return;
    }

    // 1B. Realtime Presence (Live Online Users — nol beban database)
    if (msg.topic === PANTAU_RT_BROADCAST_TOPIC && msg.event === 'presence_state') {
        applyPantauPresenceState(msg.payload);
        return;
    }
    if (msg.topic === PANTAU_RT_BROADCAST_TOPIC && msg.event === 'presence_diff') {
        applyPantauPresenceDiff(msg.payload);
        return;
    }

    // 2. Pesan sistem dari Postgres Changes (fallback otomatis ke legacy tier bila ada tabel belum di publication)
    if (msg.event === 'system' && msg.topic === PANTAU_RT_FORM_SE_DB_TOPIC) {
        if (msg.payload?.status === 'ok') {
            _pantauRtFormSeDbJoined = true;
        } else if (msg.payload?.status === 'error') {
            _pantauRtFormSeDbJoined = false;
            if (_pantauRtFormSeIncludeResponses) {
                _pantauRtFormSeIncludeResponses = false;
                joinRealtimeFormSeDbTopic();
            }
        }
        return;
    }
    if (msg.event === 'system' && msg.topic === PANTAU_RT_DB_TOPIC) {
        if (msg.payload?.status === 'error') {
            downgradeRealtimeDbTierAndRejoin();
        }
        return;
    }

    // 3. Saluran Broadcast Realtime (instan <100ms antar perangkat tanpa butuh SQL publication)
    if (msg.event === 'broadcast' && msg.topic === PANTAU_RT_BROADCAST_TOPIC) {
        const bcEvent = String(msg.payload?.event || '');
        const inner = msg.payload?.payload || msg.payload;
        if (!inner || inner.senderId === _pantauRtClientId) return;

        if (bcEvent === 'pantau_presence_hello' || bcEvent === 'pantau_presence_pong' || bcEvent === 'pantau_presence_ping') {
            if (inner.nama) {
                _pantauBroadcastPeers.set(String(inner.senderId), { nama: String(inner.nama).trim(), ts: Date.now() });
                if (typeof syncPureAdminOnlineUsersUi === 'function') syncPureAdminOnlineUsersUi();
            }
            if (bcEvent === 'pantau_presence_ping' || (bcEvent === 'pantau_presence_hello' && inner.wantReply)) {
                const me = getPantauPresenceTrackPayload();
                if (me?.nama) emitPresenceBroadcast('pantau_presence_pong', { nama: me.nama });
            }
            return;
        }
        if (bcEvent === 'pantau_presence_bye') {
            _pantauBroadcastPeers.delete(String(inner.senderId));
            if (typeof syncPureAdminOnlineUsersUi === 'function') syncPureAdminOnlineUsersUi();
            return;
        }

        applyRealtimeTableEvent(inner.table, inner.op, inner.data, null, 'broadcast');
        return;
    }

    // 4. Saluran Postgres Changes (WAL langsung dari database Supabase)
    if (msg.event === 'postgres_changes') {
        const data = msg.payload?.data || msg.payload || {};
        const table = data.table || '';
        const op = String(data.type || data.eventType || '').toUpperCase();
        const record = data.record || data.new || null;
        const oldRecord = data.old_record || data.old || null;
        if (table && op) {
            applyRealtimeTableEvent(table, op, record, oldRecord, 'postgres_changes');
        }
    }
}

function stopRealtimeFallbackPoller() {
    if (_pantauRtFallbackTimer) {
        clearInterval(_pantauRtFallbackTimer);
        _pantauRtFallbackTimer = null;
    }
}

function startRealtimeFallbackPoller() {
    if (_pantauRtFallbackTimer || typeof setInterval === 'undefined') return;
    _pantauRtFallbackTimer = setInterval(() => {
        if (_pantauRtStoppedManually) {
            stopRealtimeFallbackPoller();
            return;
        }
        if (typeof document !== 'undefined' && document.hidden) return;
        if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
        if (_pantauRtConnected && _pantauRtSocket && _pantauRtSocket.readyState === WebSocket.OPEN) {
            stopRealtimeFallbackPoller();
            return;
        }
        initPantauSupabaseRealtime();
        syncForegroundCatchupFromSupabase('fallback', false).catch(() => { });
    }, PANTAU_RT_FALLBACK_POLL_MS);
}

function ensureRealtimeAliveAndCatchup(reason = 'resume', forceFullCheck = false) {
    if (_pantauRtStoppedManually || !isSupabaseConfigured()) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

    const now = Date.now();
    const wsOpen = Boolean(_pantauRtConnected && _pantauRtSocket && _pantauRtSocket.readyState === WebSocket.OPEN);
    const pongFresh = Boolean(_pantauRtLastMsgAt && (now - _pantauRtLastMsgAt) < PANTAU_RT_ZOMBIE_TIMEOUT_MS);
    const wsHealthy = wsOpen && pongFresh;

    if (!wsHealthy) {
        _pantauRtWasDisconnected = true;
        if (_pantauRtSocket && wsOpen && !pongFresh) {
            closeRealtimeSocketOnly();
        }
        initPantauSupabaseRealtime();
    } else {
        sendRtFrame({ topic: 'phoenix', event: 'heartbeat', payload: {}, ref: nextRtRef() });
        // HEMAT KUOTA EKSTREM: Selama WebSocket sehat & belum lewat 5 menit sejak catch-up terakhir,
        // TIDAK PERLU menembak REST API sama sekali (0 HTTP Request, 0 Log Ingestion)!
        if (!forceFullCheck && !_pantauRtWasDisconnected && (now - _pantauRtLastCatchupAt) < PANTAU_RT_CATCHUP_MIN_INTERVAL_MS) {
            return;
        }
    }

    // Selalu gunakan Delta Catch-up (forceFullCheck = false kecuali diminta eksplisit), bukan mengunduh seluruh tabel ulang
    _pantauRtWasDisconnected = false;
    syncForegroundCatchupFromSupabase(reason, Boolean(forceFullCheck)).catch(() => { });
}

function bindRealtimeLifecycleListeners() {
    if (_pantauRtLifecycleBound || typeof document === 'undefined' || typeof window === 'undefined') return;
    _pantauRtLifecycleBound = true;

    document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
            _pantauRtHiddenAt = Date.now();
            if (_pantauRtHiddenTimer) clearTimeout(_pantauRtHiddenTimer);
            _pantauRtHiddenTimer = setTimeout(() => {
                if (document.hidden && _pantauRtSocket) {
                    _pantauRtWasDisconnected = true;
                    closeRealtimeSocketOnly();
                }
            }, PANTAU_RT_HIDDEN_PAUSE_MS);
        } else {
            if (_pantauRtHiddenTimer) {
                clearTimeout(_pantauRtHiddenTimer);
                _pantauRtHiddenTimer = null;
            }
            const awayMs = _pantauRtHiddenAt ? (Date.now() - _pantauRtHiddenAt) : 0;
            _pantauRtHiddenAt = 0;
            if (awayMs >= 5000) {
                ensureRealtimeAliveAndCatchup('visibility', false);
            }
        }
    });

    window.addEventListener('pageshow', (evt) => {
        if (evt?.persisted) {
            ensureRealtimeAliveAndCatchup('pageshow', false);
        }
    });

    window.addEventListener('focus', () => {
        if (document.hidden) return;
        if ((Date.now() - _pantauRtLastCatchupAt) >= PANTAU_RT_CATCHUP_MIN_INTERVAL_MS) {
            ensureRealtimeAliveAndCatchup('focus', false);
        }
    });

    window.addEventListener('online', () => {
        if (!_pantauRtStoppedManually && isSupabaseConfigured()) {
            _pantauRtWasDisconnected = true;
            _pantauRtReconnectAttempt = 0;
            initPantauSupabaseRealtime(true);
            syncForegroundCatchupFromSupabase('online', false).catch(() => { });
        }
    });

    window.addEventListener('pagehide', () => {
        _pantauRtWasDisconnected = true;
        stopRealtimeFallbackPoller();
        persistBerandaCacheNow();
        if (_pantauCacheSaveTimer) {
            clearTimeout(_pantauCacheSaveTimer);
            _pantauCacheSaveTimer = null;
            persistLocalCacheNow();
        }
        closeRealtimeSocketOnly();
    });

    window.addEventListener('beforeunload', () => {
        _pantauRtWasDisconnected = true;
        stopRealtimeFallbackPoller();
        persistBerandaCacheNow();
        if (_pantauCacheSaveTimer) {
            clearTimeout(_pantauCacheSaveTimer);
            _pantauCacheSaveTimer = null;
            persistLocalCacheNow();
        }
        closeRealtimeSocketOnly();
    });
}

function closeRealtimeSocketOnly() {
    if (_pantauRtHeartbeatTimer) {
        clearInterval(_pantauRtHeartbeatTimer);
        _pantauRtHeartbeatTimer = null;
    }
    if (_pantauRtReconnectTimer) {
        clearTimeout(_pantauRtReconnectTimer);
        _pantauRtReconnectTimer = null;
    }
    if (_pantauRtBroadcastJoined && _pantauRtSocket && _pantauRtSocket.readyState === WebSocket.OPEN) {
        emitPresenceBroadcast('pantau_presence_bye', {});
    }
    _pantauRtConnected = false;
    _pantauRtBroadcastJoined = false;
    _pantauRtFormSeDbJoined = false;
    _pantauPresenceLastTracked = '';
    if (_pantauPresenceRetryTimer) {
        clearTimeout(_pantauPresenceRetryTimer);
        _pantauPresenceRetryTimer = null;
    }
    _pantauPresenceState = {};
    _pantauBroadcastPeers.clear();
    if (typeof syncPureAdminOnlineUsersUi === 'function') syncPureAdminOnlineUsersUi();
    if (_pantauRtSocket) {
        try {
            _pantauRtSocket.onclose = null;
            _pantauRtSocket.onerror = null;
            _pantauRtSocket.onmessage = null;
            _pantauRtSocket.close(1000, 'paused');
        } catch (_) { /* ignore */ }
        _pantauRtSocket = null;
    }
}

function stopPantauSupabaseRealtime() {
    _pantauRtStoppedManually = true;
    stopRealtimeFallbackPoller();
    if (_pantauRtHiddenTimer) {
        clearTimeout(_pantauRtHiddenTimer);
        _pantauRtHiddenTimer = null;
    }
    closeRealtimeSocketOnly();
}

function initPantauSupabaseRealtime(forceRejoin = false) {
    if (!isSupabaseConfigured() || typeof WebSocket === 'undefined') return;
    bindRealtimeLifecycleListeners();
    _pantauRtStoppedManually = false;

    if (!forceRejoin && _pantauRtSocket && (_pantauRtSocket.readyState === WebSocket.OPEN || _pantauRtSocket.readyState === WebSocket.CONNECTING)) {
        return;
    }

    const wsUrl = buildRealtimeWsUrl();
    if (!wsUrl) return;

    closeRealtimeSocketOnly();
    _pantauRtFormSeIncludeResponses = true;
    if (_pantauRtPgSchemaTier === 'off') {
        _pantauRtPgSchemaTier = 'full';
        _pantauRtPgEnabled = true;
    }

    try {
        const ws = new WebSocket(wsUrl);
        _pantauRtSocket = ws;

        ws.onopen = () => {
            _pantauRtConnected = true;
            _pantauRtLastMsgAt = Date.now();
            _pantauRtReconnectAttempt = 0;
            stopRealtimeFallbackPoller();
            const cfg = getPantauSeConfig();

            // Topic 1: Broadcast Realtime + Presence (selalu aktif instan <100ms, 0 beban database)
            sendRtFrame({
                topic: PANTAU_RT_BROADCAST_TOPIC,
                event: 'phx_join',
                payload: {
                    config: {
                        broadcast: { ack: false, self: false },
                        presence: { enabled: true, key: _pantauRtClientId }
                    },
                    access_token: cfg.SUPABASE_ANON_KEY
                },
                ref: nextRtRef()
            });

            // Topic 2: Postgres Changes WAL (dengan fallback tier otomatis bila tabel baru belum ada di publication)
            if (_pantauRtPgEnabled) {
                joinRealtimeDbTopic();
            }

            // Topic 3: Dedicated Postgres Changes WAL khusus Form SE (tidak ikut terputus bila tabel ekstra lain fallback ke legacy)
            joinRealtimeFormSeDbTopic();

            // Catch-up otomatis saat socket tersambung kembali setelah terputus / bangun dari sleep
            if (_pantauRtHasJoinedOnce && _pantauRtWasDisconnected) {
                _pantauRtWasDisconnected = false;
                syncForegroundCatchupFromSupabase('ws_reconnect', false).catch(() => { });
            } else {
                _pantauRtWasDisconnected = false;
            }
            _pantauRtHasJoinedOnce = true;

            // Heartbeat & Zombie-Socket Watchdog setiap 25 detik
            if (_pantauRtHeartbeatTimer) clearInterval(_pantauRtHeartbeatTimer);
            _pantauRtHeartbeatTimer = setInterval(() => {
                if (!_pantauRtSocket || _pantauRtSocket.readyState !== WebSocket.OPEN) return;
                if (_pantauRtLastMsgAt && (Date.now() - _pantauRtLastMsgAt) > PANTAU_RT_ZOMBIE_TIMEOUT_MS) {
                    _pantauRtWasDisconnected = true;
                    closeRealtimeSocketOnly();
                    initPantauSupabaseRealtime();
                    return;
                }
                sendRtFrame({ topic: 'phoenix', event: 'heartbeat', payload: {}, ref: nextRtRef() });
                // Perbarui timestamp peer lokal (mengandalkan Supabase Native Presence, tanpa broadcast pong O(N^2))
                const mePayload = getPantauPresenceTrackPayload();
                if (mePayload?.nama) {
                    _pantauBroadcastPeers.set(_pantauRtClientId, { nama: mePayload.nama, ts: Date.now() });
                }
            }, PANTAU_RT_HEARTBEAT_MS);
        };

        ws.onmessage = (evt) => {
            if (typeof evt.data === 'string') handleRealtimeMessage(evt.data);
        };

        ws.onerror = () => {
            /* onclose akan menangani reconnect dengan exponential backoff */
        };

        ws.onclose = () => {
            _pantauRtConnected = false;
            _pantauRtBroadcastJoined = false;
            _pantauRtFormSeDbJoined = false;
            _pantauRtWasDisconnected = true;
            if (_pantauRtHeartbeatTimer) {
                clearInterval(_pantauRtHeartbeatTimer);
                _pantauRtHeartbeatTimer = null;
            }
            if (_pantauRtStoppedManually || (typeof document !== 'undefined' && document.hidden)) return;
            startRealtimeFallbackPoller();
            // Exponential backoff: 2s, 4s, 8s, 15s, max 30s
            const delay = Math.min(30000, 2000 * Math.pow(2, _pantauRtReconnectAttempt));
            _pantauRtReconnectAttempt = Math.min(_pantauRtReconnectAttempt + 1, 5);
            if (_pantauRtReconnectTimer) clearTimeout(_pantauRtReconnectTimer);
            _pantauRtReconnectTimer = setTimeout(() => {
                if (!_pantauRtStoppedManually && (typeof document === 'undefined' || !document.hidden)) {
                    initPantauSupabaseRealtime();
                }
            }, delay);
        };
    } catch (err) {
        startRealtimeFallbackPoller();
        console.warn('Gagal membuka WebSocket Realtime Supabase:', err);
    }
}

/* =====================================================================
 * 6. UTILITY BACKUP PENUH LOKAL -> SUPABASE (OPSIONAL VIA CONSOLE)
 * ===================================================================== */

async function pushCurrentStateToSupabase(showFeedback = true) {
    if (!isSupabaseConfigured()) {
        if (showFeedback && typeof showToast === 'function') {
            showToast('Isi SUPABASE_URL & SUPABASE_ANON_KEY di index.html terlebih dahulu.', 'error');
        }
        return { ok: false };
    }

    try {
        await supabaseUpsert('master_jabatan', masterJabatanState.map((j) => ({ nama: j.nama })), 'nama');
        await supabaseUpsert('master_perusahaan', masterPerusahaanState.map((p) => ({ kode: p.kode, keterangan: p.keterangan || '' })), 'kode');
        await pushMasterKodeRosterToSupabase(masterKodeRosterState);
        await pushMasterKodeSpiToSupabase(masterKodeSpiState);
        await pushMasterTglMerahToSupabase(masterTglMerahState);

        await supabaseUpsert('manpower', manpowerState.map(mapManpowerRowToSupabase), 'nrp');

        await supabaseUpsert('komisioning_unit', komisioningState.map((u) => ({
            no_unit: u.no_unit, model_tipe: u.model_tipe || '', kategori_unit: u.kategori_unit || 'lifting',
            hm_rate: Number(u.hm_rate ?? 10), rental_rate: Number(u.rental_rate ?? 0),
            komisioning_bib: u.KOMISIONING_BIB || null,
            komisioning_tia: u.KOMISIONING_TIA || null,
            komisioning_tma: u.KOMISIONING_TMA || null,
            media_links: sanitizeMediaLinksMap(u.media_links || {})
        })), 'no_unit');

        await supabaseUpsert('roster_bulanan', rosterState.map(mapRosterRowToSupabase).filter(x => x.nrp && x.nrp !== '-'), 'nrp');

        await pushRosterPicToSupabase();

        if (typeof opsLtWtState !== 'undefined' && opsLtWtState.length) {
            const ltWtPayload = dedupSupabaseRowsByKey(
                opsLtWtState.map((r, i) => buildOpsLtWtSupabaseRow(r, i)),
                'dedup_key'
            );
            if (ltWtPayload.length) {
                await supabaseUpsert('operasional_lt_wt', ltWtPayload, 'dedup_key');
            }
        }

        if (typeof opsLiftingState !== 'undefined' && opsLiftingState.length) {
            await supabaseUpsert('operasional_lifting', opsLiftingState.map((r, i) => ({
                dedup_key: `${r.noWo || i}|${r.tglPelaksanaan || ''}|${r.unit || ''}`,
                no_wo: r.noWo || '', timestamp_raw: r.timestamp || '', kategori: r.kategori || '',
                nrp_pemohon: r.nrpPemohon || '', nama_pemohon: r.namaPemohon || '',
                perusahaan: r.perusahaan || '', departemen: r.departemen || '', section: r.section || '',
                no_wa: r.noWa || '', tgl_pelaksanaan: r.tglPelaksanaan || '', jam_pelaksanaan: r.jamPelaksanaan || '',
                shift: r.shift || '', durasi_request: r.durasiRequest || '',
                lokasi_asal: r.lokasiAsal || '', lokasi_tujuan: r.lokasiTujuan || '',
                deskripsi: r.deskripsi || '', status: r.status || '', gl: r.gl || '',
                unit: r.unit || '', operator: r.operator || '', rigger_1: r.rigger1 || '', rigger_2: r.rigger2 || '',
                jam_start_aktual: r.jamStartAktual || '', jam_end_aktual: r.jamEndAktual || '',
                durasi_aktual: r.durasiAktual || '', final_inspeksi: r.finalInspeksi || '',
                kendala_lapangan: r.kendalaLapangan || ''
            })), 'dedup_key');
        }

        if (showFeedback && typeof showToast === 'function') {
            showToast('Seluruh data aplikasi berhasil di-backup ke Supabase.', 'success');
        }
        return { ok: true };
    } catch (err) {
        console.error('Push ke Supabase gagal:', err);
        if (showFeedback && typeof showToast === 'function') {
            showToast(`Gagal push ke Supabase: ${err.message}`, 'error');
        }
        return { ok: false, error: err.message };
    }
}

/* =====================================================================
 * RIWAYAT PERUBAHAN ROSTER (roster_change_logs)
 * ===================================================================== */
let _pantauRosterChangeLogsSupported = true;
let _pantauRosterChangeLogsLastPullAt = 0;
const ROSTER_CHANGE_LOG_SELECT_COLS = 'id,created_at,scope_key,ym_key,action_type,target_nrp,target_nama,summary,details,changed_by_nrp,changed_by_nama,changed_by_role';

async function pushRosterChangeLogToSupabase(entry) {
    if (!isSupabaseConfigured() || !_pantauRosterChangeLogsSupported || !entry || !entry.id) return false;
    try {
        const payload = {
            id: String(entry.id),
            created_at: entry.created_at || new Date().toISOString(),
            scope_key: String(entry.scope_key || 'all'),
            ym_key: String(entry.ym_key || ''),
            action_type: String(entry.action_type || 'cells'),
            target_nrp: String(entry.target_nrp || ''),
            target_nama: String(entry.target_nama || ''),
            summary: String(entry.summary || ''),
            details: entry.details && typeof entry.details === 'object' ? entry.details : {},
            changed_by_nrp: String(entry.changed_by_nrp || ''),
            changed_by_nama: String(entry.changed_by_nama || 'Admin'),
            changed_by_role: String(entry.changed_by_role || '')
        };
        await supabaseUpsert('roster_change_logs', [payload], 'id', { returnData: false });
        return true;
    } catch (err) {
        const msg = String(err?.message || '');
        if (msg.includes('PGRST205') || msg.includes('42P01') || msg.includes('(404)') || msg.includes('does not exist')) {
            _pantauRosterChangeLogsSupported = false;
        }
        return false;
    }
}

async function pullRosterChangeLogsFromSupabase(limit = 150, forceRefresh = false) {
    if (!isSupabaseConfigured()) return { ok: false, missingTable: false, rows: [] };
    if (forceRefresh) _pantauRosterChangeLogsSupported = true;
    if (!_pantauRosterChangeLogsSupported) return { ok: false, missingTable: true, rows: [] };
    const now = Date.now();
    if (!forceRefresh && _pantauRosterChangeLogsLastPullAt > 0 && (now - _pantauRosterChangeLogsLastPullAt) < 15000) {
        return { ok: true, cached: true, missingTable: false, rows: [] };
    }
    try {
        const safeLimit = Math.max(20, Math.min(300, Number(limit) || 150));
        const rows = await supabaseSelect('roster_change_logs', `select=${ROSTER_CHANGE_LOG_SELECT_COLS}&order=created_at.desc&limit=${safeLimit}`);
        _pantauRosterChangeLogsSupported = true;
        _pantauRosterChangeLogsLastPullAt = Date.now();
        return { ok: true, missingTable: false, rows: Array.isArray(rows) ? rows : [] };
    } catch (err) {
        const msg = String(err?.message || '');
        const isMissing = msg.includes('PGRST205') || msg.includes('42P01') || msg.includes('(404)') || msg.includes('does not exist');
        if (isMissing) _pantauRosterChangeLogsSupported = false;
        return { ok: false, missingTable: isMissing, rows: [] };
    }
}

window.pushRosterChangeLogToSupabase = pushRosterChangeLogToSupabase;
window.pullRosterChangeLogsFromSupabase = pullRosterChangeLogsFromSupabase;
window.isRosterChangeLogsCloudSupported = () => _pantauRosterChangeLogsSupported;
