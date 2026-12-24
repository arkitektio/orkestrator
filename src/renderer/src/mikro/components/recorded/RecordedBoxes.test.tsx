// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { KnownBy } from "@/mikro/api/graphql";
import type { RecordedLike } from "@/mikro/lib/recording/recordingAt";
import { hold, of, read, recording } from "@/mikro/lib/recording/testing";

vi.mock("@/mikro/lib/recording/useRecording", async () => {
  const { recordingAt } = await import("@/mikro/lib/recording/recordingAt");
  return { useRecordingAt: (dataset: RecordedLike, at: Record<string, number>[]) => at.map((one) => recordingAt(dataset, one)) };
});

import { RecordedBoxes } from "./RecordedBoxes";

it("marks what was assumed, and says why on hover", () => {
  const guess = (quantity: string, reason: string) =>
    ({ __typename: "ConstantValue", quantity, knownBy: KnownBy.Assumed, reason }) as const;
  const dataset: RecordedLike = {
    axisNames: ["y", "x"],
    shape: [4, 4],
    recordedWith: {
      lightPath: {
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
    },
    recording: recording(
      hold([of("LASER", "sted", { power: guess("5 milliwatt", "the usual") })], { duration: guess("650 picosecond", "a data sheet") }, [
        read("camera"),
      ]),
    ),
  };
  render(<RecordedBoxes dataset={dataset} positions={[{ reading: null, channel: null, label: null, at: {} }]} />);
  expect(screen.getByTitle("the usual").textContent).toContain("assumed");
  expect(screen.getByTitle("a data sheet").textContent).toContain("for 650 ps, assumed");
});
