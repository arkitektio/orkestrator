/**
 * How a derived thing can be shown, ranked: the Add derived dialog's popover. Every kind
 * the server would draw is offered; the engine's pick (read off the axes, the columns, the
 * lineage) comes first and says "Suggested", the rest are rated below it.
 *
 * Pure: type-only imports, so it runs in vitest's `node` environment.
 */

import type { Entry, LensOption } from "./candidates";
import { LAYER_KIND_INFO, TABLE_KIND_INFO, type Evidence, type LayerKind, type TableKind } from "./engine";

/** What one choice adds. */
export type ShowAsTarget =
  | { type: "lens"; option: LensOption; kind: LayerKind }
  | { type: "table"; kind: TableKind }
  /** A mesh, network, shape or fixture container: one way to show it. */
  | { type: "container" };

export type ShowAsChoice = {
  key: string;
  label: string;
  /** Why it is suggested (its strongest evidence), or what the kind is. */
  hint: string;
  suggested: boolean;
  /** 3: as good as the best; 2: half as good or better; 1: possible. */
  rating: 1 | 2 | 3;
  target: ShowAsTarget;
};

export type ShowAs = {
  ways: ShowAsChoice[];
  /** A part of a dataset (a crop, a channel), each the way it is best shown. */
  parts: ShowAsChoice[];
};

/** The strongest reason given for `kind`, if any. */
const reasonFor = (evidence: readonly Evidence[], kind: string): string | null =>
  [...evidence].filter((item) => item.kind === kind).sort((a, b) => b.weight - a.weight)[0]?.summary ?? null;

const ratingOf = (score: number, best: number): 1 | 2 | 3 =>
  best <= 0 ? 1 : score >= best ? 3 : score * 2 >= best ? 2 : 1;

/** The kinds a lens may be drawn as, best first, rated by the engine's scores. */
const lensWays = (option: LensOption): ShowAsChoice[] => {
  // Every kind the server would accept, the engine's pick first.
  const { kinds } = option;
  const { suggestions } = option.suggestion;
  const scoreOf = (kind: LayerKind) => suggestions.find((entry) => entry.kind === kind)?.score ?? 0;
  const best = Math.max(0, ...kinds.map(scoreOf));
  return kinds.map((kind, index) => {
    const evidence = suggestions.find((entry) => entry.kind === kind)?.evidence ?? [];
    return {
      key: `${option.key}:${kind}`,
      label: LAYER_KIND_INFO[kind].title,
      hint: reasonFor(evidence, kind) ?? LAYER_KIND_INFO[kind].description,
      suggested: index === 0,
      // The engine's first is the best, whatever the scores (the gate orders too).
      rating: index === 0 ? 3 : ratingOf(scoreOf(kind), best),
      target: { type: "lens", option, kind },
    };
  });
};

const CONTAINER_LABEL: Record<Exclude<Entry["kind"], "dataset" | "table">, { label: string; hint: string }> = {
  mesh: { label: "Meshes", hint: "Its surfaces, in 3D" },
  network: { label: "Network", hint: "Its edges, and nodes if asked" },
  annotation: { label: "Shapes", hint: "Its shapes, as drawn" },
  model: { label: "Fixture", hint: "The hardware's model" },
};

export const showAsOf = (entry: Entry): ShowAs => {
  switch (entry.kind) {
    case "dataset": {
      const [whole, ...rest] = entry.lenses;
      return {
        ways: whole ? lensWays(whole) : [],
        // A part, the way the engine would show it.
        parts: rest.flatMap((option) => {
          const [first] = lensWays(option);
          return first ? [{ ...first, key: option.key, label: option.label, hint: first.label, suggested: false }] : [];
        }),
      };
    }
    case "table":
      return {
        ways: entry.kinds.map((kind, index) => ({
          key: kind,
          label: TABLE_KIND_INFO[kind].title,
          hint: reasonFor(entry.suggestion.evidence, kind) ?? TABLE_KIND_INFO[kind].description,
          suggested: index === 0,
          rating: index === 0 ? 3 : 1,
          target: { type: "table", kind },
        })),
        parts: [],
      };
    default: {
      const { label, hint } = CONTAINER_LABEL[entry.kind];
      return { ways: [{ key: entry.kind, label, hint, suggested: true, rating: 3, target: { type: "container" } }], parts: [] };
    }
  }
};
