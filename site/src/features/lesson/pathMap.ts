import { STAGES, type StageInfo } from "./curriculum";
import type { PathModule } from "./order";
import type { ProgressState } from "./progress";
import type { Stage } from "./types";

/*
  The data behind the transit-map path page and the mini route on the home page.
  A station is a module, a stage is a column of the map, a role line is the set of stations the role needs
  (weight 2 or 3 = "on my line", 0 or 1 = "optional branch"). Nothing is positioned by hand: a new module
  lands in its stage column in curriculum order.
*/

export type StationState = "done" | "progress" | "next" | "idle" | "soon";

export interface Station {
  module: PathModule;
  weight: number;
  /** on the selected role's line (weight 2 or 3) */
  core: boolean;
  state: StationState;
  done: number;
  total: number;
}

export interface MapColumn {
  stage: StageInfo;
  /** 1-based number shown on the stage header */
  index: number;
  stations: Station[];
}

export const STATE_HE: Record<StationState, string> = {
  done: "הושלם",
  progress: "בתהליך",
  next: "הבא",
  idle: "עוד לא התחלתם",
  soon: "בקרוב",
};

export function isCore(weight: number): boolean {
  return weight >= 2;
}

/** Completed / total lessons of one module. */
export function moduleCounts(
  m: PathModule,
  p: ProgressState,
): { done: number; total: number } {
  const total = m.lessons.length;
  return {
    done: m.lessons.filter((l) => p.lessons[l.id]?.completed).length,
    total,
  };
}

export function stationState(
  m: PathModule,
  p: ProgressState,
  nextModuleId: string | null,
): StationState {
  if (!m.built || m.lessons.length === 0) return "soon";
  const { done, total } = moduleCounts(m, p);
  if (done === total) return "done";
  if (m.id === nextModuleId) return "next";
  return done > 0 ? "progress" : "idle";
}

/**
 * Builds the columns of the map. `modules` come in curriculum order; `ordered` is the same list in the order the
 * role walks them (it decides which station is "next").
 */
export function buildColumns(
  modules: PathModule[],
  ordered: PathModule[],
  p: ProgressState,
  weightOf: (m: PathModule) => number,
): { columns: MapColumn[]; cross: Station[]; nextModuleId: string | null } {
  let nextModuleId: string | null = null;
  for (const m of ordered) {
    if (m.built && m.lessons.some((l) => !p.lessons[l.id]?.completed)) {
      nextModuleId = m.id;
      break;
    }
  }
  const station = (m: PathModule): Station => {
    const w = weightOf(m);
    const { done, total } = moduleCounts(m, p);
    return {
      module: m,
      weight: w,
      core: isCore(w),
      state: stationState(m, p, nextModuleId),
      done,
      total,
    };
  };
  const byStage = (id: Stage) =>
    modules.filter((m) => m.stage === id && !m.cross).map(station);
  const columns = STAGES.map((stage, i) => ({
    stage,
    index: i + 1,
    stations: byStage(stage.id),
  })).filter((c) => c.stations.length > 0);
  return {
    columns,
    cross: modules.filter((m) => m.cross).map(station),
    nextModuleId,
  };
}

/** The next few stations on the learner's line that are not finished, for the home page. */
export function routeAhead(
  ordered: PathModule[],
  p: ProgressState,
  weightOf: (m: PathModule) => number,
  limit = 5,
): Station[] {
  const { nextModuleId } = buildColumns(ordered, ordered, p, weightOf);
  const out: Station[] = [];
  for (const m of ordered) {
    const w = weightOf(m);
    if (!m.built || !isCore(w)) continue;
    const { done, total } = moduleCounts(m, p);
    if (total > 0 && done === total) continue;
    out.push({
      module: m,
      weight: w,
      core: true,
      state: stationState(m, p, nextModuleId),
      done,
      total,
    });
    if (out.length >= limit) break;
  }
  return out;
}
