import { useDialog } from "@/core/dialogs/registry";
import { BarTooltip } from "@/core/data/scene/chrome/BarTooltip";
import { Button } from "@/core/ui/button";
import { GraduationCap } from "lucide-react";
import { useAgentTeachingsQuery } from "../../api/graphql";

/**
 * Teach the selected agent a route: one button per implementation that teaches it one (RFC-2,
 * `Implementation.teaches`). It opens that implementation's run, where the two slots are picked;
 * the route is recorded when the run completes, and drawn on the stage from then on (P). Null
 * for an agent nothing teaches.
 */
export const TeachRoute = ({ agent }: { agent: { id: string; name: string } }) => {
  const { data } = useAgentTeachingsQuery({ variables: { id: agent.id }, fetchPolicy: "cache-and-network" });
  const { openDialog } = useDialog();
  const teachings = (data?.agent.implementations ?? []).filter((implementation) => implementation.teaches != null);
  if (teachings.length === 0) return null;
  return (
    <>
      {teachings.map((implementation) => (
        <BarTooltip
          key={implementation.id}
          label={implementation.action.description || `Teach ${agent.name} a route between two slots, with ${implementation.action.name}`}
        >
          <Button
            size="xs"
            variant="outline"
            className="h-7 bg-background"
            onClick={() => openDialog("assign", { target: { implementation: implementation.id } })}
          >
            <GraduationCap className="h-3.5 w-3.5" />
            {teachings.length === 1 ? "Teach a route" : implementation.action.name}
          </Button>
        </BarTooltip>
      ))}
    </>
  );
};
