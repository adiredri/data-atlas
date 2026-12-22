import { useMemo, useState } from 'react';
import { Target } from 'lucide-react';
import { AppLink, Button, IconForward, IsoNode, SegmentedControl } from '@/ui';
import { FilterBar, FilterField, ToggleChip } from '@/ui/FilterBar';
import { ListRail, RailPane, type RailItem } from '@/ui/ListRail';
import type { ModuleData } from './types';
import type { PathModule } from './order';
import { ActionsBar, ChapterHeader, LessonsBox, lessonStation, splitTitle } from './LessonParts';
import { useBarTitle } from '@/app/barTitle';
import { lineOf } from '@/ui/MapPanel';
import { MapRail, type MapStop } from './MapRail';
import { statusOf, type ProgressState } from './progress';
import { ResetButton } from './ResetProgress';

/** The topics of the path's filter bar: the core path and the three academies (a module belongs to one by its `academy` field). */
export type Topic = 'all' | 'sql' | 'python' | 'git';
export const TOPIC_LABEL: Record<Topic, string> = { all: 'הכול', sql: 'SQL', python: 'Python', git: 'Git' };
const ACADEMY_NAME: Record<Exclude<Topic, 'all'>, string> = { sql: 'אקדמיית SQL', python: 'אקדמיית Python', git: 'אקדמיית Git' };
const ARENA_QUERY: Record<Exclude<Topic, 'all'>, string> = { sql: '', python: '?l=py', git: '?l=git' };

/** The arena link of a chapter: its language and, in the SQL and Python academies, the chapter; `go=1` opens the first open exercise at once. */
function arenaHref(topic: Exclude<Topic, 'all'>, chapter: PathModule): string {
  const q = new URLSearchParams(ARENA_QUERY[topic]);
  if (chapter.academy === topic && topic !== 'git') q.set('m', chapter.id);
  q.set('go', '1');
  return `/arena?${q.toString()}`;
}

/** The "תחום" field of the path's filter bar: one segmented switch between the core map and an academy. */
export function TopicField({ value, onChange }: { value: Topic; onChange: (t: Topic) => void }) {
  return (
    <FilterField label="תחום">
      <SegmentedControl
        label="סינון המסלול לפי תחום"
        value={value}
        onValueChange={(v) => onChange(v as Topic)}
        items={(Object.keys(TOPIC_LABEL) as Topic[]).map((t) => ({ value: t, label: TOPIC_LABEL[t] }))}
      />
    </FilterField>
  );
}

const shortTitle = (t: string) => {
  const i = t.indexOf(':');
  return i > 0 && i < t.length - 1 ? t.slice(i + 1).trim() : t;
};

type Level = 'beginner' | 'advanced';

/**
 * An academy inside the path, on desktop (round 7, T2): its levels as the map (rail 2), the open level's lessons as a piano list
 * (rail 3), the filter bar with the topic switch and the level filter, and the level's header, lessons and two actions in the pane.
 */
export function TopicDesktop({ topic, onTopic, modules, p }: { topic: Exclude<Topic, 'all'>; onTopic: (t: Topic) => void; modules: ModuleData[]; p: ProgressState }) {
  const chapters: PathModule[] = useMemo(
    () =>
      modules
        .filter((m) => m.academy === topic)
        .sort((a, b) => a.order - b.order)
        .map((m) => ({
          id: m.id,
          stage: m.stage,
          coverage: m.coverage,
          title_he: m.title_he,
          title_en: m.title_en,
          summary: m.summary,
          academy: m.academy,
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
  useBarTitle(TOPIC_LABEL[topic], [{ label: 'מסלול', to: '/path' }]);
  const [pick, setPick] = useState<string | null>(null);
  const [levels, setLevels] = useState<Level[]>([]);
  const sel = chapters.find((m) => m.id === (pick ?? firstOpen?.id)) ?? chapters[0];
  if (!sel) return <p className="p-4 text-t2">האקדמיה עוד בבנייה.</p>;

  const all = chapters.flatMap((m) => m.lessons);
  const doneAll = all.filter((l) => p.lessons[l.id]?.completed).length;
  const pctAll = all.length ? Math.round((doneAll / all.length) * 100) : 0;
  const nextLesson = all.find((l) => !p.lessons[l.id]?.completed);

  const line = lineOf(topic);
  const stops: MapStop[] = chapters.map((m, i) => {
    const s = stat(m);
    const done = s.total > 0 && s.done === s.total;
    const now = m.id === firstOpen?.id && !done;
    return { id: m.id, label: `שלב ${i + 1} · ${shortTitle(m.title_he)}`, sub: `${s.done}/${s.total} שיעורים`, state: done ? 'done' : now ? 'current' : 'upcoming', n: i + 1, tag: now ? 'עכשיו' : undefined };
  });
  const shown = sel.lessons.filter((l) => levels.length === 0 || levels.includes(l.level <= 2 ? 'beginner' : 'advanced'));
  const items: RailItem[] = shown.map((l) => {
    const { head, tail } = splitTitle(l.title_he);
    return {
      id: l.id,
      label: head,
      sub: tail,
      station: { state: lessonStation(statusOf(p.lessons[l.id]), l.id === nextLesson?.id), line },
      badge: `${l.minutes} דק׳`,
      to: `/lesson/${l.id}`,
    };
  });
  const flip = (l: Level) => setLevels((cur) => (cur.includes(l) ? cur.filter((x) => x !== l) : [...cur, l]));

  return (
    <RailPane
      menu={
        <MapRail
          id={`path-map-${topic}`}
          label={`מפת ${TOPIC_LABEL[topic]}`}
          heading={`מפת ${TOPIC_LABEL[topic]}`}
          width="16.5rem"
          percent={pctAll}
          line={line}
          stops={stops}
          activeId={sel.id}
          onSelect={setPick}
        />
      }
      rail={<ListRail id={`path-lessons-${topic}`} wrapLabels label={`שיעורי ${TOPIC_LABEL[topic]}`} width="17rem" searchable activeId={nextLesson?.id} items={items} empty="אין שיעורים ברמה הזאת" />}
      filters={
        <FilterBar
          id="path"
          label="סינון המסלול"
          count={levels.length}
          onClear={() => setLevels([])}
          summary={`${TOPIC_LABEL[topic]}${levels.length ? ` · ${levels.map((l) => (l === 'beginner' ? 'מתחילים' : 'מתקדמים')).join(', ')}` : ''}`}
        >
          <div className="flex min-w-0 flex-1 flex-wrap items-center justify-evenly gap-x-8 gap-y-1.5">
            <TopicField value={topic} onChange={onTopic} />
            <FilterField label="רמה">
              <ToggleChip pressed={levels.includes('beginner')} onPressedChange={() => flip('beginner')}>
                מתחילים
              </ToggleChip>
              <ToggleChip pressed={levels.includes('advanced')} onPressedChange={() => flip('advanced')}>
                מתקדמים
              </ToggleChip>
            </FilterField>
          </div>
        </FilterBar>
      }
      contentLabel="הפרק הפתוח"
      contentClassName="cq"
    >
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-4">
        <ChapterHeader
          line={line}
          caption={ACADEMY_NAME[topic]}
          title={<IsoNode>{shortTitle(sel.title_he)}</IsoNode>}
          summary={<IsoNode>{sel.summary}</IsoNode>}
          percent={pctAll}
          count={`${doneAll} מתוך ${all.length}`}
          countLabel="שיעורים"
        />
        <LessonsBox line={line} lessons={shown} p={p} nextLessonId={nextLesson?.id ?? null} empty="אין בפרק הזה שיעורים ברמה שבחרתם." />
        <ActionsBar>
          {nextLesson && (
            <AppLink to={`/lesson/${nextLesson.id}`} className="no-underline">
              <Button tabIndex={-1} icon={<IconForward className="size-4" />}>
                להמשיך ללמוד
              </Button>
            </AppLink>
          )}
          <AppLink to={arenaHref(topic, sel)} className="no-underline">
            <Button variant="outline" tabIndex={-1} icon={<Target className="size-4" aria-hidden="true" />}>
              לתרגילים בזירה
            </Button>
          </AppLink>
          <ResetButton scope={{ name: `הפרק ${sel.title_he}`, lessonIds: sel.lessons.map((l) => l.id) }} label="איפוס הפרק" variant="quiet" />
          <ResetButton scope={{ name: ACADEMY_NAME[topic], lessonIds: all.map((l) => l.id) }} label="איפוס האקדמיה" variant="quiet" />
        </ActionsBar>
      </div>
    </RailPane>
  );
}
