import { keyOf } from "../../components/entity/parameterKeys";
import { Button } from "@/core/ui/button";
import { Input } from "@/core/ui/input";
import { Boxes, Calendar, Hash, ListChecks, Plus, Ruler, Sparkles, ToggleLeft, Type, X } from "lucide-react";
import { useFieldArray, useFormContext, useWatch } from "react-hook-form";
import { ParameterType, type ParameterFragment } from "../../api/graphql";
import { type IconChoice, IconChoices } from "../../components/entity/reagentIcons";

/** One declared parameter or attribute as the form holds it; `choices` comma-separated. */
export type DeclarationRow = { key: string; type: ParameterType; unit: string; choices: string };

export const DECLARATION_TYPES: IconChoice<ParameterType>[] = [
  { value: ParameterType.Float, label: "Number", icon: Ruler },
  { value: ParameterType.Int, label: "Whole number", icon: Hash },
  { value: ParameterType.String, label: "Text", icon: Type },
  { value: ParameterType.Bool, label: "Yes / no", icon: ToggleLeft },
  { value: ParameterType.Choice, label: "One of…", icon: ListChecks },
  { value: ParameterType.Date, label: "Date", icon: Calendar },
];

/** A kind's columns also hold kinds (a reporter it bears) and peaks (where it fluoresces); a protocol's parameters do not. */
const COLUMN_TYPES: IconChoice<ParameterType>[] = [
  ...DECLARATION_TYPES,
  { value: ParameterType.Kinds, label: "Kinds", icon: Boxes },
  { value: ParameterType.Peaks, label: "Peaks", icon: Sparkles },
];

export const blankDeclaration = (): DeclarationRow => ({ key: "", type: ParameterType.Float, unit: "", choices: "" });

export const declarationRows = (specs?: readonly ParameterFragment[] | null): DeclarationRow[] =>
  (specs ?? []).map((p) => ({ key: p.key, type: p.type, unit: p.unit ?? "", choices: (p.choices ?? []).join(", ") }));

export const declarationsOf = (rows: DeclarationRow[] = []) =>
  rows
    // "is ugly" is sent as "is_ugly": the server takes letters, digits and underscores.
    .filter((row) => keyOf(row.key))
    .map((row) => ({
      key: keyOf(row.key),
      type: row.type,
      unit: (row.type === ParameterType.Float || row.type === ParameterType.Int) && row.unit.trim() ? row.unit.trim() : undefined,
      choices:
        row.type === ParameterType.Choice
          ? row.choices
              .split(",")
              .map((c) => c.trim())
              .filter(Boolean)
          : undefined,
    }));

/** One declaration's inputs at `name`: its name, its sort by a pill, then a unit or choices. `stacked` puts them under each other (a popover). */
export const DeclarationRowFields = ({
  name,
  onRemove,
  placeholder,
  stacked,
  columns,
}: {
  name: string;
  onRemove?: () => void;
  placeholder: string;
  stacked?: boolean;
  /** A kind's column: it may also hold kinds or peaks. */
  columns?: boolean;
}) => {
  const { register, setValue } = useFormContext();
  const type = (useWatch({ name: `${name}.type` }) as ParameterType | undefined) ?? ParameterType.Float;
  const numeric = type === ParameterType.Float || type === ParameterType.Int;
  return (
    <div className={stacked ? "grid gap-2" : "flex flex-wrap items-center gap-2"}>
      <Input className={stacked ? "h-8" : "h-8 w-44"} placeholder={placeholder} aria-label="Name" autoFocus={stacked} {...register(`${name}.key`)} />
      <IconChoices compact label="Sort of value" options={columns ? COLUMN_TYPES : DECLARATION_TYPES} value={type} onChange={(next) => setValue(`${name}.type`, next, { shouldDirty: true })} />
      {numeric && <Input className="h-8 w-20" placeholder="µl" aria-label="Unit" {...register(`${name}.unit`)} />}
      {type === ParameterType.Choice && <Input className="h-8 w-56" placeholder="WT, HET, KO" aria-label="Choices" {...register(`${name}.choices`)} />}
      {onRemove && (
        <Button type="button" variant="ghost" size="icon" className="ml-auto" onClick={onRemove} aria-label={columns ? "Archive" : "Remove"} title={columns ? "Archive: its values are kept, and it can be restored" : undefined}>
          <X className="h-4 w-4" />
        </Button>
      )}
    </div>
  );
};

/**
 * Rows of `{key, type, unit, choices}` at `name`: a protocol's or a
 * participant's parameters, a kind's attributes. Each is a name and what sort
 * of value it is, picked by a pill; a number asks for its unit, "one of" for
 * its choices.
 */
export const ParameterDeclarations = ({
  name,
  title,
  empty,
  add = "Add",
  placeholder = "volume",
  columns,
}: {
  name: string;
  /** A kind's columns: kinds and peaks too, and one taken away is archived. */
  columns?: boolean;
  /** A heading; left out where a panel already names it. */
  title?: string;
  empty?: string;
  add?: string;
  placeholder?: string;
}) => {
  const { control } = useFormContext();
  const { fields, append, remove } = useFieldArray({ control, name });
  return (
    <div className="grid gap-2">
      {title && <span className="text-sm font-medium">{title}</span>}
      {fields.length === 0 && empty && <p className="text-sm text-muted-foreground">{empty}</p>}
      {fields.map((field, index) => (
        <DeclarationRowFields key={field.id} name={`${name}.${index}`} onRemove={() => remove(index)} placeholder={placeholder} columns={columns} />
      ))}
      <Button type="button" variant="outline" size="sm" className="justify-self-start" onClick={() => append(blankDeclaration())}>
        <Plus className="mr-1 h-3 w-3" /> {add}
      </Button>
    </div>
  );
};
