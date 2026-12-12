import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { Blending } from "../../../../api/graphql";
import { layerVoxelBox } from "../../platform/coords/layerVoxelBox";
import { buildAffineMatrix } from "../../platform/coords/worldTransform";
import { resolveAxisIndices } from "../../platform/model/dims";
import { isLabelLayerState } from "../../platform/model/layerModel";
import { isPlaceable } from "../../platform/model/placeable";
import { type LayerState, useSceneStore, useSceneStoreApi } from "../../platform/stores/sceneStore";

/**
 * Drawn before everything else, so a layer's additive light lands on black
 * wherever the layer is, and the page shows everywhere it is not.
 */
const BACKING_ORDER = -1_000_000;

/** Never hit: a click, a hover or the probe goes through it to what is drawn on it. */
const noRaycast = () => undefined;

/** Whether a layer is light added onto black (a fluorescence channel), so it needs black under it. */
export const needsBacking = (layer: LayerState): boolean =>
  layer.visible !== false && !isLabelLayerState(layer) && (layer.blending ?? Blending.Additive) === Blending.Additive && isPlaceable(layer);

/** The layer's voxels as a box, placed by its affine: exactly where its bricks render. Null without a spatial extent. */
const backingBox = (layer: LayerState): { center: THREE.Vector3; size: THREE.Vector3; matrix: THREE.Matrix4 } | null => {
  const { xPos, yPos } = resolveAxisIndices(layer.lens.axisNames, layer);
  if (xPos === -1 || yPos === -1) return null;
  const { min, max } = layerVoxelBox(layer);
  if (max[0] <= min[0] || max[1] <= min[1]) return null;
  // A single plane still gets a little depth, so the box has faces to draw.
  const depth = Math.max(max[2] - min[2], 1);
  return {
    center: new THREE.Vector3((min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2),
    size: new THREE.Vector3(max[0] - min[0], max[1] - min[1], depth),
    matrix: buildAffineMatrix(layer),
  };
};

type Box = NonNullable<ReturnType<typeof backingBox>>;

/**
 * What the boxes depend on, as one string: each backed layer's id and placed
 * box. The component re-renders when a box moves, appears or goes, never on a
 * contrast or colour edit (the scene store's no-whole-array rule).
 */
const backingKey = (layers: readonly LayerState[]): string =>
  layers
    .filter(needsBacking)
    .map((layer) => {
      const box = backingBox(layer);
      return box ? `${layer.id}|${[...box.center.toArray(), ...box.size.toArray(), ...box.matrix.elements].join(",")}` : "";
    })
    .filter(Boolean)
    .join(";");

const Backing = ({ box, material }: { box: Box; material: THREE.Material }) => {
  const geometry = useMemo(() => new THREE.BoxGeometry(box.size.x, box.size.y, box.size.z), [box]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <group matrixAutoUpdate={false} matrix={box.matrix}>
      <mesh geometry={geometry} material={material} position={box.center} renderOrder={BACKING_ORDER} frustumCulled={false} raycast={noRaycast} />
    </group>
  );
};

/**
 * See-through canvas (the light theme): the page shows around the data, and
 * each fluorescence layer sits on its own black box, its footprint in 2D and
 * its silhouette in 3D, so its light is added onto black, never onto white.
 * Label and alpha-blended layers need none: they cover what is under them.
 *
 * The box writes no depth, so the volume pass never takes it for an occluder
 * that would end its rays; it is opaque, so the additive light over it keeps
 * the canvas opaque there.
 */
export const ImageBacking = () => {
  const key = useSceneStore((s) => backingKey(s.layers));
  const sceneApi = useSceneStoreApi();
  // Read once per key: the boxes as they stand when it changed.
  const boxes = useMemo(
    () =>
      sceneApi
        .getState()
        .layers.filter(needsBacking)
        .flatMap((layer) => {
          const box = backingBox(layer);
          return box ? [{ id: layer.id, box }] : [];
        }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the key is the dependency
    [key, sceneApi],
  );
  const material = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: 0x000000,
        side: THREE.DoubleSide,
        depthWrite: false,
        depthTest: false,
        toneMapped: false,
      }),
    [],
  );
  useEffect(() => () => material.dispose(), [material]);
  return (
    <>
      {boxes.map(({ id, box }) => (
        <Backing key={id} box={box} material={material} />
      ))}
    </>
  );
};
