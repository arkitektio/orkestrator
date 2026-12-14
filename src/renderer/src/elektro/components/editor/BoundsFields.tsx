import { ToggleGroup, ToggleGroupItem } from "@/core/ui/toggle-group";
import { QuantityInput } from "@arkitektio/bsx/ports/forms/QuantityInput";
import { BoundsTransform } from "../../api/graphql";
import {
  boundsProblem,
  EditableBounds,
  logFits,
  matchingSpread,
  QuantityHint,
  spreadBounds,
  SPREADS,
} from "../../lib/fitSpec";

const CHIP = "h-6 px-1.5 text-[11px]";

/**
 * A free value's range as lower and upper, which a spread around the model's value (±10%, ±20%,
 * ±50%, ×2, ×10) fills in, and the scale a fit searches it on.
 */
export const BoundsFields = ({
  bounds,
  onChange,
  start,
  quantity,
  logAllowed = true,
}: {
  bounds: EditableBounds;
  onChange: (bounds: EditableBounds) => void;
  /** The model's value, the range's centre. */
  start: string;
  quantity: QuantityHint;
  logAllowed?: boolean;
}) => {
  const spreadable = spreadBounds(start, SPREADS[0]) !== null;
  const matched = matchingSpread(bounds, start);
  const problem = boundsProblem(bounds, start);
  const canLog = logAllowed && logFits(start);

  const pick = (id: string) => {
    const spread = SPREADS.find((s) => s.id === id);
    const made = spread && spreadBounds(start, spread);
    if (made) onChange({ ...bounds, ...made });
  };

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-1.5">
        {spreadable && (
          <ToggleGroup
            type="single"
            size="sm"
            variant="outline"
            value={matched?.id ?? ""}
            // Pressing the lit spread again sends "": it stays, there is nothing to clear.
            onValueChange={(id) => id && pick(id)}
          >
            {SPREADS.map((s) => (
              <ToggleGroupItem key={s.id} value={s.id} className={CHIP} title={`${s.label} around the model's value`}>
                {s.label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        )}
        <ToggleGroup
          type="single"
          size="sm"
          variant="outline"
          className="ml-auto"
          value={bounds.transform}
          onValueChange={(transform) => transform && onChange({ ...bounds, transform: transform as BoundsTransform })}
        >
          <ToggleGroupItem value={BoundsTransform.Linear} className={CHIP} title="Search the range evenly">
            Lin
          </ToggleGroupItem>
          <ToggleGroupItem
            value={BoundsTransform.Log}
            className={CHIP}
            disabled={!canLog}
            title={canLog ? "Search the range by orders of magnitude" : "Only a positive value has a log range"}
          >
            Log
          </ToggleGroupItem>
        </ToggleGroup>
      </div>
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
      {problem && <p className="text-[11px] text-destructive">{problem}</p>}
    </div>
  );
};
