import { cn } from "@/core/util/utils";
import { useMemo } from "react";
import { ENERGY, IsoSchematic } from "./IsoSchematic";
import type { DeviceLike } from "../MetadataChrome";
import { buildMrScene, inspectMr, type MrStateLike } from "./mrScene";
import { deviceSections, type InspectSection } from "./SchematicInspector";
import { buildSequenceLayout, type SeqTone, type SequenceLayout } from "./mrSequence";

const toPoints = (points: [number, number][]) =>
  points.map(([x, y], index) => `${index === 0 ? "M" : "L"}${x.toFixed(2)} ${y.toFixed(2)}`).join(" ");

const STROKE: Record<SeqTone, { color: string; width: number; opacity: number }> = {
  rf: { color: ENERGY, width: 1.3, opacity: 1 },
  grad: { color: "currentColor", width: 1, opacity: 0.85 },
  signal: { color: "currentColor", width: 1.1, opacity: 0.9 },
  axis: { color: "currentColor", width: 0.75, opacity: 0.22 },
};

/** SVG units per text line: the layout is 100 wide, so ~3.5 reads as 9px in a panel. */
const FONT = 3.5;

/**
 * The pulse-sequence diagram (`mrSequence.ts`): RF, diffusion gradients and
 * signal, with TI / TE / TR brackets. Not to one time scale — the brackets
 * carry the values and a // marks the broken stretch to the next excitation.
 */
export const MrSequenceDiagram = ({ layout, className }: { layout: SequenceLayout; className?: string }) => (
  <svg
    viewBox={`0 0 ${layout.width} ${layout.height}`}
    className={cn("w-full overflow-visible text-foreground", className)}
    role="img"
    aria-label={`Pulse sequence: ${layout.spans.map((span) => span.text).join(", ")}`}
    fontFamily="ui-monospace, monospace"
    fontSize={FONT}
  >
    {layout.rows.map((row) => (
      <text key={row.id} x={0} y={row.y + FONT * 0.35} fill="currentColor" fillOpacity={0.45}>
        {row.label}
      </text>
    ))}
    {layout.paths.map((path) => {
      const stroke = STROKE[path.tone];
      return (
        <path
          key={path.id}
          d={toPoints(path.points) + (path.closed ? " Z" : "")}
          fill={path.closed ? stroke.color : "none"}
          fillOpacity={path.closed ? 0.18 : undefined}
          stroke={stroke.color}
          strokeOpacity={stroke.opacity * (path.faint ? 0.45 : 1)}
          strokeWidth={stroke.width}
          strokeLinejoin="round"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
      );
    })}
    {layout.texts.map((text) => (
      <text
        key={text.id}
        x={text.x}
        y={text.y}
        textAnchor={text.anchor}
        fill={text.tone === "rf" ? ENERGY : "currentColor"}
        fillOpacity={(text.tone === "rf" ? 1 : 0.8) * (text.faint ? 0.55 : 1)}
      >
        {text.text}
      </text>
    ))}
    {layout.spans.map((span) => (
      <g key={span.id} stroke="currentColor" strokeOpacity={0.5} strokeWidth={0.75} fill="none">
        <path
          d={
            span.breakAt != null
              ? `M${span.x0} ${span.y - 1.2} V${span.y} H${span.breakAt} M${span.breakAt + 5} ${span.y} H${span.x1} V${span.y - 1.2}`
              : `M${span.x0} ${span.y - 1.2} V${span.y} H${span.x1} V${span.y - 1.2}`
          }
          vectorEffect="non-scaling-stroke"
        />
        {span.breakAt != null && (
          <path
            d={`M${span.breakAt + 0.6} ${span.y + 1.3} L${span.breakAt + 1.8} ${span.y - 1.3} M${span.breakAt + 3.2} ${span.y + 1.3} L${span.breakAt + 4.4} ${span.y - 1.3}`}
            vectorEffect="non-scaling-stroke"
          />
        )}
        <text
          x={span.breakAt != null ? (span.x0 + span.breakAt) / 2 : (span.x0 + span.x1) / 2}
          y={span.y + FONT * 1.05}
          textAnchor="middle"
          stroke="none"
          fill="currentColor"
          fillOpacity={0.85}
        >
          {span.text}
        </text>
      </g>
    ))}
  </svg>
);

/** A recorded MR scanner state: the magnet (`mrScene.ts`) over its sequence timing, with an inspect button. */
export const MrSchematic = ({
  state,
  parts,
  className,
}: {
  state: MrStateLike & { devices?: readonly DeviceLike[] | null };
  /** Each part it was recorded with and how that was set, for the inspector. */
  parts?: readonly InspectSection[];
  className?: string;
}) => {
  const scene = useMemo(() => buildMrScene(state), [state]);
  const sequence = useMemo(() => buildSequenceLayout(state), [state]);
  const inspection = useMemo(
    () => ({ title: "MR scanner", sections: [...inspectMr(state), ...deviceSections(state.devices), ...(parts ?? [])], raw: state }),
    [state, parts],
  );
  return (
    <div className={cn("flex w-full flex-col gap-1.5", className)}>
      <IsoSchematic scene={scene} minAspect={1.5} inspection={inspection} />
      {sequence && <MrSequenceDiagram layout={sequence} />}
    </div>
  );
};
