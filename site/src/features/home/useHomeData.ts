import { useMemo } from 'react';
import { queue, useLocalProgress } from '@/platform/progress/store';
import { useAuth } from '@/platform/auth/store';
import { useLearningLog } from '@/features/progress/lib/useLearningLog';
import { loadArenaList } from '@/features/arena/content';
import { useAsync } from '@/features/arena/useAsync';
import { useProgress as useArenaProgress } from '@/features/arena/progress';
import { content } from '@/features/lesson/content';
import { loadGlossary } from '@/features/library/data';
import type { GlossaryTerm } from '@/features/library/types';
import type { ArenaSummary } from '@/features/arena/problem';

/** The greeting for the local time. Friday afternoon and Saturday say "שבת שלום"; Saturday night opens the new week. */
export function greeting(d: Date): string {
  const day = d.getDay();
  const h = d.getHours();
  if ((day === 5 && h >= 14) || (day === 6 && h < 18)) return 'שבת שלום';
  if (day === 6) return 'שבוע טוב';
  if (h >= 5 && h < 12) return 'בוקר טוב';
  if (h >= 12 && h < 17) return 'צהריים טובים';
  if (h >= 17 && h < 22) return 'ערב טוב';
  return 'לילה טוב';
}

/** Days since the epoch: the same pick all day long, a new one tomorrow. */
export const dayNumber = (d: Date) => Math.floor((d.getTime() - d.getTimezoneOffset() * 60_000) / 86_400_000);

export interface WeekBar {
  /** Hebrew day letter */
  letter: string;
  /** events that day: the account's when signed in, this device's otherwise */
  count: number;
  today: boolean;
  future: boolean;
}
const LETTERS = ['א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ש'];
const KINDS = new Set(['lesson_completed', 'quiz_answer', 'problem_attempt', 'srs_review', 'minutes']);

/** The account's events and the ones this device has not sent yet (the server does not know those, and the queue drops them once it does). */
export function withUnsent<T>(server: readonly T[], queued: ReadonlyArray<T & { owner: string | null }>, userId: string | null): T[] {
  return userId ? [...server, ...queued.filter((e) => e.owner === null || e.owner === userId)] : [...server];
}

/** Sunday to Saturday of the current week. */
export function weekBars(events: ReadonlyArray<{ kind: string; occurred_at: string }>, now: Date): WeekBar[] {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay());
  const counts = new Array<number>(7).fill(0);
  for (const e of events) {
    if (!KINDS.has(e.kind)) continue;
    const t = new Date(e.occurred_at);
    const i = Math.floor((new Date(t.getFullYear(), t.getMonth(), t.getDate()).getTime() - start.getTime()) / 86_400_000);
    if (i >= 0 && i < 7) counts[i] = (counts[i] ?? 0) + 1;
  }
  return counts.map((count, i) => ({ letter: LETTERS[i]!, count, today: i === now.getDay(), future: i > now.getDay() }));
}

export interface CalendarDay {
  date: Date;
  count: number;
  today: boolean;
  future: boolean;
}

/** The last `weeks` weeks (Sunday first, the current week last) with the number of events per day on this device. */
export function calendarDays(events: ReadonlyArray<{ kind: string; occurred_at: string }>, now: Date, weeks = 5): CalendarDay[] {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay() - (weeks - 1) * 7);
  const counts = new Map<number, number>();
  for (const e of events) {
    if (!KINDS.has(e.kind)) continue;
    const t = new Date(e.occurred_at);
    const key = new Date(t.getFullYear(), t.getMonth(), t.getDate()).getTime();
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  return Array.from({ length: weeks * 7 }, (_, i) => {
    const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    const key = date.getTime();
    return { date, count: counts.get(key) ?? 0, today: key === today, future: key > today };
  });
}

export function useCalendar(now: Date, weeks = 5): CalendarDay[] {
  const local = useLocalProgress();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => calendarDays(queue.all(), now, weeks), [local, now, weeks]);
}

export function useWeek(now: Date): WeekBar[] {
  const auth = useAuth();
  const userId = auth.status === 'authed' ? auth.userId : null;
  const local = useLocalProgress();
  // signed out this is the queue itself; signed in it is the account's log, which holds what was already sent from any device
  const { events } = useLearningLog();
  // `local` changes whenever the event queue does, so it is the dependency that refreshes the bars
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => weekBars(withUnsent<{ kind: string; occurred_at: string }>(events, userId ? queue.all() : [], userId), now), [events, userId, local, now]);
}

/** Solved and total arena problems per language (sql, python, git), for the progress-by-area bars on home and in the progress overview. */
export function useArenaCounts() {
  const problems = useAsync('home-problems', loadArenaList);
  const arena = useArenaProgress();
  return useMemo(() => {
    const list: ArenaSummary[] = problems.status === 'ready' ? problems.value : [];
    const solved = (lang: string) => list.filter((p) => p.lang === lang && arena[p.id]?.passed).length;
    const total = (lang: string) => list.filter((p) => p.lang === lang).length;
    const percent = (lang: string) => (total(lang) ? Math.round((solved(lang) / total(lang)) * 100) : 0);
    return { solved, total, percent };
  }, [problems, arena]);
}

/** The concept of the day needs the whole glossary index, so it waits for the modules: they fill the main card of the page. */
const loadTermsLast = () => content.modules().then(loadGlossary, loadGlossary);

/** The challenge and the concept of the day, picked by the date, and the solved counts per language. */
export function useDaily(now: Date) {
  const problems = useAsync('home-problems', loadArenaList);
  const terms = useAsync('home-terms', loadTermsLast);
  const arena = useArenaProgress();
  return useMemo(() => {
    const list: ArenaSummary[] = problems.status === 'ready' ? problems.value : [];
    const open = list.filter((p) => !arena[p.id]?.passed);
    const pool = open.length ? open : list;
    const challenge = pool.length ? pool[dayNumber(now) % pool.length] : undefined;
    const core: GlossaryTerm[] = terms.status === 'ready' ? terms.value.filter((t) => t.tier === 1 && t.short) : [];
    const term = core.length ? core[dayNumber(now) % core.length] : undefined;
    const solved = (lang: string) => list.filter((p) => p.lang === lang && arena[p.id]?.passed).length;
    const total = (lang: string) => list.filter((p) => p.lang === lang).length;
    return { challenge, term, solved, total, loaded: problems.status === 'ready' };
  }, [problems, terms, arena, now]);
}
