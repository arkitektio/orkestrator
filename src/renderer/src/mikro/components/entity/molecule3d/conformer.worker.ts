/// <reference lib="webworker" />
import resourcesUrl from "openchemlib-dist/resources.json?url";
import type { ConformerRequest, ConformerResponse, Structure3D } from "./types";

/**
 * SMILES → one 3D conformer, off the main thread. openchemlib (1 MB of JS
 * and 1.3 MB of torsion and force-field tables) loads here on the first
 * request only: RDKit.js, which draws the 2D structure, has no 3D embedding
 * in its minimal build.
 */
type OCL = typeof import("openchemlib");

let loading: Promise<OCL> | null = null;
const ocl = () =>
  (loading ??= Promise.all([import("openchemlib"), fetch(resourcesUrl).then((response) => response.text())]).then(([lib, resources]) => {
    lib.Resources.register(resources);
    return lib;
  }));

const embed = (OCL: OCL, smiles: string): Structure3D => {
  const parsed = OCL.Molecule.fromSmiles(smiles);
  // A fixed seed: the same SMILES always stands the same way.
  const mol = new OCL.ConformerGenerator(42).getOneConformerAsMolecule(parsed);
  if (!mol) throw new Error("No collision-free 3D shape was found for this structure.");
  let relaxed = false;
  try {
    // Torsion-library geometry is close; MMFF94s+ settles bond lengths and rings.
    // A non-zero return is the iteration cap, not a failure: the shape is still relaxed.
    new OCL.ForceFieldMMFF94(mol, "MMFF94s+").minimise({ maxIts: 2000 });
    relaxed = true;
  } catch {
    // Not every atom type is parametrised (metals, some charged groups): keep the unrelaxed shape.
  }
  const atoms = Array.from({ length: mol.getAllAtoms() }, (_, atom) => ({
    z: mol.getAtomicNo(atom),
    position: [mol.getAtomX(atom), mol.getAtomY(atom), mol.getAtomZ(atom)] as [number, number, number],
  }));
  const bonds = Array.from({ length: mol.getAllBonds() }, (_, bond) => ({
    a: mol.getBondAtom(0, bond),
    b: mol.getBondAtom(1, bond),
    order: mol.isAromaticBond(bond) ? 1.5 : mol.getBondOrder(bond),
  }));
  return { atoms, bonds, relaxed };
};

self.onmessage = async ({ data }: MessageEvent<ConformerRequest>) => {
  let response: ConformerResponse;
  try {
    response = { id: data.id, structure: embed(await ocl(), data.smiles) };
  } catch (error) {
    response = { id: data.id, error: error instanceof Error ? error.message : String(error) };
  }
  self.postMessage(response);
};
