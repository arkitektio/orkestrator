import { Input } from "@/core/ui/input";
import * as React from "react";
import { boxOf, metersOf } from "./stageMath";

/** A box's width, depth and height in millimeters, kept when one is changed (Enter, or leaving the field). */
export const SizeFields = ({ footprint, onSize }: { footprint: unknown; onSize: (footprint: [number, number, number]) => void }) => {
  const [width, height, depth] = boxOf(footprint);
  const mm = (meters: number) => String(Math.round(meters * 1000));
  const [text, setText] = React.useState({ width: mm(width), depth: mm(depth), height: mm(height) });
  React.useEffect(() => setText({ width: mm(width), depth: mm(depth), height: mm(height) }), [width, height, depth]);
  const keep = () => {
    const sides = { width: metersOf(text.width), depth: metersOf(text.depth), height: metersOf(text.height) };
    if (!sides.width || !sides.depth || !sides.height) return;
    const next: [number, number, number] = [sides.width, sides.height, sides.depth];
    if (next.every((side, axis) => Math.abs(side - [width, height, depth][axis]!) < 0.0005)) return;
    onSize(next);
  };
  return (
    <div className="flex items-center gap-1 text-xs text-muted-foreground">
      {(["width", "depth", "height"] as const).map((side) => (
        <label key={side} className="flex items-center gap-1">
          <span className="sr-only">{side} in millimeters</span>
          <Input
            aria-label={`${side} (mm)`}
            title={`${side[0]!.toUpperCase()}${side.slice(1)} in millimeters`}
            inputMode="numeric"
            className="h-7 w-16 px-1.5 text-xs"
            value={text[side]}
            aria-invalid={metersOf(text[side]) === null}
            onChange={(event) => setText((current) => ({ ...current, [side]: event.target.value }))}
            onBlur={keep}
            onKeyDown={(event) => event.key === "Enter" && keep()}
          />
        </label>
      ))}
      <span>mm</span>
    </div>
  );
};
