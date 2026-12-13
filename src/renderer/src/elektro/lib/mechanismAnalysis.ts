/**
 * What a mechanism does, computed from its definition: gate curves, steady-state currents and
 * voltage-clamp responses. Single compartment, the voltage imposed.
 */
import { compile, evaluateDerived, type Mechanism, type Scope } from "./mechanismEval";

export const voltageGrid = (lo = -120, hi = 60, n = 361): number[] =>
  Array.from({ length: n }, (_, k) => lo + ((hi - lo) * k) / (n - 1));

/** How a state relaxes: a gate (x' = (x∞ - x)/τ), a kinetic-scheme state, or neither. */
export type StateKind = "gate" | "scheme" | "other";

/** One state's right-hand side at `x`, with everything that reads it recomputed. */
const rhsAt = (m: Mechanism, scope: Scope, state: string, x: number): number => {
  const saved = scope[state];
  scope[state] = x;
  const readers = m.readsState[state];
  if (readers.size) for (const step of m.steps) if (readers.has(step.name)) scope[step.name] = step.eval(scope);
  const f = m.ode[state].fn(scope);
  scope[state] = saved;
  if (readers.size) for (const step of m.steps) if (readers.has(step.name)) scope[step.name] = step.eval(scope);
  return f;
};

/** x' = a + b·x at the scope's other values, or null where x' is not linear in x. */
const linearize = (m: Mechanism, scope: Scope, state: string): { a: number; b: number } | null => {
  const f0 = rhsAt(m, scope, state, 0);
  const f1 = rhsAt(m, scope, state, 1);
  const fh = rhsAt(m, scope, state, 0.5);
  const mid = (f0 + f1) / 2;
  if (!(Math.abs(fh - mid) <= 1e-9 * (Math.abs(f0) + Math.abs(f1)) + 1e-12)) return null;
  return { a: f0, b: f1 - f0 };
};

/** Solve A x = y in place (small dense systems). */
const solve = (A: number[][], y: number[]): number[] => {
  const n = y.length;
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]];
    [y[c], y[p]] = [y[p], y[c]];
    for (let r = c + 1; r < n; r++) {
      const f = A[r][c] / A[c][c];
      for (let k = c; k < n; k++) A[r][k] -= f * A[c][k];
      y[r] -= f * y[c];
    }
  }
  const x = new Array<number>(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let s = y[r];
    for (let k = r + 1; k < n; k++) s -= A[r][k] * x[k];
    x[r] = s / A[r][r];
  }
  return x;
};

/** A scheme's occupancies at rest: Q·x = 0, summing to what its initial values sum to (else 1). */
const schemeSteady = (m: Mechanism, scope: Scope, states: string[]): number[] => {
  const saved = states.map((s) => scope[s]);
  const initial = states.reduce((a, s) => a + compile(m.defn.states.find((x) => x.name === s)!.initial).fn(scope), 0);
  const total = Number.isFinite(initial) && initial > 0 ? initial : 1;
  const n = states.length;
  // Column j of Q: the right-hand sides with state j at 1, the rest at 0 (rates do not read the scheme).
  const Q = Array.from({ length: n }, () => new Array<number>(n).fill(0));
  for (let j = 0; j < n; j++) {
    states.forEach((s, k) => (scope[s] = k === j ? 1 : 0));
    evaluateDerived(m, scope);
    for (let i = 0; i < n; i++) Q[i][j] = m.ode[states[i]].fn(scope);
  }
  states.forEach((s, k) => (scope[s] = saved[k]));
  evaluateDerived(m, scope);
  Q[n - 1] = new Array<number>(n).fill(1);
  const y = new Array<number>(n).fill(0);
  y[n - 1] = total;
  return solve(Q, y);
};

export type Steady = {
  /** State values at rest, the scope's other inputs held. */
  states: Record<string, number>;
  /** Gates' x∞ and τ (ms); null where a state is not a gate. */
  inf: Record<string, number | null>;
  tau: Record<string, number | null>;
  kinds: Record<string, StateKind>;
};

/** The steady state at the scope's voltage. Coupled gates settle by a few fixed-point sweeps. */
export const steadyState = (m: Mechanism, base: Scope, sweeps = 6): Steady => {
  const scope = evaluateDerived(m, { ...base });
  const names = m.defn.states.map((s) => s.name);
  const inf: Record<string, number | null> = {};
  const tau: Record<string, number | null> = {};
  const kinds: Record<string, StateKind> = {};
  const schemes = new Map<string, string[]>();
  for (const s of names) {
    const k = m.scheme[s];
    if (k) schemes.set(k, [...(schemes.get(k) ?? []), s]);
  }
  for (let sweep = 0; sweep < sweeps; sweep++) {
    for (const s of names) {
      if (m.scheme[s]) continue;
      const lin = linearize(m, scope, s);
      if (lin && lin.b < 0) {
        kinds[s] = "gate";
        inf[s] = -lin.a / lin.b;
        tau[s] = -1 / lin.b;
        scope[s] = inf[s]!;
      } else {
        kinds[s] = "other";
        inf[s] = null;
        tau[s] = null;
      }
    }
    for (const states of schemes.values()) {
      const x = schemeSteady(m, scope, states);
      states.forEach((s, k) => {
        kinds[s] = "scheme";
        inf[s] = x[k];
        tau[s] = null;
        scope[s] = x[k];
      });
    }
    evaluateDerived(m, scope);
  }
  return { states: Object.fromEntries(names.map((s) => [s, scope[s]])), inf, tau, kinds };
};

/** Each current output's name: its ion, or "nonspecific". */
export const currentLabel = (ion: string | null) => (ion ? `i${ion}` : "i");

export type SteadyPoint = {
  v: number;
  inf: Record<string, number | null>;
  tau: Record<string, number | null>;
  /** Current densities (mA/cm²) at the steady state. */
  currents: Record<string, number>;
  /** Chord conductance I/(V - E) (S/cm²), where the current's ion reversal is read; null near E. */
  conductances: Record<string, number | null>;
};

/** Gate curves and steady-state currents over a voltage sweep. */
export const steadySweep = (m: Mechanism, scope: Scope, vs: number[]): { points: SteadyPoint[]; kinds: Record<string, StateKind> } => {
  let kinds: Record<string, StateKind> = {};
  const points = vs.map((v) => {
    const st = steadyState(m, { ...scope, v });
    kinds = st.kinds;
    const at = evaluateDerived(m, { ...scope, ...st.states, v });
    const currents: Record<string, number> = {};
    const conductances: Record<string, number | null> = {};
    for (const c of m.currents) {
      const label = currentLabel(c.ion);
      const i = c.fn(at);
      currents[label] = i;
      const e = c.ion ? scope[`e${c.ion}`] : undefined;
      const reads = c.ion && m.defn.ions.some((x) => x.species === c.ion && x.reads.includes("erev"));
      conductances[label] = reads && e !== undefined && Math.abs(v - e) > 0.5 ? i / (v - e) : null;
    }
    return { v, inf: st.inf, tau: st.tau, currents, conductances };
  });
  return { points, kinds };
};

export type ClampProtocol = {
  hold: number;
  steps: number[];
  /** ms at the holding potential before the step, during it, and after. */
  pre: number;
  step: number;
  post: number;
  dt: number;
};

export type ClampTrace = {
  step: number;
  /** Sample times (ms) and the summed current (mA/cm²); every `stride`-th step. */
  t: number[];
  i: number[];
  /** Peak (largest magnitude, signed) and end-of-step current during the step. */
  peak: number;
  end: number;
};

/** Total membrane current: every current output summed. */
const totalCurrent = (m: Mechanism, scope: Scope) => m.currents.reduce((acc, c) => acc + c.fn(scope), 0);

/**
 * A voltage-clamp family from rest at `hold`. Gates take exponential-Euler steps (as the Jaxley
 * emitter does); other states and kinetic schemes take RK4 steps with the gates held.
 */
export const voltageClamp = (m: Mechanism, base: Scope, p: ClampProtocol, samples = 400): ClampTrace[] => {
  const names = m.defn.states.map((s) => s.name);
  const total = p.pre + p.step + p.post;
  const n = Math.max(1, Math.round(total / p.dt));
  const stride = Math.max(1, Math.floor(n / samples));
  const rest = steadyState(m, { ...base, v: p.hold });

  return p.steps.map((vStep) => {
    const scope = evaluateDerived(m, { ...base, ...rest.states, v: p.hold });
    const t: number[] = [];
    const i: number[] = [];
    let peak = 0;
    let end = 0;
    const others = names.filter((s) => rest.kinds[s] !== "gate");
    for (let n0 = 0; n0 <= n; n0++) {
      const time = n0 * p.dt;
      const inStep = time >= p.pre && time < p.pre + p.step;
      scope.v = inStep ? vStep : p.hold;
      evaluateDerived(m, scope);
      const cur = totalCurrent(m, scope);
      if (inStep) {
        if (Math.abs(cur) > Math.abs(peak)) peak = cur;
        end = cur;
      }
      if (n0 % stride === 0) {
        t.push(time);
        i.push(cur);
      }
      if (n0 === n) break;
      // Gates: exponential Euler with x∞, τ at the current values.
      const next: Record<string, number> = {};
      for (const s of names) {
        if (rest.kinds[s] !== "gate") continue;
        const lin = linearize(m, scope, s);
        if (!lin || lin.b >= 0) continue;
        const inf = -lin.a / lin.b;
        next[s] = inf + (scope[s] - inf) * Math.exp(lin.b * p.dt);
      }
      // The rest: one RK4 step.
      if (others.length) {
        const x0 = others.map((s) => scope[s]);
        const f = (x: number[], out: number[]) => {
          others.forEach((s, j) => (scope[s] = x[j]));
          evaluateDerived(m, scope);
          others.forEach((s, j) => (out[j] = m.ode[s].fn(scope)));
        };
        const [k1, k2, k3, k4] = [0, 1, 2, 3].map(() => new Array<number>(others.length).fill(0));
        f(x0, k1);
        f(x0.map((x, j) => x + (p.dt / 2) * k1[j]), k2);
        f(x0.map((x, j) => x + (p.dt / 2) * k2[j]), k3);
        f(x0.map((x, j) => x + p.dt * k3[j]), k4);
        others.forEach((s, j) => (next[s] = x0[j] + (p.dt / 6) * (k1[j] + 2 * k2[j] + 2 * k3[j] + k4[j])));
      }
      Object.assign(scope, next);
    }
    return { step: vStep, t, i, peak, end };
  });
};
