import type { ReactNode } from 'react';
import { useLocation } from 'react-router';
import { ExternalLink } from 'lucide-react';
import { AppLink, Badge, EmptyState, IsoNode, Ltr, Page, PhoneNavBar, ScrollTabs, SkeletonBlock, cn } from '@/ui';
import { useHub } from './data';
import { LAYER_BY_ID, codeLabel, codeUrl, tableHref } from './lib';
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

/** The row of links between the parts of the hub. It scrolls sideways, with a fade, when it does not fit. */
export function SubNav() {
  const { pathname } = useLocation();
  const here = (to: string) => (to === '/hub' ? pathname === '/hub' : pathname === to || pathname.startsWith(`${to}/`) || (to === '/hub/tables' && pathname.startsWith('/hub/table/')) || (to === '/hub/jobs' && pathname.startsWith('/hub/job/')));
  return <ScrollTabs items={NAV} label="חלקי הפרויקט" isActive={here} />;
}

/** Title, one-line lead and sub-navigation, then the page once the data has arrived. */
export function HubPage({ title, lead, children, wide = false, back, phoneTitle }: { title: ReactNode; lead?: string; children: (data: HubData) => ReactNode; wide?: boolean; /** detail pages: where the phone back button goes */ back?: string; /** plain-text title for the phone bar when `title` is not a string */ phoneTitle?: string }) {
  const hub = useHub();
  const barTitle = phoneTitle ?? (typeof title === 'string' ? title : '');
  return (
    <Page kind={wide ? 'split' : 'list'} className="gap-5">
      <PhoneNavBar title={barTitle} to={back ?? '/'} heading />
      <header className="grid gap-2">
        <h1 className="hidden text-2xl font-semibold leading-tight lg:block lg:text-3xl [text-wrap:balance]">{typeof title === 'string' ? <IsoNode>{title}</IsoNode> : title}</h1>
        {lead && <p className="max-w-prose text-md text-t2 max-lg:hidden"><IsoNode>{lead}</IsoNode></p>}
      </header>
      <SubNav />
      {hub.status === 'loading' && <SkeletonBlock lines={5} className="py-4" onRetry={() => window.location.reload()} />}
      {hub.status === 'error' && <EmptyState icon={<ExternalLink />} title="לא הצלחנו לטעון את נתוני הפרויקט" hint="רענן את הדף. אם זה חוזר, הנתונים נוצרים ב־python -m tools.course_ci.hub." />}
      {hub.status === 'ready' && <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-6">{children(hub.data)}</div>}
    </Page>
  );
}

export function Section({ id, title, hint, children, className }: { id?: string; title: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <section aria-labelledby={id} className={cn('grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3', className)}>
      <div className="grid gap-0.5">
        <h2 id={id} className="text-lg font-semibold"><IsoNode>{title}</IsoNode></h2>
        {hint && <p className="max-w-prose text-sm text-t2"><IsoNode>{hint}</IsoNode></p>}
      </div>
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
    <AppLink to={tableHref(t.id)} className={cn('inline-flex max-w-full items-center rounded-full border border-bd bg-s1 px-2.5 py-0.5 text-t1 no-underline hover:bg-s2', className)}>
      {body}
    </AppLink>
  );
}
