import { Button } from "@/core/ui/button";
import { LineageNodeKind } from "@/mikro/api/graphql";
import { Waypoints } from "lucide-react";
import { Link } from "react-router-dom";
import { derivedLink } from "./derivedPath";

/**
 * A root's way to what was made from it: the derived page, where a path of
 * steps narrows it. Only where a lineage starts (`isLineageRoot`): a dataset
 * nothing was derived into, the series converted out of a file included --
 * the file is the bytes it came in as, never the root.
 */
export const DerivedButton = ({ kind, id }: { kind: LineageNodeKind; id: string }) => (
  <Button asChild variant="outline" size="sm">
    <Link to={derivedLink(kind, id)} title="What was made from this, step by step, as a lineage graph">
      <Waypoints className="mr-1.5 h-3.5 w-3.5" />
      Derived
    </Link>
  </Button>
);
