import { RekuestTask } from "@/core/linkers";
import { StructureDisplay } from "@/core/smart/display/StructureDisplay";
import { cn } from "@/core/util/utils";
import { AlertTriangle, CalendarDays } from "lucide-react";
import { useMemo } from "react";
import { Link } from "react-router-dom";
import { type ResourceBookingFragment, useResourceBookingsQuery } from "../../api/graphql";
import { Doer } from "./CalendarItems";
import { addDays, rangeText, startOfDay } from "./scheduleTime";

/** A thing tasks book (a setup): its structure and its id there. */
export type Thing = { identifier: string; object: string };

/** One string for a thing, as the calendar's `resource` filter carries it. */
export const thingKey = (thing: Thing) => `${thing.identifier}:${thing.object}`;

export const thingOfKey = (key: string | null | undefined): Thing | null => {
  const at = key ? key.lastIndexOf(":") : -1;
  return key && at > 0 && at < key.length - 1 ? { identifier: key.slice(0, at), object: key.slice(at + 1) } : null;
};

/** The calendar, showing only what books `thing`. */
export const calendarOf = (thing: Thing) => `/rekuest/calendar?resource=${encodeURIComponent(thingKey(thing))}`;

/** A thing by its owning module's name for it (which decides what this viewer may see). */
export const ThingName = ({ thing, link = false, className }: { thing: Thing; link?: boolean; className?: string }) => (
  <StructureDisplay
    identifier={thing.identifier}
    id={thing.object}
    variant="inline"
    link={link}
    className={className}
    fallback={
      <span className="font-mono text-xs">
        {thing.identifier} #{thing.object}
      </span>
    }
  />
);

/** A link to the calendar narrowed to `thing`. */
export const CalendarOfThing = ({ thing, children, className }: { thing: Thing; children?: React.ReactNode; className?: string }) => (
  <Link to={calendarOf(thing)} className={cn("inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground hover:underline", className)}>
    <CalendarDays className="size-3.5" />
    {children ?? "Calendar"}
  </Link>
);

const dayText = (at: string) => new Date(at).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });

/** One booking: when, which task (its page), who, and a warning when it clashes. */
export const BookingRow = ({ booking, showThing = false }: { booking: ResourceBookingFragment; showThing?: boolean }) => {
  const clash = booking.clashes.length > 0;
  return (
    <div className={cn("flex items-center gap-2 px-3 py-1.5 text-sm", booking.task.isDone && "opacity-60")}>
      <span className="w-48 shrink-0 font-mono text-xs tabular-nums text-muted-foreground">
        {dayText(booking.start)} {rangeText(booking.start, booking.end)}
      </span>
      {showThing && <ThingName thing={booking} className="shrink-0" />}
      <RekuestTask.DetailLink object={booking.task} className="min-w-0 flex-1 truncate hover:underline">
        {booking.task.action.name}
      </RekuestTask.DetailLink>
      <span className="shrink-0 text-xs text-muted-foreground">
        <Doer agent={booking.task.agent} />
      </span>
      {clash && (
        <span title={`Clashes with ${booking.clashes.length} other ${booking.clashes.length === 1 ? "booking" : "bookings"}`}>
          <AlertTriangle className="size-3.5 shrink-0 text-destructive" />
        </span>
      )}
    </div>
  );
};

/**
 * What books `thing` from today for `days` days, earliest first. Needs rekuest: a module
 * hosting it (mikro's setup page) mounts it under `RekuestGuard`.
 */
export const useThingBookings = (thing: Thing, days = 14) => {
  const range = useMemo(() => {
    const start = startOfDay(new Date());
    return { start: start.toISOString(), end: addDays(start, days).toISOString() };
  }, [days]);
  const { data, previousData, error, loading } = useResourceBookingsQuery({
    variables: { ...range, ...thing },
    fetchPolicy: "cache-and-network",
  });
  return { bookings: (data ?? previousData)?.bookings ?? [], error, loading };
};
