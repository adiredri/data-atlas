import { useSyncExternalStore } from 'react';

/*
  The entries a reader saved with the bookmark button: kept in this browser only (localStorage), one list of ids.
  `useSaved` re-renders on a change here and in another tab.
*/
const KEY = 'atlas:library:saved';
const listeners = new Set<() => void>();
let cache: string[] | null = null;

function read(): string[] {
  if (cache) return cache;
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown;
    cache = Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    cache = [];
  }
  return cache;
}

function write(next: string[]) {
  cache = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* private window: saved until the page closes */
  }
  listeners.forEach((l) => l());
}

export const toggleSaved = (id: string) => {
  const cur = read();
  write(cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]);
};

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key !== KEY) return;
    cache = null;
    listeners.forEach((l) => l());
  });
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** The saved ids (a new array only when the list changed). */
export const useSaved = (): readonly string[] => useSyncExternalStore(subscribe, read, () => []);
