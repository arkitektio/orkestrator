import { useDialogSubmit } from "@/core/dialogs/useDialogSubmit";
import { CreateableSearchField } from "@/core/forms/CreateableSearchField";
import { Button } from "@/core/ui/button";
import { DialogBody, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/core/ui/dialog";
import { Form } from "@/core/ui/form";
import { DateTimeField } from "@arkitektio/bsx/ports/forms/DateTimeField";
import { StringField } from "@arkitektio/bsx/ports/forms/StringField";
import { Plus, X } from "lucide-react";
import { useEffect } from "react";
import { useFieldArray, useForm } from "react-hook-form";
import {
  type DetailEventFragment,
  EventCategory,
  KindCategory,
  type ParticipantInput,
  useGetEventQuery,
  useRecordEventMutation,
  useUpdateEventMutation,
} from "../../api/graphql";
import { useEntityPicker, useKindPicker } from "../../components/entity/pickers";

/** One taking part: an existing entity, or (`kind`, `name`) one it brought out. */
type Row = { role: string; entity?: string; kind?: string; name?: string };
type Values = { name: string; start?: Date | string; end?: Date | string; note: string; to: Row[]; out: Row[] };

const valuesOf = (old?: DetailEventFragment | null, entity?: string): Values => ({
  name: old?.name ?? "",
  start: old?.start ? new Date(old.start) : undefined,
  end: old?.end ? new Date(old.end) : undefined,
  note: old?.note ?? "",
  // An edit lists everyone as existing: what it brought out exists now.
  to: old ? old.participants.map((p) => ({ role: p.role, entity: p.entity?.id })) : [{ role: "subject", entity }],
  out: [],
});

const iso = (value?: Date | string) => (value ? new Date(value).toISOString() : null);

/** Something that happened to entities, done by no one: a birth (its pups brought out), a death, a seizure. */
export const RecordOccurrenceForm = ({ entity, event }: { entity?: string; event?: string }) => {
  const { data: old } = useGetEventQuery({ variables: { id: event ?? "" }, skip: !event });
  const form = useForm<Values>({ defaultValues: valuesOf(undefined, entity) });
  useEffect(() => {
    if (old?.event) form.reset(valuesOf(old.event));
  }, [old, form]);
  const to = useFieldArray({ control: form.control, name: "to" });
  const out = useFieldArray({ control: form.control, name: "out" });
  const entities = useEntityPicker();
  const kinds = useKindPicker(KindCategory.Specimen);
  const refetchQueries = ["GetEvents", "GetEvent", "GetEntity"];
  const [record] = useRecordEventMutation({ refetchQueries });
  const [update] = useUpdateEventMutation({ refetchQueries });

  const { submit, submitting } = useDialogSubmit(
    async (values: Values): Promise<unknown> => {
      if (!values.name) throw new Error("Name what happened: Birth, Death, Seizure");
      const participants: ParticipantInput[] = [
        ...values.to.filter((row) => row.entity).map((row) => ({ role: row.role || "subject", entity: row.entity })),
        ...values.out.filter((row) => row.kind).map((row) => ({ role: row.role || "out", kind: row.kind, name: row.name || null })),
      ];
      const fields = { name: values.name, start: iso(values.start), end: iso(values.end), note: values.note || null, participants };
      const editing = old?.event;
      if (editing) return update({ variables: { input: { id: editing.id, revision: editing.revision, ...fields } } });
      return record({ variables: { input: { category: EventCategory.Occurrence, ...fields } } });
    },
    { errorTitle: "Couldn't record what happened" },
  );

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(submit)}>
        <DialogHeader>
          <DialogTitle>{event ? "Edit occurrence" : "Record occurrence"}</DialogTitle>
          <DialogDescription>
            {event
              ? "Saved over the occurrence; its history keeps what it was."
              : "Something that happened, done by no one: a birth, a death, a seizure. Done by someone, it is a protocol's event."}
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="grid gap-4">
          <StringField name="name" label="What happened" placeholder="Birth, Death, Seizure" />
          <div className="grid grid-cols-2 gap-3">
            <DateTimeField name="start" label="When" description="Empty: unknown." />
            <DateTimeField name="end" label="Until" description="Leave empty for a moment in time." />
          </div>
          <StringField name="note" label="Note" />
          <fieldset className="grid gap-2">
            <legend className="text-sm font-medium">To whom</legend>
            {to.fields.map((field, index) => (
              <div key={field.id} className="grid grid-cols-[10rem_1fr_auto] items-end gap-2">
                <StringField name={`to.${index}.role`} label="Role" placeholder="subject, mother" />
                <CreateableSearchField name={`to.${index}.entity`} label="Entity" search={entities.search} create={entities.create} />
                <Button type="button" variant="ghost" size="icon" onClick={() => to.remove(index)} aria-label="Remove">
                  <X className="h-4 w-4" />
                </Button>
              </div>
            ))}
            <Button type="button" variant="outline" size="sm" className="justify-self-start" onClick={() => to.append({ role: "subject" })}>
              <Plus className="mr-1 h-4 w-4" /> Entity
            </Button>
          </fieldset>
          {!event && (
            <fieldset className="grid gap-2">
              <legend className="text-sm font-medium">What it brought out (new entities: a litter)</legend>
              {out.fields.map((field, index) => (
                <div key={field.id} className="grid grid-cols-[10rem_1fr_1fr_auto] items-end gap-2">
                  <StringField name={`out.${index}.role`} label="Role" placeholder="pup" />
                  <CreateableSearchField name={`out.${index}.kind`} label="Kind" search={kinds.search} create={kinds.create} />
                  <StringField name={`out.${index}.name`} label="Name" placeholder="Pup 1" />
                  <Button type="button" variant="ghost" size="icon" onClick={() => out.remove(index)} aria-label="Remove">
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              ))}
              <Button type="button" variant="outline" size="sm" className="justify-self-start" onClick={() => out.append({ role: "out" })}>
                <Plus className="mr-1 h-4 w-4" /> New entity
              </Button>
            </fieldset>
          )}
        </DialogBody>
        <DialogFooter>
          <Button type="submit" disabled={submitting}>
            {event ? "Save" : "Record"}
          </Button>
        </DialogFooter>
      </form>
    </Form>
  );
};
