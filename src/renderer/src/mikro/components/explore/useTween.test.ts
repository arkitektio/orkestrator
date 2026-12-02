import type { Node } from "@xyflow/react";
import { describe, expect, it } from "vitest";
import { ease, tweenFrame } from "./useTween";

const node = (id: string, x: number, y: number): Node => ({ id, position: { x, y }, data: {} });

describe("tweenFrame", () => {
  const from = new Map([
    ["kept", { x: 0, y: 0 }],
    ["gone", { x: 50, y: 50 }],
  ]);
  const target = [node("kept", 100, 0), node("new", 200, 200)];
  const leaving = [node("gone", 50, 50)];
  const origin = { x: 10, y: 10 };

  it("slides what stays, grows what is new out of the origin, and sends what left back into it", () => {
    const half = tweenFrame({ from, target, leaving, origin, t: 0.5 });
    const at = Object.fromEntries(half.map((n) => [n.id, n]));
    expect(at.kept.position).toEqual({ x: 50, y: 0 });
    expect(at.new.position).toEqual({ x: 105, y: 105 });
    expect(at.new.style?.opacity).toBe(0.5);
    expect(at.gone.position).toEqual({ x: 30, y: 30 });
    expect(at.gone.style?.opacity).toBe(0.5);
    expect(at.gone.style?.pointerEvents).toBe("none");
  });

  it("ends exactly on the layout", () => {
    const end = tweenFrame({ from, target, leaving, origin, t: 1 });
    expect(end.find((n) => n.id === "kept")!.position).toEqual({ x: 100, y: 0 });
    expect(end.find((n) => n.id === "new")!.position).toEqual({ x: 200, y: 200 });
    expect(end.find((n) => n.id === "gone")!.style?.opacity).toBe(0);
  });

  it("without an origin, new nodes fade in where they land", () => {
    const frame = tweenFrame({ from, target, leaving: [], origin: null, t: 0.25 });
    expect(frame.find((n) => n.id === "new")!.position).toEqual({ x: 200, y: 200 });
  });
});

describe("ease", () => {
  it("starts at 0, ends at 1, and passes the middle", () => {
    expect(ease(0)).toBe(0);
    expect(ease(1)).toBe(1);
    expect(ease(0.5)).toBeCloseTo(0.5);
  });
});

describe("tweenFrame, nodes that stay", () => {
  it("hands back the very same node object, so it does not render again", () => {
    const still = node("still", 5, 5);
    const frame = tweenFrame({ from: new Map([["still", { x: 5, y: 5 }]]), target: [still], leaving: [], origin: null, t: 0.3 });
    expect(frame[0]).toBe(still);
  });
});
