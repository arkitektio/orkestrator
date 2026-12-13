/**
 * Where the mechanism stops being smooth in V, and a look at any variable and its slope there.
 * What a fit's gradient (Jaxley) or NEURON's Newton step trips over: divisions by zero, case
 * switches that jump or kink, and soft steps steep enough to act like switches.
 */
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/core/ui/select";
import { type ReactNode, useMemo, useState } from "react";
import { voltageGrid } from "../../lib/mechanismAnalysis";
import { type Mechanism, type Scope, UNITS } from "../../lib/mechanismEval";
import { derivedSeries, slopeSeries, smoothnessOf } from "../../lib/mechanismSmoothness";
import { categorical, fmt, Plot } from "./charts";

/** Steeper than this (mV) and a soft step is worth a look: a 1 mV step in a 0.025 ms solver is nearly a switch. */
const STEEP = 2;

const COLORS = { pole: "oklch(0.6 0.2 25)", removable: "oklch(0.7 0.15 75)", jump: "oklch(0.6 0.2 25)", kink: "oklch(0.7 0.15 75)", soft: "oklch(0.65 0.12 250)" };

const Finding = ({ color, children }: { color: string; children: ReactNode }) => (
  <li className="flex items-baseline gap-2 text-xs">
    <span className="mt-1 h-2 w-2 shrink-0 rounded-full" style={{ background: color }} />
    <span>{children}</span>
  </li>
);

const Name = ({ children }: { children: ReactNode }) => <span className="font-mono">{children}</span>;

export const Smoothness = ({ m, scope }: { m: Mechanism; scope: Scope }) => {
  const s = useMemo(() => smoothnessOf(m, scope), [m, scope]);
  const variables = useMemo(() => [...m.defn.derived.map((d) => d.name), ...m.defn.conditional.map((c) => c.name)], [m]);
  const involved = [...s.switches, ...s.singularities, ...s.softSteps].map((x) => x.where).find((w) => variables.includes(w));
  const [picked, setPicked] = useState<string | null>(null);
  const name = picked && variables.includes(picked) ? picked : (involved ?? variables[0]);

  const { rows, marks } = useMemo(() => {
    if (!name) return { rows: [], marks: [] };
    const vs = voltageGrid(-120, 60, 1441);
    const values = derivedSeries(m, scope, name, vs);
    const slopes = slopeSeries(values, vs);
    const rows = vs.map((v, k) => ({ v, value: values[k], slope: slopes[k] }));
    const marks = [
      ...s.singularities.filter((x) => x.where === name).map((x) => ({ x: x.v, color: COLORS[x.kind] })),
      ...s.switches.filter((x) => x.where === name && x.kind !== "smooth").map((x) => ({ x: x.v, color: COLORS[x.kind] })),
      ...s.softSteps.filter((x) => x.where === name).map((x) => ({ x: x.v, color: COLORS.soft })),
    ];
    return { rows, marks };
  }, [m, scope, name, s]);

  const dimension = [...m.defn.derived, ...m.defn.conditional].find((x) => x.name === name)?.dimension;
  const unit = dimension && dimension !== "dimensionless" ? UNITS[dimension] : "";
  const steep = s.softSteps.filter((x) => x.width < STEEP);
  const gentle = s.softSteps.length - steep.length;
  const clean = !s.singularities.length && !s.switches.some((x) => x.kind !== "smooth") && !s.offVoltage.length && !steep.length;

  return (
    <div className="flex flex-col gap-4">
      {clean ? (
        <p className="text-sm text-muted-foreground">
          Smooth in V from −120 to 60 mV: no division by zero, no switch that jumps or kinks{gentle ? `, and its ${gentle} soft step${gentle > 1 ? "s are" : " is"} wider than ${STEEP} mV` : ""}.
        </p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {s.singularities.map((x, k) => (
            <Finding key={`s${k}`} color={COLORS[x.kind]}>
              <Name>{x.where}</Name> divides by zero at V = {fmt(x.v)} mV:{" "}
              {x.kind === "removable" ? (
                <>
                  0/0 with limit {fmt(x.limit ?? NaN)}. NaN exactly there and noisy close by; write it with <Name>exprel</Name>.
                </>
              ) : (
                <>a pole, the value runs off to infinity.</>
              )}
            </Finding>
          ))}
          {s.switches
            .filter((x) => x.kind !== "smooth")
            .map((x, k) => (
              <Finding key={`w${k}`} color={COLORS[x.kind]}>
                <Name>{x.where}</Name> changes case at V = {fmt(x.v)} mV and{" "}
                {x.kind === "jump" ? (
                  <>jumps by {fmt(x.jump)}: not continuous, so no gradient across it.</>
                ) : (
                  <>
                    kinks, its slope going from {fmt(x.slopes[0])} to {fmt(x.slopes[1])} per mV.
                  </>
                )}
              </Finding>
            ))}
          {s.offVoltage.map((x) => (
            <Finding key={`o${x.where}`} color={COLORS.kink}>
              <Name>{x.where}</Name> chooses its case by <Name>{x.names.join(", ")}</Name>: a fit moving{" "}
              {x.names.length > 1 ? "these" : "it"} across the boundary sees a step.
            </Finding>
          ))}
          {steep.map((x, k) => (
            <Finding key={`p${k}`} color={COLORS.soft}>
              <Name>{x.where}</Name> has a {x.fn} step at V = {fmt(x.v)} mV, {fmt(x.width)} mV wide: smooth, but steep enough to stiffen a
              solver and sharpen a gradient.
            </Finding>
          ))}
        </ul>
      )}
      {s.switches.some((x) => x.kind === "smooth") && (
        <p className="text-xs text-muted-foreground">
          Switches that join smoothly: {s.switches.filter((x) => x.kind === "smooth").map((x) => `${x.where} at ${fmt(x.v)} mV`).join(", ")}.
        </p>
      )}
      {name && (
        <>
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">Look at</span>
            <Select value={name} onValueChange={setPicked}>
              <SelectTrigger className="h-7 w-48 font-mono text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {variables.map((v) => (
                  <SelectItem key={v} value={v} className="font-mono text-xs">
                    {v}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            <Plot
              data={rows}
              x="v"
              series={[{ key: "value", label: name, color: categorical(0) }]}
              xLabel="V (mV)"
              yLabel={`${name}${unit ? ` (${unit})` : ""}`}
              xMarks={marks}
            />
            <Plot
              data={rows}
              x="v"
              series={[{ key: "slope", label: `d${name}/dV`, color: categorical(1) }]}
              xLabel="V (mV)"
              yLabel={`Slope d${name}/dV (${unit ? `${unit}/mV` : "1/mV"})`}
              xMarks={marks}
              zeroLine
            />
          </div>
          <p className="text-xs text-muted-foreground">
            {Object.values(m.readsState).some((readers) => readers.has(name)) ? "The states it reads held at their nominal values; t" : "T"}he slope by
            central differences on a 0.125 mV grid.
          </p>
        </>
      )}
    </div>
  );
};
