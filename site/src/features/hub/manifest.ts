import { createElement } from 'react';
import { lazyRoute } from '@/app/lazyRoute';
import type { FeatureManifest } from '@/app/features';
import { Boxes } from 'lucide-react';
import { rank } from '@/ui';
import { loadHub } from './data';
import { tableHref } from './lib';

const sub = (title: string) => ({ label: title });
const hubCrumb = { label: 'הפרויקט', to: '/hub' };

const manifest: FeatureManifest = {
  id: 'hub',
  routes: [
    { path: '/hub', area: 'hub', title: 'הפרויקט', component: lazyRoute(() => import('./HubHome')) },
    { path: '/hub/story', area: 'hub', title: 'מסלול של שקל עמלה', crumbs: () => [hubCrumb, sub('הסיפור')], component: lazyRoute(() => import('./StoryPage')) },
    { path: '/hub/architecture', area: 'hub', title: 'ארכיטקטורה', crumbs: () => [hubCrumb, sub('ארכיטקטורה')], component: lazyRoute(() => import('./ArchitecturePage')) },
    { path: '/hub/day', area: 'hub', title: 'יום בחיי הצינור', crumbs: () => [hubCrumb, sub('יום בחיי הצינור')], component: lazyRoute(() => import('./DayPage')) },
    { path: '/hub/tables', area: 'hub', title: 'קטלוג הטבלאות', crumbs: () => [hubCrumb, sub('טבלאות')], component: lazyRoute(() => import('./TablesPage')) },
    {
      path: '/hub/table/:id',
      area: 'hub',
      title: (p) => `טבלה ${p.id ?? ''}`,
      crumbs: (p) => [hubCrumb, { label: 'טבלאות', to: '/hub/tables' }, sub(p.id ?? '')],
      component: lazyRoute(() => import('./TablePage')),
    },
    { path: '/hub/lineage', area: 'hub', title: 'שושלת הנתונים', crumbs: () => [hubCrumb, sub('שושלת')], component: lazyRoute(() => import('./LineagePage')) },
    { path: '/hub/jobs', area: 'hub', title: 'משימות ו־jobs', crumbs: () => [hubCrumb, sub('משימות')], component: lazyRoute(() => import('./JobsPage')) },
    {
      path: '/hub/job/:id',
      area: 'hub',
      title: (p) => `Job ${p.id ?? ''}`,
      crumbs: (p) => [hubCrumb, { label: 'משימות', to: '/hub/jobs' }, sub(p.id ?? '')],
      component: lazyRoute(() => import('./JobPage')),
    },
    { path: '/hub/adrs', area: 'hub', title: 'החלטות ארכיטקטוניות', crumbs: () => [hubCrumb, sub('החלטות')], component: lazyRoute(() => import('./AdrsPage')) },
    { path: '/hub/history', area: 'hub', title: 'היסטוריית הפרויקט', crumbs: () => [hubCrumb, sub('היסטוריה')], component: lazyRoute(() => import('./HistoryPage')) },
  ],
  search: [
    {
      id: 'hub',
      group: 'הפרויקט',
      order: 20,
      search: async (q) => {
        const data = await loadHub();
        const icon = createElement(Boxes);
        const tables = rank(data.tables, q, (t) => [t.name, t.key, t.summary]).map((t) => ({
          id: `table-${t.id}`,
          title: t.key,
          subtitle: t.summary,
          to: tableHref(t.id),
          keywords: t.columns.map((c) => c.name),
          icon,
        }));
        const jobs = rank(data.jobs, q, (j) => [j.name, j.summary, j.description]).map((j) => ({
          id: `job-${j.id}`,
          title: j.name,
          subtitle: j.summary ?? j.description,
          to: `/hub/job/${j.id}`,
          icon,
        }));
        const adrs = rank(data.adrs, q, (a) => [a.id, a.title, a.title_en, a.summary]).map((a) => ({
          id: `adr-${a.key}`,
          title: `${a.id} · ${a.title}`,
          subtitle: a.summary,
          to: `/hub/adrs#adr-${a.key}`,
          icon,
        }));
        return [...tables, ...jobs, ...adrs].slice(0, 8);
      },
    },
  ],
};
export default manifest;
