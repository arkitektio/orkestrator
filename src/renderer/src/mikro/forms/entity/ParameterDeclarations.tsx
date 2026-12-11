import { columnLabel, keyLabel, keyOf } from "../../components/entity/parameterKeys";
import { Button } from "@/core/ui/button";
import { Input } from "@/core/ui/input";
import { cn } from "@/core/util/utils";
import { type ReactNode, useRef, useState } from "react";
import {
  Boxes,
  Calendar,
  Droplet,
  GripVertical,
  Hash,
  ListChecks,
  Lock,
  Plus,
  Ruler,
  SlidersHorizontal,
  Sparkles,
  ToggleLeft,
  Type,
  X,
} from "lucide-react";
import { useFieldArray, useFormContext, useWatch } from "react-hook-form";
import { type ParameterFragment, type ParameterInput, ParameterType } from "../../api/graphql";
import { type IconChoice, IconChoices } from "../../components/entity/reagentIcons";

/** One choice of a CHOICE as the form holds it: what is stored, and how it reads. */
export type ChoiceRow = { value: string; label: string; description: string };

/**
 * One declared parameter or attribute as the form holds it: its key and sort, how it reads
 * (label, description, unit) and what a value may be (choices; min and max, as typed).
 */
export type DeclarationRow = {
  key: string;
  type: ParameterType;
  label: string;
  description: string;
  unit: string;
  choices: ChoiceRow[];
  min: string;
  max: string;
};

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

/** A sort of value as the pills name it: "Number", "One of…" → "One of". */
export const parameterTypeLabel = (type: ParameterType): string =>
  (COLUMN_TYPES.find((choice) => choice.value === type)?.label ?? type.toLowerCase()).replace(/…$/, "");

const isNumeric = (type: ParameterType) => type === ParameterType.Float || type === ParameterType.Int;

export const blankDeclaration = (): DeclarationRow => ({
  key: "",
  type: ParameterType.Float,
  label: "",
  description: "",
  unit: "",
  choices: [],
  min: "",
  max: "",
});

export const blankChoice = (value = ""): ChoiceRow => ({ value, label: "", description: "" });

export const declarationRows = (specs?: readonly ParameterFragment[] | null): DeclarationRow[] =>
  (specs ?? []).map((p) => ({
    key: p.key,
    type: p.type,
    label: p.label ?? "",
    description: p.description ?? "",
    unit: p.unit ?? "",
    choices: (p.choices ?? []).map((c) => ({ value: c.value, label: c.label ?? "", description: c.description ?? "" })),
    min: p.min == null ? "" : String(p.min),
    max: p.max == null ? "" : String(p.max),
  }));

/** A bound as typed: blank is none, anything else must be a number. */
const boundOf = (typed: string, what: string, key: string): number | undefined => {
  const text = typed.trim();
  if (!text) return undefined;
  const number = Number(text);
  if (Number.isNaN(number)) throw new Error(`The ${what} of ${keyLabel(key)} is a number, not "${text}".`);
  return number;
};

const or = (text: string) => text.trim() || undefined;

/**
 * The rows as the server takes them: unnamed rows left out, blanks left out, a unit and bounds
 * only on a number, choices only on a CHOICE (each once). Refuses a bound that is not a number,
 * or a lowest value above the highest, in a sentence.
 */
export const declarationsOf = (rows: DeclarationRow[] = []): ParameterInput[] =>
  rows
    // "is ugly" is sent as "is_ugly": the server takes letters, digits and underscores.
    .filter((row) => keyOf(row.key))
    .map((row) => {
      const key = keyOf(row.key);
      const numeric = isNumeric(row.type);
      const min = numeric ? boundOf(row.min ?? "", "lowest value", key) : undefined;
      const max = numeric ? boundOf(row.max ?? "", "highest value", key) : undefined;
      if (min !== undefined && max !== undefined && min > max) throw new Error(`The lowest value of ${keyLabel(key)} is above its highest.`);
      const seen = new Set<string>();
      const choices =
        row.type === ParameterType.Choice
          ? (row.choices ?? []).flatMap((choice) => {
              const value = choice.value.trim();
              if (!value || seen.has(value)) return [];
              seen.add(value);
              return [{ value, label: or(choice.label), description: or(choice.description) }];
            })
          : undefined;
      return {
        key,
        type: row.type,
        label: or(row.label ?? ""),
        description: or(row.description ?? ""),
        unit: numeric ? or(row.unit) : undefined,
        choices,
        min,
        max,
      };
    });

/** Typed choices, "WT, HET, KO": one each, in order. */
export const splitChoices = (typed: string): string[] =>
  typed
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);

/**
 * A CHOICE's choices at `name`: one row each, its stored value, and how it reads. Several
 * typed at once ("WT, HET, KO") become several.
 */
const ChoicesEditor = ({ name }: { name: string }) => {
  const { control, register } = useFormContext();
  const { fields, append, remove } = useFieldArray({ control, name });
  const [typed, setTyped] = useState("");
  const add = () => {
    const values = splitChoices(typed);
    if (!values.length) return;
    append(values.map((value) => blankChoice(value)));
    setTyped("");
  };
  return (
    <div className="grid gap-1.5">
      <span className="text-xs font-medium text-muted-foreground">Choices</span>
      {fields.map((field, index) => (
        <div key={field.id} className="grid grid-cols-[8rem_10rem_1fr_auto] items-center gap-1.5">
          <Input className="h-7 font-mono text-xs" placeholder="value" aria-label="Stored value" {...register(`${name}.${index}.value`)} />
          <Input className="h-7 text-xs" placeholder="shown as" aria-label="Shown as" {...register(`${name}.${index}.label`)} />
          <Input className="h-7 text-xs" placeholder="what it means" aria-label="What it means" {...register(`${name}.${index}.description`)} />
          <Button type="button" variant="ghost" size="icon" className="h-7 w-7" onClick={() => remove(index)} aria-label="Remove the choice">
            <X className="h-3.5 w-3.5" />
          </Button>
        </div>
      ))}
      <div className="flex items-center gap-1.5">
        <Input
          className="h-7 w-64 text-xs"
          placeholder={fields.length ? "Another, or several: HOM, HEMI" : "WT, HET, KO"}
          aria-label="Add choices"
          value={typed}
          onChange={(event) => setTyped(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter") return;
            // Enter adds the choices, it does not submit the schema.
            event.preventDefault();
            add();
          }}
        />
        <Button type="button" variant="ghost" size="sm" className="h-7 text-xs" onClick={add} disabled={!splitChoices(typed).length}>
          <Plus className="mr-1 h-3 w-3" /> Add
        </Button>
      </div>
    </div>
  );
};

/** What a row says beyond its name and sort: how it reads, its bounds, its choices. */
const DeclarationDetails = ({ name, type }: { name: string; type: ParameterType }) => {
  const { register } = useFormContext();
  return (
    <div className="grid gap-2 rounded-md border border-dashed bg-muted/20 p-2">
      <div className="grid grid-cols-[12rem_1fr] gap-1.5">
        <Input className="h-7 text-xs" placeholder="Label (shown as)" aria-label="Label" {...register(`${name}.label`)} />
        <Input className="h-7 text-xs" placeholder="What it means and how it is measured" aria-label="Description" {...register(`${name}.description`)} />
      </div>
      {isNumeric(type) && (
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <span>From</span>
          <Input className="h-7 w-24 text-xs" inputMode="decimal" placeholder="lowest" aria-label="Lowest value" {...register(`${name}.min`)} />
          <span>to</span>
          <Input className="h-7 w-24 text-xs" inputMode="decimal" placeholder="highest" aria-label="Highest value" {...register(`${name}.max`)} />
        </div>
      )}
      {type === ParameterType.Choice && <ChoicesEditor name={`${name}.choices`} />}
    </div>
  );
};

/** Whether a row says anything beyond its name, sort and unit: its details then start open. */
const hasDetails = (row: Partial<DeclarationRow> | undefined) =>
  !!(row?.label?.trim() || row?.description?.trim() || row?.min?.trim() || row?.max?.trim());

/**
 * One declaration's inputs at `name`: its name, its sort by a pill, a unit for a number, and
 * behind "Details" how it reads, its bounds and its choices (open for a CHOICE with none yet).
 * `stacked` puts them under each other (a popover).
 */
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
  const { register, setValue, getValues } = useFormContext();
  const type = (useWatch({ name: `${name}.type` }) as ParameterType | undefined) ?? ParameterType.Float;
  const choices = (useWatch({ name: `${name}.choices` }) as ChoiceRow[] | undefined) ?? [];
  const [open, setOpen] = useState(() => hasDetails(getValues(name) as DeclarationRow | undefined));
  const showDetails = open || (type === ParameterType.Choice && choices.length === 0);
  return (
    <div className="grid gap-1.5">
      <div className={stacked ? "grid gap-2" : "flex flex-wrap items-center gap-2"}>
        <Input className={stacked ? "h-8" : "h-8 w-44"} placeholder={placeholder} aria-label="Name" autoFocus={stacked} {...register(`${name}.key`)} />
        <IconChoices compact label="Sort of value" options={columns ? COLUMN_TYPES : DECLARATION_TYPES} value={type} onChange={(next) => setValue(`${name}.type`, next, { shouldDirty: true })} />
        {isNumeric(type) && <Input className="h-8 w-20" placeholder="µl" aria-label="Unit" {...register(`${name}.unit`)} />}
        {type === ParameterType.Choice && !showDetails && (
          <span className="max-w-56 truncate text-xs text-muted-foreground">{choices.map((choice) => choice.label.trim() || choice.value).join(" · ")}</span>
        )}
        <div className={cn("flex items-center", !stacked && "ml-auto")}>
          <Button
            type="button"
            variant={showDetails ? "secondary" : "ghost"}
            size="sm"
            className="h-7 gap-1 px-2 text-xs"
            aria-expanded={showDetails}
            onClick={() => setOpen(!showDetails)}
            title="Label, description, bounds and choices"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" /> Details
          </Button>
          {onRemove && (
            <Button type="button" variant="ghost" size="icon" onClick={onRemove} aria-label={columns ? "Archive" : "Remove"} title={columns ? "Archive: its values are kept, and it can be restored" : undefined}>
              <X className="h-4 w-4" />
            </Button>
          )}
        </div>
      </div>
      {showDetails && <DeclarationDetails name={name} type={type} />}
    </div>
  );
};

/** A row that cannot be changed here: its name and sort, and why. */
const LockedRow = ({ row, reason }: { row: DeclarationRow; reason: ReactNode }) => {
  const sort = COLUMN_TYPES.find((choice) => choice.value === row.type);
  const Icon = sort?.icon ?? Lock;
  return (
    <div className="flex flex-1 flex-wrap items-center gap-x-3 gap-y-1 rounded-md border border-dashed px-3 py-1.5">
      <span className="text-sm font-medium">{columnLabel(row)}</span>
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
 * Rows of `DeclarationRow` at `name`: a protocol's or a
 * participant's parameters, a kind's attributes. Each is a name and what sort
 * of value it is, picked by a pill; a number asks for its unit, and "Details"
 * for how it reads, its bounds and (for "one of") its choices.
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
