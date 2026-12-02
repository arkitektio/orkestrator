import { useEffect, useMemo, useState } from "react";
import type { LabelColorByFragment } from "@/mikro/api/graphql";
import { useAttributeServiceOrNull } from "@/mikro/lib/attributes/AttributeServiceProvider";
import { accessForTable, classColorFor, isDirectEntry, looksNumeric } from "../../../platform/attributes/columnLut";
import { readColumnByObjectIdBatchedCached } from "../../../platform/attributes/columnValueCache";
import { valueWindowOf } from "../../../platform/attributes/valueWindow";
import { DEFAULT_MEASURE_COLORMAP } from "../../../platform/attributes/valueLut";
import { sampleColorMapRgb } from "../../../platform/gpu/colormaps";

/** A shape's colour by its `index`, 0–255 RGB. */
export type IndexColors = ReadonlyMap<number, readonly [number, number, number]>;

/**
 * The active colouring of an annotation layer as one colour per shape index.
 *
 * Only plans whose sample is THIS collection are used (`kind: "annotation"`):
 * a table keyed by the masks under the shapes reaches the same system, and an
 * index read against it returns another object's row. Column entries only; a
 * joined or matrix entry stays authored but undrawn, as on the other layers.
 */
export const useAnnotationColoring = (
  colorBy: LabelColorByFragment | null,
  collection: { id: string; coordinateSystem: { id: string } } | null | undefined,
): IndexColors | null => {
  const service = useAttributeServiceOrNull();
  // Tagged with the request it answers, so a changed request reads as none
  // until its own answer lands (no reset inside the effect).
  const [painted, setPainted] = useState<{ key: string; colors: IndexColors | null } | null>(null);

  const table = colorBy?.table ?? null;
  const column = colorBy?.column ?? null;
  const direct = colorBy ? isDirectEntry(colorBy) : false;
  const collectionId = collection?.id ?? null;
  const systemId = collection?.coordinateSystem.id ?? null;

  const ready = Boolean(service && table && column && direct && collectionId && systemId);
  const key = `${collectionId}|${table}|${column}|${colorBy?.colormap}|${colorBy?.min}|${colorBy?.max}`;

  useEffect(() => {
    if (!service || !table || !column || !direct || !collectionId || !systemId) return;
    let cancelled = false;
    void (async () => {
      const plans = await service.plansFor(systemId);
      const access = accessForTable(plans, table, { kind: "annotation", collectionId });
      if (!access) {
        console.warn(`[annotations] no plan keys table ${table} by collection ${collectionId}`);
        if (!cancelled) setPainted({ key, colors: null });
        return;
      }
      const byIndex = await readColumnByObjectIdBatchedCached(service.engine, access, column);
      if (!cancelled) setPainted({ key, colors: byIndex ? paint(byIndex, colorBy) : null });
    })().catch((error: unknown) => {
      if (!cancelled) console.warn("[annotations] could not resolve the colouring:", error);
    });
    return () => {
      cancelled = true;
    };
    // `colorBy` is read for its palette and window, which `paint` keys on below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [service, table, column, direct, collectionId, systemId, key]);

  return ready && painted?.key === key ? painted.colors : null;
};

const paint = (byIndex: Map<number, unknown>, entry: LabelColorByFragment | null): IndexColors => {
  const out = new Map<number, readonly [number, number, number]>();
  if (looksNumeric(byIndex.values())) {
    const window = valueWindowOf(byIndex, entry);
    const min = entry?.min ?? window.valueMin;
    const max = entry?.max ?? window.valueMax;
    const span = max - min || 1;
    for (const [index, raw] of byIndex) {
      const value = Number(raw);
      if (!Number.isFinite(value)) continue;
      const t = Math.max(0, Math.min(1, (value - min) / span));
      const [r, g, b] = sampleColorMapRgb(entry?.colormap ?? DEFAULT_MEASURE_COLORMAP, t);
      out.set(index, [r * 255, g * 255, b * 255]);
    }
    return out;
  }
  // Categorical: one colour per distinct value, ranked so the palette is stable.
  const ranks = new Map(
    [...new Set([...byIndex.values()].map(String))].sort().map((value, rank) => [value, rank]),
  );
  for (const [index, raw] of byIndex) {
    if (raw == null) continue;
    out.set(index, classColorFor(entry?.colormap, ranks.get(String(raw)) ?? 0));
  }
  return out;
};

/**
 * The shapes with the colouring written into their own stroke and fill, so
 * every draw path (batches, per-shape, placement) paints it, and selection and
 * hover still win (`resolveStyle`). A shape without a row keeps its colours.
 */
export const useColoredAnnotations = <
  A extends { index?: number | null; strokeColor?: number[] | null; fillColor?: number[] | null },
>(
  annotations: readonly A[] | undefined,
  colors: IndexColors | null,
): readonly A[] | undefined =>
  useMemo(() => {
    if (!annotations || !colors) return annotations;
    return annotations.map((annotation) => {
      const rgb = annotation.index == null ? undefined : colors.get(annotation.index);
      if (!rgb) return annotation;
      const fillAlpha = annotation.fillColor?.[3] ?? 90;
      return {
        ...annotation,
        strokeColor: [rgb[0], rgb[1], rgb[2], 255],
        fillColor: [rgb[0], rgb[1], rgb[2], fillAlpha],
      } as A;
    });
  }, [annotations, colors]);
