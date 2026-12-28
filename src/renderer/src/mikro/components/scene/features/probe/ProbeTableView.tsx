import type { ReactNode } from "react";
import { X } from "lucide-react";
import { cn } from "@/core/util/utils";
import { comparedPointName } from "../../platform/layerui/attributeComparison";
import type { ProbeTable, ProbeTableRow } from "./probeTable";

/**
 * `probeTable` drawn: the place on the left with where it is, its values on
 * the right. It scrolls sideways rather than squeezing many channels.
 */
export const ProbeTableView = ({
  table: { groups, rows },
  note,
  onRemove,
}: {
  table: ProbeTable;
  /** What else a row says after its position: its time, a lookup under way. */
  note?: (row: ProbeTableRow) => ReactNode;
  /** The way to take a row out, for the rows that can be. */
  onRemove?: (row: ProbeTableRow) => (() => void) | undefined;
}) => (
  <div className="overflow-x-auto">
    <table className="w-full border-collapse text-xs">
      <thead className="text-[11px] text-muted-foreground">
        {groups.length > 1 && (
          <tr>
            <td />
            {groups.map((group) => (
              <th
                key={group.key}
                colSpan={group.columns.length}
                title={group.name}
                className="max-w-32 truncate pl-4 text-right font-normal opacity-70"
              >
                {group.name}
              </th>
            ))}
            <td />
          </tr>
        )}
        <tr>
          <td />
          {groups.flatMap((group) =>
            group.columns.map((column) => (
              <th
                key={column.key}
                scope="col"
                title={column.label}
                className="max-w-32 truncate pb-1.5 pl-4 text-right font-normal"
              >
                {column.label}
              </th>
            )),
          )}
          <td />
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => {
          const remove = onRemove?.(row);
          const name = comparedPointName(row.point);
          return (
            <tr key={row.point.id} className="group/point border-t border-foreground/5">
              <th scope="row" className="py-1.5 text-left font-normal">
                <span className="flex items-center gap-2 whitespace-nowrap">
                  <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: row.point.color }} />
                  <span className="font-medium">{name}</span>
                  <span className="text-[11px] tabular-nums text-muted-foreground/70" title="Voxel (x, y, z)">
                    {row.hit.voxelIndex.join(", ")}
                  </span>
                  {note?.(row)}
                </span>
              </th>
              {row.cells.map((cell, index) => (
                <td
                  key={index}
                  title={cell?.title}
                  className={cn("py-1.5 pl-4 text-right tabular-nums", cell?.approximate && "text-foreground/70")}
                >
                  {cell && (
                    <>
                      {cell.approximate && <span className="text-muted-foreground/60">~</span>}
                      {cell.text}
                    </>
                  )}
                </td>
              ))}
              <td className="w-6 pl-1 text-right">
                {remove && (
                  <button
                    type="button"
                    title="Remove this point"
                    aria-label={`Remove point ${name}`}
                    className="rounded p-0.5 align-middle text-muted-foreground opacity-0 transition-opacity hover:text-foreground focus-visible:opacity-100 group-hover/point:opacity-100"
                    onClick={remove}
                  >
                    <X className="size-3" />
                  </button>
                )}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  </div>
);
