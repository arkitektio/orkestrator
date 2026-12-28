import { type EntityKindFilter, KindCategory, type ParticipantInput, type ProtocolRoleFragment, type ProtocolVersionSpecFragment } from "../../api/graphql";
import { parameterValues, type RawValue } from "../../forms/entity/parameterFields";
import type { RichNode } from "@/core/richtext/nodes";
import { hasTitle } from "@/core/richtext/document/title";
import { mentionedParameterKeys, PARAMETER_MENTION } from "./parameterMentions";
import { mentionedKeys, ROLE_MENTION } from "./roleMentions";

/** Who takes part in an event being recorded: one that exists, one the event makes, or one nobody knows but by its kind. */
export type ParticipantRow = {
  role: string;
  mode: "existing" | "new" | "unknown";
  /** (editing) The participant it is on the event: it keeps its place and history as its entity is filled in, or taken back. */
  participant?: string;
  entity?: string;
  /** A new or an unknown one's kind (its id). */
  kind?: string;
  /** A new one: what it is called, what it is part of. */
  name?: string;
  partOf?: string;
  parameters: RawValue[];
};

/** Who is already known to take part: an entity the form was opened from (or a task named), in its role. */
export type Prefill = { entity: string; role: string };

export const prefilledRows = (roles: readonly ProtocolRoleFragment[], prefill: readonly Prefill[] = []): ParticipantRow[] =>
  prefill
    .filter((known) => roles.some((role) => role.key === known.role))
    .map((known) => ({ role: known.role, mode: "existing", entity: known.entity, parameters: [] }));

/** An entity (`of`: its kind), one to make, or one nobody knows but by its kind. */
type Picked = { entity: string; of?: string } | { kind: string; name: string } | { unknown: string };
type Seats = { key: string; max?: number | null };

/**
 * The rows with this one taking part in the role: picked again it leaves, in a role for one
 * it replaces who was there, and in a full one nothing changes. An unknown one saved on the
 * event is found out by picking one of its kind: it stays who it was there.
 */
export const withPick = (rows: readonly ParticipantRow[], role: Seats, pick: Picked): ParticipantRow[] => {
  if ("entity" in pick && rows.some((row) => row.role === role.key && row.entity === pick.entity)) {
    return rows.filter((row) => !(row.role === role.key && row.entity === pick.entity));
  }
  if ("entity" in pick) {
    const found = rows.findIndex((row) => row.role === role.key && isSavedUnknown(row) && row.kind === pick.of);
    if (found >= 0) return rows.map((row, index) => (index === found ? { ...row, mode: "existing", entity: pick.entity, kind: undefined } : row));
  }
  const made: ParticipantRow =
    "entity" in pick
      ? { role: role.key, mode: "existing", entity: pick.entity, parameters: [] }
      : "unknown" in pick
        ? { role: role.key, mode: "unknown", kind: pick.unknown, parameters: [] }
        : { role: role.key, mode: "new", ...pick, parameters: [] };
  if (role.max === 1) {
    const was = rows.findIndex((row) => row.role === role.key);
    // Known no longer: the same one, with what was noted of it.
    if ("unknown" in pick && was >= 0 && rows[was]!.mode !== "new") return withUnknown(rows, was, pick.unknown);
    return [...rows.filter((row) => row.role !== role.key), made];
  }
  if (isFull(rows, role)) return [...rows];
  return [...rows, made];
};

const isSavedUnknown = (row: ParticipantRow) => row.mode === "unknown" && !!row.participant;

/** One picked turns out not to be known: only its kind stays, with what was noted of it. */
export const withUnknown = (rows: readonly ParticipantRow[], index: number, kind: string): ParticipantRow[] =>
  rows.map((row, other) => (other === index ? { ...row, mode: "unknown", entity: undefined, kind } : row));

/** Whether an unknown one saved on the event can still be found out, also in a full role. */
export const hasToFindOut = (rows: readonly ParticipantRow[], role: Seats) => rows.some((row) => row.role === role.key && isSavedUnknown(row));

export const isFull = (rows: readonly ParticipantRow[], role: Seats) =>
  role.max != null && rows.filter((row) => row.role === role.key).length >= role.max;

/** The roles that still want someone: fewer picked than they need. */
export const openRoles = <R extends { key: string; min: number; implicit?: boolean }>(roles: readonly R[], rows: readonly ParticipantRow[]): R[] =>
  roles.filter((role) => !role.implicit && rows.filter((row) => row.role === role.key).length < role.min);

/** The kinds that can fill a role: those it names, those of its categories, those carrying its tags; naming none, any. */
export const kindsAdmitted = (
  role: Pick<ProtocolRoleFragment, "kinds" | "categories" | "tags" | "implicit">,
  search?: string,
): EntityKindFilter => {
  const ways: EntityKindFilter[] = [];
  if (role.kinds.length) ways.push({ ids: role.kinds.map((kind) => kind.id) });
  if (role.categories.length) ways.push({ category: [...role.categories] });
  if (role.tags.length) ways.push({ tags: [...role.tags] });
  if (!ways.length && role.implicit) ways.push({ category: [KindCategory.Reagent] });
  const any = ways.reduceRight<EntityKindFilter | undefined>((rest, way) => (rest ? { ...way, OR: rest } : way), undefined);
  return { ...(search ? { search } : {}), ...(any ? { AND: any } : {}) };
};

export const participantsOf = (protocol: Pick<ProtocolVersionSpecFragment, "roles">, rows: readonly ParticipantRow[]): ParticipantInput[] =>
  rows.map((row) => {
    const parameters = parameterValues(protocol.roles.find((role) => role.key === row.role)?.parameters ?? [], row.parameters);
    const own = {
      ...(row.participant ? { id: row.participant } : {}),
      ...(Object.keys(parameters).length ? { parameters } : {}),
    };
    if (row.mode === "unknown") return { role: row.role, kind: row.kind, ...own };
    if (row.mode === "existing") return { role: row.role, entity: row.entity, ...own };
    const name = row.name?.trim();
    if (!name) throw new Error(`Name the new ${row.role}`);
    return { role: row.role, name, kind: row.kind, partOf: row.partOf || undefined, ...own };
  });

const chips = (type: string, field: string, keys: readonly string[]): RichNode[] =>
  keys.flatMap((key, index) => [{ text: index ? ", " : "" }, { type, [field]: key, children: [{ text: "" }] } as RichNode]);

/**
 * The steps to fill in: the protocol's text without its title (the dialog says it), and what
 * is asked for but not named in them as closing lines, so everything is filled in one way.
 */
export const stepsToFill = (
  document: readonly RichNode[] | undefined,
  asked: { roles: readonly { key: string }[]; parameters: readonly { key: string }[] },
): RichNode[] => {
  const steps = document ? (hasTitle(document) ? document.slice(1) : [...document]) : [];
  const roles = mentionedKeys(steps);
  const values = mentionedParameterKeys(steps);
  const restRoles = asked.roles.map((role) => role.key).filter((key) => !roles.has(key));
  const restValues = asked.parameters.map((spec) => spec.key).filter((key) => !values.has(key));
  return [
    ...steps,
    ...(restRoles.length ? [{ type: "p", children: [{ text: "Taking part: " }, ...chips(ROLE_MENTION, "role", restRoles), { text: "" }] } as RichNode] : []),
    ...(restValues.length ? [{ type: "p", children: [{ text: "Noted: " }, ...chips(PARAMETER_MENTION, "parameter", restValues), { text: "" }] } as RichNode] : []),
  ];
};
