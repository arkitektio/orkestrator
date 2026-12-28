import { describe, expect, it } from "vitest";
import type { ProbePoint } from "../../platform/probe/probePoints";
import type { ProbeResult } from "../../platform/probe/probeTypes";
import type { LayerState } from "../../platform/stores/sceneStore";
import { seenByAll } from "./planViews";
import { createRecordedLayersSelector, recordedSections } from "./recordedSections";

const layer = (id: string, dataset: string, more: object = {}) =>
  ({
    id,
    visible: true,
    intensityAxis: "c",
    phasorAxis: null,
    channels: [{ intensityIndex: 0, visible: true }],
    phasors: [],
    renderAxes: { x: "x", y: "y", z: null },
    lens: {
      name: id,
      slices: [],
      activeAnchors: [],
      dataset: { id: dataset, axisNames: ["c", "t", "y", "x"], dataArrays: [{ level: 0, shape: [2, 9, 8, 8] }] },
    },
    ...more,
  }) as unknown as LayerState;

const hit = (layerId: string, x: number) =>
  ({ layerId, strategy: "plane", sliceSignature: "", voxelIndex: [x, 2, 0] }) as unknown as ProbeResult;

const layers = [layer("a", "1"), layer("b", "2"), layer("c", "1"), layer("off", "3", { visible: false })];
const sections = (more: Partial<Parameters<typeof recordedSections>[0]> = {}) =>
  recordedSections({
    layers,
    probed: { points: [], live: null, liveInfo: [] },
    sliders: { dimSelections: { t: 4 } },
    selectedLayerId: null,
    dataLayerId: null,
    ...more,
  });
const shape = (of: ReturnType<typeof sections>) =>
  of.map(({ datasetId, layers: held }) => [datasetId, held.map(({ id }) => id).join()]);

describe("recordedSections", () => {
  it("has a section per dataset of the visible layers while nothing is probed", () => {
    const idle = sections();
    expect(shape(idle)).toEqual([["1", "a,c"], ["2", "b"]]);
    expect(idle[0].looks.every(({ place, dimSelections }) => place === null && dimSelections.t === 4)).toBe(true);
  });

  it("puts the selected layer's first", () => {
    expect(shape(sections({ selectedLayerId: "b" }))[0]).toEqual(["2", "b"]);
  });

  it("narrows to the layers the live probe reaches, each at its own voxel", () => {
    const live = hit("a", 3);
    const [one, ...others] = sections({ probed: { points: [], live, liveInfo: [live, hit("c", 6)] } });
    expect(others).toEqual([]);
    expect(one.looks.map(({ layer: { id }, coords }) => [id, coords?.x, coords?.t])).toEqual([
      ["a", 3, 4],
      ["c", 6, 4],
    ]);
  });

  it("reads a pinned point on every layer it was read on, frozen, and once while the probe rests on it", () => {
    const probe = hit("a", 3);
    const point = {
      id: "p1",
      index: 1,
      probe,
      coords: { t: 1, x: 3, y: 2 },
      readings: [
        { probe, lookup: null, coords: { t: 1, x: 3, y: 2 } },
        { probe: hit("b", 5), lookup: null, coords: { t: 1, x: 5, y: 2 } },
      ],
    } as unknown as ProbePoint;
    const pinned = sections({ probed: { points: [point], live: probe, liveInfo: [probe] } });
    expect(pinned.flatMap(({ looks }) => looks.map((look) => [look.layer.id, look.place?.name, look.coords?.t]))).toEqual([
      ["a", "1", 1],
      ["b", "1", 1],
    ]);
  });

  it("says what is on screen while a mesh is picked", () => {
    const live = { ...hit("mesh", 0), strategy: "mesh" } as ProbeResult;
    expect(shape(sections({ probed: { points: [], live, liveInfo: [] } }))).toEqual(shape(sections()));
  });
});

describe("createRecordedLayersSelector", () => {
  it("holds its answer through a contrast edit, not through a channel turned off", () => {
    const select = createRecordedLayersSelector();
    const first = select({ layers });
    expect(select({ layers: layers.map((one) => ({ ...one, opacity: 0.5 }) as LayerState) })).toBe(first);
    const off = { ...layers[0], channels: [{ intensityIndex: 0, visible: false }] } as unknown as LayerState;
    expect(select({ layers: [off, ...layers.slice(1)] })).not.toBe(first);
  });
});

describe("seenByAll", () => {
  it("joins what the layers of a dataset show", () => {
    expect(
      seenByAll([
        { c: { only: [1] }, x: { from: 0, to: 5 }, z: { only: [3] } },
        { c: { only: [0] }, x: { from: 4, to: 9 } },
      ]),
    ).toEqual({ c: { only: [0, 1] }, x: { from: 0, to: 9 } });
  });
});
