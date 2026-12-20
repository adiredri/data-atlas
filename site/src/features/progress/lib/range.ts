import { useCallback, useSyncExternalStore } from 'react';

/** How many weeks the overview chart and the learning journal look back. The server keeps weekly totals for 12 weeks, so that is the longest choice. */
export const RANGES = [4, 8, 12] as const;
export type Range = (typeof RANGES)[number];
export const DEFAULT_RANGE: Range = 8;
const KEY = 'atlas:progress-range';
const listeners = new Set<() => void>();

const read = (): Range => {
  try {
    const v = Number(localStorage.getItem(KEY));
    return (RANGES as readonly number[]).includes(v) ? (v as Range) : DEFAULT_RANGE;
  } catch {
    return DEFAULT_RANGE;
  }
};
let memory: Range | null = null;
const snapshot = (): Range => memory ?? read();
const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => void listeners.delete(cb);
};

/** The range of the progress pages, remembered on this device and shared by the tab bar and the pages under it. */
export function useRange(): [Range, (r: Range) => void] {
  const range = useSyncExternalStore(subscribe, snapshot, () => DEFAULT_RANGE);
  const set = useCallback((r: Range) => {
    memory = r;
    try {
      localStorage.setItem(KEY, String(r));
    } catch {
      /* private window: the choice lasts until the page closes */
    }
    listeners.forEach((l) => l());
  }, []);
  return [range, set];
}

export const rangeLabel = (r: Range) => `${r} שבועות אחרונים`;
