import { useMemo } from 'react';
import { Play } from 'lucide-react';
import { Button } from '@/ui';
import { terminalScenarioFor } from '@/engines/terminal';
import { FilesPanel } from './FilesPanel';
import { ResetButton, ShellTerminal, stepsFromHtml } from './ShellTerminal';
import { useShellLab } from './useShellLab';

/**
 * The lesson widget of the command-line module (m58): a terminal on a simulated project folder, the live file tree
 * and the steps from the lesson's "play" section as buttons. Everything runs in the browser.
 */
export default function TerminalSandbox({ widgetId, playHtml }: { widgetId: string; playHtml: string }) {
  const scenario = terminalScenarioFor(widgetId);
  const setup = useMemo(() => scenario?.setup ?? {}, [scenario]);
  const lab = useShellLab(setup);
  const steps = useMemo(() => stepsFromHtml(playHtml), [playHtml]);
  if (!scenario) return null;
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
      <ShellTerminal lab={lab} onReset={lab.reset} label="מסוף מדומה" quick={scenario.quick} />
      <FilesPanel session={lab.session} version={lab.version} />
      <div>
        <ResetButton onClick={lab.reset} />
      </div>
    </div>
  );
}
