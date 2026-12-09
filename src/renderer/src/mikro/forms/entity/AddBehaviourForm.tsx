import { useDialogSubmit } from "@/core/dialogs/useDialogSubmit";
import { Button } from "@/core/ui/button";
import { ErrorNote } from "@/core/ui/error-note";
import { DialogBody, DialogDescription, DialogFooter, DialogForm, DialogHeader, DialogTitle } from "@/core/ui/dialog";
import { Form } from "@/core/ui/form";
import { StringField } from "@arkitektio/bsx/ports/forms/StringField";
import { CalendarClock, Copy, Link2, Shuffle, Sparkles } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { type BehaviourInput, BehaviourType, type DetailEntityKindFragment, KindSource, useGetEntityKindQuery, useUpdateEntityKindMutation } from "../../api/graphql";
import { COLUMN_TYPE, withBehaviour } from "../../components/entity/behaviours";
import { keyLabel } from "../../components/entity/parameterKeys";
import { IconChoices, REAGENT_ICON } from "../../components/entity/reagentIcons";
import { BEARS_HINT, BINDS_HINT, KindRefField, PeakFields } from "../../components/entity/ReagentFields";

type Scope = "kind" | "each";

const TYPES = [
  { value: BehaviourType.Binds, label: "Binds", hint: "By affinity", icon: Link2 },
  { value: BehaviourType.Bears, label: "Carries", hint: "Covalently", icon: REAGENT_ICON.secondary },
  { value: BehaviourType.Fluoresces, label: "Fluoresces", hint: "Its peaks", icon: Sparkles },
  { value: BehaviourType.Expires, label: "Expires", hint: "On a day", icon: CalendarClock },
];

/** The column a behaviour different for each one declares, unless an existing one is picked (mikro's DEFAULT_COLUMNS). */
const DEFAULT_COLUMN: Record<BehaviourType, string> = {
  [BehaviourType.Fluoresces]: "peaks",
  [BehaviourType.Binds]: "binds",
  [BehaviourType.Bears]: "bears",
  [BehaviourType.Expires]: "expires_on",
};

/** What each one holds of its own, in a sentence. */
const EACH: Record<BehaviourType, (one: string) => string> = {
  [BehaviourType.Fluoresces]: (one) => `Each ${one} has its own peaks: a fluorescent protein's variant, a dye's batch.`,
  [BehaviourType.Binds]: (one) => `Each ${one} names the kinds it binds of its own.`,
  [BehaviourType.Bears]: (one) =>
    `Each ${one} names what it carries of its own, a reporter like YFP: channels of anything taken from it show that. For what no recorded event explains (an injection says it itself).`,
  [BehaviourType.Expires]: (one) => `Each ${one} (a lot, a prep) has its own expiry date; the ones expiring soon are listed across every kind.`,
};

type Values = { target: string | null; excitationPeak: string; emissionPeak: string; expiresOn: string };

const AddBehaviour = ({ kind }: { kind: DetailEntityKindFragment }) => {
  const [scope, setScope] = useState<Scope>("kind");
  const [type, setType] = useState<BehaviourType>(BehaviourType.Binds);
  // "" is a new column, named for the behaviour.
  const [column, setColumn] = useState("");
  const form = useForm<Values>({ defaultValues: { target: null, excitationPeak: "", emissionPeak: "", expiresOn: "" } });
  const [update] = useUpdateEntityKindMutation({ refetchQueries: ["GetEntityKind", "GetEntityKinds", "GetKindEntities", "ChannelLabelling"] });

  const columns = kind.attributes.filter((spec) => spec.type === COLUMN_TYPE[type]);
  const picked = columns.some((spec) => spec.key === column) ? column : "";
  // Without a pick the server takes the default name: marks it if the kind has it, restores it if archived, refuses another type.
  const fallback = DEFAULT_COLUMN[type];
  const active = kind.attributes.find((spec) => spec.key === fallback);
  const archived = kind.archivedAttributes.find((spec) => spec.key === fallback);
  const clash = !picked && ((active && active.type !== COLUMN_TYPE[type]) || (!active && archived && archived.type !== COLUMN_TYPE[type]));

  const { submit, submitting } = useDialogSubmit(
    async ({ target, excitationPeak, emissionPeak, expiresOn }: Values) => {
      let added: BehaviourInput;
      if (scope === "each") {
        if (clash) throw new Error(`${kind.label} has a column ${keyLabel(fallback)} of another type: pick one under Advanced.`);
        added = { each: { type, attribute: picked || undefined } };
      } else if (type === BehaviourType.Expires) {
        if (!expiresOn.trim()) throw new Error(`Say the day every ${kind.label} expires, or make it different for each.`);
        added = { expires: expiresOn.trim() };
      } else if (type === BehaviourType.Fluoresces) {
        if (!emissionPeak.trim()) throw new Error("Say where it fluoresces: its emission peak, like 519 nm.");
        added = { fluoresces: { emission: emissionPeak.trim(), excitation: excitationPeak.trim() || undefined } };
      } else {
        if (!target) throw new Error(`Pick what ${kind.label} ${type === BehaviourType.Binds ? "binds" : "carries"}.`);
        added = type === BehaviourType.Binds ? { binds: target } : { bears: target };
      }
      return update({ variables: { input: { id: kind.id, behaviours: withBehaviour(kind, added) } } });
    },
    { errorTitle: "Couldn't add the behaviour" },
  );

  return (
    <Form {...form}>
      <DialogForm onSubmit={form.handleSubmit((values) => submit(values))}>
        <DialogHeader>
          <DialogTitle>Add a behaviour to {kind.label}</DialogTitle>
          <DialogDescription>What it does: channel labelling reads it to say what a channel shows.</DialogDescription>
        </DialogHeader>
        <DialogBody className="gap-4">
          <IconChoices
            label="For which"
            options={[
              { value: "kind" as const, label: `The same for every ${kind.label}`, hint: "Said once, on the kind", icon: Copy },
              { value: "each" as const, label: `Different for each ${kind.label}`, hint: "A column each one fills in", icon: Shuffle },
            ]}
            value={scope}
            onChange={setScope}
          />
          <IconChoices label="What it does" options={TYPES} value={type} onChange={setType} />
          {scope === "kind" && type === BehaviourType.Binds && (
            <KindRefField key="binds" name="target" label="Binds" placeholder="MAP2, Chicken IgG, DNA…" description={BINDS_HINT} database={KindSource.Uniprot} />
          )}
          {scope === "kind" && type === BehaviourType.Bears && (
            <KindRefField key="bears" name="target" label="Carries" placeholder="AF488, Rabbit IgG, biotin…" description={BEARS_HINT} database={KindSource.Fpbase} />
          )}
          {scope === "kind" && type === BehaviourType.Fluoresces && <PeakFields description="Set, a channel can detect it." />}
          {scope === "kind" && type === BehaviourType.Expires && (
            <StringField name="expiresOn" label="Expires on" placeholder="2027-01-15" description={`The day every ${kind.label} expires. Within thirty days it shows on the home page.`} />
          )}
          {scope === "each" && (
            <div className="grid gap-2 text-sm">
              <p className="text-muted-foreground">{EACH[type](kind.label)}</p>
              {clash ? (
                <p className="text-destructive">
                  {kind.label} already has a column <span className="font-medium">{keyLabel(fallback)}</span> of another type: pick one under Advanced.
                </p>
              ) : (
                <p>
                  It goes in {picked || active ? "the column " : archived ? "the archived column " : "a new column, "}
                  <span className="font-medium">{keyLabel(picked || fallback)}</span>
                  {!picked && !active && archived ? ", restored with its values." : "."}
                </p>
              )}
              <details className="group" open={picked !== ""}>
                <summary className="cursor-pointer text-xs text-muted-foreground">Advanced: use a column {kind.label} has</summary>
                {columns.length === 0 ? (
                  <p className="mt-2 text-xs text-muted-foreground">
                    {kind.label} has no {COLUMN_TYPE[type].toLowerCase()} column yet.
                  </p>
                ) : (
                  <div role="radiogroup" aria-label="Column" className="mt-2 flex flex-wrap gap-1.5">
                    {[...(active ? [] : [{ key: "", label: `New: ${keyLabel(fallback)}` }]), ...columns.map((spec) => ({ key: spec.key, label: keyLabel(spec.key) }))].map(
                      (option) => (
                        <Button
                          key={option.key}
                          type="button"
                          role="radio"
                          aria-checked={(picked || (active ? fallback : "")) === option.key}
                          size="sm"
                          variant={(picked || (active ? fallback : "")) === option.key ? "default" : "outline"}
                          className="h-7 text-xs"
                          onClick={() => setColumn(option.key)}
                        >
                          {option.label}
                        </Button>
                      ),
                    )}
                  </div>
                )}
              </details>
            </div>
          )}
        </DialogBody>
        <DialogFooter>
          <Button type="submit" disabled={submitting}>
            Add
          </Button>
        </DialogFooter>
      </DialogForm>
    </Form>
  );
};

/**
 * Add one behaviour to a kind: what it binds, what it carries, where it
 * fluoresces, when it expires. First the same for every one of the kind (said
 * on the kind) or different for each (a column each fills in: a new one, or
 * under Advanced one it has). Opened with the kind's id (from its page or its
 * menu), so it reads the kind itself; what it already does is kept.
 */
export const AddBehaviourForm = ({ kind }: { kind: string }) => {
  const { data, error } = useGetEntityKindQuery({ variables: { id: kind } });
  if (!data)
    return (
      <DialogHeader>
        <DialogTitle>Add a behaviour</DialogTitle>
        {error ? <ErrorNote error={error} title="Couldn't load the kind" /> : <DialogDescription>Loading the kind…</DialogDescription>}
      </DialogHeader>
    );
  return <AddBehaviour kind={data.entityKind} />;
};
