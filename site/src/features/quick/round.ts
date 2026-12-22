/*
  The round builder of "a few minutes" (/quick). Pure: it gets what the device already has (due cards, quiz questions and bug
  hunts of learned lessons, terms, open exercises, interview questions) and picks a round of about 5, 10 or 20 minutes.
  Nothing is invented here: every text of an item comes from the course content.
*/

export type Minutes = 5 | 10 | 20;
export const LENGTHS: readonly Minutes[] = [5, 10, 20];
export const toMinutes = (v: string | null | undefined): Minutes => (v === '10' ? 10 : v === '20' ? 20 : 5);

export type Kind = 'card' | 'choice' | 'term' | 'bug' | 'interview' | 'exercise';
export type Game = 'quiz' | 'bug' | 'term' | 'interview';
export const toGame = (v: string | null | undefined): Game | null => (v === 'quiz' || v === 'bug' || v === 'term' || v === 'interview' ? v : null);
const GAME_KIND: Record<Game, Kind> = { quiz: 'choice', bug: 'bug', term: 'term', interview: 'interview' };

export interface Option {
  text: string;
  correct: boolean;
  /** why this option is right or wrong, from the source */
  explain?: string;
}

interface Base {
  /** unique inside a round */
  id: string;
}
export type Item = Base &
  (
    | { kind: 'card'; cardId: string; front: string; sub?: string; back: string; skill?: string; term?: string; link?: { to: string; label: string } }
    | { kind: 'choice'; lessonId: string; questionId: string; question: string; options: Option[] }
    | { kind: 'term'; termId: string; en: string; definition: string; options: Option[] }
    | { kind: 'bug'; lessonId: string; title: string; language: 'python' | 'sql' | 'yaml'; code: string; culprits: number[]; explanation: string }
    | { kind: 'interview'; questionId: string; question: string; answer: string; skill?: string; term?: string }
    | { kind: 'exercise'; problemId: string; title: string; lang: string }
  );

export type Pools = Record<Kind, Item[]>;
export const emptyPools = (): Pools => ({ card: [], choice: [], term: [], bug: [], interview: [], exercise: [] });

/** Rough time of one item. */
export const COST: Record<Kind, number> = { card: 0.6, choice: 0.7, term: 0.6, bug: 2, interview: 2.5, exercise: 5 };

const PLAN: Record<Minutes, Partial<Record<Kind, number>>> = {
  5: { card: 3, choice: 3, term: 1 },
  10: { card: 5, choice: 5, term: 2, bug: 1 },
  20: { card: 6, choice: 7, term: 3, bug: 1, interview: 1, exercise: 1 },
};
/** When a kind runs short (a new learner has no cards), these fill the time, in this order. */
const FILL: readonly Kind[] = ['card', 'choice', 'term', 'interview', 'bug'];
const ORDER: readonly Kind[] = ['card', 'choice', 'term', 'bug', 'interview', 'exercise'];

export const costOf = (items: readonly Item[]): number => items.reduce((n, i) => n + COST[i.kind], 0);

export function buildRound(pools: Pools, minutes: Minutes, game: Game | null = null): Item[] {
  const seen = new Set<string>();
  const next: Record<Kind, number> = { card: 0, choice: 0, term: 0, bug: 0, interview: 0, exercise: 0 };
  const picked: Item[] = [];
  const take = (kind: Kind): boolean => {
    const pool = pools[kind];
    while (next[kind] < pool.length) {
      const item = pool[next[kind]++]!;
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      picked.push(item);
      return true;
    }
    return false;
  };

  if (game) {
    const kind = GAME_KIND[game];
    while (costOf(picked) + COST[kind] <= minutes + 0.5 && take(kind));
  } else {
    for (const kind of ORDER) for (let n = PLAN[minutes][kind] ?? 0; n > 0 && take(kind); n--);
    // top up to the length that was asked for
    let added = true;
    while (added) {
      added = false;
      for (const kind of FILL) if (costOf(picked) + COST[kind] <= minutes + 0.5 && take(kind)) added = true;
    }
  }
  return picked.sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));
}

export interface Line {
  kind: Kind;
  count: number;
  minutes: number;
}

/** The round in words, one line per kind. */
export function summarize(items: readonly Item[]): Line[] {
  return ORDER.flatMap((kind) => {
    const count = items.filter((i) => i.kind === kind).length;
    return count ? [{ kind, count, minutes: Math.max(1, Math.round(count * COST[kind])) }] : [];
  });
}

export function lineText({ kind, count }: Line): string {
  const one = count === 1;
  switch (kind) {
    case 'card':
      return one ? 'כרטיסייה אחת לחזרה' : `${count} כרטיסיות לחזרה`;
    case 'choice':
      return one ? 'שאלה מהירה אחת' : `${count} שאלות מהירות`;
    case 'term':
      return one ? 'מונח אחד' : `${count} מונחים`;
    case 'bug':
      return one ? 'באג אחד למצוא' : `${count} באגים למצוא`;
    case 'interview':
      return one ? 'שאלת ראיון אחת' : `${count} שאלות ראיון`;
    case 'exercise':
      return one ? 'תרגיל פתוח אחד' : `${count} תרגילים פתוחים`;
  }
}

export function shuffle<T>(list: readonly T[], random: () => number = Math.random): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

export interface TermSource {
  id: string;
  en: string;
  he: string;
  short: string;
  domains: string[];
}

const label = (t: TermSource) => (t.he === t.en ? t.en : `${t.he} (${t.en})`);

/** "Which term is this?": the definition, the right name, and two other real terms of the same field. */
export function termItem(term: TermSource, all: readonly TermSource[], random: () => number = Math.random): Item | null {
  const field = term.domains[0];
  const others = shuffle(
    all.filter((t) => t.id !== term.id && t.domains[0] === field && label(t) !== label(term)),
    random,
  ).slice(0, 2);
  if (others.length < 2 || !term.short) return null;
  return {
    id: `term:${term.id}`,
    kind: 'term',
    termId: term.id,
    en: term.en,
    definition: term.short,
    options: shuffle([{ text: label(term), correct: true }, ...others.map((t) => ({ text: label(t), correct: false }))], random),
  };
}
