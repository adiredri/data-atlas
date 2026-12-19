import type { QueuedEvent } from '@/platform/progress/queue';
import { DAY_HE, localDay } from './summary';

type Row = Pick<QueuedEvent, 'kind' | 'ref_id' | 'payload' | 'occurred_at'>;

/** How many events happened on each local day (YYYY-MM-DD). Every kind counts: a minute of reading is as much "a day I learned" as a solved problem. */
export function activityByDay(events: readonly Row[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const e of events) {
    const t = new Date(e.occurred_at);
    if (Number.isNaN(t.getTime())) continue;
    const day = localDay(t);
    out.set(day, (out.get(day) ?? 0) + 1);
  }
  return out;
}

/** 0 = nothing, 1..4 = a little to a lot. The steps are fixed so the colours mean the same from week to week. */
export function levelOf(count: number): 0 | 1 | 2 | 3 | 4 {
  return count <= 0 ? 0 : count < 4 ? 1 : count < 10 ? 2 : count < 25 ? 3 : 4;
}

export interface HeatCell {
  day: string;
  count: number;
  level: 0 | 1 | 2 | 3 | 4;
  /** a day after today, drawn as an empty slot so the last week keeps its shape */
  future: boolean;
}

/** `weeks` columns of seven days (Sunday first), the last column being this week. */
export function heatmap(days: ReadonlyMap<string, number>, weeks: number, now: Date): HeatCell[][] {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const start = new Date(today);
  start.setDate(start.getDate() - start.getDay() - (weeks - 1) * 7);
  const todayKey = localDay(today);
  const cols: HeatCell[][] = [];
  for (let w = 0; w < weeks; w++) {
    const col: HeatCell[] = [];
    for (let d = 0; d < 7; d++) {
      const x = new Date(start);
      x.setDate(start.getDate() + w * 7 + d);
      const day = localDay(x);
      const count = days.get(day) ?? 0;
      col.push({ day, count, level: levelOf(count), future: day > todayKey });
    }
    cols.push(col);
  }
  return cols;
}

export interface DaySummary {
  day: string;
  /** "היום", "אתמול" or the weekday */
  label: string;
  lessons: number;
  problems: number;
  answers: number;
  reviews: number;
  minutes: number;
  text: string;
}

const plural = (n: number, one: string, many: string) => (n === 1 ? one : `${n} ${many}`);

/** The last seven days that have anything in them, newest first, each as one line ("3 שיעורים · 5 תרגילים"). */
export function recentDays(events: readonly Row[], now: Date, span = 7): DaySummary[] {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const byDay = new Map<string, DaySummary>();
  const keyOf = (back: number) => {
    const x = new Date(today);
    x.setDate(x.getDate() - back);
    return x;
  };
  for (let i = 0; i < span; i++) {
    const x = keyOf(i);
    byDay.set(localDay(x), { day: localDay(x), label: i === 0 ? 'היום' : i === 1 ? 'אתמול' : DAY_HE[x.getDay()]!, lessons: 0, problems: 0, answers: 0, reviews: 0, minutes: 0, text: '' });
  }
  for (const e of events) {
    const t = new Date(e.occurred_at);
    if (Number.isNaN(t.getTime())) continue;
    const row = byDay.get(localDay(t));
    if (!row) continue;
    const p = e.payload ?? {};
    if (e.kind === 'lesson_completed') row.lessons++;
    else if (e.kind === 'problem_attempt' && p.passed === true) row.problems++;
    else if (e.kind === 'quiz_answer') row.answers++;
    else if (e.kind === 'srs_review') row.reviews++;
    else if (e.kind === 'minutes') row.minutes += typeof p.minutes === 'number' ? Math.min(Math.max(Math.trunc(p.minutes), 0), 240) : 0;
  }
  return [...byDay.values()]
    .map((r) => {
      const parts = [
        r.lessons && plural(r.lessons, 'שיעור אחד', 'שיעורים'),
        r.problems && plural(r.problems, 'תרגיל אחד', 'תרגילים'),
        r.reviews && plural(r.reviews, 'כרטיס חזרה', 'כרטיסי חזרה'),
        r.answers && plural(r.answers, 'תשובה בחידון', 'תשובות בחידונים'),
        r.minutes && `${r.minutes} דקות`,
      ].filter(Boolean);
      return { ...r, text: parts.join(' · ') };
    })
    .filter((r) => r.text !== '');
}
