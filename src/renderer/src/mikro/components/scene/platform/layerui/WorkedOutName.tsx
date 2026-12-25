import { useWorkedOutNames } from "@/mikro/components/entity/useChannelMatches";
import { valuesText } from "@/mikro/lib/valuesText";
import type { LayerState } from "../model/layerModel";
import { layerPins } from "./LayerNamePopover";

/**
 * What the layer's channel is by what is on record, under whatever somebody
 * called it: what its values are of ("Distance, µm"), else the sample's
 * fluorophore and the light it was recorded with. Nothing where nothing is
 * known, or where the name says just that.
 */
export const WorkedOutName = ({ layer, label }: { layer: LayerState; label: string }) => {
  const pins = layerPins(layer);
  // Null: it pins no channel.
  const channel = pins.find(({ axis }) => axis === "c")?.value ?? null;
  const recorded = useWorkedOutNames(layer.lens.dataset.id).get(channel);
  const name = valuesText(layer.lens.activeAnchors, pins) ?? recorded;
  if (!name || name === label) return null;
  return (
    <span className="block truncate text-[10px] leading-tight text-muted-foreground" title={name}>
      {name}
    </span>
  );
};
