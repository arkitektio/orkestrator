// @vitest-environment jsdom
// The store transitively imports app modules that read `window` at import time.
import { describe, expect, it } from "vitest";
import { createSceneStore } from "./sceneStore";
import { TIME_DIM, type DimExtent } from "../model/dimExtents";
import type { SceneFragment } from "@/mikro/api/graphql";

/** The least a scene can be and still build a store: no layers, no world. */
const emptyScene = () =>
  ({
    id: "1",
    preferredView: "TWO_D",
    layers: [],
    worldCoordinateSystem: null,
  }) as unknown as SceneFragment;

const store = () => createSceneStore({ scene: emptyScene() });

const extents = (maxIndex: number): DimExtent[] => [
  { dim: TIME_DIM, maxIndex, defaultIndex: maxIndex },
];

describe("setLayerDimExtents", () => {
  it("stores what a layer published", () => {
    const api = store();
    api.getState().setLayerDimExtents("a", extents(9));
    expect(api.getState().layerDimExtents).toEqual({ a: extents(9) });
  });

  /**
   * The guard `TrackLayerCard` and `DimSliderPanel` depend on. Publishers run
   * this from an effect on every geometry reload and rebuild the array each
   * time; without a STRUCTURAL compare the record would get a fresh identity per
   * reload and re-render every card for a sibling's load (P17).
   */
  it("keeps the same array reference when the published value is unchanged", () => {
    const api = store();
    api.getState().setLayerDimExtents("a", extents(9));
    const first = api.getState().layerDimExtents;
    api.getState().setLayerDimExtents("a", extents(9));
    expect(api.getState().layerDimExtents).toBe(first);
    expect(api.getState().layerDimExtents.a).toBe(first.a);
  });

  it("republishes when the value actually moved", () => {
    const api = store();
    api.getState().setLayerDimExtents("a", extents(9));
    const first = api.getState().layerDimExtents;
    api.getState().setLayerDimExtents("a", extents(10));
    expect(api.getState().layerDimExtents).not.toBe(first);
    expect(api.getState().layerDimExtents.a?.[0].maxIndex).toBe(10);
  });

  it("clears on null — a hidden or unmounted layer keeps no slider alive", () => {
    const api = store();
    api.getState().setLayerDimExtents("a", extents(9));
    api.getState().setLayerDimExtents("a", null);
    expect(api.getState().layerDimExtents).toEqual({});
  });

  it("treats an empty list as a clear, not as an entry offering nothing", () => {
    const api = store();
    api.getState().setLayerDimExtents("a", extents(9));
    api.getState().setLayerDimExtents("a", []);
    expect(api.getState().layerDimExtents).toEqual({});
  });

  it("clearing an absent layer is a no-op, not a republish", () => {
    const api = store();
    const before = api.getState().layerDimExtents;
    api.getState().setLayerDimExtents("nonesuch", null);
    expect(api.getState().layerDimExtents).toBe(before);
  });

  it("keeps layers independent: one publisher does not disturb another", () => {
    const api = store();
    api.getState().setLayerDimExtents("a", extents(9));
    api.getState().setLayerDimExtents("b", extents(4));
    api.getState().setLayerDimExtents("a", null);
    expect(api.getState().layerDimExtents).toEqual({ b: extents(4) });
  });
});

/**
 * The placement preview (COORDINATE_SYSTEMS.md §1 R1a), exercised through the
 * store so the interplay with `syncSceneLayers` is covered: a preview must
 * survive an unrelated re-emission and must drop the moment the server
 * re-places the layer — which is exactly when a saved registration lands.
 */
describe("setPlacementPreview", () => {
  const SHIFT_X = [
    [1, 0, 0, 10],
    [0, 1, 0, 0],
    [0, 0, 1, 0],
    [0, 0, 0, 1],
  ];

  const pointLayer = (version: number, tx: number) => ({
    __typename: "PointLayer",
    id: "p",
    name: "spots",
    visible: true,
    pathToWorld: [{ inverted: false, transformation: { id: "e1", version } }],
    asAffine: {
      inputAxes: ["y", "x"],
      outputAxes: ["y", "x"],
      total: true,
      matrix: [
        [1, 0, 0],
        [0, 1, tx],
      ],
    },
  });

  const sceneWith = (layer: unknown) =>
    createSceneStore({
      scene: {
        id: "1",
        preferredView: "TWO_D",
        layers: [layer],
        worldCoordinateSystem: {
          id: "w",
          name: "world",
          axes: [
            { name: "y", type: "SPACE", order: 0 },
            { name: "x", type: "SPACE", order: 1 },
          ],
        },
      } as unknown as SceneFragment,
    });

  const tx = (api: ReturnType<typeof sceneWith>) =>
    (api.getState().sceneLayers[0] as unknown as { asAffine: { matrix: number[][] } }).asAffine.matrix[1][2];

  it("moves the layer, remembers the server base, and restores on clear", () => {
    const api = sceneWith(pointLayer(1, 5));
    expect(api.getState().setPlacementPreview(["p"], SHIFT_X).failures).toEqual([]);
    expect(tx(api)).toBe(15);
    expect(Object.keys(api.getState().placementPreviewBases)).toEqual(["p"]);

    api.getState().setPlacementPreview([], null);
    expect(tx(api)).toBe(5);
    expect(api.getState().placementPreviewBases).toEqual({});
  });

  it("survives a re-emission that did not re-place the layer", () => {
    const api = sceneWith(pointLayer(1, 5));
    api.getState().setPlacementPreview(["p"], SHIFT_X);
    api.getState().syncSceneLayers([pointLayer(1, 5)] as never);
    expect(tx(api)).toBe(15);
    expect(Object.keys(api.getState().placementPreviewBases)).toEqual(["p"]);
  });

  it("drops with its base when the saved registration arrives (version bump)", () => {
    const api = sceneWith(pointLayer(1, 5));
    api.getState().setPlacementPreview(["p"], SHIFT_X);
    // The server folded the delta into the edge: new version, new placement.
    api.getState().syncSceneLayers([pointLayer(2, 15)] as never);
    expect(tx(api)).toBe(15);
    expect(api.getState().placementPreviewBases).toEqual({});
    // A late clear must not resurrect the pre-save placement.
    api.getState().setPlacementPreview([], null);
    expect(tx(api)).toBe(15);
  });

  it("does not publish when there is nothing to change", () => {
    const api = sceneWith(pointLayer(1, 5));
    const before = api.getState().sceneLayers;
    api.getState().setPlacementPreview([], null);
    expect(api.getState().sceneLayers).toBe(before);
  });
  describe("display remap (R · D · asAffine)", () => {
    const xScale = (api: ReturnType<typeof sceneWith>) =>
      (api.getState().sceneLayers[0] as unknown as { asAffine: { matrix: number[][] } }).asAffine.matrix[1][1];
    // World x drawn 2×, about x = 0.
    const DOUBLE_X = { slot: 0 as const, factor: 2, pivot: 0 };

    it("stretches every layer along the axis, and clearing restores the server placement", () => {
      const api = sceneWith(pointLayer(1, 5));
      api.getState().setDisplayRemap(DOUBLE_X);
      expect(tx(api)).toBe(10);
      expect(xScale(api)).toBe(2);
      api.getState().setDisplayRemap(null);
      expect(tx(api)).toBe(5);
      expect(xScale(api)).toBe(1);
      expect(api.getState().placementPreviewBases).toEqual({});
    });

    it("composes on top of a registration preview, and outlives its clear", () => {
      const api = sceneWith(pointLayer(1, 5));
      api.getState().setDisplayRemap(DOUBLE_X);
      expect(api.getState().setPlacementPreview(["p"], SHIFT_X).failures).toEqual([]);
      expect(tx(api)).toBe(30); // 2 · (5 + 10)
      api.getState().setPlacementPreview([], null);
      expect(tx(api)).toBe(10);
    });

    it("re-applies to a re-placed layer, without re-applying the saved registration", () => {
      const api = sceneWith(pointLayer(1, 5));
      api.getState().setDisplayRemap(DOUBLE_X);
      api.getState().setPlacementPreview(["p"], SHIFT_X);
      api.getState().syncSceneLayers([pointLayer(2, 15)] as never);
      expect(tx(api)).toBe(30); // 2 · 15, not 2 · (15 + 10)
      expect(api.getState().placementPreviewRequest).toBeNull();
      api.getState().setDisplayRemap(null);
      expect(tx(api)).toBe(15);
    });

    it("is a no-op at 1×", () => {
      const api = sceneWith(pointLayer(1, 5));
      const before = api.getState().sceneLayers;
      api.getState().setDisplayRemap({ ...DOUBLE_X, factor: 1 });
      expect(api.getState().sceneLayers).toBe(before);
    });
  });
});

describe("a slide placed per region", () => {
  const plane = (z: number) => ({
    matrix: [[0, 0, z], [1, 0, 0], [0, 1, 0]],
    inputAxes: ["y", "x"],
    outputAxes: ["z", "y", "x"],
    total: true,
  });
  const slide = {
    __typename: "ImageLayer",
    id: "slide",
    kind: "IMAGE",
    name: "Slide",
    opacity: 1,
    visible: true,
    order: 0,
    pathToWorld: null,
    asAffine: null,
    regionPlacements: [
      { region: { annotation: "11" }, asAffine: plane(120), boxMin: [0, 0], boxMax: [30, 30], boxSystem: "grid" },
      { region: { annotation: "12" }, asAffine: plane(200), boxMin: [34, 34], boxMax: [60, 60], boxSystem: "grid" },
    ],
    lens: {
      __typename: "ArrayLens",
      id: "lens",
      shape: [64, 64],
      axisNames: ["y", "x"],
      slices: [],
      coordinateSystem: { id: "grid", name: "grid", axes: [{ name: "y", type: "SPACE" }, { name: "x", type: "SPACE" }] },
      dataset: {
        id: "d",
        name: "Slide",
        axisNames: ["y", "x"],
        shape: [64, 64],
        multiscale: false,
        intrinsicSystem: { id: "grid", name: "grid" },
        dataArrays: [{ id: "a0", level: 0, shape: [64, 64], store: { id: "s0", key: "k", dtype: "uint8", shape: [64, 64], chunks: [64, 64] } }],
      },
    },
  };
  const scene = () =>
    ({
      id: "1",
      preferredView: "THREE_D",
      layers: [slide],
      worldCoordinateSystem: {
        id: "w",
        axes: ["z", "y", "x"].map((name, order) => ({ name, order, type: "SPACE", unit: "micrometer" })),
      },
    }) as unknown as SceneFragment;

  it("is drawn as one copy per region that follows the slide's settings", () => {
    const api = createSceneStore({ scene: scene() });
    const { regionLayers, layers } = api.getState();
    expect(regionLayers.map((layer) => layer.id)).toEqual(["slide#region:a11", "slide#region:a12"]);
    const copy = layers.find((layer) => layer.id === "slide#region:a12")!;
    expect(copy.affineMatrix).not.toBeNull();

    const own = layers.find((layer) => layer.id === "slide")!;
    api.getState().updateLayer({ ...own, opacity: 0.25 });
    const after = api.getState().layers.filter((layer) => layer.id.startsWith("slide#"));
    expect(after.map((layer) => layer.opacity)).toEqual([0.25, 0.25]);
    expect(after[1].affineMatrix).toEqual(copy.affineMatrix);
  });
});
