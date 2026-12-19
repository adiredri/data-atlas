import type { ReactNode } from 'react';
import { useLocation } from 'react-router';
import { Network } from 'lucide-react';
import { EmptyState, IsoNode, Page, PhoneNavBar, ScrollTabs, SkeletonBlock, cn } from '@/ui';
import { useOrg, type Loaded } from './data';
import type { OrgData } from './types';

const NAV = [
  { to: '/org', label: 'תרשים הארגון' },
  { to: '/org/journey', label: 'מסע של בקשה' },
  { to: '/org/meetings', label: 'פגישות' },
  { to: '/org/documents', label: 'מסמכים' },
  { to: '/org/templates', label: 'תבניות' },
  { to: '/org/english', label: 'אנגלית עסקית' },
];

/** The row of links between the parts of the org world. It scrolls sideways, with a fade, when it does not fit. */
export function SubNav() {
  const { pathname } = useLocation();
  const here = (to: string) => (to === '/org' ? pathname === '/org' || pathname.startsWith('/org/role/') : pathname === to || pathname.startsWith(`${to}/`) || (to === '/org/meetings' && pathname.startsWith('/org/meeting/')) || (to === '/org/documents' && pathname.startsWith('/org/document/')));
  return <ScrollTabs items={NAV} label="חלקי עולם הארגון" isActive={here} />;
}

/** Title, one-line lead and sub-navigation, then the page. `children` runs once the org data has arrived. */
export function OrgPage({ title, lead, children, wide = false, back }: { title: ReactNode; lead?: string; children: (data: OrgData) => ReactNode; wide?: boolean; /** detail pages: where the phone back button goes */ back?: string }) {
  const org = useOrg();
  return (
    <Frame title={title} lead={lead} state={org} wide={wide} {...(back ? { back } : {})}>
      {children}
    </Frame>
  );
}

/** The same frame for pages whose data is not the org area (templates, English). */
export function Frame<T>({ title, lead, state, children, wide = false, back }: { title: ReactNode; lead?: string; state: Loaded<T>; children: (data: T) => ReactNode; wide?: boolean; back?: string }) {
  const barTitle = typeof title === 'string' ? title : '';
  return (
    <Page kind={wide ? 'split' : 'list'} className="gap-5">
      <PhoneNavBar title={barTitle} to={back ?? '/'} heading />
      <header className="grid gap-2">
        <h1 className="text-2xl font-semibold leading-tight max-lg:hidden lg:sr-only [text-wrap:balance]">{typeof title === 'string' ? <IsoNode>{title}</IsoNode> : title}</h1>
        {lead && <p className="max-w-prose text-md text-t2 max-lg:hidden lg:sr-only"><IsoNode>{lead}</IsoNode></p>}
      </header>
      <SubNav />
      {state.status === 'loading' && <SkeletonBlock lines={5} className="py-4" onRetry={() => window.location.reload()} />}
      {state.status === 'error' && <EmptyState icon={<Network />} title="לא הצלחנו לטעון את התוכן" hint="רענן את הדף. התוכן נבנה בפקודה python -m tools.course_ci build." />}
      {state.status === 'ready' && <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-6">{children(state.data)}</div>}
    </Page>
  );
}

/** A rounded link chip with a visible border: related documents, roles, meetings. One look for every list of links in the org area. */
export const LINK_PILL = 'inline-flex min-h-ctl-sm items-center rounded-full border border-bd bg-s1 px-3 text-sm text-t1 no-underline hover:bg-s2';
/** The same pill in navy tint, for the link that leaves the page for a related meeting, document, template or file. */
export const LINK_PILL_BRAND = 'inline-flex min-h-ctl-sm items-center gap-1.5 rounded-full border border-transparent bg-pri-s px-3 text-sm font-semibold text-pri-ink no-underline hover:bg-pri-m';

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

export function NotFound({ what }: { what: string }) {
  return <EmptyState icon={<Network />} title={`לא מצאנו ${what}`} hint="ייתכן שהקישור ישן. חזרו לתרשים הארגון." />;
}
