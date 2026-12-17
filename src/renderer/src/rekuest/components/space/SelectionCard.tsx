import { BarTooltip } from "@/core/data/scene/chrome/BarTooltip";
import { Button } from "@/core/ui/button";
import { ButtonGroup } from "@/core/ui/button-group";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/core/ui/dropdown-menu";
import { Kbd } from "@/core/ui/kbd";
import { ArrowDownToLine, Check, Ellipsis, type LucideIcon, Move3d, RotateCcw, RotateCw, Scaling, Unlink, X } from "lucide-react";
import { TakenLock, useTakenLocks } from "../lock/TakenLocks";
import { RangeFields } from "./RangeFields";
import { SizeFields } from "./SizeFields";
import { TeachRoute } from "./TeachRoute";
import { type ThingActions, ThingMenuItems } from "./StageMenu";
import { type Placement, resizable } from "./StagedPlacement";
import { type Tool, useStageStore, useStageStoreApi } from "./stageStore";
import type { AgentBody } from "./useBodies";

/** How far one press of a turn button, or an arrow key, turns a thing. */
export const TURN_STEP = 15;

const TOOLS: { tool: Tool; label: string; shortcut: string; icon: LucideIcon }[] = [
  { tool: "move", label: "Move", shortcut: "M", icon: Move3d },
  { tool: "turn", label: "Turn", shortcut: "T", icon: RotateCw },
  { tool: "resize", label: "Resize", shortcut: "S", icon: Scaling },
];

const hintOf = (tool: Tool, free: boolean): string => {
  if (tool === "move") return free ? "Drag the arrows, or use the arrow keys" : "Drag it, or use the arrow keys";
  if (tool === "turn") return free ? "Drag the rings, or use ← →" : "Drag the ring, or use ← →";
  return "Drag the handles, type its size, or use ↑ ↓";
};

/** Where a thing is, in words: on what, in which slot, or on the floor. */
export const whereOf = (placement: Placement, free: boolean): string => {
  if (placement.on) return `on ${placement.on.name}${placement.slot && !placement.slot.dynamic ? `, in ${placement.slot.name}` : ""}`;
  return free ? "detached" : "on the floor";
};

/** The selected thing, over the foot of the stage: what it is, where it stands, and what to do with it. */
export const SelectionCard = ({
  placement,
  body,
  actions,
  onTurn,
  onResize,
}: {
  placement: Placement;
  body: AgentBody | undefined;
  actions: ThingActions;
  onTurn: (degrees: number) => void;
  onResize: (extent: [number, number, number]) => void;
}) => {
  const chosen = useStageStore((state) => state.tool);
  const store = useStageStoreApi();
  const free = actions.isFree(placement);
  const canResize = resizable(placement);
  const tool = chosen === "resize" && !canResize ? "move" : chosen;
  const quiet = "h-7 w-8 bg-background p-0";
  // Whoever moves it says where it is: nothing to set until that stopped.
  const moved = useTakenLocks(placement.agent.id).find((lock) => lock.key === "moving");
  if (moved) {
    return (
      <div className="absolute bottom-14 left-1/2 z-30 flex max-w-[calc(100%-1rem)] -translate-x-1/2 flex-wrap items-center justify-center gap-2 rounded-lg border border-background/10 bg-background/60 p-1 px-3 backdrop-blur-md">
        <p className="truncate text-xs font-medium">{placement.agent.name}</p>
        <TakenLock lock={moved} />
      </div>
    );
  }
  return (
    <div className="absolute bottom-14 left-1/2 z-30 flex max-w-[calc(100%-1rem)] -translate-x-1/2 flex-wrap items-center justify-center gap-2 rounded-lg border border-background/10 bg-background/60 p-1 pl-3 backdrop-blur-md">
      <div className="min-w-0 max-w-56">
        <p className="truncate text-xs font-medium">{placement.agent.name}</p>
        <p className="truncate text-[0.6875rem] text-muted-foreground" title={hintOf(tool, free)}>
          {whereOf(placement, free)} · {hintOf(tool, free)}
        </p>
      </div>
      <ButtonGroup>
        {TOOLS.filter((entry) => entry.tool !== "resize" || canResize).map(({ tool: name, label, shortcut, icon: Icon }) => (
          <BarTooltip
            key={name}
            label={
              <>
                {label} <Kbd>{shortcut}</Kbd>
              </>
            }
          >
            <Button
              size="xs"
              variant={tool === name ? "default" : "outline"}
              className={tool === name ? "h-7 w-8 p-0" : quiet}
              aria-label={label}
              aria-pressed={tool === name}
              onClick={() => store.getState().setTool(name)}
            >
              <Icon className="h-3.5 w-3.5" />
            </Button>
          </BarTooltip>
        ))}
      </ButtonGroup>
      {tool === "turn" && !free && (
        <ButtonGroup>
          <Button size="xs" variant="outline" className={quiet} title={`Turn it ${TURN_STEP}° left`} onClick={() => onTurn(TURN_STEP)}>
            <RotateCcw className="h-3.5 w-3.5" />
          </Button>
          <Button size="xs" variant="outline" className={quiet} title={`Turn it ${TURN_STEP}° right`} onClick={() => onTurn(-TURN_STEP)}>
            <RotateCw className="h-3.5 w-3.5" />
          </Button>
        </ButtonGroup>
      )}
      {tool === "resize" && <SizeFields key={placement.agent.id} footprint={placement.agent.extent} onSize={onResize} />}
      {body?.movable && <RangeFields key={JSON.stringify([placement.agent.id, body.range?.extent])} agent={placement.agent} range={body.range} />}
      <TeachRoute key={placement.agent.id} agent={placement.agent} />
      {placement.state === "UNSURE" && (
        <Button size="xs" className="h-7" title="It may have moved: say it is where the room shows it, or move it" onClick={() => actions.confirm(placement)}>
          <Check className="h-3.5 w-3.5" />
          It is here
        </Button>
      )}
      <BarTooltip
        label={
          <>
            {free ? "Attach: let it fall onto what is under it" : "Detach: let it float, to move and turn it anywhere"} <Kbd>D</Kbd>
          </>
        }
      >
        <Button size="xs" variant="outline" className={quiet} aria-label={free ? "Attach" : "Detach"} onClick={() => actions.toggleAttached(placement)}>
          {free ? <ArrowDownToLine className="h-3.5 w-3.5" /> : <Unlink className="h-3.5 w-3.5" />}
        </Button>
      </BarTooltip>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button size="xs" variant="outline" className={quiet} aria-label="More" title="More">
            <Ellipsis className="h-3.5 w-3.5" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent side="top" align="end" className="w-56">
          <ThingMenuItems placement={placement} actions={actions} />
        </DropdownMenuContent>
      </DropdownMenu>
      <BarTooltip
        label={
          <>
            Done <Kbd>Esc</Kbd>
          </>
        }
      >
        <Button size="xs" variant="ghost" className="h-7 w-8 p-0" aria-label="Done" onClick={() => store.getState().select(null)}>
          <X className="h-3.5 w-3.5" />
        </Button>
      </BarTooltip>
    </div>
  );
};
