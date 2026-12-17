import { useState, type FormEvent } from 'react';
import { Check, MessageCircle, Search, Swords, UserMinus, UserPlus, Users, X } from 'lucide-react';
import { AppLink, Badge, Button, Chip, EmptyState, IconButton, SkeletonBlock, useToast } from '@/ui';
import { acceptFriend, deleteFriendship, errorText, loadFriendActivity, requestFriend, searchPeople } from './api';
import { useIndex } from '@/features/progress/hooks';
import { Field } from '@/features/account/fields';
import { PersonLine, Panel, Section, SocialPage } from './Frame';
import { useFriends, useQuery, type Friends } from './hooks';
import { isUsernameQuery, normalizeUsername, otherSide, percentDone, presenceOf, relationOf, type Relation } from './lib/friends';
import type { FriendshipRow, Person } from './types';

const TIER_HE = { all: 'רואה הכול', summary: 'רואה סיכום', none: 'פרטי' } as const;

export default function FriendsPage() {
  const f = useFriends();
  return (
    <SocialPage narrow title="חברים" lead="לימוד עם חברים הוא אופציה. כל חבר רואה רק מה שהגדרת בפרטיות, וההגנה על זה נאכפת במסד הנתונים עצמו.">
      {f.status === 'loading' ? <SkeletonBlock lines={5} /> : f.status === 'failed' ? <EmptyState icon={<Users />} title="לא הצלחנו לטעון את החברים" hint="בדקו את החיבור ונסו שוב." action={<Button onClick={f.reload}>נסה שוב</Button>} /> : <Body f={f} />}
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
