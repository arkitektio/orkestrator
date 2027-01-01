import { useEffect, type ReactNode } from "react";
import { CopyPlus, Layers2, Plus, Redo2, Trash2, Undo2 } from "lucide-react";

import { Button } from "@/core/ui/button";
import { ButtonGroup } from "@/core/ui/button-group";
import { Slider } from "@/core/ui/slider";
import { Switch } from "@/core/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "@/core/ui/toggle-group";
import { useViewportRef } from "../../../platform/input/sceneInput";
import { viewportHasKeys } from "../../../platform/input/sceneKeys";
import { isTypingTarget } from "../../../platform/input/keyboardTarget";
import { useTabCloseGuard } from "@/core/tabs/closeGuard";
import { useModeStore, useModeStoreApi } from "../../../platform/stores/modeStore";
import { labelCss } from "../render/draftColors";
import {
  MAX_BRUSH_RADIUS,
  MIN_BRUSH_RADIUS,
  displayId,
  useMaskDesignStore,
  useMaskDesignStoreApi,
} from "../store/maskDesignStore";
import { MASK_TOOLS, maskToolById } from "../tools/registry";
import type { WandMetric } from "../tools/wand";
import { BarTooltip } from "../../../platform/layerui/BarTooltip";
import { MaskSessionHost } from "./MaskSessionHost";

/**
 * The mask designer's tools, in the scene's bottom bar beside the mode
 * controls like the annotate palette: icon buttons in one pill, the selected
 * tool's knobs and one status line above it. Shown only while DESIGN shapes
 * a mask (`modeStore.designTarget`). The session
 * itself — its objects, discard, commit — is the staging card in the layer
 * panel (`MaskStagingCard`).
 */

const panelClass =
  "pointer-events-auto flex flex-col gap-1 rounded-md border border-background/10 bg-background/60 px-2 py-1.5 backdrop-blur-md";

const Row = ({ label, title, children }: { label: string; title: string; children: ReactNode }) => (
  <div className="flex items-center gap-2" title={title}>
    <span className="w-14 select-none text-right text-[10px] font-medium uppercase text-muted-foreground">{label}</span>
    {children}
  </div>
);

/** A slider with its readout, the panel's common row. */
const SliderRow = ({
  label,
  title,
  min,
  max,
  step,
  value,
  readout,
  onChange,
}: {
  label: string;
  title: string;
  min: number;
  max: number;
  step: number;
  value: number;
  readout: string;
  onChange: (value: number) => void;
}) => (
  <Row label={label} title={title}>
    <Slider className="w-32" min={min} max={max} step={step} value={[value]} onValueChange={([next]) => onChange(next)} />
    <span className="w-8 select-none text-[10px] tabular-nums text-muted-foreground">{readout}</span>
  </Row>
);

const WAND_METRICS: { value: WandMetric; label: string; title: string }[] = [
  { value: "similar", label: "Similar", title: "Grow over voxels about as bright as the one clicked" },
  { value: "bright", label: "Brighter", title: "Grow over voxels at least about as bright as the one clicked" },
  { value: "dark", label: "Darker", title: "Grow over voxels at most about as bright as the one clicked" },
];

/** The wand's metric, in the path enhancers' words: what joins, how strictly, edges. */
const WandPanel = () => {
  const options = useMaskDesignStore((s) => s.wandOptions);
  const smooth = useMaskDesignStore((s) => s.wandSmooth);
  const maskApi = useMaskDesignStoreApi();
  const set = maskApi.getState().setWandOptions;
  return (
    <>
      <Row label="Grow" title="What the region grows over">
        <ToggleGroup
          type="single"
          size="sm"
          value={options.metric}
          onValueChange={(value) => value && set({ metric: value as WandMetric })}
        >
          {WAND_METRICS.map((metric) => (
            <ToggleGroupItem key={metric.value} value={metric.value} title={metric.title} className="h-5 px-2 text-[10px]">
              {metric.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </Row>
      <SliderRow
        label="Tolerance"
        title="How different from the clicked voxel a voxel may be and still join, as a share of the image's range around the click"
        min={0}
        max={0.6}
        step={0.005}
        value={options.tolerance}
        readout={options.tolerance.toFixed(2)}
        onChange={(tolerance) => set({ tolerance })}
      />
      <SliderRow
        label="Edges"
        title="How strongly an edge in the image stops the region (0: edges do not matter)"
        min={0}
        max={1}
        step={0.01}
        value={options.edges}
        readout={options.edges.toFixed(2)}
        onChange={(edges) => set({ edges })}
      />
      <SliderRow
        label="Smooth"
        title="Blur passes over the image before the wand reads it: steadier regions on noisy data"
        min={0}
        max={4}
        step={1}
        value={smooth}
        readout={String(smooth)}
        onChange={(value) => maskApi.getState().setWandSmooth(value)}
      />
      <Row label="Holes" title="Close the holes the region surrounds">
        <Switch checked={options.fillHoles} onCheckedChange={(fillHoles) => set({ fillHoles })} />
      </Row>
    </>
  );
};

/** Brush radius steps for `[` and `]`: about 20 % a press, at least half a voxel. */
const stepRadius = (radius: number, direction: 1 | -1) =>
  direction > 0 ? Math.max(radius + 0.5, radius * 1.2) : Math.min(radius - 0.5, radius / 1.2);

/**
 * What an open session needs from outside the canvas (`MaskSessionHost`).
 * Apart from the toolbar: a host may move the toolbar to another place in the
 * page (the quad's bottom bar), and the session's reader must not go with it.
 */
export const MaskDesignHost = () => {
  const session = useMaskDesignStore((s) => s.session !== null);
  return session ? (
    <>
      <MaskSessionHost />
      <MaskUnsavedGuard />
    </>
  ) : null;
};

/**
 * Painted voxels live only in this window until committed: the tab says so
 * with its dot, and closing it, leaving the page in it or quitting asks
 * first (`useTabCloseGuard`). A commit needs its dialog, so there is no
 * "save and close"; "without saving" ends the session.
 */
const MaskUnsavedGuard = () => {
  const changedChunks = useMaskDesignStore((s) => s.changedChunks);
  const remapped = useMaskDesignStore((s) => s.remapped);
  const editing = useMaskDesignStore((s) => s.session?.mode === "edit");
  const maskApi = useMaskDesignStoreApi();
  const modeApi = useModeStoreApi();
  const dirty = changedChunks > 0 || remapped > 0;
  useTabCloseGuard(
    dirty
      ? {
          description: editing
            ? "The mask correction is not committed yet."
            : "The mask being drawn is not committed yet.",
          discard: () => {
            maskApi.getState().end();
            const mode = modeApi.getState();
            mode.setDesignTarget("mesh");
            if (mode.interactionMode === "DESIGN") mode.setInteractionMode("NAVIGATE");
          },
        }
      : null,
  );
  return null;
};

export const MaskDesignToolbar = () => {
  const interactionMode = useModeStore((s) => s.interactionMode);
  const displayMode = useModeStore((s) => s.displayMode);
  const flatPanels = useModeStore((s) => s.flatPanels);
  const target = useModeStore((s) => s.designTarget);
  const selectedTool = useModeStore((s) => s.selectedMaskTool);
  const heldTool = useModeStore((s) => s.maskTool);
  const selectMaskTool = useModeStore((s) => s.selectMaskTool);
  const session = useMaskDesignStore((s) => s.session);
  const message = useMaskDesignStore((s) => s.message);
  const activeId = useMaskDesignStore((s) => s.activeId);
  const brushRadius = useMaskDesignStore((s) => s.brushRadius);
  const protectOthers = useMaskDesignStore((s) => s.protectOthers);
  const volumetric = useMaskDesignStore((s) => s.volumetric);
  const canUndo = useMaskDesignStore((s) => s.canUndo);
  const canRedo = useMaskDesignStore((s) => s.canRedo);
  const maskApi = useMaskDesignStoreApi();

  const viewport = useViewportRef();
  const live = interactionMode === "DESIGN" && target === "mask" && session !== null;

  // The mask's keys, while it has DESIGN: undo / redo, a new object, the
  // brush size, copy from the nearest slice (C), fill between slices (T),
  // outlines (O), through the slices (3). Never from an input.
  useEffect(() => {
    if (!live) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (isTypingTarget(event.target as { tagName?: string; isContentEditable?: boolean } | null) || !viewportHasKeys(viewport.current)) return;
      const mask = maskApi.getState();
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "z") {
        event.preventDefault();
        if (event.shiftKey) mask.redo();
        else mask.undo();
        return;
      }
      if (event.metaKey || event.ctrlKey || event.altKey || event.repeat) return;
      // Delete only, never Backspace: that one deletes selected annotations (`RoiDeleteKeybinding`).
      if (event.key === "Delete") {
        event.preventDefault();
        mask.deleteObject();
      } else if (event.key.toLowerCase() === "n") mask.newId();
      else if (event.key.toLowerCase() === "c") mask.copyFromNearestSlice();
      else if (event.key.toLowerCase() === "t") mask.fillBetweenSlices();
      else if (event.key.toLowerCase() === "o") mask.setDraftOutline(!mask.draftOutline);
      else if (event.key === "3") mask.setVolumetric(!mask.volumetric);
      else if (event.key === "]") mask.setBrushRadius(stepRadius(mask.brushRadius, 1));
      else if (event.key === "[") mask.setBrushRadius(stepRadius(mask.brushRadius, -1));
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [live, maskApi, viewport]);

  if (!live) return null;

  const tool = maskToolById(selectedTool);
  const brush = selectedTool === "paint" || selectedTool === "erase";
  const wand = selectedTool === "wand";

  const knobs = brush || wand || selectedTool === "lasso" || selectedTool === "fill";
  /** One icon button of the bar, the annotate palette's size. */
  const barButton = (key: string, label: string, onClick: () => void, children: ReactNode, options: { active?: boolean; disabled?: boolean } = {}) => (
    <BarTooltip key={key} label={label}>
      <Button
        variant={options.active ? "default" : "outline"}
        size="xs"
        disabled={options.disabled}
        className={options.active ? "h-7 min-w-8 px-1.5" : "h-7 min-w-8 bg-background px-1.5"}
        onClick={onClick}
      >
        {children}
      </Button>
    </BarTooltip>
  );

  return (
    <div className="pointer-events-auto relative flex items-center gap-2 rounded-lg border border-background/10 bg-background/40 p-1 backdrop-blur-md">
      {/* Above the bar, right-aligned like the annotate palette's line: the
          selected tool's knobs, then what it does. */}
      <div className="absolute bottom-full right-0 mb-1.5 flex w-max flex-col items-end gap-1">
        {knobs && (
          <div className={panelClass}>
            {wand && <WandPanel />}
            {brush && (
              <Row label="Size" title="Brush radius in image voxels ([ and ] step it)">
                <Slider
                  className="w-32"
                  min={Math.log(MIN_BRUSH_RADIUS)}
                  max={Math.log(MAX_BRUSH_RADIUS)}
                  step={0.01}
                  value={[Math.log(brushRadius)]}
                  onValueChange={([value]) => maskApi.getState().setBrushRadius(Math.exp(value))}
                />
                <span className="w-8 select-none text-[10px] tabular-nums text-muted-foreground">
                  {brushRadius < 10 ? brushRadius.toFixed(1) : Math.round(brushRadius)}
                </span>
              </Row>
            )}
            {(brush || selectedTool === "fill") && (
              <Row
                label="3D"
                title={
                  selectedTool === "fill"
                    ? "Fill the region through the slices it runs on into, not just this one (3)"
                    : "Paint a ball, not a disc: the brush reaches the slices within its radius (3)"
                }
              >
                <Switch checked={volumetric} onCheckedChange={(on) => maskApi.getState().setVolumetric(on)} />
              </Row>
            )}
            <Row
              label="Protect"
              title={
                selectedTool === "erase"
                  ? "Erase only the active object, never its neighbours"
                  : "Paint and fill only background, never over other objects"
              }
            >
              <Switch checked={protectOthers} onCheckedChange={(on) => maskApi.getState().setProtectOthers(on)} />
            </Row>
          </div>
        )}
        <div className="pointer-events-none max-w-md rounded-md bg-background/50 px-2 py-0.5 text-right backdrop-blur-md">
          <span className="text-[10px] text-foreground/70">
            {message ? (
              <span className="text-warning/90">{message}</span>
            ) : displayMode !== "2D" && !flatPanels ? (
              <span className="text-warning/90">The mask tools work in the 2D view</span>
            ) : heldTool && tool ? (
              <span className="text-success/90">{tool.hint}</span>
            ) : tool ? (
              `Hold ${tool.key.toUpperCase()} ${displayMode !== "2D" ? "in a slice panel " : ""}— ${tool.hint.charAt(0).toLowerCase()}${tool.hint.slice(1)}`
            ) : (
              "Navigate freely — hold a tool's key to use it"
            )}
          </span>
        </div>
      </div>
      <ButtonGroup>
        {MASK_TOOLS.map(({ id, label, key, icon: Icon, shortcut }) =>
          barButton(
            id,
            `${label} — ${shortcut.description} (hold ${key.toUpperCase()})`,
            () => selectMaskTool(id),
            <Icon className="h-3.5 w-3.5" />,
            { active: heldTool === id || selectedTool === id },
          ),
        )}
      </ButtonGroup>
      <ButtonGroup>
        {barButton(
          "active",
          "The object paint writes — click to pick one from the mask (I)",
          () => selectMaskTool("pick"),
          <>
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: labelCss(activeId) }} />
            <span className="text-[10px] tabular-nums">{displayId(session, activeId)}</span>
          </>,
        )}
        {barButton("new", "Start a new object (N)", () => maskApi.getState().newId(), <Plus className="h-3.5 w-3.5" />)}
        {barButton(
          "delete",
          "Delete the active object, everywhere in the mask (Del; undo brings it back)",
          () => maskApi.getState().deleteObject(),
          <Trash2 className="h-3.5 w-3.5" />,
        )}
      </ButtonGroup>
      <ButtonGroup>
        {barButton(
          "copy",
          "Copy the active object onto this slice from the nearest slice that has it (C)",
          () => maskApi.getState().copyFromNearestSlice(),
          <CopyPlus className="h-3.5 w-3.5" />,
        )}
        {barButton(
          "between",
          "Fill in the active object on the slices between the ones it is drawn on (T)",
          () => maskApi.getState().fillBetweenSlices(),
          <Layers2 className="h-3.5 w-3.5" />,
        )}
      </ButtonGroup>
      <ButtonGroup>
        {barButton("undo", "Undo (⌘Z)", () => maskApi.getState().undo(), <Undo2 className="h-3.5 w-3.5" />, { disabled: !canUndo })}
        {barButton("redo", "Redo (⇧⌘Z)", () => maskApi.getState().redo(), <Redo2 className="h-3.5 w-3.5" />, { disabled: !canRedo })}
      </ButtonGroup>
    </div>
  );
};

