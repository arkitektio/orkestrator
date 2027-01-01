import { useBlokReady } from "@arkitektio/bsx/preview/snapshotMode";
import { asStructure } from "@arkitektio/bsx/renderer/bloks/shared/index";
import { useBlok, useValue, type BlokRenderArgs } from "@arkitektio/bsx/renderer/runtime/index";
import { useSelectableParts, type Selection } from "@/core/blok/select/selection";
import { SceneHostGuard, useHeldLayer, useLayerObjects, useLensLayer } from "@/mikro/components/scene/sceneHost";

import { mikroLayerSchema } from "./index";

const KINDS: Record<string, "array" | "mesh"> = { "@mikro/arraylens": "array", "@mikro/meshlens": "mesh" };

/** The id a selection names, if it is an object's. */
const asObjectId = (value: unknown): number | null => {
  if (value == null || value === "" || typeof value === "object" || typeof value === "boolean") return null;
  const id = Number(value);
  return Number.isFinite(id) ? id : null;
};

const asObjects = (selection: Selection | null) =>
  selection && { value: asObjectId(selection.value), onChange: (id: number | null) => selection.setValue(id) };

export const MikroLayerRender = (args: BlokRenderArgs) => (
  // The scene's stores come after its first render.
  <SceneHostGuard>
    <Layer {...args} />
  </SceneHostGuard>
);

/** Draws in the scene, not here: only what keeps it from being drawn shows in its place. */
const Layer = ({ component }: BlokRenderArgs) => {
  const blok = useBlok(component, mikroLayerSchema);
  const value = asStructure(useValue(blok.value));
  const visible = useValue(blok.visible);
  const opacity = useValue(blok.opacity);
  const parts = useSelectableParts();
  const kind = value ? KINDS[value.__identifier] : undefined;
  const layer = useLensLayer(value && kind ? { kind, lens: String(value.object) } : null);

  useHeldLayer(layer.layerId, { visible, opacity });
  useLayerObjects(layer.layerId, asObjects(parts));

  const problem =
    value && !kind
      ? `A MikroLayer draws an array lens or a mesh lens, not ${value.__identifier}.`
      : layer.status === "unplaceable"
        ? "This layer has no place in this scene: nothing registers it to the scene's world."
        : layer.status === "failed"
          ? `This layer could not be drawn: ${layer.reason}`
          : null;
  useBlokReady(problem ? "failed" : value && layer.status === "loading" ? "pending" : "ready", problem ?? undefined);

  return problem ? <p className="p-2 text-sm text-muted-foreground">{problem}</p> : null;
};
