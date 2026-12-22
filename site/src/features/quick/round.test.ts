import { describe, expect, it } from 'vitest';
import { buildRound, costOf, emptyPools, summarize, termItem, toMinutes, type Item, type Kind, type Pools, type TermSource } from './round';

const make = (kind: Kind, n: number): Item[] => Array.from({ length: n }, (_, i) => ({ id: `${kind}:${i}`, kind }) as unknown as Item);
const full = (): Pools => ({ card: make('card', 30), choice: make('choice', 40), term: make('term', 40), bug: make('bug', 8), interview: make('interview', 10), exercise: make('exercise', 3) });

describe('buildRound', () => {
  it('fits the length that was asked for', () => {
    for (const m of [5, 10, 20] as const) {
      const cost = costOf(buildRound(full(), m));
      expect(cost).toBeGreaterThan(m - 1);
      expect(cost).toBeLessThanOrEqual(m + 0.5);
    }
  });

  it('never repeats an item', () => {
    const pools = full();
    pools.card = [...pools.card, ...pools.card];
    const ids = buildRound(pools, 20).map((i) => i.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('gives a new learner a round from terms and interview questions', () => {
    const pools = { ...emptyPools(), term: make('term', 40), interview: make('interview', 10) };
    const kinds = new Set(buildRound(pools, 5).map((i) => i.kind));
    expect(kinds).toEqual(new Set(['term', 'interview']));
  });

  it('is empty when there is nothing', () => {
    expect(buildRound(emptyPools(), 10)).toEqual([]);
    expect(summarize([])).toEqual([]);
  });

  it('keeps one game to its kind', () => {
    const items = buildRound(full(), 10, 'bug');
    expect(items.length).toBe(5);
    expect(items.every((i) => i.kind === 'bug')).toBe(true);
  });

  it('reads the length from the address', () => {
    expect([toMinutes('10'), toMinutes('20'), toMinutes('7'), toMinutes(null)]).toEqual([10, 20, 5, 5]);
  });
});

describe('termItem', () => {
  const term = (id: string, field: string): TermSource => ({ id, en: id, he: id, short: `def ${id}`, domains: [field] });
  const all = [term('a', 'x'), term('b', 'x'), term('c', 'x'), term('d', 'y')];

  it('offers the right name and two others of the same field', () => {
    const item = termItem(all[0]!, all, () => 0.3);
    expect(item?.kind).toBe('term');
    if (item?.kind !== 'term') return;
    expect(item.options.filter((o) => o.correct)).toEqual([{ text: 'a', correct: true }]);
    expect(item.options.map((o) => o.text).sort()).toEqual(['a', 'b', 'c']);
  });

  it('skips a term whose field has no two others', () => {
    expect(termItem(all[3]!, all)).toBeNull();
  });
});
