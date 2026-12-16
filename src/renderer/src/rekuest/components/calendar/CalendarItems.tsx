import { RekuestTask } from "@/core/linkers";
import { StructureDisplay } from "@/core/smart/display/StructureDisplay";
import { cn } from "@/core/util/utils";
import { AgentKind, type CalendarTaskFragment, TaskEventKind } from "@/rekuest/api/graphql";
import { AlertTriangle, Check, Clock, MapPinned, PauseCircle } from "lucide-react";
import { rangeText, timeText } from "./scheduleTime";
import type { GridItem } from "./TimeGrid";

/** A task on the calendar, over the time it takes (`occupiesFrom` → `occupiesUntil`). */
export type CalendarItem = GridItem & { task: CalendarTaskFragment };

export const calendarItems = (tasks: readonly CalendarTaskFragment[]): CalendarItem[] =>
  tasks.map((task) => ({ key: task.id, task, span: { start: Date.parse(task.occupiesFrom), end: Date.parse(task.occupiesUntil) } }));

type Look = "planned" | "held" | "done" | "dropped" | "running";

const DROPPED = new Set<string>([TaskEventKind.Cancelled, TaskEventKind.Denied, TaskEventKind.Failed, TaskEventKind.Critical, TaskEventKind.Lost, TaskEventKind.Interrupted]);

const lookOf = (task: CalendarTaskFragment): Look => {
  if (task.isDone) return DROPPED.has(task.latestEventKind) ? "dropped" : "done";
  if (task.latestEventKind === TaskEventKind.Held) return "held";
  return task.notBefore && Date.parse(task.notBefore) > Date.now() ? "planned" : "running";
};

const LOOK_CLASS: Record<Look, string> = {
  planned: "border-primary bg-primary/10",
  running: "border-sky-500 bg-sky-500/10",
  held: "border-amber-500 bg-amber-500/10 outline outline-1 -outline-offset-1 outline-dashed outline-amber-500/50",
  done: "border-muted-foreground/40 bg-muted/60 text-muted-foreground",
  dropped: "border-muted-foreground/40 bg-muted/40 text-muted-foreground",
};

/** Whether a booking of the task overlaps another task's. */
const clashes = (task: CalendarTaskFragment) => task.bookings.some((booking) => booking.clashes.length > 0);

type Ref = { identifier: string; object: string };

const asRef = (value: unknown): Ref | null => {
  if (!value || typeof value !== "object") return null;
  const { __identifier: identifier, object } = value as Record<string, unknown>;
  return typeof identifier === "string" && object != null ? { identifier, object: String(object) } : null;
};

/**
 * What the task is about: its first structure argument (a perform's protocol), shown by the
 * module that owns it, so that module decides what this viewer may see (blinding).
 */
const subjectOf = (task: CalendarTaskFragment): Ref | null => {
  const args = task.args && typeof task.args === "object" ? Object.values(task.args as Record<string, unknown>) : [];
  for (const value of args) {
    const found = asRef(value) ?? (Array.isArray(value) ? asRef(value[0]) : null);
    if (found) return found;
  }
  return null;
};

const Ref = ({ value }: { value: Ref }) => (
  <StructureDisplay identifier={value.identifier} id={value.object} variant="inline" fallback={<span className="font-mono">{value.identifier} #{value.object}</span>} />
);

/** Who does it: a person by their lok name, an app by its agent's. */
export const Doer = ({ agent }: { agent: { name: string; kind: AgentKind; user?: { sub: string } | null } | null | undefined }) => {
  if (!agent) return null;
  return agent.kind === AgentKind.Human && agent.user?.sub ? (
    <StructureDisplay identifier="@lok/user" id={agent.user.sub} variant="inline" fallback={agent.name} />
  ) : (
    <>{agent.name}</>
  );
};

const Title = ({ task }: { task: CalendarTaskFragment }) => {
  const subject = subjectOf(task);
  const look = lookOf(task);
  return (
    <span className="flex min-w-0 items-center gap-1">
      {look === "done" && <Check className="size-3 shrink-0" />}
      {look === "held" && <PauseCircle className="size-3 shrink-0 text-amber-600 dark:text-amber-400" />}
      <span className={cn("truncate font-medium", look === "dropped" && "line-through decoration-muted-foreground/50")}>
        {task.action.name}
        {subject && (
          <>
            {" · "}
            <Ref value={subject} />
          </>
        )}
      </span>
      <span className="ml-auto flex shrink-0 items-center gap-0.5">
        {task.overdue && (
          <span className="text-destructive" title="Past its time and not started: only the person ends it">
            <Clock className="size-3" />
          </span>
        )}
        {task.splitAcrossRooms && (
          <span className="text-amber-600 dark:text-amber-400" title="What it uses is placed in more than one room">
            <MapPinned className="size-3" />
          </span>
        )}
        {clashes(task) && (
          <span className="text-amber-600 dark:text-amber-400" title="Something it books is booked by another task at the same time">
            <AlertTriangle className="size-3" />
          </span>
        )}
      </span>
    </span>
  );
};

/** A person's answer to being booked, when it is not yes. */
const ANSWER_TEXT: Record<string, string> = { REQUESTED: "not answered", DECLINED: "declined" };

/** A task as a block on the time axis: what, when, who, and (with room) what it books. */
export const TaskBlock = ({ item, tall }: { item: CalendarItem; tall: boolean }) => {
  const { task } = item;
  return (
    <RekuestTask.Smart object={task} className="h-full">
      <RekuestTask.DetailLink
        object={task}
        className={cn(
          "flex h-full flex-col overflow-hidden rounded-[5px] border-l-2 px-1.5 py-0.5 text-[0.7rem] leading-tight transition-colors hover:brightness-95 dark:hover:brightness-125",
          LOOK_CLASS[lookOf(task)],
        )}
      >
        <Title task={task} />
        <span className="truncate font-mono tabular-nums text-muted-foreground">{rangeText(item.span.start, item.span.end)}</span>
        <span className="truncate text-muted-foreground">
          <Doer agent={task.agent} />
        </span>
        {tall &&
          task.bookings.map((booking) => (
            <span key={booking.id} className="truncate text-muted-foreground">
              <Ref value={booking} />
              {booking.answer && ANSWER_TEXT[booking.answer] && <span className="italic"> · {ANSWER_TEXT[booking.answer]}</span>}
            </span>
          ))}
      </RekuestTask.DetailLink>
    </RekuestTask.Smart>
  );
};

/** A task as one line in a month's day: its start and what it is. */
export const TaskLine = ({ item }: { item: CalendarItem }) => (
  <RekuestTask.Smart object={item.task}>
    <RekuestTask.DetailLink object={item.task} className="flex w-full min-w-0 items-center gap-1 rounded px-1 py-px text-[0.7rem] leading-snug transition-colors hover:bg-muted">
      <span className="shrink-0 font-mono tabular-nums text-muted-foreground">{timeText(item.span.start)}</span>
      <Title task={item.task} />
    </RekuestTask.DetailLink>
  </RekuestTask.Smart>
);
