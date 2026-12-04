// @vitest-environment jsdom
// The store transitively imports app modules that read `window` at import time.
import { describe, expect, it } from "vitest";
import { VIEW_PLANES, type ViewPlane } from "@/core/data/scene/coords/viewAxes";
import { Blending, ColorMap, type SceneFragment } from "@/mikro/api/graphql";
import { voxelToPhysicalZ, buildAffineMatrix, getLayerZSize } from "../coords/worldTransform";
import { createSceneStore } from "./sceneStore";

/**
 * A NIfTI scan as the server places it (scene 244, `t2f.nii.gz`): c,z,y,x
 * voxels onto a z,y,x world with offsets and x mirrored — not the identity.
 */
const AXES = [
  { name: "c", type: "CHANNEL", order: 0 },
  { name: "z", type: "SPACE", order: 1 },
  { name: "y", type: "SPACE", order: 2 },
  { name: "x", type: "SPACE", order: 3 },
];
const SHAPE = [1, 182, 218, 182];
const LENS = {
  __typename: "ArrayLens",
  id: "lens",
  shape: SHAPE,
  axisNames: ["c", "z", "y", "x"],
  slices: [],
  coordinateSystem: { id: "lens-cs", axes: AXES },
  dataset: {
    id: "ds",
    name: "t2f",
    axisNames: ["c", "z", "y", "x"],
    shape: SHAPE,
    dataArrays: [{ level: 0, store: { id: "s0", dtype: "float32", shape: SHAPE, chunks: SHAPE }, coordinateSystem: { id: "lens-cs" } }],
  },
};
const LAYER = {
  __typename: "IntensityLayer",
  kind: "INTENSITY",
  id: "t2f",
  name: null,
  blending: Blending.Additive,
  opacity: 1,
  order: 0,
  visible: true,
  pathToWorld: [],
  lens: LENS,
  intensityColormap: ColorMap.Grey,
  color: null,
  climMin: 0,
  climMax: 1,
  gamma: 1,
  projectionMode: null,
  asAffine: {
    inputAxes: ["c", "z", "y", "x"],
    outputAxes: ["z", "y", "x"],
    total: true,
    fields: [],
    matrix: [
      [0, 1, 0, 0, -72],
      [0, 0, 1, 0, -126],
      [0, 0, 0, -1, 90],
    ],
  },
};
const scene = () =>
  ({
    id: "244",
    preferredView: "THREE_D",
    layers: [LAYER],
    worldCoordinateSystem: {
      id: "w",
      name: "scanner",
      axes: [
        { name: "z", type: "SPACE", order: 0 },
        { name: "y", type: "SPACE", order: 1 },
        { name: "x", type: "SPACE", order: 2 },
      ],
    },
  }) as unknown as SceneFragment;

/** The world span the flat view's depth slider covers, from the layer the store built. */
const depthSpan = (plane: ViewPlane) => {
  const layer = createSceneStore({ scene: scene(), viewAxes: VIEW_PLANES[plane] }).getState().layers[0];
  const affine = buildAffineMatrix(layer);
  const slices = getLayerZSize(layer)!;
  return { axis: layer.zAxis, slices, first: voxelToPhysicalZ(affine, 0), last: voxelToPhysicalZ(affine, slices - 1) };
};

describe("a store built for a view places its layers under that view", () => {
  // The first build once composed placements without the view (`scene`, not
  // the store's transform context), so XZ and YZ read depth off world z: one
  // constant value, a slider that could not move and an empty panel.
  it.each([
    ["XY", "z", 182, -72, 109],
    ["XZ", "y", 218, -126, 91],
    ["YZ", "x", 182, 90, -91],
  ] as const)("%s scrubs world %s", (plane, axis, slices, first, last) => {
    expect(depthSpan(plane)).toEqual({ axis, slices, first, last });
  });
});
