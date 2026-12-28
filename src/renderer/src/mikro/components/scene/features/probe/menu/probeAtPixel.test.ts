import * as THREE from "three";
import { describe, expect, it, vi } from "vitest";

import { AnnotationKind } from "@/mikro/api/graphql";
import { readInfoLayers, type InfoSampler } from "../../../platform/probe/infoReadings";
import type { ProbeResult } from "../../../platform/probe/probeTypes";
import type { VisibleRoi } from "../../annotations/roiSelectionStore";
import { pointReadout, probeAtPixel, type ProbeAtPixelInput } from "./probeAtPixel";

/** A ray straight down the z axis through (x, y). */
const downAt = (x: number, y: number) => new THREE.Ray(new THREE.Vector3(x, y, 100), new THREE.Vector3(0, 0, -1));

const roi = (id: string, minX: number, maxX: number): VisibleRoi => ({
  id,
  layerId: "layer:ann",
  name: id,
  kind: AnnotationKind.Rectangle,
  systemId: null,
  axisNames: [],
  vectors: [
    [minX, 0, 0],
    [maxX, 10, 0],
  ],
  coordinates: [],
  bounds: { minX, maxX, minY: 0, maxY: 10 },
  zSpan: { min: 0, max: 0 },
  toWorld: new THREE.Matrix4(),
});

const input = (over: Partial<ProbeAtPixelInput> = {}): ProbeAtPixelInput => ({
  ray: downAt(5, 5),
  canvasPoint: { x: 40, y: 50 },
  camera: new THREE.PerspectiveCamera(),
  controls: null,
  displayMode: "2D",
  // No layer is runnable: the layer row is someone else's test.
  layers: [],
  viewer: {
    currentZ: 3,
    cropBox: null,
    cropPhase: "idle",
    dimSelections: {},
    worldSelections: {},
    layerAxisInstants: {},
    dataLayerId: null,
    probeLayerId: null,
    pickLayerId: null,
    worldUnitsPerPixel: 0.1,
    trackables: new Set(),
    rayProbes: new Map(),
  },
  visibleRois: { "layer:ann": new Map([["small", roi("small", 0, 10)], ["big", roi("big", -50, 50)]]) },
  hoveredRoi: null,
  ...over,
});

describe("probeAtPixel", () => {
  it("2D: reads at the point on the slice on screen, owned by no layer", () => {
    const found = probeAtPixel(input());
    expect(found.world).toEqual([5, 5, 3]);
    expect(found.anchor).toEqual({ kind: "world", point: [5, 5, 3] });
    expect(found.hit).toMatchObject({ layerId: "", worldPos: [5, 5, 3], purpose: "readout", strategy: "plane" });
  });

  it("3D: names the nearest visible mask's object, whatever the image volume answers", () => {
    const at = (z: number, value: number) => () =>
      ({ ...pointReadout([5, 5, z], "first-hit"), values: [{ channel: 0, value }] }) as ProbeResult;
    const layer = (id: string, __typename: string, visible = true) => ({ id, __typename, visible }) as never;
    const base = input();
    const found = probeAtPixel({
      ...base,
      displayMode: "3D",
      layers: [layer("image", "ImageLayer"), layer("far", "LabelLayer"), layer("near", "LabelLayer"), layer("off", "LabelLayer", false)],
      viewer: {
        ...base.viewer,
        cropPhase: "drag", // no layer row: these layers carry no lens
        rayProbes: new Map([["image", at(90, 700)], ["far", at(10, 2)], ["near", at(40, 4)], ["off", at(80, 9)]]),
      },
    });
    expect(found.maskObject).toEqual({ layerId: "near", label: 4 });
    expect(probeAtPixel(input()).maskObject).toBeNull();
  });

  it("lists the shapes at the point, the most specific first", () => {
    expect(probeAtPixel(input()).rois.map((r) => r.id)).toEqual(["small", "big"]);
    expect(probeAtPixel(input({ ray: downAt(30, 5) })).rois.map((r) => r.id)).toEqual(["big"]);
  });

  it("always lists the shape under the pointer, first", () => {
    const hovered = roi("small", 0, 10);
    const found = probeAtPixel(input({ ray: downAt(30, 5), hoveredRoi: hovered }));
    expect(found.rois.map((r) => r.id)).toEqual(["small", "big"]);
  });

  it("3D: the probe layer's volume says where the ray stops", () => {
    const volume: ProbeResult = { ...pointReadout([1, 2, 7], "first-hit"), layerId: "layer:vol" };
    const probe = vi.fn(() => volume);
    const other = vi.fn(() => null);
    const found = probeAtPixel(
      input({
        displayMode: "3D",
        // Visible layers name who may answer; the probe pin picks who asks first.
        layers: [{ id: "layer:other" }, { id: "layer:vol" }] as unknown as ProbeAtPixelInput["layers"],
        viewer: {
          ...input().viewer,
          // Mid-crop: no layer cut to run on, so the stand-in layers are not cut.
          cropPhase: "drawing",
          probeLayerId: "layer:vol",
          rayProbes: new Map([
            ["layer:vol", probe],
            ["layer:other", other],
          ]),
        },
      }),
    );
    expect(probe).toHaveBeenCalledTimes(1);
    expect(other).not.toHaveBeenCalled();
    expect(found.world).toEqual([1, 2, 7]);
    // Re-owned by no layer, so every visible layer is read at the point.
    expect(found.hit).toMatchObject({ layerId: "", worldPos: [1, 2, 7], strategy: "first-hit" });
    expect(found.layerRun).toBeNull();
  });

  it("3D with nothing answering and no content: no point, anchored at the pixel", () => {
    const found = probeAtPixel(input({ displayMode: "3D" }));
    expect(found.world).toBeNull();
    expect(found.hit).toBeNull();
    expect(found.rois).toEqual([]);
    // No controls: the pivot plane is through the origin, facing the camera.
    expect(found.anchor.kind).toBe("world");
  });
});

describe("pointReadout", () => {
  it("is read on every layer it reaches, and on none outside", () => {
    const sampler: InfoSampler = {
      getLayerPool: () => ({
        geometry: { levels: [{ spatialShape: [10, 10, 1], dtype: "uint8" }], channelSlabCount: 1 },
        sliceSignature: "s",
      }),
      sampleResidentEx: () => ({ values: [42], level: 0 }),
    };
    const ctx = {
      layers: [{ id: "layer:img", affineMatrix: null }],
      layerIds: ["layer:img"],
      sampler,
      nodePlans: { "layer:img": { mode: "2D" as const, targetLevel: 0, slabZ: 0 } },
    };
    const [reading] = readInfoLayers(pointReadout([3, 4, 0], "plane"), ctx);
    expect(reading).toMatchObject({ layerId: "layer:img", voxelIndex: [3, 4, 0], values: [{ channel: 0, value: 42 }] });
    expect(readInfoLayers(pointReadout([30, 4, 0], "plane"), ctx)).toEqual([]);
  });
});
