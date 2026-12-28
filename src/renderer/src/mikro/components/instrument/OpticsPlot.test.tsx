// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { CurveKind, type DetailPartFragment } from "@/mikro/api/graphql";
import { OpticsPlot } from "./OpticsPlot";

afterEach(cleanup);
const optics = (over: object) => ({ surfaces: [], ...over }) as DetailPartFragment["optics"];

describe("OpticsPlot", () => {
  it("draws only the curves that were given, an open end reaching the edge", () => {
    const { container } = render(
      <OpticsPlot optics={optics({ transmission: { kind: CurveKind.LongPass, edge: "500 nm" }, emission: { kind: CurveKind.Table, points: [{ wavelength: "510 nm", value: 0 }, { wavelength: "530 nm", value: 1 }] } })} />,
    );
    expect([...container.querySelectorAll("[data-curve]")].map((one) => one.getAttribute("data-curve"))).toEqual(["transmission", "emission"]);
    const rect = container.querySelector("rect")!;
    expect(Number(rect.getAttribute("x")) + Number(rect.getAttribute("width"))).toBeCloseTo(640);
    expect(container.innerHTML).not.toContain("NaN");
  });

  it("is nothing for a part nobody described", () => {
    expect(render(<OpticsPlot optics={null} />).container.innerHTML).toBe("");
    expect(render(<OpticsPlot optics={optics({ transmission: { kind: CurveKind.Table, points: [] } })} />).container.innerHTML).toBe("");
  });
});
