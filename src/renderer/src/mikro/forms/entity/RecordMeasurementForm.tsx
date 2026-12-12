import { useDialogSubmit } from "@/core/dialogs/useDialogSubmit";
import { CreateableSearchField } from "@/core/forms/CreateableSearchField";
import { GraphQLSearchField } from "@/core/forms/GraphQLSearchField";
import { Button } from "@/core/ui/button";
import { DialogBody, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/core/ui/dialog";
import { Form } from "@/core/ui/form";
import { useMikro } from "@/mikro/api/funcs";
import { DateTimeField } from "@arkitektio/bsx/ports/forms/DateTimeField";
import { StringField } from "@arkitektio/bsx/ports/forms/StringField";
import { useEffect } from "react";
import { useForm, useWatch } from "react-hook-form";
import {
  type DetailEventFragment,
  EventCategory,
  KindCategory,
  type MeasuredInput,
  useDatasetAcquisitionQuery,
  useGetEventQuery,
  useGetProtocolQuery,
  useProtocolOptionsLazyQuery,
  useRecordEventMutation,
  useUpdateEventMutation,
} from "../../api/graphql";
import { type MentionTarget, resolveSource } from "../../components/entity/mentionTargets";
import { EntityFeatureField } from "../../components/entity/FeatureField";
import { GENERAL_FEATURE } from "../../components/entity/features";
import { useEntityPicker, useKindPicker } from "../../components/entity/pickers";
import { ParameterFields, parameterValues, type RawValue, rawValues } from "./parameterFields";

type Row = { entity?: string; feature?: string };
type Values = {
  name: string;
  protocol?: string;
  parameters: RawValue[];
  start?: Date | string;
  end?: Date | string;
  note: string;
  kind?: string;
  entity?: string;
  feature?: string;
  rows: Row[];
};

const valuesOf = (old?: DetailEventFragment | null, targets: readonly MentionTarget[] = []): Values => ({
  name: old?.name ?? "",
  protocol: old?.protocol?.id,
  parameters: old?.protocolVersion ? rawValues(old.protocolVersion.parameters, old.parameters) : [],
  // Unknown stays empty; a new record takes its dataset's acquisition window (below).
  start: old?.start ? new Date(old.start) : undefined,
  end: old?.end ? new Date(old.end) : undefined,
  note: old?.note ?? "",
  rows: targets.map(() => ({})),
});

const NONE: MentionTarget[] = [];

const targetLabel = (target: MentionTarget) => `${target.kind} ${target.id}`;

/** One acquisition and its data: each dataset of what, and where. With `measurement`, an edit of when and how. */
export const RecordMeasurementForm = ({ targets = NONE, measurement }: { targets?: MentionTarget[]; measurement?: string }) => {
  const client = useMikro();
  const { data: old } = useGetEventQuery({ variables: { id: measurement ?? "" }, skip: !measurement });
  const first = targets.find((target) => target.kind === "dataset");
  const { data: acquisition } = useDatasetAcquisitionQuery({ variables: { id: first?.id ?? "" }, skip: !first || !!measurement });
  const form = useForm<Values>({ defaultValues: valuesOf(undefined, targets) });
  useEffect(() => {
    if (old?.event) form.reset(valuesOf(old.event, targets));
  }, [old, form, targets]);
  useEffect(() => {
    const at = acquisition?.arrayDataset;
    if (at?.acquisitionStart) {
      form.setValue("start", new Date(at.acquisitionStart));
      if (at.acquisitionEnd) form.setValue("end", new Date(at.acquisitionEnd));
    }
  }, [acquisition, form]);

  const [protocolId, kind, entity, rows] = useWatch({ control: form.control, name: ["protocol", "kind", "entity", "rows"] });
  const { data: chosen } = useGetProtocolQuery({ variables: { id: protocolId ?? "" }, skip: !protocolId });
  // An edit keeps the version the measurement followed; another protocol, its current one.
  const pinned = old?.event.protocol?.id === protocolId ? old?.event.protocolVersion : undefined;
  const specs = (pinned ?? chosen?.protocol.version)?.parameters ?? [];
  const [searchProtocols] = useProtocolOptionsLazyQuery();
  const kinds = useKindPicker(KindCategory.Specimen);
  const entities = useEntityPicker(kind);
  const [record] = useRecordEventMutation({
    refetchQueries: ["GetEvents", "GetEvent", "GetEntity", "GetInstanceMentions"],
  });
  const [update] = useUpdateEventMutation({
    refetchQueries: ["GetEvents", "GetEvent", "GetEntity", "GetInstanceMentions"],
  });

  const { submit, submitting } = useDialogSubmit(
    async (values: Values) => {
      const fields = {
        name: values.name || null,
        // null, not undefined: an edit keeps what it leaves out, so a cleared field says so.
        parameters: protocolId ? parameterValues(specs, values.parameters) : null,
        start: values.start ? new Date(values.start).toISOString() : null,
        end: values.end ? new Date(values.end).toISOString() : null,
        note: values.note || null,
      };
      const editing = old?.event;
      if (editing) {
        return update({ variables: { input: { id: editing.id, revision: editing.revision, protocol: values.protocol || null, ...fields } } });
      }
      const measured: MeasuredInput[] = [];
      for (const [index, target] of targets.entries()) {
        const row = values.rows[index] ?? {};
        const entity = row.entity || values.entity;
        if (!entity) throw new Error(`Of what is ${targetLabel(target)}? Pick an entity for all, or for it`);
        // A dataset with an entity of its own says its own feature; the others, the one for all.
        const feature = (row.entity ? row.feature : values.feature) || GENERAL_FEATURE;
        const source = await resolveSource(client, target);
        measured.push({ source, entity, feature });
      }
      return record({
        variables: {
          input: { ...fields, category: EventCategory.Measurement, protocol: values.protocol || undefined, measured },
        },
      });
    },
    { errorTitle: "Couldn't record the measurement" },
  );

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(submit)}>
        <DialogHeader>
          <DialogTitle>{measurement ? "Edit measurement" : "Record measurement"}</DialogTitle>
          <DialogDescription>
            {measurement
              ? "Saved over the measurement; its history keeps what it was."
              : "One time data was acquired: a Head CT, a confocal session. Say of what each dataset was taken, and which feature of it."}
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="grid gap-4">
          <div className="grid grid-cols-2 gap-3">
            <StringField name="name" label="Name" placeholder="Confocal, Head CT" />
            <GraphQLSearchField name="protocol" label="Protocol" description="The recipe it followed. Optional." searchQuery={searchProtocols} />
          </div>
          {specs.length > 0 && (
            <div className="grid grid-cols-2 gap-3">
              <ParameterFields name="parameters" specs={specs} />
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <DateTimeField name="start" label="Start" description="Empty: its data's acquisition time, else unknown." />
            <DateTimeField name="end" label="End" description="Leave empty for a moment in time." />
          </div>
          <StringField name="note" label="Note" />
          {targets.length > 0 && (
            <fieldset className="grid gap-3">
              <legend className="text-sm font-medium">
                {targets.length === 1 ? "Of what" : `Of what, all ${targets.length} datasets`}
              </legend>
              <div className="grid grid-cols-3 gap-3">
                <CreateableSearchField name="kind" label="Kind" search={kinds.search} create={kinds.create} />
                <CreateableSearchField name="entity" label="Entity" search={entities.search} create={entities.create} />
                <EntityFeatureField entity={entity} target={targets[0]} name="feature" />
              </div>
              {targets.length > 1 && (
                <details>
                  <summary className="cursor-pointer text-sm text-muted-foreground">Different for some datasets</summary>
                  <div className="mt-2 grid gap-2">
                    {targets.map((target, index) => (
                      <div key={`${target.kind}:${target.id}`} className="grid grid-cols-[8rem_1fr_1fr] items-end gap-2">
                        <span className="pb-2 text-xs text-muted-foreground">{targetLabel(target)}</span>
                        <CreateableSearchField name={`rows.${index}.entity`} label="Entity" search={entities.search} create={entities.create} />
                        <EntityFeatureField entity={rows?.[index]?.entity} target={target} name={`rows.${index}.feature`} />
                      </div>
                    ))}
                  </div>
                </details>
              )}
            </fieldset>
          )}
        </DialogBody>
        <DialogFooter>
          <Button type="submit" disabled={submitting}>
            {measurement ? "Save" : "Record"}
          </Button>
        </DialogFooter>
      </form>
    </Form>
  );
};
