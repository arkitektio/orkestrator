import { CurveKind, type DetailPartFragment, type OpticalCurveFragment } from "@/mikro/api/graphql";
import { toNanometers } from "../lightpath/lightPathModel";

export type CurveName = "transmission" | "reflection" | "emission" | "sensitivity";
/** Read off a chart: `points` as measured, or `windows` where it is all or nothing. An open end is null. */
export type DrawnCurve = {
  name: CurveName;
  points: readonly (readonly [nm: number, value: number])[];
  windows: readonly { min: number | null; max: number | null }[];
};

const NAMES: readonly CurveName[] = ["transmission", "reflection", "emission", "sensitivity"];

const drawnCurve = (name: CurveName, curve: OpticalCurveFragment): DrawnCurve | null => {
  const edge = toNanometers(curve.edge);
  const windows =
    curve.kind === CurveKind.Bands
      ? (curve.bands ?? []).map(({ min, max }) => ({ min: toNanometers(min), max: toNanometers(max) }))
      : edge === null
        ? []
        : curve.kind === CurveKind.LongPass
          ? [{ min: edge, max: null }]
          : curve.kind === CurveKind.ShortPass
            ? [{ min: null, max: edge }]
            : [];
  const points =
    curve.kind === CurveKind.Table
      ? (curve.points ?? [])
          .flatMap(({ wavelength, value }) => {
            const nm = toNanometers(wavelength);
            return nm === null ? [] : [[nm, value] as const];
          })
          .sort((a, b) => a[0] - b[0])
      : [];
  return windows.length > 0 || points.length > 1 ? { name, points, windows } : null;
};

export const drawnCurves = (optics: DetailPartFragment["optics"]): DrawnCurve[] =>
  NAMES.flatMap((name) => {
    const curve = optics?.[name];
    return (curve && drawnCurve(name, curve)) || [];
  });

/** The wavelengths to show: all that is said, with room beside it, at least what can be seen. */
export const curveSpan = (curves: readonly DrawnCurve[]): { from: number; to: number } => {
  const said = curves.flatMap(({ points, windows }) => [
    ...points.map(([nm]) => nm),
    ...windows.flatMap(({ min, max }) => [min, max].filter((nm) => nm !== null)),
  ]);
  return {
    from: said.reduce((low, nm) => Math.min(low, nm - 20), 400),
    to: said.reduce((high, nm) => Math.max(high, nm + 20), 700),
  };
};
