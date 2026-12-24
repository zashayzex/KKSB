/* KipKul Staff PWA service worker.
   Caches the app shell only. Network is always tried first so a corrected
   app.js / style.css shows up on the next reload; the cache is only used when
   the device is offline. API calls (Google Apps Script, or the same-origin
   /api endpoint used by server.js in local mode) are never intercepted or
   cached, so login, attendance and approvals always use live server data.
   When you deploy a new app version, increase the version in CACHE_NAME. */

const CACHE_NAME = 'kipkul-shell-v0.2.2';
const APP_SHELL = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './manifest.json',
  './logo.png',
  './icons/favicon.png',
  './icons/apple-touch-icon.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

function putInCache(request, response) {
  if (response && response.ok) {
    const copy = response.clone();
    caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
  }
  return response;
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  // Only handle our own static files. The Apps Script API is cross-origin.
  if (url.origin !== self.location.origin) return;
  // Local mode (server.js) serves the API from the same origin at /api.
  // Never intercept or cache it.
  if (url.pathname === '/api' || url.pathname.indexOf('/api/') === 0) return;

  if (request.mode === 'navigate') {
    // Pages: network first, fall back to the cached shell when offline.
    event.respondWith(
      fetch(request)
        .then((response) => {
          putInCache('./index.html', response.clone());
          return response;
        })
        .catch(() =>
          caches.match('./index.html')
            .then((cached) => cached || caches.match('./'))
            .then((cached) => cached || Response.error())
        )
    );
    return;
  }

  // Static files: network first, fall back to cache when offline. Cached
  // copies of the shell files are also refreshed whenever the network works.
  event.respondWith(
    fetch(request)
      .then((response) => putInCache(request, response))
      .catch(() =>
        caches.match(request).then((cached) => cached || Response.error())
      )
  );
});
