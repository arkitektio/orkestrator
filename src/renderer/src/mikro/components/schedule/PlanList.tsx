import { useDialog } from "@/core/dialogs/registry";
import { MikroPlannedEvent, MikroSetup } from "@/core/linkers";
import { cn } from "@/core/util/utils";
import { AlertTriangle } from "lucide-react";
import { type ListPlanFragment, PlanStatus } from "../../api/graphql";
import { Chip } from "../knowledge/parts";
import { NeedsSetupFlag, planWarningCount } from "./PlanWarnings";
import { rangeText } from "./scheduleTime";

export const PLAN_STATUS_LABEL: Record<PlanStatus, string> = {
  [PlanStatus.Planned]: "Planned",
  [PlanStatus.Done]: "Done",
  [PlanStatus.Skipped]: "Skipped",
  [PlanStatus.Cancelled]: "Cancelled",
};

/** What a plan is called: its own name, else its protocol's. */
export const planName = (plan: Pick<ListPlanFragment, "name" | "protocol">) => plan.name ?? plan.protocol?.name ?? "Plan";

/** A plan on one line: when, what, where, and what it warns of. */
export const PlanRow = ({ plan, showSetup = true, showDay = true }: { plan: ListPlanFragment; showSetup?: boolean; showDay?: boolean }) => {
  const { openDialog } = useDialog();
  const warnings = planWarningCount(plan);
  const closed = plan.status !== PlanStatus.Planned;
  return (
    <MikroPlannedEvent.Smart object={plan}>
      <div className={cn("flex min-w-0 items-center gap-2 px-3 py-1.5 text-sm", closed && "text-muted-foreground")}>
        <span className="w-36 shrink-0 font-mono text-xs tabular-nums text-muted-foreground">
          {showDay && `${new Date(plan.start).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })} `}
          {rangeText(plan.start, plan.end)}
        </span>
        <MikroPlannedEvent.DetailLink object={plan} className={cn("min-w-0 truncate font-medium hover:underline", closed && "line-through decoration-muted-foreground/50")}>
          {planName(plan)}
        </MikroPlannedEvent.DetailLink>
        {showSetup && plan.setup && (
          <MikroSetup.DetailLink object={plan.setup} className="truncate text-xs text-muted-foreground hover:underline">
            {plan.setup.name}
          </MikroSetup.DetailLink>
        )}
        {plan.needsSetup && <NeedsSetupFlag onClick={() => openDialog("planevent", { plan: plan.id }, { size: "large" })} />}
        {plan.overdue && <Chip className="border-destructive/30 text-destructive">Overdue</Chip>}
        {closed && <Chip>{PLAN_STATUS_LABEL[plan.status]}</Chip>}
        {warnings > 0 && (
          <span className="ml-auto flex shrink-0 items-center gap-1 text-xs text-amber-600 dark:text-amber-400" title="Clashes, blocks or outside its setup's hours">
            <AlertTriangle className="size-3.5" /> {warnings}
          </span>
        )}
      </div>
    </MikroPlannedEvent.Smart>
  );
};

/** Plans one under another; nothing when there are none. */
export const PlanList = ({ plans, showSetup }: { plans: readonly ListPlanFragment[]; showSetup?: boolean }) =>
  plans.length ? (
    <div className="divide-y divide-border/50">
      {plans.map((plan) => (
        <PlanRow key={plan.id} plan={plan} showSetup={showSetup} />
      ))}
    </div>
  ) : null;
