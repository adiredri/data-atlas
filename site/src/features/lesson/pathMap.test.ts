import { describe, expect, it } from "vitest";
import { buildColumns, routeAhead, stationState } from "./pathMap";
import type { PathModule } from "./order";
import type { ProgressState } from "./progress";

const lesson = (id: string) => ({
  id,
  order: 0,
  title_he: id,
  title_en: id,
  minutes: 5,
  level: 1 as const,
  status: "ready" as const,
});
const mod = (
  id: string,
  stage: PathModule["stage"],
  lessons: string[],
  extra: Partial<PathModule> = {},
): PathModule => ({
  id,
  stage,
  coverage: "full",
  title_he: id,
  title_en: id,
  summary: "",
  built: lessons.length > 0,
  order: 0,
  lessons: lessons.map(lesson),
  ...extra,
});
const progress = (done: string[]) =>
  ({
    lessons: Object.fromEntries(done.map((d) => [d, { completed: true }])),
  }) as unknown as ProgressState;

const mods = [
  mod("a", "entry", ["a1", "a2"]),
  mod("b", "source", ["b1"]),
  mod("c", "source", []),
  mod("x", "processing", ["x1"], { cross: true }),
];

describe("path map model", () => {
  it("groups stations by stage and keeps cross topics apart", () => {
    const { columns, cross } = buildColumns(mods, mods, progress([]), () => 2);
    expect(columns.map((c) => c.stage.id)).toEqual(["entry", "source"]);
    expect(columns[1]!.stations.map((s) => s.module.id)).toEqual(["b", "c"]);
    expect(cross.map((s) => s.module.id)).toEqual(["x"]);
  });

  it("marks done, progress, next and soon", () => {
    const p = progress(["a1", "a2", "b1"]);
    expect(stationState(mods[0]!, p, "x")).toBe("done");
    expect(stationState(mods[2]!, p, "x")).toBe("soon");
    expect(stationState(mods[0]!, progress(["a1"]), "b")).toBe("progress");
    expect(stationState(mods[0]!, progress([]), "a")).toBe("next");
  });

  it("picks the first unfinished built module of the role order as next", () => {
    const { nextModuleId } = buildColumns(
      mods,
      [mods[1]!, mods[0]!],
      progress([]),
      () => 2,
    );
    expect(nextModuleId).toBe("b");
  });

  it("routeAhead skips finished, optional and unbuilt stations", () => {
    const weights: Record<string, number> = { a: 3, b: 1, c: 3, x: 2 };
    const r = routeAhead(
      mods,
      progress(["a1", "a2"]),
      (m) => weights[m.id] ?? 0,
    );
    expect(r.map((s) => s.module.id)).toEqual(["x"]);
  });
});
