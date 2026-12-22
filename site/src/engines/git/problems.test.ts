import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { createSession, execute, grade, runSetup, scriptLines } from './index';
import type { GitCheck } from './index';

/**
 * Every Git arena problem must be solvable by its own `solution`, and must not be solved already by its setup.
 * (The Python course CI only checks the structure of these files; this test runs them for real.)
 */

const DIR = join(__dirname, '../../../../course/problems/git');
// GitHub problems (`github-NNN`) are run by ../github/problems.test.ts, terminal problems (`term-NNN`) by ../terminal/problems.test.ts
const files = readdirSync(DIR).filter((f) => f.endsWith('.yaml') && !f.startsWith('github-') && !f.startsWith('term-')).sort();

interface Problem {
  id: string;
  git_setup: string;
  solution: string;
  git_checks: GitCheck[];
}

describe('git problems', () => {
  it('has the expected set', () => {
    expect(files.length).toBeGreaterThanOrEqual(30);
  });

  for (const f of files) {
    const p = parse(readFileSync(join(DIR, f), 'utf8')) as Problem;
    it(`${p.id}: unsolved at start, solved by its solution`, () => {
      const s = createSession();
      runSetup(s, scriptLines(p.git_setup));
      const before = grade(s, p.git_checks);
      expect(before.passed, `${p.id} is already solved by its setup`).toBe(false);
      for (const line of scriptLines(p.solution)) {
        const r = execute(s, line);
        // a conflicting merge / rebase / pick reports "failure" by design; anything else must succeed
        if (!r.ok && !/CONFLICT/.test(r.out)) throw new Error(`${p.id}: "${line}" failed: ${r.out}`);
      }
      const after = grade(s, p.git_checks);
      const failing = after.items.filter((i) => !i.ok).map((i) => i.label_he);
      expect(failing, `${p.id} failing checks`).toEqual([]);
    });
  }
});
