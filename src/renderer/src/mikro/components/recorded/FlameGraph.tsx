import { useMemo, useState } from "react";
import { Flame as FlameIcon } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/core/ui/popover";
import { cn } from "@/core/util/utils";
import type { Bar, Flame } from "@/mikro/lib/recording/flame";
import { secondsText } from "@/mikro/lib/recording/recordingAt";
import { sourceName } from "@/mikro/lib/recording/recorded";
import type { Timing } from "./recordedGroups";
import { HATCHED, barColour } from "./TimingDiagram";

type Names = ReadonlyMap<string, string>;

/** Rows drawn at once: what is further in is seen by clicking what it is in. */
const MOST_ROWS = 8;

const percentText = (share: number) => (share < 0.01 ? "less than 1 %" : `${Math.round(share * 100)} %`);

const nameOf = ({ turn, turns, parts, light, routine, reads }: Bar, names: Names): string => {
  const partName = (part: string) => {
    const name = names.get(part) ?? part;
    return part === light?.part ? sourceName(name, light.nm) : name;
  };
  // The light first: one camera records under many.
  const all = light ? [light.part, ...parts.filter((part) => part !== light.part)] : parts;
  const what = routine ?? all.map(partName).join(", ");
  return [turn && `${turn} × ${turns}`, what || (reads && "recording")].filter(Boolean).join(" · ") || "held";
};

const detailOf = (bar: Bar, flame: Flame, names: Names): string =>
  [
    nameOf(bar, names),
    `${secondsText(bar.total)} in all, ${percentText(bar.total / flame.total)}`,
    bar.turns > 1 && `${secondsText(bar.one)} each`,
    bar.alongside > 0 && `${bar.alongside} more at the same time`,
    bar.follows && "when it began is not in the file",
    bar.assumed && `assumed: ${bar.assumed}`,
  ]
    .filter(Boolean)
    .join(" · ");

/** The bars from the outermost to this one; empty where it is not there. */
const pathTo = (bars: readonly Bar[], block: number): Bar[] => {
  for (const bar of bars) {
    if (bar.block === block) return [bar];
    const further = pathTo(bar.below, block);
    if (further.length > 0) return [bar, ...further];
  }
  return [];
};

type Drawn = { bar: Bar; left: number; width: number };

/** Row by row, in percent of what is looked at. */
const rowsOf = (bars: readonly Bar[]): Drawn[][] => {
  const rows: Drawn[][] = [];
  const lay = (some: readonly Bar[], row: number, left: number, width: number) => {
    for (const bar of some) {
      const drawn = { bar, left: left + bar.start * width, width: bar.share * width };
      (rows[row] ??= []).push(drawn);
      lay(bar.below, row + 1, drawn.left, drawn.width);
    }
  };
  lay(bars, 0, 0, 100);
  return rows;
};

const recordedText = ({ recorded, total }: Flame): string =>
  recorded === null
    ? "for how much of it anything was recorded is not in the file"
    : `recording for ${percentText(recorded / total)} of it`;

const ROW = "h-5 rounded-sm text-left text-[10px] leading-5 text-foreground";

/** Where the time of a recording went: what ran in a bar stands below it, as wide as it took of it. */
export const FlameGraph = ({ flame, names }: { flame: Flame; names: Names }) => {
  const [asked, setAsked] = useState<number | null>(null);
  const [pointed, setPointed] = useState<number | null>(null);
  const path = asked === null ? [] : pathTo(flame.bars, asked);
  const shown = path.at(-1);
  const rows = rowsOf(shown ? shown.below : flame.bars);
  const hidden = rows.length > MOST_ROWS;
  const about = (pointed === null ? undefined : pathTo(flame.bars, pointed).at(-1)) ?? shown;
  const pointing = (block: number | null) => ({
    onMouseEnter: () => setPointed(block),
    onMouseLeave: () => setPointed(null),
    onFocus: () => setPointed(block),
    onBlur: () => setPointed(null),
  });

  return (
    <div className="flex min-w-0 flex-col gap-2 p-3 text-xs">
      <div className="flex items-baseline justify-between gap-2">
        <span className="font-medium">Where the time went</span>
        <span className="text-[10px] text-muted-foreground">
          {secondsText(flame.total)}, {recordedText(flame)}
        </span>
      </div>
      <div className="flex flex-col gap-px">
        <button
          type="button"
          className={cn(ROW, "truncate bg-foreground/10 px-1.5", shown && "opacity-60 hover:opacity-100")}
          onClick={() => setAsked(null)}
        >
          all of it
        </button>
        {path.map((bar) => (
          <button
            key={bar.block}
            type="button"
            className={cn(ROW, "truncate bg-foreground/10 px-1.5", bar !== shown && "opacity-60 hover:opacity-100")}
            onClick={() => setAsked(bar.block)}
            {...pointing(bar.block)}
          >
            {nameOf(bar, names)}
          </button>
        ))}
        {rows.slice(0, MOST_ROWS).map((row, depth) => (
          <div key={depth} className="relative h-5">
            {row.map(({ bar, left, width }) => {
              const colour = barColour(bar);
              return (
                <button
                  key={bar.block}
                  type="button"
                  data-asked={bar.asked || undefined}
                  aria-label={detailOf(bar, flame, names)}
                  className={cn(
                    ROW,
                    "absolute top-0 min-w-0.5 overflow-hidden hover:brightness-125",
                    width > 1 && "border-r border-background",
                    bar.turn ? "bg-foreground/15" : "bg-foreground/25",
                    bar.asked && "shadow-[inset_0_-2px_0_0_var(--primary)]",
                  )}
                  style={{ left: `${left}%`, width: `${width}%`, ...(bar.reads && { background: HATCHED }), ...colour }}
                  onClick={() => setAsked(bar.block)}
                  {...pointing(bar.block)}
                >
                  {width > 6 && (
                    <span
                      className={cn(
                        "mx-1 inline-block max-w-[calc(100%-0.5rem)] truncate rounded-sm px-1 align-top leading-4",
                        (bar.reads || colour) && "mt-0.5 bg-background/85",
                      )}
                    >
                      {nameOf(bar, names)}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </div>
      <p className="min-h-8 text-[10px] text-muted-foreground">
        {about
          ? detailOf(about, flame, names)
          : "Wider took longer. All turns of a loop are one bar. Click a bar to look into it. Empty: not in the file."}
        {!about && flame.bars.some(({ asked: here }) => here) && " Underlined: what made the pixel you look at."}
        {hidden && " There is more further in."}
      </p>
    </div>
  );
};

/** Opens it, where the file says enough of the times. */
export const FlameButton = ({ timing, names }: { timing: Timing; names: Names }) => {
  const flame = useMemo(() => timing.flame(), [timing]);
  if (!flame) return null;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          title="Show where the time went"
          aria-label="Show where the time went"
          className="shrink-0 rounded p-0.5 text-foreground opacity-50 transition-opacity hover:opacity-100 focus-visible:opacity-100 aria-expanded:opacity-100"
        >
          <FlameIcon className="size-3" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(40rem,calc(100vw-2rem))] p-0">
        <FlameGraph flame={flame} names={names} />
      </PopoverContent>
    </Popover>
  );
};
