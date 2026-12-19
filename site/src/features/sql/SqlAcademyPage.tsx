import { useState } from "react";
import {
  Check,
  Code2,
  Database,
  FileCode2,
  Play,
  TriangleAlert,
} from "lucide-react";
import {
  AppLink,
  Button,
  EmptyState,
  IconEnter,
  IconExpand,
  IsoNode,
  Page,
  ProgressRing,
  SkeletonBlock,
  useMediaQuery,
} from "@/ui";
import { InnerSideMenu, type SideItem } from "@/ui/InnerSideMenu";
import { Panel, WindowPane } from "@/ui/Panel";
import { cn } from "@/ui/cn";
import { useProgress as useLessonProgress } from "../lesson/progress";
import { loadModules, loadSqlProblems, type ModuleDoc } from "../arena/content";
import { useAsync } from "../arena/useAsync";
import { useProgress } from "../arena/progress";
import type { ArenaSummary } from "../arena/problem";

/** From 1024px the academy is a window-tall side menu (chapters, lessons) beside the chapter's containers; below it each chapter opens in place. */
const MASTER_DETAIL = "(min-width: 64rem)";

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
  icon: "database" | "code";
}

export const SQL_ACADEMY: AcademyConfig = {
  id: "sql",
  title: "אקדמיית SQL",
  intro:
    "מ-SELECT ראשון ועד רמת Data Engineer, בשש רמות. כל שיעור מסביר רעיון אחד על הטבלאות של פרויקט העמלות, ונותן תרגילים שנבדקים אוטומטית.",
  modules: SQL_MODULE,
  loadProblems: loadSqlProblems,
  arenaQuery: "",
  unit: "רמה",
  icon: "database",
};

/** The module title starts with the academy name and level ("אקדמיית SQL, רמה 1: יסודות"); a row needs only the part after the colon. */
export function shortTitle(t: string): string {
  const i = t.indexOf(":");
  return i > 0 && i < t.length - 1 ? t.slice(i + 1).trim() : t;
}

async function loadAcademy(
  cfg: AcademyConfig,
): Promise<{ modules: ModuleDoc[]; problems: ArenaSummary[] }> {
  const [modules, problems] = await Promise.all([
    loadModules(),
    cfg.loadProblems().catch(() => [] as ArenaSummary[]),
  ]);
  return {
    modules: modules
      .filter((m) => cfg.modules.test(m.id))
      .sort((a, b) => a.order - b.order),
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
  const wide = useMediaQuery(MASTER_DETAIL);
  const data = useAsync(`academy:${config.id}:${tick}`, () =>
    loadAcademy(config),
  );
  const progress = useProgress();
  const lessons = useLessonProgress();

  if (data.status === "loading")
    return (
      <SkeletonBlock
        lines={6}
        className="py-6"
        onRetry={() => setTick((n) => n + 1)}
      />
    );
  if (data.status === "failed")
    return (
      <EmptyState
        icon={<TriangleAlert />}
        title="לא הצלחנו לטעון את האקדמיה"
        hint="בדקו את החיבור ונסו שוב."
        action={<Button onClick={() => setTick((n) => n + 1)}>נסה שוב</Button>}
      />
    );
  const { modules, problems } = data.value;
  const Icon = config.icon === "code" ? Code2 : Database;
  if (modules.length === 0)
    return (
      <EmptyState
        icon={config.icon === "code" ? <FileCode2 /> : <Database />}
        title="האקדמיה עוד בבנייה"
        hint="השיעורים הראשונים בדרך."
      />
    );

  const totalSolved = problems.filter((p) => progress[p.id]?.passed).length;
  const allLessons = modules.flatMap((m) => m.lesson_index);
  const doneLessons = allLessons.filter(
    (l) => lessons.lessons[l.id]?.completed,
  ).length;
  const percent = allLessons.length
    ? Math.round((doneLessons / allLessons.length) * 100)
    : 0;
  const nextLesson =
    allLessons.find((l) => !lessons.lessons[l.id]?.completed) ?? allLessons[0];

  const chapters: Chapter[] = modules.map((m, index) => {
    const total = m.lesson_index.length;
    const done = m.lesson_index.filter(
      (l) => lessons.lessons[l.id]?.completed,
    ).length;
    return {
      m,
      index,
      total,
      done,
      pct: total ? Math.round((done / total) * 100) : 0,
      finished: total > 0 && done === total,
      mine: problems.filter((p) =>
        p.lessons.some((l) => l.startsWith(`${m.id}-`)),
      ),
    };
  });
  const lessonRows = {
    problems,
    progress,
    lessons: lessons.lessons,
  } satisfies RowData;
  /** beside the details panel one chapter is always selected: the one the next lesson is in */
  const selectedId =
    open ??
    chapters.find((c) => c.m.lesson_index.some((l) => l.id === nextLesson?.id))
      ?.m.id ??
    chapters[0]!.m.id;

  if (wide) {
    const sel = chapters.find((c) => c.m.id === selectedId)!;
    const items: SideItem[] = chapters.map((c) => ({
      id: c.m.id,
      label: shortTitle(c.m.title_he),
      icon: c.finished ? <Check strokeWidth={3} /> : <Icon />,
      badge: `${c.done}/${c.total}`,
      children: c.m.lesson_index.map((l) => ({
        id: l.id,
        label: l.title_he,
        to: `/lesson/${l.id}`,
        badge: lessons.lessons[l.id]?.completed ? (
          <Check
            aria-label="הושלם"
            className="size-3.5 text-ok"
            strokeWidth={3}
          />
        ) : undefined,
      })),
    }));
    return (
      <>
        <h1 className="sr-only">{config.title}</h1>
        <WindowPane
          bare
          contentClassName="cq"
          contentLabel={`פרטי ${config.unit}`}
          menu={
            <InnerSideMenu
              id={`academy-${config.id}`}
              label={config.title}
              items={items}
              activeId={selectedId}
              onSelect={(id) =>
                chapters.some((c) => c.m.id === id) && setOpen(id)
              }
            />
          }
        >
          <div className="grid items-start gap-4 pb-1 grid-cols-[minmax(0,1fr)] cq-wide:grid-cols-[minmax(0,1fr)_var(--container-tip)]">
            <Panel
              title={<IsoNode>{shortTitle(sel.m.title_he)}</IsoNode>}
              icon={<Icon />}
              info={<IsoNode>{sel.m.summary}</IsoNode>}
              actions={
                <ProgressRing
                  small
                  value={sel.pct}
                  label={`התקדמות ב${config.unit} ${sel.index + 1}`}
                />
              }
              className="cq-wide:col-start-1"
            >
              <p className="mb-3 text-sm font-semibold text-t2">
                {config.unit} {sel.index + 1} · {sel.done} מתוך {sel.total}{" "}
                שיעורים
              </p>
              <p className="mb-3 max-w-prose text-base text-t2">
                <IsoNode>{sel.m.summary}</IsoNode>
              </p>
              <LessonRows c={sel} data={lessonRows} />
              <ArenaLink c={sel} config={config} className="pt-3" />
            </Panel>
            <Panel
              title={config.title}
              icon={<Icon />}
              info={config.intro}
              infoLabel={`עוד על ${config.title}`}
              className="cq-wide:col-start-2 cq-wide:row-start-1"
            >
              <div className="flex items-center gap-3">
                <ProgressRing
                  value={percent}
                  label={`התקדמות ב${config.title}`}
                />
                <p className="min-w-0 flex-1 text-sm text-t2">
                  {modules.length} {config.unit === "רמה" ? "פרקים" : "חלקים"} ·{" "}
                  {doneLessons} מתוך {allLessons.length} שיעורים
                </p>
              </div>
              <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-t2">
                <span>
                  נפתרו {totalSolved} מתוך {problems.length} תרגילים
                </span>
                <AppLink
                  to={`/arena${config.arenaQuery}`}
                  className="font-semibold"
                >
                  לכל הזירה
                </AppLink>
              </p>
              {nextLesson && (
                <AppLink
                  to={`/lesson/${nextLesson.id}`}
                  className="mt-3 inline-block no-underline"
                >
                  <Button
                    variant="secondary"
                    tabIndex={-1}
                    icon={
                      <Play
                        className="size-3.5 fill-current"
                        aria-hidden="true"
                      />
                    }
                  >
                    להמשיך לתרגל
                  </Button>
                </AppLink>
              )}
            </Panel>
          </div>
        </WindowPane>
      </>
    );
  }

  return (
    <Page kind="list" className="gap-5 pb-6">
      <header className="grid gap-3 rounded-xl border border-bd bg-s1 p-4 shadow-1 lg:grid-cols-[minmax(0,var(--container-aside))_minmax(0,1fr)] lg:items-center lg:gap-x-8 lg:gap-y-4 lg:px-6">
        <div className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className="grid size-14 shrink-0 place-items-center rounded-lg bg-sys-indigo text-on-sys"
          >
            <Icon className="size-7" />
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="text-xl font-semibold lg:text-2xl">
              {config.title}
            </h1>
            <p className="text-sm text-t2">
              {modules.length} {config.unit === "רמה" ? "פרקים" : "חלקים"} ·{" "}
              {doneLessons} מתוך {allLessons.length} שיעורים
            </p>
          </div>
          <ProgressRing value={percent} label={`התקדמות ב${config.title}`} />
        </div>
        <p className="max-w-prose text-sm text-t2 lg:text-base">
          {config.intro}
        </p>
        <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2 lg:col-span-full lg:border-t lg:border-bd lg:pt-4">
          <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-t2">
            <span>
              נפתרו {totalSolved} מתוך {problems.length} תרגילים
            </span>
            <AppLink
              to={`/arena${config.arenaQuery}`}
              className="font-semibold"
            >
              לכל הזירה
            </AppLink>
          </p>
          {nextLesson && (
            <AppLink
              to={`/lesson/${nextLesson.id}`}
              className="ms-auto no-underline"
            >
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
          {config.unit === "רמה" ? "פרקים" : "חלקים"}
        </h2>
        <ol className="m-0 grid list-none gap-3 p-0">
          {chapters.map((c) => {
            const isOpen = open === c.m.id;
            return (
              <li
                key={c.m.id}
                className="overflow-hidden rounded-lg border border-bd bg-s1"
              >
                <ChapterButton
                  c={c}
                  Icon={Icon}
                  config={config}
                  expanded={isOpen}
                  controls={`lvl-${c.m.id}`}
                  onClick={() => setOpen(isOpen ? null : c.m.id)}
                />
                <div
                  id={`lvl-${c.m.id}`}
                  hidden={!isOpen}
                  className="grid gap-1 border-t border-bd bg-fill-2 p-3"
                >
                  <p className="px-2 text-sm text-t2">
                    <IsoNode>{c.m.summary}</IsoNode>
                  </p>
                  <LessonRows c={c} data={lessonRows} />
                  <ArenaLink c={c} config={config} className="px-2 pt-1" />
                </div>
              </li>
            );
          })}
        </ol>
      </section>
    </Page>
  );
}

interface Chapter {
  m: ModuleDoc;
  index: number;
  total: number;
  done: number;
  pct: number;
  finished: boolean;
  /** the arena problems that belong to this chapter */
  mine: ArenaSummary[];
}

interface RowData {
  problems: ArenaSummary[];
  progress: ReturnType<typeof useProgress>;
  lessons: ReturnType<typeof useLessonProgress>["lessons"];
}

/** A chapter row: icon, title, status in words, ring. It expands in place (phone) or selects the details panel (wide). */
function ChapterButton({
  c,
  Icon,
  config,
  expanded,
  pressed,
  controls,
  onClick,
}: {
  c: Chapter;
  Icon: typeof Database;
  config: AcademyConfig;
  expanded?: boolean;
  pressed?: boolean;
  controls: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-expanded={expanded}
      aria-pressed={pressed}
      aria-controls={controls}
      onClick={onClick}
      className={cn(
        "sel-mark flex min-h-touch w-full items-center gap-3 border-0 p-3 text-start text-t1",
        pressed ? "bg-pri-s" : "bg-transparent",
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "grid size-11 shrink-0 place-items-center rounded-md text-on-sys",
          c.finished ? "bg-sys-green" : "bg-sys-indigo",
        )}
      >
        {c.finished ? (
          <Check className="size-6" strokeWidth={3} />
        ) : (
          <Icon className="size-5.5" />
        )}
      </span>
      <span className="grid min-w-0 flex-1">
        <span className="text-md font-semibold leading-snug">
          <IsoNode>{shortTitle(c.m.title_he)}</IsoNode>
        </span>
        <span className="text-sm text-t2">
          {c.finished ? "הושלם" : c.done > 0 ? "בתהליך" : "עוד לא התחלת"}
        </span>
      </span>
      <ProgressRing
        small
        value={c.pct}
        label={`התקדמות ב${config.unit} ${c.index + 1}`}
      />
      {expanded !== undefined && (
        <IconExpand open={expanded} className="size-5 shrink-0 text-t3" />
      )}
    </button>
  );
}

/** The lessons of one chapter, in order: title, minutes and solved exercises. */
function LessonRows({ c, data }: { c: Chapter; data: RowData }) {
  return (
    <ol className="m-0 grid list-none gap-x-6 gap-y-0.5 p-0 cq-wide:grid-cols-2">
      {c.m.lesson_index.map((l) => {
        const exercises = data.problems.filter((p) => p.lessons.includes(l.id));
        const solved = exercises.filter(
          (p) => data.progress[p.id]?.passed,
        ).length;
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
              <span className="flex shrink-0 items-center gap-2 text-sm text-t2">
                {l.minutes} דק׳
                {exercises.length > 0
                  ? ` · ${solved}/${exercises.length} תרגילים`
                  : ""}
                {data.lessons[l.id]?.completed && (
                  <Check
                    aria-label="הושלם"
                    className="size-4 text-ok"
                    strokeWidth={3}
                  />
                )}
                <IconEnter className="size-4 text-t3" />
              </span>
            </AppLink>
          </li>
        );
      })}
    </ol>
  );
}

function ArenaLink({
  c,
  config,
  className,
}: {
  c: Chapter;
  config: AcademyConfig;
  className?: string;
}) {
  if (c.mine.length === 0) return null;
  return (
    <div className={className}>
      <AppLink
        to={`/arena?${config.arenaQuery ? `${config.arenaQuery.slice(1)}&` : ""}m=${c.m.id}`}
        className="no-underline"
      >
        <Button variant="secondary" size="sm" tabIndex={-1}>
          תרגלו את ה{config.unit} {c.index + 1} בזירה ({c.mine.length})
        </Button>
      </AppLink>
    </div>
  );
}
