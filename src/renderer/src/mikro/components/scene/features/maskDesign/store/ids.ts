/**
 * Object ids in a mask session.
 *
 * - **Display ceiling.** The label atlas is `r32f`: ids above 2²⁴ lose
 *   precision on screen and neighbours collide. The session never hands out an
 *   id at or above `MAX_DISPLAY_ID + 1`.
 * - **Provisional ids (edit mode).** The base mask's highest id is unknown
 *   until the bake has read every base chunk, so new objects get ids from a
 *   reserved range starting at `PROVISIONAL_ID_BASE`; the bake renumbers them
 *   to `baseMax + 1, …` (`provisionalRenumbering`). A new mask has no base and
 *   numbers from 1 directly.
 * - **Merges and deletions** over base chunks the session never touched are an
 *   id → id table (0 = deleted), applied on read and at bake
 *   (`resolveIdRemap` + `applyIdRemap`), not a rewrite of every chunk.
 */

export const MAX_DISPLAY_ID = 2 ** 24 - 1;
export const PROVISIONAL_ID_BASE = 2 ** 23;

export const isProvisionalId = (id: number): boolean => id >= PROVISIONAL_ID_BASE && id <= MAX_DISPLAY_ID;

/**
 * Collapse chains (a → b, b → c gives a → c and b → c) and drop identities.
 * Throws on a cycle: merging a into b and b into a has no answer.
 */
export const resolveIdRemap = (remap: ReadonlyMap<number, number>): Map<number, number> => {
  const out = new Map<number, number>();
  for (const from of remap.keys()) {
    let to = from;
    const seen = new Set<number>([from]);
    while (remap.has(to)) {
      to = remap.get(to)!;
      if (to === 0) break;
      if (seen.has(to)) throw new Error(`The id remap has a cycle through ${to}.`);
      seen.add(to);
    }
    if (to !== from) out.set(from, to);
  }
  return out;
};

/** Rewrite `buffer` in place through a resolved remap. Returns whether anything changed. */
export const applyIdRemap = (buffer: Uint32Array, remap: ReadonlyMap<number, number>): boolean => {
  if (remap.size === 0) return false;
  let changed = false;
  let lastFrom = -1;
  let lastTo = -1;
  for (let index = 0; index < buffer.length; index++) {
    const value = buffer[index];
    if (value === 0) continue;
    if (value !== lastFrom) {
      lastFrom = value;
      const mapped = remap.get(value);
      lastTo = mapped === undefined ? value : mapped;
    }
    if (lastTo !== value) {
      buffer[index] = lastTo;
      changed = true;
    }
  }
  return changed;
};

/**
 * Renumber the provisional ids in use to follow the base's highest id, in
 * ascending order so the renumbering is stable.
 */
export const provisionalRenumbering = (provisional: Iterable<number>, baseMax: number): Map<number, number> => {
  const sorted = [...new Set(provisional)].filter(isProvisionalId).sort((a, b) => a - b);
  const top = baseMax + sorted.length;
  if (top > 0xffffffff) throw new Error("The mask's ids would not fit in 32 bits.");
  return new Map(sorted.map((id, index) => [id, baseMax + 1 + index]));
};

/** Highest id in a buffer. */
export const maxId = (buffer: Uint32Array): number => {
  let max = 0;
  for (let index = 0; index < buffer.length; index++) if (buffer[index] > max) max = buffer[index];
  return max;
};
