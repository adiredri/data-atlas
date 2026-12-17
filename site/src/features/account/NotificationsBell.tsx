import { Bell, CircleCheck, Heart, MessageCircle, NotebookPen, Target, Trophy, UserCheck, Users, type LucideIcon } from 'lucide-react';
import { AppLink, Button, IconButton, Popover, isInternalPath } from '@/ui';
import { NavTile, type Tone } from '@/ui/shell/Nav';
import { useAuth } from '@/platform/auth/store';
import { useNotifications, type NotificationExtras } from './useNotifications';
import type { NotificationRow } from '@/platform/types';

/** The sentence for one notification. `who` is the actor's display name when it is known. */
export function notificationText(r: NotificationRow, who?: string): string {
  const w = who ? ` (${who})` : '';
  switch (r.kind) {
    case 'friend_request':
      return who ? `בקשת חברות חדשה מ-${who}` : 'בקשת חברות חדשה';
    case 'friend_accepted':
      return who ? `בקשת החברות ל-${who} אושרה` : 'בקשת החברות שלך אושרה';
    case 'challenge':
      return who ? `אתגר חדש מ-${who}` : 'אתגר חדש מחבר';
    case 'challenge_result':
      return `תוצאות האתגר מוכנות${w}`;
    case 'reply':
      return who ? `תגובה חדשה מ-${who}` : 'תגובה חדשה';
    case 'kudos':
      return who ? `קיבלת כל הכבוד מ-${who}` : 'קיבלת כל הכבוד';
    case 'goal':
      return `עדכון ביעד משותף${w}`;
    case 'gap_added':
      return 'מה שחסר לך נוסף לאתר';
    case 'gap_update':
      return 'עדכון על פריט במחברת שלך';
  }
}

/** Where a notification leads. The social kinds open the page they are about; a reply opens the lesson, the problem or the chat. */
export function notificationTarget(r: NotificationRow, extras: NotificationExtras): string | null {
  const str = (k: string) => (typeof r.ref[k] === 'string' ? (r.ref[k] as string) : null);
  switch (r.kind) {
    case 'gap_added': {
      const ref = str('resolved_ref');
      return ref && isInternalPath(ref) ? ref : '/me/notebook';
    }
    case 'gap_update':
      return '/me/notebook';
    case 'friend_request':
    case 'friend_accepted':
      return '/friends';
    case 'challenge':
    case 'challenge_result': {
      const id = str('challenge_id');
      return id && /^[0-9a-f-]{36}$/i.test(id) ? `/friends/challenges/${id}` : '/friends/challenges';
    }
    case 'kudos':
      return '/friends/feed';
    case 'goal':
      return '/friends/goals';
    case 'reply': {
      const t = extras.threads[str('thread_id') ?? ''];
      if (t?.kind === 'content' && t.ref_id && /^[A-Za-z0-9][A-Za-z0-9._:-]*$/.test(t.ref_id)) return t.ref_kind === 'lesson' ? `/lesson/${t.ref_id}` : `/arena/${t.ref_id}`;
      const actor = r.actor_id ? extras.actors[r.actor_id] : undefined;
      return actor ? `/friends/chat/${actor.username}` : '/friends/chat';
    }
  }
}

const KIND_LOOK: Record<NotificationRow['kind'], { icon: LucideIcon; tone: Tone }> = {
  friend_request: { icon: Users, tone: 'teal' },
  friend_accepted: { icon: UserCheck, tone: 'teal' },
  challenge: { icon: Trophy, tone: 'orange' },
  challenge_result: { icon: Trophy, tone: 'orange' },
  reply: { icon: MessageCircle, tone: 'blue' },
  kudos: { icon: Heart, tone: 'pink' },
  goal: { icon: Target, tone: 'indigo' },
  gap_added: { icon: CircleCheck, tone: 'green' },
  gap_update: { icon: NotebookPen, tone: 'orange' },
};

const DAY = 86_400_000;
/** "היום 20:06", "אתמול", or a short date, so the list reads like the board (D-03). */
function when(iso: string): string {
  const d = new Date(iso);
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const hm = new Intl.DateTimeFormat('he-IL', { hour: '2-digit', minute: '2-digit' }).format(d);
  if (d.getTime() >= start.getTime()) return `היום ${hm}`;
  if (d.getTime() >= start.getTime() - DAY) return `אתמול ${hm}`;
  return new Intl.DateTimeFormat('he-IL', { day: 'numeric', month: 'short' }).format(d);
}

/** The top-bar notifications slot; empty for visitors. D-03: a glass popover pointing at the bell, a tile per kind, an unread dot. */
export default function NotificationsBell() {
  const { status } = useAuth();
  const { rows, extras, unread, markAllRead } = useNotifications();
  if (status !== 'authed') return null;
  return (
    <Popover
      label="התראות"
      arrow
      className="w-[min(22rem,calc(100vw-1rem))] p-2"
      onOpenChange={(open) => {
        // News stay marked while the list is open; closing it counts as having read them.
        if (!open && unread) void markAllRead();
      }}
      trigger={
        <IconButton label={unread ? `התראות, ${unread} חדשות` : 'התראות'} className="relative">
          <Bell />
          {unread > 0 && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -top-0.5 -end-0.5 grid min-w-4.5 place-items-center rounded-full bg-bad px-1 text-xs font-bold leading-4.5 text-on-brand"
            >
              {unread > 9 ? '9+' : unread}
            </span>
          )}
        </IconButton>
      }
    >
      <div className="flex items-center gap-2 px-2.5 pt-1.5 pb-2">
        <b className="grow text-base text-t1">התראות</b>
        {unread > 0 && (
          <Button variant="ghost" size="sm" onClick={() => void markAllRead()}>
            סימון הכול כנקרא
          </Button>
        )}
      </div>
      {rows.length === 0 ? (
        <p className="m-0 px-3 pb-3 text-sm text-t2">אין התראות חדשות.</p>
      ) : (
        <ul className="m-0 grid max-h-96 list-none gap-0.5 overflow-auto p-0">
          {rows.map((r) => {
            const to = notificationTarget(r, extras);
            const look = KIND_LOOK[r.kind];
            const Icon = look.icon;
            const body = (
              <>
                <NavTile tone={look.tone}>
                  <Icon />
                </NavTile>
                <span className="grid min-w-0 flex-1 gap-0.5">
                  <span className={r.read_at ? 'text-t2' : 'text-t1'}>{notificationText(r, r.actor_id ? extras.actors[r.actor_id]?.name : undefined)}</span>
                  <span className="text-xs text-t2">{when(r.created_at)}</span>
                </span>
                {!r.read_at && <span aria-label="חדש" role="img" className="mt-1.5 size-2 shrink-0 self-start rounded-full bg-pri" />}
              </>
            );
            return (
              <li key={r.id} className="rounded-md text-sm">
                {to ? (
                  <AppLink to={to} className="flex items-start gap-3 rounded-md px-3 py-2.5 no-underline hover:bg-fill">
                    {body}
                  </AppLink>
                ) : (
                  <div className="flex items-start gap-3 px-3 py-2.5">{body}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Popover>
  );
}
