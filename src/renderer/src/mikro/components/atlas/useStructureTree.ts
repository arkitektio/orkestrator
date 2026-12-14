import { useEffect, useState } from "react";
import { useAttributeServiceOrNull } from "@/mikro/lib/attributes/AttributeServiceProvider";
import { buildStructureTree, structureSql, type StructureColumn, type StructureTree } from "./structureTree";

export type StructureTableRef = {
  id: string;
  store: { id: string };
  columns: readonly StructureColumn[];
} | null | undefined;

/** One read per structure table per session: an atlas's tree does not change. */
const trees = new Map<string, Promise<StructureTree>>();

/** The atlas's tree, read from its structure table. Needs an `AttributeServiceProvider` above. */
export const useStructureTree = (table: StructureTableRef) => {
  const engine = useAttributeServiceOrNull()?.engine ?? null;
  const [state, setState] = useState<{ tree?: StructureTree; error?: unknown; for?: string }>({});
  useEffect(() => {
    if (!table || !engine) return;
    let alive = true;
    let pending = trees.get(table.store.id);
    if (!pending) {
      pending = engine
        .readAcross([{ id: table.store.id }], (urlOf) => {
          const sql = structureSql(table.columns, urlOf(table.store.id));
          if (!sql) throw new Error("The structure table declares no row key");
          return sql;
        })
        .then((rows) => buildStructureTree(rows));
      trees.set(table.store.id, pending);
      pending.catch(() => trees.delete(table.store.id));
    }
    pending.then(
      (tree) => alive && setState({ tree, for: table.id }),
      (error) => alive && setState({ error, for: table.id }),
    );
    return () => {
      alive = false;
    };
    // The table's id and store say which tree; its object identity does not.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [table?.id, table?.store.id, engine]);
  const current = state.for === table?.id;
  return {
    tree: current ? state.tree : undefined,
    error: current ? state.error : undefined,
    loading: Boolean(table) && !(current && (state.tree || state.error)),
  };
};
