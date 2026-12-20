import { describe, expect, it } from 'vitest';
import { buildBoard, sumWeeks } from './leaderboard';

const row = (user_id: string, points: number, minutes = 10) => ({ user_id, minutes, lessons: 1, problems: 2, points });

describe('board over several weeks', () => {
  it('adds the weeks of one person and keeps people apart', () => {
    const sum = sumWeeks([row('a', 10), row('a', 5, 20), row('b', 7)]);
    expect(sum.find((r) => r.user_id === 'a')).toEqual({ user_id: 'a', minutes: 30, lessons: 2, problems: 4, points: 15 });
    expect(sum).toHaveLength(2);
  });
  it('ranks the sums like a single week, with zeros for people who did nothing', () => {
    const board = buildBoard(sumWeeks([row('a', 10), row('a', 5), row('b', 12)]), ['a', 'b', 'c'], 'c');
    expect(board.map((r) => [r.user_id, r.rank, r.points])).toEqual([
      ['a', 1, 15],
      ['b', 2, 12],
      ['c', 3, 0],
    ]);
    expect(board[2]!.me).toBe(true);
  });
});
