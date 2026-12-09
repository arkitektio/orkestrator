import { ElementKind } from "@/mikro/api/graphql";
import { KIND_LABEL } from "../lightpath/lightPathModel";

/**
 * What can be said about an instrument from its ref and its elements. An
 * instrument is its optics, stored once under the hash of their content; its
 * name is a label a facility may give it. One without a name is called by its
 * short ref, and a row tells it from another by what it holds.
 */

export type InstrumentPart = {
  id: string;
  kind: ElementKind;
  label?: string | null;
  manufacturer?: string | null;
  model?: string | null;
};

/** The first eight hex digits of a `sha256:` ref: enough to tell two apart on a page. */
export const shortRef = (ref: string) => ref.replace(/^sha256:/, "").slice(0, 8);

/** What an instrument is called: the name it was given, else its short ref. */
export const instrumentTitle = (instrument: { ref: string; name?: string | null }) =>
  instrument.name?.trim() || `Instrument ${shortRef(instrument.ref)}`;

/** Maker and model as one string, or null when neither is recorded. */
export const partMake = (part: InstrumentPart): string | null =>
  [part.manufacturer, part.model].filter(Boolean).join(" ") || null;

/** What a part is called: its own label, else its make, else its kind. */
export const partName = (part: InstrumentPart): string => part.label || partMake(part) || KIND_LABEL[part.kind];

export const OBJECTIVES: readonly ElementKind[] = [ElementKind.Objective];
export const SOURCES: readonly ElementKind[] = [ElementKind.Laser, ElementKind.Lamp, ElementKind.OtherSource];
export const DETECTORS: readonly ElementKind[] = [ElementKind.Ccd, ElementKind.Detector];

/** The names of the parts of these kinds, in the order the graph lists them. */
export const partNames = (parts: readonly InstrumentPart[], kinds: readonly ElementKind[]): string[] =>
  parts.filter((part) => kinds.includes(part.kind)).map(partName);

/** The sample is where the light goes, not a part of the instrument. */
const COUNTED: readonly ElementKind[] = [
  ElementKind.Objective,
  ElementKind.Laser,
  ElementKind.Lamp,
  ElementKind.OtherSource,
  ElementKind.Ccd,
  ElementKind.Detector,
  ElementKind.Filter,
  ElementKind.BeamSplitter,
  ElementKind.Mirror,
  ElementKind.Lens,
  ElementKind.Pinhole,
  ElementKind.Aperture,
  ElementKind.Polarizer,
  ElementKind.Waveplate,
  ElementKind.Shutter,
  ElementKind.Custom,
  ElementKind.Other,
];

/** How many parts of each kind, the kinds that matter most to a reader first. Kinds with none are left out. */
export const inventory = (parts: readonly InstrumentPart[]): { kind: ElementKind; label: string; count: number }[] =>
  COUNTED.map((kind) => ({
    kind,
    label: KIND_LABEL[kind],
    count: parts.filter((part) => part.kind === kind).length,
  })).filter((entry) => entry.count > 0);

/** How many parts it has, the sample aside. */
export const partCount = (parts: readonly InstrumentPart[]) =>
  parts.filter((part) => part.kind !== ElementKind.Sample).length;
