/**
 * How a file manager answers a click or an arrow key, as pure functions over
 * the order the explorer shows its items in. The explorer keeps the result in
 * the app's global selection store (so a drag carries it and the smart menu
 * acts on it); these only decide WHAT is selected.
 *
 * Keys are opaque strings, one per row, in display order.
 */

export type SelectModifiers = {
  /** Shift: a range from the anchor. */
  range: boolean;
  /** Ctrl / ⌘: add to or take from what is selected. */
  toggle: boolean;
};

export type SelectionStep = {
  selected: string[];
  /** Where the next Shift-range starts. */
  anchor: string | null;
};

/** The keys from `a` to `b` inclusive, in display order, whichever comes first. */
export const keyRange = (order: readonly string[], a: string, b: string): string[] => {
  const from = order.indexOf(a);
  const to = order.indexOf(b);
  if (from === -1 || to === -1) return to === -1 ? [] : [b];
  const [start, end] = from <= to ? [from, to] : [to, from];
  return order.slice(start, end + 1);
};

/**
 * A click on `key`:
 * - plain → only it, and it becomes the anchor;
 * - Ctrl/⌘ → it flips, and becomes the anchor;
 * - Shift → the range from the anchor to it replaces the selection;
 * - Ctrl/⌘+Shift → that range is added to the selection.
 */
export const clickSelection = (
  order: readonly string[],
  current: readonly string[],
  anchor: string | null,
  key: string,
  modifiers: SelectModifiers,
): SelectionStep => {
  if (modifiers.range) {
    const start = anchor !== null && order.includes(anchor) ? anchor : key;
    const range = keyRange(order, start, key);
    const selected = modifiers.toggle ? unionInOrder(order, current, range) : range;
    return { selected, anchor: start };
  }
  if (modifiers.toggle) {
    const selected = current.includes(key)
      ? current.filter((entry) => entry !== key)
      : unionInOrder(order, current, [key]);
    return { selected, anchor: key };
  }
  return { selected: [key], anchor: key };
};

/**
 * An arrow key moved the focus to `key`. Plain moves the selection with it,
 * Shift stretches the range from the anchor, Ctrl/⌘ moves only the focus.
 */
export const moveSelection = (
  order: readonly string[],
  current: readonly string[],
  anchor: string | null,
  key: string,
  modifiers: SelectModifiers,
): SelectionStep => {
  if (modifiers.toggle && !modifiers.range) return { selected: [...current], anchor };
  if (modifiers.range) {
    const start = anchor !== null && order.includes(anchor) ? anchor : key;
    return { selected: keyRange(order, start, key), anchor: start };
  }
  return { selected: [key], anchor: key };
};

/**
 * Where the focus goes for an arrow key. A list has one column; a grid has
 * `columns`, so ← / → step one and ↑ / ↓ step a row. Stops at the ends.
 */
export const stepFocus = (
  count: number,
  index: number,
  key: "ArrowUp" | "ArrowDown" | "ArrowLeft" | "ArrowRight" | "Home" | "End",
  columns = 1,
): number => {
  if (count === 0) return -1;
  if (index < 0) return key === "End" || key === "ArrowUp" || key === "ArrowLeft" ? count - 1 : 0;
  const clamp = (value: number) => Math.min(count - 1, Math.max(0, value));
  switch (key) {
    case "Home":
      return 0;
    case "End":
      return count - 1;
    case "ArrowLeft":
      return columns > 1 ? clamp(index - 1) : index;
    case "ArrowRight":
      return columns > 1 ? clamp(index + 1) : index;
    case "ArrowUp":
      return index - columns >= 0 ? index - columns : index;
    case "ArrowDown":
      return index + columns < count ? index + columns : index;
  }
};

/**
 * "New folder", or "New folder (2)" when that is taken: the first free name,
 * as a file manager offers it. Compared case-insensitively, as people read them.
 */
export const freeName = (base: string, taken: Iterable<string>): string => {
  const names = new Set(Array.from(taken, (name) => name.trim().toLowerCase()));
  if (!names.has(base.toLowerCase())) return base;
  for (let n = 2; ; n++) {
    const candidate = `${base} (${n})`;
    if (!names.has(candidate.toLowerCase())) return candidate;
  }
};

const unionInOrder = (
  order: readonly string[],
  a: readonly string[],
  b: readonly string[],
): string[] => {
  const keys = new Set([...a, ...b]);
  // What is on screen in display order, then anything selected elsewhere.
  return [...order.filter((key) => keys.has(key)), ...a.filter((key) => !order.includes(key))];
};
