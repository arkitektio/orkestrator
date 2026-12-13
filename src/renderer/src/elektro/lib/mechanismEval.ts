/**
 * Evaluates an elektro-mechanisms definition in the browser.
 *
 * The grammar is elektro-mechanisms' (`expr.py`): Python syntax over `+ - * / **`, one comparison
 * per condition and a fixed set of smooth functions. Results match the package's numpy backend;
 * `mechanismEval.fixtures.json` (testing/elektro_mechanism_fixtures.py) pins that.
 */

export type Dimension =
  | "dimensionless"
  | "voltage"
  | "time"
  | "rate"
  | "conductance_density"
  | "current_density"
  | "concentration"
  | "concentration_rate"
  | "temperature"
  | "length"
  | "charge_per_mole"
  | "energy_per_mole_kelvin";

/** Each dimension's fixed unit (NEURON's): expressions are unit-free in these. */
export const UNITS: Record<Dimension, string> = {
  dimensionless: "1",
  voltage: "mV",
  time: "ms",
  rate: "1/ms",
  conductance_density: "S/cm²",
  current_density: "mA/cm²",
  concentration: "mM",
  concentration_rate: "mM/ms",
  temperature: "°C",
  length: "µm",
  charge_per_mole: "C/mol",
  energy_per_mole_kelvin: "J/(mol·K)",
};

/** The stored definition (`model_dump(mode="json")`: snake_case). */
export type MechanismDefinition = {
  name: string;
  description?: string | null;
  parameters: { name: string; dimension: Dimension; default: number; description?: string | null }[];
  constants: { name: string; dimension: Dimension; value: number }[];
  ions: {
    species: string;
    valence: number;
    reads: ("erev" | "ci" | "co" | "i")[];
    writes_current: boolean;
    concentration_state?: string | null;
  }[];
  states: { name: string; dimension: Dimension; initial: string; description?: string | null }[];
  time_derivatives: { variable: string; value: string }[];
  kinetic_schemes: {
    name: string;
    states: string[];
    transitions: { source: string; target: string; forward: string; reverse: string }[];
  }[];
  derived: { name: string; dimension: Dimension; value: string }[];
  conditional: { name: string; dimension: Dimension; cases: { condition?: string | null; value: string }[] }[];
  currents: { ion?: string | null; value: string }[];
  exposures: string[];
};

export type Scope = Record<string, number>;
export type Fn = (s: Scope) => number;

// ---------------------------------------------------------------- functions

const exprel = (x: number) => (Math.abs(x) < 1e-6 ? 1 - x / 2 : x / Math.expm1(x));
const softplus = (x: number) => Math.max(x, 0) + Math.log1p(Math.exp(-Math.abs(x)));
const sigmoid = (x: number) => 0.5 * (1 + Math.tanh(0.5 * x));

const FUNCTIONS: Record<string, (...a: number[]) => number> = {
  exp: Math.exp,
  log: Math.log,
  sqrt: Math.sqrt,
  sin: Math.sin,
  cos: Math.cos,
  tanh: Math.tanh,
  pow: Math.pow,
  softplus,
  sigmoid,
  exprel,
};

// ---------------------------------------------------------------- parser

type Token = { kind: "num" | "name" | "op"; text: string };

const TOKEN = /\s*(?:(\d+\.?\d*(?:[eE][+-]?\d+)?|\.\d+(?:[eE][+-]?\d+)?)|([A-Za-z_][A-Za-z0-9_]*)|(\*\*|<=|>=|[-+*/(),<>]))/y;

const tokenize = (text: string): Token[] => {
  const out: Token[] = [];
  TOKEN.lastIndex = 0;
  let pos = 0;
  while (pos < text.length) {
    if (/^\s*$/.test(text.slice(pos))) break;
    TOKEN.lastIndex = pos;
    const m = TOKEN.exec(text);
    if (!m) throw new Error(`cannot read ${JSON.stringify(text.slice(pos))} in ${JSON.stringify(text)}`);
    if (m[1] !== undefined) out.push({ kind: "num", text: m[1] });
    else if (m[2] !== undefined) out.push({ kind: "name", text: m[2] });
    else out.push({ kind: "op", text: m[3] });
    pos = TOKEN.lastIndex;
  }
  return out;
};

/** An expression as written: what both evaluation and rendering start from. */
export type Expr =
  | { k: "num"; value: number; text: string }
  | { k: "name"; name: string }
  | { k: "call"; fn: string; args: Expr[] }
  | { k: "neg"; x: Expr }
  | { k: "bin"; op: "+" | "-" | "*" | "/" | "**"; l: Expr; r: Expr };

export type CompareOp = "<" | "<=" | ">" | ">=";
/** A condition: one comparison. */
export type Condition = { op: CompareOp; l: Expr; r: Expr };

/** A compiled expression and the names it reads. */
export type Compiled = { fn: Fn; names: Set<string> };

const COMPARE: Record<CompareOp, (a: number, b: number) => boolean> = {
  "<": (a, b) => a < b,
  "<=": (a, b) => a <= b,
  ">": (a, b) => a > b,
  ">=": (a, b) => a >= b,
};

/** Python precedence: comparison < `+ -` < `* /` < unary `+ -` < `**` (right-assoc, unary on its right). */
const parse = (text: string): { expr: Expr; compare?: CompareOp; right?: Expr } => {
  const toks = tokenize(text);
  let i = 0;
  const peek = () => toks[i];
  const isOp = (t: string) => peek()?.kind === "op" && peek().text === t;
  const expect = (t: string) => {
    if (!isOp(t)) throw new Error(`expected ${t} in ${JSON.stringify(text)}`);
    i++;
  };

  const atom = (): Expr => {
    const t = toks[i++];
    if (!t) throw new Error(`unexpected end of ${JSON.stringify(text)}`);
    if (t.kind === "num") return { k: "num", value: Number(t.text), text: t.text };
    if (t.kind === "name") {
      if (isOp("(")) {
        if (!FUNCTIONS[t.text]) throw new Error(`unknown function ${t.text} in ${JSON.stringify(text)}`);
        i++;
        const args: Expr[] = [];
        while (!isOp(")")) {
          args.push(arith());
          if (!isOp(")")) expect(",");
        }
        i++;
        return { k: "call", fn: t.text, args };
      }
      return { k: "name", name: t.text };
    }
    if (t.text === "(") {
      const inner = arith();
      expect(")");
      return inner;
    }
    throw new Error(`unexpected ${t.text} in ${JSON.stringify(text)}`);
  };
  const power = (): Expr => {
    const base = atom();
    if (!isOp("**")) return base;
    i++;
    return { k: "bin", op: "**", l: base, r: unary() };
  };
  const unary = (): Expr => {
    if (isOp("-")) {
      i++;
      return { k: "neg", x: unary() };
    }
    if (isOp("+")) {
      i++;
      return unary();
    }
    return power();
  };
  const term = (): Expr => {
    let left = unary();
    while (isOp("*") || isOp("/")) {
      const op = toks[i++].text as "*" | "/";
      left = { k: "bin", op, l: left, r: unary() };
    }
    return left;
  };
  const arith = (): Expr => {
    let left = term();
    while (isOp("+") || isOp("-")) {
      const op = toks[i++].text as "+" | "-";
      left = { k: "bin", op, l: left, r: term() };
    }
    return left;
  };

  const expr = arith();
  const t = peek();
  if (t?.kind === "op" && t.text in COMPARE) {
    i++;
    const right = arith();
    if (i !== toks.length) throw new Error(`trailing input in ${JSON.stringify(text)}`);
    return { expr, compare: t.text as CompareOp, right };
  }
  if (i !== toks.length) throw new Error(`trailing input in ${JSON.stringify(text)}`);
  return { expr };
};

/** Parse an expression (no comparison). */
export const parseExpr = (text: string): Expr => {
  const p = parse(text);
  if (p.compare) throw new Error(`a comparison outside a condition: ${JSON.stringify(text)}`);
  return p.expr;
};

/** Parse a condition (`a < b`). */
export const parseCondition = (text: string): Condition => {
  const p = parse(text);
  if (!p.compare || !p.right) throw new Error(`a condition must be a comparison: ${JSON.stringify(text)}`);
  return { op: p.compare, l: p.expr, r: p.right };
};

/** The names an expression reads. */
export const namesOf = (e: Expr, into = new Set<string>()): Set<string> => {
  if (e.k === "name") into.add(e.name);
  else if (e.k === "call") e.args.forEach((a) => namesOf(a, into));
  else if (e.k === "neg") namesOf(e.x, into);
  else if (e.k === "bin") {
    namesOf(e.l, into);
    namesOf(e.r, into);
  }
  return into;
};

/** An expression as a closure over a scope. */
export const toFn = (e: Expr): Fn => {
  switch (e.k) {
    case "num": {
      const value = e.value;
      return () => value;
    }
    case "name": {
      const name = e.name;
      return (s) => s[name];
    }
    case "neg": {
      const x = toFn(e.x);
      return (s) => -x(s);
    }
    case "call": {
      const f = FUNCTIONS[e.fn];
      const args = e.args.map(toFn);
      if (args.length === 1) {
        const [a] = args;
        return (s) => f(a(s));
      }
      const [a, b] = args;
      return (s) => f(a(s), b(s));
    }
    case "bin": {
      const l = toFn(e.l);
      const r = toFn(e.r);
      switch (e.op) {
        case "+":
          return (s) => l(s) + r(s);
        case "-":
          return (s) => l(s) - r(s);
        case "*":
          return (s) => l(s) * r(s);
        case "/":
          return (s) => l(s) / r(s);
        case "**":
          return (s) => Math.pow(l(s), r(s));
      }
    }
  }
};

const CACHE = new Map<string, Compiled>();

/** Compile an expression once per text. */
export const compile = (text: string): Compiled => {
  let c = CACHE.get(text);
  if (!c) {
    const e = parseExpr(text);
    c = { fn: toFn(e), names: namesOf(e) };
    CACHE.set(text, c);
  }
  return c;
};

/** Compile a condition (`a < b`) to a predicate. */
export const compileCondition = (text: string): { test: (s: Scope) => boolean; names: Set<string> } => {
  const c = parseCondition(text);
  const cmp = COMPARE[c.op];
  const l = toFn(c.l);
  const r = toFn(c.r);
  return { test: (s) => cmp(l(s), r(s)), names: namesOf(c.r, namesOf(c.l)) };
};

// ---------------------------------------------------------------- the mechanism

// elektro_mechanisms.validate's physiological point.
const CI: Record<string, number> = { ca: 5e-5, na: 10.0, k: 54.4, cl: 10.0 };
const CO: Record<string, number> = { ca: 2.0, na: 140.0, k: 2.5, cl: 110.0 };
const EREV: Record<string, number> = { ca: 132.0, na: 50.0, k: -77.0, cl: -65.0 };

/** An input the mechanism reads from outside: temperature and ion values. */
export type Input = { name: string; dimension: Dimension; what: "temperature" | "erev" | "ci" | "co" | "i"; species?: string };

/** The names a definition reads from its compartment. */
export const inputsOf = (defn: MechanismDefinition): Input[] => {
  const out: Input[] = [{ name: "celsius", dimension: "temperature", what: "temperature" }];
  for (const ion of defn.ions) {
    const s = ion.species;
    for (const r of ion.reads) {
      if (r === "erev") out.push({ name: `e${s}`, dimension: "voltage", what: r, species: s });
      if (r === "ci") out.push({ name: `${s}i`, dimension: "concentration", what: r, species: s });
      if (r === "co") out.push({ name: `${s}o`, dimension: "concentration", what: r, species: s });
      if (r === "i") out.push({ name: `i${s}`, dimension: "current_density", what: r, species: s });
    }
  }
  return out;
};

/** `nominal_scope`: defaults, -65 mV, 37 °C, typical ion values, states mid-range. */
export const nominalScope = (defn: MechanismDefinition): Scope => {
  const scope: Scope = { v: -65, celsius: 37 };
  for (const p of defn.parameters) scope[p.name] = p.default;
  for (const c of defn.constants) scope[c.name] = c.value;
  for (const ion of defn.ions) {
    const s = ion.species.toLowerCase();
    scope[`e${ion.species}`] = EREV[s] ?? 0;
    scope[`${ion.species}i`] = CI[s] ?? 1;
    scope[`${ion.species}o`] = CO[s] ?? 1;
    scope[`i${ion.species}`] = 0;
  }
  for (const st of defn.states) {
    if (st.dimension === "concentration") {
      const owner = defn.ions.find((i) => i.concentration_state === st.name);
      scope[st.name] = owner ? (CI[owner.species.toLowerCase()] ?? 1) : 1;
    } else scope[st.name] = 0.5;
  }
  return scope;
};

/** `ode()`: state → right-hand side text, kinetic schemes lowered to fluxes. */
export const odeOf = (defn: MechanismDefinition): Record<string, string> => {
  const rhs: Record<string, string> = {};
  for (const t of defn.time_derivatives) rhs[t.variable] = t.value;
  for (const ks of defn.kinetic_schemes) {
    const terms: Record<string, string[]> = Object.fromEntries(ks.states.map((s) => [s, []]));
    for (const tr of ks.transitions) {
      const flux = `((${tr.forward}) * ${tr.source} - (${tr.reverse}) * ${tr.target})`;
      terms[tr.source].push(`- ${flux}`);
      terms[tr.target].push(`+ ${flux}`);
    }
    for (const [s, ts] of Object.entries(terms)) rhs[s] = `0 ${ts.join(" ")}`;
  }
  return rhs;
};

type Step = { name: string; eval: Fn };

/** A definition compiled for repeated evaluation. */
export type Mechanism = {
  defn: MechanismDefinition;
  /** Derived and conditional values, in evaluation order. */
  steps: Step[];
  ode: Record<string, Compiled>;
  currents: { ion: string | null; fn: Fn }[];
  /** Kinetic scheme a state belongs to, if any. */
  scheme: Record<string, string>;
  /** Derived names whose value reads (through derived variables) the given state. */
  readsState: Record<string, Set<string>>;
};

export const compileMechanism = (defn: MechanismDefinition): Mechanism => {
  const deps = new Map<string, Set<string>>();
  const evals = new Map<string, Fn>();
  for (const d of defn.derived) {
    const c = compile(d.value);
    deps.set(d.name, c.names);
    evals.set(d.name, c.fn);
  }
  for (const c of defn.conditional) {
    const names = new Set<string>();
    const conds = c.cases.slice(0, -1).map((k) => {
      const p = compileCondition(k.condition ?? "");
      p.names.forEach((n) => names.add(n));
      return p.test;
    });
    const values = c.cases.map((k) => {
      const v = compile(k.value);
      v.names.forEach((n) => names.add(n));
      return v.fn;
    });
    deps.set(c.name, names);
    // np.select: the first true condition wins, else the last value.
    evals.set(c.name, (s) => {
      for (let k = 0; k < conds.length; k++) if (conds[k](s)) return values[k](s);
      return values[values.length - 1](s);
    });
  }

  // derived_order: depth-first over sorted dependencies.
  const order: string[] = [];
  const mark = new Map<string, number>();
  const visit = (n: string, path: string[]) => {
    if (mark.get(n) === 2) return;
    if (mark.get(n) === 1) throw new Error(`derived variables form a cycle: ${[...path, n].join(" -> ")}`);
    mark.set(n, 1);
    for (const m of [...(deps.get(n) ?? [])].sort()) if (deps.has(m)) visit(m, [...path, n]);
    mark.set(n, 2);
    order.push(n);
  };
  for (const n of deps.keys()) visit(n, []);

  const closure = (names: Iterable<string>): Set<string> => {
    const seen = new Set<string>();
    const todo = [...names];
    while (todo.length) {
      const n = todo.pop()!;
      if (seen.has(n)) continue;
      seen.add(n);
      todo.push(...(deps.get(n) ?? []));
    }
    return seen;
  };
  const readsState: Record<string, Set<string>> = {};
  for (const st of defn.states) {
    readsState[st.name] = new Set(order.filter((n) => closure([n]).has(st.name)));
  }

  const ode = Object.fromEntries(Object.entries(odeOf(defn)).map(([s, t]) => [s, compile(t)]));
  const scheme: Record<string, string> = {};
  for (const ks of defn.kinetic_schemes) for (const s of ks.states) scheme[s] = ks.name;

  return {
    defn,
    steps: order.map((name) => ({ name, eval: evals.get(name)! })),
    ode,
    currents: defn.currents.map((c) => ({ ion: c.ion ?? null, fn: compile(c.value).fn })),
    scheme,
    readsState,
  };
};

/** Fill in every derived value, in place. */
export const evaluateDerived = (m: Mechanism, scope: Scope): Scope => {
  for (const step of m.steps) scope[step.name] = step.eval(scope);
  return scope;
};
