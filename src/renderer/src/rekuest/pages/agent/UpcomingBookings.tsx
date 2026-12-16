import { RekuestTask } from "@/core/linkers";
import { StructureDisplay } from "@/core/smart/display/StructureDisplay";
import { Badge } from "@/core/ui/badge";
import Timestamp from "@/core/ui/timestamp";
import { CalendarClock } from "lucide-react";
import { useMemo } from "react";
import { type ThingBookingFragment, useThingBookingsQuery } from "../../api/graphql";
import { upcoming } from "./upcoming";

/** How far ahead the page looks for bookings. */
const AHEAD_DAYS = 60;
const DAY_MS = 24 * 60 * 60 * 1000;

const time = new Intl.DateTimeFormat(undefined, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const clock = new Intl.DateTimeFormat(undefined, { hour: "2-digit", minute: "2-digit" });

/** When a booking takes it: "Tue 16 Dec, 14:00–15:30", the end's day only when it differs. */
const span = (start: string, end: string): string => {
  const from = new Date(start);
  const to = new Date(end);
  const sameDay = from.toDateString() === to.toDateString();
  return `${time.format(from)}–${sameDay ? clock.format(to) : time.format(to)}`;
};

/** A person's answer to being booked, as their page shows it: only once they answered, or when the task waits for it. */
const Answer = ({ booking }: { booking: ThingBookingFragment }) => {
  if (booking.answer === "ACCEPTED") return <Badge variant="secondary" className="h-5 text-xs">Accepted</Badge>;
  if (booking.answer === "DECLINED")
    return (
      <Badge variant="destructive" className="h-5 text-xs" title={booking.answerReason ?? undefined}>
        Declined
      </Badge>
    );
  return (
    <Badge variant="outline" className="h-5 text-xs" title={booking.mustConfirm ? "The task waits until they accept" : undefined}>
      {booking.mustConfirm ? "Not answered, the task waits" : "Not answered"}
    </Badge>
  );
};

const BookingRow = ({ booking, answers }: { booking: ThingBookingFragment; answers: boolean }) => {
  const task = booking.task;
  const workflow = task.root && task.root.id !== task.id ? task.root : null;
  return (
    <li className="flex items-start gap-2.5 py-2">
      <CalendarClock className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <div className="flex flex-wrap items-center gap-1.5 text-sm">
          <RekuestTask.DetailLink object={workflow ?? task} className="hover:underline">
            {(workflow ?? task).action.name}
          </RekuestTask.DetailLink>
          {workflow && <span className="text-xs text-muted-foreground">· in its step {task.action.name}</span>}
          {(booking.clashes.length > 0 || booking.overbooked) && (
            <Badge variant="destructive" className="h-5 text-xs" title="Something else takes it at the same time">
              Clashes
            </Badge>
          )}
          {answers && <Answer booking={booking} />}
          {booking.outsideHours && (
            <Badge variant="outline" className="h-5 text-xs" title="Outside its opening hours">
              Outside hours
            </Badge>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
          <span>{span(booking.start, booking.end)}</span>
          <span>·</span>
          <Timestamp date={booking.start} relative />
          {task.caller && (
            <>
              <span>· for</span>
              <StructureDisplay identifier="@lok/user" id={task.caller.user.sub} variant="inline" />
            </>
          )}
        </div>
      </div>
    </li>
  );
};

/**
 * With `answers` (a person's page), each says how they answered.
 *
 * What will take an agent in the next weeks: every task booking it, a workflow's step that
 * depends on it included, soonest first. A person or a thing; nothing when nothing does.
 */
export const UpcomingBookings = ({ agent, resource, answers = false }: { agent: string; resource?: string | null; answers?: boolean }) => {
  // The window is fixed for the page's life: a re-render does not refetch.
  const range = useMemo(() => {
    const start = new Date();
    return { start: start.toISOString(), end: new Date(start.getTime() + AHEAD_DAYS * DAY_MS).toISOString(), now: start.getTime() };
  }, []);
  const { data } = useThingBookingsQuery({
    variables: { start: range.start, end: range.end, agent, resource: resource ?? null, hasResource: !!resource },
    fetchPolicy: "cache-and-network",
  });
  const bookings = upcoming([data?.byAgent, data?.byResource], range.now);
  if (bookings.length === 0) return null;
  return (
    <section className="flex flex-col gap-1">
      <h2 className="text-sm font-semibold">Coming up</h2>
      <ul className="divide-y">
        {bookings.map((booking) => (
          <BookingRow key={booking.id} booking={booking} answers={answers} />
        ))}
      </ul>
    </section>
  );
};
