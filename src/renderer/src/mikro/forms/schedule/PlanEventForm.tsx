import { useDialog } from "@/core/dialogs/registry";
import { useDialogSubmit } from "@/core/dialogs/useDialogSubmit";
import { CreateableSearchField } from "@/core/forms/CreateableSearchField";
import { GraphQLSearchField } from "@/core/forms/GraphQLSearchField";
import { Button } from "@/core/ui/button";
import { DialogBody, DialogDescription, DialogFooter, DialogForm, DialogHeader, DialogTitle } from "@/core/ui/dialog";
import { ErrorNote } from "@/core/ui/error-note";
import { Form } from "@/core/ui/form";
import { Input } from "@/core/ui/input";
import { Label } from "@/core/ui/label";
import { Textarea } from "@/core/ui/textarea";
import { cn } from "@/core/util/utils";
import { CalendarClock, Microscope, Plus, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useFieldArray, useForm, useWatch } from "react-hook-form";
import {
  type DetailPlanFragment,
  type DetailProtocolFragment,
  type ListPlanFragment,
  type PlannedParticipantInput,
  type ProtocolRoleFragment,
  RoleDirection,
  useCreatePlannedEventMutation,
  useGetPlannedEventQuery,
  useGetProtocolQuery,
  useProtocolOptionsLazyQuery,
  useSetupProtocolOptionsLazyQuery,
  useUpdatePlannedEventMutation,
} from "../../api/graphql";
import { useEntityPicker } from "../../components/entity/pickers";
import { roleIcon } from "../../components/entity/roles";
import { askedOf } from "../../components/protocol/asked";
import { PlanWarnings, planWarningCount } from "../../components/schedule/PlanWarnings";
import { ScheduleStrip } from "../../components/schedule/ScheduleStrip";
import { fromLocalInput, MINUTE_MS, minutesText, toLocalInput } from "../../components/schedule/scheduleTime";
import { SCHEDULE_REFRESH } from "./SetupForms";

type Row = { role: string; entity?: string };
type Values = { setup: string | null; start: string; end: string; note: string; participants: Row[] };
/** Who is known to take part already: the entity the plan was started from. */
type Prefill = { entity: string; role: string };

const REFRESH = [...SCHEDULE_REFRESH, "GetEvents"];

/** The roles a plan names entities in: what it is done to and what goes in. What it makes does not exist yet. */
const plannedRoles = (protocol: DetailProtocolFragment, keep?: string) =>
  askedOf(protocol.version, keep).roles.filter((role) => !role.implicit && role.direction !== RoleDirection.Out);

const rowsOf = (roles: readonly ProtocolRoleFragment[], plan?: DetailPlanFragment | null, prefill: readonly Prefill[] = []): Row[] => {
  if (plan) return plan.participants.filter((participant) => participant.entity).map((participant) => ({ role: participant.role, entity: participant.entity!.id }));
  const rows: Row[] = roles.flatMap((role) => Array.from({ length: Math.max(role.min, 1) }, () => ({ role: role.key })));
  for (const known of prefill) {
    const slot = rows.find((row) => row.role === known.role && !row.entity);
    if (slot) slot.entity = known.entity;
    else rows.push({ role: known.role, entity: known.entity });
  }
  return rows;
};

const ParticipantRow = ({ index, role, onRemove }: { index: number; role: ProtocolRoleFragment; onRemove: () => void }) => {
  const admits = useMemo(
    () => (role.tags.length ? { kinds: role.kinds.map((kind) => kind.id), categories: role.categories, tags: role.tags } : undefined),
    [role],
  );
  const entities = useEntityPicker(role.kinds.length === 1 && !role.categories.length && !role.tags.length ? role.kinds[0]!.id : undefined, undefined, role.kinds.length ? undefined : role.categories, admits);
  const label =
    [...role.kinds.map((kind) => kind.label), ...role.categories.map((category) => `any ${category.toLowerCase()}`), ...role.tags.map((tag) => `any ${tag}`)].join(" or ") || "Entity";
  return (
    <div className="flex items-end gap-2">
      <div className="flex-1">
        <CreateableSearchField name={`participants.${index}.entity`} label={label} search={entities.search} create={entities.create} />
      </div>
      <Button type="button" variant="ghost" size="icon" onClick={onRemove} aria-label="Remove">
        <X className="h-4 w-4" />
      </Button>
    </div>
  );
};

/** After a save that warns: what it clashes with, and whether to keep it or change it. */
const Warned = ({ plans, onChange }: { plans: ListPlanFragment[]; onChange: () => void }) => {
  const { closeDialog } = useDialog();
  return (
    <>
      <DialogHeader>
        <DialogTitle>Planned, with {plans.length > 1 ? "warnings" : planWarningCount(plans[0]!) > 1 ? "warnings" : "a warning"}</DialogTitle>
        <DialogDescription>It is on the calendar. Clashes are only warned of: keep it, or change its time or setup.</DialogDescription>
      </DialogHeader>
      <DialogBody className="gap-4">
        {plans
          .filter((plan) => planWarningCount(plan) > 0)
          .map((plan) => (
            <div key={plan.id} className="grid gap-1">
              {plans.length > 1 && <div className="text-xs font-medium text-muted-foreground">{new Date(plan.start).toLocaleString()}</div>}
              <PlanWarnings plan={plan} />
            </div>
          ))}
      </DialogBody>
      <DialogFooter>
        {plans.length === 1 && (
          <Button type="button" variant="outline" onClick={onChange}>
            Change it
          </Button>
        )}
        <Button type="button" onClick={closeDialog}>
          Keep it
        </Button>
      </DialogFooter>
    </>
  );
};

const PlanFields = ({
  protocol,
  editing,
  setup,
  start,
  end,
  prefill,
  keepRole,
}: {
  protocol: DetailProtocolFragment;
  editing?: DetailPlanFragment | null;
  setup?: string;
  start?: string;
  end?: string;
  prefill?: readonly Prefill[];
  keepRole?: string;
}) => {
  const { closeDialog } = useDialog();
  const roles = useMemo(() => plannedRoles(protocol, keepRole), [protocol, keepRole]);
  const suitable = protocol.suitableSetups;
  const duration = protocol.durationMinutes ?? null;
  const needsSetup = !!protocol.setupNeed || !!editing?.setup;
  const form = useForm<Values>({
    defaultValues: {
      setup: editing?.setup?.id ?? setup ?? (suitable.length === 1 ? suitable[0]!.id : null),
      start: toLocalInput(editing?.start ?? start),
      end: toLocalInput(editing?.end ?? end),
      note: editing?.note ?? "",
      participants: rowsOf(roles, editing, prefill),
    },
  });
  const rows = useFieldArray({ control: form.control, name: "participants" });
  const picked = useWatch({ control: form.control, name: "setup" });
  const startValue = useWatch({ control: form.control, name: "start" });
  const endValue = useWatch({ control: form.control, name: "end" });
  const startAt = fromLocalInput(startValue);
  const endAt = fromLocalInput(endValue) ?? (startAt ? new Date(startAt.getTime() + (duration ?? 60) * MINUTE_MS) : null);

  // A plan, once saved: later saves change it rather than plan another.
  const [planId, setPlanId] = useState<string | null>(editing?.id ?? null);
  const [warned, setWarned] = useState<ListPlanFragment[] | null>(null);
  const [create] = useCreatePlannedEventMutation({ refetchQueries: REFRESH });
  const [update] = useUpdatePlannedEventMutation({ refetchQueries: REFRESH });

  const { submit, submitting } = useDialogSubmit(
    async (values: Values) => {
      const begin = fromLocalInput(values.start);
      if (!begin) throw new Error("Say when it starts");
      const finish = fromLocalInput(values.end);
      if (finish && finish <= begin) throw new Error("It ends before it starts");
      // Who takes part is sent when it changed: a plan's "any 3 mice" (a kind, no entity) is kept as it was.
      const byKind: PlannedParticipantInput[] = (editing?.participants ?? [])
        .filter((participant) => !participant.entity)
        .map((participant) => ({ role: participant.role, kind: participant.kind?.id, count: participant.count }));
      const participants: PlannedParticipantInput[] = [
        ...values.participants.filter((row) => row.entity).map((row) => ({ role: row.role, entity: row.entity, count: 1 })),
        ...byKind,
      ];
      const sendParticipants = !planId || form.getFieldState("participants").isDirty;
      const fields = {
        start: begin.toISOString(),
        // Left empty, it books its protocol's duration.
        end: finish ? finish.toISOString() : null,
        setup: values.setup || null,
        note: values.note.trim() || null,
        ...(sendParticipants ? { participants } : {}),
      };
      const saved = planId
        ? [(await update({ variables: { input: { id: planId, ...fields } } })).data?.updatePlannedEvent]
        : (await create({ variables: { input: { protocol: protocol.id, ...fields } } })).data?.createPlannedEvent;
      const plans = (saved ?? []).filter((plan): plan is DetailPlanFragment => !!plan);
      if (plans.length === 1) setPlanId(plans[0]!.id);
      if (plans.some((plan) => planWarningCount(plan) > 0)) setWarned(plans);
      else closeDialog();
    },
    { errorTitle: planId ? "Couldn't change the plan" : "Couldn't plan it", close: false },
  );

  // A setup picked that no longer fits (the protocol changed) is dropped.
  useEffect(() => {
    if (picked && suitable.length && !suitable.some((candidate) => candidate.id === picked) && picked !== editing?.setup?.id) form.setValue("setup", null);
  }, [picked, suitable, editing, form]);

  if (warned) return <Warned plans={warned} onChange={() => setWarned(null)} />;

  const pickSlot = (at: Date) => {
    form.setValue("start", toLocalInput(at), { shouldDirty: true });
    // The end follows from its duration; with none, it is left to say.
    form.setValue("end", duration ? toLocalInput(new Date(at.getTime() + duration * MINUTE_MS)) : "", { shouldDirty: true });
  };
  const setupChoices = editing?.setup && !suitable.some((candidate) => candidate.id === editing.setup!.id) ? [...suitable, editing.setup] : suitable;

  return (
    <Form {...form}>
      <DialogForm onSubmit={form.handleSubmit(submit)}>
        <DialogHeader>
          <DialogTitle>{planId ? `Change ${editing?.name ?? protocol.name}` : `Plan ${protocol.name}`}</DialogTitle>
          <DialogDescription>
            {duration ? `It takes ${minutesText(duration)}. ` : ""}
            {needsSetup ? "Pick its setup, then a free slot in its week." : "When, and to whom."}
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="gap-5">
          {roles.map((role) => {
            const indices = rows.fields.map((field, index) => ({ field, index })).filter(({ field }) => field.role === role.key);
            const full = role.max != null && indices.length >= role.max;
            const RoleIcon = roleIcon(role);
            return (
              <fieldset key={role.key} className="grid gap-2">
                <legend className="mb-2 flex items-center gap-2 text-sm font-medium">
                  <RoleIcon className="size-4 text-muted-foreground" />
                  <span className="first-letter:uppercase">{role.key}</span>
                </legend>
                {indices.map(({ field, index }) => (
                  <ParticipantRow key={field.id} index={index} role={role} onRemove={() => rows.remove(index)} />
                ))}
                {!full && (
                  <Button type="button" variant="outline" size="sm" className="justify-self-start" onClick={() => rows.append({ role: role.key })}>
                    <Plus className="mr-1 h-3 w-3" /> {role.key}
                  </Button>
                )}
              </fieldset>
            );
          })}
          {needsSetup && (
            <fieldset className="grid gap-2">
              <legend className="mb-2 flex items-center gap-2 text-sm font-medium">
                <Microscope className="size-4 text-muted-foreground" /> Setup
              </legend>
              {setupChoices.length === 0 ? (
                <p className="text-sm text-muted-foreground">No setup fits what it runs on. Add one, or change the protocol’s setup need.</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {setupChoices.map((candidate) => (
                    <Button
                      key={candidate.id}
                      type="button"
                      size="sm"
                      variant="outline"
                      aria-pressed={picked === candidate.id}
                      className={cn("h-7 rounded-full text-xs", picked === candidate.id && "border-primary bg-primary/10 text-primary")}
                      onClick={() => form.setValue("setup", picked === candidate.id ? null : candidate.id, { shouldDirty: true })}
                    >
                      {candidate.name}
                      {candidate.category && <span className="ml-1 text-muted-foreground">{candidate.category}</span>}
                    </Button>
                  ))}
                </div>
              )}
              {picked && (
                <ScheduleStrip
                  key={picked}
                  setup={picked}
                  minimumMinutes={duration}
                  around={startAt}
                  selected={startAt && endAt ? { start: startAt, end: endAt } : null}
                  onPick={pickSlot}
                />
              )}
            </fieldset>
          )}
          <fieldset className="grid gap-2">
            <legend className="mb-2 flex items-center gap-2 text-sm font-medium">
              <CalendarClock className="size-4 text-muted-foreground" /> When
            </legend>
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-1.5">
                <Label htmlFor="plan-start">Start</Label>
                <Input id="plan-start" type="datetime-local" {...form.register("start")} />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="plan-end">End</Label>
                <Input id="plan-end" type="datetime-local" {...form.register("end")} />
                <p className="text-xs text-muted-foreground">Empty: {duration ? minutesText(duration) : "an hour"} after the start.</p>
              </div>
            </div>
          </fieldset>
          <div className="grid gap-1.5">
            <Label htmlFor="plan-note">Note</Label>
            <Textarea id="plan-note" rows={2} {...form.register("note")} />
          </div>
        </DialogBody>
        <DialogFooter>
          <Button type="submit" disabled={submitting || !startAt}>
            {planId ? "Save" : "Plan"}
          </Button>
        </DialogFooter>
      </DialogForm>
    </Form>
  );
};

/**
 * No protocol yet (planned from the calendar or a setup): pick what will be
 * done first. Planned on a `setup`, only the protocols that run on it are offered.
 */
const ProtocolChooser = ({ onPick, setup }: { onPick: (protocol: string) => void; setup?: string }) => {
  const form = useForm<{ protocol?: string }>();
  const [searchAny] = useProtocolOptionsLazyQuery();
  const [searchOnSetup] = useSetupProtocolOptionsLazyQuery();
  const value = useWatch({ control: form.control, name: "protocol" });
  useEffect(() => {
    if (value) onPick(value);
  }, [value, onPick]);
  return (
    <Form {...form}>
      <DialogHeader>
        <DialogTitle>Plan</DialogTitle>
        <DialogDescription>
          {setup
            ? "What will be done on this setup? Only the protocols that run on it are offered."
            : "What will be done? Its protocol says how long it takes and which setups it runs on."}
        </DialogDescription>
      </DialogHeader>
      <DialogBody>
        {setup ? (
          <GraphQLSearchField
            name="protocol"
            label="Protocol"
            searchQuery={searchOnSetup}
            additionalVariables={{ runsOn: setup }}
            noOptionFoundPlaceholder="No protocol runs on this setup"
          />
        ) : (
          <GraphQLSearchField name="protocol" label="Protocol" searchQuery={searchAny} />
        )}
      </DialogBody>
    </Form>
  );
};

/**
 * Plan an event on the lab calendar, or change a plan (`plan`). `protocol`
 * prefills what will be done (asked for first when left out); `setup` and
 * `start` (and `end`, else its duration) the slot; `entity` takes part in `role`. A save that clashes stays
 * open to say with what.
 */
export const PlanEventForm = ({
  protocol,
  plan,
  setup,
  start,
  end,
  entity,
  role,
}: {
  protocol?: string;
  plan?: string;
  setup?: string;
  start?: string;
  end?: string;
  entity?: string;
  role?: string;
}) => {
  const [picked, setPicked] = useState<string | null>(protocol ?? null);
  const planQuery = useGetPlannedEventQuery({ variables: { id: plan ?? "" }, skip: !plan });
  const editing = planQuery.data?.plannedEvent;
  const protocolId = picked ?? editing?.protocol?.id ?? null;
  const protocolQuery = useGetProtocolQuery({ variables: { id: protocolId ?? "" }, skip: !protocolId });
  const error = planQuery.error ?? protocolQuery.error;
  const title = plan ? "Change plan" : "Plan";

  if (error) {
    return (
      <>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <ErrorNote error={error} title={plan ? "Couldn't load the plan" : "Couldn't load the protocol"} />
      </>
    );
  }
  if (plan && !editing) {
    return (
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>Loading the plan…</DialogDescription>
      </DialogHeader>
    );
  }
  if (!protocolId) {
    if (editing) {
      return (
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>Its protocol is hidden from you, so it cannot be changed here.</DialogDescription>
        </DialogHeader>
      );
    }
    return <ProtocolChooser onPick={setPicked} setup={setup} />;
  }
  if (!protocolQuery.data) {
    return (
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>Loading the protocol…</DialogDescription>
      </DialogHeader>
    );
  }
  return (
    <PlanFields
      key={protocolId}
      protocol={protocolQuery.data.protocol}
      editing={editing}
      setup={setup}
      start={start}
      end={end}
      prefill={entity && role ? [{ entity, role }] : []}
      keepRole={role}
    />
  );
};
