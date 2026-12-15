import { RekuestTask } from "@/core/linkers";
import { StructureDisplay } from "@/core/smart/display/StructureDisplay";
import { Popover, PopoverContent, PopoverTrigger } from "@/core/ui/popover";
import { cn } from "@/core/util/utils";
import { Play } from "lucide-react";
import type { CalendarRunFragment } from "../../api/graphql";
import { TaskStatusIcon } from "../../lib/taskStatus";
import { sameDay, timeText } from "./scheduleTime";

/** The runs people started on each of `days` (planned ones are on the grid already). */
export const runsByDay = (runs: readonly CalendarRunFragment[], days: readonly Date[]) => {
  const started = runs.filter((run) => !run.notBefore);
  return new Map(days.map((day) => [day.toDateString(), started.filter((run) => sameDay(new Date(run.createdAt), day))]));
};

/** A day's runs as a chip; it opens the list, each run its task. Nothing when there were none. */
export const DayRuns = ({ day, runs, className }: { day: Date; runs: readonly CalendarRunFragment[] | undefined; className?: string }) => {
  if (!runs?.length) return null;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn("inline-flex items-center gap-0.5 rounded px-1 text-[0.7rem] tabular-nums text-muted-foreground hover:bg-muted hover:text-foreground", className)}
          title={`${runs.length} ${runs.length === 1 ? "run" : "runs"} started that day`}
        >
          <Play className="size-3" />
          {runs.length}
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80 p-0">
        <p className="border-b px-3 py-2 text-xs font-medium">
          Ran on {day.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" })}
        </p>
        <div className="max-h-80 divide-y divide-border/50 overflow-auto">
          {runs.map((run) => (
            <div key={run.id} className="flex items-center gap-2 px-3 py-1.5 text-sm">
              <span className="w-11 shrink-0 font-mono text-xs tabular-nums text-muted-foreground">{timeText(run.createdAt)}</span>
              <TaskStatusIcon kind={run.latestEventKind} isDone={run.isDone} className="size-3.5 shrink-0" />
              <RekuestTask.DetailLink object={run} className="min-w-0 flex-1 truncate hover:underline">
                {run.action.name}
              </RekuestTask.DetailLink>
              {run.caller?.user.sub && <StructureDisplay identifier="@lok/user" id={run.caller.user.sub} variant="avatar" className="size-5 shrink-0" />}
            </div>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
};
