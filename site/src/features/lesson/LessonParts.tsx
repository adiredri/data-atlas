import type { ReactNode } from 'react';
import { AppLink, IconEnter, IsoNode, ProgressRing, cn } from '@/ui';
import { LineBar, MapPanel, type LineId } from '@/ui/MapPanel';
import { Panel } from '@/ui/Panel';
import { Station, type StationState } from '@/ui/Station';
import type { LessonIndexEntry } from './types';
import { statusOf, type ProgressState } from './progress';

/** "SELECT ו-FROM: מסתכלים על טבלה" -> the name before the colon and the line after it. */
export function splitTitle(t: string): { head: string; tail?: string } {
  const i = t.indexOf(':');
  if (i > 1 && i < t.length - 2) return { head: t.slice(0, i).trim(), tail: t.slice(i + 1).trim() };
  return { head: t };
}

/** The stop a lesson is on its chapter's line. */
export function lessonStation(state: 'new' | 'inprogress' | 'done', next?: boolean): StationState {
  return state === 'done' ? 'done' : next ? 'current' : state === 'inprogress' ? 'started' : 'open';
}

/**
 * The lessons of one chapter as a line of the map (UX10): a header with the count, then one stop per lesson (title, minutes,
 * "you are here" on the next one). It is only as tall as its rows.
 */
export function LessonsBox({
  lessons,
  p,
  nextLessonId,
  title = 'השיעורים בפרק',
  empty,
  line = 'core',
}: {
  lessons: LessonIndexEntry[];
  p: ProgressState;
  nextLessonId: string | null;
  title?: string;
  empty?: ReactNode;
  line?: LineId;
}) {
  const done = lessons.filter((l) => p.lessons[l.id]?.completed).length;
  return (
    <Panel title={title} actions={<span className="text-sm font-semibold text-pri-ink tabular-nums">{done} מתוך {lessons.length}</span>} bodyClassName="!p-2">
      {lessons.length === 0 ? (
        <p className="m-0 p-3 text-sm text-t2">{empty ?? 'אין שיעורים להצגה.'}</p>
      ) : (
        <ol className="m-0 grid list-none grid-cols-[minmax(0,1fr)] p-0">
          {lessons.map((l, i) => {
            const isNext = l.id === nextLessonId;
            const { head, tail } = splitTitle(l.title_he);
            return (
              <li key={l.id}>
                <AppLink
                  to={`/lesson/${l.id}`}
                  className={cn(
                    'motion-state flex min-h-14 items-center gap-3 rounded-md px-3 text-t1 no-underline transition-colors hover:bg-fill-2',
                    isNext && 'bg-pri-s',
                  )}
                >
                  <Station line={line} state={lessonStation(statusOf(p.lessons[l.id]), isNext)} first={i === 0} last={i === lessons.length - 1} />
                  <span className="grid min-w-0 flex-1 py-2">
                    <span className="line-clamp-2 text-base leading-snug font-semibold">
                      <IsoNode>{tail ? `${head}: ${tail}` : head}</IsoNode>
                    </span>
                    <span className="text-sm text-t2">
                      {l.minutes} דק׳{isNext ? ', אתם כאן' : ''}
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
 * The head of a chapter or an academy level, on the map panel: a small caption, the name, one summary line, and the ring with its count.
 * `map` goes above it (the learning map on the path's first page).
 */
export function ChapterHeader({
  caption,
  title,
  summary,
  line = 'core',
  percent,
  count,
  countLabel,
  map,
}: {
  caption: ReactNode;
  title: ReactNode;
  summary?: ReactNode;
  line?: LineId;
  percent: number;
  count: string;
  countLabel: string;
  map?: ReactNode;
}) {
  return (
    <MapPanel as="div">
      {map}
      <header className={cn('flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-3.5 lg:px-5', map && 'border-t border-bd bg-s1')}>
        <LineBar line={line} />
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
    </MapPanel>
  );
}

/** The row of actions under a chapter's lessons: stays at the bottom of the pane while the list scrolls. */
export function ActionsBar({ children }: { children: ReactNode }) {
  return <div data-fab-avoid className="sticky bottom-0 z-10 -mx-4 -mb-4 flex flex-wrap items-center gap-2 border-t border-bd bg-s1/95 px-4 py-3 backdrop-blur-glass">{children}</div>;
}
