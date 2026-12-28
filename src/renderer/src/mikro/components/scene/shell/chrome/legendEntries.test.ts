import { describe, expect, it } from "vitest";
import { ColorMap } from "@/mikro/api/graphql";
import type { LayerState } from "../../platform/model/layerModel";
import { cascadesOf, dyesOf, legendEntries, legendText } from "./legendEntries";

const node = (index: number, label: string | null, color: number[], more: object = {}) => ({
  type: "channel",
  intensityAxis: "c",
  intensityIndex: index,
  label,
  visible: true,
  transfer: { colormap: ColorMap.Intensity, color },
  ...more,
});
const layer = (channels: object[], more: object = {}) =>
  ({ __typename: "ImageLayer", visible: true, lens: { dataset: { id: "d", name: "scan.nd2" } }, channels, phasors: [], ...more }) as unknown as LayerState;

describe("legendEntries", () => {
  it("has a line per channel drawn, the same one once, and none that is hidden", () => {
    const green = node(0, "Alexa 488", [0, 1, 0]);
    const entries = legendEntries([
      layer([green, node(1, "scan.nd2", [1, 0, 0]), node(2, "off", [0, 0, 1], { visible: false })]),
      layer([green]),
      layer([node(3, "hidden", [1, 1, 1])], { visible: false }),
    ]);
    // Called by its dataset, it has no name of its own.
    expect(entries.map(({ channel, name }) => [channel, name])).toEqual([[0, "Alexa 488"], [1, null]]);
  });

  it("leaves out masks and RGB pictures", () => {
    const channels = [node(0, "Red", [1, 0, 0])];
    expect(legendEntries([layer([], { __typename: "LabelLayer" }), layer(channels, { __typename: "RgbLayer" })])).toEqual([]);
  });
});

describe("legendText", () => {
  const kind = (label: string) => ({ id: label, key: label, label });
  const reading = (more: object) => ({ index: 2, name: null, shows: [], fluorophores: [], candidates: [], conflict: null, ...more }) as unknown as Parameters<typeof legendText>[0];

  const secondary = ["Alexa 488", "goat anti-rabbit"].map(kind);
  const neun = { kind: kind("NeuN"), via: kind("Alexa 488"), path: [...secondary, kind("rabbit anti-NeuN")] };
  const igg = { kind: kind("rabbit IgG"), via: kind("Alexa 488"), path: secondary };

  it("says only the target at the end of the chain, and unfolds it down to the dye", () => {
    const stained = reading({ shows: [igg, neun], fluorophores: [{ kind: kind("Alexa 488"), onSample: true, reason: "488 nm excites it" }] });
    expect(legendText(stained, "Ch 1")).toBe("NeuN");
    expect(cascadesOf(stained).map((steps) => steps.map(({ label }) => label))).toEqual([["NeuN", "rabbit anti-NeuN", "goat anti-rabbit", "Alexa 488"]]);
    expect(dyesOf(stained)).toEqual([{ id: "Alexa 488", label: "Alexa 488", reason: "488 nm excites it" }]);
  });

  it("says both targets of one secondary", () => {
    const map2 = { ...neun, kind: kind("MAP2"), path: [...secondary, kind("rabbit anti-MAP2")] };
    expect(legendText(reading({ shows: [neun, igg, map2] }), null)).toBe("NeuN, MAP2");
  });

  it("falls back to the dye on the sample, then to what the channel is called", () => {
    const dye = (onSample: boolean) => reading({ fluorophores: [{ kind: kind("EGFP"), onSample }] });
    expect(legendText(dye(true), "Ch 1")).toBe("EGFP");
    expect(legendText(dye(false), "Ch 1")).toBe("Ch 1");
    expect(legendText(undefined, null)).toBeNull();
  });

  it("has a line for a nameless channel only while somebody has to say which dye it is", () => {
    expect(legendText(reading({}), null)).toBeNull();
    expect(legendText(reading({ candidates: [kind("DAPI"), kind("Hoechst")] }), null)).toBe("Channel 2");
  });
});
