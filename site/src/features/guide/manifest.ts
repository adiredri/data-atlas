import { lazy } from 'react';
import type { FeatureManifest } from '@/app/features';

const manifest: FeatureManifest = {
  id: 'guide',
  routes: [{ path: '/guide', area: 'guide', title: 'מדריך לאתר', component: lazy(() => import('./GuidePage')) }],
};
export default manifest;
