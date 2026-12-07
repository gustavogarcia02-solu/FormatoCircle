/* Service Worker de FormatoCircle (sw.js) */
const CACHE = 'formatocircle-v2.2';
const SHARED_CACHE = 'fc-shared-temp';
const CORE = [
  './',
  './index.html',
  './css/styles.css',
  './js/config.js',
  './js/backend.js',
  './js/data.js',
  './js/ui.js',
  './js/main.js',
  './js/universal.js',
  './converters/utils.js',
  './converters/zip.js',
  './converters/pdf.js',
  './converters/imagenes.js',
  './converters/documents.js',
  './manifest.json',
  './icon.svg'
];

function getSharedRedirectUrl() {
  try {
    const base = (self.registration && self.registration.scope) || self.location.origin + '/';
    return new URL('./index.html?shared=1', base).href;
  } catch (e) {
    return './index.html?shared=1';
  }
}

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await Promise.all(
      CORE.map(async (asset) => {
        try {
          const res = await fetch(asset, { cache: 'no-cache' });
          if (res && res.ok) {
            await cache.put(asset, res);
          }
        } catch (err) {
          console.warn('No se pudo precachear:', asset, err);
        }
      })
    );
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter((k) => k !== CACHE && k !== SHARED_CACHE)
        .map((k) => caches.delete(k))
    );
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);

  if (e.request.method === 'POST' && url.origin === self.location.origin) {
    e.respondWith((async () => {
      try {
        const formData = await e.request.formData();
        const sharedFile = formData.get('file') || formData.get('files');
        if (sharedFile && typeof sharedFile.arrayBuffer === 'function') {
          const tempCache = await caches.open(SHARED_CACHE);
          const rawName = sharedFile.name || 'archivo_compartido';
          const headers = new Headers({
            'Content-Type': sharedFile.type || 'application/octet-stream',
            'X-File-Name': encodeURIComponent(rawName)
          });
          await tempCache.put('/__shared_file__', new Response(sharedFile, { headers }));
        }
      } catch (err) {
        console.warn('Error procesando archivo compartido en SW:', err);
      }
      return Response.redirect(getSharedRedirectUrl(), 303);
    })());
    return;
  }

  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;

  e.respondWith((async () => {
    try {
      const res = await fetch(e.request);
      if (res && res.ok && res.type === 'basic') {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy)).catch(() => {});
      }
      return res;
    } catch (err) {
      const cached = await caches.match(e.request);
      if (cached) return cached;
      if (e.request.mode === 'navigate') {
        return caches.match('./index.html');
      }
      return new Response('Sin conexión y sin caché disponible.', {
        status: 503,
        statusText: 'Service Unavailable',
        headers: { 'Content-Type': 'text/plain; charset=utf-8' }
      });
    }
  })());
});