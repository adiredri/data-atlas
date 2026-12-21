import { describe, expect, it } from 'vitest';
import { inRoleModules, moduleOfLesson, roleModules, applyFilters, compareBy, DEFAULT_FILTERS, domainCounts, englishInitial, filtersFromParams, filtersToParams, hebrewInitial, letterCounts, matchScore, haystack, popularityRank, prepare, splitTitle, uiDomain } from './model';
import type { GlossaryTerm } from './types';

const t = (o: Partial<GlossaryTerm> & { id: string }): GlossaryTerm => ({
  en: o.id,
  he: o.id,
  kind: 'term',
  domains: ['storage'],
  tier: 2,
  icon: null,
  aliases: [],
  short: '',
  ...o,
});

const TERMS = [
  t({ id: 'scd2', en: 'SCD Type 2', he: 'ממד משתנה לאט, סוג 2', tier: 1, in_project: true, long: 'library/scd2.md', aliases: ['slowly changing dimension', 'היסטוריית ממד'], short: 'כל שינוי יוצר שורה חדשה' }),
  t({ id: 'orchestration', en: 'Orchestration', he: 'תזמור', domains: ['orchestration'], tier: 1, aliases: ['תזמון'] }),
  t({ id: 'apache-spark', en: 'Apache Spark', he: 'Apache Spark', kind: 'tool', domains: ['processing'], tier: 1, in_project: true }),
  t({ id: 'pulsar', en: 'Apache Pulsar', he: 'Apache Pulsar', kind: 'tool', domains: ['streaming'], tier: 3 }),
  t({ id: 'ending', en: '3NF', he: 'ך', tier: 3 }),
];

describe('initials', () => {
  it('folds niqqud and final letters, and returns "" for Latin titles', () => {
    expect(hebrewInitial('תִזמור')).toBe('ת');
    expect(hebrewInitial('ךבד')).toBe('כ');
    expect(hebrewInitial('Apache Spark')).toBe('');
    expect(englishInitial('  orchestration')).toBe('O');
    expect(englishInitial('3NF')).toBe('');
  });
});

describe('search', () => {
  const ranked = (q: string) => applyFilters(prepare(TERMS), { ...DEFAULT_FILTERS, q }).map((x) => x.id);
  it('finds by Hebrew, English, alias and definition, and needs every word', () => {
    expect(ranked('תזמור')).toEqual(['orchestration']);
    expect(ranked('תזמון')).toEqual(['orchestration']);
    expect(ranked('slowly changing')).toEqual(['scd2']);
    expect(ranked('שורה חדשה')).toEqual(['scd2']);
    expect(ranked('spark pulsar')).toEqual([]);
  });
  it('ignores niqqud and final letters in the query', () => {
    expect(ranked('הִיסְטוֹרִיִּית ממד')).toEqual(['scd2']);
    expect(ranked('SCD type')).toEqual(['scd2']);
  });
  it('ranks a name that starts with the query above a definition match', () => {
    const a = matchScore(haystack(t({ id: 'a', en: 'Apache Spark', short: '' })), 'spark');
    const b = matchScore(haystack(t({ id: 'b', en: 'Other', short: 'runs on spark' })), 'spark');
    expect(a).toBeGreaterThan(b);
  });
});

describe('filters and sorting', () => {
  const run = (f: Partial<typeof DEFAULT_FILTERS>) => applyFilters(prepare(TERMS), { ...DEFAULT_FILTERS, ...f }).map((x) => x.id);
  it('filters by kind, domain, tier, project flag and letter', () => {
    expect(run({ kind: 'tool' })).toEqual(['apache-spark', 'pulsar']);
    expect(run({ domains: ['streaming'] })).toEqual(['pulsar']);
    expect(run({ tier: 3 })).toEqual(['ending', 'pulsar']);
    expect(run({ inProject: true })).toEqual(['scd2', 'apache-spark']);
    expect(run({ script: 'he', letter: 'ת' })).toEqual(['orchestration']);
    expect(run({ script: 'en', letter: 'A' })).toEqual(['apache-spark', 'pulsar']);
    expect(run({ script: 'he', letter: 'כ' })).toEqual(['ending']);
  });
  it('sorts by popularity (tier, project, extended entry), then A-Z and Hebrew order', () => {
    expect(run({}).slice(0, 3)).toEqual(['scd2', 'apache-spark', 'orchestration']);
    expect(popularityRank(TERMS[0]!)).toBeLessThan(popularityRank(TERMS[1]!));
    expect(run({ sort: 'en' })).toEqual(['ending', 'pulsar', 'apache-spark', 'orchestration', 'scd2']);
    const he = [...TERMS].sort(compareBy('he')).map((x) => x.id);
    expect(he.indexOf('ending')).toBeLessThan(he.indexOf('orchestration'));
  });
  it('counts letters and domains under the other filters', () => {
    const items = prepare(TERMS);
    const counts = letterCounts(items, { ...DEFAULT_FILTERS, kind: 'tool' }, 'en');
    expect(counts.get('A')).toBe(2);
    expect(counts.get('O')).toBeUndefined();
    const doms = [{ id: 'storage', he: 'אחסון', en: 'Storage', stage: 'storage' }, { id: 'streaming', he: 'Streaming', en: 'Streaming', stage: 'ingestion' }];
    expect(domainCounts(items, { ...DEFAULT_FILTERS, tier: 3 }, doms).map(([d, n]) => [d.id, n])).toEqual([['storage', 1], ['streaming', 1]]);
  });
});

describe('roles', () => {
  it('finds a lesson module and keeps only the important modules of a role', () => {
    expect(moduleOfLesson('m05-l3')).toBe('m05');
    expect(moduleOfLesson('m-1-l2')).toBe('m-1');
    const mods = roleModules({ modules: { m05: 3, m08: 1, m20: 2 }, extra: { sql: 3, python: 1 } }, [{ id: 'sql', modules: ['m21'] }, { id: 'python', modules: ['m30'] }]);
    expect([...mods].sort()).toEqual(['m05', 'm20', 'm21']);
    expect(inRoleModules({ lessons: ['m05-l3'] }, mods)).toBe(true);
    expect(inRoleModules({ lessons: ['m08-l1'] }, mods)).toBe(false);
    expect(inRoleModules({}, mods)).toBe(false);
  });
});

describe('url form', () => {
  it('round-trips and ignores nonsense', () => {
    const f = { ...DEFAULT_FILTERS, q: 'delta', group: 'tools' as const, kind: 'tool' as const, domains: ['storage'], tier: 2 as const, script: 'en' as const, letter: 'D', inProject: true, sort: 'he' as const, view: 'list' as const };
    expect(filtersFromParams(filtersToParams(f))).toEqual(f);
    expect(filtersToParams(DEFAULT_FILTERS).toString()).toBe('');
    expect(filtersFromParams(new URLSearchParams('k=bogus&t=9&l=zz&o=x'))).toEqual(DEFAULT_FILTERS);
    // a Hebrew letter is not valid on the English strip
    expect(filtersFromParams(new URLSearchParams('s=en&l=א')).letter).toBe('');
  });
});

describe('domain colours', () => {
  it('maps lifecycle stages onto the card palette', () => {
    expect(uiDomain('entry')).toBe('foundations');
    expect(uiDomain('source')).toBe('generation');
    expect(uiDomain('career')).toBe('cross');
    expect(uiDomain(undefined)).toBe('cross');
    expect(uiDomain('storage')).toBe('storage');
  });
});

describe('splitTitle', () => {
  it('moves a closing bracket note out of the title', () => {
    expect(splitTitle('BASE (זמינות בסיסית, מצב רך, עקביות בסופו של דבר)', 'base-consistency')).toEqual({ main: 'BASE', note: 'זמינות בסיסית, מצב רך, עקביות בסופו של דבר' });
    expect(splitTitle('אחזור משלים יצירה (Retrieval-Augmented Generation)', 'RAG')).toEqual({ main: 'אחזור משלים יצירה', note: 'Retrieval-Augmented Generation' });
  });
  it('drops a note that only repeats the English name, and leaves a title without one alone', () => {
    expect(splitTitle('יחס (ratio)', 'Ratio')).toEqual({ main: 'יחס' });
    expect(splitTitle('ממד משתנה לאט, סוג 2', 'SCD Type 2')).toEqual({ main: 'ממד משתנה לאט, סוג 2' });
    expect(splitTitle('(x)', '')).toEqual({ main: '(x)' });
  });
});

describe('domain glyphs', () => {
  it('every glossary domain of the course has its own glyph (none falls back to the compass)', async () => {
    const { readFileSync } = await import('node:fs');
    const { resolve } = await import('node:path');
    const { DOMAIN_GLYPH, glyphFor } = await import('./EntryMark');
    const yaml = readFileSync(resolve(process.cwd(), '../course/glossary/domains.yaml'), 'utf8');
    const ids = [...yaml.matchAll(/^- id: (\S+)/gm)].map((m) => m[1]!);
    expect(ids.length).toBeGreaterThan(30);
    for (const id of ids) {
      expect(DOMAIN_GLYPH[id], id).toBeDefined();
      if (id !== 'foundations') expect(glyphFor({ domains: [id], kind: 'term' }), id).not.toBe(DOMAIN_GLYPH['foundations']);
    }
  });
});
