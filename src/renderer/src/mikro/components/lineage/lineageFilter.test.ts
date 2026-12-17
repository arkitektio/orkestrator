import { describe, expect, it } from "vitest";
import { LineageEdgeKind, LineageNodeKind, Origin, TransformKind } from "@/mikro/api/graphql";
import { LineageEdgeData, LineageNodeData, LineageState, toFlow } from "./lineageGraph";
import { applyLineageFilter, EMPTY_FILTER, lineageFacets, NO_TASK, parseFilter, serializeFilter, toggleHidden, UNKNOWN } from "./lineageFilter";

const node = (key: string, kind = LineageNodeKind.Dataset, app: string | null = null, creator: string | null = null): LineageNodeData => {
  const [, id] = key.split(":");
  return {
    key,
    kind,
    id,
    name: key,
    depth: 0,
    hasMoreUp: false,
    hasMoreDown: false,
    lensCount: 0,
    lenses: [],
    axes: [],
    levels: 0,
    app: app ? { identifier: app, version: "1.0", clientId: `client-${app}` } : null,
    creator,
  };
};

const edge = (
  source: string,
  target: string,
  taskId: string | null,
  kind = LineageEdgeKind.Derivation,
  action: string | null = null,
): LineageEdgeData => ({
  key: `${source}>${target}`,
  kind,
  source,
  target,
  taskId,
  transformationKind: TransformKind.Identity,
  primary: true,
  sourceLens: null,
  action: action ? { id: `id-${action}`, hash: `sha-${action}`, name: action } : null,
});

/**
 * root (orkestrator, by u1) → a (task 1, made with "seg" for u1) → b (task 2, "track" for u2);
 * root → f (no task, export, by orkestrator, no creator recorded).
 */
const graph = (): LineageState => ({
  root: "dataset:root",
  truncated: false,
  walked: {},
  nodes: Object.fromEntries(
    [
      node("dataset:root", LineageNodeKind.Dataset, "orkestrator", "u1"),
      node("dataset:a", LineageNodeKind.Dataset, "seg", "u1"),
      node("dataset:b", LineageNodeKind.Dataset, "track", "u2"),
      node("file:f", LineageNodeKind.File, "orkestrator"),
    ].map((n) => [n.key, n]),
  ),
  edges: Object.fromEntries(
    [
      edge("dataset:root", "dataset:a", "1", LineageEdgeKind.Derivation, "segment"),
      // A task recorded before rekuest named functions.
      edge("dataset:a", "dataset:b", "2"),
      edge("dataset:root", "file:f", null, LineageEdgeKind.Export),
    ].map((e) => [e.key, e]),
  ),
});

const facetsOf = (state: LineageState) => Object.fromEntries(lineageFacets(state).map((facet) => [facet.id, facet]));

describe("lineageFacets", () => {
  it("counts objects per app and user, and steps per kind", () => {
    const facets = facetsOf(graph());
    expect(facets.app.values.map((value) => [value.value, value.count])).toEqual([
      ["orkestrator", 2],
      ["seg", 1],
      ["track", 1],
    ]);
    expect(facets.user.values.map((value) => [value.value, value.count])).toEqual([
      ["u1", 2],
      ["u2", 1],
      [UNKNOWN, 1],
    ]);
    expect(facets.step.values.find((value) => value.value === NO_TASK)?.count).toBe(1);
    expect(facets.object.values.find((value) => value.value === LineageNodeKind.Dataset)?.count).toBe(3);
  });

  it("counts steps per function, by hash, and a task without one as Unknown", () => {
    expect(facetsOf(graph()).action.values).toEqual([
      { value: "sha-segment", label: "segment", count: 1 },
      { value: UNKNOWN, label: "Unknown function", count: 1 },
    ]);
  });

  it("names the kinds of step as their lines do", () => {
    expect(facetsOf(graph()).step.values.map((value) => value.label)).toEqual(["Derived", "Exported", "Without a task"]);
  });

  it("puts an object with no recorded app under Unknown, last", () => {
    const state = graph();
    state.nodes["dataset:b"] = { ...state.nodes["dataset:b"], app: null };
    expect(facetsOf(state).app.values.at(-1)).toMatchObject({ value: UNKNOWN, label: "Unknown app" });
  });
});

describe("applyLineageFilter", () => {
  it("returns the very same graph when nothing is hidden", () => {
    const state = graph();
    expect(applyLineageFilter(state, EMPTY_FILTER).state).toBe(state);
  });

  it("hides an app's objects, their steps, and what only they connected", () => {
    const { state, hiddenEdges, hiddenNodes } = applyLineageFilter(graph(), toggleHidden(EMPTY_FILTER, "app", "seg"));
    expect(Object.keys(state.edges)).toEqual(["dataset:root>file:f"]);
    // b hangs off a, which the hidden app made.
    expect(Object.keys(state.nodes).sort()).toEqual(["dataset:root", "file:f"]);
    expect(hiddenEdges).toBe(2);
    expect(hiddenNodes).toBe(2);
  });

  it("hides what an upload app made, task or not, but never the root", () => {
    const { state } = applyLineageFilter(graph(), toggleHidden(EMPTY_FILTER, "app", "orkestrator"));
    expect(state.nodes["dataset:root"]).toBeDefined();
    expect(state.nodes["file:f"]).toBeUndefined();
    expect(Object.keys(state.edges).sort()).toEqual(["dataset:a>dataset:b", "dataset:root>dataset:a"]);
  });

  it("keeps unconnected objects when asked to", () => {
    const filter = { ...toggleHidden(EMPTY_FILTER, "user", "u2"), pruneUnconnected: false };
    const { state } = applyLineageFilter(graph(), filter);
    expect(Object.keys(state.nodes)).toHaveLength(3);
    const kept = { ...toggleHidden(EMPTY_FILTER, "step", "derived"), pruneUnconnected: false };
    expect(Object.keys(applyLineageFilter(graph(), kept).state.nodes)).toHaveLength(4);
  });

  it("hides a function's steps and what only they connected", () => {
    const { state } = applyLineageFilter(graph(), toggleHidden(EMPTY_FILTER, "action", "sha-segment"));
    expect(Object.keys(state.nodes).sort()).toEqual(["dataset:root", "file:f"]);
    expect(Object.keys(state.edges)).toEqual(["dataset:root>file:f"]);
  });

  it("hides steps no task made", () => {
    const { state } = applyLineageFilter(graph(), toggleHidden(EMPTY_FILTER, "step", NO_TASK));
    expect(state.nodes["file:f"]).toBeUndefined();
    expect(Object.keys(state.edges)).toHaveLength(2);
  });

  it("hides a kind of object, but never the root", () => {
    const { state } = applyLineageFilter(graph(), toggleHidden(EMPTY_FILTER, "object", LineageNodeKind.Dataset));
    expect(Object.keys(state.nodes).sort()).toEqual(["dataset:root", "file:f"]);
  });

  it("drops the line of a hidden step", () => {
    const { state } = applyLineageFilter(graph(), toggleHidden(EMPTY_FILTER, "user", "u2"));
    const targets = toFlow(state).edges.map((line) => line.target);
    expect(targets).toContain("dataset:a");
    expect(targets).not.toContain("dataset:b");
  });
});

describe("the origin facet", () => {
  it("tells judged, made from judged, computed and brought in apart, and hides by it", () => {
    const state = graph();
    state.nodes["dataset:a"] = { ...state.nodes["dataset:a"], origin: Origin.Judged, restsOnJudged: true };
    state.nodes["dataset:b"] = { ...state.nodes["dataset:b"], origin: Origin.Computed, restsOnJudged: true };
    const values = lineageFacets(state).find((facet) => facet.id === "origin")!.values;
    expect(Object.fromEntries(values.map(({ value, count }) => [value, count]))).toEqual({ judged: 1, "rests-on-judged": 1, "brought-in": 2 });

    const hidden = applyLineageFilter(state, toggleHidden({ ...EMPTY_FILTER, pruneUnconnected: false }, "origin", "rests-on-judged"));
    expect(Object.keys(hidden.state.nodes).sort()).toEqual(["dataset:a", "dataset:root", "file:f"]);
  });
});

describe("the filter in the URL", () => {
  it("comes back as it was, and is no parameter while nothing is hidden", () => {
    expect(serializeFilter(EMPTY_FILTER)).toBeNull();
    expect(serializeFilter(toggleHidden(toggleHidden(EMPTY_FILTER, "app", "seg"), "app", "seg"))).toBeNull();
    const filter = { ...toggleHidden(toggleHidden(EMPTY_FILTER, "app", "seg"), "step", "derived"), pruneUnconnected: false };
    expect(parseFilter(serializeFilter(filter))).toEqual(filter);
  });

  it("hides nothing where it cannot be read", () => {
    for (const raw of [null, "", "{", "[1]", "null", '{"app":"seg","nope":["x"]}']) expect(parseFilter(raw)).toEqual(EMPTY_FILTER);
  });
});
