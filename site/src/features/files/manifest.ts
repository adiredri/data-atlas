import { createElement } from 'react';
import { FolderTree } from 'lucide-react';
import { lazyRoute } from '@/app/lazyRoute';
import type { FeatureManifest } from '@/app/features';
import { rank } from '@/ui';
import { loadProject } from './data';
import { fileHref } from './href';

/**
 * The project file explorer: every folder and file of the platform repository, with its code and its explanation.
 *  /project/files?p=<path>              one file or folder
 *  /project/files?trail=<id>&step=<n>   a walk through several files
 */
const manifest: FeatureManifest = {
  id: 'files',
  routes: [
    {
      path: '/project/files',
      area: 'files',
      title: 'קבצי הפרויקט',
      crumbs: () => [{ label: 'הפרויקט', to: '/hub' }, { label: 'קבצי הפרויקט' }],
      // three panes need the room: below this width the site sidebar starts as a rail here
      railBelow: 1600,
      component: lazyRoute(() => import('./FilesPage')),
      warm: () => loadProject().then(() => undefined),
    },
  ],
  search: [
    {
      id: 'files',
      group: 'קבצי הפרויקט',
      order: 25,
      async search(query) {
        if (!query.trim()) return [];
        try {
          const { byPath } = await loadProject();
          return rank([...byPath.values()].filter((e) => e.id), query, (e) => [e.id, e.summary ?? ''])
            .slice(0, 6)
            .map((e) => ({ id: `file-${e.id}`, title: e.id, subtitle: e.summary ?? (e.dir ? 'תיקייה' : 'קובץ'), to: fileHref(e.id), icon: createElement(FolderTree) }));
        } catch {
          return [];
        }
      },
    },
  ],
};
export default manifest;
