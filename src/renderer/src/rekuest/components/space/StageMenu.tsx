import { RekuestAgent } from "@/core/linkers";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@/core/ui/dropdown-menu";
import { ArrowDownToLine, Check, Crosshair, ExternalLink, Grid2x2, Move, Move3d, Plus, Radius, RotateCw, Route, Scaling, Scan, Unlink, X } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { type Placement, resizable } from "./StagedPlacement";
import { useStageStore, useStageStoreApi } from "./stageStore";

/** What can be done to a thing on the stage, whichever control asks. */
export type ThingActions = {
  isFree: (placement: Placement) => boolean;
  /** Let a resting thing float, or a floating one fall onto what is under it. */
  toggleAttached: (placement: Placement) => void;
  takeOut: (placement: Placement) => void;
  /** It is where the room says: an unsure one is certain again. */
  confirm: (placement: Placement) => void;
};

/** A thing's menu rows: on a right-click, and behind the card's "More". */
export const ThingMenuItems = ({ placement, actions }: { placement: Placement; actions: ThingActions }) => {
  const navigate = useNavigate();
  const store = useStageStoreApi();
  const { setTool, center } = store.getState();
  const free = actions.isFree(placement);
  return (
    <>
      <DropdownMenuLabel className="max-w-56 truncate">{placement.agent.name}</DropdownMenuLabel>
      {placement.state === "UNSURE" && (
        <DropdownMenuItem onSelect={() => actions.confirm(placement)}>
          <Check className="size-4" />
          It is here
        </DropdownMenuItem>
      )}
      <DropdownMenuItem onSelect={() => setTool("move")}>
        <Move3d className="size-4" />
        Move
        <DropdownMenuShortcut>M</DropdownMenuShortcut>
      </DropdownMenuItem>
      <DropdownMenuItem onSelect={() => setTool("turn")}>
        <RotateCw className="size-4" />
        Turn
        <DropdownMenuShortcut>T</DropdownMenuShortcut>
      </DropdownMenuItem>
      {resizable(placement) && (
        <DropdownMenuItem onSelect={() => setTool("resize")}>
          <Scaling className="size-4" />
          Resize
          <DropdownMenuShortcut>S</DropdownMenuShortcut>
        </DropdownMenuItem>
      )}
      <DropdownMenuItem onSelect={() => actions.toggleAttached(placement)}>
        {free ? <ArrowDownToLine className="size-4" /> : <Unlink className="size-4" />}
        {free ? "Attach" : "Detach"}
        <DropdownMenuShortcut>D</DropdownMenuShortcut>
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem onSelect={() => center(placement.agent.id)}>
        <Crosshair className="size-4" />
        Center the view on it
      </DropdownMenuItem>
      <DropdownMenuItem onSelect={() => navigate(RekuestAgent.linkBuilder(placement.agent.id))}>
        <ExternalLink className="size-4" />
        Open its page
      </DropdownMenuItem>
      <DropdownMenuItem onSelect={() => actions.takeOut(placement)} title="What sits on it is taken out with it">
        <X className="size-4" />
        Take out of this room
        <DropdownMenuShortcut>⌫</DropdownMenuShortcut>
      </DropdownMenuItem>
    </>
  );
};

const RoomMenuItems = ({ onAdd }: { onAdd: () => void }) => {
  const store = useStageStoreApi();
  const showSlots = useStageStore((state) => state.showSlots);
  const showReach = useStageStore((state) => state.showReach);
  const showRange = useStageStore((state) => state.showRange);
  const showRoutes = useStageStore((state) => state.showRoutes);
  return (
    <>
      <DropdownMenuItem onSelect={onAdd}>
        <Plus className="size-4" />
        Add to this space…
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem onSelect={() => store.getState().frame()}>
        <Scan className="size-4" />
        Frame everything
        <DropdownMenuShortcut>F</DropdownMenuShortcut>
      </DropdownMenuItem>
      <DropdownMenuItem onSelect={() => store.getState().toggleSlots()}>
        <Grid2x2 className="size-4" />
        {showSlots ? "Hide slots" : "Show slots"}
        <DropdownMenuShortcut>L</DropdownMenuShortcut>
      </DropdownMenuItem>
      <DropdownMenuItem onSelect={() => store.getState().toggleReach()}>
        <Radius className="size-4" />
        {showReach ? "Hide reach" : "Show reach"}
        <DropdownMenuShortcut>R</DropdownMenuShortcut>
      </DropdownMenuItem>
      <DropdownMenuItem onSelect={() => store.getState().toggleRange()}>
        <Move className="size-4" />
        {showRange ? "Hide range" : "Show range"}
        <DropdownMenuShortcut>A</DropdownMenuShortcut>
      </DropdownMenuItem>
      <DropdownMenuItem onSelect={() => store.getState().toggleRoutes()}>
        <Route className="size-4" />
        {showRoutes ? "Hide routes" : "Show routes"}
        <DropdownMenuShortcut>P</DropdownMenuShortcut>
      </DropdownMenuItem>
    </>
  );
};

/** The stage's right-click menu, where the click was: the thing's under it, else the room's. */
export const StageMenu = ({ placements, actions, onAdd }: { placements: readonly Placement[]; actions: ThingActions; onAdd: () => void }) => {
  const menu = useStageStore((state) => state.menu);
  const store = useStageStoreApi();
  if (!menu) return null;
  const placement = menu.agent ? placements.find((candidate) => candidate.agent.id === menu.agent) : undefined;
  return (
    <DropdownMenu
      // Keyed by where: a right-click elsewhere opens it there.
      key={`${menu.x},${menu.y}`}
      open
      onOpenChange={(open) => {
        if (!open) store.getState().closeMenu();
      }}
    >
      <DropdownMenuTrigger asChild>
        <span aria-hidden className="pointer-events-none absolute size-0" style={{ left: menu.x, top: menu.y }} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" side="bottom" sideOffset={2} className="w-56">
        {placement ? <ThingMenuItems placement={placement} actions={actions} /> : <RoomMenuItems onAdd={onAdd} />}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
