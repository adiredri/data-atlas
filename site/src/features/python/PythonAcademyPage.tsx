import { loadPythonProblems } from '../arena/content';
import { Academy, type AcademyConfig } from '../sql/SqlAcademyPage';

export const PYTHON_ACADEMY: AcademyConfig = {
  id: 'python',
  title: 'אקדמיית Python',
  intro:
    'שלושה מסלולים: השפה, ספריות הנתונים (pandas, ו-PySpark לצידו) והנדסת תוכנה. כל שיעור רץ בדפדפן על נתוני פרויקט העמלות, ויש תרגילים שנבדקים אוטומטית. PySpark לא רץ בדפדפן, אז לידו תמיד יש את המקבילה ב-pandas ותרגיל על הריפו.',
  academy: 'python',
  loadProblems: loadPythonProblems,
  arenaQuery: '?l=py',
  unit: 'חלק',
  icon: 'code',
};

export default function PythonAcademyPage() {
  return <Academy config={PYTHON_ACADEMY} />;
}
