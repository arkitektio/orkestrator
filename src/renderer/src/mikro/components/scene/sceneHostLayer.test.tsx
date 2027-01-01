// @vitest-environment jsdom
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createStore } from "zustand/vanilla";

import type { StagedLayer } from "./platform/float/stagedLayerStore";

const staging = vi.hoisted(() => ({ stage: null as unknown as (owner: string, source: { lens: string }) => Promise<unknown> }));
vi.mock("./features/staging/useStaging", () => ({
  useStaging: () => ({ stage: staging.stage }),
}));

import { createMeshSlice } from "./features/meshes/store/meshSlice";
import { createStagedLayersStore, StagedLayersStoreContext } from "./platform/float/stagedLayerStore";
import { createSceneInput, SceneInputContext } from "./platform/input/sceneInput";
import { createModeStore, ModeStoreContext } from "./platform/stores/modeStore";
import { SceneStoreContext, type SceneState } from "./platform/stores/sceneStore";
import { createViewerStore, ViewerStoreContext, type ProbedCoordinate } from "./platform/stores/viewerStore";
import { useLayerObjects, useLensLayer, type LensLayer } from "./sceneHostLayer";

afterEach(cleanup);

const scope = (layers: unknown[] = []) => {
  const sceneStore = createStore(() => ({ layers, sceneLayers: layers }) as unknown as SceneState);
  const viewerStore = createViewerStore(new Map(), [createMeshSlice]);
  const modeStore = createModeStore();
  const stagedStore = createStagedLayersStore();
  const input = createSceneInput();
  const Scope = ({ children }: { children: React.ReactNode }) => (
    <SceneStoreContext.Provider value={sceneStore}>
      <ViewerStoreContext.Provider value={viewerStore}>
        <ModeStoreContext.Provider value={modeStore}>
          <StagedLayersStoreContext.Provider value={stagedStore}>
            <SceneInputContext.Provider value={input}>{children}</SceneInputContext.Provider>
          </StagedLayersStoreContext.Provider>
        </ModeStoreContext.Provider>
      </ViewerStoreContext.Provider>
    </SceneStoreContext.Provider>
  );
  return { Scope, sceneStore, viewerStore, modeStore, stagedStore, ledger: input.press };
};

const settle = () => act(async () => void (await new Promise((resolve) => setTimeout(resolve, 0))));

describe("useLensLayer", () => {
  it("keeps the old layer until the new one is drawn, and leaves none behind, however late", async () => {
    const { Scope, stagedStore } = scope();
    const held = () => stagedStore.getState().entries.map((entry) => entry.source);
    const arrive: Record<string, () => void> = {};
    staging.stage = vi.fn(
      (owner, { lens }) =>
        new Promise((resolve) => {
          arrive[lens] = () => {
            stagedStore.getState().stage({ key: `staged:${lens}`, owner, source: lens } as StagedLayer);
            resolve({ status: "staged", key: `staged:${lens}` });
          };
        }),
    );
    let seen: LensLayer | null = null;
    const Probe = ({ lens }: { lens: string }) => {
      seen = useLensLayer({ kind: "array", lens });
      return null;
    };
    const view = render(<Scope><Probe lens="1" /></Scope>);
    await settle();
    act(() => arrive["1"]());
    await settle();
    expect(seen).toEqual({ status: "drawn", layerId: "staged:1" });

    view.rerender(<Scope><Probe lens="2" /></Scope>);
    await settle();
    expect(held()).toEqual(["1"]);
    act(() => arrive["2"]());
    await settle();
    expect(held()).toEqual(["2"]);

    view.rerender(<Scope><Probe lens="3" /></Scope>);
    await settle();
    view.unmount();
    act(() => arrive["3"]());
    await settle();
    expect(held()).toEqual([]);
  });
});

describe("useLayerObjects", () => {
  const click = (id: number) =>
    ({
      layerId: "mask",
      voxelIndex: [id, 0, 0],
      origin: "click",
      purpose: "readout",
      values: [{ channel: 0, value: id }],
      provenance: { source: "resident", level: 0 },
      sliceSignature: "s",
    }) as unknown as ProbedCoordinate;

  it("links a mask both ways: a click writes the id, its second clears it, turning the view does neither", () => {
    const { Scope, viewerStore, modeStore, ledger } = scope([{ id: "image" }, { id: "mask", labelRender: {} }]);
    const written: (number | null)[] = [];
    const Probe = ({ value }: { value: number | null }) => {
      useLayerObjects("mask", { value, onChange: (id) => written.push(id) });
      return null;
    };
    const view = render(<Scope><Probe value={null} /></Scope>);
    const hold = (value: number | null) => view.rerender(<Scope><Probe value={value} /></Scope>);
    let at = 0;
    const press = (id: number, releasedAt = 0) => {
      ledger.down({ pointerId: 1, x: 0, y: 0, button: 0, at: (at += 1000), shift: false }, () => "tool");
      act(() => viewerStore.getState().setProbedCoordinate(click(id)));
      ledger.up({ pointerId: 1, x: releasedAt, y: 0 });
      ledger.settle();
    };
    // Else the image below it answers the click, or nothing does.
    expect(viewerStore.getState().probeLayerId).toBe("mask");
    expect(modeStore.getState().interactionMode).toBe("PROBE");

    press(4, 80);
    expect(written).toEqual([]);
    press(7);
    hold(7);
    expect(viewerStore.getState().labelSelection).toEqual({ layerId: "mask", objectId: 7 });
    press(7);
    expect(written).toEqual([7, null]);

    hold(9);
    expect(viewerStore.getState().labelSelection?.objectId).toBe(9);
    view.unmount();
    expect(viewerStore.getState().labelSelection).toBeNull();
    expect(viewerStore.getState().probeLayerId).toBeNull();
  });

  it("links a surface both ways, by object id and not by its ordinal", async () => {
    const { Scope, viewerStore } = scope([{ id: "mesh", __typename: "MeshLayer" }]);
    const manager = { listObjects: async () => [{ objectId: 40, ordinal: 2, vertexCount: 3, indexCount: 3 }] };
    viewerStore.setState({ meshSystems: { mesh: manager } } as never);
    const written: (number | null)[] = [];
    const Probe = ({ value }: { value: number | null }) => {
      useLayerObjects("mesh", { value, onChange: (id) => written.push(id) });
      return null;
    };
    const view = render(<Scope><Probe value={40} /></Scope>);
    await settle();
    expect(viewerStore.getState().meshSelection).toMatchObject({ ordinal: 2, objectId: 40 });
    view.rerender(<Scope><Probe value={null} /></Scope>);
    expect(viewerStore.getState().meshSelection).toBeNull();
    expect(written).toEqual([]);

    const picked = { layerId: "mesh", ordinal: 5, objectId: null, stats: null, isolate: false };
    act(() => viewerStore.getState().setMeshSelection(picked));
    expect(written).toEqual([]);
    act(() => viewerStore.getState().setMeshSelection({ ...picked, objectId: 41 }));
    expect(written).toEqual([41]);
  });
});
