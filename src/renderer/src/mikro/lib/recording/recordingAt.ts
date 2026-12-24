import type { ClaimKind, Combination, KnownBy, SettingsKind } from "@/mikro/api/graphql";
import type { AxisCoords } from "../coords/axisPath";
import { extentOf, indexIn, valueAt, type Extent, type Scalar, type ValueAnswer } from "./axisValue";
import {
  hasUnknown,
  isLoop,
  isRead,
  isRoutine,
  isThere,
  isTold,
  place,
  recordedIn,
  up,
  type Placed,
  type RecordingLike,
} from "./blocks";
import { isInEffect, readoutsAt, type HeldPart, type Readout, type Relation } from "./reading";
import { recordedParts, type RecordedWithLike } from "./recorded";
import { merged, standingsFor, textOf, type Said, type Standing } from "./route";
import { shortNumber, unitSymbol } from "./units";

/**
 * Everything a dataset's recording says at one position: per read that made it,
 * when that was, what was held meanwhile and what the machine stated. Pure, and
 * off a recording fetched once (`GetDatasetRecording`).
 */

export type RecordedLike = {
  axisNames: readonly string[];
  shape: readonly number[];
  recordedWith?: RecordedWithLike | null;
  recording?: RecordingLike | null;
};

export type Lookup = NonNullable<ValueAnswer["lookup"]>;

/** What was read out of lookup arrays so far. Null: read, and there is none. */
export type HeldNumbers = ReadonlyMap<string, number | null | "failed">;

export const lookupKey = ({ dataset, at }: Lookup): string =>
  `${dataset}|${Object.keys(at)
    .sort()
    .map((axis) => `${axis}=${at[axis]}`)
    .join(",")}`;

/** `failed`: it is in an array that could not be read, which is not the same as unknown. */
export type Answer = ValueAnswer & { failed?: boolean };
export type SettingReading = { name: string; answer: Answer };

/** One part, as one block held it. */
export type PartReading = {
  id: string;
  kind: SettingsKind;
  /** The part as `recordedWith` calls it. */
  name: string;
  relation: Relation;
  /** What its light was for. */
  role: string | null;
  duration: Answer | null;
  /** Empty: only that it was used. */
  settings: SettingReading[];
};

/** Something the machine says of its own doing: a dose, an angle at the sample. */
export type Statement = SettingReading & {
  kind: ClaimKind;
  part: string | null;
  /** That part's name. */
  about: string | null;
};

/** Several reads that became one value: how many, where that was said. */
export type Combined = { how: Combination; of: number | null };

/** How something was gone about, as the recording tells it: nothing here is how a part was set. */
export type RoutineReading = {
  block: number;
  name: string;
  /** What took part, by name. */
  parts: string[];
  description: string | null;
  duration: Answer | null;
  /** What it came up with. */
  found: { part: string; settings: SettingReading[] }[];
  /** It did not run for this position: the last time was this many earlier along an axis. */
  earlier: { axis: string; count: number } | null;
  /** Axes left open along which it ran for only some positions. */
  needs: string[];
};

export type PositionReading = {
  /** Null: the recording has no reads, only what there was. */
  readout: Readout | null;
  /** Who recorded it, by name. Null: nobody said. */
  recordedBy: string | null;
  /** Null: nobody said, or it depends on an axis left open. */
  start: Date | null;
  duration: Answer | null;
  /** How many readouts there were, over loops the data does not show that do not say what became of them. */
  repeats: number;
  /** What became of the others, the first combined first. */
  combined: Combined[];
  parts: PartReading[];
  routines: RoutineReading[];
  stated: Statement[];
  /** What was not used there, by name: dark, out of the beam, or not what recorded it. */
  unused: string[];
  /** What was so during the read, of parts that were not used too. */
  said: Said;
  /** The same, and where nothing was held then, what was held before or after. */
  ever: Said;
  standings: ReadonlyMap<string, Standing>;
  lightWasFor: ReadonlyMap<string, string>;
  /** Numbers still to be read out of an array: only of what is shown. */
  pending: Lookup[];
};

const IN_BEAM = "in_beam";

type Prepared = { extent: Extent; placed: Placed[] };
const prepared = new WeakMap<RecordedLike, Prepared>();

/** A dataset's blocks where they stand: the same for every position, so done once. */
export const preparedOf = (dataset: RecordedLike): Prepared => {
  const known = prepared.get(dataset);
  if (known) return known;
  const extent = extentOf(dataset);
  const made = { extent, placed: place(dataset.recording?.blocks ?? [], extent) };
  prepared.set(dataset, made);
  return made;
};

/** Whether the recording says something this version has no words for. */
export const saysMore = (dataset: RecordedLike): boolean => hasUnknown(preparedOf(dataset).placed);

/** Of an MR sequence's pulses and echoes, `at` says the middle. */
export const isCentred = ({ recordedWith }: RecordedLike): boolean => recordedWith?.mr != null;

/** The pieces in slots that were not the one in the beam. */
const elsewhere = (dataset: RecordedLike, said: Said): Set<string> => {
  const away = new Set<string>();
  for (const { id, slots } of dataset.recordedWith?.lightPath?.elements ?? []) {
    const slot = textOf(said.get(id)?.get("slot"));
    if (slot === null) continue;
    for (const one of slots ?? []) if (one.holds && one.name !== slot) away.add(one.holds.id);
  }
  return away;
};

/** What listened during a read. Of an MR sequence that is the coil of its step. Null: nobody said. */
const listenerOf = ({ recordedWith }: RecordedLike, part: string | null): string | null => {
  const step = recordedWith?.mr?.sequence?.steps.find((one) => one.id === part);
  return step ? (step.component ?? null) : part;
};

const pendingOf = (said: readonly SettingReading[], duration: Answer | null = null): Lookup[] =>
  [...said.map((one) => one.answer), duration].flatMap((answer) =>
    answer?.lookup ? [answer.lookup] : [],
  );

const NOTHING_READ: PositionReading = {
  readout: null,
  recordedBy: null,
  start: null,
  duration: null,
  repeats: 1,
  combined: [],
  parts: [],
  routines: [],
  stated: [],
  unused: [],
  said: new Map(),
  ever: new Map(),
  standings: new Map(),
  lightWasFor: new Map(),
  pending: [],
};

/**
 * The position a routine last ran for: this one, or an earlier one along the one
 * axis it skips some of. An autofocus every fifth frame still set the four after it.
 */
const lastRun = (here: Placed, position: AxisCoords, dataset: Extent) => {
  if (isThere(here, position)) return { position, earlier: null };
  const skipped = Object.keys(position).filter(
    (axis) => here.extent[axis] && indexIn(here.extent[axis], position[axis]) < 0,
  );
  const [axis] = skipped;
  const loop = up(here).find((one) => isLoop(one) && one.block.over?.some((over) => over.axis === axis));
  if (skipped.length > 1 || !loop || loop.block.ordered === false) return null;
  for (let index = position[axis] - 1; index >= (dataset[axis]?.first ?? 0); index -= 1) {
    if (indexIn(here.extent[axis], index) >= 0) {
      return {
        position: { ...position, [axis]: index },
        earlier: { axis, count: position[axis] - index },
      };
    }
  }
  return null;
};

export const recordingAt = (
  dataset: RecordedLike,
  position: AxisCoords,
  held: HeldNumbers = new Map(),
): PositionReading[] => {
  const { extent, placed } = preparedOf(dataset);
  const read = (answer: ValueAnswer): Answer => {
    if (!answer.lookup) return answer;
    const number = held.get(lookupKey(answer.lookup));
    if (number === undefined) return answer;
    if (number === "failed") return { ...answer, lookup: null, failed: true };
    const scalar = number === null ? null : { number, unit: answer.lookup.unit };
    return { ...answer, lookup: null, scalar };
  };

  const recorded = recordedParts(dataset.recordedWith);
  const names = new Map(recorded.map(({ id, name }) => [id, name]));
  const nameOf = (id: string) => names.get(id) ?? id;
  // As they were met or played, which is how `recordedWith` lists them.
  const order = new Map(recorded.map(({ id }, index) => [id, index]));
  const began = Date.parse(dataset.recording?.startedAt ?? "");

  const stated = (dataset.recording?.stated ?? []).map((claim): Statement => ({
    kind: claim.kind,
    name: claim.name || claim.kind.toLowerCase(),
    part: claim.part ?? null,
    about: claim.part ? nameOf(claim.part) : null,
    answer: read(valueAt(claim.value, position, extent)),
  }));

  const routines = placed.flatMap((here): RoutineReading[] => {
    if (!isRoutine(here) || up(here).some(isRoutine)) return [];
    const ran = lastRun(here, position, extent);
    if (!ran) return [];
    const { block } = here;
    const answer = (value: Parameters<typeof valueAt>[0]) =>
      read(valueAt(value, ran.position, here.extent));
    return [
      {
        block: block.index,
        name: block.name ?? "Routine",
        parts: (block.parts ?? []).map(nameOf),
        description: block.description || null,
        duration: block.duration ? answer(block.duration) : null,
        found: (block.found ?? []).map((one) => ({
          part: nameOf(one.part),
          settings: one.settings.map(({ name, value }) => ({ name, answer: answer(value) })),
        })),
        earlier: ran.earlier,
        needs: Object.keys(extent).filter(
          (axis) => position[axis] === undefined && here.extent[axis].length !== extent[axis].length,
        ),
      },
    ];
  });
  const toldPending = routines.flatMap(({ found, duration }) => [
    ...found.flatMap((one) => pendingOf(one.settings)),
    ...pendingOf([], duration),
  ]);

  if (!placed.some((one) => isRead(one) && !isTold(one))) {
    return [{ ...NOTHING_READ, routines, stated, pending: [...pendingOf(stated), ...toldPending] }];
  }

  return readoutsAt(placed, position, extent, isCentred(dataset)).map((found) => {
    const all = found.held.map((one): HeldPart => ({
      ...one,
      settings: new Map([...one.settings].map(([name, answer]) => [name, read(answer)])),
    }));
    const readout = { ...found, held: all };
    const { said, standings, roles } = standingsFor(placed, readout);
    const away = elsewhere(dataset, said);

    const unused = new Set<string>();
    for (const [id, one] of standings) if (one.gave === false || one.inBeam === false) unused.add(id);
    const detector = listenerOf(dataset, found.part);
    if (detector !== null) {
      for (const { id, listens } of recorded) if (listens && id !== detector) unused.add(id);
    }

    // As they were told: the level a cell was held at, then the steps away from it.
    const told = [...all].sort((a, b) => a.block - b.block);
    const parts = told.flatMap((one): PartReading[] => {
      if (away.has(one.part) || (isInEffect(one) && unused.has(one.part))) return [];
      const settings = [...one.settings]
        // That it was in the beam goes without saying, unless it depends.
        .filter(([name, answer]) => name !== IN_BEAM || answer.needs.length > 0)
        .map(([name, answer]) => ({ name, answer }));
      if (settings.length === 0 && one.settings.size > 0) return [];
      return [
        {
          id: one.part,
          kind: one.kind,
          name: nameOf(one.part),
          relation: one.relation,
          role: one.role,
          duration: one.duration && read(one.duration),
          settings,
        },
      ];
    });
    const place = (id: string) => order.get(id) ?? order.size;
    parts.sort((a, b) => place(a.id) - place(b.id));

    const duration = found.duration && read(found.duration);
    const hidden = up(found.read).filter(
      (one) => !isLoop(one) || position[one.block.name ?? ""] === undefined,
    );
    return {
      readout,
      recordedBy: found.part === null ? null : nameOf(detector ?? found.part),
      start:
        found.start === null || Number.isNaN(began) ? null : new Date(began + found.start * 1000),
      duration,
      repeats: hidden
        .filter(({ block }) => !block.combined)
        .reduce((product, { block }) => product * (block.times ?? 1), 1),
      combined: hidden.flatMap((one) => {
        const { combined: how, times } = one.block;
        if (!how) return [];
        if (isLoop(one)) return [{ how, of: times ?? null }];
        const reads = recordedIn(one).filter(isRead).length;
        return [{ how, of: reads > 1 ? reads : null }];
      }),
      parts,
      routines,
      stated,
      // What had its turn before or after is listed with that.
      unused: [...unused]
        .filter((id) => !away.has(id) && !parts.some((part) => part.id === id))
        .map(nameOf),
      said,
      ever: merged([...all.filter(isInEffect), ...all.filter((one) => !isInEffect(one))]),
      standings,
      lightWasFor: roles,
      pending: [
        ...pendingOf(stated),
        ...toldPending,
        ...parts.flatMap((part) => pendingOf(part.settings, part.duration)),
        ...pendingOf([], duration),
      ],
    };
  });
};

/** Stated as a share of one, read as a percentage. */
const SHARES: ReadonlySet<string> = new Set(["humidity", "co2", "transmission"]);

export const scalarText = (scalar: Scalar, name?: string): string => {
  if ("text" in scalar) return scalar.text;
  if ("flag" in scalar) return scalar.flag ? "on" : "off";
  if (scalar.unit === null) {
    return name && SHARES.has(name)
      ? `${shortNumber(scalar.number * 100)} %`
      : shortNumber(scalar.number);
  }
  const unit = unitSymbol(scalar.unit);
  return `${shortNumber(scalar.number)}${unit === "°" ? "" : " "}${unit}`;
};

/** What a panel prints for a setting: its value, or why there is none. */
export const answerText = ({ name, answer }: SettingReading): string => {
  if (answer.scalar) return scalarText(answer.scalar, name);
  if (answer.needs.length > 0) return `varies along ${answer.needs.join(", ")}`;
  if (answer.failed) return "could not be read";
  return answer.lookup ? "…" : "not known";
};

export const settingName = (name: string): string => name.replaceAll("_", " ");

const KNOWN_BY: Record<KnownBy, string> = {
  SET: "set",
  MEASURED: "measured",
  ASSUMED: "assumed",
};
export const knownByText = (knownBy: KnownBy): string => KNOWN_BY[knownBy];

const COMBINATIONS: Record<Combination, string> = {
  SUM: "added up",
  MEAN: "averaged",
  MAX: "only the largest kept",
  ROOT_SUM_OF_SQUARES: "combined as the root of their squares",
  RECONSTRUCTED: "solved into the image",
};

/** What became of the reads at a position: "2 added up, 8 averaged". */
export const combinedText = (combined: readonly Combined[]): string =>
  combined.map(({ how, of }) => `${of === null ? "" : `${of} `}${COMBINATIONS[how]}`).join(", ");

/** Where a routine ran, if not for all of what is shown: "2 earlier along t". */
export const ranText = ({ earlier, needs }: RoutineReading): string | null => {
  if (earlier) return `${earlier.count} earlier along ${earlier.axis}`;
  return needs.length > 0 ? `only for some of ${needs.join(", ")}` : null;
};

const TIMES: [number, string][] = [
  [1, "s"],
  [1e-3, "ms"],
  [1e-6, "µs"],
  [1e-9, "ns"],
  [1e-12, "ps"],
  [1e-15, "fs"],
];

/** Some seconds, in the unit they are said in: 0.0025 is "2.5 ms". */
export const secondsText = (seconds: number): string => {
  const size = Math.abs(seconds);
  const [scale, unit] =
    TIMES.find(([one]) => size >= one * (1 - 1e-9)) ?? (size === 0 ? TIMES[0] : TIMES[TIMES.length - 1]);
  return `${shortNumber(seconds / scale)} ${unit}`;
};
