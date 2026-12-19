import { useEffect, useRef, useState } from 'react';
import { MessageCircle, MoreVertical } from 'lucide-react';
import { AppLink, Badge, Button, IconButton, Menu, EmptyState, IconBack, IconEnter, IsoNode, SkeletonBlock, cn, useDevice } from '@/ui';
import type { Params } from '@/app/router';
import { loadDirectSummaries, loadMessages, markRead, openDirectThread, sendMessage } from './api';
import { Avatar, SocialPage } from './Frame';
import { Bubble, Composer } from './Messages';
import { useFriends, useQuery, useRealtime, type Friends } from './hooks';
import { dayLabel } from './lib/chat';
import { displayName } from './lib/friends';
import type { MessageRow } from './types';

const BG_KEY = 'atlas:chat-bg';
/** Chat background presets (round 6). Token colours only, so each one follows the light and dark theme. */
const CHAT_BGS = [
  { id: 'plain', label: 'רגיל', cls: 'bg-s2' },
  { id: 'blue', label: 'כחול עדין', cls: 'bg-pri-s' },
  { id: 'green', label: 'ירוק עדין', cls: 'bg-ok-s' },
  { id: 'warm', label: 'חם', cls: 'bg-warn-s' },
  { id: 'rose', label: 'ורוד עדין', cls: 'bg-bad-s' },
  { id: 'gray', label: 'אפור', cls: 'bg-fill' },
] as const;

function useChatBg() {
  const [id, setId] = useState<string>(() => {
    try {
      return localStorage.getItem(BG_KEY) ?? 'plain';
    } catch {
      return 'plain';
    }
  });
  const choose = (v: string) => {
    setId(v);
    try {
      localStorage.setItem(BG_KEY, v);
    } catch {
      /* private mode: the choice lasts until the page closes */
    }
  };
  return { cls: (CHAT_BGS.find((b) => b.id === id) ?? CHAT_BGS[0]).cls, id, choose };
}

/** `/friends/chat`: my conversations. `/friends/chat/:username`: one conversation, in real time. From 1024px: chats in the side menu, the conversation beside them (WhatsApp Web style). */
export default function ChatPage({ params }: { params: Params }) {
  const f = useFriends();
  const device = useDevice();
  const username = params.username?.toLowerCase();
  const friend = username ? [...f.people.values()].find((p) => p.username === username && f.lists.friends.includes(p.id)) : undefined;
  if (device !== 'phone') return <ChatWindow f={f} friendId={friend?.id} username={username} />;
  return (
    <SocialPage narrow title="צ׳אט" {...(username ? { back: '/friends/chat' } : {})} lead="שיחה אחד על אחד עם חבר, בזמן אמת. טקסט בלבד, עם קישורים לשיעורים ולשאלות שנפתחים ככרטיס. בלי קבצים ובלי קבוצות.">
      {f.status === 'loading' ? <SkeletonBlock lines={5} /> : !username ? <List f={f} /> : friend ? <Conversation f={f} friendId={friend.id} /> : <EmptyState icon={<MessageCircle />} title="אפשר לדבר רק עם חבר" hint="החבר הזה לא ברשימה שלך." action={<AppLink to="/friends/chat" className="text-sm font-semibold">לשיחות</AppLink>} />}
    </SocialPage>
  );
}

function List({ f }: { f: Friends }) {
  const [tick, setTick] = useState(0);
  useRealtime('messages', () => setTick((n) => n + 1), undefined, f.signedIn);
  const q = useQuery(`directs:${f.me ?? ''}`, () => loadDirectSummaries(f.me ?? ''), tick);
  if (f.lists.friends.length === 0) return <EmptyState icon={<MessageCircle />} title="עוד אין עם מי לדבר" hint="אחרי שחבר מאשר בקשה, אפשר לפתוח איתו שיחה כאן." action={<AppLink to="/friends" className="text-sm font-semibold">להוספת חבר</AppLink>} />;
  const byFriend = new Map((q.status === 'ready' ? q.value : []).map((d) => [d.friendId, d]));
  const order = [...f.lists.friends].sort((a, b) => Date.parse(byFriend.get(b)?.last?.created_at ?? '') - Date.parse(byFriend.get(a)?.last?.created_at ?? '') || 0);
  return (
    <ul className="m-0 grid list-none gap-2 p-0" aria-label="שיחות">
      {order.map((id) => {
        const p = f.people.get(id);
        const d = byFriend.get(id);
        return (
          <li key={id}>
            <AppLink to={`/friends/chat/${p?.username ?? ''}`} className="flex items-center gap-3 rounded-2xl bg-s1 p-3 text-t1 no-underline shadow-1 motion-spring hover-lift">
              <Avatar person={p} size="lg" />
              <span className="grid min-w-0 flex-1 gap-0.5">
                <span className="flex items-center justify-between gap-2">
                  <b className="truncate"><IsoNode>{displayName(p)}</IsoNode></b>
                  {d && d.unread > 0 && <Badge tone="brand">{d.unread} חדשות</Badge>}
                </span>
                {d?.last ? <span className="truncate text-sm text-t2">{d.last.sender_id === f.me ? 'אני: ' : ''}{d.last.body}</span> : <span className="text-sm text-t2">עוד לא כתבתם. אפשר להתחיל.</span>}
              </span>
              <IconEnter className="size-5 shrink-0 text-t3" />
            </AppLink>
          </li>
        );
      })}
    </ul>
  );
}

function useDirects(f: Friends, tick: number) {
  const q = useQuery(`directs:${f.me ?? ''}`, () => loadDirectSummaries(f.me ?? ''), tick);
  const byFriend = new Map((q.status === 'ready' ? q.value : []).map((d) => [d.friendId, d]));
  const order = [...f.lists.friends].sort((a, b) => Date.parse(byFriend.get(b)?.last?.created_at ?? '') - Date.parse(byFriend.get(a)?.last?.created_at ?? '') || 0);
  return { byFriend, order };
}

function ChatWindow({ f, friendId, username }: { f: Friends; friendId: string | undefined; username: string | undefined }) {
  const [tick, setTick] = useState(0);
  useRealtime('messages', () => setTick((n) => n + 1), undefined, f.signedIn);
  const { byFriend, order } = useDirects(f, tick);
  const side = (
    <ul className="m-0 grid list-none divide-y divide-bd p-2" aria-label="שיחות">
      {order.map((id) => {
        const p = f.people.get(id);
        const d = byFriend.get(id);
        const on = p?.username === username;
        return (
          <li key={id}>
            <AppLink to={`/friends/chat/${p?.username ?? ''}`} aria-current={on ? 'page' : undefined} className={cn('motion-state flex items-center gap-3 rounded-md px-2.5 py-2 text-t1 no-underline transition-colors', on ? 'bg-pri-s sel-mark' : 'hover:bg-fill-2')}>
              <Avatar person={p} size="lg" />
              <span className="grid min-w-0 flex-1 gap-0.5">
                <span className="flex items-center justify-between gap-2">
                  <b className="truncate text-sm"><IsoNode>{displayName(p)}</IsoNode></b>
                  {d && d.unread > 0 && <Badge tone="brand">{d.unread}</Badge>}
                </span>
                {d?.last ? <span className="truncate text-xs text-t2">{d.last.sender_id === f.me ? 'אני: ' : ''}{d.last.body}</span> : <span className="text-xs text-t2">עוד לא כתבתם</span>}
              </span>
            </AppLink>
          </li>
        );
      })}
    </ul>
  );
  return (
    <SocialPage title="צ׳אט" bare side={side} sideWidth="16rem">
      {f.status === 'loading' ? (
        <SkeletonBlock lines={5} />
      ) : friendId ? (
        <Conversation f={f} friendId={friendId} window />
      ) : username ? (
        <EmptyState icon={<MessageCircle />} title="אפשר לדבר רק עם חבר" hint="החבר צריך לאשר את הבקשה קודם." />
      ) : (
        <EmptyState icon={<MessageCircle />} title="בחרו שיחה" hint="בחרו חבר מהרשימה כדי לפתוח שיחה. טקסט בלבד, עם קישורים לשיעורים ולשאלות." />
      )}
    </SocialPage>
  );
}

function Conversation({ f, friendId, window: win = false }: { f: Friends; friendId: string; window?: boolean }) {
  const me = f.me ?? '';
  const friend = f.people.get(friendId);
  const [tick, setTick] = useState(0);
  const threadQ = useQuery(`direct:${me}:${friendId}`, () => openDirectThread(friendId));
  const threadId = threadQ.status === 'ready' ? threadQ.value : null;
  const msgQ = useQuery(`direct-messages:${threadId ?? 'none'}`, () => (threadId ? loadMessages(threadId, 150) : Promise.resolve<MessageRow[]>([])), tick);
  useRealtime('messages', () => setTick((n) => n + 1), threadId ? `thread_id=eq.${threadId}` : undefined, Boolean(threadId));
  const messages = msgQ.status === 'ready' ? msgQ.value : [];
  const last = messages[messages.length - 1];
  const end = useRef<HTMLDivElement>(null);
  const bg = useChatBg();

  // the conversation is read as soon as it is on screen, and again when something new arrives while it is open
  useEffect(() => {
    if (threadId && me) void markRead(threadId, me).catch(() => undefined);
  }, [threadId, me, last?.id]);
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' });
  }, [last?.id]);

  if (threadQ.status === 'loading' || (threadId && msgQ.status === 'loading')) return <SkeletonBlock lines={5} />;
  if (threadQ.status === 'failed' || msgQ.status === 'failed' || !threadId) return <EmptyState icon={<MessageCircle />} title="לא הצלחנו לפתוח את השיחה" action={<Button onClick={() => { threadQ.reload(); setTick((n) => n + 1); }}>נסה שוב</Button>} />;
  const send = async (body: string, meta: Parameters<typeof sendMessage>[0]['meta']) => {
    await sendMessage({ threadId, body, ...(meta ? { meta } : {}) });
    setTick((n) => n + 1);
  };
  const now = new Date();
  return (
    <div className={cn('grid min-w-0 overflow-hidden rounded-2xl bg-s1 shadow-1', win ? 'h-full grid-rows-[auto_minmax(0,1fr)_auto]' : 'grid-rows-[auto_auto_auto]')}>
      <header className="relative flex min-h-14 items-center justify-center gap-3 border-b border-bd px-3 py-2">
        <AppLink to="/friends/chat" aria-label="כל השיחות" className={cn('absolute inset-y-0 start-2 my-auto hidden size-10 place-items-center rounded-full bg-fill text-t1 no-underline', !win && 'lg:grid')}>
          <IconBack className="size-5" />
        </AppLink>
        <Avatar person={friend} size="md" />
        <span className="grid text-center">
          <b className="text-lg"><IsoNode>{displayName(friend)}</IsoNode></b>
          {friend && <span dir="ltr" className="text-xs text-t2">@{friend.username}</span>}
        </span>
        <div className="absolute inset-y-0 end-2 my-auto grid size-10 place-items-center">
          <Menu
            label="עיצוב הצ׳אט"
            align="end"
            trigger={
              <IconButton label="אפשרויות הצ׳אט">
                <MoreVertical className="size-5" aria-hidden="true" />
              </IconButton>
            }
            entries={[
              { type: 'label', label: 'רקע השיחה' },
              ...CHAT_BGS.map((b) => ({ type: 'item' as const, label: b.label, checked: b.id === bg.id, onSelect: () => bg.choose(b.id) })),
            ]}
          />
        </div>
      </header>
      <div role="log" aria-live="polite" aria-label={`השיחה עם ${displayName(friend)}`} className={cn('grid content-start gap-2 overflow-y-auto p-3', bg.cls, win ? 'min-h-0' : 'max-h-[60vh] min-h-40')} tabIndex={0}>
        {messages.length === 0 && <p className="m-0 p-2 text-sm text-t2">עוד לא כתבתם. כתבו הודעה ראשונה. אפשר להדביק קישור לשיעור או לשאלה (למשל /lesson/m05-l3), והוא יופיע ככרטיס.</p>}
        {messages.map((m, i) => {
          const day = dayLabel(m.created_at, now);
          const prev = messages[i - 1];
          return (
            <div key={m.id} className="grid gap-2">
              {(!prev || dayLabel(prev.created_at, now) !== day) && <p className="m-0 text-center text-xs text-t2">{day}</p>}
              <Bubble chat m={m} mine={m.sender_id === me} author={m.sender_id === me ? undefined : friend} onDeleted={() => setTick((n) => n + 1)} />
            </div>
          );
        })}
        <div ref={end} />
      </div>
      <div className="border-t border-bd p-2"><Composer compact onSend={send} placeholder={`הודעה ל${displayName(friend)}`} /></div>
    </div>
  );
}
