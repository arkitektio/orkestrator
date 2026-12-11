import type { DependencyActionProps } from "@arkitektio/bsx/ports/host";
import { Button } from "@/core/ui/button";
import { Hand } from "lucide-react";
import { useState } from "react";
import { toast } from "@/core/notify";
import { useDoItMyselfMutation } from "../api/graphql";

/**
 * "Do it myself" beside a dependency of a dry run: your human agent takes on what
 * it asks for and is pinned to it for this run. Shown only when a person could.
 */
export const DoItMyself = ({ node, onPin }: DependencyActionProps) => {
  const [doItMyself, { loading }] = useDoItMyselfMutation();
  const [mine, setMine] = useState<string | null>(null);
  const dependency = node.dependency?.id;
  const pinnedToMe = mine !== null && node.mappedAgents.some((binding) => binding.agentId === mine);

  if (!dependency || !node.manualPossible || pinnedToMe) return null;
  if (!node.unmet) return null;

  const take = async () => {
    try {
      const { data } = await doItMyself({ variables: { input: { dependency } } });
      const agent = data?.doItMyself.id;
      if (!agent) return;
      setMine(agent);
      onPin({ key: node.key, autoResolve: false, mappedAgents: [{ key: node.key, agent }] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not take it on");
    }
  };

  return (
    <Button type="button" variant="outline" size="sm" className="w-fit" disabled={loading} onClick={take}>
      <Hand className="mr-1 h-3 w-3" />
      Do it myself
    </Button>
  );
};
