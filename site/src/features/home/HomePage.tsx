import { useMemo, type ReactNode } from 'react';
import { useBarTitle } from '@/app/barTitle';
import { registry } from '@/app/features';
import { AppLink, Button, IconEnter, IconForward, IsoNode, Ltr, PhoneTopRow, ProgressRing, SearchButton, Skeleton, usePhone } from '@/ui';
import { cn } from '@/ui/cn';
import { LINE_BG, LINE_LABEL, LineBar, MapPanel, lineOf, type LineId } from '@/ui/MapPanel';
import { PagePane } from '@/ui/Panel';
import { useAuth } from '@/platform/auth/store';
import { content } from '@/features/lesson/content';
import { useAsync } from '@/features/lesson/hooks';
import { useProgress } from '@/features/lesson/progress';
import { TrackMap } from '@/features/lesson/TrackMap';
import { buildTrackMap, type TrackMapData } from '@/features/lesson/trackMapData';
import { useContinue, type ContinueTarget } from '@/features/progress/ContinueCard';
import { useTerms } from '@/features/progress/hooks';
import { useProgressData } from '@/features/progress/lib/data';
import { dueCards } from '@/features/progress/lib/srs';
import { topWeakSpots } from '@/features/progress/lib/weak';
import { SignInNotice } from '@/features/progress/parts';
import { greeting, useDaily, useWeek, type WeekBar } from './useHomeData';

const START = { resume: 'להמשיך בשיעור', next: 'להתחיל את השיעור', start: 'להתחיל ללמוד' } as const;

/** The home page (UX10): the learning map with the next station on it, then what to do today, the week, and what to strengthen. */
export default function HomePage() {
  const auth = useAuth();
  const now = useMemo(() => new Date(), []);
  const mods = useAsync(() => content.modules(), 'modules');
  const lessons = useProgress();
  const { target } = useContinue();
  const map = useMemo(() => (mods.status === 'ready' ? buildTrackMap(mods.data, lessons, target?.moduleId ?? null) : null), [mods, lessons, target?.moduleId]);
  const first = auth.status === 'authed' ? (auth.profile?.display_name || auth.profile?.username || '').split(' ')[0] : '';
  const hello = greeting(now) + (first ? `, ${first}` : '');
  useBarTitle(hello);
  const phone = usePhone();

  if (phone) return <PhoneHome hello={hello} map={map} target={target} now={now} anon={auth.status === 'anon'} />;

  return (
    <PagePane contentClassName="lg:rounded-none lg:border-0 lg:bg-transparent lg:p-0">
      <div className="grid min-h-full grid-cols-[minmax(0,1fr)] content-start gap-3.5 lg:h-full lg:grid-rows-[minmax(min-content,1.7fr)_minmax(min-content,1fr)_auto]">
        <h1 className="m-0 text-2xl font-bold tracking-tight lg:sr-only">
          <IsoNode>{hello}</IsoNode>
        </h1>
        {map ? <MapCard map={map} target={target} /> : <Skeleton className="h-96 w-full rounded-2xl" />}
        <div className="cq min-w-0">
          <div className="grid h-full grid-cols-[minmax(0,1fr)] gap-3.5 cq-wide:grid-cols-[1.2fr_1fr_1fr]">
            <TodayCard now={now} />
            <WeekCard now={now} />
            <WeakCard />
          </div>
        </div>
        <MoreAreas />
        {auth.status === 'anon' && <SignInNotice />}
      </div>
    </PagePane>
  );
}

function MapCard({ map, target }: { map: TrackMapData; target: ContinueTarget | null }) {
  return (
    <MapPanel label="המפה שלך" className="flex flex-col">
      <TrackMap data={map} className="h-80 lg:h-auto lg:min-h-88 lg:flex-1" />
      <div className="px-2.5 pb-2.5 lg:px-5 lg:pb-4">
        <NextStation target={target} />
      </div>
      <ul aria-label="התקדמות לפי קו" className="m-0 flex list-none flex-wrap items-center gap-x-6 gap-y-1.5 border-t border-bd bg-s1 px-4 py-2.5 text-sm lg:px-5">
        {map.lines.map((l) => (
          <li key={l.def.id} className="flex items-center gap-2">
            <i aria-hidden="true" className={cn('h-1.5 w-4.5 rounded-full', LINE_BG[l.def.id])} />
            <b className="font-semibold">{LINE_LABEL[l.def.id]}</b>
            <Ltr className="text-t2 tabular-nums">{l.percent}%</Ltr>
          </li>
        ))}
        {map.rest.total > 0 && (
          <li className="flex items-center gap-2">
            <i aria-hidden="true" className="h-1.5 w-4.5 rounded-full bg-t3" />
            <b className="font-semibold">ניהול וקריירה</b>
            <Ltr className="text-t2 tabular-nums">{map.rest.percent}%</Ltr>
          </li>
        )}
        <li className="text-t2 lg:ms-auto">
          {map.done} מתוך {map.total} שיעורים
        </li>
      </ul>
    </MapPanel>
  );
}

/** The next lesson, as the next stop on the line. */
function NextStation({ target }: { target: ContinueTarget | null }) {
  const mods = useAsync(() => content.modules(), 'modules');
  const state = useProgress();
  const box = 'rounded-xl border border-bd bg-s1 px-4 py-3.5 lg:px-5';
  if (!target)
    return (
      <div className={cn(box, 'flex flex-wrap items-center justify-between gap-3')}>
        <p className="m-0 text-base">עברתם את כל השיעורים במסלול. אפשר לחזור לכל תחנה מהמפה.</p>
        <AppLink to="/arena" className="no-underline">
          <Button tabIndex={-1}>לתרגל בזירה</Button>
        </AppLink>
      </div>
    );
  const list = (mods.status === 'ready' ? mods.data.find((m) => m.id === target.moduleId)?.lesson_index : undefined) ?? [];
  const i = list.findIndex((l) => l.id === target.lessonId);
  const done = list.filter((l) => state.lessons[l.id]?.completed).length;
  const minutes = list[i]?.minutes;
  const pct = list.length ? Math.round((done / list.length) * 100) : 0;
  return (
    <div className={cn(box, 'flex flex-wrap items-center gap-x-5 gap-y-3')}>
      <ProgressRing value={pct} label={`התקדמות בפרק: ${pct}%`} className="max-sm:order-1" />
      <div className="min-w-0 flex-1 basis-48">
        <p className="m-0 text-sm text-t2">
          התחנה הבאה, <IsoNode>{target.moduleTitle}</IsoNode>
        </p>
        <h2 className="m-0 text-xl leading-snug font-bold">
          <IsoNode>{target.title}</IsoNode>
        </h2>
        <p className="m-0 text-sm text-t2">
          {i >= 0 && `שיעור ${i + 1} מתוך ${list.length}`}
          {minutes ? `, בערך ${minutes} דק׳` : ''}
        </p>
      </div>
      <AppLink to={`/lesson/${target.lessonId}`} className="no-underline max-sm:order-2 max-sm:w-full">
        <Button tabIndex={-1} className="max-sm:w-full" icon={<IconForward className="size-4" />}>
          {START[target.kind]}
        </Button>
      </AppLink>
    </div>
  );
}

function Card({ title, end, children }: { title: string; end?: ReactNode; children: ReactNode }) {
  return (
    <section aria-label={title} className="flex min-w-0 flex-col rounded-xl border border-bd bg-s1 px-4 py-3.5 lg:px-5">
      <header className="mb-1 flex items-baseline justify-between gap-3">
        <h2 className="m-0 text-lg">{title}</h2>
        {end && <span className="text-sm text-t2">{end}</span>}
      </header>
      {children}
    </section>
  );
}

const MINUTES = { easy: 10, medium: 15, hard: 25 } as const;

interface TodayRow {
  id: string;
  line: LineId;
  to: string;
  title: string;
  sub: string;
  minutes: number;
}

/** The short things of the day: reviews that are due, one exercise, one concept and one interview question. */
function useTodayRows(now: Date): TodayRow[] {
  const data = useProgressData();
  const { challenge, term } = useDaily(now);
  const due = dueCards(data.srs, now).length;
  const rows: TodayRow[] = [];
  if (due > 0) rows.push({ id: 'review', line: 'core', to: '/progress/review', title: due === 1 ? 'חזרה אחת' : `${due} חזרות`, sub: 'מושגים שמחכים לך', minutes: Math.max(1, Math.min(15, due)) });
  if (challenge) rows.push({ id: 'exercise', line: lineOf(challenge.lang), to: `/arena/${challenge.id}`, title: 'תרגיל אחד', sub: challenge.title, minutes: MINUTES[challenge.difficulty] });
  if (term) rows.push({ id: 'term', line: 'core', to: `/term/${term.id}`, title: 'מושג היום', sub: term.en, minutes: 2 });
  rows.push({ id: 'interview', line: 'core', to: '/interview', title: 'שאלת ראיון', sub: 'שאלה קצרה עם תשובה לדוגמה', minutes: 5 });
  return rows;
}

const total = (rows: TodayRow[]) => `${rows.reduce((n, r) => n + r.minutes, 0)} דק׳`;

function TodayList({ rows }: { rows: TodayRow[] }) {
  return (
    <ul className="m-0 grid list-none divide-y divide-bd p-0">
      {rows.map((r) => (
        <li key={r.id}>
          <AppLink to={r.to} className="flex min-h-touch items-center gap-3 py-2 text-t1 no-underline">
            <LineBar line={r.line} />
            <span className="min-w-0 flex-1 leading-snug">
              <strong className="block font-semibold">{r.title}</strong>
              <b className="line-clamp-1 block text-sm font-normal text-t2">
                <IsoNode>{r.sub}</IsoNode>
              </b>
            </span>
            <span className="shrink-0 text-sm text-t2">{r.minutes} דק׳</span>
          </AppLink>
        </li>
      ))}
    </ul>
  );
}

function TodayCard({ now }: { now: Date }) {
  const rows = useTodayRows(now);
  return (
    <Card title="היום בדרך" end={total(rows)}>
      <TodayList rows={rows} />
    </Card>
  );
}

function WeekCard({ now }: { now: Date }) {
  const data = useProgressData();
  const week: WeekBar[] = useWeek(now);
  const max = Math.max(1, ...week.map((b) => b.count));
  return (
    <Card title="השבוע" end={data.streak > 1 ? `${data.streak} ימים ברצף` : data.streak === 1 ? 'יום אחד ברצף' : 'שיעור אחד פותח רצף'}>
      <div role="img" aria-label={`פעילות לפי ימים: ${week.map((b) => `${b.letter} ${b.count}`).join(', ')}`} className="mt-auto flex h-32 items-end justify-between gap-3 pt-3">
        {week.map((b, i) => (
          <div key={i} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5">
            <i className={cn('w-full max-w-12 rounded-sm', b.count > 0 ? 'bg-line-core' : 'h-1 bg-bd')} style={b.count > 0 ? { height: `${Math.max(14, (b.count / max) * 100)}%` } : undefined} />
            <span className={cn('text-xs', b.today ? 'font-bold text-t1' : 'text-t2')}>{b.letter}</span>
          </div>
        ))}
      </div>
    </Card>
  );
}

const mistakeCount = (n: number) => (n === 1 ? 'טעות אחת' : `${n} טעויות`);

function WeakCard() {
  const data = useProgressData();
  const spots = useMemo(() => topWeakSpots(data.weak, 3), [data.weak]);
  const names = useTerms(spots.map((s) => s.term).filter(Boolean));
  return (
    <Card title="כדאי לחזק">
      {spots.length === 0 ? (
        <p className="m-0 mb-3 text-t2">אין נקודות חולשה פתוחות. טעויות ורמזים מהתרגול יופיעו כאן.</p>
      ) : (
        <ul className="m-0 mb-3 grid list-none divide-y divide-bd p-0">
          {spots.map((s) => (
            <li key={`${s.skill}:${s.term}`} className="flex items-center gap-3 py-2">
              <LineBar line={lineOf(s.skill)} />
              <b className="min-w-0 flex-1 truncate font-semibold">
                <IsoNode>{names.get(s.term)?.en ?? (s.term || s.skill)}</IsoNode>
              </b>
              <span className="shrink-0 text-sm text-t2">{mistakeCount(s.wrong_count + s.lapse_count + s.hint_count)}</span>
            </li>
          ))}
        </ul>
      )}
      <AppLink to={spots.length ? '/progress/weak' : '/arena'} className="mt-auto no-underline">
        <Button variant="outline" tabIndex={-1} className="w-full">
          {spots.length ? 'לתרגל אותן עכשיו' : 'לתרגל בזירה'}
        </Button>
      </AppLink>
    </Card>
  );
}

const MORE = [
  { to: '/interview', label: 'ראיונות', sub: 'שאלות אמיתיות עם תשובה לדוגמה' },
  { to: '/hub', label: 'הפרויקט', sub: 'הטבלאות, הריצות וההחלטות' },
  { to: '/org', label: 'ארגון ועסקים', sub: 'מי עושה מה בחברה' },
  { to: '/progress', label: 'ההתקדמות שלי', sub: 'נקודות, חזרות וחולשות' },
];

/** Phone and tablet: the areas that are not in the tab bar. */
function MoreAreas() {
  return (
    <nav aria-label="עוד באטלס" className="grid divide-y divide-bd rounded-xl border border-bd bg-s1 px-4 lg:hidden">
      {MORE.map((a) => (
        <AppLink key={a.to} to={a.to} className="flex min-h-touch items-center gap-3 py-2.5 text-t1 no-underline">
          <span className="min-w-0 flex-1 leading-snug">
            <strong className="block font-semibold">{a.label}</strong>
            <span className="block text-sm text-t2">{a.sub}</span>
          </span>
          <IconEnter className="size-5 shrink-0 text-t3" />
        </AppLink>
      ))}
    </nav>
  );
}

/** The four stations of the core line around the learner: the one behind, the one they are on and the two ahead. */
function stationsAround(map: TrackMapData) {
  const core = map.lines.find((l) => l.def.id === 'core')!.stations;
  let at = core.findIndex((s) => s.id === map.current?.id);
  if (at < 0) at = Math.max(0, core.findIndex((s) => s.state !== 'done'));
  const from = Math.max(0, Math.min(at - 1, core.length - 4));
  return core.slice(from, from + 4).map((s, i) => ({ ...s, here: from + i === at, passed: from + i < at || s.state === 'done' }));
}

function PhoneContinue({ map, target }: { map: TrackMapData; target: ContinueTarget | null }) {
  // the module and the place in it, when the lesson's module is known
  const mods = useAsync(() => content.modules(), 'modules');
  const mod = mods.status === 'ready' ? mods.data.find((m) => m.id === target?.moduleId) : undefined;
  const i = mod?.lesson_index.findIndex((l) => l.id === target?.lessonId) ?? -1;
  const list = target && mod && i >= 0 ? `${target.moduleTitle} · שיעור ${i + 1} מתוך ${mod.lesson_index.length}` : null;
  return (
    <section aria-label="להמשיך מכאן" className="overflow-hidden rounded-xl border border-bd bg-s1">
      <MapPanel as="div" className="rounded-none border-0 border-b">
        <AppLink to="/path" className="block px-2 pt-4 pb-2 text-t1 no-underline">
          <span className="sr-only">למפת המסלול: </span>
          <ol className="m-0 flex list-none p-0">
            {stationsAround(map).map((s) => (
              <li key={s.id} className="relative grid flex-1 justify-items-center gap-2">
                <i aria-hidden="true" className={cn('absolute inset-x-0 top-2 h-1 bg-line-core', !s.passed && 'opacity-40')} />
                <i aria-hidden="true" className={cn('relative z-10 size-5 rounded-full border-4 border-line-core', s.passed || s.here ? 'bg-line-core' : 'bg-s1', s.here && 'ring-4 ring-line-core/30')} />
                <span className={cn('text-center text-xs leading-tight', s.here ? 'font-bold text-t1' : 'text-t2')}>
                  {s.here && <span className="sr-only">אתם כאן: </span>}
                  {s.label}
                </span>
              </li>
            ))}
          </ol>
        </AppLink>
      </MapPanel>
      {target && (
        <div className="flex items-center gap-3 p-3">
          <div className="min-w-0 flex-1 leading-snug">
            {list && <p className="m-0 text-sm text-t2">{list}</p>}
            <strong className="line-clamp-2 block text-md">
              <IsoNode>{target.title}</IsoNode>
            </strong>
          </div>
          <AppLink to={`/lesson/${target.lessonId}`} aria-label={START[target.kind]} className="shrink-0 no-underline">
            <Button tabIndex={-1}>{target.kind === 'start' ? 'להתחיל' : 'להמשיך'}</Button>
          </AppLink>
        </div>
      )}
    </section>
  );
}

/** The phone home (ADR 0038): continue first, then numbers, a short round, the day and the lines. */
function PhoneHome({ hello, map, target, now, anon }: { hello: string; map: TrackMapData | null; target: ContinueTarget | null; now: Date; anon: boolean }) {
  const data = useProgressData();
  const rows = useTodayRows(now);
  const Notifications = registry.slots.notifications;
  const numbers = [
    { to: '/progress', value: data.streak, label: 'ימים ברצף' },
    { to: '/path', value: map?.done ?? 0, label: 'שיעורים' },
    { to: '/arena', value: data.problems, label: 'תרגילים' },
    { to: '/progress/review', value: dueCards(data.srs, now).length, label: 'לחזרה' },
  ];
  return (
    <PagePane>
      <PhoneTopRow>
        <h1 className="m-0 min-w-0 flex-1 truncate text-xl font-bold text-t1">
          <IsoNode>{hello}</IsoNode>
        </h1>
        <SearchButton />
        {Notifications ? <Notifications /> : null}
      </PhoneTopRow>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
        {map ? <PhoneContinue map={map} target={target} /> : <Skeleton className="h-44 w-full rounded-xl" />}
        <ul aria-label="המספרים שלכם" className="m-0 grid list-none grid-cols-4 divide-x divide-bd rounded-xl border border-bd bg-s1 p-0 text-center">
          {numbers.map((n) => (
            <li key={n.label}>
              <AppLink to={n.to} className="grid py-2 text-t1 no-underline">
                <b className="text-lg leading-tight tabular-nums">{n.value}</b>
                <span className="text-xs text-t2">{n.label}</span>
              </AppLink>
            </li>
          ))}
        </ul>
        <div role="group" aria-label="תרגול מהיר" className="flex items-center gap-2 rounded-xl border border-bd bg-s1 px-3 py-1.5">
          <b className="min-w-0 flex-1 font-semibold leading-tight">יש לי כמה דקות</b>
          {[5, 10, 20].map((m) => (
            <AppLink key={m} to={`/quick?min=${m}`} aria-label={`${m} דק׳, סבב תרגול`} className="hit-area grid h-9 min-w-13 place-items-center rounded-md border border-bd text-sm font-semibold text-t2 no-underline">
              {m} דק׳
            </AppLink>
          ))}
        </div>
        <header className="flex items-baseline justify-between">
          <h2 className="m-0 text-md font-bold">היום בדרך</h2>
          <span className="text-sm text-t2">{total(rows)}</span>
        </header>
        <div className="rounded-xl border border-bd bg-s1 px-3">
          <TodayList rows={rows} />
        </div>
        {map && (
          <>
            <header className="flex items-center justify-between">
              <h2 className="m-0 text-md font-bold">קווי הלימוד</h2>
              <AppLink to="/path" className="hit-area text-sm font-semibold text-pri-ink">
                למפה
              </AppLink>
            </header>
            <ul className="m-0 grid list-none gap-3 rounded-xl border border-bd bg-s1 p-3 text-sm">
              {[...map.lines.map((l) => ({ id: l.def.id as string, label: LINE_LABEL[l.def.id], fill: LINE_BG[l.def.id], percent: l.percent })), ...(map.rest.total ? [{ id: 'rest', label: 'ניהול וקריירה', fill: 'bg-t3', percent: map.rest.percent }] : [])].map((l) => (
                <li key={l.id} className="flex items-center gap-3">
                  <b className="w-24 shrink-0 font-semibold">{l.label}</b>
                  <span aria-hidden="true" className="h-1.5 flex-1 overflow-hidden rounded-full bg-fill">
                    <i className={cn('block h-full rounded-full', l.fill)} style={{ width: `${l.percent}%` }} />
                  </span>
                  <Ltr className="w-9 shrink-0 text-t2 tabular-nums">{l.percent}%</Ltr>
                </li>
              ))}
            </ul>
          </>
        )}
        <WeekCard now={now} />
        <WeakCard />
        {anon && <SignInNotice />}
      </div>
    </PagePane>
  );
}
