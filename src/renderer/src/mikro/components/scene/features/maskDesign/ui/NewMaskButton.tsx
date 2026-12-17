import { useContext, useMemo } from "react";
import { PencilRuler, SquareDashedMousePointer } from "lucide-react";

import { Button } from "@/core/ui/button";
import { layerDisplayLabel } from "../../../platform/layerui/layerIdentity";
import { isLabelLayerState, type LayerState } from "../../../platform/model/layerModel";
import { useModeStoreApi } from "../../../platform/stores/modeStore";
import { useSceneStoreApi } from "../../../platform/stores/sceneStore";
import { maskSourceOf } from "../commit/maskDatasetInput";
import { baseDimsFor } from "../session/baseMask";
import { imagesUnder } from "../session/maskImage";
import { maskGridForLayer } from "../session/planeMapping";
import {
  MaskDesignStoreContext,
  useMaskDesignStore,
  useMaskDesignStoreApi,
  type MaskSession,
} from "../store/maskDesignStore";

/**
 * The mask designer's button on a layer row, opening a session in DESIGN in
 * the flat view (in the quad: in its three slice panels, where it already is):
 *
 * - on an IMAGE layer, **New mask** on the image's grid;
 * - on a LABEL layer, **Correct mask**: the mask's own grid, its chunks read as
 *   the session reaches them, committed as a NEW dataset derived from it.
 *
 * Disabled, with the reason, when the layer cannot hold a mask or one is
 * already open in this scene.
 */
type Props = { layer: LayerState; className?: string };

export const NewMaskButton = (props: Props) =>
  // A row drawn outside a scene's scope (no mask store) has no designer to open.
  useContext(MaskDesignStoreContext) ? <MaskButtonIn {...props} /> : null;

const labelOf = (layer: LayerState) => layer.lens.dataset.name?.trim() || layerDisplayLabel(layer);

/** A session for `layer`, or why there cannot be one. */
const sessionFor = (layer: LayerState, layers: readonly LayerState[]): MaskSession | string => {
  const source = maskGridForLayer(layer);
  if ("refusal" in source) return source.refusal;
  if (!isLabelLayerState(layer)) {
    return {
      mode: "create",
      sourceLayerId: layer.id,
      sourceLabel: labelOf(layer),
      imageLayerId: layer.id,
      image: maskSourceOf(layer.lens, source.grid),
      grid: source.grid,
      base: null,
    };
  }
  const dataset = layer.lens.dataset;
  const level0 = dataset.dataArrays.find((array) => array.level === 0 && array.store);
  if (!level0?.store) return "The mask has no full-resolution array to edit.";
  const base = {
    datasetId: dataset.id,
    layerId: layer.id,
    store: { id: level0.store.id, key: level0.store.key },
    axisNames: dataset.axisNames,
    shape: level0.shape,
  };
  const dims = baseDimsFor(source.grid, base);
  if (typeof dims === "string") return dims;
  const images = imagesUnder(layer, source.grid, layers);
  const image = images.find((candidate) => candidate.visible !== false) ?? images[0] ?? null;
  return {
    mode: "edit",
    sourceLayerId: layer.id,
    sourceLabel: labelOf(layer),
    imageLayerId: image?.id ?? null,
    // What is under it is read at commit (`correctedOn`).
    image: null,
    grid: source.grid,
    base,
  };
};

const MaskButtonIn = ({ layer, className }: Props) => {
  const busy = useMaskDesignStore((s) => s.session !== null);
  const maskApi = useMaskDesignStoreApi();
  const modeApi = useModeStoreApi();
  const sceneApi = useSceneStoreApi();
  const editing = isLabelLayerState(layer);
  // Whether the layer can hold a session at all; the image under a mask is
  // looked up on click, against the scene as it is then.
  const refusalOfLayer = useMemo(() => {
    const session = sessionFor(layer, []);
    return typeof session === "string" ? session : null;
  }, [layer]);

  const refusal = refusalOfLayer ?? (busy ? "A mask is already being drawn in this scene." : null);
  const Icon = editing ? PencilRuler : SquareDashedMousePointer;
  return (
    <Button
      variant="ghost"
      size="xs"
      className={className}
      disabled={refusal !== null}
      title={refusal ?? (editing ? "Correct this mask (saved as a new mask; the original stays)" : "Draw a new instance mask on this image")}
      onClick={(event) => {
        event.stopPropagation();
        if (refusal) return;
        const session = sessionFor(layer, sceneApi.getState().layers);
        if (typeof session === "string") return;
        maskApi.getState().start(session);
        const mode = modeApi.getState();
        mode.setDesignTarget("mask");
        // The quad's slice panels are flat views already: the mask is drawn there, the 3D panel stays.
        if (!mode.flatPanels) mode.setDisplayMode("2D");
        mode.setInteractionMode("DESIGN");
      }}
    >
      <Icon className="h-3 w-3" />
    </Button>
  );
};
