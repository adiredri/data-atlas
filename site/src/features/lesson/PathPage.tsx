import { useBarTitle } from '@/app/barTitle';
import { useMemo, useState } from 'react';
import { Navigate, useSearchParams } from 'react-router';
import { Map as MapIcon } from 'lucide-react';
import { AppLink, Button, EmptyState, IconForward, IsoNode, PhoneNavBar, ProgressRing, SkeletonBlock, useDevice, usePhone } from '@/ui';
import { Tile } from '@/ui/kit';
import { ROLE_TRACKS } from './curriculum';
import { content } from './content';
import { useAsync } from './hooks';
import { isOffPath, lessonSequence, mergeModules, orderForTrack, weightFor, type PathModule } from './order';
import { buildColumns } from './pathMap';
import { shortTitle } from '../sql/SqlAcademyPage';
import { PathDesktop } from './PathDesktop';
import { ModulePhone } from './phone/ModulePhone';
import { PathPhone } from './phone/PathPhone';
import { LessonList, RoleMenu, StageTimeline, visOf } from './PathMapView';
import { progress, useProgress, type ProgressState } from './progress';
import { ResetButton } from './ResetProgress';
import { TrackMap } from './TrackMap';
import { buildTrackMap } from './trackMapData';
import { MapPanel } from '@/ui/MapPanel';
import { TOPIC_LABEL, TopicDesktop, type Topic } from './TopicPath';

export function moduleDone(m: PathModule, p: ProgressState): { done: number; total: number } {
  const total = m.lessons.length;
  const done = m.lessons.filter((l) => p.lessons[l.id]?.completed).length;
  return { done, total };
}

/** The first lesson the learner has not completed, walking modules in the track's order. */
export function nextLesson(ordered: PathModule[], p: ProgressState) {
  for (const m of ordered) {
    for (const l of m.lessons) if (!p.lessons[l.id]?.completed) return { module: m, lesson: l };
  }
  return null;
}

export default function PathPage({ params }: { params: { module?: string } }) {
  const res = useAsync(() => content.modules(), 'modules');
  const p = useProgress();
  const device = useDevice();
  const phone = usePhone();
  const [sp, setSp] = useSearchParams();
  const topic: Topic = (['sql', 'python', 'git'] as const).find((t) => t === sp.get('t')) ?? 'all';
  const setTopic = (t: Topic) => setSp(t === 'all' ? {} : { t }, { replace: true });
  const track = p.track ?? 'bi_de';
  // the stage the learner picked in the stepper, and the chapter that was open then: it stays in force for a cross-cutting topic, which has no stage of its own
  const [stagePick, setStagePick] = useState<{
    stage: string;
    module: string;
  } | null>(null);

  const built = useMemo(() => new Map((res.status === 'ready' ? res.data : []).map((m) => [m.id, m])), [res]);
  const modules = useMemo(() => mergeModules(res.status === 'ready' ? res.data : []), [res]);
  const ordered = useMemo(() => orderForTrack(modules, track), [modules, track]);
  const next = useMemo(
    () =>
      nextLesson(
        ordered.filter((m) => m.built),
        p,
      ),
    [ordered, p],
  );
  const map = useMemo(() => buildColumns(modules, ordered, p, (m) => weightFor(track, m.id, built.get(m.id)?.roles)), [modules, ordered, p, track, built]);

  const trackMap = useMemo(() => buildTrackMap(res.status === 'ready' ? res.data : [], p, next?.module.id ?? null), [res, p, next]);

  // a chosen chapter's name goes to the top bar (the route only knows its id)
  useBarTitle(params.module ? modules.find((m) => m.id === params.module)?.title_he : undefined);

  if (res.status === 'loading') return <SkeletonBlock lines={8} />;
  if (res.status === 'error')
    return (
      <EmptyState
        icon={<MapIcon />}
        title="לא הצלחנו לטעון את המסלול"
        hint="בדקו את החיבור ונסו שוב."
        action={<Button onClick={() => location.reload()}>נסה שוב</Button>}
      />
    );

  // a SQL or Python academy chapter has no page on the path map: an old or shared /path/m36 link opens its academy
  const academyChapter = params.module ? res.data.find((m) => m.id === params.module && isOffPath(m)) : undefined;
  // on a phone an academy level is a screen of its own, and a topic of the path is that academy's page
  if (phone && !params.module && topic !== 'all') return <Navigate to={`/${topic}`} replace />;
  if (phone && academyChapter?.academy) {
    // the bar has room for the level's own name, not for "אקדמיית SQL, רמה 1:" before it
    const level = { ...academyChapter, title_he: shortTitle(academyChapter.title_he), built: true, lessons: academyChapter.lesson_index };
    return <ModulePhone key={level.id} module={level} back={`/${academyChapter.academy}`} p={p} />;
  }
  if (academyChapter?.academy) return <Navigate to={`/path?t=${academyChapter.academy}`} replace />;

  if (params.module && !modules.some((m) => m.id === params.module))
    return (
      <EmptyState
        icon={<MapIcon />}
        title="הפרק הזה לא נמצא"
        hint="ייתכן שהקישור ישן. חזרו למפת הלמידה."
        action={
          <AppLink to="/path">
            <Button tabIndex={-1}>למפת הלמידה</Button>
          </AppLink>
        }
      />
    );

  const selId = params.module && modules.some((m) => m.id === params.module) ? params.module : (next?.module.id ?? ordered[0]?.id ?? 'm-1');
  const sel = modules.find((m) => m.id === selId)!;
  const seq = lessonSequence(modules);
  const totalDone = seq.filter((l) => p.lessons[l.id]?.completed).length;
  const pct = seq.length ? Math.round((totalDone / seq.length) * 100) : 0;
  const nextModuleId = next?.module.id ?? null;
  const allStations = [...map.columns.flatMap((c) => c.stations), ...map.cross];
  const selStation = allStations.find((s) => s.module.id === selId);
  const selColumn = map.columns.find((c) => c.stations.some((s) => s.module.id === selId));
  const pickValid = stagePick && (stagePick.module === selId || sel.cross);
  const nextColumn = map.columns.find((c) => c.stations.some((s) => s.module.id === nextModuleId));
  // the stage whose chapters the side menu lists: the learner's pick, else the open chapter's stage, else (a cross-cutting topic) the stage they are working in
  const column = (pickValid ? map.columns.find((c) => c.stage.id === stagePick.stage) : undefined) ?? selColumn ?? nextColumn ?? map.columns[0];
  const modulesBuilt = modules.filter((m) => m.built).length;
  const nextLessonId = next?.lesson.id ?? null;
  const v = visOf(sel);

  const summary = (
    <MapPanel>
      <TrackMap data={trackMap} className="h-80" />
      <div className="flex items-center gap-4 border-t border-bd bg-s1 px-4 py-3.5">
      <div className="min-w-0 flex-1">
        <h2 className="text-md font-bold">
          <IsoNode>{ROLE_TRACKS.find((t) => t.id === track)?.label ?? 'המסלול שלי'}</IsoNode>
        </h2>
        <p className="text-sm text-t2">
          {modulesBuilt} פרקים · {totalDone} מתוך {seq.length} שיעורים הושלמו
        </p>
        {next && (
          <p className="mt-1 line-clamp-2 text-sm">
            השיעור הבא: <IsoNode>{next.lesson.title_he}</IsoNode>
          </p>
        )}
      </div>
      <ProgressRing value={pct} label={`התקדמות במסלול: ${pct}%`} />
      </div>
    </MapPanel>
  );

  if (phone) {
    if (params.module) return <ModulePhone key={selId} module={sel} stage={selColumn?.stage.he} back="/path" p={p} />;
    return (
      <PathPhone
        track={track}
        trackMap={trackMap}
        columns={map.columns}
        cross={map.cross}
        nextModuleId={nextModuleId}
        next={next?.lesson ?? null}
        done={totalDone}
        total={seq.length}
        modulesBuilt={modulesBuilt}
      />
    );
  }

  if (device === 'phone' && params.module && modules.some((m) => m.id === params.module)) {
    const done = moduleDone(sel, p);
    const mp = done.total ? Math.round((done.done / done.total) * 100) : 0;
    const firstOpen = sel.lessons.find((l) => !p.lessons[l.id]?.completed);
    return (
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
        <PhoneNavBar title={<IsoNode>{sel.title_he}</IsoNode>} heading to="/path" backLabel="חזרה למפת הלמידה" />
        <header className="grid justify-items-center gap-2 text-center">
          <Tile icon={v.icon} tone={v.tone} size="xl" />
          <p className="text-sm text-t2">
            {selStation ? `${done.total} שיעורים` : ''}
            {selColumn ? ` · שלב ${selColumn.stage.he}` : ''}
          </p>
          <ProgressRing small value={mp} label={`התקדמות בפרק: ${mp}%`} />
        </header>
        <LessonList module={sel} p={p} nextLessonId={firstOpen?.id ?? null} />
        {firstOpen && (
          <AppLink to={`/lesson/${firstOpen.id}`} className="no-underline">
            <Button tabIndex={-1} className="w-full" icon={<IconForward />}>
              {done.done > 0 ? 'להמשיך' : 'להתחיל'}
            </Button>
          </AppLink>
        )}
        <ResetButton scope={{ name: `הפרק ${sel.title_he}`, lessonIds: sel.lessons.map((l) => l.id) }} label="איפוס הפרק" variant="quiet" className="w-full" />
      </div>
    );
  }

  if (device === 'phone') {
    return (
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
        <h1 className="sr-only">מפת הלמידה</h1>
        <div className="flex justify-center">
          <RoleMenu track={track} onChange={(id) => progress.setTrack(id)} />
        </div>
        {summary}
        <StageTimeline columns={map.columns} cross={map.cross} current={nextModuleId} p={p} nextLessonId={nextLessonId} selectedModule={selId} />
      </div>
    );
  }

  const crossPicked = sel.cross && !pickValid;

  return (
    <>
      <h1 className="sr-only">{topic === 'all' ? 'מפת הלמידה' : `מפת הלמידה: ${TOPIC_LABEL[topic]}`}</h1>
      {topic !== 'all' && res.status === 'ready' ? (
        <TopicDesktop key={topic} topic={topic} onTopic={setTopic} modules={res.data} p={p} />
      ) : (
        <PathDesktop
          topic={topic}
          onTopic={setTopic}
          track={track}
          columns={map.columns}
          cross={map.cross}
          sel={sel}
          selId={selId}
          selColumn={selColumn}
          column={column}
          crossPicked={Boolean(crossPicked)}
          nextModuleId={nextModuleId}
          entry={!params.module}
          next={next}
          p={p}
          trackMap={trackMap}
          pct={pct}
          onPickStage={(id) => setStagePick({ stage: id, module: selId })}
          onPickCross={() => setStagePick(null)}
        />
      )}
    </>
  );
}
