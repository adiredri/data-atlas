import type { ReactNode, Ref, RefObject } from 'react';
import { BarChart3, CalendarRange, ClipboardList, FileText, Handshake, Landmark, Languages, ListChecks, MessagesSquare, Network, PencilRuler, Presentation, RotateCcw, Rocket, Route, Scale, SearchCheck, Sunrise, UserSearch, Users } from 'lucide-react';
import { EmptyState, IsoNode, Ltr, Page, SkeletonBlock, cn } from '@/ui';
import { InfoTip } from '@/ui/InfoTip';
import { InnerSideMenu, type SideItem } from '@/ui/InnerSideMenu';
import { WindowPane } from '@/ui/Panel';
import { AppLink } from '@/ui/link';
import type { Loaded } from './data';

/** The six parts of the org world, as the first rows of its inner side menu (round 4, W5). */
export const ORG_NAV: Array<SideItem & { to: string }> = [
  { id: 'chart', to: '/org', label: 'תרשים הארגון', icon: <Network /> },
  { id: 'journey', to: '/org/journey', label: 'מסע של בקשה', icon: <Route /> },
  { id: 'meetings', to: '/org/meetings', label: 'פגישות', icon: <Users /> },
  { id: 'documents', to: '/org/documents', label: 'מסמכים', icon: <FileText /> },
  { id: 'templates', to: '/org/templates', label: 'תבניות', icon: <ClipboardList /> },
  { id: 'english', to: '/org/english', label: 'אנגלית עסקית', icon: <Languages /> },
];
export type OrgSection = (typeof ORG_NAV)[number]['id'];

/** Soft colour per row: a tint of the domain colours, so lists are not a grey wall. Full class names so Tailwind sees them. */
export const TONES = [
  { tile: 'bg-dom-foundations/15', bar: 'border-dom-foundations' },
  { tile: 'bg-dom-ingestion/15', bar: 'border-dom-ingestion' },
  { tile: 'bg-dom-storage/15', bar: 'border-dom-storage' },
  { tile: 'bg-dom-processing/15', bar: 'border-dom-processing' },
  { tile: 'bg-dom-serving/15', bar: 'border-dom-serving' },
  { tile: 'bg-dom-generation/15', bar: 'border-dom-generation' },
  { tile: 'bg-dom-cross/15', bar: 'border-dom-cross' },
] as const;
export const toneAt = (i: number) => TONES[i % TONES.length]!;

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
 * The frame of every org screen from 1024px: the title is in the top bar (sr-only h1 here), the second menu holds the parts of
 * the org world, then the page's own filters or list, and the content container beside it. Window tall (C2).
 */
export function OrgShell({
  section,
  title,
  lead,
  filters,
  list,
  children,
  contentRef,
  contentLabel,
  bare = true,
  contentClassName,
  scrollSpy,
  spyItems,
}: {
  section: OrgSection;
  title: string;
  lead?: string;
  /** grouped filters at the top of the menu (`FilterGroup`s) */
  filters?: ReactNode;
  /** the page's list, under the section links */
  list?: ReactNode;
  children: ReactNode;
  contentRef?: Ref<HTMLDivElement>;
  contentLabel?: string;
  bare?: boolean;
  contentClassName?: string;
  /** a page with sections that scroll: the content container, and the rows that follow it (under the section links) */
  scrollSpy?: RefObject<HTMLElement | null>;
  spyItems?: SideItem[];
}) {
  return (
    <Page kind="split" className="pb-6 lg:pb-0">
      <h1 className="sr-only">{title}</h1>
      <WindowPane
        bare={bare}
        {...(contentRef ? { contentRef } : {})}
        {...(contentLabel ? { contentLabel } : {})}
        {...(contentClassName ? { contentClassName } : {})}
        menu={
          <InnerSideMenu id="org" label="עולם הארגון" width="17rem" items={spyItems ? [...ORG_NAV, ...spyItems] : ORG_NAV} {...(spyItems ? { scrollRoot: scrollSpy } : { activeId: section })} {...(filters ? { filters } : {})}>
            {lead && (
              <div className="flex items-center gap-1.5 border-t border-bd px-4 py-1.5 text-sm text-t2">
                <span className="min-w-0 flex-1 truncate">{title}</span>
                <InfoTip label={`עוד על ${title}`}>{lead}</InfoTip>
              </div>
            )}
            {list}
          </InnerSideMenu>
        }
      >
        {children}
      </WindowPane>
    </Page>
  );
}

/** The data gate for the shell: while loading or failed, the menu of sections is still there. */
export function ShellData<T>({ state, children, spyItems, ...shell }: { state: Loaded<T>; children: (data: T) => { list?: ReactNode; filters?: ReactNode; content: ReactNode }; spyItems?: (data: T) => SideItem[] } & Omit<Parameters<typeof OrgShell>[0], 'children' | 'list' | 'filters' | 'spyItems'>) {
  if (state.status === 'ready') {
    const { list, filters, content } = children(state.data);
    return (
      <OrgShell {...shell} {...(spyItems ? { spyItems: spyItems(state.data) } : {})} {...(list ? { list } : {})} {...(filters ? { filters } : {})}>
        {content}
      </OrgShell>
    );
  }
  return (
    <OrgShell {...shell}>
      {state.status === 'loading' ? (
        <SkeletonBlock lines={5} className="p-4" onRetry={() => window.location.reload()} />
      ) : (
        <EmptyState icon={<Network />} title="לא הצלחנו לטעון את התוכן" hint="רענן את הדף. התוכן נבנה בפקודה python -m tools.course_ci build." />
      )}
    </OrgShell>
  );
}

/** One row of a list in the side menu: a coloured icon tile, a title, a line of small text. */
export function SideRow({ to, onClick, on, icon, tone, title, sub }: { to?: string; onClick?: () => void; on: boolean; icon: ReactNode; tone: number; title: string; sub?: ReactNode }) {
  const body = (
    <>
      <span aria-hidden="true" className={cn('grid size-9 shrink-0 place-items-center rounded-md text-t1 [&_svg]:size-4.5', toneAt(tone).tile)}>
        {icon}
      </span>
      <span className="grid min-w-0 flex-1 gap-0">
        <span className="truncate text-sm font-semibold"><IsoNode>{title}</IsoNode></span>
        {sub && <span className="truncate text-xs text-t2">{sub}</span>}
      </span>
    </>
  );
  const cls = cn(
    'motion-state flex min-h-12 w-full min-w-0 items-center gap-2.5 rounded-md border-0 px-2 text-start no-underline transition-colors',
    on ? 'bg-pri-s text-pri-ink sel-mark' : 'bg-transparent text-t1 hover:bg-fill-2',
  );
  return to ? (
    <AppLink to={to} aria-current={on ? 'true' : undefined} className={cls}>{body}</AppLink>
  ) : (
    <button type="button" aria-current={on ? 'true' : undefined} onClick={onClick} className={cls}>{body}</button>
  );
}

export function SideList({ label, count, children }: { label: string; count?: string; children: ReactNode }) {
  return (
    <div className="border-t border-bd">
      {count && <p role="status" className="m-0 px-4 py-2 text-sm text-t2 tabular-nums">{count}</p>}
      <ul aria-label={label} className="m-0 grid list-none gap-0.5 p-2">
        {children}
      </ul>
    </div>
  );
}

/** The top card of a detail: a big coloured icon, the Hebrew and English names, a line of facts. */
export function DetailHead({ icon, tone, title, en, children, actions }: { icon: ReactNode; tone: number; title: string; en?: string; children?: ReactNode; actions?: ReactNode }) {
  return (
    <header className={cn('flex flex-wrap items-center gap-4 rounded-lg border border-bd border-s-4 bg-s1 p-4 shadow-1', toneAt(tone).bar)}>
      <span aria-hidden="true" className={cn('grid size-14 shrink-0 place-items-center rounded-lg text-t1 [&_svg]:size-7', toneAt(tone).tile)}>{icon}</span>
      <div className="grid min-w-0 flex-1 gap-1">
        <h2 className="m-0 text-xl font-semibold leading-snug"><IsoNode>{title}</IsoNode>{en && <> <span className="text-t3">·</span> <Ltr className="font-medium text-t2">{en}</Ltr></>}</h2>
        {children}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}
