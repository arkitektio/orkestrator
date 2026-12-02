import { Badge } from "@/core/ui/badge";
import { Button } from "@/core/ui/button";
import { MikroChart, MikroGrid } from "@/core/linkers";
import { ChartSpline, Grid3x3 } from "lucide-react";
import {
  GetArrayDatasetQuery,
  useCreateSceneFromCoordinateSystemMutation,
  useCreateSceneFromLensMutation,
  useGetCoordinateGraphQuery,
  VisualizationKind,
} from "../../api/graphql";
import {
  optionPhrase,
  useVisualizationOptions,
  type VisualizationOption,
} from "../../lib/visualize";
import { VisualizeControl } from "../visualize/VisualizeControl";
import { lensLabel, lensTitle, type ArrayDetailLens } from "../../lenses";
import { formatShape } from "../../specs";
import { datasetRegistrations } from "../coordinates/registrations";

type PageDataset = GetArrayDatasetQuery["arrayDataset"];

/**
 * The spaces this dataset's grid is registered into — the worlds a scene could
 * be composed over besides the dataset's own pixels. Depth 1: the immediate
 * registrations are the offer; anything further is a space the dataset reaches
 * THROUGH another, which the bootstrap resolves on its own.
 *
 * One small round trip, shared through the Apollo cache by every caller on the
 * page (the backdrop and the header button), so mounting them together costs
 * one request, not two. The Info tab's pixel sizes are not read off these
 * edges: the server answers them (`fullLens.voxelSizes`) along every route.
 */
export const useDatasetWorlds = (dataset: PageDataset) =>
  useGridWorlds(dataset.intrinsicSystem?.id);

/** The same, for any space: a non-array lens asks it of its container's. */
export const useGridWorlds = (gridId: string | undefined) => {
  const { data } = useGetCoordinateGraphQuery({
    variables: { coordinateSystem: gridId as string, maxDepth: 1 },
    skip: !gridId,
  });

  return datasetRegistrations(
    gridId,
    data?.coordinateGraph.systems ?? [],
    data?.coordinateGraph.transformations ?? [],
  );
};

/**
 * Visualize this dataset, or the lens of it the page is about.
 *
 * Which composition, and in which space, is the server's call
 * (`VisualizeControl`): an image is a scene in its own pixel grid, a spectrum
 * registered into nanometres a chart there. The menu lists the other spaces it
 * is registered into, each with what it would make.
 *
 * A SCENE in a registered space keeps this page's own meaning: without a lens
 * the dataset is placed THERE, at physical scale and alongside whatever else
 * registered into that space, and nominated when the dataset nominates
 * nothing yet; with one, the scene is of that cut. A scene is selected in
 * place; a chart or a grid opens on its own page.
 */
export const CreateSceneControl = ({
  dataset,
  lens,
  size = "default",
  variant = "default",
  onCreated,
}: {
  dataset: PageDataset;
  /** The lens to stage. Absent only in the embedded dataset viewer. */
  lens?: ArrayDetailLens;
  size?: "default" | "sm";
  /** "outline" for the header, where this is a secondary way to add a scene. */
  variant?: "default" | "outline";
  /**
   * Called with the new scene's id once it exists AND the dataset query has
   * been refetched — so a caller that shows the dataset's scenes can select it
   * knowing the list already holds it.
   */
  onCreated: (sceneId: string) => void;
}) => {
  const [createScene, { loading: stagingDataset }] = useCreateSceneFromCoordinateSystemMutation({
    // The new scene is one of the dataset's own `scenes` now, and that list is
    // what the switcher reads; awaited so `onCreated` never names a scene the
    // caller cannot find yet.
    refetchQueries: ["GetArrayDataset"],
    awaitRefetchQueries: true,
    onCompleted: (result) => onCreated(result.createSceneFromCoordinateSystem.id),
  });
  // The server nominates the first scene staged from a lens for that lens.
  const [createLensScene, { loading: stagingLens }] = useCreateSceneFromLensMutation({
    refetchQueries: ["GetLens", "GetArrayDataset"],
    awaitRefetchQueries: true,
    onCompleted: (result) => onCreated(result.createSceneFromLens.id),
  });

  // No grid means the dataset has no space of its own yet, so there is nothing
  // to build over and nothing for a registration to have left from either.
  if (!dataset.intrinsicSystem) return null;

  const stageSceneIn = (world: string) =>
    lens
      ? createLensScene({ variables: { input: { lens: lens.id, world } } })
      : createScene({
          variables: {
            input: {
              coordinateSystem: world,
              // A nomination is a lens': the dataset's is its whole lens'. Only
              // when it nominates nothing yet: staging a second scene is not a
              // claim that it should replace the picture someone chose.
              defaultFor:
                dataset.defaultScene || !dataset.fullLens ? undefined : [dataset.fullLens.id],
            },
          },
        });

  return (
    <VisualizeControl
      lens={(lens ?? dataset.fullLens)?.id}
      onScene={onCreated}
      stageSceneIn={stageSceneIn}
      staging={stagingDataset || stagingLens}
      errorTitle="Couldn't visualize the dataset"
      size={size}
      variant={variant}
    />
  );
};

type DrawnIn = { __typename?: string; id: string; name: string };

/**
 * The backdrop's one sentence: what visualizing it will make, read off the
 * server's choice. A scene keeps its explanation (the viewer draws a world); a
 * chart names its axis and the space it is laid along when that is not the
 * data's own; with nothing that can show it, the server's reason for its own
 * space.
 */
const backdropSentence = ({
  sliced,
  chosen,
  own,
}: {
  sliced: boolean;
  chosen: VisualizationOption | undefined;
  own: VisualizationOption | undefined;
}): string => {
  if (!chosen) {
    if (own?.reason) return own.reason;
    return sliced
      ? "This lens is not rendered in any scene yet. A scene of it draws just this part of the dataset, where it was cut from."
      : "Not rendered in any scene yet. A scene composes it into a world, which is what the viewer draws.";
  }
  if (chosen.kind === VisualizationKind.Scene && chosen.own) {
    return sliced
      ? "This lens is not rendered in any scene yet. A scene of it draws just this part of the dataset, where it was cut from."
      : "Not rendered in any scene yet. A scene composes it into a world, which is what the viewer draws.";
  }
  const where = chosen.own ? "" : `, in ${chosen.world.name}`;
  return `${sliced ? "This lens is" : "It is"} not shown anywhere yet. Visualizing draws it as ${optionPhrase(chosen)}${where}.`;
};

/**
 * What the page shows where the renderer would be, when the dataset is in no
 * scene yet: what this data IS, and the one action that follows from it.
 *
 * Deliberately short. The details — every pyramid level, every axis unit, the
 * placement graph — have their own pages and their own panel; repeating them
 * here would bury the sentence that actually matters, which is that there is
 * nothing to render until someone composes a scene.
 */
export const DatasetBackdrop = ({
  dataset,
  lens,
  onSceneCreated,
  drawnIn,
}: {
  dataset: PageDataset;
  /** The lens the page is about. Absent only in the embedded dataset viewer. */
  lens?: ArrayDetailLens;
  onSceneCreated: (sceneId: string) => void;
  /**
   * The charts and grids already drawing it, which this page cannot render in
   * place: offered to open, so a second click does not make a second one.
   */
  drawnIn?: readonly DrawnIn[];
}) => {
  const worlds = useDatasetWorlds(dataset);
  const { chosen, own } = useVisualizationOptions((lens ?? dataset.fullLens)?.id);
  const elsewhere = (drawnIn ?? []).filter(
    (shown) => shown.__typename === "Chart" || shown.__typename === "Grid",
  );
  const axes = dataset.intrinsicSystem?.axes ?? [];

  // The same "64z 2048y 2048x" the title overlay uses — one dataset should not
  // read two ways depending on whether it has a scene yet.
  const dimensions = lens
    ? lensLabel(lens)
    : formatShape(dataset.axisNames, dataset.shape);

  return (
    <div className="flex h-full w-full items-center justify-center p-6">
      <div className="flex w-full max-w-md flex-col items-center gap-4 text-center">
        <div className="flex flex-col items-center gap-2">
          <h2 className="text-lg font-semibold">
            {lens ? lensTitle(lens) : dataset.name}
          </h2>
          <div className="font-mono text-xs text-muted-foreground">{dimensions}</div>
          <div className="flex flex-wrap justify-center gap-1.5">
            {dataset.multiscale && (
              <Badge variant="outline" className="text-[0.625rem]">
                {dataset.dataArrays.length} levels
              </Badge>
            )}
            {axes.length > 0 && (
              <Badge variant="outline" className="text-[0.625rem]">
                {axes.length}D
              </Badge>
            )}
            {worlds.length > 0 && (
              <Badge variant="outline" className="text-[0.625rem]">
                registered in {worlds.length}{" "}
                {worlds.length === 1 ? "space" : "spaces"}
              </Badge>
            )}
          </div>
        </div>

        {elsewhere.length > 0 && (
          <div className="flex flex-col items-center gap-1.5">
            <span className="text-xs uppercase tracking-wide text-muted-foreground">
              Shown as
            </span>
            <div className="flex flex-wrap justify-center gap-1.5">
              {elsewhere.map((shown) => {
                const Link = shown.__typename === "Chart" ? MikroChart : MikroGrid;
                const Icon = shown.__typename === "Chart" ? ChartSpline : Grid3x3;
                return (
                  <Button key={`${shown.__typename}:${shown.id}`} asChild size="sm" variant="secondary">
                    <Link.DetailLink object={shown}>
                      <Icon className="mr-1.5 h-4 w-4" />
                      {shown.name}
                    </Link.DetailLink>
                  </Button>
                );
              })}
            </div>
          </div>
        )}

        <p className="text-sm text-muted-foreground">
          {backdropSentence({ sliced: !!lens && lens.slices.length > 0, chosen, own })}
        </p>

        <CreateSceneControl
          dataset={dataset}
          lens={lens}
          onCreated={onSceneCreated}
          // Already shown: another is a second one, not the way in.
          variant={elsewhere.length > 0 ? "outline" : "default"}
        />
      </div>
    </div>
  );
};
