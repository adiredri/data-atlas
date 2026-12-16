import { lazy } from 'react';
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
    { path: '/welcome', area: null, title: 'The Atlas Data', component: lazy(() => import('./WelcomePage')) },
    { path: '/login', area: 'me', title: 'התחברות', component: lazy(() => import('./LoginPage')) },
    { path: '/signup', area: 'me', title: 'הרשמה', component: lazy(() => import('./SignupPage')) },
    { path: '/recover', area: 'me', title: 'שחזור סיסמה', component: lazy(() => import('./RecoverPage')) },
    { path: '/me', area: 'me', title: 'אני', component: lazy(() => import('./MePage')) },
  ],
  slots: {
    accountMenu: AccountMenu,
    notifications: NotificationsBell,
    sidebarProfile: SidebarProfile,
  },
};
export default manifest;
