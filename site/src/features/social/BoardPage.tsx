import { useState } from 'react';
import { Award, Medal, Trophy } from 'lucide-react';
import { Badge, Button, EmptyState, SkeletonBlock, cn } from '@/ui';
import { Panel as Card } from '@/ui/Panel';
import { FilterBar, FilterField, ToggleChip } from '@/ui/FilterBar';
import { mondayOf } from '@/features/progress/lib/summary';
import { loadWeek, loadWeeks } from './api';
import { Avatar, SocialPage } from './Frame';
import { useFriends, useQuery } from './hooks';
import { buildBoard, sumWeeks, type BoardEntry } from './lib/leaderboard';
import { displayName } from './lib/friends';
import type { Person } from './types';

const PERIODS = [
  { id: 'week', label: 'השבוע' },
  { id: 'month', label: 'החודש' },
  { id: 'all', label: 'תמיד' },
] as const;
type PeriodId = (typeof PERIODS)[number]['id'];

/** The Monday a period starts on: this week, three weeks before it (a month of weeks), or no limit. */
function periodStart(period: PeriodId, now: Date): string | null {
  if (period === 'all') return null;
  const monday = mondayOf(now);
  if (period === 'week') return monday;
  const d = new Date(`${monday}T12:00:00`);
  d.setDate(d.getDate() - 21);
  return mondayOf(d);
}

const MEDAL = ['size-5 text-warn', 'size-5 text-t2', 'size-5 text-bad-ink'] as const;

function Podium({ board, people }: { board: BoardEntry[]; people: Map<string, Person> }) {
  const top = board.slice(0, 3);
  if (top.length < 2) return null;
  // second, first, third: the winner stands in the middle and the others are lower
  const order = [top[1], top[0], top[2]].filter((x): x is BoardEntry => Boolean(x));
  const lift = { 1: 'pb-8', 2: 'pb-5', 3: 'pb-3' } as Record<number, string>;
  return (
    <ol className="m-0 grid list-none grid-cols-3 items-end gap-3 p-0" aria-label="שלושת המובילים">
      {order.map((r) => {
        const person = people.get(r.user_id);
        return (
          <li key={r.user_id} className={cn('flex min-w-0 flex-col items-center gap-1 rounded-lg border bg-s1 px-3 pt-4 text-center shadow-1', r.me ? 'border-pri ring-1 ring-pri' : 'border-bd', lift[Math.min(r.rank, 3)])}>
            <Avatar person={person} size="lg" />
            <b className="max-w-full truncate text-base">{r.me ? 'אני' : displayName(person)}</b>
            <span className="text-sm text-t2">
              <b className="tabular-nums text-t1">{r.points}</b> נקודות
            </span>
            <Badge tone={r.rank === 1 ? 'warn' : 'neutral'}>מקום {r.rank}</Badge>
          </li>
        );
      })}
    </ol>
  );
}

export default function BoardPage() {
  const f = useFriends();
  const [period, setPeriod] = useState<PeriodId>('week');
  const [now] = useState(() => new Date());
  const ids = f.me ? [f.me, ...f.lists.friends.filter((id) => f.visibility.has(id))] : [];
  const hidden = f.lists.friends.length - (ids.length - 1);
  const from = periodStart(period, now);
  const q = useQuery(`board:${ids.join(',')}:${period}:${from}:${f.status}`, () => {
    if (f.status !== 'ready') return new Promise<never>(() => undefined);
    // one week keeps its own query (one row each); longer periods add the weekly rows up
    return period === 'week' ? loadWeek(ids, mondayOf(now)) : loadWeeks(ids, from).then(sumWeeks);
  });
  const board = q.status === 'ready' && f.me ? buildBoard(q.value, ids, f.me) : [];
  const bar = (
    <FilterBar id="board" label="סינון הלוח" count={period === 'week' ? 0 : 1} summary={PERIODS.find((p) => p.id === period)?.label} onClear={() => setPeriod('week')} end={<span className="px-2 text-sm text-t2 tabular-nums">{ids.length} משתתפים</span>}>
      <FilterField label="תקופה">
        {PERIODS.map((p) => (
          <ToggleChip key={p.id} pressed={period === p.id} onPressedChange={() => setPeriod(p.id)}>
            {p.label}
          </ToggleChip>
        ))}
      </FilterField>
    </FilterBar>
  );
  return (
    <SocialPage title="לוח מובילים" lead="רק בין חברים. מי שהצטרף מאוחר יכול לנצח בשבוע אחד: לוח השבוע מתאפס מדי שבוע." filters={bar}>
      {f.status !== 'ready' || q.status === 'loading' ? (
        <SkeletonBlock lines={5} />
      ) : q.status === 'failed' ? (
        <EmptyState icon={<Trophy />} title="לא הצלחנו לטעון את הדירוג" action={<Button onClick={q.reload}>נסה שוב</Button>} />
      ) : (
        <div className="grid min-w-0 content-start gap-4">
          <Podium board={board} people={f.people} />
          <Card
            title="הטבלה המלאה"
            icon={<Trophy />}
            info="נקודות: שיעור שהושלם 10, שאלה שנפתרה 5 / 10 / 20 לפי קושי, חזרה בזמן 2. שוויון בנקודות מתחלק לפי דקות לימוד."
            infoLabel="איך נספרות הנקודות"
            bodyClassName="grid gap-2"
          >
            <ol className="m-0 grid list-none gap-2 p-0" aria-label={`דירוג: ${PERIODS.find((p) => p.id === period)?.label}`}>
              {board.map((r) => {
                const person = f.people.get(r.user_id);
                return (
                  <li key={r.user_id} className={cn('grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-md border px-3 py-2', r.me ? 'border-pri bg-pri-s' : 'border-bd bg-s1')}>
                    <span className="grid size-8 place-items-center rounded-full bg-s2 text-sm font-bold">
                      <span className="sr-only">מקום {r.rank}</span>
                      <span aria-hidden="true" className="grid place-items-center">
                        {r.rank <= 3 ? <Medal className={MEDAL[r.rank - 1]} /> : r.rank}
                      </span>
                    </span>
                    <span className="grid min-w-0 gap-0.5">
                      <span className="flex min-w-0 items-center gap-2">
                        <Avatar person={person} size="sm" />
                        <b className="truncate">{r.me ? 'אני' : displayName(person)}</b>
                        {r.me && <Badge tone="brand">אני</Badge>}
                      </span>
                      <span className="text-xs text-t2">
                        {r.lessons} שיעורים · {r.problems} שאלות · {r.minutes} דקות
                      </span>
                    </span>
                    <span className="text-end">
                      <b className="text-lg tabular-nums">{r.points}</b>
                      <span className="block text-xs text-t2">נקודות</span>
                    </span>
                  </li>
                );
              })}
            </ol>
            {board.length < 2 && <EmptyState icon={<Award />} title="הדירוג מתחיל כשיש חבר" hint="הוסיפו חבר, וגם הוא יופיע כאן." />}
            {hidden > 0 && <p className="m-0 text-sm text-t2">{hidden === 1 ? 'חבר אחד בחר' : `${hidden} חברים בחרו`} פרטיות ״פרטי״, ולכן {hidden === 1 ? 'הוא לא מופיע' : 'הם לא מופיעים'} בדירוג.</p>}
          </Card>
        </div>
      )}
    </SocialPage>
  );
}
