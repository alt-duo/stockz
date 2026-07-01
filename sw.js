// Service worker for Market Pulse. Two jobs:
// 1. Cache the app shell so the page itself still loads offline.
// 2. Stale-while-revalidate for the cross-origin API/proxy calls (Yahoo via
//    jina, Nasdaq, Wikipedia, Bing, Finnhub) so a flaky connection shows the
//    last-known data instead of a blank/broken card. This sits below the
//    page's own localStorage cache — it's a safety net for when that misses.
const CACHE_NAME = 'market-pulse-v2';
const APP_SHELL = ['./', './index.html'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  const isAppShell = req.mode === 'navigate' || APP_SHELL.some((p) => req.url.endsWith(p));

  if (isAppShell) {
    // Network-first: this app changes often, so a returning visitor should
    // always get the latest index.html when online. Cache is purely the
    // offline fallback, updated opportunistically on every successful load.
    event.respondWith(
      fetch(req).then((res) => {
        if (res.ok) caches.open(CACHE_NAME).then((cache) => cache.put(req, res.clone()));
        return res;
      }).catch(() => caches.match(req))
    );
    return;
  }

  if (url.origin !== self.location.origin) {
    // Stale-while-revalidate: serve cached instantly if we have it, refresh in
    // the background, and fall back to cache if the network request fails.
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(req);
        const network = fetch(req).then((res) => {
          if (res.ok) cache.put(req, res.clone());
          return res;
        }).catch(() => cached);
        return cached || network;
      })
    );
  }
});
