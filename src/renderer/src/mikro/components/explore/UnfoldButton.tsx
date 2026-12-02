import { Tooltip, TooltipContent, TooltipTrigger } from "@/core/ui/tooltip";
import { cn } from "@/core/util/utils";
import { Loader2, Minus, MoreHorizontal, Plus } from "lucide-react";
import type { CSSProperties } from "react";
import { SideControl } from "./explore";

/**
 * The small round button on a node that unfolds or folds what is around it:
 * "+" unfolds (what is folded away, and what is not loaded yet), "−" folds it
 * back, and "…" only says the server left some out because there were too
 * many. A count beside the glyph says how many it would show or hide, where
 * the canvas passes `showCount`.
 *
 * Where it sits on the node is the canvas's: `className` / `style` place it.
 */
export const UnfoldButton = ({
  control,
  busy,
  label,
  onClick,
  className,
  style,
  showCount,
}: {
  control: NonNullable<SideControl>;
  busy: boolean;
  /** What it does, in its tooltip and to a screen reader. */
  label: string;
  onClick: () => void;
  className?: string;
  style?: CSSProperties;
  showCount?: boolean;
}) => {
  const inert = control.action === "capped";
  const count = showCount && control.count > 0 && control.action !== "capped" ? control.count : null;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          style={style}
          aria-label={label}
          aria-disabled={inert}
          onClick={(event) => {
            event.stopPropagation();
            if (!busy && !inert) onClick();
          }}
          className={cn(
            // `nodrag nopan`: a click here is a click, not the start of a pan.
            "nodrag nopan pointer-events-auto absolute z-20 flex h-5 min-w-5 items-center justify-center gap-0.5 rounded-full border bg-background px-0.5 text-muted-foreground shadow-sm",
            inert ? "cursor-default border-dashed" : "hover:bg-accent hover:text-accent-foreground",
            className,
          )}
        >
          {busy ? (
            <Loader2 className="h-3 w-3 animate-spin" />
          ) : control.action === "unfold" ? (
            <Plus className="h-3 w-3" />
          ) : control.action === "fold" ? (
            <Minus className="h-3 w-3" />
          ) : (
            <MoreHorizontal className="h-3 w-3" />
          )}
          {count !== null && !busy && <span className="pr-0.5 text-[9px] font-medium leading-none">{count}</span>}
        </button>
      </TooltipTrigger>
      <TooltipContent className="border bg-popover text-popover-foreground">{label}</TooltipContent>
    </Tooltip>
  );
};

/** A count with its noun: "1 object", "3 objects". */
export const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
