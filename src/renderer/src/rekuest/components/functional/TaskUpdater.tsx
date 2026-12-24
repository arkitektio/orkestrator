import { useRekuest } from "@/rekuest/api/hooks";
import { useEffect, useRef } from "react";
import {
  MyTasksDocument,
  MyTasksQuery,
  TaskChangeFragment,
  useMyTasksQuery,
} from "../../api/graphql";
import {
  bufferEvent,
  consumeSilenced,
  isGloballyNotified,
  isTaskLive,
  mapReference,
  referenceForId,
  registeredCallbacks,
  taskEventChangeToEvent,
} from "../../lib/taskTracker";
import {
  applyTaskChangeScalars,
  createTaskEventQueue,
  hydrateAndInsertMyTask,
  hydrateTask,
} from "../../lib/taskCache";
import {
  toTaskChange,
  toTaskEventChange,
  type ListSnapshot,
  type WireTaskChange,
  type WireTaskEvent,
} from "../../session/frames";
import { useRekuestSession } from "../../session/hooks";
import { remindBefore, startsLater } from "../../lib/upcoming";
import {
  notify as notifyTask,
  notifyMany as notifyTasks,
} from "../../lib/taskNotifications";

/** The tasks whose start was handled: said again (the feed heals a loss that way), it is not new. */
const started = new Set<string>();
const MAX_STARTED = 1000;

const listedTask = (client: Parameters<typeof hydrateAndInsertMyTask>[0] | undefined, id: string) =>
  client?.readQuery<MyTasksQuery>({ query: MyTasksDocument })?.myTasks.find((task) => task.id === id);

/** The task as the rail's list holds it now, while it is still live: what a reminder re-reads. */
const liveTask = (client: Parameters<typeof hydrateAndInsertMyTask>[0] | undefined, id: string) => {
  const task = listedTask(client, id);
  return task && isTaskLive(task) ? task : null;
};

export { registeredCallbacks } from "../../lib/taskTracker";

export const TaskUpdater = () => {
  const client = useRekuest();
  const session = useRekuestSession();

  // The single network query for the global "my tasks" list: TaskUpdater is
  // mounted exactly once at the app root, so this fires once on startup (and on
  // a full reload) to seed the list before any view renders. The subscription
  // below keeps the cache live afterwards, and every consumer reads from cache
  // (`useTasks` is cache-first) so they never re-query and clobber it.
  const { data, loading } = useMyTasksQuery({
    fetchPolicy: "cache-and-network",
  });

  // The notification store lives in memory and the subscription only reports
  // tasks created from now on, so after a reload the rail's task island was
  // empty even with tasks still running. Seed it ONCE from the first settled
  // result: re-seeding on every cache change would re-surface tasks that a
  // component deliberately tracks locally (see the `registeredCallbacks` skip
  // below).
  const seeded = useRef(false);
  useEffect(() => {
    if (seeded.current || loading || !data) return;
    seeded.current = true;
    // Planned ones wait for their reminder.
    for (const task of data.myTasks.filter((task) => isTaskLive(task) && startsLater(task))) {
      remindBefore(task.id, () => liveTask(client, task.id), notifyTask);
    }
    const running = data.myTasks
      .filter((task) => isTaskLive(task) && !startsLater(task))
      .sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      )
      .map((task) => task.id);
    notifyTasks(running);
  }, [data, loading, client]);

  useEffect(() => {
    if (!client) return undefined;

    // The cache writes are collected (one broadcast per flush); an event
    // whose task is not cached yet is buffered for its hydration to replay.
    const events = createTaskEventQueue(client, (event) => bufferEvent(event.task, event));

    /** A task this caller started, here or elsewhere: into the list, and into the rail island. */
    const onStarted = (change: TaskChangeFragment) => {
      if (started.has(change.id)) return;
      if (started.size >= MAX_STARTED) started.delete(started.values().next().value as string);
      started.add(change.id);
      mapReference(change.id, change.reference);

      // Decided now: a tracked task that ends while it is read is not tracked any more then.
      const { reference } = change;
      const silenced = !!reference && consumeSilenced(reference);
      // Already tracked locally by a component that is showing the progress itself — unless
      // it asked for both, which is what a tracker inside a surface that closes (the command
      // palette) does.
      const shownLocally = !!reference && registeredCallbacks.has(reference) && !isGloballyNotified(reference);

      // The assign that made it reads it into the list too, and may be done already.
      const held = listedTask(client, change.id);
      const listed = held ? Promise.resolve(held) : hydrateAndInsertMyTask(client, change);
      if (silenced || shownLocally) return;
      void listed.then((task) => {
        if (!task) return;
        // Planned: shown shortly before its time, not now.
        if (startsLater(task)) remindBefore(task.id, () => liveTask(client, task.id), notifyTask);
        else notifyTask(task.id);
      });
    };

    /** The task as it is now, said after a message this feed lost. */
    const onUpdate = (change: TaskChangeFragment) => {
      // The events heard before it first.
      events.flush();
      const known = applyTaskChangeScalars(client, change);
      if (!change.isDone) onStarted(change);
      // Over, and how was not heard: its events say it.
      else if (known === "ended") void hydrateTask(client, change.id);
    };

    const stop = session.watch("tasks:mine", {
      onData: (item) => {
        const change = item as {
          event?: WireTaskEvent | null;
          create?: WireTaskChange | null;
          update?: WireTaskChange | null;
        };
        if (change.event) {
          const event = toTaskEventChange(change.event);
          events.push(event, taskEventChangeToEvent(event, referenceForId(event.task)));
        }
        if (change.create) onStarted(toTaskChange(change.create));
        if (change.update) onUpdate(toTaskChange(change.update));
      },
      // Back after a drop, a list is sent again whole: what it says at once, then the list is
      // read (one query, for the events missed), then what started meanwhile is announced.
      onResync: (snapshot, reason) => {
        if (reason === "new") return;
        const rows = ((snapshot as ListSnapshot<WireTaskChange>).rows ?? []).map(toTaskChange);
        const startedMeanwhile = rows.filter((row) => !row.isDone && !started.has(row.id) && !listedTask(client, row.id));
        const ended: TaskChangeFragment[] = [];
        client.cache.batch({
          update: () => {
            for (const row of rows) if (applyTaskChangeScalars(client, row) === "ended") ended.push(row);
          },
        });
        void client
          .refetchQueries({ include: [MyTasksDocument] })
          .catch((e) => console.warn("[rekuest] reading my tasks again failed:", e))
          .then(() => {
            startedMeanwhile.forEach(onStarted);
            // `myTasks` answers the running ones only: what ended meanwhile stays, with its end.
            ended.forEach((row) => void hydrateAndInsertMyTask(client, row));
          });
      },
    });
    return () => {
      stop();
      events.flush();
    };
  }, [client, session]);

  return <></>;
};
