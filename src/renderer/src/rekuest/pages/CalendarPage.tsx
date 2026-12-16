import type { ScreenBox } from "@/core/dialogs/DialogProvider";
import { useDialog } from "@/core/dialogs/registry";
import { QueryError } from "@/core/layout/fallbacks/ErrorPage";
import { PageLayout } from "@/core/layout/PageLayout";
import { Sidebars } from "@/core/layout/Sidebars";
import { Button } from "@/core/ui/button";
import { FilterPicker } from "@/core/ui/filter-bar";
import { PageAction } from "@/core/ui/page-action";
import { Toggle } from "@/core/ui/toggle";
import { ToggleGroup, ToggleGroupItem } from "@/core/ui/toggle-group";
import { parseAsBoolean, parseAsString, parseAsStringLiteral, useQueryState } from "@/core/util/hooks/use-search-param-state";
import { AppWindow, Box, Boxes, CalendarPlus, ChevronLeft, ChevronRight, Play, User } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { AgentKind, type PlannableAgentFragment, useCalendarRunsQuery, useLabCalendarQuery, usePlannableAgentsQuery, useResourceBookingsQuery, useThingsQuery } from "../api/graphql";
import { BookingRequests } from "../components/calendar/BookingRequests";
import { DayRuns, runsByDay } from "../components/calendar/Runs";
import { ThingName, thingKey, thingOfKey } from "../components/calendar/Bookings";
import { Doer, TaskBlock, TaskLine, calendarItems } from "../components/calendar/CalendarItems";
import { CALENDAR_VIEWS, type CalendarView, dateKey, dateOfKey, stepAnchor, viewDays, viewHolds, viewTitle } from "../components/calendar/calendarView";
import { MonthGrid } from "../components/calendar/MonthGrid";
import { plannable } from "../components/calendar/PlanDialog";
import { addDays, startOfDay } from "../components/calendar/scheduleTime";
import { ALL, scheduleFilters } from "../components/calendar/scheduleFilters";
import { TimeGrid } from "../components/calendar/TimeGrid";
import { REKUEST_HELP } from "../help";
import { CalendarNavSidebar } from "../sidebars/CalendarNavSidebar";


const VIEW_LABEL: Record<CalendarView, string> = { month: "Month", week: "Week", day: "Day" };
const STEP_LABEL: Record<CalendarView, [string, string]> = {
  month: ["A month back", "A month on"],
  week: ["A week back", "A week on"],
  day: ["A day back", "A day on"],
};

/**
 * The calendar: planned tasks (scheduled for a time, or booking something) as a month,
 * a week or a day. A task is drawn over the time it takes, and opens its task page.
 * Dragging along a week's or day's time axis, or double-clicking, plans a task there.
 * `?plan` opens the Plan dialog: where the calendar tile's Plan lands.
 */
const CalendarPage = () => {
  const { openDialog, openFloating } = useDialog();
  // The stretch whose plan panel floats beside it.
  const [pending, setPending] = useState<{ start: Date; end: Date } | null>(null);
  const endPending = useCallback(() => setPending(null), []);
  const [view, setView] = useQueryState("view", parseAsStringLiteral(CALENDAR_VIEWS).withDefault("week"));
  const [date, setDate] = useQueryState("date", parseAsString);
  const [person, setPerson] = useQueryState("person", parseAsString);
  const [app, setApp] = useQueryState("app", parseAsString);
  // `identifier:object`: only the tasks that book that thing.
  const [resource, setResource] = useQueryState("resource", parseAsString);
  const thing = thingOfKey(resource);
  // A thing of the lab (an agent of kind THING): only the tasks that involve it.
  const [labThing, setLabThing] = useQueryState("thing", parseAsString);
  const [showRuns, setShowRuns] = useQueryState("runs", parseAsBoolean.withDefault(true));
  const [params, setParams] = useSearchParams();
  const asked = params.has("plan");
  useEffect(() => {
    if (!asked) return;
    setParams(
      (now) => {
        now.delete("plan");
        return now;
      },
      { replace: true },
    );
    openDialog("plantask", {});
  }, [asked, openDialog, setParams]);
  const anchor = useMemo(() => dateOfKey(date) ?? startOfDay(new Date()), [date]);
  const days = useMemo(() => viewDays(view, anchor), [view, anchor]);
  const range = useMemo(() => ({ start: days[0]!.toISOString(), end: addDays(days[days.length - 1]!, 1).toISOString() }), [days]);

  const agents = usePlannableAgentsQuery();
  const [first, second] = scheduleFilters(person, app, labThing);
  const labThings = useThingsQuery();
  const calendar = useLabCalendarQuery({ variables: { ...range, ...first, ...thing } });
  const more = useLabCalendarQuery({ variables: { ...range, ...second, ...thing }, skip: !second });
  // What can be picked: whatever is booked in view, and the thing picked.
  const booked = useResourceBookingsQuery({ variables: range });
  const thingOptions = useMemo(() => {
    const things = new Map((booked.data ?? booked.previousData)?.bookings.map((booking) => [thingKey(booking), { identifier: booking.identifier, object: booking.object }]));
    if (thing) things.set(thingKey(thing), thing);
    return [...things].map(([value, candidate]) => ({ value, label: `${candidate.identifier} ${candidate.object}`, display: <ThingName thing={candidate} /> }));
  }, [booked.data, booked.previousData, thing]);
  const [personOptions, appOptions] = useMemo(() => {
    const option = (candidate: PlannableAgentFragment) => ({ value: candidate.id, label: `${candidate.name} ${candidate.user?.sub ?? ""}`, display: <Doer agent={candidate} /> });
    const candidates = plannable(agents.data);
    return [candidates.filter((candidate) => candidate.kind === AgentKind.Human).map(option), candidates.filter((candidate) => candidate.kind !== AgentKind.Human).map(option)];
  }, [agents.data]);
  const labThingOptions = useMemo(
    () => (labThings.data?.agents ?? []).map((candidate) => ({ value: candidate.id, label: `${candidate.name} ${candidate.thing?.label ?? ""}`, display: <span className="truncate">{candidate.name}</span> })),
    [labThings.data],
  );
  const firstTasks = (calendar.data ?? calendar.previousData)?.calendar;
  const secondTasks = second ? (more.data ?? more.previousData)?.calendar : undefined;
  const tasks = useMemo(() => {
    if (!secondTasks) return firstTasks;
    const seen = new Set((firstTasks ?? []).map((task) => task.id));
    return [...(firstTasks ?? []), ...secondTasks.filter((task) => !seen.has(task.id))];
  }, [firstTasks, secondTasks]);
  const items = useMemo(() => calendarItems(tasks ?? []), [tasks]);
  // What people started each day (root tasks only); one person's when Person names one.
  const personSub = plannable(agents.data).find((candidate) => candidate.id === person)?.user?.sub;
  const runs = useCalendarRunsQuery({ variables: { ...range, user: personSub }, skip: !showRuns || (!!person && person !== ALL && !personSub) });
  const runsOf = useMemo(() => runsByDay((runs.data ?? runs.previousData)?.tasks ?? [], days), [runs.data, runs.previousData, days]);
  const dayExtra = showRuns ? (day: Date) => <DayRuns day={day} runs={runsOf.get(day.toDateString())} /> : undefined;

  const error = calendar.error ?? (second ? more.error : undefined);
  if (error && !tasks?.length)
    return (
      <QueryError
        error={error}
        onRetry={() => {
          void calendar.refetch();
          if (second) void more.refetch();
        }}
      />
    );
  // A new plan goes to the one agent the filters name, if they name one.
  const named = [person, app].filter((value) => value && value !== ALL);

  const today = new Date();
  const go = (next: Date) => setDate(viewHolds(view, next, today) ? null : dateKey(next));
  const openDay = (day: Date) => {
    setView("day");
    setDate(dateKey(day));
  };
  const plan = (start?: Date, end?: Date, at?: ScreenBox) => {
    const props = { ...(start ? { start: start.toISOString() } : {}), ...(end ? { end: end.toISOString() } : {}), ...(named.length === 1 ? { agent: named[0]! } : {}) };
    if (!at || !start) return openDialog("plantask", props);
    // Beside the selection, which stays drawn until the panel goes.
    setPending({ start, end: end ?? new Date(start.getTime() + 60 * 60_000) });
    openFloating("plantask", { ...props, at, onGone: endPending }, { at, onClose: endPending });
  };

  return (
    <PageLayout
      title="Calendar"
      help={REKUEST_HELP.calendar}
      sidebars={
        <Sidebars defaultTab="Pages">
          <Sidebars.Tab label="Pages">
            <CalendarNavSidebar />
          </Sidebars.Tab>
        </Sidebars>
      }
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
            icon={User}
            label="Person"
            defaultLabel="Any"
            searchable
            value={person}
            onChange={setPerson}
            pinned={[{ value: ALL, label: "All people" }]}
            options={personOptions}
          />
          <FilterPicker
            icon={AppWindow}
            label="App"
            defaultLabel="Any"
            searchable
            value={app}
            onChange={setApp}
            pinned={[{ value: ALL, label: "All apps" }]}
            options={appOptions}
          />
          <Toggle size="sm" variant="outline" pressed={showRuns} onPressedChange={setShowRuns} title="Show what people started each day" className="h-8 px-2.5">
            <Play className="size-3.5" />
            Runs
          </Toggle>
          <FilterPicker icon={Box} label="Thing" defaultLabel="Any" searchable value={labThing} onChange={setLabThing} options={labThingOptions} />
          <FilterPicker icon={Boxes} label="Booking" defaultLabel="Anything" searchable value={resource} onChange={setResource} options={thingOptions} />
          <PageAction alwaysShow size="sm" icon={<CalendarPlus className="h-4 w-4" />} onClick={() => plan()}>
            Plan
          </PageAction>
        </>
      }
    >
      <BookingRequests />
      {view === "month" ? (
        <MonthGrid days={days} month={anchor} items={items} renderLine={(item) => <TaskLine item={item} />} onPlan={plan} onOpenDay={openDay} dayExtra={dayExtra} />
      ) : (
        <TimeGrid days={days} items={items} renderItem={(item, tall) => <TaskBlock item={item} tall={tall} />} onPlan={plan} onOpenDay={openDay} pending={pending} dayExtra={dayExtra} />
      )}
    </PageLayout>
  );
};

export default CalendarPage;
