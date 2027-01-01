import { useMemo } from "react";
import { useModeStore } from "../../platform/stores/modeStore";
import { useSceneStore } from "../../platform/stores/sceneStore";
import { useViewerStore } from "../../platform/stores/viewerStore";
import { ChannelLegendHover, useChannelReading } from "./ChannelLegendCard";
import { isOpen, legendEntries, legendText, stainedBy, type LegendEntry } from "./legendEntries";

const Line = ({ entry }: { entry: LegendEntry }) => {
  const reading = useChannelReading(entry.dataset, entry.channel);
  const text = legendText(reading, entry.name);
  if (!text) return null;
  const stained = stainedBy(reading);
  return (
    <ChannelLegendHover entry={entry} reading={reading} title={text} side="right">
      <li className="pointer-events-auto flex min-w-0 cursor-default items-center gap-2 rounded px-1 py-0.5 hover:bg-foreground/10">
        <span className="size-2.5 shrink-0 rounded-full ring-1 ring-foreground/20" style={{ background: entry.color }} />
        <span className="min-w-0 truncate font-medium">{text}</span>
        {stained && <span className="min-w-0 truncate text-muted-foreground">{stained}</span>}
        {isOpen(reading) && <span className="shrink-0 text-amber-600 dark:text-amber-400">?</span>}
      </li>
    </ChannelLegendHover>
  );
};

/**
 * The key to the picture's colours: the target each channel on screen shows, and
 * on hover by which antibodies and dye, with its spectrum. Mikro says so
 * (`channelLabelling`); a "?" is one it leaves to somebody, answered on hover.
 * The layer rows say the same (`LayerLegend`), so it is off until asked for.
 * Away while the depth view draws other colours than the channels'.
 */
export const ChannelLegend = () => {
  const show = useViewerStore((s) => s.showChannelLegend);
  const depthView = useModeStore((s) => s.displayMode === "3D" && !!s.depthView);
  // By value: a contrast drag (a new layer per tick) changes no line.
  const key = useSceneStore((s) => JSON.stringify(legendEntries(s.layers)));
  const entries = useMemo(() => JSON.parse(key) as LegendEntry[], [key]);
  if (!show || depthView || entries.length === 0) return null;
  return (
    <ul className="pointer-events-none absolute bottom-24 left-8 z-10 flex max-w-[min(20rem,45%)] flex-col rounded-md bg-background/40 p-1 text-xs text-foreground empty:hidden">
      {entries.map((entry) => (
        <Line key={entry.key} entry={entry} />
      ))}
    </ul>
  );
};
