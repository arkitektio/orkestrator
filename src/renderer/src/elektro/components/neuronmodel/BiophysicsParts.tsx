import { useState } from "react";
import { ElektroMechanism } from "@/core/linkers";
import { cn } from "@/core/util/utils";
import type { MechanismGroup, ParamRow } from "./biophysics";

/**
 * The pieces a model's biophysics is shown with, the same in the section card over the 3D view
 * and in the Info rail: mechanisms as linked chips, a short list of values, and for a fitted value
 * where it sits in its range.
 */

/** Where a fit may move a value: a hairline track with the value's place on it. */
export const FitRange = ({ fit, className }: { fit: NonNullable<ParamRow["fit"]>; className?: string }) => (
  <div
    className={cn("flex min-w-0 items-center gap-1.5 text-[10px] text-muted-foreground", className)}
    title={`Fitted between ${fit.lower} and ${fit.upper}${fit.log ? " (log)" : ""}`}
  >
    <span className="shrink-0 font-mono tabular-nums">{fit.lower.split(" ")[0]}</span>
    <span className="relative h-0.5 min-w-8 flex-1 rounded-full bg-foreground/10">
      {fit.position !== null && (
        <span
          className="absolute top-1/2 size-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary"
          style={{ left: `${fit.position * 100}%` }}
        />
      )}
    </span>
    <span className="shrink-0 font-mono tabular-nums">{fit.upper.split(" ")[0]}</span>
  </div>
);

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
                  row.fit ? "text-primary" : row.scope === "model" && "text-muted-foreground",
                )}
              >
                {row.value}
              </span>
            </div>
            {row.fit && <FitRange fit={row.fit} className="pl-2" />}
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
