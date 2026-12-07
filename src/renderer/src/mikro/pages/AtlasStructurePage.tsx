import { useDialog } from "@/core/dialogs/registry";
import { asDetailQueryRoute } from "@/core/layout/routes/DetailQueryRoute";
import { MikroArrayDataset, MikroAtlas, MikroAtlasStructure } from "@/core/linkers";
import { Switch } from "@/core/ui/switch";
import { ChevronRight } from "lucide-react";
import { Fragment, useState } from "react";
import { useGetAtlasStructureClaimsQuery, useGetAtlasStructureQuery } from "../api/graphql";
import { StructureSwatch } from "../components/atlas/StructureBrowser";
import { ObjectHeader } from "../components/knowledge/ObjectHeader";
import { Chip, IdChip, Panel, PropertyGrid } from "../components/knowledge/parts";
import { RegistryTable } from "../components/knowledge/RegistryTable";
import { MIKRO_HELP } from "../help";

/** Datasets registered within it; `below` counts those registered within a part of it. */
const Claimed = ({ structure }: { structure: string }) => {
  const [below, setBelow] = useState(true);
  const { data, loading } = useGetAtlasStructureClaimsQuery({ variables: { id: structure, below, coarser: false } });
  const rows = data?.atlasStructure.claimedDatasets;
  return (
    <Panel
      title="Registered within"
      count={rows?.length}
      flush
      actions={
        <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Switch checked={below} onCheckedChange={setBelow} className="scale-75" /> include parts
        </label>
      }
    >
      <RegistryTable
        loading={loading}
        rows={rows}
        rowKey={(dataset) => dataset.id}
        empty="No dataset is registered within it yet. Use Register in atlas… on a dataset."
        columns={[
          {
            key: "name",
            header: "Dataset",
            cell: (dataset) => (
              <MikroArrayDataset.Smart object={dataset}>
                <MikroArrayDataset.DetailLink object={dataset} className="hover:underline">
                  {dataset.name}
                </MikroArrayDataset.DetailLink>
              </MikroArrayDataset.Smart>
            ),
          },
        ]}
      />
    </Panel>
  );
};

export const AtlasStructurePage = asDetailQueryRoute(useGetAtlasStructureQuery, ({ data }) => {
  const structure = data.atlasStructure;
  const { openDialog } = useDialog();
  // Nearest first from the server; the trail reads from the root.
  const trail = [...structure.ancestors].reverse();
  return (
    <MikroAtlasStructure.ModelPage
      object={structure}
      title={`${structure.acronym} · ${structure.name}`}
      help={MIKRO_HELP.atlasStructure}
      actions={<MikroAtlasStructure.Actions object={structure} />}
      pageActions={<MikroAtlasStructure.ObjectButton alwaysShow object={structure} />}
    >
      <ObjectHeader
        tile={<StructureSwatch color={structure.color} className="mt-1.5 size-8 rounded-lg" />}
        title={structure.name}
        trail={
          <>
            <MikroAtlas.DetailLink object={structure.atlas} className="hover:text-foreground hover:underline">
              {structure.atlas.name}
            </MikroAtlas.DetailLink>
            {trail.map((ancestor) => (
              <Fragment key={ancestor.id}>
                <ChevronRight className="size-3" />
                <MikroAtlasStructure.DetailLink object={ancestor} className="hover:text-foreground hover:underline">
                  {ancestor.acronym}
                </MikroAtlasStructure.DetailLink>
              </Fragment>
            ))}
          </>
        }
        chips={
          <>
            <Chip>{structure.acronym}</Chip>
            <IdChip value={String(structure.index)} label={`index ${structure.index}`} />
          </>
        }
      />
      <div className="grid gap-4 p-5 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <Claimed structure={structure.id} />
        <div className="grid content-start gap-4">
          <Panel title="Parts" count={structure.children.length}>
            {structure.children.length === 0 ? (
              <p className="text-xs text-muted-foreground">No parts: a leaf of the tree.</p>
            ) : (
              <ul className="grid gap-1">
                {structure.children.map((child) => (
                  <li key={child.id} className="flex min-w-0 items-center gap-1.5 text-sm">
                    <StructureSwatch color={child.color} />
                    <MikroAtlasStructure.DetailLink object={child} className="truncate hover:underline">
                      <span className="font-mono text-xs text-muted-foreground">{child.acronym}</span> {child.name}
                    </MikroAtlasStructure.DetailLink>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          <Panel title="Fields">
            <PropertyGrid
              columns={1}
              rows={[
                ["Acronym", structure.acronym],
                ["Index", <span key="index" className="font-mono text-xs">{structure.index}</span>],
                ["Colour", structure.color && <span key="color" className="font-mono text-xs">{structure.color}</span>],
              ]}
            />
          </Panel>
          <button
            type="button"
            className="justify-self-start text-xs text-muted-foreground hover:text-foreground hover:underline"
            onClick={() => openDialog("registerinatlas", { structure: structure.id, atlas: structure.atlas.id })}
          >
            Register a dataset within {structure.acronym}…
          </button>
        </div>
      </div>
    </MikroAtlasStructure.ModelPage>
  );
});

export default AtlasStructurePage;
