// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import type { Bar } from "@/mikro/lib/recording/flame";
import { FlameButton, FlameGraph } from "./FlameGraph";

const bar = (block: number, more: Partial<Bar> = {}): Bar => ({
  block, turn: null, turns: 1, total: 1, one: 1, parts: [], light: null, reads: false, routine: null, assumed: null,
  asked: false, alongside: 0, follows: false, start: 0, share: 1, below: [], ...more,
});
const names = new Map([["camera", "Camera"]]);
const reading = bar(2, { parts: ["camera"], reads: true, asked: true, total: 1, share: 0.5 });
const line = bar(1, { turn: "line", turns: 512, total: 2, one: 2 / 512, share: 0.2, below: [reading] });
const flame = { total: 10, recorded: 1, bars: [bar(0, { turn: "frame", turns: 5, total: 10, one: 2, below: [line] })] };

it("looks into a bar that is clicked, and back out", () => {
  render(<FlameGraph flame={flame} names={names} />);
  expect(screen.getByText("10 s, recording for 10 % of it")).toBeTruthy();
  const found = () => screen.getByRole("button", { name: /^line × 512 · 2 s in all, 20 % · 3.90625 ms each/ });
  expect(found().style.width).toBe("20%");
  fireEvent.click(found());
  expect(screen.getByRole("button", { name: /^Camera/ }).style.width).toBe("50%");
  fireEvent.click(screen.getByText("all of it"));
  expect(found().style.width).toBe("20%");
});

it("has no button where the file says too little", () => {
  const timing = { turn: null, channels: null, spans: [] };
  const { rerender } = render(<FlameButton timing={{ ...timing, flame: () => null }} names={names} />);
  expect(screen.queryByRole("button")).toBeNull();
  rerender(<FlameButton timing={{ ...timing, flame: () => flame }} names={names} />);
  fireEvent.click(screen.getByRole("button", { name: "Show where the time went" }));
  expect(screen.getByText("Where the time went")).toBeTruthy();
});
