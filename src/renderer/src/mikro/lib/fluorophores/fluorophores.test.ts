import { CONFOCAL } from "@/mikro/components/recorded/recorded.fixtures";
import { describe, expect, it } from "vitest";
import { namedInColumns, sampleDyes, type CarrierLike, type SampleLike, type StepLike } from "./sampleDyes";
import { channelLight, type ChannelLight } from "./channelLight";
import { lightText, workedOutName } from "./channelName";

const light = (nm: number, min: number, max: number): ChannelLight => ({
  lit: [{ name: `${nm} nm laser`, nm, bands: [], photons: 1 }],
  seen: [{ min, max }],
});
describe("channelLight", () => {
  it("reads a channel's laser and filter off the recording", () => {
    expect(channelLight(CONFOCAL, 0)).toEqual({
      lit: [{ name: "405 nm laser", nm: 405, bands: [], photons: 1 }],
      seen: [{ min: 425, max: 475 }],
    });
    expect(channelLight(CONFOCAL, 1)).toMatchObject({ lit: [{ nm: 561 }], seen: [{ min: 575, max: 625 }] });
  });
  it("says nothing without a recording", () => {
    expect(channelLight(null, 0)).toBeNull();
  });
});

describe("sampleDyes", () => {
  const glow = (label: string): CarrierLike => ({
    id: label,
    key: label,
    label,
    behaviours: [{ type: "FLUORESCES" }],
  });
  const kind = (label: string, more: Partial<CarrierLike> = {}): CarrierLike => ({ id: label, key: label, label, ...more });
  const antibody = kind("goat anti-rabbit", { bears: [glow("A488")] });
  const step = (id: string, start: string, put: CarrierLike, category: StepLike["category"] = "PROCEDURE", lot = true): StepLike => ({
    id,
    category,
    start,
    participants: [
      { direction: "THROUGH", kind: kind("Slice"), entity: { id: "slice", name: "Slice" } },
      { direction: "IN", kind: put, entity: lot ? { id: `lot-${id}`, name: "Lot" } : null },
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
      // Nobody knows which lot: its kind is enough.
      step("2", "2026-01-02T00:00:00Z", glow("DAPI"), "PROCEDURE", false),
      step("3", "2026-03-01T00:00:00Z", glow("TooLate")),
      step("4", "2026-01-03T00:00:00Z", glow("Seen"), "OCCURRENCE"),
    );
    const dyes = sampleDyes([steps], UNTIL);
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
    const dyes = sampleDyes(samples, UNTIL, new Map([["54", glow("GFP")]]));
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

    const [gcamp, gfp] = sampleDyes([mouse("1"), injected], UNTIL, named);
    expect(gfp).toMatchObject({
      label: "GFP",
      carriedBy: [{ name: "Mouse 3", made: { dna: "AnkG-GFP DNA", protein: "AnkG-GFP", missing: ["Cre"] } }],
    });
    expect(gcamp).toMatchObject({ label: "GCaMP6f", putOn: [{ with: "AAV9", made: { dna: "hSyn-GCaMP6f", missing: [] } }] });
    // Its other DNA makes the Cre.
    const [both] = sampleDyes([mouse("1", "2")], UNTIL, named);
    expect(both.carriedBy[0].made?.missing).toEqual([]);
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
