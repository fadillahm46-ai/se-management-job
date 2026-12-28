const CACHE_NAME = 'se-mine-ops-v255';
const ASSETS_TO_CACHE = [
  './',
  './manifest.json',
  './xlsx.full.min.js',
  './css/tailwind.min.css',
  './css/base.css',
  './css/sidebar-darkmode.css',
  './js/01-config-state-cache.js',
  './js/02-dashboard-kpi-nav.js',
  './js/03-schedule-rules-pica.js',
  './js/04-schedule-tables-mp.js',
  './js/05-job-detail-add.js',
  './js/06-completed-actions.js',
  './js/07-air-cleaner-master-roster.js',
  './js/08-supabase-realtime-sync.js',
  './js/09-orders-accounts-bulk.js',
  './js/10-export-excel-boot.js',
  './js/11-wash-checklist.js',
  './js/12-inspeksi.js'
];

async function toCleanResponse(response) {
  if (!response || !response.redirected) return response;
  const body = await response.clone().arrayBuffer();
  const headers = new Headers(response.headers);
  return new Response(body, {
    status: response.status,
    statusText: response.statusText,
    headers
  });
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.all(
        ASSETS_TO_CACHE.map((assetUrl) =>
          fetch(new Request(assetUrl, { cache: 'no-store' }))
            .then(async (res) => {
              if (!res || !res.ok) return null;
              const cleanRes = await toCleanResponse(res);
              return cache.put(assetUrl, cleanRes);
            })
            .catch(() => null)
        )
      )
    ).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.map((key) => {
          if (key !== CACHE_NAME) {
            return caches.delete(key);
          }
        })
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  // Navigasi HTML (termasuk /index.html dari PWA start_url lama):
  // Network-First + bersihkan response redirected agar tidak pernah memicu ERR_FAILED
  if (event.request.mode === 'navigate') {
    const isRootHtml = (url.pathname === '/' || url.pathname === '/index.html');
    const targetUrl = isRootHtml ? './' : event.request.url;
    event.respondWith(
      (async () => {
        try {
          const networkResponse = await fetch(targetUrl, {
            cache: 'no-store',
            redirect: 'follow'
          });
          if (networkResponse && networkResponse.ok) {
            const cleanRes = await toCleanResponse(networkResponse);
            if (isRootHtml) {
              const cache = await caches.open(CACHE_NAME);
              await cache.put('./', cleanRes.clone());
            }
            return cleanRes;
          }
        } catch (_) {
          // Lanjut ke fallback cache di bawah saat offline / jaringan gagal
        }
        const cache = await caches.open(CACHE_NAME);
        const cached = (await cache.match('./')) || (await cache.match('./index.html'));
        if (cached) {
          return toCleanResponse(cached);
        }
        return Response.error();
      })()
    );
    return;
  }

  // Vendor statis besar: Cache-First (0 unduh ulang setiap buka web di sinyal 4G lapangan)
  const isImmutableVendor = (
    url.pathname.endsWith('/xlsx.full.min.js') ||
    url.pathname.endsWith('/tailwind.min.css') ||
    url.pathname.endsWith('/manifest.json')
  );
  if (isImmutableVendor) {
    event.respondWith(
      caches.match(event.request).then((cached) => {
        if (cached) return cached;
        return fetch(event.request).then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200 && !networkResponse.redirected) {
            const responseToCache = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, responseToCache));
          }
          return networkResponse;
        });
      })
    );
    return;
  }

  // Aset aplikasi: Stale-While-Revalidate (instan dari cache versi aktif + perbarui diam-diam di background)
  event.respondWith(
    caches.open(CACHE_NAME).then((cache) =>
      cache.match(event.request).then((cached) => {
        const fetchPromise = fetch(new Request(event.request.url, { cache: 'no-store' }))
          .then((networkResponse) => {
            if (networkResponse && networkResponse.status === 200 && !networkResponse.redirected) {
              cache.put(event.request, networkResponse.clone());
            }
            return networkResponse;
          })
          .catch(() => cached || Response.error());
        return cached || fetchPromise;
      })
    )
  );
});
