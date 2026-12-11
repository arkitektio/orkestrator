import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/core/ui/table";
import { cn } from "@/core/util/utils";
import type { ReactNode } from "react";

export type Column<T> = {
  key: string;
  header: ReactNode;
  cell: (row: T) => ReactNode;
  className?: string;
};

/**
 * Dense rows under a sticky header, Benchling's registry table. Each row's name cell should
 * wrap its object in `X.Smart`, so rows keep drag, drop, selection and the context menu.
 */
export const RegistryTable = <T,>({
  rows,
  columns,
  rowKey,
  empty,
  loading,
  className,
}: {
  rows: readonly T[] | undefined;
  columns: Column<T>[];
  rowKey: (row: T) => string;
  empty: ReactNode;
  loading?: boolean;
  className?: string;
}) => {
  if (!rows) return <div className="p-6 text-center text-sm text-muted-foreground">{loading === false ? empty : "Loading…"}</div>;
  if (rows.length === 0) return <div className="p-6 text-center text-sm text-muted-foreground">{empty}</div>;
  return (
    <Table className={cn("text-sm", className)} containerClassName="overflow-visible">
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          {columns.map((column) => (
            <TableHead
              key={column.key}
              className={cn("h-8 px-3 text-[0.65rem] font-medium uppercase tracking-wide text-muted-foreground", column.className)}
            >
              {column.header}
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow key={rowKey(row)} className="border-border/60">
            {columns.map((column) => (
              <TableCell
                key={column.key}
                // A cell's `X.Smart` is an `@container`, and size containment gives it no
                // min-content width: the column would shrink to its header and the name run
                // into the next one. In a table the content sizes the column.
                className={cn("px-3 py-1.5 align-middle *:[container-type:normal]!", column.className)}
              >
                {column.cell(row)}
              </TableCell>
            ))}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
};
