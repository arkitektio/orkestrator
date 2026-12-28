import type { ContrastLike } from "@/mikro/lib/contrast/contrastText";
import { contrastSettings } from "@/mikro/lib/contrast/contrastText";
import { HOUNSFIELD_MARKS } from "@/mikro/lib/contrast/hounsfield";
import { effectiveScalarTransfer, type TransferFn } from "../../platform/model/renderGraph";
import { transferColor } from "../../platform/layerui/transferColor";

const WIDTH = 280;
const HEIGHT = 56;

export type Counts = { bins: readonly number[]; histogram: readonly number[]; min?: number | null; max?: number | null };

/** The image's values on the Hounsfield scale, the window lit up, a tick where each tissue lies. */
const HounsfieldPlot = ({ counts, transfer }: { counts: Counts; transfer: TransferFn }) => {
  const { bins, histogram } = counts;
  // Edges are one more than the counts, centres as many.
  const middles = histogram.map((_, i) => (bins.length > histogram.length ? (bins[i]! + bins[i + 1]!) / 2 : bins[i]!));
  const from = Math.max(-1100, Math.min(-1000, middles[0] ?? -1000));
  const to = Math.min(2000, Math.max(1000, middles.at(-1) ?? 1000));
  const shown = middles.flatMap((at, i) => (at >= from && at <= to ? [{ at, count: histogram[i]! }] : []));
  const most = Math.max(...shown.map(({ count }) => count), 0);
  if (shown.length < 2 || most <= 0) return null;
  const x = (at: number) => ((Math.min(to, Math.max(from, at)) - from) / (to - from)) * WIDTH;
  // By the root: the air around a patient would flatten everything else.
  const y = (count: number) => HEIGHT - Math.sqrt(count / most) * (HEIGHT - 4);
  const { climMin, climMax } = effectiveScalarTransfer(transfer);
  const line = shown.map(({ at, count }) => `L${x(at).toFixed(1)} ${y(count).toFixed(1)}`).join("");
  return (
    <svg viewBox={`0 0 ${WIDTH} ${HEIGHT + 14}`} className="w-full overflow-visible" role="img" aria-label="The image's values in Hounsfield units, and the window drawn">
      <rect data-part="window" x={x(climMin ?? from)} width={Math.max(0, x(climMax ?? to) - x(climMin ?? from))} y={0} height={HEIGHT} className="fill-foreground/10" />
      <path d={`M${x(shown[0]!.at).toFixed(1)} ${HEIGHT}${line}L${x(shown.at(-1)!.at).toFixed(1)} ${HEIGHT}Z`} className="fill-foreground/40" />
      <line x1={0} x2={WIDTH} y1={HEIGHT} y2={HEIGHT} className="stroke-foreground/20" />
      {[-1000, 0, 1000, 2000].filter((at) => at >= from && at <= to).map((at) => (
        <text key={at} x={x(at)} y={HEIGHT + 11} textAnchor={at === to ? "end" : at - from < 150 ? "start" : "middle"} className="fill-muted-foreground text-[9px] tabular-nums">
          {String(at).replace("-", "−")}
        </text>
      ))}
    </svg>
  );
};

/** Which grey stands for which tissue, in the window as it is now. */
const Tissues = ({ transfer, range }: { transfer: TransferFn; range: readonly [number, number] | null }) => (
  <ul className="grid gap-0.5">
    {HOUNSFIELD_MARKS.map(({ label, at, says }) => (
      <li key={label} className="flex items-center gap-2">
        {range && <span data-part="swatch" className="size-3 shrink-0 rounded-sm ring-1 ring-foreground/20" style={{ background: transferColor(transfer, at, range) }} />}
        <span className="flex-1">{label}</span>
        <span className="tabular-nums text-muted-foreground">{says}</span>
      </li>
    ))}
  </ul>
);

/**
 * A CT or MR layer's line unfolded: what makes one tissue brighter than another
 * and by which settings, or why that is not clear. Where the values are
 * Hounsfield units, the colour each tissue is drawn in and the image's values.
 */
export const ContrastCard = ({ title, contrast, hounsfield }: {
  title: string;
  contrast: ContrastLike | null;
  /** Null: the values are not Hounsfield units. */
  hounsfield: { transfer: TransferFn; counts: Counts | null } | null;
}) => {
  const settings = contrast ? contrastSettings(contrast) : [];
  const { climMin, climMax } = hounsfield ? effectiveScalarTransfer(hounsfield.transfer) : { climMin: null, climMax: null };
  const min = climMin ?? hounsfield?.counts?.min;
  const max = climMax ?? hounsfield?.counts?.max;
  return (
    <div className="grid gap-3 text-xs">
      <div>
        <p className="text-sm font-medium">{title}</p>
        {contrast?.undecided && <p className="text-muted-foreground">{contrast.undecided}</p>}
      </div>
      {hounsfield && <Tissues transfer={hounsfield.transfer} range={min != null && max != null ? [min, max] : null} />}
      {hounsfield?.counts && <HounsfieldPlot counts={hounsfield.counts} transfer={hounsfield.transfer} />}
      {settings.length > 0 && (
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
          {settings.map(([name, value]) => (
            <div key={name} className="contents">
              <dt className="text-muted-foreground">{name}</dt>
              <dd className="tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
};
