import type { ApolloError } from "@apollo/client";
import { asStructure } from "@arkitektio/bsx/renderer/bloks/shared/index";
import { useBlok, useValue, type BlokRenderArgs } from "@arkitektio/bsx/renderer/runtime/index";

import { cn } from "@/core/util/utils";
import { useGetExperimentSceneQuery } from "../api/graphql";
import { ExperimentScene } from "../components/experiment/ExperimentScene";
import { ElektroDataScope } from "../components/store/ElektroDataScope";

import { elektroExperimentSchema } from "./index";

/** An experiment's traces in the read-only mini timeline, as the inline trace viewer draws them. */
export const ElektroExperimentRender = ({ component }: BlokRenderArgs) => {
  const blok = useBlok(component, elektroExperimentSchema);
  const value = asStructure(useValue(blok.value));
  const height = useValue(blok.height) ?? "16rem";
  const className = useValue(blok.className);
  // `errorPolicy: "all"` as on the experiment page: a lookup-timed layer nulls
  // its own `asAffine` with an error, which the renderer reads.
  const { data, error } = useGetExperimentSceneQuery({
    variables: { id: String(value?.object ?? "") },
    skip: !value,
    errorPolicy: "all",
  });
  const experiment = data?.experiment;

  return (
    <div className={cn("relative overflow-hidden rounded-lg", className)} style={{ height }}>
      {experiment ? (
        // A blok renders outside the module root, where the trace stores live.
        <ElektroDataScope>
          <ExperimentScene.Provider
            key={experiment.id}
            experiment={experiment}
            annotatable={false}
            placementErrors={(error as ApolloError | undefined)?.graphQLErrors}
          >
            <ExperimentScene.MiniViewport />
          </ExperimentScene.Provider>
        </ElektroDataScope>
      ) : (
        <div className="flex h-full items-center justify-center rounded-lg bg-muted p-4 text-center text-sm text-muted-foreground">
          {!value ? "No experiment yet." : error ? `The experiment could not be loaded: ${error.message}` : "Loading…"}
        </div>
      )}
    </div>
  );
};
