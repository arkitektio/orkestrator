import { useDialogSubmit } from "@/core/dialogs/useDialogSubmit";
import { Button } from "@/core/ui/button";
import { DialogBody, DialogDescription, DialogFooter, DialogForm, DialogHeader, DialogTitle } from "@/core/ui/dialog";
import { Form } from "@/core/ui/form";
import { Input } from "@/core/ui/input";
import { Textarea } from "@/core/ui/textarea";
import { cn } from "@/core/util/utils";
import { type LucideIcon, Plus, X } from "lucide-react";
import { useFieldArray, useForm, useFormContext, useWatch } from "react-hook-form";
import {
  type AnnotationKind,
  type DetailEntityKindFragment,
  FeatureCardinality,
  type FeatureConditionInput,
  type FeatureWhenInput,
  KindCategory,
  type KindFeatureFragment,
  RuleMode,
  useCategoryKindOptionsLazyQuery,
  useProtocolOptionsLazyQuery,
  useSetKindFeaturesMutation,
} from "../../api/graphql";
import { GraphQLListSearchField } from "@/core/forms/GraphQLListSearchField";
import { GraphQLSearchField } from "@/core/forms/GraphQLSearchField";
import { GENERAL_FEATURE, type LinkableInput, linkablesOf, presetsOf, SHAPE_PRESETS, type ShapePreset } from "../../components/entity/features";
import { MASK_LABEL_ICON, SHAPE_ICON } from "../../components/entity/shapeIcons";
import { MeasureRows } from "../../components/entity/MeasureRows";
import { filledRows, inputOf, type MeasureRow, rowOf } from "../../components/entity/readouts";

/** Each shape preset with the tool symbols of its shapes (a region: polygon, rectangle, ellipse). */
const PRESET_OPTIONS = SHAPE_PRESETS.map((preset) => ({
  ...preset,
  icons: preset.kinds ? [...new Set(preset.kinds.map((kind) => SHAPE_ICON[kind as AnnotationKind]))] : [MASK_LABEL_ICON],
}));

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
  /** What it is drawn as: a LOGO blok in BSX. Carried through a save, which replaces each feature whole. */
  symbol: string;
  /** Where it is offered: everywhere, first under its condition, or only there. */
  whenMode: Offered;
  /** The condition edited here: after which procedure, with which reagents. */
  whenProtocol: string;
  whenKinds: string[];
  /** Conditions past the first, kept as declared. */
  whenKept: FeatureConditionInput[];
};

type Offered = "EVERYWHERE" | RuleMode;

const OFFERED: { value: Offered; label: string }[] = [
  { value: "EVERYWHERE", label: "Everywhere" },
  { value: RuleMode.Suggestion, label: "First where" },
  { value: RuleMode.Rule, label: "Only where" },
];

const REAGENTS = { category: [KindCategory.Reagent] };

const conditionInputOf = (condition: NonNullable<KindFeatureFragment["when"]>["conditions"][number]): FeatureConditionInput => ({
  protocol: condition.protocol?.id,
  appliedKinds: condition.appliedKinds.length ? condition.appliedKinds.map((kind) => kind.id) : undefined,
});

/** A feature's `when` as the form keeps it. */
const whenRowOf = (when: KindFeatureFragment["when"]): Pick<Row, "whenMode" | "whenProtocol" | "whenKinds" | "whenKept"> => {
  const [first, ...rest] = when?.conditions ?? [];
  return {
    whenMode: when ? when.mode : "EVERYWHERE",
    whenProtocol: first?.protocol?.id ?? "",
    whenKinds: first?.appliedKinds.map((kind) => kind.id) ?? [],
    whenKept: rest.map(conditionInputOf),
  };
};

/** The form's `when` as the server takes it; undefined: everywhere. */
const whenInputOf = (row: Row): FeatureWhenInput | undefined =>
  row.whenMode === "EVERYWHERE"
    ? undefined
    : {
        mode: row.whenMode,
        conditions: [{ protocol: row.whenProtocol || undefined, appliedKinds: row.whenKinds.length ? row.whenKinds : undefined }, ...row.whenKept],
      };

type Values = { rows: Row[]; measures: MeasureRow[] };

const blank = (): Row => ({ key: "", label: "", description: "", cardinality: FeatureCardinality.Many, presets: [], identifiers: "", kept: [], symbol: "", ...whenRowOf(null) });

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
        symbol: feature.symbol?.source ?? "",
        ...whenRowOf(feature.when),
      };
    });

/** `AIS Start` → `ais_start`; dots stay, they nest under a feature declared above. */
const keyOf = (typed: string) =>
  typed
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_.]+/g, "_")
    .replace(/^[_.]+|[_.]+$/g, "");

const Pills = <T extends string>({
  options,
  chosen,
  onToggle,
}: {
  options: { value: T; label: string; icons?: LucideIcon[] }[];
  chosen: readonly T[];
  onToggle: (value: T) => void;
}) => (
  <div className="flex flex-wrap gap-1">
    {options.map((option) => (
      <Button
        key={option.value}
        type="button"
        size="sm"
        variant={chosen.includes(option.value) ? "default" : "outline"}
        className="h-7 gap-1 px-2 text-xs"
        aria-pressed={chosen.includes(option.value)}
        onClick={() => onToggle(option.value)}
      >
        {option.icons?.map((Icon, index) => <Icon key={index} className="h-3.5 w-3.5" />)}
        {option.label}
      </Button>
    ))}
  </div>
);

const FeatureRow = ({ index, onRemove, focus }: { index: number; onRemove: () => void; focus?: boolean }) => {
  const { register, setValue } = useFormContext<Values>();
  const name = `rows.${index}` as const;
  const [presets, cardinality, kept, whenMode, whenKept] = useWatch<Values>({
    name: [`${name}.presets`, `${name}.cardinality`, `${name}.kept`, `${name}.whenMode`, `${name}.whenKept`],
  }) as [ShapePreset[], FeatureCardinality, LinkableInput[], Offered, FeatureConditionInput[]];
  const [searchProtocols] = useProtocolOptionsLazyQuery();
  const [searchKinds] = useCategoryKindOptionsLazyQuery();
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
        <Pills options={PRESET_OPTIONS} chosen={presets} onToggle={toggle} />
        <Input className="h-8" placeholder="Other models, comma-separated: @mikro/meshcollection, @elektro/trace" aria-label="Other models" {...register(`${name}.identifiers`)} />
        {kept.length > 0 && (
          <span className="text-xs text-muted-foreground">
            Also takes, as declared: {kept.map((linkable) => linkable.identifier).join(", ")}
          </span>
        )}
      </div>
      <div className="grid gap-1.5">
        <span className="text-xs text-muted-foreground">Offered</span>
        <Pills options={OFFERED} chosen={[whenMode]} onToggle={(value) => setValue(`${name}.whenMode`, value, { shouldDirty: true })} />
        {whenMode !== "EVERYWHERE" && (
          <div className="grid gap-2 sm:grid-cols-2">
            <GraphQLSearchField name={`${name}.whenProtocol`} label="After" description="The procedure; none: any" searchQuery={searchProtocols} />
            <GraphQLListSearchField
              name={`${name}.whenKinds`}
              label="With"
              description="Reagents it applied, any of them (anti-AnkG)"
              searchQuery={searchKinds}
              additionalVariables={REAGENTS}
            />
          </div>
        )}
        {whenMode !== "EVERYWHERE" && whenKept.length > 0 && (
          <span className="text-xs text-muted-foreground">
            And {whenKept.length} more condition{whenKept.length === 1 ? "" : "s"}, kept as declared.
          </span>
        )}
      </div>
      <Textarea
        rows={2}
        className="font-mono text-xs"
        placeholder={'Its symbol, a logo blok in BSX: <Blok context="logo">…</Blok>. Empty: drawn by its name'}
        aria-label="Symbol"
        {...register(`${name}.symbol`)}
      />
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
  // A narrowed or drawn `general` is kept as it is: this form leaves it alone.
  const general = kind.features.find((feature) => feature.general);
  const keptGeneral =
    general && (general.linkables.length > 0 || general.symbol || general.when)
      ? [
          {
            key: GENERAL_FEATURE,
            linkables: general.linkables.map(({ identifier, requires }) => ({ identifier, requires: requires.map(({ key, operator, value }) => ({ key, operator, value })) })),
            symbol: general.symbol?.source,
            when: general.when ? { mode: general.when.mode, conditions: general.when.conditions.map(conditionInputOf) } : undefined,
          },
        ]
      : [];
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
                  symbol: row.symbol.trim() || undefined,
                  when: whenInputOf(row),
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
