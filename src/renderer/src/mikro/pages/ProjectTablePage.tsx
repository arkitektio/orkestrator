import { asDetailQueryRoute } from "@/core/layout/routes/DetailQueryRoute";
import { Sidebars } from "@/core/layout/Sidebars";
import { MikroProject } from "@/core/linkers";
import { MikroEntity } from "@/core/linkers";
import { reportError } from "@/core/notify/reportError";
import { Button } from "@/core/ui/button";
import { ErrorNote } from "@/core/ui/error-note";
import { Form } from "@/core/ui/form";
import { PageAction } from "@/core/ui/page-action";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/core/ui/select";
import { useDebounce } from "@/core/util/hooks/use-debounce";
import { cn } from "@/core/util/utils";
import { AttributeServiceProvider } from "@/mikro/lib/attributes/AttributeServiceProvider";
import { Check, Columns3, Rows3, X } from "lucide-react";
import { useMemo, useState } from "react";
import { Controller, useForm, type UseFormReturn, useWatch } from "react-hook-form";
import { useNavigate } from "react-router-dom";
import {
  type ProjectReadoutsQuery,
  ReadoutPick,
  type ReadoutCandidateFragment,
  type ReadoutDraftInput,
  type ReadoutMeasureFragment,
  ReadoutSource,
  type ReadoutTableFragment,
  useProjectReadoutsQuery,
  useReadoutTableQuery,
  useSetProjectReadoutMutation,
} from "../api/graphql";
import { MikroArrayDataset, MikroEvent, MikroTableDataset } from "../linkers";
import { MeasureRows } from "../components/entity/MeasureRows";
import {
  AGGREGATE_LABELS,
  attributesOf,
  featuresOf,
  filledRows,
  findText,
  FIRST_SLOT,
  inputOf,
  kindsOf,
  type MeasureRow,
  measureKeyOf,
  rowOf,
} from "../components/entity/readouts";
import { IconTile, OBJECT_ICON } from "../components/knowledge/icons";
import { ObjectHeader, PageBody } from "../components/knowledge/ObjectHeader";
import { Chip, None, Panel, When } from "../components/knowledge/parts";
import { RegistryTable } from "../components/knowledge/RegistryTable";
import { cellShown, ReadoutCellValue, usePlannedCells } from "../components/project/readoutCells";
import { MIKRO_HELP } from "../help";

type Project = NonNullable<ProjectReadoutsQuery["project"]>;
type Values = { slot: string; measures: MeasureRow[] };
type Row = ReadoutTableFragment["rows"][number];
type Picked = { entity: string; measure: string };

const PREVIEW_ROWS = 50;

/** The draft the server previews, or why the rules can't be sent yet. */
const draftOf = (values: Values): { draft?: ReadoutDraftInput; problem?: string } => {
  try {
    return {
      draft: {
        slot: values.slot === FIRST_SLOT ? undefined : values.slot,
        measures: filledRows(values.measures).map(inputOf),
      },
    };
  } catch (error) {
    return { problem: error instanceof Error ? error.message : String(error) };
  }
};

const candidateApp = (candidate: ReadoutCandidateFragment) => candidate.table.creatorClient?.app ?? null;

/**
 * Where a cell's value comes from, and the tables it could have read. Every choice here
 * becomes a rule on its column (made with, named, which one), never an override of the cell.
 */
const Provenance = ({
  table,
  picked,
  form,
  planned,
}: {
  table: ReadoutTableFragment;
  picked: Picked | null;
  form: UseFormReturn<Values>;
  planned: ReturnType<typeof usePlannedCells>;
}) => {
  if (!picked) return <p className="text-xs text-muted-foreground">Click a cell to see where its value comes from.</p>;
  const row = table.rows.find((r) => r.entity.id === picked.entity);
  const cell = row?.cells.find((c) => c.measure === picked.measure);
  const measure = table.measures.find((m) => m.key === picked.measure);
  if (!row || !cell || !measure) return <p className="text-xs text-muted-foreground">That cell is gone from the preview.</p>;
  const index = form.getValues("measures").findIndex((m) => measureKeyOf(m.key || m.label) === measure.key);
  const rule = (patch: Partial<MeasureRow>) => {
    if (index < 0) return;
    for (const [field, value] of Object.entries(patch)) {
      form.setValue(`measures.${index}.${field as keyof MeasureRow}`, value as never, { shouldDirty: true });
    }
  };
  const shown = cellShown(cell, planned(cell));
  const found = cell.plan?.found;

  return (
    <div className="grid gap-3 text-sm">
      <div>
        <div className="font-medium">
          {row.entity.name} · {measure.label || measure.key}
        </div>
        <div className="text-2xl tabular-nums">{shown.pending ? "…" : (shown.text ?? <None />)}</div>
        {shown.warnings.map((warning) => (
          <p key={warning} className="text-xs text-destructive">
            {warning}
          </p>
        ))}
      </div>
      {measure.source !== ReadoutSource.Table ? (
        <p className="text-xs text-muted-foreground">
          {AGGREGATE_LABELS[measure.aggregate]} of {measure.sourceKey ?? measure.source.toLowerCase()} on {measure.feature}, worked out on the
          server{cell.count > 1 ? ` from ${cell.count} values` : ""}.
        </p>
      ) : (
        <>
          {found && cell.plan && (
            <ol className="grid gap-1 border-l-2 border-border pl-3 text-xs">
              <li>
                {found.event ? (
                  <MikroEvent.DetailLink object={found.event} className="hover:underline">
                    {found.event.name || "Measurement"}
                  </MikroEvent.DetailLink>
                ) : (
                  "Measured"
                )}{" "}
                {found.image && (
                  <>
                    as{" "}
                    <MikroArrayDataset.DetailLink object={found.image} className="hover:underline">
                      {found.image.name}
                    </MikroArrayDataset.DetailLink>
                  </>
                )}
              </li>
              {found.mask && (
                <li>
                  segmented into{" "}
                  <MikroArrayDataset.DetailLink object={found.mask} className="hover:underline">
                    {found.mask.name}
                  </MikroArrayDataset.DetailLink>
                </li>
              )}
              <li>
                measured in{" "}
                <MikroTableDataset.DetailLink object={found.table} className="hover:underline">
                  {found.table.name}
                </MikroTableDataset.DetailLink>
                , column <code>{cell.plan.column}</code>
                {cell.plan.factor !== 1 && <> × {cell.plan.factor}</>}
              </li>
            </ol>
          )}
          <div className="grid gap-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Tables under its data that match ({cell.candidates.length})
            </span>
            {cell.candidates.length === 0 && <span className="text-xs text-muted-foreground">{findText(measure)}: none.</span>}
            {cell.candidates.map((candidate) => {
              const app = candidateApp(candidate);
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
                    {candidate.mask && <span>· keyed by {candidate.mask.name}</span>}
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {app && (
                      <Button type="button" size="sm" variant="outline" className="h-6 text-xs" onClick={() => rule({ madeWithApp: app, madeWithVersion: version ?? "" })}>
                        Only {app}
                        {version ? ` ${version}` : ""} tables
                      </Button>
                    )}
                    <Button type="button" size="sm" variant="outline" className="h-6 text-xs" onClick={() => rule({ tableName: candidate.table.name })}>
                      Only tables named so
                    </Button>
                  </div>
                </div>
              );
            })}
            {cell.candidates.length > 1 && (
              <div className="flex flex-wrap gap-1 pt-1">
                <Button type="button" size="sm" variant="ghost" className="h-6 text-xs" onClick={() => rule({ pick: ReadoutPick.Latest })}>
                  Always read the newest
                </Button>
                <Button type="button" size="sm" variant="ghost" className="h-6 text-xs" onClick={() => rule({ pick: ReadoutPick.First })}>
                  Always read the oldest
                </Button>
              </div>
            )}
          </div>
          <p className="text-xs text-muted-foreground">Each choice becomes a rule on the column, for every row.</p>
        </>
      )}
    </div>
  );
};

const ColumnHeader = ({ measure }: { measure: ReadoutMeasureFragment }) => (
  <span title={measure.source === ReadoutSource.Table ? findText(measure) : measure.feature}>
    {measure.label || measure.key}
    {measure.unit && <span className="normal-case"> ({measure.unit})</span>}
  </span>
);

const Builder = ({ project }: { project: Project }) => {
  const navigate = useNavigate();
  const back = () => navigate(MikroProject.linkBuilder(project.id));
  const current = project.readout;
  const startSlot = current?.slot ?? project.layout[0]?.key ?? FIRST_SLOT;
  const form = useForm<Values>({
    defaultValues: { slot: startSlot, measures: current ? current.measures.map(rowOf) : [] },
  });
  const values = useWatch({ control: form.control }) as Values;
  const kinds = useMemo(() => kindsOf(project, values.slot), [project, values.slot]);
  const features = useMemo(() => featuresOf(kinds), [kinds]);
  const attributes = useMemo(() => attributesOf(kinds), [kinds]);

  // Every change is a new draft; the server resolves it, the browser reads the tables.
  const { draft, problem } = useMemo(() => draftOf(values), [values]);
  const settled = useDebounce(JSON.stringify(draft ?? null), 400);
  const sent = useMemo(() => JSON.parse(settled) as ReadoutDraftInput | null, [settled]);
  const { data, previousData, error, loading } = useReadoutTableQuery({
    variables: { project: project.id, draft: sent ?? undefined, limit: PREVIEW_ROWS },
    skip: !sent || sent.measures.length === 0,
    fetchPolicy: "network-only",
  });
  const table = (data ?? previousData)?.readoutTable;
  const planned = usePlannedCells(table?.rows ?? []);
  const [picked, setPicked] = useState<Picked | null>(null);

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
            {table && <Provenance table={table} picked={picked} form={form} planned={planned} />}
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
            meta="One row per member, one column per rule. Values are worked out whenever the table is read; saving keeps the rules, as a new version."
          />
          <Panel title={<span className="flex items-center gap-1.5"><Rows3 className="size-3.5" />Rows</span>}>
            <div className="flex items-center gap-2 text-sm">
              <span className="text-muted-foreground">One row per member</span>
              {project.layout.length > 1 && (
                <>
                  <span className="text-muted-foreground">of</span>
                  <Controller
                    control={form.control}
                    name="slot"
                    render={({ field }) => (
                      <Select value={field.value} onValueChange={field.onChange}>
                        <SelectTrigger className="h-8 w-48">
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
              {kinds.length > 0 && <span className="text-muted-foreground">({kinds.map((k) => k.label).join(", ")})</span>}
            </div>
          </Panel>
          <Panel title={<span className="flex items-center gap-1.5"><Columns3 className="size-3.5" />Columns</span>}>
            <MeasureRows features={features} attributes={attributes} />
          </Panel>
          <Panel title="Table" count={table?.total} flush>
            {problem && <p className="px-3 py-2 text-sm text-destructive">{problem}</p>}
            <ErrorNote error={error} title="The server refuses these rules" />
            {!table ? (
              <p className="p-3 text-sm text-muted-foreground">{loading ? "Reading…" : "Add a column to see the table."}</p>
            ) : table.withheld ? (
              <p className="p-3 text-sm text-muted-foreground">You are blind to this project, so its values stay hidden.</p>
            ) : (
              <>
                <RegistryTable
                  rows={table.rows}
                  rowKey={(row) => row.entity.id}
                  empty="No members to read."
                  columns={[
                    {
                      key: "entity",
                      header: "Member",
                      cell: (row: Row) => (
                        <MikroEntity.DetailLink object={row.entity} className="hover:underline">
                          {row.entity.name}
                        </MikroEntity.DetailLink>
                      ),
                    },
                    ...(anyGroups
                      ? [{ key: "groups", header: "Group", cell: (row: Row) => (row.groups.length ? row.groups.join(", ") : <None />) }]
                      : []),
                    ...table.measures.map((measure) => ({
                      key: `m:${measure.key}`,
                      header: <ColumnHeader measure={measure} />,
                      cell: (row: Row) => {
                        const cell = row.cells.find((c) => c.measure === measure.key);
                        const on = picked?.entity === row.entity.id && picked.measure === measure.key;
                        return (
                          <button
                            type="button"
                            className={cn("-mx-1 rounded px-1 text-left hover:bg-muted", on && "ring-2 ring-primary")}
                            onClick={() => setPicked({ entity: row.entity.id, measure: measure.key })}
                          >
                            <ReadoutCellValue cell={cell} planned={cell ? planned(cell) : null} aggregate={measure.aggregate} />
                          </button>
                        );
                      },
                    })),
                  ]}
                />
                {table.total > table.rows.length && (
                  <p className="px-3 py-2 text-xs text-muted-foreground">
                    The first {table.rows.length} of {table.total}; an export writes them all.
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
 * A table built from a project: a row rule (one row per member of a slot) and column rules.
 * The rules are previewed as a draft and saved as the project's next readout version.
 */
export const ProjectTablePage = asDetailQueryRoute(useProjectReadoutsQuery, ({ data }) => (
  <AttributeServiceProvider>
    <Builder project={data.project} />
  </AttributeServiceProvider>
));

export default ProjectTablePage;
