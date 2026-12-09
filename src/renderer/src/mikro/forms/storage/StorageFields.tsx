import { SwitchField } from "@/core/forms/SwitchField";
import { FloatField } from "@arkitektio/bsx/ports/forms/FloatField";
import { IntField } from "@arkitektio/bsx/ports/forms/IntField";
import { StringField } from "@arkitektio/bsx/ports/forms/StringField";
import { Axis3d, Grid2x2, Hash } from "lucide-react";
import { useFormContext, useWatch } from "react-hook-form";
import {
  SlotLabelling,
  type StorageConditionsFragment,
  type StorageConditionsInput,
  type StorageLayoutFragment,
  type StorageLayoutInput,
} from "../../api/graphql";
import { type IconChoice, IconChoices } from "../../components/entity/reagentIcons";
import { Label } from "../../components/protocol/parts";

/** A storage's (or a type's) slots and how it is kept, as a form holds them: typed strings. */
export type LayoutValues = {
  slotted: boolean;
  rows: string;
  columns: string;
  levels: string;
  labelling: SlotLabelling;
  temperature: string;
  note: string;
};

const LABELLINGS: IconChoice<SlotLabelling>[] = [
  { value: SlotLabelling.Alphanumeric, label: "A1", hint: "Rows as letters", icon: Grid2x2 },
  { value: SlotLabelling.Numeric, label: "1, 2, 3", hint: "Row by row", icon: Hash },
  { value: SlotLabelling.Coordinates, label: "x, y", hint: "From 1", icon: Axis3d },
];

export const layoutValuesOf = (layout?: StorageLayoutFragment | null, conditions?: StorageConditionsFragment | null): LayoutValues => ({
  slotted: !!layout,
  rows: layout ? String(layout.rows) : "9",
  columns: layout ? String(layout.columns) : "9",
  levels: layout?.levels ? String(layout.levels) : "",
  labelling: layout?.labelling ?? SlotLabelling.Alphanumeric,
  temperature: conditions?.temperature != null ? String(conditions.temperature) : "",
  note: conditions?.note ?? "",
});

const whole = (text: string, what: string, min: number): number => {
  const n = Number(text);
  if (!Number.isInteger(n) || n < min) throw new Error(`${what} is a whole number, at least ${min}.`);
  return n;
};

/** The layout to send: null for a place without slots. Throws, saying which, on a count that is not one. */
export const layoutInputOf = (values: LayoutValues): StorageLayoutInput | null => {
  if (!values.slotted) return null;
  return {
    rows: whole(values.rows, "Rows", 1),
    columns: whole(values.columns, "Columns", 1),
    levels: values.levels.trim() ? whole(values.levels, "Levels", 1) : undefined,
    labelling: values.labelling,
  };
};

/** The conditions to send: null when nothing is said. */
export const conditionsInputOf = (values: LayoutValues): StorageConditionsInput | null => {
  const note = values.note.trim();
  const said = values.temperature.trim();
  if (!said && !note) return null;
  const temperature = said ? Number(said) : undefined;
  if (temperature !== undefined && Number.isNaN(temperature)) throw new Error("The temperature is a number, in °C: −80.");
  return { temperature, note: note || undefined };
};

/** Its slots (rows, columns, levels; how they are written) and how it is kept. */
export const LayoutAndConditionsFields = () => {
  const form = useFormContext<LayoutValues>();
  const slotted = useWatch({ control: form.control, name: "slotted" });
  const labelling = useWatch({ control: form.control, name: "labelling" });
  return (
    <>
      <SwitchField name="slotted" label="It has slots" description="A box or a rack: things sit in a slot, like C4. Off for a shelf, a drawer or a room." />
      {slotted && (
        <>
          <div className="grid grid-cols-3 gap-3">
            <IntField name="rows" label="Rows" placeholder="9" />
            <IntField name="columns" label="Columns" placeholder="9" />
            <IntField name="levels" label="Levels" placeholder="—" description="Only for stacks" />
          </div>
          <div className="grid gap-1.5">
            <Label>Slots are written</Label>
            <IconChoices compact label="Slots are written" options={LABELLINGS} value={labelling} onChange={(next) => form.setValue("labelling", next, { shouldDirty: true })} />
          </div>
        </>
      )}
      <div className="grid grid-cols-[8rem_1fr] gap-3">
        <FloatField name="temperature" label="Kept at (°C)" placeholder="−80" />
        <StringField name="note" label="How" placeholder="Keep dark, upright" />
      </div>
    </>
  );
};
