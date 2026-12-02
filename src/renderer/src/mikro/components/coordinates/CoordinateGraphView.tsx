import { useGetCoordinateGraphQuery } from "@/mikro/api/graphql";
import type { PanelPosition } from "@xyflow/react";
import CoordinateGraphFlow from "./CoordinateGraphFlow";

/**
 * The coordinate graph around one system, rendered as a flow that opens on its
 * neighbourhood (`maxDepth` hops) and unfolds from there on click.
 * Reachability is undirected: a calibration pointing *into* the system you
 * started from is as much its neighbour as an edge pointing out.
 */
/**
 * How far the first walk goes when a caller does not say: one hop, the space
 * and what is directly linked to it. The canvas unfolds from there on click,
 * one space at a time.
 *
 * `maxDepth` is optional on the server and an absent one walks the WHOLE
 * connected component, which crosses registrations: opening one tile reached
 * the stage frame, every other tile on that stage, their levels and lenses,
 * and the world above. Hundreds of nodes to answer "where does this sit".
 * Depth 2 still opened on the calibration, the stage frame and their
 * neighbours at once, which read as too much; one hop is the smallest picture
 * that answers the question, and every edge touching the space is in it (what
 * the coordinate system page counts its registrations from).
 */
export const DEFAULT_MAX_DEPTH = 1;

export const CoordinateGraphView = ({
  coordinateSystem,
  maxDepth = DEFAULT_MAX_DEPTH,
  legendPosition,
}: {
  coordinateSystem: string;
  /** Defaults to {@link DEFAULT_MAX_DEPTH}; pass a number to widen or narrow. */
  maxDepth?: number;
  /** Passed through: the caller owns whichever corner it draws in itself. */
  legendPosition?: PanelPosition;
}) => {
  const { data, loading, error } = useGetCoordinateGraphQuery({
    variables: { coordinateSystem, maxDepth },
  });

  if (error) {
    return (
      <div className="h-full flex items-center justify-center text-sm text-destructive">
        {error.message}
      </div>
    );
  }

  if (loading || !data) {
    return (
      <div className="h-full flex items-center justify-center text-sm text-muted-foreground">
        Walking the coordinate graph…
      </div>
    );
  }

  return (
    <CoordinateGraphFlow
      // A new root is a new graph: the canvas keeps what it unfolded per root.
      key={coordinateSystem}
      graph={data.coordinateGraph}
      maxDepth={maxDepth}
      legendPosition={legendPosition}
    />
  );
};

export default CoordinateGraphView;
