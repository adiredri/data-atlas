import { lazyRoute } from '@/app/lazyRoute';
import type { FeatureManifest } from '@/app/features';

const manifest: FeatureManifest = {
  id: 'home',
  routes: [{ path: '/', area: 'home', title: 'בית', component: lazyRoute(() => import('./HomePage')) }],
};
export default manifest;
