/**
 * A metadata document (the OME image metadata, a DICOM or ABF header) as flat
 * rows a person can scan and search: one row per value, keyed by the path to
 * it. The documents are kept as their source wrote them, so nothing here
 * knows a key: it only walks.
 */

export type MetadataRow = { path: string; value: string };

const isScalar = (value: unknown): value is string | number | boolean =>
  typeof value === "string" || typeof value === "number" || typeof value === "boolean";

/** A document sometimes arrives as the JSON text of itself. */
const asDocument = (value: unknown): unknown => {
  if (typeof value !== "string") return value;
  const text = value.trim();
  if (!text.startsWith("{") && !text.startsWith("[")) return value;
  try {
    return JSON.parse(text);
  } catch {
    return value;
  }
};

const walk = (value: unknown, path: string, rows: MetadataRow[]) => {
  if (value === null || value === undefined || value === "") return;
  if (isScalar(value)) {
    rows.push({ path, value: String(value) });
    return;
  }
  if (Array.isArray(value)) {
    if (value.length === 0) return;
    // A list of plain values is one fact (a shape, a list of names), not one row each.
    if (value.every(isScalar)) {
      rows.push({ path, value: value.join(", ") });
      return;
    }
    value.forEach((entry, index) => walk(entry, `${path}[${index}]`, rows));
    return;
  }
  if (typeof value === "object") {
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
      walk(entry, path ? `${path}.${key}` : key, rows);
    }
  }
};

/** Every value of the document with the path to it, in document order. Empty values are dropped. */
export const flattenMetadata = (metadata: unknown): MetadataRow[] => {
  const rows: MetadataRow[] = [];
  const document = asDocument(metadata);
  // A bare value has no key to show it under.
  if (isScalar(document)) return document === "" ? [] : [{ path: "value", value: String(document) }];
  walk(document, "", rows);
  return rows;
};

/** The rows every word of the query is found in, in its path or its value. Case is ignored. */
export const searchMetadata = (rows: readonly MetadataRow[], query: string): MetadataRow[] => {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [...rows];
  return rows.filter((row) => {
    const text = `${row.path} ${row.value}`.toLowerCase();
    return words.every((word) => text.includes(word));
  });
};

/** Which coordinates an anchor pins, as a person reads them: `c 0 · t 5`, or null when it holds for the whole dataset. */
export const anchorWhere = (coordinates: unknown): string | null => {
  if (!coordinates || typeof coordinates !== "object" || Array.isArray(coordinates)) return null;
  const entries = Object.entries(coordinates as Record<string, unknown>).filter(([, value]) => isScalar(value));
  return entries.length === 0 ? null : entries.map(([axis, value]) => `${axis} ${value}`).join(" · ");
};
