import { describe, expect, it } from "vitest";
import { alignLayout } from "./useExploration";

const map = (entries: Record<string, [number, number]>) =>
  new Map(Object.entries(entries).map(([key, [x, y]]) => [key, { x, y }]));

describe("alignLayout", () => {
  it("moves the layout so the clicked node stays where it was, and grows new nodes out of it", () => {
    const { positions, origin } = alignLayout(map({ a: [0, 0], b: [100, 0] }), { key: "b", x: 500, y: 40 }, map({}), "a");
    expect(positions.get("b")).toEqual({ x: 500, y: 40 });
    expect(positions.get("a")).toEqual({ x: 400, y: 40 });
    expect(origin).toEqual({ x: 500, y: 40 });
  });

  it("without a clicked node, keeps the root where it is on screen", () => {
    const { positions, origin } = alignLayout(map({ root: [0, 0], b: [100, 0] }), null, map({ root: [300, 300], b: [10, 10] }), "root");
    expect(positions.get("root")).toEqual({ x: 300, y: 300 });
    expect(positions.get("b")).toEqual({ x: 400, y: 300 });
    expect(origin).toBeNull();
  });

  it("falls back to the first node still drawn, and leaves a first layout as it is", () => {
    expect(alignLayout(map({ x: [0, 0], y: [5, 5] }), null, map({ y: [50, 50] }), "root").positions.get("x")).toEqual({ x: 45, y: 45 });
    const first = map({ x: [0, 0] });
    expect(alignLayout(first, null, map({}), "root").positions).toBe(first);
  });
});
