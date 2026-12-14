import { useDialog } from "@/core/dialogs/registry";
import { Button } from "@/core/ui/button";
import { cn } from "@/core/util/utils";
import { CalendarPlus, Network, TriangleAlert } from "lucide-react";
import { soundsLikeMaking } from "./relations";

/**
 * Said wherever a relation (or a relation type) is made: relations are timeless, and
 * one thing made out of another is an event, which the lineage draws. With an entity,
 * a button records that event for it instead. A label that reads like a making
 * ("Derived from") turns the note into a warning.
 */
export const TimelessNote = ({ entity, label, className }: { entity?: string; label?: string | null; className?: string }) => {
  const { openDialog } = useDialog();
  const making = soundsLikeMaking(label);
  const Icon = making ? TriangleAlert : Network;
  return (
    <div
      className={cn(
        "flex items-start gap-2 rounded-md border px-2.5 py-2 text-xs",
        making ? "border-amber-500/40 bg-amber-500/10 text-amber-900 dark:text-amber-200" : "border-dashed text-muted-foreground",
        className,
      )}
    >
      <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
      <div className="grid gap-1.5">
        <span>
          {making ? (
            <>
              <b>"{label}"</b> reads like something that happened. If one was made out of the other, that is an event, with what went in and what came out, so it shows in the lineage.
            </>
          ) : (
            <>
              <b className="text-foreground">Timeless.</b> A relation says how two things stand to each other whenever you look, not what happened. Was one made out of the other? That is an event.
            </>
          )}
        </span>
        {entity && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-6 justify-self-start gap-1 px-2 text-xs"
            onClick={() => openDialog("recordeventfor", { entity })}
          >
            <CalendarPlus className="h-3 w-3" /> Record an event instead
          </Button>
        )}
      </div>
    </div>
  );
};
