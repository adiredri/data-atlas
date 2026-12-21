import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ArenaSummary } from './problem';

const list: ArenaSummary[] = [
  { id: 'sql-001', lang: 'sql', number: 1, title: 'a', difficulty: 'easy', topics: [], interview: false, lessons: ['m20-l1'] },
  { id: 'sql-002', lang: 'sql', number: 2, title: 'b', difficulty: 'easy', topics: [], interview: false, lessons: ['m21-l1'] },
  { id: 'sql-003', lang: 'sql', number: 3, title: 'c', difficulty: 'medium', topics: [], interview: false, lessons: ['m21-l2'] },
  { id: 'py-001', lang: 'python', number: 1, title: 'd', difficulty: 'easy', topics: [], interview: false, lessons: ['m32-l1'] },
];
let passed: Record<string, boolean> = {};

vi.mock('./content', () => ({ peekArenaList: () => list }));
vi.mock('./progress', () => ({ currentProgress: () => Object.fromEntries(Object.entries(passed).map(([id, p]) => [id, { passed: p }])) }));

describe('firstExercise (the path\'s "to the exercises" link)', () => {
  beforeEach(() => {
    passed = {};
  });

  it('opens the first exercise of the language and chapter', async () => {
    const { firstExercise } = await import('./go');
    expect(firstExercise('/arena?go=1')).toBe('/arena/sql-001');
    expect(firstExercise('/arena?m=m21&go=1')).toBe('/arena/sql-002?m=m21');
    expect(firstExercise('/arena?l=py&go=1')).toBe('/arena/py-001?l=py');
  });

  it('skips exercises that are already solved, and falls back to the first when all are', async () => {
    const { firstExercise } = await import('./go');
    passed = { 'sql-002': true };
    expect(firstExercise('/arena?m=m21&go=1')).toBe('/arena/sql-003?m=m21');
    passed = { 'sql-002': true, 'sql-003': true };
    expect(firstExercise('/arena?m=m21&go=1')).toBe('/arena/sql-002?m=m21');
  });

  it('says nothing when the chapter has no exercise', async () => {
    const { firstExercise } = await import('./go');
    expect(firstExercise('/arena?m=m25&go=1')).toBeUndefined();
  });
});
