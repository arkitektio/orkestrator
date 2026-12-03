import { describe, expect, it } from "vitest";

import { ChunkDelta, decodeRle, encodeRle } from "./chunkDelta";
import {
  MAX_DISPLAY_ID,
  PROVISIONAL_ID_BASE,
  applyIdRemap,
  provisionalRenumbering,
  resolveIdRemap,
} from "./ids";

describe("run-length records", () => {
  it("round-trips", () => {
    const buffer = Uint32Array.from([0, 0, 0, 5, 5, 1, 0, 0]);
    const rle = encodeRle(buffer);
    expect(Array.from(rle)).toEqual([0, 3, 5, 2, 1, 1, 0, 2]);
    expect(Array.from(decodeRle(rle, buffer.length))).toEqual(Array.from(buffer));
    expect(() => decodeRle(rle, 9)).toThrow();
  });
});

describe("ChunkDelta", () => {
  it("copies the base on first touch and undoes back to reading through", () => {
    const delta = new ChunkDelta(4);
    const base = Uint32Array.from([7, 7, 0, 0]);

    const recorder = delta.record("paint");
    const chunk = recorder.touch("0.0", () => base);
    chunk[2] = 3;
    // The base itself is never written.
    expect(Array.from(base)).toEqual([7, 7, 0, 0]);
    const edit = recorder.finish();
    expect(Array.from(delta.get("0.0")!)).toEqual([7, 7, 3, 0]);

    delta.apply(edit, "undo");
    expect(delta.has("0.0")).toBe(false);
    delta.apply(edit, "redo");
    expect(Array.from(delta.get("0.0")!)).toEqual([7, 7, 3, 0]);
  });

  it("restores the previous state of a chunk already in the delta, and leaves untouched chunks out of the record", () => {
    const delta = new ChunkDelta(2);
    const first = delta.record("a");
    first.touch("0", () => null)[0] = 1;
    first.finish();

    const second = delta.record("b");
    second.touch("0", () => null)[1] = 2;
    second.touch("1", () => null); // touched, not changed: background stays background
    const edit = second.finish();
    expect(edit.chunks.map((chunk) => chunk.key).sort()).toEqual(["0", "1"]);

    delta.apply(edit, "undo");
    expect(Array.from(delta.get("0")!)).toEqual([1, 0]);
    expect(delta.has("1")).toBe(false);
  });

  it("drops a chunk from the record when the gesture left it as it was", () => {
    const delta = new ChunkDelta(2);
    delta.record("seed").touch("0", () => null)[0] = 4;
    const recorder = delta.record("noop");
    const chunk = recorder.touch("0", () => null);
    chunk[0] = 9;
    chunk[0] = 4;
    expect(recorder.finish().chunks).toEqual([]);
  });
});

describe("ids", () => {
  it("resolves chains and deletions, refuses cycles", () => {
    expect(resolveIdRemap(new Map([[1, 2], [2, 3], [4, 0], [5, 4]]))).toEqual(
      new Map([[1, 3], [2, 3], [4, 0], [5, 0]]),
    );
    expect(() => resolveIdRemap(new Map([[1, 2], [2, 1]]))).toThrow(/cycle/);
  });

  it("rewrites a buffer through the remap", () => {
    const buffer = Uint32Array.from([0, 1, 1, 2, 5]);
    expect(applyIdRemap(buffer, new Map([[1, 2], [5, 0]]))).toBe(true);
    expect(Array.from(buffer)).toEqual([0, 2, 2, 2, 0]);
    expect(applyIdRemap(buffer, new Map([[9, 1]]))).toBe(false);
  });

  it("renumbers provisional ids after the base's highest, in order", () => {
    const renumber = provisionalRenumbering([PROVISIONAL_ID_BASE + 7, PROVISIONAL_ID_BASE, 12], 40);
    expect(renumber).toEqual(new Map([[PROVISIONAL_ID_BASE, 41], [PROVISIONAL_ID_BASE + 7, 42]]));
    expect(PROVISIONAL_ID_BASE).toBeLessThan(MAX_DISPLAY_ID);
  });
});
