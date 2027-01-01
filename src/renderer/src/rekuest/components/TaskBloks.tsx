import * as React from "react";
import {useTaskCalls} from "../session/calls";
import { reportErrorAs } from "@/core/notify";
import type { Structure } from "@/core/types";
import { cn } from "@/core/util/utils";
import { TaskBlokFragment, TaskBlokRole, TaskBlokStatus, TaskEventKind, useTaskBloksQuery } from "../api/graphql";
import { useTask } from "../hooks/useTasks";
import { BlokRunHostProvider, type BlokRunAgent, type BlokRunHost } from "@arkitektio/bsx/renderer/bloks/run/index";
import { openAsks, shownAsk, type TaskRootSource } from "../run/taskRoot";
import { askClosed, askClosedText, holdKey } from "../lib/holds";
import { MaterializedBlokEmbed } from "./MaterializedBlokEmbed";
import { HoldCard } from "./task/HoldCard";

/**
 * `<ask>` in a blok a task showed: the task's open ask, newest, answered in
 * place, as under a run. A hold that asks through this very blok is not
 * drawn again inside it: the blok is its form.
 */
export const TaskOpenAsk = ({
  task,
  blok,
}: {
  task: (Pick<TaskRootSource, "events"> & { isDone: boolean }) | null | undefined;
  blok: string;
}) => {
  const hold = React.useMemo(
    () =>
      task && !task.isDone
        ? openAsks(task)
            .filter((open) => open.blok !== blok)
            .at(-1)
        : undefined,
    [task, blok],
  );
  return hold ? <HoldCard key={holdKey(hold)} hold={hold} closed={task ? askClosed(task) : null} /> : null;
};

/** The run host a task blok's tree reads: its agents by key, and `<ask>` drawing the task's open ask. */
export const useTaskBlokHost = (
  task: (Pick<TaskRootSource, "events"> & { isDone: boolean }) | null | undefined,
  materialized: Pick<TaskBlokFragment["materializedBlok"], "id" | "agentMappings">,
): BlokRunHost => {
  const byKey = React.useMemo(() => {
    const agents = new Map<string, BlokRunAgent[]>();
    for (const mapping of materialized.agentMappings) {
      agents.set(mapping.key, [...(agents.get(mapping.key) ?? []), { id: mapping.agent.id, name: mapping.agent.name }]);
    }
    return agents;
  }, [materialized.agentMappings]);
  return React.useMemo<BlokRunHost>(
    () => ({
      agentsFor: (key) => byKey.get(key) ?? [],
      renderAsk: () => <TaskOpenAsk task={task} blok={materialized.id} />,
    }),
    [byKey, materialized.id, task],
  );
};

/** One blok a task showed: an ask answered through it while it waits, frozen once settled; an inform, live. */
export const TaskBlokView = ({
  task,
  blok,
  alongside,
  compact,
}: {
  task: string;
  blok: TaskBlokFragment;
  alongside?: readonly Structure[];
  /** A settled ask as its answer line only. */
  compact?: boolean;
}) => {
  const {decide} = useTaskCalls();
  const live = useTask({ task });
  const host = useTaskBlokHost(live, blok.materializedBlok);
  const asks = blok.role === TaskBlokRole.Ask;
  // `decide` answers whatever the task is held on now: only the ask it is held on may answer.
  // A list read before an answer's DECIDED still says WAITING for it, while the task already
  // holds on its next ask; the live events say which one is open (the server's word without them).
  const stale =
    asks &&
    blok.status === TaskBlokStatus.Waiting &&
    live !== undefined &&
    shownAsk(live)?.blok !== blok.materializedBlok.id;
  const status = stale ? TaskBlokStatus.Answered : blok.status;
  // A task being stopped takes no answer: a waiting ask freezes, saying why.
  const closed = asks && status === TaskBlokStatus.Waiting && live ? askClosed(live) : null;
  const onReturn = React.useCallback(
    (values: Record<string, unknown>) =>
      decide({ task, approved: true, values }).catch(
        reportErrorAs("Couldn't send your answer"),
      ),
    [decide, task],
  );
  return (
    <BlokRunHostProvider value={host}>
      <MaterializedBlokEmbed
        materialized={blok.materializedBlok}
        alongside={alongside}
        compact={compact}
        live={blok.live}
        ended={blok.ended}
        ask={
          asks
            ? {
                status,
                values: (blok.values as Record<string, unknown> | null) ?? null,
                decidedBy: blok.decidedBy,
                closed: closed ? askClosedText(closed) : null,
              }
            : undefined
        }
        onReturn={asks && status === TaskBlokStatus.Waiting && !closed ? onReturn : undefined}
      />
    </BlokRunHostProvider>
  );
};

/**
 * The bloks a task showed, where the task is embedded (a chat message
 * attaching it): its asks and informs in order, the latest inform live and
 * older ones gone to their line. Follows the task: a blok it shows later, or
 * an answer given elsewhere, appears without a reload. `answeredElsewhere`:
 * the waiting asks a hold card on the same page answers already, left out.
 * `only="latestInform"`: just the live inform, nothing else. `compact`:
 * settled asks as their answer line, the blok behind "Show".
 */
/** The event kinds that show a blok or settle one: an ask (`HELD`), its answer (`DECIDED`), an inform. */
const BLOK_EVENT_KINDS: ReadonlySet<TaskEventKind> = new Set([
  TaskEventKind.Held,
  TaskEventKind.Decided,
  TaskEventKind.Inform,
]);

/**
 * What the bloks of a live task are read again on: its newest event that shows
 * or settles a blok, and its end (which settles what it still asks). Progress
 * and logs move nothing here. Events come newest first.
 */
export const blokEventKey = (task: {
  isDone: boolean;
  events: ReadonlyArray<{ id: string; kind: TaskEventKind }>;
}): string => `${task.events.find((event) => BLOK_EVENT_KINDS.has(event.kind))?.id ?? "-"}:${task.isDone}`;

export const TaskBloks = ({
  task,
  alongside,
  answeredElsewhere,
  only,
  compact,
  fallback = null,
  className,
}: {
  task: string;
  alongside?: readonly Structure[];
  answeredElsewhere?: ReadonlySet<string>;
  only?: "latestInform";
  compact?: boolean;
  fallback?: React.ReactNode;
  className?: string;
}) => {
  const { data, refetch } = useTaskBloksQuery({ variables: { id: task } });
  // The live copy of the task (the user's own runs) moves with every event: read the bloks again then.
  const live = useTask({ task });
  const moved = live ? blokEventKey(live) : null;
  React.useEffect(() => {
    if (moved) void refetch();
  }, [moved, refetch]);

  const bloks = (data?.task.bloks ?? []).filter(
    (blok) =>
      !(
        blok.role === TaskBlokRole.Ask &&
        blok.status === TaskBlokStatus.Waiting &&
        answeredElsewhere?.has(blok.materializedBlok.id)
      ),
  );
  const lastInform = bloks.findLastIndex((blok) => blok.role === TaskBlokRole.Inform);
  if (only === "latestInform") {
    const inform = bloks[lastInform];
    return inform ? (
      <TaskBlokView key={inform.materializedBlok.id} task={task} blok={inform} alongside={alongside} />
    ) : (
      <>{fallback}</>
    );
  }
  if (bloks.length === 0) return <>{fallback}</>;
  return (
    <div className={cn("flex flex-col gap-3", className)}>
      {bloks.map((blok, index) =>
        blok.role === TaskBlokRole.Inform && index !== lastInform ? (
          <div key={blok.materializedBlok.id} className="px-1 text-xs text-muted-foreground">
            {blok.message || blok.materializedBlok.name || blok.materializedBlok.blok.name}
          </div>
        ) : (
          <TaskBlokView
            key={blok.materializedBlok.id}
            task={task}
            blok={blok}
            alongside={alongside}
            compact={compact}
          />
        ),
      )}
    </div>
  );
};
