import { TableIcon } from "lucide-react";

import { Skeleton } from "@/core/ui/skeleton";
import { useGetListTableDatasetQuery } from "@/mikro/api/graphql";

/** How many column names the peek lists before it only counts the rest. */
const PEEK_COLUMNS = 5;

/**
 * A table made from a shape, at a glance: its name, what it says about
 * itself and its first columns. Opened from its row in a float's Derived
 * pane (`DerivedItem`'s `preview`); the row's ↗ is the way to its page.
 * The light `GetListTableDataset` question, the one the table's chip asks too.
 */
export const TablePeek = ({ id }: { id: string }) => {
  const { data, error } = useGetListTableDatasetQuery({ variables: { id } });
  const table = data?.tableDataset;
  if (!table) {
    return error ? (
      <p className="px-3 py-2.5 text-xs text-muted-foreground">Couldn't read this table.</p>
    ) : (
      <div className="flex flex-col gap-1.5 px-3 py-2.5" aria-busy>
        <Skeleton className="h-3 w-32" />
        <Skeleton className="h-3 w-40" />
      </div>
    );
  }
  const columns = table.columns ?? [];
  const rest = columns.length - PEEK_COLUMNS;
  return (
    <div className="flex flex-col gap-1.5 px-3 py-2.5 text-xs">
      <div className="flex min-w-0 items-center gap-2">
        <TableIcon className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
        <span className="min-w-0 truncate font-medium">{table.name}</span>
      </div>
      {table.description && <p className="line-clamp-3 text-muted-foreground">{table.description}</p>}
      <p className="text-muted-foreground">
        {columns.length} {columns.length === 1 ? "column" : "columns"}
        {table.axisNames.length > 0 && <> · keyed by {table.axisNames.join(" × ")}</>}
      </p>
      {columns.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {columns.slice(0, PEEK_COLUMNS).map((column) => (
            <span key={column.id} className="rounded bg-muted/60 px-1.5 py-0.5 font-mono text-[10px]">
              {column.name}
            </span>
          ))}
          {rest > 0 && <span className="text-[10px] text-muted-foreground">+{rest} more</span>}
        </div>
      )}
    </div>
  );
};
