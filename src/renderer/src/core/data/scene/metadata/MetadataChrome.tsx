import { formatDisplay } from "@/core/util/quantities";
import { cn } from "@/core/util/utils";
import { ChevronDown, ChevronRight } from "lucide-react";
import { memo, useState } from "react";

/**
 * The chrome metadata is drawn with next to a picture: mikro's recordings
 * (`RecordedBoxes`) and elektro's unfolding channel tags (`ChannelMetadata`).
 * Only the presentation; what is in view, and what there is to say, is each
 * viewer's own question.
 */

export const MetadataHeader = ({ children }: { children: React.ReactNode }) => (
  <div className="text-[9px] uppercase tracking-widest text-foreground/40">{children}</div>
);

export const MetadataRow = ({ label, value }: { label: string; value: React.ReactNode }) => (
  <div className="flex items-baseline gap-1.5">
    <span className="shrink-0 text-foreground/40">{label}</span>
    <span className="min-w-0 truncate font-mono text-foreground/85">{value}</span>
  </div>
);

/**
 * Something few people look for, one click away. Its host may hold whether it
 * is open, to keep several alike.
 */
export const MetadataFold = ({
  title,
  open,
  onOpenChange,
  children,
}: {
  title: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  children: React.ReactNode;
}) => {
  const [own, setOwn] = useState(false);
  const isOpen = open ?? own;
  const Chevron = isOpen ? ChevronDown : ChevronRight;
  return (
    <div className="flex w-full flex-col gap-1.5">
      <button
        type="button"
        aria-expanded={isOpen}
        className="flex items-center gap-0.5 self-start text-[10px] text-foreground/50 transition-colors hover:text-foreground"
        onClick={() => (onOpenChange ?? setOwn)(!isOpen)}
      >
        <Chevron className="size-3 shrink-0" />
        {title}
      </button>
      {isOpen && children}
    </div>
  );
};

/** A channel's name, as a small chip. */
export const MetadataChip = ({ children }: { children: React.ReactNode }) => (
  <span className="shrink-0 rounded border border-foreground/15 bg-foreground/5 px-1 py-px text-[9px] text-foreground/85">
    {children}
  </span>
);

/**
 * One in-view anchor; its spokes stack inside. No frame of its own: it takes
 * the full width of whatever hosts it, and a hairline parts it from the
 * anchor before. Right-aligned by default (the scene docks its overlay on the
 * right edge); a panel hanging off a left-hand label passes `align="start"`.
 */
export const MetadataAnchorBox = ({
  children,
  align = "end",
}: {
  children: React.ReactNode;
  align?: "start" | "end";
}) => (
  <div
    className={cn(
      "flex w-full min-w-0 flex-col gap-1.5 [&+&]:border-t [&+&]:border-foreground/10 [&+&]:pt-2",
      // Never wider than the host: one long unbreakable value (a device
      // label, a file name) would otherwise push every spoke out of the
      // side. Capped, the rows truncate.
      "[&>*]:min-w-0 [&>*]:max-w-full",
      align === "end" ? "items-end text-right" : "items-start text-left",
    )}
  >
    {children}
  </div>
);

/** Read-only shape of a value distribution — reference, not a levels editor.
 * Memoized on the histogram's identity (Apollo-cached, stable): the metadata
 * pane re-partitions on every layer edit (a clim drag ticks per frame), and
 * without the memo every tick rebuilt one `<rect>` per bin per anchor. */
export const HistogramSparkline = memo(function HistogramSparkline({
  histogram,
}: {
  histogram: readonly number[];
}) {
  // reduce, not Math.max(...bins): a fine-grained histogram would blow the
  // argument limit.
  const peak = histogram.reduce((best, count) => Math.max(best, count), 1);
  const step = 100 / Math.max(1, histogram.length);
  return (
    <svg
      viewBox="0 0 100 24"
      preserveAspectRatio="none"
      className="h-6 w-full rounded-sm bg-muted"
      aria-hidden
    >
      {histogram.map((count, index) => {
        const height = (count / peak) * 24;
        return (
          <rect
            key={index}
            x={index * step}
            y={24 - height}
            width={step}
            height={height}
            className="fill-foreground/50"
          />
        );
      })}
    </svg>
  );
});

export type ValueHistogramLike = {
  histogram?: readonly number[] | null;
  min?: number | null;
  max?: number | null;
  p1?: number | null;
  p99?: number | null;
};

export type SettingLike = {
  name: string;
  quantity?: string | number | null;
  text?: string | null;
  number?: number | null;
  flag?: boolean | null;
};

/**
 * A `Setting` is a tagged union by which field is non-null — render whichever
 * one the server filled, and say nothing rather than "null" when none is.
 */
export const settingValue = (setting: SettingLike): string | null => {
  if (setting.quantity != null) return formatDisplay(setting.quantity);
  if (setting.text != null && setting.text !== "") return setting.text;
  if (setting.number != null) return String(setting.number);
  if (setting.flag != null) return setting.flag ? "on" : "off";
  return null;
};

export type DeviceLike = {
  kind?: string | null;
  label: string;
  settings: readonly SettingLike[];
};
