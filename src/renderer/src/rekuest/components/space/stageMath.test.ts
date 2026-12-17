import { describe, expect, it } from "vitest";
import { Matrix4, Quaternion, Vector3 } from "three";
import { fromMatrix4 } from "@/core/model/affine";
import {
  type Carrier,
  DEFAULT_BOX,
  type SlotLike,
  boxOf,
  carriedBy,
  fitsSlot,
  isAffine,
  isResting,
  metersOf,
  poseAt,
  relativeTo,
  seatAt,
  seatFromLocal,
  resized,
  roomBox,
  spread,
  turned,
  worldPoses,
  yawOf,
} from "./stageMath";

const turned90: number[][] = [
  [0, 0, 1, 4],
  [0, 1, 0, 5],
  [-1, 0, 0, 6],
  [0, 0, 0, 1],
];

const close = (a: number[][], b: number[][]) => a.forEach((row, r) => row.forEach((cell, c) => expect(cell).toBeCloseTo(b[r]![c]!)));

describe("boxOf", () => {
  it("reads a footprint", () => {
    expect(boxOf([1.8, 0.9, 0.75])).toEqual([1.8, 0.9, 0.75]);
  });
  it("gives a flat side a little thickness", () => {
    expect(boxOf([1, 0, 1])[1]).toBeGreaterThan(0);
  });
  it("falls back to the default box", () => {
    expect(boxOf(null)).toEqual([...DEFAULT_BOX]);
    expect(boxOf([1, 2])).toEqual([...DEFAULT_BOX]);
  });
});

describe("poseAt", () => {
  it("puts an unplaced thing down unturned", () => {
    close(poseAt({ x: 1, y: 0.9, z: -2 }), [
      [1, 0, 0, 1],
      [0, 1, 0, 0.9],
      [0, 0, 1, -2],
      [0, 0, 0, 1],
    ]);
  });
  it("keeps how it was turned", () => {
    const pose = poseAt({ x: 1, y: 0, z: 2 }, turned90);
    expect(isAffine(pose)).toBe(true);
    close(pose, [
      [0, 0, 1, 1],
      [0, 1, 0, 0],
      [-1, 0, 0, 2],
      [0, 0, 0, 1],
    ]);
  });
});

describe("spread", () => {
  it("lines several drops up along x", () => {
    expect(spread({ x: 1, y: 0, z: 0 }, 0)).toEqual({ x: 1, y: 0, z: 0 });
    expect(spread({ x: 1, y: 0, z: 0 }, 2).x).toBeCloseTo(1.6);
  });
});

describe("metersOf", () => {
  it("reads millimeters", () => {
    expect(metersOf("1800")).toBeCloseTo(1.8);
    expect(metersOf(" 12,5 ")).toBeCloseTo(0.0125);
  });
  it("refuses what is not a size", () => {
    expect(metersOf("")).toBeNull();
    expect(metersOf("0")).toBeNull();
    expect(metersOf("abc")).toBeNull();
  });
});

const at = (x: number, y: number, z: number): number[][] => [
  [1, 0, 0, x],
  [0, 1, 0, y],
  [0, 0, 1, z],
  [0, 0, 0, 1],
];

describe("worldPoses", () => {
  it("composes a thing through the slot it sits in and what carries that", () => {
    const poses = worldPoses([
      { agent: { id: "bench" }, affineMatrix: turned90 },
      { agent: { id: "plate" }, affineMatrix: at(0, 0, 0), on: { id: "bench" }, slot: { affineMatrix: at(0.5, 0.9, 0) } },
      { agent: { id: "lid" }, affineMatrix: at(0, 0.014, 0), on: { id: "plate" } },
    ]);
    // The bench is turned 90° about Y at (4, 5, 6): its +x is the room's −z.
    close(fromMatrix4(poses.get("plate")!), [
      [0, 0, 1, 4],
      [0, 1, 0, 5.9],
      [-1, 0, 0, 5.5],
      [0, 0, 0, 1],
    ]);
    expect(new Vector3().setFromMatrixPosition(poses.get("lid")!).y).toBeCloseTo(5.914);
  });

  it("stands a thing whose carrier is not in the room where its own pose says", () => {
    const poses = worldPoses([{ agent: { id: "plate" }, affineMatrix: at(1, 2, 3), on: { id: "elsewhere" } }]);
    close(fromMatrix4(poses.get("plate")!), at(1, 2, 3));
  });

  it("survives a loop", () => {
    const poses = worldPoses([
      { agent: { id: "a" }, affineMatrix: at(1, 0, 0), on: { id: "b" } },
      { agent: { id: "b" }, affineMatrix: at(0, 1, 0), on: { id: "a" } },
    ]);
    expect(poses.size).toBe(2);
  });

  it("has no pose for what has none", () => {
    expect(worldPoses([{ agent: { id: "a" }, affineMatrix: null }]).size).toBe(0);
  });
});

describe("relativeTo", () => {
  it("round-trips with composing", () => {
    const carrier = new Matrix4().compose(new Vector3(1, 0.9, -2), new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), 0.7), new Vector3(1, 1, 1));
    const world = new Matrix4().makeTranslation(1.3, 0.9, -1.8);
    const relative = relativeTo(carrier, world);
    const back = carrier.clone().multiply(new Matrix4().fromArray(relative.flat()).transpose());
    close(fromMatrix4(back), fromMatrix4(world));
  });
});

describe("carriedBy", () => {
  it("finds everything on a thing, however deep", () => {
    const placements = [
      { agent: { id: "bench" } },
      { agent: { id: "rack" }, on: { id: "bench" } },
      { agent: { id: "plate" }, on: { id: "rack" } },
      { agent: { id: "other" }, on: { id: "shelf" } },
    ];
    expect([...carriedBy(placements, "bench")].sort()).toEqual(["bench", "plate", "rack"]);
  });
});

describe("isResting", () => {
  it("rests on a carrier or on the floor, floats above it", () => {
    expect(isResting({ agent: { id: "a" }, affineMatrix: at(0, 2, 0), on: { id: "b" } })).toBe(true);
    expect(isResting({ agent: { id: "a" }, affineMatrix: at(3, 0, 1) })).toBe(true);
    expect(isResting({ agent: { id: "a" }, affineMatrix: at(3, 0.4, 1) })).toBe(false);
  });
});

describe("turned and yawOf", () => {
  it("turns in place about the up axis", () => {
    const pose = turned(at(1, 2, 3), 90);
    close(pose, [
      [0, 0, 1, 1],
      [0, 1, 0, 2],
      [-1, 0, 0, 3],
      [0, 0, 0, 1],
    ]);
  });
  it("keeps only the turn about up", () => {
    const tilted = new Matrix4().makeRotationFromQuaternion(
      new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), 0.5).multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), 0.3)),
    );
    const yaw = yawOf(tilted);
    expect(yaw.angleTo(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), 0.5))).toBeCloseTo(0);
  });
});

describe("fitsSlot", () => {
  it("fits inside the box, or seats within the tolerance", () => {
    expect(fitsSlot([0.1, 0.1, 0.1], { extent: [0.2, 0.2, 0.2] })).toBe(true);
    expect(fitsSlot([0.3, 0.1, 0.1], { extent: [0.2, 0.2, 0.2] })).toBe(false);
    expect(fitsSlot([0.128, 0.014, 0.085], { extent: [0.128, 0.02, 0.086], seatTolerance: 0.002 })).toBe(true);
    expect(fitsSlot([0.1, 0.014, 0.085], { extent: [0.128, 0.02, 0.086], seatTolerance: 0.002 })).toBe(false);
    expect(fitsSlot(null, { extent: [0.1, 0.1, 0.1] })).toBe(true);
  });
});

describe("seatAt", () => {
  const slot = (id: string, x: number, extra: Partial<SlotLike> = {}): SlotLike => ({
    id,
    name: id,
    affineMatrix: at(x, 0.1, 0),
    extent: [0.2, 0.2, 0.2],
    dynamic: false,
    placements: [],
    ...extra,
  });
  const rack = (slots: SlotLike[]): Carrier => ({ id: "rack", name: "Rack", world: new Matrix4().makeTranslation(2, 0.9, 0), dynamic: false, slots });
  const base = { turn: new Quaternion(), agent: "plate", footprint: [0.1, 0.05, 0.1] };

  it("stands on the floor where it is let go", () => {
    const seat = seatAt({ ...base, point: { x: 1, y: 0, z: 2 }, carrier: null });
    expect(typeof seat).toBe("object");
    if (typeof seat === "string") return;
    close(seat.pose, at(1, 0, 2));
    expect(seat.on).toBeUndefined();
  });

  it("is put down on a thing with dynamic slots relative to it", () => {
    const bench: Carrier = { id: "bench", name: "Bench", world: new Matrix4().makeTranslation(2, 0, 0), dynamic: true, slots: [] };
    const seat = seatAt({ ...base, point: { x: 2.3, y: 0.9, z: 0.1 }, carrier: bench });
    if (typeof seat === "string") throw new Error(seat);
    expect(seat.on).toBe("bench");
    close(seat.pose, at(0.3, 0.9, 0.1));
  });

  it("takes the nearest free slot it fits", () => {
    const seat = seatAt({
      ...base,
      point: { x: 2.45, y: 1, z: 0 },
      carrier: rack([slot("a", 0), slot("b", 0.5, { placements: [{ agent: { id: "other" } }] }), slot("c", 0.3), slot("tiny", 0.45, { extent: [0.05, 0.05, 0.05] })]),
    });
    if (typeof seat === "string") throw new Error(seat);
    expect(seat.slot).toBe("c");
    expect(new Vector3().setFromMatrixPosition(seat.world).x).toBeCloseTo(2.3);
  });

  it("skips slots others of the same drop took, and says when none is left", () => {
    expect(seatAt({ ...base, point: { x: 2, y: 1, z: 0 }, carrier: rack([slot("a", 0)]), claimed: new Set(["a"]) })).toBe("No free slot on Rack that fits it");
    expect(seatAt({ ...base, point: { x: 2, y: 1, z: 0 }, carrier: rack([]) })).toBe("Rack has no slots to put it in");
  });

  it("keeps the slot it is in already", () => {
    const seat = seatAt({ ...base, point: { x: 2, y: 1, z: 0 }, carrier: rack([slot("a", 0, { placements: [{ agent: { id: "plate" } }] })]) });
    if (typeof seat === "string") throw new Error(seat);
    expect(seat.slot).toBe("a");
  });
});

describe("seatFromLocal", () => {
  it("keeps a thing in its fixed slot, its pose from the slot's origin", () => {
    const kept = seatFromLocal(
      { agent: { id: "plate" }, on: { id: "rack" }, slot: { id: "a1", affineMatrix: at(0.1, 0.05, 0), dynamic: false } },
      new Matrix4().makeTranslation(0.1, 0.05, 0.02),
    );
    expect(kept.seat).toEqual({ slot: "a1" });
    close(kept.pose, at(0, 0, 0.02));
  });
  it("moves its dynamic slot along, relative to the carrier", () => {
    const kept = seatFromLocal({ agent: { id: "plate" }, on: { id: "bench" }, slot: { id: "s", affineMatrix: at(0, 0.9, 0), dynamic: true } }, new Matrix4().makeTranslation(0.3, 0.9, 0));
    expect(kept.seat).toEqual({ on: "bench" });
    close(kept.pose, at(0.3, 0.9, 0));
  });
  it("keeps a thing in the room where it is", () => {
    expect(seatFromLocal({ agent: { id: "a" } }, new Matrix4().makeTranslation(1, 0, 2)).seat).toEqual({});
  });
});

describe("resized", () => {
  it("stretches a box to the millimeter, never below one", () => {
    expect(resized([1, 0.5, 0.2], { x: 1.5, y: 1, z: 0.0001 })).toEqual([1.5, 0.5, 0.001]);
  });
  it("stretches the default box of a thing without a size", () => {
    expect(resized(null, { x: 2, y: 1, z: 1 })).toEqual([0.4, 0.2, 0.2]);
  });
});

describe("roomBox", () => {
  it("holds every agent by its size, turned as it stands", () => {
    const world = new Map([
      ["bench", new Matrix4().makeTranslation(2, 0, 0)],
      ["shelf", new Matrix4().makeRotationY(Math.PI / 2)],
    ]);
    const box = roomBox([{ agent: { id: "bench", extent: [1, 0.9, 1] } }, { agent: { id: "shelf", extent: [2, 1.8, 0.4] } }, { agent: { id: "unplaced" } }], world);
    expect(box.min.toArray().map((v) => +v.toFixed(3))).toEqual([-0.2, 0, -1]);
    expect(box.max.toArray().map((v) => +v.toFixed(3))).toEqual([2.5, 1.8, 1]);
  });
  it("is never empty", () => {
    expect(roomBox([], new Map()).isEmpty()).toBe(false);
  });
});
