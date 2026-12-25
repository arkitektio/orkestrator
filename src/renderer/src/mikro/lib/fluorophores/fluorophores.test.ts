import { CONFOCAL } from "@/mikro/components/recorded/recorded.fixtures";
import { describe, expect, it } from "vitest";
import { namedInColumns, sampleDyes, type CarrierLike, type SampleLike, type StepLike } from "./sampleDyes";
import { channelLight, type ChannelLight } from "./channelLight";
import { lightText, workedOutName } from "./channelName";
import { matched, type ChannelLike, type DyeLike } from "./match";
import { aroundPeaks, emittedInto, excitedBy, excitedByBand } from "./spectra";

const dye = (label: string, excitation: number, emission: number): DyeLike => ({
  id: label,
  key: label,
  label,
  spectrum: aroundPeaks(excitation, emission),
});
const DAPI = dye("DAPI", 358, 461);
const A488 = dye("Alexa Fluor 488", 495, 519);
const A568 = dye("Alexa Fluor 568", 578, 603);
const A594 = dye("Alexa Fluor 594", 590, 617);

const light = (nm: number, min: number, max: number): ChannelLight => ({
  lit: [{ name: `${nm} nm laser`, nm, bands: [], photons: 1 }],
  seen: [{ min, max }],
  recorded: true,
});
const channel = (index: number, lit: ChannelLight | null, name: string | null = null): ChannelLike => ({
  index,
  name,
  light: lit,
});
const labels = (channels: ChannelLike[], dyes: DyeLike[], said?: Map<number, string[]>) =>
  matched(channels, dyes, said).map(({ shows }) => shows?.dye.label ?? null);

describe("spectra", () => {
  const spectrum = {
    excitation: [[480, 1], [490, 2], [500, 0]] as [number, number][],
    // Measured in steps of ten on one side, of twenty on the other.
    emission: [[500, 1], [510, 1], [520, 1], [540, 1]] as [number, number][],
    measured: true,
  };
  it("says how well a line excites, next to the best one", () => {
    expect(excitedBy(spectrum, 490)).toBe(1);
    expect(excitedBy(spectrum, 485)).toBe(0.75);
    expect(excitedBy(spectrum, 700)).toBe(0);
  });
  it("weighs every nanometre alike, however it was measured", () => {
    expect(emittedInto(spectrum, [{ min: 520, max: null }])).toBeCloseTo(21 / 41);
  });
  it("excites little with a window that hardly reaches the curve", () => {
    expect(excitedByBand(spectrum, { min: 495, max: 595 })).toBeLessThan(0.05);
  });
});

describe("channelLight", () => {
  it("reads a channel's laser and filter off the recording", () => {
    expect(channelLight(CONFOCAL, 0)).toEqual({
      lit: [{ name: "405 nm laser", nm: 405, bands: [], photons: 1 }],
      seen: [{ min: 425, max: 475 }],
      recorded: true,
    });
    expect(channelLight(CONFOCAL, 1)).toMatchObject({ lit: [{ nm: 561 }], seen: [{ min: 575, max: 625 }] });
  });
  it("falls back to what was written on the channel", () => {
    expect(channelLight(null, 0, { excitation: "488 nm", emission: "520 nm" })).toMatchObject({
      lit: [{ nm: 488 }],
      seen: [{ min: 495, max: 545 }],
      recorded: false,
    });
    expect(channelLight(null, 0, null)).toBeNull();
  });
});

describe("matched", () => {
  it("matches a recorded confocal", () => {
    const channels = [0, 1].map((index) => channel(index, channelLight(CONFOCAL, index)));
    expect(labels(channels, [A568, DAPI])).toEqual(["DAPI", "Alexa Fluor 568"]);
  });
  it("gives a channel what the others leave", () => {
    const channels = [channel(0, light(575, 590, 640)), channel(1, light(594, 610, 680))];
    // On its own the first is not clear.
    const [alone] = matched([channels[0]], [A568, A594]);
    expect(alone.shows).toBeNull();
    expect(alone.candidates.map(({ dye }) => dye.label)).toEqual(["Alexa Fluor 568", "Alexa Fluor 594"]);
    expect(labels(channels, [A568, A594], new Map([[1, [A594.id]]]))[0]).toBe("Alexa Fluor 568");
  });
  it("lets two channels of one colour show the same dye", () => {
    expect(labels([channel(0, light(561, 570, 620)), channel(1, light(561, 575, 630))], [A568, DAPI])).toEqual([
      "Alexa Fluor 568",
      "Alexa Fluor 568",
    ]);
  });
  it("takes DAPI at 405 nm, however little that excites it", () => {
    expect(labels([channel(0, light(405, 410, 480)), channel(1, light(488, 500, 550))], [DAPI, A488])).toEqual([
      "DAPI",
      "Alexa Fluor 488",
    ]);
  });
  it("does not take a dye that only leaks in from its own channel", () => {
    const RED = dye("STAR RED", 638, 655);
    const [leaking, own] = matched([channel(0, light(594, 605, 650)), channel(1, light(640, 650, 720))], [RED]);
    expect([leaking.shows, own.shows?.dye.label]).toEqual([null, "STAR RED"]);
  });
  it("does not force the only dye on a channel it does not fit", () => {
    const [only] = matched([channel(0, light(640, 650, 720))], [A488]);
    expect(only).toEqual({ shows: null, candidates: [] });
  });
  it("trusts a name, but only of a dye that was put on", () => {
    expect(labels([channel(0, null, "Leica/DAPI")], [DAPI, A488])).toEqual(["DAPI"]);
    expect(labels([channel(0, null, "GFP")], [DAPI, A488])).toEqual([null]);
  });
  it("says why", () => {
    const [{ shows }] = matched([channel(0, light(488, 500, 550))], [A488, DAPI]);
    expect(shows?.reason).toMatch(
      /^Alexa Fluor 488: the 488 nm laser excites it at \d+% of its best, and \d+% of its light falls into 500–550 nm \(from its peaks only\)\.$/,
    );
  });
  it("decides nothing where a dye's spectrum is unknown", () => {
    const [one] = matched([channel(0, light(488, 500, 550))], [A488, { ...DAPI, spectrum: null }]);
    expect(one.shows).toBeNull();
    expect(one.candidates).toHaveLength(2);
  });
});

describe("sampleDyes", () => {
  const glow = (label: string): CarrierLike => ({
    id: label,
    key: label,
    label,
    behaviours: [{ type: "FLUORESCES", excitation: "495 nm", emission: "519 nm" }],
  });
  const kind = (label: string, more: Partial<CarrierLike> = {}): CarrierLike => ({ id: label, key: label, label, ...more });
  const antibody = kind("goat anti-rabbit", { bears: [glow("A488")] });
  const step = (id: string, start: string, put: CarrierLike, category: StepLike["category"] = "PROCEDURE"): StepLike => ({
    id,
    category,
    start,
    participants: [
      { direction: "THROUGH", entity: { id: "slice", name: "Slice", kind: kind("Slice") } },
      { direction: "IN", entity: { id: `lot-${id}`, name: "Lot", kind: put } },
    ],
  });
  const slice = (...steps: StepLike[]): SampleLike => ({
    id: "slice",
    name: "Slice",
    kind: kind("Slice"),
    history: steps.map((event) => ({ event })),
  });
  const UNTIL = "2026-02-01T00:00:00Z";

  it("takes what a step put on before the picture, carried or not, and nothing else", () => {
    const steps = slice(
      step("1", "2026-01-01T00:00:00Z", antibody),
      step("2", "2026-01-02T00:00:00Z", glow("DAPI")),
      step("3", "2026-03-01T00:00:00Z", glow("TooLate")),
      step("4", "2026-01-03T00:00:00Z", glow("Seen"), "OCCURRENCE"),
    );
    const dyes = sampleDyes([steps], UNTIL, new Map());
    expect(dyes.map(({ label }) => label)).toEqual(["A488", "DAPI"]);
    expect(dyes[0]).toMatchObject({ putOn: [{ with: "goat anti-rabbit", event: { id: "1" } }], carriedBy: [] });
  });
  it("takes what the mouse a slice was made from carries, as its line does or of its own", () => {
    const line: SampleLike = { id: "m1", name: "Mouse 1", kind: kind("Thy1 mouse", { bears: [glow("YFP")] }), history: [] };
    const each = kind("Mouse", { behaviours: [{ type: "BEARS", attribute: "bears" }] });
    const own: SampleLike = { id: "m7", name: "Mouse 7", kind: each, attributes: { bears: ["54"] }, history: [] };
    const plain: SampleLike = { ...own, id: "m8", name: "Mouse 8", attributes: {} };
    const samples = [slice(), line, own, plain];
    expect(namedInColumns(samples, UNTIL)).toEqual(["54"]);
    const dyes = sampleDyes(samples, UNTIL, new Map(), new Map([["54", glow("GFP")]]));
    expect(dyes.map(({ label, carriedBy }) => [label, carriedBy.map(({ name }) => name)])).toEqual([
      ["YFP", ["Mouse 1"]],
      ["GFP", ["Mouse 7"]],
    ]);
  });
  it("follows DNA to the protein made from it and what that carries, whatever it needs", () => {
    const dna = (label: string, product: CarrierLike, ...needs: string[]): CarrierLike =>
      kind(label, {
        behaviours: [{ type: "ENCODES", target: { id: product.id }, needs: needs.map((id) => ({ id, label: id })) }],
        encodes: [product],
      });
    const fusion = kind("AnkG-GFP", { bears: [glow("GFP"), kind("Ankyrin-G")] });
    const each = kind("Mouse", { behaviours: [{ type: "BEARS", attribute: "bears" }] });
    const mouse = (...bears: string[]): SampleLike => ({ id: "m3", name: "Mouse 3", kind: each, attributes: { bears }, history: [] });
    const named = new Map([
      ["1", dna("AnkG-GFP DNA", fusion, "Cre")],
      ["2", dna("Camk2a-Cre", kind("Cre"))],
    ]);
    const virus = kind("AAV9", { bears: [dna("hSyn-GCaMP6f", glow("GCaMP6f"))] });
    const injected = slice(step("1", "2026-01-01T00:00:00Z", virus));

    const [gcamp, gfp] = sampleDyes([mouse("1"), injected], UNTIL, new Map(), named);
    expect(gfp).toMatchObject({
      label: "GFP",
      carriedBy: [{ name: "Mouse 3", made: { dna: "AnkG-GFP DNA", protein: "AnkG-GFP", missing: ["Cre"] } }],
    });
    expect(gcamp).toMatchObject({ label: "GCaMP6f", putOn: [{ with: "AAV9", made: { dna: "hSyn-GCaMP6f", missing: [] } }] });
    // Its other DNA makes the Cre.
    const [both] = sampleDyes([mouse("1", "2")], UNTIL, new Map(), named);
    expect(both.carriedBy[0].made?.missing).toEqual([]);
  });
  it("uses the whole spectrum once it was fetched", () => {
    const dapi = { ...glow("DAPI"), identifiers: [{ source: "FPBASE" as const, accession: "dye/dapi-default" }] };
    const whole = { accession: "dye/dapi-default", name: "DAPI", excitation: [], emission: [] };
    const steps = slice(step("1", "2026-01-01T00:00:00Z", dapi));
    const [before] = sampleDyes([steps], UNTIL, new Map());
    const [after] = sampleDyes([steps], UNTIL, new Map([[whole.accession, whole]]));
    expect([before.spectrum?.measured, after.spectrum?.measured]).toEqual([false, true]);
  });
});

describe("what a channel is called", () => {
  it("names the light it was recorded with, and the sample's dye before it", () => {
    expect(workedOutName([], light(488, 500, 550))).toBe("488 nm → 500–550 nm");
    expect(workedOutName(["EGFP"], light(488, 500, 550))).toBe("EGFP · 488 nm → 500–550 nm");
    expect(workedOutName(["EGFP"], null)).toBe("EGFP");
    expect(workedOutName([], null)).toBeNull();
  });
  it("says what is known where that is not all", () => {
    const { lit, seen, recorded } = light(920, 500, 550);
    expect(lightText({ lit: [{ ...lit![0], photons: 2 }], seen: null, recorded })).toBe("two-photon 920 nm");
    expect(lightText({ lit: null, seen, recorded })).toBe("seen at 500–550 nm");
    expect(lightText({ lit: [lit![0], { ...lit![0], nm: 405 }], seen: [{ min: 650, max: null }], recorded })).toBe(
      "920 nm + 405 nm → above 650 nm",
    );
  });
});
