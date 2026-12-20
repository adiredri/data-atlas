import { useMemo } from 'react';
import { BookOpen, CalendarDays, Repeat, ScanSearch } from 'lucide-react';
import { AppLink, Button, IconForward, IsoNode } from '@/ui';
import { cn } from '@/ui/cn';
import { Panel } from '@/ui/Panel';
import { Chip } from '@/ui/Chip';
import { useIndex, useTerms } from '@/features/progress/hooks';
import { useProgressData } from '@/features/progress/lib/data';
import { dueCards } from '@/features/progress/lib/srs';
import { topWeakSpots } from '@/features/progress/lib/weak';
import { useProgress } from '@/features/lesson/progress';
import { useAuth } from '@/platform/auth/store';
import { useCalendar } from './useHomeData';

const DAY_LETTERS = ['א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ש'];

/** The top three weak spots, each a row with its term and how many mistakes it has; a link to practise. Sized to its rows (round 8, G4). */
export function WeakSpotsCard() {
  const data = useProgressData();
  const spots = useMemo(() => topWeakSpots(data.weak, 3), [data.weak]);
  const names = useTerms(spots.map((s) => s.term).filter(Boolean));
  return (
    <Panel title="נקודות חולשה" icon={<ScanSearch />} tone="orange" actions={spots.length ? <AppLink to="/progress/weak" className="text-sm font-semibold text-pri-ink no-underline">לתרגול</AppLink> : undefined}>
      {spots.length === 0 ? (
        <p className="m-0 text-sm text-t2">אין נקודות חולשה פתוחות. טעויות ורמזים בתרגול יופיעו כאן.</p>
      ) : (
        <ul className="m-0 grid list-none gap-2 p-0">
          {spots.map((s) => (
            <li key={`${s.skill}:${s.term}`} className="flex items-center gap-2 rounded-md bg-fill-2 px-3 py-2 text-sm">
              <b className="min-w-0 flex-1 truncate">
                <IsoNode>{names.get(s.term)?.en ?? (s.term || s.skill)}</IsoNode>
              </b>
              <Chip>{s.wrong_count + s.lapse_count + s.hint_count}</Chip>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

/** The next review cards: how many wait, with one short button. */
export function NextReviewCard() {
  const auth = useAuth();
  const data = useProgressData();
  const now = useMemo(() => new Date(), []);
  const due = dueCards(data.srs, now).length;
  const authed = auth.status === 'authed';
  return (
    <Panel title="חזרה מרווחת" icon={<Repeat />} tone="pink">
      <div className="grid justify-items-center gap-2 text-center">
        <p className="m-0 text-sm text-t2">
          {!authed ? 'חזרות נשמרות בחשבון' : due > 0 ? `${due} ${due === 1 ? 'מושג מחכה' : 'מושגים מחכים'} לחזרה קצרה` : 'אין חזרות ממתינות. שיעור שתסיימו יוסיף קלפים.'}
        </p>
        {authed && due > 0 && (
          <AppLink to="/progress/review" className="no-underline">
            <Button size="sm" tabIndex={-1} icon={<IconForward className="size-4" />}>
              להתחיל חזרה
            </Button>
          </AppLink>
        )}
      </div>
    </Panel>
  );
}

/** The last three lessons finished, newest first. */
export function LastLessonsCard() {
  const state = useProgress();
  const index = useIndex();
  const rows = useMemo(() => {
    if (index.status !== 'ready') return [];
    const titles = new Map(index.data.lessons.map((l) => [l.id, l.title_he]));
    return Object.entries(state.lessons)
      .filter(([, l]) => l.completed)
      .sort((a, b) => (b[1].completed ?? '').localeCompare(a[1].completed ?? ''))
      .slice(0, 3)
      .map(([id]) => ({ id, title: titles.get(id) ?? id }));
  }, [state, index]);
  return (
    <Panel title="שיעורים אחרונים" icon={<BookOpen />} tone="green">
      {rows.length === 0 ? (
        <p className="m-0 text-sm text-t2">שיעור שתסיימו יופיע כאן.</p>
      ) : (
        <ul className="m-0 grid list-none gap-2 p-0">
          {rows.map((r) => (
            <li key={r.id}>
              <AppLink to={`/lesson/${r.id}`} className="flex items-center gap-2 rounded-md bg-fill-2 px-3 py-2 text-sm text-t1 no-underline hover:bg-fill">
                <span className="min-w-0 flex-1 truncate"><IsoNode>{r.title}</IsoNode></span>
              </AppLink>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

const LEVEL = ['bg-fill', 'bg-pri-s', 'bg-sys-blue/50', 'bg-pri'];

/** The last five weeks as small squares, one per day; the more done that day the darker. Counted from this device's events. */
export function StreakCalendar() {
  const now = useMemo(() => new Date(), []);
  const days = useCalendar(now, 5);
  const active = days.filter((d) => d.count > 0).length;
  return (
    <Panel title="חמישה שבועות אחרונים" icon={<CalendarDays />} tone="purple">
      <div role="img" aria-label={`פעילות ב-${active} ימים מתוך ${days.filter((d) => !d.future).length} בחמשת השבועות האחרונים`} className="grid justify-items-center gap-1.5">
        <div className="grid w-full max-w-60 grid-cols-7 gap-1.5 text-center text-xs text-t2" aria-hidden="true">
          {DAY_LETTERS.map((l) => (
            <span key={l}>{l}</span>
          ))}
          {days.map((d) => (
            <i key={d.date.getTime()} className={cn('block aspect-square rounded-sm', d.future ? 'bg-transparent' : LEVEL[Math.min(3, d.count)], d.today && 'ring-2 ring-pri')} />
          ))}
        </div>
      </div>
    </Panel>
  );
}
