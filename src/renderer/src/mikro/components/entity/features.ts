import { DescriptorOperator, type KindFeatureFragment } from "../../api/graphql";
import type { MentionTarget } from "./mentionTargets";

/**
 * Features (mikro `EntityKind.features`): the named parts of a kind a link points at.
 * `general`, the whole thing, is always there. Whatever links to a feature, a place said to
 * *be* it (a shape, a mask label) or data *about* it, must fit one of its linkables.
 * mikro checks every link; this only keeps the picker from offering what it would refuse.
 */

export const GENERAL_FEATURE = "general";

/** What a link points from, as a feature's linkables judge it. */
export type Place = { identifier: string; annotationKind?: string | null };

const IDENTIFIER_BY_TARGET: Record<MentionTarget["kind"], string> = {
  dataset: "@mikro/arraydataset",
  table: "@mikro/tabledataset",
  sparse: "@mikro/sparsedataset",
  annotation: "@mikro/annotation",
  scalar: "@mikro/scalardataset",
};

export const placeOf = (target: MentionTarget, annotationKind?: string | null): Place => ({
  identifier: IDENTIFIER_BY_TARGET[target.kind],
  annotationKind: target.kind === "annotation" ? annotationKind : undefined,
});

const ANNOTATION_KIND = "@mikro/annotation_kind";

type Requirement = KindFeatureFragment["linkables"][number]["requires"][number];

/** Whether a requirement holds; one the picker cannot judge counts as held, and mikro decides. */
const holds = (requirement: Requirement, place: Place): boolean => {
  if (requirement.key !== ANNOTATION_KIND || !place.annotationKind) return true;
  const value: unknown = requirement.value;
  const kind = place.annotationKind;
  switch (requirement.operator) {
    case "EQUALS":
    case "MATCHES":
      return value === kind;
    case "NOT_EQUALS":
      return value !== kind;
    case "IN":
      return Array.isArray(value) && value.includes(kind);
    case "NOT_IN":
      return Array.isArray(value) && !value.includes(kind);
    default:
      return true;
  }
};

/** Whether a place can be this feature: no linkables take anything. */
export const fits = (feature: KindFeatureFragment, place: Place): boolean =>
  feature.linkables.length === 0 ||
  feature.linkables.some((linkable) => linkable.identifier === place.identifier && linkable.requires.every((r) => holds(r, place)));

/** The features to offer: those this place may link to, whether it would be one or be about one. */
export const offeredFeatures = (features: readonly KindFeatureFragment[], place: Place): KindFeatureFragment[] =>
  features.filter((feature) => fits(feature, place));

/**
 * A feature typed by name, as the picker makes it: `AIS start` → key `ais_start` (labelled as typed),
 * `ais.start` → that path. Null when nothing of it can be a key.
 */
export const featureKeyOf = (typed: string): { key: string; label: string | null } | null => {
  const text = typed.trim();
  const key = text
    .toLowerCase()
    .split(".")
    .map((part) => part.replace(/[^a-z0-9]+/g, "_").replace(/^[_0-9]+|_+$/g, ""))
    .join(".");
  if (!key || key.split(".").some((part) => !part)) return null;
  return { key, label: key === text ? null : text };
};

/** What a new feature takes when made from here: this kind of place (a point, if made from a point). */
export const linkableOf = (place: Place) => ({
  identifier: place.identifier,
  requires: place.annotationKind ? [{ key: ANNOTATION_KIND, operator: DescriptorOperator.In, value: [place.annotationKind] }] : [],
});

/** `ais.start` → "AIS start" unless it has a label; `general` → "General (the whole thing)". */
export const featureLabel = (feature: Pick<KindFeatureFragment, "key" | "label" | "general">): string => {
  if (feature.label) return feature.label;
  if (feature.general) return "General";
  return feature.key.split(".").join(" › ");
};

/** A mention's feature as a short tag, or nothing for `general`. */
export const featureTag = (key: string | null | undefined): string | null =>
  !key || key === GENERAL_FEATURE ? null : key.split(".").join(" › ");

/** Who may declare a kind's features: mikro's curators (its admins hold every role). */
export const CURATOR_ROLES = { anyOf: ["mikro_curator", "mikro_admin"] } as const;

/** The shapes a curator picks from; each is a set of annotation kinds, or a mask label. */
export type ShapePreset = "point" | "points" | "line" | "region" | "volume" | "mask";

export const SHAPE_PRESETS: { value: ShapePreset; label: string; kinds?: string[] }[] = [
  { value: "point", label: "Point", kinds: ["POINT"] },
  { value: "points", label: "Points", kinds: ["MULTI_POINT"] },
  { value: "line", label: "Line or path", kinds: ["LINE", "PATH"] },
  { value: "region", label: "Region", kinds: ["POLYGON", "RECTANGLE", "ELLIPSE", "CIRCLE"] },
  { value: "volume", label: "Volume", kinds: ["CUBE", "SPHERE", "ELLIPSOID"] },
  { value: "mask", label: "Mask label" },
];

const MASK_LABEL = "@mikro/masklabel";
const ANNOTATION = "@mikro/annotation";

export type LinkableInput = { identifier: string; requires?: { key: string; operator: DescriptorOperator; value?: unknown }[] };

type Linkable = KindFeatureFragment["linkables"][number];

/** The presets a feature's linkables spell, the identifiers it takes bare, and those neither can say (kept as declared). */
export const presetsOf = (linkables: readonly Linkable[]): { presets: ShapePreset[]; identifiers: string[]; kept: LinkableInput[] } => {
  const presets: ShapePreset[] = [];
  const identifiers: string[] = [];
  const kept: LinkableInput[] = [];
  for (const linkable of linkables) {
    if (linkable.identifier === MASK_LABEL && linkable.requires.length === 0) {
      presets.push("mask");
      continue;
    }
    const [only] = linkable.requires;
    const kinds = linkable.requires.length === 1 && only.key === ANNOTATION_KIND && only.operator === DescriptorOperator.In && Array.isArray(only.value) ? (only.value as string[]) : null;
    const spelled = kinds && SHAPE_PRESETS.filter((preset) => preset.kinds?.every((kind) => kinds.includes(kind)));
    const covered = spelled && new Set(spelled.flatMap((preset) => preset.kinds ?? []));
    if (linkable.identifier === ANNOTATION && kinds && covered && kinds.every((kind) => covered.has(kind))) {
      presets.push(...spelled!.map((preset) => preset.value));
      continue;
    }
    if (linkable.requires.length === 0) {
      identifiers.push(linkable.identifier);
      continue;
    }
    kept.push({ identifier: linkable.identifier, requires: linkable.requires.map(({ key, operator, value }) => ({ key, operator, value })) });
  }
  return { presets, identifiers, kept };
};

/** The linkables of these presets, bare identifiers and kept ones; none of them takes anything. */
export const linkablesOf = (presets: readonly ShapePreset[], identifiers: readonly string[], kept: readonly LinkableInput[] = []): LinkableInput[] => {
  const kinds = SHAPE_PRESETS.filter((preset) => presets.includes(preset.value)).flatMap((preset) => preset.kinds ?? []);
  return [
    ...(kinds.length ? [{ identifier: ANNOTATION, requires: [{ key: ANNOTATION_KIND, operator: DescriptorOperator.In, value: kinds }] }] : []),
    ...(presets.includes("mask") ? [{ identifier: MASK_LABEL }] : []),
    ...identifiers.map((identifier) => identifier.trim()).filter(Boolean).map((identifier) => ({ identifier })),
    ...kept,
  ];
};

type FeatureWhen = NonNullable<KindFeatureFragment["when"]>;
type FeatureCondition = FeatureWhen["conditions"][number];

/** One condition in words: "after Immunostaining with anti-AnkG or anti-βIV-spectrin", "after any procedure". */
export const conditionText = (condition: FeatureCondition): string => {
  const after = condition.protocol ? `after ${condition.protocol.name}` : "after any procedure";
  const kinds = condition.appliedKinds.map((kind) => kind.label);
  return kinds.length ? `${after} with ${kinds.join(" or ")}` : after;
};

/**
 * Where a feature is offered, in words: null when everywhere. "Offered first
 * after Immunostaining with anti-AnkG" (SUGGESTION), "Only after …" (RULE:
 * marking it elsewhere is refused).
 */
export const whenText = (when: KindFeatureFragment["when"]): string | null => {
  if (!when || when.conditions.length === 0) return null;
  const conditions = when.conditions.map(conditionText).join("; or ");
  return when.mode === "RULE" ? `Only ${conditions}` : `Offered first ${conditions}`;
};
