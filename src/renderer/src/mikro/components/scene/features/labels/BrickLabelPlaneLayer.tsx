import { useMemo, useRef } from "react";
import * as THREE from "three";

import { useDrawEffect } from "@/core/data/scene/stores/useDrawEffect";
import {
  createLabelPlaneNodeMaterial,
  setLabelSelection,
  updateLabelNodes,
} from "./labelNodeMaterials";
import { useLabelColorLut } from "./useLabelColorLut";
import {
  buildLabelUniformData,
  labelDataSignature,
} from "./labelUniforms";
import { buildAffineMatrix, sliceToLatticeZ } from "../../platform/coords/worldTransform";

import { useViewerStore } from "../../platform/stores/viewerStore";
import { useStackOrder } from "../../platform/stores/stackOrder";
import { perfMonitor } from "../../platform/perf/perfMonitor";
import { slabBaseZOf, useBrickLayer, useBrickPlaneProbe } from "../bricks/layers/useBrickPlaneProbe";
import { useCropClipUniforms } from "../bricks/layers/useCropClipUniforms";
import { lensSpatialClip } from "../../platform/coords/layerVoxelBox";
import {
  useBrickMaterialBundle,
  usePlaneTraversalUniforms,
} from "../bricks/layers/useBrickMaterialBundle";
import { useLayerPool, useBrickStore } from "../bricks/store/brickSlice";
import {
  usePlaneKind,
  useSliceCutGeometry,
} from "../bricks/layers/useSliceCut";

/**
 * A label mask drawn as ONE full-layer quad, the same shape as `BrickPlaneLayer`
 * and over the same brick pool — the mask shares the image path's data entirely
 * (a Lens over an array, so the same planner, pool and residency) and differs
 * only in how a sampled value becomes colour.
 *
 * The two halves it does NOT own:
 *  - the level walk and the atlas tap live in `labelNodeMaterials.ts`, which
 *    imports the traversal from `brickNodeMaterials.ts` so there is one copy in
 *    lockstep with the CPU mirror;
 *  - the probe lives in `useBrickPlaneProbe`, shared with the image plane.
 *    Probing a mask is its PRIMARY interaction: it is what drives
 *    `AttributeProbeTracker` to resolve the object's attribute row, the same
 *    relation a `colorBys` entry colours by.
 *
 * `renderOrder` 2 puts a mask above the image plane's 1, which is what makes a
 * mask-over-image read correctly with `NormalBlending` and no depth write.
 */
export const BrickLabelPlaneLayer = ({ layerId }: { layerId: string }) => {
  perfMonitor.countRender("BrickLabelPlaneLayer"); // no-op unless a recording is armed

  // SCALAR plan subscriptions only (P9c/P17): the plan object churns identity
  // per replan; this component consumes only these.
  const planTargetLevel = useBrickStore((s) => s.nodePlans[layerId]?.targetLevel);
  const planSlabZ = useBrickStore((s) => s.nodePlans[layerId]?.slabZ);
  const planHasNodes = useBrickStore(
    (s) => (s.nodePlans[layerId]?.nodes.length ?? 0) > 0,
  );

  const layer = useBrickLayer(layerId);
  const renderOrder = useStackOrder(layerId, 2);

  // VALUE-stable, as the image plane's: a recolour replaces the layer, and the
  // cut's mesh is keyed on this matrix.
  const affineRef = useRef<THREE.Matrix4 | null>(null);
  const affineMatrix = useMemo(() => {
    const next = layer ? buildAffineMatrix(layer) : new THREE.Matrix4().identity();
    if (affineRef.current?.equals(next)) return affineRef.current;
    affineRef.current = next;
    return next;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layer?.affineMatrix]);

  const pool = useLayerPool(layerId);

  // A slab or a cut, as the image plane (`useSliceCut.ts`).
  const planeKind = usePlaneKind(layerId, pool);
  const cut = planeKind === "cut";
  const cutGeometry = useSliceCutGeometry(layer, affineMatrix, cut);

  const { groupRef, handlers } = useBrickPlaneProbe({ layerId, layer, pool, cut });

  const labelData = useMemo(() => buildLabelUniformData(layer), [layer]);
  // A string, so the update effect does not re-run on the record's identity
  // churning every render (same reason `channelDataSignature` exists).
  const labelSignature = labelDataSignature(labelData);

  const selectedId = useViewerStore((s) => (s.labelSelection?.layerId === layerId ? s.labelSelection.objectId : null));

  const slabBaseZ = slabBaseZOf(planSlabZ, pool);

  // Recreated only when the pool is rebuilt (the mesh remounts on that key);
  // everything dynamic flows through the uniform NODES below.
  const { bundle, displayed } = useBrickMaterialBundle(
    pool,
    (p) => createLabelPlaneNodeMaterial(p, p, labelData, { oblique: cut }),
    undefined,
    cut ? "cut" : "slab",
  );

  useDrawEffect(() => {
    if (!bundle || planTargetLevel === undefined) return;
    updateLabelNodes(bundle.nodes, labelData);
  }, [bundle, labelSignature, planTargetLevel, slabBaseZ]);

  useDrawEffect(() => {
    if (bundle) setLabelSelection(bundle.nodes, selectedId);
  }, [bundle, selectedId]);

  useCropClipUniforms(
    bundle?.nodes,
    layer?.affineMatrix,
    pool?.geometry.levels[0].spatialShape,
    layer ? lensSpatialClip(layer) : null,
  );

  // The traversal contract, shared with the other plane material.
  usePlaneTraversalUniforms(bundle?.nodes, {
    desiredLevel: planTargetLevel,
    slabBaseZ,
  });

  // The picked colouring and the active filter rules, resolved into the
  // material's colour LUT. Shared with the other label mode — same table, same
  // indexing; only what a texel is USED for differs.
  useLabelColorLut(bundle?.nodes, layer);

  if (layer?.visible === false) return null;
  if (!planHasNodes || !pool || !displayed || planeKind === null) return null;
  if (cut && !cutGeometry) return null;

  const base = pool.geometry.levels[0];
  const totalX = base.spatialShape[0] * base.scale[0];
  const totalY = base.spatialShape[1] * base.scale[1];

  return (
    <group
      matrix={affineMatrix}
      matrixAutoUpdate={false}
      ref={groupRef}
      // From `useBrickPlaneProbe` — spread rather than written out, because
      // `undefined` vs a function is the raycast gate (P20).
      {...handlers}
    >
      {/* Corner-anchored, exactly as the image plane: the unit quad is offset by
          half its size so group-local spans the lattice [0..shape], and a
          stack's plane sits at its first slice's centre —
          COORDINATE_SYSTEMS.md "Coordinate conventions". */}
      {cut ? (
        // The cut, as the image plane draws it: lattice-space vertices on the
        // world plane at the slider.
        <mesh key={pool.structureSignature} geometry={cutGeometry!} renderOrder={renderOrder}>
          <primitive object={displayed.material} attach="material" />
        </mesh>
      ) : (
        <mesh
          key={pool.structureSignature}
          scale={[totalX, totalY, 1]}
          position={[totalX / 2, totalY / 2, layer?.zAxis ? sliceToLatticeZ(0) : 0]}
          renderOrder={renderOrder}
        >
          <planeGeometry args={[1, 1]} />
          <primitive object={displayed.material} attach="material" />
        </mesh>
      )}
    </group>
  );
};
