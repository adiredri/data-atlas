import { lazyRoute } from '@/app/lazyRoute';
import type { FeatureManifest } from '@/app/features';

const manifest: FeatureManifest = {
  id: 'guide',
  routes: [{ path: '/guide', area: 'guide', title: 'מדריך לאתר', component: lazyRoute(() => import('./GuidePage')) }],
};
export default manifest;
