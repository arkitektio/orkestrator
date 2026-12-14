import { useDialog } from "@/core/dialogs/registry";
import { asDetailQueryRoute } from "@/core/layout/routes/DetailQueryRoute";
import { MikroArrayDataset, MikroAtlas } from "@/core/linkers";
import { Switch } from "@/core/ui/switch";
import { AttributeServiceProvider } from "@/mikro/lib/attributes/AttributeServiceProvider";
import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { type DetailAtlasFragment, useGetAtlasClaimedDatasetsQuery, useGetAtlasQuery } from "../api/graphql";
import { atlasStructureLink } from "../components/atlas/links";
import { StructureSwatch } from "../components/atlas/StructureBrowser";
import type { Structure, StructureTree } from "../components/atlas/structureTree";
import { useStructureTree } from "../components/atlas/useStructureTree";
import { ObjectHeader } from "../components/knowledge/ObjectHeader";
import { Chip, IdChip, Panel, PropertyGrid } from "../components/knowledge/parts";
import { RegistryTable } from "../components/knowledge/RegistryTable";
import { MIKRO_HELP } from "../help";

/** Datasets registered within it; `below` passes its subtree, read off the PARENT column. */
const Claimed = ({ atlas, tree, index }: { atlas: string; tree: StructureTree; index: number }) => {
  const [below, setBelow] = useState(true);
  const indices = below ? tree.subtree([index]) : [index];
  const { data, loading } = useGetAtlasClaimedDatasetsQuery({ variables: { id: atlas, indices } });
  const rows = data?.atlas.claimedDatasets;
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

const StructureLink = ({ atlas, structure }: { atlas: string; structure: Structure }) => (
  <Link to={atlasStructureLink(atlas, structure.index)} className="truncate hover:underline">
    <span className="font-mono text-xs text-muted-foreground">{structure.acronym}</span> {structure.name}
  </Link>
);

const Body = ({ atlas }: { atlas: DetailAtlasFragment }) => {
  const index = Number(useParams<{ index: string }>().index);
  const { openDialog } = useDialog();
  const { tree, loading } = useStructureTree(atlas.structureTable);
  const structure = tree?.byIndex.get(index);
  if (!tree || !structure) {
    return <p className="p-5 text-sm text-muted-foreground">{loading ? "Loading…" : `${atlas.name} has no structure ${index}.`}</p>;
  }
  const children = tree.childrenOf(index);
  return (
    <MikroAtlas.ModelPage
      object={atlas}
      title={`${structure.acronym} · ${structure.name}`}
      help={MIKRO_HELP.atlasStructure}
      crumbs={{ [atlas.id]: atlas.name }}
      trail={[
        { to: MikroAtlas.linkBuilder(atlas.id), label: atlas.name },
        // Nearest first from the walk; the trail reads from the root.
        ...[...tree.ancestors(index)].reverse().map((a) => ({ to: atlasStructureLink(atlas.id, a.index), label: a.acronym })),
      ]}
    >
      <ObjectHeader
        tile={<StructureSwatch color={structure.color} className="mt-1.5 size-8 rounded-lg" />}
        title={structure.name}
        chips={
          <>
            <Chip>{structure.acronym}</Chip>
            <IdChip value={String(index)} label={`index ${index}`} />
          </>
        }
      />
      <div className="grid gap-4 p-5 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <Claimed atlas={atlas.id} tree={tree} index={index} />
        <div className="grid content-start gap-4">
          <Panel title="Parts" count={children.length}>
            {children.length === 0 ? (
              <p className="text-xs text-muted-foreground">No parts: a leaf of the tree.</p>
            ) : (
              <ul className="grid gap-1">
                {children.map((child) => (
                  <li key={child.index} className="flex min-w-0 items-center gap-1.5 text-sm">
                    <StructureSwatch color={child.color} />
                    <StructureLink atlas={atlas.id} structure={child} />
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
                ["Index", <span key="index" className="font-mono text-xs">{index}</span>],
                ["Colour", structure.color && <span key="color" className="font-mono text-xs">{structure.color}</span>],
              ]}
            />
          </Panel>
          <button
            type="button"
            className="justify-self-start text-xs text-muted-foreground hover:text-foreground hover:underline"
            onClick={() => openDialog("registerinatlas", { atlas: atlas.id, structure: index })}
          >
            Register a dataset within {structure.acronym}…
          </button>
        </div>
      </div>
    </MikroAtlas.ModelPage>
  );
};

export const AtlasStructurePage = asDetailQueryRoute(useGetAtlasQuery, ({ data }) => (
  <AttributeServiceProvider>
    <Body atlas={data.atlas} />
  </AttributeServiceProvider>
));

export default AtlasStructurePage;
