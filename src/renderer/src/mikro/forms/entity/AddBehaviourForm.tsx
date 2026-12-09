import { useDialogSubmit } from "@/core/dialogs/useDialogSubmit";
import { Button } from "@/core/ui/button";
import { ErrorNote } from "@/core/ui/error-note";
import { DialogBody, DialogDescription, DialogFooter, DialogForm, DialogHeader, DialogTitle } from "@/core/ui/dialog";
import { Form } from "@/core/ui/form";
import { FloatField } from "@arkitektio/bsx/ports/forms/FloatField";
import { StringField } from "@arkitektio/bsx/ports/forms/StringField";
import { CalendarClock, Copy, Link2, Network, Refrigerator, Shuffle, Sparkles } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { type BehaviourInput, BehaviourType, type DetailEntityKindFragment, KindSource, type RelationTypeRefFragment, useCreateRelationTypeMutation, useGetEntityKindQuery, useUpdateEntityKindMutation } from "../../api/graphql";
import { blankRelationType, type NewRelationTypeValues, RelationTypePicker } from "../../components/entity/RelationTypePicker";
import { COLUMN_TYPE, type ColumnBehaviour, withBehaviour } from "../../components/entity/behaviours";
import { keyLabel } from "../../components/entity/parameterKeys";
import { IconChoices, REAGENT_ICON } from "../../components/entity/reagentIcons";
import { BEARS_HINT, BINDS_HINT, KindRefField, PeakFields } from "../../components/entity/ReagentFields";

type Scope = "kind" | "each";

const TYPES = [
  { value: BehaviourType.Binds, label: "Binds", hint: "By affinity", icon: Link2 },
  { value: BehaviourType.Bears, label: "Carries", hint: "Covalently", icon: REAGENT_ICON.secondary },
  { value: BehaviourType.Fluoresces, label: "Fluoresces", hint: "Its peaks", icon: Sparkles },
  { value: BehaviourType.Expires, label: "Expires", hint: "On a day", icon: CalendarClock },
  { value: BehaviourType.Relates, label: "Relates", hint: "To others, by a curated relation", icon: Network },
  { value: BehaviourType.Storable, label: "Stored", hint: "Kept somewhere", icon: Refrigerator },
];

type ColumnType = ColumnBehaviour;

/** The column a behaviour different for each one declares, unless an existing one is picked (mikro's DEFAULT_COLUMNS). */
const DEFAULT_COLUMN: Record<ColumnType, string> = {
  [BehaviourType.Fluoresces]: "peaks",
  [BehaviourType.Binds]: "binds",
  [BehaviourType.Bears]: "bears",
  [BehaviourType.Expires]: "expires_on",
};

/** What each one holds of its own, in a sentence. */
const EACH: Record<ColumnType, (one: string) => string> = {
  [BehaviourType.Fluoresces]: (one) => `Each ${one} has its own peaks: a fluorescent protein's variant, a dye's batch.`,
  [BehaviourType.Binds]: (one) => `Each ${one} names the kinds it binds of its own.`,
  [BehaviourType.Bears]: (one) =>
    `Each ${one} names what it carries of its own, a reporter like YFP: channels of anything taken from it show that. For what no recorded event explains (an injection says it itself).`,
  [BehaviourType.Expires]: (one) => `Each ${one} (a lot, a prep) has its own expiry date; the ones expiring soon are listed across every kind.`,
};

type Values = {
  target: string | null;
  excitationPeak: string;
  emissionPeak: string;
  expiresOn: string;
  relationType: NewRelationTypeValues;
  storedAt: string;
  storageNote: string;
};

const AddBehaviour = ({ kind }: { kind: DetailEntityKindFragment }) => {
  const [chosenScope, setScope] = useState<Scope>("kind");
  const [type, setType] = useState<BehaviourType>(BehaviourType.Binds);
  // "" is a new column, named for the behaviour.
  const [column, setColumn] = useState("");
  const [relation, setRelation] = useState<RelationTypeRefFragment | null>(null);
  const [creating, setCreating] = useState(false);
  const form = useForm<Values>({
    defaultValues: { target: null, excitationPeak: "", emissionPeak: "", expiresOn: "", relationType: blankRelationType(), storedAt: "", storageNote: "" },
  });
  const [update] = useUpdateEntityKindMutation({ refetchQueries: ["GetEntityKind", "GetEntityKinds", "GetKindEntities", "ChannelLabelling", "EntityRelations"] });
  const [createType] = useCreateRelationTypeMutation({ refetchQueries: ["RelationTypes"] });

  const relates = type === BehaviourType.Relates;
  // Stored is said once for the kind: where each one is, is its placement, not a column.
  const storable = type === BehaviourType.Storable;
  const scope: Scope = storable ? "kind" : chosenScope;
  const columnType = relates || storable ? undefined : COLUMN_TYPE[type as ColumnType];
  const columns = kind.attributes.filter((spec) => spec.type === columnType);
  const picked = columns.some((spec) => spec.key === column) ? column : "";
  // Without a pick the server takes the default name: marks it if the kind has it, restores it if archived, refuses another type.
  const fallback = relates || storable ? "" : DEFAULT_COLUMN[type as ColumnType];
  const active = kind.attributes.find((spec) => spec.key === fallback);
  const archived = kind.archivedAttributes.find((spec) => spec.key === fallback);
  const clash = !relates && !storable && !picked && ((active && active.type !== columnType) || (!active && archived && archived.type !== columnType));

  /** The relation type picked, or the one made now. */
  const relationId = async (made: NewRelationTypeValues): Promise<string> => {
    if (!creating) {
      if (!relation) throw new Error(`Pick how ${kind.label} relates, or make a new relation type.`);
      return relation.id;
    }
    if (!made.label.trim()) throw new Error("Say how it relates: a label like \"Synapses onto\".");
    const result = await createType({
      variables: {
        input: {
          label: made.label.trim(),
          inverseLabel: made.symmetric ? null : made.inverseLabel.trim() || null,
          targets: made.targets,
        },
      },
    });
    const id = result.data?.createRelationType.id;
    if (!id) throw new Error("The relation type was not made.");
    // Picked from now on: a retry after a later refusal must not make it twice.
    setRelation(result.data!.createRelationType);
    setCreating(false);
    return id;
  };

  const { submit, submitting } = useDialogSubmit(
    async ({ target, excitationPeak, emissionPeak, expiresOn, relationType, storedAt, storageNote }: Values) => {
      let added: BehaviourInput;
      if (storable) {
        const temperature = storedAt.trim() ? Number(storedAt) : undefined;
        if (temperature !== undefined && Number.isNaN(temperature)) throw new Error("The temperature is a number, in °C: −20.");
        added = { storable: { temperature, note: storageNote.trim() || undefined } };
      } else if (relates) {
        if (scope === "kind" && !target) throw new Error(`Pick the kind every ${kind.label} relates to, or make it different for each.`);
        const id = await relationId(relationType);
        added = scope === "each" ? { each: { type, relation: id } } : { relates: { relation: id, target: target! } };
      } else if (scope === "each") {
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
          <DialogDescription>What it does or how it relates: channel labelling reads what it binds, carries and where it fluoresces.</DialogDescription>
        </DialogHeader>
        <DialogBody className="gap-4">
          {!storable && (
            <IconChoices
              label="For which"
              options={[
                { value: "kind" as const, label: `The same for every ${kind.label}`, hint: "Said once, on the kind", icon: Copy },
                { value: "each" as const, label: `Different for each ${kind.label}`, hint: "Each one has its own", icon: Shuffle },
              ]}
              value={scope}
              onChange={setScope}
            />
          )}
          <IconChoices label="What it does" options={TYPES} value={type} onChange={setType} />
          {scope === "kind" && type === BehaviourType.Binds && (
            <KindRefField key="binds" name="target" label="Binds" placeholder="MAP2, Chicken IgG, DNA…" description={BINDS_HINT} database={KindSource.Uniprot} />
          )}
          {scope === "kind" && type === BehaviourType.Bears && (
            <KindRefField key="bears" name="target" label="Carries" placeholder="AF488, Rabbit IgG, biotin…" description={BEARS_HINT} database={KindSource.Fpbase} />
          )}
          {relates && <RelationTypePicker value={relation} onChange={setRelation} creating={creating} onCreating={setCreating} />}
          {relates && scope === "kind" && (
            <KindRefField
              key="relates"
              name="target"
              label={`Every ${kind.label} ${(relation?.label ?? "relates to").toLowerCase()}`}
              placeholder="Deep cerebellar nuclei"
              description="The kind every one relates to."
            />
          )}
          {relates && scope === "each" && (
            <p className="text-sm text-muted-foreground">
              Each {kind.label} names the {relation?.targets.length ? relation.targets.map((k) => k.label).join(" or ") : "entities"} it{" "}
              {(relation?.label ?? "relates to").toLowerCase()}, on its page; they read it back
              {relation?.inverseLabel ? ` as "${relation.inverseLabel}"` : ""}.
            </p>
          )}
          {scope === "kind" && type === BehaviourType.Fluoresces && <PeakFields description="Set, a channel can detect it." />}
          {storable && (
            <>
              <p className="text-sm text-muted-foreground">
                Every {kind.label} is kept somewhere: each one's page says where, and it can be put away in a box or a freezer. Say how they are kept, if it matters.
              </p>
              <div className="grid grid-cols-[8rem_1fr] gap-3">
                <FloatField name="storedAt" label="Kept at (°C)" placeholder="−20" />
                <StringField name="storageNote" label="How" placeholder="Protected from light" />
              </div>
            </>
          )}
          {scope === "kind" && type === BehaviourType.Expires && (
            <StringField name="expiresOn" label="Expires on" placeholder="2027-01-15" description={`The day every ${kind.label} expires. Within thirty days it shows on the home page.`} />
          )}
          {scope === "each" && !relates && !storable && (
            <div className="grid gap-2 text-sm">
              <p className="text-muted-foreground">{EACH[type as ColumnType](kind.label)}</p>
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
                    {kind.label} has no {columnType?.toLowerCase()} column yet.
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
 * fluoresces, when it expires, how it relates (a curated relation type, which
 * a curator can make in place). First the same for every one of the kind (said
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
