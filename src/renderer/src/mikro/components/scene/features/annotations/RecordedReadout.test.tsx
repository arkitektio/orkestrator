// @vitest-environment jsdom
import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { KnownBy } from "@/mikro/api/graphql";
import type { RecordedLike } from "@/mikro/lib/recording/recordingAt";
import { hold, loop, of, ramp, read, recording } from "@/mikro/lib/recording/testing";
import type { LayerState } from "../../platform/stores/sceneStore";

const query = vi.fn();
const readElement = vi.fn();
const client = { query };
const service = { readElement };
vi.mock("@/mikro/api/funcs", async (original) => ({
  ...(await original<typeof import("@/mikro/api/funcs")>()),
  useMikro: () => client,
}));
vi.mock("@/mikro/lib/attributes/AttributeServiceProvider", () => ({
  useAttributeServiceOrNull: () => service,
}));

import { RecordedReadout } from "./RecordedReadout";

const layer = {
  id: "1",
  intensityAxis: "c",
  phasorAxis: null,
  channels: [{ intensityIndex: 0, visible: true }],
  phasors: [],
  renderAxes: { x: "x", y: "y", z: "z" },
  lens: {
    slices: [],
    dataset: {
      id: "3",
      axisNames: ["c", "z", "y", "x"],
      dataArrays: [{ level: 0, shape: [1, 3, 8, 8] }],
    },
  },
} as unknown as LayerState;

const dataset: RecordedLike = {
  axisNames: ["c", "z", "y", "x"],
  shape: [1, 3, 8, 8],
  recording: recording(
    loop(
      ["z"],
      [
        hold(
          [
            of("LASER", "laser", {
              power: { ...ramp("z", "5 milliwatt", { stop: "15 milliwatt" }), knownBy: KnownBy.Set },
            }),
            of("STAGE", "stage", {
              temperature: {
                __typename: "LookupValue",
                dataset: "7",
                axes: ["x", "y"],
                unit: "degree_Celsius",
                low: 36,
                high: 38,
              },
            }),
          ],
          {},
          [read("camera")],
        ),
      ],
    ),
  ),
};

const text = () => document.body.textContent ?? "";

describe("RecordedReadout", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
    query.mockReset().mockResolvedValue({
      data: {
        arrayDataset: {
          // Its own axis order, not the one the setting names them in.
          axisNames: ["y", "x"],
          dataArrays: [
            { level: 1, store: { id: "small" } },
            { level: 0, store: { id: "full" } },
          ],
        },
      },
    });
    readElement.mockReset().mockResolvedValue(37.25);
  });

  it("says what holds at a probed place, reading only the number an array holds", async () => {
    const place = { id: "live", name: "live", color: "red" };
    const looks = [{ layer, place, coords: { z: 1, y: 2, x: 5 }, dimSelections: {} }];
    render(
      <RecordedReadout dataset={dataset} looks={looks} caption={(held) => <i>{held.map((look) => look.place?.name)}</i>} />,
    );
    expect(text()).toContain("10 mW · set");
    expect(screen.getAllByText("live").length).toBeGreaterThan(0);
    await waitFor(() => expect(text()).toContain("37.25 °C"));
    expect(readElement).toHaveBeenCalledTimes(1);
    expect(readElement).toHaveBeenCalledWith({ id: "full" }, [2, 5]);
  });

  it("names the axes that are open while nothing is probed, and reads nothing", () => {
    render(<RecordedReadout dataset={dataset} looks={[{ layer, place: null, coords: null, dimSelections: {} }]} />);
    expect(text()).toContain("varies along z");
    expect(text()).toContain("varies along x, y");
    expect(query).not.toHaveBeenCalled();
  });
});
