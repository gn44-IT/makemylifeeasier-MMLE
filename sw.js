// Caches the app's own files only. Your data lives in localStorage and never passes through here.
// RAISE THE VERSION WITH EVERY CHANGE to any file below: all files are then replaced together,
// and the new version shows the next time the app is opened.
const CACHE = 'diario-abc-v8';
const FILES = ['./', 'style.css', 'app.js', 'core.js', 'fare.js', 'sport.js', 'ciclo.js', 'note.js', 'finanze.js', 'xlsx.js', 'diario.js', 'manifest.webmanifest', 'figtree.woff2', 'icon-180.png', 'icon-192.png', 'icon-512.png'];
self.addEventListener('install', e => e.waitUntil(
  caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, {cache: 'reload'})))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('diario-abc-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET' || !r.url.startsWith(self.registration.scope)) return;
  const key = r.mode === 'navigate' ? self.registration.scope : r.url;
  e.respondWith(caches.open(CACHE).then(c => c.match(key)).then(hit => hit || fetch(r)));
});
