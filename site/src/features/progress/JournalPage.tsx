import { useEffect, useMemo, useState } from 'react';
import { BookX, CalendarDays, ListChecks } from 'lucide-react';
import { AppLink, Badge, EmptyState, IsoNode, SkeletonBlock, cn } from '@/ui';
import { Panel as Card } from '@/ui/Panel';
import { supabase } from '@/platform/client';
import { useAuth } from '@/platform/auth/store';
import { queue, usePendingCount } from '@/platform/progress/store';
import { content } from '@/features/lesson/content';
import type { Lesson } from '@/features/lesson/types';
import { ProgressFrame } from './ProgressFrame';
import { useIndex } from './hooks';
import { byDay, mistakesFrom, type Mistake } from './lib/journal';
import { activityByDay, heatmap, recentDays, type HeatCell } from './lib/activity';
import { useRange } from './lib/range';

type Row = Parameters<typeof mistakesFrom>[0][number];

/** How far back the learning journal reads: the longest range (12 weeks) plus the days of the current week. */
const LOOKBACK_DAYS = 12 * 7 + 7;

/** The progress log of this learner (server rows when signed in, this device's queue otherwise): their wrong answers and a count of what they did each day. */
function useLearningLog() {
  const auth = useAuth();
  const pending = usePendingCount();
  const [rows, setRows] = useState<{ user: string; list: Row[] } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const userId = auth.status === 'authed' ? auth.userId : null;
  useEffect(() => {
    if (!userId) return;
    let live = true;
    const since = new Date(Date.now() - LOOKBACK_DAYS * 86_400_000).toISOString();
    void Promise.resolve(
      supabase
        .from('progress_events')
        .select('kind, ref_id, payload, occurred_at')
        .eq('user_id', userId)
        .gte('occurred_at', since)
        .order('occurred_at', { ascending: false })
        .limit(3000),
    ).then((r) => {
      if (!live) return;
      if (r.error) setFailed(userId);
      else setRows({ user: userId, list: (r.data ?? []) as unknown as Row[] });
    });
    return () => {
      live = false;
    };
  }, [userId, pending]);
  // signed out: the events of this device, read on every render of a change in the queue (no effect needed)
  const local = useMemo(() => (userId || auth.status === 'loading' ? [] : [...queue.all()]), [userId, auth.status, pending]); // eslint-disable-line react-hooks/exhaustive-deps
  const ready = userId ? rows?.user === userId : auth.status !== 'loading';
  const status = userId && failed === userId ? ('error' as const) : ready ? ('ready' as const) : ('loading' as const);
  const events = useMemo(() => (ready ? (userId ? (rows?.user === userId ? rows.list : []) : local) : []), [ready, userId, rows, local]);
  const mistakes = useMemo(() => mistakesFrom(events), [events]);
  return { status, mistakes, events };
}

/** The question behind a quiz mistake: its text and the right answer with the reason. Loaded only when the row is opened. */
function QuizDetail({ lesson, question }: { lesson: string; question: string }) {
  const [data, setData] = useState<Lesson | null | 'error'>(null);
  useEffect(() => {
    let live = true;
    content.lesson(lesson).then(
      (l) => live && setData(l),
      () => live && setData('error'),
    );
    return () => {
      live = false;
    };
  }, [lesson]);
  if (data === null) return <SkeletonBlock lines={2} />;
  const q = data === 'error' ? null : data.quiz.find((x) => x.id === question);
  if (!q) return <p className="text-sm text-t2">לא מצאנו את השאלה. אפשר לפתוח את השיעור.</p>;
  const right = q.options.find((o) => o.correct);
  return (
    <div className="grid gap-1.5 text-sm">
      <p className="font-semibold">
        <IsoNode>{q.q}</IsoNode>
      </p>
      {right && (
        <p>
          התשובה הנכונה: <IsoNode>{right.text}</IsoNode>. <IsoNode>{right.explain}</IsoNode>
        </p>
      )}
    </div>
  );
}

function MistakeRow({ m, title }: { m: Mistake; title: (id: string) => string }) {
  const label = m.kind === 'quiz' ? `חידון: ${m.lesson ? title(m.lesson) : m.refId}` : m.kind === 'problem' ? `בעיה ${m.refId}` : `חזרה: ${m.refId.replace(/^t:/, '')}`;
  const to = m.kind === 'quiz' && m.lesson ? `/lesson/${m.lesson}` : m.kind === 'problem' ? `/arena/${m.refId}` : null;
  return (
    <li className="grid gap-1.5 rounded-md border border-bd bg-s1 px-3 py-2.5">
      <details className="grid gap-2">
        <summary className="flex min-h-touch cursor-pointer flex-wrap items-center gap-2 lg:min-h-0">
          <Badge tone="brand">{m.kind === 'quiz' ? 'חידון' : m.kind === 'problem' ? 'בעיה' : 'חזרה'}</Badge>
          <span className="min-w-0 flex-1 text-sm font-semibold">
            <IsoNode>{label}</IsoNode>
          </span>
        </summary>
        {m.kind === 'quiz' && m.lesson && m.question ? <QuizDetail lesson={m.lesson} question={m.question} /> : <p className="text-sm text-t2">פתחו את הפריט ונסו שוב.</p>}
        {to && (
          <AppLink to={to} className="text-sm font-semibold text-pri-ink">
            לפתוח ולתרגל שוב
          </AppLink>
        )}
      </details>
    </li>
  );
}

const CELL = ['bg-fill', 'bg-pri/20', 'bg-pri/45', 'bg-pri/70', 'bg-pri'] as const;
const LEVEL_WORD = ['אין פעילות', 'מעט פעילות', 'פעילות בינונית', 'הרבה פעילות', 'המון פעילות'] as const;

/** The activity map: one square a day, a column a week (Sunday on top), the colour for how much happened. */
function Heat({ columns }: { columns: HeatCell[][] }) {
  const active = columns.flat().filter((c) => c.count > 0).length;
  return (
    <div className="grid gap-2">
      <div role="img" aria-label={`ב-${active} ימים מתוך ${columns.length * 7} הייתה פעילות`} className="grid w-fit max-w-full grid-flow-col grid-rows-7 gap-1 justify-self-center overflow-x-auto" dir="ltr" style={{ gridTemplateColumns: `repeat(${columns.length}, auto)` }}>
        {columns.flatMap((col) =>
          col.map((c) => (
            <span key={c.day} title={c.future ? undefined : `${c.day}: ${LEVEL_WORD[c.level]}${c.count ? ` (${c.count})` : ''}`} className={cn('block size-5 rounded-sm', c.future ? 'bg-transparent' : CELL[c.level])} />
          )),
        )}
      </div>
      <div className="flex items-center justify-between gap-2 text-xs text-t2">
        <span>
          {active} ימים עם פעילות ב-{columns.length} השבועות האחרונים
        </span>
        <span className="flex items-center gap-1" aria-hidden="true">
          פחות
          {CELL.map((c) => (
            <i key={c} className={cn('block size-3 rounded-sm', c)} />
          ))}
          יותר
        </span>
      </div>
    </div>
  );
}

export default function JournalPage() {
  const { status, mistakes, events } = useLearningLog();
  const index = useIndex();
  const [range] = useRange();
  const now = useMemo(() => new Date(), []);
  const titles = useMemo(() => new Map(index.status === 'ready' ? index.data.lessons.map((l) => [l.id, l.title_he]) : []), [index]);
  const groups = useMemo(() => byDay(mistakes), [mistakes]);
  const columns = useMemo(() => heatmap(activityByDay(events), range, now), [events, range, now]);
  const days = useMemo(() => recentDays(events, now), [events, now]);

  let body;
  if (status === 'loading') body = <SkeletonBlock lines={5} />;
  else if (status === 'error') body = <EmptyState icon={<BookX />} title="לא הצלחנו לטעון את היומן" hint="בדקו את החיבור ונסו שוב." />;
  else
    body = (
      <>
        <Card title={`פעילות ב-${range} השבועות האחרונים`} icon={<CalendarDays />}>
          <Heat columns={columns} />
        </Card>
        <div className="grid items-start gap-4 @q-sm:grid-cols-2">
          <Card title="השבוע" icon={<ListChecks />} bodyClassName="grid gap-2">
            {days.length === 0 ? (
              <p className="m-0 text-sm text-t2">עוד אין פעילות בשבוע האחרון. שיעור, תרגיל או חזרה יופיעו כאן.</p>
            ) : (
              days.map((d) => (
                <div key={d.day} className="flex items-baseline gap-3 rounded-md border border-bd bg-s1 px-3 py-2 text-sm">
                  <b className="w-16 shrink-0">{d.label}</b>
                  <span className="min-w-0 text-t2">{d.text}</span>
                </div>
              ))
            )}
          </Card>
          <Card
            title="טעויות אחרונות"
            icon={<BookX />}
            info="הטעויות הן החומר הכי יעיל ללמידה. כאן הן מסודרות לפי יום, עם התשובה הנכונה והסיבה. היומן מראה עד 100 טעויות אחרונות."
            infoLabel="על יומן הטעויות"
            bodyClassName="grid gap-4"
          >
            {mistakes.length === 0 ? (
              <p className="m-0 text-sm text-t2">עוד אין טעויות ביומן. תשובה שגויה בחידון, בעיה שלא עברה או חזרה שנכשלה יופיעו כאן, כדי שתוכלו ללמוד מהן.</p>
            ) : (
              groups.map((g) => (
                <section key={g.day} aria-label={g.day} className="grid gap-2">
                  <h3 className="m-0 text-sm font-semibold text-t2 [direction:ltr] [text-align:start] rtl:text-end">{g.day}</h3>
                  <ul className="m-0 grid list-none gap-2 p-0">
                    {g.items.map((m, i) => (
                      <MistakeRow key={`${m.refId}-${m.at}-${i}`} m={m} title={(id) => titles.get(id) ?? id} />
                    ))}
                  </ul>
                </section>
              ))
            )}
          </Card>
        </div>
      </>
    );
  return (
    <ProgressFrame title="יומן למידה" lead="מה עשיתם בימים האחרונים, ואיפה טעיתם: הטעויות הן החומר הכי יעיל ללמידה." range>
      {body}
    </ProgressFrame>
  );
}
