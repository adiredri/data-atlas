import { useBarTitle } from '@/app/barTitle';
import { lazy, Suspense, useEffect, useMemo, useRef } from 'react';
import { useSearchParams } from 'react-router';
import { BookX, ChevronLeft, ChevronRight } from 'lucide-react';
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
  usePhone,
} from '@/ui';
import { ListRail, RailPane, type RailItem } from '@/ui/ListRail';
import { lineOfModule } from './trackMap';
import { ArchitectQuestion } from './Architect';
import { BugHunt } from './BugHunt';
import { content } from './content';
import { useAsync } from './hooks';
import { lessonSequence, mergeModules, neighbours } from './order';
import { BeforeYouStart, CodeRefs, ConceptSection, ExerciseCard, RoleLens, SectionShell, useTerms } from './Parts';
import { Prose } from './Prose';
import { PART_LABEL, SectionStrip } from './SectionStrip';
import { SideNote, SideNotes, splitNotes } from './SideNotes';
import { Quiz } from './Quiz';
import { lessonStation, splitTitle } from './LessonParts';
import { DoneToggle, LessonDone } from './LessonDone';
import { progress, statusOf, useProgress } from './progress';
import { STAGES } from './curriculum';
import { LessonPhone } from './phone/LessonPhone';
import { placeOf } from './phone/place';
import { WIDGETS } from './widgets';
import { NoteTools } from '@/features/progress/NoteTools';
import { LessonDiscussion } from '@/features/social/ProblemSocial';
import { SqlLessonWidget } from './widgets/SqlLessonWidget';
import { PyLessonWidget } from './widgets/PyLessonWidget';
import { GitLessonWidget } from './widgets/GitLessonWidget';
import { CloudLessonWidget } from './widgets/CloudLessonWidget';
import { TerminalLessonWidget } from './widgets/TerminalLessonWidget';
import type { Lesson } from './types';

const ListenButton = lazy(() => import('@/features/listen/ListenButton'));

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

/** Parts that are read, not worked in: their callouts can stand beside the text. */
const MARGIN = new Set(['field', 'concept', 'terms', 'code', 'why']);

/** The terms the lesson builds on, as a margin note. */
function ConnectsTo({ ids }: { ids: string[] }) {
  const terms = useTerms(ids);
  return (
    <SideNote title="מתחבר ל" edge="border-line-cloud">
      <p className="m-0 flex flex-wrap gap-x-3 gap-y-1 text-sm">
        {ids.map((id) => (
          <AppLink key={id} to={`/term/${id}`} className="font-semibold text-pri-ink">
            <IsoNode>{terms[id]?.en ?? id}</IsoNode>
          </AppLink>
        ))}
      </p>
    </SideNote>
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
  const phone = usePhone();
  // a phone opens the lesson on the part it was left on; wider screens on the furthest part reached
  const [part, setPart] = usePart(lesson, Math.min((phone && placeOf(lesson.id)?.part) || (st?.reached ?? 1), lesson.sections.length));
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
  const line = lineOfModule(lesson.module);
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
  const partName = (n: number) => PART_LABEL[lesson.sections[n - 1]!.id] ?? lesson.sections[n - 1]!.heading;
  const prevPart = (
    <Button variant="outline" disabled={part === 1} aria-label={part > 1 ? `לתחנה הקודמת: ${partName(part - 1)}` : 'לתחנה הקודמת'} onClick={() => setPart(part - 1)} icon={<IconBack className="size-4" />}>
      <span className="max-sm:sr-only">{part > 1 ? partName(part - 1) : 'התחלה'}</span>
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
    <Button className="max-sm:flex-1" onClick={() => setPart(part + 1)} icon={<IconForward className="size-4" />}>
      לתחנה הבאה: {partName(part + 1)}
    </Button>
  );
  const doneCard = <LessonDone lessonId={lesson.id} title={lesson.title_he} completed={Boolean(st?.completed)} />;

  const main = (
    <div className="grid w-full min-w-0 grid-cols-[minmax(0,1fr)] gap-6 text-base lg:gap-5">
      {part === 1 && !desktop && meta}
      {!desktop && <div className="flex justify-end">{levelSwitch}</div>}

      {part === 1 && <BeforeYouStart ids={lesson.prereq_terms} beginner={beginner} />}

      <SectionShell key={section.id} id={section.id} n={part} title={section.heading}>
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-5">{body(section)}</div>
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
              className="flex items-center gap-3.5 rounded-xl border border-bd bg-s1 p-4 text-t1 no-underline shadow-1 motion-spring hover-lift"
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

  if (phone) {
    return (
      <LessonPhone
        lesson={lesson}
        part={part}
        onPart={setPart}
        body={body(section)}
        stage={STAGES.find((x) => x.id === chapterDoc?.stage)?.he}
        completed={Boolean(st?.completed)}
        beginner={beginner}
        levelSwitch={levelSwitch}
        title={shortTitle(lesson.title_he)}
        prev={prev}
        next={next}
        chapter={chapterDoc?.lesson_index ?? []}
        chapterTitle={chapterDoc?.title_he}
      />
    );
  }

  if (desktop) {
    const chapterItems: RailItem[] = (chapterDoc?.lesson_index ?? []).map((l, i) => {
      const { head, tail } = splitTitle(l.title_he);
      return {
        id: l.id,
        label: head,
        sub: tail ?? `שיעור ${i + 1}`,
        station: { state: l.id === lesson.id ? ('current' as const) : lessonStation(statusOf(p.lessons[l.id])), line },
        badge: `${l.minutes} דק׳`,
        to: `/lesson/${l.id}`,
      };
    });
    // the callouts of a text part stand in the margin when there is room; a sandbox, a quiz and the like take the whole width
    const { rest, notes } = MARGIN.has(section.id) ? splitNotes(section.html) : { rest: section.html, notes: [] };
    const refs = section.id === 'field' ? lesson.code_refs : [];
    const connects = section.id === 'concept' ? lesson.prereq_terms : [];
    const margin = notes.length + refs.length + connects.length > 0;
    return (
      <>
        <h1 className="sr-only">{lesson.title_he}</h1>
        <RailPane
          contentRef={pane}
          contentLabel="תוכן השיעור"
          contentClassName="flex flex-col !p-0"
          rail={
            // the rail keeps its place while the chapter loads, so the lesson does not jump sideways when it arrives
            (chapterItems.length > 0 || mods.status === 'loading') && roomForChapter ? (
              <ListRail id="lesson-chapter" wrapLabels label="שיעורי הפרק" width="17rem" searchable={chapterItems.length > 8} activeId={lesson.id} items={chapterItems} />
            ) : undefined
          }
        >
          <div className="sticky top-0 z-10 grid gap-3 border-b border-bd bg-s1 px-5 pt-3 pb-2">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <div className="min-w-0 flex-1 basis-72">
                <p className="m-0 text-lg leading-tight font-bold">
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
            </div>
            <SectionStrip parts={lesson.sections} part={part} line={line} onGo={setPart} labels />
          </div>
          <div className="cq mx-auto grid w-full max-w-(--container-lesson-text) flex-1 content-start gap-6 px-5 py-6 lg:px-8">
            {part === 1 && <BeforeYouStart ids={lesson.prereq_terms} beginner={beginner} />}
            <section key={section.id} id={section.id} aria-label={section.heading} className={cn('grid min-w-0 grid-cols-[minmax(0,1fr)] gap-x-9 gap-y-6', margin && 'cq-wide:grid-cols-[minmax(0,1fr)_minmax(0,var(--container-margin))]')}>
              <div className="grid min-w-0 max-w-(--container-lesson-prose) grid-cols-[minmax(0,1fr)] content-start gap-4">
                <h2 className="m-0 text-3xl leading-tight font-bold">{section.heading}</h2>
                {body({ ...section, html: rest })}
              </div>
              {margin && (
                <SideNotes notes={notes}>
                  {connects.length > 0 && <ConnectsTo ids={connects} />}
                  {refs.length > 0 && (
                    <SideNote title="בקוד של הפרויקט" edge="border-line-core">
                      <CodeRefs refs={refs} />
                    </SideNote>
                  )}
                </SideNotes>
              )}
            </section>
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
            className="sticky bottom-0 z-10 flex items-center justify-between gap-3 border-t border-bd bg-s1 px-5 py-2.5"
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
          <div className="contents phone:flex phone:items-center phone:gap-1">
            <span className="text-sm font-semibold tabular-nums text-t2 phone:has-[+button]:hidden" aria-hidden="true">
              {part}/{lesson.sections.length}
            </span>
            <Suspense fallback={null}>
              <ListenButton lessonId={lesson.id} />
            </Suspense>
          </div>
        }
        below={<SectionStrip parts={lesson.sections} part={part} line={line} onGo={setPart} />}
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
