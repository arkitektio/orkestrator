import { Button } from "@/core/ui/button";
import { Input } from "@/core/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/core/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/core/ui/select";
import { useDebounce } from "@/core/util/hooks/use-debounce";
import { cn } from "@/core/util/utils";
import { ChevronRight, Hash, MoreHorizontal, Plus, Tag, X } from "lucide-react";
import { type ReactNode, useMemo, useState } from "react";
import { Controller, useFieldArray, useFormContext, useWatch } from "react-hook-form";
import { ReadoutAggregate, ReadoutSource, ReadoutWithin, type ReadoutPathInput, useReadoutValuesQuery } from "../../api/graphql";
import { featureLabel, GENERAL_FEATURE } from "../entity/features";
import { AGGREGATE_LABELS, blankMeasure, measureKeyOf, type MeasureRow, pathInputOf, type PathRow, samePath } from "../entity/readouts";
import type { StepOptions } from "../lineage/derivedPath";
import { KIND_LABEL } from "../lineage/lineageGraph";
import { PathEditor } from "../lineage/PathEditor";

type Feature = { key: string; label?: string | null; general?: boolean };
type Values = { slot: string; path: PathRow; measures: MeasureRow[] };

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
  values: { source: ReadoutSource; key: string; unit?: string | null; members: number; low?: number | null; high?: number | null }[];
  lookedAt: number;
  loading: boolean;
}) => {
  const { setValue, getValues } = useFormContext<Values>();
  const name = `measures.${index}` as const;
  const [source, sourceKey] = useWatch<Values>({ name: [`${name}.source`, `${name}.sourceKey`] }) as [ReadoutSource, string];
  const [open, setOpen] = useState(false);
  const picked = sourceKey ? values.find((v) => v.source === source && v.key === sourceKey) : undefined;
  const choose = (value: (typeof values)[number]) => {
    const row = getValues(name);
    setValue(`${name}.source`, value.source, { shouldDirty: true });
    setValue(`${name}.sourceKey`, value.key, { shouldDirty: true });
    if (!row.label.trim()) setValue(`${name}.label`, labelOf(value.key), { shouldDirty: true });
    if (!row.key.trim()) setValue(`${name}.key`, measureKeyOf(labelOf(value.key)), { shouldDirty: true });
    // A member-level table column makes many rows one: a mean, until someone says otherwise.
    if (value.source === ReadoutSource.Table && row.aggregate === ReadoutAggregate.Latest) {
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
            key={`${value.source}:${value.key}`}
            type="button"
            className={cn(
              "flex items-center justify-between gap-3 rounded px-2 py-1 text-left text-xs hover:bg-accent",
              value.source === source && value.key === sourceKey && "bg-accent",
            )}
            onClick={() => choose(value)}
          >
            <span className="truncate font-mono">{value.key}</span>
            <span className="shrink-0 text-muted-foreground">
              {[range(value.low, value.high), value.unit].filter(Boolean).join(" ")}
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
          {source === ReadoutSource.Table ? <Hash className="h-3 w-3" /> : <Tag className="h-3 w-3" />}
          <span className="truncate font-mono">{sourceKey || "pick a value"}</span>
          {sourceKey && !picked && !loading && <span className="text-destructive">(not found here)</span>}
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
        </div>
      </PopoverContent>
    </Popover>
  );
};

/** The rest of a column, out of the way: its key, unit, how many values make one, the plausible range. */
const More = ({ index, aggregates }: { index: number; aggregates: ReadoutAggregate[] }) => {
  const { register, control } = useFormContext<Values>();
  const name = `measures.${index}` as const;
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

/** A column that lies down a path: its data, the steps, and the value found at the end. */
const usePathColumn = (index: number, project: string, features: Feature[]) => {
  const { control, setValue } = useFormContext<Values>();
  const name = `measures.${index}` as const;
  const [rowPath, slot] = useWatch<Values>({ name: ["path", "slot"] }) as [PathRow, string];
  const [path, source] = useWatch<Values>({ name: [`${name}.path`, `${name}.source`] }) as [PathRow, ReadoutSource];
  const input: ReadoutPathInput = useMemo(() => pathInputOf(path), [path]);
  const settled = useDebounce(JSON.stringify(input), 300);
  const { data, previousData, loading } = useReadoutValuesQuery({
    variables: { project, slot: slot === "__first__" ? undefined : slot, path: JSON.parse(settled) as ReadoutPathInput },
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
        <Pill>
          its data measuring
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
  if (source === ReadoutSource.Marks || within === ReadoutWithin.Inside || !hasPath) {
    // Read as it was set up on the project page; a path column says it plainer.
    return head(
      [],
      <div className="flex flex-wrap items-center gap-1.5 text-sm">
        <Pill dashed>
          {source === ReadoutSource.Marks
            ? `how many places mark its ${feature}`
            : within === ReadoutWithin.Inside
              ? `inside its data, of ${feature}`
              : `${source.toLowerCase()} about its ${feature}`}
        </Pill>
      </div>,
    );
  }
  return <PathColumnShell index={index} project={project} features={features} head={head} />;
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
