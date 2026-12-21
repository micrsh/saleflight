const CACHE_NAME = 'saleflight-shell-v11';
const DATA_CACHE = 'saleflight-data-v11';

const APP_SHELL = [
  '/',
  '/index.html',
  '/css/styles.css',
  '/js/data-config.js',
  '/js/app.js',
  '/manifest.webmanifest',
  '/icons/icon.svg',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME && key !== DATA_CACHE)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  const isFirebaseRtdbJson =
    (url.hostname.endsWith('.firebasedatabase.app') || url.hostname.endsWith('.firebaseio.com')) &&
    url.pathname.endsWith('.json');

  // Dữ liệu Firebase Realtime Database: Network-first, cache theo URL chuẩn hóa (bỏ ?t=...) để xem Offline
  if (isFirebaseRtdbJson) {
    const cacheKey = `${url.origin}${url.pathname}`;
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const clone = response.clone();
            caches.open(DATA_CACHE).then((cache) => cache.put(cacheKey, clone));
          }
          return response;
        })
        .catch(() => caches.match(cacheKey))
    );
    return;
  }

  if (url.origin !== self.location.origin) return;

  // Không cache API động (ví dụ /api/push-subscribe)
  if (url.pathname.startsWith('/api/')) return;

  // Dữ liệu giá vé tĩnh local (/data/*.json): Network-first, fallback cache khi offline
  if (url.pathname.startsWith('/data/')) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const clone = response.clone();
            caches.open(DATA_CACHE).then((cache) => cache.put(url.pathname, clone));
          }
          return response;
        })
        .catch(() => caches.match(url.pathname))
    );
    return;
  }

  // App Shell: Stale-While-Revalidate (tải siêu nhanh + âm thầm cập nhật bản mới)
  event.respondWith(
    caches.match(request).then((cached) => {
      const networkFetch = fetch(request)
        .then((response) => {
          if (response.ok) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
          }
          return response;
        })
        .catch(() => cached);

      return cached || networkFetch;
    })
  );
});

self.addEventListener('push', (event) => {
  let payload = {
    title: '✈️ Saleflight 2027',
    body: 'Đã cập nhật giá vé mới nhất. Nhấn để mở app kiểm tra.',
    url: '/?openNotifications=1',
    tag: 'saleflight-push',
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      if (parsed && typeof parsed === 'object') {
        payload = { ...payload, ...parsed };
      }
    } catch {
      const text = event.data.text();
      if (text) payload.body = text;
    }
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      tag: payload.tag || 'saleflight-push',
      renotify: true,
      data: { url: payload.url || '/?openNotifications=1' },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = event.notification.data?.url || '/?openNotifications=1';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ('focus' in client) {
          if ('navigate' in client && targetUrl) {
            client.navigate(targetUrl).catch(() => {});
          }
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
