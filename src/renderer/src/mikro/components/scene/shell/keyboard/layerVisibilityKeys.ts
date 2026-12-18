/**
 * Which layer slot a Shift+digit chord addresses: Shift+1 is the first channel
 * in the Layers list, Shift+9 the ninth, and Shift+0 the tenth — the same
 * "0 closes the run of digits" convention browser tabs and layer palettes use.
 * Beyond ten there are no keys left, so those channels stay mouse-only.
 *
 * Keyed on `KeyboardEvent.code`, never `key`: with Shift down, the digit row
 * reports whatever the layout prints on it — "!" on a US keyboard, "1" on a
 * German one — while `code` stays `Digit1` on both. Matching on `key` would
 * bind the shortcut to a keyboard layout.
 *
 * Returns null for anything that is not a digit, so the caller can bail before
 * touching the store.
 */
export const layerSlotForCode = (code: string): number | null => {
  const match = /^Digit([0-9])$/.exec(code);
  if (!match) return null;
  const digit = Number(match[1]);
  // 1..9 count from zero; 0 is the tenth slot, not the first.
  return digit === 0 ? 9 : digit - 1;
};

/**
 * The flag to write to flip a layer. `visible` is optional and a freshly
 * normalized layer leaves it true, so "not explicitly false" means shown —
 * the same reading `LayerRow`'s eye button uses.
 */
export const toggledVisibility = (visible: boolean | undefined): boolean =>
  visible === false;

type Visible = { id: string; visible?: boolean };

/** What a solo writes, and the visibility to remember so a second press can put it back. */
export type SoloPlan = {
  /** Layer id → the `visible` to write; layers it leaves alone are absent. */
  writes: Record<string, boolean>;
  /** The visibility before the solo, to restore from; null once restored. */
  remember: Record<string, boolean> | null;
};

const shown = (layer: Visible) => layer.visible !== false;

/**
 * Ctrl+Shift+digit: show only that layer. Pressed again while it is still the
 * only one shown, it puts back what was shown before the solo (every layer,
 * when nothing was remembered or the layers changed since).
 *
 * `layers` are the ones the chord can address and hide, region copies already
 * left out (they follow their parent).
 */
export const soloPlan = (
  layers: readonly Visible[],
  targetId: string,
  remembered: Record<string, boolean> | null,
): SoloPlan => {
  const alreadySolo = layers.every((layer) => shown(layer) === (layer.id === targetId));
  const writes: Record<string, boolean> = {};

  if (alreadySolo && layers.length > 1) {
    for (const layer of layers) {
      const before = remembered?.[layer.id] ?? true;
      if (before !== shown(layer)) writes[layer.id] = before;
    }
    return { writes, remember: null };
  }

  for (const layer of layers) {
    const want = layer.id === targetId;
    if (want !== shown(layer)) writes[layer.id] = want;
  }
  // Moving a solo from one layer to another keeps what was shown before the
  // first one, so the press that ends it still puts that back.
  const movingSolo = remembered !== null && layers.filter(shown).length === 1;
  return {
    writes,
    remember: movingSolo ? remembered : Object.fromEntries(layers.map((layer) => [layer.id, shown(layer)])),
  };
};
