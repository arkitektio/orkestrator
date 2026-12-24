import { expect, it } from "vitest";
import type { AxisType } from "@/mikro/api/graphql";
import { recordingAt } from "./recordingAt";
import { loop, raw, read, reconstruction, recording } from "./testing";
import { knownAxes, turnName } from "./turn";

type Tree = Parameters<typeof recording>[0];
const KINDS: Record<string, `${AxisType}`> = {
  t: "TIME", c: "CHANNEL", z: "SPACE", y: "SPACE", x: "SPACE", λ: "SPECTRUM", τ: "MICROTIME", m: "INDEX",
};

/** What a turn is called in a dataset of these axes, each 4 long unless it is said. */
const named = (axes: string, tree: Tree, { kinds = true, sizes = {} as Record<string, number> } = {}) => {
  const axisNames = [...axes];
  const dataset = {
    axisNames,
    shape: axisNames.map((axis) => sizes[axis] ?? 4),
    intrinsicSystem: kinds ? { axes: axisNames.map((name) => ({ name, type: KINDS[name] })) } : null,
    recording: recording(tree),
  };
  return turnName(recordingAt(dataset, {})[0].readout!.read, knownAxes(dataset));
};
const point = read("pmt", { gives: [] });
const camera = read("camera");

it.each<[string, string, Tree]>([
  ["pixel", "yx", loop(["y"], [loop(["x"], [point])])],
  ["voxel", "zyx", loop(["z"], [loop(["y"], [loop(["x"], [point])])])],
  ["line", "yx", loop(["y"], [read("array", { gives: ["x"] })])],
  ["plane", "zyx", loop(["z"], [camera])],
  ["plane", "tzyx", loop(["t", "z"], [camera])],
  ["frame", "tyx", loop(["t"], [camera])],
  ["volume", "tzyx", loop(["t"], [read("tube", { gives: ["z", "y", "x"] })])],
  ["time point", "t", loop(["t"], [point])],
  ["channel", "cyx", loop(["c"], [camera])],
  ["wavelength", "λyx", loop(["λ"], [camera])],
  ["time bin", "τyx", loop(["τ"], [camera])],
  ["frame", "tcyx", loop(["t", "c"], [camera])],
  ["step along m", "myx", loop(["m"], [camera])],
])("calls a turn one %s, over %s", (name, axes, tree) => {
  expect(named(axes, tree)).toBe(name);
});

it("does not call it a voxel where there was only one plane", () => {
  expect(named("zyx", loop(["y"], [loop(["x"], [point])]), { sizes: { z: 1 } })).toBe("pixel");
});

it("calls a loop over none of the axes what it is called", () => {
  expect(named("yx", loop(["x"], [loop([], [point], { name: "pulse" })]))).toBe("pulse");
});

it("goes by what came of the axes that were read", () => {
  const axes = [raw("ky", 4, ["y"]), raw("kx", 4, ["x"])];
  expect(named("zyx", loop(["z"], [reconstruction(axes, [read("coil", { gives: ["ky", "kx"] })])]))).toBe("plane");
  expect(named("yx", reconstruction(axes, [loop(["ky"], [read("coil", { gives: ["kx"] })])]))).toBe("step along ky");
});

it("only says along which axis where nobody gave it a kind", () => {
  expect(named("yx", loop(["x"], [point]), { kinds: false })).toBe("step along x");
});

it("has no name where nothing repeats", () => {
  expect(named("yx", camera)).toBeNull();
});
