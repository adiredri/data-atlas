import { lazyRoute } from '@/app/lazyRoute';
import type { FeatureManifest } from '@/app/features';

const manifest: FeatureManifest = {
  id: 'python',
  routes: [{ path: '/python', area: 'python', title: 'אקדמיית Python', component: lazyRoute(() => import('./PythonAcademyPage')) }],
};
export default manifest;
