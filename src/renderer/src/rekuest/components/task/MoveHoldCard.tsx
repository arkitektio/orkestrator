import { reportErrorAs } from "@/core/notify";
import { Button } from "@/core/ui/button";
import { cn } from "@/core/util/utils";
import { MoveOutcome, useSettleMoveMutation } from "@/rekuest/api/graphql";
import { askClosedText, type HeldMove } from "@/rekuest/lib/holds";
import { Check, Hand, Loader2, RotateCcw, X, type LucideIcon } from "lucide-react";
import { useState } from "react";
import type { HoldCardProps } from "./HoldCard";

/**
 * A robot stopped halfway with a thing, and the run waits: somebody puts the thing somewhere,
 * says where, and the run goes on from there.
 */
export const MoveHoldCard = ({ hold, move, closed, className }: HoldCardProps & { move: HeldMove }) => {
  const [settle] = useSettleMoveMutation();
  const [sending, setSending] = useState<MoveOutcome | null>(null);

  // Sent, the card stays busy: it goes when the answer comes back as an event.
  const say = (outcome: MoveOutcome) => {
    setSending(outcome);
    void settle({ variables: { input: { task: hold.task, outcome } } }).catch((error: unknown) => {
      setSending(null);
      reportErrorAs("Couldn't go on")(error);
    });
  };

  const choices: { outcome: MoveOutcome; icon: LucideIcon; label: string; means: string }[] = [
    ...(move.byHand
      ? [{ outcome: MoveOutcome.There, icon: Check, label: "It's there now", means: `You put it in ${move.target}. The run goes on.` }]
      : []),
    { outcome: MoveOutcome.Again, icon: RotateCcw, label: "Try again", means: `You put it back in ${move.source}. ${move.agent} moves it once more.` },
    { outcome: MoveOutcome.GiveUp, icon: X, label: "Give up", means: "The move fails." },
  ];

  return (
    <div
      role="group"
      aria-label={closed ? `${hold.title}: ${askClosedText(closed)}` : `Waiting for you: ${hold.title}`}
      aria-disabled={closed ? true : undefined}
      className={cn(
        "flex w-full flex-col gap-3 rounded-2xl border bg-card p-3 shadow-sm",
        closed ? "border-border" : "border-warning/30",
        className,
      )}
    >
      <div className={cn("flex items-start gap-3", closed && "opacity-60")}>
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-warning/15 text-warning">
          <Hand className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold leading-snug">{hold.title}</div>
          {move.error && <div className="mt-0.5 text-xs text-muted-foreground">{move.error}</div>}
        </div>
      </div>
      {closed ? (
        <div className="text-[11px] text-muted-foreground">{askClosedText(closed)}</div>
      ) : (
        <div className="flex flex-col gap-1.5">
          {choices.map(({ outcome, icon: Icon, label, means }) => (
            <div key={outcome} className="flex items-center gap-3">
              <Button
                size="sm"
                variant="outline"
                className="h-8 w-32 shrink-0 justify-start text-xs"
                disabled={sending !== null}
                onClick={() => say(outcome)}
              >
                {sending === outcome ? <Loader2 className="size-3.5 animate-spin" /> : <Icon className="size-3.5" />} {label}
              </Button>
              <span className="text-xs text-muted-foreground">{means}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
