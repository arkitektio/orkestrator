import { useDialogSubmit } from "@/core/dialogs/useDialogSubmit";
import { ChoicesField } from "@/core/forms/ChoicesField";
import { CreateableSearchField } from "@/core/forms/CreateableSearchField";
import { Button } from "@/core/ui/button";
import { DialogBody, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/core/ui/dialog";
import { Form } from "@/core/ui/form";
import { useMikro } from "@/mikro/api/funcs";
import { SearchField } from "@arkitektio/bsx/ports/forms/SearchField";
import { StringField } from "@arkitektio/bsx/ports/forms/StringField";
import { useEffect } from "react";
import { useForm, useWatch } from "react-hook-form";
import {
  InstanceVerb,
  useCreateInstanceMentionMutation,
  useDatasetAcquisitionQuery,
  useEntityKindFeaturesQuery,
  useRecordMeasurementMutation,
} from "../../api/graphql";
import { GENERAL_FEATURE } from "../../components/entity/features";
import { FeatureField } from "../../components/entity/FeatureField";
import { dayLabel } from "../../components/entity/entityFacts";
import { useMeasurementPicker } from "../../components/entity/measurementPicker";
import { instanceVerbOf, type MentionTarget, resolveSource } from "../../components/entity/mentionTargets";
import { useEntityPicker, useKindPicker, useRegionPicker } from "../../components/entity/pickers";

type From = "none" | "existing" | "new";
type Values = { kind?: string; entity?: string; feature: string; region?: string; from: From; measurement?: string; name?: string };

/** Data acquired of a thing (not a shape, not a scalar) can name where and in which measurement. */
const MEASURABLE = new Set<MentionTarget["kind"]>(["dataset", "table", "sparse"]);

/** Say that this data measures (or, a shape, marks) one thing; pick it, or name a new one. */
export const MentionEntityForm = ({ target }: { target: MentionTarget }) => {
  const client = useMikro();
  const verb = instanceVerbOf(target);
  const measurable = MEASURABLE.has(target.kind);
  const form = useForm<Values>({ defaultValues: { from: "none", feature: GENERAL_FEATURE } });
  const [kind, entity, from] = useWatch({ control: form.control, name: ["kind", "entity", "from"] });
  const { data: picked } = useEntityKindFeaturesQuery({ variables: { id: entity ?? "" }, skip: !entity });
  // Another entity may be of another kind, with other features: start again from the whole thing.
  useEffect(() => form.setValue("feature", GENERAL_FEATURE), [entity, form]);
  const kinds = useKindPicker();
  const entities = useEntityPicker(kind);
  const regions = useRegionPicker();
  const { data: acquisition } = useDatasetAcquisitionQuery({ variables: { id: target.id }, skip: target.kind !== "dataset" });
  const acquiredAt = acquisition?.arrayDataset.acquisitionStart;
  const measurements = useMeasurementPicker(acquiredAt);
  const [mention] = useCreateInstanceMentionMutation({ refetchQueries: ["GetInstanceMentions", "GetEntity"] });
  const [record] = useRecordMeasurementMutation({ refetchQueries: ["GetInstanceMentions", "GetEntity", "GetMeasurementEvents"] });

  const { submit, submitting } = useDialogSubmit(
    async (values: Values) => {
      if (!values.entity) throw new Error("Which thing?");
      const feature = values.feature || GENERAL_FEATURE;
      if (values.from === "new" && feature !== GENERAL_FEATURE) {
        throw new Error("A new measurement is of the whole thing: name a feature with an existing measurement, or none");
      }
      const source = await resolveSource(client, target);
      if (values.from === "new") {
        return record({
          variables: {
            input: {
              name: values.name || undefined,
              start: acquiredAt ?? new Date().toISOString(),
              end: acquisition?.arrayDataset.acquisitionEnd ?? undefined,
              measured: [{ source, entity: values.entity, region: values.region }],
            },
          },
        });
      }
      if (values.from === "existing" && !values.measurement) throw new Error("Which measurement?");
      return mention({
        variables: {
          input: {
            verb,
            entity: values.entity,
            source,
            region: measurable ? values.region : undefined,
            measurement: values.from === "existing" ? values.measurement : undefined,
            feature,
          },
        },
      });
    },
    { errorTitle: "Couldn't record the mention" },
  );

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(submit)}>
        <DialogHeader>
          <DialogTitle>{verb === InstanceVerb.Marks ? "Marks an entity" : "Measures an entity"}</DialogTitle>
          <DialogDescription>
            {verb === InstanceVerb.Marks
              ? "This shape shows where one thing is: a cell, a nucleus, a slice."
              : "This data is about one thing: an animal, a slice, a cell."}
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="grid gap-4">
          <CreateableSearchField
            name="kind"
            label="Kind"
            description="Narrows the search; a new entity is of this kind. Type to make a new kind."
            search={kinds.search}
            create={kinds.create}
          />
          <CreateableSearchField
            name="entity"
            label="Entity"
            description="Type a new name to make it, of the kind above."
            search={entities.search}
            create={entities.create}
          />
          {entity && <FeatureField features={picked?.entity.kind.features} target={target} isLink={verb === InstanceVerb.Marks} />}
          {measurable && (
            <>
              <CreateableSearchField
                name="region"
                label="Region"
                description="Where in it, if one place: Hippocampus, Head. Type to make a new region."
                search={regions.search}
                create={regions.create}
              />
              <ChoicesField
                name="from"
                label="From measurement"
                description="The session that acquired it, if it should be on record. Optional."
                options={[
                  { value: "none", label: "None" },
                  { value: "existing", label: "An existing measurement" },
                  { value: "new", label: acquiredAt ? `New, acquired ${dayLabel(acquiredAt)}` : "New, starting now (no acquisition time on the data)" },
                ]}
              />
              {from === "existing" && (
                <SearchField
                  name="measurement"
                  label="Measurement"
                  description={acquiredAt ? "Those within a day of the acquisition first; search for others." : undefined}
                  search={measurements}
                />
              )}
              {from === "new" && <StringField name="name" label="Name" placeholder="Confocal, Head CT" />}
            </>
          )}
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
