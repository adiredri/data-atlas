import { lazyRoute } from '@/app/lazyRoute';
import type { FeatureManifest } from '@/app/features';
import { matchScore } from '@/ui';

// /me (the profile page) is registered by the account feature; /me/settings (the forms, the account and the appearance) is here.
const ENTRIES = [
  { id: 'profile-page', title: 'פרופיל', subtitle: 'תמונה, שם, תפקיד, הישגים', to: '/me', keywords: ['פרופיל', 'תמונה', 'שם', 'תפקיד', 'profile', 'avatar'] },
  { id: 'profile-settings', title: 'הגדרות חשבון', subtitle: 'סיסמה, פרטיות, ייצוא נתונים', to: '/me/settings#account', keywords: ['סיסמה', 'פרטיות', 'ייצוא', 'התנתקות', 'settings', 'password'] },
];

const manifest: FeatureManifest = {
  id: 'profile',
  routes: [{ path: '/me/settings', area: 'me', title: 'הגדרות', component: lazyRoute(() => import('./AccountPage')) }],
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
