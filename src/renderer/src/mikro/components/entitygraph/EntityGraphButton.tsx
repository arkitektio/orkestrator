import { Button } from "@/core/ui/button";
import { Share2 } from "lucide-react";
import { Link } from "react-router-dom";
import type { EntityGraphRootKind } from "../../api/graphql";
import { entityGraphLink } from "./entityGraph";

/** "Graph" in a page's bar: the entity graph around this entity, event or project. */
export const EntityGraphButton = ({ kind, id }: { kind: EntityGraphRootKind; id: string }) => (
  <Button variant="outline" size="sm" asChild>
    <Link to={entityGraphLink(kind, id)} title="What is around it: parts, relations, events and data">
      <Share2 className="mr-1 h-3 w-3" /> Graph
    </Link>
  </Button>
);
