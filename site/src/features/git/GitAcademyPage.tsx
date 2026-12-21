import { loadGitProblems } from '../arena/content';
import { Academy, type AcademyConfig } from '../sql/SqlAcademyPage';

export const GIT_ACADEMY: AcademyConfig = {
  id: 'git',
  title: 'אקדמיית Git',
  intro: 'ענפים, מיזוגים, עבודה בצוות ו-GitHub כפלטפורמה. כל שיעור רץ בסימולטור Git בדפדפן, ויש תרגילים שנבדקים אוטומטית.',
  academy: 'git',
  loadProblems: loadGitProblems,
  arenaQuery: '?l=git',
  unit: 'חלק',
  icon: 'code',
};

export default function GitAcademyPage() {
  return <Academy config={GIT_ACADEMY} />;
}
