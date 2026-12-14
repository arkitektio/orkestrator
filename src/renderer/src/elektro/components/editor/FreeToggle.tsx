import { Label } from "@/core/ui/label";
import { Switch } from "@/core/ui/switch";
import { useId } from "react";
import { BoundsTransform } from "../../api/graphql";
import { EditableBounds, QuantityHint } from "../../lib/fitSpec";
import { BoundsFields } from "./BoundsFields";

/** Whether a fit spec frees a value, and within which bounds. */
export const FreeToggle = ({
  label,
  value,
  bounds,
  onChange,
  quantity,
  transform = BoundsTransform.Log,
  logAllowed = true,
}: {
  label: string;
  /** The model's value, shown beside the label. */
  value: string;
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
          onCheckedChange={(on) => onChange(on ? { lower: "", upper: "", transform } : null)}
        />
        <Label htmlFor={id} className="min-w-0 flex-1 truncate text-[11px]">
          {label}
        </Label>
        <span className="shrink-0 font-mono text-[11px] text-muted-foreground">{value}</span>
      </div>
      {bounds && (
        <BoundsFields bounds={bounds} quantity={quantity} logAllowed={logAllowed} onChange={onChange} />
      )}
    </div>
  );
};
