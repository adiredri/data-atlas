import { useMemo, useState } from 'react';
import { Check, Layers } from 'lucide-react';
import { AppLink, Button, IconForward, IsoNode, ProgressRing, SegmentedControl, cn } from '@/ui';
import { Tile } from '@/ui/kit';
import { Panel } from '@/ui/Panel';
import type { ModuleData } from './types';
import type { PathModule } from './order';
import { LessonList, STAGE_VIS } from './PathMapView';
import type { ProgressState } from './progress';

/** The topics of the path's filter bar: the core path and the three academies (SQL m20-25, Python m30-35, Git m50). */
export type Topic = 'all' | 'sql' | 'python' | 'git';
export const TOPIC_MODULES: Record<Exclude<Topic, 'all'>, RegExp> = { sql: /^m2[0-5]$/, python: /^m3[0-5]$/, git: /^m50$/ };
export const TOPIC_LABEL: Record<Topic, string> = { all: 'הכול', sql: 'SQL', python: 'Python', git: 'Git' };

/** The filter bar under the top bar (round 5, W2): one row that switches the path between the core map and an academy. */
export function TopicBar({ value, onChange }: { value: Topic; onChange: (t: Topic) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-lg border border-bd bg-s1 px-4 py-2 shadow-1">
      <span className="text-sm font-semibold text-t2">נושא</span>
      <SegmentedControl
        label="סינון המסלול לפי נושא"
        value={value}
        onValueChange={(v) => onChange(v as Topic)}
        items={(Object.keys(TOPIC_LABEL) as Topic[]).map((t) => ({ value: t, label: TOPIC_LABEL[t] }))}
      />
    </div>
  );
}

const shortTitle = (t: string) => {
  const i = t.indexOf(':');
  return i > 0 && i < t.length - 1 ? t.slice(i + 1).trim() : t;
};

/** An academy inside the path: its chapters as a vertical map on the start side, the open chapter's lessons beside it. */
export function TopicPath({ topic, modules, p }: { topic: Exclude<Topic, 'all'>; modules: ModuleData[]; p: ProgressState }) {
  const chapters: PathModule[] = useMemo(
    () =>
      modules
        .filter((m) => TOPIC_MODULES[topic].test(m.id))
        .sort((a, b) => a.order - b.order)
        .map((m) => ({
          id: m.id,
          stage: m.stage,
          coverage: m.coverage,
          title_he: m.title_he,
          title_en: m.title_en,
          summary: m.summary,
          built: true,
          order: m.order,
          lessons: m.lesson_index,
        })),
    [modules, topic],
  );
  const stat = (m: PathModule) => {
    const done = m.lessons.filter((l) => p.lessons[l.id]?.completed).length;
    return { done, total: m.lessons.length, pct: m.lessons.length ? Math.round((done / m.lessons.length) * 100) : 0 };
  };
  const firstOpen = chapters.find((m) => stat(m).done < stat(m).total) ?? chapters[0];
  const [pick, setPick] = useState<string | null>(null);
  const sel = chapters.find((m) => m.id === (pick ?? firstOpen?.id)) ?? chapters[0];
  if (!sel) return <p className="p-4 text-t2">האקדמיה עוד בבנייה.</p>;
  const all = chapters.flatMap((m) => m.lessons);
  const doneAll = all.filter((l) => p.lessons[l.id]?.completed).length;
  const pctAll = all.length ? Math.round((doneAll / all.length) * 100) : 0;
  const nextLesson = all.find((l) => !p.lessons[l.id]?.completed);
  const selStat = stat(sel);
  const vis = STAGE_VIS.serving!;

  return (
    <div className="grid min-h-0 gap-4 lg:grid-cols-[var(--container-map)_minmax(0,1fr)]">
      <Panel
        title={`מפת ${TOPIC_LABEL[topic]}`}
        icon={<Layers />}
        info={`${chapters.length} פרקים, ${doneAll} מתוך ${all.length} שיעורים הושלמו.`}
        className="flex min-h-0 flex-col"
        bodyClassName="min-h-0 flex-1 overflow-y-auto overscroll-contain !p-0"
      >
        <div className="flex items-center gap-3 border-b border-bd p-3">
          <ProgressRing small value={pctAll} label={`התקדמות ב${TOPIC_LABEL[topic]}: ${pctAll}%`} />
          <p className="min-w-0 flex-1 text-sm text-t2">
            {doneAll} מתוך {all.length} שיעורים
          </p>
        </div>
        <ol className="m-0 grid list-none gap-0 p-3" aria-label={`פרקי ${TOPIC_LABEL[topic]}`}>
          {chapters.map((m, i) => {
            const s = stat(m);
            const on = m.id === sel.id;
            const done = s.total > 0 && s.done === s.total;
            return (
              <li key={m.id} className="relative">
                {i < chapters.length - 1 && (
                  <span
                    aria-hidden="true"
                    className={cn('absolute start-6 top-10 bottom-0 w-1 -translate-x-1/2 rtl:translate-x-1/2 rounded-full', done ? 'bg-ok' : 'bg-fill')}
                  />
                )}
                <button
                  type="button"
                  onClick={() => setPick(m.id)}
                  aria-current={on ? 'step' : undefined}
                  className={cn(
                    'relative z-10 flex min-h-16 w-full items-start gap-3 rounded-md border-0 px-2 py-2 text-start motion-spring',
                    on ? 'bg-pri-s sel-mark' : 'bg-transparent hover:bg-fill-2',
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      'grid size-8 shrink-0 place-items-center rounded-full border-2 text-sm font-bold',
                      done ? 'border-ok bg-ok text-on-sys' : on ? 'border-pri bg-pri text-on-pri ring-4 ring-pri-m' : 'border-t3 bg-s1 text-t2',
                    )}
                  >
                    {done ? <Check className="size-4.5" strokeWidth={3.4} /> : i + 1}
                  </span>
                  <span className="grid min-w-0 flex-1 gap-0.5 pt-0.5">
                    <span className={cn('text-base leading-tight', on ? 'font-bold text-t1' : 'font-semibold text-t2')}>
                      <IsoNode>{shortTitle(m.title_he)}</IsoNode>
                    </span>
                    <span className="text-sm text-t2">
                      {s.done} מתוך {s.total} שיעורים
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </Panel>
      <section
        aria-label="הפרק הפתוח"
        className="cq grid min-h-0 min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-4 overflow-y-auto overscroll-contain lg:pe-1"
      >
        <Panel
          title={<IsoNode>{shortTitle(sel.title_he)}</IsoNode>}
          icon={vis.icon}
          actions={<ProgressRing small value={selStat.pct} label={`התקדמות בפרק: ${selStat.pct}%`} />}
        >
          <div className="flex items-center gap-4">
            <Tile icon={vis.icon} tone={vis.tone} size="xl" />
            <p className="min-w-0 flex-1 text-base text-t2">
              <IsoNode>{sel.summary}</IsoNode>
            </p>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-bd pt-4">
            {nextLesson && (
              <AppLink to={`/lesson/${nextLesson.id}`} className="no-underline">
                <Button variant="secondary" tabIndex={-1} icon={<IconForward className="size-4" />}>
                  להמשיך ללמוד
                </Button>
              </AppLink>
            )}
            <AppLink to={`/arena${topic === 'python' ? '?l=py' : topic === 'git' ? '?l=git' : ''}`} className="text-sm font-semibold">
              לתרגילים בזירה
            </AppLink>
          </div>
        </Panel>
        <LessonList module={sel} p={p} nextLessonId={nextLesson?.id ?? null} />
      </section>
    </div>
  );
}
