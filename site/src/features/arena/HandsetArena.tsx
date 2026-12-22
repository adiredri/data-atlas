import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { SearchX, Swords, TriangleAlert } from 'lucide-react';
import { AppLink, Button, EmptyState, IsoNode, SearchField, SegmentedControl, SkeletonBlock } from '@/ui';
import { FilterBar, FilterField, ToggleChip } from '@/ui/FilterBar';
import { MapPanel, lineOf } from '@/ui/MapPanel';
import { Cells } from './Cells';
import { ProblemRow } from './ProblemRow';
import { loadTermNames } from './content';
import { useWindowList, type ListLang } from './design';
import { prefetchEngine } from './engineHost';
import { applyFilters, filtersFromParams, filtersToParams, topicCounts, type Filters } from './filters';
import { DIFFICULTY_LABEL, type Difficulty } from './problem';
import { useProgress } from './progress';
import { prefetchPython } from './pythonHost';
import { useHideTopBar } from './usePhoneScreen';

const PAGE = 30;
/** how many topics the filter sheet shows before "more", so the button that closes it stays near */
const TOPICS = 8;
const TITLE: Record<ListLang, string> = { sql: 'זירת ה-SQL', python: 'זירת ה-Python', git: 'זירת ה-Git', cloud: 'זירת הענן', design: 'מקרי תכנון' };

/** The arena on a phone (ADR 0038): search and filter in one row, the subjects, the next exercise, then compact rows. */
export default function HandsetArena() {
  useHideTopBar();
  const [tick, setTick] = useState(0);
  const [more, setMore] = useState({ key: '', n: PAGE });
  const [params, setParams] = useSearchParams();
  const load = useWindowList(`all:${tick}`, params.get('l') === 'design');
  const [names, setNames] = useState<Record<string, string>>({});
  const [allTopics, setAllTopics] = useState(false);
  const progress = useProgress();
  const filters = useMemo(() => filtersFromParams(params), [params]);

  const listed = load.status === 'ready';
  useEffect(() => {
    // the topic names (the whole glossary) and the engine wait until the list is on screen
    if (!listed) return;
    let live = true;
    void loadTermNames().then((n) => live && setNames(n));
    if (filters.lang === 'python') prefetchPython();
    else if (filters.lang === 'sql') prefetchEngine('sqlite');
    return () => {
      live = false;
    };
  }, [filters.lang, listed]);

  const all = useMemo(() => (load.status === 'ready' ? load.value : []), [load]);
  const problems = useMemo(() => all.filter((p) => p.lang === filters.lang), [all, filters.lang]);
  const visible = useMemo(() => applyFilters(problems, filters, progress, names), [problems, filters, progress, names]);
  const topics = useMemo(() => topicCounts(problems), [problems]);

  const set = (patch: Partial<Filters>) => setParams(filtersToParams({ ...filters, ...patch }), { replace: true });
  const reset = () => set({ q: '', status: 'all', difficulty: 'all', topic: 'all', interview: false, module: 'all' });

  if (load.status === 'loading') return <SkeletonBlock lines={6} className="py-6" onRetry={() => setTick((n) => n + 1)} />;
  if (load.status === 'failed')
    return <EmptyState icon={<TriangleAlert />} title="לא הצלחנו לטעון את השאלות" hint="בדקו את החיבור ונסו שוב." action={<Button onClick={() => setTick((n) => n + 1)}>נסה שוב</Button>} />;
  if (all.length === 0) return <EmptyState icon={<Swords />} title="אין עדיין שאלות" hint="השאלות מתווספות עם כל שיעור." />;

  const label = (t: string) => names[t] ?? t.replace(/-/g, ' ');
  const line = lineOf(filters.lang);
  const solved = visible.filter((p) => progress[p.id]?.passed).length;
  const next = visible.find((p) => !progress[p.id]?.passed);
  const search = filtersToParams(filters).toString();
  const keep = search ? `?${search}` : '';
  const active = [filters.status !== 'all', filters.difficulty !== 'all', filters.topic !== 'all', filters.interview, filters.module !== 'all'].filter(Boolean).length;
  const whole = visible.length === problems.length;
  const count = whole ? `${problems.length} תרגילים · נפתרו ${solved}` : `${visible.length} מתוך ${problems.length} תרגילים`;
  const limit = more.key === search ? more.n : PAGE;

  return (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-3 pt-[calc(var(--safe-top)+var(--spacing)*2)]">
      <h1 className="sr-only">{TITLE[filters.lang]}</h1>
      <FilterBar
        id="arena"
        label="סינון תרגילים"
        count={active}
        onClear={reset}
        showLabel={`הצגת ${visible.length} תרגילים`}
        search={<SearchField value={filters.q} onChange={(q) => set({ q })} label="חיפוש שאלה" placeholder="חיפוש תרגיל" />}
      >
        <FilterField label="קושי">
          <SegmentedControl
            label="רמת קושי"
            value={filters.difficulty}
            onValueChange={(v) => set({ difficulty: v as Difficulty | 'all' })}
            items={[{ value: 'all', label: 'הכול' }, ...(['easy', 'medium', 'hard'] as const).map((d) => ({ value: d, label: DIFFICULTY_LABEL[d] }))]}
          />
        </FilterField>
        <FilterField label="מצב">
          <SegmentedControl
            label="סטטוס"
            value={filters.status}
            onValueChange={(v) => set({ status: v as Filters['status'] })}
            items={[
              { value: 'all', label: 'הכול' },
              { value: 'open', label: 'לא פתורים' },
              { value: 'done', label: 'פתורים' },
            ]}
          />
        </FilterField>
        {topics.length > 0 && (
          <FilterField label="נושא">
            <ToggleChip pressed={filters.topic === 'all'} onPressedChange={() => set({ topic: 'all' })}>
              הכול
            </ToggleChip>
            {topics.filter(([t], i) => allTopics || i < TOPICS || t === filters.topic).map(([t, n]) => (
              <ToggleChip key={t} pressed={filters.topic === t} onPressedChange={(on) => set({ topic: on ? t : 'all' })} count={n}>
                {label(t)}
              </ToggleChip>
            ))}
            {!allTopics && topics.length > TOPICS && (
              <button type="button" onClick={() => setAllTopics(true)} className="h-searchbar border-0 bg-transparent px-2 text-sm font-semibold text-pri-ink">
                עוד {topics.length - TOPICS} נושאים
              </button>
            )}
          </FilterField>
        )}
        <FilterField label="עוד">
          <ToggleChip pressed={filters.interview} onPressedChange={(v) => set({ interview: v })}>
            שאלות ראיון
          </ToggleChip>
          {filters.module !== 'all' && (
            <ToggleChip pressed onPressedChange={() => set({ module: 'all' })}>
              רק פרק {filters.module}
            </ToggleChip>
          )}
        </FilterField>
      </FilterBar>

      <SegmentedControl
        label="שפה"
        value={filters.lang}
        onValueChange={(v) => set({ lang: v as ListLang, topic: 'all', module: 'all' })}
        className="w-full [&_[role=radio]]:px-1"
        items={[
          { value: 'sql', label: 'SQL' },
          { value: 'python', label: 'Python' },
          { value: 'git', label: 'Git' },
          { value: 'cloud', label: 'ענן' },
          { value: 'design', label: 'תכנון' },
        ]}
      />

      <MapPanel label="התקדמות בזירה" className="grid gap-3 p-4">
        {next && (
          <div className="flex items-center gap-3">
            <div className="grid min-w-0 flex-1 gap-0.5">
              <span className="text-sm text-t2">{solved === 0 ? 'התרגיל הראשון' : 'התרגיל הבא'}</span>
              <span className="text-base leading-snug font-semibold">
                <IsoNode>{next.title}</IsoNode>
              </span>
            </div>
            <AppLink to={`/arena/${next.id}${keep}`} className="grid h-touch shrink-0 place-items-center rounded-md bg-pri px-5 text-md font-semibold text-on-pri no-underline">
              לפתור
            </AppLink>
          </div>
        )}
        <Cells line={line} total={visible.length} solved={solved} dense />
        <p role="status" aria-label={count} className="m-0 text-sm text-t2">
          <b className="text-t1">{solved}</b> מתוך {visible.length} פתורים{whole ? '' : ` (מתוך ${problems.length} בסך הכול)`}
        </p>
      </MapPanel>

      {visible.length === 0 ? (
        <EmptyState icon={<SearchX />} title="אין תרגילים שמתאימים לסינון" hint="נסו להרחיב את הסינון." action={<Button onClick={reset}>נקה סינון</Button>} />
      ) : (
        <>
          <ul className="m-0 list-none divide-y divide-bd overflow-hidden rounded-xl border border-bd bg-s1 p-0">
            {visible.slice(0, limit).map((p) => (
              <li key={p.id}>
                <ProblemRow
                  {...(p.topics[0] ? { topicLabel: label(p.topics[0]) } : {})}
                  to={`/arena/${p.id}${keep}`}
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
            <Button variant="secondary" className="justify-self-center" onClick={() => setMore({ key: search, n: limit + PAGE })}>
              הצג עוד ({visible.length - limit})
            </Button>
          )}
        </>
      )}
    </div>
  );
}
