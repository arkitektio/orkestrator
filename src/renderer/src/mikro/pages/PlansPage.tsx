import { useDialog } from "@/core/dialogs/registry";
import { QueryError } from "@/core/layout/fallbacks/ErrorPage";
import { MikroPlannedEvent } from "@/core/linkers";
import { Button } from "@/core/ui/button";
import { FilterClear, FilterPicker, FilterToggle } from "@/core/ui/filter-bar";
import { PageAction } from "@/core/ui/page-action";
import { parseAsBoolean, parseAsStringLiteral, useQueryState } from "@/core/util/hooks/use-search-param-state";
import { cn } from "@/core/util/utils";
import { CalendarDays, CalendarPlus, CalendarX2, Clock, Microscope, Tag } from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { type ListPlanFragment, Ordering, type PlannedEventFilter, PlanStatus, useGetPlannedEventsQuery, useGetSetupsQuery } from "../api/graphql";
import { useUrlPick } from "../components/knowledge/filters";
import { ProjectPicker, ProtocolPicker } from "../components/knowledge/pickers";
import { PLAN_STATUS_LABEL, PlanRow } from "../components/schedule/PlanList";
import { addDays, sameDay, startOfDay } from "../components/schedule/scheduleTime";
import { MIKRO_HELP } from "../help";

const PAGE = 50;

const WHEN = ["upcoming", "overdue", "past", "all"] as const;
type When = (typeof WHEN)[number];
const WHEN_LABEL: Record<When, string> = { upcoming: "Upcoming", overdue: "Overdue", past: "Past", all: "Any time" };

/** `Today`, `Tomorrow`, `Yesterday`, else `Tuesday, 15 December` (with the year when it is not this one). */
const dayText = (day: Date, today: Date) => {
  if (sameDay(day, today)) return "Today";
  if (sameDay(day, addDays(today, 1))) return "Tomorrow";
  if (sameDay(day, addDays(today, -1))) return "Yesterday";
  return day.toLocaleDateString(undefined, {
    weekday: "long",
    day: "numeric",
    month: "long",
    ...(day.getFullYear() !== today.getFullYear() ? { year: "numeric" } : {}),
  });
};

/** Plans in a row each, under the day they start on, in the order given. */
const byDay = (plans: readonly ListPlanFragment[]) => {
  const days: { day: Date; plans: ListPlanFragment[] }[] = [];
  for (const plan of plans) {
    const day = startOfDay(new Date(plan.start));
    const last = days[days.length - 1];
    if (last && sameDay(last.day, day)) last.plans.push(plan);
    else days.push({ day, plans: [plan] });
  }
  return days;
};

/**
 * Every plan as a list, day by day: what is coming up (soonest first), what is
 * overdue, or what is past (latest first). The calendar shows the same plans
 * laid out in time.
 */
const Page = () => {
  const { openDialog } = useDialog();
  const [when, setWhen] = useQueryState("when", parseAsStringLiteral(WHEN).withDefault("upcoming"));
  const status = useUrlPick("status");
  const protocol = useUrlPick("protocol");
  const setup = useUrlPick("setup");
  const project = useUrlPick("project");
  const [toBook, setToBook] = useQueryState("tobook", parseAsBoolean.withDefault(false));
  const [limit, setLimit] = useState(PAGE);
  // "Now" for this visit: a list that moved under the reader each minute would jump.
  const [now] = useState(() => new Date());

  const setups = useGetSetupsQuery({ variables: { ordering: [{ name: Ordering.Asc }], pagination: { limit: 500 } }, fetchPolicy: "cache-first" });

  const filters: PlannedEventFilter = useMemo(
    () => ({
      ...(when === "upcoming" ? { from_: now.toISOString() } : {}),
      ...(when === "past" ? { to: now.toISOString() } : {}),
      ...(when === "overdue" ? { overdue: true } : {}),
      ...(status.value ? { status: [status.value as PlanStatus] } : {}),
      ...(protocol.value ? { protocols: [protocol.value] } : {}),
      ...(setup.value ? { setups: [setup.value] } : {}),
      ...(project.value ? { projects: [project.value] } : {}),
      ...(toBook ? { needsSetup: true } : {}),
    }),
    [when, now, status.value, protocol.value, setup.value, project.value, toBook],
  );
  // What is still to come reads soonest first; what is past, latest first.
  const ordering = useMemo(() => [{ start: when === "upcoming" || when === "overdue" ? Ordering.Asc : Ordering.Desc }], [when]);

  const { data, previousData, loading, error, refetch } = useGetPlannedEventsQuery({
    variables: { filters, ordering, pagination: { limit: limit + 1 } },
  });
  const loaded = (data ?? previousData)?.plannedEvents;
  const plans = loaded?.slice(0, limit) ?? [];
  const more = (loaded?.length ?? 0) > limit;
  const groups = useMemo(() => byDay(plans), [plans]);

  const narrowed = when !== "upcoming" || status.active || protocol.active || setup.active || project.active || toBook;
  const clear = () => {
    setWhen(null);
    status.clear();
    protocol.clear();
    setup.clear();
    project.clear();
    setToBook(null);
    setLimit(PAGE);
  };
  const today = startOfDay(now);

  return (
    <MikroPlannedEvent.ListPage
      title="Plans"
      help={MIKRO_HELP.plans}
      pageActions={
        <>
          <Button variant="ghost" size="sm" className="h-8 gap-1.5 text-xs" asChild>
            <Link to="/mikro/calendar">
              <CalendarDays className="size-4" /> Calendar
            </Link>
          </Button>
          <PageAction alwaysShow size="sm" icon={<CalendarPlus className="h-4 w-4" />} onClick={() => openDialog("planevent", {}, { size: "large" })}>
            Plan
          </PageAction>
        </>
      }
    >
      <div className="flex flex-col gap-3 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <FilterPicker
            icon={Clock}
            label="When"
            value={when === "upcoming" ? null : when}
            onChange={(next) => {
              setWhen((next as When | null) ?? null);
              setLimit(PAGE);
            }}
            defaultLabel={WHEN_LABEL.upcoming}
            options={WHEN.filter((candidate) => candidate !== "upcoming").map((candidate) => ({ value: candidate, label: WHEN_LABEL[candidate] }))}
          />
          <FilterPicker
            icon={Tag}
            label="State"
            value={status.value}
            onChange={status.set}
            defaultLabel="Any state"
            options={Object.values(PlanStatus).map((candidate) => ({ value: candidate, label: PLAN_STATUS_LABEL[candidate] }))}
          />
          <ProtocolPicker pick={protocol} />
          <FilterPicker
            icon={Microscope}
            label="Setup"
            value={setup.value}
            onChange={setup.set}
            defaultLabel="Any setup"
            searchable
            options={(setups.data?.setups ?? []).map((candidate) => ({ value: candidate.id, label: candidate.name }))}
          />
          <ProjectPicker pick={project} />
          <FilterToggle
            icon={CalendarX2}
            pressed={toBook}
            onPressedChange={(next) => {
              setToBook(next || null);
              setLimit(PAGE);
            }}
          >
            To book
          </FilterToggle>
          {narrowed && <FilterClear onClear={clear} />}
        </div>

        {error && !loaded ? (
          <QueryError error={error} onRetry={() => void refetch()} />
        ) : loaded && !plans.length ? (
          <p className="px-1 py-6 text-sm text-muted-foreground">
            {narrowed ? "No plan matches these filters." : "Nothing planned from now on. Press Plan, or plan from a protocol or the calendar."}
          </p>
        ) : (
          <div className={cn("flex flex-col gap-4", loading && loaded && "opacity-70 transition-opacity")}>
            {groups.map((group) => (
              <section key={group.day.toISOString()} className="flex flex-col">
                <h3 className={cn("px-3 pb-1 text-xs font-medium uppercase tracking-wider text-muted-foreground", sameDay(group.day, today) && "text-foreground")}>
                  {dayText(group.day, today)}
                </h3>
                <div className="divide-y divide-border/50 rounded-md border bg-background/40">
                  {group.plans.map((plan) => (
                    <PlanRow key={plan.id} plan={plan} showDay={false} />
                  ))}
                </div>
              </section>
            ))}
            {more && (
              <Button variant="outline" size="sm" className="self-center" disabled={loading} onClick={() => setLimit((current) => current + PAGE)}>
                Show more
              </Button>
            )}
          </div>
        )}
      </div>
    </MikroPlannedEvent.ListPage>
  );
};

export default Page;
