// @vitest-environment jsdom
import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FactKind, KnownBy } from "@/mikro/api/graphql";
import type { FactsLike } from "@/mikro/lib/facts/factsAt";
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

import { FactsReadout } from "./FactsReadout";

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

const dataset: FactsLike = {
  axisNames: ["c", "z", "y", "x"],
  shape: [1, 3, 8, 8],
  facts: [
    {
      kind: FactKind.Laser,
      part: "laser",
      settings: [
        {
          name: "power",
          value: {
            __typename: "LinearValue",
            axis: "z",
            start: "5 milliwatt",
            stop: "15 milliwatt",
            knownBy: KnownBy.Set,
          },
        },
      ],
    },
    {
      kind: FactKind.Sample,
      part: "sample",
      settings: [
        {
          name: "temperature",
          value: {
            __typename: "LookupValue",
            dataset: "7",
            axes: ["x", "y"],
            unit: "degree_Celsius",
            low: 36,
            high: 38,
          },
        },
      ],
    },
  ],
};

const text = () => document.body.textContent ?? "";

describe("FactsReadout", () => {
  beforeEach(() => {
    document.body.innerHTML = "";
    query.mockReset().mockResolvedValue({
      data: {
        arrayDataset: {
          // Its own axis order, not the one the fact names them in.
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
    const places = [{ reading: "live", coords: { z: 1, y: 2, x: 5 } }];
    render(
      <FactsReadout layer={layer} dataset={dataset} places={places} caption={(readings) => <i>{readings}</i>} />,
    );
    expect(text()).toContain("10 mW · set");
    expect(screen.getAllByText("live").length).toBeGreaterThan(0);
    await waitFor(() => expect(text()).toContain("37.25 °C"));
    expect(readElement).toHaveBeenCalledTimes(1);
    expect(readElement).toHaveBeenCalledWith({ id: "full" }, [2, 5]);
  });

  it("names the axes that are open while nothing is probed, and reads nothing", () => {
    render(<FactsReadout layer={layer} dataset={dataset} places={[]} />);
    expect(text()).toContain("varies along z");
    expect(text()).toContain("varies along x, y");
    expect(query).not.toHaveBeenCalled();
  });
});
