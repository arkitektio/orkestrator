import { describe, expect, it } from "vitest";
import { VIEW_PLANES } from "@/core/data/scene/coords/viewAxes";
import type { DisplayRemap } from "../../platform/model/displayRemap";
import { createQuadLinkStore, cursorAtDepth, cursorToPanel, panelToCursor, sliceStepForKey } from "./quadLink";

const cursor = [10, 20, 30] as const;

describe("cursor ↔ panel three-space", () => {
  it("puts each plane's depth on its normal axis", () => {
    // XY looks down z, XZ down y, YZ down x: the slice IS the cursor there.
    expect(cursorToPanel(cursor, VIEW_PLANES.XY, null)[2]).toBe(30);
    expect(cursorToPanel(cursor, VIEW_PLANES.XZ, null)[2]).toBe(20);
    expect(cursorToPanel(cursor, VIEW_PLANES.YZ, null)[2]).toBe(10);
  });

  it("shows the two other axes on screen, in the view's order", () => {
    expect(cursorToPanel(cursor, VIEW_PLANES.XY, null)).toEqual([10, 20, 30]);
    expect(cursorToPanel(cursor, VIEW_PLANES.XZ, null)).toEqual([10, 30, 20]);
    expect(cursorToPanel(cursor, VIEW_PLANES.YZ, null)).toEqual([20, 30, 10]);
  });

  it("round-trips through every plane", () => {
    for (const view of Object.values(VIEW_PLANES)) {
      expect(panelToCursor(cursorToPanel(cursor, view, null), view, null)).toEqual([10, 20, 30]);
    }
  });

  it("undoes the session's display remap on the way back", () => {
    // A ×2 stretch of world z about 0. In XZ world z is screen y.
    const remap: DisplayRemap = { factor: 2, pivot: 0, slot: 2 };
    const drawn = cursorToPanel(cursor, VIEW_PLANES.XZ, remap);
    expect(drawn).toEqual([10, 60, 20]);
    expect(panelToCursor(drawn, VIEW_PLANES.XZ, remap)).toEqual([10, 20, 30]);
  });

  it("moves only along a panel's depth when its slice is scrubbed", () => {
    expect(cursorAtDepth(cursor, VIEW_PLANES.XY, null, 5)).toEqual([10, 20, 5]);
    expect(cursorAtDepth(cursor, VIEW_PLANES.XZ, null, 5)).toEqual([10, 5, 30]);
    expect(cursorAtDepth(cursor, VIEW_PLANES.YZ, null, 5)).toEqual([5, 20, 30]);
  });
});

describe("createQuadLinkStore", () => {
  it("dedupes a cursor by value and remembers who moved it", () => {
    const link = createQuadLinkStore();
    link.getState().setCursor([1, 2, 3], "XY");
    const first = link.getState().cursor;
    link.getState().setCursor([1, 2, 3], "XZ");
    expect(link.getState().cursor).toBe(first);
    expect(link.getState().cursorSource).toBe("XY");
    link.getState().setCursor([1, 2, 4], "YZ");
    expect(link.getState().cursorSource).toBe("YZ");
  });

  it("refuses a cursor that is not a finite point", () => {
    const link = createQuadLinkStore();
    link.getState().setCursor([1, Number.NaN, 3], "XY");
    expect(link.getState().cursor).toBeNull();
  });

  it("shares the smallest fitted zoom until someone zooms by hand", () => {
    const link = createQuadLinkStore();
    link.getState().offerFitZoom("XY", 4);
    link.getState().offerFitZoom("XZ", 2);
    link.getState().offerFitZoom("YZ", 3);
    expect(link.getState().zoom).toBe(2);
    // A refit replaces that panel's own entry.
    link.getState().offerFitZoom("XZ", 5);
    expect(link.getState().zoom).toBe(3);
    link.getState().setZoom(7, "XY");
    expect(link.getState()).toMatchObject({ zoom: 7, zoomSource: "XY", userZoomed: true });
    // After a hand zoom a refit no longer moves the shared zoom.
    link.getState().offerFitZoom("YZ", 1);
    expect(link.getState().zoom).toBe(7);
  });
});

describe("the slice keys of the panel under the pointer", () => {
  it("steps one slice on Page Down / Up and . / ,", () => {
    expect(sliceStepForKey("PageDown", false)).toBe(1);
    expect(sliceStepForKey("Period", false)).toBe(1);
    expect(sliceStepForKey("PageUp", false)).toBe(-1);
    expect(sliceStepForKey("Comma", false)).toBe(-1);
  });

  it("steps ten with Shift, and leaves every other key alone", () => {
    expect(sliceStepForKey("PageDown", true)).toBe(10);
    expect(sliceStepForKey("Comma", true)).toBe(-10);
    expect(sliceStepForKey("ArrowRight", true)).toBeNull();
    expect(sliceStepForKey("KeyB", false)).toBeNull();
  });

  it("remembers the hovered panel and whether the crosshair is drawn", () => {
    const link = createQuadLinkStore();
    expect(link.getState().crosshair).toBe(true);
    link.getState().setHovered("XZ");
    link.getState().setCrosshair(false);
    expect(link.getState()).toMatchObject({ hovered: "XZ", crosshair: false });
  });
});
