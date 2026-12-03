import { useState } from "react";
import { Plus, Redo2, Undo2 } from "lucide-react";

import { Button } from "@/core/ui/button";
import { Slider } from "@/core/ui/slider";
import { useDialog } from "@/core/dialogs/registry";
import { useModeStore, useModeStoreApi } from "../../../platform/stores/modeStore";
import { useSceneStore } from "../../../platform/stores/sceneStore";
import { labelCss } from "../render/draftColors";
import { useMaskDesignStore, useMaskDesignStoreApi } from "../store/maskDesignStore";

/**
 * The open mask session as a staging entry in the layer panel, beside the
 * mesh designer's: the draft renders in the scene like a layer, so it is
 * managed where layers are — its objects, the draft's opacity, discard and
 * commit. The tools are the in-viewport `MaskDesignToolbar`. Null without a
 * session.
 */
export const MaskStagingCard = () => {
  const session = useMaskDesignStore((s) => s.session);
  const instances = useMaskDesignStore((s) => s.instances);
  const activeId = useMaskDesignStore((s) => s.activeId);
  const opacity = useMaskDesignStore((s) => s.draftOpacity);
  const canUndo = useMaskDesignStore((s) => s.canUndo);
  const canRedo = useMaskDesignStore((s) => s.canRedo);
  const committing = useMaskDesignStore((s) => s.committing);
  const maskApi = useMaskDesignStoreApi();
  const interactionMode = useModeStore((s) => s.interactionMode);
  const designTarget = useModeStore((s) => s.designTarget);
  const modeApi = useModeStoreApi();
  const sceneId = useSceneStore((s) => s.id);
  const sourceVisible = useSceneStore(
    (s) => s.layers.some((layer) => layer.id === session?.sourceLayerId),
  );
  const { openDialog } = useDialog();
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  if (!session) return null;

  const drawing = interactionMode === "DESIGN" && designTarget === "mask";
  const close = () => {
    maskApi.getState().end();
    const mode = modeApi.getState();
    mode.setDesignTarget("mesh");
    if (mode.interactionMode === "DESIGN") mode.setInteractionMode("NAVIGATE");
    setConfirmDiscard(false);
  };

  return (
    <div className="pointer-events-auto mb-1 flex flex-col gap-0.5 rounded-md border border-success/25 bg-background/80 px-2 py-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <span
          className="text-[10px] font-medium uppercase text-success/90"
          title="Uncommitted mask — commits as a new instance mask"
        >
          Mask staging
        </span>
        <span className="text-[10px] tabular-nums text-muted-foreground">
          {instances.length} object{instances.length === 1 ? "" : "s"}
        </span>
      </div>
      <span className="truncate text-[10px] text-muted-foreground" title="The image the mask is drawn on">
        on {session.sourceLabel}
      </span>
      {!sourceVisible && (
        <span className="text-[10px] text-warning/90">The image this mask is drawn on is no longer in the scene.</span>
      )}
      {instances.length === 0 ? (
        <span className="text-[10px] text-muted-foreground">Nothing drawn yet — hold B in the 2D view and paint.</span>
      ) : (
        <div className="flex max-h-40 flex-col overflow-y-auto">
          {instances.map((instance) => (
            <button
              key={instance.id}
              type="button"
              className={`flex items-center gap-2 rounded px-1 py-0.5 text-left text-[11px] hover:bg-muted/50 ${
                instance.id === activeId ? "bg-muted/60" : ""
              }`}
              title="Make it the object paint writes"
              onClick={() => maskApi.getState().setActiveId(instance.id)}
            >
              <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: labelCss(instance.id) }} />
              <span className="flex-1 tabular-nums">#{instance.id}</span>
              <span className="tabular-nums text-muted-foreground">{instance.voxels.toLocaleString()} vx</span>
            </button>
          ))}
        </div>
      )}
      <div className="flex items-center gap-2" title="How opaque the draft is drawn">
        <span className="text-[10px] uppercase text-muted-foreground">Opacity</span>
        <Slider
          className="flex-1"
          min={0.1}
          max={1}
          step={0.05}
          value={[opacity]}
          onValueChange={([value]) => maskApi.getState().setDraftOpacity(value)}
        />
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-1">
        <Button
          size="xs"
          disabled={committing || instances.length === 0}
          onClick={() => {
            const state = maskApi.getState();
            if (!state.editor) return;
            openDialog(
              "commitmaskdesign",
              {
                sceneId,
                grid: session.grid,
                chunks: state.editor.snapshot(),
                imageDatasetId: session.imageDatasetId,
                sourceLabel: session.sourceLabel,
                objectCount: state.instances.length,
                onBusy: (busy) => maskApi.getState().setCommitting(busy),
                onCommitted: close,
              },
              { size: "small" },
            );
          }}
        >
          {committing ? "Committing…" : "Commit mask"}
        </Button>
        <Button size="xs" variant="ghost" className="h-6 w-6 p-0" title="Undo (⌘Z)" disabled={committing || !canUndo} onClick={() => maskApi.getState().undo()}>
          <Undo2 className="h-3.5 w-3.5" />
        </Button>
        <Button size="xs" variant="ghost" className="h-6 w-6 p-0" title="Redo (⇧⌘Z)" disabled={committing || !canRedo} onClick={() => maskApi.getState().redo()}>
          <Redo2 className="h-3.5 w-3.5" />
        </Button>
        {!drawing && (
          <Button
            size="xs"
            variant="outline"
            disabled={committing}
            title="Back to drawing this mask"
            onClick={() => {
              const mode = modeApi.getState();
              mode.setDesignTarget("mask");
              mode.setDisplayMode("2D");
              mode.setInteractionMode("DESIGN");
            }}
          >
            Draw
          </Button>
        )}
        <Button
          size="xs"
          variant="outline"
          title="Start a new object (N)"
          disabled={committing}
          onClick={() => maskApi.getState().newId()}
        >
          <Plus className="h-3 w-3" />
          <span className="text-[10px]">New object</span>
        </Button>
        <Button
          size="xs"
          variant={confirmDiscard ? "destructive" : "ghost"}
          disabled={committing}
          onClick={() => (confirmDiscard || instances.length === 0 ? close() : setConfirmDiscard(true))}
          onBlur={() => setConfirmDiscard(false)}
        >
          {confirmDiscard ? "Discard the mask?" : "Discard"}
        </Button>
      </div>
    </div>
  );
};
