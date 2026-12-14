import { useEffect, useMemo } from "react";
import * as THREE from "three";

import { layerVoxelBox } from "../../../platform/coords/layerVoxelBox";
import {
  boxPlanePolygon,
  polygonTriangles,
  sliceAxesOf,
  slicePlaneOf,
} from "../../../platform/coords/slicePlane";
import type { LayerState } from "../../../platform/model/layerModel";
import { useViewerStore } from "../../../platform/stores/viewerStore";
import { useBrickStore } from "../store/brickSlice";

/**
 * Whether a 2D brick plane draws a CUT: its plan says so (`LayerNodePlan.sliced`,
 * an oblique layer — `isLayerObliqueToSlice`) AND its pool already holds the 3D
 * bricks a cut samples. The two flip on different ticks (the plan first, the pool
 * on the next reconcile), and for that moment the layer draws nothing rather than
 * a slab material reading a 3D pool, or a cut reading slabs.
 *
 * `"slab" | "cut" | null` — null is that moment.
 */
export const usePlaneKind = (
  layerId: string,
  pool: { spec: { border: number } } | null,
): "slab" | "cut" | null => {
  const sliced = useBrickStore((s) => s.nodePlans[layerId]?.sliced === true);
  if (!pool) return null;
  // A 3D pool is the bordered one (`resolveBrickSpec`); a slab pool has none.
  const cutPool = pool.spec.border > 0;
  if (sliced !== cutPool) return null;
  return sliced ? "cut" : "slab";
};

/**
 * The cut's mesh: the polygon where the world plane `z = currentZ` passes through
 * the layer's drawn box, as a triangle fan in LATTICE coordinates — the mesh sits
 * in the group that wears the affine, so a vertex's local position IS its base
 * voxel (what the cut material samples, `emitPlaneBaseVoxel`). Null when not
 * cutting, or when the plane misses the layer.
 */
export const useSliceCutGeometry = (
  layer: LayerState | undefined,
  affine: THREE.Matrix4,
  enabled: boolean,
): THREE.BufferGeometry | null => {
  const currentZ = useViewerStore((s) => s.currentZ);
  const box = layer ? layerVoxelBox(layer) : null;
  // By value: a contrast drag replaces the layer, never its box.
  const boxKey = box ? `${box.min.join(",")}|${box.max.join(",")}` : "";

  const geometry = useMemo(() => {
    if (!enabled || !box || currentZ === undefined || !Number.isFinite(currentZ)) return null;
    const positions = polygonTriangles(boxPlanePolygon(box, slicePlaneOf(affine, currentZ)));
    if (positions.length === 0) return null;
    const built = new THREE.BufferGeometry();
    built.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    built.computeBoundingBox();
    built.computeBoundingSphere();
    return built;
    // `box` is read through `boxKey`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, boxKey, affine, currentZ]);

  useEffect(() => () => geometry?.dispose(), [geometry]);
  return geometry;
};

/** The label contour's two neighbour steps on a cut: the screen's x and y in the lattice. */
export const useSliceCutAxes = (affine: THREE.Matrix4): [THREE.Vector3, THREE.Vector3] =>
  useMemo(() => {
    const [u, v] = sliceAxesOf(affine);
    return [new THREE.Vector3(...u), new THREE.Vector3(...v)];
  }, [affine]);
