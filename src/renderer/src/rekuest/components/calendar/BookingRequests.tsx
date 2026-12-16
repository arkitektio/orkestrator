import { RekuestTask } from "@/core/linkers";
import { reportErrorAs } from "@/core/notify";
import { StructureDisplay } from "@/core/smart/display/StructureDisplay";
import { Button } from "@/core/ui/button";
import { Check, Lock, X } from "lucide-react";
import { MyBookingsDocument, useAnswerBookingMutation, useMyBookingsQuery } from "../../api/graphql";
import { rangeText } from "./scheduleTime";

/**
 * What others booked me for and I have not answered. An answer is advisory: only a booking
 * that must be confirmed (the lock) holds its task at its time if I have not accepted by then;
 * it runs once I accept, or when its planner approves it anyway.
 */
export const BookingRequests = () => {
  const { data } = useMyBookingsQuery({ variables: { openOnly: true }, fetchPolicy: "cache-and-network" });
  const [answer, { loading }] = useAnswerBookingMutation({ refetchQueries: [MyBookingsDocument] });
  const requested = (data?.myBookings ?? []).filter((booking) => booking.answer === "REQUESTED");
  if (requested.length === 0) return null;

  const reply = (booking: string, accept: boolean) =>
    void answer({ variables: { input: { booking, accept } } }).catch(reportErrorAs(accept ? "Couldn't accept" : "Couldn't decline"));

  return (
    <div className="mb-2 flex flex-col gap-1 rounded-md border border-amber-500/40 bg-amber-500/5 p-2">
      <span className="px-1 text-xs font-medium text-muted-foreground">
        {requested.length === 1 ? "Someone booked you" : `You are booked ${requested.length} times`}
      </span>
      {requested.map((booking) => (
        <div key={booking.id} className="flex items-center gap-2 px-1 text-sm">
          {booking.mustConfirm && <Lock className="size-3.5 shrink-0 text-amber-600" aria-label="Held at its time unless you accept before" />}
          <RekuestTask.DetailLink object={booking.task} className="truncate font-medium hover:underline">
            {booking.task.action.name}
          </RekuestTask.DetailLink>
          <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{rangeText(booking.start, booking.end)}</span>
          {booking.task.caller?.user && (
            <span className="truncate text-xs text-muted-foreground">
              by <StructureDisplay identifier="@lok/user" id={booking.task.caller.user.sub} variant="inline" fallback="someone" />
            </span>
          )}
          <span className="ml-auto flex shrink-0 gap-1">
            <Button size="sm" variant="ghost" className="h-7 px-2" disabled={loading} onClick={() => reply(booking.id, false)}>
              <X className="mr-1 size-3.5" />
              Decline
            </Button>
            <Button size="sm" variant="outline" className="h-7 px-2" disabled={loading} onClick={() => reply(booking.id, true)}>
              <Check className="mr-1 size-3.5" />
              Accept
            </Button>
          </span>
        </div>
      ))}
    </div>
  );
};
