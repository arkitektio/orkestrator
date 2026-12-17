import type { ViewPreset } from "@/core/data/scene/camera/viewPresets";
import { createScopedStoreHooks } from "@/core/util/createScopedStore";
import { createStore } from "zustand/vanilla";

/** What is being done to the selected thing: put elsewhere, turned, or resized. */
export type Tool = "move" | "turn" | "resize";

/** Where the camera is asked to go: all of the room (from a side, or as it looks now), or one agent. */
export type CameraRequest = { kind: "frame"; view?: ViewPreset } | { kind: "center"; agent: string };

/** An open menu, at a point of the stage (px): a thing's, or the floor's (`agent` null). */
export type StageMenuAt = { x: number; y: number; agent: string | null };

export interface StageState {
  /** The selected agent: an agent stands in a room once. */
  selected: string | null;
  tool: Tool;
  menu: StageMenuAt | null;
  camera: CameraRequest | null;
  showSlots: boolean;
  showGrid: boolean;
  /** The shortcuts sheet is open. */
  shortcuts: boolean;
  /** Taken out while selected: no move of theirs is recorded when the selection ends. Read, never subscribed to. */
  readonly takenOut: Set<string>;
  /** At the depth the view turns about; what the scale bar reads. */
  worldUnitsPerPixel: number;
  /** Select an agent, ready to move; null selects nothing. */
  select: (agent: string | null) => void;
  setTool: (tool: Tool) => void;
  openMenu: (menu: StageMenuAt) => void;
  closeMenu: () => void;
  frame: (view?: ViewPreset) => void;
  center: (agent: string) => void;
  /** Select an agent and bring it to the middle of the view, as soon as it stands in the room. */
  goTo: (agent: string) => void;
  cameraDone: () => void;
  toggleSlots: () => void;
  toggleGrid: () => void;
  setShortcuts: (open: boolean) => void;
  setWorldUnitsPerPixel: (value: number) => void;
}

/** Where "Show slots" is kept between visits. */
const SHOW_SLOTS_KEY = "rekuest.stage.showSlots";

/** One room's stage, shared by its canvas, the bars over it and the sidebar. */
export const createStageStore = () =>
  createStore<StageState>()((set, get) => ({
    selected: null,
    tool: "move",
    menu: null,
    camera: null,
    showSlots: localStorage.getItem(SHOW_SLOTS_KEY) === "1",
    showGrid: true,
    shortcuts: false,
    takenOut: new Set(),
    worldUnitsPerPixel: 0,
    select: (agent) => {
      if (get().selected !== agent) set({ selected: agent, tool: "move" });
    },
    setTool: (tool) => set({ tool }),
    openMenu: (menu) => {
      if (menu.agent) get().select(menu.agent);
      set({ menu });
    },
    closeMenu: () => set({ menu: null }),
    frame: (view) => set({ camera: { kind: "frame", view } }),
    center: (agent) => set({ camera: { kind: "center", agent } }),
    goTo: (agent) => {
      get().select(agent);
      get().center(agent);
    },
    cameraDone: () => set({ camera: null }),
    toggleSlots: () => {
      const showSlots = !get().showSlots;
      localStorage.setItem(SHOW_SLOTS_KEY, showSlots ? "1" : "0");
      set({ showSlots });
    },
    toggleGrid: () => set({ showGrid: !get().showGrid }),
    setShortcuts: (shortcuts) => set({ shortcuts }),
    setWorldUnitsPerPixel: (worldUnitsPerPixel) => set({ worldUnitsPerPixel }),
  }));

const {
  StoreContext: StageStoreContext,
  useScopedStore: useStageStore,
  useStoreApi: useStageStoreApi,
} = createScopedStoreHooks<StageState>("StageStore");

export { StageStoreContext, useStageStore, useStageStoreApi };
