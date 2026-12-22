import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { NotebookPen } from 'lucide-react';
import { cn } from '@/ui';
import { defaultFabPos, nudgeFab, placeFab, saveFabPos, snapFab, useSavedFabPos, type FabBounds, type FabPos } from '@/features/prefs/fabPosition';

/** the space kept between the button and the bars above and below it */
const GUTTER = 12;
/** the space between the button and a side edge: small, so that the button stays inside the page's own side margin and covers no card */
const EDGE = 2;
/** a press that moves less than this is a click, not a drag */
const SLOP = 6;

const isRtl = () => document.documentElement.dir !== 'ltr';

/** A chrome element that is really on screen (the reading mode hides the sidebar with display: none, which measures as 0 x 0). */
function shown(selector: string): DOMRect | null {
  const el = document.querySelector(selector);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 ? r : null;
}

/** an action bar this close to the bottom of the window is in the button's corner */
const BAR_ZONE = 96;

/**
 * The box the button may sit in: under the top bar, above the phone tab bar and the device's safe area, and beside the desktop sidebar,
 * so it never covers another control. A page's own action bar at the bottom (Previous / Next of a lesson, a message box) is marked
 * `data-fab-avoid`, and the button rests above it.
 */
function readBounds(): FabBounds {
  const vw = document.documentElement.clientWidth;
  const vh = window.innerHeight;
  const b: FabBounds = { left: EDGE, top: GUTTER, right: vw - EDGE, bottom: vh - GUTTER };
  const safe = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--safe-bottom')) || 0;
  b.bottom -= safe;
  const bar = shown('[data-topbar]');
  if (bar) b.top = Math.max(b.top, bar.bottom + GUTTER);
  const tabs = shown('[data-chrome="tabbar"]');
  if (tabs) b.bottom = Math.min(b.bottom, tabs.top - GUTTER);
  for (const el of document.querySelectorAll('[data-fab-avoid]')) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0 && r.top < vh && r.bottom > vh - BAR_ZONE) b.bottom = Math.min(b.bottom, r.top - GUTTER);
  }
  const side = shown('[data-chrome="sidebar"]');
  if (side) {
    if (side.left + side.width / 2 < vw / 2) b.left = Math.max(b.left, side.right + EDGE);
    else b.right = Math.min(b.right, side.left - EDGE);
  }
  return b;
}

/**
 * The floating "חסר לי כאן" button (Content2 UI2). It can be dragged by mouse or finger, or moved with the arrow keys while it has focus,
 * and it snaps to the nearest screen edge. Default: the bottom-left corner in Hebrew, bottom-right in English. The place is kept per device
 * (see features/prefs/fabPosition) and "איפוס מיקום" in the preferences puts it back. A tap or Enter still opens the composer.
 */
export function GapFab({ onOpen }: { onOpen: () => void }) {
  const saved = useSavedFabPos();
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState(28);
  const [bounds, setBounds] = useState<FabBounds | null>(null);
  // while dragging the button follows the pointer freely; on release it settles on an edge
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null);
  const start = useRef<{ px: number; py: number; ox: number; oy: number; moved: boolean } | null>(null);
  const suppressClick = useRef(false);

  const pos: FabPos = saved ?? defaultFabPos(isRtl());

  const measure = useCallback(() => {
    const next = readBounds();
    setBounds((prev) => (prev && prev.left === next.left && prev.top === next.top && prev.right === next.right && prev.bottom === next.bottom ? prev : next));
    const r = ref.current?.getBoundingClientRect();
    if (r && r.width) setSize(r.width);
  }, []);

  // before the first paint, so the button never shows at the wrong place
  useLayoutEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reads the layout (bars, sidebar) that only exists after render
    measure();
  }, [measure]);
  useEffect(() => {
    window.addEventListener('resize', measure);
    // the sidebar folding or opening and the top bar changing height move the free area
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    for (const s of ['[data-topbar]', '[data-chrome="sidebar"]', '[data-chrome="tabbar"]']) {
      const el = document.querySelector(s);
      if (el) ro?.observe(el);
    }
    // a late-mounted bar or sidebar (route change, reading mode) is found on the next frame after a click or key
    const again = () => requestAnimationFrame(measure);
    document.addEventListener('click', again, true);
    // a page that arrives later (route change, lazy chunk) brings or removes its own action bar
    let wait: ReturnType<typeof setTimeout> | undefined;
    const later = () => {
      clearTimeout(wait);
      wait = setTimeout(measure, 80);
    };
    // scrolling a page or a pane to its end can bring a marked bar into the button's corner (scroll does not bubble, so capture)
    document.addEventListener('scroll', later, { capture: true, passive: true });
    const main = document.querySelector('#main-content');
    const mo = main ? new MutationObserver(later) : null;
    if (main) mo?.observe(main, { childList: true, subtree: true });
    return () => {
      window.removeEventListener('resize', measure);
      document.removeEventListener('click', again, true);
      document.removeEventListener('scroll', later, true);
      ro?.disconnect();
      mo?.disconnect();
      clearTimeout(wait);
    };
  }, [measure]);

  const at = bounds ? (drag ?? placeFab(pos, size, bounds)) : null;
  const onRight = at && bounds ? at.x + size / 2 > (bounds.left + bounds.right) / 2 : !isRtl();

  const onPointerDown = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (!bounds || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const cur = placeFab(pos, size, bounds);
    start.current = { px: e.clientX, py: e.clientY, ox: cur.x, oy: cur.y, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const s = start.current;
    if (!s || !bounds) return;
    const dx = e.clientX - s.px;
    const dy = e.clientY - s.py;
    if (!s.moved && Math.hypot(dx, dy) < SLOP) return;
    s.moved = true;
    const maxX = bounds.right - size;
    const maxY = bounds.bottom - size;
    setDrag({ x: Math.min(maxX, Math.max(bounds.left, s.ox + dx)), y: Math.min(maxY, Math.max(bounds.top, s.oy + dy)) });
  };
  const finish = (e: ReactPointerEvent<HTMLButtonElement>, cancelled: boolean) => {
    const s = start.current;
    start.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    if (s?.moved && bounds && drag && !cancelled) {
      saveFabPos(snapFab(drag.x, drag.y, size, bounds));
      suppressClick.current = true; // the click that follows the release is the end of the drag, not a request to open
      setTimeout(() => (suppressClick.current = false), 0);
    }
    setDrag(null);
  };

  const onKeyDown = (e: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (!bounds || !e.key.startsWith('Arrow') || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    saveFabPos(nudgeFab(pos, e.key, e.shiftKey ? 96 : 32, size, bounds));
  };

  return (
    <div
      ref={ref}
      data-gap-fab
      // the position is in physical pixels from the left edge, so this box is laid out left to right whatever the page direction
      dir="ltr"
      data-edge={pos.edge}
      style={at ? { transform: `translate(${at.x}px, ${at.y}px)` } : { visibility: 'hidden' }}
      className={cn('pointer-events-none fixed top-0 inset-s-0 z-20 size-7', !drag && 'motion-layer transition-transform duration-200 ease-out')}
    >
      {/* a small round icon; the label slides out toward the middle of the screen on hover or focus, so it never leaves the screen or covers a card */}
      <button
        type="button"
        onClick={() => {
          if (suppressClick.current) return;
          onOpen();
        }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={(e) => finish(e, false)}
        onPointerCancel={(e) => finish(e, true)}
        onKeyDown={onKeyDown}
        aria-keyshortcuts="Alt+Shift+G"
        aria-label="חסר לי כאן"
        aria-describedby="gap-fab-hint"
        title="חסר לי כאן (Alt+Shift+G). אפשר לגרור אותי למקום אחר"
        className={cn(
          'group motion-press pointer-events-auto absolute top-0 inline-flex h-7 min-w-7 touch-none items-center justify-center gap-0 overflow-hidden rounded-md border border-bd bg-glass px-1 text-sm font-semibold text-t1 shadow-2',
          'backdrop-blur-glass transition-[gap,background-color] select-none',
          drag ? 'cursor-grabbing' : 'cursor-grab',
          onRight ? 'inset-e-0 flex-row-reverse' : 'inset-s-0',
          !drag && 'hover:gap-2 hover:bg-s2 focus-visible:gap-2 active:scale-(--press-scale)',
        )}
      >
        <NotebookPen className="size-4 shrink-0 text-pri-ink" aria-hidden="true" />
        <span
          aria-hidden="true"
          dir="auto"
          className={cn(
            'max-w-0 whitespace-nowrap opacity-0 transition-[max-width,opacity]',
            !drag && 'group-hover:max-w-32 group-hover:opacity-100 group-focus-visible:max-w-32 group-focus-visible:opacity-100',
          )}
        >
          חסר לי כאן
        </span>
      </button>
      <span id="gap-fab-hint" dir="auto" className="sr-only">
        כפתור צף. אפשר לגרור אותו, או להזיז עם מקשי החיצים. Enter פותח.
      </span>
    </div>
  );
}
