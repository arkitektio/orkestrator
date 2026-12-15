import { useDialogSubmit } from "@/core/dialogs/useDialogSubmit";
import { MikroSetup } from "@/core/linkers";
import { Button } from "@/core/ui/button";
import { DialogBody, DialogDescription, DialogFooter, DialogForm, DialogHeader, DialogTitle } from "@/core/ui/dialog";
import { ErrorNote } from "@/core/ui/error-note";
import { Input } from "@/core/ui/input";
import { Label } from "@/core/ui/label";
import { Textarea } from "@/core/ui/textarea";
import { Plus, X } from "lucide-react";
import { type ReactNode, useId, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  type DetailSetupFragment,
  useClearSetupHoursMutation,
  useCreateSetupBlockMutation,
  useCreateSetupMutation,
  useGetSetupQuery,
  useGetSetupsQuery,
  useSetSetupHoursMutation,
  useUpdateSetupMutation,
} from "../../api/graphql";
import { fromLocalInput, localTimeZone, type Opening, openingProblem, timeZones, toLocalInput, WEEKDAY_SHORT } from "../../components/schedule/scheduleTime";

/** What a change to a setup's hours, blocks or bookings refreshes. */
export const SCHEDULE_REFRESH = ["GetSetup", "GetSetups", "GetSetupSchedule", "GetPlannedEvents", "GetPlannedEvent"];

const Field = ({ label, hint, children }: { label: string; hint?: ReactNode; children: (id: string) => ReactNode }) => {
  const id = useId();
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children(id)}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
};

/** Loads the setup a dialog is about; says why when it cannot. */
const WithSetup = ({ setup, title, children }: { setup: string; title: string; children: (setup: DetailSetupFragment) => ReactNode }) => {
  const { data, error } = useGetSetupQuery({ variables: { id: setup } });
  if (data) return <>{children(data.setup)}</>;
  return (
    <>
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        {!error && <DialogDescription>Loading the setup…</DialogDescription>}
      </DialogHeader>
      {error && <ErrorNote error={error} title="Couldn't load the setup" />}
    </>
  );
};

/** The categories setups already have, so a new one is spelled the same. */
const useSetupCategories = () => {
  const { data } = useGetSetupsQuery({ variables: { pagination: { limit: 500 } } });
  return useMemo(() => [...new Set((data?.setups ?? []).map((setup) => setup.category).filter((category): category is string => !!category))].sort(), [data]);
};

const SetupFields = ({ initial, onSave, title, description, submitLabel }: {
  initial?: DetailSetupFragment;
  onSave: (values: { name: string; category: string | null; description: string | null }) => Promise<unknown>;
  title: string;
  description: string;
  submitLabel: string;
}) => {
  const [name, setName] = useState(initial?.name ?? "");
  const [category, setCategory] = useState(initial?.category ?? "");
  const [text, setText] = useState(initial?.description ?? "");
  const categories = useSetupCategories();
  const listId = useId();
  const { submit, submitting } = useDialogSubmit(() => onSave({ name: name.trim(), category: category.trim() || null, description: text.trim() || null }), {
    errorTitle: initial ? "Couldn't save the setup" : "Couldn't add the setup",
  });
  return (
    <DialogForm
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
      </DialogHeader>
      <DialogBody className="gap-4">
        <Field label="Name">{(id) => <Input id={id} autoFocus value={name} placeholder="Vibratome, room 2.14" onChange={(event) => setName(event.target.value)} />}</Field>
        <Field label="Category" hint="What kind of machine it is. A protocol can ask for any setup of a category.">
          {(id) => (
            <>
              <Input id={id} list={listId} value={category} placeholder="vibratome" onChange={(event) => setCategory(event.target.value)} />
              <datalist id={listId}>
                {categories.map((known) => (
                  <option key={known} value={known} />
                ))}
              </datalist>
            </>
          )}
        </Field>
        <Field label="Description">{(id) => <Textarea id={id} rows={3} value={text} onChange={(event) => setText(event.target.value)} />}</Field>
      </DialogBody>
      <DialogFooter>
        <Button type="submit" disabled={submitting || !name.trim()}>
          {submitLabel}
        </Button>
      </DialogFooter>
    </DialogForm>
  );
};

/** Add a setup: a physical machine protocols run on, booked on the lab calendar. */
export const CreateSetupForm = () => {
  const navigate = useNavigate();
  const [create] = useCreateSetupMutation({ refetchQueries: ["GetSetups", "SetupOptions"] });
  return (
    <SetupFields
      title="New setup"
      description="A machine protocols run on, such as a vibratome or a confocal. Plans book it; give it hours and blocks on its page."
      submitLabel="Add"
      onSave={async (values) => {
        const made = (await create({ variables: { input: values } })).data?.createSetup;
        if (made) navigate(MikroSetup.linkBuilder(made.id));
      }}
    />
  );
};

/** Rename a setup, or change its category or description. */
export const EditSetupForm = ({ setup }: { setup: string }) => {
  const [update] = useUpdateSetupMutation({ refetchQueries: ["GetSetups", "SetupOptions"] });
  return (
    <WithSetup setup={setup} title="Edit setup">
      {(loaded) => (
        <SetupFields
          initial={loaded}
          title={`Edit ${loaded.name}`}
          description="Its plans and the protocols that ask for it stay as they are."
          submitLabel="Save"
          onSave={(values) => update({ variables: { input: { id: setup, ...values } } })}
        />
      )}
    </WithSetup>
  );
};

const WEEKDAYS_NINE_TO_FIVE: Opening[] = [0, 1, 2, 3, 4].map((weekday) => ({ weekday, opens: "09:00", closes: "17:00" }));

const HoursFields = ({ setup }: { setup: DetailSetupFragment }) => {
  const [timezone, setTimezone] = useState(setup.hours?.timezone ?? localTimeZone());
  const [openings, setOpenings] = useState<Opening[]>(() => setup.hours?.weekly.map(({ weekday, opens, closes }) => ({ weekday, opens, closes })) ?? WEEKDAYS_NINE_TO_FIVE);
  const zones = useMemo(timeZones, []);
  const zoneList = useId();
  const [setHours] = useSetSetupHoursMutation({ refetchQueries: SCHEDULE_REFRESH });
  const [clearHours] = useClearSetupHoursMutation({ refetchQueries: SCHEDULE_REFRESH });
  const problems = openings.map(openingProblem);
  const { submit, submitting } = useDialogSubmit(() => setHours({ variables: { input: { setup: setup.id, timezone, weekly: openings } } }), {
    errorTitle: "Couldn't set its hours",
  });
  const clear = useDialogSubmit(() => clearHours({ variables: { setup: setup.id } }), { errorTitle: "Couldn't clear its hours" });
  const change = (index: number, over: Partial<Opening>) => setOpenings((rows) => rows.map((row, at) => (at === index ? { ...row, ...over } : row)));

  return (
    <DialogForm
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <DialogHeader>
        <DialogTitle>Hours of {setup.name}</DialogTitle>
        <DialogDescription>When it can be booked, each week, on its own clock. A day with no hours is closed. Plans booked outside them are warned, not refused.</DialogDescription>
      </DialogHeader>
      <DialogBody className="gap-4">
        <Field label="Time zone" hint="Its hours are read in this zone, wherever the one booking it is.">
          {(id) => (
            <>
              <Input id={id} list={zoneList} value={timezone} onChange={(event) => setTimezone(event.target.value)} />
              <datalist id={zoneList}>
                {zones.map((zone) => (
                  <option key={zone} value={zone} />
                ))}
              </datalist>
            </>
          )}
        </Field>
        <div className="grid gap-1">
          {WEEKDAY_SHORT.map((label, weekday) => {
            const rows = openings.map((opening, index) => ({ opening, index })).filter(({ opening }) => opening.weekday === weekday);
            return (
              <div key={label} className="grid grid-cols-[3rem_1fr_auto] items-start gap-2 border-b border-border/40 py-1.5 last:border-b-0">
                <span className="pt-1.5 text-sm font-medium">{label}</span>
                <div className="grid gap-1">
                  {rows.length === 0 && <span className="pt-1.5 text-sm text-muted-foreground">Closed</span>}
                  {rows.map(({ opening, index }) => (
                    <div key={index} className="flex items-center gap-1.5">
                      <Input type="time" aria-label={`${label} opens`} className="h-8 w-28" value={opening.opens} onChange={(event) => change(index, { opens: event.target.value })} />
                      <span className="text-muted-foreground">–</span>
                      <Input type="time" aria-label={`${label} closes`} className="h-8 w-28" value={opening.closes} onChange={(event) => change(index, { closes: event.target.value })} />
                      <Button type="button" variant="ghost" size="icon" className="size-7" aria-label="Remove" onClick={() => setOpenings((all) => all.filter((_, at) => at !== index))}>
                        <X className="size-3.5" />
                      </Button>
                      {problems[index] && <span className="text-xs text-destructive">{problems[index]}</span>}
                    </div>
                  ))}
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 text-xs"
                  onClick={() => setOpenings((all) => [...all, rows.length ? { weekday, opens: "18:00", closes: "22:00" } : { weekday, opens: "09:00", closes: "17:00" }])}
                >
                  <Plus className="mr-1 size-3" /> Hours
                </Button>
              </div>
            );
          })}
        </div>
      </DialogBody>
      <DialogFooter>
        {setup.hours && (
          <Button
            type="button"
            variant="ghost"
            className="mr-auto"
            disabled={clear.submitting}
            title="Take its hours away: it can be booked at any time"
            onClick={() => void clear.submit()}
          >
            Bookable any time
          </Button>
        )}
        <Button type="button" variant="outline" onClick={() => setOpenings(WEEKDAYS_NINE_TO_FIVE)}>
          Weekdays 9–17
        </Button>
        <Button type="submit" disabled={submitting || problems.some(Boolean) || !timezone.trim()}>
          Save hours
        </Button>
      </DialogFooter>
    </DialogForm>
  );
};

/** Set when a setup can be booked: weekly hours in its time zone, or none (any time). */
export const SetupHoursForm = ({ setup }: { setup: string }) => (
  <WithSetup setup={setup} title="Hours">
    {(loaded) => <HoursFields setup={loaded} />}
  </WithSetup>
);

const nextHour = () => {
  const at = new Date();
  at.setMinutes(0, 0, 0);
  at.setHours(at.getHours() + 1);
  return at;
};

/** Block a setup for a time: maintenance, a service visit, another facility's booking. */
export const BlockSetupForm = ({ setup, start, end }: { setup: string; start?: string; end?: string }) => {
  const [from, setFrom] = useState(() => toLocalInput(start ?? nextHour()));
  const [until, setUntil] = useState(() => toLocalInput(end ?? new Date((start ? new Date(start) : nextHour()).getTime() + 2 * 3_600_000)));
  const [reason, setReason] = useState("");
  const [create] = useCreateSetupBlockMutation({ refetchQueries: SCHEDULE_REFRESH });
  const startAt = fromLocalInput(from);
  const endAt = fromLocalInput(until);
  const valid = !!startAt && !!endAt && endAt > startAt;
  const { submit, submitting } = useDialogSubmit(
    () => create({ variables: { input: { setup, start: startAt!.toISOString(), end: endAt!.toISOString(), reason: reason.trim() || null } } }),
    { errorTitle: "Couldn't block the setup" },
  );
  return (
    <DialogForm
      onSubmit={(event) => {
        event.preventDefault();
        if (valid) void submit();
      }}
    >
      <DialogHeader>
        <DialogTitle>Block time</DialogTitle>
        <DialogDescription>The setup cannot be booked then. Plans already booked are warned, not moved.</DialogDescription>
      </DialogHeader>
      <DialogBody className="gap-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label="From">{(id) => <Input id={id} type="datetime-local" value={from} onChange={(event) => setFrom(event.target.value)} />}</Field>
          <Field label="Until">{(id) => <Input id={id} type="datetime-local" value={until} onChange={(event) => setUntil(event.target.value)} />}</Field>
        </div>
        {startAt && endAt && endAt <= startAt && <p className="text-xs text-destructive">It ends before it starts.</p>}
        <Field label="Reason">{(id) => <Input id={id} autoFocus value={reason} placeholder="Service visit" onChange={(event) => setReason(event.target.value)} />}</Field>
      </DialogBody>
      <DialogFooter>
        <Button type="submit" disabled={submitting || !valid}>
          Block
        </Button>
      </DialogFooter>
    </DialogForm>
  );
};
