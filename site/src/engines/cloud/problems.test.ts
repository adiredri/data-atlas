import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { analyze, applySolution, createSession, grade, CLOUD_CHECK_PARAMS, CLOUD_KINDS } from './index';
import type { CloudCheck, CloudKind, CloudSetup } from './index';

/**
 * Every cloud arena problem must be solvable by its own `solution`, and must not be solved already by its setup.
 * (The Python course CI only checks the structure of these files; this test runs them for real.)
 */

const DIR = join(__dirname, '../../../../course/problems/cloud');
const files = readdirSync(DIR).filter((f) => f.endsWith('.yaml')).sort();

interface Problem {
  id: string;
  cloud_kind: CloudKind;
  cloud_setup: CloudSetup;
  cloud_checks: Array<CloudCheck & { type: string }>;
  solution: string;
  hints: string[];
}

describe('cloud problems', () => {
  it('has the expected set', () => {
    expect(files.length).toBeGreaterThanOrEqual(40);
    expect(files[0]).toBe('cloud-001.yaml');
    expect(files.every((f, i) => f === `cloud-${String(i + 1).padStart(3, '0')}.yaml`)).toBe(true);
  });

  for (const f of files) {
    const p = parse(readFileSync(join(DIR, f), 'utf8')) as Problem;
    describe(p.id, () => {
      it('is well formed', () => {
        expect(CLOUD_KINDS).toContain(p.cloud_kind);
        expect(p.hints).toHaveLength(3);
        for (const c of p.cloud_checks) {
          expect(Object.keys(CLOUD_CHECK_PARAMS), `${p.id}: unknown check ${c.type}`).toContain(c.type);
          for (const k of CLOUD_CHECK_PARAMS[c.type] ?? []) expect(c, `${p.id}: ${c.type} needs ${k}`).toHaveProperty(k);
          expect(c.hint_he, `${p.id}: every check needs a hint`).toBeTruthy();
          if (c.type === 'decision') expect(p.cloud_setup.requests?.some((r) => r.id === c.request), `${p.id}: unknown request ${c.request}`).toBe(true);
        }
      });

      it('is unsolved at the start and solved by its solution', () => {
        const s = createSession(p.cloud_kind, p.cloud_setup);
        const start = analyze(s);
        expect(start.parsed, `${p.id}: the starting files must be readable (${start.findings.find((x) => x.severity === 'error')?.message_he ?? ''}) unless the problem is about a syntax error`).toBeDefined();
        expect(grade(s, p.cloud_checks).passed, `${p.id} is already solved by its setup`).toBe(false);
        const done = applySolution(s, p.solution);
        const verdict = grade(done, p.cloud_checks);
        expect(verdict.items.filter((i) => !i.ok).map((i) => `${i.label_he}${i.hint_he ? ' | ' + i.hint_he : ''}`), `${p.id} failing checks`).toEqual([]);
      });

      it('does not pass by deleting everything', () => {
        // an empty answer must never be a solution
        const s = createSession(p.cloud_kind, p.cloud_setup);
        const first = s.setup.files.find((x) => !x.readonly);
        const emptied = { ...s, files: { ...s.files, ...(first ? { [first.name]: '' } : {}) } };
        expect(grade(emptied, p.cloud_checks).passed, `${p.id} passes with an empty file`).toBe(false);
      });
    });
  }
});
