import { startWorker } from './sw';
import { keepReady } from './warm';

/** Registers the worker, then fills the offline copy while nothing else happens. */
export async function start(): Promise<void> {
  const registration = await startWorker();
  if (!registration) return;
  const saveData = () => (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true;
  const warm = () => {
    if (!navigator.onLine || saveData()) return;
    void navigator.serviceWorker.ready.then(keepReady).catch(() => {});
  };
  // a few seconds after the start, so the first screen has the line to itself
  window.setTimeout(warm, 5000);
  window.addEventListener('online', () => window.setTimeout(warm, 3000));
}
