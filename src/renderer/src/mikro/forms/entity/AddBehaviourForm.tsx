import { useDialogSubmit } from "@/core/dialogs/useDialogSubmit";
import { Button } from "@/core/ui/button";
import { ErrorNote } from "@/core/ui/error-note";
import { DialogBody, DialogDescription, DialogFooter, DialogForm, DialogHeader, DialogTitle } from "@/core/ui/dialog";
import { Form } from "@/core/ui/form";
import { Link2, Sparkles } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { type BehaviourInput, type DetailEntityKindFragment, KindSource, useGetEntityKindQuery, useUpdateEntityKindMutation } from "../../api/graphql";
import { withBehaviour } from "../../components/entity/behaviours";
import { IconChoices, REAGENT_ICON } from "../../components/entity/reagentIcons";
import { BEARS_HINT, BINDS_HINT, KindRefField, PeakFields } from "../../components/entity/ReagentFields";

type Kind = "binds" | "bears" | "fluoresces";

const CHOICES = [
  { value: "binds" as const, label: "Binds", hint: "By affinity", icon: Link2 },
  { value: "bears" as const, label: "Carries", hint: "Covalently", icon: REAGENT_ICON.secondary },
  { value: "fluoresces" as const, label: "Fluoresces", hint: "Its peaks", icon: Sparkles },
];

type Values = { target: string | null; excitationPeak: string; emissionPeak: string };

const AddBehaviour = ({ kind }: { kind: DetailEntityKindFragment }) => {
  const [type, setType] = useState<Kind>("binds");
  const form = useForm<Values>({ defaultValues: { target: null, excitationPeak: "", emissionPeak: "" } });
  const [update] = useUpdateEntityKindMutation({ refetchQueries: ["GetEntityKind", "GetEntityKinds", "ChannelLabelling"] });
  const { submit, submitting } = useDialogSubmit(
    async ({ target, excitationPeak, emissionPeak }: Values) => {
      let added: BehaviourInput;
      if (type === "fluoresces") {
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
          <DialogDescription>What it does: channel labelling reads it to say what a channel shows.</DialogDescription>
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
 * Add one behaviour to a kind: what it binds, what it carries, or where it
 * fluoresces. Opened with the kind's id (from its page or its menu), so it reads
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
