// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/mikro/api/funcs", async (original) => ({
  ...(await original<typeof import("@/mikro/api/funcs")>()),
  useMikro: () => ({}),
}));
vi.mock("@/mikro/lib/attributes/AttributeServiceProvider", () => ({ useAttributeServiceOrNull: () => null }));

import { CONFOCAL } from "./recorded.fixtures";
import { RecordingPlan, type PlanView } from "./RecordingPlan";

const at = (id: string, z: number): PlanView => ({ id, name: id, view: { c: { only: [0] }, z: { only: [z] } } });
const SCREEN: PlanView = { id: "screen", name: "On screen", view: { c: { only: [0] } } };
const now = (container: HTMLElement) => [...container.querySelectorAll("[data-now]")].map((one) => one.textContent);

describe("RecordingPlan", () => {
  it("follows the probe, and says what is on screen once it has gone", () => {
    const { container, rerender } = render(<RecordingPlan dataset={CONFOCAL} views={[at("live", 0), SCREEN]} />);
    expect(now(container)).toContain("5 mW");
    rerender(<RecordingPlan dataset={CONFOCAL} views={[at("live", 9), SCREEN]} />);
    expect(now(container)).toContain("14 mW");
    rerender(<RecordingPlan dataset={CONFOCAL} views={[SCREEN]} />);
    expect(now(container)).toContain("5 … 14 mW");
  });

  it("stays with a point that was asked for while the probe moves", () => {
    const { container, rerender } = render(<RecordingPlan dataset={CONFOCAL} views={[at("live", 0), at("1", 9), SCREEN]} />);
    fireEvent.click(screen.getByRole("button", { name: "1" }));
    rerender(<RecordingPlan dataset={CONFOCAL} views={[at("live", 3), at("1", 9), SCREEN]} />);
    expect(now(container)).toContain("14 mW");
  });
});
