import { useSyncExternalStore } from 'react';

/** When this phone last finished storing what is needed without a network (ISO time). */
const KEY = 'atlas:offline-ready';
const EVENT = 'atlas:offline-ready';

function read(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function markReady(now = new Date()): void {
  try {
    localStorage.setItem(KEY, now.toISOString());
  } catch {
    /* storage blocked: the line about offline use stays hidden */
  }
  window.dispatchEvent(new Event(EVENT));
}

const subscribe = (cb: () => void) => {
  window.addEventListener(EVENT, cb);
  return () => window.removeEventListener(EVENT, cb);
};

/** True once the next lessons and the review material are stored on this phone. */
export function useOfflineReady(): boolean {
  return useSyncExternalStore(subscribe, () => read() !== null, () => false);
}
