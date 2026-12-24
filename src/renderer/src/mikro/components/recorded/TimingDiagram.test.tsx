// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import type { Span } from "@/mikro/lib/recording/timing";
import { TimingDiagram } from "./TimingDiagram";

it("gives two lasers of one name a line each", () => {
  const span = (part: string): Span => ({
    block: 0, parts: [part], reads: false, asked: false, role: null, routine: null, light: { part, nm: null }, start: 0, end: 1,
  });
  render(<TimingDiagram turn="pixel" channels={null} spans={[span("pump"), span("stokes")]} names={new Map([["pump", "CRS"], ["stokes", "CRS"]])} />);
  expect(screen.getAllByTitle("CRS")).toHaveLength(2);
  expect(screen.getByText("Timing of one pixel")).toBeTruthy();
});

it("stripes a pulse that was only assumed, and says why", () => {
  const span: Span = {
    block: 0, parts: ["sted"], reads: false, asked: false, role: null, routine: null, light: { part: "sted", nm: 640 }, start: 0, end: 1,
  };
  const { container } = render(
    <TimingDiagram turn={null} channels={null} spans={[span, { ...span, block: 1, parts: ["pump"], assumed: "a data sheet" }]} names={new Map()} />,
  );
  expect(screen.getByText("Timing of the recording")).toBeTruthy();
  const striped = container.querySelectorAll("[data-assumed]");
  expect(striped).toHaveLength(1);
  expect(striped[0].getAttribute("title")).toContain("assumed: a data sheet");
});

it("says how long the read that was asked about took, and of what the whole is", () => {
  const bar = (block: number, part: string, from: number, to: number, more: Partial<Span> = {}): Span => ({
    block, parts: [part], reads: false, asked: false, role: null, routine: null, light: null, start: from, end: to, ...more,
  });
  const spans = [
    bar(0, "led-390", 0, 0.07, { light: { part: "led-390", nm: 390 } }),
    bar(1, "led-475", 0.147, 0.347, { light: { part: "led-475", nm: 475.4 } }),
    bar(2, "camera", 0, 0.07, { reads: true, asked: true }),
    bar(3, "camera", 0.147, 0.347, { reads: true }),
  ];
  const names = new Map([["led-390", "LED"], ["led-475", "LED"], ["camera", "Camera"]]);
  const { rerender } = render(<TimingDiagram turn={null} channels="all 2 channels" spans={spans} names={names} />);
  expect(screen.getByText("Timing of all 2 channels")).toBeTruthy();
  expect(screen.getByTitle("LED 390 nm")).toBeTruthy();
  expect(screen.getByTitle("LED 475 nm")).toBeTruthy();
  expect(screen.getAllByText("70 ms")).toHaveLength(1);
  rerender(<TimingDiagram turn="frame" channels="all 2 channels" spans={spans} names={names} />);
  expect(screen.getByText("Timing of one frame, all 2 channels")).toBeTruthy();
});
