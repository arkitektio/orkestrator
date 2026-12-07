// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Structure } from "@/core/types";
import { createSelectionStore } from "./store";
import { attachMarquee, FrameScheduler, MARQUEE_ACTIVE_ATTRIBUTE } from "./useMarquee";

const sA: Structure = { identifier: "@x/s", id: "a" };
const sB: Structure = { identifier: "@x/s", id: "b" };

/** jsdom has no reliable PointerEvent: a MouseEvent carrying its fields. */
const pointer = (
  type: string,
  init: MouseEventInit & { pointerId?: number; pointerType?: string } = {},
) => {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, ...init });
  Object.defineProperty(event, "pointerId", { value: init.pointerId ?? 1 });
  Object.defineProperty(event, "pointerType", { value: init.pointerType ?? "mouse" });
  return event;
};

const withRect = (
  el: HTMLElement,
  rect: { left: number; top: number; width: number; height: number },
) => {
  el.getBoundingClientRect = () =>
    ({
      ...rect,
      right: rect.left + rect.width,
      bottom: rect.top + rect.height,
      x: rect.left,
      y: rect.top,
      toJSON: () => ({}),
    }) as DOMRect;
  return el;
};

/** Frames run only when the test says so. */
const manualFrames = () => {
  let queue = new Map<number, () => void>();
  let next = 1;
  const scheduler: FrameScheduler = {
    request: (cb) => {
      queue.set(next, cb);
      return next++;
    },
    cancel: (id) => {
      queue.delete(id);
    },
  };
  const run = () => {
    const current = queue;
    queue = new Map();
    current.forEach((cb) => cb());
  };
  return { scheduler, run };
};

let store: ReturnType<typeof createSelectionStore>;
let region: HTMLElement;
let gap: HTMLElement;
let overlay: HTMLElement;
let detach: () => void;
let frames: ReturnType<typeof manualFrames>;

beforeEach(() => {
  document.body.innerHTML = "";
  store = createSelectionStore();
  region = withRect(document.createElement("div"), {
    left: 0,
    top: 0,
    width: 1000,
    height: 1000,
  });
  region.dataset.enableselect = "true";
  region.style.overflowY = "auto";
  gap = document.createElement("div");
  region.appendChild(gap);
  const card = withRect(document.createElement("div"), {
    left: 100,
    top: 100,
    width: 50,
    height: 50,
  });
  card.dataset.selectable = "true";
  region.appendChild(card);
  document.body.appendChild(region);
  store.getState().registerSelectables([{ structure: sA, item: card }]);

  overlay = document.createElement("div");
  document.body.appendChild(overlay);
  frames = manualFrames();
  // Edge 0: no auto-scroll unless a test asks for it.
  detach = attachMarquee(store, overlay, { scheduler: frames.scheduler, edge: 0 });
});

afterEach(() => {
  detach();
});

const drag = (to: { x: number; y: number }, from = { x: 10, y: 10 }, init: MouseEventInit = {}) => {
  gap.dispatchEvent(pointer("pointerdown", { clientX: from.x, clientY: from.y, button: 0, ...init }));
  window.dispatchEvent(pointer("pointermove", { clientX: to.x, clientY: to.y }));
  frames.run();
};

describe("attachMarquee", () => {
  it("selects what the box touches once the drag passes the threshold", () => {
    drag({ x: 200, y: 200 });
    expect(store.getState().selection).toEqual([sA]);
    expect(overlay.style.display).toBe("block");
    expect(document.documentElement.hasAttribute(MARQUEE_ACTIVE_ATTRIBUTE)).toBe(true);

    window.dispatchEvent(pointer("pointerup", { clientX: 200, clientY: 200 }));
    expect(store.getState().selection).toEqual([sA]);
    expect(overlay.style.display).toBe("none");
    expect(document.documentElement.hasAttribute(MARQUEE_ACTIVE_ATTRIBUTE)).toBe(false);
  });

  it("treats a press that barely moves as a click", () => {
    const begin = vi.spyOn(store.getState(), "beginMarquee");
    drag({ x: 12, y: 12 });
    window.dispatchEvent(pointer("pointerup", { clientX: 12, clientY: 12 }));
    expect(begin).not.toHaveBeenCalled();
    expect(store.getState().selection).toEqual([]);
  });

  it("does not start on a card", () => {
    const card = region.querySelector("[data-selectable]")!;
    card.dispatchEvent(pointer("pointerdown", { clientX: 110, clientY: 110, button: 0 }));
    window.dispatchEvent(pointer("pointermove", { clientX: 300, clientY: 300 }));
    frames.run();
    expect(store.getState().selection).toEqual([]);
  });

  it("does not start on a secondary button or touch", () => {
    gap.dispatchEvent(pointer("pointerdown", { clientX: 10, clientY: 10, button: 2 }));
    window.dispatchEvent(pointer("pointermove", { clientX: 200, clientY: 200 }));
    frames.run();
    gap.dispatchEvent(
      pointer("pointerdown", { clientX: 10, clientY: 10, button: 0, pointerType: "touch" }),
    );
    window.dispatchEvent(pointer("pointermove", { clientX: 200, clientY: 200 }));
    frames.run();
    expect(store.getState().selection).toEqual([]);
  });

  it("adds to the selection when Shift is held at the press", () => {
    store.getState().setSelection([sB]);
    drag({ x: 200, y: 200 }, { x: 10, y: 10 }, { shiftKey: true });
    expect(store.getState().selection).toEqual([sB, sA]);
  });

  it("Escape puts back the selection from before the press", () => {
    store.getState().setSelection([sB]);
    drag({ x: 200, y: 200 });
    expect(store.getState().selection).toEqual([sA]);
    const outer = vi.fn();
    document.addEventListener("keydown", outer);
    document.body.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    document.removeEventListener("keydown", outer);
    expect(store.getState().selection).toEqual([sB]);
    // SelectionBox's own Escape (clear everything) never sees it.
    expect(outer).not.toHaveBeenCalled();
    expect(overlay.style.display).toBe("none");
  });

  it("keeps the start anchored to the content when the page scrolls", () => {
    // Start below the card, drag up past it with nothing selected yet ...
    drag({ x: 200, y: 300 }, { x: 10, y: 160 });
    expect(store.getState().selection).toEqual([]);
    // ... then the page scrolls by 100: the start moved up with the content
    // (to y=60 on screen) and the card moved up too (to y=0..50).
    region.scrollTop = 100;
    store.getState().registerSelectables([]);
    const card = region.querySelector<HTMLElement>("[data-selectable]")!;
    withRect(card, { left: 100, top: 0, width: 50, height: 50 });
    region.dispatchEvent(new Event("scroll"));
    window.dispatchEvent(pointer("pointermove", { clientX: 200, clientY: 20 }));
    frames.run();
    expect(store.getState().selection).toEqual([sA]);
  });

  it("swallows the click that ends a drag", () => {
    const click = vi.fn();
    gap.addEventListener("click", click);
    drag({ x: 200, y: 200 });
    window.dispatchEvent(pointer("pointerup", { clientX: 200, clientY: 200 }));
    gap.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(click).not.toHaveBeenCalled();
  });
});
