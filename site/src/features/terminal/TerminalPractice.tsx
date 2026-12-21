import { useMemo, useState } from 'react';
import { CheckCheck, CircleCheck, CircleX } from 'lucide-react';
import { Button, Callout } from '@/ui';
import { grade, scriptLines, type TerminalVerdict } from '@/engines/terminal';
import type { ArenaProblem } from '@/features/arena/problem';
import { FilesPanel } from './FilesPanel';
import { ResetButton, ShellTerminal } from './ShellTerminal';
import { useShellLab } from './useShellLab';

/**
 * The editor of a terminal problem: the mini-terminal, the live file tree and "check my answer". The learner's *commands*
 * are the draft (`code`, one per line), so a reload replays them. The answer is judged on the files and the output
 * they end up with, not on the exact commands.
 */
export default function TerminalPractice({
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
  const setup = useMemo(() => problem.terminalSetup ?? {}, [problem.terminalSetup]);
  const [initial] = useState(() => scriptLines(code));
  const lab = useShellLab(setup, initial);
  const [verdict, setVerdict] = useState<TerminalVerdict | null>(null);
  const [stale, setStale] = useState(false);

  const wrapped = useMemo(
    () => ({
      ...lab,
      run: (line: string) => {
        const res = lab.run(line);
        if (res && line.trim() !== 'clear') {
          onCode([...lab.commands, line.trim()].join('\n'));
          setStale(true);
        }
        return res;
      },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lab],
  );

  const check = () => {
    const v = grade(lab.session, problem.gitChecks);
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
    <section aria-label="מסוף ותוצאה" className="grid min-w-0 content-start gap-3">
      <ShellTerminal lab={wrapped} onReset={reset} />
      <FilesPanel session={lab.session} version={lab.version} />
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={check} icon={<CheckCheck className="size-4" aria-hidden="true" />}>
          בדוק תשובה
        </Button>
        <ResetButton onClick={reset} />
      </div>
      {verdict && (
        <div role="status" className="grid gap-2">
          <Callout kind={verdict.passed ? 'repo' : 'trap'} title={verdict.passed ? 'נכון! המסוף במצב המבוקש' : stale ? 'הרצתם פקודות אחרי הבדיקה האחרונה' : 'עוד לא שם'}>
            {verdict.passed ? 'כל הבדיקות עברו.' : 'מה שלא מתאים מסומן למטה. אפשר להמשיך להריץ פקודות באותה סביבה, או ללחוץ "התחל מחדש".'}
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
