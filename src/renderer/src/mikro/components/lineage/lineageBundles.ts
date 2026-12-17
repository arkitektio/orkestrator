import { STEP_TYPES, stepSummary, type LineageStep } from "./lineageSteps";

/**
 * What the lines can be grouped by. A group is told three ways at once: its
 * lines share a colour, the legend names it, and where they join the same
 * objects they run together as one BUNDLE with one label.
 */
export const GROUPINGS = ["kind", "function", "app", "role", "task", "person"] as const;
export type Grouping = (typeof GROUPINGS)[number];

export const GROUPING_LABEL: Record<Grouping, string> = {
  kind: "By kind",
  function: "By function",
  app: "By app",
  role: "By role",
  task: "By task",
  person: "By person",
};

export type StepGroup = { value: string; label: string };

/** The group a step is in; none where it has no such thing (a step no task did has no function). */
export const groupOf = (step: LineageStep, by: Grouping): StepGroup | null => {
  const named = (value: string | undefined, label = value) => (value ? { value, label: label ?? value } : null);
  switch (by) {
    case "kind":
      return { value: step.type, label: STEP_TYPES[step.type].label };
    case "function":
      return named(step.actionHash, step.actionName);
    case "app":
      return named(step.app);
    case "role":
      // A role is its app's word: the same word of two apps is two roles.
      return step.role ? { value: `${step.app ?? ""}|${step.role}`, label: step.app ? `${step.role} (${step.app})` : step.role } : null;
    case "task":
      return named(step.taskId, step.actionName ?? (step.taskId && `Task ${step.taskId}`));
    case "person":
      return named(step.person);
  }
};

/** Lines drawn as one: a single step where nothing groups it. */
export type Bundle = { id: string; steps: LineageStep[]; group: StepGroup | null };

/**
 * The steps tied into bundles. One rule: steps of one group run together
 * where they join the same objects, that is where what they made was made,
 * within the group, from the very same parents. So every line into a bundle
 * really leads to every line out of it, and a bundle never claims a derivation
 * nobody recorded. It also never closes a loop: all it was made from comes
 * before all it made.
 */
export const bundlesOf = (steps: readonly LineageStep[], by: Grouping | null): Bundle[] => {
  const alone = (step: LineageStep): Bundle => ({ id: step.id, steps: [step], group: by && groupOf(step, by) });
  if (!by) return steps.map(alone);

  // Per group and child: the steps that made it, so its parents within the group.
  const made = new Map<string, { group: StepGroup; steps: LineageStep[] }>();
  const bundles: Bundle[] = [];
  for (const step of steps) {
    const group = groupOf(step, by);
    if (!group) {
      bundles.push(alone(step));
      continue;
    }
    const key = JSON.stringify([group.value, step.target]);
    const known = made.get(key);
    if (known) known.steps.push(step);
    else made.set(key, { group, steps: [step] });
  }

  const tied = new Map<string, Bundle>();
  for (const { group, steps: into } of made.values()) {
    const parents = [...new Set(into.map((step) => step.source))].sort();
    const id = `bundle:${JSON.stringify([by, group.value, parents])}`;
    const known = tied.get(id);
    if (known) known.steps.push(...into);
    else tied.set(id, { id, steps: [...into], group });
  }
  return [...bundles, ...tied.values()];
};

/** How many groups get a colour of their own; the rest stay uncoloured, still bundled and named. */
export const GROUP_COLORS = 8;

export type LegendEntry = { group: StepGroup; count: number; /** Which colour, from 0; none past the last. */ color: number | null };

/**
 * The groups drawn, each with its steps and colour. Colours go by when a group
 * first came into the loaded graph (`loaded`), not by size or by what the
 * filters leave: unfolding or filtering never repaints one.
 */
export const legendOf = (loaded: readonly LineageStep[], drawn: readonly LineageStep[], by: Grouping | null): LegendEntry[] => {
  if (!by) return [];
  const entries = new Map<string, LegendEntry>();
  for (const step of loaded) {
    const group = groupOf(step, by);
    if (!group || entries.has(group.value)) continue;
    entries.set(group.value, { group, count: 0, color: entries.size < GROUP_COLORS ? entries.size : null });
  }
  for (const step of drawn) {
    const entry = entries.get(groupOf(step, by)?.value ?? "");
    if (entry) entry.count += 1;
  }
  return [...entries.values()].filter((entry) => entry.count > 0);
};

/** What every step says the same, else how many different things they say. */
const common = (steps: readonly LineageStep[], pick: (step: LineageStep) => string | undefined, many: string) => {
  const said = new Set(steps.map(pick));
  if (said.size === 1) return [...said][0];
  said.delete(undefined);
  return said.size > 1 ? `${said.size} ${many}` : undefined;
};

/**
 * What a bundle's label says. The word is always the kind of derivation
 * ("Labelled ×12"); below it what did it, as far as its steps agree.
 */
export const describeBundle = ({ steps }: Bundle) => {
  const one = <T,>(pick: (step: LineageStep) => T) => (steps.every((step) => pick(step) === pick(steps[0])) ? pick(steps[0]) : undefined);
  return {
    title: steps.length === 1 ? steps[0].label : stepSummary(steps),
    type: one((step) => step.type),
    role: one((step) => step.role),
    taskId: one((step) => step.taskId),
    person: one((step) => step.person),
    fn: common(steps, (step) => step.actionName, "functions"),
    app: common(steps, (step) => step.app, "apps"),
    judged: steps.some((step) => step.judged),
  };
};
