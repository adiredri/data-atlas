import { useMemo, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { BookOpen, Clock, Database, ExternalLink, GitBranch, History, LayoutDashboard, ListChecks, Network, Route } from 'lucide-react';
import { AppLink, Badge, EmptyState, IsoNode, Ltr, Page, PhoneNavBar, ScrollTabs, SkeletonBlock, cn, useDevice } from '@/ui';
import { InnerSideMenu, type SideItem } from '@/ui/InnerSideMenu';
import { SectionHead } from '@/ui/IconCard';
import { Panel, WindowPane } from '@/ui/Panel';
import { useHub } from './data';
import { LAYERS, LAYER_BY_ID, codeLabel, codeUrl, tableHref } from './lib';
import type { CodeRef, HubData, Layer, TableCard } from './types';

const NAV = [
  { to: '/hub', label: 'סקירה' },
  { to: '/hub/story', label: 'מסלול של שקל עמלה' },
  { to: '/hub/architecture', label: 'ארכיטקטורה' },
  { to: '/hub/day', label: 'יום בחיי הצינור' },
  { to: '/hub/tables', label: 'טבלאות' },
  { to: '/hub/lineage', label: 'שושלת' },
  { to: '/hub/jobs', label: 'משימות' },
  { to: '/hub/adrs', label: 'החלטות' },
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
    add({ id: 'story', label: 'מסלול של שקל עמלה', icon: <Route /> }, '/hub/story'),
    add({ id: 'architecture', label: 'ארכיטקטורה', icon: <Network /> }, '/hub/architecture'),
    add({ id: 'day', label: 'יום בחיי הצינור', icon: <Clock /> }, '/hub/day'),
    {
      id: 'tables',
      label: 'טבלאות',
      icon: <Database />,
      ...(d ? { badge: d.tables.length } : {}),
      children: kids('tables', 'כל הטבלאות', '/hub/tables', LAYERS.map((l) => ({ id: `layer-${l.id}`, label: l.label, to: `/hub/tables?layer=${l.id}`, badge: LAYER_COUNT(d, l.id) }))),
    },
    add({ id: 'lineage', label: 'שושלת הנתונים', icon: <GitBranch /> }, '/hub/lineage'),
    {
      id: 'jobs',
      label: 'משימות',
      icon: <ListChecks />,
      ...(d ? { badge: d.jobs.length } : {}),
      children: kids('jobs', 'כל המשימות', '/hub/jobs', (d?.jobs ?? []).map((j) => ({ id: `job-${j.id}`, label: j.name, to: `/hub/job/${j.id}` }))),
    },
    {
      id: 'adrs',
      label: 'החלטות',
      icon: <BookOpen />,
      ...(d ? { badge: d.adrs.length } : {}),
      children: kids('adrs', 'כל ההחלטות', '/hub/adrs', (d?.adrs ?? []).map((a) => ({ id: `adr-${a.key}`, label: `${a.id} · ${a.title}`, to: `/hub/adrs#adr-${a.key}` }))),
    },
    add({ id: 'history', label: 'היסטוריה', icon: <History /> }, '/hub/history'),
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

/** Title, one-line lead and sub-navigation, then the page once the data has arrived. */
export function HubPage({ title, lead, children, wide = false, back, phoneTitle, dashboard = false, filters }: { title: ReactNode; lead?: string; children: (data: HubData) => ReactNode; wide?: boolean; /** detail pages: where the phone back button goes */ back?: string; /** plain-text title for the phone bar when `title` is not a string */ phoneTitle?: string; /** the content brings its own cards (the hub home), so it is not wrapped in one */ dashboard?: boolean; /** a `FilterBar` on top of the content (round 7, G2) */ filters?: ReactNode }) {
  const hub = useHub();
  const device = useDevice();
  const { pathname, hash, search } = useLocation();
  const navigate = useNavigate();
  const data = hub.status === 'ready' ? hub.data : undefined;
  const menu = useMemo(() => hubMenu(data), [data]);
  const barTitle = phoneTitle ?? (typeof title === 'string' ? title : '');
  const body = (
    <>
      {hub.status === 'loading' && <SkeletonBlock lines={5} className="py-4" onRetry={() => window.location.reload()} />}
      {hub.status === 'error' && <EmptyState icon={<ExternalLink />} title="לא הצלחנו לטעון את נתוני הפרויקט" hint="רענן את הדף. אם זה חוזר, הנתונים נוצרים ב־python -m tools.course_ci.hub." />}
      {hub.status === 'ready' && <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-6">{children(hub.data)}</div>}
    </>
  );

  // from 1024px: the menu of the hub on the start side, the page in a container beside it; both scroll on their own (round 4, W4)
  if (device !== 'phone') {
    return (
      <Page kind="split" className="pb-6 lg:pb-0">
        <h1 className="sr-only">{barTitle || (typeof title === 'string' ? title : 'הפרויקט')}</h1>
        <WindowPane
          bare
          contentLabel="תוכן הפרויקט"
          contentClassName="pe-1"
          {...(filters ? { filters } : {})}
          menu={
            <InnerSideMenu
              id="hub"
              label="חלקי הפרויקט"
              width="18rem"
              items={menu.items}
              activeId={activeRow(pathname, hash, search, data)}
              onSelect={(id) => {
                const to = menu.href.get(id);
                if (to) navigate(to);
              }}
            />
          }
        >
          {dashboard ? body : (
            <Panel title={typeof title === 'string' ? title : (phoneTitle ?? 'הפרויקט')} info={lead} infoLabel="על המסך הזה" bodyClassName="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-6 p-5">
              {body}
            </Panel>
          )}
        </WindowPane>
      </Page>
    );
  }
  return (
    <Page kind={wide ? 'split' : 'list'} className="gap-5">
      <PhoneNavBar title={barTitle} to={back ?? '/'} heading />
      <header className="grid gap-2">
        <h1 className="hidden text-2xl font-semibold leading-tight lg:block lg:text-3xl [text-wrap:balance]">{typeof title === 'string' ? <IsoNode>{title}</IsoNode> : title}</h1>
        {lead && <p className="max-w-prose text-md text-t2 max-lg:hidden"><IsoNode>{lead}</IsoNode></p>}
      </header>
      <SubNav />
      {body}
    </Page>
  );
}

export function Section({ id, title, hint, children, className }: { id?: string; title: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <section aria-labelledby={id} className={cn('grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3 rounded-lg border border-bd bg-s1 p-4 shadow-1', className)}>
      <SectionHead as="h2" id={id} title={<IsoNode>{title}</IsoNode>} />
      {hint && <p className="m-0 text-sm text-t2 [text-wrap:pretty]"><IsoNode>{hint}</IsoNode></p>}
      {children}
    </section>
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
    <AppLink to={tableHref(t.id)} className={cn('inline-flex max-w-full items-center rounded-sm border border-bd bg-s1 px-2 py-0.5 text-t1 no-underline hover:bg-s2', className)}>
      {body}
    </AppLink>
  );
}
