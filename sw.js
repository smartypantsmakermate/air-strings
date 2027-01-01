// Network first with a freshness check, so a new release arrives whole; the saved copy is only for offline use.
// The large hand-tracking files never change, so they stay in a cache of their own between releases.
const C = 'air-strings-10', BIG = 'air-strings-vendor-1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== C && x !== BIG).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url); if (r.method !== 'GET' || u.origin !== location.origin) return;
  const save = (name, res) => { if (res.status === 200) { const c = res.clone(); e.waitUntil(caches.open(name).then(k => k.put(r, c)).catch(() => {})); } return res; };
  e.respondWith(u.pathname.includes('/vendor/') ? caches.match(r).then(h => h || fetch(r).then(x => save(BIG, x)))
    : fetch(r.url, {cache: 'no-cache', credentials: 'same-origin'}).then(x => save(C, x)).catch(() => caches.match(r, {ignoreSearch: true})));
});
