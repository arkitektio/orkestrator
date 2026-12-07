import { formatUnit } from "@/core/util/units";

type Scalar = { magnitude?: number | null; unit?: string | null; code?: string | null };

/** `"12.4 µm"` or the code. */
export const scalarValue = ({ magnitude, unit, code }: Scalar): string => {
  if (code != null) return code;
  if (magnitude == null) return "—";
  const number = Number.isInteger(magnitude) ? String(magnitude) : magnitude.toPrecision(4);
  return unit ? `${number} ${formatUnit(unit) ?? unit}` : number;
};
