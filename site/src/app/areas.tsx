import type { ReactNode } from 'react';
import { BookOpen, Boxes, CircleHelp, LayoutGrid, ChartNoAxesColumn, Database, FileCode2, FolderTree, GitBranch, House, Map as MapIcon, Mic, Network, Sparkles, Target, UserRound, Users } from 'lucide-react';
import type { Domain, NavItem } from '@/ui';
import type { Tone } from '@/ui/shell/Nav';

/** The areas of the site. The sidebar shows them in four groups (SQL, Python and Git nest under the path, the project files under the project), 5 in the phone tab bar. */
export interface Area {
  id: string;
  /** the site path of the area's landing page */
  path: string;
  label: string;
  icon: ReactNode;
  blurb: string;
  domain: Domain;
  /** the colour of the area's icon tile */
  tone: Tone;
  sidebar: boolean;
  /** the sidebar heading; areas without one sit at the top */
  group?: 'מסלול' | 'הפרויקט והעסק' | 'ספרייה' | 'אישי';
  /** round 7 (G5): nests under this area in the sidebar (SQL, Python, Git under the path) */
  parent?: string;
  /** a different, shorter label in the phone tab bar */
  tab?: { label: string; order: number };
}

export const AREAS: Area[] = [
  { id: 'home', tone: 'blue', path: '/', label: 'בית', icon: <House />, blurb: 'ממשיכים מאיפה שעצרת', domain: 'foundations', sidebar: true, tab: { label: 'בית', order: 1 } },
  { id: 'guide', tone: 'teal', path: '/guide', label: 'מדריך לאתר', icon: <CircleHelp />, blurb: 'מה יש בכל אזור ומאיפה מתחילים', domain: 'foundations', sidebar: true },
  { id: 'path', tone: 'blue', group: 'מסלול', path: '/path', label: 'מסלול', icon: <MapIcon />, blurb: 'יותר מ-35 מודולים, מ-BI אל הנדסת נתונים ועד ארכיטקטורה', domain: 'foundations', sidebar: true, tab: { label: 'מסלול', order: 2 } },
  { id: 'sql', parent: 'path', tone: 'orange', group: 'מסלול', path: '/sql', label: 'SQL', icon: <Database />, blurb: 'שש רמות, מ-SELECT ועד חלונות ו-MERGE', domain: 'serving', sidebar: true },
  { id: 'python', parent: 'path', tone: 'green', group: 'מסלול', path: '/python', label: 'Python', icon: <FileCode2 />, blurb: 'שפה, ספריות נתונים ותרגול הנדסי', domain: 'processing', sidebar: true },
  { id: 'git', parent: 'path', tone: 'purple', group: 'מסלול', path: '/git', label: 'Git', icon: <GitBranch />, blurb: 'ענפים, מיזוגים ועבודה בצוות, עם סימולטור בדפדפן', domain: 'ingestion', sidebar: true },
  { id: 'arena', tone: 'red', group: 'מסלול', path: '/arena', label: 'זירה', icon: <Target />, blurb: 'מאות בעיות עם הרצה בדפדפן', domain: 'ingestion', sidebar: true, tab: { label: 'זירה', order: 3 } },
  { id: 'interview', tone: 'pink', group: 'מסלול', path: '/interview', label: 'ראיונות', icon: <Mic />, blurb: 'שאלות, תשובות לדוגמה וראיון מדומה', domain: 'generation', sidebar: true },
  { id: 'hub', tone: 'teal', group: 'הפרויקט והעסק', path: '/hub', label: 'הפרויקט', icon: <Boxes />, blurb: 'הטבלאות, המשימות וההחלטות של פרויקט העמלות', domain: 'storage', sidebar: true },
  { id: 'files', parent: 'hub', tone: 'teal', group: 'הפרויקט והעסק', path: '/project/files', label: 'קבצי הפרויקט', icon: <FolderTree />, blurb: 'כל תיקייה וקובץ בפרויקט, עם הקוד וההסבר', domain: 'storage', sidebar: true },
  { id: 'org', tone: 'indigo', group: 'הפרויקט והעסק', path: '/org', label: 'ארגון ועסקים', icon: <Network />, blurb: 'מי עושה מה בחברה, פגישות, מסמכים ואנגלית עסקית', domain: 'cross', sidebar: true },
  { id: 'library', tone: 'orange', group: 'ספרייה', path: '/library', label: 'מילון וספרייה', icon: <BookOpen />, blurb: 'יותר מ-1,000 מונחים וכלים, בעברית ובאנגלית', domain: 'cross', sidebar: true, tab: { label: 'מילון', order: 4 } },
  { id: 'progress', tone: 'blue', group: 'אישי', path: '/progress', label: 'ההתקדמות שלי', icon: <ChartNoAxesColumn />, blurb: 'קריאוּת הפרויקט, שליטה במיומנויות ומוכנות לתפקיד', domain: 'serving', sidebar: true, tab: { label: 'חשבון', order: 5 } },
  { id: 'friends', tone: 'green', group: 'אישי', path: '/friends', label: 'חברים', icon: <Users />, blurb: 'חברים, צ׳אט, אתגרים ודירוג שבועי', domain: 'cross', sidebar: true },
  { id: 'tutor', tone: 'indigo', path: '/tutor', label: 'המורה', icon: <Sparkles />, blurb: 'Claude שמסביר ומרמז, בלי לתת את הפתרון', domain: 'cross', sidebar: false },
];

export const AREA_BY_ID = new Map(AREAS.map((a) => [a.id, a]));
export const AREA_BY_PATH = new Map(AREAS.map((a) => [a.path, a]));

export const SIDEBAR_ITEMS: NavItem[] = AREAS.filter((a) => a.sidebar).map((a) => ({ id: a.id, label: a.label, icon: a.icon, to: a.path, group: a.group, tone: a.tone, parent: a.parent }));

/**
 * The phone tab bar. The last tab, "אני", opens the account page (/me), which the accounts workstream builds;
 * "progress" stays a sidebar-less area reachable from there and from the home page.
 */
export const TAB_ITEMS: NavItem[] = [
  ...AREAS.filter((a) => a.tab && a.id !== 'progress')
    .sort((a, b) => (a.tab?.order ?? 0) - (b.tab?.order ?? 0))
    .map((a) => ({ id: a.id, label: a.tab?.label ?? a.label, icon: a.icon, to: a.path })),
  { id: 'me', label: 'חשבון', icon: <UserRound />, to: '/me' },
];

/**
 * The tab bar of a real phone (ADR 0038): the last tab opens /more, one page with every area that has no tab of its own, and the
 * account. An iPad keeps TAB_ITEMS.
 */
export const PHONE_TAB_ITEMS: NavItem[] = [...TAB_ITEMS.slice(0, -1), { id: 'more', label: 'עוד', icon: <LayoutGrid />, to: '/more' }];

/** The phone tab an area belongs to: the academies sit under the path, everything without a tab under "more". */
export function phoneTabOf(area: string | null | undefined): string {
  if (area === 'sql' || area === 'python' || area === 'git') return 'path';
  return PHONE_TAB_ITEMS.some((t) => t.id === area) ? (area as string) : 'more';
}

/** Pages reserved for the accounts workstream. Until it ships them, they show an "under construction" page. */
export const RESERVED_PAGES: Record<string, { label: string; area: string; blurb: string }> = {
  '/login': { label: 'התחברות', area: 'me', blurb: 'כניסה עם שם משתמש וסיסמה.' },
  '/signup': { label: 'הרשמה', area: 'me', blurb: 'פתיחת חשבון עם שם משתמש וסיסמה.' },
  '/me': { label: 'אני', area: 'me', blurb: 'הפרופיל, ההתקדמות והחברים שלך.' },
};
