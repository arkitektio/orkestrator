import { reportErrorAs } from "@/core/notify";
import { Button } from "@/core/ui/button";
import { ButtonGroup } from "@/core/ui/button-group";
import { cn } from "@/core/util/utils";
import {
  Hand,
  Pin,
  ScanEye,
  SquarePen,
  Target,
  Boxes,
  type LucideIcon,
} from "lucide-react";
import {
  hasProbeableLayer,
  isInteractionModeAvailable,
} from "../../features/annotations/modeCompat";
import { viewToPreferredView } from "../../platform/camera/preferredView";
import { useSceneLayoutControl } from "../quad/sceneLayoutContext";
import { useScenePreferencesEditor } from "../../features/animation/useAnimationEditor";
import { InteractionMode, useModeStore } from "../../platform/stores/modeStore";
import { useSceneStore } from "../../platform/stores/sceneStore";
import { BarTooltip } from "../../platform/layerui/BarTooltip";
import { LayerTargetPicker } from "./LayerTargetPicker";
import { SceneSettings } from "./SceneSettings";
import { isRemapActive } from "../../platform/model/displayRemap";

/** Icon per interaction mode for the compact mode control. */
const INTERACTION_ICONS: Record<InteractionMode, LucideIcon> = {
  NAVIGATE: Hand,
  ANNOTATE: SquarePen,
  PROBE: Target,
  DESIGN: Boxes,
};

type ViewChoice = "2D" | "3D" | "Quad";

const VIEW_LABELS: Record<ViewChoice, string> = {
  "2D": "2D view",
  "3D": "3D view",
  Quad: "Quad view: XY, XZ and YZ slices beside the 3D view, linked by one cursor",
};

/**
 * The view switch: one pill, a thumb that slides behind the view you are in.
 * Reads as a state, not as a button that might name where you would go. Two
 * stops, or three where the host offers the quad (`Scene.Viewport layouts`).
 */
const ViewSwitch = ({
  options,
  value,
  onChange,
}: {
  options: readonly ViewChoice[];
  value: ViewChoice;
  onChange: (view: ViewChoice) => void;
}) => {
  const index = Math.max(0, options.indexOf(value));
  return (
    <div
      role="radiogroup"
      aria-label="View"
      className="relative grid h-7 rounded-md bg-background/60 p-0.5 ring-1 ring-foreground/10"
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      <span
        aria-hidden
        className="absolute inset-y-0.5 left-0.5 rounded-[5px] bg-primary shadow-sm transition-transform duration-200 ease-out"
        style={{
          width: `calc((100% - 4px) / ${options.length})`,
          transform: `translateX(${index * 100}%)`,
        }}
      />
      {options.map((view) => (
        <BarTooltip key={view} label={VIEW_LABELS[view]}>
          <button
            type="button"
            role="radio"
            aria-checked={value === view}
            onClick={() => onChange(view)}
            className={cn(
              "relative z-10 text-[11px] font-semibold tracking-tight transition-colors",
              view === "Quad" ? "w-10" : "w-8",
              value === view ? "text-primary-foreground" : "text-foreground/55 hover:text-foreground",
            )}
          >
            {view}
          </button>
        </BarTooltip>
      ))}
    </div>
  );
};

/**
 * The mode controls, docked bottom-right — under the gizmo, which answers the
 * question these controls change: what kind of view you are in and what a
 * pointer gesture does. Renderer-owned HUD, so every host gets them in the
 * same place. Left to right: interaction modes, the hover-probe toggle (only
 * while in PROBE, since it modifies nothing else), the layer picker (data and
 * probe layers), the 2D/3D display toggle, the pin, and the view-settings gear.
 *
 * The layer picker is shown in every mode, not just PROBE: the data layer
 * decides what tasks and new annotations use, and the probe layer decides
 * where DESIGN gestures land.
 *
 * The gear is here rather than in a panel column because it answers the same
 * question as its neighbours — what this view looks like — and a corner is a
 * cheaper place to look than a foldable card on the far side of the canvas.
 *
 * The pin travels with the display toggle because it is about exactly that:
 * which view the scene opens in for everyone. A preference, not a lock —
 * anyone can still switch once the scene is up. Saving also refreshes the
 * scene's tile from the current canvas.
 */
export const SceneModeControls = () => {
  const displayMode = useModeStore((s) => s.displayMode);
  const setDisplayMode = useModeStore((s) => s.setDisplayMode);
  const interactionModeOptions = useModeStore((s) => s.interactionModeOptions);
  const interactionMode = useModeStore((s) => s.interactionMode);
  const setInteractionMode = useModeStore((s) => s.setInteractionMode);
  const probeFollowsCursor = useModeStore((s) => s.probeFollowsCursor);
  const setProbeFollowsCursor = useModeStore((s) => s.setProbeFollowsCursor);
  // A SCALAR subscription (P9c/P17): only the boolean gates the mode options,
  // and the `layers` array changes identity on every per-tick layer edit.
  const probeable = useSceneStore((state) => hasProbeableLayer(state.layers));
  // DESIGN is not offered under an axis remap (`modeCompat.ts`).
  const remapped = useSceneStore((state) => isRemapActive(state.displayRemap));

  // The quad is a LAYOUT the host offers, not a display mode: in it this
  // scope is the 3D panel (`shell/quad`).
  const layoutControl = useSceneLayoutControl();
  const layout = layoutControl?.layout ?? "single";
  const view: ViewChoice = layout === "quad" ? "Quad" : displayMode;
  const viewOptions: readonly ViewChoice[] = layoutControl ? ["2D", "3D", "Quad"] : ["2D", "3D"];
  const onView = (next: ViewChoice) => {
    if (next === "Quad") {
      setDisplayMode("3D");
      layoutControl?.setLayout("quad");
      return;
    }
    layoutControl?.setLayout("single");
    setDisplayMode(next);
  };

  const preferredView = useSceneStore((state) => state.preferredView);
  const { savePreferredView, saving } = useScenePreferencesEditor();
  const currentPreferredView = viewToPreferredView(layout, displayMode);
  const isDefaultView = preferredView === currentPreferredView;
  const onPinView = () =>
    void savePreferredView(currentPreferredView).catch(reportErrorAs("Couldn't pin the view"));

  // An option that would be inert is not offered — see `features/annotations/modeCompat.ts`.
  const modeContext = {
    displayMode,
    hasProbeableLayer: probeable,
    remapped,
  };
  const availableModes = interactionModeOptions.filter((mode) =>
    isInteractionModeAvailable(mode.value, modeContext),
  );

  return (
    <div className="pointer-events-auto flex items-center gap-2 rounded-lg border border-background/10 bg-background/40 p-1 backdrop-blur-md">
      {/* Interaction modes — iconified switches. */}
      <ButtonGroup>
        {availableModes.map((mode) => {
          const Icon = INTERACTION_ICONS[mode.value];
          const active = interactionMode === mode.value;
          return (
            // The buttons are icon-only, so the tooltip carries the whole
            // explanation — the descriptions used to go unshown entirely.
            <BarTooltip
              key={mode.value}
              label={mode.description ? `${mode.label} — ${mode.description}` : mode.label}
            >
              <Button
                variant={active ? "default" : "outline"}
                size={"xs"}
                className={active ? "h-7 w-8 p-0" : "h-7 w-8 bg-background p-0"}
                onClick={() => setInteractionMode(mode.value)}
              >
                <Icon className="h-3.5 w-3.5" />
              </Button>
            </BarTooltip>
          );
        })}
      </ButtonGroup>

      {/* Hover-to-probe — what used to be the separate AUTO_PROBE mode. Hover
          updates the readout only; the camera pivot still follows clicks. */}
      {interactionMode === "PROBE" && (
        <BarTooltip label="Update the probe continuously as the cursor moves">
          <Button
            variant={probeFollowsCursor ? "default" : "outline"}
            size={"xs"}
            className={probeFollowsCursor ? "h-7 w-8 p-0" : "h-7 w-8 bg-background p-0"}
            onClick={() => setProbeFollowsCursor(!probeFollowsCursor)}
          >
            <ScanEye className="h-3.5 w-3.5" />
          </Button>
        </BarTooltip>
      )}

      {probeable && <LayerTargetPicker />}

      <ViewSwitch options={viewOptions} value={view} onChange={onView} />
      <BarTooltip
        label={
          isDefaultView
            ? `This scene opens in ${view}`
            : `Open this scene in ${view} by default (and snapshot the current view)`
        }
      >
        <Button
          variant={"outline"}
          size={"xs"}
          className={
            isDefaultView ? "h-7 bg-background text-brand" : "h-7 bg-background text-foreground/60"
          }
          onClick={onPinView}
          disabled={saving}
        >
          <Pin className="h-3.5 w-3.5" />
        </Button>
      </BarTooltip>

      <SceneSettings />
    </div>
  );
};
