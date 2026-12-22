import { useMemo, type ReactNode } from 'react';
import { useLocation, useSearchParams } from 'react-router';
import { BookOpen, ChartColumn, CircleHelp, Code2, Mic, UserRound } from 'lucide-react';
import { AppLink, Page, PhoneNavBar, normalize, useDevice, usePhone } from '@/ui';
import { cn } from '@/ui/cn';
import { FilterBar, FilterField, ToggleChip } from '@/ui/FilterBar';
import { ListRail, RailPane, type RailItem } from '@/ui/ListRail';
import { FilterSelect } from '@/features/arena/FilterSelect';
import { AreaPage, INTERVIEW_NAV } from '@/features/progress/Frame';
import { useInterviewMeta, useQuestions, useRoleChoice, useRoles } from '@/features/progress/hooks';
import { LEVEL_LABEL } from './QuestionView';

export type InterviewPart = 'overview' | 'mock' | 'stories' | 'bank' | 'question';

/**
 * The interview room (round 8, T3): from 1024px the overview, the question bank, the mock interview and the project story are ONE
 * window. The questions are the list rail (with its own search), the filters (role, round, level, "only my role") are a thin bar
 * above the content, and the four places are a segmented row on top of the content, which is one white pane. A question opens
 * as a chat with the interviewer. The filters live in the address, which the question links keep. An iPad in portrait keeps the
 * stacked pages; on a phone (ADR 0038) the title in the bar lists the four places.
 */
export function InterviewShell({ title, lead, active, children, phoneBar }: { title: string; lead?: string; active: InterviewPart; children: ReactNode; /** a phone only: replaces the bar that lists the four places */ phoneBar?: ReactNode }) {
  const device = useDevice();
  const handset = usePhone();
  if (handset)
    return (
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-3">
        {phoneBar ?? <PhoneNavBar title={title} heading to="/more" sections={TABS.map((t) => ({ to: t.to, label: t.label, ...SECTION[t.id], current: t.id === active }))} />}
        {children}
      </div>
    );
  if (device === 'phone')
    return (
      <AreaPage title={title} {...(lead ? { lead } : {})} nav={INTERVIEW_NAV} navLabel="דפי חדר הראיונות">
        {children}
      </AreaPage>
    );
  return (
    <Page kind="split" className="pb-6 lg:pb-0">
      <h1 className="sr-only">{title}</h1>
      <Window active={active}>{children}</Window>
    </Page>
  );
}

/** the rounds that are about people and stories, not about a tool: their questions get the person icon */
const PEOPLE_ROUNDS = new Set(['behavioral', 'management', 'stakeholders', 'head-of-data']);

const TABS: Array<{ id: InterviewPart; label: string; to: string }> = [
  { id: 'overview', label: 'סקירה', to: '/interview' },
  { id: 'bank', label: 'בנק שאלות', to: '/interview/bank' },
  { id: 'mock', label: 'ראיון מדומה', to: '/interview/mock' },
  { id: 'stories', label: 'הפרויקט כסיפור', to: '/interview/stories' },
];

const SECTION: Partial<Record<InterviewPart, { hint: string; icon: ReactNode }>> = {
  overview: { hint: 'מוכנות לתפקיד', icon: <ChartColumn aria-hidden="true" /> },
  bank: { hint: 'שאלות עם תשובה לדוגמה', icon: <CircleHelp aria-hidden="true" /> },
  mock: { hint: '45 דקות, שלושה שלבים', icon: <Mic aria-hidden="true" /> },
  stories: { hint: 'איך לספר עליו בראיון', icon: <BookOpen aria-hidden="true" /> },
};

/** the four places of the interview room as one segmented row on top of the content (round 8, T3) */
function InterviewTabs({ active }: { active: InterviewPart }) {
  return (
    <div className="mb-4 flex min-w-0 justify-center">
    <nav aria-label="חלקי חדר הראיונות" className="scroll-x inline-flex max-w-full gap-0.5 overflow-x-auto rounded-md bg-fill p-0.75">
      {TABS.map((t) => (
        <AppLink
          key={t.id}
          to={t.to}
          aria-current={t.id === active ? 'page' : undefined}
          className={cn(
            'motion-state grid h-7 place-items-center rounded-sm px-3 text-sm whitespace-nowrap no-underline transition-colors',
            t.id === active ? 'bg-s1 font-semibold text-t1 shadow-2' : 'font-medium text-t2 hover:text-t1',
          )}
        >
          {t.label}
        </AppLink>
      ))}
    </nav>
    </div>
  );
}

function Window({ active, children }: { active: InterviewPart; children: ReactNode }) {
  const bank = useQuestions();
  const meta = useInterviewMeta();
  const roles = useRoles();
  const [roleId, setRoleId] = useRoleChoice();
  const [params, setParams] = useSearchParams();
  const { pathname } = useLocation();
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
  const rounds = meta.status === 'ready' ? meta.data.rounds : [];
  const q = normalize(text);
  const list = useMemo(() => {
    if (bank.status !== 'ready') return [];
    const depth = new Map(rounds.map((r) => [r.id, r.depth[roleId] ?? 0]));
    return bank.data
      .filter((x) => (!round || x.round === round) && (!level || x.level === level))
      .filter((x) => !mine || ((depth.size === 0 ? true : (depth.get(x.round) ?? 0) > 0) && (!x.roles || x.roles.includes(roleId))))
      .filter((x) => !q || normalize(`${x.q} ${x.model_answer}`).includes(q))
      .sort((a, b) => a.level - b.level || a.id.localeCompare(b.id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bank, meta, roleId, round, level, mine, q]);
  const keep = params.toString() ? `?${params.toString()}` : '';
  const set1 = (round !== '' ? 1 : 0) + (level !== 0 ? 1 : 0) + (text.trim() !== '' ? 1 : 0) + (!mine ? 1 : 0);
  const clear = () => {
    setParams(new URLSearchParams(), { replace: true });
  };
  const currentQuestion = pathname.startsWith('/interview/q/') ? pathname.slice('/interview/q/'.length) : '';
  const count = bank.status === 'ready' ? `${list.length} שאלות` : 'טוען שאלות';

  const bar = (
    <FilterBar
      id="interview"
      label="סינון שאלות"
      count={set1}
      onClear={clear}
      summary={count}
      end={
        <span role="status" className="px-1 text-sm text-t2 tabular-nums">
          {count}
        </span>
      }
    >
      {roles.status === 'ready' && (
        <FilterField label="תפקיד">
          <FilterSelect
            label="תפקיד"
            value={roleId}
            className="max-w-56"
            onChange={setRoleId}
            options={roles.data.roles.map((r) => ({
              value: r.id,
              label: r.he,
            }))}
          />
        </FilterField>
      )}
      <FilterField label="סבב">
        <FilterSelect
          label="סבב"
          value={round}
          active={round !== ''}
          className="max-w-32"
          onChange={(v) => set('round', v)}
          options={[{ value: '', label: 'כל הסבבים' }, ...rounds.map((r) => ({ value: r.id, label: r.he }))]}
        />
      </FilterField>
      <FilterField label="רמה">
        <FilterSelect
          label="רמה"
          value={String(level)}
          active={level !== 0}
          onChange={(v) => set('level', v === '0' ? '' : v)}
          options={[{ value: '0', label: 'כל הרמות' }, ...[1, 2, 3, 4, 5].map((n) => ({ value: String(n), label: LEVEL_LABEL[n] ?? '' }))]}
        />
      </FilterField>
      <ToggleChip pressed={mine} onPressedChange={(v) => set('mine', v ? '' : '0')}>
        רק מה שרלוונטי לתפקיד
      </ToggleChip>
    </FilterBar>
  );

  const items: RailItem[] = list.map((x) => {
    const people = PEOPLE_ROUNDS.has(x.round);
    return {
      id: x.id,
      label: x.q,
      sub: `${rounds.find((r) => r.id === x.round)?.he ?? x.round} · ${LEVEL_LABEL[x.level]}`,
      icon: people ? <UserRound /> : <Code2 />,
      tone: people ? 'pink' : 'indigo',
      to: `/interview/q/${x.id}${keep}`,
    };
  });

  const isQuestion = active === 'question';
  return (
    <RailPane
      contentLabel="תוכן חדר הראיונות"
      contentClassName={isQuestion ? 'flex flex-col overflow-hidden p-0 lg:overflow-hidden' : undefined}
      filters={bar}
      rail={
        <ListRail
          id="interview"
          label="שאלות ראיון"
          items={items}
          {...(currentQuestion ? { activeId: currentQuestion } : {})}
          searchable
          wrapLabels
          empty={bank.status === 'ready' ? 'אין שאלות שמתאימות לסינון. נסו להסיר מסנן.' : 'טוען שאלות'}
          width="18rem"
        />
      }
    >
      {!isQuestion && <InterviewTabs active={active} />}
      {children}
    </RailPane>
  );
}
