# 0039. A hand-written service worker, registered on phones only

- **Status:** Accepted
- **Date:** 2026-12-22

## Context
The site's owner uses it on a phone for short sessions, often on a train with a weak signal or none, and wants it to feel like an app. A service worker is hard to take back once it is on people's phones: a bad one can keep serving an old site.

## Options considered
1. **A plugin (Workbox, vite-plugin-pwa).** A dependency and generated code for a handful of rules.
2. **A hand-written worker (chosen).** `site/public/sw.js`, about 150 lines. The build writes the file list into it (`vite.config.ts`).

## Decision
- Registered only where `PHONE_QUERY` matches, so a computer and an iPad get no worker.
- Only same-origin GET requests of known paths are answered. Supabase, sign-in and anything with an `Authorization` header are never cached.
- Pages: network first (after 4 seconds, the stored start page), so a new deploy shows on the next open. The stored start page always belongs to the same build as the stored files.
- Hashed files and `/content/...?v=hash`: cache first (their address changes with their content). Other content: network first.
- When idle, and not on Save-Data, the phone stores all built files, the next 5 lessons, the review material and the glossary (about 11MB). SQL and Python engines are not stored: running code needs a network.
- Old caches are removed on a new build; the build before the current one is kept for a page that is still open on it.
- Without a network the stored sign-in is used (`platform/auth/offline.ts`), so an expired token does not send the person to the welcome page.

## Switching it off
- One device: open any page with `?sw=off` (`?sw=on` brings it back).
- Everyone, in an emergency: replace `site/public/sw.js` with the worker below and deploy. It removes itself and every cache.

```js
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const k of await caches.keys()) if (k.startsWith('atlas-')) await caches.delete(k);
      await self.registration.unregister();
      for (const client of await self.clients.matchAll({ type: 'window' })) client.navigate(client.url);
    })(),
  );
});
```
Also remove the registration in `site/src/features/offline/manifest.ts` in the same deploy.

## Consequences
- A phone holds a copy of the site, and each deploy makes it download what changed.
- The vite plugin must keep running after `index.html` is written, or the worker has no file list.
