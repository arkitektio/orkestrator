import type { AxisCoords } from "@/mikro/lib/coords/axisPath";
import { FactKind } from "@/mikro/api/graphql";
import { extentOf, factValueAt } from "@/mikro/lib/facts/factValue";
import {
  answerText,
  type Acquired,
  type FactsLike,
  type PartReading,
  type PositionReading,
} from "@/mikro/lib/facts/factsAt";
import { drawingKey, type Drawing } from "./recordedDrawing";

/**
 * Which positions of a dataset facts are asked for, and how the
 * answers are laid out: what several positions share is said once.
 */

/** One place of a layer: a probe's reading (null: the picture) in one channel (null: it has none). */
export type FactPosition<R> = { reading: R; channel: number | null; at: AxisCoords };

/** What is looked at: one position along each `fixed` axis, some channels along the other. */
type Coverage = {
  fixed: Readonly<Record<string, number>>;
  intensityAxis: string | null;
  intensityIndices: ReadonlySet<number>;
};

/** A place per visible channel: a probe reads them all at once. */
export const factPositions = <R>(coverage: Coverage, reading: R): FactPosition<R>[] => {
  const { intensityAxis, fixed } = coverage;
  if (!intensityAxis) return [{ reading, channel: null, at: { ...fixed } }];
  return [...coverage.intensityIndices]
    .sort((a, b) => a - b)
    .map((channel) => ({ reading, channel, at: { ...fixed, [intensityAxis]: channel } }));
};

export type FactGroup<R> = {
  readings: R[];
  /** Whose channels these are; empty when it is the same in every channel shown. */
  channels: { index: number; label: string | null }[];
  /** What the data is called here, when there is one answer. */
  label: string | null;
  /** What it was recorded with, as it was set here. */
  drawing: Drawing | null;
  acquired: Acquired | null;
  parts: PartReading[];
  unused: string[];
};

type Section =
  | { kind: "drawing"; drawing: Drawing }
  | { kind: "acquired"; acquired: Acquired }
  | { kind: "part"; part: PartReading }
  | { kind: "unused"; unused: string[] }
  /** Nothing but a name: there is still a box for it. */
  | { kind: "label" };

const sectionsOf = (reading: PositionReading, drawing: Drawing | null): [string, Section][] => {
  const sections: [string, Section][] = [];
  if (reading.label !== null) sections.push([`label|${reading.label}`, { kind: "label" }]);
  if (drawing) sections.push([`drawing|${drawingKey(drawing)}`, { kind: "drawing", drawing }]);
  if (reading.acquired) {
    sections.push([`acquired|${JSON.stringify(reading.acquired)}`, { kind: "acquired", acquired: reading.acquired }]);
  }
  for (const part of reading.parts) {
    const said = part.settings.map((one) => [one.name, answerText(one), one.answer.knownBy]);
    sections.push([`${part.id}|${JSON.stringify(said)}`, { kind: "part", part }]);
  }
  if (reading.unused.length > 0) {
    const key = `unused|${reading.unused.join("|")}`;
    sections.push([key, { kind: "unused", unused: reading.unused }]);
  }
  return sections;
};

const distinct = <T>(values: readonly T[]): T[] => [...new Set(values)];

/**
 * The answers at `positions` as boxes: everything that holds at the same
 * places goes in one, what is the same everywhere first.
 */
export const groupFacts = <R>(
  positions: readonly FactPosition<R>[],
  answers: readonly PositionReading[],
  drawings: readonly (Drawing | null)[] = [],
): FactGroup<R>[] => {
  const holds = new Map<string, { section: Section; places: number[] }>();
  answers.forEach((answer, place) => {
    for (const [key, section] of sectionsOf(answer, drawings[place] ?? null)) {
      const seen = holds.get(key);
      if (seen) seen.places.push(place);
      else holds.set(key, { section, places: [place] });
    }
  });

  const boxes = new Map<string, { places: number[]; sections: Section[] }>();
  const put = (places: number[], section: Section) => {
    const key = places.join(",");
    const box = boxes.get(key);
    if (box) box.sections.push(section);
    else boxes.set(key, { places, sections: [section] });
  };
  for (const { section, places } of holds.values()) {
    const readings = distinct(places.map((place) => positions[place].reading));
    const channels = distinct(places.map((place) => positions[place].channel));
    // A caption names readings and channels. Where it is not each of these in
    // each of those, one box per reading says it without ambiguity.
    if (places.length === readings.length * channels.length) put(places, section);
    else {
      for (const reading of readings) {
        put(places.filter((place) => positions[place].reading === reading), section);
      }
    }
  }

  const everyChannel = distinct(positions.map((position) => position.channel)).length;
  return [...boxes.values()]
    .sort((a, b) => b.places.length - a.places.length || a.places[0] - b.places[0])
    .map(({ places, sections }) => {
      const channels = distinct(places.map((place) => positions[place].channel));
      const labels = distinct(places.map((place) => answers[place].label));
      const named = channels.length === everyChannel && everyChannel > 1 ? [] : channels;
      const group: FactGroup<R> = {
        readings: distinct(places.map((place) => positions[place].reading)),
        channels: named.flatMap((index) => {
          if (index === null) return [];
          const place = places.find((one) => positions[one].channel === index);
          return [{ index, label: place === undefined ? null : answers[place].label }];
        }),
        label: labels.length === 1 ? labels[0] : null,
        drawing: null,
        acquired: null,
        parts: [],
        unused: [],
      };
      for (const section of sections) {
        if (section.kind === "drawing") group.drawing = section.drawing;
        else if (section.kind === "acquired") group.acquired = section.acquired;
        else if (section.kind === "part") group.parts.push(section.part);
        else if (section.kind === "unused") group.unused = section.unused;
      }
      return group;
    });
};

/** More names than this are a list to scroll through, not boxes to compare. */
const MOST_NAMED = 64;

/**
 * The positions a whole dataset is described at: one per name it has, or per
 * detector that recorded it. Every other axis is left open, and a setting that
 * follows one says so.
 */
export const wholePositions = (dataset: FactsLike): FactPosition<null>[] => {
  const { axisNames, shape, facts } = dataset;
  const lengthOf = (axis: string) => shape[axisNames.indexOf(axis)] ?? 0;
  const extent = extentOf(dataset);
  const parting = [FactKind.Label, FactKind.RecordedBy].flatMap((kind) =>
    facts
      .filter((fact) => fact.kind === kind)
      .flatMap((fact) => fact.settings.flatMap(({ value }) => factValueAt(value, {}, extent).needs)),
  );
  const axis = parting.find((name) => lengthOf(name) > 0 && lengthOf(name) <= MOST_NAMED);
  if (axis === undefined) return [{ reading: null, channel: null, at: {} }];
  return Array.from({ length: lengthOf(axis) }, (_, channel) => ({
    reading: null,
    channel,
    at: { [axis]: channel },
  }));
};
