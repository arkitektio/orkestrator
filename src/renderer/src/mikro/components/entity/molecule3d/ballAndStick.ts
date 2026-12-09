import type { Structure3D } from "./types";

type Vec3 = [number, number, number];

/** Jmol's CPK colours for the elements reagents are made of; anything else is pink, as in Jmol. */
const COLOR: Record<number, string> = {
  1: "#ffffff", 5: "#ffb5b5", 6: "#909090", 7: "#3050f8", 8: "#ff0d0d", 9: "#90e050", 11: "#ab5cf2",
  12: "#8aff00", 14: "#f0c8a0", 15: "#ff8000", 16: "#ffff30", 17: "#1ff01f", 19: "#8f40d4", 20: "#3dff00",
  26: "#e06633", 29: "#c88033", 30: "#7d80b0", 34: "#ffa100", 35: "#a62929", 53: "#940094",
};
const OTHER = "#ff1493";

/** Van der Waals radii (Å) for the same; a ball is a fifth of one, hydrogens a little smaller still. */
const VDW: Record<number, number> = {
  1: 1.1, 5: 1.92, 6: 1.7, 7: 1.55, 8: 1.52, 9: 1.47, 11: 2.27, 12: 1.73, 14: 2.1, 15: 1.8, 16: 1.8,
  17: 1.75, 19: 2.75, 20: 2.31, 26: 2.0, 29: 1.4, 30: 1.39, 34: 1.9, 35: 1.85, 53: 1.98,
};

export const BOND_RADIUS = 0.09;
const THIN = 0.055;
/** How far the strands of a double or triple bond stand apart. */
const SPREAD = 0.11;

export const atomColor = (z: number) => COLOR[z] ?? OTHER;
export const atomRadius = (z: number) => (VDW[z] ?? 1.8) * (z === 1 ? 0.18 : 0.22);

export type Ball = { position: Vec3; radius: number; color: string };
/** A half bond, from one atom to the bond's midpoint, in that atom's colour. */
export type Stick = { from: Vec3; to: Vec3; radius: number; color: string };

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const length = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);
const unit = (a: Vec3): Vec3 => scale(a, 1 / (length(a) || 1));

/**
 * Which way the strands of a multiple bond spread: in the plane of the bond
 * and a third atom bonded to either end, towards it, as drawn on paper (for
 * an aromatic bond a ring neighbour, so the thin strand lies inside the
 * ring); across any axis when neither end has another neighbour (CO₂, a lone
 * alkyne).
 */
const spreadOf = (structure: Structure3D, a: number, b: number, aromatic: boolean): Vec3 => {
  const pa = structure.atoms[a].position;
  const axis = sub(structure.atoms[b].position, pa);
  const touching = structure.bonds.filter((bond) => (bond.a === a || bond.b === a || bond.a === b || bond.b === b) && !((bond.a === a && bond.b === b) || (bond.a === b && bond.b === a)));
  const third = (aromatic && touching.find((bond) => bond.order === 1.5)) || touching[0];
  if (third) {
    const other = [third.a, third.b].find((atom) => atom !== a && atom !== b)!;
    const normal = cross(axis, sub(structure.atoms[other].position, pa));
    if (length(normal) > 1e-6) return unit(cross(normal, axis));
  }
  const helper: Vec3 = Math.abs(axis[0]) < 0.9 * length(axis) ? [1, 0, 0] : [0, 1, 0];
  return unit(cross(axis, helper));
};

/** Atoms as balls, bonds as half sticks: a double bond two thin strands, a triple three, an aromatic one a stick and a thin strand. */
export const ballAndStick = (structure: Structure3D) => {
  const balls: Ball[] = structure.atoms.map((atom) => ({ position: atom.position, radius: atomRadius(atom.z), color: atomColor(atom.z) }));
  const sticks: Stick[] = [];
  for (const bond of structure.bonds) {
    const from = structure.atoms[bond.a];
    const to = structure.atoms[bond.b];
    const strands: { offset: number; radius: number }[] =
      bond.order === 2
        ? [{ offset: -SPREAD / 2, radius: THIN }, { offset: SPREAD / 2, radius: THIN }]
        : bond.order === 3
          ? [{ offset: -SPREAD, radius: THIN }, { offset: 0, radius: THIN }, { offset: SPREAD, radius: THIN }]
          : bond.order === 1.5
            ? [{ offset: 0, radius: BOND_RADIUS }, { offset: SPREAD * 1.2, radius: THIN * 0.7 }]
            : [{ offset: 0, radius: BOND_RADIUS }];
    const spread = strands.some((strand) => strand.offset !== 0) ? spreadOf(structure, bond.a, bond.b, bond.order === 1.5) : ([0, 0, 0] as Vec3);
    for (const strand of strands) {
      const shift = scale(spread, strand.offset);
      const start = add(from.position, shift);
      const end = add(to.position, shift);
      const middle = scale(add(start, end), 0.5);
      sticks.push({ from: start, to: middle, radius: strand.radius, color: atomColor(from.z) });
      sticks.push({ from: middle, to: end, radius: strand.radius, color: atomColor(to.z) });
    }
  }
  const center = scale(
    structure.atoms.reduce<Vec3>((sum, atom) => add(sum, atom.position), [0, 0, 0]),
    1 / Math.max(1, structure.atoms.length),
  );
  const extent = structure.atoms.reduce((most, atom) => Math.max(most, length(sub(atom.position, center)) + atomRadius(atom.z)), 1);
  return { balls, sticks, center, extent };
};
