import { Tag, TriangleAlert, X } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "@/core/ui/button";
import { Checkbox } from "@/core/ui/checkbox";
import { Popover, PopoverContent, PopoverTrigger } from "@/core/ui/popover";
import { cn } from "@/core/util/utils";
import { LineageNodeKind, useMarkingSamplesQuery } from "@/mikro/api/graphql";
import { MarkingSearch } from "@/mikro/components/entity/MarkingSearch";
import { BarTooltip } from "../../../platform/layerui/BarTooltip";
import { useSceneStore } from "../../../platform/stores/sceneStore";
import { useViewerStore } from "../../../platform/stores/viewerStore";
import { pairLayerId } from "../hover/annotationActionTarget";
import { useRoiDrawingStore } from "../roiDrawingStore";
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
 * The annotate tools' marking target, in the tool bar: what every shape drawn
 * is said to be, a feature of a STRUCTURE inside the sample the scene's data
 * measures ("soma of Neuron 7"), or of one made by the first shape ("soma of a
 * new Neuron"). Nothing shows when the data is of no sample: there is nothing
 * to find structures in.
 */
export const MarkingPicker = () => {
  const dataset = useDataDataset();
  return dataset ? <MarkingPickerFor dataset={dataset} /> : null;
};

const MarkingPickerFor = ({ dataset }: { dataset: string }) => {
  const start = useMemo(() => ({ kind: LineageNodeKind.Dataset, id: dataset }), [dataset]);
  // The same query `MarkingSearch` asks (one cache entry): whether there is a sample at all.
  const { data } = useMarkingSamplesQuery({ variables: { start, up: 4 }, fetchPolicy: "cache-and-network" });
  const hasSample = useMemo(() => samplesOf(data?.subjects ?? []).length > 0, [data]);

  const target = useRoiDrawingStore((s) => s.markingTarget);
  const setTarget = useRoiDrawingStore((s) => s.setMarkingTarget);
  const within = useRoiDrawingStore((s) => s.markingWithin);
  const setWithin = useRoiDrawingStore((s) => s.setMarkingWithin);
  const tool = useRoiDrawingStore((s) => s.activeTool);
  const [open, setOpen] = useState(false);
  const [every, setEvery] = useState(false);

  if (!hasSample) return null;

  const kind = annotationKindOfTool(tool);
  const idle = !!target && !!kind && !marksDrawn(target, kind);

  const choose = (place: string) => {
    setWithin(place);
    // New ones go where the list is: the target follows the place.
    if (target?.type === "new") setTarget({ ...target, within: place });
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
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
          <PopoverTrigger asChild>
            <Button
              variant={target && !idle ? "default" : "outline"}
              size="xs"
              className={cn("h-7 gap-1.5", target ? "max-w-52 px-2" : "w-8 bg-background p-0", idle && "border-warning/60 text-warning")}
            >
              {idle ? <TriangleAlert className="h-3.5 w-3.5 shrink-0" /> : <Tag className="h-3.5 w-3.5 shrink-0" />}
              {target && <span className="truncate text-xs">{target.label}</span>}
            </Button>
          </PopoverTrigger>
        </BarTooltip>
        {target && (
          <BarTooltip label="Stop marking">
            <Button variant="ghost" size="xs" className="ml-0.5 h-7 w-6 p-0" aria-label="Stop marking" onClick={() => setTarget(null)}>
              <X className="h-3.5 w-3.5" />
            </Button>
          </BarTooltip>
        )}
      </div>
      <PopoverContent side="top" align="end" sideOffset={8} className="w-80 gap-0 p-0" onCloseAutoFocus={(event) => event.preventDefault()}>
        <MarkingSearch
          start={start}
          annotationKind={kind}
          within={within}
          onWithin={choose}
          onExisting={(option) => {
            setTarget({ type: "existing", entity: option.entity, feature: option.feature, label: option.label, offeredFor: kind });
            setOpen(false);
          }}
          onNew={(marking) => {
            setTarget({ type: "new", ...marking, every, offeredFor: kind });
            setOpen(false);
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
              A new one for every shape (counting), not one for all
            </label>
          }
        />
      </PopoverContent>
    </Popover>
  );
};
