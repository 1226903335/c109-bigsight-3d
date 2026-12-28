/**
 * C109 Tokyo Big Sight 3D Navigator · Network-First + Offline-Fallback Service Worker (v30)
 * - Always fetches fresh HTML/JS/CSS when online so updates appear on the VERY FIRST reload!
 * - Keeps heavy vendor Three.js cache-first for instant loads, and seamlessly serves the full
 *   offline cache inside Tokyo Big Sight when mobile signal drops.
 */
const CACHE_NAME = 'c109-bigsight-3d-v44';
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
  './js/corp-freebies.js',
  './js/tracker-store.js',
  './js/day-plans.js',
  './js/pathfinder.js',
  './js/pdr.js',
  './js/scene3d.js',
  './js/app.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  // Heavy immutable vendor files: Cache-First
  if (url.pathname.includes('/vendor/')) {
    event.respondWith(
      caches.match(event.request).then((cached) => {
        if (cached) return cached;
        return fetch(event.request).then((resp) => {
          if (resp && resp.status === 200 && resp.type === 'basic') {
            const clone = resp.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
          }
          return resp;
        });
      })
    );
    return;
  }

  // App HTML / JS / CSS: Network-First with immediate Offline Cache Fallback!
  event.respondWith(
    fetch(event.request)
      .then((resp) => {
        if (resp && resp.status === 200 && resp.type === 'basic') {
          const clone = resp.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return resp;
      })
      .catch(() => caches.match(event.request))
  );
});
