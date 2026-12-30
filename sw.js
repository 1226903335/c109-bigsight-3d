/**
 * C109 Tokyo Big Sight 3D Navigator · Comiket Lie-Fi & Airplane-Mode Bulletproof Service Worker (v68)
 * - Cache-First with instant local disk serving (<10ms even in Airplane Mode or Big Sight 4G congestion!).
 * - Ignores query strings (?v=56 etc.) on cache lookup and falls back to ./index.html for navigations.
 * - Quietly revalidates in the background with a strict 4-second abort timeout so flaky venue signal
 *   NEVER blocks or hangs page reloads.
 */
const CACHE_NAME = 'c109-bigsight-3d-v68';
const ASSETS = [
  './',
  './index.html',
  './styles.css',
  './manifest.json',
  './icon.svg',
  './vendor/three.module.min.js',
  './vendor/OrbitControls.js',
  './js/venue-data.js',
  './js/circle-catalog.js',
  './js/mail-order.js',
  './js/corp-freebies.js',
  './js/tracker-store.js',
  './js/day-plans.js',
  './js/pathfinder.js',
  './js/pdr.js',
  './js/scene3d.js',
  './js/app.js',
];

async function precacheAll(forceReload = true) {
  const cache = await caches.open(CACHE_NAME);
  await Promise.all(
    ASSETS.map(async (asset) => {
      const req = forceReload ? new Request(asset, { cache: 'reload' }) : new Request(asset);
      const resp = await fetch(req);
      if (resp && resp.status === 200) {
        await cache.put(new Request(asset), resp.clone());
      }
    })
  );
  return cache;
}

async function getCacheStatus() {
  try {
    const cache = await caches.open(CACHE_NAME);
    const keys = await cache.keys();
    return {
      cacheName: CACHE_NAME,
      cached: keys.length,
      total: ASSETS.length,
      ready: keys.length >= ASSETS.length,
    };
  } catch {
    return { cacheName: CACHE_NAME, cached: 0, total: ASSETS.length, ready: false };
  }
}

async function broadcastToClients(msg) {
  const clients = await self.clients.matchAll({ includeUncontrolled: true, type: 'window' });
  for (const client of clients) {
    client.postMessage(msg);
  }
}

function fetchWithTimeout(request, timeoutMs = 4000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  return fetch(request, { signal: ctrl.signal }).finally(() => clearTimeout(timer));
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    precacheAll(true)
      .catch(() => caches.open(CACHE_NAME).then((c) => c.addAll(ASSETS)))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
      .then(() => getCacheStatus())
      .then((st) => broadcastToClients({ type: 'SW_OFFLINE_READY', ...st }))
  );
});

self.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  } else if (data.type === 'GET_CACHE_STATUS') {
    event.waitUntil(
      getCacheStatus().then((st) => {
        if (event.source) event.source.postMessage({ type: 'SW_CACHE_STATUS', ...st });
        else broadcastToClients({ type: 'SW_CACHE_STATUS', ...st });
      })
    );
  } else if (data.type === 'FORCE_PRECACHE') {
    event.waitUntil(
      precacheAll(true)
        .then(() => getCacheStatus())
        .then((st) => broadcastToClients({ type: 'SW_PRECACHE_DONE', ok: true, ...st }))
        .catch(async (err) => {
          const st = await getCacheStatus();
          await broadcastToClients({
            type: 'SW_PRECACHE_DONE',
            ok: false,
            error: err?.message || 'offline',
            ...st,
          });
        })
    );
  }
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  // Let direct download of the standalone single-file HTML go straight to network
  if (url.pathname.endsWith('c109-offline.html')) return;

  const isNavigate = event.request.mode === 'navigate';
  const isVendor = url.pathname.includes('/vendor/');

  event.respondWith(
    (async () => {
      // 1. Instant local Cache-First lookup (ignoring ?v=xx query strings!)
      let cached = await caches.match(event.request, { ignoreSearch: true });
      if (!cached && isNavigate) {
        cached =
          (await caches.match('./index.html', { ignoreSearch: true })) ||
          (await caches.match('./', { ignoreSearch: true }));
      }

      if (cached) {
        // Silently revalidate non-vendor assets in the background with a strict 4s timeout
        // so Comiket Lie-Fi NEVER slows down or breaks reloads!
        if (!isVendor) {
          const bgReq = isNavigate ? new Request('./index.html') : new Request(url.origin + url.pathname);
          event.waitUntil(
            fetchWithTimeout(bgReq, 4000)
              .then(async (resp) => {
                if (resp && resp.status === 200 && resp.type === 'basic') {
                  const cache = await caches.open(CACHE_NAME);
                  await cache.put(bgReq, resp.clone());
                  if (isNavigate) await cache.put(new Request('./'), resp.clone());
                }
              })
              .catch(() => {})
          );
        }
        return cached;
      }

      // 2. Cache miss (e.g. very first load before SW install completes): fetch & populate cache
      try {
        const resp = await fetchWithTimeout(event.request, 10000);
        if (resp && resp.status === 200 && resp.type === 'basic') {
          const cache = await caches.open(CACHE_NAME);
          const storeKey = isNavigate ? new Request('./index.html') : new Request(url.origin + url.pathname);
          cache.put(storeKey, resp.clone());
        }
        return resp;
      } catch {
        if (isNavigate) {
          const fallback =
            (await caches.match('./index.html', { ignoreSearch: true })) ||
            (await caches.match('./', { ignoreSearch: true }));
          if (fallback) return fallback;
        }
        return new Response('Offline cache not ready yet. Please open once with Wi-Fi.', {
          status: 503,
          headers: { 'Content-Type': 'text/plain; charset=utf-8' },
        });
      }
    })()
  );
});
