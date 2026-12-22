/*
  Offline support for phones (ADR 0039). Hand-written, no dependency. Registered only on a phone (features/offline).
  The build replaces __BUILD__ and the two lists (vite.config.ts), so every deploy is a new worker.

  Rules: only same-origin GET requests of the paths below are ever answered or stored. Supabase, sign-in and every other
  host go straight to the network and are never cached.
*/
const BUILD = '__BUILD__';
/** what index.html needs to start: stored at install */
const SHELL = self.__SHELL__ || [];
/** every other built file: stored when the page asks (idle, not on Save-Data) */
const ASSETS = self.__ASSETS__ || [];

const APP = `atlas-app-${BUILD}`;
const CONTENT = 'atlas-content';
const FILES = 'atlas-files';
const CONTENT_LIMIT = 260;
const FILES_LIMIT = 60;
/** a weak signal must not hold the app: after this long a stored copy is used */
const WAIT_MS = 4000;

const match = (cache, request) => caches.open(cache).then((c) => c.match(request, { ignoreVary: true }));

async function addMissing(urls) {
  const cache = await caches.open(APP);
  for (const url of urls) {
    if (await cache.match(url, { ignoreVary: true })) continue;
    const res = await fetch(url, { cache: 'no-cache' });
    if (!res.ok) throw new Error(`${url} answered ${res.status}`);
    await cache.put(url, res);
  }
}

/** Stores a copy, drops older versions of the same path (`?v=hash`) and then the oldest entries over the limit. */
async function store(name, request, response, limit) {
  const cache = await caches.open(name);
  const path = new URL(request.url).pathname;
  for (const key of await cache.keys()) {
    if (new URL(key.url).pathname === path) await cache.delete(key);
  }
  await cache.put(request, response);
  const keys = await cache.keys();
  for (const key of keys.slice(0, Math.max(0, keys.length - limit))) await cache.delete(key);
}

async function networkFirst(event, request, name, limit) {
  const stored = await match(name, request);
  const network = fetch(request).then((res) => {
    if (res.ok) event.waitUntil(store(name, request, res.clone(), limit).catch(() => {}));
    return res;
  });
  if (!stored) return network;
  const slow = new Promise((resolve) => setTimeout(resolve, WAIT_MS, stored));
  return Promise.race([network.then((res) => (res.ok ? res : stored)), slow]).catch(() => stored);
}

/** For addresses that name their content (hashed files, `?v=hash`): a stored copy can never be out of date. */
async function cacheFirst(event, request, name, limit) {
  const stored = name === APP ? await caches.match(request, { ignoreVary: true }) : await match(name, request);
  if (stored) return stored;
  const res = await fetch(request);
  if (res.ok) event.waitUntil(store(name, request, res.clone(), limit).catch(() => {}));
  return res;
}

/** A page: the network, so a new deploy shows on the next open; without one, the start page stored with this build. */
async function page(request) {
  const stored = await match(APP, '/index.html');
  if (!stored) return fetch(request);
  const slow = new Promise((resolve) => setTimeout(resolve, WAIT_MS, stored));
  return Promise.race([fetch(request).then((res) => (res.status < 500 ? res : stored)), slow]).catch(() => stored);
}

self.addEventListener('install', (event) => {
  event.waitUntil(addMissing(SHELL).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      // this build and the one before it (a page still open on it may ask for its files)
      const older = (await caches.keys()).filter((k) => k.startsWith('atlas-app-') && k !== APP);
      for (const k of older.slice(0, -1)) await caches.delete(k);
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('message', (event) => {
  if (event.data?.type !== 'warm') return;
  const port = event.ports[0];
  const content = (event.data.urls || []).filter((u) => u.startsWith('/content/'));
  event.waitUntil(
    (async () => {
      await addMissing(ASSETS);
      for (const url of content) {
        const request = new Request(url);
        const fixed = url.includes('?v=');
        if (fixed && (await match(CONTENT, request))) continue;
        const res = await fetch(request, { cache: 'no-cache' });
        if (!res.ok) throw new Error(`${url} answered ${res.status}`);
        await store(CONTENT, request, res, CONTENT_LIMIT);
      }
      port?.postMessage({ ok: true });
    })().catch(() => port?.postMessage({ ok: false })),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || request.headers.has('authorization') || request.headers.has('range')) return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  const path = url.pathname;
  if (request.mode === 'navigate') {
    // `?sw=off` must reach the network even if this worker is the thing that is broken
    if (!url.searchParams.has('sw')) event.respondWith(page(request));
    return;
  }
  if (path.startsWith('/assets/')) event.respondWith(cacheFirst(event, request, APP, Infinity));
  else if (path.startsWith('/content/'))
    event.respondWith(url.searchParams.has('v') ? cacheFirst(event, request, CONTENT, CONTENT_LIMIT) : networkFirst(event, request, CONTENT, CONTENT_LIMIT));
  else if (/^\/(icons|org|interview)\/|^\/(theme-init\.js|manifest\.webmanifest)$/.test(path)) event.respondWith(networkFirst(event, request, FILES, FILES_LIMIT));
});
