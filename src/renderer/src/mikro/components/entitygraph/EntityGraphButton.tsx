import { Button } from "@/core/ui/button";
import { Link } from "react-router-dom";
import type { EntityGraphRootKind } from "../../api/graphql";
import { entityGraphLink } from "./entityGraph";
import type { GraphView } from "./pictures";
import { GRAPH_VIEWS } from "./views";

/** "Lineage" or "Relations" in a page's bar: that graph around this entity, event or project. */
export const EntityGraphButton = ({ kind, id, view }: { kind: EntityGraphRootKind; id: string; view: GraphView }) => {
  const { label, icon: Icon, hint } = GRAPH_VIEWS[view];
  return (
    <Button variant="outline" size="sm" asChild>
      <Link to={entityGraphLink(kind, id, view)} title={hint}>
        <Icon className="mr-1 h-3 w-3" /> {label}
      </Link>
    </Button>
  );
};
