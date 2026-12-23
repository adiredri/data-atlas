import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, List, NotebookPen, Type } from 'lucide-react';
import { AppLink, BarButton, Button, Chip, IsoNode, Ltr, PhoneActionBar, PhoneNavBar, SegmentedControl, Sheet, cn } from '@/ui';
import { Station as StationMark } from '@/ui/Station';
import { TEXT_SCALES, type TextScale } from '@/features/prefs/prefs';
import { setPref, usePrefs } from '@/features/prefs/store';
import { openGap } from '@/features/notebook/events';
import { NoteTools } from '@/features/progress/NoteTools';
import { LessonDiscussion } from '@/features/social/ProblemSocial';
import { DoneToggle, LessonDone } from '../LessonDone';
import { BeforeYouStart, CodeRefs, SectionShell, useTerms } from '../Parts';
import { PART_LABEL } from '../SectionStrip';
import { lineOfModule } from '../trackMapData';
import type { Lesson, LessonIndexEntry } from '../types';
import { placeOf, savePlace } from './place';
import { LinkRow, ROW } from './rows';

const ListenButton = lazy(() => import('@/features/listen/ListenButton'));

const SCALE_LABEL: Record<TextScale, string> = { 100: 'רגיל', 115: 'גדול', 130: 'גדול מאוד', 150: 'ענק' };

function Connects({ ids }: { ids: string[] }) {
  const terms = useTerms(ids);
  if (ids.length === 0) return null;
  return (
    <section aria-label="מתחבר ל" className="grid gap-1.5 border-s-4 border-line-cloud ps-3">
      <b>מתחבר ל</b>
      <p className="m-0 flex flex-wrap gap-x-4">
        {ids.map((id) => (
          <AppLink key={id} to={`/term/${id}`} className="flex min-h-touch items-center font-semibold text-pri-ink">
            <IsoNode>{terms[id]?.en ?? id}</IsoNode>
          </AppLink>
        ))}
      </p>
    </section>
  );
}

/** Opens the lesson where the learner left it (the same part, the same height), and keeps that up to date while they read. */
function useKeepPlace(id: string, part: number) {
  useEffect(() => {
    const saved = placeOf(id);
    const y = saved?.part === part ? saved.y : 0;
    // after the page's own "new part starts at the top"
    const frame = requestAnimationFrame(() => y > 0 && window.scrollTo({ top: y }));
    savePlace(id, { part, y });
    let timer = 0;
    const onScroll = () => {
      window.clearTimeout(timer);
      const at = window.scrollY;
      timer = window.setTimeout(() => savePlace(id, { part, y: Math.round(at) }), 150);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      window.removeEventListener('scroll', onScroll);
    };
  }, [id, part]);
}

interface Props {
  lesson: Lesson;
  part: number;
  onPart: (n: number) => void;
  /** the content of the open part */
  body: ReactNode;
  stage?: string;
  completed: boolean;
  beginner: boolean;
  levelSwitch: ReactNode;
  title: string;
  prev: LessonIndexEntry | null;
  next: LessonIndexEntry | null;
  chapter: LessonIndexEntry[];
  chapterTitle?: string;
}

/**
 * A lesson on a phone: one bar on top (back, title, text and options), a thin line of the parts, the text, and at the thumb the
 * previous part, the list of parts and the next one. Everything the desktop shows beside the text is below it or in a sheet.
 */
export function LessonPhone({ lesson, part, onPart, body, stage, completed, beginner, levelSwitch, title, prev, next, chapter, chapterTitle }: Props) {
  const [sheet, setSheet] = useState<'parts' | 'options' | null>(null);
  const prefs = usePrefs();
  const total = lesson.sections.length;
  const section = lesson.sections[part - 1]!;
  const last = part === total;
  const line = lineOfModule(lesson.module);
  const name = (n: number) => PART_LABEL[lesson.sections[n - 1]!.id] ?? lesson.sections[n - 1]!.heading;
  const close = (open: boolean) => !open && setSheet(null);
  useKeepPlace(lesson.id, part);

  return (
    <article className="lesson-phone grid w-full min-w-0 grid-cols-[minmax(0,1fr)] gap-3.5">
      <PhoneNavBar
        heading
        to={`/path/${lesson.module}`}
        backLabel="חזרה לפרק"
        title={<IsoNode>{title}</IsoNode>}
        end={
          <BarButton label="גודל טקסט ואפשרויות" onClick={() => setSheet('options')}>
            <Type aria-hidden="true" />
          </BarButton>
        }
        below={
          <button type="button" aria-haspopup="dialog" aria-label={`חלק ${part} מתוך ${total}, פתיחת תוכן השיעור`} onClick={() => setSheet('parts')} className="hit-area relative flex w-full gap-1 border-0 bg-transparent px-2 py-0 pb-1">
            {lesson.sections.map((s, i) => (
              <i key={s.id} aria-hidden="true" className={cn('h-1 flex-1 rounded-full', i < part ? 'bg-pri' : 'bg-bd')} />
            ))}
          </button>
        }
      />

      <div className="flex flex-wrap items-center gap-2 text-xs text-t2">
        <span>
          {stage ? `שלב ${stage} · ` : ''}
          {lesson.minutes} דק׳ · רמה {lesson.level}
        </span>
        {lesson.status === 'draft' && <Chip tone="warn">טיוטה</Chip>}
        {completed && (
          <Chip tone="ok" dot>
            הושלם
          </Chip>
        )}
        {/* on the page, not in a sheet: the reading goes on while the page is used */}
        <span className="ms-auto">
          <Suspense fallback={null}>
            <ListenButton lessonId={lesson.id} part={part} />
          </Suspense>
        </span>
      </div>
      {part === 1 && (
        <>
          <p className="m-0 text-end text-sm text-t2" dir="ltr" lang="en">
            {lesson.title_en}
          </p>
          <BeforeYouStart ids={lesson.prereq_terms} beginner={beginner} />
        </>
      )}

      <SectionShell key={section.id} id={section.id} n={part} title={section.heading}>
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4">{body}</div>
      </SectionShell>

      {section.id === 'field' && lesson.code_refs.length > 0 && <CodeRefs refs={lesson.code_refs} />}
      {section.id === 'concept' && <Connects ids={lesson.prereq_terms} />}

      {last && (
        <footer className="grid gap-4 pt-1">
          <LessonDone lessonId={lesson.id} title={lesson.title_he} completed={completed} />
          <span className="text-sm text-t2">
            נבדק מול מקורות חיצוניים: <Ltr>{lesson.verified}</Ltr>
          </span>
          <NoteTools kind="lesson" refId={lesson.id} />
          <LessonDiscussion lessonId={lesson.id} />
        </footer>
      )}

      <PhoneActionBar>
        <nav aria-label="ניווט בין חלקי השיעור" className="flex w-full min-w-0 gap-2">
          <Button
            variant="outline"
            className="shrink-0 px-0 w-touch"
            disabled={part === 1}
            aria-label={part > 1 ? `לתחנה הקודמת: ${name(part - 1)}` : 'לתחנה הקודמת'}
            onClick={() => onPart(part - 1)}
          >
            <ChevronRight aria-hidden="true" className="size-4.5" />
          </Button>
          <Button variant="outline" className="shrink-0" aria-haspopup="dialog" aria-label={`תוכן השיעור, ${part}/${total}`} onClick={() => setSheet('parts')} icon={<List className="size-4.5" aria-hidden="true" />}>
            <span dir="ltr" className="tabular-nums">
              {part}/{total}
            </span>
          </Button>
          {!last ? (
            <Button className="min-w-0 flex-1" onClick={() => onPart(part + 1)}>
              <span className="truncate">הבא: {name(part + 1)}</span>
              <ChevronLeft aria-hidden="true" className="size-4.5 shrink-0" />
            </Button>
          ) : next ? (
            <AppLink to={`/lesson/${next.id}`} className="min-w-0 flex-1 no-underline">
              <Button tabIndex={-1} className="w-full">
                <span className="truncate">לשיעור הבא</span>
                <ChevronLeft aria-hidden="true" className="size-4.5 shrink-0" />
              </Button>
            </AppLink>
          ) : (
            <AppLink to={`/path/${lesson.module}`} className="min-w-0 flex-1 no-underline">
              <Button tabIndex={-1} className="w-full">
                חזרה לפרק
              </Button>
            </AppLink>
          )}
        </nav>
      </PhoneActionBar>

      <Sheet open={sheet === 'parts'} onOpenChange={close} title="תוכן השיעור" hideTitle hideClose fit>
        <ol className="m-0 list-none p-0">
          {lesson.sections.map((s, i) => (
            <li key={s.id}>
              <button
                type="button"
                aria-current={i + 1 === part ? 'step' : undefined}
                onClick={() => {
                  onPart(i + 1);
                  setSheet(null);
                }}
                className={cn(ROW, 'px-1 py-0')}
              >
                <StationMark line={line} state={i + 1 === part ? 'current' : i + 1 < part ? 'done' : 'open'} first={i === 0} last={i === total - 1} />
                <span className={cn('min-w-0 flex-1 py-2.5 text-md', i + 1 === part && 'font-semibold')}>
                  <IsoNode>{s.heading}</IsoNode>
                </span>
                {i + 1 === part && <span className="shrink-0 text-xs text-t2">אתם כאן</span>}
              </button>
            </li>
          ))}
        </ol>
      </Sheet>

      <Sheet open={sheet === 'options'} onOpenChange={close} title="טקסט ואפשרויות" detents={['full']}>
        <div className="grid gap-4">
          <div className="grid gap-2">
            <b>גודל טקסט</b>
            <SegmentedControl
              label="גודל טקסט"
              value={String(prefs.textScale)}
              onValueChange={(v) => setPref('textScale', Number(v) as TextScale)}
              items={TEXT_SCALES.map((s) => ({ value: String(s), label: SCALE_LABEL[s] }))}
            />
            <p className="m-0 rounded-md bg-fill px-3 py-2.5 text-prose">כך ייראה הטקסט בשיעור.</p>
          </div>
          <div className="grid justify-items-start gap-2">
            <b>רמת הסבר</b>
            {levelSwitch}
          </div>
          <div className="flex flex-wrap gap-2">
            <DoneToggle lessonId={lesson.id} title={lesson.title_he} completed={completed} />
            <Button
              variant="outline"
              size="sm"
              icon={<NotebookPen className="size-4" aria-hidden="true" />}
              onClick={() => {
                setSheet(null);
                openGap();
              }}
            >
              חסר לי כאן
            </Button>
          </div>
          {chapter.length > 0 && (
            <div className="grid gap-1">
              <b>
                <IsoNode>{chapterTitle ?? 'שיעורי הפרק'}</IsoNode>
              </b>
              <ul className="m-0 list-none p-0">
                {chapter.map((l) => (
                  <li key={l.id} className="border-t border-bd first:border-t-0">
                    <LinkRow to={`/lesson/${l.id}`} title={<IsoNode>{l.title_he}</IsoNode>} sub={`${l.minutes} דק׳${l.id === lesson.id ? ' · אתם כאן' : ''}`} className={cn('px-1', l.id === lesson.id && 'bg-pri-s')} />
                  </li>
                ))}
              </ul>
            </div>
          )}
          {(prev || next) && (
            <ul className="m-0 list-none p-0">
              {prev && (
                <li>
                  <LinkRow to={`/lesson/${prev.id}`} title="השיעור הקודם" sub={<IsoNode>{prev.title_he}</IsoNode>} className="px-1" />
                </li>
              )}
              {next && (
                <li className="border-t border-bd">
                  <LinkRow to={`/lesson/${next.id}`} title="השיעור הבא" sub={<IsoNode>{next.title_he}</IsoNode>} className="px-1" />
                </li>
              )}
            </ul>
          )}
        </div>
      </Sheet>
    </article>
  );
}
