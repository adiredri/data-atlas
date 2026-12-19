import { useMemo, type ReactNode } from 'react';
import { BookOpen, Building2, CircleCheck, Database, FileCode2, GitBranch, Mic, Repeat, Target, Workflow, Mic as MicIcon } from 'lucide-react';
import { AppLink, IconEnter, IsoNode, Ltr, ProgressRing, Skeleton } from '@/ui';
import { cn } from '@/ui/cn';
import { SectionTitle, Surface, Tag, Tile, type TileTone } from '@/ui/kit';
import { useAuth } from '@/platform/auth/store';
import { content } from '@/features/lesson/content';
import { useAsync as useLessonAsync } from '@/features/lesson/hooks';
import { useIndex } from '@/features/progress/hooks';
import { ContinueCard } from '@/features/progress/ContinueCard';
import { useProgressData } from '@/features/progress/lib/data';
import { dueCards } from '@/features/progress/lib/srs';
import { topWeakSpots } from '@/features/progress/lib/weak';
import { SignInNotice } from '@/features/progress/parts';
import { LiveWidget } from './LiveWidget';
import { Dashboard, STAT_ICONS } from './Dashboard';
import { Reveal } from './Reveal';
import { greeting, useDaily, useWeek } from './useHomeData';

/** What each area holds, from the built content (nothing is shown until the manifest arrives). */
function useAreaCounts(): Record<string, number> {
  const res = useLessonAsync(() => content.manifest(), 'manifest');
  return useMemo(() => {
    if (res.status !== 'ready') return {};
    const a = res.data.areas;
    const out: Record<string, number> = {};
    for (const [k, v] of Object.entries(a)) out[k] = v?.count ?? 0;
    return out;
  }, [res]);
}

function ChevronRow({ children, to, className, chevron = true }: { children: ReactNode; to: string; className?: string; chevron?: boolean }) {
  return (
    <AppLink to={to} className={cn('flex items-center gap-3.5 rounded-xl bg-s1 p-4 text-t1 no-underline shadow-1 motion-spring hover-lift lg:p-4', className)}>
      {children}
      {chevron && <IconEnter className="size-5 shrink-0 text-t3" />}
    </AppLink>
  );
}

interface AreaDef {
  id: string;
  to: string;
  label: string;
  tone: TileTone;
  icon: ReactNode;
  /** how the line under the label is written */
  sub: (c: Record<string, number>) => string | null;
  percent?: number | null;
}

export default function HomePage() {
  const auth = useAuth();
  const data = useProgressData();
  const index = useIndex();
  const counts = useAreaCounts();
  const now = useMemo(() => new Date(), []);
  const daily = useDaily(now);
  const bars = useWeek(now);

  const totalLessons = index.status === 'ready' ? index.data.lessons.length : 0;
  const due = dueCards(data.srs, now).length;
  const weakCount = topWeakSpots(data.weak, 999).length;
  const first = auth.status === 'authed' ? (auth.profile?.display_name || auth.profile?.username || '').split(' ')[0] : '';
  const sqlPct = daily.total('sql') ? Math.round((daily.solved('sql') / daily.total('sql')) * 100) : 0;
  const pyPct = daily.total('python') ? Math.round((daily.solved('python') / daily.total('python')) * 100) : 0;
  const gitPct = daily.total('git') ? Math.round((daily.solved('git') / daily.total('git')) * 100) : 0;
  const allSolved = daily.total('sql') + daily.total('python') + daily.total('git');
  const arenaPct = allSolved ? Math.round(((daily.solved('sql') + daily.solved('python') + daily.solved('git')) / allSolved) * 100) : 0;
  const pathPct = totalLessons ? Math.round((data.lessons / totalLessons) * 100) : 0;

  const areas: AreaDef[] = [
    { id: 'sql', to: '/sql', label: 'SQL', tone: 'indigo', icon: <Database />, sub: () => `${daily.total('sql')} תרגילים`, percent: sqlPct },
    { id: 'python', to: '/python', label: 'Python', tone: 'green', icon: <FileCode2 />, sub: () => `${daily.total('python')} תרגילים`, percent: pyPct },
    { id: 'arena', to: '/arena', label: 'זירה', tone: 'orange', icon: <Target />, sub: () => `${allSolved} תרגילים`, percent: arenaPct },
    { id: 'path', to: '/path', label: 'מסלול', tone: 'blue', icon: <Workflow />, sub: (c) => (c.path ? `${c.path} שיעורים` : null), percent: pathPct },
    { id: 'hub', to: '/hub', label: 'הפרויקט', tone: 'teal', icon: <Workflow />, sub: () => 'הטבלאות וההחלטות', percent: null },
    { id: 'org', to: '/org', label: 'ארגון ועסקים', tone: 'purple', icon: <Building2 />, sub: () => 'מי עושה מה בחברה', percent: null },
    { id: 'interview', to: '/interview', label: 'ראיונות', tone: 'red', icon: <Mic />, sub: (c) => (c.interview ? `${c.interview} שאלות` : null), percent: null },
    { id: 'git', to: '/arena?l=git', label: 'Git', tone: 'red', icon: <GitBranch />, sub: () => `${daily.total('git')} תרגילים`, percent: gitPct },
    { id: 'library', to: '/library', label: 'מילון', tone: 'pink', icon: <BookOpen />, sub: (c) => (c.glossary ? `${c.glossary.toLocaleString('he-IL')} מושגים` : null), percent: null },
  ];

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] content-start gap-6 lg:gap-7">
      <header className="grid grid-cols-[minmax(0,1fr)] gap-1 rounded-lg border border-bd bg-s1 px-5 py-4 shadow-1">
        <h1 className="text-sm font-medium text-t2 lg:text-xl lg:font-bold lg:tracking-tight lg:text-t1">
          {greeting(now)}
          {first && (
            <>
              , <IsoNode>{first}</IsoNode>
            </>
          )}
        </h1>
        <p className="text-sm text-t2 max-lg:hidden">
          <IsoNode>כל עולם הנתונים על גבי פרויקט אמיתי: עמלות סוכני ביטוח, מהקליטה ועד הדשבורד.</IsoNode>
        </p>
        {auth.status === 'anon' && <SignInNotice />}
      </header>

      {index.status === 'loading' ? (
        <HomeSkeleton />
      ) : (
        <>

      <Reveal>
        <div className="cq">
          <section aria-label="המשך מאיפה שעצרת" className="grid grid-cols-[minmax(0,1fr)] items-stretch gap-4 @q-md:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
            <ContinueCard className="flex flex-col justify-center" />
            <LiveWidget streak={data.streak} best={data.streakBest} bars={bars} challenge={daily.challenge} term={daily.term} />
          </section>
        </div>
      </Reveal>

      <Reveal>
        <div className="cq">
          <Dashboard
            week={bars}
            stats={[
              { tone: 'green', icon: STAT_ICONS.lessons, value: String(data.lessons), label: 'שיעורים הושלמו', to: '/path' },
              { tone: 'blue', icon: STAT_ICONS.problems, value: String(data.problems), label: 'תרגילים נפתרו', to: '/arena' },
              { tone: 'pink', icon: STAT_ICONS.due, value: String(due), label: 'חזרות ממתינות', to: '/progress/review' },
              { tone: 'orange', icon: STAT_ICONS.weak, value: String(weakCount), label: 'נקודות חולשה', to: '/progress/weak' },
              { tone: 'purple', icon: STAT_ICONS.points, value: data.points.toLocaleString('he-IL'), label: 'נקודות' },
              { tone: 'indigo', icon: STAT_ICONS.path, value: `${pathPct}%`, label: 'התקדמות במסלול', to: '/path' },
            ]}
            bars={[
              { label: 'מסלול', percent: pathPct, tone: 'bg-sys-blue' },
              { label: 'SQL', percent: sqlPct, tone: 'bg-sys-indigo' },
              { label: 'Python', percent: pyPct, tone: 'bg-sys-green' },
              { label: 'Git', percent: gitPct, tone: 'bg-sys-red' },
            ]}
          />
        </div>
      </Reveal>

      <Reveal>
        <section aria-labelledby="today-title" className="grid gap-4">
          <SectionTitle id="today-title">היום</SectionTitle>
          <div className="grid-fit card-md !items-start">
            {daily.challenge && (
              <ChevronRow to={`/arena/${daily.challenge.id}`}>
                <Tile icon={<Target />} tone="orange" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-t2">אתגר היום</p>
                  <p className="line-clamp-2 font-bold">
                    <Ltr>{String(daily.challenge.number).padStart(3, '0')}</Ltr> · <IsoNode>{daily.challenge.title}</IsoNode>
                  </p>
                  <div className="mt-1.5 flex gap-1.5">
                    <Tag tone={daily.challenge.difficulty === 'easy' ? 'green' : daily.challenge.difficulty === 'hard' ? 'red' : 'orange'}>
                      {daily.challenge.difficulty === 'easy' ? 'קל' : daily.challenge.difficulty === 'hard' ? 'קשה' : 'בינוני'}
                    </Tag>
                  </div>
                </div>
              </ChevronRow>
            )}
            {daily.term && (
              <ChevronRow to={`/term/${daily.term.id}`}>
                <Tile icon={<BookOpen />} tone="pink" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-t2">מושג היום</p>
                  <p className="line-clamp-2 font-bold">
                    <IsoNode>{daily.term.en}</IsoNode>
                  </p>
                  <p className="line-clamp-3 max-w-find text-sm text-t2">
                    <IsoNode>{daily.term.short}</IsoNode>
                  </p>
                </div>
              </ChevronRow>
            )}
            <ChevronRow to="/hub">
              <Tile icon={<CircleCheck />} tone="green" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-t2">הפרויקט</p>
                <p className="line-clamp-2 font-bold">מה רץ אצלנו בלילה</p>
                <p className="line-clamp-2 max-w-find text-sm text-t2">הטבלאות, הריצות וההחלטות של פרויקט העמלות</p>
              </div>
            </ChevronRow>
          </div>
        </section>
      </Reveal>

      <Reveal>
        <section aria-labelledby="areas-title" className="grid gap-3">
          <SectionTitle id="areas-title">התחומים שלך</SectionTitle>
          <div className="cq">
            <ul className="m-0 grid-auto list-none items-stretch p-0 card-tile max-sm:grid-cols-2 sm:grid-cols-3 cq-ultra:grid-cols-9">
              {areas.map((a) => {
                const sub = a.sub(counts);
                return (
                  <li key={a.id} className="max-sm:last:col-span-2">
                    <AppLink to={a.to} className="relative grid h-full content-center justify-items-center gap-2.5 rounded-xl bg-s1 p-4 text-center text-t1 no-underline shadow-1 motion-spring hover-lift">
                      <Tile icon={a.icon} tone={a.tone} />
                      {a.percent != null && a.percent > 0 && <ProgressRing small value={a.percent} label={`התקדמות ב${a.label}: ${a.percent}%`} className="absolute end-3 top-3" />}
                      <span className="min-w-0 max-w-full">
                        <b className="line-clamp-2 block break-words">
                          <IsoNode>{a.label}</IsoNode>
                        </b>
                        {sub && <span className="line-clamp-2 block break-words text-sm text-t2">{sub}</span>}
                      </span>
                    </AppLink>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>
      </Reveal>

      <Reveal>
        <section aria-labelledby="foryou-title" className="grid gap-3">
          <SectionTitle id="foryou-title">בשבילך</SectionTitle>
          <div className="grid-fit card-xl !items-start">
            {(() => {
              const title = auth.status !== 'authed' ? 'חזרות מרווחות' : due > 0 ? (due === 1 ? 'מושג אחד לחזרה' : `${due} מושגים לחזרה`) : 'אין חזרות ממתינות';
              const sub = auth.status !== 'authed' ? 'חזרות נשמרות בחשבון' : due > 0 ? 'חזרה קצרה שומרת אותם בזיכרון' : 'שיעור שתסיימו יוסיף קלפים';
              const body = (
                <>
                  <Tile icon={<Repeat />} tone="pink" />
                  <div className="min-w-0 flex-1">
                    <b className="block">{title}</b>
                    <p className="max-w-find text-sm text-t2">{sub}</p>
                  </div>
                  {auth.status === 'authed' && due > 0 && <IconEnter className="size-5 shrink-0 text-t3" />}
                </>
              );
              return auth.status === 'authed' && due > 0 ? (
                <ChevronRow to="/progress/review" chevron={false}>
                  {body}
                </ChevronRow>
              ) : (
                <Surface className="flex items-center gap-3.5">{body}</Surface>
              );
            })()}
            <ChevronRow to="/interview">
              <Tile icon={<MicIcon />} tone="red" />
              <div className="min-w-0 flex-1">
                <b className="block">שאלת ראיון</b>
                <p className="max-w-find text-sm text-t2">תרגול קצר של שאלות מראיונות אמיתיים</p>
              </div>
            </ChevronRow>
          </div>
        </section>
      </Reveal>

        </>
      )}
    </div>
  );
}


/**
 * The home blocks while the lesson index loads (board S-05): the same blocks, grey and shimmering, so nothing jumps.
 * The greeting above them does not wait for the index, so the first screen paints as soon as the app code runs.
 */
function HomeSkeleton() {
  return (
    <div role="status" aria-label="טוען" className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <Skeleton className="h-40 w-full rounded-xl" />
      <div className="grid grid-cols-2 gap-3">
        <Skeleton className="h-28 rounded-xl" />
        <Skeleton className="h-28 rounded-xl" />
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-16 rounded-xl" />
        ))}
      </div>
    </div>
  );
}
