import { ChoicesField } from "@/core/forms/ChoicesField";
import { Button } from "@/core/ui/button";
import { StringField } from "@arkitektio/bsx/ports/forms/StringField";
import { Plus, X } from "lucide-react";
import { useFieldArray, useFormContext, useWatch } from "react-hook-form";
import { ParameterType, type ParameterFragment } from "../../api/graphql";

/** One declared parameter or attribute as the form holds it; `choices` comma-separated. */
export type DeclarationRow = { key: string; type: ParameterType; unit: string; choices: string };

const TYPES = Object.values(ParameterType).map((value) => ({ label: value.toLowerCase(), value }));

export const declarationRows = (specs?: readonly ParameterFragment[] | null): DeclarationRow[] =>
  (specs ?? []).map((p) => ({ key: p.key, type: p.type, unit: p.unit ?? "", choices: (p.choices ?? []).join(", ") }));

export const declarationsOf = (rows: DeclarationRow[] = []) =>
  rows
    .filter((row) => row.key.trim())
    .map((row) => ({
      key: row.key.trim(),
      type: row.type,
      unit: row.unit.trim() || undefined,
      choices:
        row.type === ParameterType.Choice
          ? row.choices
              .split(",")
              .map((c) => c.trim())
              .filter(Boolean)
          : undefined,
    }));

const Row = ({ name, onRemove, placeholder }: { name: string; onRemove: () => void; placeholder: string }) => {
  const type = useWatch({ name: `${name}.type` });
  return (
    <div className="grid grid-cols-[1fr_8rem_1fr_auto] items-end gap-2">
      <StringField name={`${name}.key`} label="Key" placeholder={placeholder} />
      <ChoicesField name={`${name}.type`} label="Type" options={TYPES} />
      {type === ParameterType.Choice ? (
        <StringField name={`${name}.choices`} label="Choices" placeholder="WT, HET, KO" />
      ) : (
        <StringField name={`${name}.unit`} label="Unit" placeholder={type === ParameterType.Date ? "" : "µl"} />
      )}
      <Button type="button" variant="ghost" size="icon" onClick={onRemove} aria-label="Remove">
        <X className="h-4 w-4" />
      </Button>
    </div>
  );
};

/** Rows of `{key, type, unit, choices}` at `name`: a protocol's or role's parameters, a kind's attributes. */
export const ParameterDeclarations = ({
  name,
  title,
  add = "Parameter",
  placeholder = "volume",
}: {
  name: string;
  title: string;
  add?: string;
  placeholder?: string;
}) => {
  const { control } = useFormContext();
  const { fields, append, remove } = useFieldArray({ control, name });
  return (
    <fieldset className="grid gap-2">
      <legend className="text-sm font-medium">{title}</legend>
      {fields.map((field, index) => (
        <Row key={field.id} name={`${name}.${index}`} onRemove={() => remove(index)} placeholder={placeholder} />
      ))}
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="justify-self-start"
        onClick={() => append({ key: "", type: ParameterType.Float, unit: "", choices: "" })}
      >
        <Plus className="mr-1 h-3 w-3" /> {add}
      </Button>
    </fieldset>
  );
};
