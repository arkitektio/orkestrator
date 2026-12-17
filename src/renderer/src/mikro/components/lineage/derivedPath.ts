import type { FilterOption } from "@/core/ui/filter-bar";
import { LineageNodeKind, Origin, type LineageStepInput } from "@/mikro/api/graphql";
import { lineageFacets, UNKNOWN } from "./lineageFilter";
import { KIND_LABEL, KIND_SEGMENT, type LineageState } from "./lineageGraph";

/**
 * One step of a path down a root's lineage: what a node further down must
 * be. Every field set must hold; none set matches anything. It may lie any
 * number of hops below the previous step's node (a file's conversion, a
 * pyramid level in between need no step), unless `direct`.
 *
 * `app` is an app's identifier and `action` an action's hash: what the
 * lineage canvas's App and Function filters group by.
 */
export type PathStep = {
  app?: string;
  action?: string;
  kinds?: LineageNodeKind[];
  direct?: boolean;
  /** Only what a function computed, or only what a person judged. */
  origin?: Origin;
  /** What its app called the output (`mask`). */
  key?: string;
};

const KINDS = new Set<string>(Object.values(LineageNodeKind));

export const ORIGIN_LABEL: Record<Origin, string> = {
  [Origin.Computed]: "Computed",
  [Origin.Judged]: "Judged",
};

const readStep = (raw: unknown): PathStep | null => {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return null;
  const { app, action, kinds, direct, origin, key } = raw as Record<string, unknown>;
  const step: PathStep = {};
  if (typeof app === "string" && app) step.app = app;
  if (typeof action === "string" && action) step.action = action;
  if (Array.isArray(kinds)) {
    const known = kinds.filter((kind): kind is LineageNodeKind => typeof kind === "string" && KINDS.has(kind));
    if (known.length > 0) step.kinds = known;
  }
  if (direct === true) step.direct = true;
  if (origin === Origin.Computed || origin === Origin.Judged) step.origin = origin;
  if (typeof key === "string" && key) step.key = key;
  return step;
};

/** The steps a URL holds: JSON, and anything unreadable reads as no steps rather than an error. */
export const parsePath = (raw: string | null): PathStep[] => {
  if (!raw) return [];
  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value)) return [];
    return value.map(readStep).filter((step): step is PathStep => step !== null);
  } catch {
    return [];
  }
};

/** The steps as the URL keeps them; none is no parameter at all. */
export const serializePath = (steps: PathStep[]): string | null =>
  steps.length === 0 ? null : JSON.stringify(steps.map((step) => readStep(step)));

/** The steps as `derivedLineage` takes them. */
export const stepInputs = (steps: PathStep[]): LineageStepInput[] =>
  steps.map((step) => ({
    app: step.app ?? null,
    action: step.action ?? null,
    kinds: step.kinds && step.kinds.length > 0 ? step.kinds : null,
    direct: step.direct ?? false,
    origin: step.origin ?? null,
    key: step.key ?? null,
  }));

export type StepOptions = {
  apps: FilterOption[];
  actions: FilterOption[];
  kinds: FilterOption[];
};

/**
 * What a step can ask, from everything made from the root: the apps its
 * nodes were made with, the functions their tasks ran, their kinds -- so a
 * picker offers only what can match here, most common first. "Unknown" is
 * never offered: the server matches no node by it.
 */
export const stepOptions = (state: LineageState): StepOptions => {
  const facets = lineageFacets({
    ...state,
    // The root is not below itself: what it is was not made from it.
    nodes: Object.fromEntries(Object.entries(state.nodes).filter(([key]) => key !== state.root)),
  });
  const of = (id: "app" | "action" | "object") =>
    (facets.find((facet) => facet.id === id)?.values ?? [])
      .filter((value) => value.value !== UNKNOWN)
      .map(({ value, label }) => ({ value, label }));
  return { apps: of("app"), actions: of("action"), kinds: of("object") };
};

const labelOf = (options: FilterOption[], value: string) =>
  options.find((option) => option.value === value)?.label ?? value;

/** A step in a few words: "Segment cells · a Table", "made with openuc", "anything". */
export const stepSummary = (step: PathStep, options: StepOptions): string => {
  const parts: string[] = [];
  if (step.action) parts.push(labelOf(options.actions, step.action));
  if (step.app) parts.push(`made with ${labelOf(options.apps, step.app)}`);
  if (step.kinds && step.kinds.length > 0) {
    parts.push(step.kinds.map((kind) => KIND_LABEL[kind] ?? kind).join(" or "));
  }
  if (step.key) parts.push(`“${step.key}”`);
  if (step.origin) parts.push(ORIGIN_LABEL[step.origin].toLowerCase());
  return parts.length > 0 ? parts.join(" · ") : "Anything";
};

/** Whether a step asks anything at all. */
export const isOpenStep = (step: PathStep) =>
  !step.app && !step.action && !(step.kinds && step.kinds.length > 0) && !step.origin && !step.key;

/** The nodes the last step matched: what the path finds. */
export const matchesOf = (nodes: { key: string; steps: number[] }[], steps: PathStep[]) =>
  steps.length === 0 ? [] : nodes.filter((node) => node.steps.includes(steps.length));

/** The page of what was made from one root along a path, `/mikro/derived/:kind/:id?steps=…`. */
export const derivedLink = (kind: LineageNodeKind, id: string, steps: PathStep[] = []) => {
  const path = `/mikro/derived/${KIND_SEGMENT[kind]}/${encodeURIComponent(id)}`;
  const serialized = serializePath(steps);
  return serialized ? `${path}?steps=${encodeURIComponent(serialized)}` : path;
};
