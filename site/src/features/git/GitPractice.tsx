import { useMemo, useState } from 'react';
import { CheckCheck, CircleCheck, CircleX } from 'lucide-react';
import { Button, Callout } from '@/ui';
import { grade, type GitVerdict } from '@/engines/git/check';
import { gradeGithub } from '@/engines/github';
import { scriptLines } from '@/engines/git/shell';
import { AreasPanel } from './AreasPanel';
import { GitGraph } from './GitGraph';
import { ActionsPanel, ProtectPanel } from './GithubPanels';
import { GitTerminal, ResetButton } from './GitTerminal';
import { useGitLab } from './useGitLab';
import type { ArenaProblem } from '@/features/arena/problem';

/**
 * The editor of a Git problem: the terminal, the live graph, and "check my answer". The learner's *commands* are the
 * draft (`code`, one per line), so a reload replays them. The answer is judged on the repository they end up with.
 */
export function GitPractice({
  problem,
  code,
  onCode,
  onSubmitted,
}: {
  problem: ArenaProblem;
  code: string;
  onCode: (code: string) => void;
  onSubmitted: (passed: boolean) => void;
}) {
  const setup = useMemo(() => scriptLines(problem.gitSetup), [problem.gitSetup]);
  const [initial] = useState(() => scriptLines(code));
  const lab = useGitLab(setup, initial);
  const [verdict, setVerdict] = useState<GitVerdict | null>(null);
  const [stale, setStale] = useState(false);

  const sync = (cmds: string[]) => onCode(cmds.join('\n'));
  const wrapped = useMemo(
    () => ({
      ...lab,
      run: (line: string) => {
        const res = lab.run(line);
        if (res && line.trim() !== 'clear') {
          sync([...lab.commands, line.trim()]);
          setStale(true);
        }
        return res;
      },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lab],
  );

  const check = () => {
    const v = problem.github ? gradeGithub(lab.session, problem.gitChecks) : grade(lab.session, problem.gitChecks);
    setVerdict(v);
    setStale(false);
    onSubmitted(v.passed);
  };

  const reset = () => {
    lab.reset();
    onCode('');
    setVerdict(null);
    setStale(false);
  };

  return (
    <section aria-label="טרמינל ותוצאה" className="grid min-w-0 content-start gap-3">
      <GitTerminal lab={wrapped} onReset={reset} />
      {problem.github && (
        <>
          <ProtectPanel session={lab.session} version={lab.version} />
          <ActionsPanel session={lab.session} version={lab.version} />
          {lab.session.remotes.origin && (
            <section aria-label="ההיסטוריה בשרת" className="grid gap-1">
              <h3 className="m-0 text-sm font-semibold">ההיסטוריה בשרת (origin)</h3>
              <GitGraph repo={lab.session.remotes.origin} version={lab.version} />
            </section>
          )}
        </>
      )}
      <GitGraph repo={lab.session.repo} version={lab.version} />
      <AreasPanel repo={lab.session.repo} version={lab.version} />
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={check} icon={<CheckCheck className="size-4" aria-hidden="true" />}>
          בדוק תשובה
        </Button>
        <ResetButton onClick={reset} />
      </div>
      {verdict && (
        <div role="status" className="grid gap-2">
          <Callout kind={verdict.passed ? 'repo' : 'trap'} title={verdict.passed ? 'נכון! הריפו נמצא במצב המבוקש' : stale ? 'הרצתם פקודות אחרי הבדיקה האחרונה' : 'עוד לא שם'}>
            {verdict.passed ? 'כל הבדיקות עברו.' : 'מה שלא מתאים מסומן למטה. אפשר להמשיך להריץ פקודות באותו ריפו, או ללחוץ "התחל מחדש".'}
          </Callout>
          <ul className="m-0 grid list-none gap-1.5 p-0 text-sm">
            {verdict.items.map((it, i) => (
              <li key={i} className="flex items-start gap-2">
                {it.ok ? <CircleCheck className="mt-0.5 size-4 shrink-0 text-ok-ink" aria-label="עבר" /> : <CircleX className="mt-0.5 size-4 shrink-0 text-bad-ink" aria-label="לא עבר" />}
                <span>
                  {it.label_he}
                  {it.hint_he && <span className="block text-t2">{it.hint_he}</span>}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
