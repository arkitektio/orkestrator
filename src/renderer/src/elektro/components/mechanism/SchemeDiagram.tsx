/**
 * Kinetic schemes as state diagrams: each state a node filled by its occupancy at rest, each
 * transition a pair of arrows weighted by its rate, all at a chosen voltage. First-order gates
 * read the same way, as a closed ⇌ open pair with α = x∞/τ and β = (1 − x∞)/τ.
 */
import { forceLayout, type XY } from "@/core/graphlayout";
import { Slider } from "@/core/ui/slider";
import { useId, useMemo, useState } from "react";
import { steadyState } from "../../lib/mechanismAnalysis";
import { compile, evaluateDerived, type Mechanism, type Scope } from "../../lib/mechanismEval";
import { fmt } from "./charts";

const R = 26;
const SPACING = 150;

type Edge = { source: string; target: string; forward: string; reverse: string };

/** A chain (each state at most two neighbours, no cycle) in order, else null. */
const chainOrder = (states: string[], edges: Edge[]): string[] | null => {
  const adj = new Map(states.map((s) => [s, new Set<string>()]));
  for (const e of edges) {
    adj.get(e.source)?.add(e.target);
    adj.get(e.target)?.add(e.source);
  }
  const pairs = new Set(edges.map((e) => [e.source, e.target].sort().join("\u0000")));
  if (pairs.size !== states.length - 1 || [...adj.values()].some((n) => n.size > 2)) return null;
  const start = states.find((s) => adj.get(s)!.size <= 1);
  if (!start) return null;
  const order = [start];
  while (order.length < states.length) {
    const next = [...adj.get(order[order.length - 1])!].find((n) => !order.includes(n));
    if (!next) return null;
    order.push(next);
  }
  return order;
};

const layout = (states: string[], edges: Edge[]): Map<string, XY> => {
  const chain = chainOrder(states, edges);
  if (chain) return new Map(chain.map((s, k) => [s, { x: k * SPACING, y: 0 }]));
  return forceLayout({
    nodes: states.map((id) => ({ id, radius: R })),
    edges: edges.map((e) => ({ source: e.source, target: e.target, length: SPACING, strength: 1 })),
    gap: 40,
  });
};

const Arrow = ({ from, to, offset, rate, max, marker }: { from: XY; to: XY; offset: number; rate: number; max: number; marker: string }) => {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy) || 1;
  const [ux, uy] = [dx / len, dy / len];
  // Offset to the arrow's left, so the forward and reverse arrows sit side by side.
  const [nx, ny] = [-uy * offset, ux * offset];
  const a = { x: from.x + ux * (R + 4) + nx, y: from.y + uy * (R + 4) + ny };
  const b = { x: to.x - ux * (R + 8) + nx, y: to.y - uy * (R + 8) + ny };
  const weight = Number.isFinite(rate) && rate > 0 && max > 0 ? Math.max(0.15, 1 + Math.log10(rate / max) / 4) : 0.15;
  const label = { x: (a.x + b.x) / 2 + nx * 2.2, y: (a.y + b.y) / 2 + ny * 2.2 };
  return (
    <g>
      <line
        x1={a.x}
        y1={a.y}
        x2={b.x}
        y2={b.y}
        stroke="currentColor"
        strokeOpacity={0.25 + 0.75 * weight}
        strokeWidth={0.75 + 2.25 * weight}
        markerEnd={`url(#${marker})`}
      />
      <text x={label.x} y={label.y} textAnchor="middle" dominantBaseline="middle" className="fill-muted-foreground font-mono text-[10px]">
        {Number.isFinite(rate) ? fmt(rate) : "—"}
      </text>
    </g>
  );
};

const Diagram = ({ states, edges, rates, occupancy }: { states: string[]; edges: Edge[]; rates: [number, number][]; occupancy: Record<string, number> }) => {
  const marker = `scheme${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const pos = useMemo(() => layout(states, edges), [states, edges]);
  const xs = [...pos.values()].map((p) => p.x);
  const ys = [...pos.values()].map((p) => p.y);
  const pad = R + 28;
  const [x0, y0] = [Math.min(...xs) - pad, Math.min(...ys) - pad];
  const [w, hgt] = [Math.max(...xs) - Math.min(...xs) + 2 * pad, Math.max(...ys) - Math.min(...ys) + 2 * pad];
  const max = Math.max(...rates.flat().filter((r) => Number.isFinite(r) && r > 0), 0);
  return (
    <svg viewBox={`${x0} ${y0} ${w} ${hgt}`} className="max-h-80 w-full text-foreground" style={{ maxWidth: w * 1.4 }}>
      <defs>
        <marker id={marker} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
          <path d="M0,0 L10,5 L0,10 z" fill="currentColor" />
        </marker>
      </defs>
      {edges.map((e, k) => (
        <g key={k}>
          <Arrow from={pos.get(e.source)!} to={pos.get(e.target)!} offset={5} rate={rates[k][0]} max={max} marker={marker} />
          <Arrow from={pos.get(e.target)!} to={pos.get(e.source)!} offset={5} rate={rates[k][1]} max={max} marker={marker} />
        </g>
      ))}
      {states.map((s) => {
        const p = pos.get(s)!;
        const x = occupancy[s];
        return (
          <g key={s}>
            <circle cx={p.x} cy={p.y} r={R} className="fill-background stroke-border" strokeWidth={1} />
            <circle cx={p.x} cy={p.y} r={R} className="fill-primary" fillOpacity={Number.isFinite(x) ? Math.min(1, Math.max(0, x)) * 0.6 : 0} />
            <text x={p.x} y={p.y - 5} textAnchor="middle" dominantBaseline="middle" className="fill-foreground font-mono text-[12px]">
              {s}
            </text>
            <text x={p.x} y={p.y + 9} textAnchor="middle" dominantBaseline="middle" className="fill-muted-foreground font-mono text-[9px]">
              {Number.isFinite(x) ? `${fmt(100 * x)}%` : ""}
            </text>
          </g>
        );
      })}
    </svg>
  );
};

/** Every kinetic scheme and first-order gate of the mechanism, at a voltage the slider sets. */
export const SchemeDiagram = ({ m, scope }: { m: Mechanism; scope: Scope }) => {
  const [v, setV] = useState(scope.v ?? -65);
  const at = useMemo(() => {
    const steady = steadyState(m, { ...scope, v });
    const s = evaluateDerived(m, { ...scope, ...steady.states, v });
    return { s, steady };
  }, [m, scope, v]);

  const schemes = m.defn.kinetic_schemes;
  const gates = m.defn.states.filter((s) => at.steady.kinds[s.name] === "gate" && s.dimension === "dimensionless");
  if (!schemes.length && !gates.length) return null;

  return (
    <div className="flex flex-col gap-4">
      <div className="grid max-w-md grid-cols-[4rem_1fr_5rem] items-center gap-2">
        <span className="font-mono text-xs text-muted-foreground">V</span>
        <Slider min={-120} max={60} step={0.5} value={[v]} onValueChange={([x]) => setV(x)} />
        <span className="font-mono text-xs tabular-nums">{fmt(v)} mV</span>
      </div>
      {schemes.map((ks) => {
        const rates = ks.transitions.map((t) => [compile(t.forward).fn(at.s), compile(t.reverse).fn(at.s)] as [number, number]);
        return (
          <div key={ks.name} className="flex flex-col gap-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Scheme {ks.name}</span>
            <Diagram states={ks.states} edges={ks.transitions} rates={rates} occupancy={at.steady.states} />
          </div>
        );
      })}
      {gates.length > 0 && (
        <div className="flex flex-col gap-1">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Gates as closed ⇌ open</span>
          <div className="flex flex-wrap gap-x-8 gap-y-2">
            {gates.map((g) => {
              const inf = at.steady.inf[g.name] ?? NaN;
              const tau = at.steady.tau[g.name] ?? NaN;
              const alpha = inf / tau;
              const beta = (1 - inf) / tau;
              const closed = `1−${g.name}`;
              return (
                <div key={g.name} className="w-56">
                  <Diagram
                    states={[closed, g.name]}
                    edges={[{ source: closed, target: g.name, forward: "", reverse: "" }]}
                    rates={[[alpha, beta]]}
                    occupancy={{ [closed]: 1 - inf, [g.name]: inf }}
                  />
                </div>
              );
            })}
          </div>
        </div>
      )}
      <p className="text-xs text-muted-foreground">
        Arrows are rates (1/ms), thicker the faster; a state's fill is its occupancy at rest at this voltage. A gate's α = x∞/τ opens it, β = (1 − x∞)/τ closes it.
      </p>
    </div>
  );
};
