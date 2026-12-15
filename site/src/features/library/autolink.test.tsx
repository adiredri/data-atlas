import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { autolinkHtml, termLinksFor } from './linked';
import { backlinks, buildMatcher, findLinks, normalizeName } from './autolink';
import type { GlossaryTerm } from './types';

const t = (id: string, en: string, he: string, aliases: string[] = [], extra: Partial<GlossaryTerm> = {}): GlossaryTerm => ({
  id, en, he, kind: 'term', domains: [], tier: 1, icon: null, aliases, short: '', ...extra,
});
const TERMS = [
  t('parquet', 'Parquet', 'פורמט עמודתי', ['פרקט'], { kind: 'format' }),
  t('delta-lake', 'Delta Lake', 'דלתא לייק', ['delta']),
  t('delta-table', 'Delta Table', 'טבלת דלתא', ['delta']),
  t('spark', 'Apache Spark', 'מנוע עיבוד', ['spark', 'ספארק'], { kind: 'tool' }),
  t('ci-cd', 'CI/CD', 'אינטגרציה רציפה'),
  t('sql', 'SQL', 'שאילתות'), t('variable', 'Variable', 'משתנה'), t('schema-enforcement', 'Schema enforcement', 'אכיפת סכמה'),
];
const m = buildMatcher(TERMS);
const ids = (text: string, skip: string[] = []) => findLinks(text, m, new Set(skip)).map((r) => r.id);

describe('findLinks', () => {
  it('finds Latin names, Hebrew names and aliases', () => {
    expect(ids('הפורמט Parquet נפוץ')).toEqual(['parquet']);
    expect(ids('קראו על דלתא לייק ועל ספארק')).toEqual(['delta-lake', 'spark']);
    expect(ids('Apache Spark קורא CI/CD')).toEqual(['spark', 'ci-cd']);
  });
  it('links only the first mention and never the entry itself', () => {
    expect(ids('Parquet ואז Parquet שוב')).toEqual(['parquet']);
    expect(ids('Parquet', ['parquet'])).toEqual([]);
  });
  it('understands Hebrew one-letter prefixes and keeps them outside the link', () => {
    const text = 'שמור בפרקט ולכן בספארק';
    const r = findLinks(text, m);
    expect(r.map((x) => text.slice(x.start, x.end))).toEqual(['פרקט', 'ספארק']);
  });
  it('prefers the longest name and drops an alias two entries share', () => {
    expect(ids('Delta Lake מעל Parquet')).toEqual(['delta-lake', 'parquet']);
    expect(ids('delta')).toEqual([]);
  });
  it('links multi-word Hebrew names but not single ordinary Hebrew words or a tool\'s descriptive title', () => {
    expect(ids('אכיפת סכמה חשובה')).toEqual(['schema-enforcement']);
    expect(ids('משתנה ושאילתות ומנוע עיבוד')).toEqual([]);
  });
  it('does not match inside a longer word', () => {
    expect(ids('Parquetry sqlite')).toEqual([]);
  });
  it('normalises niqqud and final letters', () => {
    expect(normalizeName('פַּרְקֶט')).toBe('פרקט');
  });
});

describe('backlinks', () => {
  it('lists entries that mention the term or list it under see', () => {
    const terms = [...TERMS, t('x', 'X', 'אקס', [], { short: 'נשמר בפורמט Parquet' }), t('y', 'Y', 'וואי', [], { see: ['parquet'] })];
    expect(backlinks('parquet', terms, buildMatcher(terms)).map((x) => x.id)).toEqual(['x', 'y']);
  });
});

describe('autolinkHtml', () => {
  const links = termLinksFor(TERMS);
  it('links the first mention per section, skipping code, headings and existing links', () => {
    const html =
      '<h2>Parquet</h2><p>טבלה על <bdi>Parquet</bdi> ועוד Parquet</p><pre>Parquet</pre><p><code>Parquet</code> <a href="/term/spark">Apache Spark</a> Apache Spark</p>' +
      '<h2>עוד</h2><p>Parquet שוב</p>';
    const out = autolinkHtml(html, links, 'sql');
    expect(out.match(/data-term="parquet"/g)).toHaveLength(2); // once per section
    expect(out).toContain('<bdi><a href="/term/parquet" class="term-link" data-term="parquet">Parquet</a></bdi>');
    expect(out).toContain('<pre>Parquet</pre>');
    expect(out).not.toContain('data-term="spark"'); // the existing explicit link already counted
  });
  it('never links the entry to itself', () => {
    expect(autolinkHtml('<p>Parquet</p>', links, 'parquet')).not.toContain('data-term');
  });
  it('renders as real links', () => {
    render(<MemoryRouter><div dangerouslySetInnerHTML={{ __html: autolinkHtml('<p>קראו על Parquet</p>', links, 'sql') }} /></MemoryRouter>);
    expect(screen.getByRole('link', { name: 'Parquet' })).toHaveAttribute('href', '/term/parquet');
  });
});
