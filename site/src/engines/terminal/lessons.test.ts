import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createSession, execute, scriptLines, terminalScenarioFor } from './index';

/** The steps of every m58 lesson widget must run in the simulator (no unknown command, no crash). */
const dir = join(process.cwd(), '..', 'course', 'modules', 'm58');
const lessons = readdirSync(dir).filter((f) => /^m58-l\d+\.md$/.test(f));

describe('m58 lesson widgets', () => {
  it('finds the lessons', () => expect(lessons.length).toBe(10));
  for (const f of lessons) {
    const text = readFileSync(join(dir, f), 'utf8');
    const widget = /^widget: (\S+)$/m.exec(text)?.[1];
    it(`${f}: steps of ${widget} run`, () => {
      expect(widget, 'every m58 lesson has a widget').toBeTruthy();
      const scenario = terminalScenarioFor(widget as string);
      expect(scenario, `scenario ${widget}`).not.toBeNull();
      const play = text.split('## שחק עם זה')[1]?.split('\n## ')[0] ?? '';
      const code = /```bash\n([\s\S]*?)```/.exec(play)?.[1] ?? '';
      const steps = scriptLines(code);
      expect(steps.length).toBeGreaterThan(3);
      const s = createSession((scenario as NonNullable<typeof scenario>).setup);
      for (const step of steps) {
        const r = execute(s, step);
        if (process.env.SHOW_STEPS) console.log(`$ ${step}\n${r.out}  [${r.status}]`);
        if (/^(crontab|systemctl|ps|kill|jq)\b/.test(step)) expect(r.out, step).toMatch(/not simulated|not part of/i);
        else expect(r.out, step).not.toMatch(/command not found|unsupported|not simulated|unknown option/i);
      }
    });
  }
});
