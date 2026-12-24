import { useDeferredValue, useMemo, useState } from "react";
import { Braces, X } from "lucide-react";
import { Button } from "@/core/ui/button";
import { CopyButton } from "@/core/ui/copy-button";
import { Popover, PopoverContent, PopoverTrigger } from "@/core/ui/popover";
import { cn } from "@/core/util/utils";
import type { InView } from "@/mikro/lib/recording/inView";
import type { RecordedLike } from "@/mikro/lib/recording/recordingAt";
import { useRecordingAt } from "@/mikro/lib/recording/useRecording";
import { RecordingCode } from "./RecordingCode";
import { askedAt, codeText, recordingCode, viewText } from "./codeLines";

/** One thing to read a recording at: a probed pixel, or all that is on screen. */
export type PlanView = { id: string; name: string; color?: string; view: InView };

/**
 * A recording as code, against one of these views: the first, unless another is
 * asked for. Which one that is stays asked for while it is there.
 */
export const RecordingPlan = ({
  dataset,
  views,
  onClose,
}: {
  dataset: RecordedLike;
  views: readonly PlanView[];
  onClose?: () => void;
}) => {
  const [asked, setAsked] = useState<string | null>(null);
  const shown = views.find(({ id }) => id === asked) ?? views[0];
  // The picture moves faster than anyone reads.
  const view = useDeferredValue(shown.view);
  const positions = useMemo(() => askedAt(view), [view]);
  const answers = useRecordingAt(dataset, positions);
  const lines = useMemo(() => recordingCode(dataset, view, answers.flat()), [dataset, view, answers]);

  return (
    <div className="flex min-h-0 min-w-0 flex-col text-xs">
      <div className="flex items-center gap-1 border-b px-3 py-1.5">
        <span className="mr-1 shrink-0 font-medium">Recording</span>
        {views.length > 1 &&
          views.map(({ id, name, color }) => (
            <button
              key={id}
              type="button"
              aria-pressed={id === shown.id}
              onClick={() => setAsked(id)}
              className={cn(
                "inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-muted-foreground hover:text-foreground",
                id === shown.id && "bg-muted text-foreground",
              )}
            >
              {color && <span className="size-1.5 rounded-full" style={{ backgroundColor: color }} />}
              {name}
            </button>
          ))}
        <span className="min-w-0 flex-1 truncate text-right font-mono text-[10px] text-muted-foreground">
          {viewText(view) || "all of it"}
        </span>
        <CopyButton value={() => codeText(lines)} title="Copy the recording" />
        {onClose && (
          <Button type="button" variant="ghost" size="icon" className="size-6 shrink-0" aria-label="Close the recording" onClick={onClose}>
            <X className="size-3.5" />
          </Button>
        )}
      </div>
      <div className="min-h-0 flex-1 overflow-auto">
        <RecordingCode lines={lines} />
      </div>
    </div>
  );
};

/** What the popover a plan is shown in looks like, wherever it is opened. */
export const PLAN_POPOVER = "max-h-[min(40rem,80vh)] w-[min(40rem,calc(100vw-2rem))] overflow-hidden p-0";

export const PlanButton = ({ className, ...props }: React.ComponentProps<"button">) => (
  <button
    type="button"
    title="Show the recording as code"
    aria-label="Show the recording as code"
    className={cn(
      "shrink-0 rounded p-0.5 text-foreground opacity-50 transition-opacity hover:opacity-100 focus-visible:opacity-100 aria-expanded:opacity-100",
      className,
    )}
    {...props}
  >
    <Braces className="size-3" />
  </button>
);

const ALL: readonly PlanView[] = [{ id: "all", name: "All", view: {} }];

/** The plan of a whole dataset, where nothing of it is looked at in particular. */
export const WholePlan = ({ dataset }: { dataset: RecordedLike }) => (
  <Popover>
    <PopoverTrigger asChild>
      <Button type="button" variant="outline" size="sm" className="self-start">
        <Braces className="size-3.5" />
        Show as code
      </Button>
    </PopoverTrigger>
    <PopoverContent align="start" className={PLAN_POPOVER}>
      <RecordingPlan dataset={dataset} views={ALL} />
    </PopoverContent>
  </Popover>
);
