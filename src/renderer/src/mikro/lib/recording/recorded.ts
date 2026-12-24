import type {
  DetectorMode,
  RecordedCtFragment,
  RecordedEmFragment,
  RecordedMrFragment,
  RecordedRigFragment,
} from "@/mikro/api/graphql";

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

type HasLabel = { id: string; label?: string | null };
const part = ({ id, label }: HasLabel, listens = false): RecordedPart => ({
  id,
  name: label || id,
  listens,
});

/** Every part, in the order it was met or played. */
export const recordedParts = (recordedWith: RecordedWithLike | null | undefined): RecordedPart[] => {
  if (!recordedWith) return [];
  const { lightPath, mr, em, ct, rig } = recordedWith;
  if (lightPath) {
    return lightPath.elements.flatMap((place) =>
      [place, place.active, place.holds, ...(place.slots ?? []).map((slot) => slot.holds)].flatMap(
        (piece) => (piece ? [part(piece, DETECTORS.has(piece.kind))] : []),
      ),
    );
  }
  if (mr) {
    const { sequence } = mr;
    return [
      ...(sequence ? [part({ id: sequence.id, label: sequence.name }), ...sequence.steps.map((step) => part(step))] : []),
      ...(mr.hardware?.components ?? []).map((one) =>
        part(one, one.__typename === "MrCoil" && one.receives !== false && one.transmits !== true),
      ),
    ];
  }
  if (em) {
    return [
      ...em.hardware.components.map((one) => part(one, DETECTORS.has(one.kind))),
      ...(em.specimen ? [part(em.specimen)] : []),
    ];
  }
  if (ct) {
    return [
      ...ct.hardware.components.map((one) => part(one, DETECTORS.has(one.kind))),
      ...(ct.reconstruction ? [part(ct.reconstruction)] : []),
    ];
  }
  // A headstage that records leaves its pipette in use: none of them only listens.
  if (rig) return rig.hardware.components.map((one) => part(one));
  return [];
};
