import { useState, type ReactNode } from 'react';
import { AppLink, IsoNode } from '@/ui';
import { loadDirectSummaries } from './api';
import { Avatar } from './Frame';
import { useQuery, useRealtime, type Friends } from './hooks';
import { dayLabel } from './lib/chat';
import { displayName } from './lib/friends';

const clock = (iso: string) => new Intl.DateTimeFormat('he-IL', { hour: '2-digit', minute: '2-digit' }).format(new Date(iso));

/**
 * The conversations of a phone, one row for each friend, the newest first: picture, name, the last message, its time and the unread
 * count. A tap opens the chat; `more` adds a button of its own at the end of the row.
 */
export function ConversationRows({ f, more, sub }: { f: Friends; more?: (id: string) => ReactNode; /** what to say for a friend with no message yet */ sub?: (id: string) => string }) {
  const [tick, setTick] = useState(0);
  useRealtime('messages', () => setTick((n) => n + 1), undefined, f.signedIn);
  const q = useQuery(`directs:${f.me ?? ''}`, () => loadDirectSummaries(f.me ?? ''), tick);
  const byFriend = new Map((q.status === 'ready' ? q.value : []).map((d) => [d.friendId, d]));
  const order = [...f.lists.friends].sort((a, b) => Date.parse(byFriend.get(b)?.last?.created_at ?? '') - Date.parse(byFriend.get(a)?.last?.created_at ?? '') || 0);
  const now = new Date();
  return (
    <ul className="m-0 list-none overflow-hidden rounded-lg border border-bd bg-s1 p-0" aria-label="שיחות">
      {order.map((id) => {
        const p = f.people.get(id);
        const d = byFriend.get(id);
        const day = d?.last ? dayLabel(d.last.created_at, now) : '';
        return (
          <li key={id} className="flex items-center border-t border-bd first:border-t-0">
            <AppLink to={`/friends/chat/${p?.username ?? ''}`} className="flex min-h-14 min-w-0 flex-1 items-center gap-3 px-3 py-1.5 text-t1 no-underline active:bg-fill">
              <Avatar person={p} />
              <span className="grid min-w-0 flex-1">
                <b className="truncate text-md">
                  <IsoNode>{displayName(p)}</IsoNode>
                </b>
                <span className="truncate text-sm text-t2">{d?.last ? `${d.last.sender_id === f.me ? 'אני: ' : ''}${d.last.body}` : (sub?.(id) ?? 'עוד לא כתבתם. אפשר להתחיל.')}</span>
              </span>
              {d?.last && (
                <span className="grid shrink-0 justify-items-end gap-0.5 text-xs text-t2">
                  {day === 'היום' ? clock(d.last.created_at) : day}
                  {d.unread > 0 && (
                    <span className="grid h-5 min-w-5 place-items-center rounded-full bg-pri px-1 font-semibold text-on-pri">
                      {d.unread}
                      <span className="sr-only"> חדשות</span>
                    </span>
                  )}
                </span>
              )}
            </AppLink>
            {more?.(id)}
          </li>
        );
      })}
    </ul>
  );
}
