import { useDialogSubmit } from "@/core/dialogs/useDialogSubmit";
import { CreateableSearchField } from "@/core/forms/CreateableSearchField";
import { Button } from "@/core/ui/button";
import { DialogBody, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/core/ui/dialog";
import { Form } from "@/core/ui/form";
import { useMikro } from "@/mikro/api/funcs";
import { useEffect } from "react";
import { useForm, useWatch } from "react-hook-form";
import { InstanceVerb, useCreateInstanceMentionMutation, useEntityKindFeaturesQuery } from "../../api/graphql";
import { GENERAL_FEATURE } from "../../components/entity/features";
import { FeatureField } from "../../components/entity/FeatureField";
import { instanceVerbOf, type MentionTarget, resolveSource } from "../../components/entity/mentionTargets";
import { useEntityPicker, useKindPicker } from "../../components/entity/pickers";

type Values = { kind?: string; entity?: string; feature: string };

/** Say which feature of which thing this data is about (or, a shape, is): `soma` of Neuron 7. */
export const MentionEntityForm = ({ target }: { target: MentionTarget }) => {
  const client = useMikro();
  const verb = instanceVerbOf(target);
  const form = useForm<Values>({ defaultValues: { feature: GENERAL_FEATURE } });
  const [kind, entity] = useWatch({ control: form.control, name: ["kind", "entity"] });
  const { data: picked } = useEntityKindFeaturesQuery({ variables: { id: entity ?? "" }, skip: !entity });
  // Another entity may be of another kind, with other features: start again from the whole thing.
  useEffect(() => form.setValue("feature", GENERAL_FEATURE), [entity, form]);
  const kinds = useKindPicker();
  const entities = useEntityPicker(kind);
  const [mention] = useCreateInstanceMentionMutation({ refetchQueries: ["GetInstanceMentions", "GetEntity"] });

  const { submit, submitting } = useDialogSubmit(
    async (values: Values) => {
      if (!values.entity) throw new Error("Of which thing?");
      const source = await resolveSource(client, target);
      return mention({ variables: { input: { verb, entity: values.entity, source, feature: values.feature || GENERAL_FEATURE } } });
    },
    { errorTitle: "Couldn't link it" },
  );

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(submit)}>
        <DialogHeader>
          <DialogTitle>{verb === InstanceVerb.Marks ? "Marks a feature" : "Measures a feature"}</DialogTitle>
          <DialogDescription>
            {verb === InstanceVerb.Marks ? "This shape is a feature of one thing: the soma of Neuron 7." : "This data is about a feature of one thing: the soma of Neuron 7."}
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="grid gap-3">
          <div className="grid grid-cols-2 items-start gap-3">
            {entity ? (
              <FeatureField kind={picked?.entity.kind} target={target} />
            ) : (
              <div className="grid gap-2">
                <span className="text-sm font-medium">Feature</span>
                <span className="flex h-9 items-center rounded-md border border-dashed px-3 text-sm text-muted-foreground">of the thing you pick</span>
              </div>
            )}
            <CreateableSearchField name="entity" label="of" placeholder="Pick a thing" search={entities.search} create={entities.create} />
          </div>
          <details className="text-sm">
            <summary className="cursor-pointer text-muted-foreground">New thing, or only things of one kind</summary>
            <div className="mt-2">
              <CreateableSearchField
                name="kind"
                label="Kind"
                description="Narrows the search; a new name typed above is made of this kind."
                search={kinds.search}
                create={kinds.create}
              />
            </div>
          </details>
        </DialogBody>
        <DialogFooter>
          <Button type="submit" disabled={submitting}>
            {verb === InstanceVerb.Marks ? "Mark" : "Measure"}
          </Button>
        </DialogFooter>
      </form>
    </Form>
  );
};
