// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { type DyeSpectrum, spanOf } from "../../lib/fluorophores/spectrum";
import { SpectrumPlot } from "./SpectrumPlot";

afterEach(cleanup);

const dye = (more: Partial<DyeSpectrum> = {}): DyeSpectrum => ({
  id: "a",
  label: "Alexa 488",
  excitation: [[250, 0.3], [420, 0], [495, 1], [540, 0]],
  emission: [[490, 0], [519, 1], [640, 0.02], [700, 0]],
  peaks: { excitation: 495, emission: 519 },
  ...more,
});
const light = (nm: number, photons = 1) => ({ lit: [{ name: `${nm} nm laser`, nm, bands: [], photons }], seen: [{ min: 500, max: 550 }] });
const parts = (container: HTMLElement) => [...container.querySelectorAll("[data-part]")].map((one) => one.getAttribute("data-part"));

describe("SpectrumPlot", () => {
  it("spans the curves where there is something of them, and the light", () => {
    expect(spanOf([dye()], light(488))).toEqual({ from: 468, to: 660 });
    // Two photons of 920 nm excite like one of 460.
    expect(spanOf([dye()], light(920, 2))).toEqual({ from: 440, to: 660 });
    expect(spanOf([], null)).toBeNull();
  });

  it("draws both curves with the laser and the window on them", () => {
    const { container } = render(<SpectrumPlot dyes={[dye()]} light={light(488)} />);
    expect(parts(container)).toEqual(["window", "emission", "excitation", "lit"]);
  });

  it("marks only the peaks where the curves are not on record", () => {
    const { container } = render(<SpectrumPlot dyes={[dye({ excitation: [], emission: [] })]} light={null} />);
    expect(parts(container)).toEqual(["peak", "peak"]);
  });
});
