import { useDialog } from "@/core/dialogs/registry";
import { reportError } from "@/core/notify";
import { Button } from "@/core/ui/button";
import { DialogBody, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/core/ui/dialog";
import { Input } from "@/core/ui/input";
import { ArrowLeft, FlaskConical, Users } from "lucide-react";
import { type IconChoice, IconChoices } from "../../components/entity/reagentIcons";
import { useState } from "react";
import { KindCategory, RoleDirection, useEnsureEntityKindMutation } from "../../api/graphql";
import { kindKeyOf } from "../../components/entity/mentionTargets";
import type { ParticipantDraft } from "../../components/protocol/roleMentions";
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

/** Done to, or applied: what a participant named in the steps is to the event. */
const TAKES_PART: IconChoice<RoleDirection>[] = [
  { value: RoleDirection.ActedOn, label: "Done to", hint: "The event happens to it and it carries on", icon: Users },
  { value: RoleDirection.Applied, label: "Applied", hint: "Put in or used up", icon: FlaskConical },
];

/** The sort a pick from "@" starts as: its kind's category, a tag's reagents, else kinds named outright. */
const sortOfDraft = (draft: ParticipantDraft): ParticipantSort =>
  draft.category ?? (draft.tags?.length ? KindCategory.Reagent : "KINDS");

/**
 * Add a participant to the protocol being written, in two steps: what sort of
 * thing (a reagent, another specimen, …), then which kinds and how many. It
 * saves nothing: `onAdd` hands the row to the protocol editor that opened it
 * (so it is only ever opened from that page, in the same window).
 */
export const AddParticipantForm = ({
  direction: given,
  taken,
  onAdd,
  draft,
}: {
  direction: RoleDirection;
  /** The names participants already have. */
  taken: string[];
  onAdd: (row: RoleRow) => void;
  /** Started from "@" in the steps: the kinds or tag picked there, or a kind to make. */
  draft?: ParticipantDraft;
}) => {
  const { closeDialog } = useDialog();
  const [direction, setDirection] = useState(given);
  const out = direction === RoleDirection.Out;
  const words = HEADINGS[direction];
  const [sort, setSort] = useState<ParticipantSort | null>(draft && !draft.newKind ? sortOfDraft(draft) : null);
  const [kinds, setKinds] = useState<KindRef[]>(draft?.kinds ?? []);
  const [tags, setTags] = useState<string[]>(draft?.tags ?? []);
  const [ensureKind, { loading: making }] = useEnsureEntityKindMutation({ refetchQueries: ["GetEntityKinds"] });
  /** A sort picked; for "@" with a new word, its kind is made of that sort first. */
  const pick = async (value: ParticipantSort) => {
    if (draft?.newKind && value !== "KINDS") {
      try {
        const { data } = await ensureKind({
          variables: { input: { key: kindKeyOf(draft.newKind), label: draft.newKind, category: value } },
        });
        if (data) setKinds([{ id: data.ensureEntityKind.id, key: data.ensureEntityKind.key, label: data.ensureEntityKind.label }]);
      } catch (error) {
        reportError(error, `Couldn't make the kind ${draft.newKind}`);
        return;
      }
      if (!out) setDirection(value === KindCategory.Reagent ? RoleDirection.Applied : RoleDirection.ActedOn);
    }
    setSort(value);
  };
  const [range, setRange] = useState({ min: "1", max: "1" });
  const [name, setName] = useState<string | null>(null);
  const choice = PARTICIPANT_SORTS.find((option) => option.value === sort);
  const called = name ?? (sort ? participantName(sort, kinds, taken, tags) : "");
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
            {/* A new word needs its category: "name the kinds yourself" makes none. */}
            {PARTICIPANT_SORTS.filter(({ value }) => !(draft?.newKind && value === "KINDS")).map(({ value, label, hint, made, icon: Icon }) => (
              <button
                key={value}
                type="button"
                className="flex flex-col items-start gap-1 rounded-lg border border-border/60 p-3 text-left hover:bg-muted/40"
                disabled={making}
                onClick={() => void pick(value)}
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
            {draft && !out && (
              <div className="grid gap-1.5">
                <Label>Takes part as</Label>
                <IconChoices compact label="Takes part as" options={TAKES_PART} value={direction} onChange={setDirection} />
              </div>
            )}
            <div className="grid gap-1.5">
              <Label>{sort === "KINDS" ? "Which kinds" : "Any of them, or only these kinds"}</Label>
              <KindPicker value={kinds} onChange={setKinds} tags={tags} onTagsChange={setTags} category={sort === "KINDS" || !sort ? undefined : sort} />
              {kinds.length === 0 && tags.length === 0 && (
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
                onAdd(participantRow({ sort, direction, kinds, tags, ...range, key: called }));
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
