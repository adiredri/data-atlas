import { useBarTitle } from '@/app/barTitle';
import { Suspense, useEffect, useMemo, useRef } from 'react';
import { useSearchParams } from 'react-router';
import { BookText, BookX, Bug, Check, ChevronLeft, ChevronRight, Code2, DraftingCompass, Flag, Gamepad2, Hammer, Lightbulb, ListChecks, Mic, Scale } from 'lucide-react';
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
  useMediaQuery,
} from '@/ui';
import { Surface } from '@/ui/kit';
import { ListRail, RailPane, type RailItem } from '@/ui/ListRail';
import { BoxGrid } from '@/ui/BoxGrid';
import { kindItem } from '@/ui/kindTile';
import { Panel } from '@/ui/Panel';
import type { Tone } from '@/ui/shell/Nav';
import { ArchitectQuestion } from './Architect';
import { BugHunt } from './BugHunt';
import { content } from './content';
import { useAsync } from './hooks';
import { lessonSequence, mergeModules, neighbours } from './order';
import { BeforeYouStart, CodeRefs, ConceptSection, ExerciseCard, RoleLens, SectionShell } from './Parts';
import { Prose } from './Prose';
import { Quiz } from './Quiz';
import { NumMark, splitTitle } from './LessonParts';
import { DoneToggle, LessonDone } from './LessonDone';
import { progress, statusOf, useProgress } from './progress';
import { WIDGETS } from './widgets';
import { NoteTools } from '@/features/progress/NoteTools';
import { LessonDiscussion } from '@/features/social/ProblemSocial';
import { SqlLessonWidget } from './widgets/SqlLessonWidget';
import { PyLessonWidget } from './widgets/PyLessonWidget';
import { GitLessonWidget } from './widgets/GitLessonWidget';
import { CloudLessonWidget } from './widgets/CloudLessonWidget';
import { TerminalLessonWidget } from './widgets/TerminalLessonWidget';
import type { Lesson } from './types';

/** Which part of the lesson is open: `?part=` takes a number (1..N) or a section id such as `quiz`; without it the lesson opens where the learner stopped. */
function usePart(lesson: Lesson, started: number): [number, (n: number) => void] {
  const [params, setParams] = useSearchParams();
  const n = lesson.sections.length;
  const raw = params.get('part');
  const byId = raw ? lesson.sections.findIndex((s) => s.id === raw) + 1 : 0;
  const asNum = raw && /^\d+$/.test(raw) ? Number(raw) : 0;
  const part = Math.min(n, Math.max(1, byId || asNum || started || 1));
  const set = (next: number) => {
    setParams(
      (p) => {
        const q = new URLSearchParams(p);
        q.set('part', String(Math.min(n, Math.max(1, next))));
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

/** The icon of a lesson part's box. */
const SECTION_ICON: Record<string, typeof Flag> = {
  field: Flag,
  concept: Lightbulb,
  terms: BookText,
  code: Code2,
  play: Gamepad2,
  why: Scale,
  quiz: ListChecks,
  bug: Bug,
  architect: DraftingCompass,
  exercise: Hammer,
};

/** The colour of a part's box tile (round 9, G5): the same part has the same colour in every lesson. */
const SECTION_TONE: Record<string, Tone> = {
  field: 'blue',
  concept: 'yellow',
  terms: 'teal',
  code: 'navy',
  play: 'green',
  why: 'purple',
  quiz: 'orange',
  bug: 'red',
  architect: 'indigo',
  exercise: 'pink',
};

/** Takes the "in the interview" callout out of a part's HTML, so it can be a box of its own next to "in the project's code". */
function splitInterview(html: string): { rest: string; interview: string[] } {
  const interview: string[] = [];
  const rest = html.replace(/<aside class="callout callout-interview"[^>]*>([\s\S]*?)<\/aside>/g, (_m, inner: string) => {
    interview.push(inner.trim());
    return '';
  });
  return { rest, interview };
}

/** The number of a part in the outline: a check once passed, navy while it is the open part. */
function PartMark({ n, done, current }: { n: number; done: boolean; current: boolean }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'grid size-6 shrink-0 place-items-center rounded-sm text-xs font-bold tabular-nums',
        current ? 'bg-pri text-on-pri' : done ? 'bg-ok-s text-ok-ink' : 'bg-fill text-t2',
      )}
    >
      {done && !current ? <Check className="size-3.5" strokeWidth={3.4} /> : n}
    </span>
  );
}

/** The lesson's parts as one segmented bar. A finished part is navy, the open one is half-filled, every part is a button. */
function PartBar({ labels, part, onGo }: { labels: string[]; part: number; onGo: (n: number) => void }) {
  return (
    <ol aria-label={`חלק ${part} מתוך ${labels.length} בשיעור`} className="m-0 flex list-none gap-1 p-0">
      {labels.map((label, i) => {
        const n = i + 1;
        return (
          <li key={n} className="flex-1">
            <button
              type="button"
              onClick={() => onGo(n)}
              aria-current={n === part ? 'step' : undefined}
              aria-label={`חלק ${n}: ${label}`}
              className="group grid h-4 w-full items-center"
            >
              <i
                className={cn(
                  'block h-1.5 rounded-full motion-state transition-colors',
                  n < part ? 'bg-pri' : n === part ? 'bg-[linear-gradient(270deg,var(--pri)_50%,var(--pri-m)_50%)]' : 'bg-fill group-hover:bg-pri-m',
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
  const mods = useAsync(() => content.modules(), 'modules');
  const seq = useMemo(() => (mods.status === 'ready' ? lessonSequence(mergeModules(mods.data)) : []), [mods]);
  // academy chapters (SQL, Python, Git) are not on the path's sequence: their neighbours come from the chapter itself
  const chapterDoc = mods.status === 'ready' ? mods.data.find((m) => m.id === lesson.module) : undefined;
  const inSeq = seq.some((l) => l.id === lesson.id);
  const near = neighbours(inSeq ? seq : (chapterDoc?.lesson_index ?? []), lesson.id);
  const { prev, next } = near;
  const Widget = lesson.widget ? WIDGETS[lesson.widget] : undefined;
  const labels = lesson.sections.map((s) => s.heading);
  const [part, setPart] = usePart(lesson, Math.min(st?.reached ?? 1, lesson.sections.length));
  const section = lesson.sections[part - 1]!;
  const last = part === lesson.sections.length;
  const desktop = useDevice() === 'desktop';
  // the chapter's lessons are the second rail: it needs a wide window, below it only the outline of this lesson is a rail
  const roomForChapter = useMediaQuery('(min-width: 80rem)');
  const pane = useRef<HTMLDivElement>(null);
  useEffect(() => {
    progress.reach(lesson.id, part);
    if (pane.current) pane.current.scrollTo({ top: 0 });
    else window.scrollTo({ top: 0 });
  }, [lesson.id, part]);

  useEffect(() => {
    document.title = `${lesson.title_he} · אטלס הדאטה`;
  }, [lesson.title_he]);
  const academy = chapterDoc?.academy ?? null;
  useBarTitle(
    shortTitle(lesson.title_he),
    academy
      ? [
          { label: 'מסלול', to: '/path' },
          { label: academy === 'sql' ? 'SQL' : academy === 'python' ? 'Python' : 'Git', to: `/path?t=${academy}` },
        ]
      : chapterDoc
        ? [
            { label: 'מסלול', to: '/path' },
            { label: chapterDoc.title_he, to: `/path/${chapterDoc.id}` },
          ]
        : undefined,
  );

  const body = (s: Lesson['sections'][number]) => {
    switch (s.id) {
      case 'concept':
        return <ConceptSection lessonId={lesson.id} title={lesson.title_he} html={s.html} beginner={beginner} />;
      case 'code':
        return (
          <>
            <Prose html={s.html} />
            <CodeRefs refs={lesson.code_refs} />
          </>
        );
      case 'play':
        return (
          <>
            {Widget && (
              <Suspense fallback={<SkeletonBlock lines={4} />}>
                <Widget />
              </Suspense>
            )}
            {!Widget && lesson.widget?.startsWith('sql-') && <SqlLessonWidget widgetId={lesson.widget} playHtml={s.html} />}
            {!Widget && (lesson.widget?.startsWith('py-') || lesson.widget === 'spark-sandbox') && <PyLessonWidget widgetId={lesson.widget} playHtml={s.html} />}
            {!Widget && (lesson.widget?.startsWith('git-') || lesson.widget?.startsWith('github-')) && <GitLessonWidget widgetId={lesson.widget} playHtml={s.html} />}
            {!Widget && lesson.widget?.startsWith('cloud-') && <CloudLessonWidget widgetId={lesson.widget} />}
            {!Widget && lesson.widget?.startsWith('term-') && <TerminalLessonWidget widgetId={lesson.widget} playHtml={s.html} />}
            <Prose html={s.html} />
          </>
        );
      case 'quiz':
        return (
          <>
            <Prose html={s.html} />
            <Quiz lessonId={lesson.id} questions={lesson.quiz} />
          </>
        );
      case 'bug':
        return (
          <>
            <Prose html={s.html} />
            <BugHunt lesson={lesson} />
          </>
        );
      case 'architect':
        return (
          <>
            <Prose html={s.html} />
            <ArchitectQuestion lesson={lesson} />
          </>
        );
      case 'exercise':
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
      {lesson.status === 'draft' && <Chip tone="warn">טיוטה</Chip>}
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
      value={beginner ? 'beginner' : 'normal'}
      onValueChange={(v) => progress.setBeginner(v === 'beginner')}
      items={[
        { value: 'normal', label: 'רגיל' },
        { value: 'beginner', label: 'מצב מתחילים' },
      ]}
    />
  );

  /*
    Previous and Next sit on the two SIDES of the bar (the bar is dir=rtl: the first child is on the right, the second on the left, so
    "next" is on the side the reader moves toward). Next never turns into something else: on the last part it opens the next
    lesson. Marking a lesson as done is its own control (LessonDone), far from these buttons, so a tap on Next can never complete it.
  */
  const prevPart = (
    <Button variant="secondary" className="!bg-fill !text-t1" disabled={part === 1} onClick={() => setPart(part - 1)} icon={<IconBack className="size-4" />}>
      הקודם
    </Button>
  );
  const nextPart = last ? (
    next ? (
      <AppLink to={`/lesson/${next.id}`} className="no-underline" aria-label={`לשיעור הבא: ${next.title_he}`}>
        <Button tabIndex={-1} icon={<IconForward className="size-4" />}>
          השיעור הבא
        </Button>
      </AppLink>
    ) : (
      <Button disabled icon={<IconForward className="size-4" />}>
        הבא
      </Button>
    )
  ) : (
    <Button onClick={() => setPart(part + 1)} icon={<IconForward className="size-4" />}>
      הבא
    </Button>
  );
  const doneCard = <LessonDone lessonId={lesson.id} title={lesson.title_he} completed={Boolean(st?.completed)} />;

  const main = (
    <div className="grid w-full min-w-0 grid-cols-[minmax(0,1fr)] gap-6 text-base lg:gap-5">
      {part === 1 && !desktop && meta}
      {!desktop && <div className="flex justify-end">{levelSwitch}</div>}

      {part === 1 && <BeforeYouStart ids={lesson.prereq_terms} beginner={beginner} />}

      <SectionShell key={section.id} id={section.id} n={part} title={section.heading}>
        <Surface className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-5 lg:p-7">{body(section)}</Surface>
      </SectionShell>

      {!desktop && (
        <nav
          aria-label="ניווט בין חלקי השיעור"
          className="sticky bottom-[calc(var(--spacing-tabbar)+var(--safe-bottom))] z-10 -mx-1 flex items-center justify-between gap-3 bg-bg/90 px-1 py-2.5 backdrop-blur-glass"
        >
          {prevPart}
          {nextPart}
        </nav>
      )}

      {last && (
        <footer className="grid gap-4 pt-2">
          {doneCard}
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
            <AppLink to={`/lesson/${prev.id}`} className="text-sm font-semibold no-underline">
              השיעור הקודם: <IsoNode>{prev.title_he}</IsoNode>
            </AppLink>
          )}
        </footer>
      )}
    </div>
  );

  if (desktop) {
    const chapterItems: RailItem[] = (chapterDoc?.lesson_index ?? []).map((l, i) => {
      const { head, tail } = splitTitle(l.title_he);
      return {
        id: l.id,
        label: head,
        sub: tail ?? `שיעור ${i + 1}`,
        ...(academy ? kindItem('academy', academy) : { icon: <NumMark state={statusOf(p.lessons[l.id])} next={l.id === lesson.id} n={i + 1} />, bareIcon: true }),
        badge: `${l.minutes} דק׳`,
        to: `/lesson/${l.id}`,
      };
    });
    const outline: RailItem[] = lesson.sections.map((sec, i) => {
      const n = i + 1;
      const done = n < part || (st?.reached ?? 0) > n;
      return { id: `p${n}`, label: sec.heading, icon: <PartMark n={n} done={done} current={n === part} />, bareIcon: true };
    });
    const SectionIcon = SECTION_ICON[section.id] ?? Flag;
    const fieldSplit = section.id === 'field' ? splitInterview(section.html) : { rest: section.html, interview: [] as string[] };
    return (
      <>
        <h1 className="sr-only">{lesson.title_he}</h1>
        <RailPane
          contentRef={pane}
          contentLabel="תוכן השיעור"
          contentClassName="flex flex-col !p-0"
          menu={
            // the rail keeps its place while the chapter loads, so the lesson does not jump sideways when it arrives
            (chapterItems.length > 0 || mods.status === 'loading') && roomForChapter ? (
              <ListRail id="lesson-chapter" wrapLabels label="שיעורי הפרק" width="17rem" searchable={chapterItems.length > 8} activeId={lesson.id} items={chapterItems} />
            ) : undefined
          }
          rail={<ListRail id="lesson-outline" wrapLabels label="בשיעור הזה" width="14.5rem" activeId={`p${part}`} onSelect={(id) => /^p\d+$/.test(id) && setPart(Number(id.slice(1)))} items={outline} />}
        >
          <div className="sticky top-0 z-10 grid gap-2 border-b border-bd bg-s1/95 px-5 py-3 backdrop-blur-glass">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <div className="min-w-0 flex-1 basis-72">
                <p className="m-0 text-xl leading-tight font-bold">
                  <IsoNode>{lesson.title_he}</IsoNode>
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <Chip tone="level">רמה {lesson.level}</Chip>
                  <Chip>{lesson.minutes} דק׳</Chip>
                  {lesson.status === 'draft' && <Chip tone="warn">טיוטה</Chip>}
                  {st?.completed && (
                    <Chip tone="ok" dot>
                      הושלם
                    </Chip>
                  )}
                  <span className="text-sm text-t2" dir="ltr" lang="en">
                    {lesson.title_en}
                  </span>
                </div>
              </div>
              {levelSwitch}
              <DoneToggle lessonId={lesson.id} title={lesson.title_he} completed={Boolean(st?.completed)} />
              <span className="text-sm font-semibold tabular-nums text-t2" aria-hidden="true">
                {part} / {labels.length}
              </span>
            </div>
            <PartBar labels={labels} part={part} onGo={setPart} />
          </div>
          <div className="mx-auto grid w-full max-w-(--container-lesson-text) flex-1 content-start gap-4 p-5">
            {part === 1 && <BeforeYouStart ids={lesson.prereq_terms} beginner={beginner} />}
            <Panel key={section.id} title={section.heading} icon={<SectionIcon />} tone={SECTION_TONE[section.id] ?? 'navy'} as="section" className="scroll-mt-24" bodyClassName="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-5 !p-5">
              {body(section.id === 'field' ? { ...section, html: fieldSplit.rest } : section)}
            </Panel>
            {section.id === 'field' && (fieldSplit.interview.length > 0 || lesson.code_refs.length > 0) && (
              <BoxGrid cols={2} min="16rem" equal>
                {fieldSplit.interview.length > 0 && (
                  <Panel title="בראיון" icon={<Mic />} tone="pink" as="section" bodyClassName="!p-4">
                    {fieldSplit.interview.map((h, i) => (
                      <Prose key={i} html={h} />
                    ))}
                  </Panel>
                )}
                {lesson.code_refs.length > 0 && (
                  <Panel title="בקוד של הפרויקט" icon={<Code2 />} tone="navy" as="section" bodyClassName="!p-4">
                    <CodeRefs refs={lesson.code_refs} />
                  </Panel>
                )}
              </BoxGrid>
            )}
            {last && (
              <footer className="grid gap-4 pt-1">
                {doneCard}
                <span className="text-sm text-t2">
                  נבדק מול מקורות חיצוניים: <Ltr>{lesson.verified}</Ltr>
                </span>
                <NoteTools kind="lesson" refId={lesson.id} />
                <LessonDiscussion lessonId={lesson.id} />
              </footer>
            )}
          </div>
          <nav
            aria-label="ניווט בין חלקי השיעור"
            data-fab-avoid
            className="sticky bottom-0 z-10 flex items-center justify-between gap-3 border-t border-bd bg-s1/95 px-5 py-2.5 backdrop-blur-glass"
          >
            {prevPart}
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
            {nextPart}
          </nav>
        </RailPane>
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
          <span className="text-sm font-semibold tabular-nums text-t2" aria-hidden="true">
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
  const id = params.id ?? '';
  const res = useAsync(() => content.lesson(id), id, () => content.peekLesson(id) ?? undefined);
  if (res.status === 'loading') return <SkeletonBlock lines={8} />;
  if (res.status === 'error')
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
