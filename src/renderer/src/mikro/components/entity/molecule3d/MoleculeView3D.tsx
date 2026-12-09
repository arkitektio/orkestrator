import { createWebGPURendererFactory } from "@/core/data/scene/gpu/createWebGPURenderer";
import { Toggle } from "@/core/ui/toggle";
import { OrbitControls } from "@react-three/drei";
import { Canvas, useThree } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { MeshStandardNodeMaterial } from "three/webgpu";
import { ballAndStick, type Ball, type Stick } from "./ballAndStick";
import { useConformer } from "./conformer";
import type { Structure3D } from "./types";

/** WebGPU where there is one, three's WebGL2 backend where not: a molecule needs nothing WebGPU-only. */
const moleculeRenderer = (onDeviceLost: () => void) =>
  createWebGPURendererFactory({ label: "molecule", allowWebGLFallback: true, antialias: true, onDeviceLost });

const SPHERE = new THREE.SphereGeometry(1, 24, 16);
/** Unit height along +y, centred: stretched from one end of a half bond to the other. */
const CYLINDER = new THREE.CylinderGeometry(1, 1, 1, 14, 1, true);
const UP = new THREE.Vector3(0, 1, 0);

const material = () => new MeshStandardNodeMaterial({ roughness: 0.45, metalness: 0.05 });

/** One instanced mesh per shape: a few hundred atoms are two draw calls. */
const Instanced = <T,>({ items, geometry, place }: { items: T[]; geometry: THREE.BufferGeometry; place: (item: T, matrix: THREE.Matrix4, color: THREE.Color) => void }) => {
  const ref = useRef<THREE.InstancedMesh>(null);
  const mat = useMemo(material, []);
  const invalidate = useThree((state) => state.invalidate);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const matrix = new THREE.Matrix4();
    const color = new THREE.Color();
    items.forEach((item, index) => {
      place(item, matrix, color);
      mesh.setMatrixAt(index, matrix);
      mesh.setColorAt(index, color);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
    invalidate();
  }, [items, place, invalidate]);
  useLayoutEffect(() => () => mat.dispose(), [mat]);
  if (items.length === 0) return null;
  // Keyed on the count: an instanced mesh's capacity is fixed at creation.
  return <instancedMesh key={items.length} ref={ref} args={[geometry, mat, items.length]} />;
};

const placeBall = (ball: Ball, matrix: THREE.Matrix4, color: THREE.Color) => {
  matrix.makeScale(ball.radius, ball.radius, ball.radius).setPosition(...ball.position);
  color.set(ball.color);
};

const from = new THREE.Vector3();
const to = new THREE.Vector3();
const direction = new THREE.Vector3();
const turn = new THREE.Quaternion();
const size = new THREE.Vector3();
const placeStick = (stick: Stick, matrix: THREE.Matrix4, color: THREE.Color) => {
  from.set(...stick.from);
  to.set(...stick.to);
  direction.subVectors(to, from);
  const length = direction.length();
  turn.setFromUnitVectors(UP, direction.normalize());
  matrix.compose(from.add(to).multiplyScalar(0.5), turn, size.set(stick.radius, length, stick.radius));
  color.set(stick.color);
};

/** Without its hydrogens, and the bonds to them: how a chemist usually looks at a skeleton. */
export const heavyAtoms = (structure: Structure3D): Structure3D => {
  const index = new Map<number, number>();
  structure.atoms.forEach((atom, at) => atom.z !== 1 && index.set(at, index.size));
  const atoms = structure.atoms.filter((atom) => atom.z !== 1);
  const bonds = structure.bonds.filter((bond) => index.has(bond.a) && index.has(bond.b)).map((bond) => ({ ...bond, a: index.get(bond.a)!, b: index.get(bond.b)! }));
  return { atoms, bonds, relaxed: structure.relaxed };
};

const Molecule = ({ structure }: { structure: Structure3D }) => {
  const { balls, sticks, center } = useMemo(() => ballAndStick(structure), [structure]);
  return (
    <group position={[-center[0], -center[1], -center[2]]}>
      <Instanced items={balls} geometry={SPHERE} place={placeBall} />
      <Instanced items={sticks} geometry={CYLINDER} place={placeStick} />
    </group>
  );
};

/**
 * A small molecule in 3D, ball and stick, from its SMILES: one conformer
 * generated off the thread (openchemlib's torsion library, relaxed with
 * MMFF94s+), drawn with three's WebGPU renderer. Drag to turn, scroll to
 * zoom. One likely shape, not a measured one.
 */
export const MoleculeView3D = ({ smiles, height = 260 }: { smiles: string; height?: number }) => {
  const { structure, error } = useConformer(smiles);
  const [hydrogens, setHydrogens] = useState(false);
  const [generation, setGeneration] = useState(0);
  const renderer = useMemo(() => moleculeRenderer(() => setGeneration((n) => n + 1)), []);
  const shown = useMemo(() => structure && (hydrogens ? structure : heavyAtoms(structure)), [structure, hydrogens]);
  // Framed on the whole molecule, hydrogens or not, so the toggle does not jump the camera.
  const extent = useMemo(() => (structure ? ballAndStick(structure).extent : 1), [structure]);

  if (error) return <p className="text-xs text-muted-foreground">No 3D shape: {error}</p>;
  return (
    <div className="dark relative overflow-hidden rounded-md bg-black text-foreground" style={{ height }}>
      {shown ? (
        <>
          <Canvas key={`${smiles}:${generation}`} frameloop="demand" dpr={[1, 2]} gl={renderer} camera={{ position: [0, 0, extent * 3.2], fov: 35, near: 0.05, far: extent * 20 }}>
            <ambientLight intensity={0.55} />
            <directionalLight position={[4, 6, 8]} intensity={2.2} />
            <directionalLight position={[-6, -2, -4]} intensity={0.6} />
            <Molecule structure={shown} />
            <OrbitControls makeDefault enablePan={false} minDistance={extent * 0.8} maxDistance={extent * 8} />
          </Canvas>
          <div className="absolute bottom-2 right-2 flex items-center gap-1">
            {!structure!.relaxed && <span className="text-[0.65rem] text-muted-foreground" title="The force field could not type every atom, so bond lengths are the torsion library's">unrelaxed</span>}
            <Toggle size="sm" className="h-6 px-2 text-[0.65rem]" pressed={hydrogens} onPressedChange={setHydrogens} aria-label="Show hydrogens">
              H
            </Toggle>
          </div>
        </>
      ) : (
        <div className="flex h-full items-center justify-center text-xs text-muted-foreground animate-pulse">Folding into 3D…</div>
      )}
    </div>
  );
};
