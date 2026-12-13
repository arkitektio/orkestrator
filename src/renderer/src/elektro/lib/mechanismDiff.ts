/**
 * What changed between two mechanism definitions, entry by entry: parameters, states, ions,
 * equations and currents, each matched by name.
 */
import { type MechanismDefinition, parseExpr } from "./mechanismEval";

export type DiffStatus = "same" | "changed" | "added" | "removed";

/** One named entry on either side. `a` / `b` are its text there (null where it is missing). */
export type DiffRow = { group: string; name: string; status: DiffStatus; a: string | null; b: string | null };

/** Same expression, whatever the spacing or redundant parentheses: compare the parsed trees. */
const sameExpr = (x: string, y: string) => {
  if (x === y) return true;
  try {
    return JSON.stringify(strip(parseExpr(x))) === JSON.stringify(strip(parseExpr(y)));
  } catch {
    return false;
  }
};

/** Numbers by value, not as written (`1.0` is `1`). */
const strip = (e: unknown): unknown =>
  e && typeof e === "object"
    ? Array.isArray(e)
      ? e.map(strip)
      : Object.fromEntries(Object.entries(e).filter(([k]) => k !== "text").map(([k, v]) => [k, strip(v)]))
    : e;

const rows = <T>(
  group: string,
  a: T[],
  b: T[],
  key: (x: T) => string,
  text: (x: T) => string,
  same: (x: string, y: string) => boolean = (x, y) => x === y,
): DiffRow[] => {
  const left = new Map(a.map((x) => [key(x), text(x)]));
  const right = new Map(b.map((x) => [key(x), text(x)]));
  const names = [...new Set([...left.keys(), ...right.keys()])];
  return names.map((name) => {
    const x = left.get(name) ?? null;
    const y = right.get(name) ?? null;
    const status: DiffStatus = x === null ? "added" : y === null ? "removed" : same(x, y) ? "same" : "changed";
    return { group, name, status, a: x, b: y };
  });
};

const casesText = (cases: { condition?: string | null; value: string }[]) =>
  cases.map((k) => (k.condition ? `${k.value} if ${k.condition}` : k.value)).join("; ");

const sameCases = (x: string, y: string) => {
  const xs = x.split("; ");
  const ys = y.split("; ");
  return (
    xs.length === ys.length &&
    xs.every((p, k) => {
      const [pv, pc] = p.split(" if ");
      const [qv, qc] = ys[k].split(" if ");
      return sameExpr(pv, qv) && (pc ?? "") === (qc ?? "");
    })
  );
};

export const diffDefinitions = (a: MechanismDefinition, b: MechanismDefinition): DiffRow[] => [
  ...rows(
    "Parameters",
    a.parameters,
    b.parameters,
    (p) => p.name,
    (p) => `${p.default} (${p.dimension})`,
  ),
  ...rows("Constants", a.constants, b.constants, (c) => c.name, (c) => `${c.value} (${c.dimension})`),
  ...rows(
    "Ions",
    a.ions,
    b.ions,
    (i) => i.species,
    (i) => `valence ${i.valence}; reads ${i.reads.join(", ") || "nothing"}${i.writes_current ? "; writes current" : ""}${i.concentration_state ? `; state ${i.concentration_state}` : ""}`,
  ),
  ...rows("States", a.states, b.states, (s) => s.name, (s) => `${s.initial} (${s.dimension})`, sameExpr),
  ...rows(
    "Derived",
    [...a.derived.map((d) => ({ name: d.name, text: d.value })), ...a.conditional.map((c) => ({ name: c.name, text: casesText(c.cases) }))],
    [...b.derived.map((d) => ({ name: d.name, text: d.value })), ...b.conditional.map((c) => ({ name: c.name, text: casesText(c.cases) }))],
    (d) => d.name,
    (d) => d.text,
    (x, y) => (x.includes(" if ") || y.includes(" if ") ? sameCases(x, y) : sameExpr(x, y)),
  ),
  ...rows("Time derivatives", a.time_derivatives, b.time_derivatives, (t) => t.variable, (t) => t.value, sameExpr),
  ...rows(
    "Kinetic transitions",
    a.kinetic_schemes.flatMap((k) => k.transitions),
    b.kinetic_schemes.flatMap((k) => k.transitions),
    (t) => `${t.source} ⇌ ${t.target}`,
    (t) => `${t.forward} | ${t.reverse}`,
    (x, y) => {
      const [xf, xr] = x.split(" | ");
      const [yf, yr] = y.split(" | ");
      return sameExpr(xf, yf) && sameExpr(xr, yr);
    },
  ),
  ...rows("Currents", a.currents, b.currents, (c) => (c.ion ? `i${c.ion}` : "i"), (c) => c.value, sameExpr),
  ...rows("Exposures", a.exposures.map((e) => ({ e })), b.exposures.map((e) => ({ e })), (x) => x.e, () => "exposed"),
];
