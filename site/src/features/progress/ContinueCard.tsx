import { useMemo } from 'react';
import { Clock, Layers, Play } from 'lucide-react';
import { AppLink, Button, IconForward, IsoNode, ProgressRing, SkeletonBlock } from '@/ui';
import { Panel } from '@/ui/Panel';
import { Segs, Surface, Tile } from '@/ui/kit';
import { content } from '@/features/lesson/content';
import { useAsync } from '@/features/lesson/hooks';
import { lessonSequence, mergeModules, orderForTrack, type PathModule } from '@/features/lesson/order';
import { percentOf, useProgress, type ProgressState } from '@/features/lesson/progress';
import { usePointer } from './lib/resume';

export interface ContinueTarget {
  lessonId: string;
  title: string;
  moduleTitle: string;
  /** the module the lesson belongs to */
  moduleId: string;
  /** "resume" a lesson that was started and not finished, "next" the next one on the path, "start" for a new learner */
  kind: 'resume' | 'next' | 'start';
  /** 0..100 */
  percent: number;
  /** section reached, 1..10 */
  reached: number;
}

interface SeqEntry {
  id: string;
  title_he: string;
  module: string;
}

/**
 * Decides where "continue where I left off" goes. The lesson touched last wins if it is not finished; otherwise the next
 * lesson of the learner's role track that is not completed. Pure, so the rules are tested without a screen.
 */
export function pickContinue(
  pointerLesson: string | null,
  state: ProgressState,
  seq: SeqEntry[],
  nextId: string | null,
  moduleTitle: (id: string) => string,
): ContinueTarget | null {
  const byId = new Map(seq.map((l) => [l.id, l]));
  const make = (id: string, kind: ContinueTarget['kind']): ContinueTarget | null => {
    const l = byId.get(id);
    if (!l) return null;
    const s = state.lessons[id];
    return { lessonId: id, title: l.title_he, moduleTitle: moduleTitle(l.module), moduleId: l.module, kind, percent: percentOf(s), reached: s?.reached ?? 0 };
  };
  if (pointerLesson && byId.has(pointerLesson) && !state.lessons[pointerLesson]?.completed) {
    const t = make(pointerLesson, 'resume');
    if (t) return t;
  }
  if (nextId) {
    const started = (state.lessons[nextId]?.reached ?? 0) > 0;
    const anyDone = Object.values(state.lessons).some((l) => l.completed);
    return make(nextId, started ? 'resume' : anyDone ? 'next' : 'start');
  }
  return null;
}

/** The first lesson not completed, walking the modules in the track's order (same rule as the path page). */
function firstOpen(ordered: PathModule[], state: ProgressState): string | null {
  for (const m of ordered) for (const l of m.lessons) if (!state.lessons[l.id]?.completed) return l.id;
  return null;
}

export function useContinue() {
  const res = useAsync(() => content.modules(), 'modules');
  const state = useProgress();
  const pointer = usePointer();
  const track = state.track ?? 'bi_de';
  return useMemo(() => {
    if (res.status !== 'ready') return { status: res.status, target: null as ContinueTarget | null };
    const modules = mergeModules(res.data);
    const ordered = orderForTrack(modules, track).filter((m) => m.built);
    const titles = new Map(modules.map((m) => [m.id, m.title_he]));
    const target = pickContinue(pointer.lesson, state, lessonSequence(modules), firstOpen(ordered, state), (id) => titles.get(id) ?? '');
    return { status: 'ready' as const, target };
  }, [res, state, pointer.lesson, track]);
}

const LABEL = { resume: 'להמשיך מאיפה שעצרת', next: 'השיעור הבא שלך', start: 'מתחילים כאן' } as const;
const BUTTON = { resume: 'המשך לשיעור', next: 'התחל שיעור', start: 'התחל שיעור' } as const;

/** The first-class "continue where I left off" card (kit K-13): tile, title, segments under the text, a big ring at the left end, a calm button. */
export function ContinueCard({ className, compact }: { className?: string; /** home (round 9): a Panel with a one-row body (tile, title, segments, one short button) about 110px tall */ compact?: boolean }) {
  const { status, target } = useContinue();
  const pointer = usePointer();
  const mods = useAsync(() => content.modules(), 'modules');
  const state = useProgress();
  if (status === 'loading') return <SkeletonBlock lines={3} />;
  if (!target) {
    if (compact) {
      return (
        <Panel title="להמשיך מאיפה שעצרת" icon={<Play />} tone="navy" className={className}>
          <p className="m-0 text-sm text-t2">
            <IsoNode>עוד אין שיעור להמשיך. פתחו את המסלול ובחרו שיעור ראשון.</IsoNode>{' '}
            <AppLink to="/path" className="font-semibold text-pri-ink">
              למסלול
            </AppLink>
          </p>
        </Panel>
      );
    }
    return (
      <Surface className={className}>
        <p className="text-base text-t2">
          <IsoNode>עוד אין שיעור להמשיך. פתחו את המסלול ובחרו שיעור ראשון.</IsoNode>{' '}
          <AppLink to="/path" className="font-semibold text-pri-ink">
            למסלול
          </AppLink>
        </p>
      </Surface>
    );
  }
  const lessons = mods.status === 'ready' ? (mergeModules(mods.data).find((m) => m.id === target.moduleId)?.lessons ?? []) : [];
  const idx = Math.max(0, lessons.findIndex((l) => l.id === target.lessonId));
  const done = lessons.filter((l) => state.lessons[l.id]?.completed).length;
  const minutes = lessons[idx]?.minutes;
  const n = lessons.length;
  if (compact) {
    return (
      <Panel title={LABEL[target.kind]} icon={<Play />} tone="navy" className={className} bodyClassName="grid gap-2.5">
        <div className="flex items-center gap-3">
          <Tile icon={<Layers />} tone="teal" size="l" />
          <div className="grid min-w-0 flex-1 gap-1.5">
            <div className="min-w-0">
              <h3 className="m-0 truncate text-base font-semibold leading-snug">
                <IsoNode>{target.title}</IsoNode>
              </h3>
              <p className="m-0 truncate text-sm text-t2">
                <IsoNode>{target.moduleTitle}</IsoNode>
                {n > 0 && ` · שיעור ${idx + 1} מתוך ${n}`}
                {minutes ? ` · בערך ${minutes} דק׳` : ''}
              </p>
            </div>
            {n > 0 && <Segs total={n} done={done} />}
          </div>
          <AppLink to={`/lesson/${target.lessonId}`} className="shrink-0 no-underline">
            <Button variant="secondary" size="sm" tabIndex={-1} icon={<IconForward className="size-4" />}>
              {BUTTON[target.kind]}
            </Button>
          </AppLink>
        </div>
      </Panel>
    );
  }
  return (
    <Surface className={className}>
      <div className="grid gap-3.5">
        <div className="flex items-center justify-between gap-3 text-xs text-t2">
          <span className="font-semibold">
            {LABEL[target.kind]}
            {n > 0 && ` · שיעור ${idx + 1} מתוך ${n}`}
          </span>
          {minutes ? (
            <span className="inline-flex items-center gap-1">
              <Clock className="size-3.5" aria-hidden="true" />
              בערך {minutes} דק׳
            </span>
          ) : null}
        </div>
        <div className="flex items-center gap-3.5">
          <Tile icon={<Layers />} tone="teal" size="xl" />
          <div className="grid min-w-0 flex-1 gap-2">
            <div className="min-w-0">
              <h2 className="truncate text-lg font-bold leading-snug">
                <IsoNode>{target.title}</IsoNode>
              </h2>
              <p className="truncate text-sm text-t2">
                <IsoNode>{target.moduleTitle}</IsoNode>
              </p>
            </div>
            {n > 0 && <Segs total={n} done={done} />}
          </div>
          <ProgressRing value={target.percent} label={`התקדמות בשיעור: ${target.percent}%`} className="ms-3" />
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3">
          {pointer.problem && (
            <AppLink to={`/arena/${pointer.problem}`} className="no-underline">
              <Button variant="quiet" tabIndex={-1} icon={<Play className="size-4" aria-hidden="true" />}>
                הבעיה האחרונה
              </Button>
            </AppLink>
          )}
          <AppLink to={`/lesson/${target.lessonId}`} className="no-underline">
            <Button variant="secondary" tabIndex={-1} icon={<IconForward className="size-4" />}>
              {BUTTON[target.kind]}
            </Button>
          </AppLink>
        </div>
      </div>
    </Surface>
  );
}
