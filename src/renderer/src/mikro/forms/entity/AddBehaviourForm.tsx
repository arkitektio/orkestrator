import { useDialog } from "@/core/dialogs/registry";
import { useDialogSubmit } from "@/core/dialogs/useDialogSubmit";
import { Button } from "@/core/ui/button";
import { ErrorNote } from "@/core/ui/error-note";
import { DialogBody, DialogDescription, DialogFooter, DialogForm, DialogHeader, DialogTitle } from "@/core/ui/dialog";
import { Form } from "@/core/ui/form";
import { FloatField } from "@arkitektio/bsx/ports/forms/FloatField";
import { StringField } from "@arkitektio/bsx/ports/forms/StringField";
import { CalendarClock, Copy, Droplet, Link2, Network, QrCode, Refrigerator, ShoppingCart, Shuffle, Sparkles } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { BarcodeSymbology, type BehaviourInput, BehaviourType, type DetailEntityKindFragment, KindCategory, type RelationTypeRefFragment, useCreateRelationTypeMutation, useGetEntityKindQuery, useUpdateEntityKindMutation } from "../../api/graphql";
import { blankRelationType, type NewRelationTypeValues, RelationTypePicker } from "../../components/entity/RelationTypePicker";
import { COLUMN_TYPE, type ColumnBehaviour, DEFAULT_COLUMN, encodesInputOf, withBehaviour } from "../../components/entity/behaviours";
import { type BehaviourSuggestion, BehaviourSuggestions } from "../../components/entity/BehaviourSuggestions";
import { NeedsField, ProductField, PromoterField } from "../../components/entity/dna/DnaFields";
import { keyLabel } from "../../components/entity/parameterKeys";
import { vectorOf } from "./parameterFields";
import { IconChoices, REAGENT_ICON } from "../../components/entity/reagentIcons";
import { SymbologyPick } from "../../components/entity/SymbologyPick";
import { BEARS_HINT, BINDS_HINT, KindRefField, OfferFields, PeakFields } from "../../components/entity/ReagentFields";

type Scope = "kind" | "each";

/** Each thing a kind can do, by its icon: the picker here, the rows of its schema page. */
export const BEHAVIOUR_CHOICES = [
  { value: BehaviourType.Binds, label: "Binds", hint: "By affinity", icon: Link2 },
  { value: BehaviourType.Bears, label: "Carries", hint: "Covalently", icon: REAGENT_ICON.secondary },
  { value: BehaviourType.Encodes, label: "Encodes", hint: "DNA or RNA: what is made from it", icon: REAGENT_ICON.dna },
  { value: BehaviourType.Fluoresces, label: "Fluoresces", hint: "Its peaks", icon: Sparkles },
  { value: BehaviourType.Stains, label: "Stains", hint: "Absorbs: seen in brightfield", icon: Droplet },
  { value: BehaviourType.Expires, label: "Expires", hint: "On a day", icon: CalendarClock },
  { value: BehaviourType.Relates, label: "Relates", hint: "To others, timelessly, by a curated relation", icon: Network },
  { value: BehaviourType.Storable, label: "Stored", hint: "Kept somewhere", icon: Refrigerator },
  { value: BehaviourType.Orderable, label: "Orderable", hint: "From a vendor", icon: ShoppingCart },
  { value: BehaviourType.Barcoded, label: "Barcoded", hint: "Each carries a code", icon: QrCode },
];

type ColumnType = ColumnBehaviour;

/** What each one holds of its own, in a sentence. */
const EACH: Record<ColumnType, (one: string) => string> = {
  [BehaviourType.Fluoresces]: (one) => `Each ${one} has its own peaks: a fluorescent protein's variant, a dye's batch.`,
  [BehaviourType.Stains]: (one) => `Each ${one} (a lot, a batch) has its own absorbance or stain vector.`,
  [BehaviourType.Binds]: (one) => `Each ${one} names the kinds it binds of its own.`,
  [BehaviourType.Bears]: (one) =>
    `Each ${one} names what it carries of its own, a reporter like YFP: channels of anything taken from it show that. For what no recorded event explains (an injection says it itself).`,
  [BehaviourType.Expires]: (one) => `Each ${one} (a lot, a prep) has its own expiry date; the ones expiring soon are listed across every kind.`,
  [BehaviourType.Quantified]: (one) => `Each ${one} (a tube, a vial) has its own starting amount; uses recorded in events draw from it.`,
};

type Values = {
  target: string | null;
  excitationPeak: string;
  emissionPeak: string;
  absorbance: string;
  stainVector: string;
  expiresOn: string;
  relationType: NewRelationTypeValues;
  storedAt: string;
  storageNote: string;
  vendor: string;
  catalogNumber: string;
  packSize: string;
  url: string;
  promoter: string | null;
  needs: string[];
};

const AddBehaviour = ({ kind }: { kind: DetailEntityKindFragment }) => {
  const { openDialog } = useDialog();
  const [chosenScope, setScope] = useState<Scope>("kind");
  const [type, setType] = useState<BehaviourType>(BehaviourType.Binds);
  // "" is a new column, named for the behaviour.
  const [column, setColumn] = useState("");
  const [relation, setRelation] = useState<RelationTypeRefFragment | null>(null);
  const [creating, setCreating] = useState(false);
  const [symbology, setSymbology] = useState(BarcodeSymbology.DataMatrix);
  const form = useForm<Values>({
    defaultValues: { target: null, excitationPeak: "", emissionPeak: "", absorbance: "", stainVector: "", expiresOn: "", relationType: blankRelationType(), storedAt: "", storageNote: "", vendor: "", catalogNumber: "", packSize: "", url: "", promoter: null, needs: [] },
  });
  const [update] = useUpdateEntityKindMutation({ refetchQueries: ["GetEntityKind", "GetEntityKinds", "GetKindEntities", "ChannelLabelling", "EntityRelations", "KindsDna", "DnaEncoding"] });
  const [createType] = useCreateRelationTypeMutation({ refetchQueries: ["RelationTypes"] });

  const relates = type === BehaviourType.Relates;
  // Stored is said once for the kind: where each one is, is its placement, not a column.
  const storable = type === BehaviourType.Storable;
  // Each vendor's offer is a row of its own, said on the kind.
  const orderable = type === BehaviourType.Orderable;
  // Each one's code is its tag, given as it is made: the kind says only how it is drawn.
  const barcoded = type === BehaviourType.Barcoded;
  // All of one DNA encodes the same; an animal does not encode, it carries the DNA that does.
  const encodes = type === BehaviourType.Encodes;
  const carrier = encodes && kind.category === KindCategory.Specimen;
  const kindOnly = storable || orderable || barcoded || encodes;
  const scope: Scope = kindOnly ? "kind" : chosenScope;
  const columnType = relates || kindOnly ? undefined : COLUMN_TYPE[type as ColumnType];
  const columns = kind.attributes.filter((spec) => spec.type === columnType);
  const picked = columns.some((spec) => spec.key === column) ? column : "";
  // Without a pick the server takes the default name: marks it if the kind has it, restores it if archived, refuses another type.
  const fallback = relates || kindOnly ? "" : DEFAULT_COLUMN[type as ColumnType];
  const active = kind.attributes.find((spec) => spec.key === fallback);
  const archived = kind.archivedAttributes.find((spec) => spec.key === fallback);
  const clash = !relates && !kindOnly && !picked && ((active && active.type !== columnType) || (!active && archived && archived.type !== columnType));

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

  /** A suggestion fills what it says, and leaves the rest as typed. */
  const take = (s: BehaviourSuggestion) => {
    const set = (field: keyof Values, value: string | null | undefined) => value && form.setValue(field, value, { shouldDirty: true });
    set("excitationPeak", s.excitation);
    set("emissionPeak", s.emission);
    set("absorbance", s.absorbance);
    set("stainVector", s.vector?.join(", "));
  };

  const { submit, submitting } = useDialogSubmit(
    async ({ target, excitationPeak, emissionPeak, absorbance, stainVector, expiresOn, relationType, storedAt, storageNote, vendor, catalogNumber, packSize, url, promoter, needs }: Values) => {
      let added: BehaviourInput;
      if (orderable) {
        if (!vendor.trim()) throw new Error(`Say who sells ${kind.label}: its vendor.`);
        const or = (text: string) => text.trim() || undefined;
        added = { orderable: { vendor: vendor.trim(), catalogNumber: or(catalogNumber), packSize: or(packSize), url: or(url) } };
      } else if (encodes) {
        if (!target) throw new Error(`Say what is made from ${kind.label}: GFP, Cre, GCaMP6f.`);
        added = encodesInputOf({ product: target, promoter, needs });
      } else if (barcoded) {
        added = { barcoded: { symbology } };
      } else if (storable) {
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
      } else if (type === BehaviourType.Stains) {
        if (!absorbance.trim() && !stainVector.trim()) throw new Error("Say how it stains: its absorbance peak, like 540 nm, its stain vector, or both.");
        added = { stains: { absorbance: absorbance.trim() || undefined, vector: stainVector.trim() ? vectorOf(stainVector, "A stain vector") : undefined } };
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
          <DialogDescription>What it does or how it relates: channel labelling reads what it binds, carries, encodes, where it fluoresces and whether it stains.</DialogDescription>
        </DialogHeader>
        <DialogBody className="gap-4">
          {!kindOnly && (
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
          <IconChoices label="What it does" options={BEHAVIOUR_CHOICES} value={type} onChange={setType} />
          {scope === "kind" && type === BehaviourType.Binds && (
            <KindRefField key="binds" name="target" label="Binds" placeholder="MAP2, Chicken IgG, DNA…" description={BINDS_HINT} category={KindCategory.Structure} />
          )}
          {scope === "kind" && type === BehaviourType.Bears && (
            <KindRefField key="bears" name="target" label="Carries" placeholder="AF488, Rabbit IgG, biotin…" description={BEARS_HINT} category={KindCategory.Reagent} />
          )}
          {carrier && (
            <div className="grid justify-items-start gap-2 text-sm text-muted-foreground">
              Every {kind.label} carries the DNA; the DNA encodes the protein. So say which DNA it has in it.
              <Button type="button" variant="outline" size="sm" onClick={() => openDialog("adddna", { kind }, { size: "medium" })}>
                <REAGENT_ICON.dna className="mr-1 h-3 w-3" /> Add its DNA
              </Button>
            </div>
          )}
          {encodes && !carrier && (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <PromoterField name="promoter" />
                <ProductField key="encodes" name="target" />
              </div>
              <NeedsField name="needs" />
            </>
          )}
          {relates && <RelationTypePicker value={relation} onChange={setRelation} creating={creating} onCreating={setCreating} />}
          {relates && scope === "kind" && (
            <KindRefField
              key="relates"
              name="target"
              label={`Every ${kind.label} ${(relation?.label ?? "relates to").toLowerCase()}`}
              placeholder="Deep cerebellar nuclei"
              description="The kind every one relates to."
              category={KindCategory.Structure}
            />
          )}
          {relates && scope === "each" && (
            <p className="text-sm text-muted-foreground">
              Each {kind.label} names the {relation?.targets.length ? relation.targets.map((k) => k.label).join(" or ") : "entities"} it{" "}
              {(relation?.label ?? "relates to").toLowerCase()}, on its page; they read it back
              {relation?.inverseLabel ? ` as "${relation.inverseLabel}"` : ""}.
            </p>
          )}
          {scope === "kind" && (type === BehaviourType.Fluoresces || type === BehaviourType.Stains) && (
            <BehaviourSuggestions name={kind.label} type={type} onTake={take} />
          )}
          {scope === "kind" && type === BehaviourType.Fluoresces && <PeakFields description="Set, a channel can detect it." />}
          {scope === "kind" && type === BehaviourType.Stains && (
            <div className="grid gap-3 sm:grid-cols-2">
              <StringField name="absorbance" label="Absorbs at" placeholder="540 nm" />
              <StringField
                name="stainVector"
                label="Stain vector (R, G, B)"
                placeholder="0.65, 0.70, 0.29"
                description="Its optical density, for colour deconvolution. Set, a brightfield picture shows what it binds."
              />
            </div>
          )}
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
          {barcoded && <SymbologyPick label={kind.label} value={symbology} onChange={setSymbology} />}
          {orderable && (
            <>
              <p className="text-sm text-muted-foreground">One vendor&rsquo;s offer; add another for a second vendor or pack size.</p>
              <OfferFields />
            </>
          )}
          {scope === "each" && !relates && !kindOnly && (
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
          <Button type="submit" disabled={submitting || carrier}>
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
