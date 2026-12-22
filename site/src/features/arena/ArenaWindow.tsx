import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { ArrowLeft } from 'lucide-react';
import { AppLink, Button, IsoNode, SegmentedControl, SkeletonBlock } from '@/ui';
import { BoxGrid } from '@/ui/BoxGrid';
import { LineBar, MapPanel, lineOf } from '@/ui/MapPanel';
import { cn } from '@/ui/cn';
import { FilterBar, FilterField, ToggleChip } from '@/ui/FilterBar';
import { ListRail, RailPane, type RailItem } from '@/ui/ListRail';
import { CellLegend, Cells, CheckCell } from './Cells';
import { loadTermNames } from './content';
import { isDesignId, useWindowList, type ListLang } from './design';
import { applyFilters, filtersFromParams, filtersToParams, topicCounts, type Filters } from './filters';
import { FilterSelect } from './FilterSelect';
import { DifficultyPill } from './ProblemRow';
import { DIFFICULTY_LABEL, type Difficulty } from './problem';
import { useProgress } from './progress';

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

  const navigate = useNavigate();
  // an exercise belongs to one language: switching away from it leaves it, for the overview of the new language
  const setLang = (lang: ListLang) => {
    const patch: Partial<Filters> = { lang, topic: 'all', module: 'all' };
    if (!current || lang === filters.lang) return set(patch);
    const to = filtersToParams({ ...filters, ...patch }).toString();
    void navigate(`/arena${to ? `?${to}` : ''}`);
  };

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
        <SegmentedControl
          label="שפה"
          value={filters.lang}
          onValueChange={(v) => setLang(v as ListLang)}
          className="sm:w-auto [&_[role=radio]]:px-2"
          items={[
            { value: 'sql', label: 'SQL' },
            { value: 'python', label: 'Python' },
            { value: 'git', label: 'Git' },
            { value: 'cloud', label: 'ענן' },
            { value: 'design', label: 'תכנון' },
          ]}
        />
      <FilterField label="קושי">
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
      <FilterField label="סטטוס">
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
        <FilterSelect
            label="נושא"
            value={filters.topic}
            active={filters.topic !== 'all'}
            onChange={(v) => set({ topic: v })}
            className="max-w-32"
            options={[
              { value: 'all', label: 'כל הנושאים' },
              ...topics.map(([t, n]) => ({
                value: t,
                label: `${label(t)} (${n})`,
              })),
            ]}
          />
      )}
      <ToggleChip pressed={filters.interview} onPressedChange={(v) => set({ interview: v })}>
        שאלות ראיון
      </ToggleChip>
    </FilterBar>
  );

  const items: RailItem[] = visible.map((p) => ({
    id: p.id,
    label: p.title,
    ...(p.topics[0] ? { sub: label(p.topics[0]) } : {}),
    icon: <CheckCell line={lineOf(p.lang)} solved={Boolean(progress[p.id]?.passed)} />,
    bareIcon: true,
    to: `/arena/${p.id}${keep}`,
    badge: (
      <>
        <DifficultyPill difficulty={p.difficulty} />
        {progress[p.id]?.passed && <span className="sr-only">, נפתר</span>}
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

/** the exercise's address inside the arena of its language */
const exerciseTo = (id: string, lang: ListLang) => `/arena/${id}${lang === 'sql' ? '' : lang === 'python' ? '?l=py' : `?l=${lang}`}`;

/**
 * What the content shows before an exercise is picked (UX10): a map panel where every exercise is a square that fills in once it is
 * solved, one card per topic (a click filters the list to it), and under it the next open exercise.
 */
export function ArenaOverview({ lang }: { lang: ListLang }) {
  const load = useWindowList('all:overview', lang === 'design');
  const progress = useProgress();
  const [filters] = useArenaFilters(lang);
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
  const isSolved = (id: string) => Boolean(progress[id]?.passed);
  const solved = problems.filter((p) => isSolved(p.id)).length;
  const next = problems.find((p) => !isSolved(p.id));
  const line = lineOf(lang);
  const topics = topicCounts(problems)
    .slice(0, 20)
    .map(([t, n]) => ({ id: t, n, done: problems.filter((p) => p.topics.includes(t) && isSolved(p.id)).length }));
  const name = (t: string) => names[t] ?? t.replace(/-/g, ' ');
  return (
    <div className="grid content-start gap-3 lg:min-h-full lg:grid-rows-[1fr_auto]">
      <MapPanel label={`זירת ${LANG_TITLE[lang]}`} className="grid content-start gap-4 p-5">
        <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
          <div className="grid gap-1">
            <h2 className="m-0 text-2xl font-bold">
              {solved} מתוך {problems.length} תרגילים פתורים
            </h2>
            <p className="m-0 text-base text-t2">כל משבצת היא תרגיל, ונצבעת כשפותרים. תרגיל עם כמה נושאים מופיע בכל אחד מהם.</p>
          </div>
          <CellLegend line={line} />
        </header>
        <BoxGrid cols={4} min="11rem" equal className="gap-3">
          {topics.map((t) => {
            const on = filters.topic === t.id;
            return (
              <AppLink
                key={t.id}
                to={`/arena?${filtersToParams({ ...filters, lang, topic: on ? 'all' : t.id }).toString()}`}
                aria-current={on ? 'true' : undefined}
                className={cn(
                  'motion-state grid h-full grid-cols-[minmax(0,1fr)] content-start gap-2.5 rounded-lg border border-bd bg-s1 p-3.5 text-t1 no-underline transition-colors hover:border-current',
                  on && 'ring-2 ring-pri ring-inset',
                )}
              >
                <span className="flex items-baseline justify-between gap-2">
                  <span dir="auto" className="min-w-0 truncate text-base font-bold" title={name(t.id)}>
                    {name(t.id)}
                  </span>
                  <span className="shrink-0 text-sm text-t2 tabular-nums [direction:ltr]">
                    {t.done}/{t.n}
                  </span>
                </span>
                <Cells line={line} total={t.n} solved={t.done} dense={t.n > 30} />
              </AppLink>
            );
          })}
        </BoxGrid>
      </MapPanel>
      {next && (
        // pinned to the foot of the pane, or the map pushes it under the fold on a laptop screen
        <section aria-label="התרגיל הבא" data-fab-avoid className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-xl border border-bd bg-s1 p-4 lg:sticky lg:bottom-0 lg:shadow-1">
          <LineBar line={line} />
          <div className="grid min-w-0 flex-1 gap-0.5">
            <p className="m-0 text-sm text-t2">{solved === 0 ? 'התרגיל הראשון' : 'התרגיל הבא'}</p>
            <h3 className="m-0 flex flex-wrap items-center gap-x-3 gap-y-1 text-lg font-bold">
              <IsoNode>{next.title}</IsoNode>
              <DifficultyPill difficulty={next.difficulty} />
            </h3>
          </div>
          <AppLink to={exerciseTo(next.id, lang)} aria-label={solved === 0 ? 'להתחיל מתרגיל 1' : `להמשיך מתרגיל ${next.number}`} className="no-underline">
            <Button tabIndex={-1}>
              {solved === 0 ? 'להתחיל' : 'לפתור'}
              <ArrowLeft aria-hidden="true" className="size-4" />
            </Button>
          </AppLink>
        </section>
      )}
    </div>
  );
}
