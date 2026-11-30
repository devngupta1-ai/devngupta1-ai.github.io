// Offline support: pehle internet se, na mile to saved copy
const CACHE = 'neet-cracker-v3';
const SDK = 'https://www.gstatic.com/firebasejs/13.1.0/';
const FILES = ['./', 'index.html', 'style.css', 'app.js', 'data.js', 'syllabus.js', 'demo-data.js', 'firebase-config.js', 'manifest.json', 'icon-192.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const url = e.request.url;
  if (e.request.method !== 'GET' || !(url.startsWith(self.location.origin) || url.startsWith(SDK))) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || Response.error())));
});
