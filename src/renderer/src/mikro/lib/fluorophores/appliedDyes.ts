import { BehaviourType, EventCategory, KindSource, RoleDirection } from "@/mikro/api/graphql";
import type { FluorophoreSpectrum } from "../../../../../main/fpbase/protocol";
import { convert, readQuantity } from "../recording/units";
import type { DyeLike } from "./match";
import { aroundPeaks } from "./spectra";

/**
 * The dyes that were put on a sample: by a step of a protocol, before it was
 * imaged. A dye itself, or one a reagent carries (an antibody's). What nobody
 * put on is not among them, however well it would fit.
 */

export type CarrierLike = {
  id: string;
  key: string;
  label: string;
  category?: string;
  identifiers?: readonly { source: `${KindSource}`; accession: string }[];
  behaviours?: readonly {
    type: `${BehaviourType}`;
    excitation?: string | null;
    emission?: string | null;
  }[];
  bears?: readonly CarrierLike[];
};

export type StepLike = {
  id: string;
  category: `${EventCategory}`;
  start?: string | null;
  protocol?: { id: string; name: string } | null;
  participants: readonly {
    direction?: `${RoleDirection}` | null;
    entity: { id: string; name: string; kind: CarrierLike };
  }[];
};

export type SampleLike = { id: string; history: readonly { event: StepLike }[] };

export type AppliedDye = DyeLike & {
  category: string | null;
  /** Its entry in FPbase, where mikro has it. */
  accession: string | null;
  /** What was put on that has it, in which step. */
  putOn: { event: StepLike; with: string }[];
};

const nanometres = (said: string | null | undefined): number | null => {
  const quantity = said ? readQuantity(said) : null;
  return quantity && convert(quantity.number, quantity.unit, "nanometer");
};

/** The fluorophores of a kind: itself, and what it bears, and what that bears. */
const glowing = (kind: CarrierLike): CarrierLike[] => [
  ...(kind.behaviours?.some(({ type }) => type === "FLUORESCES") ? [kind] : []),
  ...(kind.bears ?? []).flatMap(glowing),
];

export const appliedDyes = (
  samples: readonly SampleLike[],
  acquiredAt: string | null | undefined,
  kept: ReadonlyMap<string, FluorophoreSpectrum>,
): AppliedDye[] => {
  const own = new Set(samples.map(({ id }) => id));
  const until = acquiredAt ? Date.parse(acquiredAt) : Infinity;
  const events = new Map(samples.flatMap(({ history }) => history.map(({ event }) => [event.id, event] as const)));
  const dyes = new Map<string, AppliedDye>();
  for (const event of events.values()) {
    if (event.category !== "PROCEDURE") continue;
    // Without a date it may have come first.
    if (event.start && Date.parse(event.start) > until) continue;
    for (const { direction, entity } of event.participants) {
      if (direction !== "IN" || own.has(entity.id)) continue;
      for (const kind of glowing(entity.kind)) {
        const dye = dyes.get(kind.id) ?? dyeOf(kind, kept);
        if (!dye.putOn.some((one) => one.event.id === event.id && one.with === entity.kind.label)) {
          dye.putOn.push({ event, with: entity.kind.label });
        }
        dyes.set(kind.id, dye);
      }
    }
  }
  return [...dyes.values()];
};

const dyeOf = (kind: CarrierLike, kept: ReadonlyMap<string, FluorophoreSpectrum>): AppliedDye => {
  const accession = kind.identifiers?.find(({ source }) => source === "FPBASE")?.accession ?? null;
  const whole = accession === null ? undefined : kept.get(accession);
  const peaks = kind.behaviours?.find(({ type, emission }) => type === "FLUORESCES" && emission != null);
  return {
    id: kind.id,
    key: kind.key,
    label: kind.label,
    category: kind.category ?? null,
    accession,
    spectrum: whole
      ? { excitation: whole.excitation, emission: whole.emission, measured: true }
      : aroundPeaks(nanometres(peaks?.excitation), nanometres(peaks?.emission)),
    putOn: [],
  };
};
