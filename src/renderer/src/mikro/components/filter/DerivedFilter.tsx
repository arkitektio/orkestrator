import { Button } from "@/core/ui/button";
import { FilterTrigger } from "@/core/ui/filter-bar";
import { Popover, PopoverContent, PopoverTrigger } from "@/core/ui/popover";
import { parseAsString, useQueryState } from "@/core/util/hooks/use-search-param-state";
import { Waypoints } from "lucide-react";
import { useMemo, useState } from "react";
import { LineageNodeKind, type LineageStepInput, useLineageStepOptionsQuery } from "../../api/graphql";
import { parsePath, PathStep, serializePath, stepInputs, StepOptions, stepSummary } from "../lineage/derivedPath";
import { KIND_LABEL } from "../lineage/lineageGraph";
import { PathEditor } from "../lineage/PathEditor";

/** Every kind a step can ask: on the home page no one lineage says which are there. */
const KIND_OPTIONS = Object.values(LineageNodeKind).map((kind) => ({ value: kind, label: KIND_LABEL[kind] }));

const NO_OPTIONS: StepOptions = { apps: [], actions: [], kinds: KIND_OPTIONS };

/** The pill's text: "Derived", or the path in a few words. */
export const derivedPillLabel = (steps: PathStep[], options: StepOptions) =>
  steps.length === 0 ? "Derived" : steps.map((step) => stepSummary(step, options)).join(" → ");

const DerivedPill = ({ steps, onChange }: { steps: PathStep[]; onChange: (next: PathStep[]) => void }) => {
  const [open, setOpen] = useState(false);
  // Asked once someone looks, or a path from a link needs its names.
  const { data } = useLineageStepOptionsQuery({ skip: !open && steps.length === 0, fetchPolicy: "cache-first" });
  const options = useMemo<StepOptions>(
    () =>
      data
        ? {
            apps: data.lineageStepOptions.apps.map((app) => ({ value: app.identifier, label: app.identifier })),
            actions: data.lineageStepOptions.actions.map((action) => ({
              value: action.hash,
              label: action.name || action.hash,
            })),
            kinds: KIND_OPTIONS,
          }
        : NO_OPTIONS,
    [data],
  );
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <FilterTrigger active={steps.length > 0} icon={Waypoints} aria-label="Filter by what was derived" className="max-w-[22rem]">
          <span className="truncate">{derivedPillLabel(steps, options)}</span>
        </FilterTrigger>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[36rem] max-w-[calc(100vw-2rem)] p-3">
        <div className="flex flex-col gap-3">
          <div>
            <div className="text-sm font-medium">Derived data</div>
            <p className="text-xs text-muted-foreground">
              Only the data something was made from along these steps, in order. A step may lie any number of hops
              below the one before it, unless it says &ldquo;next hop only&rdquo;.
            </p>
          </div>
          <PathEditor rootName="each root" steps={steps} options={options} onChange={onChange} />
          {steps.length > 0 && (
            <Button variant="ghost" size="sm" className="self-start" onClick={() => onChange([])}>
              Reset path
            </Button>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
};

/**
 * The home page's Derived pill: a path of steps (URL key `derived`), and the
 * roots something was made from along it (`RootFilter.derived`). The same
 * steps the derived page of one root asks.
 */
export const useDerivedFilter = () => {
  const [raw, setRaw] = useQueryState("derived", parseAsString);
  const steps = useMemo(() => parsePath(raw), [raw]);
  const derived = useMemo<LineageStepInput[] | undefined>(
    () => (steps.length > 0 ? stepInputs(steps) : undefined),
    [steps],
  );
  const set = (next: PathStep[]) => void setRaw(serializePath(next));
  return {
    steps,
    derived,
    active: steps.length > 0,
    clear: () => void setRaw(null),
    pill: <DerivedPill steps={steps} onChange={set} />,
  };
};
