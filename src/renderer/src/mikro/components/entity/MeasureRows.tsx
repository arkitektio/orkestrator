import { GraphQLSearchField } from "@/core/forms/GraphQLSearchField";
import { Button } from "@/core/ui/button";
import { Input } from "@/core/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/core/ui/select";
import { Plus, X } from "lucide-react";
import { useEffect, useRef } from "react";
import { Controller, useFieldArray, useFormContext, useWatch } from "react-hook-form";
import {
  ReadoutAggregate,
  ReadoutSource,
  ReadoutWithin,
  useEntityKindOptionsLazyQuery,
  useKindFeaturesQuery,
  useProtocolOptionsLazyQuery,
} from "../../api/graphql";
import { featureLabel, GENERAL_FEATURE } from "./features";
import { AGGREGATE_LABELS, blankMeasure, type MeasureRow, SOURCE_LABELS } from "./readouts";

export type FeatureChoice = { key: string; label?: string | null; general?: boolean };

type Values = { measures: MeasureRow[] };

const Choose = <T extends string>({ name, options, className }: { name: string; options: { value: T; label: string }[]; className?: string }) => {
  const { control } = useFormContext();
  return (
    <Controller
      control={control}
      name={name}
      render={({ field }) => (
        <Select value={field.value} onValueChange={field.onChange}>
          <SelectTrigger className={className ?? "h-8 w-40"}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {options.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
    />
  );
};

/** What a TABLE column can read: the columns of the tables the rows' path ends at. */
export type TableColumns = {
  /** Column names with their units; none while the path finds no table. */
  columns: { name: string; unit?: string | null }[];
  /** One row per row of the table: a column is read as is, never aggregated. */
  instance: boolean;
};

const MeasureRowEditor = ({
  index,
  features,
  attributes,
  protocols,
  table,
  onRemove,
}: {
  index: number;
  features: FeatureChoice[];
  attributes: string[];
  protocols: boolean;
  table?: TableColumns;
  onRemove: () => void;
}) => {
  const { register, getValues, setValue } = useFormContext<Values>();
  const [searchProtocols] = useProtocolOptionsLazyQuery();
  const name = `measures.${index}` as const;
  const [searchKinds] = useEntityKindOptionsLazyQuery();
  const [source, feature, within, kind, sourceKey] = useWatch<Values>({
    name: [`${name}.source`, `${name}.feature`, `${name}.within`, `${name}.kind`, `${name}.sourceKey`],
  }) as [ReadoutSource, string, ReadoutWithin, string | null, string];
  const fromTable = source === ReadoutSource.Table;
  // A member's table has many rows: a column switched to one starts as their mean, not ONLY.
  const wasTable = useRef(fromTable);
  useEffect(() => {
    if (fromTable && !wasTable.current && getValues(`${name}.aggregate`) === ReadoutAggregate.Only) {
      setValue(`${name}.aggregate`, ReadoutAggregate.Mean);
    }
    wasTable.current = fromTable;
  }, [fromTable, getValues, setValue, name]);
  const inside = within === ReadoutWithin.Inside;
  // Inside the data, the feature is the inside kind's (an AIS is a Neuron's), not the row's.
  const { data: insideKind } = useKindFeaturesQuery({ variables: { id: kind ?? "" }, skip: !inside || !kind });
  const choices: FeatureChoice[] = inside ? (insideKind?.entityKind.features ?? []) : features;
  const featureOptions = [
    ...choices.map((f) => ({ value: f.key, label: featureLabel({ key: f.key, label: f.label, general: f.general ?? f.key === GENERAL_FEATURE }) })),
    // A feature the kinds no longer declare stays visible, so it can be changed.
    ...(choices.some((f) => f.key === feature) ? [] : [{ value: feature, label: feature }]),
  ];

  return (
    <div className="grid gap-2 border-b pb-3 last:border-b-0">
      <div className="flex flex-wrap items-center gap-2">
        <Input className="h-8 w-48" placeholder="AIS length" aria-label="Label" {...register(`${name}.label`)} />
        <Input className="h-8 w-40 font-mono" placeholder="ais_length" aria-label="Key" {...register(`${name}.key`)} />
        {!fromTable && (
          <Choose
            name={`${name}.within`}
            className="h-8 w-44"
            options={[
              { value: ReadoutWithin.Self, label: "of the member" },
              { value: ReadoutWithin.Inside, label: "inside its data, of" },
            ]}
          />
        )}
        {inside && (
          <div className="w-44">
            <GraphQLSearchField name={`${name}.kind`} label="" placeholder="a kind: Neuron" searchQuery={searchKinds} />
          </div>
        )}
        {fromTable ? (
          <span className="text-sm text-muted-foreground">of the table the rows&apos; path ends at</span>
        ) : source === ReadoutSource.Attribute && !inside ? (
          <span className="text-sm">{featureLabel({ key: GENERAL_FEATURE, general: true })}</span>
        ) : (
          <Choose name={`${name}.feature`} options={featureOptions} />
        )}
        <Button type="button" variant="ghost" size="icon" className="ml-auto" onClick={onRemove} aria-label="Remove">
          <X className="h-4 w-4" />
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Choose
          name={`${name}.source`}
          options={Object.values(ReadoutSource)
            .filter((value) => !inside || (value !== ReadoutSource.Attribute && value !== ReadoutSource.Table))
            .filter((value) => value !== ReadoutSource.Table || table !== undefined)
            .map((value) => ({ value, label: inside && value === ReadoutSource.Marks ? "Count of them" : SOURCE_LABELS[value] }))}
        />
        {source === ReadoutSource.Scalar && (
          <Input className="h-8 w-60 font-mono" placeholder="ais_suite/ais_length" aria-label="Scalar key" {...register(`${name}.sourceKey`)} />
        )}
        {fromTable &&
          (table && table.columns.length > 0 ? (
            <Choose
              name={`${name}.sourceKey`}
              className="h-8 w-52 font-mono"
              options={[
                ...table.columns.map((c) => ({ value: c.name, label: c.unit ? `${c.name} (${c.unit})` : c.name })),
                // A column the tables found now lack stays visible, so it can be changed.
                ...(sourceKey && !table.columns.some((c) => c.name === sourceKey) ? [{ value: sourceKey, label: `${sourceKey} (missing)` }] : []),
              ]}
            />
          ) : (
            <Input className="h-8 w-44 font-mono" placeholder="length_um" aria-label="Column" {...register(`${name}.sourceKey`)} />
          ))}
        {source === ReadoutSource.Attribute &&
          (attributes.length ? (
            <Choose name={`${name}.sourceKey`} options={attributes.map((key) => ({ value: key, label: key }))} />
          ) : (
            <Input className="h-8 w-40 font-mono" placeholder="weight" aria-label="Attribute" {...register(`${name}.sourceKey`)} />
          ))}
        {source !== ReadoutSource.Marks && (
          <>
            {!(fromTable && table?.instance) && (
              <Choose
                name={`${name}.aggregate`}
                className="h-8 w-36"
                options={Object.values(ReadoutAggregate)
                  .filter((value) => value !== ReadoutAggregate.Count || source === ReadoutSource.Scalar || fromTable)
                  .filter((value) => value !== ReadoutAggregate.Latest || !fromTable)
                  .map((value) => ({ value, label: AGGREGATE_LABELS[value] }))}
              />
            )}
            <Input className="h-8 w-20" placeholder="unit" aria-label="Unit" {...register(`${name}.unit`)} />
          </>
        )}
        <span className="text-xs text-muted-foreground">plausible</span>
        <Input className="h-8 w-20" placeholder="min" inputMode="decimal" aria-label="Plausible minimum" {...register(`${name}.min`)} />
        <span className="text-xs text-muted-foreground">to</span>
        <Input className="h-8 w-20" placeholder="max" inputMode="decimal" aria-label="Plausible maximum" {...register(`${name}.max`)} />
      </div>
      {protocols && source === ReadoutSource.Scalar && !inside && (
        <GraphQLSearchField
          name={`${name}.protocol`}
          label="Only from measurements following"
          description="Optional: data recorded by measurements of this protocol, and what was derived from it."
          searchQuery={searchProtocols}
        />
      )}
    </div>
  );
};

/** The measures of a readout (or a kind's defaults), one editable row each. */
export const MeasureRows = ({
  features,
  attributes = [],
  protocols = true,
  table,
}: {
  features: FeatureChoice[];
  attributes?: string[];
  /** Whether a measure may name a protocol: a project's readout, not a kind's default. */
  protocols?: boolean;
  /** What a TABLE column can read; none offers no TABLE source (the rows have no path). */
  table?: TableColumns;
}) => {
  const { control } = useFormContext<Values>();
  const { fields, append, remove } = useFieldArray({ control, name: "measures" });
  return (
    <div className="grid gap-3">
      {fields.map((field, index) => (
        <MeasureRowEditor
          key={field.id}
          index={index}
          features={features}
          attributes={attributes}
          protocols={protocols}
          table={table}
          onRemove={() => remove(index)}
        />
      ))}
      <Button type="button" variant="outline" size="sm" className="justify-self-start" onClick={() => append(blankMeasure())}>
        <Plus className="mr-1 h-3 w-3" /> Add measure
      </Button>
    </div>
  );
};
