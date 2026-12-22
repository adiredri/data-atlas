import type { ReactNode } from 'react';
import { Missing } from '@/app/pages/Placeholders';
import { useLocation } from 'react-router';
import { Network } from 'lucide-react';
import { EmptyState, IsoNode, Page, PhoneNavBar, ScrollTabs, SkeletonBlock, cn, usePhone } from '@/ui';
import { orgSections } from './phoneSections';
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
  const phone = usePhone();
  const here = (to: string) => (to === '/org' ? pathname === '/org' || (!phone && pathname.startsWith('/org/role/')) : to === '/org/roles' ? pathname === to || pathname.startsWith('/org/role/') : pathname === to || pathname.startsWith(`${to}/`) || (to === '/org/meetings' && pathname.startsWith('/org/meeting/')) || (to === '/org/documents' && pathname.startsWith('/org/document/')));
  const items = phone ? orgSections(pathname).map(({ to, label }) => ({ to, label: label === 'תרשים הארגון' ? 'תרשים' : label })) : NAV;
  return <ScrollTabs items={items} label="חלקי עולם הארגון" isActive={here} />;
}

/** Title, one-line lead and sub-navigation, then the page. `children` runs once the org data has arrived. */
export function OrgPage({ title, lead, children, wide = false, back, barTitle, end }: { title: ReactNode; lead?: string; children: (data: OrgData) => ReactNode; wide?: boolean; /** detail pages: where the phone back button goes */ back?: string; barTitle?: string; end?: ReactNode }) {
  const org = useOrg();
  return (
    <Frame title={title} lead={lead} state={org} wide={wide} end={end} {...(back ? { back } : {})} {...(barTitle ? { barTitle } : {})}>
      {children}
    </Frame>
  );
}

/** The same frame for pages whose data is not the org area (templates, English). */
export function Frame<T>({ title, lead, state, children, wide = false, back, barTitle: short, end }: { title: ReactNode; lead?: string; state: Loaded<T>; children: (data: T) => ReactNode; wide?: boolean; back?: string; /** a phone: a shorter title for the bar */ barTitle?: string; end?: ReactNode }) {
  const phone = usePhone();
  const { pathname } = useLocation();
  const barTitle = (phone && short) || (typeof title === 'string' ? title : '');
  return (
    <Page kind={wide ? 'split' : 'list'} className="gap-5 phone:gap-3">
      <PhoneNavBar title={barTitle} to={back ?? (phone ? '/more' : '/')} heading {...(phone ? { sections: orgSections(pathname), end } : {})} />
      <header className="grid gap-2 phone:hidden">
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
export const LINK_PILL = 'inline-flex min-h-ctl-sm phone:min-h-10 items-center rounded-md border border-bd bg-s1 px-3 text-sm text-t1 no-underline hover:bg-s2';
/** The same pill in navy tint, for the link that leaves the page for a related meeting, document, template or file. */
export const LINK_PILL_BRAND = 'inline-flex min-h-ctl-sm phone:min-h-10 items-center gap-1.5 rounded-md border border-transparent bg-pri-s px-3 text-sm font-semibold text-pri-ink no-underline hover:bg-pri-m';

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

const MISSING = {
  role: { what: 'את התפקיד', to: '/org/roles', back: 'לרשימת התפקידים' },
  meeting: { what: 'את הישיבה', to: '/org/meetings', back: 'לרשימת הישיבות' },
  document: { what: 'את המסמך', to: '/org/documents', back: 'לרשימת המסמכים' },
};

export function NotFound({ kind }: { kind: keyof typeof MISSING }) {
  return <Missing {...MISSING[kind]} />;
}
