// Всё приложение живёт в одном index.html, поэтому старая и новая версии не смешиваются.
// Страница: сначала сеть, через 3 секунды или без сети — сохранённая копия.
const CACHE = 'memograf-1', FONTS = 'memograf-fonts-1';
const CORE = ['./', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png'];

self.addEventListener('install', e => e.waitUntil(
  caches.open(CACHE).then(c => c.addAll(CORE.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));

self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('memograf-') && k !== CACHE && k !== FONTS).map(k => caches.delete(k)))).then(() => self.clients.claim())));

async function page(e) {
  const c = await caches.open(CACHE).catch(() => null), old = await c?.match('./').catch(() => null);
  const net = fetch(e.request, { cache: 'no-cache' }).then(r => {
    // Копия пишется отдельно: переполненная память телефона не должна мешать открыть страницу.
    if (r.ok && !r.redirected && (r.headers.get('content-type') || '').includes('text/html')) { const copy = r.clone(); if (c) e.waitUntil(c.put('./', copy).catch(() => {})); }
    return r;
  });
  if (!old) return net;
  e.waitUntil(net.catch(() => {}));
  const slow = new Promise(ok => setTimeout(ok, 3000, old));
  return Promise.race([net.then(r => r.ok ? r : old, () => old), slow]);
}

self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url), scope = new URL(self.registration.scope);
  if (r.method !== 'GET') return;
  if (r.mode === 'navigate') { if (u.pathname === scope.pathname || u.pathname === scope.pathname + 'index.html') e.respondWith(page(e)); return; }
  if (/^fonts\.(googleapis|gstatic)\.com$/.test(u.hostname))
    e.respondWith(caches.open(FONTS).then(async c => (await c.match(r)) || fetch(r).then(async n => { if (n.ok || n.type === 'opaque') e.waitUntil(c.put(r, n.clone()).catch(() => {})); return n; })));
  else if (u.origin === scope.origin)
    e.respondWith(fetch(r).catch(() => null).then(async n => n?.ok ? n : (await caches.match(r).catch(() => null)) || n || Response.error()));
});
