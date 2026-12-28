import * as THREE from "three";

import { contentPointAlongRay } from "../../../platform/camera/recenterAt";
import type { ClickAnchor } from "../../../platform/float/pointFloatAnchor";
import { readControlsTarget } from "../../../platform/probe/probeWorld";
import { effectiveDataLayerId, effectiveHitLayerId, readableLayerIds } from "../../../platform/probe/probeTargeting";
import type { ProbeResult } from "../../../platform/probe/probeTypes";
import type { RayProbe } from "../../../platform/stores/viewer/probeSlice";
import type { DisplayMode } from "../../../platform/stores/modeStore";
import type { RoiSelectionState, SelectedRoi, VisibleRoi } from "../../annotations/roiSelectionStore";
import { findVisibleRoi } from "../../annotations/roiSelectionStore";
import { roisAtPoint } from "../../annotations/roisAtPoint";
import { runnableLayers, type LayerRunSnapshot } from "../../layerRun/layerRunSnapshot";
import type { ProbeMenuRequest } from "./probeMenuSlice";

/** How close to a stroke or a dot still counts as on it, in screen pixels. */
export const SHAPE_HIT_TOLERANCE_PX = 6;

/** The layers `probeAtPixel` reads (structural: the scene store's `layers`). */
type PixelLayer = Parameters<typeof runnableLayers>[0][number] & { id: string; visible?: boolean };

export type ProbeAtPixelInput = {
  /** The click ray, in world space. */
  ray: THREE.Ray;
  /** The click in canvas pixels: the anchor when the ray meets nothing. */
  canvasPoint: { x: number; y: number };
  camera: THREE.Camera;
  controls: unknown;
  displayMode: DisplayMode;
  layers: readonly PixelLayer[];
  viewer: {
    currentZ: number;
    cropBox: LayerRunSnapshot["cropBox"];
    cropPhase: string;
    dimSelections: LayerRunSnapshot["dimSelections"];
    worldSelections: LayerRunSnapshot["worldSelections"];
    layerAxisInstants: LayerRunSnapshot["layerAxisInstants"];
    dataLayerId: string | null;
    probeLayerId: string | null;
    pickLayerId: string | null;
    worldUnitsPerPixel: number;
    trackables: Parameters<typeof contentPointAlongRay>[1];
    rayProbes: ReadonlyMap<string, RayProbe>;
  };
  visibleRois: RoiSelectionState["visibleRois"];
  /** The shape the pointer is on: always listed (in 3D the volume's hit may
   * lie behind a shape drawn in front of it), and first. */
  hoveredRoi: SelectedRoi | null;
};

/**
 * What is at a pixel of the canvas — everything the probe menu
 * (`ProbeFloat`) shows except the mesh, whose id-buffer pick answers a frame
 * later (`shell/SceneProbeMenu`). Event-time reads only, handed in.
 *
 * - **The point.** 2D: where the ray meets the slice on screen. 3D: where it
 *   stops in the probe layer's volume (its `rayProbes` entry: the layer the
 *   control bar's target picker chose, else any visible volume that
 *   answers); with none answering — nothing resident yet, no volume — the
 *   middle of its chord through the nearest layer box, which places the menu
 *   but reads nothing.
 * - **The readout**: a hit owned by no layer, so every visible layer is read
 *   at the point (`readInfoLayers`, by `ProbeFloat`, again as bricks land).
 * - **The shapes** overlapping the point (`roisAtPoint`).
 * - **The layer** the scene runs on, cut as it is on screen — what the
 *   right-click float ran on.
 */
export const probeAtPixel = (
  input: ProbeAtPixelInput,
): Omit<ProbeMenuRequest, "serial" | "mesh" | "recenter"> => {
  const { ray, displayMode, layers, viewer } = input;
  const flat = displayMode === "2D";

  let world: [number, number, number] | null = null;
  let hit: ProbeResult | null = null;
  if (flat) {
    const at = ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 0, 1), -viewer.currentZ), new THREE.Vector3());
    if (at) {
      world = [at.x, at.y, at.z];
      hit = pointReadout(world, "plane");
    }
  } else {
    const volume = probeVolumes(input);
    if (volume?.worldPos) {
      world = volume.worldPos;
      hit = pointReadout(world, volume.strategy);
    } else {
      world = contentPointAlongRay(ray, viewer.trackables, viewer.cropBox);
    }
  }

  const rois = world ? shapesAt(input, world) : [];
  const anchor: ClickAnchor = world
    ? { kind: "world", point: world }
    : fallbackAnchor(input);

  const snapshot: LayerRunSnapshot = {
    displayMode,
    currentZ: viewer.currentZ,
    cropBox: viewer.cropBox,
    dimSelections: viewer.dimSelections,
    worldSelections: viewer.worldSelections,
    layerAxisInstants: viewer.layerAxisInstants,
  };
  // Mid-gesture the crop box is half drawn: not a selection to run on.
  const [runLayer] =
    viewer.cropPhase === "idle"
      ? runnableLayers(layers, effectiveDataLayerId(viewer.dataLayerId, layers), snapshot)
      : [];

  return {
    anchor,
    world,
    hit,
    maskObject: flat ? null : maskObjectAlong(input),
    rois,
    layerRun: runLayer ? { layerId: runLayer.id, snapshot } : null,
  };
};

/** A readout at `world` owned by no layer: `readInfoLayers` then reads every
 * visible layer at it, the probe layer included. */
export const pointReadout = (
  world: [number, number, number],
  strategy: ProbeResult["strategy"],
): ProbeResult => ({
  layerId: "",
  localPos: [0, 0, 0],
  voxelIndex: [0, 0, 0],
  worldPos: world,
  strategy,
  origin: "click",
  purpose: "readout",
  values: [],
  provenance: { source: "pending", level: 0 },
  dtype: "",
  sliceSignature: "",
});

/** The probe layer's answer first, then any other visible volume's. */
const probeVolumes = ({ ray, layers, viewer }: ProbeAtPixelInput): ProbeResult | null => {
  const first = effectiveHitLayerId(viewer, layers);
  const order = [...(first ? [first] : []), ...readableLayerIds(layers).filter((id) => id !== first)];
  for (const layerId of order) {
    const probe = viewer.rayProbes.get(layerId)?.(ray);
    if (probe) return probe;
  }
  return null;
};

/** The nearest object any visible mask draws along the ray. */
const maskObjectAlong = ({ ray, layers, viewer }: ProbeAtPixelInput): ProbeMenuRequest["maskObject"] => {
  let nearest: { layerId: string; label: number; distance: number } | null = null;
  for (const layer of layers) {
    if (layer.__typename !== "LabelLayer" || layer.visible === false) continue;
    const probe = viewer.rayProbes.get(layer.id)?.(ray);
    const label = probe?.values[0]?.value;
    if (!probe?.worldPos || label == null) continue;
    const distance = ray.origin.distanceTo(new THREE.Vector3(...probe.worldPos));
    if (!nearest || distance < nearest.distance) nearest = { layerId: layer.id, label, distance };
  }
  return nearest && { layerId: nearest.layerId, label: nearest.label };
};

const shapesAt = (
  { displayMode, viewer, visibleRois, hoveredRoi }: ProbeAtPixelInput,
  world: [number, number, number],
): VisibleRoi[] => {
  const tolerance = Math.max(viewer.worldUnitsPerPixel, 0) * SHAPE_HIT_TOLERANCE_PX;
  const hits = roisAtPoint(
    visibleRois,
    { x: world[0], y: world[1], z: displayMode === "2D" ? null : world[2] },
    tolerance,
    hoveredRoi?.id ?? null,
  );
  const hovered = hoveredRoi ? findVisibleRoi(visibleRois, hoveredRoi.id) : undefined;
  return hovered && !hits.some((roi) => roi.id === hovered.id) ? [hovered, ...hits] : hits;
};

/** No content under the click: in 3D the plane through the orbit pivot,
 * facing the eye, so the menu still follows the camera; else the pixel. */
const fallbackAnchor = ({ ray, camera, controls, canvasPoint, displayMode }: ProbeAtPixelInput): ClickAnchor => {
  if (displayMode !== "2D") {
    const pivot = readControlsTarget(controls) ?? new THREE.Vector3();
    const facing = camera.getWorldDirection(new THREE.Vector3()).negate();
    const at = ray.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(facing, pivot), new THREE.Vector3());
    if (at) return { kind: "world", point: [at.x, at.y, at.z] };
  }
  return { kind: "screen", point: canvasPoint };
};
