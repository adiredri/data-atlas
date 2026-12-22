import { useMemo, useRef, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, PanelRight, Search } from 'lucide-react';
import { cn } from './cn';
import { AppLink } from './link';
import { IsoNode } from './bidi';
import { NavTile, type Tone } from './shell/Nav';
import { Station, type StationState } from './Station';
import type { LineId } from './MapPanel';
import { ResizeHandle, useRememberedWidth } from './ResizeHandle';

/** Tiles take the sidebar colours in turn unless an item names its own. */
const TONES: Tone[] = ['blue', 'indigo', 'teal', 'orange', 'purple', 'green', 'pink', 'red'];

export interface RailItem {
  id: string;
  label: string;
  /** one quiet line under the label */
  sub?: string;
  /** an icon on a colour tile, or any node (an avatar) */
  icon?: ReactNode;
  tone?: Tone;
  /** `icon` is already a finished mark (an avatar, a logo tile): draw it as is, not on a colour tile */
  bareIcon?: boolean;
  /** draw the row as a stop on a vertical line of the map instead of an icon (lessons of a chapter, chapters of a stage) */
  station?: { state: StationState; line: LineId };
  /** a small count or status at the end of the row */
  badge?: ReactNode;
  /** the row is a link to this path */
  to?: string;
}

const read = (key: string) => {
  try {
    return localStorage.getItem(key) === '1';
  } catch {
    return false;
  }
};

/**
 * The third rail (round 7, G4): a list of the things in one area (chat conversations, friends, meeting types, journey steps,
 * lesson chapters, SQL stages) in the library-list style: a tile, the name and one line, with the piano hover (the row under
 * the pointer slides aside and its tile hops). It sits between the inner side menu and the content, behaves like it (drag the
 * edge to resize, fold to a strip of tiles, both remembered per `id`) and carries no title (G1).
 * `searchable` adds a small search field on top that filters by label and sub line.
 */
export function ListRail({
  id,
  label,
  items,
  activeId,
  onSelect,
  searchable,
  empty = 'אין פריטים',
  footer,
  width = '18rem',
  wrapLabels,
  className,
}: {
  id: string;
  /** the accessible name of the list (never drawn) */
  label: string;
  items: RailItem[];
  activeId?: string;
  onSelect?: (id: string) => void;
  searchable?: boolean;
  empty?: ReactNode;
  /** an action under the list ("שיחה חדשה") */
  footer?: ReactNode;
  width?: string;
  /** long labels (a question, a sentence) run over up to two lines instead of one cut line */
  wrapLabels?: boolean;
  className?: string;
}) {
  const key = `atlas:rail:${id}`;
  const [collapsed, setCollapsedState] = useState(() => read(key));
  const setCollapsed = (v: boolean) => {
    setCollapsedState(v);
    try {
      if (v) localStorage.setItem(key, '1');
      else localStorage.removeItem(key);
    } catch {
      /* lasts until the page closes */
    }
  };
  const ref = useRef<HTMLElement>(null);
  const initialW = parseFloat(width) || 17;
  const w = useRememberedWidth(`atlas:rail-w:${id}`, initialW, Math.min(initialW, 12), Math.max(initialW, 30));
  const [q, setQ] = useState('');
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return items;
    return items.filter((it) => `${it.label} ${it.sub ?? ''}`.toLowerCase().includes(s));
  }, [items, q]);

  const toneOf = (i: number, it: RailItem) => it.tone ?? TONES[i % TONES.length];
  const mark = (it: RailItem, i: number, size: 'row' | 'rail') =>
    it.station ? (
      <Station {...it.station} bare={size === 'rail'} first={shown[0] === it} last={shown[shown.length - 1] === it} />
    ) : it.icon ? (
      it.bareIcon ? (
        <span data-mark aria-hidden="true" className="grid shrink-0 place-items-center">{it.icon}</span>
      ) : (
        <span data-mark className="grid shrink-0 place-items-center">
          <NavTile tone={toneOf(i, it)} className={cn('rounded-sm', size === 'row' ? 'size-8 [&_svg]:size-4.5' : 'size-8 [&_svg]:size-4.5')}>{it.icon}</NavTile>
        </span>
      )
    ) : (
      <span data-mark aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-sm bg-fill text-sm font-bold text-t2">
        {it.label.slice(0, 1)}
      </span>
    );

  const toggle = (
    <button
      type="button"
      onClick={() => setCollapsed(!collapsed)}
      aria-label={collapsed ? `פתיחת ${label}` : `כיווץ ${label}`}
      title={collapsed ? `פתיחת ${label}` : `כיווץ ${label}`}
      aria-expanded={!collapsed}
      className="motion-state hit-area grid size-8 shrink-0 place-items-center rounded-sm border-0 bg-transparent text-t2 transition-colors hover:bg-fill-2 hover:text-t1"
    >
      <PanelRight aria-hidden="true" className="size-5" />
    </button>
  );

  return (
    <nav
      ref={ref}
      aria-label={label}
      data-chrome="list-rail"
      data-collapsed={collapsed || undefined}
      style={{ '--rail-w': `${w.width}rem` } as React.CSSProperties}
      className={cn(
        'relative flex min-h-0 min-w-0 flex-col rounded-lg border border-bd bg-s1 shadow-1 lg:h-full lg:w-(--rail-w)',
        'motion-layer transition-[width] duration-300 ease-out motion-reduce:transition-none',
        collapsed && 'lg:w-16',
        className,
      )}
    >
      {collapsed ? (
        <ul className="ism-fade m-0 grid min-h-0 flex-1 list-none content-start justify-items-center gap-1 overflow-y-auto p-2 pt-3 max-lg:hidden">
          {items.map((it, i) => {
            const on = it.id === activeId;
            const cls = cn('motion-state grid size-10 place-items-center rounded-md border-0 bg-transparent transition-colors hover:bg-fill-2', on && 'bg-pri-s ring-2 ring-inset ring-pri');
            return (
              <li key={it.id}>
                {it.to ? (
                  <AppLink to={it.to} title={it.label} aria-label={it.label} aria-current={on ? 'true' : undefined} className={cls}>
                    {mark(it, i, 'rail')}
                  </AppLink>
                ) : (
                  <button type="button" title={it.label} aria-label={it.label} aria-current={on ? 'true' : undefined} onClick={() => onSelect?.(it.id)} className={cls}>
                    {mark(it, i, 'rail')}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      ) : null}
      <div className={cn('scroll-start min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain', collapsed && 'lg:hidden')}>
        <div className="ism-fade grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-2 p-2">
          {searchable && (
            <label className="focus-ring-within flex h-8 items-center gap-1.5 rounded-md bg-fill px-2.5 text-sm text-t2">
              <Search aria-hidden="true" className="size-4 shrink-0" />
              <span className="sr-only">חיפוש ב{label}</span>
              <input
                type="search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="חיפוש"
                className="min-w-0 flex-1 border-0 bg-transparent text-sm text-t1 outline-none placeholder:text-t3"
              />
            </label>
          )}
          {shown.length === 0 ? (
            <p className="m-0 px-2 py-4 text-center text-sm text-t2">{empty}</p>
          ) : (
            <ul className={cn('m-0 grid list-none grid-cols-[minmax(0,1fr)] p-0', items[0]?.station ? 'gap-0' : 'piano-list gap-0.5')}>
              {shown.map((it) => {
                const i = items.indexOf(it);
                const on = it.id === activeId;
                const cls = cn(
                  'flex min-h-touch w-full min-w-0 items-center gap-2.5 border-0 px-2 text-start text-t1 no-underline lg:min-h-ctl',
                  it.station ? 'motion-state rounded-md transition-colors hover:bg-fill-2' : 'piano-row py-1.5',
                  on ? 'bg-pri-s' : 'bg-transparent',
                );
                const body = (
                  <>
                    {mark(it, i, 'row')}
                    <span className={cn('grid min-w-0 flex-1', it.station && 'py-2')}>
                      <span className={cn(wrapLabels ? 'line-clamp-2' : 'truncate', 'text-sm leading-snug', on ? 'font-bold text-pri-ink' : 'font-semibold')}>
                        <IsoNode>{it.label}</IsoNode>
                      </span>
                      {it.sub && (
                        <span className="truncate text-xs text-t2">
                          <IsoNode>{it.sub}</IsoNode>
                        </span>
                      )}
                    </span>
                    {it.badge != null && <span className="shrink-0 text-xs font-semibold text-t2 tabular-nums">{it.badge}</span>}
                  </>
                );
                return (
                  <li key={it.id} className="min-w-0">
                    {it.to ? (
                      <AppLink to={it.to} aria-current={on ? 'true' : undefined} className={cls}>
                        {body}
                      </AppLink>
                    ) : (
                      <button type="button" aria-current={on ? 'true' : undefined} onClick={() => onSelect?.(it.id)} className={cls}>
                        {body}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          {footer}
        </div>
      </div>
      <RailFoot collapsed={collapsed}>{toggle}</RailFoot>
      {!collapsed && <ResizeHandle target={ref} width={w.width} min={w.min} max={w.max} onWidth={w.setWidth} onReset={w.reset} label={`שינוי רוחב ${label}`} />}
    </nav>
  );
}

/**
 * The quiet bottom row of a rail (round 9, mockup `.rf`): the fold button at the start and, while open, a hint that the edge
 * drags. Shared by `ListRail` and `InnerSideMenu`.
 */
export function RailFoot({ collapsed, children }: { collapsed?: boolean; children: ReactNode }) {
  return (
    <div className={cn('flex shrink-0 items-center gap-2 border-t border-bd px-2 py-1.5 text-xs text-t3 max-lg:hidden', collapsed ? 'justify-center' : 'justify-between')}>
      {children}
      {!collapsed && (
        <span aria-hidden="true" className="flex items-center gap-1 whitespace-nowrap">
          <ChevronRight className="size-3" />
          גרירה לשינוי רוחב
          <ChevronLeft className="size-3" />
        </span>
      )}
    </div>
  );
}

/**
 * Side menu + one or two rails + content, the window tall (round 7, G4/G7): `menu` (an `InnerSideMenu`), then `rail` (a
 * `ListRail`), then the content, which scrolls on its own; `filters` (a `FilterBar`) sits on top of the content and stays there.
 * The page itself never scrolls from 1024px. Below that everything stacks.
 */
export function RailPane({
  menu,
  rail,
  filters,
  children,
  contentRef,
  contentLabel,
  bare,
  className,
  contentClassName,
}: {
  menu?: ReactNode;
  rail?: ReactNode;
  filters?: ReactNode;
  children: ReactNode;
  contentRef?: React.Ref<HTMLDivElement>;
  contentLabel?: string;
  /** drop the content's card surface when the content brings its own containers */
  bare?: boolean;
  className?: string;
  contentClassName?: string;
}) {
  return (
    <div
      className={cn(
        'window-pane grid min-w-0 max-lg:gap-4',
        menu && rail ? 'lg:grid-cols-[auto_auto_minmax(0,1fr)]' : menu || rail ? 'lg:grid-cols-[auto_minmax(0,1fr)]' : 'lg:grid-cols-[minmax(0,1fr)]',
        className,
      )}
    >
      {menu}
      {rail}
      <div className="flex min-h-0 min-w-0 flex-col gap-3">
        {filters}
        <div
          ref={contentRef}
          role={contentLabel ? 'region' : undefined}
          aria-label={contentLabel}
          className={cn(
            'relative min-h-0 min-w-0 flex-1 lg:scroll-start lg:overflow-y-auto lg:overscroll-contain',
            !bare && 'rounded-lg border border-bd bg-s1 p-4 shadow-1 [--entry-bg:var(--s1)]',
            contentClassName,
          )}
        >
          {children}
        </div>
      </div>
    </div>
  );
}
