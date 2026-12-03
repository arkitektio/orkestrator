/**
 * The grid a NEW mask is written on, derived from the image it is drawn over.
 *
 * - **Axes**: the image's SPACE and TIME axes, in the image's order. Channel
 *   (and every other non-spatial axis) is dropped: a mask says which object a
 *   place belongs to, which does not vary by channel. A mask on a timelapse
 *   keeps `t`: objects are per frame.
 * - **Level 0** is the image's level 0 over those axes: same shape, so the
 *   commit's `derivedFrom` edge is an IDENTITY over the shared axes.
 * - **Chunks**: the image's inner chunk on space axes (so brick residency
 *   lines up with the image's), 1 on time.
 * - **Levels** follow the image's pyramid factors on space axes, rounded to
 *   integers and made multiples of the level above: every level is a MODE
 *   reduction of the one above by an integer `step`. A level's shape is
 *   `ceil(shape0 / factor)` and it states `scale = factor`,
 *   `translation = (factor - 1) / 2` — a block's centre. mikro checks both
 *   against the shapes (`stated_level_transform`: floor or ceil is accepted)
 *   and refuses any method but MODE / NEAREST over a CATEGORIZED dataset.
 */

export const AXIS_SPACE = "SPACE";
export const AXIS_TIME = "TIME";

export type GridAxis = { name: string; type: string };

export type MaskLevel = {
  level: number;
  shape: number[];
  /** Integer factor per axis relative to level 0. */
  factor: number[];
  /** Integer factor per axis relative to the level above (all 1 at level 0). */
  step: number[];
  /** What the level states to mikro: `scale` = factor, `translation` = (factor - 1) / 2. */
  scale: number[];
  translation: number[];
};

export type MaskGrid = {
  axes: GridAxis[];
  /** Inner chunk shape, the same on every level. */
  chunks: number[];
  /** Level 0 first. */
  levels: MaskLevel[];
};

export type ImageGridSource = {
  axes: readonly GridAxis[];
  /** Shape of every level of the image, level 0 first, in the image's axis order. */
  levelShapes: readonly (readonly number[])[];
  /** The image's level-0 inner chunk shape, in its axis order. */
  chunks: readonly number[];
};

const keepsAxis = (axis: GridAxis): boolean => axis.type === AXIS_SPACE || axis.type === AXIS_TIME;

const levelOf = (level: number, shape0: readonly number[], factor: number[], step: number[]): MaskLevel => ({
  level,
  shape: shape0.map((extent, axis) => Math.ceil(extent / factor[axis])),
  factor,
  step,
  scale: [...factor],
  translation: factor.map((value) => (value - 1) / 2),
});

export const maskGridFromImage = (image: ImageGridSource): MaskGrid => {
  const kept = image.axes.flatMap((axis, index) => (keepsAxis(axis) ? [index] : []));
  const axes = kept.map((index) => ({ name: image.axes[index].name, type: image.axes[index].type }));
  if (axes.filter((axis) => axis.type === AXIS_SPACE).length < 2) {
    throw new Error("A mask needs an image with at least two spatial axes.");
  }
  const [first, ...coarser] = image.levelShapes;
  if (!first) throw new Error("The image has no levels.");
  const shape0 = kept.map((index) => first[index]);
  const isSpace = axes.map((axis) => axis.type === AXIS_SPACE);

  const chunks = kept.map((index, axis) =>
    isSpace[axis] ? Math.max(1, Math.min(image.chunks[index], shape0[axis])) : 1,
  );

  const levels: MaskLevel[] = [levelOf(0, shape0, axes.map(() => 1), axes.map(() => 1))];
  for (const imageShape of coarser) {
    const above = levels[levels.length - 1];
    const step = kept.map((index, axis) => {
      if (!isSpace[axis]) return 1;
      const wanted = Math.max(1, Math.round(shape0[axis] / Math.max(1, imageShape[index])));
      return Math.max(1, Math.round(wanted / above.factor[axis]));
    });
    if (step.every((value) => value === 1)) continue;
    const factor = above.factor.map((value, axis) => value * step[axis]);
    levels.push(levelOf(levels.length, shape0, factor, step));
  }

  return { axes, chunks, levels };
};
