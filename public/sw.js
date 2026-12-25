/* TripEdit service worker: makes the app open instantly and offline, and spares mobile data on repeat visits.
   build.sh copies this file to public/sw.js and fills in VERSION, so every deploy installs a fresh copy of the app shell.
   Never touches /api/* (payments, AI) or other sites (the caption model has its own cache). Photos are never cached here. */
const VERSION = '4029d6ded6df';
const SHELL = 'shell-' + VERSION;         // the page itself, replaced on each deploy
const STATIC = 'static-v1';                // fonts, icons, on-device AI models: kept across deploys (give a changed file a new name, or bump this)
const PRECACHE = ['/', '/icons/icon-192.png', '/fonts/inter-latin-wght-normal.woff2', '/fonts/plus-jakarta-sans-latin-wght-normal.woff2'];
// The app moved from *.workers.dev to mytripedit.com, which now redirects there. A copy installed on the old address
// would keep opening its stored page forever, so there this worker clears the stored copies, removes itself and
// reloads open tabs, which then follow the redirect to the new address.
const RETIRED = /\.workers\.dev$/.test(self.location.hostname);
if (RETIRED) {
  self.addEventListener('install', () => self.skipWaiting());
  self.addEventListener('activate', e => e.waitUntil(caches.keys().then(keys => Promise.all(keys.map(k => caches.delete(k))))
    .then(() => self.clients.claim()).then(() => self.registration.unregister()).then(() => self.clients.matchAll({ type: 'window' }))
    .then(tabs => Promise.all(tabs.map(t => t.navigate(t.url).catch(() => { }))))));
}

self.addEventListener('install', e => {
  if (RETIRED) return;
  // cache: 'reload' skips the browser's HTTP cache so the new deploy's page is stored, not an old copy
  e.waitUntil(caches.open(SHELL).then(c => Promise.all(PRECACHE.map(u => fetch(u, { cache: 'reload' }).then(r => r.ok && c.put(u, r)).catch(() => { })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  if (RETIRED) return;
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('shell-') && k !== SHELL).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

const isStatic = p => /^\/(fonts|icons|vendor|og|tpl)\//.test(p) || p === '/favicon.ico';

self.addEventListener('fetch', e => {
  const req = e.request; if (RETIRED || req.method !== 'GET') return;
  const url = new URL(req.url); if (url.origin !== location.origin) return;
  const p = url.pathname;
  if (p.startsWith('/api/') || p === '/admin' || p === '/sw.js') return;
  if (req.mode === 'navigate' && (p === '/' || p === '/index.html')) {
    // Returning from a payment (?session_id=...) or any other query: try the network first.
    if (url.search) { e.respondWith(fetch(req).catch(() => caches.match('/', { cacheName: SHELL }))); return; }
    // The page for this version is already stored: open it with no network at all. A new deploy brings a new worker,
    // which stores the new page in the background; it is used from the next launch.
    e.respondWith(caches.match('/', { cacheName: SHELL }).then(r => r || fetch(req).then(res => { if (res.ok) { const copy = res.clone(); caches.open(SHELL).then(c => c.put('/', copy)); } return res; })));
    return;
  }
  if (p.startsWith('/lang/')) {
    // Menu translations change with each deploy, so they live with the page.
    e.respondWith(caches.match(req, { cacheName: SHELL }).then(hit => hit || fetch(req).then(res => { if (res.ok) { const copy = res.clone(); caches.open(SHELL).then(c => c.put(req, copy)); } return res; })));
    return;
  }
  if (isStatic(p) && !req.headers.has('range')) {
    // Fonts, icons and AI models: from the cache when we have them, else download once and keep.
    e.respondWith(caches.match(req, { ignoreVary: true }).then(hit => hit || fetch(req).then(res => {
      if (res.ok && res.status === 200 && res.type === 'basic') { const copy = res.clone(); caches.open(STATIC).then(c => c.put(req, copy)); }
      return res;
    })));
  }
});
