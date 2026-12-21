export { createSession, listTree, modeString } from './fs';
export { execute } from './shell';
export { grade, CHECK_TYPES } from './check';
export type { TerminalCheck, TerminalVerdict, CheckItem } from './check';
export { COMMANDS, NOT_SIMULATED } from './commands';
export { terminalScenarioFor, TERMINAL_SCENARIOS } from './scenarios';
export type { TerminalScenario } from './scenarios';
export type { Session, RunResult, TerminalSetup } from './types';

/** One command per line; blank lines and `#` comments are skipped (the same shape as the Git engine's scripts). */
export function scriptLines(text: string | undefined | null): string[] {
  return (text ?? '')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'));
}
