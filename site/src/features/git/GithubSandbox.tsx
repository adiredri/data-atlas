import { useMemo } from 'react';
import { Play } from 'lucide-react';
import { Button } from '@/ui';
import { githubScenarioFor } from '@/engines/github';
import { scriptLines } from '@/engines/git/shell';
import { GitGraph } from './GitGraph';
import { ActionsPanel, PrPanel, ProtectPanel } from './GithubPanels';
import { GitTerminal, ResetButton } from './GitTerminal';
import { stepsFromHtml } from './GitSandbox';
import { useGitLab } from './useGitLab';

const QUICK: Record<'pr' | 'actions' | 'protect', string[]> = {
  pr: ['gh pr list', 'gh pr view 1', 'gh pr checks 1', 'gh pr review 1 --approve', 'gh pr merge 1 --squash'],
  actions: ['actionlint', 'gh run list', 'gh run view 1', 'gh workflow list', 'git status'],
  protect: ['gh pr view 1', 'git push', 'gh pr merge 1 --squash', 'gh pr list'],
};

/**
 * The lesson widget of the GitHub module: a terminal on a repository with a simulated GitHub behind it
 * (`github-pr`, `github-actions`, `github-protect`), the live panels and the history on the server.
 * Everything runs in the browser; no code from a workflow is executed.
 */
export function GithubSandbox({ widgetId, playHtml }: { widgetId: string; playHtml: string }) {
  const scenario = githubScenarioFor(widgetId);
  const setup = useMemo(() => scenario?.setup ?? [], [scenario]);
  const lab = useGitLab(scriptLines(setup.join('\n')));
  const steps = useMemo(() => stepsFromHtml(playHtml), [playHtml]);
  if (!scenario) return null;
  const origin = lab.session.remotes.origin;
  return (
    <div className="grid min-w-0 gap-3">
      <div className="rounded-md border border-bd bg-s2 p-2.5 text-sm">
        <b>{scenario.title_he}.</b> {scenario.hint_he}
      </div>
      {steps.length > 0 && (
        <section aria-label="צעדים לנסות" className="grid gap-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="m-0 text-sm font-semibold">צעדים לנסות (לחצו על פקודה כדי להריץ אותה)</h3>
            <Button size="sm" variant="secondary" onClick={() => steps.forEach((s) => lab.run(s))} icon={<Play className="size-3.5" aria-hidden="true" />}>
              הרץ הכול
            </Button>
          </div>
          <ol className="m-0 grid list-none gap-1 p-0" dir="ltr">
            {steps.map((s, i) => (
              <li key={`${i}-${s}`}>
                <button type="button" onClick={() => lab.run(s)} className="w-full min-h-touch rounded-md border border-bd bg-s1 px-3 text-start font-mono text-sm text-t1 hover:bg-s2 focus-visible:outline-2 focus-visible:outline-pri lg:min-h-ctl-sm">
                  <span className="me-2 text-t2">{i + 1}.</span>
                  {s}
                </button>
              </li>
            ))}
          </ol>
        </section>
      )}
      <GitTerminal lab={lab} onReset={lab.reset} label="טרמינל Git ו-GitHub" quick={QUICK[scenario.panel]} />
      {scenario.panel === 'pr' && <PrPanel session={lab.session} version={lab.version} />}
      {scenario.panel === 'actions' && <ActionsPanel session={lab.session} version={lab.version} />}
      {scenario.panel === 'protect' && <ProtectPanel session={lab.session} version={lab.version} />}
      {origin && (
        <section aria-label="ההיסטוריה בשרת" className="grid gap-1">
          <h3 className="m-0 text-sm font-semibold">ההיסטוריה בשרת (origin)</h3>
          <GitGraph repo={origin} version={lab.version} />
        </section>
      )}
      <div>
        <ResetButton onClick={lab.reset} />
      </div>
    </div>
  );
}
