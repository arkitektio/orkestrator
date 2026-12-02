import { linkBuilder } from "@/core/smart/builder";
import {
  useAutoVisualizeMutation,
  useGetVisualizationOptionsQuery,
  type AutoVisualizeMutation,
  type GetVisualizationOptionsQuery,
  VisualizationKind,
} from "@/mikro/api/graphql";
import { chartAxisLabel } from "@/mikro/chartAxis";
import { useNavigate } from "react-router-dom";

/**
 * Where an `autoVisualize` answer opens. The server chose the kind from the
 * space's axes, so the client only reads which one it got.
 */
export const visualizationLink = (
  visualization: Pick<AutoVisualizeMutation["autoVisualize"], "__typename" | "id">,
): string =>
  visualization.__typename === "Chart"
    ? linkBuilder("mikro/charts")(visualization.id)
    : visualization.__typename === "Grid"
      ? linkBuilder("mikro/grids")(visualization.id)
      : linkBuilder("mikro/scenes")(visualization.id);

/**
 * Where a lens could be shown and as what, read off the server before anything
 * is made: its own space first, then the spaces it is registered into. `chosen`
 * is the option `autoVisualize` takes for the lens alone, so a control can say
 * "as a chart" before the click rather than finding out after it.
 */
export const useVisualizationOptions = (lens: string | undefined) => {
  const { data, loading } = useGetVisualizationOptionsQuery({
    variables: { lens: lens as string },
    skip: !lens,
  });
  const options = data?.visualizationOptions ?? [];
  return {
    options,
    chosen: options.find((option) => option.chosen),
    own: options.find((option) => option.own),
    loading,
  };
};

export type VisualizationOption = GetVisualizationOptionsQuery["visualizationOptions"][number];

/** The words for a composition kind, as the menu and the backdrop say them. */
export const KIND_NOUN: Record<VisualizationKind, string> = {
  [VisualizationKind.Chart]: "chart",
  [VisualizationKind.Grid]: "grid",
  [VisualizationKind.Scene]: "scene",
};

/**
 * What showing it in this option makes, in one phrase: "a chart along
 * wavelength (nanometer)", "a chart of its values", "a grid", "a scene". A
 * chart along an axis names it, since that is what tells it apart from a
 * picture of the same data.
 */
export const optionPhrase = (option: VisualizationOption): string => {
  if (!option.kind) return "nothing";
  if (option.kind === VisualizationKind.Chart) {
    // Along an axis only when the space is one measured axis; a table of
    // objects is charted by its values, its space just says whose rows.
    const [axis, ...rest] = option.world.axes;
    return axis?.unit && rest.length === 0
      ? `a chart along ${chartAxisLabel(axis)}`
      : "a chart of its values";
  }
  return `a ${KIND_NOUN[option.kind]}`;
};

/**
 * Show one lens from a page that draws scenes itself. A scene is handed to
 * `onScene` once the page's own queries hold it; a chart has a page of its
 * own, and so has a grid, so that is where those open. A refusal rejects: the caller reports it
 * (the server's prose is the toast's sentence).
 */
export const useVisualizeLens = (onScene: (sceneId: string) => void) => {
  const navigate = useNavigate();
  const [mutate, { loading }] = useAutoVisualizeMutation({
    // Awaited, so `onScene` never names a scene the page cannot find yet.
    // Named, so only the page on screen runs again: a lens', a dataset's, or a
    // table's, whose Info rail lists what draws it.
    refetchQueries: ["GetLens", "GetArrayDataset", "GetTableDataset"],
    awaitRefetchQueries: true,
    onCompleted: ({ autoVisualize }) =>
      autoVisualize.__typename === "Chart" || autoVisualize.__typename === "Grid"
        ? navigate(visualizationLink(autoVisualize))
        : onScene(autoVisualize.id),
  });
  // Without `world` the server picks the space as well as the kind: the lens'
  // own, or for a line the nearest registered space a chart can be laid along
  // (see `useVisualizationOptions`, which says which beforehand).
  const visualize = (lens: string, world?: string) =>
    mutate({ variables: { input: { lens, world } } });
  return [visualize, loading] as const;
};
