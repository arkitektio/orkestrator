import { useDialog } from "@/core/dialogs/registry";
import { Button } from "@/core/ui/button";
import type { WatchQueryFetchPolicy } from "@apollo/client";
import { BrainCircuit } from "lucide-react";
import { type ListAtlasFragment, useGetDatasetAtlasClaimsQuery, useSuggestedAtlasesQuery } from "../../api/graphql";
import { IconTile } from "../knowledge/icons";

/**
 * The atlas a dataset could be registered in: the first suggested for what it measures, while
 * it lies in no region of any atlas. `loaded` once both answers are in.
 */
export const useAtlasSuggestion = (
  dataset: string,
  fetchPolicy: WatchQueryFetchPolicy = "cache-and-network",
): { loaded: boolean; suggestion?: ListAtlasFragment } => {
  const claims = useGetDatasetAtlasClaimsQuery({ variables: { dataset }, fetchPolicy });
  const suggested = useSuggestedAtlasesQuery({ variables: { dataset }, fetchPolicy });
  const loaded = !!claims.data && !!suggested.data;
  const registered = (claims.data?.atlases ?? []).some((atlas) => atlas.claims.length > 0);
  return { loaded, suggestion: registered ? undefined : suggested.data?.suggestedAtlases[0] };
};

export const atlasName = (atlas: ListAtlasFragment) => `${atlas.name}${atlas.version ? ` v${atlas.version}` : ""}`;

/** Opens the region picker for one dataset, the suggested atlas picked. */
export const useStartAtlasRegistration = (dataset: string) => {
  const { openDialog } = useDialog();
  return () => openDialog("registerinatlas", { datasets: [dataset] });
};

/**
 * In the knowledge sidebar, once data measures something an atlas covers and lies in no region
 * yet: one row to start registering it. Nothing otherwise.
 */
export const AtlasPrompt = ({ dataset }: { dataset: string }) => {
  const { suggestion } = useAtlasSuggestion(dataset);
  const start = useStartAtlasRegistration(dataset);
  if (!suggestion) return null;
  return (
    <div className="flex items-center gap-3 rounded-xl border border-dashed border-border/70 px-3 py-2">
      <IconTile icon={BrainCircuit} size="md" />
      <div className="grid min-w-0 flex-1">
        <span className="truncate text-sm font-medium">Not in an atlas yet</span>
        <span className="truncate text-xs text-muted-foreground">
          {suggestion.species ? `A ${suggestion.species.label.toLowerCase()}: ` : ""}
          {atlasName(suggestion)} fits
        </span>
      </div>
      <Button variant="outline" size="sm" onClick={start}>
        Register…
      </Button>
    </div>
  );
};
