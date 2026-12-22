import { useMemo, useState } from 'react';
import { BookOpen, Check, Clock, Flame, Plus, Target, Trash2, Users } from 'lucide-react';
import { AppLink, Badge, Button, EmptyState, IconButton, IsoNode, NavTile, SkeletonBlock, useToast } from '@/ui';
import { CardRow } from '@/ui/IconCard';
import { FilterSelect } from '@/features/arena/FilterSelect';
import { effectiveStreak, lastWeeks } from '@/features/progress/lib/summary';
import { Panel as Card } from '@/ui/Panel';
import { useIndex } from '@/features/progress/hooks';
import { acceptGoal, createGoal, deleteGoal, errorText, finishGoal, listGoals, loadMyDetails, loadPersonData, loadSolvedIds } from './api';
import { SocialPage } from './Frame';
import { MiniBar, RowBox } from './Parts';
import { useFriends, useQuery, useRealtime, type Friends } from './hooks';
import { dueLabel, goalProgress } from './lib/goals';
import { displayName } from './lib/friends';
import type { GoalRow } from './types';

const STATUS_HE = { pending: 'מחכה לאישור', active: 'פעיל', done: 'הושלם' } as const;

export default function GoalsPage() {
  const f = useFriends();
  const [tick, setTick] = useState(0);
  useRealtime('notifications', () => setTick((n) => n + 1), undefined, f.signedIn);
  const q = useQuery(`goals:${f.me ?? ''}`, listGoals, tick);
  return (
    <SocialPage title="יעדים" lead="אתה וחבר מתחייבים יחד, למשל ״מודול 6 עד יום חמישי״, ורואים את ההתקדמות של שניכם.">
      {f.status === 'loading' || q.status === 'loading' ? (
        <SkeletonBlock lines={4} />
      ) : q.status === 'failed' ? (
        <EmptyState icon={<Target />} title="לא הצלחנו לטעון את היעדים" action={<Button onClick={q.reload}>נסה שוב</Button>} />
      ) : (
        <div className="grid min-w-0 content-start gap-3">
          <MyWeek me={f.me ?? ''} />
          <GoalList f={f} goals={q.value} reload={q.reload} />
          <Create f={f} onCreated={q.reload} />
        </div>
      )}
    </SocialPage>
  );
}

/** Three equal cards for my own week (round 9, mockup `goals`): study minutes and lessons against the goals set in the profile, and the streak against a full week. */
function MyWeek({ me }: { me: string }) {
  const q = useQuery(`goals-week:${me}`, async () => {
    const [data, details] = await Promise.all([loadPersonData(me), loadMyDetails(me)]);
    return { data, details };
  });
  if (q.status !== 'ready') return q.status === 'loading' ? <SkeletonBlock lines={2} /> : null;
  const now = new Date();
  const week = lastWeeks(q.value.data.weekly, now, 1)[0];
  const minutes = week?.minutes ?? 0;
  const lessons = week?.lessons ?? 0;
  const streak = effectiveStreak(q.value.data.summary?.streak_current ?? 0, q.value.data.summary?.last_active_date ?? null, now);
  const goalMin = q.value.details?.weekly_goal_minutes ?? 90;
  const goalLessons = q.value.details?.weekly_goal_lessons ?? 3;
  const cards = [
    { id: 'min', icon: <Clock />, tone: 'orange' as const, title: `${goalMin} דקות לימוד השבוע`, done: minutes, goal: goalMin, unit: 'דקות' },
    { id: 'les', icon: <BookOpen />, tone: 'blue' as const, title: `${goalLessons} שיעורים השבוע`, done: lessons, goal: goalLessons, unit: 'שיעורים' },
    { id: 'str', icon: <Flame />, tone: 'red' as const, title: 'רצף של 7 ימים', done: streak, goal: 7, unit: 'ימים' },
  ];
  return (
    <CardRow cols={3} min="14rem" label="היעדים שלי השבוע">
      {cards.map((c) => (
        <div key={c.id} className="flex h-full min-w-0 flex-col gap-2 rounded-lg border border-bd bg-s1 p-4 shadow-1">
          <NavTile tone={c.tone} className="size-8 rounded-md [&_svg]:size-4.5">{c.icon}</NavTile>
          <b className="text-base text-t1">{c.title}</b>
          <MiniBar value={c.goal > 0 ? (c.done / c.goal) * 100 : 0} tone={c.tone} />
          <span className="text-sm text-t2">
            <span className="tabular-nums">{c.done}</span> מתוך <span className="tabular-nums">{c.goal}</span> {c.unit}
          </span>
        </div>
      ))}
    </CardRow>
  );
}

const field = 'h-7 min-w-0 rounded-sm border border-bd bg-s1 px-2 text-sm text-t1 placeholder:text-t3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pri';

/** "להוסיף יעד": everything in one row of compact controls (who, a title, a module to measure, a date) and the button. */
function Create({ f, onCreated }: { f: Friends; onCreated: () => void }) {
  const { show } = useToast();
  const index = useIndex();
  const [partner, setPartner] = useState('');
  const [title, setTitle] = useState('');
  const [module, setModule] = useState('');
  const [due, setDue] = useState('');
  const [busy, setBusy] = useState(false);
  const modules = useMemo(() => (index.status === 'ready' ? [...new Set(index.data.lessons.map((l) => l.module))].sort() : []), [index]);
  if (f.lists.friends.length === 0) return <EmptyState icon={<Target />} title="יעד משותף צריך חבר" action={<AppLink to="/friends" className="text-sm font-semibold">להוספת חבר</AppLink>} />;
  const friend = f.lists.friends.includes(partner) ? partner : (f.lists.friends[0] ?? '');
  const submit = async () => {
    setBusy(true);
    try {
      await createGoal({ partner: friend, title: title.trim(), kind: module ? 'module' : 'custom', ref: module || null, due: due || null });
      setTitle('');
      setModule('');
      setDue('');
      show({ title: 'ההצעה נשלחה, והחבר צריך לאשר' });
      onCreated();
    } catch (e) {
      show({ title: errorText(e) });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card title="להוסיף יעד" icon={<Plus />} tone="blue">
      <div className="flex flex-wrap items-center gap-2">
        <FilterSelect label="עם מי" value={friend} onChange={setPartner} options={f.lists.friends.map((id) => ({ value: id, label: `עם ${displayName(f.people.get(id))}` }))} />
        <input aria-label="כותרת היעד (עד 80 תווים)" className={`${field} w-64 max-w-full flex-1`} value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} placeholder="למשל: מודול 6 עד יום חמישי" />
        <FilterSelect label="מודול למדידה (אופציונלי)" value={module} onChange={setModule} options={[{ value: '', label: 'בלי מדידה, מסמנים ידנית' }, ...modules.map((m) => ({ value: m, label: m }))]} />
        <input aria-label="עד תאריך (אופציונלי)" type="date" className={field} value={due} onChange={(e) => setDue(e.target.value)} />
        <Button size="sm" disabled={title.trim().length === 0 || !friend} loading={busy} icon={<Plus className="size-4" aria-hidden="true" />} onClick={() => void submit()}>
          להוסיף
        </Button>
      </div>
    </Card>
  );
}

function GoalList({ f, goals, reload }: { f: Friends; goals: GoalRow[]; reload: () => void }) {
  const order = { pending: 0, active: 1, done: 2 } as const;
  const sorted = [...goals].sort((a, b) => order[a.status] - order[b.status] || Date.parse(b.created_at) - Date.parse(a.created_at));
  return (
    <Card title="יעדים משותפים עם חברים" icon={<Users />} tone="green" bodyClassName="grid gap-2">
      {sorted.length === 0 ? <p className="m-0 text-sm text-t2">עוד אין יעדים משותפים. אפשר להציע אחד למטה, והחבר צריך לאשר.</p> : sorted.map((g) => <GoalCard key={g.id} g={g} f={f} reload={reload} />)}
    </Card>
  );
}

function GoalCard({ g, f, reload }: { g: GoalRow; f: Friends; reload: () => void }) {
  const { show } = useToast();
  const index = useIndex();
  const me = f.me ?? '';
  const otherId = g.created_by === me ? g.partner_id : g.created_by;
  const other = f.people.get(otherId);
  const tier = f.visibility.get(otherId);
  const measured = g.target_kind !== 'custom' && g.status !== 'pending';
  const data = useQuery(`goal-progress:${g.id}:${g.status}`, async () => {
    if (!measured) return null;
    const [mine, theirs, mySolved] = await Promise.all([loadPersonData(me), tier === 'all' ? loadPersonData(otherId) : Promise.resolve(null), loadSolvedIds(me)]);
    const done = (d: { states: Array<{ lesson_id: string; status: string }> }) => new Set(d.states.filter((s) => s.status === 'completed').map((s) => s.lesson_id));
    return {
      mine: { completed: done(mine), solved: mySolved },
      theirs: theirs ? { completed: done(theirs), solved: new Set(theirs.attempts.filter((a) => a.passed).map((a) => a.problem_id)) } : null,
    };
  });
  const progress = data.status === 'ready' && data.value && index.status === 'ready' ? goalProgress(g, index.data.lessons, data.value.mine, data.value.theirs) : null;
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await fn();
      reload();
    } catch (e) {
      show({ title: errorText(e) });
    } finally {
      setBusy(false);
    }
  };
  const due = dueLabel(g.due_on);
  const counts = progress && progress.percent !== null ? [progress.mine && `אני ${progress.mine.done}/${progress.mine.total}`, progress.theirs ? `${displayName(other)} ${progress.theirs.done}/${progress.theirs.total}` : 'החבר בפרטיות'].filter(Boolean).join(' · ') : null;
  return (
    <RowBox className="flex-wrap">
      <span className="grid min-w-40 flex-1 gap-0.5">
        <b className="truncate text-base text-t1">{g.title}</b>
        <span className="truncate text-xs text-t2">
          <IsoNode>{`עם ${displayName(other)}`}</IsoNode>
          {due ? ` · עד ${due}` : ''}
        </span>
      </span>
      {progress && progress.percent !== null && (
        <span className="grid w-40 shrink-0 gap-1" role="group" aria-label={`ההתקדמות המשותפת: ${progress.percent}%`}>
          <MiniBar value={progress.percent} tone="green" />
          <span className="truncate text-xs text-t2">{counts}</span>
        </span>
      )}
      <Badge tone={g.status === 'done' ? 'ok' : g.status === 'active' ? 'level' : 'neutral'}>{STATUS_HE[g.status]}</Badge>
      <span className="flex shrink-0 items-center gap-1">
        {g.status === 'pending' && g.partner_id === me && (
          <Button size="sm" loading={busy} icon={<Check className="size-4" aria-hidden="true" />} onClick={() => void run(() => acceptGoal(g.id))}>
            מאשר
          </Button>
        )}
        {g.status === 'pending' && g.created_by === me && <span className="text-xs text-t2">מחכה לחבר</span>}
        {g.status === 'active' && (
          <Button size="sm" variant="secondary" loading={busy} onClick={() => void run(() => finishGoal(g.id))}>
            סימון כהושלם
          </Button>
        )}
        <IconButton label={`מחיקת היעד ${g.title}`} loading={busy} onClick={() => void run(() => deleteGoal(g.id))}>
          <Trash2 className="size-4" aria-hidden="true" />
        </IconButton>
      </span>
    </RowBox>
  );
}
