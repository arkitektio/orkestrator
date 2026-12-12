/**
 * The inbox as a board: which lane a task stands in, what kind of card it is,
 * and what finishing it takes. Pure: type-only imports from the generated api,
 * so it runs in vitest's node environment.
 */
import type { InboxTaskFragment, TaskEventKind } from "../api/graphql";

export type Lane = "approve" | "todo" | "doing" | "done";

export const LANES: readonly { lane: Lane; label: string; hint: string }[] = [
  { lane: "approve", label: "Needs your OK", hint: "Runs you started wait for you to allow a step" },
  { lane: "todo", label: "To do", hint: "Given to you, not started" },
  { lane: "doing", label: "Doing", hint: "Started: finish it, or decline it" },
  { lane: "done", label: "Done", hint: "Finished lately" },
];

/** Events that leave a task given but not taken up: it waits in To do. */
const NOT_STARTED: ReadonlySet<`${TaskEventKind}`> = new Set(["BOUND", "QUEUED", "DELEGATE", "DECIDED", "UNASSIGN", "HELD"]);

/** Where a task given to you stands; holds are the board's own lane. */
export const laneOf = (task: Pick<InboxTaskFragment, "isDone" | "latestEventKind">): Exclude<Lane, "approve"> => {
  if (task.isDone) return "done";
  return NOT_STARTED.has(task.latestEventKind) ? "todo" : "doing";
};

export type CardKind = "todo" | "review" | "perform" | "action";

/** Which card draws it: a person's builtins have their own, anything taken on by hand is an action. */
export const cardKindOf = (task: Pick<InboxTaskFragment, "implementation" | "action">): CardKind => {
  const name = task.implementation?.interface ?? task.action.key;
  return name === "todo" || name === "review" || name === "perform" ? name : "action";
};

/** A structure argument (`{__identifier, object}`), as an identifier and id. */
export type StructureRef = { identifier: string; id: string };

export const structureOf = (value: unknown): StructureRef | undefined => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const { __identifier, object } = value as { __identifier?: unknown; object?: unknown };
  return typeof __identifier === "string" && (typeof object === "string" || typeof object === "number")
    ? { identifier: __identifier, id: String(object) }
    : undefined;
};

/** Every structure among the arguments (lists too), in order, each once: what a card shows as chips. */
export const structuresIn = (args: unknown): StructureRef[] => {
  const found: StructureRef[] = [];
  const add = (value: unknown) => {
    const ref = structureOf(value);
    if (ref && !found.some((other) => other.identifier === ref.identifier && other.id === ref.id)) found.push(ref);
  };
  if (!args || typeof args !== "object") return found;
  for (const value of Object.values(args as Record<string, unknown>)) {
    if (Array.isArray(value)) value.forEach(add);
    else add(value);
  }
  return found;
};

export const textArg = (args: unknown, key: string): string | undefined => {
  const value = args && typeof args === "object" ? (args as Record<string, unknown>)[key] : undefined;
  return typeof value === "string" && value.trim() ? value : undefined;
};

/**
 * What finishing it takes, read off the action's returns:
 * - `done`: nothing to say, one click (and a drop on Done);
 * - `yesno`: one yes/no (a review), two buttons;
 * - `form`: anything else, on the task's page (or a protocol to record there).
 */
export type Finish = { kind: "done" } | { kind: "yesno"; key: string } | { kind: "form" };

export const finishOf = (task: Pick<InboxTaskFragment, "action" | "implementation">): Finish => {
  if (cardKindOf(task) === "perform") return { kind: "form" };
  const returns = task.action.returns ?? [];
  if (returns.length === 0) return { kind: "done" };
  if (returns.length === 1 && returns[0].kind === "BOOL") return { kind: "yesno", key: returns[0].key };
  return { kind: "form" };
};

/**
 * The cards of each lane. A task finished since the open list was read still
 * sits in it (its status comes live): it moves to Done here, ahead of the
 * ones Done was read with, and is never shown twice.
 */
export const boardOf = (
  open: readonly InboxTaskFragment[],
  holds: readonly InboxTaskFragment[],
  done: readonly InboxTaskFragment[],
): Record<Lane, InboxTaskFragment[]> => {
  const lanes: Record<Lane, InboxTaskFragment[]> = { approve: [], todo: [], doing: [], done: [] };
  const seen = new Set<string>();
  for (const task of holds) {
    if (task.isDone || seen.has(task.id)) continue;
    seen.add(task.id);
    lanes.approve.push(task);
  }
  for (const task of [...open, ...done]) {
    if (seen.has(task.id)) continue;
    seen.add(task.id);
    lanes[laneOf(task)].push(task);
  }
  return lanes;
};
