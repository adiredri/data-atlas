import { normalizeName } from '@/features/library/autolink';

/*
  Which glossary names are only words when they stand in running text. Built from the hits of a sweep over the site's pages.
*/

/** never explained on hover: an entry has this name, but on the page it is almost always the everyday word */
const ORDINARY = new Set(
  [
    'אזור', 'שירות', 'ליבה', 'ממשל תאגידי',
    'data', 'job', 'query', 'mask', 'record', 'stage', 'hash', 'manifest', 'backend', 'sdk', 'volumes', 'columns', 'windows', 'devops', 'dataops', 'is a', 'has a',
  ].map(normalizeName),
);
/** explained only when written in capitals, as the keyword or the acronym is */
const CAPITALS = new Set(['with', 'where', 'select', 'having', 'like', 'set', 'count', 'sum', 'limit', 'less', 'lag', 'pip', 'inner', 'unique', 'safe']);

export function isTermHere(written: string): boolean {
  const n = normalizeName(written);
  if (ORDINARY.has(n)) return false;
  // two letters: only a Latin acronym (AI, BI, CI)
  if (n.length < 3) return /^[A-Z][A-Z0-9]s?$/.test(written);
  return !CAPITALS.has(n) || written === written.toUpperCase();
}
