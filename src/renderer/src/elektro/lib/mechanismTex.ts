/**
 * Mechanism expressions as TeX, the way a paper would write them: stacked fractions, `e^{…}`,
 * juxtaposed products, and the names neuroscience writes by convention (`minf` → m_∞,
 * `mtau` → τ_m, `gnabar` → ḡ_Na, `ena` → E_Na, `cai` → [Ca]_i, `q10` → q_10).
 */
import type { CompareOp, Condition, Expr } from "./mechanismEval";

/** What the names mean: the ion species a mechanism touches (for `ena`, `cai`, `ica`). */
export type TexContext = { ions?: readonly string[] };

const GREEK = new Set([
  "alpha",
  "beta",
  "gamma",
  "delta",
  "epsilon",
  "zeta",
  "eta",
  "theta",
  "kappa",
  "lambda",
  "mu",
  "nu",
  "xi",
  "rho",
  "sigma",
  "tau",
  "phi",
  "chi",
  "psi",
  "omega",
  "Gamma",
  "Delta",
  "Theta",
  "Lambda",
  "Phi",
  "Psi",
  "Omega",
]);

/** An ion species as chemists write it: na → Na, ca → Ca, k → K. */
const species = (s: string) => `\\mathrm{${s.charAt(0).toUpperCase()}${s.slice(1)}}`;

/** A word as a symbol: Greek by name, one letter italic, longer upright-italic as a unit. */
const symbol = (word: string): string => {
  if (GREEK.has(word)) return `\\${word}`;
  if (word.length === 1) return word;
  return `\\mathit{${word}}`;
};

/** A subscript: Greek, ∞, a number, or upright text. */
const subscript = (word: string): string => {
  if (word === "inf") return "\\infty";
  if (GREEK.has(word)) return `\\${word}`;
  if (/^\d+$/.test(word) || word.length === 1) return word;
  return `\\mathrm{${word}}`;
};

const sub = (base: string, s: string) => `{${base}}_{${s}}`;

/** A name as TeX. */
export const texName = (name: string, ctx: TexContext = {}): string => {
  const ions = ctx.ions ?? [];
  for (const ion of ions) {
    if (name === `e${ion}`) return sub("E", species(ion));
    if (name === `${ion}i`) return sub(`[${species(ion)}]`, "i");
    if (name === `${ion}o`) return sub(`[${species(ion)}]`, "o");
    if (name === `i${ion}`) return sub("i", species(ion));
    if (name === `${ion}inf`) return sub(`[${species(ion)}]`, "\\infty");
  }
  // Written with an underscore: the part after it is the subscript.
  const under = name.indexOf("_");
  if (under > 0 && under < name.length - 1) {
    return sub(symbol(name.slice(0, under)), name.slice(under + 1).split("_").map(subscript).join(","));
  }
  // gnabar, gkbar, gbar: a maximal conductance.
  const bar = /^g([a-z]*)bar$/.exec(name);
  if (bar) {
    if (!bar[1]) return "\\bar{g}";
    return sub("\\bar{g}", ions.includes(bar[1]) ? species(bar[1]) : `\\mathrm{${bar[1]}}`);
  }
  // minf, mtau, taum, q10, C1.
  const inf = /^([a-zA-Z])inf$/.exec(name);
  if (inf) return sub(inf[1], "\\infty");
  const tau = /^([a-zA-Z])tau$/.exec(name) ?? /^tau([a-zA-Z])$/.exec(name);
  if (tau) return sub("\\tau", tau[1]);
  const digits = /^([a-zA-Z])(\d+)$/.exec(name);
  if (digits) return sub(digits[1], digits[2]);
  return symbol(name);
};

/** A number as written, `1e-3` as 10^{-3}, `40.0` as 40. */
const texNumber = (text: string, value: number): string => {
  const m = /^(\d+\.?\d*|\.\d+)[eE]([+-]?\d+)$/.exec(text);
  if (m) {
    const mantissa = Number(m[1]);
    const power = `10^{${Number(m[2])}}`;
    return mantissa === 1 ? power : `${mantissa} \\times ${power}`;
  }
  return String(value);
};

/** How tightly an expression binds: below the context's, it takes parentheses. */
const prec = (e: Expr): number => {
  // −a·b and −a/b are drawn with the sign out front: they bind like a negation.
  if (e.k === "bin" && (e.op === "/" || e.op === "*") && negated(e)) return 4;
  if (e.k === "bin") return { "+": 3, "-": 3, "*": 5, "/": 7, "**": 8 }[e.op];
  if (e.k === "neg") return 4;
  return 9;
};

/** What a negative term negates: −x is x, (−a)/b is a/b; null for anything else. */
function negated(e: Expr): Expr | null {
  if (e.k === "neg") return e.x;
  if (e.k === "bin" && (e.op === "/" || e.op === "*")) {
    const l = negated(e.l);
    const r = e.op === "/" ? negated(e.r) : null;
    // (−a)/(−b) is positive: leave it be.
    if (l && !r) return { ...e, l };
    if (r && !l) return { ...e, r };
  }
  return null;
}

const isZero = (e: Expr) => e.k === "num" && e.value === 0;

/** a/b/c/d as the numerator and the factors below it. */
const quotient = (e: Expr & { k: "bin" }): { top: Expr; below: Expr[] } => {
  const below: Expr[] = [];
  let top: Expr = e;
  while (top.k === "bin" && top.op === "/") {
    below.unshift(top.r);
    top = top.l;
  }
  return { top, below };
};

/** Short enough for `e^{…}`: a handful of nodes, divisions written with a slash. */
const size = (e: Expr): number =>
  e.k === "bin" ? 1 + size(e.l) + size(e.r) : e.k === "neg" ? 1 + size(e.x) : e.k === "call" ? 4 + e.args.reduce((a, x) => a + size(x), 0) : 1;

/** The first thing a factor shows: a digit after a digit needs a dot between them. */
const startsWithNumber = (e: Expr): boolean =>
  e.k === "num" ? true : e.k === "bin" && e.op !== "/" ? startsWithNumber(e.l) : false;

const FUNCTIONS: Record<string, string> = {
  log: "\\ln",
  sin: "\\sin",
  cos: "\\cos",
  tanh: "\\tanh",
  sigmoid: "\\sigma",
  exprel: "\\operatorname{exprel}",
  softplus: "\\operatorname{softplus}",
};

type Mode = { exponent: boolean };

export const texExpr = (e: Expr, ctx: TexContext = {}, mode: Mode = { exponent: false }): string => {
  const r = (x: Expr, m: Mode = mode) => texExpr(x, ctx, m);
  const paren = (x: string) => `\\left(${x}\\right)`;
  const wrap = (x: Expr, min: number) => (prec(x) < min ? paren(r(x)) : r(x));

  switch (e.k) {
    case "num":
      return texNumber(e.text, e.value);
    case "name":
      return texName(e.name, ctx);
    case "neg":
      return `-${wrap(e.x, 5)}`;
    case "call": {
      const [a, b] = e.args;
      if (e.fn === "exp" && size(a) <= 9) return `e^{${r(a, { exponent: true })}}`;
      if (e.fn === "exp") return `\\exp${paren(r(a))}`;
      if (e.fn === "sqrt") return `\\sqrt{${r(a)}}`;
      if (e.fn === "pow") return `{${wrap(a, 9)}}^{${r(b, { exponent: true })}}`;
      return `${FUNCTIONS[e.fn] ?? `\\operatorname{${e.fn}}`}${paren(e.args.map((x) => r(x)).join(", "))}`;
    }
    case "bin": {
      const { op, l, r: right } = e;
      if (op === "/") {
        // 1/β/(1 + c)/t reads \frac{1}{β (1 + c) t}, and the sign goes out front.
        // The sign out front: −(v + 65)/18 and a/(−17.5) read −\frac{…}{…}.
        const flipped = negated(e);
        if (flipped) return `-${r(flipped)}`;
        const { top, below: divisors } = quotient(e);
        const below = divisors.length === 1 ? r(divisors[0]) : divisors.map((x) => wrap(x, 6)).join("\\,");
        // In an exponent a stacked fraction is too small to read: a slash.
        if (mode.exponent) {
          const under = divisors.length === 1 ? wrap(divisors[0], 8) : `\\left(${below}\\right)`;
          return `${wrap(top, 5)}/${under}`;
        }
        return `\\frac{${r(top)}}{${below}}`;
      }
      if (op === "**") return `{${wrap(l, 9)}}^{${r(right, { exponent: true })}}`;
      if (op === "*") {
        const flipped = negated(e);
        if (flipped) return `-${r(flipped)}`;
        const lt = wrap(l, 5);
        const rt = negated(right) ? paren(r(right)) : wrap(right, 6);
        // Juxtapose, as papers do; a dot only where two numbers would run together.
        return startsWithNumber(right) ? `${lt} \\cdot ${rt}` : `${lt}\\,${rt}`;
      }
      // 0 + a, a + 0 and a − 0 (the converter writes them) read as a.
      if (op === "+" && isZero(l)) return r(right);
      if (isZero(right)) return r(l);
      // a + (−b) reads a − b, a − (−b) reads a + b.
      const flipped = negated(right);
      if (flipped) return `${wrap(l, 3)} ${op === "+" ? "-" : "+"} ${wrap(flipped, 4)}`;
      return `${wrap(l, 3)} ${op} ${wrap(right, op === "-" ? 4 : 3)}`;
    }
  }
};

const COMPARE: Record<CompareOp, string> = { "<": "<", "<=": "\\le", ">": ">", ">=": "\\ge" };

export const texCondition = (c: Condition, ctx: TexContext = {}): string =>
  `${texExpr(c.l, ctx)} ${COMPARE[c.op]} ${texExpr(c.r, ctx)}`;
