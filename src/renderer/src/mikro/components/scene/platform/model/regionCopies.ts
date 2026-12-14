/**
 * A layer placed per region (RFC-14: sections on a slide, each on its own
 * atlas plane) has no single `asAffine`. It is drawn as one render copy per
 * region: the region's own map, clipped to the region's box. The layer panel
 * keeps the one real layer; copies exist only for rendering and follow its
 * settings (`followParent`).
 */

type Slice = { axis: string; start?: number | null; stop?: number | null };

export type RegionPlacementLike = {
  region: { annotation?: string | null; mask?: string | null; label?: number | null };
  asAffine?: {
    matrix: readonly (readonly number[])[];
    inputAxes: readonly string[];
    outputAxes: readonly string[];
    total: boolean;
  } | null;
  boxMin?: readonly number[] | null;
  boxMax?: readonly number[] | null;
  boxSystem?: string | null;
};

type RegionBearing = {
  id: string;
  asAffine?: unknown | null;
  regionPlacements?: readonly RegionPlacementLike[] | null;
  lens?: {
    axisNames: readonly string[];
    slices?: readonly Slice[] | null;
    dataset?: { intrinsicSystem?: { id: string } | null } | null;
  } | null;
};

const SEPARATOR = "#region:";

const regionKey = (placement: RegionPlacementLike): string =>
  placement.region.annotation != null
    ? `a${placement.region.annotation}`
    : `m${placement.region.mask}:${placement.region.label}`;

export const regionCopyId = (parentId: string, placement: RegionPlacementLike): string =>
  `${parentId}${SEPARATOR}${regionKey(placement)}`;

/** The real layer a render copy draws for, or null for a real layer. */
export const regionParentOf = (id: string): string | null => {
  const at = id.indexOf(SEPARATOR);
  return at === -1 ? null : id.slice(0, at);
};

/** Whether this layer is drawn through per-region copies instead of itself. */
export const isPlacedPerRegion = (layer: RegionBearing): boolean =>
  layer.asAffine == null && (layer.regionPlacements?.length ?? 0) > 0;

/**
 * The lens' slices narrowed to the region's box, or null when the box is not
 * in the dataset's grid (a mask label, or a shape drawn elsewhere): such a
 * region is not drawn, because unclipped it would draw the whole slide on one
 * section's plane.
 *
 * The box's components are the grid's trailing axes, the way a shape's
 * vertices are written (a (y, x) box on a (c, y, x) image).
 */
export const clipToRegion = (
  lens: NonNullable<RegionBearing["lens"]>,
  placement: RegionPlacementLike,
): Slice[] | null => {
  const { boxMin, boxMax, boxSystem } = placement;
  const grid = lens.dataset?.intrinsicSystem?.id;
  if (!boxMin || !boxMax || boxSystem == null || grid == null || boxSystem !== grid) return null;
  const offset = lens.axisNames.length - boxMin.length;
  if (offset < 0) return null;
  const slices = new Map((lens.slices ?? []).map((slice) => [slice.axis, slice]));
  boxMin.forEach((low, i) => {
    const axis = lens.axisNames[offset + i];
    const own = slices.get(axis);
    const start = Math.max(own?.start ?? 0, Math.floor(low));
    const stop = Math.min(own?.stop ?? Infinity, Math.ceil(boxMax[i]));
    slices.set(axis, { ...own, axis, start, stop: Math.max(start, stop) });
  });
  return [...slices.values()];
};

/** One render copy per drawable region of every layer placed per region. */
export const expandRegionCopies = <L extends RegionBearing>(layers: readonly L[]): L[] =>
  layers.flatMap((layer) => {
    if (!isPlacedPerRegion(layer) || !layer.lens) return [];
    return (layer.regionPlacements ?? []).flatMap((placement) => {
      const slices = placement.asAffine ? clipToRegion(layer.lens!, placement) : null;
      if (!slices) return [];
      return [
        {
          ...layer,
          id: regionCopyId(layer.id, placement),
          asAffine: { ...placement.asAffine, fields: [] },
          regionPlacements: [],
          lens: { ...layer.lens, slices },
        } as L,
      ];
    });
  });

/** What makes a copy this region's: its id, its placement and what follows from it. */
const OWN = ["id", "asAffine", "affineMatrix", "lens", "renderAxes", "xAxis", "yAxis", "zAxis", "edgeOn"] as const;

/** A copy carrying its parent's settings (contrast, colour, visibility), keeping its own placement. */
export const followParent = <S extends object>(parent: S, copy: S): S => {
  const next = { ...parent } as Record<string, unknown>;
  for (const key of OWN) if (key in copy) next[key] = (copy as Record<string, unknown>)[key];
  return next as S;
};
