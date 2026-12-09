import { useDialogSubmit } from "@/core/dialogs/useDialogSubmit";
import { CreateableSearchField } from "@/core/forms/CreateableSearchField";
import { IntField } from "@arkitektio/bsx/ports/forms/IntField";
import { Button } from "@/core/ui/button";
import { DialogBody, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/core/ui/dialog";
import { Form } from "@/core/ui/form";
import { useMikro } from "@/mikro/api/funcs";
import { useEffect } from "react";
import { useForm, useWatch } from "react-hook-form";
import { ClassVerb, useCreateClassMentionMutation, useKindFeaturesQuery } from "../../api/graphql";
import { GENERAL_FEATURE } from "../../components/entity/features";
import { FeatureField } from "../../components/entity/FeatureField";
import { classVerbOf, type MentionTarget, resolveSource } from "../../components/entity/mentionTargets";
import { useKindPicker } from "../../components/entity/pickers";

type Values = { kind?: string; channel?: string; feature: string };

/** Say what kind of thing this shows: a channel labels one (MAP2), a shape is classified as one. */
export const ClassifyForm = ({ target }: { target: MentionTarget }) => {
  const client = useMikro();
  const verb = classVerbOf(target);
  const form = useForm<Values>({ defaultValues: { feature: GENERAL_FEATURE } });
  const kind = useWatch({ control: form.control, name: "kind" });
  const { data: picked } = useKindFeaturesQuery({ variables: { id: kind ?? "" }, skip: !kind });
  useEffect(() => form.setValue("feature", GENERAL_FEATURE), [kind, form]);
  const kinds = useKindPicker();
  const [mention] = useCreateClassMentionMutation({ refetchQueries: ["GetClassMentions"] });
  const { submit, submitting } = useDialogSubmit(
    async ({ kind, channel, feature }: Values) => {
      if (!verb) throw new Error("A scalar is about one thing, not a kind");
      if (!kind) throw new Error("Which kind?");
      const index = channel === undefined || channel === "" ? null : Number(channel);
      const source = await resolveSource(client, target, index);
      return mention({ variables: { input: { verb, kind, source, feature: feature || GENERAL_FEATURE } } });
    },
    { errorTitle: "Couldn't record the kind" },
  );
  const labels = verb === ClassVerb.Labels;

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(submit)}>
        <DialogHeader>
          <DialogTitle>{labels ? "Shows a kind" : "Classify as"}</DialogTitle>
          <DialogDescription>
            {labels ? "This data, or one of its channels, shows a kind of thing (MAP2, Nucleus)." : "This shape is one of a kind of thing."}
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="grid gap-4">
          <CreateableSearchField name="kind" label="Kind" description="Type to make a new kind." search={kinds.search} create={kinds.create} />
          {kind && verb && <FeatureField features={picked?.entityKind.features} target={target} isLink={verb === ClassVerb.Classifies} />}
          {target.kind === "dataset" && (
            <IntField name="channel" label="Channel" description="Its index on the c axis. Leave empty for the whole dataset." placeholder="whole dataset" />
          )}
        </DialogBody>
        <DialogFooter>
          <Button type="submit" disabled={submitting}>
            Save
          </Button>
        </DialogFooter>
      </form>
    </Form>
  );
};
