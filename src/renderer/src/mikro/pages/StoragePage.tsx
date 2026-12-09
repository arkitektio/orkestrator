import { useDialog } from "@/core/dialogs/registry";
import { asDetailQueryRoute } from "@/core/layout/routes/DetailQueryRoute";
import { Sidebars } from "@/core/layout/Sidebars";
import { MikroEntity, MikroStorage } from "@/core/linkers";
import { StructureDisplay } from "@/core/smart/display/StructureDisplay";
import { Button } from "@/core/ui/button";
import { PackagePlus, Plus, Refrigerator } from "lucide-react";
import { useGetStorageQuery } from "../api/graphql";
import { KindTile } from "../components/entity/kindIcons";
import { InfoRail } from "../components/knowledge/InfoRail";
import { ObjectHeader, PageBody } from "../components/knowledge/ObjectHeader";
import { Chip, None, Panel, When } from "../components/knowledge/parts";
import { RegistryTable } from "../components/knowledge/RegistryTable";
import { SlotGrid, slotRefOf } from "../components/storage/SlotGrid";
import { conditionsText, fillText, layoutText } from "../components/storage/storageFacts";
import { MIKRO_HELP } from "../help";

/**
 * One storage: where it sits (its path), how it is kept, and what is in it.
 * One with slots is drawn as its grid, an empty slot offering to take a thing
 * or another storage; what sits outside any slot is listed under it.
 */
export const StoragePage = asDetailQueryRoute(useGetStorageQuery, ({ data }) => {
  const storage = data.storage;
  const { openDialog } = useDialog();
  const ancestors = storage.path.slice(0, -1);
  // In a slotted storage everything sits in a slot and is in the grid; the rest is listed.
  const looseStorages = storage.children.filter((child) => !child.parentSlot);
  const looseContents = storage.contents.filter((placement) => !placement.slot);
  const putHere = () => openDialog("placeentity", { storage: storage.id });
  const newInside = () => openDialog("createstorage", { parent: storage.id });
  const kept = conditionsText(storage.conditions);
  const empty = !storage.layout && looseStorages.length === 0 && looseContents.length === 0;

  return (
    <MikroStorage.ModelPage
      object={storage}
      title={storage.name}
      help={MIKRO_HELP.storage}
      crumbs={{ [storage.id]: storage.name }}
      trail={ancestors.map((ancestor) => ({ to: MikroStorage.linkBuilder(ancestor.id), label: ancestor.name }))}
      actions={<MikroStorage.Actions object={storage} />}
      pageActions={
        <>
          <Button variant="outline" size="sm" onClick={putHere}>
            <PackagePlus className="mr-1 h-3 w-3" /> Put Away Here
          </Button>
          <Button variant="outline" size="sm" onClick={newInside}>
            <Plus className="mr-1 h-3 w-3" /> New Storage Inside
          </Button>
          <MikroStorage.ObjectButton alwaysShow object={storage} />
        </>
      }
      additionalSidebars={
        <Sidebars.Tab label="Info">
          <InfoRail
            title={storage.name}
            description={storage.description}
            rows={[
              ["In", storage.parent && <MikroStorage.DetailLink key="parent" object={storage.parent} className="text-foreground hover:underline">{storage.parent.name}</MikroStorage.DetailLink>],
              ["At", storage.parentSlot?.label],
              ["Type", storage.type?.name],
              ["Slots", layoutText(storage.layout)],
              ["Kept at", kept],
              ["Holds", fillText(storage)],
              ["Made", <When key="made" at={storage.createdAt} />],
            ]}
          />
        </Sidebars.Tab>
      }
      defaultSidebar="Info"
      sidebarKey="StorageDetail"
    >
      <PageBody>
        <ObjectHeader
          tile={
            <span className="inline-flex size-12 items-center justify-center rounded-lg border border-border bg-muted text-muted-foreground">
              <Refrigerator className="size-6" />
            </span>
          }
          title={storage.name}
          chips={
            <>
              {storage.layout && <Chip>{layoutText(storage.layout)}</Chip>}
              {kept && <Chip>{kept}</Chip>}
              <Chip>{fillText(storage)}</Chip>
            </>
          }
        >
          {storage.description && <p className="line-clamp-2 max-w-prose text-sm text-muted-foreground">{storage.description}</p>}
        </ObjectHeader>

        {storage.layout && (
          <Panel title="Slots" count={storage.layout.capacity}>
            <SlotGrid
              storage={storage}
              onEmpty={(slot, what) =>
                what === "entity"
                  ? openDialog("placeentity", { storage: storage.id, slot: slotRefOf(slot) })
                  : openDialog("createstorage", { parent: storage.id, parentSlot: slotRefOf(slot) })
              }
            />
          </Panel>
        )}

        {looseStorages.length > 0 && (
          <Panel title="Inside" count={looseStorages.length} flush>
            <RegistryTable
              rows={looseStorages}
              rowKey={(child) => child.id}
              empty={null}
              columns={[
                {
                  key: "name",
                  header: "Storage",
                  cell: (child) => (
                    <MikroStorage.Smart object={child}>
                      <MikroStorage.DetailLink object={child} className="font-medium hover:underline">
                        {child.name}
                      </MikroStorage.DetailLink>
                    </MikroStorage.Smart>
                  ),
                },
                { key: "layout", header: "Slots", className: "w-32", cell: (child) => layoutText(child.layout) ?? <None /> },
                { key: "kept", header: "Kept at", cell: (child) => conditionsText(child.conditions) ?? <None /> },
                { key: "holds", header: "Holds", className: "w-24 text-right tabular-nums", cell: (child) => fillText(child) },
              ]}
            />
          </Panel>
        )}

        {looseContents.length > 0 && (
          <Panel title="Kept here" count={looseContents.length} flush>
            <RegistryTable
              rows={looseContents}
              rowKey={(placement) => placement.id}
              empty={null}
              columns={[
                {
                  key: "entity",
                  header: "What",
                  cell: (placement) => (
                    <MikroEntity.Smart object={placement.entity}>
                      <div className="flex items-center gap-2">
                        <KindTile kind={placement.entity.kind} size="sm" />
                        <MikroEntity.DetailLink object={placement.entity} className="font-medium hover:underline">
                          {placement.entity.name}
                        </MikroEntity.DetailLink>
                      </div>
                    </MikroEntity.Smart>
                  ),
                },
                { key: "kind", header: "Kind", cell: (placement) => placement.entity.kind.label },
                { key: "since", header: "Since", className: "w-32", cell: (placement) => <When at={placement.placedAt} /> },
                {
                  key: "by",
                  header: "By",
                  className: "w-40",
                  cell: (placement) => (placement.placedBy ? <StructureDisplay identifier="@lok/user" id={placement.placedBy.sub} variant="inline" /> : <None />),
                },
                { key: "note", header: "Note", cell: (placement) => placement.note ?? <None /> },
              ]}
            />
          </Panel>
        )}

        {empty && (
          <div className="flex flex-col items-start gap-3 rounded-xl border border-dashed border-border px-6 py-8 text-sm text-muted-foreground">
            Nothing is kept here yet.
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={putHere}>
                <PackagePlus className="mr-1 h-3 w-3" /> Put something away here
              </Button>
              <Button size="sm" variant="outline" onClick={newInside}>
                <Plus className="mr-1 h-3 w-3" /> A storage inside
              </Button>
            </div>
          </div>
        )}
      </PageBody>
    </MikroStorage.ModelPage>
  );
});

export default StoragePage;
