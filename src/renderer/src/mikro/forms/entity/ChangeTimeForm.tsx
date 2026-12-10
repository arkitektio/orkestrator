import { useDialogSubmit } from "@/core/dialogs/useDialogSubmit";
import { Button } from "@/core/ui/button";
import { DialogBody, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/core/ui/dialog";
import { Form } from "@/core/ui/form";
import { DateTimeField } from "@arkitektio/bsx/ports/forms/DateTimeField";
import { useForm } from "react-hook-form";
import { useRecordMeasurementMutation, useRecordProtocolEventMutation } from "../../api/graphql";

type Values = { start?: Date | string; end?: Date | string };

const iso = (value?: Date | string) => (value ? new Date(value).toISOString() : null);

const TimeFields = ({
  title,
  values,
  submit,
  submitting,
  startRequired,
}: {
  title: string;
  values: Values;
  submit: (values: Values) => void;
  submitting: boolean;
  startRequired: boolean;
}) => {
  const form = useForm<Values>({ defaultValues: values });
  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(submit)}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>A correction with the new time; the rest stays as it was, and the original stays on record.</DialogDescription>
        </DialogHeader>
        <DialogBody className="grid grid-cols-2 gap-3">
          <DateTimeField name="start" label="Start" description={startRequired ? undefined : "Empty: unknown."} />
          <DateTimeField name="end" label="End" description="Empty: a moment in time." />
        </DialogBody>
        <DialogFooter>
          <Button type="submit" disabled={submitting}>
            Change time
          </Button>
        </DialogFooter>
      </form>
    </Form>
  );
};

const valuesOf = (start?: string | null, end?: string | null): Values => ({
  start: start ? new Date(start) : undefined,
  end: end ? new Date(end) : undefined,
});

/** Move a protocol event (an immunostaining, an injection) in time: a correction restating only its time. */
export const ChangeEventTimeForm = ({ event, start, end }: { event: string; start: string; end?: string | null }) => {
  const [record] = useRecordProtocolEventMutation({ refetchQueries: ["GetProtocolEvents", "GetEntity", "GetProtocolEvent"] });
  const { submit, submitting } = useDialogSubmit(
    async (values: Values) => {
      if (!values.start) throw new Error("When did it start?");
      return record({ variables: { input: { supersedes: event, start: iso(values.start), end: iso(values.end) } } });
    },
    { errorTitle: "Couldn't change the time" },
  );
  return <TimeFields title="Change time" values={valuesOf(start, end)} submit={submit} submitting={submitting} startRequired />;
};

/** Move a measurement in time; its data reads the correction. */
export const ChangeMeasurementTimeForm = ({ measurement, start, end }: { measurement: string; start?: string | null; end?: string | null }) => {
  const [record] = useRecordMeasurementMutation({ refetchQueries: ["GetMeasurementEvents", "GetMeasurementEvent", "GetEntity", "GetInstanceMentions"] });
  const { submit, submitting } = useDialogSubmit(
    (values: Values) => record({ variables: { input: { supersedes: measurement, start: iso(values.start), end: iso(values.end) } } }),
    { errorTitle: "Couldn't change the time" },
  );
  return <TimeFields title="Change measurement time" values={valuesOf(start, end)} submit={submit} submitting={submitting} startRequired={false} />;
};
