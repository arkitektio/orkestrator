// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ColorMap } from "@/mikro/api/graphql";
import type { LayerState } from "../../platform/model/layerModel";
import { LayerLegend } from "./LayerLegend";

const state = vi.hoisted(() => ({ channels: [] as object[], light: null as string | null }));

vi.mock("@/mikro/api/graphql", async (original) => ({
  ...(await original<object>()),
  useChannelLabellingQuery: () => ({ data: { channelLabelling: { channels: state.channels } } }),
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

  it("unfolds on hover, and a click in the card does not reach the row", async () => {
    const onRow = vi.fn();
    render(<div onClick={onRow}><LayerLegend layer={layer([0])} label="Ch 0" /></div>);
    fireEvent.pointerEnter(screen.getByText("NeuN").parentElement!, { pointerType: "mouse" });
    fireEvent.click(await screen.findByText("anti-NeuN"));
    expect(onRow).not.toHaveBeenCalled();
  });
});
