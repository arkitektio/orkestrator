// @vitest-environment jsdom
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createStore } from "zustand/vanilla";

import { createRoiDrawingStore, RoiDrawingStoreContext } from "./features/annotations/roiDrawingStore";
import { createSceneEvents, SceneEventsContext } from "./platform/events/sceneEvents";
import { createSceneInput, SceneInputContext } from "./platform/input/sceneInput";
import { createModeStore, ModeStoreContext } from "./platform/stores/modeStore";
import { SceneStoreContext, type SceneState } from "./platform/stores/sceneStore";
import { useDrawingTool } from "./sceneHostControls";
import { useLayerObjects } from "./sceneHostLayer";
import { createMeshSlice } from "./features/meshes/store/meshSlice";
import { createViewerStore, ViewerStoreContext } from "./platform/stores/viewerStore";

afterEach(cleanup);

const scope = () => {
  const modes = createModeStore();
  const shapes = createRoiDrawingStore();
  const events = createSceneEvents();
  const input = createSceneInput();
  const layers = [{ id: "mask", labelRender: {} }];
  const scene = createStore(() => ({ layers, sceneLayers: layers }) as unknown as SceneState);
  const viewer = createViewerStore(new Map(), [createMeshSlice]);
  modes.getState().setDisplayMode("2D");
  const Scope = ({ children }: { children: React.ReactNode }) => (
    <SceneStoreContext.Provider value={scene}>
      <ViewerStoreContext.Provider value={viewer}>
        <ModeStoreContext.Provider value={modes}>
          <RoiDrawingStoreContext.Provider value={shapes}>
            <SceneEventsContext.Provider value={events}>
              <SceneInputContext.Provider value={input}>{children}</SceneInputContext.Provider>
            </SceneEventsContext.Provider>
          </RoiDrawingStoreContext.Provider>
        </ModeStoreContext.Provider>
      </ViewerStoreContext.Provider>
    </SceneStoreContext.Provider>
  );
  return { Scope, modes, shapes, events };
};

describe("useDrawingTool", () => {
  it("hears of its own shapes alone, one saved after it was put away included", () => {
    const { Scope, shapes, events } = scope();
    const drawn = vi.fn();
    const Tool = ({ active }: { active: boolean }) => {
      useDrawingTool("PATH", active, (payload) => drawn(payload.annotation.object));
      return null;
    };
    const holder = () => shapes.getState().toolHeldFor ?? undefined;
    const saved = (annotation: string, kind: string, heldFor?: string) => act(() => events.publishDrawn({ annotation, kind, heldFor }));

    const view = render(<Scope><Tool active /></Scope>);
    const first = holder();
    expect(first).toBeDefined();
    // A line traced through the data is saved as a path: the kind says nothing of the tool.
    saved("0", "LINE", first);
    view.rerender(<Scope><Tool active={false} /></Scope>);
    saved("1", "PATH", first);
    act(() => shapes.getState().setActiveTool("PATH"));
    saved("2", "PATH", holder());
    view.rerender(<Scope><Tool active /></Scope>);
    act(() => shapes.getState().setActiveTool("RECTANGLE"));
    saved("3", "RECTANGLE", holder());
    expect(drawn.mock.calls).toEqual([["0"], ["1"]]);
  });

  it("waits for a view that can draw it, and hands over to the objects linked meanwhile", () => {
    const { Scope, modes, shapes } = scope();
    const Blok = ({ active, linked }: { active: boolean; linked: boolean }) => {
      useDrawingTool("SPHERE", active);
      useLayerObjects(linked ? "mask" : null, { value: null, onChange: () => undefined });
      return null;
    };
    const mode = () => modes.getState().interactionMode;
    const view = render(<Scope><Blok active linked={false} /></Scope>);
    expect(mode()).toBe("NAVIGATE");
    act(() => modes.getState().setDisplayMode("3D"));
    expect([mode(), shapes.getState().activeTool]).toEqual(["ANNOTATE", "SPHERE"]);
    view.rerender(<Scope><Blok active linked /></Scope>);
    expect(mode()).toBe("ANNOTATE");
    view.rerender(<Scope><Blok active={false} linked /></Scope>);
    expect([mode(), shapes.getState().activeTool]).toEqual(["PROBE", "RECTANGLE"]);
  });
});
