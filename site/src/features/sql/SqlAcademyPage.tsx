import { useState } from 'react';
import { Check, Code2, Database, FileCode2, Play, TriangleAlert } from 'lucide-react';
import { AppLink, Button, EmptyState, IconEnter, IconExpand, IsoNode, Page, ProgressRing, SkeletonBlock } from '@/ui';
import { cn } from '@/ui/cn';
import { useProgress as useLessonProgress } from '../lesson/progress';
import { loadModules, loadSqlProblems, type ModuleDoc } from '../arena/content';
import { useAsync } from '../arena/useAsync';
import { useProgress } from '../arena/progress';
import type { ArenaSummary } from '../arena/problem';

/** The six SQL levels are modules m20 to m25 of the content. */
export const SQL_MODULE = /^m2[0-5]$/;

/** What differs between the academies that share this page (SQL, Python). */
export interface AcademyConfig {
  id: string;
  title: string;
  intro: string;
  /** which modules belong to the academy */
  modules: RegExp;
  loadProblems: () => Promise<ArenaSummary[]>;
  /** the arena's language switch value for the "all problems" link */
  arenaQuery: string;
  /** what a module is called: רמה (level) or חלק (part) */
  unit: string;
  icon: 'database' | 'code';
}

export const SQL_ACADEMY: AcademyConfig = {
  id: 'sql',
  title: 'אקדמיית SQL',
  intro: 'מ-SELECT ראשון ועד רמת Data Engineer, בשש רמות. כל שיעור מסביר רעיון אחד על הטבלאות של פרויקט העמלות, ונותן תרגילים שנבדקים אוטומטית.',
  modules: SQL_MODULE,
  loadProblems: loadSqlProblems,
  arenaQuery: '',
  unit: 'רמה',
  icon: 'database',
};

/** The module title starts with the academy name and level ("אקדמיית SQL, רמה 1: יסודות"); a row needs only the part after the colon. */
export function shortTitle(t: string): string {
  const i = t.indexOf(':');
  return i > 0 && i < t.length - 1 ? t.slice(i + 1).trim() : t;
}

async function loadAcademy(cfg: AcademyConfig): Promise<{ modules: ModuleDoc[]; problems: ArenaSummary[] }> {
  const [modules, problems] = await Promise.all([loadModules(), cfg.loadProblems().catch(() => [] as ArenaSummary[])]);
  return {
    modules: modules.filter((m) => cfg.modules.test(m.id)).sort((a, b) => a.order - b.order),
    problems,
  };
}

export default function SqlAcademyPage() {
  return <Academy config={SQL_ACADEMY} />;
}

/** The academy page (board P-13): a summary card with the overall ring, then one row per level that opens in place. */
export function Academy({ config }: { config: AcademyConfig }) {
  const [tick, setTick] = useState(0);
  const [open, setOpen] = useState<string | null>(null);
  const data = useAsync(`academy:${config.id}:${tick}`, () => loadAcademy(config));
  const progress = useProgress();
  const lessons = useLessonProgress();

  if (data.status === 'loading') return <SkeletonBlock lines={6} className="py-6" onRetry={() => setTick((n) => n + 1)} />;
  if (data.status === 'failed')
    return (
      <EmptyState
        icon={<TriangleAlert />}
        title="לא הצלחנו לטעון את האקדמיה"
        hint="בדקו את החיבור ונסו שוב."
        action={<Button onClick={() => setTick((n) => n + 1)}>נסה שוב</Button>}
      />
    );
  const { modules, problems } = data.value;
  const Icon = config.icon === 'code' ? Code2 : Database;
  if (modules.length === 0)
    return <EmptyState icon={config.icon === 'code' ? <FileCode2 /> : <Database />} title="האקדמיה עוד בבנייה" hint="השיעורים הראשונים בדרך." />;

  const totalSolved = problems.filter((p) => progress[p.id]?.passed).length;
  const allLessons = modules.flatMap((m) => m.lesson_index);
  const doneLessons = allLessons.filter((l) => lessons.lessons[l.id]?.completed).length;
  const percent = allLessons.length ? Math.round((doneLessons / allLessons.length) * 100) : 0;
  const nextLesson = allLessons.find((l) => !lessons.lessons[l.id]?.completed) ?? allLessons[0];

  return (
    <Page kind="list" className="gap-5 pb-6">
      <header className="grid gap-3 rounded-xl border border-bd bg-s1 p-4 shadow-1 lg:grid-cols-[minmax(0,var(--container-aside))_minmax(0,1fr)_auto] lg:items-center lg:gap-x-8 lg:px-6">
        <div className="flex items-center gap-3">
          <span aria-hidden="true" className="grid size-14 shrink-0 place-items-center rounded-lg bg-sys-indigo text-on-sys">
            <Icon className="size-7" />
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="text-xl font-semibold lg:text-2xl">{config.title}</h1>
            <p className="text-sm text-t2">
              {modules.length} {config.unit === 'רמה' ? 'פרקים' : 'חלקים'} · {doneLessons} מתוך {allLessons.length} שיעורים
            </p>
          </div>
          <ProgressRing value={percent} label={`התקדמות ב${config.title}`} />
        </div>
        <p className="max-w-prose text-sm text-t2 lg:text-base">{config.intro}</p>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 lg:flex-nowrap lg:gap-x-5">
          <div className="grid gap-1">
            <span className="text-sm text-t2">
              נפתרו {totalSolved} מתוך {problems.length} תרגילים
            </span>
            <AppLink to={`/arena${config.arenaQuery}`} className="text-sm font-semibold">
              לכל הזירה
            </AppLink>
          </div>
          {nextLesson && (
            <AppLink to={`/lesson/${nextLesson.id}`} className="ms-auto no-underline lg:ms-0">
              <Button
                variant="secondary"
                tabIndex={-1}
                icon={
                  <span className="grid size-6 place-items-center rounded-full bg-pri-m">
                    <Play className="size-3 fill-current" aria-hidden="true" />
                  </span>
                }
              >
                להמשיך לתרגל
              </Button>
            </AppLink>
          )}
        </div>
      </header>

      <section aria-labelledby="levels" className="grid gap-2">
        <h2 id="levels" className="px-2 text-sm font-semibold text-t2">
          {config.unit === 'רמה' ? 'פרקים' : 'חלקים'}
        </h2>
        <ol className="grid-auto m-0 list-none gap-3 p-0 card-min-xl">
          {modules.map((m, i) => {
            const mine = problems.filter((p) => p.lessons.some((l) => l.startsWith(`${m.id}-`)));
            const total = m.lesson_index.length;
            const done = m.lesson_index.filter((l) => lessons.lessons[l.id]?.completed).length;
            const pct = total ? Math.round((done / total) * 100) : 0;
            const finished = total > 0 && done === total;
            const isOpen = open === m.id;
            return (
              <li key={m.id} className="overflow-hidden rounded-lg border border-bd bg-s1">
                <button
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={`lvl-${m.id}`}
                  onClick={() => setOpen(isOpen ? null : m.id)}
                  className="flex min-h-touch w-full items-center gap-3 border-0 bg-transparent p-3 text-start text-t1"
                >
                  <span
                    aria-hidden="true"
                    className={cn('grid size-11 shrink-0 place-items-center rounded-md text-on-sys', finished ? 'bg-sys-green' : 'bg-sys-indigo')}
                  >
                    {finished ? <Check className="size-6" strokeWidth={3} /> : <Icon className="size-5.5" />}
                  </span>
                  <span className="grid min-w-0 flex-1">
                    <span className="text-md font-semibold leading-snug">
                      <IsoNode>{shortTitle(m.title_he)}</IsoNode>
                    </span>
                    <span className="text-sm text-t2">{finished ? 'הושלם' : done > 0 ? 'בתהליך' : 'עוד לא התחלת'}</span>
                  </span>
                  <ProgressRing small value={pct} label={`התקדמות ב${config.unit} ${i + 1}`} />
                  <IconExpand open={isOpen} className="size-5 shrink-0 text-t3" />
                </button>
                <div id={`lvl-${m.id}`} hidden={!isOpen} className="grid gap-1 border-t border-bd bg-fill-2 p-3">
                  <p className="px-2 text-sm text-t2">
                    <IsoNode>{m.summary}</IsoNode>
                  </p>
                  <ol className="m-0 grid list-none gap-0.5 p-0">
                    {m.lesson_index.map((l) => {
                      const exercises = problems.filter((p) => p.lessons.includes(l.id));
                      const solved = exercises.filter((p) => progress[p.id]?.passed).length;
                      return (
                        <li key={l.id}>
                          <AppLink
                            to={`/lesson/${l.id}`}
                            className="flex min-h-touch items-center justify-between gap-3 rounded-md px-2 py-1.5 text-t1 no-underline hover:bg-fill lg:min-h-ctl"
                          >
                            <span className="min-w-0">
                              <span className="me-2 text-t2">{l.order}.</span>
                              <IsoNode>{l.title_he}</IsoNode>
                            </span>
                            <span className="flex shrink-0 items-center gap-2 text-xs text-t2">
                              {l.minutes} דק׳
                              {exercises.length > 0 ? ` · ${solved}/${exercises.length} תרגילים` : ''}
                              <IconEnter className="size-4 text-t3" />
                            </span>
                          </AppLink>
                        </li>
                      );
                    })}
                  </ol>
                  {mine.length > 0 && (
                    <div className="px-2 pt-1">
                      <AppLink to={`/arena?${config.arenaQuery ? `${config.arenaQuery.slice(1)}&` : ''}m=${m.id}`} className="no-underline">
                        <Button variant="secondary" size="sm" tabIndex={-1}>
                          תרגלו את ה{config.unit} {i + 1} בזירה ({mine.length})
                        </Button>
                      </AppLink>
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      </section>
    </Page>
  );
}
