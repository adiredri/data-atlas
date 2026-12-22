import type { ReactNode } from 'react';
import { BookOpenText, Boxes, BriefcaseBusiness, CalendarDays, ChartNoAxesColumn, ChevronLeft, CircleHelp, CirclePlus, Database, FileCode2, FileText, FolderTree, GitBranch, Mic, Network, NotebookPen, RefreshCw, Settings, Table2, Users } from 'lucide-react';
import { AppLink, Avatar, PhoneTopRow, SearchButton } from '@/ui';
import { avatarUrl } from '@/platform/profile';
import { openGap } from '@/features/notebook/events';
import { useAuth } from '@/platform/auth/store';

interface Tile {
  to: string;
  label: string;
  icon: ReactNode;
  /** a learning line's colour; other tiles stay plain */
  line?: string;
}

const GROUPS: Array<{ title: string; tiles: Tile[] }> = [
  {
    title: 'לימוד',
    tiles: [
      { to: '/sql', label: 'SQL', icon: <Database />, line: 'text-line-sql' },
      { to: '/python', label: 'Python', icon: <FileCode2 />, line: 'text-line-python' },
      { to: '/git', label: 'Git', icon: <GitBranch />, line: 'text-line-git' },
      { to: '/interview', label: 'ראיונות', icon: <Mic /> },
      { to: '/progress/review', label: 'חזרה יומית', icon: <RefreshCw /> },
      { to: '/guide', label: 'מדריך לאתר', icon: <CircleHelp /> },
    ],
  },
  {
    title: 'הפרויקט והעסק',
    tiles: [
      { to: '/hub', label: 'הפרויקט', icon: <Boxes /> },
      { to: '/project/files', label: 'קבצי הפרויקט', icon: <FolderTree /> },
      { to: '/hub/tables', label: 'טבלאות', icon: <Table2 /> },
      { to: '/org', label: 'ארגון', icon: <Network /> },
      { to: '/org/meetings', label: 'פגישות', icon: <CalendarDays /> },
      { to: '/org/documents', label: 'מסמכים', icon: <FileText /> },
      { to: '/org/english', label: 'אנגלית עסקית', icon: <BriefcaseBusiness /> },
    ],
  },
];

const PERSONAL: Tile[] = [
  { to: '/progress', label: 'ההתקדמות שלי', icon: <ChartNoAxesColumn /> },
  { to: '/friends', label: 'חברים וצ׳אט', icon: <Users /> },
  { to: '/progress/notes', label: 'הערות שלי', icon: <BookOpenText /> },
  { to: '/me/notebook', label: 'המחברת שלי', icon: <NotebookPen /> },
  { to: '/me/settings', label: 'הגדרות ונגישות', icon: <Settings /> },
];

export default function MorePage() {
  const auth = useAuth();
  const name = auth.profile?.display_name || auth.profile?.username;
  const signedIn = auth.status === 'authed';
  return (
    <div className="grid gap-3">
      <h1 className="sr-only">עוד</h1>
      <PhoneTopRow>
        <AppLink to={signedIn ? '/me' : '/login'} className="flex min-h-touch min-w-0 flex-1 items-center gap-3 text-t1 no-underline">
          <Avatar name={name ?? 'אורח'} src={avatarUrl(auth.profile?.avatar_path)} />
          <span className="grid min-w-0">
            <span className="truncate text-md font-semibold">{name ?? 'התחברות או הרשמה'}</span>
            <span className="truncate text-sm text-t2">{signedIn ? 'החשבון וההגדרות' : 'כדי לשמור את ההתקדמות בכל מכשיר'}</span>
          </span>
        </AppLink>
        <SearchButton />
      </PhoneTopRow>
      {GROUPS.map((g) => (
        <section key={g.title} aria-label={g.title} className="grid gap-2">
          <h2 className="m-0 text-sm font-semibold text-t2">{g.title}</h2>
          <ul className="m-0 grid list-none grid-cols-3 gap-2 p-0">
            {g.tiles.map((t) => (
              <li key={t.to}>
                <AppLink to={t.to} className="flex h-20 flex-col items-center justify-center gap-1.5 rounded-lg border border-bd bg-s1 px-1 text-center text-sm font-semibold text-t1 no-underline active:bg-fill">
                  <span aria-hidden="true" className={`[&_svg]:size-6 ${t.line ?? 'text-t1'}`}>
                    {t.icon}
                  </span>
                  {t.label}
                </AppLink>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <section aria-label="אישי" className="grid gap-2">
        <h2 className="m-0 text-sm font-semibold text-t2">אישי</h2>
        <ul className="m-0 list-none rounded-lg border border-bd bg-s1 p-0">
          {PERSONAL.map((t) => (
            <li key={t.to} className="border-t border-bd first:border-t-0">
              <AppLink to={t.to} className="flex min-h-13 items-center gap-3 px-3 text-md font-semibold text-t1 no-underline">
                <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-sm border border-bd text-pri-ink [&_svg]:size-5">
                  {t.icon}
                </span>
                <span className="flex-1">{t.label}</span>
                <ChevronLeft aria-hidden="true" className="size-4.5 text-t3" />
              </AppLink>
            </li>
          ))}
          <li className="border-t border-bd">
            <button type="button" onClick={() => openGap()} className="flex min-h-13 w-full items-center gap-3 border-0 bg-transparent px-3 text-start text-md font-semibold text-t1">
              <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-sm border border-bd text-pri-ink [&_svg]:size-5">
                <CirclePlus />
              </span>
              <span className="flex-1">חסר לי כאן</span>
            </button>
          </li>
        </ul>
      </section>
    </div>
  );
}
