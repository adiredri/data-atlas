import { lazyRoute } from '@/app/lazyRoute';
import type { FeatureManifest } from '@/app/features';
import { installProgressBridge, startStudyTimer } from './lib/bridge';
import { startResumeSync } from './lib/resume';
import { startResetSync } from './lib/reset';

/*
  Progress, spaced repetition, weak spots and "continue where I left off".
    /progress            the three meters, role readiness, streak, weak spots, achievements
    /progress/review     Leitner review session
    /progress/weak       the top weak spots and a 10-question practice set
    /progress/journal    wrong answers and failed attempts
    /progress/notes      bookmarks and private notes

  The shell imports every manifest eagerly, so this is also where the three background parts start: the bridge that turns
  lesson activity into progress events, the study timer, and the sync of lesson and problem positions with the account.
*/
installProgressBridge();
startStudyTimer();
startResumeSync();
startResetSync();

const crumbs = (label?: string) => () => [{ label: 'ההתקדמות שלי', to: '/progress' }, ...(label ? [{ label }] : [])];

const manifest: FeatureManifest = {
  id: 'progress',
  routes: [
    { path: '/progress', area: 'progress', title: 'ההתקדמות שלי', component: lazyRoute(() => import('./ProgressPage')) },
    { path: '/progress/review', area: 'progress', title: 'חזרה יומית', crumbs: crumbs('חזרה יומית'), component: lazyRoute(() => import('./ReviewPage')) },
    { path: '/progress/weak', area: 'progress', title: 'נקודות חולשה', crumbs: crumbs('נקודות חולשה'), component: lazyRoute(() => import('./WeakPage')) },
    { path: '/progress/journal', area: 'progress', title: 'יומן למידה', crumbs: crumbs('יומן למידה'), component: lazyRoute(() => import('./JournalPage')) },
    { path: '/progress/notes', area: 'progress', title: 'הערות שלי', crumbs: crumbs('הערות שלי'), component: lazyRoute(() => import('./NotesPage')) },
  ],
};
export default manifest;
