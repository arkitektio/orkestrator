import { createStore, StoreApi } from "zustand/vanilla";

import { sameStructure } from "@/core/smart/structure";
import { Structure } from "@/core/types";

export interface Selectable {
  structure: Structure;
  item: HTMLElement;
}

const isSameStructure = sameStructure;

/** A marquee box in viewport (client) coordinates. */
export interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

type Rect = Pick<DOMRect, "left" | "top" | "width" | "height">;

export const boxesIntersect = (a: Rect, b: Rect): boolean =>
  a.left <= b.left + b.width &&
  a.left + a.width >= b.left &&
  a.top <= b.top + b.height &&
  a.top + a.height >= b.top;

export interface MarqueeStart {
  /** Shift / Ctrl / ⌘ held: the drag adds to `before.selection`. */
  additive?: boolean;
  /**
   * The selection as it was when the pointer went down. Taken there because
   * `SelectionBox` clears a plain drag's selection on the mousedown that
   * follows; `cancelMarquee` restores it.
   */
  before?: Pick<SelectionState, "selection" | "bselection">;
  /** Only selectables inside this element can be hit. */
  region?: HTMLElement | null;
}

export interface SelectionState {
  selection: Structure[];
  bselection: Structure[];
  /**
   * Registered selectable elements in registration order (which, for a single
   * React commit, is DOM order). Keyboard focus (`focusIndex`) and marquee
   * selection index into / iterate this array.
   *
   * Registration is batched: `registerSelectables` / `unregisterSelectables`
   * queue their changes and publish one new array per microtask, so mounting a
   * list of N cards costs one store notification rather than N. Call
   * `flushSelectables()` when the current array is needed synchronously.
   */
  selectables: Selectable[];
  focusIndex: number | undefined;
  isMultiSelecting: boolean;
  setSelection: (selection: Structure[]) => void;
  setBSelection: (bselection: Structure[]) => void;
  setFocusIndex: (
    updater: number | undefined | ((prev?: number) => number | undefined),
  ) => void;
  setIsMultiSelecting: (isMultiSelecting: boolean) => void;
  registerSelectables: (newItems: Selectable[]) => void;
  unregisterSelectables: (items: Selectable[]) => void;
  /** Apply pending register/unregister calls now (no-op when nothing is pending). */
  flushSelectables: () => void;
  unselect: (structures: Structure[]) => void;
  toggleSelection: (structure: Structure) => void;
  toggleBSelection: (structure: Structure) => void;
  clear: () => void;
  /**
   * Marquee (drag-to-select) lifecycle, driven by `useMarquee`. While a
   * marquee is active the bounding rects of all selectables are cached so
   * that `handleSelectionChange`, which runs every frame of the drag, does not
   * force a layout per selectable per frame. The cache is invalidated on
   * scroll.
   */
  beginMarquee: (start?: MarqueeStart) => void;
  endMarquee: () => void;
  /** Ends the marquee and puts back the selection from before it. */
  cancelMarquee: () => void;
  /**
   * Selects what `box` (viewport coordinates, unclipped: it may reach above
   * the viewport after an auto-scroll) touches, inside the marquee's region,
   * added to the baseline of an additive drag.
   */
  handleSelectionChange: (box: Box) => void;
}

export type SelectionStore = StoreApi<SelectionState>;

type PendingOp =
  | { type: "add"; selectable: Selectable }
  | { type: "remove"; item: HTMLElement };

const scheduleMicrotask = (fn: () => void) => {
  if (typeof queueMicrotask === "function") {
    queueMicrotask(fn);
  } else {
    void Promise.resolve().then(fn);
  }
};

export const createSelectionStore = (): SelectionStore => {
  // Node-keyed registry. A Map keeps insertion order, so `Array.from(values())`
  // is the registration-ordered array the rest of the app expects.
  const byNode = new Map<HTMLElement, Selectable>();
  let pending: PendingOp[] = [];
  let flushScheduled = false;

  // Marquee rect cache (see `beginMarquee`).
  let rectCache: Map<HTMLElement, DOMRect> | null = null;
  // The active marquee (see `beginMarquee`).
  let marqueeBaseline: Structure[] = [];
  let marqueeBefore: Pick<SelectionState, "selection" | "bselection"> | null =
    null;
  let marqueeRegion: HTMLElement | null = null;
  const invalidateRects = () => {
    if (rectCache) {
      rectCache.clear();
    }
  };

  return createStore<SelectionState>((set, get) => {
    const flush = () => {
      flushScheduled = false;
      if (pending.length === 0) {
        return;
      }
      const ops = pending;
      pending = [];

      let changed = false;
      for (const op of ops) {
        if (op.type === "add") {
          const existing = byNode.get(op.selectable.item);
          if (
            existing &&
            isSameStructure(existing.structure, op.selectable.structure)
          ) {
            continue;
          }
          byNode.set(op.selectable.item, op.selectable);
          changed = true;
        } else if (byNode.delete(op.item)) {
          changed = true;
        }
      }

      if (changed) {
        invalidateRects();
        set({ selectables: Array.from(byNode.values()) });
      }
    };

    const schedule = () => {
      if (!flushScheduled) {
        flushScheduled = true;
        scheduleMicrotask(flush);
      }
    };

    return {
      selection: [],
      bselection: [],
      selectables: [],
      focusIndex: undefined,
      isMultiSelecting: false,

      setSelection: (selection) => set({ selection }),
      setBSelection: (bselection) => set({ bselection }),
      setFocusIndex: (updater) =>
        set((state) => ({
          focusIndex:
            typeof updater === "function" ? updater(state.focusIndex) : updater,
        })),
      setIsMultiSelecting: (isMultiSelecting) => set({ isMultiSelecting }),

      registerSelectables: (newItems) => {
        for (const selectable of newItems) {
          pending.push({ type: "add", selectable });
        }
        schedule();
      },

      unregisterSelectables: (toRemove) => {
        for (const selectable of toRemove) {
          pending.push({ type: "remove", item: selectable.item });
        }
        schedule();
      },

      flushSelectables: flush,

      unselect: (structures) =>
        set((state) => ({
          selection: state.selection.filter(
            (item) =>
              !structures.some((candidate) => isSameStructure(candidate, item)),
          ),
        })),

      toggleSelection: (structure) =>
        set((state) => {
          const exists = state.selection.some((item) =>
            isSameStructure(item, structure),
          );

          if (exists) {
            return {
              selection: state.selection.filter(
                (item) => !isSameStructure(item, structure),
              ),
            };
          }

          return {
            selection: [...state.selection, structure],
            bselection: state.bselection.filter(
              (item) => !isSameStructure(item, structure),
            ),
          };
        }),

      toggleBSelection: (structure) =>
        set((state) => {
          const exists = state.bselection.some((item) =>
            isSameStructure(item, structure),
          );

          if (exists) {
            return {
              bselection: state.bselection.filter(
                (item) => !isSameStructure(item, structure),
              ),
            };
          }

          return {
            bselection: [...state.bselection, structure],
            selection: state.selection.filter(
              (item) => !isSameStructure(item, structure),
            ),
          };
        }),

      clear: () =>
        set({
          selection: [],
          bselection: [],
          focusIndex: undefined,
          isMultiSelecting: false,
        }),

      beginMarquee: (start = {}) => {
        flush();
        const before = start.before ?? {
          selection: get().selection,
          bselection: get().bselection,
        };
        marqueeBefore = before;
        marqueeBaseline = start.additive ? before.selection : [];
        marqueeRegion = start.region ?? null;
        rectCache = new Map();
        if (typeof document !== "undefined") {
          document.addEventListener("scroll", invalidateRects, {
            capture: true,
            passive: true,
          });
        }
      },

      endMarquee: () => {
        rectCache = null;
        marqueeBaseline = [];
        marqueeBefore = null;
        marqueeRegion = null;
        if (typeof document !== "undefined") {
          document.removeEventListener("scroll", invalidateRects, {
            capture: true,
          });
        }
      },

      cancelMarquee: () => {
        const before = marqueeBefore;
        get().endMarquee();
        if (before) {
          set({
            selection: before.selection,
            bselection: before.bselection,
            isMultiSelecting: before.selection.length > 0,
          });
        }
      },

      handleSelectionChange: (box) => {
        flush();
        const { selectables, bselection } = get();
        if (box.width <= 5 && box.height <= 5) {
          return;
        }

        const cache = rectCache;
        const rectOf = (item: HTMLElement) => {
          if (!cache) {
            return item.getBoundingClientRect();
          }
          let rect = cache.get(item);
          if (!rect) {
            rect = item.getBoundingClientRect();
            cache.set(item, rect);
          }
          return rect;
        };

        const region = marqueeRegion;
        const selection: Structure[] = [...marqueeBaseline];
        for (const item of selectables) {
          if (region && !region.contains(item.item)) {
            continue;
          }
          if (
            boxesIntersect(box, rectOf(item.item)) &&
            !selection.some((candidate) =>
              isSameStructure(candidate, item.structure),
            )
          ) {
            selection.push(item.structure);
          }
        }

        set({
          selection,
          isMultiSelecting: true,
          bselection: bselection.filter(
            (item) =>
              !selection.some((candidate) => isSameStructure(candidate, item)),
          ),
        });
      },
    };
  });
};

export const selectFocus = (state: SelectionState): Structure | undefined => {
  if (state.focusIndex === undefined) {
    return undefined;
  }

  return state.selectables[state.focusIndex]?.structure;
};
