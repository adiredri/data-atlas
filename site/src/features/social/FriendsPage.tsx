import { useMemo, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router';
import { Check, MessageCircle, Search, Swords, UserMinus, UserPlus, Users, X } from 'lucide-react';
import { AppLink, Badge, Button, Chip, EmptyState, IconButton, SearchField, SkeletonBlock, cn, normalize, useDevice, useToast } from '@/ui';
import { Panel as Card } from '@/ui/Panel';
import { acceptFriend, deleteFriendship, errorText, loadFriendActivity, requestFriend, searchPeople } from './api';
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
  if (device !== 'phone') return <FriendsWindow f={f} />;
  return (
    <SocialPage narrow title="חברים" lead="לימוד עם חברים הוא אופציה. כל חבר רואה רק מה שהגדרת בפרטיות, וההגנה על זה נאכפת במסד הנתונים עצמו.">
      {f.status === 'loading' ? <SkeletonBlock lines={5} /> : f.status === 'failed' ? <EmptyState icon={<Users />} title="לא הצלחנו לטעון את החברים" hint="בדקו את החיבור ונסו שוב." action={<Button onClick={f.reload}>נסה שוב</Button>} /> : <Body f={f} />}
    </SocialPage>
  );
}


const FILTERS = [
  { id: 'all', label: 'כולם' },
  { id: 'online', label: 'פעילים עכשיו' },
  { id: 'requests', label: 'בקשות' },
] as const;

/** Desktop: a filter row on top, the friends as the list in the side menu, and the chosen friend's card in the content container. */
function FriendsWindow({ f }: { f: Friends }) {
  const { show: toast } = useToast();
  const [params] = useSearchParams();
  const [text, setText] = useState('');
  const [filter, setFilter] = useState<(typeof FILTERS)[number]['id']>('all');
  const [busy, setBusy] = useState<string | null>(null);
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
  const q = normalize(text);
  const shown = useMemo(
    () => f.lists.friends.filter((id) => (!q || normalize(displayName(f.people.get(id)) + ' ' + (f.people.get(id)?.username ?? '')).includes(q)) && (filter !== 'online' || online(id))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [f.lists.friends, f.people, q, filter, activity],
  );
  const selectedName = params.get('f');
  const selected = shown.find((id) => f.people.get(id)?.username === selectedName) ?? (filter === 'requests' ? undefined : shown[0]);
  const person = selected ? f.people.get(selected) : undefined;
  const byFriend = (id: string): FriendshipRow | undefined => f.rows.find((r) => r.status === 'accepted' && otherSide(r, f.me ?? '') === id);
  const showRequests = filter === 'requests' || !person;

  const filters = (
    <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2 p-1">
      <SearchField value={text} onChange={setText} label="חיפוש חבר" placeholder="שם או שם משתמש" className="max-w-none" />
      <div role="group" aria-label="סינון חברים" className="flex flex-wrap gap-1.5">
        {FILTERS.map((x) => (
          <button
            key={x.id}
            type="button"
            aria-pressed={filter === x.id}
            onClick={() => setFilter(x.id)}
            className={cn(
              'motion-spring min-h-ctl-sm shrink-0 rounded-full border px-3 text-sm font-semibold transition-colors',
              filter === x.id ? 'border-transparent bg-pri-s text-pri-ink ring-2 ring-inset ring-pri' : 'border-bd bg-s1 text-t2 hover:text-t1',
            )}
          >
            {x.label}
            {x.id === 'requests' && f.lists.incoming.length > 0 ? ` (${f.lists.incoming.length})` : ''}
          </button>
        ))}
      </div>
    </div>
  );
  const side = (
    <>
      <p role="status" className="m-0 flex items-center gap-2 border-y border-bd px-4 py-2 text-sm text-t2 tabular-nums">{shown.length} חברים</p>
      <ul className="m-0 grid list-none grid-cols-[minmax(0,1fr)] gap-0.5 p-2" aria-label="החברים שלי">
        {shown.map((id) => {
          const p = f.people.get(id);
          const a = info(id);
          const on = id === selected && filter !== 'requests';
          return (
            <li key={id}>
              <AppLink
                to={`/friends?f=${p?.username ?? ''}`}
                onClick={() => filter === 'requests' && setFilter('all')}
                aria-current={on ? 'page' : undefined}
                className={cn('motion-state flex min-h-ctl min-w-0 items-center rounded-md px-2.5 py-2 no-underline transition-colors', on ? 'bg-pri-s sel-mark' : 'hover:bg-fill-2')}
              >
                <PersonLine avatarSize="lg" person={p} {...(a ? { presence: presenceOf(a.updatedAt, nowMs), ...(total ? { percent: percentDone(a.lessons, total) } : {}) } : {})} />
              </AppLink>
            </li>
          );
        })}
      </ul>
    </>
  );

  return (
    <SocialPage title="חברים" bare side={side} sideFilters={filters}>
      {f.status === 'loading' ? (
        <SkeletonBlock lines={5} />
      ) : f.status === 'failed' ? (
        <EmptyState icon={<Users />} title="לא הצלחנו לטעון את החברים" hint="בדקו את החיבור ונסו שוב." action={<Button onClick={f.reload}>נסו שוב</Button>} />
      ) : (
        <div className="grid items-start gap-4 p-1 xl:grid-cols-2">
          {person && filter !== 'requests' && (
            <Card
              className="xl:col-span-2"
              title={displayName(person)}
              icon={<Users />}
              info="הפרטיות של כל חבר נקבעת אצלו: פרטי, סיכום בלבד, או הכול. ההגנה נאכפת במסד הנתונים עצמו."
              infoLabel="עוד על פרטיות"
            >
              <div className="flex flex-wrap items-center gap-4">
                <Avatar person={person} size="xl" {...(selected && info(selected) ? { presence: online(selected) ? 'online' : 'offline' } : {})} />
                <div className="grid min-w-0 gap-1">
                  <b className="truncate text-xl">{displayName(person)}</b>
                  <span dir="ltr" className="text-start text-sm text-t2">@{person.username}</span>
                </div>
                <Chip tone={(f.visibility.get(selected!) ?? 'none') === 'all' ? 'ok' : f.visibility.get(selected!) === 'summary' ? 'level' : 'neutral'}>{TIER_HE[f.visibility.get(selected!) ?? 'none']}</Chip>
                <div className="ms-auto flex flex-wrap items-center gap-2">
                  <AppLink to={`/friends/chat/${person.username}`} className="no-underline"><Button size="sm" icon={<MessageCircle className="size-4" aria-hidden="true" />} tabIndex={-1}>צ׳אט</Button></AppLink>
                  <AppLink to={`/friends/compare/${person.username}`} className="no-underline"><Button size="sm" variant="secondary" icon={<Swords className="size-4" aria-hidden="true" />} tabIndex={-1}>ראש בראש</Button></AppLink>
                  {byFriend(selected!) && (
                    <IconButton label={`הסרת ${person.display_name} מהחברים`} loading={busy === byFriend(selected!)!.id} onClick={() => void act(byFriend(selected!)!.id, () => deleteFriendship(byFriend(selected!)!.id), 'החבר הוסר')}>
                      <UserMinus className="size-5" aria-hidden="true" />
                    </IconButton>
                  )}
                </div>
              </div>
              {info(selected!) && (
                <dl className="m-0 mt-4 grid grid-cols-3 gap-3 text-center">
                  {[
                    ['שיעורים', info(selected!)!.lessons],
                    ['מהמסלול', total ? `${percentDone(info(selected!)!.lessons, total)}%` : '–'],
                    ['סטטוס', online(selected!) ? 'פעיל עכשיו' : 'לא פעיל'],
                  ].map(([k, v]) => (
                    <div key={String(k)} className="grid gap-0.5 rounded-lg bg-fill-2 p-3">
                      <dd className="m-0 text-lg font-bold tabular-nums">{v}</dd>
                      <dt className="text-xs text-t2">{k}</dt>
                    </div>
                  ))}
                </dl>
              )}
            </Card>
          )}
          {(showRequests || f.lists.incoming.length > 0) && (
            <Card title="בקשות חברות" icon={<UserPlus />} className={cn(showRequests && f.lists.incoming.length === 0 && 'xl:col-span-1')}>
              {f.lists.incoming.length === 0 && f.lists.outgoing.length === 0 ? (
                <p className="m-0 text-sm text-t2">אין בקשות שממתינות.</p>
              ) : (
                <ul className="m-0 grid list-none gap-2 p-0">
                  {f.lists.incoming.map((r) => (
                    <li key={r.id} className="flex flex-wrap items-center justify-between gap-2">
                      <PersonLine person={f.people.get(r.requester)} />
                      <span className="flex gap-2">
                        <Button size="sm" icon={<Check className="size-4" aria-hidden="true" />} loading={busy === r.id} onClick={() => void act(r.id, () => acceptFriend(r.id), 'הבקשה אושרה')}>אישור</Button>
                        <Button size="sm" variant="secondary" icon={<X className="size-4" aria-hidden="true" />} onClick={() => void act(r.id, () => deleteFriendship(r.id))}>דחייה</Button>
                      </span>
                    </li>
                  ))}
                  {f.lists.outgoing.map((r) => (
                    <li key={r.id} className="flex flex-wrap items-center justify-between gap-2">
                      <PersonLine person={f.people.get(r.addressee)} trailing={<Badge>ממתין לאישור</Badge>} />
                      <Button size="sm" variant="quiet" loading={busy === r.id} onClick={() => void act(r.id, () => deleteFriendship(r.id), 'הבקשה בוטלה')}>ביטול</Button>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )}
          <Card title="הוספת חבר" icon={<UserPlus />} info="מקלידים את שם המשתמש (אותיות לועזיות, ספרות וקו תחתון). אין חיפוש לפי מייל, כי אין מיילים באתר." infoLabel="איך מחפשים חבר">
            <AddFriend f={f} busy={busy} act={act} />
          </Card>
          {f.lists.friends.length === 0 && <EmptyState icon={<Users />} title="עוד אין חברים" hint="חפשו חבר לפי שם המשתמש שלו ושלחו לו בקשה." />}
        </div>
      )}
    </SocialPage>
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
                <li key={id} className="flex items-center gap-2 rounded-2xl bg-s1 p-3 shadow-1">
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
