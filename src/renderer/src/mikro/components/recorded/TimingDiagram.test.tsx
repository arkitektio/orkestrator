// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import type { Span } from "@/mikro/lib/recording/timing";
import { TimingDiagram } from "./TimingDiagram";

it("gives two lasers of one name a line each", () => {
  const span = (part: string): Span => ({
    block: 0, parts: [part], reads: false, asked: false, role: null, routine: null, light: { part, nm: null }, start: 0, end: 1,
  });
  render(<TimingDiagram spans={[span("pump"), span("stokes")]} names={new Map([["pump", "CRS"], ["stokes", "CRS"]])} />);
  expect(screen.getAllByTitle("CRS")).toHaveLength(2);
});

it("stripes a pulse that was only assumed, and says why", () => {
  const span: Span = {
    block: 0, parts: ["sted"], reads: false, asked: false, role: null, routine: null, light: { part: "sted", nm: 640 }, start: 0, end: 1,
  };
  const { container } = render(
    <TimingDiagram spans={[span, { ...span, block: 1, parts: ["pump"], assumed: "a data sheet" }]} names={new Map()} />,
  );
  const striped = container.querySelectorAll("[data-assumed]");
  expect(striped).toHaveLength(1);
  expect(striped[0].getAttribute("title")).toContain("assumed: a data sheet");
});
