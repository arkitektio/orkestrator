import { useDialog } from "@/core/dialogs/registry";
import { CreateableSearchField } from "@/core/forms/CreateableSearchField";
import { useStructureOptions } from "@/core/modules/hooks/useStructureOptions";
import { needsServices } from "@/core/modules/host/dialogNeeds";
import { Button } from "@/core/ui/button";
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/core/ui/dialog";
import { Form } from "@/core/ui/form";
import { Input } from "@/core/ui/input";
import { Label } from "@/core/ui/label";
import { Textarea } from "@/core/ui/textarea";
import { AgentKind, usePlannableAgentsQuery } from "@/rekuest/api/graphql";
import { SearchField } from "@arkitektio/bsx/ports/forms/SearchField";
import { cn } from "@/core/util/utils";
import { FlaskConical, Microscope, Plus, User, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useFieldArray, useForm, useWatch } from "react-hook-form";
import { AssignErrorNote } from "@/rekuest/components/AssignErrorNote";
import { PeoplePicker } from "@/rekuest/components/calendar/PeoplePicker";
import { MINUTE_MS, fromLocalInput, toLocalInput } from "@/rekuest/components/calendar/scheduleTime";
import { RemindPicker } from "@/rekuest/components/calendar/RemindPicker";
import { useAssign } from "@/rekuest/hooks/useAssign";
import { type DetailProtocolFragment, type ProtocolRoleFragment, RoleDirection, useGetProtocolQuery } from "../../api/graphql";
import { useEntityPicker } from "../entity/pickers";
import { roleIcon } from "../entity/roles";
import { askedOf } from "./asked";

type PlanProtocolForm = {
  protocol: string | null;
  setup: string | null;
  participants: { role: string; entity: string | null }[];
  note: string;
};

const ref = (identifier: string, object: string) => ({ __identifier: identifier, object });

/** The roles a plan names entities in: what it is done to and what goes in. What it makes does not exist yet. */
const plannedRoles = (protocol: DetailProtocolFragment) =>
  askedOf(protocol.version).roles.filter((role) => !role.implicit && role.direction !== RoleDirection.Out);

const minutesText = (minutes: number) =>
  minutes >= 60 && minutes % 60 === 0 ? `${minutes / 60} h` : minutes > 60 ? `${Math.floor(minutes / 60)} h ${minutes % 60} min` : `${minutes} min`;

/** One participant of a role: only entities the role admits are offered, and one can be made here. */
const ParticipantRow = ({ index, role, onRemove }: { index: number; role: ProtocolRoleFragment; onRemove: () => void }) => {
  const admits = useMemo(
    () => (role.tags.length ? { kinds: role.kinds.map((kind) => kind.id), categories: role.categories, tags: role.tags } : undefined),
    [role],
  );
  const entities = useEntityPicker(role.kinds.length === 1 && !role.categories.length && !role.tags.length ? role.kinds[0]!.id : undefined, undefined, role.kinds.length ? undefined : role.categories, admits);
  const label = [...role.kinds.map((kind) => kind.label), ...role.categories.map((category) => `any ${category.toLowerCase()}`), ...role.tags.map((tag) => `any ${tag}`)].join(" or ") || "Entity";
  return (
    <div className="flex items-start gap-2">
      <div className="min-w-0 flex-1">
        <CreateableSearchField name={`participants.${index}.entity`} placeholder={label} search={entities.search} create={entities.create} />
      </div>
      <Button type="button" variant="ghost" size="icon" className="size-9" aria-label="Remove" onClick={onRemove}>
        <X className="size-4" />
      </Button>
    </div>
  );
};

/** One part of the form: an icon, a title, and what goes in it. */
const Part = ({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) => (
  <section className="space-y-2">
    <h3 className="flex items-center gap-2 text-sm font-medium">
      <span className="text-muted-foreground">{icon}</span>
      {title}
    </h3>
    {children}
  </section>
);

/**
 * Plan a protocol on the calendar: which protocol, who does it, when, where (a setup,
 * booked for the time), and who or what takes part. It becomes a `perform` task in that
 * person's inbox at its time; they record the event when done. mikro's own dialog (the
 * protocols, setups and entities are its); rekuest plans it, so it needs rekuest too.
 */
const PlanProtocol = (props: { start?: string; end?: string; protocol?: string; person?: string }) => {
  const { closeDialog } = useDialog();
  const { assign } = useAssign();
  const { data } = usePlannableAgentsQuery();
  const searchProtocols = useStructureOptions("@mikro/protocol");
  const searchSetups = useStructureOptions("@mikro/setup");

  const [start, setStart] = useState(() =>
    toLocalInput(props.start ? new Date(props.start) : new Date(Math.ceil(Date.now() / (15 * MINUTE_MS)) * 15 * MINUTE_MS)),
  );
  // Null: as long as the protocol takes. A dragged stretch or a typed number wins.
  const [minutesChosen, setMinutes] = useState<number | null>(() =>
    props.start && props.end ? Math.max(15, Math.round((Date.parse(props.end) - Date.parse(props.start)) / MINUTE_MS)) : null,
  );
  const [remind, setRemind] = useState<number | null>(null);
  const [person, setPerson] = useState<string | undefined>(props.person);
  const [failure, setFailure] = useState<unknown>(null);
  const [sending, setSending] = useState(false);

  // Whoever can perform: a person with the `perform` built-in.
  const people = (data?.people ?? []).flatMap((agent) => {
    const perform = agent.implementations.find((implementation) => implementation.interface === "perform");
    return agent.kind === AgentKind.Human && !agent.blocked && perform
      ? [{ agent, perform: perform.id, accepts: new Set(perform.action.args.map((arg) => arg.key)) }]
      : [];
  });
  // The only person there is needs no picking.
  const picked = person ?? (people.length === 1 ? people[0].agent.id : undefined);
  const chosen = people.find((candidate) => candidate.agent.id === picked);

  const form = useForm<PlanProtocolForm>({
    defaultValues: { protocol: props.protocol ?? null, setup: null, participants: [], note: "" },
  });
  const participants = useFieldArray({ control: form.control, name: "participants" });
  const protocol = useWatch({ control: form.control, name: "protocol" });
  const setupValue = useWatch({ control: form.control, name: "setup" });

  // What the protocol needs: its setup, its roles, how long it takes.
  const detailQuery = useGetProtocolQuery({ variables: { id: protocol ?? "" }, skip: !protocol });
  const detail = detailQuery.data?.protocol.id === protocol ? detailQuery.data?.protocol : undefined;
  const roles = useMemo(() => (detail ? plannedRoles(detail) : []), [detail]);
  const suitable = detail?.suitableSetups ?? [];
  const needsSetup = !!detail?.setupNeed;
  // A setup it cannot run on is no pick; the only one it can is picked for you.
  const setup = !needsSetup ? setupValue : suitable.some((candidate) => candidate.id === setupValue) ? setupValue : suitable.length === 1 ? suitable[0]!.id : null;
  const duration = detail?.durationMinutes ? Math.round(detail.durationMinutes) : null;
  const minutes = minutesChosen ?? duration ?? 60;

  // A row per participant each role asks for, laid out again when the protocol changes.
  const laidOutFor = useRef<string | null>(null);
  useEffect(() => {
    if (!detail || laidOutFor.current === detail.id) return;
    laidOutFor.current = detail.id;
    participants.replace(roles.flatMap((role) => Array.from({ length: Math.max(role.min, 1) }, () => ({ role: role.key, entity: null }))));
  }, [detail, roles, participants]);

  const at = fromLocalInput(start);
  const missing = [!protocol && "a protocol", !chosen && "who does it", !at && "when", needsSetup && !setup && "a setup"].filter(Boolean);

  const submit = async (values: PlanProtocolForm) => {
    if (!chosen || !values.protocol || !at || missing.length) return;
    setSending(true);
    setFailure(null);
    try {
      const taking = values.participants.filter((p) => p.entity);
      await assign({
        implementation: chosen.perform,
        // Only what their `perform` takes: an older one has no `setup` (it is still booked).
        args: Object.fromEntries(
          Object.entries({
            protocol: ref("@mikro/protocol", values.protocol),
            setup: setup ? ref("@mikro/setup", setup) : null,
            participants: taking.length ? taking.map((p) => ({ role: p.role, entity: ref("@mikro/entity", p.entity!) })) : null,
            note: values.note.trim() || null,
          }).filter(([key]) => chosen.accepts.has(key)),
        ),
        notBefore: at.toISOString(),
        durationSeconds: minutes * 60,
        remindBeforeSeconds: remind ?? undefined,
        // The setup is booked for the time: it shows taken on the calendar.
        resources: setup ? [{ identifier: "@mikro/setup", object: setup }] : undefined,
        capture: false,
      });
      closeDialog();
    } catch (e) {
      setFailure(e);
    } finally {
      setSending(false);
    }
  };

  if (!searchProtocols || !searchSetups) {
    return (
      <DialogHeader>
        <DialogTitle>Plan a protocol</DialogTitle>
        <DialogDescription>mikro does not offer its protocols yet: update Orkestrator.</DialogDescription>
      </DialogHeader>
    );
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(submit)} className="space-y-5">
        <DialogHeader>
          <DialogTitle>Plan a protocol</DialogTitle>
          <DialogDescription>It lands in their inbox at its time; they record the event when it is done.</DialogDescription>
        </DialogHeader>

        <Part icon={<FlaskConical className="size-4" />} title="Protocol">
          <SearchField name="protocol" search={searchProtocols} placeholder="Which protocol?" commandPlaceholder="Search protocols…" />
        </Part>

        <Part icon={<User className="size-4" />} title="Who does it">
          <PeoplePicker people={people.map(({ agent }) => agent)} value={picked} onChange={setPerson} />
          {data && people.length === 0 && <p className="text-sm text-muted-foreground">Nobody yet: people appear once they have opened their inbox.</p>}
        </Part>

        <div className="grid grid-cols-[1fr_8rem] gap-3">
          <div className="space-y-1">
            <Label htmlFor="protocol-start">When</Label>
            <Input id="protocol-start" type="datetime-local" value={start} onChange={(event) => setStart(event.target.value)} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="protocol-minutes">Minutes</Label>
            <Input id="protocol-minutes" type="number" min={1} value={minutes} onChange={(event) => setMinutes(Math.max(1, Number(event.target.value) || 1))} />
          </div>
        </div>
        {duration && minutes !== duration && (
          <button type="button" className="-mt-3 text-xs text-muted-foreground underline-offset-2 hover:underline" onClick={() => setMinutes(duration)}>
            It takes {minutesText(duration)}: use that
          </button>
        )}
        <RemindPicker id="protocol-remind" value={remind} onChange={setRemind} />

        {needsSetup ? (
          <Part icon={<Microscope className="size-4" />} title="Where">
            {detail!.setupNeed!.categories.length > 0 && (
              <p className="-mt-1 text-xs text-muted-foreground">Runs on {detail!.setupNeed!.categories.map((category) => category.toLowerCase()).join(" or ")}; booked for the time.</p>
            )}
            {suitable.length === 0 ? (
              <p className="text-sm text-muted-foreground">No setup fits what it runs on. Add one, or change the protocol’s setup need.</p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {suitable.map((candidate) => (
                  <Button
                    key={candidate.id}
                    type="button"
                    size="sm"
                    variant="outline"
                    aria-pressed={setup === candidate.id}
                    className={cn("h-7 rounded-full text-xs", setup === candidate.id && "border-primary bg-primary/10 text-primary")}
                    onClick={() => form.setValue("setup", candidate.id, { shouldDirty: true })}
                  >
                    {candidate.name}
                    {candidate.category && <span className="ml-1 text-muted-foreground">{candidate.category.toLowerCase()}</span>}
                  </Button>
                ))}
              </div>
            )}
          </Part>
        ) : (
          <Part icon={<Microscope className="size-4" />} title="Where (optional)">
            <SearchField name="setup" search={searchSetups} placeholder="A setup, booked for the time" commandPlaceholder="Search setups…" />
          </Part>
        )}

        {roles.map((role) => {
          const indices = participants.fields.map((field, index) => ({ field, index })).filter(({ field }) => field.role === role.key);
          const full = role.max != null && indices.length >= role.max;
          const RoleIcon = roleIcon(role);
          return (
            <Part key={role.key} icon={<RoleIcon className="size-4" />} title={role.key.charAt(0).toUpperCase() + role.key.slice(1)}>
              {indices.map(({ field, index }) => (
                <ParticipantRow key={field.id} index={index} role={role} onRemove={() => participants.remove(index)} />
              ))}
              {!full && (
                <Button type="button" variant="outline" size="sm" className="h-7 text-xs" onClick={() => participants.append({ role: role.key, entity: null })}>
                  <Plus className="mr-1 size-3" /> {role.key}
                </Button>
              )}
            </Part>
          );
        })}

        <Textarea placeholder="Anything they should know? (optional)" {...form.register("note")} />

        <AssignErrorNote error={failure} />
        <DialogFooter className="items-center gap-3">
          {missing.length > 0 && <p className="text-xs text-muted-foreground">Still needs {missing.join(", ")}</p>}
          <Button type="submit" disabled={missing.length > 0 || sending}>
            {sending ? "Planning…" : "Plan"}
          </Button>
        </DialogFooter>
      </form>
    </Form>
  );
};

/** Behind rekuest's guard as well as mikro's: rekuest finds the people and plans the task. */
export const PlanProtocolDialog = needsServices(["rekuest"], PlanProtocol);
