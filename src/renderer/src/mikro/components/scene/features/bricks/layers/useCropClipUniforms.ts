/* eslint-disable react-hooks/immutability --
 * Writing `.value` on a TSL uniform node is how a frame's data reaches the GPU
 * without rebuilding the material; see `useVolumeRayUniforms.ts`. */
import { useThree } from "@react-three/fiber";
import { useEffect } from "react";
import * as THREE from "three";

import type { CropBox, CropVoxelBox } from "../../../platform/coords/cropBox";
import { layerClipBox } from "../../../platform/coords/layerVoxelBox";
import { affineToMatrix4 } from "../../../platform/coords/worldTransform";
import { useViewerStoreApi } from "../../../platform/stores/viewerStore";
import { CLIP_UNBOUNDED, type ClipUniformNodes } from "../gpu/volumeRayNodes";

/**
 * What `uClipMin` / `uClipMax` should hold for a layer: its share of the crop
 * box within what its lens keeps, in base voxels; the resting pair when nothing
 * clips it, and an INVERTED pair (which the shader discards outright) for a
 * layer outside the box.
 *
 * `layerClipBox` is the planner's function too (`nodePlanTracker`), which is
 * the point: the box the shader marches and the box the planner loads are one
 * computation, not two that agree.
 */
export const resolveCropClip = (
  box: CropBox | null,
  worldToVoxel: THREE.Matrix4,
  shape: readonly [number, number, number],
  lens: CropVoxelBox | null = null,
): { min: [number, number, number]; max: [number, number, number] } => {
  const clip = layerClipBox(box, worldToVoxel, shape, lens);
  if (clip === "outside") {
    return {
      min: [CLIP_UNBOUNDED, CLIP_UNBOUNDED, CLIP_UNBOUNDED],
      max: [-CLIP_UNBOUNDED, -CLIP_UNBOUNDED, -CLIP_UNBOUNDED],
    };
  }
  if (!clip) {
    return {
      min: [-CLIP_UNBOUNDED, -CLIP_UNBOUNDED, -CLIP_UNBOUNDED],
      max: [CLIP_UNBOUNDED, CLIP_UNBOUNDED, CLIP_UNBOUNDED],
    };
  }
  // A whole axis of a cut lens is unbounded: a float32 uniform takes CLIP_UNBOUNDED, not Infinity.
  const bound = (value: number) => Math.max(-CLIP_UNBOUNDED, Math.min(CLIP_UNBOUNDED, value));
  return {
    min: [bound(clip.min[0]), bound(clip.min[1]), bound(clip.min[2])],
    max: [bound(clip.max[0]), bound(clip.max[1]), bound(clip.max[2])],
  };
};

/**
 * Drive a brick material's crop uniforms off the store's crop box.
 *
 * A vanilla subscription, not a selector: the box moves per wheel notch while
 * its depth is being set, and a layer must not re-render for it (P17).
 *
 * `affine` is the layer's RAW affine, whose identity survives the per-tick
 * layer replacement of a contrast drag — depending on the layer itself would
 * resubscribe sixty times a second. `lens` is the lens' spatial slices
 * (`lensSpatialClip`), compared by value for the same reason.
 */
export const useCropClipUniforms = (
  nodes: ClipUniformNodes | undefined,
  affine: number[][] | null | undefined,
  shape: readonly number[] | undefined,
  lens: CropVoxelBox | null = null,
): void => {
  const viewerStoreApi = useViewerStoreApi();
  const invalidate = useThree((state) => state.invalidate);
  const sx = shape?.[0];
  const sy = shape?.[1];
  const sz = shape?.[2];
  const lensKey = lens ? `${lens.min.join(",")}|${lens.max.join(",")}` : "";

  useEffect(() => {
    if (!nodes || sx === undefined || sy === undefined || sz === undefined) return;
    const worldToVoxel = affineToMatrix4(affine).invert();
    let last: CropBox | null | undefined;
    const apply = () => {
      const box = viewerStoreApi.getState().cropBox;
      if (box === last) return;
      last = box;
      const clip = resolveCropClip(box, worldToVoxel, [sx, sy, sz], lens);
      nodes.uClipMin.value.set(clip.min[0], clip.min[1], clip.min[2]);
      nodes.uClipMax.value.set(clip.max[0], clip.max[1], clip.max[2]);
      // The compositor caches the volume frame on this tracker; without the
      // bump a moved box would keep showing the old cut.
      viewerStoreApi.getState().volumeInputs.bump("crop-box");
      invalidate();
    };
    apply();
    return viewerStoreApi.subscribe(apply);
    // `lens` is read through `lensKey`: a new object with the same box must not resubscribe.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nodes, affine, sx, sy, sz, lensKey, viewerStoreApi, invalidate]);
};
