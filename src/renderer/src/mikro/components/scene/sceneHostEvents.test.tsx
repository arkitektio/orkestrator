// @vitest-environment jsdom
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { createStore } from "zustand/vanilla";

import { createRoiSelectionStore, RoiSelectionStoreContext, type SelectedRoi } from "./features/annotations/roiSelectionStore";
import { createSceneEvents, SceneEventsContext } from "./platform/events/sceneEvents";
import { createSceneInput, SceneInputContext } from "./platform/input/sceneInput";
import { createModeStore, ModeStoreContext } from "./platform/stores/modeStore";
import { SceneStoreContext, type SceneState } from "./platform/stores/sceneStore";
import { createViewerStore, ViewerStoreContext, type ProbedCoordinate } from "./platform/stores/viewerStore";
import { useSceneEvents, useScenePick } from "./sceneHost";

afterEach(cleanup);

const scope = () => {
  const viewerStore = createViewerStore(new Map());
  const modeStore = createModeStore();
  modeStore.getState().setInteractionMode("PROBE");
  const input = createSceneInput();
  const events = createSceneEvents();
  const selection = createRoiSelectionStore();
  const sceneStore = createStore(() => ({ layers: [], sceneLayers: [] }) as unknown as SceneState);
  const mount = (Host: () => null) =>
    render(
      <SceneStoreContext.Provider value={sceneStore}>
        <ViewerStoreContext.Provider value={viewerStore}>
          <ModeStoreContext.Provider value={modeStore}>
            <RoiSelectionStoreContext.Provider value={selection}>
              <SceneEventsContext.Provider value={events}>
                <SceneInputContext.Provider value={input}>
                  <Host />
                </SceneInputContext.Provider>
              </SceneEventsContext.Provider>
            </RoiSelectionStoreContext.Provider>
          </ModeStoreContext.Provider>
        </ViewerStoreContext.Provider>
      </SceneStoreContext.Provider>,
    );
  return { mount, viewerStore, input, events, selection };
};

it("picks once per left click: no drag, no right click, no second telling once a mesh is named", () => {
  const { mount, viewerStore, input } = scope();
  const events: number[] = [];
  const landmarks: number[] = [];
  mount(() => {
    useSceneEvents({ onPick: ({ voxel }) => events.push(voxel[0]) });
    useScenePick({ enabled: true, layerId: "l1", onPick: ({ world }) => landmarks.push(world[0]) });
    return null;
  });
  const read = (x: number, value: number | null) =>
    act(() =>
      viewerStore.getState().setProbedCoordinate({
        layerId: "l1",
        voxelIndex: [x, 0, 0],
        worldPos: [x, 0, 0],
        origin: "click",
        purpose: "readout",
        values: [{ channel: 0, value }],
        provenance: { source: "exact", level: 0 },
        sliceSignature: "s",
      } as unknown as ProbedCoordinate),
    );
  let at = 0;
  const down = (button = 0) => input.press.down({ pointerId: 1, x: 0, y: 0, button, at: (at += 1000), shift: false }, () => "tool");
  const up = (x = 0) => {
    input.press.up({ pointerId: 1, x, y: 0 });
    input.press.settle();
  };
  // An image reads as the button goes down.
  down(); read(1, 5); up(80);
  down(2); read(2, 5); up();
  expect(events).toEqual([]);
  down(); read(3, 5); up();
  // A mesh is read on the click, and again when its object has a name.
  down(); up(); read(4, null); read(4, 40);
  expect(events).toEqual([3, 4]);
  expect(landmarks).toEqual([3, 4]);
});

it("does not report a draw's own selection, and still reports the shape picked by hand later", () => {
  const { mount, events, selection } = scope();
  const told: unknown[] = [];
  mount(() => {
    useSceneEvents({
      onAnnotation: (payload, { selected }) => told.push([payload.annotation.object, selected]),
      onSelect: (payload) => told.push(payload.annotation?.object ?? null),
    });
    return null;
  });
  const select = (id: string) => act(() => selection.getState().selectOnlyRoi({ id, layerId: "a" } as SelectedRoi));
  act(() => events.publishDrawn({ annotation: "2", kind: "PATH", selected: true }));
  select("2");
  // Drawn first, saved last: it takes no selection, so none is excused either.
  act(() => events.publishDrawn({ annotation: "1", kind: "PATH", selected: false }));
  select("1");
  expect(told).toEqual([["2", true], ["1", false], "1"]);
});
