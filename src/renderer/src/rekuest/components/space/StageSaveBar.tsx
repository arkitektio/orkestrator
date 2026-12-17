import { Button } from "@/core/ui/button";
import { Loader2 } from "lucide-react";
import type { SpaceFragment } from "../../api/graphql";
import { useStageStore, useStageStoreApi } from "./stageStore";
import { useSaveStaged, useStagedCount } from "./useStagedRoom";

/**
 * What was done on the stage and not kept yet, and the one way to keep it. Nothing is written
 * while things are moved: Save writes it all, Discard draws the room as it is kept again.
 * Nothing to save, nothing shown. `space` is the room as the server has it.
 */
export const StageSaveBar = ({ space, room }: { space: SpaceFragment; room: string }) => {
  const count = useStagedCount();
  const saving = useStageStore((state) => state.saving);
  const store = useStageStoreApi();
  const save = useSaveStaged(space, room);
  if (count === 0 && !saving) return null;
  return (
    <div
      data-testid="stage-save-bar"
      className="absolute left-1/2 top-3 z-30 flex -translate-x-1/2 items-center gap-2 rounded-lg border border-background/10 bg-background/80 py-1 pl-3 pr-1 text-xs shadow-sm backdrop-blur-md"
    >
      <span className="text-muted-foreground">
        {saving ? "Saving…" : `${count} ${count === 1 ? "thing" : "things"} changed, not saved`}
      </span>
      <Button size="xs" variant="ghost" className="h-7" disabled={saving} onClick={() => store.getState().discard()}>
        Discard
      </Button>
      <Button size="xs" className="h-7" disabled={saving} onClick={() => void save()}>
        {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
        Save
      </Button>
    </div>
  );
};
