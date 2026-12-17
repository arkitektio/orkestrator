import { VIEW_LABELS, type ViewPreset } from "@/core/data/scene/camera/viewPresets";
import { BarTooltip } from "@/core/data/scene/chrome/BarTooltip";
import { ScaleBarView } from "@/core/data/scene/chrome/ScaleBar";
import { RekuestSpace } from "@/core/linkers";
import { Button } from "@/core/ui/button";
import { ButtonGroup } from "@/core/ui/button-group";
import { Kbd } from "@/core/ui/kbd";
import { CloudUpload, Grid2x2, Grid3x3, Keyboard, type LucideIcon, Move, Plus, Radius, Route, Scan } from "lucide-react";
import type { SpaceFragment } from "../../api/graphql";
import { localPose } from "./stageMath";
import { useStageStore, useStageStoreApi } from "./stageStore";

const BarButton = ({ icon: Icon, label, shortcut, on, onClick }: { icon: LucideIcon; label: string; shortcut?: string; on?: boolean; onClick: () => void }) => (
  <BarTooltip
    label={
      <>
        {label} {shortcut && <Kbd>{shortcut}</Kbd>}
      </>
    }
  >
    <Button size="xs" variant={on ? "default" : "outline"} className={on ? "h-7 w-8 p-0" : "h-7 w-8 bg-background p-0"} aria-label={label} aria-pressed={on} onClick={onClick}>
      <Icon className="h-3.5 w-3.5" />
    </Button>
  </BarTooltip>
);

/** The stage's controls, docked bottom-right as the mikro scene's: where to look from, what is shown, and Add. */
export const StageBar = ({ onAdd }: { onAdd: () => void }) => {
  const store = useStageStoreApi();
  const showGrid = useStageStore((state) => state.showGrid);
  const showSlots = useStageStore((state) => state.showSlots);
  const showReach = useStageStore((state) => state.showReach);
  const showRange = useStageStore((state) => state.showRange);
  const showRoutes = useStageStore((state) => state.showRoutes);
  const autoSave = useStageStore((state) => state.autoSave);
  const { frame, toggleGrid, toggleSlots, toggleReach, toggleRange, toggleRoutes, setShortcuts, toggleAutoSave } = store.getState();
  return (
    <div className="absolute bottom-2 right-2 z-30 flex items-center gap-2 rounded-lg border border-background/10 bg-background/40 p-1 backdrop-blur-md">
      <ButtonGroup>
        {(Object.keys(VIEW_LABELS) as ViewPreset[]).map((view) => (
          <BarTooltip key={view} label={view === "iso" ? "Look from a corner, framing everything" : `Look from the ${view}, framing everything`}>
            <Button size="xs" variant="outline" className="h-7 bg-background px-2 text-xs" onClick={() => frame(view)}>
              {VIEW_LABELS[view]}
            </Button>
          </BarTooltip>
        ))}
      </ButtonGroup>
      <ButtonGroup>
        <BarButton icon={Scan} label="Frame everything" shortcut="F" onClick={() => frame()} />
        <BarButton icon={Grid3x3} label={showGrid ? "Hide the floor grid" : "Show the floor grid"} on={showGrid} onClick={toggleGrid} />
        <BarButton icon={Grid2x2} label={showSlots ? "Hide slots" : "Show every slot: of things, apps and people"} shortcut="L" on={showSlots} onClick={toggleSlots} />
        <BarButton icon={Radius} label={showReach ? "Show reach only for the selected robot" : "Show every robot's reach: where it can get to"} shortcut="R" on={showReach} onClick={toggleReach} />
        <BarButton icon={Move} label={showRange ? "Show range only for the selected robot" : "Show every robot's range: where it may drive"} shortcut="A" on={showRange} onClick={toggleRange} />
        <BarButton icon={Route} label={showRoutes ? "Show routes only for the selected agent" : "Show every taught route: slot to slot, through its teach points"} shortcut="P" on={showRoutes} onClick={toggleRoutes} />
        <BarButton
          icon={CloudUpload}
          label={autoSave ? "Auto-save is on: changes are saved when you leave the stage. Turn it off" : "Save changes by themselves when you leave the stage: switch tabs, leave the window or close it"}
          on={autoSave}
          onClick={toggleAutoSave}
        />
        <BarButton icon={Keyboard} label="Keyboard shortcuts" shortcut="?" onClick={() => setShortcuts(true)} />
      </ButtonGroup>
      <Button size="xs" className="h-7" onClick={onAdd}>
        <Plus className="h-3.5 w-3.5" />
        Add
      </Button>
    </div>
  );
};

/** The room's name and what is in it, placed as a mikro scene's title. */
export const StageTitle = ({ space }: { space: SpaceFragment }) => {
  const count = space.placements.length;
  const waiting = space.placements.filter((placement) => !localPose(placement)).length;
  return (
    <div className="pointer-events-none absolute left-3 top-3 z-30 flex w-1/2 flex-col gap-0.5">
      <RekuestSpace.DetailLink object={space} className="pointer-events-auto self-start max-w-full truncate break-all text-3xl font-semibold leading-tight">
        {space.name}
      </RekuestSpace.DetailLink>
      <p className="text-xs text-muted-foreground">
        {count} {count === 1 ? "thing" : "things"}
        {waiting > 0 && ` · ${waiting} not positioned`}
      </p>
    </div>
  );
};

/** The ruler, in meters, or centimeters close up. */
export const StageScaleBar = () => {
  const meters = useStageStore((state) => state.worldUnitsPerPixel);
  // The ruler is about 120 px long: under a meter it reads in centimeters.
  const close = meters * 120 < 1;
  return <ScaleBarView worldUnitsPerPixel={close ? meters * 100 : meters} unitLabel={close ? "cm" : "m"} />;
};
