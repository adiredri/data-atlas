import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { createSession, execute, runSetup, scriptLines } from '../git';
import type { GitCheck } from '../git';
import { gradeGithub } from './index';

/**
 * Every GitHub arena problem (`github-NNN`, fields `github_setup` / `github_checks`) must be solvable by its own
 * `solution` and must not be solved already by its setup. The Python course CI only checks the structure.
 */

const DIR = join(__dirname, '../../../../course/problems/git');
const files = readdirSync(DIR).filter((f) => f.startsWith('github-') && f.endsWith('.yaml')).sort();

interface Problem {
  id: string;
  github_setup: string;
  solution: string;
  github_checks: GitCheck[];
}

describe('github problems', () => {
  it('has the expected set', () => {
    expect(files.length).toBeGreaterThanOrEqual(6);
  });

  for (const f of files) {
    const p = parse(readFileSync(join(DIR, f), 'utf8')) as Problem;
    it(`${p.id}: unsolved at start, solved by its solution`, () => {
      const s = createSession();
      runSetup(s, scriptLines(p.github_setup));
      const before = gradeGithub(s, p.github_checks);
      expect(before.passed, `${p.id} is already solved by its setup`).toBe(false);
      for (const line of scriptLines(p.solution)) {
        const r = execute(s, line);
        if (!r.ok) throw new Error(`${p.id}: "${line}" failed: ${r.out}`);
      }
      const after = gradeGithub(s, p.github_checks);
      const failing = after.items.filter((i) => !i.ok).map((i) => i.label_he);
      expect(failing, `${p.id} failing checks`).toEqual([]);
    });
  }
});
