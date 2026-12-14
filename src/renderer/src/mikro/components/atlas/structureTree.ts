/**
 * An atlas's structures are rows of its structure table (mikro RFC-14): a row
 * key, a label, and a PARENT column that makes the rows a tree. The server
 * never walks it, so this does.
 */

export type StructureColumn = { name: string; role: string; axisType?: string | null };

export type Structure = {
  index: number;
  acronym: string;
  name: string;
  color: string | null;
  parent: number | null;
};

export type StructureTree = {
  byIndex: ReadonlyMap<number, Structure>;
  roots: readonly Structure[];
  childrenOf: (index: number) => readonly Structure[];
  /** `indices` and every structure below them, for `claimedDatasets`. */
  subtree: (indices: Iterable<number>) => number[];
  /** Nearest first. */
  ancestors: (index: number) => Structure[];
};

/** Which columns hold what: key (the INDEX coordinate, else ID), LABEL, name, COLOR, PARENT. */
export const structureColumns = (columns: readonly StructureColumn[]) => {
  const role = (r: string) => columns.find((column) => column.role === r)?.name;
  const named = (n: string) => columns.find((column) => column.name === n)?.name;
  const coordinates = columns.filter((column) => column.role === "COORDINATE");
  // The INDEX coordinate first: claims and the annotation's labels are its values.
  const key = (coordinates.length === 1 && coordinates[0].axisType === "INDEX" ? coordinates[0].name : undefined) ?? role("ID");
  const label = role("LABEL") ?? named("acronym");
  return {
    key,
    label,
    name: named("name") ?? label,
    color: role("COLOR") ?? named("color"),
    parent: role("PARENT"),
  };
};

const SQL_IDENTIFIER = (name: string) => `"${name.replaceAll('"', '""')}"`;

/** The one read a tree needs; null when the table has no key. */
export const structureSql = (columns: readonly StructureColumn[], url: string): string | null => {
  const picked = structureColumns(columns);
  if (!picked.key) return null;
  const select = (column: string | undefined, as: string) =>
    `${column ? SQL_IDENTIFIER(column) : "NULL"} AS ${as}`;
  return `SELECT ${[
    select(picked.key, "k"),
    select(picked.label, "acronym"),
    select(picked.name, "name"),
    select(picked.color, "color"),
    select(picked.parent, "parent"),
  ].join(", ")} FROM read_parquet('${url.replaceAll("'", "''")}')`;
};

const asIndex = (value: unknown): number | null =>
  value === null || value === undefined ? null : Number(value);

export const buildStructureTree = (rows: readonly Record<string, unknown>[]): StructureTree => {
  const byIndex = new Map<number, Structure>();
  for (const row of rows) {
    const index = asIndex(row.k);
    if (index === null) continue;
    byIndex.set(index, {
      index,
      acronym: String(row.acronym ?? index),
      name: String(row.name ?? row.acronym ?? index),
      color: row.color == null ? null : String(row.color),
      parent: asIndex(row.parent),
    });
  }
  const children = new Map<number, Structure[]>();
  const roots: Structure[] = [];
  for (const structure of [...byIndex.values()].sort((a, b) => a.index - b.index)) {
    if (structure.parent === null || !byIndex.has(structure.parent)) roots.push(structure);
    else children.set(structure.parent, [...(children.get(structure.parent) ?? []), structure]);
  }
  return {
    byIndex,
    roots,
    childrenOf: (index) => children.get(index) ?? [],
    subtree: (indices) => {
      const found = new Set(indices);
      const stack = [...found];
      while (stack.length) {
        for (const child of children.get(stack.pop()!) ?? []) {
          if (!found.has(child.index)) {
            found.add(child.index);
            stack.push(child.index);
          }
        }
      }
      return [...found].sort((a, b) => a - b);
    },
    ancestors: (index) => {
      const chain: Structure[] = [];
      let current = byIndex.get(index)?.parent ?? null;
      while (current !== null && !chain.some((s) => s.index === current)) {
        const structure = byIndex.get(current);
        if (!structure) break;
        chain.push(structure);
        current = structure.parent;
      }
      return chain;
    },
  };
};
