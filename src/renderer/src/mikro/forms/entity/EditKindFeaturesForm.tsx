import { useDialogSubmit } from "@/core/dialogs/useDialogSubmit";
import { Button } from "@/core/ui/button";
import { DialogBody, DialogDescription, DialogFooter, DialogForm, DialogHeader, DialogTitle } from "@/core/ui/dialog";
import { Form } from "@/core/ui/form";
import { Input } from "@/core/ui/input";
import { Textarea } from "@/core/ui/textarea";
import { cn } from "@/core/util/utils";
import { Plus, X } from "lucide-react";
import { useFieldArray, useForm, useFormContext, useWatch } from "react-hook-form";
import { type DetailEntityKindFragment, FeatureCardinality, useSetKindFeaturesMutation } from "../../api/graphql";
import { GENERAL_FEATURE, type LinkableInput, linkablesOf, presetsOf, SHAPE_PRESETS, type ShapePreset } from "../../components/entity/features";
import { MeasureRows } from "../../components/entity/MeasureRows";
import { filledRows, inputOf, type MeasureRow, rowOf } from "../../components/entity/readouts";

type Row = {
  key: string;
  label: string;
  description: string;
  cardinality: FeatureCardinality;
  presets: ShapePreset[];
  /** Other services' identifiers, comma-separated: `@elektro/trace`. */
  identifiers: string;
  /** Linkables no preset says, kept as declared. */
  kept: LinkableInput[];
};

type Values = { rows: Row[]; measures: MeasureRow[] };

const blank = (): Row => ({ key: "", label: "", description: "", cardinality: FeatureCardinality.Many, presets: [], identifiers: "", kept: [] });

const rowsOf = (kind: DetailEntityKindFragment): Row[] =>
  kind.features
    .filter((feature) => !feature.general)
    .map((feature) => {
      const { presets, identifiers, kept } = presetsOf(feature.linkables);
      return {
        key: feature.key,
        label: feature.label ?? "",
        description: feature.description ?? "",
        cardinality: feature.cardinality,
        presets,
        identifiers: identifiers.join(", "),
        kept,
      };
    });

/** `AIS Start` → `ais_start`; dots stay, they nest under a feature declared above. */
const keyOf = (typed: string) =>
  typed
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_.]+/g, "_")
    .replace(/^[_.]+|[_.]+$/g, "");

const Pills = <T extends string>({ options, chosen, onToggle }: { options: { value: T; label: string }[]; chosen: readonly T[]; onToggle: (value: T) => void }) => (
  <div className="flex flex-wrap gap-1">
    {options.map((option) => (
      <Button
        key={option.value}
        type="button"
        size="sm"
        variant={chosen.includes(option.value) ? "default" : "outline"}
        className="h-7 px-2 text-xs"
        aria-pressed={chosen.includes(option.value)}
        onClick={() => onToggle(option.value)}
      >
        {option.label}
      </Button>
    ))}
  </div>
);

const FeatureRow = ({ index, onRemove, focus }: { index: number; onRemove: () => void; focus?: boolean }) => {
  const { register, setValue } = useFormContext<Values>();
  const name = `rows.${index}` as const;
  const [presets, cardinality, kept] = useWatch<Values>({ name: [`${name}.presets`, `${name}.cardinality`, `${name}.kept`] }) as [ShapePreset[], FeatureCardinality, LinkableInput[]];
  const toggle = (preset: ShapePreset) =>
    setValue(`${name}.presets`, presets.includes(preset) ? presets.filter((p) => p !== preset) : [...presets, preset], { shouldDirty: true });

  return (
    <div className="grid gap-2 border-b pb-3 last:border-b-0">
      <div className="flex flex-wrap items-center gap-2">
        <Input className="h-8 w-44 font-mono" placeholder="ais.start" aria-label="Key" autoFocus={focus} {...register(`${name}.key`)} />
        <Input className="h-8 w-48" placeholder="AIS start" aria-label="Label" {...register(`${name}.label`)} />
        <Pills
          options={[
            { value: FeatureCardinality.One, label: "One per entity" },
            { value: FeatureCardinality.Many, label: "Many" },
          ]}
          chosen={[cardinality]}
          onToggle={(value) => setValue(`${name}.cardinality`, value, { shouldDirty: true })}
        />
        <Button type="button" variant="ghost" size="icon" className="ml-auto" onClick={onRemove} aria-label="Remove">
          <X className="h-4 w-4" />
        </Button>
      </div>
      <Textarea rows={2} placeholder="What it is, for whoever links something to it: where AnkG first rises above half its maximum" aria-label="Description" {...register(`${name}.description`)} />
      <div className="grid gap-1">
        <span className="text-xs text-muted-foreground">Can be {presets.length === 0 && !kept.length ? "(nothing picked: any shape or data)" : ""}</span>
        <Pills options={SHAPE_PRESETS} chosen={presets} onToggle={toggle} />
        <Input className="h-8" placeholder="Other models, comma-separated: @mikro/meshcollection, @elektro/trace" aria-label="Other models" {...register(`${name}.identifiers`)} />
        {kept.length > 0 && (
          <span className="text-xs text-muted-foreground">
            Also takes, as declared: {kept.map((linkable) => linkable.identifier).join(", ")}
          </span>
        )}
      </div>
    </div>
  );
};

/** A curator's list of a kind's features: the parts links name, what may be each, and how many. */
export const EditKindFeaturesForm = ({ kind, adding = false }: { kind: DetailEntityKindFragment; /** Open with a new, empty feature to fill in. */ adding?: boolean }) => {
  const [setFeatures] = useSetKindFeaturesMutation({ refetchQueries: ["GetEntityKind", "KindFeatures", "EntityKindFeatures"] });

  const form = useForm<Values>({
    defaultValues: { rows: adding ? [...rowsOf(kind), blank()] : rowsOf(kind), measures: kind.measures.map(rowOf) },
  });
  // Default measures read the features as this form has them, saved or not.
  const rows = useWatch({ control: form.control, name: "rows" });
  const measureFeatures = [
    { key: GENERAL_FEATURE, general: true },
    ...rows.filter((row) => keyOf(row.key)).map((row) => ({ key: keyOf(row.key), label: row.label.trim() || null })),
  ];
  const { fields, append, remove } = useFieldArray({ control: form.control, name: "rows" });
  // A narrowed `general` is kept as it is: this form leaves it alone.
  const general = kind.features.find((feature) => feature.general);
  const keptGeneral = general && general.linkables.length > 0 ? [{ key: GENERAL_FEATURE, linkables: general.linkables.map(({ identifier, requires }) => ({ identifier, requires: requires.map(({ key, operator, value }) => ({ key, operator, value })) })) }] : [];
  // The input is built inside the submit, so a measure's range that is no number is reported in the dialog.
  const { submit } = useDialogSubmit(
    ({ rows, measures }: Values) =>
      setFeatures({
        variables: {
          input: {
            kind: kind.id,
            features: [
              ...keptGeneral,
              ...rows
                .filter((row) => keyOf(row.key))
                .map((row) => ({
                  key: keyOf(row.key),
                  label: row.label.trim() || undefined,
                  description: row.description.trim() || undefined,
                  cardinality: row.cardinality,
                  linkables: linkablesOf(row.presets, row.identifiers.split(","), row.kept),
                })),
            ],
            measures: filledRows(measures).map(inputOf),
          },
        },
      }),
    { errorTitle: "Couldn't change the features" },
  );

  return (
    <Form {...form}>
      <DialogForm onSubmit={form.handleSubmit(submit)}>
        <DialogHeader>
          <DialogTitle>Features of {kind.label}</DialogTitle>
          <DialogDescription>
            The parts a shape, a mask label or data can be linked to, beside the whole thing (<span className="font-mono">general</span>). Nest one under another with a dot:{" "}
            <span className="font-mono">ais.start</span> after <span className="font-mono">ais</span>.
          </DialogDescription>
        </DialogHeader>
        <DialogBody className={cn("gap-3")}>
          {fields.length === 0 && <p className="text-sm text-muted-foreground">No features yet: every link is to the whole thing.</p>}
          {fields.map((field, index) => (
            <FeatureRow key={field.id} index={index} onRemove={() => remove(index)} focus={adding && index === fields.length - 1} />
          ))}
          <Button type="button" variant="outline" size="sm" className="justify-self-start" onClick={() => append(blank())}>
            <Plus className="mr-1 h-3 w-3" /> Add feature
          </Button>
          <div className="mt-3 grid gap-2 border-t pt-3">
            <h3 className="text-sm font-medium">Default measures</h3>
            <p className="text-xs text-muted-foreground">
              What a project usually reads of a {kind.label}: a project's readout starts from these, and its owner can change them there.
            </p>
            <MeasureRows features={measureFeatures} attributes={kind.attributes.map((a) => a.key)} protocols={false} />
          </div>
        </DialogBody>
        <DialogFooter>
          <Button type="submit">Save</Button>
        </DialogFooter>
      </DialogForm>
    </Form>
  );
};
