import { lazyRoute } from '@/app/lazyRoute';
import type { FeatureManifest } from '@/app/features';
import ChallengeTracker from './ChallengeTracker';

/*
  Friends, comparison, challenges, discussion and chat (WS-N). Everything here is optional: an account is a personal memory first,
  and friends only add to it. Who sees what is decided by the database (RLS, backend/SCHEMA.md), never by these screens.

    /friends                    friends, requests, search by username
    /friends/feed               friends' milestones and kudos
    /friends/board              the weekly board (points), friends only
    /friends/compare[/:user]    "ראש בראש": two profiles side by side
    /friends/challenges[/:id]   send a problem, a live race, the weekly challenge
    /friends/chat[/:user]       one-to-one chat in real time
    /friends/goals              shared goals

  The discussion under a lesson or a problem is `Discussion.tsx`, mounted by those two pages. `ChallengeTracker` is the overlay that
  listens to answer checks in the arena (`atlas:submit`) and records them on an open challenge.
*/
const crumbs = (label?: string) => () => [{ label: 'חברים', to: '/friends' }, ...(label ? [{ label }] : [])];

const manifest: FeatureManifest = {
  id: 'social',
  overlay: ChallengeTracker,
  routes: [
    { path: '/friends', area: 'friends', title: 'חברים', component: lazyRoute(() => import('./FriendsPage')) },
    { path: '/friends/feed', area: 'friends', title: 'פיד וכל הכבוד', crumbs: crumbs('פיד'), component: lazyRoute(() => import('./FeedPage')) },
    { path: '/friends/board', area: 'friends', title: 'דירוג שבועי', crumbs: crumbs('דירוג שבועי'), component: lazyRoute(() => import('./BoardPage')) },
    { path: '/friends/compare', area: 'friends', title: 'ראש בראש', crumbs: crumbs('ראש בראש'), component: lazyRoute(() => import('./ComparePage')) },
    { path: '/friends/compare/:username', area: 'friends', title: 'ראש בראש', crumbs: () => [{ label: 'חברים', to: '/friends' }, { label: 'ראש בראש', to: '/friends/compare' }], component: lazyRoute(() => import('./ComparePage')) },
    { path: '/friends/challenges', area: 'friends', title: 'אתגרים', crumbs: crumbs('אתגרים'), component: lazyRoute(() => import('./ChallengesPage')) },
    { path: '/friends/challenges/:id', area: 'friends', title: 'אתגר', crumbs: () => [{ label: 'חברים', to: '/friends' }, { label: 'אתגרים', to: '/friends/challenges' }], component: lazyRoute(() => import('./ChallengePage')) },
    { path: '/friends/chat', area: 'friends', title: 'צ׳אט', crumbs: crumbs('צ׳אט'), component: lazyRoute(() => import('./ChatPage')) },
    { path: '/friends/chat/:username', area: 'friends', title: 'צ׳אט', crumbs: () => [{ label: 'חברים', to: '/friends' }, { label: 'צ׳אט', to: '/friends/chat' }], component: lazyRoute(() => import('./ChatPage')) },
    { path: '/friends/goals', area: 'friends', title: 'יעדים משותפים', crumbs: crumbs('יעדים משותפים'), component: lazyRoute(() => import('./GoalsPage')) },
  ],
};
export default manifest;
