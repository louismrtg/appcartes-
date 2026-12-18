const CACHE_PREFIX = 'mescartes-pwa-';
const FONTS_CACHE = 'mescartes-fonts-v1';

async function precacheAppShell() {
  let revision = 'v1';
  let urls = ['/', '/index.html', '/manifest.json', '/icon.svg', '/icons/icon-192.png'];

  try {
    const resp = await fetch('/sw-precache.json', { cache: 'no-store' });
    if (resp.ok) {
      const data = await resp.json();
      if (typeof data.revision === 'string' && data.revision) {
        revision = data.revision;
      }
      if (Array.isArray(data.urls) && data.urls.length > 0) {
        urls = data.urls;
      }
    }
  } catch {
  }

  const cache = await caches.open(`${CACHE_PREFIX}${revision}`);
  await Promise.allSettled(
    urls.map(async (url) => {
      try {
        const res = await fetch(url, { cache: 'no-cache' });
        if (res.ok) {
          await cache.put(url, res);
        }
      } catch {
      }
    })
  );

  const keys = await caches.keys();
  await Promise.all(
    keys
      .filter((k) => k.startsWith(CACHE_PREFIX) && k !== `${CACHE_PREFIX}${revision}`)
      .map((k) => caches.delete(k))
  );
}

self.addEventListener('install', (event) => {
  event.waitUntil(precacheAppShell().then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

async function cacheFirst(request, cacheName) {
  const cached = await caches.match(request);
  if (cached) {
    return cached;
  }
  const response = await fetch(request);
  if (response && response.ok) {
    const cache = cacheName
      ? await caches.open(cacheName)
      : await getActiveAppCache();
    if (cache) {
      await cache.put(request, response.clone());
    }
  }
  return response;
}

async function getActiveAppCache() {
  const keys = await caches.keys();
  const active = keys.find((k) => k.startsWith(CACHE_PREFIX)) || `${CACHE_PREFIX}v1`;
  return caches.open(active);
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  if (url.origin === self.location.origin && url.pathname.startsWith('/api/')) {
    return;
  }

  if (
    url.hostname === 'fonts.googleapis.com' ||
    url.hostname === 'fonts.gstatic.com'
  ) {
    event.respondWith(
      cacheFirst(request, FONTS_CACHE).catch(() => caches.match(request))
    );
    return;
  }

  if (url.origin !== self.location.origin) {
    return;
  }

  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const networkRes = await fetch(request);
          if (networkRes && networkRes.ok) {
            const cache = await getActiveAppCache();
            await cache.put('/index.html', networkRes.clone());
          }
          return networkRes;
        } catch {
          const cachedIndex =
            (await caches.match('/index.html')) || (await caches.match('/'));
          return cachedIndex || Response.error();
        }
      })()
    );
    return;
  }

  event.respondWith(
    cacheFirst(request, null).catch(() => caches.match(request))
  );
});

self.addEventListener('push', (event) => {
  let title = 'Joyeux Noël Papa';
  let body = "Un petit mot de Louis t'attend. Appuie ici pour l'ouvrir.";
  let url = '/?noel=1';

  if (event.data) {
    try {
      const parsed = event.data.json();
      if (parsed && typeof parsed.title === 'string' && parsed.title.trim()) {
        title = parsed.title.trim();
      }
      if (parsed && typeof parsed.body === 'string' && parsed.body.trim()) {
        body = parsed.body.trim();
      }
      if (parsed && typeof parsed.url === 'string' && parsed.url.trim()) {
        url = parsed.url.trim();
      }
    } catch {
      try {
        const text = event.data.text();
        if (text && text.trim()) {
          body = text.trim();
        }
      } catch {
      }
    }
  }

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: '/icons/icon-192.png',
      badge: '/icons/badge-96.png',
      tag: 'mescartes-christmas',
      renotify: true,
      vibrate: [120, 60, 120],
      data: { url },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetPath =
    (event.notification.data && event.notification.data.url) || '/?noel=1';
  const targetUrl = new URL(targetPath, self.location.origin).href;

  event.waitUntil(
    (async () => {
      const clientList = await self.clients.matchAll({
        type: 'window',
        includeUncontrolled: true,
      });

      for (const client of clientList) {
        if (client.url.startsWith(self.location.origin)) {
          try {
            client.postMessage({ type: 'OPEN_CHRISTMAS' });
          } catch {
          }
          if ('navigate' in client && typeof client.navigate === 'function') {
            try {
              await client.navigate(targetUrl);
            } catch {
            }
          }
          if ('focus' in client) {
            return client.focus();
          }
        }
      }

      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })()
  );
});
