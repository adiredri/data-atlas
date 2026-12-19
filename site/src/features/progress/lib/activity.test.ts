import { describe, expect, it } from 'vitest';
import { activityByDay, heatmap, levelOf, recentDays } from './activity';

const at = (iso: string, kind = 'quiz_answer', payload: Record<string, unknown> = {}) => ({ kind, ref_id: 'x', payload, occurred_at: iso }) as never;

describe('activity (learning journal)', () => {
  it('counts events per local day and steps the colour level', () => {
    const days = activityByDay([at('2026-12-15T09:00:00'), at('2026-12-15T10:00:00'), at('2026-12-16T09:00:00')]);
    expect(days.get('2026-12-15')).toBe(2);
    expect(days.get('2026-12-16')).toBe(1);
    expect([0, 1, 3, 4, 9, 10, 24, 25].map(levelOf)).toEqual([0, 1, 1, 2, 2, 3, 3, 4]);
  });

  it('lays the heatmap in weeks that start on Sunday, the last week ending after today', () => {
    const now = new Date(2026, 11, 17, 12); // Thursday
    const cols = heatmap(new Map([['2026-12-16', 5]]), 4, now);
    expect(cols).toHaveLength(4);
    expect(cols.every((c) => c.length === 7)).toBe(true);
    const last = cols[3]!;
    expect(last[0]!.day).toBe('2026-12-13');
    expect(last[4]).toMatchObject({ day: '2026-12-17', future: false });
    expect(last[5]!.future).toBe(true);
    expect(last[3]).toMatchObject({ day: '2026-12-16', count: 5, level: 2 });
  });

  it('summarises the last days in words and leaves quiet days out', () => {
    const now = new Date(2026, 11, 17, 12);
    const rows = recentDays(
      [at('2026-12-17T08:00:00', 'lesson_completed'), at('2026-12-17T08:05:00', 'problem_attempt', { passed: true }), at('2026-12-17T08:06:00', 'problem_attempt', { passed: false }), at('2026-12-16T08:00:00', 'minutes', { minutes: 25 })],
      now,
    );
    expect(rows.map((r) => [r.label, r.text])).toEqual([
      ['היום', 'שיעור אחד · תרגיל אחד'],
      ['אתמול', '25 דקות'],
    ]);
  });
});
