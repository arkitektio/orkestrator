import { reportErrorAs } from "@/core/notify";
import {useTaskCalls} from "../../session/calls";
import { Button } from "@/core/ui/button";
import { Textarea } from "@/core/ui/textarea";
import { cn } from "@/core/util/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/core/ui/dropdown-menu";
import { ArgPortFragment, HoldRemember, useDetailActionQuery } from "@/rekuest/api/graphql";
import { ActionLogo } from "@/rekuest/components/logo/ActionLogo";
import { ActionMonogram } from "@/rekuest/components/logo/ActionMonogram";
import { TakeOver } from "@/rekuest/human/TakeOver";
import { AskClosed, askClosedText, HoldDecision, HoldRequest } from "@/rekuest/lib/holds";
import { Check, CheckCircle2, ChevronDown, Hand, Loader2, MessageSquarePlus, X, XCircle, Zap } from "lucide-react";
import { useState } from "react";
import { MoveHoldCard } from "./MoveHoldCard";
import { PortValue } from "./PortValue";
import { MaterializedBlokEmbedById } from "../MaterializedBlokEmbed";
import { TaskBlokStatus } from "@/rekuest/api/graphql";

const isEmpty = (value: unknown) =>
  value === undefined ||
  value === null ||
  (typeof value === "object" && Object.keys(value as object).length === 0);

/** The arguments, labelled by the action's ports where it is known, in their order. */
const HoldArgs = ({ args, ports }: { args: unknown; ports?: readonly ArgPortFragment[] }) => {
  if (isEmpty(args) || typeof args !== "object" || Array.isArray(args)) return null;
  const values = args as Record<string, unknown>;
  const keys = [
    ...(ports ?? []).map((port) => port.key).filter((key) => key in values),
    ...Object.keys(values).filter((key) => !(ports ?? []).some((port) => port.key === key)),
  ].filter((key) => !isEmpty(values[key]));
  if (keys.length === 0) return null;
  return (
    <dl className="grid grid-cols-[minmax(3.5rem,auto)_1fr] items-center gap-x-3 gap-y-1.5 rounded-xl border border-border/60 bg-muted/30 px-3 py-2">
      {keys.map((key) => {
        const port = ports?.find((candidate) => candidate.key === key);
        return (
          <div key={key} className="contents">
            <dt className="truncate text-[11px] text-muted-foreground" title={port?.description ?? undefined}>
              {port?.label || key}
            </dt>
            <dd className="min-w-0 text-xs">
              <PortValue value={values[key]} port={port} />
            </dd>
          </div>
        );
      })}
    </dl>
  );
};

/** The action's own logo, or its monogram; a hand for a task's hold on itself. */
const HoldBadge = ({ hold, logo }: { hold: HoldRequest; logo?: Parameters<typeof ActionLogo>[0]["action"]["logo"] }) => {
  const tile = "h-10 w-10 rounded-xl";
  if (hold.kind === "self" || !hold.action) {
    return (
      <span className={cn(tile, "flex shrink-0 items-center justify-center bg-warning/15 text-warning")}>
        <Hand className="h-5 w-5" />
      </span>
    );
  }
  return logo ? (
    <ActionLogo action={{ id: hold.action.id, logo }} className={cn(tile, "bg-muted/40 p-1.5")} />
  ) : (
    <ActionMonogram name={hold.action.name} className={cn(tile, "text-sm")} />
  );
};

/**
 * Something waits for the user's decision: a child an agent asked to run, or a
 * task's own hold. The title and description are the agent's own words, so
 * they are labelled as theirs; what the server knows for certain (the action,
 * the agent, the arguments) is shown beside them, the arguments as what they
 * are. Approve / Deny answer the held task with `decide`. Beside Approve, a
 * call an agent asked for can be approved for good: for the rest of the run,
 * or always (the user's auto list), so it is not asked for again. A move that
 * failed halfway is answered with where the thing is instead. `closed`:
 * the task is being stopped (or ended), so the card is grayed and takes no answer.
 */
export const HoldCard = (props: HoldCardProps) =>
  props.hold.move ? <MoveHoldCard {...props} move={props.hold.move} /> : <DecisionCard {...props} />;

export interface HoldCardProps {
  hold: HoldRequest;
  closed?: AskClosed | null;
  className?: string;
}

const DecisionCard = ({ hold, closed, className }: HoldCardProps) => {
  const {decide} = useTaskCalls();
  const [answer, setAnswer] = useState("");
  const [answering, setAnswering] = useState(false);
  const [sending, setSending] = useState<"approve" | "deny" | null>(null);
  const { data } = useDetailActionQuery({
    variables: { id: hold.action?.id ?? "" },
    skip: !hold.action?.id,
    fetchPolicy: "cache-first",
  });
  const action = data?.action;

  const send = (approved: boolean, values?: Record<string, unknown>, remember?: HoldRemember) => {
    setSending(approved ? "approve" : "deny");
    // Sent, the card stays busy: it goes when the decision comes back as an event.
    // Only a refusal hands the buttons back.
    return decide({ task: hold.task, approved, answer: answer.trim() || null, values: values ?? null, remember: remember ?? null }).catch((error: unknown) => {
      setSending(null);
      reportErrorAs(approved ? (values ? "Couldn't send your answer" : "Couldn't approve it") : "Couldn't deny it")(error);
    });
  };
  // An ask through a blok is answered in the blok: there is nothing to approve, only to dismiss.
  const asksThroughBlok = hold.kind === "self" && !!hold.blok;

  const speaker = hold.callerAgent?.name ?? (hold.kind === "self" ? "A task" : "An agent");
  const closedText = closed ? askClosedText(closed) : null;

  return (
    <div
      role="group"
      aria-label={closedText ? `${hold.title}: ${closedText}` : `Waiting for your decision: ${hold.title}`}
      aria-disabled={closed ? true : undefined}
      className={cn(
        "relative flex w-full flex-col gap-3 overflow-hidden rounded-2xl border bg-card p-3 shadow-sm",
        closed ? "border-border" : "border-warning/30",
        className,
      )}
    >
      {/* The accent: an edge in the waiting colour, so a held card reads as one at a glance. */}
      <span
        aria-hidden
        className={cn("absolute inset-y-0 left-0 w-1", closed ? "bg-muted-foreground/30" : "bg-warning/70")}
      />

      <div className={cn("flex flex-col gap-3", closed && "pointer-events-none select-none opacity-60")}>
      <div className="flex items-start gap-3 pl-1">
        <HoldBadge hold={hold} logo={action?.logo} />
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold leading-snug text-foreground">{hold.title}</div>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-1 text-[11px] text-muted-foreground">
            <span className="font-medium text-foreground/80">{speaker}</span>
            {hold.kind === "assign" && hold.action ? (
              <>
                <span>asks to run</span>
                <span className="font-medium text-foreground/80">{action?.name ?? hold.action.name}</span>
                {hold.agent && (
                  <>
                    <span>on</span>
                    <span className="font-medium text-foreground/80">{hold.agent.name}</span>
                  </>
                )}
              </>
            ) : (
              <span>waits for you</span>
            )}
          </div>
        </div>
      </div>

      {hold.description && (
        <p className="ml-1 border-l-2 border-border pl-3 text-xs leading-relaxed text-muted-foreground">
          {hold.description}
        </p>
      )}

      {hold.kind === "assign" && (
        <div className="pl-1">
          <HoldArgs args={hold.args} ports={action?.args} />
        </div>
      )}

      {asksThroughBlok && hold.blok && (
        <MaterializedBlokEmbedById
          id={hold.blok}
          className="pl-1"
          ask={{
            status:
              sending === "deny"
                ? TaskBlokStatus.Dismissed
                : sending === "approve"
                  ? TaskBlokStatus.Answered
                  : TaskBlokStatus.Waiting,
            // The sentence is the card's footer: the blok only freezes.
            closed: closed ? "" : null,
          }}
          onReturn={(values) => send(true, values)}
        />
      )}
      </div>

      {closedText ? (
        <div className="flex items-center gap-1.5 pl-1 text-[11px] text-muted-foreground">
          {closed !== "ended" && <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" />}
          {closedText}
        </div>
      ) : (
      <>
      {answering && (
        <Textarea
          value={answer}
          onChange={(e) => setAnswer(e.target.value)}
          placeholder="Anything to tell it? (optional)"
          className="ml-1 min-h-14 bg-background/60 text-xs"
          autoFocus
        />
      )}

      <div className="flex items-center gap-1.5 pl-1">
        <span className="mr-auto flex items-center gap-1.5 text-[11px] text-warning">
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-warning/60 motion-reduce:animate-none" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-warning" />
          </span>
          Waiting for you
        </span>
        {!answering && (
          <Button size="sm" variant="ghost" className="h-8 text-xs text-muted-foreground" onClick={() => setAnswering(true)}>
            <MessageSquarePlus className="size-3.5" /> Add a note
          </Button>
        )}
        {hold.kind === "assign" && <TakeOver task={hold.task} disabled={sending !== null} />}
        <Button size="sm" variant="outline" className="h-8 text-xs" disabled={sending !== null} onClick={() => send(false)}>
          {sending === "deny" ? <Loader2 className="size-3.5 animate-spin" /> : <X className="size-3.5" />}{" "}
          {asksThroughBlok ? "Dismiss" : "Deny"}
        </Button>
        {asksThroughBlok ? (
          sending === "approve" && <Loader2 className="size-3.5 animate-spin text-muted-foreground" />
        ) : (
          <div className="flex items-center">
            <Button
              size="sm"
              className={cn("h-8 text-xs", hold.kind === "assign" && "rounded-r-none")}
              disabled={sending !== null}
              onClick={() => send(true)}
            >
              {sending === "approve" ? <Loader2 className="size-3.5 animate-spin" /> : <Check className="size-3.5" />} Approve
            </Button>
            {hold.kind === "assign" && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    size="sm"
                    aria-label="Approve and don't ask again"
                    className="h-8 rounded-l-none border-l border-primary-foreground/20 px-1.5"
                    disabled={sending !== null}
                  >
                    <ChevronDown className="size-3.5" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="max-w-72">
                  <DropdownMenuLabel className="text-[11px] font-normal text-muted-foreground">
                    Approve, and don't ask again for {action?.name ?? hold.action?.name ?? "this action"}
                  </DropdownMenuLabel>
                  <DropdownMenuItem onSelect={() => void send(true, undefined, HoldRemember.Run)}>
                    For the rest of this run
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => void send(true, undefined, HoldRemember.Asker)}>
                    Always, when {hold.callerAction?.name ?? "this action"} asks
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => void send(true, undefined, HoldRemember.Always)}>
                    Always, whoever asks
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        )}
      </div>
      </>
      )}
    </div>
  );
};

/**
 * What became of a hold, as one line in the conversation: approved or declined
 * (with the note, when one was written), or approved without asking in auto-mode.
 */
export const HoldDecisionLine = ({
  hold,
  decision,
  className,
}: {
  hold: HoldRequest;
  decision: HoldDecision;
  className?: string;
}) => {
  const Icon = decision.auto ? Zap : decision.approved ? CheckCircle2 : XCircle;
  const verb = hold.move
    ? decision.approved
      ? "You said where it is"
      : "You gave up"
    : decision.allowance
    ? decision.allowance === "run"
      ? "Ran without asking, allowed for this run"
      : "Ran without asking, always allowed"
    : decision.auto
      ? "Ran without asking"
      : !decision.approved
        ? "You declined"
        : decision.remember === HoldRemember.Run
          ? "You allowed for this run"
          : decision.remember
            ? "You always allow"
            : "You approved";
  if (hold.blok) {
    // An ask through a blok stays as the blok, frozen, with what was answered in it.
    return (
      <MaterializedBlokEmbedById
        id={hold.blok}
        className={className}
        ask={{
          status: decision.approved ? TaskBlokStatus.Answered : TaskBlokStatus.Dismissed,
          values: decision.values,
          decidedBy: decision.user,
        }}
      />
    );
  }
  return (
    <div
      className={cn(
        "flex items-center gap-2 rounded-full border px-3 py-1 text-[11px]",
        decision.approved
          ? "border-success/30 bg-success/5 text-success"
          : "border-border bg-muted/40 text-muted-foreground",
        className,
      )}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" />
      <span className="truncate">
        {verb}: <span className="font-medium">{hold.title}</span>
        {decision.answer && <span className="text-muted-foreground"> · “{decision.answer}”</span>}
      </span>
    </div>
  );
};
