import { useDialog } from "@/core/dialogs/registry";
import { MikroEntity } from "@/core/linkers";
import { MikroTableDataset } from "../../linkers";
import { Button } from "@/core/ui/button";
import { ErrorNote } from "@/core/ui/error-note";
import { AttributeServiceProvider } from "@/mikro/lib/attributes/AttributeServiceProvider";
import { Columns3, Pencil, Table2 } from "lucide-react";
import { Link } from "react-router-dom";
import { ReadoutGrain, ReadoutSource, type ReadoutTableFragment, useReadoutExportsQuery, useReadoutTableQuery } from "../../api/graphql";
import { AGGREGATE_LABELS } from "../entity/readouts";
import { Chip, None, Panel, When } from "../knowledge/parts";
import { RegistryTable } from "../knowledge/RegistryTable";
import { ReadoutCellValue, RowWarnings, type ShownRow, useShownRows } from "./readoutCells";

type Row = ReadoutTableFragment["rows"][number];

const EMPTY: Row[] = [];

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
export const ReadoutPanel = (props: { project: string; owned: boolean }) => (
  // TABLE cells are read in the browser, from their tables' Parquet.
  <AttributeServiceProvider>
    <Readout {...props} />
  </AttributeServiceProvider>
);

const Readout = ({ project, owned }: { project: string; owned: boolean }) => {
  const { openDialog } = useDialog();
  const { data, error } = useReadoutTableQuery({ variables: { project }, fetchPolicy: "cache-and-network" });
  const table = data?.readoutTable;
  const shown = useShownRows(table?.rows ?? EMPTY);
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
          <>
            <Button variant="ghost" size="sm" className="h-7" asChild>
              <Link to={`/mikro/projects/${project}/table`}>
                <Columns3 className="mr-1 h-3 w-3" /> Build a table
              </Link>
            </Button>
            <Button variant="ghost" size="sm" className="h-7" onClick={edit}>
              <Table2 className="mr-1 h-3 w-3" /> Set up
            </Button>
          </>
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
  const instances = table.path?.grain === ReadoutGrain.Instance;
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
          <>
            <Button variant="ghost" size="sm" className="h-7" asChild>
              <Link to={`/mikro/projects/${project}/table`}>
                <Columns3 className="mr-1 h-3 w-3" /> Builder
              </Link>
            </Button>
            <Button variant="ghost" size="sm" className="h-7" onClick={edit}>
              <Pencil className="mr-1 h-3 w-3" /> Edit
            </Button>
          </>
        )
      }
    >
      {table.withheld ? (
        <p className="p-3 text-sm text-muted-foreground">You are blind to this project, so its readout stays hidden until its owner unblinds you.</p>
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
                  <span className="inline-flex items-center gap-1.5">
                    <MikroEntity.DetailLink object={s.row.entity} className="hover:underline">
                      {s.row.entity.name}
                    </MikroEntity.DetailLink>
                    <RowWarnings shown={s} />
                  </span>
                ),
              },
              ...(instances ? [{ key: "instance", header: "Instance", cell: (s: ShownRow) => s.key ?? <None /> }] : []),
              ...(anyGroups
                ? [{ key: "groups", header: "Group", cell: (s: ShownRow) => (s.row.groups.length ? s.row.groups.join(", ") : <None />) }]
                : []),
              ...readout.measures.map((measure) => ({
                key: `m:${measure.key}`,
                header: (
                  <span
                    title={
                      measure.source === ReadoutSource.Table
                        ? `${instances ? "" : `${AGGREGATE_LABELS[measure.aggregate]} of `}column ${measure.sourceKey} of the table the rows' path ends at`
                        : `${AGGREGATE_LABELS[measure.aggregate]} of ${measure.sourceKey ?? measure.source.toLowerCase()} on ${measure.feature}`
                    }
                  >
                    {measure.label || measure.key}
                    {measure.unit && <span className="normal-case"> ({measure.unit})</span>}
                  </span>
                ),
                cell: (s: ShownRow) => <ReadoutCellValue measure={measure} shown={s} />,
              })),
            ]}
          />
          {table.total > table.rows.length && (
            <p className="px-3 py-2 text-xs text-muted-foreground">
              The first {table.rows.length} of {table.total} members; an export writes them all.
            </p>
          )}
          <Exports project={project} />
        </>
      )}
    </Panel>
  );
};
