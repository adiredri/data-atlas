import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { BookOpen, Layers, ListChecks, SearchX } from 'lucide-react';
import { AppLink, Button, EmptyState, IsoNode, PhoneNavBar, SearchField, SkeletonBlock, normalize } from '@/ui';
import { FilterBar, FilterField, ToggleChip } from '@/ui/FilterBar';
import { HandsetList, HandsetRow } from '@/features/arena/HandsetRow';
import { useIndex, useInterviewMeta, useQuestions, useRoleChoice, useRoles } from '@/features/progress/hooks';
import { InterviewShell } from './InterviewShell';
import { LEVEL_LABEL } from './questionShared';

const PAGE = 30;
const LESSONS = 'lessons';

/** The question bank on a phone: topics first (the rounds), then the questions of one topic. A search looks in all of them. */
export default function HandsetBank() {
  const [params, setParams] = useSearchParams();
  const bank = useQuestions();
  const meta = useInterviewMeta();
  const roles = useRoles();
  const index = useIndex();
  const [roleId, setRoleId] = useRoleChoice();
  const [more, setMore] = useState({ key: '', n: PAGE });
  const text = params.get('q') ?? '';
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

  const rounds = useMemo(() => (meta.status === 'ready' ? meta.data.rounds : []), [meta]);
  const q = normalize(text);
  const matching = useMemo(() => {
    if (bank.status !== 'ready') return [];
    const depth = new Map(rounds.map((r) => [r.id, r.depth[roleId] ?? 0]));
    return bank.data
      .filter((x) => !level || x.level === level)
      .filter((x) => !mine || ((depth.size === 0 ? true : (depth.get(x.round) ?? 0) > 0) && (!x.roles || x.roles.includes(roleId))))
      .filter((x) => !q || normalize(`${x.q} ${x.model_answer}`).includes(q))
      .sort((a, b) => a.level - b.level || a.id.localeCompare(b.id));
  }, [bank, rounds, roleId, level, mine, q]);
  const lessonQs = useMemo(
    () => (index.status === 'ready' ? index.data.lessons.filter((l) => l.interview_q && (!q || normalize(`${l.interview_q} ${l.title_he}`).includes(q))) : []),
    [index, q],
  );

  const fromLessons = round === LESSONS;
  const topics = !round && !q && !level && params.get('all') !== '1';
  const list = fromLessons ? [] : matching.filter((x) => !round || x.round === round);
  const current = rounds.find((r) => r.id === round);
  const total = fromLessons ? lessonQs.length : list.length;
  const key = params.toString();
  const limit = more.key === key ? more.n : PAGE;
  const active = [round !== '', level !== 0, !mine].filter(Boolean).length;
  const clear = () => setParams(new URLSearchParams(), { replace: true });
  const title = fromLessons ? 'שאלות מהשיעורים' : (current?.he ?? 'בנק שאלות');
  const keep = key ? `?${key}` : '';

  const nav = topics ? undefined : <PhoneNavBar title={title} heading to="/interview/bank" backLabel="לכל הנושאים" />;

  let body;
  if (bank.status === 'error') body = <EmptyState icon={<SearchX />} title="לא הצלחנו לטעון את הבנק" hint="בדקו את החיבור ונסו שוב." />;
  else if (bank.status === 'loading') body = <SkeletonBlock lines={6} />;
  else if (topics)
    body = (
      <HandsetList>
        <HandsetRow icon={<ListChecks aria-hidden="true" />} title="כל השאלות" sub={`${matching.length} שאלות`} to="/interview/bank?all=1" />
        {rounds.map((r) => {
          const n = matching.filter((x) => x.round === r.id).length;
          return n > 0 ? <HandsetRow key={r.id} icon={<Layers aria-hidden="true" />} title={<IsoNode>{r.he}</IsoNode>} sub={`${n} שאלות`} to={`/interview/bank?round=${r.id}`} /> : null;
        })}
        {lessonQs.length > 0 && <HandsetRow icon={<BookOpen aria-hidden="true" />} title="שאלות מהשיעורים" sub={`${lessonQs.length} שאלות`} to={`/interview/bank?round=${LESSONS}`} />}
      </HandsetList>
    );
  else if (total === 0)
    body = <EmptyState icon={<SearchX />} title="אין שאלות שמתאימות לסינון" hint="נסו להסיר מסנן." action={<Button onClick={clear}>נקה סינון</Button>} />;
  else
    body = (
      <>
        {current && (
          <p className="m-0 text-sm text-t2">
            <IsoNode>{current.asks}</IsoNode>
            {current.link && (
              <>
                {' '}
                <AppLink to={current.link} className="font-semibold text-pri-ink">
                  <IsoNode>{current.practice}</IsoNode>
                </AppLink>
              </>
            )}
          </p>
        )}
        <HandsetList>
          {fromLessons
            ? lessonQs.slice(0, limit).map((l) => <HandsetRow key={l.id} title={<IsoNode>{l.interview_q}</IsoNode>} sub={<IsoNode>{l.title_he}</IsoNode>} to={`/lesson/${l.id}`} />)
            : list.slice(0, limit).map((x) => (
                <HandsetRow key={x.id} title={<IsoNode>{x.q}</IsoNode>} sub={`${rounds.find((r) => r.id === x.round)?.he ?? x.round} · ${LEVEL_LABEL[x.level]}`} to={`/interview/q/${x.id}${keep}`} />
              ))}
        </HandsetList>
        {total > limit && (
          <Button variant="secondary" className="justify-self-center" onClick={() => setMore({ key, n: limit + PAGE })}>
            הצג עוד ({total - limit})
          </Button>
        )}
      </>
    );

  return (
    <InterviewShell title="בנק שאלות" active="bank" phoneBar={nav}>
      <FilterBar
        id="interview"
        label="סינון שאלות"
        count={active}
        onClear={clear}
        showLabel={`הצגת ${topics ? matching.length : total} שאלות`}
        search={<SearchField value={text} onChange={(v) => set('q', v)} label="חיפוש שאלה" placeholder={`חיפוש ב-${matching.length} שאלות`} />}
      >
        {roles.status === 'ready' && (
          <FilterField label="תפקיד">
            {roles.data.roles.map((r) => (
              <ToggleChip key={r.id} pressed={r.id === roleId} onPressedChange={() => setRoleId(r.id)}>
                {r.he}
              </ToggleChip>
            ))}
          </FilterField>
        )}
        <FilterField label="סבב">
          <ToggleChip pressed={round === ''} onPressedChange={() => set('round', '')}>
            כל הסבבים
          </ToggleChip>
          {rounds.map((r) => (
            <ToggleChip key={r.id} pressed={round === r.id} onPressedChange={(on) => set('round', on ? r.id : '')}>
              {r.he}
            </ToggleChip>
          ))}
        </FilterField>
        <FilterField label="רמה">
          {[0, 1, 2, 3, 4, 5].map((n) => (
            <ToggleChip key={n} pressed={level === n} onPressedChange={() => set('level', n ? String(n) : '')}>
              {n ? LEVEL_LABEL[n] : 'כל הרמות'}
            </ToggleChip>
          ))}
        </FilterField>
        <FilterField label="תפקיד שבחרתי">
          <ToggleChip pressed={mine} onPressedChange={(v) => set('mine', v ? '' : '0')}>
            רק מה שרלוונטי לתפקיד
          </ToggleChip>
        </FilterField>
      </FilterBar>
      {body}
    </InterviewShell>
  );
}
