import { SlotLabelling, type StorageConditionsFragment, type StorageLayoutFragment } from "../../api/graphql";

/** "9 × 9", "8 × 12 × 3 levels". */
export const layoutText = (layout?: Pick<StorageLayoutFragment, "rows" | "columns" | "levels"> | null): string | undefined => {
  if (!layout) return undefined;
  const grid = `${layout.rows} × ${layout.columns}`;
  return layout.levels && layout.levels > 1 ? `${grid} × ${layout.levels} levels` : grid;
};

const temperature = (celsius: number) => `${celsius < 0 ? "−" : ""}${Math.abs(celsius)} °C`;

/** "−80 °C · keep dark", "−20 °C", "keep dark"; undefined when nothing is said. */
export const conditionsText = (conditions?: StorageConditionsFragment | null): string | undefined => {
  if (!conditions) return undefined;
  const parts = [conditions.temperature != null ? temperature(conditions.temperature) : null, conditions.note?.trim() || null].filter(Boolean);
  return parts.length ? parts.join(" · ") : undefined;
};

/** "34 / 81" for a storage with slots, "12 things" for one without. */
export const fillText = (storage: { occupied: number; capacity?: number | null }): string =>
  storage.capacity != null ? `${storage.occupied} / ${storage.capacity}` : `${storage.occupied} ${storage.occupied === 1 ? "thing" : "things"}`;

/** The chain down to a storage, itself last: "Freezer −80 #2 › Rack 3 › Box 12". */
export const pathText = (path: readonly { name: string }[]): string => path.map((storage) => storage.name).join(" › ");

/** Where something sits: "Freezer › Rack 3 › Box 12 · C4", or the storage alone when it has no slots. */
export const placeText = (placement: { storage: { path: readonly { name: string }[] }; slot?: { label: string } | null }): string =>
  placement.slot ? `${pathText(placement.storage.path)} · ${placement.slot.label}` : pathText(placement.storage.path);

/** How the grid names its rows and columns at the edges: letters and numbers, or numbers both ways. */
export const axisLabels = (layout: Pick<StorageLayoutFragment, "rows" | "columns" | "labelling">): { rows: string[]; columns: string[] } => {
  const numbers = (n: number) => Array.from({ length: n }, (_, i) => String(i + 1));
  const letters = (n: number) =>
    Array.from({ length: n }, (_, i) => {
      // A, B … Z, AA, AB …: a plate past 26 rows still reads.
      let label = "";
      for (let k = i + 1; k > 0; k = Math.floor((k - 1) / 26)) label = String.fromCharCode(65 + ((k - 1) % 26)) + label;
      return label;
    });
  return layout.labelling === SlotLabelling.Alphanumeric
    ? { rows: letters(layout.rows), columns: numbers(layout.columns) }
    : { rows: numbers(layout.rows), columns: numbers(layout.columns) };
};
