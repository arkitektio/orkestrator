import { BehaviourType, EventCategory, KindSource, RoleDirection } from "@/mikro/api/graphql";
import type { FluorophoreSpectrum } from "../../../../../main/fpbase/protocol";
import { convert, readQuantity } from "../recording/units";
import type { DyeLike } from "./match";
import { aroundPeaks, type Spectrum } from "./spectra";

/**
 * The fluorophores that are in a sample on record: those a step of a protocol
 * put on it before it was imaged (a dye, an antibody or a virus with one), and
 * those it carries itself, or what it was made from does (the slice of a
 * reporter mouse). Any other is not among them, however well it would fit.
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
    /** The column each one says its own in, where it is not the same for all of them. */
    attribute?: string | null;
  }[];
  bears?: readonly CarrierLike[];
};

type ThingLike = { id: string; name: string; kind: CarrierLike; attributes?: unknown };

export type StepLike = {
  id: string;
  category: `${EventCategory}`;
  start?: string | null;
  protocol?: { id: string; name: string } | null;
  participants: readonly { direction?: `${RoleDirection}` | null; entity: ThingLike }[];
};

export type SampleLike = ThingLike & { history: readonly { event: StepLike }[] };

export type SampleDye = DyeLike & {
  category: string | null;
  /** Its entry in FPbase, where mikro has it. */
  accession: string | null;
  /** What was put on that has it, in which step. */
  putOn: { event: StepLike; with: string }[];
  /** What has it by itself: the sample, or what it was made from. */
  carriedBy: { id: string; name: string }[];
};

/** Kinds that only a column names, by id. */
export type NamedKinds = ReadonlyMap<string, CarrierLike>;

const nanometres = (said: string | null | undefined): number | null => {
  const quantity = said ? readQuantity(said) : null;
  return quantity && convert(quantity.number, quantity.unit, "nanometer");
};

/** What one thing says of its own in the columns its kind marks for this. */
const own = ({ kind, attributes }: ThingLike, type: `${BehaviourType}`): unknown[] => {
  const values = (attributes ?? {}) as Record<string, unknown>;
  return (kind.behaviours ?? []).flatMap((one) =>
    one.type === type && one.attribute && values[one.attribute] != null ? [values[one.attribute]] : [],
  );
};
const bearsItself = (thing: ThingLike): string[] => own(thing, "BEARS").flat().map(String);

/** The step was done, and before the picture. Without a date it may have come first. */
const cameFirst = ({ category, start }: StepLike, acquiredAt: string | null | undefined): boolean =>
  category === "PROCEDURE" && !(start && acquiredAt && Date.parse(start) > Date.parse(acquiredAt));

type Found = { thing: ThingLike; event: StepLike | null };

/** Everything that can have brought a fluorophore. */
const broughtBy = (samples: readonly SampleLike[], acquiredAt: string | null | undefined): Found[] => {
  const itself = new Set(samples.map(({ id }) => id));
  const events = new Map(samples.flatMap(({ history }) => history.map(({ event }) => [event.id, event] as const)));
  return [
    ...[...events.values()]
      .filter((event) => cameFirst(event, acquiredAt))
      .flatMap((event) =>
        event.participants
          .filter(({ direction, entity }) => direction === "IN" && !itself.has(entity.id))
          .map(({ entity }) => ({ thing: entity, event })),
      ),
    ...[...new Map(samples.map((one) => [one.id, one])).values()].map((thing) => ({ thing, event: null })),
  ];
};

/** The kinds that things bear of their own, to be looked up. */
export const namedInColumns = (samples: readonly SampleLike[], acquiredAt: string | null | undefined): string[] =>
  [...new Set(broughtBy(samples, acquiredAt).flatMap(({ thing }) => bearsItself(thing)))].sort();

/** The fluorophores of a kind: itself, and what it bears, and what that bears. */
const glowing = (kind: CarrierLike): CarrierLike[] => [
  // One that is each its own glows where it says so.
  ...(kind.behaviours?.some(({ type, attribute }) => type === "FLUORESCES" && !attribute) ? [kind] : []),
  ...(kind.bears ?? []).flatMap(glowing),
];

type Glow = { kind: CarrierLike; peaks: Spectrum | null };

const peaksOf = (kind: CarrierLike): Spectrum | null => {
  const said = kind.behaviours?.find(({ type, emission }) => type === "FLUORESCES" && emission != null);
  return aroundPeaks(nanometres(said?.excitation), nanometres(said?.emission));
};

const glowsOf = (thing: ThingLike, named: NamedKinds): Glow[] => {
  const kinds = [thing.kind, ...bearsItself(thing).flatMap((id) => named.get(id) ?? [])];
  return [
    ...kinds.flatMap(glowing).map((kind) => ({ kind, peaks: peaksOf(kind) })),
    // In nanometres, as mikro keeps a column of peaks.
    ...(own(thing, "FLUORESCES") as { excitation?: number | null; emission?: number | null }[]).map(
      ({ excitation, emission }) => ({ kind: thing.kind, peaks: aroundPeaks(excitation ?? null, emission ?? null) }),
    ),
  ];
};

export const sampleDyes = (
  samples: readonly SampleLike[],
  acquiredAt: string | null | undefined,
  kept: ReadonlyMap<string, FluorophoreSpectrum>,
  named: NamedKinds = new Map(),
): SampleDye[] => {
  const dyes = new Map<string, SampleDye>();
  for (const { thing, event } of broughtBy(samples, acquiredAt)) {
    for (const glow of glowsOf(thing, named)) {
      const dye = dyes.get(glow.kind.id) ?? dyeOf(glow, kept);
      const { putOn, carriedBy } = dye;
      if (!event) {
        if (!carriedBy.some(({ id }) => id === thing.id)) carriedBy.push({ id: thing.id, name: thing.name });
      } else if (!putOn.some((one) => one.event.id === event.id && one.with === thing.kind.label)) {
        putOn.push({ event, with: thing.kind.label });
      }
      dyes.set(dye.id, dye);
    }
  }
  return [...dyes.values()];
};

const dyeOf = ({ kind, peaks }: Glow, kept: ReadonlyMap<string, FluorophoreSpectrum>): SampleDye => {
  const accession = kind.identifiers?.find(({ source }) => source === "FPBASE")?.accession ?? null;
  const whole = accession === null ? undefined : kept.get(accession);
  return {
    id: kind.id,
    key: kind.key,
    label: kind.label,
    category: kind.category ?? null,
    accession,
    spectrum: whole ? { excitation: whole.excitation, emission: whole.emission, measured: true } : peaks,
    putOn: [],
    carriedBy: [],
  };
};
