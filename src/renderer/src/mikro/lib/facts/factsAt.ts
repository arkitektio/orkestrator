import { FactKind, type KnownBy } from "@/mikro/api/graphql";
import type { AxisCoords } from "../coords/axisPath";
import { convert, shortNumber, unitSymbol } from "./factUnits";
import {
  extentOf,
  factValueAt,
  type FactAnswer,
  type FactScalar,
  type FactValueLike,
} from "./factValue";

/**
 * Everything a dataset's facts say at one position: what the data there is
 * called, when it was acquired and how each part was set. Pure, and off facts
 * fetched once (`GetDatasetFacts`).
 */

type PieceLike = { id: string; label?: string | null; kind: string };

export type FactsLike = {
  axisNames: readonly string[];
  shape: readonly number[];
  facts: readonly {
    kind: FactKind;
    part?: string | null;
    settings: readonly { name: string; value: FactValueLike }[];
  }[];
  recording?: {
    lightPath?: {
      elements: readonly (PieceLike & {
        active?: PieceLike | null;
        holds?: PieceLike | null;
        slots?: readonly { name: string; holds?: PieceLike | null }[] | null;
      })[];
    } | null;
  } | null;
};

export type Lookup = NonNullable<FactAnswer["lookup"]>;

/** What was read out of lookup arrays so far. Null: read, and there is none. */
export type HeldNumbers = ReadonlyMap<string, number | null | "failed">;

export const lookupKey = ({ dataset, at }: Lookup): string =>
  `${dataset}|${Object.keys(at)
    .sort()
    .map((axis) => `${axis}=${at[axis]}`)
    .join(",")}`;

/** `failed`: it is in an array that could not be read, which is not the same as unknown. */
export type Answer = FactAnswer & { failed?: boolean };
export type SettingReading = { name: string; answer: Answer };

export type PartReading = {
  id: string;
  kind: FactKind;
  /** The part as the recording calls it. */
  name: string;
  settings: SettingReading[];
};

export type Acquired = {
  /** Null: the delay is not known there, or depends on an axis nobody said. */
  start: Date | null;
  /** How long after the first of the dataset. Null: nobody said it differs. */
  delay: Answer | null;
  lasting: Answer | null;
};

export type PositionReading = {
  label: string | null;
  acquired: Acquired | null;
  parts: PartReading[];
  /** What the light there did not come from, pass or reach, by name. */
  unused: string[];
  /** Numbers still to be read out of an array: only of what is shown. */
  pending: Lookup[];
};

const IN_BEAM = "in_beam";
const ON = "on";
const SLOT = "slot";
const DETECTORS: ReadonlySet<string> = new Set([FactKind.Detector, FactKind.Ccd]);

const textOf = (answer: Answer | undefined): string | null =>
  answer?.scalar && "text" in answer.scalar ? answer.scalar.text : null;

const isOff = (answer: Answer | undefined): boolean =>
  answer?.scalar != null && "flag" in answer.scalar && !answer.scalar.flag;

const milliseconds = (scalar: FactScalar | null): number | null =>
  scalar && "number" in scalar ? convert(scalar.number, scalar.unit, "millisecond", true) : null;

const acquiredOf = (said: ReadonlyMap<string, Answer>): Acquired => {
  const start = Date.parse(textOf(said.get("start")) ?? "");
  const delay = said.get("delay");
  const later = delay ? milliseconds(delay.scalar) : 0;
  return {
    start: later === null || Number.isNaN(start) ? null : new Date(start + later),
    delay: delay ?? null,
    lasting: said.get("lasting") ?? null,
  };
};

export const factsAt = (
  dataset: FactsLike,
  position: AxisCoords,
  held: HeldNumbers = new Map(),
): PositionReading => {
  const extent = extentOf(dataset);
  const read = (value: FactValueLike): Answer => {
    const answer = factValueAt(value, position, extent);
    if (!answer.lookup) return answer;
    const number = held.get(lookupKey(answer.lookup));
    if (number === undefined) return answer;
    if (number === "failed") return { ...answer, lookup: null, failed: true };
    const scalar = number === null ? null : { number, unit: answer.lookup.unit };
    return { ...answer, lookup: null, scalar };
  };

  const byFact = dataset.facts.map((fact) => ({
    fact,
    said: new Map(fact.settings.map((setting) => [setting.name, read(setting.value)])),
  }));
  const ofKind = (kind: FactKind) => byFact.find(({ fact }) => fact.kind === kind)?.said;
  const ofPart = new Map(byFact.map(({ fact, said }) => [fact.part ?? "", said]));

  const elements = dataset.recording?.lightPath?.elements ?? [];
  const names = new Map<string, string>();
  const detectors = new Set<string>();
  /** In a slot that was not the one in the beam. */
  const elsewhere = new Set<string>();
  for (const element of elements) {
    const slot = textOf(ofPart.get(element.id)?.get(SLOT));
    const slots = element.slots ?? [];
    const pieces = [element, element.active, element.holds, ...slots.map((one) => one.holds)];
    for (const piece of pieces) {
      if (!piece) continue;
      names.set(piece.id, piece.label || piece.id);
      if (DETECTORS.has(piece.kind)) detectors.add(piece.id);
    }
    if (slot === null) continue;
    for (const one of slots) if (one.holds && one.name !== slot) elsewhere.add(one.holds.id);
  }

  const recordedBy = textOf(ofKind(FactKind.RecordedBy)?.get("value"));
  const unused = new Set<string>();
  if (recordedBy !== null) {
    for (const id of detectors) if (id !== recordedBy) unused.add(id);
  }

  const parts: PartReading[] = [];
  for (const { fact, said } of byFact) {
    if (!fact.part || elsewhere.has(fact.part)) continue;
    if (isOff(said.get(IN_BEAM)) || isOff(said.get(ON))) unused.add(fact.part);
    if (unused.has(fact.part)) continue;
    const settings = [...said]
      // That it was in the beam goes without saying, unless it depends.
      .filter(([name, answer]) => name !== IN_BEAM || answer.needs.length > 0)
      .map(([name, answer]) => ({ name, answer }));
    if (settings.length === 0) continue;
    parts.push({
      id: fact.part,
      kind: fact.kind,
      name: names.get(fact.part) ?? fact.part,
      settings,
    });
  }
  // As the light met them, which is how the recording lists them.
  const order = [...names.keys()];
  const place = (id: string) => (order.includes(id) ? order.indexOf(id) : order.length);
  parts.sort((a, b) => place(a.id) - place(b.id));

  const said = ofKind(FactKind.Acquired);
  const acquired = said ? acquiredOf(said) : null;
  const shown = [
    ...parts.flatMap((part) => part.settings.map((setting) => setting.answer)),
    acquired?.delay,
    acquired?.lasting,
  ];
  return {
    label: textOf(ofKind(FactKind.Label)?.get("value")),
    acquired,
    parts,
    unused: [...unused].map((id) => names.get(id) ?? id),
    pending: shown.flatMap((answer) => (answer?.lookup ? [answer.lookup] : [])),
  };
};

/** Stated as a share of one, read as a percentage. */
const SHARES: ReadonlySet<string> = new Set(["humidity", "co2", "transmission"]);

export const scalarText = (scalar: FactScalar, name?: string): string => {
  if ("text" in scalar) return scalar.text;
  if ("flag" in scalar) return scalar.flag ? "on" : "off";
  if (scalar.unit === null) {
    return name && SHARES.has(name)
      ? `${shortNumber(scalar.number * 100)} %`
      : shortNumber(scalar.number);
  }
  return `${shortNumber(scalar.number)} ${unitSymbol(scalar.unit)}`;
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
