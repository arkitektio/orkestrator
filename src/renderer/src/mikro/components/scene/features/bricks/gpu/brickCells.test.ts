import { describe, expect, it, vi } from "vitest";

import type { SceneRenderer } from "../../../platform/gpu/sceneRenderer";
import type { ComputeDevice } from "../../../platform/gpu/webgpuTypes";
import type { BrickSpec } from "../octree/brickSpec";
import { createBrickAtlas } from "./brickAtlas";
import {
  BrickCellMarker,
  cellGridOf,
  createBrickCells,
  noteSlotWritten,
  packCellJobs,
} from "./brickCells";

const SPEC: BrickSpec = { payload: [64, 64, 20], border: 1, stored: [66, 66, 22], channelCount: 1 };
const atlas = () =>
  createBrickAtlas({ spec: SPEC, dtype: "uint16", desiredSlots: 8, maxExtent: 2048, filter: "nearest" });

/** A device that only writes down what it was asked to do. */
const setup = () => {
  let compiled!: (pipeline: object) => void;
  const dispatched: number[][] = [];
  const written: Uint32Array[] = [];
  const texture = { createView: () => ({}) };
  const renderer = { backend: { get: () => ({ texture }) } } as unknown as SceneRenderer;
  const device = {
    limits: {},
    queue: {
      submit: () => {},
      writeBuffer: (_b: unknown, _o: number, words: Uint32Array) => written.push(words.slice()),
    },
    createShaderModule: () => ({}),
    createBindGroupLayout: () => ({}),
    createPipelineLayout: () => ({}),
    createComputePipelineAsync: () => new Promise((resolve) => (compiled = resolve)),
    createBindGroup: () => ({}),
    createBuffer: () => ({ destroy: () => {} }),
    createCommandEncoder: () => ({
      beginComputePass: () => ({
        setPipeline: () => {},
        setBindGroup: () => {},
        dispatchWorkgroups: (...n: number[]) => dispatched.push(n),
        end: () => {},
      }),
      finish: () => ({}),
    }),
  };
  const onReady = vi.fn();
  const marker = new BrickCellMarker(renderer, device as unknown as ComputeDevice, onReady);
  const compile = async () => {
    compiled({});
    await Promise.resolve();
    await Promise.resolve();
  };
  return { marker, device, compile, onReady, dispatched, written };
};

describe("brick cells", () => {
  it("rounds a partial cell up and lays the slots' grids side by side", () => {
    expect(cellGridOf([64, 64, 20])).toEqual([8, 8, 3]);
    const target = atlas();
    const cells = createBrickCells(target, SPEC);
    const { width, height, depth } = cells.texture.image;
    expect([width, height, depth]).toEqual([
      target.slotGrid[0] * 8,
      target.slotGrid[1] * 8,
      target.slotGrid[2] * 3,
    ]);
  });

  it("gives every slot whole workgroups of its own", () => {
    const cells = { grid: [8, 8, 3], payload: [64, 64, 20], border: 1 } as const;
    const { words, workgroups } = packCellJobs(
      { slotSize: [66, 66, 22] },
      cells as unknown as Parameters<typeof packCellJobs>[1],
      [[1, 0, 0], [0, 2, 1]],
    );
    expect(workgroups).toEqual([2, 2, 2]);
    // The kernel's slot index is gid.z / span: span is workgroup-aligned.
    expect(words[7]).toBe(4);
    expect([...words.slice(12)]).toEqual([1, 0, 0, 0, 0, 2, 1, 0]);
  });

  it("keeps written slots waiting while the kernel compiles, then marks each once", async () => {
    const { marker, compile, onReady, dispatched } = setup();
    const target = { atlas: atlas(), cells: createBrickCells(atlas(), SPEC) };
    noteSlotWritten(target.cells, { index: 3, coords: [1, 1, 0] });
    noteSlotWritten(target.cells, { index: 3, coords: [1, 1, 0] });
    marker.run([target]);
    expect(dispatched).toEqual([]);
    await compile();
    expect(onReady).toHaveBeenCalledOnce();
    marker.run([target]);
    expect(dispatched).toEqual([[2, 2, 1]]);
    marker.run([target]);
    expect(dispatched).toHaveLength(1);
    expect(target.cells.uUsable.value).toBe(1);
  });

  it("stops every mask reading the flags once a slot could not be re-marked", async () => {
    const { marker, device, compile } = setup();
    await compile();
    const one = { atlas: atlas(), cells: createBrickCells(atlas(), SPEC) };
    const other = { atlas: atlas(), cells: createBrickCells(atlas(), SPEC) };
    vi.spyOn(console, "warn").mockImplementation(() => {});
    device.createCommandEncoder = () => {
      throw new Error("lost");
    };
    noteSlotWritten(one.cells, { index: 0, coords: [0, 0, 0] });
    marker.run([one]);
    expect(one.cells.uUsable.value).toBe(0);
    noteSlotWritten(other.cells, { index: 0, coords: [0, 0, 0] });
    marker.run([other]);
    expect(other.cells.uUsable.value).toBe(0);
  });
});
