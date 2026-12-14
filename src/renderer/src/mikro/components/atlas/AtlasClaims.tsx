import { MikroAtlas } from "@/core/linkers";
import { Link } from "react-router-dom";
import type { ListAtlasFragment } from "../../api/graphql";
import { atlasStructureLink } from "./links";
import { StructureSwatch } from "./StructureBrowser";
import { useStructureTree } from "./useStructureTree";

/** One atlas's claimed indices, named from its structure table. Needs an `AttributeServiceProvider`. */
export const AtlasClaims = ({ atlas, indices, showAtlas }: { atlas: ListAtlasFragment; indices: readonly number[]; showAtlas?: boolean }) => {
  const { tree } = useStructureTree(atlas.structureTable);
  return (
    <>
      {indices.map((index) => {
        const structure = tree?.byIndex.get(index);
        return (
          <span key={index} className="flex min-w-0 items-center gap-1.5">
            <StructureSwatch color={structure?.color} />
            <Link to={atlasStructureLink(atlas.id, index)} className="truncate font-medium hover:underline">
              {structure?.acronym ?? index}
            </Link>
            {(structure || showAtlas) && (
              <span className="truncate text-muted-foreground">
                {structure?.name}
                {showAtlas && (
                  <>
                    {" · "}
                    <MikroAtlas.DetailLink object={atlas} className="hover:underline">
                      {atlas.name}
                    </MikroAtlas.DetailLink>
                  </>
                )}
              </span>
            )}
          </span>
        );
      })}
    </>
  );
};
