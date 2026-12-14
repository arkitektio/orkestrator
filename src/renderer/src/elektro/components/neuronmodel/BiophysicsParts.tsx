import { useState } from "react";
import { ElektroMechanism } from "@/core/linkers";
import { cn } from "@/core/util/utils";
import type { MechanismGroup, ParamRow } from "./biophysics";

/**
 * The pieces a model's biophysics is shown with, the same in the section card over the 3D view
 * and in the Info rail: mechanisms as linked chips and a short list of values.
 */

/** Mechanisms as chips, each linked to the definition the model pins. */
export const MechanismChips = ({ groups }: { groups: readonly MechanismGroup[] }) => (
  <div className="flex flex-wrap gap-1">
    {groups.map((group) => {
      const chip = "rounded-full bg-muted px-1.5 py-0.5 font-mono text-[10px]";
      return group.mechanism ? (
        <ElektroMechanism.DetailLink
          key={group.name}
          object={group.mechanism}
          className={cn(chip, "transition-colors hover:bg-primary/15 hover:text-foreground")}
          title={group.mechanism.description ?? `Open ${group.name}`}
        >
          {group.name}
        </ElektroMechanism.DetailLink>
      ) : (
        <span key={group.name} className={chip}>
          {group.name}
        </span>
      );
    })}
  </div>
);

/** A value with the mechanism it belongs to. */
export type ValueRow = ParamRow & { mechanism: string };

/** The values of some mechanisms, flat, in their order. */
export const valueRows = (groups: readonly MechanismGroup[]): ValueRow[] =>
  groups.flatMap((group) => group.params.map((row) => ({ ...row, mechanism: group.name })));

/**
 * Values, one line each (`hha_old.gnabar  0.0025 S/cm²`), the first few shown and the rest a click
 * away. A fitted value is in the brand colour with its range under it; where it was set, its
 * default and its description are the line's tooltip.
 */
export const ValueList = ({ rows, initial = 5 }: { rows: readonly ValueRow[]; initial?: number }) => {
  const [all, setAll] = useState(false);
  const shown = all ? rows : rows.slice(0, initial);
  return (
    <div className="flex flex-col">
      {shown.map((row) => {
        const hint = [
          row.description,
          row.defaultValue && `Default ${row.defaultValue}`,
          row.scope === "model" ? "Set for the whole model" : row.kind === "linear" ? "Changes along the section" : "Set on this compartment",
        ]
          .filter(Boolean)
          .join(" · ");
        return (
          <div key={`${row.mechanism}.${row.param}:${row.scope}`} className="flex min-w-0 flex-col py-0.5" title={hint}>
            <div className="flex min-w-0 items-baseline gap-2">
              <span className="min-w-0 flex-1 truncate font-mono">
                <span className="text-muted-foreground/70">{row.mechanism}.</span>
                {row.param}
              </span>
              <span
                className={cn(
                  "shrink-0 text-right font-mono tabular-nums",
                  row.kind === "expression" && "max-w-[55%] truncate text-[10px]",
                  row.scope === "model" && "text-muted-foreground",
                )}
              >
                {row.value}
              </span>
            </div>
          </div>
        );
      })}
      {rows.length > initial && (
        <button
          type="button"
          onClick={() => setAll((v) => !v)}
          className="mt-0.5 self-start text-[10px] text-muted-foreground hover:text-foreground"
        >
          {all ? "Show fewer" : `Show all ${rows.length}`}
        </button>
      )}
    </div>
  );
};
