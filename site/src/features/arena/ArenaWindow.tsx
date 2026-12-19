import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router';
import { BarChart3, Check, Code2, Database, GitBranch, Gauge, ListFilter, Target, Tags } from 'lucide-react';
import { AppLink, Button, EmptyState, IsoNode, SearchField, SegmentedControl, SkeletonBlock } from '@/ui';
import { cn } from '@/ui/cn';
import { FilterGroup, InnerSideMenu } from '@/ui/InnerSideMenu';
import { WindowPane } from '@/ui/Panel';
import { SwitchRow } from '@/ui/SwitchRow';
import { loadArenaList, loadTermNames } from './content';
import { applyFilters, filtersFromParams, filtersToParams, topicCounts, type Filters } from './filters';
import { DifficultyPill } from './ProblemRow';
import { DIFFICULTY_LABEL, type ArenaLang, type ArenaSummary, type Difficulty } from './problem';
import { useProgress } from './progress';
import { useAsync } from './useAsync';

export const LANG_ICON = { sql: Database, python: Code2, git: GitBranch } as const;
const LANG_TITLE: Record<ArenaLang, string> = { sql: 'SQL', python: 'Python', git: 'Git' };

/** the filters the menu shows: from the address, and on a problem's address (which has none) the problem's own language */
export function useArenaFilters(defaultLang?: ArenaLang): [Filters, (patch: Partial<Filters>) => void] {
  const [params, setParams] = useSearchParams();
  const base = useMemo(() => filtersFromParams(params), [params]);
  const filters = useMemo(() => (defaultLang && !params.has('l') ? { ...base, lang: defaultLang } : base), [base, defaultLang, params]);
  const set = (patch: Partial<Filters>) => setParams(filtersToParams({ ...filters, ...patch }), { replace: true });
  return [filters, set];
}

/** one exercise in the side menu: number, title, difficulty dots, and a check once solved */
function MenuRow({ p, to, current, solved, label }: { p: ArenaSummary; to: string; current: boolean; solved: boolean; label: (t: string) => string }) {
  const ref = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (current) ref.current?.scrollIntoView({ block: 'nearest' });
  }, [current]);
  const Icon = LANG_ICON[p.lang];
  return (
    <li ref={ref} className="min-w-0">
    <AppLink
      to={to}
      aria-current={current ? 'page' : undefined}
      className={cn(
        'motion-state grid min-h-ctl grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2.5 rounded-md px-2.5 py-1.5 text-start text-sm no-underline transition-colors',
        current ? 'bg-pri-s font-semibold text-pri-ink sel-mark' : 'text-t1 hover:bg-fill-2',
      )}
    >
      <span aria-hidden="true" className={cn('grid size-6 place-items-center rounded-full', solved ? 'bg-sys-green text-on-sys' : 'bg-fill text-t2')}>
        {solved ? <Check className="size-3.5" strokeWidth={3} /> : <Icon className="size-3.5" />}
      </span>
      <span className="min-w-0">
        <span className="block truncate leading-snug">
          <span className="text-t2 tabular-nums">{p.number}. </span>
          <IsoNode>{p.title}</IsoNode>
        </span>
        {p.topics[0] && <span className="block truncate text-xs text-t2">{label(p.topics[0])}</span>}
      </span>
      <span className="sr-only">
        {DIFFICULTY_LABEL[p.difficulty]}
        {solved ? ', נפתר' : ''}
      </span>
      <span aria-hidden="true" data-difficulty-dots className="flex gap-0.5">
        {[1, 2, 3].map((n) => (
          <i key={n} className={cn('size-1.5 rounded-full border border-current', n <= DIFF_STEPS[p.difficulty] ? 'bg-current' : '', DIFF_TEXT[p.difficulty])} />
        ))}
      </span>
    </AppLink>
    </li>
  );
}
const DIFF_STEPS: Record<Difficulty, number> = { easy: 1, medium: 2, hard: 3 };
const DIFF_TEXT: Record<Difficulty, string> = { easy: 'text-ok-ink', medium: 'text-warn', hard: 'text-bad-ink' };

/**
 * The arena from 1024px (round 4, W3, ONE arena for SQL, Python and Git): the filters sit at the top of the inner side menu,
 * the exercises are its list, and the content container holds the chosen exercise (or the overview when none is chosen).
 * The page does not scroll; the menu and the content scroll on their own. The filters live in the address, which the
 * exercise links keep, so opening an exercise never loses the filter.
 */
export function ArenaWindow({ current, defaultLang, children, contentClassName, bare }: { current?: string; defaultLang?: ArenaLang; children: ReactNode; contentClassName?: string; bare?: boolean }) {
  const [tick, setTick] = useState(0);
  const load = useAsync(`list:${tick}`, loadArenaList);
  const all = useMemo(() => (load.status === 'ready' ? load.value : []), [load]);
  // an exercise's own address has no filters: the menu then shows the exercise's language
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
  const dirty = filters.q.trim() !== '' || filters.status !== 'all' || filters.difficulty !== 'all' || filters.topic !== 'all' || filters.interview || filters.module !== 'all';
  const reset = () => set({ q: '', status: 'all', difficulty: 'all', topic: 'all', interview: false, module: 'all' });

  const solvedCount = problems.filter((p) => progress[p.id]?.passed).length;
  const count = visible.length === problems.length ? `${problems.length} תרגילים · נפתרו ${solvedCount}` : `${visible.length} מתוך ${problems.length} תרגילים`;

  const filterSlot = (
    <>
      <div className="p-1">
        <SearchField value={filters.q} onChange={(q) => set({ q })} label="חיפוש שאלה" placeholder="חיפוש תרגיל" className="max-w-none" />
      </div>
      <FilterGroup title="שפה" icon={<Code2 />} defaultOpen>
        <SegmentedControl
          label="שפה"
          value={filters.lang}
          onValueChange={(v) => set({ lang: v as ArenaLang, topic: 'all', module: 'all' })}
          className="w-full sm:w-full [&_[role=radio]]:px-1.5"
          items={[
            { value: 'sql', label: 'SQL' },
            { value: 'python', label: 'Python' },
            { value: 'git', label: 'Git' },
          ]}
        />
      </FilterGroup>
      <FilterGroup title="סטטוס וקושי" icon={<Gauge />} count={(filters.status !== 'all' ? 1 : 0) + (filters.difficulty !== 'all' ? 1 : 0)}>
        <SegmentedControl
          label="סטטוס"
          value={filters.status}
          onValueChange={(v) => set({ status: v as Filters['status'] })}
          className="w-full sm:w-full [&_[role=radio]]:px-1.5"
          items={[
            { value: 'all', label: 'הכול' },
            { value: 'open', label: 'לפתור' },
            { value: 'done', label: 'נפתרו' },
          ]}
        />
        <SegmentedControl
          label="רמת קושי"
          value={filters.difficulty}
          onValueChange={(v) => set({ difficulty: v as Difficulty | 'all' })}
          className="w-full sm:w-full [&_[role=radio]]:px-1.5"
          items={[
            { value: 'all', label: 'הכול' },
            { value: 'easy', label: DIFFICULTY_LABEL.easy },
            { value: 'medium', label: DIFFICULTY_LABEL.medium },
            { value: 'hard', label: DIFFICULTY_LABEL.hard },
          ]}
        />
      </FilterGroup>
      {topics.length > 0 && (
        <FilterGroup title="נושא" icon={<Tags />} count={filters.topic !== 'all' ? 1 : 0}>
          <div role="group" aria-label="תת-נושא" className="flex max-h-48 flex-wrap gap-1.5 overflow-y-auto">
            {topics.map(([t, n]) => (
              <button
                key={t}
                type="button"
                aria-pressed={filters.topic === t}
                onClick={() => set({ topic: filters.topic === t ? 'all' : t })}
                className={cn(
                  'motion-spring min-h-ctl-sm shrink-0 rounded-full border px-3 text-sm font-semibold transition-colors',
                  filters.topic === t ? 'border-transparent bg-pri-s text-pri-ink ring-2 ring-inset ring-pri' : 'border-bd bg-s1 text-t2 hover:text-t1',
                )}
              >
                {label(t)} ({n})
              </button>
            ))}
          </div>
        </FilterGroup>
      )}
      <div className="px-2.5 pb-1">
        <SwitchRow id="arena-interview-only" label="שאלות ראיון בלבד" checked={filters.interview} onCheckedChange={(v) => set({ interview: v })} />
      </div>
      {dirty && (
        <button type="button" onClick={reset} className="mx-2.5 min-h-ctl-sm justify-self-start rounded-full border-0 bg-transparent px-2 text-sm font-semibold text-pri-ink hover:bg-fill-2">
          נקה סינון
        </button>
      )}
    </>
  );

  let list: ReactNode;
  if (load.status === 'loading') list = <div className="p-3"><SkeletonBlock lines={6} /></div>;
  else if (load.status === 'failed')
    list = (
      <div className="p-3">
        <EmptyState icon={<Target />} title="לא הצלחנו לטעון את השאלות" hint="בדקו את החיבור ונסו שוב." action={<Button onClick={() => setTick((n) => n + 1)}>נסה שוב</Button>} />
      </div>
    );
  else if (visible.length === 0)
    list = (
      <div className="grid justify-items-start gap-2 p-3 text-sm text-t2">
        <p className="m-0">אין תרגילים שמתאימים לסינון.</p>
        {dirty && (
          <Button variant="secondary" size="sm" onClick={reset}>
            נקה סינון
          </Button>
        )}
      </div>
    );
  else
    list = (
      <ul className="m-0 grid list-none gap-0.5 p-2">
        {visible.map((p) => (
          <MenuRow key={p.id} p={p} to={`/arena/${p.id}${keep}`} current={p.id === current} solved={Boolean(progress[p.id]?.passed)} label={label} />
        ))}
      </ul>
    );

  return (
    <WindowPane
      bare={bare}
      contentLabel="התרגיל"
      contentClassName={contentClassName}
      menu={
        <InnerSideMenu id="arena" label="סינון ורשימת תרגילים" width="18rem" filters={filterSlot}>
          <p role="status" className="m-0 flex items-center gap-2 border-y border-bd px-4 py-2 text-sm text-t2 tabular-nums">
            <ListFilter aria-hidden="true" className="size-4" />
            {count}
          </p>
          {list}
        </InnerSideMenu>
      }
    >
      {children}
    </WindowPane>
  );
}

/** what the content container shows before an exercise is picked: progress, where to continue, and progress per topic */
export function ArenaOverview({ lang }: { lang: ArenaLang }) {
  const load = useAsync('list:overview', loadArenaList);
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
  const percent = problems.length ? Math.round((solved.length / problems.length) * 100) : 0;
  const byTopic = topicCounts(problems).slice(0, 8).map(([t, n]) => [t, n, problems.filter((p) => p.topics.includes(t) && progress[p.id]?.passed).length] as const);
  const Icon = LANG_ICON[lang];
  return (
    <div className="grid content-start gap-4 p-1">
      <div className="flex flex-wrap items-center gap-4 rounded-lg bg-fill-2 p-4">
        <span aria-hidden="true" className="grid size-12 place-items-center rounded-md bg-pri text-on-pri">
          <Icon className="size-6" />
        </span>
        <div className="grid min-w-0 flex-1 gap-0.5">
          <h2 className="m-0 text-lg font-semibold">זירת ה-{LANG_TITLE[lang]}</h2>
          <p className="m-0 text-sm text-t2 tabular-nums">
            נפתרו {solved.length} מתוך {problems.length} ({percent}%)
          </p>
        </div>
        {next && (
          <AppLink to={`/arena/${next.id}${lang === 'sql' ? '' : lang === 'python' ? '?l=py' : '?l=git'}`} className="no-underline">
            <Button tabIndex={-1}>{solved.length === 0 ? 'להתחיל מתרגיל 1' : `להמשיך מתרגיל ${next.number}`}</Button>
          </AppLink>
        )}
      </div>
      <section aria-label="התקדמות לפי קושי" className="grid gap-2">
        <h3 className="m-0 flex items-center gap-2 text-base font-semibold">
          <Gauge aria-hidden="true" className="size-4.5 text-t2" />
          התקדמות לפי קושי
        </h3>
        <ul className="grid-auto m-0 list-none gap-2 p-0 card-lg">
          {(['easy', 'medium', 'hard'] as const).map((d) => {
            const all = problems.filter((p) => p.difficulty === d);
            const done = all.filter((p) => progress[p.id]?.passed).length;
            return (
              <li key={d} className="grid gap-1.5 rounded-md border border-bd p-3">
                <span className="flex items-center justify-between gap-2 text-sm">
                  <DifficultyPill difficulty={d} />
                  <span className="text-t2 tabular-nums">
                    {done}/{all.length}
                  </span>
                </span>
                <span aria-hidden="true" className="block h-1.5 overflow-hidden rounded-full bg-fill">
                  <i className="block h-full rounded-[inherit] bg-pri" style={{ width: `${all.length ? Math.round((done / all.length) * 100) : 0}%` }} />
                </span>
              </li>
            );
          })}
        </ul>
      </section>
      <section aria-label="התקדמות לפי נושא" className="grid gap-2">
        <h3 className="m-0 flex items-center gap-2 text-base font-semibold">
          <BarChart3 aria-hidden="true" className="size-4.5 text-t2" />
          התקדמות לפי נושא
        </h3>
        <ul className="grid-auto m-0 list-none gap-2 p-0 card-lg">
          {byTopic.map(([t, n, done]) => (
            <li key={t} className="grid gap-1.5 rounded-md border border-bd p-3">
              <span className="flex items-center justify-between gap-2 text-sm">
                <span className="min-w-0 truncate font-semibold">{names[t] ?? t.replace(/-/g, ' ')}</span>
                <span className="shrink-0 text-t2 tabular-nums">
                  {done}/{n}
                </span>
              </span>
              <span aria-hidden="true" className="block h-1.5 overflow-hidden rounded-full bg-fill">
                <i className="block h-full rounded-[inherit] bg-pri" style={{ width: `${Math.round((done / n) * 100)}%` }} />
              </span>
            </li>
          ))}
        </ul>
      </section>
      <p className="m-0 text-sm text-t2">בחרו תרגיל מהרשימה בצד. הסינון נשאר כשעוברים בין תרגילים.</p>
    </div>
  );
}
