// @vitest-environment jsdom
import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createStore, useStore } from "zustand";
import { CONFOCAL } from "@/mikro/components/recorded/recorded.fixtures";

type Loose = Record<string, unknown>;
type Select = (state: Loose) => unknown;
const stores = vi.hoisted(() => {
  const held: Record<string, (select: (state: Record<string, unknown>) => unknown) => unknown> = {};
  return { held, from: (name: string) => (select: (state: Record<string, unknown>) => unknown) => held[name](select) };
});
const layer = {
  id: "1",
  name: "Cells",
  intensityAxis: "c",
  phasorAxis: null,
  channels: [{ intensityIndex: 0, visible: true }],
  phasors: [],
  renderAxes: { x: "x", y: "y", z: "z" },
  lens: { slices: [], activeAnchors: [], dataset: { id: "3", axisNames: CONFOCAL.axisNames, dataArrays: [{ level: 0, shape: CONFOCAL.shape }] } },
};
const viewer = createStore<Loose>(() => ({}));
const scene = createStore<Loose>(() => ({ layers: [layer] }));
stores.held.viewer = function useViewer(select: Select) {
  return useStore(viewer, select);
};
stores.held.scene = function useScene(select: Select) {
  return useStore(scene, select);
};

vi.mock("../../platform/stores/viewerStore", () => ({ useViewerStore: stores.from("viewer") }));
vi.mock("../../platform/stores/sceneStore", () => ({ useSceneStore: stores.from("scene") }));
vi.mock("../../platform/stores/selectionStore", () => ({ useSelectionStore: () => "1" }));
vi.mock("../bricks/store/brickSlice", () => ({ useBrickStore: (select: (state: unknown) => unknown) => select({ nodePlans: {} }) }));
vi.mock("../../platform/layerui/layerIdentity", () => ({ layerDisplayLabel: () => "Cells" }));
vi.mock("./RecordedReadout", () => ({ RecordedReadout: () => null }));
vi.mock("../../platform/model/worldSelections", () => ({ selectionsFor: () => ({}) }));
vi.mock("../../platform/probe/probeCoords", () => ({
  probeAxisCoords: (_: unknown, [x, y, z]: number[]) => ({ x, y, z }),
}));
vi.mock("@/mikro/lib/recording/useRecording", async () => {
  const { recordingAt } = await import("@/mikro/lib/recording/recordingAt");
  return {
    useDatasetRecording: () => CONFOCAL,
    useDatasetRecordingState: () => ({ recorded: CONFOCAL }),
    useRecordingAt: (dataset: typeof CONFOCAL, positions: Record<string, number>[]) =>
      positions.map((position) => recordingAt(dataset, position)),
  };
});

import { ProbeMetadata } from "./ProbeMetadata";

const probe = (z: number | null) =>
  act(() =>
    viewer.setState({
      probeReadout: z === null ? null : { layerId: "1", strategy: "plane", voxelIndex: [5, 6, z] },
    }),
  );
const now = () => [...document.querySelectorAll("[data-now]")].map((one) => one.textContent);

describe("a layer's recording as code, from the probe tab", () => {
  beforeEach(() => {
    vi.stubGlobal("ResizeObserver", vi.fn(function () {
      return { observe: vi.fn(), unobserve: vi.fn(), disconnect: vi.fn() };
    }));
    viewer.setState({
      probePoints: [],
      probeReadout: null,
      probeInfo: [],
      dimSelections: {},
      worldSelections: {},
      layerAxisInstants: {},
      layerViewRanges: { "1": { xRange: [0, 512], yRange: [0, 512], zRange: [0, 5], scale: 1 } },
      dataLayerId: "1",
    });
  });

  it("stays open while the scene is probed, and says what holds there", () => {
    render(<ProbeMetadata />);
    expect(now()).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: "Show the recording as code" }));
    expect(now()).toContain("5 … 9 mW");
    probe(9);
    fireEvent.pointerDown(document.body);
    expect(now()).toContain("14 mW");
    probe(0);
    expect(now()).toContain("5 mW");
    probe(null);
    expect(now()).toContain("5 … 9 mW");
    fireEvent.click(screen.getByRole("button", { name: "Close the recording" }));
    expect(now()).toEqual([]);
  });
});
