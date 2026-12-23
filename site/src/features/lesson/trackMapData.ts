import type { LineId } from '@/ui/MapPanel';
import type { ModuleData } from './types';
import type { ProgressState } from './progress';

/*
  The metro map of the course (UX10): five lines, each a list of stations, each station a group of modules. The geometry is drawn once
  by hand in the units of a 1140 x 384 view box and runs from right to left. Modules that are not on any station still count: a module on
  a line but not on a station (`extra`) counts in the line, and the rest (management and career) in `rest`, so a new module never
  disappears from the totals.
*/

export interface StationDef {
  id: string;
  label: string;
  x: number;
  y: number;
  /** big stations of the core line */
  main?: boolean;
  /** where the label sits, relative to the station */
  dx?: number;
  dy?: number;
  /** the part of the line that leads to this station */
  lead?: string;
  modules: string[];
}

export interface LineDef {
  id: LineId;
  path: string;
  stations: StationDef[];
  /** modules that belong to the subject and have no station of their own */
  extra: string[];
}

export const MAP_W = 1140;
export const MAP_Y = 14;
export const MAP_H = 384;

export const TRACK_LINES: LineDef[] = [
  {
    id: 'core',
    path: 'M1060 200H80',
    extra: [],
    stations: [
      { id: 'basics', label: 'יסודות', x: 1060, y: 200, main: true, dx: 16, modules: ['m-1', 'm00', 'm01'] },
      { id: 'storage', label: 'אחסון', x: 900, y: 200, main: true, dx: 34, lead: 'M1060 200H900', modules: ['m02', 'm03', 'm26'] },
      { id: 'processing', label: 'עיבוד', x: 740, y: 200, main: true, lead: 'M900 200H740', modules: ['m04', 'm05', 'm06', 'm09', 'm46'] },
      { id: 'orchestration', label: 'תזמור', x: 560, y: 200, main: true, lead: 'M740 200H560', modules: ['m08', 'm49'] },
      { id: 'quality', label: 'איכות', x: 380, y: 200, main: true, dx: -22, lead: 'M560 200H380', modules: ['m07', 'm10', 'm12', 'm63'] },
      { id: 'streaming', label: 'סטרימינג', x: 220, y: 200, main: true, dx: 42, dy: 27, lead: 'M380 200H220', modules: ['m14', 'm29'] },
      { id: 'architecture', label: 'ארכיטקטורה', x: 80, y: 200, main: true, lead: 'M220 200H80', modules: ['m13', 'm15', 'm16', 'm47', 'm51', 'm52', 'm53', 'm61', 'm81', 'm82'] },
    ],
  },
  {
    id: 'sql',
    path: 'M900 200L815 115H465L380 200',
    extra: [],
    stations: [
      { id: 'sql-basics', label: 'SQL בסיסי', x: 760, y: 115, lead: 'M900 200L815 115H760', modules: ['m20'] },
      { id: 'sql-joins', label: 'צירופים', x: 640, y: 115, lead: 'M760 115H640', modules: ['m21'] },
      { id: 'sql-windows', label: 'פונקציות חלון', x: 520, y: 115, lead: 'M640 115H520', modules: ['m22', 'm23', 'm24', 'm25'] },
    ],
  },
  {
    id: 'python',
    path: 'M900 200L815 285H465L380 200',
    extra: ['m38', 'm60', 'm62'],
    stations: [
      { id: 'py-basics', label: 'יסודות Python', x: 760, y: 285, lead: 'M900 200L815 285H760', modules: ['m30', 'm31', 'm32', 'm35'] },
      { id: 'py-pandas', label: 'pandas', x: 640, y: 285, lead: 'M760 285H640', modules: ['m33', 'm36', 'm37'] },
      { id: 'py-spark', label: 'PySpark', x: 520, y: 285, lead: 'M640 285H520', modules: ['m34', 'm39'] },
    ],
  },
  {
    id: 'git',
    path: 'M1060 200L900 40H320L220 140V200',
    extra: [],
    stations: [
      { id: 'git-branches', label: 'ענפים', x: 800, y: 40, lead: 'M1060 200L900 40H800', modules: ['m50'] },
      { id: 'git-pr', label: 'Pull Request', x: 600, y: 40, lead: 'M800 40H600', modules: ['m55', 'm56'] },
      { id: 'git-ci', label: 'CI/CD', x: 400, y: 40, lead: 'M600 40H400', modules: ['m11'] },
    ],
  },
  {
    id: 'cloud',
    path: 'M1060 200L900 360H320L220 260V200',
    extra: ['m79', 'm80'],
    stations: [
      { id: 'cloud-basics', label: 'ענן', x: 800, y: 360, lead: 'M1060 200L900 360H800', modules: ['m77', 'm78', 'm48', 'm64'] },
      { id: 'cloud-docker', label: 'Docker', x: 600, y: 360, lead: 'M800 360H600', modules: ['m58', 'm59'] },
      { id: 'cloud-terraform', label: 'Terraform', x: 400, y: 360, lead: 'M600 360H400', modules: ['m65'] },
    ],
  },
];

export type MapStationState = 'done' | 'started' | 'open';

export interface MapStation extends StationDef {
  line: LineId;
  state: MapStationState;
  done: number;
  total: number;
  /** the module a click opens: the first one that is not finished */
  target: string;
}

export interface TrackLine {
  def: LineDef;
  stations: MapStation[];
  done: number;
  total: number;
  percent: number;
}

export interface TrackMapData {
  lines: TrackLine[];
  /** the station that holds the learner's next lesson, if that lesson is on the map */
  current: MapStation | null;
  /** management and career lessons, which have no line */
  rest: { done: number; total: number; percent: number };
  done: number;
  total: number;
}

const pct = (done: number, total: number) => (total ? Math.round((done / total) * 100) : 0);

/** The line a module is drawn on; a module without a line (management, career) belongs to the core colour. */
export function lineOfModule(id: string): LineId {
  for (const l of TRACK_LINES) if (l.extra.includes(id) || l.stations.some((s) => s.modules.includes(id))) return l.id;
  return 'core';
}

export function buildTrackMap(modules: ModuleData[], p: ProgressState, currentModule: string | null): TrackMapData {
  const byId = new Map(modules.map((m) => [m.id, m]));
  const count = (ids: string[]) => {
    let done = 0;
    let total = 0;
    for (const id of ids) {
      for (const l of byId.get(id)?.lesson_index ?? []) {
        total += 1;
        if (p.lessons[l.id]?.completed) done += 1;
      }
    }
    return { done, total };
  };
  const placed = new Set<string>();
  let current: MapStation | null = null;
  const lines = TRACK_LINES.map((def): TrackLine => {
    const stations = def.stations.map((s): MapStation => {
      const built = s.modules.filter((id) => byId.has(id));
      const { done, total } = count(built);
      const target = built.find((id) => byId.get(id)!.lesson_index.some((l) => !p.lessons[l.id]?.completed)) ?? built[0] ?? s.modules[0]!;
      const st: MapStation = { ...s, line: def.id, done, total, target, state: total > 0 && done === total ? 'done' : done > 0 ? 'started' : 'open' };
      if (currentModule && s.modules.includes(currentModule)) current = st;
      return st;
    });
    const ids = [...def.stations.flatMap((s) => s.modules), ...def.extra];
    ids.forEach((id) => placed.add(id));
    const { done, total } = count(ids);
    return { def, stations, done, total, percent: pct(done, total) };
  });
  const rest = count(modules.map((m) => m.id).filter((id) => !placed.has(id)));
  return {
    lines,
    current,
    rest: { ...rest, percent: pct(rest.done, rest.total) },
    done: lines.reduce((n, l) => n + l.done, 0) + rest.done,
    total: lines.reduce((n, l) => n + l.total, 0) + rest.total,
  };
}

/**
 * The part of the map a narrow box shows: at least `min` screen pixels for each map unit, so the labels stay readable, centred on `cx`
 * and never past the edge of the map.
 */
export function mapWindow(width: number, cx: number, min = 0.86): { x: number; w: number } {
  // almost the whole map fits: show all of it instead of cutting off one label
  const w = width / min > MAP_W * 0.88 ? MAP_W : Math.max(280, width / min);
  return { w, x: Math.min(MAP_W - w, Math.max(0, cx - w / 2)) };
}
