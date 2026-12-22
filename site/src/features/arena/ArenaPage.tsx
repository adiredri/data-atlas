import { useEffect, useMemo, useState } from 'react';
import { Navigate, useSearchParams } from 'react-router';
import { Cloud, Code2, Database, GitBranch, Lightbulb, SearchX, SlidersHorizontal, Swords, TriangleAlert } from 'lucide-react';
import { AppLink, Button, cn, EmptyState, IconExpand, ListToolbar, Page, PageHeader, SearchField, SegmentedControl, SkeletonBlock, useDevice, usePhone } from '@/ui';
import { MapPanel, lineOf } from '@/ui/MapPanel';
import { ArenaOverview, ArenaWindow, useArenaFilters } from './ArenaWindow';
import { Cells } from './Cells';
import { FilterSheet } from './FilterSheet';
import HandsetArena from './HandsetArena';
import { ProblemRow } from './ProblemRow';
import { loadArenaList, loadTermNames, peekArenaList } from './content';
import { useWindowList } from './design';
import { firstExercise } from './go';
import { prefetchPython } from './pythonHost';
import { useAsync } from './useAsync';
import { prefetchEngine } from './engineHost';
import { applyFilters, filtersFromParams, filtersToParams, topicCounts, type Filters } from './filters';
import { DIFFICULTY_LABEL } from './problem';
import { useProgress } from './progress';

const PAGE = 30;
const LANG_ICON = { sql: Database, python: Code2, git: GitBranch, cloud: Cloud, design: Lightbulb } as const;

const filterButton =
  'motion-spring hover-lift flex h-touch min-w-0 items-center gap-2 rounded-md border-0 px-4 text-sm font-semibold lg:h-ctl';
// a filter that is set gets a navy ring and tint (round 3), so "which filters are on" does not rest on reading each label
const filterOff = 'bg-fill text-t1';
const filterOn = 'bg-pri-s text-pri-ink ring-2 ring-inset ring-pri';

/** From 1024px the arena is one window (round 4, W3): filters + list in the inner side menu, the chosen exercise in the content. An iPad in portrait keeps the card grid, a phone has its own screen (ADR 0038). */
export default function ArenaPage() {
  const device = useDevice();
  const handset = usePhone();
  if (handset) return <HandsetArena />;
  return device === 'phone' ? <ArenaPhone /> : <ArenaDesktop />;
}

function ArenaDesktop() {
  const [filters] = useArenaFilters();
  const [params] = useSearchParams();
  return (
    <Page kind="split" className="pb-6 lg:pb-0">
      <h1 className="sr-only">זירת התרגול</h1>
      <ArenaWindow bare>{params.get('go') === '1' ? <OpenFirst filters={filters} /> : <ArenaOverview lang={filters.lang} />}</ArenaWindow>
    </Page>
  );
}

/**
 * A link from the path ("לתרגילים בזירה", `?go=1`) lands here: instead of an empty overview the first exercise that is
 * still open (else the first one) in the chosen filters opens at once, inside the same window, so going from the path to
 * an exercise is one continuous move. Only the language and the chapter come from the path; nothing else is filtered.
 */
function OpenFirst({ filters }: { filters: Filters }) {
  const load = useAsync('list:overview', loadArenaList, peekArenaList);
  const [params] = useSearchParams();
  if (load.status === 'loading') return <SkeletonBlock lines={6} />;
  const to = load.status === 'ready' ? firstExercise(`/arena?${params.toString()}`) : undefined;
  return to ? <Navigate to={to} replace /> : <ArenaOverview lang={filters.lang} />;
}

function ArenaPhone() {
  const [tick, setTick] = useState(0);
  const [sheet, setSheet] = useState(false);
  const [more, setMore] = useState({ key: '', n: PAGE });
  const [params, setParams] = useSearchParams();
  const load = useWindowList(`all:${tick}`, params.get('l') === 'design');
  const [names, setNames] = useState<Record<string, string>>({});
  const progress = useProgress();
  const filters = useMemo(() => filtersFromParams(params), [params]);

  const listed = load.status === 'ready';
  useEffect(() => {
    // the topic names (the whole glossary) and the engine wait until the list is on screen, so they do not slow it down
    if (!listed) return;
    let live = true;
    void loadTermNames().then((n) => live && setNames(n));
    if (filters.lang === 'python') prefetchPython();
    else if (filters.lang === 'sql') prefetchEngine('sqlite');
    return () => {
      live = false;
    };
  }, [filters.lang, listed]);

  const set = (patch: Partial<Filters>) => setParams(filtersToParams({ ...filters, ...patch }), { replace: true });

  if (load.status === 'loading') return <SkeletonBlock lines={6} className="py-6" onRetry={() => setTick((n) => n + 1)} />;
  if (load.status === 'failed')
    return (
      <EmptyState
        icon={<TriangleAlert />}
        title="לא הצלחנו לטעון את השאלות"
        hint="בדקו את החיבור ונסו שוב."
        action={<Button onClick={() => setTick((n) => n + 1)}>נסה שוב</Button>}
      />
    );
  const all = load.value;
  const problems = all.filter((p) => p.lang === filters.lang);
  if (all.length === 0) return <EmptyState icon={<Swords />} title="אין עדיין שאלות" hint="השאלות מתווספות עם כל שיעור." />;

  const solvedCount = problems.filter((p) => progress[p.id]?.passed).length;
  const visible = applyFilters(problems, filters, progress, names);
  const topics = topicCounts(problems);
  const nextOpen = problems.find((p) => !progress[p.id]?.passed);
  const label = (t: string) => names[t] ?? t.replace(/-/g, ' ');
  const filtered = filters.q.trim() !== '' || filters.status !== 'all' || filters.difficulty !== 'all' || filters.topic !== 'all' || filters.interview || filters.module !== 'all';

  const diffLabel = filters.difficulty === 'all' ? 'הכול' : DIFFICULTY_LABEL[filters.difficulty];
  const reset = () => setParams(new URLSearchParams(filters.lang === 'sql' ? {} : { l: filters.lang === 'python' ? 'py' : filters.lang }), { replace: true });

  const key = params.toString();
  const limit = more.key === key ? more.n : PAGE;
  const LangIcon = LANG_ICON[filters.lang];
  const line = lineOf(filters.lang);
  const count = visible.length === problems.length ? `${problems.length} תרגילים · נפתרו ${solvedCount}` : `${visible.length} מתוך ${problems.length} תרגילים`;

  return (
    <Page kind="list" className="pb-6">
      <PageHeader
        hideTitleOnPhone
        title={filters.lang === 'python' ? 'זירת ה-Python' : filters.lang === 'git' ? 'זירת ה-Git' : filters.lang === 'cloud' ? 'זירת הענן' : filters.lang === 'design' ? 'מקרי תכנון' : 'זירת ה-SQL'}
        lead={
          filters.lang === 'design'
            ? 'מקרי תכנון לארכיטקטים ולמנהלים: קוראים את המקרה, חושבים לבד, ורק אז פותחים את הפתרון. בלי מנוע ובלי הרצה.'
            : filters.lang === 'python'
            ? 'שאלות Python בסגנון ראיון, על נתוני פרויקט העמלות, עם בדיקה אוטומטית שמסבירה מה לא תואם.'
            : filters.lang === 'git'
              ? 'תרגילי Git על טרמינל מדומה בדפדפן: מקבלים ריפו ומשימה, מקלידים פקודות, והבדיקה בוחנת את התוצאה.'
              : filters.lang === 'cloud'
                ? 'תרגילי ענן על סימולטור בדפדפן, בלי חשבון ובלי עלות: הרשאות IAM, רשתות, עלויות, תשתית כקוד, Kubernetes ו-CI. הבדיקה בוחנת את הקבצים שכתבתם.'
              : 'שאלות בסגנון ראיון, על הטבלאות של פרויקט העמלות, עם בדיקה אוטומטית שמסבירה מה לא תואם.'
        }
      />

      <ListToolbar className="gap-x-3 gap-y-2.5">
        <SearchField className="sm:w-72" value={filters.q} onChange={(q) => set({ q })} label="חיפוש שאלה" placeholder="חיפוש תרגיל" />
        <SegmentedControl
          label="שפה"
          value={filters.lang}
          onValueChange={(v) => set({ lang: v as Filters['lang'], topic: 'all', module: 'all' })}
          className="max-sm:w-full max-sm:[&_[role=radio]]:px-1.5"
          items={[
            { value: 'sql', label: 'SQL' },
            { value: 'python', label: 'Python' },
            { value: 'git', label: 'Git' },
            { value: 'cloud', label: 'ענן' },
            { value: 'design', label: 'תכנון' },
          ]}
        />
        <button type="button" onClick={() => setSheet(true)} aria-haspopup="dialog" className={cn(filterButton, filters.difficulty !== 'all' ? filterOn : filterOff)}>
          <SlidersHorizontal className="size-4.5 shrink-0" aria-hidden="true" />
          <span className="truncate">קושי: {diffLabel}</span>
          <IconExpand open={false} className="ms-auto size-4 text-t3" />
        </button>
        <button
          type="button"
          onClick={() => setSheet(true)}
          aria-haspopup="dialog"
          className={cn(filterButton, filters.topic !== 'all' || filters.module !== 'all' ? filterOn : filterOff)}
        >
          <LangIcon className="size-4.5 shrink-0" aria-hidden="true" />
          <span className="truncate">
            נושא: {filters.topic === 'all' ? 'הכול' : label(filters.topic)}
          </span>
          <IconExpand open={false} className="ms-auto size-4 text-t3" />
        </button>
        {filtered && visible.length > 0 && (
          <Button variant="quiet" size="sm" onClick={reset}>
            נקה סינון
          </Button>
        )}
      </ListToolbar>

      <MapPanel label="התקדמות בזירה" className="grid gap-3 p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <p role="status" aria-label={count} className="m-0 text-lg font-bold">
            {visible.length === problems.length ? `${solvedCount} מתוך ${problems.length} פתורים` : `${visible.length} מתוך ${problems.length} תרגילים`}
          </p>
          {nextOpen && (
            <AppLink to={`/arena/${nextOpen.id}`} className="font-semibold">
              {solvedCount === 0 ? 'התחילו מתרגיל 1' : `המשיכו מתרגיל ${nextOpen.number}`}
            </AppLink>
          )}
        </div>
        <Cells line={line} total={visible.length} solved={visible.filter((p) => progress[p.id]?.passed).length} dense={visible.length > 100} />
      </MapPanel>

      {visible.length === 0 ? (
        <EmptyState
          icon={<SearchX />}
          title="אין תרגילים שמתאימים לסינון"
          hint="נסו להרחיב את הסינון."
          action={filtered ? <Button onClick={reset}>נקה סינון</Button> : undefined}
        />
      ) : (
        <>
          <ul className="m-0 grid list-none gap-0.5 rounded-xl border border-bd bg-s1 p-1.5">
            {visible.slice(0, limit).map((p) => (
              <li key={p.id}>
                <ProblemRow
                  {...(p.topics[0] ? { topicLabel: label(p.topics[0]) } : {})}
                  to={`/arena/${p.id}`}
                  title={p.title}
                  difficulty={p.difficulty}
                  interview={p.interview}
                  solved={Boolean(progress[p.id]?.passed)}
                  line={line}
                />
              </li>
            ))}
          </ul>
          {visible.length > limit && (
            <div className="flex justify-center">
              <Button variant="secondary" onClick={() => setMore({ key, n: limit + PAGE })}>
                הצג עוד ({visible.length - limit})
              </Button>
            </div>
          )}
        </>
      )}

      <FilterSheet open={sheet} onOpenChange={setSheet} filters={filters} set={set} reset={reset} count={visible.length} topics={topics} topicLabel={label} />
    </Page>
  );
}
