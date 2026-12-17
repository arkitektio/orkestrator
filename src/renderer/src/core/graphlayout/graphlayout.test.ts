import { describe, expect, it } from "vitest";
import { layeredLayout, layersOf, pullForward, radialLayout } from ".";

const box = (id: string, width = 100, height = 40) => ({ id, width, height });
const overlaps = (
  at: Map<string, { x: number; y: number }>,
  nodes: { id: string; width: number; height: number }[],
) => {
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      const a = { ...at.get(nodes[i].id)!, ...nodes[i] };
      const b = { ...at.get(nodes[j].id)!, ...nodes[j] };
      if (a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height) return true;
    }
  }
  return false;
};

/** a → b, a → c, b → d, c → d: a diamond. */
const nodes = ["a", "b", "c", "d"].map((id) => box(id));
const edges = [
  { source: "a", target: "b" },
  { source: "a", target: "c" },
  { source: "b", target: "d" },
  { source: "c", target: "d" },
];

describe("layersOf", () => {
  it("puts each node one past its furthest parent, and survives a cycle", () => {
    expect(Object.fromEntries(layersOf(["a", "b", "c", "d"], edges))).toEqual({ a: 0, b: 1, c: 1, d: 2 });
    const cycle = layersOf(["x", "y"], [
      { source: "x", target: "y" },
      { source: "y", target: "x" },
    ]);
    expect(cycle.size).toBe(2);
  });
});

describe("pullForward", () => {
  // file → dataset → label → collection, and a second file → its label → the same collection.
  const lineage = [
    { source: "file", target: "dataset" },
    { source: "dataset", target: "derived" },
    { source: "derived", target: "collection" },
    { source: "traces", target: "imported" },
    { source: "imported", target: "collection" },
  ];
  const ids = ["file", "dataset", "derived", "collection", "traces", "imported"];

  it("puts a second source beside the other sources of what it leads to", () => {
    const layers = pullForward(layersOf(ids, lineage), lineage);
    expect(layers.get("traces")).toBe(layers.get("dataset"));
    expect(layers.get("imported")).toBe(layers.get("derived"));
    // What sets the depth stays where it was.
    expect(layers.get("file")).toBe(0);
    expect(layers.get("collection")).toBe(3);
  });

  it("leaves a node with more lines in than out, and keeps every edge one way", () => {
    const merge = [
      { source: "a", target: "m" },
      { source: "b", target: "m" },
      { source: "m", target: "z" },
      { source: "a", target: "x" },
      { source: "x", target: "y" },
      { source: "y", target: "z" },
    ];
    const layers = pullForward(layersOf(["a", "b", "m", "x", "y", "z"], merge), merge);
    expect(layers.get("m")).toBe(1);
    for (const edge of merge) expect(layers.get(edge.target)!).toBeGreaterThan(layers.get(edge.source)!);
  });
});

describe("layeredLayout", () => {
  it("runs every edge one way, in either direction, without overlaps", () => {
    const right = layeredLayout({ nodes, edges, direction: "RIGHT" });
    for (const edge of edges) expect(right.get(edge.target)!.x).toBeGreaterThan(right.get(edge.source)!.x);
    expect(overlaps(right, nodes)).toBe(false);

    const down = layeredLayout({ nodes, edges, direction: "DOWN" });
    for (const edge of edges) expect(down.get(edge.target)!.y).toBeGreaterThan(down.get(edge.source)!.y);
    expect(overlaps(down, nodes)).toBe(false);
  });

  it("is deterministic, and moves nothing when nothing is new", () => {
    const first = layeredLayout({ nodes, edges });
    expect([...layeredLayout({ nodes, edges })]).toEqual([...first]);
    const fewer = nodes.slice(0, 3);
    const again = layeredLayout({ nodes: fewer, edges, previous: first });
    for (const node of fewer) expect(again.get(node.id)).toEqual(first.get(node.id));
  });

  it("lays out a few hundred nodes quickly", () => {
    const many = Array.from({ length: 400 }, (_, i) => box(`n${i}`));
    const links = many.slice(1).map((node, i) => ({ source: `n${Math.floor(i / 3)}`, target: node.id }));
    const started = performance.now();
    const at = layeredLayout({ nodes: many, edges: links });
    expect(performance.now() - started).toBeLessThan(process.env.CI ? 2500 : 500);
    expect(overlaps(at, many)).toBe(false);
  });
});

describe("radialLayout", () => {
  it("puts the root in the middle and each ring further out", () => {
    const star = ["root", "a", "b", "c", "aa"].map((id) => box(id, 40, 40));
    const links = [
      { source: "root", target: "a" },
      { source: "root", target: "b" },
      { source: "root", target: "c" },
      { source: "a", target: "aa" },
    ];
    const at = radialLayout({ nodes: star, edges: links, root: "root" });
    const distance = (id: string) => Math.hypot(at.get(id)!.x + 20, at.get(id)!.y + 20);
    expect(distance("root")).toBeCloseTo(0);
    expect(distance("aa")).toBeGreaterThan(distance("a"));
    expect(overlaps(at, star)).toBe(false);
  });

  it("places what the root does not reach too", () => {
    const at = radialLayout({ nodes: [box("root"), box("alone")], edges: [], root: "root" });
    expect(at.size).toBe(2);
    expect(Number.isFinite(at.get("alone")!.x)).toBe(true);
  });
});
