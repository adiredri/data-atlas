/**
 * The design cases (`design-NNN`): architect and manager cases that are read, thought about and compared with a model
 * answer, with no engine. They are an extra choice in the arena's language control, and they are loaded only by arena
 * pages: `loadArenaList` (home, daily challenge, search, academies, social) never sees them.
 */
import { loadAreaItem, loadAreaItems, loadArenaList, peekArenaList } from './content';
import type { ArenaLang, ArenaSummary, Difficulty } from './problem';
import { useAsync, type Async } from './useAsync';

export type ListLang = ArenaLang | 'design';
export type ListItem = Omit<ArenaSummary, 'lang'> & { lang: ListLang };

export interface DesignCase {
  id: string;
  lang: string;
  title_he: string;
  difficulty: Difficulty;
  topics: string[];
  interview: boolean;
  prompt: string;
  hints: string[];
  solution: string;
  explanation: string;
  interviewer_checks?: string;
  rubric?: string[];
  lessons?: string[];
}

type Row = Omit<DesignCase, 'prompt' | 'hints' | 'solution' | 'explanation'>;

export const isDesignId = (id: string | undefined): boolean => Boolean(id?.startsWith('design-'));

let loaded: ListItem[] | null = null;

export async function loadDesignList(): Promise<ListItem[]> {
  if (loaded) return loaded;
  let rows = await loadAreaItems<Row>('problems-index');
  // a build without the index (test fixtures) has only the full area
  if (rows.length === 0) rows = await loadAreaItems<Row>('problems');
  loaded = rows
    .filter((p) => p.lang === 'design')
    .map((p) => ({ id: p.id, lang: 'design' as const, number: Number(p.id.slice(7)), title: p.title_he, difficulty: p.difficulty, topics: p.topics, interview: p.interview, lessons: p.lessons ?? [] }))
    .sort((a, b) => a.number - b.number);
  return loaded;
}

export const loadDesignCase = (id: string) => loadAreaItem<DesignCase>('problems', id);

/** The arena's own list: the runnable exercises and the design cases. A failure to load the cases hides only them. */
export async function loadWindowList(): Promise<ListItem[]> {
  const [list, design] = await Promise.all([loadArenaList(), loadDesignList().catch((): ListItem[] => [])]);
  return [...list, ...design];
}

/** `needsDesign`: the screen shows the cases, so a list that does not have them yet is no answer. */
export function useWindowList(key: string, needsDesign: boolean): Async<ListItem[]> {
  return useAsync(key, loadWindowList, () => {
    const list = peekArenaList();
    if (!list || (needsDesign && !loaded)) return null;
    return [...list, ...(loaded ?? [])];
  });
}
