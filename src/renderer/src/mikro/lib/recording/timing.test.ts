import { expect, it } from "vitest";
import { recordingAt } from "./recordingAt";
import { hold, loop, of, read, recording } from "./testing";
import { cycleOf } from "./timing";

it("shows a source's pulses where they are said, not that its power was held around them", () => {
  const pulse = (part: string, at: string, duration: string) => hold([of("LASER", part)], { at, duration });
  const [{ readout }] = recordingAt(
    {
      axisNames: ["y", "x"],
      shape: [4, 4],
      recording: recording(
        hold([of("LASER", "excite", { intensity: 0.03 }), of("LASER", "deplete", { intensity: 0.9 }), of("LASER", "steady", { intensity: 1 })], {}, [
          loop([], [
            pulse("excite", "-200 picosecond", "100 picosecond"),
            pulse("deplete", "0 second", "1 nanosecond"),
            read("apd", { at: "1 nanosecond", duration: "6 nanosecond" }),
          ], { name: "pulse" }),
        ]),
      ),
    },
    {},
  );
  const bars = cycleOf(readout!, {}, false)!.map(({ parts, start, end }) => [parts[0], Math.round(start * 1e12), Math.round(end * 1e12)]);
  expect(bars).toEqual([
    ["steady", -200, 7000],
    ["excite", -200, -100],
    ["deplete", 0, 1000],
    ["apd", 1000, 7000],
  ]);
});
