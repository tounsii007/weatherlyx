/* WeatherlyX service worker — stale-while-revalidate for API + offline shell. */
/* eslint-disable no-restricted-globals */

// v2: bumped to evict cache entries created before the cache-poisoning
// guards (sw.js commit 898e5f2). Existing installs may have /v1/places/search
// query strings persisted — the activate handler will drop the old caches.
const VERSION = 'v2';
const SHELL_CACHE = `wxlyx-shell-${VERSION}`;
const API_CACHE = `wxlyx-api-${VERSION}`;
const SHELL_URLS = [
  '/',
  '/offline',
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL_CACHE);
    await cache.addAll(SHELL_URLS).catch(() => {});
    self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter((k) => !k.endsWith(VERSION))
        .map((k) => caches.delete(k))
    );
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // 1. API: stale-while-revalidate
  //    Guard against paths that must never be cached:
  //      • /stream  — SSE connections (EventSource); the SW buffers the body
  //                   which breaks the streaming contract entirely.
  //      • /me/*    — user-specific data; must revalidate after auth changes.
  //      • /places/search?q=…
  //                 — user-typed search queries are PII; never persist them
  //                   in the API cache, which survives logout.
  if (/\/v1\/(weather|places|airquality|alerts)/.test(url.pathname)) {
    if (url.pathname.endsWith('/stream')) return;
    if (url.pathname.includes('/me/')) return;
    if (url.pathname.includes('/places/search') && url.search) return;
    event.respondWith(swr(req, API_CACHE));
    return;
  }

  // 2. Same-origin navigations: network-first, fall back to offline shell
  if (req.mode === 'navigate' && url.origin === self.location.origin) {
    event.respondWith(networkFirst(req, SHELL_CACHE));
    return;
  }

  // 3. Static assets: cache-first
  if (url.origin === self.location.origin && /\.(?:js|css|woff2?|png|svg|webp|ico)$/.test(url.pathname)) {
    event.respondWith(cacheFirst(req, SHELL_CACHE));
  }
});

async function swr(req, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(req);
  const network = fetch(req).then((res) => {
    if (res.ok) cache.put(req, res.clone());
    return res;
  }).catch(() => cached);
  return cached
    ? (network.then((fresh) => fresh ?? cached), cached)
    : network;
}

async function networkFirst(req, cacheName) {
  try {
    const res = await fetch(req);
    if (res.ok) {
      const cache = await caches.open(cacheName);
      cache.put(req, res.clone());
    }
    return res;
  } catch {
    const cache = await caches.open(cacheName);
    return (await cache.match(req)) ?? cache.match('/offline');
  }
}

async function cacheFirst(req, cacheName) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(req);
  if (hit) return hit;
  const fresh = await fetch(req);
  if (fresh.ok) cache.put(req, fresh.clone());
  return fresh;
}

self.addEventListener('push', (event) => {
  if (!event.data) return;
  const data = event.data.json();
  event.waitUntil(self.registration.showNotification(data.title ?? 'WeatherlyX', {
    body: data.body,
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    data: data.url ? { url: data.url } : undefined,
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = event.notification.data?.url ?? '/';
  event.waitUntil(self.clients.matchAll({ type: 'window' }).then((cs) => {
    const existing = cs.find((c) => c.url.endsWith(target));
    if (existing) return existing.focus();
    return self.clients.openWindow(target);
  }));
});
