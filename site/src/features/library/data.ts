import { content, type SearchRecord } from '@/content/client';
import type { GlossaryDomain, GlossaryTerm, LibraryEntry } from './types';

/** Reads the compiled glossary (`/content/glossary-N.json`, `library-N.json`). Every promise is shared, and a failure is not cached. */

function once<T>(load: () => Promise<T>): () => Promise<T> {
  let p: Promise<T> | undefined;
  return () => {
    p ??= load().catch((e) => {
      p = undefined;
      throw e;
    });
    return p;
  };
}

export const loadGlossary = once(() => content.all<GlossaryTerm>('glossary'));
export const loadDomains = once(async (): Promise<GlossaryDomain[]> => (await content.manifest()).domains);

/** lesson id -> Hebrew title, from the small search index (never the lesson bodies) */
export const loadLessonTitles = once(async () => {
  const recs = await content.all<SearchRecord>('search');
  return new Map(recs.filter((r) => r.k === 'lesson').map((r) => [r.id, r.t] as const));
});

/**
 * One entry by id. An id that was merged into another entry lives on as that entry's alias, so an old link or a saved review
 * item still opens the entry it was folded into.
 */
export async function loadTerm(id: string): Promise<GlossaryTerm | undefined> {
  const term = await content.item<GlossaryTerm>('glossary', id);
  if (term) return term;
  return (await loadGlossary()).find((t) => t.aliases.includes(id));
}
export const loadEntry = (id: string) => content.item<LibraryEntry>('library', id);
