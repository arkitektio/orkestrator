import { describe, expect, it } from "vitest";
import { LineageEdgeKind, LineageNodeKind, TransformKind } from "@/mikro/api/graphql";
import { LineageEdgeData, LineageNodeData, LineageState } from "./lineageGraph";
import { exploreLineage, rootUnfolded, samePicture, setUnfolded, sideControl } from "./lineageExplore";

const node = (key: string): LineageNodeData => ({
  key,
  kind: LineageNodeKind.Dataset,
  id: key.split(":")[1],
  name: key,
  depth: 0,
  hasMoreUp: false,
  hasMoreDown: false,
  lensCount: 0,
  lenses: [],
  axes: [],
  levels: 0,
  app: null,
  creator: null,
});

const edge = (source: string, target: string): LineageEdgeData => ({
  key: `${source}>${target}`,
  kind: LineageEdgeKind.Derivation,
  source,
  target,
  taskId: null,
  transformationKind: TransformKind.Identity,
  primary: true,
  sourceLens: null,
  action: null,
});

/**
 * p → root → a → b → c, and q → a (a's other parent).
 */
const graph = (): LineageState => ({
  root: "d:root",
  truncated: false,
  walked: {},
  nodes: Object.fromEntries(["d:p", "d:root", "d:a", "d:b", "d:c", "d:q"].map((key) => [key, node(key)])),
  edges: Object.fromEntries(
    [edge("d:p", "d:root"), edge("d:root", "d:a"), edge("d:a", "d:b"), edge("d:b", "d:c"), edge("d:q", "d:a")].map((e) => [e.key, e]),
  ),
});

const drawn = (state: LineageState, unfolded: ReturnType<typeof rootUnfolded>) =>
  Object.keys(exploreLineage(state, unfolded).state.nodes).sort();

describe("exploreLineage", () => {
  it("opens on the root and its direct parents and children", () => {
    const view = exploreLineage(graph(), rootUnfolded("d:root"));
    expect(Object.keys(view.state.nodes).sort()).toEqual(["d:a", "d:p", "d:root"]);
    expect(Object.keys(view.state.edges).sort()).toEqual(["d:p>d:root", "d:root>d:a"]);
    // a has a child and another parent, both folded away.
    expect(view.sides["d:a"]).toEqual({
      up: { shown: 1, hidden: 1, unfolded: false },
      down: { shown: 0, hidden: 1, unfolded: false },
    });
  });

  it("grows both ways from an unfolded node, and one way from a half-unfolded one", () => {
    const both = setUnfolded(rootUnfolded("d:root"), "d:a", "both", true);
    expect(drawn(graph(), both)).toEqual(["d:a", "d:b", "d:p", "d:q", "d:root"]);
    const down = setUnfolded(rootUnfolded("d:root"), "d:a", "down", true);
    expect(drawn(graph(), down)).toEqual(["d:a", "d:b", "d:p", "d:root"]);
  });

  it("folding hides the whole branch beyond, and unfolding brings it back as it was", () => {
    let unfolded = setUnfolded(rootUnfolded("d:root"), "d:a", "both", true);
    unfolded = setUnfolded(unfolded, "d:b", "down", true);
    expect(drawn(graph(), unfolded)).toContain("d:c");

    const folded = setUnfolded(unfolded, "d:a", "both", false);
    expect(drawn(graph(), folded)).toEqual(["d:a", "d:p", "d:root"]);
    expect(drawn(graph(), setUnfolded(folded, "d:a", "both", true))).toContain("d:c");
  });

  it("keeps what another unfolded node still reaches", () => {
    // p also made a, and p is unfolded down: a stays when the root folds.
    const state = graph();
    const extra = edge("d:p", "d:a");
    state.edges[extra.key] = extra;
    const unfolded = setUnfolded(rootUnfolded("d:root"), "d:p", "down", true);
    expect(drawn(state, setUnfolded(unfolded, "d:root", "down", false))).toEqual(["d:a", "d:p", "d:root"]);
    // Without p's route, folding the root's children hides a.
    expect(drawn(graph(), setUnfolded(rootUnfolded("d:root"), "d:root", "down", false))).toEqual(["d:p", "d:root"]);
  });
});

describe("setUnfolded", () => {
  it("is the same object when nothing changes, and drops a node folded both ways", () => {
    const start = rootUnfolded("d:root");
    expect(setUnfolded(start, "d:root", "up", true)).toBe(start);
    expect(setUnfolded(start, "d:a", "down", false)).toBe(start);
    expect(setUnfolded(start, "d:root", "both", false)).toEqual({});
  });
});

describe("samePicture", () => {
  it("tells a click that changed nothing drawn from one that did", () => {
    const state = graph();
    const before = exploreLineage(state, rootUnfolded("d:root")).state;
    // b is not drawn, so unfolding it changes nothing drawn.
    const after = exploreLineage(state, setUnfolded(rootUnfolded("d:root"), "d:b", "up", true)).state;
    expect(samePicture(before, after)).toBe(true);
    expect(samePicture(before, exploreLineage(state, setUnfolded(rootUnfolded("d:root"), "d:a", "down", true)).state)).toBe(false);
  });
});

describe("sideControl", () => {
  it("folds what is unfolded, unfolds what is hidden or not loaded, and only flags a capped side", () => {
    expect(sideControl({ shown: 2, hidden: 0, unfolded: true }, null)).toEqual({ action: "fold", count: 2, capped: false });
    expect(sideControl({ shown: 2, hidden: 0, unfolded: true }, "capped")).toMatchObject({ action: "fold", capped: true });
    expect(sideControl({ shown: 1, hidden: 1, unfolded: false }, null)).toEqual({ action: "unfold", count: 1, capped: false });
    expect(sideControl({ shown: 0, hidden: 0, unfolded: false }, "more")).toMatchObject({ action: "unfold" });
    // Unfolded but nothing came back yet: still something to ask for.
    expect(sideControl({ shown: 0, hidden: 0, unfolded: true }, "more")).toMatchObject({ action: "unfold" });
    expect(sideControl({ shown: 0, hidden: 0, unfolded: false }, "capped")).toMatchObject({ action: "capped" });
    expect(sideControl({ shown: 1, hidden: 0, unfolded: false }, null)).toBeNull();
  });
});
