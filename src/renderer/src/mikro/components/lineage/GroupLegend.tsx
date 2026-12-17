import { StructureDisplay } from "@/core/smart/display/StructureDisplay";
import { cn } from "@/core/util/utils";
import type { Grouping, LegendEntry } from "./lineageBundles";
import { groupColor } from "./LineageNodes";

/**
 * The groups the lines are in, each with its colour and how many derivations
 * it holds. Pointing at one (or clicking it, to keep it) lets everything else
 * step back.
 */
export const GroupLegend = ({
  by,
  entries,
  pinned,
  onPoint,
  onPin,
}: {
  by: Grouping;
  entries: LegendEntry[];
  pinned: string | null;
  onPoint: (value: string | null) => void;
  onPin: (value: string | null) => void;
}) => (
  <ul className="flex max-h-64 w-fit max-w-72 flex-col overflow-y-auto rounded-md border bg-background/85 p-1 text-[11px] backdrop-blur">
    {entries.map(({ group, count, color }) => (
      <li key={group.value}>
        <button
          type="button"
          aria-pressed={pinned === group.value}
          onMouseEnter={() => onPoint(group.value)}
          onMouseLeave={() => onPoint(null)}
          onFocus={() => onPoint(group.value)}
          onBlur={() => onPoint(null)}
          onClick={() => onPin(pinned === group.value ? null : group.value)}
          className={cn("flex w-full items-center gap-1.5 rounded px-1.5 py-0.5 text-left hover:bg-accent", pinned === group.value && "bg-accent")}
        >
          <span className="h-0.5 w-4 shrink-0 rounded-full bg-muted-foreground" style={{ backgroundColor: groupColor(color) }} />
          <span className="min-w-0 flex-1 truncate text-foreground">
            {by === "person" ? (
              <StructureDisplay identifier="@lok/user" id={group.value} variant="inline" small fallback={group.label} />
            ) : by === "task" ? (
              <StructureDisplay identifier="@rekuest/task" id={group.value} variant="inline" small fallback={group.label} />
            ) : (
              group.label
            )}
          </span>{" "}
          <span className="shrink-0 tabular-nums">{count}</span>
        </button>
      </li>
    ))}
  </ul>
);
