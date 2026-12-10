import { useDialog } from "@/core/dialogs/registry";
import { MikroEntity } from "@/core/linkers";
import { Button } from "@/core/ui/button";
import { Input } from "@/core/ui/input";
import { Columns3, Pencil, Plus } from "lucide-react";
import { Link } from "react-router-dom";
import { useState } from "react";
import { BehaviourType, type DetailEntityKindFragment, useGetKindEntitiesQuery } from "../../api/graphql";
import { hasEntityFields } from "../../forms/entity/EditEntityAttributesForm";
import { hasBehaviour, markedColumn } from "./behaviours";
import { Place } from "../storage/EntityStorage";
import { ExpiryHint } from "./Expiry";
import { Panel, When } from "../knowledge/parts";
import { RegistryTable } from "../knowledge/RegistryTable";
import { KindTile } from "./kindIcons";
import { AttributeCell } from "./AttributeCell";
import { keyLabel } from "./parameterKeys";
import { kindSchemaLink } from "./links";

/**
 * A kind's entities as a table: one row each, one column per attribute the
 * kind declares; "Edit columns" opens its schema page, where columns are
 * added, changed and archived. Double-click a value to
 * change it, right-click it for the values it held before; the pencil on a
 * row sets all of them at once. A value kept from a blind member shows as
 * hidden.
 */
export const KindEntityTable = ({ kind, title = "Entities", one = kind.label }: { kind: DetailEntityKindFragment; title?: string; one?: string }) => {
  const { openDialog } = useDialog();
  const [search, setSearch] = useState("");
  const { data, loading } = useGetKindEntitiesQuery({ variables: { kind: kind.id, pagination: { limit: 300 } } });
  const needle = search.trim().toLowerCase();
  const ownDay = markedColumn(kind, BehaviourType.Expires);
  // Where each one is kept is its placement, not a column the kind declares: shown once the kind is stored.
  const stored = hasBehaviour(kind, BehaviourType.Storable);
  const rows = (data?.entities ?? []).filter(
    (entity) =>
      !needle ||
      entity.name.toLowerCase().includes(needle) ||
      (entity.reference ?? "").toLowerCase().includes(needle) ||
      Object.values((entity.attributes ?? {}) as Record<string, unknown>).some((value) => String(value).toLowerCase().includes(needle)),
  );
  return (
    <Panel
      title={title}
      count={data?.entities.length}
      flush
      actions={
        <>
          {(data?.entities.length ?? 0) > 8 && (
            <Input className="h-7 w-40 text-xs" placeholder="Filter…" value={search} onChange={(event) => setSearch(event.target.value)} aria-label="Filter the rows" />
          )}
          <Button asChild variant="ghost" size="sm" className="h-7 text-xs">
            <Link to={kindSchemaLink(kind.id)}>
              <Columns3 className="mr-1 h-3 w-3" /> Edit columns
            </Link>
          </Button>
          <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={() => openDialog("createmikroentity", { kind: kind.id }, { size: "medium" })}>
            <Plus className="mr-1 h-3 w-3" /> New {one}
          </Button>
        </>
      }
    >
      <RegistryTable
        loading={loading}
        rows={rows}
        rowKey={(entity) => entity.id}
        empty={needle ? "Nothing matches." : one === kind.label ? `No ${kind.label} yet.` : `No ${one} of ${kind.label} yet.`}
        columns={[
          {
            key: "name",
            header: "Name",
            cell: (entity) => (
              <MikroEntity.Smart object={entity}>
                <div className="flex items-center gap-2">
                  <KindTile kind={entity.kind} size="sm" />
                  <MikroEntity.DetailLink object={entity} className="font-medium hover:underline">
                    {entity.name}
                  </MikroEntity.DetailLink>
                </div>
              </MikroEntity.Smart>
            ),
          },
          ...kind.attributes.map((spec) => ({
            key: `a:${spec.key}`,
            header: spec.unit ? `${keyLabel(spec.key)} (${spec.unit})` : keyLabel(spec.key),
            // The unit is in the header; the cell holds the number. The column each one's expiry is in says how far off it is.
            cell: (entity: (typeof rows)[number]) =>
              spec.key === ownDay ? (
                <span className="flex flex-col leading-tight">
                  <AttributeCell entity={entity} spec={{ ...spec, unit: null }} />
                  <ExpiryHint on={entity.expiresOn} />
                </span>
              ) : (
                <AttributeCell entity={entity} spec={{ ...spec, unit: null }} />
              ),
          })),
          ...(stored
            ? [
                {
                  key: "storedIn",
                  header: "Stored in",
                  cell: (entity: (typeof rows)[number]) =>
                    entity.placement ? <Place placement={entity.placement} /> : <span className="text-xs text-muted-foreground">Not put away</span>,
                },
              ]
            : []),
          {
            key: "partOf",
            header: "Part of",
            cell: (entity) =>
              entity.partOf && (
                <MikroEntity.DetailLink object={entity.partOf} className="hover:underline">
                  {entity.partOf.name}
                </MikroEntity.DetailLink>
              ),
          },
          { key: "reference", header: "Tag", cell: (entity) => entity.reference && <span className="font-mono text-xs">{entity.reference}</span> },
          { key: "made", header: "Made", className: "w-28", cell: (entity) => <When at={entity.createdAt} /> },
          ...(hasEntityFields(kind)
            ? [
                {
                  key: "edit",
                  header: "",
                  className: "w-10",
                  cell: (entity: (typeof rows)[number]) => (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6"
                      aria-label={`Set what ${entity.name} records`}
                      onClick={() =>
                        openDialog("editentityattributes", { entity: { ...entity, kind: { attributes: kind.attributes, behaviours: kind.behaviours } } }, { size: "medium" })
                      }
                    >
                      <Pencil className="h-3 w-3" />
                    </Button>
                  ),
                },
              ]
            : []),
        ]}
      />
    </Panel>
  );
};
