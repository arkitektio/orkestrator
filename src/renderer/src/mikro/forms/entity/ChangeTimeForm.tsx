import { useDialogSubmit } from "@/core/dialogs/useDialogSubmit";
import { Button } from "@/core/ui/button";
import { DialogBody, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/core/ui/dialog";
import { Form } from "@/core/ui/form";
import { DateTimeField } from "@arkitektio/bsx/ports/forms/DateTimeField";
import { useForm } from "react-hook-form";
import { useUpdateEventMutation } from "../../api/graphql";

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
          <DialogDescription>The rest stays as it was; its history keeps the old time.</DialogDescription>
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

/** Move an event in time; a measurement's data reads the new time. */
export const ChangeEventTimeForm = ({ event, revision, start, end }: { event: string; revision?: number; start?: string | null; end?: string | null }) => {
  const [update] = useUpdateEventMutation({ refetchQueries: ["GetEvents", "GetEvent", "GetEntity", "GetInstanceMentions"] });
  const { submit, submitting } = useDialogSubmit(
    (values: Values) => update({ variables: { input: { id: event, revision, start: iso(values.start), end: iso(values.end) } } }),
    { errorTitle: "Couldn't change the time" },
  );
  return <TimeFields title="Change time" values={valuesOf(start, end)} submit={submit} submitting={submitting} startRequired={false} />;
};
