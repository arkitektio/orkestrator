import type { ViewPreset } from "@/core/data/scene/camera/viewPresets";
import { createScopedStoreHooks } from "@/core/util/createScopedStore";
import { createStore } from "zustand/vanilla";
import { NO_EDITS, type StagedEdits } from "./stagedEdits";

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
  /** Every robot's reach, not only the selected one's (and all while dragging). */
  showReach: boolean;
  /** Every robot's drive range, not only the selected one's. */
  showRange: boolean;
  /** Every taught route in the room, not only the selected agent's. */
  showRoutes: boolean;
  showGrid: boolean;
  /** The shortcuts sheet is open. */
  shortcuts: boolean;
  /** What was done on the stage and not saved yet: nothing is written before Save. */
  edits: StagedEdits;
  /** Save is writing the edits. */
  saving: boolean;
  /** Save by itself when the stage is left: its tab hidden, the window blurred, the page left or closed. */
  autoSave: boolean;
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
  toggleReach: () => void;
  toggleRange: () => void;
  toggleRoutes: () => void;
  toggleGrid: () => void;
  setShortcuts: (open: boolean) => void;
  setWorldUnitsPerPixel: (value: number) => void;
  /** Change the staged edits. */
  stage: (update: (edits: StagedEdits) => StagedEdits) => void;
  /** Throw every staged edit away: the room is drawn as the server has it again. */
  discard: () => void;
  setSaving: (saving: boolean) => void;
  toggleAutoSave: () => void;
}

/** Where "Show slots" is kept between visits. */
const SHOW_SLOTS_KEY = "rekuest.stage.showSlots";
const SHOW_REACH_KEY = "rekuest.stage.showReach";
const SHOW_RANGE_KEY = "rekuest.stage.showRange";
const SHOW_ROUTES_KEY = "rekuest.stage.showRoutes";
/** Where auto-save is kept between visits. */
const AUTO_SAVE_KEY = "rekuest.stage.autoSave";

const readFlag = (key: string) => {
  try {
    return localStorage.getItem(key) === "1";
  } catch {
    return false;
  }
};
const writeFlag = (key: string, on: boolean) => {
  try {
    localStorage.setItem(key, on ? "1" : "0");
  } catch {
    // Not kept between visits, still on for this one.
  }
};

/** One room's stage, shared by its canvas, the bars over it and the sidebar. */
export const createStageStore = () =>
  createStore<StageState>()((set, get) => ({
    selected: null,
    tool: "move",
    menu: null,
    camera: null,
    showSlots: localStorage.getItem(SHOW_SLOTS_KEY) === "1",
    showReach: localStorage.getItem(SHOW_REACH_KEY) === "1",
    showRange: localStorage.getItem(SHOW_RANGE_KEY) === "1",
    showRoutes: localStorage.getItem(SHOW_ROUTES_KEY) === "1",
    showGrid: true,
    shortcuts: false,
    edits: NO_EDITS,
    saving: false,
    autoSave: readFlag(AUTO_SAVE_KEY),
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
    toggleReach: () => {
      const showReach = !get().showReach;
      localStorage.setItem(SHOW_REACH_KEY, showReach ? "1" : "0");
      set({ showReach });
    },
    toggleRange: () => {
      const showRange = !get().showRange;
      localStorage.setItem(SHOW_RANGE_KEY, showRange ? "1" : "0");
      set({ showRange });
    },
    toggleRoutes: () => {
      const showRoutes = !get().showRoutes;
      localStorage.setItem(SHOW_ROUTES_KEY, showRoutes ? "1" : "0");
      set({ showRoutes });
    },
    toggleGrid: () => set({ showGrid: !get().showGrid }),
    setShortcuts: (shortcuts) => set({ shortcuts }),
    setWorldUnitsPerPixel: (worldUnitsPerPixel) => set({ worldUnitsPerPixel }),
    stage: (update) => set({ edits: update(get().edits) }),
    discard: () => set({ edits: NO_EDITS }),
    setSaving: (saving) => set({ saving }),
    toggleAutoSave: () => {
      const autoSave = !get().autoSave;
      writeFlag(AUTO_SAVE_KEY, autoSave);
      set({ autoSave });
    },
  }));

const {
  StoreContext: StageStoreContext,
  useScopedStore: useStageStore,
  useStoreApi: useStageStoreApi,
} = createScopedStoreHooks<StageState>("StageStore");

export { StageStoreContext, useStageStore, useStageStoreApi };
