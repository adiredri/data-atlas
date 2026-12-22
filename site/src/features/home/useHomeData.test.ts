import { describe, expect, it } from 'vitest';
import { weekBars, withUnsent } from './useHomeData';

const now = new Date(2026, 11, 23, 12); // a Wednesday
const ev = (day: number, owner: string | null = null) => ({ kind: 'quiz_answer', occurred_at: new Date(2026, 11, day, 10).toISOString(), owner });

describe('the week chart', () => {
  it("counts the account's log when nothing is waiting to be sent", () => {
    const bars = weekBars(withUnsent([ev(21), ev(22), ev(22)], [], 'u1'), now);
    expect(bars.map((b) => b.count)).toEqual([0, 1, 2, 0, 0, 0, 0]);
  });

  it("adds what this account has not sent yet, and nobody else's", () => {
    const all = withUnsent([ev(21)], [ev(23), ev(23, 'u1'), ev(23, 'u2')], 'u1');
    expect(weekBars(all, now)[3]?.count).toBe(2);
  });
});
