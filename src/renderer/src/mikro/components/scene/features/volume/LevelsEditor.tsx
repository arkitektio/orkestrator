import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/core/ui/dropdown-menu";
import { ColorMap } from "@/mikro/api/graphql";
import { useId, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode } from "react";
import { MoreHorizontal } from "lucide-react";
import type { WindowPreset } from "@/mikro/lib/contrast/windows";
import type { TransferCurveStop, TransferStop } from "../../platform/model/renderGraph";
import { sampleStopsRgb } from "../../platform/gpu/colormaps";
import { sampleColormapCSS } from "../../platform/layerui/colormap-utils";
import { formatContrastValue } from "../../platform/layerui/contrast-utils";
import { areaPath, clamp, curveAtRaw, focusRange, GAMMA_MAX, GAMMA_MIN, gammaAt, midFraction, PLOT_HEIGHT, type Range } from "./levelsPlot";

/**
 * The transfer editor: the values' distribution, lit where the window lies,
 * with the transfer curve over it and, beneath, the colour each value becomes.
 *
 * The window's two edges are dragged, or the window as a whole by its inside
 * (a CT's "level"); the dot on the curve is the midtone, and dragging it solves
 * the gamma that puts 0.5 there, exactly the shader's
 * `pow((v - climMin)/(climMax - climMin), gamma)`. Pressing outside the window
 * brings the nearer edge there.
 *
 * What is shown follows from the values and the window (`focusRange`): no
 * zoom to get lost in. It holds still during a drag, which may run past the
 * plot's side, up to the end of the data.
 *
 * Two opt-in shapes for callers whose layer is not one scalar channel:
 *  - `traces` draws SEVERAL distributions over the one value axis instead of
 *    the single one (the RGB card's three planes).
 *  - `showGamma={false}` drops the midtone entirely. For a layer whose
 *    transfer has no gamma to give — an RGB layer's shader arm compiles the
 *    `pow` out and its update mutation has no column for it — a midtone the
 *    user can drag is a control that silently does nothing.
 */

const STRIP_HEIGHT = 8;
const CURVE_SAMPLES = 96;
const RAMP_SAMPLES = 24;
/** How near a press takes hold of a handle, in px. */
const GRAB = 8;

export type LevelsValue = { min: number; max: number; gamma: number };

type DragTarget = "black" | "mid" | "white" | "window" | { stop: number; lockValue: boolean };

export type LevelsTrace = {
  bins: number[];
  histogram: number[];
  /** CSS colour for this distribution. */
  color: string;
};

const Chip = ({ active, title, onClick, children }: { active?: boolean; title?: string; onClick: () => void; children: ReactNode }) => (
  <button
    type="button"
    title={title}
    aria-pressed={active}
    onClick={onClick}
    className={`rounded-full px-2 py-1 text-[10px] leading-none transition-colors ${
      active ? "bg-brand/25 font-medium text-brand-soft" : "bg-foreground/5 text-foreground/70 hover:bg-foreground/10 hover:text-foreground"
    }`}
  >
    {children}
  </button>
);

export const LevelsEditor = ({
  bins,
  histogram,
  traces,
  value,
  colormap,
  baseColor,
  colorStops,
  invert,
  p1,
  p99,
  histMin,
  histMax,
  dtypeMin,
  dtypeMax,
  showGamma = true,
  onChange,
  stops,
  onStopsChange,
  label,
  unit,
  presets = [],
}: {
  bins: number[];
  histogram: number[];
  /** Several distributions over the one value axis, drawn with `screen`
   * blending, INSTEAD of the `bins`/`histogram` series. Empty or absent keeps
   * the single-series behaviour. */
  traces?: readonly LevelsTrace[];
  value: LevelsValue;
  colormap: ColorMap | null | undefined;
  baseColor?: number[] | null;
  /** A gradient of the user's own, which then stands for the colormap. */
  colorStops?: readonly TransferStop[] | null;
  invert?: boolean | null;
  p1: number | null | undefined;
  p99: number | null | undefined;
  histMin: number | null | undefined;
  histMax: number | null | undefined;
  dtypeMin: number;
  dtypeMax: number;
  /** False hides the midtone and the γ field. Gamma then rides through every
   * `onChange` unchanged (1 for a layer that has none). */
  showGamma?: boolean;
  onChange: (next: LevelsValue) => void;
  /** The intensity transfer CURVE (server LookupStops). ≥2 stops = curve mode:
   * the window's handles yield to draggable curve points and gamma is
   * bypassed ("gamma is the fallback"). Editing needs `onStopsChange`. */
  stops?: TransferCurveStop[] | null;
  onStopsChange?: (stops: TransferCurveStop[] | null) => void;
  /** What the values are of ("Attenuation"), and their unit, where that is known. */
  label?: string | null;
  unit?: string | null;
  /** The windows usual for these values, one press each. */
  presets?: readonly WindowPreset[];
}) => {
  const clipId = useId();
  const curve = stops && stops.length >= 2 && onStopsChange ? stops : null;
  const dataMin = histMin ?? dtypeMin;
  const dataMax = histMax ?? dtypeMax;
  const windowMin = curve ? curve[0].position : value.min;
  const windowMax = curve ? curve[curve.length - 1].position : Math.max(value.max, value.min);

  // Held still while dragging: an axis that followed the window would run away under the pointer.
  const [held, setHeld] = useState<Range | null>(null);
  const shown = held ?? focusRange({ min: dataMin, max: dataMax }, p1, p99, { min: windowMin, max: windowMax });
  const shownMin = shown.min;
  const shownMax = shown.max;
  const span = Math.max(shownMax - shownMin, Number.EPSILON);
  const minSpan = span / 500;
  // As far as a drag may take the window.
  const reachMin = Math.min(dataMin, shownMin);
  const reachMax = Math.max(dataMax, shownMax);

  const gamma = clamp(value.gamma || 1, GAMMA_MIN, GAMMA_MAX);
  const mid = windowMin + (windowMax - windowMin) * midFraction(gamma);
  const xOf = (v: number) => clamp(((v - shownMin) / span) * 100, 0, 100);

  // The heaviest part, one point per bin: it must not depend on the window, or
  // every drag tick would rebuild it. The window is a clip over it instead.
  const areas = useMemo(() => {
    const data = { min: dataMin, max: dataMax };
    const range = { min: shownMin, max: shownMax };
    const series = traces && traces.length > 0 ? traces : [{ bins, histogram, color: null }];
    return series.map((one) => ({ color: one.color, path: areaPath(one.bins, one.histogram, data, range) }));
  }, [traces, bins, histogram, dataMin, dataMax, shownMin, shownMax]);

  const tinted = !traces || traces.length === 0;
  /** The colour of each value across the window, as evenly spaced samples. */
  const ramp = useMemo(
    () =>
      Array.from({ length: RAMP_SAMPLES + 1 }, (_, i) => {
        const at = i / RAMP_SAMPLES;
        const drawn = curve
          ? curveAtRaw(curve, curve[0].position + (curve[curve.length - 1].position - curve[0].position) * at)
          : Math.pow(at, gamma);
        const t = invert ? 1 - drawn : drawn;
        if (colorStops && colorStops.length >= 2) return `rgb(${sampleStopsRgb(colorStops, t).map((one) => Math.round(one * 255)).join(",")})`;
        // Several distributions have no colormap in common: plain light.
        return tinted ? sampleColormapCSS(colormap, t, baseColor) : `rgb(${Array(3).fill(Math.round(t * 255)).join(",")})`;
      }),
    [curve, gamma, invert, colorStops, colormap, baseColor, tinted],
  );
  const strip = `linear-gradient(to right, ${ramp
    .map((color, i) => `${color} ${(((windowMin + ((windowMax - windowMin) * i) / RAMP_SAMPLES - shownMin) / span) * 100).toFixed(2)}%`)
    .join(", ")})`;

  const curvePoints = useMemo(() => {
    const windowSpan = Math.max(windowMax - windowMin, Number.EPSILON);
    return Array.from({ length: CURVE_SAMPLES + 1 }, (_, i) => {
      const v = shownMin + (span * i) / CURVE_SAMPLES;
      const norm = curve ? curveAtRaw(curve, v) : Math.pow(clamp((v - windowMin) / windowSpan, 0, 1), gamma);
      return `${((i / CURVE_SAMPLES) * 100).toFixed(2)},${(PLOT_HEIGHT - norm * PLOT_HEIGHT).toFixed(1)}`;
    }).join(" ");
  }, [shownMin, span, windowMin, windowMax, gamma, curve]);

  // --- Dragging ---------------------------------------------------------------
  const surfaceRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{ target: DragTarget; from: number; black: number; white: number; stops: TransferCurveStop[] } | null>(null);

  /** The value under a pointer; past the plot's side it runs on at the same scale. */
  const valueAt = (clientX: number) => {
    const rect = surfaceRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return shownMin;
    return clamp(shownMin + ((clientX - rect.left) / rect.width) * span, reachMin, reachMax);
  };
  /** Normalized curve VALUE (1 at the plot's top) from a pointer y. */
  const outputAt = (clientY: number) => {
    const rect = surfaceRef.current?.getBoundingClientRect();
    return rect ? clamp(1 - (clientY - rect.top) / PLOT_HEIGHT, 0, 1) : 0;
  };
  const inPlot = (clientY: number) => {
    const rect = surfaceRef.current?.getBoundingClientRect();
    return !!rect && clientY - rect.top <= PLOT_HEIGHT;
  };
  /** How far, in px, a value lies from the pointer. */
  const distanceTo = (v: number, clientX: number) => {
    const rect = surfaceRef.current?.getBoundingClientRect();
    return rect && rect.width > 0 ? Math.abs(clientX - rect.left - (xOf(v) / 100) * rect.width) : Infinity;
  };
  const nearestStop = (clientX: number) =>
    (curve ?? [])
      .map((stop, index) => ({ index, px: distanceTo(stop.position, clientX) }))
      .sort((a, b) => a.px - b.px)
      .at(0);

  /** What a press takes hold of. The ADD path publishes the new stop at once
   * and returns the POST-add array — the prop hasn't re-rendered yet, and the
   * drag's neighbor clamps must index the array the drag operates on. */
  const resolveDragStart = (clientX: number, clientY: number): { target: DragTarget; stops: TransferCurveStop[] } => {
    if (curve) {
      const near = nearestStop(clientX);
      // Near a stop drags it; further away, a press in the PLOT adds one
      // there. Presses on the strip always take the nearest.
      if (near && (near.px <= 10 || !inPlot(clientY))) {
        return { target: { stop: near.index, lockValue: !inPlot(clientY) }, stops: [...curve] };
      }
      const position = valueAt(clientX);
      const added = [...curve, { position, value: outputAt(clientY) }].sort((a, b) => a.position - b.position);
      onStopsChange?.(added);
      return { target: { stop: added.findIndex((stop) => stop.position === position), lockValue: false }, stops: added };
    }
    const onDot = distanceTo(mid, clientX) <= GRAB && Math.abs(outputAt(clientY) - 0.5) * PLOT_HEIGHT <= GRAB + 4;
    if (showGamma && onDot) return { target: "mid", stops: [] };
    const toBlack = distanceTo(windowMin, clientX);
    const toWhite = distanceTo(windowMax, clientX);
    const at = valueAt(clientX);
    // A narrow window keeps an inside to take hold of.
    const edge = Math.min(GRAB, (toBlack + toWhite) / 4);
    const movable = windowMin > reachMin || windowMax < reachMax;
    if (movable && at > windowMin && at < windowMax && toBlack > edge && toWhite > edge) return { target: "window", stops: [] };
    return { target: toBlack <= toWhite ? "black" : "white", stops: [] };
  };

  const applyDrag = (clientX: number, clientY: number) => {
    const drag = dragRef.current;
    if (!drag) return;
    const v = valueAt(clientX);
    if (typeof drag.target === "object") {
      const { stop, lockValue } = drag.target;
      const reference = drag.stops;
      if (!onStopsChange || stop < 0 || stop >= reference.length) return;
      // Keep the stop between its (drag-start) neighbors so order never flips.
      const lo = stop > 0 ? reference[stop - 1].position + minSpan : reachMin;
      const hi = stop < reference.length - 1 ? reference[stop + 1].position - minSpan : reachMax;
      onStopsChange(
        reference.map((entry, index) =>
          index === stop
            ? { position: clamp(v, Math.min(lo, hi), Math.max(lo, hi)), value: lockValue ? entry.value : outputAt(clientY) }
            : entry,
        ),
      );
    } else if (drag.target === "black") {
      onChange({ min: Math.min(v, drag.white - minSpan), max: drag.white, gamma });
    } else if (drag.target === "white") {
      onChange({ min: drag.black, max: Math.max(v, drag.black + minSpan), gamma });
    } else if (drag.target === "window") {
      const by = clamp(v - drag.from, Math.min(0, reachMin - drag.black), Math.max(0, reachMax - drag.white));
      onChange({ min: drag.black + by, max: drag.white + by, gamma });
    } else {
      onChange({ min: drag.black, max: drag.white, gamma: gammaAt((v - drag.black) / Math.max(drag.white - drag.black, Number.EPSILON)) });
    }
  };

  // rAF-coalesced drag: pointermove fires 60–120×/s and every `onChange` used
  // to commit the whole chain synchronously — layer store write → full card
  // editor re-render → GPU uniform rebuild — PER EVENT. One rAF slot holds
  // the latest pointer and applies it once per frame; pointerup flushes.
  const dragRafRef = useRef<number | null>(null);
  const pendingClientRef = useRef({ x: 0, y: 0 });

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    const start = resolveDragStart(event.clientX, event.clientY);
    dragRef.current = { target: start.target, from: valueAt(event.clientX), black: windowMin, white: windowMax, stops: start.stops };
    pendingClientRef.current = { x: event.clientX, y: event.clientY };
    setHeld({ min: shownMin, max: shownMax });
    event.currentTarget.setPointerCapture(event.pointerId);
    event.preventDefault();
    // Taking hold of the window or the dot changes nothing yet; an edge or a point comes to the pointer.
    if (start.target !== "window" && start.target !== "mid") applyDrag(event.clientX, event.clientY);
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    pendingClientRef.current = { x: event.clientX, y: event.clientY };
    if (dragRafRef.current !== null) return;
    dragRafRef.current = requestAnimationFrame(() => {
      dragRafRef.current = null;
      if (dragRef.current) applyDrag(pendingClientRef.current.x, pendingClientRef.current.y);
    });
  };

  const handlePointerUp = (event: PointerEvent<HTMLDivElement>) => {
    // The release position must land even mid-frame.
    if (dragRafRef.current !== null) {
      cancelAnimationFrame(dragRafRef.current);
      dragRafRef.current = null;
      applyDrag(pendingClientRef.current.x, pendingClientRef.current.y);
    }
    dragRef.current = null;
    setHeld(null);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  };

  /** Double-click a curve stop removes it (a curve keeps at least two). */
  const handleDoubleClick = (event: MouseEvent<HTMLDivElement>) => {
    if (!curve || !onStopsChange || curve.length <= 2) return;
    const near = nearestStop(event.clientX);
    if (near && near.px <= 10) onStopsChange(curve.filter((_, index) => index !== near.index));
  };

  // --- Numbers ----------------------------------------------------------------
  const [draft, setDraft] = useState<{ min?: string; gamma?: string; max?: string }>({});
  const commitDraft = () => {
    if (Object.keys(draft).length === 0) return;
    const min = draft.min !== undefined ? Number.parseFloat(draft.min) : value.min;
    const max = draft.max !== undefined ? Number.parseFloat(draft.max) : value.max;
    const typedGamma = draft.gamma !== undefined ? Number.parseFloat(draft.gamma) : gamma;
    setDraft({});
    if (!Number.isFinite(min) || !Number.isFinite(max) || !Number.isFinite(typedGamma)) return;
    onChange({ min, max: Math.max(max, min + minSpan), gamma: clamp(typedGamma, GAMMA_MIN, GAMMA_MAX) });
  };
  const field = (key: "min" | "gamma" | "max", current: string, name: string, align: string) => (
    <input
      aria-label={name}
      title={name}
      value={draft[key] ?? current}
      onChange={(event) => setDraft((typed) => ({ ...typed, [key]: event.target.value }))}
      onBlur={commitDraft}
      onKeyDown={(event: KeyboardEvent) => {
        if (event.key !== "Enter") return;
        event.preventDefault();
        commitDraft();
      }}
      className={`h-5 min-w-0 rounded bg-transparent px-1 text-[11px] tabular-nums text-foreground outline-none transition-colors hover:bg-foreground/5 focus:bg-foreground/10 ${align}`}
    />
  );
  const isWindow = (range: Range) => value.min === range.min && value.max === range.max;

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center gap-1 text-[11px]">
        <span className="min-w-0 truncate font-medium text-foreground/80" title={label ?? undefined}>{label ?? "Levels"}</span>
        {unit && <span className="shrink-0 text-muted-foreground">{unit}</span>}
        {/* How a CT's window is spoken of. */}
        {!curve && presets.length > 0 && (
          <span className="ml-auto shrink-0 tabular-nums text-[10px] text-muted-foreground" title="Level (the window's middle) and width">
            L {formatContrastValue((value.min + value.max) / 2)} · W {formatContrastValue(value.max - value.min)}
          </span>
        )}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label="More"
              className={`shrink-0 rounded p-0.5 text-muted-foreground transition-colors hover:bg-foreground/10 hover:text-foreground ${curve || presets.length === 0 ? "ml-auto" : ""}`}
            >
              <MoreHorizontal className="size-3.5" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {!curve && (
              <DropdownMenuItem onSelect={() => onChange({ min: dtypeMin, max: dtypeMax, gamma })}>Everything the data type can hold</DropdownMenuItem>
            )}
            {!curve && onStopsChange && (
              <DropdownMenuItem
                onSelect={() =>
                  onStopsChange([
                    { position: windowMin, value: 0 },
                    { position: mid, value: 0.5 },
                    { position: Math.max(windowMax, windowMin + minSpan), value: 1 },
                  ])
                }
              >
                Draw a curve
              </DropdownMenuItem>
            )}
            {curve && <DropdownMenuItem onSelect={() => onStopsChange?.(null)}>Back to a window (drops the curve)</DropdownMenuItem>}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <div
        ref={surfaceRef}
        data-part="surface"
        className={`dark relative touch-none select-none overflow-hidden rounded-md bg-background/85 ring-1 ring-foreground/10 ${curve ? "cursor-crosshair" : "cursor-ew-resize"}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onDoubleClick={handleDoubleClick}
      >
        <svg className="block w-full" viewBox={`0 0 100 ${PLOT_HEIGHT}`} preserveAspectRatio="none" style={{ height: PLOT_HEIGHT }}>
          <defs>
            <clipPath id={`${clipId}-window`}>
              <rect x={xOf(windowMin)} y={0} width={Math.max(0, xOf(windowMax) - xOf(windowMin))} height={PLOT_HEIGHT} />
            </clipPath>
          </defs>
          {/* All of it dim, and again lit inside the window. */}
          {[false, true].map((lit) => (
            <g key={String(lit)} clipPath={lit ? `url(#${clipId}-window)` : undefined} fillOpacity={lit ? 0.75 : 0.18}>
              {areas.map(({ path, color }, i) => (
                <path key={i} d={path} fill={color ?? "white"} style={color ? { mixBlendMode: "screen" } : undefined} />
              ))}
            </g>
          ))}
          <polyline points={curvePoints} fill="none" stroke="white" strokeOpacity={0.9} strokeWidth={1.5} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        </svg>

        <div data-part="strip" style={{ height: STRIP_HEIGHT, background: strip }} />

        {/* The handles are HTML: the plot is stretched to its width, and they would be with it. */}
        {curve ? (
          curve.map((stop, index) => (
            <span
              key={index}
              className="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 cursor-grab rounded-full bg-brand ring-2 ring-white"
              style={{ left: `${xOf(stop.position)}%`, top: PLOT_HEIGHT - stop.value * PLOT_HEIGHT }}
            />
          ))
        ) : (
          <>
            <span
              className="absolute inset-y-0 cursor-grab bg-white/5 active:cursor-grabbing"
              style={{ left: `${xOf(windowMin)}%`, right: `${100 - xOf(windowMax)}%` }}
            />
            {[windowMin, windowMax].map((edge, index) => (
              <span
                key={index}
                className="absolute inset-y-0 flex w-3 -translate-x-1/2 cursor-ew-resize items-center justify-center"
                style={{ left: `${xOf(edge)}%` }}
              >
                <span className="absolute inset-y-0 w-px bg-white/60" />
                <span className="relative h-5 w-1.5 rounded-full bg-white shadow" />
              </span>
            ))}
            {showGamma && (
              <span
                className="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 cursor-ew-resize rounded-full bg-background ring-2 ring-white"
                style={{ left: `${xOf(mid)}%`, top: PLOT_HEIGHT / 2 }}
                title="Midtone: drag to brighten or darken the middle"
              />
            )}
          </>
        )}
      </div>

      {curve ? (
        <p className="text-[10px] text-muted-foreground">Drag a point, press to add one, double-click to remove it.</p>
      ) : (
        <>
          <div className="flex items-center justify-between gap-1">
            {field("min", String(+value.min.toPrecision(6)), "Darkest value", "w-20 text-left")}
            {showGamma && (
              <label className="flex items-center text-[11px] text-muted-foreground">
                γ {field("gamma", gamma.toFixed(2), "Gamma", "w-10 text-left")}
              </label>
            )}
            {field("max", String(+value.max.toPrecision(6)), "Brightest value", "w-20 text-right")}
          </div>
          <div className="flex flex-wrap gap-1">
            {presets.map((preset) => (
              <Chip
                key={preset.label}
                active={isWindow(preset)}
                title={`${preset.min} to ${preset.max}${unit ? ` ${unit}` : ""}`}
                onClick={() => onChange({ min: preset.min, max: preset.max, gamma: 1 })}
              >
                {preset.label}
              </Chip>
            ))}
            {p1 != null && p99 != null && p99 > p1 && (
              <Chip active={isWindow({ min: p1, max: p99 })} title="From the 1st to the 99th percentile" onClick={() => onChange({ min: p1, max: p99, gamma })}>
                Auto
              </Chip>
            )}
            <Chip
              active={isWindow({ min: dataMin, max: dataMax })}
              title="From the lowest to the highest value"
              onClick={() => onChange({ min: dataMin, max: dataMax, gamma: 1 })}
            >
              All
            </Chip>
          </div>
        </>
      )}
    </div>
  );
};
