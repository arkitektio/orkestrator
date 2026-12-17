import { GraphQLSearchField } from "@/core/forms/GraphQLSearchField";
import { Button } from "@/core/ui/button";
import { Input } from "@/core/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/core/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/core/ui/select";
import { useDebounce } from "@/core/util/hooks/use-debounce";
import { cn } from "@/core/util/utils";
import { ChevronRight, Hash, MoreHorizontal, Plus, Tag, X } from "lucide-react";
import { type ReactNode, useMemo, useState } from "react";
import { Controller, useFieldArray, useFormContext, useWatch } from "react-hook-form";
import {
  Origin,
  ReadoutAggregate,
  type ReadoutPathInput,
  ReadoutSource,
  type ReadoutValuesQuery,
  ReadoutWithin,
  useEntityKindOptionsLazyQuery,
  useKindFeaturesQuery,
  useReadoutValuesQuery,
} from "../../api/graphql";
import { featureLabel, GENERAL_FEATURE } from "../entity/features";
import {
  acceptsFor,
  AGGREGATE_LABELS,
  blankMeasure,
  measureKeyOf,
  type MeasureRow,
  originAsked,
  pathInputOf,
  type PathRow,
  readsValue,
  samePath,
  variantsOf,
  withOrigin,
} from "../entity/readouts";
import { ORIGIN_LABEL, type StepOptions } from "../lineage/derivedPath";
import { KIND_LABEL } from "../lineage/lineageGraph";
import { PathEditor } from "../lineage/PathEditor";

type Feature = { key: string; label?: string | null; general?: boolean };
type Values = { slot: string; path: PathRow; measures: MeasureRow[]; computedOnly: boolean };

const Pill = ({ children, dashed, className }: { children: ReactNode; dashed?: boolean; className?: string }) => (
  <span
    className={cn(
      "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs",
      dashed ? "border-dashed text-muted-foreground" : "bg-background",
      className,
    )}
  >
    {children}
  </span>
);

const Arrow = () => <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />;

/** `ais_suite/ais_length` → `ais length`: a column's name until someone gives it one. */
const labelOf = (key: string): string => {
  const last = key.split("/").pop() ?? key;
  const words = last.replace(/[_-]+/g, " ").trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
};

const range = (low?: number | null, high?: number | null): string | null => {
  if (low == null || high == null) return null;
  const f = (n: number) => (Number.isInteger(n) ? String(n) : n.toPrecision(3).replace(/\.?0+$/, ""));
  return low === high ? f(low) : `${f(low)}–${f(high)}`;
};

/** The last pill of a column: the values found where its path ends, to pick one. */
const ValuePicker = ({
  index,
  values,
  lookedAt,
  loading,
}: {
  index: number;
  values: ReadoutValuesQuery["readoutValues"]["values"];
  lookedAt: number;
  loading: boolean;
}) => {
  const { setValue, getValues } = useFormContext<Values>();
  const name = `measures.${index}` as const;
  const [source, sourceKey, accepts] = useWatch<Values>({ name: [`${name}.source`, `${name}.sourceKey`, `${name}.accepts`] }) as [
    ReadoutSource,
    string,
    MeasureRow["accepts"],
  ];
  const reads = { source, sourceKey, accepts };
  const origin = originAsked(reads);
  const others = variantsOf(reads).length - 1;
  const [open, setOpen] = useState(false);
  const counting = source === ReadoutSource.Marks;
  const shownKey = counting ? "how many" : sourceKey;
  const picked = counting || sourceKey ? values.find((v) => readsValue(reads, v)) : undefined;
  const choose = (value: (typeof values)[number]) => {
    const row = getValues(name);
    const label = value.source === ReadoutSource.Marks ? `${row.feature} count` : labelOf(value.key);
    setValue(`${name}.source`, value.source, { shouldDirty: true });
    setValue(`${name}.sourceKey`, value.key, { shouldDirty: true });
    setValue(`${name}.accepts`, acceptsFor(value, values), { shouldDirty: true });
    if (!row.label.trim()) setValue(`${name}.label`, label, { shouldDirty: true });
    if (!row.key.trim()) setValue(`${name}.key`, measureKeyOf(label), { shouldDirty: true });
    // A table read one value per member makes its many rows one: a mean, until someone says otherwise.
    const rowByRow = value.source === ReadoutSource.Table && samePath(row.path, getValues("path"));
    if (value.source === ReadoutSource.Table && !rowByRow && [ReadoutAggregate.Only, ReadoutAggregate.Latest].includes(row.aggregate)) {
      setValue(`${name}.aggregate`, ReadoutAggregate.Mean, { shouldDirty: true });
    }
    setOpen(false);
  };
  const group = (wanted: ReadoutSource, title: string) => {
    const shown = values.filter((v) => v.source === wanted);
    if (shown.length === 0) return null;
    return (
      <div className="grid gap-0.5">
        <span className="px-2 pt-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{title}</span>
        {shown.map((value) => (
          <button
            key={`${value.source}:${value.key}:${value.unit ?? ""}:${value.origin ?? ""}`}
            type="button"
            className={cn(
              "flex items-center justify-between gap-3 rounded px-2 py-1 text-left text-xs hover:bg-accent",
              readsValue(reads, value) && "bg-accent",
            )}
            onClick={() => choose(value)}
          >
            <span className="truncate font-mono">{value.source === ReadoutSource.Marks ? "how many" : value.key}</span>
            <span className="shrink-0 text-muted-foreground">
              {[range(value.low, value.high), value.unit].filter(Boolean).join(" ")}
              {value.origin && ` · ${ORIGIN_LABEL[value.origin].toLowerCase()}`}
              {" · "}
              {value.members}/{lookedAt}
            </span>
          </button>
        ))}
      </div>
    );
  };
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            "inline-flex h-8 max-w-[20rem] items-center gap-1.5 rounded-full border px-3 text-xs transition-colors hover:bg-accent",
            sourceKey ? "border-primary bg-background" : "border-dashed text-muted-foreground",
          )}
        >
          {source === ReadoutSource.Scalar ? <Tag className="h-3 w-3" /> : <Hash className="h-3 w-3" />}
          <span className="truncate font-mono">{shownKey || "pick a value"}</span>
          {origin && <span className="shrink-0 text-muted-foreground">{ORIGIN_LABEL[origin].toLowerCase()}</span>}
          {others > 0 && <span className="shrink-0 text-muted-foreground">+{others} more</span>}
          {shownKey && !picked && !loading && <span className="text-destructive">(not found here)</span>}
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-96 p-2">
        <div className="grid max-h-80 gap-2 overflow-y-auto">
          {loading && values.length === 0 && <p className="px-2 py-1 text-xs text-muted-foreground">Looking…</p>}
          {!loading && values.length === 0 && (
            <p className="px-2 py-1 text-xs text-muted-foreground">Nothing found here for these members: add a step, or change one.</p>
          )}
          {group(ReadoutSource.Scalar, "Values")}
          {group(ReadoutSource.Table, "Table columns")}
          {group(ReadoutSource.Marks, "Count")}
        </div>
      </PopoverContent>
    </Popover>
  );
};

const EITHER = "EITHER";

/** The rest of a column, out of the way: its key, unit, how many values make one, who says so, the plausible range. */
const More = ({ index, aggregates }: { index: number; aggregates: ReadoutAggregate[] }) => {
  const { register, control, setValue } = useFormContext<Values>();
  const name = `measures.${index}` as const;
  const [source, sourceKey, accepts] = useWatch<Values>({ name: [`${name}.source`, `${name}.sourceKey`, `${name}.accepts`] }) as [
    ReadoutSource,
    string,
    MeasureRow["accepts"],
  ];
  const reads = { source, sourceKey, accepts };
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button type="button" variant="ghost" size="icon" className="h-8 w-8" aria-label="More">
          <MoreHorizontal className="h-4 w-4" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="grid w-72 gap-2 p-3 text-xs">
        <label className="grid gap-1">
          <span className="text-muted-foreground">Key (in exports)</span>
          <Input className="h-8 font-mono" placeholder="ais_length" {...register(`${name}.key`)} />
        </label>
        <label className="grid gap-1">
          <span className="text-muted-foreground">Give it in</span>
          <Input className="h-8" placeholder="as found (µm, ms…)" {...register(`${name}.unit`)} />
        </label>
        {aggregates.length > 0 && (
          <label className="grid gap-1">
            <span className="text-muted-foreground">When a member has several</span>
            <Controller
              control={control}
              name={`${name}.aggregate`}
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger className="h-8">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {aggregates.map((value) => (
                      <SelectItem key={value} value={value}>
                        {value === ReadoutAggregate.Only ? "read none, and say so" : AGGREGATE_LABELS[value]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
          </label>
        )}
        {source === ReadoutSource.Scalar && sourceKey && (
          <label className="grid gap-1">
            <span className="text-muted-foreground">Who says so</span>
            <Select
              value={originAsked(reads) ?? EITHER}
              onValueChange={(next) =>
                setValue(`${name}.accepts`, withOrigin(reads, next === EITHER ? null : (next as Origin)), { shouldDirty: true })
              }
            >
              <SelectTrigger className="h-8">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={EITHER}>Computed or judged</SelectItem>
                {[Origin.Computed, Origin.Judged].map((value) => (
                  <SelectItem key={value} value={value}>
                    {ORIGIN_LABEL[value]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </label>
        )}
        <div className="grid gap-1">
          <span className="text-muted-foreground">Plausible from … to (warns outside)</span>
          <div className="flex items-center gap-1">
            <Input className="h-8" placeholder="min" inputMode="decimal" {...register(`${name}.min`)} />
            <span>–</span>
            <Input className="h-8" placeholder="max" inputMode="decimal" {...register(`${name}.max`)} />
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
};

const SCALAR_AGGREGATES = Object.values(ReadoutAggregate);
const TABLE_AGGREGATES = SCALAR_AGGREGATES.filter((a) => a !== ReadoutAggregate.Latest);

/** Where a column starts: the member's measured data (then steps down), or the shapes inside it that are a kind's feature. */
const StartPicker = ({ index, inside }: { index: number; inside: boolean }) => {
  const { setValue, getValues } = useFormContext<Values>();
  const name = `measures.${index}` as const;
  const change = (next: string) => {
    const row = getValues(name);
    const rows = getValues("path");
    const fresh = { source: ReadoutSource.Scalar, sourceKey: "", accepts: [], aggregate: ReadoutAggregate.Only };
    if (next === "INSIDE") {
      setValue(name, { ...row, ...fresh, within: ReadoutWithin.Inside, kind: null, feature: GENERAL_FEATURE, path: null }, { shouldDirty: true });
    } else {
      setValue(
        name,
        { ...row, ...fresh, within: ReadoutWithin.Self, kind: null, feature: rows.feature, path: { ...rows, steps: rows.steps.map((s) => ({ ...s })) } },
        { shouldDirty: true },
      );
    }
  };
  return (
    <Select value={inside ? "INSIDE" : "DATA"} onValueChange={change}>
      <SelectTrigger className="h-8 w-auto gap-1 rounded-full text-xs">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="DATA">its data</SelectItem>
        <SelectItem value="INSIDE">inside its data</SelectItem>
      </SelectContent>
    </Select>
  );
};

/** A column inside the member's data: the shapes that are a kind's feature, and a value of theirs. */
const useInsideColumn = (index: number, project: string) => {
  const name = `measures.${index}` as const;
  const [searchKinds] = useEntityKindOptionsLazyQuery();
  const [kind, feature, source, slot, computedOnly] = useWatch<Values>({
    name: [`${name}.kind`, `${name}.feature`, `${name}.source`, "slot", "computedOnly"],
  }) as [string | null, string, ReadoutSource, string, boolean];
  const { setValue } = useFormContext<Values>();
  const { data: kindData } = useKindFeaturesQuery({ variables: { id: kind ?? "" }, skip: !kind });
  const featuresOfKind = kindData?.entityKind.features ?? [];
  const { data, previousData, loading } = useReadoutValuesQuery({
    variables: { project, slot: slot === "__first__" ? undefined : slot, inside: { kind: kind ?? "", feature }, computedOnly },
    skip: !kind,
    fetchPolicy: "cache-and-network",
  });
  const got = (data ?? previousData)?.readoutValues;
  return {
    aggregates: source === ReadoutSource.Marks ? [] : SCALAR_AGGREGATES,
    line: (
      <div className="flex flex-wrap items-center gap-1.5 text-sm">
        <StartPicker index={index} inside />
        <Arrow />
        <Pill>
          the
          <div className="w-36">
            <GraphQLSearchField name={`${name}.kind`} label="" placeholder="a kind: Neuron" searchQuery={searchKinds} />
          </div>
          &apos;s
          <Select value={feature} onValueChange={(next) => setValue(`${name}.feature`, next, { shouldDirty: true })}>
            <SelectTrigger className="h-6 w-28 border-0 px-1 text-xs">
              <SelectValue placeholder="feature" />
            </SelectTrigger>
            <SelectContent>
              {featuresOfKind.map((f) => (
                <SelectItem key={f.key} value={f.key}>
                  {featureLabel({ key: f.key, label: f.label, general: f.general ?? f.key === GENERAL_FEATURE })}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          marked there
        </Pill>
        <Arrow />
        {kind ? (
          <ValuePicker index={index} values={got?.values ?? []} lookedAt={got?.lookedAt ?? 0} loading={loading} />
        ) : (
          <Pill dashed>pick a kind first</Pill>
        )}
      </div>
    ),
  };
};

/** A column that lies down a path: its data, the steps, and the value found at the end. */
const usePathColumn = (index: number, project: string, features: Feature[]) => {
  const { control, setValue } = useFormContext<Values>();
  const name = `measures.${index}` as const;
  const [rowPath, slot, computedOnly] = useWatch<Values>({ name: ["path", "slot", "computedOnly"] }) as [PathRow, string, boolean];
  const [path, source] = useWatch<Values>({ name: [`${name}.path`, `${name}.source`] }) as [PathRow, ReadoutSource];
  const input: ReadoutPathInput = useMemo(() => pathInputOf(path), [path]);
  const settled = useDebounce(JSON.stringify(input), 300);
  const { data, previousData, loading } = useReadoutValuesQuery({
    variables: { project, slot: slot === "__first__" ? undefined : slot, path: JSON.parse(settled) as ReadoutPathInput, computedOnly },
    fetchPolicy: "cache-and-network",
  });
  const got = (data ?? previousData)?.readoutValues;
  const options: StepOptions = useMemo(
    () => ({
      apps: (got?.options.apps ?? []).map((app) => ({ value: app, label: app })),
      actions: [],
      kinds: (got?.options.kinds ?? []).map((kind) => ({ value: kind, label: KIND_LABEL[kind] ?? kind })),
    }),
    [got?.options],
  );
  // Down the rows' own path a table's column is read row by row: nothing to make one of.
  const rowByRow = source === ReadoutSource.Table && samePath(path, rowPath);
  return {
    aggregates: rowByRow ? [] : source === ReadoutSource.Table ? TABLE_AGGREGATES : SCALAR_AGGREGATES,
    line: (
      <div className="flex flex-wrap items-center gap-1.5 text-sm">
        <StartPicker index={index} inside={false} />
        <Pill>
          measuring
          <Select value={path.feature} onValueChange={(feature) => setValue(`${name}.path`, { ...path, feature }, { shouldDirty: true })}>
            <SelectTrigger className="h-6 w-32 border-0 px-1 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {features.map((f) => (
                <SelectItem key={f.key} value={f.key}>
                  {featureLabel({ key: f.key, label: f.label, general: f.general ?? f.key === GENERAL_FEATURE })}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Pill>
        <Arrow />
        <Controller
          control={control}
          name={`${name}.path.steps`}
          render={({ field }) => <PathEditor rootName="its data" steps={field.value} options={options} onChange={field.onChange} />}
        />
        <Arrow />
        <ValuePicker index={index} values={got?.values ?? []} lookedAt={got?.lookedAt ?? 0} loading={loading} />
        {rowByRow && <span className="text-xs text-muted-foreground">row by row</span>}
      </div>
    ),
  };
};

/** One column: its name, where its value lies, and the rest behind "…". */
const Column = ({
  index,
  project,
  features,
  attributes,
  onRemove,
}: {
  index: number;
  project: string;
  features: Feature[];
  attributes: string[];
  onRemove: () => void;
}) => {
  const { register, control } = useFormContext<Values>();
  const name = `measures.${index}` as const;
  const [source, within, feature, hasPath] = useWatch<Values>({
    name: [`${name}.source`, `${name}.within`, `${name}.feature`, `${name}.path`],
  }) as [ReadoutSource, ReadoutWithin, string, PathRow | null];
  const head = (aggregates: ReadoutAggregate[], line: ReactNode) => (
    <div className="grid gap-2 border-b pb-3 last:border-b-0">
      <div className="flex items-center gap-2">
        <Input className="h-8 w-56 font-medium" placeholder="Column name" aria-label="Column name" {...register(`${name}.label`)} />
        <div className="ml-auto flex items-center">
          <More index={index} aggregates={aggregates} />
          <Button type="button" variant="ghost" size="icon" className="h-8 w-8" onClick={onRemove} aria-label="Remove column">
            <X className="h-4 w-4" />
          </Button>
        </div>
      </div>
      {line}
    </div>
  );
  if (source === ReadoutSource.Attribute) {
    return head(
      [],
      <div className="flex flex-wrap items-center gap-1.5 text-sm">
        <Pill>the member&apos;s attribute</Pill>
        <Arrow />
        <Controller
          control={control}
          name={`${name}.sourceKey`}
          render={({ field }) => (
            <Select value={field.value} onValueChange={field.onChange}>
              <SelectTrigger className="h-8 w-48 rounded-full text-xs">
                <SelectValue placeholder="pick an attribute" />
              </SelectTrigger>
              <SelectContent>
                {attributes.map((key) => (
                  <SelectItem key={key} value={key}>
                    {key}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        />
      </div>,
    );
  }
  if (within === ReadoutWithin.Inside) return <InsideColumnShell index={index} project={project} head={head} />;
  if (source === ReadoutSource.Marks || !hasPath) {
    // Read as it was set up on the project page; a path column says it plainer.
    return head(
      [],
      <div className="flex flex-wrap items-center gap-1.5 text-sm">
        <Pill dashed>
          {source === ReadoutSource.Marks ? `how many places mark its ${feature}` : `${source.toLowerCase()} about its ${feature}`}
        </Pill>
      </div>,
    );
  }
  return <PathColumnShell index={index} project={project} features={features} head={head} />;
};

const InsideColumnShell = ({
  index,
  project,
  head,
}: {
  index: number;
  project: string;
  head: (aggregates: ReadoutAggregate[], line: ReactNode) => ReactNode;
}) => {
  const { aggregates, line } = useInsideColumn(index, project);
  return <>{head(aggregates, line)}</>;
};

const PathColumnShell = ({
  index,
  project,
  features,
  head,
}: {
  index: number;
  project: string;
  features: Feature[];
  head: (aggregates: ReadoutAggregate[], line: ReactNode) => ReactNode;
}) => {
  const { aggregates, line } = usePathColumn(index, project, features);
  return <>{head(aggregates, line)}</>;
};

/**
 * The table's columns. Each is a path down from the member's measured data, as the rows are,
 * ending at a value found there: a scalar, or a table's column. A new one starts where the rows
 * end, so a column of the rows' table needs no step at all.
 */
export const ColumnRows = ({ project, features, attributes }: { project: string; features: Feature[]; attributes: string[] }) => {
  const { control, getValues } = useFormContext<Values>();
  const { fields, append, remove } = useFieldArray({ control, name: "measures" });
  const addPath = () => {
    const rows = getValues("path");
    append({ ...blankMeasure(), feature: rows.feature, path: { ...rows, steps: rows.steps.map((s) => ({ ...s })) } });
  };
  const addAttribute = () => append({ ...blankMeasure(), source: ReadoutSource.Attribute, sourceKey: attributes[0] ?? "" });
  return (
    <div className="grid gap-3">
      {fields.length === 0 && (
        <p className="text-sm text-muted-foreground">
          No columns yet. Add one: it starts where the rows end; step further down and pick a value found there.
        </p>
      )}
      {fields.map((field, index) => (
        <Column key={field.id} index={index} project={project} features={features} attributes={attributes} onRemove={() => remove(index)} />
      ))}
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" onClick={addPath}>
          <Plus className="mr-1 h-3 w-3" /> Column
        </Button>
        {attributes.length > 0 && (
          <Button type="button" variant="ghost" size="sm" onClick={addAttribute}>
            <Plus className="mr-1 h-3 w-3" /> Attribute
          </Button>
        )}
      </div>
    </div>
  );
};
