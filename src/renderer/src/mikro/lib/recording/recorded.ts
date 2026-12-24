import type {
  DetectorMode,
  NominalBasisFragment,
  RecordedCtFragment,
  RecordedEmFragment,
  RecordedMrFragment,
  RecordedRigFragment,
} from "@/mikro/api/graphql";
import { convert, readQuantity } from "./units";

/**
 * What a dataset was recorded with, as reading its recording needs it: whatever the
 * instrument, it is parts with an id each, and the recording is about those.
 */

type Length = string | null;

/** One piece light can meet, and what it is sold as. */
export type PieceLike = {
  id: string;
  label?: string | null;
  kind: string;
  customKind?: string | null;
  identifiers?: readonly { value: string }[] | null;
  pose?: {
    position?: { x?: number | null; y?: number | null; z?: number | null } | null;
  } | null;
  nominal?: {
    wavelength?: Length;
    bandwidth?: Length;
    pulseWidth?: string | null;
    repetitionRate?: string | null;
    /** The range it can be tuned over. */
    tunable?: { min: string; max: string } | null;
    lampType?: string | null;
    focalLength?: Length;
    numericalAperture?: number | null;
    magnification?: number | null;
    immersion?: string | null;
    workingDistance?: Length;
    bands?: readonly { min: string; max: string }[] | null;
    reflects?: number | null;
    pixelSize?: Length;
    width?: number | null;
    height?: number | null;
    /** The ways it can work: one, and it only ever works like that. */
    modes?: readonly DetectorMode[] | null;
    /** How some of these are known. */
    basis?: readonly NominalBasisFragment[] | null;
  } | null;
};

/** A piece of the path itself: a stage has its sample, a changer what is in its slots. */
export type PlaceLike = PieceLike & {
  slot?: string | null;
  active?: PieceLike | null;
  holds?: PieceLike | null;
  slots?: readonly { name: string; holds?: PieceLike | null }[] | null;
};

export type PathEdgeLike = {
  source: string;
  target: string;
  roles?: readonly string[];
  photons?: number | null;
  via?: string | null;
};

export type PathLike = { elements: readonly PlaceLike[]; edges?: readonly PathEdgeLike[] };

export type RecordedWithLike = {
  lightPath?: PathLike | null;
  mr?: RecordedMrFragment | null;
  em?: RecordedEmFragment | null;
  ct?: RecordedCtFragment | null;
  rig?: RecordedRigFragment | null;
};

/** Something a recording can be about, as a panel names it. */
export type RecordedPart = {
  id: string;
  name: string;
  /** It records data and does nothing else: unused where another one did. */
  listens: boolean;
};

const DETECTORS: ReadonlySet<string> = new Set(["DETECTOR", "CCD"]);

type HasLabel = { id: string; label?: string | null; __typename?: string };
/** What a part is called. An MR scanner's gradients are coils, which their name alone does not say. */
export const partName = ({ id, label, __typename }: HasLabel): string =>
  label || (__typename === "MrGradient" ? "Gradient coils" : id);
const SOURCES: ReadonlySet<string> = new Set(["LASER", "LAMP"]);
export const isSource = ({ kind }: { kind: string }): boolean => SOURCES.has(kind);

/** A source by its name and its light, as an engine calls every line of it the same: "LED 390 nm". */
export const sourceName = (name: string, nm: number | null, unit = " nm"): string =>
  nm === null || [Math.floor(nm), Math.round(nm)].some((one) => name.includes(String(one)))
    ? name
    : `${name} ${Math.round(nm)}${unit}`;

const nanometres = (said: Length | undefined): number | null => {
  const quantity = said ? readQuantity(said) : null;
  return quantity && convert(quantity.number, quantity.unit, "nanometer");
};

const part = (one: HasLabel, listens = false): RecordedPart => ({
  id: one.id,
  name: partName(one),
  listens,
});

const piecePart = (piece: PieceLike): RecordedPart => {
  const said = part(piece, DETECTORS.has(piece.kind));
  return isSource(piece) ? { ...said, name: sourceName(said.name, nanometres(piece.nominal?.wavelength)) } : said;
};

/** Every part, in the order the light or the beam met it. */
export const recordedParts = (recordedWith: RecordedWithLike | null | undefined): RecordedPart[] => {
  if (!recordedWith) return [];
  const { lightPath, mr, em, ct, rig } = recordedWith;
  if (lightPath) {
    return lightPath.elements.flatMap((place) =>
      [place, place.active, place.holds, ...(place.slots ?? []).map((slot) => slot.holds)].flatMap(
        (piece) => (piece ? [piecePart(piece)] : []),
      ),
    );
  }
  if (mr) {
    return mr.hardware.components.map((one) =>
      part(one, one.__typename === "MrCoil" && one.receives !== false && one.transmits !== true),
    );
  }
  const beam = em ?? ct;
  if (beam) return beam.hardware.components.map((one) => part(one, DETECTORS.has(one.kind)));
  // A headstage that records leaves its pipette in use: none of them only listens.
  if (rig) return rig.hardware.components.map((one) => part(one));
  return [];
};
