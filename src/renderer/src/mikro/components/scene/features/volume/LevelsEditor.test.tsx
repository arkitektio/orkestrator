// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { HOUNSFIELD_WINDOWS } from "@/mikro/lib/contrast/windows";
import { LevelsEditor } from "./LevelsEditor";

// The plot shows 0..1000 over 100 px: ten values to the pixel.
const editor = (more: object = {}) => {
  const onChange = vi.fn();
  const { container } = render(
    <LevelsEditor
      bins={[]} histogram={[]} colormap={null} p1={null} p99={null} histMin={0} histMax={1000} dtypeMin={0} dtypeMax={65535}
      value={{ min: 200, max: 600, gamma: 1.4 }} onChange={onChange} {...more}
    />,
  );
  const surface = container.querySelector<HTMLElement>("[data-part=surface]")!;
  surface.getBoundingClientRect = () => ({ left: 0, top: 0, width: 100, height: 96 }) as DOMRect;
  const drag = (from: number, to: number, y = 5) => {
    fireEvent.pointerDown(surface, { clientX: from, clientY: y, pointerId: 1 });
    fireEvent.pointerMove(surface, { clientX: to, clientY: y, pointerId: 1 });
    fireEvent.pointerUp(surface, { clientX: to, clientY: y, pointerId: 1 });
    return onChange.mock.lastCall?.[0];
  };
  return { onChange, drag };
};

beforeAll(() => {
  // jsdom has neither pointer coordinates nor capture.
  vi.stubGlobal("PointerEvent", class extends MouseEvent {
    pointerId: number;
    constructor(type: string, init: PointerEventInit = {}) {
      super(type, init);
      this.pointerId = init.pointerId ?? 0;
    }
  });
  Object.assign(HTMLElement.prototype, { setPointerCapture: () => undefined, releasePointerCapture: () => undefined, hasPointerCapture: () => false });
});
afterEach(cleanup);

describe("LevelsEditor", () => {
  it("says what the values are of and in which unit, and offers the windows usual for them", () => {
    const { onChange } = editor({ label: "Attenuation", unit: "HU", presets: HOUNSFIELD_WINDOWS, value: { min: -160, max: 240, gamma: 1.4 } });
    expect(screen.getByText("Attenuation")).toBeTruthy();
    expect(screen.getByText("HU")).toBeTruthy();
    expect(screen.getByText("L 40 · W 400")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Soft tissue" }).getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Lung" }));
    expect(onChange).toHaveBeenCalledWith({ min: -1350, max: 150, gamma: 1 });
  });

  it("stays plain levels where nothing is known", () => {
    editor();
    expect(screen.getByText("Levels")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Lung" })).toBeNull();
  });

  it("drags an edge, or the whole window by its inside", () => {
    expect(editor().drag(20, 30)).toEqual({ min: 300, max: 600, gamma: 1.4 });
    cleanup();
    expect(editor().drag(35, 45)).toEqual({ min: 300, max: 700, gamma: 1.4 });
    cleanup();
    // It stops at the end of the data with its width kept.
    expect(editor().drag(35, 99)).toEqual({ min: 600, max: 1000, gamma: 1.4 });
  });

  it("follows an edge past the plot's side, to the end of the data", () => {
    // Shown up to the 99th percentile and a margin: 648 of 1000.
    expect(editor({ p1: 0, p99: 600 }).drag(92, 500)).toEqual({ min: 200, max: 1000, gamma: 1.4 });
  });

  it("changes the gamma by the dot on the curve, and only there", () => {
    const dragged = editor({ value: { min: 200, max: 600, gamma: 1 } }).drag(40, 50, 44);
    expect(dragged).toMatchObject({ min: 200, max: 600 });
    expect(dragged.gamma).toBeCloseTo(Math.log(0.5) / Math.log(0.75));
    cleanup();
    expect(editor({ value: { min: 200, max: 600, gamma: 1 }, showGamma: false }).drag(40, 50, 44).gamma).toBe(1);
  });

  it("takes a typed value", () => {
    const { onChange } = editor();
    const max = screen.getByLabelText("Brightest value");
    fireEvent.change(max, { target: { value: "900" } });
    fireEvent.keyDown(max, { key: "Enter" });
    expect(onChange).toHaveBeenCalledWith({ min: 200, max: 900, gamma: 1.4 });
  });

  it("adds a point to a curve, and removes one", () => {
    const onStopsChange = vi.fn();
    const stops = [{ position: 200, value: 0 }, { position: 400, value: 0.5 }, { position: 600, value: 1 }];
    const { drag } = editor({ stops, onStopsChange });
    drag(80, 80, 0);
    expect(onStopsChange.mock.calls[0][0]).toEqual([...stops, { position: 800, value: 1 }]);
    fireEvent.doubleClick(document.querySelector("[data-part=surface]")!, { clientX: 40, clientY: 44 });
    expect(onStopsChange).toHaveBeenLastCalledWith([stops[0], stops[2]]);
  });
});
