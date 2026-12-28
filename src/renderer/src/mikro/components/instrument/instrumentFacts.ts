import { InstrumentModality } from "@/mikro/api/graphql";
import { KIND_LABEL } from "../lightpath/lightPathModel";

/**
 * What can be said about an instrument from its ref and its elements. An
 * instrument is its optics, stored once under the hash of their content; its
 * name is a label a facility may give it. One without a name is called by its
 * short ref, and a row tells it from another by what it holds.
 */

export type InstrumentPart = {
  id: string;
  /** Of an instrument's elements, or of the graph a state named: they spell some differently. */
  kind: string;
  label?: string | null;
  manufacturer?: string | null;
  model?: string | null;
};

/** The first eight hex digits of a `sha256:` ref: enough to tell two apart on a page. */
export const shortRef = (ref: string) => ref.replace(/^sha256:/, "").slice(0, 8);

/** What an instrument is called: the name it was given, else its short ref. */
export const instrumentTitle = (instrument: { ref: string; name?: string | null }) =>
  instrument.name?.trim() || `Instrument ${shortRef(instrument.ref)}`;

/** What it holds: its elements, or for one that states name, those of its graph. */
export const elementsOf = <T, G>(instrument: { elements: readonly T[]; graph: { elements: readonly G[] } }): readonly (T | G)[] =>
  instrument.elements.length > 0 ? instrument.elements : instrument.graph.elements;

const MODALITY: Record<InstrumentModality, string | null> = {
  [InstrumentModality.Optical]: "Light microscope",
  [InstrumentModality.Em]: "Electron microscope",
  [InstrumentModality.Mr]: "MR scanner",
  [InstrumentModality.Ct]: "CT scanner",
  [InstrumentModality.Rig]: "Patch-clamp rig",
  // Several at once, or nothing known.
  [InstrumentModality.Other]: null,
};
export const modalityLabel = (modality: InstrumentModality) => MODALITY[modality];

const LABELS: Record<string, string | undefined> = {
  ...KIND_LABEL,
  CAMERA: "Camera",
  XRAY_TUBE: "X-ray tube",
  GRADIENT: "Gradient coils",
  BODY: "Whole microscope",
  SCHEMATIC: "Microscope design",
};

/** How any kind of part reads: a word of ours, else the server's own, spelled out. */
export const kindLabel = (kind: string): string => {
  const words = kind.toLowerCase().replaceAll("_", " ");
  return LABELS[kind] ?? words.charAt(0).toUpperCase() + words.slice(1);
};

/** Maker and model as one string, or null when neither is recorded. */
export const partMake = (part: Pick<InstrumentPart, "manufacturer" | "model">): string | null =>
  [part.manufacturer, part.model].filter(Boolean).join(" ") || null;

/** What a part is called: its own label, else its make, else its kind. */
export const partName = (part: InstrumentPart): string => part.label || partMake(part) || kindLabel(part.kind);

export const OBJECTIVES: readonly string[] = ["OBJECTIVE"];
export const SOURCES: readonly string[] = ["LASER", "LAMP", "OTHER_SOURCE", "ELECTRON_SOURCE", "ION_COLUMN", "XRAY_TUBE"];
export const DETECTORS: readonly string[] = ["CCD", "CAMERA", "DETECTOR"];

/** The names of the parts of these kinds, in the order the graph lists them. */
export const partNames = (parts: readonly InstrumentPart[], kinds: readonly string[]): string[] =>
  parts.filter((part) => kinds.includes(part.kind)).map(partName);

/** What matters most to a reader first; any other kind follows, as it is listed. */
const FIRST = [
  "OBJECTIVE", "LASER", "LAMP", "OTHER_SOURCE", "CCD", "CAMERA", "DETECTOR", "FILTER", "CHANGER",
  "BEAM_SPLITTER", "MIRROR", "SCANNER", "LENS", "PINHOLE",
];
const placeOf = (kind: string) => (FIRST.includes(kind) ? FIRST.indexOf(kind) : FIRST.length);

/** The sample is where the light goes, not a part of the instrument. */
export const isPart = ({ kind }: { kind: string }) => kind !== "SAMPLE";

/** How many parts of each kind, the kinds that matter most to a reader first. Kinds with none are left out. */
export const inventory = (parts: readonly InstrumentPart[]): { kind: string; label: string; count: number }[] => {
  const counts = new Map<string, number>();
  for (const { kind } of parts.filter(isPart)) counts.set(kind, (counts.get(kind) ?? 0) + 1);
  return [...counts]
    .map(([kind, count]) => ({ kind, label: kindLabel(kind), count }))
    .sort((a, b) => placeOf(a.kind) - placeOf(b.kind));
};

/** How many parts it has, the sample aside. */
export const partCount = (parts: readonly InstrumentPart[]) => parts.filter(isPart).length;
