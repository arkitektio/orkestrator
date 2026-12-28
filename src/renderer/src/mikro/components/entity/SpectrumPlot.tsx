import type { ChannelLight } from "../../lib/fluorophores/channelLight";
import { type DyeSpectrum, excitesAt, type Point, spanOf } from "../../lib/fluorophores/spectrum";
import { wavelengthToColor } from "../lightpath/lightPathModel";

const WIDTH = 280;
const HEIGHT = 84;
const STEPS = [25, 50, 100, 200];

/**
 * A channel's dyes against its light: how well each wavelength excites them
 * (line), what they give off (filled), what lit them (the upright line) and
 * what of their light was let through (the lit-up window).
 */
export const SpectrumPlot = ({ dyes, light }: { dyes: readonly DyeSpectrum[]; light: ChannelLight | null }) => {
  const span = spanOf(dyes, light);
  if (!span) return null;
  const x = (nm: number) => ((Math.min(span.to, Math.max(span.from, nm)) - span.from) / (span.to - span.from)) * WIDTH;
  const y = (value: number) => HEIGHT - Math.min(1, Math.max(0, value)) * (HEIGHT - 6);
  const inside = (curve: readonly Point[]) => curve.filter(([nm]) => nm >= span.from && nm <= span.to);
  const line = (curve: readonly Point[]) => inside(curve).map(([nm, value], index) => `${index ? "L" : "M"}${x(nm).toFixed(1)} ${y(value).toFixed(1)}`).join("");
  const area = (curve: readonly Point[]) => {
    const shown = inside(curve);
    return shown.length > 1 ? `${line(shown)}L${x(shown[shown.length - 1]![0]).toFixed(1)} ${HEIGHT}L${x(shown[0]![0]).toFixed(1)} ${HEIGHT}Z` : "";
  };
  const step = STEPS.find((one) => (span.to - span.from) / one <= 6) ?? 200;
  const ticks = Array.from({ length: Math.floor(span.to / step) - Math.ceil(span.from / step) + 1 }, (_, index) => (Math.ceil(span.from / step) + index) * step);
  const windowOf = (min: number | null, max: number | null) => ({ x: x(min ?? span.from), width: x(max ?? span.to) - x(min ?? span.from) });
  return (
    <svg viewBox={`0 0 ${WIDTH} ${HEIGHT + 14}`} className="w-full overflow-visible" role="img" aria-label="Excitation and emission against the channel's light">
      {light?.seen?.map(({ min, max }) => (
        <rect key={`${min}-${max}`} data-part="window" {...windowOf(min, max)} y={0} height={HEIGHT} className="fill-foreground/10" />
      ))}
      {dyes.map(({ id, excitation, emission, peaks }) => (
        <g key={id}>
          {emission.length > 1
            ? <path data-part="emission" d={area(emission)} fill={wavelengthToColor(peaks.emission ?? topOf(emission))} fillOpacity={0.45} />
            : peaks.emission !== null && <Peak at={x(peaks.emission)} nm={peaks.emission} />}
          {excitation.length > 1
            ? <path data-part="excitation" d={line(excitation)} fill="none" strokeWidth={1.5} stroke={wavelengthToColor(peaks.excitation ?? topOf(excitation))} />
            : peaks.excitation !== null && <Peak at={x(peaks.excitation)} nm={peaks.excitation} />}
        </g>
      ))}
      {light?.lit?.map(({ name, nm, bands, photons }) =>
        nm !== null ? (
          <line key={name} data-part="lit" x1={x(excitesAt({ nm, photons }))} x2={x(excitesAt({ nm, photons }))} y1={0} y2={HEIGHT} strokeWidth={2} stroke={wavelengthToColor(excitesAt({ nm, photons }))} />
        ) : (
          bands.map(({ min, max }) => (
            <rect key={`${name}-${min}-${max}`} data-part="lit" {...windowOf(min, max)} y={0} height={3} fill={wavelengthToColor(((min ?? max)! + (max ?? min)!) / 2)} />
          ))
        ),
      )}
      <line x1={0} x2={WIDTH} y1={HEIGHT} y2={HEIGHT} className="stroke-foreground/20" />
      {ticks.map((nm) => (
        <text key={nm} x={x(nm)} y={HEIGHT + 11} textAnchor="middle" className="fill-muted-foreground text-[9px] tabular-nums">
          {nm}
        </text>
      ))}
    </svg>
  );
};

const topOf = (curve: readonly Point[]) => curve.reduce((top, one) => (one[1] > top[1] ? one : top))[0];

/** Only its top is on record: where it is, and no shape made up around it. */
const Peak = ({ at, nm }: { at: number; nm: number }) => (
  <line data-part="peak" x1={at} x2={at} y1={HEIGHT * 0.3} y2={HEIGHT} strokeWidth={1.5} strokeDasharray="2 3" stroke={wavelengthToColor(nm)} />
);
