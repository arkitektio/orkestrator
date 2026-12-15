import { useDialog } from "@/core/dialogs/registry";
import { QueryError } from "@/core/layout/fallbacks/ErrorPage";
import { PageLayout } from "@/core/layout/PageLayout";
import { Button } from "@/core/ui/button";
import { FilterPicker, FilterToggle } from "@/core/ui/filter-bar";
import { PageAction } from "@/core/ui/page-action";
import { ToggleGroup, ToggleGroupItem } from "@/core/ui/toggle-group";
import { parseAsBoolean, parseAsString, parseAsStringLiteral, useQueryState } from "@/core/util/hooks/use-search-param-state";
import { CalendarPlus, CalendarX2, ChevronLeft, ChevronRight, Microscope } from "lucide-react";
import { useMemo } from "react";
import { type ListPlanFragment, Ordering, useGetCalendarEventsQuery, useGetPlannedEventsQuery, useGetSetupsQuery } from "../api/graphql";
import { calendarItems } from "../components/schedule/CalendarItems";
import { CALENDAR_VIEWS, type CalendarView, dateKey, dateOfKey, stepAnchor, viewDays, viewHolds, viewTitle } from "../components/schedule/calendarView";
import { MonthGrid } from "../components/schedule/MonthGrid";
import { addDays, startOfDay } from "../components/schedule/scheduleTime";
import { TimeGrid } from "../components/schedule/TimeGrid";
import { MIKRO_HELP } from "../help";

const SOONEST = [{ start: Ordering.Asc }];

const VIEW_LABEL: Record<CalendarView, string> = { month: "Month", week: "Week", day: "Day" };
const STEP_LABEL: Record<CalendarView, [string, string]> = {
  month: ["A month back", "A month on"],
  week: ["A week back", "A week on"],
  day: ["A day back", "A day on"],
};

/**
 * The lab calendar: what is planned beside what was done, as a month, a week
 * or a day. Double-clicking a month's day plans on it; dragging along a week's
 * or day's time axis plans that stretch. A plan whose protocol runs on a
 * setup and has none booked is flagged "To book a setup"; the flag opens it
 * to book one. Narrowed to one setup, the time axis greys its closed hours.
 */
const LabCalendarPage = () => {
  const { openDialog } = useDialog();
  const [view, setView] = useQueryState("view", parseAsStringLiteral(CALENDAR_VIEWS).withDefault("week"));
  const [date, setDate] = useQueryState("date", parseAsString);
  const [setup, setSetup] = useQueryState("setup", parseAsString);
  const [toBook, setToBook] = useQueryState("tobook", parseAsBoolean.withDefault(false));
  const anchor = useMemo(() => dateOfKey(date) ?? startOfDay(new Date()), [date]);
  const days = useMemo(() => viewDays(view, anchor), [view, anchor]);
  const range = useMemo(() => ({ from: days[0]!.toISOString(), to: addDays(days[days.length - 1]!, 1).toISOString() }), [days]);

  const setups = useGetSetupsQuery({ variables: { ordering: [{ name: Ordering.Asc }], pagination: { limit: 500 } } });
  const plans = useGetPlannedEventsQuery({
    variables: {
      filters: { from_: range.from, to: range.to, ...(setup ? { setups: [setup] } : {}), ...(toBook ? { needsSetup: true } : {}) },
      ordering: SOONEST,
      pagination: { limit: 1000 },
    },
  });
  const events = useGetCalendarEventsQuery({
    variables: { filters: { after: range.from, before: range.to, ...(setup ? { setups: [setup] } : {}) }, pagination: { limit: 1000 } },
  });
  const allPlans = (plans.data ?? plans.previousData)?.plannedEvents;
  const allEvents = (events.data ?? events.previousData)?.events;
  const bookCount = (allPlans ?? []).filter((plan) => plan.needsSetup).length;
  const items = useMemo(() => calendarItems(allPlans ?? [], allEvents ?? [], toBook), [allPlans, allEvents, toBook]);

  const error = plans.error ?? events.error;
  if (error && !allPlans?.length && !allEvents?.length) return <QueryError error={error} onRetry={() => void Promise.all([plans.refetch(), events.refetch()])} />;

  const today = new Date();
  const go = (next: Date) => setDate(viewHolds(view, next, today) ? null : dateKey(next));
  const openDay = (day: Date) => {
    setView("day");
    setDate(dateKey(day));
  };
  const plan = (start: Date, end?: Date) =>
    openDialog("planevent", { start: start.toISOString(), ...(end ? { end: end.toISOString() } : {}), ...(setup ? { setup } : {}) }, { size: "large" });
  const book = (planned: ListPlanFragment) => openDialog("planevent", { plan: planned.id }, { size: "large" });

  return (
    <PageLayout
      title="Lab Calendar"
      help={MIKRO_HELP.calendar}
      overlay
      pageActions={
        <>
          <ToggleGroup
            type="single"
            size="sm"
            variant="outline"
            value={view}
            onValueChange={(next) => {
              if (!next) return;
              setView(next as CalendarView);
              // The day looked at is kept, unless it is today's: then the new view follows today too.
              setDate(viewHolds(next as CalendarView, anchor, today) ? null : dateKey(anchor));
            }}
          >
            {CALENDAR_VIEWS.map((candidate) => (
              <ToggleGroupItem key={candidate} value={candidate} className="px-2.5 text-xs">
                {VIEW_LABEL[candidate]}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <div className="flex items-center gap-0.5">
            <Button variant="ghost" size="icon" className="size-8" title={STEP_LABEL[view][0]} onClick={() => go(stepAnchor(view, anchor, -1))}>
              <ChevronLeft className="size-4" />
            </Button>
            <span className="min-w-40 text-center text-sm font-medium tabular-nums">{viewTitle(view, anchor)}</span>
            <Button variant="ghost" size="icon" className="size-8" title={STEP_LABEL[view][1]} onClick={() => go(stepAnchor(view, anchor, 1))}>
              <ChevronRight className="size-4" />
            </Button>
            {!viewHolds(view, anchor, today) && (
              <Button variant="ghost" size="sm" className="h-8 text-xs" onClick={() => setDate(null)}>
                Today
              </Button>
            )}
          </div>
          <FilterPicker
            icon={Microscope}
            label="Setup"
            defaultLabel="Every setup"
            searchable
            value={setup}
            onChange={setSetup}
            options={(setups.data?.setups ?? []).map((candidate) => ({ value: candidate.id, label: candidate.name }))}
          />
          {(bookCount > 0 || toBook) && (
            <FilterToggle icon={CalendarX2} pressed={toBook} onPressedChange={(next) => setToBook(next || null)}>
              To book {bookCount}
            </FilterToggle>
          )}
          <PageAction alwaysShow size="sm" icon={<CalendarPlus className="h-4 w-4" />} onClick={() => openDialog("planevent", setup ? { setup } : {}, { size: "large" })}>
            Plan
          </PageAction>
        </>
      }
    >
      {view === "month" ? (
        <MonthGrid days={days} month={anchor} items={items} onPlan={(start) => plan(start)} onBook={book} onOpenDay={openDay} />
      ) : (
        <TimeGrid days={days} items={items} setup={setup} onPlan={plan} onBook={book} onOpenDay={openDay} />
      )}
    </PageLayout>
  );
};

export default LabCalendarPage;
