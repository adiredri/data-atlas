import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/ui/cn';

export interface AnchorRect {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

export interface Placement {
  /** physical pixels from the left edge of the window */
  left: number;
  top: number;
  /** the card sits under the anchor (otherwise above it) */
  below: boolean;
  /** where the small arrow points, in pixels from the card's left edge */
  arrow: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), Math.max(lo, hi));

/**
 * Where a card of `size` goes next to an anchor, inside a window of `view`: above the anchor when there is room, under it when
 * not (flip), centred on the anchor and pushed back inside the window at both edges, never past the margin. When neither side
 * has room the larger side is used and the card is clamped into the window. Pure, so it is tested without a DOM.
 */
export function placeFloating(a: AnchorRect, size: { width: number; height: number }, view: { width: number; height: number }, gap = 10, margin = 8): Placement {
  const need = size.height + gap;
  const above = a.top - margin;
  const under = view.height - a.bottom - margin;
  const below = above >= need ? false : under >= need ? true : under > above;
  const cx = (a.left + a.right) / 2;
  const left = clamp(cx - size.width / 2, margin, view.width - size.width - margin);
  const top = clamp(below ? a.bottom + gap : a.top - gap - size.height, margin, view.height - size.height - margin);
  return { left, top, below, arrow: clamp(cx - left, 14, size.width - 14) };
}

/**
 * A card that floats next to an anchor, drawn through a portal at the end of `body`, so no filter bar, pane, scroll box or
 * stacking context of the page can hide or clip it (z-60, above the shell and a dialog, below nothing but a toast). It measures
 * itself, flips above or under the anchor and keeps inside the window; it stays hidden until it has a place, so it never flashes
 * in a wrong spot. `interactive` cards take the pointer; a plain preview does not.
 */
export function FloatingCard({
  anchor,
  children,
  width = 288,
  interactive,
  role,
  label,
  className,
  cardRef,
}: {
  anchor: AnchorRect;
  children: ReactNode;
  /** wanted width in pixels; it shrinks to fit a narrow window */
  width?: number;
  interactive?: boolean;
  role: 'tooltip' | 'dialog';
  label?: string;
  className?: string;
  cardRef?: React.RefObject<HTMLDivElement | null>;
}) {
  const own = useRef<HTMLDivElement>(null);
  const ref = cardRef ?? own;
  const [place, setPlace] = useState<Placement | null>(null);
  const w = Math.min(width, window.innerWidth - 16);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const put = () => setPlace(placeFloating(anchor, { width: el.offsetWidth, height: el.offsetHeight }, { width: window.innerWidth, height: window.innerHeight }));
    put();
    const ro = new ResizeObserver(put);
    ro.observe(el);
    window.addEventListener('resize', put);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', put);
    };
  }, [anchor, ref]);
  // the arrow is placed from the card's start edge (CSS logical), so in a right-to-left page it is measured from the right
  const rtl = typeof document !== 'undefined' && getComputedStyle(document.documentElement).direction === 'rtl';
  const arrow = place ? (rtl ? w - place.arrow : place.arrow) : 0;
  const style: CSSProperties & Record<string, string | number> = {
    left: place?.left ?? 0,
    top: place?.top ?? 0,
    width: w,
    visibility: place ? 'visible' : 'hidden',
    '--arrow-x': `${arrow}px`,
  };
  return createPortal(
    <div
      ref={ref}
      role={role}
      aria-label={label}
      data-below={place?.below ?? false}
      data-floating-card=""
      className={cn('term-pop fixed z-60 rounded-lg border border-bd bg-s1 text-sm shadow-2', interactive ? 'pointer-events-auto' : 'pointer-events-none', className)}
      style={style}
    >
      {children}
    </div>,
    document.body,
  );
}
