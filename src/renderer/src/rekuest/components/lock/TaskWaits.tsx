import { RekuestAgent, RekuestTask } from "@/core/linkers";
import { Hand, TriangleAlert } from "lucide-react";
import { useTaskWaitsQuery } from "../../api/graphql";
import { lockName } from "../../lib/locks";

const POLL_MS = 3000;

/** What a running task waits for: what is in its way, who has the locks, and whether they wait for each other. */
export const TaskWaits = ({ task }: { task: string }) => {
  const { data } = useTaskWaitsQuery({ variables: { task }, fetchPolicy: "cache-and-network", pollInterval: POLL_MS });
  const waits = data?.task;
  if (!waits || (waits.waitingFor.length === 0 && !waits.waitsUntil)) return null;
  return (
    <div className="flex flex-col gap-1 text-xs">
      <div className="font-semibold">{waits.waitsUntil ? "Waits for you" : "Waits for"}</div>
      {waits.waitsUntil && (
        <div className="flex items-start gap-1.5 text-warning">
          <Hand className="mt-0.5 size-3.5 shrink-0" />
          <span>{waits.waitsUntil} It goes on by itself then.</span>
        </div>
      )}
      {waits.waitingFor.map(({ key, agent, heldBy }) => (
        <div key={`${agent.id}/${key}`}>
          <RekuestAgent.DetailLink object={agent} className="hover:underline">
            {lockName(agent.name, key)}
          </RekuestAgent.DetailLink>
          {heldBy && (
            <span className="text-muted-foreground">
              , in use by{" "}
              <RekuestTask.DetailLink object={heldBy} className="text-foreground hover:underline">
                {heldBy.action.name}
              </RekuestTask.DetailLink>
            </span>
          )}
        </div>
      ))}
      {waits.waitsInCircle.length > 0 && (
        <div className="flex items-start gap-1.5 text-warning">
          <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
          <span>
            These wait for each other, and none can go on until you stop one:{" "}
            {waits.waitsInCircle.map((other, index) => (
              <span key={other.id}>
                {index > 0 && ", "}
                <RekuestTask.DetailLink object={other} className="underline">
                  {other.action.name}
                </RekuestTask.DetailLink>
              </span>
            ))}
          </span>
        </div>
      )}
    </div>
  );
};
