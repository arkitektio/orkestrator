import type { WindowRange } from "@/core/data/zarr/readArrayWindow";
import type { WindowReader } from "@/mikro/lib/zarr/windowReader";
import { buildSliceMap, resolveFixedDimIndex } from "../../../platform/coords/selection";
import type { LayerState } from "../../../platform/model/layerModel";
import { prepareWandField, type FieldPlacement, type WandField } from "../tools/wand";
import type { MaskPlane } from "./maskEditor";
import type { PlaneFrame } from "./planeMapping";

/**
 * The image under the wand: one window of the source layer's dataset, on the
 * plane on screen, at the coarsest pyramid level that is still no coarser than
 * a screen pixel — so the region is as fine as what can be seen, and the read
 * stays small however far out the view is zoomed.
 *
 * Read through the shared worker runner (`mikro/lib/zarr/windowReader`), the
 * same grant and decode path as every other window read, not the brick pool:
 * a whole window in one request, off the main thread.
 */

/** Cells either side of the seed: the window is at most (2·REACH + 1)² cells. */
export const WAND_REACH = 384;

export type WandWindowPlan = {
  /** Identity of the window: same key, same read. */
  key: string;
  /** The plane on screen, as the mask names it (`samePlane`). */
  planeKey: string;
  level: number;
  store: { id: string; key: string };
  ranges: WindowRange[];
  /** Dataset axis positions of the plane's x and y. */
  xDim: number;
  yDim: number;
  width: number;
  height: number;
  placement: FieldPlacement;
  /** Window sides that are not the image's edge: a region reaching one may go on past it. */
  openEdges: { minX: boolean; minY: boolean; maxX: boolean; maxY: boolean };
};

type WandLayer = Pick<LayerState, "xAxis" | "yAxis" | "zAxis" | "intensityAxis" | "channels" | "lens">;

/** The axes too: an XY plane at z = 0 and an XZ plane at y = 0 fix the same numbers. */
const planeKeyOf = (plane: MaskPlane) => `${plane.xAxis}.${plane.yAxis}|${plane.fixed.join(",")}`;

/**
 * The window around `seed` (level-0 lattice x / y on `plane`) for a view
 * where one screen pixel spans `voxelsPerPixel` level-0 voxels. Null when the
 * layer has no readable store at any level.
 */
export const planWandWindow = (args: {
  layer: WandLayer;
  frame: PlaneFrame;
  plane: MaskPlane;
  seed: readonly [number, number];
  voxelsPerPixel: number;
  dimSelections: Readonly<Record<string, number>>;
}): WandWindowPlan | null => {
  const { layer, frame, plane, seed } = args;
  const dataset = layer.lens.dataset;
  const names = dataset.axisNames;
  const xDim = layer.xAxis ? names.indexOf(layer.xAxis) : -1;
  const yDim = layer.yAxis ? names.indexOf(layer.yAxis) : -1;
  if (xDim < 0 || yDim < 0) return null;
  const arrays = [...dataset.dataArrays].filter((array) => array.store).sort((a, b) => a.level - b.level);
  const level0 = arrays.find((array) => array.level === 0);
  if (!level0) return null;
  const shape0 = level0.shape;
  const factorOf = (array: (typeof arrays)[number], dim: number) =>
    Math.max(1, Math.round(shape0[dim] / Math.max(1, array.shape[dim])));

  // The coarsest level whose cell is still at most a screen pixel.
  let chosen = level0;
  for (const array of arrays) {
    if (factorOf(array, xDim) <= Math.max(1, args.voxelsPerPixel) && factorOf(array, yDim) <= Math.max(1, args.voxelsPerPixel)) {
      chosen = array;
    }
  }
  const stepX = factorOf(chosen, xDim);
  const stepY = factorOf(chosen, yDim);
  const seedX = Math.floor(seed[0] / stepX);
  const seedY = Math.floor(seed[1] / stepY);
  const x0 = Math.max(0, seedX - WAND_REACH);
  const y0 = Math.max(0, seedY - WAND_REACH);
  const x1 = Math.min(chosen.shape[xDim], seedX + WAND_REACH + 1);
  const y1 = Math.min(chosen.shape[yDim], seedY + WAND_REACH + 1);
  if (x1 <= x0 || y1 <= y0) return null;

  // Every other axis is one index: the mask plane's (z, t), the first visible
  // channel (the trace's rule, `enhancers/shared/traceLayer.traceChannelSlab`),
  // and the scene's selection for anything else — each scaled to the level.
  const gridNames = frame.grid.axes.map((axis) => axis.name);
  const sliceMap = buildSliceMap(layer.lens.slices);
  const channel = Math.max(0, layer.channels.find((candidate) => candidate.visible)?.intensityIndex ?? 0);
  const ranges: WindowRange[] = names.map((name, dim) => {
    if (dim === xDim) return { start: x0, stop: x1 };
    if (dim === yDim) return { start: y0, stop: y1 };
    let index0: number;
    const gridAxis = gridNames.indexOf(name);
    if (gridAxis >= 0) index0 = plane.fixed[gridAxis];
    else if (name === layer.intensityAxis) index0 = channel;
    else index0 = resolveFixedDimIndex(sliceMap[name], args.dimSelections[name], shape0[dim]);
    const index = Math.min(chosen.shape[dim] - 1, Math.floor(index0 / factorOf(chosen, dim)));
    return { start: index, stop: index + 1 };
  });

  const store = chosen.store!;
  return {
    key: `${store.id}|${xDim}.${yDim}|${JSON.stringify(ranges)}`,
    planeKey: planeKeyOf(plane),
    level: chosen.level,
    store: { id: store.id, key: store.key },
    ranges,
    xDim,
    yDim,
    width: x1 - x0,
    height: y1 - y0,
    placement: { originX: x0 * stepX, originY: y0 * stepY, stepX, stepY },
    openEdges: { minX: x0 > 0, minY: y0 > 0, maxX: x1 < chosen.shape[xDim], maxY: y1 < chosen.shape[yDim] },
  };
};

export type WandImage = {
  plan: WandWindowPlan;
  /** Raw values, x fastest; `NaN` nowhere (a read either lands or fails). */
  values: Float32Array;
};

/** Whether a region in this window reaches a side the image goes on past. */
export const reachesOpenEdge = (
  plan: WandWindowPlan,
  region: { minX: number; minY: number; maxX: number; maxY: number },
): boolean =>
  (plan.openEdges.minX && region.minX === 0) ||
  (plan.openEdges.minY && region.minY === 0) ||
  (plan.openEdges.maxX && region.maxX === plan.width - 1) ||
  (plan.openEdges.maxY && region.maxY === plan.height - 1);

/** The seed's cell in the image, if the image holds it well inside its edge. */
export const wandCellOf = (image: WandImage, seed: readonly [number, number], margin = 0): [number, number] | null => {
  const { placement, width, height } = image.plan;
  const i = Math.floor((seed[0] - placement.originX) / placement.stepX);
  const j = Math.floor((seed[1] - placement.originY) / placement.stepY);
  if (i < margin || j < margin || i >= width - margin || j >= height - margin) return null;
  return [i, j];
};

const sameFixedRanges = (a: WandWindowPlan, b: WandWindowPlan): boolean =>
  a.ranges.every(
    (range, dim) =>
      dim === a.xDim || dim === a.yDim || (range.start === b.ranges[dim]?.start && range.stop === b.ranges[dim]?.stop),
  );

/**
 * One window at a time: the last asked-for read, kept until a seed leaves its
 * middle, the plane changes or the zoom asks for another level. A newer
 * request aborts the older one. `onReady` fires when a read lands.
 */
export class WandImageSource {
  private image: WandImage | null = null;
  private pending: { key: string; abort: AbortController } | null = null;
  private fields = new Map<number, WandField>();
  /** A window whose read failed is not asked for again (hovering would hammer it). */
  private failed = new Set<string>();

  constructor(
    private readonly reader: () => WindowReader | null,
    private readonly onReady: () => void,
    private readonly onFailed: () => void,
  ) {}

  /** The image for this plan if it is here; otherwise the read starts (once) and this is null. */
  get(plan: WandWindowPlan, seed: readonly [number, number]): WandImage | null {
    const image = this.image;
    if (
      image &&
      image.plan.planeKey === plan.planeKey &&
      image.plan.level === plan.level &&
      image.plan.store.id === plan.store.id &&
      // The same channel, time and any other pinned axis: only x and y may differ.
      sameFixedRanges(image.plan, plan) &&
      // Keep the window while the seed is in its middle half: panning a
      // little must not re-read it.
      wandCellOf(image, seed, Math.floor(Math.min(image.plan.width, image.plan.height) / 4)) !== null
    ) {
      return image;
    }
    if (this.pending?.key === plan.key || this.failed.has(plan.key)) return null;
    this.start(plan);
    return null;
  }

  /** The smoothed field of the current image, prepared once per smoothing. */
  field(image: WandImage, smooth: number): WandField {
    if (image !== this.image) return prepareWandField(image.values, image.plan.width, image.plan.height, smooth);
    let field = this.fields.get(smooth);
    if (!field) {
      field = prepareWandField(image.values, image.plan.width, image.plan.height, smooth);
      this.fields.set(smooth, field);
    }
    return field;
  }

  dispose(): void {
    this.pending?.abort.abort();
    this.pending = null;
    this.image = null;
    this.fields.clear();
    this.failed.clear();
  }

  private start(plan: WandWindowPlan): void {
    const reader = this.reader();
    if (!reader) return;
    this.pending?.abort.abort();
    const abort = new AbortController();
    this.pending = { key: plan.key, abort };
    reader
      .read(plan.store, plan.ranges, { signal: abort.signal })
      .then((result) => {
        if (this.pending?.key !== plan.key) return;
        this.pending = null;
        const values = new Float32Array(plan.width * plan.height);
        const sx = result.strides[plan.xDim];
        const sy = result.strides[plan.yDim];
        for (let j = 0; j < plan.height; j++) {
          for (let i = 0; i < plan.width; i++) values[j * plan.width + i] = Number(result.data[i * sx + j * sy]);
        }
        this.image = { plan, values };
        this.fields.clear();
        this.onReady();
      })
      .catch((reason) => {
        if (abort.signal.aborted) return;
        if (this.pending?.key === plan.key) this.pending = null;
        this.failed.add(plan.key);
        console.warn("[maskDesign] the wand could not read the image", reason);
        this.onFailed();
      });
  }
}
