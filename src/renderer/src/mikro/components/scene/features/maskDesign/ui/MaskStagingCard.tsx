import { useState } from "react";
import { Plus, Redo2, Trash2, Undo2 } from "lucide-react";

import { Button } from "@/core/ui/button";
import { Slider } from "@/core/ui/slider";
import { useDialog } from "@/core/dialogs/registry";
import { useModeStore, useModeStoreApi } from "../../../platform/stores/modeStore";
import { useSceneStore, useSceneStoreApi } from "../../../platform/stores/sceneStore";
import { useViewerStoreApi } from "../../../platform/stores/viewerStore";
import type { MaskSource } from "../commit/maskDatasetInput";
import { labelCss } from "../render/draftColors";
import { PROVISIONAL_ID_BASE } from "../store/ids";
import { correctedOn, imagesUnder } from "../session/maskImage";
import { displayId, useMaskDesignStore, useMaskDesignStoreApi, type MaskSession } from "../store/maskDesignStore";

/**
 * The open mask session as a staging entry in the layer panel, beside the
 * mesh designer's: the draft renders in the scene like a layer, so it is
 * managed where layers are — its objects, the draft's opacity, discard and
 * commit. The tools are the in-viewport `MaskDesignToolbar`. Null without a
 * session.
 */
export const MaskStagingCard = () => {
  const session = useMaskDesignStore((s) => s.session);
  const allInstances = useMaskDesignStore((s) => s.instances);
  const changedChunks = useMaskDesignStore((s) => s.changedChunks);
  const remapped = useMaskDesignStore((s) => s.remapped);
  const activeId = useMaskDesignStore((s) => s.activeId);
  const opacity = useMaskDesignStore((s) => s.draftOpacity);
  const outline = useMaskDesignStore((s) => s.draftOutline);
  const canUndo = useMaskDesignStore((s) => s.canUndo);
  const canRedo = useMaskDesignStore((s) => s.canRedo);
  const committing = useMaskDesignStore((s) => s.committing);
  const maskApi = useMaskDesignStoreApi();
  const interactionMode = useModeStore((s) => s.interactionMode);
  const designTarget = useModeStore((s) => s.designTarget);
  const modeApi = useModeStoreApi();
  const sceneId = useSceneStore((s) => s.id);
  const sceneApi = useSceneStoreApi();
  const viewerApi = useViewerStoreApi();
  const sourceVisible = useSceneStore(
    (s) => s.layers.some((layer) => layer.id === session?.sourceLayerId),
  );
  const { openDialog } = useDialog();
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  if (!session) return null;
  const editing = session.mode === "edit";
  // Editing, a base object's count would cover only the chunks touched: list the new ones.
  const instances = editing ? allInstances.filter((instance) => instance.id >= PROVISIONAL_ID_BASE) : allInstances;
  const canCommit = editing ? changedChunks > 0 || remapped > 0 : instances.length > 0;

  /** What the mask is judged on, as the scene shows it now. */
  const imageNow = ({ image, base, grid }: MaskSession): MaskSource | null => {
    const { layers } = sceneApi.getState();
    const mask = layers.find((layer) => layer.id === base?.layerId);
    return mask ? correctedOn(imagesUnder(mask, grid, layers), grid, viewerApi.getState().dataLayerId) : image;
  };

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
          title={editing ? "Uncommitted edits — commit as a new instance mask; the original stays" : "Uncommitted mask — commits as a new instance mask"}
        >
          {editing ? "Mask correction" : "Mask staging"}
        </span>
        <span className="text-[10px] tabular-nums text-muted-foreground">
          {editing
            ? `${changedChunks} chunk${changedChunks === 1 ? "" : "s"} changed${remapped > 0 ? `, ${remapped} object${remapped === 1 ? "" : "s"} merged or deleted` : ""}`
            : `${instances.length} object${instances.length === 1 ? "" : "s"}`}
        </span>
      </div>
      <span
        className="truncate text-[10px] text-muted-foreground"
        title={editing ? "The mask being edited" : "The image the mask is drawn on"}
      >
        {editing ? "correcting" : "on"} {session.sourceLabel}
      </span>
      {!sourceVisible && (
        <span className="text-[10px] text-warning/90">
          {editing ? "The mask being edited is no longer in the scene." : "The image this mask is drawn on is no longer in the scene."}
        </span>
      )}
      {editing && !session.imageLayerId && (
        <span className="text-[10px] text-muted-foreground">No image layer matches this mask, so the wand has nothing to read.</span>
      )}
      {instances.length === 0 ? (
        <span className="text-[10px] text-muted-foreground">
          {editing
            ? "Paint on an object to grow it, erase to cut it back; pick one (I) or start a new one (N)."
            : "Nothing drawn yet — hold B in the 2D view and paint."}
        </span>
      ) : (
        <div className="flex max-h-40 flex-col overflow-y-auto">
          {instances.map((instance) => (
            <div
              key={instance.id}
              className={`group flex items-center gap-1 rounded hover:bg-muted/50 ${instance.id === activeId ? "bg-muted/60" : ""}`}
            >
              <button
                type="button"
                className="flex flex-1 items-center gap-2 px-1 py-0.5 text-left text-[11px]"
                title="Make it the object paint writes"
                onClick={() => maskApi.getState().setActiveId(instance.id)}
              >
                <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: labelCss(instance.id) }} />
                <span className="flex-1 tabular-nums">{displayId(session, instance.id)}</span>
                <span className="tabular-nums text-muted-foreground">{instance.voxels.toLocaleString()} vx</span>
              </button>
              <button
                type="button"
                className="invisible rounded p-0.5 text-muted-foreground hover:text-destructive group-hover:visible"
                title="Delete this object, everywhere in the mask (undo brings it back)"
                disabled={committing}
                onClick={() => maskApi.getState().deleteObject(instance.id)}
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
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
        <button
          type="button"
          aria-pressed={outline}
          className={`rounded px-1 text-[10px] uppercase ${outline ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground"}`}
          title="Draw objects by their edge, so the image under the mask shows — O"
          onClick={() => maskApi.getState().setDraftOutline(!outline)}
        >
          Outline
        </button>
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-1">
        <Button
          size="xs"
          disabled={committing || !canCommit}
          onClick={() => {
            const state = maskApi.getState();
            if (!state.editor) return;
            openDialog(
              "commitmaskdesign",
              {
                sceneId,
                grid: session.grid,
                chunks: state.editor.snapshot(),
                remap: state.editor.idRemap(),
                image: imageNow(session),
                base: session.base,
                sourceLabel: session.sourceLabel,
                objectCount: instances.length,
                onBusy: (busy) => maskApi.getState().setCommitting(busy),
                onCommitted: () => {
                  maskApi.getState().committed();
                  close();
                },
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
              if (!mode.flatPanels) mode.setDisplayMode("2D");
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
          onClick={() => (confirmDiscard || !canCommit ? close() : setConfirmDiscard(true))}
          onBlur={() => setConfirmDiscard(false)}
        >
          {confirmDiscard ? (editing ? "Discard the edits?" : "Discard the mask?") : "Discard"}
        </Button>
      </div>
    </div>
  );
};
