import { useDialog } from "@/core/dialogs/registry";
import { Button } from "@/core/ui/button";
import { AttributeServiceProvider } from "@/mikro/lib/attributes/AttributeServiceProvider";
import { useGetDatasetAtlasClaimsQuery } from "../../api/graphql";
import { Panel } from "../knowledge/parts";
import { AtlasClaims } from "./AtlasClaims";

/**
 * The atlas regions a dataset is registered within, in its Info tab: a registration is a fact
 * about where the data sits, not knowledge about what it shows.
 */
export const AtlasSection = ({ dataset }: { dataset: string }) => {
  const { openDialog } = useDialog();
  const { data } = useGetDatasetAtlasClaimsQuery({ variables: { dataset } });
  const claimed = (data?.atlases ?? []).filter((atlas) => atlas.claims.length > 0);
  const count = claimed.reduce((n, atlas) => n + atlas.claims.length, 0);
  return (
    <Panel title="Atlas" count={count || undefined}>
      <div className="grid gap-2">
        {count === 0 && <p className="text-xs text-muted-foreground">Not registered in an atlas yet.</p>}
        <AttributeServiceProvider>
          <div className="grid gap-1 text-sm">
            {claimed.map((atlas) => (
              <AtlasClaims key={atlas.id} atlas={atlas} indices={atlas.claims} showAtlas />
            ))}
          </div>
        </AttributeServiceProvider>
        <Button variant="outline" size="sm" className="justify-self-start" onClick={() => openDialog("registerinatlas", { datasets: [dataset] })}>
          Register in atlas…
        </Button>
      </div>
    </Panel>
  );
};
