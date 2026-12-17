import { useDragSource } from "@/core/dnd/react";
import { RekuestTask } from "@/core/linkers";
import { reportErrorAs } from "@/core/notify";
import { StructureDisplay } from "@/core/smart/display/StructureDisplay";
import { Button } from "@/core/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/core/ui/dropdown-menu";
import { Input } from "@/core/ui/input";
import { Progress } from "@/core/ui/progress";
import Timestamp from "@/core/ui/timestamp";
import { cn } from "@/core/util/utils";
import { Clock, ClipboardList, GripVertical, ListTodo, MoreHorizontal, Play, ScanEye, ThumbsDown, ThumbsUp, Check, X, type LucideIcon } from "lucide-react";
import { useState } from "react";
import type { InboxTaskFragment } from "../api/graphql";
import { ActionLogo } from "../components/logo/ActionLogo";
import { carriedAlong } from "../components/space/moves";
import { statusBucket, TaskStatusIcon } from "../lib/taskStatus";
import { startText, startsLater } from "../lib/upcoming";
import { type CardKind, cardKindOf, finishOf, type Lane, structureOf, structuresIn, textArg } from "./inboxLanes";
import { useInboxActions } from "./useInboxActions";

/** The kind a card's grip drags: only the inbox board's lanes take it. */
export const INBOX_CARD_DRAG = "rekuest-inbox-card";

export type InboxCardDrag = { id: string; lane: Lane; finishesInPlace: boolean };

const GLYPH: Record<Exclude<CardKind, "action">, { icon: LucideIcon; label: string; tone: string }> = {
  todo: { icon: ListTodo, label: "To-do", tone: "text-sky-500" },
  review: { icon: ScanEye, label: "Review", tone: "text-violet-500" },
  perform: { icon: ClipboardList, label: "Protocol", tone: "text-amber-500" },
};

/** What a card says it is about: its title, a line under it, and the objects it names. */
const contentOf = (task: InboxTaskFragment, kind: CardKind) => {
  const args = task.args;
  switch (kind) {
    case "todo": {
      const about = structureOf((args as Record<string, unknown>)?.about);
      return { title: textArg(args, "title") ?? "To-do", detail: textArg(args, "description"), objects: about ? [about] : [] };
    }
    case "review": {
      const subject = structureOf((args as Record<string, unknown>)?.subject);
      return { title: textArg(args, "question") ?? "Have a look at this", detail: undefined, objects: subject ? [subject] : [] };
    }
    case "perform": {
      const protocol = structureOf((args as Record<string, unknown>)?.protocol);
      return { title: "Perform a protocol", detail: textArg(args, "note"), objects: protocol ? [protocol] : [] };
    }
    default:
      return { title: task.action.name, detail: carriedAlong(args)?.route ?? undefined, objects: structuresIn(args) };
  }
};

/** Turning a task down, with a reason if there is one. */
const DeclineRow = ({ onDecline, onCancel }: { onDecline: (reason: string) => void; onCancel: () => void }) => {
  const [reason, setReason] = useState("");
  return (
    <form
      className="flex items-center gap-1"
      onSubmit={(event) => {
        event.preventDefault();
        onDecline(reason);
      }}
    >
      <Input autoFocus value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Why not? (optional)" className="h-7 text-xs" />
      <Button type="submit" size="sm" variant="destructive" className="h-7 px-2 text-xs">
        Decline
      </Button>
      <Button type="button" size="icon" variant="ghost" className="h-7 w-7" onClick={onCancel} aria-label="Keep it">
        <X className="h-3.5 w-3.5" />
      </Button>
    </form>
  );
};

/** What the card's foot does in its lane: start it, finish it (in place when it asks for nothing or a yes/no), or open it. */
const LaneControls = ({ task, lane, busy, run }: { task: InboxTaskFragment; lane: Lane; busy: boolean; run: (fn: () => Promise<unknown>, failed: string) => void }) => {
  const actions = useInboxActions();
  const finish = finishOf(task);
  if (lane === "done") return null;
  if (lane === "approve") {
    return (
      <RekuestTask.DetailLink object={task} className="ml-auto">
        <Button size="sm" variant="outline" className="h-7 px-2 text-xs">
          Decide…
        </Button>
      </RekuestTask.DetailLink>
    );
  }
  const start = lane === "todo" && (
    <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" disabled={busy} onClick={() => run(() => actions.start(task.id), "Couldn't start it")}>
      <Play className="mr-1 h-3 w-3" />
      Start
    </Button>
  );
  const done =
    finish.kind === "done" ? (
      <Button size="sm" variant="outline" className="h-7 px-2 text-xs" disabled={busy} onClick={() => run(() => actions.complete(task.id), "Couldn't finish it")}>
        <Check className="mr-1 h-3 w-3" />
        Done
      </Button>
    ) : finish.kind === "yesno" ? (
      <>
        <Button size="sm" variant="outline" className="h-7 px-2 text-xs" disabled={busy} onClick={() => run(() => actions.complete(task.id, { [finish.key]: true }), "Couldn't send your answer")}>
          <ThumbsUp className="mr-1 h-3 w-3" />
          Approve
        </Button>
        <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" disabled={busy} onClick={() => run(() => actions.complete(task.id, { [finish.key]: false }), "Couldn't send your answer")}>
          <ThumbsDown className="mr-1 h-3 w-3" />
          No
        </Button>
      </>
    ) : (
      <RekuestTask.DetailLink object={task}>
        <Button size="sm" variant="outline" className="h-7 px-2 text-xs">
          {cardKindOf(task) === "perform" ? "Record it…" : "Finish…"}
        </Button>
      </RekuestTask.DetailLink>
    );
  return (
    <div className="ml-auto flex items-center gap-1">
      {start}
      {done}
    </div>
  );
};

/**
 * One card on the inbox board, drawn for what it is: a to-do (its title and
 * what it is about), a review (the question and what to look at), a protocol
 * to perform, or an action taken on by hand (its logo and the objects it names).
 * The card is the task's smart object (right-click for its actions); the grip
 * moves it to another lane, as the buttons in its foot do.
 */
export const InboxCard = ({ task, lane }: { task: InboxTaskFragment; lane: Lane }) => {
  const kind = cardKindOf(task);
  const { title, detail, objects } = contentOf(task, kind);
  const actions = useInboxActions();
  const [busy, setBusy] = useState(false);
  const [declining, setDeclining] = useState(false);
  const movable = lane === "todo" || lane === "doing";
  const grip = useDragSource({
    kind: INBOX_CARD_DRAG,
    getData: (): InboxCardDrag => ({ id: task.id, lane, finishesInPlace: finishOf(task).kind === "done" }),
  });
  const run = (fn: () => Promise<unknown>, failed: string) => {
    setBusy(true);
    fn()
      .catch(reportErrorAs(failed))
      .finally(() => setBusy(false));
  };
  const from = task.caller?.user.sub;
  const glyph = kind === "action" ? null : GLYPH[kind];
  const ended = lane === "done" ? statusBucket(task.latestEventKind, task.isDone) : null;
  // Planned: when it starts, called out once it reminded.
  const planned = !task.isDone && startsLater(task);

  return (
    <div data-inbox-card={task.id} className="group/card has-[[data-dragging=true]]:opacity-40">
      <RekuestTask.Smart object={{ id: task.id }} className={cn("rounded-lg border bg-card p-2 shadow-xs", lane === "done" && "opacity-75")}>
        <div className="flex flex-col gap-2">
          <div className="flex items-start gap-1.5">
            {movable && (
              <div ref={grip} className="-ml-1 mt-0.5 cursor-grab text-muted-foreground active:cursor-grabbing" aria-label="Drag to another lane">
                <GripVertical className="size-4" />
              </div>
            )}
            {glyph ? (
              <glyph.icon className={cn("mt-0.5 size-4 shrink-0", glyph.tone)} aria-label={glyph.label} />
            ) : (
              <ActionLogo action={task.action} className="mt-0.5 size-4 shrink-0 rounded" />
            )}
            <RekuestTask.DetailLink object={task} className="min-w-0 flex-1 text-sm font-medium leading-snug hover:underline">
              {title}
            </RekuestTask.DetailLink>
            {ended && <TaskStatusIcon kind={task.latestEventKind} isDone={task.isDone} className="mt-0.5 size-3.5 shrink-0" />}
            {movable && !declining && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon" className="invisible h-5 w-5 group-hover/card:visible data-[state=open]:visible" aria-label="More">
                    <MoreHorizontal className="h-3.5 w-3.5" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem className="text-destructive" onSelect={() => setDeclining(true)}>
                    <X className="mr-2 h-3.5 w-3.5" />
                    Decline…
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
          {detail && <p className="line-clamp-2 text-xs text-muted-foreground">{detail}</p>}
          {objects.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {objects.slice(0, 4).map((object) => (
                <StructureDisplay key={`${object.identifier}:${object.id}`} identifier={object.identifier} id={object.id} variant="chip" link />
              ))}
              {objects.length > 4 && <span className="text-xs text-muted-foreground">+{objects.length - 4}</span>}
            </div>
          )}
          {lane === "doing" && task.latestProgress != null && <Progress value={task.latestProgress} className="h-1" />}
          {planned && (
            <p className={cn("flex items-center gap-1 text-xs", task.remindedAt ? "font-medium text-amber-600 dark:text-amber-400" : "text-muted-foreground")}>
              <Clock className="size-3.5 shrink-0" />
              {task.remindedAt ? "Upcoming · starts" : "Starts"} {startText(task.notBefore!)}
            </p>
          )}
          {lane !== "done" && !planned && task.latestMessage && <p className="truncate text-xs italic text-muted-foreground">{task.latestMessage}</p>}
          {declining ? (
            <DeclineRow
              onCancel={() => setDeclining(false)}
              onDecline={(reason) => run(() => actions.decline(task.id, reason).then(() => setDeclining(false)), "Couldn't decline it")}
            />
          ) : (
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              {from && <StructureDisplay identifier="@lok/user" id={from} variant="avatar" className="h-5 w-5 shrink-0" />}
              <Timestamp date={lane === "done" && task.finishedAt ? task.finishedAt : task.createdAt} relative className="shrink-0" />
              {ended === "cancelled" && <span>· declined</span>}
              <LaneControls task={task} lane={lane} busy={busy} run={run} />
            </div>
          )}
        </div>
      </RekuestTask.Smart>
    </div>
  );
};
