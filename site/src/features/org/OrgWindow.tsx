import type { ReactNode, Ref, RefObject } from 'react';
import { ClipboardCheck, BarChart3, Briefcase, CalendarRange, ClipboardList, Code2, Database, FileText, Handshake, Landmark, Languages, Lightbulb, ListChecks, MessagesSquare, Network, PencilRuler, Presentation, RotateCcw, Rocket, Route, Scale, SearchCheck, Server, Star, Sunrise, UserRound, UserSearch, Workflow, CircleDollarSign, KanbanSquare } from 'lucide-react';
import { EmptyState, IsoNode, Page, SkeletonBlock, cn, type NavTone } from '@/ui';
import { Panel } from '@/ui/Panel';
import { InnerSideMenu, type SideItem } from '@/ui/InnerSideMenu';
import { EntryHeader as SharedEntryHeader } from '@/ui/EntryHeader';
import { RailPane } from '@/ui/ListRail';
import { useBarTitle, type BarCrumb } from '@/app/barTitle';
import type { Loaded } from './data';

/** The eight parts of the org world, as the rows of the second menu (round 8, T5). English has its four parts as children. */
export type OrgSection = 'chart' | 'roles' | 'meetings' | 'documents' | 'templates' | 'journey' | 'jobs' | 'english';

export const ENGLISH_PARTS = [
  { id: 'en-pron', label: 'הגייה' },
  { id: 'en-friends', label: 'חברים מטעים' },
  { id: 'en-scen', label: 'תרגול שיחה' },
] as const;

/** `onEnglish`: on the English page the children scroll to their section; elsewhere they are links into it. */
function orgItems(onEnglish: boolean): SideItem[] {
  return [
    { id: 'chart', to: '/org', label: 'מבנה ארגוני', icon: <Network />, tone: 'purple' },
    { id: 'roles', to: '/org/roles', label: 'תפקידים', icon: <UserRound />, tone: 'blue' },
    { id: 'meetings', to: '/org/meetings', label: 'ישיבות', icon: <CalendarRange />, tone: 'green' },
    { id: 'documents', to: '/org/documents', label: 'מסמכים', icon: <FileText />, tone: 'navy' },
    { id: 'templates', to: '/org/templates', label: 'תבניות', icon: <ClipboardList />, tone: 'orange' },
    { id: 'journey', to: '/org/journey', label: 'מסע של בקשה', icon: <Route />, tone: 'teal' },
    { id: 'jobs', to: '/path/m17', label: 'קריירה ומשרות', icon: <Briefcase />, tone: 'indigo' },
    {
      id: 'english',
      label: 'אנגלית עסקית',
      icon: <Languages />,
      tone: 'pink',
      children: ENGLISH_PARTS.map((p) => ({ id: p.id, label: p.label, ...(onEnglish ? {} : { to: `/org/english#${p.id}` }) })),
    },
    { id: 'en-level', label: 'מבחן רמה', icon: <ClipboardCheck />, tone: 'blue', ...(onEnglish ? {} : { to: '/org/english#en-level' }) },
  ];
}

/** One look per division, shared by the department bar, the role list and the role pages: an icon and a colour. */
export const DIVISION_UI: Record<string, { icon: ReactNode; tone: NavTone }> = {
  exec: { icon: <Star />, tone: 'yellow' },
  product: { icon: <Lightbulb />, tone: 'orange' },
  rnd: { icon: <Code2 />, tone: 'indigo' },
  data: { icon: <Database />, tone: 'blue' },
  delivery: { icon: <KanbanSquare />, tone: 'teal' },
  business: { icon: <Handshake />, tone: 'pink' },
  finance: { icon: <CircleDollarSign />, tone: 'green' },
  legal: { icon: <Scale />, tone: 'purple' },
  it: { icon: <Server />, tone: 'navy' },
};
/** The short names of the department chips (the mockup bar: one row, every chip a word). */
export const DIVISION_SHORT: Record<string, string> = { exec: 'הנהלה', product: 'מוצר', rnd: 'פיתוח', data: 'דאטה', delivery: 'מסירה', business: 'עסקים', finance: 'כספים', legal: 'ציות', it: 'IT' };
export const divisionUi = (id: string) => DIVISION_UI[id] ?? { icon: <Workflow />, tone: 'navy' as NavTone };

/** Rows of the lists cycle through the sidebar colours. */
const CYCLE: NavTone[] = ['blue', 'indigo', 'teal', 'orange', 'purple', 'green', 'pink', 'red', 'yellow', 'navy'];
export const toneAt = (i: number): NavTone => CYCLE[i % CYCLE.length]!;

export const MEETING_ICON: Record<string, ReactNode> = {
  'daily-standup': <Sunrise />,
  'sprint-planning': <CalendarRange />,
  'sprint-review': <Presentation />,
  retrospective: <RotateCcw />,
  'backlog-refinement': <ListChecks />,
  'design-review': <PencilRuler />,
  kickoff: <Rocket />,
  'one-on-one': <MessagesSquare />,
  qbr: <BarChart3 />,
  steerco: <Landmark />,
  'governance-council': <Scale />,
  'interview-debrief': <UserSearch />,
  'postmortem-review': <SearchCheck />,
  'stakeholder-sync': <Handshake />,
};

/**
 * The frame of every org screen from 1024px (round 8, T5): the main sidebar, then rail 2 (the parts of the org world, no
 * title), rail 3 (the page's own list, with search), and the content column: an optional filter bar on top and one pane that
 * is the only thing that scrolls. The page title lives in the top bar; the h1 here is for screen readers.
 */
export function OrgLayout({
  section,
  title,
  rail,
  filters,
  children,
  contentRef,
  contentLabel,
  bare = false,
  contentClassName,
  scrollSpy,
  bar,
}: {
  section: OrgSection;
  title: string;
  /** rail 3: a `ListRail` */
  rail?: ReactNode;
  /** a `FilterBar` */
  filters?: ReactNode;
  children: ReactNode;
  contentRef?: Ref<HTMLDivElement>;
  contentLabel?: string;
  /** no white pane: the content brings its own containers */
  bare?: boolean;
  contentClassName?: string;
  /** a page with sections that scroll: the content container; the menu follows the scroll */
  scrollSpy?: RefObject<HTMLElement | null>;
  /** the top-bar title of an entry page (its name) and the list it belongs to */
  bar?: { label: string; crumbs?: BarCrumb[] };
}) {
  useBarTitle(bar?.label, bar?.crumbs);
  return (
    <Page kind="split" className="pb-6 lg:pb-0">
      <h1 className="sr-only">{title}</h1>
      <RailPane
        bare={bare}
        {...(contentRef ? { contentRef } : {})}
        {...(contentLabel ? { contentLabel } : {})}
        {...(contentClassName ? { contentClassName } : {})}
        {...(filters ? { filters } : {})}
        {...(rail ? { rail } : {})}
        menu={<InnerSideMenu id="org" label="עולם הארגון" width="14rem" items={orgItems(Boolean(scrollSpy))} {...(scrollSpy ? { scrollRoot: scrollSpy, defaultOpen: ['english'] } : { activeId: section })} />}
      >
        {children}
      </RailPane>
    </Page>
  );
}

/** The data gate for the layout: while loading or failed, the menu of sections is still there. */
export function ShellData<T>({ state, children, ...shell }: { state: Loaded<T>; children: (data: T) => { rail?: ReactNode; filters?: ReactNode; content: ReactNode; bar?: { label: string; crumbs?: BarCrumb[] } } } & Omit<Parameters<typeof OrgLayout>[0], 'children' | 'rail' | 'filters'>) {
  if (state.status === 'ready') {
    const { rail, filters, content, bar } = children(state.data);
    return (
      <OrgLayout {...shell} {...(rail ? { rail } : {})} {...(filters ? { filters } : {})} {...(bar ? { bar } : {})}>
        {content}
      </OrgLayout>
    );
  }
  return (
    <OrgLayout {...shell}>
      {state.status === 'loading' ? (
        <SkeletonBlock lines={5} className="p-4" onRetry={() => window.location.reload()} />
      ) : (
        <EmptyState icon={<Network />} title="לא הצלחנו לטעון את התוכן" hint="רענן את הדף. התוכן נבנה בפקודה python -m tools.course_ci build." />
      )}
    </OrgLayout>
  );
}

/** The top container of an entry: the shared `EntryHeader` with an h2 (the page's h1 is for screen readers, the title is in the top bar). */
export function EntryHeader(props: Omit<Parameters<typeof SharedEntryHeader>[0], 'as'>) {
  return <SharedEntryHeader as="h2" {...props} />;
}

/** A box of an entry: the shared `Panel` (round 9, G9) with a colour tile in its header. Only as tall as its content. */
export function Box({ title, icon, tone = 'navy', children, className, bodyClassName, spy }: { title: string; icon: ReactNode; tone?: NavTone; children: ReactNode; className?: string; bodyClassName?: string; /** the id a scroll-spy menu follows */ spy?: string }) {
  return (
    <Panel title={title} icon={icon} tone={tone} className={className} bodyClassName={cn('p-3', bodyClassName)} {...(spy ? { spy } : {})}>
      {children}
    </Panel>
  );
}

/** Boxes side by side in as many columns as fit (the shared `BoxGrid`); `Wide` takes a whole row. */
export { BoxGrid, Wide } from '@/ui/BoxGrid';

/** Calm body text of a box. */
export const Calm = ({ children }: { children: ReactNode }) => <p className="m-0 text-md leading-relaxed text-t1"><IsoNode>{children}</IsoNode></p>;

/** The rows of a box: one quiet row per line. `numbered` counts them. */
export function Lines({ items, numbered = false }: { items: string[]; numbered?: boolean }) {
  return (
    <ul className="m-0 grid list-none gap-1.5 p-0">
      {items.map((t, i) => (
        <li key={t} className="rounded-md border border-bd bg-s1 px-3 py-1.5 text-sm leading-snug">
          {numbered && <span className="text-t2 tabular-nums">{i + 1}. </span>}
          <IsoNode>{t}</IsoNode>
        </li>
      ))}
    </ul>
  );
}
