import type { ReactNode } from 'react';
import { UserRound } from 'lucide-react';
import { AppLink, Button, EmptyState, IsoNode, LargeTitle, PhoneNavBar, SkeletonBlock, cn } from '@/ui';
import { useAuth } from '@/platform/auth/store';
import { AreaPage, Panel as BasePanel, Section, type NavLinkDef } from '@/features/progress/Frame';
import type { Person } from './types';
import { displayName } from './lib/friends';

export { Section };

/** The shared progress Panel, restyled locally for the social pages: rounded card, no hairline, soft shadow (board). */
export function Panel({ className, ...rest }: React.ComponentProps<typeof BasePanel>) {
  return <BasePanel className={cn('!rounded-2xl !border-0 shadow-1', className)} {...rest} />;
}

export const SOCIAL_NAV: NavLinkDef[] = [
  { to: '/friends', label: 'חברים' },
  { to: '/friends/feed', label: 'פיד וכל הכבוד' },
  { to: '/friends/board', label: 'דירוג שבועי' },
  { to: '/friends/compare', label: 'ראש בראש' },
  { to: '/friends/challenges', label: 'אתגרים' },
  { to: '/friends/chat', label: 'צ׳אט' },
  { to: '/friends/goals', label: 'יעדים משותפים' },
];

/** The shared frame of the social pages: title, the row of links between them, and the sign-in gate. */
export function SocialPage({ title, lead, children, needsAccount = true, back }: { title: string; lead?: string; children: ReactNode; needsAccount?: boolean; /** detail screens: where the phone back button goes */ back?: string }) {
  const auth = useAuth();
  return (
    <AreaPage title={title} {...(lead ? { lead } : {})} nav={SOCIAL_NAV} navLabel="חברים ולמידה משותפת" phoneBar={back ? <PhoneNavBar title={title} to={back} heading /> : <LargeTitle title={title} />}>
      {needsAccount && auth.status === 'loading' ? (
        <SkeletonBlock lines={4} />
      ) : needsAccount && auth.status === 'anon' ? (
        <EmptyState
          icon={<UserRound />}
          title="צריך חשבון כדי ללמוד עם חברים"
          hint="חברים הם אופציה: האתר עובד מצוין גם לבד. אם תרצו להשוות קצב, לשלוח אתגרים ולדבר על שיעור, התחברו או פתחו חשבון עם קוד הזמנה."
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
      )}
    </AreaPage>
  );
}

const TONES = ['bg-pri-s text-pri-ink', 'bg-ok-s text-ok-ink', 'bg-warn-s text-warn', 'bg-bad-s text-bad-ink'] as const;
const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

/** A round initial. Decorative: the name always sits next to it. */
export function Avatar({ person, size = 'md', presence }: { person: Pick<Person, 'id' | 'display_name' | 'username'> | undefined; size?: 'sm' | 'md' | 'lg'; /** a small dot on the picture; omitted when the backend gives no presence */ presence?: 'online' | 'offline' }) {
  const name = displayName(person);
  const letter = [...name.trim()][0]?.toUpperCase() ?? '?';
  return (
    <span aria-hidden="true" className="relative inline-grid shrink-0">
    <span
      className={cn(
        'inline-grid shrink-0 place-items-center rounded-full font-bold',
        size === 'sm' ? 'size-7 text-xs' : size === 'lg' ? 'size-12 text-lg' : 'size-9 text-sm',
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
export function PersonLine({ person, trailing, presence, percent }: { person: Person | undefined; trailing?: ReactNode; presence?: 'online' | 'offline'; percent?: number }) {
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      <Avatar person={person} {...(presence ? { presence } : {})} />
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
