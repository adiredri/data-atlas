import { useEffect, useMemo, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { BarChart3, BookOpen, Database, ExternalLink, GitBranch, LayoutDashboard, ListChecks, Network, Route, Layers, Star } from 'lucide-react';
import { AppLink, Badge, EmptyState, IsoNode, Ltr, Page, PhoneNavBar, ScrollTabs, SkeletonBlock, cn, useDevice } from '@/ui';
import { InnerSideMenu, type SideItem } from '@/ui/InnerSideMenu';
import { ListRail, RailPane, type RailItem } from '@/ui/ListRail';
import { Box } from '@/features/library/LibraryParts';
import type { TileTone } from '@/ui/kit';
import { useHub } from './data';
import { LAYERS, LAYER_BY_ID, codeLabel, codeUrl, tableHref } from './lib';
import type { CodeRef, HubData, Layer, TableCard } from './types';

const NAV = [
  { to: '/hub', label: 'סקירה' },
  { to: '/hub/story', label: 'הסיפור' },
  { to: '/hub/lineage', label: 'שושלת נתונים' },
  { to: '/hub/tables', label: 'טבלאות' },
  { to: '/hub/jobs', label: 'משימות מתוזמנות' },
  { to: '/hub/adrs', label: 'החלטות (ADR)' },
  { to: '/hub/architecture', label: 'ארכיטקטורה' },
  { to: '/hub/day', label: 'יום בחיי הצינור' },
  { to: '/hub/history', label: 'היסטוריה' },
];

/** The row of links between the parts of the hub (phone). It scrolls sideways, with a fade, when it does not fit. */
export function SubNav() {
  const { pathname } = useLocation();
  const here = (to: string) => (to === '/hub' ? pathname === '/hub' : pathname === to || pathname.startsWith(`${to}/`) || (to === '/hub/tables' && pathname.startsWith('/hub/table/')) || (to === '/hub/jobs' && pathname.startsWith('/hub/job/')));
  return <ScrollTabs items={NAV} label="חלקי הפרויקט" isActive={here} />;
}

const LAYER_COUNT = (d: HubData | undefined, l: Layer) => d?.tables.filter((t) => t.layer === l).length;

/** The inner side menu of the hub (round 4, W4): every part of the project, with the lists (layers, jobs, decisions) as sub-items. */
function hubMenu(d: HubData | undefined): { items: SideItem[]; href: Map<string, string> } {
  const href = new Map<string, string>();
  const add = <T extends SideItem>(it: T, to: string): T => (href.set(it.id, to), it);
  const kids = (parent: string, label: string, to: string, rest: Array<{ id: string; label: string; to: string; badge?: ReactNode }>) => [
    add({ id: `${parent}-all`, label }, to),
    ...rest.map((r) => add({ id: r.id, label: r.label, ...(r.badge != null ? { badge: r.badge } : {}) }, r.to)),
  ];
  const items: SideItem[] = [
    add({ id: 'home', label: 'סקירה', icon: <LayoutDashboard /> }, '/hub'),
    // round 8 (Adir's note on "day"): the simple pages are one page; the menu shows them as one row with a chevron
    {
      id: 'story-group',
      label: 'הסיפור והיום',
      icon: <Route />,
      children: [add({ id: 'story', label: 'הסיפור' }, '/hub/story'), add({ id: 'day', label: 'יום בחיי הצינור' }, '/hub/day'), add({ id: 'history', label: 'היסטוריה' }, '/hub/history')],
    },
    add({ id: 'lineage', label: 'שושלת נתונים', icon: <GitBranch /> }, '/hub/lineage'),
    {
      id: 'tables',
      label: 'טבלאות',
      icon: <Database />,
      ...(d ? { badge: d.tables.length } : {}),
      children: kids('tables', 'כל הטבלאות', '/hub/tables', LAYERS.map((l) => ({ id: `layer-${l.id}`, label: l.label, to: `/hub/tables?layer=${l.id}`, badge: LAYER_COUNT(d, l.id) }))),
    },
    {
      id: 'jobs',
      label: 'משימות מתוזמנות',
      icon: <ListChecks />,
      ...(d ? { badge: d.jobs.length } : {}),
      children: kids('jobs', 'כל המשימות', '/hub/jobs', (d?.jobs ?? []).map((j) => ({ id: `job-${j.id}`, label: j.name, to: `/hub/job/${j.id}` }))),
    },
    {
      id: 'adrs',
      label: 'החלטות (ADR)',
      icon: <BookOpen />,
      ...(d ? { badge: d.adrs.length } : {}),
      children: kids('adrs', 'כל ההחלטות', '/hub/adrs', (d?.adrs ?? []).map((a) => ({ id: `adr-${a.key}`, label: `${a.id} · ${a.title}`, to: `/hub/adrs#adr-${a.key}` }))),
    },
    add({ id: 'architecture', label: 'ארכיטקטורה', icon: <Network /> }, '/hub/architecture'),
  ];
  return { items, href };
}

/** The menu row that matches the address. */
function activeRow(pathname: string, hash: string, search: string, d: HubData | undefined): string {
  if (pathname === '/hub') return 'home';
  if (pathname.startsWith('/hub/story')) return 'story';
  if (pathname.startsWith('/hub/architecture')) return 'architecture';
  if (pathname.startsWith('/hub/day')) return 'day';
  if (pathname.startsWith('/hub/lineage')) return 'lineage';
  if (pathname.startsWith('/hub/history')) return 'history';
  if (pathname.startsWith('/hub/table/')) {
    const t = d?.tables.find((x) => x.id === pathname.split('/')[3]);
    return t ? `layer-${t.layer}` : 'tables-all';
  }
  if (pathname.startsWith('/hub/tables')) {
    const l = new URLSearchParams(search).get('layer');
    return l && LAYER_BY_ID.has(l as Layer) ? `layer-${l}` : 'tables-all';
  }
  if (pathname.startsWith('/hub/job/')) return `job-${pathname.split('/')[3] ?? ''}`;
  if (pathname.startsWith('/hub/jobs')) return 'jobs-all';
  if (pathname.startsWith('/hub/adrs')) return hash.startsWith('#adr-') ? `adr-${decodeURIComponent(hash.slice(5))}` : 'adrs-all';
  return 'home';
}

const SEEN_KEY = 'atlas:hub:seen';
const readSeen = (): string[] => {
  try {
    const v = JSON.parse(localStorage.getItem(SEEN_KEY) ?? '[]') as unknown;
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
};

/** The hub pages this reader opened (paths, kept in this browser): the overview's "ההתקדמות שלך בפרויקט". */
export const seenHubPages = () => readSeen();

/**
 * The frame of every hub page (round 8): the hub menu as the second rail (no title; the title is in the top bar), an optional third
 * rail (the table list), an optional filter bar, and one white pane that scrolls on its own and holds the page's boxes. On a phone it
 * is the page with a row of links. `lead` is read by screen readers; the screen itself has no caption.
 */
export function HubPage({
  title,
  lead,
  children,
  wide = false,
  back,
  phoneTitle,
  filters,
  rail,
  bare,
}: {
  title: ReactNode;
  lead?: string;
  children: (data: HubData) => ReactNode;
  wide?: boolean;
  /** detail pages: where the phone back button goes */
  back?: string;
  /** plain-text title for the phone bar when `title` is not a string */
  phoneTitle?: string;
  /** a `FilterBar` on top of the pane (desktop) */
  filters?: ReactNode | ((data: HubData) => ReactNode);
  /** a third rail between the hub menu and the pane (desktop) */
  rail?: (data: HubData) => ReactNode;
  /** the pane brings its own scroll areas and no card surface */
  bare?: boolean;
  /** kept for the pages that passed it before round 8: every page is now boxes in a pane */
  dashboard?: boolean;
}) {
  const hub = useHub();
  const device = useDevice();
  const { pathname, hash, search } = useLocation();
  const navigate = useNavigate();
  const data = hub.status === 'ready' ? hub.data : undefined;
  const menu = useMemo(() => hubMenu(data), [data]);
  const barTitle = phoneTitle ?? (typeof title === 'string' ? title : '');
  useEffect(() => {
    const seen = readSeen();
    if (seen.includes(pathname)) return;
    try {
      localStorage.setItem(SEEN_KEY, JSON.stringify([...seen, pathname].slice(-200)));
    } catch {
      /* private window */
    }
  }, [pathname]);
  const body = (
    <>
      {hub.status === 'loading' && <SkeletonBlock lines={5} className="py-4" onRetry={() => window.location.reload()} />}
      {hub.status === 'error' && <EmptyState icon={<ExternalLink />} title="לא הצלחנו לטעון את נתוני הפרויקט" hint="רענן את הדף. אם זה חוזר, הנתונים נוצרים ב־python -m tools.course_ci.hub." />}
      {hub.status === 'ready' && <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-3">{children(hub.data)}</div>}
    </>
  );

  // from 1024px: the hub menu, then the pane; the pane scrolls on its own (round 8)
  if (device !== 'phone') {
    return (
      <Page kind="split" className="pb-6 lg:pb-0">
        <h1 className="sr-only">{barTitle || (typeof title === 'string' ? title : 'הפרויקט')}</h1>
        {lead && <p className="sr-only">{lead}</p>}
        <RailPane
          bare={bare}
          contentLabel="תוכן הפרויקט"
          filters={typeof filters === 'function' ? (data ? filters(data) : undefined) : filters}
          rail={data && rail ? rail(data) : undefined}
          menu={
            <InnerSideMenu
              id="hub"
              label="הפרויקט"
              width="16.5rem"
              items={menu.items}
              activeId={activeRow(pathname, hash, search, data)}
              onSelect={(id) => {
                const to = menu.href.get(id);
                if (to) navigate(to);
              }}
            />
          }
        >
          {body}
        </RailPane>
      </Page>
    );
  }
  return (
    <Page kind={wide ? 'split' : 'list'} className="gap-5">
      <PhoneNavBar title={barTitle} to={back ?? '/'} heading />
      <header className="grid gap-2">
        {lead && <p className="max-w-prose text-md text-t2 max-lg:hidden"><IsoNode>{lead}</IsoNode></p>}
      </header>
      <SubNav />
      {body}
    </Page>
  );
}

export function Section({ id, title, hint, icon, tone, children, className }: { id?: string; title: string; hint?: string; icon?: ReactNode; tone?: TileTone; children: ReactNode; className?: string }) {
  return (
    <Box title={title} icon={icon ?? <Layers />} tone={tone ?? 'navy'} className={className} bodyClassName="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3 p-4">
      <span id={id} className="sr-only" />
      {hint && <p className="m-0 max-w-prose text-sm text-t2"><IsoNode>{hint}</IsoNode></p>}
      {children}
    </Box>
  );
}

/**
 * A wide card body in two parts: the text on the start side (kept to a reading width) and its links, tables and tags in
 * a quiet side column, so a card does not leave half its width empty. One column on a phone; the order stays the same.
 */
export function MainAside({ children, aside, className }: { children: ReactNode; aside?: ReactNode; className?: string }) {
  return (
    <div className={cn('grid min-w-0 gap-x-8 gap-y-2 lg:grid-cols-[minmax(0,1fr)_var(--container-aside)]', className)}>
      <div className="grid min-w-0 content-start gap-2">{children}</div>
      {aside && <div className="grid min-w-0 content-start justify-items-start gap-2 lg:border-s lg:border-bd lg:ps-5">{aside}</div>}
    </div>
  );
}

/** A link to a file in the repository, opened on GitHub. */
export function CodeLink({ to, label }: { to: Pick<CodeRef, 'path'> & { line?: number; symbol?: string }; label?: string }) {
  const text = label ?? ('symbol' in to && to.symbol ? codeLabel(to as CodeRef) : to.path.split('/').slice(-1)[0] ?? to.path);
  return (
    <a href={codeUrl(to)} target="_blank" rel="noreferrer" className="inline-flex min-w-0 max-w-full items-center gap-1 text-pri-ink">
      {label && /[\u0590-\u05ff]/.test(label) ? <span className="text-sm"><IsoNode>{label}</IsoNode></span> : <Ltr mono className="text-sm [overflow-wrap:anywhere]">{text.split(/(?<=[/_])/).flatMap((part, i) => (i === 0 ? [part] : [<wbr key={i} />, part]))}</Ltr>}
      <ExternalLink aria-hidden="true" className="size-3.5 shrink-0" />
      <span className="sr-only">(נפתח ב־GitHub)</span>
    </a>
  );
}

const LAYER_TONE: Record<Layer, 'neutral' | 'warn' | 'ok'> = { bronze: 'neutral', silver: 'neutral', gold: 'warn', serving: 'ok' };

export function LayerBadge({ layer }: { layer: Layer }) {
  return <Badge tone={LAYER_TONE[layer]}><Ltr>{LAYER_BY_ID.get(layer)?.label ?? layer}</Ltr></Badge>;
}

/** "silver.dim_agent" as a link to its page; an unknown key is shown as plain text. */
export function TableChipLink({ k, byKey, className }: { k: string; byKey: Map<string, TableCard>; className?: string }) {
  const t = byKey.get(k);
  const body = <Ltr mono className="break-all text-sm">{k}</Ltr>;
  if (!t) return <span className={className}>{body}</span>;
  return (
    <AppLink to={tableHref(t.id)} className={cn('inline-flex max-w-full items-center rounded-full border border-bd bg-s1 px-2.5 py-0.5 text-t1 no-underline hover:bg-s2', className)}>
      {body}
    </AppLink>
  );
}
export { Box };

const LAYER_MARK: Record<Layer, { icon: ReactNode; tone: 'orange' | 'gray' | 'yellow' | 'blue' }> = {
  bronze: { icon: <Layers />, tone: 'orange' },
  silver: { icon: <Layers />, tone: 'gray' },
  gold: { icon: <Star />, tone: 'yellow' },
  serving: { icon: <BarChart3 />, tone: 'blue' },
};
export const layerMark = (l: Layer) => LAYER_MARK[l];

/** The third rail of the table pages (round 8): every table as a piano row, with a search box on top. */
export function TablesRail({ d, activeId, onSelect }: { d: HubData; activeId?: string | undefined; onSelect: (id: string) => void }) {
  const items: RailItem[] = d.tables.map((t) => {
    const m = LAYER_MARK[t.layer];
    return {
      id: t.id,
      label: t.key,
      sub: LAYER_BY_ID.get(t.layer)?.label ?? t.layer,
      icon: m.icon,
      tone: m.tone === 'gray' ? 'indigo' : m.tone,
    };
  });
  return <ListRail id="hub-tables" label="רשימת הטבלאות" searchable width="16rem" items={items} {...(activeId ? { activeId } : {})} onSelect={onSelect} />;
}
