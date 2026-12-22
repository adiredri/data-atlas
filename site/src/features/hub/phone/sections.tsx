import { BookOpen, Boxes, Clock, Database, FolderTree, History, Layers, ListChecks, Play, Route } from 'lucide-react';
import type { PhoneSection } from '@/ui';
import type { HubData } from '../types';

/** The nine pages of the project, as the title of a phone page lists them. */
export function hubSections(pathname: string, d: HubData | undefined): PhoneSection[] {
  const under = (...p: string[]) => p.some((x) => pathname === x || pathname.startsWith(`${x}/`));
  return [
    { to: '/hub', label: 'סקירה', hint: 'הצינור בקצרה ומאיפה להתחיל', icon: <Boxes />, current: pathname === '/hub' },
    { to: '/hub/story', label: 'הסיפור', hint: 'הבעיה העסקית ומה נבנה', icon: <BookOpen />, current: under('/hub/story') },
    { to: '/hub/tables', label: 'טבלאות', hint: d ? `${d.tables.length} טבלאות, עמודות ודוגמאות` : 'עמודות ודוגמאות', icon: <Database />, current: under('/hub/tables', '/hub/table') },
    { to: '/project/files', label: 'קבצי הפרויקט', hint: 'כל תיקייה וקובץ, עם הקוד וההסבר', icon: <FolderTree />, current: false },
    { to: '/hub/lineage', label: 'שושלת נתונים', hint: 'מאיפה כל טבלה מגיעה', icon: <Route />, current: under('/hub/lineage') },
    { to: '/hub/jobs', label: 'משימות מתוזמנות', hint: 'מה רץ, מתי ומה תלוי במה', icon: <Clock />, current: under('/hub/jobs', '/hub/job') },
    { to: '/hub/adrs', label: 'החלטות (ADR)', hint: 'למה בחרנו כך', icon: <ListChecks />, current: under('/hub/adrs') },
    { to: '/hub/architecture', label: 'ארכיטקטורה', hint: 'השכבות והכלים', icon: <Layers />, current: under('/hub/architecture') },
    { to: '/hub/day', label: 'יום בחיי הצינור', hint: 'שעה אחרי שעה', icon: <Play />, current: under('/hub/day') },
    { to: '/hub/history', label: 'היסטוריה', hint: 'מה השתנה בכל שלב', icon: <History />, current: under('/hub/history') },
  ];
}
