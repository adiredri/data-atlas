import type { ReactNode } from 'react';
import { Check, Database, FileText, Layers, ListChecks, Play } from 'lucide-react';
import { AppLink, IconEnter, IsoNode, ProgressRing, cn } from '@/ui';
import { CardRow, IconCard } from '@/ui/IconCard';
import { Panel } from '@/ui/Panel';
import { Tile, type TileTone } from '@/ui/kit';
import type { Tone } from '@/ui/shell/Nav';
import type { LessonIndexEntry } from './types';
import { statusOf, type ProgressState } from './progress';

/** "SELECT ו-FROM: מסתכלים על טבלה" -> the name before the colon and the line after it. */
export function splitTitle(t: string): { head: string; tail?: string } {
  const i = t.indexOf(':');
  if (i > 1 && i < t.length - 2) return { head: t.slice(0, i).trim(), tail: t.slice(i + 1).trim() };
  return { head: t };
}

/** The mark of a lesson in a list: a check (done), a navy play button (the one to do next), or its number. Never one icon for every row. */
export function NumMark({ state, next, n, className }: { state: 'new' | 'inprogress' | 'done'; next?: boolean; n: number; className?: string }) {
  if (state === 'done')
    return (
      <span aria-hidden="true" className={cn('grid size-6 shrink-0 place-items-center rounded-full bg-ok text-on-sys', className)}>
        <Check className="size-3.5" strokeWidth={3.4} />
      </span>
    );
  if (next)
    return (
      <span aria-hidden="true" className={cn('grid size-6 shrink-0 place-items-center rounded-full bg-pri text-on-pri', className)}>
        <Play className="size-3 fill-current" />
      </span>
    );
  return (
    <span aria-hidden="true" className={cn('grid size-6 shrink-0 place-items-center rounded-full bg-fill text-xs font-bold text-t2 tabular-nums', className)}>
      {n}
    </span>
  );
}

/**
 * The lessons of one chapter as a container (round 7): a header with the count, then one calm row per lesson (mark, title, minutes,
 * "you are here" on the next one, a chevron). It is only as tall as its rows.
 */
export function LessonsBox({
  lessons,
  p,
  nextLessonId,
  title = 'השיעורים בפרק',
  empty,
}: {
  lessons: LessonIndexEntry[];
  p: ProgressState;
  nextLessonId: string | null;
  title?: string;
  empty?: ReactNode;
}) {
  const done = lessons.filter((l) => p.lessons[l.id]?.completed).length;
  return (
    <Panel title={title} icon={<ListChecks />} actions={<span className="text-sm font-semibold text-pri-ink tabular-nums">{done} מתוך {lessons.length}</span>} bodyClassName="!p-2">
      {lessons.length === 0 ? (
        <p className="m-0 p-3 text-sm text-t2">{empty ?? 'אין שיעורים להצגה.'}</p>
      ) : (
        <ol className="m-0 grid list-none grid-cols-[minmax(0,1fr)] gap-1.5 p-0">
          {lessons.map((l, i) => {
            const isNext = l.id === nextLessonId;
            const { head, tail } = splitTitle(l.title_he);
            return (
              <li key={l.id}>
                <AppLink
                  to={`/lesson/${l.id}`}
                  className={cn(
                    'motion-state flex min-h-14 items-center gap-3 rounded-md border border-bd bg-s1 px-3 py-2 text-t1 no-underline transition-colors hover:bg-fill-2',
                    isNext && 'border-pri-m bg-pri-s/40',
                  )}
                >
                  <NumMark state={statusOf(p.lessons[l.id])} next={isNext} n={i + 1} />
                  <span className="grid min-w-0 flex-1">
                    <span className="truncate text-base leading-snug font-semibold">
                      <IsoNode>{tail ? `${head}: ${tail}` : head}</IsoNode>
                    </span>
                    <span className="text-sm text-t2">
                      {l.minutes} דק׳{isNext ? ' · אתה כאן' : ''}
                    </span>
                  </span>
                  <IconEnter className="size-4.5 shrink-0 text-t3" />
                </AppLink>
              </li>
            );
          })}
        </ol>
      )}
    </Panel>
  );
}

/**
 * The head of a chapter or an academy level: the small caption, the name big, one summary line, a tile on the start side and the
 * ring with its count on the end side. Stays compact: it is as tall as its text.
 */
export function ChapterHeader({
  caption,
  title,
  summary,
  tile,
  percent,
  count,
  countLabel,
}: {
  caption: ReactNode;
  title: ReactNode;
  summary?: ReactNode;
  tile?: ReactNode;
  percent: number;
  count: string;
  countLabel: string;
}) {
  return (
    <header className="flex flex-wrap items-center gap-x-4 gap-y-3">
      {tile}
      <div className="min-w-0 flex-1 basis-60">
        <p className="m-0 text-sm text-t2">{caption}</p>
        <h2 className="m-0 text-xl leading-tight font-bold text-t1">{title}</h2>
        {summary && <p className="m-0 mt-0.5 line-clamp-2 text-sm text-t2 lg:text-base">{summary}</p>}
      </div>
      <div className="flex shrink-0 items-center gap-3">
        <ProgressRing small value={percent} label={`${countLabel}: ${percent}%`} />
        <div className="grid">
          <b className="text-lg leading-tight tabular-nums">{count}</b>
          <span className="text-sm text-t2">{countLabel}</span>
        </div>
      </div>
    </header>
  );
}

const TOPIC_VIS: { icon: ReactNode; tone: Tone }[] = [
  { icon: <Database />, tone: 'blue' },
  { icon: <Layers />, tone: 'teal' },
  { icon: <FileText />, tone: 'orange' },
];

/** The first lessons of a chapter as up to three equal cards that share the row (round 9, spec 3.2): tile, name, one line. */
export function TopicCards({ lessons }: { lessons: LessonIndexEntry[] }) {
  const top = lessons.slice(0, 3);
  if (top.length === 0) return null;
  return (
    <CardRow cols={3} min="12rem" label="הנושאים הראשונים בפרק">
      {top.map((l, i) => {
        const { head, tail } = splitTitle(l.title_he);
        const v = TOPIC_VIS[i % TOPIC_VIS.length]!;
        return (
          <IconCard key={l.id} to={`/lesson/${l.id}`} icon={v.icon} tone={v.tone} title={head}>
            {tail ?? `${l.minutes} דק׳`}
          </IconCard>
        );
      })}
    </CardRow>
  );
}

/** The chapter's own head, one flat row (tile, name, one summary) instead of a card of its own. */
export function ChapterLine({ icon, tone, title, summary, meta }: { icon: ReactNode; tone: TileTone; title: ReactNode; summary?: ReactNode; meta?: ReactNode }) {
  return (
    <div className="flex min-w-0 items-start gap-3">
      <Tile icon={icon} tone={tone} size="xl" />
      <div className="min-w-0 flex-1">
        <h3 className="m-0 text-lg leading-snug font-bold">{title}</h3>
        {summary && <p className="m-0 text-sm text-t2">{summary}</p>}
        {meta && <p className="m-0 mt-0.5 text-sm text-t2">{meta}</p>}
      </div>
    </div>
  );
}

/** The row of actions under a chapter's lessons: stays at the bottom of the pane while the list scrolls. */
export function ActionsBar({ children }: { children: ReactNode }) {
  return <div data-fab-avoid className="sticky bottom-0 z-10 -mx-4 -mb-4 flex flex-wrap items-center gap-2 border-t border-bd bg-s1/95 px-4 py-3 backdrop-blur-glass">{children}</div>;
}
