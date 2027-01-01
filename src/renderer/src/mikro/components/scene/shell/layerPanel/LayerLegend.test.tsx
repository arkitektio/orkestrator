// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ColorMap } from "@/mikro/api/graphql";
import type { LayerState } from "../../platform/model/layerModel";
import { LayerLegend } from "./LayerLegend";

const state = vi.hoisted(() => ({ channels: [] as object[], light: null as string | null }));

vi.mock("@/mikro/api/graphql", async (original) => ({
  ...(await original<object>()),
  useChannelLabellingQuery: () => ({ data: { channelLabelling: { entities: [], dyes: [], channels: state.channels } } }),
  useKindCurvesQuery: () => ({}),
  useCreateClassMentionMutation: () => [vi.fn()],
  useEnsureEntityKindMutation: () => [vi.fn()],
}));
vi.mock("@/mikro/api/funcs", () => ({ useMikro: () => ({}) }));
vi.mock("@/mikro/lib/recording/useRecording", () => ({ useDatasetRecording: () => undefined }));
vi.mock("@/mikro/lib/fluorophores/channelName", () => ({ lightText: () => state.light }));

const kind = (label: string) => ({ id: label, key: label, label });
const reading = (index: number, more: object = {}) => ({ index, name: `Ch ${index}`, shows: [], fluorophores: [], candidates: [], conflict: null, ...more });
const stained = (target: string, dye: string) => ({ shows: [{ kind: kind(target), via: kind(dye), path: [kind(dye), kind(`anti-${target}`)], events: [] }] });
const node = (index: number) => ({
  type: "channel", intensityAxis: "c", intensityIndex: index, label: null, visible: true, transfer: { colormap: ColorMap.Intensity, color: [0, 1, 0] },
});
const layer = (indices: number[], more: object = {}) =>
  ({
    __typename: "ImageLayer", visible: true, sourceSlices: [], phasors: [], channels: indices.map(node),
    lens: { activeAnchors: [], dataset: { id: "d", name: "scan" } }, ...more,
  }) as unknown as LayerState;

beforeEach(() => {
  state.light = "488 nm → 500–550 nm";
  state.channels = [reading(0, stained("NeuN", "Alexa 488")), reading(1, stained("MAP2", "Alexa 568"))];
});
afterEach(cleanup);

describe("LayerLegend", () => {
  it("says the target before the light, also of a hidden layer", () => {
    const { container } = render(<LayerLegend layer={layer([0], { visible: false })} label="Ch 0" />);
    expect(container.textContent).toBe("NeuN · 488 nm → 500–550 nm");
  });

  it("adds what shows the target by the short names somebody gave", () => {
    const [dye, stain] = [{ ...kind("Alexa Fluor 488"), shortLabel: "AF488" }, { ...kind("rabbit anti-NeuN"), shortLabel: "αNeuN" }];
    const plain = { ...kind("goat anti-rabbit"), shortLabel: "goat anti-rabbit" };
    state.light = null;
    state.channels = [reading(0, { shows: [{ kind: kind("NeuN"), via: dye, path: [dye, plain, stain], events: [] }] })];
    expect(render(<LayerLegend layer={layer([0])} label="Ch 0" />).container.textContent).toBe("NeuN (αNeuN · AF488)");
    cleanup();
    expect(render(<LayerLegend layer={layer([0])} label="NeuN" />).container.textContent).toBe("AF488");
  });

  it("says the dye, not the unit, where the values are how much signal there was", () => {
    const counted = layer([0], { lens: { activeAnchors: [{ id: "a", coordinates: {}, meaning: { quantity: "SIGNAL", unit: "photon" } }], dataset: { id: "d", name: "scan" } } });
    expect(render(<LayerLegend layer={counted} label="Ch 0" />).container.textContent).toContain("NeuN");
  });

  it("says the dye where the layer is called by its target", () => {
    const { container } = render(<LayerLegend layer={layer([0])} label="NeuN" />);
    expect(container.textContent).toBe("Alexa 488 · 488 nm → 500–550 nm");
  });

  it("names every channel of a layer with several", () => {
    const { container } = render(<LayerLegend layer={layer([0, 1])} label="scan" />);
    expect(container.textContent).toBe("NeuNMAP2");
  });

  it("asks where mikro cannot settle it, and is empty where nothing is known", () => {
    state.light = null;
    state.channels = [reading(0, { candidates: [kind("DAPI")] }), reading(1)];
    const { container } = render(<LayerLegend layer={layer([0])} label="Ch 0" />);
    expect(container.textContent).toBe("Which dye ?");
    cleanup();
    expect(render(<LayerLegend layer={layer([1])} label="Ch 1" />).container.textContent).toBe("");
  });

  const scan = (anchor: object, clim: [number, number] = [-160, 240]) => {
    const drawn = { ...node(0), transfer: { climMin: clim[0], climMax: clim[1], gamma: 1, colormap: null, color: [255, 255, 255], colorStops: null, stops: null, invert: null } };
    return layer([], { channels: [drawn], lens: { activeAnchors: [{ id: "a", coordinates: {}, ...anchor }], dataset: { id: "d", name: "scan" } } });
  };
  const contrast = (more: object) => ({
    weighting: null, undecided: null, suppressed: [], tubeVoltage: null, echoTime: null, repetitionTime: null, inversionTime: null, flipAngle: null, bValue: null, ...more,
  });

  it("says what a CT's values are, and on hover the grey each tissue is drawn in", async () => {
    const ct = scan({ meaning: { quantity: "ATTENUATION", unit: "HU" }, contrast: contrast({ weighting: "ATTENUATION", tubeVoltage: "120 kV" }) });
    const { container } = render(<LayerLegend layer={ct} label="scan" />);
    expect(container.textContent).toBe("Attenuation, HU · 120 kV");
    fireEvent.pointerEnter(screen.getByText("Attenuation, HU").parentElement!, { pointerType: "mouse" });
    const greys = [...(await screen.findByText("Soft tissue")).closest("ul")!.querySelectorAll<HTMLElement>("[data-part=swatch]")].map((one) => one.style.background);
    // The soft tissue window: air black, water 40 %, soft tissue half, bone white.
    expect(greys).toEqual(["rgb(0, 0, 0)", "rgb(38, 38, 38)", "rgb(102, 102, 102)", "rgb(128, 128, 128)", "rgb(255, 255, 255)"]);
  });

  it("reads what is said of a scan's only channel or time point, which nobody slices", () => {
    const ct = scan({ coordinates: { c: 0, t: 0 }, meaning: { quantity: "ATTENUATION", unit: "HU" } });
    const of = (frames: number) => ({ ...ct, lens: { ...ct.lens, slices: [], dataset: { ...ct.lens.dataset, axisNames: ["t", "c", "y", "x"], shape: [frames, 1, 9, 9] } } }) as LayerState;
    expect(render(<LayerLegend layer={of(1)} label="scan" />).container.textContent).toBe("Attenuation, HU");
    cleanup();
    // Said of one time point of many, it is not said of the scan.
    expect(render(<LayerLegend layer={of(5)} label="scan" />).container.textContent).not.toContain("HU");
  });

  it("claims no tissue of a CT not said to be in Hounsfield units", async () => {
    render(<LayerLegend layer={scan({ contrast: contrast({ weighting: "ATTENUATION", tubeVoltage: "120 kV" }) })} label="scan" />);
    fireEvent.pointerEnter(screen.getByText("Attenuation").parentElement!, { pointerType: "mouse" });
    expect(await screen.findByText("Tube voltage")).toBeTruthy();
    expect(screen.queryByText("Bone")).toBeNull();
  });

  it("says why an MR image's weighting is not clear", async () => {
    render(<LayerLegend layer={scan({ contrast: contrast({ undecided: "No echo time on record" }) })} label="scan" />);
    fireEvent.pointerEnter(screen.getByText("Weighting unclear").parentElement!, { pointerType: "mouse" });
    expect(await screen.findByText("No echo time on record")).toBeTruthy();
  });

  it("unfolds on hover, and a click in the card does not reach the row", async () => {
    const onRow = vi.fn();
    render(<div onClick={onRow}><LayerLegend layer={layer([0])} label="Ch 0" /></div>);
    fireEvent.pointerEnter(screen.getByText("NeuN").parentElement!, { pointerType: "mouse" });
    fireEvent.click(await screen.findByText("anti-NeuN"));
    expect(onRow).not.toHaveBeenCalled();
  });
});
