/** A mechanism definition typeset: what it computes, how its states move and the currents it passes. */
import { useMemo } from "react";
import { type Dimension, type MechanismDefinition, parseCondition, parseExpr, UNITS } from "../../lib/mechanismEval";
import { type TexContext, texCondition, texExpr, texName } from "../../lib/mechanismTex";
import { Tex } from "@/core/ui/tex";

/** One line: `lhs = rhs`, aligned on the `=` with its neighbours. */
type Row = { key: string; lhs: string; rhs: string; unit?: string; title: string };

const tryTex = (f: () => string, text: string) => {
  try {
    return f();
  } catch {
    return `\\texttt{${text.replace(/[\\{}_^#$%&~]/g, (c) => `\\${c}`)}}`;
  }
};

const unitOf = (d: Dimension) => (d === "dimensionless" ? undefined : UNITS[d]);

const Heading = ({ children }: { children: string }) => (
  <span className="text-center text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{children}</span>
);

const Group = ({ title, rows }: { title: string; rows: Row[] }) =>
  rows.length ? (
    <div className="flex flex-col items-center gap-2">
      <Heading>{title}</Heading>
      <table className="mx-auto w-fit">
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} title={r.title}>
              <td className="py-2 pr-1 text-right align-middle">
                <Tex tex={r.lhs} displayStyle />
              </td>
              <td className="px-1.5 align-middle">
                <Tex tex="=" />
              </td>
              <td className="py-2 pl-1 text-left align-middle">
                <Tex tex={r.rhs} displayStyle />
              </td>
              <td className="pl-8 align-middle font-mono text-[10px] text-muted-foreground">{r.unit}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : null;

/**
 * The definition as equations, in the order it is written, centred and aligned on their `=` the
 * way a paper sets them. Hover a line for its text.
 */
export const Equations = ({ definition }: { definition: unknown }) => {
  const d = definition as MechanismDefinition;
  const ctx: TexContext = useMemo(() => ({ ions: d.ions.map((i) => i.species) }), [d]);
  const expr = (text: string) => tryTex(() => texExpr(parseExpr(text), ctx), text);
  const name = (n: string) => texName(n, ctx);

  const derived: Row[] = [
    ...d.derived.map((x) => ({ key: x.name, lhs: name(x.name), rhs: expr(x.value), unit: unitOf(x.dimension), title: `${x.name} = ${x.value}` })),
    ...d.conditional.map((c) => ({
      key: c.name,
      lhs: name(c.name),
      rhs: `\\begin{cases} ${c.cases
        .map((k, j) =>
          k.condition
            ? `${expr(k.value)} & \\text{if } ${tryTex(() => texCondition(parseCondition(k.condition!), ctx), k.condition)}`
            : `${expr(k.value)} & \\text{${j === 0 ? "always" : "otherwise"}}`,
        )
        .join(" \\\\[4pt] ")} \\end{cases}`,
      unit: unitOf(c.dimension),
      title: `${c.name} = ${c.cases.map((k) => (k.condition ? `${k.value} if ${k.condition}` : k.value)).join("; ")}`,
    })),
  ];

  const dimensionOf = Object.fromEntries(d.states.map((s) => [s.name, s.dimension]));
  const states: Row[] = [
    ...d.time_derivatives.map((t) => {
      const dim = dimensionOf[t.variable];
      return {
        key: `d${t.variable}`,
        lhs: `\\frac{\\mathrm{d}${name(t.variable)}}{\\mathrm{d}t}`,
        rhs: expr(t.value),
        unit: dim && dim !== "dimensionless" ? `${UNITS[dim]}/ms` : "1/ms",
        title: `${t.variable}' = ${t.value}`,
      };
    }),
    ...d.states.map((s) => ({
      key: `0${s.name}`,
      lhs: `${name(s.name)}(0)`,
      rhs: expr(s.initial),
      unit: unitOf(s.dimension),
      title: `${s.name}(0) = ${s.initial}${s.description ? ` — ${s.description}` : ""}`,
    })),
  ];

  const currents: Row[] = d.currents.map((c, k) => ({
    key: `i${k}`,
    lhs: c.ion ? name(`i${c.ion}`) : "i",
    rhs: expr(c.value),
    unit: UNITS.current_density,
    title: `${c.ion ? `i${c.ion}` : "i"} = ${c.value}`,
  }));

  return (
    <div className="flex flex-col gap-8 overflow-x-auto pb-1 text-base">
      <Group title="Derived" rows={derived} />
      <Group title="States" rows={states} />
      {d.kinetic_schemes.map((ks) => (
        <div key={ks.name} className="flex flex-col items-center gap-2">
          <Heading>{`Kinetic scheme ${ks.name}`}</Heading>
          <div className="flex flex-col items-center gap-3 py-1">
            {ks.transitions.map((t, k) => (
              <Tex
                key={k}
                title={`${t.source} <-> ${t.target}: forward ${t.forward}, reverse ${t.reverse}`}
                tex={`${name(t.source)} \\xrightleftharpoons[\\;${expr(t.reverse)}\\;]{\\;${expr(t.forward)}\\;} ${name(t.target)}`}
              />
            ))}
          </div>
        </div>
      ))}
      <Group title="Currents" rows={currents} />
    </div>
  );
};
