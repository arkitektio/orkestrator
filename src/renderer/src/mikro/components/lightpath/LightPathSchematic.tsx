import { Tooltip, TooltipContent, TooltipTrigger } from "@/core/ui/tooltip";
import { MikroPart } from "@/core/linkers";
import { cn } from "@/core/util/utils";
import { Maximize2, Ruler } from "lucide-react";
import { useMemo, useState } from "react";
import { LABEL_WIDTH, fitFrame, type Frame } from "@/core/data/scene/metadata/schematics/iso";
import { boxFaces, depth, partFaces, project, toPath, type Face, type Point } from "./isometric";
import {
  ELEMENT_PARTS,
  layoutLightPath,
  type LayoutNode,
  type LightPathLayout,
  type PartTone,
} from "./lightPathLayout";
import {
  KIND_LABEL,
  buildLightPath,
  inspectLightPath,
  wavelengthToColor,
  type DrawnPath,
} from "./lightPathModel";
import { SchematicInspector } from "@/core/data/scene/metadata/schematics/SchematicInspector";

/**
 * A light path drawn as the microscope it describes: the stand in faint
 * outline, the recorded elements standing on it, and the beam running
 * through them in its own colour. Light that was on at another moment than
 * the picture's, and what only that met, is there as well: faintly.
 *
 * Isometric SVG, not a canvas: a panel lists one of these per anchor in view,
 * and a browser hands out only a few live GL contexts. The real, orbitable
 * view is one click away (`LightPath3DDialog`), built on the same layout.
 */

/** Paint per face: how much of the ink colour a surface takes. */
const SHADE: Record<Face["shade"], number> = { top: 0.34, right: 0.2, left: 0.11, flat: 0.3 };
const TONE: Record<PartTone, number> = { body: 1, metal: 1.25, glass: 0.45, tint: 0.9, sensor: 1.1, slide: 0.55, hole: 1 };

/** Narrowest and widest the picture may be for its height. */
const MIN_ASPECT = 1.35;
const MAX_ASPECT = 2.6;
const PADDING = 0.3;

const nameOf = ({ entry }: LayoutNode) => entry.element.label || KIND_LABEL[entry.kind];

type NamePlace = "right" | "left" | "above" | "below";
/** How a name is set off from the point it is written at. */
const NAME_SHIFT: Record<NamePlace, string> = {
  right: "-translate-y-1/2",
  left: "-translate-x-full -translate-y-1/2",
  above: "-translate-x-1/2 -translate-y-full",
  below: "-translate-x-1/2",
};
/** Under its part, or beside it on the stand's axis, where the next one is right below: wherever no other part stands. */
const namePlace = (node: LayoutNode, { nodes }: LightPathLayout): NamePlace => {
  const [u, v] = project(node.position);
  const others = nodes
    .filter((other) => other !== node)
    .map((other) => project(other.position))
    .map(([otherU, otherV]) => [otherU - u, otherV - v]);
  if (node.axis === "y" && node.entry.arm !== "side") {
    return others.some(([right, down]) => right > 0.3 && right < 1.6 && Math.abs(down) < 0.6) ? "left" : "right";
  }
  // Right under it, or in the lane before it.
  return others.some(([right, down]) => down > 0 && (Math.abs(right) < 0.1 ? down < 1.2 : right < 0 && right > -1 && down < 0.5))
    ? "above"
    : "below";
};
const nameAt = (node: LayoutNode, place: NamePlace): Point => {
  const [u, v] = project(node.position);
  if (place === "right") return [u + 0.62, v];
  if (place === "left") return [u - 0.62, v];
  return [u, place === "above" ? v - 0.55 : v + 0.5];
};

const frameOf = (layout: LightPathLayout): Frame =>
  fitFrame(
    [
      ...layout.ghost.flatMap((part) => boxFaces(part.center, part.size).flatMap((face) => face.points)),
      ...layout.nodes.flatMap((node) =>
        ELEMENT_PARTS[node.entry.kind].flatMap((part) => partFaces(node, part).flatMap((face) => face.points)),
      ),
      ...layout.beams.flatMap((beam) => beam.points.map(project)),
    ],
    layout.nodes.map((node) => {
      const place = namePlace(node, layout);
      const side = place === "right" || place === "left" ? place : "middle";
      return { at: nameAt(node, place), text: nameOf(node), side };
    }),
    { minAspect: MIN_ASPECT, maxAspect: MAX_ASPECT, padding: PADDING },
  );

const nodeColor = (node: LayoutNode) => (node.nm === null ? undefined : wavelengthToColor(node.nm));

/** How much of itself is left of what was not on for the picture. */
const FAINT = 0.5;

const ElementSolid = ({ node, lit }: { node: LayoutNode; lit: boolean }) => (
  <g
    data-element={node.id}
    data-kind={node.entry.kind}
    data-faint={node.entry.element.when ? "" : undefined}
    opacity={node.entry.element.when && !lit ? FAINT : undefined}
  >
    {ELEMENT_PARTS[node.entry.kind].map((part, partIndex) =>
      partFaces(node, part).map((face, faceIndex) => {
        // A filter, a dichroic and the sample take the colour of their light.
        const tinted = part.tone === "tint" ? nodeColor(node) : undefined;
        return (
          <path
            key={`${partIndex}:${faceIndex}`}
            d={toPath(face.points)}
            fill={part.tone === "hole" ? "black" : (tinted ?? "currentColor")}
            fillOpacity={
              part.tone === "hole" ? 0.7 : Math.min(0.9, SHADE[face.shade] * TONE[part.tone] * (tinted ? 1.6 : 1))
            }
            stroke={tinted ?? "currentColor"}
            strokeOpacity={lit ? 1 : 0.7}
            strokeWidth={lit ? 1.25 : 0.75}
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        );
      }),
    )}
  </g>
);

const ElementHover = ({ node }: { node: LayoutNode }) => {
  const { element, kind } = node.entry;
  const { details } = element;
  return (
    <TooltipContent
      side="top"
      sideOffset={4}
      // Read out as this, not as a second, hidden copy of the link.
      aria-label={[element.label || KIND_LABEL[kind], ...details.map(({ label, value }) => `${label} ${value}`)].join(", ")}
      // The card is in the picture for React: a click in it does not open the 3D view.
      onClick={(event) => event.stopPropagation()}
      className="max-w-64 space-y-1 border border-border bg-popover text-left text-popover-foreground shadow-md [&_svg.z-50]:!bg-popover [&_svg.z-50]:!fill-popover"
    >
      <div className="flex items-baseline gap-1.5">
        <span className="min-w-0 truncate font-medium">{element.label || KIND_LABEL[kind]}</span>
        <span className="shrink-0 text-muted-foreground">· {KIND_LABEL[kind]}</span>
      </div>
      {details.length > 0 && (
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-xs">
          {details.map((detail) => (
            <div key={detail.label} className="contents">
              <dt className="text-muted-foreground">{detail.label}</dt>
              <dd className="text-right font-mono">{detail.value}</dd>
            </div>
          ))}
        </dl>
      )}
      {element.part && (
        <MikroPart.DetailLink object={{ id: element.part }} className="block w-fit underline decoration-dotted underline-offset-2 hover:decoration-solid">
          Open part
        </MikroPart.DetailLink>
      )}
    </TooltipContent>
  );
};

export const LightPathSchematic = ({
  path,
  onExpand,
  className,
}: {
  path: DrawnPath;
  /** Opens the 3D view; without it the picture is a still. */
  onExpand?: () => void;
  className?: string;
}) => {
  const [byPose, setByPose] = useState(false);
  const layout = useMemo(() => layoutLightPath(buildLightPath(path), { byPose }), [path, byPose]);
  const frame = useMemo(() => frameOf(layout), [layout]);
  const [hovered, setHovered] = useState<string | null>(null);
  const inspection = useMemo(
    () => ({ title: "Light path", sections: inspectLightPath(path), raw: path.raw }),
    [path],
  );

  // Far to near, so a part in front covers the one behind it.
  const nodes = useMemo(
    () => [...layout.nodes].sort((a, b) => depth(a.position) - depth(b.position)),
    [layout],
  );

  if (layout.nodes.length === 0) {
    return (
      <span className="text-[9px] text-muted-foreground">
        no elements recorded
      </span>
    );
  }

  const at = ([u, v]: Point) => ({
    left: `${((u - frame.x) / frame.width) * 100}%`,
    top: `${((v - frame.y) / frame.height) * 100}%`,
  });

  return (
    <div
      data-lightpath
      className={cn(
        "group/lightpath relative w-full select-none text-left",
        "text-foreground",
        onExpand && "cursor-pointer",
        className,
      )}
      style={{ aspectRatio: `${frame.width} / ${frame.height}` }}
      onClick={onExpand}
    >
      <svg
        viewBox={`${frame.x} ${frame.y} ${frame.width} ${frame.height}`}
        className="absolute inset-0 h-full w-full overflow-visible"
        role="img"
        aria-label={`Light path: ${nodes.map((node) => node.entry.element.label || KIND_LABEL[node.entry.kind]).join(", ")}`}
      >
        <g data-ghost>
          {layout.ghost.map((part) =>
            boxFaces(part.center, part.size).map((face, index) => (
              <path
                key={`${part.id}:${index}`}
                d={toPath(face.points)}
                fill="currentColor"
                fillOpacity={0.025}
                stroke="currentColor"
                strokeOpacity={0.16}
                strokeWidth={0.75}
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />
            )),
          )}
        </g>

        <g data-beams fill="none" strokeLinecap="round" strokeLinejoin="round">
          {layout.beams.map((beam) => {
            const d = toPath(beam.points.map(project), false);
            const color = beam.nm === null ? "currentColor" : wavelengthToColor(beam.nm);
            return (
              <g
                key={beam.id}
                data-beam={beam.phase}
                data-faint={beam.beam.faint ? "" : undefined}
                opacity={beam.beam.faint ? FAINT : undefined}
              >
                {beam.nm !== null && (
                  <path d={d} stroke={color} strokeOpacity={0.28} strokeWidth={5} vectorEffect="non-scaling-stroke" />
                )}
                <path
                  d={d}
                  stroke={color}
                  strokeOpacity={beam.nm === null ? 0.55 : 1}
                  strokeWidth={1.5}
                  // No wavelength on record: a beam, of no stated colour.
                  strokeDasharray={beam.nm === null ? "3 3" : undefined}
                  vectorEffect="non-scaling-stroke"
                />
              </g>
            );
          })}
        </g>

        {nodes.map((node) => (
          <ElementSolid key={node.id} node={node} lit={hovered === node.id} />
        ))}
      </svg>

      {nodes.map((node) => {
        const [u, v] = project(node.position);
        const place = namePlace(node, layout);
        return (
          <Tooltip key={node.id}>
            <TooltipTrigger asChild>
              <div
                className="absolute size-6 -translate-x-1/2 -translate-y-1/2 rounded-full"
                style={at([u, v])}
                onPointerEnter={() => setHovered(node.id)}
                onPointerLeave={() => setHovered((current) => (current === node.id ? null : current))}
              />
            </TooltipTrigger>
            <ElementHover node={node} />
            <span
              className={cn(
                "pointer-events-none absolute truncate whitespace-nowrap font-mono text-[9px] leading-none",
                NAME_SHIFT[place],
                hovered === node.id ? "opacity-100" : node.entry.element.when ? "opacity-40" : "opacity-60",
              )}
              style={{ ...at(nameAt(node, place)), maxWidth: LABEL_WIDTH }}
            >
              {nameOf(node)}
            </span>
          </Tooltip>
        );
      })}

      <div className="absolute right-0 top-0 flex items-center gap-0.5">
        {layout.canBePosed && (
          <button
            type="button"
            aria-label="Show the parts where they really stood"
            title="Show the parts where they really stood"
            aria-pressed={layout.posed}
            className={cn(
              "rounded p-0.5 transition-opacity hover:opacity-100 focus-visible:opacity-100",
              layout.posed ? "opacity-100" : "opacity-40 group-hover/lightpath:opacity-80",
            )}
            onClick={(event) => {
              event.stopPropagation();
              setByPose((current) => !current);
            }}
          >
            <Ruler className="size-3" />
          </button>
        )}
        <SchematicInspector inspection={inspection} onHoverPart={setHovered} />
      {onExpand && (
        <button
          type="button"
          aria-label="Open the light path in 3D"
          className="rounded p-0.5 opacity-40 transition-opacity hover:opacity-100 focus-visible:opacity-100 group-hover/lightpath:opacity-80"
          onClick={(event) => {
            event.stopPropagation();
            onExpand();
          }}
        >
          <Maximize2 className="size-3" />
        </button>
      )}
      </div>
    </div>
  );
};
