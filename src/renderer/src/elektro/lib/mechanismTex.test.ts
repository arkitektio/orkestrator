import katex from "katex";
import { describe, expect, it } from "vitest";
import { type MechanismDefinition, parseCondition, parseExpr } from "./mechanismEval";
import fixtures from "./mechanismEval.fixtures.json";
import { texCondition, texExpr, texName } from "./mechanismTex";

const tex = (text: string, ions: string[] = []) => texExpr(parseExpr(text), { ions });

describe("names", () => {
  it.each([
    ["minf", "{m}_{\\infty}"],
    ["mtau", "{\\tau}_{m}"],
    ["alpha_m", "{\\alpha}_{m}"],
    ["tau_raw", "{\\tau}_{\\mathrm{raw}}"],
    ["q10", "{q}_{10}"],
    ["gbar", "\\bar{g}"],
    ["v", "v"],
    ["depth", "\\mathit{depth}"],
  ])("%s", (name, want) => expect(texName(name)).toBe(want));

  it("reads ion names only for the mechanism's ions", () => {
    const ctx = { ions: ["na", "ca"] };
    expect(texName("ena", ctx)).toBe("{E}_{\\mathrm{Na}}");
    expect(texName("cai", ctx)).toBe("{[\\mathrm{Ca}]}_{i}");
    expect(texName("ica", ctx)).toBe("{i}_{\\mathrm{Ca}}");
    expect(texName("gnabar", ctx)).toBe("{\\bar{g}}_{\\mathrm{Na}}");
    expect(texName("gkabar", ctx)).toBe("{\\bar{g}}_{\\mathrm{ka}}");
    expect(texName("ena")).toBe("\\mathit{ena}");
  });
});

describe("expressions", () => {
  it("writes HH as a paper would", () => {
    expect(tex("4.0 * exp(-(v + 65.0) / 18.0)")).toBe("4\\,e^{-\\left(v + 65\\right)/18}");
    expect(tex("alpha_m / (alpha_m + beta_m)")).toBe("\\frac{{\\alpha}_{m}}{{\\alpha}_{m} + {\\beta}_{m}}");
    expect(tex("gnabar * m ** 3.0 * h * (v - ena)", ["na"])).toBe(
      "{\\bar{g}}_{\\mathrm{Na}}\\,{m}^{3}\\,h\\,\\left(v - {E}_{\\mathrm{Na}}\\right)",
    );
  });

  it("puts signs out front", () => {
    expect(tex("-0.082 * exprel((v + 58.0) / 8.2)")).toBe("-0.082\\,\\operatorname{exprel}\\left(\\frac{v + 58}{8.2}\\right)");
    expect(tex("exp((v + 145.0) / -17.5)")).toBe("e^{-\\left(v + 145\\right)/17.5}");
    expect(tex("a - (-b) / c")).toBe("a + \\frac{b}{c}");
    expect(tex("a * (-b / c)")).toBe("a\\,\\left(-\\frac{b}{c}\\right)");
  });

  it("flattens chained divisions and drops the converter's zeros", () => {
    expect(tex("1.0 / beta / (1.0 + car) / tadj")).toBe("\\frac{1}{\\beta\\,\\left(1 + \\mathit{car}\\right)\\,\\mathit{tadj}}");
    expect(tex("0.0 + 1e-07 * softplus((x - 0.0) / 1e-07)")).toBe("10^{-7}\\,\\operatorname{softplus}\\left(\\frac{x}{10^{-7}}\\right)");
  });

  it("keeps a dot between numbers and parenthesizes what binds looser", () => {
    expect(tex("0.26 * 0.5")).toBe("0.26 \\cdot 0.5");
    expect(tex("(a + b) ** 2")).toBe("{\\left(a + b\\right)}^{2}");
    expect(tex("a - (b - c)")).toBe("a - \\left(b - c\\right)");
  });

  it("writes conditions with ≤ and ≥", () => {
    expect(texCondition(parseCondition("v <= -40"))).toBe("v \\le -40");
  });

  it("gives KaTeX valid TeX for every fixture expression", () => {
    for (const m of fixtures.mechanisms as unknown as { definition: MechanismDefinition }[]) {
      const d = m.definition;
      const ions = d.ions.map((i) => i.species);
      for (const text of [...d.derived.map((x) => x.value), ...d.time_derivatives.map((t) => t.value), ...d.currents.map((c) => c.value)]) {
        expect(() => katex.renderToString(tex(text, ions), { throwOnError: true }), text).not.toThrow();
      }
    }
  });
});
