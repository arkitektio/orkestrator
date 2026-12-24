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
