import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Maximize2, Minus, Network, Plus } from 'lucide-react';
import { Sheet } from '@/ui';

const MIN = 0.4;
const MAX = 2;
const clamp = (s: number) => Math.min(MAX, Math.max(MIN, s));

/** The row that opens the whole diagram over the page: stations are the default on a phone (ADR 0038). */
export function DiagramButton({ title, children }: { title: string; children: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" aria-haspopup="dialog" onClick={() => setOpen(true)} className="flex min-h-13 items-center gap-2.5 rounded-lg border border-bd bg-s1 px-3 text-start text-t1">
        <span aria-hidden="true" className="grid size-8.5 shrink-0 place-items-center rounded-md border border-bd text-pri-ink">
          <Network className="size-4.5" />
        </span>
        <span className="grid min-w-0 flex-1">
          <span className="text-md font-semibold">התרשים המלא</span>
          <span className="truncate text-sm text-t2">גרירה באצבע, הגדלה בשתי אצבעות</span>
        </span>
      </button>
      <Sheet open={open} onOpenChange={setOpen} title={title} detents={['full']}>
        <PanZoom>{children(() => setOpen(false))}</PanZoom>
      </Sheet>
    </>
  );
}

/** A box that scrolls both ways by touch and grows or shrinks with two fingers or the buttons. It opens with the whole drawing in view. */
function PanZoom({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [scale, setScale] = useState(1);
  const now = useRef(1);
  useEffect(() => {
    now.current = scale;
  }, [scale]);

  const fit = () => {
    const b = box.current;
    const c = content.current;
    if (!b || !c || !c.offsetWidth) return;
    setSize({ w: c.offsetWidth, h: c.offsetHeight });
    setScale(clamp(Math.min(1, b.clientWidth / c.offsetWidth, b.clientHeight / c.offsetHeight)));
    // when the drawing is still wider than the screen, the chosen box is what should be in view
    requestAnimationFrame(() => {
      const chosen = c.querySelector('[aria-pressed="true"]');
      if (!chosen) return;
      const at = chosen.getBoundingClientRect();
      const view = b.getBoundingClientRect();
      b.scrollLeft += at.left + at.width / 2 - (view.left + view.width / 2);
    });
  };

  useEffect(() => {
    const b = box.current;
    if (!b) return;
    fit();
    // turning the phone changes the box: fit again
    const ro = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(fit);
    ro?.observe(b);
    let start: { d: number; s: number } | null = null;
    const gap = (e: TouchEvent) => Math.hypot(e.touches[0]!.clientX - e.touches[1]!.clientX, e.touches[0]!.clientY - e.touches[1]!.clientY);
    const down = (e: TouchEvent) => {
      if (e.touches.length === 2) start = { d: gap(e), s: now.current };
    };
    const move = (e: TouchEvent) => {
      if (!start || e.touches.length !== 2) return;
      e.preventDefault();
      setScale(clamp((start.s * gap(e)) / start.d));
    };
    const up = () => (start = null);
    b.addEventListener('touchstart', down, { passive: true });
    b.addEventListener('touchmove', move, { passive: false });
    b.addEventListener('touchend', up);
    return () => {
      ro?.disconnect();
      b.removeEventListener('touchstart', down);
      b.removeEventListener('touchmove', move);
      b.removeEventListener('touchend', up);
    };
  }, []);

  const btn = 'grid size-touch place-items-center rounded-md border border-bd bg-s1 text-t1';
  return (
    <div className="grid gap-2">
      <div className="flex justify-end gap-2">
        <button type="button" aria-label="הקטנה" className={btn} onClick={() => setScale((s) => clamp(s / 1.3))}>
          <Minus aria-hidden="true" className="size-5" />
        </button>
        <button type="button" aria-label="הגדלה" className={btn} onClick={() => setScale((s) => clamp(s * 1.3))}>
          <Plus aria-hidden="true" className="size-5" />
        </button>
        <button type="button" aria-label="התאמה למסך" className={btn} onClick={fit}>
          <Maximize2 aria-hidden="true" className="size-5" />
        </button>
      </div>
      <div ref={box} dir="ltr" data-panzoom="" className="h-sheet-half min-h-40 touch-pan-x touch-pan-y overflow-auto overscroll-contain rounded-lg border border-bd">
        <div className="overflow-hidden" style={size.w ? { width: size.w * scale, height: size.h * scale } : undefined}>
          <div ref={content} className="w-max origin-top-left" style={{ transform: `scale(${scale})` }}>
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
