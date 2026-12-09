import { describe, expect, it } from "vitest";
import { atomColor, ballAndStick } from "./ballAndStick";
import type { Structure3D } from "./types";

/** Benzene's six carbons in the xy plane, a ring of radius 1.4 around the origin. */
const benzene: Structure3D = {
  atoms: Array.from({ length: 6 }, (_, index) => ({
    z: 6,
    position: [1.4 * Math.cos((index * Math.PI) / 3), 1.4 * Math.sin((index * Math.PI) / 3), 0] as [number, number, number],
  })),
  bonds: Array.from({ length: 6 }, (_, index) => ({ a: index, b: (index + 1) % 6, order: 1.5 })),
  relaxed: true,
};

describe("ballAndStick", () => {
  it("draws every bond as two halves, one per atom colour", () => {
    const water: Structure3D = {
      atoms: [{ z: 8, position: [0, 0, 0] }, { z: 1, position: [0.96, 0, 0] }],
      bonds: [{ a: 0, b: 1, order: 1 }],
      relaxed: true,
    };
    const { sticks } = ballAndStick(water);
    expect(sticks.map((stick) => stick.color)).toEqual([atomColor(8), atomColor(1)]);
    expect(sticks[0].to).toEqual([0.48, 0, 0]);
  });

  it("splits a double bond into two strands and a triple into three", () => {
    const strands = (order: number) =>
      ballAndStick({ atoms: [{ z: 6, position: [0, 0, 0] }, { z: 6, position: [1.3, 0, 0] }], bonds: [{ a: 0, b: 1, order }], relaxed: true }).sticks.length / 2;
    expect([strands(1), strands(2), strands(3)]).toEqual([1, 2, 3]);
  });

  it("puts an aromatic bond's thin strand inside the ring", () => {
    const { sticks } = ballAndStick(benzene);
    // How far a half stick's middle is from the ring's centre.
    const reach = (stick: (typeof sticks)[number]) => Math.hypot(...stick.from.map((value, axis) => (value + stick.to[axis]) / 2));
    const main = sticks.filter((stick) => stick.radius >= 0.09);
    const thin = sticks.filter((stick) => stick.radius < 0.09);
    expect(thin).toHaveLength(main.length);
    thin.forEach((stick, index) => expect(reach(stick)).toBeLessThan(reach(main[index])));
  });

  it("centres and frames the molecule", () => {
    const { center, extent } = ballAndStick(benzene);
    for (const axis of center) expect(Math.abs(axis)).toBeLessThan(1e-9);
    expect(extent).toBeGreaterThan(1.4);
  });
});
