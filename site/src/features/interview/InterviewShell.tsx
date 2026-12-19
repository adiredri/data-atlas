import { useMemo, type ReactNode } from 'react';
import { useLocation, useSearchParams } from 'react-router';
import { Briefcase, Layers, LayoutDashboard, Mic, Notebook, SignalHigh, Timer } from 'lucide-react';
import { AppLink, IsoNode, Page, SearchField, normalize, useDevice } from '@/ui';
import { cn } from '@/ui/cn';
import { FilterGroup, InnerSideMenu, type SideItem } from '@/ui/InnerSideMenu';
import { WindowPane } from '@/ui/Panel';
import { SwitchRow } from '@/ui/SwitchRow';
import { AreaPage, INTERVIEW_NAV } from '@/features/progress/Frame';
import { useInterviewMeta, useQuestions, useRoleChoice, useRoles } from '@/features/progress/hooks';
import { RolePicker } from '@/features/progress/parts';
import { LEVEL_LABEL } from './QuestionView';

export type InterviewPart = 'overview' | 'mock' | 'stories' | 'bank' | 'question';

const pill = (on: boolean) =>
  cn(
    'motion-spring min-h-ctl-sm shrink-0 rounded-full border px-3 text-sm font-semibold transition-colors',
    on ? 'border-transparent bg-pri-s text-pri-ink ring-2 ring-inset ring-pri' : 'border-bd bg-s1 text-t2 hover:text-t1',
  );

/**
 * The interview room (round 4, W3): from 1024px the question bank, the mock interview and the project story are ONE window.
 * The side menu has the three places on top, then the filters (role, round, level, search, "only my role"), then the question
 * list; the content container holds whatever is chosen: the overview, a question to answer with an interviewer, the mock
 * interview or the story. The filters live in the address, which the question links keep. A phone keeps the old stacked pages.
 */
export function InterviewShell({
  title,
  lead,
  active,
  bare = true,
  children,
}: {
  title: string;
  lead?: string;
  active: InterviewPart;
  /** the content brings its own cards (overview, mock, story); a question sits on the content's own surface */
  bare?: boolean;
  children: ReactNode;
}) {
  const device = useDevice();
  if (device === 'phone')
    return (
      <AreaPage title={title} {...(lead ? { lead } : {})} nav={INTERVIEW_NAV} navLabel="דפי חדר הראיונות">
        {children}
      </AreaPage>
    );
  return (
    <Page kind="split" className="pb-6 lg:pb-0">
      <h1 className="sr-only">{title}</h1>
      <Window active={active} bare={bare}>
        {children}
      </Window>
    </Page>
  );
}

function Window({ active, bare, children }: { active: InterviewPart; bare: boolean; children: ReactNode }) {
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
  const dirty = round !== '' || level !== 0 || text.trim() !== '' || !mine;
  const clear = () => {
    setParams(new URLSearchParams(), { replace: true });
  };
  const currentQuestion = pathname.startsWith('/interview/q/') ? pathname.slice('/interview/q/'.length) : '';

  const items: SideItem[] = [
    { id: 'overview', label: 'סקירה והכנה', icon: <LayoutDashboard />, to: '/interview' },
    { id: 'mock', label: 'ראיון מדומה של 45 דקות', icon: <Timer />, to: '/interview/mock' },
    { id: 'stories', label: 'הפרויקט כסיפור', icon: <Notebook />, to: '/interview/stories' },
  ];
  const activeId = active === 'overview' || active === 'mock' || active === 'stories' ? active : '';

  return (
    <WindowPane
      bare={bare}
      contentLabel="תוכן חדר הראיונות"
      contentClassName={bare ? 'p-1 [scrollbar-gutter:stable]' : undefined}
      menu={
        <InnerSideMenu
          id="interview"
          label="חדר ראיונות"
          width="24rem"
          items={items}
          activeId={activeId}
          filters={
            <>
              <div className="p-1">
                <SearchField value={text} onChange={(v) => set('q', v)} label="חיפוש שאלה" placeholder="מילה מהשאלה או מהתשובה" className="max-w-none" />
              </div>
              {roles.status === 'ready' && (
                <FilterGroup title="תפקיד" icon={<Briefcase />} defaultOpen>
                  <RolePicker variant="menu" roles={roles.data.roles} value={roleId} onChange={setRoleId} />
                  <SwitchRow id="iv-mine" label="רק מה שרלוונטי לתפקיד" checked={mine} onCheckedChange={(v) => set('mine', v ? '' : '0')} />
                </FilterGroup>
              )}
              <FilterGroup title="סבב" icon={<Layers />} count={round ? 1 : 0}>
                <div role="group" aria-label="סבב" className="flex flex-wrap gap-1.5">
                  {rounds.map((r) => (
                    <button key={r.id} type="button" aria-pressed={round === r.id} onClick={() => set('round', round === r.id ? '' : r.id)} className={pill(round === r.id)}>
                      {r.he}
                    </button>
                  ))}
                </div>
              </FilterGroup>
              <FilterGroup title="רמה" icon={<SignalHigh />} count={level ? 1 : 0}>
                <div role="group" aria-label="רמה" className="flex flex-wrap gap-1.5">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button key={n} type="button" aria-pressed={level === n} onClick={() => set('level', level === n ? '' : String(n))} className={pill(level === n)}>
                      {LEVEL_LABEL[n]}
                    </button>
                  ))}
                </div>
              </FilterGroup>
              {dirty && (
                <button type="button" onClick={clear} className="mx-2.5 min-h-ctl-sm justify-self-start rounded-full border-0 bg-transparent px-2 text-sm font-semibold text-pri-ink hover:bg-fill-2">
                  נקה סינון
                </button>
              )}
            </>
          }
        >
          <p role="status" className="m-0 flex items-center gap-2 border-y border-bd px-4 py-2 text-sm text-t2 tabular-nums">
            <Mic aria-hidden="true" className="size-4" />
            {bank.status === 'ready' ? `${list.length} שאלות` : 'טוען שאלות'}
          </p>
          {bank.status === 'ready' && list.length === 0 ? (
            <p className="m-0 p-3 text-sm text-t2">אין שאלות שמתאימות לסינון. נסו להסיר מסנן.</p>
          ) : (
            <ul className="m-0 grid list-none gap-0.5 p-2">
              {list.map((x) => (
                <li key={x.id} className="min-w-0">
                  <AppLink
                    to={`/interview/q/${x.id}${keep}`}
                    aria-current={x.id === currentQuestion ? 'page' : undefined}
                    className={cn(
                      'motion-state grid min-h-ctl gap-0.5 rounded-md px-2.5 py-2 text-start text-sm no-underline transition-colors',
                      x.id === currentQuestion ? 'bg-pri-s font-semibold text-pri-ink sel-mark' : 'text-t1 hover:bg-fill-2',
                    )}
                  >
                    <span className="line-clamp-2 leading-snug">
                      <IsoNode>{x.q}</IsoNode>
                    </span>
                    <span className="truncate text-xs text-t2">
                      {rounds.find((r) => r.id === x.round)?.he ?? x.round} · {LEVEL_LABEL[x.level]}
                    </span>
                  </AppLink>
                </li>
              ))}
            </ul>
          )}
        </InnerSideMenu>
      }
    >
      {children}
    </WindowPane>
  );
}
