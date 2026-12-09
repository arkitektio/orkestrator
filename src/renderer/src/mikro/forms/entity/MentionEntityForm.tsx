import { useHasRoles } from "@/core/connection/roles";
import { useDialogSubmit } from "@/core/dialogs/useDialogSubmit";
import { CreateableSearchField } from "@/core/forms/CreateableSearchField";
import { Button } from "@/core/ui/button";
import { DialogBody, DialogDescription, DialogFooter, DialogForm, DialogHeader, DialogTitle } from "@/core/ui/dialog";
import { Form } from "@/core/ui/form";
import { useMikro } from "@/mikro/api/funcs";
import { StringField } from "@arkitektio/bsx/ports/forms/StringField";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import {
  InstanceVerb,
  useAddKindFeatureMutation,
  useAnnotationShapeKindQuery,
  useCreateEntityMutation,
  useCreateInstanceMentionMutation,
  useKindFeaturesQuery,
} from "../../api/graphql";
import { CURATOR_ROLES, featureKeyOf, GENERAL_FEATURE, linkableOf, type Place, placeOf } from "../../components/entity/features";
import { FeatureField } from "../../components/entity/FeatureField";
import { FeatureLinkField } from "../../components/entity/FeatureLinkField";
import { X } from "lucide-react";
import { instanceVerbOf, type MentionTarget, resolveSource } from "../../components/entity/mentionTargets";
import { useEntityPicker, useKindPicker } from "../../components/entity/pickers";

type Link = (entity: string, feature: string) => Promise<unknown>;
type Linking = { link?: string; name: string; kind?: string; feature: string };
type Creating = { kind?: string; name: string; description: string; entity?: string };

/** Say which feature of which thing this data is about (or, a shape, is): one search, `soma of Neuron 7`. */
export const MentionEntityForm = ({ target }: { target: MentionTarget }) => {
  const client = useMikro();
  const verb = instanceVerbOf(target);
  const curator = useHasRoles(CURATOR_ROLES);
  const { data: shape } = useAnnotationShapeKindQuery({ variables: { id: target.id }, skip: target.kind !== "annotation" });
  const place = placeOf(target, shape?.annotation.kind);
  const [creating, setCreating] = useState<string | null>(null);
  const [mention] = useCreateInstanceMentionMutation({ refetchQueries: ["GetInstanceMentions", "GetEntity"] });

  const link: Link = async (entity, feature) => {
    const source = await resolveSource(client, target);
    return mention({ variables: { input: { verb, entity, source, feature } } });
  };

  if (creating !== null) {
    return <CreateFeature typed={creating} target={target} place={place} link={link} onBack={() => setCreating(null)} />;
  }
  return <PickFeature target={target} place={place} link={link} onCreate={curator ? setCreating : undefined} />;
};

const PickFeature = ({ target, place, link, onCreate }: { target: MentionTarget; place: Place; link: Link; onCreate?: (typed: string) => void }) => {
  const verb = instanceVerbOf(target);
  const form = useForm<Linking>({ defaultValues: { name: "", feature: GENERAL_FEATURE } });
  // A new thing, made inline: its name, kind and feature instead of a search result.
  const [making, setMaking] = useState(false);
  const kind = useWatch({ control: form.control, name: "kind" });
  const kinds = useKindPicker();
  const { data: picked } = useKindFeaturesQuery({ variables: { id: kind ?? "" }, skip: !making || !kind });
  const [createEntity] = useCreateEntityMutation({ refetchQueries: ["GetEntities"] });
  const newThing = (typed: string) => {
    form.setValue("name", typed);
    form.setValue("feature", GENERAL_FEATURE);
    setMaking(true);
  };
  const { submit, submitting } = useDialogSubmit(
    async (values: Linking) => {
      if (making) {
        if (!values.name.trim()) throw new Error("Name the new thing");
        if (!values.kind) throw new Error(`What kind of thing is ${values.name}?`);
        const { data } = await createEntity({ variables: { input: { name: values.name.trim(), kind: values.kind } } });
        if (!data) throw new Error(`${values.name} wasn't made`);
        return link(data.createEntity.id, values.feature || GENERAL_FEATURE);
      }
      const [entity, feature] = (values.link ?? "").split(/:(.*)/s);
      if (!entity || !feature) throw new Error("Which feature of which thing?");
      return link(entity, feature);
    },
    { errorTitle: "Couldn't link it" },
  );
  return (
    <Form {...form}>
      <DialogHeader>
        <DialogTitle>{verb === InstanceVerb.Marks ? "Marks a feature" : "Measures a feature"}</DialogTitle>
        <DialogDescription>
          {verb === InstanceVerb.Marks ? "This shape is a feature of one thing: the soma of Neuron 7." : "This data is about a feature of one thing: the soma of Neuron 7."}
        </DialogDescription>
      </DialogHeader>
      <DialogForm onSubmit={form.handleSubmit(submit)}>
        <DialogBody className="grid gap-3">
          {making ? (
            <div className="grid gap-3 rounded-md border p-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium">New thing</span>
                <Button type="button" variant="ghost" size="icon" className="h-6 w-6" aria-label="Back to the search" onClick={() => setMaking(false)}>
                  <X className="h-3 w-3" />
                </Button>
              </div>
              <div className="grid grid-cols-2 items-start gap-3">
                <StringField name="name" label="Name" />
                <CreateableSearchField name="kind" label="Kind" placeholder="Pick a kind" search={kinds.search} create={kinds.create} />
              </div>
              {kind && <FeatureField kind={picked?.entityKind} target={target} />}
            </div>
          ) : (
            <FeatureLinkField name="link" place={place} id={target.id} onCreate={onCreate} onNewThing={newThing} />
          )}
        </DialogBody>
        <DialogFooter>
          <Button type="submit" disabled={submitting}>
            {verb === InstanceVerb.Marks ? "Mark" : "Measure"}
          </Button>
        </DialogFooter>
      </DialogForm>
    </Form>
  );
};

/** A curator's new feature, made from here: of a kind, taking this kind of place, and linked to one thing of that kind. */
const CreateFeature = ({ typed, target, place, link, onBack }: { typed: string; target: MentionTarget; place: Place; link: Link; onBack: () => void }) => {
  const form = useForm<Creating>({ defaultValues: { name: typed, description: "" } });
  const kind = useWatch({ control: form.control, name: "kind" });
  const kinds = useKindPicker();
  const entities = useEntityPicker(kind);
  const [addFeature] = useAddKindFeatureMutation({ refetchQueries: ["GetEntityKind", "EntityKindFeatures"] });
  const what = target.kind === "annotation" ? `${place.annotationKind?.toLowerCase() ?? "shape"}s` : "data like this";

  const { submit, submitting } = useDialogSubmit(
    async (values: Creating) => {
      if (!values.kind) throw new Error("A feature of which kind?");
      if (!values.entity) throw new Error("Of which thing is this one?");
      const made = featureKeyOf(values.name);
      if (!made) throw new Error(`Name the feature with letters: ${JSON.stringify(values.name)}`);
      await addFeature({
        variables: {
          input: {
            kind: values.kind,
            feature: { key: made.key, label: made.label, description: values.description || null, linkables: [linkableOf(place)] },
          },
        },
      });
      return link(values.entity, made.key);
    },
    { errorTitle: "Couldn't make the feature" },
  );

  return (
    <Form {...form}>
      <DialogHeader>
        <DialogTitle>New feature</DialogTitle>
        <DialogDescription>A part every thing of a kind has, that {what} can link to. This one is then linked to the thing you pick.</DialogDescription>
      </DialogHeader>
      <DialogForm onSubmit={form.handleSubmit(submit)}>
        <DialogBody className="grid gap-3">
          <div className="grid grid-cols-2 items-start gap-3">
            <StringField name="name" label="Name" description="`ais.start` puts it under `ais`." />
            <CreateableSearchField name="kind" label="Of every" placeholder="Pick a kind" search={kinds.search} create={kinds.create} />
          </div>
          <StringField name="description" label="What it is" description="Its definition, shown to whoever links to it. Optional." />
          {kind && (
            <CreateableSearchField
              name="entity"
              label="This one is of"
              placeholder="Pick a thing"
              description="Type a new name to make it, of the kind above."
              search={entities.search}
              create={entities.create}
            />
          )}
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={onBack}>
            Back
          </Button>
          <Button type="submit" disabled={submitting}>
            Create and link
          </Button>
        </DialogFooter>
      </DialogForm>
    </Form>
  );
};
