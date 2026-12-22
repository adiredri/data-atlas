import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router';
import { BarChart3, Check, Cloud, Code2, Database, GitBranch, Gauge, Lightbulb } from 'lucide-react';
import { ArrowLeft } from 'lucide-react';
import { AppLink, Button, Chip, SegmentedControl, SkeletonBlock } from '@/ui';
import { BoxGrid } from '@/ui/BoxGrid';
import { PaneHeader } from '@/ui/PaneHeader';
import { Panel } from '@/ui/Panel';
import { cn } from '@/ui/cn';
import { FilterBar, FilterField, ToggleChip } from '@/ui/FilterBar';
import { ListRail, RailPane, type RailItem } from '@/ui/ListRail';
import { loadTermNames } from './content';
import { isDesignId, useWindowList, type ListLang } from './design';
import { applyFilters, filtersFromParams, filtersToParams, topicCounts, type Filters } from './filters';
import { FilterSelect } from './FilterSelect';
import { DifficultyPill } from './ProblemRow';
import { DIFFICULTY_LABEL, type Difficulty } from './problem';
import { useProgress } from './progress';

export const LANG_ICON = {
  sql: Database,
  python: Code2,
  git: GitBranch,
  cloud: Cloud,
  design: Lightbulb,
} as const;
const LANG_TITLE: Record<ListLang, string> = {
  sql: 'SQL',
  python: 'Python',
  git: 'Git',
  cloud: 'ענן',
  design: 'מקרי תכנון',
};

/** the filters the menu shows: from the address, and on a problem's address (which has none) the problem's own language */
export function useArenaFilters(defaultLang?: ListLang): [Filters, (patch: Partial<Filters>) => void] {
  const [params, setParams] = useSearchParams();
  const base = useMemo(() => filtersFromParams(params), [params]);
  const filters = useMemo(() => (defaultLang && !params.has('l') ? { ...base, lang: defaultLang } : base), [base, defaultLang, params]);
  const set = (patch: Partial<Filters>) => setParams(filtersToParams({ ...filters, ...patch }), { replace: true });
  return [filters, set];
}

const DIFF_STEPS: Record<Difficulty, number> = { easy: 1, medium: 2, hard: 3 };

/** the exercise's number in a square, or a green check once it is solved: the mark at the start of a list row */
function NumberMark({ n, solved }: { n: number; solved: boolean }) {
  return (
    <span aria-hidden="true" className={cn('grid size-8 place-items-center rounded-sm text-xs font-bold tabular-nums', solved ? 'bg-sys-green text-on-sys' : 'bg-fill text-t2')}>
      {solved ? <Check className="size-4" strokeWidth={3} /> : n}
    </span>
  );
}

/**
 * The arena (round 8, T3): ONE window for SQL, Python and Git, laid out as the round-7 mockups say. The exercises are the list rail
 * (library "piano" style, with its own search), the filters sit in a thin bar above the content, and the content holds the chosen
 * exercise (or the overview when none is chosen). The page does not scroll; the rail and the content scroll on their own. The
 * filters live in the address, which the exercise links keep, so opening an exercise never loses the filter.
 */
export function ArenaWindow({ current, defaultLang, children, contentClassName, bare }: { current?: string; defaultLang?: ListLang; children: ReactNode; contentClassName?: string; bare?: boolean }) {
  const [tick, setTick] = useState(0);
  const [address] = useSearchParams();
  const load = useWindowList(`all:${tick}`, isDesignId(current) || address.get('l') === 'design');
  const all = useMemo(() => (load.status === 'ready' ? load.value : []), [load]);
  // an exercise's own address has no filters: the bar then shows the exercise's language
  const [filters, set] = useArenaFilters(defaultLang ?? all.find((p) => p.id === current)?.lang);
  const progress = useProgress();
  const [names, setNames] = useState<Record<string, string>>({});
  const listed = load.status === 'ready';
  useEffect(() => {
    if (!listed) return;
    let live = true;
    void loadTermNames().then((n) => live && setNames(n));
    return () => {
      live = false;
    };
  }, [listed]);

  const problems = useMemo(() => all.filter((p) => p.lang === filters.lang), [all, filters.lang]);
  const visible = useMemo(() => applyFilters(problems, filters, progress, names), [problems, filters, progress, names]);
  const topics = useMemo(() => topicCounts(problems), [problems]);
  const label = (t: string) => names[t] ?? t.replace(/-/g, ' ');
  const search = filtersToParams(filters).toString();
  const keep = search ? `?${search}` : '';
  const active =
    (filters.status !== 'all' ? 1 : 0) +
    (filters.difficulty !== 'all' ? 1 : 0) +
    (filters.topic !== 'all' ? 1 : 0) +
    (filters.interview ? 1 : 0) +
    (filters.module !== 'all' ? 1 : 0) +
    (filters.q.trim() !== '' ? 1 : 0);
  const reset = () =>
    set({
      q: '',
      status: 'all',
      difficulty: 'all',
      topic: 'all',
      interview: false,
      module: 'all',
    });

  const solvedCount = problems.filter((p) => progress[p.id]?.passed).length;
  const count = visible.length === problems.length ? `${problems.length} תרגילים · נפתרו ${solvedCount}` : `${visible.length} מתוך ${problems.length} תרגילים`;
  const short = visible.length === problems.length ? `${problems.length} תרגילים` : `${visible.length} מתוך ${problems.length}`;

  const bar = (
    <FilterBar
      id="arena"
      layout="wrap"
      label="סינון תרגילים"
      count={active}
      onClear={reset}
      summary={`${LANG_TITLE[filters.lang]} · ${count}`}
      end={
        <span role="status" aria-label={count} className="px-1 text-sm whitespace-nowrap text-t2 tabular-nums">
          {short}
        </span>
      }
    >
      {/* two centred rows, like the library bar: nothing is cut off or scrolls sideways on a laptop */}
      <div className="flex justify-center">
        <FilterField stacked label="שפה">
          <SegmentedControl
            label="שפה"
            value={filters.lang}
            onValueChange={(v) => set({ lang: v as ListLang, topic: 'all', module: 'all' })}
            className="sm:w-auto [&_[role=radio]]:px-2"
            items={[
              { value: 'sql', label: 'SQL' },
              { value: 'python', label: 'Python' },
              { value: 'git', label: 'Git' },
              { value: 'cloud', label: 'ענן' },
              { value: 'design', label: 'מקרי תכנון' },
            ]}
          />
        </FilterField>
      </div>
      <div className="flex flex-wrap items-end justify-center gap-x-3 gap-y-2">
        <FilterField stacked label="קושי">
          <FilterSelect
            label="רמת קושי"
            value={filters.difficulty}
            active={filters.difficulty !== 'all'}
            onChange={(v) => set({ difficulty: v as Difficulty | 'all' })}
            options={[
              { value: 'all', label: 'הכול' },
              { value: 'easy', label: DIFFICULTY_LABEL.easy },
              { value: 'medium', label: DIFFICULTY_LABEL.medium },
              { value: 'hard', label: DIFFICULTY_LABEL.hard },
            ]}
          />
        </FilterField>
        <FilterField stacked label="סטטוס">
          <FilterSelect
            label="סטטוס"
            value={filters.status}
            active={filters.status !== 'all'}
            onChange={(v) => set({ status: v as Filters['status'] })}
            options={[
              { value: 'all', label: 'הכול' },
              { value: 'open', label: 'לפתור' },
              { value: 'done', label: 'נפתרו' },
            ]}
          />
        </FilterField>
        {topics.length > 0 && (
          <FilterField stacked label="נושא">
            <FilterSelect
              label="נושא"
              value={filters.topic}
              active={filters.topic !== 'all'}
              onChange={(v) => set({ topic: v })}
              className="max-w-40"
              options={[
                { value: 'all', label: 'כל הנושאים' },
                ...topics.map(([t, n]) => ({
                  value: t,
                  label: `${label(t)} (${n})`,
                })),
              ]}
            />
          </FilterField>
        )}
        <ToggleChip pressed={filters.interview} onPressedChange={(v) => set({ interview: v })}>
          שאלות ראיון
        </ToggleChip>
      </div>
    </FilterBar>
  );

  const items: RailItem[] = visible.map((p) => ({
    id: p.id,
    label: p.title,
    ...(p.topics[0] ? { sub: label(p.topics[0]) } : {}),
    icon: <NumberMark n={p.number} solved={Boolean(progress[p.id]?.passed)} />,
    bareIcon: true,
    to: `/arena/${p.id}${keep}`,
    badge: (
      <>
        <span aria-hidden="true" data-difficulty-dots={DIFF_STEPS[p.difficulty]}>
          <Chip tone={p.difficulty === 'easy' ? 'ok' : p.difficulty === 'medium' ? 'warn' : 'bad'} className="px-1.5 py-0 text-xs">
            {DIFFICULTY_LABEL[p.difficulty]}
          </Chip>
        </span>
        <span className="sr-only">
          {DIFFICULTY_LABEL[p.difficulty]}
          {progress[p.id]?.passed ? ', נפתר' : ''}
        </span>
      </>
    ),
  }));

  let empty: ReactNode = 'אין תרגילים שמתאימים לסינון.';
  if (load.status === 'loading') empty = 'טוענים תרגילים...';
  else if (load.status === 'failed')
    empty = (
      <span className="grid justify-items-center gap-2">
        לא הצלחנו לטעון את השאלות. בדקו את החיבור ונסו שוב.
        <Button size="sm" onClick={() => setTick((n) => n + 1)}>
          נסה שוב
        </Button>
      </span>
    );
  else if (active > 0)
    empty = (
      <span className="grid justify-items-center gap-2">
        אין תרגילים שמתאימים לסינון.
        <Button variant="secondary" size="sm" onClick={reset}>
          נקה סינון
        </Button>
      </span>
    );

  return (
    <RailPane
      bare={bare}
      contentLabel="התרגיל"
      contentClassName={contentClassName}
      filters={bar}
      rail={<ListRail id="arena" label="רשימת תרגילים" items={items} {...(current ? { activeId: current } : {})} searchable wrapLabels empty={empty} width="17rem" />}
    >
      {children}
    </RailPane>
  );
}

/**
 * What the content shows before an exercise is picked (round 8, T3): a header container with the way to continue, then "by
 * difficulty" (three equal cards in one row) and "by topic" (a dense grid) as containers of their own. Every container is only
 * as tall as its content: a half-empty pane is fine, a stretched box is not.
 */
export function ArenaOverview({ lang }: { lang: ListLang }) {
  const load = useWindowList('all:overview', lang === 'design');
  const progress = useProgress();
  const [names, setNames] = useState<Record<string, string>>({});
  useEffect(() => {
    let live = true;
    void loadTermNames().then((n) => live && setNames(n));
    return () => {
      live = false;
    };
  }, []);
  if (load.status !== 'ready') return <SkeletonBlock lines={4} />;
  const problems = load.value.filter((p) => p.lang === lang);
  const solved = problems.filter((p) => progress[p.id]?.passed);
  const next = problems.find((p) => !progress[p.id]?.passed);
  const byTopic = topicCounts(problems)
    .slice(0, 12)
    .map(([t, n]) => [t, n, problems.filter((p) => p.topics.includes(t) && progress[p.id]?.passed).length] as const);
  const Icon = LANG_ICON[lang];
  return (
    <div className="grid content-start gap-4">
      <PaneHeader
        as="h2"
        icon={<Icon />}
        tone="orange"
        title={`זירת ${LANG_TITLE[lang]}`}
        sub={`נפתרו ${solved.length} מתוך ${problems.length} · ${solved.length === 0 ? 'התחילו מתרגיל 1 או בחרו מהרשימה' : 'בחרו תרגיל מהרשימה או המשיכו מהמקום שעצרתם'}`}
        action={
          next && (
            <AppLink to={`/arena/${next.id}${lang === 'sql' ? '' : lang === 'python' ? '?l=py' : `?l=${lang}`}`} className="no-underline">
              <Button tabIndex={-1}>
                {solved.length === 0 ? 'להתחיל מתרגיל 1' : `להמשיך מתרגיל ${next.number}`}
                <ArrowLeft aria-hidden="true" className="size-4" />
              </Button>
            </AppLink>
          )
        }
      />
      <Panel title="התקדמות לפי קושי" icon={<Gauge />} tone="blue">
        <ul className="m-0 grid list-none grid-cols-3 gap-3 p-0 max-sm:grid-cols-1">
          {(['easy', 'medium', 'hard'] as const).map((d) => {
            const all = problems.filter((p) => p.difficulty === d);
            const done = all.filter((p) => progress[p.id]?.passed).length;
            return (
              <li key={d} className="flex min-w-0 items-center gap-3 rounded-md border border-bd bg-s1 p-3 shadow-1">
                <DifficultyPill difficulty={d} />
                <span className="text-lg font-semibold text-t1 tabular-nums [direction:ltr]">
                  {done}/{all.length}
                </span>
                <span aria-hidden="true" className="block h-1.5 min-w-8 flex-1 overflow-hidden rounded-full bg-fill">
                  <i
                    className="block h-full rounded-[inherit] bg-pri"
                    style={{
                      width: `${all.length ? Math.round((done / all.length) * 100) : 0}%`,
                    }}
                  />
                </span>
              </li>
            );
          })}
        </ul>
      </Panel>
      <Panel title="התקדמות לפי נושא" icon={<BarChart3 />} tone="indigo">
        <BoxGrid cols={4} min="11rem" equal className="gap-3">
          {byTopic.map(([t, n, done]) => (
            <div key={t} className="grid grid-cols-1 content-start gap-1.5 rounded-md border border-bd bg-s1 p-2.5">
              <span className="flex items-center justify-between gap-2 text-sm">
                <span className="min-w-0 truncate font-semibold">{names[t] ?? t.replace(/-/g, ' ')}</span>
                <span className="shrink-0 text-t2 tabular-nums [direction:ltr]">
                  {done}/{n}
                </span>
              </span>
              <span aria-hidden="true" className="block h-1.5 overflow-hidden rounded-full bg-fill">
                <i className="block h-full rounded-[inherit] bg-pri" style={{ width: `${Math.round((done / n) * 100)}%` }} />
              </span>
            </div>
          ))}
        </BoxGrid>
      </Panel>
    </div>
  );
}
