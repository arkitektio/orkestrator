import { useDialog } from "@/core/dialogs/registry";
import { asDetailQueryRoute } from "@/core/layout/routes/DetailQueryRoute";
import { Sidebars } from "@/core/layout/Sidebars";
import { RekuestAgent, RekuestSpace } from "@/core/linkers";
import { reportErrorAs } from "@/core/notify";
import { Button } from "@/core/ui/button";
import { AgentKind, type SpacePlacementFragment, type ThingAgentFragment, useSpaceQuery, useThingsQuery, useUpdateThingMutation } from "@/rekuest/api/graphql";
import { GripVertical, MapPin, Plus, RotateCcw } from "lucide-react";
import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { SpaceStage } from "../components/space/SpaceStage";
import { DEFAULT_BOX, isAffine, isResting, localPose } from "../components/space/stageMath";
import { useRoomPlacing } from "../components/space/useRoomPlacing";
import { REKUEST_HELP } from "../help";

/** Where a placement is: in a slot or on a thing, else where it stands (its translation, in meters). */
const whereIs = (placement: SpacePlacementFragment): string => {
  if (placement.on) {
    const slot = placement.slot && !placement.slot.dynamic ? ` · ${placement.slot.name}` : "";
    return `on ${placement.on.name}${slot}`;
  }
  const at = position(placement.affineMatrix);
  return localPose(placement) && !isResting(placement) ? `${at} (free)` : at;
};

/** Where a pose stands: its translation, in meters; "not known yet" for a thing placed without one. */
const position = (affine: unknown): string => {
  if (affine == null) return "not known yet";
  if (!Array.isArray(affine) || affine.length < 3) return "–";
  const cells = affine.slice(0, 3).map((row) => (Array.isArray(row) ? row[3] : undefined));
  return cells.every((cell) => typeof cell === "number") ? (cells as number[]).map((cell) => cell.toFixed(2)).join(", ") : "–";
};

/** An agent to drag onto the stage: a smart row, so it drags as a Structure like any card. */
const DragRow = ({ agent, hint, blocked }: { agent: { id: string; name: string }; hint?: string; blocked?: boolean }) => {
  const [updateThing, { loading }] = useUpdateThingMutation();
  if (blocked) {
    // No size and no model: nothing to draw. A first size (a 20 cm box) lets it onto the stage, where Resize gives it its real one.
    return (
      <div className="flex items-center gap-2 rounded-md border border-dashed px-2 py-1.5 text-sm text-muted-foreground">
        <RekuestAgent.DetailLink object={agent} className="min-w-0 truncate hover:underline">
          {agent.name}
        </RekuestAgent.DetailLink>
        <Button
          size="sm"
          variant="ghost"
          className="ml-auto h-6 shrink-0 px-1.5 text-xs"
          disabled={loading}
          title="Give it a 20 cm box to place it, then double-click it on the stage and Resize it"
          onClick={() => void updateThing({ variables: { input: { agent: agent.id, extent: [...DEFAULT_BOX] } } }).catch(reportErrorAs(`Couldn't give ${agent.name} a size`))}
        >
          Give it a size
        </Button>
      </div>
    );
  }
  return (
    <RekuestAgent.Smart object={agent}>
      <div className="flex cursor-grab items-center gap-2 rounded-md border px-2 py-1.5 text-sm hover:bg-muted/50" title="Drag it onto the stage">
        <GripVertical className="size-3.5 shrink-0 text-muted-foreground" />
        <span className="min-w-0 truncate">{agent.name}</span>
        {hint && <span className="ml-auto shrink-0 truncate text-xs text-muted-foreground">{hint}</span>}
      </div>
    </RekuestAgent.Smart>
  );
};


/** What can be put down in the room: its things not positioned yet, then the lab's other things. */
const ToPlace = ({ spaceId, placements }: { spaceId: string; placements: readonly SpacePlacementFragment[] }) => {
  const navigate = useNavigate();
  const { openDialog } = useDialog();
  const { data } = useThingsQuery({ fetchPolicy: "cache-and-network" });
  const here = useMemo(() => new Set(placements.map((placement) => placement.agent.id)), [placements]);
  const waiting = placements.filter((placement) => !localPose(placement));
  const others = (data?.agents ?? []).filter((thing: ThingAgentFragment) => !here.has(thing.id));
  return (
    <div className="flex flex-col gap-4 p-3">
      <section className="flex flex-col gap-1.5">
        <h3 className="text-xs font-medium uppercase tracking-wider text-muted-foreground">In this space, not positioned</h3>
        {waiting.length === 0 ? (
          <p className="text-xs text-muted-foreground">Everything here has a position.</p>
        ) : (
          waiting.map((placement) => (
            <DragRow key={placement.id} agent={placement.agent} blocked={placement.agent.kind === AgentKind.Thing && !placement.agent.placeable} />
          ))
        )}
      </section>
      <section className="flex flex-col gap-1.5">
        <h3 className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Other things</h3>
        {others.map((thing) => (
          // What has no size, model or 3D view could not be drawn, nor found again: it is given a size first.
          <DragRow key={thing.id} agent={thing} hint={thing.placements[0]?.space.name ?? "in no space"} blocked={!thing.placeable} />
        ))}
        {data && others.length === 0 && <p className="text-xs text-muted-foreground">No other things.</p>}
        <Button size="sm" variant="ghost" className="-ml-2 self-start" onClick={() => navigate(`/rekuest/things/new?space=${encodeURIComponent(spaceId)}`)}>
          <Plus className="size-4" />
          New thing here
        </Button>
        <Button size="sm" variant="ghost" className="-ml-2 -mt-1.5 self-start" onClick={() => openDialog("placeinspace", { space: spaceId })}>
          <MapPin className="size-4" />
          Add a person or app
        </Button>
      </section>
      <p className="text-xs text-muted-foreground">
        Drag a thing onto the stage: it lands on the floor or on what is under it, in a slot of a rack.
      </p>
    </div>
  );
};

/** Everything placed in the room, with where it stands; Reset takes one out. */
const Placed = ({ spaceId, room, placements }: { spaceId: string; room: string; placements: readonly SpacePlacementFragment[] }) => {
  const { takeOut } = useRoomPlacing(spaceId, room);
  if (placements.length === 0) return <p className="p-3 text-sm text-muted-foreground">Nothing is placed in this room yet.</p>;
  return (
    <table className="w-full text-sm">
      <thead className="text-left text-xs text-muted-foreground">
        <tr>
          <th className="px-3 py-1 font-medium">Placed</th>
          <th className="py-1 font-medium">Where</th>
          <th />
        </tr>
      </thead>
      <tbody>
        {placements.map((placement) => (
          <tr key={placement.id} className="border-t">
            <td className="px-3 py-1.5">
              <RekuestAgent.DetailLink object={placement.agent} className="hover:underline">
                {placement.agent.name}
              </RekuestAgent.DetailLink>
            </td>
            <td className="py-1.5 font-mono text-xs">{whereIs(placement)}</td>
            <td className="py-1.5 pr-2 text-right">
              <Button
                size="icon"
                variant="ghost"
                className="size-7"
                title="Take it out of this room, with what sits on it (an app's 3D view places its devices again)"
                onClick={() => void takeOut(placement.agent.id).catch(reportErrorAs(`Couldn't reset ${placement.agent.name}`))}
              >
                <RotateCcw className="size-4" />
              </Button>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
};

/**
 * A room as a 3D stage: what stands in it, where it was left, for everyone. Things are
 * dragged in from the sidebar (or any card of an agent) and moved with the gizmo; a
 * box adds a surface (a bench, a shelf) to put things on.
 */
export const SpacePage = asDetailQueryRoute(useSpaceQuery, ({ data }) => {
  const { openDialog } = useDialog();
  const space = data.space;
  const room = space.reference ?? space.name;
  // Where things stand on the floor: a new box is put down clear of them.
  const taken = space.placements.filter((placement) => !placement.on).map((placement) => placement.affineMatrix).filter(isAffine);

  return (
    <RekuestSpace.ModelPage
      title={space.name}
      help={REKUEST_HELP.space}
      object={space}
      overlay
      pageActions={<RekuestSpace.ObjectButton alwaysShow object={space} />}
      sidebars={
        <Sidebars defaultTab="Things">
          <Sidebars.Tab label="Things">
            <ToPlace spaceId={space.id} placements={space.placements} />
          </Sidebars.Tab>
          <Sidebars.Tab label="Placed">
            <Placed spaceId={space.id} room={room} placements={space.placements} />
          </Sidebars.Tab>
          <Sidebars.Tab label="Knowledge">
            <RekuestSpace.Knowledge object={space} />
          </Sidebars.Tab>
        </Sidebars>
      }
    >
      <div className="h-full overflow-hidden rounded-md border bg-background">
        <SpaceStage space={space} room={room} onAddSurface={() => openDialog("addsurface", { space: space.id, room, taken })}
          onAddModel={() => openDialog("addmodel", { space: space.id, room, taken })}
          onAddAgent={() => openDialog("placeinspace", { space: space.id })}
        />
      </div>
    </RekuestSpace.ModelPage>
  );
});

export default SpacePage;
