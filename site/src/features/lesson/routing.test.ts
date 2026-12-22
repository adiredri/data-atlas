import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { mergeModules, OFF_PATH_ACADEMIES } from './order';
import type { Academy, ModuleData } from './types';

/**
 * Every module in course/modules has to be reachable: on the path map, or on the page of its academy. This reads the real content, so a new
 * module (m57 ... m80 skeletons included) that no page lists fails here, with its id, instead of silently missing from the site.
 */

const COURSE = join(__dirname, '../../../../course');
const MODULES = join(COURSE, 'modules');
const ACADEMIES: Academy[] = ['sql', 'python', 'git'];
/** which arena language each academy teaches: a problem of that language must hang on a lesson of one of the academy's modules */
const ACADEMY_LANG: Record<Academy, string> = { sql: 'sql', python: 'python', git: 'git' };

const read = <T>(file: string): T => parse(readFileSync(file, 'utf8')) as T;

const modules: ModuleData[] = readdirSync(MODULES)
  .filter((d) => existsSync(join(MODULES, d, 'module.yaml')))
  .map((d) => {
    const m = read<Omit<ModuleData, 'lesson_index'>>(join(MODULES, d, 'module.yaml'));
    return { ...m, lesson_index: (m.lessons ?? []).map((id, i) => ({ id, order: i + 1, title_he: id, title_en: id, minutes: 10, level: 1 as const, status: 'ready' as const })) };
  });

/** the places a learner can open a module from: the path map, and each academy page (which lists modules by their `academy`) */
function placesOf(all: ModuleData[]): Map<string, string[]> {
  const places = new Map<string, string[]>(all.map((m) => [m.id, []]));
  for (const p of mergeModules(all)) places.get(p.id)?.push('path');
  for (const a of ACADEMIES) for (const m of all.filter((x) => x.academy === a)) places.get(m.id)?.push(`academy:${a}`);
  return places;
}

describe('module reachability (course/modules)', () => {
  it('reads the course', () => {
    expect(modules.length).toBeGreaterThan(40);
    for (const m of modules) expect(typeof m.order, m.id).toBe('number');
  });

  it('lists every module on the path map or on an academy page', () => {
    const lost = [...placesOf(modules)].filter(([, where]) => where.length === 0).map(([id]) => id);
    expect(lost, `unreachable modules: ${lost.join(', ')}`).toEqual([]);
  });

  it('shows the new NumPy-to-PySpark modules in the Python academy and the GitHub modules in the Git academy', () => {
    const by = (a: Academy) => modules.filter((m) => m.academy === a).map((m) => m.id);
    expect(by('python')).toEqual(expect.arrayContaining(['m30', 'm31', 'm32', 'm33', 'm34', 'm35', 'm36', 'm37', 'm38', 'm39']));
    expect(by('git')).toEqual(expect.arrayContaining(['m50', 'm55', 'm56']));
    expect(by('sql')).toEqual(expect.arrayContaining(['m20', 'm21', 'm22', 'm23', 'm24', 'm25']));
  });

  it('keeps off the path only the modules of an academy that has its own page', () => {
    const onPath = new Set(mergeModules(modules).map((m) => m.id));
    for (const m of modules) {
      const off = m.academy !== undefined && OFF_PATH_ACADEMIES.includes(m.academy);
      expect(onPath.has(m.id), `${m.id} (academy ${m.academy ?? 'none'})`).toBe(!off);
    }
  });

  it('has every lesson of every module listed once, so the academy and path pages show all of them', () => {
    const seen = new Map<string, string>();
    for (const m of modules)
      for (const l of m.lessons) {
        expect(seen.get(l), `${l} is in ${seen.get(l)} and ${m.id}`).toBeUndefined();
        seen.set(l, m.id);
        expect(l.startsWith(`${m.id}-`), `${l} in ${m.id}`).toBe(true);
      }
  });

  it('puts each arena problem on its academy: its lessons belong to a module of the academy of its language', () => {
    const wrong: string[] = [];
    for (const lang of Object.keys(ACADEMY_LANG)) {
      const academy = ACADEMIES.find((a) => ACADEMY_LANG[a] === lang)!;
      const dir = join(COURSE, 'problems', lang);
      if (!existsSync(dir)) continue;
      for (const f of readdirSync(dir).filter((x) => x.endsWith('.yaml'))) {
        const p = read<{ id: string; lessons?: string[] }>(join(dir, f));
        for (const l of p.lessons ?? []) {
          const mod = modules.find((m) => l.startsWith(`${m.id}-`));
          // `term-` problems (the mini-terminal) practise the command-line module m58, which has no academy of its own: they sit in the Git arena
          if (p.id.startsWith('term-') && mod?.id === 'm58') continue;
          if (mod?.academy !== academy) wrong.push(`${p.id} -> ${l} (module ${mod?.id ?? '?'} is in academy ${mod?.academy ?? 'none'}, not ${academy})`);
        }
      }
    }
    expect(wrong).toEqual([]);
  });
});
