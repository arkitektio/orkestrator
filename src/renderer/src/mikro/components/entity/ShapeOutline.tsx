import { MikroAnnotation, MikroScene } from "@/core/linkers";
import { cn } from "@/core/util/utils";
import { AnnotationKind } from "../../api/graphql";

type Shape = {
  id: string;
  name: string;
  kind: AnnotationKind;
  /** Stored order, x last: `[z, y, x]` or `[y, x]`. */
  vectors: readonly (readonly number[])[];
  strokeColor?: readonly number[] | null;
  collection: { id: string; name: string; scene?: { id: string; name: string } | null };
};

/** The kinds stored as two opposite corners of their box. */
const BOXED = new Set([AnnotationKind.Rectangle, AnnotationKind.Cube]);
const ROUND = new Set([AnnotationKind.Circle, AnnotationKind.Ellipse, AnnotationKind.Sphere, AnnotationKind.Ellipsoid]);
const DOTS = new Set([AnnotationKind.Point, AnnotationKind.MultiPoint]);
const OPEN = new Set([AnnotationKind.Line, AnnotationKind.Path]);

const KIND_LABEL: Record<AnnotationKind, string> = {
  [AnnotationKind.Circle]: "circle",
  [AnnotationKind.Cube]: "box",
  [AnnotationKind.Ellipse]: "ellipse",
  [AnnotationKind.Ellipsoid]: "ellipsoid",
  [AnnotationKind.Line]: "line",
  [AnnotationKind.MultiPoint]: "points",
  [AnnotationKind.Path]: "path",
  [AnnotationKind.Point]: "point",
  [AnnotationKind.Polygon]: "polygon",
  [AnnotationKind.Rectangle]: "rectangle",
  [AnnotationKind.Sphere]: "sphere",
};

/** Its points on the image plane, `[x, y]`: the last two stored components, read back to front. */
export const planeOf = (vectors: readonly (readonly number[])[]): [number, number][] =>
  vectors.filter((vector) => vector.length >= 2).map((vector) => [vector[vector.length - 1]!, vector[vector.length - 2]!]);

const SIZE = 64;
const PAD = 6;

/**
 * The shape's own outline, fitted into a square, y down as on the image: what was drawn,
 * not where. No image under it: that is the scene's.
 */
export const ShapeSilhouette = ({ shape, className }: { shape: Pick<Shape, "kind" | "vectors" | "strokeColor">; className?: string }) => {
  const points = planeOf(shape.vectors);
  if (points.length === 0) return null;
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const extent = Math.max(maxX - minX, maxY - minY) || 1;
  const scale = (SIZE - 2 * PAD) / extent;
  // Centred: a tall shape sits in the middle of the square, not at its left.
  const offX = PAD + (SIZE - 2 * PAD - (maxX - minX) * scale) / 2;
  const offY = PAD + (SIZE - 2 * PAD - (maxY - minY) * scale) / 2;
  const at = ([x, y]: [number, number]): [number, number] => [offX + (x - minX) * scale, offY + (y - minY) * scale];
  const fitted = points.map(at);
  const [r, g, b] = shape.strokeColor ?? [];
  const stroke = r !== undefined && g !== undefined && b !== undefined ? `rgb(${r} ${g} ${b})` : "currentColor";
  const common = { fill: "none", stroke, strokeWidth: 1.5, vectorEffect: "non-scaling-stroke" as const, strokeLinejoin: "round" as const };

  const drawn = (() => {
    if (BOXED.has(shape.kind) || ROUND.has(shape.kind)) {
      const [x0, y0] = at([minX, minY]);
      const [x1, y1] = at([maxX, maxY]);
      return ROUND.has(shape.kind) ? (
        <ellipse cx={(x0 + x1) / 2} cy={(y0 + y1) / 2} rx={Math.max((x1 - x0) / 2, 1)} ry={Math.max((y1 - y0) / 2, 1)} {...common} />
      ) : (
        <rect x={x0} y={y0} width={Math.max(x1 - x0, 1)} height={Math.max(y1 - y0, 1)} {...common} />
      );
    }
    if (DOTS.has(shape.kind) || fitted.length === 1) {
      return fitted.map(([x, y], index) => <circle key={index} cx={x} cy={y} r={2} fill={stroke} />);
    }
    const path = fitted.map(([x, y]) => `${x},${y}`).join(" ");
    return OPEN.has(shape.kind) ? <polyline points={path} {...common} /> : <polygon points={path} {...common} />;
  })();

  return (
    <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className={cn("text-foreground", className)} aria-hidden>
      {drawn}
    </svg>
  );
};

/**
 * A shape as a measurement shows its data: a card with its outline, its name (to its page)
 * and where it was drawn (the scene, to open it there).
 */
export const ShapeCard = ({ shape, feature }: { shape: Shape; feature?: string | null }) => (
  <div className="flex w-72 max-w-full items-center gap-3 overflow-hidden rounded-lg border border-border/60 p-2">
    <span className="flex size-14 shrink-0 items-center justify-center rounded-md bg-muted/50">
      <ShapeSilhouette shape={shape} className="size-12" />
    </span>
    <div className="grid min-w-0 gap-0.5 text-xs">
      <MikroAnnotation.DetailLink object={{ id: shape.id }} className="truncate text-sm font-medium hover:underline">
        {shape.name || `A ${KIND_LABEL[shape.kind]}`}
      </MikroAnnotation.DetailLink>
      <span className="truncate text-muted-foreground">
        {KIND_LABEL[shape.kind]}
        {feature && <> · {feature}</>} · {shape.collection.name}
      </span>
      {shape.collection.scene && (
        <span className="truncate text-muted-foreground">
          on{" "}
          <MikroScene.DetailLink object={shape.collection.scene} className="text-foreground hover:underline">
            {shape.collection.scene.name}
          </MikroScene.DetailLink>
        </span>
      )}
    </div>
  </div>
);
