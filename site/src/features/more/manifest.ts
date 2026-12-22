import { lazyRoute } from '@/app/lazyRoute';
import type { FeatureManifest } from '@/app/features';

/** /more: the last tab of the phone, one page with every area that has no tab of its own (ADR 0038). */
const manifest: FeatureManifest = {
  id: 'more',
  routes: [{ path: '/more', area: null, title: 'עוד', component: lazyRoute(() => import('./MorePage')) }],
};
export default manifest;
