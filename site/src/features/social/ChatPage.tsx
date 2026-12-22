import { useEffect, useRef, useState } from 'react';
import { MessageCircle, MoreVertical, Search, Swords } from 'lucide-react';
import { useAnimatedNavigate } from '@/app/transition';
import { AppLink, Badge, Button, IconButton, Menu, EmptyState, IconBack, IconEnter, IsoNode, SkeletonBlock, cn, useDevice, usePhone, PhoneNavBar, PhoneActionBar } from '@/ui';
import { ConversationRows } from './ConversationRows';
import { ListRail, type RailItem } from '@/ui/ListRail';
import type { Params } from '@/app/router';
import { loadDirectSummaries, loadFriendActivity, loadMessages, markRead, openDirectThread, sendMessage } from './api';
import { Avatar, SocialPage } from './Frame';
import { Bubble, Composer } from './Messages';
import { useFriends, useQuery, useRealtime, type Friends } from './hooks';
import { dayLabel } from './lib/chat';
import { displayName, presenceOf } from './lib/friends';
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
  const phone = usePhone();
  const username = params.username?.toLowerCase();
  const friend = username ? [...f.people.values()].find((p) => p.username === username && f.lists.friends.includes(p.id)) : undefined;
  if (device !== 'phone') return <ChatWindow f={f} friendId={friend?.id} username={username} />;
  // a phone, one conversation: the whole screen, the message box above the keyboard, no tab bar
  if (phone && friend) return <Conversation f={f} friendId={friend.id} phone />;
  return (
    <SocialPage narrow title="צ׳אט" {...(username ? { back: '/friends/chat' } : {})} lead="שיחה אחד על אחד עם חבר, בזמן אמת. טקסט בלבד, עם קישורים לשיעורים ולשאלות שנפתחים ככרטיס. בלי קבצים ובלי קבוצות.">
      {f.status === 'loading' ? <SkeletonBlock lines={5} /> : !username ? <List f={f} /> : friend ? <Conversation f={f} friendId={friend.id} /> : <EmptyState icon={<MessageCircle />} title="אפשר לדבר רק עם חבר" hint="החבר הזה לא ברשימה שלך." action={<AppLink to="/friends/chat" className="text-sm font-semibold">לשיחות</AppLink>} />}
    </SocialPage>
  );
}

function List({ f }: { f: Friends }) {
  const phone = usePhone();
  const [tick, setTick] = useState(0);
  useRealtime('messages', () => setTick((n) => n + 1), undefined, f.signedIn);
  const q = useQuery(`directs:${f.me ?? ''}`, () => loadDirectSummaries(f.me ?? ''), tick);
  if (f.lists.friends.length === 0) return <EmptyState icon={<MessageCircle />} title="עוד אין עם מי לדבר" hint="אחרי שחבר מאשר בקשה, אפשר לפתוח איתו שיחה כאן." action={<AppLink to="/friends" className="text-sm font-semibold">להוספת חבר</AppLink>} />;
  const byFriend = new Map((q.status === 'ready' ? q.value : []).map((d) => [d.friendId, d]));
  const order = [...f.lists.friends].sort((a, b) => Date.parse(byFriend.get(b)?.last?.created_at ?? '') - Date.parse(byFriend.get(a)?.last?.created_at ?? '') || 0);
  if (phone) return <ConversationRows f={f} />;
  return (
    <ul className="m-0 grid list-none gap-2 p-0" aria-label="שיחות">
      {order.map((id) => {
        const p = f.people.get(id);
        const d = byFriend.get(id);
        return (
          <li key={id}>
            <AppLink to={`/friends/chat/${p?.username ?? ''}`} className="flex items-center gap-3 rounded-2xl border border-bd bg-s1 p-3 text-t1 no-underline shadow-1 motion-spring hover-lift">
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
  const items: RailItem[] = order.map((id) => {
    const p = f.people.get(id);
    const d = byFriend.get(id);
    return {
      id,
      label: displayName(p),
      sub: d?.last ? `${d.last.sender_id === f.me ? 'אני: ' : ''}${d.last.body}` : 'עוד לא כתבתם',
      icon: <Avatar person={p} size="md" />,
      bareIcon: true,
      ...(d && d.unread > 0 ? { badge: <span className="grid size-5 place-items-center rounded-full bg-pri text-xs font-semibold text-on-pri">{d.unread}<span className="sr-only"> הודעות חדשות</span></span> } : {}),
      to: `/friends/chat/${p?.username ?? ''}`,
    };
  });
  const rail = <ListRail id="chat-conversations" label="שיחות" searchable items={items} {...(friendId ? { activeId: friendId } : {})} empty="אין שיחות להצגה" />;
  return (
    <SocialPage title="צ׳אט" bare rail={rail}>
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

function Conversation({ f, friendId, window: win = false, phone = false }: { f: Friends; friendId: string; window?: boolean; phone?: boolean }) {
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
  const navigate = useAnimatedNavigate();
  const [searching, setSearching] = useState(false);
  const [term, setTerm] = useState('');
  const [nowMs] = useState(() => Date.now());
  const activity = useQuery(`chat-presence:${friendId}`, () => loadFriendActivity([friendId]));
  const online = activity.status === 'ready' ? presenceOf(activity.value.get(friendId)?.updatedAt ?? null, nowMs) === 'online' : undefined;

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
  const text = term.trim();
  const shownMessages = text ? messages.filter((m) => m.body.includes(text)) : messages;
  const search = searching && (
    <label className="focus-ring-within flex h-searchbar items-center gap-2 rounded-md border border-bd bg-s1 px-3 text-t2">
      <Search aria-hidden="true" className="size-4 shrink-0" />
      <span className="sr-only">חיפוש בשיחה</span>
      <input type="search" value={term} onChange={(e) => setTerm(e.target.value)} placeholder="חיפוש בהודעות" className="min-w-0 flex-1 border-0 bg-transparent text-t1 outline-none placeholder:text-t3" />
    </label>
  );
  if (phone)
    return (
      <div className="grid min-h-[80dvh] grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)] gap-2">
        <PhoneNavBar
          heading
          title={displayName(friend)}
          to="/friends/chat"
          backLabel="כל השיחות"
          below={search || undefined}
          end={
            <Menu
              label="אפשרויות הצ׳אט"
              align="end"
              trigger={
                <IconButton label="אפשרויות הצ׳אט">
                  <MoreVertical className="size-5" aria-hidden="true" />
                </IconButton>
              }
              entries={[
                { type: 'item', label: searching ? 'סגירת החיפוש' : 'חיפוש בשיחה', onSelect: () => (setSearching(!searching), setTerm('')) },
                ...(friend ? [{ type: 'item' as const, label: 'לאתגר', onSelect: () => navigate(`/friends/challenges?to=${friend.username}`) }] : []),
                { type: 'label', label: 'רקע השיחה' },
                ...CHAT_BGS.map((b) => ({ type: 'item' as const, label: b.label, checked: b.id === bg.id, onSelect: () => bg.choose(b.id) })),
              ]}
            />
          }
        />
        <div role="log" aria-live="polite" aria-label={`השיחה עם ${displayName(friend)}`} className={cn('-mx-4 grid content-end gap-2 px-4 pt-2 pb-20', bg.id === 'plain' ? '' : bg.cls)}>
          {text && shownMessages.length === 0 && <p className="m-0 p-2 text-sm text-t2">לא נמצאה הודעה עם ״{text}״.</p>}
          {messages.length === 0 && <p className="m-0 p-2 text-center text-sm text-t2">עוד לא כתבתם. כתבו הודעה ראשונה. אפשר להדביק קישור לשיעור או לשאלה, והוא יופיע ככרטיס.</p>}
          {shownMessages.map((m, i) => {
            const day = dayLabel(m.created_at, now);
            const prev = shownMessages[i - 1];
            return (
              <div key={m.id} className="grid gap-2">
                {(!prev || dayLabel(prev.created_at, now) !== day) && <p className="m-0 text-center text-xs text-t2">{day}</p>}
                <Bubble chat m={m} mine={m.sender_id === me} author={m.sender_id === me ? undefined : friend} onDeleted={() => setTick((n) => n + 1)} />
              </div>
            );
          })}
          <div ref={end} className="scroll-mb-24" />
        </div>
        <PhoneActionBar label="כתיבת הודעה">
          <div className="min-w-0 flex-1">
            <Composer compact onSend={send} placeholder={`הודעה ל${displayName(friend)}`} />
          </div>
        </PhoneActionBar>
      </div>
    );
  return (
    <div className={cn('grid min-w-0 overflow-hidden bg-s1 shadow-1', win ? 'h-full grid-rows-[auto_minmax(0,1fr)_auto] rounded-lg border border-bd' : 'grid-rows-[auto_auto_auto] rounded-2xl')}>
      <header className={cn('flex items-center gap-3 border-b border-bd px-3', win ? 'min-h-16 py-2' : 'relative min-h-14 justify-center py-2')}>
        {!win && (
          <AppLink to="/friends/chat" aria-label="כל השיחות" className="absolute inset-y-0 start-2 my-auto hidden size-10 place-items-center rounded-full bg-fill text-t1 no-underline lg:grid">
            <IconBack className="size-5" />
          </AppLink>
        )}
        <Avatar person={friend} size={win ? 'lg' : 'md'} {...(win && online !== undefined ? { presence: online ? 'online' : 'offline' } : {})} />
        <span className={cn('grid min-w-0', win ? 'flex-1' : 'text-center')}>
          <b className={win ? 'truncate text-md' : 'text-lg'}><IsoNode>{displayName(friend)}</IsoNode></b>
          {win ? (
            online !== undefined && <span className="text-sm text-t2">{online ? 'מחובר עכשיו' : 'לא מחובר'}</span>
          ) : (
            friend && <span dir="ltr" className="text-xs text-t2">@{friend.username}</span>
          )}
        </span>
        <div className={cn('flex shrink-0 items-center gap-1.5', !win && 'absolute inset-y-0 end-2 my-auto')}>
          {win && friend && (
            <AppLink to={`/friends/challenges?to=${friend.username}`} className="no-underline">
              <Button size="sm" variant="quiet" icon={<Swords className="size-4" aria-hidden="true" />} tabIndex={-1}>לאתגר</Button>
            </AppLink>
          )}
          {win && (
            <IconButton label="חיפוש בשיחה" onClick={() => setSearching((v) => !v)} aria-pressed={searching}>
              <Search className="size-5" aria-hidden="true" />
            </IconButton>
          )}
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
      {win && searching && (
        <label className="focus-ring-within flex h-9 items-center gap-2 border-b border-bd bg-s1 px-3 text-sm text-t2">
          <Search aria-hidden="true" className="size-4 shrink-0" />
          <span className="sr-only">חיפוש בשיחה</span>
          <input type="search" value={term} onChange={(e) => setTerm(e.target.value)} placeholder="חיפוש בהודעות" className="min-w-0 flex-1 border-0 bg-transparent text-sm text-t1 outline-none placeholder:text-t3" />
        </label>
      )}
      <div role="log" aria-live="polite" aria-label={`השיחה עם ${displayName(friend)}`} className={cn('grid content-start gap-2 overflow-y-auto p-3', bg.cls, win ? 'min-h-0' : 'max-h-[60vh] min-h-40')} tabIndex={0}>
        {text && shownMessages.length === 0 && <p className="m-0 p-2 text-sm text-t2">לא נמצאה הודעה עם ״{text}״.</p>}
        {messages.length === 0 && <p className="m-0 p-2 text-sm text-t2">עוד לא כתבתם. כתבו הודעה ראשונה. אפשר להדביק קישור לשיעור או לשאלה (למשל /lesson/m05-l3), והוא יופיע ככרטיס.</p>}
        {shownMessages.map((m, i) => {
          const day = dayLabel(m.created_at, now);
          const prev = shownMessages[i - 1];
          return (
            <div key={m.id} className="grid gap-2">
              {(!prev || dayLabel(prev.created_at, now) !== day) && <p className="m-0 text-center text-xs text-t2">{day}</p>}
              <div className={cn('flex items-end gap-2', m.sender_id === me && 'flex-row-reverse')}>
                <Avatar person={m.sender_id === me ? f.people.get(me) : friend} size="sm" />
                <div className="grid min-w-0 flex-1">
                  <Bubble chat m={m} mine={m.sender_id === me} author={m.sender_id === me ? undefined : friend} onDeleted={() => setTick((n) => n + 1)} />
                </div>
              </div>
            </div>
          );
        })}
        <div ref={end} />
      </div>
      <div data-fab-avoid className="border-t border-bd p-2"><Composer compact onSend={send} placeholder={`הודעה ל${displayName(friend)}`} /></div>
    </div>
  );
}
