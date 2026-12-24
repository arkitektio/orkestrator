import { MetadataHeader } from "@/core/data/scene/metadata/MetadataChrome";
import { cn } from "@/core/util/utils";
import { roleText, secondsText } from "@/mikro/lib/recording/recordingAt";
import type { Span } from "@/mikro/lib/recording/timing";
import { wavelengthToColor } from "../lightpath/lightPathModel";

/** What was recorded is hatched, so that no colour is taken for that of a light. */
const HATCHED = `repeating-linear-gradient(-45deg, ${[
  "color-mix(in srgb, currentColor 80%, transparent) 0 1.5px",
  "color-mix(in srgb, currentColor 30%, transparent) 1.5px 4px",
].join(", ")})`;

/** What was only assumed is striped, in the colour it would have. */
const striped = (colour: string) =>
  `repeating-linear-gradient(45deg, ${colour} 0 3px, color-mix(in srgb, ${colour} 25%, transparent) 3px 6px)`;

const barColour = ({ light, reads, assumed }: Span) => {
  const colour = light?.nm != null ? wavelengthToColor(light.nm) : null;
  if (assumed && !reads) return { background: striped(colour ?? "color-mix(in srgb, currentColor 50%, transparent)") };
  return colour && { background: colour };
};

/** One turn of the loop a read is in: a line per part, a bar while it was held or recorded, a source's in its colour. */
export const TimingDiagram = ({
  turn,
  spans,
  names,
}: {
  /** What one turn made; null where nothing repeats. */
  turn: string | null;
  spans: readonly Span[];
  names: ReadonlyMap<string, string>;
}) => {
  const from = Math.min(...spans.map((span) => span.start));
  const to = Math.max(...spans.map((span) => span.end));
  const share = (seconds: number) => ((seconds - from) / (to - from || 1)) * 100;
  // By part, not by name: two lasers of one name are two lines.
  const lines = new Map<string, { name: string; bars: Span[] }>();
  for (const span of spans) {
    const parts = span.parts.map((part) => names.get(part) ?? part).join(", ") || "recording";
    // What a part was held at, and that it recorded meanwhile, are two lines.
    const both =
      span.reads &&
      spans.some(
        (one) => !one.reads && !one.routine && one.parts.join() === span.parts.join(),
      );
    const name = span.routine ?? (both ? "recording" : parts);
    const key = span.routine ?? `${both}|${span.parts.join()}`;
    const line = lines.get(key);
    if (line) line.bars.push(span);
    else lines.set(key, { name, bars: [span] });
  }
  return (
    <div className="flex w-full flex-col gap-1">
      <MetadataHeader>{turn ? `Timing of one ${turn}` : "Timing of the recording"}</MetadataHeader>
      {[...lines].map(([key, { name, bars }]) => (
        <div key={key} className="flex items-center gap-2">
          <span className="w-1/4 shrink-0 truncate text-right text-foreground/60" title={name}>
            {name}
          </span>
          <div className="relative h-2.5 min-w-0 flex-1 rounded-sm bg-foreground/5">
            {bars.map((bar) => (
              <div
                key={bar.block}
                data-nm={bar.light?.nm ?? undefined}
                data-assumed={bar.assumed ? true : undefined}
                title={[
                  name,
                  `${secondsText(bar.start)} to ${secondsText(bar.end)}`,
                  bar.role && roleText(bar.role),
                  bar.assumed && `assumed: ${bar.assumed}`,
                ]
                  .filter(Boolean)
                  .join(" · ")}
                className={cn(
                  "absolute inset-y-0 min-w-px rounded-sm",
                  bar.reads || bar.assumed ? "text-foreground" : bar.routine ? "bg-foreground/20" : "bg-foreground/50",
                  bar.reads && !bar.asked && "opacity-40",
                  // One step right after another, or while another went on.
                  bars.some((one) => one.start < bar.start && bar.start <= one.end) && "border-l border-background",
                )}
                style={{
                  left: `${share(bar.start)}%`,
                  width: `${share(bar.end) - share(bar.start)}%`,
                  ...(bar.reads && { background: HATCHED }),
                  ...barColour(bar),
                }}
              />
            ))}
          </div>
        </div>
      ))}
      <div className="flex justify-between pl-[calc(25%+0.5rem)] text-foreground/40">
        <span>{secondsText(from)}</span>
        <span>{secondsText(to)}</span>
      </div>
    </div>
  );
};
