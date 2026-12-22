import { useRef, type ReactNode } from 'react';
import { useLocation } from 'react-router';
import { AppLink, IsoNode, Page, PhoneNavBar, ScrollTabs, cn } from '@/ui';
import { useDevice } from '@/ui/device';
import { InnerSideMenu } from '@/ui/InnerSideMenu';
import { WindowPane } from '@/ui/Panel';

export interface NavLinkDef {
  to: string;
  label: string;
}

/** The row of links between the pages of one area. It scrolls sideways, with a fade, when it does not fit. */
export function SubNav({ items, label }: { items: NavLinkDef[]; label: string }) {
  const { pathname } = useLocation();
  const here = (to: string, i: number) => (i === 0 ? pathname === to : pathname === to || pathname.startsWith(`${to}/`));
  return <ScrollTabs items={items} label={label} isActive={here} />;
}

export const PROGRESS_NAV: NavLinkDef[] = [
  { to: '/progress', label: 'סקירה' },
  { to: '/progress/review', label: 'חזרה יומית' },
  { to: '/progress/weak', label: 'נקודות חולשה' },
  { to: '/progress/journal', label: 'יומן למידה' },
  { to: '/progress/notes', label: 'הערות שלי' },
];
export const INTERVIEW_NAV: NavLinkDef[] = [
  { to: '/interview', label: 'סקירה' },
  { to: '/interview/bank', label: 'בנק שאלות' },
  { to: '/interview/mock', label: 'ראיון מדומה' },
  { to: '/interview/stories', label: 'הפרויקט כסיפור' },
];

/** The pages of one area as rows at the top of an inner side menu; the row of the page you are on is current. */
function NavRows({ items }: { items: NavLinkDef[] }) {
  const { pathname } = useLocation();
  return (
    <ul className="m-0 grid list-none gap-0.5 p-0">
      {items.map((it, i) => {
        const on = i === 0 ? pathname === it.to : pathname === it.to || pathname.startsWith(`${it.to}/`);
        return (
          <li key={it.to}>
            <AppLink
              to={it.to}
              aria-current={on ? 'page' : undefined}
              className={cn('motion-state flex min-h-ctl items-center rounded-md px-2.5 text-sm no-underline transition-colors', on ? 'bg-pri-s font-semibold text-pri-ink sel-mark' : 'text-t1 hover:bg-fill-2')}
            >
              {it.label}
            </AppLink>
          </li>
        );
      })}
    </ul>
  );
}

export function AreaPage({ title, lead, nav, navLabel, children, phoneBar, narrow = false, windowed = false, sections, filters }: { title: string; lead?: string; nav: NavLinkDef[]; navLabel: string; children: ReactNode; /** a PhoneNavBar or LargeTitle for phones; the page's own title then shows from the `lg` breakpoint only */ phoneBar?: ReactNode; /** a list of rows (friends, chats): keeps the content in a 720px column instead of stretching it across the page */ narrow?: boolean; /** from 1024px (round 4): no title block, the pages and the page's sections (and filters) in an inner side menu, one content container that scrolls on its own */ windowed?: boolean; /** the sections of this page for the side menu (each `Section` with that id follows the scroll) */ sections?: Array<{ id: string; label: string }>; filters?: ReactNode }) {
  const device = useDevice();
  const pane = useRef<HTMLDivElement>(null);
  if (windowed && device !== 'phone') {
    return (
      <Page kind="split" className="lg:pb-0">
        <h1 className="sr-only">{title}</h1>
        <WindowPane
          bare
          contentRef={pane}
          contentLabel={title}
          contentClassName="cq [scrollbar-gutter:stable] ps-1"
          menu={
            <InnerSideMenu
              id={`area-${navLabel}`}
              label={navLabel}
              width="16rem"
              {...(sections?.length ? { items: sections } : {})}
              scrollRoot={pane}
              filters={
                <>
                  <NavRows items={nav} />
                  {filters}
                </>
              }
            />
          }
        >
          <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-6 pb-6">{children}</div>
        </WindowPane>
      </Page>
    );
  }
  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-5 phone:gap-3">
      {phoneBar ?? <PhoneNavBar title={title} heading to="/me" backLabel="חזרה לחשבון" />}
      <header className={cn('gap-2', phoneBar ? 'grid phone:hidden' : 'hidden lg:grid')}>
        <h1 className={cn('text-2xl font-semibold leading-tight lg:text-3xl [text-wrap:balance]', phoneBar && 'hidden lg:block')}>
          <IsoNode>{title}</IsoNode>
        </h1>
        {lead && (
          <p className="max-w-[90ch] text-md text-t2 max-lg:hidden">
            <IsoNode>{lead}</IsoNode>
          </p>
        )}
      </header>
      <SubNav items={nav} label={navLabel} />
      <div className={cn('grid min-w-0 grid-cols-[minmax(0,1fr)] gap-6', narrow ? 'max-w-read' : 'max-w-page')}>{children}</div>
    </div>
  );
}

export function Section({ id, title, hint, children, className }: { id: string; title: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <section aria-labelledby={id} data-spy={id} className={cn('grid min-w-0 scroll-mt-2 grid-cols-[minmax(0,1fr)] gap-3', className)}>
      <div className="grid gap-0.5">
        <h2 id={id} className="text-lg font-semibold">
          <IsoNode>{title}</IsoNode>
        </h2>
        {hint && (
          <p className="max-w-[90ch] text-sm text-t2">
            <IsoNode>{hint}</IsoNode>
          </p>
        )}
      </div>
      {children}
    </section>
  );
}

/** A plain bordered panel. */
export function Panel({ children, className, role }: { children: ReactNode; className?: string; role?: 'status' | 'note' }) {
  return <div role={role} className={cn('grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3 rounded-xl border border-bd bg-s1 p-4 shadow-1 lg:p-5', className)}>{children}</div>;
}
