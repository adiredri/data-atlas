import { useMemo } from 'react';
import { queue, useLocalProgress } from '@/platform/progress/store';
import { loadArenaProblems } from '@/features/arena/content';
import { useAsync } from '@/features/arena/useAsync';
import { useProgress as useArenaProgress } from '@/features/arena/progress';
import { loadGlossary } from '@/features/library/data';
import type { GlossaryTerm } from '@/features/library/types';
import type { ArenaProblem } from '@/features/arena/problem';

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
  /** events that day on this device */
  count: number;
  today: boolean;
  future: boolean;
}
const LETTERS = ['א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ש'];
const KINDS = new Set(['lesson_completed', 'quiz_answer', 'problem_attempt', 'srs_review', 'minutes']);

/** Sunday to Saturday of the current week, counted from the events on this device. */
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

export function useWeek(now: Date): WeekBar[] {
  const local = useLocalProgress();
  // `local` changes whenever the event queue does, so it is the dependency that refreshes the bars
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => weekBars(queue.all(), now), [local, now]);
}

/** The challenge and the concept of the day, picked by the date, and the solved counts per language. */
export function useDaily(now: Date) {
  const problems = useAsync('home-problems', loadArenaProblems);
  const terms = useAsync('home-terms', loadGlossary);
  const arena = useArenaProgress();
  return useMemo(() => {
    const list: ArenaProblem[] = problems.status === 'ready' ? problems.value : [];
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
