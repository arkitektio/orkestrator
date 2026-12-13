/**
 * Where a mechanism is not smooth in V: the voltages a gradient (a fit through Jaxley, a
 * Newton step in NEURON) trips over. Three kinds, all read off the definition and checked
 * numerically at the scope's other values:
 *
 * - a division whose denominator reaches 0: a removable 0/0 (the classic `x/(exp(x)-1)`, NaN
 *   exactly there and noisy nearby; `exprel` fixes it) or a pole;
 * - a conditional changing case: a jump (discontinuous) or a kink (continuous, slope jumps);
 * - a conditional choosing by something other than V (a parameter, a concentration): not
 *   differentiable in that name across its boundary;
 * - a soft step: `sigmoid` / `softplus` over V, smooth but as steep as its width says (the
 *   converter writes a .mod's `if` and `max` as these).
 */
import {
  compileCondition,
  evaluateDerived,
  type Expr,
  type Mechanism,
  namesOf,
  parseExpr,
  type Scope,
  toFn,
} from "./mechanismEval";

export type Singularity = {
  kind: "removable" | "pole";
  /** The variable whose definition divides by zero there (`i` for a current, `x'` for a state). */
  where: string;
  v: number;
  /** The limit from both sides, for a removable one. */
  limit?: number;
};

export type Switch = {
  /** The conditional. */
  where: string;
  v: number;
  /** Case index before and after (in increasing V). */
  from: number;
  to: number;
  /** f(V⁺) − f(V⁻), and the one-sided slopes. */
  jump: number;
  slopes: [number, number];
  kind: "jump" | "kink" | "smooth";
};

export type OffVoltage = { where: string; names: string[] };

/** A `sigmoid` / `softplus` whose argument crosses 0 in V: where, and over how many mV. */
export type SoftStep = { where: string; fn: "sigmoid" | "softplus"; v: number; width: number };

export type Smoothness = {
  singularities: Singularity[];
  switches: Switch[];
  offVoltage: OffVoltage[];
  softSteps: SoftStep[];
};

type Checked = { where: string; expr: Expr; active?: (s: Scope) => boolean };

/** Picks a conditional's case: the first true condition, else the last. */
const chooser = (cases: { condition?: string | null }[]) => {
  const conds = cases.slice(0, -1).map((k) => compileCondition(k.condition ?? ""));
  return {
    names: new Set(conds.flatMap((x) => [...x.names])),
    choose: (s: Scope) => {
      for (let k = 0; k < conds.length; k++) if (conds[k].test(s)) return k;
      return cases.length - 1;
    },
  };
};

/** Every expression the mechanism evaluates, labelled by what it defines. A conditional's case counts only where it is chosen. */
const expressionsOf = (m: Mechanism): Checked[] => {
  const d = m.defn;
  return [
    ...d.derived.map((x) => ({ where: x.name, expr: parseExpr(x.value) })),
    ...d.conditional.flatMap((c) => {
      const { choose } = chooser(c.cases);
      return c.cases.map((k, j) => ({ where: c.name, expr: parseExpr(k.value), active: (s: Scope) => choose(s) === j }));
    }),
    ...d.time_derivatives.map((t) => ({ where: `${t.variable}′`, expr: parseExpr(t.value) })),
    ...d.currents.map((c) => ({ where: c.ion ? `i${c.ion}` : "i", expr: parseExpr(c.value) })),
    ...d.kinetic_schemes.flatMap((ks) =>
      ks.transitions.flatMap((t) => [
        { where: `${t.source}→${t.target}`, expr: parseExpr(t.forward) },
        { where: `${t.target}→${t.source}`, expr: parseExpr(t.reverse) },
      ]),
    ),
  ];
};

/** Every denominator in an expression. */
const denominators = (e: Expr, out: Expr[] = []): Expr[] => {
  if (e.k === "bin") {
    if (e.op === "/") out.push(e.r);
    denominators(e.l, out);
    denominators(e.r, out);
  } else if (e.k === "neg") denominators(e.x, out);
  else if (e.k === "call") e.args.forEach((a) => denominators(a, out));
  return out;
};

/** Values at V with everything derived filled in. */
const at = (m: Mechanism, scope: Scope, v: number): Scope => evaluateDerived(m, { ...scope, v });

/** Bisect a sign change of `f` in [a, b]. */
const bisect = (f: (v: number) => number, a: number, b: number, iterations = 60): number => {
  let fa = f(a);
  for (let k = 0; k < iterations; k++) {
    const mid = (a + b) / 2;
    const fm = f(mid);
    if (fm === 0) return mid;
    if (Math.sign(fm) === Math.sign(fa)) {
      a = mid;
      fa = fm;
    } else b = mid;
  }
  return (a + b) / 2;
};

/** Every `sigmoid` / `softplus` argument in an expression. */
const softArgs = (e: Expr, out: { fn: "sigmoid" | "softplus"; arg: Expr }[] = []) => {
  if (e.k === "call") {
    if ((e.fn === "sigmoid" || e.fn === "softplus") && e.args[0]) out.push({ fn: e.fn, arg: e.args[0] });
    e.args.forEach((a) => softArgs(a, out));
  } else if (e.k === "neg") softArgs(e.x, out);
  else if (e.k === "bin") {
    softArgs(e.l, out);
    softArgs(e.r, out);
  }
  return out;
};

const dedupe = <T extends { where: string; v: number }>(xs: T[]) =>
  xs.filter((x, k) => xs.findIndex((y) => y.where === x.where && Math.abs(y.v - x.v) < 1e-3) === k);

/** Scan V in [lo, hi] for singularities and case switches. */
export const smoothnessOf = (m: Mechanism, scope: Scope, lo = -120, hi = 60, n = 1801): Smoothness => {
  const vs = Array.from({ length: n }, (_, k) => lo + ((hi - lo) * k) / (n - 1));
  const scopes = vs.map((v) => at(m, scope, v));

  // Divisions by zero.
  const singularities: Singularity[] = [];
  for (const { where, expr, active } of expressionsOf(m)) {
    const whole = toFn(expr);
    for (const den of denominators(expr)) {
      if (!namesOf(den).size) continue;
      const fd = toFn(den);
      const value = (v: number) => fd(at(m, scope, v));
      for (let k = 0; k < n; k++) {
        const d0 = fd(scopes[k]);
        let root: number | null = null;
        if (d0 === 0) root = vs[k];
        else if (k + 1 < n) {
          const d1 = fd(scopes[k + 1]);
          if (Number.isFinite(d0) && Number.isFinite(d1) && Math.sign(d0) !== Math.sign(d1) && d1 !== 0) {
            root = bisect(value, vs[k], vs[k + 1]);
          }
        }
        if (root === null || (active && !active(at(m, scope, root)))) continue;
        // Far enough out that cancellation does not swamp the limit.
        const h = 1e-4;
        const left = whole(at(m, scope, root - h));
        const right = whole(at(m, scope, root + h));
        const span = Math.max(Math.abs(left), Math.abs(right), 1e-12);
        const removable = Number.isFinite(left) && Number.isFinite(right) && Math.abs(left - right) <= 1e-2 * span;
        singularities.push(
          removable ? { kind: "removable", where, v: root, limit: (left + right) / 2 } : { kind: "pole", where, v: root },
        );
      }
    }
  }

  // Conditionals: where the chosen case changes along V.
  const switches: Switch[] = [];
  const offVoltage: OffVoltage[] = [];
  const voltageNames = (names: Set<string>) => {
    // A name depends on V if it is V or a derived value whose definition (transitively) reads it.
    const deps = (name: string, seen = new Set<string>()): boolean => {
      if (name === "v") return true;
      if (seen.has(name)) return false;
      seen.add(name);
      const d = m.defn.derived.find((x) => x.name === name);
      if (d) return [...namesOf(parseExpr(d.value))].some((x) => deps(x, seen));
      const c = m.defn.conditional.find((x) => x.name === name);
      if (c) return c.cases.some((k) => k.condition && [...compileCondition(k.condition).names].some((x) => deps(x, seen)));
      return false;
    };
    return [...names].some((x) => deps(x));
  };

  for (const c of m.defn.conditional) {
    const { choose, names: condNames } = chooser(c.cases);
    const values = c.cases.map((k) => toFn(parseExpr(k.value)));
    if (!voltageNames(condNames)) {
      const named = [...condNames].filter((x) => x !== "v").sort();
      if (named.length) offVoltage.push({ where: c.name, names: named });
      continue;
    }
    for (let k = 0; k + 1 < n; k++) {
      const a = choose(scopes[k]);
      const b = choose(scopes[k + 1]);
      if (a === b) continue;
      // Bisect on the case index.
      let lo2 = vs[k];
      let hi2 = vs[k + 1];
      for (let it = 0; it < 60; it++) {
        const mid = (lo2 + hi2) / 2;
        if (choose(at(m, scope, mid)) === a) lo2 = mid;
        else hi2 = mid;
      }
      const v = (lo2 + hi2) / 2;
      const h = 1e-3;
      const f = (vv: number) => {
        const s = at(m, scope, vv);
        return values[choose(s)](s);
      };
      const fl = f(lo2);
      const fr = f(hi2);
      const slopeL = (fl - f(lo2 - h)) / h;
      const slopeR = (f(hi2 + h) - fr) / h;
      const jump = fr - fl;
      const scale = Math.max(Math.abs(fl), Math.abs(fr), 1e-12);
      const slopeScale = Math.max(Math.abs(slopeL), Math.abs(slopeR), 1e-12);
      const kind: Switch["kind"] =
        Math.abs(jump) > 1e-6 * scale ? "jump" : Math.abs(slopeR - slopeL) > 1e-3 * slopeScale ? "kink" : "smooth";
      switches.push({ where: c.name, v, from: a, to: b, jump, slopes: [slopeL, slopeR], kind });
    }
  }

  // Soft steps: where a sigmoid / softplus argument crosses 0, and 1/|d arg/dV| there.
  const softSteps: SoftStep[] = [];
  for (const { where, expr, active } of expressionsOf(m)) {
    for (const { fn, arg } of softArgs(expr)) {
      const fa = toFn(arg);
      const value = (v: number) => fa(at(m, scope, v));
      for (let k = 0; k + 1 < n; k++) {
        const a0 = fa(scopes[k]);
        const a1 = fa(scopes[k + 1]);
        if (!Number.isFinite(a0) || !Number.isFinite(a1) || Math.sign(a0) === Math.sign(a1) || a1 === 0) continue;
        const v = bisect(value, vs[k], vs[k + 1]);
        if (active && !active(at(m, scope, v))) continue;
        const h = 1e-3;
        const slope = (value(v + h) - value(v - h)) / (2 * h);
        if (slope !== 0 && Number.isFinite(slope)) softSteps.push({ where, fn, v, width: 1 / Math.abs(slope) });
      }
    }
  }

  return { singularities: dedupe(singularities), switches, offVoltage, softSteps: dedupe(softSteps) };
};

/** A value and its slope in V over a grid, central differences (one-sided at the ends). */
export const slopeSeries = (values: (number | null)[], vs: number[]): (number | null)[] =>
  values.map((_, k) => {
    const a = Math.max(0, k - 1);
    const b = Math.min(values.length - 1, k + 1);
    const fa = values[a];
    const fb = values[b];
    if (fa === null || fb === null || !Number.isFinite(fa) || !Number.isFinite(fb) || a === b) return null;
    return (fb - fa) / (vs[b] - vs[a]);
  });

/** What a variable reads at each V (derived values; states held at the scope's values). */
export const derivedSeries = (m: Mechanism, scope: Scope, name: string, vs: number[]): (number | null)[] =>
  vs.map((v) => {
    const x = at(m, scope, v)[name];
    return Number.isFinite(x) ? x : null;
  });
