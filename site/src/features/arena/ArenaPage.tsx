import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Database, Search, SearchX, SlidersHorizontal, Swords, TriangleAlert } from 'lucide-react';
import { AppLink, Button, EmptyState, IconExpand, Ltr, ProgressRing, SegmentedControl, SkeletonBlock } from '@/ui';
import { FilterSheet } from './FilterSheet';
import { ProblemRow } from './ProblemRow';
import { loadArenaProblems, loadTermNames } from './content';
import { prefetchPython } from './pythonHost';
import { useAsync } from './useAsync';
import { prefetchEngine } from './engineHost';
import { applyFilters, DEFAULT_FILTERS, filtersFromParams, filtersToParams, topicCounts, type Filters } from './filters';
import { DIFFICULTY_LABEL } from './problem';
import { useProgress } from './progress';

const filterButton =
  'motion-spring hover-lift flex h-touch min-w-0 items-center gap-2 rounded-full border-0 bg-fill px-4 text-sm font-semibold text-t1 lg:h-ctl';

export default function ArenaPage() {
  const [tick, setTick] = useState(0);
  const [sheet, setSheet] = useState(false);
  const load = useAsync(`list:${tick}`, loadArenaProblems);
  const [names, setNames] = useState<Record<string, string>>({});
  const [params, setParams] = useSearchParams();
  const progress = useProgress();
  const filters = useMemo(() => filtersFromParams(params), [params]);

  useEffect(() => {
    let live = true;
    void loadTermNames().then((n) => live && setNames(n));
    if (filters.lang === 'python') prefetchPython();
    else if (filters.lang === 'sql') prefetchEngine('sqlite');
    return () => {
      live = false;
    };
  }, [filters.lang]);

  const set = (patch: Partial<Filters>) => setParams(filtersToParams({ ...filters, ...patch }), { replace: true });

  if (load.status === 'loading') return <SkeletonBlock lines={6} className="py-6" onRetry={() => setTick((n) => n + 1)} />;
  if (load.status === 'failed')
    return (
      <EmptyState icon={<TriangleAlert />} title="לא הצלחנו לטעון את השאלות" hint="בדקו את החיבור ונסו שוב." action={<Button onClick={() => setTick((n) => n + 1)}>נסה שוב</Button>} />
    );
  const all = load.value;
  const problems = all.filter((p) => p.lang === filters.lang);
  if (all.length === 0) return <EmptyState icon={<Swords />} title="אין עדיין שאלות" hint="השאלות מתווספות עם כל שיעור." />;

  const solvedCount = problems.filter((p) => progress[p.id]?.passed).length;
  const visible = applyFilters(problems, filters, progress, names);
  const topics = topicCounts(problems);
  const nextOpen = problems.find((p) => !progress[p.id]?.passed);
  const label = (t: string) => names[t] ?? t.replace(/-/g, ' ');
  const dirty = JSON.stringify(filters) !== JSON.stringify(DEFAULT_FILTERS);

  const diffLabel = filters.difficulty === 'all' ? 'הכול' : DIFFICULTY_LABEL[filters.difficulty];
  const langLabel = filters.lang === 'python' ? 'Python' : filters.lang === 'git' ? 'Git' : 'SQL';
  const reset = () => setParams(new URLSearchParams(filters.lang === 'sql' ? {} : { l: filters.lang === 'python' ? 'py' : 'git' }), { replace: true });
  const percent = problems.length ? Math.round((solvedCount / problems.length) * 100) : 0;

  return (
    <div className="grid gap-4 pb-6">
      <header className="grid gap-1">
        <h1 className="text-2xl font-semibold lg:text-3xl">{filters.lang === 'python' ? 'זירת ה-Python' : filters.lang === 'git' ? 'זירת ה-Git' : 'זירת ה-SQL'}</h1>
        <p className="max-w-prose text-t2">
          {filters.lang === 'python'
            ? 'שאלות Python בסגנון ראיון, על נתוני פרויקט העמלות. כל שאלה רצה כאן בדפדפן, עם בדיקה אוטומטית שמסבירה מה לא תואם.'
            : filters.lang === 'git'
              ? 'תרגילי Git על טרמינל מדומה בדפדפן. מקבלים ריפו במצב התחלתי ומשימה, מקלידים פקודות, והבדיקה בוחנת את הריפו שנוצר. אפשר לטעות ולהתחיל מחדש.'
              : 'שאלות בסגנון ראיון, על הטבלאות של פרויקט העמלות. כל שאלה רצה כאן בדפדפן, עם בדיקה אוטומטית שמסבירה מה לא תואם.'}
        </p>
      </header>

      <label className="flex h-touch items-center gap-2 rounded-full bg-fill px-4 lg:h-ctl">
        <Search className="size-5 shrink-0 text-t3" aria-hidden="true" />
        <span className="sr-only">חיפוש שאלה</span>
        <input
          type="search"
          value={filters.q}
          onChange={(e) => set({ q: e.target.value })}
          placeholder="חיפוש תרגיל"
          className="min-w-0 flex-1 border-0 bg-transparent text-base text-t1 outline-none placeholder:text-t3"
        />
      </label>

      <SegmentedControl
        label="סטטוס"
        value={filters.status}
        onValueChange={(v) => set({ status: v as Filters['status'] })}
        className="sm:w-full"
        items={[
          { value: 'all', label: 'הכול' },
          { value: 'open', label: 'לפתור' },
          { value: 'done', label: 'נפתרו' },
        ]}
      />

      <div className="grid grid-cols-2 gap-3">
        <button type="button" onClick={() => setSheet(true)} aria-haspopup="dialog" className={filterButton}>
          <SlidersHorizontal className="size-4.5 shrink-0" aria-hidden="true" />
          <span className="truncate">קושי: {diffLabel}</span>
          <IconExpand open={false} className="ms-auto size-4 text-t3" />
        </button>
        <button type="button" onClick={() => setSheet(true)} aria-haspopup="dialog" className={filterButton}>
          <Database className="size-4.5 shrink-0" aria-hidden="true" />
          <span className="truncate">
            נושא: <Ltr>{langLabel}</Ltr>
            {filters.topic !== 'all' && ` · ${label(filters.topic)}`}
          </span>
          <IconExpand open={false} className="ms-auto size-4 text-t3" />
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-t2">
        <ProgressRing small value={percent} label="התקדמות בזירה" />
        <span role="status" className="font-semibold text-t1">
          {visible.length === problems.length ? `${problems.length} תרגילים · נפתרו ${solvedCount}` : `${visible.length} מתוך ${problems.length} תרגילים`}
        </span>
        {nextOpen && (
          <AppLink to={`/arena/${nextOpen.id}`} className="ms-auto font-semibold">
            {solvedCount === 0 ? 'התחילו מתרגיל 1' : `המשיכו מתרגיל ${nextOpen.number}`}
          </AppLink>
        )}
      </div>

      {visible.length === 0 ? (
        <EmptyState
          icon={<SearchX />}
          title="אין תרגילים שמתאימים לסינון"
          hint="נסו להרחיב את הסינון."
          action={dirty ? <Button onClick={() => setParams({}, { replace: true })}>נקה סינון</Button> : undefined}
        />
      ) : (
        <ul className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {visible.map((p) => (
            <li key={p.id} className="flex">
              <ProblemRow
                className="w-full"
                to={`/arena/${p.id}`}
                number={p.number}
                title={p.title}
                difficulty={p.difficulty}
                interview={p.interview}
                solved={Boolean(progress[p.id]?.passed)}
              />
            </li>
          ))}
        </ul>
      )}

      <FilterSheet
        open={sheet}
        onOpenChange={setSheet}
        filters={filters}
        set={set}
        reset={reset}
        count={visible.length}
        topics={topics}
        topicLabel={label}
      />
    </div>
  );
}
