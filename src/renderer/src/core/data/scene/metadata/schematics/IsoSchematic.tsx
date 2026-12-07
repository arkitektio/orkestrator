import { Tooltip, TooltipContent, TooltipTrigger } from "@/core/ui/tooltip";
import { cn } from "@/core/util/utils";
import { useId, useMemo, useState, type ReactNode } from "react";
import { SHADE, facePath, toPath, type Face, type Point } from "./iso";
import { SchematicInspector, type SchematicInspection } from "./SchematicInspector";

/**
 * The drawing every hardware spoke shares: solids in the ink colour, context
 * in faint outline, energy (light, RF, X-rays) as a coloured line, 9px mono
 * labels, and a hover card per recorded part. Mikro's light path established
 * the look (`LightPathSchematic`); the rig, MR and CT schematics are scenes
 * built for this renderer, so the four cannot drift apart.
 *
 * Isometric SVG, not a canvas: a panel lists one per anchor in view, and a
 * browser hands out only a few live GL contexts.
 */

/** Energy that has no colour of its own (RF, X-rays, a field): the brand's. */
export const ENERGY = "var(--chart-3)";

export type SchematicDetail = { label: string; value: string };

export type SchematicHover = {
  title: string;
  kind?: string;
  details: SchematicDetail[];
};

/**
 * One painted thing, back to front in scene order.
 *  - `ghost`: context nobody recorded (a stand, a housing, a table): faint.
 *  - `solid`: a recorded part, shaded per face.
 *  - `tint`: a recorded part in `color` (a bath, a sample).
 *  - `hole`: an opening, dark.
 */
export type SchematicSolid = {
  type: "solid";
  id: string;
  faces: Face[];
  style: "ghost" | "solid" | "shell" | "tint" | "hole";
  color?: string;
  /** Overrides the style's fill (a large, see-through tint). */
  fillOpacity?: number;
  /** Hover group: lights up with its hotspot. */
  part?: string;
  /** Key into `IsoScene.clips`: drawn only inside that outline (what is seen through a bore). */
  clip?: string;
};

export type SchematicLine = {
  type: "line";
  id: string;
  points: Point[];
  color?: string;
  width?: number;
  opacity?: number;
  dashed?: boolean;
  /** A soft wide halo under the line, as a beam has. */
  glow?: boolean;
  closed?: boolean;
  /** Arrowhead at the last point. */
  arrow?: boolean;
  /** Filled (a fan of X-rays) rather than stroked only. */
  fill?: string;
  fillOpacity?: number;
  part?: string;
  clip?: string;
};

export type SchematicShape = SchematicSolid | SchematicLine;

export type SchematicLabel = {
  id: string;
  at: Point;
  text: string;
  place: "below" | "above" | "right" | "left";
  part?: string;
  /** Drawn in the energy colour: the label of a field or a beam. */
  energy?: boolean;
};

export type SchematicHotspot = { part: string; at: Point; hover: SchematicHover };

export type IsoScene = {
  shapes: SchematicShape[];
  labels: SchematicLabel[];
  hotspots: SchematicHotspot[];
  /** Named outlines shapes can be clipped to (an opening seen into). */
  clips?: Record<string, Point[]>;
  /** What a screen reader hears. */
  aria: string;
};

type Frame = { x: number; y: number; width: number; height: number };

const PADDING = 0.35;

/** The scene's extent, padded to an allowed shape rather than letterboxed. */
export const frameOf = (scene: IsoScene, minAspect = 1.35, maxAspect = 2.6): Frame => {
  const points: Point[] = [
    ...scene.shapes.flatMap((shape) => (shape.type === "solid" ? shape.faces.flatMap((face) => face.points) : shape.points)),
    ...scene.labels.map((label) => label.at),
  ];
  if (points.length === 0) return { x: 0, y: 0, width: 1, height: 1 };
  let x = Math.min(...points.map((point) => point[0])) - PADDING;
  let y = Math.min(...points.map((point) => point[1])) - PADDING;
  let width = Math.max(...points.map((point) => point[0])) + PADDING - x;
  // Labels hang under their part.
  let height = Math.max(...points.map((point) => point[1])) + PADDING * 2 - y;
  if (width / height < minAspect) {
    const wider = height * minAspect;
    x -= (wider - width) / 2;
    width = wider;
  } else if (width / height > maxAspect) {
    const taller = width / maxAspect;
    y -= (taller - height) / 2;
    height = taller;
  }
  return { x, y, width, height };
};

const Solid = ({ shape, lit, clipId }: { shape: SchematicSolid; lit: boolean; clipId?: string }) => (
  <g data-part={shape.part ?? shape.id} data-style={shape.style} clipPath={clipId ? `url(#${clipId})` : undefined}>
    {shape.faces.map((face, index) => {
      const ink = shape.color ?? "currentColor";
      const fillOpacity =
        shape.fillOpacity ??
        (shape.style === "ghost"
          ? 0.025
          : shape.style === "hole"
            ? 0.55
            : shape.style === "tint"
              ? Math.min(0.85, SHADE[face.shade] * 1.4)
              : shape.style === "shell"
                ? SHADE[face.shade] * 0.4
                : SHADE[face.shade]);
      return (
        <path
          key={index}
          d={facePath(face)}
          fillRule="evenodd"
          fill={shape.style === "hole" ? "black" : ink}
          fillOpacity={fillOpacity}
          stroke={ink}
          strokeOpacity={shape.style === "ghost" ? 0.16 : shape.style === "hole" ? 0.25 : lit ? 1 : 0.7}
          strokeWidth={lit ? 1.25 : 0.75}
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      );
    })}
  </g>
);

const arrowHead = (points: Point[], size = 0.16): Point[] | null => {
  if (points.length < 2) return null;
  const [x1, y1] = points[points.length - 1];
  const [x0, y0] = points[points.length - 2];
  const length = Math.hypot(x1 - x0, y1 - y0) || 1;
  const [dx, dy] = [(x1 - x0) / length, (y1 - y0) / length];
  return [
    [x1 - dx * size - dy * size * 0.55, y1 - dy * size + dx * size * 0.55],
    [x1, y1],
    [x1 - dx * size + dy * size * 0.55, y1 - dy * size - dx * size * 0.55],
  ];
};

const Line = ({ shape, lit, clipId }: { shape: SchematicLine; lit: boolean; clipId?: string }) => {
  const d = toPath(shape.points, shape.closed ?? false);
  const color = shape.color ?? "currentColor";
  const width = (shape.width ?? 1.5) * (lit ? 1.3 : 1);
  const head = shape.arrow ? arrowHead(shape.points) : null;
  return (
    <g
      data-part={shape.part ?? shape.id}
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
      clipPath={clipId ? `url(#${clipId})` : undefined}
    >
      {shape.fill && (
        <path d={toPath(shape.points)} fill={shape.fill} fillOpacity={shape.fillOpacity ?? 0.18} stroke="none" />
      )}
      {shape.glow && (
        <path d={d} stroke={color} strokeOpacity={0.28} strokeWidth={width * 3.3} vectorEffect="non-scaling-stroke" />
      )}
      <path
        d={d}
        stroke={color}
        strokeOpacity={shape.opacity ?? 1}
        strokeWidth={width}
        strokeDasharray={shape.dashed ? "3 3" : undefined}
        vectorEffect="non-scaling-stroke"
      />
      {head && (
        <path
          d={toPath(head, false)}
          stroke={color}
          strokeOpacity={shape.opacity ?? 1}
          strokeWidth={width}
          vectorEffect="non-scaling-stroke"
        />
      )}
    </g>
  );
};

export const SchematicHoverCard = ({ hover }: { hover: SchematicHover }) => (
  <TooltipContent
    side="top"
    sideOffset={4}
    className="max-w-64 space-y-1 border border-border bg-popover text-left text-popover-foreground shadow-md [&_svg.z-50]:!bg-popover [&_svg.z-50]:!fill-popover"
  >
    <div className="flex items-baseline gap-1.5">
      <span className="min-w-0 truncate font-medium">{hover.title}</span>
      {hover.kind && <span className="shrink-0 text-muted-foreground">· {hover.kind}</span>}
    </div>
    {hover.details.length > 0 && (
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-xs">
        {hover.details.map((detail) => (
          <div key={detail.label} className="contents">
            <dt className="text-muted-foreground">{detail.label}</dt>
            <dd className="text-right font-mono">{detail.value}</dd>
          </div>
        ))}
      </dl>
    )}
  </TooltipContent>
);

const PLACE: Record<SchematicLabel["place"], string> = {
  below: "-translate-x-1/2",
  above: "-translate-x-1/2 -translate-y-full",
  right: "-translate-y-1/2",
  left: "-translate-x-full -translate-y-1/2",
};

const OFFSET: Record<SchematicLabel["place"], Point> = {
  below: [0, 0.28],
  above: [0, -0.22],
  right: [0.25, 0],
  left: [-0.25, 0],
};

export const IsoSchematic = ({
  scene,
  className,
  minAspect,
  maxAspect,
  children,
  inspection,
}: {
  scene: IsoScene;
  className?: string;
  minAspect?: number;
  maxAspect?: number;
  /** Drawn over the picture (an expand button). */
  children?: ReactNode;
  /** Everything the picture was drawn from: an inspect button in the corner. */
  inspection?: SchematicInspection;
}) => {
  const frame = useMemo(() => frameOf(scene, minAspect, maxAspect), [scene, minAspect, maxAspect]);
  const [hovered, setHovered] = useState<string | null>(null);
  // Clip ids are document-global: one panel lists several schematics.
  const uid = useId().replace(/:/g, "");
  const clipIdOf = (key?: string) => (key && scene.clips?.[key] ? `${uid}-${key}` : undefined);

  const at = ([u, v]: Point) => ({
    left: `${((u - frame.x) / frame.width) * 100}%`,
    top: `${((v - frame.y) / frame.height) * 100}%`,
  });

  return (
    <div
      data-schematic
      className={cn("group/schematic relative w-full select-none text-left text-foreground", className)}
      style={{ aspectRatio: `${frame.width} / ${frame.height}` }}
    >
      <svg
        viewBox={`${frame.x} ${frame.y} ${frame.width} ${frame.height}`}
        className="absolute inset-0 h-full w-full overflow-visible"
        role="img"
        aria-label={scene.aria}
      >
        {scene.clips && (
          <defs>
            {Object.entries(scene.clips).map(([key, points]) => (
              <clipPath key={key} id={`${uid}-${key}`}>
                <path d={toPath(points)} />
              </clipPath>
            ))}
          </defs>
        )}
        {scene.shapes.map((shape) => {
          const lit = hovered !== null && shape.part === hovered;
          const clipId = clipIdOf(shape.clip);
          return shape.type === "solid" ? (
            <Solid key={shape.id} shape={shape} lit={lit} clipId={clipId} />
          ) : (
            <Line key={shape.id} shape={shape} lit={lit} clipId={clipId} />
          );
        })}
      </svg>

      {scene.labels.map((label) => {
        const [du, dv] = OFFSET[label.place];
        const lit = label.part !== undefined && label.part === hovered;
        return (
          <span
            key={label.id}
            className={cn(
              "pointer-events-none absolute max-w-[6.5rem] truncate whitespace-nowrap font-mono text-[9px] leading-none",
              PLACE[label.place],
              lit || hovered === null ? "opacity-80" : "opacity-45",
              lit && "opacity-100",
            )}
            style={{ ...at([label.at[0] + du, label.at[1] + dv]), color: label.energy ? ENERGY : undefined }}
          >
            {label.text}
          </span>
        );
      })}

      {scene.hotspots.map((hotspot) => (
        <Tooltip key={hotspot.part}>
          <TooltipTrigger asChild>
            <div
              data-hotspot={hotspot.part}
              className="absolute size-7 -translate-x-1/2 -translate-y-1/2 rounded-full"
              style={at(hotspot.at)}
              onPointerEnter={() => setHovered(hotspot.part)}
              onPointerLeave={() => setHovered((current) => (current === hotspot.part ? null : current))}
            />
          </TooltipTrigger>
          <SchematicHoverCard hover={hotspot.hover} />
        </Tooltip>
      ))}

      {inspection && (
        <div className="absolute right-0 top-0">
          <SchematicInspector inspection={inspection} onHoverPart={setHovered} />
        </div>
      )}

      {children}
    </div>
  );
};
