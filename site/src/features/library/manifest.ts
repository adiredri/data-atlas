import { lazyRoute } from '@/app/lazyRoute';
import type { FeatureManifest } from '@/app/features';
import { content, normalizeSearch, type SearchRecord } from '@/content/client';
import type { SearchResult } from '@/ui';
import { rank } from '@/ui';

/*
  The library: /library lists the glossary, /term/:id is one entry. Lessons link here with /term/<id>
  (Prose.tsx opens a small definition card first), and the command palette searches the terms.
*/

let records: SearchRecord[] | null = null;
let loading: Promise<void> | null = null;

function termSearch(query: string): SearchResult[] {
  if (!query.trim()) return [];
  // never make the palette wait for the network: use what is loaded, and start loading for the next keystroke
  if (!records) {
    loading ??= content
      .all<SearchRecord>('search')
      .then((r) => {
        records = r.filter((x) => x.k === 'term');
      })
      .catch(() => {
        loading = null;
      });
    return [];
  }
  const q = normalizeSearch(query);
  const items = records.map((r) => ({ r, n: r.n }));
  return rank(items, q, (i) => [i.r.t, i.r.e, i.r.id, i.n]).map((i) => ({
    id: `term-${i.r.id}`,
    title: i.r.t,
    subtitle: i.r.e,
    to: `/term/${i.r.id}`,
  }));
}

// one component and one stable key for both routes: the library stays mounted under an entry sheet (see LibraryRoute)
const LibraryRoute = lazyRoute(() => import('./LibraryRoute'));

const manifest: FeatureManifest = {
  id: 'library',
  routes: [
    { path: '/library', area: 'library', title: 'מילון וספרייה', stableKey: 'library', component: LibraryRoute },
    { path: '/term/:id', area: 'library', title: (p) => `ערך: ${p.id ?? ''}`, barTitle: 'מילון וספרייה', stableKey: 'library', component: LibraryRoute },
  ],
  search: [{ id: 'library-terms', group: 'מילון', order: 25, search: termSearch }],
};
export default manifest;
