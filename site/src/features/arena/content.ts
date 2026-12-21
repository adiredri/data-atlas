import { loadDataset, type DatasetSpec } from '@/engines';
import { normalizeProblem, problemNumber, type ArenaProblem, type ArenaSummary, type RawProblem } from './problem';

/**
 * Reads the compiled content (`/content/*.json`, written by `python -m tools.course_ci build`).
 * Files are fetched once per page load and kept in memory.
 */

export const CONTENT_BASE = '/content/';

interface AreaEntry {
  count: number;
  files: Array<{ name: string; bytes: number; hash: string }>;
  lookup: Record<string, string>;
}
export interface ContentManifest {
  commit: string;
  areas: Record<string, AreaEntry | undefined>;
}

const cache = new Map<string, Promise<unknown>>();

function fetchJson<T>(file: string, hash?: string): Promise<T> {
  const url = `${CONTENT_BASE}${file}${hash ? `?v=${hash}` : ''}`;
  let p = cache.get(url) as Promise<T> | undefined;
  if (!p) {
    p = fetch(url).then((r) => {
      if (!r.ok) throw new Error(`${file}: HTTP ${r.status}`);
      return r.json() as Promise<T>;
    });
    cache.set(url, p);
    p.catch(() => cache.delete(url));
  }
  return p;
}

export const loadManifest = () => fetchJson<ContentManifest>('manifest.json');

async function loadChunk<T>(area: string, file: string): Promise<T[]> {
  const m = await loadManifest();
  const hash = m.areas[area]?.files.find((f) => f.name === file)?.hash;
  const doc = await fetchJson<{ items: T[] }>(file, hash);
  return doc.items;
}

export async function loadAreaItems<T>(area: string): Promise<T[]> {
  const m = await loadManifest();
  const entry = m.areas[area];
  if (!entry) return [];
  const chunks = await Promise.all(entry.files.map((f) => loadChunk<T>(area, f.name)));
  return chunks.flat();
}

export async function loadAreaItem<T>(area: string, id: string): Promise<T | null> {
  const m = await loadManifest();
  const file = m.areas[area]?.lookup[id];
  if (!file) return null;
  const items = await loadChunk<T & { id: string }>(area, file);
  return (items.find((i) => i.id === id) as T | undefined) ?? null;
}

function isArena(p: RawProblem): boolean {
  return p.lang === 'sql' || p.lang === 'python' || p.lang === 'git' || p.lang === 'cloud';
}

/** Every arena problem (SQL and Python), sorted by language and number. Design problems belong to another page. */
const LANG_ORDER = { sql: 0, python: 1, git: 2, cloud: 3 } as const;
let loadedAll: ArenaProblem[] | null = null;

export async function loadArenaProblems(): Promise<ArenaProblem[]> {
  const raw = await loadAreaItems<RawProblem>('problems');
  loadedAll = raw
    .filter(isArena)
    .map(normalizeProblem)
    .sort((a, b) => (a.lang === b.lang ? a.number - b.number : LANG_ORDER[a.lang] - LANG_ORDER[b.lang]));
  return loadedAll;
}

/**
 * The arena list without prompts, solutions and checks (`problems-index`, about 1/12 of `problems`), for pages that only
 * list problems: the arena, the academies, home and the command palette. A build without the index falls back to the full area.
 */
let listP: Promise<ArenaSummary[]> | null = null;
let loadedList: ArenaSummary[] | null = null;
type RawSummary = Pick<RawProblem, 'id' | 'lang' | 'title_he' | 'difficulty' | 'topics' | 'interview' | 'lessons'>;

export function loadArenaList(): Promise<ArenaSummary[]> {
  listP ??= (async () => {
    const m = await loadManifest();
    if (!m.areas['problems-index']) return loadArenaProblems();
    const raw = await loadAreaItems<RawSummary>('problems-index');
    const list: ArenaSummary[] = raw
      .filter((p): p is RawSummary & { lang: ArenaSummary['lang'] } => p.lang === 'sql' || p.lang === 'python' || p.lang === 'git' || p.lang === 'cloud')
      .map((p) => ({ id: p.id, lang: p.lang, number: problemNumber(p.id), title: p.title_he, difficulty: p.difficulty, topics: p.topics, interview: p.interview, lessons: p.lessons ?? [] }))
      .sort((a, b) => (a.lang === b.lang ? a.number - b.number : LANG_ORDER[a.lang] - LANG_ORDER[b.lang]));
    loadedList = list;
    return list;
  })();
  listP.catch(() => (listP = null));
  return listP;
}

/** Synchronous view of the list if it is already loaded (the palette must not wait for the network). */
export const peekArenaList = (): ArenaSummary[] | null => loadedList ?? loadedAll;

export const loadSqlProblems = async (): Promise<ArenaSummary[]> => (await loadArenaList()).filter((p) => p.lang === 'sql');
export const loadGitProblems = async (): Promise<ArenaSummary[]> => (await loadArenaList()).filter((p) => p.lang === 'git');
export const loadCloudProblems = async (): Promise<ArenaSummary[]> => (await loadArenaList()).filter((p) => p.lang === 'cloud');
export const loadPythonProblems = async (): Promise<ArenaSummary[]> => (await loadArenaList()).filter((p) => p.lang === 'python');

/** Synchronous view of the problems if they are already loaded (the palette must not wait for the network). */
export function peekArenaProblems(): ArenaProblem[] | null {
  return loadedAll;
}
export const peekSqlProblems = (): ArenaProblem[] | null => loadedAll?.filter((p) => p.lang === 'sql') ?? null;

export async function loadSqlProblem(id: string): Promise<ArenaProblem | null> {
  const raw = await loadAreaItem<RawProblem>('problems', id);
  return raw && raw.lang === 'sql' ? normalizeProblem(raw) : null;
}

export async function loadProblemDataset(p: ArenaProblem): Promise<DatasetSpec> {
  if (p.inlineDataset) return p.inlineDataset;
  if (!p.datasetName) throw new Error(`${p.id}: no dataset`);
  return loadDataset(p.datasetName, { contentBase: new URL(CONTENT_BASE, window.location.origin).href });
}

/** term id -> Hebrew name, for topic chips. Failing to load it is harmless: the id is shown instead. */
export async function loadTermNames(): Promise<Record<string, string>> {
  try {
    const terms = await loadAreaItems<{ id: string; he: string }>('glossary');
    return Object.fromEntries(terms.map((t) => [t.id, t.he]));
  } catch {
    return {};
  }
}

export interface LessonIndexItem {
  id: string;
  order: number;
  title_he: string;
  title_en: string;
  minutes: number;
  level: number;
  status: string;
}
export interface ModuleDoc {
  id: string;
  order: number;
  academy?: 'sql' | 'python' | 'git';
  title_he: string;
  title_en: string;
  summary: string;
  lesson_index: LessonIndexItem[];
}

export const loadModules = () => loadAreaItems<ModuleDoc>('modules');
