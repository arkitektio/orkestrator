import { MikroAtlas, MikroCoordinateSystem } from "@/core/linkers";
import { useGetAtlasesQuery } from "../api/graphql";
import { Chip, IdChip } from "../components/knowledge/parts";
import { RegistryTable } from "../components/knowledge/RegistryTable";
import { MIKRO_HELP } from "../help";

/** Atlases are few: one table, no filters. */
const Page = () => {
  const { data, loading } = useGetAtlasesQuery({ variables: { pagination: { limit: 200 } } });
  return (
    <MikroAtlas.ListPage title="Atlases" help={MIKRO_HELP.atlases}>
      <div className="p-3">
        <RegistryTable
          loading={loading}
          rows={data?.atlases}
          rowKey={(atlas) => atlas.id}
          empty="No atlas yet. Import one with upload_brainglobe_atlas.py."
          columns={[
            {
              key: "name",
              header: "Name",
              cell: (atlas) => (
                <MikroAtlas.Smart object={atlas}>
                  <MikroAtlas.DetailLink object={atlas} className="font-medium hover:underline">
                    {atlas.name}
                  </MikroAtlas.DetailLink>
                </MikroAtlas.Smart>
              ),
            },
            { key: "version", header: "Version", className: "w-24", cell: (atlas) => atlas.version && <Chip>v{atlas.version}</Chip> },
            {
              key: "frame",
              header: "Frame",
              cell: (atlas) => (
                <MikroCoordinateSystem.DetailLink object={atlas.frame} className="hover:underline">
                  {atlas.frame.name}
                </MikroCoordinateSystem.DetailLink>
              ),
            },
            { key: "reference", header: "Reference", cell: (atlas) => atlas.reference && <IdChip value={atlas.reference} /> },
          ]}
        />
      </div>
    </MikroAtlas.ListPage>
  );
};

export default Page;
