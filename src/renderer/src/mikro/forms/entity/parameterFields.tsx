import { ChoicesField } from "@/core/forms/ChoicesField";
import { DateField } from "@/core/forms/DateField";
import { SwitchField } from "@/core/forms/SwitchField";
import { FloatField } from "@arkitektio/bsx/ports/forms/FloatField";
import { IntField } from "@arkitektio/bsx/ports/forms/IntField";
import { StringField } from "@arkitektio/bsx/ports/forms/StringField";
import { KindCategory, ParameterType, type ParameterFragment } from "../../api/graphql";
import { KindListField } from "../../components/entity/ReagentFields";
import { columnLabel } from "../../components/entity/parameterKeys";
import { withUnit } from "@/core/util/units";

export type RawValue = string | boolean | string[] | undefined;

/** "495, 519" or "495 → 519" (excitation, emission) or "519" (emission): peaks in nm. */
export const peaksOf = (text: string, key: string): { excitation?: number; emission: number } => {
  const numbers = text.split(/[^0-9.]+/).filter(Boolean).map(Number);
  if (numbers.length === 0 || numbers.length > 2 || numbers.some(Number.isNaN))
    throw new Error(`${key} is its peaks in nm: "495, 519" (excitation, emission) or "519"`);
  return numbers.length === 2 ? { excitation: numbers[0], emission: numbers[1]! } : { emission: numbers[0]! };
};

/** "0.65, 0.70, 0.29": an RGB optical density, three numbers none negative. */
export const vectorOf = (text: string, what: string): number[] => {
  const numbers = text.split(/[^0-9.eE-]+/).filter(Boolean).map(Number);
  if (numbers.length !== 3 || numbers.some((n) => Number.isNaN(n) || n < 0))
    throw new Error(`${what} is three optical densities, red, green, blue: "0.65, 0.70, 0.29"`);
  return numbers;
};

/** "540" (absorbance, nm), "0.65, 0.70, 0.29" (vector), or both split by ";": a stain. */
export const stainOf = (text: string, key: string): { absorbance?: number; vector?: number[] } => {
  const stain: { absorbance?: number; vector?: number[] } = {};
  for (const part of text.split(";").map((p) => p.trim()).filter(Boolean)) {
    if (part.split(/[^0-9.eE-]+/).filter(Boolean).length === 3) stain.vector = vectorOf(part, key);
    else if (!Number.isNaN(Number.parseFloat(part))) stain.absorbance = Number.parseFloat(part);
    else throw new Error(`${key} is a stain: "540" (absorbance, nm), "0.65, 0.70, 0.29" (vector), or both split by ";"`);
  }
  if (stain.absorbance === undefined && !stain.vector) throw new Error(`${key} is a stain: its absorbance in nm, its vector, or both`);
  return stain;
};

const labelOf = (spec: ParameterFragment) => withUnit(columnLabel(spec), spec.unit);

/** What it means, and for a number the range it may take: under the field. */
const describe = (spec: ParameterFragment): string | undefined => {
  const range =
    spec.min != null && spec.max != null ? `From ${spec.min} to ${spec.max}.` : spec.min != null ? `At least ${spec.min}.` : spec.max != null ? `At most ${spec.max}.` : "";
  return [spec.description?.trim(), range].filter(Boolean).join(" ") || undefined;
};

/**
 * One input per declared parameter, at `<name>.<index>`. `only` leaves some
 * out without moving the others: each keeps its index in `specs`, which is
 * what `parameterValues` reads them by.
 */
export const ParameterFields = ({ name, specs, only }: { name: string; specs: readonly ParameterFragment[]; only?: (spec: ParameterFragment) => boolean }) => (
  <>
    {specs.map((spec, index) => {
      if (only && !only(spec)) return null;
      const field = `${name}.${index}`;
      switch (spec.type) {
        case ParameterType.Float:
          return <FloatField key={spec.key} name={field} label={labelOf(spec)} description={describe(spec)} />;
        case ParameterType.Int:
          return <IntField key={spec.key} name={field} label={labelOf(spec)} description={describe(spec)} />;
        case ParameterType.Bool:
          return <SwitchField key={spec.key} name={field} label={labelOf(spec)} description={describe(spec)} />;
        case ParameterType.Choice:
          return (
            <ChoicesField
              key={spec.key}
              name={field}
              label={labelOf(spec)}
              description={describe(spec)}
              options={(spec.choices ?? []).map((c) => ({ label: c.label?.trim() || c.value, value: c.value }))}
            />
          );
        case ParameterType.Date:
          return <DateField key={spec.key} name={field} label={labelOf(spec)} description={describe(spec)} placeholder="No date" />;
        case ParameterType.Kinds:
          return (
            <div key={spec.key} className="col-span-2">
              <KindListField name={field} label={labelOf(spec)} description="Search the kinds, or type a new one." category={KindCategory.Structure} />
            </div>
          );
        case ParameterType.Peaks:
          return <StringField key={spec.key} name={field} label={`${spec.key} (nm)`} placeholder="495, 519" description="Excitation, emission; or emission alone" />;
        case ParameterType.Stain:
          return <StringField key={spec.key} name={field} label={spec.key} placeholder="540; 0.65, 0.70, 0.29" description="Absorbance (nm); stain vector (red, green, blue); either or both" />;
        default:
          return <StringField key={spec.key} name={field} label={labelOf(spec)} />;
      }
    })}
  </>
);

/** The typed values the server checks: numbers as numbers, booleans as booleans; blanks left out. */
export const parameterValues = (specs: readonly ParameterFragment[], raw: readonly RawValue[] = []): Record<string, unknown> => {
  const values: Record<string, unknown> = {};
  specs.forEach((spec, index) => {
    const value = raw[index];
    if (spec.type === ParameterType.Bool) {
      if (value !== undefined) values[spec.key] = Boolean(value);
      return;
    }
    if (spec.type === ParameterType.Kinds) {
      if (Array.isArray(value) && value.length) values[spec.key] = value.map(String);
      return;
    }
    if (value === undefined || value === "" || Array.isArray(value)) return;
    if (spec.type === ParameterType.Peaks) {
      values[spec.key] = peaksOf(String(value), spec.key);
      return;
    }
    if (spec.type === ParameterType.Stain) {
      values[spec.key] = stainOf(String(value), spec.key);
      return;
    }
    if (spec.type === ParameterType.String || spec.type === ParameterType.Choice || spec.type === ParameterType.Date) {
      values[spec.key] = String(value);
      return;
    }
    const number = Number(value);
    if (Number.isNaN(number) || (spec.type === ParameterType.Int && !Number.isInteger(number))) {
      throw new Error(`${spec.key} is ${spec.type === ParameterType.Int ? "a whole number" : "a number"}, not ${JSON.stringify(value)}`);
    }
    if (spec.min != null && number < spec.min) throw new Error(`${spec.key} is at least ${spec.min}, not ${number}`);
    if (spec.max != null && number > spec.max) throw new Error(`${spec.key} is at most ${spec.max}, not ${number}`);
    values[spec.key] = number;
  });
  return values;
};

/** Stored values back into the form's order. */
export const rawValues = (specs: readonly ParameterFragment[], values: unknown): RawValue[] => {
  const record = (values ?? {}) as Record<string, unknown>;
  return specs.map((spec) => {
    const value = record[spec.key];
    if (value === undefined || value === null) return undefined;
    if (spec.type === ParameterType.Kinds) return Array.isArray(value) ? value.map(String) : [];
    if (spec.type === ParameterType.Peaks) {
      const peaks = value as { excitation?: number | null; emission?: number };
      return peaks.excitation != null ? `${peaks.excitation}, ${peaks.emission}` : String(peaks.emission ?? "");
    }
    if (spec.type === ParameterType.Stain) {
      const stain = value as { absorbance?: number | null; vector?: number[] | null };
      return [stain.absorbance != null ? String(stain.absorbance) : "", stain.vector?.join(", ") ?? ""].filter(Boolean).join("; ");
    }
    return typeof value === "boolean" ? value : String(value);
  });
};
