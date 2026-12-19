import { lazyRoute } from '@/app/lazyRoute';
import type { FeatureManifest } from '@/app/features';
import { matchScore } from '@/ui';

// /me (profile and settings as one page) stays registered by the account feature, which re-exports AccountPage from here.
const ENTRIES = [
  { id: 'profile-page', title: 'פרופיל והגדרות', subtitle: 'תמונה, שם, תפקיד, יעדים', to: '/me', keywords: ['פרופיל', 'תמונה', 'שם', 'תפקיד', 'profile', 'avatar'] },
  { id: 'profile-settings', title: 'הגדרות חשבון', subtitle: 'סיסמה, פרטיות, ייצוא נתונים', to: '/me#account', keywords: ['סיסמה', 'פרטיות', 'ייצוא', 'התנתקות', 'settings', 'password'] },
];

const manifest: FeatureManifest = {
  id: 'profile',
  routes: [{ path: '/me/settings', area: 'me', title: 'הגדרות', component: lazyRoute(() => import('./Redirects').then((m) => ({ default: m.ToAccount }))) }],
  search: [
    {
      id: 'profile',
      group: 'הגדרות',
      order: 85,
      search: (q) => ENTRIES.filter((e) => matchScore(q, e.title, e.subtitle, ...e.keywords) > 0).slice(0, 3),
    },
  ],
};
export default manifest;
