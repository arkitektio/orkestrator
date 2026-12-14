/**
 * Restacking from the layer panel. The server takes every layer of the scene, back to
 * front (`reorderLayers`); the panel may show only some of them (a `kinds` filter), so a
 * move among the shown ones is placed among all of them: next to the shown layer it now
 * follows, or before the one it now leads.
 */

/** `ids` with the one at `from` moved to `to`, `to` being its index once moved. */
const moved = (ids: readonly string[], from: number, to: number): string[] => {
  const next = [...ids];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
};

/**
 * Every layer, back to front, once `id` is moved to `to` among the `shown` ones. `all` is
 * the scene's order; null when nothing moves.
 */
export const restacked = (
  all: readonly string[],
  shown: readonly string[],
  id: string,
  to: number,
): string[] | null => {
  const from = shown.indexOf(id);
  if (from < 0 || from === to || !all.includes(id)) return null;
  const next = moved(shown, from, to);
  const rest = all.filter((other) => other !== id);
  const after = next[to - 1];
  const before = next[to + 1];
  const at = after !== undefined ? rest.indexOf(after) + 1 : before !== undefined ? rest.indexOf(before) : rest.length;
  return [...rest.slice(0, at), id, ...rest.slice(at)];
};
