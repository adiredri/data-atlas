import { lazyRoute } from '@/app/lazyRoute';
import type { FeatureManifest } from '@/app/features';

// the Git academy gets its own page in round 4 (W2); until then the sidebar entry opens the Git module
const manifest: FeatureManifest = {
  id: 'git',
  routes: [{ path: '/git', area: 'git', title: 'Git', component: lazyRoute(() => import('./GitEntry')) }],
};
export default manifest;
