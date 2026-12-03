import { useContext, useMemo } from "react";
import { SquareDashedMousePointer } from "lucide-react";

import { Button } from "@/core/ui/button";
import { layerDisplayLabel } from "../../../platform/layerui/layerIdentity";
import { isLabelLayerState, type LayerState } from "../../../platform/model/layerModel";
import { useModeStoreApi } from "../../../platform/stores/modeStore";
import { maskGridForLayer } from "../session/planeMapping";
import { MaskDesignStoreContext, useMaskDesignStore, useMaskDesignStoreApi } from "../store/maskDesignStore";

/**
 * "New mask" on an image layer's row: opens a mask session on the image's
 * grid and hands DESIGN to it, in the flat view. Disabled, with the reason,
 * when the image cannot hold a mask or a mask is already being drawn.
 */
type Props = { layer: LayerState; className?: string };

export const NewMaskButton = (props: Props) =>
  // A row drawn outside a scene's scope (no mask store) has no designer to open.
  useContext(MaskDesignStoreContext) && !isLabelLayerState(props.layer) ? <NewMaskButtonIn {...props} /> : null;

const NewMaskButtonIn = ({ layer, className }: Props) => {
  const busy = useMaskDesignStore((s) => s.session !== null);
  const maskApi = useMaskDesignStoreApi();
  const modeApi = useModeStoreApi();
  const source = useMemo(() => maskGridForLayer(layer), [layer]);

  const refusal = "refusal" in source ? source.refusal : busy ? "A mask is already being drawn in this scene." : null;
  return (
    <Button
      variant="ghost"
      size="xs"
      className={className}
      disabled={refusal !== null}
      title={refusal ?? "Draw a new instance mask on this image"}
      onClick={(event) => {
        event.stopPropagation();
        if ("refusal" in source || busy) return;
        maskApi.getState().start({
          sourceLayerId: layer.id,
          sourceLabel: layer.lens.dataset.name?.trim() || layerDisplayLabel(layer),
          imageDatasetId: source.imageDatasetId,
          grid: source.grid,
        });
        const mode = modeApi.getState();
        mode.setDesignTarget("mask");
        mode.setDisplayMode("2D");
        mode.setInteractionMode("DESIGN");
      }}
    >
      <SquareDashedMousePointer className="h-3 w-3" />
    </Button>
  );
};
