import type { ReactNode } from 'react';
import { useLocation } from 'react-router';
import { Flag, Goal, MessageCircle, Newspaper, Swords, Trophy, UserRound, Users } from 'lucide-react';
import { AppLink, Button, EmptyState, IsoNode, Page, PhoneNavBar, SkeletonBlock, cn, useDevice } from '@/ui';
import { InnerSideMenu, type SideItem } from '@/ui/InnerSideMenu';
import { WindowPane } from '@/ui/Panel';
import { useAuth } from '@/platform/auth/store';
import { AreaPage, Panel, Section, type NavLinkDef } from '@/features/progress/Frame';
import type { Person } from './types';
import { displayName } from './lib/friends';

export { Section };

export { Panel };

export const SOCIAL_NAV: NavLinkDef[] = [
  { to: '/friends', label: 'חברים' },
  { to: '/friends/feed', label: 'פיד וכל הכבוד' },
  { to: '/friends/board', label: 'דירוג שבועי' },
  { to: '/friends/compare', label: 'ראש בראש' },
  { to: '/friends/challenges', label: 'אתגרים' },
  { to: '/friends/chat', label: 'צ׳אט' },
  { to: '/friends/goals', label: 'יעדים משותפים' },
];

const SOCIAL_ICONS = [<Users key="f" />, <Newspaper key="n" />, <Trophy key="t" />, <Swords key="s" />, <Flag key="c" />, <MessageCircle key="m" />, <Goal key="g" />];

/**
 * The shared frame of the social pages. From 1024px (round 4, W7) it is one window: the second menu holds the places
 * (friends, feed, board, head to head, challenges, chat, goals) and, for friends and chat, the list below them; the content
 * container holds the page. The title lives in the top bar. A phone keeps the title, the row of links and the stacked page.
 */
export function SocialPage({
  title,
  lead,
  children,
  needsAccount = true,
  back,
  narrow = false,
  side,
  sideFilters,
  sideWidth = '20rem',
  bare = false,
}: {
  title: string;
  lead?: string;
  children: ReactNode;
  needsAccount?: boolean;
  /** detail screens: where the phone back button goes */
  back?: string;
  narrow?: boolean;
  /** a list under the places in the side menu (friends, conversations) */
  side?: ReactNode;
  sideFilters?: ReactNode;
  sideWidth?: string;
  /** the content brings its own cards */
  bare?: boolean;
}) {
  const auth = useAuth();
  const device = useDevice();
  const { pathname } = useLocation();
  const gate =
    needsAccount && auth.status === 'loading' ? (
      <SkeletonBlock lines={4} />
    ) : needsAccount && auth.status === 'anon' ? (
      <EmptyState
        icon={<UserRound />}
        title="צריך חשבון כדי ללמוד עם חברים"
        hint="חברים הם אופציה: האתר עובד מצוין גם לבד. אם תרצו להשוות קצב, לשלוח אתגרים ולדבר על שיעור, התחברו או פתחו חשבון: שם משתמש וסיסמה וזהו."
        action={
          <div className="flex flex-wrap justify-center gap-2">
            <AppLink to="/login" className="no-underline">
              <Button tabIndex={-1}>התחברות</Button>
            </AppLink>
            <AppLink to="/signup" className="no-underline">
              <Button variant="secondary" tabIndex={-1}>
                הרשמה
              </Button>
            </AppLink>
          </div>
        }
      />
    ) : (
      children
    );
  if (device === 'phone')
    return (
      <AreaPage title={title} {...(lead ? { lead } : {})} nav={SOCIAL_NAV} navLabel="חברים ולמידה משותפת" narrow={narrow} phoneBar={<PhoneNavBar title={title} to={back ?? '/me'} heading {...(back ? {} : { backLabel: 'חזרה לחשבון' })} />}>
        {gate}
      </AreaPage>
    );
  const here = (to: string, i: number) => (i === 0 ? pathname === to : pathname === to || pathname.startsWith(`${to}/`));
  const items: SideItem[] = SOCIAL_NAV.map((n, i) => ({ id: n.to, label: n.label, icon: SOCIAL_ICONS[i], to: n.to }));
  const activeId = SOCIAL_NAV.find((n, i) => here(n.to, i) && (i > 0 || pathname === n.to))?.to ?? SOCIAL_NAV.slice(1).find((n) => here(n.to, 1))?.to ?? '/friends';
  return (
    <Page kind="split" className="pb-6 lg:pb-0">
      <h1 className="sr-only">{title}</h1>
      <WindowPane
        bare={bare}
        contentLabel={title}
        contentClassName={bare ? 'p-1 [scrollbar-gutter:stable]' : undefined}
        menu={
          <InnerSideMenu id="social" label="חברים" width={sideWidth} items={items} activeId={activeId} {...(sideFilters ? { filters: sideFilters } : {})}>
            {side}
          </InnerSideMenu>
        }
      >
        {gate}
      </WindowPane>
    </Page>
  );
}

const TONES = ['bg-pri-s text-pri-ink', 'bg-ok-s text-ok-ink', 'bg-warn-s text-warn', 'bg-bad-s text-bad-ink'] as const;
const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

/** A round initial. Decorative: the name always sits next to it. */
export function Avatar({ person, size = 'md', presence }: { person: Pick<Person, 'id' | 'display_name' | 'username'> | undefined; size?: 'sm' | 'md' | 'lg' | 'xl'; /** a small dot on the picture; omitted when the backend gives no presence */ presence?: 'online' | 'offline' }) {
  const name = displayName(person);
  const letter = [...name.trim()][0]?.toUpperCase() ?? '?';
  return (
    <span aria-hidden="true" className="relative inline-grid shrink-0">
    <span
      className={cn(
        'inline-grid shrink-0 place-items-center rounded-full font-bold',
        size === 'sm' ? 'size-7 text-xs' : size === 'xl' ? 'size-16 text-2xl' : size === 'lg' ? 'size-12 text-lg' : 'size-9 text-sm',
        TONES[hash(person?.id ?? name) % TONES.length],
      )}
    >
      {letter}
    </span>
    {presence && <span className={cn('absolute bottom-0 end-0 size-3 rounded-full ring-2 ring-s1', presence === 'online' ? 'bg-sys-green' : 'bg-t3')} />}
    </span>
  );
}

/** Avatar, display name and @username on one line. */
export function PersonLine({ person, trailing, presence, percent, avatarSize = 'md' }: { person: Person | undefined; avatarSize?: 'sm' | 'md' | 'lg'; trailing?: ReactNode; presence?: 'online' | 'offline'; percent?: number }) {
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      <Avatar person={person} size={avatarSize} {...(presence ? { presence } : {})} />
      <span className="grid min-w-0">
        <b className="truncate text-base text-t1">
          <IsoNode>{displayName(person)}</IsoNode>
        </b>
        {person && (
          <span dir="ltr" className="truncate text-start text-xs text-t2">
            @{person.username}
          </span>
        )}
        {percent !== undefined && <span className="text-xs text-t2">{percent}% מהמסלול{presence === 'online' ? ' · פעיל עכשיו' : ''}</span>}
      </span>
      {trailing}
    </span>
  );
}
