import { describe, expect, it } from "vitest";
import { ForceEdge, forceLayout, MIN_GAP, RESIDENCY_SPRING, TRANSFORMATION_SPRING } from "./forceLayout";
import { NODE_DIAMETER } from "./nodeSize";

/**
 * A dataset's grid with four residents, a calibration, a stage frame two tiles
 * register into, a world above it, and an island connected to nothing.
 */
const SYSTEMS = ["grid", "physical", "stage", "tileA", "tileB", "world"];
const RESIDENTS = [
  ["r1", "grid"],
  ["r2", "grid"],
  ["r3", "grid"],
  ["r4", "grid"],
  ["r5", "tileA"],
  ["r6", "tileB"],
];
const TRANSFORMATIONS = [
  ["grid", "physical"],
  ["physical", "stage"],
  ["tileA", "stage"],
  ["tileB", "stage"],
  ["stage", "world"],
];
const ISLAND = ["island-a", "island-b"];

const nodes = [...SYSTEMS, ...RESIDENTS.map(([id]) => id), ...ISLAND];
const edges: ForceEdge[] = [
  ...RESIDENTS.map(([id, system]) => ({ source: system, target: id, ...RESIDENCY_SPRING })),
  ...TRANSFORMATIONS.map(([source, target]) => ({ source, target, ...TRANSFORMATION_SPRING })),
  { source: ISLAND[0], target: ISLAND[1], ...TRANSFORMATION_SPRING },
];

const gap = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

const expectNoOverlap = (laid: Map<string, { x: number; y: number }>) => {
  const placed = [...laid];
  for (let i = 0; i < placed.length; i++) {
    for (let j = i + 1; j < placed.length; j++) {
      expect(gap(placed[i][1], placed[j][1]), `${placed[i][0]} and ${placed[j][0]} overlap`).toBeGreaterThanOrEqual(NODE_DIAMETER);
    }
  }
};

/** A binary tree of `systems` spaces with two residents each. */
const big = (systems: number) => {
  const ids: string[] = [];
  const links: ForceEdge[] = [];
  for (let i = 0; i < systems; i++) {
    ids.push(`s${i}`);
    for (let r = 0; r < 2; r++) {
      ids.push(`s${i}r${r}`);
      links.push({ source: `s${i}`, target: `s${i}r${r}`, ...RESIDENCY_SPRING });
    }
    if (i > 0) links.push({ source: `s${i}`, target: `s${Math.floor(i / 2)}`, ...TRANSFORMATION_SPRING });
  }
  return { ids, links };
};

describe("forceLayout", () => {
  it("never lets two circles touch", () => {
    expectNoOverlap(forceLayout({ nodes, edges }));
  });

  it("places every node, including the island nothing connects to", () => {
    const laid = forceLayout({ nodes, edges });
    expect(laid.size).toBe(nodes.length);
    for (const at of laid.values()) {
      expect(Number.isFinite(at.x)).toBe(true);
      expect(Number.isFinite(at.y)).toBe(true);
    }
  });

  it("settles in the same place every time", () => {
    expect([...forceLayout({ nodes, edges })]).toEqual([...forceLayout({ nodes, edges })]);
  });

  it("keeps a resident nearer its own space than the graph is wide", () => {
    const laid = forceLayout({ nodes, edges });
    let width = 0;
    for (const a of SYSTEMS) for (const b of SYSTEMS) width = Math.max(width, gap(laid.get(a)!, laid.get(b)!));
    for (const [resident, home] of RESIDENTS) {
      expect(gap(laid.get(resident)!, laid.get(home)!)).toBeLessThan(width / 2);
    }
  });

  it("moves nothing when nothing is new (folding)", () => {
    const laid = forceLayout({ nodes, edges });
    const fewer = nodes.filter((id) => id !== "world");
    const again = forceLayout({ nodes: fewer, edges, previous: laid });
    for (const id of fewer) expect(again.get(id)).toEqual(laid.get(id));
  });

  it("makes room for what is unfolded without reshuffling the rest", () => {
    const before = nodes.filter((id) => id !== "tileA" && id !== "r5");
    const laid = forceLayout({ nodes: before, edges });
    const after = forceLayout({ nodes, edges, previous: laid });
    expectNoOverlap(after);
    // The new ones come in beside the space that brought them in…
    expect(gap(after.get("tileA")!, after.get("stage")!)).toBeLessThan(TRANSFORMATION_SPRING.length * 2);
    // …and the rest only shift a little, staying where the eye left them.
    const moved = before.map((id) => gap(after.get(id)!, laid.get(id)!));
    const meanMove = moved.reduce((sum, d) => sum + d, 0) / moved.length;
    expect(meanMove).toBeLessThan(NODE_DIAMETER);
  });

  it("lays out a few hundred nodes, and unfolds into them, quickly", () => {
    const { ids, links } = big(200);
    let started = performance.now();
    const laid = forceLayout({ nodes: ids, edges: links });
    const cold = performance.now() - started;
    expect(laid.size).toBe(ids.length);
    expectNoOverlap(laid);

    const more = big(210);
    started = performance.now();
    forceLayout({ nodes: more.ids, edges: more.links, previous: laid });
    const warm = performance.now() - started;
    // Logged before the bounds, so a slow run still says how slow.
    console.info(`[forceLayout] 600 nodes: cold ${cold.toFixed(0)}ms, warm +30: ${warm.toFixed(0)}ms`);
    // Loose enough not to flake on a busy box; ELK stress took seconds here.
    // CI runs the suite under v8 coverage on a 2-vCPU runner, ~10x this box
    // (cold 260ms here, 1.5-2.8s there), so it gets the same 5x headroom as
    // graphlayout's own "few hundred nodes" bound.
    expect(cold).toBeLessThan(process.env.CI ? 7500 : 1500);
    expect(warm).toBeLessThan(process.env.CI ? 5000 : 1000);
    // The bounds above judge the speed; vitest's 5s default would cut a CI run off before
    // they are read (cold + warm may take up to 12.5s there), so the timeout sits past both.
  }, 20_000);
});

void MIN_GAP;
