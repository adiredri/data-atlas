import { describe, expect, it } from 'vitest';
import { buildMatcher, termAt } from '@/features/library/autolink';
import type { GlossaryTerm } from '@/features/library/types';
import { isTermHere } from './words';

const t = (id: string, en: string, he: string, more: Partial<GlossaryTerm> = {}): GlossaryTerm => ({ id, en, he, kind: 'term', domains: ['storage'], tier: 1, icon: null, aliases: [], short: '', ...more });
const m = buildMatcher([t('data-lake', 'Data Lake', 'אגם נתונים'), t('lake', 'Lake', 'אגם קטן'), t('sql', 'SQL', 'שפת שאילתות'), t('merge', 'MERGE', 'מיזוג'), t('table', 'Table', 'טבלה')]);

const at = (text: string, word: string) => {
  const r = termAt(text, text.indexOf(word) + 1, m, isTermHere);
  return r && [r.id, text.slice(r.start, r.end)];
};

describe('termAt', () => {
  it('takes the longest name that covers the word, from any of its words', () => {
    expect(at('we load the data lake daily', 'data')).toEqual(['data-lake', 'data lake']);
    expect(at('we load the data lake daily', 'lake')).toEqual(['data-lake', 'data lake']);
  });
  it('matches Hebrew prefixes, with or without a hyphen', () => {
    expect(at('טוענים לאגם נתונים בלילה', 'נתונים')).toEqual(['data-lake', 'אגם נתונים']);
    expect(at('כתוב ב-SQL בלבד', 'SQL')).toEqual(['sql', 'SQL']);
    expect(at('וה-MERGE רץ', 'MERGE')).toEqual(['merge', 'MERGE']);
  });
  it('finds every mention, not only the first', () => {
    const text = 'SQL ושוב SQL';
    expect(termAt(text, text.length - 1, m)?.start).toBe(9);
  });
  it('reads an English plural as its entry', () => {
    expect(at('two data lakes here', 'lakes')).toEqual(['data-lake', 'data lakes']);
  });
  it('finds nothing between words or on unknown words', () => {
    expect(termAt('a  SQL', 1, m)).toBeUndefined();
    expect(at('nothing here', 'here')).toBeUndefined();
  });
  it('tells an everyday word from a term', () => {
    expect(['אזור', 'job', 'with', 'ai', 'Ai'].filter(isTermHere)).toEqual([]);
    expect(['SQL', 'WITH', 'AI', 'PRs', 'merge'].every(isTermHere)).toBe(true);
  });
});
