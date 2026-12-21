import { lazyRoute } from '@/app/lazyRoute';
import type { FeatureManifest } from '@/app/features';
import { normalize } from '@/ui';
import { content } from './content';

/**
 * The learning path and the lesson renderer.
 *  /path            the module map, role tracks and the next lesson
 *  /path/:module    the same page with one module selected
 *  /lesson/:id      a lesson (the fixed 10-part anatomy)
 */
const manifest: FeatureManifest = {
  id: 'lesson',
  routes: [
    { path: '/path', area: 'path', title: 'מסלול', component: lazyRoute(() => import('./PathPage')) },
    {
      path: '/path/:module',
      area: 'path',
      title: 'מסלול',
      barTitle: 'פרק',
      crumbs: () => [{ label: 'מסלול', to: '/path' }, { label: 'מודול' }],
      component: lazyRoute(() => import('./PathPage')),
    },
    {
      path: '/lesson/:id',
      area: 'path',
      title: (p) => `שיעור ${p.id ?? ''}`,
      barTitle: 'שיעור',
      crumbs: () => [{ label: 'מסלול', to: '/path' }, { label: 'שיעור' }],
      component: lazyRoute(() => import('./LessonPage')),
      // the lesson's own chunk arrives with the page's code, so opening it from the path shows the lesson, not a skeleton
      warm: (to) => content.lesson(to.split(/[?#]/)[0]!.split('/')[2] ?? '').then(() => undefined),
    },
  ],
  search: [
    {
      id: 'lessons',
      group: 'שיעורים',
      order: 10,
      async search(query) {
        try {
          const all = await content.search();
          const q = normalize(query);
          return all
            .filter((r) => r.k === 'lesson' && (!q || r.n.includes(q)))
            .slice(0, 8)
            .map((r) => ({ id: r.id, title: r.t, subtitle: r.e, to: `/lesson/${r.id}`, keywords: [r.e] }));
        } catch {
          return [];
        }
      },
    },
  ],
};
export default manifest;
