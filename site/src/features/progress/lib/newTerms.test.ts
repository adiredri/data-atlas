import { describe, expect, it } from "vitest";
import { pickNewTerms, type PickableTerm } from "./newTerms";

const g: PickableTerm[] = [
  { id: "zeta", tier: 1, domains: ["storage"] },
  { id: "alpha", tier: 3, domains: ["storage"], lessons: ["m01-l1"] },
  { id: "beta", tier: 2, domains: ["sql"], lessons: ["m02-l1"] },
  { id: "gamma", tier: 1, domains: ["sql"], lessons: ["m02-l2"] },
];

describe("pickNewTerms", () => {
  it("orders by tier, then by having a lesson, then by id", () => {
    expect(pickNewTerms(g, new Set())).toEqual([
      "t:gamma",
      "t:zeta",
      "t:beta",
      "t:alpha",
    ]);
  });
  it("skips terms that are already cards", () => {
    expect(pickNewTerms(g, new Set(["t:gamma", "t:zeta"]))).toEqual([
      "t:beta",
      "t:alpha",
    ]);
  });
  it("filters by domain and respects the limit", () => {
    expect(pickNewTerms(g, new Set(), { domain: "sql", limit: 1 })).toEqual([
      "t:gamma",
    ]);
  });
  it("puts terms of finished lessons first", () => {
    expect(
      pickNewTerms(g, new Set(), { doneLessons: new Set(["m01-l1"]) })[0],
    ).toBe("t:alpha");
  });
});
