// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ProbeResult } from "../../platform/probe/probeTypes";
import { ProbeTableView } from "./ProbeTableView";
import { probeTable, type ProbeReading, type TableLayer } from "./probeTable";

const layer = (id: string, dataset: string, labels: TableLayer["labels"] = []): TableLayer => ({
  id,
  name: `layer ${id}`,
  dataset,
  datasetName: `data ${dataset}`,
  labels,
});
const signature = (channel: number, t = 0) =>
  JSON.stringify({ intensityAxis: "c", selections: { t }, slices: [{ dim: "c", start: channel }] });
const point = (index: number) => ({ id: `p${index}`, index, color: "red" });
const read = (index: number, layerId: string, values: (number | null)[], more: object = {}): ProbeReading => ({
  point: point(index),
  probe: {
    layerId,
    strategy: "plane",
    voxelIndex: [5, 6, index],
    values: values.map((value, channel) => ({ channel, value })),
    provenance: { source: "resident", level: 0 },
    dtype: "uint16",
    sliceSignature: signature(0),
    ...more,
  } as unknown as ProbeResult,
});
const texts = (table: ReturnType<typeof probeTable>) => table.rows.map(({ cells }) => cells.map((cell) => cell?.text));
const labels = (table: ReturnType<typeof probeTable>) =>
  table.groups.map(({ columns }) => columns.map(({ label }) => label));

const green = layer("a", "1", [[0, "Alexa 488"]]);
const red = layer("b", "1", [[1, "Alx568"]]);

describe("probeTable", () => {
  it("says the layers of one dataset once, with the names each knows and the finest value", () => {
    const readings = [
      read(1, "a", [3103, 145], { provenance: { source: "resident", level: 1 } }),
      read(1, "b", [3104, 146], { sliceSignature: signature(1), voxelIndex: [5, 7, 1] }),
      read(2, "a", [0, 9]),
    ];
    const table = probeTable([readings[0], readings[2]], readings, [green, red]);
    expect(labels(table)).toEqual([["Alexa 488", "Alx568"]]);
    expect(texts(table)).toEqual([["3104", "146"], ["0", "9"]]);
  });

  it("keeps two layers of a dataset apart when they show different frames", () => {
    const readings = [read(1, "a", [1]), read(1, "b", [2], { sliceSignature: signature(0, 7) })];
    const table = probeTable([readings[0]], readings, [green, red]);
    expect(table.groups.map(({ name }) => name)).toEqual(["layer a", "layer b"]);
    expect(texts(table)).toEqual([["1", "2"]]);
  });

  it("does not take points pinned on different frames for different layers", () => {
    const readings = [read(1, "a", [1]), read(2, "a", [2], { sliceSignature: signature(0, 7) })];
    expect(probeTable(readings, readings, [green]).groups).toHaveLength(1);
  });

  it("leaves a cell empty where a dataset does not reach, and names a mask by its layer", () => {
    const readings = [read(1, "a", [1]), read(1, "m", [42]), read(2, "a", [3])];
    const table = probeTable([readings[0], readings[2]], readings, [green, layer("m", "2")]);
    expect(labels(table)).toEqual([["Alexa 488"], ["layer m"]]);
    expect(texts(table)).toEqual([["1", "42"], ["3", undefined]]);
  });

  it("names the object a mesh pick hit", () => {
    const pick = read(1, "mesh", [17], { strategy: "mesh" });
    const table = probeTable([pick], [pick], []);
    expect(labels(table)).toEqual([["Object"]]);
    expect(texts(table)).toEqual([["#17"]]);
  });
});

describe("ProbeTableView", () => {
  afterEach(cleanup);

  it("marks an approximate value and removes a point", () => {
    const reading = read(1, "a", [3103], { provenance: { source: "resident", level: 2 } });
    const remove = vi.fn();
    render(<ProbeTableView table={probeTable([reading], [reading], [green])} onRemove={() => remove} />);
    expect(screen.getByTitle("Approximate: read from resolution level 2").textContent).toBe("~3103");
    fireEvent.click(screen.getByRole("button", { name: "Remove point 1" }));
    expect(remove).toHaveBeenCalled();
  });
});
