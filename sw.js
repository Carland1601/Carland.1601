/* CARLAND 1601 — Service Worker
   - Datos y código (HTML, JS, CSS, productos.js, envios.json): SIEMPRE red primero → nunca muestra un catálogo viejo.
     Solo si no hay internet usa la copia guardada.
   - Imágenes de assets/: se muestran de la caché al instante y se actualizan en segundo plano.
   - No toca WhatsApp ni ningún otro sitio. */
const VERSION = 'carland-v11';
const IMG_CACHE = VERSION + '-img';
const PAGE_CACHE = VERSION + '-pages';
const MAX_IMAGES = 300;

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => !k.startsWith(VERSION)).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

async function trim(cacheName, max) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  if (keys.length > max) await Promise.all(keys.slice(0, keys.length - max).map(k => cache.delete(k)));
}

async function networkFirst(req) {
  const cache = await caches.open(PAGE_CACHE);
  try {
    const res = await fetch(req, { cache: 'no-cache' });
    if (res && res.ok) cache.put(req, res.clone());
    return res;
  } catch (e) {
    const hit = await cache.match(req, { ignoreSearch: true });
    if (hit) return hit;
    throw e;
  }
}

async function staleWhileRevalidate(req) {
  const cache = await caches.open(IMG_CACHE);
  const hit = await cache.match(req);
  const refresh = fetch(req).then(res => {
    if (res && res.ok) { cache.put(req, res.clone()); trim(IMG_CACHE, MAX_IMAGES); }
    return res;
  }).catch(() => null);
  return hit || (await refresh) || Response.error();
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (req.mode === 'navigate' || /\.(html|js|css|json|webmanifest)$/i.test(url.pathname) || url.pathname.endsWith('/')) {
    event.respondWith(networkFirst(req));
  } else if (/\.(png|jpe?g|webp|gif|svg|avif)$/i.test(url.pathname)) {
    event.respondWith(staleWhileRevalidate(req));
  }
});
