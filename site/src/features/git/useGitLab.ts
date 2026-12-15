import { useCallback, useState } from 'react';
import { createSession, execute, runSetup, type RunResult } from '@/engines/git';
import type { Session } from '@/engines/git/model';

export interface GitEntry {
  cmd: string;
  out: string;
  ok: boolean;
}

export interface GitLab {
  session: Session;
  /** bumps after every command: components that draw the repository depend on it */
  version: number;
  entries: GitEntry[];
  /** the commands the learner typed, in order */
  commands: string[];
  setupError: string | null;
  run: (line: string) => RunResult | null;
  reset: () => void;
}

function build(setup: string[], commands: string[]): { session: Session; entries: GitEntry[]; error: string | null } {
  const session = createSession();
  try {
    runSetup(session, setup);
  } catch (e) {
    return { session, entries: [], error: e instanceof Error ? e.message : String(e) };
  }
  const entries = commands.map((cmd) => ({ cmd, ...execute(session, cmd) }));
  return { session, entries, error: null };
}

/**
 * One in-memory repository for a widget. `initial` replays the learner's earlier commands (a saved draft), so a
 * reload brings the repository back exactly: the commands are the state.
 */
export function useGitLab(setup: string[], initial: string[] = []): GitLab {
  const [state, setState] = useState(() => build(setup, initial));
  const [version, setVersion] = useState(0);

  const run = useCallback((line: string): RunResult | null => {
    const cmd = line.trim();
    if (!cmd || state.error) return null;
    if (cmd === 'clear') {
      setState((s) => ({ ...s, entries: [] }));
      return { out: '', ok: true };
    }
    const res = execute(state.session, cmd);
    setState((s) => ({ ...s, entries: [...s.entries, { cmd, ...res }] }));
    setVersion((v) => v + 1);
    return res;
  }, [state.session, state.error]);

  const reset = useCallback(() => {
    setState(build(setup, []));
    setVersion((v) => v + 1);
  }, [setup]);

  return { session: state.session, version, entries: state.entries, commands: state.session.log.slice(), setupError: state.error, run, reset };
}
