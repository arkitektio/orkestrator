import { useElektroParquetEngine } from "../store/parquetEngine";
import type { ParquetQueryEngine } from "@/core/data/parquet/parquetEngine";
import { useEffect, useState } from "react";
import type { FitTableFragment, FittedModelFragment } from "../../api/graphql";
import { fitOf, type FitHistory, readHistory, readTarget, type TargetCurve } from "../../lib/fitHistory";

/** One fitted model with the steps its fit tried, and what it was fitted to. */
export type FitRunHistory = { id: string; name: string; history: FitHistory; target: TargetCurve | null };

/** A whole small table, in file order: a prediction column names a target row by its position. */
const readTable = (engine: ParquetQueryEngine, { store }: FitTableFragment) =>
  engine.readAcross(
    [store],
    (urlOf) =>
      `SELECT * FROM read_parquet('${urlOf(store.id).replaceAll("'", "''")}', file_row_number = true) ORDER BY file_row_number`,
  );

const readRun = async (
  engine: ParquetQueryEngine,
  model: FittedModelFragment,
  withTarget: boolean,
): Promise<FitRunHistory | null> => {
  const fit = fitOf(model);
  if (!fit?.steps) return null;
  const target = withTarget ? fit.target : null;
  const [rows, targetRows] = await Promise.all([
    readTable(engine, fit.steps),
    target ? readTable(engine, target) : [],
  ]);
  const history = readHistory(fit.steps, rows, fit.spec);
  return history && { id: model.id, name: model.name, history, target: target && readTarget(target, targetRows) };
};

/**
 * The step histories of fitted models, in their order; a model whose fit saved none is left
 * out. Null while reading. Pass a stable `models` (a query's own array or a memo).
 */
export const useFitHistories = (
  models: readonly FittedModelFragment[] | undefined,
  { withTarget = false }: { withTarget?: boolean } = {},
): { runs: FitRunHistory[] | null; error: unknown } => {
  const engine = useElektroParquetEngine();
  const [state, setState] = useState<{ runs: FitRunHistory[] | null; error: unknown }>({ runs: null, error: null });

  useEffect(() => {
    if (!engine || !models) return;
    let stale = false;
    setState({ runs: null, error: null });
    Promise.all(models.map((model) => readRun(engine, model, withTarget))).then(
      (runs) => !stale && setState({ runs: runs.filter((run) => run !== null), error: null }),
      (error) => !stale && setState({ runs: null, error }),
    );
    return () => {
      stale = true;
    };
  }, [engine, models, withTarget]);

  return state;
};
