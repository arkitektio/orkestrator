import { MikroAtlas, MikroAtlasStructure } from "@/core/linkers";
import type { DisplayWidgetProps } from "@/core/smart/display/registry";
import { useGetAtlasesQuery, useGetAtlasStructureQuery } from "../api/graphql";
import { StructureSwatch } from "../components/atlas/StructureBrowser";

export const AtlasDisplay = ({ id }: DisplayWidgetProps) => {
  const { data } = useGetAtlasesQuery({ variables: { filters: { ids: [id] } } });
  const atlas = data?.atlases[0];
  if (!atlas) return <span className="text-xs text-muted-foreground">Atlas not found</span>;
  return (
    <MikroAtlas.DetailLink object={atlas} className="flex min-w-0 items-baseline gap-1.5 text-sm hover:underline">
      <span className="truncate font-medium">{atlas.name}</span>
      {atlas.version && <span className="text-xs text-muted-foreground">v{atlas.version}</span>}
    </MikroAtlas.DetailLink>
  );
};

export const AtlasStructureDisplay = ({ id }: DisplayWidgetProps) => {
  const { data } = useGetAtlasStructureQuery({ variables: { id } });
  const structure = data?.atlasStructure;
  if (!structure) return <span className="text-xs text-muted-foreground">Structure not found</span>;
  return (
    <MikroAtlasStructure.DetailLink object={structure} className="flex min-w-0 items-center gap-1.5 text-sm hover:underline">
      <StructureSwatch color={structure.color} />
      <span className="font-mono text-xs text-muted-foreground">{structure.acronym}</span>
      <span className="truncate">{structure.name}</span>
      <span className="truncate text-xs text-muted-foreground">· {structure.atlas.name}</span>
    </MikroAtlasStructure.DetailLink>
  );
};
