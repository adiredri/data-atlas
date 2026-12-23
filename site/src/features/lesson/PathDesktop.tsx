import { useMemo } from 'react';
import { Clock, Target } from 'lucide-react';
import { AppLink, Button, EmptyState, IconForward, IsoNode, cn } from '@/ui';
import { DisclosureChevron } from '@/ui/Disclosure';
import { FilterBar, FilterField } from '@/ui/FilterBar';
import { ListRail, RailPane, type RailItem } from '@/ui/ListRail';
import { Tile } from '@/ui/kit';
import type { StationState } from '@/ui/Station';
import { ROLE_TRACKS } from './curriculum';
import { ActionsBar, ChapterHeader, LessonsBox } from './LessonParts';
import { MapRail, type MapStop } from './MapRail';
import type { PathModule } from './order';
import type { MapColumn, Station } from './pathMap';
import { RoleMenu, STAGE_VIS, stageState } from './PathMapView';
import { progress, type ProgressState } from './progress';
import { ResetButton } from './ResetProgress';
import { TopicField, type Topic } from './TopicPath';
import { TrackMap } from './TrackMap';
import { lineOfModule, type TrackMapData } from './trackMapData';

const CHAPTER: Record<Station['state'], StationState> = { done: 'done', progress: 'started', next: 'current', idle: 'open', soon: 'open' };

/** Rail items for the chapters of one stage (or the cross-cutting topics): each chapter is a stop, in the colour of its line on the map. */
export function chapterItems(stations: Station[]): RailItem[] {
  return stations.map((s) => ({
    id: s.module.id,
    label: s.module.title_he,
    sub: s.module.built && s.total ? `${s.total} שיעורים` : 'בקרוב',
    station: { state: CHAPTER[s.state], line: lineOfModule(s.module.id) },
    badge: s.module.built && s.total ? `${s.done}/${s.total}` : undefined,
    to: `/path/${s.module.id}`,
  }));
}

interface Props {
  topic: Topic;
  onTopic: (t: Topic) => void;
  track: string;
  columns: MapColumn[];
  cross: Station[];
  sel: PathModule;
  selId: string;
  selColumn?: MapColumn;
  /** the stage whose chapters rail 3 lists */
  column?: MapColumn;
  crossPicked: boolean;
  nextModuleId: string | null;
  /** the page is the map itself (`/path`), not one chapter's own address */
  entry: boolean;
  next: { module: PathModule; lesson: { id: string; title_he: string; minutes: number } } | null;
  p: ProgressState;
  trackMap: TrackMapData;
  pct: number;
  onPickStage: (stageId: string) => void;
  onPickCross: () => void;
}

/**
 * The learning map on desktop (round 7, T2): the main sidebar, then the map (rail 2), the chapters of the chosen stage (rail 3, a
 * piano list with search) and the content: a filter bar on top (topic, role) and one white pane that is the only thing that scrolls.
 */
export function PathDesktop(props: Props) {
  const { topic, onTopic, entry, track, columns, cross, sel, selId, selColumn, column, crossPicked, nextModuleId, next, p, pct } = props;
  const line = lineOfModule(sel.id);
  const role = ROLE_TRACKS.find((t) => t.id === track)?.label ?? 'המסלול שלי';
  const stages: MapStop[] = useMemo(
    () =>
      columns.map((c) => {
        const st = stageState(c, nextModuleId);
        const done = c.stations.filter((s) => s.state === 'done').length;
        return { id: c.stage.id, label: `שלב ${c.index} · ${c.stage.he}`, sub: `${done}/${c.stations.length} פרקים`, state: st, n: c.index, tag: st === 'current' ? 'עכשיו' : undefined };
      }),
    [columns, nextModuleId],
  );
  const railStations = crossPicked ? cross : (column?.stations ?? []);
  const stageLabel = selColumn ? `שלב ${selColumn.index} · ${selColumn.stage.he}` : 'נושא חוצה';
  const chapterNext = sel.built ? sel.lessons.find((l) => !p.lessons[l.id]?.completed) : undefined;
  const nextLessonId = next?.lesson.id ?? null;
  const chapterDone = sel.lessons.filter((l) => p.lessons[l.id]?.completed).length;
  const chapterPct = sel.lessons.length ? Math.round((chapterDone / sel.lessons.length) * 100) : 0;
  const chapterIds = useMemo(() => sel.lessons.map((l) => l.id), [sel]);
  const stageIds = railStations.flatMap((s) => s.module.lessons.map((l) => l.id));

  return (
    <RailPane
      menu={
        <MapRail
          id="path-map"
          label="מפת הלמידה"
          heading="מפת הלמידה"
          width="16.5rem"
          percent={pct}
          stops={stages}
          activeId={crossPicked ? undefined : column?.stage.id}
          onSelect={props.onPickStage}
          foldedChildren={
            cross.length > 0 ? (
              <button
                type="button"
                title="נושאים חוצים"
                aria-label="נושאים חוצים"
                aria-current={crossPicked ? 'step' : undefined}
                onClick={props.onPickCross}
                className={cn('motion-state grid size-10 place-items-center rounded-md border-0 bg-transparent transition-colors hover:bg-fill-2', crossPicked && 'bg-pri-s ring-2 ring-inset ring-pri')}
              >
                <Tile icon={STAGE_VIS.cross!.icon} tone="gray" size="s" className="rounded-full" />
              </button>
            ) : undefined
          }
        >
          {cross.length > 0 && (
            <button
              type="button"
              onClick={props.onPickCross}
              aria-current={crossPicked ? 'step' : undefined}
              className={cn(
                'motion-state mt-1 flex min-h-12 w-full min-w-0 items-center gap-2.5 rounded-lg border-0 px-1.5 py-1.5 text-start transition-[background-color,box-shadow]',
                crossPicked ? 'bg-pri-s ring-1 ring-inset ring-pri/35' : 'bg-transparent hover:bg-fill-2',
              )}
            >
              <Tile icon={STAGE_VIS.cross!.icon} tone="gray" size="s" className="rounded-full" />
              <span className="grid min-w-0 flex-1 gap-px">
                <span className="text-sm leading-snug font-semibold">נושאים חוצים</span>
                <span className="text-xs text-t2">{cross.length} פרקים בכל השלבים</span>
              </span>
              <DisclosureChevron open={false} />
            </button>
          )}
        </MapRail>
      }
      rail={
        <ListRail
          id="path-chapters"
          wrapLabels
          label="תפריט הפרקים"
          width="17rem"
          searchable
          activeId={selId}
          items={chapterItems(railStations)}
          empty="אין פרקים בשלב הזה"
        />
      }
      filters={
        <FilterBar id="path" label="סינון המסלול" summary={`${topic === 'all' ? 'הכול' : topic} · ${role}`}>
          <div className="flex min-w-0 flex-1 flex-wrap items-center justify-evenly gap-x-8 gap-y-1.5">
            <TopicField value={topic} onChange={onTopic} />
            <FilterField label="תפקיד">
              <RoleMenu track={track} onChange={(id) => progress.setTrack(id)} compact />
            </FilterField>
          </div>
        </FilterBar>
      }
      contentLabel="הפרק הפתוח"
      contentClassName="cq"
    >
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-4">
        <ChapterHeader
          map={entry ? <TrackMap data={props.trackMap} className="h-88" /> : undefined}
          line={line}
          caption={
            <>
              {stageLabel}, מסלול <IsoNode>{role}</IsoNode>
            </>
          }
          title={<IsoNode>{sel.title_he}</IsoNode>}
          summary={<IsoNode>{sel.summary}</IsoNode>}
          percent={chapterPct}
          count={`${chapterDone} מתוך ${sel.lessons.length}`}
          countLabel="שיעורים בפרק"
        />
        {sel.built ? (
          <LessonsBox line={line} lessons={sel.lessons} p={p} nextLessonId={nextLessonId} />
        ) : (
          <EmptyState icon={<Clock />} title="המודול הזה עוד בכתיבה" hint="השיעורים שלו מתווספים בהדרגה. אפשר להמשיך במודולים האחרים." />
        )}
        {sel.built && (
          <ActionsBar>
            {chapterNext && (
              <AppLink to={`/lesson/${chapterNext.id}`} className="no-underline">
                <Button tabIndex={-1} icon={<IconForward className="size-4" />}>
                  {p.lessons[chapterNext.id]?.reached ? 'להמשיך ללמוד' : 'להתחיל ללמוד'}
                </Button>
              </AppLink>
            )}
            <AppLink to="/arena?go=1" className="no-underline">
              <Button variant="outline" tabIndex={-1} icon={<Target className="size-4" aria-hidden="true" />}>
                לתרגילים בזירה
              </Button>
            </AppLink>
            <ResetButton scope={{ name: `הפרק ${sel.title_he}`, lessonIds: chapterIds }} label="איפוס הפרק" variant="quiet" />
            {stageIds.length > 0 && <ResetButton scope={{ name: stageLabel, lessonIds: stageIds }} label="איפוס השלב" variant="quiet" />}
          </ActionsBar>
        )}
      </div>
    </RailPane>
  );
}
