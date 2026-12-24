import type { BlockOrder, ClaimKind, Combination, LightRole, SettingsKind } from "@/mikro/api/graphql";
import type { AxisCoords } from "../coords/axisPath";
import {
  indexIn,
  narrowed,
  allOf,
  valueAt,
  type AxisValueLike,
  type Extent,
  type SliceLike,
} from "./axisValue";
import { convert } from "./units";

/**
 * A recording's blocks, each where it stands, and when each began: mikro's
 * `recordkit/blocks.py`, worked out here. A loop repeats what is in it, a hold
 * keeps settings meanwhile, a read is a detector making data. A routine only tells
 * how something was gone about: nothing in it counts as held or read.
 */

type Value = AxisValueLike | null;

export type SettingsLike = {
  part: string;
  kind: SettingsKind;
  settings: readonly { name: string; value: AxisValueLike }[];
};

/** Any member of `RecordedBlock`, told apart by `__typename`. */
export type BlockLike = {
  __typename?: string;
  index: number;
  parent?: number | null;
  where: readonly SliceLike[];
  at?: Value;
  // RecordedLoop, RecordedHold, RecordedGroup
  how?: BlockOrder;
  /** How the reads in it that made the same data became one value. */
  combined?: Combination | null;
  // RecordedLoop
  over?: readonly SliceLike[];
  name?: string | null;
  times?: number | null;
  every?: Value;
  starts?: Value;
  ordered?: boolean;
  // RecordedHold, RecordedRead
  settings?: readonly SettingsLike[];
  duration?: Value;
  role?: LightRole | null;
  // RecordedRead
  part?: string | null;
  gives?: readonly string[];
  into?: readonly SliceLike[];
  measuredAt?: Value;
  // RecordedRoutine
  parts?: readonly string[];
  description?: string | null;
  found?: readonly SettingsLike[];
};

export type RecordingLike = {
  startedAt?: string | null;
  endedAt?: string | null;
  blocks: readonly BlockLike[];
  stated: readonly { kind: ClaimKind; name?: string | null; part?: string | null; value: AxisValueLike }[];
};

export type Placed = {
  block: BlockLike;
  parent: Placed | null;
  inside: Placed[];
  /** What is around it runs over these positions, less those its `where` leaves out. */
  around: Extent;
  /** What its own values and those in it run over: a loop adds its own. */
  extent: Extent;
  /** The axes, and named loops, repeated around it or by it. */
  looped: ReadonlySet<string>;
};

export const isLoop = ({ block }: Placed): boolean => block.__typename === "RecordedLoop";
export const isHold = ({ block }: Placed): boolean => block.__typename === "RecordedHold";
export const isRead = ({ block }: Placed): boolean => block.__typename === "RecordedRead";
export const isRoutine = ({ block }: Placed): boolean => block.__typename === "RecordedRoutine";
const isKnown = (placed: Placed): boolean =>
  isLoop(placed) ||
  isHold(placed) ||
  isRead(placed) ||
  isRoutine(placed) ||
  placed.block.__typename === "RecordedGroup";

/** Whether there is a block in it that this version has no words for. */
export const hasUnknown = (placed: readonly Placed[]): boolean => placed.some((one) => !isKnown(one));

/** Every block, as listed: each after what it is in. */
export const place = (blocks: readonly BlockLike[], dataset: Extent): Placed[] => {
  const byIndex = new Map<number, Placed>();
  return [...blocks]
    .sort((a, b) => a.index - b.index)
    .map((block) => {
      const parent = block.parent == null ? null : (byIndex.get(block.parent) ?? null);
      const around = narrowed(parent?.extent ?? dataset, block.where);
      const looped = parent?.looped ?? new Set<string>();
      const here: Placed = { block, parent, inside: [], around, extent: around, looped };
      if (isLoop(here)) {
        const over = block.over ?? [];
        here.extent = narrowed(around, over);
        if (block.name != null && block.times != null) {
          here.extent = { ...around, [block.name]: allOf(block.times) };
        }
        const axes = block.name != null ? [block.name] : over.map((one) => one.axis);
        here.looped = new Set([...looped, ...axes]);
      } else if (isRead(here)) here.extent = narrowed(around, block.into ?? []);
      parent?.inside.push(here);
      byIndex.set(block.index, here);
      return here;
    });
};

/** Itself and everything in it, as listed. */
export const walk = (here: Placed): Placed[] => [here, ...here.inside.flatMap(walk)];

/** What is around it, the nearest first. */
export const up = (here: Placed): Placed[] =>
  here.parent ? [here.parent, ...up(here.parent)] : [];

/** Itself and what is in it, less the routines. */
export const recordedIn = (here: Placed): Placed[] =>
  isRoutine(here) ? [] : [here, ...here.inside.flatMap(recordedIn)];

/** Whether it is only told of: a routine, or a step of one. */
export const isTold = (here: Placed): boolean => isRoutine(here) || up(here).some(isRoutine);

/** Whether a position is one it ran for. */
export const isThere = (here: Placed, position: AxisCoords): boolean =>
  Object.entries(position).every(
    ([axis, index]) => !here.extent[axis] || indexIn(here.extent[axis], index) >= 0,
  );

// ---- Times, in seconds ----

const secondsOf = (value: AxisValueLike, position: AxisCoords, extent: Extent): number | null => {
  const { scalar } = valueAt(value, position, extent);
  return scalar && "number" in scalar ? convert(scalar.number, scalar.unit, "second") : null;
};

/** How long a hold, a read or a routine took. */
export const lasted = ({ block, extent }: Placed, position: AxisCoords): number | null =>
  block.duration ? secondsOf(block.duration, position, extent) : null;

/** From one turn of a loop to the next: its repetition time. */
export const turnLength = ({ block, extent }: Placed, position: AxisCoords): number | null =>
  block.every ? secondsOf(block.every, position, extent) : null;

/** The axes a value changes along. */
const follows = (value: AxisValueLike): string[] => [
  ...(value.axis != null ? [value.axis] : []),
  ...(value.axes ?? []),
  ...(value.values ?? []).flatMap(follows),
  ...(value.pieces ?? []).flatMap((piece) => [
    ...piece.where.map((range) => range.axis),
    ...follows(piece.value),
  ]),
];

/** Turns whose lengths differ are looked at one by one. Past this many, nobody is told. */
const MOST_ADDED = 10_000;

/** How long after a loop's start its turn at a position began. Of anything else: at once. */
const turnOf = (here: Placed, position: AxisCoords, last: boolean): number | null => {
  if (!isLoop(here)) return 0;
  const { block: loop, extent } = here;
  const over = loop.over ?? [];
  const axes = over.length > 0 ? over.map((one) => one.axis) : loop.name != null ? [loop.name] : [];
  let there = position;
  let turn = 0;
  if (over.length === 0) {
    if (loop.times == null && last) return null;
    turn = last && loop.times ? loop.times - 1 : 0;
    if (loop.name != null) {
      turn = position[loop.name] ?? turn;
      there = { ...position, [loop.name]: turn };
    }
  } else {
    for (const axis of axes) {
      const covered = extent[axis];
      const index = covered && position[axis] !== undefined ? indexIn(covered, position[axis]) : -1;
      if (index < 0) return null;
      turn = turn * covered.length + index;
    }
  }
  if (loop.starts) return secondsOf(loop.starts, there, extent);
  if (turn === 0 && loop.ordered !== false) return 0;
  const { every } = loop;
  if (!every) return null;
  if (!follows(every).some((axis) => axes.includes(axis))) {
    const each = secondsOf(every, there, extent);
    return each === null ? null : turn * each;
  }
  if (turn > MOST_ADDED) return null;
  let total = 0;
  for (let before = 0; before < turn; before += 1) {
    const at: Record<string, number> = { ...there };
    let rest = before;
    for (const axis of [...axes].reverse()) {
      const { first, step, length } = extent[axis];
      at[axis] = first + step * (rest % length);
      rest = Math.floor(rest / length);
    }
    const each = secondsOf(every, at, extent);
    if (each === null) return null;
    total += each;
  }
  return total;
};

/** Whether it began with what is around it. */
const isFirst = (here: Placed): boolean => {
  const { parent } = here;
  if (!parent || parent.inside.length === 1) return true;
  const how = parent.block.how ?? "UNKNOWN";
  return how === "TOGETHER" || (how === "IN_TURN" && parent.inside[0] === here);
};

export type Timing = {
  /** Of a loop the data does not show, its last turn: else the first. */
  last?: boolean;
  /** Counted from the start of a turn of this block around it: else from the recording's. */
  since?: Placed | null;
  /** The `at` of what has a duration says its middle, as of an MR sequence. */
  centred?: boolean;
};

/** When a block began, in seconds. Null: nobody said, or the position leaves out an axis it needs. */
export const began = (here: Placed, position: AxisCoords, timing: Timing = {}): number | null => {
  const { block, parent } = here;
  const { since = null, last = false, centred = false } = timing;
  if (!since && isRead(here) && block.measuredAt) {
    return secondsOf(block.measuredAt, position, here.extent);
  }
  let offset: number | null;
  if (block.at) {
    offset = secondsOf(block.at, position, here.around);
    if (offset !== null && centred && (isHold(here) || isRead(here))) {
      offset -= (lasted(here, position) ?? 0) / 2;
    }
    // That a routine is listed first does not say when it began.
  } else offset = isFirst(here) && !isRoutine(here) ? 0 : null;
  if (offset === null || !parent || parent === since) return offset;
  const around = began(parent, position, timing);
  const turn = around === null ? null : turnOf(parent, position, last);
  return around === null || turn === null ? null : around + turn + offset;
};
