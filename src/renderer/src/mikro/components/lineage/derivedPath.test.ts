import { describe, expect, it } from "vitest";
import { LineageEdgeKind, LineageNodeKind, Origin } from "@/mikro/api/graphql";
import { derivedLink, matchesOf, parsePath, serializePath, stepInputs, stepOptions, stepSummary } from "./derivedPath";
import { LineageNodeData, LineageState } from "./lineageGraph";

const node = (key: string, kind: LineageNodeKind, app: string | null): LineageNodeData =>
  ({
    key,
    kind,
    id: key.split(":")[1],
    name: key,
    depth: 1,
    hasMoreUp: false,
    hasMoreDown: false,
    lensCount: 0,
    lenses: [],
    axes: [],
    levels: 0,
    steps: [],
    app: app ? { identifier: app, clientId: "c" } : null,
  }) as LineageNodeData;

describe("the path in the URL", () => {
  it("survives a round trip and drops what it cannot read", () => {
    const steps = [{ action: "sha-seg" }, { app: "openuc", kinds: [LineageNodeKind.TableDataset], direct: true }, { origin: Origin.Judged, key: "mask" }];
    expect(parsePath(serializePath(steps))).toEqual(steps);
    expect(serializePath([])).toBeNull();
    expect(parsePath("not json")).toEqual([]);
    expect(parsePath('{"app":"x"}')).toEqual([]);
    expect(parsePath('[{"kinds":["NOPE","TABLE_DATASET"],"direct":"yes","origin":"GUESSED"}]')).toEqual([
      { kinds: [LineageNodeKind.TableDataset] },
    ]);
  });

  it("asks the server with every field spelled out", () => {
    expect(stepInputs([{}, { action: "a", kinds: [], direct: true }])).toEqual([
      { app: null, action: null, kinds: null, direct: false, origin: null, key: null },
      { app: null, action: "a", kinds: null, direct: true, origin: null, key: null },
    ]);
  });

  it("links to the page with the steps", () => {
    expect(derivedLink(LineageNodeKind.File, "7")).toBe("/mikro/derived/file/7");
    expect(derivedLink(LineageNodeKind.Dataset, "7", [{ app: "a" }])).toBe(
      `/mikro/derived/arraydataset/7?steps=${encodeURIComponent('[{"app":"a"}]')}`,
    );
  });
});

describe("what a step can ask", () => {
  const state: LineageState = {
    root: "file:1",
    nodes: {
      "file:1": node("file:1", LineageNodeKind.File, "uploader"),
      "dataset:2": node("dataset:2", LineageNodeKind.Dataset, "openuc"),
      "tabledataset:3": node("tabledataset:3", LineageNodeKind.TableDataset, null),
    },
    edges: {
      "T:1": {
        key: "T:1",
        kind: LineageEdgeKind.Derivation,
        source: "dataset:2",
        target: "tabledataset:3",
        taskId: "t",
        primary: true,
        action: { hash: "sha-seg", name: "Segment cells" },
      },
    },
    truncated: false,
    walked: {},
  };

  it("offers what was made from the root, never the root's own app or Unknown", () => {
    const options = stepOptions(state);
    expect(options.apps).toEqual([{ value: "openuc", label: "openuc" }]);
    expect(options.actions).toEqual([{ value: "sha-seg", label: "Segment cells" }]);
    expect(options.kinds.map((kind) => kind.value).sort()).toEqual([LineageNodeKind.Dataset, LineageNodeKind.TableDataset].sort());
  });

  it("says a step in a few words", () => {
    const options = stepOptions(state);
    expect(stepSummary({}, options)).toBe("Anything");
    expect(stepSummary({ action: "sha-seg", kinds: [LineageNodeKind.TableDataset] }, options)).toBe("Segment cells · Table");
    expect(stepSummary({ app: "gone" }, options)).toBe("made with gone");
    expect(stepSummary({ kinds: [LineageNodeKind.TableDataset], origin: Origin.Judged }, options)).toBe("Table · judged");
  });

  it("finds what the last step matched", () => {
    const nodes = [
      { key: "a", steps: [1] },
      { key: "b", steps: [2] },
      { key: "c", steps: [1, 2] },
    ];
    expect(matchesOf(nodes, [{}, {}]).map((n) => n.key)).toEqual(["b", "c"]);
    expect(matchesOf(nodes, [])).toEqual([]);
  });
});
