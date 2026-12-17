import { useSyncExternalStore } from 'react';
import { WifiOff } from 'lucide-react';

const subscribe = (cb: () => void) => {
  window.addEventListener('online', cb);
  window.addEventListener('offline', cb);
  return () => {
    window.removeEventListener('online', cb);
    window.removeEventListener('offline', cb);
  };
};
const snapshot = () => navigator.onLine;
const server = () => true;

/** True while the browser reports no connection. */
export function useOnline(): boolean {
  return useSyncExternalStore(subscribe, snapshot, server);
}

/** A soft orange strip under the top bar while offline; it never blocks the page (board S-06). */
export function OfflineBar() {
  const online = useOnline();
  if (online) return null;
  return (
    <p role="status" className="m-0 flex items-center gap-2 bg-warn-s px-4 py-2 text-sm font-semibold text-warn lg:px-8">
      <WifiOff className="size-4 shrink-0" aria-hidden="true" />
      אין חיבור לאינטרנט. ההתקדמות נשמרת במכשיר ותסתנכרן כשהחיבור יחזור.
    </p>
  );
}
