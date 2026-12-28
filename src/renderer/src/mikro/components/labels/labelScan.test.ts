import { describe, expect, it } from "vitest";
import { pickScanLevel, scanLabels } from "./labelScan";

/** A c-z-y-x mask held in memory, and a reader over it. */
const mask = (shape: number[], voxels: [at: number[], id: number][]) => {
  const strides = shape.map((_, d) => shape.slice(d + 1).reduce((a, b) => a * b, 1));
  const data = new Uint16Array(shape.reduce((a, b) => a * b, 1));
  for (const [at, id] of voxels) data[at.reduce((sum, v, d) => sum + v * strides[d], 0)] = id;
  const reads: string[] = [];
  const read = async (_: string, ranges: { start?: number | null; stop?: number | null }[]) => {
    reads.push(ranges.map((r) => `${r.start}:${r.stop}`).join(","));
    const out = ranges.map((r) => r.stop! - r.start!);
    const outStrides = out.map((_, d) => out.slice(d + 1).reduce((a, b) => a * b, 1));
    const window = new Uint16Array(out.reduce((a, b) => a * b, 1)).map((_, flat) =>
      data[out.reduce((sum, n, d) => sum + ((Math.floor(flat / outStrides[d]) % n) + ranges[d].start!) * strides[d], 0)],
    );
    return { shape: out, strides: outStrides, data: window };
  };
  return { read, reads };
};

describe("scanLabels", () => {
  it("boxes every object across slabs, in level-0 voxels, at the pinned channel", async () => {
    const { read, reads } = mask(
      [2, 4, 3, 5],
      [
        [[1, 0, 0, 0], 4],
        [[1, 3, 2, 4], 4],
        [[1, 1, 1, 2], 2],
        [[1, 1, 1, 3], 2],
        [[0, 0, 0, 0], 9],
      ],
    );
    const scan = await scanLabels({
      level: { level: 1, shape: [2, 4, 3, 5], chunkShape: [1, 2, 3, 5], store: "s" },
      axisNames: ["c", "z", "y", "x"],
      baseShape: [2, 4, 6, 9],
      factors: [1, 1, 2, 2],
      spatial: [1, 2, 3],
      pins: [1, null, null, null],
      background: 0,
      read,
    });
    expect(scan.objects).toEqual([
      { id: 2, box: { z: [1, 2], y: [2, 4], x: [4, 8] } },
      { id: 4, box: { z: [0, 4], y: [0, 6], x: [0, 9] } },
    ]);
    expect(scan).toMatchObject({ truncated: false, scale: 2 });
    expect(reads.every((r) => r.startsWith("1:2,"))).toBe(true);
  });

  it("adds slabs up to the whole, on chunk borders", async () => {
    const shape = [5, 1100, 1100];
    const { read, reads } = mask(shape, [
      [[0, 7, 7], 3],
      [[4, 9, 8], 3],
    ]);
    const scan = await scanLabels({
      level: { level: 0, shape, chunkShape: [2, 512, 512], store: "s" },
      axisNames: ["z", "y", "x"], baseShape: shape, factors: null, spatial: [0, 1, 2], pins: [null, null, null], background: 0, read,
    });
    expect(reads.map((r) => r.split(",")[0])).toEqual(["0:2", "2:4", "4:5"]);
    expect(scan.objects).toEqual([{ id: 3, box: { z: [0, 5], y: [7, 10], x: [7, 9] } }]);
  });
});

describe("pickScanLevel", () => {
  const level = (n: number, side: number) => ({ level: n, shape: [3, side, side, side] });
  it("takes the finest that is cheap, a coarsest that is bearable, else none", () => {
    expect(pickScanLevel([level(0, 512), level(1, 256), level(2, 128)], [1, 2, 3])?.level).toBe(1);
    expect(pickScanLevel([level(0, 400)], [1, 2, 3])?.level).toBe(0);
    expect(pickScanLevel([level(0, 1024)], [1, 2, 3])).toBeNull();
  });
});
