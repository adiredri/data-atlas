import { lazyRoute } from '@/app/lazyRoute';
import type { FeatureManifest } from '@/app/features';
import AccountMenu from './AccountMenu';
import SidebarProfile from './SidebarProfile';
import NotificationsBell from './NotificationsBell';
import { initAuth } from '@/platform/auth/store';

// The shell imports every manifest eagerly, so this is the one place that starts the session and the progress sync.
initAuth();

const manifest: FeatureManifest = {
  id: 'account',
  routes: [
    { path: '/welcome', area: null, title: 'The Atlas Data', component: lazyRoute(() => import('./WelcomePage')) },
    { path: '/login', area: 'me', title: 'התחברות', component: lazyRoute(() => import('./LoginPage')) },
    { path: '/signup', area: 'me', title: 'הרשמה', component: lazyRoute(() => import('./SignupPage')) },
    { path: '/recover', area: 'me', title: 'שחזור סיסמה', component: lazyRoute(() => import('./RecoverPage')) },
    { path: '/me', area: 'me', title: 'פרופיל והגדרות', component: lazyRoute(() => import('./MePage')) },
  ],
  slots: {
    accountMenu: AccountMenu,
    notifications: NotificationsBell,
    sidebarProfile: SidebarProfile,
  },
};
export default manifest;
