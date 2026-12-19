import { useCallback, useEffect, useId, useRef, useState, type ReactNode, type RefObject } from 'react';
import { PanelRight } from 'lucide-react';
import { cn } from './cn';
import { DisclosureChevron } from './Disclosure';
import { ResizeHandle, useRememberedWidth } from './ResizeHandle';
import { AppLink } from './link';
import { NavTile, type Tone } from './shell/Nav';

/** Section tiles take the colours of the main sidebar, in this order, unless an item names its own tone. */
const TONES: Tone[] = ['blue', 'indigo', 'teal', 'orange', 'purple', 'green', 'pink', 'red'];

/** One row of an inner side menu. A row with `children` is an accordion section; the children are plain rows. */
export interface SideItem {
  /** unique in the menu; with `scrollRoot` it is also the `data-spy` value of the section the row scrolls to */
  id: string;
  label: string;
  icon?: ReactNode;
  /** the colour of the icon tile (defaults to the sidebar colours in turn) */
  tone?: Tone;
  /** a small count or chip at the end of the row */
  badge?: ReactNode;
  /** a row that goes to another page instead of scrolling or selecting */
  to?: string;
  children?: Array<Omit<SideItem, 'children' | 'icon'>>;
}

interface Remembered {
  collapsed: boolean;
  open: string[];
}

const read = (key: string, defaultOpen: string[] = []): Remembered => {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? 'null') as Partial<Remembered> | null;
    if (v) return { collapsed: Boolean(v.collapsed), open: Array.isArray(v.open) ? v.open.filter((x) => typeof x === 'string') : defaultOpen };
  } catch {
    /* private window: nothing remembered */
  }
  return { collapsed: false, open: defaultOpen };
};

/** Finds the section the reader is in: the last one whose top has passed the top edge of the scroller (plus a little room). */
function sectionAt(root: HTMLElement, ids: string[]): string | undefined {
  const top = root.getBoundingClientRect().top + 24;
  const bottomed = root.scrollTop + root.clientHeight >= root.scrollHeight - 2;
  let hit: string | undefined;
  for (const id of ids) {
    const el = root.querySelector<HTMLElement>(`[data-spy="${CSS.escape(id)}"]`);
    if (!el) continue;
    if (el.getBoundingClientRect().top <= top) hit = id;
    else if (hit === undefined) hit = id;
  }
  // a short last section never reaches the top: at the end of the scroll it still counts
  if (bottomed) {
    const last = [...ids].reverse().find((id) => root.querySelector(`[data-spy="${CSS.escape(id)}"]`));
    if (last) return last;
  }
  return hit;
}

const allIds = (items: SideItem[]) => items.flatMap((i) => [i.id, ...(i.children?.map((c) => c.id) ?? [])]);

/**
 * The second menu, next to the main sidebar (round 4, R2 "S1").
 *  - `items`: sections with chevrons that open to sub-items (an accordion). The open sections are remembered.
 *  - `scrollRoot`: the content container (give it to `WindowPane` as `contentRef`). The row of the section you are reading is current
 *    (scroll-spy; sections carry `data-spy="<id>"`), and a click scrolls to the section. Without it, `activeId` and `onSelect` drive the menu.
 *  - `filters`: when the screen has filters they sit at the top, grouped (use `FilterGroup`), above the rows and `children` (a list).
 *  - a collapse button in the same style as the main sidebar's (at the bottom, like the sidebar's) folds the menu to a rail of its
 *    icons with a smooth width change; the choice is remembered per `id`.
 *  - round 7: no title inside the menu (G1, the page title is in the top bar; `label` is only the accessible name); the inline-end
 *    edge drags to resize, like an Excel column (G3, remembered per `id`, double click resets); chevrons point to the start when
 *    closed and down when open; the scrollbar sits on the start side (G6). Filters belong in a `FilterBar` above the content (G2):
 *    `filters` is kept for screens that have not moved yet.
 * Inside a `WindowPane` it is the window tall and its body scrolls on its own.
 */
export function InnerSideMenu({
  id,
  label,
  items = [],
  activeId,
  onSelect,
  scrollRoot,
  filters,
  children,
  className,
  width = '17rem',
  resizable = true,
  defaultOpen,
}: {
  /** remembers the collapsed state and open sections under this id */
  id: string;
  /** the accessible name of the menu (never drawn: the page title lives in the top bar) */
  label: string;
  items?: SideItem[];
  activeId?: string;
  onSelect?: (id: string) => void;
  scrollRoot?: RefObject<HTMLElement | null>;
  filters?: ReactNode;
  children?: ReactNode;
  className?: string;
  /** the default open width from 1024px, in rem (`'17rem'`); the reader can drag it wider or narrower */
  width?: string;
  /** false turns off the drag edge */
  resizable?: boolean;
  /** sections that start open until the reader opens or closes one (a short menu can start fully open) */
  defaultOpen?: string[];
}) {
  const key = `atlas:ism:${id}`;
  const uid = useId();
  const [mem, setMem] = useState<Remembered>(() => read(key, defaultOpen));
  const [spy, setSpy] = useState<string | undefined>(items[0]?.id);
  const navRef = useRef<HTMLElement>(null);
  const initialW = parseFloat(width) || 17;
  const w = useRememberedWidth(`atlas:ism-w:${id}`, initialW, Math.min(initialW, 12), Math.max(initialW, 34));
  const save = useCallback(
    (next: Remembered) => {
      setMem(next);
      try {
        localStorage.setItem(key, JSON.stringify(next));
      } catch {
        /* the choice then lasts until the page closes */
      }
    },
    [key],
  );

  const ids = allIds(items).join('|');
  useEffect(() => {
    const root = scrollRoot?.current;
    if (!root || !ids) return;
    const list = ids.split('|');
    let frame = 0;
    const on = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setSpy(sectionAt(root, list)));
    };
    on();
    root.addEventListener('scroll', on, { passive: true });
    window.addEventListener('resize', on);
    return () => {
      cancelAnimationFrame(frame);
      root.removeEventListener('scroll', on);
      window.removeEventListener('resize', on);
    };
  }, [scrollRoot, ids]);

  const current = activeId ?? spy;
  const parentOfCurrent = items.find((i) => i.children?.some((c) => c.id === current))?.id;
  const isOpen = (itemId: string) => mem.open.includes(itemId) || itemId === parentOfCurrent;
  const toggle = (itemId: string) => save({ ...mem, open: isOpen(itemId) ? mem.open.filter((x) => x !== itemId && x !== parentOfCurrent) : [...mem.open, itemId] });

  const go = (itemId: string) => {
    setSpy(itemId);
    onSelect?.(itemId);
    const el = scrollRoot?.current?.querySelector<HTMLElement>(`[data-spy="${CSS.escape(itemId)}"]`);
    el?.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };

  const collapsed = mem.collapsed;
  const rowCls = (on: boolean) =>
    cn(
      'motion-state flex min-h-10 w-full min-w-0 items-center gap-2.5 rounded-lg border-0 px-1.5 text-start text-sm no-underline transition-[background-color,box-shadow,transform] duration-150 active:scale-98',
      on ? 'bg-s1 font-semibold text-pri-ink shadow-1 ring-1 ring-inset ring-bd' : 'bg-transparent font-medium text-t1 hover:bg-fill-2',
    );

  const toneOf = (it: { id: string; tone?: Tone }) => it.tone ?? TONES[Math.max(0, items.findIndex((x) => x.id === it.id)) % TONES.length];
  const row = (it: Omit<SideItem, 'children'> & { icon?: ReactNode }, opts: { expandable?: boolean; open?: boolean; controls?: string; child?: boolean } = {}) => {
    const on = current === it.id;
    const inner = (
      <>
        {it.icon && !opts.child && (
          <NavTile tone={toneOf(it)} className="size-7 rounded-sm [&_svg]:size-4">
            {it.icon}
          </NavTile>
        )}
        {opts.child && <span aria-hidden="true" className={cn('size-1.5 shrink-0 rounded-full transition-colors', on ? 'bg-pri' : 'bg-bd')} />}
        <span className="min-w-0 flex-1 truncate">{it.label}</span>
        {it.badge != null && <span className="shrink-0 rounded-full bg-fill-2 px-2 py-0.5 text-xs font-semibold text-t2 tabular-nums">{it.badge}</span>}
        {opts.expandable && <DisclosureChevron open={Boolean(opts.open)} />}
      </>
    );
    if (it.to && !opts.expandable) {
      return (
        <AppLink to={it.to} aria-current={on ? 'true' : undefined} className={rowCls(on)}>
          {inner}
        </AppLink>
      );
    }
    return (
      <button
        type="button"
        aria-current={on && !opts.expandable ? 'true' : undefined}
        aria-expanded={opts.expandable ? opts.open : undefined}
        aria-controls={opts.controls}
        onClick={() => {
          if (opts.expandable) toggle(it.id);
          if (!opts.expandable || scrollRoot || onSelect) go(it.id);
        }}
        className={rowCls(on && !opts.expandable)}
      >
        {inner}
      </button>
    );
  };

  const collapseBtn = (
    <button
      type="button"
      onClick={() => save({ ...mem, collapsed: !collapsed })}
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
      ref={navRef}
      aria-label={label}
      data-chrome="inner-menu"
      data-collapsed={collapsed || undefined}
      style={{ '--ism-w': `${w.width}rem` } as React.CSSProperties}
      className={cn(
        'relative flex min-h-0 min-w-0 flex-col rounded-lg border border-bd bg-s1 shadow-1 lg:h-full lg:w-(--ism-w) lg:rounded-none lg:border-0 lg:border-e lg:bg-fill-2 lg:shadow-none',
        'motion-layer transition-[width] duration-300 ease-out motion-reduce:transition-none',
        collapsed && 'lg:w-16',
        className,
      )}
    >
      {collapsed && (
        <ul className="ism-fade m-0 grid min-h-0 flex-1 list-none content-start justify-items-center gap-1 overflow-y-auto p-2 pt-3 max-lg:hidden">
          {items.map((it) =>
            it.icon ? (
              <li key={it.id}>
                <button
                  type="button"
                  title={it.label}
                  aria-label={it.label}
                  onClick={() => save({ ...mem, collapsed: false })}
                  className="motion-state grid size-10 place-items-center rounded-md border-0 bg-transparent transition-colors hover:bg-s1"
                >
                  <NavTile tone={toneOf(it)} className="size-8 rounded-sm [&_svg]:size-4.5">{it.icon}</NavTile>
                </button>
              </li>
            ) : null,
          )}
        </ul>
      )}
      <div className={cn('scroll-start min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain', collapsed && 'lg:hidden')}>
        <div className="ism-fade grid min-w-0 grid-cols-[minmax(0,1fr)] content-start pt-2">
          {filters && <div className="mx-2 mb-2 grid grid-cols-[minmax(0,1fr)] gap-0.5 rounded-lg bg-s1 p-1.5 shadow-1 ring-1 ring-inset ring-bd">{filters}</div>}
          {items.length > 0 && (
            <ul className="m-0 grid list-none gap-0.5 px-2 pb-3">
              {items.map((it) => {
                const expandable = Boolean(it.children?.length);
                const open = expandable && isOpen(it.id);
                const panel = `${uid}-${it.id}`;
                return (
                  <li key={it.id} className="grid grid-cols-[minmax(0,1fr)] gap-0.5">
                    {row(it, { expandable, open, controls: expandable ? panel : undefined })}
                    {expandable && (
                      <div className="grid transition-[grid-template-rows] duration-200 ease-out motion-reduce:transition-none" style={{ gridTemplateRows: open ? '1fr' : '0fr' }} inert={!open || undefined}>
                        <ul id={panel} className="m-0 ms-5 grid min-h-0 list-none grid-cols-[minmax(0,1fr)] gap-0.5 overflow-hidden border-s-2 border-bd ps-2">
                          {it.children!.map((c) => (
                            <li key={c.id}>{row(c, { child: true })}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          {children}
        </div>
      </div>
      <div className={cn('flex shrink-0 items-center border-t border-bd px-3 py-2 max-lg:hidden', collapsed ? 'justify-center px-0' : 'justify-end')}>{collapseBtn}</div>
      {resizable && !collapsed && (
        <ResizeHandle target={navRef} width={w.width} min={w.min} max={w.max} onWidth={w.setWidth} onReset={w.reset} label={`שינוי רוחב ${label}`} />
      )}
    </nav>
  );
}

/**
 * One group of filters at the top of an inner side menu (Booking style): a title row with the count of what is set, that
 * opens and closes. Put checklists, pills and segmented controls inside.
 */
export function FilterGroup({
  title,
  icon,
  count = 0,
  defaultOpen = false,
  children,
}: {
  title: string;
  icon?: ReactNode;
  /** how many choices are set in the group; shown as a badge */
  count?: number;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen || count > 0);
  const panelId = useId();
  return (
    <section className="grid grid-cols-[minmax(0,1fr)]">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((o) => !o)}
        className="motion-state flex min-h-ctl w-full items-center gap-2 rounded-md border-0 bg-transparent px-2.5 text-start text-sm font-semibold text-t1 transition-colors hover:bg-fill-2"
      >
        {icon && (
          <span aria-hidden="true" className="grid shrink-0 place-items-center text-t2 [&_svg]:size-4.5">
            {icon}
          </span>
        )}
        <span className="min-w-0 flex-1 truncate">{title}</span>
        {count > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-pri px-1.5 text-xs font-semibold text-on-pri tabular-nums">{count}</span>}
        <DisclosureChevron open={open} />
      </button>
      <div className="grid grid-cols-[minmax(0,1fr)] transition-[grid-template-rows] duration-200 ease-out motion-reduce:transition-none" style={{ gridTemplateRows: open ? '1fr' : '0fr' }} inert={!open || undefined}>
        <div id={panelId} className="min-h-0 overflow-hidden"><div className="grid grid-cols-[minmax(0,1fr)] gap-2 px-2.5 pt-1 pb-3">{children}</div></div>
      </div>
    </section>
  );
}
