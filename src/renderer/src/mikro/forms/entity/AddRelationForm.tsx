import { useDialogSubmit } from "@/core/dialogs/useDialogSubmit";
import { ChoicesField } from "@/core/forms/ChoicesField";
import { GraphQLSearchField } from "@/core/forms/GraphQLSearchField";
import { Button } from "@/core/ui/button";
import { DialogBody, DialogDescription, DialogFooter, DialogForm, DialogHeader, DialogTitle } from "@/core/ui/dialog";
import { ErrorNote } from "@/core/ui/error-note";
import { Form } from "@/core/ui/form";
import { StringField } from "@arkitektio/bsx/ports/forms/StringField";
import { useForm, useWatch } from "react-hook-form";
import { type EntityRelationsQuery, useCreateRelationMutation, useEntityRelationsQuery, useRelationTargetOptionsLazyQuery } from "../../api/graphql";
import { eachRelations } from "../../components/entity/behaviours";
import { relationTypeText } from "../../components/entity/RelationTypePicker";
import { TimelessNote } from "../../components/entity/TimelessNote";

type Values = { type: string; target: string | null; sourceFeature: string; targetFeature: string };

const AddRelation = ({ entity }: { entity: EntityRelationsQuery["entity"] }) => {
  const types = eachRelations(entity.kind);
  const form = useForm<Values>({ defaultValues: { type: types[0]?.id ?? "", target: null, sourceFeature: "", targetFeature: "" } });
  const typeId = useWatch({ control: form.control, name: "type" });
  const type = types.find((t) => t.id === typeId) ?? types[0];
  const [searchTargets] = useRelationTargetOptionsLazyQuery();
  const [create] = useCreateRelationMutation({ refetchQueries: ["EntityRelations"] });
  const features = entity.kind.features.filter((f) => f.key !== "general");
  const { submit, submitting } = useDialogSubmit(
    async ({ target, sourceFeature, targetFeature }: Values) => {
      if (!type) throw new Error(`${entity.kind.label} relates by nothing of its own yet; add a relation behaviour to the kind.`);
      if (!target) throw new Error(`Pick what ${entity.name} ${type.label.toLowerCase()}.`);
      return create({
        variables: {
          input: {
            type: type.id,
            source: entity.id,
            target,
            sourceFeature: sourceFeature || null,
            targetFeature: targetFeature.trim() || null,
          },
        },
      });
    },
    { errorTitle: "Couldn't add the relation" },
  );

  return (
    <Form {...form}>
      <DialogForm onSubmit={form.handleSubmit((values) => submit(values))}>
        <DialogHeader>
          <DialogTitle>Relate {entity.name}</DialogTitle>
          <DialogDescription>
            How {entity.name} stands to another whenever you look, by a relation its kind takes up. The other one reads it
            back{type?.inverseLabel ? ` as "${type.inverseLabel}"` : ""}.
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="grid gap-3">
          <TimelessNote entity={entity.id} label={type?.label} />
          {types.length > 1 && (
            <ChoicesField name="type" label="How" options={types.map((t) => ({ label: relationTypeText(t), value: t.id }))} />
          )}
          <GraphQLSearchField
            key={type?.id}
            name="target"
            label={type ? `${entity.name} ${type.label.toLowerCase()}` : "Relates to"}
            searchQuery={searchTargets}
            additionalVariables={{ kinds: type?.targets.map((k) => k.id) ?? [] }}
          />
          {features.length > 0 && (
            <ChoicesField
              name="sourceFeature"
              label={`At which part of ${entity.name}`}
              options={[{ label: "The whole thing", value: "" }, ...features.map((f) => ({ label: f.label ?? f.key, value: f.key }))]}
            />
          )}
          <StringField name="targetFeature" label="At which part of the other (optional)" placeholder="dendrite" />
        </DialogBody>
        <DialogFooter>
          <Button type="submit" disabled={submitting || !type}>
            Relate
          </Button>
        </DialogFooter>
      </DialogForm>
    </Form>
  );
};

/** Relate an entity to another, timelessly, by a relation type its kind relates by, each its own (a making is an event, which the note offers instead). Opened from its Relations panel. */
export const AddRelationForm = ({ entity }: { entity: string }) => {
  const { data, error } = useEntityRelationsQuery({ variables: { id: entity } });
  if (!data)
    return (
      <DialogHeader>
        <DialogTitle>Relate</DialogTitle>
        {error ? <ErrorNote error={error} title="Couldn't load the entity" /> : <DialogDescription>Loading…</DialogDescription>}
      </DialogHeader>
    );
  return <AddRelation entity={data.entity} />;
};
