import { useMemo } from 'react';
import { ArrowLeft, Check, CircleDot, Clock, Map as MapIcon } from 'lucide-react';
import { AppLink, Button, Display, EmptyState, Eyebrow, IsoNode, ProgressBar, SkeletonBlock, cn } from '@/ui';
import { COVERAGE_HE } from './curriculum';
import { content } from './content';
import { useAsync } from './hooks';
import { lessonSequence, mergeModules, orderForTrack, weightFor, type PathModule } from './order';
import { buildColumns } from './pathMap';
import { RoleMenu, TransitMap } from './PathMapView';
import { progress, statusOf, useProgress, type ProgressState } from './progress';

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

const STATUS_HE = { new: 'חדש', inprogress: 'בתהליך', done: 'הושלם', locked: 'נעול' } as const;

function LessonRow({ index, lesson, state }: { index: number; lesson: PathModule['lessons'][number]; state: keyof typeof STATUS_HE }) {
  return (
    <li className="border-b border-bd last:border-b-0">
      <AppLink to={`/lesson/${lesson.id}`} className="grid min-h-touch grid-cols-[calc(var(--spacing)*7)_minmax(0,1fr)_auto] items-center gap-x-3 py-2.5 text-t1 no-underline hover:bg-s2 lg:px-2">
        <span className="font-display text-lg font-bold text-t2" aria-hidden="true">
          {index}
        </span>
        <span className="grid min-w-0 gap-0.5">
          <span className="text-base font-semibold">
            <IsoNode>{lesson.title_he}</IsoNode>
          </span>
          <span className="truncate text-xs text-t2" dir="ltr" lang="en">
            {lesson.title_en}
          </span>
        </span>
        <span className="flex items-center gap-3 text-xs text-t2">
          <span>{lesson.minutes} דק׳</span>
          <span className={cn('inline-flex items-center gap-1 font-semibold', state === 'done' ? 'text-ok-ink' : state === 'inprogress' ? 'text-pri-ink' : '')}>
            {state === 'done' ? <Check className="size-3.5" aria-hidden="true" /> : state === 'inprogress' ? <CircleDot className="size-3.5" aria-hidden="true" /> : null}
            {state === 'new' ? '' : STATUS_HE[state]}
          </span>
        </span>
      </AppLink>
    </li>
  );
}

export default function PathPage({ params }: { params: { module?: string } }) {
  const res = useAsync(() => content.modules(), 'modules');
  const p = useProgress();
  const track = p.track ?? 'bi_de';

  const built = useMemo(() => new Map((res.status === 'ready' ? res.data : []).map((m) => [m.id, m])), [res]);
  const modules = useMemo(() => mergeModules(res.status === 'ready' ? res.data : []), [res]);
  const ordered = useMemo(() => orderForTrack(modules, track), [modules, track]);
  const next = useMemo(() => nextLesson(ordered.filter((m) => m.built), p), [ordered, p]);
  const map = useMemo(() => buildColumns(modules, ordered, p, (m) => weightFor(track, m.id, built.get(m.id)?.roles)), [modules, ordered, p, track, built]);

  if (res.status === 'loading') return <SkeletonBlock lines={8} />;
  if (res.status === 'error') return <EmptyState icon={<MapIcon />} title="לא הצלחנו לטעון את המסלול" hint="בדקו את החיבור ונסו שוב." action={<Button onClick={() => location.reload()}>נסה שוב</Button>} />;

  const selId = params.module && modules.some((m) => m.id === params.module) ? params.module : (next?.module.id ?? ordered[0]?.id ?? 'm-1');
  const sel = modules.find((m) => m.id === selId)!;
  const seq = lessonSequence(modules);
  const totalDone = seq.filter((l) => p.lessons[l.id]?.completed).length;
  const pct = seq.length ? Math.round((totalDone / seq.length) * 100) : 0;
  const nextLink = next && (
    <AppLink to={`/lesson/${next.lesson.id}`} className="no-underline">
      <Button tabIndex={-1} icon={<ArrowLeft className="size-4" aria-hidden="true" />}>
        {p.lessons[next.lesson.id]?.reached ? 'המשך שיעור' : 'התחל שיעור'}
      </Button>
    </AppLink>
  );

  return (
    <div className="grid gap-8">
      <header className="grid gap-3 pt-2">
        <Eyebrow>המסלול</Eyebrow>
        <Display>
          <IsoNode>מפת הלמידה</IsoNode>
        </Display>
        <p className="max-w-prose text-md text-t2">
          <IsoNode>כל מודול הוא תחנה. הקו הרציף הוא מה שהתפקיד שבחרתם צריך, והקו המקווקו הוא ענף אופציונלי.</IsoNode>
        </p>
        <RoleMenu track={track} onChange={(id) => progress.setTrack(id)} />
      </header>

      <section aria-label="ההתקדמות שלי" className="grid items-center gap-4 border-y border-bd py-4 sm:grid-cols-[minmax(0,1fr)_auto]">
        <div className="grid gap-2">
          <span className="text-sm text-t2">
            {totalDone} מתוך {seq.length} שיעורים הושלמו
          </span>
          <ProgressBar value={pct} label={`התקדמות במסלול: ${pct}%`} />
          {next && (
            <b className="text-md">
              השיעור הבא: <IsoNode>{next.lesson.title_he}</IsoNode>
            </b>
          )}
        </div>
        <div className="hidden lg:block">{nextLink}</div>
      </section>

      <TransitMap columns={map.columns} cross={map.cross} selected={selId} />

      <section aria-labelledby="module-title" className="grid gap-4 scroll-mt-4" id="module">
        <div className="grid gap-2 border-t-2 border-t1 pt-4">
          <Eyebrow>{sel.id === 'm-1' ? 'תחנה' : `תחנה · מודול ${Number(sel.id.slice(1))}`}</Eyebrow>
          <h2 id="module-title" className="font-display text-2xl font-bold">
            <IsoNode>{sel.title_he}</IsoNode>
          </h2>
          <p className="text-end text-sm text-t2" dir="ltr" lang="en">
            {sel.title_en}
          </p>
          <p className="max-w-prose text-md">
            <IsoNode>{sel.summary}</IsoNode>
          </p>
          <p className="text-sm text-t2">
            {COVERAGE_HE[sel.coverage]}
            {!sel.built && ' · בקרוב'}
          </p>
        </div>
        {sel.built ? (
          <ol className="m-0 grid list-none p-0">
            {sel.lessons.map((l, i) => (
              <LessonRow key={l.id} index={i + 1} lesson={l} state={statusOf(p.lessons[l.id]) as keyof typeof STATUS_HE} />
            ))}
          </ol>
        ) : (
          <EmptyState icon={<Clock />} title="המודול הזה עוד בכתיבה" hint="השיעורים שלו מתווספים בהדרגה. אפשר להמשיך במודולים האחרים." />
        )}
      </section>

      {next && (
        <div className="sticky bottom-[calc(var(--spacing-tabbar)+var(--safe-bottom))] z-10 border-t border-bd bg-bg/95 px-1 py-2.5 lg:hidden">
          <div className="flex items-center justify-between gap-3">
            <span className="min-w-0 truncate text-sm font-semibold">
              <IsoNode>{next.lesson.title_he}</IsoNode>
            </span>
            {nextLink}
          </div>
        </div>
      )}
    </div>
  );
}
