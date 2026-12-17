import { reportErrorAs } from "@/core/notify";
import { Input } from "@/core/ui/input";
import * as React from "react";
import { metersOf } from "./stageMath";
import { type AgentBody, useSetRange } from "./useBodies";

const SIDES = ["width", "depth"] as const;

/** How far around where it is placed a robot may drive, in millimeters. Both left empty, what its app declared holds. */
export const RangeFields = ({ agent, range }: { agent: { id: string; name: string }; range: AgentBody["range"] }) => {
  const setRange = useSetRange();
  const mm = (meters: number | undefined) => (meters === undefined ? "" : String(Math.round(meters * 1000)));
  const kept = { width: mm(range?.extent[0]), depth: mm(range?.extent[2]) };
  const [text, setText] = React.useState(kept);
  const keep = () => {
    if (SIDES.every((side) => text[side] === kept[side])) return;
    const [width, depth] = [metersOf(text.width), metersOf(text.depth)];
    const cleared = SIDES.every((side) => text[side].trim() === "");
    if (!cleared && (!width || !depth)) return;
    void setRange(agent.id, width && depth ? [width, depth] : null).catch(reportErrorAs(`Couldn't keep how far ${agent.name} drives`));
  };
  return (
    <div className="flex items-center gap-1 text-xs text-muted-foreground" title="How far around where it is placed it may drive. Left empty: what its app declared.">
      <span>Drives in</span>
      {SIDES.map((side) => (
        <Input
          key={side}
          aria-label={`${side} it drives in (mm)`}
          inputMode="numeric"
          className="h-7 w-16 px-1.5 text-xs"
          value={text[side]}
          onChange={(event) => setText((current) => ({ ...current, [side]: event.target.value }))}
          onBlur={keep}
          onKeyDown={(event) => event.key === "Enter" && keep()}
        />
      ))}
      <span>mm</span>
    </div>
  );
};
