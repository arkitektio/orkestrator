import { Button } from "@/core/ui/button";
import { FilterTrigger } from "@/core/ui/filter-bar";
import { Input } from "@/core/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/core/ui/popover";
import { ToggleGroup, ToggleGroupItem } from "@/core/ui/toggle-group";
import { cn } from "@/core/util/utils";
import { Box, Plus, X } from "lucide-react";
import { useState } from "react";
import { AxisType } from "../../api/graphql";
import { type AxisCount, type AxisShape, schematicOf, setRule, SHAPE_PRESETS, SHAPE_TYPES, shapeLabel, shapeSentence, TYPE_WORD } from "./axisShape";

/** The tints a channel layer is drawn in, back to front. */
const CHANNEL_TINTS = ["#d946ef", "#22c55e", "#06b6d4"];

/** What one position along the type is called, for its size field. */
const SIZE_UNIT: Partial<Record<AxisType, string>> = {
  [AxisType.Space]: "px",
  [AxisType.Channel]: "channels",
  [AxisType.Time]: "frames",
};

/** Shown always; the rest behind "More axes". */
const MAIN_TYPES = [AxisType.Space, AxisType.Channel, AxisType.Time];

/** A slab (2 spatial axes) or a block (3), its front-bottom-left corner at (x, y). */
const Solid = ({ x, y, block, className, style, dashed }: { x: number; y: number; block: boolean; className?: string; style?: React.CSSProperties; dashed?: boolean }) => {
  const w = 54;
  const d = 18; // depth, drawn up and to the right
  const h = block ? 26 : 0;
  const top = `M${x},${y - h} L${x + w},${y - h} L${x + w + d},${y - h - d} L${x + d},${y - h - d} Z`;
  const front = block ? `M${x},${y} L${x + w},${y} L${x + w},${y - h} L${x},${y - h} Z` : "";
  const side = block ? `M${x + w},${y} L${x + w + d},${y - d} L${x + w + d},${y - h - d} L${x + w},${y - h} Z` : "";
  const dash = dashed ? "3 3" : undefined;
  return (
    <g className={className} style={style} strokeLinejoin="round" strokeDasharray={dash}>
      {block && <path d={front} />}
      {block && <path d={side} style={{ filter: "brightness(0.85)" }} />}
      <path d={top} />
    </g>
  );
};

/**
 * The shape as a little drawing: the image as a slab or a block, channels as
 * tinted layers behind it, time as frames trailing it, what is ruled out
 * struck through under it. Nothing exact: it says what the filter asks for.
 */
export const AxisSchematic = ({ shape, className }: { shape: AxisShape; className?: string }) => {
  const s = schematicOf(shape);
  const block = s.space >= 3;
  const x = 46;
  const y = block ? 78 : 64;
  return (
    <div className={cn("grid gap-1", className)}>
      <svg viewBox="0 0 200 96" className="h-24 w-full" role="img" aria-label={shapeSentence(shape)}>
        {/* Time: earlier frames trailing to the left, fading. */}
        {Array.from({ length: Math.max(0, s.frames - 1) }, (_, i) => s.frames - 1 - i).map((step) => (
          <Solid
            key={`t${step}`}
            x={x - 26 * step}
            y={y}
            block={block}
            className="fill-muted stroke-muted-foreground"
            style={{ opacity: 0.25 + 0.2 / step, strokeWidth: 1 }}
          />
        ))}
        {/* Channels: layers behind, each in its tint. */}
        {Array.from({ length: Math.max(0, s.channels - 1) }, (_, i) => s.channels - 1 - i).map((step) => (
          <Solid
            key={`c${step}`}
            x={x + 5 * step}
            y={y - 5 * step}
            block={block}
            style={{ fill: CHANNEL_TINTS[step % CHANNEL_TINTS.length], fillOpacity: 0.35, stroke: CHANNEL_TINTS[step % CHANNEL_TINTS.length], strokeWidth: 1 }}
          />
        ))}
        <Solid
          x={x}
          y={y}
          block={block}
          dashed={s.spaceOpen}
          className={s.spaceOpen ? "fill-transparent stroke-muted-foreground" : "fill-primary/25 stroke-primary"}
          style={{ strokeWidth: 1.25, ...(s.channels > 0 ? { fill: CHANNEL_TINTS[0], fillOpacity: 0.45, stroke: CHANNEL_TINTS[0] } : {}) }}
        />
        {/* Axis letters along the edges. */}
        <g className="fill-muted-foreground text-[8px]" style={{ fontFamily: "ui-monospace, monospace" }}>
          <text x={x + 24} y={y + 10}>x</text>
          <text x={x + 58} y={y - (block ? 30 : 4)}>y</text>
          {block && <text x={x - 9} y={y - 10}>z</text>}
          {s.frames > 0 && (
            <text x={x - 26 * (s.frames - 1)} y={y + 10}>
              t →
            </text>
          )}
          {s.channels > 0 && (
            <text x={x + 5 * (s.channels - 1) + 20} y={y - (block ? 26 : 0) - 18 - 5 * (s.channels - 1) - 3}>
              c
            </text>
          )}
          {s.spaceSize && (
            <text x={x + 84} y={y + 2}>
              ≥{s.spaceSize} px
            </text>
          )}
        </g>
      </svg>
      {(s.none.length > 0 || s.others.length > 0) && (
        <div className="flex flex-wrap justify-center gap-1.5 text-[10px]">
          {s.others.map((type) => (
            <span key={type} className="rounded-full border px-1.5 py-0.5 text-muted-foreground">
              + {TYPE_WORD[type]?.short ?? type.toLowerCase()}
            </span>
          ))}
          {s.none.map((type) => (
            <span key={type} className="rounded-full border border-dashed px-1.5 py-0.5 text-muted-foreground line-through">
              {TYPE_WORD[type]?.short ?? type.toLowerCase()}
            </span>
          ))}
        </div>
      )}
    </div>
  );
};

type Mode = "any" | "none" | "gte" | "exact";

const modeOf = (count: AxisCount | undefined): Mode => (!count ? "any" : count.op);

/** One axis type: how many such axes, and how large each is. */
const AxisRow = ({ shape, type, onChange, removable }: { shape: AxisShape; type: AxisType; onChange: (next: AxisShape) => void; removable?: boolean }) => {
  const rule = shape.find((entry) => entry.type === type);
  const mode = modeOf(rule?.count);
  const n = rule && rule.count.op !== "none" ? rule.count.n : type === AxisType.Space ? 2 : 1;
  const words = TYPE_WORD[type];
  const set = (next: Mode, count = n, minSize = rule?.minSize) =>
    onChange(
      setRule(
        shape,
        type,
        next === "any" ? null : next === "none" ? { count: { op: "none" } } : { count: { op: next, n: Math.max(next === "exact" ? 0 : 1, count) }, ...(minSize ? { minSize } : {}) },
      ),
    );
  const segment = "h-7 px-2 text-xs font-normal data-[state=on]:bg-primary/10 data-[state=on]:text-foreground";
  return (
    <div className="grid gap-1.5 rounded-md border border-border/60 p-2">
      <div className="flex items-center gap-2">
        <span className="text-xs font-medium capitalize">{words?.short ?? type.toLowerCase()}</span>
        <ToggleGroup type="single" size="sm" variant="outline" value={mode} onValueChange={(next) => next && set(next as Mode)} className="ml-auto">
          <ToggleGroupItem value="any" className={segment}>
            Any
          </ToggleGroupItem>
          <ToggleGroupItem value="gte" className={segment}>
            At least
          </ToggleGroupItem>
          <ToggleGroupItem value="exact" className={segment}>
            Exactly
          </ToggleGroupItem>
          <ToggleGroupItem value="none" className={segment}>
            None
          </ToggleGroupItem>
        </ToggleGroup>
        {removable && (
          <Button variant="ghost" size="icon" className="size-6" aria-label={`Drop the ${words?.short ?? type} rule`} onClick={() => set("any")}>
            <X className="size-3" />
          </Button>
        )}
      </div>
      {(mode === "gte" || mode === "exact") && (
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Input
            type="number"
            min={mode === "exact" ? 0 : 1}
            value={n}
            onChange={(event) => set(mode, Number(event.target.value) || 0)}
            className="h-7 w-14 text-xs"
            aria-label={`How many ${words?.many ?? "axes"}`}
          />
          <span>{n === 1 ? words?.one : words?.many}, each</span>
          <span>≥</span>
          <Input
            type="number"
            min={1}
            placeholder="any"
            value={rule?.minSize ?? ""}
            onChange={(event) => set(mode, n, Number(event.target.value) || undefined)}
            className="h-7 w-20 text-xs"
            aria-label={`At least how many ${SIZE_UNIT[type] ?? "positions"}`}
          />
          <span>{SIZE_UNIT[type] ?? "positions"}</span>
        </div>
      )}
    </div>
  );
};

/**
 * What shape the data has, built from its axes: a few presets (2D image,
 * Z-stack, multichannel, time-lapse), then one rule per axis type (how many
 * such axes, how large each), drawn as a small schematic of the dataset it
 * describes. `value` and `onChange` speak `AxisShape`; `axisConstraints` turns
 * it into the server's `axes` filter.
 */
export const AxisFilter = ({ value, onChange }: { value: AxisShape; onChange: (next: AxisShape) => void }) => {
  const [more, setMore] = useState(false);
  const extra = SHAPE_TYPES.filter((type) => !MAIN_TYPES.includes(type));
  const shown = [...MAIN_TYPES, ...extra.filter((type) => more || value.some((rule) => rule.type === type))];
  const hidden = extra.filter((type) => !shown.includes(type));
  const presetKey = SHAPE_PRESETS.find((preset) => JSON.stringify(preset.shape) === JSON.stringify(value))?.key;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <FilterTrigger active={value.length > 0} icon={Box} aria-label="Shape">
          <span className="max-w-52 truncate">{shapeLabel(value)}</span>
        </FilterTrigger>
      </PopoverTrigger>
      <PopoverContent align="start" className="grid w-[26rem] gap-3 p-3">
        <div className="rounded-lg bg-muted/40 p-2">
          <AxisSchematic shape={value} />
          <p className="text-center text-xs text-muted-foreground">{shapeSentence(value)}</p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {SHAPE_PRESETS.map((preset) => (
            <Button
              key={preset.key}
              variant="outline"
              size="sm"
              className={cn("h-7 rounded-full text-xs font-normal", presetKey === preset.key && "bg-primary/10 text-foreground")}
              onClick={() => onChange(preset.shape)}
            >
              {preset.label}
            </Button>
          ))}
        </div>
        <div className="grid gap-1.5">
          {shown.map((type) => (
            <AxisRow key={type} shape={value} type={type} onChange={onChange} removable={!MAIN_TYPES.includes(type)} />
          ))}
        </div>
        <div className="flex items-center justify-between">
          {hidden.length > 0 ? (
            <Button variant="ghost" size="sm" className="h-7 text-xs text-muted-foreground" onClick={() => setMore(true)}>
              <Plus className="mr-1 size-3" /> More axes
            </Button>
          ) : (
            <span />
          )}
          {value.length > 0 && (
            <Button variant="ghost" size="sm" className="h-7 text-xs text-muted-foreground" onClick={() => onChange([])}>
              <X className="mr-1 size-3" /> Any shape
            </Button>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
};
