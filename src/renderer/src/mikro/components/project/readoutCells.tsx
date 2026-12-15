import { bindSqlLiteral } from "@/core/data/parquet/sqlBind";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/core/ui/tooltip";
import type { AttributeLookupEngine } from "@/mikro/lib/attributes/lookupEngine";
import { useAttributeServiceOrNull } from "@/mikro/lib/attributes/AttributeServiceProvider";
import { AlertTriangle, Loader2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { ReadoutAggregate, type ReadoutPlanFragment, type ReadoutTableFragment } from "../../api/graphql";
import { cellText } from "../entity/readouts";
import { None } from "../knowledge/parts";

export type ReadoutCellData = ReadoutTableFragment["rows"][number]["cells"][number];

/** A planned cell, read: the value in the plan's unit, or what went wrong. */
export type PlanResult = { value: number | null; code: string | null; unit: string | null; warnings: string[] };

/** Keyed by everything the statement depends on: tables never change, so a result never goes stale. */
const planKey = (plan: ReadoutPlanFragment): string =>
  [plan.store, plan.sql, plan.factor, ...plan.params].join("\u0001");

const results = new Map<string, Promise<PlanResult>>();

const asNumber = (value: unknown): number | null =>
  value == null ? null : typeof value === "bigint" ? Number(value) : Number(value);

/** Run a plan's SQL over its table's Parquet: the URL bound first, then its params. */
export const runPlan = (engine: AttributeLookupEngine, plan: ReadoutPlanFragment): Promise<PlanResult> => {
  const key = planKey(plan);
  const known = results.get(key);
  if (known) return known;
  const running = engine
    .readAcross([{ id: plan.store }], (urlOf) => bindSqlLiteral(plan.sql, [urlOf(plan.store), ...plan.params]))
    .then(([row]) => {
      const raw = asNumber(row?.value);
      const n = asNumber(row?.n) ?? 0;
      const warnings: string[] = [];
      if (plan.aggregate === ReadoutAggregate.Only && n > 1) warnings.push(`${n} rows where it takes one: filter the rows, or aggregate`);
      else if (n === 0) warnings.push("No rows to read");
      const value = raw == null ? null : plan.aggregate === ReadoutAggregate.Count ? raw : raw * plan.factor;
      const code = value == null && row?.code != null ? String(row.code) : null;
      return { value, code, unit: plan.aggregate === ReadoutAggregate.Count ? null : (plan.unit ?? null), warnings };
    });
  results.set(key, running);
  // A failed read (an expired grant, a network blip) is not remembered: the next look retries.
  running.catch(() => results.delete(key));
  return running;
};

type Settled = { result?: PlanResult; error?: string };

/** Every planned cell of `rows`, run in the browser; keyed by `planKey`. */
export const usePlannedCells = (rows: ReadoutTableFragment["rows"]) => {
  const service = useAttributeServiceOrNull();
  const plans = useMemo(
    () => rows.flatMap((row) => row.cells.flatMap((cell) => (cell.plan ? [cell.plan] : []))),
    [rows],
  );
  const [settled, setSettled] = useState<Record<string, Settled>>({});
  useEffect(() => {
    if (!service) return;
    let live = true;
    for (const plan of plans) {
      const key = planKey(plan);
      runPlan(service.engine, plan).then(
        (result) => live && setSettled((was) => (was[key]?.result === result ? was : { ...was, [key]: { result } })),
        (error: unknown) =>
          live && setSettled((was) => ({ ...was, [key]: { error: error instanceof Error ? error.message : String(error) } })),
      );
    }
    return () => {
      live = false;
    };
  }, [service, plans]);
  return (cell: ReadoutCellData): Settled | "pending" | null =>
    cell.plan ? (settled[planKey(cell.plan)] ?? "pending") : null;
};

/** What a cell shows, planned or not: its value (or code), and every warning. */
export const cellShown = (
  cell: ReadoutCellData,
  planned: Settled | "pending" | null,
): { text: string | null; warnings: string[]; pending: boolean } => {
  if (planned === "pending") return { text: null, warnings: cell.warnings, pending: true };
  if (planned?.error) return { text: null, warnings: [...cell.warnings, planned.error], pending: false };
  const result = planned?.result;
  const shown = result ? { value: result.value, unit: result.unit, code: result.code } : cell;
  return { text: cellText(shown), warnings: [...cell.warnings, ...(result?.warnings ?? [])], pending: false };
};

/** One readout cell: the value, `of n` when several made it, a warning mark with every warning. */
export const ReadoutCellValue = ({
  cell,
  planned,
  aggregate,
}: {
  cell: ReadoutCellData | undefined;
  planned: Settled | "pending" | null;
  aggregate: ReadoutAggregate;
}) => {
  if (!cell) return <None />;
  const { text, warnings, pending } = cellShown(cell, planned);
  const many = !cell.plan && cell.count > 1 && aggregate !== ReadoutAggregate.Count;
  return (
    <span className="inline-flex items-center gap-1.5 tabular-nums">
      {pending ? <Loader2 className="h-3 w-3 animate-spin text-muted-foreground" aria-label="Reading" /> : (text ?? <None />)}
      {many && text && <span className="text-[0.65rem] text-muted-foreground">of {cell.count}</span>}
      {warnings.length > 0 && (
        <Tooltip>
          <TooltipTrigger asChild>
            <AlertTriangle className="h-3.5 w-3.5 text-destructive" aria-label={warnings.join("; ")} />
          </TooltipTrigger>
          <TooltipContent className="max-w-xs">
            {warnings.map((warning) => (
              <p key={warning}>{warning}</p>
            ))}
          </TooltipContent>
        </Tooltip>
      )}
    </span>
  );
};
