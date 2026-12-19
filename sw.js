const CACHE = 'noor-quran-v31';
const CORE = ['./', './index.html', './kfgqpc-hafs-3.0.woff', './tafsir.json'];

self.addEventListener('install', e => {
  // no skipWaiting here: a new version waits until the page asks for it
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)));
});

self.addEventListener('message', e => {
  if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  // private pages and APIs never touch the cache (the /stats URL carries its key)
  if (url.pathname.startsWith('/stats') || url.pathname.startsWith('/api/')) return;

  if (e.request.mode === 'navigate') {
    // Network first so a new version shows up immediately, cache as the offline fallback.
    e.respondWith(
      fetch(e.request).then(r => {
        const copy = r.clone();
        caches.open(CACHE).then(c => c.put('./index.html', copy));
        return r;
      }).catch(() => caches.match('./index.html').then(hit => hit || caches.match('./')))
    );
    return;
  }

  if (/\.(json|woff2?|ttf)$/.test(url.pathname)) {
    e.respondWith(
      caches.match(e.request).then(hit => hit || fetch(e.request).then(r => {
        const copy = r.clone();
        caches.open(CACHE).then(c => c.put(e.request, copy));
        return r;
      }))
    );
  }
});
