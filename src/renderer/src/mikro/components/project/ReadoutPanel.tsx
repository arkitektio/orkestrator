import { useDialog } from "@/core/dialogs/registry";
import { MikroEntity } from "@/core/linkers";
import { MikroTableDataset } from "../../linkers";
import { Button } from "@/core/ui/button";
import { ErrorNote } from "@/core/ui/error-note";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/core/ui/tooltip";
import { AlertTriangle, Pencil, Table2 } from "lucide-react";
import { ReadoutAggregate, type ReadoutTableFragment, useReadoutExportsQuery, useReadoutTableQuery } from "../../api/graphql";
import { AGGREGATE_LABELS, cellText } from "../entity/readouts";
import { Chip, None, Panel, When } from "../knowledge/parts";
import { RegistryTable } from "../knowledge/RegistryTable";

type Row = ReadoutTableFragment["rows"][number];
type Cell = Row["cells"][number];

const CellValue = ({ cell, aggregate }: { cell: Cell | undefined; aggregate: ReadoutAggregate }) => {
  if (!cell) return <None />;
  const text = cellText(cell);
  const many = cell.count > 1 && aggregate !== ReadoutAggregate.Count;
  return (
    <span className="inline-flex items-center gap-1.5 tabular-nums">
      {text ?? <None />}
      {many && text && <span className="text-[0.65rem] text-muted-foreground">of {cell.count}</span>}
      {cell.warnings.length > 0 && (
        <Tooltip>
          <TooltipTrigger asChild>
            <AlertTriangle className="h-3.5 w-3.5 text-destructive" aria-label={cell.warnings.join("; ")} />
          </TooltipTrigger>
          <TooltipContent className="max-w-xs">
            {cell.warnings.map((warning) => (
              <p key={warning}>{warning}</p>
            ))}
          </TooltipContent>
        </Tooltip>
      )}
    </span>
  );
};

/** The readout written out as tables: which version, how many members, when. */
const Exports = ({ project }: { project: string }) => {
  const { data } = useReadoutExportsQuery({ variables: { id: project }, fetchPolicy: "cache-and-network" });
  const exports = data?.project.readoutExports ?? [];
  if (exports.length === 0) return null;
  return (
    <div className="grid gap-1 border-t border-border/50 px-3 py-2 text-xs text-muted-foreground">
      <span className="font-medium uppercase tracking-wide text-[0.65rem]">Exported</span>
      {exports.map((made) => (
        <span key={made.id} className="flex flex-wrap items-center gap-2">
          <MikroTableDataset.DetailLink object={made.table} className="text-foreground hover:underline">
            {made.table.name}
          </MikroTableDataset.DetailLink>
          <span>
            v{made.readout.version}, {made.rows} {made.rows === 1 ? "member" : "members"},
          </span>
          <When at={made.createdAt} />
        </span>
      ))}
    </div>
  );
};

/** A project's readout read now: one row per member, one column per measure. Its owner sets it up. */
export const ReadoutPanel = ({ project, owned }: { project: string; owned: boolean }) => {
  const { openDialog } = useDialog();
  const { data, error } = useReadoutTableQuery({ variables: { project }, fetchPolicy: "cache-and-network" });
  const table = data?.readoutTable;
  const readout = table?.readout;
  const edit = () => openDialog("editprojectreadout", { project });

  if (error) return <ErrorNote error={error} title="Couldn't read the readout" />;
  if (!table) return null;
  if (!readout) {
    if (!owned) return null;
    return (
      <Panel
        title="Readout"
        actions={
          <Button variant="ghost" size="sm" className="h-7" onClick={edit}>
            <Table2 className="mr-1 h-3 w-3" /> Set up
          </Button>
        }
      >
        <p className="text-sm text-muted-foreground">
          No readout yet. Say what each member is read by (an AIS length, a soma's peak ΔF/F, how many spines) and it is worked out from what is
          recorded, whenever you look.
        </p>
      </Panel>
    );
  }
  const anyGroups = table.rows.some((row) => row.groups.length > 0);
  return (
    <Panel
      title={
        <>
          Readout <Chip className="normal-case tracking-normal">v{readout.version}</Chip>
        </>
      }
      count={table.total}
      flush
      actions={
        owned && (
          <Button variant="ghost" size="sm" className="h-7" onClick={edit}>
            <Pencil className="mr-1 h-3 w-3" /> Edit
          </Button>
        )
      }
    >
      {table.withheld ? (
        <p className="p-3 text-sm text-muted-foreground">You are blind to this project, so its readout stays hidden until its owner unblinds you.</p>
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
                cell: (row) => (
                  <MikroEntity.DetailLink object={row.entity} className="hover:underline">
                    {row.entity.name}
                  </MikroEntity.DetailLink>
                ),
              },
              ...(anyGroups
                ? [{ key: "groups", header: "Group", cell: (row: Row) => (row.groups.length ? row.groups.join(", ") : <None />) }]
                : []),
              ...readout.measures.map((measure) => ({
                key: `m:${measure.key}`,
                header: (
                  <span title={`${AGGREGATE_LABELS[measure.aggregate]} of ${measure.sourceKey ?? measure.source.toLowerCase()} on ${measure.feature}`}>
                    {measure.label || measure.key}
                    {measure.unit && <span className="normal-case"> ({measure.unit})</span>}
                  </span>
                ),
                cell: (row: Row) => <CellValue cell={row.cells.find((c) => c.measure === measure.key)} aggregate={measure.aggregate} />,
              })),
            ]}
          />
          {table.total > table.rows.length && (
            <p className="px-3 py-2 text-xs text-muted-foreground">
              The first {table.rows.length} of {table.total}; an export writes them all.
            </p>
          )}
          <Exports project={project} />
        </>
      )}
    </Panel>
  );
};
