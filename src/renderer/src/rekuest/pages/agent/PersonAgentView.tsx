import { RekuestAgent, RekuestTask } from "@/core/linkers";
import { Sidebars } from "@/core/layout/Sidebars";
import { StructureDisplay } from "@/core/smart/display/StructureDisplay";
import { ObjectButton } from "@/core/smart/ObjectButton";
import Timestamp from "@/core/ui/timestamp";
import { cn } from "@/core/util/utils";
import { agentStructure } from "@/rekuest/smart/agent";
import type { ReactNode } from "react";
import { useMemo } from "react";
import { AgentKind, type AgentFragment, type PersonTaskFragment, usePersonAgentQuery } from "../../api/graphql";
import { REKUEST_HELP } from "../../help";
import { AgentTasksSidebar } from "../../sidebars/AgentTasksSidebar";
import { taskState } from "./personTasks";
import { WhereNow } from "./ThingAgentView";
import { UpcomingBookings } from "./UpcomingBookings";

/** How many tasks each list shows; the rest are on the agent's Tasks page. */
const SHOWN = 15;

const TONE: Record<ReturnType<typeof taskState>["tone"], string> = {
  muted: "text-muted-foreground",
  active: "text-primary",
  bad: "text-destructive",
  done: "text-muted-foreground",
};

/**
 * One task on a person's page: what it is, its state, when. `on` names the agent it ran on (for
 * what they started, which is mostly not themselves); `asker` the person who asked for it.
 */
const TaskRow = ({ task, now, on = false, asker = false }: { task: PersonTaskFragment; now: number; on?: boolean; asker?: boolean }) => {
  const state = taskState(task, now);
  const when = state.label === "Planned" && task.notBefore ? task.notBefore : (task.finishedAt ?? task.createdAt);
  return (
    <li className="flex items-start gap-2.5 py-2">
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <RekuestTask.DetailLink object={task} className="truncate text-sm hover:underline">
          {task.action.name}
        </RekuestTask.DetailLink>
        <div className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
          <span className={cn("font-medium", TONE[state.tone])}>{state.label}</span>
          <span>·</span>
          <Timestamp date={when} relative />
          {on && task.agent && (
            <>
              <span>· on</span>
              {task.agent.kind === AgentKind.Human ? (
                <span>{task.agent.name}</span>
              ) : (
                <RekuestAgent.DetailLink object={task.agent} className="hover:underline">
                  {task.agent.name}
                </RekuestAgent.DetailLink>
              )}
            </>
          )}
          {asker && task.caller && (
            <>
              <span>· asked by</span>
              <StructureDisplay identifier="@lok/user" id={task.caller.user.sub} variant="inline" />
            </>
          )}
          {state.tone === "bad" && task.latestMessage && <span className="text-destructive">· {task.latestMessage}</span>}
        </div>
      </div>
    </li>
  );
};

const TaskList = ({
  title,
  tasks,
  empty,
  more,
  children,
}: {
  title: string;
  tasks: readonly PersonTaskFragment[] | undefined;
  empty: string;
  more?: ReactNode;
  children: (task: PersonTaskFragment) => ReactNode;
}) => (
  <section className="flex min-w-0 flex-col gap-1">
    <div className="flex items-baseline justify-between gap-2">
      <h2 className="text-sm font-semibold">{title}</h2>
      {(tasks?.length ?? 0) >= SHOWN && more}
    </div>
    {tasks === undefined ? null : tasks.length === 0 ? <p className="text-sm text-muted-foreground">{empty}</p> : <ul className="divide-y">{tasks.map(children)}</ul>}
  </section>
);

/** Who they are, in the Info tab. */
const PersonFacts = ({ agent }: { agent: AgentFragment }) => (
  <div className="flex flex-col gap-4">
    <div className="flex flex-col gap-1">
      <div className="text-xs font-semibold">Account</div>
      <StructureDisplay identifier="@lok/user" id={agent.user.sub} variant="card" />
    </div>
    {agent.description && (
      <div className="flex flex-col gap-0.5">
        <div className="text-xs font-semibold">Description</div>
        <div className="text-sm text-muted-foreground">{agent.description}</div>
      </div>
    )}
    <div className="flex flex-col gap-0.5">
      <div className="text-xs font-semibold">Here since</div>
      <div className="text-sm text-muted-foreground">
        <Timestamp date={agent.installedAt} relative />
      </div>
    </div>
    <div className="flex flex-col gap-1 border-t pt-3">
      <RekuestAgent.DetailLink object={agent} subroute="actions" className="text-xs text-muted-foreground hover:text-foreground hover:underline">
        What can be asked of them
      </RekuestAgent.DetailLink>
      <RekuestAgent.DetailLink object={agent} subroute="tasks" className="text-xs text-muted-foreground hover:text-foreground hover:underline">
        All their tasks
      </RekuestAgent.DetailLink>
    </div>
  </div>
);

/**
 * A person's page: not an app, so nothing to run up front. Who they are and where; what is
 * waiting on them (tasks given to them, not done) and what they are booked for (with their
 * answers); what they did lately, and what they started themselves.
 */
export const PersonAgentView = ({ agent, actions }: { agent: AgentFragment; actions?: ReactNode }) => {
  const { data } = usePersonAgentQuery({ variables: { id: agent.id, sub: agent.user.sub, limit: SHOWN }, fetchPolicy: "cache-and-network" });
  // Fixed for the page's life: "planned" is read against when it was opened.
  const now = useMemo(() => Date.now(), []);
  const allTasks = (
    <RekuestAgent.DetailLink object={agent} subroute="tasks" className="text-xs text-muted-foreground hover:underline">
      All of them
    </RekuestAgent.DetailLink>
  );
  return (
    <RekuestAgent.ModelPage
      title={agent.name}
      help={REKUEST_HELP.person}
      object={agent}
      crumbs={{ [agent.id]: agent.name }}
      sidebars={
        <Sidebars sidebarKey="PersonDetail" defaultTab="Info">
          <Sidebars.Tab label="Info">
            <div className="flex h-full flex-col gap-4 overflow-y-auto p-4">
              <PersonFacts agent={agent} />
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
      <div className="flex h-full w-full flex-col gap-6 overflow-y-auto p-6">
        <div className="flex items-center gap-4">
          <StructureDisplay identifier="@lok/user" id={agent.user.sub} variant="avatar" />
          <div className="flex min-w-0 flex-col gap-1">
            <h1 className="scroll-m-20 truncate text-2xl font-bold tracking-tight lg:text-4xl">{agent.name}</h1>
            {data && <WhereNow placement={data.agent.placements[0]} agent={agent} />}
          </div>
        </div>
        <div className="grid grid-cols-1 gap-x-10 gap-y-6 xl:grid-cols-2">
          <div className="flex min-w-0 flex-col gap-6">
            <TaskList title="Waiting on them" tasks={data?.waiting} empty="Nothing is waiting on them." more={allTasks}>
              {(task) => <TaskRow key={task.id} task={task} now={now} asker />}
            </TaskList>
            {data && <UpcomingBookings agent={agent.id} resource={data.agent.resource?.id} answers />}
          </div>
          <div className="flex min-w-0 flex-col gap-6">
            <TaskList title="Done lately" tasks={data?.done} empty="Nothing done yet." more={allTasks}>
              {(task) => <TaskRow key={task.id} task={task} now={now} asker />}
            </TaskList>
            <TaskList title="Started lately" tasks={data?.started} empty="They have not started anything yet.">
              {(task) => <TaskRow key={task.id} task={task} now={now} on />}
            </TaskList>
          </div>
        </div>
      </div>
    </RekuestAgent.ModelPage>
  );
};
