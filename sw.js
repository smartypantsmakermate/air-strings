// Network first, so updates arrive; the saved copy is used offline. The large model files are cache first.
const C = 'air-strings-2';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== C).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET' || !r.url.startsWith('http')) return;
  const put = async res => { if (res.ok || res.type === 'opaque') (await caches.open(C)).put(r, res.clone()); return res; };
  e.respondWith(r.url.includes('/vendor/') ? caches.match(r).then(h => h || fetch(r).then(put)) : fetch(r).then(put).catch(() => caches.match(r)));
});
