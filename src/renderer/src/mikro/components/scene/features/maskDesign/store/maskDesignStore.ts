import { createStore } from "zustand/vanilla";

import { createScopedStoreHooks } from "@/core/util/createScopedStore";
import type { MaskSource } from "../commit/maskDatasetInput";
import type { MaskGrid } from "../grid/maskGrid";
import type { WindowReader } from "@/mikro/lib/zarr/windowReader";
import { describeError, isAbort } from "@/core/notify";
import { BaseMask, BaseValueError, type BaseSource } from "../session/baseMask";
import { MaskEditor, planeAtDepth, type MaskPlane } from "../session/maskEditor";
import type { DepthReach } from "../tools/apply";
import { bitmapRect, nearestSliceShape, planInterpolation, writeBitmap } from "../tools/slices";
import { WandImageSource } from "../session/wandImage";
import { DEFAULT_WAND_OPTIONS, DEFAULT_WAND_SMOOTH, type WandOptions } from "../tools/wand";
import { MAX_DISPLAY_ID, PROVISIONAL_ID_BASE } from "./ids";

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
  /** "create": a new mask on an image. "edit": a copy of an existing mask, committed as a new one. */
  mode: "create" | "edit";
  /** The layer whose grid and placement the gestures go through: the image, or the mask being edited. */
  sourceLayerId: string;
  /** What the session is called after: the image's name, or the mask's. */
  sourceLabel: string;
  /** The image under the mask: what the wand reads. Editing, the layer found to match the mask's grid, if any. */
  imageLayerId: string | null;
  /** Creating: the lens painted through. Editing: null, the image is read at commit (`correctedOn`). */
  image: MaskSource | null;
  grid: MaskGrid;
  /** Editing: the mask the session started from. */
  base: (BaseSource & { layerId: string }) | null;
};

export type MaskInstance = { id: number; voxels: number };

/**
 * The slice the session's one-key actions act on: the plane the pointer was
 * last over (in the quad, of the panel it was over), kept current as that
 * view steps through its stack. `depth` is null for a flat image.
 */
export type MaskFocus = { plane: MaskPlane; depth: DepthReach | null };

const LOADING_HERE = "The mask is still loading there — try again in a moment.";

export type MaskDesignState = {
  session: MaskSession | null;
  editor: MaskEditor | null;
  /** Editing: the base mask as it loads (not reactive; `revision` moves when chunks land). */
  baseMask: BaseMask | null;
  /** Moves after every write: the overlay's cue. */
  revision: number;
  /** The ids holding voxels in the chunks the session holds, ascending; refreshed after each step. */
  instances: MaskInstance[];
  /** Chunks the session holds a copy of: zero means nothing was changed yet. */
  changedChunks: number;
  /** Objects merged away or deleted (entries of the editor's id map). */
  remapped: number;
  /** The id paint writes and the pick sets. */
  activeId: number;
  /** The next unused id (create mode: ids are dense from 1). */
  nextId: number;
  /** Brush radius, in level-0 voxels. */
  brushRadius: number;
  /** Paint only over background (and the active id); erase only the active id. */
  protectOthers: boolean;
  draftOpacity: number;
  /** Draw objects by their edge, so the image under the mask shows. */
  draftOutline: boolean;
  /** Paint, erase and fill reach through the slices (a ball, a 3D region), not just the plane. */
  volumetric: boolean;
  /** Where "copy" and "fill between" act (see `MaskFocus`). */
  focus: MaskFocus | null;
  canUndo: boolean;
  canRedo: boolean;
  /** One line for the toolbar: why the last gesture did nothing. */
  message: string | null;
  /** A commit is running: the tools are frozen. */
  committing: boolean;
  /** The session ended in a commit: the edited mask's layer stays hidden (`ui/MaskSessionHost.tsx`). */
  keepBaseHidden: boolean;
  /** The wand's metric (`tools/wand.ts`); session-independent, like the brush. */
  wandOptions: WandOptions;
  /** Box-blur passes over the image before the wand's metric reads it. */
  wandSmooth: number;
  /** Reads windows of the image (the wand) and of the base mask; set by the toolbar, outside the canvas. */
  windowReader: WindowReader | null;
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
  /** Delete an object everywhere in the mask (the active one by default). */
  deleteObject: (id?: number) => void;
  /** Merge an object into the active one, everywhere in the mask. */
  mergeIntoActive: (id: number) => void;
  setActiveId: (id: number) => void;
  setBrushRadius: (radius: number) => void;
  setProtectOthers: (protect: boolean) => void;
  setDraftOpacity: (opacity: number) => void;
  setDraftOutline: (outline: boolean) => void;
  setVolumetric: (volumetric: boolean) => void;
  setFocus: (focus: MaskFocus | null) => void;
  /** Copy the active object's shape here from the nearest slice that has it. One undo step. */
  copyFromNearestSlice: () => void;
  /** Fill in the active object on the slices between the ones it is drawn on. One undo step. */
  fillBetweenSlices: () => void;
  setMessage: (message: string | null) => void;
  setCommitting: (committing: boolean) => void;
  /** Close the session after a commit. */
  committed: () => void;
  setWandOptions: (patch: Partial<WandOptions>) => void;
  setWandSmooth: (smooth: number) => void;
  setWindowReader: (reader: WindowReader | null) => void;
};

export const MIN_BRUSH_RADIUS = 0.5;
export const MAX_BRUSH_RADIUS = 200;

const idle = (): Pick<
  MaskDesignState,
  "session" | "editor" | "baseMask" | "instances" | "changedChunks" | "remapped" | "activeId" | "nextId" | "canUndo" | "canRedo" | "message" | "committing" | "focus"
> => ({
  session: null,
  editor: null,
  baseMask: null,
  instances: [],
  changedChunks: 0,
  remapped: 0,
  activeId: 1,
  nextId: 2,
  canUndo: false,
  canRedo: false,
  message: null,
  committing: false,
  focus: null,
});

/**
 * The lowest id "New object" may hand out. A new mask numbers from 1. Editing,
 * the base's highest id is unknown until the commit has read all of it, so new
 * objects take provisional ids, renumbered at the commit (`store/ids.ts`) — a
 * picked base object's id must never push the next new one past it.
 */
const idFloor = (session: MaskSession | null): number => (session?.mode === "edit" ? PROVISIONAL_ID_BASE : 1);

/** An id as people read it: a new object while editing is "new 1", "new 2", … */
export const displayId = (session: MaskSession | null, id: number): string =>
  session?.mode === "edit" && id >= PROVISIONAL_ID_BASE ? `new ${id - PROVISIONAL_ID_BASE + 1}` : `#${id}`;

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
      const floor = idFloor(get().session);
      const own = instances.filter((instance) => instance.id >= floor);
      const highest = own.at(-1)?.id ?? floor - 1;
      set((state) => ({
        revision: state.revision + 1,
        instances,
        changedChunks: editor.delta.size,
        remapped: editor.idRemap().size,
        // Never hand out an id the mask already holds (an undo may bring one back).
        nextId: Math.max(state.nextId, highest + 1, state.activeId >= floor ? state.activeId + 1 : floor),
        canUndo: editor.canUndo,
        canRedo: editor.canRedo,
      }));
    };

    return {
      ...idle(),
      revision: 0,
      keepBaseHidden: false,
      wandOptions: DEFAULT_WAND_OPTIONS,
      wandSmooth: DEFAULT_WAND_SMOOTH,
      windowReader: null,
      wandSource: new WandImageSource(
        () => get().windowReader,
        () => set((state) => ({ wandImageVersion: state.wandImageVersion + 1 })),
        () => set({ message: "The wand could not read the image here." }),
      ),
      wandImageVersion: 0,
      brushRadius: 6,
      protectOthers: true,
      draftOpacity: 0.6,
      draftOutline: false,
      volumetric: false,

      start: (session) => {
        get().baseMask?.dispose();
        let baseMask: BaseMask | null = null;
        if (session.base) {
          baseMask = new BaseMask(
            session.grid,
            session.base,
            () => get().windowReader,
            (keys) => {
              get().editor?.baseArrived(keys);
              set((state) => ({ revision: state.revision + 1 }));
            },
            (reason) => {
              if (isAbort(reason)) return;
              set({
                message:
                  reason instanceof BaseValueError
                    ? reason.message
                    : `Part of the mask could not be read. ${describeError(reason).message}`,
              });
            },
          );
        }
        const floor = idFloor(session);
        set({
          ...idle(),
          session,
          baseMask,
          editor: new MaskEditor(session.grid, baseMask),
          activeId: floor,
          nextId: floor + 1,
          // Correcting a mask is changing its objects: paint may take voxels
          // from another object and erase clears any. A new mask keeps its
          // objects apart until someone says otherwise.
          protectOthers: session.mode !== "edit",
          keepBaseHidden: false,
          revision: get().revision + 1,
        });
      },
      end: () => {
        get().wandSource.dispose();
        get().baseMask?.dispose();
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
      deleteObject: (id) => {
        const { editor, committing, activeId } = get();
        if (!editor || committing || editor.editing) return;
        const target = id ?? activeId;
        if (!editor.remove([target])) {
          set({ message: "There is no object there to delete." });
          return;
        }
        settle();
        // The active object is gone: paint goes on with a fresh one.
        if (editor.mapId(get().activeId) === 0) get().newId();
      },
      mergeIntoActive: (id) => {
        const { editor, committing, activeId } = get();
        if (!editor || committing || editor.editing) return;
        if (editor.mapId(id) === editor.mapId(activeId)) {
          set({ message: "That is the active object already." });
          return;
        }
        editor.merge([id], activeId);
        set({ message: null });
        settle();
      },
      setActiveId: (id) =>
        set((state) => ({
          activeId: id,
          nextId: id >= idFloor(state.session) ? Math.max(state.nextId, id + 1) : state.nextId,
          message: null,
        })),
      setBrushRadius: (radius) =>
        set({ brushRadius: Math.max(MIN_BRUSH_RADIUS, Math.min(MAX_BRUSH_RADIUS, radius)) }),
      setProtectOthers: (protectOthers) => set({ protectOthers }),
      setDraftOpacity: (draftOpacity) => set({ draftOpacity }),
      setDraftOutline: (draftOutline) => set({ draftOutline }),
      setVolumetric: (volumetric) => set({ volumetric }),
      setFocus: (focus) => set({ focus }),
      copyFromNearestSlice: () => {
        const { editor, baseMask, committing, focus, activeId, protectOthers } = get();
        if (!editor || committing || editor.editing) return;
        if (!focus) {
          set({ message: "Move the pointer over the slice to copy onto first." });
          return;
        }
        if (!focus.depth) {
          set({ message: "This image is one slice: there is none to copy from." });
          return;
        }
        const source = nearestSliceShape(editor, focus.plane, focus.depth.axis, activeId);
        if (!source) {
          set({ message: "The active object is on no other slice yet — draw it on one first." });
          return;
        }
        const missing = editor.missing(focus.plane, bitmapRect(source.shape));
        if (missing.length > 0) {
          baseMask?.request(missing);
          set({ message: LOADING_HERE });
          return;
        }
        editor.begin("Copy slice");
        writeBitmap(editor, focus.plane, source.shape, activeId, protectOthers);
        const changed = editor.end();
        set({ message: changed ? null : "This slice already holds that shape." });
        settle();
      },
      fillBetweenSlices: () => {
        const { editor, baseMask, committing, focus, activeId, protectOthers } = get();
        if (!editor || committing || editor.editing) return;
        if (!focus) {
          set({ message: "Move the pointer over a slice of the stack to fill first." });
          return;
        }
        const depth = focus.depth;
        if (!depth) {
          set({ message: "This image is one slice: there is nothing between." });
          return;
        }
        const plan = planInterpolation(editor, focus.plane, depth.axis, activeId);
        if (plan.slices.length === 0) {
          set({
            message:
              plan.drawn < 2
                ? "Draw the active object on two slices with a gap between them, then fill between."
                : plan.skipped > 0
                  ? "The slices it is drawn on are too far apart to join — draw one in between."
                  : "There is no gap between the slices the active object is drawn on.",
          });
          return;
        }
        const missing = plan.slices.flatMap(({ z, shape }) =>
          editor.missing(planeAtDepth(focus.plane, depth.axis, z), bitmapRect(shape)),
        );
        if (missing.length > 0) {
          baseMask?.request([...new Set(missing)]);
          set({ message: LOADING_HERE });
          return;
        }
        editor.begin("Fill between");
        for (const { z, shape } of plan.slices) {
          writeBitmap(editor, planeAtDepth(focus.plane, depth.axis, z), shape, activeId, protectOthers);
        }
        editor.end();
        set({
          message:
            plan.skipped > 0 ? "Some of its slices are too far apart to join and were left: draw one in between." : null,
        });
        settle();
      },
      setMessage: (message) => set({ message }),
      setCommitting: (committing) => set({ committing }),
      committed: () => {
        set({ keepBaseHidden: true });
        get().end();
      },
      setWandOptions: (patch) => set((state) => ({ wandOptions: { ...state.wandOptions, ...patch } })),
      setWandSmooth: (wandSmooth) => set({ wandSmooth: Math.max(0, Math.min(4, Math.round(wandSmooth))) }),
      setWindowReader: (windowReader) => {
        set({ windowReader });
        // Chunks asked for before the reader existed start now.
        if (windowReader) get().baseMask?.request([]);
      },
    };
  });

const {
  StoreContext: MaskDesignStoreContext,
  useScopedStore: useMaskDesignStore,
  useStoreApi: useMaskDesignStoreApi,
} = createScopedStoreHooks<MaskDesignState>("MaskDesignStore");

export { MaskDesignStoreContext, useMaskDesignStore, useMaskDesignStoreApi };
