import { useRef, useState, type ReactNode } from 'react';
import { Check, PanelRight } from 'lucide-react';
import { ProgressRing, cn } from '@/ui';
import { ResizeHandle, useRememberedWidth } from '@/ui/ResizeHandle';

/** Below this window width the map starts folded (px). */
const NARROW = 1400;

/** The state of one stop on the learning map: a check (done), a filled dot with a halo (current), an empty ring (upcoming). */
export type StopState = 'done' | 'current' | 'upcoming';

export interface MapStop {
  id: string;
  /** "שלב 1 · כניסה" */
  label: string;
  /** one quiet line under the label ("3 פרקים", "2 מתוך 9 שיעורים") */
  sub: string;
  state: StopState;
  /** the number shown in the node while it is not done */
  n: number;
  /** a small tag at the end of the row ("עכשיו") */
  tag?: string;
}

/** The round node of a stop. The shape tells the state without colour. */
export function StopNode({ state, n, selected }: { state: StopState; n: number; selected?: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'relative z-10 grid size-7 shrink-0 place-items-center rounded-full border-2 text-xs font-bold tabular-nums',
        state === 'done' ? 'border-ok bg-ok text-on-sys' : state === 'current' ? 'border-pri bg-pri text-on-pri ring-4 ring-pri-m' : 'border-t3 bg-s1 text-t2',
        selected && state === 'upcoming' && 'ring-4 ring-pri-m',
      )}
    >
      {state === 'done' ? <Check className="size-3.5" strokeWidth={3.4} /> : n}
    </span>
  );
}

/**
 * The learning map as the second rail (round 7, T2): a small header with the overall ring, then one round node per stop joined by a
 * line, the current stop tagged. It looks like the other side menus (no page title inside, drag the edge to resize, fold to a strip
 * of nodes, both remembered per `id`) and `children` (a "cross-cutting topics" row) sit under the stops.
 */
export function MapRail({
  id,
  label,
  heading,
  percent,
  stops,
  activeId,
  onSelect,
  children,
  foldedChildren,
  width = '14.75rem',
}: {
  id: string;
  /** the accessible name of the rail */
  label: string;
  /** the small bold line above the stops ("מפת הלמידה", "מפת SQL") */
  heading: string;
  percent: number;
  stops: MapStop[];
  activeId?: string;
  onSelect: (id: string) => void;
  children?: ReactNode;
  /** what `children` become when the rail is folded to its nodes (a small button) */
  foldedChildren?: ReactNode;
  width?: string;
}) {
  const key = `atlas:rail:${id}`;
  // a narrow window (a laptop next to the 18rem sidebar) starts with the map folded to its nodes, until the reader chooses
  const [collapsed, setCollapsedState] = useState(() => {
    try {
      const v = localStorage.getItem(key);
      if (v !== null) return v === '1';
    } catch {
      /* private window */
    }
    return window.innerWidth < NARROW;
  });
  const setCollapsed = (v: boolean) => {
    setCollapsedState(v);
    try {
      localStorage.setItem(key, v ? '1' : '0');
    } catch {
      /* lasts until the page closes */
    }
  };
  const ref = useRef<HTMLElement>(null);
  const initialW = parseFloat(width) || 14.75;
  const w = useRememberedWidth(`atlas:rail-w:${id}`, initialW, Math.min(initialW, 12), Math.max(initialW, 28));

  return (
    <nav
      ref={ref}
      aria-label={label}
      data-chrome="map-rail"
      data-collapsed={collapsed || undefined}
      style={{ '--map-w': `${w.width}rem` } as React.CSSProperties}
      className={cn(
        'relative flex min-h-0 min-w-0 flex-col rounded-lg border border-bd bg-s1 shadow-1 lg:h-full lg:w-(--map-w) lg:rounded-none lg:border-0 lg:border-e lg:bg-fill-2 lg:shadow-none',
        'motion-layer transition-[width] duration-300 ease-out motion-reduce:transition-none',
        collapsed && 'lg:w-16',
      )}
    >
      {collapsed && (
        <ul className="ism-fade m-0 grid min-h-0 flex-1 list-none content-start justify-items-center gap-1.5 overflow-y-auto p-2 pt-3 max-lg:hidden">
          {stops.map((s) => (
            <li key={s.id}>
              <button
                type="button"
                title={s.label}
                aria-label={s.label}
                aria-current={s.id === activeId ? 'step' : undefined}
                onClick={() => onSelect(s.id)}
                className={cn('motion-state grid size-10 place-items-center rounded-md border-0 bg-transparent transition-colors hover:bg-s1', s.id === activeId && 'bg-s1 ring-2 ring-inset ring-pri')}
              >
                <StopNode state={s.state} n={s.n} />
              </button>
            </li>
          ))}
          {foldedChildren && <li>{foldedChildren}</li>}
        </ul>
      )}
      <div className={cn('scroll-start min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain', collapsed && 'lg:hidden')}>
        <div className="ism-fade grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-1 p-2">
          <div className="flex items-center justify-between gap-2 px-2 pt-1 pb-2">
            <b className="text-sm">{heading}</b>
            <ProgressRing small value={percent} label={`התקדמות: ${percent}%`} />
          </div>
          <ol aria-label={label} className="m-0 grid list-none gap-0 p-0">
            {stops.map((s, i) => {
              const on = s.id === activeId;
              return (
                <li key={s.id} className="relative">
                  {i < stops.length - 1 && (
                    <span
                      aria-hidden="true"
                      className={cn('absolute start-5.5 top-9 -bottom-2 w-0.5 -translate-x-1/2 rtl:translate-x-1/2', s.state === 'done' ? 'bg-ok' : 'bg-bd')}
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => onSelect(s.id)}
                    aria-current={on ? 'step' : undefined}
                    className={cn(
                      'motion-state flex min-h-12 w-full min-w-0 items-center gap-2.5 rounded-lg border-0 px-1.5 py-1.5 text-start transition-[background-color,box-shadow]',
                      on ? 'bg-s1 shadow-1 ring-1 ring-inset ring-bd' : 'bg-transparent hover:bg-s1/70',
                    )}
                  >
                    <StopNode state={s.state} n={s.n} selected={on} />
                    <span className="grid min-w-0 flex-1 gap-px">
                      <span className={cn('text-sm leading-snug', on || s.state === 'current' ? 'font-bold text-t1' : 'font-semibold text-t1')}>{s.label}</span>
                      <span className="text-xs text-t2">{s.sub}</span>
                    </span>
                    {s.tag && <span className="shrink-0 rounded-sm bg-pri-s px-1.5 py-0.5 text-xs font-semibold text-pri-ink">{s.tag}</span>}
                  </button>
                </li>
              );
            })}
          </ol>
          {children}
        </div>
      </div>
      <div className={cn('flex shrink-0 items-center border-t border-bd px-3 py-2 max-lg:hidden', collapsed ? 'justify-center px-0' : 'justify-end')}>
        <button
          type="button"
          onClick={() => setCollapsed(!collapsed)}
          aria-label={collapsed ? `פתיחת ${label}` : `כיווץ ${label}`}
          title={collapsed ? `פתיחת ${label}` : `כיווץ ${label}`}
          aria-expanded={!collapsed}
          className="motion-state hit-area grid size-8 shrink-0 place-items-center rounded-sm border-0 bg-transparent text-t2 transition-colors hover:bg-s1 hover:text-t1"
        >
          <PanelRight aria-hidden="true" className="size-5" />
        </button>
      </div>
      {!collapsed && <ResizeHandle target={ref} width={w.width} min={w.min} max={w.max} onWidth={w.setWidth} onReset={w.reset} label={`שינוי רוחב ${label}`} />}
    </nav>
  );
}
