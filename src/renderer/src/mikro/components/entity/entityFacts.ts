/** Small pure helpers for entities, protocols and mentions (RFC-13). */

/** `2026-11-04`, the local day. */
/** A day as `2026-12-10`; a measurement's unknown time as "unknown date". */
export const dayLabel = (when?: string | null): string =>
  when ? new Date(when).toLocaleDateString("sv-SE") : "unknown date";

type ParameterSpec = { key: string; unit?: string | null };

/** One who took part; no `entity` where nobody knows which it was. */
export type ParticipantLike = { entity?: { id: string; name: string } | null; kind: { label: string } };

/** "Mouse 7", or "unknown Mouse". */
export const participantLabel = ({ entity, kind }: ParticipantLike): string => entity?.name ?? `unknown ${kind.label}`;

/** `"lot 2291 · volume 1 µl"`: values in declared order, each with its unit. */
export const formatParameters = (values: unknown, specs: readonly ParameterSpec[] = []): string => {
  if (!values || typeof values !== "object") return "";
  const record = values as Record<string, unknown>;
  const units = new Map(specs.map((spec) => [spec.key, spec.unit]));
  const keys = [...specs.map((spec) => spec.key).filter((key) => key in record), ...Object.keys(record).filter((key) => !units.has(key))];
  return keys
    .map((key) => {
      const unit = units.get(key);
      return `${key} ${String(record[key])}${unit ? ` ${unit}` : ""}`;
    })
    .join(" · ");
};

type Nested = { id: string; name: string; partOf?: Nested | null };

/** What it is part of, outermost first. */
export const ancestorsOf = (entity: { partOf?: Nested | null }): { id: string; name: string }[] => {
  const chain: { id: string; name: string }[] = [];
  for (let at = entity.partOf; at; at = at.partOf) chain.unshift({ id: at.id, name: at.name });
  return chain;
};

/** `"c 1"` for a channel anchor, `""` for the whole container. */
export const coordinatesLabel = (coordinates: unknown): string => {
  if (!coordinates || typeof coordinates !== "object") return "";
  return Object.entries(coordinates as Record<string, unknown>)
    .map(([axis, value]) => `${axis} ${String(value)}`)
    .join(", ");
};
