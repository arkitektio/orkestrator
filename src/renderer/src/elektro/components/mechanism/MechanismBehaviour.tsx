import { Button } from "@/core/ui/button";
import { type ChartConfig, ChartContainer, ChartTooltip, ChartTooltipContent } from "@/core/ui/chart";
import { Input } from "@/core/ui/input";
import { Slider } from "@/core/ui/slider";
import { Switch } from "@/core/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/core/ui/tabs";
import { useDeferredValue, useMemo, useState } from "react";
import { CartesianGrid, Line, LineChart, ReferenceLine, XAxis, YAxis } from "recharts";
import {
  type ClampProtocol,
  currentLabel,
  steadySweep,
  voltageClamp,
  voltageGrid,
} from "../../lib/mechanismAnalysis";
import {
  compileMechanism,
  type Dimension,
  inputsOf,
  type Mechanism,
  type MechanismDefinition,
  nominalScope,
  type Scope,
  UNITS,
} from "../../lib/mechanismEval";

// ---------------------------------------------------------------- controls

type Control = { name: string; dimension: Dimension; group: string; min: number; max: number; log: boolean };

/** A slider range around the nominal value: log for positive magnitudes, linear for potentials. */
const controlFor = (name: string, dimension: Dimension, group: string, nominal: number): Control => {
  if (dimension === "temperature") return { name, dimension, group, min: 0, max: 45, log: false };
  if (dimension === "voltage") {
    const [min, max] = group === "Ions" ? [-120, 150] : [nominal - 60, nominal + 60];
    return { name, dimension, group, min, max, log: false };
  }
  if (dimension === "current_density") return { name, dimension, group, min: -0.1, max: 0.1, log: false };
  if (nominal > 0) return { name, dimension, group, min: nominal / 100, max: nominal * 100, log: true };
  if (nominal < 0) return { name, dimension, group, min: 3 * nominal, max: -3 * nominal, log: false };
  // Zero by default (a .mod default the model sets): a log range over typical magnitudes.
  const span = POSITIVE[dimension];
  if (span) return { name, dimension, group, min: span[0], max: span[1], log: true };
  return { name, dimension, group, min: -1, max: 1, log: false };
};

const POSITIVE: Partial<Record<Dimension, [number, number]>> = {
  conductance_density: [1e-6, 10],
  concentration: [1e-7, 100],
  time: [1e-3, 1e3],
  rate: [1e-3, 1e3],
};

const STEPS = 1000;
const toSlider = (c: Control, x: number) => {
  const p = c.log ? (STEPS * Math.log(x / c.min)) / Math.log(c.max / c.min) : (STEPS * (x - c.min)) / (c.max - c.min);
  return Number.isFinite(p) ? Math.min(STEPS, Math.max(0, p)) : 0;
};
const fromSlider = (c: Control, p: number) =>
  c.log ? c.min * Math.pow(c.max / c.min, p / STEPS) : c.min + ((c.max - c.min) * p) / STEPS;

const fmt = (x: number) => (x === 0 ? "0" : Math.abs(x) >= 1e4 || Math.abs(x) < 1e-3 ? x.toExponential(3) : String(+x.toPrecision(4)));

const ControlRow = ({ c, value, nominal, onChange }: { c: Control; value: number; nominal: number; onChange: (x: number) => void }) => {
  const [text, setText] = useState<string | null>(null);
  return (
    <div className="grid grid-cols-[7rem_1fr_6.5rem] items-center gap-2" title={`${c.name} (${UNITS[c.dimension]}), default ${fmt(nominal)}`}>
      <span className={`truncate font-mono text-xs ${value !== nominal ? "text-foreground" : "text-muted-foreground"}`}>{c.name}</span>
      <Slider
        min={0}
        max={STEPS}
        step={1}
        value={[toSlider(c, value)]}
        onValueChange={([p]) => onChange(fromSlider(c, p))}
      />
      <div className="flex items-center gap-1">
        <Input
          className="h-6 px-1 font-mono text-xs tabular-nums"
          value={text ?? fmt(value)}
          onChange={(e) => setText(e.target.value)}
          onBlur={() => {
            const x = Number(text);
            if (text !== null && text.trim() !== "" && Number.isFinite(x)) onChange(x);
            setText(null);
          }}
          onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
        />
        <span className="w-9 shrink-0 text-[10px] text-muted-foreground">{UNITS[c.dimension]}</span>
      </div>
    </div>
  );
};

// ---------------------------------------------------------------- charts

const HUES = [250, 25, 145, 300, 75, 200, 350, 110];
const categorical = (k: number) => `oklch(0.65 0.17 ${HUES[k % HUES.length]})`;
/** Dark to light along a family of clamp steps. */
const sequential = (k: number, n: number) => `oklch(${0.35 + (0.5 * k) / Math.max(1, n - 1)} 0.15 250)`;

const configOf = (keys: { key: string; label: string; color: string }[]): ChartConfig =>
  Object.fromEntries(keys.map(({ key, label, color }) => [key, { label, color }]));

type Series = { key: string; label: string; color: string };

const Plot = ({
  data,
  x,
  series,
  xLabel,
  yLabel,
  logY = false,
  zeroLine = false,
}: {
  data: Record<string, number | null>[];
  x: string;
  series: Series[];
  xLabel: string;
  yLabel: string;
  logY?: boolean;
  zeroLine?: boolean;
}) => (
  <div className="flex min-w-0 flex-col gap-1">
    <span className="text-xs text-muted-foreground">{yLabel}</span>
    <ChartContainer config={configOf(series)} className="aspect-auto h-56 w-full">
      <LineChart data={data} margin={{ left: 4, right: 12, top: 4, bottom: 16 }}>
        <CartesianGrid vertical={false} />
        <XAxis
          dataKey={x}
          type="number"
          domain={["dataMin", "dataMax"]}
          tickCount={7}
          tickFormatter={(t: number) => fmt(t)}
          label={{ value: xLabel, position: "insideBottom", offset: -10, className: "fill-muted-foreground text-[10px]" }}
        />
        <YAxis
          width={56}
          scale={logY ? "log" : "auto"}
          domain={logY ? ["auto", "auto"] : undefined}
          allowDataOverflow={logY}
          tickFormatter={(t: number) => fmt(t)}
        />
        {zeroLine && <ReferenceLine y={0} strokeDasharray="3 3" />}
        <ChartTooltip
          content={<ChartTooltipContent labelFormatter={(_, p) => `${xLabel} ${fmt(Number(p?.[0]?.payload?.[x]))}`} />}
        />
        {series.map((s) => (
          <Line
            key={s.key}
            dataKey={s.key}
            stroke={`var(--color-${s.key})`}
            dot={false}
            strokeWidth={1.5}
            isAnimationActive={false}
            connectNulls={false}
          />
        ))}
      </LineChart>
    </ChartContainer>
  </div>
);

const Legend = ({ series }: { series: Series[] }) => (
  <div className="flex flex-wrap gap-3">
    {series.map((s) => (
      <span key={s.key} className="flex items-center gap-1 font-mono text-xs">
        <span className="h-0.5 w-3 rounded" style={{ background: s.color }} />
        {s.label}
      </span>
    ))}
  </div>
);

// ---------------------------------------------------------------- views

const finite = (x: number | null | undefined) => (x !== null && x !== undefined && Number.isFinite(x) ? x : null);

const Gates = ({ m, scope }: { m: Mechanism; scope: Scope }) => {
  const [logTau, setLogTau] = useState(true);
  const { rows, gates, unitless, others, schemes } = useMemo(() => {
    const { points, kinds } = steadySweep(m, scope, voltageGrid(-120, 60, 241));
    const states = m.defn.states;
    const gates = states.filter((s) => kinds[s.name] === "gate");
    const rows = points.map((p) => {
      const row: Record<string, number | null> = { v: p.v };
      for (const s of states) {
        row[`inf_${s.name}`] = finite(p.inf[s.name]);
        row[`tau_${s.name}`] = finite(p.tau[s.name]);
      }
      return row;
    });
    return {
      rows,
      gates,
      unitless: gates.filter((s) => s.dimension === "dimensionless"),
      others: states.filter((s) => kinds[s.name] === "other").map((s) => s.name),
      schemes: states.filter((s) => kinds[s.name] === "scheme"),
    };
  }, [m, scope]);

  if (m.defn.states.length === 0) return <p className="text-sm text-muted-foreground">No states: the current is instantaneous.</p>;
  const color = (name: string) => categorical(m.defn.states.findIndex((s) => s.name === name));
  const infSeries = [...unitless, ...schemes].map((s) => ({ key: `inf_${s.name}`, label: s.name, color: color(s.name) }));
  const tauSeries = gates.map((s) => ({ key: `tau_${s.name}`, label: s.name, color: color(s.name) }));
  const concentration = gates.filter((s) => s.dimension !== "dimensionless");

  return (
    <div className="flex flex-col gap-3">
      <Legend series={infSeries} />
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {infSeries.length > 0 && <Plot data={rows} x="v" series={infSeries} xLabel="V (mV)" yLabel="Steady state x∞" />}
        {tauSeries.length > 0 && (
          <div className="flex flex-col gap-1">
            <Plot data={rows} x="v" series={tauSeries} xLabel="V (mV)" yLabel="Time constant τ (ms)" logY={logTau} />
            <label className="flex items-center gap-2 self-end text-xs text-muted-foreground">
              <Switch checked={logTau} onCheckedChange={setLogTau} /> log τ
            </label>
          </div>
        )}
        {concentration.map((s) => (
          <Plot
            key={s.name}
            data={rows}
            x="v"
            series={[{ key: `inf_${s.name}`, label: s.name, color: color(s.name) }]}
            xLabel="V (mV)"
            yLabel={`${s.name} at rest (${UNITS[s.dimension]})`}
          />
        ))}
      </div>
      {others.length > 0 && (
        <p className="text-xs text-muted-foreground">
          Not a first-order gate (x′ is not linear in x), so held at its nominal value:{" "}
          <span className="font-mono">{others.join(", ")}</span>
        </p>
      )}
    </div>
  );
};

const SteadyCurrents = ({ m, scope }: { m: Mechanism; scope: Scope }) => {
  const { rows, currents, conductances } = useMemo(() => {
    const { points } = steadySweep(m, scope, voltageGrid(-120, 60, 241));
    const labels = m.currents.map((c) => currentLabel(c.ion));
    const rows = points.map((p) => {
      const row: Record<string, number | null> = { v: p.v };
      for (const l of labels) {
        row[`i_${l}`] = finite(p.currents[l]);
        row[`g_${l}`] = finite(p.conductances[l]);
      }
      return row;
    });
    const conductances = labels.filter((l) => points.some((p) => p.conductances[l] !== null));
    return { rows, currents: labels, conductances };
  }, [m, scope]);

  if (currents.length === 0) return <p className="text-sm text-muted-foreground">No membrane current: this mechanism only moves a concentration.</p>;
  const iSeries = currents.map((l, k) => ({ key: `i_${l}`, label: l, color: categorical(k) }));
  const gSeries = conductances.map((l) => ({ key: `g_${l}`, label: l.replace(/^i/, "g"), color: categorical(currents.indexOf(l)) }));
  return (
    <div className="flex flex-col gap-3">
      <Legend series={iSeries} />
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Plot data={rows} x="v" series={iSeries} xLabel="V (mV)" yLabel="Steady-state current (mA/cm², outward +)" zeroLine />
        {gSeries.length > 0 && <Plot data={rows} x="v" series={gSeries} xLabel="V (mV)" yLabel="Chord conductance I/(V − E) (S/cm²)" />}
      </div>
    </div>
  );
};

/** A number typed freely ("-", "1e") and committed on blur or Enter. */
const NumberField = ({ label, value, onChange }: { label: string; value: number; onChange: (x: number) => void }) => {
  const [text, setText] = useState<string | null>(null);
  return (
    <label className="flex flex-col gap-0.5 text-[10px] text-muted-foreground">
      {label}
      <Input
        inputMode="decimal"
        className="h-7 w-20 px-1 font-mono text-xs tabular-nums"
        value={text ?? String(value)}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => {
          const x = Number(text);
          if (text !== null && text.trim() !== "" && Number.isFinite(x)) onChange(x);
          setText(null);
        }}
        onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
      />
    </label>
  );
};

/** Solver steps (time steps × traces) one protocol may take; past it dt grows. */
const CLAMP_BUDGET = 150_000;

const Clamp = ({ m, scope }: { m: Mechanism; scope: Scope }) => {
  const [proto, setProto] = useState({ hold: -90, from: -80, to: 40, by: 10, pre: 5, step: 50, post: 10 });
  const p = useDeferredValue(proto);
  const { rows, iv, series, dt } = useMemo(() => {
    const n = Math.max(1, Math.min(25, Math.floor((p.to - p.from) / Math.max(1e-6, Math.abs(p.by))) + 1));
    const steps = Array.from({ length: n }, (_, k) => p.from + k * Math.abs(p.by));
    const [pre, step, post] = [p.pre, p.step, p.post].map((x) => Math.max(0, x));
    const dt = Math.max(0.025, ((pre + step + post) * n) / CLAMP_BUDGET);
    const protocol: ClampProtocol = { hold: p.hold, steps, pre, step, post, dt };
    const traces = voltageClamp(m, scope, protocol);
    const rows = (traces[0]?.t ?? []).map((t, j) => {
      const row: Record<string, number | null> = { t };
      traces.forEach((tr, k) => (row[`s${k}`] = finite(tr.i[j])));
      return row;
    });
    const iv = traces.map((tr) => ({ v: tr.step, peak: finite(tr.peak), end: finite(tr.end) }));
    const series = traces.map((tr, k) => ({ key: `s${k}`, label: `${fmt(tr.step)} mV`, color: sequential(k, traces.length) }));
    return { rows, iv, series, dt };
  }, [m, scope, p]);

  if (m.currents.length === 0) return <p className="text-sm text-muted-foreground">No membrane current to clamp.</p>;
  const set = (k: keyof typeof proto) => (x: number) => setProto((old) => ({ ...old, [k]: x }));
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end gap-2">
        <NumberField label="Hold (mV)" value={proto.hold} onChange={set("hold")} />
        <NumberField label="Steps from (mV)" value={proto.from} onChange={set("from")} />
        <NumberField label="to (mV)" value={proto.to} onChange={set("to")} />
        <NumberField label="by (mV)" value={proto.by} onChange={set("by")} />
        <NumberField label="Before (ms)" value={proto.pre} onChange={set("pre")} />
        <NumberField label="Step (ms)" value={proto.step} onChange={set("step")} />
        <NumberField label="After (ms)" value={proto.post} onChange={set("post")} />
      </div>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Plot data={rows} x="t" series={series} xLabel="t (ms)" yLabel="Total current (mA/cm², outward +)" zeroLine />
        <Plot
          data={iv}
          x="v"
          series={[
            { key: "peak", label: "peak", color: categorical(0) },
            { key: "end", label: "end of step", color: categorical(1) },
          ]}
          xLabel="Step V (mV)"
          yLabel="I–V: peak and end of step (mA/cm²)"
          zeroLine
        />
      </div>
      <p className="text-xs text-muted-foreground">
        From rest at the holding potential; gates step by exponential Euler (dt {fmt(dt)} ms{dt > 0.025 ? ", coarser for this long protocol" : ""}), other states by RK4.
      </p>
    </div>
  );
};

// ---------------------------------------------------------------- the panel

/** Inspect a mechanism's dynamics: gates, steady-state currents and voltage clamp, live under its parameters. */
export const MechanismBehaviour = ({ definition }: { definition: unknown }) => {
  const compiled = useMemo(() => {
    try {
      const defn = definition as MechanismDefinition;
      const nominal = nominalScope(defn);
      const controls = [
        ...defn.parameters.map((p) => controlFor(p.name, p.dimension, "Parameters", p.default)),
        ...inputsOf(defn).map((i) =>
          controlFor(i.name, i.dimension, i.what === "temperature" ? "Temperature" : "Ions", nominal[i.name]),
        ),
      ];
      return { m: compileMechanism(defn), nominal, controls, error: null };
    } catch (e) {
      return { m: null, nominal: {} as Scope, controls: [] as Control[], error: e instanceof Error ? e.message : String(e) };
    }
  }, [definition]);
  const [values, setValues] = useState<Scope>({});
  const scope = useDeferredValue(useMemo(() => ({ ...compiled.nominal, ...values }), [compiled.nominal, values]));
  const { controls } = compiled;

  if (!compiled.m) return <p className="text-sm text-destructive">Cannot evaluate this definition: {compiled.error}</p>;
  const changed = Object.keys(values).length > 0;
  const off = compiled.m.defn.parameters.filter((p) => p.dimension === "conductance_density" && scope[p.name] === 0);
  const groups = [...new Set(controls.map((c) => c.group))];

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[22rem_1fr]">
      <div className="flex flex-col gap-3">
        {groups.map((g) => (
          <div key={g} className="flex flex-col gap-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{g}</span>
            {controls
              .filter((c) => c.group === g)
              .map((c) => (
                <ControlRow
                  key={c.name}
                  c={c}
                  nominal={compiled.nominal[c.name]}
                  value={values[c.name] ?? compiled.nominal[c.name]}
                  onChange={(x) => setValues((old) => ({ ...old, [c.name]: x }))}
                />
              ))}
          </div>
        ))}
        <Button variant="outline" size="sm" className="self-start" disabled={!changed} onClick={() => setValues({})}>
          Reset to defaults
        </Button>
      </div>
      <Tabs defaultValue="gates" className="min-w-0">
        {off.length > 0 && (
          <p className="mb-2 text-xs text-muted-foreground">
            <span className="font-mono">{off.map((p) => p.name).join(", ")}</span> {off.length > 1 ? "are" : "is"} 0 by
            default (models set it), so the currents are flat: raise it to see them.
          </p>
        )}
        <TabsList>
          <TabsTrigger value="gates" className="text-xs">Gates</TabsTrigger>
          <TabsTrigger value="steady" className="text-xs">Steady state</TabsTrigger>
          <TabsTrigger value="clamp" className="text-xs">Voltage clamp</TabsTrigger>
        </TabsList>
        <TabsContent value="gates" className="pt-3">
          <Gates m={compiled.m} scope={scope} />
        </TabsContent>
        <TabsContent value="steady" className="pt-3">
          <SteadyCurrents m={compiled.m} scope={scope} />
        </TabsContent>
        <TabsContent value="clamp" className="pt-3">
          <Clamp m={compiled.m} scope={scope} />
        </TabsContent>
      </Tabs>
    </div>
  );
};
