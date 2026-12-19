import { Suspense, useEffect, useMemo } from 'react';
import { useSearchParams } from 'react-router';
import { BookX, Check, Undo2 } from 'lucide-react';
import { AppLink, Button, Chip, EmptyState, IconBack, IconEnter, IconForward, IsoNode, Ltr, PhoneNavBar, SegmentedControl, SkeletonBlock, cn } from '@/ui';
import { DoneCheck, Surface } from '@/ui/kit';
import { ArchitectQuestion } from './Architect';
import { BugHunt } from './BugHunt';
import { content } from './content';
import { useAsync } from './hooks';
import { lessonSequence, mergeModules, neighbours } from './order';
import { BeforeYouStart, CodeRefs, ConceptSection, ExerciseCard, RoleLens, SectionShell } from './Parts';
import { Prose } from './Prose';
import { Quiz } from './Quiz';
import { progress, useProgress } from './progress';
import { WIDGETS } from './widgets';
import { NoteTools } from '@/features/progress/NoteTools';
import { LessonDiscussion } from '@/features/social/ProblemSocial';
import { SqlLessonWidget } from './widgets/SqlLessonWidget';
import { PyLessonWidget } from './widgets/PyLessonWidget';
import { GitLessonWidget } from './widgets/GitLessonWidget';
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
              <i className={cn('block h-1.5 rounded-full motion-state transition-colors', n < part ? 'bg-pri' : n === part ? 'bg-[linear-gradient(270deg,var(--pri)_50%,var(--pri-m)_50%)]' : 'bg-fill group-hover:bg-pri-m')} />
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
  const { prev, next } = neighbours(seq, lesson.id);
  const Widget = lesson.widget ? WIDGETS[lesson.widget] : undefined;
  const labels = lesson.sections.map((s) => s.heading);
  const [part, setPart] = usePart(lesson, Math.min(st?.reached ?? 1, lesson.sections.length));
  const section = lesson.sections[part - 1]!;
  const last = part === lesson.sections.length;
  useEffect(() => {
    progress.reach(lesson.id, part);
    window.scrollTo({ top: 0 });
  }, [lesson.id, part]);

  useEffect(() => {
    document.title = `${lesson.title_he} · אטלס הדאטה`;
  }, [lesson.title_he]);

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
            {!Widget && lesson.widget?.startsWith('py-') && <PyLessonWidget widgetId={lesson.widget} playHtml={s.html} />}
            {!Widget && lesson.widget?.startsWith('git-') && <GitLessonWidget widgetId={lesson.widget} playHtml={s.html} />}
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
      <header className="sticky top-topbar z-10 -mx-1 hidden gap-2 bg-bg/90 px-1 pb-1 pt-2 backdrop-blur-glass lg:grid">
        <div className="flex items-center gap-3">
          <h1 className="min-w-0 flex-1 truncate text-lg font-bold tracking-tight lg:text-xl">
            <IsoNode>{lesson.title_he}</IsoNode>
          </h1>
          <span className="text-sm font-semibold tabular-nums text-t2" aria-hidden="true">
            {part}/{labels.length}
          </span>
        </div>
        <PartBar labels={labels} part={part} onGo={setPart} />
      </header>

      <div className="grid items-start gap-6 lg:grid-cols-[var(--container-menu)_minmax(0,var(--container-lesson-text))] lg:justify-center lg:gap-8">
        <aside aria-label="תוכן השיעור" className="grid content-start gap-4 lg:sticky lg:top-sticky max-lg:hidden">
          <Surface className="!p-0">
            <p className="px-4 pt-3 text-sm font-semibold text-t2">בשיעור הזה</p>
            <ol className="m-0 grid list-none gap-0.5 p-2">
              {lesson.sections.map((s, i) => {
                const n = i + 1;
                return (
                  <li key={s.id}>
                    <button
                      type="button"
                      onClick={() => setPart(n)}
                      aria-current={n === part ? 'step' : undefined}
                      className={cn('flex min-h-ctl w-full items-center gap-2.5 rounded-sm px-3 py-1.5 text-start text-base leading-snug', n === part ? 'bg-pri-s font-semibold text-pri-ink' : 'hover:bg-fill-2')}
                    >
                      <span aria-hidden="true" className={cn('grid size-6 shrink-0 place-items-center rounded-full text-sm tabular-nums', n === part ? 'bg-pri text-on-pri' : 'border border-t3 text-t2')}>
                        {n}
                      </span>
                      <span className="line-clamp-2 min-w-0 flex-1">
                        <IsoNode>{s.heading}</IsoNode>
                      </span>
                      {n < part || (st?.reached ?? 0) > n ? <DoneCheck className="size-4.5" /> : null}
                    </button>
                  </li>
                );
              })}
            </ol>
          </Surface>
        <section aria-label="פרטי השיעור" className="hidden gap-4 2xl:grid">
          <Surface className="grid gap-3">
            <p className="m-0 text-sm text-t2" dir="ltr" lang="en">
              {lesson.title_en}
            </p>
            <div className="flex flex-wrap gap-2">
              <Chip tone="level">רמה {lesson.level}</Chip>
              <Chip>{lesson.minutes} דק׳</Chip>
              {lesson.status === 'draft' && <Chip tone="warn">טיוטה</Chip>}
              {st?.completed && (
                <Chip tone="ok" dot>
                  הושלם
                </Chip>
              )}
            </div>
          </Surface>
          {(prev || next) && (
            <Surface className="!p-0">
              <p className="px-4 pt-3 text-sm font-semibold text-t2">במסלול</p>
              <div className="grid gap-0.5 p-2">
                {prev && (
                  <AppLink to={`/lesson/${prev.id}`} className="grid gap-0.5 rounded-sm px-3 py-2 text-t1 no-underline hover:bg-fill-2">
                    <span className="text-sm text-t2">הקודם</span>
                    <span className="text-sm font-semibold">
                      <IsoNode>{prev.title_he}</IsoNode>
                    </span>
                  </AppLink>
                )}
                {next && (
                  <AppLink to={`/lesson/${next.id}`} className="grid gap-0.5 rounded-sm px-3 py-2 text-t1 no-underline hover:bg-fill-2">
                    <span className="text-sm text-t2">הבא</span>
                    <span className="text-sm font-semibold">
                      <IsoNode>{next.title_he}</IsoNode>
                    </span>
                  </AppLink>
                )}
              </div>
            </Surface>
          )}
        </section>
        </aside>
        <div className="grid w-full min-w-0 grid-cols-[minmax(0,1fr)] gap-6 text-base lg:gap-8">
          {part === 1 && (
            <div className="flex flex-wrap items-center gap-2 2xl:hidden">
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
          )}
          <div className="flex justify-end">
            <SegmentedControl
              label="רמת הסבר"
              value={beginner ? 'beginner' : 'normal'}
              onValueChange={(v) => progress.setBeginner(v === 'beginner')}
              items={[
                { value: 'normal', label: 'רגיל' },
                { value: 'beginner', label: 'מצב מתחילים' },
              ]}
            />
          </div>

          {part === 1 && <BeforeYouStart ids={lesson.prereq_terms} beginner={beginner} />}

          <SectionShell key={section.id} id={section.id} n={part} title={section.heading}>
            <Surface className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-5 lg:p-7">{body(section)}</Surface>
          </SectionShell>

          <nav aria-label="ניווט בין חלקי השיעור" className="sticky bottom-[calc(var(--spacing-tabbar)+var(--safe-bottom))] z-10 -mx-1 flex items-center justify-between gap-3 bg-bg/90 px-1 py-2.5 backdrop-blur-glass lg:bottom-0">
            <Button variant="secondary" className="!bg-fill !text-t1" disabled={part === 1} onClick={() => setPart(part - 1)} icon={<IconBack className="size-4" />}>
              הקודם
            </Button>
            {last ? (
              st?.completed ? (
                <Button variant="secondary" icon={<Undo2 className="size-4" aria-hidden="true" />} onClick={() => progress.uncomplete(lesson.id)}>
                  בטל סימון כהושלם
                </Button>
              ) : (
                <Button variant="brand" icon={<Check className="size-4" aria-hidden="true" />} onClick={() => progress.complete(lesson.id)}>
                  סיימתי את השיעור
                </Button>
              )
            ) : (
              <Button onClick={() => setPart(part + 1)} icon={<IconForward className="size-4" />}>
                הבא
              </Button>
            )}
          </nav>

          {last && (
            <footer className="grid gap-4 pt-2">
              <span className="text-sm text-t2">
                נבדק מול מקורות חיצוניים: <Ltr>{lesson.verified}</Ltr>
              </span>
              <NoteTools kind="lesson" refId={lesson.id} />
              <LessonDiscussion lessonId={lesson.id} />
              {next && (
                <AppLink to={`/lesson/${next.id}`} className="flex items-center gap-3.5 rounded-xl bg-s1 p-4 text-t1 no-underline shadow-1 motion-spring hover-lift">
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm text-t2">השיעור הבא במסלול</span>
                    <b className="block truncate text-base">
                      <IsoNode>{next.title_he}</IsoNode>
                    </b>
                  </span>
                  <IconEnter className="size-5 shrink-0 text-t3" />
                </AppLink>
              )}
              {prev && (
                <AppLink to={`/lesson/${prev.id}`} className="text-sm font-semibold no-underline">
                  השיעור הקודם: <IsoNode>{prev.title_he}</IsoNode>
                </AppLink>
              )}
            </footer>
          )}
        </div>
      </div>
    </article>
  );
}

export default function LessonPage({ params }: { params: { id?: string } }) {
  const id = params.id ?? '';
  const res = useAsync(() => content.lesson(id), id);
  if (res.status === 'loading') return <SkeletonBlock lines={8} />;
  if (res.status === 'error')
    return <EmptyState icon={<BookX />} title="לא הצלחנו לטעון את השיעור" hint="בדקו את החיבור ונסו שוב." action={<Button onClick={() => location.reload()}>נסה שוב</Button>} />;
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
