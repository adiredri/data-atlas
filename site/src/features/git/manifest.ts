import { lazyRoute } from '@/app/lazyRoute';
import type { FeatureManifest } from '@/app/features';

const manifest: FeatureManifest = {
  id: 'git',
  routes: [{ path: '/git', area: 'git', title: 'אקדמיית Git', component: lazyRoute(() => import('./GitAcademyPage')) }],
};
export default manifest;
