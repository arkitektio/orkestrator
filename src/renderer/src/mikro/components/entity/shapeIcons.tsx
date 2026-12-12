import { Box, Circle, CircleDot, Crosshair, Grip, type LucideIcon, Minus, Paintbrush, Pencil, Pentagon, Square } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/core/ui/tooltip";
import { cn } from "@/core/util/utils";
import { AnnotationKind, type KindFeatureFragment } from "../../api/graphql";

/**
 * One symbol per shape kind, shared by the annotate tool bar and every place
 * that says which shapes a feature takes: a point is the same crosshair in
 * both, so a feature's symbols are the tools that can mark it.
 */
export const SHAPE_ICON: Record<AnnotationKind, LucideIcon> = {
  [AnnotationKind.Point]: Crosshair,
  [AnnotationKind.MultiPoint]: Grip,
  [AnnotationKind.Line]: Minus,
  [AnnotationKind.Path]: Pencil,
  [AnnotationKind.Polygon]: Pentagon,
  [AnnotationKind.Rectangle]: Square,
  [AnnotationKind.Ellipse]: Circle,
  [AnnotationKind.Circle]: Circle,
  [AnnotationKind.Sphere]: CircleDot,
  [AnnotationKind.Ellipsoid]: CircleDot,
  [AnnotationKind.Cube]: Box,
};

/** A mask label: painted, not drawn. */
export const MASK_LABEL_ICON = Paintbrush;

const SHAPE_WORD: Record<AnnotationKind, string> = {
  [AnnotationKind.Point]: "Point",
  [AnnotationKind.MultiPoint]: "Points",
  [AnnotationKind.Line]: "Line",
  [AnnotationKind.Path]: "Path",
  [AnnotationKind.Polygon]: "Polygon",
  [AnnotationKind.Rectangle]: "Rectangle",
  [AnnotationKind.Ellipse]: "Ellipse",
  [AnnotationKind.Circle]: "Circle",
  [AnnotationKind.Sphere]: "Sphere",
  [AnnotationKind.Ellipsoid]: "Ellipsoid",
  [AnnotationKind.Cube]: "Cube",
};

const ANNOTATION = "@mikro/annotation";
const MASK_LABEL = "@mikro/masklabel";
const ANNOTATION_KIND = "@mikro/annotation_kind";
const KINDS = new Set<string>(Object.values(AnnotationKind));

/** What may be a feature, by shape: the kinds named, a mask label, any shape, anything, or other places. */
export type FeatureShapes = { kinds: AnnotationKind[]; mask: boolean; anyShape: boolean; anything: boolean; others: string[] };

export const featureShapes = (feature: Pick<KindFeatureFragment, "linkables">): FeatureShapes => {
  const shapes: FeatureShapes = { kinds: [], mask: false, anyShape: false, anything: feature.linkables.length === 0, others: [] };
  for (const linkable of feature.linkables) {
    if (linkable.identifier === MASK_LABEL) {
      shapes.mask = true;
      continue;
    }
    if (linkable.identifier !== ANNOTATION) {
      shapes.others.push(linkable.identifier);
      continue;
    }
    const named = linkable.requires.find(
      (requirement) => requirement.key === ANNOTATION_KIND && (requirement.operator === "IN" || requirement.operator === "EQUALS"),
    );
    if (!named) {
      shapes.anyShape = true;
      continue;
    }
    const value: unknown = named.value;
    for (const kind of Array.isArray(value) ? value : [value]) {
      if (typeof kind === "string" && KINDS.has(kind) && !shapes.kinds.includes(kind as AnnotationKind)) shapes.kinds.push(kind as AnnotationKind);
    }
  }
  return shapes;
};

/** "Point · Polygon · Mask label": the shapes in words, for a tooltip or a screen reader. */
export const shapesText = (shapes: FeatureShapes): string =>
  shapes.anything
    ? "Anything"
    : [
        ...shapes.kinds.map((kind) => SHAPE_WORD[kind]),
        ...(shapes.mask ? ["Mask label"] : []),
        ...(shapes.anyShape ? ["Any shape"] : []),
        ...shapes.others,
      ].join(" · ");

/**
 * A feature's shapes as their tool symbols: the crosshair for a point, the
 * pentagon for a polygon, a brush for a mask label. "any shape" and
 * "anything" are words: no symbol stands for every tool.
 */
export const FeatureShapeSymbols = ({ feature, className }: { feature: Pick<KindFeatureFragment, "linkables">; className?: string }) => {
  const shapes = featureShapes(feature);
  // Ellipse and circle share a symbol (as do sphere and ellipsoid): drawn once.
  const icons = [...new Set(shapes.kinds.map((kind) => SHAPE_ICON[kind]))];
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className={cn("inline-flex items-center gap-1 text-muted-foreground", className)} aria-label={`Takes ${shapesText(shapes)}`}>
          {icons.map((Icon, index) => (
            <Icon key={index} className="h-3.5 w-3.5" />
          ))}
          {shapes.mask && <MASK_LABEL_ICON className="h-3.5 w-3.5" />}
          {(shapes.anything || shapes.anyShape || shapes.others.length > 0) && (
            <span className="text-xs">
              {[shapes.anything && "anything", shapes.anyShape && "any shape", ...shapes.others].filter(Boolean).join(" · ")}
            </span>
          )}
        </span>
      </TooltipTrigger>
      <TooltipContent side="top">Takes {shapesText(shapes)}</TooltipContent>
    </Tooltip>
  );
};
