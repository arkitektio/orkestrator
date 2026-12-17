import { reportErrorAs, toast } from "@/core/notify";
import { RekuestTask } from "@/core/linkers";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/core/ui/alert-dialog";
import { Button } from "@/core/ui/button";
import { Lock, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { type TakenLockFragment, useAgentLocksQuery, useBreakLockMutation } from "../../api/graphql";
import { slotOfLock } from "../../lib/locks";

/** How often who has a lock is read again: an agent does not say when. */
const POLL_MS = 3000;

/** The locks of an agent that tasks asked for and have now. Empty on an older server. */
export const useTakenLocks = (agent: string): readonly TakenLockFragment[] => {
  const { data } = useAgentLocksQuery({ variables: { agent }, fetchPolicy: "cache-and-network", pollInterval: POLL_MS });
  return (data?.agent.locks ?? []).filter((lock) => lock.requested && lock.heldBy);
};

const whatItDoes = ({ key, agent }: TakenLockFragment): string => {
  if (key === "moving") return "Being moved by";
  const slot = slotOfLock(key);
  return slot === null ? `${agent.name}'s ${key} is kept by` : `${slot} is kept by`;
};

/** "Stop it": the task is interrupted and the lock goes once it ended. Where its agent never said so, a person looks first. */
const BreakLock = ({ lock }: { lock: TakenLockFragment }) => {
  const [open, setOpen] = useState(false);
  const [breakLock, { loading }] = useBreakLockMutation({ refetchQueries: ["AgentLocks"] });
  const who = lock.heldBy?.agent?.name ?? "It";
  const stop = () =>
    breakLock({ variables: { input: { lock: lock.id, confirmed: lock.unconfirmed } } })
      .then(() => void toast.success(lock.unconfirmed ? "It is free again" : `Stopping ${who}: it is free once ${who} stopped`))
      .catch(reportErrorAs("Couldn't free it"));
  return (
    <>
      <Button size="xs" variant="outline" className="h-6" disabled={loading} onClick={() => setOpen(true)}>
        {lock.unconfirmed ? "Nothing moves any more…" : "Stop it…"}
      </Button>
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{lock.unconfirmed ? "Does nothing move any more?" : `Stop ${who}?`}</AlertDialogTitle>
            <AlertDialogDescription>
              {lock.unconfirmed
                ? `${who} never said that it stopped. Look at it: only when nothing moves is it safe to free ${lock.agent.name}.`
                : `${who} is using ${lock.agent.name}. Its task is interrupted, and ${lock.agent.name} is free once it ended. Then say where things are.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Leave it</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => void stop()}>
              {lock.unconfirmed ? "I looked: nothing moves" : `Stop ${who}`}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};

/** One lock a task has: for what, which task, and (for who may) the way to stop it. */
export const TakenLock = ({ lock }: { lock: TakenLockFragment }) => {
  const Icon = lock.unconfirmed ? TriangleAlert : Lock;
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-muted-foreground">
      <Icon className={lock.unconfirmed ? "size-3.5 text-warning" : "size-3.5"} />
      <span>{whatItDoes(lock)}</span>
      {lock.heldBy && (
        <RekuestTask.DetailLink object={lock.heldBy} className="font-medium text-foreground hover:underline">
          {lock.heldBy.action.name}
        </RekuestTask.DetailLink>
      )}
      {lock.unconfirmed && <span>, which never said that it stopped</span>}
      {lock.canBreak && <BreakLock lock={lock} />}
    </div>
  );
};

/** Every lock of an agent that tasks have; nothing when none is taken. */
export const TakenLocks = ({ agent }: { agent: string }) => {
  const locks = useTakenLocks(agent);
  if (locks.length === 0) return null;
  return (
    <div className="flex flex-col gap-1">
      {locks.map((lock) => (
        <TakenLock key={lock.id} lock={lock} />
      ))}
    </div>
  );
};
