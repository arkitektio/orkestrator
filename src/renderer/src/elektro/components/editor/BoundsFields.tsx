import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/core/ui/select";
import { QuantityInput } from "@arkitektio/bsx/ports/forms/QuantityInput";
import { BoundsTransform } from "../../api/graphql";
import { boundsProblem, EditableBounds, QuantityHint } from "../../lib/fitSpec";

/** Lower, upper and transform of a free value's range, with the range's own problem. */
export const BoundsFields = ({
  bounds,
  onChange,
  quantity,
  logAllowed = true,
}: {
  bounds: EditableBounds;
  onChange: (bounds: EditableBounds) => void;
  quantity: QuantityHint;
  logAllowed?: boolean;
}) => {
  const problem = boundsProblem(bounds);
  return (
    <div className="space-y-1">
      <div className="grid grid-cols-2 gap-1.5">
        <QuantityInput
          placeholder="lower"
          value={bounds.lower}
          onChange={(lower) => onChange({ ...bounds, lower })}
          {...quantity}
        />
        <QuantityInput
          placeholder="upper"
          value={bounds.upper}
          onChange={(upper) => onChange({ ...bounds, upper })}
          {...quantity}
        />
      </div>
      <Select
        value={bounds.transform}
        onValueChange={(transform) => onChange({ ...bounds, transform: transform as BoundsTransform })}
      >
        <SelectTrigger className="h-7 text-xs">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {logAllowed && <SelectItem value={BoundsTransform.Log} className="text-xs">LOG</SelectItem>}
          <SelectItem value={BoundsTransform.Linear} className="text-xs">LINEAR</SelectItem>
        </SelectContent>
      </Select>
      {problem && <p className="text-[11px] text-destructive">{problem}</p>}
    </div>
  );
};
