import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { createSession, execute, grade, scriptLines } from './index';
import type { TerminalCheck, TerminalSetup } from './index';

/**
 * Every terminal arena problem (`term-NNN`, course/problems/git/) must be solvable by its own `solution`, and must not be
 * solved already by its setup. The Python course CI only checks the structure of these files; this runs them for real.
 */

const DIR = join(__dirname, '../../../../course/problems/git');
const files = readdirSync(DIR).filter((f) => f.startsWith('term-') && f.endsWith('.yaml')).sort();

interface Problem {
  id: string;
  terminal_setup: TerminalSetup;
  terminal_checks: TerminalCheck[];
  solution: string;
  hints: string[];
}

describe('terminal problems', () => {
  it('has the expected set', () => {
    expect(files.length).toBeGreaterThanOrEqual(30);
  });

  for (const f of files) {
    const p = parse(readFileSync(join(DIR, f), 'utf8')) as Problem;
    it(`${p.id}: unsolved at start, solved by its solution`, () => {
      const s = createSession(p.terminal_setup);
      expect(grade(s, p.terminal_checks).passed, `${p.id} is already solved by its setup`).toBe(false);
      for (const line of scriptLines(p.solution)) {
        const r = execute(s, line);
        // a non-zero status is fine when the problem is about exit codes; a command the simulator cannot parse is not
        if (/syntax error|not part of the mini-terminal|command not found|too many steps/.test(r.out)) throw new Error(`${p.id}: "${line}" failed: ${r.out}`);
      }
      const failing = grade(s, p.terminal_checks).items.filter((i) => !i.ok).map((i) => i.label_he);
      expect(failing, `${p.id} failing checks`).toEqual([]);
    });

    it(`${p.id}: a check that fails comes with a hint`, () => {
      const s = createSession(p.terminal_setup);
      const v = grade(s, p.terminal_checks);
      for (const [i, item] of v.items.entries()) if (!item.ok) expect(item.hint_he, `${p.id} check ${i} fails at the start without a hint_he`).toBeTruthy();
    });
  }
});
