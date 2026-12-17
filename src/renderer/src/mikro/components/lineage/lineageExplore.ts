import { exploreGraph, sameGraph, Sides } from "../explore/explore";
import { LineageState } from "./lineageGraph";

/**
 * The lineage graph is explored like every explorable canvas (`explore/`):
 * opened on the root and its direct parents and children, unfolded and folded
 * from there. What is here is only what the lineage state adds to that.
 */
export {
  parseUnfolded,
  rootUnfolded,
  serializeUnfolded,
  setUnfolded,
  sideControl,
  type SideControl,
  type SideView,
  type Unfolded,
} from "../explore/explore";

export type Explored = {
  /** The graph as drawn: what the filters, the facets and `toFlow` see. */
  state: LineageState;
  /** Per drawn node, its parents (`up`) and children (`down`). */
  sides: Sides;
};

export const exploreLineage = (state: LineageState, unfolded: Parameters<typeof exploreGraph>[1]): Explored => {
  const { graph, sides } = exploreGraph(state, unfolded);
  return { state: graph, sides };
};

/** The same drawn picture, and the same word on whether the server left some out. */
export const samePicture = (a: LineageState, b: LineageState) => a.truncated === b.truncated && sameGraph(a, b);
