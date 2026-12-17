import { describe, expect, it } from "vitest";
import { bundlesOf, describeBundle, GROUP_COLORS, groupOf, legendOf } from "./lineageBundles";
import type { LineageStep } from "./lineageSteps";

const step = (source: string, target: string, more: Partial<LineageStep> = {}): LineageStep => ({
  id: `${source}>${target}${more.role ?? ""}`,
  source,
  target,
  type: "derived",
  label: "Derived",
  judged: false,
  unmappable: false,
  edges: [],
  ...more,
});

const tied = (steps: LineageStep[], by: Parameters<typeof bundlesOf>[1]) =>
  bundlesOf(steps, by)
    .map((bundle) => bundle.steps.map((s) => `${s.source}>${s.target}`).sort().join(" "))
    .sort();

describe("bundlesOf", () => {
  it("ties nothing together ungrouped, or where a step has no such group", () => {
    const steps = [step("a", "x", { app: "seg" }), step("a", "y", { app: "seg" }), step("a", "z")];
    expect(tied(steps, null)).toEqual(["a>x", "a>y", "a>z"]);
    expect(tied(steps, "app")).toEqual(["a>x a>y", "a>z"]);
    expect(tied(steps, "role")).toEqual(["a>x", "a>y", "a>z"]);
  });

  it("only ties lines that join the very same objects, so it never claims a derivation nobody recorded", () => {
    // x came of a and b, y of a alone: one bundle of all three would say b > y.
    const steps = [step("a", "x", { app: "seg" }), step("b", "x", { app: "seg" }), step("a", "y", { app: "seg" })];
    expect(tied(steps, "app")).toEqual(["a>x b>x", "a>y"]);
    const fused = [...steps, step("b", "y", { app: "seg" })];
    expect(tied(fused, "app")).toEqual(["a>x a>y b>x b>y"]);
  });

  it("keeps the links of a chain one group made apart", () => {
    expect(tied([step("a", "x", { taskId: "t" }), step("x", "y", { taskId: "t" })], "task")).toEqual(["a>x", "x>y"]);
  });

  it("keeps a bundle's id as more joins it, so it stays in place on screen", () => {
    const one = bundlesOf([step("a", "x", { app: "seg" })], "app")[0];
    const more = bundlesOf([step("a", "x", { app: "seg" }), step("a", "y", { app: "seg" })], "app")[0];
    expect(more.id).toBe(one.id);
  });
});

describe("groupOf", () => {
  it("takes the same role of two apps as two", () => {
    const of = (app: string) => groupOf(step("a", "x", { role: "traced on", app }), "role");
    expect(of("one")).toEqual({ value: "one|traced on", label: "traced on (one)" });
    expect(of("two")?.value).not.toBe(of("one")?.value);
  });
});

describe("legendOf", () => {
  const apps = Array.from({ length: GROUP_COLORS + 2 }, (_, index) => step("a", `x${index}`, { app: `app${index}` }));

  it("gives the same colours whatever the filters leave", () => {
    const all = legendOf(apps, apps, "app");
    const some = legendOf(apps, apps.slice(2, 4), "app");
    expect(some.map((entry) => [entry.group.value, entry.color])).toEqual(all.slice(2, 4).map((entry) => [entry.group.value, entry.color]));
  });

  it("names the groups past the last colour without one, rather than repeating a colour", () => {
    expect(legendOf(apps, apps, "app").map((entry) => entry.color)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, null, null]);
  });
});

describe("describeBundle", () => {
  it("counts the kinds, and says what did it only as far as its steps agree", () => {
    const of = (...steps: LineageStep[]) => describeBundle({ id: "b", steps, group: null });
    const seg = { type: "labelled", label: "Labelled", app: "seg", actionName: "Segment" } as const;
    expect(of(step("a", "x", seg), step("a", "y", seg))).toMatchObject({ title: "Labelled ×2", fn: "Segment", app: "seg" });
    expect(of(step("a", "x", seg), step("a", "y", { ...seg, actionName: "Track" }))).toMatchObject({ fn: "2 functions", app: "seg" });
    expect(of(step("a", "x", seg), step("a", "y"))).toMatchObject({ fn: undefined, app: undefined });
  });
});
