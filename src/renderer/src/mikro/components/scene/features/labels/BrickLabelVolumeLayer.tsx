import { useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";

import {
  createLabelVolumeNodeMaterial,
  setLabelSelection,
  updateLabelVolumeNodes,
} from "./labelNodeMaterials";
import { buildLabelUniformData, labelDataSignature } from "./labelUniforms";
import { useLabelColorLut } from "./useLabelColorLut";
import { buildAffineMatrix } from "../../platform/coords/worldTransform";
import { useViewerStore, useViewerStoreApi } from "../../platform/stores/viewerStore";
import { useLayerTrackable } from "../../platform/visibility/useLayerTrackable";
import { LABEL_PASS_OBJECT } from "../../platform/visibility/passVisibility";
import { perfMonitor } from "../../platform/perf/perfMonitor";
import { useBrickLayer } from "../bricks/layers/useBrickPlaneProbe";
import { intersectLocalVolumeBox, localCropClip } from "../bricks/probeMath";
import { useCropClipUniforms } from "../bricks/layers/useCropClipUniforms";
import { lensSpatialClip } from "../../platform/coords/layerVoxelBox";
import { marchResidentBricks } from "../bricks/octree/brickSampling";
import { useBrushSkeletonStoreApi } from "../annotations/enhancers/brushSkeletonStore";
import { DESIGN_TOOL_GESTURES, useModeStore } from "../../platform/stores/modeStore";
import {
  clickProbeEnabled,
  hoverProbeEnabled,
  type ProbeGateInput,
} from "../../platform/probe/probeGating";
import { effectiveHitLayerId, layerAnswersProbe } from "../../platform/probe/probeTargeting";
import type { ProbeOrigin, ProbeResult } from "../../platform/probe/probeTypes";
import { createLeadingRafCoalescer } from "@/core/data/scene/perf/rafCoalesce";
import { usePressLedger } from "../../platform/input/sceneInput";
import { useSceneStoreApi } from "../../platform/stores/sceneStore";
import { useBrickMaterialBundle } from "../bricks/layers/useBrickMaterialBundle";
import {
  useStepScaleUniform,
  useVolumeRayUniforms,
} from "../bricks/layers/useVolumeRayUniforms";
import { useLayerPool, useBrickStore, useBrickStoreApi } from "../bricks/store/brickSlice";

const LABEL_PASS_USER_DATA = { [LABEL_PASS_OBJECT]: true };

/**
 * A label mask in 3D: a unit-box proxy whose fragment shader marches the brick
 * pool until it meets an object, then paints it.
 *
 * The projection is FIRST HIT and not one of the image path's four, because none
 * of them mean anything over object ids — MIP would keep the largest id, which is
 * an arbitrary object. The reasoning is stated in full on
 * `createLabelVolumeNodeMaterial`, and the card says "2D only" for `contour`,
 * which this deliberately does not implement.
 *
 * NO MERGED PASS, unlike the intensity raymarcher. Two `LabelLayer`s over one
 * lens DO share a pool (`poolKey` separates only on `valueSemantics`), so the
 * image path would raymarch them in a single pass and this one draws both at
 * full cost. Deferred rather than impossible — the merged material is the
 * channel compositor unrolled per member, so a label merge needs its own
 * unrolling, and two masks over one array is a rare enough scene to wait.
 *
 * PROBED by a FIRST-HIT march over the raw ids: with the march normalized to
 * the trivial [0, 1] window and a threshold of 0, "first sample above the
 * threshold" is exactly "first NON-BACKGROUND label along the ray" — the
 * object you see is the object you probe, since the shader's projection is
 * first-hit too. Deliberately not the intensity layer's full closure (no ROI
 * drawing, no merged-member bookkeeping): PROBE reads the id under the
 * cursor, and DESIGN's click tools (the label LIFT above all) capture here,
 * which is what makes lifting work in 3D and not only on the plane.
 */
export const BrickLabelVolumeLayer = ({ layerId }: { layerId: string }) => {
  perfMonitor.countRender("BrickLabelVolumeLayer"); // no-op unless a recording is armed

  // SCALAR plan subscriptions only (P9c/P17) — see BrickVolumeLayer.
  const planTargetLevel = useBrickStore((s) => s.nodePlans[layerId]?.targetLevel);
  const planMode = useBrickStore((s) => s.nodePlans[layerId]?.mode);
  const brickSystem = useBrickStore((s) => s.brickSystem);

  const layer = useBrickLayer(layerId);

  /**
   * Registering the group is NOT optional, and its failure mode is silent.
   *
   * `trackables` → `visibilityTracker` → `computeSceneVisibility` →
   * `viewerStore.layerViewRanges` → `nodePlanTracker`'s `viewRange` argument to
   * `planLayerNodes`. Without an entry there, the planner builds no
   * `visibleBox`/`strictBox`, and `nodePlanning`'s `fetchBand` collapses: every
   * non-root node becomes band 1, so off-screen prefetch competes on equal
   * footing with the bricks actually on screen. Nothing errors — the mask just
   * streams in brick by brick instead of showing its coarse backdrop first and
   * refining what you are looking at.
   *
   * The 2D label plane gets this from `useBrickPlaneProbe`; a volume has no
   * probe yet, so it registers here.
   */
  const groupRef = useRef<THREE.Group>(null!);
  const meshRef = useRef<THREE.Mesh>(null!);
  // Again whenever the group mounts or unmounts, not once: see the hook.
  useLayerTrackable(layerId, groupRef);
  const invalidate = useThree((state) => state.invalidate);
  const viewerStoreApi = useViewerStoreApi();
  const sceneStoreApi = useSceneStoreApi();
  const brickStoreApi = useBrickStoreApi();
  const brushApi = useBrushSkeletonStoreApi();
  const ledger = usePressLedger();

  const interactionMode = useModeStore((s) => s.interactionMode);
  const probeFollowsCursor = useModeStore((s) => s.probeFollowsCursor);
  const designTool = useModeStore((s) => s.designTool);
  // The raycast gate (P20): PROBE hovers/clicks; DESIGN's click tools (LIFT)
  // arm while one is selected. ANNOTATE never probes a mask.
  const gate: ProbeGateInput = {
    interactionMode,
    probeFollowsCursor,
    drawingToolActive: false,
    annotateProbes: false,
  };
  const designClick =
    interactionMode === "DESIGN" && designTool != null && DESIGN_TOOL_GESTURES[designTool] === "volume-click";
  const hoverEnabled = hoverProbeEnabled(gate);
  const clickEnabled = clickProbeEnabled(gate) || designClick;

  // Pointermove storms coalesce to ≤1 march per frame (the BrickVolumeLayer
  // idiom): thunks close over a CLONED ray, only the newest runs.
  const probeCoalescer = useMemo(() => createLeadingRafCoalescer<() => void>((run) => run()), []);
  useEffect(() => () => probeCoalescer.cancel(), [probeCoalescer]);

  const affineMatrix = useMemo(
    () => (layer ? buildAffineMatrix(layer) : new THREE.Matrix4().identity()),
    [layer],
  );

  const pool = useLayerPool(layerId);

  const labelData = useMemo(() => buildLabelUniformData(layer), [layer]);
  const labelSignature = labelDataSignature(labelData);

  const { bundle, displayed } = useBrickMaterialBundle(
    pool,
    (p) => createLabelVolumeNodeMaterial(p, p, labelData),
  );

  // Every label-specific uniform in one push; the ray uniforms and the
  // camera-motion step scale are driven by the shared hooks below, which the
  // intensity raymarcher uses too.
  useEffect(() => {
    if (!bundle) return;
    const surfaceMoved = bundle.nodes.uBackground.value !== labelData.background;
    updateLabelVolumeNodes(bundle.nodes, labelData);
    // The MASKS' cache key only: a label edit must not re-raymarch the images,
    // unless it changes what there is to see past.
    const { volumeInputs } = viewerStoreApi.getState();
    if (surfaceMoved) volumeInputs.bumpLabelDepth("label-background");
    else volumeInputs.bumpLabel("label-uniforms");
    invalidate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bundle, labelSignature, invalidate, viewerStoreApi]);

  const selectedId = useViewerStore((s) => (s.labelSelection?.layerId === layerId ? s.labelSelection.objectId : null));
  useEffect(() => {
    if (!bundle) return;
    setLabelSelection(bundle.nodes, selectedId);
    viewerStoreApi.getState().volumeInputs.bumpLabel("label-selection");
    invalidate();
  }, [bundle, selectedId, invalidate, viewerStoreApi]);

  useCropClipUniforms(
    bundle?.nodes,
    layer?.affineMatrix,
    pool?.geometry.levels[0].spatialShape,
    layer ? lensSpatialClip(layer) : null,
  );
  useVolumeRayUniforms(bundle?.nodes, {
    desiredLevel: planTargetLevel,
    worldMatrix: affineMatrix,
  });
  // No settleRefine: this material's loop is compiled for the ordinary budget,
  // and a first hit has no banding for a boosted one to smooth.
  useStepScaleUniform(bundle?.nodes, false);
  // NOT registered as a volume pass (`useVolumePassRegistration`): that count
  // stretches every raymarch's stride, and a mask that stops at its first hit
  // and hops what is empty is no second image's worth of work.

  // The picked colouring and the active filter rules, resolved into the
  // material's colour LUT. Shared with the other label mode — same table, same
  // indexing; only what a texel is USED for differs.
  useLabelColorLut(bundle?.nodes, layer);

  /**
   * First-hit over the RAW ids: normalization is the trivial [0, 1] window,
   * so any label ≥ 1 clamps to full visibility and background stays 0 — the
   * threshold-0 first-hit is exactly "first non-background voxel". Shares
   * `marchResidentBricks` with the intensity probe, so the voxel convention
   * (corner-anchored, no flip) cannot drift.
   */
  const probeFromRay = (ray: THREE.Ray, origin: ProbeOrigin): ProbeResult | null => {
    const mesh = meshRef.current;
    const plan = brickStoreApi.getState().nodePlans[layerId];
    if (!mesh || !pool || !plan || !brickSystem) return null;
    const inverseMatrix = new THREE.Matrix4().copy(mesh.matrixWorld).invert();
    const localOrigin = ray.origin.clone().applyMatrix4(inverseMatrix);
    const localDirection = ray.direction.clone().transformDirection(inverseMatrix).normalize();
    // The probe reads only what the crop box leaves on screen (P12).
    const clip = localCropClip(
      viewerStoreApi.getState().cropBox,
      affineMatrix,
      pool.geometry.levels[0].spatialShape,
      layer ? lensSpatialClip(layer) : null,
    );
    if (clip === "outside") return null;
    const bounds = intersectLocalVolumeBox(localOrigin, localDirection, clip);
    if (!bounds) return null;
    perfMonitor.markProbe(); // no-op unless a perf recording is armed
    const baseLevel = pool.geometry.levels[0];
    const hit = marchResidentBricks({
      origin: [localOrigin.x, localOrigin.y, localOrigin.z],
      direction: [localDirection.x, localDirection.y, localDirection.z],
      bounds: [Math.max(bounds.start, 0), bounds.end],
      baseShape: baseLevel.spatialShape,
      desiredLevel: plan.targetLevel,
      channel: 0,
      minValue: 0,
      maxValue: 1,
      climMin: 0,
      climMax: 1,
      threshold: 0,
      strategy: "first-hit",
      sample: (baseVoxel, desiredLevel, channel) =>
        brickSystem.sampleResident(layerId, baseVoxel, desiredLevel, channel),
    });
    // A coverage fallback is a sample the ray never actually hit — for ids
    // that would name a wrong object, so only a true first hit answers.
    if (!hit || hit.fallback) return null;
    const shape = baseLevel.spatialShape;
    const clampIndex = (norm: number, extent: number) =>
      Math.max(0, Math.min(extent - 1, Math.floor(norm * extent)));
    const voxelIndex: [number, number, number] = [
      clampIndex(hit.position[0] + 0.5, shape[0]),
      clampIndex(hit.position[1] + 0.5, shape[1]),
      clampIndex(hit.position[2] + 0.5, shape[2]),
    ];
    const resident = brickSystem.sampleResidentEx(layerId, voxelIndex, plan.targetLevel);
    const world = new THREE.Vector3(hit.position[0], hit.position[1], hit.position[2]).applyMatrix4(
      mesh.matrixWorld,
    );
    return {
      layerId,
      localPos: [hit.position[0], hit.position[1], hit.position[2]],
      voxelIndex,
      worldPos: [world.x, world.y, world.z],
      strategy: "first-hit",
      origin,
      purpose: interactionMode === "DESIGN" ? "placement" : "readout",
      values: resident
        ? resident.values.map((value, channel) => ({ channel, value }))
        : [{ channel: 0, value: hit.rawValue }],
      provenance: resident
        ? { source: "resident", level: resident.level }
        : { source: "pending", level: plan.targetLevel },
      dtype: baseLevel.dtype,
      sliceSignature: pool.sliceSignature,
    };
  };
  // The probe menu asks this layer on demand (`rayProbes`), in any mode.
  const probeFromRayRef = useRef(probeFromRay);
  probeFromRayRef.current = probeFromRay;
  useEffect(
    () =>
      viewerStoreApi.getState().registerRayProbe(layerId, (ray) => {
        const probe = probeFromRayRef.current(ray, "click");
        return probe && { ...probe, purpose: "readout" };
      }),
    [viewerStoreApi, layerId],
  );

  const answersProbe = () =>
    layerAnswersProbe(
      effectiveHitLayerId(
        viewerStoreApi.getState(),
        sceneStoreApi.getState().layers,
      ),
      layerId,
    );

  const updateProbe = (probe: ProbeResult | null) => {
    const state = viewerStoreApi.getState();
    if (!probe) {
      if (state.probedCoordinate?.layerId === layerId) state.setProbedCoordinate(null);
      return;
    }
    const cur = state.probedCoordinate;
    if (
      probe.origin === "hover" &&
      cur?.layerId === probe.layerId &&
      cur.voxelIndex.every((v, i) => v === probe.voxelIndex[i])
    ) {
      if (probe.worldPos) state.setProbeCursorWorld(probe.worldPos);
      return;
    }
    state.setProbedCoordinate(probe);
  };

  if (layer?.visible === false) return null;
  if (planMode !== "3D" || !pool || !displayed) return null;

  const base = pool.geometry.levels[0];
  const volumeSize: [number, number, number] = [
    base.spatialShape[0] * base.scale[0],
    base.spatialShape[1] * base.scale[1],
    base.spatialShape[2] * base.scale[2],
  ];

  return (
    <group ref={groupRef} matrix={affineMatrix} matrixAutoUpdate={false}>
      {/* Corner-anchored: the unit box is offset by half its size so group-local
          spans [0..shape] and lattice point v renders at exactly affine(v) —
          COORDINATE_SYSTEMS.md "Coordinate conventions". `renderOrder` 2 puts the
          mask above an image volume's 1, matching the 2D pair. */}
      {/* NOT tagged VOLUME_PASS_OBJECT: the volume target is an ADDITIVE-DELTA
          buffer (see brickNodeMaterials' blending note) and this material's
          NormalBlending cannot share it. The masks have a cached target of
          their own, composited after the volumes' (`VolumeCompositor`). */}
      <mesh
        key={pool.structureSignature}
        ref={meshRef}
        scale={volumeSize}
        position={[volumeSize[0] / 2, volumeSize[1] / 2, volumeSize[2] / 2]}
        renderOrder={2}
        userData={LABEL_PASS_USER_DATA}
        onPointerMove={!hoverEnabled ? undefined : (e) => {
          if (e.buttons !== 0) return;
          if (!answersProbe()) return;
          e.stopPropagation();
          const ray = e.ray.clone();
          probeCoalescer.schedule(() => updateProbe(probeFromRay(ray, "hover")));
        }}
        onPointerOut={!hoverEnabled ? undefined : () => {
          if (!answersProbe()) return;
          probeCoalescer.cancel();
          updateProbe(null);
        }}
        onPointerDown={!clickEnabled ? undefined : (e) => {
          // The camera's press (Space held): no probe, no design click.
          if (e.button === 0 && ledger.owner() === "camera") return;
          // ONE layer answers, always — the hit target, by default the data
          // layer (`effectiveHitLayerId`). Declining
          // WITHOUT stopPropagation lets the event fall through to it.
          if (!answersProbe()) return;
          if (designClick && designTool) {
            // One probed click IS the design gesture (LIFT above all): the
            // first non-background voxel seeds the tool. Decline off-object
            // clicks silently so the drag stays the camera's.
            const probe = probeFromRay(e.ray, "click");
            if (!probe?.worldPos) return;
            e.stopPropagation();
            const brush = brushApi.getState();
            brush.beginStroke(layerId, "blob", designTool);
            brush.addSample({ world: probe.worldPos, voxel: probe.voxelIndex });
            brush.endStroke();
            return;
          }
          e.stopPropagation();
          updateProbe(probeFromRay(e.ray, "click"));
        }}
      >
        <boxGeometry args={[1, 1, 1]} />
        <primitive object={displayed.material} attach="material" />
      </mesh>
    </group>
  );
};
