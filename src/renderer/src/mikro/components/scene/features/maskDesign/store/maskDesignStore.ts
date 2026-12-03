import { createStore } from "zustand/vanilla";

import { createScopedStoreHooks } from "@/core/util/createScopedStore";
import type { MaskGrid } from "../grid/maskGrid";
import type { WindowReader } from "@/mikro/lib/zarr/windowReader";
import { MaskEditor } from "../session/maskEditor";
import { WandImageSource } from "../session/wandImage";
import { DEFAULT_WAND_OPTIONS, DEFAULT_WAND_SMOOTH, type WandOptions } from "../tools/wand";
import { MAX_DISPLAY_ID } from "./ids";

/**
 * The mask designer's session: one per scene (`shell/sceneScopeBuild.ts`),
 * null until "New mask" on an image layer opens one.
 *
 * The voxels live in the session's `MaskEditor`, outside React: a stroke
 * writes them directly and then calls `touched()`, which bumps `revision`
 * (the draft overlay redraws the chunks whose version moved) and, once the
 * step is over, `settled()` refreshes what the staging card lists.
 */

export type MaskSession = {
  /** The image layer the mask is drawn on: its grid and placement. */
  sourceLayerId: string;
  sourceLabel: string;
  imageDatasetId: string;
  grid: MaskGrid;
};

export type MaskInstance = { id: number; voxels: number };

export type MaskDesignState = {
  session: MaskSession | null;
  editor: MaskEditor | null;
  /** Moves after every write: the overlay's cue. */
  revision: number;
  /** The ids holding voxels, ascending; refreshed after each step. */
  instances: MaskInstance[];
  /** The id paint writes and the pick sets. */
  activeId: number;
  /** The next unused id (create mode: ids are dense from 1). */
  nextId: number;
  /** Brush radius, in level-0 voxels. */
  brushRadius: number;
  /** Paint only over background (and the active id); erase only the active id. */
  protectOthers: boolean;
  draftOpacity: number;
  canUndo: boolean;
  canRedo: boolean;
  /** One line for the toolbar: why the last gesture did nothing. */
  message: string | null;
  /** A commit is running: the tools are frozen. */
  committing: boolean;
  /** The wand's metric (`tools/wand.ts`); session-independent, like the brush. */
  wandOptions: WandOptions;
  /** Box-blur passes over the image before the wand's metric reads it. */
  wandSmooth: number;
  /** Reads windows of the image for the wand; set by the toolbar, outside the canvas. */
  imageReader: WindowReader | null;
  /** The wand's window cache (not reactive); `wandImageVersion` moves when a read lands. */
  wandSource: WandImageSource;
  wandImageVersion: number;

  start: (session: MaskSession) => void;
  end: () => void;
  touched: () => void;
  settled: () => void;
  undo: () => void;
  redo: () => void;
  newId: () => void;
  setActiveId: (id: number) => void;
  setBrushRadius: (radius: number) => void;
  setProtectOthers: (protect: boolean) => void;
  setDraftOpacity: (opacity: number) => void;
  setMessage: (message: string | null) => void;
  setCommitting: (committing: boolean) => void;
  setWandOptions: (patch: Partial<WandOptions>) => void;
  setWandSmooth: (smooth: number) => void;
  setImageReader: (reader: WindowReader | null) => void;
};

export const MIN_BRUSH_RADIUS = 0.5;
export const MAX_BRUSH_RADIUS = 200;

const idle = (): Pick<
  MaskDesignState,
  "session" | "editor" | "instances" | "activeId" | "nextId" | "canUndo" | "canRedo" | "message" | "committing"
> => ({
  session: null,
  editor: null,
  instances: [],
  activeId: 1,
  nextId: 2,
  canUndo: false,
  canRedo: false,
  message: null,
  committing: false,
});

export const createMaskDesignStore = () =>
  createStore<MaskDesignState>()((set, get) => {
    /** Re-read the editor after a step: what it holds and what it can undo. */
    const settle = () => {
      const editor = get().editor;
      if (!editor) return;
      const counts = editor.voxelCounts();
      const instances = [...counts]
        .map(([id, voxels]) => ({ id, voxels }))
        .sort((a, b) => a.id - b.id);
      const highest = instances.at(-1)?.id ?? 0;
      set((state) => ({
        revision: state.revision + 1,
        instances,
        // Never hand out an id the mask already holds (an undo may bring one back).
        nextId: Math.max(state.nextId, highest + 1, state.activeId + 1),
        canUndo: editor.canUndo,
        canRedo: editor.canRedo,
      }));
    };

    return {
      ...idle(),
      revision: 0,
      wandOptions: DEFAULT_WAND_OPTIONS,
      wandSmooth: DEFAULT_WAND_SMOOTH,
      imageReader: null,
      wandSource: new WandImageSource(
        () => get().imageReader,
        () => set((state) => ({ wandImageVersion: state.wandImageVersion + 1 })),
        () => set({ message: "The wand could not read the image here." }),
      ),
      wandImageVersion: 0,
      brushRadius: 6,
      protectOthers: true,
      draftOpacity: 0.6,

      start: (session) =>
        set({ ...idle(), session, editor: new MaskEditor(session.grid), revision: get().revision + 1 }),
      end: () => {
        get().wandSource.dispose();
        set({ ...idle(), revision: get().revision + 1 });
      },
      touched: () => set((state) => ({ revision: state.revision + 1 })),
      settled: settle,
      undo: () => {
        const { editor, committing } = get();
        // Not mid-stroke: the stroke's edit is still open and would be popped under it.
        if (!editor || committing || editor.editing) return;
        editor.undo();
        settle();
      },
      redo: () => {
        const { editor, committing } = get();
        // Not mid-stroke: the stroke's edit is still open and would be popped under it.
        if (!editor || committing || editor.editing) return;
        editor.redo();
        settle();
      },
      newId: () => {
        const { nextId } = get();
        if (nextId > MAX_DISPLAY_ID) {
          set({ message: "The mask holds as many objects as can be told apart on screen." });
          return;
        }
        set({ activeId: nextId, nextId: nextId + 1, message: null });
      },
      setActiveId: (id) =>
        set((state) => ({ activeId: id, nextId: Math.max(state.nextId, id + 1), message: null })),
      setBrushRadius: (radius) =>
        set({ brushRadius: Math.max(MIN_BRUSH_RADIUS, Math.min(MAX_BRUSH_RADIUS, radius)) }),
      setProtectOthers: (protectOthers) => set({ protectOthers }),
      setDraftOpacity: (draftOpacity) => set({ draftOpacity }),
      setMessage: (message) => set({ message }),
      setCommitting: (committing) => set({ committing }),
      setWandOptions: (patch) => set((state) => ({ wandOptions: { ...state.wandOptions, ...patch } })),
      setWandSmooth: (wandSmooth) => set({ wandSmooth: Math.max(0, Math.min(4, Math.round(wandSmooth))) }),
      setImageReader: (imageReader) => set({ imageReader }),
    };
  });

const {
  StoreContext: MaskDesignStoreContext,
  useScopedStore: useMaskDesignStore,
  useStoreApi: useMaskDesignStoreApi,
} = createScopedStoreHooks<MaskDesignState>("MaskDesignStore");

export { MaskDesignStoreContext, useMaskDesignStore, useMaskDesignStoreApi };
