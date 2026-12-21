import { applyFilters, filtersFromParams, filtersToParams } from './filters';
import { peekArenaList } from './content';
import { currentProgress } from './progress';

/**
 * "Open the first exercise" (a link from the path: `/arena?go=1&l=py&m=m32`). The exercise is the first open one in the chosen
 * language and chapter, else the first one. Needs the arena list in memory; returns undefined when it is not, or when nothing matches.
 */
export function firstExercise(to: string): string | undefined {
  const list = peekArenaList();
  if (!list) return undefined;
  const params = new URLSearchParams(to.includes('?') ? to.slice(to.indexOf('?') + 1).split('#')[0] : '');
  const filters = filtersFromParams(params);
  const progress = currentProgress();
  const found = applyFilters(list, filters, progress, {});
  const target = found.find((p) => !progress[p.id]?.passed) ?? found[0];
  if (!target) return undefined;
  const search = filtersToParams(filters).toString();
  return `/arena/${target.id}${search ? `?${search}` : ''}`;
}
