import { Slider } from "@/core/ui/slider";
import { ElektroFitSpec } from "@/core/linkers";
import { ErrorNote } from "@/core/ui/error-note";
import { useMemo, useState } from "react";
import { useGetFittedModelQuery, useGetFitSpecHistoriesQuery } from "../../api/graphql";
import { comparableFits, type FitHistory, type FittedValue, fitOf, type TargetCurve } from "../../lib/fitHistory";
import { finite, fmt, Legend, Plot, type Series } from "../mechanism/charts";
import { Fact } from "../sidebars/sidebarParts";
import { FitComparison } from "./FitComparison";
import { type FitRunHistory, useFitHistories } from "./useFitHistories";

/** A log axis suits a loss that shrinks towards zero; one that reaches or crosses it needs a linear one. */
const fitsLog = (losses: readonly number[][]) => losses.flat().every((l) => !Number.isFinite(l) || l > 0);

const TERM_COLORS = ["var(--chart-1)", "var(--chart-5)", "var(--chart-2)", "var(--chart-4)"];
const CURVES: Series[] = [
  { key: "start", label: "start", color: "var(--muted-foreground)", dashed: true },
  { key: "now", label: "this step", color: "var(--chart-3)" },
  { key: "target", label: "target", color: "var(--foreground)", points: true },
];

/** One value's place between its bounds, with every place it has been so far. */
const ValueTrack = ({ value, at }: { value: FittedValue; at: number }) => {
  const now = value.fractions?.[at];
  const edge = now === undefined ? null : now < 0.02 ? "at its lower bound" : now > 0.98 ? "at its upper bound" : null;
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-baseline justify-between gap-2 font-mono text-xs">
        <span className="min-w-0 truncate" title={value.label}>
          {value.label}
        </span>
        <span className="shrink-0 tabular-nums">
          {fmt(value.values[at])} {value.unit}
        </span>
      </div>
      {value.bounds && value.fractions && (
        <>
          <div className="relative h-3 rounded-sm bg-muted">
            {value.fractions.slice(0, at).map((f, k) => (
              <span
                key={k}
                className="absolute inset-y-0.5 w-px bg-muted-foreground/40"
                style={{ left: `${f * 100}%` }}
              />
            ))}
            <span
              className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-background bg-[var(--chart-3)]"
              style={{ left: `${(now ?? 0) * 100}%` }}
            />
          </div>
          <div className="flex justify-between gap-2 font-mono text-[10px] text-muted-foreground">
            <span>{fmt(value.bounds.lower)}</span>
            {edge && <span className="text-foreground">{edge}</span>}
            <span>{fmt(value.bounds.upper)}</span>
          </div>
        </>
      )}
    </div>
  );
};

/** The loss over the steps, with its terms under it when it has any. */
const LossPlot = ({ history, at, onPick }: { history: FitHistory; at: number; onPick: (k: number) => void }) => {
  const { steps, loss, terms } = history;
  const data = useMemo(
    () =>
      steps.map((step, k) => ({
        step,
        loss: finite(loss[k]),
        ...Object.fromEntries(terms.map((term, i) => [`term${i}`, finite(term.values[k])])),
      })),
    [steps, loss, terms],
  );
  const series: Series[] = [
    ...terms.map((term, i) => ({
      key: `term${i}`,
      label: term.name,
      color: TERM_COLORS[i % TERM_COLORS.length],
      dashed: true,
    })),
    { key: "loss", label: terms.length > 0 ? "total" : "loss", color: "var(--chart-3)" },
  ];
  return (
    <div className="flex flex-col gap-2">
      <Plot
        data={data}
        x="step"
        series={series}
        xLabel="step"
        yLabel={history.lossName}
        logY={fitsLog([loss, ...terms.map((term) => term.values)])}
        xMarks={[{ x: steps[at], color: "var(--foreground)" }]}
        onPick={(step) => onPick(Math.max(0, steps.indexOf(step)))}
      />
      {terms.length > 0 && <Legend series={series} />}
    </div>
  );
};

/** What the model answered at one step, against the target: a curve, or rows for named features. */
const PredictionView = ({ target, start, now }: { target: TargetCurve; start: number[]; now: number[] }) => {
  const { x, y, names } = target;
  if (x)
    return (
      <div className="flex flex-col gap-2">
        <Plot
          data={x
            .map((at, i) => ({ x: at, target: finite(y[i]), start: finite(start[i]), now: finite(now[i]) }))
            .sort((a, b) => a.x - b.x)}
          x="x"
          series={CURVES}
          xLabel={target.xLabel}
          yLabel={target.yLabel}
        />
        <Legend series={CURVES} />
      </div>
    );
  return (
    <table className="w-full text-xs">
      <thead className="text-muted-foreground">
        <tr>
          <th className="py-1 text-left font-medium">{target.xLabel}</th>
          <th className="py-1 text-right font-medium">Start</th>
          <th className="py-1 text-right font-medium">This step</th>
          <th className="py-1 text-right font-medium">Target</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-border/60 font-mono tabular-nums">
        {names.map((name, i) => (
          <tr key={i}>
            <td className="py-1">{name}</td>
            <td className="py-1 text-right text-muted-foreground">{fmt(start[i])}</td>
            <td className="py-1 text-right">{fmt(now[i])}</td>
            <td className="py-1 text-right">{fmt(y[i])}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
};

/** One run, at one of its steps: the loss curve, what it predicted, the values it tried. */
export const FitRunView = ({ run: { history, target } }: { run: FitRunHistory }) => {
  const last = history.steps.length - 1;
  const [at, setAt] = useState(last);

  const answered = target !== null && history.predictions[0].length === target.y.length;

  return (
    <div className="flex flex-col gap-5">
      <div className="sticky top-0 z-10 flex flex-col gap-2 bg-background py-2">
        <div className="flex items-baseline justify-between gap-2 text-xs">
          <span className="tabular-nums">
            Step {history.steps[at]} of {history.steps[last]}
          </span>
          <span className="font-mono tabular-nums">loss {history.loss[at].toPrecision(3)}</span>
        </div>
        <Slider aria-label="Step" min={0} max={last} step={1} value={[at]} onValueChange={([k]) => setAt(k)} />
        {history.best !== last && (
          <button
            type="button"
            className="self-start text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
            onClick={() => setAt(history.best)}
          >
            Lowest loss at step {history.steps[history.best]}, not the last
          </button>
        )}
      </div>

      <LossPlot history={history} at={at} onPick={setAt} />

      {answered && <PredictionView target={target} start={history.predictions[0]} now={history.predictions[at]} />}

      {history.values.length > 0 && (
        <div className="flex flex-col gap-3">
          <div className="text-xs font-semibold">Values tried</div>
          {history.values.map((value, i) => (
            <ValueTrack key={i} value={value} at={at} />
          ))}
        </div>
      )}
    </div>
  );
};

/** The Fit tab of a fitted model: how its fit went. */
export const FitSidebar = ({ modelId }: { modelId: string }) => {
  const { data, error } = useGetFittedModelQuery({
    variables: { id: modelId },
    // A fit publishes its steps just after the model, so a cached answer may lack them.
    fetchPolicy: "cache-and-network",
  });
  const model = data?.neuronModel;
  const models = useMemo(() => model && [model], [model]);
  const { runs, error: readError } = useFitHistories(models, { withTarget: true });
  const fit = model && fitOf(model);

  return (
    <div className="flex flex-col gap-4 overflow-y-auto p-4">
      <ErrorNote error={error ?? readError} title="Couldn't read the fit" />
      {fit && (
        <div className="flex flex-col gap-1">
          {fit.spec && (
            <Fact
              label="Fit spec"
              value={
                <ElektroFitSpec.DetailLink object={fit.spec} className="hover:underline">
                  {fit.spec.name}
                </ElektroFitSpec.DetailLink>
              }
            />
          )}
          <Fact label="Fitted to" value={fit.targets.map((target) => target.name).join(", ")} />
          <Fact label="Optimizer" value={fit.fit.optimizer} />
          <Fact label="Steps" value={fit.fit.steps} />
          <Fact label="Final loss" value={fit.fit.loss.toPrecision(3)} />
        </div>
      )}
      {runs?.[0] && <FitRunView key={runs[0].id} run={runs[0]} />}
      {fit && runs?.length === 0 && (
        <p className="text-sm text-muted-foreground">This fit saved only how it ended, not the steps it tried.</p>
      )}
      {fit?.comparison && <FitComparison key={fit.comparison.id} experiment={fit.comparison} />}
    </div>
  );
};

const RUN_COLORS = ["var(--chart-3)", "var(--chart-1)", "var(--chart-5)", "var(--chart-2)", "var(--chart-4)"];

type Comparable = ReturnType<typeof comparableFits>[number];

/** The loss curves of the newest fits with one loss and one target, on one axis. */
const ComparableLosses = ({ group }: { group: Comparable }) => {
  const models = useMemo(() => group.models.slice(0, RUN_COLORS.length), [group]);
  const { runs, error } = useFitHistories(models);

  const rows = useMemo(() => {
    const byStep = new Map<number, Record<string, number | null>>();
    runs?.forEach(({ history }, r) =>
      history.steps.forEach((step, k) => {
        const row = byStep.get(step) ?? { step };
        row[`run${r}`] = finite(history.loss[k]);
        byStep.set(step, row);
      }),
    );
    return [...byStep.values()].sort((a, b) => (a.step ?? 0) - (b.step ?? 0));
  }, [runs]);

  if (error) return <ErrorNote error={error} title="Couldn't read the loss curves" />;
  if (!runs?.length) return null;
  const series = runs.map((run, r): Series => ({ key: `run${r}`, label: run.name, color: RUN_COLORS[r] }));
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <Plot
        data={rows}
        x="step"
        series={series}
        xLabel="step"
        yLabel={[group.loss, ...group.targets].join(" · ")}
        logY={fitsLog(runs.map((run) => run.history.loss))}
      />
      <Legend series={series} />
    </div>
  );
};

/** The loss curves of a spec's fits, a plot per loss and target; nothing when none saved its steps. */
export const FitLossCurves = ({ specId }: { specId: string }) => {
  const { data, error } = useGetFitSpecHistoriesQuery({
    variables: { id: specId },
    fetchPolicy: "cache-and-network",
  });
  const fitRuns = data?.fitSpec.fitRuns;
  const groups = useMemo(() => comparableFits(fitRuns?.map((run) => run.model) ?? []), [fitRuns]);

  if (error) return <ErrorNote error={error} title="Couldn't read the loss curves" />;
  if (groups.length === 0) return null;
  return (
    <div className="grid gap-4 xl:grid-cols-2">
      {groups.map((group) => (
        <ComparableLosses key={group.key} group={group} />
      ))}
    </div>
  );
};
