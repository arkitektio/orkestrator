// @vitest-environment jsdom
import { TooltipProvider } from "@/core/ui/tooltip";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { KnownBy } from "@/mikro/api/graphql";
import type { RecordedLike } from "@/mikro/lib/recording/recordingAt";
import { hold, of, read, recording } from "@/mikro/lib/recording/testing";

vi.mock("@/mikro/lib/recording/useRecording", async () => {
  const { recordingAt } = await import("@/mikro/lib/recording/recordingAt");
  return { useRecordingAt: (dataset: RecordedLike, at: Record<string, number>[]) => at.map((one) => recordingAt(dataset, one)) };
});

vi.mock("@/core/dialogs/registry", () => ({ useDialog: () => ({ openDialog: () => {} }) }));

import { CONFOCAL } from "./recorded.fixtures";
import { RecordedBoxes } from "./RecordedBoxes";
import { wholePositions } from "./recordedGroups";

afterEach(cleanup);

const words = () => document.body.textContent ?? "";
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));

it("tells about one channel at a time, by its picture, and the rest where asked", () => {
  render(
    <TooltipProvider>
      <RecordedBoxes dataset={CONFOCAL} positions={wholePositions(CONFOCAL)} />
    </TooltipProvider>,
  );
  expect(document.querySelectorAll("[data-lightpath]")).toHaveLength(1);
  expect(words()).not.toContain("Recorded");
  press("As text");
  expect(words()).toContain("Recorded");
  const first = words();
  press("channel 1");
  expect(document.querySelectorAll("[data-lightpath]")).toHaveLength(1);
  // Still open, about the other channel.
  expect(words()).toContain("Recorded");
  expect(words()).not.toBe(first);
});

it("marks what was assumed, and says why on hover", () => {
  const guess = (quantity: string, reason: string) =>
    ({ __typename: "ConstantValue", quantity, knownBy: KnownBy.Assumed, reason }) as const;
  const dataset: RecordedLike = {
    axisNames: ["y", "x"],
    shape: [4, 4],
    recordedWith: {
      elements: [
        {
          id: "sted",
          kind: "LASER",
          nominal: {
            pulseWidth: "650 ps",
            basis: [{ of: "pulse_width", knownBy: KnownBy.Assumed, reason: "an application note" }],
          },
        },
      ],
    },
    recording: recording(
      hold([of("LASER", "sted", { power: guess("5 milliwatt", "the usual") })], { duration: guess("650 picosecond", "a data sheet") }, [
        read("camera"),
      ]),
    ),
  };
  render(<RecordedBoxes dataset={dataset} positions={[{ reading: null, channel: null, label: null, at: {} }]} />);
  press("As text");
  expect(screen.getByTitle("the usual").textContent).toContain("assumed");
  expect(screen.getByTitle("a data sheet").textContent).toContain("for 650 ps, assumed");
});
