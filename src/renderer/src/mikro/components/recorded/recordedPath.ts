import { formatDisplay } from "@/core/util/quantities";
import { fieldRows, type InspectRow } from "@/core/data/scene/metadata/schematics/SchematicInspector";
import {
  answerText,
  knownByText,
  settingName,
  type Answer,
  type PositionReading,
} from "@/mikro/lib/recording/recordingAt";
import type { PathEdgeLike, PathLike, PieceLike } from "@/mikro/lib/recording/recorded";
import { routeAt, type RoutedElement } from "@/mikro/lib/recording/route";
import {
  toNanometers,
  type DrawnEdge,
  type DrawnElement,
  type DrawnPath,
  type ElementDetail,
  type PartKind,
  type Phase,
} from "../lightpath/lightPathModel";

/** The light path of one position of a dataset, ready to be drawn: worked out from its recording. */

/** Said by where the light goes, or by the element's own name in the picture. */
const IN_THE_PICTURE: ReadonlySet<string> = new Set(["in_beam", "open", "slot"]);

/** What was said of one part, as a hover card or an inspector lists it. */
export const settingDetails = (
  settings: ReadonlyMap<string, Answer> | undefined,
  skip: ReadonlySet<string> = new Set(),
): ElementDetail[] =>
  [...(settings ?? [])]
    .filter(([name]) => !skip.has(name))
    .map(([name, answer]) => ({ label: settingName(name), value: answerText({ name, answer }) }));

/** The same with how it is known, where that was said. */
export const settingRows = (settings: ReadonlyMap<string, Answer> | undefined): InspectRow[] =>
  [...(settings ?? [])].map(([name, answer]) => ({
    label: settingName(name),
    value: [answerText({ name, answer }), answer.knownBy && knownByText(answer.knownBy)]
      .filter(Boolean)
      .join(" · "),
  }));

const length = (value: string | null | undefined) =>
  value == null ? null : formatDisplay(value, "length");

/** What a piece is sold as. */
const nominalDetails = ({ nominal }: PieceLike): ElementDetail[] => {
  if (!nominal) return [];
  const { magnification, bands, width, height, reflects, modes } = nominal;
  const said: [string, string | number | null | undefined][] = [
    ["sold as", length(nominal.wavelength)],
    ["bandwidth", length(nominal.bandwidth)],
    ["type", nominal.lampType?.toLowerCase().replaceAll("_", " ")],
    ["magnification", magnification == null ? null : `${magnification}×`],
    ["NA", nominal.numericalAperture],
    ["immersion", nominal.immersion],
    ["working distance", length(nominal.workingDistance)],
    ["focal length", length(nominal.focalLength)],
    ["passes", bands?.map(({ min, max }) => `${length(min)} – ${length(max)}`).join(", ")],
    ["reflects", reflects == null ? null : `${Math.round(reflects * 100)} %`],
    ["pixel size", length(nominal.pixelSize)],
    ["pixels", width && height ? `${width} × ${height}` : null],
    [modes?.length === 1 ? "only works by" : "can work by", modes?.join(", ").toLowerCase()],
  ];
  return said.flatMap(([label, value]) =>
    value == null || value === "" ? [] : [{ label, value: String(value) }],
  );
};

const nanometres = (answer: Answer | undefined): number | null => {
  const scalar = answer?.scalar;
  return scalar && "number" in scalar && scalar.unit !== null
    ? toNanometers(answerText({ name: "", answer: { ...answer, scalar } }))
    : null;
};

const middle = (min: number | null, max: number | null): number | null =>
  min === null || max === null ? null : (min + max) / 2;

/** The middle of what it let pass: as it was set, else as it is sold when that is one band. */
const bandOf = (piece: PieceLike, said: ReadonlyMap<string, Answer> | undefined): number | null => {
  const set = middle(nanometres(said?.get("band_min")), nanometres(said?.get("band_max")));
  if (set !== null) return set;
  const bands = piece.nominal?.bands ?? [];
  return bands.length === 1 ? middle(toNanometers(bands[0].min), toNanometers(bands[0].max)) : null;
};

const drawnElement = (
  { id, place, acting, slot }: RoutedElement,
  reading: PositionReading,
): DrawnElement => {
  const said = reading.said.get(acting.id);
  const around: ElementDetail[] = [];
  if (acting.customKind) around.push({ label: "kind", value: acting.customKind });
  if (slot) {
    const where = slot.piece ? slot.name : `${slot.name}, empty`;
    around.push({ label: acting === place ? "slot" : `slot of ${place.label || place.id}`, value: where });
  } else if (place.kind === "CHANGER" && place.slots?.length) {
    around.push({
      label: "one of",
      value: place.slots.map(({ name, holds }) => holds?.label || holds?.id || name).join(", "),
    });
  }
  if (place.holds) around.push({ label: "carries", value: place.holds.label || place.holds.id });
  const held = place.holds ? reading.said.get(place.holds.id) : undefined;
  return {
    id,
    label: acting.label || acting.id,
    kind: acting.kind as PartKind,
    nm: nanometres(said?.get("wavelength")) ?? toNanometers(acting.nominal?.wavelength),
    band: bandOf(acting, said),
    pose: acting.pose ?? place.pose,
    details: [
      ...around,
      ...nominalDetails(acting),
      ...settingDetails(said, IN_THE_PICTURE),
      ...settingDetails(held),
    ],
    rows: [
      ...around,
      ...nominalDetails(acting),
      ...settingRows(said),
      ...(acting === place ? [] : settingRows(reading.said.get(place.id))),
      ...settingRows(held),
      ...(acting.identifiers ?? []).map(({ value }) => ({ label: "identifier", value })),
      ...(acting.pose ? fieldRows({ pose: acting.pose }) : []),
    ],
  };
};

const PHASES: Record<string, Phase | undefined> = {
  EXCITATION: "illumination",
  DEPLETION: "illumination",
  ACTIVATION: "illumination",
  MANIPULATION: "illumination",
  EMISSION: "detection",
  SCATTER: "detection",
};

/** Which way light of these roles goes. Null: they do not say, as light that is imaged itself goes both. */
const phaseOf = (roles: readonly string[]): Phase | null => {
  const phases = new Set(roles.map((role) => PHASES[role] ?? null));
  return phases.size === 1 ? [...phases][0] : null;
};

const drawnEdge = (
  edge: PathEdgeLike,
  index: number,
  bands: ReadonlyMap<string, number | null>,
): DrawnEdge => {
  const roles = edge.roles ?? [];
  const phase = phaseOf(roles);
  return {
    id: `${index}:${edge.source}->${edge.target}`,
    from: edge.source,
    to: edge.target,
    // What leaves a filter on the way out is what it let pass.
    nm: phase === "detection" ? (bands.get(edge.source) ?? null) : null,
    phase,
    note:
      [
        roles.join(", ").toLowerCase(),
        edge.via?.toLowerCase(),
        edge.photons && edge.photons > 1 ? `${edge.photons} photons` : null,
      ]
        .filter(Boolean)
        .join(" · ") || null,
  };
};

/** Null where nothing of the path was used. */
export const recordedPathAt = (recorded: PathLike, reading: PositionReading): DrawnPath | null => {
  const route = routeAt(
    recorded,
    reading.standings,
    reading.readout?.part ?? null,
    reading.lightWasFor,
  );
  if (route.elements.length === 0) return null;
  const elements = route.elements.map((element) => drawnElement(element, reading));
  const bands = new Map(
    elements.flatMap(({ id, kind, band }) => (kind === "FILTER" ? [[id, band] as const] : [])),
  );
  return {
    elements,
    edges: route.edges.map((edge, index) => drawnEdge(edge, index, bands)),
    raw: route,
  };
};

