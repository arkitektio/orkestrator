import { keyOf } from "../entity/parameterKeys";
import { type DetailProtocolFragment, KindCategory, RoleDirection } from "../../api/graphql";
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
  /** What is noted for each participant filling it: a reagent's volume, its dilution. */
  parameters: DeclarationRow[];
};
export type ProtocolValues = { name: string; change: string; roles: RoleRow[]; parameters: DeclarationRow[] };

/** The entity a new protocol is being written for, so it can be recorded right after: its first role admits that kind. */
export type RecordAfter = { entity: string; kind: KindRef & { category: KindCategory } };

export const kindRefOf = ({ id, key, label }: KindRef): KindRef => ({ id, key, label });

export const blankRole = (over: Partial<RoleRow> = {}): RoleRow => ({ key: "", direction: RoleDirection.ActedOn, kinds: [], tags: [], category: "ANY", min: "1", max: "1", parameters: [], ...over });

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
          parameters: declarationRows(role.parameters),
        }))
    : [blankRole({ key: "subject", kinds: recordFor ? [kindRefOf(recordFor.kind)] : [] })],
  parameters: declarationRows(protocol?.parameters),
});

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
