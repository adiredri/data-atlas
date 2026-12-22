import { lazyRoute } from '@/app/lazyRoute';
import type { FeatureManifest } from '@/app/features';

/*
  "A few minutes": a short round of 5, 10 or 20 minutes from what the device already has. On a phone it opens from the home
  page; it has no entry point on a desktop.
*/
const manifest: FeatureManifest = {
  id: 'quick',
  routes: [
    { path: '/quick', area: null, title: 'כמה דקות', component: lazyRoute(() => import('./QuickPage')) },
    { path: '/quick/play', area: null, title: 'שאלה מהירה', component: lazyRoute(() => import('./PlayPage')) },
  ],
};
export default manifest;
