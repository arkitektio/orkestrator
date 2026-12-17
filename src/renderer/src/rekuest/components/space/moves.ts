/**
 * A thing's moves are its tasks (a thing does nothing but place and move): `place` says where it
 * is now (a person's move on a room's stage, or a workflow's report), `depart`/`arrive`/`unsure`
 * are a workflow moving it along a route; a robot's (or a person's) `carry` is a whole move. This
 * reads one task as a move.
 */

/** What a move task tells, read from its action and args. */
export type MoveSummary =
  | { kind: "placed"; on: string | null; slot: string | null; room: string | null }
  /** `route`: the carrier's name for it, or its two ends while it waits. */
  | { kind: "carried"; route: string | null }
  | { kind: "departed"; mover: string | null; source: string | null; target: string | null }
  | { kind: "arrived" }
  | { kind: "unsure"; reason: string | null }
  | { kind: "other"; name: string };

const text = (args: Record<string, unknown>, key: string): string | null => {
  const value = args[key];
  return typeof value === "string" && value.trim() ? value.trim() : typeof value === "number" ? String(value) : null;
};

/** The route a task carries its thing along (`@rekuest/trajectory`), read for a person. */
export const carriedAlong = (args: unknown): { route: string | null } | undefined => {
  const route = Object.values(args && typeof args === "object" ? args : {}).find(
    (value): value is Record<string, unknown> => !!value && typeof value === "object" && (value as Record<string, unknown>).__identifier === "@rekuest/trajectory",
  );
  if (!route) return undefined;
  const [handle, source, target] = ["handle", "source", "target"].map((key) => text(route, key));
  return { route: handle ?? (source && target ? `${source} → ${target}` : null) };
};

/** A dynamic slot: made where a thing was put down on a bench or a box, named "spot N". Named by its carrier only. */
export const isSpot = (slot: string | null): boolean => !!slot && /^spot \d+$/.test(slot);

/** A room's reference as a person reads it: `room:lab-214` → "lab-214". */
export const roomName = (reference: string): string => reference.replace(/^room:/, "");

export const summarizeMove = (task: { action: { key: string; name: string }; args?: unknown }): MoveSummary => {
  const args = task.args && typeof task.args === "object" ? (task.args as Record<string, unknown>) : {};
  const carried = carriedAlong(args);
  if (carried) return { kind: "carried", ...carried };
  switch (task.action.key) {
    case "place":
      return { kind: "placed", on: text(args, "on"), slot: text(args, "slot"), room: text(args, "room") };
    case "depart":
      return { kind: "departed", mover: text(args, "mover"), source: text(args, "source"), target: text(args, "target") };
    case "arrive":
      return { kind: "arrived" };
    case "unsure":
      return { kind: "unsure", reason: text(args, "reason") };
    default:
      return { kind: "other", name: task.action.name };
  }
};

/** Whether a person moved it (a task of its own, no workflow above it), not a workflow. */
export const byHand = (task: { id: string; root?: { id: string } | null }): boolean => !task.root || task.root.id === task.id;
