/**
 * Two mechanisms side by side: their behaviour overlaid (A solid, B dashed) and their
 * definitions diffed entry by entry. Revisions (same name, another hash) are the usual pair.
 */
import { HomeSection } from "@/core/layout/ModuleHome";
import { ElektroMechanism } from "@/core/linkers";
import { Input } from "@/core/ui/input";
import { Switch } from "@/core/ui/switch";
import { useDeferredValue, useMemo, useState } from "react";
import { type ListMechanismFragment, Ordering, useListMechanismsQuery } from "../../api/graphql";
import { currentLabel, steadySweep, voltageGrid } from "../../lib/mechanismAnalysis";
import { type DiffRow, diffDefinitions } from "../../lib/mechanismDiff";
import { compileMechanism, type MechanismDefinition, nominalScope } from "../../lib/mechanismEval";
import { shortHash } from "../../lib/mechanisms";
import type { TexContext } from "../../lib/mechanismTex";
import { categorical, finite, Legend, NumberField, Plot, type Series } from "./charts";
import { ExprMath } from "./MathExpr";

type Side = { id: string; name: string; hash: string; definition: unknown };

const compiledOf = (side: Side) => {
  try {
    const defn = side.definition as MechanismDefinition;
    return { m: compileMechanism(defn), nominal: nominalScope(defn), error: null };
  } catch (e) {
    return { m: null, nominal: {}, error: e instanceof Error ? e.message : String(e) };
  }
};

/** Gates and steady-state currents of both, each at its defaults, temperature shared. */
const Overlay = ({ a, b }: { a: Side; b: Side }) => {
  const [celsius, setCelsius] = useState(37);
  const t = useDeferredValue(celsius);
  const ca = useMemo(() => compiledOf(a), [a]);
  const cb = useMemo(() => compiledOf(b), [b]);

  const result = useMemo(() => {
    if (!ca.m || !cb.m) return null;
    const vs = voltageGrid(-120, 60, 181);
    const sa = steadySweep(ca.m, { ...ca.nominal, celsius: t }, vs);
    const sb = steadySweep(cb.m, { ...cb.nominal, celsius: t }, vs);
    const gates = [...new Set([...Object.keys(sa.kinds), ...Object.keys(sb.kinds)])].filter(
      (s) => sa.kinds[s] === "gate" || sb.kinds[s] === "gate",
    );
    const currents = [...new Set([...ca.m.currents, ...cb.m.currents].map((c) => currentLabel(c.ion)))];
    const rows = vs.map((v, k) => {
      const row: Record<string, number | null> = { v };
      for (const s of gates) {
        row[`a_inf_${s}`] = finite(sa.points[k].inf[s]);
        row[`b_inf_${s}`] = finite(sb.points[k].inf[s]);
        row[`a_tau_${s}`] = finite(sa.points[k].tau[s]);
        row[`b_tau_${s}`] = finite(sb.points[k].tau[s]);
      }
      for (const c of currents) {
        row[`a_${c}`] = finite(sa.points[k].currents[c]);
        row[`b_${c}`] = finite(sb.points[k].currents[c]);
      }
      return row;
    });
    return { rows, gates, currents };
  }, [ca, cb, t]);

  if (!result) return <p className="text-sm text-destructive">Cannot evaluate: {ca.error ?? cb.error}</p>;
  const pair = (prefix: string, names: string[], label: (n: string) => string = (n) => n): Series[] =>
    names.flatMap((n, k) => [
      { key: `a_${prefix}${n}`, label: `${label(n)} A`, color: categorical(k) },
      { key: `b_${prefix}${n}`, label: `${label(n)} B`, color: categorical(k), dashed: true },
    ]);
  const inf = pair("inf_", result.gates);
  const tau = pair("tau_", result.gates);
  const cur = pair("", result.currents);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-end gap-4">
        <NumberField label="Temperature (°C)" value={celsius} onChange={setCelsius} />
        <p className="pb-1 text-xs text-muted-foreground">Each at its own defaults; A solid, B dashed.</p>
      </div>
      <Legend series={[...inf.filter((s) => !s.dashed), ...cur.filter((s) => !s.dashed)]} />
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        {inf.length > 0 && <Plot data={result.rows} x="v" series={inf} xLabel="V (mV)" yLabel="Steady state x∞" />}
        {tau.length > 0 && <Plot data={result.rows} x="v" series={tau} xLabel="V (mV)" yLabel="Time constant τ (ms)" logY />}
        {cur.length > 0 && (
          <Plot data={result.rows} x="v" series={cur} xLabel="V (mV)" yLabel="Steady-state current (mA/cm²)" zeroLine />
        )}
      </div>
    </div>
  );
};

const STATUS_STYLE: Record<DiffRow["status"], string> = {
  same: "text-muted-foreground",
  changed: "bg-amber-500/10",
  added: "bg-emerald-500/10",
  removed: "bg-red-500/10",
};

const EXPRESSION_GROUPS = new Set(["Derived", "Time derivatives", "Currents"]);

const Cell = ({ row, text, ctx }: { row: DiffRow; text: string | null; ctx: TexContext }) => {
  if (text === null) return <span className="text-muted-foreground">—</span>;
  if (EXPRESSION_GROUPS.has(row.group) && !text.includes(" if ")) return <ExprMath text={text} ctx={ctx} />;
  return <span className="font-mono text-xs">{text}</span>;
};

const Diff = ({ a, b }: { a: Side; b: Side }) => {
  const [onlyChanges, setOnlyChanges] = useState(true);
  const rows = useMemo(() => {
    try {
      return diffDefinitions(a.definition as MechanismDefinition, b.definition as MechanismDefinition);
    } catch {
      return [];
    }
  }, [a, b]);
  const ctx = useMemo<TexContext>(() => {
    const ions = (d: unknown) => ((d as MechanismDefinition).ions ?? []).map((i) => i.species);
    return { ions: [...new Set([...ions(a.definition), ...ions(b.definition)])] };
  }, [a, b]);
  const shown = onlyChanges ? rows.filter((r) => r.status !== "same") : rows;
  const groups = [...new Set(shown.map((r) => r.group))];
  const counts = { changed: 0, added: 0, removed: 0, same: 0 };
  rows.forEach((r) => counts[r.status]++);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
        <span>
          {counts.changed} changed · {counts.added} only in B · {counts.removed} only in A · {counts.same} the same
        </span>
        <label className="ml-auto flex items-center gap-2">
          <Switch checked={onlyChanges} onCheckedChange={setOnlyChanges} /> only differences
        </label>
      </div>
      {shown.length === 0 ? (
        <p className="text-sm text-muted-foreground">The definitions say the same thing.</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border/60">
          <table className="w-full">
            <thead className="bg-muted/50">
              <tr className="text-left text-xs text-muted-foreground">
                <th className="px-3 py-1.5 font-medium">Name</th>
                <th className="px-3 py-1.5 font-medium">A · {shortHash(a.hash)}</th>
                <th className="px-3 py-1.5 font-medium">B · {shortHash(b.hash)}</th>
              </tr>
            </thead>
            {groups.map((g) => (
              <tbody key={g} className="divide-y divide-border/60">
                <tr>
                  <td colSpan={3} className="bg-muted/20 px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    {g}
                  </td>
                </tr>
                {shown
                  .filter((r) => r.group === g)
                  .map((r) => (
                    <tr key={`${g}:${r.name}`} className={STATUS_STYLE[r.status]}>
                      <td className="px-3 py-1.5 align-middle font-mono text-xs">{r.name}</td>
                      <td className="px-3 py-1.5 align-middle">
                        <Cell row={r} text={r.a} ctx={ctx} />
                      </td>
                      <td className="px-3 py-1.5 align-middle">
                        <Cell row={r} text={r.b} ctx={ctx} />
                      </td>
                    </tr>
                  ))}
              </tbody>
            ))}
          </table>
        </div>
      )}
    </div>
  );
};

/** "Other revisions": the mechanisms under the same name, newest first; nothing when there are none. */
export const Revisions = ({ self }: { self: { id: string; name: string } }) => {
  const { data } = useListMechanismsQuery({
    variables: { filters: { name: { exact: self.name } }, pagination: { limit: 20 }, ordering: [{ createdAt: Ordering.Desc }] },
  });
  const revs = (data?.mechanisms ?? []).filter((m) => m.id !== self.id);
  if (!revs.length) return null;
  return (
    <HomeSection title="Other revisions">
      <div className="flex flex-col divide-y divide-border/60 rounded-lg border border-border/60">
        {revs.map((m) => (
          <div key={m.id} className="flex items-center gap-2 px-3 py-1.5 text-sm">
            <ElektroMechanism.DetailLink object={m} className="truncate hover:underline">
              {m.name}
            </ElektroMechanism.DetailLink>
            <span className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px]">{shortHash(m.hash)}</span>
            <span className="text-xs text-muted-foreground">{new Date(m.createdAt).toLocaleDateString()}</span>
            <ElektroMechanism.DetailLink
              object={self}
              subroute={`compare?with=${encodeURIComponent(m.id)}`}
              className="ml-auto text-xs text-muted-foreground hover:text-foreground hover:underline"
            >
              Compare
            </ElektroMechanism.DetailLink>
          </div>
        ))}
      </div>
    </HomeSection>
  );
};

export const MechanismCompare = ({ a, b }: { a: Side; b: Side }) => (
  <div className="flex flex-col gap-6">
    <Overlay a={a} b={b} />
    <Diff a={a} b={b} />
  </div>
);

const PickRow = ({ m, onPick, note }: { m: ListMechanismFragment; onPick: (id: string) => void; note?: string }) => (
  <button
    type="button"
    onClick={() => onPick(m.id)}
    className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-sm hover:bg-muted"
  >
    <span className="truncate">{m.name}</span>
    <span className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px]">{shortHash(m.hash)}</span>
    <span className="ml-auto shrink-0 text-xs text-muted-foreground">{note ?? new Date(m.createdAt).toLocaleDateString()}</span>
  </button>
);

/** Choose B: the revisions of A first, then any mechanism by search. */
export const ComparePicker = ({ self, onPick }: { self: { id: string; name: string }; onPick: (id: string) => void }) => {
  const [search, setSearch] = useState("");
  const q = useDeferredValue(search.trim());
  const revisions = useListMechanismsQuery({
    variables: { filters: { name: { exact: self.name } }, pagination: { limit: 20 }, ordering: [{ createdAt: Ordering.Desc }] },
  });
  const found = useListMechanismsQuery({
    variables: { filters: q ? { search: q } : undefined, pagination: { limit: 12 } },
  });
  const revs = (revisions.data?.mechanisms ?? []).filter((m) => m.id !== self.id);
  const others = (found.data?.mechanisms ?? []).filter((m) => m.id !== self.id && !revs.some((r) => r.id === m.id));
  return (
    <div className="flex max-w-xl flex-col gap-3">
      {revs.length > 0 && (
        <div className="flex flex-col gap-1">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Other revisions of {self.name}</span>
          {revs.map((m) => (
            <PickRow key={m.id} m={m} onPick={onPick} />
          ))}
        </div>
      )}
      <div className="flex flex-col gap-1">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Any mechanism</span>
        <Input placeholder="Search mechanisms" value={search} onChange={(e) => setSearch(e.target.value)} className="h-8" />
        {others.map((m) => (
          <PickRow key={m.id} m={m} onPick={onPick} />
        ))}
      </div>
    </div>
  );
};
