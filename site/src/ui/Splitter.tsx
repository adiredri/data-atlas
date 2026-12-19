import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type RefObject } from 'react';
import { cn } from './cn';

/**
 * A draggable divider between two panes (arena problem page: statement | editor, editor / result).
 *
 * It resizes the pane that comes BEFORE it (the inline-start pane for a `columns` splitter, the pane above for a `rows` one):
 * dragging toward the inline-end / block-end grows that pane. So in a right-to-left page, dragging the handle to the left makes
 * the pane on its right wider, with no per-language maths in the caller.
 *
 * Sizes are in rem, or in percent of `basis` (the container the panes live in) when `basis` is given. The caller owns the
 * number: `getBase` says how big the pane is right now (so a pane that was sized by its content can start from that), and
 * `onChange` receives the new size, already clamped to `min` / `max`.
 *
 * Keyboard: arrow keys move it (Shift for bigger steps), Home / End go to the limits, Enter, Escape or a double click reset it.
 */
export function Splitter({
  orientation,
  label,
  min,
  max,
  getBase,
  onChange,
  onReset,
  basis,
  value,
  className,
}: {
  /** `columns`: a vertical bar between two side-by-side panes. `rows`: a horizontal bar between a pane above and one below. */
  orientation: 'columns' | 'rows';
  label: string;
  min: number;
  max: number;
  getBase: () => number;
  onChange: (next: number) => void;
  onReset?: () => void;
  basis?: RefObject<HTMLElement | null>;
  /** only for the screen reader's "current value"; the caller may not know it before the first drag */
  value?: number | null;
  className?: string;
}) {
  const [dragging, setDragging] = useState(false);
  const start = useRef<{ pos: number; base: number } | null>(null);
  const columns = orientation === 'columns';
  const unit = basis ? '%' : 'rem';

  const clamp = useCallback((n: number) => Math.min(max, Math.max(min, n)), [min, max]);
  /** one pixel of pointer travel, in the unit of the size */
  const perPx = () => {
    if (basis?.current) {
      const r = basis.current.getBoundingClientRect();
      const total = columns ? r.width : r.height;
      return total > 0 ? 100 / total : 0;
    }
    const root = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    return 1 / root;
  };
  /** which way the inline axis runs on this page */
  const rtl = () => (typeof document !== 'undefined' ? getComputedStyle(document.documentElement).direction === 'rtl' : true);
  const sign = () => (columns && rtl() ? -1 : 1);

  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    start.current = { pos: columns ? e.clientX : e.clientY, base: getBase() };
    setDragging(true);
  };
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const s = start.current;
    if (!s) return;
    const delta = ((columns ? e.clientX : e.clientY) - s.pos) * sign() * perPx();
    onChange(clamp(s.base + delta));
  };
  const stop = () => {
    start.current = null;
    setDragging(false);
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = (e.shiftKey ? 8 : 2) * (basis ? 2 : 1);
    const grow = columns ? (rtl() ? 'ArrowLeft' : 'ArrowRight') : 'ArrowDown';
    const shrink = columns ? (rtl() ? 'ArrowRight' : 'ArrowLeft') : 'ArrowUp';
    if (e.key === grow) onChange(clamp(getBase() + step));
    else if (e.key === shrink) onChange(clamp(getBase() - step));
    else if (e.key === 'Home') onChange(min);
    else if (e.key === 'End') onChange(max);
    else if ((e.key === 'Enter' || e.key === 'Escape') && onReset) onReset();
    else return;
    e.preventDefault();
  };

  // a drag that ends outside the window must not leave the page stuck in "resizing" mode
  useEffect(() => {
    if (!dragging) return;
    const prev = document.body.style.cursor;
    document.body.style.cursor = columns ? 'col-resize' : 'row-resize';
    document.body.style.userSelect = 'none';
    return () => {
      document.body.style.cursor = prev;
      document.body.style.userSelect = '';
    };
  }, [dragging, columns]);

  return (
    <div
      role="separator"
      aria-orientation={columns ? 'vertical' : 'horizontal'}
      aria-label={label}
      aria-valuemin={min}
      aria-valuemax={max}
      {...(value != null ? { 'aria-valuenow': Math.round(value), 'aria-valuetext': `${Math.round(value)}${unit === '%' ? ' אחוז' : ''}` } : {})}
      tabIndex={0}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={stop}
      onPointerCancel={stop}
      onKeyDown={onKey}
      onDoubleClick={onReset}
      title="גררו לשינוי הגודל. לחיצה כפולה מחזירה לגודל הרגיל"
      data-dragging={dragging || undefined}
      className={cn(
        'group z-10 flex shrink-0 touch-none outline-none',
        columns ? 'w-5 cursor-col-resize justify-center self-stretch' : 'h-3 cursor-row-resize items-center',
        // the visible grip: a thin line that turns blue when it is the thing you are about to move
        'after:rounded-full after:bg-bd after:transition-colors after:content-[""]',
        columns ? 'after:h-full after:w-0.5' : 'after:h-0.5 after:w-full',
        'hover:after:bg-pri focus-visible:after:bg-pri data-[dragging]:after:bg-pri',
        className,
      )}
    />
  );
}

/** A number kept in localStorage under `key`, clamped on the way in; `null` means "never set, use the layout's own size". */
export function useStoredSize(key: string, min: number, max: number): [number | null, (n: number | null) => void] {
  const [value, setValue] = useState<number | null>(() => {
    try {
      const raw = localStorage.getItem(key);
      const n = raw === null ? NaN : Number(raw);
      return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : null;
    } catch {
      return null;
    }
  });
  const set = useCallback(
    (n: number | null) => {
      setValue(n);
      try {
        if (n === null) localStorage.removeItem(key);
        else localStorage.setItem(key, String(Math.round(n * 10) / 10));
      } catch {
        /* private mode: the size just is not remembered */
      }
    },
    [key],
  );
  return [value, set];
}
