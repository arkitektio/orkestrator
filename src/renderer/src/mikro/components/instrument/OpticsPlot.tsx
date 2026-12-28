import { cn } from "@/core/util/utils";
import type { DetailPartFragment } from "@/mikro/api/graphql";
import { type CurveName, curveSpan, drawnCurves } from "./opticalCurves";

const WIDTH = 640;
const HEIGHT = 140;
const STEPS = [25, 50, 100, 200, 500];

const LOOK: Record<CurveName, { label: string; stroke: string; fill: string; dot: string; dash?: string }> = {
  transmission: { label: "Lets through", stroke: "stroke-primary", fill: "fill-primary/20", dot: "bg-primary" },
  reflection: { label: "Reflects", stroke: "stroke-foreground/50", fill: "fill-foreground/10", dot: "bg-foreground/50", dash: "4 3" },
  emission: { label: "Emits", stroke: "stroke-amber-500", fill: "fill-amber-500/20", dot: "bg-amber-500" },
  sensitivity: { label: "Sees", stroke: "stroke-emerald-500", fill: "fill-emerald-500/20", dot: "bg-emerald-500" },
};

/** What a part does to light of each wavelength. Renders nothing for one nobody described. */
export const OpticsPlot = ({ optics }: { optics: DetailPartFragment["optics"] }) => {
  const curves = drawnCurves(optics);
  if (curves.length === 0) return null;
  const { from, to } = curveSpan(curves);
  const x = (nm: number) => ((nm - from) / (to - from)) * WIDTH;
  // Percent as well as fractions are around: the highest is the top either way.
  const top = Math.max(1, ...curves.flatMap(({ points }) => points.map(([, value]) => value)));
  const y = (value: number) => HEIGHT - (Math.max(0, value) / top) * (HEIGHT - 6);
  const step = STEPS.find((one) => (to - from) / one <= 10) ?? 1000;
  const ticks: number[] = [];
  for (let nm = Math.ceil(from / step) * step; nm <= to; nm += step) ticks.push(nm);
  return (
    <div className="flex flex-col gap-2">
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT + 18}`} className="w-full overflow-visible" role="img" aria-label="Spectrum">
        {curves.map(({ name, points, windows }) => (
          <g key={name} data-curve={name}>
            {windows.map(({ min, max }) => (
              <rect
                key={`${min}-${max}`}
                x={x(min ?? from)}
                width={Math.max(1, x(max ?? to) - x(min ?? from))}
                y={6}
                height={HEIGHT - 6}
                strokeDasharray={LOOK[name].dash}
                className={cn(LOOK[name].fill, LOOK[name].stroke)}
              />
            ))}
            {points.length > 0 && (
              <path
                d={points.map(([nm, value], index) => `${index ? "L" : "M"}${x(nm).toFixed(1)} ${y(value).toFixed(1)}`).join("")}
                className={LOOK[name].stroke}
                fill="none"
                strokeWidth={1.75}
                strokeDasharray={LOOK[name].dash}
              />
            )}
          </g>
        ))}
        <line x1={0} x2={WIDTH} y1={HEIGHT} y2={HEIGHT} className="stroke-foreground/20" />
        {ticks.map((nm) => (
          <text key={nm} x={x(nm)} y={HEIGHT + 14} textAnchor="middle" className="fill-muted-foreground text-[10px] tabular-nums">
            {nm}
          </text>
        ))}
      </svg>
      <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
        {curves.map(({ name }) => (
          <span key={name} className="inline-flex items-center gap-1.5">
            <span className={cn("size-2 rounded-full", LOOK[name].dot)} />
            {LOOK[name].label}
          </span>
        ))}
        <span className="ml-auto">nm</span>
      </div>
    </div>
  );
};
