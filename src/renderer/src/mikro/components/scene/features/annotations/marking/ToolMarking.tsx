import { Plus, Search, Tag, TriangleAlert, X } from "lucide-react";
import { useMemo, useState } from "react";
import { useHasRoles } from "@/core/connection/roles";
import { DialogDismissedError } from "@/core/dialogs/DialogProvider";
import { useDialog } from "@/core/dialogs/registry";
import { reportError } from "@/core/notify";
import { Button } from "@/core/ui/button";
import { Checkbox } from "@/core/ui/checkbox";
import { cn } from "@/core/util/utils";
import {
  type AnnotationKind,
  LineageNodeKind,
  type LineageRootInput,
  useMarkingSamplesQuery,
} from "@/mikro/api/graphql";
import { CURATOR_ROLES } from "@/mikro/components/entity/features";
import type { PickedMarking } from "@/mikro/forms/entity/CreateMarkingFeatureForm";
import { MarkingSearch } from "@/mikro/components/entity/MarkingSearch";
import { BarTooltip } from "../../../platform/layerui/BarTooltip";
import { useSceneStore } from "../../../platform/stores/sceneStore";
import { useViewerStore } from "../../../platform/stores/viewerStore";
import { pairLayerId } from "../hover/annotationActionTarget";
import { type AnnotateTool, useRoiDrawingStore } from "../roiDrawingStore";
import {
  annotationKindOfTool,
  markingKey,
  markingPill,
  marksDrawn,
  samplesOf,
  scopesOf,
  type MarkingTarget,
} from "./markingTarget";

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
 * What the shapes of a tool just picked mark, in a small popover over that tool: pills,
 * `feature | structure`, for what is marked now and what was picked lately, and "Just
 * draw". The magnifier unfolds the whole list (`MarkingSearch`: the features of the
 * structures in the specimen under the image a shape of its kind can be, searched by
 * feature and structure alike). The plus makes a new feature, of a structure found or
 * made in the specimen (`createmarkingfeature`; curators, grayed out for anyone else).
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
  const recent = useRoiDrawingStore((s) => s.recentMarkings);
  const setTarget = useRoiDrawingStore((s) => s.setMarkingTarget);
  const within = useRoiDrawingStore((s) => s.markingWithin);
  const setWithin = useRoiDrawingStore((s) => s.setMarkingWithin);
  const [every, setEvery] = useState(target?.type === "new" && target.every);
  const [open, setOpen] = useState(false);
  const curator = useHasRoles(CURATOR_ROLES);
  const { awaitDialog } = useDialog();
  // The specimen new features go into (the same ask the list makes: one cache entry).
  const samples = useMarkingSamplesQuery({ variables: { start, up: 4 }, fetchPolicy: "cache-first" });
  const sample = useMemo(() => {
    const all = samplesOf(samples.data?.subjects ?? []);
    return all.find((candidate) => scopesOf(candidate).some((scope) => scope.id === within)) ?? (all.length === 1 ? all[0] : null);
  }, [samples.data, within]);

  const current = target && kind && marksDrawn(target, kind) ? target : null;
  const shape = kind ? shapeWord(kind) : "shape";
  // What this tool's shapes can be marked as again: the current one first, then the recent.
  const pills = useMemo(() => {
    const fitting = recent.filter((candidate) => !kind || marksDrawn(candidate, kind));
    const currentKey = current ? markingKey(current) : null;
    return current ? [current, ...fitting.filter((candidate) => markingKey(candidate) !== currentKey)] : fitting;
  }, [recent, current, kind]);

  const choose = (place: string) => {
    setWithin(place);
    // New ones go where the list is: the target follows the place.
    if (target?.type === "new") setTarget({ ...target, within: place });
  };
  const pick = (next: MarkingTarget | null) => {
    setTarget(next);
    onDone();
  };
  /** "+": a new feature, of a structure found or made in the specimen (`createmarkingfeature`). */
  const createFeature = () => {
    if (!sample) return;
    onDone();
    awaitDialog<PickedMarking, "createmarkingfeature">("createmarkingfeature", { specimen: sample, annotationKind: kind }, { size: "medium" })
      .then((picked) =>
        setTarget(
          picked.type === "existing"
            ? { type: "existing", entity: picked.entity, feature: picked.feature, label: picked.label, offeredFor: kind }
            : { ...picked, every, offeredFor: kind },
        ),
      )
      .catch((error) => {
        if (!(error instanceof DialogDismissedError)) reportError(error, "Couldn't mark it");
      });
  };

  return (
    <div className="grid">
      <div className="flex items-start gap-1 p-1.5">
        <Button
          variant={open ? "secondary" : "ghost"}
          size="icon-xs"
          className="mt-px shrink-0"
          aria-label={`Find what each ${shape} marks`}
          title={`Find what each ${shape} marks`}
          aria-pressed={open}
          onClick={() => setOpen(!open)}
        >
          <Search />
        </Button>
        <div className="flex min-w-0 max-w-72 flex-wrap gap-1">
          {pills.map((candidate) => {
            const { feature, thing } = markingPill(candidate);
            const selected = candidate === current;
            return (
              <button
                key={markingKey(candidate)}
                type="button"
                title={candidate.label}
                onClick={() => pick(selected ? candidate : { ...candidate, offeredFor: kind })}
                className={cn(
                  "flex h-6 max-w-full items-center gap-1 rounded-full border px-2 text-xs",
                  selected ? "border-primary bg-primary text-primary-foreground" : "bg-background hover:bg-muted",
                )}
              >
                <span className={cn("truncate", selected ? "opacity-80" : "text-muted-foreground")}>{feature}</span>
                <span className="opacity-40">|</span>
                <span className="truncate font-medium">{thing}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => pick(null)}
            className={cn(
              "h-6 rounded-full border px-2 text-xs",
              !current ? "border-primary bg-primary text-primary-foreground" : "bg-background text-muted-foreground hover:bg-muted",
            )}
          >
            Just draw
          </button>
        </div>
        <Button
          variant="ghost"
          size="icon-xs"
          className="mt-px shrink-0 disabled:pointer-events-auto"
          disabled={!curator || !sample}
          aria-label="New feature"
          title={
            !curator
              ? "A curator makes new features"
              : sample
                ? `A new feature, of a structure in ${sample.name}`
                : "Pick the sample first, in the full list (the magnifier)"
          }
          onClick={() => curator && createFeature()}
        >
          <Plus />
        </Button>
      </div>
      {open && (
        <div className="w-80 border-t">
          <MarkingSearch
            start={start}
            annotationKind={kind}
            within={within}
            onWithin={choose}
            onLeave={onDone}
            onExisting={(option) =>
              pick({ type: "existing", entity: option.entity, feature: option.feature, label: option.label, offeredFor: kind })
            }
            onNew={(marking) => pick({ type: "new", ...marking, every, offeredFor: kind })}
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
      )}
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
