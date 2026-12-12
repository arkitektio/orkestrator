import { Tag, TriangleAlert, X } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "@/core/ui/button";
import { Checkbox } from "@/core/ui/checkbox";
import { cn } from "@/core/util/utils";
import { type AnnotationKind, LineageNodeKind, type LineageRootInput, useMarkingSamplesQuery } from "@/mikro/api/graphql";
import { MarkingSearch } from "@/mikro/components/entity/MarkingSearch";
import { BarTooltip } from "../../../platform/layerui/BarTooltip";
import { useSceneStore } from "../../../platform/stores/sceneStore";
import { useViewerStore } from "../../../platform/stores/viewerStore";
import { pairLayerId } from "../hover/annotationActionTarget";
import { type AnnotateTool, useRoiDrawingStore } from "../roiDrawingStore";
import { annotationKindOfTool, marksDrawn, samplesOf } from "./markingTarget";

/** The dataset under the scene's data layer: what the scene is an image of. */
const useDataDataset = (): string | null => {
  const dataLayerId = useViewerStore((s) => s.dataLayerId);
  return useSceneStore((s) => {
    const id = pairLayerId(null, dataLayerId, s.layers);
    return s.layers.find((layer) => layer.id === id)?.lens.dataset.id ?? null;
  });
};

/**
 * Where the annotate tools look for what a shape marks: the data under the
 * scene, as a lineage start. Null while the data is of no sample: there is
 * nothing to find structures in, so the tools draw without asking. Asks
 * nothing while `enabled` is false (the scene is not annotating).
 */
export const useMarkingStart = (enabled = true): LineageRootInput | null => {
  const dataset = useDataDataset();
  const start = useMemo(() => (dataset ? { kind: LineageNodeKind.Dataset, id: dataset } : null), [dataset]);
  // The same query `MarkingSearch` asks (one cache entry): whether there is a sample at all.
  const { data } = useMarkingSamplesQuery({
    variables: { start: start ?? { kind: LineageNodeKind.Dataset, id: "" }, up: 4 },
    skip: !start || !enabled,
    fetchPolicy: "cache-and-network",
  });
  const hasSample = useMemo(() => samplesOf(data?.subjects ?? []).length > 0, [data]);
  return enabled && hasSample ? start : null;
};

/** Whether picking this tool asks what its shapes mark: it draws a shape. */
export const asksMarking = (tool: AnnotateTool | null): boolean => annotationKindOfTool(tool) !== null;

const shapeWord = (kind: AnnotationKind): string => kind.toLowerCase().replace(/_/g, " ");

/**
 * What the shapes of a tool just picked mark, in a popover over that tool:
 * the features of the structures in the specimen under the image a shape of
 * its kind can be ("soma of Neuron 7", "soma of a new Neuron"). With nothing
 * in the specimen, it offers to add a structure to it first. "Just draw"
 * leaves the shapes unmarked.
 */
export const ToolMarkingContent = ({
  start,
  tool,
  onDone,
}: {
  start: LineageRootInput;
  tool: AnnotateTool;
  onDone: () => void;
}) => {
  const kind = annotationKindOfTool(tool);
  const target = useRoiDrawingStore((s) => s.markingTarget);
  const setTarget = useRoiDrawingStore((s) => s.setMarkingTarget);
  const within = useRoiDrawingStore((s) => s.markingWithin);
  const setWithin = useRoiDrawingStore((s) => s.setMarkingWithin);
  const [every, setEvery] = useState(target?.type === "new" && target.every);

  const current = target && kind && marksDrawn(target, kind) ? target : null;
  const shape = kind ? shapeWord(kind) : "shape";

  const choose = (place: string) => {
    setWithin(place);
    // New ones go where the list is: the target follows the place.
    if (target?.type === "new") setTarget({ ...target, within: place });
  };

  return (
    <div className="grid">
      <div className="flex items-center gap-2 border-b px-3 py-1.5">
        <span className="min-w-0 flex-1 truncate text-xs font-medium">
          {current ? `Each ${shape} marks ${current.label}` : `What does each ${shape} mark?`}
        </span>
        <Button
          variant="ghost"
          size="xs"
          className="h-6 shrink-0 px-2 text-xs text-muted-foreground"
          onClick={() => {
            setTarget(null);
            onDone();
          }}
        >
          Just draw
        </Button>
      </div>
      <MarkingSearch
        start={start}
        annotationKind={kind}
        within={within}
        onWithin={choose}
        onLeave={onDone}
        onExisting={(option) => {
          setTarget({ type: "existing", entity: option.entity, feature: option.feature, label: option.label, offeredFor: kind });
          onDone();
        }}
        onNew={(marking) => {
          setTarget({ type: "new", ...marking, every, offeredFor: kind });
          onDone();
        }}
        footer={
          <label className="flex items-center gap-2 border-t px-3 py-2 text-xs text-muted-foreground">
            <Checkbox
              checked={every}
              onCheckedChange={(checked) => {
                setEvery(checked === true);
                if (target?.type === "new") setTarget({ ...target, every: checked === true });
              }}
            />
            A new one for every {shape} (counting), not one for all
          </label>
        }
      />
    </div>
  );
};

/**
 * What the armed tool's shapes are marked as, beside the tools: "soma of
 * Neuron 7", with a cross to stop. A click opens the tool's popover again.
 * With nothing picked, a quiet tag button does the same. Warns when the target
 * was picked for another shape: those shapes are drawn but not marked.
 */
export const MarkingChip = ({ onOpen }: { onOpen: (() => void) | null }) => {
  const target = useRoiDrawingStore((s) => s.markingTarget);
  const setTarget = useRoiDrawingStore((s) => s.setMarkingTarget);
  const tool = useRoiDrawingStore((s) => s.activeTool);
  const kind = annotationKindOfTool(tool);
  const idle = !!target && !!kind && !marksDrawn(target, kind);

  if (!target && !onOpen) return null;

  return (
    <div className="flex items-center">
      <BarTooltip
        label={
          !target
            ? "Mark what you draw: say which structure each shape is"
            : idle
              ? `Picked for a ${target.offeredFor?.toLowerCase()}: shapes of this tool are drawn, not marked`
              : `Each shape is marked as ${target.label}`
        }
      >
        <Button
          variant={target && !idle ? "default" : "outline"}
          size="xs"
          disabled={!onOpen}
          onClick={() => onOpen?.()}
          className={cn(
            "h-7 gap-1.5 disabled:opacity-100",
            target ? "max-w-52 px-2" : "w-8 bg-background p-0",
            idle && "border-warning/60 text-warning",
          )}
        >
          {idle ? <TriangleAlert className="h-3.5 w-3.5 shrink-0" /> : <Tag className="h-3.5 w-3.5 shrink-0" />}
          {target && <span className="truncate text-xs">{target.label}</span>}
        </Button>
      </BarTooltip>
      {target && (
        <BarTooltip label="Stop marking">
          <Button variant="ghost" size="xs" className="ml-0.5 h-7 w-6 p-0" aria-label="Stop marking" onClick={() => setTarget(null)}>
            <X className="h-3.5 w-3.5" />
          </Button>
        </BarTooltip>
      )}
    </div>
  );
};
