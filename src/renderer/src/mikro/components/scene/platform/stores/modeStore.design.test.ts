import { describe, expect, it } from "vitest";

import { DESIGN_TOOL_GESTURES, createModeStore, designArmedOf } from "./modeStore";

describe("design tool selection", () => {
  it("starts with Trace selected (its panel) but nothing armed — DESIGN navigates", () => {
    const { selectedDesignTool, designTool } = createModeStore().getState();
    expect(selectedDesignTool).toBe("trace");
    expect(designTool).toBeNull();
  });

  it("a toolbar click selects without arming", () => {
    const store = createModeStore();
    store.getState().selectDesignTool("seed");
    expect(store.getState().selectedDesignTool).toBe("seed");
    expect(store.getState().designTool).toBeNull();
  });

  it("a held key selects AND arms; releasing disarms but keeps the selection", () => {
    const store = createModeStore();
    store.getState().selectDesignTool("carve", true);
    expect(store.getState().designTool).toBe("carve");
    store.getState().releaseDesignTool();
    expect(store.getState().designTool).toBeNull();
    expect(store.getState().selectedDesignTool).toBe("carve");
    // A click on another button while a key is down takes the arm away:
    // the held key is no longer the selected tool's.
    store.getState().selectDesignTool("sculpt", true);
    store.getState().selectDesignTool("stamp");
    expect(store.getState().designTool).toBeNull();
  });

  it("only stroke tools need the volume's move handler", () => {
    // BrickVolumeLayer arms its pointer-move handler in DESIGN for exactly
    // these — a click tool must stay out of the per-move raycast set.
    const stroke = Object.entries(DESIGN_TOOL_GESTURES)
      .filter(([, gesture]) => gesture === "volume-stroke")
      .map(([id]) => id)
      .sort();
    expect(stroke).toEqual(["carve", "trace"]);
  });
});

describe("design target", () => {
  it("shapes meshes until a mask session takes DESIGN", () => {
    const store = createModeStore();
    expect(store.getState().designTarget).toBe("mesh");
    store.getState().selectDesignTool("carve", true);
    store.getState().setDesignTarget("mask");
    // Switching drops whatever was armed: the held key belonged to the other vocabulary.
    expect(store.getState().designTool).toBeNull();
    expect(designArmedOf(store.getState())).toBe(false);
  });

  it("a held mask tool arms DESIGN like a mesh tool does", () => {
    const store = createModeStore();
    store.getState().setDesignTarget("mask");
    store.getState().selectMaskTool("fill", true);
    expect(store.getState()).toMatchObject({ selectedMaskTool: "fill", maskTool: "fill" });
    expect(designArmedOf(store.getState())).toBe(true);
    store.getState().releaseMaskTool();
    expect(store.getState()).toMatchObject({ selectedMaskTool: "fill", maskTool: null });
    expect(designArmedOf(store.getState())).toBe(false);
  });
});
