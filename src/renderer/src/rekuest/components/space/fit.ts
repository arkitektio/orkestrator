import * as THREE from "three";

/** What counts as drawn: a mesh, but not a wireframe (a blok's loading placeholder) nor one marked `userData.noFit`. */
const isDrawn = (object: THREE.Object3D): object is THREE.Mesh => {
  const mesh = object as THREE.Mesh;
  if (!mesh.isMesh || mesh.userData?.noFit) return false;
  const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  return !materials.some((material) => (material as THREE.MeshBasicMaterial | undefined)?.wireframe);
};

/** The meshes drawn under `root`, visible ones only. */
export const drawnMeshes = (root: THREE.Object3D): THREE.Mesh[] => {
  const meshes: THREE.Mesh[] = [];
  root.traverseVisible((object) => {
    if (isDrawn(object)) meshes.push(object);
  });
  return meshes;
};

/** Which meshes are drawn under `root`, as a key: it changes when a model arrives or is swapped, not when it moves. */
export const meshSignature = (root: THREE.Object3D): string =>
  drawnMeshes(root)
    .map((mesh) => `${mesh.uuid}:${mesh.geometry?.uuid ?? ""}`)
    .join("|");

/** The box `meshes` take in `frame`'s own coordinates: from each geometry's box, so nothing turns it wider. */
export const boundsIn = (frame: THREE.Object3D, meshes: readonly THREE.Mesh[]): THREE.Box3 => {
  frame.updateWorldMatrix(true, true);
  const toFrame = new THREE.Matrix4().copy(frame.matrixWorld).invert();
  const local = new THREE.Matrix4();
  const piece = new THREE.Box3();
  const bounds = new THREE.Box3();
  for (const mesh of meshes) {
    const geometry = mesh.geometry;
    if (!geometry) continue;
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    if (!geometry.boundingBox || geometry.boundingBox.isEmpty()) continue;
    local.multiplyMatrices(toFrame, mesh.matrixWorld);
    bounds.union(piece.copy(geometry.boundingBox).applyMatrix4(local));
  }
  return bounds;
};

/** The uniform scale that fits a box of `size` inside `extent` (each side in meters); 1 without an extent. */
export const fitScale = (size: THREE.Vector3, extent: readonly number[] | null | undefined): number => {
  if (!extent || extent.length !== 3) return 1;
  const ratios = [extent[0]! / size.x, extent[1]! / size.y, extent[2]! / size.z].filter((ratio) => Number.isFinite(ratio) && ratio > 0);
  return ratios.length ? Math.min(...ratios) : 1;
};

export type Fit = { scale: number; meshes: THREE.Mesh[] };

/**
 * Fit what `inner` draws into `extent`, in `outer`'s frame: scaled uniformly to fit inside the
 * box, its base centre moved to the origin (RFC-2: an agent's frame has its origin at the base
 * centre, Y up). Without an extent it is left as it was made. Null while nothing is drawn.
 */
export const fitToExtent = (outer: THREE.Object3D, inner: THREE.Object3D, extent: readonly number[] | null | undefined): Fit | null => {
  const meshes = drawnMeshes(inner);
  if (meshes.length === 0) return null;
  if (!extent) {
    inner.position.set(0, 0, 0);
    inner.scale.setScalar(1);
    return { scale: 1, meshes };
  }
  // Measured as made: the fit before is taken off first.
  inner.position.set(0, 0, 0);
  inner.scale.setScalar(1);
  const bounds = boundsIn(outer, meshes);
  if (bounds.isEmpty()) return null;
  const size = bounds.getSize(new THREE.Vector3());
  const scale = fitScale(size, extent);
  const centre = bounds.getCenter(new THREE.Vector3());
  inner.scale.setScalar(scale);
  inner.position.set(-centre.x * scale, -bounds.min.y * scale, -centre.z * scale);
  inner.updateWorldMatrix(false, true);
  return { scale, meshes };
};
