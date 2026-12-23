import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { neighboursOf } from '@/features/library/TermMap';
import type { GlossaryTerm } from '@/features/library/types';
import { splitNotes } from './SideNotes';
import { MAP_W, TRACK_LINES, buildTrackMap, lineOfModule, mapWindow } from './trackMapData';
import type { ProgressState } from './progress';
import type { ModuleData } from './types';

const mod = (id: string, n: number) => ({ id, lesson_index: Array.from({ length: n }, (_, i) => ({ id: `${id}-l${i + 1}` })) }) as unknown as ModuleData;
const progress = (...done: string[]) => ({ lessons: Object.fromEntries(done.map((id) => [id, { completed: '2026-12-01' }])) }) as unknown as ProgressState;

describe('the course map', () => {
  const drawn = TRACK_LINES.flatMap((l) => [...l.stations.flatMap((s) => s.modules), ...l.extra]);

  it('draws only modules that exist in the course, each one once', () => {
    const real = new Set(readdirSync(resolve(__dirname, '../../../../course/modules')));
    expect(drawn.filter((id) => !real.has(id))).toEqual([]);
    expect(new Set(drawn).size).toBe(drawn.length);
  });

  it('counts every lesson once, also of a module that has no station', () => {
    const map = buildTrackMap([mod('m01', 3), mod('m20', 2), mod('m38', 4), mod('m99', 5)], progress('m01-l1', 'm20-l1', 'm20-l2', 'm99-l1'), 'm01');
    expect(map.total).toBe(14);
    expect(map.done).toBe(4);
    expect(map.rest).toEqual({ done: 1, total: 5, percent: 20 });
    expect(map.current?.id).toBe('basics');
    expect(map.lines.find((l) => l.def.id === 'sql')!.stations[0]!.state).toBe('done');
    expect(map.lines.find((l) => l.def.id === 'python')!.total).toBe(4);
  });

  it('opens the first module of a station that is not finished', () => {
    const map = buildTrackMap([mod('m02', 1), mod('m03', 2)], progress('m02-l1'), null);
    const storage = map.lines[0]!.stations.find((s) => s.id === 'storage')!;
    expect(storage).toMatchObject({ target: 'm03', state: 'started', done: 1, total: 3 });
  });

  it('gives a module without a line the core colour', () => {
    expect(lineOfModule('m99')).toBe('core');
    expect(lineOfModule('m38')).toBe('python');
  });

  it('shows a window of the map that never leaves it, and the whole map when it nearly fits', () => {
    for (const cx of [0, 300, 700, MAP_W]) {
      const { x, w } = mapWindow(390, cx);
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x + w).toBeLessThanOrEqual(MAP_W);
    }
    expect(mapWindow(1000, 500)).toEqual({ x: 0, w: MAP_W });
  });
});

describe('notes in the margin', () => {
  it('takes the callouts out of the text and keeps the rest in order', () => {
    const { rest, notes } = splitNotes('<p>a</p><aside class="callout callout-trap" role="note"><p>x</p></aside><p>b</p><aside class="callout callout-tip"><p>y</p></aside>');
    expect(rest).toBe('<p>a</p><p>b</p>');
    expect(notes).toEqual([{ kind: 'trap', html: '<p>x</p>' }, { kind: 'tip', html: '<p>y</p>' }]);
  });

  it('leaves a text without callouts alone', () => {
    expect(splitNotes('<p>a</p>')).toEqual({ rest: '<p>a</p>', notes: [] });
  });
});

describe('the neighbours of a term', () => {
  const t = (id: string, see: string[] = []) => ({ id, see, tier: 1 }) as unknown as GlossaryTerm;
  it('puts the terms its definition uses before it, the terms that use it after it, and none twice', () => {
    const term = t('delta', ['parquet', 'merge']);
    const all = [term, t('parquet'), t('acid'), t('merge')];
    const { before, after } = neighboursOf(term, ['acid', 'delta'], [t('merge'), t('acid')], new Map(all.map((x) => [x.id, x])));
    expect(before.map((x) => x.id)).toEqual(['acid', 'parquet']);
    expect(after.map((x) => x.id)).toEqual(['merge']);
  });
});
