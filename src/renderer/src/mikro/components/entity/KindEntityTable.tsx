import { useDialog } from "@/core/dialogs/registry";
import { MikroEntity, MikroEntityKind } from "@/core/linkers";
import { reportError } from "@/core/notify";
import { Button } from "@/core/ui/button";
import { Input } from "@/core/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/core/ui/popover";
import { Pencil, Plus } from "lucide-react";
import { useState } from "react";
import { FormProvider, useForm } from "react-hook-form";
import { BehaviourType, type DetailEntityKindFragment, useGetKindEntitiesQuery, useUpdateEntityKindMutation } from "../../api/graphql";
import { hasEntityFields } from "../../forms/entity/EditEntityAttributesForm";
import { hasBehaviour } from "./behaviours";
import { Expiry } from "./Expiry";
import { type DeclarationRow, blankDeclaration, declarationRows, declarationsOf, DeclarationRowFields } from "../../forms/entity/ParameterDeclarations";
import { Panel, When } from "../knowledge/parts";
import { RegistryTable } from "../knowledge/RegistryTable";
import { KindTile } from "./kindIcons";
import { AttributeCell } from "./AttributeCell";
import { keyLabel } from "./parameterKeys";

/** "Add column": declare one more thing every entity of the kind records. */
const AddColumn = ({ kind }: { kind: DetailEntityKindFragment }) => {
  const [open, setOpen] = useState(false);
  const form = useForm<{ column: DeclarationRow }>({ defaultValues: { column: blankDeclaration() } });
  const [update, { loading }] = useUpdateEntityKindMutation({ refetchQueries: ["GetEntityKind", "GetKindEntities"] });
  const add = form.handleSubmit(async ({ column }) => {
    const [declared] = declarationsOf([column]);
    if (!declared) return form.setError("column.key", { message: "Name it, starting with a letter" });
    if (kind.attributes.some((other) => other.key === declared.key)) return form.setError("column.key", { message: "There is a column called that" });
    try {
      // The kind's attributes are saved as a whole: what it has, and this one.
      await update({ variables: { input: { id: kind.id, attributes: [...declarationsOf(declarationRows(kind.attributes)), declared] } } });
      form.reset({ column: blankDeclaration() });
      setOpen(false);
    } catch (error) {
      reportError(error, "Couldn't add the column");
    }
  });
  const problem = form.formState.errors.column?.key?.message;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="sm" className="h-7 text-xs">
          <Plus className="mr-1 h-3 w-3" /> Add column
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[26rem]">
        <FormProvider {...form}>
          <form
            className="grid gap-3"
            onSubmit={(event) => {
              // Inside a page that may itself be a form.
              event.stopPropagation();
              void add(event);
            }}
          >
            <div className="grid gap-0.5">
              <span className="text-sm font-medium">New column</span>
              <span className="text-xs text-muted-foreground">Something every {kind.label} records: genotype, sex, date of birth.</span>
            </div>
            <DeclarationRowFields name="column" placeholder="genotype" stacked />
            {problem && <span className="text-xs text-destructive">{problem}</span>}
            <Button type="submit" size="sm" className="justify-self-end" disabled={loading}>
              Add column
            </Button>
          </form>
        </FormProvider>
      </PopoverContent>
    </Popover>
  );
};

/**
 * A kind's entities as a table: one row each, one column per attribute the
 * kind declares, "Add column" to declare another. Double-click a value to
 * change it, right-click it for the values it held before; the pencil on a
 * row sets all of them at once. A value kept from a blind member shows as
 * hidden.
 */
export const KindEntityTable = ({ kind, title = "Entities", one = kind.label }: { kind: DetailEntityKindFragment; title?: string; one?: string }) => {
  const { openDialog } = useDialog();
  const [search, setSearch] = useState("");
  const { data, loading } = useGetKindEntitiesQuery({ variables: { kind: kind.id, pagination: { limit: 300 } } });
  const needle = search.trim().toLowerCase();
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
          <AddColumn kind={kind} />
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
            // The unit is in the header; the cell holds the number.
            cell: (entity: (typeof rows)[number]) => <AttributeCell entity={entity} spec={{ ...spec, unit: null }} />,
          })),
          ...(hasBehaviour(kind, BehaviourType.Expires)
            ? [{ key: "expires", header: "Expires", className: "w-36", cell: (entity: (typeof rows)[number]) => <Expiry on={entity.expiresOn} /> }]
            : []),
          ...(hasBehaviour(kind, BehaviourType.Carries)
            ? [
                {
                  key: "carries",
                  header: "Carries",
                  cell: (entity: (typeof rows)[number]) => (
                    <span className="flex flex-wrap gap-x-2">
                      {entity.carries.map((carried) => (
                        <MikroEntityKind.DetailLink key={carried.id} object={carried} className="hover:underline">
                          {carried.label}
                        </MikroEntityKind.DetailLink>
                      ))}
                    </span>
                  ),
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
