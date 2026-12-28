import { useMemo } from "react";
import { channelLight } from "@/mikro/lib/fluorophores/channelLight";
import { lightText } from "@/mikro/lib/fluorophores/channelName";
import { useDatasetRecording } from "@/mikro/lib/recording/useRecording";
import { valuesText } from "@/mikro/lib/valuesText";
import type { LayerState } from "../../platform/model/layerModel";
import { layerPins } from "../../platform/layerui/LayerNamePopover";
import { ChannelLegendHover, useChannelReading } from "../chrome/ChannelLegendCard";
import { cascadesOf, dyesOf, isOpen, legendEntries, type LegendEntry, type Reading } from "../chrome/legendEntries";

const LINE = "block w-fit max-w-full truncate text-[10px] leading-tight text-muted-foreground";

const useLightText = (dataset: string, channel: number | null) => {
  const recorded = useDatasetRecording(dataset);
  return useMemo(() => lightText(channelLight(recorded, channel)), [recorded, channel]);
};

const all = (labels: readonly string[]) => [...new Set(labels)].join(", ");

/** The target, or the dye where the layer is already called by its target. Null: neither is known, or the name says it. */
export const shownBy = (reading: Reading | undefined, label: string): string | null => {
  const target = all(cascadesOf(reading).map(([first]) => first!.label));
  const said = target === label ? all(dyesOf(reading).map((dye) => dye.label)) : target;
  return said && said !== label ? said : null;
};

/** One channel: "NeuN · 488 nm → 500–550 nm", unfolding on hover. Dotted in its colour where the layer has several. */
const Channel = ({ entry, label, light, dotted }: { entry: LegendEntry; label: string; light: string | null; dotted: boolean }) => {
  const reading = useChannelReading(entry.dataset, entry.channel);
  const shown = shownBy(reading, label);
  const open = isOpen(reading);
  const lit = light === label ? null : light;
  if (!shown && !lit && !open) return null;
  return (
    <ChannelLegendHover entry={entry} reading={reading} title={shown ?? label} side="left">
      <span className={LINE}>
        {dotted && <span className="mr-1 inline-block size-1.5 rounded-full" style={{ background: entry.color }} />}
        {shown ? <span className="font-medium text-foreground/80">{shown}</span> : !lit && "Which dye"}
        {shown && lit && " · "}
        {lit}
        {open && <span className="text-amber-600 dark:text-amber-400"> ?</span>}
      </span>
    </ChannelLegendHover>
  );
};

/**
 * What the layer shows, under whatever somebody called it: what its values are
 * of ("Distance, µm"), else per channel its target and the light it was
 * recorded with, unfolding on hover to the antibodies, the dye and its spectrum.
 * Nothing where nothing is known, or where the name says just that.
 */
export const LayerLegend = ({ layer, label }: { layer: LayerState; label: string }) => {
  const pins = layerPins(layer);
  // Null: it pins no channel.
  const channel = pins.find(({ axis }) => axis === "c")?.value ?? null;
  const light = useLightText(layer.lens.dataset.id, channel);
  const values = valuesText(layer.lens.activeAnchors, pins);
  // A hidden layer's row still says what it would show.
  const entries = values ? [] : legendEntries([{ ...layer, visible: true }]);
  if (entries.length === 0) {
    const name = values ?? light;
    return name && name !== label ? <span className={LINE} title={name}>{name}</span> : null;
  }
  const several = entries.length > 1;
  return (
    <div className={several ? "flex flex-wrap gap-x-2" : undefined}>
      {entries.map((entry) => (
        <Channel key={entry.key} entry={entry} label={label} light={several ? null : light} dotted={several} />
      ))}
    </div>
  );
};
