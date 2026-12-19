import type { CSSProperties, ReactNode, Ref, RefObject } from 'react';
import { BarChart3, Briefcase, CalendarRange, ClipboardList, Code2, Database, FileText, Handshake, Landmark, Languages, Lightbulb, ListChecks, MessagesSquare, Network, PencilRuler, Presentation, RotateCcw, Rocket, Route, Scale, SearchCheck, Server, Star, Sunrise, UserRound, UserSearch, Workflow, CircleDollarSign, KanbanSquare } from 'lucide-react';
import { EmptyState, IsoNode, NavTile, Page, SkeletonBlock, cn, type NavTone } from '@/ui';
import { InnerSideMenu, type SideItem } from '@/ui/InnerSideMenu';
import { RailPane } from '@/ui/ListRail';
import type { Loaded } from './data';

/** The eight parts of the org world, as the rows of the second menu (round 8, T5). English has its four parts as children. */
export type OrgSection = 'chart' | 'roles' | 'meetings' | 'documents' | 'templates' | 'journey' | 'jobs' | 'english';

export const ENGLISH_PARTS = [
  { id: 'en-level', label: 'מבחן רמה' },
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
    { id: 'jobs', to: '/hub/jobs', label: 'משרות', icon: <Briefcase />, tone: 'indigo' },
    {
      id: 'english',
      label: 'אנגלית עסקית',
      icon: <Languages />,
      tone: 'pink',
      children: ENGLISH_PARTS.map((p) => ({ id: p.id, label: p.label, ...(onEnglish ? {} : { to: `/org/english#${p.id}` }) })),
    },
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
}) {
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
        menu={<InnerSideMenu id="org" label="עולם הארגון" width="14rem" items={orgItems(Boolean(scrollSpy))} {...(scrollSpy ? { scrollRoot: scrollSpy } : { activeId: section })} />}
      >
        {children}
      </RailPane>
    </Page>
  );
}

/** The data gate for the layout: while loading or failed, the menu of sections is still there. */
export function ShellData<T>({ state, children, ...shell }: { state: Loaded<T>; children: (data: T) => { rail?: ReactNode; filters?: ReactNode; content: ReactNode } } & Omit<Parameters<typeof OrgLayout>[0], 'children' | 'rail' | 'filters'>) {
  if (state.status === 'ready') {
    const { rail, filters, content } = children(state.data);
    return (
      <OrgLayout {...shell} {...(rail ? { rail } : {})} {...(filters ? { filters } : {})}>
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

/**
 * The top container of an entry (the round 7 mockup's `termHead`): a big icon tile at the start, the title and one quiet line,
 * and the tags or actions at the end. Only as tall as its content.
 */
export function EntryHeader({ icon, tone = 'navy', title, subtitle, tags, className }: { icon: ReactNode; tone?: NavTone; title: ReactNode; subtitle?: ReactNode; tags?: ReactNode; className?: string }) {
  return (
    <header className={cn('flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-bd bg-s1 px-4 py-3 shadow-1', className)}>
      <NavTile tone={tone} className="size-12 shrink-0 rounded-lg [&_svg]:size-6">{icon}</NavTile>
      <div className="grid min-w-0 flex-1 basis-60 gap-0.5">
        <h2 className="m-0 text-xl leading-snug font-semibold [text-wrap:balance]">{title}</h2>
        {subtitle && <p className="m-0 max-w-prose text-sm leading-snug text-t2">{subtitle}</p>}
      </div>
      {tags && <div className="flex shrink-0 flex-wrap items-center gap-1.5">{tags}</div>}
    </header>
  );
}

/** A box of an entry: a grey band with a small colour tile and the title, then the body. Only as tall as its content (G3). */
export function Box({ title, icon, tone = 'navy', children, className, bodyClassName, spy }: { title: string; icon: ReactNode; tone?: NavTone; children: ReactNode; className?: string; bodyClassName?: string; /** the id a scroll-spy menu follows */ spy?: string }) {
  return (
    <section aria-label={title} data-spy={spy} className={cn('min-w-0 overflow-hidden rounded-lg border border-bd bg-s1 shadow-1', className)}>
      <header className="flex min-h-10 items-center gap-2 border-b border-bd bg-fill-2 px-3 py-1.5">
        <NavTile tone={tone} className="size-6 rounded-sm [&_svg]:size-3.5">{icon}</NavTile>
        <h3 className="m-0 min-w-0 flex-1 truncate text-base font-semibold">{title}</h3>
      </header>
      <div className={cn('p-3', bodyClassName)}>{children}</div>
    </section>
  );
}

/** Boxes in as many columns as fit; each box keeps its own height (items start at the top, nothing is stretched). */
export function BoxGrid({ min = '19rem', children, className }: { min?: string; children: ReactNode; className?: string }) {
  const style: CSSProperties = { gridTemplateColumns: `repeat(auto-fit, minmax(min(100%, ${min}), 1fr))` };
  return (
    <div style={style} className={cn('grid min-w-0 items-start gap-3', className)}>
      {children}
    </div>
  );
}
/** A box that takes the whole row of a `BoxGrid`. */
export const FULL_ROW: CSSProperties = { gridColumn: '1 / -1' };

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
