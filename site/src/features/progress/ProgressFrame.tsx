import type { ReactNode } from 'react';
import { useLocation } from 'react-router';
import { CalendarDays, ChartNoAxesColumn, ChevronDown, Pencil, RefreshCw, Target } from 'lucide-react';
import { AppLink, Menu, cn, useDevice } from '@/ui';
import { Page } from '@/ui/Page';
import { RailPane } from '@/ui/ListRail';
import { AreaPage, PROGRESS_NAV } from './Frame';
import { RANGES, rangeLabel, useRange } from './lib/range';

/*
  The frame of the progress pages (round 8, T6). From 1024px: no side rails, a bar of tabs on top (with the range menu where a
  page has one) and one white pane that scrolls on its own. A phone keeps the title and the row of links of `AreaPage`.
*/

const TABS = [
  { to: '/progress', label: 'סקירה', icon: <ChartNoAxesColumn /> },
  { to: '/progress/review', label: 'חזרה יומית', icon: <RefreshCw /> },
  { to: '/progress/weak', label: 'נקודות חולשה', icon: <Target /> },
  { to: '/progress/journal', label: 'יומן למידה', icon: <CalendarDays /> },
  { to: '/progress/notes', label: 'הערות שלי', icon: <Pencil /> },
];

function RangeMenu() {
  const [range, setRange] = useRange();
  return (
    <Menu
      label="טווח זמן"
      align="end"
      entries={RANGES.map((r) => ({ type: 'item' as const, label: rangeLabel(r), checked: r === range, onSelect: () => setRange(r) }))}
      trigger={
        <button
          type="button"
          aria-label={`טווח זמן: ${rangeLabel(range)}`}
          className="motion-state inline-flex h-8 items-center gap-1.5 rounded-md border border-bd bg-s1 px-2.5 text-sm font-semibold text-t1 transition-colors hover:bg-fill-2"
        >
          {rangeLabel(range)}
          <ChevronDown aria-hidden="true" className="size-4 text-t2" />
        </button>
      }
    />
  );
}

/** The tab bar: the pages of the area as tabs, the range at the end. */
export function ProgressTabs({ range = false }: { range?: boolean }) {
  const { pathname } = useLocation();
  return (
    <nav aria-label="דפי ההתקדמות" className="flex min-w-0 flex-wrap items-center gap-1 rounded-lg border border-bd bg-s1 p-1.5 shadow-1">
      <ul className="m-0 flex min-w-0 flex-1 list-none flex-wrap gap-1 p-0">
        {TABS.map((t) => {
          const on = pathname === t.to || (t.to !== '/progress' && pathname.startsWith(`${t.to}/`));
          return (
            <li key={t.to}>
              <AppLink
                to={t.to}
                aria-current={on ? 'page' : undefined}
                className={cn(
                  'motion-state inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-sm no-underline transition-colors [&_svg]:size-4',
                  on ? 'bg-pri-s font-semibold text-pri-ink ring-2 ring-inset ring-pri' : 'text-t1 hover:bg-fill-2',
                )}
              >
                <span aria-hidden="true" className={on ? 'text-pri-ink' : 'text-t2'}>
                  {t.icon}
                </span>
                {t.label}
              </AppLink>
            </li>
          );
        })}
      </ul>
      {range && <RangeMenu />}
    </nav>
  );
}

export function ProgressFrame({ title, lead, range = false, children }: { title: string; lead?: string; /** the page uses the range of weeks, so its menu shows */ range?: boolean; children: ReactNode }) {
  const device = useDevice();
  if (device === 'phone')
    return (
      <AreaPage title={title} {...(lead ? { lead } : {})} nav={PROGRESS_NAV} navLabel="דפי ההתקדמות">
        {children}
      </AreaPage>
    );
  return (
    <Page kind="split" className="lg:pb-0">
      <h1 className="sr-only">{title}</h1>
      <RailPane className="lg:grid-cols-[minmax(0,1fr)]" filters={<ProgressTabs range={range} />} contentLabel={title} contentClassName="cq [scrollbar-gutter:stable]">
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-4">{children}</div>
      </RailPane>
    </Page>
  );
}
