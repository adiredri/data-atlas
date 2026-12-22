import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { ChevronLeft, PanelRightClose, PanelRightOpen, Search } from 'lucide-react';
import { cn } from '../cn';
import { AppLink } from '../link';
import { IsoNode } from '../bidi';
import { DisclosureChevron } from '../Disclosure';
import { usePhone } from '../device';

export interface NavItem {
  /** the area id */
  id: string;
  label: string;
  icon: ReactNode;
  /** the site path the link goes to, e.g. `/path` */
  to: string;
  /** the sidebar heading this item sits under; items without one stay at the top */
  group?: string;
  /** the colour of the icon tile in the sidebar */
  tone?: Tone;
  /** round 7 (G5): the id of the item this one nests under (SQL, Python and Git under "מסלול"); the parent gets a chevron */
  parent?: string;
}

const OPEN_KEY = 'atlas:sidebar-open';
const readOpen = (): string[] | null => {
  try {
    const v = JSON.parse(localStorage.getItem(OPEN_KEY) ?? 'null') as unknown;
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : null;
  } catch {
    return null;
  }
};

/** The mark: a globe (an atlas) with three connected dots, like tables joined by a pipeline, on a navy rounded square. A brand mark keeps its colours in both themes. */
export function BrandMark({ className }: { className?: string }) {
  const id = useId();
  return (
    <svg aria-hidden="true" viewBox="0 0 32 32" className={cn('size-6 shrink-0', className)}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--logo-a)" />
          <stop offset="1" stopColor="var(--logo-b)" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="8" fill={`url(#${id})`} />
      <circle cx="16" cy="16" r="9.2" fill="none" stroke="var(--logo-ink)" strokeOpacity=".92" strokeWidth="1.7" />
      <ellipse cx="16" cy="16" rx="4.2" ry="9.2" fill="none" stroke="var(--logo-ink)" strokeOpacity=".5" strokeWidth="1.3" />
      <path d="M6.8 16h18.4M8.4 11h15.2M8.4 21h15.2" stroke="var(--logo-ink)" strokeOpacity=".35" strokeWidth="1.1" />
      <path d="M16 6.8 22.2 21 9.8 21Z" fill="none" stroke="var(--logo-hi)" strokeWidth="1.3" strokeLinejoin="round" opacity=".9" />
      <circle cx="16" cy="6.8" r="2.1" fill="var(--logo-ink)" />
      <circle cx="22.2" cy="21" r="2.1" fill="var(--logo-hi)" />
      <circle cx="9.8" cy="21" r="2.1" fill="var(--logo-ink)" />
    </svg>
  );
}

/** The hue of an icon tile: a map line (blue core, orange SQL, green Python, purple Git, teal cloud) or a quiet extra. Identity only: the label always sits next to it. */
export type Tone = 'blue' | 'green' | 'orange' | 'red' | 'indigo' | 'teal' | 'pink' | 'purple' | 'yellow' | 'navy';
export const TONE_TEXT: Record<Tone, string> = {
  blue: 'text-sys-blue',
  green: 'text-sys-green',
  orange: 'text-sys-orange',
  red: 'text-sys-red',
  indigo: 'text-sys-indigo',
  teal: 'text-sys-teal',
  pink: 'text-sys-pink',
  purple: 'text-sys-purple',
  yellow: 'text-sys-yellow',
  navy: 'text-pri',
};

/** The square an icon sits on (36px, icon 20px): an outline and a glyph in the line's colour, like a station sign (UX10). */
export function NavTile({ tone = 'navy', children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span aria-hidden="true" className={cn('tile-line grid size-9 shrink-0 place-items-center rounded-md bg-s1 [&_svg]:size-5', TONE_TEXT[tone], className)}>
      {children}
    </span>
  );
}

/** One stop on a vertical line, as tall as its row, so the rows under each other draw one continuous line. `on` fills it. */
function RailStation({ tone, on }: { tone?: Tone; on: boolean }) {
  return (
    <span aria-hidden="true" className={cn('relative grid h-full w-5 shrink-0 place-items-center before:absolute before:inset-y-0 before:w-1.5 before:bg-current', TONE_TEXT[tone ?? 'navy'])}>
      <i className={cn('relative size-4.5 rounded-full border-4 border-current', on ? 'bg-current' : 'bg-s1')} />
    </span>
  );
}

/**
 * The sidebar button: a round button with a panel icon. It lives in the top bar right after the brand title (ShellBrand), so it never
 * moves when the sidebar opens or closes. The panel icon points at the side the sidebar is on (right in Hebrew, left in English).
 */
export function SidebarToggle({ collapsed, onToggle, className }: { collapsed: boolean; onToggle: () => void; className?: string }) {
  const Icon = collapsed ? PanelRightOpen : PanelRightClose;
  return (
    <button
      type="button"
      data-chrome="sidebar-toggle"
      aria-expanded={!collapsed}
      onClick={onToggle}
      aria-label={collapsed ? 'פתיחת סרגל הצד' : 'כיווץ סרגל הצד'}
      title={collapsed ? 'פתיחת סרגל הצד' : 'כיווץ סרגל הצד'}
      className={cn(
        'hit-area grid size-9 shrink-0 place-items-center rounded-md border-0 bg-transparent text-t2 motion-state transition-colors hover:bg-fill-2 hover:text-t1',
        className,
      )}
    >
      <Icon aria-hidden="true" className="size-5 ltr:-scale-x-100" />
    </button>
  );
}

/** The brand and the sidebar button as one block at the start of the top bar: the toggle's place is the same with the sidebar open, folded or hidden. */
export function ShellBrand({ collapsed, onToggle, brand = 'אטלס הדאטה' }: { collapsed: boolean; onToggle: () => void; brand?: string }) {
  return (
    <div data-shell-brand className="flex shrink-0 items-center gap-2 lg:min-w-[calc(var(--sbw)-var(--spacing)*2)]">
      <AppLink to="/" aria-label={brand} className="flex items-center gap-2.5 rounded-sm text-t1 no-underline">
        <BrandMark className="size-9" />
        <span className="text-lg font-display whitespace-nowrap">{brand}</span>
      </AppLink>
      <SidebarToggle collapsed={collapsed} onToggle={onToggle} />
    </div>
  );
}

/**
 * A scroll box whose thumb shows only while it scrolls (round 8, G9): `data-scrolling` is set on scroll and cleared after a
 * moment; tokens.css hides the thumb otherwise. Keyboard and touch scrolling count too.
 */
export function useScrollingFlag<T extends HTMLElement>(ref: React.RefObject<T | null>) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let t: ReturnType<typeof setTimeout> | undefined;
    const on = () => {
      el.setAttribute('data-scrolling', '');
      clearTimeout(t);
      t = setTimeout(() => el.removeAttribute('data-scrolling'), 900);
    };
    el.addEventListener('scroll', on, { passive: true });
    return () => {
      el.removeEventListener('scroll', on);
      clearTimeout(t);
    };
  }, [ref]);
}

/**
 * Desktop sidebar: a Mac-style list. Grouped under small headings, each area on a coloured icon tile, the current one in a soft navy pill.
 * Collapsed (76px) it shows only the tiles and the profile at the bottom; a click on a tile opens the area.
 * The brand and the toggle button are in the top bar (ShellBrand); the inline-end edge drags to resize (see AppShell). `footer` is the profile block pinned to the bottom.
 */
export function Sidebar({
  items,
  activeId,
  footer,
  collapsed = false,
  onItemClick,
  className,
  children,
}: {
  items: NavItem[];
  activeId?: string;
  footer?: ReactNode;
  collapsed?: boolean;
  /** called after a click on an area (in the icon rail it opens the sidebar; over the page it closes it) */
  onItemClick?: () => void;
  className?: string;
  /** the resize handle */
  children?: ReactNode;
}) {
  const kids = new Map<string, NavItem[]>();
  for (const it of items) if (it.parent) kids.set(it.parent, [...(kids.get(it.parent) ?? []), it]);
  // a parent starts open; the reader's choice is remembered
  const [openIds, setOpenIds] = useState<string[]>(() => readOpen() ?? [...kids.keys()]);
  const toggleOpen = (id: string) => {
    const next = openIds.includes(id) ? openIds.filter((x) => x !== id) : [...openIds, id];
    setOpenIds(next);
    try {
      localStorage.setItem(OPEN_KEY, JSON.stringify(next));
    } catch {
      /* lasts until the page closes */
    }
  };
  const navRef = useRef<HTMLElement>(null);
  useScrollingFlag(navRef);
  // round 8, G9: opening a page keeps "בית" at the top of the list
  useEffect(() => {
    navRef.current?.scrollTo({ top: 0 });
  }, [activeId]);
  const groups: Array<{ name?: string; items: NavItem[] }> = [];
  for (const it of items) {
    if (it.parent && !collapsed && items.some((p) => p.id === it.parent)) continue;
    const last = groups[groups.length - 1];
    if (last && last.name === it.group) last.items.push(it);
    else groups.push({ name: it.group, items: [it] });
  }
  return (
    <aside data-chrome="sidebar" data-collapsed={collapsed || undefined} className={cn('sb-rows relative flex flex-col overflow-hidden bg-s1 px-2.5 pt-2', className)}>
      <nav ref={navRef} data-scrollbar="auto" aria-label="אזורי האתר" className="scroll-start min-h-0 flex-1 overflow-x-hidden overflow-y-auto pb-3">
        <div className="flex flex-col gap-(--sb-gap)">
        {groups.map((g, gi) => (
          <div key={g.name ?? gi} role="group" aria-label={g.name} className="flex flex-col gap-(--sb-gap)">
            {g.name && <span aria-hidden="true" className="mx-2.5 my-(--sb-head) h-px bg-bd" />}
            {g.items.map((it) => {
              const current = it.id === activeId;
              const children = collapsed ? undefined : kids.get(it.id);
              const childCurrent = Boolean(children?.some((c) => c.id === activeId));
              const open = Boolean(children) && (openIds.includes(it.id) || childCurrent);
              const link = (c: NavItem, nested: boolean, inRow = false) => {
                const on = c.id === activeId;
                return (
                  <AppLink
                    key={c.id}
                    to={c.to}
                    onClick={onItemClick}
                    title={collapsed ? c.label : undefined}
                    aria-label={collapsed ? c.label : undefined}
                    aria-current={on ? 'page' : undefined}
                    className={cn(
                      // flex-1 only inside the parent's row (it sets the width there); in the column it would set the height to zero and the rows would shrink onto each other
                      'motion-state flex min-w-0 shrink-0 items-center gap-3 rounded-md px-2.5 text-base [&>svg]:size-5 [&>svg]:shrink-0 whitespace-nowrap no-underline transition-colors',
                      inRow ? 'flex-1' : 'w-full',
                      nested ? 'h-10 lg:h-(--sb-nrow)' : 'h-12 lg:h-(--sb-row)',
                      collapsed && 'justify-center',
                      on ? (nested ? 'bg-fill font-semibold text-t1' : 'bg-pri-s font-semibold text-pri-ink') : 'font-regular text-t1 hover:bg-fill-2',
                    )}
                  >
                    {nested ? <RailStation tone={c.tone} on={on} /> : c.icon}
                    {!collapsed && <span className="truncate">{c.label}</span>}
                  </AppLink>
                );
              };
              if (!children) return link(it, false);
              const panel = `sb-${it.id}`;
              return (
                <div key={it.id} className="grid grid-cols-[minmax(0,1fr)]">
                  <div className={cn('flex items-center gap-0.5 rounded-md', current && 'bg-pri-s')}>
                    {link(it, false, true)}
                    <button
                      type="button"
                      aria-expanded={open}
                      aria-controls={panel}
                      aria-label={open ? `סגירת ${it.label}` : `פתיחת ${it.label}`}
                      onClick={() => toggleOpen(it.id)}
                      className="motion-state hit-area me-1 grid size-8 shrink-0 place-items-center rounded-sm border-0 bg-transparent transition-colors hover:bg-fill-2"
                    >
                      <DisclosureChevron open={open} />
                    </button>
                  </div>
                  <div className="grid transition-[grid-template-rows] duration-200 ease-out motion-reduce:transition-none" style={{ gridTemplateRows: open ? '1fr' : '0fr' }} inert={!open || undefined}>
                    <div id={panel} role="group" aria-label={it.label} className="ms-7 grid min-h-0 grid-cols-[minmax(0,1fr)] overflow-hidden">
                      {children.map((c) => link(c, true))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ))}
        </div>
      </nav>
      {footer && (
        <div className={cn('flex items-center gap-1 border-t border-bd py-3', collapsed && 'justify-center')}>
          <div className="min-w-0 flex-1">{footer}</div>
        </div>
      )}
      {children}
    </aside>
  );
}

/** Phone bottom bar: five tabs on a flat bar, `--spacing-tabbar` tall plus the iPhone safe area. The current tab is bold navy with a short line above it. */
export function TabBar({ items, activeId, className }: { items: NavItem[]; activeId?: string; className?: string }) {
  // on a phone the tab answers the finger at once, before the page behind it is ready; the real current tab takes over when it arrives
  const [pressed, setPressed] = useState<{ id: string; from?: string } | null>(null);
  const phone = usePhone();
  if (pressed && pressed.from !== activeId) setPressed(null);
  const shown = phone && pressed ? pressed.id : activeId;
  return (
    <nav aria-label="ניווט ראשי" data-chrome="tabbar" className={cn('border-t border-bd bg-s1 safe-pb', className)}>
      <div className="mx-auto flex h-tabbar max-w-form items-stretch justify-around px-1.5">
        {items.map((it) => {
          const current = it.id === shown;
          return (
            <AppLink
              key={it.id}
              to={it.to}
              onClick={() => {
                if (window.location.pathname === it.to.split('?')[0]) window.scrollTo({ top: 0, behavior: 'smooth' });
                else if (it.id !== activeId) setPressed({ id: it.id, from: activeId });
              }}
              aria-current={current ? 'page' : undefined}
              className={cn(
                'motion-state relative flex min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-md text-xs no-underline transition-colors [&_svg]:size-6 phone:gap-0.5 phone:transition-none phone:[&_svg]:size-5.5',
                current ? 'font-semibold text-pri-ink before:absolute before:inset-x-5 before:top-0 before:h-1 before:rounded-b-sm before:bg-pri phone:before:hidden' : 'text-t2',
              )}
            >
              {it.icon}
              {it.label}
            </AppLink>
          );
        })}
      </div>
    </nav>
  );
}

/** The top bar: translucent glass, a round search field that opens the command palette (no keyboard hint: Windows users do not know it), and slots for round actions. */
export function TopBar({
  leading,
  onSearch,
  actions,
  scrolled,
  brandOnPhone,
  title,
  className,
}: {
  /** the page title on desktop (round 4, R1): the way up and the name, before the search */
  title?: { label: string; icon?: ReactNode; tone?: Tone; /** the way back up ("הפרויקט ›"), shown before the title instead of a breadcrumb row on the page */ crumbs?: Array<{ label: string; to?: string }> };
  /** a control before the search field (the sidebar button while the sidebar is collapsed) */
  leading?: ReactNode;
  onSearch: () => void;
  /** kept for the old call sites; the hint is gone */
  showShortcut?: boolean;
  actions?: ReactNode;
  /** adds the hairline under the bar once the page has scrolled */
  scrolled?: boolean;
  brandOnPhone?: boolean;
  className?: string;
}) {
  return (
    <header
      data-topbar
      className={cn(
        'sticky top-0 z-30 flex items-center gap-2.5 border-b px-3.5 py-2.5 backdrop-blur-glass backdrop-saturate-180 safe-pt safe-ps safe-pe',
        'bg-glass motion-state transition-[border-color]',
        scrolled ? 'border-bd' : 'border-transparent',
        className,
      )}
    >
      {leading}
      {brandOnPhone && (
        <AppLink to="/" aria-label="אטלס הדאטה, לדף הבית" className="shrink-0 no-underline">
          <BrandMark />
        </AppLink>
      )}
      {title && (
        <div data-topbar-title className="flex min-w-0 shrink-0 items-center gap-2.5 max-lg:hidden lg:flex-1 lg:basis-0">
          {title.crumbs?.length ? (
            <nav aria-label="מיקום" className="flex min-w-0 items-center gap-1 text-sm text-t2">
              {title.crumbs.map((c) => (
                <span key={c.label} className="flex min-w-0 items-center gap-1">
                  <AppLink to={c.to!} className="min-w-0 max-w-40 truncate text-t2 no-underline hover:text-t1"><IsoNode>{c.label}</IsoNode></AppLink>
                  <ChevronLeft aria-hidden="true" className="size-3.5 shrink-0 text-t3" />
                </span>
              ))}
            </nav>
          ) : null}
          <p className="m-0 min-w-0 max-w-80 shrink-[4] truncate text-lg font-semibold text-t1"><IsoNode>{title.label}</IsoNode></p>
        </div>
      )}
      <button
        type="button"
        onClick={onSearch}
        aria-keyshortcuts="Control+K /"
        className="flex h-touch w-full min-w-0 max-w-search flex-1 items-center gap-2 rounded-md border-0 bg-fill px-3.5 text-start text-base text-t2 motion-state transition-colors hover:bg-pri-s lg:h-ctl"
      >
        <Search className="size-4.5 shrink-0" aria-hidden="true" />
        <span className="flex-1 truncate">חיפוש מונח, כלי או שיעור</span>
      </button>
      <div className="ms-auto flex items-center justify-end gap-2 lg:ms-0">{actions}</div>
    </header>
  );
}

export interface Crumb {
  label: string;
  to?: string;
}

/** "מסלול › אחסון › מודול 5": the last item is the current page and is not a link. */
export function Breadcrumbs({ items, className }: { items: Crumb[]; className?: string }) {
  return (
    <nav aria-label="פירורי לחם" className={className}>
      <ol className="m-0 flex list-none flex-wrap items-center gap-1 p-0 text-xs text-t2">
        {items.map((c, i) => {
          const last = i === items.length - 1;
          return (
            <li key={i} className="inline-flex items-center gap-1">
              {c.to && !last ? (
                <AppLink to={c.to} className="-my-2 inline-block py-2 text-t2 no-underline hover:text-t1 hover:underline">
                  <IsoNode>{c.label}</IsoNode>
                </AppLink>
              ) : (
                <span aria-current={last ? 'page' : undefined} className={last ? 'text-t1' : undefined}>
                  <IsoNode>{c.label}</IsoNode>
                </span>
              )}
              {!last && <ChevronLeft className="size-3.5" aria-hidden="true" />}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/**
 * The lesson progress strip: 10 segments, one per part of the fixed lesson anatomy.
 * Finished parts are blue, the current part carries the brand gradient, the rest are quiet.
 */
export function Stepper({ total = 10, current, labels, className }: { total?: number; current: number; labels?: string[]; className?: string }) {
  return (
    <ol aria-label={`שלב ${current} מתוך ${total} בשיעור`} className={cn('m-0 flex list-none gap-1 p-0', className)}>
      {Array.from({ length: total }, (_, i) => {
        const n = i + 1;
        const state = n < current ? 'done' : n === current ? 'now' : 'todo';
        return (
          <li
            key={n}
            aria-current={state === 'now' ? 'step' : undefined}
            title={labels?.[i]}
            className={cn('h-stepper flex-1 rounded-full', state === 'done' ? 'bg-pri' : state === 'now' ? 'bg-grad' : 'bg-s2')}
          >
            <span className="sr-only">
              {labels?.[i] ?? `חלק ${n}`}: {state === 'done' ? 'הושלם' : state === 'now' ? 'כאן עכשיו' : 'עוד לא'}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** First link in the page. Moves focus to the main content instead of changing the route. */
export function SkipLink({ targetId = 'main-content' }: { targetId?: string }) {
  return (
    <a
      href={`#${targetId}`}
      onClick={(e) => {
        e.preventDefault();
        const el = document.getElementById(targetId);
        el?.focus();
        el?.scrollIntoView?.({ block: 'start' });
      }}
      className="sr-only focus:not-sr-only focus:fixed focus:start-3 focus:top-3 focus:z-60 focus:rounded-md focus:bg-pri focus:px-4 focus:py-2 focus:font-semibold focus:text-on-pri focus:shadow-2"
    >
      דלג לתוכן
    </a>
  );
}
