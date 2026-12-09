import { reportErrorAs, toast } from "@/core/notify";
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/core/ui/dropdown-menu";
import type { PageActionPolicy } from "@/core/ui/page-action";
import {
  AgentFragment,
  useAgentOpenTasksQuery,
  useCancelAgentTasksMutation,
  useInterruptAgentTasksMutation,
} from "@/rekuest/api/graphql";
import { Ban, OctagonX, Zap } from "lucide-react";
import { useState } from "react";

type Mode = "cancel" | "interrupt";

const COPY: Record<Mode, { label: string; doing: string; description: string }> = {
  cancel: {
    label: "Cancel all",
    doing: "Cancelling",
    description:
      "Each unfinished task is asked to cancel. The agent winds it down and confirms; tasks that are waiting for a decision or not yet due end at once.",
  },
  interrupt: {
    label: "Interrupt all",
    doing: "Interrupting",
    description:
      "Each unfinished task, and everything it started, is interrupted. Tasks the agent does not confirm are ended by the server after its deadline.",
  },
};

const tasks = (n: number) => `${n} unfinished task${n === 1 ? "" : "s"}`;

/** Cancel or interrupt every unfinished task of an agent. Only for its owner or an admin. */
export const StopAgentTasks = (props: { agent: AgentFragment } & PageActionPolicy) =>
  props.agent.canStopTasks ? <StopAgentTasksMenu agent={props.agent} /> : null;

const StopAgentTasksMenu = ({ agent }: { agent: AgentFragment }) => {
  const [mode, setMode] = useState<Mode | null>(null);
  const { data, refetch } = useAgentOpenTasksQuery({
    variables: { agent: agent.id },
    fetchPolicy: "cache-and-network",
  });
  const refetchQueries = ["AgentOpenTasks", "ListTasks"];
  const [cancel] = useCancelAgentTasksMutation({ refetchQueries });
  const [interrupt] = useInterruptAgentTasksMutation({ refetchQueries });
  const open = data?.taskStats.count;

  const run = async (mode: Mode) => {
    const input = { agent: agent.id };
    const stopped =
      mode === "cancel"
        ? (await cancel({ variables: { input } })).data?.cancelAgentTasks
        : (await interrupt({ variables: { input } })).data?.interruptAgentTasks;
    const count = stopped?.length ?? 0;
    toast.success(
      count === 0
        ? "No tasks left to stop"
        : `${COPY[mode].doing} ${count} task${count === 1 ? "" : "s"} on ${agent.name}`,
    );
  };

  return (
    <>
      {/* Not modal: a modal menu leaves the page inert when it hands over to the dialog. */}
      <DropdownMenu modal={false} onOpenChange={(isOpen) => isOpen && refetch()}>
        <DropdownMenuTrigger asChild>
          <Button variant="destructive" size="sm" title="Stop this agent's tasks">
            <OctagonX className="h-4 w-4" />
            Stop tasks
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuLabel>
            {open === undefined ? "Counting tasks…" : open === 0 ? "Nothing running" : tasks(open)}
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem disabled={open === 0} onSelect={() => setMode("cancel")}>
            <Ban />
            Cancel all
          </DropdownMenuItem>
          <DropdownMenuItem
            variant="destructive"
            disabled={open === 0}
            onSelect={() => setMode("interrupt")}
          >
            <Zap />
            Interrupt all
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <AlertDialog open={mode !== null} onOpenChange={(isOpen) => !isOpen && setMode(null)}>
        {mode && (
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>
                {COPY[mode].label} on {agent.name}?
              </AlertDialogTitle>
              <AlertDialogDescription>
                {open ? `${tasks(open)}. ` : ""}
                {COPY[mode].description}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Keep running</AlertDialogCancel>
              <AlertDialogAction
                variant="destructive"
                onClick={() => {
                  run(mode).catch(reportErrorAs(`Couldn't ${COPY[mode].label.toLowerCase()}`));
                }}
              >
                {COPY[mode].label}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        )}
      </AlertDialog>
    </>
  );
};
