import { reportErrorAs } from "@/core/notify";
import { Button } from "@/core/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/core/ui/dropdown-menu";
import { ChevronDown, Hand } from "lucide-react";
import { useCanTakeOverQuery, useTakeOverMutation } from "../api/graphql";

/**
 * "Do it myself" on a held move: the robot's step goes to your inbox, this one or (beside it)
 * all of that robot's until the run ends. Shown only when you could.
 */
export const TakeOver = ({ task, disabled }: { task: string; disabled?: boolean }) => {
  const { data } = useCanTakeOverQuery({ variables: { task }, fetchPolicy: "cache-and-network" });
  const [takeOver, { loading }] = useTakeOverMutation();
  const held = data?.task;
  if (!held?.canTakeOver) return null;

  const take = (restOfRun: boolean) =>
    void takeOver({ variables: { input: { task, restOfRun } } }).catch(reportErrorAs("Couldn't take it over"));

  return (
    <div className="flex items-center">
      <Button size="sm" variant="outline" className="h-8 rounded-r-none text-xs" disabled={disabled || loading} onClick={() => take(false)}>
        <Hand className="size-3.5" /> Do it myself
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button size="sm" variant="outline" aria-label="Do more of it myself" className="h-8 rounded-l-none border-l-0 px-1.5" disabled={disabled || loading}>
            <ChevronDown className="size-3.5" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="max-w-72">
          <DropdownMenuItem onSelect={() => take(true)}>
            Everything {held.agent?.name ?? "it"} still has to do in this run
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
};
