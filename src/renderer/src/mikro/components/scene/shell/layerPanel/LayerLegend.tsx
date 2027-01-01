import { useMemo } from "react";
import { ValueQuantity } from "@/mikro/api/graphql";
import { channelLight } from "@/mikro/lib/fluorophores/channelLight";
import { lightText } from "@/mikro/lib/fluorophores/channelName";
import { useDatasetRecording } from "@/mikro/lib/recording/useRecording";
import { anchorSaying } from "@/mikro/lib/anchorSays";
import { contrastBrief, type ContrastLike, contrastTitle } from "@/mikro/lib/contrast/contrastText";
import { isHounsfield } from "@/mikro/lib/contrast/hounsfield";
import type { LayerState } from "../../platform/model/layerModel";
import { pinsAt } from "../../platform/model/pinsAt";
import { layerPins } from "../../platform/layerui/LayerNamePopover";
import { ChannelLegendHover, LegendHover, useChannelReading } from "../chrome/ChannelLegendCard";
import { ContrastCard } from "../chrome/ContrastCard";
import { briefly, cascadesOf, dyesOf, isOpen, legendEntries, stainedBy, type LegendEntry, type Reading } from "../chrome/legendEntries";

const LINE = "block w-fit max-w-full truncate text-[10px] leading-tight text-muted-foreground";

const useLightText = (dataset: string, channel: number | null) => {
  const recorded = useDatasetRecording(dataset);
  return useMemo(() => lightText(channelLight(recorded, channel)), [recorded, channel]);
};

const all = (labels: readonly string[]) => [...new Set(labels)].join(", ");

/** The target, or the dye where the layer is already called by its target. Null: neither is known, or the name says it. */
export const shownBy = (reading: Reading | undefined, label: string): string | null => {
  const targets = cascadesOf(reading).map(([first]) => first!);
  const named = all(targets.map((target) => target.label)) === label || all(targets.map(briefly)) === label;
  const said = all((named ? dyesOf(reading) : targets).map(briefly));
  return said && said !== label ? said : null;
};

/** One channel: "NeuN · 488 nm → 500–550 nm", unfolding on hover. Dotted in its colour where the layer has several. */
const Channel = ({ entry, label, light, dotted }: { entry: LegendEntry; label: string; light: string | null; dotted: boolean }) => {
  const reading = useChannelReading(entry.dataset, entry.channel);
  const shown = shownBy(reading, label);
  const open = isOpen(reading);
  // Beside the target only: called by its target, the layer's line is the dye already.
  const stained = shown && shown === all(cascadesOf(reading).map(([first]) => briefly(first!))) ? stainedBy(reading) : null;
  const lit = light === label ? null : light;
  if (!shown && !lit && !open) return null;
  return (
    <ChannelLegendHover entry={entry} reading={reading} title={shown ?? label} side="left">
      <span className={LINE}>
        {dotted && <span className="mr-1 inline-block size-1.5 rounded-full" style={{ background: entry.color }} />}
        {shown ? <span className="font-medium text-foreground/80">{shown}</span> : !lit && "Which dye"}
        {stained && ` (${stained})`}
        {shown && lit && " · "}
        {lit}
        {open && <span className="text-amber-600 dark:text-amber-400"> ?</span>}
      </span>
    </ChannelLegendHover>
  );
};

/** Where the layer reads its anchors: of a layer of one channel, at that channel. */
const pinsOf = (layer: LayerState) =>
  pinsAt(layer, layer.intensityAxis, layer.channels.length === 1 ? layer.channels[0]!.intensityIndex : undefined);

/** A CT or MR image, or any whose values are of something: "Attenuation, HU · 120 kV", "T1-weighted · TR 500 ms · TE 10 ms". */
const Contrasted = ({ layer, title, label, contrast }: { layer: LayerState; title: string; label: string; contrast: ContrastLike | null }) => {
  const pins = pinsOf(layer);
  const anchors = layer.lens.activeAnchors;
  const transfer = layer.channels.length === 1 ? layer.channels[0]!.transfer : null;
  const counts = anchorSaying(anchors, pins, (anchor) => anchor.valueHistogram)?.valueHistogram ?? null;
  const hounsfield = transfer && isHounsfield(anchorSaying(anchors, pins, (anchor) => anchor.meaning)?.meaning) ? { transfer, counts } : null;
  const brief = contrast && contrastBrief(contrast);
  const said = title === label ? null : title;
  const line = (
    <span className={LINE} title={contrast || hounsfield ? undefined : title}>
      {said && (contrast || hounsfield ? <span className="font-medium text-foreground/80">{said}</span> : said)}
      {said && brief && " · "}
      {brief ?? (!said && hounsfield && "HU")}
    </span>
  );
  if (!contrast && !hounsfield) return said && line;
  return (
    <LegendHover side="left" card={<ContrastCard title={title} contrast={contrast} hounsfield={hounsfield} />}>
      {line}
    </LegendHover>
  );
};

/**
 * What the layer shows, under whatever somebody called it: what its values are
 * of or were weighted by ("Distance, µm", "T1-weighted · TE 10 ms"), else per
 * channel its target and the light it was recorded with. Unfolds on hover: to
 * the settings and tissues, or the antibodies, the dye and its spectrum.
 * Nothing where nothing is known, or where the name says just that.
 */
export const LayerLegend = ({ layer, label }: { layer: LayerState; label: string }) => {
  const pins = layerPins(layer);
  // Null: it pins no channel.
  const channel = pins.find(({ axis }) => axis === "c")?.value ?? null;
  const light = useLightText(layer.lens.dataset.id, channel);
  const anchors = layer.lens.activeAnchors;
  const picked = pinsOf(layer);
  const contrast = anchorSaying(anchors, picked, (anchor) => anchor.contrast)?.contrast ?? null;
  const meaning = anchorSaying(anchors, picked, (anchor) => anchor.meaning)?.meaning ?? null;
  // How much signal there was (photons, adu) says nothing of what is seen: the dyes do.
  const title = !contrast && meaning?.quantity === ValueQuantity.Signal ? null : contrastTitle(contrast, meaning);
  if (title) return <Contrasted layer={layer} title={title} label={label} contrast={contrast} />;
  // A hidden layer's row still says what it would show.
  const entries = legendEntries([{ ...layer, visible: true }]);
  if (entries.length === 0) return light && light !== label ? <span className={LINE} title={light}>{light}</span> : null;
  const several = entries.length > 1;
  return (
    <div className={several ? "flex flex-wrap gap-x-2" : undefined}>
      {entries.map((entry) => (
        <Channel key={entry.key} entry={entry} label={label} light={several ? null : light} dotted={several} />
      ))}
    </div>
  );
};
