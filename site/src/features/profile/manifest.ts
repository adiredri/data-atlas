import { lazyRoute } from '@/app/lazyRoute';
import type { FeatureManifest } from '@/app/features';
import { matchScore } from '@/ui';

// /me (the profile page) stays registered by the account feature, which re-exports ProfilePage from here.
const ENTRIES = [
  { id: 'profile-page', title: 'הפרופיל שלי', subtitle: 'תמונה, שם, תפקיד, יעדים', to: '/me', keywords: ['פרופיל', 'תמונה', 'שם', 'תפקיד', 'profile', 'avatar'] },
  { id: 'profile-settings', title: 'הגדרות', subtitle: 'סיסמה, פרטיות, ייצוא נתונים', to: '/me/settings', keywords: ['סיסמה', 'פרטיות', 'ייצוא', 'התנתקות', 'settings', 'password'] },
];

const manifest: FeatureManifest = {
  id: 'profile',
  routes: [{ path: '/me/settings', area: 'me', title: 'הגדרות', component: lazyRoute(() => import('./SettingsPage')) }],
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
