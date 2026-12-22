import type { GlossaryTerm } from './types';

/*
  Wikipedia-style term links. Pure logic, no DOM and no React, so it is cheap to test.

  A Matcher maps every name of an entry (Hebrew title, English name, aliases, id) to the entry.
  `findLinks` scans a text once, word by word, and returns the ranges that name another entry.
  It does not use one big regular expression: with ~1000 entries and ~3000 names a lookup per word
  is both faster and easier to reason about (a Map hit instead of an alternation of thousands of branches).
*/

const NIQQUD = /[֑-ׇ]/g;
const FINAL: Record<string, string> = { ך: 'כ', ם: 'מ', ן: 'נ', ף: 'פ', ץ: 'צ' };
/** a word: letters and digits, with the joiners tool names carry inside them (SCD2, CI/CD, C#, node.js, don't) */
const WORD = /[\p{L}\p{N}](?:[\p{L}\p{N}_+#'’-]|[./](?=[\p{L}\p{N}]))*/gu;
/** Hebrew one-letter prefixes: ו and, ה the, ב in, כ like, ל to, מ from, ש that */
const PREFIX = /^(?:[ו]?[הבכלמש]|[ובכלמש])/;
const MIN_LENGTH = 3;
const MAX_WORDS = 4;
const isHebrew = (s: string) => /[֐-׿]/.test(s);

/** The comparison form of a name: niqqud gone, final letters folded, lower case, punctuation as a single space. */
export function normalizeName(text: string): string {
  return text
    .replace(NIQQUD, '')
    .replace(/[ךםןףץ]/g, (c) => FINAL[c] ?? c)
    .toLowerCase()
    .replace(/[_\-/]+/g, ' ')
    .replace(/[^\p{L}\p{N}+# ]+/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface Matcher {
  /** normalised name -> entry id */
  names: Map<string, string>;
  /** the longest name, in words */
  maxWords: number;
}

/**
 * Builds the lookup. A real name (Hebrew title, English name, id) beats an alias; a name two entries claim at the
 * same rank is dropped, because linking it would be a guess. Names shorter than `minLength` characters (three for links in
 * the text) are skipped.
 */
export function buildMatcher(terms: GlossaryTerm[], minLength = MIN_LENGTH): Matcher {
  const claims = new Map<string, { id: string; rank: number } | null>();
  const claim = (raw: string | undefined, id: string, rank: number) => {
    if (!raw) return;
    const n = normalizeName(raw);
    if (n.length < minLength || n.split(' ').length > MAX_WORDS) return;
    const cur = claims.get(n);
    if (cur === undefined || (cur !== null && rank < cur.rank)) claims.set(n, { id, rank });
    else if (cur !== null && rank === cur.rank && cur.id !== id) claims.set(n, null);
  };
  for (const t of terms) {
    // The Hebrew title of a tool, language or format describes it ("פורמט קבצים עמודתי"): it is not the name people write.
    const named = t.kind === 'tool' || t.kind === 'language' || t.kind === 'format';
    if (!named) claim(t.he, t.id, 0);
    claim(t.en, t.id, 0);
    claim(t.id, t.id, 0);
    for (const a of t.aliases) claim(a, t.id, 1);
  }
  // A single ordinary Hebrew word ("טבלה", "משתנה", "סוכן") is far too common to link blindly: it would point at the wrong sense
  // as often as the right one. Single Hebrew words link only as an alias of a named tool, language or format (a transliteration such as "ספארק").
  const namedIds = new Set(terms.filter((t) => t.kind === 'tool' || t.kind === 'language' || t.kind === 'format').map((t) => t.id));
  for (const [n, c] of claims) if (c && !n.includes(' ') && isHebrew(n) && !namedIds.has(c.id)) claims.delete(n);
  const names = new Map<string, string>();
  let maxWords = 1;
  for (const [n, c] of claims) {
    if (!c) continue;
    names.set(n, c.id);
    maxWords = Math.max(maxWords, n.split(' ').length);
  }
  return { names, maxWords };
}

export interface LinkRange {
  start: number;
  end: number;
  id: string;
}

/** The entry a (possibly prefixed) word or phrase names, and how many leading characters are only a prefix. */
export function lookup(m: Matcher, phrase: string): { id: string; skip: number } | undefined {
  const direct = m.names.get(normalizeName(phrase));
  if (direct) return { id: direct, skip: 0 };
  if (!isHebrew(phrase.charAt(0))) return undefined;
  const p = PREFIX.exec(phrase.replace(NIQQUD, ''));
  if (!p) return undefined;
  // the prefix is looked up on the plain text; niqqud is rare in the content, so the offset stays exact
  if (phrase.length !== phrase.replace(NIQQUD, '').length) return undefined;
  const rest = phrase.slice(p[0].length);
  const id = m.names.get(normalizeName(rest));
  return id ? { id, skip: p[0].length } : undefined;
}

/**
 * Finds the places in `text` that name another entry, longest name first, left to right.
 * `skip` holds ids that must not be linked again (the entry itself, ids already linked in this section);
 * each id is returned at most once, at its first occurrence.
 */
export function findLinks(text: string, m: Matcher, skip: ReadonlySet<string> = new Set()): LinkRange[] {
  const words = [...text.matchAll(WORD)].map((w) => ({ start: w.index ?? 0, end: (w.index ?? 0) + w[0].length }));
  const seen = new Set(skip);
  const out: LinkRange[] = [];
  for (let i = 0; i < words.length; ) {
    let hit: { id: string; skip: number; end: number; to: number } | undefined;
    for (let n = Math.min(m.maxWords, words.length - i); n >= 1 && !hit; n--) {
      const first = words[i]!;
      const last = words[i + n - 1]!;
      // a phrase is words separated by single spaces, nothing else (no punctuation between them)
      let joined = true;
      for (let k = i; k < i + n - 1; k++) if (text.slice(words[k]!.end, words[k + 1]!.start) !== ' ') joined = false;
      if (!joined) continue;
      const found = lookup(m, text.slice(first.start, last.end));
      if (found) hit = { ...found, end: last.end, to: i + n };
    }
    if (hit && !seen.has(hit.id)) {
      seen.add(hit.id);
      out.push({ start: words[i]!.start + hit.skip, end: hit.end, id: hit.id });
    }
    i = hit ? hit.to : i + 1;
  }
  return out;
}

/** A lookup that also accepts an English plural ("data lakes" names the entry "data lake"). */
function lookupSingular(m: Matcher, phrase: string) {
  return lookup(m, phrase) ?? (/[a-z]{2}s$/i.test(phrase) ? lookup(m, phrase.slice(0, -1)) : undefined);
}

/**
 * The entry named at one place of a text (the word under the pointer): the longest name that covers `offset` wins.
 * Only the words around the offset are read. `accept` may refuse a hit that in running text is just a word.
 */
export function termAt(text: string, offset: number, m: Matcher, accept: (written: string) => boolean = () => true): LinkRange | undefined {
  const words = [...text.matchAll(WORD)].map((w) => ({ start: w.index ?? 0, end: (w.index ?? 0) + w[0].length }));
  const at = words.findIndex((w) => offset >= w.start && offset <= w.end);
  if (at < 0) return undefined;
  for (let n = m.maxWords; n >= 1; n--) {
    for (let i = Math.max(0, at - n + 1); i <= at && i + n <= words.length; i++) {
      let joined = true;
      for (let k = i; k < i + n - 1; k++) if (text.slice(words[k]!.end, words[k + 1]!.start) !== ' ') joined = false;
      if (!joined) continue;
      const phrase = text.slice(words[i]!.start, words[i + n - 1]!.end);
      const found = lookupSingular(m, phrase);
      if (!found) continue;
      // "ב-SQL": the hyphen after the prefix is not part of the name
      let start = words[i]!.start + found.skip;
      if (text[start] === '-') start++;
      if (!accept(text.slice(start, words[i + n - 1]!.end))) continue;
      return { start, end: words[i + n - 1]!.end, id: found.id };
    }
  }
  return undefined;
}

/** Splits a text into plain pieces and linked pieces, for rendering. */
export type Piece = { text: string; id?: string };
export function splitByLinks(text: string, ranges: LinkRange[]): Piece[] {
  const out: Piece[] = [];
  let at = 0;
  for (const r of ranges) {
    if (r.start > at) out.push({ text: text.slice(at, r.start) });
    out.push({ text: text.slice(r.start, r.end), id: r.id });
    at = r.end;
  }
  if (at < text.length) out.push({ text: text.slice(at) });
  return out;
}

/** Entries whose one-line definition or `see` list mentions `id`: the "also appears in" list. */
export function backlinks(id: string, terms: GlossaryTerm[], m: Matcher): GlossaryTerm[] {
  return terms.filter((t) => t.id !== id && ((t.see ?? []).includes(id) || findLinks(`${t.short} ${t.long ?? ''}`, m).some((r) => r.id === id)));
}
