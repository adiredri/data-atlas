import { useMemo, useState } from 'react';
import { Clock, Map as MapIcon } from 'lucide-react';
import { AppLink, Button, EmptyState, IconForward, IsoNode, PhoneNavBar, ProgressRing, SkeletonBlock, useDevice } from '@/ui';
import { Surface, Tile } from '@/ui/kit';
import { ROLE_TRACKS } from './curriculum';
import { content } from './content';
import { useAsync } from './hooks';
import { lessonSequence, mergeModules, orderForTrack, weightFor, type PathModule } from './order';
import { buildColumns } from './pathMap';
import { LessonList, ModuleProgress, ModuleSideMenu, RoleMenu, StageStepper, StageTimeline, visOf } from './PathMapView';
import { progress, useProgress, type ProgressState } from './progress';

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
  const track = p.track ?? 'bi_de';
  // the stage the learner picked in the stepper, and the chapter that was open then: it stays in force for a cross-cutting topic, which has no stage of its own
  const [stagePick, setStagePick] = useState<{ stage: string; module: string } | null>(null);

  const built = useMemo(() => new Map((res.status === 'ready' ? res.data : []).map((m) => [m.id, m])), [res]);
  const modules = useMemo(() => mergeModules(res.status === 'ready' ? res.data : []), [res]);
  const ordered = useMemo(() => orderForTrack(modules, track), [modules, track]);
  const next = useMemo(() => nextLesson(ordered.filter((m) => m.built), p), [ordered, p]);
  const map = useMemo(() => buildColumns(modules, ordered, p, (m) => weightFor(track, m.id, built.get(m.id)?.roles)), [modules, ordered, p, track, built]);

  if (res.status === 'loading') return <SkeletonBlock lines={8} />;
  if (res.status === 'error') return <EmptyState icon={<MapIcon />} title="לא הצלחנו לטעון את המסלול" hint="בדקו את החיבור ונסו שוב." action={<Button onClick={() => location.reload()}>נסה שוב</Button>} />;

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
    <Surface className="flex items-center gap-4" as="section">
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
    </Surface>
  );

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

  const stageLabel = selColumn ? `שלב ${selColumn.index}` : 'נושא חוצה';
  const chapterNo = sel.id === 'm-1' ? 'פרק' : `פרק ${Number(sel.id.slice(1))}`;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5">
      {/* one header: the title and progress, the stages as the filter, the role picker centred under it */}
      <Surface as="section" className="grid gap-5">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <div className="min-w-0 flex-1 basis-80">
            <h1 className="text-2xl font-bold tracking-tight lg:text-3xl">
              <IsoNode>מפת הלמידה</IsoNode>
            </h1>
            <p className="mt-1 text-base text-t2">
              {modulesBuilt} פרקים · {totalDone} מתוך {seq.length} שיעורים הושלמו
              {next && (
                <>
                  {' · '}השיעור הבא: <IsoNode>{next.lesson.title_he}</IsoNode>
                </>
              )}
            </p>
          </div>
          <ProgressRing small value={pct} label={`התקדמות במסלול: ${pct}%`} />
        </div>
        <StageStepper bare columns={map.columns} current={nextModuleId} selected={column?.stage.id ?? ''} onSelect={(id) => setStagePick({ stage: id, module: selId })} />
        <div className="flex justify-center">
          <RoleMenu track={track} onChange={(id) => progress.setTrack(id)} />
        </div>
      </Surface>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(var(--container-card),var(--container-sidemenu))_minmax(0,1fr)]">
        <ModuleSideMenu column={column} cross={map.cross} selId={selId} />
        <section aria-label="הפרק הפתוח" className="cq grid grid-cols-[minmax(0,1fr)] gap-4" id="module">
          <Surface as="section" className="grid gap-4">
            <div className="flex items-center gap-4">
              <Tile icon={v.icon} tone={v.tone} size="xl" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-t2">
                  {chapterNo} · {stageLabel}
                </p>
                <h2 className="text-xl font-bold lg:text-2xl">
                  <IsoNode>{sel.title_he}</IsoNode>
                </h2>
                <p className="text-base text-t2">
                  <IsoNode>{sel.summary}</IsoNode>
                </p>
              </div>
              {selStation && <ModuleProgress s={selStation} />}
            </div>
            {sel.built && next && selId === nextModuleId && (
              <div className="flex items-center gap-3 border-t border-bd pt-4">
                <AppLink to={`/lesson/${next.lesson.id}`} className="no-underline">
                  <Button variant="secondary" tabIndex={-1} icon={<IconForward className="size-4" />}>
                    {p.lessons[next.lesson.id]?.reached ? 'המשך שיעור' : 'התחל שיעור'}
                  </Button>
                </AppLink>
                <span className="min-w-0 truncate text-base text-t2">
                  הבא בתור: <IsoNode>{next.lesson.title_he}</IsoNode> · {next.lesson.minutes} דק׳
                </span>
              </div>
            )}
          </Surface>
          {sel.built ? (
            <LessonList module={sel} p={p} nextLessonId={nextLessonId} />
          ) : (
            <EmptyState icon={<Clock />} title="המודול הזה עוד בכתיבה" hint="השיעורים שלו מתווספים בהדרגה. אפשר להמשיך במודולים האחרים." />
          )}
        </section>
      </div>
    </div>
  );
}
