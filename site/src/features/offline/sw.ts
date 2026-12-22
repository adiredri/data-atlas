/*
  Registers and removes the service worker (public/sw.js, ADR 0039). Loaded only when needed (features/offline/manifest.ts).
  `?sw=off` removes the worker and everything it stored and keeps it off on this device; `?sw=on` brings it back.
*/
const OFF_KEY = 'atlas:sw';

export function swSwitch(search: string): 'off' | 'on' | null {
  const v = new URLSearchParams(search).get('sw');
  return v === 'off' || v === 'on' ? v : null;
}

const flag = {
  off: (): boolean => {
    try {
      return localStorage.getItem(OFF_KEY) === 'off';
    } catch {
      return false;
    }
  },
  set: (off: boolean): void => {
    try {
      if (off) localStorage.setItem(OFF_KEY, 'off');
      else localStorage.removeItem(OFF_KEY);
    } catch {
      /* storage blocked: the switch lasts for this visit */
    }
  },
};

export async function removeWorker(): Promise<void> {
  const regs = await navigator.serviceWorker.getRegistrations();
  await Promise.all(regs.map((r) => r.unregister()));
  if (typeof caches !== 'undefined') {
    await Promise.all((await caches.keys()).filter((k) => k.startsWith('atlas-')).map((k) => caches.delete(k)));
  }
}

/** Follows the address switch, then registers unless the device is switched off. Resolves to the registration. */
export async function startWorker(search = window.location.search): Promise<ServiceWorkerRegistration | null> {
  const wanted = swSwitch(search);
  if (wanted) flag.set(wanted === 'off');
  if (wanted === 'off' || flag.off()) {
    const controlled = navigator.serviceWorker.controller !== null;
    await removeWorker();
    // the removed worker still serves this page and would store its files again: one reload leaves it behind
    if (controlled) window.location.reload();
    return null;
  }
  const registration = await navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' });
  // an installed app can stay open for days: look for a new build whenever it comes back to the front
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void registration.update().catch(() => {});
  });
  return registration;
}
