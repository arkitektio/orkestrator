import { useDialog } from "@/core/dialogs/registry";
import { Button } from "@/core/ui/button";
import { DialogBody, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/core/ui/dialog";
import { Input } from "@/core/ui/input";
import { ArrowLeft } from "lucide-react";
import { useState } from "react";
import { RoleDirection } from "../../api/graphql";
import { PARTICIPANT_SORTS, type ParticipantSort, participantName, participantRow } from "../../components/protocol/participants";
import { CountPills, KindPicker, Label } from "../../components/protocol/parts";
import type { KindRef } from "../../components/protocol/protocolForm";
import type { RoleRow } from "../../components/protocol/protocolForm";

const HEADINGS: Record<RoleDirection, { title: string; description: string }> = {
  [RoleDirection.ActedOn]: {
    title: "What is it done to?",
    description: "Something there already that the event happens to, and that carries on: the animal, the slice.",
  },
  [RoleDirection.Applied]: {
    title: "What is applied?",
    description: "Something put in or used up: an antibody, a virus lot, a fixative.",
  },
  [RoleDirection.Out]: { title: "What comes out?", description: "Something the event makes: it does not exist before." },
};

/**
 * Add a participant to the protocol being written, in two steps: what sort of
 * thing (a reagent, another specimen, …), then which kinds and how many. It
 * saves nothing: `onAdd` hands the row to the protocol editor that opened it
 * (so it is only ever opened from that page, in the same window).
 */
export const AddParticipantForm = ({
  direction,
  taken,
  onAdd,
}: {
  direction: RoleDirection;
  /** The names participants already have. */
  taken: string[];
  onAdd: (row: RoleRow) => void;
}) => {
  const { closeDialog } = useDialog();
  const out = direction === RoleDirection.Out;
  const words = HEADINGS[direction];
  const [sort, setSort] = useState<ParticipantSort | null>(null);
  const [kinds, setKinds] = useState<KindRef[]>([]);
  const [range, setRange] = useState({ min: "1", max: "1" });
  const [name, setName] = useState<string | null>(null);
  const choice = PARTICIPANT_SORTS.find((option) => option.value === sort);
  const called = name ?? (sort ? participantName(sort, kinds, taken) : "");
  const clash = taken.some((other) => other.trim().toLowerCase() === called.trim().toLowerCase());

  return (
    <>
      <DialogHeader>
        <DialogTitle>{words.title}</DialogTitle>
        <DialogDescription>{words.description}</DialogDescription>
      </DialogHeader>
      {!choice || !sort ? (
        <DialogBody>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {PARTICIPANT_SORTS.map(({ value, label, hint, made, icon: Icon }) => (
              <button
                key={value}
                type="button"
                className="flex flex-col items-start gap-1 rounded-lg border border-border/60 p-3 text-left hover:bg-muted/40"
                onClick={() => setSort(value)}
              >
                <Icon className="size-6 text-muted-foreground" />
                <span className="text-sm font-medium">{label}</span>
                <span className="text-xs text-muted-foreground">{out ? made : hint}</span>
              </button>
            ))}
          </div>
        </DialogBody>
      ) : (
        <>
          <DialogBody className="gap-4">
            <div className="flex items-center gap-2 text-sm font-medium">
              <choice.icon className="size-5 text-muted-foreground" /> {choice.label}
            </div>
            <div className="grid gap-1.5">
              <Label>{sort === "KINDS" ? "Which kinds" : "Any of them, or only these kinds"}</Label>
              <KindPicker value={kinds} onChange={setKinds} />
              {kinds.length === 0 && (
                <span className="text-xs text-muted-foreground">
                  {sort === "KINDS" ? "None named: anything can be it." : `None named: any ${choice.label.replace(/^An? /, "")} will do.`}
                </span>
              )}
            </div>
            <div className="grid gap-1.5">
              <Label>How many</Label>
              <CountPills min={range.min} max={range.max} onChange={setRange} />
            </div>
            <div className="grid gap-1.5">
              <Label>Called</Label>
              <Input value={called} onChange={(event) => setName(event.target.value)} className="max-w-xs" aria-label="Called" />
              <span className="text-xs text-muted-foreground">
                {clash ? "Another participant is called that already." : "The word it goes by when an event is recorded."}
              </span>
            </div>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setSort(null)}>
              <ArrowLeft className="mr-1 h-3 w-3" /> Back
            </Button>
            <Button
              type="button"
              disabled={!called.trim() || clash}
              onClick={() => {
                onAdd(participantRow({ sort, direction, kinds, ...range, key: called }));
                closeDialog();
              }}
            >
              Add
            </Button>
          </DialogFooter>
        </>
      )}
    </>
  );
};
