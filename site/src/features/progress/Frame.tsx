import type { ReactNode } from 'react';
import { useLocation } from 'react-router';
import { IsoNode, PhoneNavBar, ScrollTabs, cn } from '@/ui';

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
  { to: '/progress/review', label: 'חזרות' },
  { to: '/progress/weak', label: 'נקודות חולשה' },
  { to: '/progress/journal', label: 'יומן טעויות' },
  { to: '/progress/notes', label: 'סימניות והערות' },
];
export const INTERVIEW_NAV: NavLinkDef[] = [
  { to: '/interview', label: 'סקירה' },
  { to: '/interview/bank', label: 'בנק שאלות' },
  { to: '/interview/mock', label: 'ראיון מדומה' },
  { to: '/interview/stories', label: 'הפרויקט כסיפור' },
];

export function AreaPage({ title, lead, nav, navLabel, children, phoneBar, narrow = false }: { title: string; lead?: string; nav: NavLinkDef[]; navLabel: string; children: ReactNode; /** a PhoneNavBar or LargeTitle for phones; the page's own title then shows from the `lg` breakpoint only */ phoneBar?: ReactNode; /** a list of rows (friends, chats): keeps the content in a 720px column instead of stretching it across the page */ narrow?: boolean }) {
  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-5">
      {phoneBar ?? <PhoneNavBar title={title} heading to="/me" backLabel="חזרה לחשבון" />}
      <header className={cn('gap-2', phoneBar ? 'grid' : 'hidden lg:grid')}>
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
    <section aria-labelledby={id} className={cn('grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3', className)}>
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
  return <div role={role} className={cn('grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3 rounded-xl bg-s1 p-4 shadow-1 lg:p-5', className)}>{children}</div>;
}
