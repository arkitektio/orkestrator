import { sampleColorMapRgb, sampleCurveValue, sampleStopsRgb } from "../gpu/colormaps";
import { effectiveScalarTransfer, type TransferFn } from "../model/renderGraph";

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/**
 * The colour a value is drawn in, by the brick shaders' own steps: window,
 * gamma, invert, the LUT row (`buildColormapAtlas`), times the intensity once
 * more. `range` stands in for an open end of the window.
 */
export const transferColor = (transfer: TransferFn, value: number, range: readonly [number, number]): string => {
  const { climMin, climMax, gamma } = effectiveScalarTransfer(transfer);
  const min = climMin ?? range[0];
  const max = climMax ?? range[1];
  const windowed = clamp01((value - min) / Math.max(max - min, 1e-5)) ** Math.max(gamma, 1e-4);
  const t = transfer.invert ? 1 - windowed : windowed;
  const at = transfer.stops && transfer.stops.length >= 2 ? sampleCurveValue(transfer.stops, t) : t;
  const custom = transfer.colorStops && transfer.colorStops.length >= 2 ? transfer.colorStops : null;
  const row = custom
    ? sampleStopsRgb(custom, at)
    : transfer.colormap == null && transfer.color
      ? [0, 1, 2].map((i) => ((transfer.color![i] ?? 0) / 255) * (at === t ? 1 : at))
      : sampleColorMapRgb(transfer.colormap, at, transfer.color);
  return `rgb(${row.map((one) => Math.round(clamp01(one * t) * 255)).join(", ")})`;
};
