import { useSyncExternalStore } from 'react';

/**
 * Where the floating "חסר לי כאן" button sits (Content2 UI2). The choice is per device (localStorage, never the account: a phone and a
 * wide monitor want different places). The button always rests against one screen edge, so a position is the edge plus how far along it:
 * `t` is 0 at the start of the edge (top or left) and 1 at the end (bottom or right). Because it is a fraction, a resized window or a
 * folded sidebar moves the button with the edge instead of leaving it behind.
 */
export type FabEdge = 'left' | 'right' | 'top' | 'bottom';
export interface FabPos {
  edge: FabEdge;
  t: number;
}
/** The box the button must stay inside (viewport pixels): clear of the top bar, the sidebar and the phone tab bar. */
export interface FabBounds {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export const FAB_KEY = 'atlas:gap-fab';
const EDGES: readonly FabEdge[] = ['left', 'right', 'top', 'bottom'];

const clamp01 = (n: number) => (Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 1);

/** Hebrew (right to left): the main default is the bottom-left corner. English: the mirror, bottom-right. */
export const defaultFabPos = (rtl: boolean): FabPos => ({ edge: rtl ? 'left' : 'right', t: 1 });

export function parseFabPos(raw: string | null): FabPos | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<FabPos> | null;
    if (v && EDGES.includes(v.edge as FabEdge) && typeof v.t === 'number') return { edge: v.edge as FabEdge, t: clamp01(v.t) };
  } catch {
    // a broken value is the same as none
  }
  return null;
}

const span = (b: FabBounds, size: number) => ({ w: Math.max(0, b.right - b.left - size), h: Math.max(0, b.bottom - b.top - size) });

/** The top-left corner of the button for a position. */
export function placeFab(pos: FabPos, size: number, b: FabBounds): { x: number; y: number } {
  const { w, h } = span(b, size);
  switch (pos.edge) {
    case 'left':
      return { x: b.left, y: b.top + pos.t * h };
    case 'right':
      return { x: b.left + w, y: b.top + pos.t * h };
    case 'top':
      return { x: b.left + pos.t * w, y: b.top };
    case 'bottom':
      return { x: b.left + pos.t * w, y: b.top + h };
  }
}

/** The nearest edge for a button dropped with its top-left corner at (x, y). */
export function snapFab(x: number, y: number, size: number, b: FabBounds): FabPos {
  const { w, h } = span(b, size);
  const cx = Math.min(w, Math.max(0, x - b.left));
  const cy = Math.min(h, Math.max(0, y - b.top));
  const d: Array<[FabEdge, number]> = [
    ['left', cx],
    ['right', w - cx],
    ['top', cy],
    ['bottom', h - cy],
  ];
  const [edge] = d.reduce((a, c) => (c[1] < a[1] ? c : a));
  const along = edge === 'left' || edge === 'right' ? (h ? cy / h : 1) : w ? cx / w : 1;
  return { edge, t: clamp01(along) };
}

/**
 * One arrow key. Along the edge it slides the button by `step` pixels; toward the middle of the screen it jumps to the opposite edge;
 * away from the screen it does nothing. Keys are physical (ArrowLeft is always left), like the arrows on the keyboard.
 */
export function nudgeFab(pos: FabPos, key: string, step: number, size: number, b: FabBounds): FabPos {
  const { w, h } = span(b, size);
  const along = pos.edge === 'left' || pos.edge === 'right' ? h : w;
  const dt = along ? step / along : 1;
  if (pos.edge === 'left' || pos.edge === 'right') {
    if (key === 'ArrowUp') return { ...pos, t: clamp01(pos.t - dt) };
    if (key === 'ArrowDown') return { ...pos, t: clamp01(pos.t + dt) };
    if (key === 'ArrowRight' && pos.edge === 'left') return { ...pos, edge: 'right' };
    if (key === 'ArrowLeft' && pos.edge === 'right') return { ...pos, edge: 'left' };
  } else {
    if (key === 'ArrowLeft') return { ...pos, t: clamp01(pos.t - dt) };
    if (key === 'ArrowRight') return { ...pos, t: clamp01(pos.t + dt) };
    if (key === 'ArrowDown' && pos.edge === 'top') return { ...pos, edge: 'bottom' };
    if (key === 'ArrowUp' && pos.edge === 'bottom') return { ...pos, edge: 'top' };
  }
  return pos;
}

// ----- storage ------------------------------------------------------------------------------------------------

const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
let memory: string | null = null;

function read(): string | null {
  try {
    return localStorage.getItem(FAB_KEY);
  } catch {
    return memory; // storage blocked: the choice lasts until the page closes
  }
}

export function saveFabPos(pos: FabPos | null): void {
  const raw = pos ? JSON.stringify({ edge: pos.edge, t: Math.round(pos.t * 1000) / 1000 }) : null;
  memory = raw;
  try {
    if (raw) localStorage.setItem(FAB_KEY, raw);
    else localStorage.removeItem(FAB_KEY);
  } catch {
    // see read()
  }
  emit();
}

/** Back to the default corner (the "איפוס מיקום" button in the preferences). */
export const resetFabPos = () => saveFabPos(null);

function subscribe(l: () => void) {
  listeners.add(l);
  const onStorage = (e: StorageEvent) => e.key === FAB_KEY && l();
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(l);
    window.removeEventListener('storage', onStorage);
  };
}

/** The saved position, or null while the button is in its default corner. */
export function useSavedFabPos(): FabPos | null {
  const raw = useSyncExternalStore(subscribe, read, () => null);
  return parseFabPos(raw);
}
