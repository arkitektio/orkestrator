import { keyLabel, keyOf } from "../../components/entity/parameterKeys";
import { Button } from "@/core/ui/button";
import { Input } from "@/core/ui/input";
import { type ReactNode, useRef, useState } from "react";
import { Boxes, Calendar, Droplet, GripVertical, Hash, ListChecks, Lock, Plus, Ruler, Sparkles, ToggleLeft, Type, X } from "lucide-react";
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

/** A kind's columns also hold kinds (a reporter it bears), peaks (where it fluoresces) and stains (how it absorbs); a protocol's parameters do not. */
const COLUMN_TYPES: IconChoice<ParameterType>[] = [
  ...DECLARATION_TYPES,
  { value: ParameterType.Kinds, label: "Kinds", icon: Boxes },
  { value: ParameterType.Peaks, label: "Peaks", icon: Sparkles },
  { value: ParameterType.Stain, label: "Stain", icon: Droplet },
];

export const blankDeclaration = (): DeclarationRow => ({ key: "", type: ParameterType.Float, unit: "", choices: "" });

export const declarationRows = (specs?: readonly ParameterFragment[] | null): DeclarationRow[] =>
  (specs ?? []).map((p) => ({ key: p.key, type: p.type, unit: p.unit ?? "", choices: (p.choices ?? []).map((c) => c.value).join(", ") }));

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
              .map((value) => ({ value }))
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

/** A row that cannot be changed here: its name and sort, and why. */
const LockedRow = ({ row, reason }: { row: DeclarationRow; reason: ReactNode }) => {
  const sort = COLUMN_TYPES.find((choice) => choice.value === row.type);
  const Icon = sort?.icon ?? Lock;
  return (
    <div className="flex flex-1 flex-wrap items-center gap-x-3 gap-y-1 rounded-md border border-dashed px-3 py-1.5">
      <span className="text-sm font-medium">{keyLabel(row.key)}</span>
      <span className="flex items-center gap-1 text-xs text-muted-foreground">
        <Icon className="h-3 w-3" /> {sort?.label ?? row.type.toLowerCase()}
      </span>
      <span className="ml-auto flex items-center gap-1 text-xs text-muted-foreground">
        <Lock className="h-3 w-3" /> {reason}
      </span>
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
  locked,
  sortable,
}: {
  name: string;
  /** Why a row cannot be changed here (a column a behaviour fills), or nothing. It is kept as it is, and can still be moved. */
  locked?: (row: DeclarationRow) => ReactNode | undefined;
  /** Rows can be put in order: dragged by their grip, or moved with the arrow keys on it. The order is kept (a kind's table shows its columns so). */
  sortable?: boolean;
  /** A kind's columns: kinds and peaks too, and one taken away is archived. */
  columns?: boolean;
  /** A heading; left out where a panel already names it. */
  title?: string;
  empty?: string;
  add?: string;
  placeholder?: string;
}) => {
  const { control } = useFormContext();
  const { fields, append, remove, move } = useFieldArray({ control, name });
  // Read live: a row is locked by what it is now, not what it was loaded as.
  const rows = (useWatch({ control, name }) as DeclarationRow[] | undefined) ?? [];
  const dragged = useRef<number | null>(null);
  const [over, setOver] = useState<number | null>(null);
  return (
    <div className="grid gap-2">
      {title && <span className="text-sm font-medium">{title}</span>}
      {fields.length === 0 && empty && <p className="text-sm text-muted-foreground">{empty}</p>}
      {fields.map((field, index) => {
        const row = rows[index] ?? (field as unknown as DeclarationRow);
        const reason = locked?.(row);
        const body = reason ? (
          <LockedRow row={row} reason={reason} />
        ) : (
          <DeclarationRowFields name={`${name}.${index}`} onRemove={() => remove(index)} placeholder={placeholder} columns={columns} />
        );
        if (!sortable) return <div key={field.id}>{body}</div>;
        return (
          <div
            key={field.id}
            className={`flex items-center gap-1 rounded-md ${over === index ? "ring-1 ring-primary" : ""}`}
            onDragOver={(event) => {
              if (dragged.current === null) return;
              event.preventDefault();
              setOver(index);
            }}
            onDragLeave={() => setOver((now) => (now === index ? null : now))}
            onDrop={(event) => {
              event.preventDefault();
              if (dragged.current !== null && dragged.current !== index) move(dragged.current, index);
              dragged.current = null;
              setOver(null);
            }}
          >
            <button
              type="button"
              draggable
              className="cursor-grab rounded p-1 text-muted-foreground hover:bg-muted focus-visible:outline focus-visible:outline-1 focus-visible:outline-primary active:cursor-grabbing"
              aria-label={`Move ${keyLabel(row.key) || "this row"}: drag, or use the arrow keys`}
              title="Drag to put it in order, or focus it and press ↑ / ↓"
              onDragStart={(event) => {
                dragged.current = index;
                event.dataTransfer.effectAllowed = "move";
                // Drag the whole row's picture, not just the grip.
                const rowElement = event.currentTarget.parentElement;
                if (rowElement) event.dataTransfer.setDragImage(rowElement, 12, 12);
              }}
              onDragEnd={() => {
                dragged.current = null;
                setOver(null);
              }}
              onKeyDown={(event) => {
                const to = event.key === "ArrowUp" ? index - 1 : event.key === "ArrowDown" ? index + 1 : -1;
                if (to < 0 || to >= fields.length) return;
                event.preventDefault();
                move(index, to);
                // Keep the focus on the grip that moved.
                const list = event.currentTarget.parentElement?.parentElement;
                requestAnimationFrame(() => (list?.querySelectorAll<HTMLButtonElement>("button[draggable]")[to])?.focus());
              }}
            >
              <GripVertical className="h-4 w-4" />
            </button>
            <div className="min-w-0 flex-1">{body}</div>
          </div>
        );
      })}
      <Button type="button" variant="outline" size="sm" className="justify-self-start" onClick={() => append(blankDeclaration())}>
        <Plus className="mr-1 h-3 w-3" /> {add}
      </Button>
    </div>
  );
};
