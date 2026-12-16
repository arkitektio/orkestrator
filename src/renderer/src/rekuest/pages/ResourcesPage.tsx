import { RekuestTask } from "@/core/linkers";
import { QueryError } from "@/core/layout/fallbacks/ErrorPage";
import { PageLayout } from "@/core/layout/PageLayout";
import { Sidebars } from "@/core/layout/Sidebars";
import { Button } from "@/core/ui/button";
import { FilterPicker } from "@/core/ui/filter-bar";
import { cn } from "@/core/util/utils";
import { parseAsString, useQueryState } from "@/core/util/hooks/use-search-param-state";
import { AlertTriangle, Boxes, ChevronLeft, ChevronRight } from "lucide-react";
import { useMemo } from "react";
import { type ResourceBookingFragment, useResourceBookingsQuery } from "../api/graphql";
import { CalendarOfThing, type Thing, ThingName, thingKey } from "../components/calendar/Bookings";
import { dateKey, dateOfKey, placeInColumns, stepAnchor, viewDays, viewHolds, viewTitle } from "../components/calendar/calendarView";
import { WEEKDAY_SHORT, addDays, rangeText, sameDay, startOfDay } from "../components/calendar/scheduleTime";
import { REKUEST_HELP } from "../help";
import { CalendarNavSidebar } from "../sidebars/CalendarNavSidebar";

/** One lane of a thing's timeline, in rem. */
const LANE_REM = 1.5;

type Row = { thing: Thing; bookings: ResourceBookingFragment[]; clashes: number };

/** The bookings of one thing across the week: overlapping ones (clashes) stack. */
const Timeline = ({ bookings, from, to }: { bookings: ResourceBookingFragment[]; from: number; to: number }) => {
  const span = to - from;
  const placed = placeInColumns(
    bookings.map((booking) => ({ item: booking, from: Math.max(from, Date.parse(booking.start)), to: Math.min(to, Date.parse(booking.end)) })),
  );
  const lanes = Math.max(1, ...placed.map((part) => part.columns));
  return (
    <div className="relative" style={{ height: `${lanes * LANE_REM}rem` }}>
      {placed.map(({ item: booking, from: start, to: end, column }) => {
        const clash = booking.clashes.length > 0;
        return (
          <RekuestTask.DetailLink
            key={booking.id}
            object={booking.task}
            title={`${booking.task.action.name} · ${rangeText(booking.start, booking.end)}${clash ? " · clashes" : ""}`}
            className={cn(
              "absolute flex items-center truncate rounded px-1.5 text-[11px] leading-none",
              clash ? "bg-destructive/20 text-destructive ring-1 ring-destructive/50" : "bg-primary/15 text-foreground hover:bg-primary/25",
              booking.task.isDone && "opacity-50",
            )}
            style={{
              left: `${((start - from) / span) * 100}%`,
              width: `max(4px, ${((end - start) / span) * 100}%)`,
              top: `${column * LANE_REM + 0.15}rem`,
              height: `${LANE_REM - 0.3}rem`,
            }}
          >
            {booking.task.action.name}
          </RekuestTask.DetailLink>
        );
      })}
    </div>
  );
};

/**
 * Everything booked in a week, one row per thing (a setup): when it is taken, and by which
 * task. Overlapping bookings are clashes and stack. A thing's name opens it, its Calendar link
 * the calendar narrowed to it.
 */
const ResourcesPage = () => {
  const [date, setDate] = useQueryState("date", parseAsString);
  const [kind, setKind] = useQueryState("kind", parseAsString);
  const anchor = useMemo(() => dateOfKey(date) ?? startOfDay(new Date()), [date]);
  const days = useMemo(() => viewDays("week", anchor), [anchor]);
  const from = days[0]!.getTime();
  const to = addDays(days[days.length - 1]!, 1).getTime();
  const { data, previousData, error, refetch } = useResourceBookingsQuery({
    variables: { start: new Date(from).toISOString(), end: new Date(to).toISOString(), identifier: kind ?? undefined },
    fetchPolicy: "cache-and-network",
  });
  const bookings = (data ?? previousData)?.bookings;

  const rows = useMemo(() => {
    const byThing = new Map<string, Row>();
    for (const booking of bookings ?? []) {
      const key = thingKey(booking);
      const row = byThing.get(key) ?? { thing: { identifier: booking.identifier, object: booking.object }, bookings: [], clashes: 0 };
      row.bookings.push(booking);
      if (booking.clashes.length > 0) row.clashes += 1;
      byThing.set(key, row);
    }
    // Clashing ones first, then the busiest.
    return [...byThing.values()].sort((a, b) => b.clashes - a.clashes || b.bookings.length - a.bookings.length);
  }, [bookings]);
  const kinds = useMemo(
    () => [...new Set([...(bookings ?? []).map((booking) => booking.identifier), ...(kind ? [kind] : [])])].map((value) => ({ value, label: value })),
    [bookings, kind],
  );

  if (error && !bookings) return <QueryError error={error} onRetry={() => void refetch()} />;
  const today = new Date();
  const go = (next: Date) => setDate(viewHolds("week", next, today) ? null : dateKey(next));

  return (
    <PageLayout
      title="Resources"
      help={REKUEST_HELP.resources}
      sidebars={
        <Sidebars defaultTab="Pages">
          <Sidebars.Tab label="Pages">
            <CalendarNavSidebar />
          </Sidebars.Tab>
        </Sidebars>
      }
      pageActions={
        <>
          <div className="flex items-center gap-0.5">
            <Button variant="ghost" size="icon" className="size-8" title="A week back" onClick={() => go(stepAnchor("week", anchor, -1))}>
              <ChevronLeft className="size-4" />
            </Button>
            <span className="min-w-40 text-center text-sm font-medium tabular-nums">{viewTitle("week", anchor)}</span>
            <Button variant="ghost" size="icon" className="size-8" title="A week on" onClick={() => go(stepAnchor("week", anchor, 1))}>
              <ChevronRight className="size-4" />
            </Button>
            {!viewHolds("week", anchor, today) && (
              <Button variant="ghost" size="sm" className="h-8 text-xs" onClick={() => setDate(null)}>
                Today
              </Button>
            )}
          </div>
          <FilterPicker icon={Boxes} label="Kind" defaultLabel="Any" value={kind} onChange={setKind} options={kinds} />
        </>
      }
    >
      <div className="p-3">
        <div className="grid grid-cols-[16rem_1fr] border-b text-xs text-muted-foreground">
          <span className="px-3 py-1.5">Thing</span>
          <div className="grid grid-cols-7">
            {days.map((day, index) => (
              <span key={day.toISOString()} className={cn("border-l px-1.5 py-1.5", sameDay(day, today) && "font-medium text-foreground")}>
                {WEEKDAY_SHORT[index]} {day.getDate()}
              </span>
            ))}
          </div>
        </div>
        {bookings && rows.length === 0 && <p className="px-3 py-6 text-sm text-muted-foreground">Nothing is booked this week.</p>}
        {rows.map((row) => (
          <div key={thingKey(row.thing)} className="grid grid-cols-[16rem_1fr] border-b">
            <div className="flex min-w-0 flex-col gap-0.5 px-3 py-1.5">
              <ThingName thing={row.thing} link className="truncate text-sm" />
              <span className="flex items-center gap-2 text-xs text-muted-foreground">
                {row.bookings.length} {row.bookings.length === 1 ? "booking" : "bookings"}
                {row.clashes > 0 && (
                  <span className="inline-flex items-center gap-0.5 text-destructive">
                    <AlertTriangle className="size-3" />
                    {row.clashes}
                  </span>
                )}
                <CalendarOfThing thing={row.thing} />
              </span>
            </div>
            <div className="relative">
              <div className="pointer-events-none absolute inset-0 grid grid-cols-7">
                {days.map((day) => (
                  <span key={day.toISOString()} className={cn("border-l", sameDay(day, today) && "bg-primary/5")} />
                ))}
              </div>
              <div className="relative py-1">
                <Timeline bookings={row.bookings} from={from} to={to} />
              </div>
            </div>
          </div>
        ))}
      </div>
    </PageLayout>
  );
};

export default ResourcesPage;
