import { Button } from "@/core/ui/button";
import { FilterPicker, FilterToggle } from "@/core/ui/filter-bar";
import { Popover, PopoverContent, PopoverTrigger } from "@/core/ui/popover";
import { cn } from "@/core/util/utils";
import { LineageNodeKind, Origin } from "@/mikro/api/graphql";
import { AppWindow, Boxes, ChevronRight, CornerDownRight, FunctionSquare, Plus, Trash2, UserRoundPen } from "lucide-react";
import { useState } from "react";
import { isOpenStep, ORIGIN_LABEL, PathStep, stepSummary, StepOptions } from "./derivedPath";

const ORIGINS = [Origin.Computed, Origin.Judged].map((value) => ({ value, label: ORIGIN_LABEL[value] }));

/** One step's pill, and what it asks, in a popover. */
const StepPill = ({
  index,
  step,
  options,
  onChange,
  onRemove,
  defaultOpen,
}: {
  index: number;
  step: PathStep;
  options: StepOptions;
  onChange: (next: PathStep) => void;
  onRemove: () => void;
  defaultOpen: boolean;
}) => {
  const [open, setOpen] = useState(defaultOpen);
  const kind = step.kinds?.[0] ?? null;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            "inline-flex h-8 max-w-[18rem] items-center gap-1.5 rounded-full border bg-background pl-1 pr-3 text-xs transition-colors hover:bg-accent",
            open && "border-primary",
          )}
          aria-label={`Step ${index + 1}: ${stepSummary(step, options)}`}
        >
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-[11px] font-semibold text-primary-foreground">
            {index + 1}
          </span>
          {step.direct && <CornerDownRight className="h-3 w-3 shrink-0 text-muted-foreground" aria-label="next hop only" />}
          <span className={cn("truncate", isOpenStep(step) && "text-muted-foreground")}>{stepSummary(step, options)}</span>
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80 p-3">
        <div className="flex flex-col gap-3">
          <div>
            <div className="text-sm font-medium">Step {index + 1}</div>
            <p className="text-xs text-muted-foreground">
              Something made from {index === 0 ? "the root" : `step ${index}'s match`} that is all of this. Leave a
              field open to ask nothing of it.
            </p>
          </div>
          <div className="flex flex-col gap-1.5">
            <FilterPicker
              icon={FunctionSquare}
              label="Function"
              defaultLabel="Any function"
              heading="Ran by a task of"
              value={step.action ?? null}
              options={options.actions}
              searchable={options.actions.length > 7}
              onChange={(action) => onChange({ ...step, action: action ?? undefined })}
            />
            <FilterPicker
              icon={AppWindow}
              label="App"
              defaultLabel="Any app"
              heading="Made with"
              value={step.app ?? null}
              options={options.apps}
              searchable={options.apps.length > 7}
              onChange={(app) => onChange({ ...step, app: app ?? undefined })}
            />
            <FilterPicker
              icon={Boxes}
              label="Kind"
              defaultLabel="Any kind"
              heading="Is a"
              value={kind}
              options={options.kinds}
              onChange={(next) => onChange({ ...step, kinds: next ? [next as LineageNodeKind] : undefined })}
            />
            <FilterPicker
              icon={UserRoundPen}
              label="Who says so"
              defaultLabel="Computed or judged"
              heading="By a function, or a person"
              value={step.origin ?? null}
              options={ORIGINS}
              onChange={(origin) => onChange({ ...step, origin: (origin as Origin | null) ?? undefined })}
            />
          </div>
          <FilterToggle
            pressed={step.direct ?? false}
            onPressedChange={(direct) => onChange({ ...step, direct: direct || undefined })}
            icon={CornerDownRight}
            title="Only the very next hop, rather than anything further down"
          >
            Next hop only
          </FilterToggle>
          <Button variant="ghost" size="sm" className="justify-start text-destructive" onClick={onRemove}>
            <Trash2 className="mr-2 h-3.5 w-3.5" /> Remove step
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
};

/**
 * The path, left to right: the root, then each step a pill that opens what
 * it asks, then "Add step". A new step opens at once, since an open step asks
 * nothing.
 */
export const PathEditor = ({
  rootName,
  steps,
  options,
  onChange,
}: {
  rootName: string;
  steps: PathStep[];
  options: StepOptions;
  onChange: (next: PathStep[]) => void;
}) => {
  // The step just added opens itself; the others wait to be clicked.
  const [added, setAdded] = useState<number | null>(null);
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="inline-flex h-8 max-w-[14rem] items-center rounded-full border border-dashed px-3 text-xs text-muted-foreground">
        <span className="truncate">From {rootName}</span>
      </span>
      {steps.map((step, index) => (
        <div key={index} className="flex items-center gap-1.5">
          <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
          <StepPill
            index={index}
            step={step}
            options={options}
            defaultOpen={added === index}
            onChange={(next) => onChange(steps.map((other, at) => (at === index ? next : other)))}
            onRemove={() => onChange(steps.filter((_, at) => at !== index))}
          />
        </div>
      ))}
      <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
      <Button
        variant="outline"
        size="sm"
        className="h-8 rounded-full"
        onClick={() => {
          setAdded(steps.length);
          onChange([...steps, {}]);
        }}
      >
        <Plus className="mr-1 h-3.5 w-3.5" /> {steps.length === 0 ? "Add a step" : "Step"}
      </Button>
    </div>
  );
};
