import { History, Network } from "lucide-react";
import type { GraphView } from "./pictures";

/** How each graph is named wherever it is offered: lineage is what happened, relations what holds. */
export const GRAPH_VIEWS: Record<GraphView, { label: string; icon: typeof History; hint: string }> = {
  lineage: {
    label: "Lineage",
    icon: History,
    hint: "Over time: the events it went through, what it was made from and what was made from it",
  },
  relations: {
    label: "Relations",
    icon: Network,
    hint: "Timeless: what it is part of and how it relates to others, whenever you look",
  },
};
