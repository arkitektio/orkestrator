import { useDialog } from "@/core/dialogs/registry";
import { MikroAtlas, MikroAtlasStructure } from "@/core/linkers";
import type { Object } from "@/core/types";
import { Button } from "@/core/ui/button";
import { useGetDatasetAtlasClaimsQuery } from "../../api/graphql";
import { StructureSwatch } from "./StructureBrowser";

/** The atlas regions a dataset is registered within (a `knowledge` page section). */
export const AtlasSection = ({ object }: { identifier: string; object: Object }) => {
  const { openDialog } = useDialog();
  const { data } = useGetDatasetAtlasClaimsQuery({ variables: { dataset: object.id } });
  const claims = data?.atlasStructures ?? [];
  return (
    <div className="grid gap-2 p-3">
      {claims.length === 0 && <p className="text-xs text-muted-foreground">Not registered in an atlas yet.</p>}
      <ul className="grid gap-1">
        {claims.map((claim) => (
          <li key={claim.id} className="flex min-w-0 items-center gap-1.5 text-sm">
            <StructureSwatch color={claim.color} />
            <MikroAtlasStructure.DetailLink object={claim} className="truncate font-medium hover:underline">
              {claim.acronym}
            </MikroAtlasStructure.DetailLink>
            <span className="truncate text-muted-foreground">
              {claim.name} ·{" "}
              <MikroAtlas.DetailLink object={claim.atlas} className="hover:underline">
                {claim.atlas.name}
              </MikroAtlas.DetailLink>
            </span>
          </li>
        ))}
      </ul>
      <Button variant="outline" size="sm" className="justify-self-start" onClick={() => openDialog("registerinatlas", { datasets: [object.id] })}>
        Register in atlas…
      </Button>
    </div>
  );
};
