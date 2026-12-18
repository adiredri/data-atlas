import { useMemo, type ReactNode } from 'react';
import { BookOpen, Building2, CircleCheck, Clock, Database, FileCode2, Flame, GitBranch, Mic, Repeat, Target, Workflow, Mic as MicIcon, TrendingUp } from 'lucide-react';
import { AppLink, Button, IconEnter, IconForward, IsoNode, Ltr, ProgressRing, Skeleton } from '@/ui';
import { cn } from '@/ui/cn';
import { SectionTitle, Surface, Tag, Tile, type TileTone } from '@/ui/kit';
import { useAuth } from '@/platform/auth/store';
import { content } from '@/features/lesson/content';
import { useAsync as useLessonAsync } from '@/features/lesson/hooks';
import { useIndex } from '@/features/progress/hooks';
import { ContinueCard } from '@/features/progress/ContinueCard';
import { useProgressData } from '@/features/progress/lib/data';
import { dueCards } from '@/features/progress/lib/srs';
import { SignInNotice } from '@/features/progress/parts';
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

function ChevronRow({ children, to, className }: { children: ReactNode; to: string; className?: string }) {
  return (
    <AppLink to={to} className={cn('flex items-center gap-3.5 rounded-xl bg-s1 p-4 text-t1 no-underline shadow-1 motion-spring hover-lift lg:p-5', className)}>
      {children}
      <IconEnter className="size-5 shrink-0 text-t3" />
    </AppLink>
  );
}

function WeekCard({ now }: { now: Date }) {
  const bars = useWeek(now);
  const active = bars.filter((b) => b.count > 0).length;
  const max = Math.max(1, ...bars.map((b) => b.count));
  return (
    <Surface className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-bold">השבוע שלך</h2>
        <span className="text-xs font-bold text-pri-ink">{active} מתוך 7</span>
      </div>
      <div className="flex min-h-16 flex-1 items-end gap-1" role="img" aria-label={`פעילות ב-${active} ימים מתוך 7 השבוע`}>
        {bars.map((b, i) => (
          <i key={i} className={cn('block min-h-1.5 flex-1 rounded-sm', b.count > 0 ? 'bg-pri' : b.future ? 'bg-fill-2' : 'bg-fill')} style={{ height: `${Math.max(12, (b.count / max) * 100)}%` }} />
        ))}
      </div>
      <div className="flex justify-between text-xs text-t2" aria-hidden="true">
        {bars.map((b, i) => (
          <span key={i} className={cn('flex-1 text-center', b.today && 'font-bold text-t1')}>
            {b.letter}
          </span>
        ))}
      </div>
    </Surface>
  );
}

function StreakCard({ streak, best, bars }: { streak: number; best: number; bars: ReturnType<typeof useWeek> }) {
  if (streak === 0) {
    // no streak yet: an invitation in a normal card, not a loud orange block
    return (
      <section aria-label="רצף ימים" className="flex flex-col justify-center gap-2 rounded-xl bg-s1 p-4 shadow-1 lg:p-5">
        <Tile icon={<Flame />} tone="orange" />
        <b>עוד לא התחיל רצף</b>
        <p className="text-xs text-t2">שיעור או תרגיל אחד היום פותחים אותו.</p>
        {best > 0 && <span className="text-xs text-t2">השיא שלך: {best}</span>}
      </section>
    );
  }
  return (
    <section
      aria-label="רצף ימים"
      className="flex flex-col items-center justify-center gap-2.5 rounded-xl bg-linear-to-br from-sys-orange to-sys-pink p-4 text-center text-on-sys shadow-1 xl:bg-none xl:bg-s1 xl:p-5 xl:text-t1"
    >
      <span aria-hidden="true" className="hidden size-12 place-items-center rounded-md bg-sys-orange text-on-sys xl:grid">
        <Flame className="size-6" />
      </span>
      <p className="flex items-baseline justify-center gap-1.5 xl:flex-col xl:gap-0">
        <b className="text-3xl leading-none font-extrabold tabular-nums">{streak}</b>
        <Flame aria-hidden="true" className="size-5 self-center xl:hidden" />
        <span className="text-sm font-semibold whitespace-nowrap">ימים ברצף</span>
      </p>
      <div className="flex gap-1.5" aria-hidden="true">
        {bars.map((b, i) => (
          <i key={i} className={cn('size-2 rounded-full', b.count > 0 ? 'bg-white xl:bg-sys-orange' : 'bg-white/35 xl:bg-fill')} />
        ))}
      </div>
      {best > streak && <span className="text-xs opacity-80 xl:text-t2 xl:opacity-100">השיא שלך: {best}</span>}
    </section>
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
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:gap-7">
      <header className="grid grid-cols-[minmax(0,1fr)] gap-1 lg:pt-2">
        <h1 className="text-sm font-medium text-t2 lg:text-2xl lg:font-bold lg:tracking-tight lg:text-t1">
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
        <section aria-label="המשך מאיפה שעצרת" className="grid grid-cols-2 gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,0.75fr)]">
          <ContinueCard className="max-xl:col-span-2 xl:col-span-1" />
          <WeekCard now={now} />
          <StreakCard streak={data.streak} best={data.streakBest} bars={bars} />
        </section>
      </Reveal>

      <Reveal>
        <section aria-labelledby="today-title" className="grid gap-3">
          <SectionTitle id="today-title">היום</SectionTitle>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {daily.challenge && (
              <ChevronRow to={`/arena/${daily.challenge.id}`}>
                <Tile icon={<Target />} tone="orange" />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-t2">אתגר היום</p>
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
                  <p className="text-xs font-semibold text-t2">מושג היום</p>
                  <p className="line-clamp-2 font-bold">
                    <IsoNode>{daily.term.en}</IsoNode>
                  </p>
                  <p className="line-clamp-2 text-xs text-t2">
                    <IsoNode>{daily.term.short}</IsoNode>
                  </p>
                </div>
              </ChevronRow>
            )}
            <ChevronRow to="/hub" className="md:max-xl:col-span-2">
              <Tile icon={<CircleCheck />} tone="green" />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-t2">הפרויקט</p>
                <p className="line-clamp-2 font-bold">מה רץ אצלנו בלילה</p>
                <p className="line-clamp-2 text-xs text-t2">הטבלאות, הריצות וההחלטות של פרויקט העמלות</p>
              </div>
            </ChevronRow>
          </div>
        </section>
      </Reveal>

      <Reveal>
        <section aria-labelledby="areas-title" className="grid gap-3">
          <SectionTitle id="areas-title">התחומים שלך</SectionTitle>
          <ul className="m-0 grid list-none grid-cols-1 gap-4 p-0 sm:grid-cols-2 xl:grid-cols-4">
            {areas.map((a) => {
              const sub = a.sub(counts);
              return (
                <li key={a.id}>
                  <AppLink to={a.to} className="flex h-full items-center gap-3 rounded-xl bg-s1 px-4 py-3.5 text-t1 no-underline shadow-1 motion-spring hover-lift">
                    <Tile icon={a.icon} tone={a.tone} />
                    <span className="min-w-0 flex-1">
                      <b className="block truncate">
                        <IsoNode>{a.label}</IsoNode>
                      </b>
                      {sub && <span className="block truncate text-xs text-t2">{sub}</span>}
                    </span>
                    {a.percent != null && a.percent > 0 && <ProgressRing small value={a.percent} label={`התקדמות ב${a.label}: ${a.percent}%`} />}
                  </AppLink>
                </li>
              );
            })}
          </ul>
        </section>
      </Reveal>

      <Reveal>
        <section aria-labelledby="foryou-title" className="grid gap-3">
          <SectionTitle id="foryou-title">בשבילך</SectionTitle>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Surface className="flex flex-col gap-3">
              <div className="flex items-center gap-3.5">
                <Tile icon={<Repeat />} tone="pink" />
                <div className="min-w-0 flex-1">
                  <b>{auth.status !== 'authed' ? 'חזרות מרווחות' : due > 0 ? (due === 1 ? 'מושג אחד לחזרה' : `${due} מושגים לחזרה`) : 'אין חזרות ממתינות'}</b>
                  <p className="text-xs text-t2">
                    {auth.status !== 'authed' ? 'חזרות נשמרות בחשבון: מושגים ושאלות שחוזרים בדיוק כשצריך.' : due > 0 ? 'חזרה קצרה שומרת אותם בזיכרון.' : 'שיעור שתסיימו יוסיף קלפים.'}
                  </p>
                </div>
              </div>
              {auth.status === 'authed' && due > 0 && (
                <div className="flex justify-end">
                  <AppLink to="/progress/review" className="no-underline">
                    <Button variant="secondary" size="sm" tabIndex={-1} icon={<IconForward className="size-4" />}>
                      לחזור עכשיו
                    </Button>
                  </AppLink>
                </div>
              )}
            </Surface>
            <Surface className="flex flex-col gap-3">
              <div className="flex items-center gap-3.5">
                <Tile icon={<MicIcon />} tone="red" />
                <div className="min-w-0 flex-1">
                  <b>שאלת ראיון</b>
                  <p className="text-xs text-t2">תרגול קצר של שאלות מראיונות אמיתיים, עם תשובה לדוגמה.</p>
                </div>
              </div>
              <div className="flex justify-end">
                <AppLink to="/interview" className="no-underline">
                  <Button variant="secondary" size="sm" tabIndex={-1} icon={<IconForward className="size-4" />}>
                    לענות
                  </Button>
                </AppLink>
              </div>
            </Surface>
          </div>
        </section>
      </Reveal>

      {(data.lessons > 0 || data.problems > 0 || data.minutes > 0) && (
        <Reveal>
          <section aria-labelledby="activity-title" className="grid gap-3">
            <SectionTitle id="activity-title">הפעילות שלך</SectionTitle>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              {[
                { tone: 'indigo' as const, icon: <Clock />, value: data.minutes >= 60 ? (data.minutes / 60).toFixed(1) : String(data.minutes), label: data.minutes >= 60 ? 'שעות למידה' : 'דקות למידה' },
                { tone: 'green' as const, icon: <CircleCheck />, value: String(data.lessons), label: 'שיעורים הושלמו' },
                { tone: 'blue' as const, icon: <TrendingUp />, value: String(data.problems), label: 'תרגילים נפתרו' },
              ].map((k) => (
                <Surface key={k.label} className="flex items-center gap-3.5 !py-4">
                  <Tile icon={k.icon} tone={k.tone} size="m" />
                  <div className="leading-tight">
                    <Ltr className="block text-xl font-extrabold tabular-nums">{k.value}</Ltr>
                    <span className="text-xs text-t2">{k.label}</span>
                  </div>
                </Surface>
              ))}
            </div>
          </section>
        </Reveal>
      )}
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
