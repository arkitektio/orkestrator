/** Where an anchor describes the data: `{"c": 0}`, the position along each axis it pins. */
export type Pinned = { coordinates?: unknown };

/**
 * The anchor that says something (`says`) where these positions are picked: what
 * is said of one channel over what is said of all. Undefined: nobody said, or
 * not of all that is picked.
 */
export const anchorSaying = <T extends Pinned>(
  anchors: readonly T[],
  picked: readonly { axis: string; value: number }[],
  says: (anchor: T) => unknown,
): T | undefined => {
  const at = new Map(picked.map(({ axis, value }) => [axis, value]));
  return anchors
    .filter((anchor) => says(anchor) != null)
    .map((anchor) => ({ anchor, where: Object.entries(anchor.coordinates ?? {}) }))
    .filter(({ where }) => where.every(([axis, position]) => at.get(axis) === position))
    .sort((a, b) => b.where.length - a.where.length)[0]?.anchor;
};
