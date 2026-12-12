import { AxisType, type AxisConstraintInput } from "../../api/graphql";

/**
 * A dataset's shape as the axis filter builds it: per axis type, how many such
 * axes it has and how large each is at full resolution. One rule per type,
 * read by the server as `RootFilter.axes` / `ArrayDatasetFilter.axes` (every
 * rule must hold). Pure: the pill, the URL and the schematic all read this.
 */

/** How many axes of the type: any number (only the size matters), none, at least n, exactly n. */
export type AxisCount = { op: "none" } | { op: "gte" | "exact"; n: number };

export type AxisRule = {
  type: AxisType;
  count: AxisCount;
  /** Each counted axis has at least this many positions. */
  minSize?: number;
};

export type AxisShape = AxisRule[];

/** The types offered, in the order a shape reads (c · t · z · y · x, the rest after). */
export const SHAPE_TYPES: readonly AxisType[] = [
  AxisType.Space,
  AxisType.Channel,
  AxisType.Time,
  AxisType.Spectrum,
  AxisType.Microtime,
  AxisType.Index,
  AxisType.Category,
];

export const TYPE_WORD: Partial<Record<AxisType, { one: string; many: string; short: string }>> = {
  [AxisType.Space]: { one: "spatial axis", many: "spatial axes", short: "space" },
  [AxisType.Channel]: { one: "channel axis", many: "channel axes", short: "channel" },
  [AxisType.Time]: { one: "time axis", many: "time axes", short: "time" },
  [AxisType.Spectrum]: { one: "spectral axis", many: "spectral axes", short: "spectrum" },
  [AxisType.Microtime]: { one: "lifetime axis", many: "lifetime axes", short: "lifetime" },
  [AxisType.Index]: { one: "index axis", many: "index axes", short: "index" },
  [AxisType.Category]: { one: "category axis", many: "category axes", short: "category" },
};
const word = (type: AxisType) => TYPE_WORD[type] ?? { one: `${type.toLowerCase()} axis`, many: `${type.toLowerCase()} axes`, short: type.toLowerCase() };

/** The server's constraints: one per rule, every one must hold. */
export const axisConstraints = (shape: AxisShape): AxisConstraintInput[] =>
  shape.map((rule) => ({
    type: rule.type,
    count: rule.count.op === "none" ? { exact: 0 } : rule.count.op === "exact" ? { exact: rule.count.n } : { gte: rule.count.n },
    ...(rule.minSize && rule.count.op !== "none" ? { size: { gte: rule.minSize } } : {}),
  }));

/** `SPACE:2+:512,TIME:0`: a shape in the URL. `n+` at least, `n` exactly, `0` none. */
export const encodeShape = (shape: AxisShape): string =>
  shape
    .map((rule) => {
      const count = rule.count.op === "none" ? "0" : rule.count.op === "gte" ? `${rule.count.n}+` : `${rule.count.n}`;
      return [rule.type, count, ...(rule.minSize && rule.count.op !== "none" ? [String(rule.minSize)] : [])].join(":");
    })
    .join(",");

/** The shape a URL holds; a part that does not parse (a hand-edited link) drops out. */
export const decodeShape = (text: string | null | undefined): AxisShape => {
  if (!text) return [];
  const types = new Set<string>(Object.values(AxisType));
  const seen = new Set<string>();
  return text.split(",").flatMap((part): AxisRule[] => {
    const [type, count, size] = part.split(":");
    if (!type || !types.has(type) || seen.has(type) || !count) return [];
    const match = /^(\d+)(\+?)$/.exec(count);
    if (!match) return [];
    seen.add(type);
    const n = Number(match[1]);
    const minSize = size && /^\d+$/.test(size) && Number(size) > 0 ? Number(size) : undefined;
    if (n === 0 && !match[2]) return [{ type: type as AxisType, count: { op: "none" } }];
    return [{ type: type as AxisType, count: { op: match[2] ? "gte" : "exact", n }, ...(minSize ? { minSize } : {}) }];
  });
};

const countWords = (rule: AxisRule): string => {
  const { one, many } = word(rule.type);
  if (rule.count.op === "none") return `no ${many}`;
  const { n } = rule.count;
  const noun = n === 1 && rule.count.op === "exact" ? one : many;
  if (rule.count.op === "exact") return `exactly ${n} ${noun}`;
  return n <= 1 ? `a ${one}` : `at least ${n} ${noun}`;
};

/** "at least 2 spatial axes of 512 or more, no time axes": the shape in words. */
export const shapeSentence = (shape: AxisShape): string =>
  shape.length === 0
    ? "Any shape"
    : shape
        .map((rule) => (rule.minSize && rule.count.op !== "none" ? `${countWords(rule)} of ${rule.minSize} or more` : countWords(rule)))
        .join(", ");

/** "2+ space ≥512 · no time": the shape on the pill. */
export const shapeLabel = (shape: AxisShape): string =>
  shape.length === 0
    ? "Any shape"
    : shape
        .map((rule) => {
          const { short } = word(rule.type);
          if (rule.count.op === "none") return `no ${short}`;
          const count = rule.count.op === "gte" ? (rule.count.n <= 1 ? "" : `${rule.count.n}+ `) : `${rule.count.n} `;
          return `${count}${short}${rule.minSize ? ` ≥${rule.minSize}` : ""}`;
        })
        .join(" · ");

/** Replace (or add) the rule for its type; `null` takes the type's rule out. */
export const setRule = (shape: AxisShape, type: AxisType, rule: Omit<AxisRule, "type"> | null): AxisShape => {
  const rest = shape.filter((entry) => entry.type !== type);
  const next = rule ? [...rest, { type, ...rule }] : rest;
  return next.sort((a, b) => SHAPE_TYPES.indexOf(a.type) - SHAPE_TYPES.indexOf(b.type));
};

/**
 * What the schematic draws: a plane (2 spatial axes) or a block (3 or more),
 * dashed when space is left open; channels as tinted layers behind it, time as
 * frames trailing it (2 or 3 of each, their size if one is asked); the types
 * ruled out, and the other types asked for, as words under it.
 */
export const schematicOf = (shape: AxisShape) => {
  const at = (type: AxisType) => shape.find((rule) => rule.type === type);
  const asked = (type: AxisType) => {
    const rule = at(type);
    return rule && rule.count.op !== "none" ? rule : undefined;
  };
  const layers = (rule: AxisRule | undefined) => (rule ? Math.min(3, Math.max(2, rule.minSize ?? 2)) : 0);
  const space = asked(AxisType.Space);
  return {
    space: space && space.count.op !== "none" ? (space.count.n >= 3 ? 3 : 2) : 2,
    spaceOpen: !space,
    spaceSize: space?.minSize,
    channels: layers(asked(AxisType.Channel)),
    frames: layers(asked(AxisType.Time)),
    none: shape.filter((rule) => rule.count.op === "none").map((rule) => rule.type),
    others: shape
      .filter((rule) => rule.count.op !== "none" && ![AxisType.Space, AxisType.Channel, AxisType.Time].includes(rule.type))
      .map((rule) => rule.type),
  };
};

/** Common shapes, one click each. */
export const SHAPE_PRESETS: readonly { key: string; label: string; shape: AxisShape }[] = [
  { key: "2d", label: "2D image", shape: [{ type: AxisType.Space, count: { op: "exact", n: 2 } }] },
  { key: "zstack", label: "Z-stack", shape: [{ type: AxisType.Space, count: { op: "gte", n: 3 } }] },
  {
    key: "multichannel",
    label: "Multichannel",
    shape: [
      { type: AxisType.Space, count: { op: "gte", n: 2 } },
      { type: AxisType.Channel, count: { op: "gte", n: 1 }, minSize: 2 },
    ],
  },
  {
    key: "timelapse",
    label: "Time-lapse",
    shape: [
      { type: AxisType.Space, count: { op: "gte", n: 2 } },
      { type: AxisType.Time, count: { op: "gte", n: 1 }, minSize: 2 },
    ],
  },
  { key: "still", label: "No time", shape: [{ type: AxisType.Time, count: { op: "none" } }] },
];
