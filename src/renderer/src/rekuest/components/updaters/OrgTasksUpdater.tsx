import { useRekuest } from "@/rekuest/api/hooks";
import { applyTaskChangeScalars, createTaskEventQueue } from "@/rekuest/lib/taskCache";
import {
  referenceForId,
  taskEventChangeToEvent,
} from "@/rekuest/lib/taskTracker";
import { toTaskChange, toTaskEventChange, type WireTaskChange, type WireTaskEvent } from "@/rekuest/session/frames";
import { useRekuestSession } from "@/rekuest/session/hooks";
import { useEffect } from "react";

const REFETCH_DEBOUNCE_MS = 750;

const LIST_QUERIES: readonly string[] = ["ListTasks"];

/**
 * Keeps `ListTasks`-backed views live while an org-wide task list is on
 * screen. Mounted per-page (TasksPage / OrgTasksPage) so the org firehose
 * only runs while someone is actually looking at a list.
 *
 * - `event` deltas are written straight onto the normalized `Task:<id>`
 *   entity: every mounted list row referencing it (status chip, isDone)
 *   updates in place, and the write no-ops for uncached tasks.
 * - `create` deltas trigger ONE debounced refetch of all active `ListTasks`
 *   watchers instead of a client-side insert: the refetch re-runs with each
 *   page's current filter/ordering variables, so status chips, date ranges
 *   and pagination stay correct without replicating server-side TaskFilter
 *   semantics in the client.
 */
/** `queries`: the watchers a new task makes read again (default the task lists). */
export const OrgTasksUpdater = ({ queries = LIST_QUERIES }: { queries?: readonly string[] } = {}) => {
  const client = useRekuest();
  const session = useRekuestSession();

  useEffect(() => {
    if (!client) return undefined;

    let timeout: ReturnType<typeof setTimeout> | undefined;
    const scheduleListRefetch = () => {
      if (timeout) return;
      timeout = setTimeout(() => {
        timeout = undefined;
        void client.refetchQueries({ include: [...queries] });
      }, REFETCH_DEBOUNCE_MS);
    };

    // Collected, one broadcast per flush; a task no list holds is skipped.
    const events = createTaskEventQueue(client, () => undefined);

    const stop = session.watch("tasks:org", {
        onData: (item) => {
          const change = item as {
            event?: WireTaskEvent | null;
            create?: unknown;
            update?: WireTaskChange | null;
          };
          if (change.event) {
            const event = toTaskEventChange(change.event);
            events.push(event, taskEventChangeToEvent(event, referenceForId(event.task)));
          }
          // The task as it is now, after a message this feed lost.
          if (change.update) applyTaskChangeScalars(client, toTaskChange(change.update));
          if (change.create) scheduleListRefetch();
        },
        // Back after a drop: the lists as they are now.
        onResync: (_, reason) => {
          if (reason !== "new") scheduleListRefetch();
        },
      });

    return () => {
      stop();
      events.flush();
      if (timeout) clearTimeout(timeout);
    };
  }, [client, session, queries]);

  return null;
};
