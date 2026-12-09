import { useDialogSubmit } from "@/core/dialogs/useDialogSubmit";
import { Button } from "@/core/ui/button";
import { ErrorNote } from "@/core/ui/error-note";
import { DialogBody, DialogDescription, DialogFooter, DialogForm, DialogHeader, DialogTitle } from "@/core/ui/dialog";
import { Form } from "@/core/ui/form";
import { CalendarClock, Dna, Link2, Sparkles } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { type BehaviourInput, type DetailEntityKindFragment, KindSource, useGetEntityKindQuery, useUpdateEntityKindMutation } from "../../api/graphql";
import { withBehaviour } from "../../components/entity/behaviours";
import { IconChoices, REAGENT_ICON } from "../../components/entity/reagentIcons";
import { BEARS_HINT, BINDS_HINT, KindRefField, PeakFields } from "../../components/entity/ReagentFields";

type Kind = "binds" | "bears" | "fluoresces" | "expires" | "carries";

const CHOICES = [
  { value: "binds" as const, label: "Binds", hint: "By affinity", icon: Link2 },
  { value: "bears" as const, label: "Carries", hint: "Covalently", icon: REAGENT_ICON.secondary },
  { value: "fluoresces" as const, label: "Fluoresces", hint: "Its peaks", icon: Sparkles },
  { value: "expires" as const, label: "Expires", hint: "Each one has a date", icon: CalendarClock },
  { value: "carries" as const, label: "Carries its own", hint: "Chosen per entity", icon: Dna },
];

/** What the two behaviours that give each entity a field add, in a sentence. */
const PER_ENTITY: Partial<Record<Kind, (label: string) => string>> = {
  expires: (label) =>
    `Each ${label} gets an expiry date: a column in its table, and the lots expiring soon can be listed across every kind.`,
  carries: (label) =>
    `Each ${label} gets a field for what it carries of its own, a reporter like YFP: channels of anything taken from it show that. For what no recorded event explains (an injection says it itself).`,
};

type Values = { target: string | null; excitationPeak: string; emissionPeak: string };

const AddBehaviour = ({ kind }: { kind: DetailEntityKindFragment }) => {
  const [type, setType] = useState<Kind>("binds");
  const form = useForm<Values>({ defaultValues: { target: null, excitationPeak: "", emissionPeak: "" } });
  const [update] = useUpdateEntityKindMutation({ refetchQueries: ["GetEntityKind", "GetEntityKinds", "ChannelLabelling"] });
  const { submit, submitting } = useDialogSubmit(
    async ({ target, excitationPeak, emissionPeak }: Values) => {
      let added: BehaviourInput;
      if (type === "expires" || type === "carries") {
        added = type === "expires" ? { expires: true } : { carries: true };
      } else if (type === "fluoresces") {
        if (!emissionPeak.trim()) throw new Error("Say where it fluoresces: its emission peak, like 519 nm.");
        added = { fluoresces: { emission: emissionPeak.trim(), excitation: excitationPeak.trim() || undefined } };
      } else {
        if (!target) throw new Error(`Pick what ${kind.label} ${type === "binds" ? "binds" : "carries"}.`);
        added = type === "binds" ? { binds: target } : { bears: target };
      }
      return update({ variables: { input: { id: kind.id, behaviours: withBehaviour(kind, added) } } });
    },
    { errorTitle: "Couldn't add the behaviour" },
  );

  return (
    <Form {...form}>
      <DialogForm onSubmit={form.handleSubmit((values) => submit(values))}>
        <DialogHeader>
          <DialogTitle>Add a behaviour to {kind.label}</DialogTitle>
          <DialogDescription>What it does: channel labelling reads it to say what a channel shows. Some give each of its entities a field.</DialogDescription>
        </DialogHeader>
        <DialogBody className="gap-4">
          <IconChoices label="What it does" options={CHOICES} value={type} onChange={setType} />
          {type === "binds" && (
            <KindRefField key="binds" name="target" label="Binds" placeholder="MAP2, Chicken IgG, DNA…" description={BINDS_HINT} database={KindSource.Uniprot} />
          )}
          {type === "bears" && (
            <KindRefField key="bears" name="target" label="Carries" placeholder="AF488, Rabbit IgG, biotin…" description={BEARS_HINT} database={KindSource.Fpbase} />
          )}
          {type === "fluoresces" && <PeakFields description="Set, a channel can detect it." />}
          {PER_ENTITY[type] && <p className="text-sm text-muted-foreground">{PER_ENTITY[type]!(kind.label)}</p>}
        </DialogBody>
        <DialogFooter>
          <Button type="submit" disabled={submitting}>
            Add
          </Button>
        </DialogFooter>
      </DialogForm>
    </Form>
  );
};

/**
 * Add one behaviour to a kind: what it binds, what it carries, where it
 * fluoresces; or a field each of its entities gets (an expiry, what it carries
 * of its own). Opened with the kind's id (from its page or its menu), so it reads
 * the kind itself; what it already does is kept.
 */
export const AddBehaviourForm = ({ kind }: { kind: string }) => {
  const { data, error } = useGetEntityKindQuery({ variables: { id: kind } });
  if (!data)
    return (
      <DialogHeader>
        <DialogTitle>Add a behaviour</DialogTitle>
        {error ? <ErrorNote error={error} title="Couldn't load the kind" /> : <DialogDescription>Loading the kind…</DialogDescription>}
      </DialogHeader>
    );
  return <AddBehaviour kind={data.entityKind} />;
};
