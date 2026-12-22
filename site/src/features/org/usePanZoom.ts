import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { DRAG_SLOP, anchorShift, autoZoom, clampZoom, fitZoom, stepZoom, wheelZoom } from './panZoom';

interface Options {
  /** false in the list and table views: no zoom, no drag */
  enabled: boolean;
  /** the first view shrinks to fit down to this zoom, below it the chart opens at real size */
  minAuto: number;
  /** the first view may enlarge a small chart on a big screen (a box of fixed height only: one that grows with its content would follow itself) */
  grow?: boolean;
  /** a new value (other view or departments) forgets the chosen zoom */
  resetKey: string;
}

interface Anchor {
  x: number;
  y: number;
  /** the same spot in unscaled chart pixels */
  u: number;
  v: number;
}

interface Size {
  boxW: number;
  boxH: number;
  w: number;
  h: number;
}

/** the scroll offsets of the box, without touching the scroll of the page */
function scrollByWithin(box: HTMLElement, dx: number, dy: number) {
  box.scrollLeft += dx;
  box.scrollTop += dy;
}

const cardOf = (box: HTMLElement, id: string) => box.querySelector<HTMLElement>(`[data-org-id="${CSS.escape(id)}"] > .org-card`);

/** the smallest move on one axis that brings [lo, hi] inside [boxLo, boxHi] */
const nudge = (lo: number, hi: number, boxLo: number, boxHi: number) => (lo < boxLo ? lo - boxLo - 8 : hi > boxHi ? hi - boxHi + 8 : 0);

/**
 * Pan and zoom for a chart that lives in a scrolling box: drag with mouse or pen, wheel or pinch to zoom around the
 * pointer, keys + - 0. Touch keeps the browser's one-finger scrolling. The chart itself is only scaled, so the tree
 * keeps its markup, focus and arrow keys.
 */
export function usePanZoom({ enabled, minAuto, grow = false, resetKey }: Options) {
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  const [content, setContent] = useState<HTMLDivElement | null>(null);
  const [size, setSize] = useState<Size>({ boxW: 0, boxH: 0, w: 0, h: 0 });
  const [chosen, setChosen] = useState<number | 'fit' | null>(null);
  const [key, setKey] = useState(resetKey);
  if (key !== resetKey) {
    setKey(resetKey);
    setChosen(null);
  }

  const scale = !enabled || size.w === 0 ? 1 : chosen === null ? autoZoom(size.boxW, size.w, minAuto, grow ? size.boxH : 0, size.h) : chosen === 'fit' ? fitZoom(size.boxW, size.boxH, size.w, size.h) : chosen;

  useLayoutEffect(() => {
    if (!enabled || !box || !content) return;
    const measure = () => {
      const cs = getComputedStyle(box);
      const boxW = box.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      // a box that grows with its content (phone) is limited by its max height, not by its height now
      const max = parseFloat(cs.maxHeight);
      const boxH = (Number.isFinite(max) ? max : box.clientHeight) - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
      const next = { boxW, boxH, w: content.offsetWidth, h: content.offsetHeight };
      setSize((cur) => (cur.boxW === next.boxW && cur.boxH === next.boxH && cur.w === next.w && cur.h === next.h ? cur : next));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(box);
    ro.observe(content);
    return () => ro.disconnect();
  }, [enabled, box, content]);

  // the zoom now on screen, the one already asked for (several wheel events can arrive before a render), and the spot to hold
  const drawn = useRef(scale);
  const wanted = useRef(scale);
  const anchor = useRef<Anchor | null>(null);
  useLayoutEffect(() => {
    drawn.current = scale;
    wanted.current = scale;
    const a = anchor.current;
    anchor.current = null;
    if (!a || !box || !content) return;
    const r = content.getBoundingClientRect();
    scrollByWithin(box, anchorShift(r.left, a.u, scale, a.x), anchorShift(r.top, a.v, scale, a.y));
  }, [scale, box, content]);

  /** zoom so that the chart point at screen position (x, y) stays there; by default the middle of the box */
  const zoomTo = useCallback(
    (next: (current: number) => number, x?: number, y?: number) => {
      if (!box || !content) return;
      const to = clampZoom(next(wanted.current));
      if (to === wanted.current) return;
      const b = box.getBoundingClientRect();
      const px = x ?? b.left + b.width / 2;
      const py = y ?? b.top + b.height / 2;
      const r = content.getBoundingClientRect();
      anchor.current = { x: px, y: py, u: (px - r.left) / drawn.current, v: (py - r.top) / drawn.current };
      wanted.current = to;
      setChosen(to);
    },
    [box, content],
  );

  useEffect(() => {
    if (!enabled || !box) return;

    const onWheel = (e: WheelEvent) => {
      const pinch = e.ctrlKey || e.metaKey;
      // Shift+wheel and a trackpad's sideways movement pan: that is the browser's own scrolling
      if (!pinch && (e.shiftKey || e.deltaX !== 0 || e.deltaY === 0)) return;
      e.preventDefault();
      const px = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? box.clientHeight : 1);
      zoomTo((z) => wheelZoom(z, px, pinch), e.clientX, e.clientY);
    };

    let drag: { id: number; x: number; y: number; left: number; top: number; moved: boolean } | null = null;
    let swallow = false;
    const onDown = (e: PointerEvent) => {
      swallow = false;
      if (e.pointerType === 'touch' || e.button !== 0) return;
      // a press on a scrollbar is the scrollbar's
      const b = box.getBoundingClientRect();
      const x = e.clientX - b.left - box.clientLeft;
      const y = e.clientY - b.top - box.clientTop;
      if (x < 0 || y < 0 || x > box.clientWidth || y > box.clientHeight) return;
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, left: box.scrollLeft, top: box.scrollTop, moved: false };
    };
    const onMove = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.id) return;
      // the button was let go outside the box before the drag began
      if ((e.buttons & 1) === 0) return onUp();
      const dx = e.clientX - drag.x;
      const dy = e.clientY - drag.y;
      if (!drag.moved) {
        if (Math.hypot(dx, dy) < DRAG_SLOP) return;
        drag.moved = true;
        // only now: capturing earlier would take the click away from the card
        box.setPointerCapture(e.pointerId);
        box.dataset.dragging = 'true';
      }
      box.scrollLeft = drag.left - dx;
      box.scrollTop = drag.top - dy;
    };
    const onUp = () => {
      swallow = Boolean(drag?.moved);
      drag = null;
      delete box.dataset.dragging;
    };
    const onClick = (e: MouseEvent) => {
      if (!swallow) return;
      swallow = false;
      e.stopPropagation();
      e.preventDefault();
    };

    let pinch: number | null = null;
    const spread = (t: TouchList) => Math.hypot(t[0]!.clientX - t[1]!.clientX, t[0]!.clientY - t[1]!.clientY);
    const onTouchStart = (e: TouchEvent) => {
      pinch = e.touches.length === 2 ? spread(e.touches) : null;
    };
    const onTouchMove = (e: TouchEvent) => {
      if (pinch === null || e.touches.length !== 2) return;
      e.preventDefault();
      const now = spread(e.touches);
      const ratio = now / pinch;
      pinch = now;
      zoomTo((z) => z * ratio, (e.touches[0]!.clientX + e.touches[1]!.clientX) / 2, (e.touches[0]!.clientY + e.touches[1]!.clientY) / 2);
    };
    const onTouchEnd = () => {
      pinch = null;
    };
    const noNativeDrag = (e: Event) => e.preventDefault();

    box.addEventListener('wheel', onWheel, { passive: false });
    box.addEventListener('pointerdown', onDown);
    box.addEventListener('pointermove', onMove);
    box.addEventListener('pointerup', onUp);
    box.addEventListener('pointercancel', onUp);
    box.addEventListener('click', onClick, true);
    box.addEventListener('touchstart', onTouchStart, { passive: true });
    box.addEventListener('touchmove', onTouchMove, { passive: false });
    box.addEventListener('touchend', onTouchEnd);
    box.addEventListener('dragstart', noNativeDrag);
    return () => {
      box.removeEventListener('wheel', onWheel);
      box.removeEventListener('pointerdown', onDown);
      box.removeEventListener('pointermove', onMove);
      box.removeEventListener('pointerup', onUp);
      box.removeEventListener('pointercancel', onUp);
      box.removeEventListener('click', onClick, true);
      box.removeEventListener('touchstart', onTouchStart);
      box.removeEventListener('touchmove', onTouchMove);
      box.removeEventListener('touchend', onTouchEnd);
      box.removeEventListener('dragstart', noNativeDrag);
      delete box.dataset.dragging;
    };
  }, [enabled, box, zoomTo]);

  /** scroll the box, not the page, until the person's card shows; `center` puts it in the middle sideways */
  const reveal = useCallback(
    (id: string, center = false) => {
      const card = box && cardOf(box, id);
      if (!box || !card) return;
      const b = box.getBoundingClientRect();
      const c = card.getBoundingClientRect();
      scrollByWithin(box, center ? c.left + c.width / 2 - (b.left + b.width / 2) : nudge(c.left, c.right, b.left, b.right), nudge(c.top, c.bottom, b.top, b.bottom));
    },
    [box],
  );

  /** call before opening or closing a branch: the card stays where it is while the chart changes around it */
  const keepInPlace = useCallback(
    (id: string) => {
      const card = box && cardOf(box, id);
      if (!box || !card) return;
      const was = card.getBoundingClientRect();
      requestAnimationFrame(() => {
        const now = cardOf(box, id)?.getBoundingClientRect();
        if (!now) return;
        scrollByWithin(box, now.left - was.left, now.top - was.top);
        reveal(id);
      });
    },
    [box, reveal],
  );

  const onKeyDown = (e: KeyboardEvent) => {
    if (!enabled || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === '+' || e.key === '=') zoomTo((z) => stepZoom(z, 1));
    else if (e.key === '-' || e.key === '_') zoomTo((z) => stepZoom(z, -1));
    else if (e.key === '0') zoomTo(() => 1);
    else return;
    e.preventDefault();
  };

  const measured = enabled && size.w > 0;
  return {
    setBox,
    setContent,
    scale,
    /** takes the room the scaled chart needs, so the box scrolls over exactly that */
    sizerStyle: (measured ? { width: size.w * scale, height: size.h * scale } : undefined) as CSSProperties | undefined,
    contentStyle: (measured ? { position: 'absolute', top: 0, left: 0, transform: `scale(${scale})`, transformOrigin: '0 0' } : undefined) as CSSProperties | undefined,
    ready: measured,
    /** changes whenever the chart, its box or the zoom takes another size */
    layout: `${size.boxW}:${size.w}:${scale}`,
    zoomIn: () => zoomTo((z) => stepZoom(z, 1)),
    zoomOut: () => zoomTo((z) => stepZoom(z, -1)),
    actualSize: () => zoomTo(() => 1),
    fit: () => {
      anchor.current = null;
      setChosen('fit');
      box?.scrollTo({ top: 0 });
    },
    onKeyDown,
    reveal,
    keepInPlace,
  };
}

export type PanZoom = ReturnType<typeof usePanZoom>;
