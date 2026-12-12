/** A save of its attributes, as the entity's `attributeHistory` lists them (oldest first). */
export type AttributeChange = { date: string; attributes: unknown };

export const valueText = (value: unknown) => (typeof value === "boolean" ? (value ? "yes" : "no") : String(value));

/**
 * What each save after the first changed: the keys whose value differs from the
 * save before. The first save is how it was recorded, not a change.
 */
export const attributeChanges = (history: readonly AttributeChange[]): { date: string; changed: [string, unknown][] }[] =>
  history.slice(1).flatMap((save, index) => {
    const before = (history[index]!.attributes ?? {}) as Record<string, unknown>;
    const after = (save.attributes ?? {}) as Record<string, unknown>;
    const changed = Object.entries(after).filter(([key, value]) => JSON.stringify(before[key]) !== JSON.stringify(value));
    return changed.length ? [{ date: save.date, changed }] : [];
  });
