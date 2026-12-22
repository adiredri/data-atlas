import { useMemo, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router';
import { BookOpen, Layers, ListChecks, Search, Target } from 'lucide-react';
import { cn } from '@/ui/cn';
import { AppLink, Button, Chip, EmptyState, IsoNode, SkeletonBlock, normalize, useDevice, usePhone } from '@/ui';
import { Panel as UiPanel } from '@/ui/Panel';
import { CardRow } from '@/ui/IconCard';
import { BoxGrid } from '@/ui/BoxGrid';
import { NavTile, type Tone } from '@/ui/shell/Nav';
import HandsetBank from './HandsetBank';
import { InterviewShell } from './InterviewShell';
import { AreaPage, INTERVIEW_NAV, Panel, Section } from '@/features/progress/Frame';
import { useIndex, useInterviewMeta, useQuestions, useRoleChoice, useRoles } from '@/features/progress/hooks';
import { RolePicker } from '@/features/progress/parts';
import { LEVEL_LABEL } from './QuestionView';

/** The question bank with filters: round, level, "only my role", and a text search. Lesson interview questions follow below. */
export default function BankPage() {
  const device = useDevice();
  const handset = usePhone();
  if (handset) return <HandsetBank />;
  return device === 'phone' ? (
    <BankPhone />
  ) : (
    <InterviewShell title="בנק שאלות" lead="סננו לפי סבב, רמה ותפקיד, פתחו שאלה וענו לפני שאתם מציצים בתשובה." active="bank">
      <BankLanding />
    </InterviewShell>
  );
}

const ROUND_TONES: Tone[] = ['indigo', 'orange', 'green', 'pink', 'blue', 'purple', 'teal', 'red'];

/** a number card with a colour tile (round 9, F3: the bank's four summary cards in the mockup) */
function BankStat({ icon, tone, value, label }: { icon: ReactNode; tone: Tone; value: ReactNode; label: string }) {
  return (
    <div className="flex h-full min-w-0 flex-col items-center justify-center gap-1.5 rounded-lg border border-bd bg-s1 px-3 py-3.5 text-center shadow-1">
      <NavTile tone={tone} className="size-9 rounded-full [&_svg]:size-4.5">
        {icon}
      </NavTile>
      <b dir="ltr" className="text-2xl leading-none font-semibold text-t1 tabular-nums">
        {value}
      </b>
      <span className="text-sm leading-tight text-t2">{label}</span>
    </div>
  );
}

/** the content before a question is picked: how it works, and the interview question that ends each lesson (round 4, W3) */
function BankLanding() {
  const [params] = useSearchParams();
  const index = useIndex();
  const bank = useQuestions();
  const meta = useInterviewMeta();
  const q = normalize(params.get('q') ?? '');
  const lessonQs = useMemo(() => {
    if (index.status !== 'ready') return [];
    return index.data.lessons.filter((l) => l.interview_q && (!q || normalize(`${l.interview_q} ${l.title_he}`).includes(q)));
  }, [index, q]);
  const byRound = useMemo(() => {
    const m = new Map<string, number>();
    if (bank.status === 'ready') for (const x of bank.data) m.set(x.round, (m.get(x.round) ?? 0) + 1);
    return m;
  }, [bank]);
  const rounds = meta.status === 'ready' ? meta.data.rounds.filter((r) => (byRound.get(r.id) ?? 0) > 0) : [];
  return (
    <div className="grid min-w-0 content-start gap-4">
      <CardRow cols={4} label="הבנק במספרים">
        <BankStat icon={<ListChecks />} tone="pink" value={bank.status === 'ready' ? bank.data.length : '·'} label="שאלות בבנק" />
        <BankStat icon={<Layers />} tone="indigo" value={rounds.length || '·'} label="סבבים" />
        <BankStat icon={<BookOpen />} tone="green" value={index.status === 'ready' ? lessonQs.length : '·'} label="שאלות מהשיעורים" />
        <BankStat icon={<Target />} tone="orange" value="5" label="רמות קושי" />
      </CardRow>
      {rounds.length > 0 && (
        <UiPanel title="שאלות לפי סבב" icon={<Layers />} info="בחרו שאלה מהרשימה בצד, או היכנסו לסבב כדי לראות רק את שאלותיו. הסינון נשאר כשעוברים בין שאלות." infoLabel="איך עובד הבנק">
          <BoxGrid cols={3} min="13rem" equal className="gap-2.5">
            {rounds.map((r, i) => (
              <AppLink
                key={r.id}
                to={`/interview/bank?round=${r.id}`}
                className="flex min-w-0 items-center gap-2.5 rounded-md border border-bd bg-s1 px-3 py-2.5 text-sm text-t1 no-underline transition-colors hover:bg-fill-2"
              >
                <NavTile tone={ROUND_TONES[i % ROUND_TONES.length] ?? 'indigo'} className="size-7 rounded-sm [&_svg]:size-4">
                  <Layers />
                </NavTile>
                <b className="min-w-0 flex-1 truncate font-semibold">
                  <IsoNode>{r.he}</IsoNode>
                </b>
                <span className="shrink-0 text-xs text-t2 tabular-nums">{byRound.get(r.id)}</span>
              </AppLink>
            ))}
          </BoxGrid>
        </UiPanel>
      )}
      {lessonQs.length > 0 && (
        <UiPanel title={`שאלות מתוך השיעורים (${lessonQs.length})`} icon={<BookOpen />} info="בסוף כל שיעור יש שאלה בסגנון ראיון, עם תשובה ומחוון. כל השיעורים שסיימתם נכנסים גם לחזרות." infoLabel="על שאלות השיעורים">
          <BoxGrid cols={2} min="20rem" className="gap-1">
            {lessonQs.slice(0, 40).map((l) => (
              <AppLink key={l.id} to={`/lesson/${l.id}`} className={cn('grid gap-0.5 rounded-md p-2 text-t1 no-underline hover:bg-fill-2')}>
                <span className="text-xs text-t2">
                  <IsoNode>{l.title_he}</IsoNode>
                </span>
                <span className="text-sm font-semibold">
                  <IsoNode>{l.interview_q}</IsoNode>
                </span>
              </AppLink>
            ))}
          </BoxGrid>
        </UiPanel>
      )}
    </div>
  );
}

function BankPhone() {
  const [params, setParams] = useSearchParams();
  const bank = useQuestions();
  const meta = useInterviewMeta();
  const roles = useRoles();
  const index = useIndex();
  const [roleId, setRoleId] = useRoleChoice();
  const [text, setText] = useState('');
  const round = params.get('round') ?? '';
  const level = Number(params.get('level') ?? 0);
  const mine = params.get('mine') !== '0';
  const set = (k: string, v: string) =>
    setParams(
      (p) => {
        const n = new URLSearchParams(p);
        if (v) n.set(k, v);
        else n.delete(k);
        return n;
      },
      { replace: true },
    );

  const list = useMemo(() => {
    if (bank.status !== 'ready') return [];
    const q = normalize(text);
    const depth = new Map((meta.status === 'ready' ? meta.data.rounds : []).map((r) => [r.id, r.depth[roleId] ?? 0]));
    return bank.data
      .filter((x) => (!round || x.round === round) && (!level || x.level === level))
      .filter((x) => !mine || (depth.size === 0 ? true : (depth.get(x.round) ?? 0) > 0) && (!x.roles || x.roles.includes(roleId)))
      .filter((x) => !q || normalize(`${x.q} ${x.model_answer}`).includes(q))
      .sort((a, b) => a.level - b.level || a.id.localeCompare(b.id));
  }, [bank, meta, roleId, round, level, mine, text]);

  const rounds = meta.status === 'ready' ? meta.data.rounds : [];
  // "only my role" is on by default, so it is not an active filter by itself; the rest are
  const filtered = round !== '' || level !== 0 || text.trim() !== '' || !mine;
  const clear = () => {
    setText('');
    setParams(new URLSearchParams(), { replace: true });
  };
  const lessonQs = useMemo(() => {
    if (index.status !== 'ready') return [];
    const q = normalize(text);
    return index.data.lessons.filter((l) => l.interview_q && (!q || normalize(`${l.interview_q} ${l.title_he}`).includes(q)));
  }, [index, text]);

  let body;
  if (bank.status === 'error') body = <EmptyState icon={<Search />} title="לא הצלחנו לטעון את הבנק" hint="בדקו את החיבור ונסו שוב." />;
  else if (bank.status === 'loading') body = <SkeletonBlock lines={6} />;
  else
    body = (
      <>
        <Section id="bank" title={`${list.length} שאלות`}>
          {list.length === 0 ? (
            <div className="grid justify-items-start gap-3">
              <p className="text-sm text-t2">אין שאלות שמתאימות לסינון. נסו להסיר מסנן.</p>
              {filtered && (
                <Button variant="secondary" onClick={clear}>
                  נקה סינון
                </Button>
              )}
            </div>
          ) : (
            <ul className="grid-auto m-0 list-none gap-3 p-0 card-xl">
              {list.map((x) => (
                <li key={x.id}>
                  <AppLink to={`/interview/q/${x.id}`} className="motion-state grid h-full content-start gap-2.5 rounded-lg border border-bd bg-s1 p-4 text-t1 no-underline hover:shadow-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <Chip>{rounds.find((r) => r.id === x.round)?.he ?? x.round}</Chip>
                      <Chip tone="level">{LEVEL_LABEL[x.level]}</Chip>
                    </span>
                    <span className="text-md font-semibold leading-snug">
                      <IsoNode>{x.q}</IsoNode>
                    </span>
                  </AppLink>
                </li>
              ))}
            </ul>
          )}
        </Section>
        {lessonQs.length > 0 && (
          <Section id="lessons" title={`שאלות מתוך השיעורים (${lessonQs.length})`} hint="בסוף כל שיעור יש שאלה בסגנון ראיון, עם תשובה ומחוון. כל השיעורים שסיימתם נכנסים גם לחזרות.">
            <ul className="grid-auto m-0 list-none gap-3 p-0 card-xl">
              {lessonQs.slice(0, 40).map((l) => (
                <li key={l.id}>
                  <AppLink to={`/lesson/${l.id}`} className="grid h-full gap-1 rounded-lg border border-bd bg-s1 p-3 text-t1 no-underline hover:shadow-1">
                    <span className="text-xs text-t2">
                      <IsoNode>{l.title_he}</IsoNode>
                    </span>
                    <span className="text-sm font-semibold">
                      <IsoNode>{l.interview_q}</IsoNode>
                    </span>
                  </AppLink>
                </li>
              ))}
            </ul>
          </Section>
        )}
      </>
    );

  return (
    <AreaPage title="בנק שאלות" lead="סננו לפי סבב, רמה ותפקיד, פתחו שאלה וענו לפני שאתם מציצים בתשובה." nav={INTERVIEW_NAV} navLabel="דפי חדר הראיונות">
      <Panel className="lg:flex lg:flex-wrap lg:items-end lg:gap-x-4 lg:gap-y-3">
        {roles.status === 'ready' && (
          <div className="grid gap-1 text-sm font-semibold">
            <span className="max-lg:hidden">תפקיד</span>
            <RolePicker variant="menu" roles={roles.data.roles} value={roleId} onChange={setRoleId} />
          </div>
        )}
        <label className="grid gap-1 text-sm font-semibold lg:w-52">
          סבב
          <select value={round} onChange={(e) => set('round', e.target.value)} className="h-touch rounded-md border border-bd bg-s2 px-2 text-base font-normal lg:h-ctl">
            <option value="">כל הסבבים</option>
            {rounds.map((r) => (
              <option key={r.id} value={r.id}>
                {r.he}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-sm font-semibold lg:w-44">
          רמה
          <select value={level || ''} onChange={(e) => set('level', e.target.value)} className="h-touch rounded-md border border-bd bg-s2 px-2 text-base font-normal lg:h-ctl">
            <option value="">כל הרמות</option>
            {[1, 2, 3, 4, 5].map((n) => (
              <option key={n} value={n}>
                {LEVEL_LABEL[n]}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-sm font-semibold lg:min-w-56 lg:max-w-find lg:flex-1">
          חיפוש
          <input value={text} onChange={(e) => setText(e.target.value)} className="h-touch rounded-md border border-bd bg-s2 px-3 text-base font-normal lg:h-ctl" placeholder="מילה מהשאלה או מהתשובה" />
        </label>
        <label className="flex min-h-touch items-center gap-2 text-sm lg:min-h-ctl">
          <input type="checkbox" className="size-4" checked={mine} onChange={(e) => set('mine', e.target.checked ? '' : '0')} />
          רק מה שרלוונטי לתפקיד שבחרתי
        </label>
        {filtered && list.length > 0 && (
          <Button variant="quiet" size="sm" onClick={clear}>
            נקה סינון
          </Button>
        )}
      </Panel>
      {body}
    </AreaPage>
  );
}
