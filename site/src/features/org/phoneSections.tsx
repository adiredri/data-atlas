import { BriefcaseBusiness, CalendarDays, FileText, Network, NotebookPen, Route, Users } from 'lucide-react';
import type { PhoneSection } from '@/ui';

const PARTS = [
  { to: '/org', label: 'תרשים הארגון', hint: 'המחלקות והאנשים', icon: <Network /> },
  { to: '/org/journey', label: 'מסע של בקשה', hint: 'מהרעיון ועד הדוח', icon: <Route /> },
  { to: '/org/meetings', label: 'פגישות', hint: 'מי משתתף ומה מחליטים', icon: <CalendarDays />, also: '/org/meeting/' },
  { to: '/org/roles', label: 'תפקידים', hint: 'מה עושה כל תפקיד', icon: <Users />, also: '/org/role/' },
  { to: '/org/documents', label: 'מסמכים', hint: 'מה כותבים ומתי', icon: <FileText />, also: '/org/document/' },
  { to: '/org/templates', label: 'תבניות', hint: 'להורדה ולמילוי', icon: <NotebookPen /> },
  { to: '/org/english', label: 'אנגלית עסקית', hint: 'מבחן, הגייה ותרגול', icon: <BriefcaseBusiness /> },
];

/** The pages of the org world for the title of the phone bar. */
export function orgSections(pathname: string): Array<PhoneSection & { current: boolean }> {
  return PARTS.map(({ also, ...p }) => ({ ...p, current: pathname === p.to || (also !== undefined && pathname.startsWith(also)) }));
}
