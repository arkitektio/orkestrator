import * as THREE from "three";
import { NodeMaterial } from "three/webgpu";
import * as TSLTyped from "three/tsl";

import type { LayerBrickPool } from "../bricks/residency/brickResidency";
import { GOLDEN_RATIO_CONJUGATE } from "../../platform/gpu/instanceColormaps";
import {
  identityPaletteTexture,
  setMeasurePalette,
} from "../../platform/gpu/measurePalette";
import { emitValueLutColor, identityValueLutTexture } from "../../platform/gpu/valueLutNodes";
import { BRICK_CELL_SIZE } from "../bricks/gpu/brickCells";
import {
  emitCachedResidency,
  emitPlaneBaseVoxel,
  emitResolveBrickResidency,
  makeResidencyCache,
  makeTraversalNodes,
  texture3DLoad,
  type PlaneBuildOptions,
  type ResidencyCell,
  type ResolvedResidency,
  type TraversalNodesPublic,
  type UniformNodeLike,
} from "../bricks/gpu/brickNodeMaterials";
import {
  emitPlaneClipDiscard,
  emitVolumeRayBounds,
  makeClipUniforms,
  makeVolumeRayNodes,
  makeVolumeRayUniforms,
  MAX_RAY_STEPS,
  type ClipUniformNodes,
} from "../bricks/gpu/volumeRayNodes";
import type { LabelUniformData } from "./labelUniforms";

// Same dynamic-typing bargain as `brickNodeMaterials.ts`: three's TSL TypeScript
// surface lags the runtime API (int/ivec3 uniforms, node-valued Loop bounds,
// method chaining on swizzles). The node GRAPH is typed dynamically; the uniform
// records the layer components write to are hand-typed below.
/* eslint-disable @typescript-eslint/no-explicit-any */
const TSL = TSLTyped as any;
const {
  Break,
  Continue,
  Discard,
  Fn,
  If,
  Loop,
  float,
  floor,
  fract,
  int,
  ivec2,
  ivec3,
  length,
  max,
  min,
  select,
  texture,
  textureLoad,
  uniform,
  vec3,
  vec4,
} = TSL;

/**
 * The label mask's material: raw object ids in, a colour per object out.
 *
 * A SIBLING of `brickNodeMaterials.ts` rather than a third factory inside it.
 * That module is wall-to-wall channel compositor — `makeChannelNodes`,
 * `chParamsA/B`, the colormap atlas, `makeChannelNormalize`, `makePhasorValue`,
 * `makeCursorHit` — and a label uses none of it. What IS shared is imported:
 * `makeTraversalNodes` and `emitResolveBrickResidency` are the level walk, and
 * they must stay in lockstep with the CPU mirror in `brickResidency`, so there
 * is exactly one copy.
 *
 * WHAT THIS DELIBERATELY DOES NOT DO, each for a stated reason:
 *
 *  - **No `channelNormalize`.** That is the bug the old stub documented: an
 *    int32 id normalized against the dtype range `[-2^31, 2^31)` lands every id
 *    within ~2e-5 of 0.5, painting the whole mask one flat colour. The raw
 *    sample IS the answer here.
 *  - **No clim, gamma or invert.** A contrast curve over object ids is
 *    meaningless.
 *  - **No colormap.** A ramp would impose an order ids do not have; they hash to
 *    distinct hues instead (or take a `colorBys` entry's colour, which arrives
 *    with the LUT).
 *  - **No tricubic / zoom-smoothing tap.** An interpolated id is a *different
 *    object* — a smoothed boundary between ids 4 and 91 reads as id 47.
 *  - **No `AdditiveBlending`.** `commonMaterialSettings` forces it, and a mask
 *    added over an image washes both out. A label composites normally, with real
 *    alpha, which is why it configures its material itself.
 */

/** Public shape of the label material's own uniform nodes. */
export type LabelMaterialNodes = TraversalNodesPublic & ClipUniformNodes & {
  uDesiredLevel: UniformNodeLike<number>;
  uSlabBaseZ: UniformNodeLike<number>;
  uBaseShape: UniformNodeLike<THREE.Vector3>;
  uSeed: UniformNodeLike<number>;
  uBackground: UniformNodeLike<number>;
  uOpacity: UniformNodeLike<number>;
  uSaturation: UniformNodeLike<number>;
  uValue: UniformNodeLike<number>;
  /** 1 = draw only object BOUNDARIES; 0 = fill. 2D only. */
  uContour: UniformNodeLike<number>;
  /** Outline width, in CSS pixels of the screen — not in voxels: an outline is a
   * drawing aid, and a voxel is anything from a fraction of a pixel to an inch. */
  uContourWidth: UniformNodeLike<number>;
  /** 1 = the LUT's rgb REPLACES the hue hash; 0 = hash it. */
  uLutColorize: UniformNodeLike<number>;
  /** 1 = the LUT's alpha may discard the fragment; 0 = ignore it. */
  uLutFilter: UniformNodeLike<number>;
  /** Subtract from an id to get its LUT slot (`labelColorLut`'s `idOffset`). */
  uLutIdOffset: UniformNodeLike<number>;
  uLutWidth: UniformNodeLike<number>;
  uLutHeight: UniformNodeLike<number>;
  /** The range the codes were quantised over, at build time. */
  uLutValueMin: UniformNodeLike<number>;
  uLutValueMax: UniformNodeLike<number>;
  /** The window the user is looking through. Live — moving it is not a rebuild. */
  uLutClimMin: UniformNodeLike<number>;
  uLutClimMax: UniformNodeLike<number>;
  /** 1 = an object at or below the window's bottom is not drawn (`hideBelowMin`). */
  uLutHideBottom: UniformNodeLike<number>;
  /** The id drawn picked out, every other object dimmed; negative = none. */
  uSelectedId: UniformNodeLike<number>;
};

export type LabelMaterialBundle = { material: NodeMaterial; nodes: LabelMaterialNodes };

/**
 * A 1x1 "visible, no value" LUT — the identity, bound from the start.
 *
 * Always having a texture bound is deliberate: swapping a texture is a uniform
 * write, whereas adding one to the graph later would be a recompile. The code is
 * `CODE_NO_VALUE`, which means "leave the hue hash alone and hide nothing", so a
 * mask with no colouring renders identically whether the real LUT has arrived
 * or not.
 *
 * It must share the real table's FORMAT as well as its meaning: the LUT is RG8
 * now, and rebinding an RGBA8 placeholder when a colouring is switched off would
 * be a format mismatch on every switch-off.
 *
 * (This also makes the old docstring true for the first time. It claimed an
 * uncovered id "keeps the identity texel and therefore its hue hash"; with a
 * white RGBA texel and `uLutColorize = 1`, `mix(hashed, vec3(1), 1)` is white,
 * so uncovered ids actually rendered WHITE. The sentinel zeroes the mix instead.)
 */
/**
 * A 1x1 white palette — bound from the start for the same reason the identity
 * LUT is: the sampler must exist in the graph before any colouring arrives, or
 * binding one later is a recompile.
 *
 * White rather than a real ramp because `uLutColorize` is 0 until a colouring
 * lands, so nothing samples it; and if anything did, white is the identity the
 * old RGBA table used.
 */
const createIdentityPalette = identityPaletteTexture;

/** The shared RG8 decode — one implementation for masks and meshes; see
 *  `platform/gpu/valueLutNodes.ts` for the contract it enforces. */
const emitLutColor = emitValueLutColor;

/**
 * The raw object id at a RESOLVED position, or −1 where nothing is resident.
 *
 * The whole reason this module exists, and the one place precision matters.
 * `round` (via `floor(x + 0.5)`) is not cosmetic: on an `r8` atlas the sample
 * comes back as `k/255` and `uAtlasScale` is 255, so `k/255*255` is only
 * approximately `k` — 6.99999 for 7. Every downstream comparison is an integer
 * identity test (`== background`, the hue hash, a LUT slot index, a contour's
 * neighbour test), and all of them break silently on that.
 *
 * `texture3DLoad` (an unfiltered fetch at an integer texel) rather than
 * `texture3D`: in 3D the pool's atlas is allocated with LINEAR filtering because
 * `spec.border` is 1, and a linear tap between two ids returns an id that is
 * neither. `floor(texel)` is the correct integer index — texel centres sit at
 * half-integers, which the tricubic path in the image material pins.
 *
 * −1 for "nothing resident" rather than 0 or the background: it has to be a value
 * no real id can take, so a streaming-in region reads as ABSENT rather than as an
 * object. For the contour that is the difference between no outline and an
 * outline drawn around the whole loading frontier.
 *
 * `named` keeps each call's vars distinct — `emitResolveBrickResidency` declares
 * named vars and TSL inlines bodies into one scope, which is the silent-shadowing
 * mechanism this module's sibling has been bitten by before.
 */
const emitDecodeId = (t: any, resolved: ResolvedResidency, named: string): any => {
  const id = float(0.0).toVar(`${named}Id`);
  If(resolved.status.lessThan(0.5), () => {
    id.assign(-1.0);
  })
    .ElseIf(resolved.status.greaterThan(1.5), () => {
      // EMPTY (uniform) brick: the value rode in the page entry, already decoded
      // 24-bit-exact for a label pool (see `EmptyValueBits`). A mask is MOSTLY
      // uniform bricks, so this is the common branch, not the rare one.
      id.assign(floor(resolved.emptyValue.add(0.5)));
    })
    .Else(() => {
      const tap = texture3DLoad(t.brickAtlas, ivec3(floor(resolved.texelBase)));
      id.assign(floor(tap.r.mul(t.uAtlasScale).add(0.5)));
    });
  return id;
};

/**
 * The id at an arbitrary base-voxel position — a FULL residency resolve plus a
 * tap, which is what one neighbour sample costs.
 *
 * Not a cheap offset on the centre's texel: a neighbour one voxel away may live
 * in a different brick, at a different level, or in a brick that is not resident
 * at all, and reading past a slot's border would sample another object's data (or
 * another channel's slab). The level walk is the only correct answer.
 */
const emitIdAt = (
  t: any,
  baseVoxel: any,
  desiredLevel: any,
  named: string,
  slabZ = true,
): any =>
  emitDecodeId(
    t,
    // `name` threads the per-call prefix into the resolver's own vars — the
    // contour emits one FULL resolve per neighbour, and unprefixed emissions
    // collided on the default `res*` names (a TSL rename warning per var per
    // neighbour, drowning out the real-shadowing signal those names guard).
    emitResolveBrickResidency(t, baseVoxel, desiredLevel, { slabZ, name: named }),
    named,
  );

/** `at` lies in the box in which the centre's residency lookup is the answer.
 * z only on a cut: a slab's samples share one z, and its box ignores the slab
 * walk's per-level recentring. */
const insideCell = (cell: ResidencyCell, at: any, oblique: boolean): any => {
  const p = vec3(at);
  const inPlane = p.x
    .greaterThanEqual(cell.boxMin.x)
    .and(p.y.greaterThanEqual(cell.boxMin.y))
    .and(p.x.lessThan(cell.boxMax.x))
    .and(p.y.lessThan(cell.boxMax.y));
  return oblique
    ? inPlane.and(p.z.greaterThanEqual(cell.boxMin.z)).and(p.z.lessThan(cell.boxMax.z))
    : inPlane;
};

/**
 * The id near an already resolved pixel. Nearly every neighbour lies in the
 * centre's own brick, where its place in the atlas is arithmetic and a uniform
 * brick needs no fetch at all; only past the brick's box does it pay the walk
 * `emitIdAt` makes. Both give the same id: inside the box the walk provably
 * stops at the same page entry (`shaderspec/residencyCache.ts`).
 */
const emitNearbyId = (
  t: any,
  centre: ResolvedResidency & { cell?: ResidencyCell },
  centreId: any,
  at: any,
  desiredLevel: any,
  named: string,
  oblique: boolean,
): any => {
  const cell = centre.cell!;
  const id = float(-1.0).toVar(`${named}Nearby`);
  If(insideCell(cell, at, oblique), () => {
    If(centre.status.greaterThan(1.5), () => {
      id.assign(centreId);
    }).ElseIf(centre.status.greaterThan(0.5), () => {
      const levelVoxel = TSL.clamp(
        vec3(at).div(cell.levelScale),
        vec3(0.0),
        cell.levelShape.sub(0.5001),
      );
      const texel = vec3(centre.slotOriginTexel)
        .add(float(t.uBrickBorder))
        .add(levelVoxel.sub(cell.brickOrigin))
        .toVar(`${named}NearbyTexel`);
      // The slab's z was picked (and recentred) by the centre's walk.
      if (!oblique) texel.z.assign(centre.texelBase.z);
      const tap = texture3DLoad(t.brickAtlas, ivec3(floor(texel)));
      id.assign(floor(tap.r.mul(t.uAtlasScale).add(0.5)));
    });
  }).Else(() => {
    id.assign(emitIdAt(t, at, desiredLevel, `${named}Far`, !oblique));
  });
  return id;
};

/**
 * Object id → a hue, the same golden-ratio scatter the fabriks instance palette
 * uses (`instanceHue`), so consecutive ids land far apart on the wheel. `uSeed`
 * shifts the whole sequence — that is what `LabelRender.seed` is for.
 *
 * HSV→RGB inline at S/V fixed by the uniforms: a full colour-space helper would
 * be more machinery than one hue ramp needs.
 */
const emitHueColor = (hue: any, saturation: any, value: any): any => {
  const h = fract(hue).mul(6.0).toVar("lblH");
  const c = float(value).mul(saturation).toVar("lblC");
  const x = c.mul(float(1.0).sub(h.mod(2.0).sub(1.0).abs())).toVar("lblX");
  const m = float(value).sub(c).toVar("lblM");
  const sector = floor(h).toVar("lblSector");
  const rgb = vec3(0.0).toVar("lblRgb");
  If(sector.lessThan(1.0), () => rgb.assign(vec3(c, x, 0.0)))
    .ElseIf(sector.lessThan(2.0), () => rgb.assign(vec3(x, c, 0.0)))
    .ElseIf(sector.lessThan(3.0), () => rgb.assign(vec3(0.0, c, x)))
    .ElseIf(sector.lessThan(4.0), () => rgb.assign(vec3(0.0, x, c)))
    .ElseIf(sector.lessThan(5.0), () => rgb.assign(vec3(x, 0.0, c)))
    .Else(() => rgb.assign(vec3(c, 0.0, x)));
  return rgb.add(vec3(m));
};

/**
 * Material settings for a mask drawn OVER something.
 *
 * Not `commonMaterialSettings`: that sets `AdditiveBlending`, which is right for
 * compositing fluorescence channels and wrong for a mask — an additively blended
 * label washes out whatever is under it instead of covering it.
 */
const labelMaterialSettings = (material: NodeMaterial) => {
  material.transparent = true;
  material.blending = THREE.NormalBlending;
  material.depthWrite = false;
  material.depthTest = false;
  material.lights = false;
  // A reflected placement (negative determinant) flips the plane quad's
  // winding; FrontSide would cull the mask. Same reasoning as the image plane
  // in brickNodeMaterials.ts. The volume material overrides this to BackSide.
  material.side = THREE.DoubleSide;
};

/** What an object that is not the selected one keeps of its strength. */
const UNSELECTED_STRENGTH = 0.25;

/** 1 for the selected object, and for all of them while none is. */
const emitSelectionDim = (id: any, uSelectedId: any) =>
  select(
    uSelectedId.greaterThan(-0.5).and(id.sub(uSelectedId).abs().greaterThan(0.5)),
    float(UNSELECTED_STRENGTH),
    float(1.0),
  );

/** Pick one object out of a mask, or none. A uniform write in both materials. */
export function setLabelSelection(nodes: Pick<LabelMaterialNodes, "uSelectedId">, objectId: number | null): void {
  nodes.uSelectedId.value = objectId ?? -1;
}

export function createLabelPlaneNodeMaterial(
  pool: LayerBrickPool,
  dataRange: { minValue: number; maxValue: number },
  labelData: LabelUniformData,
  options?: PlaneBuildOptions,
): LabelMaterialBundle {
  const oblique = options?.oblique === true;
  const t = makeTraversalNodes(pool, dataRange);

  const uDesiredLevel = uniform(0, "int");
  /** INTEGER base slab z — the slab-mode resolve does the per-level floor +
   * recenter itself (see emitResolveBrickResidency), so no +0.5 here. */
  const uSlabBaseZ = uniform(0, "float");
  const clip = makeClipUniforms();
  const uBaseShape = uniform(new THREE.Vector3(1, 1, 1), "vec3");
  const uSeed = uniform(labelData.seed, "float");
  const uBackground = uniform(labelData.background, "float");
  const uOpacity = uniform(labelData.planeOpacity, "float");
  const uSaturation = uniform(labelData.saturation, "float");
  const uValue = uniform(labelData.value, "float");
  const uContour = uniform(labelData.contour ? 1 : 0, "float");
  const uContourWidth = uniform(labelData.contourWidth, "float");
  const uLutColorize = uniform(0, "float");
  const uLutFilter = uniform(0, "float");
  const uLutIdOffset = uniform(0, "float");
  const uLutWidth = uniform(1, "float");
  const uLutHeight = uniform(1, "float");
  // The build-time quantisation range and the live window. Created
  // unconditionally: a conditional node is a graph change and therefore a
  // recompile, which is exactly the contract this module keeps.
  const uLutValueMin = uniform(0, "float");
  const uLutValueMax = uniform(1, "float");
  const uLutClimMin = uniform(0, "float");
  const uLutClimMax = uniform(1, "float");
  const uLutHideBottom = uniform(0, "float");
  const uSelectedId = uniform(-1, "float");
  const identityPalette = createIdentityPalette();
  const lutPalette = texture(identityPalette);
  const identityLut = identityValueLutTexture();
  const lut = texture(identityLut);

  const material = new NodeMaterial();
  labelMaterialSettings(material);

  material.fragmentNode = Fn(() => {
    // Quad uv → base voxel space, identical to the image plane's mapping so the
    // two register pixel-for-pixel. Corner-anchored, no flip.
    const baseVoxel = emitPlaneBaseVoxel(uBaseShape, uSlabBaseZ, options, "lblBaseVoxel");
    // One device pixel, in base voxels, along the screen's x and y. Taken here,
    // before any branch. A cut's lie along the cut by construction.
    const pxU = vec3(TSL.dFdx(baseVoxel)).toVar("lblPxU");
    const pxV = vec3(TSL.dFdy(baseVoxel)).toVar("lblPxV");
    emitPlaneClipDiscard(baseVoxel, clip, { continuousZ: oblique });

    const resolved = emitResolveBrickResidency(t, baseVoxel, uDesiredLevel, {
      slabZ: !oblique,
      cellBox: true,
    });

    const centre = emitDecodeId(t, resolved, "lblCenter");

    // Nothing resident anywhere along the chain: transparent, not black. A mask
    // still streaming in must not paint over the image under it.
    Discard(centre.lessThan(-0.5));

    const isBackground = (id: any) => id.sub(uBackground).abs().lessThan(0.5);
    /** The object this pixel shows. The background id is the mask's "no object
     * here" and is painted fully transparent (below) — most of a mask IS
     * background — unless an edge pixel's neighbourhood reaches an object. */
    const id = centre.toVar("lblId");
    const coverage = float(1.0).toVar("lblCoverage");
    const outlined = uContour.greaterThan(0.5);
    const outlinePx = max(uContourWidth, 0.5).mul(TSL.screenDPR).toVar("lblOutlinePx");

    // A UNIFORM brick that also holds everything this pixel would look at has
    // no edge to find: no neighbour is read. Most of a mask is that.
    const reach = vec3(pxU)
      .abs()
      .add(vec3(pxV).abs())
      .mul(select(outlined, outlinePx.add(0.5), float(0.5)))
      .toVar("lblReach");
    const flat = resolved.status
      .greaterThan(1.5)
      .and(insideCell(resolved.cell!, vec3(baseVoxel).sub(reach), oblique))
      .and(insideCell(resolved.cell!, vec3(baseVoxel).add(reach), oblique))
      .toVar("lblFlat");

    If(flat.not(), () => {
      // SMOOTH EDGES: four samples inside the pixel (a rotated grid), and the
      // share of them that lie on an object is the pixel's alpha. Ids cannot be
      // interpolated, but how much of a pixel they cover can.
      Loop(
        { start: int(0), end: int(4), type: "int", condition: "<", name: "lblSs" },
        ({ lblSs }: any) => {
          const n = int(lblSs);
          const u = select(n.lessThan(2), select(n.equal(0), 0.125, -0.125), select(n.equal(2), 0.375, -0.375));
          const v = select(n.lessThan(2), select(n.equal(0), 0.375, -0.375), select(n.equal(2), -0.125, 0.125));
          const at = vec3(baseVoxel).add(pxU.mul(u)).add(pxV.mul(v)).toVar("lblSsAt");
          const other = emitNearbyId(t, resolved, centre, at, uDesiredLevel, "lblSs", oblique);
          // Unmapped is not "background": it is unknown, and counts as the centre.
          If(isBackground(select(other.lessThan(-0.5), centre, other)), () => {
            coverage.subAssign(0.25);
          }).ElseIf(isBackground(id), () => {
            id.assign(other);
          });
        },
      );
    });
    Discard(isBackground(id));

    // --- outline: draw only where this object meets something else ---------
    // Looked for on the INSIDE of each object, so two touching objects show two
    // boundaries rather than one shared seam. Four directions at half a pixel
    // short of the width (certainly on the line) and half a pixel past it (its
    // soft inner edge).
    If(outlined, () => {
      const edge = float(0.0).toVar("lblEdge");
      If(flat.not(), () => {
        Loop(
          { start: int(0), end: int(8), type: "int", condition: "<", name: "lblOl" },
          ({ lblOl }: any) => {
            const n = int(lblOl);
            const near = n.lessThan(4);
            const dir = n.mod(4);
            const radius = select(near, max(outlinePx.sub(0.5), 0.5), outlinePx.add(0.5));
            const step = select(dir.lessThan(2), pxU, pxV)
              .mul(select(dir.mod(2).equal(0), radius, radius.negate()));
            const at = vec3(baseVoxel).add(step).toVar("lblOlAt");
            const other = emitNearbyId(t, resolved, centre, at, uDesiredLevel, "lblOl", oblique);
            // An unmapped neighbour (−1) is not a different object — see
            // `emitDecodeId`. Past the mask's rim the lookup clamps, so an
            // object touching the rim has no outline there.
            If(other.greaterThan(-0.5).and(other.sub(id).abs().greaterThan(0.5)), () => {
              edge.assign(max(edge, select(near, float(1.0), float(0.5))));
            });
          },
        );
      });
      Discard(edge.lessThan(0.25));
      coverage.mulAssign(edge);
    });

    // The colour LUT: one texel per object, `rgb` its colouring and `a` its
    // visibility under the AND of every active rule. Indexed by `id - offset`,
    // decomposed the way fabriks decomposes an ordinal — slots run past any
    // backend's max texture width, so the table is 2D.
    const slot = id.sub(uLutIdOffset).toVar("lblSlot");
    const lutTexel = textureLoad(
      lut,
      ivec2(
        int(slot.mod(uLutWidth)),
        int(floor(slot.div(uLutWidth))),
      ),
    ).toVar("lblLut");

    const hue = fract(id.add(uSeed).mul(GOLDEN_RATIO_CONJUGATE));
    const hashed = emitHueColor(hue, uSaturation, uValue);
    // A colouring REPLACES the hash rather than tinting it — the mask is showing
    // a measurement now, not object identity.
    const { code, rgb, atBottom } = emitLutColor(lutTexel, lutPalette, hashed, {
      uLutColorize,
      uLutValueMin,
      uLutValueMax,
      uLutClimMin,
      uLutClimMax,
    });

    // A filter drops the fragment entirely rather than dimming it: the object is
    // not being de-emphasised, it is not being drawn. Visibility is a sentinel
    // code now rather than an alpha channel, because the table holds a value and
    // has no spare channel — see `valueLut.ts`.
    Discard(uLutFilter.greaterThan(0.5).and(code.greaterThan(float(65534.5))));

    // `hideBelowMin`: the bottom of the window is not painted with the
    // colormap's first colour, it is not drawn. What lets a gene read over an
    // H&E image — most bins of a slice are zero, and zero through a black-based
    // ramp is a black bin covering the tissue. A uniform and a test on the
    // already-decoded value, so toggling it or dragging the lower clim is never
    // a table rebuild.
    Discard(uLutHideBottom.greaterThan(0.5).and(atBottom.greaterThan(0.5)));

    return vec4(rgb, uOpacity.mul(coverage).mul(emitSelectionDim(id, uSelectedId)));
  })();

  return {
    material,
    nodes: {
      ...t,
      ...clip,
      uDesiredLevel,
      uSlabBaseZ,
      uBaseShape,
      uSeed,
      uBackground,
      uOpacity,
      uSaturation,
      uValue,
      uContour,
      uContourWidth,
      uLutColorize,
      uLutFilter,
      uLutIdOffset,
      uLutWidth,
      uLutHeight,
      uLutValueMin,
      uLutValueMax,
      uLutClimMin,
      uLutClimMax,
      uLutHideBottom,
      uSelectedId,
      lutPalette,
      lut,
      // Kept on the handle so `setLabelColorLut` can rebind it when the LUT is
      // switched off, and so it is never mistaken for a built texture to dispose.
      identityLut,
      identityPalette,
    } as unknown as LabelMaterialNodes,
  };
}

/**
 * Push changed label render settings to the uniforms. No graph change and no
 * recompile — the same contract `updateChannelNodes` keeps for the image path.
 */
export function updateLabelNodes(nodes: LabelMaterialNodes, data: LabelUniformData): void {
  nodes.uSeed.value = data.seed;
  nodes.uBackground.value = data.background;
  nodes.uOpacity.value = data.planeOpacity;
  nodes.uSaturation.value = data.saturation;
  nodes.uValue.value = data.value;
  nodes.uContour.value = data.contour ? 1 : 0;
  nodes.uContourWidth.value = data.contourWidth;
}

/**
 * The LUT-bearing subset both label materials share — the 2D plane and the 3D
 * first-hit raymarcher bind the same table and index it the same way, so one
 * setter serves both rather than each growing its own copy.
 */
export type LabelLutNodes = {
  uLutColorize: UniformNodeLike<number>;
  uLutFilter: UniformNodeLike<number>;
  uLutIdOffset: UniformNodeLike<number>;
  uLutWidth: UniformNodeLike<number>;
  uLutHeight: UniformNodeLike<number>;
  /** The range the codes were quantised over, at build time. */
  uLutValueMin: UniformNodeLike<number>;
  uLutValueMax: UniformNodeLike<number>;
  /** The window the user is looking through. Live — moving it is not a rebuild. */
  uLutClimMin: UniformNodeLike<number>;
  uLutClimMax: UniformNodeLike<number>;
  /** 1 = an object at or below the window's bottom is not drawn (`hideBelowMin`). */
  uLutHideBottom: UniformNodeLike<number>;
};

/**
 * Swap in a built colour LUT, or switch it off. A texture swap plus five uniform
 * writes — never a graph change, so no recompile (the same contract
 * `fabriksMaterial.setColorLut` keeps).
 *
 * Disposes the texture it replaces, EXCEPT the identity: that one is created per
 * material and must outlive every swap, because switching the LUT off rebinds it.
 */
export function setLabelColorLut(
  nodes: LabelLutNodes,
  lut: {
    texture: THREE.DataTexture | null;
    width: number;
    height: number;
    idOffset: number;
    /** The range the codes were quantised over. See `valueLut.ts`. */
    valueMin?: number;
    valueMax?: number;
  },
  modes: { colorize: boolean; filter: boolean },
): void {
  const handle = nodes as unknown as {
    lut: { value: THREE.DataTexture };
    identityLut?: THREE.DataTexture;
  };
  const previous = handle.lut.value;
  const next = lut.texture ?? handle.identityLut ?? previous;
  if (previous !== next && previous !== handle.identityLut) previous.dispose();
  handle.lut.value = next;
  nodes.uLutIdOffset.value = lut.idOffset;
  nodes.uLutWidth.value = Math.max(1, lut.width);
  nodes.uLutHeight.value = Math.max(1, lut.height);
  // The quantisation range belongs to the TABLE, so it is written here and not
  // in `setLabelColorStyle`. Forgetting it is the one way a gene switch can
  // decode correctly and still be wrong — every value would be read against the
  // previous gene's range.
  nodes.uLutValueMin.value = lut.valueMin ?? 0;
  nodes.uLutValueMax.value = lut.valueMax ?? 1;
  nodes.uLutColorize.value = lut.texture && modes.colorize ? 1 : 0;
  nodes.uLutFilter.value = lut.texture && modes.filter ? 1 : 0;
}

/**
 * The APPEARANCE half: the window and the palette, neither of which touches the
 * table.
 *
 * This split is the point of the value encoding. Dragging a contrast slider or
 * switching a colormap used to rebuild the whole LUT and re-upload it — at a bin
 * lattice's scale, tens of megabytes to change how a number becomes a hue. Both
 * are now two uniform writes and a 1 KB palette row.
 *
 * The palette is ADOPTED IN PLACE rather than rebound when the size matches, for
 * the reason `brickNodeMaterials.adoptColormapAtlas` records: under WebGPU,
 * rebinding and disposing leaves the bind group pointing at a destroyed
 * GPUTexture, which three silently replaces with white.
 */
export function setLabelColorStyle(
  nodes: LabelLutNodes,
  style: {
    palette: THREE.DataTexture | null;
    climMin: number;
    climMax: number;
    /** Do not draw objects at or below `climMin`. Absent = draw them. */
    hideBottom?: boolean;
  },
): void {
  nodes.uLutClimMin.value = style.climMin;
  nodes.uLutClimMax.value = style.climMax;
  nodes.uLutHideBottom.value = style.hideBottom ? 1 : 0;
  if (!style.palette) return;

  const handle = nodes as unknown as {
    lutPalette: { value: THREE.DataTexture };
    identityPalette?: THREE.DataTexture;
  };
  // The shared implementation, which also carries the row's FILTERS across.
  // This used to be a local copy that adopted only the bytes — and because a
  // qualitative row and a continuous one are both 256x1 RGBA, switching
  // viridis -> hues took the same-length adopt path and left the new ranks
  // being sampled LINEAR, blending adjacent classes into colours belonging to
  // neither. `measurePalette`'s docblock names that hazard; the mask path had
  // it.
  if (handle.identityPalette) {
    setMeasurePalette(handle.lutPalette, handle.identityPalette, style.palette);
  }
}

// ---------------------------------------------------------------- 3D --------

/** Public shape of the label VOLUME material's own uniform nodes. */
export type LabelVolumeMaterialNodes = TraversalNodesPublic & ClipUniformNodes & {
  uBaseShape: UniformNodeLike<THREE.Vector3>;
  uDesiredLevel: UniformNodeLike<number>;
  uLodBias: UniformNodeLike<number>;
  uPxPerVoxelAtUnitDist: UniformNodeLike<number>;
  /** Per-axis world size of one base voxel (world-metric LOD; (1,1,1) =
   * legacy voxel metric — how `orkestrator.worldLod` off is pushed). */
  uVoxelWorldSize: UniformNodeLike<THREE.Vector3>;
  uStepScale: UniformNodeLike<number>;
  uMaxSteps: UniformNodeLike<number>;
  uSeed: UniformNodeLike<number>;
  uBackground: UniformNodeLike<number>;
  uOpacity: UniformNodeLike<number>;
  uSaturation: UniformNodeLike<number>;
  uValue: UniformNodeLike<number>;
  uLutColorize: UniformNodeLike<number>;
  uLutFilter: UniformNodeLike<number>;
  uLutIdOffset: UniformNodeLike<number>;
  uLutWidth: UniformNodeLike<number>;
  uLutHeight: UniformNodeLike<number>;
  /** The range the codes were quantised over, at build time. */
  uLutValueMin: UniformNodeLike<number>;
  uLutValueMax: UniformNodeLike<number>;
  /** The window the user is looking through. Live — moving it is not a rebuild. */
  uLutClimMin: UniformNodeLike<number>;
  uLutClimMax: UniformNodeLike<number>;
  /** 1 = an object at or below the window's bottom is not drawn (`hideBelowMin`). */
  uLutHideBottom: UniformNodeLike<number>;
  /** The id drawn picked out, every other object dimmed; negative = none. */
  uSelectedId: UniformNodeLike<number>;
};

export type LabelVolumeMaterialBundle = {
  material: NodeMaterial;
  nodes: LabelVolumeMaterialNodes;
};

/** Kill switch (compile-time): the headlight shading of a 3D mask. */
const LABEL_SHADING = true;
/** Brightness of a surface seen edge-on. High enough that a colour still reads
 * as its colormap's; the shading says shape, not value. */
const LABEL_SHADE_FLOOR = 0.55;
/** How far around the hit its normal looks, in voxels of the level it was read at. */
const LABEL_SHADE_REACH = 1.5;
/** Halvings of the interval between the last background sample and the hit. */
const LABEL_REFINE_STEPS = 5;
/** Kill switch (compile-time): hop the empty cells inside a brick. */
const LABEL_CELL_SKIP = true;

/**
 * A label mask in 3D, rendered FIRST-HIT: march until the ray meets an object,
 * paint it, stop.
 *
 * WHY NOT THE PROJECTIONS THE IMAGE PATH OFFERS. Every one of them is a
 * reduction over the values along a ray, and object ids do not reduce:
 *
 *  - MIP keeps the LARGEST id, which is an arbitrary object — not the nearest,
 *    not the biggest, just whichever the segmenter happened to number highest.
 *    It would also change which object you see as the camera turns.
 *  - ATTENUATED MIP is MIP with a depth decay; same objection.
 *  - VOLUME accumulates alpha from a normalized intensity, and normalizing an id
 *    is the original sin this whole module exists to avoid.
 *  - ISO thresholds a scalar field. Ids are not ordered, so `id > threshold`
 *    means nothing.
 *
 * First hit IS the iso surface with the only predicate an id admits —
 * `id != background` — and it is what people mean by "show me the mask in 3D": an
 * opaque surface at the boundary of each object. It also gets more out of the
 * empty-space skip than any intensity mode does, because a mask's background is
 * exactly what gets marked EMPTY, so the ray hops whole bricks of it at a time.
 *
 * DELIBERATELY NOT HERE:
 *  - `contour`. It would hide the surface whose shading already says where each
 *    object ends. The 2D path is where contour lives.
 *
 * IT IS A SURFACE, so it is lit and it has a depth. The hit is refined to where
 * the object begins, shaded by a headlight from its own silhouette in voxels,
 * and the depth written is the HIT's, not the proxy box's: meshes and other
 * masks cut it where they are in front of it, and the images end at it
 * (`VolumeCompositor`).
 */
export function createLabelVolumeNodeMaterial(
  pool: LayerBrickPool,
  dataRange: { minValue: number; maxValue: number },
  labelData: LabelUniformData,
): LabelVolumeMaterialBundle {
  const t = makeTraversalNodes(pool, dataRange);
  const rayUniforms = makeVolumeRayUniforms();
  const { uBaseShape, uDesiredLevel } = rayUniforms;
  const rays = makeVolumeRayNodes(t, rayUniforms);

  const uStepScale = uniform(1, "float");
  const uMaxSteps = uniform(MAX_RAY_STEPS, "float");
  const uSeed = uniform(labelData.seed, "float");
  const uBackground = uniform(labelData.background, "float");
  const uOpacity = uniform(labelData.opacity, "float");
  const uSaturation = uniform(labelData.saturation, "float");
  const uValue = uniform(labelData.value, "float");
  const uLutColorize = uniform(0, "float");
  const uLutFilter = uniform(0, "float");
  const uLutIdOffset = uniform(0, "float");
  const uLutWidth = uniform(1, "float");
  const uLutHeight = uniform(1, "float");
  // The build-time quantisation range and the live window. Created
  // unconditionally: a conditional node is a graph change and therefore a
  // recompile, which is exactly the contract this module keeps.
  const uLutValueMin = uniform(0, "float");
  const uLutValueMax = uniform(1, "float");
  const uLutClimMin = uniform(0, "float");
  const uLutClimMax = uniform(1, "float");
  const uLutHideBottom = uniform(0, "float");
  const uSelectedId = uniform(-1, "float");
  const identityPalette = createIdentityPalette();
  const lutPalette = texture(identityPalette);
  const identityLut = identityValueLutTexture();
  const lut = texture(identityLut);

  const material = new NodeMaterial();
  labelMaterialSettings(material);
  // Unlike the 2D plane, a volume tests depth against the rest of the scene.
  material.depthTest = true;
  // Always, faded or not: what is behind a mask's first hit is behind it at any
  // opacity, and switching this would compile a pipeline mid-drag.
  material.depthWrite = true;
  // Whether the images may end at this mask: only one nothing shows through.
  material.userData.labelOpacity = uOpacity;
  // BACK faces: the box is only a proxy to generate fragments for the march, and
  // once the camera dollies inside it every front face is behind the near plane —
  // the mask would blink out exactly when you zoom into it. The ray is
  // unaffected: its origin is the camera and its entry comes from the slab test.
  material.side = THREE.BackSide;
  // The proxy box is drawn at the crop box, not at the whole volume.
  material.positionNode = rays.clippedPosition;

  material.fragmentNode = Fn(() => {
    const { originB, dirB, invD, boundsX, boundsY, fullRayLen } = emitVolumeRayBounds(
      rays,
      rayUniforms,
    );

    const isBackground = (id: any) => id.sub(uBackground).abs().lessThan(0.5);
    // NO jitter, deliberately unlike the intensity raymarcher. There it
    // dithers away the banding an accumulating projection shows at coarse
    // steps. Here the result is a hard SURFACE, and jittering the start would
    // move each pixel's hit point independently — turning a clean object
    // boundary into a noisy one.
    const rayT = boundsX.toVar("lblRayT");
    /** The ray is known to be background up to here: the refinement's near end. */
    const clearT = boundsX.toVar("lblClearT");

    const hitId = float(-1.0).toVar("lblHitId");
    // Residency cache (see emitCachedResidency): the level walk re-runs once
    // per brick the ray enters, not once per step.
    const residencyCache = makeResidencyCache("lblRc");

    // Per-ray state of the level pick and the pitch, as in the intensity
    // raymarcher (its notes on `lvlEndT` and `pitchLvl` give the reasoning).
    const prevLvl = int(0).toVar("lblPrevLvl");
    const lvlEndT = float(-1.0).toVar("lblLvlEndT");
    const pitchLvl = int(-1).toVar("lblPitchLvl");
    const pitchNow = float(0.0).toVar("lblPitchNow");
    const coarsePitchLvl = int(-1).toVar("lblCoarsePitchLvl");
    const coarsePitch = float(0.0).toVar("lblCoarsePitch");
    const lodWorld = vec3(rayUniforms.uVoxelWorldSize);
    const distPerT = max(float(length(dirB.mul(lodWorld))), 1e-6).toVar("lblDistPerT");
    // The direction-projected ellipsoidal voxel-crossing distance: a face-on ray
    // through a z-undownsampled mask would otherwise step over thin slabs.
    const levelPitch = (level: any) =>
      float(0.75).div(max(float(length(dirB.div(vec3(t.uLevelScale.element(level))))), 1e-6));

    const cells = LABEL_CELL_SKIP ? t.cells : null;
    /** The current cell is known to hold an object up to this distance. */
    const cellEndT = float(-1.0).toVar("lblCellEndT");

    Loop({ start: int(0), end: int(MAX_RAY_STEPS), type: "int", condition: "<" }, ({ i }: any) => {
      // The uniform cannot feed the compile-constant loop bound, so the tier cap
      // breaks here; the stride floor below guarantees full-ray coverage regardless.
      If(float(i).greaterThanEqual(float(uMaxSteps)), () => {
        Break();
      });
      If(rayT.greaterThan(boundsY), () => {
        Break();
      });

      const pB = originB.add(rayT.mul(dirB)).toVar("lblPB");
      // The level pick, only where the ray leaves the segment the last one holds
      // for. Scanned from that level: exact (`volumeRayNodes.desiredLevelFrom`).
      If(rayT.greaterThan(lvlEndT), () => {
        prevLvl.assign(int(rays.desiredLevelFrom(pB, originB, prevLvl)));
        lvlEndT.assign(1e30);
        If(
          rayUniforms.uPxPerVoxelAtUnitDist
            .greaterThan(0.0)
            .and(prevLvl.lessThan(int(t.uNumLevels).sub(1))),
          () => {
            const s = vec3(t.uLevelScale.element(prevLvl)).mul(lodWorld);
            lvlEndT.assign(
              float(rayUniforms.uPxPerVoxelAtUnitDist)
                .mul(max(s.x, max(s.y, s.z)))
                .mul(rayUniforms.uLodBias)
                .div(distPerT),
            );
          },
        );
      });
      const lvl = prevLvl;
      If(lvl.notEqual(pitchLvl), () => {
        pitchLvl.assign(lvl);
        pitchNow.assign(levelPitch(lvl));
      });

      // Termination guarantee: the steps LEFT, each at least this long, always
      // cross what is left of the ray. Counted anew each step, so the distance
      // the hops covered for one step each comes back as finer strides — a mask
      // is mostly hopped, and a floor fixed at the start stepped over thin
      // objects while most of the budget went unspent. Never longer than that
      // fixed floor (`shaderspec/labelMarch.ts`). From the UNCROPPED ray (see
      // `fullRayLen`): a crop box shortens the march, not the stride.
      const floorDelta = max(fullRayLen.sub(rayT.sub(boundsX)), 0.0)
        .div(max(float(uMaxSteps).sub(float(i)), 1.0))
        .toVar("lblFloor");
      const scale = max(float(uStepScale), 1.0);
      const stepLen = max(floorDelta, pitchNow).mul(scale).toVar("lblStep");

      const resolved = emitCachedResidency(t, pB, lvl, residencyCache, "lblRcw");

      /** Background up to `exit` from here: jump there. */
      const hop = (exit: any) => {
        clearT.assign(rayT.add(exit));
        rayT.addAssign(max(stepLen, float(exit).add(0.01)));
        Continue();
      };
      /** Distance to the end of the region that resolves to this page entry. */
      const boxExit = () => {
        const far = max(
          vec3(residencyCache.boxMin).sub(pB).mul(invD),
          vec3(residencyCache.boxMax).sub(pB).mul(invD),
        );
        return max(min(far.x, min(far.y, far.z)), 0.0);
      };

      // Nothing mapped anywhere along the chain: hop.
      If(resolved.status.lessThan(0.5), () => {
        hop(float(rays.brickExitRel(pB, invD, resolved.hopLevel)).toVar("lblVoid"));
      });

      // INSIDE a resident brick: hop its empty 8³ cells (`brickCells.ts`). Only
      // for background 0, which is what a cell is proven to hold. The hop also
      // stops at the entry's box: a coarser brick standing in for one still
      // loading speaks for no more than that.
      if (cells) {
        If(
          resolved.status
            .greaterThan(0.5)
            .and(resolved.status.lessThan(1.5))
            .and(rayT.greaterThan(cellEndT))
            .and(uBackground.abs().lessThan(0.5))
            .and(cells.uUsable.greaterThan(0.5)),
          () => {
            const slot = vec3(resolved.slotOriginTexel).div(vec3(t.uSlotSize));
            const inBrick = vec3(resolved.texelBase)
              .sub(resolved.slotOriginTexel)
              .sub(float(t.uBrickBorder));
            const cell = floor(inBrick.div(BRICK_CELL_SIZE)).toVar("lblCell");
            const flag = texture3DLoad(
              cells.texture,
              ivec3(floor(slot.add(0.5)).mul(vec3(...(cells.grid as [number, number, number]))).add(cell)),
            ).r;
            const lo = vec3(residencyCache.brickOrigin)
              .add(cell.mul(BRICK_CELL_SIZE))
              .mul(residencyCache.levelScale);
            const hi = lo.add(vec3(residencyCache.levelScale).mul(BRICK_CELL_SIZE));
            const far = max(lo.sub(pB).mul(invD), hi.sub(pB).mul(invD));
            const exit = min(max(min(far.x, min(far.y, far.z)), 0.0), boxExit()).toVar("lblCellExit");
            If(flag.greaterThan(0.5), () => {
              hop(exit);
            });
            cellEndT.assign(rayT.add(exit));
          },
        );
      }

      const id = emitDecodeId(t, resolved, "lblStepSample");
      /** The level the sample was actually read at. */
      const sampledLevel = int(
        select(resolved.status.greaterThan(1.5), int(resolved.hopLevel), int(resolved.residentLevel)),
      ).toVar("lblSampledLevel");

      If(isBackground(id).not(), () => {
        hitId.assign(id);
        Break();
      });

      // A uniform brick of background: hop to the end of the entry's box. That
      // is the whole brick when the entry sits at the level asked for. When the
      // walk fell back to a coarser ancestor — the normal state while fine
      // bricks stream — it is only as far as the box speaks for: a thin object
      // does not survive the downsample, so the ancestor's "uniformly
      // background" says nothing about a fine brick next door that has landed.
      If(resolved.status.greaterThan(1.5), () => {
        hop(boxExit().toVar("lblEmptyExit"));
      });

      clearT.assign(rayT);
      // A sample read coarser than asked for strides at the pitch of what it
      // read, but never past the box (`raymarchStep.ts` `sampledStepLength`).
      If(sampledLevel.greaterThan(lvl), () => {
        If(sampledLevel.notEqual(coarsePitchLvl), () => {
          coarsePitchLvl.assign(sampledLevel);
          coarsePitch.assign(levelPitch(sampledLevel));
        });
        stepLen.assign(
          max(stepLen, min(max(floorDelta, coarsePitch).mul(scale), boxExit().add(0.01))),
        );
      });
      rayT.addAssign(stepLen);
    });

    // The ray crossed the whole volume without meeting an object.
    Discard(hitId.lessThan(-0.5));

    // THE SURFACE: halve the step the object was found in until the hit sits
    // where the object begins. Without it neighbouring pixels stop at different
    // depths inside the object, and both the shading and the depth show it.
    const enteredInside = rayT.lessThanEqual(boundsX).toVar("lblEnteredInside");
    // One turn more than the halvings: the last looks at the hit itself, which
    // leaves the residency cache holding the hit's own brick for the shading.
    Loop(
      { start: int(0), end: int(LABEL_REFINE_STEPS + 1), type: "int", condition: "<", name: "lblRf" },
      ({ lblRf }: any) => {
        const mid = select(
          int(lblRf).lessThan(int(LABEL_REFINE_STEPS)),
          rayT.add(clearT).mul(0.5),
          rayT,
        ).toVar("lblMid");
        const at = originB.add(mid.mul(dirB)).toVar("lblMidB");
        const midId = emitDecodeId(
          t,
          emitCachedResidency(t, at, prevLvl, residencyCache, "lblMidR"),
          "lblMidSample",
        );
        If(midId.lessThan(-0.5).or(isBackground(midId)), () => {
          clearT.assign(mid);
        }).Else(() => {
          rayT.assign(mid);
          hitId.assign(midId);
        });
      },
    );
    const hitB = originB.add(rayT.mul(dirB)).toVar("lblHitB");

    const shade = float(1.0).toVar("lblShade");
    if (LABEL_SHADING) {
      // A volume cut open (the crop box, the volume's own face) shows its cross
      // section flat: there is no surface there to light.
      // Nor in a brick that is one object throughout (status 2, no texels).
      If(enteredInside.not().and(residencyCache.status.lessThan(1.5)), () => {
        // The normal, from which of the 27 samples around the hit are THIS
        // object: ids have no gradient, but being one does. Of this object and
        // not of any, so touching cells keep a crease between them.
        //
        // Read straight out of the hit's own brick, whose border holds the
        // neighbour one voxel over; a sample past the border is held at it.
        // A level walk here, even one that never ran, cost every pixel of the
        // box a third of the frame.
        const levelScale = vec3(residencyCache.levelScale);
        const reach = levelScale.mul(LABEL_SHADE_REACH).toVar("lblReach3");
        const hitInBrick = hitB
          .div(levelScale)
          .sub(residencyCache.brickOrigin)
          .add(float(t.uBrickBorder))
          .toVar("lblHitInBrick");
        const inward = vec3(0.0).toVar("lblInward");
        Loop(
          { start: int(0), end: int(27), type: "int", condition: "<", name: "lblNb" },
          ({ lblNb }: any) => {
            const n = int(lblNb);
            const k = vec3(
              float(n.mod(3)).sub(1.0),
              float(n.div(3).mod(3)).sub(1.0),
              float(n.div(9)).sub(1.0),
            ).toVar("lblNbK");
            const inBrick = TSL.clamp(
              hitInBrick.add(k.mul(LABEL_SHADE_REACH)),
              vec3(0.0),
              vec3(t.uSlotSize).sub(0.01),
            );
            const tap = texture3DLoad(
              t.brickAtlas,
              ivec3(floor(vec3(residencyCache.slotOriginTexel).add(inBrick))),
            );
            const other = floor(tap.r.mul(t.uAtlasScale).add(0.5));
            If(other.sub(hitId).abs().lessThan(0.5), () => {
              inward.addAssign(k);
            });
          },
        );
        // A gradient over base voxels is a covector: its product with the ray
        // needs no metric, the two lengths do (`labelMarch.ts` `headlight`).
        const gradient = inward.div(reach).toVar("lblGradient");
        const norm = float(length(gradient.div(lodWorld))).mul(distPerT).toVar("lblNorm");
        If(norm.greaterThan(1e-6), () => {
          const facing = TSL.clamp(TSL.dot(gradient, dirB).abs().div(norm), 0.0, 1.0);
          shade.assign(TSL.mix(float(LABEL_SHADE_FLOOR), float(1.0), facing));
        });
      });
    }

    // The depth of the HIT. The box's would put the whole mask at its far wall:
    // any mesh inside the volume then cut a hole through the objects in front.
    const hitClip = vec4(
      TSL.cameraProjectionMatrix
        .mul(TSL.modelViewMatrix)
        .mul(vec4(hitB.div(uBaseShape).sub(0.5), 1.0)),
    ).toVar("lblHitClip");
    TSL.depth.assign(TSL.clamp(hitClip.z.div(hitClip.w), 0.0, 1.0)).toStack();

    const slot = hitId.sub(uLutIdOffset).toVar("lblVolSlot");
    const lutTexel = textureLoad(
      lut,
      ivec2(int(slot.mod(uLutWidth)), int(floor(slot.div(uLutWidth)))),
    ).toVar("lblVolLut");

    const hue = fract(hitId.add(uSeed).mul(GOLDEN_RATIO_CONJUGATE));
    const hashed = emitHueColor(hue, uSaturation, uValue);
    // A colouring REPLACES the hash rather than tinting it, and the hash is why
    // this is a uniform and not another LUT channel — `columnLut.ts`'s header.
    const { code, rgb, atBottom } = emitLutColor(lutTexel, lutPalette, hashed, {
      uLutColorize,
      uLutValueMin,
      uLutValueMax,
      uLutClimMin,
      uLutClimMax,
    });

    // A filtered-out object is not a surface: the ray should have passed THROUGH
    // it. Discarding the fragment is not that — it drops the pixel entirely
    // rather than revealing whatever is behind — but resuming the march past a
    // filtered hit would need the LUT read inside the loop, which is a texture
    // fetch per step. The trade is stated here rather than hidden: a filter in 3D
    // punches holes rather than peeling layers.
    Discard(uLutFilter.greaterThan(0.5).and(code.greaterThan(float(65534.5))));

    // `hideBelowMin`, with the filter's trade exactly: the object at the bottom
    // of the window is punched out of the picture rather than peeled off it,
    // because looking through it would need the LUT read inside the march.
    Discard(uLutHideBottom.greaterThan(0.5).and(atBottom.greaterThan(0.5)));

    // Darkened, not faded: a first hit is opaque, and what is behind it was not marched.
    return vec4(rgb.mul(shade).mul(emitSelectionDim(hitId, uSelectedId)), uOpacity);
  })();

  return {
    material,
    nodes: {
      ...t,
      uBaseShape,
      uDesiredLevel,
      uLodBias: rayUniforms.uLodBias,
      uPxPerVoxelAtUnitDist: rayUniforms.uPxPerVoxelAtUnitDist,
      uVoxelWorldSize: rayUniforms.uVoxelWorldSize,
      uClipMin: rayUniforms.uClipMin,
      uClipMax: rayUniforms.uClipMax,
      uStepScale,
      uMaxSteps,
      uSeed,
      uBackground,
      uOpacity,
      uSaturation,
      uValue,
      uLutColorize,
      uLutFilter,
      uLutIdOffset,
      uLutWidth,
      uLutHeight,
      uLutValueMin,
      uLutValueMax,
      uLutClimMin,
      uLutClimMax,
      uLutHideBottom,
      uSelectedId,
      lutPalette,
      lut,
      identityLut,
      identityPalette,
    } as unknown as LabelVolumeMaterialNodes,
  };
}

/** The 3D twin of `updateLabelNodes`; same fields, same no-recompile contract. */
export function updateLabelVolumeNodes(
  nodes: LabelVolumeMaterialNodes,
  data: LabelUniformData,
): void {
  nodes.uSeed.value = data.seed;
  nodes.uBackground.value = data.background;
  nodes.uOpacity.value = data.opacity;
  nodes.uSaturation.value = data.saturation;
  nodes.uValue.value = data.value;
  // `contour` and `contourWidth` are deliberately absent — see the material.
}
