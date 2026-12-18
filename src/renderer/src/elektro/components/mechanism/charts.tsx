/** Shared pieces of the mechanism panels: number formatting, line plots, legends, number fields. */
import { type ChartConfig, ChartContainer, ChartTooltip, ChartTooltipContent } from "@/core/ui/chart";
import { Input } from "@/core/ui/input";
import { cn } from "@/core/util/utils";
import { useState } from "react";
import { CartesianGrid, Line, LineChart, ReferenceLine, XAxis, YAxis } from "recharts";

export const fmt = (x: number) => (x === 0 ? "0" : Math.abs(x) >= 1e4 || Math.abs(x) < 1e-3 ? x.toExponential(3) : String(+x.toPrecision(4)));

export const finite = (x: number | null | undefined) => (x !== null && x !== undefined && Number.isFinite(x) ? x : null);

// ---------------------------------------------------------------- charts

const HUES = [250, 25, 145, 300, 75, 200, 350, 110];
export const categorical = (k: number) => `oklch(0.65 0.17 ${HUES[k % HUES.length]})`;
/** Dark to light along a family of clamp steps. */
export const sequential = (k: number, n: number) => `oklch(${0.35 + (0.5 * k) / Math.max(1, n - 1)} 0.15 250)`;

const configOf = (keys: { key: string; label: string; color: string }[]): ChartConfig =>
  Object.fromEntries(keys.map(({ key, label, color }) => [key, { label, color }]));

/** One line of a plot; `points` draws its values as dots without joining them. */
export type Series = { key: string; label: string; color: string; dashed?: boolean; points?: boolean };

export const Plot = ({
  data,
  x,
  series,
  xLabel,
  yLabel,
  logY = false,
  zeroLine = false,
  xMarks = [],
  className = "h-56",
  onPick,
}: {
  data: Record<string, number | null>[];
  x: string;
  series: Series[];
  xLabel: string;
  yLabel: string;
  logY?: boolean;
  zeroLine?: boolean;
  /** Vertical marks (a switch, a singularity), drawn dashed in their colour. */
  xMarks?: { x: number; color: string; label?: string }[];
  /** The plot's height. */
  className?: string;
  /** A click in the plot, with the x value it landed on. */
  onPick?: (x: number) => void;
}) => (
  <div className="flex min-w-0 flex-col gap-1">
    <span className="text-xs text-muted-foreground">{yLabel}</span>
    <ChartContainer config={configOf(series)} className={cn("aspect-auto w-full", className)}>
      <LineChart
        data={data}
        margin={{ left: 4, right: 12, top: 4, bottom: 16 }}
        className={onPick && "cursor-pointer"}
        onClick={
          onPick &&
          ((state) => {
            const x = Number(state?.activeLabel);
            if (state?.activeLabel !== undefined && Number.isFinite(x)) onPick(x);
          })
        }
      >
        <CartesianGrid vertical={false} />
        <XAxis
          dataKey={x}
          type="number"
          domain={["dataMin", "dataMax"]}
          tickCount={7}
          tickFormatter={(t: number) => fmt(t)}
          label={{ value: xLabel, position: "insideBottom", offset: -10, className: "fill-muted-foreground text-[10px]" }}
        />
        <YAxis
          width={56}
          scale={logY ? "log" : "auto"}
          domain={logY ? ["auto", "auto"] : undefined}
          allowDataOverflow={logY}
          tickFormatter={(t: number) => fmt(t)}
        />
        {zeroLine && <ReferenceLine y={0} strokeDasharray="3 3" />}
        {xMarks.map((mark, k) => (
          <ReferenceLine key={k} x={mark.x} stroke={mark.color} strokeDasharray="2 3" ifOverflow="hidden" />
        ))}
        <ChartTooltip
          content={<ChartTooltipContent labelFormatter={(_, p) => `${xLabel} ${fmt(Number(p?.[0]?.payload?.[x]))}`} />}
        />
        {series.map((s) => (
          <Line
            key={s.key}
            dataKey={s.key}
            stroke={`var(--color-${s.key})`}
            dot={s.points ? { r: 4, fill: `var(--color-${s.key})`, strokeWidth: 0 } : false}
            strokeWidth={s.points ? 0 : 1.5}
            strokeDasharray={s.dashed ? "5 3" : undefined}
            isAnimationActive={false}
            connectNulls={false}
          />
        ))}
      </LineChart>
    </ChartContainer>
  </div>
);

export const Legend = ({ series }: { series: Series[] }) => (
  <div className="flex flex-wrap gap-3">
    {series.map((s) => (
      <span key={s.key} className="flex items-center gap-1 font-mono text-xs">
        {s.points ? (
          <span className="size-2 rounded-full" style={{ backgroundColor: s.color }} />
        ) : (
          <span
            className="h-0 w-5 border-t-2"
            style={{ borderColor: s.color, borderStyle: s.dashed ? "dashed" : "solid" }}
          />
        )}
        {s.label}
      </span>
    ))}
  </div>
);

/** A number typed freely ("-", "1e") and committed on blur or Enter. */
export const NumberField = ({ label, value, onChange }: { label: string; value: number; onChange: (x: number) => void }) => {
  const [text, setText] = useState<string | null>(null);
  return (
    <label className="flex flex-col gap-0.5 text-[10px] text-muted-foreground">
      {label}
      <Input
        inputMode="decimal"
        className="h-7 w-20 px-1 font-mono text-xs tabular-nums"
        value={text ?? String(value)}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => {
          const x = Number(text);
          if (text !== null && text.trim() !== "" && Number.isFinite(x)) onChange(x);
          setText(null);
        }}
        onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
      />
    </label>
  );
};

