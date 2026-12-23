import { textOf, type Answer, type Said } from "./factsAt";
import type { PathEdgeLike, PathLike, PieceLike, PlaceLike } from "./recorded";

/**
 * Which way the light went at one position: mikro's `factkit/route.py`, worked
 * out here. A recording has every way it could go; what was set leaves some of
 * them: a source was off, a changer had another filter in the beam, another
 * detector recorded. `route.test.ts` holds it to answers the server gave.
 */

/** How a piece was set, as far as the way of the light depends on it. Null: not known. */
export type Standing = {
  inBeam: boolean | null;
  /** False: it gave no light, being off or at zero. */
  gave: boolean | null;
  slot: string | null;
};

const flagOf = (answer: Answer | undefined): boolean | null =>
  answer?.scalar && "flag" in answer.scalar ? answer.scalar.flag : null;
const isZero = (answer: Answer | undefined): boolean =>
  answer?.scalar != null && "number" in answer.scalar && answer.scalar.number === 0;

/** How each part was set, off what the facts say at one position. */
export const standingsOf = (said: Said): Map<string, Standing> =>
  new Map(
    [...said].map(([id, settings]) => {
      const on = flagOf(settings.get("on"));
      const dark = isZero(settings.get("power")) || isZero(settings.get("intensity"));
      return [
        id,
        {
          inBeam: flagOf(settings.get("in_beam")),
          gave: dark ? false : on,
          slot: textOf(settings.get("slot")),
        },
      ];
    }),
  );

export type RoutedElement = {
  /** The place in the path: what edges name. */
  id: string;
  place: PlaceLike;
  /** What acted on the light there: a changer's active piece, or the place itself. */
  acting: PieceLike;
  /** What a changer had in the beam, when that is known. Null: an empty slot. */
  slot: { name: string; piece: PieceLike | null } | null;
};

export type RoutedPath = { elements: RoutedElement[]; edges: PathEdgeLike[] };

const SOURCES: ReadonlySet<string> = new Set(["LASER", "LAMP"]);
const DETECTORS: ReadonlySet<string> = new Set(["DETECTOR", "CCD"]);
const SAMPLES: ReadonlySet<string> = new Set(["SAMPLE", "STAGE"]);

const roles = (edge: PathEdgeLike): readonly string[] => edge.roles ?? [];

const stand = (place: PlaceLike, standing: Standing | undefined): RoutedElement => {
  const at = { id: place.id, place };
  if (place.kind !== "CHANGER") return { ...at, acting: place, slot: null };
  if (place.slots) {
    const name = standing?.slot ?? null;
    if (name === null) return { ...at, acting: place, slot: null };
    const piece = place.slots.find((slot) => slot.name === name)?.holds ?? null;
    return { ...at, acting: piece ?? place, slot: { name, piece } };
  }
  const slot = place.slot != null ? { name: place.slot, piece: place.active ?? null } : null;
  return { ...at, acting: place.active ?? place, slot };
};

/** The pieces at a place. */
const at = ({ place, acting }: RoutedElement): PieceLike[] => [
  place,
  ...(acting === place ? [] : [acting]),
  ...(place.holds ? [place.holds] : []),
];

/**
 * The edges once an element is taken out: light goes straight on through its
 * place. What it turned aside is gone with it, so a mirror leaves nothing.
 */
const without = (id: string, kind: string, edges: readonly PathEdgeLike[]): PathEdgeLike[] => {
  const onward = edges.filter(
    (edge) => edge.source === id && edge.via !== "REFLECTED" && kind !== "MIRROR",
  );
  const kept = edges.filter((edge) => edge.source !== id && edge.target !== id);
  for (const one of edges.filter((edge) => edge.target === id)) {
    for (const other of onward) {
      const both = roles(one).filter((role) => roles(other).includes(role));
      if (roles(one).length > 0 && roles(other).length > 0 && both.length === 0) continue;
      // Straight back to where it came from.
      if (one.source === other.target) continue;
      kept.push({
        source: one.source,
        target: other.target,
        roles: both.length > 0 ? both : roles(one).length > 0 ? roles(one) : roles(other),
        photons: other.photons ?? one.photons,
        via: one.via,
      });
    }
  }
  return kept;
};

/** Light on its way: where it is, and what it can be for. Null: not known yet. */
type Light = { at: string; roles: readonly string[] | null };
const keyOf = (light: Light): string => `${light.at}|${light.roles ? [...light.roles].sort().join(",") : "?"}`;

/**
 * The edges light from these sources took on its way to one of these ends.
 * It keeps its role until the sample, which may send on light of any other.
 */
const lit = (
  edges: readonly PathEdgeLike[],
  samples: ReadonlySet<string>,
  sources: readonly string[],
  ends: ReadonlySet<string>,
): PathEdgeLike[] => {
  const queue: Light[] = sources.map((source) => ({ at: source, roles: null }));
  const seen = new Map(queue.map((light) => [keyOf(light), light]));
  const came = new Map<string, { from: string; edge: PathEdgeLike }[]>();
  for (let light = queue.pop(); light; light = queue.pop()) {
    for (const edge of edges) {
      if (edge.source !== light.at) continue;
      let carried: readonly string[] | null = roles(edge).length > 0 ? roles(edge) : null;
      if (light.roles && carried) {
        const known = light.roles;
        carried = carried.filter((role) => known.includes(role));
        if (carried.length === 0) continue;
      }
      const onward: Light = {
        at: edge.target,
        roles: samples.has(edge.target) ? null : (carried ?? light.roles),
      };
      const key = keyOf(onward);
      came.set(key, [...(came.get(key) ?? []), { from: keyOf(light), edge }]);
      if (seen.has(key)) continue;
      seen.set(key, onward);
      queue.push(onward);
    }
  }
  const back = [...seen].filter(([, light]) => ends.has(light.at)).map(([key]) => key);
  const met = new Set(back);
  const took = new Set<PathEdgeLike>();
  for (let key = back.pop(); key !== undefined; key = back.pop()) {
    for (const { from, edge } of came.get(key) ?? []) {
      took.add(edge);
      if (met.has(from)) continue;
      met.add(from);
      back.push(from);
    }
  }
  return edges.filter((edge) => took.has(edge));
};

/**
 * The light path of one position: what the light met. Where nothing says which
 * way it went, everything that could have been in it stays.
 */
export const routeAt = (
  recorded: PathLike,
  standings: ReadonlyMap<string, Standing>,
  recordedBy: string | null,
): RoutedPath => {
  let edges: readonly PathEdgeLike[] = recorded.edges ?? [];
  const elements: RoutedElement[] = [];
  for (const place of recorded.elements) {
    const element = stand(place, standings.get(place.id));
    const { acting } = element;
    const own = standings.get(acting.id);
    if (SOURCES.has(acting.kind) && (own?.gave === false || own?.inBeam === false)) {
      edges = edges.filter((edge) => edge.source !== place.id && edge.target !== place.id);
    } else if (own?.inBeam === false || standings.get(place.id)?.inBeam === false) {
      edges = without(place.id, acting.kind, edges);
    } else elements.push(element);
  }

  const seeing = elements.filter((element) =>
    recordedBy === null
      ? at(element).some((piece) => DETECTORS.has(piece.kind))
      : at(element).some((piece) => piece.id === recordedBy),
  );
  const idsOf = (some: readonly RoutedElement[]) => some.map((element) => element.id);
  const taken = lit(
    edges,
    new Set(idsOf(elements.filter((element) => SAMPLES.has(element.acting.kind)))),
    idsOf(elements.filter((element) => SOURCES.has(element.acting.kind))),
    new Set(idsOf(seeing)),
  );
  if (taken.length > 0) {
    const passed = new Set(taken.flatMap((edge) => [edge.source, edge.target]));
    return { elements: elements.filter((element) => passed.has(element.id)), edges: taken };
  }
  if (recordedBy === null) return { elements, edges: [...edges] };
  const kept = elements.filter(
    ({ acting }) => acting.id === recordedBy || !DETECTORS.has(acting.kind),
  );
  const there = new Set(idsOf(kept));
  return {
    elements: kept,
    edges: edges.filter((edge) => there.has(edge.source) && there.has(edge.target)),
  };
};
