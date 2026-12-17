import { CardSection, LayerCardShell } from "@/core/data/scene/layerui/cardControls";
import { RekuestAgent } from "@/core/linkers";
import { Button } from "@/core/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/core/ui/collapsible";
import { Box, ChevronRight, Crosshair, GripVertical, Plus, User, Workflow, X } from "lucide-react";
import * as React from "react";
import { AgentKind, type SpaceFragment, useThingsQuery } from "../../api/graphql";
import { whereOf } from "./SelectionCard";
import type { Placement } from "./StagedPlacement";
import { boxOf, isResting, localPose } from "./stageMath";
import { useStageStore, useStageStoreApi } from "./stageStore";
import { useTakeOut } from "./useTakeOut";

const KindIcon = ({ kind }: { kind: AgentKind }) => {
  if (kind === AgentKind.Thing) return <Box className="h-3 w-3" />;
  return kind === AgentKind.Human ? <User className="h-3 w-3" /> : <Workflow className="h-3 w-3" />;
};

/** The deepest indent drawn: deeper ones would leave no room for the name. */
const MAX_INDENT = 4;

/** What stands in the room, each followed by what sits on it, one deeper. */
const nested = (staged: readonly Placement[]): { placement: Placement; depth: number }[] => {
  const here = new Set(staged.map(({ agent }) => agent.id));
  const rows: { placement: Placement; depth: number }[] = [];
  const seen = new Set<string>();
  const visit = (placement: Placement, depth: number) => {
    if (seen.has(placement.agent.id)) return;
    seen.add(placement.agent.id);
    rows.push({ placement, depth });
    staged.filter(({ on }) => on?.id === placement.agent.id).forEach((child) => visit(child, depth + 1));
  };
  staged.filter(({ on }) => !on || !here.has(on.id)).forEach((placement) => visit(placement, 0));
  return rows;
};

/** One thing in the room. Selected is unfolded: the stage and this list share the selection. */
const ThingCard = ({ placement, depth, onTakeOut }: { placement: Placement; depth: number; onTakeOut: () => void }) => {
  const { agent } = placement;
  const store = useStageStoreApi();
  const selected = useStageStore((state) => state.selected === agent.id);
  const card = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    if (selected) card.current?.scrollIntoView({ block: "nearest" });
  }, [selected]);
  const at = localPose(placement)?.elements.slice(12, 15);
  return (
    <div ref={card} style={{ marginLeft: `${Math.min(depth, MAX_INDENT) * 0.75}rem` }}>
      <LayerCardShell
        icon={<KindIcon kind={agent.kind} />}
        tile={selected ? "bg-primary/20 text-primary" : "bg-foreground/10 text-foreground/70"}
        title={agent.name}
        noun="thing"
        hidden={false}
        expanded={selected}
        onToggle={() => store.getState().select(selected ? null : agent.id)}
        actions={
          <>
            <Button size="icon" variant="ghost" className="size-5" title="Center the view on it" aria-label={`Center the view on ${agent.name}`} onClick={() => store.getState().goTo(agent.id)}>
              <Crosshair className="size-3" />
            </Button>
            <Button
              size="icon"
              variant="ghost"
              className="size-5"
              title="Take it out of this room, with what sits on it (an app's 3D view places its devices again)"
              aria-label={`Take ${agent.name} out of this room`}
              onClick={onTakeOut}
            >
              <X className="size-3" />
            </Button>
          </>
        }
      >
        <CardSection title="Where" hint={at && `${at.map((value) => value.toFixed(2)).join(", ")} m${placement.slot ? " from its slot" : ""}`}>
          <span className="text-xs">{whereOf(placement, !placement.on && !isResting(placement))}</span>
        </CardSection>
        <CardSection title="Size">
          <span className="text-xs">
            {boxOf(agent.extent)
              .map((side) => Math.round(side * 1000))
              .join(" × ")}{" "}
            mm
          </span>
        </CardSection>
        <RekuestAgent.DetailLink object={agent} className="border-t border-foreground/5 px-2 py-2 text-xs text-muted-foreground hover:underline">
          Open its page
        </RekuestAgent.DetailLink>
      </LayerCardShell>
    </div>
  );
};

/** An agent to drag onto the stage: a smart row, so it drags as a Structure like any card. */
const DragRow = ({ agent, hint }: { agent: { id: string; name: string }; hint?: string }) => (
  <RekuestAgent.Smart object={agent}>
    <div className="flex cursor-grab items-center gap-1.5 rounded-lg border border-dashed border-foreground/10 px-2 py-1.5 text-[11px] hover:border-foreground/20" title="Drag it onto the stage">
      <GripVertical className="size-3 shrink-0 text-muted-foreground" />
      <span className="min-w-0 truncate">{agent.name}</span>
      {hint && <span className="ml-auto shrink-0 truncate text-muted-foreground">{hint}</span>}
    </div>
  </RekuestAgent.Smart>
);

const Heading = ({ children }: { children: React.ReactNode }) => <h3 className="text-[9px] font-medium uppercase tracking-[0.08em] text-foreground/60">{children}</h3>;

/** The room's one list: what stands in it, what is in it without a position, and the lab's other things to drag in. */
export const RoomThings = ({ space, room, onAdd }: { space: SpaceFragment; room: string; onAdd: () => void }) => {
  const takeOut = useTakeOut(space, room);
  const { data } = useThingsQuery({ fetchPolicy: "cache-and-network" });
  const staged = React.useMemo(() => nested(space.placements.filter((placement) => localPose(placement))), [space.placements]);
  const waiting = space.placements.filter((placement) => !localPose(placement));
  const here = new Set(space.placements.map((placement) => placement.agent.id));
  const others = (data?.agents ?? []).filter((thing) => !here.has(thing.id));
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-3">
      <section className="flex flex-col gap-1.5">
        <Heading>In the room</Heading>
        {staged.map(({ placement, depth }) => (
          <ThingCard key={placement.id} placement={placement} depth={depth} onTakeOut={() => takeOut(placement.agent)} />
        ))}
        {staged.length === 0 && <p className="text-xs text-muted-foreground">Nothing stands here yet.</p>}
      </section>
      {waiting.length > 0 && (
        <section className="flex flex-col gap-1.5">
          <Heading>Not positioned: drag onto the stage</Heading>
          {waiting.map(({ id, agent }) => (
            <DragRow key={id} agent={agent} />
          ))}
        </section>
      )}
      {others.length > 0 && (
        <Collapsible className="flex flex-col gap-1.5">
          <CollapsibleTrigger className="group flex items-center gap-1 text-left">
            <ChevronRight className="size-3 text-muted-foreground transition-transform group-data-[state=open]:rotate-90" />
            <Heading>Not in this room ({others.length})</Heading>
          </CollapsibleTrigger>
          <CollapsibleContent className="flex flex-col gap-1.5">
            {others.map((thing) => (
              <DragRow key={thing.id} agent={thing} hint={thing.placements[0]?.space.name ?? "in no space"} />
            ))}
          </CollapsibleContent>
        </Collapsible>
      )}
      <Button size="sm" variant="outline" className="self-start" onClick={onAdd}>
        <Plus className="size-4" />
        Add
      </Button>
    </div>
  );
};
