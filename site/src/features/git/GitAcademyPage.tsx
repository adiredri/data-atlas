import { loadGitProblems } from '../arena/content';
import { Academy, type AcademyConfig } from '../sql/SqlAcademyPage';

/** The Git and GitHub academy is module m50 of the content. */
export const GIT_MODULE = /^m50$/;

export const GIT_ACADEMY: AcademyConfig = {
  id: 'git',
  title: 'אקדמיית Git',
  intro: 'ענפים, מיזוגים ועבודה בצוות. כל שיעור רץ בסימולטור Git בדפדפן, ויש תרגילים שנבדקים אוטומטית.',
  modules: GIT_MODULE,
  loadProblems: loadGitProblems,
  arenaQuery: '?l=git',
  unit: 'חלק',
  icon: 'code',
};

export default function GitAcademyPage() {
  return <Academy config={GIT_ACADEMY} />;
}
