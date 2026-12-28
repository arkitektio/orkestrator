// @vitest-environment jsdom
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useStore } from "zustand";
import { createStore, type StoreApi } from "zustand/vanilla";

import type { LayerState } from "../../../platform/model/layerModel";
import { buildSliceSignature } from "../../../platform/model/sliceSignature";
import type { SceneState } from "../../../platform/stores/sceneStore";
import { createViewerStore, ViewerStoreContext, type ViewerState } from "../../../platform/stores/viewerStore";
import { makeTestPool } from "../gpu/__testing__/wgslHarness";
import type { VolumeMaterialNodes } from "../gpu/brickNodeMaterials";
import type { LayerNodePlan } from "../octree/nodePlanning";
import { startMergeGroupTracking } from "../residency/mergeGroupTracker";
import { createBrickSlice, mergePrimariesKey, useBrickStore, type BrickSlice } from "../store/brickSlice";

/**
 * Toggling a channel in 3D, on the real layer component: the merged material
 * is built ONCE, and hiding any channel (the one carrying the pass included)
 * and showing it again only flips a uniform.
 */

const sceneRef = vi.hoisted(() => ({ store: null as unknown }));
// ONE object: a fresh `gl` per render would restart the compile for ever.
const three = vi.hoisted(() => ({ invalidate: () => {}, gl: {}, camera: {}, scene: {} }));
const built = vi.hoisted(() => ({ nodes: [] as unknown[] }));
vi.mock("@react-three/fiber", () => ({
  useThree: (selector: (s: unknown) => unknown) =>
    selector(three),
}));
vi.mock("../gpu/brickNodeMaterials", async (importOriginal) => {
  const real = await importOriginal<typeof import("../gpu/brickNodeMaterials")>();
  return {
    ...real,
    createVolumeNodeMaterial: (...args: Parameters<typeof real.createVolumeNodeMaterial>) => {
      const bundle = real.createVolumeNodeMaterial(...args);
      built.nodes.push(bundle.nodes);
      return bundle;
    },
  };
});
vi.mock("../../../platform/stores/sceneStore", () => ({
  useSceneStore: (selector: (s: unknown) => unknown) =>
    useStore(sceneRef.store as StoreApi<unknown>, selector),
  useSceneStoreApi: () => sceneRef.store,
}));
vi.mock("./useVolumeRayUniforms", () => ({
  useStepScaleUniform: () => {},
  useVolumePassRegistration: () => {},
  useVolumeRayUniforms: () => {},
}));
vi.mock("./useDepthCodeUniforms", () => ({ useDepthCodeUniforms: () => {} }));
vi.mock("./useCropClipUniforms", () => ({ useCropClipUniforms: () => {} }));
vi.mock("../../annotations/useCreateSceneAnnotation", () => ({
  useCreateSceneAnnotation: () => ({ createPointAnnotation: () => {} }),
}));
const mode = {
  interactionMode: "PROBE", designTool: null, isoThreshold: 0.5, lightRig: {}, probeFollowsCursor: true,
};
vi.mock("../../../platform/stores/modeStore", () => ({
  DESIGN_TOOL_GESTURES: {},
  useModeStore: (selector: (s: unknown) => unknown) => selector(mode),
}));
vi.mock("../../../platform/input/sceneInput", () => ({
  usePressLedger: () => ({ onDown: () => () => {}, onEnd: () => () => {}, owner: () => null }),
}));
vi.mock("../../annotations/roiDrawingStore", () => ({
  isDrawingTool: () => false,
  isProbeDerivedTool: () => false,
  useRoiDrawingStore: () => null,
  useRoiDrawingStoreApi: () => ({ getState: () => ({}) }),
}));
vi.mock("../../annotations/enhancers/brushSkeletonStore", () => ({
  useBrushSkeletonStoreApi: () => ({ getState: () => ({}) }),
}));

const { BrickVolumeLayer } = await import("./BrickVolumeLayer");

const channel = (index: number): LayerState =>
  ({
    __typename: "IntensityLayer",
    id: `c${index}`,
    visible: true,
    renderKind: "intensity",
    affineMatrix: null,
    xAxis: "x", yAxis: "y", zAxis: "z", intensityAxis: "c",
    fixedLOD: null,
    phasors: [],
    ...(() => {
      const sources = [{
        type: "channel", intensityIndex: index, visible: true,
        transfer: { colormap: "VIRIDIS", color: null, climMin: 0, climMax: 255, gamma: 1, opacity: 1, invert: false },
      }];
      return { sources, channels: sources };
    })(),
    lens: { slices: [], axisNames: ["c", "z", "y", "x"], shape: [3, 128, 256, 256], activeAnchors: [], dataset: { axisNames: ["c", "z", "y", "x"], dataArrays: [] } },
  }) as unknown as LayerState;

beforeEach(() => {
  built.nodes.length = 0;
  vi.spyOn(console, "error").mockImplementation(() => {}); // `<group>` in a DOM
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const setup = () => {
  const sceneStore = createStore(() => ({ layers: [channel(0), channel(1), channel(2)] })) as unknown as StoreApi<SceneState>;
  sceneRef.store = sceneStore;
  const viewerStore = createViewerStore(new Map(), [createBrickSlice]) as unknown as StoreApi<ViewerState & BrickSlice>;
  const pool = Object.assign(makeTestPool(3, "uint8"), { mode: "3D", minValue: 0, maxValue: 255, structureSignature: "s" });
  startMergeGroupTracking({ viewerStore, sceneStore });

  /** Replan, then reconcile: a hidden layer loses its plan and its pool. */
  const settle = () => {
    const shown = sceneStore.getState().layers.filter((l) => l.visible !== false);
    act(() =>
      viewerStore.getState().setNodePlans(
        Object.fromEntries(
          shown.map((l) => [l.id, { mode: "3D", targetLevel: 0, nodes: [], sliceSignature: buildSliceSignature(l) } as unknown as LayerNodePlan]),
        ),
      ),
    );
    act(() => {
      const binding = { pool, memberIds: shown.map((l) => l.id) };
      viewerStore.getState().setLayerPools(Object.fromEntries(shown.map((l) => [l.id, binding])));
    });
  };
  const show = (index: number, visible: boolean) =>
    act(() =>
      sceneStore.setState({
        layers: sceneStore.getState().layers.map((l, i) => (i === index ? { ...l, visible } : l)),
      }),
    );
  /** Mounts what `LayerRenderer` mounts: the shown, and a hidden primary. */
  const Dispatch = () => {
    const layers = useStore(sceneStore, (s) => s.layers);
    const primaries = useBrickStore((s) => mergePrimariesKey(s.mergeGroups)).split("|");
    return layers
      .filter((l) => l.visible !== false || primaries.includes(l.id))
      .map((l) => <BrickVolumeLayer key={l.id} layerId={l.id} />);
  };
  const { container } = render(
    <ViewerStoreContext.Provider value={viewerStore as never}>
      <Dispatch />
    </ViewerStoreContext.Provider>,
  );
  settle();
  return { settle, show, drawn: () => container.querySelectorAll("mesh").length };
};

const switches = () => (built.nodes[0] as VolumeMaterialNodes).members.map((m) => m.uShown.value);

it.each([0, 1, 2])("hides and shows channel %i without building a material again", (index) => {
  const t = setup();
  expect(built.nodes).toHaveLength(1);
  expect(switches()).toEqual([1, 1, 1]);

  t.show(index, false);
  const without = [1, 1, 1].map((on, i) => (i === index ? 0 : on));
  expect(switches()).toEqual(without);
  t.settle();
  expect(switches()).toEqual(without);

  t.show(index, true);
  // At once, before the replan: the bricks were there all along.
  expect(switches()).toEqual([1, 1, 1]);
  t.settle();
  expect(switches()).toEqual([1, 1, 1]);
  expect(built.nodes).toHaveLength(1);
});

it("steps a solo through the channels without building a material again", () => {
  const t = setup();
  for (const solo of [0, 1, 2, 0]) {
    act(() => {
      (sceneRef.store as StoreApi<SceneState>).setState((s) => ({
        layers: s.layers.map((l, i) => ({ ...l, visible: i === solo })),
      }));
    });
    t.settle();
    expect(switches()).toEqual([0, 1, 2].map((i) => (i === solo ? 1 : 0)));
    expect(t.drawn()).toBeGreaterThan(0);
  }
  expect(built.nodes).toHaveLength(1);
});
