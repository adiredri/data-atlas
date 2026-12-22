import type { ReactNode } from 'react';
import { useLocation } from 'react-router';
import { CalendarDays, ChartNoAxesColumn, ChevronDown, Pencil, RefreshCw, Target } from 'lucide-react';
import { Menu, PhoneNavBar, useDevice, usePhone } from '@/ui';
import { TopTabs, type TopTabItem } from '@/ui/TopTabs';
import { Page } from '@/ui/Page';
import { RailPane } from '@/ui/ListRail';
import { AreaPage, PROGRESS_NAV } from './Frame';
import { RANGES, rangeLabel, useRange } from './lib/range';

/*
  The frame of the progress pages (round 8, T6). From 1024px: no side rails, a bar of tabs on top (with the range menu where a
  page has one) and one white pane that scrolls on its own. A phone keeps the title and the row of links of `AreaPage`.
*/

const TABS: TopTabItem[] = [
  { id: 'overview', to: '/progress', label: 'סקירה', icon: <ChartNoAxesColumn /> },
  { id: 'review', to: '/progress/review', label: 'חזרה יומית', icon: <RefreshCw /> },
  { id: 'weak', to: '/progress/weak', label: 'נקודות חולשה', icon: <Target /> },
  { id: 'journal', to: '/progress/journal', label: 'יומן למידה', icon: <CalendarDays /> },
  { id: 'notes', to: '/progress/notes', label: 'הערות שלי', icon: <Pencil /> },
];

const HINTS = ['המספרים והשבוע', 'כרטיסיות שמחכות', 'מה כדאי לחזק', 'מה למדתי בכל יום', 'כל ההערות מהשיעורים'];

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

/** The tab bar: the pages of the area as tabs (the shared `TopTabs`), the range at the end. */
export function ProgressTabs({ range = false }: { range?: boolean }) {
  const { pathname } = useLocation();
  const value = TABS.find((t) => pathname === t.to || (t.to !== '/progress' && pathname.startsWith(`${t.to}/`)))?.id ?? 'overview';
  return <TopTabs items={TABS} value={value} label="דפי ההתקדמות" sticky={false} end={range ? <RangeMenu /> : undefined} />;
}

export function ProgressFrame({ title, lead, range = false, children }: { title: string; lead?: string; /** the page uses the range of weeks, so its menu shows */ range?: boolean; children: ReactNode }) {
  const device = useDevice();
  const phone = usePhone();
  const { pathname } = useLocation();
  if (device === 'phone')
    return (
      <AreaPage
        title={title}
        {...(lead ? { lead } : {})}
        nav={PROGRESS_NAV}
        navLabel="דפי ההתקדמות"
        {...(phone ? { phoneBar: <PhoneNavBar title={title} heading to="/more" sections={PROGRESS_NAV.map((n, i) => ({ ...n, icon: TABS[i]!.icon, hint: HINTS[i], current: i === 0 ? pathname === n.to : pathname.startsWith(n.to) }))} /> } : {})}
      >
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
