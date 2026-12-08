import { ChoicesField } from "@/core/forms/ChoicesField";
import { SwitchField } from "@/core/forms/SwitchField";
import { FloatField } from "@arkitektio/bsx/ports/forms/FloatField";
import { IntField } from "@arkitektio/bsx/ports/forms/IntField";
import { StringField } from "@arkitektio/bsx/ports/forms/StringField";
import { ParameterType, type ParameterFragment } from "../../api/graphql";

export type RawValue = string | boolean | undefined;

const labelOf = (spec: ParameterFragment) => (spec.unit ? `${spec.key} (${spec.unit})` : spec.key);

/** One input per declared parameter, at `<name>.<index>`. */
export const ParameterFields = ({ name, specs }: { name: string; specs: readonly ParameterFragment[] }) => (
  <>
    {specs.map((spec, index) => {
      const field = `${name}.${index}`;
      switch (spec.type) {
        case ParameterType.Float:
          return <FloatField key={spec.key} name={field} label={labelOf(spec)} />;
        case ParameterType.Int:
          return <IntField key={spec.key} name={field} label={labelOf(spec)} />;
        case ParameterType.Bool:
          return <SwitchField key={spec.key} name={field} label={labelOf(spec)} />;
        case ParameterType.Choice:
          return (
            <ChoicesField
              key={spec.key}
              name={field}
              label={labelOf(spec)}
              options={(spec.choices ?? []).map((c) => ({ label: c, value: c }))}
            />
          );
        case ParameterType.Date:
          return <StringField key={spec.key} name={field} label={labelOf(spec)} placeholder="YYYY-MM-DD" />;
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
    if (value === undefined || value === "") return;
    if (spec.type === ParameterType.String || spec.type === ParameterType.Choice || spec.type === ParameterType.Date) {
      values[spec.key] = String(value);
      return;
    }
    const number = Number(value);
    if (Number.isNaN(number) || (spec.type === ParameterType.Int && !Number.isInteger(number))) {
      throw new Error(`${spec.key} is ${spec.type === ParameterType.Int ? "a whole number" : "a number"}, not ${JSON.stringify(value)}`);
    }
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
    return typeof value === "boolean" ? value : String(value);
  });
};
