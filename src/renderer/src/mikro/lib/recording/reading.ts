import type { LightRole, SettingsKind } from "@/mikro/api/graphql";
import type { AxisCoords } from "../coords/axisPath";
import { indexIn, valueAt, type Extent, type ValueAnswer } from "./axisValue";
import {
  began,
  isHold,
  isLoop,
  isRead,
  isThere,
  isTold,
  lasted,
  recordedIn,
  up,
  type Placed,
  type SettingsLike,
} from "./blocks";

/**
 * What was so when one position was recorded: mikro's `recordkit/reading.py`,
 * worked out here. It starts at the read that made the position and looks
 * outward, at what was held around it, together with it, before and after.
 * `reading.test.ts` holds it to answers the server gave.
 */

/** How a held setting stands to a read: the server's `HeldRelation`. */
export type Relation = "AROUND" | "TOGETHER" | "PARALLEL" | "BEFORE" | "AFTER" | "UNKNOWN";

const IN_EFFECT: ReadonlySet<Relation> = new Set(["AROUND", "TOGETHER", "UNKNOWN"]);
/** Whether it was so during the read. */
export const isInEffect = ({ relation }: { relation: Relation }): boolean => IN_EFFECT.has(relation);

/** One part's settings, as one block held them. */
export type HeldPart = {
  block: number;
  part: string;
  kind: SettingsKind;
  relation: Relation;
  /** It says that a source was on. */
  givesLight: boolean;
  /** Less those a block inside it held differently for the whole read. */
  settings: Map<string, ValueAnswer>;
  role: LightRole | null;
  duration: ValueAnswer | null;
};

/** One read that made a position. */
export type Readout = {
  read: Placed;
  part: string | null;
  held: HeldPart[];
  /** In seconds from the recording's start: its first turn's beginning, its last one's end. */
  start: number | null;
  end: number | null;
  duration: ValueAnswer | null;
  /** Axes left open along which this read made only some positions. */
  needs: string[];
  /** Axes nobody says how it went through. */
  unsaid: string[];
};

const SOURCES: ReadonlySet<string> = new Set(["LASER", "LAMP"]);

/** Whether settings say that a source was on: by what it gave, or by saying nothing else. */
export const givesLight = ({ kind, settings }: SettingsLike): boolean =>
  SOURCES.has(kind) &&
  (settings.length === 0 || settings.some(({ name }) => name === "power" || name === "intensity"));

const durationOf = ({ block, extent }: Placed, position: AxisCoords): ValueAnswer | null =>
  block.duration ? valueAt(block.duration, position, extent) : null;

const partsOf = (here: Placed, position: AxisCoords, relation: Relation): HeldPart[] =>
  (here.block.settings ?? []).map((one) => ({
    block: here.block.index,
    part: one.part,
    kind: one.kind,
    relation,
    givesLight: givesLight(one),
    settings: new Map(
      one.settings.map(({ name, value }) => [name, valueAt(value, position, here.extent)]),
    ),
    role: here.block.role ?? null,
    duration: isHold(here) ? durationOf(here, position) : null,
  }));

/** Whether a loop lies between, one without a name included. */
const hiddenBetween = (here: Placed, outer: Placed): boolean => {
  for (const one of up(here)) {
    if (one === outer) return false;
    if (isLoop(one)) return true;
  }
  return false;
};

/** How two stand that run side by side, one of them repeating: by their times. */
const byTime = (
  hold: Placed,
  read: Placed,
  outer: Placed,
  position: AxisCoords,
  centred: boolean,
): Relation => {
  if (hiddenBetween(hold, outer)) return "PARALLEL";
  const spans: [number, number][] = [];
  for (const one of [hold, read]) {
    const start = began(one, position, { since: outer, centred });
    const end = began(one, position, { last: true, since: outer, centred });
    const lasting = lasted(one, position);
    if (start === null || end === null || lasting === null) return "PARALLEL";
    spans.push([start, end + lasting]);
  }
  const [[start, end], [readStart, readEnd]] = spans;
  if (end <= readStart) return "BEFORE";
  return readEnd <= start ? "AFTER" : "TOGETHER";
};

/** What was held in a block next to the one the read is in. */
const beside = (
  sibling: Placed,
  inner: Placed,
  outer: Placed,
  position: AxisCoords,
  read: Placed,
  looped: boolean,
  centred: boolean,
): HeldPart[] => {
  const how = outer.block.how ?? "UNKNOWN";
  const everything = recordedIn(sibling);
  // It made other data, and what it held was for that.
  if (how !== "TOGETHER" && everything.some(isRead)) return [];
  // The innermost first, as around a read.
  return everything.reverse().flatMap((here) => {
    if (!isHold(here)) return [];
    // Another loop over the same axis is at a turn of its own.
    const there = Object.fromEntries(
      Object.entries(position).filter(
        ([axis, index]) =>
          !here.looped.has(axis) ||
          outer.looped.has(axis) ||
          (here.extent[axis] !== undefined && indexIn(here.extent[axis], index) >= 0),
      ),
    );
    if (!isThere(here, there)) return [];
    let relation: Relation;
    if (how === "IN_TURN") {
      relation = outer.inside.indexOf(sibling) < outer.inside.indexOf(inner) ? "BEFORE" : "AFTER";
    } else if (how === "UNKNOWN") relation = "UNKNOWN";
    else if (looped || hiddenBetween(here, outer)) {
      relation = byTime(here, read, outer, position, centred);
    } else relation = "TOGETHER";
    return partsOf(here, there, relation);
  });
};

/** What was held for a read, the closest to it first. */
const heldFor = (read: Placed, position: AxisCoords, centred: boolean): HeldPart[] => {
  const held = partsOf(read, position, "AROUND");
  let inner = read;
  let looped = false;
  for (const outer of up(read)) {
    for (const sibling of outer.inside) {
      if (sibling !== inner) {
        held.push(...beside(sibling, inner, outer, position, read, looped, centred));
      }
    }
    if (isHold(outer)) held.push(...partsOf(outer, position, "AROUND"));
    inner = outer;
    looped ||= isLoop(outer);
  }
  return held;
};

/**
 * Of a setting held by blocks around the read, the innermost. What only ran
 * beside the read overrules nothing: steps in turn all stay, and so does the
 * level they stepped away from.
 */
const closest = (held: readonly HeldPart[], around: Around): HeldPart[] => {
  const over = new Map<string, Set<number>>();
  return held.flatMap((one) => {
    if (!isInEffect(one)) return [one];
    const own = [...one.settings].filter(([name]) => !over.get(`${one.part}|${name}`)?.has(one.block));
    if (one.relation === "AROUND") {
      for (const [name] of own) {
        const key = `${one.part}|${name}`;
        over.set(key, new Set([...(over.get(key) ?? []), ...(around.get(one.block) ?? [])]));
      }
    }
    if (one.settings.size > 0 && own.length === 0) return [];
    return [{ ...one, settings: new Map(own) }];
  });
};

/** The blocks around each block. */
type Around = ReadonlyMap<number, readonly number[]>;

/** Every read that made a position, and what was held for it. */
export const readoutsAt = (
  placed: readonly Placed[],
  position: AxisCoords,
  dataset: Extent,
  centred = false,
): Readout[] => {
  const around: Around = new Map(
    placed.map((one) => [one.block.index, up(one).map((outer) => outer.block.index)]),
  );
  return placed
    .filter((one) => isRead(one) && !isTold(one) && isThere(one, position))
    .map((read) => {
      const { block, extent } = read;
      const last = began(read, position, { last: true, centred });
      const lasting = lasted(read, position);
      const told = new Set([
        ...read.looped,
        ...(block.gives ?? []),
        ...(block.into ?? []).map((one) => one.axis),
      ]);
      return {
        read,
        part: block.part ?? null,
        held: closest(heldFor(read, position, centred), around),
        start: began(read, position, { centred }),
        end: last === null || lasting === null ? null : last + lasting,
        duration: durationOf(read, position),
        needs: Object.keys(dataset).filter(
          (axis) => position[axis] === undefined && extent[axis].length !== dataset[axis].length,
        ),
        unsaid: Object.keys(dataset).filter((axis) => dataset[axis].length > 1 && !told.has(axis)),
      };
    });
};
