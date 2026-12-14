import { MikroAtlas } from "@/core/linkers";
import type { DisplayWidgetProps } from "@/core/smart/display/registry";
import { useGetAtlasesQuery } from "../api/graphql";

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
