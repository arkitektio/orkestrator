import { ElektroExperiment } from "@/core/linkers";
import { ErrorNote } from "@/core/ui/error-note";
import { useGetExperimentSceneQuery } from "../../api/graphql";
import { ExperimentScene } from "../experiment/ExperimentScene";

/**
 * The runs a fitter kept, over the recordings they were compared to: the experiment it drew
 * them in, whatever that holds. Same quantities share a row, so before, after and target lie
 * on each other. It only draws an experiment that exists: looking at a fit writes nothing.
 */
export const FitComparison = ({ experiment }: { experiment: { id: string; name: string } }) => {
  // `errorPolicy: "all"` as on the experiment page: a layer timed by a lookup nulls its own
  // placement with an error, which the renderer reads.
  const { data, error } = useGetExperimentSceneQuery({ variables: { id: experiment.id }, errorPolicy: "all" });

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-2">
        <div className="min-w-0 truncate text-xs font-semibold" title={experiment.name}>
          {experiment.name}
        </div>
        <ElektroExperiment.DetailLink
          object={experiment}
          className="shrink-0 text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
        >
          Open on timeline
        </ElektroExperiment.DetailLink>
      </div>
      {data?.experiment ? (
        <div className="h-72 overflow-hidden rounded-md">
          <ExperimentScene.Provider
            experiment={data.experiment}
            annotatable={false}
            layoutMode="SHARED"
            placementErrors={error?.graphQLErrors}
          >
            <ExperimentScene.MiniViewport />
          </ExperimentScene.Provider>
        </div>
      ) : (
        <ErrorNote error={error} title="Couldn't read the traces" />
      )}
    </div>
  );
};
