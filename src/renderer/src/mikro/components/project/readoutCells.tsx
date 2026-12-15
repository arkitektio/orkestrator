import { bindSqlLiteral } from "@/core/data/parquet/sqlBind";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/core/ui/tooltip";
import { useAttributeServiceOrNull } from "@/mikro/lib/attributes/AttributeServiceProvider";
import type { AttributeLookupEngine } from "@/mikro/lib/attributes/lookupEngine";
import { AlertTriangle, Loader2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  ReadoutAggregate,
  type ReadoutCellPlanFragment,
  type ReadoutMeasureFragment,
  type ReadoutRowPlanFragment,
  ReadoutSource,
  type ReadoutTableFragment,
} from "../../api/graphql";
import { cellText } from "../entity/readouts";
import { None } from "../knowledge/parts";

export type ReadoutRowData = ReadoutTableFragment["rows"][number];
export type ReadoutCellData = ReadoutRowData["cells"][number];

/** One TABLE column's value, in the plan's unit; `code` when it is text, not a number. */
export type PlannedValue = { value: number | null; unit: string | null; code: string | null; warnings?: string[]; pending?: boolean };
/** One row of the table a plan reads: its key, each measure's value. */
export type PlannedRow = { key: string | null; values: Record<string, PlannedValue> };

/** Tables never change, so a plan's result never goes stale. */
const planKey = (plan: ReadoutRowPlanFragment): string => [plan.store, plan.sql, ...plan.columns.map((c) => c.factor)].join("\u0001");

const results = new Map<string, Promise<PlannedRow[]>>();

const asNumber = (value: unknown): number | null => (value == null ? null : Number(value));

/** Run a member's plan over its table's Parquet, the grant URL its one parameter: every row. */
export const runPlan = (engine: AttributeLookupEngine, plan: ReadoutRowPlanFragment): Promise<PlannedRow[]> => {
  const key = planKey(plan);
  const known = results.get(key);
  if (known) return known;
  const running = engine
    .readAcross([{ id: plan.store }], (urlOf) => bindSqlLiteral(plan.sql, [urlOf(plan.store)]))
    .then((records) =>
      records.map((record) => {
        const values: Record<string, PlannedValue> = {};
        plan.columns.forEach((column, index) => {
          const raw = asNumber(record[`v${index}`]);
          const text = record[`c${index}`];
          const value = raw == null ? null : raw * column.factor;
          values[column.measure] = { value, unit: column.unit ?? null, code: value == null && text != null ? String(text) : null };
        });
        return { key: record.k == null ? null : String(record.k), values };
      }),
    );
  results.set(key, running);
  // A failed read (an expired grant, a network blip) is not remembered: the next look retries.
  running.catch(() => results.delete(key));
  return running;
};

const cellKey = (plan: ReadoutCellPlanFragment): string => ["cell", plan.store, plan.sql, plan.factor].join("\u0001");
const cellResults = new Map<string, Promise<PlannedValue>>();

/** Run one member's TABLE column down its own path: the table made one value. */
export const runCellPlan = (engine: AttributeLookupEngine, plan: ReadoutCellPlanFragment): Promise<PlannedValue> => {
  const key = cellKey(plan);
  const known = cellResults.get(key);
  if (known) return known;
  const running = engine
    .readAcross([{ id: plan.store }], (urlOf) => bindSqlLiteral(plan.sql, [urlOf(plan.store)]))
    .then(([record]) => {
      const n = asNumber(record?.n) ?? 0;
      const warnings: string[] = [];
      if (n === 0) warnings.push("Its table has no rows");
      if (plan.aggregate === ReadoutAggregate.Only && n > 1) warnings.push(`${n} rows of \`${plan.column}\` where it takes one: aggregate it`);
      const raw = asNumber(record?.v0);
      const value = raw == null ? null : plan.aggregate === ReadoutAggregate.Count ? raw : raw * plan.factor;
      const text = record?.c0;
      return { value, unit: plan.unit ?? null, code: value == null && text != null ? String(text) : null, warnings };
    });
  cellResults.set(key, running);
  running.catch(() => cellResults.delete(key));
  return running;
};

/** One row as shown: one row of a member's table, or the member alone when it has none. */
export type ShownRow = {
  row: ReadoutRowData;
  /** The row's key in its table; null for a member without one. */
  key: string | null;
  values: Record<string, PlannedValue>;
  warnings: string[];
  pending: boolean;
  /** Its index among the rows its member expands to. */
  index: number;
};

type Settled = { rows?: PlannedRow[]; error?: string };

/** Every member row's plan run in the browser, expanded into the rows shown. */
export const useShownRows = (rows: ReadoutRowData[]): ShownRow[] => {
  const service = useAttributeServiceOrNull();
  const plans = useMemo(() => rows.flatMap((row) => (row.plan ? [row.plan] : [])), [rows]);
  const cellPlans = useMemo(() => rows.flatMap((row) => row.cells.flatMap((c) => (c.plan ? [c.plan] : []))), [rows]);
  const [settled, setSettled] = useState<Record<string, Settled>>({});
  const [cells, setCells] = useState<Record<string, PlannedValue>>({});
  useEffect(() => {
    if (!service) return;
    let live = true;
    for (const plan of cellPlans) {
      const key = cellKey(plan);
      runCellPlan(service.engine, plan).then(
        (value) => live && setCells((was) => (was[key] === value ? was : { ...was, [key]: value })),
        (error: unknown) =>
          live &&
          setCells((was) => ({
            ...was,
            [key]: { value: null, unit: null, code: null, warnings: [error instanceof Error ? error.message : String(error)] },
          })),
      );
    }
    return () => {
      live = false;
    };
  }, [service, cellPlans]);
  useEffect(() => {
    if (!service) return;
    let live = true;
    for (const plan of plans) {
      const key = planKey(plan);
      runPlan(service.engine, plan).then(
        (planned) => live && setSettled((was) => (was[key]?.rows === planned ? was : { ...was, [key]: { rows: planned } })),
        (error: unknown) => live && setSettled((was) => ({ ...was, [key]: { error: error instanceof Error ? error.message : String(error) } })),
      );
    }
    return () => {
      live = false;
    };
  }, [service, plans]);

  return useMemo(
    () =>
      rows.flatMap((row): ShownRow[] => {
        // A member's own columns down their own paths: one value, the same on each of its rows.
        const own: Record<string, PlannedValue> = {};
        for (const c of row.cells) {
          if (!c.plan) continue;
          own[c.measure] = cells[cellKey(c.plan)] ?? { value: null, unit: null, code: null, pending: true };
        }
        const base = { row, key: null, values: own, warnings: row.warnings, pending: false, index: 0 };
        if (!row.plan) return [base];
        const done = settled[planKey(row.plan)];
        if (!done) return [{ ...base, pending: true }];
        if (done.error) return [{ ...base, warnings: [...row.warnings, done.error] }];
        const planned = done.rows ?? [];
        if (planned.length === 0) return [{ ...base, warnings: [...row.warnings, "The table has no rows"] }];
        return planned.map((p, index) => ({ row, key: p.key, values: { ...own, ...p.values }, warnings: row.warnings, pending: false, index }));
      }),
    [rows, settled, cells],
  );
};

/** What one cell shows: a TABLE column's planned value, else the server's. */
export const cellShown = (
  measure: ReadoutMeasureFragment,
  shown: ShownRow,
): { cell?: ReadoutCellData; text: string | null; warnings: string[]; pending: boolean } => {
  const cell = shown.row.cells.find((c) => c.measure === measure.key);
  if (measure.source !== ReadoutSource.Table) {
    return { cell, text: cell ? cellText(cell) : null, warnings: cell?.warnings ?? [], pending: false };
  }
  const planned = shown.values[measure.key];
  const pending = cell?.plan ? !!planned?.pending : shown.pending;
  return { cell, text: planned ? cellText(planned) : null, warnings: [...(cell?.warnings ?? []), ...(planned?.warnings ?? [])], pending };
};

const Warnings = ({ warnings }: { warnings: string[] }) =>
  warnings.length === 0 ? null : (
    <Tooltip>
      <TooltipTrigger asChild>
        <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-destructive" aria-label={warnings.join("; ")} />
      </TooltipTrigger>
      <TooltipContent className="max-w-xs">
        {[...new Set(warnings)].map((warning) => (
          <p key={warning}>{warning}</p>
        ))}
      </TooltipContent>
    </Tooltip>
  );

/** A row's own warnings (its path's), beside its name. */
export const RowWarnings = ({ shown }: { shown: ShownRow }) => <Warnings warnings={shown.warnings} />;

/** One readout cell: the value, `of n` when several made it, a warning mark with every warning. */
export const ReadoutCellValue = ({ measure, shown }: { measure: ReadoutMeasureFragment; shown: ShownRow }) => {
  const { cell, text, warnings, pending } = cellShown(measure, shown);
  const many = measure.source !== ReadoutSource.Table && cell && cell.count > 1 && measure.aggregate !== ReadoutAggregate.Count;
  return (
    <span className="inline-flex items-center gap-1.5 tabular-nums">
      {pending ? <Loader2 className="h-3 w-3 animate-spin text-muted-foreground" aria-label="Reading" /> : (text ?? <None />)}
      {many && text && <span className="text-[0.65rem] text-muted-foreground">of {cell.count}</span>}
      <Warnings warnings={warnings} />
    </span>
  );
};
