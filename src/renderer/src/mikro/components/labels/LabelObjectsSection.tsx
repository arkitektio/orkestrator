import { Check, Link2 } from "lucide-react";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CardSection } from "@/core/data/scene/layerui/cardControls";
import { describeError, reportError } from "@/core/notify";
import { useCopyUniversalLink } from "@/core/tabs/sharing/use-copy-universal-link";
import { formatMagnitude, formatUnit } from "@/core/util/units";
import { buildLabelUniformData } from "../scene/features/labels/labelUniforms";
import { isPhysicalUnit, unitLabel } from "../scene/platform/coords/sceneUnits";
import { instanceHue } from "../scene/platform/gpu/instanceColormaps";
import type { LayerState } from "../scene/platform/model/layerModel";
import { formatCount } from "../scene/platform/model/selectionFormat";
import { useSceneStore } from "../scene/platform/stores/sceneStore";
import { labelTarget } from "./labelBox";
import type { LabelObject } from "./labelScan";
import { labelLink } from "./links";
import { useLabelObjects, useZoomToBox, useZoomToLabel } from "./useLabelObjects";

/** Rows drawn at once; the filter reaches the rest. */
const ROW_CAP = 200;
/** With fewer, the list is faster to read than to filter. */
const FILTER_FROM = 9;

/** The colour the mask draws an id in, while no column colours it (`emitHueColor`'s twin). */
export const labelColor = (id: number, { seed, saturation, value }: { seed: number; saturation: number; value: number }) => {
  const lightness = value * (1 - saturation / 2);
  const s = lightness === 0 || lightness === 1 ? 0 : (value - lightness) / Math.min(lightness, 1 - lightness);
  return `hsl(${(instanceHue(id + seed) * 360).toFixed(1)} ${(s * 100).toFixed(1)}% ${(lightness * 100).toFixed(1)}%)`;
};

/** The object whose id is typed first, then those containing it. */
export const matchLabels = (objects: readonly LabelObject[], query: string): readonly LabelObject[] => {
  const needle = query.trim().replace(/^#/, "");
  if (!needle) return objects;
  const found = objects.filter(({ id }) => String(id).includes(needle));
  const exact = found.findIndex(({ id }) => String(id) === needle);
  return exact > 0 ? [found[exact], ...found.slice(0, exact), ...found.slice(exact + 1)] : found;
};

/** "31 × 40 × 22 mm", without the axes it has no extent along. */
const sizeText = (object: LabelObject, layer: LayerState, unit: string | null) => {
  const { world } = labelTarget(object.box, layer);
  const sides = [world.max.x - world.min.x, world.max.y - world.min.y, world.max.z - world.min.z];
  const text = sides.filter((side) => side > 0).map((side) => formatMagnitude(Number(side.toPrecision(3)))).join(" × ");
  return unit ? `${text} ${unit}` : text;
};

/** A mask's card: the objects in it. A click zooms to one. */
export const LabelObjectsSection = ({ layer }: { layer: LayerState }) => {
  const { scan, error } = useLabelObjects(layer);
  const zoomToBox = useZoomToBox();
  const zoomToLabel = useZoomToLabel();
  const spatialUnit = useSceneStore((s) => s.spatialUnit);
  const [query, setQuery] = useState("");
  const [current, setCurrent] = useState<number | null>(null);

  // Read when a row is clicked: an opacity drag (a new `layer` per tick) re-renders no row.
  const latest = useRef(layer);
  useEffect(() => {
    latest.current = layer;
  }, [layer]);
  const zoom = useCallback(
    (object: LabelObject) => {
      setCurrent(object.id);
      zoomToBox(object.box, latest.current);
    },
    [zoomToBox],
  );

  const matches = useMemo(() => matchLabels(scan?.objects ?? [], query), [scan, query]);
  const rows = matches.slice(0, ROW_CAP);
  const { seed, saturation, value } = buildLabelUniformData(layer);
  // A column colours them: the id says nothing of the colour then.
  const hashed = (layer.labelRender?.activeColorBy ?? null) === null;
  const unit = isPhysicalUnit(spatialUnit) ? formatUnit(unitLabel(spatialUnit)) : null;
  // eslint-disable-next-line react-hooks/exhaustive-deps -- of the layer, only its placement
  const sizes = useMemo(() => rows.map((object) => sizeText(object, layer, unit)), [matches, layer.affineMatrix, unit]);

  if (scan && scan.objects.length === 0) return null;

  const submit = () => {
    const typed = query.trim().replace(/^#/, "");
    const [first] = matches;
    if (first) zoom(first);
    // Past the end of a cut list: asked for by its id.
    else if (scan?.truncated && /^\d+$/.test(typed)) {
      const label = Number(typed);
      zoomToLabel(latest.current, label).then(
        () => setCurrent(label),
        (reason: unknown) => reportError(reason, `Couldn't zoom to ${label}`),
      );
    }
  };

  const hint = error
    ? describeError(error).message
    : !scan
      ? "Looking for objects…"
      : [
          matches.length > ROW_CAP && `showing ${ROW_CAP} of ${formatCount(matches.length)}, type an id to find one`,
          matches.length === 0 && (scan.truncated ? "not listed, press Enter to look it up" : "no such object"),
          scan.scale > 1 && "read from a smaller copy, so tiny objects may be missing",
        ]
          .filter(Boolean)
          .join(" · ");

  return (
    <CardSection
      title="objects"
      hint={hint || undefined}
      action={
        scan && (
          <span className="text-[9px] text-foreground/40">
            {formatCount(scan.objects.length)}
            {scan.truncated && "+"}
          </span>
        )
      }
    >
      {scan && (scan.objects.length >= FILTER_FROM || scan.truncated) && (
        <input
          className="h-6 w-full min-w-0 rounded border border-border bg-transparent px-1.5 text-xs"
          inputMode="numeric"
          placeholder="Find by id"
          aria-label="Find an object by id"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") submit();
          }}
        />
      )}
      {rows.length > 0 && (
        <div className="-mx-1 flex max-h-56 flex-col overflow-y-auto">
          {rows.map((object, index) => (
            <LabelRow
              key={object.id}
              object={object}
              mask={layer.lens.dataset.id}
              color={hashed ? labelColor(object.id, { seed, saturation, value }) : null}
              size={sizes[index]}
              current={object.id === current}
              onZoom={zoom}
            />
          ))}
        </div>
      )}
    </CardSection>
  );
};

const LabelRow = memo(function LabelRow({
  object,
  mask,
  color,
  size,
  current,
  onZoom,
}: {
  object: LabelObject;
  mask: string;
  color: string | null;
  size: string;
  current: boolean;
  onZoom: (object: LabelObject) => void;
}) {
  return (
    <div
      className={`group flex shrink-0 items-center rounded-md transition-colors ${
        current ? "bg-brand/15" : "hover:bg-accent/50 focus-within:bg-accent/50"
      }`}
    >
      <button
        type="button"
        className="flex min-w-0 flex-1 items-center gap-2 px-1 py-1 text-left text-xs outline-none"
        title={`Zoom to ${object.id}`}
        aria-current={current || undefined}
        onClick={() => onZoom(object)}
      >
        {color && <span className="size-2.5 shrink-0 rounded-sm" style={{ background: color }} />}
        <span className="font-medium tabular-nums">{object.id}</span>
        <span className="ml-auto truncate text-[10px] tabular-nums text-foreground/50">{size}</span>
      </button>
      <CopyLabelLink mask={mask} label={object.id} />
    </div>
  );
});

const CopyLabelLink = ({ mask, label }: { mask: string; label: number }) => {
  const { copy, copied } = useCopyUniversalLink({ pathname: labelLink(mask, label) });
  return (
    <button
      type="button"
      className="shrink-0 rounded p-1 text-foreground/75 opacity-0 hover:text-foreground focus-visible:opacity-100 group-hover:opacity-100"
      title="Copy a link that opens the mask zoomed in here"
      aria-label={`Copy link to ${label}`}
      onClick={() => void copy()}
    >
      {copied ? <Check className="h-3 w-3" /> : <Link2 className="h-3 w-3" />}
    </button>
  );
};
