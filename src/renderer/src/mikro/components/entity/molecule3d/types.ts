/** One conformer: atoms by atomic number at Ångström positions, bonds by atom index. Hydrogens included. */
export type Structure3D = {
  atoms: { z: number; position: [number, number, number] }[];
  /** `order` 1, 2, 3, or 1.5 for an aromatic bond. */
  bonds: { a: number; b: number; order: number }[];
  /** Whether MMFF94s+ relaxed it; false (an atom it has no type for, a metal) keeps the torsion-library shape. */
  relaxed: boolean;
};

export type ConformerRequest = { id: number; smiles: string };
export type ConformerResponse = { id: number; structure: Structure3D } | { id: number; error: string };
