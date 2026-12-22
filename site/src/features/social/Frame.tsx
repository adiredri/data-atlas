import { useState, type ReactNode } from 'react';
import { useLocation } from 'react-router';
import { Flag, Goal, MessageCircle, Newspaper, Swords, Trophy, UserRound, Users } from 'lucide-react';
import { AppLink, Button, EmptyState, IsoNode, Ltr, Page, PhoneNavBar, SkeletonBlock, cn, useDevice, usePhone, type NavTone as Tone } from '@/ui';
import { InnerSideMenu, type SideItem } from '@/ui/InnerSideMenu';
import { RailPane } from '@/ui/ListRail';
import { useAuth } from '@/platform/auth/store';
import { loadChallenges, loadDirectSummaries } from './api';
import { useQuery, useRealtime } from './hooks';
import { AreaPage, Panel, Section, type NavLinkDef } from '@/features/progress/Frame';
import type { Person } from './types';
import { displayName } from './lib/friends';

export { Section };

export { Panel };

export const SOCIAL_NAV: NavLinkDef[] = [
  { to: '/friends', label: 'חברים' },
  { to: '/friends/chat', label: 'צ׳אט' },
  { to: '/friends/feed', label: 'פיד' },
  { to: '/friends/board', label: 'לוח מובילים' },
  { to: '/friends/compare', label: 'השוואה' },
  { to: '/friends/goals', label: 'יעדים' },
  { to: '/friends/challenges', label: 'אתגרים' },
];

const SOCIAL_ICONS = [<Users key="f" />, <MessageCircle key="m" />, <Newspaper key="n" />, <Trophy key="t" />, <Swords key="s" />, <Goal key="g" />, <Flag key="c" />];
const SOCIAL_TONES: Tone[] = ['green', 'blue', 'indigo', 'yellow', 'purple', 'teal', 'red'];

const SOCIAL_HINTS = ['הוספה, פרופיל ופעילים עכשיו', 'השיחות שלי', 'מה חברים עשו', 'השבוע, החודש ותמיד', 'אתם מול חבר', 'יעד שבועי משותף', 'אתגר לחבר או מרוץ'];
const socialSections = (pathname: string) =>
  SOCIAL_NAV.map((n, i) => ({ ...n, hint: SOCIAL_HINTS[i], icon: SOCIAL_ICONS[i], current: i === 0 ? pathname === n.to : pathname === n.to || pathname.startsWith(`${n.to}/`) }));

/**
 * Counts for the area menu (round 9, mockup): unread chat messages on "צ׳אט" and challenges waiting for my answer on "אתגרים".
 * They are read again when the page changes and when a message or an entry arrives, and stay silent (no badge) while loading.
 */
function useMenuBadges(enabled: boolean, pathname: string): { chat: number; challenges: number } {
  const auth = useAuth();
  const me = enabled && auth.status === 'authed' ? auth.userId : null;
  const [tick, setTick] = useState(0);
  useRealtime('messages', () => setTick((n) => n + 1), undefined, Boolean(me));
  useRealtime('challenge_entries', () => setTick((n) => n + 1), undefined, Boolean(me));
  const directs = useQuery(`menu-directs:${me ?? ''}`, () => (me ? loadDirectSummaries(me) : Promise.resolve([])), tick + pathname.length);
  const challenges = useQuery(`menu-challenges:${me ?? ''}`, () => (me ? loadChallenges() : Promise.resolve({ challenges: [], entries: [] })), tick + pathname.length);
  return {
    chat: directs.status === 'ready' ? directs.value.reduce((n, d) => n + d.unread, 0) : 0,
    challenges: challenges.status === 'ready' ? challenges.value.entries.filter((e) => e.user_id === me && e.status === 'invited').length : 0,
  };
}

/**
 * The shared frame of the social pages (round 8, T6). From 1024px it is the same window as the other areas: the area menu (friends,
 * chat, feed, board, head to head, goals, challenges) with no title, then a list rail when the page has one (people, conversations,
 * challenges), then the content: an optional filter bar on top and one pane that scrolls on its own. The title lives in the top bar.
 * A phone keeps the title, the row of links and the stacked page.
 */
export function SocialPage({
  title,
  lead,
  children,
  needsAccount = true,
  back,
  narrow = false,
  rail,
  filters,
  bare = false,
  phoneEnd,
}: {
  title: string;
  lead?: string;
  children: ReactNode;
  needsAccount?: boolean;
  /** detail screens: where the phone back button goes */
  back?: string;
  narrow?: boolean;
  /** the third rail: a `ListRail` of people, conversations or challenges */
  rail?: ReactNode;
  /** a `FilterBar` on top of the content */
  filters?: ReactNode;
  /** the content brings its own surface (the chat) */
  bare?: boolean;
  /** a phone: the one action of the bar */
  phoneEnd?: ReactNode;
}) {
  const phone = usePhone();
  const auth = useAuth();
  const device = useDevice();
  const { pathname } = useLocation();
  const badges = useMenuBadges(device !== 'phone', pathname);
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
      <AreaPage
        title={title}
        {...(lead ? { lead } : {})}
        nav={SOCIAL_NAV}
        navLabel="חברים ולמידה משותפת"
        narrow={narrow}
        phoneBar={<PhoneNavBar title={title} to={back ?? (phone ? '/more' : '/me')} heading {...(back ? {} : { backLabel: phone ? 'חזרה' : 'חזרה לחשבון' })} {...(phone ? { sections: socialSections(pathname), end: phoneEnd } : {})} />}
      >
        {gate}
      </AreaPage>
    );
  const count = (to: string) => (to === '/friends/chat' ? badges.chat : to === '/friends/challenges' ? badges.challenges : 0);
  const items: SideItem[] = SOCIAL_NAV.map((n, i) => ({ id: n.to, label: n.label, icon: SOCIAL_ICONS[i], tone: SOCIAL_TONES[i]!, to: n.to, ...(count(n.to) > 0 ? { badge: count(n.to) } : {}) }));
  const activeId = SOCIAL_NAV.slice(1).find((n) => pathname === n.to || pathname.startsWith(`${n.to}/`))?.to ?? '/friends';
  return (
    <Page kind="split" className="pb-6 lg:pb-0">
      <h1 className="sr-only">{title}</h1>
      <RailPane
        bare={bare}
        contentLabel={title}
        contentClassName={cn('cq', bare ? 'p-0' : '[scrollbar-gutter:stable]')}
        menu={<InnerSideMenu id="social" label="חברים" width="13rem" items={items} activeId={activeId} />}
        rail={rail}
        filters={filters}
      >
        {gate}
      </RailPane>
    </Page>
  );
}

/** Solid colours like the mockups' avatars: white initial on purple, teal, indigo, pink, blue or orange (the same fills as the menu tiles). */
const TONES = ['bg-sys-purple', 'bg-sys-teal', 'bg-sys-indigo', 'bg-sys-pink', 'bg-sys-blue', 'bg-sys-orange'] as const;
const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

/** A round initial. Decorative: the name always sits next to it. */
export function Avatar({ person, size = 'md', presence }: { person: Pick<Person, 'id' | 'display_name' | 'username'> | undefined; size?: 'sm' | 'md' | 'lg' | 'xl'; /** a small dot on the picture; omitted when the backend gives no presence */ presence?: 'online' | 'offline' }) {
  const name = displayName(person);
  const letter = [...name.trim()][0]?.toUpperCase() ?? '?';
  return (
    <span aria-hidden="true" className="relative inline-grid shrink-0">
    <span
      className={cn(
        'inline-grid shrink-0 place-items-center rounded-full font-bold text-on-sys',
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
          <span className="truncate text-xs text-t2">
            <Ltr>@{person.username}</Ltr>
          </span>
        )}
        {percent !== undefined && <span className="text-xs text-t2">{percent}% מהמסלול{presence === 'online' ? ' · פעיל עכשיו' : ''}</span>}
      </span>
      {trailing}
    </span>
  );
}
