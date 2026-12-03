const CACHE = 'vermittlungssystem-v12';
const APP_SHELL = [
  './', './index.html', './style.css?v=notify2', './app.js?v=excel-export1', './orders-export.js?v=3', './config.js', './manifest.json',
  './icon-192.png', './icon-512.png'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE)
      .then(cache => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);

  // Supabase/API requests are on another origin and are never cached here.
  if (url.origin !== self.location.origin || request.method !== 'GET') return;

  // Always try the current GitHub Pages file first. If offline, use the cached copy.
  event.respondWith(
    fetch(request)
      .then(response => {
        const copy = response.clone();
        caches.open(CACHE).then(cache => cache.put(request, copy));
        return response;
      })
      .catch(() => caches.match(request).then(cached => cached || caches.match('./index.html')))
  );
});
