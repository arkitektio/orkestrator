// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const zoomToBox = vi.fn();
const zoomToLabel = vi.fn(() => Promise.resolve());
let answer: unknown;
vi.mock("./useLabelObjects", () => ({
  useLabelObjects: () => answer,
  useZoomToBox: () => zoomToBox,
  useZoomToLabel: () => zoomToLabel,
}));
vi.mock("../scene/platform/stores/sceneStore", () => ({
  useSceneStore: (pick: (s: unknown) => unknown) => pick({ spatialUnit: "millimeter" }),
}));
vi.mock("@/core/tabs/sharing/use-copy-universal-link", () => ({
  useCopyUniversalLink: () => ({ copy: vi.fn(), copied: false }),
}));

import { LabelObjectsSection, labelColor } from "./LabelObjectsSection";

const object = (id: number) => ({ id, box: { z: [0, 2], y: [0, 3], x: [0, 4] } });
const layer = {
  id: "l",
  xAxis: "x",
  yAxis: "y",
  zAxis: "z",
  affineMatrix: null,
  lens: { axisNames: ["z", "y", "x"], shape: [9, 9, 9], dataset: { id: "7", shape: [9, 9, 9] } },
} as never;
const found = (ids: number[], over = {}) => ({ scan: { objects: ids.map(object), truncated: false, scale: 1, ...over }, error: undefined });

describe("LabelObjectsSection", () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(cleanup);

  it("lists a few objects with their size, and zooms to the one clicked", () => {
    answer = found([1, 2, 4]);
    render(<LabelObjectsSection layer={layer} />);
    expect(screen.queryByPlaceholderText("Find by id")).toBeNull();
    expect(screen.getAllByText("4 × 3 × 2 mm")).toHaveLength(3);
    fireEvent.click(screen.getByTitle("Zoom to 4"));
    expect(zoomToBox).toHaveBeenCalledWith(object(4).box, layer);
  });

  it("finds one of many by its id: Enter zooms to the exact one", () => {
    answer = found(Array.from({ length: 500 }, (_, i) => 500 - i));
    render(<LabelObjectsSection layer={layer} />);
    const input = screen.getByPlaceholderText("Find by id");
    fireEvent.change(input, { target: { value: "12" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(zoomToBox).toHaveBeenCalledTimes(1);
    expect(screen.getByTitle("Zoom to 12").getAttribute("aria-current")).toBe("true");
  });

  it("asks for an id past the end of a cut list", () => {
    answer = found([1, 2], { truncated: true });
    render(<LabelObjectsSection layer={layer} />);
    const input = screen.getByPlaceholderText("Find by id");
    fireEvent.change(input, { target: { value: "90000" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(zoomToLabel).toHaveBeenCalledWith(layer, 90000);
  });

  it("is nothing for a mask with no objects", () => {
    answer = found([]);
    expect(render(<LabelObjectsSection layer={layer} />).container.innerHTML).toBe("");
  });

  it("swatches the id in the shader's colour", () => {
    // HSV (0, 0.62, 0.95): rgb 0.95, 0.361, 0.361.
    expect(labelColor(0, { seed: 0, saturation: 0.62, value: 0.95 })).toBe("hsl(0.0 85.5% 65.5%)");
  });
});
