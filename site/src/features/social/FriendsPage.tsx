import { useMemo, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router';
import { useAnimatedNavigate } from '@/app/transition';
import { BookOpen, ChartNoAxesColumn, Check, Flame, ListChecks, MessageCircle, MoreVertical, Plus, Search, Star, Swords, Target, UserMinus, UserPlus, Users, X } from 'lucide-react';
import { AppLink, Badge, Button, Chip, EmptyState, IconButton, IsoNode, Modal, SegmentedControl, SkeletonBlock, Sheet, BarButton, cn, useDevice, usePhone, useToast } from '@/ui';
import { StatStrip } from '@/ui/IconCard';
import { BoxGrid, Wide } from '@/ui/BoxGrid';
import { PaneHeader } from '@/ui/PaneHeader';
import { FilterBar, FilterField } from '@/ui/FilterBar';
import { ListRail, type RailItem } from '@/ui/ListRail';
import { Panel as Card } from '@/ui/Panel';
import { mondayOf } from '@/features/progress/lib/summary';
import { buildBoard } from './lib/leaderboard';
import { ConversationRows } from './ConversationRows';
import { acceptFriend, deleteFriendship, errorText, loadFeed, loadFriendActivity, loadWeek, requestFriend, searchPeople, type Feed } from './api';
import { effectiveStreak } from '@/features/progress/lib/summary';
import { feedText } from './FeedPage';
import { useModuleNames } from './names';
import { RowBox } from './Parts';
import { useIndex } from '@/features/progress/hooks';
import { Field } from '@/features/account/fields';
import { Avatar, PersonLine, Panel, Section, SocialPage } from './Frame';
import { useFriends, useQuery, type Friends } from './hooks';
import { displayName, isUsernameQuery, normalizeUsername, otherSide, percentDone, presenceOf, relationOf, type Relation } from './lib/friends';
import type { FriendshipRow, Person } from './types';

const TIER_HE = { all: 'רואה הכול', summary: 'רואה סיכום', none: 'פרטי' } as const;

export default function FriendsPage() {
  const f = useFriends();
  const device = useDevice();
  const phone = usePhone();
  if (device !== 'phone') return <FriendsWindow f={f} />;
  if (phone) return <PhoneFriends f={f} />;
  return (
    <SocialPage narrow title="חברים" lead="לימוד עם חברים הוא אופציה. כל חבר רואה רק מה שהגדרת בפרטיות, וההגנה על זה נאכפת במסד הנתונים עצמו.">
      {f.status === 'loading' ? <SkeletonBlock lines={5} /> : f.status === 'failed' ? <EmptyState icon={<Users />} title="לא הצלחנו לטעון את החברים" hint="בדקו את החיבור ונסו שוב." action={<Button onClick={f.reload}>נסה שוב</Button>} /> : <Body f={f} />}
    </SocialPage>
  );
}


type FilterId = 'all' | 'online' | 'requests';

/**
 * Desktop (round 9, F7, mockup `friends`): a filter bar with a segmented control and "add a friend", the friends as the list rail,
 * and for the chosen friend a header row with the actions, four number cards and two boxes (recent activity, friend requests).
 */
function FriendsWindow({ f }: { f: Friends }) {
  const { show: toast } = useToast();
  const [params] = useSearchParams();
  const navigate = useAnimatedNavigate();
  const [filter, setFilter] = useState<FilterId>('all');
  const [busy, setBusy] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [nowMs] = useState(() => Date.now());
  const activity = useQuery(`friend-activity:${f.lists.friends.join(',')}`, () => loadFriendActivity(f.lists.friends));
  const index = useIndex();
  const total = index.status === 'ready' ? index.data.lessons.length : 0;
  const act = async (id: string, fn: () => Promise<unknown>, done?: string) => {
    setBusy(id);
    try {
      await fn();
      if (done) toast({ title: done });
      f.reload();
    } catch (e) {
      toast({ title: errorText(e) });
    } finally {
      setBusy(null);
    }
  };
  const info = (id: string) => (activity.status === 'ready' ? activity.value.get(id) : undefined);
  const online = (id: string) => {
    const a = info(id);
    return a ? presenceOf(a.updatedAt, nowMs) === 'online' : false;
  };
  const shown = useMemo(
    () => f.lists.friends.filter((id) => filter !== 'online' || online(id)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [f.lists.friends, f.people, filter, activity],
  );
  const selectedName = params.get('f');
  const selected = shown.find((id) => f.people.get(id)?.username === selectedName) ?? (filter === 'requests' ? undefined : shown[0]);
  const person = selected ? f.people.get(selected) : undefined;
  const byFriend = (id: string): FriendshipRow | undefined => f.rows.find((r) => r.status === 'accepted' && otherSide(r, f.me ?? '') === id);
  const showRequests = filter === 'requests' || !person;
  const requestCount = f.lists.incoming.length;

  const bar = (
    <FilterBar
      id="friends"
      label="סינון חברים"
      count={filter === 'all' ? 0 : 1}
      summary={filter === 'online' ? 'פעילים עכשיו' : filter === 'requests' ? 'בקשות' : undefined}
      onClear={() => setFilter('all')}
      end={
        <>
          <span role="status" className="px-2 text-sm text-t2 tabular-nums">{shown.length} חברים</span>
          <Button size="sm" icon={<UserPlus className="size-4" aria-hidden="true" />} onClick={() => setAdding(true)}>
            הוספת חבר
          </Button>
        </>
      }
    >
      <FilterField label="הצגה">
        <SegmentedControl
          label="הצגת חברים"
          value={filter}
          onValueChange={(v) => setFilter(v as FilterId)}
          items={[
            { value: 'all', label: 'כולם' },
            { value: 'online', label: 'פעילים עכשיו' },
            { value: 'requests', label: requestCount > 0 ? `בקשות (${requestCount})` : 'בקשות' },
          ]}
        />
      </FilterField>
    </FilterBar>
  );
  const items: RailItem[] = shown.map((id) => {
    const p = f.people.get(id);
    const a = info(id);
    const pct = a && total ? `${percentDone(a.lessons, total)}% מהמסלול` : '';
    const streak = a ? effectiveStreak(a.streak, a.lastActive, new Date(nowMs)) : 0;
    return { id, label: displayName(p), sub: [pct, streak > 0 ? `${streak} ימי רצף` : ''].filter(Boolean).join(' · '), icon: <Avatar person={p} size="md" {...(a ? { presence: presenceOf(a.updatedAt, nowMs) } : {})} />, bareIcon: true };
  });
  const rail = (
    <ListRail
      id="friends-people"
      label="החברים שלי"
      searchable
      items={items}
      {...(filter !== 'requests' && selected ? { activeId: selected } : {})}
      empty="אין חברים להצגה"
      onSelect={(id) => {
        setFilter((cur) => (cur === 'requests' ? 'all' : cur));
        navigate(`/friends?f=${f.people.get(id)?.username ?? ''}`);
      }}
    />
  );
  const a = selected ? info(selected) : undefined;
  const tier = (selected && f.visibility.get(selected)) || 'none';
  const row = selected ? byFriend(selected) : undefined;

  const requests = (
    <Card title="בקשות חברות" icon={<UserPlus />} bodyClassName="grid gap-2">
      {f.lists.incoming.length === 0 && f.lists.outgoing.length === 0 ? (
        <p className="m-0 text-sm text-t2">אין בקשות שממתינות.</p>
      ) : (
        <>
          {f.lists.incoming.map((r) => (
            <RowBox key={r.id} className="flex-wrap justify-between">
              <PersonLine person={f.people.get(r.requester)} />
              <span className="flex gap-1.5">
                <Button size="sm" icon={<Check className="size-4" aria-hidden="true" />} loading={busy === r.id} onClick={() => void act(r.id, () => acceptFriend(r.id), 'הבקשה אושרה')}>אישור</Button>
                <Button size="sm" variant="quiet" icon={<X className="size-4" aria-hidden="true" />} onClick={() => void act(r.id, () => deleteFriendship(r.id))}>דחייה</Button>
              </span>
            </RowBox>
          ))}
          {f.lists.outgoing.map((r) => (
            <RowBox key={r.id} className="flex-wrap justify-between">
              <PersonLine person={f.people.get(r.addressee)} trailing={<Badge>ממתין לאישור</Badge>} />
              <Button size="sm" variant="quiet" loading={busy === r.id} onClick={() => void act(r.id, () => deleteFriendship(r.id), 'הבקשה בוטלה')}>ביטול</Button>
            </RowBox>
          ))}
        </>
      )}
    </Card>
  );

  return (
    <SocialPage title="חברים" rail={rail} filters={bar}>
      {f.status === 'loading' ? (
        <SkeletonBlock lines={5} />
      ) : f.status === 'failed' ? (
        <EmptyState icon={<Users />} title="לא הצלחנו לטעון את החברים" hint="בדקו את החיבור ונסו שוב." action={<Button onClick={f.reload}>נסו שוב</Button>} />
      ) : (
        <div className="grid min-w-0 content-start gap-3">
          {person && filter !== 'requests' && (
            <>
              <PaneHeader
                as="h2"
                tile={<Avatar person={person} size="lg" {...(a ? { presence: online(selected!) ? 'online' : 'offline' } : {})} />}
                title={displayName(person)}
                sub={`@${person.username} · ${TIER_HE[tier]}`}
                action={
                  <>
                    <AppLink to={`/friends/chat/${person.username}`} className="no-underline"><Button size="sm" icon={<MessageCircle className="size-4" aria-hidden="true" />} tabIndex={-1}>לשלוח הודעה</Button></AppLink>
                    <AppLink to={`/friends/challenges?to=${person.username}`} className="no-underline"><Button size="sm" variant="secondary" icon={<Swords className="size-4" aria-hidden="true" />} tabIndex={-1}>לאתגר</Button></AppLink>
                    <AppLink to={`/friends/compare/${person.username}`} className="no-underline"><Button size="sm" variant="secondary" icon={<ChartNoAxesColumn className="size-4" aria-hidden="true" />} tabIndex={-1}>להשוות</Button></AppLink>
                    {row && (
                      <IconButton label={`הסרת ${person.display_name} מהחברים`} loading={busy === row.id} onClick={() => void act(row.id, () => deleteFriendship(row.id), 'החבר הוסר')}>
                        <UserMinus className="size-5" aria-hidden="true" />
                      </IconButton>
                    )}
                  </>
                }
              />
              <StatStrip
                label="המספרים של החבר"
                items={[
                  { icon: <Flame />, value: a ? effectiveStreak(a.streak, a.lastActive, new Date(nowMs)) : '–', label: 'ימי רצף' },
                  { icon: <BookOpen />, value: a ? a.lessons : '–', label: 'שיעורים' },
                  { icon: <Target />, value: a ? a.problems : '–', label: 'תרגילים' },
                  { icon: <Star />, value: a ? a.points.toLocaleString('en-US') : '–', label: 'נקודות' },
                ]}
              />
            </>
          )}
          <BoxGrid cols={2} min="20rem">
            {person && filter !== 'requests' && <Activity friendId={selected!} f={f} tier={tier} />}
            {(showRequests || requestCount > 0 || f.lists.outgoing.length > 0) && requests}
            {f.lists.friends.length === 0 && (
              <Wide>
                <EmptyState icon={<Users />} title="עוד אין חברים" hint="חפשו חבר לפי שם המשתמש שלו ושלחו לו בקשה." action={<Button icon={<UserPlus className="size-4" aria-hidden="true" />} onClick={() => setAdding(true)}>הוספת חבר</Button>} />
              </Wide>
            )}
          </BoxGrid>
        </div>
      )}
      <Modal open={adding} onOpenChange={setAdding} title="הוספת חבר" description="מקלידים את שם המשתמש (אותיות לועזיות, ספרות וקו תחתון). אין חיפוש לפי מייל, כי אין מיילים באתר.">
        <AddFriend f={f} busy={busy} act={act} />
      </Modal>
    </SocialPage>
  );
}

/** The chosen friend's last milestones (the same sentences as the feed). The database shows nothing for a friend whose privacy is private. */
function Activity({ friendId, f, tier }: { friendId: string; f: Friends; tier: 'all' | 'summary' | 'none' }) {
  const names = useModuleNames();
  const q = useQuery(`friend-feed:${friendId}:${tier}`, () => (tier === 'none' ? Promise.resolve<Feed | null>(null) : loadFeed([friendId])));
  const when = (iso: string) => new Intl.DateTimeFormat('he-IL', { day: 'numeric', month: 'short' }).format(new Date(iso));
  return (
    <Card title="פעילות אחרונה" icon={<ListChecks />} bodyClassName="grid gap-2">
      {q.status === 'loading' ? (
        <SkeletonBlock lines={3} />
      ) : q.status === 'failed' || !q.value || q.value.rows.length === 0 ? (
        <p className="m-0 text-sm text-t2">{f.people.get(friendId)?.display_name ?? 'החבר'} עוד לא שיתף פעילות, או שבחר פרטיות ״פרטי״.</p>
      ) : (
        q.value.rows.slice(0, 6).map((r) => (
          <RowBox key={r.id} className="justify-between">
            <span className="min-w-0 truncate text-sm text-t1"><IsoNode>{feedText(r, names)}</IsoNode></span>
            <time dateTime={r.created_at} className="shrink-0 text-xs text-t2">{when(r.created_at)}</time>
          </RowBox>
        ))
      )}
    </Card>
  );
}

function Body({ f }: { f: Friends }) {
  const { show: toast } = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const act = async (id: string, fn: () => Promise<unknown>, done?: string) => {
    setBusy(id);
    try {
      await fn();
      if (done) toast({ title: done });
      f.reload();
    } catch (e) {
      toast({ title: errorText(e) });
    } finally {
      setBusy(null);
    }
  };
  const activity = useQuery(`friend-activity:${f.lists.friends.join(',')}`, () => loadFriendActivity(f.lists.friends));
  const index = useIndex();
  const total = index.status === 'ready' ? index.data.lessons.length : 0;
  const [nowMs] = useState(() => Date.now());
  const byFriend = (id: string): FriendshipRow | undefined => f.rows.find((r) => r.status === 'accepted' && otherSide(r, f.me ?? '') === id);
  return (
    <>
      {f.lists.incoming.length > 0 && (
        <Section id="incoming" title="בקשות חברות שמחכות לך">
          <ul className="m-0 grid list-none gap-2 p-0">
            {f.lists.incoming.map((r) => (
              <li key={r.id}>
                <Panel className="flex-wrap items-center justify-between sm:grid-cols-[minmax(0,1fr)_auto]">
                  <PersonLine person={f.people.get(r.requester)} />
                  <div className="flex gap-2">
                    <Button size="sm" icon={<Check className="size-4" aria-hidden="true" />} loading={busy === r.id} onClick={() => void act(r.id, () => acceptFriend(r.id), 'הבקשה אושרה')}>
                      אישור
                    </Button>
                    <Button size="sm" variant="secondary" icon={<X className="size-4" aria-hidden="true" />} onClick={() => void act(r.id, () => deleteFriendship(r.id))}>
                      דחייה
                    </Button>
                  </div>
                </Panel>
              </li>
            ))}
          </ul>
        </Section>
      )}

      <Section id="mine" title="החברים שלי" hint="הפרטיות של כל אחד נקבעת אצלו בדף ״אני״: פרטי, סיכום בלבד, או הכול.">
        {f.lists.friends.length === 0 ? (
          <EmptyState icon={<Users />} title="עוד אין חברים" hint="חפשו חבר לפי שם המשתמש שלו ושלחו לו בקשה. אפשר להמשיך ללמוד לבד, והחשבון שלכם שומר את ההתקדמות בכל מקרה." />
        ) : (
          <ul className="m-0 grid list-none gap-2 p-0">
            {f.lists.friends.map((id) => {
              const person = f.people.get(id);
              const tier = f.visibility.get(id) ?? 'none';
              const row = byFriend(id);
              return (
                <li key={id} className="flex flex-wrap items-center gap-2 rounded-2xl border border-bd bg-s1 p-3 shadow-1">
                  {(() => {
                    const a = activity.status === 'ready' ? activity.value.get(id) : undefined;
                    return <PersonLine person={person} {...(a ? { presence: presenceOf(a.updatedAt, nowMs), ...(total ? { percent: percentDone(a.lessons, total) } : {}) } : {})} />;
                  })()}
                  <span className="ms-auto flex shrink-0 items-center gap-1.5">
                    <Chip tone={tier === 'all' ? 'ok' : tier === 'summary' ? 'level' : 'neutral'}>{TIER_HE[tier]}</Chip>
                    {person && (
                      <>
                        <AppLink to={`/friends/compare/${person.username}`} aria-label={`ראש בראש עם ${person.display_name}`} className="grid size-10 place-items-center rounded-full bg-fill text-t1 no-underline">
                          <Swords className="size-5" aria-hidden="true" />
                        </AppLink>
                        <AppLink to={`/friends/chat/${person.username}`} aria-label={`צ׳אט עם ${person.display_name}`} className="grid size-10 place-items-center rounded-full bg-pri text-on-pri no-underline">
                          <MessageCircle className="size-5" aria-hidden="true" />
                        </AppLink>
                        {row && (
                          <IconButton label={`הסרת ${person.display_name} מהחברים`} loading={busy === row.id} onClick={() => void act(row.id, () => deleteFriendship(row.id), 'החבר הוסר')}>
                            <UserMinus className="size-5" aria-hidden="true" />
                          </IconButton>
                        )}
                      </>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </Section>

      <Section id="add" title="הוספת חבר" hint="מקלידים את שם המשתמש (אותיות לועזיות, ספרות וקו תחתון). אין חיפוש לפי מייל, כי אין מיילים באתר.">
        <AddFriend f={f} busy={busy} act={act} />
      </Section>

      {f.lists.outgoing.length > 0 && (
        <Section id="sent" title="בקשות ששלחת">
          <ul className="m-0 grid list-none gap-2 p-0">
            {f.lists.outgoing.map((r) => (
              <li key={r.id}>
                <Panel className="flex-wrap items-center justify-between sm:grid-cols-[minmax(0,1fr)_auto]">
                  <PersonLine person={f.people.get(r.addressee)} trailing={<Badge>ממתין לאישור</Badge>} />
                  <Button size="sm" variant="quiet" loading={busy === r.id} onClick={() => void act(r.id, () => deleteFriendship(r.id), 'הבקשה בוטלה')}>
                    ביטול
                  </Button>
                </Panel>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </>
  );
}

function AddFriend({ f, busy, act }: { f: Friends; busy: string | null; act: (id: string, fn: () => Promise<unknown>, done?: string) => Promise<void> }) {
  const [text, setText] = useState('');
  const [submitted, setSubmitted] = useState('');
  const q = normalizeUsername(submitted);
  const valid = isUsernameQuery(q);
  const results = useQuery(`search:${valid ? q : ''}`, () => (valid ? searchPeople(q) : Promise.resolve<Person[]>([])));
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(text);
  };
  return (
    <div className="grid gap-3">
      <form onSubmit={onSubmit} className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
        <Field label="שם משתמש של חבר" latin value={text} onChange={(e) => setText(e.target.value)} maxLength={21} autoComplete="off" />
        <Button type="submit" icon={<Search className="size-4" aria-hidden="true" />} disabled={!isUsernameQuery(normalizeUsername(text))}>
          חיפוש
        </Button>
      </form>
      {submitted && !valid && <p role="alert" className="text-sm font-semibold text-bad-ink">שם משתמש הוא אותיות לועזיות קטנות, ספרות וקו תחתון בלבד.</p>}
      {valid && results.status === 'loading' && <SkeletonBlock lines={2} />}
      {valid && results.status === 'ready' && results.value.length === 0 && <p className="text-sm text-t2">לא נמצא משתמש ששמו מתחיל ב-{q}.</p>}
      {valid && results.status === 'ready' && results.value.length > 0 && (
        <ul className="m-0 grid list-none gap-2 p-0" aria-label="תוצאות החיפוש">
          {results.value.map((p) => {
            const rel: Relation = f.me ? relationOf(p, f.me, f.lists) : 'none';
            const incoming = f.lists.incoming.find((r) => r.requester === p.id);
            return (
              <li key={p.id}>
                <Panel className="flex-wrap items-center justify-between sm:grid-cols-[minmax(0,1fr)_auto]">
                  <PersonLine person={p} />
                  {rel === 'none' && (
                    <Button size="sm" icon={<UserPlus className="size-4" aria-hidden="true" />} loading={busy === p.id} onClick={() => void act(p.id, () => requestFriend(p.id), 'הבקשה נשלחה')}>
                      בקשת חברות
                    </Button>
                  )}
                  {rel === 'received' && incoming && (
                    <Button size="sm" loading={busy === incoming.id} onClick={() => void act(incoming.id, () => acceptFriend(incoming.id), 'הבקשה אושרה')}>
                      אישור הבקשה
                    </Button>
                  )}
                  {rel === 'sent' && <Badge>הבקשה נשלחה</Badge>}
                  {rel === 'friend' && <Badge tone="ok">כבר חברים</Badge>}
                  {rel === 'self' && <Badge>זה אתה</Badge>}
                </Panel>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/**
 * The friends of a phone (ADR 0038): requests that wait, the friends as rows with their last message, and this week's standings.
 * A friend's numbers, activity and actions open in a sheet; adding a friend opens from the + of the bar.
 */
function PhoneFriends({ f }: { f: Friends }) {
  const { show: toast } = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [nowMs] = useState(() => Date.now());
  const act = async (id: string, fn: () => Promise<unknown>, done?: string) => {
    setBusy(id);
    try {
      await fn();
      if (done) toast({ title: done });
      f.reload();
    } catch (e) {
      toast({ title: errorText(e) });
    } finally {
      setBusy(null);
    }
  };
  const activity = useQuery(`friend-activity:${f.lists.friends.join(',')}`, () => loadFriendActivity(f.lists.friends));
  const index = useIndex();
  const total = index.status === 'ready' ? index.data.lessons.length : 0;
  const info = (id: string) => (activity.status === 'ready' ? activity.value.get(id) : undefined);
  const streakOf = (id: string) => {
    const a = info(id);
    return a ? effectiveStreak(a.streak, a.lastActive, new Date(nowMs)) : 0;
  };
  const about = (id: string) => {
    const a = info(id);
    if (!a) return 'עוד לא כתבתם. אפשר להתחיל.';
    return [total ? `${percentDone(a.lessons, total)}% מהמסלול` : '', streakOf(id) > 0 ? `${streakOf(id)} ימי רצף` : '', presenceOf(a.updatedAt, nowMs) === 'online' ? 'פעיל עכשיו' : ''].filter(Boolean).join(' · ');
  };
  const person = picked ? f.people.get(picked) : undefined;
  const a = picked ? info(picked) : undefined;
  const tier = (picked && f.visibility.get(picked)) || 'none';
  const row = picked ? f.rows.find((r) => r.status === 'accepted' && otherSide(r, f.me ?? '') === picked) : undefined;
  const link = 'flex h-touch items-center justify-center gap-2 rounded-md border border-bd bg-s1 text-sm font-semibold text-t1 no-underline';

  return (
    <SocialPage
      narrow
      title="חברים"
      phoneEnd={
        <BarButton label="הוספת חבר" onClick={() => setAdding(true)}>
          <Plus aria-hidden="true" />
        </BarButton>
      }
    >
      {f.status === 'loading' ? (
        <SkeletonBlock lines={5} />
      ) : f.status === 'failed' ? (
        <EmptyState icon={<Users />} title="לא הצלחנו לטעון את החברים" hint="בדקו את החיבור ונסו שוב." action={<Button onClick={f.reload}>נסה שוב</Button>} />
      ) : (
        <div className="grid min-w-0 gap-3">
          {f.lists.incoming.length > 0 && (
            <Section id="incoming" title="בקשות חברות שמחכות לך">
              {f.lists.incoming.map((r) => (
                <RowBox key={r.id} className="flex-wrap justify-between">
                  <PersonLine person={f.people.get(r.requester)} />
                  <span className="flex gap-1.5">
                    <Button size="sm" loading={busy === r.id} onClick={() => void act(r.id, () => acceptFriend(r.id), 'הבקשה אושרה')}>אישור</Button>
                    <Button size="sm" variant="secondary" onClick={() => void act(r.id, () => deleteFriendship(r.id))}>דחייה</Button>
                  </span>
                </RowBox>
              ))}
            </Section>
          )}
          {f.lists.friends.length === 0 ? (
            <EmptyState icon={<Users />} title="עוד אין חברים" hint="חפשו חבר לפי שם המשתמש שלו ושלחו לו בקשה. אפשר להמשיך ללמוד לבד, והחשבון שלכם שומר את ההתקדמות בכל מקרה." action={<Button icon={<UserPlus className="size-4" aria-hidden="true" />} onClick={() => setAdding(true)}>הוספת חבר</Button>} />
          ) : (
            <>
              <ConversationRows
                f={f}
                sub={about}
                more={(id) => (
                  <button type="button" onClick={() => setPicked(id)} aria-label={`עוד על ${displayName(f.people.get(id))}`} className="grid size-touch shrink-0 place-items-center border-0 bg-transparent text-t2">
                    <MoreVertical aria-hidden="true" className="size-5" />
                  </button>
                )}
              />
              <ThisWeek f={f} />
            </>
          )}
          {f.lists.outgoing.length > 0 && (
            <Section id="sent" title="בקשות ששלחת">
              {f.lists.outgoing.map((r) => (
                <RowBox key={r.id} className="flex-wrap justify-between">
                  <PersonLine person={f.people.get(r.addressee)} trailing={<Badge>ממתין לאישור</Badge>} />
                  <Button size="sm" variant="quiet" loading={busy === r.id} onClick={() => void act(r.id, () => deleteFriendship(r.id), 'הבקשה בוטלה')}>ביטול</Button>
                </RowBox>
              ))}
            </Section>
          )}
        </div>
      )}
      <Sheet open={adding} onOpenChange={setAdding} title="הוספת חבר" description="מקלידים את שם המשתמש (אותיות לועזיות, ספרות וקו תחתון). אין חיפוש לפי מייל, כי אין מיילים באתר." detents={['full']}>
        <AddFriend f={f} busy={busy} act={act} />
      </Sheet>
      <Sheet open={Boolean(person)} onOpenChange={(o) => !o && setPicked(null)} title={person ? displayName(person) : 'חבר'} hideTitle detents={['half', 'full']}>
        {person && picked && (
          <div className="grid gap-3">
            <PersonLine person={person} trailing={<Chip className="ms-auto" tone={tier === 'all' ? 'ok' : tier === 'summary' ? 'level' : 'neutral'}>{TIER_HE[tier]}</Chip>} />
            <div className="grid grid-cols-3 gap-2">
              <AppLink to={`/friends/chat/${person.username}`} className={link}><MessageCircle aria-hidden="true" className="size-4" />הודעה</AppLink>
              <AppLink to={`/friends/challenges?to=${person.username}`} className={link}><Swords aria-hidden="true" className="size-4" />לאתגר</AppLink>
              <AppLink to={`/friends/compare/${person.username}`} className={link}><ChartNoAxesColumn aria-hidden="true" className="size-4" />להשוות</AppLink>
            </div>
            <StatStrip
              label="המספרים של החבר"
              items={[
                { icon: <Flame />, value: a ? streakOf(picked) : '–', label: 'ימי רצף' },
                { icon: <BookOpen />, value: a ? a.lessons : '–', label: 'שיעורים' },
                { icon: <Target />, value: a ? a.problems : '–', label: 'תרגילים' },
                { icon: <Star />, value: a ? a.points.toLocaleString('en-US') : '–', label: 'נקודות' },
              ]}
            />
            <Activity friendId={picked} f={f} tier={tier} />
            {row && (
              <Button variant="quiet" loading={busy === row.id} icon={<UserMinus className="size-4" aria-hidden="true" />} onClick={() => void act(row.id, () => deleteFriendship(row.id), 'החבר הוסר').then(() => setPicked(null))}>
                הסרה מהחברים
              </Button>
            )}
          </div>
        )}
      </Sheet>
    </SocialPage>
  );
}

/** This week's points of me and my friends, as rows; the whole board is one tap away. */
function ThisWeek({ f }: { f: Friends }) {
  const [now] = useState(() => new Date());
  const ids = f.me ? [f.me, ...f.lists.friends.filter((id) => f.visibility.has(id))] : [];
  const monday = mondayOf(now);
  const q = useQuery(`board:${ids.join(',')}:week:${monday}:${f.status}`, () => loadWeek(ids, monday));
  if (q.status !== 'ready' || !f.me) return null;
  const board = buildBoard(q.value, ids, f.me);
  return (
    <section aria-label="השבוע" className="grid gap-2">
      <div className="flex min-h-9 items-center justify-between gap-2">
        <h2 className="m-0 text-lg font-semibold">השבוע</h2>
        <AppLink to="/friends/board" className="hit-area text-sm font-semibold text-pri-ink no-underline">לוח המובילים</AppLink>
      </div>
      <ol className="m-0 list-none overflow-hidden rounded-lg border border-bd bg-s1 p-0">
        {board.map((r) => (
          <li key={r.user_id} aria-current={r.me ? 'true' : undefined} className={cn('flex min-h-12 items-center gap-3 border-t border-bd px-3 first:border-t-0', r.me && 'bg-pri-s')}>
            <b className="w-5 text-center tabular-nums">{r.rank}</b>
            <Avatar person={f.people.get(r.user_id)} size="sm" />
            <span className="min-w-0 flex-1 truncate text-md font-semibold">{displayName(f.people.get(r.user_id))}</span>
            <span className="text-sm text-t2">{r.points.toLocaleString('en-US')} נקודות</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
