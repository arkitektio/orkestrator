/**
 * Which brick pool each layer draws from, as published STATE.
 *
 * Membership used to be read off the manager during render
 * (`brickSystem.getLayerPool(id)`, `pool.members`), with `poolsVersion` as the
 * signal to look again. A layer JOINING a pool that already exists creates and
 * disposes nothing, so nothing bumped the version: a channel hidden and shown
 * again while a sibling kept the pool alive rejoined it unheard, and drew
 * nothing until something unrelated re-rendered it. Published here, a changed
 * membership is a changed value, and cannot be missed.
 */
export type LayerPoolBinding<P> = {
  readonly pool: P;
  /** Every layer drawing from this pool, sorted. */
  readonly memberIds: readonly string[];
};

export type LayerPools<P> = Readonly<Record<string, LayerPoolBinding<P>>>;

const sameIds = (a: readonly string[], b: readonly string[]): boolean =>
  a.length === b.length && a.every((id, index) => id === b[index]);

/**
 * The table for `pools`, reusing `previous` wherever nothing moved: the same
 * binding object for an unchanged pool (one object, shared by its members),
 * and `previous` itself when the whole table stands. A reconcile runs up to
 * five times a second during a gesture; a selector over this must stay quiet.
 */
export const bindLayerPools = <P extends { members: ReadonlySet<string> }>(
  pools: Iterable<P>,
  previous: LayerPools<P>,
): LayerPools<P> => {
  const next: Record<string, LayerPoolBinding<P>> = {};
  let count = 0;
  let changed = false;
  for (const pool of pools) {
    const memberIds = [...pool.members].sort();
    const before = memberIds.length > 0 ? previous[memberIds[0]] : undefined;
    const binding =
      before && before.pool === pool && sameIds(before.memberIds, memberIds)
        ? before
        : { pool, memberIds };
    for (const id of memberIds) {
      next[id] = binding;
      count += 1;
      if (previous[id] !== binding) changed = true;
    }
  }
  return changed || Object.keys(previous).length !== count ? next : previous;
};
