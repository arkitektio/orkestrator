import { MikroPlannedEvent } from "@/core/linkers";
import { cn } from "@/core/util/utils";
import { AlertTriangle, Ban, CalendarX2, Clock } from "lucide-react";
import type { ListPlanFragment } from "../../api/graphql";
import { rangeText } from "./scheduleTime";

/** What a plan warns of: never a refusal, so it is booked and says so. */
export const planWarningCount = (plan: Pick<ListPlanFragment, "conflicts" | "blockedBy" | "outsideHours">) =>
  plan.conflicts.length + plan.blockedBy.length + (plan.outsideHours ? 1 : 0);

const dayAndTime = (start: string, end?: string | null) =>
  `${new Date(start).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })} ${rangeText(start, end)}`;

/**
 * A plan's warnings, one line each: the plans it clashes with on its setup,
 * the blocks it falls in, and booking outside the setup's hours. Nothing when
 * it has none.
 */
export const PlanWarnings = ({ plan, className }: { plan: ListPlanFragment; className?: string }) => {
  if (!planWarningCount(plan)) return null;
  const setup = plan.setup?.name ?? "The setup";
  return (
    <ul className={cn("grid gap-1.5 text-sm", className)}>
      {plan.conflicts.map((other) => (
        <li key={other.id} className="flex items-start gap-2">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-500" />
          <span>
            Clashes with{" "}
            <MikroPlannedEvent.DetailLink object={other} className="font-medium hover:underline">
              {other.name ?? other.protocol?.name ?? "another plan"}
            </MikroPlannedEvent.DetailLink>{" "}
            <span className="text-muted-foreground">({dayAndTime(other.start, other.end)})</span>
          </span>
        </li>
      ))}
      {plan.blockedBy.map((block) => (
        <li key={block.id} className="flex items-start gap-2">
          <Ban className="mt-0.5 size-4 shrink-0 text-destructive" />
          <span>
            {setup} is blocked{block.reason ? `: ${block.reason}` : ""} <span className="text-muted-foreground">({dayAndTime(block.start, block.end)})</span>
          </span>
        </li>
      ))}
      {plan.outsideHours && (
        <li className="flex items-start gap-2">
          <Clock className="mt-0.5 size-4 shrink-0 text-amber-500" />
          <span>Outside the hours {plan.setup ? `${plan.setup.name} is open` : "its setup is open"}</span>
        </li>
      )}
    </ul>
  );
};

/** A plan still to book a setup for: its protocol runs on one, and none is booked. */
export const NeedsSetupFlag = ({ className, onClick }: { className?: string; onClick?: () => void }) => {
  const body = (
    <>
      <CalendarX2 className="size-3" /> To book a setup
    </>
  );
  const look = cn(
    "inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/10 px-1.5 py-0 text-[0.65rem] font-medium text-amber-700 dark:text-amber-300",
    className,
  );
  return onClick ? (
    <button
      type="button"
      className={cn(look, "hover:bg-amber-500/20")}
      onClick={(event) => {
        event.stopPropagation();
        event.preventDefault();
        onClick();
      }}
    >
      {body}
    </button>
  ) : (
    <span className={look}>{body}</span>
  );
};
