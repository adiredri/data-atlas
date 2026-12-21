import { normalizeSearch } from '@/content/client';
import type { Domain } from '@/ui';
import type { EntryKind, GlossaryDomain, GlossaryTerm } from './types';

/*
  Pure logic of the library page: letters, search, filters, sorting and the URL form of the filters.
  Everything here is testable without a DOM.
*/

export const KIND_LABEL: Record<EntryKind, string> = {
  term: 'מונח',
  tool: 'כלי',
  language: 'שפה',
  format: 'פורמט',
  role: 'תפקיד',
};
export const KINDS = Object.keys(KIND_LABEL) as EntryKind[];

export const TIER_LABEL: Record<1 | 2 | 3, string> = { 1: 'ליבה', 2: 'נפוץ', 3: 'מתקדם' };

export const HE_LETTERS = 'אבגדהוזחטיכלמנסעפצקרשת'.split('');
export const EN_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

/** The letter strip of the filter bar (round 7): four Latin ranges and "all Hebrew"; a range is a `letter` value like a single letter is. */
export const LETTER_RANGES: ReadonlyArray<{ id: string; label: string; script: Script }> = [
  { id: 'A-F', label: 'A-F', script: 'en' },
  { id: 'G-M', label: 'G-M', script: 'en' },
  { id: 'N-S', label: 'N-S', script: 'en' },
  { id: 'T-Z', label: 'T-Z', script: 'en' },
  { id: 'א-ת', label: 'א-ת', script: 'he' },
];
const RANGE_IDS = new Set(LETTER_RANGES.map((r) => r.id));
const inRange = (c: string, range: string) => c !== '' && c >= range.charAt(0) && c <= range.charAt(2);

const NIQQUD = /[֑-ׇ]/g;
const FINAL: Record<string, string> = { ך: 'כ', ם: 'מ', ן: 'נ', ף: 'פ', ץ: 'צ' };

/** The first Hebrew letter of a title, final forms folded to the regular letter; '' when it has none (a Latin title). */
export function hebrewInitial(he: string): string {
  const s = he.replace(NIQQUD, '').trimStart();
  const c = s.charAt(0);
  const folded = FINAL[c] ?? c;
  return HE_LETTERS.includes(folded) ? folded : '';
}

/** The first Latin letter of the English name, upper case; '' when it starts with a digit or a symbol. */
export function englishInitial(en: string): string {
  const c = en.trimStart().charAt(0).toUpperCase();
  return EN_LETTERS.includes(c) ? c : '';
}

export type Script = 'he' | 'en';
export type SortKey = 'popular' | 'he' | 'en';
export type ViewMode = 'cards' | 'list';

export type Group = 'all' | 'tools' | 'concepts';

export interface Filters {
  q: string;
  /** the top switch: tools (with a logo: tools, languages, formats) or concepts (terms and roles) */
  group: Group;
  kind: EntryKind | 'all';
  /** a role track id (roles.yaml); only entries that the lessons of that role's important modules use. 'all' for every entry */
  role: string | 'all';
  /** domain ids, any of them matches; empty means every domain */
  domains: string[];
  tier: 1 | 2 | 3 | 'all';
  /** which alphabet the letter strip filters on, and the letter ('' for none) */
  script: Script;
  letter: string;
  inProject: boolean;
  /** only the entries the reader saved with the bookmark (kept in this browser) */
  saved: boolean;
  sort: SortKey;
  view: ViewMode;
}

export const DEFAULT_FILTERS: Filters = { q: '', group: 'all', kind: 'all', role: 'all', domains: [], tier: 'all', script: 'he', letter: '', inProject: false, saved: false, sort: 'popular', view: 'cards' };

export function filtersFromParams(p: URLSearchParams): Filters {
  const kind = p.get('k');
  const tier = p.get('t');
  const script: Script = p.get('s') === 'en' ? 'en' : 'he';
  const letter = p.get('l') ?? '';
  const sort = p.get('o');
  return {
    q: p.get('q') ?? '',
    group: p.get('g') === 'tools' ? 'tools' : p.get('g') === 'concepts' ? 'concepts' : 'all',
    kind: KINDS.includes(kind as EntryKind) ? (kind as EntryKind) : 'all',
    role: p.get('r') || 'all',
    domains: (p.get('d') ?? '').split(',').filter(Boolean),
    tier: tier === '1' || tier === '2' || tier === '3' ? (Number(tier) as 1 | 2 | 3) : 'all',
    script,
    letter: RANGE_IDS.has(letter) || (script === 'he' ? HE_LETTERS : EN_LETTERS).includes(letter) ? letter : '',
    inProject: p.get('p') === '1',
    saved: p.get('sv') === '1',
    sort: sort === 'he' || sort === 'en' ? sort : 'popular',
    view: p.get('v') === 'list' ? 'list' : 'cards',
  };
}

export function filtersToParams(f: Filters): URLSearchParams {
  const p = new URLSearchParams();
  if (f.q.trim()) p.set('q', f.q.trim());
  if (f.group !== 'all') p.set('g', f.group);
  if (f.kind !== 'all') p.set('k', f.kind);
  if (f.role !== 'all') p.set('r', f.role);
  if (f.domains.length) p.set('d', f.domains.join(','));
  if (f.tier !== 'all') p.set('t', String(f.tier));
  if (f.letter) {
    p.set('s', f.script);
    p.set('l', f.letter);
  } else if (f.script === 'en') p.set('s', 'en');
  if (f.inProject) p.set('p', '1');
  if (f.saved) p.set('sv', '1');
  if (f.sort !== 'popular') p.set('o', f.sort);
  if (f.view !== 'cards') p.set('v', f.view);
  return p;
}

/** The search text of an entry, normalised once (niqqud, final letters, case and punctuation folded like the build does). */
export function haystack(t: GlossaryTerm): { names: string; aliases: string; rest: string } {
  return {
    names: normalizeSearch(`${t.he} ${t.en} ${t.id}`),
    aliases: normalizeSearch(t.aliases.join(' ')),
    rest: normalizeSearch(t.short),
  };
}

/**
 * How well an entry matches a query: 0 means no match. Every word of the query must appear somewhere.
 * A name that equals the query ranks first, then a name that starts with it, then a name that contains it,
 * then an alias, then the one-line definition.
 */
export function matchScore(h: ReturnType<typeof haystack>, query: string): number {
  const q = normalizeSearch(query);
  if (!q) return 1;
  const words = q.split(' ');
  let score = 0;
  for (const w of words) {
    const inNames = h.names.includes(w);
    const inAliases = h.aliases.includes(w);
    const inRest = h.rest.includes(w);
    if (!inNames && !inAliases && !inRest) return 0;
    score += inNames ? 3 : inAliases ? 2 : 1;
  }
  if (h.names === q) score += 100;
  else if (h.names.startsWith(q) || h.names.split(' ').some((n) => n.startsWith(q))) score += 20;
  return score;
}

/** Editorial popularity: tier first, then what the repo uses, then what has an extended entry or lessons. Lower sorts first. */
export function popularityRank(t: GlossaryTerm): number {
  return t.tier * 100 - (t.in_project ? 30 : 0) - (t.has_long || t.long ? 20 : 0) - Math.min(t.lessons?.length ?? 0, 5) * 3;
}

const heSort = (t: GlossaryTerm) => t.he.replace(NIQQUD, '');
const collators = new Map<string, Intl.Collator>();
/** made once per locale: building a collator costs more than sorting the whole list with it */
const collator = (loc: string) => {
  let c = collators.get(loc);
  if (!c) collators.set(loc, (c = new Intl.Collator(loc, { sensitivity: 'base', numeric: true })));
  return c;
};

export function compareBy(sort: SortKey): (a: GlossaryTerm, b: GlossaryTerm) => number {
  const he = collator('he');
  const en = collator('en');
  if (sort === 'he') return (a, b) => he.compare(heSort(a), heSort(b)) || en.compare(a.en, b.en);
  if (sort === 'en') return (a, b) => en.compare(a.en, b.en);
  return (a, b) => popularityRank(a) - popularityRank(b) || en.compare(a.en, b.en);
}

export interface Prepared {
  term: GlossaryTerm;
  h: ReturnType<typeof haystack>;
}

/** The search text is built the first time a query needs it, not for all 1,000+ entries before the list can show. */
export const prepare = (terms: GlossaryTerm[]): Prepared[] =>
  terms.map((term) => {
    let h: ReturnType<typeof haystack> | undefined;
    return {
      term,
      get h() {
        return (h ??= haystack(term));
      },
    };
  });

export function matchesLetter(t: GlossaryTerm, script: Script, letter: string): boolean {
  if (!letter) return true;
  const c = script === 'he' ? hebrewInitial(t.he) : englishInitial(t.en);
  return RANGE_IDS.has(letter) ? (letter === 'א-ת' ? c !== '' : inRange(c, letter)) : c === letter;
}

/** The module of a lesson id: "m05-l3" is "m05", "m-1-l2" is "m-1". */
export const moduleOfLesson = (lessonId: string): string => /^(m-?\d+)-/.exec(lessonId)?.[1] ?? '';

interface RoleLike {
  modules: Record<string, number>;
  extra?: Record<string, number>;
}
interface SkillLike {
  id: string;
  modules?: string[];
}

/**
 * The modules that matter for a role: those it weights 2 (important) or 3 (core), plus the modules behind the extra
 * skills it weights that high (SQL and Python live in their academies, not in the numbered modules).
 */
export function roleModules(role: RoleLike | undefined, skills: SkillLike[]): Set<string> {
  const out = new Set<string>();
  if (!role) return out;
  for (const [m, w] of Object.entries(role.modules)) if (w >= 2) out.add(m);
  for (const [sid, w] of Object.entries(role.extra ?? {})) if (w >= 2) for (const m of skills.find((s) => s.id === sid)?.modules ?? []) out.add(m);
  return out;
}

/** An entry belongs to a role when one of the lessons that teach it is in one of the role's modules. */
export const inRoleModules = (t: Pick<GlossaryTerm, 'lessons'>, mods: ReadonlySet<string>): boolean => (t.lessons ?? []).some((l) => mods.has(moduleOfLesson(l)));

export function applyFilters(items: Prepared[], f: Filters, roleMods?: ReadonlySet<string>, saved?: ReadonlySet<string>): GlossaryTerm[] {
  const out: Array<{ t: GlossaryTerm; score: number }> = [];
  const query = f.q.trim();
  for (const item of items) {
    const t = item.term;
    if (f.group === 'tools' && !hasLogo(t)) continue;
    if (f.group === 'concepts' && hasLogo(t)) continue;
    if (f.kind !== 'all' && t.kind !== f.kind) continue;
    if (f.domains.length && !f.domains.some((d) => t.domains.includes(d))) continue;
    if (roleMods && !inRoleModules(t, roleMods)) continue;
    if (f.tier !== 'all' && t.tier !== f.tier) continue;
    if (f.inProject && !t.in_project) continue;
    if (f.saved && !saved?.has(t.id)) continue;
    if (!matchesLetter(t, f.script, f.letter)) continue;
    const score = query ? matchScore(item.h, f.q) : 1;
    if (score === 0) continue;
    out.push({ t, score });
  }
  const cmp = compareBy(f.sort);
  // with a query the best match comes first; ties (and the no-query case) use the chosen sort
  out.sort((a, b) => (f.q.trim() ? b.score - a.score : 0) || cmp(a.t, b.t));
  return out.map((x) => x.t);
}

/** How many entries each letter has under the other filters, so empty letters can be dimmed. */
export function letterCounts(items: Prepared[], f: Filters, script: Script, roleMods?: ReadonlySet<string>): Map<string, number> {
  const m = new Map<string, number>();
  const base: Filters = { ...f, letter: '', script };
  for (const t of applyFilters(items, base, roleMods)) {
    const l = script === 'he' ? hebrewInitial(t.he) : englishInitial(t.en);
    if (l) m.set(l, (m.get(l) ?? 0) + 1);
  }
  return m;
}

/** Domains ordered as domains.yaml lists them, with how many entries each holds (under the other filters). */
export function domainCounts(items: Prepared[], f: Filters, domains: GlossaryDomain[], roleMods?: ReadonlySet<string>, saved?: ReadonlySet<string>): Array<[GlossaryDomain, number]> {
  const counts = new Map<string, number>();
  for (const t of applyFilters(items, { ...f, domains: [] }, roleMods, saved)) for (const d of t.domains) counts.set(d, (counts.get(d) ?? 0) + 1);
  return domains.map((d) => [d, counts.get(d.id) ?? 0] as [GlossaryDomain, number]);
}

/** The lifecycle colour of a domain, in the vocabulary of the UI cards. */
export function uiDomain(stage: string | undefined): Domain {
  switch (stage) {
    case 'entry':
      return 'foundations';
    case 'source':
      return 'generation';
    case 'ingestion':
    case 'storage':
    case 'processing':
    case 'serving':
      return stage;
    default:
      return 'cross';
  }
}

export function entryDomain(t: GlossaryTerm, domains: GlossaryDomain[]): { label: string; ui: Domain } {
  const d = domains.find((x) => x.id === t.domains[0]);
  return { label: d?.he ?? '', ui: uiDomain(d?.stage) };
}

/** Tools, languages and formats get a logo tile; terms and roles are text cards. */
export const hasLogo = (t: GlossaryTerm) => t.kind === 'tool' || t.kind === 'language' || t.kind === 'format';

/**
 * "BASE (זמינות בסיסית, מצב רך)" -> the title and the note in the closing brackets. The header draws the note on its own line, so
 * a bracket never ends up alone at a line break of a long title. The note is dropped when it only repeats the English name.
 */
export function splitTitle(he: string, en = ''): { main: string; note?: string } {
  const m = /^(.{2,}?)\s*\(([^()]{2,})\)\s*$/.exec(he.trim());
  if (!m) return { main: he };
  const note = m[2]!.trim();
  return note.toLowerCase() === en.trim().toLowerCase() ? { main: m[1]!.trim() } : { main: m[1]!.trim(), note };
}

/** "Same name in both languages" entries (Apache Spark) show the name once. */
export const sameName = (t: Pick<GlossaryTerm, 'he' | 'en'>) => t.he.trim().toLowerCase() === t.en.trim().toLowerCase();
