import { Label } from "@/core/ui/label";
import { Switch } from "@/core/ui/switch";
import type { QuantityInput } from "@arkitektio/bsx/ports/forms/QuantityInput";
import { useId, type ComponentProps } from "react";
import { BoundsTransform } from "../../api/graphql";
import { EditableBounds } from "../../lib/modelSerialization";
import { BoundsFields } from "./BoundsFields";

type Quantity = Partial<ComponentProps<typeof QuantityInput>>;

/** Whether a fit may change a value, and within which bounds. */
export const TrainableToggle = ({
  bounds,
  onChange,
  quantity,
  transform = BoundsTransform.Log,
  disabled,
  note,
}: {
  bounds: EditableBounds | null;
  onChange: (bounds: EditableBounds | null) => void;
  quantity: Quantity;
  transform?: BoundsTransform;
  disabled?: boolean;
  note?: string;
}) => {
  const id = useId();
  return (
    <div className="space-y-1">
      <div className="flex items-center gap-2">
        <Switch
          id={id}
          checked={bounds != null}
          disabled={disabled}
          onCheckedChange={(on) => onChange(on ? { lower: "", upper: "", transform } : null)}
        />
        <Label htmlFor={id} className="text-[11px]">
          Trainable{note && ` (${note})`}
        </Label>
      </div>
      {bounds && <BoundsFields bounds={bounds} quantity={quantity} onChange={onChange} />}
    </div>
  );
};

/** A `TrainableToggle` for one field of a `trainables` list (a section's, an ion's, the model's). */
export const FieldTrainable = <F extends string>({
  field,
  trainables,
  onChange,
  ...rest
}: {
  field: F;
  trainables: { field: F; bounds: EditableBounds }[];
  onChange: (trainables: { field: F; bounds: EditableBounds }[]) => void;
} & Omit<ComponentProps<typeof TrainableToggle>, "bounds" | "onChange">) => (
  <TrainableToggle
    bounds={trainables.find((t) => t.field === field)?.bounds ?? null}
    onChange={(bounds) => {
      if (!bounds) onChange(trainables.filter((t) => t.field !== field));
      else if (trainables.some((t) => t.field === field))
        onChange(trainables.map((t) => (t.field === field ? { field, bounds } : t)));
      else onChange([...trainables, { field, bounds }]);
    }}
    {...rest}
  />
);
