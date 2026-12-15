import { useMemo } from 'react';
import { Play } from 'lucide-react';
import { Button } from '@/ui';
import { scenarioFor } from '@/engines/git/scenarios';
import { scriptLines } from '@/engines/git/shell';
import { AreasPanel } from './AreasPanel';
import { GitGraph } from './GitGraph';
import { GitTerminal, ResetButton } from './GitTerminal';
import { useGitLab } from './useGitLab';

/** The first fenced block of the lesson's "play" section: one command per line, # lines are comments. */
export function stepsFromHtml(html: string): string[] {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const code = doc.querySelector('pre code.language-bash') ?? doc.querySelector('pre code.language-sh') ?? doc.querySelector('pre code.language-git') ?? doc.querySelector('pre code');
  return scriptLines(code?.textContent ?? '');
}

/**
 * The lesson widget: a terminal on a simulated repository, the live commit graph and the three areas.
 * Everything runs in the browser and nothing leaves the page.
 */
export function GitSandbox({ widgetId, playHtml }: { widgetId: string; playHtml: string }) {
  const scenario = scenarioFor(widgetId);
  const setup = useMemo(() => scenario?.setup ?? [], [scenario]);
  const lab = useGitLab(setup);
  const steps = useMemo(() => stepsFromHtml(playHtml), [playHtml]);
  if (!scenario) return null;
  const runAll = () => {
    for (const s of steps) lab.run(s);
  };
  return (
    <div className="grid min-w-0 gap-3">
      <div className="rounded-md border border-bd bg-s2 p-2.5 text-sm">
        <b>{scenario.title_he}.</b> {scenario.hint_he}
      </div>
      {steps.length > 0 && (
        <section aria-label="צעדים לנסות" className="grid gap-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="m-0 text-sm font-semibold">צעדים לנסות (לחצו על פקודה כדי להריץ אותה)</h3>
            <Button size="sm" variant="secondary" onClick={runAll} icon={<Play className="size-3.5" aria-hidden="true" />}>
              הרץ הכול
            </Button>
          </div>
          <ol className="m-0 grid list-none gap-1 p-0" dir="ltr">
            {steps.map((s, i) => (
              <li key={`${i}-${s}`}>
                <button
                  type="button"
                  onClick={() => lab.run(s)}
                  className="w-full min-h-touch rounded-md border border-bd bg-s1 px-3 text-start font-mono text-sm text-t1 hover:bg-s2 focus-visible:outline-2 focus-visible:outline-pri lg:min-h-ctl-sm"
                >
                  <span className="me-2 text-t2">{i + 1}.</span>
                  {s}
                </button>
              </li>
            ))}
          </ol>
        </section>
      )}
      <GitTerminal lab={lab} onReset={lab.reset} />
      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)]">
        <GitGraph repo={lab.session.repo} version={lab.version} />
        <AreasPanel repo={lab.session.repo} version={lab.version} />
      </div>
      <div>
        <ResetButton onClick={lab.reset} />
      </div>
    </div>
  );
}
