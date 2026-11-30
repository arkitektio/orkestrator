import { asStructure } from "@arkitektio/bsx/renderer/bloks/shared/index";
import { useBlok, useValue, type BlokRenderArgs } from "@arkitektio/bsx/renderer/runtime/index";

import { cn } from "@/core/util/utils";
import { useMorphologyModelQuery } from "../api/graphql";
import { MorphologyScene } from "../components/morphology/MorphologyScene";

import { elektroModelSchema } from "./index";

/** A neuron model's morphology, as the model display draws it. */
export const ElektroModelRender = ({ component }: BlokRenderArgs) => {
  const blok = useBlok(component, elektroModelSchema);
  const value = asStructure(useValue(blok.value));
  const height = useValue(blok.height) ?? "24rem";
  const className = useValue(blok.className);
  const { data, error } = useMorphologyModelQuery({
    variables: { id: String(value?.object ?? "") },
    skip: !value,
  });
  const model = data?.neuronModel;

  return (
    <div className={cn("relative overflow-hidden rounded-lg", className)} style={{ height }}>
      {model ? (
        <MorphologyScene.Embedded model={model} />
      ) : (
        <div className="flex h-full items-center justify-center rounded-lg bg-muted p-4 text-center text-sm text-muted-foreground">
          {!value ? "No model yet." : error ? `The model could not be loaded: ${error.message}` : "Loading…"}
        </div>
      )}
    </div>
  );
};
