import { Label } from "@/core/ui/label";
import { Switch } from "@/core/ui/switch";
import { formatQuantityText } from "@/core/util/units";
import { useId } from "react";
import { BoundsTransform } from "../../api/graphql";
import { defaultBounds, EditableBounds, QuantityHint } from "../../lib/fitSpec";
import { BoundsFields } from "./BoundsFields";

/** Whether a fit spec frees a value, and within which bounds: freed, it starts at ±20% around the value. */
export const FreeToggle = ({
  label,
  start,
  bounds,
  onChange,
  quantity,
  transform = BoundsTransform.Log,
  logAllowed = true,
}: {
  label: string;
  /** The model's value as stored ("0.014 S/cm2"): shown beside the label, and the bounds' centre. */
  start: string;
  bounds: EditableBounds | null;
  onChange: (bounds: EditableBounds | null) => void;
  quantity: QuantityHint;
  transform?: BoundsTransform;
  logAllowed?: boolean;
}) => {
  const id = useId();
  return (
    <div className="space-y-1">
      <div className="flex items-center gap-2">
        <Switch
          id={id}
          checked={bounds != null}
          onCheckedChange={(on) => onChange(on ? defaultBounds(start, transform, logAllowed) : null)}
        />
        <Label htmlFor={id} className="min-w-0 flex-1 truncate text-[11px]">
          {label}
        </Label>
        <span className="shrink-0 font-mono text-[11px] text-muted-foreground">{formatQuantityText(start)}</span>
      </div>
      {bounds && (
        <BoundsFields bounds={bounds} start={start} quantity={quantity} logAllowed={logAllowed} onChange={onChange} />
      )}
    </div>
  );
};
