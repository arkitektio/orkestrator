import { describe, expect, it } from "vitest";
import { AnnotationRelation, LineageEdgeKind, LineageNodeKind, Origin, TransformKind, ValueRelation } from "@/mikro/api/graphql";
import { layoutLineage, DATA_NODE_SIZE, dataNodeHeight, LENS_ROW_HEIGHT, LENS_ROWS_PADDING, lensRowCentre, HEADER_CENTRE, LABEL_LINE_Y, LABEL_SIZE, pathThrough, SCHEMATIC_HEIGHT } from "./layout";
import {
  LineageAnswer,
  LineageEdgeData,
  LineageNodeData,
  LineageState,
  kindFromSegment,
  mergeLineage,
  toFlow,
  walkState,
  titleOf,
} from "./lineageGraph";
import { stepsOf, stepTypeOf } from "./lineageSteps";

const node = (key: string, depth: number, more: Partial<LineageNodeData> = {}): LineageNodeData => {
  const [kind, id] = key.split(":");
  return {
    key,
    kind: kind === "file" ? LineageNodeKind.File : LineageNodeKind.Dataset,
    id,
    name: key,
    depth,
    hasMoreUp: false,
    hasMoreDown: false,
    lensCount: 0,
    lenses: [],
    axes: [],
    levels: 0,
    ...more,
  };
};

const edge = (source: string, target: string, taskId: string | null, more: Partial<LineageEdgeData> = {}): LineageEdgeData => ({
  key: `T:${source}>${target}`,
  kind: LineageEdgeKind.Derivation,
  source,
  target,
  taskId,
  transformationKind: TransformKind.Identity,
  primary: true,
  sourceLens: null,
  action: null,
  ...more,
});

const answer = (root: string, nodes: LineageNodeData[], edges: LineageEdgeData[], truncated = false): LineageAnswer => ({
  root,
  nodes,
  edges,
  truncated,
});

describe("mergeLineage", () => {
  it("shifts a later answer's depths by where it was rooted", () => {
    const first = mergeLineage(null, answer("dataset:1", [node("dataset:1", 0), node("dataset:2", 1, { hasMoreDown: true })], [edge("dataset:1", "dataset:2", null)]));
    const second = mergeLineage(
      first,
      answer("dataset:2", [node("dataset:2", 0), node("dataset:3", 1)], [edge("dataset:2", "dataset:3", null)]),
      { key: "dataset:2", direction: "down" },
    );
    expect(second.root).toBe("dataset:1");
    expect(second.nodes["dataset:3"].depth).toBe(2);
    expect(second.nodes["dataset:2"].hasMoreDown).toBe(false);
    expect(Object.keys(second.edges)).toHaveLength(2);
  });

  it("only ever clears 'more', except on the node an expansion was rooted at", () => {
    const first = mergeLineage(null, answer("dataset:1", [node("dataset:1", 0, { hasMoreUp: true }), node("dataset:2", 1, { hasMoreUp: false })], []));
    // A later answer, seeing dataset:2 without one of its parents, may claim it has more up.
    const second = mergeLineage(first, answer("dataset:3", [node("dataset:3", 0), node("dataset:2", -1, { hasMoreUp: true })], []), {
      key: "dataset:3",
      direction: "up",
    });
    expect(second.nodes["dataset:2"].hasMoreUp).toBe(false);

    // The expanded node's own flag is the answer's: capped stays capped.
    const third = mergeLineage(second, answer("dataset:1", [node("dataset:1", 0, { hasMoreUp: true })], []), { key: "dataset:1", direction: "up" });
    expect(third.nodes["dataset:1"].hasMoreUp).toBe(true);
  });

  it("is idempotent", () => {
    const one = answer("dataset:1", [node("dataset:1", 0), node("dataset:2", 1)], [edge("dataset:1", "dataset:2", "t1")]);
    const once = mergeLineage(null, one);
    expect(mergeLineage(once, one)).toEqual(once);
  });

  it("walks both ways at once, taking both of the rooted node's flags from the answer", () => {
    const first = mergeLineage(
      null,
      answer("dataset:1", [node("dataset:1", 0), node("dataset:2", 1, { hasMoreUp: true, hasMoreDown: true })], [edge("dataset:1", "dataset:2", null)]),
      { key: "dataset:1", direction: "both" },
    );
    expect(walkState(first, "dataset:2", "up")).toBe("more");
    expect(walkState(first, "dataset:1", "down")).toBeNull();

    const second = mergeLineage(
      first,
      answer(
        "dataset:2",
        // Its other parent, and more children than the fan-out lets through.
        [node("dataset:2", 0, { hasMoreDown: true }), node("dataset:0", -1), node("dataset:3", 1)],
        [edge("dataset:1", "dataset:2", null), edge("dataset:0", "dataset:2", null), edge("dataset:2", "dataset:3", null)],
      ),
      { key: "dataset:2", direction: "both" },
    );
    expect(second.nodes["dataset:0"].depth).toBe(0);
    expect(second.nodes["dataset:3"].depth).toBe(2);
    expect(walkState(second, "dataset:2", "up")).toBeNull();
    expect(walkState(second, "dataset:2", "down")).toBe("capped");
  });

  it("keeps the very same state when an answer adds nothing", () => {
    const one = answer("dataset:1", [node("dataset:1", 0), node("dataset:2", 1)], [edge("dataset:1", "dataset:2", "t1")]);
    const once = mergeLineage(null, one, { key: "dataset:1", direction: "both" });
    expect(mergeLineage(once, one, { key: "dataset:1", direction: "down" })).toBe(once);

    // A new flag changes the nodes, but leaves the edges as they were.
    const flagged = mergeLineage(once, answer("dataset:2", [node("dataset:2", 0)], []), { key: "dataset:2", direction: "up" });
    expect(flagged).not.toBe(once);
    expect(flagged.edges).toBe(once.edges);
  });
});

describe("toFlow", () => {
  const two = () => [node("dataset:1", 0), node("dataset:2", 1)];

  it("draws a derivation as an edge between the two objects, through its label", () => {
    const state = mergeLineage(null, answer("dataset:1", two(), [edge("dataset:1", "dataset:2", "t", { valueRelation: ValueRelation.Measured })]));
    const { nodes, edges, links } = toFlow(state);
    const [label] = nodes.filter((n) => n.type === "label");
    expect(label.type === "label" && label.bundle.steps.map((step) => step.label)).toEqual(["Measured"]);
    expect(edges).toEqual([expect.objectContaining({ source: "dataset:1", target: "dataset:2", via: label.id, group: null })]);
    // The layout places the label between them.
    expect(links.map((link) => [link.source, link.target])).toEqual([["dataset:1", label.id], [label.id, "dataset:2"]]);
  });

  it("draws one line from each lens a step read, all through one label", () => {
    const state = mergeLineage(
      null,
      answer("dataset:1", two(), [
        edge("dataset:1", "dataset:2", "t", { key: "T:a", sourceLens: "11" }),
        edge("dataset:1", "dataset:2", "t", { key: "T:b", sourceLens: "12" }),
      ]),
    );
    const { nodes, edges } = toFlow(state);
    expect(edges.map((e) => e.sourceHandle)).toEqual(["lens:11", "lens:12"]);
    expect(nodes.filter((n) => n.type === "label")).toHaveLength(1);
  });

  it("names the app its child was made with, but none for shapes judged on data", () => {
    const app = { identifier: "openuc", version: "1", clientId: "c" };
    const state = mergeLineage(
      null,
      answer(
        "dataset:1",
        [node("dataset:1", 0), node("dataset:2", 1, { app }), node("dataset:3", 1, { app })],
        [edge("dataset:1", "dataset:2", null), edge("dataset:1", "dataset:3", null, { kind: LineageEdgeKind.JudgedOn })],
      ),
    );
    expect(stepsOf(state).map((step) => [step.type, step.app])).toEqual([
      ["derived", "openuc"],
      ["judged-on", undefined],
    ]);
  });
});

describe("stepTypeOf", () => {
  const typeOf = (more: Partial<LineageEdgeData>) => stepTypeOf(edge("dataset:1", "dataset:2", "t", more));

  it("says what a file link is, then how a shape was made, then what happened to the values", () => {
    expect(typeOf({ kind: LineageEdgeKind.Ingest })).toBe("imported");
    expect(typeOf({ kind: LineageEdgeKind.Export, valueRelation: ValueRelation.Identical })).toBe("exported");
    expect(typeOf({ kind: LineageEdgeKind.ShapeDerivation, annotationRelation: AnnotationRelation.Refined })).toBe("refined");
    expect(typeOf({ kind: LineageEdgeKind.ShapeDerivation })).toBe("shape-derived");
    expect(typeOf({ valueRelation: ValueRelation.Transformed })).toBe("processed");
    expect(typeOf({ valueRelation: ValueRelation.Identical })).toBe("same-values");
  });

  it("falls back to Judged or Derived only where nobody said what happened", () => {
    expect(typeOf({})).toBe("derived");
    expect(typeOf({ origin: Origin.Judged })).toBe("judged");
    expect(typeOf({ origin: Origin.Judged, valueRelation: ValueRelation.Categorized })).toBe("labelled");
  });
});

describe("routes", () => {
  it("reads a kind back from its segment", () => {
    expect(kindFromSegment("arraydataset")).toBe(LineageNodeKind.Dataset);
    expect(kindFromSegment("annotation")).toBe(LineageNodeKind.Annotation);
    expect(kindFromSegment("nope")).toBeUndefined();
  });
});

describe("layoutLineage", () => {
  it("runs a line level with the header of the tile it leads to", async () => {
    const at = await layoutLineage(
      [{ id: "a", type: "data" }, { id: "s", type: "label" }, { id: "b", type: "data" }],
      [{ id: "1", source: "a", target: "s" }, { id: "2", source: "s", target: "b" }],
    );
    const line = at.get("s")!.y + LABEL_LINE_Y;
    expect(line).toBeCloseTo(at.get("b")!.y + HEADER_CENTRE, 0);
    expect(at.get("b")!.x).toBeGreaterThan(at.get("s")!.x + LABEL_SIZE.width);
  });

  it("runs a line through its label, flat along the word", () => {
    const path = pathThrough({ x: 0, y: 0 }, { x: 100, y: 40 }, { x: 400, y: 0 });
    const y = 40 + LABEL_LINE_Y;
    expect(path.startsWith("M0,0 ")).toBe(true);
    expect(path).toContain(` 100,${y} L${100 + LABEL_SIZE.width},${y} `);
    expect(path.endsWith(" 400,0")).toBe(true);
  });

  it("lays out the walk's limit without overlaps, fast enough for the main thread", async () => {
    // A realistic shape at the 300-node limit: ingests fanning into chains of steps.
    const nodes: { id: string; type: "data" | "label" }[] = [];
    const edges: { id: string; source: string; target: string }[] = [];
    for (let file = 0; file < 10; file++) {
      nodes.push({ id: `f${file}`, type: "data" });
      let previous = `f${file}`;
      for (let step = 0; step < 14; step++) {
        const task = `t${file}-${step}`;
        const data = `d${file}-${step}`;
        nodes.push({ id: task, type: "label" }, { id: data, type: "data" });
        edges.push({ id: `${previous}>${task}`, source: previous, target: task }, { id: `${task}>${data}`, source: task, target: data });
        if (step % 4 === 3) {
          // A branch off the chain.
          const side = `s${file}-${step}`;
          nodes.push({ id: side, type: "data" });
          edges.push({ id: `${task}>${side}`, source: task, target: side });
        }
        previous = data;
      }
    }

    await layoutLineage(nodes, edges); // warm the engine
    const started = performance.now();
    const positions = await layoutLineage(nodes, edges);
    const elapsed = performance.now() - started;
    console.info(`[lineage layout] ${nodes.length} nodes, ${edges.length} edges: ${elapsed.toFixed(1)}ms`);

    const boxes = nodes.map((n) => ({ ...positions.get(n.id)!, ...(n.type === "label" ? LABEL_SIZE : DATA_NODE_SIZE) }));
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i];
        const b = boxes[j];
        const overlaps = a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
        expect(overlaps).toBe(false);
      }
    }
    // 500 ms is the main-thread budget. CI runs the whole suite in parallel under
    // coverage on a shared runner, where the same layout measured 630-960 ms: there
    // the budget only catches a layout that went pathologically slow.
    expect(elapsed).toBeLessThan(process.env.CI ? 2500 : 500);
  });
});

describe("lens ports", () => {
  it("lays edges out of the row they leave from, without overlapping the taller tiles", async () => {
    // A dataset with four lenses; two children, one from the first lens and one from the last.
    const height = dataNodeHeight(4, false);
    const nodes = [
      { id: "root", type: "data" as const, height, ports: [0, 1, 2, 3].map((index) => ({ handle: `lens:${index}`, y: lensRowCentre(index) })) },
      { id: "fromFirst", type: "data" as const },
      { id: "fromLast", type: "data" as const },
    ];
    const edges = [
      { id: "a", source: "root", sourceHandle: "lens:3", target: "fromLast" },
      { id: "b", source: "root", sourceHandle: "lens:0", target: "fromFirst" },
    ];
    const positions = await layoutLineage(nodes, edges);
    // The child of the top row sits above the child of the bottom row: the layout read the ports.
    expect(positions.get("fromFirst")!.y).toBeLessThan(positions.get("fromLast")!.y);
    const root = positions.get("root")!;
    const first = positions.get("fromFirst")!;
    expect(first.x).toBeGreaterThanOrEqual(root.x + DATA_NODE_SIZE.width);
  });

  it("moves an array dataset's lens rows below its schematic, and the tile grows by it", () => {
    expect(dataNodeHeight(2, false, SCHEMATIC_HEIGHT) - dataNodeHeight(2, false)).toBe(SCHEMATIC_HEIGHT);
    expect(lensRowCentre(1, SCHEMATIC_HEIGHT) - lensRowCentre(1)).toBe(SCHEMATIC_HEIGHT);
    // The last row's centre is half a row and the padding above the tile's bottom.
    expect(dataNodeHeight(2, false, SCHEMATIC_HEIGHT) - lensRowCentre(1, SCHEMATIC_HEIGHT)).toBe(LENS_ROW_HEIGHT / 2 + LENS_ROWS_PADDING);
  });
});

describe("judged steps", () => {
  it("marks a judged step, a task's included, and counts the shapes judged on data", () => {
    const state = mergeLineage(
      null,
      answer(
        "dataset:1",
        [node("dataset:1", 0), node("dataset:2", 1), node("dataset:3", 1), node("dataset:4", 1), node("dataset:5", 1)],
        [
          edge("dataset:1", "dataset:2", null, { kind: LineageEdgeKind.JudgedOn, origin: Origin.Judged, shapeCount: 42, primary: false }),
          edge("dataset:1", "dataset:3", null, { origin: Origin.Judged }),
          edge("dataset:1", "dataset:4", "t", { origin: Origin.Judged }),
          edge("dataset:1", "dataset:5", null, { origin: Origin.Computed }),
        ],
      ),
    );
    const steps = Object.fromEntries(stepsOf(state).map((step) => [step.target, [step.label, step.judged]]));
    expect(steps).toEqual({
      "dataset:2": ["42 shapes judged", true],
      "dataset:3": ["Judged", true],
      "dataset:4": ["Judged", true],
      "dataset:5": ["Derived", false],
    });
  });

  it("never adds up shapes judged on two lenses: one shape may be in both", () => {
    const judged = (key: string, sourceLens: string) =>
      edge("dataset:1", "dataset:2", null, { key, sourceLens, kind: LineageEdgeKind.JudgedOn, origin: Origin.Judged, shapeCount: 3 });
    const state = mergeLineage(null, answer("dataset:1", [node("dataset:1", 0), node("dataset:2", 1)], [judged("J:1", "1"), judged("J:2", "2")]));
    expect(stepsOf(state).map((step) => step.label)).toEqual(["3 shapes judged", "3 shapes judged"]);
  });
});

describe("titleOf", () => {
  it("calls a derived node by its key, a root or a file by its name", () => {
    expect(titleOf({ name: "scan_003_out", derivationKey: "mask" })).toBe("mask");
    expect(titleOf({ name: "scan_003", derivationKey: "root" })).toBe("scan_003");
    expect(titleOf({ name: "scan.czi", derivationKey: null })).toBe("scan.czi");
  });
});
