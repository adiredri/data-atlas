import { useCallback, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';
import { cn } from './cn';

/** Widths are kept in rem at the 16px root, so a wider screen (17px or 18px root) keeps the same proportions. */
const remPx = () => parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;

/**
 * The width of a side menu that the reader drags (round 7, G3), remembered under `key` (in rem). `reset` goes back to `initial`.
 */
export function useRememberedWidth(key: string, initial: number, min: number, max: number) {
  const clamp = useCallback((w: number) => Math.min(max, Math.max(min, Math.round(w * 4) / 4)), [min, max]);
  const [width, setW] = useState<number>(() => {
    try {
      const v = Number(localStorage.getItem(key));
      if (Number.isFinite(v) && v > 0) return clamp(v);
    } catch {
      /* private window */
    }
    return initial;
  });
  const set = useCallback(
    (w: number) => {
      const next = clamp(w);
      setW(next);
      try {
        if (next === initial) localStorage.removeItem(key);
        else localStorage.setItem(key, String(next));
      } catch {
        /* the width then lasts until the page closes */
      }
    },
    [clamp, initial, key],
  );
  return { width, setWidth: set, reset: () => set(initial), min, max };
}

/**
 * The drag edge of a resizable menu (like an Excel column): drag it, or focus it and use the arrow keys; a double click goes
 * back to the default width. It sits on the inline-end edge of `target`, which must be `relative`.
 */
export function ResizeHandle({
  target,
  width,
  min,
  max,
  onWidth,
  onReset,
  label,
  className,
}: {
  target: RefObject<HTMLElement | null>;
  /** the current width in rem */
  width: number;
  min: number;
  max: number;
  onWidth: (rem: number) => void;
  onReset: () => void;
  label: string;
  className?: string;
}) {
  const [dragging, setDragging] = useState(false);
  const onDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    document.documentElement.dataset.resizing = '';
  };
  const stop = () => {
    setDragging(false);
    delete document.documentElement.dataset.resizing;
  };
  const onMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const el = target.current;
    if (!dragging || !el) return;
    const r = el.getBoundingClientRect();
    // RTL: the menu grows as the pointer moves left, away from its start edge
    const rtl = getComputedStyle(el).direction === 'rtl';
    onWidth((rtl ? r.right - e.clientX : e.clientX - r.left) / remPx());
  };
  const onKey = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 2 : 1;
    const rtl = getComputedStyle(e.currentTarget).direction === 'rtl';
    const grow = rtl ? 'ArrowLeft' : 'ArrowRight';
    const shrink = rtl ? 'ArrowRight' : 'ArrowLeft';
    if (e.key === grow) onWidth(width + step);
    else if (e.key === shrink) onWidth(width - step);
    else if (e.key === 'Home') onWidth(min);
    else if (e.key === 'End') onWidth(max);
    else return;
    e.preventDefault();
  };
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={width}
      tabIndex={0}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={stop}
      onPointerCancel={stop}
      onKeyDown={onKey}
      onDoubleClick={onReset}
      title="גררו לשינוי הרוחב. לחיצה כפולה מחזירה לגודל הרגיל"
      data-dragging={dragging || undefined}
      className={cn(
        'group absolute inset-y-0 -inset-e-1 z-10 w-2 cursor-col-resize touch-none outline-none max-lg:hidden',
        'after:absolute after:inset-y-3 after:inset-e-0.5 after:w-0.75 after:rounded-full after:bg-pri after:opacity-0 after:transition-opacity',
        'hover:after:opacity-100 focus-visible:after:opacity-100 data-dragging:after:opacity-100',
        className,
      )}
    />
  );
}
