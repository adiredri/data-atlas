import type { FeatureManifest } from '@/app/features';
import { PHONE_QUERY } from '@/ui/device';

/*
  Offline support, on a phone only (ADR 0039): a computer and an iPad get no service worker. The shell imports every
  manifest eagerly, so this stays tiny and loads the rest when the page is up and the browser is idle.
*/
if (
  import.meta.env.PROD &&
  !import.meta.env.VITE_PROTO &&
  typeof window !== 'undefined' &&
  'serviceWorker' in navigator &&
  window.matchMedia(PHONE_QUERY).matches
) {
  const start = () => void import('./start').then((m) => m.start()).catch(() => {});
  const idle = () => (window.requestIdleCallback ? window.requestIdleCallback(start) : window.setTimeout(start, 2000));
  if (document.readyState === 'complete') idle();
  else window.addEventListener('load', idle, { once: true });
}

const manifest: FeatureManifest = { id: 'offline', routes: [] };
export default manifest;
