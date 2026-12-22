import { useCallback, useState } from 'react';
import { createSession, execute, type RunResult, type Session, type TerminalSetup } from '@/engines/terminal';

export interface ShellEntry {
  cmd: string;
  out: string;
  ok: boolean;
}

export interface ShellLab {
  session: Session;
  /** bumps after every command: panels that draw the filesystem depend on it */
  version: number;
  entries: ShellEntry[];
  /** the commands the learner typed, in order */
  commands: string[];
  run: (line: string) => RunResult | null;
  reset: () => void;
}

function build(setup: TerminalSetup, commands: string[]): { session: Session; entries: ShellEntry[] } {
  const session = createSession(setup);
  const entries = commands.map((cmd) => {
    const r = execute(session, cmd);
    return { cmd, out: r.out, ok: r.ok };
  });
  return { session, entries };
}

/**
 * One in-memory filesystem for a widget. `initial` replays the learner's earlier commands (a saved draft), so a reload
 * brings the same files back: the commands are the state.
 */
export function useShellLab(setup: TerminalSetup, initial: string[] = []): ShellLab {
  const [state, setState] = useState(() => build(setup, initial));
  const [version, setVersion] = useState(0);

  const run = useCallback(
    (line: string): RunResult | null => {
      const cmd = line.trim();
      if (!cmd) return null;
      if (cmd === 'clear') {
        setState((s) => ({ ...s, entries: [] }));
        return { out: '', stdout: '', ok: true, status: 0 };
      }
      const res = execute(state.session, cmd);
      setState((s) => ({ ...s, entries: [...s.entries, { cmd, out: res.out, ok: res.ok }] }));
      setVersion((v) => v + 1);
      return res;
    },
    [state.session],
  );

  const reset = useCallback(() => {
    setState(build(setup, []));
    setVersion((v) => v + 1);
  }, [setup]);

  return { session: state.session, version, entries: state.entries, commands: state.session.log.map((l) => l.cmd), run, reset };
}
