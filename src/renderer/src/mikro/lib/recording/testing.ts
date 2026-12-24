import type { BlockOrder, ClaimKind, Combination, LightRole, SettingsKind } from "@/mikro/api/graphql";
import type { AxisValueLike, SliceLike } from "./axisValue";
import type { BlockLike, RecordingLike, SettingsLike } from "./blocks";

/** Recordings for tests, said as a tree and handed over as the list the server sends. */

type Said = string | number | boolean | AxisValueLike;
type Tree = { block: Omit<BlockLike, "index" | "where"> & Partial<Pick<BlockLike, "where">>; do: Tree[] };

const QUANTITY = /^-?[\d.]+(e-?\d+)? [a-zA-Z]/;
export const value = (said: Said): AxisValueLike => {
  if (typeof said === "number") return { __typename: "ConstantValue", number: said };
  if (typeof said === "boolean") return { __typename: "ConstantValue", flag: said };
  if (typeof said !== "string") return said;
  return QUANTITY.test(said)
    ? { __typename: "ConstantValue", quantity: said }
    : { __typename: "ConstantValue", text: said };
};
export const along = (axis: string, values: Partial<AxisValueLike>): AxisValueLike => ({
  __typename: "ListValue",
  axes: [axis],
  ...values,
});
export const ramp = (axis: string, start: string, to: { stop: string } | { step: string }): AxisValueLike => ({
  __typename: "LinearValue",
  axis,
  start,
  ...to,
});

export const of = (
  kind: `${SettingsKind}`,
  part: string,
  settings: Record<string, Said> = {},
): SettingsLike => ({
  kind: kind as SettingsKind,
  part,
  settings: Object.entries(settings).map(([name, said]) => ({ name, value: value(said) })),
});

type Common = {
  at?: string | AxisValueLike;
  how?: `${BlockOrder}`;
  combined?: `${Combination}`;
};
const common = ({ at, how = "UNKNOWN", combined }: Common) => ({
  at: at === undefined ? null : value(at),
  how: how as BlockOrder,
  combined: combined as Combination | undefined,
});

/** Over axes of the dataset, or `times` over none of them. */
export const loop = (
  over: string[],
  inside: Tree[],
  { every, times, name, ...more }: Common & { every?: string; times?: number; name?: string } = {},
): Tree => ({
  block: {
    __typename: "RecordedLoop",
    ...common(more),
    over: over.map((axis) => ({ axis })),
    every: every === undefined ? null : value(every),
    times,
    name,
  },
  do: inside,
});

export const hold = (
  settings: SettingsLike[],
  { duration, role, ...more }: Common & { duration?: string; role?: `${LightRole}` },
  inside: Tree[] = [],
): Tree => ({
  block: {
    __typename: "RecordedHold",
    ...common(more),
    settings,
    duration: duration === undefined ? null : value(duration),
    role: role as LightRole | undefined,
  },
  do: inside,
});

export const read = (
  part: string | null,
  {
    into = {},
    gives = ["y", "x"],
    duration,
    settings = [],
    at,
  }: {
    into?: Record<string, number>;
    gives?: string[];
    duration?: string;
    settings?: SettingsLike[];
    at?: string | AxisValueLike;
  } = {},
): Tree => ({
  block: {
    __typename: "RecordedRead",
    ...common({ at }),
    part,
    gives,
    settings,
    into: Object.entries(into).map(([axis, start]) => ({ axis, start, stop: start + 1 })),
    duration: duration === undefined ? null : value(duration),
  },
  do: [],
});

export const block = (how: `${BlockOrder}`, inside: Tree[], at?: string, combined?: Common["combined"]): Tree => ({
  block: { __typename: "RecordedGroup", ...common({ how, at, combined }) },
  do: inside,
});

/** How something was gone about: its steps, if any, are only told of. */
export const routine = (
  name: string,
  parts: string[],
  {
    where = [],
    description,
    found = [],
    duration,
    ...more
  }: Common & {
    where?: SliceLike[];
    description?: string;
    found?: SettingsLike[];
    duration?: string;
  } = {},
  steps: Tree[] = [],
): Tree => ({
  block: {
    __typename: "RecordedRoutine",
    ...common(more),
    where,
    name,
    parts,
    description,
    found,
    duration: duration === undefined ? null : value(duration),
  },
  do: steps,
});

const listed = ({ block, do: inside }: Tree, parent: number | null, blocks: BlockLike[]): BlockLike[] => {
  const index = blocks.length;
  blocks.push({ where: [], ...block, index, parent });
  for (const one of inside) listed(one, index, blocks);
  return blocks;
};

export const recording = (
  root: Tree,
  { startedAt, stated = [] }: { startedAt?: string; stated?: [`${ClaimKind}`, string | null, Said][] } = {},
): RecordingLike => ({
  startedAt,
  blocks: listed(root, null, []),
  stated: stated.map(([kind, part, said]) => ({ kind: kind as ClaimKind, part, value: value(said) })),
});
