import { Suspense, useEffect, useMemo, useRef } from "react";
import { useSearchParams } from "react-router";
import {
  BookX,
  Check,
  ChevronLeft,
  ChevronRight,
  Info,
  ListOrdered,
  Undo2,
} from "lucide-react";
import {
  AppLink,
  Button,
  Chip,
  EmptyState,
  IconBack,
  IconEnter,
  IconForward,
  IsoNode,
  Ltr,
  PhoneNavBar,
  SegmentedControl,
  SkeletonBlock,
  cn,
  useDevice,
} from "@/ui";
import { Surface } from "@/ui/kit";
import { InnerSideMenu, type SideItem } from "@/ui/InnerSideMenu";
import { Panel, WindowPane } from "@/ui/Panel";
import { ArchitectQuestion } from "./Architect";
import { BugHunt } from "./BugHunt";
import { content } from "./content";
import { useAsync } from "./hooks";
import { lessonSequence, mergeModules, neighbours } from "./order";
import {
  BeforeYouStart,
  CodeRefs,
  ConceptSection,
  ExerciseCard,
  RoleLens,
  SectionShell,
} from "./Parts";
import { Prose } from "./Prose";
import { Quiz } from "./Quiz";
import { progress, useProgress } from "./progress";
import { WIDGETS } from "./widgets";
import { NoteTools } from "@/features/progress/NoteTools";
import { LessonDiscussion } from "@/features/social/ProblemSocial";
import { SqlLessonWidget } from "./widgets/SqlLessonWidget";
import { PyLessonWidget } from "./widgets/PyLessonWidget";
import { GitLessonWidget } from "./widgets/GitLessonWidget";
import type { Lesson } from "./types";

/** Which part of the lesson is open: `?part=` takes a number (1..N) or a section id such as `quiz`; without it the lesson opens where the learner stopped. */
function usePart(
  lesson: Lesson,
  started: number,
): [number, (n: number) => void] {
  const [params, setParams] = useSearchParams();
  const n = lesson.sections.length;
  const raw = params.get("part");
  const byId = raw ? lesson.sections.findIndex((s) => s.id === raw) + 1 : 0;
  const asNum = raw && /^\d+$/.test(raw) ? Number(raw) : 0;
  const part = Math.min(n, Math.max(1, byId || asNum || started || 1));
  const set = (next: number) => {
    setParams(
      (p) => {
        const q = new URLSearchParams(p);
        q.set("part", String(Math.min(n, Math.max(1, next))));
        return q;
      },
      { replace: true },
    );
  };
  return [part, set];
}

/** The title for the narrow phone bar: the part before the first colon or dash, so it fits on one line. */
export function shortTitle(t: string): string {
  const head = t.split(/\s[-–—]\s|:\s/)[0]!.trim();
  return head.length >= 6 ? head : t;
}

/** The lesson's parts as one segmented bar. A finished part is navy, the open one is half-filled, every part is a button. */
function PartBar({
  labels,
  part,
  onGo,
}: {
  labels: string[];
  part: number;
  onGo: (n: number) => void;
}) {
  return (
    <ol
      aria-label={`חלק ${part} מתוך ${labels.length} בשיעור`}
      className="m-0 flex list-none gap-1 p-0"
    >
      {labels.map((label, i) => {
        const n = i + 1;
        return (
          <li key={n} className="flex-1">
            <button
              type="button"
              onClick={() => onGo(n)}
              aria-current={n === part ? "step" : undefined}
              aria-label={`חלק ${n}: ${label}`}
              className="group grid h-4 w-full items-center"
            >
              <i
                className={cn(
                  "block h-1.5 rounded-full motion-state transition-colors",
                  n < part
                    ? "bg-pri"
                    : n === part
                      ? "bg-[linear-gradient(270deg,var(--pri)_50%,var(--pri-m)_50%)]"
                      : "bg-fill group-hover:bg-pri-m",
                )}
              />
            </button>
          </li>
        );
      })}
    </ol>
  );
}

function LessonBody({ lesson }: { lesson: Lesson }) {
  const p = useProgress();
  const beginner = p.beginner;
  const st = p.lessons[lesson.id];
  const mods = useAsync(() => content.modules(), "modules");
  const seq = useMemo(
    () =>
      mods.status === "ready" ? lessonSequence(mergeModules(mods.data)) : [],
    [mods],
  );
  // academy chapters (SQL, Python, Git) are not on the path's sequence: their neighbours come from the chapter itself
  const chapterDoc =
    mods.status === "ready"
      ? mods.data.find((m) => m.id === lesson.module)
      : undefined;
  const inSeq = seq.some((l) => l.id === lesson.id);
  const near = neighbours(
    inSeq ? seq : (chapterDoc?.lesson_index ?? []),
    lesson.id,
  );
  const { prev, next } = near;
  const Widget = lesson.widget ? WIDGETS[lesson.widget] : undefined;
  const labels = lesson.sections.map((s) => s.heading);
  const [part, setPart] = usePart(
    lesson,
    Math.min(st?.reached ?? 1, lesson.sections.length),
  );
  const section = lesson.sections[part - 1]!;
  const last = part === lesson.sections.length;
  const desktop = useDevice() === "desktop";
  const pane = useRef<HTMLDivElement>(null);
  useEffect(() => {
    progress.reach(lesson.id, part);
    if (pane.current) pane.current.scrollTo({ top: 0 });
    else window.scrollTo({ top: 0 });
  }, [lesson.id, part]);

  useEffect(() => {
    document.title = `${lesson.title_he} · אטלס הדאטה`;
  }, [lesson.title_he]);

  const body = (s: Lesson["sections"][number]) => {
    switch (s.id) {
      case "concept":
        return (
          <ConceptSection
            lessonId={lesson.id}
            title={lesson.title_he}
            html={s.html}
            beginner={beginner}
          />
        );
      case "code":
        return (
          <>
            <Prose html={s.html} />
            <CodeRefs refs={lesson.code_refs} />
          </>
        );
      case "play":
        return (
          <>
            {Widget && (
              <Suspense fallback={<SkeletonBlock lines={4} />}>
                <Widget />
              </Suspense>
            )}
            {!Widget && lesson.widget?.startsWith("sql-") && (
              <SqlLessonWidget widgetId={lesson.widget} playHtml={s.html} />
            )}
            {!Widget && lesson.widget?.startsWith("py-") && (
              <PyLessonWidget widgetId={lesson.widget} playHtml={s.html} />
            )}
            {!Widget && lesson.widget?.startsWith("git-") && (
              <GitLessonWidget widgetId={lesson.widget} playHtml={s.html} />
            )}
            <Prose html={s.html} />
          </>
        );
      case "quiz":
        return (
          <>
            <Prose html={s.html} />
            <Quiz lessonId={lesson.id} questions={lesson.quiz} />
          </>
        );
      case "bug":
        return (
          <>
            <Prose html={s.html} />
            <BugHunt lesson={lesson} />
          </>
        );
      case "architect":
        return (
          <>
            <Prose html={s.html} />
            <ArchitectQuestion lesson={lesson} />
          </>
        );
      case "exercise":
        return (
          <>
            <Prose html={s.html} />
            <ExerciseCard lesson={lesson} />
            <RoleLens roles={lesson.roles} />
          </>
        );
      default:
        return <Prose html={s.html} />;
    }
  };

  const meta = (
    <div className="flex flex-wrap items-center gap-2">
      <p className="me-auto text-sm text-t2" dir="ltr" lang="en">
        {lesson.title_en}
      </p>
      <Chip tone="level">רמה {lesson.level}</Chip>
      <Chip>{lesson.minutes} דק׳</Chip>
      {lesson.status === "draft" && <Chip tone="warn">טיוטה</Chip>}
      {st?.completed && (
        <Chip tone="ok" dot>
          הושלם
        </Chip>
      )}
    </div>
  );

  const levelSwitch = (
    <SegmentedControl
      label="רמת הסבר"
      value={beginner ? "beginner" : "normal"}
      onValueChange={(v) => progress.setBeginner(v === "beginner")}
      items={[
        { value: "normal", label: "רגיל" },
        { value: "beginner", label: "מצב מתחילים" },
      ]}
    />
  );

  const partNav = (
    <>
      <Button
        variant="secondary"
        className="!bg-fill !text-t1"
        disabled={part === 1}
        onClick={() => setPart(part - 1)}
        icon={<IconBack className="size-4" />}
      >
        הקודם
      </Button>
      {last ? (
        st?.completed ? (
          <Button
            variant="secondary"
            icon={<Undo2 className="size-4" aria-hidden="true" />}
            onClick={() => progress.uncomplete(lesson.id)}
          >
            בטל סימון כהושלם
          </Button>
        ) : (
          <Button
            variant="brand"
            icon={<Check className="size-4" aria-hidden="true" />}
            onClick={() => progress.complete(lesson.id)}
          >
            סיימתי את השיעור
          </Button>
        )
      ) : (
        <Button
          onClick={() => setPart(part + 1)}
          icon={<IconForward className="size-4" />}
        >
          הבא
        </Button>
      )}
    </>
  );

  const main = (
    <div className="grid w-full min-w-0 grid-cols-[minmax(0,1fr)] gap-6 text-base lg:gap-5">
      {part === 1 && !desktop && meta}
      {!desktop && <div className="flex justify-end">{levelSwitch}</div>}

      {part === 1 && (
        <BeforeYouStart ids={lesson.prereq_terms} beginner={beginner} />
      )}

      <SectionShell
        key={section.id}
        id={section.id}
        n={part}
        title={section.heading}
      >
        <Surface className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-5 lg:p-7">
          {body(section)}
        </Surface>
      </SectionShell>

      {!desktop && (
        <nav
          aria-label="ניווט בין חלקי השיעור"
          className="sticky bottom-[calc(var(--spacing-tabbar)+var(--safe-bottom))] z-10 -mx-1 flex items-center justify-between gap-3 bg-bg/90 px-1 py-2.5 backdrop-blur-glass"
        >
          {partNav}
        </nav>
      )}

      {last && (
        <footer className="grid gap-4 pt-2">
          <span className="text-sm text-t2">
            נבדק מול מקורות חיצוניים: <Ltr>{lesson.verified}</Ltr>
          </span>
          <NoteTools kind="lesson" refId={lesson.id} />
          <LessonDiscussion lessonId={lesson.id} />
          {next && !desktop && (
            <AppLink
              to={`/lesson/${next.id}`}
              className="flex items-center gap-3.5 rounded-xl bg-s1 p-4 text-t1 no-underline shadow-1 motion-spring hover-lift"
            >
              <span className="min-w-0 flex-1">
                <span className="block text-sm text-t2">השיעור הבא במסלול</span>
                <b className="block truncate text-base">
                  <IsoNode>{next.title_he}</IsoNode>
                </b>
              </span>
              <IconEnter className="size-5 shrink-0 text-t3" />
            </AppLink>
          )}
          {prev && !desktop && (
            <AppLink
              to={`/lesson/${prev.id}`}
              className="text-sm font-semibold no-underline"
            >
              השיעור הקודם: <IsoNode>{prev.title_he}</IsoNode>
            </AppLink>
          )}
        </footer>
      )}
    </div>
  );

  if (desktop) {
    const chapter =
      mods.status === "ready"
        ? mergeModules(mods.data).find((m) => m.id === lesson.module)
        : undefined;
    const items: SideItem[] = [
      {
        id: "parts",
        label: "בשיעור הזה",
        icon: <ListOrdered />,
        children: lesson.sections.map((s, i) => ({
          id: `p${i + 1}`,
          label: s.heading,
          badge:
            i + 1 < part || (st?.reached ?? 0) > i + 1 ? (
              <Check
                aria-label="הושלם"
                className="size-3.5 text-ok"
                strokeWidth={3}
              />
            ) : (
              i + 1
            ),
        })),
      },
    ];
    return (
      <>
        <h1 className="sr-only">{lesson.title_he}</h1>
        <WindowPane
          contentRef={pane}
          contentLabel="תוכן השיעור"
          contentClassName="!p-0"
          menu={
            <InnerSideMenu
              id="lesson"
              label={chapter ? chapter.title_he : "השיעור"}
              items={items}
              activeId={`p${part}`}
              onSelect={(id) =>
                /^p\d+$/.test(id) && setPart(Number(id.slice(1)))
              }
              width="19rem"
            >
              <div className="grid gap-3 border-t border-bd p-2">
                <Panel
                  title="פרטי השיעור"
                  icon={<Info />}
                  className="!shadow-none"
                >
                  {meta}
                </Panel>
                {chapter && (
                  <nav aria-label="שיעורי הפרק" className="grid gap-0.5">
                    <p className="px-2.5 pb-1 text-xs font-semibold text-t2">
                      בפרק הזה
                    </p>
                    {chapter.lessons.map((l) => (
                      <AppLink
                        key={l.id}
                        to={`/lesson/${l.id}`}
                        aria-current={l.id === lesson.id ? "page" : undefined}
                        className={cn(
                          "flex min-h-ctl items-center gap-2 rounded-md px-2.5 py-1 text-sm text-t1 no-underline",
                          l.id === lesson.id
                            ? "bg-pri-s font-semibold text-pri-ink sel-mark"
                            : "hover:bg-fill-2",
                        )}
                      >
                        <span className="min-w-0 flex-1 truncate">
                          <IsoNode>{l.title_he}</IsoNode>
                        </span>
                        {p.lessons[l.id]?.completed && (
                          <Check
                            aria-label="הושלם"
                            className="size-3.5 shrink-0 text-ok"
                            strokeWidth={3}
                          />
                        )}
                      </AppLink>
                    ))}
                  </nav>
                )}
              </div>
            </InnerSideMenu>
          }
        >
          <div className="sticky top-0 z-10 grid gap-2 border-b border-bd bg-s1/95 px-5 py-3 backdrop-blur-glass">
            <div className="flex items-center gap-3">
              <p className="m-0 min-w-0 flex-1 truncate text-lg font-semibold">
                <IsoNode>{lesson.title_he}</IsoNode>
              </p>
              {levelSwitch}
              <span
                className="text-sm font-semibold tabular-nums text-t2"
                aria-hidden="true"
              >
                {part}/{labels.length}
              </span>
            </div>
            <PartBar labels={labels} part={part} onGo={setPart} />
          </div>
          <div className="mx-auto grid w-full max-w-(--container-lesson-text) gap-5 p-5">
            {main}
          </div>
          <nav
            aria-label="ניווט בין חלקי השיעור"
            className="sticky bottom-0 z-10 flex items-center justify-between gap-3 border-t border-bd bg-s1/95 px-5 py-2.5 backdrop-blur-glass"
          >
            {partNav}
            {(prev || next) && (
              <span className="flex items-center gap-1">
                {prev && (
                  <AppLink
                    to={`/lesson/${prev.id}`}
                    aria-label={`השיעור הקודם: ${prev.title_he}`}
                    title={prev.title_he}
                    className="grid size-ctl place-items-center rounded-full text-t2 hover:bg-fill-2"
                  >
                    <ChevronRight className="size-5" aria-hidden="true" />
                  </AppLink>
                )}
                {next && (
                  <AppLink
                    to={`/lesson/${next.id}`}
                    aria-label={`השיעור הבא: ${next.title_he}`}
                    title={next.title_he}
                    className="grid size-ctl place-items-center rounded-full text-t2 hover:bg-fill-2"
                  >
                    <ChevronLeft className="size-5" aria-hidden="true" />
                  </AppLink>
                )}
              </span>
            )}
          </nav>
        </WindowPane>
      </>
    );
  }

  return (
    <article className="mx-auto grid w-full min-w-0 max-w-lesson grid-cols-[minmax(0,1fr)] gap-4">
      <PhoneNavBar
        heading
        to={`/path/${lesson.module}`}
        backLabel="חזרה לפרק"
        title={<IsoNode>{shortTitle(lesson.title_he)}</IsoNode>}
        end={
          <span
            className="text-sm font-semibold tabular-nums text-t2"
            aria-hidden="true"
          >
            {part}/{labels.length}
          </span>
        }
        below={<PartBar labels={labels} part={part} onGo={setPart} />}
      />
      {main}
    </article>
  );
}

export default function LessonPage({ params }: { params: { id?: string } }) {
  const id = params.id ?? "";
  const res = useAsync(() => content.lesson(id), id);
  if (res.status === "loading") return <SkeletonBlock lines={8} />;
  if (res.status === "error")
    return (
      <EmptyState
        icon={<BookX />}
        title="לא הצלחנו לטעון את השיעור"
        hint="בדקו את החיבור ונסו שוב."
        action={<Button onClick={() => location.reload()}>נסה שוב</Button>}
      />
    );
  if (!res.data)
    return (
      <EmptyState
        icon={<BookX />}
        title="השיעור הזה עדיין לא נכתב"
        hint="המסלול כולל אותו, אבל התוכן בדרך."
        action={
          <AppLink to="/path">
            <Button tabIndex={-1}>חזרה למסלול</Button>
          </AppLink>
        }
      />
    );
  return <LessonBody key={res.data.id} lesson={res.data} />;
}
