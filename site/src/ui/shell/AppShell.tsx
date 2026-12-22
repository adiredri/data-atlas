import { useCallback, useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { cn } from '../cn';
import { useDevice } from '../device';
import { OfflineBar } from '../OfflineBar';
import { ShellBrand, Sidebar, SkipLink, TabBar, TopBar, type NavItem, type Tone } from './Nav';

const KEY = 'atlas:sidebar';
const MIN = 224;
const MAX = 380;
const DEFAULT = 284; // 17.75rem: 248px at the 14px desktop root, as in the round-7 mockups
/** dragging narrower than this collapses the sidebar */
const SNAP = 150;
/** below this window width the sidebar starts collapsed (it opens on top of the page when asked) */
const NARROW = 1180;

interface SidebarState {
  width: number;
  collapsed: boolean;
}

function load(): SidebarState {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<SidebarState> | null;
    if (v && typeof v.width === 'number') return { width: Math.min(MAX, Math.max(MIN, v.width)), collapsed: Boolean(v.collapsed) };
  } catch {
    // ignore: a private window or a broken value
  }
  return { width: DEFAULT, collapsed: false };
}

/**
 * The frame of every page.
 *  - Desktop (1024px and up): a resizable, collapsible sidebar (drag its inline-end edge, or focus the handle and use the arrow keys; the width is remembered),
 *    a glass top bar with search and the avatar menu, and the page. In a narrow window the sidebar starts collapsed to its icons and the toggle opens it over the page.
 *  - Phone: a top bar and a floating 5-tab pill that respects the safe area.
 * `embedded` is for the #ui gallery, which previews the shell inside a frame instead of the full window.
 */
export function AppShell({
  sidebarItems,
  tabItems,
  activeId,
  onSearch,
  topActions,
  sidebarFooter,
  collapsedFooter,
  scrolled,
  embedded,
  pageTitle,
  railBelow = NARROW,
  children,
  className,
}: {
  sidebarItems: NavItem[];
  tabItems: NavItem[];
  activeId?: string;
  onSearch: () => void;
  topActions?: ReactNode;
  /** the profile block at the bottom of the desktop sidebar */
  sidebarFooter?: ReactNode;
  /** the same block when the sidebar is collapsed (just the avatar) */
  collapsedFooter?: ReactNode;
  scrolled?: boolean;
  embedded?: boolean;
  /** shown in the desktop top bar next to the search (round 4) */
  pageTitle?: { label: string; icon?: ReactNode; tone?: Tone; crumbs?: Array<{ label: string; to?: string }> };
  /** below this window width the sidebar starts collapsed (default 1180) */
  railBelow?: number | undefined;
  children: ReactNode;
  className?: string;
}) {
  const device = useDevice();
  const desktop = device === 'desktop';
  const [state, setState] = useState<SidebarState>(load);
  const [windowWidth, setWindowWidth] = useState(() => (typeof window !== 'undefined' ? window.innerWidth : Infinity));
  const narrow = !embedded && windowWidth < railBelow;
  const [peek, setPeek] = useState(false);
  const [dragging, setDragging] = useState(false);
  const sbRef = useRef<HTMLDivElement>(null);
  const shellRef = useRef<HTMLDivElement>(null);

  // the top bar spans the whole width and the sidebar sits under it: the sidebar sticks below the bar, whose height follows the text size
  useEffect(() => {
    const shell = shellRef.current;
    const bar = shell?.querySelector<HTMLElement>('[data-topbar]');
    if (!shell || !bar || typeof ResizeObserver === 'undefined') return;
    const set = () => shell.style.setProperty('--topbar-h', `${bar.getBoundingClientRect().height}px`);
    set();
    const ro = new ResizeObserver(set);
    ro.observe(bar);
    return () => ro.disconnect();
  }, [desktop]);

  useEffect(() => {
    if (embedded) return;
    const on = () => setWindowWidth(window.innerWidth);
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, [embedded]);

  const save = useCallback((next: SidebarState) => {
    setState(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      // storage can be blocked; the choice then lasts until the page closes
    }
  }, []);

  // in a narrow window the sidebar is a rail; the toggle opens it on top of the page and a click on a link or outside closes it again
  const rail = state.collapsed || (narrow && !peek);
  const overlay = narrow && peek;
  const width = rail ? 76 : state.width;

  const toggle = () => {
    if (narrow) setPeek((p) => !p);
    else save({ ...state, collapsed: !state.collapsed });
  };

  const setWidth = (w: number) => save({ ...state, width: Math.min(MAX, Math.max(MIN, Math.round(w))) });
  const onDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
  };
  const onMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragging || !sbRef.current) return;
    const r = sbRef.current.getBoundingClientRect();
    // RTL: the sidebar sits on the right, so it grows as the pointer moves left
    // widths are kept at the 100% root size; a wide screen scales the root font (index.css), so divide by that scale
    const scale = parseFloat(getComputedStyle(document.documentElement).fontSize) / 16 || 1;
    const w = (document.dir === 'ltr' ? e.clientX - r.left : r.right - e.clientX) / scale;
    // dragging past the narrowest width folds the sidebar into its icon rail
    if (w < SNAP) {
      setDragging(false);
      save({ ...state, collapsed: true });
      return;
    }
    setWidth(w);
  };
  const onKey = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 32 : 16;
    const grow = document.dir === 'ltr' ? 'ArrowRight' : 'ArrowLeft';
    const shrink = document.dir === 'ltr' ? 'ArrowLeft' : 'ArrowRight';
    if (e.key === grow) setWidth(state.width + step);
    else if (e.key === shrink) setWidth(state.width - step);
    else if (e.key === 'Home') setWidth(MIN);
    else if (e.key === 'End') setWidth(MAX);
    else return;
    e.preventDefault();
  };

  useEffect(() => {
    if (!peek) return;
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setPeek(false);
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [peek]);

  const handle = !rail && (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label="שינוי רוחב סרגל הצד"
      aria-valuemin={MIN}
      aria-valuemax={MAX}
      aria-valuenow={state.width}
      tabIndex={0}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={() => setDragging(false)}
      onPointerCancel={() => setDragging(false)}
      onKeyDown={onKey}
      onDoubleClick={() => setWidth(DEFAULT)}
      title="גררו לשינוי הרוחב. לחיצה כפולה מחזירה לגודל הרגיל"
      className={cn(
        'group absolute inset-y-0 inset-e-0 z-10 w-2 cursor-col-resize touch-none outline-none',
        'after:absolute after:inset-y-3 after:inset-e-0.5 after:w-0.75 after:rounded-full after:bg-pri after:opacity-0 after:transition-opacity',
        'hover:after:opacity-100 focus-visible:after:opacity-100',
        dragging && 'after:opacity-100',
      )}
    />
  );

  const bar = (
    <TopBar
      leading={desktop ? <ShellBrand collapsed={rail} onToggle={toggle} /> : undefined}
      onSearch={onSearch}
      actions={topActions}
      scrolled={scrolled}
      title={pageTitle}
      brandOnPhone={!desktop}
      className={desktop ? 'col-span-full' : undefined}
    />
  );

  return (
    <div
      ref={shellRef}
      data-shell={desktop ? 'desktop' : 'phone'}
      style={desktop ? ({ '--sbw': `${(narrow && !embedded ? 76 : width) / 16}rem`, '--topbar-h': 'calc(var(--spacing-topbar) + var(--bw))' } as React.CSSProperties) : undefined}
      className={cn(
        'bg-bg text-t1',
        desktop ? 'grid grid-cols-[var(--sbw)_minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)]' : 'flex flex-col',
        desktop && !dragging && 'motion-layer transition-[grid-template-columns]',
        dragging && 'cursor-col-resize select-none',
        embedded ? 'relative h-full min-h-0 overflow-hidden' : 'min-h-dvh',
        className,
      )}
    >
      {!embedded && <SkipLink />}
      {bar}
      {desktop && (
        // the grid cell paints the sidebar's surface for the full page height; the sidebar inside it sticks under the top bar
        <div ref={sbRef} className={cn('relative border-e border-bd bg-s1', overlay ? 'z-60' : 'z-20', embedded && 'h-full overflow-y-auto')}>
          <Sidebar
            items={sidebarItems}
            activeId={activeId}
            footer={rail ? (collapsedFooter ?? sidebarFooter) : sidebarFooter}
            collapsed={rail}
            onItemClick={() => (rail ? (narrow ? setPeek(true) : save({ ...state, collapsed: false })) : overlay && setPeek(false))}
            className={cn(
              embedded ? 'h-full' : 'sticky top-(--topbar-h) h-[calc(100dvh-var(--topbar-h))]',
              overlay && 'absolute inset-y-0 inset-s-0 z-60 w-64 shadow-3',
              overlay && 'bg-s1',
            )}
          >
            {handle}
          </Sidebar>
        </div>
      )}
      {overlay && <div aria-hidden="true" onClick={() => setPeek(false)} className="fixed inset-x-0 bottom-0 top-(--topbar-h) z-50 bg-scrim animate-fade-in" />}
      <div className={cn('flex min-w-0 flex-col', embedded && 'h-full min-h-0 overflow-y-auto')}>
        {!embedded && <OfflineBar />}
        {/* the embedded preview is not a page: no landmark and no skip target, so a page never has two */}
        {embedded ? (
          <div className={cn('mx-auto w-full max-w-page flex-1 px-4 py-4 has-[[data-layout=split]]:max-w-split lg:px-8 lg:py-6 lg:pb-16', !desktop && 'pb-28')}>{children}</div>
        ) : (
          <main
            id="main-content"
            tabIndex={-1}
            className={cn('mx-auto w-full max-w-page flex-1 px-4 py-4 outline-none has-[[data-layout=split]]:max-w-split lg:px-8 lg:py-6 lg:pb-16 safe-ps safe-pe', !desktop && 'pb-28 phone:pt-0 phone:pb-[calc(var(--spacing-tabbar)+var(--safe-bottom)+var(--spacing)*5)]')}
          >
            {children}
          </main>
        )}
      </div>
      {!desktop && (
        <TabBar
          items={tabItems}
          activeId={activeId}
          className={cn(embedded ? 'absolute inset-x-0 bottom-0 z-30' : 'fixed inset-x-0 bottom-0 z-30')}
        />
      )}
    </div>
  );
}
