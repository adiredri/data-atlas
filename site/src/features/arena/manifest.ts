import { lazyRoute } from '@/app/lazyRoute';
import type { FeatureManifest } from '@/app/features';
import type { SearchResult } from '@/ui';
import { rank } from '@/ui';
import { loadArenaList, loadArenaProblems, peekArenaList } from './content';

const problemSearch = {
  id: 'arena-problems',
  group: 'זירה',
  order: 30,
  search(query: string): SearchResult[] {
    if (!query.trim()) return [];
    // never make the palette wait for the network: use what is loaded, and start loading for the next keystroke
    const problems = peekArenaList();
    if (!problems) {
      void loadArenaList().catch(() => undefined);
      return [];
    }
    const items = problems.map((p) => ({
      id: `problem-${p.id}`,
      title: `${p.number}. ${p.title}`,
      subtitle: p.lang === 'python' ? 'שאלת Python' : p.lang === 'git' ? 'שאלת Git' : p.lang === 'cloud' ? 'שאלת ענן' : 'שאלת SQL',
      to: `/arena/${p.id}`,
      keywords: [p.id, ...p.topics],
    }));
    return rank(items, query, (i) => [i.title, i.id, ...(i.keywords ?? [])]);
  },
};

let firstExercise: ((to: string) => string | undefined) | undefined;

const manifest: FeatureManifest = {
  id: 'arena',
  routes: [
    {
      path: '/arena',
      area: 'arena',
      title: 'זירה',
      component: lazyRoute(() => import('./ArenaPage')),
      // the list is fetched with the page's code when a link to the arena is hovered, focused or tapped; `?go=1` then
      // resolves to the exercise itself, so a click from the path lands on the exercise with no empty screen in between
      warm: async () => {
        const [go] = await Promise.all([import('./go'), loadArenaList()]);
        firstExercise = go.firstExercise;
      },
      resolve: (to) => (to.includes('go=1') ? firstExercise?.(to) : undefined),
    },
    {
      path: '/arena/:id',
      area: 'arena',
      title: (p) => `שאלה ${p.id ?? ''}`,
      component: lazyRoute(() => import('./ProblemPage')),
      warm: () => loadArenaProblems().then(() => undefined),
    },
  ],
  search: [problemSearch],
};
export default manifest;
