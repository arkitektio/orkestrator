import { CONFOCAL } from "@/mikro/components/recorded/recorded.fixtures";
import { describe, expect, it } from "vitest";
import { channelLight, type ChannelLight } from "./channelLight";
import { lightText } from "./channelName";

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

describe("lightText", () => {
  it("names what lit it and what was let through", () => {
    expect(lightText(light(488, 500, 550))).toBe("488 nm → 500–550 nm");
    expect(lightText(null)).toBeNull();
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
