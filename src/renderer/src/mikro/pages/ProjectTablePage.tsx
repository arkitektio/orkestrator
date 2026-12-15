import { GraphQLSearchField } from "@/core/forms/GraphQLSearchField";
import { asDetailQueryRoute } from "@/core/layout/routes/DetailQueryRoute";
import { Sidebars } from "@/core/layout/Sidebars";
import { MikroEntity, MikroProject } from "@/core/linkers";
import { reportError } from "@/core/notify/reportError";
import { Button } from "@/core/ui/button";
import { ErrorNote } from "@/core/ui/error-note";
import { Form } from "@/core/ui/form";
import { PageAction } from "@/core/ui/page-action";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/core/ui/select";
import { useDebounce } from "@/core/util/hooks/use-debounce";
import { cn } from "@/core/util/utils";
import { AttributeServiceProvider } from "@/mikro/lib/attributes/AttributeServiceProvider";
import { Check, ChevronRight, Columns3, Rows3, Table2, X } from "lucide-react";
import { type ReactNode, useMemo, useState } from "react";
import { Controller, useForm, type UseFormReturn, useWatch } from "react-hook-form";
import { useNavigate } from "react-router-dom";
import {
  LineageNodeKind,
  type ProjectReadoutsQuery,
  type ReadoutCandidateFragment,
  type ReadoutDraftInput,
  ReadoutGrain,
  type ReadoutMeasureFragment,
  ReadoutPick,
  ReadoutSource,
  useProjectReadoutsQuery,
  useProtocolOptionsLazyQuery,
  useReadoutTableQuery,
  useSetProjectReadoutMutation,
} from "../api/graphql";
import { MeasureRows } from "../components/entity/MeasureRows";
import {
  AGGREGATE_LABELS,
  attributesOf,
  blankPath,
  featuresOf,
  filledRows,
  FIRST_SLOT,
  inputOf,
  kindsOf,
  type MeasureRow,
  pathInputOf,
  type PathRow,
  pathRowOf,
  PICK_LABELS,
  rowOf,
} from "../components/entity/readouts";
import { featureLabel, GENERAL_FEATURE } from "../components/entity/features";
import { IconTile, OBJECT_ICON } from "../components/knowledge/icons";
import { ObjectHeader, PageBody } from "../components/knowledge/ObjectHeader";
import { Chip, None, Panel, When } from "../components/knowledge/parts";
import { RegistryTable } from "../components/knowledge/RegistryTable";
import type { PathStep, StepOptions } from "../components/lineage/derivedPath";
import { KIND_LABEL } from "../components/lineage/lineageGraph";
import { PathEditor } from "../components/lineage/PathEditor";
import { cellShown, ReadoutCellValue, RowWarnings, type ShownRow, useShownRows } from "../components/project/readoutCells";
import { MIKRO_HELP } from "../help";
import { MikroArrayDataset, MikroEvent, MikroTableDataset } from "../linkers";

type Project = NonNullable<ProjectReadoutsQuery["project"]>;
type Values = { slot: string; path: PathRow; measures: MeasureRow[] };
type Picked = { entity: string; index: number; measure: string | null };

const PREVIEW_ROWS = 50;

/** Whether the rules need a path: a step, or a column reading the table it ends at. */
const usesPath = (values: Values) =>
  values.path.steps.length > 0 || values.measures.some((m) => m.source === ReadoutSource.Table);

/** The draft the server previews, or why the rules can't be sent yet. */
const draftOf = (values: Values): { draft?: ReadoutDraftInput; problem?: string } => {
  try {
    return {
      draft: {
        slot: values.slot === FIRST_SLOT ? undefined : values.slot,
        measures: filledRows(values.measures).map(inputOf),
        path: usesPath(values) ? pathInputOf(values.path) : undefined,
      },
    };
  } catch (error) {
    return { problem: error instanceof Error ? error.message : String(error) };
  }
};

const isTableStep = (step: PathStep | undefined) => step?.kinds?.includes(LineageNodeKind.TableDataset) ?? false;

/** A node on a row's way down, linked where it has a page. */
const TrailNode = ({ node }: { node: ReadoutCandidateFragment["trail"][number] }) => {
  const object = { id: node.id };
  const label = node.name || KIND_LABEL[node.kind];
  if (node.kind === LineageNodeKind.Dataset) {
    return (
      <MikroArrayDataset.DetailLink object={object} className="hover:underline">
        {label}
      </MikroArrayDataset.DetailLink>
    );
  }
  if (node.kind === LineageNodeKind.TableDataset) {
    return (
      <MikroTableDataset.DetailLink object={object} className="hover:underline">
        {label}
      </MikroTableDataset.DetailLink>
    );
  }
  return <span>{label}</span>;
};

/**
 * Where a row's values come from: the way down its path and every table it ends at. A choice
 * here becomes part of the path (a step's app, which table to read), never an override of a cell.
 */
const Provenance = ({ shown, picked, form }: { shown: ShownRow[]; picked: Picked | null; form: UseFormReturn<Values> }) => {
  if (!picked) return <p className="text-xs text-muted-foreground">Click a row to see where its values come from.</p>;
  const at = shown.find((s) => s.row.entity.id === picked.entity && s.index === picked.index);
  if (!at) return <p className="text-xs text-muted-foreground">That row is gone from the preview.</p>;
  const row = at.row;
  const found = row.plan?.found;
  const path = form.getValues("path");
  const onlyApp = (app: string) => {
    const steps = [...path.steps];
    const last = steps[steps.length - 1];
    if (isTableStep(last)) steps[steps.length - 1] = { ...last, app };
    else steps.push({ kinds: [LineageNodeKind.TableDataset], app });
    form.setValue("path.steps", steps, { shouldDirty: true });
  };
  const pick = (value: ReadoutPick) => form.setValue("path.pick", value, { shouldDirty: true });

  return (
    <div className="grid gap-3 text-sm">
      <div>
        <div className="font-medium">
          {row.entity.name}
          {at.key != null && <span className="text-muted-foreground"> · instance {at.key}</span>}
        </div>
        {at.warnings.map((warning) => (
          <p key={warning} className="text-xs text-destructive">
            {warning}
          </p>
        ))}
      </div>
      {found && (
        <div className="grid gap-1">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">The way down</span>
          <ol className="grid gap-1 border-l-2 border-border pl-3 text-xs">
            {found.event && (
              <li>
                <MikroEvent.DetailLink object={found.event} className="hover:underline">
                  {found.event.name || "Measurement"}
                </MikroEvent.DetailLink>{" "}
                <When at={found.event.start} />
              </li>
            )}
            {found.trail.map((node, index) => (
              <li key={`${node.kind}:${node.id}`} className="flex items-center gap-1">
                <span className="text-muted-foreground">{index === 0 ? "measured" : index === found.trail.length - 1 ? "read" : "then"}</span>
                <TrailNode node={node} />
                <span className="text-muted-foreground">({KIND_LABEL[node.kind]})</span>
              </li>
            ))}
          </ol>
        </div>
      )}
      <div className="grid gap-1">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          Tables the path ends at ({row.candidates.length})
        </span>
        {row.candidates.length === 0 && <span className="text-xs text-muted-foreground">None: change a step, or check its data.</span>}
        {row.candidates.map((candidate) => {
          const app = candidate.table.creatorClient?.app ?? null;
          const version = candidate.table.creatorClient?.version ?? null;
          const reading = found?.table.id === candidate.table.id;
          return (
            <div key={candidate.table.id} className={cn("grid gap-1 rounded-md border p-2", reading && "border-primary")}>
              <div className="flex items-center gap-2">
                <MikroTableDataset.DetailLink object={candidate.table} className="font-medium hover:underline">
                  {candidate.table.name}
                </MikroTableDataset.DetailLink>
                {reading && <Chip>read</Chip>}
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                {app ? `${app}${version ? ` ${version}` : ""}` : "made by hand"} · <When at={candidate.table.createdAt} />
              </div>
              {app && row.candidates.length > 1 && (
                <Button type="button" size="sm" variant="outline" className="h-6 justify-self-start text-xs" onClick={() => onlyApp(app)}>
                  End at tables made with {app}
                </Button>
              )}
            </div>
          );
        })}
        {row.candidates.length > 1 && (
          <div className="flex flex-wrap gap-1 pt-1">
            <Button type="button" size="sm" variant="ghost" className="h-6 text-xs" onClick={() => pick(ReadoutPick.Latest)}>
              Always read the newest
            </Button>
            <Button type="button" size="sm" variant="ghost" className="h-6 text-xs" onClick={() => pick(ReadoutPick.First)}>
              Always read the oldest
            </Button>
          </div>
        )}
      </div>
      <p className="text-xs text-muted-foreground">Each choice changes the path, so it holds for every row.</p>
    </div>
  );
};

const ColumnHeader = ({ measure, instances }: { measure: ReadoutMeasureFragment; instances: boolean }) => (
  <span
    title={
      measure.source === ReadoutSource.Table
        ? `${instances ? "" : `${AGGREGATE_LABELS[measure.aggregate]} of `}column ${measure.sourceKey} of the table the path ends at`
        : measure.feature
    }
  >
    {measure.label || measure.key}
    {measure.unit && <span className="normal-case"> ({measure.unit})</span>}
  </span>
);

const Pill = ({ children, dashed }: { children: ReactNode; dashed?: boolean }) => (
  <span
    className={cn(
      "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs",
      dashed ? "border-dashed text-muted-foreground" : "bg-background",
    )}
  >
    {children}
  </span>
);

/** The row rule: each member, its measured data, the steps down, and what a row is. */
const RowRule = ({
  form,
  project,
  features,
  options,
}: {
  form: UseFormReturn<Values>;
  project: Project;
  features: { key: string; label?: string | null; general?: boolean }[];
  options: StepOptions;
}) => {
  const [searchProtocols] = useProtocolOptionsLazyQuery();
  const steps = useWatch({ control: form.control, name: "path.steps" });
  const last = steps[steps.length - 1];
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center gap-1.5 text-sm">
        <Pill>
          Each member
          {project.layout.length > 1 && (
            <>
              {" "}
              of
              <Controller
                control={form.control}
                name="slot"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger className="h-6 w-36 border-0 px-1 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {project.layout.map((s) => (
                        <SelectItem key={s.key} value={s.key}>
                          {s.label || s.key}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </>
          )}
        </Pill>
        <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
        <Pill>
          the data measuring its
          <Controller
            control={form.control}
            name="path.feature"
            render={({ field }) => (
              <Select value={field.value} onValueChange={field.onChange}>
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
            )}
          />
        </Pill>
        <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
        <Controller
          control={form.control}
          name="path.steps"
          render={({ field }) => <PathEditor rootName="its data" steps={field.value} options={options} onChange={field.onChange} />}
        />
        {!isTableStep(last) && (
          <>
            <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
            <Pill dashed>
              <Table2 className="h-3 w-3" /> {steps.length === 0 ? "a table measured, or keyed by it" : "a table it is, or its labels key"}
            </Pill>
          </>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-4 text-sm">
        <span className="flex items-center gap-2">
          <span className="text-muted-foreground">One row per</span>
          <Controller
            control={form.control}
            name="path.grain"
            render={({ field }) => (
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger className="h-8 w-44">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ReadoutGrain.Member}>member</SelectItem>
                  <SelectItem value={ReadoutGrain.Instance}>row of that table</SelectItem>
                </SelectContent>
              </Select>
            )}
          />
        </span>
        <span className="flex items-center gap-2">
          <span className="text-muted-foreground">When it ends at several tables,</span>
          <Controller
            control={form.control}
            name="path.pick"
            render={({ field }) => (
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger className="h-8 w-48">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.values(ReadoutPick).map((value) => (
                    <SelectItem key={value} value={value}>
                      {PICK_LABELS[value]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
        </span>
      </div>
      <div className="max-w-md">
        <GraphQLSearchField
          name="path.protocol"
          label="Only data from measurements following"
          description="Optional: the protocol its measured data was recorded by."
          searchQuery={searchProtocols}
        />
      </div>
    </div>
  );
};

const Builder = ({ project }: { project: Project }) => {
  const navigate = useNavigate();
  const back = () => navigate(MikroProject.linkBuilder(project.id));
  const current = project.readout;
  const startSlot = current?.slot ?? project.layout[0]?.key ?? FIRST_SLOT;
  const startKinds = kindsOf(project, startSlot);
  const form = useForm<Values>({
    defaultValues: {
      slot: startSlot,
      path: current?.path ? pathRowOf(current.path) : blankPath(featuresOf(startKinds)[0]?.key),
      measures: current ? current.measures.map(rowOf) : [],
    },
  });
  const values = useWatch({ control: form.control }) as Values;
  const kinds = useMemo(() => kindsOf(project, values.slot), [project, values.slot]);
  const features = useMemo(() => featuresOf(kinds), [kinds]);
  const attributes = useMemo(() => attributesOf(kinds), [kinds]);

  // Every change is a new draft; the server resolves the path, the browser reads the tables.
  const { draft, problem } = useMemo(() => draftOf(values), [values]);
  const settled = useDebounce(JSON.stringify(draft ?? null), 400);
  const sent = useMemo(() => JSON.parse(settled) as ReadoutDraftInput | null, [settled]);
  const { data, previousData, error, loading } = useReadoutTableQuery({
    variables: { project: project.id, draft: sent ?? undefined, limit: PREVIEW_ROWS },
    skip: !sent,
    fetchPolicy: "network-only",
  });
  const table = (data ?? previousData)?.readoutTable;
  const shown = useShownRows(table?.rows ?? []);
  const [picked, setPicked] = useState<Picked | null>(null);
  const instances = values.path.grain === ReadoutGrain.Instance;

  const options: StepOptions = useMemo(
    () => ({
      apps: (table?.options?.apps ?? []).map((app) => ({ value: app, label: app })),
      actions: [],
      kinds: (table?.options?.kinds ?? []).map((kind) => ({ value: kind, label: KIND_LABEL[kind] ?? kind })),
    }),
    [table?.options],
  );
  // The columns a TABLE column can read: every table the preview's rows end at.
  const tableColumns = useMemo(() => {
    const seen = new Map<string, { name: string; unit?: string | null }>();
    for (const row of table?.rows ?? []) {
      for (const candidate of row.candidates) {
        for (const column of candidate.table.columns) if (!seen.has(column.name)) seen.set(column.name, column);
      }
    }
    return [...seen.values()];
  }, [table?.rows]);

  const [setReadout] = useSetProjectReadoutMutation({ refetchQueries: ["ProjectReadouts", "ReadoutTable"] });
  const [saving, setSaving] = useState(false);
  const save = async () => {
    const made = draftOf(form.getValues());
    if (!made.draft) {
      reportError(new Error(made.problem), "Couldn't save the table");
      return;
    }
    setSaving(true);
    try {
      await setReadout({ variables: { input: { project: project.id, ...made.draft } } });
      back();
    } catch (failure) {
      reportError(failure, "Couldn't save the table");
    } finally {
      setSaving(false);
    }
  };

  const anyGroups = table?.rows.some((row) => row.groups.length > 0) ?? false;
  const select = (s: ShownRow, measure: string | null) => setPicked({ entity: s.row.entity.id, index: s.index, measure });
  const isPicked = (s: ShownRow) => picked?.entity === s.row.entity.id && picked.index === s.index;

  return (
    <MikroProject.ModelPage
      object={project}
      title={`Table · ${project.name}`}
      help={MIKRO_HELP.projectTable}
      crumbs={{ [project.id]: project.name }}
      pageActions={
        <>
          <PageAction alwaysShow size="sm" icon={<X className="h-4 w-4" />} onClick={back}>
            Cancel
          </PageAction>
          {project.owned && (
            <PageAction alwaysShow size="sm" icon={<Check className="h-4 w-4" />} onClick={() => void save()} disabled={saving}>
              {saving ? "Saving…" : `Save as v${(current?.version ?? 0) + 1}`}
            </PageAction>
          )}
        </>
      }
      additionalSidebars={
        <Sidebars.Tab label="Where it comes from">
          <div className="overflow-y-auto p-4">
            <Provenance shown={shown} picked={picked} form={form} />
          </div>
        </Sidebars.Tab>
      }
      defaultSidebar="Where it comes from"
      sidebarKey="ProjectTable"
    >
      <Form {...form}>
        <PageBody>
          <ObjectHeader
            tile={<IconTile icon={OBJECT_ICON.project} size="lg" />}
            title={`Table of ${project.name}`}
            meta="Rows follow a path down each member's data, as the lineage page walks it; columns read what the path ends at. Values are worked out whenever the table is read; saving keeps the rules, as a new version."
          />
          <Panel
            title={
              <span className="flex items-center gap-1.5">
                <Rows3 className="size-3.5" />
                Rows
              </span>
            }
          >
            <RowRule form={form} project={project} features={features} options={options} />
          </Panel>
          <Panel
            title={
              <span className="flex items-center gap-1.5">
                <Columns3 className="size-3.5" />
                Columns
              </span>
            }
          >
            <MeasureRows features={features} attributes={attributes} table={{ columns: tableColumns, instance: instances }} />
          </Panel>
          <Panel title="Table" count={table?.total} flush>
            {problem && <p className="px-3 py-2 text-sm text-destructive">{problem}</p>}
            <ErrorNote error={error} title="The server refuses these rules" />
            {!table ? (
              <p className="p-3 text-sm text-muted-foreground">{loading ? "Reading…" : "Nothing to read yet."}</p>
            ) : table.withheld ? (
              <p className="p-3 text-sm text-muted-foreground">You are blind to this project, so its values stay hidden.</p>
            ) : (
              <>
                <RegistryTable
                  rows={shown}
                  rowKey={(s) => `${s.row.entity.id}:${s.index}`}
                  empty="No members to read."
                  columns={[
                    {
                      key: "entity",
                      header: "Member",
                      cell: (s: ShownRow) => (
                        <button
                          type="button"
                          className={cn("-mx-1 inline-flex items-center gap-1.5 rounded px-1 text-left hover:bg-muted", isPicked(s) && "ring-2 ring-primary")}
                          onClick={() => select(s, null)}
                        >
                          <MikroEntity.DetailLink object={s.row.entity} className="hover:underline">
                            {s.row.entity.name}
                          </MikroEntity.DetailLink>
                          <RowWarnings shown={s} />
                        </button>
                      ),
                    },
                    ...(table.path?.grain === ReadoutGrain.Instance
                      ? [{ key: "instance", header: "Instance", cell: (s: ShownRow) => s.key ?? <None /> }]
                      : []),
                    ...(anyGroups
                      ? [{ key: "groups", header: "Group", cell: (s: ShownRow) => (s.row.groups.length ? s.row.groups.join(", ") : <None />) }]
                      : []),
                    ...table.measures.map((measure) => ({
                      key: `m:${measure.key}`,
                      header: <ColumnHeader measure={measure} instances={table.path?.grain === ReadoutGrain.Instance} />,
                      cell: (s: ShownRow) => (
                        <button
                          type="button"
                          className={cn("-mx-1 rounded px-1 text-left hover:bg-muted", isPicked(s) && picked?.measure === measure.key && "ring-2 ring-primary")}
                          onClick={() => select(s, measure.key)}
                          title={cellShown(measure, s).warnings.join("; ") || undefined}
                        >
                          <ReadoutCellValue measure={measure} shown={s} />
                        </button>
                      ),
                    })),
                  ]}
                />
                {table.total > table.rows.length && (
                  <p className="px-3 py-2 text-xs text-muted-foreground">
                    The first {table.rows.length} of {table.total} members; an export writes them all.
                  </p>
                )}
              </>
            )}
          </Panel>
        </PageBody>
      </Form>
    </MikroProject.ModelPage>
  );
};

/**
 * A table built from a project: a row path (from each member's measured data, down its lineage,
 * to a table) and column rules. Previewed as a draft; saved as the project's next readout version.
 */
export const ProjectTablePage = asDetailQueryRoute(useProjectReadoutsQuery, ({ data }) => (
  <AttributeServiceProvider>
    <Builder project={data.project} />
  </AttributeServiceProvider>
));

export default ProjectTablePage;
