import { lazyRoute } from '@/app/lazyRoute';
import type { FeatureManifest } from '@/app/features';
import { normalize } from '@/ui';
import { content } from '@/features/lesson/content';

/*
  The interview room.
    /interview          roles, readiness and the rounds each role meets
    /interview/bank     the question bank with filters
    /interview/q/:id    practise one question: answer, model answer, rubric
    /interview/mock     a 45-minute mock interview in three stages
    /interview/stories  the project as a story: pitch, STAR stories, limits
*/
const crumbs = (label?: string) => () => [{ label: 'ראיונות', to: '/interview' }, ...(label ? [{ label }] : [])];

const manifest: FeatureManifest = {
  id: 'interview',
  routes: [
    { path: '/interview', area: 'interview', title: 'חדר ראיונות', component: lazyRoute(() => import('./InterviewPage')) },
    { path: '/interview/bank', area: 'interview', title: 'בנק שאלות', crumbs: crumbs('בנק שאלות'), component: lazyRoute(() => import('./BankPage')) },
    { path: '/interview/q/:id', area: 'interview', title: 'תרגול שאלה', crumbs: crumbs('תרגול שאלה'), component: lazyRoute(() => import('./QuestionPage')) },
    { path: '/interview/mock', area: 'interview', title: 'ראיון מדומה', crumbs: crumbs('ראיון מדומה'), component: lazyRoute(() => import('./MockPage')) },
    { path: '/interview/stories', area: 'interview', title: 'הפרויקט כסיפור', crumbs: crumbs('הפרויקט כסיפור'), component: lazyRoute(() => import('./StoriesPage')) },
  ],
  search: [
    {
      id: 'interview-questions',
      group: 'שאלות ראיון',
      order: 40,
      async search(query) {
        try {
          const all = await content.search();
          const q = normalize(query);
          return all
            .filter((r) => r.k === 'question' && (!q || r.n.includes(q)))
            .slice(0, 6)
            .map((r) => ({ id: r.id, title: r.t, subtitle: r.e, to: `/interview/q/${r.id}`, keywords: [r.e] }));
        } catch {
          return [];
        }
      },
    },
  ],
};
export default manifest;
