import { keyOf } from "../entity/parameterKeys";
import { type DetailProtocolFragment, KindCategory, RoleDirection, type SetupNeedInput } from "../../api/graphql";
import { type DeclarationRow, declarationRows, declarationsOf } from "../../forms/entity/ParameterDeclarations";

/** The protocol editor's values, and the input they become. */

/** A kind as a form holds it: sent by id, shown by label. */
export type KindRef = { id: string; key: string; label: string };

export type RoleRow = {
  key: string;
  direction: RoleDirection;
  kinds: KindRef[];
  /** Kind tags it admits besides `kinds`: "antibody" takes any kind tagged so. */
  tags: string[];
  category: KindCategory | "ANY";
  min: string;
  max: string;
  /** (what goes in or through) an event may say only the kind, where nobody knows which one it was. */
  allowUnknown: boolean;
  /** What is noted for each participant filling it: a reagent's volume, its dilution. */
  parameters: DeclarationRow[];
};
/** How long it takes and what it runs on: what a plan of it books. */
export type BookingValues = {
  /** Minutes, as typed; empty for unsaid. */
  durationMinutes: string;
  /** Whether it runs on a setup at all. */
  runsOnSetup: boolean;
  /** The setups it names (ids). */
  setups: string[];
  /** Setup categories it runs on: any setup of one. */
  setupCategories: string[];
};
export const BOOKING_DEFAULTS: BookingValues = { durationMinutes: "", runsOnSetup: false, setups: [], setupCategories: [] };

export type ProtocolValues = { name: string; change: string; roles: RoleRow[]; parameters: DeclarationRow[] } & BookingValues;

/** The entity a new protocol is being written for, so it can be recorded right after: its first role admits that kind. */
export type RecordAfter = { entity: string; kind: KindRef & { category: KindCategory } };

export const kindRefOf = ({ id, key, label }: KindRef): KindRef => ({ id, key, label });

export const blankRole = (over: Partial<RoleRow> = {}): RoleRow => ({ key: "", direction: RoleDirection.Through, kinds: [], tags: [], category: "ANY", min: "1", max: "1", allowUnknown: false, parameters: [], ...over });

export const protocolValuesOf = (protocol?: DetailProtocolFragment | null, recordFor?: RecordAfter): ProtocolValues => ({
  name: protocol?.name ?? "",
  change: "",
  roles: protocol
    ? protocol.roles
        .filter((role) => !role.implicit)
        .map((role) => ({
          key: role.key,
          direction: role.direction,
          kinds: role.kinds.map(({ id, key, label }) => ({ id, key, label })),
          tags: [...role.tags],
          category: role.categories[0] ?? "ANY",
          min: String(role.min),
          max: role.max == null ? "" : String(role.max),
          allowUnknown: role.allowUnknown,
          parameters: declarationRows(role.parameters),
        }))
    : [blankRole({ key: "subject", kinds: recordFor ? [kindRefOf(recordFor.kind)] : [] })],
  parameters: declarationRows(protocol?.parameters),
  ...bookingValuesOf(protocol),
});

export const bookingValuesOf = (protocol?: DetailProtocolFragment | null): BookingValues => ({
  durationMinutes: protocol?.durationMinutes != null ? String(protocol.durationMinutes) : "",
  runsOnSetup: !!protocol?.setupNeed,
  setups: protocol?.setupNeed?.setups.map((setup) => setup.id) ?? [],
  setupCategories: protocol?.setupNeed?.categories ? [...protocol.setupNeed.categories] : [],
});

/** The minutes typed, or null for none (or not a positive number). */
export const durationOf = (typed: string): number | null => {
  const minutes = Number(typed.trim());
  return typed.trim() && Number.isFinite(minutes) && minutes > 0 ? minutes : null;
};

/** What it runs on, as the input says it: null for no setup; neither setups nor categories is any setup. */
export const setupNeedOf = (values: BookingValues): SetupNeedInput | null =>
  values.runsOnSetup ? { setups: [...values.setups], categories: values.setupCategories.map((category) => category.trim()).filter(Boolean) } : null;

export const rolesOf = (rows: RoleRow[]) =>
  rows
    .filter((row) => keyOf(row.key))
    .map((row) => ({
      key: keyOf(row.key),
      direction: row.direction,
      kinds: row.kinds.map((kind) => kind.id),
      tags: row.tags?.length ? row.tags : undefined,
      categories: row.category === "ANY" ? [] : [row.category],
      min: Number(row.min || 0),
      max: row.max === "" ? undefined : Number(row.max),
      // What comes out is new: nothing to be unsure of.
      allowUnknown: (row.allowUnknown && row.direction !== RoleDirection.Out) || undefined,
      parameters: declarationsOf(row.parameters),
    }));

/** How many a role takes, as the three things people mean, else "custom". */
export type CountChoice = "one" | "some" | "any" | "custom";
export const countOf = (row: Pick<RoleRow, "min" | "max">): CountChoice =>
  row.min === "1" && row.max === "1" ? "one" : row.min === "1" && row.max === "" ? "some" : (row.min === "0" || row.min === "") && row.max === "" ? "any" : "custom";
export const COUNT_RANGE: Record<Exclude<CountChoice, "custom">, { min: string; max: string }> = {
  one: { min: "1", max: "1" },
  some: { min: "1", max: "" },
  any: { min: "0", max: "" },
};
