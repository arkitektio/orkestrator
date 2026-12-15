import { MikroEvent, MikroPlannedEvent } from "@/core/linkers";
import { cn } from "@/core/util/utils";
import { AlertTriangle, CalendarX2, Check, Microscope } from "lucide-react";
import { type GetCalendarEventsQuery, type ListPlanFragment, PlanStatus } from "../../api/graphql";
import { PLAN_STATUS_LABEL, planName } from "./PlanList";
import { NeedsSetupFlag, planWarningCount } from "./PlanWarnings";
import { MINUTE_MS, type Span, rangeText, timeText } from "./scheduleTime";

export type CalendarEvent = GetCalendarEventsQuery["events"][number];

/** One thing on the calendar: a plan, or an event that was recorded. */
export type CalendarItem = { kind: "plan"; key: string; span: Span; plan: ListPlanFragment } | { kind: "event"; key: string; span: Span; event: CalendarEvent };

/** How long a thing without an end is drawn. */
const UNSAID_MINUTES = { plan: 60, event: 30 };

/**
 * What the calendar shows, soonest first. A plan done is its event: shown
 * once, as what was done. `toBook` leaves the events out: the plans are
 * narrowed by the query (`needsSetup`), and again here so the answer before
 * the toggle does not show while the narrowed one loads.
 */
export const calendarItems = (plans: readonly ListPlanFragment[], events: readonly CalendarEvent[], toBook: boolean): CalendarItem[] => {
  const spanFrom = (start: string, end: string | null | undefined, kind: "plan" | "event"): Span => {
    const from = Date.parse(start);
    const to = end ? Date.parse(end) : NaN;
    return { start: from, end: to > from ? to : from + UNSAID_MINUTES[kind] * MINUTE_MS };
  };
  return [
    ...plans
      .filter((plan) => !(plan.status === PlanStatus.Done && plan.event))
      .filter((plan) => !toBook || plan.needsSetup)
      .map((plan): CalendarItem => ({ kind: "plan", key: `plan-${plan.id}`, span: spanFrom(plan.start, plan.end, "plan"), plan })),
    ...(toBook
      ? []
      : events.filter((event) => event.start).map((event): CalendarItem => ({ kind: "event", key: `event-${event.id}`, span: spanFrom(event.start!, event.end, "event"), event }))),
  ].sort((a, b) => a.span.start - b.span.start);
};

const planLook = (plan: ListPlanFragment) => {
  const closed = plan.status !== PlanStatus.Planned;
  return cn(
    "border-l-2",
    closed
      ? "border-muted-foreground/40 bg-muted/40 text-muted-foreground"
      : plan.needsSetup
        ? "border-amber-500 bg-amber-500/10 outline outline-1 -outline-offset-1 outline-dashed outline-amber-500/50"
        : "border-primary bg-primary/10",
  );
};

const EVENT_LOOK = "border-l-2 border-muted-foreground/40 bg-muted/60 text-muted-foreground";

/**
 * A thing as a block on the time axis: its name first, then its time and
 * setup as far as its height allows. `tall` says whether there is room for
 * the "To book a setup" flag.
 */
export const ItemBlock = ({ item, tall, onBook }: { item: CalendarItem; tall: boolean; onBook: (plan: ListPlanFragment) => void }) => {
  const body = "flex h-full flex-col overflow-hidden rounded-[5px] px-1.5 py-0.5 text-[0.7rem] leading-tight transition-colors hover:brightness-95 dark:hover:brightness-125";
  if (item.kind === "event") {
    const { event } = item;
    return (
      <MikroEvent.Smart object={event} className="h-full">
        <MikroEvent.DetailLink object={event} className={cn(body, EVENT_LOOK)}>
          <span className="flex items-center gap-1 truncate text-foreground/80">
            <Check className="size-3 shrink-0" /> {event.name ?? event.protocol?.name ?? "Event"}
          </span>
          <span className="truncate font-mono tabular-nums">{rangeText(item.span.start, event.end ? item.span.end : null)}</span>
          {event.setup && (
            <span className="flex items-center gap-1 truncate">
              <Microscope className="size-3 shrink-0" /> {event.setup.name}
            </span>
          )}
        </MikroEvent.DetailLink>
      </MikroEvent.Smart>
    );
  }
  const { plan } = item;
  const closed = plan.status !== PlanStatus.Planned;
  const warnings = closed ? 0 : planWarningCount(plan);
  return (
    <MikroPlannedEvent.Smart object={plan} className="h-full">
      <MikroPlannedEvent.DetailLink object={plan} className={cn(body, planLook(plan))}>
        <span className="flex items-center gap-1">
          <span className={cn("truncate font-medium", closed && "line-through decoration-muted-foreground/50")}>{planName(plan)}</span>
          {warnings > 0 && (
            <span className="ml-auto flex shrink-0 items-center gap-0.5 text-amber-600 dark:text-amber-400" title="Clashes, blocks or outside its setup's hours">
              <AlertTriangle className="size-3" /> {warnings}
            </span>
          )}
        </span>
        <span className="truncate font-mono tabular-nums text-muted-foreground">
          {rangeText(item.span.start, item.span.end)}
          {closed && ` · ${PLAN_STATUS_LABEL[plan.status]}`}
        </span>
        {plan.setup && (
          <span className="flex items-center gap-1 truncate text-muted-foreground">
            <Microscope className="size-3 shrink-0" /> {plan.setup.name}
          </span>
        )}
        {plan.needsSetup && tall && <NeedsSetupFlag className="mt-0.5 self-start" onClick={() => onBook(plan)} />}
      </MikroPlannedEvent.DetailLink>
    </MikroPlannedEvent.Smart>
  );
};

/** A thing as one line in a month's day: a mark, its start and its name. */
export const ItemLine = ({ item, onBook }: { item: CalendarItem; onBook: (plan: ListPlanFragment) => void }) => {
  const line = "flex w-full min-w-0 items-center gap-1 rounded px-1 py-px text-[0.7rem] leading-snug transition-colors hover:bg-muted";
  if (item.kind === "event") {
    const { event } = item;
    return (
      <MikroEvent.Smart object={event}>
        <MikroEvent.DetailLink object={event} className={cn(line, "text-muted-foreground")}>
          <Check className="size-3 shrink-0" />
          <span className="shrink-0 font-mono tabular-nums">{timeText(item.span.start)}</span>
          <span className="truncate">{event.name ?? event.protocol?.name ?? "Event"}</span>
        </MikroEvent.DetailLink>
      </MikroEvent.Smart>
    );
  }
  const { plan } = item;
  const closed = plan.status !== PlanStatus.Planned;
  return (
    <MikroPlannedEvent.Smart object={plan}>
      <MikroPlannedEvent.DetailLink object={plan} className={cn(line, closed && "text-muted-foreground")}>
        <span className={cn("size-2 shrink-0 rounded-full", closed ? "bg-muted-foreground/40" : plan.needsSetup ? "border border-dashed border-amber-500" : "bg-primary")} />
        <span className="shrink-0 font-mono tabular-nums text-muted-foreground">{timeText(item.span.start)}</span>
        <span className={cn("truncate", closed && "line-through decoration-muted-foreground/50")}>{planName(plan)}</span>
        {plan.needsSetup && (
          <button
            type="button"
            title="To book a setup"
            className="ml-auto shrink-0 rounded text-amber-600 hover:text-amber-500 dark:text-amber-400"
            onClick={(event) => {
              event.stopPropagation();
              event.preventDefault();
              onBook(plan);
            }}
          >
            <CalendarX2 className="size-3" />
          </button>
        )}
      </MikroPlannedEvent.DetailLink>
    </MikroPlannedEvent.Smart>
  );
};
