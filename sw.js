/**
 * C109 Tokyo Big Sight 3D Navigator · Offline-First Service Worker
 * Pre-caches all app assets (including bundled Three.js) so the app works
 * smoothly inside Tokyo Big Sight even when mobile networks are congested!
 */
const CACHE_NAME = 'c109-bigsight-3d-v29';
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
  event.respondWith(
    caches.match(event.request).then((cached) => {
      const networkFetch = fetch(event.request)
        .then((resp) => {
          if (resp && resp.status === 200 && resp.type === 'basic') {
            const clone = resp.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
          }
          return resp;
        })
        .catch(() => cached);
      return cached || networkFetch;
    })
  );
});
