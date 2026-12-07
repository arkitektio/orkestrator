import { RefObject, useEffect } from "react";

import { Structure } from "@/core/types";

import { marqueeRegionFor, scrollContainerFor } from "./marqueeStart";
import { Box, SelectionStore } from "./store";

/**
 * Drag-to-select. A press on the empty background of a region (see
 * `marqueeStart.ts`) arms it; past `threshold` px of travel the box is drawn
 * and selects every card it touches, per animation frame.
 *
 * The start point is held in the scroller's CONTENT coordinates, so the box
 * stays anchored to what was under the pointer while the page scrolls (wheel,
 * or the auto-scroll near the scroller's top and bottom edge). The box handed
 * to the store is not clipped (cards scrolled out of view stay inside it);
 * only the drawn overlay is clipped to the scroller.
 *
 * Shift / Ctrl / ⌘ at the press adds to the selection; Escape puts back the
 * selection from before the press.
 */

export interface FrameScheduler {
  request: (cb: () => void) => number;
  cancel: (id: number) => void;
}

export interface MarqueeOptions {
  /** Travel in px before a press becomes a drag (below it, it is a click). */
  threshold?: number;
  /** Distance from the scroller's top/bottom edge where auto-scroll starts. */
  edge?: number;
  /** Fastest auto-scroll, px per frame. */
  maxScrollSpeed?: number;
  scheduler?: FrameScheduler;
}

const defaultScheduler: FrameScheduler = {
  request: (cb) => requestAnimationFrame(cb),
  cancel: (id) => cancelAnimationFrame(id),
};

/** `<html>` carries this while a box is drawn (index.css: no text selection). */
export const MARQUEE_ACTIVE_ATTRIBUTE = "data-marquee-active";

type Point = { x: number; y: number };
type Bounds = { left: number; top: number; right: number; bottom: number };

const isDocumentScroller = (el: HTMLElement) =>
  el === document.scrollingElement || el === document.documentElement;

/** The scroller's visible rect in viewport coordinates. */
const viewportBoundsOf = (scroller: HTMLElement): Bounds => {
  if (isDocumentScroller(scroller)) {
    return {
      left: 0,
      top: 0,
      right: window.innerWidth,
      bottom: window.innerHeight,
    };
  }
  const rect = scroller.getBoundingClientRect();
  return {
    left: rect.left,
    top: rect.top,
    right: rect.right,
    bottom: rect.bottom,
  };
};

const boxBetween = (a: Point, b: Point): Box => ({
  left: Math.min(a.x, b.x),
  top: Math.min(a.y, b.y),
  width: Math.abs(a.x - b.x),
  height: Math.abs(a.y - b.y),
});

/**
 * Binds the marquee to the document. Returns the detach function. `overlay`
 * is the element drawn as the box; it is shown and moved by style only.
 */
export const attachMarquee = (
  store: SelectionStore,
  overlay: HTMLElement,
  options: MarqueeOptions = {},
): (() => void) => {
  const threshold = options.threshold ?? 4;
  const edge = options.edge ?? 40;
  const maxScrollSpeed = options.maxScrollSpeed ?? 24;
  const scheduler = options.scheduler ?? defaultScheduler;

  type Gesture = {
    pointerId: number;
    region: HTMLElement;
    scroller: HTMLElement;
    /** Start point in the scroller's content coordinates. */
    start: Point;
    startClient: Point;
    pointer: Point;
    additive: boolean;
    before: { selection: Structure[]; bselection: Structure[] };
    active: boolean;
    frame: number | null;
    lastKey: string;
  };

  let gesture: Gesture | null = null;

  const originOf = (scroller: HTMLElement): Point => {
    if (isDocumentScroller(scroller)) {
      return { x: 0, y: 0 };
    }
    const rect = scroller.getBoundingClientRect();
    return { x: rect.left, y: rect.top };
  };

  const startInClient = (g: Gesture): Point => {
    const origin = originOf(g.scroller);
    return {
      x: origin.x + g.start.x - g.scroller.scrollLeft,
      y: origin.y + g.start.y - g.scroller.scrollTop,
    };
  };

  const hideOverlay = () => {
    overlay.style.display = "none";
  };

  const drawOverlay = (box: Box, bounds: Bounds) => {
    const left = Math.max(box.left, bounds.left);
    const top = Math.max(box.top, bounds.top);
    const right = Math.min(box.left + box.width, bounds.right);
    const bottom = Math.min(box.top + box.height, bounds.bottom);
    if (right <= left || bottom <= top) {
      hideOverlay();
      return;
    }
    overlay.style.display = "block";
    overlay.style.left = `${left}px`;
    overlay.style.top = `${top}px`;
    overlay.style.width = `${right - left}px`;
    overlay.style.height = `${bottom - top}px`;
  };

  const autoScroll = (g: Gesture, bounds: Bounds) => {
    const { y } = g.pointer;
    let delta = 0;
    if (y < bounds.top + edge) {
      delta = -Math.min(1, (bounds.top + edge - y) / edge) * maxScrollSpeed;
    } else if (y > bounds.bottom - edge) {
      delta = Math.min(1, (y - (bounds.bottom - edge)) / edge) * maxScrollSpeed;
    }
    if (delta !== 0) {
      g.scroller.scrollTop += Math.round(delta) || Math.sign(delta);
    }
  };

  const tick = () => {
    const g = gesture;
    if (!g || !g.active) {
      return;
    }
    g.frame = null;
    const bounds = viewportBoundsOf(g.scroller);
    autoScroll(g, bounds);

    const box = boxBetween(startInClient(g), g.pointer);
    const key = `${box.left},${box.top},${box.width},${box.height}`;
    if (key !== g.lastKey) {
      g.lastKey = key;
      drawOverlay(box, bounds);
      store.getState().handleSelectionChange(box);
    }
    // Keep ticking while the box is up: auto-scroll moves it even when the
    // pointer rests at an edge. An unchanged box costs one comparison.
    g.frame = scheduler.request(tick);
  };

  const swallowNextClick = () => {
    const swallow = (e: MouseEvent) => {
      e.stopPropagation();
      e.preventDefault();
    };
    window.addEventListener("click", swallow, { capture: true, once: true });
    // No click follows when the pointer was released off the start element's
    // ancestors; drop the swallower before it eats a later, real click.
    setTimeout(() => window.removeEventListener("click", swallow, true), 0);
  };

  const finish = (how: "end" | "cancel") => {
    const g = gesture;
    if (!g) {
      return;
    }
    gesture = null;
    window.removeEventListener("pointermove", onPointerMove, true);
    window.removeEventListener("pointerup", onPointerUp, true);
    window.removeEventListener("pointercancel", onPointerCancel, true);
    window.removeEventListener("keydown", onKeyDown, true);
    window.removeEventListener("blur", onBlur);
    g.scroller.removeEventListener("scroll", onScroll);
    if (g.frame !== null) {
      scheduler.cancel(g.frame);
    }
    if (!g.active) {
      return;
    }
    try {
      g.region.releasePointerCapture?.(g.pointerId);
    } catch {
      // The capture is already gone (element detached): nothing to release.
    }
    document.documentElement.removeAttribute(MARQUEE_ACTIVE_ATTRIBUTE);
    hideOverlay();
    if (how === "cancel") {
      store.getState().cancelMarquee();
    } else {
      store.getState().endMarquee();
    }
  };

  const activate = (g: Gesture) => {
    g.active = true;
    store.getState().beginMarquee({
      additive: g.additive,
      before: g.before,
      region: g.region,
    });
    try {
      g.region.setPointerCapture?.(g.pointerId);
    } catch {
      // Capture is a nicety (keeps the moves coming outside the window).
    }
    document.documentElement.setAttribute(MARQUEE_ACTIVE_ATTRIBUTE, "");
    window.getSelection?.()?.removeAllRanges();
    tick();
  };

  const onPointerMove = (e: PointerEvent) => {
    const g = gesture;
    if (!g || e.pointerId !== g.pointerId) {
      return;
    }
    g.pointer = { x: e.clientX, y: e.clientY };
    if (!g.active) {
      if (
        Math.abs(e.clientX - g.startClient.x) < threshold &&
        Math.abs(e.clientY - g.startClient.y) < threshold
      ) {
        return;
      }
      activate(g);
      return;
    }
    if (g.frame === null) {
      g.frame = scheduler.request(tick);
    }
  };

  const onPointerUp = (e: PointerEvent) => {
    const g = gesture;
    if (!g || e.pointerId !== g.pointerId) {
      return;
    }
    if (g.active) {
      // The box as it is at release, even if no frame ran since the last move.
      g.pointer = { x: e.clientX, y: e.clientY };
      if (g.frame !== null) {
        scheduler.cancel(g.frame);
        g.frame = null;
      }
      const box = boxBetween(startInClient(g), g.pointer);
      store.getState().handleSelectionChange(box);
      swallowNextClick();
    }
    finish("end");
  };

  const onPointerCancel = (e: PointerEvent) => {
    if (gesture && e.pointerId === gesture.pointerId) {
      finish("cancel");
    }
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== "Escape" || !gesture) {
      return;
    }
    if (gesture.active) {
      // Ours: SelectionBox would otherwise clear what we are restoring.
      e.stopPropagation();
      e.preventDefault();
    }
    finish("cancel");
  };

  const onBlur = () => finish("cancel");

  const onScroll = () => {
    const g = gesture;
    if (g?.active && g.frame === null) {
      g.frame = scheduler.request(tick);
    }
  };

  const onPointerDown = (e: PointerEvent) => {
    if (gesture) {
      finish("cancel");
    }
    if (e.button !== 0 || e.pointerType === "touch") {
      return;
    }
    const region = marqueeRegionFor(e.target);
    if (!region) {
      return;
    }
    const scroller = scrollContainerFor(region);
    const origin = originOf(scroller);
    const { selection, bselection } = store.getState();
    gesture = {
      pointerId: e.pointerId,
      region,
      scroller,
      start: {
        x: e.clientX - origin.x + scroller.scrollLeft,
        y: e.clientY - origin.y + scroller.scrollTop,
      },
      startClient: { x: e.clientX, y: e.clientY },
      pointer: { x: e.clientX, y: e.clientY },
      additive: e.shiftKey || e.ctrlKey || e.metaKey,
      before: { selection, bselection },
      active: false,
      frame: null,
      lastKey: "",
    };
    window.addEventListener("pointermove", onPointerMove, true);
    window.addEventListener("pointerup", onPointerUp, true);
    window.addEventListener("pointercancel", onPointerCancel, true);
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("blur", onBlur);
    scroller.addEventListener("scroll", onScroll, { passive: true });
  };

  hideOverlay();
  document.addEventListener("pointerdown", onPointerDown, true);

  return () => {
    document.removeEventListener("pointerdown", onPointerDown, true);
    finish("cancel");
  };
};

/** Binds the marquee for the lifetime of the calling component. */
export const useMarquee = (
  store: SelectionStore,
  overlayRef: RefObject<HTMLElement | null>,
  options?: MarqueeOptions,
) => {
  useEffect(() => {
    const overlay = overlayRef.current;
    if (!overlay) {
      return;
    }
    return attachMarquee(store, overlay, options);
    // Options are read once per bind; a provider passes none.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store, overlayRef]);
};
