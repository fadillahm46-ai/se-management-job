/**
 * PANTAU SE — Supabase Edge Function: send-web-push
 * Menembak Web Push (VAPID) langsung ke HP karyawan (Android/iOS PWA)
 * walau aplikasi ditutup total / layar terkunci.
 *
 * Mendukung 2 mode:
 *   1. mode = "beranda" (atau Database Webhook INSERT pada public.pusat_informasi)
 *      -> Kirim notifikasi Beranda baru ke seluruh HP NRP terdaftar (sesuai target audiens).
 *   2. mode = "daily_doc_check" (Cron harian pukul 07:00 WITA / 23:00 UTC)
 *      -> Cek dokumen manpower yang sudah masuk kuning / peringatan (<= warn):
 *         - Permit BIB & Permit TIA (ada link pengajuan): jika belum mengajukan (step < 3),
 *           muncul lagi setiap jeda 1 hari (besoknya) sampai selesai mengajukan.
 *         - Dokumen lain tanpa link pengajuan (MCU, LOTOTO, SIMPOL, SIO, Sert. Ketinggian):
 *           muncul 1x saat mulai kuning/peringatan, lalu muncul lagi 1x saat <= 10 hari sebelum exp.
 *
 * Environment Secrets di Supabase Edge Function:
 *   - SUPABASE_URL
 *   - SUPABASE_SERVICE_ROLE_KEY
 *   - VAPID_PUBLIC_KEY
 *   - VAPID_PRIVATE_KEY
 *   - VAPID_SUBJECT (mis. "mailto:admin@pantau-se.local")
 *   - PUSH_WEBHOOK_SECRET (opsional, untuk proteksi header x-push-secret)
 */

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';
import webpush from 'npm:web-push@3.6.7';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-push-secret',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
};

const DOC_RULES: Record<string, { label: string; warn: number; crit: number; hasLink: boolean }> = {
  PERMIT_BIB: { label: 'Permit BIB', warn: 60, crit: 15, hasLink: true },
  PERMIT_TIA: { label: 'Permit TIA', warn: 60, crit: 15, hasLink: true },
  LOTOTO: { label: 'LOTOTO', warn: 60, crit: 15, hasLink: false },
  MCU: { label: 'Medical Check Up (MCU)', warn: 30, crit: 10, hasLink: false },
  KETINGGIAN: { label: 'Sert. Ketinggian', warn: 30, crit: 10, hasLink: false },
  SIMPOL: { label: 'SIMPOL (SIM B2 Umum)', warn: 90, crit: 30, hasLink: false },
  SIO: { label: 'SIO', warn: 90, crit: 30, hasLink: false }
};

function getTodayWitaIso(): string {
  // WITA = UTC+8
  const nowWita = new Date(Date.now() + 8 * 3600 * 1000);
  return nowWita.toISOString().slice(0, 10);
}

function getWitaDateFromIso(isoTimestamp?: string | null): string {
  if (!isoTimestamp) return '';
  const dt = new Date(isoTimestamp);
  if (isNaN(dt.getTime())) return '';
  const wita = new Date(dt.getTime() + 8 * 3600 * 1000);
  return wita.toISOString().slice(0, 10);
}

function diffDaysBetweenIso(targetIso: string, baseIso: string): number | null {
  if (!targetIso || !baseIso) return null;
  const t = new Date(`${targetIso.slice(0, 10)}T00:00:00Z`);
  const b = new Date(`${baseIso.slice(0, 10)}T00:00:00Z`);
  if (isNaN(t.getTime()) || isNaN(b.getTime())) return null;
  return Math.round((t.getTime() - b.getTime()) / 86400000);
}

function getAllowedDocsForRole(jabatan: string): string[] {
  const role = String(jabatan || '').toLowerCase();
  const docs = new Set<string>(['PERMIT_BIB', 'PERMIT_TIA', 'MCU']);
  if (role.includes('operator') || role.includes('crane') || role.includes('forklift') || role.includes('telehandler') || role.includes('rigger')) {
    docs.add('SIO');
  }
  if (role.includes('driver') || role.includes('operator') || role.includes('lt') || role.includes('wt')) {
    docs.add('SIMPOL');
  }
  if (role.includes('washing') || role.includes('oilman') || role.includes('rigger') || role.includes('helper') || role.includes('mekanik')) {
    docs.add('LOTOTO');
  }
  if (role.includes('rigger') || role.includes('crane')) {
    docs.add('KETINGGIAN');
  }
  return Array.from(docs);
}

function buildDocNotifText(docKey: string, label: string, diffDays: number): { title: string; body: string } {
  const isExpired = diffDays < 0;
  const remain = isExpired ? `Lewat ${Math.abs(diffDays)} hr` : `Sisa ${diffDays} hr`;
  const timing = isExpired ? `sudah expired (${remain})` : `sebentar lagi expired (${remain})`;
  const title = isExpired ? `PANTAU SE — ${label} Expired` : `PANTAU SE — Pengingat ${label}`;

  if (docKey === 'PERMIT_BIB' || docKey === 'PERMIT_TIA') {
    return {
      title,
      body: `${label} Anda ${timing}. Segera lakukan pengajuan melalui menu Profil.`
    };
  }
  if (docKey === 'LOTOTO') {
    return {
      title,
      body: `LOTOTO Anda ${timing}. Segera informasi ke admin untuk melakukan training.`
    };
  }
  if (docKey === 'MCU') {
    return {
      title,
      body: `Medical Check Up (MCU) Anda ${timing}. Segera informasi ke admin untuk penjadwalan MCU.`
    };
  }
  return {
    title,
    body: `${label} Anda ${timing}. Segera informasi ke admin untuk melakukan perpanjangan / training.`
  };
}

async function sendToSubscriptions(
  supabase: ReturnType<typeof createClient>,
  subs: Array<{ id: number; endpoint: string; p256dh: string; auth: string }>,
  payload: Record<string, unknown>
) {
  let sent = 0;
  let failed = 0;
  const expiredEndpoints: string[] = [];
  const bodyStr = JSON.stringify(payload);
  const CONCURRENCY = 10;

  for (let i = 0; i < subs.length; i += CONCURRENCY) {
    const chunk = subs.slice(i, i + CONCURRENCY);
    await Promise.all(
      chunk.map(async (sub) => {
        try {
          await webpush.sendNotification(
            {
              endpoint: sub.endpoint,
              keys: { p256dh: sub.p256dh, auth: sub.auth }
            },
            bodyStr,
            { TTL: 86400, urgency: 'high' }
          );
          sent++;
        } catch (err: unknown) {
          failed++;
          const statusCode = Number((err as { statusCode?: number })?.statusCode || 0);
          if (statusCode === 404 || statusCode === 410) {
            expiredEndpoints.push(sub.endpoint);
          }
        }
      })
    );
  }

  if (expiredEndpoints.length > 0) {
    const { error: deactErr } = await supabase
      .from('push_subscriptions')
      .update({ is_active: false })
      .in('endpoint', expiredEndpoints);
    if (deactErr) {
      console.warn('Gagal menonaktifkan push_subscriptions kadaluarsa:', deactErr.message);
    }
  }
  return { sent, failed, deactivated: expiredEndpoints.length };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }

  try {
    const webhookSecret = Deno.env.get('PUSH_WEBHOOK_SECRET') || '';
    if (!webhookSecret) {
      return new Response(JSON.stringify({ ok: false, error: 'PUSH_WEBHOOK_SECRET belum dikonfigurasi' }), {
        status: 500,
        headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' }
      });
    }
    const provided = req.headers.get('x-push-secret') || '';
    if (provided !== webhookSecret) {
      return new Response(JSON.stringify({ ok: false, error: 'Unauthorized' }), {
        status: 401,
        headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' }
      });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL') || '';
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
    const vapidPublic = Deno.env.get('VAPID_PUBLIC_KEY') || '';
    const vapidPrivate = Deno.env.get('VAPID_PRIVATE_KEY') || '';
    const vapidSubject = Deno.env.get('VAPID_SUBJECT') || 'mailto:admin@pantau-se.local';

    if (!supabaseUrl || !serviceRoleKey || !vapidPublic || !vapidPrivate) {
      return new Response(
        JSON.stringify({ ok: false, error: 'Konfigurasi SUPABASE / VAPID secrets belum lengkap.' }),
        { status: 500, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
      );
    }

    webpush.setVapidDetails(vapidSubject, vapidPublic, vapidPrivate);
    const supabase = createClient(supabaseUrl, serviceRoleKey);

    const reqBody = await req.json().catch(() => ({}));
    const mode = String(reqBody.mode || (reqBody.table === 'pusat_informasi' ? 'beranda' : 'daily_doc_check')).toLowerCase();

    // =========================================================================
    // MODE 1: NOTIFIKASI INFORMASI BARU BERANDA
    // =========================================================================
    if (mode === 'beranda') {
      const rec = reqBody.record || {};
      const judul = String(rec.judul || 'Ada informasi baru di Beranda').trim();
      const kategori = String(rec.kategori || 'Umum').trim();
      const infoId = Number(rec.id || 0);
      const audiensAll = rec.audiens_all !== false;
      const audiensList: string[] = Array.isArray(rec.audiens)
        ? rec.audiens.map((x: unknown) => String(x || '').trim().toLowerCase()).filter(Boolean)
        : [];

      const { data: subs, error: subErr } = await supabase
        .from('push_subscriptions')
        .select('id, endpoint, nrp, role, p256dh, auth')
        .eq('is_active', true);

      if (subErr) throw subErr;
      if (!subs || subs.length === 0) {
        return new Response(JSON.stringify({ ok: true, mode, sent: 0, note: 'Belum ada perangkat terdaftar.' }), {
          headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' }
        });
      }

      let targetSubs = subs;
      if (!audiensAll && audiensList.length > 0) {
        const { data: mpRows } = await supabase.from('manpower').select('nrp, jabatan');
        const jabatanByNrp = new Map<string, string>();
        (mpRows || []).forEach((m: { nrp?: string; jabatan?: string }) => {
          const k = String(m.nrp || '').trim().toUpperCase();
          if (k) jabatanByNrp.set(k, String(m.jabatan || '').trim().toLowerCase());
        });

        targetSubs = subs.filter((s: { nrp?: string; role?: string }) => {
          const role = String(s.role || '').trim().toLowerCase();
          if (role === 'admin') return true;
          const nrpKey = String(s.nrp || '').trim().toUpperCase();
          const jab = jabatanByNrp.get(nrpKey) || '';
          if (!jab) return false;
          return audiensList.some((aud) => jab === aud || jab.includes(aud) || aud.includes(jab));
        });
      }

      if (targetSubs.length === 0) {
        return new Response(JSON.stringify({ ok: true, mode, sent: 0, note: 'Tidak ada perangkat sesuai target audiens.' }), {
          headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' }
        });
      }

      const targetPayload = {
        title: `PANTAU SE — Info Baru [${kategori}]`,
        body: judul,
        icon: './icons/icon-192.png',
        badge: './icons/icon-192.png',
        tag: `beranda-${infoId || Date.now()}`,
        renotify: true,
        data: { targetSection: 'informasi', infoId }
      };

      const res = await sendToSubscriptions(supabase, targetSubs, targetPayload);
      return new Response(JSON.stringify({ ok: true, mode, ...res }), {
        headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' }
      });
    }

    // =========================================================================
    // MODE 2: CEK HARIAN DOKUMEN EXPIRED / KUNING (CRON 07:00 WITA)
    // =========================================================================
    const todayWita = getTodayWitaIso();

    const subsRes = await supabase
      .from('push_subscriptions')
      .select('id, endpoint, nrp, p256dh, auth')
      .eq('is_active', true);

    if (subsRes.error) throw subsRes.error;
    const activeSubs = subsRes.data || [];
    if (activeSubs.length === 0) {
      return new Response(
        JSON.stringify({ ok: true, mode, todayWita, totalSent: 0, totalFailed: 0, note: 'Belum ada perangkat aktif.' }),
        { headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
      );
    }

    const activeNrps = Array.from(
      new Set(activeSubs.map((s) => String(s.nrp || '').trim()).filter(Boolean))
    );

    const mpRowsAll: Array<Record<string, unknown>> = [];
    const permitRowsAll: Array<Record<string, unknown>> = [];
    const logRowsAll: Array<Record<string, unknown>> = [];

    for (let i = 0; i < activeNrps.length; i += 100) {
      const chunk = activeNrps.slice(i, i + 100);
      const [mpRes, permitRes, logRes] = await Promise.all([
        supabase.from('manpower').select('id, nrp, nama, jabatan, mcu_ulang, docs').in('nrp', chunk),
        supabase.from('pengajuan_permit').select('sub_key, nrp, doc_key, doc_date_at_submit, step').in('nrp', chunk),
        supabase.from('doc_notif_log').select('notif_key, nrp, doc_key, doc_date, first_sent_at, last_sent_at, sent_10d_at, sent_count').in('nrp', chunk)
      ]);
      if (mpRes.error) throw mpRes.error;
      if (permitRes.error) throw permitRes.error;
      if (logRes.error) throw logRes.error;
      if (Array.isArray(mpRes.data)) mpRowsAll.push(...mpRes.data);
      if (Array.isArray(permitRes.data)) permitRowsAll.push(...permitRes.data);
      if (Array.isArray(logRes.data)) logRowsAll.push(...logRes.data);
    }

    const subsByNrp = new Map<string, Array<{ id: number; endpoint: string; p256dh: string; auth: string }>>();
    activeSubs.forEach((s) => {
      const k = String(s.nrp || '').trim().toUpperCase();
      if (!k) return;
      if (!subsByNrp.has(k)) subsByNrp.set(k, []);
      subsByNrp.get(k)!.push(s);
    });

    const permitByKey = new Map<string, { step: number; doc_date_at_submit: string }>();
    permitRowsAll.forEach((p) => {
      permitByKey.set(String(p.sub_key || '').trim().toUpperCase(), {
        step: Number(p.step || 1),
        doc_date_at_submit: String(p.doc_date_at_submit || '')
      });
    });

    const logByKey = new Map<string, {
      first_sent_at: string | null;
      last_sent_at: string | null;
      sent_10d_at: string | null;
      sent_count: number;
    }>();
    logRowsAll.forEach((l) => {
      logByKey.set(String(l.notif_key || '').trim().toUpperCase(), {
        first_sent_at: (l.first_sent_at as string | null) || null,
        last_sent_at: (l.last_sent_at as string | null) || null,
        sent_10d_at: (l.sent_10d_at as string | null) || null,
        sent_count: Number(l.sent_count || 0)
      });
    });

    let totalSent = 0;
    let totalFailed = 0;
    const logUpserts: Array<Record<string, unknown>> = [];
    const nowIso = new Date().toISOString();

    for (const mp of mpRowsAll) {
      const nrpKey = String(mp.nrp || '').trim().toUpperCase();
      const userSubs = subsByNrp.get(nrpKey);
      if (!userSubs || userSubs.length === 0) continue;

      const docsObj = (mp.docs && typeof mp.docs === 'object') ? (mp.docs as Record<string, string>) : {};
      const allowedDocs = getAllowedDocsForRole(String(mp.jabatan || ''));

      for (const docKey of allowedDocs) {
        const rule = DOC_RULES[docKey];
        if (!rule) continue;
        const dt = docKey === 'MCU'
          ? String(mp.mcu_ulang || docsObj.MCU || '').trim().slice(0, 10)
          : String(docsObj[docKey] || '').trim().slice(0, 10);
        if (!dt) continue;

        const diffDays = diffDaysBetweenIso(dt, todayWita);
        // Hanya kirim jika dokumen sudah mulai KUNING / PERINGATAN (<= rule.warn)
        if (diffDays === null || diffDays > rule.warn) continue;

        const notifKey = `${nrpKey}::${docKey}::${dt}`;
        const prevLog = logByKey.get(notifKey);
        const lastSentWitaDate = getWitaDateFromIso(prevLog?.last_sent_at);

        let shouldSend = false;
        let mark10d = false;

        if (rule.hasLink) {
          // Dokumen dengan link pengajuan (Permit BIB & Permit TIA):
          // Jika sudah selesai mengajukan (step >= 3 untuk tanggal dokumen ini), hentikan pengingat.
          const sub = permitByKey.get(`${nrpKey}::${docKey}`);
          const alreadySubmitted = Boolean(sub && sub.step >= 3 && (!sub.doc_date_at_submit || sub.doc_date_at_submit === dt));
          if (!alreadySubmitted) {
            if (!lastSentWitaDate) {
              shouldSend = true;
            } else {
              // Jeda 1 hari: muncul kembali besoknya jika belum mengajukan
              const gapFromLast = diffDaysBetweenIso(todayWita, lastSentWitaDate);
              if (gapFromLast !== null && gapFromLast >= 1) {
                shouldSend = true;
              }
            }
          }
        } else {
          // Dokumen tanpa pengajuan link (MCU, LOTOTO, SIMPOL, SIO, Sert. Ketinggian):
          // Cukup 1x saat masuk kuning/peringatan, lalu muncul kembali 1x pada H-10 (diffDays <= 10)
          if (!prevLog?.first_sent_at) {
            shouldSend = true;
            if (diffDays <= 10) mark10d = true;
          } else if (diffDays <= 10 && !prevLog?.sent_10d_at) {
            shouldSend = true;
            mark10d = true;
          }
        }

        if (!shouldSend) continue;

        const { title, body } = buildDocNotifText(docKey, rule.label, diffDays);
        const sendRes = await sendToSubscriptions(supabase, userSubs, {
          title,
          body,
          icon: './icons/icon-192.png',
          badge: './icons/icon-192.png',
          tag: `doc-${nrpKey}-${docKey}-${todayWita}`,
          data: { targetSection: 'profil', docKey }
        });

        totalSent += sendRes.sent;
        totalFailed += sendRes.failed;

        if (sendRes.sent > 0) {
          logUpserts.push({
            notif_key: notifKey,
            nrp: nrpKey,
            doc_key: docKey,
            doc_date: dt,
            first_sent_at: prevLog?.first_sent_at || nowIso,
            last_sent_at: nowIso,
            sent_10d_at: mark10d ? nowIso : (prevLog?.sent_10d_at || null),
            sent_count: (prevLog?.sent_count || 0) + 1
          });
        }
      }
    }

    if (logUpserts.length > 0) {
      await supabase.from('doc_notif_log').upsert(logUpserts, { onConflict: 'notif_key' });
    }

    return new Response(
      JSON.stringify({ ok: true, mode, todayWita, totalSent, totalFailed, logsUpdated: logUpserts.length }),
      { headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ ok: false, error: String((err as Error)?.message || err) }),
      { status: 500, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
    );
  }
});
