import { useDialog } from "@/core/dialogs/registry";
import { RekuestAgent, RekuestSpace, RekuestTask } from "@/core/linkers";
import { Sidebars } from "@/core/layout/Sidebars";
import { StructureDisplay } from "@/core/smart/display/StructureDisplay";
import { ObjectButton } from "@/core/smart/ObjectButton";
import { Badge } from "@/core/ui/badge";
import Timestamp from "@/core/ui/timestamp";
import { cn } from "@/core/util/utils";
import { agentStructure } from "@/rekuest/smart/agent";
import { ArrowDownToLine, ArrowUpRight, Hand, MapPin, TriangleAlert, Workflow } from "lucide-react";
import type { ReactNode } from "react";
import {
  AgentKind,
  type AgentFragment,
  type AgentPlacementFragment,
  TaskEventKind,
  type ThingAgentFragment,
  type ThingMoveFragment,
  useThingAgentQuery,
  useThingMovesQuery,
} from "../../api/graphql";
import { TakenLocks } from "../../components/lock/TakenLocks";
import { byHand, isSpot, roomName, summarizeMove } from "../../components/space/moves";
import { boxOf } from "../../components/space/stageMath";
import { ThingModelView } from "../../components/space/ThingModelView";
import { REKUEST_HELP } from "../../help";
import { AgentTasksSidebar } from "../../sidebars/AgentTasksSidebar";
import { UpcomingBookings } from "./UpcomingBookings";

/** How many moves the page lists; the rest are on the agent's Tasks page. */
const MOVES_SHOWN = 20;

const mm = (meters: number) => Math.round(meters * 1000);

const Fact = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="flex flex-col gap-0.5">
    <div className="text-xs font-semibold">{label}</div>
    <div className="text-sm text-muted-foreground">{children}</div>
  </div>
);

/** The thing's design and where it comes from, in the Info tab. */
const ThingFacts = ({ agent, thing }: { agent: AgentFragment; thing: ThingAgentFragment | undefined }) => {
  const design = thing?.thing;
  const [width, height, depth] = boxOf(thing?.extent);
  return (
    <div className="flex flex-col gap-4">
      {design?.label && <Fact label="Label">{design.label}</Fact>}
      {design?.description && <Fact label="Description">{design.description}</Fact>}
      <Fact label="Size">
        {thing?.extent ? `${mm(width)} × ${mm(depth)} × ${mm(height)} mm (width × depth × height)` : "Not known yet: give it one on a room's stage"}
      </Fact>
      {design?.model && <Fact label="Model">A 3D model is uploaded</Fact>}
      {(design?.source?.vendor || design?.source?.part) && (
        <Fact label="Vendor">{[design.source.vendor, design.source.part].filter(Boolean).join(" · ")}</Fact>
      )}
      {(thing?.slots.length ?? 0) > 0 && (
        <Fact label="Slots">
          {thing!.slots
            .filter((slot) => !slot.dynamic)
            .map((slot) => slot.name)
            .join(", ") || "Things are put down anywhere on it"}
        </Fact>
      )}
      {design?.createdAt && (
        <Fact label="Made">
          <Timestamp date={design.createdAt} relative />
        </Fact>
      )}
      <div className="flex flex-col gap-1 border-t pt-3">
        <RekuestAgent.DetailLink object={agent} subroute="actions" className="text-xs text-muted-foreground hover:text-foreground hover:underline">
          Its actions (place, depart, arrive, unsure)
        </RekuestAgent.DetailLink>
        <RekuestAgent.DetailLink object={agent} subroute="tasks" className="text-xs text-muted-foreground hover:text-foreground hover:underline">
          All its tasks
        </RekuestAgent.DetailLink>
      </div>
    </div>
  );
};

/** An agent named by id, as its card's inline display draws it. */
const AgentName = ({ id }: { id: string }) => <StructureDisplay identifier="@rekuest/agent" id={id} variant="inline" />;

/** Where the thing is now: the room, what carries it and in which slot, and whether a move is under way. */
export const WhereNow = ({ placement, agent }: { placement: AgentPlacementFragment | undefined; agent: { id: string; name: string } }) => {
  const { openDialog } = useDialog();
  if (!placement) {
    return (
      <p className="text-sm text-muted-foreground">
        Not in any room yet.{" "}
        <button type="button" className="text-foreground underline-offset-2 hover:underline" onClick={() => openDialog("placeinspace", { agent })}>
          Place in a space…
        </button>
      </p>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm">
      <MapPin className="size-4 text-muted-foreground" />
      <span>In</span>
      <RekuestSpace.DetailLink object={placement.space} className="font-medium hover:underline">
        {placement.space.name}
      </RekuestSpace.DetailLink>
      {placement.on ? (
        <>
          <span>, on</span>
          <RekuestAgent.DetailLink object={placement.on} className="font-medium hover:underline">
            {placement.on.name}
          </RekuestAgent.DetailLink>
          {placement.slot && !placement.slot.dynamic && <span>in {placement.slot.name}</span>}
        </>
      ) : placement.affineMatrix == null ? (
        <span className="text-muted-foreground">(where in it not known yet)</span>
      ) : null}
      {placement.state === "MOVING" && (
        <Badge variant="secondary" className="ml-1">
          Being moved{placement.movingTo ? ` to ${placement.movingTo.name}` : ""}
        </Badge>
      )}
      {placement.state === "UNSURE" && (
        <Badge variant="destructive" className="ml-1" title="A move into or out of here failed: it may not be where it says">
          Unsure
        </Badge>
      )}
    </div>
  );
};

const FAILED = new Set([TaskEventKind.Failed, TaskEventKind.Critical, TaskEventKind.Cancelled, TaskEventKind.Denied]);

/** One move: what happened, who did it (a person, or the workflow that carried it), when. */
const MoveRow = ({ move }: { move: ThingMoveFragment }) => {
  const summary = summarizeMove(move);
  // A workflow's move a person did ("Do it myself") is by hand too.
  const person = summary.kind === "carried" && move.agent?.kind === AgentKind.Human;
  const hand = byHand(move);
  const failed = FAILED.has(move.latestEventKind);
  const icon =
    person ? Hand : summary.kind === "departed" || summary.kind === "carried" ? ArrowUpRight : summary.kind === "arrived" ? ArrowDownToLine : summary.kind === "unsure" ? TriangleAlert : hand ? Hand : MapPin;
  const Icon = icon;
  const what: ReactNode =
    summary.kind === "placed" ? (
      summary.on ? (
        <>
          Put on <AgentName id={summary.on} />
          {summary.slot && !isSpot(summary.slot) && <> in {summary.slot}</>}
        </>
      ) : summary.room ? (
        <>Put down in {roomName(summary.room)}</>
      ) : (
        <>Placed</>
      )
    ) : summary.kind === "carried" ? (
      <>
        Carried{summary.route && <> along {summary.route}</>} by {move.agent?.name ?? "a robot"}
        {person && <>, by hand</>}
      </>
    ) : summary.kind === "departed" ? (
      <>
        Carried{summary.source && <> from {summary.source}</>}
        {summary.target && <> to {summary.target}</>}
        {summary.mover && <> by {summary.mover}</>}
      </>
    ) : summary.kind === "arrived" ? (
      <>Arrived where it was carried</>
    ) : summary.kind === "unsure" ? (
      <>A move failed{summary.reason && <>: {summary.reason}</>}</>
    ) : (
      <>{summary.name}</>
    );
  return (
    <li className="flex items-start gap-2.5 py-2">
      <Icon className={cn("mt-0.5 size-4 shrink-0", failed || summary.kind === "unsure" ? "text-destructive" : "text-muted-foreground")} />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <RekuestTask.DetailLink object={move} className="text-sm hover:underline">
          {what}
        </RekuestTask.DetailLink>
        <div className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
          {hand ? (
            <>by {move.caller ? <StructureDisplay identifier="@lok/user" id={move.caller.user.sub} variant="inline" /> : "hand"}</>
          ) : (
            <>
              <Workflow className="size-3" />
              {move.root ? (
                <RekuestTask.DetailLink object={move.root} className="hover:underline">
                  {move.root.action.name}
                </RekuestTask.DetailLink>
              ) : (
                "a workflow"
              )}
            </>
          )}
          <span>·</span>
          <Timestamp date={move.createdAt} relative />
          {failed && <span className="text-destructive">· {move.latestMessage || "did not go through"}</span>}
          {!move.isDone && <span>· under way</span>}
        </div>
      </div>
    </li>
  );
};

const Moves = ({ agent }: { agent: AgentFragment }) => {
  const { data, loading } = useThingMovesQuery({ variables: { agent: agent.id, limit: MOVES_SHOWN }, fetchPolicy: "cache-and-network" });
  const moves = data?.tasks ?? [];
  return (
    <section className="flex min-h-0 flex-col gap-1">
      <div className="flex items-baseline justify-between">
        <h2 className="text-sm font-semibold">Latest moves</h2>
        {moves.length >= MOVES_SHOWN && (
          <RekuestAgent.DetailLink object={agent} subroute="tasks" className="text-xs text-muted-foreground hover:underline">
            All of them
          </RekuestAgent.DetailLink>
        )}
      </div>
      {moves.length === 0 ? (
        !loading && <p className="text-sm text-muted-foreground">It has not been moved yet. Moves made on a room's stage, and by workflows, are listed here.</p>
      ) : (
        <ul className="divide-y">
          {moves.map((move) => (
            <MoveRow key={move.id} move={move} />
          ))}
        </ul>
      )}
    </section>
  );
};

/**
 * A thing's page: not an app, so no actions up front. Where it is, what will take it soon
 * (bookings, a workflow's step that depends on it included) and its latest moves on the left (a person's on a room's stage and a workflow's alike: a thing's moves are its
 * tasks), and the thing itself on the right, its model or its box, to turn and look at.
 */
export const ThingAgentView = ({ agent, actions }: { agent: AgentFragment; actions?: ReactNode }) => {
  const { data } = useThingAgentQuery({ variables: { id: agent.id } });
  const thing = data?.agent;
  const design = thing?.thing;
  return (
    <RekuestAgent.ModelPage
      title={agent.name}
      help={REKUEST_HELP.thing}
      object={agent}
      crumbs={{ [agent.id]: agent.name }}
      sidebars={
        <Sidebars sidebarKey="ThingDetail" defaultTab="Info">
          <Sidebars.Tab label="Info">
            <div className="flex h-full flex-col gap-4 overflow-y-auto p-4">
              <ThingFacts agent={agent} thing={thing} />
            </div>
          </Sidebars.Tab>
          <Sidebars.Tab label="Knowledge">
            <RekuestAgent.Knowledge object={agent} />
          </Sidebars.Tab>
          <Sidebars.Tab label="Tasks">
            <AgentTasksSidebar agent={agent.id} />
          </Sidebars.Tab>
        </Sidebars>
      }
      pageActions={
        <>
          <ObjectButton objects={[agentStructure(agent)]} />
          {actions}
        </>
      }
    >
      <div className="relative h-full w-full overflow-hidden">
        {thing && (
          <div className="absolute inset-y-0 right-0 left-[min(540px,45%)] z-0">
            <ThingModelView thing={{ model: design?.model, extent: thing.extent, blok: thing.defaultBlok?.id }} slots={thing.slots} />
            <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-32 bg-linear-to-r from-background to-transparent" />
          </div>
        )}
        <div className="absolute inset-y-0 left-0 z-20 flex w-full max-w-[620px] flex-col gap-6 overflow-y-auto p-6">
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-3">
              <h1 className="scroll-m-20 text-2xl font-bold tracking-tight lg:text-4xl">{agent.name}</h1>
              {design?.label && <Badge variant="outline">{design.label}</Badge>}
            </div>
            <WhereNow placement={thing?.placements[0]} agent={agent} />
            <TakenLocks agent={agent.id} />
          </div>
          <UpcomingBookings agent={agent.id} resource={thing?.resource?.id} />
          <Moves agent={agent} />
        </div>
      </div>
    </RekuestAgent.ModelPage>
  );
};
