import { Eye, EyeOff } from "lucide-react";
import * as React from "react";

import { renderChildList } from "@arkitektio/bsx/renderer/bloks/shared/index";
import { BlokItemKeyProvider, useBlok, useEventAction, useValue, type BlokRenderArgs } from "@arkitektio/bsx/renderer/runtime/index";
import { Button } from "@/core/ui/button";
import { Slider } from "@/core/ui/slider";
import { cn } from "@/core/util/utils";
import {
  SceneHostGuard,
  UNSAVED_LAYER_PREFIX,
  useDrawingTool,
  useLayerContrast,
  useLayerSessionVisibility,
  useSceneHostLayers,
  type SceneHostLayer,
} from "@/mikro/components/scene/sceneHost";

import { mikroDrawToolSchema, mikroLayerPartSchema } from "./index";

/** The layer the parts inside a `MikroLayers` are about. */
const LayerContext = React.createContext<SceneHostLayer | null>(null);

export const MikroLayersRender = (args: BlokRenderArgs) => (
  <SceneHostGuard>
    <Layers {...args} />
  </SceneHostGuard>
);

/** The layers the scene page's Layers tab lists, less those nothing draws. */
const isListed = (layer: SceneHostLayer) =>
  layer.placeable && layer.typename !== "AnnotationLayer" && !layer.id.startsWith(UNSAVED_LAYER_PREFIX);

const Layers = ({ component, buildChild }: BlokRenderArgs) => (
  <>
    {useSceneHostLayers()
      .filter(isListed)
      .map((layer) => (
        // Keyed as a foreach's items: each layer's children hold their own locals.
        <BlokItemKeyProvider key={layer.id} itemKey={layer.id}>
          <LayerContext.Provider value={layer}>{renderChildList(component.children, buildChild)}</LayerContext.Provider>
        </BlokItemKeyProvider>
      ))}
  </>
);

export const MikroLayerNameRender = ({ component }: BlokRenderArgs) => {
  const className = useValue(useBlok(component, mikroLayerPartSchema).className);
  const layer = React.useContext(LayerContext);
  if (!layer) return null;
  return (
    <span className={cn("min-w-0 truncate text-sm", !layer.visible && "text-muted-foreground", className)} title={layer.name}>
      {layer.name}
    </span>
  );
};

export const MikroLayerVisibleRender = ({ component }: BlokRenderArgs) => {
  const className = useValue(useBlok(component, mikroLayerPartSchema).className);
  const layer = React.useContext(LayerContext);
  const { set } = useLayerSessionVisibility();
  if (!layer) return null;
  const Icon = layer.visible ? Eye : EyeOff;
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      aria-pressed={layer.visible}
      aria-label={`Show ${layer.name}`}
      className={cn("shrink-0", !layer.visible && "text-muted-foreground", className)}
      onClick={() => set(layer.id, !layer.visible)}
    >
      <Icon />
    </Button>
  );
};

export const MikroLayerContrastRender = ({ component }: BlokRenderArgs) => {
  const className = useValue(useBlok(component, mikroLayerPartSchema).className);
  const layer = React.useContext(LayerContext);
  return layer ? <Contrast layer={layer} className={className} /> : null;
};

const NUMBER = new Intl.NumberFormat("en-US", { maximumSignificantDigits: 3, notation: "compact" });

const Contrast = ({ layer, className }: { layer: SceneHostLayer; className?: string }) => {
  const contrast = useLayerContrast(layer.id);
  if (!contrast) return null;
  const { low, high, min, max, set } = contrast;
  const span = max - min;
  const whole = Number.isInteger(min) && Number.isInteger(max) && span >= 100;
  return (
    <div className={cn("flex w-full min-w-24 items-center gap-2 text-xs tabular-nums text-muted-foreground", className)}>
      <span className="w-9 shrink-0 text-right">{NUMBER.format(low)}</span>
      <Slider
        aria-label={`Contrast of ${layer.name}`}
        min={min}
        max={max}
        step={whole ? 1 : span / 1000 || 1}
        minStepsBetweenThumbs={1}
        value={[low, high]}
        onValueChange={([nextLow, nextHigh]) => set(nextLow, nextHigh)}
      />
      <span className="w-9 shrink-0">{NUMBER.format(high)}</span>
    </div>
  );
};

export const MikroDrawToolRender = (args: BlokRenderArgs) => (
  <SceneHostGuard>
    <DrawTool {...args} />
  </SceneHostGuard>
);

/** Draws in the scene, not here: only a shape this view cannot draw shows in its place. */
const DrawTool = ({ component }: BlokRenderArgs) => {
  const blok = useBlok(component, mikroDrawToolSchema);
  const kind = useValue(blok.kind) ?? "PATH";
  const active = useValue(blok.active) !== false;
  const { available } = useDrawingTool(kind, active, useEventAction(blok.onDraw));
  if (!active || available) return null;
  return <p className="p-2 text-sm text-muted-foreground">Switch the scene to 3D to draw a {kind.toLowerCase()}.</p>;
};
