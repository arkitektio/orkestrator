import { ChevronRight } from "lucide-react";
import { useState } from "react";

import { RekuestTask } from "@/core/linkers";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/core/ui/collapsible";
import { cn } from "@/core/util/utils";
import { TaskEventKind } from "@/rekuest/api/graphql";
import { TaskBloks } from "@/rekuest/components/TaskBloks";
import { formatEventKind, TaskStatusIcon } from "@/rekuest/lib/taskStatus";
import { formatDuration } from "@/rekuest/lib/taskTimeline";

import { type RoomTurn, type TurnCall, turnSteps } from "./roomTurns";

const took = (task: { createdAt: string; finishedAt?: string | null }) =>
  task.finishedAt ? formatDuration(Date.parse(task.finishedAt) - Date.parse(task.createdAt)) : null;

const Call = ({ call }: { call: TurnCall }) => (
  <RekuestTask.DetailLink
    object={call}
    className="flex min-w-0 items-center gap-1.5 rounded px-1 py-0.5 hover:bg-muted hover:text-foreground"
  >
    <TaskStatusIcon kind={call.latestEventKind} isDone={call.isDone} className="h-3 w-3 shrink-0" />
    <span className="shrink-0 font-medium text-foreground/70">{call.action.name}</span>
    {call.agent && <span className="min-w-0 truncate">{call.agent.name}</span>}
    {took(call) && <span className="shrink-0 tabular-nums">{took(call)}</span>}
    {call.latestEventKind !== TaskEventKind.Completed && call.isDone && (
      <span className="min-w-0 truncate">{call.latestMessage || formatEventKind(call.latestEventKind)}</span>
    )}
  </RekuestTask.DetailLink>
);

/** What a turn did, in order; each call leads to its task. */
export const TurnStepList = ({ turn }: { turn: RoomTurn }) => (
  <div className="flex min-w-0 flex-col gap-1 border-l border-border/60 pl-3 text-[11px] text-muted-foreground">
    {turnSteps(turn).map((step) => (
      <div key={step.key} className="flex min-w-0 flex-col">
        {step.text && <span className="truncate">{step.text}</span>}
        {step.calls.map((call) => (
          <Call key={call.id} call={call} />
        ))}
      </div>
    ))}
    {/* What it asked and showed on the way; while it runs, the chat itself has those. */}
    {turn.isDone && <TaskBloks task={turn.id} compact className="pt-1" />}
    <RekuestTask.DetailLink object={turn} className="self-start hover:text-foreground hover:underline">
      Open the task
    </RekuestTask.DetailLink>
  </div>
);

/** A turn under its message: one quiet line that opens into what was done for it. */
export const TurnSteps = ({ turn }: { turn: RoomTurn }) => {
  const [open, setOpen] = useState(false);
  const count = turnSteps(turn).length;
  const well = turn.latestEventKind === TaskEventKind.Completed;
  // A replyer that just answered leaves nothing to look into.
  if (well && count === 0) return null;
  const time = took(turn);
  return (
    <Collapsible open={open} onOpenChange={setOpen} className="flex min-w-0 max-w-[85%] flex-col gap-1 pl-[52px]">
      <CollapsibleTrigger asChild>
        <button
          type="button"
          className="flex min-w-0 items-center gap-1.5 self-start rounded text-[11px] text-muted-foreground hover:text-foreground"
        >
          <ChevronRight className={cn("h-3 w-3 shrink-0 transition-transform", open && "rotate-90")} />
          {!well && (
            <TaskStatusIcon kind={turn.latestEventKind} isDone={turn.isDone} className="h-3 w-3 shrink-0" />
          )}
          <span className="shrink-0 font-medium text-foreground/70">{turn.action.name}</span>
          <span className="shrink-0 tabular-nums">
            {[count > 0 && `${count} ${count === 1 ? "step" : "steps"}`, time].filter(Boolean).join(" · ")}
          </span>
          {!well && (
            <span className="min-w-0 truncate">
              {turn.isDone ? turn.latestMessage || formatEventKind(turn.latestEventKind) : "working"}
            </span>
          )}
        </button>
      </CollapsibleTrigger>
      <CollapsibleContent>{open && <TurnStepList turn={turn} />}</CollapsibleContent>
    </Collapsible>
  );
};
